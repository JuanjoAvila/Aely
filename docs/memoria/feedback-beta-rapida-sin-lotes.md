<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-beta-rapida-sin-lotes.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-beta-rapida-sin-lotes
description: "19/10 el dueño se quejó de que las betas tardan cada vez más; beta = PR revisada sube sola, sin suite entera local"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-19T05:45:54.867Z
---

19/10/2026 ~07:50: «esto no es escalable… tardas mil para subir cualquier cosa… para beta no debería tardar tanto… cada vez se amplía más y tardo mucho en recibir las betas». La 4.26.145 se empezó a integrar a las 00:30 y a las 07:45 seguía sin empujar: se esperó a la PR281 (3 rondas de revisión) y luego a la suite entera local (~3 h).

**Why:** el publicador de beta ya no espera a la suite (11/10: publica tras `test:syntax`, el job `tests` corre en paralelo); juntar PRs en lotes y correr la suite entera en local antes de beta solo añade horas.

**How to apply:**
1. Cada PR con GO sube a beta SOLA en cuanto está lista; no esperar a juntarla con otras (una beta cada vez sigue valiendo: si hay una en el aire, la siguiente se monta encima en cuanto él vote o en paralelo si no choca).
2. Antes de empujar a beta: `test:syntax`, build y tests Node/e2e DIRIGIDOS de lo que cambia. NO suite entera local. Después, mirar SIEMPRE el job `tests` de la CI de beta ([[promocion-mirar-job-tests-de-beta]]).
3. Suite entera local solo antes de producción.
4. APK nueva solo si hay cambio nativo; una beta web no espera a Gradle.
Ver [[feedback-canal-beta-siempre]], [[feedback-menos-texto-mas-trabajo]].
