'use client';

import { useMemo } from 'react';
import { disbursements, planDate, type Plan, type PlanView } from '@/lib/obras/planner';
import { card, input, money, shortDate } from './ui';

const TERMS = [
  ['Ruta crítica', 'Las tareas que, si se atrasan, atrasan toda la obra. Van en naranja.'],
  ['Pliego', 'Un grupo de tareas que mandás a cotizar juntas.'],
  ['IFC', 'El archivo del modelo 3D de la obra, el que exportan Revit o Archicad.'],
  ['MCU', 'La unidad en la que se divide una ronda de inversión. Hoy es un ensayo: no mueve dinero real.'],
];

/** Fechas, desembolsos por mes y explicación de los términos del plan. */
export default function PlanSummary({ view, plan, editable, onStart }: { view: PlanView; plan: Plan; editable: boolean; onStart: (date: string | null) => void }) {
  const start = plan.fechaInicio ?? null;
  const months = useMemo(() => disbursements(view, start), [view, start]);
  const most = Math.max(1, ...months.map((month) => month.amount));
  const paid = plan.nodes.reduce((sum, node) => sum + (node.type === 'tarea' ? node.pagado ?? 0 : 0), 0);
  return <section className={`${card} flex flex-wrap items-end gap-x-8 gap-y-4 p-4 sm:px-5`}>
    <label className="text-xs font-medium text-[#5c7266]">Empieza el<input type="date" value={start ?? ''} disabled={!editable} onChange={(event) => onStart(event.target.value || null)} className={`${input} mt-1 !w-auto`} /></label>
    <p className="text-sm"><span className="block text-xs font-medium text-[#5c7266]">Termina</span><span className="block py-2.5 font-semibold">{start ? shortDate(planDate(start, view.days - 1)) : `Día ${view.days}`}</span></p>
    {paid > 0 && <p className="text-sm"><span className="block text-xs font-medium text-[#5c7266]">Ya pagado</span><span className="block py-2.5 font-semibold">{money(paid, view.currency)}</span></p>}
    {months.length > 0 && <details className="min-w-0 text-sm open:w-full"><summary className="cursor-pointer py-2.5 font-medium">Cuánto se gasta por mes</summary>
      <ul className="mt-2 max-w-xl space-y-2">{months.map((month) => <li key={month.label} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3"><span className="text-[#5c7266]">{month.label}</span><span className="h-2 rounded-full bg-[#e5ece4]"><span className="block h-full rounded-full bg-[#2f7d5b]" style={{ width: `${month.amount / most * 100}%` }} /></span><span className="tabular-nums">{money(month.amount, view.currency)}</span></li>)}</ul>
      <p className="mt-3 text-xs text-[#5c7266]">Reparte el costo de cada tarea parejo entre sus días. Los días son corridos.</p></details>}
    <details className="min-w-0 text-sm open:w-full"><summary className="cursor-pointer py-2.5 font-medium">¿Qué significa cada término?</summary>
      <dl className="mt-1 grid gap-3 sm:grid-cols-2">{TERMS.map(([term, text]) => <div key={term}><dt className="font-medium">{term}</dt><dd className="text-[#5c7266]">{text}</dd></div>)}</dl></details>
  </section>;
}
