import { NextResponse } from 'next/server';
import { ObraAccessError, requireObraAccess } from '@/lib/obra-access';
import { readCanvasSnapshot } from '@/lib/canvas/canvasPersistenceServer';
import { compararOfertas, planDesdeSnapshot } from '@/lib/obras/comparar-ofertas';
import { loadProcurement, comparableQuotes } from '@/lib/obras/procurement';

export const dynamic = 'force-dynamic';
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { supabase, orgId } = await requireObraAccess(id, true);
    const [obra, procurement] = await Promise.all([
      supabase.from('obras').select('id, name, objetivo_texto, estado').eq('id', id).single(),
      loadProcurement(supabase, id),
    ]);
    if (obra.error) throw obra.error;
    const comparables = comparableQuotes(procurement.quotes);
    let comparisons = compararOfertas(comparables, procurement.tasks, null, new Map());
    if (comparables.length) {
      const socioIds = [...new Set(comparables.flatMap((group) => group.quotes.flatMap((quote) => (quote.socio_id ? [quote.socio_id] : []))))];
      const [snapshot, socios] = await Promise.all([
        readCanvasSnapshot(supabase, id, orgId),
        supabase.from('socios').select('id, nombre, email').in('id', socioIds.slice(0, 150)),
      ]);
      const nombres = new Map((socios.data ?? []).map((row) => [row.id, row.nombre?.trim() || row.email || '']));
      comparisons = compararOfertas(comparables, procurement.tasks, snapshot.error || !snapshot.data ? null : planDesdeSnapshot(snapshot.data), nombres);
    }
    return NextResponse.json({ obra: obra.data, ...procurement, comparisons },
      { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof ObraAccessError ? error.message : 'No se pudo cargar el espacio de obra.' },
      { status: error instanceof ObraAccessError ? error.status : 503 });
  }
}
