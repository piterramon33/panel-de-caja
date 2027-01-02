import test from 'node:test';
import assert from 'node:assert/strict';
import { leerPlanilla } from '../public/js/caja.js';
import { filasDeTexto } from '../public/js/leer.js';
import { textoWhatsApp, enlaceWhatsApp } from '../public/js/mensaje.js';

const leer = (hojas) => leerPlanilla(Object.entries(hojas).map(([nombre, t]) => ({ nombre, filas: filasDeTexto(t) })));
const SALUDO = 'Hola Pedro, probé el Panel de Caja y quiero ordenar mi planilla.';

const LIO = leer({
  'Kiosco Ramírez': [
    'Fecha;Detalle;Monto',
    '01/03/2026;Venta mostrador;71111',
    '02/03/2026;Zulema Quiroga;72222',
    '02/03/2026;Anselmo;73333',
    '03/03/2026;Compra harina Molino;74444',
    '03/03/2026;Compra harina Molino;74444',
    '04/03/2026;Venta Ofelia fiado;75555',
    '05/03/2026;Venta Brígida;U$S 7666',
    '06/03/2026;Venta Casilda;7x8?8',
  ].join('\n'),
  'Abril Norma': [
    'Detalle;Ingreso;Egreso',
    'Venta Tobías;76111;',
    'Venta Elvira;77222;',
    'TOTAL;99999;',
  ].join('\n'),
});

test('cuenta cada problema de la planilla', () => {
  assert.equal(textoWhatsApp(LIO), [
    SALUDO, '',
    'Tiene 2 hojas y 10 renglones con importes.',
    'Encontró:',
    '- 2 renglones que no se sabe si entraron o salieron',
    '- 1 total escrito que no coincide con sus renglones',
    '- 1 renglón que parece repetido',
    '- 1 importe que no se puede leer',
    '- 1 importe sin cobrar o sin pagar',
    '- 1 importe en otra moneda',
  ].join('\n'));
});

test('el mensaje no lleva importes, detalles ni nombres de hojas', () => {
  const t = textoWhatsApp(LIO);
  for (const h of LIO) {
    for (const palabra of h.nombre.split(' ')) assert.ok(!t.includes(palabra), palabra);
    for (const m of [...h.movimientos, ...h.ignorados]) {
      for (const palabra of m.desc.split(/\s+/).filter((x) => x.length > 3 && x !== 'Venta')) assert.ok(!t.includes(palabra), palabra);
      assert.ok(!m.importe || !t.includes(m.importe), m.importe);
    }
  }
  assert.ok(!/\d{3}|\$/.test(t), 'no hay ningún número de tres cifras ni signo pesos');
});

test('planilla sin problemas, sin planilla y hojas destildadas', () => {
  const bien = leer({ Caja: 'Detalle;Ingreso;Egreso\nVenta;100;\nLuz;;40' });
  assert.equal(textoWhatsApp(bien), `${SALUDO}\n\nTiene 1 hoja y 2 renglones con importes.\nNo encontró errores.`);
  assert.equal(textoWhatsApp(null), SALUDO);
  const una = LIO.map((h, i) => ({ ...h, activa: i === 1 }));
  assert.match(textoWhatsApp(una), /Tiene 1 hoja y 2 renglones/);
  assert.doesNotMatch(textoWhatsApp(una), /otra moneda/);
  assert.equal(textoWhatsApp(LIO.map((h) => ({ ...h, activa: false }))), SALUDO);
});

test('el enlace lleva el mensaje completo, con renglones y tildes', () => {
  const u = new URL(enlaceWhatsApp(LIO));
  assert.equal(u.host + u.pathname, 'wa.me/5492617624783');
  assert.equal(u.searchParams.get('text'), textoWhatsApp(LIO));
});
