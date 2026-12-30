import { NextRequest, NextResponse } from 'next/server';
import { requireOrgResponsable, requireSesion, respuestaSinAcceso } from '@/lib/obra-access';
import { agendarSocioEnOrganizacion } from '@/lib/socios/agendar-socio';
import { crearInvitacion, leerInvitacion } from '@/lib/socios/invitacion-contratista';
import { listSocioRecordsForAuthUser } from '@/lib/socios/resolveSocioForAuthUser';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const fail = (error: unknown) => respuestaSinAcceso(error) ?? (console.error('[invitaciones/contratista]', error), NextResponse.json({ error: 'No pudimos completar la invitación. Probá de nuevo.' }, { status: 500 }));

/** El estudio pide un enlace para compartir. */
export async function POST(request: NextRequest) {
  try {
    const { orgId, supabase } = await requireOrgResponsable();
    const { data: org } = await supabase.from('organizations').select('name').eq('id', orgId).maybeSingle();
    return NextResponse.json({ url: new URL(`/invitacion/${crearInvitacion(orgId)}`, request.nextUrl.origin).toString(), estudio: org?.name ?? null });
  } catch (error) { return fail(error); }
}

/** El contratista acepta con su propia cuenta. */
export async function PUT(request: NextRequest) {
  try {
    const { user, supabase } = await requireSesion();
    const body = await request.json().catch(() => ({}));
    const invite = leerInvitacion(typeof body.codigo === 'string' ? body.codigo : '');
    if ('error' in invite) return NextResponse.json({ error: invite.error }, { status: 400 });
    const { data: org } = await supabase.from('organizations').select('id, name, user_id').eq('id', invite.orgId).maybeSingle();
    if (!org) return NextResponse.json({ error: 'Ese estudio ya no está en GROWS.' }, { status: 404 });
    if (org.user_id === user.id) return NextResponse.json({ error: 'Este enlace es para tus contratistas: mandáselo a ellos.' }, { status: 400 });
    const profile = (await listSocioRecordsForAuthUser(supabase, user)).find((item) => item.user_id === user.id);
    if (!profile) return NextResponse.json({ error: 'Primero elegí que trabajás en obras.', falta: 'perfil' }, { status: 409 });
    const { data: socio, error } = await (supabase as any).from('socios').select('id, org_id, nombre, email, telefono, estado, especialidad, public_codigo').eq('id', profile.id).maybeSingle();
    if (error || !socio) throw error ?? new Error('Perfil no encontrado');
    const result = await agendarSocioEnOrganizacion({ org: org as never, sourceSocio: socio, metodo: 'id_publico' });
    if (!result.success) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, estudio: org.name });
  } catch (error) { return fail(error); }
}
