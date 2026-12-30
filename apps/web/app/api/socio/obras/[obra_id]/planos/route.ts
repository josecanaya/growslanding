import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { createServiceSupabaseClient } from '@/lib/supabase-server';
import type { Database } from '@/lib/types/supabase.gen';
import { contextStoragePath } from '@/lib/legajo/storage-contract';
import { resolveSocioRecordForAuthUser } from '@/lib/socios/resolveSocioForAuthUser';
import { socioPuedeAccederDatosObra } from '@/lib/socios/agenda-access';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Documento = { id: string; nombre_archivo: string; url: string; categoria: string | null; created_at: string };

/** Los archivos privados salen con un enlace que vence en una hora. */
async function firmar(supabase: ReturnType<typeof createServiceSupabaseClient>, obraId: string, documentos: Documento[]) {
  const planos = await Promise.all(documentos.map(async ({ id, nombre_archivo, url, categoria, created_at }) => {
    const path = contextStoragePath(url ?? '', obraId);
    if (!path) return /^https:\/\//.test(url ?? '') ? { id, nombre_archivo, url, categoria, created_at } : null;
    const signed = await supabase.storage.from('legajo').createSignedUrl(path, 3600);
    return signed.data?.signedUrl ? { id, nombre_archivo, url: signed.data.signedUrl, categoria, created_at } : null;
  }));
  return planos.filter((plano) => plano != null);
}

/**
 * GET /api/socio/obras/[obra_id]/planos
 * Obtiene los planos (documentos PDF/imágenes) asociados a una obra
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ obra_id: string }> }
) {
  try {
    const { obra_id } = await params;

    // Autenticación
    const cookieStore = await cookies();
    const supabaseAuth = createRouteHandlerClient<Database>({ cookies: () => cookieStore as any });
    const {
      data: { user },
    } = await supabaseAuth.auth.getUser();

    if (!user) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    const supabase = createServiceSupabaseClient();

    const socio = await resolveSocioRecordForAuthUser(supabase, { id: user.id, email: user.email ?? null });
    if (!socio) {
      return NextResponse.json({ message: 'Socio no encontrado' }, { status: 404 });
    }

    // Validar que la obra pertenece a la misma org
    const { data: obra, error: obraError } = await supabase
      .from('obras')
      .select('id, org_id')
      .eq('id', obra_id)
      .maybeSingle();

    if (obraError || !obra) {
      return NextResponse.json(
        { message: 'Obra no encontrada' },
        { status: 404 }
      );
    }

    const puede = await socioPuedeAccederDatosObra(supabase, socio.id, {
      id: obra.id,
      org_id: obra.org_id as string,
    });
    if (!puede) {
      return NextResponse.json(
        { message: 'No tienes acceso a esta obra' },
        { status: 403 }
      );
    }

    // Buscar documentos con categoría "planos" primero
    const { data: planosData, error: planosError } = await (supabase as any)
      .from('documentos_legajo')
      .select('id, nombre_archivo, url, categoria, created_at')
      .eq('obra_id', obra_id)
      .eq('categoria', 'planos')
      .order('created_at', { ascending: false });

    // Si hay planos, devolverlos
    if (planosData && planosData.length > 0) {
      return NextResponse.json({ planos: await firmar(supabase, obra_id, planosData) }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Si no hay planos, buscar todos los PDFs
    const { data: pdfsData, error: pdfsError } = await (supabase as any)
      .from('documentos_legajo')
      .select('id, nombre_archivo, url, categoria, created_at')
      .eq('obra_id', obra_id)
      .ilike('nombre_archivo', '%.pdf')
      .order('created_at', { ascending: false });

    if (pdfsError) {
      console.error('[PLANOS] Error obteniendo PDFs:', pdfsError);
      return NextResponse.json({ planos: [] });
    }

    return NextResponse.json({ planos: await firmar(supabase, obra_id, pdfsData ?? []) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[PLANOS] Error:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}

