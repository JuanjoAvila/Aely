# Documentar (AGENTS §6 bis y §6 ter)

> Hoja de [AGENTS.md](../AGENTS.md): qué documento acompaña a cada cambio y dónde se guarda lo aprendido. Los § son los de AGENTS.md; «esta guía» y «aquí» son AGENTS.md con sus hojas.

## §6 bis. La documentación es parte del cambio, no un extra

**Un cambio no está terminado hasta que la doc que lo describe dice la verdad.** Esta regla ya
estaba implícita en §6 y aun así el README se quedó anunciando **v4.1.0 con la app en la 4.8.0**:
siete versiones de desfase en lo primero que se ve al abrir el repo (lo pilló el usuario, no
nosotros, 2026-07-25). Una regla que solo vive en un `.md` se salta sin que salte nada.

**Por eso los números los vigila un test:** `tests/docs-frescura.test.mjs` (dentro de `npm test`)
falla si `VERSION` no cuadra con `package.json`, `package-lock.json`, la primera entrada de
`CHANGELOG.md`, la primera de `RELEASE_NOTES`, la línea «Estado actual» del `README.md` y la
cabecera + tabla de alineación de `docs/ROADMAP.md`; y si `public/apk.json` no cuadra con
`android/app/build.gradle`. **Si añades otro sitio donde se escriba la versión, añádelo al test**
— si no, es el próximo que se va a quedar rancio.

Lo que el test **no** puede comprobar, y por tanto va en la checklist de quien edita:

| Si tocas… | Actualiza en el MISMO commit |
|-----------|------------------------------|
| Una pantalla o dónde se llega a ella | `README.md` (notas rápidas) y `docs/ROADMAP.md` (dónde vive cada cosa) |
| Estructura de carpetas, scripts o tests | el árbol del `README.md` y `docs/TESTING.md` |
| Un e2e o un módulo de `src/` nuevo | `E2E_MAP` / `CROSSCUTTING` / `CORE` en `scripts/relevant-tests.mjs` (el test aborta si falta) |
| Cualquier cosa de la app, para subirla a beta | `pruebas-beta/<VERSION>.json` (sin ella no se publica) |
| Arquitectura, flujo de datos, sincronizaciones | `docs/ARQUITECTURA.md` |
| Backend, migraciones, secretos o Edge Functions | `docs/SETUP-SUPABASE.md` (y `docs/SETUP-INGEST-TOKEN.md` si es el token) |
| Nativo Android | `docs/SETUP-ANDROID.md` |
| Hogar / gastos compartidos | `docs/HOGAR.md` |
| Algo que el usuario nota | `RELEASE_NOTES` (en cristiano) **y** `CHANGELOG.md` (técnico, con el porqué) |

Y una regla de higiene: **si un documento afirma algo, tiene que ser verificable hoy.** Antes de
copiar una frase de un doc a otro, comprueba que sigue siendo cierta — un doc que miente es peor
que un doc que falta, porque el que viene detrás se lo cree.

## §6 ter. Lo que sabes va al REPO, no solo a tu memoria

Regla suya del 26/7/2026, y con motivo: ese día una sesión del móvil se gastó **medio presupuesto
de tokens** trabajando sobre una rama equivocada. Lo que hacía falta para no hacerlo estaba
escrito… en la memoria local del Claude del PC. Desde el móvil, desde Cursor o desde cualquier
otra IA, eso **no existe**.

> **Él no siempre trabaja desde el PC.** Da igual quién ni desde dónde: si una sesión necesita
> saber algo para no meter la pata, ese algo tiene que estar EN EL REPO.

- Guarda en tu memoria lo que quieras, pero **replícalo siempre**: `npm run memoria` espeja la
  memoria del agente en `docs/memoria/`. Hazlo en la misma tanda en que escribes la memoria, no
  «luego».
- **El repo es PÚBLICO.** Por eso el espejo no es un copiar y pegar: tacha IBAN, correos,
  teléfonos y rutas de Windows, y **aborta sin escribir nada** si algo sensible sobrevive al
  filtro. Si añades un tipo de dato nuevo, añade también su filtro en `scripts/sync-memoria.mjs`.
- El punto de entrada para cualquier agente nuevo es **[`EMPIEZA-AQUI.md`](../EMPIEZA-AQUI.md)** (raíz).
  Si aprendes algo que le habría ahorrado tiempo a la siguiente sesión, va ahí.
- Y lo de siempre: el **porqué** de cada cambio al `CHANGELOG`, el **estado** a `docs/ROADMAP.md`,
  las **reglas** aquí. `npm test` vigila que no se queden atrás.
