import Link from 'next/link';
import type { Route } from 'next';
import { HardHat } from 'lucide-react';
import { StatusBadge } from '@/components/cliente/StatusBadge';

export function CuadrillaCard({
  id,
  nombre,
  especialidad,
  disponibilidad,
  nota,
}: {
  id?: string;
  nombre: string;
  especialidad: string;
  disponibilidad: string;
  nota?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm transition hover:border-sky-200">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-800">
            <HardHat className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">{nombre}</h3>
            <p className="text-sm text-slate-600">{especialidad}</p>
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusBadge label={disponibilidad} />
        {id ? <Link href={`/contratistas/${id}` as Route} className="inline-flex min-h-9 items-center text-sm font-semibold text-[#002E5D] hover:underline">Ver trabajos certificados</Link> : null}
      </div>
      {nota ? <p className="mt-3 text-xs text-slate-500">{nota}</p> : null}
    </div>
  );
}
