/** Aviso en la plataforma. No corta la operación principal: devuelve si se pudo guardar. */
export async function avisarSocio(db: any, aviso: {
  orgId: string; obraId: string | null; tareaId?: string | null; remitenteId: string; socioId: string; tipo: string; titulo: string; mensaje: string;
}): Promise<boolean> {
  const base = {
    org_id: aviso.orgId, obra_id: aviso.obraId, tarea_id: aviso.tareaId ?? null, socio_id: aviso.socioId,
    tipo: aviso.tipo, titulo: aviso.titulo, mensaje: aviso.mensaje, leida: false, created_at: new Date().toISOString(),
  };
  let { error } = await db.from('notificaciones').insert({ ...base, remitente_id: aviso.remitenteId, destinatario_id: aviso.socioId });
  // Bases viejas sin remitente ni destinatario.
  if (error && (error.code === '42703' || /destinatario_id|remitente_id/.test(String(error.message)))) {
    ({ error } = await db.from('notificaciones').insert(base));
  }
  if (error) console.error('[avisarSocio]', error);
  return !error;
}
