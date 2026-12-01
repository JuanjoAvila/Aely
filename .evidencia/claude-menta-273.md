# Borde menta y código muerto (4.26.273)

Rama `claude/menta-273` sobre `31ec1481d` (punta de origin/beta, 4.26.272). Commits: `0968d8858` (arreglo + limpieza),
`06cb6048e` (cierre 4.26.273).

## Borde menta

- Causa: `PlanTab` (14-v4-screens.js) pone `v4-foco` a la fila `[data-debt-id]`/`[data-goal-id]`, que desde el Plan nuevo
  (4.26.250) es `.rpt-row`; el CSS seguía en `.v4-debt-card.v4-foco::after`. La clase llegaba, el borde no se pintaba.
- Arreglo: `src/shell.html`, `.rpt-row.v4-foco::after` (mismo `var(--mint)` y `v4Foco`) y en la línea de reduced-motion.
- e2e `e2e/deuda-foco-menta.spec.mjs` (Plan › Recibos › cuota › «Ver en Deudas»; muestrea el `::after` por frame).
  Sin arreglo: EXIT 1, estados `["sin foco","foco sin borde","sin foco"]`. Con arreglo: EXIT 0. En E2E_MAP (14, 18, shell).

## Código muerto

Fuera: `useEditable`, `billGlyph`, `relDay`, `billsCountAll`, `billsGroupMonthly`, `oneoffPast`, `occAmount`, `gemeloGrupo`
(grep en src/, shell, e2e, tests y android/). `recibos-manual-pausa` lee el writer viejo de `tests/helpers/use-editable-viejo.txt`.
Se quedan: `bolsasAplica` (ahorro-bolsas la usa para montar casos de `planReparto`), `ReservaRules` (~10 KB; siete unit de
reserva-dinero ejecutan sus botones; 4e19b715c la conservó a propósito), `bolsaNombre` (beta-260/265 vivas),
`MANUAL_BALANCE_TYPED` (línea de dato compartida con `MANUAL_BALANCE_INTENT`).

Minificado (como presupuesto-rendimiento): 2.257.198 B (2204,3 KiB) -> 2.254.920 B (2202,1 KiB); gzip 607,0 -> 606,2 KiB.
Tope minificado 2207 -> 2205 KiB.

## Registro

Unidades de esas funciones fuera de los alcances que las citaban; reanclas `deuda-ir-suave` (reduced-motion) y
`tr-descripcion-clasificacion` (`to` = comentario del inicio de mes). Contra 31ec1481d: 0 vivas cambian, 24 aprobadas sí,
0 ausentes. Hash del registro y viva de `inc-0810-nav-indicator` declarados en auth-disposal(-fit).

## Verificación (EXIT real de node, tras 06cb6048e)

docs-frescura 0, presupuesto-rendimiento 0, i18n-keys 0, test:syntax 0, security 0, auth-disposal 0, auth-disposal-fit 0,
e2e deuda-foco-menta 0 (y deudas-ir-suave 0), recibos-manual-pausa 0, dia-local-no-utc 0, relevant-tests 0.
`beta-sources` completo lanzado como `bs-273` (resultado pendiente).

Sin APK: `git diff --stat 31ec1481d -- android/` vacío.
