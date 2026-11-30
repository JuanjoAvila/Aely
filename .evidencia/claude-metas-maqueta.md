# metas-maqueta (4.26.269, 29/11/2026)

**Qué:** maqueta de Metas del 29/11, puntos 2, 3 y 5 + colchón opción A. El punto 1 (presupuesto con un solo
mando) NO va (decisión del coordinador: no se tocan `ahorroMes`, la cascada ni 17-plan-reparto).

## Antes / después (salidas reales, equipo: PC local)

Unitario `tests/colchon-efectivo.test.mjs` (en `steps`): ANTES (base 6a9ac041b) rojo con TypeError en
`marcadas`; DESPUÉS 7/7 ✓.

e2e `metas-basico` + `metas-vacios` (reescritos para filas y ficha):
- ANTES (bundle `public/index.html` de 6a9ac041b con los specs nuevos): **7 failed, 4 passed** (los 4 que
  pasan son los que no dependen del diseño: datos viejos x2, cambio que falta, bolsa vieja).
- DESPUÉS: **11 passed** (27,4 s).

Otros, después: `Catálogo26x` de beta-sources 8/8 ✓ (269 nuevo, 268 a histórico), `auth-disposal` y
`auth-disposal-fit` ✓ (repin del registro), `i18n-keys` OK, `test:syntax` OK (7 bloques). `docs-frescura`
solo fallaba por VERSION sin commitear (ancla 071eeb8): se comprueba tras el commit.

## Registro de tandas
Solo beta-266 cambia: fuera `mbVeces`, `useMbCuenta`, `MbTarjeta` (retirados); al final lo nuevo de 09/18
(`COLCHON_AHORRO_RE`, `colchonCuentas`, `colchonMarcadas`, `colchonEfectivo`, `LIB_HITOS`, `libertadMeses`,
`mbMeses`, `MbAnillo`, `MbFila`, `MbCuentas`) y el cierre en 00/08 que pide el guardián (`saldoCuentaMostrada`,
`accountShareOf`, `niceObName`, `paidNetDeCuenta`, `saldoCuentaGasto`, `isEfectivoEnt`, `accountSharePct`,
`accountShareKey`, `accountIbanKey`, `accountOrderKeyOf`). Barrido de cierre sobre todo el registro: ningún
otro alcance cambia. Las anclas CSS de beta-266 se conservan.

## Capturas (viewport 360x800, app servida en local por Playwright, CAPTURAS=)
`.evidencia/capturas-269/` (sin commitear, ver abajo): metas-basico-sin-crear, metas-ficha-colchon-cuentas,
metas-ficha-libertad, metas-provisional, metas-vacio, metas-oferta-bolsa.

## Verificación completa (29/11, tras merge de beta 5afc4159c y fecha-datos-viejos ddadb9141)
`npm test` entero en solitario (sin otro Playwright ni beta-sources en la máquina), 6230 s, EXIT 1 solo
por un perf. `all` ya lleva los 2424 e2e funcionales y los 22 de rendimiento con un worker, así que no se
repitieron en 12 trozos: serían los mismos specs.
- node:test: 1381 pass / 0 fail. Líneas ✓ del runner propio: 2902, ningún ✗. beta-sources 223 ✓.
- memoria-espejo: ✓ (109 ficheros) tras el merge de beta, sin tocar el filtro.
- e2e funcionales: **2423 passed, 1 skipped, 0 failed** (45,6 min). `revisar-beta.spec.mjs:58`, que salió
  rojo en la 268 con carga en paralelo, pasa: era la carga, no el código.
- e2e rendimiento: **21 passed, 1 failed**. `inicio-v42-rendimiento.spec.mjs:32` (rojo en la 268) pasa.
  Falla `tr-emparejado-rendimiento.spec.mjs:11` (380 pares), emptySync candidata 10,4 ms contra
  < 0,35 × NO-GO (que midió solo 26,3 ms, cuando suele dar ~45-51). Reintento aislado 3/3 ✓
  (candidata 6,6/14,1/12,4 ms, NO-GO 51,3/46,7/44,5: razón 0,13-0,30). Rojo una sola vez = ruido de la
  referencia, no regresión: la 268/269 no tocan `reconcileGemelosAutomaticos` ni `setStateRaw` (solo
  09/18 y el cierre de 00/08). No se relaja el umbral: el mismo ruido que llevó `categoryMs` a 0,5 el
  15/11; si vuelve a salir rojo, mirar entonces el 0,35 de emptySync.

## Capturas
Siguen fuera del repo (sin seguimiento): son de revisión visual, no hacen falta en el historial público.
