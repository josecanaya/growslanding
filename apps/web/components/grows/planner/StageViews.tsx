'use client';

import { useState } from 'react';
import { Check, Circle } from 'lucide-react';
import type { WorkTask, WorkQuote, comparableQuotes } from '@/lib/obras/procurement';
import { phaseIdOf, type Plan, type PlanView } from '@/lib/obras/planner';
import { card, days, money, primary, secondary } from './ui';

export type Work = { tasks: WorkTask[]; quotes: WorkQuote[]; comparisons: ReturnType<typeof comparableQuotes> };
export type Round = { version: number; goal: number; closes: string };
export type Go = (href: string) => void;

const STATES: Record<string, string> = { pendiente: 'Pendiente', en_progreso: 'En curso', para_validar: 'Para revisar', validada: 'Validada', rechazada: 'Rechazada' };
export const stateLabel = (state: string) => STATES[state] ?? state.replaceAll('_', ' ');

export function Empty({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return <section className={`${card} px-6 py-12 text-center`}><h2 className="text-lg font-semibold">{title}</h2>
    {text && <p className="mx-auto mt-2 max-w-md text-sm text-[#5c7266]">{text}</p>}{children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}</section>;
}

export function RoundView({ view, round, profileReady, go, studio }: { view: PlanView; round: Round | undefined; profileReady: boolean; go: Go; studio: string }) {
  if (round) return <section className={`${card} p-6`}><h2 className="text-lg font-semibold">Ronda abierta</h2>
    <dl className="mt-4 flex flex-wrap gap-8"><div><dt className="text-xs text-[#5c7266]">Objetivo</dt><dd className="text-2xl font-semibold">{money(Number(round.goal), 'USD')}</dd></div>
      <div><dt className="text-xs text-[#5c7266]">Cierra</dt><dd className="text-2xl font-semibold">{round.closes.split('-').reverse().join('/')}</dd></div></dl>
    <p className="mt-4 text-sm text-[#5c7266]">El plan quedó fijo. Los cambios se cargan como adicionales.</p><button type="button" onClick={() => go(studio)} className={`${secondary} mt-5`}>Ver ronda y adicionales</button></section>;
  const rows = view.phases.flatMap((phase) => phase.rows);
  const checks: [string, boolean][] = [
    ['Todas las tareas tienen días y costo', rows.length > 0 && rows.every((row) => row.task.duracionDias && row.task.capitalAmount != null)],
    ['Costos en dólares', rows.length > 0 && rows.every((row) => row.task.capitalCurrency === 'USD')],
    ['Ficha del proyecto completa', profileReady],
  ];
  return <section className={`${card} p-6`}><h2 className="text-lg font-semibold">Para abrir la ronda falta</h2>
    <ul className="mt-4 space-y-3">{checks.map(([text, ok]) => <li key={text} className="flex items-center gap-3 text-sm">{ok ? <Check className="h-5 w-5 text-[#2f7d5b]" aria-label="Listo" /> : <Circle className="h-5 w-5 text-[#b3c0b4]" aria-label="Falta" />}<span className={ok ? 'text-[#5c7266]' : 'font-medium'}>{text}</span></li>)}</ul>
    <p className="mt-5 text-sm text-[#5c7266]">Es una ronda de ensayo, sin dinero real. Al abrirla, el plan queda fijo.</p>
    <button type="button" onClick={() => go(studio)} className={`${primary} mt-4`}>Preparar la ronda</button></section>;
}

export function PackagesView({ plan, view, publishedIds, canPublish, onPublish, go, editor }: { plan: Plan; view: PlanView; publishedIds: Set<string>; canPublish: boolean; onPublish: () => Promise<string>; go: Go; editor: string }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const tasks = plan.nodes.filter((node) => node.type === 'tarea');
  if (!tasks.length) return <Empty title="Todavía no hay tareas para cotizar" />;
  const pending = tasks.filter((task) => !publishedIds.has(task.id)).length;
  const order = new Map(view.phases.map((phase, index) => [phase.id, index]));
  const groups = [...plan.budgetGroups.map((group) => ({ id: group.id, name: group.name })), { id: undefined as string | undefined, name: 'Sin pliego' }]
    .map((group) => ({ ...group, tasks: tasks.filter((task) => task.budgetGroupId === group.id) })).filter((group) => group.tasks.length)
    .sort((a, b) => (order.get(phaseIdOf(plan.nodes, a.tasks[0].id)) ?? 0) - (order.get(phaseIdOf(plan.nodes, b.tasks[0].id)) ?? 0));
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{groups.map((group) => {
      const sent = group.tasks.filter((task) => publishedIds.has(task.id)).length;
      return <article key={group.id ?? 'sin'} className={`${card} p-5`}><h3 className="font-semibold">{group.name}</h3>
        <p className="mt-3 text-2xl font-semibold tabular-nums">{money(group.tasks.reduce((sum, task) => sum + Number(task.capitalAmount ?? 0), 0), view.currency)}</p>
        <p className="mt-1 text-sm text-[#5c7266]">{group.tasks.length} {group.tasks.length === 1 ? 'tarea' : 'tareas'} · {sent === group.tasks.length ? 'publicado' : sent ? `${sent} publicadas` : 'sin publicar'}</p></article>;
    })}</div>
    {message && <p role="status" className="rounded-xl bg-[#e5efe4] px-4 py-3 text-sm">{message}</p>}
    <div className="flex flex-wrap items-center gap-2">
      {pending > 0 && canPublish && (confirming ? <><span className="text-sm">¿Publicar {pending} {pending === 1 ? 'tarea' : 'tareas'} como trabajos a cotizar?</span>
        <button type="button" disabled={busy} onClick={async () => { setBusy(true); setMessage(await onPublish()); setBusy(false); setConfirming(false); }} className={primary}>{busy ? 'Publicando…' : 'Sí, publicar'}</button>
        <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={secondary}>Cancelar</button></>
        : <button type="button" onClick={() => setConfirming(true)} className={primary}>Publicar para cotizar</button>)}
      <button type="button" onClick={() => go(editor)} className={secondary}>Armar y enviar pliegos</button>
    </div>
  </div>;
}

export function QuotesView({ work, go, approve }: { work: Work; go: Go; approve: string }) {
  if (!work.comparisons.length) return <Empty title="Todavía no llegaron presupuestos" text="Cuando un contratista cotice, vas a comparar acá precio y plazo." />;
  return <div className="space-y-4">{work.comparisons.map((group) => <article key={`${group.taskId}-${group.currency}-${group.quantity}-${group.unit}`} className={`${card} p-5`}>
    <h3 className="font-semibold">{work.tasks.find((task) => task.id === group.taskId)?.title ?? 'Trabajo'}</h3>
    {group.quantity != null && <p className="text-xs text-[#5c7266]">{group.quantity} {group.unit}</p>}
    <ul className="mt-3 divide-y divide-[#eef2ed]">{group.quotes.map((quote, index) => <li key={quote.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 text-sm">
      <strong className="tabular-nums">{money(Number(quote.monto), group.currency)}</strong><span>{quote.dias_reales == null ? 'Plazo sin informar' : days(quote.dias_reales)}</span>
      {index === 0 && group.quotes.length > 1 && <span className="rounded-full bg-[#e5efe4] px-2 py-0.5 text-xs font-medium text-[#2f7d5b]">Menor precio</span>}
      <span className="ml-auto text-[#5c7266]">{stateLabel((quote.estado ?? '').toLowerCase())}</span>{quote.notas && <p className="w-full break-words text-[#5c7266]">{quote.notas}</p>}</li>)}</ul>
  </article>)}<button type="button" onClick={() => go(approve)} className={primary}>Elegir y aprobar</button></div>;
}

export function WorkView({ tasks, title, text, go, detail }: { tasks: WorkTask[]; title: string; text: string; go: Go; detail: string }) {
  if (!tasks.length) return <Empty title={title} text={text} />;
  return <div className="space-y-4"><ul className={`${card} divide-y divide-[#eef2ed]`}>{tasks.map((task) => <li key={task.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-sm">
    <span className="min-w-0 flex-1 basis-48 font-medium">{task.title}</span>
    {task.avance != null && <span className="flex items-center gap-2 text-xs tabular-nums text-[#5c7266]"><span className="h-1.5 w-24 overflow-hidden rounded-full bg-[#e5ebe4]"><span className="block h-full rounded-full bg-[#2f7d5b]" style={{ width: `${Math.min(100, Math.max(0, task.avance))}%` }} /></span>{task.avance}%</span>}
    <span className="rounded-full bg-[#f0f4ef] px-2.5 py-1 text-xs">{stateLabel(task.estado)}</span></li>)}</ul>
    <button type="button" onClick={() => go(detail)} className={secondary}>Abrir trabajos</button></div>;
}
