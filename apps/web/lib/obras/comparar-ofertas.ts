import { supabaseRowsToPersisted, toClientNodeId } from '@/lib/canvas/canvasSupabaseMapper';
import type { comparableQuotes, WorkTask } from './procurement';
import { observacionDe, plazoOfertado } from './adjudicacion';
import { viewPlan, type Plan } from './planner';

type Comparisons = ReturnType<typeof comparableQuotes>;
export type OfertaComparada = Comparisons[number]['quotes'][number] & { plazo: number | null; observacion: string | null; contratista: string | null; finalObra: number | null; diferencia: number | null };
export type Comparacion = Omit<Comparisons[number], 'quotes'> & { quotes: OfertaComparada[] };

export function planDesdeSnapshot(snapshot: any): Plan {
  const data = supabaseRowsToPersisted({ obra: snapshot.obra, nodes: snapshot.nodes, edges: snapshot.edges, budgetGroups: snapshot.budgetGroups, checklistItems: snapshot.checklistItems, budgetGroupTasks: snapshot.budgetGroupTasks });
  return { nodes: data.nodes, edges: data.edges ?? [], budgetGroups: data.budgetGroups ?? [] };
}

/** Suma a cada oferta el día en que terminaría la obra si se adjudica. */
export function compararOfertas(comparisons: Comparisons, tasks: Pick<WorkTask, 'id' | 'canvas_node_id'>[], plan: Plan | null, nombres: Map<string, string>): Comparacion[] {
  const actual = plan ? viewPlan(plan).days : null;
  const finales = new Map<string, number>();
  return comparisons.map((group) => {
    const canvasId = tasks.find((task) => task.id === group.taskId)?.canvas_node_id;
    const nodeId = canvasId ? toClientNodeId(canvasId) : null;
    const enPlan = Boolean(plan && nodeId && plan.nodes.some((node) => node.id === nodeId));
    return { ...group, quotes: group.quotes.map((quote) => {
      const plazo = plazoOfertado(quote.notas, quote.dias_reales);
      let finalObra: number | null = null;
      if (enPlan && plazo != null) {
        const key = `${nodeId}:${plazo}`;
        if (!finales.has(key)) finales.set(key, viewPlan({ ...plan!, nodes: plan!.nodes.map((node) => node.id === nodeId ? { ...node, duracionDias: plazo } : node) }).days);
        finalObra = finales.get(key)!;
      }
      return { ...quote, plazo, observacion: observacionDe(quote.notas), contratista: (quote.socio_id && nombres.get(quote.socio_id)) || null, finalObra, diferencia: finalObra != null && actual != null ? finalObra - actual : null };
    }) };
  });
}
