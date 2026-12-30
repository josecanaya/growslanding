import { computeGlobalTaskSchedule } from '@/components/cliente/canvas-editor/buildCronogramaItems';
import type { CanvasBudgetGroup, CanvasNode, CanvasPrecedenceEdge } from '@/lib/types/canvasMultinivel';

/** Parte editable de la obra. Todas las operaciones devuelven un plan nuevo. */
export type Plan = { nodes: CanvasNode[]; edges: CanvasPrecedenceEdge[]; budgetGroups: CanvasBudgetGroup[]; fechaInicio?: string | null };
export type PlanRow = { task: CanvasNode; start: number; end: number; critical: boolean };
export type PlanPhase = { id: string | null; title: string; rows: PlanRow[]; start: number; end: number; cost: number };
export type PlanView = { phases: PlanPhase[]; days: number; cost: number; currency: string; tasks: number; critical: number };
export type TaskChanges = Partial<Pick<CanvasNode, 'title' | 'duracionDias' | 'capitalAmount' | 'descripcion' | 'cantidad' | 'unidad' | 'precioUnitario'>>;

const isPrecedence = (edge: CanvasPrecedenceEdge) => !edge.relation || edge.relation === 'precede';
export const newId = (prefix: 'cn' | 'ce' | 'bg') => `${prefix}-${crypto.randomUUID()}`;
export const link = (sourceId: string, targetId: string): CanvasPrecedenceEdge => ({ id: newId('ce'), sourceId, targetId, critical: false });

export const roundCents = (value: number) => Math.round(value * 100) / 100;

/** Fecha del día `day` del plan (0 = primer día), en días corridos. */
export function planDate(start: string, day: number): Date {
  const [year, month, date] = start.split('-').map(Number);
  return new Date(year, month - 1, date + day);
}

/** Cuánto se gasta por mes, repartiendo el costo de cada tarea parejo entre sus días. */
export function disbursements(view: PlanView, start?: string | null): { label: string; amount: number }[] {
  const months = new Map<string, { order: number; amount: number }>();
  for (const row of view.phases.flatMap((phase) => phase.rows)) {
    const cost = Number(row.task.capitalAmount ?? 0);
    if (!cost) continue;
    const length = Math.max(1, row.end - row.start);
    for (let day = row.start; day < row.start + length; day += 1) {
      const date = start ? planDate(start, day) : null;
      const order = date ? date.getFullYear() * 12 + date.getMonth() : Math.floor(day / 30);
      const label = date ? date.toLocaleDateString('es-AR', { month: 'short', year: 'numeric' }) : `Mes ${order + 1}`;
      const item = months.get(label) ?? { order, amount: 0 };
      item.amount += cost / length;
      months.set(label, item);
    }
  }
  return [...months].sort((a, b) => a[1].order - b[1].order).map(([label, item]) => ({ label, amount: item.amount }));
}

/** Fase de una tarea: el contenedor que cuelga directo de la obra. */
export function phaseIdOf(nodes: CanvasNode[], nodeId: string): string | null {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let current = byId.get(nodeId);
  while (current?.parentId && byId.has(current.parentId)) current = byId.get(current.parentId);
  return current && current.type !== 'tarea' && current.type !== 'estado' ? current.id : null;
}

export function planCurrency(nodes: CanvasNode[]): string {
  return nodes.find((node) => node.type === 'tarea' && node.capitalAmount != null)?.capitalCurrency ?? 'USD';
}

/** Fases ordenadas por cuándo terminan, con sus tareas programadas por dependencias. Las fases vacías van al final. */
export function viewPlan(plan: Plan): PlanView {
  const schedule = computeGlobalTaskSchedule(plan.nodes, plan.edges);
  const rows = new Map<string | null, PlanRow[]>();
  for (const task of plan.nodes) {
    if (task.type !== 'tarea') continue;
    const slot = schedule.get(task.id) ?? { es: 0, ef: Math.max(1, task.duracionDias ?? 1), isCritical: false };
    const phase = phaseIdOf(plan.nodes, task.id);
    rows.set(phase, [...(rows.get(phase) ?? []), { task, start: slot.es, end: slot.ef, critical: slot.isCritical }]);
  }
  const containers = plan.nodes.filter((node) => node.parentId == null && node.type !== 'tarea' && node.type !== 'estado');
  const phases = [...containers.map((node) => ({ id: node.id as string | null, title: node.title })),
    ...(rows.has(null) ? [{ id: null, title: 'Sin fase' }] : [])].map((phase) => {
    const own = (rows.get(phase.id) ?? []).sort((a, b) => a.start - b.start || a.end - b.end || a.task.title.localeCompare(b.task.title, 'es', { numeric: true }));
    return {
      ...phase, rows: own,
      start: own.length ? Math.min(...own.map((row) => row.start)) : 0,
      end: Math.max(0, ...own.map((row) => row.end)),
      cost: own.reduce((sum, row) => sum + Number(row.task.capitalAmount ?? 0), 0),
    };
  }).sort((a, b) => Number(!a.rows.length) - Number(!b.rows.length) || a.end - b.end);
  const all = phases.flatMap((phase) => phase.rows);
  return {
    phases, currency: planCurrency(plan.nodes), tasks: all.length,
    days: Math.max(0, ...phases.map((phase) => phase.end)),
    cost: phases.reduce((sum, phase) => sum + phase.cost, 0),
    critical: all.filter((row) => row.critical).length,
  };
}

export function groupForPhase(plan: Plan, phaseId: string | null): { plan: Plan; groupId?: string } {
  const phase = plan.nodes.find((node) => node.id === phaseId);
  if (!phase) return { plan };
  const used = plan.nodes.find((node) => node.type === 'tarea' && node.budgetGroupId && phaseIdOf(plan.nodes, node.id) === phaseId)?.budgetGroupId;
  const existing = used ?? plan.budgetGroups.find((group) => group.name === phase.title)?.id;
  if (existing) return { plan, groupId: existing };
  const group: CanvasBudgetGroup = { id: newId('bg'), name: phase.title, createdAt: new Date().toISOString(), status: 'borrador' };
  return { plan: { ...plan, budgetGroups: [...plan.budgetGroups, group] }, groupId: group.id };
}

/**
 * Sin vínculos entre fases, el cronograma las encadena solo. El primer vínculo explícito apaga esa
 * cadena, así que antes la dejamos escrita para que ninguna fase se corra al día 1.
 */
export function keepPhaseOrder(plan: Plan): Plan {
  const tasks = new Set(plan.nodes.filter((node) => node.type === 'tarea').map((node) => node.id));
  const taskEdges = plan.edges.filter((edge) => tasks.has(edge.sourceId) && tasks.has(edge.targetId));
  if (taskEdges.some((edge) => phaseIdOf(plan.nodes, edge.sourceId) !== phaseIdOf(plan.nodes, edge.targetId))) return plan;
  const phases = viewPlan(plan).phases.filter((phase) => phase.id && phase.rows.length);
  const added = phases.slice(1).flatMap((phase, index) => {
    const last = phases[index].rows.filter((row) => row.end === phases[index].end);
    const first = phase.rows.filter((row) => !taskEdges.some((edge) => edge.targetId === row.task.id));
    return last.flatMap((from) => first.map((to) => link(from.task.id, to.task.id)));
  });
  return added.length ? { ...plan, edges: [...plan.edges, ...added] } : plan;
}

export function addPhase(plan: Plan, title: string): Plan {
  const count = plan.nodes.filter((node) => node.parentId == null).length;
  const phase: CanvasNode = {
    id: newId('cn'), parentId: null, level: 1, type: 'etapa', title: title.trim(),
    position: { x: count * 320, y: 0 }, createdAt: new Date().toISOString(),
  };
  return groupForPhase({ ...plan, nodes: [...plan.nodes, phase] }, phase.id).plan;
}

/** Suma una tarea a continuación de lo último de su fase, o de la fase anterior si está vacía. */
export function addTask(plan: Plan, phaseId: string | null, input: { title: string; days: number; cost?: number | null }): Plan {
  const { phases, currency } = viewPlan(plan);
  const index = phases.findIndex((phase) => phase.id === phaseId);
  const previous = phases.slice(0, index + 1).reverse().find((phase) => phase.rows.length);
  const after = previous?.rows.reduce((last, row) => (row.end >= last.end ? row : last));
  const grouped = groupForPhase(after && phaseIdOf(plan.nodes, after.task.id) !== phaseId ? keepPhaseOrder(plan) : plan, phaseId);
  const parent = plan.nodes.find((node) => node.id === phaseId);
  const task: CanvasNode = {
    id: newId('cn'), parentId: phaseId, level: (parent?.level ?? 0) + 1, type: 'tarea', title: input.title.trim(),
    duracionDias: Math.max(1, Math.round(input.days)), estadoTarea: 'pendiente', checklist: [],
    position: { x: (phases[index]?.rows.length ?? 0) * 280, y: 0 }, createdAt: new Date().toISOString(),
    ...(grouped.groupId ? { budgetGroupId: grouped.groupId } : {}),
    ...(input.cost != null ? { capitalAmount: input.cost, capitalCurrency: currency } : {}),
  };
  return {
    ...grouped.plan, nodes: [...grouped.plan.nodes, task],
    edges: after ? [...grouped.plan.edges, link(after.task.id, task.id)] : grouped.plan.edges,
  };
}

export function updateNode(plan: Plan, id: string, changes: TaskChanges): Plan {
  const currency = planCurrency(plan.nodes);
  return { ...plan, nodes: plan.nodes.map((node) => {
    if (node.id !== id) return node;
    const next = { ...node, ...changes };
    // Cantidad por precio manda sobre el total; si se escribe el total, el precio se ajusta.
    if (('cantidad' in changes || 'precioUnitario' in changes) && next.cantidad != null && next.precioUnitario != null) {
      next.capitalAmount = roundCents(next.cantidad * next.precioUnitario);
    } else if ('capitalAmount' in changes && next.precioUnitario != null) {
      next.precioUnitario = next.capitalAmount != null && next.cantidad ? roundCents(next.capitalAmount / next.cantidad) : null;
    }
    return next.capitalAmount != null ? { ...next, capitalCurrency: node.capitalCurrency ?? currency } : next;
  }) };
}

export function moveTask(plan: Plan, id: string, phaseId: string): Plan {
  const grouped = groupForPhase(plan, phaseId);
  const phase = plan.nodes.find((node) => node.id === phaseId);
  if (!phase) return plan;
  return { ...grouped.plan, nodes: grouped.plan.nodes.map((node) => node.id === id
    ? { ...node, parentId: phaseId, level: phase.level + 1, budgetGroupId: grouped.groupId } : node) };
}

/** Borra la tarea o la fase entera. Lo que venía antes queda unido con lo que venía después. */
export function removeNode(plan: Plan, id: string): Plan {
  const gone = new Set([id]);
  for (let size = 0; size !== gone.size;) {
    size = gone.size;
    for (const node of plan.nodes) if (node.parentId && gone.has(node.parentId)) gone.add(node.id);
  }
  let edges = plan.edges;
  for (const lost of gone) {
    const before = edges.filter((edge) => isPrecedence(edge) && edge.targetId === lost).map((edge) => edge.sourceId);
    const after = edges.filter((edge) => isPrecedence(edge) && edge.sourceId === lost).map((edge) => edge.targetId);
    edges = edges.filter((edge) => edge.sourceId !== lost && edge.targetId !== lost);
    for (const from of before) for (const to of after) {
      if (from !== to && !edges.some((edge) => edge.sourceId === from && edge.targetId === to)) edges = [...edges, link(from, to)];
    }
  }
  return { ...plan, edges, nodes: plan.nodes.filter((node) => !gone.has(node.id)) };
}

export function predecessorsOf(plan: Plan, id: string): CanvasNode[] {
  const sources = new Set(plan.edges.filter((edge) => isPrecedence(edge) && edge.targetId === id).map((edge) => edge.sourceId));
  return plan.nodes.filter((node) => node.type === 'tarea' && sources.has(node.id));
}

/** Tareas que pueden ir antes de `id` sin armar un círculo. */
export function possiblePredecessors(plan: Plan, id: string): CanvasNode[] {
  const blocked = new Set([id]);
  for (let size = 0; size !== blocked.size;) {
    size = blocked.size;
    for (const edge of plan.edges) if (blocked.has(edge.sourceId)) blocked.add(edge.targetId);
  }
  for (const node of predecessorsOf(plan, id)) blocked.add(node.id);
  return plan.nodes.filter((node) => node.type === 'tarea' && !blocked.has(node.id));
}

export function addPredecessor(plan: Plan, id: string, sourceId: string): Plan {
  if (!possiblePredecessors(plan, id).some((node) => node.id === sourceId)) return plan;
  const base = phaseIdOf(plan.nodes, id) === phaseIdOf(plan.nodes, sourceId) ? plan : keepPhaseOrder(plan);
  // La cadena entre fases puede haber creado justo este vínculo, o su inverso.
  if (!possiblePredecessors(base, id).some((node) => node.id === sourceId)) {
    return predecessorsOf(base, id).some((node) => node.id === sourceId) ? base : { ...plan, edges: [...plan.edges, link(sourceId, id)] };
  }
  return { ...base, edges: [...base.edges, link(sourceId, id)] };
}

export function removePredecessor(plan: Plan, id: string, sourceId: string): Plan {
  return { ...plan, edges: plan.edges.filter((edge) => !(isPrecedence(edge) && edge.sourceId === sourceId && edge.targetId === id)) };
}

export const STAGES = [
  { id: 'ronda-inicial', label: 'Ronda inicial' },
  { id: 'fases', label: 'Ingeniería general' },
  { id: 'plan', label: 'Ingeniería de detalle' },
  { id: 'ronda', label: 'Ronda de obra' },
  { id: 'pliegos', label: 'Pliegos' },
  { id: 'aprobacion', label: 'Aprobación' },
  { id: 'ejecucion', label: 'Ejecución' },
  { id: 'certificacion', label: 'Certificación' },
] as const;
export type StageId = typeof STAGES[number]['id'];
export type StageStatus = { state: 'listo' | 'en_curso' | 'pendiente' | 'no_disponible'; note: string };
export type Progress = { rounds: number; published: number; approved: number; started: number; validated: number };

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Estado de cada etapa según lo que la obra tiene cargado de verdad. */
export function stageStatus(view: PlanView, progress: Progress): Record<StageId, StageStatus> {
  const phases = view.phases.filter((phase) => phase.id);
  const rows = view.phases.flatMap((phase) => phase.rows);
  const complete = rows.filter((row) => row.task.duracionDias && row.task.capitalAmount != null).length;
  const planned = rows.length > 0 && complete === rows.length && phases.every((phase) => phase.rows.length);
  const part = (done: number, note: string): StageStatus => ({
    state: done > 0 && done >= view.tasks ? 'listo' : done > 0 ? 'en_curso' : 'pendiente', note: done > 0 ? note : 'Pendiente',
  });
  return {
    'ronda-inicial': { state: 'no_disponible', note: 'Próximamente' },
    fases: { state: phases.length ? 'listo' : 'en_curso', note: phases.length ? plural(phases.length, 'fase', 'fases') : 'Empezá acá' },
    plan: { state: planned ? 'listo' : phases.length ? 'en_curso' : 'pendiente', note: rows.length && !planned ? `${complete} de ${rows.length} completas` : rows.length ? plural(rows.length, 'tarea', 'tareas') : 'Pendiente' },
    ronda: { state: progress.rounds ? 'listo' : 'pendiente', note: progress.rounds ? 'Abierta' : 'Pendiente' },
    pliegos: part(progress.published, `${progress.published} de ${view.tasks} publicadas`),
    aprobacion: part(progress.approved, `${progress.approved} de ${view.tasks} aprobadas`),
    ejecucion: part(progress.started, `${progress.started} de ${view.tasks} iniciadas`),
    certificacion: part(progress.validated, `${progress.validated} de ${view.tasks} validadas`),
  };
}
