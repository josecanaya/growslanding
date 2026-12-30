import type { CanvasNode } from '@/lib/types/canvasMultinivel';
import { groupForPhase, keepPhaseOrder, link, newId, type Plan } from './planner';
import { clean, type SheetRow } from './planilla';

/** Suma las filas de la planilla al plan. `chain` pone las tareas de cada etapa una detrás de otra. */
export function importRows(plan: Plan, rows: SheetRow[], { currency, chain }: { currency: string; chain: boolean }): { plan: Plan; skippedLinks: number } {
  const valid = rows.filter((row) => row.nombre);
  if (!valid.length) return { plan, skippedLinks: 0 };
  let next = plan.nodes.some((node) => node.type === 'tarea') ? keepPhaseOrder(plan) : plan;
  const phases = new Map(next.nodes.filter((node) => node.parentId == null && node.type !== 'tarea' && node.type !== 'estado').map((node) => [clean(node.title), node]));
  const now = new Date().toISOString();
  const byKey = new Map<string, string>();
  const placed: { row: SheetRow; id: string; phase: string }[] = [];
  const nodes: CanvasNode[] = [];
  const counts = new Map<string, number>();
  for (const row of valid) {
    let phase = phases.get(clean(row.fase));
    if (!phase) {
      phase = { id: newId('cn'), parentId: null, level: 1, type: 'etapa', title: row.fase, position: { x: phases.size * 320, y: 0 }, createdAt: now };
      phases.set(clean(row.fase), phase);
      next = { ...next, nodes: [...next.nodes, phase] };
    }
    const grouped = groupForPhase(next, phase.id);
    next = grouped.plan;
    const order = counts.get(phase.id) ?? 0;
    counts.set(phase.id, order + 1);
    const id = newId('cn');
    nodes.push({
      id, parentId: phase.id, level: phase.level + 1, type: 'tarea', title: row.nombre, estadoTarea: 'pendiente', checklist: [],
      position: { x: order * 280, y: 0 }, createdAt: now, budgetGroupId: grouped.groupId,
      ...(row.dias != null ? { duracionDias: row.dias } : {}), ...(row.codigo ? { codigo: row.codigo } : {}),
      ...(row.cantidad != null ? { cantidad: row.cantidad } : {}), ...(row.unidad ? { unidad: row.unidad } : {}),
      ...(row.precio != null ? { precioUnitario: row.precio } : {}),
      ...(row.importe != null ? { capitalAmount: row.importe, capitalCurrency: currency } : {}),
      ...(row.avance != null ? { avancePct: row.avance } : {}), ...(row.pagado != null ? { pagado: row.pagado } : {}),
    });
    placed.push({ row, id, phase: phase.id });
    for (const key of [clean(row.codigo), clean(row.nombre)]) if (key && !byKey.has(key)) byKey.set(key, id);
  }
  const before = new Map<string, Set<string>>();
  const edges = [...next.edges];
  let skippedLinks = 0;
  const reaches = (from: string, to: string) => {
    const queue = [from];
    const seen = new Set(queue);
    while (queue.length) {
      const current = queue.pop()!;
      if (current === to) return true;
      for (const item of before.get(current) ?? []) if (!seen.has(item)) { seen.add(item); queue.push(item); }
    }
    return false;
  };
  const connect = (from: string, to: string) => {
    if (before.get(to)?.has(from)) return;
    if (reaches(from, to)) { skippedLinks += 1; return; }
    before.set(to, new Set([...(before.get(to) ?? []), from]));
    edges.push(link(from, to));
  };
  for (const { row, id } of placed) for (const item of row.previas) {
    const from = byKey.get(clean(item));
    if (from) connect(from, id); else skippedLinks += 1;
  }
  if (chain) {
    const last = new Map<string, string>();
    for (const { row, id, phase } of placed) {
      const from = last.get(phase);
      if (from && !row.previas.length) connect(from, id);
      last.set(phase, id);
    }
  }
  return { plan: { ...next, nodes: [...next.nodes, ...nodes], edges }, skippedLinks };
}
