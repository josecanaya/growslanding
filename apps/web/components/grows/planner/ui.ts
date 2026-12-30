import { parseNumber } from '@/lib/obras/planilla';

export const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#19362d] px-5 text-sm font-semibold text-white transition hover:bg-[#25493d] disabled:opacity-40';
export const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#d5ded4] bg-white px-4 text-sm font-medium text-[#19362d] transition hover:bg-[#f0f4ef] disabled:opacity-40';
export const input = 'w-full rounded-xl border border-[#d5ded4] bg-white px-3 py-2.5 text-sm text-[#19362d] outline-none placeholder:text-[#93a398] focus:border-[#19362d] focus:ring-2 focus:ring-[#19362d]/10 disabled:bg-[#f5f7f4]';
export const card = 'rounded-2xl border border-[#e1e8e0] bg-white';
export const money = (value: number, currency: string) => `${currency === 'ARS' ? '$' : currency} ${Math.round(value).toLocaleString('es-AR')}`;
export const days = (value: number) => `${value} ${value === 1 ? 'día' : 'días'}`;
/** Número escrito a la argentina. Vacío o inválido da null: para distinguirlos está parseNumber. */
export const toNumber = (text: string) => parseNumber(text);
export const shortDate = (date: Date) => date.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
