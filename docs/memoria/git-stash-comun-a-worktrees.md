<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (git-stash-comun-a-worktrees.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: git-stash-comun-a-worktrees
description: "25/10/2026 — la pila de git stash es común a todos los worktrees: dos subagentes en paralelo se cruzaron los cambios; en los briefs, prohibido git stash"
metadata:
  node_type: memory
  type: project
  modified: 2026-10-25T08:13:36.517Z
---

25/10/2026: el agente de Gastos v5 t6 (<ruta-local>) y el del lag (<ruta-local>) hicieron `git stash` + `git stash pop` a la vez para medir la base. La pila de stash es del REPO, no del worktree: cada `pop` se trajo el stash del otro y uno casi commitea los cambios ajenos.

**Why:** con varios subagentes en paralelo sobre worktrees del mismo repo, cualquier estado compartido de git (stash, refs, `worktree remove`) los cruza. Ver [[subagentes-no-borran-worktrees]].

**How to apply:** en todo brief de subagente que edite código: «NO uses git stash; para medir la base usa otro worktree o `git show <base>:ruta`; para guardar algo temporal, un .patch en el scratchpad».
