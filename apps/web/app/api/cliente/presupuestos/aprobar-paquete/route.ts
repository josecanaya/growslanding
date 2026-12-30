import { getSessionUser } from '@/lib/auth/session-user';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceSupabaseClient } from '@/lib/supabase-server';
import { adjudicarPresupuestos } from '@/lib/services/cliente-aprobar-presupuesto.service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const schema = z.object({
  presupuesto_ids: z.array(z.string().uuid()).min(1).max(200),
});

/**
 * POST /api/cliente/presupuestos/aprobar-paquete
 * Aprueba en lote los presupuestos de un paquete (mismo socio / obra).
 */
export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Body inválido' }, { status: 400 });
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'presupuesto_ids inválido' },
        { status: 400 },
      );
    }

    const user = await getSessionUser();
    const authError = !user;

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'No autenticado' }, { status: 401 });
    }

    const supabase = createServiceSupabaseClient();
    const { aprobados, omitidos, avisos, plan } = await adjudicarPresupuestos(supabase as any, user, parsed.data.presupuesto_ids);

    if (aprobados.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: omitidos[0]?.error ?? 'No se pudo aprobar ningún presupuesto',
          omitidos,
        },
        { status: omitidos[0]?.httpStatus ?? 500 },
      );
    }

    return NextResponse.json({
      success: true,
      aprobados: aprobados.length,
      omitidos,
      avisos,
      plan,
    });
  } catch (e) {
    console.error('[POST /api/cliente/presupuestos/aprobar-paquete]', e);
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : 'Error interno' },
      { status: 500 },
    );
  }
}
