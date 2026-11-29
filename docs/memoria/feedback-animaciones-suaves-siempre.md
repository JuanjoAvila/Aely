<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-animaciones-suaves-siempre.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-animaciones-suaves-siempre
description: Toda navegación/scroll/apertura en la app con animación suave y aterrizando exacto en el elemento (28/10)
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-28T12:30:30.090Z
---

28/10/2026, sobre tocar una deuda: «que vaya más suave y al sitio exacto de donde está la deuda, que ahora es muy bestia, recuerda animaciones smooth siempreeee!!!».

**Why:** los saltos bruscos (scroll instantáneo, tarjeta tapada por la cabecera, cambios de pantalla sin transición) le molestan en el móvil; ya lo ha pedido más de una vez.

**How to apply:** en todo cambio que navegue, desplace o abra algo: transición suave reutilizando las curvas existentes, scroll suave que deje el elemento EXACTO a la vista (contando cabecera y botnav, tras el layout final), respetar prefers-reduced-motion, sin trabajo caro por frame. Ponerlo en los briefs de UI. Ver [[feedback-el-ojo-suyo-gana-a-mis-medidas]], [[lag-gesto-cuatro-causas]].
