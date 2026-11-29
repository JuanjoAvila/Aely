<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-plan-max-subagentes-en-paralelo.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-plan-max-subagentes-en-paralelo
description: Desde el 12/10/2026 el dueño está en el plan Max; el límite de uso ya no obliga a un solo subagente a la vez
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-12T16:12:53.909Z
---

El 12/10/2026 por la tarde el dueño dijo que había subido al plan Max y que, tras un día entero de coordinación con revisiones e integraciones, el uso no llegaba al 20 %: «no te gastas ni de coña». Me lo dijo al justificar yo que no mandaba más trabajo por ir «de una en una».

**Why:** la regla de «UN subagente pesado a la vez» nació la madrugada del 12/10, cuando el límite de la ventana de 5 h cortó el chat dos veces con tres subagentes Opus. Con el plan nuevo esa causa ya no aplica, y él prefiere velocidad: se queja cuando Codex o yo estamos ociosos.

**How to apply:** lanzar en paralelo las revisiones e integraciones que estén listas (dos o tres subagentes a la vez), en vez de hacer cola. Lo que SÍ sigue limitando es la máquina: un solo runner pesado (Playwright entero, `npm test`, Gradle) a la vez, y la beta admite una tanda cada vez porque él la prueba en el móvil. Si el límite vuelve a cortar, volver a uno y decírselo. Sustituye la advertencia de gasto de [[traspaso-coordinacion-2026-10-12-madrugada]].
