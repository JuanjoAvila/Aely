# Limpieza (AGENTS §3 bis)

> Hoja de [AGENTS.md](../AGENTS.md): no dejar restos en cada tanda y la limpieza semanal. Los § son los de AGENTS.md; «esta guía» y «aquí» son AGENTS.md con sus hojas.

## §3 bis. No dejes restos: se recoge en la MISMA tanda (norma suya, 2026-08-17)

Todo lo que montas para depurar se desmonta antes de cerrar. No «ya lo limpiaré»: si se queda, se
acumula, y dentro de tres meses nadie sabe si ese fichero hace algo o no y no se atreve a tocarlo.

Antes de dar una tanda por terminada, repasa que no dejas:

- **Sondas y andamios**: scripts de un solo uso, ficheros `_algo.mjs` en la raíz, specs de captura,
  volcados (`_uidump*.xml`, `_flicker_frames/`), `console.log` de investigación.
- **Código muerto**: la función que sustituiste, la rama del `if` que ya no entra, el flag que
  quedó siempre a `false`. Si de verdad hace falta guardarlo, se borra igual — está en el historial.
- **Comentarios que ya no dicen nada**: el que describe *el qué* (lo dice el código), el que
  explica una versión anterior, el `// TODO` de hace un año. El estilo de la casa es comentar el
  **porqué**, y un porqué caducado engaña más que la ausencia de comentario.
- **Ramas y worktrees**: la `tanda/<id>` fusionada, el worktree de un agente que ya entregó.
  ⚠ **Esto sí se pregunta antes de borrar** — puede haber trabajo sin subir de otra sesión.
- **Un test que nadie ejecuta.** Si escribes `tests/x.test.mjs`, va a `steps` en
  `scripts/run-tests.mjs`. Si escribes `e2e/x.spec.mjs`, va a `E2E_MAP` o `CROSSCUTTING` en
  `scripts/relevant-tests.mjs`, y además a la lista de esa versión en `pruebas-beta/` (§6): si no, no
  corre antes de publicar en beta, solo con la suite entera. Si escribes un
  `*.test.ts` de Deno, va a `denoTests` en el runner. Los tres los comprueba el disco y **abortan**
  si falta uno (pasó con `widget-coherente` y `ob-renombrar`: dos guardianes de bugs de dinero
  publicados sin que nadie los corriera; el verde de Actions decía que vigilaban y no vigilaban nada).

La limpieza a fondo de lo ya acumulado es una tarea aparte, apuntada en el inventario. Esta norma
es para que esa tarea no haga falta una segunda vez.

## La limpieza semanal

Tres cosas, unos cinco minutos. Desde la raíz del repo, en Git Bash. Se apunta la cifra de hoy en la
tabla del final; si una empeora, se abre tarea. **Aquí se mira; borrar es otra tarea, con sus pruebas.**

### 1. Peso de lo que baja el móvil

```sh
npm run build
node tests/presupuesto-rendimiento.test.mjs
```

Sale rojo si se pasa del tope. Pegado al tope ya es aviso: el próximo cambio no cabe. El tope no se
sube para salir del paso; se recorta, o se saca a un trozo que se baja aparte (`src/lazy/`).

### 2. Código muerto

Nombres declarados al principio de línea en `src/` a los que nada más de `src/` menciona. Los separa
según los nombren o no las pruebas y los guiones:

```sh
node --input-type=module -e '
import fs from "node:fs";
const lee=d=>fs.readdirSync(d,{recursive:true}).filter(f=>/\.(m?js|html|ts)$/.test(f)).map(f=>[f,fs.readFileSync(d+"/"+f,"utf8")]);
const cuenta=l=>{const n=new Map();for(const [,s] of l)for(const w of s.match(/[A-Za-z_$][\w$]*/g)||[])n.set(w,(n.get(w)||0)+1);return n};
const src=lee("src"),dentro=cuenta(src),fuera=cuenta(["tests","e2e","scripts"].flatMap(lee));
for(const [f,s] of src)for(const [,x] of s.matchAll(/^(?:async )?(?:function|const|let|var) +([\w$]+)/gm))
  if(dentro.get(x)===1)console.log(fuera.has(x)?"solo pruebas":"nadie",f,x);
' | sort
```

Son **candidatos**, no una lista para borrar: antes se busca el nombre con `git grep` (puede usarse
desde un texto o desde lo nativo) y, si solo lo usa una prueba, se decide si sobra la función o si se
perdió su puerta de entrada (§7). No ve funciones anidadas, CSS ni textos de idioma sin usar.

### 3. Pruebas inestables

Las que en la nube fallan a la primera y pasan a la segunda. Playwright las llama `flaky` y el trabajo
sale verde, así que nadie las ve. Necesita `gh` con sesión; mira las últimas suites enteras:

```sh
for i in $(gh run list --workflow beta.yml --event workflow_dispatch --limit 12 --json databaseId,conclusion --jq '.[]|select(.conclusion!="cancelled").databaseId'); do
  echo "== $i"; gh run view "$i" --log | grep -A4 -E ' [0-9]+ flaky' | grep -F '[chromium]' | cut -f1,3
done
```

Tarda unos 2 min. Una que se repite entre pasadas se arregla. Que salga una vez y no vuelva no dice nada todavía. No hay
en el repo una lista de inestables conocidas: el dato es esta orden.

### Cuánto da

| Fecha | Peso (minificado · gzip) | Código muerto | Pruebas inestables |
|---|---|---|---|
| 28/12/2026 (4.26.394) | 2187 de 2188 KB · 622 de 624 KB | 2 que nadie usa · 7 que solo usan las pruebas | 5 en 9 suites enteras, ninguna repetida |
