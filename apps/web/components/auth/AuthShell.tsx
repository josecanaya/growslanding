import type { InputHTMLAttributes, ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export const botonPrincipal =
  'h-12 w-full rounded-md bg-[#002E5D] text-white shadow-sm transition-colors hover:bg-[#003d7a] disabled:opacity-50';
export const enlace = 'font-medium text-[#002E5D] underline-offset-2 hover:underline';

export function AuthShell({ titulo, bajada, children }: { titulo: string; bajada?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F4F4] px-4 py-8">
      <Card className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-sm sm:p-10">
        <CardContent className="space-y-6 p-0">
          <header className="space-y-2 text-center">
            <h1 className="text-2xl font-semibold text-[#002E5D]">{titulo}</h1>
            {bajada ? <p className="break-words text-sm text-gray-600">{bajada}</p> : null}
          </header>
          {children}
        </CardContent>
      </Card>
    </div>
  );
}

export function Campo({ id, etiqueta, error, ayuda, ...input }: { id: string; etiqueta: string; error?: string; ayuda?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const nota = error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">{etiqueta}</label>
      <Input id={id} name={id} aria-invalid={Boolean(error)} aria-describedby={nota} className={`h-12 text-base ${error ? 'border-red-500' : ''}`} {...input} />
      {error ? <p id={nota} role="alert" className="text-sm text-red-700">{error}</p>
        : ayuda ? <p id={nota} className="text-sm text-gray-600">{ayuda}</p> : null}
    </div>
  );
}

export function Aviso({ tono = 'error', children }: { tono?: 'error' | 'ok'; children: ReactNode }) {
  return (
    <p role={tono === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${tono === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-green-200 bg-green-50 text-green-800'}`}>
      {children}
    </p>
  );
}
