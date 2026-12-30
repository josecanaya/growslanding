import Link from 'next/link';
import type { Route } from 'next';

export function TextoLegal({ titulo, secciones, otra }: {
  titulo: string; secciones: Array<{ titulo: string; texto: string[] }>; otra: { href: string; texto: string };
}) {
  return (
    <div className="mx-auto min-h-screen max-w-2xl space-y-8 break-words bg-white px-5 py-10 text-gray-800 sm:px-10">
      <Link href={'/inversores' as Route} className="font-semibold text-[#002E5D]">GROWS</Link>
      <h1 className="text-3xl font-semibold text-[#002E5D]">{titulo}</h1>
      <p role="note" className="rounded-lg border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm font-medium text-yellow-900">
        Borrador, pendiente de revisión legal. Describe cómo funciona GROWS hoy y puede cambiar.
      </p>
      {secciones.map((seccion) => (
        <section key={seccion.titulo} className="space-y-3">
          <h2 className="text-xl font-semibold">{seccion.titulo}</h2>
          {seccion.texto.map((parrafo) => <p key={parrafo} className="leading-relaxed">{parrafo}</p>)}
        </section>
      ))}
      <Link href={otra.href as Route} className="inline-block font-medium text-[#002E5D] underline">{otra.texto}</Link>
    </div>
  );
}
