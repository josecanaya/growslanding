import { getSessionUser } from '@/lib/auth/session-user';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { createServiceSupabaseClient } from '@/lib/supabase-server';
import type { Database } from '@/lib/types/supabase.gen';
import { listCanvasPlanningOrgIds } from '@/lib/canvas/canvasPersistenceServer';
import { buildObraInsertRow, stripMissingColumnFromInsert } from '@/lib/obras/obraInsertPayload';
import { buildExampleSnapshot, buildEmptySnapshot } from '@/lib/obras/example';
import { persistedToSupabaseRows } from '@/lib/canvas/canvasSupabaseMapper';
import type { ObraGraphMode } from '@/lib/types/canvasMultinivel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const bodySchema = z.object({
  org_id: z.string().uuid(),
  nombre: z.string().min(2).max(200).optional(),
  objetivo_texto: z.string().max(4000).optional(),
  zona: z.string().trim().max(200).optional(),
  ejemplo: z.boolean().optional(),
});

/**
 * POST /api/obras/desde-idea
 * Crea la obra con nombre y zona. Con `ejemplo` la llena con datos de muestra, marcados como tales.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    const authError = !user;

    if (authError || !user) {
      return NextResponse.json({ success: false, message: 'No autenticado' }, { status: 401 });
    }

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: 'Datos inválidos', details: parsed.error.format() },
        { status: 400 },
      );
    }

    const { org_id, nombre, objetivo_texto, zona, ejemplo } = parsed.data;
    const allowedOrgIds = await listCanvasPlanningOrgIds(
      createServiceSupabaseClient(),
      user.id,
      user.email,
    );
    if (!allowedOrgIds.includes(org_id)) {
      return NextResponse.json({ success: false, message: 'Organización no accesible' }, { status: 403 });
    }

    const supabase = createServiceSupabaseClient();
    const supabaseAny = supabase as any;
    const obraNombre = (ejemplo ? 'Obra de ejemplo' : nombre?.trim() || 'Nueva obra').slice(0, 200);

    let insertRow = {
      ...buildObraInsertRow({
        org_id,
        name: obraNombre,
        address: zona || null,
        estado: 'activa',
        tipo_obra: 'proyecto_vivo',
      }),
      graph_mode: 'proyecto_vivo' as ObraGraphMode,
      objetivo_texto: objetivo_texto?.trim() || null,
    };

    let obra: { id: string; org_id: string; name: string } | null = null;
    let insertErr: { message?: string } | null = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const result = await supabaseAny
        .from('obras')
        .insert([insertRow])
        .select('id, org_id, name, graph_mode')
        .single();
      if (!result.error) {
        obra = result.data;
        break;
      }
      insertErr = result.error;
      const stripped = stripMissingColumnFromInsert(insertRow as any, String(result.error.message ?? ''));
      if (!stripped) break;
      insertRow = { ...stripped, graph_mode: 'proyecto_vivo', objetivo_texto: objetivo_texto?.trim() || null };
    }

    if (!obra) {
      return NextResponse.json(
        { success: false, message: insertErr?.message ?? 'No se pudo crear el proyecto' },
        { status: 500 },
      );
    }

    const snapshot = ejemplo ? buildExampleSnapshot(obra.name) : buildEmptySnapshot(obra.name);
    const rows = persistedToSupabaseRows(obra.id, obra.org_id, snapshot);

    const { error: patchObraErr } = await supabaseAny
      .from('obras')
      .update({
        name: rows.obrasPatch.name,
        canvas_project_kind: rows.obrasPatch.canvas_project_kind,
        canvas_ui: { ...(rows.obrasPatch.canvas_ui as Record<string, unknown>), ...(ejemplo ? { ejemplo: true } : {}) },
      })
      .eq('id', obra.id);
    if (patchObraErr) {
      console.warn('[desde-idea] patch obra canvas meta', patchObraErr.message);
    }

    if (rows.budgetGroups.length > 0) {
      const { error } = await supabaseAny.from('canvas_budget_groups').insert(rows.budgetGroups);
      if (error) throw error;
    }
    if (rows.nodes.length > 0) {
      const { error: insNodesErr } = await supabaseAny.from('canvas_nodes').insert(rows.nodes);
      if (insNodesErr) {
        return NextResponse.json(
          {
            success: false,
            message:
              'Proyecto creado pero falló el seed del grafo. ¿Aplicaste la migración proyecto_vivo?',
            details: insNodesErr.message,
            obraId: obra.id,
          },
          { status: 500 },
        );
      }
    }

    if (rows.edges.length > 0) {
      const { error } = await supabaseAny.from('canvas_edges').insert(rows.edges.map((edge) => ({ ...edge, obra_id: obra!.id, org_id: obra!.org_id })));
      if (error) throw error;
    }

    return NextResponse.json(
      {
        success: true,
        obra: { id: obra.id, name: obra.name, graph_mode: 'proyecto_vivo' },
        redirectTo: `/obras/${obra.id}`,
      },
      { status: 201 },
    );
  } catch (e) {
    console.error('[POST /api/obras/desde-idea]', e);
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Error interno' },
      { status: 500 },
    );
  }
}
