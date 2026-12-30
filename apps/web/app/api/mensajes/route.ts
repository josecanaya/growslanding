import { NextRequest, NextResponse } from 'next/server';
import {
  elegirIdentidad, esResponsableDeOrg, esUuid, identidadesDeSesion, ObraAccessError, respuestaSinAcceso,
} from '@/lib/obra-access';
import { socioEsContactoDeOrg } from '@/lib/socios/agenda-access';

const MAX_MENSAJE = 4000;

/**
 * En `mensajes` el estudio figura con el id de la organización o el de la cuenta,
 * y el contratista con el id de su ficha.
 */
async function identidadEnOrg(orgId: string | null, pedida: string | null) {
  const sesion = await identidadesDeSesion();
  if (!esUuid(orgId)) throw new ObraAccessError(400, 'Falta la organización.');
  const responsable = await esResponsableDeOrg(sesion.supabase, sesion.user, orgId);
  const socioIds: string[] = [];
  for (const id of sesion.socioIds) {
    if (await socioEsContactoDeOrg(sesion.supabase, id, orgId)) socioIds.push(id);
  }
  const propias = [...(responsable ? [orgId, sesion.user.id] : []), ...socioIds];
  if (!propias.length) throw new ObraAccessError(403, 'No tenés acceso a los mensajes de esta organización.');
  const actor = elegirIdentidad(pedida, propias) ?? propias[0];
  return { supabase: sesion.supabase as any, orgId, actor, esSocio: socioIds.includes(actor) };
}

async function requireObraDeOrg(supabase: any, obraId: string, orgId: string) {
  const { data, error } = await supabase.from('obras').select('id').eq('id', obraId).eq('org_id', orgId).maybeSingle();
  if (error) throw new ObraAccessError(503, 'No se pudo comprobar la obra.');
  if (!data) throw new ObraAccessError(403, 'Esa obra no es de esta organización.');
}

function falla(donde: string, error: unknown) {
  const sinAcceso = respuestaSinAcceso(error);
  if (sinAcceso) return sinAcceso;
  console.error(donde, error);
  return NextResponse.json({ success: false, error: 'No se pudieron procesar los mensajes. Probá de nuevo.' }, { status: 500 });
}

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const { supabase, orgId, actor, esSocio } = await identidadEnOrg(
      request.headers.get('x-organizacion-id') ?? params.get('org_id'),
      request.headers.get('x-usuario-id') ?? params.get('usuario_id') ?? params.get('socio_id') ?? params.get('cliente_id'),
    );
    const obraId = params.get('obra_id');
    const destinatarioId = params.get('destinatario_id');
    if ((obraId && !esUuid(obraId)) || (destinatarioId && !esUuid(destinatarioId))) {
      throw new ObraAccessError(400, 'La conversación no es válida.');
    }

    let query = supabase.from('mensajes').select('*').eq('org_id', orgId);
    if (obraId) query = query.eq('obra_id', obraId);
    if (destinatarioId) {
      query = query.or(
        `and(remitente_id.eq.${actor},destinatario_id.eq.${destinatarioId}),and(remitente_id.eq.${destinatarioId},destinatario_id.eq.${actor})`,
      );
    } else {
      const partes = [`remitente_id.eq.${actor}`, `destinatario_id.eq.${actor}`];
      // Lo dirigido al estudio lo ve el estudio, no los demás contratistas.
      if (!esSocio && actor !== orgId) partes.push(`destinatario_id.eq.${orgId}`);
      query = query.or(partes.join(','));
    }
    const { data, error } = await query.order('created_at', { ascending: true });
    if (error) throw error;
    return NextResponse.json({ success: true, data: data ?? [] });
  } catch (error) {
    return falla('[GET /api/mensajes]', error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { supabase, orgId, actor, esSocio } = await identidadEnOrg(body?.org_id ?? null, body?.remitente_id ?? null);
    const contenido = typeof body.contenido === 'string' ? body.contenido.trim() : '';
    if (!contenido) throw new ObraAccessError(400, 'Escribí un mensaje.');
    if (contenido.length > MAX_MENSAJE) throw new ObraAccessError(400, 'El mensaje es demasiado largo.');
    if (!esUuid(body.destinatario_id)) throw new ObraAccessError(400, 'Elegí a quién escribirle.');
    if (body.obra_id) {
      if (!esUuid(body.obra_id)) throw new ObraAccessError(400, 'La obra no es válida.');
      await requireObraDeOrg(supabase, body.obra_id, orgId);
    }

    const { data: org } = await supabase.from('organizations').select('user_id').eq('id', orgId).maybeSingle();
    const alEstudio = body.destinatario_id === orgId || body.destinatario_id === org?.user_id;
    if (!alEstudio && (esSocio || !(await socioEsContactoDeOrg(supabase, body.destinatario_id, orgId)))) {
      throw new ObraAccessError(403, 'No podés escribirle a esa persona desde esta organización.');
    }

    const { data, error } = await supabase.from('mensajes').insert([{
      org_id: orgId,
      remitente_id: actor,
      remitente_tipo: esSocio ? 'socio' : 'cliente',
      destinatario_id: body.destinatario_id,
      destinatario_tipo: alEstudio ? 'cliente' : 'socio',
      contenido,
      tipo: body.tipo === 'presupuesto' ? 'presupuesto' : 'chat',
      leido: false,
      ...(body.obra_id ? { obra_id: body.obra_id } : {}),
    }]).select();
    if (error) throw error;
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return falla('[POST /api/mensajes]', error);
  }
}
