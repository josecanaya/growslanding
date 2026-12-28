import { describe, expect, it } from 'vitest';
import { computeGlobalTaskSchedule } from '@/components/cliente/canvas-editor/buildCronogramaItems';
import type { CanvasNode, CanvasPrecedenceEdge } from '@/lib/types/canvasMultinivel';

const node = (id: string, type: 'etapa' | 'tarea', parentId: string | null, duracionDias?: number) =>
  ({ id, type, title: id, parentId, duracionDias, position: { x: 0, y: 0 }, createdAt: '2026-01-01' }) as CanvasNode;
const edge = (sourceId: string, targetId: string) => ({ id: sourceId + targetId, sourceId, targetId, critical: false }) as CanvasPrecedenceEdge;
const etapas = ['Relevamiento', 'Interiores', 'Envolvente'].map((id) => node(id, 'etapa', null));

describe('cronograma con dependencias entre fases', () => {
  // Interiores tiene un taller en paralelo y un montaje que espera a la envolvente.
  const nodes = [...etapas, node('medir', 'tarea', 'Relevamiento', 4), node('taller', 'tarea', 'Interiores', 10),
    node('montaje', 'tarea', 'Interiores', 6), node('revoque', 'tarea', 'Envolvente', 20)];
  const edges = [edge('medir', 'taller'), edge('medir', 'revoque'), edge('taller', 'montaje'), edge('revoque', 'montaje')];

  it('respeta cada dependencia y calcula la ruta crítica de toda la obra', () => {
    const plan = computeGlobalTaskSchedule(nodes, edges);
    for (const e of edges) expect(plan.get(e.targetId)!.es).toBeGreaterThanOrEqual(plan.get(e.sourceId)!.ef);
    expect(plan.get('montaje')).toEqual({ es: 24, ef: 30, isCritical: true });
    expect(plan.get('taller')).toEqual({ es: 4, ef: 14, isCritical: false });
  });

  it('aplica a todas las tareas un vínculo entre fases completas', () => {
    const plan = computeGlobalTaskSchedule(nodes, [...edges.slice(0, 1), edge('Interiores', 'Envolvente')]);
    expect(plan.get('revoque')!.es).toBe(14);
  });

  it('conserva las fases encadenadas cuando no hay dependencias entre ellas', () => {
    const plan = computeGlobalTaskSchedule(nodes, []);
    expect(plan.get('taller')!.es).toBe(4);
    expect(plan.get('revoque')!.es).toBe(14);
  });
});
