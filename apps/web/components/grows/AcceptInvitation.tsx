'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useState } from 'react';
import { card, primary, secondary } from './planner/ui';

export default function AcceptInvitation({ codigo, studio, problem }: { codigo: string; studio: string | null; problem: string | null }) {
  const [state, setState] = useState<'listo' | 'enviando' | 'aceptada' | 'ingresar' | 'perfil'>('listo');
  const [error, setError] = useState('');
  const back = encodeURIComponent(`/invitacion/${codigo}`);
  async function accept() {
    setState('enviando');
    setError('');
    try {
      const response = await fetch('/api/invitaciones/contratista', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo }) });
      const body = await response.json().catch(() => ({}));
      if (response.status === 401) { setState('ingresar'); return; }
      if (body.falta === 'perfil') { setState('perfil'); return; }
      if (!response.ok) throw new Error(body.error);
      setState('aceptada');
    } catch (reason) { setState('listo'); setError(reason instanceof Error && reason.message ? reason.message : 'No pudimos aceptar la invitación. Probá de nuevo.'); }
  }
  if (problem) return <section role="alert" className={`${card} w-full max-w-md p-8 text-center text-[#19362d]`}><h1 className="text-xl font-semibold">No pudimos abrir la invitación</h1><p className="mt-2 text-sm text-[#5c7266]">{problem}</p></section>;
  return <section className={`${card} w-full max-w-md p-8 text-center text-[#19362d]`}>
    {state === 'aceptada' ? <><h1 className="text-xl font-semibold">Ya sos contacto de {studio}</h1><p className="mt-2 text-sm text-[#5c7266]">Cuando te pidan un precio, lo vas a ver en Presupuestos.</p><Link href={'/socio/presupuestos' as Route} className={`${primary} mt-6`}>Ir a Presupuestos</Link></>
      : <><h1 className="text-xl font-semibold">{studio} te invita a cotizar en GROWS</h1><p className="mt-2 text-sm text-[#5c7266]">Vas a ver los planos y las cantidades antes de pasar tu precio.</p>
        {state === 'ingresar' ? <><p className="mt-5 text-sm">Entrá con tu cuenta o creá una. Después volvés acá.</p><div className="mt-4 flex justify-center gap-2"><Link href={`/auth/register?redirect=${back}` as Route} className={primary}>Crear cuenta</Link><Link href={`/auth/login?redirect=${back}` as Route} className={secondary}>Ingresar</Link></div></>
          : state === 'perfil' ? <><p className="mt-5 text-sm">Falta un paso: contanos que trabajás en obras.</p><Link href={`/auth/select-role?redirect=${back}` as Route} className={`${primary} mt-4`}>Completar</Link></>
          : <button type="button" disabled={state === 'enviando'} onClick={() => void accept()} className={`${primary} mt-6`}>{state === 'enviando' ? 'Aceptando…' : 'Aceptar invitación'}</button>}
        {error && <p role="alert" className="mt-4 text-sm text-[#973f1b]">{error}</p>}</>}
  </section>;
}
