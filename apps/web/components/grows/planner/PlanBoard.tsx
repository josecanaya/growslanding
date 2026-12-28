'use client';

import { useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { ChevronDown, Pencil, Plus } from 'lucide-react';
import type { PlanPhase, PlanRow, PlanView } from '@/lib/obras/planner';
import { card, days, input, money, primary, secondary, toNumber } from './ui';

const SUGGESTED = ['Preparación', 'Fundaciones', 'Estructura', 'Cerramientos', 'Instalaciones', 'Terminaciones'];
const GRID = 'md:grid md:grid-cols-[minmax(17rem,24rem)_1fr] md:items-center';
export type NewTask = { title: string; days: number; cost: number | null };

/** Marcas del calendario: entre 4 y 8, en múltiplos de semana. */
function ticks(total: number) {
  const step = [7, 14, 28, 56, 112, 224, 448].find((size) => total / size <= 8) ?? Math.ceil(total / 8);
  return Array.from({ length: Math.floor((total - 1) / step) + 1 }, (_, index) => index * step);
}

function Bar({ row, total, editable, related, onDuration }: { row: PlanRow; total: number; editable: boolean; related: boolean; onDuration: (value: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const drag = useRef<{ x: number; width: number; from: number } | null>(null);
  const length = draft ?? row.end - row.start;
  function start(event: PointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width: event.currentTarget.closest('[data-track]')!.clientWidth, from: length };
    setDraft(length);
  }
  function finish(save: boolean) {
    if (save && drag.current && draft != null && draft !== drag.current.from) onDuration(draft);
    drag.current = null;
    setDraft(null);
  }
  const color = row.critical ? 'bg-[#d0653b]' : 'bg-[#7fa88f]';
  return <div data-track className="relative h-7">
    <div className={`absolute top-1 h-5 rounded-md ${color} ${related ? 'ring-2 ring-[#19362d]/50 ring-offset-1' : ''}`}
      style={{ left: `${row.start / total * 100}%`, width: `max(8px, ${length / total * 100}%)` }}>
      {editable && <span aria-hidden title="Arrastrá para cambiar los días" onClick={(event) => event.stopPropagation()}
        onPointerDown={start} onPointerUp={() => finish(true)} onPointerCancel={() => finish(false)}
        onPointerMove={(event) => { if (drag.current) setDraft(Math.max(1, Math.round(drag.current.from + (event.clientX - drag.current.x) / drag.current.width * total))); }}
        className="absolute -right-1.5 top-0 hidden h-full w-4 cursor-ew-resize touch-none place-items-center md:grid"><span className="h-3 w-0.5 rounded bg-white/90" /></span>}
      {draft != null && <span className="absolute left-full top-0 z-10 ml-3 whitespace-nowrap rounded bg-[#19362d] px-1.5 text-xs leading-5 text-white">{days(draft)}</span>}
    </div>
  </div>;
}

function AddTask({ phase, onAdd }: { phase: string; onAdd: (tasks: NewTask[]) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('1');
  const [cost, setCost] = useState('');
  const field = useRef<HTMLInputElement>(null);
  if (!open) return <button type="button" onClick={() => setOpen(true)} aria-label={`Agregar tarea en ${phase}`}
    className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-[#5c7266] transition hover:bg-[#f5f8f4] hover:text-[#19362d]"><Plus className="h-4 w-4" />Agregar tarea</button>;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    onAdd([{ title, days: toNumber(duration) || 1, cost: toNumber(cost) }]);
    setTitle('');
    setCost('');
    field.current?.focus();
  }
  return <form onSubmit={submit} onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }} className="flex flex-wrap items-center gap-2 bg-[#f5f8f4] px-3 py-2.5">
    <input ref={field} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} aria-label="Nombre de la tarea" placeholder="Nombre de la tarea"
      onPaste={(event) => {
        const lines = event.clipboardData.getData('text').split(/\r?\n/).map((line) => line.replace(/^[\s•*-]+/, '').trim().slice(0, 160)).filter(Boolean);
        if (lines.length < 2) return;
        event.preventDefault();
        onAdd(lines.slice(0, 100).map((line) => ({ title: line, days: toNumber(duration) || 1, cost: null })));
      }} className={`${input} min-w-[12rem] flex-1`} />
    <label className="flex items-center gap-1.5 text-sm text-[#5c7266]"><input value={duration} onChange={(event) => setDuration(event.target.value)} inputMode="numeric" aria-label="Días" className={`${input} !w-16 text-center`} />días</label>
    <input value={cost} onChange={(event) => setCost(event.target.value)} inputMode="decimal" aria-label="Costo" placeholder="Costo" className={`${input} !w-32`} />
    <button className={primary} disabled={!title.trim()}>Agregar</button>
    <button type="button" onClick={() => setOpen(false)} className="px-2 py-2 text-sm text-[#5c7266]">Listo</button>
  </form>;
}

function AddPhase({ onAdd, first }: { onAdd: (title: string) => void; first: boolean }) {
  const [open, setOpen] = useState(first);
  const [title, setTitle] = useState('');
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={secondary}><Plus className="h-4 w-4" />Agregar fase</button>;
  return <form className="flex w-full max-w-md gap-2" onSubmit={(event) => { event.preventDefault(); if (title.trim()) { onAdd(title); setTitle(''); } }}
    onKeyDown={(event) => { if (event.key === 'Escape' && !first) setOpen(false); }}>
    <input autoFocus={!first} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} aria-label="Nombre de la fase" placeholder="Nombre de la fase" className={input} />
    <button className={primary} disabled={!title.trim()}>Agregar</button>
  </form>;
}

export default function PlanBoard({ view, detail, editable, selectedId, related, onSelect, onOpenPhase, onAddTasks, onAddPhase, onDuration }: {
  view: PlanView; detail: boolean; editable: boolean; selectedId: string | null; related: Set<string>;
  onSelect: (id: string) => void; onOpenPhase: (id: string) => void; onAddTasks: (phase: string | null, tasks: NewTask[]) => void;
  onAddPhase: (title: string) => void; onDuration: (id: string, value: number) => void;
}) {
  const [closed, setClosed] = useState<Set<string | null>>(new Set());
  const [onlyCritical, setOnlyCritical] = useState(false);
  const total = Math.max(view.days, 7);
  const marks = ticks(total);

  if (!view.phases.length) return <section className={`${card} px-5 py-12 text-center`}>
    <h2 className="text-xl font-semibold">¿Por dónde empieza la obra?</h2>
    {editable ? <><div className="mx-auto mt-5 flex max-w-xl flex-wrap justify-center gap-2">{SUGGESTED.map((title) => <button key={title} type="button" onClick={() => onAddPhase(title)} className={secondary}><Plus className="h-4 w-4" />{title}</button>)}</div>
      <div className="mt-5 flex justify-center"><AddPhase first onAdd={onAddPhase} /></div></> : <p className="mt-2 text-sm text-[#5c7266]">Todavía no hay fases cargadas.</p>}
  </section>;

  const phaseHead = (phase: PlanPhase) => {
    const open = detail && !closed.has(phase.id);
    return <div className={`${GRID} pb-3 md:pb-0 ${detail ? 'bg-[#f8faf7]' : ''}`}>
      <div className="flex min-w-0 items-center gap-1 px-2 py-2">
        <button type="button" aria-expanded={detail ? open : undefined}
          onClick={() => { if (detail) setClosed((items) => { const next = new Set(items); if (!next.delete(phase.id)) next.add(phase.id); return next; }); else if (phase.id) onSelect(phase.id); }}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[#eef3ec]">
          {detail && <ChevronDown className={`h-4 w-4 shrink-0 text-[#6a7d71] transition ${open ? '' : '-rotate-90'}`} />}
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{phase.title}</span>
            <span className="block text-xs text-[#6a7d71]">{phase.rows.length ? `${days(phase.end - phase.start)} · ${money(phase.cost, view.currency)}` : 'Sin tareas'}</span></span>
        </button>
        {phase.id && (detail ? editable && <button type="button" onClick={() => onSelect(phase.id!)} aria-label={`Editar fase ${phase.title}`} className="rounded-lg p-2 text-[#6a7d71] hover:bg-[#eef3ec] hover:text-[#19362d]"><Pencil className="h-3.5 w-3.5" /></button>
          : <button type="button" onClick={() => onOpenPhase(phase.id!)} className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-medium text-[#2f7d5b] hover:bg-[#eef3ec]">Ver tareas</button>)}
      </div>
      <div className="relative ml-10 mr-4 h-2.5 md:ml-4">{phase.rows.length > 0 && <span className="absolute h-full rounded-full bg-[#19362d]/75" style={{ left: `${phase.start / total * 100}%`, width: `max(8px, ${(phase.end - phase.start) / total * 100}%)` }} />}</div>
    </div>;
  };

  return <section className="space-y-4">
    <div className={`${card} overflow-hidden`}>
      <div className={`${GRID} border-b border-[#e1e8e0]`}>
        <div className="flex items-center gap-3 px-4 py-3 text-xs text-[#5c7266]">
          {detail && view.critical > 0 ? <button type="button" aria-pressed={onlyCritical} onClick={() => setOnlyCritical(!onlyCritical)}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${onlyCritical ? 'border-[#d0653b] bg-[#fbeee8] text-[#973f1b]' : 'border-[#d5ded4]'}`}><span className="h-2.5 w-2.5 rounded-sm bg-[#d0653b]" />Ruta crítica</button> : <span>{detail ? 'Tareas' : 'Fases'}</span>}
          {detail && view.critical > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#7fa88f]" />Con margen</span>}
        </div>
        <div aria-hidden className="relative mx-4 hidden h-5 text-xs text-[#6a7d71] md:block">{marks.map((day) => <span key={day} className="absolute border-l border-[#d5ded4] pl-1" style={{ left: `${day / total * 100}%` }}>{day === 0 ? 'Día 1' : day + 1}</span>)}</div>
      </div>
      {view.phases.map((phase) => <div key={phase.id ?? 'sin-fase'} className="border-b border-[#e9eee8] last:border-0">
        {phaseHead(phase)}
        {detail && !closed.has(phase.id) && <>
          <ul>{phase.rows.filter((row) => !onlyCritical || row.critical).map((row) => <li key={row.task.id}
            className={`${GRID} border-t border-[#f0f4ef] transition ${selectedId === row.task.id ? 'bg-[#eaf2ea]' : 'hover:bg-[#f8faf7]'}`}>
            <button type="button" onClick={() => onSelect(row.task.id)} aria-pressed={selectedId === row.task.id} className="flex w-full min-w-0 items-center gap-3 py-2.5 pl-10 pr-4 text-left">
              <span className="min-w-0 flex-1 text-sm leading-snug md:truncate" title={row.task.title}>{row.task.title}</span>
              <span className={`shrink-0 text-xs tabular-nums ${row.task.duracionDias ? 'text-[#5c7266]' : 'font-medium text-[#973f1b]'}`}>{row.task.duracionDias ? `${row.task.duracionDias} d` : 'Sin días'}</span>
              {row.critical && <span className="sr-only">Ruta crítica</span>}
            </button>
            <div className="mb-2 ml-10 mr-4 cursor-pointer md:mb-0 md:ml-4" onClick={() => onSelect(row.task.id)}>
              <Bar row={row} total={total} editable={editable} related={related.has(row.task.id)} onDuration={(value) => onDuration(row.task.id, value)} />
            </div>
          </li>)}</ul>
          {editable && !onlyCritical && <div className="border-t border-[#f0f4ef] md:pl-6"><AddTask phase={phase.title} onAdd={(tasks) => onAddTasks(phase.id, tasks)} /></div>}
        </>}
      </div>)}
    </div>
    {editable && <AddPhase first={false} onAdd={onAddPhase} />}
  </section>;
}
