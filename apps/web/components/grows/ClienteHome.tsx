'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Bell, Building2, Plus, Search } from 'lucide-react';
import { ClienteLauncher } from '@/components/cliente/ClienteLauncher';
import { useClienteObras } from '@/lib/hooks/useClienteObras';
import { useCurrentUser } from '@/lib/hooks/useCurrentUser';
import { card, input, primary, secondary } from './planner/ui';

const HIDE = 'grows:primeros-pasos-ocultos';

/** Inicio del estudio: sus obras y, al empezar, los tres primeros pasos. */
export default function ClienteHome() {
  const router = useRouter();
  const user = useCurrentUser();
  const { obras, loading, error, refresh } = useClienteObras();
  const [query, setQuery] = useState('');
  const [hidden, setHidden] = useState(true);
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => { try { setHidden(localStorage.getItem(HIDE) === '1'); } catch { setHidden(false); } }, []);

  const sorted = useMemo(() => [...obras].sort((a, b) => (b.updatedAt ?? b.createdAt ?? '').localeCompare(a.updatedAt ?? a.createdAt ?? '')), [obras]);
  const needle = query.trim().toLowerCase();
  const list = needle ? sorted.filter((obra) => `${obra.name ?? ''} ${obra.address ?? ''}`.toLowerCase().includes(needle)) : sorted;
  const own = sorted.find((obra) => obra.name !== 'Obra de ejemplo');
  const example = sorted.find((obra) => obra.name === 'Obra de ejemplo');

  async function openExample() {
    if (example) { router.push(`/obras/${example.id}` as Route); return; }
    setCreating(true);
    setProblem('');
    try {
      const response = await fetch('/api/obras/desde-idea', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ org_id: user?.orgId, ejemplo: true }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.obra?.id) throw new Error(body.message);
      router.push(`/obras/${body.obra.id}` as Route);
    } catch { setProblem('No pudimos crear el ejemplo. Probá de nuevo.'); setCreating(false); }
  }

  const steps = [
    { title: 'Creá tu primera obra', text: 'Nombre, zona y, si tenés, tu presupuesto en Excel.', href: '/cliente/proyectos/nuevo', action: 'Crear obra', done: Boolean(own) },
    { title: 'Revisá el presupuesto y el plan', text: 'Corregí cantidades, precios y días.', href: own ? `/obras/${own.id}?vista=plan` : null, action: 'Abrir', done: false },
    { title: 'Sumá a tu equipo', text: 'Los contratistas con los que ya trabajás.', href: own ? '/cliente/agenda-socios' : null, action: 'Ver contactos', done: false },
  ];

  return <div className="min-h-screen bg-[#f3f6f2] pb-24 text-[#19362d]">
    <header className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-4 sm:px-6">
      <ClienteLauncher variant="inline" /><span className="flex-1 font-semibold">Grows</span>
      <Link href={'/cliente/notificaciones' as Route} aria-label="Avisos" className="rounded-full p-2.5 hover:bg-white"><Bell className="h-5 w-5" /></Link>
      <Link href={'/cliente/cuenta' as Route} aria-label="Mi cuenta" className="grid h-9 w-9 place-items-center rounded-full bg-[#dfe8de] text-sm font-semibold">{(user?.name || user?.email || 'G').trim().slice(0, 1).toUpperCase()}</Link>
    </header>
    <main className="mx-auto max-w-5xl space-y-6 px-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-3"><h1 className="flex-1 text-2xl font-semibold">Mis obras</h1><Link href={'/cliente/proyectos/nuevo' as Route} className={primary}><Plus className="h-4 w-4" />Nueva obra</Link></div>
      {!loading && !error && !hidden && <section aria-label="Primeros pasos" className={`${card} p-5`}>
        <div className="flex items-center"><h2 className="flex-1 font-semibold">Primeros pasos</h2><button type="button" onClick={() => { setHidden(true); try { localStorage.setItem(HIDE, '1'); } catch { /* sin espacio */ } }} className="text-sm text-[#5c7266] underline">Ocultar</button></div>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">{steps.map((step, index) => <li key={step.title} className="flex gap-3"><span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${step.done ? 'bg-[#2f7d5b] text-white' : 'bg-[#e5ece4]'}`}>{step.done ? '✓' : index + 1}</span>
          <div><h3 className="text-sm font-semibold">{step.title}{step.done && <span className="sr-only"> (listo)</span>}</h3><p className="mt-0.5 text-sm text-[#5c7266]">{step.text}</p>{step.href && !step.done && <Link href={step.href as Route} className="mt-1.5 inline-block text-sm font-medium text-[#2f7d5b] underline">{step.action}</Link>}</div></li>)}</ol>
      </section>}
      {obras.length > 6 && <label className="relative block"><Search aria-hidden className="absolute left-3 top-3 h-4 w-4 text-[#5c7266]" /><span className="sr-only">Buscar obra</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre o zona" className={`${input} !pl-9`} /></label>}
      {problem && <p role="alert" className="rounded-xl bg-[#fbeee8] px-4 py-3 text-sm text-[#7a3115]">{problem}</p>}
      {loading ? <p role="status" className="py-10 text-center text-sm text-[#5c7266]">Cargando tus obras…</p>
        : error ? <div role="alert" className={`${card} p-6 text-center`}><p className="text-sm">{error}</p><button type="button" onClick={() => void refresh()} className={`${secondary} mt-4`}>Reintentar</button></div>
        : obras.length === 0 ? <section className={`${card} px-5 py-12 text-center`}><h2 className="text-lg font-semibold">Todavía no tenés obras</h2><p className="mt-1 text-sm text-[#5c7266]">Creá la primera o mirá cómo queda una de ejemplo. La borrás cuando quieras.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2"><Link href={'/cliente/proyectos/nuevo' as Route} className={primary}>Crear obra</Link><button type="button" disabled={creating || !user?.orgId} onClick={() => void openExample()} className={secondary}>{creating ? 'Creando…' : 'Ver obra de ejemplo'}</button></div></section>
        : list.length === 0 ? <p className="py-8 text-center text-sm text-[#5c7266]">No hay obras con “{query}”.</p>
        : <><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((obra) => <li key={obra.id}><Link href={`/obras/${obra.id}` as Route} className={`${card} flex h-full items-center gap-3 p-4 transition hover:border-[#a9bda9]`}><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#eef3ec]"><Building2 aria-hidden className="h-5 w-5 text-[#2f7d5b]" /></span>
          <span className="min-w-0"><span className="block truncate font-medium">{obra.name || 'Sin nombre'}</span><span className="block truncate text-sm text-[#5c7266]">{obra.id === example?.id ? 'Datos inventados para probar' : obra.address || 'Sin zona'}</span></span></Link></li>)}</ul>
          {!example && <button type="button" disabled={creating || !user?.orgId} onClick={() => void openExample()} className="text-sm text-[#5c7266] underline">{creating ? 'Creando…' : 'Ver una obra de ejemplo'}</button>}</>}
    </main>
  </div>;
}
