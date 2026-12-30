import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Invitación por enlace. No usa tablas: el enlace lleva la organización y el vencimiento firmados
 * por el servidor. Solo sirve para entrar a la agenda de contactos; no da permisos sobre ninguna obra.
 */
const DAYS = 14;
function sign(payload: string) {
  const secret = process.env.INVITACIONES_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Falta la clave para firmar invitaciones.');
  return createHmac('sha256', secret).update(`invitacion-contratista:${payload}`).digest('base64url');
}

export function crearInvitacion(orgId: string, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ o: orgId, v: Math.floor(now / 1000) + DAYS * 86400 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function leerInvitacion(code: string, now = Date.now()): { orgId: string } | { error: string } {
  const invalid = { error: 'El enlace no es válido. Pedile al estudio que te mande otro.' };
  const [payload, signature, extra] = code.split('.');
  if (!payload || !signature || extra !== undefined) return invalid;
  const expected = Buffer.from(sign(payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return invalid;
  try {
    const { o, v } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof o !== 'string' || typeof v !== 'number') return invalid;
    return v * 1000 < now ? { error: 'El enlace venció. Pedile al estudio que te mande otro.' } : { orgId: o };
  } catch { return invalid; }
}
