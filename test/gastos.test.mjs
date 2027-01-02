import test from 'node:test';
import assert from 'node:assert/strict';
import { leerPlanilla, hacerCuenta } from '../public/js/caja.js';
import { filasDeTexto } from '../public/js/leer.js';
import { EJEMPLO } from '../public/js/ejemplo.js';
import { rubroDe, agruparGastos } from '../public/js/gastos.js';

test('el detalle dice el rubro, y si no está claro no se adivina', () => {
  const casos = {
    'Harina y azúcar': 'Mercadería e insumos', LUZ: 'Luz, gas, agua e internet', 'Alquiler local': 'Alquiler y expensas',
    'Pago flete Rosario': 'Fletes y combustible', 'Sueldo Marta': 'Sueldos', 'Ingresos Brutos marzo': 'Impuestos',
    'Compra varios': 'Otras compras', 'Compra de mercadería': 'Mercadería e insumos',
    'Flete de mercadería': 'Sin clasificar', 'Juan Pérez': 'Sin clasificar', 'Gastón Luzuriaga': 'Sin clasificar', '': 'Sin clasificar',
  };
  for (const [d, r] of Object.entries(casos)) assert.equal(rubroDe(d), r, d);
});

const gastos = (t, corr, girar) => {
  const r = hacerCuenta(leerPlanilla([{ nombre: 'Hoja1', filas: filasDeTexto(t) }]), corr, girar);
  return { r, g: agruparGastos(r.contados) };
};

test('planilla de ejemplo: los rubros suman justo lo que salió', () => {
  const { r, g } = gastos(EJEMPLO);
  assert.deepEqual(g.map((x) => [x.rubro, x.suma, x.renglones.length]), [
    ['Alquiler y expensas', 120000, 1],
    ['Mercadería e insumos', 64300.5, 1],
    ['Luz, gas, agua e internet', 38900, 1],
    ['Fletes y combustible', 36000, 2],
  ]);
  assert.equal(g.reduce((t, x) => t + Math.round(x.suma * 100), 0), Math.round(r.salio * 100));
  assert.ok(Math.abs(g.reduce((t, x) => t + x.parte, 0) - 1) < 1e-9);
});

test('sin clasificar va al final aunque sea lo más grande, y las correcciones cambian el grupo', () => {
  const t = 'Detalle;Ingreso;Egreso\nVenta;900;\nJuan;;500\nLuz;;40\nNafta;;60';
  assert.deepEqual(gastos(t).g.map((x) => x.rubro), ['Fletes y combustible', 'Luz, gas, agua e internet', 'Sin clasificar']);
  const id = gastos(t).r.contados.find((m) => m.desc === 'Juan').id;
  assert.deepEqual(gastos(t, { [id]: 'no' }).g.map((x) => x.suma), [60, 40]);
  assert.deepEqual(gastos(t, {}, true).g.map((x) => x.suma), [900]);
  assert.deepEqual(agruparGastos([]), []);
});
