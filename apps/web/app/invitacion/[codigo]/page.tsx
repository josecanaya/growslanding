import { createServiceSupabaseClient } from '@/lib/supabase-server';
import { leerInvitacion } from '@/lib/socios/invitacion-contratista';
import AcceptInvitation from '@/components/grows/AcceptInvitation';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Invitación · GROWS', robots: { index: false } };

export default async function InvitacionPage({ params }: { params: Promise<{ codigo: string }> }) {
  const codigo = decodeURIComponent((await params).codigo);
  const invite = leerInvitacion(codigo);
  let studio: string | null = null;
  if (!('error' in invite)) {
    const { data } = await createServiceSupabaseClient().from('organizations').select('name').eq('id', invite.orgId).maybeSingle();
    studio = data?.name ?? null;
  }
  return <main className="grid min-h-screen place-items-center bg-[#f3f6f2] p-4"><AcceptInvitation codigo={codigo} studio={studio} problem={'error' in invite ? invite.error : studio ? null : 'Ese estudio ya no está en GROWS.'} /></main>;
}
