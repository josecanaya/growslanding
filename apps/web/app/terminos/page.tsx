import type { Metadata } from 'next';
import { TextoLegal } from '@/components/auth/TextoLegal';

export const metadata: Metadata = { title: 'Términos | GROWS' };

const secciones = [
  { titulo: 'Qué es GROWS', texto: ['Una herramienta para planificar obras, pedir y comparar precios, y registrar avances.', 'GROWS no construye, no dirige obras y no reemplaza a los profesionales responsables.'] },
  { titulo: 'Tu cuenta', texto: ['Usá datos verdaderos y no compartas tu contraseña. Sos responsable de lo que se hace con tu cuenta.'] },
  { titulo: 'Lo que cargás', texto: ['Los planos, fotos, precios y textos siguen siendo tuyos. Cargá solo lo que tengas derecho a usar.', 'Si publicás una obra, los datos que elijas mostrar los puede ver cualquiera.'] },
  { titulo: 'Acuerdos entre personas', texto: ['Los precios, plazos y contratos los acuerdan las partes. Revisá cada dato antes de decidir: los cálculos dependen de lo que se carga.'] },
  { titulo: 'Inversiones y pagos', texto: ['Las simulaciones y las rondas marcadas como "Ensayo" son de prueba. No son una oferta de inversión ni una promesa de ganancia.', 'Los saldos que ves en GROWS son un registro interno. No equivalen a dinero depositado.'] },
  { titulo: 'Pendiente de definir', texto: ['Falta completar quién es el titular legal del servicio, los datos de contacto, la ley aplicable y cómo se resuelven los reclamos.'] },
];

export default function TerminosPage() {
  return <TextoLegal titulo="Términos de uso" secciones={secciones} otra={{ href: '/privacidad', texto: 'Leer Privacidad' }} />;
}
