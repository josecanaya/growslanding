/** Versión de los textos legales que se muestran hoy. Cambiala cuando cambien los textos. */
export const TERMINOS_VERSION = 'borrador-2026-12-30';
export const LARGO_MINIMO_CLAVE = 8;

export const aceptacionDeTerminos = () => ({
  terms_accepted_at: new Date().toISOString(),
  terms_version: TERMINOS_VERSION,
});

export const correoValido = (correo: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim());

export type ErroresDeCuenta = Partial<Record<'nombre' | 'correo' | 'clave' | 'repetir' | 'terminos', string>>;

export function revisarClave(clave: string, repetir: string): ErroresDeCuenta {
  const errores: ErroresDeCuenta = {};
  if (clave.length < LARGO_MINIMO_CLAVE) errores.clave = `Usá al menos ${LARGO_MINIMO_CLAVE} caracteres.`;
  if (repetir !== clave) errores.repetir = 'Las contraseñas no coinciden.';
  return errores;
}

export function revisarRegistro(datos: { nombre: string; correo: string; clave: string; repetir: string; terminos: boolean }): ErroresDeCuenta {
  return {
    ...(datos.nombre.trim().length < 2 ? { nombre: 'Escribí tu nombre.' } : {}),
    ...(correoValido(datos.correo) ? {} : { correo: 'Revisá el correo. Ejemplo: nombre@correo.com' }),
    ...revisarClave(datos.clave, datos.repetir),
    ...(datos.terminos ? {} : { terminos: 'Para crear la cuenta tenés que aceptar los términos.' }),
  };
}

/** Traduce los errores del servicio de cuentas a algo que se pueda resolver. */
export function mensajeDeAuth(error: unknown, siNo: string): string {
  const { message = '', status } = (error ?? {}) as { message?: string; status?: number };
  const texto = message.toLowerCase();
  if (status === 429 || /rate limit|too many|security purposes/.test(texto)) return 'Hubo muchos intentos seguidos. Esperá unos minutos y probá de nuevo.';
  if (texto.includes('invalid login credentials')) return 'El correo o la contraseña no coinciden.';
  if (texto.includes('email not confirmed')) return 'Falta confirmar tu correo. Buscá el mensaje que te mandamos o registrate de nuevo para recibir otro.';
  if (texto.includes('already registered')) return 'Ese correo ya tiene una cuenta. Ingresá o recuperá tu contraseña.';
  if (/should be different|same.*password/.test(texto)) return 'Elegí una contraseña distinta de la anterior.';
  if (texto.includes('password')) return 'Esa contraseña es muy débil. Probá con una más larga, con letras y números.';
  if (/email.*invalid|invalid.*email/.test(texto)) return 'Ese correo no es válido.';
  if (/signups? not allowed|signup.*disabled/.test(texto)) return 'Por ahora no se pueden crear cuentas nuevas.';
  if (/fetch|network/.test(texto)) return 'No hay conexión. Revisá internet y probá de nuevo.';
  return siNo;
}
