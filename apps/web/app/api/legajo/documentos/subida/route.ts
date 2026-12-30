import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { requireObraAccess, ObraAccessError } from '@/lib/obra-access';
import { MAX_CONTEXT_FILE_BYTES, contextStoragePath, validateContextFile } from '@/lib/legajo/storage-contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const start = z.object({ obraId: z.string().uuid(), nombre: z.string().trim().min(1).max(255), bytes: z.number().int().positive() });
const finish = z.object({ obraId: z.string().uuid(), nombre: z.string().trim().min(1).max(255), path: z.string().max(400) });
const fail = (error: unknown) => {
  if (!(error instanceof ObraAccessError)) console.error('[legajo/subida]', error);
  return NextResponse.json({ error: error instanceof ObraAccessError ? error.message : 'No se pudo subir el archivo. Probá de nuevo.' }, { status: error instanceof ObraAccessError ? error.status : 500 });
};
const kind = (name: string) => (/\.(pdf|dwg|dxf|ifc|png|jpe?g|webp)$/i.test(name) ? /plano|arquitect/i : /presup|comput|otro|general/i);

/** Paso 1: autoriza una subida directa al almacenamiento, así los archivos grandes no pasan por el servidor. */
export async function POST(request: NextRequest) {
  try {
    const parsed = start.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Archivo inválido.' }, { status: 400 });
    const { obraId, nombre, bytes } = parsed.data;
    const { supabase } = await requireObraAccess(obraId, true);
    const { data: categories, error: categoryError } = await (supabase as any).from('categorias_legajo').select('*').order('orden', { ascending: true });
    if (categoryError) throw categoryError;
    const category = categories?.find((item: Record<string, unknown>) => kind(nombre).test(`${item.id} ${item.nombre ?? ''}`)) ?? categories?.[0];
    if (!category) return NextResponse.json({ error: 'La obra todavía no puede guardar archivos.' }, { status: 503 });
    const invalid = validateContextFile({ name: nombre, size: bytes }, String(category.id), '');
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });
    const path = `${obraId}/${category.id}/${randomUUID()}.${nombre.split('.').pop()!.toLowerCase()}`;
    const { data, error } = await supabase.storage.from('legajo').createSignedUploadUrl(path);
    if (error) throw error;
    return NextResponse.json({ url: data.signedUrl, path });
  } catch (error) { return fail(error); }
}

/** Paso 2: comprueba lo que llegó y recién ahí lo anota en la obra. */
export async function PUT(request: NextRequest) {
  try {
    const parsed = finish.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Archivo inválido.' }, { status: 400 });
    const { obraId, nombre, path } = parsed.data;
    const { supabase } = await requireObraAccess(obraId, true);
    const parts = path.split('/');
    if (parts.length !== 3 || contextStoragePath(`legajo://${path}`, obraId) !== path) return NextResponse.json({ error: 'Archivo inválido.' }, { status: 400 });
    const url = `legajo://${path}`;
    const { data: known } = await (supabase as any).from('documentos_legajo').select('id').eq('url', url).maybeSingle();
    if (known) return NextResponse.json({ ok: true });
    const bucket = supabase.storage.from('legajo');
    const { data: stored, error: listError } = await bucket.list(`${parts[0]}/${parts[1]}`, { search: parts[2], limit: 1 });
    if (listError) throw listError;
    const size = Number(stored?.[0]?.metadata?.size ?? 0);
    if (stored?.[0]?.name !== parts[2]) return NextResponse.json({ error: 'El archivo no terminó de subir. Probá de nuevo.' }, { status: 409 });
    const invalid = size > MAX_CONTEXT_FILE_BYTES ? 'El archivo pesa más de 20 MB.' : validateContextFile({ name: path, size }, parts[1], '');
    if (invalid) {
      await bucket.remove([path]);
      return NextResponse.json({ error: invalid }, { status: 400 });
    }
    const { error } = await (supabase as any).from('documentos_legajo').insert([{ obra_id: obraId, categoria: parts[1], nombre_archivo: nombre.replace(/[\\/]/g, '_'), url, descripcion: null }]);
    if (error) throw error;
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) { return fail(error); }
}
