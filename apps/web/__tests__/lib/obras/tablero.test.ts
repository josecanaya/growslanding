// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { boardRow, type BoardInput } from '@/lib/obras/tablero';
import type { CanvasNode } from '@/lib/types/canvasMultinivel';

const node = (id: string, extra: Partial<CanvasNode> = {}) => ({ id, parentId: 'cn-fase', level: 2, type: 'tarea', title: id, position: { x: 0, y: 0 }, createdAt: '2026-01-01', duracionDias: 5, capitalAmount: 100, capitalCurrency: 'USD', ...extra }) as CanvasNode;
const phase = node('cn-fase', { parentId: null, level: 1, type: 'etapa', duracionDias: undefined, capitalAmount: undefined });
const input = (extra: Partial<BoardInput> = {}): BoardInput => ({
  id: 'obra', name: 'Obra', plan: { nodes: [phase, node('cn-a'), node('cn-b')], edges: [], budgetGroups: [] },
  tasks: [], quotes: [], waiting: [], rounds: 0, inFeed: false, ...extra,
});

describe('tablero de obras', () => {
  it('suma lo adjudicado una vez por trabajo y separa monedas', () => {
    const row = boardRow(input({
      tasks: [{ id: 't1', estado: 'validada', canvas_node_id: 'a' }, { id: 't2', estado: 'para_validar', canvas_node_id: 'b' }],
      quotes: [
        { tarea_id: 't1', monto: 90, moneda: 'USD', estado: 'aprobado', created_at: '2026-01-01' },
        { tarea_id: 't1', monto: 95, moneda: 'USD', estado: 'aprobado', created_at: '2026-02-01' },
        { tarea_id: 't2', monto: '1000', moneda: 'ARS', estado: 'aceptado' },
        { tarea_id: 't2', monto: 5, moneda: 'USD', estado: 'rechazado' },
      ], waiting: ['t2'], rounds: 1,
    }));
    expect(row.planned).toEqual({ amount: 200, currency: 'USD' });
    expect(row.awarded).toEqual({ tasks: 2, totals: [{ currency: 'USD', amount: 95 }, { currency: 'ARS', amount: 1000 }] });
    expect(row.progress).toEqual({ done: 1, total: 2 });
    expect(row.toCertify).toBe(1);
    expect(row.pending[0]).toEqual({ label: '1 trabajo por certificar', view: 'certificacion' });
    expect(row.stage?.id).toBe('certificacion');
    expect(row.rehearsalRound).toBe(true);
  });

  it('no inventa números cuando falta el dato', () => {
    const row = boardRow(input({ plan: null, tasks: null, quotes: null, waiting: null, rounds: null }));
    expect(row).toMatchObject({ stage: null, progress: null, endDay: null, planned: null, awarded: null, toCertify: null, rehearsalRound: null, pending: [] });
    const partial = boardRow(input({ plan: { nodes: [phase, node('cn-a', { duracionDias: undefined }), node('cn-b', { capitalCurrency: 'ARS' })], edges: [], budgetGroups: [] } }));
    expect(partial.endDay).toBeNull();
    expect(partial.planned).toBeNull();
    expect(partial.pending).toContainEqual({ label: '1 tarea sin plazo o costo', view: 'plan' });
  });

  it('muestra la fecha final solo si hay fecha de inicio', () => {
    const plan = input().plan!;
    expect(boardRow(input())).toMatchObject({ endDay: 5, endDate: null });
    expect(boardRow(input({ plan: { ...plan, fechaInicio: '2026-03-01' } })).endDate).toBe('5/3/2026');
  });

  it('una obra vacía manda a cargar las fases', () => {
    const row = boardRow(input({ plan: { nodes: [], edges: [], budgetGroups: [] } }));
    expect(row.stage?.id).toBe('fases');
    expect(row.pending).toEqual([{ label: 'Falta cargar el plan', view: 'fases' }]);
  });
});

const mocks = vi.hoisted(() => ({ user: vi.fn(), db: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('@/lib/auth/session-user', () => ({ getSessionUser: mocks.user }));
vi.mock('@/lib/supabase-server', () => ({ createServiceSupabaseClient: () => mocks.db }));
import { GET } from '@/app/api/cliente/tablero/route';

function database(tables: Record<string, unknown[]>) {
  const calls: [string, string, ...unknown[]][] = [];
  mocks.db.from.mockImplementation((table: string) => {
    const query: any = { then: (done: any) => Promise.resolve({ data: tables[table] ?? [], error: null }).then(done) };
    for (const method of ['select', 'eq', 'in', 'order', 'range']) query[method] = (...args: unknown[]) => { calls.push([table, method, ...args]); return query; };
    return query;
  });
  mocks.db.rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
  return calls;
}

describe('permisos del tablero', () => {
  it('pide sesión', async () => {
    const calls = database({});
    mocks.user.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('un contratista no recibe obras ni se consultan', async () => {
    const calls = database({ socios: [{ org_id: 'ajena' }], obras: [{ id: 'o', name: 'Ajena', org_id: 'ajena' }] });
    mocks.user.mockResolvedValue({ id: 'u', email: 'socio@grows.test' });
    expect(await (await GET()).json()).toEqual({ obras: [] });
    expect(calls.some(([table]) => table === 'obras' || table === 'socios')).toBe(false);
  });

  it('dueño y líder aceptado ven solo sus organizaciones', async () => {
    const calls = database({ organizations: [{ id: 'propia' }], leader_invites: [{ org_id: 'lidera' }], obras: [{ id: 'o', name: 'Mía', org_id: 'propia', visible: 'true' }] });
    mocks.user.mockResolvedValue({ id: 'u', email: 'lider@grows.test' });
    const body = await (await GET()).json();
    expect(body.obras).toHaveLength(1);
    expect(body.obras[0]).toMatchObject({ name: 'Mía', inFeed: true, planned: null });
    expect(calls).toContainEqual(['obras', 'in', 'org_id', ['propia', 'lidera']]);
    expect(calls).toContainEqual(['leader_invites', 'eq', 'status', 'accepted']);
  });
});
