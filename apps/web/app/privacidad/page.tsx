import type { Metadata } from 'next';
import { TextoLegal } from '@/components/auth/TextoLegal';

export const metadata: Metadata = { title: 'Privacidad | GROWS' };

const secciones = [
  { titulo: 'Qué guardamos', texto: ['Tu nombre y correo, y el teléfono si lo cargás.', 'Lo que subís para trabajar: obras, planos, fotos, videos, presupuestos, mensajes y avances.', 'La fecha en que aceptaste los términos.'] },
  { titulo: 'Para qué', texto: ['Para que puedas ingresar, trabajar con otras personas en una obra y recibir avisos.'] },
  { titulo: 'Quién lo ve', texto: ['Las personas de las obras y organizaciones en las que participás, según su permiso.', 'Cualquiera puede ver lo que elijas publicar de una obra.'] },
  { titulo: 'Servicios que usamos', texto: ['Supabase guarda las cuentas, los datos y los archivos. Si ingresás con Google, Google nos comparte tu nombre y tu correo.', 'Si conectás una IA u otra herramienta, esa herramienta accede a lo que le autorices.'] },
  { titulo: 'En tu navegador', texto: ['Usamos cookies y datos locales para mantener tu sesión iniciada.'] },
  { titulo: 'Pendiente de definir', texto: ['Falta completar quién es el responsable legal de los datos, por cuánto tiempo se guardan y el contacto para pedir verlos, corregirlos o borrarlos.'] },
];

export default function PrivacidadPage() {
  return <TextoLegal titulo="Privacidad" secciones={secciones} otra={{ href: '/terminos', texto: 'Leer Términos' }} />;
}
