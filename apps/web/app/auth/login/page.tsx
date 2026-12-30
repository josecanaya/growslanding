'use client';
import { safeReturnPath } from '@/lib/auth/public-paths';
import { profileRoles } from '@/lib/auth/profile-roles';
import { mensajeDeAuth } from '@/lib/auth/form';

import { Suspense, useEffect, useMemo, useState } from 'react';
import {
  usePathname,
  useRouter,
  useSearchParams,
} from 'next/navigation';
import type { Route } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import type { Database } from '@/lib/types/supabase.gen';
import { getAppWebUrl, RELAX_CLIENT_AUTH_THROTTLE } from '@/lib/config';

const MUCHOS_INTENTOS = 'Hubo muchos intentos seguidos. Esperá unos minutos y probá de nuevo.';

function StatusMessage({ 
  text, 
  onDismiss 
}: { 
  text: string | null;
  onDismiss?: () => void;
}) {
  if (!text) {
    return null;
  }

  const isRateLimit =
    text.toLowerCase().includes('muchos intentos');

  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${
      isRateLimit 
        ? 'border-yellow-200 bg-yellow-50 text-yellow-800' 
        : 'border-red-200 bg-red-50 text-red-700'
    }`}>
      <div className="flex items-start justify-between gap-2">
        <p className="flex-1" role="alert">{text}</p>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="ml-2 flex-shrink-0 text-current opacity-70 hover:opacity-100"
            aria-label="Cerrar mensaje"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const supabase = useMemo(
    () => createClientComponentClient<Database>(),
    []
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const redirectParam = searchParams?.get('redirect') ?? null;
  const redirectTarget = safeReturnPath(redirectParam);
  const errorParam = searchParams?.get('error') ?? null;
  const registerHref = redirectParam ? `/auth/register?redirect=${encodeURIComponent(redirectTarget)}` : '/auth/register';

  /** Una cuenta sin perfil y sin destino pedido primero elige qué quiere hacer. */
  function destinoPara(user: Parameters<typeof profileRoles>[0]): Route {
    return (!redirectParam && profileRoles(user).length === 0 ? '/auth/select-role' : redirectTarget) as Route;
  }

  /** El bloqueo en localStorage dejaba sin Google OAuth aunque Supabase ya estuviera bien. Solo informamos, no bloqueamos. */
  /** En desarrollo limpiamos bloqueos locales viejos para poder reintentar OAuth sin esperar minutos. */
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (RELAX_CLIENT_AUTH_THROTTLE) {
      localStorage.removeItem('supabase_rate_limit_until');
      return;
    }

    const rateLimitUntil = localStorage.getItem('supabase_rate_limit_until');
    if (!rateLimitUntil) {
      return;
    }
    const untilTime = parseInt(rateLimitUntil, 10);
    const now = Date.now();
    if (now >= untilTime || Number.isNaN(untilTime)) {
      localStorage.removeItem('supabase_rate_limit_until');
      return;
    }
    const minutesLeft = Math.ceil((untilTime - now) / (1000 * 60));
    if (!errorParam || errorParam !== 'rate_limit') {
      setStatusMessage(
        `Hubo muchos intentos desde este navegador. Si no podés ingresar, probá de nuevo en ${minutesLeft} min.`,
      );
    }
  }, [errorParam]);

  useEffect(() => {
    if (errorParam === 'missing-role') {
      setStatusMessage('Tu cuenta necesita un perfil habilitado para entrar a esa sección.');
      return;
    }

    if (errorParam === 'unauthorized') {
      setStatusMessage('No tenés acceso a esa sección.');
      return;
    }

    if (errorParam === 'rate_limit') {
      if (typeof window !== 'undefined' && !RELAX_CLIENT_AUTH_THROTTLE) {
        const rateLimitUntil = Date.now() + (5 * 60 * 1000);
        localStorage.setItem('supabase_rate_limit_until', rateLimitUntil.toString());
      }
      setStatusMessage(
        MUCHOS_INTENTOS,
      );
      return;
    }

    if (errorParam === 'supabase_429') {
      setStatusMessage(
        MUCHOS_INTENTOS,
      );
      return;
    }

    if (errorParam === 'link_expired') {
      setStatusMessage('Ese enlace venció o ya se usó. Ingresá con tu contraseña o pedí un correo nuevo.');
      return;
    }

    if (errorParam === 'oauth_failed') {
      setStatusMessage(
        'No se pudo ingresar con Google. Probá de nuevo o usá tu correo y contraseña.'
      );
      return;
    }

    if (errorParam === 'oauth_retry') {
      // Error silencioso de PKCE - la sesión puede estar funcionando, no mostrar error
      // Solo limpiar el mensaje y continuar normalmente
      setStatusMessage(null);
      return;
    }

    if (errorParam === 'pkce_error') {
      setStatusMessage(
        'No pudimos abrir tu sesión desde ese enlace. Si venís de confirmar tu correo, ya está: ingresá con tu contraseña. Si usaste Google, probá de nuevo en esta misma ventana.'
      );
      return;
    }

    if (errorParam) {
      setStatusMessage('No pudimos validar tu sesión. Probá de nuevo.');
      return;
    }

    setStatusMessage(null);
  }, [errorParam]);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        if (errorParam === 'rate_limit' && !RELAX_CLIENT_AUTH_THROTTLE) {
          return;
        }

        const { data, error } = await supabase.auth.getSession();
        if (!active) {
          return;
        }

        const isRateLimit =
          error?.message?.toLowerCase().includes('rate limit') ||
          error?.message?.toLowerCase().includes('too many requests') ||
          error?.status === 429;

        if (isRateLimit) {
          if (typeof window !== 'undefined' && !RELAX_CLIENT_AUTH_THROTTLE) {
            const rateLimitUntil = Date.now() + (5 * 60 * 1000);
            localStorage.setItem('supabase_rate_limit_until', rateLimitUntil.toString());
          }
          setStatusMessage(
            MUCHOS_INTENTOS);
          return;
        }

        if (!data.session) {
          return;
        }

        setStatusMessage(null);
        if (pathname !== redirectTarget) router.replace(destinoPara(data.session.user));
      } catch (err) {
        const error = err as { message?: string; status?: number };
        const isRateLimit =
          error?.message?.toLowerCase().includes('rate limit') ||
          error?.message?.toLowerCase().includes('too many requests') ||
          error?.status === 429;

        if (isRateLimit) {
          if (typeof window !== 'undefined' && !RELAX_CLIENT_AUTH_THROTTLE) {
            const rateLimitUntil = Date.now() + (5 * 60 * 1000);
            localStorage.setItem('supabase_rate_limit_until', rateLimitUntil.toString());
          }
          setStatusMessage(
            MUCHOS_INTENTOS);
          return;
        }

        console.error('[LOGIN_CHECK_SESSION_ERROR]', err);
      }
    }

    void checkSession();

    return () => {
      active = false;
    };
  }, [
    errorParam,
    redirectTarget,
    router,
    supabase,
    pathname,
  ]);

  async function handleEmailPasswordLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setStatusMessage(null);
    setGoogleError(null);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        // Detectar error de rate limit
        const isRateLimit = 
          error.message?.toLowerCase().includes('rate limit') ||
          error.message?.toLowerCase().includes('too many requests') ||
          error.status === 429;
        
        if (isRateLimit) {
          throw new Error(
            'rate limit'
          );
        }
        throw error;
      }

      if (!data.session) {
        throw new Error('No se pudo crear la sesión');
      }

      router.replace(destinoPara(data.session.user));
    } catch (error) {
      console.error('[EMAIL_PASSWORD_LOGIN_ERROR]', error);
      setStatusMessage(mensajeDeAuth(error, 'No pudimos ingresar. Probá de nuevo.'));
      setIsLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (typeof window !== 'undefined') {
      const rateLimitUntil = localStorage.getItem('supabase_rate_limit_until');
      if (rateLimitUntil) {
        const untilTime = parseInt(rateLimitUntil, 10);
        if (Date.now() >= untilTime || Number.isNaN(untilTime)) {
          localStorage.removeItem('supabase_rate_limit_until');
        }
      }
    }

    setIsGoogleLoading(true);
    setGoogleError(null);
    setStatusMessage(null);

    try {
      const appBaseUrl = getAppWebUrl();
      const redirectUrl = new URL('/auth/callback', appBaseUrl);
      redirectUrl.searchParams.set('redirect', redirectTarget);

      const redirectToUrl = redirectUrl.toString();

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectToUrl,
        },
      });

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error('[GOOGLE_LOGIN_ERROR]', error);
      
      // Detectar error de rate limit
      const isRateLimit = 
        (error instanceof Error && (
          error.message?.toLowerCase().includes('rate limit') ||
          error.message?.toLowerCase().includes('too many requests')
        )) ||
        (error as any)?.status === 429;
      
      if (isRateLimit) {
        if (typeof window !== 'undefined' && !RELAX_CLIENT_AUTH_THROTTLE) {
          const rateLimitUntil = Date.now() + (60 * 1000);
          localStorage.setItem('supabase_rate_limit_until', rateLimitUntil.toString());
        }
        setStatusMessage(
          MUCHOS_INTENTOS);
        setGoogleError(null);
      } else {
        setGoogleError(
          mensajeDeAuth(error, 'No se pudo ingresar con Google. Probá de nuevo.')
        );
      }
      setIsGoogleLoading(false);
    }
  }


  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F4F4] px-4 py-12">
      <div className="flex w-full max-w-6xl flex-col items-center justify-center gap-16 md:flex-row">
        {/* Columna izquierda: Formulario */}
        <div className="flex w-full max-w-md items-center justify-center">
          <Card className="w-full rounded-lg border border-gray-200 bg-white p-6 shadow-sm sm:p-10">
            <CardContent className="space-y-6 p-0">
              <div className="space-y-2 text-center">
                <h1 className="text-2xl font-semibold text-[#002E5D]">
                  Ingresar a GROWS
                </h1>
              </div>

              {statusMessage ? (
                <StatusMessage 
                  text={statusMessage} 
                  onDismiss={() => {
                    setStatusMessage(null);
                    // Limpiar el parámetro de error de la URL
                    const newSearchParams = new URLSearchParams(searchParams?.toString() || '');
                    newSearchParams.delete('error');
                    const newUrl = newSearchParams.toString()
                      ? `${pathname}?${newSearchParams.toString()}`
                      : pathname || '/auth/login';
                    router.replace(newUrl as Route);
                  }}
                />
              ) : null}

              {googleError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {googleError}
                </div>
              ) : null}

              <form onSubmit={handleEmailPasswordLogin} className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="email" className="text-sm font-medium text-gray-700">Correo electrónico</label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={isLoading || isGoogleLoading}
                    className="h-12 w-full rounded-md placeholder:text-gray-400"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="password" className="text-sm font-medium text-gray-700">Contraseña</label>
                    <Link href={'/auth/recuperar' as Route} className="text-sm font-medium text-[#002E5D] hover:underline">
                      Olvidé mi contraseña
                    </Link>
                  </div>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={isLoading || isGoogleLoading}
                    className="h-12 w-full rounded-md placeholder:text-gray-400"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isLoading || isGoogleLoading}
                  className="h-12 w-full rounded-md bg-[#002E5D] text-white shadow-sm transition-colors hover:bg-[#003d7a] disabled:opacity-50"
                >
                  {isLoading ? 'Ingresando…' : 'Ingresar'}
                </Button>
              </form>

              <div className="flex items-center gap-2">
                <span className="h-px flex-1 bg-gray-200" />
                <span className="text-xs uppercase text-gray-400">o</span>
                <span className="h-px flex-1 bg-gray-200" />
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={handleGoogleLogin}
                disabled={isLoading || isGoogleLoading}
                className="h-12 w-full rounded-md border border-gray-300 bg-white text-gray-700 transition-colors hover:bg-[#f8f8f8] disabled:opacity-50"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="mr-2 h-5 w-5"
                  aria-hidden="true"
                >
                  <path
                    fill="#FFC107"
                    d="M43.6 20.5H42V20H24v8h11.3C33.9 32.9 29.4 36 24 36 16.8 36 11 30.2 11 23s5.8-13 13-13c3.3 0 6.3 1.2 8.6 3.2l5.7-5.7C34.2 4.3 29.4 2 24 2 12.9 2 4 10.9 4 22s8.9 20 20 20c11.6 0 19.6-8.1 19.6-19.5 0-1.3-.1-2.3-.4-3z"
                  />
                  <path
                    fill="#FF3D00"
                    d="M6.3 14.7l6.6 4.8C14.6 16.1 18.9 13 24 13c3.3 0 6.3 1.2 8.6 3.2l5.7-5.7C34.2 4.3 29.4 2 24 2 16 2 9.1 6.5 6.3 14.7z"
                  />
                  <path
                    fill="#4CAF50"
                    d="M24 44c5.3 0 10.1-1.7 13.9-4.6l-6.4-5.2C29.3 36.9 26.8 37.8 24 37.8c-5.4 0-9.9-3.6-11.6-8.5l-6.6 5C9.1 39.5 16 44 24 44z"
                  />
                  <path
                    fill="#1976D2"
                    d="M43.6 20.5H42V20H24v8h11.3C34.9 32.9 29.4 36 24 36c-5.4 0-9.9-3.6-11.6-8.5l-6.6 5C9.1 39.5 16 44 24 44c11.6 0 19.6-8.1 19.6-19.5 0-1.3-.1-2.3-.4-3z"
                  />
                </svg>
                {isGoogleLoading ? 'Conectando…' : 'Ingresar con Google'}
              </Button>

              <div className="pt-4 text-center text-sm text-gray-600">
                <span className="text-gray-500">¿No tenés cuenta? </span>
                <Link
                  href={registerHref as Route}
                  className="font-medium text-[#002E5D] transition-colors hover:underline"
                >
                  Registrate
                </Link>
              </div>

            </CardContent>
          </Card>
        </div>

        {/* Columna derecha: Imagen (oculta en mobile) */}
        <div className="hidden h-[600px] w-full max-w-[460px] items-center justify-center md:flex">
          <div className="relative h-full w-full">
            <Image
              src="/images/Login.png"
              alt="GROWS Login"
              fill
              sizes="(max-width: 768px) 100vw, 460px"
              className="object-contain"
              priority
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F4F4F4] px-4 py-12">
          <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-[#002E5D] shadow-sm">
            Preparando inicio de sesión…
          </div>
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
