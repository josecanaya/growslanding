'use client';

import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { Camera, FileText, Upload } from 'lucide-react';
import { FILE_ACCEPT, FILE_HELP, uploadToObra } from '@/lib/legajo/upload';
import { card, primary, secondary } from './ui';

type Item = { id: string; nombre_archivo: string; url: string | null; created_at?: string };
type Upload_ = { key: string; file: File; percent: number; error?: string };

/** Planos y archivos de la obra. Se puede seguir usando la página mientras suben. */
export default function DocumentsPanel({ obraId }: { obraId: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [uploads, setUploads] = useState<Upload_[]>([]);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const response = await fetch(`/api/legajo/documentos?obraId=${obraId}`, { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error();
      setItems(body.data ?? []);
    } catch { setFailed(true); }
  }, [obraId]);
  useEffect(() => { void load(); }, [load]);

  async function send(file: File, key: string = crypto.randomUUID()) {
    const patch = (changes: Partial<Upload_>) => setUploads((list) => list.map((item) => (item.key === key ? { ...item, ...changes } : item)));
    setUploads((list) => [...list.filter((item) => item.key !== key), { key, file, percent: 0 }]);
    try {
      await uploadToObra(obraId, file, (percent) => patch({ percent }));
      setUploads((list) => list.filter((item) => item.key !== key));
      await load();
    } catch (error) { patch({ error: error instanceof Error ? error.message : 'No se pudo subir.' }); }
  }
  const sendAll = (files: FileList | null) => { for (const file of Array.from(files ?? [])) void send(file); };

  return <section className={`${card} p-5 sm:p-6`} onDragOver={(event) => event.preventDefault()} onDrop={(event: DragEvent) => { event.preventDefault(); sendAll(event.dataTransfer.files); }}>
    <h2 className="text-lg font-semibold">Planos y archivos</h2>
    <p className="mt-1 text-sm text-[#5c7266]">{FILE_HELP}. Se guardan en la obra; todavía no los leemos para armar el presupuesto.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <label className={`${primary} cursor-pointer focus-within:ring-2 focus-within:ring-offset-2`}><Upload className="h-4 w-4" />Subir archivos<input type="file" multiple accept={FILE_ACCEPT} className="sr-only" onChange={(event) => { sendAll(event.target.files); event.target.value = ''; }} /></label>
      <label className={`${secondary} cursor-pointer focus-within:ring-2 md:hidden`}><Camera className="h-4 w-4" />Sacar foto<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => { sendAll(event.target.files); event.target.value = ''; }} /></label>
    </div>
    {uploads.length > 0 && <ul aria-live="polite" className="mt-4 space-y-2">{uploads.map((item) => <li key={item.key} className="rounded-xl bg-[#f5f8f4] px-4 py-3 text-sm">
      <div className="flex items-center gap-3"><span className="min-w-0 flex-1 truncate">{item.file.name}</span>{item.error ? <><button type="button" onClick={() => void send(item.file, item.key)} className="font-medium text-[#2f7d5b] underline">Reintentar</button><button type="button" onClick={() => setUploads((list) => list.filter((other) => other.key !== item.key))} className="text-[#5c7266] underline">Quitar</button></> : <span className="tabular-nums text-[#5c7266]">{item.percent}%</span>}</div>
      {item.error ? <p className="mt-1 text-[#973f1b]">{item.error}</p> : <div className="mt-2 h-1.5 rounded-full bg-[#dfe8de]"><div className="h-full rounded-full bg-[#2f7d5b] transition-all" style={{ width: `${item.percent}%` }} /></div>}</li>)}</ul>}
    {failed ? <p role="alert" className="mt-5 text-sm text-[#973f1b]">No pudimos cargar los archivos. <button type="button" onClick={() => void load()} className="font-medium underline">Reintentar</button></p>
      : items == null ? <p role="status" className="mt-5 text-sm text-[#5c7266]">Cargando…</p>
      : items.length === 0 ? <p className="mt-5 text-sm text-[#5c7266]">Todavía no hay archivos. En computadora también podés arrastrarlos acá.</p>
      : <ul className="mt-5 divide-y divide-[#eef2ed]">{items.map((item) => <li key={item.id} className="flex items-center gap-3 py-3 text-sm"><FileText className="h-4 w-4 shrink-0 text-[#6a7d71]" />{item.url ? <a href={item.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline">{item.nombre_archivo}</a> : <span className="min-w-0 flex-1 truncate">{item.nombre_archivo} (no disponible)</span>}{item.created_at && <span className="text-xs text-[#5c7266]">{new Date(item.created_at).toLocaleDateString('es-AR')}</span>}</li>)}</ul>}
  </section>;
}
