'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter, useSearchParams } from 'next/navigation';

import { Aviso, AuthShell, botonPrincipal, Campo, enlace } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/button';
import { aceptacionDeTerminos, LARGO_MINIMO_CLAVE, mensajeDeAuth, revisarRegistro, type ErroresDeCuenta } from '@/lib/auth/form';
import { safeReturnPath } from '@/lib/auth/public-paths';
import { getAppWebUrl } from '@/lib/config';
import { getBrowserSupabaseClient } from '@/lib/supabase/browser-client';

const ESPERA_REENVIO = 60;

function RegisterContent() {
  const router = useRouter();
  const pedido = useSearchParams()?.get('redirect') ?? null;
  const destino = pedido ? safeReturnPath(pedido, '') : '';
  const conDestino = (path: string) => (destino ? `${path}?redirect=${encodeURIComponent(destino)}` : path);

  const [datos, setDatos] = useState({ nombre: '', correo: '', clave: '', repetir: '', terminos: false });
  const [errores, setErrores] = useState<ErroresDeCuenta>({});
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [enviadoA, setEnviadoA] = useState('');
  const [espera, setEspera] = useState(0);

  useEffect(() => {
    if (espera <= 0) return;
    const timer = setTimeout(() => setEspera((segundos) => segundos - 1), 1000);
    return () => clearTimeout(timer);
  }, [espera]);

  function cambiar(campo: keyof typeof datos, valor: string | boolean) {
    setDatos((previo) => ({ ...previo, [campo]: valor }));
    setErrores((previo) => ({ ...previo, [campo]: undefined }));
  }
  const urlDeVuelta = () => new URL(conDestino('/auth/callback'), getAppWebUrl()).toString();

  async function crear(event: FormEvent) {
    event.preventDefault();
    const encontrados = revisarRegistro(datos);
    setErrores(encontrados);
    setError('');
    const primero = Object.keys(encontrados)[0];
    if (primero) {
      document.getElementById(primero)?.focus();
      return;
    }
    setOcupado(true);
    try {
      const correo = datos.correo.trim().toLowerCase();
      const { data, error: fallo } = await getBrowserSupabaseClient().auth.signUp({
        email: correo,
        password: datos.clave,
        options: { emailRedirectTo: urlDeVuelta(), data: { full_name: datos.nombre.trim(), ...aceptacionDeTerminos() } },
      });
      if (fallo) throw fallo;
      if (data.session) {
        router.replace(conDestino('/auth/select-role') as Route);
        return;
      }
      setEnviadoA(correo);
      setEspera(ESPERA_REENVIO);
    } catch (fallo) {
      setError(mensajeDeAuth(fallo, 'No pudimos crear la cuenta. Probá de nuevo.'));
    } finally {
      setOcupado(false);
    }
  }

  async function reenviar() {
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      const { error: fallo } = await getBrowserSupabaseClient().auth.resend({
        type: 'signup', email: enviadoA, options: { emailRedirectTo: urlDeVuelta() },
      });
      if (fallo) throw fallo;
      setAviso('Listo, pedimos otro correo.');
      setEspera(ESPERA_REENVIO);
    } catch (fallo) {
      setError(mensajeDeAuth(fallo, 'No pudimos reenviar el correo. Probá de nuevo.'));
    } finally {
      setOcupado(false);
    }
  }

  async function conGoogle() {
    if (!datos.terminos) {
      setErrores({ terminos: 'Para crear la cuenta tenés que aceptar los términos.' });
      document.getElementById('terminos')?.focus();
      return;
    }
    setOcupado(true);
    setError('');
    try {
      const { error: fallo } = await getBrowserSupabaseClient().auth.signInWithOAuth({
        provider: 'google', options: { redirectTo: urlDeVuelta() },
      });
      if (fallo) throw fallo;
    } catch (fallo) {
      setError(mensajeDeAuth(fallo, 'No se pudo continuar con Google. Probá de nuevo.'));
      setOcupado(false);
    }
  }

  if (enviadoA) {
    return (
      <AuthShell titulo="Revisá tu correo" bajada={<>Mandamos un enlace a <strong>{enviadoA}</strong>. Abrilo en este navegador para confirmar tu cuenta.</>}>
        {error ? <Aviso>{error}</Aviso> : null}
        {aviso ? <Aviso tono="ok">{aviso}</Aviso> : null}
        <p className="text-sm text-gray-600">
          ¿No llega? Mirá en correo no deseado. Si ya tenías una cuenta con ese correo, no vas a recibir nada:{' '}
          <Link href={conDestino('/auth/login') as Route} className={enlace}>ingresá</Link> o{' '}
          <Link href={'/auth/recuperar' as Route} className={enlace}>recuperá tu contraseña</Link>.
        </p>
        <Button type="button" onClick={reenviar} disabled={ocupado || espera > 0} className={botonPrincipal}>
          {ocupado ? 'Enviando…' : espera > 0 ? `Reenviar correo en ${espera} s` : 'Reenviar correo'}
        </Button>
        <button type="button" onClick={() => { setEnviadoA(''); setAviso(''); setError(''); }} className={`w-full py-2 text-sm ${enlace}`}>
          Usar otro correo
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell titulo="Creá tu cuenta">
      {error ? <Aviso>{error}</Aviso> : null}
      <form onSubmit={crear} noValidate className="space-y-5">
        <Campo id="nombre" etiqueta="Nombre y apellido" autoComplete="name" value={datos.nombre} error={errores.nombre} disabled={ocupado} onChange={(e) => cambiar('nombre', e.target.value)} />
        <Campo id="correo" etiqueta="Correo electrónico" type="email" inputMode="email" autoComplete="email" value={datos.correo} error={errores.correo} disabled={ocupado} onChange={(e) => cambiar('correo', e.target.value)} />
        <Campo id="clave" etiqueta="Contraseña" type="password" autoComplete="new-password" ayuda={`Al menos ${LARGO_MINIMO_CLAVE} caracteres.`} value={datos.clave} error={errores.clave} disabled={ocupado} onChange={(e) => cambiar('clave', e.target.value)} />
        <Campo id="repetir" etiqueta="Repetí la contraseña" type="password" autoComplete="new-password" value={datos.repetir} error={errores.repetir} disabled={ocupado} onChange={(e) => cambiar('repetir', e.target.value)} />
        <div className="space-y-2">
          <div className="flex items-start gap-3">
            <input id="terminos" type="checkbox" checked={datos.terminos} disabled={ocupado} aria-invalid={Boolean(errores.terminos)} aria-describedby={errores.terminos ? 'terminos-error' : undefined} onChange={(e) => cambiar('terminos', e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#002E5D]" />
            <label htmlFor="terminos" className="text-sm text-gray-700">
              Acepto los <Link href={'/terminos' as Route} target="_blank" className={`${enlace} underline`}>Términos</Link> y la{' '}
              <Link href={'/privacidad' as Route} target="_blank" className={`${enlace} underline`}>Privacidad</Link>.
            </label>
          </div>
          {errores.terminos ? <p id="terminos-error" role="alert" className="text-sm text-red-700">{errores.terminos}</p> : null}
        </div>
        <Button type="submit" disabled={ocupado} className={botonPrincipal}>{ocupado ? 'Un momento…' : 'Crear cuenta'}</Button>
      </form>
      <Button type="button" variant="outline" onClick={conGoogle} disabled={ocupado} className="h-12 w-full rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-[#f8f8f8]">
        Registrarme con Google
      </Button>
      <p className="text-center text-sm text-gray-600">
        ¿Ya tenés cuenta? <Link href={conDestino('/auth/login') as Route} className={enlace}>Ingresá</Link>
      </p>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<AuthShell titulo="Creá tu cuenta" bajada="Cargando…">{null}</AuthShell>}>
      <RegisterContent />
    </Suspense>
  );
}
