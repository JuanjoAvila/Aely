<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (sesion-myinvestor-medida-2026-10-16.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: sesion-myinvestor-medida-2026-10-16
description: "Medida en vivo del 16/10 de por qué la sesión de MyInvestor dura horas — cron sano, refresco de 30 min que deja de renovarse; cómo seguirla desde el SQL Editor"
metadata:
  node_type: memory
  type: project
  modified: 2026-10-16T15:13:02.378Z
---

16/10/2026, BD viva (SQL Editor, Chrome del dueño): el cron `myinvestor-keepalive` existe y corre (`*/10`, 144/144 ok en 24 h). El token de refresco de MyInvestor dura **30 min** (`refresh_expires_at - updated_at`). El 15/10 el dueño se logueó a las 08:16, última sync buena 17:53, `refresh_expires_at` se quedó en 18:16 (los refrescos dejaron de renovar desde ~17:50) y a las 23:06 pasó a `expired`. Reconectado 16/10 09:41; el tick de 09:50 renovó a 10:20 (sano) y a las 17:10 seguía viva (7,5 h, sin cortes). **TR el mismo día:** sincronizó bien ~09:40 y al abrir la app a las 17:00 pedía reconectar (vida < 7,3 h); `app_events` NO registró nada de esa caída: sin instrumentar TR no se puede medir.

**Why:** el keepalive no registra qué responde MyInvestor (403 = `skipped` sin rastro; 400/401 = `expired`), y `net._http_response` solo guarda ~6 h con el resumen `{refreshed,expired,skipped}`. Sin instrumentar no se sabe si fue 403 (bot/IP de Supabase), reúso del refresh (sync+keepalive) u OPS-07. Diagnóstico de código completo en el BACKLOG (entrada de sesiones TR/MI).

**How to apply:** seguir la fila con `select status, updated_at, last_sync, refresh_expires_at from public.myinvestor_links` (hora de Madrid); el momento en que `refresh_expires_at` deja de avanzar es la muerte real. Mirar también `net._http_response` (últimas 6 h) por `skipped>0`. Siguiente paso tras la tanda de MyInvestor (PR 231, que pide NO redesplegar keepalive): instrumentar keepalive y sync con el estado HTTP y un `code` cerrado en `app_events`. TR: 15/10 14:36 `tr_sync` `http_429` (TR limita peticiones); su sesión vive en el móvil, sin keepalive. Ver [[traspaso-coordinacion-2026-10-16]], [[bd-viva-grants-0024]], [[tr-frio-saga]].
