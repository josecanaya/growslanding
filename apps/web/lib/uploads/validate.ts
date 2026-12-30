/** Controles de archivos en el servidor: el tipo se comprueba por contenido, no por el nombre. */
export const MAX_FOTO_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;

export class ArchivoInvalidoError extends Error {
  constructor(public status: 400 | 413 | 415, message: string) { super(message); }
}

const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

function tipoDeImagen(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && ascii(bytes, 1, 4) === 'PNG') return 'image/png';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'image/webp';
  if (ascii(bytes, 4, 8) === 'ftyp' && /^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(ascii(bytes, 8, 12))) return 'image/heic';
  return null;
}

/** Devuelve el dataUrl con el tipo real de la imagen. */
export function validarFoto(dataUrl: unknown): string {
  if (typeof dataUrl !== 'string' || !dataUrl) throw new ArchivoInvalidoError(400, 'Falta la foto.');
  // Base64 ocupa 4/3 del archivo: se corta antes de decodificar.
  if (dataUrl.length > Math.ceil((MAX_FOTO_BYTES * 4) / 3) + 200) throw new ArchivoInvalidoError(413, 'La foto supera los 10 MB.');
  const base64 = /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl)?.[1];
  const bytes = base64 ? Buffer.from(base64, 'base64') : null;
  const tipo = bytes ? tipoDeImagen(bytes) : null;
  if (!bytes || !tipo) throw new ArchivoInvalidoError(415, 'Subí una foto JPG, PNG, WebP o HEIC.');
  return `data:${tipo};base64,${bytes.toString('base64')}`;
}

export function validarVideo(bytes: Uint8Array): { mime: string; extension: string } {
  if (bytes.byteLength > MAX_VIDEO_BYTES) throw new ArchivoInvalidoError(413, 'El video supera los 50 MB.');
  if (ascii(bytes, 4, 8) === 'ftyp' && !tipoDeImagen(bytes)) {
    return ascii(bytes, 8, 12) === 'qt  ' ? { mime: 'video/quicktime', extension: 'mov' } : { mime: 'video/mp4', extension: 'mp4' };
  }
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return { mime: 'video/webm', extension: 'webm' };
  throw new ArchivoInvalidoError(415, 'Subí un video MP4, MOV o WebM.');
}

export function validarPdf(base64: unknown): Uint8Array {
  if (typeof base64 !== 'string' || !base64) throw new ArchivoInvalidoError(400, 'Falta el PDF.');
  if (base64.length > Math.ceil((MAX_PDF_BYTES * 4) / 3) + 200) throw new ArchivoInvalidoError(413, 'El PDF supera los 20 MB.');
  const bytes = new Uint8Array(Buffer.from(base64.replace(/^data:application\/pdf;base64,/, ''), 'base64'));
  if (ascii(bytes, 0, 5) !== '%PDF-') throw new ArchivoInvalidoError(415, 'El archivo no es un PDF.');
  return bytes;
}
