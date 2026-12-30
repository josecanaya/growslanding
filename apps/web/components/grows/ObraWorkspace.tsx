'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, MoreHorizontal, Undo2 } from 'lucide-react';
import { logout } from '@/lib/auth';
import { getBrowserSupabaseClient } from '@/lib/supabase/browser-client';
import { takeForObra } from '@/lib/obras/readSheet';
import { STAGES, addPhase, addPredecessor, addTask, moveTask, phaseIdOf, predecessorsOf, removeNode, removePredecessor, stageStatus, updateNode, viewPlan, type StageId } from '@/lib/obras/planner';
import PublicationEditor from './PublicationEditor';
import DocumentsPanel from './planner/DocumentsPanel';
import ImportPanel from './planner/ImportPanel';
import NodePanel from './planner/NodePanel';
import PlanSummary from './planner/PlanSummary';
import PlanBoard from './planner/PlanBoard';
import StageBar from './planner/StageBar';
import { Empty, PackagesView, QuotesView, RoundView, WorkView, type Round, type Work } from './planner/StageViews';
import { usePlan, type PlanError } from './planner/usePlan';
import { card, days, money, primary, secondary } from './planner/ui';

type View = StageId | 'publicacion' | 'archivos';
const EXTRA_VIEWS = ['publicacion', 'archivos'];
type Studio = { profile: unknown; rounds: Round[] };
const NO_WORK: Work = { tasks: [], quotes: [], comparisons: [] };

function AccessProblem({ obraId, error, retry }: { obraId: string; error: PlanError; retry: () => void }) {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const login = '/auth/login?redirect=' + encodeURIComponent('/obras/' + obraId);
  useEffect(() => {
    if (error.status === 403) void getBrowserSupabaseClient().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null)).catch(() => {});
  }, [error.status]);
  const title = error.status === 401 ? 'Ingresá para ver la obra' : error.status === 403 ? 'Esta obra es de otra cuenta' : 'No pudimos abrir la obra';
  return <section role="alert" className={`${card} mx-auto max-w-lg px-6 py-10 text-center`}>
    <h1 className="text-xl font-semibold">{title}</h1>
    <p className="mt-2 text-sm text-[#5c7266]">{error.status === 403 ? (email ? `Entraste como ${email}, que no tiene permiso para editarla.` : 'Tu cuenta no tiene permiso para editarla.') : error.status === 401 ? '' : error.message}</p>
    <div className="mt-5 flex justify-center gap-2">{error.status === 401 ? <Link href={login as Route} className={primary}>Ingresar</Link>
      : error.status === 403 ? <button type="button" onClick={() => void logout({ router, redirectTo: login })} className={primary}>Cambiar de cuenta</button>
      : <button type="button" onClick={retry} className={primary}>Reintentar</button>}</div>
  </section>;
}

export default function ObraWorkspace({ obraId }: { obraId: string }) {
  const router = useRouter();
  const store = usePlan(obraId);
  const { plan, change, flush } = store;
  const [work, setWork] = useState<Work>(NO_WORK);
  const [studio, setStudio] = useState<Studio | null>(null);
  const [extraError, setExtraError] = useState(false);
  const [chosen, setChosen] = useState<View | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [importing, setImporting] = useState<{ file: File | null } | null>(null);
  const [deleting, setDeleting] = useState('');
  const menu = useRef<HTMLDetailsElement>(null);

  const loadExtra = useCallback(async () => {
    const read = async (path: string) => {
      const response = await fetch(`/api/obras/${obraId}/${path}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(path);
      return response.json();
    };
    const [space, private_] = await Promise.allSettled([read('espacio'), read('estudio')]);
    if (space.status === 'fulfilled') setWork(space.value);
    if (private_.status === 'fulfilled') setStudio(private_.value);
    setExtraError(space.status === 'rejected' || private_.status === 'rejected');
  }, [obraId]);
  useEffect(() => { void loadExtra(); }, [loadExtra]);
  useEffect(() => {
    const read = () => {
      const wanted = new URLSearchParams(window.location.search).get('vista');
      setChosen(EXTRA_VIEWS.includes(wanted ?? '') || STAGES.some((stage) => stage.id === wanted) ? wanted as View : null);
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);

  // El archivo elegido al crear la obra se abre solo, listo para revisar.
  useEffect(() => { const file = takeForObra(obraId); if (file) setImporting({ file }); }, [obraId]);

  const view = useMemo(() => viewPlan(plan), [plan]);
  const published = useMemo(() => new Set(work.tasks.flatMap((task) => (task.canvas_node_id ? ['cn-' + task.canvas_node_id.toLowerCase()] : []))), [work.tasks]);
  const status = useMemo(() => {
    const approved = new Set(work.quotes.filter((quote) => ['aprobado', 'aceptado'].includes((quote.estado ?? '').toLowerCase())).map((quote) => quote.tarea_id));
    return stageStatus(view, {
      rounds: studio?.rounds.length ?? 0, published: plan.nodes.filter((node) => published.has(node.id)).length, approved: approved.size,
      started: work.tasks.filter((task) => task.estado !== 'pendiente').length, validated: work.tasks.filter((task) => task.estado === 'validada').length,
    });
  }, [view, work, studio, plan.nodes, published]);

  const active: View = chosen ?? (view.phases.length ? 'plan' : 'fases');
  const frozen = Boolean(studio?.rounds.length);
  // Sin saber si hay una ronda abierta no dejamos editar: el servidor rechazaría los cambios.
  const editable = studio != null && !frozen && store.saveState !== 'conflicto';
  const selected = plan.nodes.find((node) => node.id === selectedId) ?? null;
  const selectedRow = view.phases.flatMap((phase) => phase.rows).find((row) => row.task.id === selectedId);
  const related = useMemo(() => new Set(selectedId ? predecessorsOf(plan, selectedId).map((node) => node.id) : []), [plan, selectedId]);
  const closePanel = useCallback(() => setSelectedId(null), []);

  // La publicación comparte la revisión con el plan: al volver hay que leer la nueva.
  const { reload } = store;
  const previousView = useRef<View | null>(null);
  useEffect(() => {
    if (previousView.current === 'publicacion' && active !== 'publicacion') void reload();
    previousView.current = active;
  }, [active, reload]);

  async function open(next: View) {
    if (next === 'publicacion' && !await flush()) return;
    setSelectedId(null);
    setChosen(next);
    menu.current?.removeAttribute('open');
    window.history.pushState(null, '', `?vista=${next}`);
  }
  async function go(href: string) {
    if (await flush()) router.push(href as Route);
  }
  async function publish() {
    if (!await flush()) return 'Primero hay que guardar los cambios del plan.';
    try {
      const response = await fetch(`/api/obras/${obraId}/canvas/publicar-tareas`, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const body = await response.json().catch(() => ({}));
      await loadExtra();
      if (!response.ok || !body.ok) return body.error ?? 'No se pudieron publicar las tareas.';
      return body.createdTasks ? `Listo: ${body.createdTasks} ${body.createdTasks === 1 ? 'tarea publicada' : 'tareas publicadas'}.` : body.warnings?.[0] ?? 'No había tareas nuevas para publicar.';
    } catch { return 'No pudimos confirmar la publicación. Recargá antes de reintentar.'; }
  }

  async function removeExample() {
    setDeleting('Borrando…');
    try {
      const response = await fetch(`/api/obras/${obraId}`, { method: 'DELETE' });
      if (!response.ok) throw new Error();
      router.push('/cliente/dashboard' as Route);
    } catch { setDeleting('No se pudo borrar. Probá de nuevo.'); }
  }

  const editor = `/cliente/tareas/${obraId}/editor`;
  const studioPath = `/obras/${obraId}/estudio`;
  const saveText = { guardado: 'Guardado', pendiente: 'Guardando…', guardando: 'Guardando…', error: 'Sin guardar', conflicto: 'Sin guardar' }[store.saveState];
  const links: [string, string][] = [['Ver como lienzo', editor], ['Ficha, ronda y adicionales', studioPath], ['Ver perfil público', `/inversores?obra=${obraId}`],
    ['Conectar Claude o ChatGPT', '/conexiones'], ['Carga automática', '/proyectista/automatizacion'], ['Espacio de contratista', `/acceder?sector=trabajo&obra=${obraId}`]];

  return <div className="min-h-screen bg-[#f3f6f2] pb-28 text-[#19362d]">
    <div className="mx-auto max-w-[88rem] space-y-5 px-4 py-4 sm:px-6">
      <header className="flex items-center gap-2">
        <button type="button" onClick={() => void go('/cliente/dashboard')} aria-label="Mis proyectos" className="-ml-2 rounded-full p-2.5 hover:bg-white"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">{!store.error && <><h1 className="truncate text-lg font-semibold sm:text-xl">{store.name || 'Cargando obra…'}</h1>
          {view.tasks > 0 && <p className="truncate text-sm text-[#5c7266]">{days(view.days)} · {money(view.cost, view.currency)}</p>}</>}</div>
        {!store.loading && !store.error && <>
          <span role="status" className={`text-xs ${store.saveMessage ? 'font-medium text-[#973f1b]' : 'text-[#5c7266]'}`}>{saveText}</span>
          <button type="button" onClick={store.undo} disabled={!store.canUndo || !editable} aria-label="Deshacer" title="Deshacer" className="rounded-full p-2.5 hover:bg-white disabled:opacity-30"><Undo2 className="h-5 w-5" /></button>
          <details ref={menu} className="relative"><summary aria-label="Más opciones" className="cursor-pointer list-none rounded-full p-2.5 hover:bg-white [&::-webkit-details-marker]:hidden"><MoreHorizontal className="h-5 w-5" /></summary>
            <div className="absolute right-0 z-50 mt-1 w-64 rounded-2xl border border-[#e1e8e0] bg-white p-2 shadow-xl">
              <button type="button" disabled={!editable} onClick={() => { setImporting({ file: null }); menu.current?.removeAttribute('open'); }} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#f0f4ef] disabled:opacity-40">Importar Excel o CSV</button>
              <button type="button" onClick={() => void open('archivos')} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#f0f4ef]">Planos y archivos</button>
              <button type="button" onClick={() => void open('publicacion')} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#f0f4ef]">Editar publicación</button>
              {links.map(([label, href]) => <button key={href} type="button" onClick={() => void go(href)} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#f0f4ef]">{label}</button>)}
            </div></details>
        </>}
      </header>

      {store.error ? <AccessProblem obraId={obraId} error={store.error} retry={() => { void store.reload(); void loadExtra(); }} /> : store.loading ? <div role="status" aria-label="Cargando" className="space-y-4"><div className="h-20 animate-pulse rounded-2xl bg-white" /><div className="h-96 animate-pulse rounded-2xl bg-white" /></div> : <>
        <StageBar status={status} active={active === 'publicacion' || active === 'archivos' ? null : active} onSelect={(id) => void open(id)} />
        {store.saveMessage && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-[#fbeee8] px-4 py-3 text-sm text-[#7a3115]"><span className="flex-1">{store.saveMessage}</span>
          <button type="button" className={secondary} onClick={() => { if (store.saveState === 'conflicto') void store.reload(); else void flush(); }}>{store.saveState === 'conflicto' ? 'Recargar y descartar mis cambios' : 'Reintentar'}</button></div>}
        {extraError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-[#fbeee8] px-4 py-3 text-sm text-[#7a3115]"><span className="flex-1">No pudimos cargar una parte de la obra.</span><button type="button" onClick={() => void loadExtra()} className={secondary}>Reintentar</button></div>}
        {frozen && (active === 'plan' || active === 'fases') && <p className="rounded-xl bg-[#e5efe4] px-4 py-3 text-sm">El plan quedó fijo al abrir la ronda.</p>}

        {store.example && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e4c56a] bg-[#fdf6e0] px-4 py-3 text-sm"><span className="flex-1"><strong>Obra de ejemplo.</strong> Los datos son inventados, para que pruebes. {deleting}</span>
          <button type="button" onClick={() => void removeExample()} disabled={deleting === 'Borrando…'} className={secondary}>Borrar ejemplo</button></div>}
        {importing && <ImportPanel key={importing.file?.name ?? 'elegir'} plan={plan} file={importing.file} editable={editable} onClose={() => setImporting(null)}
          onImport={(next) => { change(() => next); setImporting(null); void open('plan'); }} />}
        {(active === 'plan' || active === 'fases') && !importing && view.tasks > 0 && <PlanSummary view={view} plan={plan} editable={editable} onStart={(fechaInicio) => change((current) => ({ ...current, fechaInicio }))} />}
        {(active === 'plan' || active === 'fases') && !importing && editable && view.tasks === 0 && <section className={`${card} flex flex-wrap items-center gap-3 p-5`}><div className="min-w-[14rem] flex-1"><h2 className="font-semibold">¿Ya tenés el presupuesto en una planilla?</h2><p className="mt-1 text-sm text-[#5c7266]">Subila y armamos las etapas, las tareas y los costos. Lo revisás antes de guardar.</p></div>
          <button type="button" onClick={() => setImporting({ file: null })} className={primary}>Importar Excel o CSV</button></section>}
        {active === 'archivos' && <DocumentsPanel obraId={obraId} />}
        {(active === 'plan' || active === 'fases') && <div className={selected ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]' : ''}>
          <PlanBoard view={view} detail={active === 'plan'} editable={editable} selectedId={selectedId} related={related}
            onSelect={(id) => setSelectedId(id === selectedId ? null : id)} onOpenPhase={() => void open('plan')}
            onAddPhase={(title) => change((current) => addPhase(current, title))}
            onAddTasks={(phase, tasks) => change((current) => tasks.reduce((next, task) => addTask(next, phase, task), current))}
            onDuration={(id, value) => change((current) => updateNode(current, id, { duracionDias: value }))} />
          {selected && <NodePanel key={selected.id} plan={plan} node={selected} row={selectedRow} currency={view.currency} editable={editable}
            published={plan.nodes.some((node) => published.has(node.id) && (node.id === selected.id || phaseIdOf(plan.nodes, node.id) === selected.id))}
            onChange={(changes) => change((current) => updateNode(current, selected.id, changes))}
            onMove={(phase) => change((current) => moveTask(current, selected.id, phase))}
            onRemove={() => { change((current) => removeNode(current, selected.id)); setSelectedId(null); }} onClose={closePanel} onSelect={setSelectedId}
            onAddPrevious={(id) => change((current) => addPredecessor(current, selected.id, id))} onRemovePrevious={(id) => change((current) => removePredecessor(current, selected.id, id))} />}
        </div>}
        {active === 'ronda-inicial' && <Empty title="Ronda inicial: próximamente" text="Hoy la app permite una sola ronda por obra, con el plan ya terminado. Podés empezar por las fases."><button type="button" onClick={() => void open('fases')} className={primary}>Ir a las fases</button></Empty>}
        {active === 'ronda' && <RoundView view={view} round={studio?.rounds[0]} profileReady={Boolean(studio?.profile)} go={(href) => void go(href)} studio={studioPath} />}
        {active === 'pliegos' && <PackagesView plan={plan} view={view} publishedIds={published} canPublish={studio != null} onPublish={publish} go={(href) => void go(href)} obraId={obraId} />}
        {active === 'aprobacion' && <QuotesView work={work} go={(href) => void go(href)} approve={`/cliente/presupuesto?obra=${obraId}`} />}
        {active === 'ejecucion' && <WorkView tasks={work.tasks} title="La obra todavía no arrancó" text="Los trabajos aparecen acá cuando los publicás desde Pliegos." go={(href) => void go(href)} detail={`/cliente/tareas/${obraId}`} />}
        {active === 'certificacion' && <WorkView tasks={work.tasks.filter((task) => ['para_validar', 'validada'].includes(task.estado))} title="Nada para certificar todavía" text="Vas a ver acá los trabajos terminados que esperan tu revisión." go={(href) => void go(href)} detail={`/cliente/validar?obra=${obraId}`} action="Revisar y certificar" />}
        {active === 'publicacion' && <section className={`${card} p-6`}><PublicationEditor obraId={obraId} /></section>}
      </>}
    </div>
  </div>;
}
