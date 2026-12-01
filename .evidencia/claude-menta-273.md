# Borde menta y código muerto (4.26.273)

Rama `claude/menta-273` sobre `31ec1481d` (punta de origin/beta, 4.26.272). Commits: `0968d8858` (arreglo + limpieza),
`06cb6048e` (cierre 4.26.273), `45c0def1a` (vuelven las funciones que vigila el registro), `105816fbb` (beta-delivery).

## Borde menta

- Causa: `PlanTab` (14-v4-screens.js) pone `v4-foco` a la fila `[data-debt-id]`/`[data-goal-id]`, que desde el Plan nuevo
  (4.26.250) es `.rpt-row`; el CSS seguía en `.v4-debt-card.v4-foco::after`. La clase llegaba, el borde no se pintaba.
- Arreglo: `src/shell.html`, `.rpt-row.v4-foco::after` (mismo `var(--mint)` y `v4Foco`) y en la línea de reduced-motion.
- e2e `e2e/deuda-foco-menta.spec.mjs` (Plan › Recibos › cuota › «Ver en Deudas»; muestrea el `::after` por frame).
  Sin arreglo: EXIT 1, estados `["sin foco","foco sin borde","sin foco"]`. Con arreglo: EXIT 0. En E2E_MAP (14, 18, shell).

## Código muerto

`0968d8858` quitó ocho funciones sin llamada, pero `beta-sources` cayó con «inc-3009-01-cargos: no recortar descriptor
ajeno120»: siete las citan descriptores ya aprobados del registro y los catálogos históricos prohíben recortarlos.
`45c0def1a` las devuelve tal cual estaban en 31ec1481d (`relDay`, `occAmount`, `oneoffPast`, `gemeloGrupo`,
`billsCountAll`, `billsGroupMonthly`, `billGlyph`), cada una con un comentario del porqué. Fuera solo `useEditable`
(0 citas en `scripts/beta-sources.json`); `recibos-manual-pausa` lee el writer viejo de `tests/helpers/use-editable-viejo.txt`.

Minificado (como presupuesto-rendimiento): 2.257.198 B (2204,3 KiB) -> 2.256.605 B (2203,7 KiB); gzip 606,8 KiB.
Tope minificado 2207 -> 2206 KiB.

## Registro

El de 31ec1481d con una sola reancla: `deuda-ir-suave` (línea de reduced-motion a `.rpt-row.v4-foco::after{`).
Hash `94bb61d5…` en auth-disposal(-fit); viva de `inc-0810-nav-indicator` `c0cb2aa1…/25dbabda…`. En beta-delivery
cambian contra 31ec1481d solo `deuda-ir-suave`, `inc-0810-nav-indicator` y `plan-velo-fundido` (anclan el shell tocado).

## Verificación (EXIT real de node, tras 45c0def1a)

docs-frescura 0, presupuesto-rendimiento 0, i18n-keys 0, test:syntax 0, security 0, auth-disposal 0, auth-disposal-fit 0,
e2e deuda-foco-menta 0, recibos-manual-pausa 0.
`beta-sources` completo (`bs-273c`, sobre 105816fbb): EXIT 0, 227 ✓ y 0 ✗.

Sin APK: `git diff --stat 31ec1481d -- android/` vacío.
