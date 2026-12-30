import { NextRequest, NextResponse } from 'next/server';
import { requireObraParticipante, requireSesion, requireTareasDeObra, respuestaSinAcceso } from '@/lib/obra-access';
import { filtrarPdfVisibles, type EventoPdf } from '@/lib/presupuestos/pdf-access';

export const runtime = 'nodejs';

/** Quita el PDF para volver a editar. El contratista solo toca los suyos. */
export async function POST(request: NextRequest) {
  try {
    await requireSesion();
    const body = await request.json().catch(() => ({}));
    const obraId = String(body?.obra_id ?? '');
    const { supabase, responsable, socioId } = await requireObraParticipante(obraId);
    const tareaIds = await requireTareasDeObra(supabase, obraId, body?.tarea_ids);
    const db = supabase as any;

    const { data, error } = await db.from('eventos').select('id, pdf_path, tarea_id, created_at')
      .in('tarea_id', tareaIds).not('pdf_path', 'is', null).like('pdf_path', `%presupuestos/${obraId}/%`);
    if (error) throw error;
    const eventos: EventoPdf[] = responsable ? data ?? [] : await filtrarPdfVisibles(supabase, data ?? [], socioId!);

    if (eventos.length) {
      const paths = [...new Set(eventos.map((evento) => evento.pdf_path).filter((path) => path.startsWith('actas/')).map((path) => path.slice(6)))];
      if (paths.length) {
        const { error: storageError } = await db.storage.from('actas').remove(paths);
        if (storageError) console.warn('[POST /api/presupuestos/eliminar-pdf] Storage:', storageError.message);
      }
      const { error: deleteError } = await db.from('eventos').delete().in('id', eventos.map((evento) => evento.id));
      if (deleteError) throw deleteError;
    }

    // Vuelve a pendiente para poder reenviarlo.
    let update = db.from('tareas_presupuestos').update({ estado: 'PENDIENTE', updated_at: new Date().toISOString() })
      .in('tarea_id', tareaIds).eq('estado', 'ENVIADO');
    if (!responsable) update = update.eq('socio_id', socioId);
    const { error: updateError } = await update;
    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      message: `PDF eliminado para ${tareaIds.length} tarea${tareaIds.length === 1 ? '' : 's'}`,
    });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    console.error('[POST /api/presupuestos/eliminar-pdf]', error);
    return NextResponse.json({ success: false, error: 'No se pudo eliminar el PDF.' }, { status: 500 });
  }
}
