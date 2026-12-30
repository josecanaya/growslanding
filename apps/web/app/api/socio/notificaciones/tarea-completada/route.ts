import { NextRequest, NextResponse } from 'next/server';

import { ObraAccessError, requireTareaAccess, respuestaSinAcceso } from '@/lib/obra-access';

export const runtime = 'nodejs';

/** POST /api/socio/notificaciones/tarea-completada */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    // La organización y la obra salen de la tarea, no de lo que mande el navegador.
    const { user, supabase, tarea, socioId } = await requireTareaAccess(
      typeof body?.tarea_id === 'string' ? body.tarea_id.trim() : '',
    );
    if (!socioId) throw new ObraAccessError(403, 'Solo el contratista asignado puede avisar.');
    const orgId = tarea.org_id;
    const supabaseAny = supabase as any;
    const { data: orgData } = await supabaseAny
      .from('organizations')
      .select('user_id')
      .eq('id', orgId)
      .maybeSingle();

    if (!orgData?.user_id) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const { error } = await supabaseAny.from('notificaciones').insert({
      titulo: 'Tarea completada',
      mensaje: 'Todas las subtareas de la tarea han sido completadas',
      tipo: 'avance',
      remitente_id: user.id,
      destinatario_id: orgData.user_id,
      org_id: orgId,
      obra_id: tarea.obra_id,
      tarea_id: tarea.id,
      leida: false,
      created_at: new Date().toISOString(),
    });

    if (error) {
      console.warn('[notificaciones/tarea-completada]', error.message);
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    const sinAcceso = respuestaSinAcceso(e);
    if (sinAcceso) return sinAcceso;
    console.error('[POST /api/socio/notificaciones/tarea-completada]', e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : 'Error interno' },
      { status: 500 },
    );
  }
}
