# fecha-datos-viejos (4.26.268, 29/11/2026)

**Síntoma:** Plan → Metas (Libertad) y Cartera → Inversiones decían «datos del miércoles» aunque los brókers
habían sincronizado después.

**Causa:** los tres avisos (`mbViejoDia` 18, `preciosViejos` de `metaLibertadProgreso` 09, chip `stale` de
`Investments` 06) leían solo `state.lastPriceSync`, que escribe solo `fetchPrices` (consulta de cotizaciones).
Ningún sync de bróker lo toca (TR sella `brokerAt`; `applyBrokerPositions` sella `lastTrSync`/`lastMiSync`;
`brkApiAuto` sella `brokerApi[ent].at`).

**Arreglo:** `invDatosAtMs(state)` en `00-core.js`, única regla para los tres avisos: máximo entre
`lastPriceSync`, `brokerAt` de cada posición que suma y el sello de su bróker; `fileGone` no cuenta.
`brokerAt` NO se estampa en más sitios: decide dinero en `aplicarRecompensasTR`.

## Antes / después (salidas reales)

Unitario `tests/datos-inversion-frescura.test.mjs` (registrado en `steps`):
- ANTES (src de 8ff3c730b, copia con `git archive`): `✗ existe una única función de frescura`, EXIT=1.
  Sonda en la base: `preciosViejos con brokerAt de hace 2 h = true`.
- DESPUÉS: 7/7 ✓, EXIT=0.

e2e (nuevos: 2 en `metas-basico`, 1 en `cartera-inversiones`; `00-core` → ambos en `E2E_MAP`):
- ANTES (bundle de 8ff3c730b con los specs nuevos): `2 failed` (Metas sin aviso; Cartera: recibido
  «…500,00 €€$£datos del jueves…»), `2 passed` (los controles que SÍ deben avisar). EXIT=1.
- DESPUÉS: `metas-basico` 7 passed EXIT=0; `cartera-inversiones` 25 passed EXIT=0.

Otros, después: `meta-libertad-cartera` EXIT=0, `relevant-tests` EXIT=0, `i18n-keys` EXIT=0,
`security` EXIT=0, `test:syntax` EXIT=0 (7 bloques).

## Entorno
`E:\Mi cartera\node_modules` estaba VACÍO (0 entradas) al empezar: la junction no servía. Este worktree
usa un `npm ci` propio (109 paquetes, @playwright/test 1.61.1 como el lock). No se tocó el de la raíz.

## Registro de tandas: `invDatosAtMs` sin vigilar (segundo commit)

`npm test` completo salía EXIT 1 con un solo fallo de `beta-sources`:
`✗ cada llamada de lógica, incluidas flechas y dependencias transitivas, mueve el digest —
limpieza-ajustes-perfil: dependencia sin vigilar invDatosAtMs`. Los alcances que ya llegaban a los
avisos (Cartera → Inversiones, Metas) llaman ahora a la regla nueva de 00-core y no la vigilaban: un
cambio en ella no habría reabierto su revisión. Barrido con `scopeDependencies` sobre el registro:
son siete (`limpieza-ajustes-perfil`, `cartera-ordenar-brokers`, `cartera-moneda`, `auditorias-233`,
`remate-236`, `diseno-237`, `beta-266`). Cada uno suma `{00-core, invDatosAtMs}` al final y nada más
(la función no llama ni lee otra lógica vigilada). Catálogo268 deja de exigir «registro intacto» y
declara esos siete crecimientos, como Catálogo266 con el ahorro al mes.

Salidas reales tras `npm run build`:
- `BETA_SOURCES_ONLY="mueve el digest"`: `43143 de 43143 dependencias mutadas` ✓ y
  `12271 de 12271 datos mutados` ✓ (el de datos también contiene el filtro), código real 0.
- `BETA_SOURCES_ONLY="Catálogo268"`: ✓, EXIT=0.
- `docs-frescura` EXIT=0 · `i18n-keys` EXIT=0 · `datos-inversion-frescura` EXIT=0 · `test:syntax` EXIT=0 (7 bloques).

## registro131 en auth-disposal(-fit)

El `npm test` completo cayó en `auth-disposal` y `auth-disposal-fit`: fijan el sha256 de
`scripts/beta-sources.json` y los siete `invDatosAtMs` añadidos lo cambian. Comprobado que el hash
de 071eeb870 era el fijado (bb3c15b3…) y que el diff hasta 1651834bd solo AÑADE esas siete
entradas; se repinea a 221c3807… con la línea «La 268» en el histórico, como las 264-267.
Único otro rojo del log: `memoria-espejo` (conocido).

Salidas reales: `auth-disposal` EXIT=0 · `auth-disposal-fit` EXIT=0 ·
`BETA_SOURCES_ONLY="Catálogo268"` EXIT=0 · `docs-frescura` EXIT=0 · `test:syntax` EXIT=0.
