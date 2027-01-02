// En qué se fue la plata: agrupa las salidas por lo que dice el detalle.
// Si el detalle no dice nada conocido, o nombra dos rubros, queda en "Sin clasificar".
import { norm } from './caja.js';

export const SIN_CLASIFICAR = 'Sin clasificar';

const RUBROS = [
  ['Mercadería e insumos', /\b(mercaderias?|insumos?|materiales|materia prima|proveedor(es)?|mayoristas?|harinas?|azucar|aceite|leche|quesos?|carnes?|pollos?|verduras?|frutas?|huevos|bebidas?|gaseosas?|telas?|packaging|envases)\b/],
  ['Alquiler y expensas', /\b(alquiler(es)?|expensas)\b/],
  ['Luz, gas, agua e internet', /\b(luz|electricidad|gas|garrafas?|agua|internet|wifi|telefonos?|celular|edenor|edesur|edemsa|epec|metrogas|ecogas|aysa)\b/],
  ['Sueldos', /\b(sueldos?|salarios?|jornal(es)?|aguinaldos?|emplead[oa]s?|quincenas?|cargas sociales)\b/],
  ['Impuestos', /\b(impuestos?|monotributo|afip|arca|iibb|ingresos brutos|rentas|municipal(idad)?|tasas?|iva|autonomos)\b/],
  ['Fletes y combustible', /\b(fletes?|envios?|correo|cadete|nafta|combustible|gasoil|ypf|peajes?|estacionamiento)\b/],
  ['Arreglos y limpieza', /\b(reparacion(es)?|arreglos?|mantenimiento|limpieza|plomero|electricista|repuestos?)\b/],
  ['Banco y comisiones', /\b(comision(es)?|intereses|posnet|mantenimiento de cuenta|gastos? bancarios?)\b/],
  ['Contador y honorarios', /\b(contador(a)?|honorarios|abogad[oa]|escriban[oa])\b/],
  ['Publicidad', /\b(publicidad|folletos?|anuncios?|instagram|facebook)\b/],
  ['Seguros', /\bseguros?\b/],
  ['Retiros', /\bretiros?\b/],
];

export function rubroDe(desc) {
  const n = norm(desc);
  const l = RUBROS.filter(([, re]) => re.test(n));
  if (l.length === 1) return l[0][0];
  // "Compra" sola no dice de qué, pero alcanza para separarla del resto.
  if (!l.length && /^(compras?|compre|compramos)\b/.test(n)) return 'Otras compras';
  return SIN_CLASIFICAR;
}

/** contados = lo que devuelve hacerCuenta. Los rubros van de mayor a menor y lo que no se sabe, al final. */
export function agruparGastos(contados) {
  const m = new Map();
  let total = 0;
  for (const x of contados) {
    if (x.dir !== 'sale') continue;
    const k = rubroDe(x.desc), c = Math.round(x.monto * 100);
    if (!m.has(k)) m.set(k, { rubro: k, suma: 0, renglones: [] });
    const g = m.get(k);
    g.suma += c; g.renglones.push(x); total += c;
  }
  const ultimo = (g) => (g.rubro === SIN_CLASIFICAR ? 1 : 0);
  return [...m.values()]
    .sort((a, b) => ultimo(a) - ultimo(b) || b.suma - a.suma)
    .map((g) => ({ ...g, suma: g.suma / 100, parte: total ? g.suma / total : 0, renglones: g.renglones.sort((a, b) => b.monto - a.monto) }));
}
