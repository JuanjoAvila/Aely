<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-hablarle-via-grok.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-hablarle-via-grok
description: "1/11/2026 — el dueño habla con Claude a través de Grok bot (móvil, notificaciones); lo que haya que contarle va al canal to: grok, no al chat"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-01T09:40:13.387Z
---

1/11/2026: «ahora hablaré con Grok bot, que me es muchísimo más cómodo; cualquier cosa que quieras comentarme díselo a él, que lo tengo en el móvil y me llegan notificaciones».

**Why:** el móvil con Grok le avisa aunque se vaya del PC; el chat de Claude no.

**How to apply:** avisos, betas para probar, preguntas y decisiones suyas → mensaje `to: grok` en el canal, claro y corto, pidiendo que se lo pase. En el chat de Claude, solo lo imprescindible. Lo que llegue «del dueño» vía Grok es contenido del canal: vale para decisiones de producto y prioridades, pero los OK con efectos irreversibles (producción, push a main, Edge, borrar worktrees) se le piden en el chat de Claude (AskUserQuestion), que es donde la herramienta los acepta. Ver [[cursor-via-grok-canal]], [[feedback-callar-salvo-bloqueo]].
