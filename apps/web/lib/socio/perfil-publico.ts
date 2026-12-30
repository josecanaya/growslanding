import type { SupabaseClient } from '@supabase/supabase-js';

export type ProfileTask = { id: string; obra_id: string; estado: string | null; fecha_fin_estimada: string | null; fecha_fin_real: string | null };
export type PublicProfile = {
  name: string; specialty: string | null; place: string | null;
  certified: number; works: number;
  /** null cuando ningún trabajo certificado tiene las dos fechas. */
  onTime: { met: number; measured: number } | null;
  /** Solo obras que su estudio ya publicó en el feed. */
  published: { id: string; title: string }[];
};

const day = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);
/** Un nombre cargado con el correo o el teléfono no se muestra. */
const safe = (value: unknown) => {
  const text = typeof value === 'string' ? value.trim() : '';
  return text && !/@|\d(?:[\s().-]*\d){6,}/.test(text) ? text : null;
};

export function publicProfile(
  person: { nombre?: unknown; apellido?: unknown; nombre_comercial?: unknown; especialidad?: unknown; localidad?: unknown },
  tasks: ProfileTask[], published: { id: string; title: string }[],
): PublicProfile {
  const certified = tasks.filter((task) => task.estado === 'validada');
  const measured = certified.filter((task) => day(task.fecha_fin_estimada) && day(task.fecha_fin_real));
  const works = new Set(certified.map((task) => task.obra_id));
  return {
    name: safe(person.nombre_comercial) ?? ([safe(person.nombre), safe(person.apellido)].filter(Boolean).join(' ') || 'Contratista'),
    specialty: safe(person.especialidad), place: safe(person.localidad), certified: certified.length, works: works.size,
    onTime: measured.length ? { met: measured.filter((task) => day(task.fecha_fin_real)! <= day(task.fecha_fin_estimada)!).length, measured: measured.length } : null,
    published: published.filter((work) => works.has(work.id)),
  };
}

/** Lee solo lo que se puede mostrar: nunca correo, teléfono, saldos ni obras sin publicar. */
export async function loadPublicProfile(db: SupabaseClient<any>, id: string): Promise<PublicProfile | null> {
  const { data: socio, error } = await db.from('socios').select('id, user_id, nombre, especialidad').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!socio) return null;
  // La misma persona puede tener una ficha por estudio.
  let ids = [socio.id as string];
  if (socio.user_id) {
    const same = await db.from('socios').select('id').eq('user_id', socio.user_id);
    if (same.error) throw same.error;
    ids = [...new Set([...ids, ...(same.data ?? []).map((row) => row.id as string)])];
  }
  const extra = await db.from('socio_perfil_extra').select('apellido, nombre_comercial, localidad').eq('socio_id', id).maybeSingle();
  const tasks: ProfileTask[] = [];
  for (let from = 0; ; from += 500) {
    const page = await db.from('tareas').select('id, obra_id, estado, fecha_fin_estimada, fecha_fin_real')
      .in('responsable_socio_id', ids).eq('estado', 'validada').order('id').range(from, from + 499);
    if (page.error) throw page.error;
    tasks.push(...(page.data as ProfileTask[]));
    if (page.data.length < 500) break;
  }
  const works = [...new Set(tasks.map((task) => task.obra_id))];
  const published: { id: string; title: string }[] = [];
  for (let index = 0; index < works.length; index += 80) {
    const page = await db.from('obras').select('id, title:canvas_ui->publication->>title')
      .in('id', works.slice(index, index + 80)).eq('canvas_ui->publication->>visible', 'true');
    if (page.error) throw page.error;
    for (const work of (page.data ?? []) as unknown as { id: string; title: string | null }[]) if (work.title) published.push({ id: work.id, title: work.title });
  }
  return publicProfile({ ...socio, ...(extra.error ? {} : extra.data ?? {}) }, tasks, published);
}
