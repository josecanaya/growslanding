import { motivoNoAdjudicable, plazoOfertado, volcarAdjudicacionesAlPlan, type Adjudicacion, type ResultadoPlan } from '@/lib/obras/adjudicacion';
import { avisarSocio } from '@/lib/services/aviso-socio';
import { sincronizarTareaTrasPresupuestoAprobado } from '@/lib/services/sync-tarea-presupuesto-aprobado.service';

export type AprobarPresupuestoResult =
  | { ok: true; orgId: string; obraId: string; adjudicacion: Adjudicacion | null }
  | { ok: false; error: string; httpStatus?: number };

/**
 * Aprueba un presupuesto (tareas_presupuestos) como titular de la org de la tarea.
 */
async function aprobarPresupuesto(
  supabaseAny: any,
  user: { id: string; email?: string | null },
  presupuestoId: string,
): Promise<AprobarPresupuestoResult> {
  const { data: presupRow, error: presupErr } = await supabaseAny
    .from('tareas_presupuestos')
    .select(
      `
        id,
        tarea_id,
        socio_id,
        estado,
        monto,
        moneda,
        notas,
        dias_reales,
        tareas!inner (
          id,
          title,
          org_id,
          obra_id,
          canvas_node_id
        )
      `,
    )
    .eq('id', presupuestoId)
    .maybeSingle();

  if (presupErr || !presupRow) {
    return {
      ok: false,
      error: presupErr?.message ?? 'Presupuesto no encontrado',
      httpStatus: 404,
    };
  }

  const tarea = presupRow.tareas as {
    id: string;
    title: string | null;
    org_id: string;
    obra_id: string | null;
    canvas_node_id: string | null;
  };
  const orgId = tarea.org_id;
  const obraId = tarea.obra_id;

  const { data: orgRow, error: orgErr } = await supabaseAny
    .from('organizations')
    .select('user_id')
    .eq('id', orgId)
    .maybeSingle();

  if (orgErr || !orgRow || orgRow.user_id !== user.id) {
    return {
      ok: false,
      error: 'No tenés permiso para aprobar presupuestos de esta organización',
      httpStatus: 403,
    };
  }

  const motivo = motivoNoAdjudicable(presupRow);
  if (motivo) return { ok: false, error: motivo, httpStatus: 409 };

  const socioId = presupRow.socio_id as string | null;
  if (!socioId || !presupRow.tarea_id || !obraId) {
    return { ok: false, error: 'Datos incompletos en el presupuesto', httpStatus: 400 };
  }

  let { data: socioData, error: socioError } = await supabaseAny
    .from('socios')
    .select('id, nombre, email, org_id')
    .eq('id', socioId)
    .eq('org_id', orgId)
    .maybeSingle();

  if (socioError) {
    return { ok: false, error: socioError.message ?? 'Error al cargar el socio', httpStatus: 500 };
  }

  if (!socioData) {
    const fb = await supabaseAny
      .from('socios')
      .select('id, nombre, email, org_id')
      .eq('id', socioId)
      .maybeSingle();
    if (fb.error) {
      return { ok: false, error: fb.error.message ?? 'Error al cargar el socio', httpStatus: 500 };
    }
    socioData = fb.data;
  }

  if (!socioData) {
    return { ok: false, error: 'Socio no encontrado para este presupuesto', httpStatus: 404 };
  }

  // Solo pasa si nadie la respondió ni la cambió mientras tanto.
  const { data: actualizados, error: updatePresupuestoError } = await supabaseAny
    .from('tareas_presupuestos')
    .update({
      estado: 'APROBADO',
      updated_at: new Date().toISOString(),
    })
    .eq('id', presupuestoId)
    .eq('estado', presupRow.estado)
    .eq('monto', presupRow.monto)
    .select('id');

  if (updatePresupuestoError) {
    return { ok: false, error: updatePresupuestoError.message, httpStatus: 500 };
  }
  if (!actualizados?.length) {
    return { ok: false, error: 'La oferta cambió recién. Recargá antes de adjudicar.', httpStatus: 409 };
  }

  const syncTarea = await sincronizarTareaTrasPresupuestoAprobado(supabaseAny, {
    tareaId: tarea.id,
    socioId,
  });

  if (!syncTarea.ok) {
    return { ok: false, error: syncTarea.error, httpStatus: 500 };
  }

  await supabaseAny
    .from('tareas_presupuestos')
    .update({
      estado: 'RECHAZADO',
      updated_at: new Date().toISOString(),
    })
    .eq('tarea_id', presupRow.tarea_id)
    .neq('socio_id', socioId);

  const { error: eventoError } = await supabaseAny.from('eventos').insert({
    tarea_id: tarea.id,
    org_id: orgId,
    obra_id: obraId,
    actor_name: user.email ?? 'Sistema',
    actor_role: 'Cliente',
    actor_method: 'login',
    notas: `Tarea asignada a ${socioData.nombre ?? 'socio'} (presupuesto aprobado)`,
    checklist: null,
    has_nc: false,
    nuevo_estado: 'pendiente' as const,
    snapshot_json: null,
    created_at: new Date().toISOString(),
  });

  if (eventoError) {
    console.warn('[aprobarPresupuestoCliente] evento:', eventoError);
  }

  await avisarSocio(supabaseAny, {
    orgId, obraId, tareaId: tarea.id, remitenteId: user.id, socioId, tipo: 'presupuesto_aprobado', titulo: 'Presupuesto aprobado',
    mensaje: `Tu presupuesto para la tarea «${tarea.title ?? 'Tarea'}» fue aprobado y la tarea te quedó asignada.`,
  });

  return {
    ok: true, orgId, obraId,
    adjudicacion: tarea.canvas_node_id ? {
      nodeId: tarea.canvas_node_id, presupuestoId, socioId, monto: Number(presupRow.monto), moneda: presupRow.moneda ?? null,
      dias: plazoOfertado(presupRow.notas, presupRow.dias_reales), titulo: tarea.title,
    } : null,
  };
}

export type ResultadoAdjudicacion = {
  aprobados: string[];
  omitidos: { id: string; error: string; httpStatus: number }[];
  avisos: string[];
  plan: ResultadoPlan['estado'];
};

/** Única entrada para adjudicar: aprueba las ofertas y lleva precio y plazo al plan. */
export async function adjudicarPresupuestos(db: any, user: { id: string; email?: string | null }, ids: string[]): Promise<ResultadoAdjudicacion> {
  const resultado: ResultadoAdjudicacion = { aprobados: [], omitidos: [], avisos: [], plan: 'sin_cambios' };
  const obras = new Map<string, { orgId: string; ofertas: Adjudicacion[] }>();
  for (const id of new Set(ids)) {
    const result = await aprobarPresupuesto(db, user, id);
    if (!result.ok) { resultado.omitidos.push({ id, error: result.error, httpStatus: result.httpStatus ?? 400 }); continue; }
    resultado.aprobados.push(id);
    if (!result.adjudicacion) continue;
    const obra = obras.get(result.obraId) ?? { orgId: result.orgId, ofertas: [] };
    obra.ofertas.push(result.adjudicacion);
    obras.set(result.obraId, obra);
  }
  for (const [obraId, { orgId, ofertas }] of obras) {
    const plan = await volcarAdjudicacionesAlPlan(db, obraId, orgId, ofertas);
    resultado.avisos.push(...plan.avisos);
    if (resultado.plan !== 'error') resultado.plan = plan.estado;
  }
  return resultado;
}
