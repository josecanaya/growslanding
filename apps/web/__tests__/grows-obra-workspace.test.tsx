import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ObraWorkspace from '@/components/grows/ObraWorkspace';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }), usePathname: () => '/obras/x' }));
vi.mock('@/lib/supabase/browser-client', () => ({ getBrowserSupabaseClient: () => ({ auth: { getUser: async () => ({ data: { user: { email: 'otra@example.test' } } }) } }) }));
vi.mock('@/lib/auth', () => ({ logout: vi.fn() }));

const OBRA = 'bb537714-338a-4973-99d5-08b8ceebb534';
const phase = { id: 'cn-11111111-1111-4111-8111-111111111111', parentId: null, level: 1, type: 'etapa', title: 'Fundaciones', position: { x: 0, y: 0 }, createdAt: '2026-01-01' };
const task = { ...phase, id: 'cn-22222222-2222-4222-8222-222222222222', parentId: phase.id, level: 2, type: 'tarea', title: 'Excavar', duracionDias: 4, capitalAmount: 100, capitalCurrency: 'ARS' };
let puts: any[];
let canvasStatus: number;
let putStatus: number;
let rounds: unknown[];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  puts = []; canvasStatus = 200; putStatus = 200; rounds = []; push.mockClear();
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/espacio')) return json({ tasks: [], quotes: [], comparisons: [] });
    if (url.endsWith('/estudio')) return json({ profile: null, rounds });
    if (init?.method === 'PUT') {
      if (putStatus !== 200) return json({ success: false, message: 'La obra cambió en otra sesión.' }, putStatus);
      puts.push(JSON.parse(String(init.body)));
      return json({ success: true, data: { revision: 7 + puts.length } });
    }
    return canvasStatus === 200
      ? json({ success: true, data: { nodes: [phase, task], edges: [], budgetGroups: [], obraNombre: 'Casa', projectKind: 'obra_nueva', pathIds: [], revision: 7 } })
      : json({ success: false, message: 'No autorizado' }, canvasStatus);
  }));
});
afterEach(() => vi.unstubAllGlobals());

async function addPilotes() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Agregar tarea en Fundaciones' }));
  await user.type(screen.getByLabelText('Nombre de la tarea'), 'Pilotes{Enter}');
}

describe('espacio de obra', () => {
  it('agrega una tarea en el plan y la guarda sola', async () => {
    render(<ObraWorkspace obraId={OBRA} />);
    await addPilotes();
    expect(screen.getByRole('button', { name: /^Pilotes/ })).toBeTruthy();
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 2500 });
    expect(puts[0].expectedRevision).toBe(7);
    expect(puts[0].nodes.map((node: any) => node.title)).toEqual(['Fundaciones', 'Excavar', 'Pilotes']);
    expect(await screen.findByText('Guardado')).toBeTruthy();
  });

  it('pega una lista como varias tareas y se deshace de una vez', async () => {
    render(<ObraWorkspace obraId={OBRA} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar tarea en Fundaciones' }));
    fireEvent.paste(screen.getByLabelText('Nombre de la tarea'), { clipboardData: { getData: () => '- Replanteo\n- Bases\n' } });
    expect(screen.getByRole('button', { name: /^Bases/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(screen.queryByRole('button', { name: /^(Bases|Replanteo)/ })).toBeNull();
  });

  it('avisa si otra ventana cambió la obra y no pisa ese cambio', async () => {
    putStatus = 409;
    render(<ObraWorkspace obraId={OBRA} />);
    await addPilotes();
    expect(await screen.findByRole('button', { name: 'Recargar y descartar mis cambios' }, { timeout: 2500 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Agregar tarea en/ })).toBeNull();
  });

  it('no deja editar el plan con una ronda abierta', async () => {
    rounds = [{ version: 1, goal: 100, closes: '2027-01-10' }];
    render(<ObraWorkspace obraId={OBRA} />);
    expect(await screen.findByText('El plan quedó fijo al abrir la ronda.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Agregar tarea en/ })).toBeNull();
  });

  it('explica con qué cuenta entraste si la obra es de otra', async () => {
    canvasStatus = 403;
    render(<ObraWorkspace obraId={OBRA} />);
    expect(await screen.findByText(/Entraste como otra@example.test/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar de cuenta' })).toBeTruthy();
  });
});
