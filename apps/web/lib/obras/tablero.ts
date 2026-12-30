import { STAGES, planDate, stageStatus, viewPlan, type Plan, type StageId } from './planner';

export type BoardTask = { id: string; estado: string | null; canvas_node_id: string | null };
export type BoardQuote = { tarea_id: string | null; monto: number | string; moneda: string | null; estado: string | null; created_at?: string | null };
export type BoardInput = {
  id: string; name: string;
  /** null cuando no se pudo leer: se muestra "Sin datos", no cero. */
  plan: Plan | null; tasks: BoardTask[] | null; quotes: BoardQuote[] | null;
  /** Trabajos con algún bloque presentado para revisar. */
  waiting: string[] | null; rounds: number | null; inFeed: boolean;
};
export type BoardMoney = { amount: number; currency: string };
export type BoardPending = { label: string; view: StageId };
export type BoardRow = {
  id: string; name: string;
  stage: { id: StageId; label: string } | null;
  progress: { done: number; total: number } | null;
  /** Último día del plan, contado desde el día 1. */
  endDay: number | null;
  /** Fecha final, solo si la obra tiene fecha de inicio. */
  endDate: string | null;
  planned: BoardMoney | null;
  awarded: { totals: BoardMoney[]; tasks: number } | null;
  toCertify: number | null;
  rehearsalRound: boolean | null;
  inFeed: boolean;
  pending: BoardPending[];
};

const APPROVED = ['aprobado', 'aceptado'];
const is = (value: string | null, options: string[]) => options.includes((value ?? '').toLowerCase());
const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** Suma por moneda. Si un trabajo tiene más de una oferta aprobada cuenta solo la última. */
function awardedTotals(quotes: BoardQuote[]): NonNullable<BoardRow['awarded']> {
  const byTask = new Map<string, BoardQuote>();
  for (const quote of quotes) {
    if (!quote.tarea_id || !is(quote.estado, APPROVED)) continue;
    const previous = byTask.get(quote.tarea_id);
    if (!previous || (quote.created_at ?? '') >= (previous.created_at ?? '')) byTask.set(quote.tarea_id, quote);
  }
  const totals = new Map<string, number>();
  for (const quote of byTask.values()) {
    const amount = Number(quote.monto);
    if (quote.moneda && Number.isFinite(amount)) totals.set(quote.moneda.toUpperCase(), (totals.get(quote.moneda.toUpperCase()) ?? 0) + amount);
  }
  return { totals: [...totals].map(([currency, amount]) => ({ currency, amount })), tasks: byTask.size };
}

export function boardRow(input: BoardInput): BoardRow {
  const { plan, tasks, quotes } = input;
  const view = plan && viewPlan(plan);
  const rows = view?.phases.flatMap((phase) => phase.rows) ?? [];
  const costed = rows.filter((row) => row.task.capitalAmount != null);
  const oneCurrency = new Set(costed.map((row) => row.task.capitalCurrency ?? view?.currency)).size === 1;
  const timed = rows.length > 0 && rows.every((row) => row.task.duracionDias);
  const awarded = quotes && awardedTotals(quotes);
  const approved = new Set((quotes ?? []).filter((quote) => is(quote.estado, APPROVED)).map((quote) => quote.tarea_id));
  const validated = tasks?.filter((task) => task.estado === 'validada').length ?? 0;
  const published = new Set((tasks ?? []).flatMap((task) => (task.canvas_node_id ? ['cn-' + task.canvas_node_id.toLowerCase()] : [])));
  const publishedCount = plan?.nodes.filter((node) => published.has(node.id)).length ?? 0;

  let stage: BoardRow['stage'] = null;
  if (view && tasks && quotes) {
    const status = stageStatus(view, {
      rounds: input.rounds ?? 0, published: publishedCount, approved: approved.size,
      started: tasks.filter((task) => task.estado !== 'pendiente').length, validated,
    });
    // Las rondas son opcionales: no marcan por dónde va la obra.
    const path = STAGES.filter((item) => item.id !== 'ronda-inicial' && item.id !== 'ronda');
    const reached = path.reduce((last, item, index) => (status[item.id].state === 'listo' || status[item.id].state === 'en_curso' ? index : last), 0);
    const current = path[Math.min(path.length - 1, status[path[reached].id].state === 'listo' ? reached + 1 : reached)];
    stage = { id: current.id, label: current.label };
  }

  const toCertify = tasks && input.waiting
    ? new Set([...tasks.filter((task) => task.estado === 'para_validar').map((task) => task.id), ...input.waiting]).size : null;
  const toReview = new Set((quotes ?? []).filter((quote) => is(quote.estado, ['enviado']) && !approved.has(quote.tarea_id)).map((quote) => quote.tarea_id)).size;
  const incomplete = rows.filter((row) => !row.task.duracionDias || row.task.capitalAmount == null).length;
  const total = Math.max(rows.length, tasks?.length ?? 0);

  const pending: BoardPending[] = [];
  if (toCertify) pending.push({ label: count(toCertify, 'trabajo por certificar', 'trabajos por certificar'), view: 'certificacion' });
  if (toReview) pending.push({ label: count(toReview, 'trabajo con ofertas por revisar', 'trabajos con ofertas por revisar'), view: 'aprobacion' });
  if (tasks && rows.length > publishedCount) pending.push({ label: count(rows.length - publishedCount, 'tarea sin publicar', 'tareas sin publicar'), view: 'pliegos' });
  if (incomplete) pending.push({ label: count(incomplete, 'tarea sin plazo o costo', 'tareas sin plazo o costo'), view: 'plan' });
  if (view && !rows.length) pending.push({ label: 'Falta cargar el plan', view: 'fases' });

  return {
    id: input.id, name: input.name, stage,
    progress: view && tasks && total ? { done: validated, total } : null,
    endDay: view && timed ? view.days : null,
    endDate: view && timed && plan?.fechaInicio ? planDate(plan.fechaInicio, view.days - 1).toLocaleDateString('es-AR') : null,
    planned: view && costed.length && oneCurrency ? { amount: view.cost, currency: costed[0].task.capitalCurrency ?? view.currency } : null,
    awarded, toCertify, rehearsalRound: input.rounds == null ? null : input.rounds > 0, inFeed: input.inFeed, pending,
  };
}
