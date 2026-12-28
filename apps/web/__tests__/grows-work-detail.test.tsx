import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GrowsFeed from '@/components/grows/GrowsFeed';
import { emptyPublication, type PublicObra, type WorkPost } from '@/lib/obras/publication';
import { controlVisits, readPlanPost } from '@/lib/obras/published-plan';

const plan: WorkPost = {
  id: '11111111-1111-4111-8111-111111111111', title: '3 paquetes para cotizar', author: 'Ana', category: 'pliegos', publishedAt: '2026-12-27T20:00:00Z',
  text: 'Lo que falta terminar, en ARS:\nPT-01 · Relevamiento (4 días, ruta crítica, ARS 2.175.000)\nPT-02 · Cubierta lastrada (75 m²) (6 días, ruta crítica, ARS 1.594.000)\nPT-05 · Puertas interiores (10 días, holgura 4 d, ARS 356.000)\n\nTotal base ARS 4.125.000 · contingencia auditada ARS 200.000 · techo ARS 4.325.000.',
};
const work: PublicObra = {
  ...emptyPublication('Casa en terminación'), id: '22222222-2222-4222-8222-222222222222', visible: true, summary: 'Resumen de la obra',
  milestones: [{ title: 'V1 · Día 4 · Cotas de vanos', status: 'validado' }, { title: 'V2 · Día 40 · Acta final', status: 'pendiente' }],
  posts: [plan,
    { ...plan, id: '33333333-3333-4333-8333-333333333333', title: 'Casa en terminación', text: 'Resumen de la obra', category: 'proyecto' },
    { ...plan, id: '44444444-4444-4444-8444-444444444444', title: 'Camino crítico', text: 'Tres carriles en paralelo', category: 'planificacion' }],
};
const base = { projects: [work], unavailable: false, account: null };

describe('published work plan', () => {
  it('reads packages, slack and totals, keeping parentheses in the name', () => {
    const parsed = readPlanPost(plan)!;
    expect(parsed.packages[1]).toEqual({ code: 'PT-02', name: 'Cubierta lastrada (75 m²)', days: 6, slackDays: null, cost: 1594000 });
    expect(parsed.packages[2].slackDays).toBe(4);
    expect(parsed.totals).toEqual({ base: 4125000, contingency: 200000, ceiling: 4325000 });
  });

  it('falls back to the original text when a line is not understood', () => {
    expect(readPlanPost({ ...plan, text: plan.text.replace('6 días', 'a definir') })).toBeNull();
    expect(readPlanPost({ ...plan, text: plan.text + '\nNo incluye IVA.' })).toBeNull();
    expect(readPlanPost({ ...plan, text: 'Seis pliegos y 24 tareas.' })).toBeNull();
  });

  it('only places visits when every milestone has a day', () => {
    expect(controlVisits(work)?.map((visit) => visit.day)).toEqual([4, 40]);
    expect(controlVisits({ ...work, milestones: [...work.milestones, { title: 'Entrega', status: 'pendiente' }] })).toBeNull();
  });
});

describe('work detail', () => {
  it('shows the plan once, without repeating summary or milestones', () => {
    render(<GrowsFeed {...base} project={work} requestedObra />);
    const section = screen.getByRole('region', { name: '3 paquetes para cotizar' });
    expect(within(section).getAllByRole('listitem')).toHaveLength(3);
    expect(within(section).getByText('4 días de holgura')).toBeTruthy();
    expect(within(section).getByText('ARS 4.325.000')).toBeTruthy();
    expect(screen.getAllByText('Resumen de la obra')).toHaveLength(1);
    expect(screen.getAllByText('Cotas de vanos')).toHaveLength(1);
    expect(screen.getByText('1 de 2 validadas')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Camino crítico' })).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('keeps plain milestones and text for works without a structured plan', () => {
    const plain = { ...work, posts: [], milestones: [{ title: 'Fundaciones', status: 'pendiente' as const }] };
    render(<GrowsFeed {...base} projects={[plain]} project={plain} requestedObra />);
    expect(screen.getByRole('heading', { name: 'Hitos' })).toBeTruthy();
    expect(screen.queryByText('Paquetes de trabajo')).toBeNull();
  });

  it('summarizes the plan in the feed and links to it', () => {
    render(<GrowsFeed {...base} requestedObra={false} />);
    expect(screen.getByRole('link', { name: /Ver los 3 paquetes/ }).getAttribute('href')).toBe(`/inversores?obra=${work.id}#plan`);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
