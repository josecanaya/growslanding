import { NextRequest, NextResponse } from 'next/server';

import { requireTareaAccess, respuestaSinAcceso } from '@/lib/obra-access';
import { SubtareasRepository } from '@/lib/tareas/infrastructure/subtareas.repository';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** GET /api/socio/tareas/[id]/bloques-resumen */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireTareaAccess(id);
    const bloques = await SubtareasRepository.listResumenByTareaId(id);

    return NextResponse.json({ ok: true, bloques });
  } catch (e) {
    const sinAcceso = respuestaSinAcceso(e);
    if (sinAcceso) return sinAcceso;
    console.error('[GET /api/socio/tareas/[id]/bloques-resumen]', e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : 'Error interno' },
      { status: 500 },
    );
  }
}
