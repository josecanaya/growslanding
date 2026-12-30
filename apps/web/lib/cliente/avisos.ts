export type NoticeLink = { label: string; href: string };
type Notice = { obra_id?: string | null; tarea_id?: string | null; tipo?: string | null };

/** Solo arma enlaces con lo que el aviso trae guardado. */
export function noticeLinks(notice: Notice): NoticeLink[] {
  if (!notice.obra_id) return [];
  const obra = `/obras/${encodeURIComponent(notice.obra_id)}`;
  const kind = (notice.tipo ?? '').toLowerCase();
  const links: NoticeLink[] = [{ label: 'Ver obra', href: obra }];
  if (kind.startsWith('presupuesto')) links.push({ label: 'Ver ofertas', href: `${obra}?vista=aprobacion` });
  if (notice.tarea_id && !kind.startsWith('presupuesto')) {
    links.push({ label: 'Ver tarea', href: `${obra}?vista=${kind === 'avance' ? 'certificacion' : 'ejecucion'}&tarea=${encodeURIComponent(notice.tarea_id)}` });
  } else if (kind === 'avance') links.push({ label: 'Ver certificación', href: `${obra}?vista=certificacion` });
  return links;
}
