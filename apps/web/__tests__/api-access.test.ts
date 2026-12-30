// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ user: vi.fn(), tables: {} as Record<string, any[]>, writes: [] as Array<{ table: string; op: string; value?: any }>, upload: vi.fn() }));
vi.mock('@/lib/auth/session-user', () => ({ getSessionUser: m.user }));
vi.mock('@/lib/storage', () => ({ uploadPhoto: m.upload, uploadActaPdf: m.upload, uploadVideoBuffer: m.upload }));

/** Base en memoria con los filtros que usan las rutas. */
function from(table: string) {
  let rows = [...(m.tables[table] ?? [])];
  let op = 'select';
  const q: any = {
    select: () => q, order: () => q, limit: () => q, not: () => q, or: () => q, is: () => q,
    eq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] === v); return q; },
    in: (k: string, v: unknown[]) => { rows = rows.filter((r) => v.includes(r[k])); return q; },
    ilike: (k: string, v: string) => { rows = rows.filter((r) => String(r[k] ?? '').toLowerCase() === v.replace(/\\/g, '').toLowerCase()); return q; },
    like: (k: string, v: string) => { rows = rows.filter((r) => String(r[k]).includes(v.replace(/%/g, ''))); return q; },
    insert: (value: any) => { m.writes.push({ table, op: 'insert', value }); rows = [].concat(value); return q; },
    update: (value: any) => { op = 'update'; m.writes.push({ table, op, value }); return q; },
    delete: () => { m.writes.push({ table, op: 'delete' }); return q; },
    maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
    single: async () => ({ data: rows[0] ?? null, error: null }),
    then: (ok: any, bad: any) => Promise.resolve({ data: rows, error: null, count: rows.length }).then(ok, bad),
  };
  return q;
}
vi.mock('@/lib/supabase-server', () => ({
  createServiceSupabaseClient: () => ({ from, storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: 'https://x.test/f' } }), remove: async () => ({ error: null }) }) } }),
}));

import { PATCH as leido } from '@/app/api/mensajes/[id]/leido/route';
import { GET as mensajes, POST as enviar } from '@/app/api/mensajes/route';
import { GET as avisos } from '@/app/api/notificaciones/route';
import { GET as cuadrilla } from '@/app/api/cuadrillas/[id]/socios/route';
import { POST as invitar } from '@/app/api/invitaciones/crear/route';
import { PATCH as editarObra, DELETE as borrarObra } from '@/app/api/obras/[id]/route';
import { POST as rechazar } from '@/app/api/presupuestos/rechazar/route';
import { POST as eliminarPdf } from '@/app/api/presupuestos/eliminar-pdf/route';
import { POST as subirPdf } from '@/app/api/presupuestos/pdf/route';
import { POST as suscribir } from '@/app/api/payments/subscribe/route';
import { POST as pagoWebhook } from '@/app/api/payments/webhook/route';
import { POST as cuentaWebhook } from '@/app/api/webhooks/supabase-auth/route';
import { GET as bloque } from '@/app/api/socio/subtareas/[id]/route';
import { GET as tareasSocio } from '@/app/api/socios/[id]/tareas/route';
import { POST as foto } from '@/app/api/upload/photo/route';
import { POST as video } from '@/app/api/upload/video/route';

const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [ORG, OTRA, DUENIO, SOCIO_USER, AJENO, SOCIO, OBRA, TAREA, BLOQUE, CUADRILLA, MENSAJE] = Array.from({ length: 11 }, (_, i) => id(i + 1));
const PNG = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0]).toString('base64');
const PDF = Buffer.from('%PDF-1.7 prueba').toString('base64');
const req = (body?: unknown, headers: Record<string, string> = {}, url = 'https://grows.test/api') =>
  new NextRequest(url, { method: body ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}) });
const params = (value: string) => ({ params: Promise.resolve({ id: value }) });
const headersDuenio = { 'x-organizacion-id': ORG, 'x-usuario-id': DUENIO };

const videoReq = () => {
  const form = new FormData();
  form.set('subtareaId', BLOQUE);
  form.set('file', new File(['x'], 'a.mp4'));
  return new NextRequest('https://grows.test/api', { method: 'POST', body: form });
};
const rutas: Array<[string, () => Promise<Response>]> = [
  ['leer mensajes', () => mensajes(req(undefined, headersDuenio))],
  ['enviar mensaje', () => enviar(req({ org_id: ORG, remitente_id: DUENIO, destinatario_id: SOCIO, contenido: 'hola' }))],
  ['marcar mensaje', () => leido(req({}), params(MENSAJE))],
  ['avisos', () => avisos(req(undefined, headersDuenio))],
  ['cuadrilla', () => cuadrilla(req(undefined, headersDuenio), params(CUADRILLA))],
  ['invitar', () => invitar(req({ nombre: 'Ana', email: 'ana@x.test', telefono: '3411234567', especialidad: 'x' }, headersDuenio))],
  ['editar obra', () => editarObra(req({ nombre: 'X' }), params(OBRA))],
  ['borrar obra', () => borrarObra(req({}), params(OBRA))],
  ['rechazar', () => rechazar(req({ socio_id: SOCIO, obra_id: OBRA, tarea_ids: [TAREA] }))],
  ['eliminar PDF', () => eliminarPdf(req({ obra_id: OBRA, tarea_ids: [TAREA] }))],
  ['subir PDF', () => subirPdf(req({ obra_id: OBRA, tarea_ids: [TAREA], pdfBase64: PDF }))],
  ['ver bloque', () => bloque(req(), params(BLOQUE))],
  ['tareas de contratista', () => tareasSocio(req(undefined, { 'x-organizacion-id': ORG }), params(SOCIO))],
  ['subir foto', () => foto(req({ dataUrl: PNG, subtareaId: BLOQUE }))],
  ['subir video', () => video(videoReq())],
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  m.writes.length = 0;
  m.upload.mockResolvedValue({ path: 'p', publicUrl: 'https://x.test/f' });
  Object.assign(m.tables, {
    organizations: [{ id: ORG, user_id: DUENIO }, { id: OTRA, user_id: AJENO }],
    leader_invites: [],
    socios: [{ id: SOCIO, org_id: ORG, user_id: SOCIO_USER, email: 'socio@x.test', nombre: 'Socio' }],
    obras: [{ id: OBRA, org_id: ORG }],
    tareas: [{ id: TAREA, org_id: ORG, obra_id: OBRA, responsable_socio_id: null, responsable: null, cuadrilla_id: null }],
    tareas_subtareas: [{ id: BLOQUE, tarea_id: TAREA, socio_id: null }],
    tareas_presupuestos: [], eventos: [], cliente_socio_agenda: [], notificaciones: [],
    cuadrillas: [{ id: CUADRILLA, org_id: ORG }],
    mensajes: [{ id: MENSAJE, org_id: ORG, destinatario_id: ORG }],
  });
});

describe('acceso en el servidor', () => {
  it.each(rutas)('%s: sin sesión responde 401 y no escribe', async (_nombre, llamar) => {
    m.user.mockResolvedValue(null);
    expect((await llamar()).status).toBe(401);
    expect(m.writes).toEqual([]);
    expect(m.upload).not.toHaveBeenCalled();
  });

  it.each(rutas)('%s: otra organización responde 403 y no escribe', async (_nombre, llamar) => {
    m.user.mockResolvedValue({ id: AJENO, email: 'ajeno@x.test' });
    expect((await llamar()).status).toBe(403);
    expect(m.writes).toEqual([]);
    expect(m.upload).not.toHaveBeenCalled();
  });

  it('un contratista no edita ni borra la obra, y no rechaza precios', async () => {
    m.user.mockResolvedValue({ id: SOCIO_USER, email: 'socio@x.test' });
    for (const nombre of ['editar obra', 'borrar obra', 'rechazar', 'invitar', 'cuadrilla']) {
      expect((await rutas.find(([r]) => r === nombre)![1]()).status, nombre).toBe(403);
    }
    expect(m.writes).toEqual([]);
  });

  it('el dueño puede editar su obra y ver sus avisos', async () => {
    m.user.mockResolvedValue({ id: DUENIO, email: 'duenio@x.test' });
    expect((await editarObra(req({ nombre: 'X' }), params(OBRA))).status).toBe(200);
    expect((await avisos(req(undefined, headersDuenio))).status).toBe(200);
  });

  it('un líder aceptado también puede', async () => {
    m.tables.leader_invites = [{ org_id: ORG, email: 'lider@x.test', status: 'accepted' }];
    m.user.mockResolvedValue({ id: id(50), email: 'lider@x.test' });
    expect((await editarObra(req({ nombre: 'X' }), params(OBRA))).status).toBe(200);
  });

  it('el remitente sale de la sesión: un contratista no escribe como el estudio', async () => {
    m.user.mockResolvedValue({ id: SOCIO_USER, email: 'socio@x.test' });
    expect((await enviar(req({ org_id: ORG, remitente_id: DUENIO, destinatario_id: ORG, contenido: 'hola' }))).status).toBe(403);
    expect((await enviar(req({ org_id: ORG, remitente_id: SOCIO, remitente_tipo: 'cliente', destinatario_id: ORG, contenido: 'hola' }))).status).toBe(200);
    expect(m.writes.at(-1)?.value[0]).toMatchObject({ remitente_id: SOCIO, remitente_tipo: 'socio' });
  });

  it('un contratista sin la tarea asignada no ve el bloque; con la tarea, sí', async () => {
    m.user.mockResolvedValue({ id: SOCIO_USER, email: 'socio@x.test' });
    expect((await bloque(req(), params(BLOQUE))).status).toBe(403);
    m.tables.tareas[0].responsable_socio_id = SOCIO;
    expect((await bloque(req(), params(BLOQUE))).status).toBe(200);
  });

  it('no acepta tareas de otra obra', async () => {
    m.user.mockResolvedValue({ id: DUENIO, email: 'duenio@x.test' });
    expect((await rechazar(req({ socio_id: SOCIO, obra_id: OBRA, tarea_ids: [id(99)] }))).status).toBe(403);
    expect(m.writes).toEqual([]);
  });

  it('suscribirse pide sesión', async () => {
    m.user.mockResolvedValue(null);
    expect((await suscribir(req({ planId: 'x' }))).status).toBe(401);
  });

  it('los webhooks sin secreto configurado se rechazan', async () => {
    vi.stubEnv('MP_WEBHOOK_SECRET', '');
    vi.stubEnv('SUPABASE_WEBHOOK_SECRET', '');
    expect((await pagoWebhook(req({ type: 'payment' }))).status).toBe(503);
    expect((await cuentaWebhook(req({ type: 'user.created' }))).status).toBe(503);
    vi.stubEnv('SUPABASE_WEBHOOK_SECRET', 'secreto');
    expect((await cuentaWebhook(req({ type: 'user.created' }, { 'x-supabase-signature': 'corta' }))).status).toBe(401);
    vi.unstubAllEnvs();
  });
});

describe('archivos', () => {
  beforeEach(() => m.user.mockResolvedValue({ id: DUENIO, email: 'duenio@x.test' }));
  it('rechaza SVG, contenido disfrazado y fotos enormes', async () => {
    const svg = Buffer.from('<svg onload="alert(1)"/>').toString('base64');
    expect((await foto(req({ dataUrl: `data:image/svg+xml;base64,${svg}` }))).status).toBe(415);
    expect((await foto(req({ dataUrl: `data:image/png;base64,${svg}` }))).status).toBe(415);
    expect((await foto(req({ dataUrl: 'data:image/png;base64,' + 'A'.repeat(14_000_000) }))).status).toBe(413);
    expect(m.upload).not.toHaveBeenCalled();
    expect((await foto(req({ dataUrl: PNG }))).status).toBe(200);
  });
  it('rechaza un PDF que no lo es y un video que no lo es', async () => {
    expect((await subirPdf(req({ obra_id: OBRA, tarea_ids: [TAREA], pdfBase64: Buffer.from('hola').toString('base64') }))).status).toBe(415);
    expect((await video(videoReq())).status).toBe(415);
    expect(m.upload).not.toHaveBeenCalled();
    expect((await subirPdf(req({ obra_id: OBRA, tarea_ids: [TAREA], pdfBase64: PDF }))).status).toBe(200);
  });
});
