'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Plan } from '@/lib/obras/planner';

export type SaveState = 'guardado' | 'pendiente' | 'guardando' | 'error' | 'conflicto';
type Envelope = { obraNombre: string; projectKind: string; pathIds: string[] };
export type PlanError = { status: number; message: string };

const EMPTY: Plan = { nodes: [], edges: [], budgetGroups: [] };

/** Plan de la obra con guardado automático, deshacer y control de cambios hechos en otra ventana. */
export function usePlan(obraId: string) {
  const [plan, setPlan] = useState<Plan>(EMPTY);
  const [name, setName] = useState('');
  const [example, setExample] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlanError | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('guardado');
  const [saveMessage, setSaveMessage] = useState('');
  const [history, setHistory] = useState<Plan[]>([]);
  const current = useRef<Plan>(EMPTY);
  const saved = useRef<Plan>(EMPTY);
  const envelope = useRef<Envelope | null>(null);
  const revision = useRef(0);
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const url = `/api/obras/${encodeURIComponent(obraId)}/canvas`;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.success || !Number.isSafeInteger(body.data?.revision)) {
        setError({ status: response.status, message: body.message ?? 'No se pudo cargar la obra.' });
        return;
      }
      const { nodes, edges, budgetGroups, obraNombre, projectKind, pathIds, fechaInicio } = body.data;
      current.current = saved.current = { nodes, edges, budgetGroups, fechaInicio: fechaInicio ?? null };
      setExample(body.data.ejemplo === true);
      envelope.current = { obraNombre, projectKind, pathIds };
      revision.current = body.data.revision;
      setPlan(current.current);
      setName(obraNombre);
      setHistory([]);
      setSaveState('guardado');
      setSaveMessage('');
    } catch {
      setError({ status: 0, message: 'No pudimos conectarnos. Revisá tu conexión.' });
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => { void load(); }, [load]);

  /** Guarda todo lo pendiente. Un guardado por vez: si entran cambios mientras tanto, sigue con ellos. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (running.current) return running.current;
    if (!envelope.current || current.current === saved.current) return true;
    const run = (async () => {
      while (current.current !== saved.current) {
        const sending = current.current;
        setSaveState('guardando');
        try {
          const response = await fetch(url, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...envelope.current, ...sending, expectedRevision: revision.current }),
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok || !body.success || !Number.isSafeInteger(body.data?.revision)) {
            setSaveState(response.status === 409 ? 'conflicto' : 'error');
            setSaveMessage(body.message ?? 'No se pudo guardar.');
            return false;
          }
          revision.current = body.data.revision;
          saved.current = sending;
        } catch {
          setSaveState('error');
          setSaveMessage('No pudimos conectarnos. Tus cambios siguen en esta pantalla.');
          return false;
        }
      }
      setSaveState('guardado');
      setSaveMessage('');
      return true;
    })();
    running.current = run;
    try { return await run; } finally { running.current = null; }
  }, [url]);

  const apply = useCallback((next: Plan) => {
    current.current = next;
    setPlan(next);
    setSaveState((state) => (state === 'conflicto' ? state : 'pendiente'));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 700);
  }, [flush]);

  const change = useCallback((edit: (plan: Plan) => Plan) => {
    const before = current.current;
    const next = edit(before);
    if (next === before) return;
    setHistory((items) => [...items.slice(-29), before]);
    apply(next);
  }, [apply]);

  const undo = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory(history.slice(0, -1));
    apply(last);
  }, [apply, history]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (current.current !== saved.current) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); void flush(); };
  }, [flush]);

  return { plan, name, example, loading, error, saveState, saveMessage, canUndo: history.length > 0, change, undo, flush, reload: load };
}
