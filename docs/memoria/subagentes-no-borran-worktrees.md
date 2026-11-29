<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (subagentes-no-borran-worktrees.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: subagentes-no-borran-worktrees
description: Un subagente revisor vació <ruta-local>(13/10/2026); los subagentes no deben quitar worktrees ni junctions
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-13T12:04:07.712Z
---

El 13/10/2026 un subagente revisor, al limpiar, lanzó `git worktree remove --force` sobre worktrees cuya junction `node_modules` seguía puesta (el `rmdir` previo había fallado desde Bash por el escapado de la ruta y no lo comprobó). Git borró A TRAVÉS de la junction y vació `<ruta-local>`, al que apuntan todos los worktrees. Se reparó con `npm ci` (90 paquetes), pero durante unos minutos cualquier test de otro agente daba «Cannot find module».

**Why:** todas las junctions de los worktrees de revisión e integración comparten ese único `node_modules`; un borrado recursivo lo tumba para todos los agentes a la vez. Es el mismo riesgo de [[revisar-worktree-de-otro-agente]], pero ejecutado por un subagente sin supervisión.

**How to apply:** en los encargos a subagentes NO pedir «quita tu worktree al terminar»: que lo dejen y digan la ruta. La limpieza la hace el coordinador, de uno en uno, con `cmd /c rmdir <wt>\node_modules` (o PowerShell `(Get-Item <ruta>).Delete()`), comprobando con `Test-Path` que la junction ya no existe ANTES de `git worktree remove`, y nunca con `--force`. Si un agente informa de rojos en masa de módulo no encontrado, mirar primero si `<ruta-local>` está entero.
