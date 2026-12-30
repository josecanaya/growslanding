import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ObraAccessError, requireObraAccess } from '@/lib/obra-access';
import { resolveTareaIdsForTaskNodes } from '@/lib/canvas/budgetGroupTasks';
import { toClientBudgetGroupId, toClientNodeId, toDbUuidFromCanvasId } from '@/lib/canvas/canvasSupabaseMapper';
import { MAX_OFERTORES_POR_PLIEGO } from '@/lib/cliente/pliegoPresupuesto';
import { contratistasDeOrg, planificarPedidos, type FilaPedido } from '@/lib/obras/pedidos-precio';
import { avisarSocio } from '@/lib/services/aviso-socio';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const schema = z.object({
  tareas: z.array(z.string().min(1).max(80)).min(1).max(300),
  socios: z.array(z.string().uuid()).max(MAX_OFERTORES_POR_PLIEGO).default([]),
  bolsaPliegoId: z.string().min(1).max(80).nullish(),
  mensaje: z.string().trim().max(1000).optional(),
}).refine((data) => data.socios.length > 0 || data.bolsaPliegoId, { message: 'Elegí al menos un contratista o la bolsa.' });

type Params = { params: Promise<{ id: string }> };
const fail = (error: unknown) => {
  if (!(error instanceof ObraAccessError)) console.error('[pedidos-precio]', error);
  return NextResponse.json({ ok: false, error: error instanceof ObraAccessError ? error.message : 'No se pudo completar el pedido de precio.' },
    { status: error instanceof ObraAccessError ? error.status : 503 });
};

async function pedidosDe(db: any, tareaIds: string[]): Promise<FilaPedido[]> {
  const rows: FilaPedido[] = [];
  for (let index = 0; index < tareaIds.length; index += 50) {
    const ids = tareaIds.slice(index, index + 50);
    for (let from = 0; ; from += 500) {
      const result = await db.from('tareas_presupuestos').select('id, tarea_id, socio_id, estado').in('tarea_id', ids).order('id').range(from, from + 499);
      if (result.error) throw result.error;
      rows.push(...(result.data ?? []));
      if ((result.data ?? []).length < 500) break;
    }
  }
  return rows;
}

/** Contratistas propios y pedidos ya hechos, por tarea del plan. */
export async function GET(_request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const { supabase, orgId } = await requireObraAccess(id, true);
    const db = supabase as any;
    const [contratistas, tareas, grupos] = await Promise.all([
      contratistasDeOrg(db, orgId),
      db.from('tareas').select('id, canvas_node_id').eq('obra_id', id).not('canvas_node_id', 'is', null).limit(1000),
      db.from('canvas_budget_groups').select('id, bolsa_publicada').eq('obra_id', id),
    ]);
    if (tareas.error) throw tareas.error;
    const nodo = new Map<string, string>((tareas.data ?? []).map((row: any) => [row.id, toClientNodeId(row.canvas_node_id)]));
    const pedidos = (await pedidosDe(db, [...nodo.keys()])).map((row) => ({ tarea: nodo.get(row.tarea_id!), socioId: row.socio_id, estado: row.estado ?? 'PENDIENTE' }));
    return NextResponse.json({
      ok: true, contratistas, pedidos, bolsaDisponible: !grupos.error,
      enBolsa: (grupos.data ?? []).filter((row: any) => row.bolsa_publicada).map((row: any) => toClientBudgetGroupId(row.id)),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const { supabase, user, orgId } = await requireObraAccess(id, true);
    const db = supabase as any;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new ObraAccessError(400, parsed.error.issues[0]?.message ?? 'Pedido inválido.');
    const input = parsed.data;
    let nodeIds: string[];
    let grupoId: string | null = null;
    try {
      nodeIds = [...new Set(input.tareas.map(toDbUuidFromCanvasId))];
      if (input.bolsaPliegoId) grupoId = toDbUuidFromCanvasId(input.bolsaPliegoId);
    } catch { throw new ObraAccessError(400, 'Hay tareas o pliegos inválidos.'); }

    // La consulta filtra por obra: una tarea ajena queda afuera y frena el pedido.
    const { canvasToTarea, error } = await resolveTareaIdsForTaskNodes(db, id, nodeIds);
    if (error) throw new Error(error);
    if (nodeIds.some((node) => !canvasToTarea.has(node))) throw new ObraAccessError(409, 'Primero publicá todas las tareas del pliego.');
    const tareaIds = nodeIds.map((node) => canvasToTarea.get(node)!.id);

    const socios = [...new Set(input.socios)];
    if (socios.length) {
      const propios = new Set((await contratistasDeOrg(db, orgId)).map((row) => row.id));
      if (socios.some((socio) => !propios.has(socio))) throw new ObraAccessError(403, 'Solo podés pedir precio a contratistas de tu agenda o tus cuadrillas.');
    }
    const existentes = await pedidosDe(db, tareaIds);
    const abiertos = new Set(existentes.filter((row) => row.socio_id && String(row.estado).toUpperCase() !== 'RECHAZADO').map((row) => row.socio_id!));
    if (new Set([...abiertos, ...socios]).size > MAX_OFERTORES_POR_PLIEGO && socios.some((socio) => !abiertos.has(socio))) {
      throw new ObraAccessError(409, `Cada pliego admite hasta ${MAX_OFERTORES_POR_PLIEGO} contratistas.`);
    }

    const plan = planificarPedidos(tareaIds, socios, existentes);
    const nodos = await db.from('canvas_nodes').select('id, capital_currency, budget_group_id, metadata').eq('obra_id', id).eq('type', 'tarea').limit(1000);
    if (nodos.error) throw nodos.error;
    const nodoPorTarea = new Map<string, any>((nodos.data ?? []).flatMap((row: any) => canvasToTarea.has(row.id) ? [[canvasToTarea.get(row.id)!.id, row]] : []));
    // El precio se pide en la moneda del plan, para que después se pueda comparar y adjudicar.
    const monedaPlan = (nodos.data ?? []).find((row: any) => row.capital_currency)?.capital_currency ?? 'ARS';
    const now = new Date().toISOString();
    const datos = (tareaId: string) => {
      const nodo = nodoPorTarea.get(tareaId);
      const cantidad = Number(nodo?.metadata?.cantidad);
      return {
        monto: 0, moneda: nodo?.capital_currency ?? monedaPlan, estado: 'PENDIENTE', dias_reales: null, updated_at: now,
        cantidad: Number.isFinite(cantidad) && cantidad > 0 ? cantidad : null,
        unidad: typeof nodo?.metadata?.unidad === 'string' ? nodo.metadata.unidad : null,
        notas: JSON.stringify({ canvas_budget_group_id: nodo?.budget_group_id ? toClientBudgetGroupId(nodo.budget_group_id) : undefined, mensaje: input.mensaje || undefined, origen: 'pedido' }),
      };
    };
    const avisar = new Set<string>();
    if (plan.crear.length) {
      const inserted = await db.from('tareas_presupuestos').insert(plan.crear.map(({ tareaId, socioId }) => ({ tarea_id: tareaId, socio_id: socioId, ...datos(tareaId) })));
      if (inserted.error?.code === '23505') throw new ObraAccessError(409, 'Alguien ya hizo parte de este pedido. Recargá para ver el estado.');
      if (inserted.error) throw inserted.error;
      plan.crear.forEach((row) => avisar.add(row.socioId));
    }
    for (const pedidoId of plan.reabrir) {
      const row = existentes.find((item) => item.id === pedidoId)!;
      const updated = await db.from('tareas_presupuestos').update(datos(row.tarea_id!)).eq('id', pedidoId).eq('estado', row.estado);
      if (updated.error) throw updated.error;
      avisar.add(row.socio_id!);
    }

    const avisos: string[] = [];
    let enBolsa = false;
    if (grupoId) {
      const result = await db.from('canvas_budget_groups').update({ bolsa_publicada: true, status: 'enviado', pliego_publicado_at: now, updated_at: now })
        .eq('id', grupoId).eq('obra_id', id).select('id');
      if (result.error?.code === '23514') avisos.push('No se pudo publicar en la bolsa: el plan quedó fijo por la ronda.');
      else if (result.error || !result.data?.length) avisos.push('No se pudo publicar en la bolsa.');
      else enBolsa = true;
    } else {
      const grupos = [...new Set(tareaIds.map((tarea) => nodoPorTarea.get(tarea)?.budget_group_id).filter(Boolean))];
      if (grupos.length && avisar.size) await db.from('canvas_budget_groups').update({ status: 'enviado', updated_at: now }).in('id', grupos).eq('obra_id', id).eq('status', 'borrador');
    }

    if (avisar.size) {
      const obra = await db.from('obras').select('name').eq('id', id).maybeSingle();
      const sent = await Promise.all([...avisar].map((socioId) => avisarSocio(db, {
        orgId, obraId: id, remitenteId: user.id, socioId, tipo: 'presupuesto_solicitado', titulo: 'Te pidieron precio',
        mensaje: `Cotizá los trabajos de «${obra.data?.name ?? 'la obra'}» desde Presupuestos.${input.mensaje ? ` ${input.mensaje}` : ''}`,
      })));
      if (sent.some((ok) => !ok)) avisos.push('El pedido quedó hecho, pero algún aviso no salió.');
    }
    if (plan.adjudicadas.length) avisos.push(`${plan.adjudicadas.length} ${plan.adjudicadas.length === 1 ? 'tarea ya estaba adjudicada' : 'tareas ya estaban adjudicadas'}.`);
    const contratistas = avisar.size;
    if (!contratistas && !enBolsa && avisos.length && grupoId) return NextResponse.json({ ok: false, error: avisos.join(' ') }, { status: 409 });
    return NextResponse.json({ ok: true, contratistas, pedidos: plan.crear.length + plan.reabrir.length, yaPedidos: plan.yaPedidos, enBolsa, avisos });
  } catch (error) { return fail(error); }
}
