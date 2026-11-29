<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (traspaso-coordinacion-2026-11-09.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: traspaso-coordinacion-2026-11-09
description: "RELEVO 9/11 noche — beta 4.26.216 + test fix en verde; ronda D de Recibos a medias (D1 dinero GO, D2 visual parada); qué falta para 4.26.217"
metadata:
  node_type: memory
  type: project
  modified: 2026-11-09T21:05:39.118Z
---

Parado a petición del dueño el 9/11 por noche, porque se acababan los tokens.

**Estado:**
- beta = 8c8d41ca1 (4.26.216 + arreglo del test plan-ola-web), CI VERDE. La CI de beta ya va en paralelo, unos 20 min (antes 3,5 h).
- La zona de Recibos todavía NO está para que el dueño la pruebe. Lo que manda es su plan de Claude Design, en docs/design/plan-recibos/ (ver [[recibos-referencia-claude-design]]).
- Auditoría de la 216: <ruta-local>

**Ronda D (de la <n> a la <n>):**
- D1, dinero: rama claude/recibos-d1, HEAD 0ceff63d3, en <ruta-local>(<ruta-local>). «Cobró distinto» va a Para revisar con «Sí, es este» / «No es este recibo». El traspaso de ¿Te llega? (P1-12) se queda en el BACKLOG.
- D2, visual: rama claude/recibos-d2 en <ruta-local>
  - chip de banco en tema claro en ¿Y si gasto…?;
  - «Pendiente» → «Por pagar», solo si el 26/10 no lo pidió él;
  - fluidez a 6× (¿Te llega? 83 ms, Tus recibos 100 ms, Recibos→Deudas 117 ms);
  - el ojo §8;
  - los P2;
  - el panel: quitar el paso tres, fusionar el cinco y el diecisiete, y pasos para los saltados tachados y el filtro de banco.
  Su brief completo está en el transcript; resúmelo desde audit-recibos-<n>.md.

**Siguiente:**
1. Mirar `git status` en wt-recibos-d2 y retomarla o relanzarla.
2. Integrar D1 + D2 en la 4.26.217: un integrador Opus, como el de la 216 (<ruta-local>), con una sola tanda recibos-zona-pulida sin duplicados.
3. Push a beta y CI.
4. Repetir la auditoría de cumplimiento contra la SPEC.
5. Solo entonces avisar al dueño, vía Grok, de que puede probar.

**Limpieza pendiente (con su OK):**
- Worktrees: wt-recibos-a/b/c, wt-recibos-b-base (copia), wt-recibos-c-base (junction), wt-d1-base (junction), wt-integra-<n>, wt-rojos-<n>, wt-nomina, wt-ola-<n> y wt-ci-paralela.
- La carpeta vacía <ruta-local>
- En WSL: ~/ola, ~/node y ~/libs.

**Otros pendientes:**
- promote-beta.yml sigue sin repartir en paralelo.
- release-notes.json sigue disparando la suite entera.
- sync-memoria de beta (filtro estricto) aborta con el MEMORY.md local; el de main pasa.
