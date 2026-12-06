/* Dos móviles con la misma cuenta, también en WebKit a tamaño de iPhone (2026-12-03). Envoltorio
   fino: los casos viven en `e2e/dos-moviles-convergen.spec.mjs` y aquí solo se importan, para que
   un arreglo allí valga para los dos motores sin copiar el arnés. Lo que vigila (convergen sin
   perder ni duplicar nada) depende de la sincronización, no de Chromium; el arnés solo usa
   `route`, `addInitScript` y `evaluate`, que WebKit también tiene. Sigue sin ser Safari de iOS. */
import "../e2e/dos-moviles-convergen.spec.mjs";
