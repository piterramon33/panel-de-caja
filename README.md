# Panel de Caja

Pasás tu planilla desordenada y te dice cuánto entró, cuánto salió y cuánto te queda.

**Probala: [caja.pedromramon.com](https://caja.pedromramon.com)** ([con una planilla de ejemplo](https://caja.pedromramon.com/#ejemplo))

![Resultado con la planilla de ejemplo](docs/captura.png)

*In English: drop in a messy cash spreadsheet and get what came in, what went out and what is left. It runs entirely in the browser, with no upload and no build step. When it can't tell whether a row is income or expense, it asks instead of guessing.*

Es la puerta de entrada a Planillas Rescue, el servicio de [PMR Studio](https://pmr-studio.com) para ordenar planillas de negocios.

## Qué entiende

- **Archivos:** `.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.ods`, `.csv`, `.tsv`, o celdas pegadas desde Google Sheets.
- **Importes** escritos de cualquier manera: `$ 1.500,50`, `1,500.50`, `(500)`, `500-`, `15 mil`, `1.500.-`.
- **Formas de llevar la caja:** dos columnas (Ingreso y Egreso), una sola con signo, una columna de tipo, secciones una debajo de la otra, tablas una al lado de la otra, una hoja para ventas y otra para gastos, ventas por medio de pago, extractos con saldo.
- **El desorden de siempre:** títulos arriba, filas vacías, encabezados repetidos, fechas que se escriben una sola vez por día.

## En qué se fue la plata

Agrupa las salidas por rubro (alquiler, mercadería, sueldos, impuestos y otros) según las palabras del detalle. Si un renglón no dice nada conocido, o nombra dos rubros, queda en «Sin clasificar». Cada rubro se abre para ver qué renglones tiene.

## Qué hace para no darte un número equivocado

- No suma totales, subtotales ni la columna de saldo.
- Aparta lo fiado o pendiente, lo anulado, lo que está en otra moneda y los importes que no puede leer. Todo queda a la vista en «Lo que no sumé».
- Si no sabe si un renglón entró o salió, lo deja afuera y te pregunta.
- El saldo inicial se suma a lo que te queda, no a lo que entró. Con varias hojas cuenta solo el primero.
- Te avisa si un total escrito en la planilla no coincide con sus renglones, y si hay renglones que parecen repetidos.
- Siempre dice qué columnas tomó, y se puede dar vuelta con un toque.

## Privacidad

La planilla se lee en el navegador. No hay servidor, cuentas ni estadísticas, y la política de seguridad del sitio (`connect-src 'none'`) le impide a la página mandar datos afuera.

El botón de WhatsApp abre un mensaje ya escrito con cantidades (hojas, renglones, dudas, totales que no cierran). No incluye importes, detalles ni nombres, y solo sale si la persona toca el botón.

## Límites

- No convierte monedas: los dólares quedan aparte.
- No lee PDF ni fotos.
- No entiende calendarios ni planillas con un día por columna.
- Lee hasta 50.000 filas y 60 columnas por hoja, y archivos de hasta 15 MB. Si una hoja no entra completa, avisa.
- Cuando no hay columnas claras se guía por palabras del detalle («luz», «venta», «alquiler»). Conviene mirar «Renglón por renglón» antes de tomar decisiones.

## Usarla en tu compu

No hay nada que instalar ni compilar. Hace falta servirla, porque usa módulos de JavaScript:

```
npm start    # http://localhost:8090 (usa Python)
npm test     # Node 22 o más nuevo
```

```
public/js/caja.js     lee las hojas y hace la cuenta (sin pantalla ni red)
public/js/leer.js     pasa archivos y texto pegado a celdas
public/js/gastos.js   agrupa las salidas por rubro
public/js/mensaje.js  el mensaje de WhatsApp, solo con cantidades
public/js/app.js      la pantalla
public/js/ejemplo.js  planilla inventada de muestra
test/                 pruebas con totales sacados a mano
```

caja.pedromramon.com se actualiza solo con cada `git push` a `main`. El `.htaccess` de la raíz deja a la vista solo `public/`. En otro hosting alcanza con subir el contenido de esa carpeta.

## Licencia

MIT. Incluye [SheetJS](https://sheetjs.com) 0.20.3 (Apache 2.0) y la tipografía [Gabarito](https://github.com/naipefoundry/gabarito) (OFL 1.1).
