<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-nadie-sube-csv.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-nadie-sube-csv
description: El dueño (18/11/2026) — la gente no sube CSV, ni él; conexiones automáticas antes que importar ficheros. Y la zona de bancos desde Ajustes hay que rediseñarla.
metadata:
  type: feedback
---
18/11/2026, el dueño: «lo de Revolut tenemos que hacer algo, la gente no subirá CSV ya te lo digo… yo no los subo por pereza… ni de coña». Y la zona de bancos (desde Ajustes) es «horrible»: cómo se entra y se sale, autorizar Trade Republic obliga a abrir las notificaciones a mano, tras aprobar no vuelve sola a la app, y se ve «hyper genérico».

**Why:** un importador por fichero que nadie usa no aporta; la fricción de conectar mata la app para gente nueva.
**How to apply:**
- Prioriza conexión automática (Open Banking / API / sesión) sobre CSV en bancos y brókers. Revolut → Open Banking si es posible. El CSV queda como plan B escondido, nunca como camino principal.
- En brókers ([[plan-brokers]] en coord-notas) las fases por API pasan delante; la fase 1 por fichero no es lo que él quiere vender.
- Rediseño de la zona de bancos: entrada/salida claras, flujos que vuelven solos a la app, identidad propia (no genérica). Pasa por el filtro de diseño ([[feedback-filtro-diseno-antes-de-ensenar]]).

**19/11 (muy enfadado):** importar DEGIRO/IBKR por fichero fue un error: brókers SIEMPRE por API/sesión como TR/MyInvestor, nunca fichero. Y el rediseño de bancos era DENTRO de la pantalla de bancos (flujos, identidad), no el acceso desde Ajustes: el acceso «Conexiones» se revierte a «Bancos» como antes, conservando la entrada/salida fluida. **How to apply:** antes de lanzar una ronda sobre una queja suya, reescribir en una línea QUÉ pantalla exacta y QUÉ cambia, y si hay dos lecturas, coger la literal.
