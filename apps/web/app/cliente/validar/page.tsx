'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { SectionHeader } from '@/components/cliente/SectionHeader';
import { ValidarSection } from '@/components/cliente/ValidarSection';

function ValidarObra() {
  return <ValidarSection obraId={useSearchParams().get('obra')} />;
}

export default function ClienteValidarPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <SectionHeader
        eyebrow="Control de calidad"
        title="Validaciones pendientes"
        description="Revisá los trabajos que esperan tu visto bueno. Al certificar, sube el avance de la obra."
      />
      <Suspense fallback={<p className="text-sm text-slate-600">Cargando…</p>}><ValidarObra /></Suspense>
    </div>
  );
}
