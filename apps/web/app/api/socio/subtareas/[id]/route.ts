import { NextRequest, NextResponse } from 'next/server';

import { requireSubtareaAccess, respuestaSinAcceso } from '@/lib/obra-access';
import { SubtareasRepository, SUBTAREA_AHORA_SELECT } from '@/lib/tareas/infrastructure/subtareas.repository';
import { evidenciaPublicUrl } from '@/lib/cliente/evidencia-display';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** GET /api/socio/subtareas/[id] — bloque completo o ?vista=evidencia */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requireSubtareaAccess(id);

    if (request.nextUrl.searchParams.get('vista') === 'evidencia') {
      const row = await SubtareasRepository.findEvidenciaVista(id);
      if (!row) return NextResponse.json({ ok: false, error: 'Subtarea no encontrada' }, { status: 404 });
      return NextResponse.json({
        ok: true,
        evidencia_url: row.evidencia_url,
        evidencia_cargada: row.evidencia_cargada,
        publicUrl: evidenciaPublicUrl(row.evidencia_url as string | null),
      });
    }

    const subtarea = await SubtareasRepository.findById(id, SUBTAREA_AHORA_SELECT);
    if (!subtarea) return NextResponse.json({ ok: false, error: 'Subtarea no encontrada' }, { status: 404 });
    return NextResponse.json({ ok: true, subtarea });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    console.error('[GET /api/socio/subtareas/[id]]', error);
    return NextResponse.json({ ok: false, error: 'No se pudo cargar el bloque.' }, { status: 500 });
  }
}
