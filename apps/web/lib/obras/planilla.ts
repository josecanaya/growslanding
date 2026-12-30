/** Lee un cómputo o presupuesto en planilla. Sin dependencias de pantalla: recibe celdas y devuelve filas. */
export const FIELDS = [
  { id: 'nombre', label: 'Tarea' }, { id: 'fase', label: 'Etapa' }, { id: 'codigo', label: 'Código' },
  { id: 'cantidad', label: 'Cantidad' }, { id: 'unidad', label: 'Unidad' }, { id: 'precio', label: 'Precio unitario' },
  { id: 'importe', label: 'Importe' }, { id: 'dias', label: 'Días' }, { id: 'previas', label: 'Va después de' },
  { id: 'avance', label: 'Avance %' }, { id: 'pagado', label: 'Ya pagado' },
] as const;
export type FieldId = typeof FIELDS[number]['id'];
export type Mapping = Partial<Record<FieldId, number>>;
export type SheetRow = {
  line: number; fase: string; codigo: string; nombre: string; cantidad: number | null; unidad: string; precio: number | null;
  importe: number | null; dias: number | null; previas: string[]; avance: number | null; pagado: number | null; problems: string[];
};
export const MAX_ROWS = 1000;

const NAMES: Record<FieldId, string[]> = {
  nombre: ['tarea', 'descripcion', 'nombre', 'actividad', 'designacion', 'concepto', 'trabajo', 'detalle', 'nombre de tarea'],
  fase: ['etapa', 'fase', 'rubro', 'capitulo'],
  codigo: ['codigo', 'cod', 'item', 'nro', 'numero', 'n°', 'nº', 'id'],
  cantidad: ['cantidad', 'cant', 'computo'],
  unidad: ['unidad', 'un', 'u', 'ud', 'um', 'unidad de medida'],
  precio: ['precio unitario', 'costo unitario', 'valor unitario', 'p unit', 'p.u', 'pu', 'precio'],
  importe: ['importe', 'subtotal', 'precio total', 'costo total', 'monto', 'total', 'costo'],
  dias: ['dias', 'duracion', 'plazo'],
  previas: ['predecesoras', 'predecesora', 'previas', 'depende de', 'despues de', 'va despues de', 'antecesora'],
  avance: ['avance', 'avance %', '% avance', 'porcentaje', 'progreso'],
  pagado: ['pagado', 'ya pagado', 'abonado'],
};
export const clean = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const text = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** Entiende 1.234,56 · 1234,5 · 12.5 · $ 10.283.852 · 1,234.56. Un punto con tres cifras detrás son miles. */
export function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  const raw = text(value).replace(/^(ars|usd|u\$s|us\$|\$)\s*/i, '').replace(/\s*%$/, '').replace(/\s/g, '');
  if (!/^\d[\d.,]*$/.test(raw)) return null;
  const comma = raw.lastIndexOf(',');
  const dot = raw.lastIndexOf('.');
  let normal = raw;
  if (comma >= 0 && dot >= 0) normal = comma > dot ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
  else if (comma >= 0) normal = raw.indexOf(',') === comma ? raw.replace(',', '.') : raw.replace(/,/g, '');
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(raw)) normal = raw.replace(/\./g, '');
  const result = Number(normal);
  return Number.isFinite(result) ? result : null;
}

function score(cell: string, field: FieldId) {
  if (!cell) return 0;
  let best = 0;
  for (const name of NAMES[field]) {
    if (cell === name) return 100 + name.length;
    if (name.length >= 4 && (cell.startsWith(`${name} `) || cell.startsWith(`${name}(`))) best = Math.max(best, 50 + name.length);
    else if (name.length >= 5 && cell.includes(name)) best = Math.max(best, 10 + name.length);
  }
  return best;
}

export function detectMapping(header: unknown[]): Mapping {
  const cells = header.map((cell) => clean(cell).replace(/\.(?=\s|$)/g, ''));
  const pairs = FIELDS.flatMap(({ id }) => cells.map((cell, column) => ({ id, column, points: score(cell, id) }))).filter((pair) => pair.points > 0)
    .sort((a, b) => b.points - a.points || a.column - b.column);
  const mapping: Mapping = {};
  const used = new Set<number>();
  for (const pair of pairs) {
    if (mapping[pair.id] !== undefined || used.has(pair.column)) continue;
    mapping[pair.id] = pair.column;
    used.add(pair.column);
  }
  // "Ítem" suele ser el código, salvo que sea la única columna con texto.
  if (mapping.nombre === undefined && mapping.codigo !== undefined && /^item/.test(cells[mapping.codigo])) {
    mapping.nombre = mapping.codigo;
    delete mapping.codigo;
  }
  return mapping;
}

/** Fila de títulos: la que más columnas reconoce entre las primeras 25. */
export function detectHeader(rows: unknown[][]): number {
  let best = 0;
  let most = 0;
  rows.slice(0, 25).forEach((row, index) => {
    const found = Object.keys(detectMapping(row ?? [])).length;
    if (found > most) { most = found; best = index; }
  });
  return best;
}

export function splitPrevious(value: unknown): string[] {
  return text(value).split(/[;,]/).map((item) => item.trim().replace(/\s*(FC|FS|CC|SS|FF|SF|CF)?\s*([+-]\s*\d+\s*\w*)?$/i, '')).filter(Boolean);
}

export function readRows(rows: unknown[][], header: number, mapping: Mapping): SheetRow[] {
  const at = (row: unknown[], field: FieldId) => (mapping[field] === undefined ? null : row[mapping[field]!]);
  const has = (value: unknown) => text(value) !== '';
  const body = rows.slice(header + 1).map((row, index) => ({ row: row ?? [], line: header + index + 2 })).filter(({ row }) => row.some(has));
  const out: SheetRow[] = [];
  let chapter = '';
  body.forEach(({ row, line }, index) => {
    const nombre = text(at(row, 'nombre')).slice(0, 160);
    const codigo = text(at(row, 'codigo')).slice(0, 40);
    if (/^(sub ?total|total|totales)\b/.test(clean(nombre)) || (!nombre && /^(sub ?total|total)/.test(clean(row.find(has))))) return;
    const loose = !has(at(row, 'cantidad')) && !has(at(row, 'precio')) && !has(at(row, 'dias'));
    const next = body[index + 1]?.row;
    const hasChildren = codigo !== '' && next != null && text(at(next, 'codigo')).startsWith(`${codigo.replace(/\.$/, '')}.`);
    // Un renglón sin cantidad, precio ni días es el título de un rubro; su importe es la suma de lo de abajo.
    if (nombre && loose && !has(at(row, 'fase')) && (!has(at(row, 'importe')) || hasChildren)) { chapter = nombre.slice(0, 120); return; }
    const problems: string[] = [];
    const number = (field: FieldId, label: string) => {
      const value = at(row, field);
      if (!has(value)) return null;
      const parsed = parseNumber(value);
      if (parsed == null) problems.push(`${label}: no entiendo “${text(value).slice(0, 30)}”`);
      return parsed;
    };
    const cantidad = number('cantidad', 'Cantidad');
    const precio = number('precio', 'Precio');
    let importe = number('importe', 'Importe');
    const dias = number('dias', 'Días');
    let avance = number('avance', 'Avance');
    const pagado = number('pagado', 'Pagado');
    if (avance != null && typeof at(row, 'avance') === 'number' && avance > 0 && avance <= 1) avance *= 100;
    if (avance != null && avance > 100) { problems.push('Avance: no puede pasar de 100'); avance = null; }
    if (cantidad != null && precio != null) {
      const total = Math.round(cantidad * precio * 100) / 100;
      if (importe != null && Math.abs(importe - total) > Math.max(1, total * 0.01)) problems.push('El importe no coincide con cantidad por precio: uso cantidad por precio');
      importe = total;
    }
    if (!nombre) problems.push('Falta el nombre de la tarea');
    out.push({
      line, fase: text(at(row, 'fase')).slice(0, 120) || chapter || 'Obra', codigo, nombre, cantidad, unidad: text(at(row, 'unidad')).slice(0, 20), precio, importe,
      dias: dias != null && dias > 0 ? Math.min(2000, Math.max(1, Math.round(dias))) : null, previas: splitPrevious(at(row, 'previas')),
      avance: avance == null ? null : Math.round(avance), pagado, problems,
    });
  });
  const codes = new Set(out.flatMap((row) => [clean(row.codigo), clean(row.nombre)]).filter(Boolean));
  for (const row of out) for (const item of row.previas) if (!codes.has(clean(item))) row.problems.push(`No encuentro la tarea previa “${item.slice(0, 30)}”`);
  return out;
}
