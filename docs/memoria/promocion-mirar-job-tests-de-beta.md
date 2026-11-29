<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (promocion-mirar-job-tests-de-beta.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: promocion-mirar-job-tests-de-beta
description: "16/10 — la promoción 135 cayó dos veces en la CI de main por rojos que el job `tests` de beta ya tenía y nadie miró; antes de promocionar, mirar ese job"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-16T13:46:04.124Z
---

El 16/10/2026 la promoción 4.26.135 (PR 238) cayó dos veces en la CI de main: (uno) `recibos-bajas-y-union`: la puerta `ob-absorbed` de las compras idénticas no estaba en `GASTO_ORIGENES`; (dos) e2e `recibo-cargo-en-gastos`: esperaba el `source` sin `#ref`. Las dos venían de la beta 135: su job `tests` corre en paralelo y NO bloquea la publicación, así que estaba rojo y nadie lo miró. Arreglar (uno) es código → `docs-frescura` exige versión nueva → la producción salió como **4.26.136** (decisión del dueño) y hubo que tocar los guardianes `Promoción136` (el clasificador de permisos lo para: pedir su OK explícito).

**Why:** cada vuelta de CI de main es ~1 h y cada arreglo de código tras la versión obliga a renumerar; dos rondas costaron medio día.

**How to apply:** ANTES de montar una promoción, `gh run list --branch beta` y mirar que el job `tests` de la beta aprobada esté verde; si está rojo, arreglarlo en la beta (o en la candidata antes del cierre) y no descubrirlo en el PR a main. Después de una integración de beta, revisar ese job en la hora siguiente. Ver [[traspaso-coordinacion-2026-10-16]], [[promote-4-19-106-como-se-hizo]].
