// @vitest-environment node
import { expect, it } from 'vitest';
import { noticeLinks } from '@/lib/cliente/avisos';
import { publicProfile, type ProfileTask } from '@/lib/socio/perfil-publico';

const task = (id: string, extra: Partial<ProfileTask> = {}): ProfileTask => ({ id, obra_id: 'o1', estado: 'validada', fecha_fin_estimada: null, fecha_fin_real: null, ...extra });

it('cuenta solo trabajos certificados y mide el plazo donde hay fechas', () => {
  const profile = publicProfile({ nombre: 'Equipo Sur', especialidad: 'Albañilería' }, [
    task('1', { fecha_fin_estimada: '2026-03-10', fecha_fin_real: '2026-03-10T18:00:00Z' }),
    task('2', { obra_id: 'o2', fecha_fin_estimada: '2026-03-10', fecha_fin_real: '2026-03-12' }),
    task('3'), task('4', { estado: 'en_progreso', obra_id: 'o3' }),
  ], [{ id: 'o1', title: 'Publicada' }, { id: 'o3', title: 'Sin certificar' }]);
  expect(profile).toMatchObject({ certified: 3, works: 2, onTime: { met: 1, measured: 2 }, published: [{ id: 'o1', title: 'Publicada' }] });
});

it('sin datos no inventa y no muestra correo ni teléfono', () => {
  const profile = publicProfile({ nombre: 'juan@correo.test', apellido: '+54 9 341 555-0000', especialidad: 'Pintura' }, [], []);
  expect(profile).toEqual({ name: 'Contratista', specialty: 'Pintura', place: null, certified: 0, works: 0, onTime: null, published: [] });
});

it('los avisos enlazan solo con datos guardados', () => {
  expect(noticeLinks({ tipo: 'presupuesto' })).toEqual([]);
  expect(noticeLinks({ tipo: 'presupuesto', obra_id: 'o' }).map((link) => link.href)).toEqual(['/obras/o', '/obras/o?vista=aprobacion']);
  expect(noticeLinks({ tipo: 'avance', obra_id: 'o', tarea_id: 't' }).map((link) => link.href)).toEqual(['/obras/o', '/obras/o?vista=certificacion&tarea=t']);
});
