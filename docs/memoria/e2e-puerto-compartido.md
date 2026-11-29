<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (e2e-puerto-compartido.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: e2e-puerto-compartido
description: "Una sola suite con navegador a la vez EN LA MÁQUINA: el puerto e2e sale del cwd (4173+hash%300) pero dos a la vez dan rojos de infra (ERR_CONNECTION_REFUSED 14/9, ERR_NO_BUFFER_SPACE 15/9)"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-16T15:30:22.558Z
---

Desde el 10/9 `playwright.config.mjs` da **un puerto por checkout**: `4173 + sha1(cwd) % 300` (`MC_E2E_PORT` lo fuerza). El 4237 del 14/9 era el de UN worktree, no de todos. Aun así, dos suites a la vez rompen: el 14/9 salieron 13, 49 y 164 e2e rojos (`ERR_CONNECTION_REFUSED` a 4237, mismo checkout o choque de hash) y el 15/9 `import-hoja` dio `ERR_NO_BUFFER_SPACE` mientras Codex y yo corríamos cosas a la vez. Un e2e dirigido en puerto propio (`node <raíz>/node_modules/@playwright/test/cli.js test e2e/X.spec.mjs --config=playwright.config.mjs`) molesta poco; dos `npm test` enteros, sí.

**Why:** un rojo de infra parece del código y hace perder una hora; y con `reuseExistingServer` un verde puede venir del servidor de OTRO checkout.
**⚠ Norma nueva del dueño (16/10/2026):** los rojos de septiembre eran de la red de entonces (ya arreglada) y el PC tiene CPU de sobra. Los e2e DIRIGIDOS (1 worker, 0 reintentos, solo los specs de la tarea) van en paralelo entre agentes sin pedir turno. Siguen siendo exclusivos en la máquina: suite Playwright entera, `npm test` entero, Gradle y medidas de rendimiento. **Ampliado el mismo día** (PC 9800X3D, 64 GB, ethernet 1 Gb): la suite entera SÍ se corre en local antes de empujar a main (habría cazado los dos rojos de la promoción 135), una a la vez, en paralelo con los dirigidos; solo las medidas de rendimiento van solas. Un rojo de infra se repite una vez antes de diagnosticar.

**How to apply (lo de antes, ahora solo para los exclusivos):** una sola `npm test` a la vez en la máquina; avisar por el buzón «corro suite en X» y esperar «libre». Dirigidos en puerto propio: avisar igual. Si los rojos son `ERR_CONNECTION_REFUSED`/`ERR_NO_BUFFER_SPACE`, repetir con la máquina libre antes de diagnosticar. Relacionado: [[ci-rojo-dos-veces-no-es-flaky]], [[arbol-compartido-y-barras-comidas]].
