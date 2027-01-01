// Lector de planillas de caja. Funciones puras: no tocan la pantalla ni la red.
//
// Entrada: hojas = [{ nombre, oculta, filas: Celda[][] }]
//   Celda = null | { t:'n', v:number, otra?:true } | { t:'d', v:'dd/mm/aaaa' } | { t:'s', v:string }
// Regla de oro: si no se sabe si un renglón entró o salió, no se adivina. Queda como duda.

const sinTildes = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const norm = (v) =>
  sinTildes(String(v ?? '')).toLowerCase().replace(/[^a-z0-9$%+/]+/g, ' ').trim();

// ---------------------------------------------------------------- importes

const OTRA_MONEDA = /u\$[sd]|us\$|\busd\b|d[oó]lar|€|\beur(os?)?\b|(?<!a)r\$|\bbrl\b|\breales\b/i;

function leerDigitos(s) {
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return null;
  const punto = s.lastIndexOf('.');
  const coma = s.lastIndexOf(',');
  if (punto < 0 && coma < 0) return Number(s);
  // Con los dos signos, el último separa los decimales.
  if (punto >= 0 && coma >= 0) {
    const dec = punto > coma ? '.' : ',';
    const mil = dec === '.' ? ',' : '.';
    const [entero, decimales, sobra] = s.split(dec);
    if (sobra !== undefined || !/^\d*$/.test(decimales)) return null;
    if (!new RegExp(`^\\d{1,3}(\\${mil}\\d{3})+$`).test(entero)) return null;
    return Number(entero.split(mil).join('') + '.' + (decimales || '0'));
  }
  const sep = punto >= 0 ? '.' : ',';
  const partes = s.split(sep);
  if (partes.length > 2) {
    return new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(s) ? Number(partes.join('')) : null;
  }
  // Un solo signo y tres cifras detrás: son miles ("1.500"), salvo "0,500".
  const [a, b] = partes;
  if (b.length === 3 && a.length >= 1 && a.length <= 3 && !/^0/.test(a)) return Number(a + b);
  return Number((a || '0') + '.' + (b || '0'));
}

/** Devuelve { tipo: 'ok', v } | { tipo: 'vacio' | 'otra' | 'no' } */
export function leerMonto(celda) {
  if (!celda) return { tipo: 'vacio' };
  if (celda.t === 'n') return celda.otra ? { tipo: 'otra' } : { tipo: 'ok', v: celda.v };
  if (celda.t === 'd') return { tipo: 'no' };
  let s = String(celda.v).replace(/\s+/g, ' ').trim().toLowerCase().replace(/[−–—]/g, '-');
  if (!s || /^[-.x/]+$/.test(s)) return { tipo: 'vacio' };
  if (OTRA_MONEDA.test(s)) return { tipo: /\d/.test(s) ? 'otra' : 'no' };
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/\bars\b|ar\$|\bpesos?\b|\$/g, ' ').trim();
  s = s.replace(/[.,]-+$/, '');                       // "1.500.-"
  if (/^-/.test(s)) { neg = true; s = s.slice(1); } else if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
  s = s.replace(/^\+/, '').trim();
  let por = 1;
  const sufijo = s.match(/\s?(mil|k|lucas?|millon(?:es)?|millón|palos?)$/);
  if (sufijo) {
    por = /^(mil|k|luca)/.test(sufijo[1]) && !/^mill/.test(sufijo[1]) ? 1e3 : 1e6;
    s = s.slice(0, sufijo.index).trim();
  }
  if (/\d \d/.test(s)) {
    if (!/^\d{1,3}( \d{3})+([.,]\d{1,2})?$/.test(s)) return { tipo: 'no' };
    s = s.replace(/ /g, '');
  }
  const v = leerDigitos(s);
  if (v === null || !Number.isFinite(v)) return { tipo: 'no' };
  return { tipo: 'ok', v: (neg ? -1 : 1) * v * por };
}

// ---------------------------------------------------------------- fechas

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dd = (n) => String(n).padStart(2, '0');

export function leerFecha(celda) {
  if (!celda) return null;
  if (celda.t === 'd') return celda.v;
  if (celda.t !== 's') return null;
  const s = sinTildes(String(celda.v)).toLowerCase().trim()
    .replace(/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo|lun|mar|mie|jue|vie|sab|dom)[.,]?\s+(?=\d)/, '');
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ t].*)?$/);
  if (m) return armarFecha(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2}|\d{4}))?(?:\s+\d{1,2}:\d{2}.*)?$/);
  if (m) return armarFecha(+m[1], +m[2], m[3] ? +m[3] : null);
  m = s.match(/^(\d{1,2})(?:\s+de)?[\s\-/]+([a-z]{3,10})\.?(?:(?:\s+de[l]?)?[\s\-/]+(\d{2}|\d{4}))?$/);
  if (m) {
    const mes = MESES.indexOf(m[2].slice(0, 3).replace('set', 'sep'));
    if (mes >= 0) return armarFecha(+m[1], mes + 1, m[3] ? +m[3] : null);
  }
  return null;
}

function armarFecha(d, m, a) {
  if (d < 1 || d > 31 || m < 1 || m > 12) return null;
  if (a === null) return `${dd(d)}/${dd(m)}`;
  return `${dd(d)}/${dd(m)}/${a < 100 ? 2000 + a : a}`;
}

// ---------------------------------------------------------------- palabras

const ENTRA = /\b(ingresos?|ingresa|ingreso|entradas?|entra|entro|cobros?|cobrado|cobranzas?|ventas?|vendido|haber|creditos?|recibido|depositos?|facturacion|recaudacion|recaudado)\b/;
const SALE = /\b(egresos?|salidas?|sale|salio|gastos?|gastado|pagos?|pagado|compras?|debe|debitos?|costos?|retiros?|extracciones|extraccion)\b/;
const MEDIO = /\b(efectivo|transferencias?|transf|tarjetas?|mercadopago|mp|qr|posnet)\b/;
const DESC = /\b(descripcion|conceptos?|detalles?|motivo|clientes?|proveedor(es)?|productos?|items?|nombre|observacion(es)?|obs|notas?|rubro|categoria|comentarios?|servicio|quien|asunto|referencia|articulo)\b/;
const OTRO_DATO = /\b(nro|numero|n|no|factura|comprobante|remito|cuit|dni|tel|telefono|celular|codigo|cod|id|cant|cantidad|unidades|kg|kilos|descuento|stock|unitario|unit|ganancia|utilidad|margen|cotizacion|horas?)\b|%/;

const ES_MES = /^(ene(ro)?|feb(rero)?|mar(zo)?|abr(il)?|may(o)?|jun(io)?|jul(io)?|ago(sto)?|sep(tiembre)?|set(iembre)?|oct(ubre)?|nov(iembre)?|dic(iembre)?)( (de )?(\d{2}|\d{4}))?$/;

const limpiarTitulo = (v) => norm(v)
  .replace(/\bmercado pago\b/g, 'mercadopago')
  .replace(/\btarjeta (de )?(credito|debito)\b/g, 'tarjeta');

/** Qué dato guarda una columna, según su título. */
function rolDeTitulo(v) {
  const n = limpiarTitulo(v);
  if (!n || n.length > 40) return null;
  const e = ENTRA.test(n), s = SALE.test(n), total = /\btotal(es)?\b/.test(n);
  if (OTRA_MONEDA.test(n) || /\bdolares\b/.test(n)) return { rol: 'otra' };
  if (/\b(fecha|fec|dia|date)\b/.test(n)) return { rol: 'fecha' };
  if (/\b(forma|medio|metodo|modo)( de)? (pago|cobro)\b/.test(n)) return { rol: 'nada' };
  if (e && s) return { rol: 'tipo' };
  if (/\b(saldos?|balance|acumulado|queda|resto|disponible)\b/.test(n)) return { rol: 'saldo' };
  if (/\b(estado|situacion|status)\b/.test(n)) return { rol: 'estado' };
  if (/^(tipo|movimiento|mov|clase|operacion|e\/s|i\/e)\b/.test(n)) return { rol: 'tipo' };
  if (/\biva\b/.test(n)) return { rol: 'nada' };
  if (DESC.test(n)) {
    return { rol: 'desc', dir: e ? 'entra' : s ? 'sale' : null,
      suave: /\bclientes?\b/.test(n) ? 'entra' : /\bproveedor/.test(n) ? 'sale' : null };
  }
  const plata = /\b(monto|importe)\b/.test(n);
  if (OTRO_DATO.test(n) && !plata && !n.includes('$')) return { rol: 'nada' };
  if (e) return { rol: 'entra', total };
  if (s) return { rol: 'sale', total };
  if (plata) return { rol: 'monto', orden: 4 };
  if (total) return { rol: 'monto', orden: 3 };
  if (n.includes('$') || /\b(pesos|plata)\b/.test(n)) return { rol: 'monto', orden: 2 };
  if (/\b(valor|precio|suma)\b/.test(n)) return { rol: 'monto', orden: 1 };
  if (MEDIO.test(n) || ES_MES.test(n)) return { rol: 'medio' };
  return null;
}

const ES_PLATA = new Set(['entra', 'sale', 'monto', 'medio']);

/** Título de sección o nombre de hoja: "GASTOS", "Ventas marzo". Si nombra las dos cosas, no dice nada. */
export function dirDeTitulo(v) {
  const n = limpiarTitulo(v).replace(/\bingresos brutos\b/g, '');
  if (!n || n.split(' ').length > 5) return null;
  const e = ENTRA.test(n), s = SALE.test(n);
  return e === s ? null : e ? 'entra' : 'sale';
}

const D_ENTRA = /\b(ventas?|vendi|vendimos|cobros?|cobre|cobramos|cobranzas?|ingresos?|recibi|reintegro|me pago|nos pago|pago (de )?(la |el )?client[ea]s?|aporte)\b/;
const D_SALE = /\b(compras?|compre|compramos|gastos?|egresos?|alquiler|luz|gas|agua|internet|wifi|telefono|celular|sueldos?|jornal(es)?|aguinaldo|emplead[oa]s?|proveedor(es)?|mercaderia|insumos?|materiales|nafta|combustible|gasoil|flete|impuestos?|monotributo|afip|arca|iibb|rentas|municipal(idad)?|tasas?|seguro|expensas|limpieza|comision(es)?|retiros?|pague|pagamos|reparacion|arreglo|mantenimiento|contador(a)?|publicidad|honorarios|edenor|edesur|edemsa|epec|metrogas|ypf)\b/;

/** Lo que sugiere el detalle. "Pago Juan" solo no alcanza: puede ser para un lado o para el otro. */
export function dirDeDetalle(v) {
  const n = norm(v).replace(/\bingresos brutos\b/g, 'iibb');
  if (!n) return null;
  if (/^(ventas?|cobros?|cobranzas?|vendi|cobre)\b/.test(n)) return 'entra';
  if (/^(compras?|gastos?|compre|pague|retiros?)\b/.test(n)) return 'sale';
  const e = D_ENTRA.test(n), s = D_SALE.test(n);
  return e === s ? null : e ? 'entra' : 'sale';
}

const INICIAL = /^((saldo|caja|efectivo|fondo|monto|plata)( (de|en))?( caja)? (inicial|anterior|previo|de apertura|apertura|de inicio|del mes anterior|mes anterior)|apertura( de caja)?|fondo de caja|cambio inicial|inicio de caja|caja chica inicial|saldo ini)\b/;
const TOTAL = /^(sub ?total(es)?|total(es)?( (gral|general|generales|de|del|ingresos?|egresos?|gastos?|ventas?|cobros?|pagos?|compras?|entradas?|salidas?|mes|dia|semana|semanal|mensual|diario|neto|caja|efectivo|final|en|el|la|por|cobrado|pagado|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|\d+))*|suma(s)?( total)?|resultado( .*)?|balance( .*)?|neto|ganancia( .*)?|utilidad( .*)?|diferencia|(saldo|caja|cierre)( (final|actual|total|en caja|de caja|caja|del dia|del mes|de cierre|al \d.*))?|cierre de caja( .*)?|(me |te |nos )?queda(n)?( .*)?)$/;
const PENDIENTE = /\b(fiad[oa]|pendientes?|a cobrar|me deben?|nos deben?|sin cobrar|impag[oa]|sin pagar|a pagar|no pag[oa]|no cobrad[oa]|falta cobrar|falta pagar)\b/;
const ESTADO_NO = /^(no|n|debe|deben|adeuda|falta|parcial|0)$/;
const ANULADO = /\banulad[oa]s?\b/;

// ---------------------------------------------------------------- estructura

const texto = (c) => (c && c.t === 's' ? String(c.v).trim() : '');
const esNumero = (c) => leerMonto(c).tipo === 'ok';
const anchoDe = (filas) => filas.reduce((m, f) => Math.max(m, f.length), 0);

function esEncabezado(fila) {
  const roles = new Set();
  let plata = false, llenas = 0;
  for (const c of fila) {
    if (!c) continue;
    llenas++;
    if (c.t !== 's') return false;
    if (['ok', 'otra'].includes(leerMonto(c).tipo) || leerFecha(c)) return false;
    const r = rolDeTitulo(c.v);
    if (r) { roles.add(r.rol); if (ES_PLATA.has(r.rol)) plata = true; }
  }
  return plata && roles.size >= 2 && llenas >= 2;
}

function contar(filas, desde, hasta, c) {
  let num = 0, txt = 0;
  for (let i = desde; i < hasta; i++) {
    const m = leerMonto(filas[i][c]).tipo;
    if (m === 'ok' || m === 'otra') num++;
    else if (texto(filas[i][c]) && m !== 'vacio') txt++;
  }
  return { num, txt };
}

/** Sin títulos: se deducen las columnas mirando qué hay adentro. */
function columnasSinTitulo(filas) {
  const ancho = anchoDe(filas);
  const cols = Array(ancho).fill(null);
  const nums = [];
  for (let c = 0; c < ancho; c++) {
    let num = 0, txt = 0, fecha = 0, suma = 0;
    for (const f of filas) {
      if (leerFecha(f[c])) fecha++;
      else if (esNumero(f[c])) { num++; suma += Math.abs(leerMonto(f[c]).v); }
      else if (texto(f[c])) txt++;
    }
    if (fecha && fecha >= num && fecha >= txt) cols[c] = { rol: 'fecha' };
    else if (num && num >= txt) nums.push({ c, num, suma });
    else if (txt) cols[c] = { rol: 'desc' };
  }
  if (!nums.length) return null;
  if (nums.length === 2) {
    const [a, b] = nums;
    const juntas = filas.filter((f) => esNumero(f[a.c]) && esNumero(f[b.c])).length;
    if (juntas === 0) {
      cols[a.c] = { rol: 'entra' }; cols[b.c] = { rol: 'sale' };
      return { cols, supuesto: true };
    }
  }
  nums.sort((x, y) => y.suma - x.suma);
  cols[nums[0].c] = { rol: 'monto', orden: 1 };
  return { cols, supuesto: nums.length > 1 };
}

/** Separa tablas puestas una al lado de la otra. */
function partirEnBloques(cols, titulos, encabezado) {
  const grupos = [];
  let act = [];
  const plataDe = (g) => g.filter((x) => ES_PLATA.has(cols[x]?.rol));
  for (let c = 0; c < cols.length; c++) {
    const r = cols[c];
    if (r && (r.rol === 'fecha' || r.rol === 'desc') && plataDe(act).length) {
      const resto = [];
      for (let k = c; k < cols.length; k++) if (ES_PLATA.has(cols[k]?.rol)) resto.push(k);
      if (resto.length) {
        const dirs = (l) => new Set(l.map((x) => cols[x].rol));
        const mismaFecha = r.rol === 'fecha' && act.some((x) => cols[x]?.rol === 'fecha');
        const mismoTitulo = act.some((x) => encabezado[x] && encabezado[c] && norm(encabezado[x].v) === norm(encabezado[c].v));
        const a = dirs(plataDe(act)), b = dirs([resto[0]]);
        const cadaUnaSuDir = a.size === 1 && !a.has('monto') && !a.has('medio') &&
          (b.has('entra') || b.has('sale')) && ![...b].some((x) => a.has(x));
        const tituloPropio = titulos.some((t) => t.c >= c && t.c <= resto[0]) && titulos.some((t) => t.c < c);
        if (mismaFecha || mismoTitulo || cadaUnaSuDir || tituloPropio) { grupos.push(act); act = []; }
      }
    }
    act.push(c);
  }
  grupos.push(act);
  return grupos;
}

function armarBloque(grupo, cols, titulos) {
  const con = (rol) => grupo.filter((c) => cols[c]?.rol === rol);
  const sinTotales = (l) => { const s = l.filter((c) => !cols[c].total); return s.length ? s : l; };
  const ent = sinTotales(con('entra')), sal = sinTotales(con('sale'));
  const montos = con('monto').sort((a, b) => cols[b].orden - cols[a].orden);
  const medios = con('medio');
  let plata = [...ent.map((c) => ({ c, dir: 'entra' })), ...sal.map((c) => ({ c, dir: 'sale' }))];
  if (!ent.length && sal.length && medios.length) plata.push(...medios.map((c) => ({ c, dir: 'entra' })));
  else if (!ent.length && montos.length) plata.push({ c: montos[0], dir: null });
  else if (!ent.length && !sal.length) plata.push(...medios.map((c) => ({ c, dir: null })));
  if (!plata.length) return null;
  const fin = grupo[grupo.length - 1];
  const tit = titulos.filter((t) => t.c >= grupo[0] && t.c <= fin);
  const pista = grupo.map((c) => cols[c]?.rol === 'desc' && cols[c].dir).find(Boolean) || null;
  return {
    desde: grupo[0], hasta: fin, plata,
    fecha: con('fecha')[0] ?? null, desc: con('desc'), tipo: con('tipo')[0] ?? null,
    estado: con('estado')[0] ?? null, saldo: con('saldo')[0] ?? null, otra: con('otra'),
    seccion: pista || (tit.length ? tit[tit.length - 1].dir : null),
  };
}

function dirDeTipo(v, valores) {
  const n = norm(v);
  if (!n) return null;
  if (n === '+' || n === 'i') return 'entra';
  if (n === 's' || n === 'g') return 'sale';
  if (n === 'e') return valores.has('i') ? 'sale' : valores.has('s') ? 'entra' : null;
  const e = ENTRA.test(n), s = SALE.test(n);
  return e === s ? null : e ? 'entra' : 'sale';
}

// ---------------------------------------------------------------- lectura de una hoja

const HOJA_APARTE = /\b(resumen|totales?|dashboard|tablero|graficos?|balance|anual|precios?|stock|inventario|config|configuracion|instrucciones|copia|copy|backup|viejo|vieja)\b/;

export function leerHoja(hoja, indice = 0) {
  const filas = hoja.filas;
  const out = {
    nombre: hoja.nombre, movimientos: [], ignorados: [], iniciales: [], totalesMal: [],
    columnas: { entra: new Set(), sale: new Set(), monto: new Set() },
    avisos: new Set(), activa: !hoja.oculta && !HOJA_APARTE.test(norm(hoja.nombre)),
  };
  if (hoja.cortada) out.avisos.add('cortada');
  if (!filas.length) return cerrar(out);

  let cabezas = [];
  filas.forEach((f, i) => {
    if (!esEncabezado(f)) return;
    // Un encabezado nuevo viene después de un corte o repite títulos. Si no, es un renglón con texto ("Cobro Ana | efectivo").
    if (cabezas.length && filas[i - 1].some(esNumero)) {
      const antes = new Set(cabezas.flatMap((h) => filas[h].map((c) => norm(texto(c)))).filter(Boolean));
      if (f.filter((c) => antes.has(norm(texto(c)))).length < 2) return;
    }
    cabezas.push(i);
  });
  // "INGRESOS | EGRESOS" justo arriba de los títulos de verdad es un rótulo, no un encabezado.
  const vacia = (f) => f.every((c) => !c || (c.t === 's' && !String(c.v).trim()));
  cabezas = cabezas.filter((h, k) => {
    const sig = cabezas[k + 1];
    return sig === undefined || filas.slice(h + 1, sig).some((f) => !vacia(f));
  });

  const dirHoja = dirDeTitulo(hoja.nombre);
  const tramos = [];
  if (!cabezas.length) {
    const s = columnasSinTitulo(filas);
    if (!s) return cerrar(out);
    if (s.supuesto) out.avisos.add('sin-titulos');
    tramos.push({ h: -1, hasta: filas.length, cols: s.cols });
  } else {
    cabezas.forEach((h, k) => tramos.push({ h, hasta: cabezas[k + 1] ?? filas.length, cols: null }));
    for (let i = 0; i < cabezas[0]; i++) buscarInicial(filas[i], i);
  }

  const acumulado = new Map();
  const ancho = anchoDe(filas);
  for (const tr of tramos) {
    const cab = tr.h >= 0 ? [...filas[tr.h]] : [];
    if (!tr.cols) tr.cols = rolesDeColumnas(cab, tr);
    // Rótulos de sección que están arriba del encabezado.
    const titulos = [];
    for (let i = tr.h - 1; i >= 0 && i >= tr.h - 4; i--) {
      const f = filas[i];
      if (f.some(esNumero)) break;
      const t = f.map((c, x) => ({ c: x, dir: texto(c) ? dirDeTitulo(c.v) : null })).filter((x) => x.dir);
      if (t.length) { titulos.push(...t); break; }
    }
    const grupos = partirEnBloques(tr.cols, titulos, cab);
    const bloques = grupos.map((g) => armarBloque(g, tr.cols, titulos)).filter(Boolean);
    if (bloques.length === 1 && titulos.length === 1) bloques[0].seccion ??= titulos[0].dir;
    leerTramo(tr, bloques, cab);
  }

  marcarRepetidos(out.movimientos);
  return cerrar(out);

  // --- ayudas que usan las filas de esta hoja

  function buscarInicial(fila, i) {
    const k = fila.findIndex((c) => INICIAL.test(norm(texto(c))));
    if (k < 0) return false;
    const n = fila.slice(k + 1).map(leerMonto).find((m) => m.tipo === 'ok');
    if (!n) return false;
    out.iniciales.push({ fila: i + 1, v: n.v, desc: texto(fila[k]) });
    return true;
  }

  function rolesDeColumnas(cab, tr) {
    const cols = Array.from({ length: ancho }, (_, c) => (cab[c] ? rolDeTitulo(cab[c].v) : null));
    // Con "Efectivo" al lado, "Débito" y "Crédito" son tarjetas, no salidas y entradas.
    if (cols.some((r) => r?.rol === 'medio')) {
      cols.forEach((r, c) => { if (r && /^(debito|credito)$/.test(norm(cab[c].v))) cols[c] = { rol: 'medio' }; });
    }
    // Lista de deudores ("Cliente | Pagó | Debe"): lo pagado entró y lo que debe todavía no.
    const t = cols.map((_, c) => norm(cab[c]?.v));
    if (t.some((x) => /\b(client|alumn|pacient|soci)[a-z]*\b/.test(x)) && t.some((x) => /^(debe|resta|adeuda)$/.test(x)) && !t.includes('haber')) {
      t.forEach((x, c) => {
        if (/^(pago|pagado|abono|entrego)$/.test(x)) cols[c] = { rol: 'entra' };
        if (/^(debe|resta|adeuda)$/.test(x)) cols[c] = { rol: 'nada' };
      });
    }
    for (let c = 0; c < ancho; c++) {
      const r = cols[c];
      if (!r || !ES_PLATA.has(r.rol)) continue;
      const n = contar(filas, tr.h + 1, tr.hasta, c);
      if (n.num || !n.txt) continue;
      // El título dice plata pero abajo hay texto: la plata puede estar en la columna de al lado.
      const sig = c + 1 < ancho && !cols[c + 1] && contar(filas, tr.h + 1, tr.hasta, c + 1).num;
      const dir = r.rol === 'entra' || r.rol === 'sale' ? r.rol : null;
      if (sig) { cols[c + 1] = r; cols[c] = { rol: 'desc', dir: null }; titularEn(cab, c, c + 1); }
      else if (/^(pagado|cobrado|pago|cobro)$/.test(norm(cab[c].v))) cols[c] = { rol: 'estado' };
      else cols[c] = { rol: 'desc', dir };
    }
    return cols;
  }

  function inicialAntes() { return out.iniciales[0]?.v || 0; }

  function titularEn(cab, de, a) { cab[a] = cab[de]; cab[de] = null; }

  function leerTramo(tr, bloques, cab) {
    if (!bloques.length) return;
    for (const b of bloques) {
      const vals = new Set();
      if (b.tipo !== null) for (let i = tr.h + 1; i < tr.hasta; i++) vals.add(norm(texto(filas[i][b.tipo])));
      b.valoresTipo = vals;
      for (const p of b.plata) {
        let neg = 0, pos = 0;
        for (let i = tr.h + 1; i < tr.hasta; i++) {
          const m = leerMonto(filas[i][p.c]);
          if (m.tipo === 'ok' && m.v < 0) neg++; else if (m.tipo === 'ok' && m.v > 0) pos++;
        }
        p.neg = neg; p.pos = pos; p.suma = 0; p.parcial = 0; p.n = 0; p.inicial = 0;
        const nombre = cab[p.c] ? String(cab[p.c].v).trim() : `columna ${letra(p.c)}`;
        p.nombre = nombre;
        // Lo que ya sumó una columna con el mismo título más arriba (encabezado repetido).
        p.previo = acumulado.get(norm(nombre)) || 0;
      }
      b.fechaAct = null;
      b.saldos = [];
      b.inicio = out.movimientos.length;
    }

    for (let i = tr.h + 1; i < tr.hasta; i++) {
      const f = filas[i];
      if (vacia(f)) continue;
      const conPlata = bloques.filter((b) => b.plata.some((p) => leerMonto(f[p.c]).tipo !== 'vacio'));
      const textoFila = f.filter((c) => texto(c)).map(texto);

      if (!conPlata.length) {
        if (textoFila.some((t) => INICIAL.test(norm(t))) && buscarInicial(f, i)) continue;
        // Renglón sin plata: puede ser un rótulo de sección ("GASTOS").
        f.forEach((c, x) => {
          const d = texto(c) && !f.some(esNumero) ? dirDeTitulo(c.v) : null;
          if (!d) return;
          const b = bloques.length === 1 ? bloques[0] : bloques.find((q) => x >= q.desde && x <= q.hasta);
          if (b) b.seccion = d;
        });
        for (const b of bloques) if (b.fecha !== null) b.fechaAct = leerFecha(f[b.fecha]) || b.fechaAct;
        for (const b of bloques) {
          if (b.otra.some((c) => esNumero(f[c]))) {
            out.ignorados.push({ fila: i + 1, desc: textoFila.join(' '), motivo: 'otra', importe: mostrar(f[b.otra[0]]) });
          }
        }
        continue;
      }
      for (const b of conPlata) leerRenglon(b, f, i, conPlata.length === 1 ? textoFila : null);
    }

    for (const b of bloques) {
      orientarPorSaldo(b);
      for (const p of b.plata) {
        if (p.n) out.columnas[p.dir ?? 'monto'].add(p.nombre);
        acumulado.set(norm(p.nombre), p.previo + p.suma);
      }
    }
  }

  function leerRenglon(b, f, i, textoFila) {
    const propia = b.fecha !== null ? leerFecha(f[b.fecha]) : null;
    if (propia) b.fechaAct = propia;
    const usadas = new Set([b.tipo, b.estado, b.fecha, ...b.plata.map((p) => p.c)]);
    let desc = b.desc.map((c) => mostrarTexto(f[c])).filter(Boolean).join(' · ');
    const sueltos = [];
    for (let c = b.desde; c <= b.hasta; c++) if (!usadas.has(c) && !b.desc.includes(c) && texto(f[c])) sueltos.push(texto(f[c]));
    if (!desc) desc = sueltos.join(' · ');
    if (!desc && textoFila) {
      desc = textoFila.filter((t) => !b.plata.some((p) => texto(f[p.c]) === t) && t !== texto(f[b.tipo]) && t !== texto(f[b.estado])).join(' · ');
    }
    // "Total" puede estar escrito en cualquier celda, hasta en la de la fecha.
    const rotulos = [desc, ...(textoFila || []), ...b.desc.map((c) => texto(f[c])), b.fecha !== null ? texto(f[b.fecha]) : ''].map(norm).filter(Boolean);

    if (rotulos.some((t) => INICIAL.test(t))) {
      for (const p of b.plata) { const x = leerMonto(f[p.c]); if (x.tipo === 'ok') p.inicial += x.v; }
      const m = [...b.plata.map((p) => p.c), b.saldo].filter((c) => c !== null).map((c) => leerMonto(f[c])).find((x) => x.tipo === 'ok');
      if (m) out.iniciales.push({ fila: i + 1, v: m.v, desc: desc || 'Saldo inicial' });
      return;
    }
    const esTotal = rotulos.some((t) => TOTAL.test(t));

    for (const p of b.plata) {
      const m = leerMonto(f[p.c]);
      if (m.tipo === 'vacio') continue;
      const base = { fila: i + 1, fecha: propia || b.fechaAct, desc, importe: mostrar(f[p.c]) };
      if (esTotal) {
        out.ignorados.push({ ...base, motivo: 'total' });
        if (m.tipo === 'ok' && p.dir && rotulos.some((t) => /^(sub ?)?total/.test(t)) && p.n > 1) {
          const cerca = (x) => Math.abs(Math.abs(m.v) - Math.abs(x)) < 1;
          const todo = p.previo + p.suma;
          if (![p.suma, p.parcial, p.suma + p.inicial, p.parcial + p.inicial, todo, todo + p.inicial, todo + inicialAntes()].some(cerca)) {
            out.totalesMal.push({ fila: i + 1, dice: Math.abs(m.v), da: Math.abs(todo), columna: p.nombre });
          }
        }
        p.parcial = 0;
        continue;
      }
      if (m.tipo === 'otra') { out.ignorados.push({ ...base, motivo: 'otra' }); continue; }
      if (m.tipo === 'no') { out.ignorados.push({ ...base, motivo: 'ilegible' }); continue; }
      if (m.v === 0) continue;
      // Un número suelto que es justo la suma de lo de arriba es un total sin rótulo.
      if (!desc && !propia && p.n > 1 && (Math.abs(m.v - p.suma) < 0.01 || Math.abs(m.v - p.parcial) < 0.01)) {
        out.ignorados.push({ ...base, desc: 'Suma de los renglones de arriba', motivo: 'total' });
        p.parcial = 0;
        continue;
      }
      p.suma += m.v; p.parcial += m.v; p.n++;

      const estado = b.estado !== null ? norm(mostrarTexto(f[b.estado])) : '';
      const nd = norm(desc);
      if (ANULADO.test(estado) || ANULADO.test(nd)) { out.ignorados.push({ ...base, motivo: 'anulado' }); continue; }
      const pend = PENDIENTE.test(estado) || ESTADO_NO.test(estado) ||
        (PENDIENTE.test(nd) && !/^(cobro|cobre|cobranza|pago|pague)\b/.test(nd));

      const { dir, por } = decidir(b, p, m.v, f, desc);
      const mov = {
        id: `${indice}-${i + 1}-${p.c}`, hoja: hoja.nombre, fila: i + 1,
        fecha: base.fecha, desc: desc || '(sin detalle)', monto: Math.abs(m.v), dir, por,
        deColumna: Boolean(p.dir),
      };
      if (pend) { out.ignorados.push({ ...base, motivo: 'pendiente', dir }); continue; }
      out.movimientos.push(mov);
      if (b.saldo !== null) {
        const s = leerMonto(f[b.saldo]);
        if (s.tipo === 'ok') b.saldos.push({ mov, s: s.v });
      }
    }
  }

  function decidir(b, p, v, f, desc) {
    const otro = (d) => (d === 'entra' ? 'sale' : 'entra');
    if (p.dir) {
      // En la columna de egresos mucha gente escribe todo en negativo.
      // Pero un negativo suelto entre salidas puede ser un gasto o una devolución: se pregunta.
      if (v < 0 && p.dir === 'sale' && p.neg < p.pos) return { dir: null, por: 'negativo' };
      if (v < 0 && p.dir === 'entra') return { dir: otro(p.dir), por: 'signo' };
      return { dir: p.dir, por: 'columna' };
    }
    if (b.tipo !== null) {
      const d = dirDeTipo(mostrarTexto(f[b.tipo]), b.valoresTipo);
      if (d) return { dir: d, por: 'tipo' };
    }
    if (v < 0) return { dir: 'sale', por: 'signo' };
    const det = dirDeDetalle(desc);
    const marco = b.seccion || dirHoja || (p.neg ? 'entra' : null);
    if (marco) {
      if (det && det !== marco) return { dir: null, por: 'choque' };
      return { dir: marco, por: b.seccion ? 'seccion' : dirHoja ? 'hoja' : 'signo' };
    }
    if (det) return { dir: det, por: 'detalle' };
    return { dir: null, por: 'duda' };
  }

  /** Si la planilla lleva saldo, el saldo dice cuál columna suma y cuál resta. */
  function orientarPorSaldo(b) {
    const l = b.saldos;
    const movs = out.movimientos.slice(b.inicio);
    if (l.length < 3) { dudarDebeHaber(b); return; }
    const neto = (x) => (x.mov.dir === 'entra' ? 1 : x.mov.dir === 'sale' ? -1 : NaN) * x.mov.monto;
    let mejor = { ok: 0 };
    for (const abajo of [true, false]) for (const signo of [1, -1]) {
      let ok = 0;
      for (let k = 1; k < l.length; k++) {
        const [ant, act] = abajo ? [l[k - 1], l[k]] : [l[k], l[k - 1]];
        if (Math.abs(act.s - ant.s - signo * neto(act)) < 0.02) ok++;
      }
      if (ok > mejor.ok) mejor = { ok, abajo, signo };
    }
    if (mejor.ok < (l.length - 1) * 0.7) { dudarDebeHaber(b); return; }
    if (mejor.signo < 0) {
      for (const m of movs) if (m.dir) m.dir = m.dir === 'entra' ? 'sale' : 'entra';
      for (const p of b.plata) if (p.dir) p.dir = p.dir === 'entra' ? 'sale' : 'entra';
      out.avisos.add('girado-por-saldo');
    }
    const primero = mejor.abajo ? l[0] : l[l.length - 1];
    const previo = Math.round((primero.s - neto(primero)) * 100) / 100;
    if (Math.abs(previo) >= 0.01 && !out.iniciales.length) {
      out.iniciales.push({ fila: primero.mov.fila, v: previo, desc: 'Según la columna de saldo', deducido: true });
    }
  }

  function dudarDebeHaber(b) {
    const n = b.plata.map((p) => norm(p.nombre));
    if (n.includes('debe') && n.includes('haber')) {
      // En un libro de caja, lo que entra va al Debe y lo que sale al Haber.
      for (const m of out.movimientos.slice(b.inicio)) if (m.deColumna && m.dir) m.dir = m.dir === 'entra' ? 'sale' : 'entra';
      for (const p of b.plata) if (p.dir) p.dir = p.dir === 'entra' ? 'sale' : 'entra';
      out.avisos.add('debe-haber');
    }
  }
}

function cerrar(out) {
  out.columnas = { entra: [...out.columnas.entra], sale: [...out.columnas.sale], monto: [...out.columnas.monto] };
  out.avisos = [...out.avisos];
  return out;
}

function marcarRepetidos(movs) {
  const vistos = new Map();
  for (const m of movs) {
    const n = norm(m.desc);
    // "Venta" $500 varias veces por día es normal; un detalle largo idéntico, no tanto.
    if (!m.fecha || n.split(' ').length < 2 || /^(ventas?|sin detalle)\b/.test(n)) continue;
    const k = [m.fecha, n, m.monto, m.dir].join('|');
    if (vistos.has(k)) m.repetido = vistos.get(k).fila; else vistos.set(k, m);
  }
}

const letra = (c) => (c < 26 ? '' : String.fromCharCode(64 + Math.floor(c / 26))) + String.fromCharCode(65 + (c % 26));
const mostrarTexto = (c) => (!c ? '' : String(c.v).trim());
const mostrar = (c) => (!c ? '' : c.t === 'n' ? pesos(c.v) : String(c.v).trim());

export const pesos = (v) => {
  const abs = Math.abs(v);
  const dec = Math.round(abs * 100) % 100 !== 0;
  return (v < 0 ? '−' : '') + '$ ' + abs.toLocaleString('es-AR', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: 2 });
};

// ---------------------------------------------------------------- resultado

export function leerPlanilla(hojas) {
  const leidas = hojas.map((h, i) => leerHoja(h, i)).filter((h) => h.movimientos.length || h.ignorados.length);
  // Si solo hay hojas "aparte" (por ejemplo una única hoja llamada "Balance"), se usan igual.
  if (leidas.length && !leidas.some((h) => h.activa && h.movimientos.length)) {
    const h = leidas.find((x) => x.movimientos.length);
    if (h) h.activa = true;
  }
  return leidas;
}

/**
 * Suma las hojas activas. correcciones: { [id]: 'entra' | 'sale' | 'no' }. girar: cambia entradas por salidas.
 * Se suma en centavos para no arrastrar errores de redondeo.
 */
export function hacerCuenta(hojas, correcciones = {}, girar = false) {
  const r = { entro: 0, salio: 0, inicial: 0, queda: 0, contados: [], dudas: [], sacados: [] };
  const act = hojas.filter((h) => h.activa);
  // Solo vale el primer saldo inicial: el de la hoja siguiente ya es el resultado de esta.
  const ini = act.flatMap((h) => h.iniciales)[0];
  if (ini) r.inicial = Math.round(ini.v * 100);
  for (const h of act) for (const m of h.movimientos) {
    const c = correcciones[m.id];
    if (c === 'no') { r.sacados.push(m); continue; }
    let dir = c || m.dir;
    if (girar && !c && dir) dir = dir === 'entra' ? 'sale' : 'entra';
    if (!dir) { r.dudas.push(m); continue; }
    r[dir === 'entra' ? 'entro' : 'salio'] += Math.round(m.monto * 100);
    r.contados.push({ ...m, dir });
  }
  r.queda = r.inicial + r.entro - r.salio;
  for (const k of ['entro', 'salio', 'inicial', 'queda']) r[k] /= 100;
  r.hayInicial = Boolean(ini);
  return r;
}
