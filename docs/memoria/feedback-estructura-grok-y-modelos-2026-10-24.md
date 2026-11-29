<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-estructura-grok-y-modelos-2026-10-24.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-estructura-grok-y-modelos-2026-10-24
description: "24/10/2026 — estructura de trabajo del dueño: Grok es su secretario y canal de información; mensajes ≤3 líneas; modelos por dificultad; relevo al 40-50 % de contexto; sesiones para tareas atómicas"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-24T11:09:14.593Z
---

24/10/2026, en el chat del coordinador (estructura que usa en Salesforce):
- **Mensajes a él: 3 líneas como máximo y no constantes.**
- **Grok** (canal `codex/coordinacion`, actor `grok`, vigía cada 10 min) lo metió él: tiene bots ilimitados (revisión de PRs y CI, análisis de bugs, funcionalidades, marketing). Trabaja BAJO el coordinador Claude: sus encargos a Codex pasan por mí (Codex no puede tener dos jefes). Pasarle trabajo a Grok sin miedo.
- **La información que el dueño necesite saber va a través de Grok** (él habla con Grok desde el móvil sin el PC). A mí me escribe solo para bloqueos y permisos.
- **Modelos:** subagentes a tope pero con Haiku y Sonnet; Opus solo para lo hiper complejo; Fable solo para algo muy concreto y difícil que no pueda otro modelo. El coordinador, Opus 5.5 con esfuerzo medio.
- **Relevo automático al 40-50 % de contexto**: traspaso en memoria + `npm run memoria` + nuevo chat coordinador.
- **Permiso dado para crear chats (sesiones) para tareas atómicas**: no cargarlo todo en el chat coordinador.

**Why:** gestiona Codex, Grok y Claude a la vez; quiere hablar sobre todo con Grok y que el coordinador no se sature.

**How to apply:** avisos al dueño por mensaje a `grok` en el canal; al dueño directamente solo bloqueos o permisos, en ≤3 líneas. Tareas atómicas → `start_session` (Sonnet/Haiku). Supera a [[feedback-fable-cuota-aparte]] en el reparto de modelos y a [[feedback-callar-salvo-bloqueo]] en el canal. Ver [[traspaso-coordinacion-2026-10-21]].
