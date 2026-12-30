'use client';

import { useRouter } from 'next/navigation';
import type { Route } from 'next';
import { useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { FileUp, X } from 'lucide-react';
import { card, input, primary } from '@/components/grows/planner/ui';
import { useCurrentUser } from '@/lib/hooks/useCurrentUser';
import { FILE_ACCEPT, uploadToObra } from '@/lib/legajo/upload';
import { isSheet, keepForObra } from '@/lib/obras/readSheet';

const DRAFT = 'grows:nueva-obra';

/** Alta de obra: nombre, zona y, si querés, un archivo. Todo lo demás se completa después. */
export default function NuevaObraPage() {
  const router = useRouter();
  const user = useCurrentUser();
  const [nombre, setNombre] = useState('');
  const [zona, setZona] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [nameError, setNameError] = useState('');
  const [error, setError] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try { const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}'); setNombre(draft.nombre ?? ''); setZona(draft.zona ?? ''); } catch { /* sin borrador */ }
  }, []);
  useEffect(() => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ nombre, zona })); } catch { /* sin espacio */ } }, [nombre, zona]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (nombre.trim().length < 2) { setNameError('Ponele un nombre a la obra.'); return; }
    setBusy(true);
    setError('');
    let id = created;
    try {
      if (!id) {
        const response = await fetch('/api/obras/desde-idea', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ org_id: user?.orgId, nombre: nombre.trim(), zona: zona.trim() || undefined }) });
        const body = await response.json().catch(() => ({}));
        if (!response.ok || !body.obra?.id) throw new Error(body.message ?? 'No se pudo crear la obra. Probá de nuevo.');
        id = body.obra.id as string;
        setCreated(id);
        sessionStorage.removeItem(DRAFT);
      }
      if (file && isSheet(file.name)) keepForObra(id, file);
      else if (file) { setPercent(0); await uploadToObra(id, file, setPercent); }
      router.push(`/obras/${id}` as Route);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo crear la obra.');
      setPercent(null);
      setBusy(false);
    }
  }

  return <form onSubmit={submit} noValidate className={`${card} mx-auto max-w-xl space-y-6 p-5 text-[#19362d] sm:p-8`}>
    <h1 className="text-2xl font-semibold">Nueva obra</h1>
    <div><label htmlFor="nombre" className="mb-1.5 block text-sm font-medium">Nombre</label>
      <input id="nombre" value={nombre} disabled={Boolean(created)} maxLength={200} autoComplete="off" placeholder="Casa de Funes" aria-invalid={Boolean(nameError)} aria-describedby={nameError ? 'nombre-error' : undefined} onChange={(event) => { setNombre(event.target.value); setNameError(''); }} className={input} />
      {nameError && <p id="nombre-error" className="mt-1.5 text-sm text-[#973f1b]">{nameError}</p>}</div>
    <div><label htmlFor="zona" className="mb-1.5 block text-sm font-medium">Zona <span className="font-normal text-[#5c7266]">(barrio o ciudad)</span></label>
      <input id="zona" value={zona} disabled={Boolean(created)} maxLength={200} placeholder="Funes, Santa Fe" onChange={(event) => setZona(event.target.value)} className={input} /></div>
    <div><span className="mb-1.5 block text-sm font-medium">Presupuesto o plano <span className="font-normal text-[#5c7266]">(opcional)</span></span>
      {file ? <div className="flex items-center gap-3 rounded-xl bg-[#f0f4ef] px-4 py-3 text-sm"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{file.name}</span><span className="text-[#5c7266]">{percent != null ? `Subiendo ${percent}%` : isSheet(file.name) ? 'Lo vas a revisar antes de guardarlo.' : 'Se guarda en la obra. No lo leemos para armar el presupuesto.'}</span></span>
        {!busy && <button type="button" onClick={() => setFile(null)} aria-label="Quitar archivo" className="p-1"><X className="h-4 w-4" /></button>}</div>
        : <label onDragOver={(event) => event.preventDefault()} onDrop={(event: DragEvent) => { event.preventDefault(); setFile(event.dataTransfer.files[0] ?? null); }} className="grid cursor-pointer place-items-center gap-1.5 rounded-2xl border-2 border-dashed border-[#c5d1c4] px-4 py-8 text-center text-sm hover:bg-[#f8faf7] focus-within:border-[#19362d]"><FileUp className="h-6 w-6 text-[#2f7d5b]" /><span className="font-medium">Arrastralo o tocá para elegirlo</span><span className="text-[#5c7266]">Con un Excel o CSV armamos el plan. También PDF, DWG, IFC o fotos. Hasta 20 MB.</span>
          <input type="file" accept={`${FILE_ACCEPT},.xls`} aria-label="Elegir archivo" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>}</div>
    {error && <p role="alert" className="rounded-xl bg-[#fbeee8] px-4 py-3 text-sm text-[#7a3115]">{error}{created && <> La obra ya está creada: <button type="button" onClick={() => router.push(`/obras/${created}` as Route)} className="font-medium underline">entrar sin el archivo</button>.</>}</p>}
    {user && !user.orgId && <p role="status" className="text-sm text-[#973f1b]">Primero completá los datos de tu espacio de trabajo en Mi cuenta.</p>}
    <button disabled={busy || !user?.orgId} className={`${primary} w-full sm:w-auto`}>{busy ? 'Creando…' : created ? 'Reintentar' : 'Crear obra'}</button>
  </form>;
}
