'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import type { CanvasNode } from '@/lib/types/canvasMultinivel';
import { phaseIdOf, possiblePredecessors, predecessorsOf, type Plan, type PlanRow, type TaskChanges } from '@/lib/obras/planner';
import { parseNumber } from '@/lib/obras/planilla';
import { days, input, toNumber } from './ui';

const UNITS = ['m²', 'm³', 'ml', 'm', 'u', 'gl', 'kg', 'tn', 'hs', 'día', 'mes'];

/** Campo numérico: guarda al salir y, si no se entiende, lo dice al lado en vez de borrarlo. */
function NumberField({ label, value, placeholder, onSave }: { label: string; value: number | null | undefined; placeholder?: string; onSave: (value: number | null) => void }) {
  const format = (number: number | null | undefined) => (number == null ? '' : number.toLocaleString('es-AR', { maximumFractionDigits: 4 }));
  const [text, setText] = useState(format(value));
  const [problem, setProblem] = useState('');
  const id = useId();
  useEffect(() => { setText(format(value)); setProblem(''); }, [value]);
  return <div className="min-w-0"><label htmlFor={id} className="mb-1.5 block text-xs font-medium text-[#5c7266]">{label}</label>
    <input id={id} value={text} inputMode="decimal" placeholder={placeholder} aria-invalid={Boolean(problem)} aria-describedby={problem ? `${id}-error` : undefined}
      onChange={(event) => { setText(event.target.value); setProblem(''); }}
      onBlur={() => {
        const next = parseNumber(text);
        if (next == null && text.trim()) { setProblem('Escribí un número, por ejemplo 1.250,50'); return; }
        if (next !== (value ?? null)) onSave(next); else setText(format(value));
      }} className={input} />
    {problem && <p id={`${id}-error`} className="mt-1 text-xs text-[#973f1b]">{problem}</p>}</div>;
}

type Props = {
  plan: Plan; node: CanvasNode; row?: PlanRow; currency: string; editable: boolean; published: boolean;
  onChange: (changes: TaskChanges) => void; onMove: (phaseId: string) => void; onRemove: () => void; onClose: () => void;
  onAddPrevious: (id: string) => void; onRemovePrevious: (id: string) => void; onSelect: (id: string) => void;
};

/** Edita una tarea o una fase al costado del plan. Cada campo guarda al salir. */
export default function NodePanel({ plan, node, row, currency, editable, published, onChange, onMove, onRemove, onClose, onAddPrevious, onRemovePrevious, onSelect }: Props) {
  const isTask = node.type === 'tarea';
  const [title, setTitle] = useState(node.title);
  const [notes, setNotes] = useState(node.descripcion ?? '');
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { setTitle(node.title); }, [node.title]);
  useEffect(() => { setNotes(node.descripcion ?? ''); }, [node.descripcion]);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  const phases = plan.nodes.filter((item) => item.parentId == null && item.type !== 'tarea' && item.type !== 'estado');
  const previous = isTask ? predecessorsOf(plan, node.id) : [];
  const options = isTask ? possiblePredecessors(plan, node.id) : [];
  const duration = node.duracionDias ?? 0;
  const label = 'mb-1.5 block text-xs font-medium text-[#5c7266]';

  return <aside ref={panel} tabIndex={-1} aria-label={isTask ? 'Editar tarea' : 'Editar fase'}
    className="fixed inset-x-0 bottom-0 z-40 max-h-[80vh] overflow-y-auto rounded-t-3xl border border-[#e1e8e0] bg-white p-5 shadow-[0_-12px_40px_rgba(25,54,45,.16)] outline-none lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:rounded-2xl lg:shadow-none">
    <div className="mb-4 flex items-center justify-between">
      <span className="text-xs font-medium text-[#5c7266]">{!isTask ? 'Fase' : row ? `Día ${row.start + 1} a ${row.end}${row.critical ? ' · ruta crítica' : ''}` : 'Tarea'}</span>
      <button type="button" onClick={onClose} aria-label="Cerrar" className="-m-2 rounded-full p-2 text-[#5c7266] hover:bg-[#f0f4ef]"><X className="h-5 w-5" /></button>
    </div>
    <fieldset disabled={!editable} className="min-w-0 space-y-5">
      <textarea aria-label="Nombre" rows={2} value={title} maxLength={160} onChange={(event) => setTitle(event.target.value.replace(/\n/g, ' '))}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
        onBlur={() => { const next = title.trim(); if (!next) setTitle(node.title); else if (next !== node.title) onChange({ title: next }); }}
        className={`${input} resize-none text-base font-semibold`} />
      {isTask && <>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0"><span className={label}>Días</span><div className="flex items-center rounded-xl border border-[#d5ded4]">
            <button type="button" aria-label="Un día menos" disabled={duration <= 1} onClick={() => onChange({ duracionDias: duration - 1 })} className="p-3 disabled:opacity-30"><Minus className="h-4 w-4" /></button>
            <input aria-label="Días" inputMode="numeric" value={duration || ''} onChange={(event) => { const value = toNumber(event.target.value); if (value && value <= 2000) onChange({ duracionDias: Math.round(value) }); }}
              className="w-full min-w-0 bg-transparent text-center text-sm font-semibold outline-none" />
            <button type="button" aria-label="Un día más" onClick={() => onChange({ duracionDias: duration + 1 })} className="p-3"><Plus className="h-4 w-4" /></button>
          </div></div>
          <NumberField label={`Costo (${node.capitalCurrency ?? currency})`} value={node.capitalAmount} placeholder="Sin costo" onSave={(value) => onChange({ capitalAmount: value })} />
        </div>
        <div><div className="grid grid-cols-3 gap-2">
          <NumberField label="Cantidad" value={node.cantidad} placeholder="—" onSave={(value) => onChange({ cantidad: value })} />
          <label className="min-w-0"><span className={label}>Unidad</span><select value={node.unidad ?? ''} onChange={(event) => onChange({ unidad: event.target.value || null })} className={input}>
            <option value="">—</option>{[...new Set([...(node.unidad ? [node.unidad] : []), ...UNITS])].map((unit) => <option key={unit}>{unit}</option>)}</select></label>
          <NumberField label="Precio" value={node.precioUnitario} placeholder="—" onSave={(value) => onChange({ precioUnitario: value })} />
        </div><p className="mt-1.5 text-xs text-[#5c7266]">Con cantidad y precio, el costo se calcula solo.</p></div>
        {(node.avancePct != null || node.pagado != null) && <p className="rounded-xl bg-[#f0f4ef] px-3 py-2 text-sm">{node.avancePct != null && `Avance ${Math.round(node.avancePct)}%`}{node.avancePct != null && node.pagado != null && ' · '}{node.pagado != null && `Ya pagado ${node.pagado.toLocaleString('es-AR')}`}</p>}
        <label className="block"><span className={label}>Fase</span>
          <select value={phaseIdOf(plan.nodes, node.id) ?? ''} onChange={(event) => onMove(event.target.value)} className={input}>
            {phaseIdOf(plan.nodes, node.id) == null && <option value="">Sin fase</option>}
            {phases.map((phase) => <option key={phase.id} value={phase.id}>{phase.title}</option>)}</select></label>
        <div><span className={label}>Empieza después de</span>
          <ul className="space-y-1.5">{previous.map((item) => <li key={item.id} className="flex items-center gap-1 rounded-xl bg-[#f0f4ef] pl-3 text-sm">
            <button type="button" onClick={() => onSelect(item.id)} className="min-w-0 flex-1 truncate py-2 text-left hover:underline">{item.title}</button>
            <button type="button" aria-label={`Quitar ${item.title}`} onClick={() => onRemovePrevious(item.id)} className="p-2 text-[#5c7266] hover:text-[#973f1b]"><X className="h-4 w-4" /></button></li>)}</ul>
          {options.length > 0 && <select aria-label="Agregar tarea previa" value="" onChange={(event) => onAddPrevious(event.target.value)} className={`${input} mt-1.5 text-[#5c7266]`}>
            <option value="">{previous.length ? 'Agregar otra…' : 'Nada: puede empezar ya'}</option>
            {options.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>}
        </div>
        <label className="block"><span className={label}>Notas</span><textarea rows={3} value={notes} maxLength={4000} onChange={(event) => setNotes(event.target.value)}
          onBlur={() => { if (notes !== (node.descripcion ?? '')) onChange({ descripcion: notes }); }} className={`${input} resize-y`} /></label>
      </>}
      {published ? <p className="text-xs text-[#5c7266]">{isTask ? 'Ya está publicada para cotizar, no se puede borrar.' : 'Tiene tareas publicadas para cotizar, no se puede borrar.'}</p>
        : editable && <button type="button" onClick={onRemove} className="flex items-center gap-2 py-1 text-sm text-[#973f1b] hover:underline"><Trash2 className="h-4 w-4" />{isTask ? 'Borrar tarea' : 'Borrar fase y sus tareas'}</button>}
    </fieldset>
    {isTask && row && !row.critical && <p className="mt-4 text-xs text-[#5c7266]">Tiene margen: un atraso chico no mueve el final de la obra. Dura {days(row.end - row.start)}.</p>}
  </aside>;
}
