export type EventoPdf = { id: string; tarea_id: string; pdf_path: string; created_at: string | null };

/**
 * PDF que un contratista puede ver o reemplazar: los de su carpeta. Los anteriores no guardaban de quién
 * eran, así que solo se aceptan si es el único que cotizó esa tarea.
 */
export async function filtrarPdfVisibles(supabase: unknown, eventos: EventoPdf[], socioId: string): Promise<EventoPdf[]> {
  const enCarpeta = (path: string) => /presupuestos\/[^/]+\/([^/]+)\/[^/]+$/.exec(path)?.[1] ?? null;
  const sinDuenio = [...new Set(eventos.filter((evento) => !enCarpeta(evento.pdf_path)).map((evento) => evento.tarea_id))];
  const cotizantes = new Map<string, Set<string>>();
  for (let i = 0; i < sinDuenio.length; i += 80) {
    const { data, error } = await (supabase as any).from('tareas_presupuestos').select('tarea_id, socio_id').in('tarea_id', sinDuenio.slice(i, i + 80));
    if (error) throw error;
    for (const fila of data ?? []) cotizantes.set(fila.tarea_id, (cotizantes.get(fila.tarea_id) ?? new Set()).add(fila.socio_id));
  }
  return eventos.filter((evento) => {
    const duenio = enCarpeta(evento.pdf_path);
    if (duenio) return duenio === socioId;
    const socios = cotizantes.get(evento.tarea_id);
    return socios?.size === 1 && socios.has(socioId);
  });
}
