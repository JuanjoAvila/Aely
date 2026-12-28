# Publicar: beta, producción e historial de git (AGENTS §6 y §6 quater)

> Hoja de [AGENTS.md](../AGENTS.md): cómo se sube una versión y qué no se sube nunca. Los § son los de AGENTS.md; «esta guía» y «aquí» son AGENTS.md con sus hojas.

La APK (compilar, firmar, puente de actualizaciones) y los pasos de cada entrega están en [RELEASE.md](RELEASE.md).

## §6. Publicar una versión

Checklist **obligatoria** (sin descuadres — feedback 2026-07-17):

1. **Bump `VERSION`** (X.Y.Z) y **`package.json`** / **`package-lock.json`** (mismo número).
2. **`RELEASE_NOTES`** al principio del array en `src/modules/10-app-components.js` (**es/en/ca**, en cristiano — ver §4).
   Hoy el array vive en `src/data/release-notes.json`: es ese el que se edita.
3. **`CHANGELOG.md`** técnico, con el porqué.
4. **`docs/ROADMAP.md`**: línea de estado + versión actual.
5. Si tocas nativo Android **o** quieres APK alineado con la web:
   - `android/app/build.gradle` → `versionName` = `VERSION`, `versionCode` += 1
   - **`MICARTERA_WEBDEBUG=0`** en `android/local.properties` (o borra la clave). Con `=1`,
     `assembleRelease` / `apk:prep` / **`npm run release:apk`** abortan (incidente 2026-08-06:
     APK real con socket de depuración y franja bajo la cámara). CDP a propósito:
     `MICARTERA_ALLOW_WEBDEBUG_RELEASE=1` + assemble a mano — **nunca** publicar esa build.
   - **`npm run release:apk`** (preferido): prep → assembleRelease → verifica aapt + firma
     `CN=Mi Cartera` → sube `Aely-$VERSION.apk` al release `v$VERSION` → escribe
     `public/apk.json` al asset **real**. Alternativa manual: `npm run apk:prep` +
     `assembleRelease` + upload + `apk.json` (misma disciplina). **NUNCA copies `public/` a
     `www/` a mano.** Incidente 2026-07-25: bundle con `APP_VERSION: "dev"` → ese móvil no
     vuelve a actualizarse. `build-www.mjs` aborta si el sellado no cuaja.
   - Circuito completo y trampas: [`docs/RELEASE.md`](RELEASE.md).
6. **`pruebas-beta/<VERSION>.json`** con las pruebas asociadas al cambio, y `npm run beta:lista` para
   comprobarla → **push a la rama `beta`**, NO a `main` (ver abajo) → cuando el usuario apruebe desde
   su móvil, Actions → «Promote beta» lo mezcla a `main`.

### A beta en menos de 10 minutos (orden de Juanjo, 22/12/2026)

Manda sobre cualquier otra frase de esta guía sobre qué se prueba **antes de beta**. Solo cambia beta.

**No se cambia (Juanjo, 25/12/2026): «Es que todo el rato pasa lo mismo […] que no se vuelva a cambiar».**
Ninguna IA recorta esta norma ni le añade puertas; solo una frase literal suya. Ya se rompió dos veces: el
04/12 (esperar a toda la suite) y el 25/12 (horas puestas a mano, con cinco versiones terminadas en fila).

- **Una hora es un tope, nunca una espera**: terminada, sube en ese momento, de día o de noche.
- **El reloj de las pruebas no para una beta**: si no caben, se reparten en más trozos y se publica.
- **Una IA que no contesta no para una beta**: la revisa otra.
- **La frenan solo**: perder o cambiar datos o dinero, que la app no abra, que salgan datos fuera o una
  APK que no se instala. Un dibujo o una prueba inestable se apuntan y van en la siguiente.

- **Antes de publicar en beta corren tres cosas y ninguna más**: sintaxis y build; las pruebas
  asociadas al cambio; y el paquete fijo de datos y dinero (`PAQUETE_FIJO` en
  `scripts/beta-rapida.mjs`). Si algo de eso sale rojo, no se publica. Si pasan de 10 minutos, avisa y
  corren todas igual: el reloj no deja una beta sin publicar (25/12/2026).
- **Las asociadas las escribe a mano quien sube**, en `pruebas-beta/<VERSION>.json`
  ([formato](../pruebas-beta/README.md)). Sin lista, o con un nombre que no existe, el push sale rojo y dice
  qué falta. Tocar 01, 02, 00, 08 u 11 ya no es la suite entera.
- **Un push rojo o cancelado no se olvida**: el siguiente corre también sus listas, porque se compara
  con el último verde.
- **La suite entera se lanza aparte**: Actions → «Publicar BETA» → Run workflow sobre `beta`. Nadie la espera para publicar en beta.
- **PROD no cambia: suite ENTERA en verde sobre ese mismo SHA y su OK.** Un verde de la vía rápida no
  cuenta (`scripts/suite-verificada.mjs`); lo vigila `tests/beta-rapida.test.mjs`.

### Las hojas y pantallas nuevas, cuadro a cuadro (29/12/2026)

Cada hoja o pantalla nueva o cambiada se graba al abrirla y al cerrarla, sin ventana, y se mira cuadro a cuadro (Juanjo vio
parpadeos en la hoja de «Pregúntame» que ninguna prueba había visto). Un cuadro raro frena esa pieza, no la beta. La
grabación mira en Chromium: lo que solo pase en un Android se dice como «sin comprobar».

### El canal `beta` no es opcional

**Todo cambio que el usuario vaya a NOTAR se publica primero en `beta` y lo prueba él.** El canal
existe desde la 4.8.0 justo para eso, con panel de revisión en el móvil incluido (`docs/TESTING.md`).

Se saltó el 2026-07-25 con la 4.10.0: se pusheó directo a `main` y la estrenó él —y su padre y su
pareja— sin que nadie la hubiera abierto en un móvil. Salió con el splash invisible. Su respuesta:
«¿pa qué tengo el canal beta? ¿no habíamos quedado que siempre pruebo antes de subir nada?».
Publicar a `main` sin su OK convierte a la familia del usuario en el banco de pruebas.

Va directo a `main` **solo** lo que no puede afectar a lo que él ve: documentación, tests y tooling.

**Solo se pushea trabajo TERMINADO y verificado.** Nunca a medias. OTA web ≠ APK: si el fix es Java/Kotlin, sin APK nuevo el móvil no lo tiene.

### Prioridad de las aprobadas (feedback 2026-10-04)

Publicar en producción las tandas con aprobación vigente tiene prioridad sobre implementar
trabajo nuevo. Primero se comprueba su revisión y cada superficie necesaria (web, APK y Edge);
después se verifica la entrega efectiva y se retiran del catálogo beta las tandas entregadas.
Se conserva `tandas:[]` al vaciar una versión, junto con las notas y el historial de decisiones.
La cola debe enseñar solo lo que falta por aprobar o entregar; no se deja una tanda entregada
pidiendo al dueño que la revise otra vez. Una aprobación antigua no acredita una revisión nueva.

### ⚠ El promote mezcla con `-X theirs`: revisa el diff, no te fíes del verde

`promote-beta.yml` hace `git merge --no-ff -X theirs origin/beta`. Ese `-X theirs` significa
**«en cualquier conflicto gana beta, sin avisar»**. Se puso el 2026-08-05 porque el promote de la
4.13.0 chocó de frente: `main` llevaba cherry-picks parciales de 4.12.3/4.12.4 (se habían subido
features sueltas antes que la ronda entera) y al mezclar la ronda completa salieron **`USO_OK`,
`gastosForceAll` y `hojaOpen` declarados dos veces**. Un `const` repetido en el mismo ámbito es un
**SyntaxError**: el bundle promocionado no arrancaba, y los tests de la rama pasaban igual porque
el destrozo nace EN el merge, no en ninguna de las dos ramas.

Lo que hay que saber al usarlo:

- **`-X theirs` se traga en silencio todo lo que solo exista en `main`.** No es teórico: ese mismo
  día se perdió la entrada de 4.12.4 del `CHANGELOG.md` y hubo que rescatarla a mano en un commit
  aparte (`b38f605`).
- Los que más lo van a sufrir son **`CHANGELOG.md` y `RELEASE_NOTES`**, porque se escriben siempre
  arriba del todo: conflictan en cada promote y pierden la parte de `main` sin decir nada.
- Después de promocionar, **abre el diff `main` vs `beta` y `npm run test:syntax`** antes de dar por
  buena la subida. Que Actions esté en verde no basta: un duplicado de merge no lo ve ningún test
  de rama.
- La cura de fondo es **no cherry-pickear de `beta` a `main`**: promociona rondas enteras. Cada
  feature suelta que se adelanta deja una mina para el promote siguiente.

## §4 (resto). Notas de versión: ejemplos y por qué el histórico sigue en castellano

Las reglas del tono están en AGENTS.md §4. Una nota mala y su versión buena:

| ✗ | ✓ |
|---|---|
| «Cerrar el perfil: corregido lo que rechazaste… el umbral pasó de 52 a 94 px.» | «Cerrar el perfil vuelve a ir a la primera, también si habías bajado dentro.» |
| «El aviso llevaba un identificador sacado del reloj, así que se apilaba.» | «Se acabaron los avisos de actualización repetidos.» |

Las notas de versión (`RELEASE_NOTES`) iban **solo en castellano**… hasta el 2026-07-26, que él
pidió lo contrario desde el móvil: «que el histórico de actualizaciones sea en todos los idiomas,
no solo español». Desde entonces **cada entrada nueva nace en los tres**.

Un texto suelto sigue valiendo y se entiende como castellano — así es como está **todo el
histórico anterior**, y se queda así a propósito: son 68 versiones y 279 entradas, 55 KB, que por
tres idiomas serían 165 KB con el presupuesto de descarga en 277 KB de 310 (gzip). Traducir notas
de hace dos meses al catalán no lo va a leer nadie y cuesta el margen entero.

## §6 quater. El historial se reescribió el 30/11/2026: nada del viejo vuelve a GitHub

Se reescribió todo el historial para sacar `docs/memoria` (llevaba cifras reales en un repo
público) y se forzó en GitHub. Las copias locales aún guardan ramas y worktrees del historial
VIEJO: **un solo push de una de ellas vuelve a subir esos datos.**

- La guarda es `scripts/hooks/pre-push`: rechaza el push si lleva un commit viejo o un fichero
  viejo de `docs/memoria`. Se instala en el `.git` común (vale para todos los worktrees):
  `cp scripts/hooks/pre-push "$(git rev-parse --git-common-dir)/hooks/pre-push"`, junto a
  las listas `aely-shas-viejos.txt` y `aely-blobs-memoria-viejos.txt` (solo hashes, nunca en el repo).
- **Prohibido `--no-verify`** y prohibido «arreglar» un rechazo forzando. Si la guarda salta, rehaz
  el trabajo sobre la rama nueva (`cherry-pick` o diff neto sobre `origin/beta`).
- Rama local sin ver desde el 30/11: antes de trabajar en ella, `git merge-base --is-ancestor`
  contra `origin/beta`. Si no es ancestro, es historial viejo.
- **Nunca exportes `GIT_DIR`, `GIT_WORK_TREE` ni `GIT_INDEX_FILE` en la shell que corre tests.**
  El 04/12/2026 (00:04-00:25) un agente lo hizo y los `git init`/`git config` de
  `pre-push-historial` escribieron en el `.git` común: `core.bare=true`, `hooksPath` a un temporal
  (la guarda dejó de correr) y commits firmados como «t». Un test que lance git le quita las `GIT_*`
  heredadas y le da `cwd` en su temporal, como hace ese test (que ahora lo comprueba con un señuelo).
