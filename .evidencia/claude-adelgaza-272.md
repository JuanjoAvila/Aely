# Adelgazar public/index.html (4.26.272)

Rama `claude/adelgaza-272` sobre `1a79a6335` (punta de origin/beta). Sin bump de versión.

## Antes y después

Medido como `tests/presupuesto-rendimiento.test.mjs` (minificado a temporal, reserva de DSN y sello `.99999`):

| | Antes | Después | Diferencia |
|---|---|---|---|
| Minificado | 2.261.657 B (2208,65 KiB) | 2.257.222 B (2204,32 KiB) | −4.435 B (−4,33 KiB) |
| Gzip | 622.301 B (607,72 KiB) | 621.610 B (607,04 KiB) | −691 B (−0,67 KiB) |

Tope minificado: 2212 → 2207 KiB (lo medido + ~1 KiB del sellado de CI + ~1,5 KiB de aire). Gzip sin tocar (609).

## Qué pesa (minificado por separado con las mismas opciones de esbuild)

| Pieza | min KB | gzip KB |
|---|---|---|
| Script de la app entero | 1862 | 522 |
| 08-motor-bank.js | 267 | 76 |
| 14-v4-screens.js | 253 | 65 |
| 00-core.js | 219 | 63 |
| CSS (`<style>` del shell) | 208 | 38 |
| i18n (solo `es` en el bundle; en/ca van a public/i18n) | ~162 | — |
| 10-app-components.js | 161 | 43 |
| 04-tab-gastos.js | 146 | 40 |
| ReactDOM inline | 128 | 41 |
| 11-app-main.js | 126 | 34 |
| 02-ui-shared.js | 117 | 36 |
| 09 / 06 / 05 / 07 / 18 / 03 | 77 / 77 / 52 / 42 / 40 / 32 | — |
| 15 / 16 / 12 / 13 / 17 | 24 / 24 / 16 / 14 / 12 | — |
| React inline | 10 | 4 |

Release notes: el bundle lleva el array vacío (el histórico ya va en public/release-notes.json). Sin data-URIs ni literales gordos embebidos. Sin comentarios que sobrevivan al minificador salvo las licencias de React.

## Qué se quitó

54 reglas CSS de una línea en `src/shell.html` cuyas clases no aparecen en ningún módulo, en el shell ni en e2e (grep con límites de palabra, y comprobado que no se construyen por prefijo dinámico): `.brand`, `.metric.tall`, las tarjetas viejas `.v4-debt-*`/`.v4-goal-card|bar|cta`, `.plan-item*` (salvo `.plan-item-main`), `.plan-summary-sub`, `.plan-debt-details`, `.plan-sheet-del`, `.af-pick`, `.af-wrap`/`.af-u`/`.af-unit`, `.rpt-split`, `.cas-pend*`, `.dbx-form|grp|acts|del`, `.goal-eta`, `.goal-medal`; más `.rpt-split i` del selector de movimiento reducido y tres comentarios que solo explicaban esas reglas.

Se dejaron a propósito, porque son anclas de alcances del registro de tandas: `.v4-debt-bal{`, `.v4-debt-bar i{`, `.plan-item-main{`. Comprobado: las 183 tandas de `scripts/beta-sources.json` dan la misma revisión antes y después (0 cambian).

## Verificación

`presupuesto-rendimiento`, `i18n-keys`, `test:syntax`, `security`, `auth-disposal` y `auth-disposal-fit`: EXIT 0.
`docs-frescura`: EXIT 1 ya en la base (08-motor-bank.js cambió tras el ancla b01831d sin bump); se resuelve con el bump al integrar.
`beta-sources` completo lanzado como `bs-272`.

## Pendiente / lo que se podría quitar más

- Bug visual latente, NO tocado: `14-v4-screens.js:314` añade `v4-foco` a la tarjeta de la deuda, pero el CSS solo existe como `.v4-debt-card.v4-foco` y esa clase ya no se pinta: el resalte menta no se ve.
- Funciones sin llamada en la app pero vigiladas por tests o tandas (quitarlas obliga a tocar tests y huellas): `bolsasAplica` (~5,4 KB, sustituida en metas 3/3), `useEditable` (~1 KB), `billGlyph` (~0,9 KB), `billsCountAll`, `billsGroupMonthly`, `bolsaNombre`, `relDay`, `oneoffPast`, `occAmount`, `gemeloGrupo`. En total ~9 KB fuente.
- `--bg2` y `--ok` del tema no se leen (~0,1 KB); están en las líneas de temas, se dejaron.

## Cierre de la 4.26.272 (bump)

Sobre la punta 0f3ad13e5 (beta 1a79a6335 + adelgazado). Entra: la cuota a trozos con nombre solo por las palabras de quién
cobra y mínimo frente a la cuota (1a79a6335, publicado en beta sin bump) y las 54 reglas CSS fuera (0f3ad13e5).

- Bump 4.26.272 en `VERSION`, `package.json` y `package-lock.json`; nota es/en/ca (dos puntos, sin tanda); CHANGELOG,
  ROADMAP (estado, cabecera y tabla) y README «Estado actual».
- `tests/beta-sources.test.mjs`: Catálogo272 nuevo (contra lo servido, 1a79a6335: registro idéntico y ninguna viva cambia
  de huella; contra el cierre de la 271, 61e451f04: cambian las diez que vigilan `cuotaTrozoCasa`). Catálogo271 a histórico.
  `revisar-beta` cuenta la 272.
- Registro sin cambios: la huella de `auth-disposal(-fit)` no se toca.
- Sin APK: `git diff --stat 61e451f04` no toca `android/`; `build.gradle` y `apk.json` siguen en 4.26.270 / 66.
- Verificación tras el commit 15ecae7f9 (EXIT real de node): docs-frescura 0, presupuesto-rendimiento 0, i18n-keys 0,
  test:syntax 0, auth-disposal 0, auth-disposal-fit 0, cobros-parciales 0. `beta-sources` completo lanzado como `bs-272b`
  (primeros ✓ en su log; resultado final pendiente).
