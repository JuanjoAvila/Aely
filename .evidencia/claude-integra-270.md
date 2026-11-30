# 4.26.270 — cierre de versión (claude/integra-270)

Sobre la 4.26.269 (c1d84d18e) con 7daf44810 (guarda pre-push, tooling), f65a2d08a (gemelo-cuota) y 326eb6098 (re-enlace del lector de TR).

## Qué cubre cada arreglo

| Arreglo | Unitario | e2e (en `E2E_MAP`) |
|---|---|---|
| Aviso casado a una cuota + «Movimiento» genérico del banco = un gasto, cuota pagada una vez (f65a2d08a) | `tests/gemelo-deuda.test.mjs` (3 casos, en `steps`) | `e2e/gemelo-cuota.spec.mjs` (nuevo): sync real del banco simulado; el cargo del banco queda `autoGemelo` del aviso, Gastos pinta solo el café de control y la cuota una vez en «Deudas · no cuentan», sin «Movimiento». **Rojo** devolviendo `!e.debtId` a `gemeloAvisoAutomatico`, verde con el arreglo. Mapeado a 08 y 04. |
| Lector de TR sordo: aviso en Gastos (326eb6098, parte web) | `tests/tr-notis-sordo.test.mjs` (en `steps`) | `e2e/tr-sordo-aviso.spec.mjs` (nuevo, 2 casos): puente nativo simulado; la tarjeta sale con 2 compras perdidas, «Revisar» llama a `openNotifAccess`, «Cerrar aviso» aguanta la recarga; una APK sin `health` no pinta nada. Mapeado a 02, 04 y 01. |
| Re-enlace nativo (`requestRebind`, `notifAccess` con `health`) | — | — (Java: no hay banco de pruebas nativo) |

## Registro de tandas

`npm test` cazó «cada llamada de lógica… mueve el digest»: `inc-3009-01-cargos: dependencia sin vigilar gemeloBancoDeCuota`. Los 120 alcances que llegan a `debtPaymentState` suman al final `{08-motor-bank.js, gemeloBancoDeCuota}` (calculado por mutación, igual que el test). Catálogo270 lo declara y comprueba que todo lo demás sigue intacto; huella del registro nueva en `auth-disposal` y `auth-disposal-fit`. Las trece tandas vivas cambian de huella (por el motor que vigilan, desde f65a2d08a/326eb6098) y piden revisión otra vez en el panel.

## npm test

`npm test` (suite entera, 3550 s, log en `.evidencia/npmtest-270.log`): **EXIT 1 con un solo ✗, que no viene de este cambio**: `reserva-dinero` › «H1: apagar y encender el interruptor el mismo mes no acredita dos veces» (160 en vez de 80). Depende del reloj real: fija `ahora` al 26/11 pero algo dentro usa la fecha de hoy, y desde el 01/12 cruza de mes. Con `Date` falseado al 30/11 el mismo fichero pasa entero (0 ✗); con el reloj real falla. No lo he pasado sobre la base, pero este cambio no toca ni el test ni las reservas. Queda **abierto** (puede ser un bug real de `metaReservaSync`/`applyReservaMensual` con la fecha de hoy, no solo del test). Todo lo demás en verde, también beta-sources entero (Catálogo270, Catálogo269 histórico y «cada llamada de lógica… mueve el digest»), docs-frescura, auth-disposal(-fit), relevant-tests e i18n-keys. Los e2e nuevos se pasaron aparte con Playwright: gemelo-cuota 1/1 y tr-sordo-aviso 2/2 en verde.

## Lo que no se pudo comprobar

- **El re-enlace real en ColorOS**: solo en su móvil (OnePlus 13) y con APK nueva. Sin APK, el móvil solo tiene la parte web (el aviso en Gastos), y con la APK 65 actual `notifAccess` no devuelve `health`, así que el aviso tampoco sale.
- **APK no preparada**: `build.gradle` y `apk.json` siguen en 4.26.206 / 64. Si se sube `build.gradle` sin `release:apk`, `docs-frescura` se pone en rojo (`apk.json` ≠ gradle) y un `apk.json` hecho a mano apuntaría a un asset que no existe. Además el `versionCode` 65 ya lo usó la APK de beta de la 4.26.263 (`claude/apk-263`), que es la instalada en su móvil: la siguiente tiene que ser la **66**, no 64+1.
- La nota (b) dice que el lector «se reengancha solo»: eso solo es verdad con la APK nueva instalada.
- `android/local.properties` no existe en este worktree (equivale a `MICARTERA_WEBDEBUG=0`).
