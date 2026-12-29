# Cómo se trabaja en Aely

Guía para cualquier IA que toque este repo (Cursor, Claude Code, Copilot…). **Léela entera antes de
editar nada**, y abre la hoja del índice que toque a lo que vas a hacer. Casi todas las reglas están
porque algo se rompió antes por saltárselas. Cada § conserva su número aunque su texto viva en una hoja.

## Índice: si vas a… abre…

| Si vas a… | Abre | § |
|---|---|---|
| Empezar una sesión: ramas, trampas, qué hay vivo | [EMPIEZA-AQUI.md](EMPIEZA-AQUI.md) | |
| Probar algo: una prueba, una pantalla, la suite; dar un cambio por bueno | [docs/TESTING.md](docs/TESTING.md) | §7 |
| Tocar una lista que se pinta, o escribir una prueba de navegador | [docs/TESTING.md](docs/TESTING.md) | §8 |
| Subir versión, publicar en beta, pasar a producción | [docs/PUBLICAR.md](docs/PUBLICAR.md) | §6 |
| Decidir si algo frena una beta («No se cambia», Juanjo, 25/12/2026) | [docs/PUBLICAR.md](docs/PUBLICAR.md) | §6 |
| Hacer push, o rescatar una rama o árbol antiguo | [docs/PUBLICAR.md](docs/PUBLICAR.md) | §6 quater |
| Sacar una APK | [docs/RELEASE.md](docs/RELEASE.md) | |
| Tocar guardado, listas largas, gestos, o medir si va lento | [docs/RENDIMIENTO.md](docs/RENDIMIENTO.md) | §7 bis |
| Cerrar un cambio: qué documento se actualiza con él | [docs/DOCUMENTAR.md](docs/DOCUMENTAR.md) | §6 bis |
| Guardar algo que has aprendido | [docs/DOCUMENTAR.md](docs/DOCUMENTAR.md) | §6 ter |
| Terminar una tanda sin dejar restos, o la limpieza semanal | [docs/LIMPIEZA.md](docs/LIMPIEZA.md) | §3 bis |

## Lo que rompe datos, dinero o el historial (vale siempre, sin abrir ninguna hoja)

- **Todo cambio que el usuario vaya a NOTAR se publica primero en `beta` y lo prueba él.** Va directo a `main` **solo** lo que no puede afectar a lo que él ve: documentación, tests y tooling (§6).
- **PROD: suite ENTERA en verde sobre ese mismo SHA y su OK.** Un verde de la vía rápida de beta no cuenta. **No cherry-pickear de `beta` a `main`**: promociona rondas enteras, y después abre el diff `main` vs `beta` y `npm run test:syntax` (§6).
- **Prohibido `--no-verify`** y prohibido «arreglar» un rechazo forzando: **un solo push del historial viejo vuelve a subir datos personales.** Rama local sin ver desde el 30/11/2026: antes de trabajar en ella, `git merge-base --is-ancestor` contra `origin/beta`; si no es ancestro, es historial viejo (§6 quater).
- **Nunca exportes `GIT_DIR`, `GIT_WORK_TREE` ni `GIT_INDEX_FILE` en la shell que corre tests** (§6 quater).
- **No metas los gastos de vuelta en la clave principal** ni escribas el estado entero «por si acaso»: usa `mcSaveRaw`/`mcLoadRaw` (§7 bis).
- **Los bancos se leen solos al entrar, pero CON TOPE** (`bankAutoToca`). **No añadas otro disparador que se salte ese tope** ni bajes la N sin contar lecturas reales (§7).
- **`npm test` NO prueba qué se pinta.** Cualquier cambio que toque qué se PINTA de una lista o de algo derivado del estado necesita un e2e que abra la pantalla de verdad y compruebe el DOM; si no lo hay, añade uno (§7).
- **Un cambio no está terminado** hasta que su documento dice la verdad (§6 bis) y no quedan restos (§3 bis). Ramas y
  worktrees, también los tuyos: **se pregunta antes de borrar**.

## 1. Lo primero: qué es esto

PWA de finanzas personales **sin build y sin JSX**. React vía `React.createElement`, todo
inlineado en **un solo fichero**. Se despliega sola a GitHub Pages al pushear a `main`.

**Es la app de finanzas REAL de una persona real y de su pareja**, que la usan a diario en el
móvil para decidir qué hacen con su dinero. No es un ejercicio. Un número mal pintado es peor
que una pantalla fea: si un dato no lo sabes, **no te lo inventes** — enséñalo como «—» y di por
qué falta.

## 2. La regla que más veces se ha roto: la fuente única

- **Edita la lógica en `src/modules/*.js`** y el shell en `src/shell.html`. Ensambla con `npm run build` → genera `public/index.html`.
- **NO edites `public/index.html` a mano** salvo assets estáticos (`vendor/`, `sw.js`, iconos). El CI también ejecuta `build-app` antes del deploy.
- **NO crees un `index.html` en la raíz.** Ya pasó: existía un duplicado que se editaba por error
  y dejaba `public/` atrasado — un fix no llegó al móvil hasta consolidar (v3.3.1).
- `www/` y cualquier `bundle` son **generados**. No los toques a mano.
- El CI minifica con esbuild (`scripts/minify-html.mjs`): **NUNCA `minifyIdentifiers`**. Hay
  globales (`t`, `cloud`, …) que no se pueden renombrar sin romper la app.

## 3. Estilo de código (no negociable, para que el diff no cante)

- `React.createElement(...)`, nunca JSX. Hooks vía `const { useState, useEffect, ... } = React;`
  (ya está declarado arriba del todo).
- `function(){}` y `var/const/let` al estilo del fichero. Mira las 20 líneas de alrededor y
  **imita lo que veas** — densidad de comentarios, nombres, comillas, todo.
- **Comentarios en castellano y explicando el PORQUÉ**, no el qué. El estilo de la casa es dejar
  escrito el motivo y, si viene de un fallo real, la fecha/feedback:
  ```js
  // Sin sugerencia clara el defecto es NO TOCAR (antes era «crear nueva» y el import
  // sembraba posiciones extra de valores ya vendidos — feedback 2026-07-13).
  ```
- **Cero dependencias nuevas. Cero CDNs de terceros.** Todo va auto-hospedado en `public/vendor/`
  y `public/fonts/` porque la app funciona **offline completa**. Si crees que necesitas una
  librería, pregunta antes.

## 4. Textos: SIEMPRE en tres idiomas

Hay tres bloques de idioma: `LANG.es`, `LANG.en`, `LANG.ca`. **Cada clave nueva va en los tres.**
Se usan con `t("clave")` y `tf("clave",{x:…})` para interpolar.

Las notas de versión (`RELEASE_NOTES`) también: **cada entrada nueva nace en los tres**:

```js
{v:"4.12.0", d:"…", t:{es:"…",en:"…",ca:"…"}, items:{es:[…],en:[…],ca:[…]}}
```

### Y el TONO de `RELEASE_NOTES` no es negociable (feedback 2026-07-26)

**Las lee toda la familia, no quien las escribió.** Genéricas, en cristiano, impersonales:

- **Nada dirigido al dueño**: ni «lo que rechazaste», ni «como pediste», ni «tu móvil».
- **Nada de la cocina**: ni canal de pruebas, ni rondas de beta, ni números internos.
- **Nada técnico**: ni identificadores, ni manifiestos, ni listeners, ni umbrales en px.
- Se cuenta **qué se nota y qué se puede hacer ahora**, como la nota de cualquier app.

El porqué técnico va al `CHANGELOG.md`, que es justo donde sí se quiere con todo el detalle.
Ejemplos de nota mala y buena: [docs/PUBLICAR.md](docs/PUBLICAR.md), §4.

## 5. Diálogos: NO uses `window.prompt` / `confirm` / `alert`

Pintan el cuadro **nativo** de Android (gris, tipografía ajena, botones «CANCEL/OK» en inglés con
la app en español). Se sustituyeron todos en la v3.100.0 tras quejarse un usuario real.

Usa `askText({...})` y `askConfirm({...})` (busca `AskHost` en el fichero). **Devuelven promesas**,
mientras que el prompt nativo era síncrono → al portar código hay que meter lo de después dentro
del `.then()`, ojo con los `return` tempranos del patrón viejo:

```js
askText({ title:tf("db_amortize_prompt",{name:d.name}), sub:tf("db_amortize_sub",{x:eur(bal)}),
  ph:"0,00 €", ok:"💸 "+t("db_amortize"), chips:[{v:100,label:"100 €"}] })
  .then(function(raw){ if(raw==null) return; /* null = canceló */ });
```

Para el look, reutiliza lo que ya existe: `.tabsheet`, `.btn btn-primary` / `.btn-ghost`, `.chip`,
`.hint`, `.row`, y las variables CSS (`var(--mint)`, `var(--surface)`, …). **No inventes colores.**

## 9. Privacidad y dinero

- Repo **público** (lo exige Pages gratis) → **jamás** un secreto, una clave ni datos personales
  en el cliente ni en el repo. Los CSV de extractos del usuario **no se commitean nunca**.
- Los CSV se procesan **en el móvil**, no se suben a ningún sitio. Que siga así.
- Los importadores **nunca pisan a ciegas**: previsualización + el usuario mapea + solo se toca lo
  mapeado. Si un dato no viene en el extracto (p. ej. el coste del oro), se respeta el que hubiera
  (`if(po.cost!=null) patch.cost=po.cost;`) y se explica en la UI.
