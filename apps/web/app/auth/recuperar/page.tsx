'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';

import { Aviso, AuthShell, botonPrincipal, Campo, enlace } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/button';
import { correoValido, mensajeDeAuth } from '@/lib/auth/form';
import { getAppWebUrl } from '@/lib/config';
import { getBrowserSupabaseClient } from '@/lib/supabase/browser-client';

export default function RecuperarPage() {
  const [correo, setCorreo] = useState('');
  const [errorCorreo, setErrorCorreo] = useState('');
  const [error, setError] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!correoValido(correo)) {
      setErrorCorreo('Revisá el correo. Ejemplo: nombre@correo.com');
      document.getElementById('correo')?.focus();
      return;
    }
    setOcupado(true);
    try {
      const { error: fallo } = await getBrowserSupabaseClient().auth.resetPasswordForEmail(correo.trim().toLowerCase(), {
        redirectTo: new URL('/auth/nueva-clave', getAppWebUrl()).toString(),
      });
      if (fallo) throw fallo;
      setEnviado(true);
    } catch (fallo) {
      setError(mensajeDeAuth(fallo, 'No pudimos enviar el correo. Probá de nuevo.'));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <AuthShell titulo="Recuperá tu contraseña" bajada="Te mandamos un enlace para elegir una nueva.">
      {error ? <Aviso>{error}</Aviso> : null}
      {enviado ? <Aviso tono="ok">Si ese correo tiene una cuenta, en unos minutos llega el enlace. Abrilo en este navegador.</Aviso> : null}
      <form onSubmit={enviar} noValidate className="space-y-5">
        <Campo id="correo" etiqueta="Correo electrónico" type="email" inputMode="email" autoComplete="email" value={correo} error={errorCorreo} disabled={ocupado} onChange={(e) => { setCorreo(e.target.value); setErrorCorreo(''); }} />
        <Button type="submit" disabled={ocupado} className={botonPrincipal}>{ocupado ? 'Enviando…' : enviado ? 'Enviar de nuevo' : 'Enviar enlace'}</Button>
      </form>
      <p className="text-center text-sm"><Link href="/auth/login" className={enlace}>Volver a ingresar</Link></p>
    </AuthShell>
  );
}
