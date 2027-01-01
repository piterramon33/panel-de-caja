import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { leerMonto, leerFecha, dirDeDetalle, leerPlanilla, hacerCuenta } from '../public/js/caja.js';
import { filasDeTexto, hojasDeLibro, hojasDeArchivo } from '../public/js/leer.js';

const XLSX = createRequire(import.meta.url)('../public/vendor/xlsx.full.min.js');
const s = (v) => ({ t: 's', v });
const monto = (v) => { const m = leerMonto(typeof v === 'number' ? { t: 'n', v } : s(v)); return m.tipo === 'ok' ? m.v : m.tipo; };

// Una planilla escrita como texto, con ; entre columnas.
const cuenta = (hojas, corr, girar) => {
  const lista = typeof hojas === 'string' ? { Hoja1: hojas } : hojas;
  const leidas = leerPlanilla(Object.entries(lista).map(([nombre, t]) => ({ nombre, filas: filasDeTexto(t) })));
  return { ...hacerCuenta(leidas, corr, girar), hojas: leidas };
};
const da = (r, entro, salio, queda, dudas = 0) =>
  assert.deepEqual([r.entro, r.salio, r.queda, r.dudas.length], [entro, salio, queda, dudas]);
const motivos = (r) => r.hojas.flatMap((h) => h.ignorados.map((x) => x.motivo)).sort();

test('importes escritos de cualquier manera', () => {
  const casos = {
    '1500': 1500, '$ 1.500': 1500, '1.500,50': 1500.5, '1,500.50': 1500.5, '1.234.567': 1234567, '1,234,567.8': 1234567.8,
    '1500.5': 1500.5, '1500,5': 1500.5, '1.500': 1500, '1,500': 1500, '0,500': 0.5, '(500)': -500, '500-': -500, '-$ 500': -500,
    '$-500': -500, '−500': -500, '1.500.-': 1500, '1500,-': 1500, '15 mil': 15000, '15k': 15000, '1,5 millones': 1500000,
    '1 500': 1500, 'AR$ 200': 200, '200 pesos': 200, '+300': 300,
    '-': 'vacio', '': 'vacio', 'USD 100': 'otra', 'u$s 50': 'otra', '€ 20': 'otra',
    'hola': 'no', '12.34.56': 'no', '3 x 500': 'no', '20 30': 'no', '15/03': 'no',
  };
  for (const [k, v] of Object.entries(casos)) assert.equal(monto(k), v, k);
  assert.equal(monto(1500.25), 1500.25);
});

test('fechas', () => {
  const f = (v) => leerFecha(s(v));
  assert.equal(f('3/5/26'), '03/05/2026');
  assert.equal(f('03-05-2026'), '03/05/2026');
  assert.equal(f('2026-05-03'), '03/05/2026');
  assert.equal(f('5 de marzo'), '05/03');
  assert.equal(f('5-mar-26'), '05/03/2026');
  assert.equal(f('martes 5/3'), '05/03');
  assert.equal(f('45/13/2026'), null);
  assert.equal(f('hola'), null);
});

test('el detalle orienta solo cuando es claro', () => {
  assert.equal(dirDeDetalle('Venta de mercadería'), 'entra');
  assert.equal(dirDeDetalle('compra para la venta'), 'sale');
  assert.equal(dirDeDetalle('Luz marzo'), 'sale');
  assert.equal(dirDeDetalle('pago cliente Gómez'), 'entra');
  assert.equal(dirDeDetalle('Pago ingresos brutos'), 'sale');
  assert.equal(dirDeDetalle('Pago Juan'), null);
  assert.equal(dirDeDetalle('Juan'), null);
});

test('columnas Ingreso y Egreso, con título arriba, saldo y total', () => {
  const r = cuenta(`CAJA MARZO;;;;
;;;;
Fecha;Detalle;Ingresos;Egresos;Saldo
1/3;Ventas;10.000;;10.000
2/3;Luz;;2.500;7.500
3/3;Ventas;5.000,50;;12.500,50
;TOTAL;15.000,50;2.500;12.500,50`);
  da(r, 15000.5, 2500, 12500.5);
  assert.deepEqual(motivos(r), ['total', 'total']);
  assert.equal(r.hojas[0].totalesMal.length, 0);
});

test('avisa cuando el total escrito no coincide', () => {
  const r = cuenta(`Fecha;Detalle;Entrada;Salida
1/3;Ventas;10000;
2/3;Ventas;5000;
2/3;Gas;;1000
;Total;12000;1000`);
  da(r, 15000, 1000, 14000);
  assert.deepEqual(r.hojas[0].totalesMal.map((t) => [t.dice, t.da]), [[12000, 15000]]);
});

test('egresos cargados en negativo dentro de su columna', () => {
  da(cuenta(`Concepto;Ingreso;Egreso
Venta;1000;
Luz;;-300
Gas;;-200`), 1000, 500, 500);
});

test('una sola columna con signo', () => {
  const r = cuenta(`Fecha;Concepto;Importe
1/3;Ventas del día;8000
2/3;Alquiler;-5000
3/3;Turno Ana;1200`);
  da(r, 9200, 5000, 4200);
});

test('con signo, un gasto cargado en positivo queda como duda', () => {
  const r = cuenta(`Fecha;Concepto;Importe
1/3;Ventas del día;8000
2/3;Alquiler;-5000
3/3;Luz;1200`);
  da(r, 8000, 5000, 3000, 1);
});

test('columna Tipo', () => {
  da(cuenta(`Fecha;Tipo;Detalle;Monto
1/3;Ingreso;Juan;500
2/3;Egreso;Juan;200
3/3;INGRESO;Seña;100`), 600, 200, 400);
  da(cuenta(`Fecha;Tipo;Detalle;Monto
1/3;E;Juan;500
2/3;S;Ana;200`), 500, 200, 300);
  da(cuenta(`Fecha;Tipo;Detalle;Monto
1/3;I;Juan;500
2/3;E;Ana;200`), 500, 200, 300);
});

test('título "Ingreso/Egreso" como columna de tipo', () => {
  da(cuenta(`Fecha;Ingreso/Egreso;Detalle;Monto
1/3;ingreso;Juan;500
2/3;egreso;Ana;200`), 500, 200, 300);
});

test('sin tipo ni signo: el detalle ubica lo claro y pregunta el resto', () => {
  const r = cuenta(`Fecha;Detalle;Monto
1/3;Venta mostrador;5000
1/3;Compra harina;1800
2/3;Juan;700`);
  da(r, 5000, 1800, 3200, 1);
  const id = r.dudas[0].id;
  da(cuenta(`Fecha;Detalle;Monto
1/3;Venta mostrador;5000
1/3;Compra harina;1800
2/3;Juan;700`, { [id]: 'entra' }), 5700, 1800, 3900);
});

test('secciones una debajo de la otra', () => {
  da(cuenta(`INGRESOS;
Concepto;Importe
Feria;3000
Encargo Ana;2000
Total;5000
;
GASTOS;
Concepto;Importe
Cajas;400
Bolsas;100
Total;500`), 5000, 500, 4500);
});

test('secciones dentro de la misma tabla', () => {
  da(cuenta(`Concepto;Importe
INGRESOS;
Feria;3000
GASTOS;
Cajas;400`), 3000, 400, 2600);
});

test('dos tablas una al lado de la otra', () => {
  const r = cuenta(`VENTAS;;;;GASTOS;;
Fecha;Detalle;Importe;;Fecha;Detalle;Importe
1/3;Ana;1000;;1/3;Cajas;300
2/3;Beto;2000;;;;
;Total;3000;;;Total;300`);
  da(r, 3000, 300, 2700);
});

test('rótulos INGRESOS | EGRESOS arriba de los títulos', () => {
  da(cuenta(`INGRESOS;;EGRESOS;
Concepto;Monto;Concepto;Monto
Ana;1000;Cajas;300
Beto;500;Bolsas;50`), 1500, 350, 1150);
});

test('INGRESOS | EGRESOS sin títulos: la plata está al lado del texto', () => {
  da(cuenta(`INGRESOS;;EGRESOS;
Ana;1000;Cajas;300
Beto;500;Bolsas;50`), 1500, 350, 1150);
});

test('saldo inicial: suma a lo que queda, no a lo que entró', () => {
  const r = cuenta(`Fecha;Detalle;Ingreso;Egreso
1/3;Saldo inicial;20.000;
1/3;Ventas;5.000;
2/3;Gas;;1.000`);
  da(r, 5000, 1000, 24000);
  assert.equal(r.inicial, 20000);
  da(cuenta(`Caja inicial;20000;
;;
Detalle;Ingreso;Egreso
Ventas;5000;
Gas;;1000`), 5000, 1000, 24000);
});

test('varias hojas: el saldo inicial de la segunda no se cuenta otra vez', () => {
  const r = cuenta({
    Enero: 'Detalle;Ingreso;Egreso\nSaldo inicial;100;\nVentas;1000;\nGas;;300',
    Febrero: 'Detalle;Ingreso;Egreso\nSaldo anterior;800;\nVentas;500;\nGas;;200',
    Resumen: 'Detalle;Ingreso;Egreso\nEnero;1000;300\nFebrero;500;200',
  });
  da(r, 1500, 500, 1100);
  assert.equal(r.hojas.find((h) => h.nombre === 'Resumen').activa, false);
});

test('hojas llamadas Ventas y Gastos', () => {
  da(cuenta({ Ventas: 'Fecha;Quien;Monto\n1/3;Ana;900\n2/3;Beto;100', Gastos: 'Fecha;Detalle;Monto\n1/3;Cajas;250' }), 1000, 250, 750);
});

test('lo no cobrado y lo anulado no entra en la cuenta', () => {
  const r = cuenta(`Fecha;Cliente;Ingreso;Egreso;Estado
1/3;Ana;1000;;Cobrado
2/3;Beto;700;;Pendiente
3/3;Caro;300;;anulado
4/3;Dani;200;;ok`);
  da(r, 1200, 0, 1200);
  assert.deepEqual(motivos(r), ['anulado', 'pendiente']);
});

test('columna Pagado con sí y no', () => {
  da(cuenta(`Detalle;Venta;Pagado
Torta Ana;1000;si
Torta Beto;700;no`), 1000, 0, 1000);
});

test('lista de deudores: lo pagado entró', () => {
  da(cuenta(`Cliente;Total;Pagó;Debe
Ana;1000;600;400
Beto;500;500;`), 1100, 0, 1100);
});

test('dólares e importes ilegibles se apartan', () => {
  const r = cuenta(`Detalle;Ingreso;Egreso
Venta;1000;
Venta exterior;USD 50;
Venta;ver con Ana;`);
  da(r, 1000, 0, 1000);
  assert.deepEqual(motivos(r), ['ilegible', 'otra']);
});

test('Debe y Haber: libro de caja por defecto, y se puede dar vuelta', () => {
  const t = 'Fecha;Concepto;Debe;Haber\n1/3;Ana;1000;\n2/3;Cajas;;400';
  const r = cuenta(t);
  da(r, 1000, 400, 600);
  assert.ok(r.hojas[0].avisos.includes('debe-haber'));
  da(cuenta(t, {}, true), 400, 1000, -600);
});

test('extracto de banco: el saldo decide, también con lo más nuevo arriba', () => {
  da(cuenta(`Fecha;Concepto;Débito;Crédito;Saldo
1/3;Transf A;;1000;1500
2/3;Comisión;100;;1400
3/3;Transf B;;600;2000
4/3;Servicio;500;;1500`), 1600, 600, 1500);
  da(cuenta(`Fecha;Concepto;Débito;Crédito;Saldo
4/3;Servicio;500;;1500
3/3;Transf B;;600;2000
2/3;Comisión;100;;1400
1/3;Transf A;;1000;1500`), 1600, 600, 1500);
  // Acá Debe es lo que sale: lo dice la columna de saldo.
  const r = cuenta(`Fecha;Concepto;Debe;Haber;Saldo
1/3;A;;1000;1000
2/3;B;100;;900
3/3;C;;600;1500
4/3;D;500;;1000`);
  da(r, 1600, 600, 1000);
});

test('ventas por medio de pago con gastos al lado', () => {
  da(cuenta(`Fecha;Efectivo;Mercado Pago;Tarjeta de crédito;Total;Gastos
1/3;1000;500;200;1700;300
2/3;800;0;100;900;`), 2600, 300, 2300);
});

test('sin títulos de columna', () => {
  const r = cuenta(`1/3;venta;1000
2/3;luz;300
3/3;venta;500`);
  da(r, 1500, 300, 1200);
});

test('total sin rótulo al pie', () => {
  da(cuenta(`Fecha;Detalle;Ingreso;Egreso
1/3;Ana;1000;
2/3;Beto;500;
;;1500;`), 1500, 0, 1500);
});

test('encabezado repetido a mitad de la planilla y filas vacías', () => {
  da(cuenta(`Fecha;Detalle;Ingreso;Egreso
1/3;Ana;1000;

Fecha;Detalle;Ingreso;Egreso
2/3;Beto;500;
3/3;Gas;;200`), 1500, 200, 1300);
});

test('Total Energies es una estación, no un total', () => {
  da(cuenta('Detalle;Ingreso;Egreso\nVenta;1000;\nTotal Energies nafta;;400'), 1000, 400, 600);
});

test('marca posibles repetidos sin sacarlos', () => {
  const r = cuenta(`Fecha;Detalle;Ingreso;Egreso
1/3;Pago flete Rosario;;900
1/3;Pago flete Rosario;;900
1/3;Venta;50;
1/3;Venta;50;`);
  da(r, 100, 1800, -1700);
  assert.equal(r.contados.filter((m) => m.repetido).length, 1);
});

test('centavos exactos', () => {
  da(cuenta('Detalle;Ingreso;Egreso\na;0,1;\nb;0,2;\nc;;0,3'), 0.3, 0.3, 0);
});

test('comillas, comas y sep= en CSV', () => {
  da(cuenta('Detalle,Ingreso,Egreso\n"Torta, grande","1.500,50",\nLuz,,"$ 1,000.50"'), 1500.5, 1000.5, 500);
  da(cuenta('sep=;\r\nDetalle;Ingreso;Egreso\r\nA;5;\r\n'), 5, 0, 5);
});

test('un Excel de verdad, con fechas, texto en los importes y hoja oculta', async () => {
  const wb = XLSX.utils.book_new();
  const h = XLSX.utils.aoa_to_sheet([
    ['Mi negocio'], [],
    ['Fecha', 'Detalle', 'Entró', 'Salió'],
    [{ t: 'n', v: 46082, z: 'dd/mm/yyyy' }, 'Ventas', 12500.75, null],
    [null, 'Harina', null, '$ 3.200,50'],
    ['3/3', 'Ventas', '1.500', null],
    [null, 'Venta afuera', { t: 'n', v: 100, z: '[$USD] #,##0' }, null],
    ['TOTAL', null, { t: 'n', f: 'SUM(C4:C6)', v: 14000.75 }, null],
  ]);
  XLSX.utils.book_append_sheet(wb, h, 'Marzo');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Detalle', 'Entró', 'Salió'], ['x', 999, null]]), 'Vieja');
  wb.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 1 }] };
  for (const tipo of ['xlsx', 'biff8', 'ods']) {
    let buf = XLSX.write(wb, { type: 'array', bookType: tipo });
    if (tipo === 'ods') buf = conMonedaDeLibreOffice(buf);
    const ext = tipo === 'biff8' ? 'xls' : tipo;
    const archivo = { name: `caja.${ext}`, size: buf.byteLength, arrayBuffer: async () => buf };
    const hojas = leerPlanilla(await hojasDeArchivo(archivo, async () => XLSX));
    const r = hacerCuenta(hojas);
    assert.deepEqual([r.entro, r.salio, r.queda], [14000.75, 3200.5, 10800.25], tipo);
    assert.equal(r.contados[0].fecha, '01/03/2026', tipo);
    assert.equal(r.contados[1].fecha, '01/03/2026', tipo);
  }
});

// Al escribir .ods la librería pierde la moneda; acá se pone como la guarda LibreOffice.
function conMonedaDeLibreOffice(buf) {
  const zip = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
  const xml = new TextDecoder().decode(new Uint8Array(XLSX.CFB.find(zip, 'content.xml').content));
  const nuevo = xml.replace(/office:value-type="float" office:value="100"([^>]*)><text:p>[^<]*</,
    'office:value-type="currency" office:currency="USD" office:value="100"$1><text:p>USD 100<');
  assert.notEqual(nuevo, xml);
  XLSX.CFB.utils.cfb_add(zip, '/content.xml', new TextEncoder().encode(nuevo));
  const b = XLSX.CFB.write(zip, { type: 'array', fileType: 'zip' });
  return b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : Uint8Array.from(b).buffer;
}

test('un negativo suelto entre salidas se pregunta', () => {
  da(cuenta('Detalle;Entró;Salió\nVenta;1000;\nLuz;;200\nGas;;100\nEnvases;;(50)'), 1000, 300, 700, 1);
});

test('una fila de texto con palabras de encabezado no corta la tabla', () => {
  const r = cuenta('Detalle;Ingreso;Egreso;Forma\nVenta;1000;;efectivo\nVenta Ana;ver;;efectivo\nVenta;500;;tarjeta\nLuz;;200;efectivo');
  da(r, 1500, 200, 1300);
  assert.deepEqual(motivos(r), ['ilegible']);
});

test('el total escrito puede incluir el saldo inicial', () => {
  const r = cuenta('Detalle;Ingreso;Egreso\nSaldo inicial;100;\nA;50;\nB;50;\nTotal;200;');
  da(r, 100, 0, 200);
  assert.equal(r.hojas[0].totalesMal.length, 0);
});

test('la planilla de ejemplo da la cuenta hecha a mano', async () => {
  const { EJEMPLO } = await import('../public/js/ejemplo.js');
  const r = cuenta({ Marzo: EJEMPLO });
  // 182.500 + 151.200 + 85.000 + 203.750 = 622.450
  // 64.300,50 + 38.900 + 120.000 + 18.000 + 18.000 = 259.200,50
  da(r, 622450, 259200.5, 408249.5, 1);
  assert.equal(r.inicial, 45000);
  assert.deepEqual(motivos(r), ['otra', 'pendiente', 'total', 'total', 'total', 'total']);
  assert.equal(r.contados.filter((m) => m.repetido).length, 1);
  assert.equal(r.hojas[0].totalesMal.length, 1);
});

test('avisa si una hoja no entra completa', () => {
  const hoja = (fila) => {
    const h = XLSX.utils.aoa_to_sheet([['Detalle', 'Ingreso', 'Egreso'], ['Venta', 10, null]]);
    if (fila) h[`B${fila}`] = { t: 'n', v: 5 };
    h['!ref'] = 'A1:C60000';
    return leerPlanilla(hojasDeLibro(XLSX, { SheetNames: ['a'], Sheets: { a: h } }))[0];
  };
  assert.deepEqual(hoja(null).avisos, []);
  assert.deepEqual(hoja(55000).avisos, ['cortada']);
});

test('CSV en Windows-1252, formatos no admitidos y archivos sin plata', async () => {
  const bytes = Uint8Array.from('Descripción;Ingreso;Egreso\nCafé;1.500;\n', (c) => c.charCodeAt(0));
  const f = (name, b) => ({ name, size: b.length, arrayBuffer: async () => b.buffer });
  const [h] = leerPlanilla(await hojasDeArchivo(f('a.csv', bytes)));
  assert.equal(h.movimientos[0].desc, 'Café');
  await assert.rejects(hojasDeArchivo(f('a.pdf', bytes)), /formato/);
  assert.deepEqual(leerPlanilla([{ nombre: 'x', filas: filasDeTexto('Nombre;Mail\nAna;a@b') }]), []);
  assert.deepEqual(leerPlanilla([{ nombre: 'x', filas: [] }]), []);
});
