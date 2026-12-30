'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';

import { Aviso, AuthShell, botonPrincipal, Campo, enlace } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/button';
import { LARGO_MINIMO_CLAVE, mensajeDeAuth, revisarClave, type ErroresDeCuenta } from '@/lib/auth/form';
import { profileRoles } from '@/lib/auth/profile-roles';
import { getBrowserSupabaseClient } from '@/lib/supabase/browser-client';

export default function NuevaClavePage() {
  const router = useRouter();
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'vencido'>('cargando');
  const [clave, setClave] = useState('');
  const [repetir, setRepetir] = useState('');
  const [errores, setErrores] = useState<ErroresDeCuenta>({});
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let activo = true;
    const conError = /[?#&]error=/.test(window.location.search + window.location.hash);
    // El cliente canjea solo el código del enlace; getSession espera a que termine.
    void getBrowserSupabaseClient().auth.getSession().then(
      ({ data }) => { if (activo) setEstado(data.session && !conError ? 'listo' : 'vencido'); },
      () => { if (activo) setEstado('vencido'); },
    );
    return () => { activo = false; };
  }, []);

  async function guardar(event: FormEvent) {
    event.preventDefault();
    const encontrados = revisarClave(clave, repetir);
    setErrores(encontrados);
    setError('');
    const primero = Object.keys(encontrados)[0];
    if (primero) {
      document.getElementById(primero)?.focus();
      return;
    }
    setOcupado(true);
    try {
      const { data, error: fallo } = await getBrowserSupabaseClient().auth.updateUser({ password: clave });
      if (fallo) throw fallo;
      router.replace((data.user && profileRoles(data.user).length ? '/inversores' : '/auth/select-role') as Route);
    } catch (fallo) {
      setError(mensajeDeAuth(fallo, 'No pudimos guardar la contraseña. Probá de nuevo.'));
      setOcupado(false);
    }
  }

  if (estado === 'cargando') return <AuthShell titulo="Nueva contraseña" bajada="Comprobando el enlace…">{null}</AuthShell>;
  if (estado === 'vencido') {
    return (
      <AuthShell titulo="Ese enlace no sirve" bajada="Venció, ya se usó o lo abriste en otro navegador.">
        <p className="text-center text-sm"><Link href={'/auth/recuperar' as Route} className={enlace}>Pedir un enlace nuevo</Link></p>
      </AuthShell>
    );
  }
  return (
    <AuthShell titulo="Nueva contraseña">
      {error ? <Aviso>{error}</Aviso> : null}
      <form onSubmit={guardar} noValidate className="space-y-5">
        <Campo id="clave" etiqueta="Contraseña nueva" type="password" autoComplete="new-password" ayuda={`Al menos ${LARGO_MINIMO_CLAVE} caracteres.`} value={clave} error={errores.clave} disabled={ocupado} onChange={(e) => { setClave(e.target.value); setErrores({}); }} />
        <Campo id="repetir" etiqueta="Repetí la contraseña" type="password" autoComplete="new-password" value={repetir} error={errores.repetir} disabled={ocupado} onChange={(e) => { setRepetir(e.target.value); setErrores({}); }} />
        <Button type="submit" disabled={ocupado} className={botonPrincipal}>{ocupado ? 'Guardando…' : 'Guardar y entrar'}</Button>
      </form>
    </AuthShell>
  );
}
