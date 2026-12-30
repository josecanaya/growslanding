'use client';

import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { AlertTriangle, FileSpreadsheet, X } from 'lucide-react';
import { importRows } from '@/lib/obras/importPlan';
import { FIELDS, MAX_ROWS, detectHeader, detectMapping, parseNumber, readRows, type FieldId, type Mapping, type SheetRow } from '@/lib/obras/planilla';
import { planCurrency, type Plan } from '@/lib/obras/planner';
import { isSheet, readSheet } from '@/lib/obras/readSheet';
import { card, input, money, primary, secondary } from './ui';

type Sheet = { name: string; rows: unknown[][] };
const MAX_BYTES = 20 * 1024 * 1024;

/** Importa un cómputo: elegir archivo, revisar columnas, corregir filas y recién ahí sumarlo al plan. */
export default function ImportPanel({ plan, file, editable, onImport, onClose }: { plan: Plan; file: File | null; editable: boolean; onImport: (plan: Plan) => void; onClose: () => void }) {
  const existing = plan.nodes.filter((node) => node.type === 'tarea');
  const fixedCurrency = existing.some((node) => node.capitalAmount != null) ? planCurrency(plan.nodes) : null;
  const [name, setName] = useState('');
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheet, setSheet] = useState(0);
  const [header, setHeader] = useState(0);
  const [mapping, setMapping] = useState<Mapping>({});
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [currency, setCurrency] = useState(fixedCurrency ?? 'ARS');
  const [chain, setChain] = useState(true);
  const [onlyDoubts, setOnlyDoubts] = useState(false);
  const [state, setState] = useState<'elegir' | 'leyendo' | 'revisar'>('elegir');
  const [error, setError] = useState('');

  function choose(list: Sheet[], index: number, at = detectHeader(list[index].rows), map = detectMapping(list[index].rows[at] ?? [])) {
    setSheet(index);
    setHeader(at);
    setMapping(map);
    setRows(map.nombre === undefined ? [] : readRows(list[index].rows, at, map));
    setChain(map.previas === undefined);
    setOnlyDoubts(false);
  }
  async function read(next: File) {
    setError('');
    setName(next.name);
    if (!isSheet(next.name)) { setError('Ese archivo no es una planilla. Usá Excel (.xlsx, .xls) o CSV.'); return; }
    if (next.size > MAX_BYTES) { setError('El archivo pesa más de 20 MB.'); return; }
    setState('leyendo');
    try {
      const { sheets: list } = await readSheet(next);
      if (!list.length) throw new Error('vacía');
      setSheets(list);
      // Arranca por la hoja donde más columnas se reconocen.
      const points = list.map((item) => Object.keys(detectMapping(item.rows[detectHeader(item.rows)] ?? [])).length);
      choose(list, points.indexOf(Math.max(...points)));
      setState('revisar');
    } catch {
      setState('elegir');
      setError('No pudimos leer la planilla. Fijate que no esté vacía ni tenga contraseña, y probá de nuevo.');
    }
  }
  useEffect(() => { if (file) void read(file); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  const edit = (line: number, changes: Partial<SheetRow>) => setRows((items) => items.map((row) => {
    if (row.line !== line) return row;
    const next = { ...row, ...changes, problems: changes.nombre ? row.problems.filter((item) => !item.startsWith('Falta el nombre')) : row.problems };
    if (('cantidad' in changes || 'precio' in changes) && next.cantidad != null && next.precio != null) next.importe = Math.round(next.cantidad * next.precio * 100) / 100;
    return next;
  }));
  const valid = rows.filter((row) => row.nombre);
  const doubts = rows.filter((row) => row.problems.length);
  const total = valid.reduce((sum, row) => sum + (row.importe ?? 0), 0);
  const noCost = valid.filter((row) => row.importe == null).length;
  const noDays = valid.filter((row) => row.dias == null).length;
  const stages = useMemo(() => new Set(valid.map((row) => row.fase)).size, [valid]);
  const columns = sheets[sheet]?.rows[header] ?? [];
  const width = Math.max(columns.length, ...(sheets[sheet]?.rows.slice(0, 30).map((row) => row.length) ?? [0]));
  const cell = 'w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-sm outline-none hover:border-[#d5ded4] focus:border-[#19362d] focus:bg-white';
  const numberCell = (row: SheetRow, key: 'cantidad' | 'precio' | 'importe' | 'dias', label: string) => <input key={`${key}-${row[key]}`} defaultValue={row[key]?.toLocaleString('es-AR', { maximumFractionDigits: 4 }) ?? ''} inputMode="decimal" aria-label={`${label}, fila ${row.line}`}
    onBlur={(event) => { const value = parseNumber(event.target.value); if (event.target.value.trim() && value == null) { event.target.value = row[key]?.toLocaleString('es-AR') ?? ''; return; } if (value !== row[key]) edit(row.line, { [key]: value }); }} className={`${cell} text-right tabular-nums`} />;

  return <section aria-label="Importar planilla" className={`${card} p-4 sm:p-6`}>
    <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h2 className="text-lg font-semibold">Importar Excel o CSV</h2>
      <p className="mt-1 truncate text-sm text-[#5c7266]">{name || 'Nada se guarda hasta que lo confirmes.'}</p></div>
      <button type="button" onClick={onClose} aria-label="Cerrar importación" className="rounded-full p-2 text-[#5c7266] hover:bg-[#f0f4ef]"><X className="h-5 w-5" /></button></div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#fbeee8] px-4 py-3 text-sm text-[#7a3115]">{error}</p>}
    {state === 'leyendo' && <p role="status" className="mt-6 text-sm text-[#5c7266]">Leyendo la planilla…</p>}
    {state === 'elegir' && <><label onDragOver={(event) => event.preventDefault()} onDrop={(event: DragEvent) => { event.preventDefault(); const next = event.dataTransfer.files[0]; if (next) void read(next); }}
      className="mt-5 grid cursor-pointer place-items-center gap-2 rounded-2xl border-2 border-dashed border-[#c5d1c4] px-4 py-10 text-center hover:bg-[#f8faf7] focus-within:border-[#19362d]">
      <FileSpreadsheet className="h-8 w-8 text-[#2f7d5b]" /><span className="font-medium">Arrastrá la planilla o tocá para elegirla</span><span className="text-sm text-[#5c7266]">.xlsx, .xls o .csv, hasta 20 MB</span>
      <input type="file" accept=".xlsx,.xls,.csv" aria-label="Elegir planilla" className="sr-only" onChange={(event) => { const next = event.target.files?.[0]; if (next) void read(next); event.target.value = ''; }} /></label>
      <p className="mt-3 text-sm text-[#5c7266]">¿No tenés una? <a href="/planilla-modelo-grows.xlsx" download className="font-medium text-[#2f7d5b] underline">Bajá la planilla modelo</a>.</p></>}
    {state === 'revisar' && <div className="mt-5 space-y-5">
      <details open={mapping.nombre === undefined || undefined} className="rounded-xl border border-[#e1e8e0] p-4"><summary className="cursor-pointer text-sm font-medium">Columnas reconocidas: {Object.keys(mapping).length} de {FIELDS.length}. Revisalas si algo no coincide.</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {sheets.length > 1 && <label className="text-xs font-medium text-[#5c7266]">Hoja<select value={sheet} onChange={(event) => choose(sheets, Number(event.target.value))} className={`${input} mt-1`}>{sheets.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}</select></label>}
          <label className="text-xs font-medium text-[#5c7266]">Fila con los títulos<select value={header} onChange={(event) => choose(sheets, sheet, Number(event.target.value))} className={`${input} mt-1`}>{sheets[sheet].rows.slice(0, 25).map((_, index) => <option key={index} value={index}>{index + 1}</option>)}</select></label>
          {FIELDS.map((field) => <label key={field.id} className="text-xs font-medium text-[#5c7266]">{field.label}{field.id === 'nombre' && ' (obligatoria)'}
            <select value={mapping[field.id] ?? ''} className={`${input} mt-1`} onChange={(event) => {
              const next: Mapping = { ...mapping };
              const column = Number(event.target.value);
              if (event.target.value === '') delete next[field.id];
              else { for (const key of Object.keys(next) as FieldId[]) if (next[key] === column) delete next[key]; next[field.id] = column; }
              choose(sheets, sheet, header, next);
            }}><option value="">No está</option>{Array.from({ length: width }, (_, index) => <option key={index} value={index}>{String(columns[index] ?? '').trim() || `Columna ${index + 1}`}</option>)}</select></label>)}
        </div><p className="mt-3 text-xs text-[#5c7266]">Si cambiás una columna se vuelve a leer la planilla y se pierden las correcciones de abajo.</p></details>
      {mapping.nombre === undefined ? <p role="alert" className="text-sm text-[#973f1b]">Elegí qué columna tiene el nombre de las tareas.</p> : <>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3"><p><span className="block text-2xl font-semibold">{money(total, currency)}</span><span className="text-sm text-[#5c7266]">{valid.length} tareas en {stages} {stages === 1 ? 'etapa' : 'etapas'}</span></p>
          <label className="text-xs font-medium text-[#5c7266]">Moneda<select value={currency} disabled={fixedCurrency != null} onChange={(event) => setCurrency(event.target.value)} className={`${input} mt-1`}><option value="ARS">Pesos</option><option value="USD">Dólares</option>{!['ARS', 'USD'].includes(currency) && <option>{currency}</option>}</select></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={chain} onChange={(event) => setChain(event.target.checked)} className="h-4 w-4 accent-[#19362d]" />Poner las tareas de cada etapa una después de otra</label></div>
        {(doubts.length > 0 || noCost > 0 || noDays > 0) && <div className="flex gap-2 rounded-xl bg-[#fdf6e0] px-4 py-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6a10]" /><p className="flex-1">{[doubts.length && `${doubts.length} con algo para revisar`, noCost && `${noCost} sin costo`, noDays && `${noDays} sin días: cuentan como 1 día hasta que los completes`].filter(Boolean).join(' · ')}.
          {doubts.length > 0 && <button type="button" onClick={() => setOnlyDoubts(!onlyDoubts)} className="ml-2 font-medium underline">{onlyDoubts ? 'Ver todas' : 'Ver solo esas'}</button>}</p></div>}
        <div className="max-h-[28rem] overflow-auto rounded-xl border border-[#e1e8e0]"><table className="w-full min-w-[54rem] text-left text-sm"><thead className="sticky top-0 bg-[#f0f4ef] text-xs text-[#5c7266]"><tr>{['Etapa', 'Tarea', 'Cantidad', 'Unidad', 'Precio', 'Importe', 'Días', ''].map((title) => <th key={title} scope="col" className={`px-2 py-2.5 font-medium ${['Cantidad', 'Precio', 'Importe', 'Días'].includes(title) ? 'text-right' : ''}`}>{title || <span className="sr-only">Quitar</span>}</th>)}</tr></thead>
          <tbody>{(onlyDoubts ? doubts : rows).slice(0, 300).map((row) => <tr key={row.line} className={`border-t border-[#eef2ed] align-top ${row.problems.length ? 'bg-[#fffaf0]' : ''}`}>
            <td className="w-40"><input value={row.fase} aria-label={`Etapa, fila ${row.line}`} onChange={(event) => edit(row.line, { fase: event.target.value })} onBlur={() => { if (!row.fase.trim()) edit(row.line, { fase: 'Obra' }); }} className={cell} /></td>
            <td><input value={row.nombre} aria-label={`Tarea, fila ${row.line}`} maxLength={160} onChange={(event) => edit(row.line, { nombre: event.target.value })} className={cell} />{row.problems.length > 0 && <p className="px-2 pb-2 text-xs text-[#8a4a10]">Fila {row.line}. {row.problems.join('. ')}.</p>}</td>
            <td className="w-24">{numberCell(row, 'cantidad', 'Cantidad')}</td><td className="w-20"><input value={row.unidad} aria-label={`Unidad, fila ${row.line}`} maxLength={20} onChange={(event) => edit(row.line, { unidad: event.target.value })} className={cell} /></td>
            <td className="w-28">{numberCell(row, 'precio', 'Precio')}</td><td className="w-32">{numberCell(row, 'importe', 'Importe')}</td><td className="w-16">{numberCell(row, 'dias', 'Días')}</td>
            <td className="w-10"><button type="button" aria-label={`Quitar fila ${row.line}`} onClick={() => setRows((items) => items.filter((item) => item.line !== row.line))} className="p-2 text-[#5c7266] hover:text-[#973f1b]"><X className="h-4 w-4" /></button></td></tr>)}</tbody></table></div>
        {rows.length > 300 && <p className="text-xs text-[#5c7266]">Se muestran las primeras 300 filas. Se importan todas.</p>}
        {rows.length > MAX_ROWS && <p role="alert" className="text-sm text-[#973f1b]">La planilla tiene {rows.length} tareas y el máximo es {MAX_ROWS}. Dividila en partes.</p>}
        {existing.length > 0 && <p className="text-sm text-[#5c7266]">Se suman a las {existing.length} tareas que ya tiene la obra.</p>}
        {!editable && <p role="status" className="text-sm text-[#973f1b]">El plan no se puede modificar ahora.</p>}
        <div className="flex flex-wrap gap-2"><button type="button" disabled={!editable || !valid.length || rows.length > MAX_ROWS} onClick={() => onImport(importRows(plan, valid, { currency, chain }).plan)} className={primary}>Sumar {valid.length} {valid.length === 1 ? 'tarea' : 'tareas'} al plan</button>
          <button type="button" onClick={() => { setState('elegir'); setName(''); }} className={secondary}>Elegir otro archivo</button></div></>}
    </div>}
  </section>;
}
