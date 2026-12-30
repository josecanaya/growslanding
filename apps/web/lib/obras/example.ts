import { composeCanvasPersisted } from '@/lib/canvas/canvasMultinivelStorage';
import { importRows } from './importPlan';
import { detectMapping, readRows } from './planilla';

/** Las mismas filas que trae la planilla modelo. Son inventadas: la obra se muestra como ejemplo. */
export const SAMPLE = [
  ['Etapa', 'Código', 'Tarea', 'Cantidad', 'Unidad', 'Precio unitario', 'Días', 'Va después de', 'Avance %', 'Ya pagado'],
  ['Preparación', '1.1', 'Limpieza y cerco de obra', 60, 'ml', 18000, 3, '', '', ''],
  ['Preparación', '1.2', 'Replanteo', 120, 'm²', 2500, 2, '1.1', '', ''],
  ['Fundaciones', '2.1', 'Excavación de bases', 24, 'm³', 32000, 4, '1.2', '', ''],
  ['Fundaciones', '2.2', 'Hormigón de fundaciones', 18, 'm³', 210000, 6, '2.1', '', ''],
  ['Estructura', '3.1', 'Paredes portantes', 190, 'm²', 38000, 15, '2.2', '', ''],
  ['Estructura', '3.2', 'Losa', 120, 'm²', 76000, 12, '3.1', '', ''],
  ['Instalaciones', '4.1', 'Instalación eléctrica', 1, 'gl', 4200000, 10, '3.2', '', ''],
  ['Instalaciones', '4.2', 'Agua y cloacas', 1, 'gl', 3600000, 8, '3.2', '', ''],
  ['Terminaciones', '5.1', 'Revoques', 380, 'm²', 14500, 14, '4.1; 4.2', '', ''],
  ['Terminaciones', '5.2', 'Pintura', 380, 'm²', 6200, 8, '5.1', '', ''],
] as (string | number)[][];

export const buildEmptySnapshot = (obraNombre: string) => composeCanvasPersisted({ obraNombre, nodes: [], edges: [], budgetGroups: [], pathIds: [], projectKind: 'obra_nueva' });

export function buildExampleSnapshot(obraNombre: string) {
  const { plan } = importRows({ nodes: [], edges: [], budgetGroups: [] }, readRows(SAMPLE, 0, detectMapping(SAMPLE[0])), { currency: 'ARS', chain: false });
  return composeCanvasPersisted({ obraNombre, ...plan, pathIds: [], projectKind: 'obra_nueva' });
}
