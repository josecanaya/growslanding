'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useCallback, useEffect, useState } from 'react';
import { SectionHeader } from '@/components/cliente/SectionHeader';
import { card, money, primary, secondary } from '@/components/grows/planner/ui';
import type { BoardRow } from '@/lib/obras/tablero';

const muted = 'text-[#5c7266]';
const NoData = () => <span className={muted}>Sin datos</span>;
const workHref = (row: BoardRow, view?: string) => `/obras/${row.id}${view ? `?vista=${view}` : ''}` as Route;

function Progress({ row }: { row: BoardRow }) {
  if (!row.progress) return <NoData />;
  const percent = Math.round((row.progress.done / row.progress.total) * 100);
  return <span><strong className="tabular-nums">{percent}%</strong><span className={`block text-xs ${muted}`}>{row.progress.done} de {row.progress.total} certificados</span></span>;
}

function Budget({ row }: { row: BoardRow }) {
  return <span className="block space-y-0.5 tabular-nums">
    <span className="block"><span className={`text-xs ${muted}`}>Previsto </span>{row.planned ? money(row.planned.amount, row.planned.currency) : <NoData />}</span>
    <span className="block"><span className={`text-xs ${muted}`}>Adjudicado </span>{!row.awarded ? <NoData /> : !row.awarded.tasks ? 'Nada todavía'
      : row.awarded.totals.length ? row.awarded.totals.map((total) => money(total.amount, total.currency)).join(' + ') : <NoData />}</span>
    {Boolean(row.awarded?.tasks) && <span className={`block text-xs ${muted}`}>{row.awarded!.tasks} {row.awarded!.tasks === 1 ? 'trabajo adjudicado' : 'trabajos adjudicados'}</span>}
  </span>;
}

function Certify({ row }: { row: BoardRow }) {
  if (row.toCertify == null) return <NoData />;
  return row.toCertify ? <Link href={workHref(row, 'certificacion')} className="font-semibold underline underline-offset-2">{row.toCertify}</Link> : <span>Ninguno</span>;
}

const roundText = (row: BoardRow) => (row.rehearsalRound == null ? 'Sin datos' : row.rehearsalRound ? 'Ensayo' : 'No tiene');

function Pending({ row }: { row: BoardRow }) {
  const items = row.pending.filter((item) => item.view !== 'certificacion');
  if (!items.length) return null;
  return <ul className="flex flex-wrap gap-2">{items.map((item) => <li key={item.view}>
    <Link href={workHref(row, item.view)} className="inline-flex min-h-9 items-center rounded-full bg-[#f0f4ef] px-3 text-xs font-medium hover:bg-[#e5efe4]">{item.label}</Link></li>)}</ul>;
}

export default function TableroPage() {
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      const response = await fetch('/api/cliente/tablero', { cache: 'no-store' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error);
      setRows(body.obras);
    } catch (problem) {
      setError((problem instanceof Error && problem.message) || 'No pudimos cargar tus obras.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return <div className="mx-auto max-w-7xl space-y-6 text-[#19362d]">
    <SectionHeader eyebrow="Tus obras" title="Tablero" description="En qué etapa está cada obra y qué te falta resolver." />
    {error ? <div role="alert" className={`${card} flex flex-wrap items-center gap-3 p-5 text-sm`}><span className="flex-1">{error}</span><button type="button" onClick={() => void load()} className={secondary}>Reintentar</button></div>
      : !rows ? <div role="status" aria-label="Cargando obras" className={`${card} h-64 animate-pulse`} />
      : !rows.length ? <div className={`${card} px-6 py-10 text-center`}><h2 className="text-lg font-semibold">Todavía no tenés obras</h2><p className={`mt-1 text-sm ${muted}`}>Creá la primera y la vas a ver acá.</p><Link href={'/obras/nueva' as Route} className={`${primary} mt-5`}>Crear obra</Link></div>
      : <>
        <div className={`${card} hidden overflow-x-auto lg:block`}><table className="w-full text-left text-sm">
          <thead className={`text-xs ${muted}`}><tr>{['Obra', 'Etapa', 'Avance', 'Final', 'Presupuesto', 'Por certificar', 'Ronda', 'Feed'].map((title) => <th key={title} scope="col" className="px-4 py-3 font-medium">{title}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id} className="border-t border-[#eef2ed] align-top">
            <th scope="row" className="max-w-xs px-4 py-4 font-normal"><Link href={workHref(row)} className="font-semibold hover:underline">{row.name}</Link><div className="mt-2"><Pending row={row} /></div></th>
            <td className="px-4 py-4">{row.stage ? <Link href={workHref(row, row.stage.id)} className="hover:underline">{row.stage.label}</Link> : <NoData />}</td>
            <td className="px-4 py-4"><Progress row={row} /></td>
            <td className="whitespace-nowrap px-4 py-4">{row.endDate ?? (row.endDay ? `Día ${row.endDay}` : <NoData />)}</td>
            <td className="px-4 py-4"><Budget row={row} /></td>
            <td className="px-4 py-4"><Certify row={row} /></td>
            <td className="px-4 py-4">{roundText(row)}</td>
            <td className="px-4 py-4">{row.inFeed ? 'Publicada' : 'No'}</td>
          </tr>)}</tbody></table></div>
        <ul className="space-y-4 lg:hidden">{rows.map((row) => <li key={row.id} className={`${card} p-5`}>
          <h2 className="font-semibold"><Link href={workHref(row)} className="hover:underline">{row.name}</Link></h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 text-sm [&_dt]:text-xs [&_dt]:text-[#5c7266]">
            <div><dt>Etapa</dt><dd>{row.stage ? <Link href={workHref(row, row.stage.id)} className="underline underline-offset-2">{row.stage.label}</Link> : <NoData />}</dd></div>
            <div><dt>Avance</dt><dd><Progress row={row} /></dd></div>
            <div><dt>Final</dt><dd>{row.endDate ?? (row.endDay ? `Día ${row.endDay}` : <NoData />)}</dd></div>
            <div><dt>Por certificar</dt><dd><Certify row={row} /></dd></div>
            <div className="col-span-2"><dt>Presupuesto</dt><dd><Budget row={row} /></dd></div>
            <div><dt>Ronda</dt><dd>{roundText(row)}</dd></div>
            <div><dt>Feed</dt><dd>{row.inFeed ? 'Publicada' : 'No'}</dd></div>
          </dl>
          <div className="mt-4"><Pending row={row} /></div>
        </li>)}</ul>
      </>}
  </div>;
}
