import { NextRequest, NextResponse } from 'next/server';
import { ObraAccessError, requireObraParticipante, requireTareasDeObra, esUuid, requireSesion, respuestaSinAcceso } from '@/lib/obra-access';
import { filtrarPdfVisibles, type EventoPdf } from '@/lib/presupuestos/pdf-access';
import { uploadActaPdf } from '@/lib/storage';
import { ArchivoInvalidoError, validarPdf } from '@/lib/uploads/validate';

export const runtime = 'nodejs';

const LOTE = 80;

async function eventosConPdf(supabase: any, obraId: string, tareaIds: string[]): Promise<EventoPdf[]> {
  const base = () => supabase.from('eventos').select('id, tarea_id, pdf_path, created_at')
    .not('pdf_path', 'is', null).like('pdf_path', `%presupuestos/${obraId}/%`);
  const eventos: EventoPdf[] = [];
  const lotes = tareaIds.length
    ? Array.from({ length: Math.ceil(tareaIds.length / LOTE) }, (_, i) => tareaIds.slice(i * LOTE, (i + 1) * LOTE))
    : [null];
  for (const lote of lotes) {
    const { data, error } = await (lote ? base().in('tarea_id', lote) : base());
    if (error) throw error;
    eventos.push(...(data ?? []));
  }
  return eventos.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
}

function falla(donde: string, error: unknown, mensaje: string) {
  const sinAcceso = respuestaSinAcceso(error);
  if (sinAcceso) return sinAcceso;
  if (error instanceof ArchivoInvalidoError) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status });
  }
  console.error(donde, error);
  return NextResponse.json({ success: false, error: mensaje }, { status: 500 });
}

export async function GET(request: NextRequest) {
  try {
    const sesion = await requireSesion();
    const params = request.nextUrl.searchParams;
    const pedidas = (params.get('tarea_ids') ?? '').split(',').map((id) => id.trim()).filter(Boolean);
    let obraId = params.get('obra_id');
    if (!obraId && esUuid(pedidas[0])) {
      const { data } = await sesion.supabase.from('tareas').select('obra_id').eq('id', pedidas[0]).maybeSingle();
      obraId = (data?.obra_id as string | null) ?? null;
    }
    if (!obraId) throw new ObraAccessError(400, 'Falta la obra o las tareas.');

    const { supabase, responsable, socioId } = await requireObraParticipante(obraId);
    const tareaIds = pedidas.length ? await requireTareasDeObra(supabase, obraId, pedidas) : [];
    const eventos = await eventosConPdf(supabase, obraId, tareaIds);
    const visibles = responsable ? eventos : await filtrarPdfVisibles(supabase, eventos, socioId!);
    if (!visibles.length) {
      return NextResponse.json({ success: false, error: 'No hay PDF de presupuesto para estas tareas.' }, { status: 404 });
    }

    // El mismo PDF cubre varias tareas: gana el que cubre más de las pedidas y, si empatan, el más reciente.
    const cobertura = new Map<string, number>();
    for (const evento of visibles) cobertura.set(evento.pdf_path, (cobertura.get(evento.pdf_path) ?? 0) + 1);
    const elegido = tareaIds.length
      ? visibles.reduce((mejor, evento) => (cobertura.get(evento.pdf_path)! > cobertura.get(mejor.pdf_path)! ? evento : mejor))
      : visibles[0];
    return NextResponse.json({ success: true, pdf_path: elegido.pdf_path, tarea_id: elegido.tarea_id });
  } catch (error) {
    return falla('[GET /api/presupuestos/pdf]', error, 'No se pudo buscar el PDF.');
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireSesion();
    const body = await request.json().catch(() => ({}));
    const obraId = String(body?.obra_id ?? '');
    const { supabase, orgId, responsable, socioId } = await requireObraParticipante(obraId);
    const tareaIds = await requireTareasDeObra(supabase, obraId, body?.tarea_ids);
    const pdf = validarPdf(body?.pdfBase64);
    const etapa = typeof body?.etapa === 'string' ? body.etapa.slice(0, 120) : null;
    const db = supabase as any;

    // Cada contratista guarda en su carpeta: así no pisa el PDF de otro que cotiza la misma tarea.
    const carpeta = socioId ? `${obraId}/${socioId}` : obraId;
    const { path } = await uploadActaPdf(pdf, `presupuestos/${carpeta}/${tareaIds[0]}.pdf`);

    const previos = await eventosConPdf(db, obraId, tareaIds);
    const propios = responsable ? previos : await filtrarPdfVisibles(supabase, previos, socioId!);

    const { error: insertError } = await db.from('eventos').insert(tareaIds.map((tareaId) => ({
      tarea_id: tareaId,
      org_id: orgId,
      obra_id: obraId,
      pdf_path: path,
      actor_name: 'Sistema',
      actor_role: responsable ? 'Cliente' : 'Socio',
      actor_method: 'login',
      notas: `PDF de presupuesto${etapa ? ` (${etapa})` : ''}`,
      checklist: null,
      has_nc: false,
      nuevo_estado: 'pendiente',
      snapshot_json: null,
      created_at: new Date().toISOString(),
    })));
    if (insertError) throw insertError;

    // Primero se guarda lo nuevo; recién después se quita la versión anterior.
    for (let i = 0; i < propios.length; i += LOTE) {
      const { error } = await db.from('eventos').delete().in('id', propios.slice(i, i + LOTE).map((evento) => evento.id));
      if (error) console.warn('[POST /api/presupuestos/pdf] No se quitó la versión anterior:', error.message);
    }
    return NextResponse.json({ success: true, path });
  } catch (error) {
    return falla('[POST /api/presupuestos/pdf]', error, 'No se pudo guardar el PDF.');
  }
}
