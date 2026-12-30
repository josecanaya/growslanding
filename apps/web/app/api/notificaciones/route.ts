import { NextRequest, NextResponse } from 'next/server';
import { elegirIdentidad, esUuid, identidadesDeSesion, respuestaSinAcceso } from '@/lib/obra-access';

/** Avisos de la cuenta que inició sesión. Los headers solo eligen entre sus propias identidades. */
export async function GET(request: NextRequest) {
  try {
    const { supabase, ids } = await identidadesDeSesion();
    const actor = elegirIdentidad(request.headers.get('x-usuario-id'), ids);
    const orgId = request.headers.get('x-organizacion-id');

    let query = (supabase as any).from('notificaciones').select('*').in('destinatario_id', actor ? [actor] : ids);
    if (esUuid(orgId)) query = query.eq('org_id', orgId);
    if (request.nextUrl.searchParams.get('soloNoLeidas') === '1') query = query.eq('leida', false);

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ success: true, data: data ?? [] });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    console.error('[GET /api/notificaciones]', error);
    return NextResponse.json({ success: false, error: 'No se pudieron cargar los avisos.' }, { status: 500 });
  }
}
