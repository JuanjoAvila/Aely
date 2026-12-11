# Textos legales: borrador pendiente de gestor

Estado (12/12/2026, lista de salida fila 5): los **términos de uso** son un BORRADOR escrito sin
revisión legal. Viven dentro de la app (claves `tm_*` en `src/modules/01-i18n.js`, es/en/ca) y la
propia pantalla dice «BORRADOR pendiente de revisión legal», para no presentarlos como definitivos.

- Alta: casilla obligatoria y sin premarcar «Acepto los términos de uso y la política de
  privacidad» (`AuthPanel`, `src/modules/10-app-components.js`). Sin marcar, «Crear cuenta» no
  se puede pulsar. Los dos enlaces abren el texto en un panel dentro de la app (`PrivacyPanel`
  con `k:"tm"` o `k:"pv"`), nunca en el navegador.
- Privacidad: la de siempre (`pv_*` in-app y `public/privacy*.html`).
- No hay `public/terms*.html`: hasta que el gestor dé el texto bueno no se publica una página
  suelta que se pueda enlazar desde fuera como si fuera definitiva.
- Vigila: `e2e/alta-terminos.spec.mjs`.

Pendiente: que un gestor revise y cierre el texto; al cambiarlo, quitar la marca de borrador de
`tm_updated` y, si se quiere enlazar desde la ficha de las tiendas, crear `public/terms*.html`.
