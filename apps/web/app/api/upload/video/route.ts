import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

import { requireSesion, requireSubtareaAccess, requireTareaAccess, respuestaSinAcceso } from '@/lib/obra-access';
import { uploadVideoBuffer } from '@/lib/storage';
import { SubtareasRepository } from '@/lib/tareas/infrastructure/subtareas.repository';
import { ArchivoInvalidoError, MAX_VIDEO_BYTES, validarVideo } from '@/lib/uploads/validate';

export const runtime = 'nodejs';

/** POST /api/upload/video — multipart: file + tareaId + subtareaId (opcional) */
export async function POST(request: NextRequest) {
  try {
    await requireSesion();
    if (Number(request.headers.get('content-length') ?? 0) > MAX_VIDEO_BYTES + 1024 * 1024) {
      throw new ArchivoInvalidoError(413, 'El video supera los 50 MB.');
    }
    const form = await request.formData();
    const file = form.get('file');
    const subtareaId = String(form.get('subtareaId') ?? '').trim();
    const acceso = subtareaId
      ? await requireSubtareaAccess(subtareaId)
      : await requireTareaAccess(String(form.get('tareaId') ?? '').trim());
    if (!(file instanceof File)) throw new ArchivoInvalidoError(400, 'Falta el video.');
    if (file.size > MAX_VIDEO_BYTES) throw new ArchivoInvalidoError(413, 'El video supera los 50 MB.');

    const buffer = Buffer.from(await file.arrayBuffer());
    const { mime, extension } = validarVideo(buffer);
    const { path, publicUrl } = await uploadVideoBuffer(buffer, mime, `${acceso.tarea.id}/${Date.now()}-${randomUUID()}.${extension}`);
    if (subtareaId) await SubtareasRepository.update(subtareaId, { video_url: publicUrl });
    return NextResponse.json({ ok: true, path, publicUrl, video_url: publicUrl });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    if (error instanceof ArchivoInvalidoError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    console.error('[POST /api/upload/video]', error);
    return NextResponse.json({ ok: false, error: 'No se pudo subir el video. Probá de nuevo.' }, { status: 500 });
  }
}
