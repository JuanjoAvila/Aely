# Metas: qué suma «Ahorrado en metas» (01/12)

Feedback: «9.132 € de 18.544 €» no casaba con Colchón 8.157 + Libertad 8.748 = 16.905.

## Qué suma (y es correcto)
- `metasResumen` (src/modules/17-plan-reparto.js:332): Colchón con `metaVista` (efectivo de sus cuentas, con tope en el
  objetivo) + metas propias con `metaConAportes`. La Libertad NO entra (decisión de diseño de Metas §6: su objetivo de
  cientos de miles aplastaría al resto).
- Caso del dueño: 8.157 (Colchón) + 975 (metas propias) = 9.132; 16.000 + 2.544 = 18.544. Cuadra. Sin fallo de cálculo.

## Cambio
- `metasResumen` devuelve también `colchon` (bool) y `metas` (nº de metas propias).
- `RptMetasVista` (18-plan-deudas-metas.js): tras «de X», en la MISMA línea, «· Colchón + N metas» (claves ya existentes
  `gl_kind_emergencia`, `rpt_m_n_metas(_1)`; sin claves nuevas). Primera versión en segunda línea rompía
  `plan-hojas-anadir` «las pestañas no saltan» (la cabecera de Metas crecía): descartada.

## Verificación (EXIT real de node)
- e2e nuevo `metas-basico` «cabecera de Metas: dice qué suma…»: Colchón 6.000 + Viaje 300 + Coche 0 = «6.300 €»,
  «de 7.500 € · Colchón + 2 metas», una sola línea; Libertad (12.000) fuera. Rojo sin el cambio (Received «de 7.500 €»),
  verde con él.
- plan-reparto (unit, asserts nuevos de colchon/metas) 0 · i18n-keys 0 · test:syntax 0 · libertad-meta 0 ·
  colchon-efectivo 0 · auth-disposal 0 · auth-disposal-fit 0.
- e2e Metas/Plan (11 specs, 86 pruebas): 85 ok + 1 rojo de carga en «Ficha de deuda» (plan-hojas-anadir:90, no tocado);
  el spec suelto con --repeat-each=2: 16/16 EXIT 0.
- beta-sources.json sin cambios: `RptMetasVista` ya estaba vigilada; su huella va en public/beta-delivery.json (build).
  No se lanzó beta-sources completo.

## Pendiente
- Sin bump ni push: se integra en la 273 (RELEASE_NOTES/CHANGELOG allí).
