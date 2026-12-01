# Caídas de la 4.26.272 (QA con datos reales, 1/12/2026) — rama claude/caidas-273

Base: 31ec1481d (4.26.272). Sin bump, sin push.

## 1. Apuntar (+) → «Algo se ha torcido» (React #185)
- Dato: no es un importe ni un registro corrupto. Es la combinación letra «Pequeña» (`settings.textSize:"small"`,
  zoom del body < 1) + seis categorías usadas en 90 días (Apuntar puede pintar dos filas) + pantalla 393×727
  (Pixel 5). Aislado con sus datos (solo GET, red cortada): sin gastos no cae; con gastos sintéticos y SOLO
  `textSize` de sus ajustes, cae.
- Causa: `ExpenseFichaLayout` medía la baldosa CON zoom y la hoja SIN zoom: a una fila «sobraban» 62 px y la
  fila parecía de 60 → subía a dos, desbordaba por 3 px → bajaba a una… síncrono en `useLayoutEffect`.
- Desde: 4.26.235 «remate 5» (08010ad49, 17/11). Su padre 60279fc96 no cae; 270, 271 y 272 sí.
- Arreglo: baldosa en las mismas unidades (÷ zoom) y tope: con las filas que ya desbordaron no se vuelve a
  subir hasta que cambien columnas, nº de categorías, teclado o el alto de la ventana (resize). Ninguna
  medida puede hacerla oscilar.

## 2. Gastos → Filtros → «Todo» → «Invalid time value»
- Dato: cualquier deuda con `restarPres:true` (en su caso saldada y archivada) + periodo «Todo», cuya ventana
  empieza en −Infinity → `reservaDeudasParaPresupuesto` → `repPeriodoDe` → `madridYmdParts(NaN)`.
  También con una deuda viva, y con «Rango» sin fecha de inicio.
- Arreglo: una ventana sin principio no es periodo de presupuesto: no reserva nada (`isFinite(startMs)`).
- NO cambiado: que el interruptor de una deuda archivada deje de contar. El servidor
  (`_shared/presupuesto.ts`, `reservadoDeudas`) tampoco mira `archivedAt`; cambiarlo solo en el cliente
  separaría las cifras de app y widget con una deuda archivada con saldo. Pendiente, con despliegue de Edge.
  Con saldo 0 (su caso) ya reserva 0 en los dos lados.

## Tests (rojo → verde)
- `tests/caidas-273.test.mjs` (en `run-tests`): EXIT 1 sobre la fuente de 271/272, EXIT 0 con el arreglo.
- `e2e/caidas-273.spec.mjs` (en `E2E_MAP` para 02, 04, 14, 17 y shell): 2 fallos sobre el build de 272,
  2 verdes con el arreglo. Datos sintéticos.

## Suites (EXIT real de node, tras `npm run build` EXIT 0)
- i18n-keys 0 · test:syntax 0 · auth-disposal 0 · auth-disposal-fit 0 · relevant-tests 0 · plan-reparto 0 · caidas-273 0
- e2e: caidas-273, apuntar-sheet, apuntar-rediseno, apuntar-teclado-real, apuntar-concepto-teclado,
  apuntar-teclado-visible, pulido-apuntar, apuntar-ficha-apertura-ligera, gastos-v5-filtros,
  gastos-v5-filtro, gastos-diario-filtro → 87 passed, EXIT 0.
- beta-sources completo NO lanzado (orden). `ExpenseFichaLayout` (vigilada por varias tandas) y
  `reservaDeudasParaPresupuesto` cambian; no hay funciones nuevas, así que `beta-sources.json` no cambia; la
  huella se regenera en el build (`public/beta-delivery.json`). Lista de huellas que se mueven: en la 273.

## Datos reales
Solo GET (app_state y expenses) con la clave de .env.local sin imprimirla; copia en el scratchpad (qa-real2),
navegador con toda red ajena a 127.0.0.1 abortada. qa-real2 borrada al terminar. Nada escrito en producción.
