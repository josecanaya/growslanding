import { NextRequest, NextResponse } from 'next/server';

import { requireTareaAccess, respuestaSinAcceso } from '@/lib/obra-access';
import { TareaAvanceService } from '@/lib/socio/tarea-avance.service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** GET /api/socio/tareas/[id]/avance-evidencias */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireTareaAccess(id);
    const data = await TareaAvanceService.obtenerAvanceYEvidencias(id);

    return NextResponse.json({ ok: true, ...data });
  } catch (e) {
    const sinAcceso = respuestaSinAcceso(e);
    if (sinAcceso) return sinAcceso;
    console.error('[GET /api/socio/tareas/[id]/avance-evidencias]', e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : 'Error interno' },
      { status: 500 },
    );
  }
}
