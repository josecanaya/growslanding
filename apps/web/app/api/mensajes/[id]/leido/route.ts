import { NextRequest, NextResponse } from 'next/server';
import { esResponsableDeOrg, esUuid, identidadesDeSesion, ObraAccessError, respuestaSinAcceso } from '@/lib/obra-access';

export async function PATCH(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, supabase, ids } = await identidadesDeSesion();
    if (!esUuid(id)) throw new ObraAccessError(400, 'Mensaje inválido.');
    const db = supabase as any;
    const { data: mensaje, error: readError } = await db.from('mensajes').select('id, org_id, destinatario_id').eq('id', id).maybeSingle();
    if (readError) throw readError;
    if (!mensaje) throw new ObraAccessError(404, 'Mensaje no encontrado.');
    const esMio = ids.includes(mensaje.destinatario_id)
      || (mensaje.destinatario_id === mensaje.org_id && await esResponsableDeOrg(supabase, user, mensaje.org_id));
    if (!esMio) throw new ObraAccessError(403, 'Ese mensaje no es para vos.');

    const { error } = await db.from('mensajes').update({ leido: true }).eq('id', id);
    if (error) throw error;
    return NextResponse.json({ success: true, id });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    console.error('[PATCH /api/mensajes/[id]/leido]', error);
    return NextResponse.json({ success: false, error: 'No se pudo marcar como leído.' }, { status: 500 });
  }
}
