import { leerPlanilla, hacerCuenta, pesos } from './caja.js';
import { hojasDeArchivo, filasDeTexto } from './leer.js';
import { EJEMPLO } from './ejemplo.js';
import { enlaceWhatsApp } from './mensaje.js';
import { agruparGastos, SIN_CLASIFICAR } from './gastos.js';

const $ = (id) => document.getElementById(id);
const vacio = { hojas: null, nombre: '', corr: {}, girar: false, ejemplo: false };
let estado = { ...vacio };
let turno = 0;

/** Crea un elemento. El texto de la planilla entra siempre como texto, nunca como HTML. */
function crear(tag, atr = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atr)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...hijos.filter((h) => h != null && h !== ''));
  return e;
}

let cargaXLSX;
function traerXLSX() {
  cargaXLSX ??= new Promise((ok, mal) => {
    const s = crear('script', { src: 'vendor/xlsx.full.min.js' });
    s.onload = () => ok(window.XLSX);
    s.onerror = () => { cargaXLSX = null; mal(new Error('libreria')); };
    document.head.append(s);
  });
  return cargaXLSX;
}

const ERRORES = {
  formato: 'Ese archivo no es una planilla. Probá con Excel (.xlsx o .xls), LibreOffice (.ods) o CSV.',
  grande: 'El archivo pesa más de 15 MB. Guardá una copia solo con las hojas de la caja y probá con esa.',
  clave: 'La planilla tiene contraseña. Guardá una copia sin contraseña y probá con esa.',
  roto: 'No pude abrir el archivo. Abrilo en Excel, guardalo de nuevo como .xlsx y volvé a probar.',
  libreria: 'No se terminó de cargar el lector de Excel. Revisá la conexión y volvé a probar.',
  nada: 'No encontré importes en esa planilla. Fijate que haya una columna con la plata y otra que diga qué es cada cosa.',
};

async function abrir(nombre, obtener, ejemplo = false) {
  const mio = ++turno;
  $('error').hidden = true;
  $('hoja').setAttribute('aria-busy', 'true');
  try {
    const hojas = leerPlanilla(await obtener());
    if (mio !== turno) return;
    if (!hojas.some((h) => h.movimientos.length)) throw new Error('nada');
    estado = { hojas, nombre, corr: {}, girar: false, ejemplo };
    $('ver-gastos').open = false;
    $('ver-todos').open = false;
    $('ver-ignorados').open = false;
    pintar();
    $('hoja').scrollIntoView({ block: 'nearest' });
  } catch (e) {
    if (mio !== turno) return;
    if (!ERRORES[e.message]) console.error(e);
    estado = { ...vacio };
    pintar();
    $('error').textContent = ERRORES[e.message] || ERRORES.roto;
    $('error').hidden = false;
  } finally {
    if (mio === turno) $('hoja').removeAttribute('aria-busy');
    $('elegir').value = '';
  }
}

const cuantos = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n.toLocaleString('es-AR')} ${varios}`);
const comillas = (l) => l.map((x) => `«${x}»`).join(' y ');
const donde = (m) => {
  const varias = estado.hojas.length > 1 && m.hoja;
  return [m.fecha, `fila ${m.fila}${varias ? ` de ${m.hoja}` : ''}`].filter(Boolean).join(', ');
};

function pintar() {
  const hay = Boolean(estado.hojas);
  const resumir = hay && !estado.ejemplo && estado.hojas.some((h) => h.activa);
  $('whatsapp').href = enlaceWhatsApp(resumir ? estado.hojas : null);
  $('whatsapp-nota').hidden = !resumir;
  $('detalle').hidden = !hay;
  $('nota').hidden = hay;
  $('pedir').hidden = hay;
  $('archivo').hidden = !hay;
  $('cuenta').classList.toggle('lista', hay);
  $('titulo').textContent = hay ? 'Esta es tu caja' : 'Pasame tu planilla y te digo cuánto te queda';
  if (!hay) {
    $('fila-inicial').hidden = true;
    $('queda-rotulo').textContent = 'Te queda';
    $('cuenta').classList.remove('falta', 'larga');
    for (const id of ['entro', 'salio', 'queda']) $(id).replaceChildren(crear('span', { class: 'hueco' }));
    return;
  }

  const r = hacerCuenta(estado.hojas, estado.corr, estado.girar);
  $('archivo').textContent = estado.nombre;
  $('fila-inicial').hidden = !r.hayInicial;
  $('inicial').textContent = pesos(r.inicial);
  $('entro').textContent = pesos(r.entro);
  $('salio').textContent = pesos(r.salio);
  $('queda').textContent = pesos(Math.abs(r.queda));
  $('queda-rotulo').textContent = r.queda < 0 ? 'Te falta' : 'Te queda';
  $('cuenta').classList.toggle('falta', r.queda < 0);
  $('cuenta').classList.toggle('larga', Math.max(...['entro', 'salio', 'queda'].map((k) => pesos(r[k]).length)) > 13);

  pintarDudas(r);
  pintarLectura(r);
  pintarGastos(r);
  pintarIgnorados();
  pintarTodos(r);
}

function corregir(id, valor) {
  if (valor) estado.corr[id] = valor; else delete estado.corr[id];
  pintar();
}

function pintarDudas(r) {
  $('dudas').hidden = !r.dudas.length;
  if (!r.dudas.length) return;
  const suma = r.dudas.reduce((t, m) => t + m.monto, 0);
  $('dudas-titulo').textContent = r.dudas.length === 1
    ? `Un renglón de ${pesos(suma)} no lo sumé: ¿entró o salió?`
    : `${r.dudas.length} renglones por ${pesos(suma)} no los sumé: ¿entraron o salieron?`;
  const lista = r.dudas.slice(0, 60).map((m) => crear('li', {},
    crear('div', { class: 'que' }, crear('strong', {}, m.desc), ` ${pesos(m.monto)}`, crear('small', {}, donde(m))),
    crear('div', { class: 'opciones', role: 'group', 'aria-label': m.desc },
      crear('button', { type: 'button', class: 'e', onclick: () => corregir(m.id, 'entra') }, 'Entró'),
      crear('button', { type: 'button', class: 's', onclick: () => corregir(m.id, 'sale') }, 'Salió'),
      crear('button', { type: 'button', onclick: () => corregir(m.id, 'no') }, 'No contar'))));
  if (r.dudas.length > 1) {
    const todas = (d) => () => { r.dudas.forEach((m) => { estado.corr[m.id] = d; }); pintar(); };
    lista.push(crear('li', {}, crear('div', { class: 'que' }, 'Todos juntos'),
      crear('div', { class: 'opciones', role: 'group', 'aria-label': 'Todos juntos' },
        crear('button', { type: 'button', class: 'e', onclick: todas('entra') }, 'Entraron'),
        crear('button', { type: 'button', class: 's', onclick: todas('sale') }, 'Salieron'))));
  }
  $('dudas-lista').replaceChildren(...lista);
}

function pintarLectura(r) {
  const act = estado.hojas.filter((h) => h.activa);
  const cols = { entra: new Set(), sale: new Set(), monto: new Set() };
  for (const h of act) for (const k in cols) h.columnas[k].forEach((c) => cols[k].add(c));
  if (estado.girar) [cols.entra, cols.sale] = [cols.sale, cols.entra];

  const frases = [`Sumé ${cuantos(r.contados.length, 'renglón', 'renglones')}.`];
  const e = [...cols.entra], s = [...cols.sale];
  if (e.length) frases.push(`Tomé ${comillas(e)} como lo que entra${s.length ? ` y ${comillas(s)} como lo que sale` : ''}.`);
  else if (s.length) frases.push(`Tomé ${comillas(s)} como lo que sale.`);
  if (cols.monto.size) {
    const adivinados = r.contados.filter((m) => m.por === 'detalle' && !estado.corr[m.id]).length;
    frases.push(`Saqué los importes de ${comillas([...cols.monto])}${adivinados ? `, y ${cuantos(adivinados, 'renglón lo ubiqué', 'renglones los ubiqué')} por lo que dice el detalle` : ''}.`);
  }
  if (r.sacados.length) frases.push(`Dejaste afuera ${r.sacados.length}.`);
  $('lectura').textContent = frases.join(' ');

  const av = [];
  const tiene = (a) => act.some((h) => h.avisos.includes(a));
  if (tiene('cortada')) av.push('La hoja es demasiado grande y no la leí entera, así que este número está incompleto. Partila en hojas más chicas.');
  if (tiene('sin-titulos')) av.push('Las columnas no tienen título, así que deduje cuál es cuál. Revisá los renglones antes de confiar en el número.');
  if (tiene('debe-haber') && !estado.girar) av.push('Tomé Debe como lo que entra y Haber como lo que sale, como en un libro de caja. Si en tu planilla es al revés, cambialo acá abajo.');
  if (tiene('girado-por-saldo')) av.push('Me guié por tu columna de saldo para saber qué suma y qué resta.');
  const mal = act.flatMap((h) => h.ignorados.filter((x) => x.motivo === 'ilegible').map((x) => ({ ...x, hoja: h.nombre })));
  if (mal.length) av.push(`No pude leer ${cuantos(mal.length, 'importe', 'importes')}, así que no están sumados: ${mal.slice(0, 4).map((x) => `«${x.importe}» (${donde({ ...x, fecha: null })})`).join(', ')}${mal.length > 4 ? ' y más' : ''}.`);
  for (const t of act.flatMap((h) => h.totalesMal.map((x) => ({ ...x, hoja: h.nombre }))).slice(0, 4)) {
    av.push(`El total de «${t.columna}» que está escrito en la ${donde(t)} dice ${pesos(t.dice)}, pero los renglones de arriba suman ${pesos(t.da)}.`);
  }
  const rep = r.contados.filter((m) => m.repetido).length;
  if (rep) av.push(`${rep === 1 ? 'Un renglón parece repetido' : `${rep} renglones parecen repetidos`}. Los sumé igual: están marcados en la lista de abajo.`.replace('Los sumé igual: están marcados', rep === 1 ? 'Lo sumé igual: está marcado' : 'Los sumé igual: están marcados'));
  $('avisos').replaceChildren(...av.map((t) => crear('li', {}, t)));

  const varias = estado.hojas.length > 1;
  $('hojas').hidden = !varias;
  $('hojas-lista').replaceChildren(...(varias ? estado.hojas.map((h) => crear('label', {},
    crear('input', { type: 'checkbox', checked: h.activa, onchange: (ev) => { h.activa = ev.target.checked; pintar(); } }), h.nombre)) : []));
  $('girar').textContent = estado.girar ? 'Volver a como estaba' : 'Está al revés: cambiar entradas por salidas';
}

function pintarGastos(r) {
  const g = agruparGastos(r.contados);
  // Si no se reconoció ningún rubro, la sección no diría nada.
  $('ver-gastos').hidden = !g.some((x) => x.rubro !== SIN_CLASIFICAR);
  const abiertos = new Set([...$('gastos').querySelectorAll('details[open]')].map((d) => d.dataset.rubro));
  $('gastos').replaceChildren(...g.map((x) => {
    const parte = x.parte < 0.01 ? 'menos del 1%' : `${Math.round(x.parte * 100)}%`;
    return crear('details', { 'data-rubro': x.rubro, open: abiertos.has(x.rubro) },
      crear('summary', {}, crear('span', { class: 'rubro' }, x.rubro, crear('small', {}, `${parte}, ${cuantos(x.renglones.length, 'renglón', 'renglones')}`)),
        crear('span', { class: 'plata' }, pesos(x.suma))),
      crear('ul', { class: 'lineas' }, ...x.renglones.slice(0, 50).map((m) => crear('li', {},
        crear('div', { class: 'que' }, m.desc, crear('small', {}, donde(m))), crear('span', { class: 'plata' }, pesos(m.monto)))),
        x.renglones.length > 50 ? crear('li', {}, `Se ven los 50 más grandes de ${x.renglones.length}.`) : null));
  }));
}

const MOTIVOS = [
  ['pendiente', 'Anotado, pero todavía sin cobrar o sin pagar'],
  ['ilegible', 'No pude leer el importe'],
  ['otra', 'En otra moneda'],
  ['anulado', 'Anulado'],
  ['total', 'Totales y subtotales, para no sumar dos veces'],
];

function pintarIgnorados() {
  const l = estado.hojas.filter((h) => h.activa).flatMap((h) => h.ignorados.map((x) => ({ ...x, hoja: h.nombre })));
  $('ver-ignorados').hidden = !l.length;
  $('ignorados-titulo').textContent = `Lo que no sumé (${l.length})`;
  $('ignorados').replaceChildren(...MOTIVOS.flatMap(([m, titulo]) => {
    const x = l.filter((i) => i.motivo === m);
    if (!x.length) return [];
    return [crear('div', { class: 'lineas' }, crear('h3', {}, titulo), crear('ul', { class: 'lineas' }, ...x.slice(0, 100).map((i) => crear('li', {},
      crear('div', { class: 'que' }, i.desc || 'Total', crear('small', {}, donde(i))), crear('span', { class: 'plata' }, i.importe)))))];
  }));
}

const TOPE_LISTA = 300;
function pintarTodos(r) {
  const l = [...r.contados, ...r.sacados.map((m) => ({ ...m, dir: 'no' }))].sort((a, b) => (a.hoja === b.hoja ? a.fila - b.fila : 0));
  $('todos-titulo').textContent = `Renglón por renglón (${l.length})`;
  if (!$('ver-todos').open) { $('todos').replaceChildren(); return; }
  const op = (v, t, sel) => crear('option', { value: v, selected: sel === v }, t);
  const foco = document.activeElement?.dataset?.id;
  $('todos').replaceChildren(crear('ul', { class: 'lineas' }, ...l.slice(0, TOPE_LISTA).map((m) => crear('li', {},
    crear('div', { class: 'que' }, m.desc, crear('small', {}, donde(m)),
      m.repetido && m.dir !== 'no' ? crear('small', { class: 'repetido' }, `Igual a la fila ${m.repetido}`) : null),
    crear('span', { class: `plata ${m.dir}` }, pesos(m.monto)),
    crear('select', { 'aria-label': `${m.desc}, fila ${m.fila}`, 'data-id': m.id, onchange: (ev) => corregir(m.id, ev.target.value) },
      op('entra', 'Entró', m.dir), op('sale', 'Salió', m.dir), op('no', 'No contar', m.dir))))));
  if (l.length > TOPE_LISTA) $('todos').append(crear('p', { class: 'nota' }, `Se ven los primeros ${TOPE_LISTA}. En la planilla ordenada están todos.`));
  if (foco) $('todos').querySelector(`[data-id="${CSS.escape(foco)}"]`)?.focus();
}

async function bajar() {
  const boton = $('bajar');
  boton.disabled = true;
  try {
    const XLSX = await traerXLSX();
    const r = hacerCuenta(estado.hojas, estado.corr, estado.girar);
    const plata = (v) => ({ t: 'n', v, z: '#,##0.00' });
    const fecha = (f) => {
      const m = f && f.match(/^(\d\d)\/(\d\d)\/(\d{4})$/);
      return m ? { t: 'n', v: Math.round((Date.UTC(+m[3], m[2] - 1, +m[1]) - Date.UTC(1899, 11, 30)) / 864e5), z: 'dd/mm/yyyy' } : f || null;
    };
    const filas = [['Fecha', 'Detalle', 'Entró', 'Salió', 'Hoja original', 'Fila original']];
    for (const m of r.contados) {
      filas.push([fecha(m.fecha), m.desc, m.dir === 'entra' ? plata(m.monto) : null, m.dir === 'sale' ? plata(m.monto) : null, m.hoja, m.fila]);
    }
    const caja = XLSX.utils.aoa_to_sheet(filas);
    caja['!cols'] = [{ wch: 12 }, { wch: 42 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 12 }];
    caja['!autofilter'] = { ref: `A1:F${filas.length}` };
    const n = filas.length;
    const formula = (f, v) => ({ t: 'n', f, v, z: '#,##0.00' });
    const resumen = XLSX.utils.aoa_to_sheet([
      ['Ya tenías', plata(r.inicial)],
      ['Entró', formula(`SUM(Caja!C2:C${n})`, r.entro)],
      ['Salió', formula(`SUM(Caja!D2:D${n})`, r.salio)],
      ['Te queda', formula('B1+B2-B3', r.queda)],
      ...(r.dudas.length ? [[], [`Quedaron ${r.dudas.length} renglones sin ubicar, que no están sumados`]] : []),
    ]);
    resumen['!cols'] = [{ wch: 14 }, { wch: 18 }];
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, resumen, 'Resumen');
    XLSX.utils.book_append_sheet(libro, caja, 'Caja');
    XLSX.writeFile(libro, `${estado.nombre.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'caja'} ordenada.xlsx`);
  } catch (e) {
    $('error').textContent = ERRORES[e.message] || 'No pude armar el archivo. Volvé a probar.';
    $('error').hidden = false;
  } finally { boton.disabled = false; }
}

const abrirArchivo = (f) => f && abrir(f.name, () => hojasDeArchivo(f, traerXLSX));

$('elegir').addEventListener('change', (e) => abrirArchivo(e.target.files[0]));
$('ejemplo').addEventListener('click', () => abrir('Ejemplo: Almacén La Esquina, marzo', async () => [{ nombre: 'Marzo', filas: filasDeTexto(EJEMPLO) }], true));
$('otra').addEventListener('click', () => {
  turno++;
  estado = { ...vacio };
  $('error').hidden = true;
  pintar();
  window.scrollTo({ top: 0 });
  $('elegir').focus({ preventScroll: true });
});
$('girar').addEventListener('click', () => { estado.girar = !estado.girar; pintar(); });
$('bajar').addEventListener('click', bajar);
$('ver-todos').addEventListener('toggle', () => estado.hojas && pintar());

let encima = 0;
const conArchivo = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (conArchivo(e)) { encima++; $('hoja').classList.add('encima'); } });
addEventListener('dragleave', (e) => { if (conArchivo(e) && --encima <= 0) { encima = 0; $('hoja').classList.remove('encima'); } });
addEventListener('dragover', (e) => { if (conArchivo(e)) e.preventDefault(); });
addEventListener('drop', (e) => {
  if (!conArchivo(e)) return;
  e.preventDefault(); encima = 0; $('hoja').classList.remove('encima');
  abrirArchivo(e.dataTransfer.files[0]);
});
addEventListener('paste', (e) => {
  const f = e.clipboardData?.files?.[0];
  const t = e.clipboardData?.getData('text/plain');
  if (t && /[\t;,]/.test(t) && /\d/.test(t)) { e.preventDefault(); abrir('Lo que pegaste', async () => [{ nombre: 'Pegado', filas: filasDeTexto(t) }]); }
  else if (f) { e.preventDefault(); abrirArchivo(f); }
});

pintar();
// caja.pedromramon.com/#ejemplo abre directo con la planilla de muestra.
if (location.hash === '#ejemplo') $('ejemplo').click();
