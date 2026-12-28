import type { ControlVisit, PublishedPlan } from '@/lib/obras/published-plan';
import type { PublicObra } from '@/lib/obras/publication';

const number = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
export const ars = (value: number) => 'ARS ' + number.format(value);
const days = (value: number) => `${value} ${value === 1 ? 'día' : 'días'}`;
const muted = 'text-[#5a6b61]';
const card = 'overflow-hidden rounded-[20px] border border-[#e3e8df] bg-white';
const statuses = { validado: 'Validado', en_curso: 'En curso', pendiente: 'Pendiente' };

/** Cifras de la portada. Solo muestra lo que la obra publicó. */
export function WorkFigures({ work, plan, visits }: { work: PublicObra; plan: PublishedPlan | null; visits: ControlVisit[] | null }) {
  const validated = work.milestones.filter((item) => item.status === 'validado').length;
  const critical = plan?.packages.filter((item) => item.slackDays === null).length ?? 0;
  const figures = [
    plan?.totals && { label: 'Presupuesto base', value: ars(plan.totals.base), note: `Techo ${ars(plan.totals.ceiling)}` },
    plan && { label: 'Paquetes de trabajo', value: String(plan.packages.length), note: `${critical} en ruta crítica` },
    visits && { label: 'Plazo', value: days(visits[visits.length - 1].day), note: 'hasta la última visita' },
    work.milestones.length > 0 && { label: visits ? 'Visitas validadas' : 'Hitos validados', value: `${validated} de ${work.milestones.length}`, note: null },
  ].filter((item): item is { label: string; value: string; note: string | null } => Boolean(item));
  if (!figures.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-12">
      {figures.map((item) => (
        <div key={item.label}>
          <dt className="text-[13px] text-[#c9d6c2]">{item.label}</dt>
          <dd className="mt-1 whitespace-nowrap text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{item.value}</dd>
          {item.note && <dd className="mt-0.5 text-[13px] text-[#c9d6c2]">{item.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Regla de obra: cada visita de control en el día que le toca. El detalle accesible está en la lista de visitas. */
export function VisitRuler({ visits }: { visits: ControlVisit[] }) {
  const end = visits[visits.length - 1].day;
  const next = visits.find((visit) => visit.status !== 'validado');
  const ticks = Array.from({ length: Math.floor(end / 5) + 1 }, (_, index) => index * 5);
  const at = (day: number) => ({ left: `${(day / end) * 100}%` });
  return (
    <div>
      <p className="text-sm">
        {next ? <>Próxima visita: <strong>día {next.day}</strong> · {next.name}</> : 'Todas las visitas de control están validadas.'}
      </p>
      <div aria-hidden="true" className="relative mr-2 mt-5 h-6 sm:h-12">
        <span className="absolute inset-x-0 top-3 h-px bg-[#5d7a6c]" />
        {ticks.map((day) => <span key={day} style={at(day)} className="absolute top-2 h-2 w-px bg-[#5d7a6c]" />)}
        {visits.map((visit) => (
          <span key={visit.code} style={at(visit.day)} className="absolute top-0 flex -translate-x-1/2 flex-col items-center">
            <span className="grid h-6 place-items-center">
              <span className={`size-2.5 rounded-full ring-2 ring-[#1d3329] sm:size-3.5 sm:ring-4 ${visit === next ? 'bg-[#e8c547]' : visit.status === 'validado' ? 'bg-[#9fc48a]' : 'border-2 border-[#c9d6c2] bg-[#1d3329]'}`} />
            </span>
            <span className={`mt-1 hidden text-xs tabular-nums sm:block ${visit === next ? 'font-semibold text-[#e8c547]' : 'text-[#c9d6c2]'}`}>{visit.day}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Paquetes de trabajo con plazo y costo, en lugar del texto corrido de la novedad. */
export function PackagePlan({ plan, published }: { plan: PublishedPlan; published: string }) {
  const highest = Math.max(...plan.packages.map((item) => item.cost));
  const someSlack = plan.packages.some((item) => item.slackDays !== null);
  return (
    <section aria-labelledby="plan-titulo" className={card}>
      <div className="px-5 pt-5">
        <h2 id="plan-titulo" className="text-xl font-semibold tracking-tight">{plan.post.title}</h2>
        <p className={`mt-1 text-[13px] ${muted}`}>{plan.post.author} · {published}</p>
        {plan.intro && <p className="mt-3 max-w-[65ch] whitespace-pre-wrap leading-relaxed">{plan.intro.replace(/:$/, '.')}</p>}
      </div>
      <ol className="mt-4 border-t border-[#eef1ea]">
        {plan.packages.map((item) => (
          <li key={item.code} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 gap-y-1 border-b border-[#eef1ea] px-5 py-3.5 sm:grid-cols-[52px_minmax(0,1fr)_72px_132px] sm:items-center">
            <span className={`col-span-2 text-[13px] tabular-nums sm:col-span-1 ${muted}`}>{item.code}</span>
            <span className="col-span-2 font-medium leading-snug sm:col-span-1">
              {item.name}
              {item.slackDays !== null && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-[#fbf3d0] px-2 py-0.5 text-xs font-semibold text-[#6b5000]">{days(item.slackDays)} de holgura</span>}
            </span>
            <span className={`text-sm tabular-nums sm:text-right ${muted}`}>{days(item.days)}</span>
            <span className="text-right text-sm font-semibold tabular-nums">
              {ars(item.cost)}
              <span aria-hidden="true" className="mt-1.5 hidden h-1 overflow-hidden rounded-full bg-[#eef1ea] sm:block"><span className="block h-full rounded-full bg-[#4f6b3f]" style={{ width: `${(item.cost / highest) * 100}%` }} /></span>
            </span>
          </li>
        ))}
      </ol>
      {plan.totals && (
        <dl className="space-y-2 bg-[#fbfbf8] px-5 py-4 text-sm tabular-nums">
          <div className="flex justify-between gap-4"><dt className={muted}>Total base</dt><dd className="font-semibold">{ars(plan.totals.base)}</dd></div>
          <div className="flex justify-between gap-4"><dt className={muted}>Contingencia</dt><dd className="font-semibold">{ars(plan.totals.contingency)}</dd></div>
          <div className="flex justify-between gap-4 border-t border-[#e3e8df] pt-2 text-base"><dt className="font-semibold">Techo</dt><dd className="font-semibold">{ars(plan.totals.ceiling)}</dd></div>
        </dl>
      )}
      {someSlack && <p className={`border-t border-[#eef1ea] px-5 py-3.5 text-[13px] ${muted}`}>Los paquetes sin holgura están en la ruta crítica: si uno se atrasa, se atrasa la entrega.</p>}
    </section>
  );
}

/** Hitos de la obra, una sola vez. Con día publicado se leen como agenda de visitas. */
export function MilestoneList({ work, visits }: { work: PublicObra; visits: ControlVisit[] | null }) {
  const items = visits ?? work.milestones.map((item) => ({ code: null, day: null, name: item.title, status: item.status }));
  if (!items.length) return null;
  const validated = items.filter((item) => item.status === 'validado').length;
  const next = items.findIndex((item) => item.status !== 'validado');
  return (
    <section aria-labelledby="hitos-titulo" className={`${card} p-5`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="hitos-titulo" className="text-lg font-semibold tracking-tight">{visits ? 'Visitas de control' : 'Hitos'}</h2>
        <span className={`text-[13px] tabular-nums ${muted}`}>{validated} de {items.length} {visits ? 'validadas' : 'validados'}</span>
      </div>
      <ol className="mt-4">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          const done = item.status === 'validado';
          return (
            <li key={index} className="flex gap-3.5">
              <span aria-hidden="true" className="flex w-3 shrink-0 flex-col items-center">
                <span className={`mt-1 size-3 shrink-0 rounded-full ${done ? 'bg-[#4f6b3f]' : index === next ? 'bg-[#e8c547]' : 'border-2 border-[#b9c4b3] bg-white'}`} />
                {!last && <span className={`w-px flex-1 ${done ? 'bg-[#4f6b3f]' : 'bg-[#dfe5da]'}`} />}
              </span>
              <div className={`min-w-0 flex-1 text-sm ${last ? '' : 'pb-4'}`}>
                {item.day !== null && <p className={`text-[13px] tabular-nums ${muted}`}>Día {item.day} · {item.code}</p>}
                <p className="font-medium leading-snug">{item.name}</p>
                {/* El contador ya dice cuántos faltan: solo se escribe el estado que cambia algo. */}
                <p className={item.status === 'pendiente' ? 'sr-only' : `mt-0.5 text-[13px] font-semibold ${done ? 'text-[#2f5a2a]' : 'text-[#6b5000]'}`}>{statuses[item.status]}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
