import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/session-user';
import { loadBoard } from '@/lib/obras/tablero-server';
import { createServiceSupabaseClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Ingresá para ver tus obras.' }, { status: 401 });
  try {
    const obras = await loadBoard(createServiceSupabaseClient(), user);
    return NextResponse.json({ obras }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'No pudimos cargar tus obras.' }, { status: 503 });
  }
}
