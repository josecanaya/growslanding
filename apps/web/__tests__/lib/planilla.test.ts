import { describe, expect, it } from 'vitest';
import { detectHeader, detectMapping, parseNumber, readRows } from '@/lib/obras/planilla';
import { importRows } from '@/lib/obras/importPlan';
import { disbursements, predecessorsOf, updateNode, viewPlan, type Plan } from '@/lib/obras/planner';
import { persistedToSupabaseRows, supabaseRowsToPersisted } from '@/lib/canvas/canvasSupabaseMapper';
import { composeCanvasPersisted } from '@/lib/canvas/canvasMultinivelStorage';

const empty: Plan = { nodes: [], edges: [], budgetGroups: [] };
const read = (rows: unknown[][]) => { const header = detectHeader(rows); return readRows(rows, header, detectMapping(rows[header])); };

describe('planilla', () => {
  it.each([['1.234,56', 1234.56], ['1234,5', 1234.5], ['12.5', 12.5], ['$ 10.283.852', 10283852], ['1,234.56', 1234.56], ['0.125', 0.125], ['60%', 60], ['doce', null], ['-3', null], ['', null], [7, 7]])('lee %s', (value, expected) => {
    expect(parseNumber(value)).toBe(expected);
  });

  it('entiende un cómputo con logo arriba, rubros como títulos y subtotales', () => {
    const rows = read([
      ['Estudio X'], [], ['Ítem', 'Descripción', 'Un.', 'Cantidad', 'Precio unitario', 'Importe'],
      ['1', 'Trabajos preliminares', null, null, null, 300], ['1.1', 'Cerco de obra', 'ml', '20', '10,50', '210'], ['1.2', 'Obrador', 'gl', 1, 90, 90],
      [null, 'Subtotal', null, null, null, 300], ['2', 'Estructura'], ['2.1', 'Losa', 'm²', '1.200,5', '2', null],
    ]);
    expect(rows.map((row) => [row.fase, row.nombre, row.unidad, row.importe])).toEqual([
      ['Trabajos preliminares', 'Cerco de obra', 'ml', 210], ['Trabajos preliminares', 'Obrador', 'gl', 90], ['Estructura', 'Losa', 'm²', 2401],
    ]);
    expect(rows.flatMap((row) => row.problems)).toEqual([]);
  });

  it('señala lo que no entiende sin inventar el dato', () => {
    const [row] = read([['Tarea', 'Cantidad', 'Precio', 'Importe', 'Días', 'Predecesoras'], ['Pintura', 'mucha', 5, 80, 3, '99']]);
    expect(row).toMatchObject({ cantidad: null, importe: 80, dias: 3 });
    expect(row.problems).toHaveLength(2);
  });

  it('arma el plan con dependencias, avance y pagado, y descarta los círculos', () => {
    const rows = read([['Etapa', 'Código', 'Tarea', 'Cantidad', 'Unidad', 'Precio unitario', 'Días', 'Previas', 'Avance', 'Pagado'],
      ['Bases', 'A', 'Excavar', 10, 'm3', 100, 4, 'B', 1, 1000], ['Bases', 'B', 'Hormigón', 5, 'm3', 200, 6, 'A', 0.5, '']]);
    const { plan, skippedLinks } = importRows(empty, rows, { currency: 'ARS', chain: false });
    expect(skippedLinks).toBe(1);
    const view = viewPlan(plan);
    expect(view).toMatchObject({ tasks: 2, days: 10, cost: 2000, currency: 'ARS' });
    expect(plan.nodes.filter((node) => node.type === 'tarea').map((node) => [node.avancePct, node.pagado])).toEqual([[100, 1000], [50, undefined]]);
  });

  it('sin dependencias pone las tareas de cada etapa en orden', () => {
    const rows = read([['Etapa', 'Tarea', 'Días', 'Importe'], ['A', 'Uno', 2, 10], ['A', 'Dos', 3, 10], ['B', 'Tres', 5, 10]]);
    const { plan } = importRows(empty, rows, { currency: 'ARS', chain: true });
    const second = plan.nodes.find((node) => node.title === 'Dos')!;
    expect(predecessorsOf(plan, second.id).map((node) => node.title)).toEqual(['Uno']);
    expect(viewPlan(plan).days).toBe(10);
  });

  it('cantidad por precio recalcula el costo y vuelve igual de la base', () => {
    const { plan } = importRows(empty, read([['Tarea', 'Cantidad', 'Unidad', 'Precio'], ['Revoque', 10, 'm²', 5]]), { currency: 'ARS', chain: false });
    const id = plan.nodes.find((node) => node.type === 'tarea')!.id;
    const edited = updateNode(plan, id, { cantidad: 12 });
    const task = edited.nodes.find((node) => node.id === id)!;
    expect(task.capitalAmount).toBe(60);
    expect(updateNode(edited, id, { capitalAmount: 120 }).nodes.find((node) => node.id === id)!.precioUnitario).toBe(10);
    const rows = persistedToSupabaseRows('bb537714-338a-4973-99d5-08b8ceebb534', 'bb537714-338a-4973-99d5-08b8ceebb535', composeCanvasPersisted({ ...edited, obraNombre: 'X', pathIds: [], projectKind: 'obra_nueva' }));
    const back = supabaseRowsToPersisted({ obra: { id: 'x', name: 'X' }, ...rows } as any).nodes.find((node) => node.id === id)!;
    expect(back).toMatchObject({ cantidad: 12, unidad: 'm²', precioUnitario: 5, capitalAmount: 60 });
  });

  it('reparte los desembolsos por mes sin perder plata', () => {
    const { plan } = importRows(empty, read([['Tarea', 'Días', 'Importe'], ['Larga', 40, 4000]]), { currency: 'ARS', chain: false });
    const months = disbursements(viewPlan(plan), '2026-01-20');
    expect(months.map((month) => Math.round(month.amount))).toEqual([1200, 2800]);
    expect(disbursements(viewPlan(plan)).map((month) => month.label)).toEqual(['Mes 1', 'Mes 2']);
  });
});
