import { beforeEach, describe, expect, it, vi } from 'vitest';
import { crearInvitacion, leerInvitacion } from '@/lib/socios/invitacion-contratista';

describe('invitación por enlace', () => {
  beforeEach(() => vi.stubEnv('INVITACIONES_SECRET', 'clave-de-prueba'));
  it('vale para su organización hasta que vence', () => {
    const code = crearInvitacion('org-1', 0);
    expect(leerInvitacion(code, 1000)).toEqual({ orgId: 'org-1' });
    expect(leerInvitacion(code, 15 * 86400_000)).toHaveProperty('error');
  });
  it('no se puede cambiar la organización ni firmar con otra clave', () => {
    const [, signature] = crearInvitacion('org-1').split('.');
    const forged = Buffer.from(JSON.stringify({ o: 'org-2', v: 9e9 })).toString('base64url');
    expect(leerInvitacion(`${forged}.${signature}`)).toHaveProperty('error');
    const code = crearInvitacion('org-1');
    vi.stubEnv('INVITACIONES_SECRET', 'otra');
    expect(leerInvitacion(code)).toHaveProperty('error');
    for (const bad of ['', 'x', 'a.b.c']) expect(leerInvitacion(bad)).toHaveProperty('error');
  });
});
