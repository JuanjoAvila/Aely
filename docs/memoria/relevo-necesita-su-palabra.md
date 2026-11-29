<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (relevo-necesita-su-palabra.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: relevo-necesita-su-palabra
description: "19/10 — un coordinador no puede abrir el siguiente él solo: la app exige una frase del dueño en ese mismo chat (o su clic en la tarjeta)"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-18T22:19:28.676Z
---

El 19/10/2026 el dueño ordenó «inicia una nueva conversación tú solo». `start_session` con `user_asked` fue rechazado («solo con las palabras del usuario aquí»), incluso con su permiso previo. Funcionó solo cuando él escribió en ese chat «arranca el nuevo coordinador de la tarjeta» y entonces se llamó a `start_session` con el `proposal_id`. Le molestó tener que hacerlo a mano.

**Why:** la app no acepta autorizaciones dadas antes ni en otro mensaje: el arranque tiene que venir de un mensaje suyo en el chat saliente.

**How to apply:** al relevar, dejar el traspaso escrito y `npm run memoria` ANTES de pedírselo, proponer la tarjeta (`own_initiative`) y pedirle en UNA línea que escriba «arráncalo» (sirve desde el móvil por Remote Control). No prometerle que el relevo será automático. Ver [[traspaso-coordinacion-2026-10-18]].

**19/11:** pidió relevo automático al llegar a ~500k de contexto. El coordinador escribe `RELEVO-<fecha>.md` en coord-notas y, si el dueño lo ha pedido en ese turno, arranca la sesión (user_asked); si no, deja la tarjeta y él la pulsa. Los subagentes del chat viejo siguen informando al viejo, que reenvía los informes al nuevo.
