/** Abre la planilla en el navegador. La librería se carga recién al usarla. */
export async function readSheet(file: File): Promise<{ sheets: { name: string; rows: unknown[][] }[] }> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  let book;
  if (/\.(csv|txt|tsv)$/i.test(file.name)) {
    let content: string;
    try { content = new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { content = new TextDecoder('windows-1252').decode(buffer); }
    // `raw` deja los números como están escritos, para leerlos a la argentina.
    book = XLSX.read(content, { type: 'string', raw: true });
  } else book = XLSX.read(buffer, { type: 'array' });
  return { sheets: book.SheetNames.map((name) => ({ name, rows: XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, blankrows: true, defval: null }) })).filter((sheet) => sheet.rows.length) };
}

/** Archivo elegido al crear la obra: se abre apenas entra a su plan. */
let pending: { obraId: string; file: File } | null = null;
export const keepForObra = (obraId: string, file: File) => { pending = { obraId, file }; };
export function takeForObra(obraId: string) {
  if (pending?.obraId !== obraId) return null;
  const { file } = pending;
  pending = null;
  return file;
}
export const isSheet = (name: string) => /\.(xlsx|xls|csv)$/i.test(name);
