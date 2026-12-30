'use client';

import { useEffect, useState } from 'react';
import { input, primary, secondary } from './ui';

export type PriceData = {
  contratistas: { id: string; nombre: string; especialidad: string | null }[];
  pedidos: { tarea?: string; socioId: string | null; estado: string }[];
  enBolsa: string[];
  bolsaDisponible: boolean;
};

const ESTADO: Record<string, string> = { PENDIENTE: 'Pedido', ENVIADO: 'Cotizó', APROBADO: 'Adjudicado', ACEPTADO: 'Adjudicado', RECHAZADO: 'Rechazado' };
const ORDEN = ['APROBADO', 'ACEPTADO', 'ENVIADO', 'PENDIENTE', 'RECHAZADO'];

export function usePriceData(obraId?: string) {
  const [data, setData] = useState<PriceData | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!obraId) return;
    let current = true;
    fetch(`/api/obras/${obraId}/pedidos-precio`, { cache: 'no-store' }).then(async (response) => {
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error();
      if (current) { setData(body); setFailed(false); }
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [obraId, version]);
  return { data, failed, reload: () => setVersion((value) => value + 1) };
}

/** Un contratista por fila, con su estado más avanzado en el pliego. */
export function requestSummary(data: PriceData, taskIds: string[]) {
  const ids = new Set(taskIds);
  const best = new Map<string, string>();
  for (const pedido of data.pedidos) {
    if (!pedido.socioId || !pedido.tarea || !ids.has(pedido.tarea)) continue;
    const estado = pedido.estado.toUpperCase();
    const previous = best.get(pedido.socioId);
    if (!previous || ORDEN.indexOf(estado) < ORDEN.indexOf(previous)) best.set(pedido.socioId, estado);
  }
  return [...best].map(([id, estado]) => ({ id, nombre: data.contratistas.find((row) => row.id === id)?.nombre ?? 'Contratista de la bolsa', estado, label: ESTADO[estado] ?? estado }));
}

export function PriceRequest({ obraId, pliegoId, taskIds, data, onDone, onCancel, go }: {
  obraId: string; pliegoId?: string; taskIds: string[]; data: PriceData; onDone: (message: string) => void; onCancel: () => void; go: (href: string) => void;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [market, setMarket] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canMarket = Boolean(pliegoId) && data.bolsaDisponible && !data.enBolsa.includes(pliegoId!);

  async function send() {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/obras/${obraId}/pedidos-precio`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tareas: taskIds, socios: chosen, bolsaPliegoId: market ? pliegoId : null, mensaje: message }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.ok) { setError(body.error ?? 'No se pudo pedir precio.'); return; }
      const parts = [body.contratistas ? `Pedido enviado a ${body.contratistas} ${body.contratistas === 1 ? 'contratista' : 'contratistas'}.` : body.yaPedidos ? 'Ya les habías pedido precio.' : '', body.enBolsa ? 'El pliego está en la bolsa.' : '', ...(body.avisos ?? [])];
      onDone(parts.filter(Boolean).join(' ') || 'No había pedidos nuevos.');
    } catch { setError('No pudimos confirmar el pedido. Recargá antes de reintentar.'); }
    finally { setBusy(false); }
  }

  return <div className="mt-4 space-y-3 border-t border-[#eef2ed] pt-4">
    {data.contratistas.length ? <fieldset><legend className="text-sm font-medium">¿A quién le pedís precio?</legend>
      <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">{data.contratistas.map((row) => <label key={row.id} className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm hover:bg-[#f0f4ef]">
        <input type="checkbox" checked={chosen.includes(row.id)} onChange={(event) => setChosen((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))} />
        <span className="min-w-0"><span className="block truncate">{row.nombre}</span>{row.especialidad && <span className="block truncate text-xs text-[#5c7266]">{row.especialidad}</span>}</span></label>)}</div></fieldset>
      : <p className="text-sm text-[#5c7266]">Todavía no tenés contratistas en tu agenda. <button type="button" onClick={() => go('/cliente/agenda-socios')} className="font-medium underline">Sumar uno</button></p>}
    {canMarket && <label className="flex items-start gap-3 rounded-xl px-2 text-sm"><input type="checkbox" className="mt-1" checked={market} onChange={(event) => setMarket(event.target.checked)} /><span>También publicarlo en la bolsa<span className="block text-xs text-[#5c7266]">Opcional. Lo ve cualquier contratista de Grows.</span></span></label>}
    <textarea aria-label="Mensaje para el contratista" placeholder="Mensaje (opcional)" maxLength={1000} rows={2} value={message} onChange={(event) => setMessage(event.target.value)} className={input} />
    {error && <p role="alert" className="text-sm text-[#973f1b]">{error}</p>}
    <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || (!chosen.length && !market)} onClick={() => void send()} className={primary}>{busy ? 'Enviando…' : 'Enviar pedido'}</button>
      <button type="button" disabled={busy} onClick={onCancel} className={secondary}>Cancelar</button></div>
  </div>;
}
