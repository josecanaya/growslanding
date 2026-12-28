import type { PublicObra, WorkPost } from './publication';

export type PlanPackage = { code: string; name: string; days: number; slackDays: number | null; cost: number };
export type PublishedPlan = {
  post: WorkPost;
  intro: string;
  packages: PlanPackage[];
  totals: { base: number; contingency: number; ceiling: number } | null;
};
export type ControlVisit = { code: string; day: number; name: string; status: PublicObra['milestones'][number]['status'] };

const packageLine = /^(PT-\d+)\s*·\s*(.+?)\s*\((\d+)\s*días?,\s*(?:ruta crítica|holgura\s+(\d+)\s*d(?:ías?)?),\s*ARS\s*([\d.]+)\)$/i;
const totalsLine = /^Total base ARS\s*([\d.]+)\s*·\s*contingencia(?: auditada)? ARS\s*([\d.]+)\s*·\s*techo ARS\s*([\d.]+?)\.?$/i;
const visitTitle = /^(V\d+)\s*·\s*Día\s+(\d+)\s*·\s*(.+)$/i;
const amount = (value: string) => Number(value.replaceAll('.', ''));

/**
 * Lee los paquetes de trabajo de una novedad. Si alguna línea no respeta el
 * formato devuelve null: el texto original se muestra entero, sin perder datos.
 */
export function readPlanPost(post: WorkPost): PublishedPlan | null {
  const intro: string[] = [];
  const packages: PlanPackage[] = [];
  let totals: PublishedPlan['totals'] = null;
  for (const line of post.text.split('\n').map((value) => value.trim()).filter(Boolean)) {
    const item = packageLine.exec(line);
    const total = totalsLine.exec(line);
    if (item) packages.push({ code: item[1], name: item[2], days: Number(item[3]), slackDays: item[4] ? Number(item[4]) : null, cost: amount(item[5]) });
    else if (total) totals = { base: amount(total[1]), contingency: amount(total[2]), ceiling: amount(total[3]) };
    else if (packages.length || totals) return null;
    else intro.push(line);
  }
  return packages.length >= 2 ? { post, intro: intro.join('\n'), packages, totals } : null;
}

/** Plan más reciente publicado para la obra. */
export function publishedPlan(work: PublicObra): PublishedPlan | null {
  return [...(work.posts ?? [])]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .map(readPlanPost).find(Boolean) ?? null;
}

/** Visitas de control ubicadas por día. Null si algún hito no informa su día. */
export function controlVisits(work: PublicObra): ControlVisit[] | null {
  const visits: ControlVisit[] = [];
  for (const milestone of work.milestones) {
    const match = visitTitle.exec(milestone.title);
    if (!match || Number(match[2]) < 1) return null;
    visits.push({ code: match[1], day: Number(match[2]), name: match[3], status: milestone.status });
  }
  return visits.length >= 2 ? visits.sort((a, b) => a.day - b.day) : null;
}
