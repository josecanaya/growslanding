import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';

import type { Database } from '@/lib/types/supabase.gen';
import { profileRoles } from '@/lib/auth/profile-roles';
import type { UserRole } from '@/lib/roles';
import { createServiceSupabaseClient } from '@/lib/supabase-server';

export type ClienteWalletAuthContext = {
  userId: string;
  email: string | null;
  orgId: string;
  role: UserRole;
};

export async function requireClienteWalletAuth(): Promise<ClienteWalletAuthContext> {
  const cookieStore = await cookies();
  const supabaseAuth = createRouteHandlerClient<Database>({ cookies: () => cookieStore as any });
  const {
    data: { user },
    error: authError,
  } = await supabaseAuth.auth.getUser();

  if (authError || !user) {
    throw new Error('NO_AUTENTICADO');
  }

  // El perfil (`user_metadata`) lo edita la propia cuenta: el rol sale solo de lo que asigna el servidor.
  const roles = profileRoles({ app_metadata: user.app_metadata });
  const role: UserRole | null = roles.includes('ADMIN') ? 'ADMIN' : roles.includes('CLIENTE_TECNICO') ? 'CLIENTE_TECNICO' : null;
  if (!role) {
    throw new Error('FORBIDDEN_ROLE');
  }

  // La organización es la que tiene a esta cuenta como dueña en la base.
  const { data: ownerOrg } = await (createServiceSupabaseClient() as any)
    .from('organizations')
    .select('id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  const orgId: string | null = ownerOrg?.id ?? null;

  if (!orgId) {
    throw new Error('ORG_NO_ENCONTRADA');
  }

  return {
    userId: user.id,
    email: user.email ?? null,
    orgId,
    role,
  };
}

export function statusFromClienteWalletAuthError(error: unknown): number {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg === 'NO_AUTENTICADO') return 401;
  if (msg === 'FORBIDDEN_ROLE') return 403;
  if (msg === 'ORG_NO_ENCONTRADA') return 404;
  return 500;
}
