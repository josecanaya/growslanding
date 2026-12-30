export type FilaPedido = { id: string; tarea_id: string | null; socio_id: string | null; estado: string | null };
export type PlanPedidos = {
  crear: { tareaId: string; socioId: string }[];
  /** Pedidos rechazados que se vuelven a abrir: una sola fila por tarea y contratista. */
  reabrir: string[];
  yaPedidos: number;
  adjudicadas: string[];
};

const upper = (estado: string | null) => String(estado ?? 'PENDIENTE').toUpperCase();
const APROBADOS = new Set(['APROBADO', 'ACEPTADO']);

/** Qué filas hay que crear o reabrir para no duplicar pedidos ni reabrir trabajos adjudicados. */
export function planificarPedidos(tareaIds: string[], socioIds: string[], existentes: FilaPedido[]): PlanPedidos {
  const adjudicadas = new Set(existentes.filter((row) => APROBADOS.has(upper(row.estado))).map((row) => row.tarea_id));
  const plan: PlanPedidos = { crear: [], reabrir: [], yaPedidos: 0, adjudicadas: [] };
  for (const tareaId of new Set(tareaIds)) {
    if (adjudicadas.has(tareaId)) { plan.adjudicadas.push(tareaId); continue; }
    for (const socioId of new Set(socioIds)) {
      const propias = existentes.filter((row) => row.tarea_id === tareaId && row.socio_id === socioId);
      if (!propias.length) plan.crear.push({ tareaId, socioId });
      else if (propias.every((row) => upper(row.estado) === 'RECHAZADO')) plan.reabrir.push(propias[0].id);
      else plan.yaPedidos += 1;
    }
  }
  return plan;
}

export type Contratista = { id: string; nombre: string; especialidad: string | null };

/** Contratistas propios: los de la organización, los agendados y los integrantes de sus cuadrillas. */
export async function contratistasDeOrg(db: any, orgId: string): Promise<Contratista[]> {
  const [propios, agenda, cuadrillas] = await Promise.all([
    db.from('socios').select('id').eq('org_id', orgId),
    db.from('cliente_socio_agenda').select('socio_id').eq('org_id', orgId).in('estado', ['activo', 'pendiente']),
    db.from('cuadrillas').select('id').eq('org_id', orgId),
  ]);
  if (propios.error) throw propios.error;
  if (agenda.error && agenda.error.code !== '42P01') throw agenda.error;
  const ids = new Set<string>([...(propios.data ?? []).map((row: any) => row.id), ...(agenda.data ?? []).map((row: any) => row.socio_id)]);
  const cuadrillaIds = (cuadrillas.data ?? []).map((row: any) => row.id);
  if (cuadrillaIds.length) {
    const miembros = await db.from('cuadrilla_socios').select('socio_id, activo').in('cuadrilla_id', cuadrillaIds.slice(0, 200));
    for (const row of miembros.data ?? []) if (row.activo !== false) ids.add(row.socio_id);
  }
  const all: Contratista[] = [];
  const list = [...ids];
  for (let index = 0; index < list.length; index += 100) {
    const socios = await db.from('socios').select('id, nombre, email, especialidad, estado').in('id', list.slice(index, index + 100));
    if (socios.error) throw socios.error;
    for (const row of socios.data ?? []) {
      if (String(row.estado ?? '').toLowerCase() === 'inactivo') continue;
      all.push({ id: row.id, nombre: row.nombre?.trim() || row.email || 'Contratista sin nombre', especialidad: row.especialidad ?? null });
    }
  }
  return all.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
