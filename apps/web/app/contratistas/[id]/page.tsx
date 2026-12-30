import Link from 'next/link';
import type { Metadata, Route } from 'next';
import { notFound, redirect } from 'next/navigation';
import { HardHat } from 'lucide-react';
import { card } from '@/components/grows/planner/ui';
import { getSessionUser } from '@/lib/auth/session-user';
import { loadPublicProfile } from '@/lib/socio/perfil-publico';
import { createServiceSupabaseClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Perfil del contratista · GROWS', robots: { index: false } };

export default async function ContratistaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) notFound();
  if (!await getSessionUser()) redirect(`/auth/login?redirect=${encodeURIComponent(`/contratistas/${id}`)}` as Route);
  const profile = await loadPublicProfile(createServiceSupabaseClient(), id);
  if (!profile) notFound();
  const about = [profile.specialty, profile.place].filter(Boolean).join(' · ');

  return <main className="min-h-screen bg-[#f3f6f2] px-4 py-10 text-[#19362d]">
    <div className="mx-auto max-w-2xl space-y-5">
      <header className={`${card} flex items-center gap-4 p-6`}>
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#e5efe4]"><HardHat className="h-6 w-6" aria-hidden="true" /></span>
        <div className="min-w-0"><h1 className="break-words text-2xl font-semibold">{profile.name}</h1>{about && <p className="text-sm text-[#5c7266]">{about}</p>}</div>
      </header>
      {!profile.certified ? <section className={`${card} px-6 py-10 text-center`}>
        <h2 className="text-lg font-semibold">Todavía no tiene trabajos certificados</h2>
        <p className="mt-1 text-sm text-[#5c7266]">Cuando un estudio certifique un trabajo suyo, se va a ver acá.</p>
      </section> : <>
        <section className={`${card} p-6`} aria-label="Trabajos certificados">
          <dl className="grid gap-5 sm:grid-cols-3 [&_dd]:mt-1 [&_dd]:text-2xl [&_dd]:font-semibold [&_dt]:text-sm [&_dt]:text-[#5c7266]">
            <div><dt>Trabajos certificados</dt><dd>{profile.certified}</dd></div>
            <div><dt>Obras</dt><dd>{profile.works}</dd></div>
            <div><dt>Terminados en plazo</dt><dd>{profile.onTime ? `${profile.onTime.met} de ${profile.onTime.measured}` : 'Sin datos'}</dd></div>
          </dl>
          <p className="mt-5 text-xs text-[#5c7266]">Solo cuentan los trabajos que certificó un estudio en GROWS. El plazo se mide en los que tienen fecha prevista y fecha real.</p>
        </section>
        {profile.published.length > 0 && <section className={`${card} p-6`}>
          <h2 className="font-semibold">Obras publicadas donde trabajó</h2>
          <ul className="mt-3 divide-y divide-[#eef2ed]">{profile.published.map((work) => <li key={work.id}><Link href={`/inversores?obra=${work.id}` as Route} className="flex min-h-11 items-center text-sm font-medium hover:underline">{work.title}</Link></li>)}</ul>
        </section>}
      </>}
    </div>
  </main>;
}
