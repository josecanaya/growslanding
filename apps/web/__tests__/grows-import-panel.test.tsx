import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ImportPanel from '@/components/grows/planner/ImportPanel';
import NodePanel from '@/components/grows/planner/NodePanel';
import { SAMPLE, buildExampleSnapshot } from '@/lib/obras/example';
import { viewPlan, type Plan } from '@/lib/obras/planner';

const empty: Plan = { nodes: [], edges: [], budgetGroups: [] };
const csv = (text: string, name = 'obra.csv') => {
  const file = new File([text], name);
  Object.defineProperty(file, 'arrayBuffer', { value: async () => new TextEncoder().encode(text).buffer });
  return file;
};

describe('importar planilla', () => {
  it('muestra la vista previa, deja corregir y recién ahí suma al plan', async () => {
    const onImport = vi.fn();
    render(<ImportPanel plan={empty} file={csv('Etapa;Tarea;Cantidad;Unidad;Precio unitario;Días\nBases;Excavar;10;m3;1.500,50;4\nBases;Hormigón;mucho;m3;200;6\n')} editable onImport={onImport} onClose={() => {}} />);
    expect(await screen.findByText(/no entiendo “mucho”/)).toBeTruthy();
    expect(onImport).not.toHaveBeenCalled();
    const field = screen.getByLabelText('Cantidad, fila 3');
    fireEvent.change(field, { target: { value: '5' } });
    fireEvent.blur(field);
    await waitFor(() => expect(screen.getByText('$ 16.005')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Sumar 2 tareas al plan' }));
    expect(viewPlan(onImport.mock.calls[0][0])).toMatchObject({ tasks: 2, cost: 16005, days: 10, currency: 'ARS' });
  });

  it('rechaza un archivo que no es planilla y ofrece otro', async () => {
    render(<ImportPanel plan={empty} file={csv('x', 'plano.pdf')} editable onImport={vi.fn()} onClose={() => {}} />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/no es una planilla/);
    expect(screen.getByLabelText('Elegir planilla')).toBeTruthy();
  });

  it('la obra de ejemplo usa las filas de la planilla modelo', () => {
    const view = viewPlan(buildExampleSnapshot('Obra de ejemplo'));
    expect(view.tasks).toBe(SAMPLE.length - 1);
    expect(view.cost).toBeGreaterThan(0);
  });

  it('un número mal escrito se avisa al lado y no borra el costo', () => {
    const plan = buildExampleSnapshot('x');
    const node = plan.nodes.find((item) => item.type === 'tarea')!;
    const onChange = vi.fn();
    render(<NodePanel plan={plan} node={node} currency="ARS" editable published={false} onChange={onChange} onMove={vi.fn()} onRemove={vi.fn()} onClose={() => {}} onAddPrevious={vi.fn()} onRemovePrevious={vi.fn()} onSelect={vi.fn()} />);
    const cost = screen.getByLabelText('Costo (ARS)');
    fireEvent.change(cost, { target: { value: 'mil' } });
    fireEvent.blur(cost);
    expect(screen.getByText(/Escribí un número/)).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '70,5' } });
    fireEvent.blur(screen.getByLabelText('Cantidad'));
    expect(onChange).toHaveBeenCalledWith({ cantidad: 70.5 });
  });
});
