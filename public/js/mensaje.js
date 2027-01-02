// Mensaje de WhatsApp con lo que se encontró en la planilla.
// Lleva solo cantidades: nunca importes, detalles, nombres de hojas ni del archivo.
import { hacerCuenta } from './caja.js';

const TELEFONO = '5492617624783';
const SALUDO = 'Hola Pedro, probé el Panel de Caja y quiero ordenar mi planilla.';

const cuantos = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n.toLocaleString('es-AR')} ${varios}`);

/** Lo que tiene la planilla en sí, aunque la persona ya haya contestado las dudas en pantalla. */
export function problemas(hojas) {
  const act = hojas.filter((h) => h.activa);
  const r = hacerCuenta(hojas);
  const motivo = (m) => act.reduce((t, h) => t + h.ignorados.filter((x) => x.motivo === m).length, 0);
  return [
    [r.dudas.length, 'renglón que no se sabe si entró o salió', 'renglones que no se sabe si entraron o salieron'],
    [act.reduce((t, h) => t + h.totalesMal.length, 0), 'total escrito que no coincide con sus renglones', 'totales escritos que no coinciden con sus renglones'],
    [r.contados.filter((m) => m.repetido).length, 'renglón que parece repetido', 'renglones que parecen repetidos'],
    [motivo('ilegible'), 'importe que no se puede leer', 'importes que no se pueden leer'],
    [motivo('pendiente'), 'importe sin cobrar o sin pagar', 'importes sin cobrar o sin pagar'],
    [motivo('otra'), 'importe en otra moneda', 'importes en otra moneda'],
    [act.filter((h) => h.avisos.includes('sin-titulos')).length, 'hoja con columnas sin título', 'hojas con columnas sin título'],
    [act.filter((h) => h.avisos.includes('cortada')).length, 'hoja demasiado grande para leerla entera', 'hojas demasiado grandes para leerlas enteras'],
  ].filter(([n]) => n).map((p) => cuantos(...p));
}

/** hojas = null arma el mensaje sin resumen (todavía no hay planilla, o es la de ejemplo). */
export function textoWhatsApp(hojas) {
  const act = hojas?.filter((h) => h.activa) ?? [];
  if (!act.length) return SALUDO;
  // También cuentan los que no se sumaron (fiado, otra moneda), pero no los totales.
  const filas = (h) => [...h.movimientos, ...h.ignorados.filter((x) => x.motivo !== 'total')].map((m) => m.fila);
  const renglones = act.reduce((t, h) => t + new Set(filas(h)).size, 0);
  const l = problemas(hojas);
  return [
    SALUDO, '',
    `Tiene ${cuantos(act.length, 'hoja', 'hojas')} y ${cuantos(renglones, 'renglón', 'renglones')} con importes.`,
    ...(l.length ? ['Encontró:', ...l.map((x) => `- ${x}`)] : ['No encontró errores.']),
  ].join('\n');
}

export const enlaceWhatsApp = (hojas) => `https://wa.me/${TELEFONO}?text=${encodeURIComponent(textoWhatsApp(hojas))}`;
