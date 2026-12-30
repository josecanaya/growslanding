import { readCanvasSnapshot } from '@/lib/canvas/canvasPersistenceServer';

/** Plazo ofertado. El contratista lo guarda en las notas; la columna puede traer el plazo pedido. */
export function plazoOfertado(notas: unknown, columna?: number | null): number | null {
  let value: unknown = null;
  try {
    const parsed = typeof notas === 'string' ? JSON.parse(notas) : notas;
    if (parsed && typeof parsed === 'object') value = (parsed as Record<string, unknown>).dias_reales;
  } catch { /* notas de texto libre */ }
  const dias = Number(value ?? columna);
  return Number.isFinite(dias) && dias > 0 ? Math.ceil(dias) : null;
}

/** Texto para mostrar de las notas, sin el JSON interno. */
export function observacionDe(notas: string | null | undefined): string | null {
  if (!notas) return null;
  try {
    const parsed = JSON.parse(notas);
    if (parsed && typeof parsed === 'object') return typeof parsed.observacion === 'string' && parsed.observacion.trim() ? parsed.observacion.trim() : null;
  } catch { /* texto libre */ }
  return notas;
}

export function motivoNoAdjudicable(oferta: { estado?: string | null; monto?: number | string | null }): string | null {
  if (String(oferta.estado ?? '').toUpperCase() !== 'ENVIADO') return 'Esta oferta todavía no fue enviada o ya fue respondida.';
  const monto = Number(oferta.monto);
  return Number.isFinite(monto) && monto > 0 ? null : 'Esta oferta no tiene precio.';
}

export type Adjudicacion = { nodeId: string; presupuestoId: string; socioId: string; monto: number; moneda: string | null; dias: number | null; titulo?: string | null };
type NodeRow = { id: string; planned_duration_days?: number | null; capital_amount?: number | null; capital_currency?: string | null; metadata?: Record<string, any> | null };

/** Lleva precio y plazo adjudicados al nodo. El plan original se guarda una sola vez. */
export function aplicarAdjudicacion<T extends NodeRow>(node: T, oferta: Adjudicacion, monedaPlan: string | null, at: string): { node: T; aviso: string | null } {
  const metadata = node.metadata ?? {};
  const moneda = oferta.moneda?.toUpperCase() ?? null;
  const esperada = (node.capital_currency ?? monedaPlan ?? moneda)?.toUpperCase() ?? null;
  const misma = moneda != null && moneda === esperada;
  const cantidad = Number(metadata.cantidad);
  const conUnitario = misma && metadata.precioUnitario != null && Number.isFinite(cantidad) && cantidad > 0;
  return {
    node: {
      ...node,
      planned_duration_days: oferta.dias ?? node.planned_duration_days ?? null,
      ...(misma ? { capital_amount: oferta.monto, capital_currency: moneda } : {}),
      metadata: {
        ...metadata,
        ...(conUnitario ? { precioUnitario: Math.round((oferta.monto / cantidad) * 100) / 100 } : {}),
        plan_original: metadata.plan_original ?? {
          capital_amount: node.capital_amount ?? null, capital_currency: node.capital_currency ?? null,
          planned_duration_days: node.planned_duration_days ?? null, precioUnitario: metadata.precioUnitario ?? null, guardado_at: at,
        },
        adjudicacion: { presupuesto_id: oferta.presupuestoId, socio_id: oferta.socioId, monto: oferta.monto, moneda, dias: oferta.dias, at },
      },
    },
    aviso: misma ? null : `«${oferta.titulo ?? 'La tarea'}» se cotizó en ${moneda ?? 'una moneda sin informar'} y el plan está en ${esperada ?? 'otra moneda'}: el costo del plan no cambió.`,
  };
}

export type ResultadoPlan = { estado: 'actualizado' | 'fijo' | 'sin_cambios' | 'error'; avisos: string[] };

/** Guarda todas las adjudicaciones de una obra en una sola revisión del plan. */
export async function volcarAdjudicacionesAlPlan(db: any, obraId: string, orgId: string, ofertas: Adjudicacion[]): Promise<ResultadoPlan> {
  if (!ofertas.length) return { estado: 'sin_cambios', avisos: [] };
  for (let intento = 0; intento < 3; intento += 1) {
    const read = await readCanvasSnapshot(db, obraId, orgId);
    if (read.error || !read.data) break;
    const snapshot = read.data as any;
    const porNodo = new Map(ofertas.map((oferta) => [oferta.nodeId, oferta]));
    const monedaPlan = snapshot.nodes.find((node: any) => node.type === 'tarea' && node.capital_amount != null && node.capital_currency)?.capital_currency ?? null;
    const at = new Date().toISOString();
    const avisos: string[] = [];
    let cambios = 0;
    const nodes = snapshot.nodes.map((node: any) => {
      const oferta = porNodo.get(node.id);
      if (!oferta) return node;
      cambios += 1;
      const result = aplicarAdjudicacion(node, oferta, monedaPlan, at);
      if (result.aviso) avisos.push(result.aviso);
      return result.node;
    });
    if (!cambios) return { estado: 'sin_cambios', avisos: ['La adjudicación quedó hecha, pero esas tareas ya no están en el plan.'] };
    const saved = await db.rpc('save_canvas_snapshot', {
      p_obra_id: obraId, p_org_id: orgId, p_expected_revision: snapshot.revision,
      p_snapshot: { obrasPatch: {}, nodes, edges: snapshot.edges, budgetGroups: snapshot.budgetGroups, checklistItems: snapshot.checklistItems, budgetGroupTasks: snapshot.budgetGroupTasks },
    });
    if (!saved.error) return { estado: 'actualizado', avisos };
    if (saved.error.code === '40001') continue;
    if (saved.error.code === '23514') return { estado: 'fijo', avisos: ['La oferta quedó adjudicada. El plan no cambió porque quedó fijo al abrir la ronda: cargá la diferencia como adicional.'] };
    console.error('[volcarAdjudicacionesAlPlan]', saved.error);
    break;
  }
  return { estado: 'error', avisos: ['La oferta quedó adjudicada, pero no pudimos actualizar el plan. Cargá el precio y el plazo a mano.'] };
}
