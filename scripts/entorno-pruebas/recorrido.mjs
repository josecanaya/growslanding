#!/usr/bin/env node
// Recorre la aplicación por sus rutas reales con cuentas ficticias nuevas, SOLO contra la instancia local:
// cuenta → obra → plan → invitación → pedido de precio → oferta → adjudicación → certificación → permisos.
// Uso: node scripts/entorno-pruebas/recorrido.mjs   (con levantar.sh y web.sh en marcha)
import { randomBytes, randomUUID } from 'node:crypto';
import { cargarEntorno, admin } from './entorno.mjs';

const entorno = cargarEntorno();
const db = admin(entorno);
const sello = Date.now().toString(36);
let fallas = 0;
const ver = (nombre, ok, detalle) => { console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok || detalle === undefined ? '' : ` → ${JSON.stringify(detalle).slice(0, 400)}`}`); if (!ok) fallas += 1; return ok; };

async function cuenta(nombre, role) {
  const email = `${nombre}.${sello}@grows.test`;
  const res = await fetch(`${entorno.api}/auth/v1/signup`, { method: 'POST', headers: { apikey: entorno.anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: randomBytes(12).toString('base64url'), data: { full_name: `${nombre} ficticia` } }) });
  let sesion = await res.json();
  const galleta = () => `sb-127-auth-token=${encodeURIComponent(JSON.stringify([sesion.access_token, sesion.refresh_token, null, null, null]))}`;
  const pedir = async (ruta, method = 'GET', body) => {
    const r = await fetch(entorno.web + ruta, { method, redirect: 'manual', headers: { cookie: galleta(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  if (role) {
    const elegido = await pedir('/api/auth/set-role', 'POST', { role });
    ver(`${nombre}: se registra y elige rol`, elegido.status === 200, elegido);
    const nueva = await fetch(`${entorno.api}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: entorno.anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: sesion.refresh_token }) });
    sesion = await nueva.json();
  }
  return { id: sesion.user.id, email, pedir };
}

const estudio = await cuenta('estudio', 'CLIENTE_TECNICO');
const contratista = await cuenta('contratista', 'SOCIO');
const ajeno = await cuenta('ajeno', 'CLIENTE_TECNICO');
const org = (await db.pedir(`/rest/v1/organizations?user_id=eq.${estudio.id}&select=id`))[0]?.id;
ver('el estudio tiene su espacio de trabajo', Boolean(org));

const alta = await estudio.pedir('/api/obras/desde-idea', 'POST', { org_id: org, nombre: `Casa ${sello}`, zona: 'Funes' });
const obra = alta.body?.obra?.id;
if (!ver('crea una obra con nombre y zona', alta.status === 201 && obra, alta)) process.exit(1);
const canvas = `/api/obras/${obra}/canvas`;
const vacio = (await estudio.pedir(canvas)).body.data;
const fase = { id: `cn-${randomUUID()}`, parentId: null, level: 1, type: 'etapa', title: 'Bases', position: { x: 0, y: 0 }, createdAt: new Date().toISOString() };
const pliego = { id: `bg-${randomUUID()}`, name: 'Bases', createdAt: fase.createdAt, status: 'borrador' };
const tarea = (title, n) => ({ ...fase, id: `cn-${randomUUID()}`, parentId: fase.id, level: 2, type: 'tarea', title, duracionDias: 4, estadoTarea: 'pendiente', checklist: [], budgetGroupId: pliego.id, cantidad: 10, unidad: 'm³', precioUnitario: 100 * n, capitalAmount: 1000 * n, capitalCurrency: 'ARS' });
const [a, b] = [tarea('Excavar', 1), tarea('Hormigón', 2)];
const guardado = await estudio.pedir(canvas, 'PUT', { ...vacio, nodes: [fase, a, b], edges: [{ id: `ce-${randomUUID()}`, sourceId: a.id, targetId: b.id, critical: false }], budgetGroups: [pliego], fechaInicio: '2027-02-01', expectedRevision: vacio.revision });
ver('guarda el plan', guardado.status === 200, guardado);
const releido = (await estudio.pedir(canvas)).body.data;
const nodo = (data, id) => data.nodes.find((n) => n.id === id);
ver('al volver encuentra cantidades, precios, vínculo y fecha', nodo(releido, a.id)?.cantidad === 10 && nodo(releido, b.id)?.precioUnitario === 200 && releido.edges.length === 1 && releido.fechaInicio === '2027-02-01', releido);

const enlace = await estudio.pedir('/api/invitaciones/contratista', 'POST');
const codigo = enlace.body?.url?.split('/').pop();
ver('crea un enlace de invitación', enlace.status === 200 && codigo, enlace);
const acepta = await contratista.pedir('/api/invitaciones/contratista', 'PUT', { codigo });
ver('el contratista acepta', acepta.status === 200, acepta);
const publica = await estudio.pedir(`${canvas}/publicar-tareas`, 'POST');
ver('publica las tareas', publica.status === 200 && publica.body?.createdTasks === 2, publica);
const precios = await estudio.pedir(`/api/obras/${obra}/pedidos-precio`);
const socio = precios.body?.contratistas?.find((c) => c.nombre?.includes('contratista'))?.id ?? precios.body?.contratistas?.[0]?.id;
ver('el contratista aparece para pedirle precio', Boolean(socio), precios);
const pedido = await estudio.pedir(`/api/obras/${obra}/pedidos-precio`, 'POST', { tareas: [a.id, b.id], socios: [socio] });
ver('pide precio', pedido.status === 200 && pedido.body?.pedidos === 2, pedido);
const repetido = await estudio.pedir(`/api/obras/${obra}/pedidos-precio`, 'POST', { tareas: [a.id, b.id], socios: [socio] });
ver('repetir el pedido no lo duplica', repetido.body?.pedidos === 0, repetido);
const recibidos = await contratista.pedir('/api/socio/presupuestos');
ver('el contratista recibe el pedido', JSON.stringify(recibidos.body ?? '').includes('Excavar'), recibidos);
const filas = await db.pedir(`/rest/v1/tareas?obra_id=eq.${obra}&select=id,canvas_node_id`);
const operativa = (n) => filas.find((f) => `cn-${f.canvas_node_id}` === n.id)?.id;
const oferta = await contratista.pedir('/api/socio/presupuestos/bulk', 'POST', { obra_id: obra, presupuestos: [a, b].map((n, i) => ({ tarea_id: operativa(n), monto: 1500 + i * 1000, dias_reales: 6, estado: 'ENVIADO' })) });
ver('manda su oferta con precio y plazo', oferta.status === 200, oferta);
const ofertas = await db.pedir(`/rest/v1/tareas_presupuestos?tarea_id=in.(${filas.map((f) => f.id).join(',')})&select=id,monto,estado,dias_reales`);
const robo = await ajeno.pedir('/api/cliente/presupuestos/aprobar-paquete', 'POST', { presupuesto_ids: ofertas.map((o) => o.id) });
ver('otro estudio no puede adjudicar', robo.status >= 400, robo);
const adjudica = await estudio.pedir('/api/cliente/presupuestos/aprobar-paquete', 'POST', { presupuesto_ids: ofertas.map((o) => o.id) });
ver('adjudica', adjudica.status === 200, adjudica);
const despues = (await estudio.pedir(canvas)).body.data;
ver('el precio y el plazo vuelven al plan', nodo(despues, a.id)?.capitalAmount === 1500 && nodo(despues, a.id)?.duracionDias === 6 && nodo(despues, b.id)?.capitalAmount === 2500, [nodo(despues, a.id), nodo(despues, b.id), ofertas]);

const bloques = await db.pedir(`/rest/v1/tareas_subtareas?tarea_id=eq.${operativa(a)}&select=id,estado,titulo&order=created_at`).catch((e) => ({ error: String(e) }));
if (ver('la tarea adjudicada tiene bloques para ejecutar', bloques.length > 0, bloques)) {
  await db.pedir(`/rest/v1/tareas_subtareas?tarea_id=eq.${operativa(a)}`, { method: 'PATCH', body: JSON.stringify({ estado: 'para_validar' }) }).catch((e) => ver('preparar bloques', false, String(e)));
  const sinMotivo = await estudio.pedir(`/api/tareas-subtareas/${bloques[0].id}/validar`, 'POST', { accion: 'rechazar' });
  ver('rehacer sin motivo se rechaza', sinMotivo.status === 400, sinMotivo);
  for (const bloque of bloques) {
    const certifica = await estudio.pedir(`/api/tareas-subtareas/${bloque.id}/validar`, 'POST', { accion: 'validar_en_obra' });
    ver('certifica un bloque', certifica.status === 200, certifica);
  }
  const avance = (await estudio.pedir(canvas)).body.data;
  ver('certificar mueve el avance del plan', nodo(avance, a.id)?.avancePct === 100, nodo(avance, a.id));
}

const tablero = await estudio.pedir('/api/cliente/tablero');
ver('el tablero muestra la obra', tablero.status === 200 && JSON.stringify(tablero.body).includes(obra), tablero);
ver('el tablero ajeno no la muestra', !JSON.stringify((await ajeno.pedir('/api/cliente/tablero')).body).includes(obra));

const archivo = await estudio.pedir('/api/legajo/documentos/subida', 'POST', { obraId: obra, nombre: 'plano.pdf', bytes: 8 });
if (ver('autoriza la subida de un plano', archivo.status === 200, archivo)) {
  const subida = await fetch(archivo.body.url, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: '%PDF-1.4' });
  const cierre = await estudio.pedir('/api/legajo/documentos/subida', 'PUT', { obraId: obra, nombre: 'plano.pdf', path: archivo.body.path });
  const lista = await estudio.pedir(`/api/legajo/documentos?obraId=${obra}`);
  ver('el plano queda en la obra', subida.ok && cierre.status === 201 && lista.body?.data?.[0]?.nombre_archivo === 'plano.pdf', [subida.status, cierre, lista]);
}
ver('no acepta un .exe', (await estudio.pedir('/api/legajo/documentos/subida', 'POST', { obraId: obra, nombre: 'x.exe', bytes: 8 })).status === 400);

for (const [quien, persona] of [['otro estudio', ajeno], ['el contratista', contratista]]) {
  const lee = await persona.pedir(canvas);
  ver(`${quien} no lee el plan`, lee.status === 403, lee);
  const borra = await persona.pedir(`/api/obras/${obra}`, 'DELETE');
  ver(`${quien} no borra la obra`, borra.status === 403, borra);
}
const anonimo = async (ruta, method = 'GET') => (await fetch(entorno.web + ruta, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', 'x-organizacion-id': org, 'x-usuario-id': estudio.id }, body: method === 'GET' ? undefined : '{}' })).status;
for (const [ruta, method] of [['/api/mensajes'], ['/api/notificaciones'], ['/api/invitaciones/crear', 'POST'], [`/api/cuadrillas/${randomUUID()}/socios`], ['/api/presupuestos/pdf', 'POST'], ['/api/upload/photo', 'POST'], ['/api/upload/video', 'POST'], ['/api/payments/subscribe', 'POST'], ['/api/cliente/tablero'], ['/api/invitaciones/contratista', 'POST']]) {
  const status = await anonimo(ruta, method);
  ver(`sin sesión: ${method ?? 'GET'} ${ruta.replace(/[0-9a-f-]{36}/, '…')}`, [401, 403, 404].includes(status), status);
}

const ejemplo = await estudio.pedir('/api/obras/desde-idea', 'POST', { org_id: org, ejemplo: true });
const datos = (await estudio.pedir(`/api/obras/${ejemplo.body?.obra?.id}/canvas`)).body?.data;
ver('crea la obra de ejemplo marcada', ejemplo.status === 201 && datos?.ejemplo === true && datos.nodes.length > 10 && datos.edges.length > 5, ejemplo);
const chau = await estudio.pedir(`/api/obras/${ejemplo.body?.obra?.id}`, 'DELETE');
ver('la borra con un clic', chau.status === 200 && (await estudio.pedir(`/api/obras/${ejemplo.body?.obra?.id}/canvas`)).status !== 200, chau);

console.log(fallas ? `\n${fallas} fallas` : '\nTodo el recorrido funciona.');
process.exit(fallas ? 1 : 0);
