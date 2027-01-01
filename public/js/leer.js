// Pasa un archivo o un texto pegado a las hojas que entiende caja.js.

/** Texto separado por ; , o tabulación. Todo queda como texto: los importes los interpreta caja.js. */
export function filasDeTexto(txt) {
  txt = txt.replace(/^\uFEFF/, '');
  const conSep = txt.match(/^sep=(.)\r?\n/i);
  if (conSep) return partir(txt.slice(conSep[0].length), conSep[1]);
  let mejor = null;
  for (const sep of ['\t', ';', ',', '|']) {
    const filas = partir(txt, sep);
    const anchos = filas.filter((f) => f.length > 1).map((f) => f.length);
    if (!anchos.length) continue;
    // Gana el separador que deja más filas con la misma cantidad de columnas.
    const veces = new Map();
    anchos.forEach((a) => veces.set(a, (veces.get(a) || 0) + 1));
    const puntaje = Math.max(...veces.values());
    if (!mejor || puntaje > mejor.puntaje) mejor = { filas, puntaje };
  }
  return mejor ? mejor.filas : partir(txt, '\t');
}

function partir(txt, sep) {
  const filas = [];
  let fila = [], campo = '', dentro = false;
  const cerrarCampo = () => { fila.push(campo.trim() ? { t: 's', v: campo.trim() } : null); campo = ''; };
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (dentro) {
      if (ch === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else dentro = false; } else campo += ch;
    } else if (ch === '"' && !campo.trim()) { dentro = true; campo = ''; }
    else if (ch === sep) cerrarCampo();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && txt[i + 1] === '\n') i++;
      cerrarCampo(); filas.push(fila); fila = [];
    } else campo += ch;
  }
  if (campo || fila.length) { cerrarCampo(); filas.push(fila); }
  return filas;
}

function decodificar(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

const dd = (n) => String(n).padStart(2, '0');
const OTRA = /USD|U\$S|US\$|€|EUR|R\$|BRL/i;

const TOPE_FILAS = 50000;
const TOPE_COLUMNAS = 60;

export function hojasDeLibro(XLSX, libro) {
  return libro.SheetNames.map((nombre, k) => {
    const h = libro.Sheets[nombre];
    const filas = [];
    let cortada = false;
    if (h && h['!ref']) {
      const r = XLSX.utils.decode_range(h['!ref']);
      // Las filas se numeran como en Excel, aunque la hoja arranque más abajo.
      const finF = Math.min(r.e.r, TOPE_FILAS - 1), finC = Math.min(r.e.c, TOPE_COLUMNAS - 1);
      // El rango suele ser más grande que los datos: solo importa si quedó algo escrito afuera.
      if (finF < r.e.r || finC < r.e.c) {
        cortada = Object.keys(h).some((k) => {
          if (k[0] === '!' || !celda(XLSX, h[k])) return false;
          const d = XLSX.utils.decode_cell(k);
          return d.r > finF || d.c > finC;
        });
      }
      for (let i = 0; i <= finF; i++) {
        const fila = [];
        for (let c = 0; c <= finC; c++) fila.push(celda(XLSX, h[XLSX.utils.encode_cell({ r: i, c })]));
        filas.push(fila);
      }
    }
    return { nombre, oculta: Boolean(libro.Workbook?.Sheets?.[k]?.Hidden), cortada, filas };
  });
}

function celda(XLSX, c) {
  if (!c || c.v === undefined || c.v === null || c.t === 'z') return null;
  if (c.t === 'e') return { t: 's', v: c.w || '#ERROR' };
  if (c.t === 'b') return { t: 's', v: c.v ? 'si' : 'no' };
  if (c.t === 'n') {
    if (c.z && XLSX.SSF.is_date(c.z)) {
      const f = XLSX.SSF.parse_date_code(c.v);
      if (f && f.y > 1900) return { t: 'd', v: `${dd(f.d)}/${dd(f.m)}/${f.y}` };
    }
    return OTRA.test(c.z || '') || OTRA.test(c.w || '') ? { t: 'n', v: c.v, otra: true } : { t: 'n', v: c.v };
  }
  const v = String(c.v).trim();
  return v ? { t: 's', v } : null;
}

const LIBRO = /\.(xlsx|xlsm|xlsb|xls|ods)$/i;
const TEXTO = /\.(csv|tsv|txt)$/i;
export const TOPE = 15 * 1024 * 1024;

export async function hojasDeArchivo(archivo, traerXLSX) {
  if (archivo.size > TOPE) throw new Error('grande');
  const nombre = archivo.name.replace(/\.[^.]+$/, '');
  if (TEXTO.test(archivo.name)) {
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    return [{ nombre, filas: filasDeTexto(decodificar(bytes)) }];
  }
  if (!LIBRO.test(archivo.name)) throw new Error('formato');
  const XLSX = await traerXLSX();
  let libro;
  try {
    // raw: no convierte los textos en números por su cuenta ("1.500" no pasa a ser 1,5).
    libro = XLSX.read(new Uint8Array(await archivo.arrayBuffer()), { type: 'array', cellNF: true, raw: true });
  } catch (e) {
    throw new Error(/password|encrypt/i.test(e.message) ? 'clave' : 'roto');
  }
  return hojasDeLibro(XLSX, libro);
}
