# Rendimiento (AGENTS §7 bis)

> Hoja de [AGENTS.md](../AGENTS.md): guardado, listas largas, gestos y cómo se mide un tirón. Los § son los de AGENTS.md; «esta guía» y «aquí» son AGENTS.md con sus hojas.

## §7 bis. Rendimiento: lo que cuesta caro es el TAMAÑO, no la frecuencia

Lección de la 4.8.0, tras el enésimo «cuanto más tiempo uso la app, más lenta va».

- **El estado se guarda PARTIDO.** `expenses` vive en su propia clave (`micartera_v3_exp`) y solo
  se reescribe cuando cambia la REFERENCIA del array. Antes, cada `set()` serializaba el estado
  entero, y ese blob crece cada día con lo que entra del banco y del lector de notis: con 2.000
  gastos son 254 KB por escritura, con 20.000 son 2,5 MB — en la WebView de un móvil, centenares de
  ms de hilo principal bloqueado, cada vez peor con los meses. **No metas los gastos de vuelta en
  la clave principal** ni escribas el estado entero «por si acaso»: usa `mcSaveRaw`/`mcLoadRaw`.
- **Un updater que no toca los gastos NO debe devolver un array de gastos nuevo.** Si construyes
  `expenses` con `.map`/`.concat` y el resultado es idéntico, devuelve el array de antes (mira
  `syncCloudExpenses` y `enrichNotesFromBankTx`). Un array nuevo = re-render de todo + reescritura
  del histórico. Y `syncCloudExpenses` corre en CADA vuelta a primer plano.
- **`set()` sella `_savedAt`, así que el objeto de estado es nuevo SIEMPRE.** Cualquier
  `useMemo(..., [state])` no acierta jamás. Depende de las porciones concretas que leas — y si el
  cálculo usa funciones auxiliares, incluye también lo que lean ellas (ver el comentario de deps
  en el `totals` de `11-app-main.js`).
- **Fechas:** `parseDate` cachea los MILISEGUNDOS, pero **devuelve un `Date` NUEVO en cada
  llamada**. Para comparar y ordenar usa `dateMs()`, que no crea objetos, y nunca construyas
  `Date` dentro de un filtro que recorre el histórico.
  **Y nunca pases un `Date` como prop a un componente con `React.memo`**: la comparación
  superficial falla siempre por esa prop y el memo queda de adorno. Pasa el número y construye el
  `Date` dentro, en la línea que lo formatea. Así estuvo `MovRow` desde siempre —las doce filas de
  Gastos se repintaban en CADA re-render— y no lo cazó nadie hasta perfilar un gesto concreto
  (2026-07-27): se cuidó que el callback fuera estable con `useCallback` y la fecha se coló por
  debajo. La regla vale para cualquier objeto nuevo por render (arrays y objetos literales igual).
- **En un portátil los problemas de rendimiento del móvil NO SE VEN.** Medir el lag que él ve
  daba **cero tareas largas** hasta estrangular la CPU por CDP: `page.context().newCDPSession(page)`
  → `Emulation.setCPUThrottlingRate({rate:6})`. Con eso, «entrar en Deudas y Metas» pasó de
  parecer instantáneo a enseñar 171 ms de hilo bloqueado, que es justo lo que él describía.
  Las tareas largas se recogen con un `PerformanceObserver({entryTypes:["longtask"]})` sembrado
  en `addInitScript`.
- **Y ojo con medir a Playwright en vez de a la app.** El primer perfil de CPU señalaba a
  `getBoundingClientRect` con 350 ms de tiempo propio, y no era nuestro: `locator.click()` y
  `waitFor()` sondean el DOM desde el script inyectado de Playwright mientras esperan. Para
  perfilar, click CRUDO desde la página (`page.evaluate(() => el.click())`) y espera a ciegas
  (`waitForTimeout`); las esperas que sondean van DESPUÉS de parar el perfilador.
- **Y con gestos táctiles, tres trampas más** (aprendidas quemando una sesión entera midiendo
  cosas que no eran el gesto):
  1. **Espera a que se vaya el splash.** `#mc-load` tapa la pantalla ~0,5 s y es hermano de
     `#root`, así que `.botnav` puede estar ya en el DOM con el splash todavía encima. Un
     arrastre lanzado antes ni siquiera entra en `.viewport` — el `touchstart` cae sobre el
     splash y parece un gesto «perdido» que no lo es:
     `await page.waitForFunction(() => !document.getElementById("mc-load"))`.
  2. **Comprueba que el gesto ATERRIZA; si no, tira la muestra.** Hay zonas que se tragan el
     swipe a propósito (`stopSwipe`: chips de Gastos, scrollers, el gráfico de Inicio). Un
     arrastre ahí no mueve el track: su medida es ruido, no un dato. Se comprueba mirando si
     `.botnav-tab.active` cambió de `data-tour`. En viewport de Pixel 5, `y=200` sirve en Inicio
     y en Gastos; `y=320..440` NO sirve en Gastos. Y el gesto hacia atrás tiene que empezar
     fuera de la franja de borde (`EDGE_OPEN`=52 px) o lo que se abre es **Ajustes**.
  3. **No midas tiempos con el perfilador puesto.** A 6× de freno, `Profiler` a intervalo corto
     distorsiona más de lo que mide: dejaba en ~150 ms pasadas que sin él iban a 17 ms. Para
     atribuir trabajo, `Tracing` (`devtools.timeline`) y acota el gesto con `console.timeStamp`,
     que un `Layout` gordo TRAS el `touchend` no le quita ni un frame al dedo.
- **Si el banco de pruebas no reproduce el fallo, el problema es el banco, no el código** (2026-07-27).
  Dos tandas seguidas de arreglos «medidos» no le llegaron al usuario porque la métrica era la
  equivocada: se medían TAREAS LARGAS y su síntoma eran TIRONES, que son frames de 100 ms sin
  tarea larga ninguna. Mide deltas de `requestAnimationFrame` y cuenta los frames >32 ms.
  Y ojo con reproducir el escenario DE VERDAD: la app ignora los eventos de scroll mientras hay un
  dedo puesto (`onPageScroll`), así que con toques sintéticos la barra inferior no se esconde nunca
  y el caso que el usuario describe no llega a existir. En un móvil la esconde la inercia al soltar.
  **Antes de optimizar nada, comprueba que tu medida distingue el caso bueno del malo que él cuenta.**
- **Antes de decir que algo va más rápido, MÍDELO A/B** contra `main` (`git archive HEAD` a un
  temporal, `build-app`, `serve` en otro puerto y dos pasadas del mismo guion en Playwright). En la
  4.8.0 el primer intento daba 1,1-1,5× y parecía poco; medir los BYTES escritos por vuelta a
  primer plano fue lo que enseñó dónde estaba el problema de verdad.
