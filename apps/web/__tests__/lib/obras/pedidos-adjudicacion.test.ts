// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { planificarPedidos } from '@/lib/obras/pedidos-precio';
import { aplicarAdjudicacion, motivoNoAdjudicable, observacionDe, plazoOfertado, volcarAdjudicacionesAlPlan } from '@/lib/obras/adjudicacion';
import { compararOfertas } from '@/lib/obras/comparar-ofertas';
import { avanceCertificado } from '@/lib/tareas/subtarea-validar.service';
import { enlaceAvisoSocio } from '@/lib/socio/avisos';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const oferta = { nodeId: A, presupuestoId: 'p1', socioId: 's1', monto: 900, moneda: 'USD', dias: 12, titulo: 'Muros' };
const nodo = { id: A, type: 'tarea', planned_duration_days: 10, capital_amount: 1000, capital_currency: 'USD', metadata: { level: 2 } as Record<string, any> };

describe('pedir precio', () => {
  it('no duplica, reabre lo rechazado y saltea lo adjudicado', () => {
    const plan = planificarPedidos(['t1', 't2', 't3', 't1'], ['s1', 's2'], [
      { id: 'a', tarea_id: 't1', socio_id: 's1', estado: 'PENDIENTE' }, { id: 'b', tarea_id: 't2', socio_id: 's1', estado: 'RECHAZADO' },
      { id: 'c', tarea_id: 't3', socio_id: 's9', estado: 'aprobado' },
    ]);
    expect(plan).toEqual({ crear: [{ tareaId: 't1', socioId: 's2' }, { tareaId: 't2', socioId: 's2' }], reabrir: ['b'], yaPedidos: 1, adjudicadas: ['t3'] });
  });
});

describe('adjudicar', () => {
  it('rechaza ofertas sin enviar o sin precio', () => {
    expect(motivoNoAdjudicable({ estado: 'PENDIENTE', monto: 10 })).toBeTruthy();
    expect(motivoNoAdjudicable({ estado: 'ENVIADO', monto: 0 })).toBeTruthy();
    expect(motivoNoAdjudicable({ estado: 'enviado', monto: '10' })).toBeNull();
  });
  it('toma el plazo del contratista antes que el pedido y no muestra el JSON', () => {
    expect(plazoOfertado('{"dias_reales":7}', 3)).toBe(7);
    expect(plazoOfertado('texto', null)).toBeNull();
    expect(observacionDe('{"dias_reales":7,"observacion":"Sin andamios"}')).toBe('Sin andamios');
    expect(observacionDe('{"dias_reales":7}')).toBeNull();
  });
  it('guarda el plan original una sola vez', () => {
    const first = aplicarAdjudicacion(nodo, oferta, 'USD', '2026-01-01').node;
    const second = aplicarAdjudicacion(first, { ...oferta, monto: 800 }, 'USD', '2026-02-01').node;
    expect(second).toMatchObject({ capital_amount: 800, planned_duration_days: 12 });
    expect(second.metadata.plan_original).toMatchObject({ capital_amount: 1000, planned_duration_days: 10, guardado_at: '2026-01-01' });
  });
  it('no mezcla monedas', () => {
    const result = aplicarAdjudicacion(nodo, { ...oferta, moneda: 'ARS' }, 'USD', 'x');
    expect(result.node).toMatchObject({ capital_amount: 1000, capital_currency: 'USD', planned_duration_days: 12 });
    expect(result.aviso).toContain('ARS');
  });
  const db = (...saves: any[]) => {
    const rpc = vi.fn(async (name: string) => name === 'read_canvas_snapshot'
      ? { data: { revision: 4, nodes: [nodo], edges: [], budgetGroups: [], checklistItems: [], budgetGroupTasks: [] }, error: null } : saves.shift());
    return { rpc };
  };
  it('relee el plan si alguien lo cambió y guarda con la revisión leída', async () => {
    const client = db({ error: { code: '40001' } }, { error: null });
    expect((await volcarAdjudicacionesAlPlan(client, 'o', 'g', [oferta])).estado).toBe('actualizado');
    expect(client.rpc).toHaveBeenLastCalledWith('save_canvas_snapshot', expect.objectContaining({ p_expected_revision: 4 }));
  });
  it('avisa que el plan quedó fijo por la ronda', async () => {
    const result = await volcarAdjudicacionesAlPlan(db({ error: { code: '23514' } }), 'o', 'g', [oferta]);
    expect(result.estado).toBe('fijo');
    expect(result.avisos[0]).toContain('ronda');
  });
});

it('compara por final de obra recalculado', () => {
  const base = { parentId: 'cn-fase', level: 2, type: 'tarea', position: { x: 0, y: 0 }, createdAt: '2026-01-01' };
  const plan: any = { nodes: [{ ...base, id: 'cn-fase', parentId: null, type: 'etapa', title: 'Fase' }, { ...base, id: `cn-${A}`, title: 'A', duracionDias: 10 }, { ...base, id: `cn-${B}`, title: 'B', duracionDias: 5 }],
    edges: [{ id: 'ce-1', sourceId: `cn-${A}`, targetId: `cn-${B}`, critical: false }], budgetGroups: [] };
  const quote = { id: 'q', tarea_id: 't', socio_id: 's', monto: 1, moneda: 'USD', cantidad: null, unidad: null, dias_reales: null, estado: 'ENVIADO', notas: '{"dias_reales":13}' };
  const [group] = compararOfertas([{ taskId: 't', currency: 'USD', quantity: null, unit: null, quotes: [quote] }], [{ id: 't', canvas_node_id: A }], plan, new Map([['s', 'Beto']]));
  expect(group.quotes[0]).toMatchObject({ plazo: 13, finalObra: 18, diferencia: 3, contratista: 'Beto' });
});

it('calcula el avance por bloques certificados y enlaza los avisos', () => {
  expect(avanceCertificado(['validado', 'rechazado', 'para_validar', 'validado'])).toBe(50);
  expect(avanceCertificado([])).toBe(0);
  expect(enlaceAvisoSocio({ tipo: 'presupuesto_solicitado', obra_id: 'o1' })).toBe('/socio/presupuestos?obra_id=o1');
});
