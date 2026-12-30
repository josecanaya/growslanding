// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ access: vi.fn(), session: vi.fn(), service: vi.fn(), puede: vi.fn(), ejecutar: vi.fn() }));
vi.mock('@/lib/obra-access', () => ({ requireObraAccess: m.access, ObraAccessError: class extends Error { constructor(public status: number, message: string) { super(message); } } }));
vi.mock('@/lib/auth/session-user', () => ({ getSessionUser: m.session }));
vi.mock('@/lib/supabase-server', () => ({ createServiceSupabaseClient: m.service }));
vi.mock('@/lib/services/permiso.service', () => ({ PermisoService: { puedeValidarBloquesComoCliente: m.puede } }));
vi.mock('@/lib/tareas/subtarea-validar.service', () => ({ SubtareaValidarService: { ejecutar: m.ejecutar } }));
import { ObraAccessError } from '@/lib/obra-access';
import { POST } from '@/app/api/obras/[id]/pedidos-precio/route';
import { POST as validar } from '@/app/api/tareas-subtareas/[id]/validar/route';

const NODE = '11111111-1111-4111-8111-111111111111';
const SOCIO = '33333333-3333-4333-8333-333333333333';
const params = { params: Promise.resolve({ id: 'obra' }) };
const inserts: Record<string, any[]> = {};
let tables: Record<string, any[]>;
/** Consulta encadenable mínima: devuelve las filas fijas de cada tabla. */
const db = { from: (table: string) => {
  const result: any = { data: tables[table] ?? [], error: null };
  const query: any = new Proxy({}, { get: (_target, key) => {
    if (key === 'then') return (resolve: any) => resolve(result);
    if (key === 'insert') return (rows: any) => { (inserts[table] ??= []).push(...[rows].flat()); return query; };
    if (key === 'maybeSingle') return async () => ({ data: result.data[0] ?? null, error: null });
    return () => query;
  } });
  return query;
} };
const send = (body: unknown) => POST(new Request('https://grows.test', { method: 'POST', body: JSON.stringify(body) }), params);

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(inserts)) delete inserts[key];
  tables = { socios: [{ id: SOCIO, nombre: 'Beto', estado: 'activo' }], tareas: [{ id: 't1', canvas_node_id: NODE }], canvas_nodes: [{ id: NODE, capital_currency: 'USD', metadata: { cantidad: 30, unidad: 'm2' } }], obras: [{ name: 'Casa' }] };
  m.access.mockResolvedValue({ supabase: db, user: { id: 'u' }, orgId: 'org' });
  m.service.mockReturnValue(db);
});

it('crea el pedido pendiente en la moneda del plan y avisa', async () => {
  const response = await send({ tareas: [`cn-${NODE}`], socios: [SOCIO] });
  expect(await response.json()).toMatchObject({ ok: true, pedidos: 1, contratistas: 1 });
  expect(inserts.tareas_presupuestos[0]).toMatchObject({ tarea_id: 't1', socio_id: SOCIO, estado: 'PENDIENTE', monto: 0, moneda: 'USD', cantidad: 30, unidad: 'm2' });
  expect(inserts.notificaciones[0]).toMatchObject({ destinatario_id: SOCIO, obra_id: 'obra' });
});
it('no repite un pedido abierto', async () => {
  tables.tareas_presupuestos = [{ id: 'p', tarea_id: 't1', socio_id: SOCIO, estado: 'PENDIENTE' }];
  expect(await (await send({ tareas: [`cn-${NODE}`], socios: [SOCIO] })).json()).toMatchObject({ ok: true, pedidos: 0, yaPedidos: 1 });
  expect(inserts.tareas_presupuestos).toBeUndefined();
});
it('rechaza contratistas ajenos, tareas sin publicar y pedidos vacíos', async () => {
  expect((await send({ tareas: [`cn-${NODE}`], socios: ['44444444-4444-4444-8444-444444444444'] })).status).toBe(403);
  expect((await send({ tareas: ['cn-55555555-5555-4555-8555-555555555555'], socios: [SOCIO] })).status).toBe(409);
  expect((await send({ tareas: [`cn-${NODE}`], socios: [] })).status).toBe(400);
  expect(inserts.tareas_presupuestos).toBeUndefined();
});
it('sin permiso de edición no pide nada', async () => {
  m.access.mockRejectedValue(new ObraAccessError(403, 'Sin permiso'));
  expect((await send({ tareas: [`cn-${NODE}`], socios: [SOCIO] })).status).toBe(403);
  expect(inserts).toEqual({});
});

it('certificar no confía en el rol que escribe la persona y pide motivo para rehacer', async () => {
  tables.tareas_subtareas = [{ id: 'b', tarea_id: 't1', estado: 'para_validar', tareas: { org_id: 'org' } }];
  m.session.mockResolvedValue({ id: 'u', email: 'a@b.test', app_metadata: {}, user_metadata: { role: 'ADMIN' } });
  const call = (body: unknown) => validar(new Request('https://grows.test', { method: 'POST', body: JSON.stringify(body) }) as any, params);
  m.puede.mockResolvedValue(false);
  expect((await call({ accion: 'validar' })).status).toBe(403);
  m.puede.mockResolvedValue(true);
  expect((await call({ accion: 'rechazar', motivo: '  ' })).status).toBe(400);
  expect(m.ejecutar).not.toHaveBeenCalled();
});
