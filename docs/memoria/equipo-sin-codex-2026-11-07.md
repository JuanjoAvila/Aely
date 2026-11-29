<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (equipo-sin-codex-2026-11-07.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: equipo-sin-codex-2026-11-07
description: "7/11/2026 — Codex ya no está; el equipo es Claude (coordina) + Grok/Cursor por el canal; prioridad: limpiar el BACKLOG porque hay mucha gente esperando la app"
metadata:
  node_type: memory
  type: project
  modified: 2026-11-07T15:44:09.884Z
---

7/11/2026, el dueño al volver tras días sin tokens: «ya no hay codex, solo estáis grok/cursor y tú… sois mis originales y confío en vosotros, darle caña que hay mucho curro y hay muchísima gente que ya quiere mi app… ¡a limpiar backlog!».

**Why:** Codex se canceló (acceso hasta el 5/11, ya vencido). Hay demanda real de la app: el backlog es lo que separa la beta familiar de abrirla a más gente.

**How to apply:**
- No mandar nada a Codex ni esperar sus entregas. Lo que dejó a medias (PR352 rendimiento de la búsqueda de pareja de traspaso, también presente en la beta 210 por la PR341) lo recogen subagentes de Claude o Cursor vía Grok.
- Reparto: Claude coordina, implementa lo de dinero con Opus y revisa; Cursor (vía Grok, ver [[cursor-via-grok-canal]]) para bugs duros, implementación y CI. Al dueño, vía Grok ([[feedback-hablarle-via-grok]]).
- Prioridad: vaciar docs/BACKLOG.md (P0→P1→P2), con betas frecuentes ([[feedback-beta-rapida-sin-lotes]]).
- Skill de diseño Impeccable instalada en ~/.claude/skills/impeccable (sin sus hooks): usarla para auditar/pulir pantallas respetando el estilo de Aely (AGENTS.md: no inventar colores; textos mínimos; animaciones suaves). Su detector marca en src/shell.html: fuente sobreusada, glow verde en oscuro, halo radial — solo avisos, el estilo lo decide el dueño.
- Sustituye en lo de Codex a [[plan-ultra-y-fin-codex-2026-11-05]] y [[feedback-codex-nunca-parado]].
