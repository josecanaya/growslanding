'use client';

import { useState } from 'react';
import { card, input, primary, secondary } from './planner/ui';

/** Un mismo enlace sirve para invitar a uno o a varios: por WhatsApp, por correo o copiándolo. */
export default function InviteContractors() {
  const [link, setLink] = useState<{ url: string; estudio: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function create() {
    setBusy(true);
    setNote('');
    try {
      const response = await fetch('/api/invitaciones/contratista', { method: 'POST' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? body.message);
      setLink(body);
    } catch (reason) { setNote(reason instanceof Error && reason.message ? reason.message : 'No pudimos crear el enlace. Probá de nuevo.'); }
    setBusy(false);
  }
  const text = link ? `Hola, te invito a cotizar mis obras en GROWS. Entrá acá: ${link.url}` : '';
  return <section aria-label="Invitar contratistas" className={`${card} mb-8 p-5 text-[#19362d]`}>
    <h2 className="font-semibold">Invitá a tus contratistas</h2>
    <p className="mt-1 text-sm text-[#5c7266]">Un enlace para todos. Dura 14 días y no da acceso a tus obras: solo los suma como contacto.</p>
    {!link ? <button type="button" disabled={busy} onClick={() => void create()} className={`${primary} mt-4`}>{busy ? 'Creando…' : 'Crear enlace'}</button>
      : <div className="mt-4 space-y-3"><input readOnly aria-label="Enlace de invitación" value={link.url} onFocus={(event) => event.target.select()} className={input} />
        <div className="flex flex-wrap gap-2"><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={primary}>Mandar por WhatsApp</a>
          <a href={`mailto:?subject=${encodeURIComponent('Te invito a cotizar en GROWS')}&body=${encodeURIComponent(text)}`} className={secondary}>Mandar por correo</a>
          <button type="button" onClick={() => void navigator.clipboard.writeText(link.url).then(() => setNote('Enlace copiado.'), () => setNote('Copialo del cuadro de arriba.'))} className={secondary}>Copiar</button></div></div>}
    {note && <p role="status" className="mt-3 text-sm text-[#5c7266]">{note}</p>}
  </section>;
}
