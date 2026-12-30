/** A dónde lleva cada aviso del contratista. */
export function enlaceAvisoSocio(aviso: { tipo?: string | null; obra_id?: string | null }): string | undefined {
  const tipo = String(aviso.tipo ?? '').toLowerCase();
  if (tipo.startsWith('bloque_')) return '/socio/ahora';
  if (!aviso.obra_id) return undefined;
  return tipo === 'chat' ? '/socio/mensajes' : `/socio/presupuestos?obra_id=${encodeURIComponent(aviso.obra_id)}`;
}
