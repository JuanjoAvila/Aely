<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-memoria-siempre-al-repo.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-memoria-siempre-al-repo
description: Todo lo que guardes en memoria hay que replicarlo en el repo (npm run memoria) — él trabaja también desde el móvil y con otras IAs
metadata: 
  node_type: memory
  type: feedback
  modified: 2026-08-01T08:22:23.913Z
---

**Nada que necesite una sesión para no meter la pata puede vivir SOLO en mi memoria local.** Todo
lo que guarde aquí se replica en el repo con `npm run memoria`, que espeja esta carpeta en
`docs/memoria/`. En la misma tanda, no «luego».

**Why:** el 26/7/2026 una sesión del Claude del móvil se gastó **medio presupuesto de tokens**
investigando sobre una rama cortada de `main` desactualizada. Lo que hacía falta para no hacerlo
—que el trabajo vivo está en `beta`— estaba escrito, pero en la memoria local del Claude del PC.
Él trabaja también desde el móvil y a veces le pide cosas a Cursor: «no quiero que pasen estas
cosas». Y a mí se me acaban los tokens a media faena, así que el relevo tiene que poder entrar
frío.

**How to apply:**
- Desde el 22/12/2026 lo sensible NO se espeja: manda [[repo-publico-nada-sensible-nuevo]].
- `npm run memoria` tras escribir memoria. `npm test` lo vigila (paso `memoria-espejo`), y en una
  máquina sin memoria local (el CI) sale en verde sin hacer nada.
- ⚠⚠ **EL ESPEJO VA EN UN SOLO SENTIDO Y EL MÓVIL ESCRIBE EN EL ESPEJO** (2026-08-01). El Claude
  del móvil no puede tocar esta carpeta —vive en el PC—, así que escribe directo en
  `docs/memoria/*.md`, el fichero que dice «NO EDITAR A MANO». Si al volver al PC lanzas
  `npm run memoria` sin mirar, **le pisas todo lo que aprendió**. Antes de sincronizar:
  `npm run memoria -- --check`, y si sale desfasado, **lee el diff del espejo y trae a mano lo que
  falte aquí** — luego ya sincronizas. Pasó de verdad: tres bloques de la 4.13.0 (las tandas, el
  «cincuenta y dos» del canal, lo hecho de la review externa) solo existían en el espejo.
- ⚠ **El repo es PÚBLICO**: `scripts/sync-memoria.mjs` tacha IBAN, correos, teléfonos y rutas de
  Windows, y **aborta sin escribir** si algo sensible sobrevive al filtro. Había un IBAN real en
  [[mi-cartera-escalado]]. Tipo de dato nuevo → filtro nuevo.
- El punto de entrada de cualquier agente es `EMPIEZA-AQUI.md` (raíz). Lo que le habría ahorrado
  tiempo a la siguiente sesión, va ahí. La norma completa, en `AGENTS.md` §6 ter.
- Relacionado: [[mi-cartera-deploy]] (el tag `beta` que rompe el push), [[feedback-canal-beta-siempre]],
  [[feedback-coste-tokens-cursor]].
