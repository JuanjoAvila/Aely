# recibos-centimos (para integrar en la 273, sin bump)
Causas: tope de `cuotaTrozoCasa` sin redondeo (195+465,90 > 660,85); la baldosa «Recibo» de la ficha solo
ofrecía recibos fijos (la hipoteca es deuda); una fila a mano tapaba los trozos en `debtPaymentState`;
`fixedPaymentPorImporte` exigía céntimo exacto (IBI 166,60/166,61). «Otros» se va al atarse (pasa a Deudas).
Arreglo: `CENTIMOS_REDONDEO`=10 céntimos fijos (08-motor-bank); piezas a mano + trozos se suman;
`cuotasEnlazablesAMano` + chips `exp-receipt-debt-<id>` en la ficha (04-tab-gastos).
EXIT reales (node, tras npm run build):
- tests/recibos-centimos (nuevo): 0 con arreglo; 1 sin él (5 de 9 fallan contra 31ec1481d)
- cobros-parciales 0 · recibo-invariante 0 · deuda-ultima-cuota 0 · i18n-keys 0 · test:syntax 0
- auth-disposal 0 · auth-disposal-fit 0 · lo-descuento-undo (unit) 0
- recibos-ya-pagados-banco 0, recibos-prueba-permanencia 0 (aserciones del céntimo exacto pasadas a la regla nueva),
  recibos-cobro-distinto 0, recibos-237-dinero 0
- e2e recibos-centimos + cobros-parciales + lo-descuento-undo: 24 passed, EXIT 0; e2e nuevo sin arreglo: 2 failed
Pendiente: «Tarjeta» en la ficha de un adeudo (no hay dato fiable en la fila: `noCard` no se guarda desde el
extracto ni lo sube `setExpenseDeuda`). beta-sources/huellas NO revisados: correr al integrar.
