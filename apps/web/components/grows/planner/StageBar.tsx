'use client';

import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { STAGES, type StageId, type StageStatus } from '@/lib/obras/planner';

export default function StageBar({ status, active, onSelect }: { status: Record<StageId, StageStatus>; active: StageId | null; onSelect: (id: StageId) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const bar = list.current;
    const item = bar?.querySelector<HTMLElement>('[aria-current="step"]');
    if (bar && item) bar.scrollLeft = item.offsetLeft - bar.clientWidth / 2 + item.clientWidth / 2;
  }, [active]);
  return <nav aria-label="Etapas de la obra">
    <ol ref={list} className="relative flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none]">
      {STAGES.map((stage, index) => {
        const { state, note } = status[stage.id];
        const selected = active === stage.id;
        return <li key={stage.id} className="min-w-[8.25rem] flex-1">
          <button type="button" onClick={() => onSelect(stage.id)} aria-current={selected ? 'step' : undefined}
            className={`flex h-full w-full flex-col gap-2 rounded-xl px-2.5 py-2.5 text-left transition ${selected ? 'bg-white shadow-sm ring-1 ring-[#d5ded4]' : 'hover:bg-white/70'}`}>
            <span className="flex w-full items-center gap-1.5">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${state === 'listo' ? 'bg-[#2f7d5b] text-white' : state === 'en_curso' ? 'bg-[#19362d] text-white' : 'border border-[#c5d1c5] text-[#6a7d71]'}`}>
                {state === 'listo' ? <Check className="h-3.5 w-3.5" aria-label="Listo" /> : index + 1}
              </span>
              <span aria-hidden className={`h-0.5 flex-1 rounded ${state === 'listo' ? 'bg-[#2f7d5b]' : 'bg-[#dbe3da]'}`} />
            </span>
            <span>
              <span className={`block text-[13px] leading-tight ${selected ? 'font-semibold' : 'font-medium'} ${state === 'no_disponible' ? 'text-[#7d8d83]' : ''}`}>{stage.label}</span>
              <span className="mt-0.5 block text-xs text-[#6a7d71]">{note}</span>
            </span>
          </button>
        </li>;
      })}
    </ol>
  </nav>;
}
