'use client';

import { SectionHeader } from '@/components/cliente/SectionHeader';
import { ChatPorObra } from '@/components/messages/ChatPorObra';

export default function ClienteMensajesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <SectionHeader eyebrow="Equipo" title="Mensajes" description="Elegí una obra y un contratista para ver la conversación." />
      <ChatPorObra role="cliente" />
    </div>
  );
}
