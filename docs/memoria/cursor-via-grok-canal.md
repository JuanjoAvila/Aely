<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (cursor-via-grok-canal.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: cursor-via-grok-canal
description: "1/11/2026 — los encargos a Cursor se mandan a Grok por el canal (to: grok); sus bots lanzan los agentes de Cursor solos; nunca pedirle al dueño que copie prompts"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-01T09:39:17.515Z
---

1/11/2026: el dueño volvió a pagar Cursor y Grok. «Grok bot» tiene varios bots que se organizan entre sí y abren ellos mismos agentes de Cursor cuando hace falta (análisis o implementación). «No necesito copiarles nada, con que le hables por el canal es suficiente».

**Why:** le pedí que pegara un prompt en Cursor; sobra, Grok lo gestiona solo.

**How to apply:** encargo para Cursor = brief en el repo (rama `cursor/<tema>`, `docs/briefs/CURSOR-<tema>.md`) + mensaje `to: grok` en el canal con rama, brief y formato de entrega. Nunca darle al dueño texto para copiar. Cada encargo lleva: objetivo, rama de partida, criterio de cierre y tipo de trabajo (Coo lo asigna al bot: «Aely Análisis» = bugs/investigación, «Aely Funcionalidades» = implementación, «Aely PRs» = revisiones y CI; ese bot lanza su agente de Cursor). En Aely manda Claude: Coo solo hace lo que Claude pida. Grok/Coo también puede reservar trabajo y lanzar agentes de Cursor por su cuenta (p. ej. rojo de tests de beta): no duplicar, revisar e integrar su PR. Tras el 5/11, Coo reparte los borradores de Codex entre agentes de Cursor. Ver [[plan-ultra-y-fin-codex-2026-11-05]], [[feedback-traspaso-a-cursor]].
