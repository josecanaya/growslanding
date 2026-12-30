import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/session-user';
import { createServiceSupabaseClient } from '@/lib/supabase-server';
import { listAccessibleOrgIds } from '@/lib/orgs';
import { estadoPresupuestoEsAprobado } from '@/lib/domain/aprobacion-presupuesto-tarea';
import { listSocioRecordsForAuthUser, type SocioAuthRecord } from '@/lib/socios/resolveSocioForAuthUser';
import { socioPuedeAccederDatosObra } from '@/lib/socios/agenda-access';

type ServiceClient = ReturnType<typeof createServiceSupabaseClient>;
type Usuario = { id: string; email?: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

export class ObraAccessError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Respuesta para un error de acceso; null si el error es de otro tipo. */
export function respuestaSinAcceso(error: unknown): NextResponse | null {
  if (!(error instanceof ObraAccessError)) return null;
  return NextResponse.json(
    { success: false, ok: false, error: error.message, message: error.message },
    { status: error.status },
  );
}

/** Usuario de la sesión, verificado por el servidor. Nunca se toma de headers ni del body. */
export async function requireSesion(): Promise<{ user: Usuario; supabase: ServiceClient }> {
  const user = await getSessionUser();
  if (!user) throw new ObraAccessError(401, 'Iniciá sesión para continuar.');
  return { user: { id: user.id, email: user.email ?? null }, supabase: createServiceSupabaseClient() };
}

/** Dueño de la organización o líder con invitación aceptada. */
export async function esResponsableDeOrg(supabase: ServiceClient, user: Usuario, orgId: string): Promise<boolean> {
  const { data: owner, error: ownerError } = await supabase.from('organizations').select('id').eq('id', orgId).eq('user_id', user.id).maybeSingle();
  if (ownerError) throw new ObraAccessError(503, 'No se pudo comprobar el permiso.');
  if (owner) return true;
  if (!user.email) return false;
  const invites = await (supabase as any).from('leader_invites').select('org_id').eq('org_id', orgId).eq('email', user.email).eq('status', 'accepted').limit(1);
  if (invites.error) throw new ObraAccessError(503, 'No se pudo comprobar el permiso.');
  return invites.data?.length > 0;
}

/** Exige ser dueño o líder. Sin `orgId` usa la organización propia o la que lidera. */
export async function requireOrgResponsable(orgId?: string | null) {
  const { user, supabase } = await requireSesion();
  if (orgId) {
    if (!esUuid(orgId) || !(await esResponsableDeOrg(supabase, user, orgId))) {
      throw new ObraAccessError(403, 'No tenés permiso en esta organización.');
    }
    return { user, supabase, orgId };
  }
  const own = await supabase.from('organizations').select('id').eq('user_id', user.id).order('created_at').limit(1).maybeSingle();
  if (own.error) throw new ObraAccessError(503, 'No se pudo comprobar el permiso.');
  if (own.data) return { user, supabase, orgId: own.data.id as string };
  if (user.email) {
    const led = await (supabase as any).from('leader_invites').select('org_id').eq('email', user.email).eq('status', 'accepted').limit(1);
    if (led.error) throw new ObraAccessError(503, 'No se pudo comprobar el permiso.');
    if (led.data?.[0]?.org_id) return { user, supabase, orgId: led.data[0].org_id as string };
  }
  throw new ObraAccessError(403, 'Necesitás una organización propia para hacer esto.');
}

export async function requireObraAccess(obraId: string, write = false) {
  const user = await getSessionUser();
  if (!user) throw new ObraAccessError(401, 'Iniciá sesión para acceder a la obra.');
  const supabase = createServiceSupabaseClient();
  const { data: obra, error: obraError } = await supabase.from('obras').select('id, org_id').eq('id', obraId).maybeSingle();
  if (obraError) throw new ObraAccessError(503, 'No se pudo comprobar el acceso.');
  if (!obra) throw new ObraAccessError(404, 'Obra no encontrada.');
  if (write) {
    if (!(await esResponsableDeOrg(supabase, user, obra.org_id))) {
      throw new ObraAccessError(403, 'Solo el responsable o coordinador puede modificar el plan y sus documentos.');
    }
  } else {
    const orgs = await listAccessibleOrgIds(supabase, user.id, user.email);
    if (!orgs.includes(obra.org_id)) throw new ObraAccessError(403, 'Sin acceso a esta obra.');
  }
  return { supabase, user, orgId: obra.org_id };
}

/** Responsable de la obra, o contratista que es contacto de la organización o ya participa en la obra. */
export async function requireObraParticipante(obraId: string) {
  const { user, supabase } = await requireSesion();
  if (!esUuid(obraId)) throw new ObraAccessError(400, 'Falta la obra.');
  const { data: obra, error } = await supabase.from('obras').select('id, org_id').eq('id', obraId).maybeSingle();
  if (error) throw new ObraAccessError(503, 'No se pudo comprobar el acceso.');
  if (!obra) throw new ObraAccessError(404, 'Obra no encontrada.');
  if (await esResponsableDeOrg(supabase, user, obra.org_id)) {
    return { user, supabase, orgId: obra.org_id as string, responsable: true, socioId: null as string | null };
  }
  for (const socio of await listSocioRecordsForAuthUser(supabase, user)) {
    if (await socioPuedeAccederDatosObra(supabase, socio.id, { id: obra.id, org_id: obra.org_id })) {
      return { user, supabase, orgId: obra.org_id as string, responsable: false, socioId: socio.id as string | null };
    }
  }
  throw new ObraAccessError(403, 'Sin acceso a esta obra.');
}

/** Todas las tareas tienen que ser de esa obra. */
export async function requireTareasDeObra(supabase: ServiceClient, obraId: string, tareaIds: unknown): Promise<string[]> {
  if (!Array.isArray(tareaIds) || tareaIds.length === 0 || !tareaIds.every(esUuid)) {
    throw new ObraAccessError(400, 'Faltan las tareas.');
  }
  const ids = [...new Set(tareaIds as string[])];
  let found = 0;
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await supabase.from('tareas').select('id').eq('obra_id', obraId).in('id', ids.slice(i, i + 80));
    if (error) throw new ObraAccessError(503, 'No se pudieron comprobar las tareas.');
    found += data?.length ?? 0;
  }
  if (found !== ids.length) throw new ObraAccessError(403, 'Hay tareas que no son de esta obra.');
  return ids;
}

async function socioAsignadoATarea(
  supabase: ServiceClient, user: Usuario, socios: SocioAuthRecord[],
  tarea: { id: string; responsable_socio_id: string | null; responsable: string | null; cuadrilla_id: string | null },
  subtareaSocioId?: string | null,
): Promise<string | null> {
  const ids = socios.map((socio) => socio.id);
  if (!ids.length) return null;
  for (const asignado of [subtareaSocioId, tarea.responsable_socio_id, tarea.cuadrilla_id]) {
    if (asignado && ids.includes(asignado)) return asignado;
  }
  const db = supabase as any;
  const { data: presupuestos } = await db.from('tareas_presupuestos').select('socio_id, estado').eq('tarea_id', tarea.id).in('socio_id', ids);
  const aprobado = (presupuestos ?? []).find((p: { estado?: string | null }) => estadoPresupuestoEsAprobado(p.estado));
  if (aprobado) return aprobado.socio_id;
  if (tarea.cuadrilla_id) {
    const { data: miembros } = await db.from('cuadrilla_socios').select('socio_id').eq('cuadrilla_id', tarea.cuadrilla_id).in('socio_id', ids).or('activo.is.null,activo.eq.true').limit(1);
    if (miembros?.[0]) return miembros[0].socio_id;
  }
  const email = user.email?.trim().toLowerCase();
  if (!tarea.responsable_socio_id && email && tarea.responsable?.trim().toLowerCase() === email) return ids[0];
  return null;
}

/** Responsable de la organización o contratista asignado a la tarea. */
export async function requireTareaAccess(tareaId: string, subtareaSocioId?: string | null) {
  const { user, supabase } = await requireSesion();
  if (!esUuid(tareaId)) throw new ObraAccessError(400, 'Tarea inválida.');
  const { data, error } = await (supabase as any).from('tareas')
    .select('id, org_id, obra_id, responsable_socio_id, responsable, cuadrilla_id').eq('id', tareaId).maybeSingle();
  if (error) throw new ObraAccessError(503, 'No se pudo comprobar el acceso.');
  if (!data) throw new ObraAccessError(404, 'Tarea no encontrada.');
  const tarea = data as { id: string; org_id: string; obra_id: string | null; responsable_socio_id: string | null; responsable: string | null; cuadrilla_id: string | null };
  const socioId = await socioAsignadoATarea(supabase, user, await listSocioRecordsForAuthUser(supabase, user), tarea, subtareaSocioId);
  const responsable = socioId ? false : await esResponsableDeOrg(supabase, user, tarea.org_id);
  if (!socioId && !responsable) throw new ObraAccessError(403, 'Sin acceso a esta tarea.');
  return { user, supabase, tarea, socioId, responsable };
}

export async function requireSubtareaAccess(subtareaId: string) {
  const { supabase } = await requireSesion();
  if (!esUuid(subtareaId)) throw new ObraAccessError(400, 'Bloque inválido.');
  const { data, error } = await (supabase as any).from('tareas_subtareas').select('id, tarea_id, socio_id').eq('id', subtareaId).maybeSingle();
  if (error) throw new ObraAccessError(503, 'No se pudo comprobar el acceso.');
  if (!data) throw new ObraAccessError(404, 'Bloque no encontrado.');
  return { ...(await requireTareaAccess(data.tarea_id, data.socio_id)), subtareaId };
}

/** Identificadores con los que una cuenta puede recibir avisos: ella misma y sus fichas de contratista. */
export async function identidadesDeSesion() {
  const { user, supabase } = await requireSesion();
  const socioIds = (await listSocioRecordsForAuthUser(supabase, user)).map((socio) => socio.id);
  return { user, supabase, socioIds, ids: [...new Set([user.id, ...socioIds])] };
}

/**
 * El navegador puede pedir actuar con una de sus identidades (dueño o contratista).
 * Se acepta solo si pertenece a la sesión.
 */
export function elegirIdentidad(pedida: string | null | undefined, propias: string[]): string | null {
  if (!pedida) return null;
  if (!propias.includes(pedida)) throw new ObraAccessError(403, 'Esa identidad no es de tu cuenta.');
  return pedida;
}
