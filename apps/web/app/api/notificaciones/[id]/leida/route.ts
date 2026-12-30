import { NextRequest, NextResponse } from 'next/server';
import { esUuid, identidadesDeSesion, ObraAccessError, respuestaSinAcceso } from '@/lib/obra-access';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { supabase, ids } = await identidadesDeSesion();
    if (!esUuid(id)) throw new ObraAccessError(400, 'Aviso inválido.');
    const db = supabase as any;
    const { data: aviso, error: readError } = await db.from('notificaciones').select('id, destinatario_id').eq('id', id).maybeSingle();
    if (readError) throw readError;
    if (!aviso) throw new ObraAccessError(404, 'Aviso no encontrado.');
    if (!ids.includes(aviso.destinatario_id)) throw new ObraAccessError(403, 'Ese aviso no es para vos.');

    const { error } = await db.from('notificaciones').update({ leida: true }).eq('id', id);
    if (error) throw error;

    const orgId = request.headers.get('x-organizacion-id');
    if (!esUuid(orgId)) return NextResponse.json({ success: true, id });
    const { data } = await db.from('notificaciones').select('*').eq('org_id', orgId)
      .eq('destinatario_id', aviso.destinatario_id).order('created_at', { ascending: false });
    return NextResponse.json({ success: true, id, data: data ?? [] });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    console.error('[PATCH /api/notificaciones/[id]/leida]', error);
    return NextResponse.json({ success: false, error: 'No se pudo marcar como leída.' }, { status: 500 });
  }
}
