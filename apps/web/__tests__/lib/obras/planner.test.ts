import { describe, expect, it } from 'vitest';
import { persistedToSupabaseRows } from '@/lib/canvas/canvasSupabaseMapper';
import { addPhase, addPredecessor, addTask, moveTask, phaseIdOf, possiblePredecessors, predecessorsOf, removeNode, stageStatus, updateNode, viewPlan, type Plan } from '@/lib/obras/planner';

const empty: Plan = { nodes: [], edges: [], budgetGroups: [] };
const byTitle = (plan: Plan, title: string) => plan.nodes.find((node) => node.title === title)!;
const slot = (plan: Plan, title: string) => {
  const row = viewPlan(plan).phases.flatMap((phase) => phase.rows).find((item) => item.task.title === title)!;
  return [row.start, row.end];
};
function sample() {
  let plan = addPhase(addPhase(empty, 'Fundaciones'), 'Estructura');
  plan = addTask(plan, byTitle(plan, 'Fundaciones').id, { title: 'Excavar', days: 4, cost: 100 });
  plan = addTask(plan, byTitle(plan, 'Fundaciones').id, { title: 'Hormigonar', days: 3 });
  return addTask(plan, byTitle(plan, 'Estructura').id, { title: 'Columnas', days: 5, cost: 50 });
}

describe('planificador de obra', () => {
  it('encadena las tareas nuevas y las guarda en el pliego de su fase', () => {
    const plan = sample();
    expect([slot(plan, 'Excavar'), slot(plan, 'Hormigonar'), slot(plan, 'Columnas')]).toEqual([[0, 4], [4, 7], [7, 12]]);
    expect(viewPlan(plan)).toMatchObject({ days: 12, cost: 150, tasks: 3, critical: 3 });
    expect(plan.budgetGroups.map((group) => group.name)).toEqual(['Fundaciones', 'Estructura']);
    expect(byTitle(plan, 'Columnas').budgetGroupId).toBe(plan.budgetGroups[1].id);
  });

  it('genera filas que el servidor puede guardar', () => {
    const rows = persistedToSupabaseRows(crypto.randomUUID(), crypto.randomUUID(), { v: 4, obraNombre: 'Obra', pathIds: [], projectKind: 'edificio_multifamiliar', ...sample() });
    expect([rows.nodes.length, rows.edges.length, rows.budgetGroupTasks.length]).toEqual([5, 2, 3]);
  });

  it('no permite dependencias circulares', () => {
    const plan = sample();
    const first = byTitle(plan, 'Excavar').id;
    expect(possiblePredecessors(plan, first)).toEqual([]);
    expect(addPredecessor(plan, first, byTitle(plan, 'Columnas').id)).toBe(plan);
  });

  it('al borrar una tarea une la anterior con la siguiente', () => {
    const before = sample();
    const plan = removeNode(before, byTitle(before, 'Hormigonar').id);
    expect(predecessorsOf(plan, byTitle(plan, 'Columnas').id).map((node) => node.title)).toEqual(['Excavar']);
    expect(slot(plan, 'Columnas')).toEqual([4, 9]);
  });

  it('borrar una fase se lleva solo sus tareas', () => {
    const before = sample();
    const plan = removeNode(before, byTitle(before, 'Fundaciones').id);
    expect(plan.nodes.map((node) => node.title)).toEqual(['Estructura', 'Columnas']);
    expect(plan.edges).toEqual([]);
  });

  it('mueve la tarea de fase junto con su pliego', () => {
    const before = sample();
    const target = byTitle(before, 'Estructura').id;
    const plan = moveTask(before, byTitle(before, 'Hormigonar').id, target);
    expect(phaseIdOf(plan.nodes, byTitle(plan, 'Hormigonar').id)).toBe(target);
    expect(byTitle(plan, 'Hormigonar').budgetGroupId).toBe(byTitle(plan, 'Columnas').budgetGroupId);
  });

  it('el primer vínculo entre fases no corre las demás fases al inicio', () => {
    const built = sample();
    // Obra armada en el lienzo: fases encadenadas sin vínculos escritos entre ellas.
    const canvas = { ...built, edges: built.edges.filter((edge) => edge.targetId !== byTitle(built, 'Columnas').id) };
    expect(slot(canvas, 'Columnas')).toEqual([7, 12]);
    const withPhase = addPhase(canvas, 'Techo');
    const plan = addTask(withPhase, byTitle(withPhase, 'Techo').id, { title: 'Chapas', days: 2 });
    expect([slot(plan, 'Columnas'), slot(plan, 'Chapas')]).toEqual([[7, 12], [12, 14]]);
  });

  it('marca cada etapa según lo que está cargado', () => {
    const none = { rounds: 0, published: 0, approved: 0, started: 0, validated: 0 };
    expect(stageStatus(viewPlan(empty), none).fases.note).toBe('Empezá acá');
    const plan = sample();
    expect(stageStatus(viewPlan(plan), none).plan).toEqual({ state: 'en_curso', note: '2 de 3 completas' });
    const priced = updateNode(plan, byTitle(plan, 'Hormigonar').id, { capitalAmount: 10 });
    const status = stageStatus(viewPlan(priced), { ...none, published: 3, approved: 1 });
    expect([status.plan.state, status.pliegos.state, status.aprobacion.state, status.ejecucion.state]).toEqual(['listo', 'listo', 'en_curso', 'pendiente']);
  });
});
