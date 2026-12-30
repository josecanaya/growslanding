import { NextRequest, NextResponse } from 'next/server';

import { requireSesion, requireSubtareaAccess, respuestaSinAcceso } from '@/lib/obra-access';
import { registrarEvidenciaSubtarea } from '@/lib/services/registrar-evidencia-subtarea';
import { uploadPhoto } from '@/lib/storage';
import { ArchivoInvalidoError, validarFoto } from '@/lib/uploads/validate';

export const runtime = 'nodejs';

const BUCKET_EVIDENCIAS = 'evidencias';

/** POST /api/upload/photo — { dataUrl, subtareaId? }. El permiso se comprueba antes de guardar. */
export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await requireSesion();
    const body = await request.json().catch(() => ({}));
    const subtareaId = typeof body?.subtareaId === 'string' && body.subtareaId ? body.subtareaId : null;
    const acceso = subtareaId ? await requireSubtareaAccess(subtareaId) : null;
    const dataUrl = validarFoto(body?.dataUrl);

    const { path } = await uploadPhoto(dataUrl);
    const { data: { publicUrl } } = supabase.storage.from(BUCKET_EVIDENCIAS).getPublicUrl(path);
    const base = { ok: true, success: true, path, publicUrl, evidencia_url: publicUrl };
    if (!subtareaId || !acceso) return NextResponse.json(base);

    const db = supabase as any;
    const { data: subtarea, error: updateError } = await db.from('tareas_subtareas')
      .update({ evidencia_url: publicUrl, evidencia_cargada: true, updated_at: new Date().toISOString() })
      .eq('id', subtareaId).select('*').maybeSingle();
    if (updateError) {
      console.error('[UPLOAD_PHOTO_ASOCIAR]', updateError);
      return NextResponse.json(
        { success: false, ok: false, error: 'La foto subió, pero no se pudo asociar al bloque.', message: 'La foto subió, pero no se pudo asociar al bloque.' },
        { status: 500 },
      );
    }

    // Historial oficial (eventos + media) para galería y trazabilidad.
    let historial: { eventoId: string; mediaId: string; tareaId: string } | null = null;
    let historialError: string | null = null;
    try {
      const registro = await registrarEvidenciaSubtarea(supabase, {
        subtareaId, storagePath: path, publicUrl,
        actorName: user.email ?? user.id, actorRole: acceso.responsable ? 'Cliente' : 'Socio', actorMethod: 'login',
      });
      historial = { eventoId: registro.eventoId, mediaId: registro.mediaId, tareaId: registro.tareaId };
    } catch (error) {
      historialError = 'No se pudo registrar en el historial.';
      console.error('[UPLOAD_PHOTO_HISTORIAL]', error);
    }
    return NextResponse.json({ ...base, subtarea, trace: { historial, historialError } });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    if (error instanceof ArchivoInvalidoError) {
      return NextResponse.json({ success: false, ok: false, error: error.message, message: error.message }, { status: error.status });
    }
    console.error('[POST /api/upload/photo]', error);
    const message = 'No se pudo subir la foto. Probá de nuevo.';
    return NextResponse.json({ success: false, ok: false, error: message, message }, { status: 500 });
  }
}
