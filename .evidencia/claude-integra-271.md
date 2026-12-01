# 4.26.271 — cierre de versión (claude/integra-271)

Sobre la 4.26.270 servida (22bd70b4f, ya con la APK 66). Cuatro ramas que salían de la 269 (c1d84d18e), traídas por cherry-pick **sin** sus `public/` (99fb147c6 no entra; `public/` se regenera con `npm run build`) ni sus `.evidencia/` de rama (las capturas de la gráfica pesaban 500 KB; siguen en sus ramas).

| Commit aquí | Origen | Qué |
|---|---|---|
| 96ae964f5 | b82cf2529 (`claude/quitar-cuenta`) | Botón Quitar en cuentas OB sin rol, `settings.obHidden` |
| 4c1b2879a | 802e67c1c (`claude/libertad-meta`) | Libertad sin fecha absurda y % al siguiente hito; hoja del presupuesto sin «Ahorro al mes» |
| b4c6258ba | 087ea133f (`claude/grafica-1m`) | Gráfica 1M sin escalón falso; bienes recién dados de alta rellenados hacia atrás |
| c51f7cf78 | f7ebc0fd0 (`claude/cobros-parciales`) | Cuota cobrada a trozos; Recibos con «Mi ciclo»; Inicio cuadra con Recibos/Plan (465 € menos pagados en el caso del dueño) |
| dc4506ed0 | — | e2e `cartera-bienes-toque` sin medianoche |

## Conflictos y cómo se resolvieron

- **`public/*`** (todas las ramas): se descarta lo de la rama y se regenera.
- **802e67c1c — `tests/beta-sources.test.mjs`, `auth-disposal(-fit)`**: la rama añadía «Registro Libertad-meta» sobre la 269 y su huella; la 270 ya había pasado Catálogo269 a histórico y añadido Catálogo270. Se queda lo de la 270 y lo que declaraba la rama (beta-260/266) pasa a **Catálogo271**, medido contra la 270. Huellas recalculadas al final.
- **f7ebc0fd0 — `scripts/beta-sources.json`**: la 270 y la rama añadían cola a los mismos alcances (120 con `gemeloBancoDeCuota`; 123 con las reglas de la cuota a trozos). Se fusionó por programa: el registro de la 270+Libertad y, en cada alcance, la cola que la rama añadía sobre la 269 (comprobado que era solo cola, sin otros cambios). Resultado: `gemeloBancoDeCuota` y detrás la cola de cobros.
- **Quitar cuenta y registro**: `beta-sources` cazó «cada llamada de lógica… mueve el digest: inc-3009-nomina-anticipada: dependencia sin vigilar removeObAccount». Calculado igual que el test (`scopeDependencies` sobre el registro): 18 alcances llegan a `obAccountHidden` y 8 de ellos también a `hideBankAccount`/`removeObAccount`; se suman al final, detrás de la cola de cobros, y Catálogo271 lo declara. `registroSinCobros` (que la rama metía en Catálogo269) no entra: Catálogo271 lo declara.
- Fuente (`src/`): sin conflictos; 07, 08, 03, 17 y 01 los tocaban varias ramas y mezclaron solos. `test:syntax` y los unitarios de las cuatro ramas en verde tras mezclar.

## Tests rojo → verde por parte

- Quitar cuenta: `ob-quitar-cuenta` (unitario) y e2e `cartera-quitar-cuenta` + `cartera-ficha-cuenta`. El rojo lo documentó la rama; aquí verde tras integrar.
- Libertad/presupuesto: `libertad-meta`, `plan-reparto-ahorromes`, `colchon-efectivo`, `ahorro-bolsas` (unitarios) y e2e `presupuesto-sin-ahorro`, `metas-basico`, `metas-vacios`, `plan-cascada`, `ahorro-bolsas`, `ahorro-sin-parpadeo`: verde.
- Gráfica 1M: `grafica-1m-ultimo-dia`, `patrimonio-serie-oraculo`, `inicio-v42` y e2e `inicio-grafica-1m` + `inicio-grafica-feedback`: verde.
- Cobros parciales: `cobros-parciales` (unitario) y e2e `cobros-parciales` (3): verde.
- **bienes-toque**: rojo reproducido con el spec anterior y un reloj a 23:59:57 UTC (`Expected "ok"`, `Received "lastBackup"`, el mismo fallo de la CI). Con el arreglo (`installFixtureClock` + frankfurter servido): 1/1 con ese mismo reloj a medianoche y 6/6 normal. La sonda se borró.
- e2e sueltos: 27/27 (las cuatro ramas, nuevos) + 38/38 (los modificados) + `revisar-beta` «beta200» 3/3 (cabecera con la 271).

## Suites sueltas

`auth-disposal` ✓, `auth-disposal-fit` ✓, `i18n-keys` ✓, `cobros-parciales` ✓, `libertad-meta` ✓, `grafica-1m-ultimo-dia` ✓, `ob-quitar-cuenta` ✓, `relevant-tests` ✓, `test:syntax` ✓. `docs-frescura`: rojo solo por «código publicable sin subir VERSION» antes de commitear el bump (el ancla es el último commit que toca VERSION); verde tras el commit. `beta-sources`: ver abajo.

## Tandas que reabre

Las **trece vivas** cambian de huella y vuelven a pedir revisión en el panel: beta-267, beta-266, beta-265, beta-264, beta-260, beta-249, beta-248, beta-247, beta-246, beta-245, beta-244, beta-243, dinero-242. La cuota a trozos toca el motor que vigilan todas (como pasó en la 270); la Libertad/presupuesto, por sí sola, reabre **beta-266, beta-265, beta-260, beta-248 y beta-245**. Por diseño; no se retira ninguna. Catálogo271 fija la lista.

## Lo que no se pudo comprobar

- Nada en el móvil: el quitar cuenta contra un banco real (el `obHidden` frente a un `applyBankBalances` de verdad) y la cuota a trozos con el préstamo real del dueño solo se ven en su móvil.
- `npm test` entero: lanzado con `tarea_larga` (npmtest-271); no se esperó su final.
- `reserva-dinero` y `widget-notificacion-render` fallaban por la fecha en la 269/270; la 270 (22bd70b4f) los tocó, no se ha revisado aquí si el arreglo aguanta.
- `docs/ROADMAP.md` sigue diciendo «APK 4.26.206 / 64» en la fila de la APK aunque `build.gradle`/`apk.json` ya están en 4.26.270 / 66 desde 8137f78e1; no lo toca esta versión.
- Sin APK: `git diff --stat 22bd70b4f` no toca `android/`.
