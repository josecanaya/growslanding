export const FILE_ACCEPT = '.pdf,.dwg,.dxf,.ifc,.png,.jpg,.jpeg,.webp,.xlsx,.csv,.docx,.txt,.md';
export const FILE_HELP = 'PDF, DWG, IFC, fotos, Excel o Word, hasta 20 MB cada uno';

/** Sube un archivo a la obra avisando el progreso (0 a 100). */
export async function uploadToObra(obraId: string, file: File, onProgress: (percent: number) => void) {
  const call = async (method: 'POST' | 'PUT', body: object) => {
    const response = await fetch('/api/legajo/documentos/subida', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error ?? 'No se pudo subir el archivo.');
    return result;
  };
  const { url, path } = await call('POST', { obraId, nombre: file.name, bytes: file.size });
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100)); };
    request.onload = () => (request.status < 300 ? resolve() : reject(new Error('No se pudo subir el archivo.')));
    request.onerror = () => reject(new Error('Se cortó la conexión. Probá de nuevo.'));
    request.send(file);
  });
  await call('PUT', { obraId, nombre: file.name, path });
}
