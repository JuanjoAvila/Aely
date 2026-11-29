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
- ANTES (src de 1e62d7fc9, copia con `git archive`): `✗ existe una única función de frescura`, EXIT=1.
  Sonda en la base: `preciosViejos con brokerAt de hace 2 h = true`.
- DESPUÉS: 7/7 ✓, EXIT=0.

e2e (nuevos: 2 en `metas-basico`, 1 en `cartera-inversiones`; `00-core` → ambos en `E2E_MAP`):
- ANTES (bundle de 1e62d7fc9 con los specs nuevos): `2 failed` (Metas sin aviso; Cartera: recibido
  «…500,00 €€$£datos del jueves…»), `2 passed` (los controles que SÍ deben avisar). EXIT=1.
- DESPUÉS: `metas-basico` 7 passed EXIT=0; `cartera-inversiones` 25 passed EXIT=0.

Otros, después: `meta-libertad-cartera` EXIT=0, `relevant-tests` EXIT=0, `i18n-keys` EXIT=0,
`security` EXIT=0, `test:syntax` EXIT=0 (7 bloques).

## Entorno
`E:\Mi cartera\node_modules` estaba VACÍO (0 entradas) al empezar: la junction no servía. Este worktree
usa un `npm ci` propio (109 paquetes, @playwright/test 1.61.1 como el lock). No se tocó el de la raíz.
