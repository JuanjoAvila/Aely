<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (feedback-mirar-videos-frame-a-frame.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: feedback-mirar-videos-frame-a-frame
description: 19/10 un vídeo suyo de 20 s escondía 3 bugs más de los que él veía; extraer fotogramas con ffmpeg y revisarlos todos
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-19T18:47:47.828Z
---

19/10/2026: mandó un vídeo de 20 s para enseñar UN lag. Extrayendo fotogramas (`ffmpeg -vf "fps=uno,scale=<n>,tile=seisxdos"` y luego a 4 fps en los tramos raros) salieron tres fallos que él no había visto: «Se te van cada mes» de Recibos cambiando de cifra solo por abrir y cerrar IBI, dos pestañas superpuestas al deslizar («Tu plan dos»), y Cartera pintando un importe a cero un instante. Su respuesta: «como tienes que rular la app y hacer cosas tú encuentras más cosas que yo mismo».

**Why:** él prueba por encima con prisa; los fotogramas no mienten y un número de dinero mal pintado un frame ya es un bug (AGENTS §1).

**How to apply:** todo vídeo o captura suya se revisa entero, fotograma a fotograma en los tramos con movimiento, buscando también cifras que cambien sin motivo y pintados intermedios; listarle lo encontrado y preguntar cuál era el suyo. ffmpeg está en WinGet Links. Ver [[feedback-el-ojo-suyo-gana-a-mis-medidas]].
