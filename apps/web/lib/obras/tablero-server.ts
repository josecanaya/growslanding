import type { SupabaseClient } from '@supabase/supabase-js';
import { listCanvasPlanningOrgIds, readCanvasSnapshot } from '@/lib/canvas/canvasPersistenceServer';
import { supabaseRowsToPersisted } from '@/lib/canvas/canvasSupabaseMapper';
import type { Plan } from './planner';
import { boardRow, type BoardQuote, type BoardRow, type BoardTask } from './tablero';

type Work = { id: string; name: string | null; org_id: string; visible: string | null; start: string | null };
type Query = PromiseLike<{ data: unknown; error: unknown }>;

async function readAll<T>(query: (from: number, to: number) => Query): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await query(from, from + 499);
    if (error) throw error;
    all.push(...((data ?? []) as T[]));
    if (((data ?? []) as T[]).length < 500) return all;
  }
}

async function readByIds<T>(ids: string[], query: (chunk: string[], from: number, to: number) => Query): Promise<T[]> {
  const all: T[] = [];
  for (let index = 0; index < ids.length; index += 80) {
    const chunk = ids.slice(index, index + 80);
    all.push(...await readAll<T>((from, to) => query(chunk, from, to)));
  }
  return all;
}

const orNull = <T,>(promise: Promise<T>) => promise.catch(() => null);

function groupBy<T>(items: T[] | null, key: (item: T) => string | null | undefined) {
  if (!items) return null;
  const groups = new Map<string, T[]>();
  for (const item of items) { const id = key(item); if (id) groups.set(id, [...(groups.get(id) ?? []), item]); }
  return groups;
}

/** Obras de las organizaciones donde la persona es dueña o líder aceptada. Los contratistas no entran. */
export async function loadBoard(db: SupabaseClient<any>, user: { id: string; email?: string | null }): Promise<BoardRow[]> {
  const orgs = await listCanvasPlanningOrgIds(db, user.id, user.email);
  if (!orgs.length) return [];
  const works = await readAll<Work>((from, to) => db.from('obras').select('id, name, org_id, visible:canvas_ui->publication->>visible, start:canvas_ui->>fecha_inicio')
    .in('org_id', orgs).order('updated_at', { ascending: false }).order('id').range(from, to));
  const ids = works.map((work) => work.id);
  if (!ids.length) return [];

  const [tasks, rounds] = await Promise.all([
    orNull(readByIds<BoardTask & { obra_id: string }>(ids, (chunk, from, to) => db.from('tareas').select('id, obra_id, estado, canvas_node_id').in('obra_id', chunk).order('id').range(from, to))),
    orNull(readByIds<{ obra_id: string }>(ids, (chunk, from, to) => db.from('project_rounds').select('obra_id').in('obra_id', chunk).order('id').range(from, to))),
  ]);
  const taskIds = tasks?.map((task) => task.id) ?? [];
  const [quotes, blocks] = tasks ? await Promise.all([
    orNull(readByIds<BoardQuote>(taskIds, (chunk, from, to) => db.from('tareas_presupuestos').select('tarea_id, monto, moneda, estado, created_at').in('tarea_id', chunk).order('id').range(from, to))),
    orNull(readByIds<{ tarea_id: string }>(taskIds, (chunk, from, to) => db.from('tareas_subtareas').select('tarea_id').eq('estado', 'para_validar').in('tarea_id', chunk).order('id').range(from, to))),
  ]) : [null, null];

  const plans = new Map<string, Plan>();
  for (let index = 0; index < works.length; index += 10) {
    await Promise.all(works.slice(index, index + 10).map(async (work) => {
      try {
        const { data, error } = await readCanvasSnapshot(db, work.id, work.org_id);
        if (error || !data) return;
        const { nodes, edges, budgetGroups } = supabaseRowsToPersisted(data);
        plans.set(work.id, { nodes, edges, budgetGroups, fechaInicio: /^\d{4}-\d{2}-\d{2}$/.test(work.start ?? '') ? work.start : null });
      } catch { /* La fila queda como "Sin datos". */ }
    }));
  }

  const tasksByWork = groupBy(tasks, (task) => task.obra_id);
  const workOf = new Map((tasks ?? []).map((task) => [task.id, task.obra_id]));
  const quotesByWork = groupBy(quotes, (quote) => workOf.get(quote.tarea_id ?? ''));
  const blocksByWork = groupBy(blocks, (block) => workOf.get(block.tarea_id));
  const roundsByWork = groupBy(rounds, (round) => round.obra_id);
  return works.map((work) => boardRow({
    id: work.id, name: work.name?.trim() || 'Obra sin nombre', plan: plans.get(work.id) ?? null,
    tasks: tasksByWork && (tasksByWork.get(work.id) ?? []),
    quotes: quotesByWork && (quotesByWork.get(work.id) ?? []),
    waiting: blocksByWork && (blocksByWork.get(work.id) ?? []).map((block) => block.tarea_id),
    rounds: roundsByWork && (roundsByWork.get(work.id)?.length ?? 0), inFeed: work.visible === 'true',
  }));
}
