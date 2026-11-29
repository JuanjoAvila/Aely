<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-zona-entera-antes-de-probar.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-zona-entera-antes-de-probar
description: "7/11/2026 — el dueño no prueba Recibos a trozos: zona entera pulida sin bugs gráficos y UNA tanda en el panel, sin pasos duplicados"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-07T17:14:35.761Z
---

7/11/2026, en el chat: «No voy a probar nada de recibos porque siguen habiendo los mismos bugs gráficos, hasta que no esté toda la zona de recibos… y espero que las pruebas estén bien recopiladas… y no hayan pruebas duplicadas… Pulela al máximo que no haya ningún bug».

**Why:** probar arreglos sueltos de una zona que sigue con fallos gráficos visibles le hace perder el tiempo y le quema; el panel lleno de tandas parecidas de la misma zona se repite.

**How to apply:** en una zona con bugs gráficos abiertos, no mandar tandas parciales: QA propio fotograma a fotograma de TODA la zona (cada hoja, paso y gesto, claro/oscuro, reduced-motion) antes de pedirle nada. En el panel, una sola tanda por zona con los pasos fundidos y sin repetir; las tandas viejas de esa zona se retiran con `tandas: []`. Ver [[panel-beta-solo-lo-probable]], [[feedback-pulida-sin-prisa]], [[feedback-animaciones-suaves-siempre]].
