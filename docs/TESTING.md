# Cómo se prueba

> Hoja de [AGENTS.md](../AGENTS.md): la receta, qué verde vale (§7) y qué falta por cubrir (§8). Los § son los de
> AGENTS.md. Órdenes para Git Bash, desde la raíz del repo; tiempos medidos el 28/12/2026 en un PC sin carga.

**1. Antes de nada** (una vez por árbol, y el build cada vez que toques `src/`):

```sh
node --version                    # la nube usa Node 20; en local vale una mayor
npm ci                            # solo si no hay node_modules, o si cambió package-lock.json
npx playwright install chromium   # solo si no hay Chromium; con uno ya puesto, PLAYWRIGHT_CHROMIUM_PATH
npm run build                     # 4 s. Las de navegador abren lo construido: sin build pruebas lo viejo
```

Si `node_modules` es un enlace a otro árbol, no lances `npm ci`: puede vaciar el del otro. El build
cambia ficheros de `public/`: al hacer commit, añade los tuyos por su nombre.

**2. Una prueba suelta** (menos de 1 s casi todas; `sync-memoria`, 3 min):

```sh
node tests/gastos-periodo.test.mjs; echo "EXIT $?"
```

**3. Una de navegador suelta** (6 s; levanta y cierra ella sola el servidor, sin ventana; la primera vez
`npx` baja `serve` de internet):

```sh
npx playwright test --config=playwright.config.mjs e2e/smoke.spec.mjs
npx playwright test --config=playwright.config.mjs e2e/listas-render.spec.mjs -g "sin bancos caídos"   # un solo caso
```

**4. Las asociadas a un cambio.** Las eliges tú y las escribes en `pruebas-beta/<VERSION>.json`
([formato](../pruebas-beta/README.md)). Para correrlas aquí, sus nombres en las órdenes 2 y 3 (varias de
navegador, una detrás de otra en la misma línea; dos ficheros, 14 casos, 55 s). Para elegirlas:

```sh
node scripts/relevant-tests.mjs --files src/modules/09-tab-debts-goals.js   # qué toca ese módulo; no corre nada
npm run beta:lista                                                          # qué correrá el push; roja si falta la lista o no cabe
```

El mapa peca de largo (ese módulo da 105 de 397): es de donde se escoge, no la lista. Por eso
`npm run test:relevant`, que corre todo lo del mapa, tampoco es para ir probando.

**5. La suite entera va en la nube, no en tu PC**: Actions → «Publicar BETA» → Run workflow sobre la rama
`beta`. Entre 21 y 24 min en las últimas pasadas verdes; en serie (`npm test`) son horas. Ojo: si sale
verde y `beta` no se ha movido, también publica la beta.

**6. Dos pantallas a la vez.** Entre árboles distintos no hay que hacer nada: el puerto sale de la carpeta
(300 posibles; si coinciden, `MC_E2E_PORT`). En el mismo árbol, cada una con su puerto y su salida, o una
borra los resultados de la otra (54 s las dos):

```sh
MC_E2E_PORT=4601 MC_E2E_OUTPUT_DIR=test-results/a MC_E2E_REPORT=test-results/a.json npx playwright test --config=playwright.config.mjs e2e/smoke.spec.mjs & A=$!
MC_E2E_PORT=4602 MC_E2E_OUTPUT_DIR=test-results/b MC_E2E_REPORT=test-results/b.json npx playwright test --config=playwright.config.mjs e2e/listas-render.spec.mjs & B=$!
wait $A; echo "A $?"; wait $B; echo "B $?"
```

Un puerto ya ocupado se reutiliza sin mirar qué sirve: elige uno libre o probarás el código de otro.

**7. Qué verde vale.** El tuyo, si has visto `EXIT 0` y el número de casos (`14 passed`), no solo «no ha
fallado». El de un push a `beta` dice que no se pierden datos ni dinero y que lo tocado va. Para
producción solo vale la suite entera en verde sobre ese mismo commit.

**8. Qué rojo es de los de siempre.** Demostrable con un fichero del repo, solo uno: `docs-frescura` con «no
hay código publicable sin subir VERSION» en una rama que no se llame `beta` ([EMPIEZA-AQUI](../EMPIEZA-AQUI.md),
trampa 4). Cualquier otra línea roja de esa prueba sí es tuya. **No hay lista de rojos conocidos ni de
pruebas inestables**: ante otro rojo, corre lo mismo sobre la base; si allí sale verde, es tuyo. En la nube
una de navegador que falla se repite una vez; en local no.

## §7. Verificar de verdad (no «debería funcionar»)

- **Tests automáticos:** `npm test` (sintaxis del monolito con `vm.Script` + lógica financiera, parsers Revolut e ingest). Corre **entero** en CI de `main` y al promocionar. ⚠ Desde el 22/12/2026, por orden de Juanjo, un push a `beta` corre solo sintaxis y build, el paquete fijo de datos y dinero y las pruebas que quien sube escribe en `pruebas-beta/<VERSION>.json` (§6), y publica solo si salen verdes. La suite entera se lanza aparte, a mano. Así que **un verde en `beta` no dice que lo demás funcione**: dice que no se pierden datos ni dinero y que lo tocado va; el resultado de la suite entera hay que mirarlo aparte. El mapa por carpetas (`scripts/relevant-tests.mjs`) ya no decide qué corre en un push: sirve para escribir la lista (`npm run test:relevant`), y el test `relevant-tests` sigue abortando si un spec o un módulo nuevo de `src/` queda sin apuntar. **No caza un spec mal colgado** (gastos-cajones bajo Hogar).
- Sintaxis del monolito: extrae los `<script>` y pásalos por `new vm.Script(...)`. Un `node --check`
  del HTML no vale.
- Pruébalo **en el navegador** con datos reales antes de cantar victoria. En la v3.100.0, el parser
  de metales estaba perfecto y aun así el oro no se auto-emparejaba: eso **no se ve leyendo el
  código**, solo abriéndolo.
- **El Service Worker sirve portada, trozos y textos de su paquete guardado**: si recargas y ves código
  viejo, no estás loco. En local `sw.js` no va sellado, así que no cambia solo por más que recargues.
  Desregístralo y borra cachés antes de dar nada por bueno.
- Si parseas un fichero (CSV de bróker…), monta un banco de pruebas en Node contra el fichero
  REAL y comprueba el resultado por **dos vías independientes** (así se validó el oro: saldo
  acumulado vs. suma de importes − comisiones, ambas 0,258218 XAU).
- **Si quitas o rediseñas una pantalla, audita sus puertas de entrada.** El rediseño v4 dejó
  huérfanos (código vivo sin camino en la UI) el rol de cuenta, Hogar/Compartido, la huella y
  el cerrar sesión — el usuario tardó un día en notarlo y hubo que recuperarlos (4.1.0).
  Lista qué solo se alcanzaba desde lo que tocas antes de darlo por terminado.
- **`npm test` (unitarios + sintaxis) NO prueba qué se pinta.** Bug real (4.7.1, 2026-07-23): al
  quitar la UI de ordenar brókers, `groups=groupsBase.map(g=>g[0])` convertía las ternas
  `[id,nombre,subtítulo]` en strings sueltos; aguas abajo se leía `g[0]`/`g[1]` como si siguieran
  siendo la terna, así que `g[0]` pasaba a ser la PRIMERA LETRA del id. El filtro por `i.ent` dejó
  de casar nada y **los tres bloques de Cartera → Inversiones desaparecieron**. `npm test` seguía
  en verde (sintaxis y lógica pura estaban bien) y nadie lo vio hasta que el usuario preguntó por
  qué no cambiaba la versión. **Regla:** cualquier cambio que toque qué se PINTA de una lista/
  render derivado del estado (no solo lógica) necesita un e2e que abra la pantalla de verdad y
  compruebe el DOM — no basta con leer el diff y decir «tiene buena pinta». Antes de dar un cambio
  de UI por terminado, pregúntate: *¿qué e2e fallaría si este cambio rompe lo que se ve?* Si la
  respuesta es «ninguno», añade uno (ver `e2e/cartera-inversiones.spec.mjs` como plantilla:
  siembra estado con `seedLoggedInDashboard(page, overrides)` de `e2e/fixtures.mjs`, navega a la
  pantalla real y asere contra selectores del DOM, no contra el código fuente).
- **Open Banking se lee solo al entrar, pero CON TOPE** (orden del dueño, 16/11/2026: «que
  sincronice las cuentas al entrar… si entras seguido, que no se pueda»). De la 4.1.0 a entonces
  fue SOLO a demanda, porque leer en cada apertura (30-90 min de margen) hizo que Caixa y
  Sabadell caducaran el consentimiento por «uso robótico». PSD2 sin usuario presente da ~4
  lecturas al día por cuenta y Enable Banking cuenta TODAS como desatendidas, también el botón.
  Por eso la lectura sola pasa por `bankAutoToca` (08): 6 h desde la última, 3 al día contando
  las manuales, y hasta mañana tras un 429 o un permiso rechazado. **No añadas otro disparador
  que se salte ese tope** ni bajes la N sin contar lecturas reales. Detalle en docs/ARQUITECTURA.md.
- **Updates:** transporte en `12-boot.js`, estado de UI en `useUpdates()` (10-app-components).
  Lógica nueva de updates → al hook, no a efectos sueltos en App.

## §8. Cobertura e2e: pendiente ampliar (no solo brókers)

Hoy `e2e/` cubre: arranque/onboarding, el sheet de «Apuntar», borrar cuenta, la animación de
perfil y (desde 4.7.1) los bloques de brókers en Cartera. El resto de listas derivadas del estado
— Deudas y Metas (`09-tab-debts-goals.js`), Fijos (`07-tab-patri-fijos.js`), Hogar/Compartido
(`13-hogar.js`), «Tus cuentas» en Cartera — pueden sufrir el mismo tipo de bug que los brókers
(un `.map` que cambia de forma y deja de casar downstream) sin que ningún test se entere, porque
son render puro y `npm test` no abre pantallas.

**Si tocas o rediseñas cualquiera de esas listas, añade un e2e** siguiendo el patrón de
`e2e/cartera-inversiones.spec.mjs`: siembra estado con `seedLoggedInDashboard(page, overrides)`
(acepta overrides desde 4.7.1 — no dupliques el objeto de estado entero), navega a la pantalla
real y asere `toHaveCount`/`toContainText` contra el DOM, no contra el código. **Y en el mismo
commit**, una línea en `E2E_MAP` (o `CROSSCUTTING` si no es de una pantalla) y el spec en la lista
de la versión (`pruebas-beta/`) — si no, antes de beta no corre. No hace falta migrar todo de golpe: añade cobertura de la zona que
toques, así el hueco se va cerrando solo.

**Estado en 4.8.0: el hueco de §8 está cerrado** (Deudas, Metas, Recibos y «Tus cuentas» tienen
e2e en `listas-render.spec.mjs`). El suite pasó de 10 a 34 pruebas. Mapa de lo que hay:

| Fichero | Qué protege |
|---------|-------------|
| `smoke` · `apuntar-sheet` · `profile-anim` · `delete-account` | arranque, hoja de Apuntar, perfil, borrar cuenta |
| `cartera-inversiones` | bloques de brókers (regresión de 4.7.1) |
| `listas-render` | Deudas, Metas, Recibos y cuentas + banner de bancos caídos |
| `gastos-concepto` | concepto del movimiento en lista, ficha y buscador |
| `gastos-cajones` · `gastos-diario-filtro` | qué cuenta / no cuenta, y que el filtro arranque con TODOS los bancos de gasto diario |
| `persistencia` | guardado partido, migración del formato viejo y que volver a primer plano no reescriba el histórico |
| `modo-pruebas` | que el banco de pruebas NO toque la cartera real |
| `csp` | que la política de seguridad no bloquee nada de la app (rompe en silencio) |
| `rendimiento` | que el trabajo no se dispare con un histórico grande |

Notas de fontanería para escribir e2e aquí:
- **Solo hay CUATRO pestañas** (`tabOrderOf`): `inicio`, `gastos`, `plan`, `cartera`. Deudas, Metas
  y Recibos están DENTRO de Plan, en `.v4-seg-btn` — no hay `data-tour="metas"`.
- Apuntar va por `.botnav-fab` y **teclado propio** (`.v4-keys button`), no por un `<input>`.
- `page.addInitScript` se re-ejecuta en CADA carga, también tras un `location.reload()`. Si el test
  siembra algo que la app va a cambiar, mete un guardo (`_e2eSeeded`) o nunca verás el cambio.
- Para comprobar si algo se reescribió, **envuelve `localStorage.setItem` y cuenta**. Marcar un
  array con una propiedad no vale: `JSON.stringify` de un Array tira todo lo que no sea índice.
- El binario de Chromium se puede fijar con `PLAYWRIGHT_CHROMIUM_PATH` (entornos con uno ya
  instalado y una versión de Playwright que espera otra build).

`npm test` también corre ahora **`i18n-keys`** (hace cumplir §4: toda clave usada existe en los
tres idiomas y con los mismos `{placeholders}`) y **`security`** (invariantes que no se ven en un
diff: que toda escritura nueva de `cloud` esté en `CLOUD_WRITES` —si no, el modo pruebas escribiría
en producción—, que ninguna credencial salga de `Math.random()` y que la CSP conserve lo que
importa).

---

# Historial de candidatas

De aquí abajo, qué comprobó cada versión en su día. Las capas de prueba y la CI están en «Testing — Aely».

Arneses de `runBankSync` tras la beta 4.26.208 (01/11/2026):
`banco-sintetico` y `ob-hueco-sync` extraen las sentencias reales hasta
`imported=importObExpenses(...)`: comprueban el importador y el suelo de la respuesta,
antes de la transformación del plan mensual. Los updaters completos de
`bank-download-fixture` y `refund-polarity` inyectan además `trMonthlyImportPlan`
desde la lógica real, sin sustituirla por un doble. Las aserciones no cambian.
La comprobación dirigida, con `TZ=Europe/Madrid` y `TZ=UTC`, es:

```sh
node --test --test-concurrency=1 tests/compras-identicas-ids.test.mjs tests/fin10-absorption-scope.test.mjs tests/fin15-pendiente-contabilizada.test.mjs tests/h2-account-phases.test.mjs tests/bank-download-incomplete.test.mjs tests/bank-sync-acuse.test.mjs tests/bank-reconnect.test.mjs tests/bank-revoke-callback-race.test.mjs tests/ob-hueco-sync.test.mjs tests/refund-polarity.test.mjs
```

En ambas zonas termina con EXIT 0 (283 tests contados por Node, incluidos los
ficheros con su propio contador); también pasa `npm run test:syntax`. La base
sin adaptar falla en extracción y por `trMonthlyImportPlan` sin inyectar.
Son pruebas sintéticas locales, no una sincronización bancaria ni una entrega.

Candidata de entrada propia: casos añadidos a tests/own-transfer-confirm.test.mjs y e2e/own-transfer-confirm.spec.mjs, conservando registro y assertions previas. Validados en fixture aislada: 268 casos de transferencias, persistencia y siete suites complementarias; Playwright 95/95 con un trabajador y sin reintentos. Cubre sin pareja, inversa individual, opt-in, ACK parcial, replay de updater y fuente intacta. Causal en la base 1f18359: mismo caso sin pareja falla por ausencia de la acción. Las comprobaciones esperan la persistencia local de 400 ms y reproducen la reevaluación de updaters tras terminar una operación. Build oficial, CI y móvil real siguen pendientes. [Contrato](briefs/own-transfer-income-manual.md).

PRO03 · avisos precomputados del worker nativo:
`node tests/pro03-native-precomputed-alert.test.mjs`, ya registrado en `steps`,
compila y ejecuta el worker real en JVM con fronteras Android sintéticas.
Busca java y javac juntos en `--jdk-home`, `JAVA_HOME` o `PATH`; si falta JDK,
imprime `SKIP pro03-native-precomputed-alert` y termina con EXIT 0 antes de crear
temporales. Con JDK presente, errores de compilación, ejecución o aserciones
siguen fallando. Cada invocación recoge sus propias fuentes, clases y logs TEMP,
tanto al pasar como al fallar, sin atravesar enlaces ni limpiar carpetas previas.
Para conservar logs, copias de diagnóstico y `RESULT.json` con hashes y estado
de cleanup, usar `--output-dir=<directorio-de-evidencia>`: crea una subcarpeta
nueva fuera del runtime desechable; los hashes de fuentes transitorias no prometen
que esos archivos sigan en disco. Javac/JVM son secuenciales con CPU1/SerialGC,
sin reintentos. Esto no acredita el parser/framework Android ni un móvil real.

FIN29/30, candidata local en verificación (28/10/2026):
`node --test --test-concurrency=1 tests/fin29-30-rename-scope.test.mjs`, registrado
en `steps`, ensambla módulos y shell literalmente en memoria, sin generados ni
cambios del extractor FIN19. La versión original fallida
`31d09ebd56c48b8d3cc8ebd5274aa62808c8e3e8e939af9fff3848e475768170` y todos los
fallos posteriores se conservan como evidencia privada inmutable.
La sucesora pasa 28 escenarios: seis fichas con 54 etapas de 640 céntimos,
tres resultados de DELETE en dos bancos con restauración repetida y 640/320/640,
dos controles de signo/manual, ocho guardas reales (incluido UPDATE23505 atómico)
y seis controles de alias nativo JS/TS. Exige filas completas, presupuestos por banco
y espejo TypeScript. Un RED JS320/TS0 precede al guard TS que replica la clasificación
macrodroid de ob: con evento y dup/ordinal, conservando OB ordinario y ob-hist.
El fixture observa el writer real y simula sb.from: distingue llamadas, upserts e
inserciones, respeta ignoreDuplicates y rechaza UPDATE de terna duplicada antes de
mutar. Categoría sintética explícita bares evita confundir la autodetección de otros
al leer BAR SL con pérdida de campos; el fallo previo también queda congelado.
R4 renamed-widget ahora ensambla la fuente actual y separa sus instantes por +1/+2ms
dentro del mismo día, sin mover a ni ordinales. Pasa 2/2 con 960 manual/640 colisión
y el mutante intactos. El fallo anterior de ese spec leía el HTML generado antiguo
y no acreditaba el candidato actual. Esbuild 0.25.5 existente coincide con el lock;
se reutiliza sin instalación ni cambios de dependencias.
Regresión anterior con el fixture nuevo: main1, R4 2, R5/R6 11, R7 28, backfill7,
R4 counter6 y R5 counter7 pasaron. FIN29_30_EVIDENCE y los overrides/evidencias
FIN19_R4, FIN19_R5, FIN19_R7 y FIN29_30_BACKFILL conservan fuentes y etapas.
El RED R8 anterior0/6 queda congelado: el tercer pull perdía noCard y devolvía
ingreso→traspaso, split/net20000→0, con el signo intacto. La decisión de contrato
posterior protege los cambios reales de category/noCard mediante expenseEditPending.
R8 ahora pasa14/14 con fuente literal: los seis originales conservan filas completas,
54 etapas y cifras; otros ocho comprueban writer real, liberación y autoridad remota
posterior, confirmación parcial, otro UUID, ACK solo nombre/cero filas/rechazo/DO
NOTHING y un eco anterior frente a una decisión nueva. No se presembran pendientes.
La expectativa de fila completa incluye el pendiente real; la de lápidas exige
alias exacto con hora exacta y ausencia de las antiguas lápidas global y de borrado.
El primer intento nuevo que descubrió ese oráculo de lápida desactualizado se conserva.
La revisión independiente detectó además la composición con keepCategoryChoices:
ni catStale local ni catStale entrante de regla aprendida pueden confirmar categoría.
Ambas ramas tienen RED sobre el candidato anterior y GREEN con la guarda mínima;
setCat y rename son callbacks reales y el pull ejecuta la composición completa.
La regla usa categoría aprendible y un instante remoto corregido +1ms que evita
prestar la clave anterior desde el contador; los controles previos que no activaban
la rama se conservan como fallos de fixture/controles negativos, no como RED causal.
La misma revisión halló seeds con tuple único imposible. Main/R5/R7 usan instantes
por índice +1ms en el mismo día; el fixture valida la unicidad inicial. El control
UPDATE23505 conserva el mismo instante y comercios inicialmente distintos para que
el conflicto nazca del UPDATE real. Se mantienen filas completas, 640/320 y mutantes.
Pasan55 pruebas afectadas: R8 14, main2 (28 escenarios anteriores y cinco variantes
de comercio vacío/null/ausente/espacios/ordinario con controles sin alias), R5/R6 11
y R7 28. La paridad vacía tiene su RED JS0/TS320 antes del fallback Gasto solo en
el alias TS nuevo. R4 y los demás verdes anteriores se conservan sin repetición.
Sigue pendiente la revisión financiera independiente del SHA final antes de publicar.
Node 24 usa tipos nativos y CI Node20 su esbuild existente; un worker,
offline, cero retries. No acredita servicio remoto, widget desplegado ni móvil.

Debounce nativo por identidad (integrado en la beta 4.26.185 / APK 62, 26/10/2026):
`node tests/native-event-debounce.test.mjs`, registrado en `scripts/run-tests.mjs`,
compila el listener completo y `NativeEventDebounce` reales con JDK 21. Android, preferencias,
reloj y transporte son fronteras sintéticas offline. Puede fijarse `JAVA_HOME`;
`MC_NATIVE_DEBOUNCE_OUTPUT_DIR` conserva manifest, comandos, stdout/stderr y EXIT.
Javac y una JVM corren en serie con `ActiveProcessorCount=1`/SerialGC y cero reintentos.
El RED de la base compila con EXIT 0 y falla en la primera aserción causal: dos eventos
de igual texto deben admitir dos envíos, pero admite uno. El GREEN usa el mismo arnés
con el helper de producto: A/B/A, persistencia entre listeners, 179999/180000 ms sin
renovar duplicados, concurrencia controlada, rollback fail-open, identidad vacía,
fallback de key/postTime y payload/v1. El tail de hash/transporte/cola/ACK se coteja
con la base. Estas comprobaciones JVM no acreditan el framework Android ni un móvil;
la entrega exige APK nueva y aceptación física. RED y GREEN requieren admisiones separadas.

PR315 (26/10): `node scripts/run-deno-tests.mjs supabase/functions/bank-sync/overflow-resume.test.ts`
ejecuta el guardián del contrato conservado: hasta doce páginas exitosas, con un
único intento inicial extra si se rechaza el periodo (máximo trece). La ventana de
doce páginas debe llegar ENTERA, con referencias y céntimos exactos, con y sin
rechazo, en dos cuentas independientes. Otros errores no estrenan otro cupo.

Incluye sin rebajar las cinco regresiones con `flattenBankTx` y `obReferenceKey`
reales, cargadas de `src/modules`: corrección de céntimos, signo y comercio,
PDNG→BOOK y retirada de una fila. El handler/lector son reales; SDK, BD y proveedor
son dobles sintéticos. No abre puertos ni usa red. Registrado en ambos runners con
lectura acotada a `supabase/functions` y `src/modules`. El oráculo nuevo falla en la
cabeza de tope estricto y pasa al restaurar la semántica base. No acredita banco
real, atomicidad PostgreSQL, CI, despliegue ni aceptación móvil.

`attempt-budget.test.ts` conserva los catorce casos del lector/handler, adaptados
al contrato de páginas exitosas: límites menores, rechazos y otros errores, filas,
céntimos, timeout, continuación y guardia de transporte compartida del tramo. Los
hallazgos del cursor desbordado y partial/sealed quedan en BACKLOG, sin arreglo en
esta conversión.

SEC02 (26/10): `node tests/sec02-edge-limits-replay.test.mjs`, registrado en el runner
y en `STEPS_SUPABASE`, ejecuta handlers/helpers TypeScript reales con SDK/RPC/proveedor
sintéticos: cinco grupos, EXIT 0. Comprueba buckets/umbrales/ventanas enviados, cuotas de
ayuda por usuario/día/global, 16 invocaciones solapadas con 15 pagos admitidos, cierre ante
fallo del RPC y separación de ACK/importe por owner y mes (1990 céntimos). `quotaDb` es un
doble: no valida atomicidad ni expiración real de PostgreSQL. No usa Deno, red ni datos reales.
La fixture usa el esbuild existente del proyecto y sintaxis compatible con Node 20 de CI;
no se cambian dependencias. `AELY_SEC02_ESBUILD` permite leer otra instalación ya existente
en el arnés local, sin instalar ni modificar `node_modules`.

Mutaciones opcionales `SEC02_MUTANT=help-sin-freno`, `help-fallo-abierto` e
`ingest-ack-sin-owner` deben hacer fallar el oráculo correspondiente; no se ejecutan en
la corrida normal. El segundo elimina los chequeos `checked` de las tres cuotas: quitar
solo el primero sigue cerrado por el siguiente. Los RED de producto permanecen privados;
no se registra como verde una expectativa que congele el defecto. [Informe, límites y
hallazgos](briefs/sec02-edge-limits-replay-audit.md). No acredita CI, BD, despliegue o móvil.

PR304 R2: `pull-historico-entero.test.mjs`, ya registrado, ejecuta el efecto real de
autenticación y `cloud.onAuth` con transporte/reloj sintéticos. La regresión automática
no llama a `start` ni a sync después de renovar: cubre `TOKEN_REFRESHED`, `SIGNED_IN`,
`INITIAL_SESSION` y la continuación de `cloud.session` con otro objeto del mismo UID.
Comprueba opciones del login, commit React diferido, gastos, reserva mensual,
respuestas/rechazos viejos, ráfagas, salida y desmontaje. Un caso separado confronta
un disparador de primer plano/edición antes del turno diferido. Los extractores de
`inicio-deuda-futura` e `inicio-v42` inyectan la identidad `readSession`; el segundo
rechaza el callback de una sesión sustituida y comprueba la unión de 400 cierres
con un callback nuevo de la sesión vigente. La focal de pull y ambos extractores
terminó 70/70; los consumidores de auth de FIN17, 46/46. Los contratos históricos
`auth-disposal` y `auth-disposal-fit` terminaron con EXIT 0. La regresión automática
falla causalmente sobre `8d410b86` (un GET en vez de dos); el caso del disparador
intercalado falló antes de conservar opciones (1000 en vez de 2468), y pasa tras
el ajuste. Se mantienen los oráculos financieros y de descarte tardío.

La validación Node completa sigue pendiente del turno serial y de resolver
el gate histórico de versión: `docs-frescura` da EXIT 1 ya con HEAD `8d410b86`,
por el único cambio de producto posterior al ancla `49f0fe84`, con versión
4.26.173. Sus trece comprobaciones de metadata y texto pasan. Test y metadatos
son idénticos a esa base; no se cambian rama, entorno, historia ni versión para
alterar el resultado. Revisión parental, CI, integración y móvil siguen pendientes.

INC1810-01: `inc1810-deuda-guardar.spec.mjs`, registrado para `09-tab-debts-goals.js`,
abre la hoja real de Deudas y guarda sin cambios, nombre/nota/TAE y una subida válida
de cuota. Comprueba céntimos, campos desconocidos y persistencia tras recargar.
La negativa FIN16 debe responder en dos intentos con el error completo dentro de la
pantalla y sin modificar datos; cancelar conserva el estado. Un campo mal formado
mantiene el borrador y permite corregirlo. Los cinco casos pasan en la base intacta
`04cf63ec455fad809e0934c1f1f180ab41dd797c`; no reproducen el bloqueo humano ni
acreditan aceptación móvil. [Alcance y evidencia](briefs/inc1810-deuda-guardar.md).

UX18: `e2e/ux18-preferencias-nube.spec.mjs` está registrado para i18n, Ajustes, App y Cartera. Usa SDK/DOM/paquetes reales con transporte CAS sintético persistente al recargar. Protege idioma remoto EN/CA, orden local con pull retenido, replay, campos desconocidos, fallo HTTP/offline y recuperación, selecciones tardías y desmontaje. [Causa y límites](briefs/ux18-preferencias-nube.md).

PR297 R2: `pr297-r2-plan-sync.test.mjs` está registrado en el runner y `pr297-r2-plan-sync.spec.mjs` en el mapa del núcleo/transporte. Oráculos sintéticos de céntimos, LWW sin base y tres vías con base, confirmaciones compactas por owner, vínculo local sin gastos en app_state, metadata de pago, referencias estables y 1000 lápidas. La versión completa se contrasta con `node:crypto`, incluyendo Unicode, padding SHA-256, claves JSON especiales e id numérico frente a string.

El navegador cuenta lecturas/avisos durante más de doce segundos con Plan inválido y exige un PATCH/CAS no vacío tras una edición real, con propietario, revisión y céntimos. Retiene GET de estado y de gastos para comprobar intenciones que llegan durante el vuelo. El dispositivo B de primera lectura no hereda `_planSync`/`_goalSync` privados de A. La prueba de toque real desplaza el botón a la vista y registra su geometría antes del tap; conserva el oráculo de cierre y movimiento.

SAVEDAT: `savedat-arranque.spec.mjs`, registrado para `07-tab-patri-fijos.js` y `11-app-main.js`,
usa reloj natural, dos titulares, edición DOM, offline/recarga/CAS y campos desconocidos.
El backup se exige después de la primera lectura/commit exitosos; con GET retenido
no hay POST ni actualización de lastBackup. `persist-commit.test.mjs` verifica el setter real.
R2 fuerza un histórico de bienes discordante al cambiar de día y una respuesta de
bróker disponible mientras A espera su primer GET. Exige el sello antiguo antes
del pull, ningún sync prematuro y después la edición de B, sus campos desconocidos
y los importes exactos. Se conservan los cuatro casos anteriores, incluida la
edición humana durante GET; una respuesta real del bróker posterior sí puede sellar.
[Contrato](briefs/savedat-arranque.md).

FIN04 primera lectura: `fin04-first-pull.test.mjs` en el runner y
`fin04-first-pull.spec.mjs` en el mapa de `11-app-main.js`. GET retenido, SDK real,
dos contextos sintéticos, INSERT/CAS/ACK y sesión. R2 añade `fin04-recovery.spec.mjs`
para recuperación por eventos, rescate inválido, colisión y refresco fallido;
`metas-pull-transport.test.mjs` comprueba React diferido, lecturas intercaladas y cambio
de sesión. R3 añade `fin04-commit.test.mjs`: commit frente a render descartado,
debounce, backup sin re-sello y ACK antiguo durante otro merge, tanto en respuesta
como en updater diferido. El doble común respeta INSERT único, filtros CAS y filas
devueltas. Persistencia/refresco se ejecutan por sus nombres reales de spec.
[Alcance A](briefs/fin04-primera-lectura.md).

Plan reconstruido: `tests/fin04-plan-three-way.test.mjs` está registrado en el runner;
`e2e/fin04-plan-three-way.spec.mjs`, en el mapa de sus siete módulos. Protegen grupos
atómicos, céntimos, referencias y campos desconocidos, ACK durante edición, conflictos
privados sin truncado, lápidas de deuda frente a copia intacta o editada en ambos
sentidos, y marcas offline con y sin base privada anterior. El pull real extraído
distingue render descartado y commit: Plan inválido avisa, termina su vuelo y permite
un segundo GET válido y su CAS. Los E2E usan dos SDK/React reales con transporte
sintético, borrado/edición DOM, recarga de ambos clientes, recuperación explícita y
descarte confirmado en es/en/ca. Un mutante dirigido vigila cada contrato causal.
No se ejecutan operaciones bancarias ni se acredita aceptación móvil real con estos
clientes. Logs, fuentes previas y recursos propios de cada corrida se conservan por
separado; una corrección del arnés no cuenta como ROJO del producto.
Los arneses extraídos de seguridad/auth suministran el ACK real y la limpieza de
Plan. El caso de deuda futura parte de una lectura confirmada antes de editar;
conserva sus aserciones monetarias. El cierre de dependencias del catálogo sigue
siendo un gate de integración independiente de estos ajustes de contexto.

R4 añade `refresh-single-flight` en el spec FIN04 de renombrado: retiene gastos y
repite eventos de primer plano/conexión, exigiendo una sola lectura simultánea.
`permanent-rename` conserva la aserción de una llamada real a `showToast`, los tres
rechazos, la cuarentena durable y el reintento explícito. La evidencia de fallo
incluye los avisos y sus llamadas para distinguir el rechazo del renombrado de un
conflicto CAS incidental; ningún aviso de conflicto humano se filtra por sesión.
Cinco guardianes nuevos en `fin04-commit.test.mjs` cubren el no-op remoto, la
confirmación durable que falta en nube, las reversiones con envíos pendientes y
conflictos visibles de dinero/campos desconocidos. Los nueve casos anteriores
conservan sus aserciones. Los harnesses del pull extraído reciben la referencia de
sesión nueva; la reentrada normal comparte vuelo y la sustitución adversarial de
transporte se inyecta expresamente, conservando los oráculos de Metas y del widget.

R5 añade cinco casos focales al mismo `fin04-commit.test.mjs`: ráfaga y promesa
retenida hasta la nueva foto, recuperación de error con solicitud pendiente,
rechazo final y cambio de sesión del mismo o de otro titular. Conservan una edición
local y los 80 remotos frente a la foto anterior de 70. `expense-reread` usa dos
contextos con SDK real: B inserta el gasto después de capturar el GET retenido de A,
y A debe releer sin otro evento humano. La regresión del widget vive además en
`persistencia`, con su aserción original de 80. Los dobles de `refund-polarity` y
`fin19-r3-scope-cost` suministran generación y sesión coherentes al updater real,
sin retirar su guarda ni cambiar las aserciones financieras.

FIN04 fase 1: `fin04-rename-note-ack.test.mjs` en el runner Node y `fin04-rename-note-ack.spec.mjs`
en el mapa de Gastos. Dos contextos y SDK real con transporte simulado; ACK exacto, identidad
local, nota concurrente, reintento y cero escrituras en modo pruebas (33 escritores). R2 añade
legacy sin timestamps, lápidas, metadatos en ambos órdenes, importes conflictivos, red caída,
fila aún no subida y ACK de renombrado tardío. Mutantes ejecutables en merge-expenses-cloud
y expense-note. [Contrato y límites](briefs/fin04-fase1-renombrar-nota.md).
R3 añade fallo permanente, contador durable, cola posterior, aviso único y fallo tardío;
mutantes de esos contratos, serialización por fila, índices reconstruidos y cálculos de lápidas
sin hechos de borrado; el registro oculto de confirmados conserva la guarda. `pull-sin-cambios` conserva su oráculo
de cero filas convertidas, misma referencia y resultado equivalente sin atajos.

UX08: `plan-native-wave.spec.mjs` protege scroll nativo del contenido, geometría de los grupos y simulador, retorno del alta y cancelación durante la salida después de desplazar la ficha. Oráculos de frames y persistencia cruda; tacto real CDP, un worker, cero retry y red externa abortada. Dos RED independientes. [Contrato y límites](briefs/ux08-native-wave-close-jump.md).

INC-2709-03/UX-08: `plan-ola-web.spec.mjs` está en el mapa de `14-v4-screens`; CORE de shell/02 se mantiene. Cuatro RED causales y cuatro GREEN web, más nueve guardianes de Gestionar (un worker, cero retry). Compara capas de reposo, geometría fixed, tacto real, normal/reducido y cancelación/reanudación, con persistencia cruda exacta. DOM y PNG por frame son observaciones visuales, sin CPU6 ni perfilado; no acreditan ola nativa Android. [Acta y fallos conservados](briefs/inc270903-ux08-ola-web.md).

Deudas, mes de Madrid: `deudas-mes-madrid.test.mjs` (12 contratos Node, en el runner) y `deudas-mes-madrid.spec.mjs` (12 casos DOM, mapa del módulo 09) cubren tarjeta y las dos fechas del asesor, es/en/ca, fronteras opuestas en Los Ángeles y Tokio y salto de año. Conservan saldo, cuotas y persistencia. [Causa y casos](briefs/deudas-mes-madrid.md).

Deudas: `deudas-alargar-plazo.test.mjs` está en el runner Node; `deudas-alargar-plazo.spec.mjs` está en el mapa de `09-tab-debts-goals.js`. Cubre elección explícita, guardado, datos conservados y tres idiomas. [Casos y límites](briefs/deudas-alargar-plazo-20261019.md).

## Saldos que faltan y total en negativo (4.26.312, 22/12/2026)

Una cuenta conectada cuyo banco nunca ha dado su saldo no vale 0 €: su cifra es «—» y se dice qué banco falta.

- `tests/saldos-sin-leer.test.mjs` (Node) ejecuta el motor real: qué apunte de `obSinSaldo` sigue valiendo, qué se lleva quitar el banco, y que el total, la gráfica, el hogar y el widget no cuentan ese hueco.
- `e2e/total-explicado.spec.mjs` (412 px, y 320 con letra grande): en negativo, «Cuentas X − deudas Y» cuadra al céntimo con el total; el enlace del piso o el coche no vuelve con «No tengo»; si falta un saldo no se compara con el mes pasado; tapado, no sale ninguna cifra.
- `e2e/patrimonio-otros-sitios.spec.mjs`: los demás sitios que enseñan un saldo. Cartera, hogar, la imagen de compartir, «Pregúntame», «¿Te llega?» de Plan, su portada en modo sencillo, el banco al añadir un recibo y la ficha de la cuenta.
- `tests/gastado-paridad.test.mjs`: lo gastado es la misma cifra en Gastos, Inicio y Plan, también con dinero que vuelve, en otro banco y con la nómina retrasada.
- `tests/limite-sugerido.test.mjs`: el límite que propone la hoja del presupuesto (sueldos − recibos − deudas): nómina que salta de mes, paga extra, dos sueldos, nómina reenviada a otra cuenta o a otro banco, lo pendiente en el banco, «Restar del presupuesto», recibo compartido y «Mi ciclo»; los cargos de fin de mes, los anuales en plazos y el recibo movido de día un solo mes (33 casos); cuándo no propone nada, y miles de familias y ciclos al azar en las que nunca propone un sueldo de más ni de menos. En pantalla, al final de `e2e/presupuesto-fluido.spec.mjs`.
- `e2e/presupuesto-hoja-lectura.spec.mjs`: la hoja del presupuesto ABIERTA mientras llega una lectura, por el banco (`bank-sync`) o por la tabla de gastos, con supabase-js real y la red simulada. Sin tocar nada, el contador y lo guardado siguen a la propuesta nueva o, si se retira, a lo de una hoja recién abierta en otro móvil; lo elegido con +, − o «Usar» y el presupuesto ya guardado no se mueven.

Para sembrar una cuenta sin leer: `balanceStale:true` y ninguna huella de lectura (`balSaldo`, `bankIban`, `bankUid`, `balanceAt`, `saldoLeidoAt`). Con una sola de ellas es una cuenta leída con el saldo viejo, que sí cuenta.

## Tapar los importes: el ojo de Ajustes y el total de Inicio (22/12/2026)

`e2e/importes-tapados.spec.mjs` abre Inicio y Ajustes a 360 px (y a 320 con «Enorme») con datos inventados. Fija que:

- Tocar el total tapa y enseña los importes sin que se mueva ninguna fila de la tarjeta, tampoco cuando el total o la diferencia ocupan dos renglones y los puntos solo uno.
- El nombre del total para el lector dice la cifra a la vista y no la dice tapada; el aviso «Toca para verlos» sale en es/en/ca.
- El total tiene 44 px de dedo con la letra pequeña y se maneja con teclado; el dedo sobre la gráfica ni tapa ni enseña.
- Lo tapado sigue tapado al recargar, y una cuenta vacía solo tiene ojo en Ajustes si ya estaba tapada.

`ajustes-puertas` comprueba el ojo de Ajustes y que «Pregúntame» ya solo está en Inicio. Al escribir toques: Chrome se come el que llega justo después de arrastrar, así que la prueba de la gráfica lo cuenta para no pasar en falso.

`ajustes-sin-tiron` (transversal, 22/12/2026) vigila el trabajo de abrir Ajustes y el perfil, no los milisegundos: no cambia el `pointer-events` heredado de las pestañas y lo de debajo sigue sin recibir toques (`.shell-tapa`).

## Las pruebas del panel beta salen solas (12/12/2026)

Desde la 4.26.268 (29/11) todas las notas nacieron con `tandas:[]` («sin tanda nueva») y el panel beta se quedó vacío veinte versiones. Ahora `betaNotes` (`scripts/beta-revisions.mjs`, lo que ensambla el build) da a toda nota ≥ 4.26.268 con `tandas:[]` una tanda automática `pruebas-<versión>` con sus propios puntos numerados («1. Comprueba: …», es/en/ca). Sin alcance en `beta-sources.json`: se retira por versión al llegar a producción. Una tanda escrita a mano (pasos BIEN/MAL y alcance) sigue mandando. Si una nota de verdad no tiene nada que probar, o se retira su última tanda aprobada, lleva `sinPruebas:"motivo"`; si no, volvería como automática. Para un guion BIEN/MAL sin escribir alcance, la nota lleva `pruebas` (es/en/ca, sin numerar): esos pasos sustituyen a los `items`, que son lo que lee la familia en Novedades (desde la 4.26.295). Lo vigila `tests/beta-pruebas-cada-beta.test.mjs` (en `steps`): rojo si la versión de `VERSION` o cualquier nota desde la 268 sale sin pruebas.

## FIN-23/24 · un cargo paga un recibo, candidata local 20/10/2026

`tests/recibo-un-cargo-un-recibo.test.mjs` (en `steps`) reproduce el doble cómputo de la revisión de youtube-r4: YouTube acreditado por su BOOK del 5/10 (cargo del 2/10, misma ref) y Spotify del mismo banco y céntimos; la base ofrece Spotify y, enlazado, Plan da los dos por pagados. Cubre prueba guardada, solo extracto y sin extracto; el enlace doble ya guardado (no cuenta dos veces, no se borra, viaja igual a la nube y se deshace); el enlace hecho antes de que llegue el BOOK; el BOOK que cae en el mes siguiente (también para el mismo recibo); los controles que tienen que seguir enlazando (otra ref, sin ref, 8 días, BOOK anterior, otros céntimos, otra cuenta, otro banco, veto) y FIN-24 (dos filas con la misma ref en el mes, dentro o fuera del margen; la devolución no cuenta). `e2e/plan-expense-links.spec.mjs` suma dos pruebas «FIN-23…»: Plan con un solo pagado, la ficha con «YouTube Premium», sin la opción Spotify y, si había enlace guardado, con «Deshacer vínculo». No se ha probado en el móvil.

## INC-2709-08 · orden de brókers

`tests/broker-order.test.mjs` protege ternas, referencias financieras, orden antiguo y payload de sincronización. `e2e/cartera-orden-brokers.spec.mjs` arrastra por CDP en portada y pantalla hija, recarga y carga el estado en otro contexto mediante un cliente simulado con CAS. Compara grupos, filas y objetos financieros completos; incluye bróker importado y posición sin precio. Registrado en el runner y mapa de Inversiones.
## UX14 · swipes encadenados, candidata local 19/10/2026

R2 añade dos casos `UX14 bordes` en el mismo spec: encadenar durante un asiento hacia la
primera/última pestaña conserva el origen visible de la banda; se registran checkpoints,
toques nativos, rAF/>32 ms, hash servido y snapshots financieros. Cuatro RED causales R1
y cuatro GREEN ABAB; fallo inicial del clasificador de llegada conservado y corregido sin
alargar pausas. [Acta de R2](briefs/ux14-swipes-bordes-r2.md). El cierre privado separa ese
fallo de las regresiones dirigidas completas pedidas (`rendimiento-tabs`, `swipe-pestanas`,
`botnav-*`, un worker y cero retry).

Tres casos `UX14` en `e2e/rendimiento-tabs.spec.mjs` (ya registrado en CROSSCUTTING y en
la fase de rendimiento): cadenas rápidas de 90/2.000 gastos y control pausado. CPU6,
splash fuera, aterrizaje comprobado, sin trazas ni polling de locators en la ventana;
rAF inline y retrocesos del track contra el dedo. Dos RED causales en la base72c2e038f,
tres GREEN de candidata y ocho controles de `swipe-pestanas`, sin retry. Tabla ABAB,
concurrencia autorizada, duración CDP real y límites en [el acta](briefs/ux14-swipes-encadenados.md).
No declara resuelto el lag general ni validado el móvil.

## INC-290902 · porcentaje positivo inferior al redondeo

`e2e/inicio-ciclo-porcentaje.spec.mjs` cubre el cambio Mi ciclo → Mes, importes de 1/49/50/51 céntimos, agotado y exceso, navegación, recarga y cierre civil de mes en Madrid. El margen positivo pequeño muestra `<1 %` en es/ca y `<1%` en en; las cifras mantienen los céntimos. Diez casos dirigidos con estado sintético, un worker y cero reintentos. El spec está registrado para Inicio en `relevant-tests`. [Contrato y límites](briefs/night-g-cycle-percent-20261018.md).

FIN-11: Node `fin11-absorption-pending` y Deno `_shared/ob-absorbed-pending.test.ts`
registrados en el runner; DOM `e2e/fin11-absorption-pending.spec.mjs` en Gastos.
Cubren persistencia/reapertura, confirmación, saturación, aliases inciertos y la
protección pendiente antes de consumir la referencia FIN-15 en otro día, con
mutante causal de cero céntimos. El port af387 añade control200/guardia201 con alias
único y mutación exclusiva de la guardia; barrera real `nubeLista` con limpieza
pendiente/fallida y pull fallido, más mutación que restaura la espera del DELETE.
[Evidencia y límites](briefs/fin11-absorciones-pendientes-20261017.md).

H2 candidata, ronda 2: Node `h2-account-phases`/`h2-account-identity` y DOM `h2-account-phases.spec.mjs` registrados; handler/cliente/persistencia reales con banco sintético y bundle base real por Git. Compatibilidad bidireccional, 22500 céntimos, conexión nueva/reconexión/retirada de cuentas, diagnósticos y UID válido. Fixtures financieras originales restauradas; descarga incompleta 51/51 sin cambiar oráculos. DOM dirigido con un worker y cero reintentos; mutantes privados y límites en el handoff. [Contrato y límites](briefs/h2-saldos-movimientos-20261018.md).

## INC-0410 · verificación del port a beta 141

Los cuatro tests goals-three-way, goals-review-remates, goals-review2-remates y goals-review3-reserve-conflict están registrados en run-tests y se ejecutan sobre el HTML/fuentes de este checkout, junto a metas-pull-transport y reserva-dinero. Cubren tres vías, partición privada, ACK/M9/M12, reservas unilaterales/iguales y replay mensual17000c con un asiento; la subida inversa requiere replay manual20. E2E dirigidos de Metas y persistencia con datos sintéticos, puerto propio, un worker y cero reintentos; sin suite general ni CPU6. Resultados reales y gates pendientes en el [brief](briefs/inc-0410-lww-rechazo-20261017.md). Las evidencias de la fuente original permanecen separadas.

UX16 (candidata sin APK): `tests/ux16-haptics.test.mjs` está registrado en `run-tests`;
`e2e/ux16-haptics.spec.mjs`, en el mapa de UI compartida, Inicio y navegación.
Comprueban guardas y animaciones con transporte nativo sintético; `HapticPlanTest`
prueba en JVM el reparto acotado, contando la duración de cada primitiva.
La fuente del plugin completo, el APK y el motor físico requieren revisión aparte.
Ronda 4: `tests/ux16-ajustador.test.mjs` (lee/guarda el ajustador y `mcHaptic` lo usa) y `e2e/ux16-ajustador.spec.mjs` (Ajustes en beta, mover un deslizador, guardar, probar, borde que repite).
[Contrato y límites](briefs/ux16-haptics.md).

FIN-15 (beta 4.26.138): `tests/fin15-pendiente-contabilizada.test.mjs` registrado en `run-tests` ejecuta
cliente, month legacy y widget v2 con PDNG/BOOK en días distintos, en ambos órdenes.
Incluye 676 comparaciones exactas sin `#ref` contra `d1ba2eb` y diez mutaciones semánticas.
La revisión1 distingue fallos de preparación del mutante de fallos del oráculo y fija
PDNG30/BOOK33: primera fila en el lector, month sin orden explícito y widget por UUID ascendente.
`e2e/fin15-pendiente-contabilizada.spec.mjs` está registrado en Gastos; comprueba una fila
visible tras pull/reinicio y verifica el hash del HTML servido. Datos exclusivamente sintéticos.
La suite completa y la aceptación móvil conservan sus gates independientes.
UX15 (beta 4.26.138): `e2e/gastos-sincronizar-alcance.spec.mjs` registrado en el mapa de Gastos;
DOM real es/en/ca, texto/ocupado/descripción accesible, una lectura en nube y ninguna
invocación bancaria por pulsación. ROJO previo y mutaciones focales con 1 worker/0 reintentos.
Desde la tanda 5 de Gastos v5 el mismo spec comprueba que el botón ya no existe, que volver a la app
relee la nube una vez sin `bank-sync` y que Filtros enseña la hora y la explicación (es/en/ca).
[Contrato, evidencia y límites](briefs/ux15-sincronizar-gastos-20261016.md).
FIN12 revisión1: `tests/inicio-deuda-futura.test.mjs` registra 25 casos con 13 mutantes;
altas reales 08/09, migración, reancla y transporte/merge de nube simulado.
`e2e/inicio-deuda-futura.spec.mjs` comprueba seis puntos de la gráfica real al dedo,
el regreso al presente y dos regresiones de legado. Un `startDay` válido acredita el día;
si falta o es inválido se conserva el inicio mensual de `startMonth` entero. `asOf` no
acredita nacimiento. [Acta y límites](briefs/fin12-deuda-futura-inicio-20261016.md).
FIN37: `tests/fin37-debt-startday-once.test.mjs` (registrado en `run-tests`) carga las fuentes
editables y compara política y serie completa con un calendario de cargos y céntimos independiente.
Observa llamadas reales a `netWorthPointOk`: 300 deudas y 420 días requieren como máximo 300
validaciones por política; otra política debe revalidar. Incluye fechas inválidas, IDs duplicados
o ausentes, préstamos, APR racional, balloon, estado congelado y fronteras monetarias de año/DST.
`--repeat-validation-mutant` restaura en memoria la validación por día: debe conservar las cifras
y fallar solo por conteo. No usa tiempos de hardware ni acredita CPU6 o aceptación móvil.

FIN36: `tests/fin36-debt-madrid-month.test.mjs`, registrado en el runner, compara las altas reales manual y de compra a las 00:30 de Madrid del día 1 en verano, invierno y cambio de año, con dispositivo Madrid, UTC, Los Ángeles y Tokio. Fija céntimos de saldo y serie sin suministrar el saldo actual al motor de deuda; incluye cargo día 1/5 y antes/en/después, cuotas previas, migración sin nacimiento inventado, edición con y sin plazo y pago final. Dos mutantes obligatorios restauran el mes local o el día local y deben cambiar los importes. `--html ruta` permite comprobar cada bundle mutado de forma dirigida. `e2e/fin36-debt-madrid-month.spec.mjs`, registrado para los módulos 07/08/09, comprueba 18 altas por Plan, saldo visible, resumen de deuda, hero y punto anterior de la gráfica de Inicio, además de recarga, en Madrid/UTC/Los Ángeles. Son datos sintéticos; no acreditan integración, servido ni aceptación móvil.

`tests/debts.test.mjs` conserva sus nueve escenarios y fija el reloj sólo dentro del sandbox de producto. Ocho instantes con calendario Madrid literal e independiente cubren la víspera UTC, cambios de mes/año, febrero y el salto CET/CEST; añade un saldo de 79,96 € antes del cargo y 59,97 € en su día. Se ejecuta sin cambiar fixtures en `TZ=Europe/Madrid`, `TZ=UTC` y `TZ=America/Los_Angeles`. La bisección 173→174 sitúa el fallo del test antiguo en el merge de PR299: su «mañana» local ya era hoy en Madrid. Se mantiene el oráculo de cuatro cuotas futuras y el contrato de producción de FIN36; no se cambia el huso global del runner ni el código financiero.
## Runner Deno focal · PR255, remates privados, 17/10/2026

`scripts/run-deno-tests.mjs` descubre recursivamente `*.test.ts` y `*_test.ts` en
`supabase/`. `--list` imprime inventario con `executed:0`; para ejecutar se eligen
archivos explícitos o `--all` para todos los Deno. No ejecuta build, Node ni E2E.
Busca primero `deno` por PATH. Solo ante `ENOENT` prueba `AELY_DENO` (ruta
absoluta literal) o, si no está configurada, `USERPROFILE` y `HOME` más
`.deno/bin/deno[.exe]`. Un runtime roto o una configuración inválida fallan sin
cambiar silenciosamente de ejecutable. No usa shell ni descarga Deno.

```sh
node scripts/run-deno-tests.mjs --list
node scripts/run-deno-tests.mjs supabase/functions/_shared/crypto.test.ts
```

Sin Deno devuelve `EXIT 2`, `runtime-unavailable` y todos los seleccionados en
`notRun`. Un fallo de test, incluso «Module not found», devuelve `EXIT 1` y frena
sin reintentar. Mantiene `--allow-env` solo para crypto y lectura limitada a
`supabase/functions` solo para myinvestor-counter; no concede permisos generales.
Ejecuta con `--cached-only --no-lock --no-prompt`: sin descargas de dependencias,
sin lockfile nuevo y sin peticiones interactivas de permisos. Solo lifecycle añade
`--node-modules-dir=none` para resolver tipos npm desde la caché global existente.
`tests/run-deno-tests.test.mjs` comprueba el proceso y el filesystem con fixtures
sintéticas, está registrado en `steps` y no ejecuta los tests financieros Deno.

En la base `75e80a97`, los diez Deno están en `denoEnLista`. Main/PR y deploy
preparan Deno; beta lo prepara según el plan, que puede omitirlos expresamente.
Promote llama al runner sin instalar Deno explícitamente. Eso no prueba qué
ejecutó una CI concreta: [inventario y propuesta](briefs/ops-deno-omitted-tests-20261017.md).
El bloque Deno del runner general sigue intacto: todavía puede omitir runtime
ausente o un error «not found». Esta preparación no acredita haber cerrado ese
agujero en la suite general. La revisión privada verificó Deno2.9 instalado fuera
del PATH y los diez Deno de main `75e80a97`: 131 casos pasan, 15,31 s sumando
ejecuciones válidas, con un fallo inicial de resolución npm conservado y 15,65 s
incluyéndolo. Los nueve archivos verdes iniciales no se repitieron; lifecycle se
volvió a ejecutar solo tras cambiar su resolución a caché global. No es CI ni
una pasada única de la suite general. Fuente y resultados: [acta de remates](briefs/deno-pr255-runtime-real-tests-20261017.md).

SEC03 callback: `tests/bank-callback-state.test.mjs` ejecuta el handler y helpers reales con
BD stateful, barrera de dos snapshots y OAuth sintético. Registrado en steps y recorte servidor.
37 casos cubren ganador único, replay, cero filas, error/throw/respuesta perdida/cardinalidad,
emisión legacy, guardado final fallido, cuotas/orden, caducidad, cursor y302 web/APK.
`SEC03_MUTANT=sin-state|acepta-cero|acepta-error|exito-sin-guardar` selecciona cuatro mutaciones
textuales del handler con los mismos oráculos; cada proceso debe terminar EXIT1 por aserción.
No acredita Postgres, gateway ni banco real. [Acta y límites](briefs/sec03-callback-atomic-state.md).

Compras con referencias distintas: `tests/compras-identicas-ids.test.mjs` registrado en Node y
`e2e/compras-identicas-ids.spec.mjs` en Gastos. Handlers reales con fixtures sintéticas,
rojo causal, tres estados al céntimo y siete mutaciones. El oráculo antiguo de Recibos sigue
intacto y rojo en su caso de referencias distintas; navegador local no ejecutado.
[Acta de la candidata](briefs/compras-identicas-ids-distintos-20261014.md).

PR228, revisión14/10: el job remoto opcional incluye ahora recibo-invariante (775 extractos sin cambiar oráculo), DOM del apunte con comercio real y CPU6 contra base126. El general conserva todos sus gates. [Acta](briefs/tr-emparejado-automatico-20261013.md).

## Emparejado automático Trade Republic · revisión NO-GO

Los contratos registrados son tr-emparejado-automatico (22 casos, 8 mutantes y 21 casos por zona horaria), tr-emparejado-revision (14 casos, incluidos 12 historiales de 90 días) y ob-iguales-ordinal (38 casos). Los casos de decisiones del ordinal conservan la ruta manual o la resolución humana; la ruta automática tiene cobertura propia de sincronización real en e2e/tr-emparejado-automatico.spec.mjs, junto al pull con aviso tardío, marca #dup, separar/unir y Deshacer. El spec tr-emparejado-rendimiento compara el updater real de beta125, NO-GO228 y candidata, con 20.000 filas y 380/5.708 pares bajo CPU6; está registrado como prueba de rendimiento y corre con un worker. Todos los e2e nuevos permanecen pendientes de ejecución remota en este corte. [Acta y límites](briefs/tr-emparejado-automatico-20261013.md).

Promoción117: conserva los contratos históricos de catálogo117/Retiro117 en e5304f49 y añade un guardián de runtime y nota única más historial de main (227 entradas, todas con tandas vacías). revisar-beta cubre es/en/ca: entrega web y nativa con guiones publicados, Novedades reales sin109/112 incluso al desplegar todo el historial y decisiones intactas. Cinco identidades auth se asertan en vivo; sólo metas-editar-regla conserva el contrato selectivo histórico. prod117-edge-compat ejecuta fuentes cotejadas con ingestv50/pricesv13 y consumidores actuales sin red. [Acta y límites](briefs/prod-completa-117.md).

## Trade Republic empareja sin preguntar · candidata 4.26.130

La PR 230 hace que el aviso y el apunte del banco de una misma compra se junten solos. Lo que la vigila: `tests/beta-sources` (`Catálogo130`) fija la nota literal, dos tandas en el panel (la nueva y la limpieza de la 129; `Retiro130` fija que las de Inicio y bancos, aprobadas en el móvil, salen con `tandas:[]` conservando nota, descriptor e historial), el descriptor `tr-empareja-sin-preguntar` (solo web, 292 unidades: las 57 propias que cambia la PR, el bloque del guardado y el cierre de lectores), el resto del registro como el de la beta 129 con los crecimientos que exige el guardián de cierre (el `set` de App llama a `reconcileGemelosAutomaticos`; `saveEdit`, `delExpense` y el refresco, a las lápidas y a `gemeloAutomaticoDe`; lista `crece` en el test) y los métodos `pullState`/`setExpenseDup` de `cloud` donde se leen y la lista cerrada de 33 huellas web que se mueven; ocho mutantes sobre la fuente real reabren la tanda nueva. Los contratos del emparejado son `tr-emparejado-automatico`, `tr-emparejado-revision` y `tr-emparejado-nogo2`; `recibos-bajas-y-union` fija las lápidas y la unión de recibos. `auth-disposal` y `auth-disposal-fit` fijan que el cierre nuevo del `set` es persistencia, no auth. En navegador, `e2e/tr-emparejado-automatico`, `tr-emparejado-rendimiento`, `tr-iguales-ordinal`, `recibo-cargo-en-gastos` y `plan-gestionar` (no lanzados en esta integración: los corre el runner de Codex).

## Limpieza de Ajustes y perfil · candidata 4.26.129

La rama `claude/limpieza-1410` borra código muerto y cuatro opciones de Ajustes. Lo que la vigila: `tests/beta-sources` (`Catálogo129`) fija la nota literal, tres tandas en el panel (la nueva, la de Inicio de la 128 y la de bancos de la 127), el descriptor `limpieza-ajustes-perfil` (solo web: `perfilSinDatosBanco`, `slimForCloud`, `loadState`, `SettingsPanel`, `ProfilePanel`, `profileOf`, `CarteraTab`, `InvestmentsPush`, `Investments`, `Projection`, más el bloque del guardado que PERSIST91 exige a toda tanda que escribe estado, y el cierre de lectores que pide el guardián de cierre: 167 unidades), el resto del registro como el de la beta 128 con la limpieza aplicada a sus anclas (se retiran `freqLabel`, `FREQ_LABEL`, `FREQ_OPTS` y `Fijos`; tres bloques cambian de texto delimitador; `perfilSinDatosBanco` entra detrás de `slimForCloud` y al final de la edición de reglas de metas) y la lista cerrada de las veinte huellas web que se mueven: la de bancos de la 127 conserva la suya y la de Inicio de la 128 reabre. Seis mutantes sobre la fuente real reabren la tanda nueva. `backup-sin-datos-banco` (unitario) fija que la copia diaria sale sin los campos retirados del perfil; `e2e/perfil-sin-datos-banco`, que lo guardado al cargar y lo que sube a la nube se quedan en nombre y apodo y que el Perfil no enseña los demás datos; `cartera-inversiones`, que la Proyección está en Cartera → Inversiones → «Ver todas»; `revisar-beta` (`beta129`), que el panel entrega tres tandas y Novedades lista 231 versiones.

## Inicio: «más/menos que el mes pasado», hoy frente al mismo día

Decisión del dueño (14/10): la frase compara los dos extremos de la gráfica, hoy frente al mismo día de hace 1/3/6/12 meses (el 31 cae en el último día de un mes más corto, 29/2 incluido) y «Todo» frente al primer punto. `tests/inicio-mismo-dia` (en `run-tests`) lo fija con una serie sintética que sube dentro del mes: extremos exactos al céntimo, mes de 31 días, febrero normal y bisiesto, día de Madrid frente a UTC a las 23:30 y 00:30 (verano e invierno), mínimo de 45 días de serie y periodo que no cabe sin frase; cuatro mutantes (volver a los mínimos de 45 días, primer punto siempre, 30 días fijos, sin recorte a fin de mes). `tests/inicio-v42` cambia el barrido de un año: con la nómina fija, dos nóminas o paga extra el ahorrador nunca sale en rojo ni el que se come 500 €/mes en verde; con la nómina bailando, los días en que un extremo ya cobró y el otro no quedan acotados (23–33: ≤25 en 3M/6M y ≤32 en 1M; 22–26: ≤8 y ≤12). `e2e/inicio-grafica-feedback` comprueba la cifra exacta (1.500 € más / 900 € menos el 13/10; 4.440 / 2.920 en 3M) y la fila «Comparación» de la hoja.

## Parte mía integrada · candidata 4.26.131

La rama `claude/cuenta-parte-mia` (`49c8dd27`) se integra sobre la 4.26.130. Lo que la vigila: `tests/beta-sources` (`Catálogo131`) fija la nota literal, tres tandas en el panel (la nueva, el emparejado de la 130 y la limpieza de la 129), el descriptor `cuenta-parte-mia` (solo web, con el bloque del guardado porque la ficha escribe con `set`), cada descriptor que crece (`inicio-patrimonio-flujos`, `inicio-mes-pasado-mismo-dia`, `inicio-grafica-vuelve`, `inc-3009-nomina-anticipada` por las funciones de la parte mía; `bancos-sin-hueco`, `bancos-acuse-reconexion`, `tr-iguales-ordinal` y `tr-empareja-sin-preguntar` por `tagObAccountsFromBankTx`) y la lista cerrada de huellas que se mueven; `Catálogo130` y `Retiro130` pasan a leer la beta 130 publicada (`42049950`). `e2e/cartera-parte-mia.spec.mjs` está en `E2E_MAP` bajo Inicio y Cartera. El tope de tamaño sube a 1287 / 358 KiB, el mínimo medido (1.317.413 / 365.878 B).

## Parte mía de una cuenta (conjunta al 50 %)

`tests/cuenta-parte-mia` (en `run-tests`), con datos sintéticos: sin `settings.accountShare` la serie sale idéntica y poner y quitar el 100 % deja el estado como estaba; 50 % y 0 % en una conjunta sola en su banco (saldo y movimientos a su parte); cuenta manual con cierres; banco con dos cuentas a partes distintas, con el movimiento por IBAN, por uid o sin cuenta (entero, y la «i» lo dice); traspaso de la personal a la conjunta (−500 de 1.000); `monthBudgetStats`, `dashboardBudgetStats`, saldos por banco y recibos idénticos; `flattenBankTx`/`importObExpenses` guardan la cuenta y `tagObAccountsFromBankTx` la recupera sin reescribir el histórico; su decisión sobre los movimientos viejos sin cuenta (`settings.accountShareLegacy`: sí, no, solo hasta el día en que decidió, deshacer, y la «i» calla si ya no queda ninguna a medias); el traspaso entre partes distintas con patas en días distintos (solo la diferencia, el día de la salida; 1M con el día comparado en el hueco); la principal sin IBAN reconocida por `bankUid`; el movimiento renombrado (`obName`). Veintidós mutantes. `e2e/cartera-parte-mia` pone 50 % desde la ficha con el diálogo de la casa y comprueba Liquidez, la fila («50 % tuyo»), el patrimonio de Inicio y la fila de la «i»; una cuenta de `accounts` al 50 % en la Liquidez; y el flujo de la decisión (preguntar después, sí, la «i», deshacer).

## Inicio: dinero en tránsito a un bróker e intereses de la deuda

Dos inflados de la gráfica medidos con la cartera real (revisión 14/10). `tests/inicio-transito-intereses` (en `run-tests`), con datos sintéticos: (a) una salida a un bróker enlazada cuenta como inversión desde que sale del banco hasta la primera foto que la recoge en diez días. Con la pista de siempre (`investmentId`, destino o nombre del bróker) la foto tiene que subir la mitad de lo aportado; con la aportación periódica (`state.aportaciones`: mismo bróker e importe, concepto de transferencia a nombre del titular —«yo mismo» o dos palabras de `settings.profile.fullName`— y bróker SIN cuenta propia en la app) basta una cuarta parte, para que llegue aunque la bolsa caiga ese día. Mientras viaja (menos de diez días) cuenta hasta ayer y hoy manda Cartera; pasados diez días sin foto vuelve a ser salida. Plano con foto diaria, semanal y del mismo día, «traspaso» y «otros»; con caída de bolsa el mes dice −300; el alquiler al casero del mismo importe es gasto; un bróker con cuenta manual cuyo histórico empieza después de la salida no se cuenta dos veces; sin enlace sigue neutro (el vaivén de la bolsa «recogía» un seguro de 400 € o un cambio de divisa). (b) `netWorthDebtPolicy` deshace cada mes «saldo × (1 + tipo/12) − cuota» en hipotecas y préstamos sin plazo con `apr` (también escrito con coma); sin tipo, la cuota entera es capital; un tipo cuyos intereses de un mes igualan o superan la cuota (un 105 por 1,05) se ignora; la fila «Deudas» de la «i» dice las dos cosas; tipo 0 y `amort` propio no cambian. Trece mutantes. La tarjeta del mes, Gastos, categorías y saldos de deuda se compararon antes/después con la cartera real: idénticos. Los e2e de Inicio esperan la fila de deudas nueva (la cartera heredada tiene hipoteca y préstamo sin tipo).

## Deudas y Metas: edición individual · PR 239/240, en la beta 4.26.138

`tests/deudas-metas-edicion.test.mjs` ejecuta los handlers del componente real con hooks en memoria: teclear `1,05`/`1.05` conserva cada texto intermedio y sólo Guarda escribe `d.apr`; vacío y cero se mantienen distintos. Comprueba tres estados financieros, guardado sin cambios, identidad y campos desconocidos, y rechazo de una edición sobre un estado más nuevo. `--baseline --decimal-only` conserva la reproducción histórica del fallo de 33d39 en `1,`. Tras el rebase autorizado, `--compare-base` compara las cifras y la serie con beta133 `7f2abbd8` (se puede indicar `--compare-ref SHA`); los tres estados incluyen sin parte, cuenta manual al 50 % y cuenta OB al 50 % con `obAcc`/`bankUid`, sin cambiar sus reglas de reparto. Los resultados y baselines anteriores de 33d, 967, 131 y 132 se conservan como evidencia histórica. Estos resultados Node no acreditan DOM ni rendimiento.

`e2e/deudas-metas-edicion-v4.spec.mjs`, registrado para el módulo09, abre las hojas en es/en/ca y verifica escritura carácter a carácter, confirmación, persistencia, cancelación, eliminación y escritura concurrente. `listas-render` exige la puerta visible de editar en cada lista. Los guardianes de archivo de Deudas y alta/edición de reglas se adaptan a las hojas, conservando sus cifras e historial esperados; las escrituras concurrentes usan el `set` real de Goals, sin mutar localStorage por detrás. No se ejecutan hasta tener turno de navegador: runner único, censo fresco, adquisición atómica propia, un worker, cero retries y devolución expresa por fase. La suite completa corresponde a `test.yml` por workflow_dispatch sobre el SHA final de la rama propia.

## Inicio: la tarjeta del mes, más limpia · candidata4.26.126

Integración 4.26.250 (21/11/2026), encima de la 4.26.249 (`0520b558c`): entran `claude/plan-a` (`19e52a6db`) y `claude/offline-falso` (`6abf8dbaf`), con merge. `beta-sources` pasa `Catálogo249` a histórico (lee de `0520b558c`) y añade `Catálogo250`: nota sin tanda nueva (`tandas:[]`), las ocho vivas intactas, `plan-recibos-t5` reanclada a `18-plan-deudas-metas.js` (el rediseño de Deudas movió allí el «debt-descuento») y 61 alcances que crecen con el cierre de lectores del aviso de sin conexión (`mcSinRed`, `mcSiRedViva`, `redViva`, `_redVivaAt`, `_redVivaPend`). `deudas-fin-mes` muta ahora `debtUltimoMes` (17) y `ronda-e2-nucleo` carga `mcSinRed` junto a `renameFalloDeRed`. Tope de tamaño: 2122 / 584 KiB.

Integración (13/10), encima de la beta 4.26.125 (`e9d73b9d`): entra `claude/inicio-tarjeta-ciclo-limpia` (`19109354`). `beta-sources` añade `Catálogo126` (nota 126 literal de un punto; la tanda nueva `inicio-tarjeta-ciclo-limpia` con dos pasos cotejados contra `01-i18n.js`, sin el paso «toca la tarjeta» porque la tarjeta abre el presupuesto y no Gastos; un descriptor nuevo al final, solo web; lista cerrada de huellas que se mueven, todas por la web; cinco mutantes de la tarjeta y su CSS que reabren la tanda) y `Retiro126` (`inicio-patrimonio-flujos`, aprobada en el móvil sobre la 4.26.125.1 el 13/10 a las 17:00, 5 ok / 0 fallos, leído con `errores.mjs --kind=beta`, sale del panel con `tandas:[]`; el código del veredicto es el de la 125). `Catálogo125` y `Retiro125` pasan a leerse de `e9d73b9d`. Los e2e de Inicio, presupuesto, pulido y smoke cambian al contrato nuevo (sin «Vas justito» ni «Te quedan» visibles) y `inicio-v42` mide el centrado del bloque contra el anillo.

## Inicio: tu patrimonio, bien contado · candidata4.26.125

Integración (13/10), encima de la beta 4.26.124 (`f209eba4`): entra `claude/inicio-grafica-feedback`. `beta-sources` añade `Catálogo125` (nota 125 literal de tres puntos; la tanda `inicio-patrimonio-flujos` sale de la nota 123, donde quedó sin veredicto, y se vuelve a presentar con el mismo título, el mismo paso 1 y cuatro pasos nuevos, con cada rótulo cotejado contra `01-i18n.js`; ningún alcance nuevo y dos descriptores que crecen por el final, el de Inicio y, con una sola unidad, el de la gráfica113; lista cerrada de huellas que se mueven, todas por la web, con la unidad que mueve cada una; siete mutantes de las piezas nuevas que reabren la tanda) y `Retiro125` (`plan-scroll-lento`, aprobada en el móvil sobre la 4.26.124.1, sale del panel con `tandas:[]`; nota, descriptor y huella se conservan, y el código vigente es el del veredicto). `Catálogo124` y `Retiro124` pasan a leerse de su commit. Lo que sigue es el detalle de las pruebas de la rama.

Cinco quejas del dueño sobre la 123 en su móvil (hueco al final de la línea, rojo a mitad de ciclo, sólo «Todo» con histórico desde junio, texto fijo bajo la gráfica, «i» enorme). `tests/inicio-v42` cambia de contrato: la serie arranca en el primer movimiento (121 puntos desde el 15/6 con `estadoHeredado`, antes 14 desde el 30/9), ningún componente recorta (inversión antes de su primera foto, bien con escalones, deuda con fecha explícita a cero, banco que empieza después, traspaso de una pata sin pista), `netWorthRanges` ofrece 3M, y `netWorthCompare(series, rango, hoy, invertido)` compara el punto más bajo de los últimos 45 días con el de la ventana de 45 días que termina 45/91/182/365 días atrás (Todo: la más antigua completa); una revisión independiente tumbó antes «el mismo día del ciclo anterior» (rojo a quien ahorra en cuanto la nómina bailaba) y la media de 30 días no aguanta una nómina que baila 23–33. Barrido diario de un año (`simulate` en el test, perfiles del revisor): ahorrador +500 €/mes con alquiler el día 1 y nómina fija, 22–26, dos nóminas o paga extra → cero días en rojo en 1M/3M/6M; con nómina 23–33, 55 días en rojo de 365 en 1M (peor −547 €: un periodo de 41 días con dos alquileres deja de verdad menos en la víspera del cobro) y cero en 3M/6M; quien se come 500 €/mes → cero verdes salvo 62 en 1M con nómina 23–33 y tras una paga extra; 150.000 € invertidos con un gasto extra de 2.500 € → importe negativo visible desde el mismo día y rojo desde el cuarto; bolsa −3 % con 50.000 € → rojo desde el día 20. Margen = 2 % de lo invertido entre 10 € y 300 €, y solo decide el color: el importe se enseña siempre. Movimientos internos nunca son pérdida: aportación al bróker antes de la primera foto (sin suelo en cero), traspaso de una pata sin pista y cajero sin pata de efectivo quedan neutros; una deuda con fecha mantiene su cuadro antes, nunca cero. Nueve mutantes nuevos (R1, R2, C5, tope, ventana, mínimo, neutros, F). `e2e/inicio-grafica-feedback.spec.mjs` (nuevo, mapeado a 03-tab-dash) abre Inicio en viewport de móvil: píxeles de la línea justo antes del punto de hoy (falla contra el bundle de `2e24badd`, comprobado), 1M/3M/Todo con el estado heredado, cero `.hint` fijos, la «i» abre una hoja inferior (`data-sheet="net-info"`, patrón `.v4-sheet`) con tres filas por tipo como mucho sin que la página cambie de altura (cierra con botón, toque fuera y atrás; sin nada que explicar la «i» no existe), verde/rojo con la línea del mismo color, usuario nuevo y usuario sin bancos. `inicio-v42.spec.mjs` se pone al día (49 casos con el nuevo spec). Se simuló además contra el estado real de la nube con una sonda de solo lectura fuera del repo: último punto = cifra de Cartera al céntimo, serie desde el 18/6, 1M/3M/Todo, comparación «+200 € en este punto del mes pasado». No se ha probado en el móvil.

## Plan: bajar despacio sin saltos · candidata4.26.124

Integración (13/10), encima de la beta 4.26.123 (`191f73e6`). `e2e/plan-scroll-lento.spec.mjs` (en `E2E_MAP`, bajo `14-v4-screens`) arrastra el dedo a 2 px por paso desde el tope de Deudas, Recibos y Metas con CPU x6 y toques por CDP, y exige que el contenido no se adelante al dedo ni salte en un frame; en la base anterior falla en los tres segmentos. `beta-sources` añade `Catálogo124` (nota 124 literal, tanda `plan-scroll-lento` de tres pasos con sus rótulos cotejados contra `01-i18n.js`, descriptor nuevo solo web, lista cerrada con una única huella ajena que se mueve, `inc-0810-nav-indicator`, por un comentario, y cinco mutantes del gesto que reabren la tanda) y `Retiro124` (las tres tandas aprobadas sobre la 4.26.122.1 salen del panel con `tandas:[]`; notas, descriptores y huellas se conservan). `Catálogo123` pasa a leerse de su commit.

`e2e/inicio-v42-rendimiento.spec.mjs` deja de depender de la red y del momento en que llega la nube: el arranque corre a CPU normal detrás del splash (retenido parando `Date.now`), y solo con la nube aplicada, guardada y pintada se pone el freno x6 y se suelta el reloj; la ventana de «entrada» sigue siendo los 1,4 s desde `mc-splash-gone`. Umbral de 50 fps y cero reintentos, sin tocar. Caza trabajo pesado en el render de la tarjeta del patrimonio (la entrada baja a 43-46 fps); no caza el mismo peso en el render de Inicio entero ni el tirón de arranque mientras llega la nube, que queda sin guardián propio. Desde el 13/12/2026 cuenta también el hueco que siga abierto al cerrar la ventana: sin él, un hilo parado desde los 0,8 s daba 60 fps en una máquina lenta y 40 en una rápida.

## Inicio: la gráfica desde el primer día · candidata4.26.123

Integración (13/10), encima de la 4.26.122 (`35ea1d39`), tras el incidente de la 121 (publicada sin probar con deudas heredadas). `tests/inicio-v42` gana el caso `estadoHeredado` (en `e2e/fixtures.mjs`, compartido con el e2e): hipoteca y préstamo sin plazo con el ancla en el mes en curso y sin fecha explícita, dos financiaciones con plazo (una archivada), dos bienes heredados, tres bancos con meses de movimientos, sobre de efectivo con cierres desde el 17/9, fotos de inversión desde el 30/9 y «Mi ciclo». Exige 14 puntos desde el 30/9, último = patrimonio, ninguna deuda recorta y el saldo de cada deuda al céntimo en cuatro fechas contra un conteo independiente de días de cargo; nueve mutaciones nuevas (24 en total) sobre las líneas de dinero del cuadro hacia atrás. `e2e/inicio-v42.spec.mjs` (41 casos) comprueba con ese estado que la gráfica existe (14 puntos), que no sale «Todavía no hay gráfica», que hay una sola línea de nota tras los periodos y ninguna entre la cifra y la gráfica, y que el detalle sale al tocar la «i», en es/en/ca. `beta-sources` añade `Catálogo123`: registro sin cambios, la tanda `inicio-patrimonio-flujos` fuera de la nota 121 y vuelta a presentar en la 123 con el paso 2 corregido, dos huellas que se mueven en lista cerrada; `Catálogo122` pasa a leerse de su commit.

## MyInvestor: contador por versión · candidato sin desplegar (14/10/2026)

`myinvestor-counter.test.ts` ejecuta el TypeScript real de connect/sync/keepalive y el
limitador con una BD que copia los SELECT y aplica las guardas de UPDATE. Cubre ambas vías
de reconexión (2 → 0), lectura buena (2 → 0), keepalive (2 → 2), aperturas automáticas,
tercer fallo manual, carreras en refresco/reset/caducidad y recifrado legacy, y errores
de escritura. Se registra en el runner con lectura limitada a `supabase/functions`; no
necesita red ni dependencias nuevas. `myinvestor-user-initiated.test.mjs` ejecuta cloud y
runBrokerSync reales y las llamadas de la hoja con intenciones manuales y automáticas.
El banco Node existente de desenlaces conserva sus aserciones y añade al doble de BD la
columna versionada y el acuse de una fila. SQL, navegador y móvil real conservan pruebas aparte.

## Recibos borrados y uniones entre móviles · rama `claude/recibos-bajas-y-union` (13/10, integrada en la 4.26.130 por la PR 230)

`tests/recibos-bajas-y-union` (13 casos, en `steps`) reproduce los seis defectos de la última revisión de la 122 y las reservas de la revisión de su primer arreglo (`402b165c`), y falla sin cada arreglo: el estado más antiguo de otro móvil que deshacía el borrado de un recibo (40 frente a 102,40, con el servidor real `presupuesto.ts` como tercera cuenta, en banco «para todo» y de gasto diario); «Deshacer» ese borrado por las puertas reales de Plan (`billUndoReview` → `billUndoRemove` → `billUndoRestore`: el cargo recupera la marca, el saldo pintado no se mueve y el siguiente arranque no vuelve a quitar el recibo); el borrado sin cargos y el de un puntual; el «No es este recibo» sin vuelta atrás sobre uno de dos cargos iguales de un recibo fijo, con el bloque real de la ficha que lo ofrece; el apunte con id y su idéntico sin id como UN cargo (los dos órdenes, una y dos sincronizaciones, dos ids + uno sin id, un id + dos sin id, lápidas, recibo y nómina); el segundo pull que pisaba categoría y «no tarjeta», con la fila propia llegando delante y detrás; la unión de lápidas con «Deshacer» reversible, reloj atrasado, versiones mezcladas (lápida sin hora de un estado guardado antes o después) y topes; editar 10 → 12 → 10; y la edición contra una tabla falsa con clave primaria que devuelve `23505`, con dos guardados seguidos y con el borrado fallando sin red. Los bloques de pantalla se leen del bundle servido: `syncFromCloud`, borrar, «Deshacer», «es el mismo» y guardar de Gastos, las opciones de recibo de la ficha y la escritura en la nube de `saveEdit`. Treinta y cuatro mutaciones de esas líneas caen. `ob-iguales-ordinal` lee el bloque de borrar con su forma nueva (`lapidaPon`). `recibo-invariante` compara ahora contra la cifra CONVERGIDA del código de antes: su `sincroniza` funde las filas de misma clave como lo hace el pull, porque aquel código metía dos (el apunte con id y su idéntico sin id) y contaba doble hasta entonces. `e2e/recibo-cargo-en-gastos.spec.mjs` suma la vuelta atrás con dos cargos iguales de un recibo fijo (10 pruebas) y `e2e/plan-gestionar.spec.mjs` el «Deshacer» de un recibo con su cargo en Gastos, recargando después. `presupuesto-rendimiento` sube a los mínimos medidos, 1356/373 KiB. `beta-sources` y `docs-frescura` quedan en rojo en esta rama a propósito: las unidades nuevas no están declaradas en el catálogo ni hay bump de `VERSION`, que se hacen al integrar. No se ha probado en el móvil, ni con dos móviles reales, ni contra un banco real.

## Todo cargo del banco sale en Gastos · candidata4.26.122

Integración (13/10), encima de la 4.26.121 (`b1c957f6`). `beta-sources` añade `Catálogo122`: la nota 122 como oráculo literal (dos puntos y una tanda `recibo-cargo-en-gastos` de cinco pasos numerados, web y servidor, sin APK) delante del catálogo de la 121 intacto, de modo que el panel enseña cuatro tandas. Cada rótulo que cita el guion se comprueba contra `01-i18n.js` en su idioma («No es este recibo», «Paga un recibo», «Confirmar pago completo», «Todos los bancos»…), y ningún paso pide borrar un recibo. El descriptor nuevo lleva una semilla con todo lo que la entrega toca (el test comprueba que las funciones y datos que cambian en 00-core, 01-i18n y el motor son exactamente esa semilla, más las líneas de texto de los tres idiomas, las pantallas que lo pintan o lo escriben y el guardado), sus dependencias transitivas (311 unidades) y superficie `edge` (`_shared/presupuesto.ts`, `ingest/index.ts`, `ingest/widget.ts`). Lista cerrada frente a la 121: crecen veintiocho descriptores, solo con unidades sueltas de la lógica que hoy son dependencia real de lo que ya vigilaban; dieciocho de ellos ganan además `setExpenseRecibo` al final de su lista de métodos de `cloud`; y se mueven esas mismas veintiocho huellas, cada una con las unidades que la mueven, todas por la web y `tr-iguales-ordinal` también por el servidor. De ellas solo las tres que ya estaban en el panel siguen en él. Ocho mutantes del cliente reabren la tanda solo por la web y uno del servidor solo por `edge`; el splash no se mueve. `Catálogo121` se lee ahora de su commit `b1c957f6`. `--inicio-v42-only` ejecuta también `Catálogo122`. `PERSIST91` cuenta 30 tandas que escriben estado. `Recientes106` admite detrás del ordinal la etiqueta de recibo que gana su fila. `presupuesto-rendimiento` queda en los mínimos medidos de la unión de las tres entregas, 1350/371 KiB (1.382.186 / 379.492 B). `recibo-invariante` sigue comparando contra `ccf58e5f` (la 119 más el ordinal, sin Inicio v4.2): da las mismas cifras con Inicio dentro, y también tomando la 121 como referencia. No se ha probado en el móvil ni contra un banco real.

Lo que sigue es la descripción del autor de la rama, antes de integrarse (sus topes de tamaño son los de la rama sin Inicio v4.2).

`tests/recibo-invariante` (21 casos, 775 extractos sintéticos hasta la tercera revisión) es el criterio de aceptación del cargo de recibo en Gastos (12/10/2026): carga el código de antes de la entrega (un commit inmutable, como en `beta-sources`; ver más abajo cuál) y el actual, les pasa los mismos extractos por la cadena real del sync (`flattenBankTx` → `importObExpenses` → `reconcileFixedPaymentProofs` → `applyBankBalances`), una segunda pulsación con lo pendiente ya contabilizado y el cierre de mes (`reconcileTR`), y exige cifras iguales al céntimo: todos los números de `monthBudgetStats`, el saldo pintado, la base anclada, el saldo previsto y el cierre. Los extractos combinan tres roles de banco, uno o dos bancos, recibos nombrados como en el Plan o como en el banco, importes exactos, variables y distintos, estados contabilizado, pendiente y sin estado, cargos repetidos con y sin id y compras que solo se parecen a un recibo; más el histórico y el «posible repetido». Una segunda familia de 300 extractos (tercera revisión) añade deudas —una que se llama como su cargo y otra que choca con un recibo—, puntuales, recibos anuales, trimestrales, bimestrales y con importes a medida, redondeo, «Mi ciclo» con nómina, cuentas sin rol y el recorrido entero: dos días de octubre, cierre, sincronización de noviembre y otro cierre. Hasta cerrar el mes exige igualdad estricta. En la sincronización de noviembre fija la única excepción aceptada (la marca se queda): saldo idéntico, y presupuesto igual al de la 4.26.119 quitándole exactamente las compras que esa versión reimportaba y aquí siguen marcadas; tres casos con nombre (recibo anual, trimestral y puntual cobrados a fin de mes) y el de subir el importe de un recibo la fijan con cifras. El test comprueba que el generador no está ciego (filas marcadas, cuotas de deuda, la excepción y el cierre con redondeo estimado salen de verdad). `tests/recibo-domiciliado-sin-acreditar` (47 casos) cubre lo demás: etiqueta firme o con pregunta y su memoria entre altas, asignación cuando casan dos recibos, pendiente → contabilizado con el saldo igual al del banco, puntuales, aporte mensual, histórico por la fila real de la pantalla (`histFilaGasto`) y el recibo sin id, que confirmar un pago a mano no mueve el gastado, lápidas, «No es este recibo» en los tres roles sin mover el saldo y cómo se deshace, los vetos entre dos móviles (gana lo último que se dijo) y su tope, recibo borrado sin mover el saldo, que un cargo marcado no se puede dar por retirada, formato `~recibo.` con la marca de cuota en cualquier orden y con un `#n<k>` detrás, Hogar y redondeo, y la escritura en la nube con el cliente real de la app contra una tabla falsa (nueve estados previos de la fila). En la tercera revisión, 23 mutaciones de las líneas corregidas, aplicadas sobre una copia de la fuente, ponen en rojo `recibo-invariante`, `recibo-domiciliado-sin-acreditar` o `fixed-payment-state`. `tests/retirada-bancaria` evalúa el `setReceipt` real con lo que ahora consulta. `e2e/recibo-cargo-en-gastos.spec.mjs` (8 pruebas, es/en/ca) pulsa «Sincronizar bancos» con el banco «para todo» y comprueba en el DOM Inicio, Gastos («Recibo: Comunidad» y «¿Recibo: Agua?»), «No es este recibo» de un toque sin mover el saldo, la ficha, el gastado, Plan, la retirada bloqueada con su motivo, deshacer el veto confirmando el pago (con el texto que lo avisa) e «Importar histórico» importando de verdad la fila marcada. La cuarta revisión (13/10) añade a `recibo-domiciliado-sin-acreditar` (56 casos): borrar un recibo o un puntual por la puerta de la pantalla y comparar el gastado de la app con el del servidor real (`supabase/functions/_shared/presupuesto.ts`) sobre la tabla falsa; quitar la marca en la nube cuando el id local no es el de la fila, conservando `#dup` y `#n<k>`; la misma fila con otro id en el segundo móvil; un reloj atrasado; la vuelta atrás de un puntual; el recibo que cambia de banco tras el veto; el aviso del móvil que baja antes o después del cargo marcado; y dos bloques leídos del bundle servido (`public/index.html`): la unión de vetos al bajar el estado y la suma del aviso de presupuesto al apuntar. Otras 13 mutaciones (dos de ellas sobre el bundle) caen. El e2e suma la vuelta atrás del puntual (9 pruebas). Unión con los apuntes iguales con ordinal (13/10, `claude/tr-iguales-ordinal` fusionada aquí): la referencia de `recibo-invariante` pasa a ser esa rama (`ccf58e5f`), que es el código de antes de esta entrega, y los 775 extractos siguen dando las mismas cifras; un caso más (22 en total, 777 extractos) junta las dos cosas: dos cargos iguales del mismo día que casan con un recibo entran los dos marcados, el segundo como `ob:<ent>~recibo.<id>#n2`, dan la vuelta por la nube y no cuentan. El servidor (`presupuesto.ts`) excluye ahora el cargo de recibo de forma expresa (`esCargoDeRecibo`), porque con el ordinal ya lee su banco limpio; lo cubren `widget.test.ts` (Deno) y el test de borrar el recibo. La confirmación de la unión (13/10) añade a `recibo-domiciliado-sin-acreditar` (61 casos): borrar un recibo con cargos en tres meses (agosto y septiembre no se mueven en la app ni en el servidor real, octubre pasa a contar, el cierre y el ancla son los mismos, el otro móvil cuenta igual y la fila vieja sigue diciendo «Recibo: Comunidad»); «Mi ciclo» como periodo en curso; «No es este recibo» sobre uno de dos cargos iguales (suelta solo el tocado, la nube queda igual, dos móviles con otro id convergen, la fecha del segundo va un milisegundo después y `ob-hist` con marca sube su ordinal); y el aviso que gana conservando categoría, nota, «no tarjeta» e id, con el servidor dando lo mismo en los dos órdenes de lectura, más el bloque real de App que sube `sinMarca`. Nueve mutaciones más, cazadas. `presupuesto-rendimiento` queda en los mínimos medidos de la unión, 1324/363 KiB (1.354.895 / 371.208 B); la rama sola medía 1.348.175 / 368.865 B. `ob-hueco-sync`, `ob-hueco-recuperado`, `cuotas-deudas`, `hist-pagos-mensuales` y `hist-import-dup` esperan la fila marcada donde antes esperaban el descarte.

## Inicio v4.2: patrimonio por flujos · candidata4.26.121

`tests/inicio-v42` (en `run-tests`) cubre el modelo con datos sintéticos, en UTC y en Madrid: bancos por flujo, cuenta manual y bienes por escalones, deuda por cuadro de amortización, inversiones entre fotos más aportaciones, traspaso neutro solo con dos patas propias, bien heredado constante hacia atrás y marca `legacy` al revalorarlo, unión del historial local con la ventana de la nube y pull tardío sin sesión; ejecuta los callbacks reales de Guardar de Bienes y del pull, y sus mutantes monetarios tienen que morir. `e2e/inicio-v42.spec.mjs` (mapeado a 03-tab-dash) abre la pantalla: cifra, gráfica, consulta con el dedo, desplazamiento vertical que no toca la cifra, cobertura por cuenta y por bien, periodos y tarjeta del mes. `e2e/inicio-v42-rendimiento.spec.mjs` mide entrada y arrastre con CPU frenada, 20.000 movimientos y 400 cierres; `run-tests` lo lleva al grupo de rendimiento, en serie y después de los funcionales. `beta-sources` añade `Catálogo121`: la nota 121 como oráculo literal (cuatro puntos y una tanda `inicio-patrimonio-flujos` de cinco pasos numerados, solo web y sin APK) delante del catálogo de la 120 intacto, de modo que el panel enseña tres tandas; lista cerrada frente a la 120 (`9bdd1adf`) de los descriptores que crecen (veintisiete con `mergeAccountBalanceHistory`, `bienes-completo` además con `recordAssetValues`, `netWorthDay`, `madridYmdParts` y `_mcMadridYmdFmt`, y `inicio-grafica-vuelve` con el renderer nuevo) y de las treinta huellas que se mueven, todas por la web y cada una con sus unidades; el splash no se mueve. Tres mutantes negativos (splash sin declarar, declaración vacía, escritor revertido) y dos sobre la fuente real reabren la tanda. `Catálogo120` se lee ahora de su commit `9bdd1adf`. `--inicio-v42-only` ejecuta las pruebas de Inicio, `Catálogo121` y los contratos históricos 114, 117, 118, 119 y 120. `PERSIST91` cuenta 29 tandas que escriben estado. `presupuesto-rendimiento` queda en los mínimos medidos, 1336/367 KiB (1.367.867 / 375.111 B). No se ha probado en el móvil.

`tests/inicio-deps-ajustes` (en `run-tests`) vigila de qué depende el recálculo de Inicio (tirones de «Tus cuentas», 20/10/2026). Comprueba que los ajustes que leen `netWorthSeries` y `dashboardBudgetStats`, más todo lo que llaman, son los declarados en `NET_WORTH_SETTINGS` / `BUDGET_SETTINGS`. Lo hace de dos formas: leyendo el código del cierre de llamadas de todos los módulos (cualquier lectura de `settings` entero falla) y ejecutándolas con los ajustes espiados. Cada campo declarado, mutado, obliga a recalcular la serie; el contraste, el idioma o el tamaño de letra, no. También comprueba que `netWorthHistoryKey` es exacta: en un barrido de 160 históricos alrededor de hoy, sobre dos carteras, la misma clave da la misma serie byte a byte, con `coverage` y `fresh`. Y que las pestañas no dependen de `drawerOpen` y que la cifra animada de Cartera vive en `CarteraHeroAmt`. Mutantes muertos: quitar `profile` de los declarados, quitar el punto de hoy también cuando es el primer cierre y olvidar `fresh` en la clave.

## Trade Republic: apuntes iguales con ordinal · candidata4.26.120

`tests/gemelos-incremental` (en `run-tests`) compara, byte a byte, el reparto que reutiliza el índice con el cálculo completo sobre un histórico sintético de 20.000 filas: importaciones seguidas, avisos nuevos, categoría, importe, borrado, grupo apretado, lápida, vínculos y un array que todavía no está indexado. Ejecuta el bloque real de la sincronización (`11-app-main.js`) y cuenta los bancos que entran en `gemeloAsignar`: sin el estado anterior el número es el del histórico entero y el test cae. No hay e2e: el fallo es trabajo de CPU con el mismo dinero en pantalla, y `08-motor-bank.js` / `11-app-main.js` ya están en `CORE`. `GEMELOS_BENCH=1 node tests/gemelos-incremental.test.mjs` imprime el tiempo por importación y no lo usa de umbral: la prueba exige que el lado con estado anterior reparta menos de una décima parte de los bancos. El mismo fichero cubre el borrado de un manual enlazado, un vínculo entre grupos distintos, un manual sin banco marcado como distinto al que luego llega un aviso con las decisiones copiadas (el total, no solo el enlace) y un fuzz con semillas fijas; si no coincide con el cálculo completo, el mensaje lleva la semilla y la cadena de operaciones. Las pasadas que siguen un vínculo (`possibleDupOf`, `autoGemelo`, `gemeloSeparado`) o una decisión no recorren el histórico: salen de la lista anotada en el mismo recorrido que arma el índice, y el mapa de bancos solo se construye si hay decisiones.

`tests/ob-iguales-ordinal` (en `run-tests`) cubre el producto con el importador real del cliente y un servidor falso que aplica el índice único de `expenses`: k apuntes iguales sin identificador entran los k, repetir la sincronización no añade nada, un aviso empareja una sola vez, «es el mismo» y el borrado a mano no vuelven, el vínculo sin lápida (un móvil contesta y sube, otro pisa el estado, el primero baja la unión), la señal pendiente/contabilizado, el histórico con lápidas y vínculos, el móvil anterior (`753f5e0f`, leído de Git) compartiendo nube y el rendimiento con 20.000 gastos. Los bloques de App (`syncCloudExpenses`, `syncFromCloud`, `runBankSync`, Gastos y la pantalla del histórico) se extraen del bundle servido, así que una mutación sobre `public/index.html` también los alcanza. `e2e/tr-iguales-ordinal.spec.mjs` (mapeado a 04-tab-gastos y 10-app-components) abre la app: sincronizar mete los k iguales, Gastos los pinta, «Es el mismo» se contesta desde la ficha y el histórico da el cargo por apuntado. `supabase/functions/ingest/widget.test.ts` (Deno, lo corre la CI) fija que el servidor separa las filas con `#n` y que sobre filas de clientes anteriores devuelve lo mismo que antes. `beta-sources` añade `Catálogo120`: la nota 120 como oráculo literal (dos puntos y dos tandas de cuatro pasos numerados, sin APK: `tr-iguales-ordinal`, nueva, y `bancos-acuse-reconexion`, que vuelve con el mismo id y el guion corregido tras su rechazo en la 119) sobre el catálogo de la beta119 con la nota 119 a `tandas:[]`. Ningún paso de las dos tandas puede prometer ausencia de repetidos, el paso 2 corregido es literal y el orden de las tandas forma parte del oráculo. El descriptor nuevo lleva una semilla con todo lo que la entrega toca (el test comprueba que las funciones y datos que cambian en 00-core y en el motor son exactamente esa semilla), sus dependencias transitivas y superficie `edge` (`_shared/presupuesto.ts`, `ingest/index.ts`, `ingest/widget.ts`). Lista cerrada frente a la beta119: crecen veinticinco descriptores, solo con unidades del ordinal y de los vínculos que exigen las auditorías de dependencias (comprobando que el descriptor anterior no las vigilaba), y se mueven esas mismas veinticinco huellas, todas solo por la web y cada una con las unidades que la mueven. Una huella que se mueva sin declarar, o una declarada que no se mueva, es rojo. Once mutantes del cliente reabren la tanda solo por la web y dos del servidor solo por `edge`. `Catálogo119` y `Retiro119` se leen ahora de su commit `753f5e0f`; `Catálogo115`, ya histórico, pasa su descriptor de entonces a la única llamada que tomaba el vivo. `Recientes106` compara su identidad histórica con la beta119, porque `keyOfExpense` con ordinal la mueve. `PERSIST91` cuenta 28 tandas que escriben estado. `presupuesto-rendimiento` sigue en 1310/359 KiB, los mínimos con el sello de la 120 (1.340.552 / 366.827 B). No se ha probado en el móvil ni contra Trade Republic real.

## Bancos: acuse del cursor y reconexión · candidata4.26.119

`tests/bank-sync-acuse` y `tests/bank-reconnect` (con `tests/helpers/banco-sintetico.mjs`; ver «Bancos» más abajo) cubren el producto: handlers reales de `bank-sync`, `bank-callback` y `bank-connect` contra el importador real del cliente. Incluyen la escritura del punto de partida fallando (una vez: se reintenta y no se pierde nada aunque pulse antes el otro móvil; dos: el acuse se entrega igual y el móvil que lo guarda recupera el tramo) y S11 (sin `acks`, el enlace sin cursor se escribe una sola vez y a «ahora», como la función desplegada). `security` fija que `acks` solo sale de `obAckLoad` y que la clave del acuse no entra en el estado. `beta-sources` añade `Catálogo119`: la nota 119 como oráculo literal (dos puntos y una tanda `bancos-acuse-reconexion` de cuatro pasos numerados, sin APK) sobre el catálogo de la beta118 sin la tanda `recibos-cargo-unico`, aprobada el 12/10 y retirada (`Retiro119` fija que nota, descriptor, historial y huella se conservan), de modo que el panel solo puede enseñar la tanda nueva; el alcance nuevo son las unidades de `bancos-sin-hueco` más el acuse y lleva superficie `edge` (seis ficheros de `bank-sync`, `bank-callback`, `bank-connect` y `_shared/enablebanking`). Lista cerrada frente a la beta118: crecen dos descriptores (`inc-3009-nomina-anticipada` y `bancos-sin-hueco`, solo con las unidades del acuse que exigen las auditorías de dependencias, comprobando que el descriptor anterior no las vigilaba) y se mueven tres huellas, cada una con la unidad que la mueve (`tr-descripcion-clasificacion` en `edge`; las otras dos en `web`). Una huella que se mueva sin declarar, o una declarada que no se mueva, es rojo. Nueve mutantes del cliente reabren la tanda solo por la web y cuatro del servidor solo por `edge`. `Catálogo118` se lee ahora de su commit `ad2f71c7`. `PERSIST91` cuenta 27 tandas que escriben estado. `presupuesto-rendimiento` queda en los mínimos medidos, 1304/357 KiB (1.334.526 / 364.664 B). `e2e/bancos-hueco-sync.spec.mjs` fija el cuerpo de la petición con `acks`. Los `*.test.ts` de Deno los corre la CI. No se ha probado en el móvil ni contra bancos reales, y las funciones no están desplegadas.

## Recibos de cargo único · candidata4.26.118

`tests/fixed-payment-state` (41 casos, con mutantes) cubre la adjudicación de cada cargo a un único recibo: empates, homónimos de otro banco, BOOK propio, prueba viajada, aviso más cargo importado, categoría ausente con los cuatro creadores reales y `categoryOfBankTx`, el vínculo manual a un gasto del banco al mover el día y el índice mensual. `e2e/inicio-cargos.spec.mjs` lo comprueba en Plan e Inicio en es/en/ca. `beta-sources` añade `Catálogo118`: la nota 118 como oráculo literal (tres puntos y una tanda `recibos-cargo-unico` de cinco pasos numerados, solo web y sin APK) sobre el catálogo de producción117 con todas las tandas vacías, de modo que el panel solo puede enseñar la tanda nueva; el descriptor nuevo es el de `inc-3009-01-cargos` sin historial; diez descriptores crecen solo con helpers del motor de recibos y se mueven exactamente esas diez huellas frente a producción117 (doce frente a la beta117 servida, porque la promoción cambió `scripts/listo-para-produccion.mjs`, que vigilan las dos tandas del panel). Una huella que se mueva sin declarar, o una declarada que no se mueva, es rojo. Ocho mutantes sobre la fuente real reabren la tanda. `Promoción117` (test y `e2e/revisar-beta`) se lee ahora de su commit `309fc9b0`; `Catálogo117` y `Retiro117` siguen en `e5304f49`. `PERSIST91` cuenta 26 tandas que escriben estado. `presupuesto-rendimiento` queda en los mínimos medidos, 1303/356 KiB (1.333.562 / 364.346 B). No se ha probado en el móvil.

## Inicio v4.2 rebasado sobre117 · histórico del autor, superado por la sección de la 121

Lo que sigue describe la rama del autor antes de integrarse. El guardián vigente es `Catálogo121` (arriba): la lista cerrada se mide ahora frente a la 120 y son treinta huellas, no veintisiete.

`tests/beta-sources.test.mjs --inicio-v42-only` ejecuta cinco contratos relacionados: fuente propia de Inicio, Catálogo114 histórico, Catálogo117 histórico, Retiro117 histórico y el guardián de revisión actual. Los dos contratos117 leen `e5304f49` con sus asserts y mutantes intactos. El guardián actual exige catálogo117 y descriptores ajenos idénticos, y exactamente las27 huellas web declaradas con motivo: ni cambios extra, ni una declaración sin cambio real. Sus negativos mutan un splash no declarado, una declaración vacía y la reversión real de `mcSaveRaw`. `widget-ciclo-puente` cambia su web compartida, conservando native y pasos; no se da por aprobado. No se resucitan las tandas retiradas y el splash conserva su misma identidad.

Las pruebas ligeras sobre fuentes no sustituyen el HTML generado: mientras falta el turno de build, el artefacto público sigue siendo el de117. Hay que ejecutar los tests ordinarios, el DOM completo y la comparación CPU×6 en el bundle nuevo, con20.000 movimientos,400 cierres y tres entradas de al menos50 FPS; sin rebajar umbral, subir retries ni heredar resultados de otro SHA. [Acta](briefs/inicio-rebase117-20261012.md).

## Pantalla de entrada nueva · contrato histórico4.26.117

`beta-sources` fija como oráculo literal la nota 117 (es/en/ca, una tanda `splash-animado`, solo web y sin APK), su descriptor (script del `<head>`, CSS del splash, `#mc-load` con su vigilante y el efecto de `App` que monta las pestañas detrás de la cortina) y que NINGUNA huella ajena se mueve respecto a la beta 116 (`moved={}`), en particular la de `inc-2709-01-arranque-red`. Seis mutantes sobre la fuente real reabren la tanda. El Catálogo116 se lee de su commit inmutable (`f25ed525`). `e2e/splash.spec.mjs` comprueba que al levantarse la cortina las cuatro pestañas ya están montadas; `e2e/hist-visor.spec.mjs` espera con `expect.poll` a que la fila 30 acabe visible en vez de leer la opacidad a mitad de la transición. `Retiro117` fija que `bancos-sin-hueco` (aprobada el 12/10) sale del panel conservando nota, descriptor e historial, y que la huella de `widget-ciclo-puente` no cambia. `e2e/revisar-beta.spec.mjs` fija la cola con la nota 117 delante y sin esa tanda. No se ha probado en el móvil ni con la APK 54 compilada.

## Bancos sin huecos y widget arreglado · candidata4.26.116

`beta-sources` fija como oráculo literal la nota 116 (es/en/ca, dos tandas: `bancos-sin-hueco`, solo web, y `widget-ciclo-puente`, web + `apk:54`), la nota 115 con su tanda rechazada retirada del panel y sin alias, y los descriptores: el de los bancos (`cloud.bankSync`, `flattenBankTx`, `importObExpenses`, `reconcileBank`, `BankPanel`, el sync de `11-app-main.js`, el límite de guardado y sus dependencias transitivas) y el del widget, idéntico al de la rechazada. Fija también la lista exacta de once identidades antiguas que mueven su huella entre la beta 115 servida y esta fuente (seis con el Java del puente) y doce mutantes sobre la fuente real: ocho del cliente de bancos, dos del `+0.5` y de la lectura de `versionCode`, y dos del `bridgeNumber` de `MiCarteraPlugin.java`. El Catálogo115 se lee de su commit inmutable. `tests/widget-puente-ciclo` es el único que pasa el JSON real del puente por el plugin. `tests/ob-hueco-sync`, `ob-hueco-recuperado`, `bank-sync-progreso`, `bank-sync-paging`, `supabase/functions/bank-sync/demand-window.test.ts` y `e2e/bancos-hueco-sync.spec.mjs` cubren el tramo recuperado, el cursor y la fecha de «Saldo actualizado». No se ha probado contra los bancos reales ni con la APK 54 compilada.

## Widget con la app cerrada · candidata4.26.115

`beta-sources` fija como oráculo literal la nota 115 (es/en/ca, una tanda con `apk:53`, sin Edge), su descriptor de 162 unidades web y cinco ficheros Java, el reanclaje de `pullExpenses(readProof)` en los cuatro descriptores del widget ya entregado y la lista exacta de diez identidades antiguas que mueven su huella entre la beta 114 servida y el commit revisado del PR201. Hay seis mutantes sobre la fuente real (tope de 4 s, `mcSandbox`, prueba de lectura, sesión tras paginar, cobro grande en ciclo, `finishIngest`) y cada uno invalida solo la superficie que le toca. La cola DOM de `revisar-beta` compara las 232 notas con la 115, la 114 y la 113 literales. `tests/pull-historico-entero` y `tests/widget-notificacion-render` cubren la prueba de lectura y el render del aviso. La compilación Android y su firma no las ejecuta `npm test`.

## Inicio sin solapes · candidata4.26.114

`e2e/inicio-solape-gastos.spec.mjs` abre Inicio con temática y diez categorías de gasto sintéticas, y exige que ningún nodo de la página de Gastos premontada tenga caja visible en el viewport: antes de apuntar, tras apuntar tres gastos con el botón + y al volver desde Gastos. Comprueba además que el desglose sigue visible cuando Gastos es la pestaña activa, para que la guarda no lo esconda donde sí toca. Es transversal (`CROSSCUTTING`): el fallo nace en `src/shell.html` y no en un módulo de pantalla. Volver a `visibility:visible` en `.v4-gastos-cats-body.abierto` lo deja rojo.

`beta-sources` lee el catálogo113 de su commit inmutable y prueba el actual: nota, pasos y descriptor de `inicio-solape-gastos` como oráculo literal en es/en/ca, 231 notas, un único alcance nuevo, descriptores ajenos intactos y las otras identidades web sin cambio de huella entre la beta anterior y el commit del arreglo (ambos fijados en Git). Volver cualquiera de las dos reglas a `visible` invalida la tanda; una regla vecina no la reabre. La cola DOM de `revisar-beta` compara las 231 notas con la 114 y la 113 literales. Topes de tamaño sin cambios.

## Catálogo de la candidata4.26.113 · snapshot anterior

`beta-veredictos` y los controles de catálogo de `revisar-beta` usan las identidades113. La cola DOM compara las230 notas con113 literal y229 históricas fijadas en Git, conserva archivo/rechazo109 y prueba por separado la ausencia del recibo de cada una de las dos tandas nuevas. No elimina negativos ni modifica otros recorridos.

`beta-sources` mantiene los contratos históricos112 en su fuente inmutable y prueba el catálogo actual: textos es/en/ca autorizados, retiros exclusivos111/112, notas y otras pendientes intactas, identidades nuevas sin herencia, puerta de Bienes vacíos, ficha, cancelación y borrado. El inventario general de funciones y datos sigue mutando la fuente actual de113. Ambos tests nuevos viven en el fichero ya registrado en el runner. El presupuesto conserva1295 KiB minificados y3 cargas bloqueantes; gzip pasa de353 a354 KiB tras medir el sello113.99999 con configuración sintética95 B. La suite y sus límites se entregan con comandos y exitcodes del SHA final; no acreditan móvil ni publicación.

## Bienes completo · candidata por encargo de Claude

`cartera-bienes-toque` y `cartera-bienes-completo` comprueban el DOM real de Cartera con datos sintéticos. Cubren los tres idiomas, toque/arrastre, apertura sin escritura, cancelación, alta desde lista vacía, importes inválidos, cero, edición, borrado confirmado/cancelado, recarga y patrimonio exacto. Ambos están mapeados a07/14; la validación y límites finales se entregan por el canal. No acreditan aceptación móvil ni publicación.

## Restauración de la gráfica · encargo10/10

`e2e/inicio-grafica-significado.spec.mjs` abre Inicio y exige el área degradada, trazo y punto final de producción110. Comprueba históricos vacíos/semilla/cero, importes positivos/negativos, moneda, es/en/ca, recarga, vuelta desde Plan, letra grande y la protección de total desconocido de112. Los25 casos comunes pasan contra main110/8474d94d; los tres de total desconocido sólo pertenecen al candidato. `pulido-vacios` vuelve a exigir el vacío original o la gráfica según el histórico. El spec ya pertenece al mapa de03 y02 es CORE; no se crea un test huérfano.

El catálogo113 retira las unidades111/112 sustituidas y registra dos identidades nuevas: `bienes-completo` e `inicio-grafica-vuelve`. El pin, guion y rechazo109 permanecen intactos; las notas anteriores se conservan con `tandas:[]` en111/112.

## InicioAhora · snapshot anterior4.26.112

Presupuesto oficial del paquete integrado PASS:1.321.606 bytes minificados/360.945 gzip/3 cargas frente a topes1.326.080/361.472/3 intactos. El A/B conserva el fallo previo y mide1.328.880/362.544→1.321.606/360.945: ahorro7.274/1.599 bytes y527 de margen gzip.

`inicio-grafica-significado`, ya mapeado, conserva importe/histórico/moneda/desconocido/cero/modo simple y añade DOM es/en/ca con cuentas+bienes2500, comprobación financiera y recarga sin reescritura. `revisar-beta` conserva la cola111 y archivo109 separado. Validación del candidato integrado: guardián completo57 casos/1.792 mutaciones de funciones/713 de datos PASS;131 DOM de Inicio/panel/reapertura/Tour/vacíos PASS. La continuación funcional aporta728 PASS y1 captura opcional omitida, además de92 casos previos y12 del FAB;963 PASS y1 omisión en total, con12 casos del indicador abiertos por salida inesperada del documento en Chromium local. Rendimiento13 PASS serial, sin reintentos.130 de131 etapas Node pasan; el espejo local de memoria aborta por privacidad y Deno no está instalado. No se atribuye suite local completa verde. CI de la fuente exacta y cotejo de artefactos se acreditan antes de la entrega; aceptación móvil, producción y APK nuevo requieren sus gates propios.

## Bienes: acceso al editor por toque · candidata4.26.111

El caso de cola publicada compara la nota111 literal independiente y las227 notas históricas completas. Conserva las catorce entregadas, retiradas y rechazo histórico. Su control negativo elimina sólo el recibo111 y exige esa tanda pendiente, sin aprobación; el positivo restaura el recibo exacto y verifica el ledger completo. Usa raíces DOM propias y las desmonta entre controles. Los recibos son sintéticos y no acreditan publicación ni aceptación móvil. Inicio112 conserva el control con229 notas y una fila histórica109 que sigue visible y de sólo lectura.

`e2e/cartera-bienes-toque.spec.mjs`, registrado en E2E_MAP07 y14, recorre Cartera con dos bienes sintéticos: es/en/ca × letra normal/enorme. Seis RED reales sobre fila DIV y seis GREEN en el aislamiento local del coordinador (leases228/229), sin retries/skips/flaky. Controla arrastre táctil que no abre, tap/Enter, apertura sin escrituras, input fuera de botón, guardado intacto, puerta Editar bienes, pagehide y recarga __seedOnce. Compara assets/accounts/investments/expenses/debts/fixed/flows/oneoffs/goals/history. La integración sobre beta a9b15a10 pasó57/57 DOM (Bienes y cuatro suites vecinas), sin fallos/skips/flaky/retries, y16guardianes localesPASS. No equivale a aceptación móvil ni cierre de alta/borrado/rediseño.

Bienes111 conserva PERSIST91 con22 escritores. Inicio112 sólo lee el patrimonio. El guard conserva la nota111 y su histórico, anteponiendo112; sólo109 consulta f4ff. Su guion permanece en el catálogo como referencia histórica y sale del recibo vigente; el recibo conserva46 guiones previos y añade112,47 en total. auth-disposal-fit y guardianes históricos siguen intactos.

## Indicador al esconder la barra · candidata107 (8/10)

`botnav-indicador`, transversal, reúne doce combinaciones green/cyber × safe0/34 × movimiento
normal/reducido app/reducido sistema. Usa gestos reales CDP, `touchcancel`, re-render, perfil,
Ajustes y teclado de Apuntar. Compara píxeles de la rayita contra su span suprimido, esperando
la inercia sin forzar el scroll; los pseudos Cyberpunk siguen intactos. Exige `transitionDuration`
calculada `0s` de la barra oculta y visible con reducción del sistema. La corrida de39 casos
añade esconder8, contornoFAB12, arco3 y perfil4. Pasan12 nuevos y27 regresiones; base12 FAIL
por opacidad1 con barra oculta. Perfil y Ajustes se abren y cierran por entradas independientes:
la transferencia Perfil→Ajustes→‹ sale a about:blank también en8dcc y queda OPEN aparte. CI
exacta es gate del PR, sin acreditar publicación o móvil.

El nuevo alcance `inc-0810-nav-indicator` registra CSS, preferencias, geometría y controladores
de la navegación, sin cambiar las33 referencias existentes. Incluye gestureAxis, GEST_LEAD,
GEST_MAX y tabOrderOf explícitos: unidades:true canonicaliza, no añade dependencias. Los15
mutantes específicos de `beta-sources`
vigilan esos bloques; contorno tiene un código nuevo por el ahorro de CSS real. La tanda no
hereda97/98 ni aprobación anterior. Mediciones minificadas usan LF canónico ANTES de minificar,
DSN sintético95bytes y reserva de versión; el HTML real de DOM se identifica por hash aparte.
Las auditorías Auth de metadatos106 leen8dcc; los controles funcionales y mutantes Auth leen
la fuente actual. No acredita móvil, WebView nativa, rendimiento sostenido ni entrega de107.

## Historial Perfil → Ajustes (8/10, validación local sobre8dcc)

`backclose-handover.spec.mjs`, registrado en CROSSCUTTING, pasa18 casos: ocho del
flujo real es/en/ca y retorno a ruta previa, backButton de App con doble Capacitor,
Ask encadenado y wizard UI/browser/nativo, más cinco contratos de ciclo de vida
con React real/History del navegador y controles visibles aislados. Esos cinco no
son pantallas del producto ni sustituyen los ocho del flujo original. Comprueba
navegación, visibilidad, overlays, pila, cancelaciones y porciones financieras.
`backclose-history.test.mjs`, registrado en run-tests, carga el controlador/hook
reales y verifica21 contratos con History/eventqueue sintéticos:20 mutantes UI invalidan
Brókers y27 invalidan el controlador completo/entradas App, Ask y Recibos de110. La versión
aislada de20 contratos pasó; DOM18 termina0 sin retries/skips en ventana101.
Baseline histórico reproduce ocho fallos causales: seis salidas a about:blank y dos
retornos prematuros a privacy.html. Primer candidato16PASS/2fallos de preparación:
Novedades catalán («Entesos!») tapaba el avatar; se cierra mediante UI traducida real,
sin cambiar runtime ni esperar el historial después de Perfil/Ajustes. Build/map/syntax/i18n/
privacy/security/docs pasan, pero presupuesto rebasa los caps en3362B crudos/741B gzip.
Ese fallo previo permanece en el acta. Root asignó1291/352 KiB al candidato aislado;
artefacto sellado real1321274/360181 B pasa con710/267 B de margen, sin sumar caps.
La suite financiera beta-sources termina exit0:1731 funciones/684 datos mutados sobre8dcc.
Port actual110 sobre109f4ff: conserva36 unidades y añade una independiente; sólo Brókers
cambia por el cierre transitorio real, sin repin/alias. Metadata histórica109 se lee de
f4ff; invariantes y mutantes actuales conservan read actual. El alta110 usa el catálogo
pre-retiro c759 para conservar las226 notas109 y sus guiones anteriores como historia.
El guard actual compara227 notas completas contra c759 retirando exclusivamente107/108/110,
conserva109 y todas las demás tandas y rechaza ocho mutantes de retiro en memoria.
Presupuesto conjunto oficial con
DSN95/sello110.99999/gzip9 pasa1295/353/3:1.325.236/361.308 B, delta3.413/1.134 B
tras acotar performance en el fallback de token para la VM financiera, sin cambiar UUID.
La primera medida default6 se conserva corregida en el acta. Guardianes104:30 etapas exit0,
1782 funciones/701 datos mutados,21 contratos/47 mutantes UI y18 DOM exit0 sin retries,
skips ni flakies, con servidor congelado sin redirección de rutas. Deno y suite completa no
ejecutados localmente. PR192 draft y CI37849872932 corresponden al spec anterior en11754ce1;
su resultado no se acredita como verde aquí. Sin publicación110 ni Android físico.

La revisión externa comunicada por root el9/10 sobre11754ce1 informó16PASS/2FAIL DOM:
el servidor oficial `npx --yes serve` devuelve `/privacy` tras pedir `/privacy.html`, mientras
el spec exigía el nombre de fichero al volver. Su subconjunto de21 contratos/27 mutantes
no equivale a los47 mutantes locales; revisión manual no realizada y logs efímeros.
La corrección test-only registra la URL real antes de entrar en la app y comprueba origen,
ruta de privacidad sin query/hash, título y cabecera del documento. Tras cerrar Ajustes sigue
exigiendo la URL de la app y pila vacía; sólo después de UN atrás exige exactamente la URL
previa registrada. No acepta cualquier ruta ni elimina el control causal sobre8dcc.
Turno107 concedido: serve oficial sobre snapshots congelados exactos,1worker/0retries,
candidato2PASS en8.720s, base109f4ff2FAIL causales en19.122s. En ambos casos de la base,
cerrar Ajustes lleva prematuramente a `/privacy` cuando aún se exige la URL de la app,
antes del atrás adicional. HTTP200/Content-Type/hash y redirección al documento correcto
verificados antes del DOM. HTML candidato5a11a355 y baseline41a755fc conservados; cuatro
blobs de runtime exactos6b3 antes/después. No se repiten18 casos ni30 guardianes; el causal
8dcc y los límites de revisión externa permanecen aparte. CI nueva requerida para este spec.
[Diseño y revisión](briefs/inc-0810-backclose-handover.md).

## Apuntar: fila visible e importe persistido (5/10)

Edición de reglas de Metas (candidata 8/10): `reserva-dinero` conserva su registro en el runner y añade edición mensual asentada/pendiente y por ingreso, identidad, campos desconocidos, igualdad semántica tras JSONB, estado fresco y no-op. `metas-editar-regla.spec.mjs`, mapeado a motor y Metas, abre la pantalla real en es/en/ca: cancelar, guardar, céntimos, recargar, doble toque, rebase sobre regla/meta borrada o modificada, actualización posterior, mes nuevo de Madrid y replay del updater de App. Datos sintéticos; requiere lease local y no acredita móvil real. Resultados exactos y límites en [el acta](briefs/inc-0810-metas-editar-regla.md).

`pulido-numpad` y `efectivo-apuntar` navegan a Gastos después de guardar y comprueban una única
fila `button[data-expense-id]` con su importe. Inicio y Gastos pueden conservar el mismo texto
montado: un `getByText(...).first()` global podía elegir una copia oculta y hacer fallar la CI
aunque el apunte existiera. P10 inglés comprueba además que el único gasto guardado vale 12.5,
por lo que un parseo erróneo a 1250 sigue fallando. Efectivo conserva las aserciones de banco e
importe persistidos. Se corrige el alcance de esos guardianes, sin cambiar el cliente ni su
contrato financiero. Ambos specs ya pertenecen al mapa de pruebas.

## SEC-02 · `prices` (Deno, sin cuota de terceros)

`supabase/functions/prices/prices.test.ts` está en `denoEnLista` de `scripts/run-tests.mjs`. Cubre
auth 401, cuerpo 413, sleep en `finally` si Finnhub lanza, fail-open de `_shared/ratelimit.ts`, y el
gate de la **propuesta** 30/600 con `rateLimit` real + RPC `check_rate_limit` simulada (bucket /
limit / window, aislamiento por usuario, concurrencia, caducidad). Mutantes `limit=1` vs
`999999` y `window=1` fallan si el mock ignora args. Rojo/verde: fixture `prices_base_fixture.ts`
(lógica `302b906a`) vs candidato. El freno **está encendido** en live (`applyRateProposal`
true salvo `PRICES_RATE_LIMIT=0`, P2-06; desde la 4.26.233). [Brief](briefs/sec02-prices-limites.md).

Selección107/108/110, cualificación local9/10: `e2e/botnav-indicador.spec.mjs` y `e2e/backclose-handover.spec.mjs` en CROSSCUTTING; `e2e/metas-editar-regla.spec.mjs` en motor/Metas; `tests/backclose-history.test.mjs` en el runner y casos108 en `reserva-dinero`. Fixtures, tiempos y oráculos originales conservados. Descubrimiento real196casos/10specs;196casos distintos PASS por tramos18BackClose162con DSN real,161de brókers/Inversiones/Metas/Plan167con configuración sin DSN y17nav/Plan/Perfil169con headless shell. No es una suite única196ni CI remota del SHA final. Los controles Node finales y29oráculos históricos pasaron; presupuesto1295/353KiB/3 pasó con margen1.215/263 B y RED original1287/351conservado. Las paradas por carpeta y Git vacío se corrigieron solo en preparación privada;168observó Ajustes abierto antes de navegar a about:blank con Chrome completo, y169cambió solo su ejecutable para los12casos de navegación. Se conserva aparte el bloqueo CSP previo del DSN real. Node24local/entornos mixtos/datos sintéticos no acreditan producción ni móvil. [Alcance, controles y límites](briefs/promocion-107-108-110-local26.md).

Promoción98 candidata: guardianes botnav-fab-recorte/fab-pixels exactos de beta98; doce configuraciones contorno, movimiento rAF natural, final, reveal/cancel y reduced-motion. Prueba nueva incluida en CROSSCUTTING; CI exacta y DOM local pendientes.

## Exportación de memoria a un repositorio público (5/10)

Sucesora del 6/10: una frase financiera incompleta seguida de línea vacía y cifra desnuda se rechazará también. El contexto heredado dura un solo párrafo inmediato y exige un final reconocido sin valor (etiqueta, «capital», «en», «de», «por», `:` o `=`) y comienzo numérico, incluidas comillas. Una etiqueta enlazada terminal también queda pendiente sin retirar su destino del payload ni residual. Los fixtures cubren LF/CRLF, varias líneas vacías, cifras Unicode, énfasis y cita. Positivos literales conservan bytes técnicos, fecha/versión/SHA rotulados y cifras de una sección o prosa nueva; esos límites no pretenden interpretar el discurso completo. Un mutante que retira solo la herencia reproduce salida 0 y creación de destino; el guardián corregido rechaza con salida 1 sin crear el destino. Todo el contenido es inventado.

`tests/sync-memoria.test.mjs`, registrado en `run-tests`, ejecuta el exportador real con fuentes y destinos temporales sintéticos. Comprueba que las rutas absolutas del PC y los importes reconocibles no reaparezcan al repetir la exportación, conservando referencias técnicas y enlaces relativos; y que un documento inválido impida modificar o borrar cualquier archivo del destino. `AELY_MEMORY_SOURCE` permite seleccionar una fuente de pruebas sin leer ni modificar la memoria personal. Los filtros reconocen patrones; no sustituyen la revisión manual de contexto antes de publicar. Los procedimientos de buzón y vigía de las memorias históricas quedan subordinados al protocolo vigente de Cloud.

`tests/pre-push-historial.test.mjs`, registrado en `run-tests`, hace un `git push` real a un remoto desnudo temporal con `scripts/hooks/pre-push` como hook. Una rama con un commit del historial anterior a la reescritura del 30/11 o un fichero viejo de `docs/memoria` sale rechazada, el historial nuevo pasa y un clon sin listas no se bloquea. Instalación y reglas: AGENTS.md §6 quater.

Endurecimiento del 5/10: esperados literales demuestran que el exportador anterior dejaba cifras tras `saldo` entre backticks, el extremo de rangos con en-dash y cantidades en prosa financiera, con salida 0. Los valores directos entre backticks y los rangos reconocidos se tachan; un detector independiente del patrón de saneado rechaza cifras residuales en párrafos financieros, incluido el contexto `<importe>` tras quitar la moneda. Reconoce `Decimal_Number` Unicode y líneas de continuación, tablas y citas Markdown dentro del mismo párrafo (separado por líneas vacías). El léxico incluye patrimonio y, por prudencia, «capital» aislado en el detector residual: su ambigüedad puede generar rechazos de textos no financieros. Exceptúa cantidades con unidades técnicas explícitas, versiones/SHA rotulados y el prefijo constante de un teléfono ya tachado; otras cifras, incluidas fechas en ese párrafo, pueden producir un rechazo conservador. No reconoce todo dato personal ni todo modo de expresar dinero.

El mismo guardián cubre rangos de moneda, marcado mixto, barras, espacios estrechos, cifras Unicode fullwidth/Arabic-Indic/matemáticas, prosa partida con LF/CRLF, citas/tablas/listas y cifras junto a tamaños técnicos. Exportación y `--check` rechazan antes de crear destino o escribir/borrar uno existente. El escaneo contextual usa el cuerpo: `saldo-2026.md` no convierte versiones/SHA del texto en importes; cabeceras siguen comprobándose para identidades, rutas y moneda. Las fechas ajenas al párrafo financiero y las referencias técnicas se conservan literalmente. La regeneración repone el aviso visible de vigencia Cloud aunque la fuente solo contenga procedimientos locales históricos; repite exportación y `--check` para comprobar contenido y mtime estables. Comando focal: `node tests/sync-memoria.test.mjs`; no hace falta ejecutar el exportador con su origen personal por defecto.

Strike intrapalabra: `Capi~~tal~~` y `Ca~~pi~~tal` dejaban exportación y check en 0; sus guardianes capturan ambos códigos y exigen rechazo 1/1, sin cambios de contenido/mtime ni borrado de sobrantes. La vista del detector también quita `~`, sin alterar payload, residual ni URL. Variantes Unicode, énfasis y continuación se prueban con y sin destino, y positivos con bytes/versiones/SHA conservan literalmente ese marcado.

Las revisiones posteriores detectaron etiquetas compuestas claras partidas o marcadas: `Capital` seguido de `invertido`/`aportado` en otra línea, énfasis con underscores/anidado, NBSP, hardbreaks y la primera palabra enlazada. La matriz deduplicada contiene un producto finito de tres etiquetas claras × veintitrés formatos simples/anidados/con enlaces y énfasis sobre Capital × seis continuidades (espacio, LF, CRLF, NBSP y hardbreak LF/CRLF). Cubre primera, segunda y ambas palabras enlazadas, destinos con paréntesis balanceados y referencias completas/colapsadas/cortas con definiciones sintéticas. Cada caso exige rechazo en exportación y `--check`, con destino existente y ausente, sin modificar contenido/mtime ni borrar sobrantes. La misma matriz forma 414 párrafos positivos con bytes/versiones/SHA explícitos: se conservan literalmente junto con el Markdown y mantienen idempotencia. Se añaden seis títulos citados con paréntesis, strike GFM, capital aislado y variantes con marcado/enlaces/NBSP/hardbreak; sus positivos técnicos también conservan el payload. El detector ya no interpreta destinos: capital aislado activa el contexto tras normalizar espacios/delimitadores en una vista exclusiva, sin modificar el Markdown exportado ni su búsqueda de cifras. Un guardián sin importe financiero, con `310 KB` y una cifra en el destino del enlace, exige rechazo para probar que esa URL sigue en el residual. No implementa parsing Markdown universal: usos ambiguos, formatos no reconocidos, límites léxicos y separación por párrafos requieren revisión manual. `capital-social-2026.md` tampoco aporta contexto desde su nombre.

## Controles de Apuntar (6/10)

Los casos P10 en inglés, 150 TRY → 3 EUR y Efectivo
exigen una única fila visible de Gastos activo y persistencia exacta de importe,
entidad y moneda original. El mismo oráculo se ejecuta primero con el apunte real,
después con la fila real oculta (el concepto sigue en el DOM) y con almacenamiento
sintético ausente, importe/entidad/divisa incorrectos o duplicado. Cada negativo
debe rechazar en su aserción de visibilidad o persistencia; se restaura en `finally`
y se vuelve a comprobar el positivo. Los 200 ms acotan sólo el rechazo deliberado:
los positivos conservan 5 s y la entrada/CTA/espera del sheet no cambia. No acredita
móvil ni sincronización bancaria. Chromium local bloqueado antes de página por
`socket() EPERM`; ejecución y CI del SHA nuevo pendientes, no integrar por estos
controles sin evidencia de navegador.

## Caché de fechas · promoción selectiva4.26.95

`tests/fechas-cache.test.mjs`, registrado en `run-tests`, ejecuta las funciones reales del bundle y cuenta parseos: barridos de5.200 fechas, orden inverso/barajado, límite de memoria, formatos, aciertos0/NaN y objetos Date independientes. Protege únicamente el cambio aprobado al volver con historial; no prueba el lag global de INC-2709-09 ni conexiones bancarias reales.

## Carga de tests y lector de alcances (4/10)

Limpieza aprobadas4/10: revisar-beta añade tres DOM es/en/ca contra el catálogo servido actual, recibo generado y APK52: cero filas entregadas y ninguna petición de aprobarlas, sin borrar un rechazo histórico sintético. Las regresiones de las siete antiguas, Metas87→94 y ronda mixta25 cargan explícitamente el catálogo publicado2c185104; el código que ejecutan sigue siendo el actual. beta-sources, beta-veredictos y beta-tandas-vacias conservan igualmente sus escenarios históricos con esa fuente fija. No se salta ni reduce cobertura al retirar las once entregadas. Mapa y runner conservan los ficheros ya registrados. Estos escenarios históricos requieren Git y el commit2c185104 disponible: los workflows de tests/publicación usan checkout con fetch-depth0. Un clon superficial debe traer esa historia; un ensayo con git archive sin .git no sirve para ejecutar estos guardianes históricos. Para ellos usa un worktree con historia completa, conservando el archivo sin .git para los perfiles A/B que no los ejecutan.
Retirada selectiva107/108/110 e Inicio112: c759 fija sólo los inputs históricos de alta110 y edición108; read, registro, identidades y controles financieros permanecen actuales. El catálogo exige la nota112 propia es/en/ca, nota111 literal independiente y las227 notas históricas completas:229 en total, sin duplicar111, alterar otros47 guiones ni reabrir retiradas. Conserva los negativos111, incluyendo texto histórico110, y añade los de112. BackClose110/Bienes111 conservan el descriptor literal22 de Bienes y sus diferencias históricas Brókers/Nómina;112 cambia sólo los dos consumidores del archivo. El guard contrabf3f04a7 exige38 scopes previos salvo adiciones explícitas a esos dos consumidores y una unidad nueva39. PERSIST91 permanece22 y conserva mutantes bidireccionales. revisar-beta mantiene las catorce retiradas y coteja RELEASE_NOTES completo229 contra112 más111 literal más227 previas; añade DOM de archivo109, ledger exacto y no herencia es/en/ca. Git/f4ff sigue siendo requisito; SHA ausente aborta. El guardián completo259 pasó57 casos y1792/713 mutantes; panel24785/85 y reapertura2584/4 también pasaron. Son pruebas locales de la candidata aplicada, sin commit/push/CI112 ni entrega. El presupuesto244 sigue fallando; las pruebas no sustituyen ese gate ni acreditan aprobación móvil.

`botnav-esconder`, ya transversal, reproduce un scroll real emitido por la página oculta de Gastos después de volver a Inicio: comprueba que el evento llegó, que la pantalla activa sigue en el tope y que la barra no se oculta pasado su plazo de 550 ms. El caso era rojo sin la comprobación de página activa en `onPageScroll`; conserva los gestos táctiles de ocultar, revelar y cambiar pestañas.

El fixture antiguo `metas-borrar-regla` desplaza la fecha a septiembre conservando Date.now creciente y los RAF/timers del navegador: solo necesita el periodo de la nómina sintética, sin avanzar meses. Comprueba que el reloj avanza. Congelarlo por completo impide terminar la transición de pestañas; sustituir también RAF/performance con un reloj virtual desajustaba la navegación larga respecto a las transiciones CSS reales.

`revisar-beta`, ya transversal, conserva en es/en/ca los partes aprobados y rechazados de la revisión publicada de Metas87, con su huella real leída de beta93.2. La revisión94 sigue a 0/3 y no hereda permiso para aprobar código cambiado; se conservan el parte y los textos de novedades87. `metas-borrar-regla` vuelve arriba solo en la página activa, exige la barra visible y espera a que la pestaña pulsada sea el contenedor activo de scroll. Las cifras de las páginas ocultas siguen montadas: leerlas sin esperar la transición encadenaba otra navegación demasiado pronto.

`e2e/metas-mensual.spec.mjs`, registrado en Inicio, Gastos, Metas y motor, prueba el transporte mensual real de App en es/en/ca con cuentas sintéticas: alta de 100 sobre presupuesto de 1000, dos meses naturales dentro del mismo ciclo de cobro, espera de lectura fresca, fallo y reintento al volver, estado remoto inválido, retorno nativo sin `visibilitychange` y segundo cliente que adopta un asiento ya aplicado. Comprueba las cifras visibles, el guardado sin resiembra, el historial sin duplicados y que el retorno mensual no invoque sincronización bancaria. El segundo cliente es una secuencia controlada; no prueba escrituras simultáneas ni resuelve la limitación de last-write-wins.

Su fixture marca los logros como vistos para que no sustituyan el toast de error de nube bajo prueba. Al controlar el retorno mensual, también registra cada `pushState` y devuelve un sello de escritura sintético: el doble compartido no persiste `app_state` y su UPDATE con sello devolvería un conflicto artificial. El caso remoto inválido conserva la aserción del aviso y además exige que el rescate enviado pertenezca al usuario sintético y contenga solo 100 € y el asiento de octubre. No acredita concurrencia real ni arregla los avisos del producto. [Diagnóstico de CI y límite de Plan](briefs/ops-0810-metas-plan-flaky-causal.md).

`metas-pull-transport`, registrado en `run-tests`, ejecuta las funciones reales `syncFromCloud` y `reservaMensualAlDia` con nube y gastos diferidos: dos pulls solapados no se prestan ni se quitan la validez, datos remotos incompletos o falsy no acreditan el mes, y un fallo de gastos impide aportar. La aportación y su identidad las calcula el motor real; la conciliación se aísla con funciones identidad. También exige una sola aportación con lectura válida o primera cuenta sin estado remoto. Es una prueba de transporte en Node; la pantalla y los dos clientes se verifican en `metas-mensual.spec.mjs`.

`load-pure-logic` calcula las identidades de notas solo cuando la prueba las consulta; conserva la auditoría completa, caché por sandbox y fixtures vacíos/null. `pure-logic-notes` está en steps y prueba el cálculo financiero sin cargar el histórico, materialización íntegra y sustituciones. El lector salta prefijos incompletos de declaraciones usando la máscara de literales; VM sigue validando el corte exacto y expresiones/arrow conservan su recorrido. `beta-source-parse`, registrado en steps, protege parámetros, regex, comentarios, textos, async, sufijos y rangos. Los mutantes completos de `beta-sources` siguen ejecutándose; no hay recorte de cobertura. Benchmark aislado sobre17 módulos:571 funciones con textos/rangos idénticos,3074→74ms; carga financiera11033→39ms. La duración total final se registra en runner-times, sin extrapolar ese ensayo a CI ni al móvil.

Widget80 sobre79: `widget-banco.spec.mjs` ya mapeado añade es/en/ca para el pull antiguo en la frontera ACK de retirada: Inicio/widget100, sin gasto180 ni ACK inventado. Date fijo durante esa comparación vuelve a avanzar antes del splash. Quitar readStartedAt hace fallar el DOM real. `revisar-beta` prueba cinco cambios web/nativos y entrega exacta APK52; cuatro casos tardíos de `retirada-bancaria` respaldan Novedades79.13 DOM PASS en pases finales, sin repetir matriz34. Java real/109 etapas de lógica/límites en [acta](briefs/inc-2909-01-widget.md); no sustituye CI ni pago real.

INC-2909-02: `inicio-mes-natural.spec.mjs`, mapeado a Inicio, prueba es/en/ca, ajuste real, recarga, bruto mensual, neto del ciclo, reservas, bancos y límites. `month-budget-stats` ejecuta Pregúntame y reto con las mismas compras; `budget-notis-deps` ejecuta el efecto real: agotamiento, no repetición y reinicio al cobrar. Prueba móvil pendiente; CI y publicación se registran en el [brief](briefs/inc-2909-02-inicio-natural.md).

## INC-3009-02 · nómina pendiente/futura

`ob-ingresos` continúa en steps, reloj fijo y dos subprocesos UTC/Madrid. `--zone-child` permite
comprobar directamente otras zonas; no basta cambiar solo TZ exterior. Guardia BOOK/ausente,
fecha válida no futura Madrid, PDNG→BOOK, UUID, manual genérico, banco+id y saldos sintéticos
400→2200 sin duplicar1800. DOM `nomina-anticipada.spec.mjs` registrado en el mapa del motor:
Inicio/Gastos/Cartera en es/en/ca, transportes simulados y sync App real; lease obligatorio.
En el injerto sobre Panel75 conserva el contrato bruto de Inicio73 y neto de Gastos en mes natural.
Los 84 contratos/18 DOM previos pertenecen a aaa95803; la nueva integración exige resultados
propios. [Evidencia y límites](briefs/inc-3009-nomina-anticipada.md).


INC-2709-01 (beta 4.26.69.1): `e2e/inicio-offline.spec.mjs` retrasa sesión y evento de autenticación seis segundos con CPU ×6 y estado local sintético. Antes de corregir, el caso nuevo fallaba al detectar barras grises tras el splash; ahora exige el hero visible sin ese intervalo y que la nube tardía actualice la cifra. Los casos previos cubren offline conocido, evento `mc-boot-ready` ausente y nube lenta. [Action 36617933780](https://github.com/JuanjoAvila/Aely/actions/runs/36617933780) pasó la suite completa; la prueba en Android con red débil sigue pendiente y es necesaria para aceptar la tanda.

OPS-02 (beta 4.26.56.1): `tests/backup-snapshot.test.mjs` contiene 23 guardianes del
validador/comparador, registrado en run-tests. `e2e/backup-restauracion.spec.mjs` contiene once
casos DOM del visor aislado, ambas claves intactas, cero escrituras financieras atribuibles,
UUID/campos/sumas, pull/reinicio/B, corrupción, transporte y tres idiomas. El doble mutable
`e2e/ops02-backup-cloud.mjs` ejecuta App/cloud reales con red externa bloqueada; no demuestra
SQL/RLS. La caracterización anterior vive en SHA `66638a45`. Registrado para módulo 10;
00/11 exigen suite completa. [Contrato, resultados y límites](briefs/ops02-restauracion-probada.md).

Widget banco (4.26.50): `e2e/widget-banco.spec.mjs` abre Ajustes y cambia el banco con saldo idéntico, verifica el payload nativo y persistencia tras recarga, suma de cuentas sin opciones repetidas y retirada del banco elegido. Registrado para el módulo 10; el módulo 11 obliga a suite completa.

Pruebas del widget: `widget-notificacion-render` ejecuta el listener, preferencias, recuperación y pintado Java reales con dobles sólo de Android/JSON. Genera con el escritor histórico estados de formato y pérdida que producen exactamente las mismas preferencias: sin marca nueva se conserva la duda; con lectura nueva completa se recuperan ambos. Cubre Mi ciclo persistido, pago legacy con app cerrada, foto nueva/reenvío, pagos durante y después de la lectura, cobertura que evita duplicar, espera de POST previos y rechazo de cifras no finitas. `--probe=fresh` aísla la recuperación; `--probe=guards` ejecuta seis reglas de dinero: ingreso grande que abre ciclo, banco ajeno a gasto diario, fecha futura, inversión neutra, fracción de céntimo y abono sin restar gasto bruto mensual. Los mismos controles corren sin flags en el runner.

`widget-unknown-journal` y `widget-unknown-loss` ejecutan lectura/escritura reales: formato XML, clave vacía, reinicio, pérdida durable, desbordamiento, corrupción, cambio de periodo y cobertura parcial/ajena. La recuperación por ACK sin marca conserva el criterio de identidad; la sustitución del legado se prueba por separado con marca de lectura. `widget-offline` ejecuta transporte y cola reales con HTTP en memoria: red caída, retry, recreación, entrega única y terminación de tickets incluso con error. No usa operaciones bancarias.

`widget-inicio-paridad` compara 1584 casos al céntimo con los lectores reales de Inicio: Mes/Mi ciclo, presupuesto ausente/cero/positivo/reservado, banco diario/fijos, anclas, compras, ingresos, neutras, cuotas, duplicados, lápidas y fechas anteriores/futuras. Vigila ventana, alcance, cifra, margen y deltas. `ingest-handler` ejecuta el handler real contra BD sintética y los cuerpos de `ingest/widget.test.ts`: respuesta mensual intacta, contrato v2 separado, paginación de más de mil filas, conteo ausente/cambiante, IDs repetidos, lectura fallida y pago ausente. Una guarda en el doble corta las páginas sin progreso: retirar el rechazo de página parcial debe dar rojo, nunca colgar el runner. Un error del cálculo opcional conserva el aviso de presupuesto y la respuesta mensual. El pase Node no equivale al runtime ni al chequeo de tipos Deno; el Deno real está registrado en el runner.

`widget-puente-ciclo` es el único que pasa el TEXTO JSON del puente por `MiCarteraPlugin.updateWidget` (los demás llaman a `saveApp` con un `long` ya hecho, y por eso no vieron que el inicio de Mi ciclo llegaba como `Long` y Capacitor lo devolvía null). Compila el Java de producción de tres APK en paquetes separados —52 (`87494f8d`), 53 (`04ac10e2`) y el árbol de trabajo— con los getters reales de Capacitor de `node_modules` y el payload que construye la web de hoy y la 115. Recorre la secuencia del rechazo del 11/10: aviso puesto, abrir, pagar con la app cerrada (servidor legacy y v2), volver a abrir sin doble suma, y el estado heredado con registro lleno. El doble de org.json copia la regla de tipos de `JSONTokener.readLiteral` de Android; no ejecuta el org.json del dispositivo.

`e2e/widget-banco.spec.mjs`, registrado también para el envío de `11-app-main.js`, comprueba el payload frente al DOM de Inicio, Mes/Mi ciclo e idiomas. Incluye preparación del corte sin envío prematuro, marca sólo tras lectura terminada, error de lectura sin foto y APK anterior que no conoce el método nuevo. Estos e2e requieren navegador. Los dobles Java no ejecutan el serializador XML de Android, el launcher ni un pago real; la aceptación móvil necesita APK instalada y uso real.

# Testing — Aely

Caché de fechas (4.26.95, INC-2709-09): `tests/fechas-cache.test.mjs`, en `run-tests`, ejecuta `dateMs`/`parseDate` del bundle con un `Date` que cuenta parseos. Con 5.200 cadenas distintas y techo de 5.000, el segundo y tercer barrido —en orden, al revés y barajados— solo pueden repetir las 200 que no cupieron; la memoria no pasa del techo y el resultado con la caché llena es el mismo que vacía. Mueren los mutantes `clear`, FIFO, sin techo y sin caché. No mide tiempos: el A/B de primer plano se hace con Chromium y turno. [Medida y límites](briefs/inc-2709-09-lag-sostenido.md).

Guardado en el commit (4.26.94): `tests/persist-commit.test.mjs`, en `run-tests`, fija el contrato de `mcPersistCommit` —nada al montar, un solo temporizador, histórico solo si cambia la referencia de gastos, y que un estado calculado y abandonado no llega al volcado— y que `set()` ya no toca persistencia. El orden real de React y el disco los prueba `e2e/metas-alta-regla.spec.mjs`: en la carrera registra cada escritura real de `micartera_v3`, exige que ninguna lleve la regla rechazada, que la última coincida con lo que se ve y que una recarga sin resiembra enseñe lo mismo. `beta-sources` añade PERSIST91: nueve mutantes del bloque de guardado mueven las 18 revisiones cuyo código escribe estado y no mueven las 8 que no lo escriben (la octava es la caché de fechas de la 4.26.95), y comprueba contra el código, en los dos sentidos, que llevar el bloque coincide con llamar a `set` de App (la declaración del método `store.set` no cuenta; un mutante de `store.set` sí mueve el panel de revisión). `beta-veredictos` deja escrito que ninguna aprobación se hereda con código distinto: ayuda de Mi ciclo, que la conservaba por equivalencia exacta, mantiene su historial y pide veredicto nuevo; arranque con poca conexión sigue idéntica y la conserva.

## Contrato offline de categorize

`tests/categorize-handler.test.mjs`, registrado en `scripts/run-tests.mjs` y en la selección
servidor de `scripts/relevant-tests.mjs`, carga directamente
`supabase/functions/categorize/index.ts` y sus tres helpers actuales (`ingest_logic`, `cors`,
`ratelimit`). Usa esbuild ya instalado para quitar tipos y un contexto VM con Deno, SDK,
autenticación, RPC y fetch sintéticos; ningún import remoto ni acceso a tablas está permitido.
No carga el paquete histórico de PR48 ni requiere credenciales, Deno o servicios locales.

Los oráculos literales cubren las palabras clave, ambigüedades de movilidad, catálogo IA actual,
Bizum sin finalidad, permisos del handler, métodos/preflight, recorte del comercio, CORS y
fallos de transporte/JSON. El helper real prueba rechazo sin IA, fallo con paso permitido,
`checked`, bucket por usuario y logs limitados a los cinco códigos SQLSTATE/PostgREST
permitidos o `unavailable`. Siete mutaciones en memoria deben fallar las mismas aserciones
del contrato positivo, sin escribir fuentes. El test `categorize-limitador` conserva su guardia
estática anterior. `tests/relevant-tests.test.mjs` exige ambos guardianes al cambiar cualquiera
de las cuatro fuentes, para que el recorte de beta también ejecute el contrato.

Comando focal: `node tests/categorize-handler.test.mjs`. La prueba no acredita el gateway JWT,
la versión compilada del SDK remoto, RLS, DB/IA real, despliegue ni aceptación móvil.
[Alcance y evidencia inicial fechada](briefs/categorize-handler-current-local26.md).

Guardado en el commit (4.26.94): `tests/persist-commit.test.mjs`, en `run-tests`, fija el contrato de `mcPersistCommit` —nada al montar, un solo temporizador, histórico solo si cambia la referencia de gastos, y que un estado calculado y abandonado no llega al volcado— y que `set()` ya no toca persistencia. El orden real de React y el disco los prueba `e2e/metas-alta-regla.spec.mjs`: en la carrera registra cada escritura real de `micartera_v3`, exige que ninguna lleve la regla rechazada, que la última coincida con lo que se ve y que una recarga sin resiembra enseñe lo mismo. `beta-sources` añade PERSIST91: nueve mutantes del bloque de guardado mueven las 18 revisiones cuyo código escribe estado y no mueven las 7 que no lo escriben, y comprueba contra el código, en los dos sentidos, que llevar el bloque coincide con llamar a `set` de App (la declaración del método `store.set` no cuenta; un mutante de `store.set` sí mueve el panel de revisión). `beta-veredictos` deja escrito que ninguna aprobación se hereda con código distinto: ayuda de Mi ciclo, que la conservaba por equivalencia exacta, mantiene su historial y pide veredicto nuevo; arranque con poca conexión sigue idéntica y la conserva.

INC-0410 (candidata 4.26.94): `tests/reserva-dinero.test.mjs`, ya en `run-tests`, añade el alta de reglas. Matriz del lector de importes con esperados escritos a mano para decimal coma y decimal punto (miles, céntimos, y lo que no es un importe: signos, letras, exponentes, `1.2.3`, y el caso ambiguo, que se rechaza); el botón real de «Guardar regla» con un React de pruebas que reparte los `useState` en orden; altas inválidas sin escritura de estado y con su aviso; céntimos iguales en fila, reparto y registro; y los seis estados del reparto, incluido que una regla añadida con el ingreso ya repartido no se aplica a ese ingreso y sí al siguiente. Sobre la fuente anterior el mismo test falla. `e2e/metas-alta-regla.spec.mjs`, en el mapa de Metas y motor, abre Plan → Metas en es/en/ca con datos sintéticos: formatos de importe de cada idioma, avisos, línea de estado, céntimos y recarga sin resiembra. No mide rendimiento ni usa cuentas reales.

GUARD-TANDAS-IDIOMAS: `tests/novedades-idiomas.test.mjs`, ya en `run-tests`, mira además las tandas por dentro. Sus comprobaciones anteriores preguntan a `rnItems`, que cae al castellano cuando falta un idioma: correcto en pantalla, pero hace pasar por presente un idioma olvidado, y solo sobre las notas más nuevas. La ampliación recorre la estructura cruda de todas las tandas del histórico, sin lista de ids y sin pasar por ese fallback: `t` e `items` por idiomas, título no vacío en es/en/ca, puntos como lista no vacía de textos no vacíos en cada idioma y el mismo número de puntos en los tres. Once mutantes en memoria, sobre la primera tanda que haya, exigen el diagnóstico exacto: título ausente, en blanco, no texto o plano; punto en blanco o no texto; idioma ausente; lista vacía; puntos planos; un punto de más; y el caso en que `rnItems` devuelve el castellano y la guardia lo detecta igual. Una nota sin `tandas` o con `tandas: []` sigue siendo válida. No compara textos entre idiomas, no juzga la traducción y no cambia lo que `betaChecklist`/`betaTandas` leen en castellano.

GUARD-I18N-CATEGORIAS: `tests/i18n-categorias.test.mjs`, en `run-tests`, cubre lo que `i18n-keys` no puede ver: `catName` compone la clave (`t("cat_"+id)`) y el extractor de literales la salta, así que borrar `cat_agua` de un idioma dejaba la suite en verde. Evalúa `00-core.js` y `01-i18n.js` reales, saca los ids del registro `CATEGORIES` (sin lista copiada) y exige `cat_<id>` presente y no vacía en es/en/ca. Cubre también las cuatro que `catOf` resuelve fuera del registro: lee `INGRESO_CAT` y las claves de `CAT_NEUTRAS` del núcleo (`ingreso`, `inversion`, `traspaso`, `deudas`), exige que `catOf` devuelva esa misma categoría —si una neutra nueva cayera al fallback «otros», el nombre saldría traducido y equivocado— y les pide el mismo nombre en los tres idiomas. En el mismo fichero, 32 mutantes demuestran que puede fallar: clave ausente y en blanco en cada idioma para una categoría del registro y para cada una de las cuatro especiales, una categoría nueva insertada en el texto leído del registro sin traducción y una neutra nueva que `catOf` no reconoce. Los mutantes actúan en memoria o sobre el texto leído; el fuente no se toca. Es cobertura preventiva: las traducciones actuales están completas.

FEATURE-0210-01: gasolina-taxi está en run-tests y ejecuta cliente/TS real, clasificación nueva/legacy, overrides, MCC y migrate/seedFlows sin recategorizar histórico. e2e/gasolina-taxi.spec.mjs está en CROSSCUTTING: Apuntar y selector real, excepciones Repsol Luz/Uber Eats, filtros, límites independientes y recarga en es/en/ca con datos sintéticos. No acredita ingest/categorize activos ni prueba móvil. [Resultados](briefs/feature-0210-01-gasolina-taxi.md).

Integración UI (candidata 4.26.77): `cyber-fab.spec.mjs` está en CROSSCUTTING y compara píxeles del botón con la corriente visible/oculta en cuatro pestañas y tres anchos; para que la igualdad exacta de PNG mida la corriente y no el tramado del degradado, pinta el botón con un color opaco del tema y aquieta su aro, sin tocar forma, geometría ni z-index; oculta la barra por clase, sin acreditar inercia real. `help-preguntar-borde.spec.mjs` está mapeado al módulo16 y mide el hueco en es/en/ca, letra normal/enorme, zona segura y visualViewport simulado; no envía preguntas ni acredita teclado Android. `perfil-filas-vacias.spec.mjs` está mapeado al módulo14 y compara alturas por contenido, alineación y apertura de diálogo en es/en/ca y tres tamaños. El guardián beta-sources muta reglas y lectores reales; los tres guiones viven ya en la nota 4.26.77 como tandas separadas. [Acta](briefs/ui-77-integracion.md).

INC-0210-02 (4.26.86): `tests/categoria-manual-persistente.test.mjs`, en `run-tests`, usa datos ficticios. Fija que sin escritura confirmada la fila corregida no vuelve a la categoría que la nube repite y se reintenta con el id de la nube; que el `setExpenseCat` real devuelve 1, 0 o error ante un doble de tabla; que con la escritura confirmada una lectura posterior manda aunque devuelva la categoría original (segundo dispositivo) y una anterior o sin hora no pisa; que el pago equivalente posterior hereda la regla solo con el mismo comercio, banco y forma de pago; y que no se tocan el histórico, otro banco, cargos sin tarjeta, apuntes manuales, categorías especiales, fechas ilegibles ni reglas sin fecha. Sin nada que proteger exige las mismas referencias. `e2e/categoria-elegida.spec.mjs`, en `E2E_MAP` bajo Gastos, ejecuta el método real contra una tabla que responde cero filas, error y éxito, con reinicio y cambio desde otro dispositivo, en es/en/ca. No acredita la tabla real ni `ingest`.

Ingreso del banco (22/12/2026): `tests/ingreso-categoria.test.mjs`, en `run-tests` y con datos ficticios, pinta la ficha de un ingreso desde `src/modules` (no necesita compilar) y fija que enseña sus categorías, que Apuntar sigue sin enseñarlas, que cambiarla no aprende reglas ni compra participaciones y que aguanta la siguiente bajada y el otro móvil. En el navegador lo recorre `e2e/gastos-ficha-ingreso.spec.mjs`.

Recibo apuntado a mano (23/12/2026): `tests/recibos-tabla.test.mjs` lleva la tabla cerrada de casos (qué fila deja de sumar en Gastos y cuál, con duda, se queda) y `tests/recibo-apuntado-a-mano.test.mjs`, el veto y su vuelta atrás. `tests/puerta-trozo.test.mjs` saca del código todas las pantallas que van aparte y, con red y reloj simulados, prueba la precarga lenta, la colgada y el reintento; `e2e/compartir-perezoso.spec.mjs` lo repite en el navegador con Compartido, un viaje y «Revisar esta beta». Los tres primeros, en `run-tests`.

«Contar un problema» (23/12/2026): `tests/avisos.test.mjs`, en `run-tests`, prueba con una nube de mentira quién lo ve (administrador, en beta y fuera del modo pruebas), que el envío salga limpio y una sola vez, que uno que no acaba nunca no pare la cola, la cola sin red y el lector `scripts/avisos.mjs`, que solo lee un JSON local. `e2e/avisos.spec.mjs` abre la ficha y Ajustes, recarga con un aviso pendiente y comprueba que otras cuentas no ven nada.

Sin cuenta (22/12/2026): `tests/sin-cuenta-textos.test.mjs`, en `run-tests`, fija en es/en/ca que la bienvenida, la pastilla sin conexión, Gastos vacío y el pie de Filtros no prometen nube a quien no tiene cuenta, y que el aviso previo al permiso de notificaciones dice que el texto de los pagos va a la cuenta. En el navegador, `e2e/gastos-filtros-sin-cuenta.spec.mjs` abre Filtros sin sesión; con sesión lo mira `e2e/gastos-sincronizar-alcance.spec.mjs`.

Dividendo reinvertido (22/12/2026): `tests/dividendo-reinvertido.test.mjs`, en `run-tests` y con datos ficticios, corre sobre `src/modules` (no necesita compilar). Trade Republic manda por el banco dos «Movimiento» sin nombre, entra y sale el mismo importe. Un cobro y un pago de verdad traen las mismas filas, así que nada se aparta solo, tampoco los céntimos: las dos cuentan y la ficha lo pregunta («¿Es un dividendo reinvertido?»), hasta 200 € y el mismo día o el siguiente. Solo ese botón lo registra: elegir Inversión en la lista de categorías mueve esa fila y nada más, y una fila que es de un recibo o que el Plan espera nunca entra. Al decir que sí pasan las dos a Inversión. Cada respuesta se guarda en `reciboNo` con las dos filas y su hora: de cada fila manda la última, la diga el móvil que la diga y suba cuando suba; dos contrarias a la misma hora, y las dos cuentan y se vuelve a preguntar. Fija gastos, ingresos, neto y patrimonio del mes, «Mi ciclo», el reparto del Plan y la misma cifra en `presupuesto.ts` y en el widget de `ingest`. Los contraejemplos (compra y devolución, cobro que Plan espera, algo que él ya tocó…), que dos parejas iguales no se crucen, que borrar una devuelva la otra a contar, que un mes cerrado no se mueva, que un móvil sin actualizar no deje media pareja y los mutantes vigilan cada condición. El valor concreto no se conoce y no se enseña. En el navegador, `e2e/gastos-dividendo.spec.mjs`. `tests/dividendo-vaiven.test.mjs` (24/12/2026) corre el updater de verdad de la bajada contra una nube y un móvil sin actualizar de mentira, que pasa la salida a Inversión en cada vuelta: lo que en este móvil ya contaba se queda igual y no se vuelve a escribir, y recién actualizado se corrige una sola vez.

Marcar a mano una inversión (23/12/2026): `tests/inversion-a-mano.test.mjs`, en `run-tests` y con datos ficticios, corre el `setCat` de la ficha sobre `src/modules` (no necesita compilar). De un cargo no se sabe qué valor compró, así que solo suma al fondo del plan el que lleva su banco y su importe, uno al mes; el resto solo cambia de categoría. Lo sumado se apunta en la posición (`compras`, por id de fila) y viaja con ella: quitar la fila lo devuelve una vez y solo si nadie reescribió la posición entre medias, también desde otro móvil. Si la nube cambió el id de la fila, la compra se reconoce por banco, cuenta y referencia (o la que tenía pendiente), nunca por mes e importe: con la suya borrada, otra compra igual no se la lleva. Con dos candidatas o sin esos datos, no resta. Una fila sumada por una versión anterior no guardaba cuándo: se resta solo si la posición no se ha leído ni editado desde antes del cargo; en la duda, no se toca. Con la cuenta que corrige el banco (párrafo siguiente) también suma y devuelve una sola vez, se corrija antes o después de marcarlo. Lleva 22 mutantes. `e2e/inversion-a-mano.spec.mjs` lo hace en Gastos y lee las participaciones en Cartera, con una lectura de Trade Republic simulada en medio.

¿Es la misma nómina? (23/12/2026): `tests/nomina-reenviada.test.mjs`, en `run-tests` y con datos ficticios, corre sobre `src/modules` (no necesita compilar). Cobra en un banco, se la pasa a otro con «NOMINA» en el concepto y «Entran» sale doblado. Comprueba con cifras puestas a mano que Plan, Gastos, Inicio y widget no cambian hasta que contesta, que con el «sí» dan lo mismo, que la salida que llega después se pregunta siempre, que dos móviles que dijeron cosas distintas enseñan el conflicto sin mirar la hora y que con algo en el aire no se propone un límite. Y que el «sí» vale para las filas tal como las vio: si el banco (o él) cambia después el importe, el banco, la cuenta o la referencia de una, las cifras vuelven a ser las de antes de contestar y se pregunta otra vez. Lleva 35 mutantes, uno por regla. La tarjeta de «Por revisar», `e2e/gastos-misma-nomina.spec.mjs`: es/en/ca, 320 px, letra enorme, recarga y deshacer.

Cuenta corregida por el banco (23/12/2026): `tests/cuenta-corregida.test.mjs`, en `run-tests` y con datos ficticios, corre sobre `src/modules`. La clave de un gasto lleva su cuenta, así que la misma fila en otra cuenta entraba como otra y contaba dos veces. Fija que es la misma fila si coinciden id, banco, comercio e importe, y que entonces mandan la cuenta y el día de la nube (salvo que el día lo haya puesto él y no haya subido) y se conserva lo demás. Si ya estaba guardada en dos filas y las dos casan, queda en una al leer, sin escribir en la nube. Con una copia que no casa, con ids distintos con otra compra igual (mismo día, importe y nombre, en la cuenta y el banco que sea) o con otro movimiento de la misma referencia (en la cuenta de antes, en la corregida o sin cuenta) no se toca nada: una fila nunca se copia sobre otra, tampoco si dos bancos comparten id y referencia. Tampoco si el cambio la oculta por una lápida. Y si la lápida de otra igual, u otra compra igual, llega después, el cambio se deshace y la lista queda como si no se hubiera hecho; ocho lecturas del azar lo fijan, con la lectura entera y con la que hace la app, que no pasa a la fusión las filas con lápida. También se deshace si la otra igual la trae el banco, o si no da referencia y no se sabe cuál es, y se hace antes de importar: se decide como si no se hubiera cambiado. El importador sigue pudiendo meter otra compra igual.

Reloj de fixtures: `cuotas-deudas`, `invest-category`, `saldo-por-banco` y `rol-cuenta-sin-salto` fijan Date al15/9/2026 mediodía con `node:test`, tanto para la app como para sus filas. CI36783613129 falló al cruzar octubre en Madrid mientras UTC seguía en septiembre; el mismo fallo se reprodujo con el motor de main5ce3c846. Las aserciones financieras se mantienen: cuatro suites pasan en UTC, Europe/Madrid, America/New_York y Asia/Tokyo. Los casos de frontera horaria pertenecen a `month-window`; no se cambia la zona global de CI ni el calendario de producción.

CI36784280322 superó Node y Deno,24 DOM propios de recibos y7 de rendimiento, pero30 casos antiguos fallaron al quedar sus fechas fuera del mes visible. Doce suites de listas optan por `FIXTURE_NOW` y `installFixtureClock`: Node siembra26/9/2026 mediodía UTC y la página aplica solo un offset a Date que avanza con el tiempo real. Conserva temporizadores, RAF, performance y timestamps nativos; no hay zona global ni cambio del reloj de las suites ajenas. Los casos con reloj Playwright llevan anotación own-clock y omiten el helper; septiembre→octubre en persistencia declara Europe/Madrid solo en su contexto. Se mantienen todas las aserciones de dinero. Dos rojos originales UTC reproducidos (cajones sin filas y anillo vacío) antes de comprobar103 casos afectados. Resultado final en el brief.

La integración3e131175 falló CI36790554645 en bank-merchant-category (537 DOM verdes,1 fallo,1 skip previo y7/7 rendimiento). Esta prueba de beta usa ahora el mismo FIXTURE_NOW en su mapper y el helper Date en la página; se conservan sus nueve líneas de aserción y los cinco movimientos. La verificación DOM se ejecutará en el navegador remoto de la CI nueva; no se modifica la categorización bancaria.

INC-3009-01: `fixed-payment-state` está registrado en el runner y prueba pago BOOK, calendario, estados pendientes/ausentes, fechas futuras, varios candidatos, bancos, bruto compartido, importes por ocurrencia, confirmación persistida y ausencia de mutaciones. `inicio-cargos.spec.mjs`, mapeado a Inicio, Plan y Gastos, reproduce con datos ficticios el gas confirmado que seguía visible, distingue vencido sin acreditación, PDNG y recarga en es/en/ca. La corrección añade agua variable32,40/35,10 frente a32 y divisa18,15 frente a18: el diálogo muestra cargo real y previsto, la confirmación humana de pago completo no modifica el modelo ni vuelve a descontar. 24 DOM finales pasan, incluido renombrado real, segundo dispositivo sin feed y compartido42 bruto/21 propio con cargo44. Las fixtures de pago de Plan declaran confirmación explícita; un día pasado no acredita un pago. Las proyecciones de saldo conservan su contrato anterior. [Límites](briefs/inc-3009-01-cargos.md).

INC-2709-02 (beta 4.26.70.1): `e2e/deudas-archivo.spec.mjs` está registrado para `09-tab-debts-goals.js` en `E2E_MAP`. Con deudas y cuotas sintéticas abre Plan → Deudas, exige que un saldo proyectado cero pida confirmación, comprueba cancelación, liquidación, archivo, recarga, cuota antigua visible en Gastos y vuelta a mostrar. También cubre la amortización total sin crear gasto, borrado bloqueado con cuota vinculada, saldo positivo corregido desde otro dispositivo e inglés/catalán; 6/6 locales y [suite beta 36624037785](https://github.com/JuanjoAvila/Aely/actions/runs/36624037785) SUCCESS con 488 E2E funcionales y 7 de rendimiento. `i18n-keys` comprueba las nuevas claves en es/en/ca. El archivo conserva `debtId`; no se interpreta una proyección como pago real ni se prueba con movimientos familiares.

INC-2809-02 (4.26.68): `e2e/gastos-ayuda-ciclo.spec.mjs`, registrado con `04-tab-gastos.js` en
`E2E_MAP`, abre Gastos en es/en/ca y comprueba que la ayuda de Mi ciclo se pliega, conserva visible
el cobro, persiste tras salir y recargar y vuelve a abrirse. También cubre el aviso sin nómina y
el filtro Mi ciclo sin presupuesto por cobro. Usa solo datos ficticios; falta la prueba móvil.

Presupuesto por cobro real (candidata 4.26.64): `tests/month-budget-stats.test.mjs` fija el reloj antes y después del día 26; exige que 600 € anteriores pasen de 400 € restantes a presupuesto íntegro tras el cobro, que el día 1 siguiente no reinicie el ciclo, que la propia nómina no infle el modo Balance y que los informes explícitos sigan por mes natural. Protege además los NO-GO de Claude a `a9bc9f30` y `79333169`: traspaso, inversión o Bizum posterior no mueven el ancla; un flujo modelado no convierte cualquier transferencia en nómina; un traspaso llamado «Nómina» sigue neutro; una nómina presente solo en el concepto bancario se reconoce; un apunte futuro conserva la misma cifra mensual en Inicio y widget. Las dos mutaciones de Claude sobre emparejado de flujo y exclusión neutra desplazan el ancla al 27 y rompen las aserciones de día 26. `e2e/presupuesto-fluido.spec.mjs` abre Inicio, Gastos, Mi ciclo y Ajustes con datos ficticios, comprueba el cobro que ancla la vista pese a movimientos posteriores, el ajuste reversible y el filtro inicial de ambos modos. El widget sigue mensual con el ajuste activo; la prueba real debe verificar que el ingreso elegido para el ciclo es la nómina correcta.

En 4.26.65, la regresión de `tests/month-budget-stats.test.mjs` fija cena 100 €, Bizum 80 € en otro banco, nómina ancla, traspaso, posible duplicado, apunte futuro y gasto en banco no diario: Mi ciclo debe consumir 20 € y dejar 980 € de un límite de 1.000 €; alquiler, trabajo extra y devolución de fijos sí aumentan el balance, y un Bizum mayor que la compra puede ampliar el margen por decisión del dueño. El mes natural mantiene el modo Gastos. `e2e/presupuesto-fluido.spec.mjs` comprueba en pantalla la cabecera, el desglose, el margen y la barra, tanto con 100/80 como con alquiler cobrado. La comprobación móvil debe confirmar una devolución real y que el cobro reconocido es la nómina correcta.

INC-2709-05: el dueño rechazó primero el texto con signo negativo y frase larga, y después el texto «Balance en contra». La 4.26.64 restauró en Inicio la frase «Has gastado» anterior a 17eedf37, con el gasto bruto real y mantiene «del mes» en el anillo. e2e/presupuesto-fluido.spec.mjs prueba la frase restaurada en es/en/ca, el déficit sin «Balance en contra» y los importes de Gastos. La beta 4.26.64.1 fue verificada y el dueño aprobó su aspecto. El abono adelantado de Plan conserva su guardián separado en tests/plan-charges.test.mjs.

TR clasificación (candidato 4.26.53): `tests/bank-merchant-category.test.mjs` ejecuta mapper TS real, diario e histórico con datos ficticios; cubre MCC conocidos/desconocidos, concepto separado de código bancario (Card transaction no es Action), transferencias/recibos excluidos, decisiones personales Otros, ingresos/aportes/cajero, identidad, lápidas y no recategorización. Registrado en run-tests. `e2e/bank-merchant-category.spec.mjs` usa respuesta del mapper real, dispara sincronización explícita, abre Gastos y comprueba categorías/notas, histórico renombrado y repetición. Registrado en CROSSCUTTING. No demuestra que TR real entregue MCC/concepto; falta comprobarlo tras despliegue autorizado.

REC-GUARDADO-01 (4.26.48): `e2e/plan-gestionar.spec.mjs`, ya registrado para el módulo 14 en
`scripts/relevant-tests.mjs`, recorre el alta real de recibo, cargo puntual e ingreso en
es/en/ca. Exige una confirmación visible con tipo y nombre tras cerrar la hoja y una sola fila
guardada. La primera compilación beta 4.26.48.1 pasó en
[Actions](https://github.com/JuanjoAvila/Aely/actions/runs/36183635059); el dueño la aprobó y
la promoción [36185465579](https://github.com/JuanjoAvila/Aely/actions/runs/36185465579)
publicó 4.26.48. El cambio es web/OTA y usa la APK 48.

La beta 4.26.32 comparte `useEdgePageClose` entre Inversiones y Plan → Gestionar. Los casos de
`cartera-inversiones` y `plan-gestionar` simulan progreso/cancelación/invocación nativos, un segundo
intento después del rebote y el arrastre desde el centro; también protegen el scroll vertical y
movimiento reducido. `plan-gestionar` comprueba iconos por tipo sin logos bancarios, que `Listo`
persiste antes de cerrar y que un doble toque solo crea un recibo. El callback Java se compila con
API 34 y la prueba real del borde requiere APK 48 en Android compatible.

La beta 4.26.26 aísla el punto 8. `e2e/presupuesto-fluido.spec.mjs` abre el editor desde la tarjeta
real de Inicio, exige una entrada de al menos 400 ms, limita la cifra a 42 px, comprueba que Guardar
conserva la hoja durante la salida y que el presupuesto persiste. Un segundo caso activa movimiento
reducido y exige cierre inmediato. El spec está mapeado a Inicio y Gastos en
`scripts/relevant-tests.mjs`.

Sin candados (feedback 18/9, punto 14): `tests/no-lock-icons.test.mjs` falla si vuelve un 🔒/🔓/🔐
a `src/modules` o `shell.html`. También falla si reaparece el recorte «hasta el primer espacio» del
texto de huella, que sin emoji se comería el verbo. `e2e/sin-candados.spec.mjs` abre Ajustes → Tu
cuenta y Privacidad y comprueba lo pintado. `cartera-ficha-cuenta` y `listas-render` comprueban que
la cuenta conectada y el banner de reconectar siguen protegidos, pero sin el icono.

Ajustes 4.26.11: el nuevo caso de `e2e/swipe-pestanas.spec.mjs` arrastra despacio desde Inicio
y mide por CDP que el primer fotograma del cajón avance menos de 12 px; también comprueba que
termine abriéndose. `revisar-beta.spec.mjs` exige solo el veredicto de Ajustes después de la
aprobación y publicación de temas, sin resucitar los 28 pasos antiguos. No requiere APK nueva.

Apariencia 4.26.10: `e2e/apariencia-temas.spec.mjs` pinta Cyberpunk de verdad y comprueba que el
dinero conserva verde/rojo y que el tema persiste tras recargar. También cubre que «Reducir
animaciones» apaga todo lo que se mueve y las temáticas Otoño y Primavera (tinte, ambientación y
persistencia). Va en CROSSCUTTING porque lo pueden romper `shell.html` o Ajustes, no una sola
pantalla. `revisar-beta.spec.mjs` comprueba que el veredicto ya recibido de la 4.26.9.1 no
reactiva las nueve checklists antiguas: Novedades conserva el histórico, pero el panel ya no pide
los cinco pasos de temas aprobados. El gesto de Ajustes conserva su tanda propia; el retoque de
importes/anillo tendrá otra tanda y pruebas propias.

Plan v4.1 (4.26.8): `tests/plan-charges.test.mjs` protege la fuente única de cargos con euros
pagados/pendientes, varias cuentas, deudas sin día y saldos ausentes o negativos. Está registrado
en `scripts/run-tests.mjs`. `e2e/plan-cover.spec.mjs` abre la pantalla real y cubre el anillo, la
cuenta con menor margen, estados honestos, modo simple, entrada fría desde Ajustes y los diálogos
de recibos. Teclea cadenas completas con `pressSequentially` para impedir que un rerender vuelva a
robar el foco al título. El spec está en `scripts/relevant-tests.mjs`; `plan-gestionar` conserva el
flujo histórico de alta/edición y ambos se ejecutan al tocar Plan.

Plan › Recibos v6, tanda 1: `e2e/plan-recibos-v6.spec.mjs` siembra recibos con el reloj fijo y
mira el DOM: la tarjeta suma lo pendiente, «Pendiente» y «Para revisar» enseñan tres con el resto
plegado tras «Ver los N» (vencido pasado el margen de dos días y lo pagado solo por calendario), y
en la ficha «¿Cuál es el cargo?» enlaza un cargo de verdad con `linkFixedPayment` (la prueba queda
guardada y el recibo pasa a «Ya pagados»); «No es este recibo» → «Aún no se ha cobrado» lo devuelve.
Está en `E2E_MAP` para `14-v4-screens`, `08-motor-bank` y `01-i18n`. Las filas plegadas siguen en
el DOM (con `inert`): `toHaveCount` las cuenta y `toBeVisible` no, así que los specs que quieren
ver una fila de «Ya pagados» la despliegan antes.

Tanda 2: `e2e/plan-recibos-t2.spec.mjs` siembra pruebas de pago «expense» (la forma del enlace a
mano) y mira que cada aviso sale en su caso y en su orden (no ha llegado y «hace N meses que no se
cobra» antes que «Esperabas» y «Ha subido»; «Esperabas» solo con un cargo que casó el
extracto, no con uno enlazado a mano, y por eso siembra `bankTx`), la pareja de botones de cada caso especial, que
«Actualizar precio» no devuelve a pendiente un pago ya hecho, «Ya no lo tengo» con su segundo
toque, posponer con «Deshacer» (y que al día siguiente vuelve) y Pausar: con el recibo pagado no
sale del mes; «Solo este mes» lo descuenta de «Queda por pagar» y tocar la fila tachada lo devuelve.
Está en `E2E_MAP` para `14-v4-screens`, `08-motor-bank`, `07-tab-patri-fijos`, `11-app-main`,
`00-core` y `01-i18n` (la pausa se lee en el motor, en los totales y en la mezcla con la nube).

Tanda 3: `e2e/plan-recibos-t3.spec.mjs` abre «¿Te llega?» desde la píldora con el reloj en el 10/10:
el mínimo con una nómina a mitad de mes («lo más justo, el 15»), la nómina que llega tarde («Pasa
200 € a Sabadell antes del 25», y no sale porque cae tras el último recibo), que el mismo día
primero sale y luego entra (con el orden viejo el caso daba «Te llega»: comprobado), un banco sin
cuenta con «—» fuera de la píldora, la frescura sembrada en `obBalAt`, «¿Y si gasto…?» en vivo (también
a plazos: solo resta la entrada, la cuota y si cabe, crear la deuda con el nombre —cancelar no crea nada—
y deshacerla —nace sin cuotas pagadas, debiendo lo financiado y con la última en «hasta…»—, un plazo de menos de
dos meses no deja crear, y el colchón por cuenta, que se cambia tocando su línea) y
editar la nómina (el primer número sustituye, el día se mueve, el saldo mostrado no cambia y una
nómina «último laborable» conserva la regla si solo cambia el importe). También un recibo vencido
sin cobro acreditado: cuenta como cargo de hoy y «Tienes hoy − Recibos que faltan» cuadra con la
cifra, la píldora, el aviso e Inicio (con la regla vieja de «cobrado por fecha» sale rojo:
comprobado). Y un recibo que Plan pinta pagado: con saldo leído del banco (BOOK o Wallet) no se
resta dos veces (500 − 150 = 350); en una cuenta a mano solo sale si movió el saldo (`paidYm`: 350)
y un Wallet, un BOOK o un gasto sin enlazar siguen restando (50). En cada caso, y en el vencido sin
cobro, el simulador (`bankPendingEvents`) da el mismo mínimo que la hoja. Mutantes comprobados:
dar por bueno cualquier pago tumba `fixed-ispaidin` y los tres casos «a mano»; no reconocer el
saldo del banco tumba los dos «con saldo del banco». En los casos «a mano» que aún restan, la hoja
enseña la fila «Pagado, aún sin restar del saldo − 300,00 €». Trade Republic: con la lectura del
puente sellada hoy (`saldoLeidoAt`) o, en un estado viejo, `lastTrCash` o `lastTrSync`, el recibo ya cobrado en TR
no resta (350); leído antes del cobro, sí (50, con su fila). Mutante «ignorar la lectura del
puente»: los dos de 350 en rojo. La lectura cuenta a partir del día SIGUIENTE al pago: sellada a
las 7:30 del mismo día del cobro, 50 con su fila; al día siguiente, 350 (mutante «el mismo día
vale»: rojo). Los casos «con saldo del banco» siembran la cuenta re-anclada (`bankUid`). Está en `E2E_MAP` para `14-v4-screens`, `08-motor-bank`,
`07-tab-patri-fijos`, `00-core`, `06-sync-brokers`, `11-app-main`, `01-i18n` y `shell.html`.

Tanda 4: `e2e/plan-recibos-t4.spec.mjs` (reloj en el 18/10) añade un recibo por los cinco pasos
(el primer número sustituye, «3.275,00 €» con miles, Atrás del sistema vuelve un paso) y lo ve en
Pendiente con «Queda por pagar» sumando justo su importe; «Solo una vez» guarda un puntual de
noviembre que no suma en octubre; «En varios pagos» con Hacienda propone 600 el 30 jun y el resto
(400) el 5 nov sin dejar repetir mes; «Visto en tu banco» rellena nombre, importe, día y banco y
deja de proponerse al ser recibo; el duplicado lleva a editar el que ya existe. Editar: «Solo
octubre» deja el recibo en 50 y octubre en 80 (`soloMes`), «Desde ahora» cambia el recibo; un
recibo ya pagado no pregunta, su mes se queda con 30 y la prueba con su importe real, sin aviso de
«cobró distinto»; «Ya no lo tengo» pide un segundo toque que se cancela tocando fuera. Está en
`E2E_MAP` para `14-v4-screens`, `08-motor-bank`, `07-tab-patri-fijos`, `00-core`,
`11-app-main`, `04-tab-gastos`, `03-tab-dash`, `01-i18n` y `shell.html`.

QA de la beta 4.26.200: `e2e/plan-recibos-qa.spec.mjs` (reloj en el 31/10, último día del mes, con
Sabadell, CaixaBank y Trade Republic) repite lo que el dueño encontró en su móvil. La hoja por pasos:
Atrás (botón y arrastre con CDP) vuelve un paso con la hoja quieta en su sitio y solo en el primero
cierra; el borde de arriba no se mueve entre pasos; «Visto en tu banco» de 2.050 € lleva al resumen,
tocar «Importe» y «Listo» vuelve al resumen y Atrás vuelve a la lista; al elegir los meses, el día
31 queda encima del botón fijo; «Solo una vez» arranca en noviembre y guarda el 1/11. Una cuota de
deuda enlazada en Gastos (641,27 € sobre 640 €, o sin día de cobro) dice «Enlazado · …» en su fila
y abre su ficha con el cargo y el motivo sin saltar a Deudas; «Queda por pagar» sigue en 240,00 €
(igual que antes del cambio); con el cargo justo, la ficha la da por pagada. «¿Y si gasto…?» abre el
teclado tocando la zona y lo deja dentro de la pantalla.
Remates de la revisión: el camino del dueño («Visto en tu banco» → resumen → «Nombre» → Atrás vuelve al
resumen), «Cuenta»/«Cuándo»/«Importe» desde el resumen vuelven a él, un doble toque en «Siguiente» o «Listo»
no guarda sin ver el resumen, y el chip de banco de «¿Y si gasto…?» no abre el teclado. La cuota marcada A MANO
en Gastos («Es la cuota de…», por la ficha de verdad) con otro importe (203,40 sobre 200, el 18/10) sale pagada
en Recibos con «Cargo 203,40 €», no sale en Inicio y «¿Te llega?» no la resta otra vez (656,60 €); la misma fila
enlazada por el MOTOR por nombre («PRESTAMO COCHE») sigue pendiente, igual que la hipoteca enlazada por el motor
con 641,27. Guardianes en `tests/debt-payment-state` (motor por nombre y por alias con 59 € no pagan; a mano sí;
`~mano` ida y vuelta) y en `plan-cuota-contabilizada` (cargo59 del motor no paga; marcado a mano sí). Está en `E2E_MAP` para `14-v4-screens`, `02-ui-shared`,
`08-motor-bank`, `01-i18n` y `shell.html`.
El plan de inversión del mes está una vez en el patrimonio (en la cuenta o en la cartera): `tests/plan-inversion-una-vez.test.mjs`. La tarjeta cuenta lo cobrado, igual que «Ya pagados», y un cargo no paga dos cosas: `tests/mes-cerrado-cobrado.test.mjs`. Tanda 6: `tests/plan-recibos-cerrado.test.mjs` (en `npm test`) guarda las fotos de septiembre y
octubre con el reloj en su último día y calcula el resumen el 3/11, en céntimos y por dos vías: la
cuenta a mano (octubre 192,29, septiembre 218,09) y lo que pintaba Plan › Recibos ese día
(`planRecibosVista` de 14: «Ya pagados» + lo que cobró distinto). Fija lo de la revisión NO-GO
del 31/10: un alta de noviembre (`createdYm`) no toca octubre ni septiembre; borrar en octubre un
recibo pagado en septiembre no cambia septiembre; sin foto, o con una foto del día 20 y el cargo
del 29 ya fuera del extracto, la cifra es «—» (null); lo marcado a mano no es «no llegó» y sin
movimientos del banco tampoco; la foto no se reescribe si no cambia ni la pisa una de un día
anterior. `e2e/plan-recibos-t6.spec.mjs` recorre 30/9 → 31/10 → 3/11 con `page.clock`: «Octubre
cerrado» con «62,99 € · −40,00 € vs. sep» en un renglón a 393 px, sus tres líneas, la × y dianas
de 44 px; borrar el Gimnasio en octubre deja septiembre en 102,99; sin foto de septiembre «— vs.
sep»; marcado a mano sin «no llegaron»; el 8/11 ya no sale. «Dic ›» cambia tarjeta y lista (toda la
vista entra de lado), el atrás (`_mcBackCloseNative`) y pasar por Gastos vuelven a noviembre, y en
catalán «A l'abril». Primer uso: sin cargos, alta por pasos; con cargos, importación con el último
importe (Netflix 13,99), sin «Octubre cerrado» tras importar el 1/11, y un doble toque en «Añadir»
no abre Apuntar. Los casos «(revisión)» fallan con el bundle de c798b5df1. Revisión R2: el banco
Node fija que lo de hoy solo sube un cargo a pagado (nunca «no se sabe» → «no llegó»), que sin
cambios `planRecibosConFoto` devuelve el mismo estado (también otro día sin movimientos nuevos) y
que dos móviles con extractos distintos convergen con `pr6FotosUnion` sin volver a escribir; el e2e
cuenta cero escrituras en tres vueltas a primer plano. Rechazo de la beta 206 («no salía el vs»): el banco Node
reconstruye septiembre sin foto con las pruebas BOOK guardadas y `paidYm` (Seguro, Movistar,
Naturgy 115,40 = 115,40 a mano y = lo que Plan enseñaba el 31/10) y da «sin datos» si falta una
prueba, si se borró un recibo desde el 1/9 o si un gasto de septiembre apunta a un recibo que ya
no está; el e2e enseña «−40,00 € vs. sep» sin foto y «vs. sep: sin datos de septiembre» con un
cargo sin prueba (los dos fallan con el bundle de d7f2c9ade). Está en `E2E_MAP` para `14-v4-screens`,
`08-motor-bank`, `07-tab-patri-fijos`, `04-tab-gastos`, `11-app-main`, `01-i18n` y `shell.html`.

Descarga incompleta (candidato13/10): `tests/bank-download-incomplete.test.mjs`, registrado en
runner y `STEPS_SUPABASE`, ejecuta lector, handler y updater real de App. Compara el updater con
el padre123: ambas lecturas de `bankTx` conservan el extracto; falla sin el adaptador mínimo.
Comprueba motivos,100 filas sin continuación, cursor/acuse ante corte, registro saneado incluso
con cero páginas y no resurrección de lápidas/ordinales/vínculos de gemelos. El handler+updater
también exige guardar filas sin id del prefijo antiguo completo antes de su acuse aunque falle
el siguiente trozo; repetirlo conserva el máximo de iguales, sin sumar la caché. El Deno compartido
`enablebanking.test.ts` amplía límites, repetición,100 filas, fallo del proveedor y timeout.
`e2e/bancos-descarga-incompleta.spec.mjs` está en `E2E_MAP` de08: abre el sync manual y comprueba
el aviso DOM y la conservación local en es/en/ca, y que cada banco conectado tenga su fila aunque no
re-ancle saldo (el efectivo de TR con el puente del bróker recién leído, 2/12; `filasSyncBancos` en
`tests/sync-manual-un-aviso.test.mjs`). Su registro no acredita una ejecución:
la entrega documenta por separado si la CI llegó a Chromium.

Lectura bancaria 4.25.4: `tests/bank-sync-paging.test.mjs` ejecuta el handler real con BD y proveedor
simulados (sin consultar bancos): páginas vacías, fallback de periodo, fallo parcial, cursor cíclico,
cuentas inactivas, aislamiento, timeout y topes. Registrado en `run-tests.mjs` y `STEPS_SUPABASE`;
el recorte de un cambio solo de servidor conserva paginado y `tr-open-banking` sin Chromium.
Tramo antiguo del sync a demanda (INC-2709-06): `tests/bank-sync-progreso.test.mjs` pulsa el handler
real contra un banco simulado con `last_sync` persistente entre pulsaciones (orden ascendente y
descendente, páginas de 20, huecos de 15 a 120 días, una y dos cuentas, 429 intermitente) y exige
que no se pierda ni se repita nada, que el cursor no retroceda y que ninguna cuenta pase de 12
llamadas; también va en `STEPS_SUPABASE`. `tests/bank-sync-acuse.test.mjs` (mismo sitio) une ese
handler con el importador real del cliente y mira lo que queda GUARDADO en el móvil: respuestas que
no llegan (la 1 y la 2 con 89 días de hueco, alternas, la que cierra el tramo), acuses que no valen
(otro enlace, futuro, atrasado, deformado), banco que filtra por fecha valor con la contable 1 y 2
días antes, y la matriz de versiones (función nueva con clientes sin acuse; cliente nuevo con la
función desplegada, leída de su commit). Usa el reloj real: el banco sintético es relativo a hoy.
También fija que el acuse es de UN enlace (tabla con tres filas y cliente admin sin RLS: el otro
banco del usuario y los de otras personas quedan byte a byte), que una escritura de acuse con
error no se da por aplicada, que el acuse se guarda detrás de sus filas, que el banco de pruebas
ni lo envía ni lo guarda, que no viaja entre dispositivos por la nube (dos móviles alternando) y
la frontera exacta de `ackCursor`. `tests/bank-reconnect.test.mjs` (también en `STEPS_SUPABASE`)
encadena `bank-connect`, `bank-callback` y `bank-sync` reales: reconectar con las mismas cuentas
conserva el cursor y recupera el hueco, con cuentas cambiadas arranca de cero, y un acuse emitido
antes de reconectar no mueve el cursor en ninguno de los dos casos (tampoco con dos reconexiones
el mismo día); un GET de la sesión que falla no borra cuentas ni cursor. `bank-sync-acuse` cubre
además el enlace sin cursor con dos dispositivos (primera lectura hace 60 días en uno, la siguiente
hoy en otro), la carrera entre dos acuses, la ventana desbordada con cliente de acuse, el orden
volcar→acusar ejecutando el efecto real, y el móvil sin cuota (el histórico no entra en disco).
El banco, la BD con filtros de verdad y los móviles sintéticos de ambos viven en
`tests/helpers/banco-sintetico.mjs`, que ejecuta los handlers en modo estricto, como Deno
(`bank-sync-progreso` y `bank-sync-paging` tienen su propio arnés, no estricto).
Desconexión/carrera13/10: `tests/bank-revoke-callback-race.test.mjs` está en `steps` y
`STEPS_SUPABASE`. Ejecuta los handlers reales y cifrado AES-GCM real con DB/transporte
sintéticos: ids cifrados y legacy, URL, aislamiento del borrado, diagnóstico cerrado, fallo
de clave/registro, callback intercalado, sesión/emisión cambiadas y columnas null.
`supabase/functions/bank-disconnect/lifecycle.test.ts`, registrado en `denoEnLista`, importa
los tres handlers y `supabase-js` reales; intercepta toda petición y reproduce REST estricto,
incluido que `EQ NULL` no coincide con una columna null. Deno mantiene tipos y sanitizadores.
Ambos comparan snapshots separados de la fila viva: compartir la referencia ocultaría la carrera.
Las mutaciones de ambos filtros y de NULL, descifrado, URL y registro deben dar rojo.
`logs-privacidad` incluye el destino nuevo y prueba errores hostiles de descifrado/proveedor;
los dobles de paginado/progreso incorporan `IS NULL` aplicando el predicado, no saltándolo.

`supabase/functions/bank-sync/demand-window.test.ts` (Deno)
cubre el plan de fechas, el suelo, la validación del acuse y la clave del enlace. En cliente, `tests/ob-hueco-sync.test.mjs` y `tests/ob-hueco-recuperado.test.mjs`
fijan el suelo por banco y las reglas de dinero del tramo (no compra, no duplica fijos, repetido con
la fecha real), y `e2e/bancos-hueco-sync.spec.mjs` los avisos y la fecha de «Saldo actualizado».
`e2e/bancos-historico-filtro.spec.mjs` comprueba la selección previa, avisos visibles y que un banco
no esconda las filas recibidas de otro. `e2e/sync-resumen.spec.mjs` impide que los resultados mixtos
vuelvan a concatenarse en un toast gigante. Los e2e de barra fuerzan además un repintado React con
el host de scroll activo: la ola debe conservar sus clases después del render, no solo antes.
Desde 4.25.5 recorren también el fondo incremental real de Gastos, comprueban que la caja oculta
no quede por debajo del viewport y reproducen la deriva lateral del pulgar que antes convertía el
segundo tirón en un cambio de pestaña y hacía reaparecer la barra. Desde 4.26.24 distinguen esa
diagonal de un gesto horizontal deliberado: el primero conserva la ola y el segundo cambia de
pestaña sin obligar a subir antes. También verifican que Gastos y Ajustes conserven `overflow`
desplazable sin dibujar la barra lateral.
`tests/tr-open-banking.test.mjs` protege contra el antiguo corte global de 150 movimientos.
`tests/tr-login-v2.test.mjs` (también en el recorte de Android) fija el contrato del login de TR
con caída a v2: el puente prueba v2 tras un 400/405/426 de v1, la tarjeta espera la aprobación por
aviso sin pedir código, pinta una sola línea traducida y a telemetría solo van enums del `diag`.
No hace peticiones a TR: el HTTP real solo se comprueba con la cuenta del usuario en su móvil.

## Tiempos y preparación de Novedades

`npm test` conserva los casos seleccionados por el plan y escribe las duraciones de cada etapa
en `test-results/runner-times.json`. Playwright escribe resultados, reintentos y duraciones por
prueba en `test-results/playwright.json`; un `--reporter` explícito sustituye esa configuración.
Son resultados locales ignorados por Git. Comparar el mismo conjunto de casos, navegador,
trabajadores y zona horaria con la máquina libre; no comparar una pasada aislada con otra
que compite con las suites de otros agentes.

`seedLoggedInDashboard` marca Novedades como vistas en `dev`. Para probar otra situación,
usar `__seenVersion` (versión base, o una anterior si debe salir el aviso). `dismissNews` solo
evita la espera cuando el valor inicial del fixture coincide con `mcVerBase(CONFIG.APP_VERSION)`
del navegador y no hay panel. En los demás casos mantiene la espera y el cierre de siempre.
`fixtures-news.spec.mjs` vigila que no aparezca un popup después de esa salida rápida y que
el aviso tardío siga cerrándose, también con una versión beta con sufijo.

El ajuste de fixtures de `banco-espera-nube` mantiene una cadena Supabase por consulta;
ambas regresiones están registradas en `CROSSCUTTING`.

El runner ejecuta `rendimiento.spec.mjs` y `rendimiento-tabs.spec.mjs` después de los demás
e2e, con un trabajador y sin cambiar umbrales. La CPU frenada no debe competir con pruebas
funcionales: dos completas midieron 108/109 ms en scroll→swipe mientras el caso aislado pasaba.
El plan conserva sus mismos specs; el informe combinado incluye ambas fases. Los informes y
artefactos separados viven en `test-results/playwright-e2e*` y `test-results/playwright-perf*`.
Para medir directamente con Playwright, seleccionar solo esos specs y `--workers=1`.
Un fallo de `playwright-perf` mantiene la suite roja: los umbrales siguen siendo obligatorios.

Auditoría 4.19.14: `e2e/revisar-beta.spec.mjs` comprueba plegado automático al aprobar,
desplegar/cambiar de opinión y conservación entre compilaciones. `e2e/bancos-historico-filtro.spec.mjs`
actualiza el estado durante la confirmación de Deshacer y simula fallo/reintento del DELETE.
Ambos ya están en el mapa de pruebas. `expense-id-cloud` ejecuta el método de borrado con sesión
ausente, comprueba filtros por dueño/uuid y propagación de errores. No usa datos ni servicios reales.
4.19.15–17: `tests/efectivo-cierre.test.mjs` (13 casos) cubre el cierre de mes por cuenta —
efectivo, otros bancos y round-up— y `tests/hist-pagos-mensuales.test.mjs` (8) la clasificación del
histórico. `e2e/hist-pagos-mensuales.spec.mjs` cubre lo que el unitario no ve: que marcar tres meses
del mismo recibo en la pantalla real deje UN fijo. Los tres se ejecutaron en rojo antes del arreglo.
Desde el 24/12/2026 `efectivo-cierre` cubre también el cierre sin cuenta de gasto diario (y que actualizar no reste meses viejos),
`tests/efectivo.test.mjs` la tabla del cajero (saca 50, resta 50 en un solo sitio) y el sobre recién creado, y
`hist-import-dup` y `e2e/hist-pagos-mensuales` deshacer una importación que solo creó recibos.
Hallazgos aún abiertos: [auditoría del 9/9](briefs/AUDITORIA-CODEX-2026-09-09.md).
Cola de casos que faltan y aceptación por encargo: [BACKLOG.md](BACKLOG.md), FIN-01 a FIN-08,
OPS-01/02/06 y seguridad. Una suite verde no sustituye esos ensayos de identidad, restauración,
servidor vivo y Android; cada entrega debe indicar cuáles ejecutó y cuáles siguen pendientes.

Regresiones de widget/nube (4.19.6): `e2e/persistencia.spec.mjs` cubre reactivación nativa sin
`visibilitychange` con puente simulado y pull de categorías neutras comprobado en Inicio/Gastos.
Está registrado en `CROSSCUTTING`. `tests/presupuesto-servidor.test.mjs` convierte las filas con
`expenseFromRow` antes de comparar totales: construir directamente `category:cat` no probaba el pull.
Estas pruebas no ejecutan las preferencias Java ni sustituyen la comprobación final en el móvil.
FIN-05 añade `tests/widget-arbitraje.test.mjs`, que compila y ejecuta el árbitro Java real con
dos respuestas invertidas, reentrada, cambio de mes, banco distinto y `possibleDup`; cruza las
mismas filas sintéticas entre app y servidor. `e2e/persistencia.spec.mjs` retrasa el pull para
comprobar que la reentrada no sobrescribe el widget antes de recibir el gasto nuevo. La
prueba también push con un evento pendiente, cobertura posterior sin doble suma y borrado con
lápida. La compilación Android verifica el cableado nativo, pero queda por probar la APK firmada y la Edge
real con un móvil.

## Para el dueño: los dos interruptores de Ajustes → Dev → Pruebas

Son **dos cosas independientes** y se confunden constantemente. Esta tabla es la respuesta corta:

| Interruptor | Qué hace | ¿Lo enciendo? |
|---|---|---|
| **Canal** (`📦 estable` ↔ `🚧 BETA`) | De dónde baja las actualizaciones este móvil. **Estable** = lo mismo que el padre y la pareja (GitHub Pages). **Beta** = la release fija `beta` del repo, que solo se publica cuando alguien empuja a la rama `beta`. | **Solo cuando haya una beta esperándote.** Si no hay ninguna, cae a estable y no pasa nada — pero tampoco ganas nada. |
| **Banco de pruebas** (`🏦` ↔ `🧪 DENTRO`) | Cartera FALSA y aislada (`micartera_sandbox`). Dentro, **la app no escribe NADA en la nube**. Banda naranja permanente. | **Solo el rato que vayas a trastear** algo destructivo (borrar cuentas, importar a lo bruto). Y sales al terminar. |

**⚠ El banco de pruebas también corta la telemetría.** `logEvent` está en `CLOUD_WRITES`, así que dentro del
sandbox **los errores de tu móvil no llegan a `app_events`** y quien te ayude a depurar se queda ciego.
Si estás reportando un fallo, tiene que estar APAGADO.

**⚠ El canal beta puede dejarte atrás.** El OTA compara NÚMEROS de versión. Si la release `beta` anuncia una
versión más alta que la estable pero con código más viejo (pasó el 2026-07-25: `beta` anunciaba `4.8.0.3`
mientras `main` iba por `4.8.0` con arreglos nuevos), activarla te instala lo viejo y te deja encallado hasta
el siguiente bump. **Antes de activar el canal beta, comprueba que la release `beta` sea más nueva que `main`.**

### Cómo se prueba una versión antes que nadie (el flujo completo)

1. El cambio se empuja a la rama **`beta`** (no a `main`) con su lista `pruebas-beta/<VERSION>.json`.
   `beta.yml` pasa la vía rápida (menos de 10 minutos, ver «CI») y, si sale verde, publica `bundle.zip` +
   `version.json` en la release fija `beta`.
2. En el móvil: **Ajustes → Dev → Pruebas → Canal → Activar beta**. Solo ESE móvil la recibe.
3. Aparece **«🔍 Revisar esta beta»**: la checklist sale sola de las `RELEASE_NOTES` de esa versión. Cada
   punto se marca ✓ o ✗ (con ✗ te pide decir qué pasa). **No se puede aprobar con cosas sin probar ni con
   fallos marcados** — si esa puerta se abre, el botón no significa nada. El progreso se guarda por versión,
   porque probar lleva días.
   Una corrección que continúa en otra versión conserva el mismo `tanda.id`: el panel mantiene solo la más
   nueva antes de comprobar su entrega. Desde76 las tandas modernas desaparecen solo al acreditar todas sus
   superficies exactas (web, Android y servidor que correspondan), aunque el número de producción sea menor.
   Sin recibo permanecen con «Entrega sin confirmar»; APK estable antigua indica publicación Android pendiente.
   La aprobación idéntica se conserva y no se pide otra vez; un cambio de código exige pruebas nuevas. Las
   tandas antiguas sin identidad de código conservan la regla por versión. No se usa una nota antigua como fallback.
4. Cuando esté aprobado, desde el PC: **Actions → «Promote beta» → Run workflow**, escribiendo `SUBIR`.
   Desde el móvil (11/12): **Revisar esta beta → «🚀 Pendiente de pasar a producción»** lista las
   versiones > producción que ya tiene el móvil (beta solo publica con CI verde) y su botón abre ese
   mismo workflow; un promote sin `tandas` las sube todas. Es un enlace, no una llamada: lanzarlo
   desde la app pediría un token de escritura en el cliente. E2e: `revisar-beta.spec.mjs` («botón de promote»).
   Vuelve a pasar la suite y mergea `beta` → `main`, que es lo que ven todos.

**El panel NO despliega a propósito.** La app no puede hacer un merge de git, y meter un token de GitHub con
permiso de escritura en Supabase sería una credencial nueva y jugosa a cambio de ahorrar un clic.

### Si no te llega una actualización

Lo primero que hay que mirar **no es el canal, es el número de versión**: el OTA solo ofrece algo si
`version.json` del servidor trae una versión MAYOR que la del móvil. Un arreglo desplegado sin subir
`VERSION` es invisible para la app (pasó el 2026-07-25). Comprobación de 5 segundos:

```bash
curl -s "https://juanjoavila.github.io/Aely/version.json"
```

Desde la 4.9.1 esto lo vigila `tests/docs-frescura.test.mjs`: si quedan cambios en `src/`,
`supabase/functions/` o `android/app/src/` después del último bump de `VERSION`, `npm test` falla.

`docs-frescura-history` conserva los 29 repositorios Git originales y añade cuatro grafos de
refresh documental: MAIN versionado llega como segundo padre antes de la fusión sintética.
No se cuenta de nuevo el producto cubierto por esa línea; siguen fallando código lateral
sin versión, una resolución nueva y código lateral revertido. La auditoría recorre todos los
commits no merge y las resoluciones; no se limita al árbol final ni al delta de la PR.

Única excepción (reescritura de historial del 2026-11-30, que quitó cifras reales de
docs/memoria): un fichero cuyo único cambio es poner el hash nuevo donde estaba el viejo,
con los pares de `scripts/shas-reescritura.mjs`, no cuenta como código. Un carácter más o un
hex fuera de la tabla y vuelve a contar; los seis grafos `sha-*`/`hex-*` de
`docs-frescura-history` lo fijan. Esa misma tabla traduce lo que `beta-sources` lee de
commits antiguos con `git show`, que conservan los hashes de antes.

### Dos guardas más, de la 4.10.0

- **`tests/edge-sintaxis.test.mjs`** — las Edge Functions se despliegan manualmente con autorización, en un
  workflow DISTINTO al de Pages: un paréntesis de más no lo ve nadie hasta que el usuario ya cree
  que está publicado. Y `deno check` se omite en silencio si Deno no está instalado. Esto las pasa
  por el parser de esbuild (que ya es dependencia del repo) y además falla si alguna vuelve a poner
  `Access-Control-Allow-Origin: "*"` en vez de usar `withCors` (`_shared/cors.ts`).
- **`tests/presupuesto-rendimiento.test.mjs`** — presupuesto de TAMAÑO: `index.html` minificado y
  gzip (lo que baja el móvil de verdad) y cuántos ficheros bloquean el primer pintado. Los topes
  están escritos en el propio fichero con lo medido el día que se pusieron; subirlos vale, pero se
  hace a propósito y explicando por qué. El tamaño crece de uno en uno y nadie lo mira hasta que la
  app tarda cinco segundos en abrir y no hay un commit al que señalar.
- **`e2e/gastos-orden.spec.mjs`** — arrastra un movimiento con gesto táctil, comprueba el DOM y el
  orden guardado tras recargar, y garantiza que las fechas originales no cambian.
- **`e2e/plan-ahorro.spec.mjs`** — abre Plan → Metas, comprueba que el ahorro mensual se guarda
  y persiste sin crear movimientos, que Cancelar no escribe y que una cifra larga cabe a 320 px.
  En Plan › Tu sueldo › Ahorro, que «Añadir X €» pasa a aportación lo ya invertido una sola vez y
  sin mover el total, y que guardar la tarjeta a medio editar no se lleva lo recién añadido.

## Flujo local (CMD o PowerShell)

Abre **CMD** o **PowerShell**, ve a la carpeta del proyecto y ejecuta:

```powershell
cd "E:\Aely"
```

### Si `npm ci` falla con “package-lock.json”

Eso pasa si la carpeta **no tiene el lockfile** (copia vieja, zip, o sin `git pull`).

**Solución:**

```powershell
git pull origin main
npm install
```

`npm install` genera/actualiza `package-lock.json`. Luego ya puedes usar `npm ci` en adelante.

### Instalación completa (una vez)

```powershell
git pull origin main
npm install
npx playwright install chromium
```

### Ejecutar tests

```powershell
npm test          # build + unit + E2E (suite entera; lo que corre main y el promote)
npm run test:relevant  # lo que el mapa por carpetas asocia al último commit (ayuda para la lista de beta)
npm run beta:lista     # qué correrá el push a beta con tu lista, y cuánto tarda el trozo más largo
npm run test:e2e  # solo Playwright (más rápido)
npm run build     # solo ensamblar src → public/index.html
# Sueltos, cuando solo tocas una zona:
node tests/edge-sintaxis.test.mjs             # Edge Functions: sintaxis + nadie pone CORS "*"
node tests/presupuesto-rendimiento.test.mjs   # cuánto pesa lo que se envía al móvil
```

## Capas

| Capa | Qué cubre | Dónde |
|------|-----------|--------|
| **build-app** | Ensambla `src/modules/` → `public/index.html` | `scripts/build-app.mjs` |
| **check-syntax** | Sintaxis VM de cada `<script>` inline | `scripts/check-syntax.mjs` |
| **Unit (Node)** | Motor financiero, parsers Revolut, onboarding… | `tests/*.test.mjs` |
| **RLS (estático)** | Toda tabla de `public` en las migraciones con RLS y políticas por `auth.uid()`; excepciones de solo servidor con su porqué (`SIN_POLITICAS`) | `tests/rls-aislamiento.test.mjs` |
| **Deno** | ingest, crypto, delete-account | `supabase/functions/**/*.test.ts` |
| **Playwright** | Smoke UI + flujo borrar cuenta | `e2e/*.spec.mjs` |

## Fuente editable

Tras v3.108.0 la lógica vive en **`src/modules/*.js`**. No edites `public/index.html` a mano — se regenera con `npm run build`.

## CI

- `.github/workflows/test.yml` — push/PR a **main**: suite **entera**, repartida en paralelo
  desde el 8/11/2026 (ver «Trozos» abajo): `unit` (build + unitarios + Deno + privacidad, sin
  beta-sources), `beta-sources (i/4)`, `e2e i/6` + `e2e-perf i/2`, y el veredicto en `test`, que solo
  sale verde si salen todos. Las matrices van escritas a mano y `tests/relevant-tests` comprueba
  que cuadran con `E2E_SHARDS` / `BETA_SOURCES_SHARDS`.
- `.github/workflows/promote-beta.yml` — al subir a producción: suite **entera**, todavía **en
  serie** en el mismo job que hace el merge (~3,5 h). Repartirla exige fijar el SHA probado
  (los jobs de tests leerían `origin/beta` en un momento y el merge en otro) y mantener el
  `GITHUB_REF_NAME=beta` de docs-frescura en cada trozo; sin poder ensayarlo fuera de producción
  se deja anotado, no hecho.
- `tests/wait-promote-deploy.test.mjs` — reproduce un deploy cuya suite supera diez minutos,
  un fallo real y la comprobación del sello de Pages; se ejecuta desde `scripts/run-tests.mjs`.
- `.github/workflows/beta.yml` tiene **dos vías** (22/12/2026, orden de Juanjo: a beta en menos de 10
  minutos). En las dos, el job `plan` (`scripts/relevant-tests.mjs --ci`) escribe el plan y el reparto
  en `GITHUB_OUTPUT`, los trozos corren a la vez, `tests` sale rojo si cualquiera de los que tocaban
  falla o se cancela (`skipped` = el plan no lo pedía) y `beta` **solo publica si `tests` sale verde**.
  - **Push a `beta` = vía rápida** (`scripts/beta-rapida.mjs`): sintaxis y build + `PAQUETE_FIJO` (cuentas
    en Node, abrir y cerrar sin perder, dos móviles, otra cuenta, sin red) + las asociadas de
    `pruebas-beta/<VERSION>.json`. Los trozos se llaman `rapida unit (i/N)` y `rapida e2e i/N`, sin
    beta-sources ni rendimiento. El reloj no para una beta (25/12/2026): cada trabajo tiene 30 minutos (con
    aviso si pasa de 7) y sus pruebas, 900 s las de Node y 1500 s las e2e, que son para lo que se quede colgado: si se cortan por tiempo se repiten una vez, y dos
    cortes son rojo. Al cortarse decide `scripts/trozo-cortado.mjs`: solo es rojo sin repetir si una prueba falló en su último intento (los reintentos salen de `playwright.config.mjs`) o hubo un fallo de Node/runner; una `✘` que pasó en `(retry #1)` o quedó sin repetir se repite como cualquier corte (run 51779955026). El segundo intento solo tiene lo que quede de los 30. Chromium sale de
    la caché y sin apt: la imagen de GitHub ya trae sus librerías.
    Se corren las listas de **todo** lo que hay desde el **último run verde** que sea ancestro, no solo la
    de ese push: lo que llevaba un push rojo o cancelado se arrastra hasta que salga verde, aunque se borre
    o se edite su lista. Sale rojo y no publica si falta la lista de alguna versión, si nombra algo que no
    existe, si un trozo pasaría de 330 s (180 s los de Node) o si no se puede saber cuál fue el último verde (API,
    permisos): se relanza. Lo prueban `tests/beta-rapida.test.mjs` y `tests/ci-base-verde.test.mjs`.
  - **`workflow_dispatch` = la suite entera**, con los nombres de siempre. Es la única que vale para PROD:
    `scripts/suite-verificada.mjs` (promote y deploy) pide el paso «Plan: suite entera», todos los trozos
    de cada matriz, rendimiento incluido, y ni un job omitido, y un push no cumple ninguna de las tres.
    Si para un SHA solo hay verde rápido, el promote corre él la suite entera antes de mezclar.
    Si durante la pasada entra un push, no publica: la punta de `beta` ya es otra.
- El mapa por carpetas de `relevant-tests` (`E2E_MAP`, `CORE`, `CROSSCUTTING`) ya no decide un push: queda
  para uso local, como ayuda para escribir la lista. En él, docs → sin Chromium; ingest → Deno, sin e2e;
  Gastos → sus specs + transversales; núcleo o un workflow → todo.
  Los **registros de tests** del panel (`scripts/beta-sources.json`, `scripts/beta-archives.json`,
  lista `TEST_REGISTRY`) no son núcleo en ese mapa. Lanzan todos los unitarios (beta-revisions los lee al importarse) y los e2e del panel
  (`TEST_REGISTRY_SPECS`: revisar-beta, beta-panel-reopen, inicio-offline, ajustes-versiones). El
  código que el build usa para sellar el panel (`beta-revisions.mjs`, `beta-source-code.mjs`,
  `build-app.mjs`) sigue en `CORE`.
- **Trozos** (`node scripts/run-tests.mjs --part <trozo> [--shard i/N]`, 8/11/2026). Sin `--part`
  todo sigue igual: `npm test` en local es la suite entera en serie.
- **Plazo por paso** (`scripts/paso-con-plazo.mjs`, 12/12/2026). Cada paso unitario (y cada proceso
  de beta-sources) muere a los 40 min con `COLGADO: <paso>` en el log y la suite sigue en rojo, en
  vez de quedarse muda. `RUN_TESTS_PLAZO_MIN=N` lo cambia; `0` lo apaga para depurar a mano. Ojo al
  lanzarla en segundo plano con la salida redirigida a otro fichero: el vigilante que mire el log
  del lanzador verá «log quieto» aunque la suite avance (falso cuelgue de s17-npmtest3).
  `unit` = build + unitarios sin beta-sources + Deno · `beta-sources` = solo ese fichero; con
  `--shard` corre su parte (`BETA_SOURCES_SHARD`), repartida por tiempo medido con
  `scripts/beta-sources-pesos.json` (11/12/2026: «uno de cada N» dejaba el trozo 2 en 16 min y el
  resto en 8-13; se vuelve a medir con `node scripts/beta-sources-pesos.mjs`), y un trozo que
  no corre ninguno es rojo. Los dos inventarios de mutantes («cada llamada de lógica…» y «cada
  dato leído…») recorren todo el registro y solo el de lógica eran 22 de los 38 min en local:
  corren en todos los trozos y cada uno muta solo los alcances que le tocan, con el recuento
  mínimo (561 / 160) contado sobre el total · `e2e` = e2e funcionales; con `--shard` el trozo lo
  decide `scripts/e2e-shards.mjs` por FICHERO y por tiempo medido (`scripts/e2e-pesos.json`; un spec nuevo usa la mediana, no 9 s; `scripts/unit-shards.mjs` lee `scripts/unit-pesos.json`, y `node scripts/pesos-e2e.mjs` (o `node scripts/pesos-e2e.mjs --run <id> [--dry-run]` leyendo con `gh` el trabajo `plan` y cada trozo, usando el último intento acabado por trozo) actualiza ambos desde el JSON o los logs de una suite entera contando reintentos y sin bajar ningún peso a menos de la mitad de golpe; solo escribe si la corrida está completa (sobre con `run`, `intento`, `plan`, `previstos` y todos los trozos acabados: un registro suelto, cortado o de un solo trozo no cambia nada), el mismo `run`+`intento` cuenta una sola vez y no se vuelve a aplicar (queda apuntado en `scripts/pesos-aplicados.json`), probado en `tests/pesos-e2e.test.mjs`), no el `--shard`
  de Playwright, que repartía por número de tests y dejaba un trozo de 23 min junto a otro de 11
  (#535). Un plan de tres specs deja trozos vacíos y eso es verde · `e2e-perf` =
  los de rendimiento, con un worker; desde el 12/12/2026 en dos máquinas (`--shard` reparte ficheros
  enteros, nunca pone vecinos). Cuántos shards: `ciJobs()` en
  `relevant-tests.mjs` (uno por cada ~12 ficheros de spec, hasta 6).
  **Velocidad de la CI de beta (3/12/2026, objetivo <15 min).** Los e2e funcionales corren con
  4 workers en CI (`MC_E2E_WORKERS=4` en beta.yml, test.yml y promote-beta.yml; Playwright ponía 2
  en los runners de 4 vCPU) y rendimiento sigue con 1. Los specs más largos (`E2E_PARALELOS` en
  `scripts/e2e-shards.mjs`) van en modo `parallel`: en modo normal un fichero entero va a un worker
  y `fin04-plan-three-way` (14 min) era el suelo de su trozo. `ci-rapida.test` falla si un spec de
  más de `MAX_SERIE_E2E` s sigue en serie o si beta.yml pide más de 20 jobs a la vez (el límite de
  Actions en la cuenta: con 21, uno esperaba en cola y la CI llegaba a 22 min). Ni la caché de
  `node_modules`/Chromium ni compartir el build como artefacto ganan nada aquí: `npm ci` y el
  Chromium son 10-40 s por job, y un job previo de build dejaría las 19 máquinas paradas 3 min.
  **12/12/2026:** de cada job, 120-220 s eran `build-app` recalculando huellas de beta sobre los mismos
  módulos; ahora registra las cachés de `scripts/beta-memo-hook.mjs` (salida idéntica byte a byte) y
  baja a segundos, también al publicar. Son 19 jobs a la vez (3 + 8 + 6 + 2).
  `tests/ci-reparto-e2e.test.mjs` comprueba que la unión de los trozos es cada spec una sola vez.
  Ojo: los e2e ya no esperan a que los unitarios salgan verdes (antes, un unitario rojo se saltaba
  los e2e). Ahora corren igual y el rojo de `tests` dice cuál de los trozos falló.
  El guardián `beta-veredictos` también exige la suite completa: corregir su fixture tras
  un publicador fallido no permite servir una unión pendiente sin abrir sus pantallas.
  **Si añades un e2e o un módulo de `src/`**, una línea en `E2E_MAP` / `CROSSCUTTING` / `CORE`
  en el mismo commit, y el spec en `pruebas-beta/<VERSION>.json`: el test `relevant-tests` recorre el disco y aborta si falta. Un unitario
  nuevo va a `steps` en `run-tests.mjs` (igual: aborta). Un `*.test.ts` de Deno, a `denoTests`.

## Playwright en modo visual (opcional)

```powershell
npx playwright test --ui
```

Abre una ventana donde ves el navegador y cada paso del test.

El contrato del puente nativo se prueba con `node tests/ios-nativa.test.mjs` en Windows. Revisa también la pertenencia de las fuentes al target. La ejecución de Swift requiere Xcode.

## Freno de red: ninguna prueba sale de este PC

Todo navegador de pruebas arranca con un proxy local (`scripts/freno-red.mjs`) que niega y apunta lo
que no sea `127.0.0.1` o `localhost`. Hace falta porque en WebKit, con el service worker mandando,
`context.route` no intercepta y las peticiones salían a la red real.

- Lo que `context.route` simula sigue igual. Lo que se escape falla la prueba en curso y la tanda, y
  se dice la dirección sin parámetros ni pases.
- Dos direcciones que la app pide sola en casi cada carga se niegan **sin** hacer fallar la prueba y se
  cuentan al final: `juanjoavila.github.io` (OTA) y `api.frankfurter.dev` (cambio de divisa). La lista
  está en `NEGADAS_SIN_FALLAR` y el guardián la fija: ampliarla es cambiar los dos sitios.
- En un guion suelto: `chromium.launch(await conFreno({ headless: true }))`, con
  `import { conFreno } from "./freno-red.mjs"`. `tests/freno-red.test.mjs` (en `npm test`) aborta si
  aparece un arranque sin él o una configuración de Playwright que no lo lleve.
- `e2e/freno-red.spec.mjs` comprueba con dos servidores de este PC que no llega nada fuera, con y sin
  service worker.
- No cubre las peticiones hechas desde Node (`fetch`, `http`), ni `npx playwright open` a mano, ni
  guiones de fuera del repo.

## WebKit a tamaño de iPhone (`e2e-ios/`, 3/12/2026)

Config aparte, `playwright.ios.config.mjs`: motor WebKit con `devices["iPhone 14"]`, siempre sin
ventana, y salida propia en `test-results-ios/` (fuera de git) para no pisar la de Chromium.

```powershell
npx playwright install webkit                            # una vez
npx playwright test --config=playwright.ios.config.mjs   # corre e2e-ios/
```

`MC_IOS_TESTDIR=e2e` pasa specs de la suite normal por WebKit y `MC_IOS_CONTROL=1` añade un
Chromium con el mismo tamaño para saber si un fallo es propio de Safari. Qué no prueba ese motor
(no es Safari de iOS): [`docs/ios/PWA.md`](ios/PWA.md).

`MC_IOS_IPAD=1` añade dos proyectos a tamaño de iPad de 10,2" (810x1080): `webkit-ipad` (vertical)
y `webkit-ipad-horizontal`. El humo solo deja capturas en `docs/ios/capturas/` con el iPhone; las de
cualquier otro proyecto van a `test-results-ios/capturas/<proyecto>/` (fuera de git).

```powershell
$env:MC_IOS_IPAD=1; npx playwright test --config=playwright.ios.config.mjs --project=webkit-ipad
```

**Un verde del humo en iPad no dice que se vea bien.** El humo solo mira que no haya desbordamiento
horizontal y que la barra y el botón de apuntar quepan: el 3/12/2026 pasó entero con la pantalla
visiblemente rota (Ajustes asomando y tapando títulos, la pestaña estirada a todo el ancho). Lo que
lo vigila ahora es `e2e-ios/ipad-columna.spec.mjs`: cajón de Ajustes cerrado fuera de la vista, pestaña
activa y barra con el mismo ancho (todo el iPad entero; la columna de 520 px en pantalla partida de
700), el primer texto de cada pestaña sin tapar y nada de Inicio a los lados de Perfil y Apuntar. Fija él mismo el tamaño de iPad
(vertical y horizontal), así que corre también sin `MC_IOS_IPAD`.

`e2e/tableta-ancho.spec.mjs` (22/12/2026, Chromium, en `CROSSCUTTING`) vigila la maqueta de tableta a
834x1194 y 1194x834, con 390x844 de control: ancho usado, qué va en cada columna, que nada se salga de
lado, gestos entre pestañas y Ajustes, girar con Apuntar abierto y escribiendo, y que con la letra
enorme vuelva la columna. Qué tamaños entran: [`docs/ios/PWA.md`](ios/PWA.md) §6.

`e2e-ios/velo-perfil.spec.mjs` vigila que el velo del perfil salga del pintado al cerrarse
(`visibility:hidden`, no solo opacidad 0) tras perfil → «Ir a Ajustes» → «Volver». En la app nativa
de iOS el velo se quedaba pintado encima de todo con la capa ya a 0 (4/12/2026); ese fallo no sale
en WebKit de escritorio, así que el brillo real lo comprueba el recorrido nativo (`ios/UITests/`,
línea `MEDIDA … brillo tras cerrar Ajustes`, con la sonda `ios/UITests/sonda-capas.js` que el job
`recorrido` pega solo en su copia de la app).

`e2e-ios/ipad-fluidez.spec.mjs` (8/12/2026, «en el iPad va como el culo») mira que las ramas de
fluidez de iOS y pantalla ancha estén ENCENDIDAS: deslizar en los márgenes de fuera de la columna
cambia de pestaña y abre Ajustes desde el borde real, el cajón de Ajustes no sale de la columna
mientras se abre, el asiento del carrusel va con `el.animate`, el velo del perfil pone el desenfoque
en reposo y no al arrancar, el trabajo diferido no corre hasta pasado el splash (salvo lo que el
splash espera, como el primer pull de la nube, que va en modo «arranque» y corre con él puesto) y el
respaldo de `overflow-clip-margin` se aplica. **No mide fluidez**: WebKit de Windows compone por software y sus
milisegundos no dicen nada de un iPad. Su espejo en Chromium es `e2e/fluidez-android-intacta.spec.mjs`
(en `CROSSCUTTING`): sin `html.mc-ios`, franjas de margen ocultas, asiento por `requestAnimationFrame`
y cola diferida vacía, para que Android no cambie.

`e2e-ios/ipad-movimiento.spec.mjs` (8/12/2026, «que fluya como en Android pero con animaciones de
Apple») mira que el movimiento de iOS vaya por lo que compone la GPU y con el muelle de `mcMuelle`
(00-core.js): `--mc-muelle` en `linear()`, el asiento del carrusel con esa curva, la respuesta al toque
con `scale` 0,97, la barra que se esconde con `transform` + `opacity` y el cierre de Ajustes y del perfil
sin `box-shadow`, `border-radius`, `max-height`, `padding`, `top` ni `backdrop-filter` en vuelo; además,
márgenes que cambian de pestaña y Ajustes dentro de la columna. Contra la build de antes falla. Que la
cifra grande cuente en iOS igual que en Android (`useCountUp`, sin rama propia) lo vigila `tests/countup-no-baja.test.mjs`.

`e2e-ios/barra-safe-area.spec.mjs` (8/12/2026, iPhone de su madre: «la barra de abajo subida, con
hueco debajo») pone 390x844 sin barras de Safari, inyecta `--safe-bottom:34px` (Playwright da
`env()`=0) y exige, con letra «Normal» (0,92) y «Grande», que la caja de la barra llegue al borde
(la zona segura no va dos veces) y que las pestañas acaben donde empieza la zona del indicador de
inicio. Contra la build de antes falla por 10 px (9,2 con 0,92). Android no tiene `html.mc-ios`.

**Se lanza a mano: hoy no lo ejecuta nadie más.** `npm test`, `npm run test:e2e` y los workflows
usan `playwright.config.mjs` y solo leen `e2e/`. Lo único que vigila la carpeta es
`tests/relevant-tests.test.mjs`: todo spec de `e2e-ios/` tiene que estar en `E2E_IOS`
(`scripts/relevant-tests.mjs`) o falla — no lo hace correr, pero no queda uno sin apuntar. Y el planificador no clasifica ni
`e2e-ios/` ni `playwright.ios.config.mjs`, y la lista de `pruebas-beta/` tampoco los admite. Un verde de Actions no dice nada de esta carpeta.

Specs a mano de cartera compartida con dos correos (CARTERA-COMPARTIDA.md): `e2e-ios/compartir-datos.spec.mjs` (la hoja
Ajustes › Compartir cartera: invitar, código malo, salir, sin la 0035; nube simulada, nunca la BD real) y
`e2e-ios/dos-correos.spec.mjs` (R11: A y B con correos distintos convergen sin volver a primer plano, sin
RLS ni duplicados; rojo al devolver `11-app-main.js` al de antes del arreglo u → du). Ambos corren en iPhone
y en iPad (`MC_IOS_IPAD=1 … --project=webkit-ipad`).

---

## Entorno de pruebas del dueño (v4.8.0)

Dos cosas distintas, ambas en **Ajustes → Dev → 🧪 Pruebas** y visibles solo con
`profiles.is_admin = true` (o sea: solo tú).

### 1. Canal beta — QUÉ versión recibe este móvil

GitHub Pages sirve **una sola** versión: la de `main`, que es la que usan tu padre y tu pareja.
Por eso la beta no va por Pages, sino como assets de una **release fija con la etiqueta `beta`**.

```
rama `beta`  ──push──►  .github/workflows/beta.yml
                          ├─ paquete fijo + pruebas-beta/<VERSION>.json (rojo = no se publica)
                          ├─ build + stamp + minify
                          └─ sube bundle.zip + version.json a la release `beta`
                                     │
                    solo los móviles con canal beta ◄┘
```

- La versión de beta lleva sufijo con el número de ejecución (`4.8.0.17`), así se distingue de un
  vistazo en el pie de Ajustes y `_mcNewerVer` la ve como más nueva que la estable del mismo número.
- Si el canal beta está vacío o la release no existe, la app **cae a estable** sola
  (`mcFetchManifest`): nunca se queda un móvil sin poder actualizarse.
- Volver a estable: el mismo interruptor. Limpia lo que hubiera pendiente del otro canal.

**Promocionar una beta a producción:** mergea la rama `beta` a `main` como siempre.

### 2. Banco de pruebas — CON QUÉ datos trabajas

Copia tu cartera a `micartera_sandbox` y, mientras estás dentro:

- todo lo que escribas se queda en esa clave; tu `micartera_v3` no se toca;
- **ninguna** operación de escritura llega a la nube — las 20 que hay (`CLOUD_WRITES` en
  `00-core.js`) pasan por un envoltorio que las anula, así que ni tu padre ni tu pareja ven nada;
- las lecturas (sincronizar el banco, precios) siguen funcionando: probar con datos reales es la gracia;
- una **banda naranja** permanente lo recuerda, y tocarla te saca.

> ⚠️ **Si añades un método a `cloud` que escriba algo, mételo en `CLOUD_WRITES`.** Si se olvida, el
> modo pruebas escribiría en producción. `tests/security.test.mjs` lo detecta y falla el build.

Cubierto por `e2e/modo-pruebas.spec.mjs`. Ese test ya pagó su precio: encontró que salir del modo
pruebas escribía el estado de prueba **encima de la cartera real** (el volcado de `pagehide` corría
entre quitar la bandera y recargar). Por eso el modo se fija al arrancar y no se relee.

### 3. Aprobar la beta desde el móvil («code review», pero probando)

**Ajustes → Dev → 🧪 Pruebas → 🔍 Revisar esta beta** (solo en canal beta).

La checklist **sale de `RELEASE_NOTES` de la versión que corre**, así que no hay nada que mantener
aparte: cada release trae su lista sola. Cada punto se marca *✓ Va bien* o *✗ Falla*; al marcar que
falla aparece un campo para decir qué pasa. El progreso se guarda por versión en localStorage —
probar lleva días y cerrar la app no puede borrarlo.

**Regla que impone el panel:** no se puede aprobar con cosas sin probar ni con nada marcado como que
falla. Si esa puerta se abriera, el botón dejaría de significar nada. Cubierto por
`e2e/revisar-beta.spec.mjs`.

El veredicto se guarda en `app_events` con `kind:'beta'` (tabla que ya existía, RLS solo-admin) y se
lee en **Actividad → filtro 🧪 Betas**. Dentro del banco de pruebas NO se manda nada: `betaReport`
está en `CLOUD_WRITES` (aprobar con datos falsos no aprueba nada).

#### Subirla a producción

El panel **no despliega**: la app no puede hacer un merge de git, y meter un token de GitHub con
permiso de escritura en Supabase sería una credencial nueva y jugosa a cambio de ahorrar un clic.
Dos caminos, los dos de una línea:

1. Decírselo a Claude («sube la beta»).
2. GitHub → Actions → **Promocionar beta a producción** → Run workflow → escribir `SUBIR`.
   Vuelve a pasar la suite entera, mergea `beta` → `main` y el deploy de Pages sale solo.

#### ⚠ El canal beta SOLO funciona en la app Android

Esto hay que tenerlo clarísimo porque ya causó una confusión (2026-07-24):

| | De dónde saca la versión | ¿El canal hace algo? |
|---|---|---|
| **App Android (APK)** | OTA de Capgo → `version.json` del canal | **Sí** |
| **Navegador / PWA** | Service Worker → GitHub Pages = `main` = **producción** | **No** |

`_mcCheckOtaUpdates` se sale en la primera línea si no existe `Capacitor.Plugins.CapacitorUpdater`,
o sea siempre en la web. En el navegador **no hay forma de servir la beta**: Pages publica un único
sitio, el de `main`. Y servirla desde otro dominio tampoco valdría — sería otro origen, o sea otro
localStorage: entrarías a una cartera vacía y sin sesión.

Así que en la web siempre verás la versión de producción. La app avisa de ello (en Ajustes y en el
toast de `?canal=beta`) en vez de callarse.

#### El arranque: cómo llega la PRIMERA beta a la APK

Pescadilla que se muerde la cola: el interruptor de canal vive en la versión que quieres probar, así
que una APK antigua nunca mirará la release `beta`. Hay que romperlo **una vez**, y solo hay dos
formas:

1. **Instalar a mano un APK de beta** (sideload). Desde ahí, cada beta siguiente entra sola por OTA.
   Requiere firmar el APK → o lo compilas en el PC (`npx cap sync android` + `assembleRelease`), o se
   añade la firma al workflow (ver abajo).
2. **Subir esa versión a producción** y aceptar que el canal beta empieza a servir de la siguiente
   en adelante.

`?canal=beta` / `?canal=estable` en la URL sirven para cambiar de canal **una vez la app ya tiene el
interruptor** — no para saltarse el arranque.

##### Si algún día se quiere compilar el APK de beta en CI

Hoy la firma vive solo en el PC (`local.properties` → keystore en `~/.micartera`, **nunca en el
repo**). Para que `beta.yml` publique un APK firmado harían falta como secrets del repo el keystore
en base64, su contraseña, el alias y la del alias. **Es una decisión con coste:** esa clave es la
identidad de la app; quien la tenga puede firmar una actualización que los móviles aceptarían como
tuya. Mientras no compense, el APK se compila en el PC.

## Checklist de re-prueba — beta 4.12.0 (tras rechazos .17/.18)

Además de la checklist automática del panel (sale de `RELEASE_NOTES`), conviene mirar a mano:

1. **Plan → Deudas (o Metas) → scrollear un poco → deslizar a otra pestaña al momento.** No debe
   ir a tirones. (Si solo entras y deslizas sin scrollear, eso ya iba bien.)
2. **Banco caído:** sincronizar a mano con un banco sin permiso → toast + noti; al tocar la noti,
   Cartera con el banner rojo a la vista (Mis bancos **no** se abre solo). Un toque en el banner
   sí abre la autorización. En Mis bancos ese banco sale en coral, no en verde.
3. **Trade Republic desconectado:** banner en Cartera; el botón abre Mis bancos con TR, no un
   login de Open Banking. Ajustes → Bancos menciona TR desconectado.
4. **Perfil:** abrir (avatar) y cerrar tirando **sin esperar** medio segundo. Tiene que cerrar.
5. **Ajustes → pie / Actualizaciones:** se ven `web v4.12.0` y `app 4.12.0` (o la APK que lleves).
   Si solo sale la web, la APK es anterior a la 35.
6. **Panel de revisión:** los ✓ de una compilación anterior con el mismo texto de nota llegan
   heredados; los ✗ no.

## Varias betas a la vez (tandas) — desde 4.13.0

Petición suya del 2026-07-29: **«que se pudieran implementar varias betas a la vez y que me des la
opción de aprobarlas por separado pero que estén juntas»**. O sea, como se trabaja en una empresa:
varias cosas en vuelo, todas probándose en la misma instalación, y cada una sube cuando está lista
sin esperar a la que va con retraso.

> ⚠ **LA GRANULARIDAD POR DEFECTO ES UNA FUNCIONALIDAD = UNA TANDA** (aclarado 2026-08-01: «por
> features, por cada cosa que haya, a no ser que sea un pack por dependencias — eso sí sería una
> tanda de varias cosas»). No es «cuatro cosas grandes, cada una su tanda»: es **cada punto que se
> pueda subir SOLO, sube solo**. Varias cosas comparten tanda ÚNICAMENTE cuando de verdad dependen
> entre sí (p. ej. una migración de datos + la pantalla que la necesita: subir una sin la otra
> rompe algo). En la duda, más tandas pequeñas, no menos.

Y para lo que ni siquiera esto cubre —una ronda que se commiteó mezclada, sin tandas, y hay un
arreglo urgente ahí dentro— está el **parche por commits sueltos**, más abajo.

### Cómo se declara una tanda

En la entrada de `RELEASE_NOTES` de la versión, junto a `items` (que es lo que ve la familia en
Novedades y **no cambia**), se añade `tandas`, que **solo la ve él** en el panel de revisión:

```js
{v:"4.13.0", d:"28 jul 2026", t:{es:"…",en:"…",ca:"…"},
 tandas:[
   {id:"import", t:"📗 Importar hojas de gastos", items:["…qué probar…","…"]},
   {id:"gestos", t:"🎯 Rebote y barra de abajo",  items:["…","…"]},
 ],
 items:{es:[…],en:[…],ca:[…]}}
```

Reglas:
- **El `id` es el que viaja al parte y al workflow.** Corto, sin espacios, estable.
- Los `items` de una tanda son **qué probar**, no qué se ha hecho: se leen desde el móvil con la
  app delante. El `CHANGELOG` es para el porqué.
- **Las tandas son opcionales.** Sin ellas, el panel se comporta exactamente como antes (una sola
  checklist, un solo veredicto con id `todo`). Las 69 versiones del histórico siguen funcionando.
- ⚠ **`items` y `tandas` son dos listas distintas y no tienen por qué parecerse**: `items` es lo
  que lee la familia en Novedades, y los puntos de las tandas son lo que él prueba. El panel
  aplana las tandas y esa lista aplanada ES la checklist (`betaChecklist`). **No toques ese
  aplanado**: el progreso, los ✓ heredados entre compilaciones y el guardado van todos por el
  índice global que sale de ahí. Si alguien vuelve a usar `items` como checklist, el panel enseña
  un punto y guarda su ✓ bajo el texto de otro, sin avisar (pasó en la 4.13.0: 21 puntos en tandas
  contra 14 en Novedades). Lo vigila `e2e/revisar-beta.spec.mjs`.

### Cómo se aprueba

Cada tanda tiene en el panel **su propio contador y su propio botón**. Un fallo marcado en una NO
bloquea a las demás — que es todo el motivo de que existan. Cada veredicto se manda por separado y
lleva su `id`, así que `node scripts/errores.mjs --kind=beta` enseña una línea por tanda.

### Una tanda aprobada Y SUBIDA se QUITA de `tandas`, no se marca como hecha

Regla suya, textual (2026-08-01): **«si sube algo en prod, se quita de beta para probar porque ya
está listo — es como una especie de backlog: conforme apruebe la tanda sube y desaparece; si algo
falla se queda hasta que esté todo aprobado por mí»**.

Cuando una tanda se aprueba Y se promociona (a `main`, o su arreglo ya vive activo aunque no haya
«producción» que tocar, como `canal`), su bloque entero **se borra** del array `tandas` de esa
entrada de `RELEASE_NOTES` — no se deja ahí con un comentario de «ya hecha», porque eso es
exactamente lo que le hizo dudar si de verdad estaba hecho o no («no se reflejaba en las pruebas
de la beta»). El bloque `{id:...}` desaparece del código; lo que hizo esa tanda queda documentado
en el CHANGELOG y en `docs/ROADMAP.md`, que es donde se consulta el HISTÓRICO — `tandas` es solo
la cola de lo que **queda** por revisar, nunca un registro de lo ya cerrado.

### Cómo se sube solo lo aprobado

> ⚠⚠ **LA RAMA SE DECIDE ANTES DE ESCRIBIR NADA, NO AL FINAL.** Declarar `tandas` en las notas
> **no crea ninguna rama**: solo parte la checklist del móvil en secciones. Si las tandas se
> commitean mezcladas encima de `beta` —que es lo que pasó en la 4.13.0, con `import` + `gestos` +
> `arranque` en un mismo commit—, **ya no se pueden trocear**: cortarlas a posteriori con
> `cherry-pick` sobre los mismos ficheros es justo la promoción a medias que este mecanismo existe
> para evitar. Esa ronda solo puede subir ENTERA (`tandas` vacío).
>
> Así que si la ronda va a tener tandas de verdad: **`git switch -c tanda/<id> main` para cada una
> antes del primer commit**, y `beta` se mantiene como la mezcla (`git merge` de todas).

Para que una tanda pueda subir sola, tiene que vivir en **su propia rama `tanda/<id>`**, y `beta`
ser la mezcla de todas. Entonces:

```
Actions → «Promocionar beta a producción»
  confirmar: SUBIR
  tandas:    import,gestos      ← solo estas dos se mergean a main
```

Con `tandas` **vacío** se sube `beta` entera, que es lo de siempre y sigue siendo lo normal cuando
solo hay una cosa en vuelo.

⚠ Si pides una tanda cuya rama no existe, el workflow **para** y no sube nada. Subir «lo que haya»
cuando falta una rama es el fallo silencioso que ya costó dos promociones a medias.

## Un parche urgente, cuando ni siquiera hay tandas — desde 4.13.0

Petición suya del 2026-08-01: **«se han implementado montonazo de cosas y hay cosas urgentes para
subir a prod por bugs gordos para mi pareja y mi padre y no se puede subir esos parches»**. Las
tandas resuelven esto si la ronda nació troceada desde el primer commit. Si se commiteó mezclada,
puede prepararse un porte aislado con alcance y fuente identificados, revisión y pruebas propias;
la ausencia de una rama no obliga por sí sola a esperar a toda la ronda. Comprobar antes lo ya
entregado evita duplicar un porte publicado con otra versión.

La vía de emergencia: **`commits`**, cherry-pick de los commits exactos que hacen falta, sin tocar
el resto de `beta`.

```
Actions → «Promocionar beta a producción»
  confirmar: SUBIR
  commits:   a1b2c3d,e4f5061      ← del más VIEJO al más nuevo (el orden importa)
  version:   4.12.2                ← opcional; vacío = sube el PATCH de lo que hay en prod
```

`npm run salud` ya te da la lista de commits pendientes en el orden correcto para pegar, cuando
los hay.

Reglas:
- **No se puede usar a la vez que `tandas`.** Son dos formas de trocear la misma cosa; mezclarlas
  no tiene un significado claro y el workflow para si intentas las dos.
- El número de versión **tiene que ser mayor** que el que ya hay en `main` — si pides uno igual o
  menor, para: bajarle la versión a la gente es peor que no subir nada.
- Si un commit **no aplica limpio** (conflicto), el workflow para y te dice el comando exacto para
  resolverlo a mano en tu portátil. No intenta adivinar cómo fusionar.
- Esto **no sube `VERSION` de `beta`**, sube un PATCH nuevo sobre lo que ya hay en producción — la
  ronda grande sigue en `beta` esperando su turno, intacta.

> En un worktree no hace falta instalar otra copia de Playwright: `scripts/run-tests.mjs`
> reutiliza el CLI de `node_modules` del checkout compartido. Evita `npx playwright`, porque una
> versión distinta a la que carga la configuración hace fallar todos los specs antes de correr.

FIN-06: `tests/fx-multi.test.mjs` cruza cliente/Wallet, catálogo y desconocidos. `e2e/divisas-sin-cambio.spec.mjs` está en CROSSCUTTING y abre Cartera/Inversiones/Apuntar en es/en/ca con fixtures sintéticos; comprueba sumas parciales, originales, costes, roles, historial y offline.


## FIN-07 · histórico cloud completo

`pull-historico-entero` (runner unitario) ejecuta el paginador y `cloud.pullExpenses` reales con tabla sintética: 4501/50001 filas, respuesta corta, empates, ediciones de fecha, altas concurrentes, errores, reintentos, progreso y campos. Ejecuta también el sync de App para comprobar ausencia de mezcla/backfill/ACK tras error y descarte de lectura vieja. `cloud-historico-completo.spec.mjs` (CROSSCUTTING) abre Gastos y busca la fila antigua entre 2501; comprueba guardado partido, vuelta a primer plano sin reescritura y recuperación de fallo. No usa cartera real ni acredita un snapshot servidor o la latencia de RLS real.

`pull-sin-cambios` (runner unitario) ejecuta el `syncCloudExpenses` real de App con la nube doblada: un segundo pull idéntico no barre palabras clave (`autoCategoryKw`), no pasa ninguna fila por `expenseFromRow`, no hace `set()` y conserva la referencia de `expenses`; una fila cambiada (importe, categoría, lápida) entra y las demás siguen siendo los mismos objetos; lo aprendido a mano (`USER_OVERRIDES`) cambia la categoría sin que cambie la fila, y un gasto tocado en sitio no se reutiliza. Compara byte a byte (JSON, reloj fijo; solo fuera `lastSync`/`_savedAt`) contra la versión sin atajos sacada del mismo texto, y `EXPENSE_ROW_COLS` contra las columnas que lee `expenseFromRow`. En `rendimiento.spec.mjs`, «volver a primer plano con la nube igual» cuenta en el navegador las filas reconvertidas, los barridos y las escrituras de `micartera_v3*` en una vuelta sin cambios (todo 0) y que una fila cambiada sí llega al histórico guardado. No cronometra: el A/B de frames está en el `CHANGELOG`.

## Guardián SEC-03

node tests/logs-privacidad.test.mjs ejecuta productores cliente, callback/loggers Edge y ambos SDK Sentry con marcadores sintéticos y transportes en memoria. Está registrado en steps del runner. --source-ref SHA repite los mismos contratos contra una fuente Git previa sin mutar el checkout. Incluye inventario de destinos explícitos; no certifica gateway, RLS ni servidor activo. Matriz y límites en [SEC-03](briefs/sec03-privacidad-logs.md).

La regresión e2e/logs-privacidad.spec.mjs está en el mapa de 10-app-components: abre Actividad real, captura inserts simulados y comprueba códigos/texto útil sin correo ni marcadores automáticos.

INC-3009-01 tras rechazo: inicio-cargos abre el vínculo explícito en Gastos y comprueba cancelación, confirmación, banco real del pago, reentrada y deshacer en es/en/ca. fixed-payment-state ejecuta R1/R2/R3, unicidad y dinero inalterado. Ambos están en runner/mapa; no acreditan pagos reales.

## Panel beta: identidad y entrega (OPS-3009-03, integración75)

`npm run listo` acredita primero exactamente un `profiles.user_id` con `is_admin=true`, el mismo rol que abre Dev. Pide el total exacto de perfiles: una respuesta recortada, sin total, ambigua, inválida o inaccesible deja el resultado indeterminado y termina con código 2. En `--json` devuelve `veredictos:"indeterminado"` y ninguna tanda evaluada; no significa que estén aprobadas o que no queden pruebas. No se selecciona por correo ni se conserva un UID en el repo.

Los eventos se filtran por ese actor en Supabase antes del límite y de nuevo en el CLI; una aprobación o rechazo ajeno no cambia la decisión ni su historial. Un `null` explícito del actor autorizado retira la aprobación previa; una decisión ausente o de valor inválido no se interpreta como retirada. `tests/listo-actor.test.mjs`, registrado en `run-tests`, ejecuta el CLI con transporte simulado sin red: rechazo propio + OK ajeno, OK propio + rechazo ajeno, retirada propia (incluido `null`), autor ausente y configuración no acreditada. `--source-ref SHA` repite esos contratos contra el script histórico de Git. Esta protección de tooling no cambia la persistencia del panel móvil ni certifica los roles del servidor real.

Port de mensajes PR44: el CLI distingue rama candidata, revisión, posible porte y entrega acreditada. Una lista de aprobaciones no acredita el diff completo ni las superficies requeridas. El mismo guardián añade nueve casos de salida textual con ramas/tandas y transporte simulados, conservando las reglas reales de actor, huella y entrega: con/sin rama, lista aprobada, APK/Edge pendientes, rechazo propio frente a OK ajeno, identidad ambigua y lista vacía. `--source-ref SHA` también aplica esos oráculos de texto; una fuente histórica con promesas de publicación debe fallarlos. [Alcance y verificaciones pendientes](briefs/tooling44-cli-candidatas-local26.md).

`scripts/beta-sources.json` declara fuentes y bloques inequívocos por tanda/superficie; `beta-revisions.mjs` normaliza CRLF y genera SHA-256. Una tanda moderna sin alcance o bloque activo ausente/ambiguo aborta build. No hay fallback global ni recibo de Android/Edge a partir de Git. `beta-delivery.json` acredita web ensamblada y sourceSha real en CI (null local). Los alcances no son un análisis automático de dependencias: deben auditarse al cambiar lectores o helpers.

`betaHuella` combina guion y código; `betaVerdictFor` comparte reglas entre panel y listo. Última decisión rechazada/retirada prevalece, historial conserva decisiones anteriores, desde solo hereda código/guion iguales auditados. En75 tres revisiones seguían idénticas; cuatro widgets cambiaban realmente en web por Inicio73, sin cambios Android/Edge ni referencia histórica repinada. En78 la guardia de nómina cambia también el importador de TR: ayuda/arranque mantienen su OK y TR/cuatro widgets requieren nueva revisión. Aprobación y entrega exacta son distintas; sin recibo de una superficie requerida se conserva pendiente. El APK51 es legado y no acredita widget52.

`tests/beta-veredictos.test.mjs` y `tests/beta-sources.test.mjs` están en run-tests; los scripts nuevos en CORE. El CLI se ejecuta con partes sintéticos y recibos ausentes. Mutantes legacy-id/drop-code/discard-rejection/local-override/ignore-receipts deben fallar. Los digests de Inicio, identidad/vínculo de Recibos y presentación en Plan cambian con una mutación relevante. `e2e/revisar-beta.spec.mjs` abre DOM real en es/en/ca: en78 hereda dos OK, exige puntos nuevos en TR y cuatro widgets y conserva el historial almacenado; prueba rechazo/retirada y fallo remoto. CI36806617191 detectó cuatro expectativas antiguas de TR, corregidas sin cambiar la app. Chromium local solo con lease canónico del coordinador.

## Ampliación auditada de cobertura (panel75)

`beta-source-code.mjs` delimita declaraciones con vm.Script y contempla funciones, const/flechas, datos de nivel superior y sus dependencias transitivas de lógica00/01/08. Ignora comentarios, textos, regex y propiedades; distingue lecturas en ternarios y recoge varias variables de una declaración. Una plantilla interpolada no admitida aborta. Los guardianes mutan cuerpos y valores de cada dependencia; una ancla que desaparece debe abortar build. Se incluyen zona horaria/cachés de mes, REC_GRACE, categorías/reglas, CONFIG, lápidas, divisa y formato numérico. Solo datos de textos/idiomas se excluyen con motivo explícito en benignData; benignCalls conserva sus excepciones de traducción/transporte/telemetría. El recorrido de identificadores es conservador y no es un análisis general de llamadas dinámicas, aliases/métodos o variables de otros módulos; los alcances requieren revisión al editar lectores.

TR y ayuda conservan fuente idéntica tras ampliar cobertura; sus hashes ampliados se calculan desde03569d63056abf0e8c7cfb471b6ce7e7b43aa182. Arranque se compara desdeac1176f340c1d68cc20dab11b9ed9f162d3d20c5. `auditoria.ampliada` identifica ese commit, huella original y digest de las superficies ampliadas. El builder verifica identidad del commit y correspondencia con codigoDesde/revisionesDesde originales, conserva esos datos en referenciaAnterior y compara con el digest histórico ampliado. src conserva intactas las siete referencias originales; un helper nuevo que difiere del commit histórico exige revisión nueva, aunque versión y guion sean iguales. No se pincha el baseline a HEAD. El builder vuelve a leer Git histórico y calcula el digest del descriptor almacenado en auditoria.ampliada.scope: rechaza incluso metadata forjada de forma coherente con un helper de HEAD. Si falta el commit/archivo histórico, aborta; Tests descarga fetch-depth:0. Una ampliación futura conserva el descriptor anterior hasta que se audita otro desde el mismo commit.

`beta-sources` añade guardianes de fuente histórica inválida, pin HEAD/SHA ajeno, digest incoherente, helper TR mutado frente a su referencia y léxico con definiciones ficticias en comentarios. La guardia se ejecuta en run-tests y el helper está en CORE. Las menciones migrate()/buildEmpty() de01:3436-3437 son comentarios dentro del alcance de Inicio y no se tratan como llamadas.

La fixture «un fallo en una tanda no bloquea las otras» retrasa 250ms su doble de producción y espera toHaveCount(2): el primer render aún muestra la ronda real antes del efecto asíncrono (CI36804139697 recibía11 al leer count inmediatamente). Se conserva la aserción de dos tandas, sin modificar la app ni aceptar la ronda extra.

### Panel76: entrega selectiva y motivos

`beta-tandas-vacias` protege entrega exacta con versión de producción menor, deduplicación antes de retirar y límites404/APK/Edge. `revisar-beta` reproduce los siete IDs reales, conserva aprobaciones sintéticas idénticas y verifica explicación visible es/en/ca aun plegada; tras respuesta asíncrona de producción67 con recibos exactos quedan solo Panel, Recibos e Inicio no acreditados. El fixture fija el idioma en estado: cambiar solo `CURLANG` se perdía al repintar App. Historial no acredita entrega; los recibos del test enumeran solo los siete IDs.

DOM final local55/55 PASS31,8s,0skip/0flaky. A/B75:1.278.280 /347.946 B frente a76.1 sellada1.279.388 /348.256 B (minificado/gzip9). Los topes mínimos1250/341 KiB dejan612/928 B; no se añaden dependencias ni se recorta validación. Últimos veredictos remotos y entrega Edge requieren acceso independiente: la simulación no los acredita. [Acta](briefs/ops-0110-panel-entrega.md).

INC-2909-03, candidata: `tests/retirada-bancaria.test.mjs` ejecuta ACK/CAS/identidad, recarga,
doble importación y pulls anteriores/posteriores; `e2e/retirada-bancaria.spec.mjs` abre la ficha real
en es/en/ca, cancela/confirma, prueba errores y comprueba otro almacenamiento tras sync a demanda.
Registrados en runner/mapa de Gastos. Las respuestas cloud son sintéticas; no prueban RLS real ni
suma de efectivo compartida. [Estado de candidata](briefs/inc-2909-03-retirada-caixa.md).

## Persistencia entre entregas (candidata81)

La identidad web por unidades evita reabrir una tanda por una declaración vecina, otro método cloud o descriptores duplicados/reanclados. Cloud mantiene initializer con efectos y helpers privados alcanzados; los métodos seleccionados, cierre transitivo, literales, ASI y CSS siguen vigilados. El Listener TR excluye solo el ACK mensual de widget y Widget mantiene los cinco Java completos. Los negativos ajenos y positivos de initializer/helper/método/nativo viven en beta-sources, registrado en run-tests.

La compatibilidad recalcula el alcance actual sobre fuentes Git fijas75→80 y exige igualdad de todas las superficies y del guion. Nunca hereda por id ni acepta aliases manuales.79/78 son candidatos, no entregas servidas; Nómina79/80 equivalentes,78 distinto por cambios de fusión/timestamp. Los veredictos más recientes, incluido null/revoked/rejected, prevalecen sin depender de marcas auxiliares. Recibos equivalentes requieren esta misma prueba, y el mínimo de APK sigue obligatorio.

revisar-beta añade nueve DOM es/en/ca: A aprobada, compilación B ajena, reload/arranque frío, textos repetidos, marcas borradas, petición de notas abortada, rechazo/retirada posterior, cambio financiero real y reset con comentarios. Los hashes proceden de dos fuentes modificadas, no de códigos sintéticos igualados a mano. El Service Worker se bloquea solo en estos fixtures para no reemplazar la compilación B simulada con el HTML original. El mismo spec permanece en CROSSCUTTING; Chromium local requiere lease canónico.

Cierre conservador81: alias, destructuring, callback u opcional de this/nombre del objeto abortan antes de generar recibos; this._evSent/_evN continúan admitidos. Getter/spread no delimitables también abortan. Las declaraciones de función privadas sin uso, incluido return de objeto y parámetros destructurados, no reabren; las usadas y sus métodos transitivos sí. El ACK excluido enTR debe continuar cubierto por Widget completo. El guion Panel76 vive ahora una vez en81 con historial76; notas-sin-duplicados conserva su guarda y el contador histórico13 usa el snapshot fijo955.

El catálogo del fixture lleva el SHA-256 real de cada compilación aislada. Los casos sin red prueban también respuesta HTTP correcta con catálogo viejo tras REC_GRACE3→4 y sufijo2.1→2.2: cero tandas, mensaje sin confirmar, ningún envelope nuevo guardado e historial intacto. release-notes-max comprueba que el sello del HTML coincide con el JSON generado. Evaluación dinámica (eval/Function/constructor), también desde helpers privados o el initializer, aborta la delimitación conservadora.

Sin WebCrypto no se acepta descarga ni se rescata una caché previamente verificada; el guardián del loader comprueba ambos caminos.

El último cierre añade cuota simulada para dos cachés antiguas: purga previa, una sola nueva y claves de dinero/veredictos intactas. Los casos es/en/ca sin red prueban reintento visible de Novedades y Panel sin recargar, recepción del catálogo válido y una sola caché.

Corrección de fixtures tras CI36885083225 (fuente9a6): inicio-offline descarga un catálogo sintético con SHA-256 real, exige el envelope escrito por la app y verifica su rescate sin red. Una cabeza `_rnHead_` sin verificar y otra compilación de la misma base deben quedar sin confirmar. seedImplicitChecklist conserva el catálogo real mixto; aislarlo ocultaba la regresión detectada en450. Los contratos y DOM exigen la checklist actual junto a las dieciséis tandas modernas con y sin producción; tandas:[] no crea una revisión. Las tandas modernas mantienen sus casos de huella/índice y rechazo/retirada posterior. La entrega en es/en/ca acredita únicamente las siete tandas antiguas y exige que sigan visibles las nueve posteriores, con IDs exactos y Panel82 único; no se reduce un contador para ocultar una tanda.

INC-0210-01: debt-payment-state ejecuta cargo vinculado previo al vencimiento, dos préstamos, identidad ambigua, feed PDNG/BOOK, lápidas y frontera de mes sin mutar el saldo. plan-cuota-contabilizada abre Gastos/Inicio/Plan en es/en/ca, comprueba el pendiente y total, recarga, otra deuda y cargos ambiguos. Ambos están en runner/mapa; las fixtures usan datos sintéticos y no acreditan aprobación financiera en el móvil.


INC-0210-03: gastos-periodo está en steps; gastos-periodo-categorias.spec.mjs en el mapa de Gastos. Motor usa ventanas explícitas y conserva llamadas sin ventana; DOM es/en/ca abre mes pasado, rango con calendario real, mes, ciclo y tres meses/todo. Datos sintéticos, sin afirmar aceptación móvil.

Candidata84: cinco DOM de Gastos y siete del panel real pasan; la checklist mixta conserva17 IDs modernos,18 con la cabeza implícita sintética, sin ocultar el catálogo. Entrega exacta conserva10 posteriores tras acreditar las7 antiguas. El fixture de entrega espera a que termine la consulta inicial y aborta Pages externo: un recibo sintético no debe competir con una respuesta real.

## INC-0310-01: borrar regla de Meta

`reserva-dinero` (runner existente) verifica liberación selectiva del presupuesto, aportaciones/manual intactas, identidad única de nómina, varias reglas, céntimos, historial y serialización. `metas-borrar-regla.spec.mjs` abre UI real en es/en/ca y modos bruto/neto: alta y aplicación, cancelar/confirmar, varias reglas, sin ejecución, borrado offline, recarga y segundo cliente con pull sintético. Mapeado a Metas, motor, Inicio y Gastos; ejecución local requiere lease expresa. `presupuesto-servidor` compara los lectores reales con los asientos de liberación sin despliegue Edge. [Acta y límites](briefs/inc-0310-01-meta-regla.md).

El motor añade reaparición de la misma configuración, liberación parcial e identidades duplicadas/desconocidas: quince contratos. El segundo cliente DOM recibe explícitamente el log actualizado con las dos reglas anteriores y las borra por UI sin añadir otra liberación. Se espera que las reglas y el log lleguen al guardado diferido antes de capturar esa configuración; exigir dos filas en el segundo cliente evita una falsa prueba con configuración vacía. No demuestra una causa de sync familiar.

La confirmación cuenta con tres rangos i18n propios y acotados: `rr_delete`, `rr_delete_q`, `rr_delete_sub` en es/en/ca. `beta-sources` ejecuta nueve mutantes explícitos y comprueba que los textos ajenos de creación no invalidan esta tanda; el modo diagnóstico `--meta-dialog-only` conserva el mismo test registrado. El DOM de borrar compara título y explicación completos contra literales independientes en los tres idiomas, tanto al cancelar como al confirmar.

La unión sobre beta86 conserva los veinte alcances previos y añade Metas87: las siete entregas antiguas dejan catorce tandas pendientes; el catálogo mixto incluye veintiuna modernas más una implícita. La prueba de entrega espera la consulta de producción previa del panel de novedades antes de sembrar recibos sintéticos, para evitar que su respuesta pendiente los sobrescriba.


Integración88 sobre039d incorpora motor movilidad45, ingest-handler y DOM9 es/en/ca; runner y CROSSCUTTING registrados. Revalidar alcance transitivo actual, Gasolina40, BOOK85, categoría86, Metas87 y catálogo mixto22. Aquel «pendiente» es histórico: la integración se entregó después en beta como 4.26.88.1 (merge `ba206`), con 722 funcionales, 3 flaky recuperados al reintento, 1 omitida, 7 de rendimiento y 4 archivos Deno.

Brókers89: broker-sync-outcomes.test.mjs, registrado en run-tests, ejecuta runBrokerSync real con transportes ficticios: proveedor único, ambos, fallos parciales/estado/caducidad, throttle, ocupación y ausencia de enlaces. sync-resumen.spec.mjs abre Cartera y el resumen real en es/en/ca; conserva el caso bancario mixto y comprueba identidad de cada fila y ausencia de sync TR al abrir. No prueba cuentas reales.

El 429 en las fichas de bróker (s24, 13/12): `e2e/broker-429.spec.mjs` simula el freno del servidor al conectar y al sincronizar MyInvestor y Kraken: la ficha dice que esperes, sigue conectada y no cambia ni una cifra.

Falsa caducidad (13/10): `tests/myinvestor-sync-outcomes.test.mjs` ejecuta el handler real de `myinvestor-sync` con MyInvestor y BD sintéticos y fija qué se escribe en `myinvestor_links`: solo el refresco rechazado (400/401) o la falta de token de refresco dejan `expired`; 403/429/5xx, 200 sin token y red caída responden `softFail` sin tocar el enlace. También fija el 401 que persiste tras un refresco aceptado (dos avisos y a la tercera caduca, con el limitador sintético), los tokens rotados que no se guardan, el rechazo por carrera con el keepalive y el 401 en el detalle de una cuenta. `tests/myinvestor-keepalive.test.mjs` ejecuta el handler real del cron con una BD que filtra de verdad: guarda lo renovado, caduca solo con 400/401 y no pisa un refresco que el sync acaba de rotar. La regla vive en `_shared/myinvestor.ts` y la cubre `supabase/functions/_shared/myinvestor.test.ts` (Deno). En Open Banking, `bank-sync-paging` y `_shared/enablebanking.test.ts` (Deno) fijan que `EXPIRED_SESSION`, `CLOSED_SESSION` y `REVOKED_SESSION` caducan el banco con cualquier HTTP, y que un 401 sin código de cierre pregunta una vez por la sesión: caduca si no está `AUTHORIZED`, y si vive o no hay respuesta clara conserva el enlace y deja un `app_events` con códigos de lista cerrada. Respuestas sintéticas: nada se ha probado contra los proveedores.

Gastos90: gastos-periodo-categorias.spec.mjs conserva el mapa existente y comprueba ausencia de presupuesto/restante/aviso y ancho completo en Mes pasado/Rango/3meses/Todo, es/en/ca, y regreso al límite/progreso de mes/ciclo. Fixtures sintéticos. El «DOM pendiente» de la candidata quedó resuelto antes de integrar (ver el corte siguiente).

Corte de resultados 4/10 (cada ejecución acredita su SHA y nada más): **Brókers89** — CI de la fuente [37149680919](https://github.com/JuanjoAvila/Aely/actions/runs/37149680919) sin flaky (746 funcionales, 1 captura opcional omitida, 7 de rendimiento, 4 archivos Deno); su publicación [37154017094](https://github.com/JuanjoAvila/Aely/actions/runs/37154017094) pasó con 745 y **1 flaky** recuperado al reintento, y repetir después el test original en verde no borra ese flaky. **Gastos90** — CI de la fuente [37151630719](https://github.com/JuanjoAvila/Aely/actions/runs/37151630719) con 743 y **3 flaky** recuperados (los tres originales repetidos en verde, que tampoco los borra); su publicación [37158585994](https://github.com/JuanjoAvila/Aely/actions/runs/37158585994) sin flaky: 746 funcionales, 1 omitida, 7 de rendimiento, 4 archivos Deno. **PR117** (guardia `i18n-categorias`) — CI [37164666468](https://github.com/JuanjoAvila/Aely/actions/runs/37164666468) sin flaky, con la misma composición, y su publicación [37168006229](https://github.com/JuanjoAvila/Aely/actions/runs/37168006229) igual: 746 funcionales, 1 omitida, 7 de rendimiento y 4 archivos Deno, sin flaky; sirve la beta 4.26.90.2. Límites reales en local: la suite Node sale con código 1 solo por `memoria-espejo`, y Deno no está instalado, así que los tests Deno los acredita únicamente la CI. Ninguna de estas ejecuciones es una aceptación en el móvil.

Las pruebas históricas del panel beta ysu ronda offline bloquean consultas a la producción real antes del arranque. Cada escenario fija versión/recibos sintéticos; una publicación externa no debe retirar sus tandas ni cambiar aprobaciones durante la aserción. Las pruebas de sincronización comprueban el proveedor que respondió, además de las cifras visibles.

- **`tests/supabase-workflow.test.mjs`** — protege el único evento manual, función obligatoria por env, rechazo de entradas inválidas antes de SQL, despliegue de una sola función y migraciones opt-in. Ejecuta los bloques Bash reales con CLI simulado; no usa red ni credenciales. Windows requiere Git Bash (se descubre desde Git; también `BASH_PATH`); Linux usa `bash`. Registrado en `npm test`.


Desde el 28/9, el dueño autoriza que cada chat nuevo compruebe estos veredictos y publique de
forma autónoma **solo** las tandas aprobadas, después de preparar y verificar la candidata exacta.
El proceso está en [PROMPT-FLUJO-CONTINUO.md](PROMPT-FLUJO-CONTINUO.md). Una tanda sin veredicto
identificable o con validación por pago real pendiente continúa en beta.


FAB INC-2709-13: `botnav-fab-recorte` (transversal) cubre seis combinaciones Green0/Cyber34 y movimiento normal/app/sistema. Primera captura pausada solo mide contorno; segunda ocultación sin pausa/finish acredita final natural; reveal se registra en primer rAF y cancelación CSS exige intervalo <550ms. `botnav-esconder` conserva gestos y touchcancel del controlador. PNG helpers permanentes en e2e/helpers, sin guiones de captura desechables. Chromium sintético no acredita ola Android ni fluidez.
Uso prolongado (INC-2709-09): `e2e/rendimiento-sostenido.spec.mjs` está en CROSSCUTTING y se ejecuta en serie como rendimiento. La candidata `lifecycle-network-v3` añade offline real del contexto Chromium, visibilidad controlada del fixture y observaciones por acción. Es investigación, sin arreglo acreditado: [guion v3 y bloqueo de ejecución](briefs/inc-2709-09-lifecycle-network-v3.md). Las series históricas v1/v2 conservan sus guiones exactos y no se atribuyen a v3.

Gastos mensual: `gastos-mes-madrid.test.mjs` verifica límites Madrid en cuatro zonas; `gastos-mes-madrid.spec.mjs` verifica DOM es/en/ca en UTC/Madrid, cambio de mes/año/CET/CEST y cifras2300/500/2900 en resumen, categorías y lista;12casos de memo con la pantalla abierta cruzan el mes/año de Madrid sin editar gastos. Registrados en runner y mapa de Gastos.

Reentrada por sesión: `tests/appstate-listener-cleanup.test.mjs` ejecuta el efecto real con transporte sintético (Promise inmediata/tardía, handle síncrono, errores y callback retirado); `e2e/lifecycle-listeners.spec.mjs` está en CROSSCUTTING y cuenta listeners tras cambios sintéticos de uid. No hay operaciones bancarias ni usuarios reales; no acredita resolución global del lag.

Aviso nativo por sesión: `tests/banknotif-listener-cleanup.test.mjs`, registrado en `scripts/run-tests.mjs`, ejecuta el efecto real y su contraprueba con altas diferidas, errores y callbacks retirados. `e2e/lifecycle-listeners.spec.mjs` (CROSSCUTTING) añade seis cambios de uid antes de resolver los handles y un control positivo del callback activo; sustituye la programación por un contador, sin operaciones bancarias. INC-2709-09 sigue abierto.

`tests/auth-disposal.test.mjs` ejecuta el método y efecto exactos con transporte sintético: disposición, callbacks/promesas/timer/idle tardíos, controles activos y contraprueba77b7. `e2e/auth-disposal.spec.mjs`, transversal, monta y desmonta ese efecto con React/ReactDOM reales del shell en DOM aislado; incluye el rojo anterior. Sin red ni cuentas reales.

`tests/auth-disposal-fit.test.mjs` compara la representación compacta102 conad3a92ad: retornos, receiver de unsubscribe, excepciones diferidas, mcBootReady real con fallos internos, trazas y dependencias mutadas7/9. Es prueba focal; no sustituye CI completa ni DOM.

## Recientes de Inicio · candidata106

`e2e/dashboard-memo-profile.spec.mjs` compara el callback de React real con el baseline original en HTML local:3000/5200 filas, CPU×6, invalidaciones y guard bancario. Cuatro casos seriales de rendimiento; informes completos en logs sintéticos. `tests/dashboard-memo-instrument.test.mjs` verifica anclas/parsing sin navegador. DOM/CI pendientes.
## Gráfica de Inicio109 · contrato histórico rechazado, sustituido por113

`inicio-grafica-significado.spec.mjs`, mapeado a Inicio, abre la pantalla real con datos sintéticos: ausencia de cifras, un número guardado, cero del alta, semilla, patrimonio negativo, cifras iguales y moneda USD. La matriz es/en/ca de vacío y serie a360px comprueba texto visible, exposición accesible, ausencia de recorte y saldo guardado. La serie principal también comprueba conservación de cuentas, inversiones, bienes, deudas e histórico tras ir a Plan y volver. `pulido-vacios` conserva ausencia de SVG y pastilla de cero y ahora exige una explicación sin promesa de histórico fechado.

La nota exige moneda EUR, escala relativa mínimo/máximo sin base cero y ausencia de ganancia acreditada. `beta-sources` completo salió0, con mutantes de las tres traducciones y el dibujo y los33 descriptores anteriores íntegros. Ocho guards Node salieron0; `docs-frescura` postcommit109 salió0 y cerró su fallo histórico inicial. El presupuesto oficial vuelve a salir0 tras adoptar1291/352KiB expresamente autorizados; solo se repite ese guard y no se atribuye su resultado a la integración conjunta. DOM conjunto25/25 y seis casos idénticos rojos esperados en el public8dcc exacto, sin omisiones/retries/flaky; CI y aceptación móvil pendientes. [Plan y límites](briefs/pro-02-0810-chart-meaning.md).

Integración local26 de Navegación107, Metas108 e Inicio109: auditoría de identidades y comprobación de descarga conjunta en [el acta](briefs/integracion-local26-109.md). La CI y los resultados locales de las fuentes se distinguen de las pruebas del bundle unido y su entrega.

Uso prolongado (INC-2709-09): `e2e/rendimiento-sostenido.spec.mjs` está en CROSSCUTTING y se ejecuta en serie como rendimiento. La candidata `lifecycle-network-v3` añade offline real del contexto Chromium, visibilidad controlada del fixture y observaciones por acción. Es investigación, sin arreglo acreditado: [guion v3 y bloqueo de ejecución](briefs/inc-2709-09-lifecycle-network-v3.md). Las series históricas v1/v2 conservan sus guiones exactos y no se atribuyen a v3.

### Diagnóstico App/Dashboard y control positivo (histórico sustituido por memo106)

El antiguo `e2e/dashboard-react-profile.spec.mjs` (retirado) comparaba renders y cálculo de los tres recientes con una caché virtual en App real, CPU6 y datos sintéticos de 3000/5200 filas. Se ejecuta en el grupo serial de rendimiento; el mapa de Dashboard y el runner incluyen su guardián `tests/dashboard-profile-instrument.test.mjs`. Conserva medición natural, bloqueo deliberado y recuperación separados, y exige cero llamadas bancarias. Los informes completos salen por logs de CI. Véase `docs/briefs/inc-0710-dashboard-react-profile.md` para SHA, alcance y límites: no constituye arreglo del lag acumulativo ni prueba de memo106.


## Candidata selectiva99/100/101/102/106

Guardianes Node gastos-mes-madrid, appstate-listener-cleanup, banknotif-listener-cleanup, auth-disposal/fit y dashboard-memo-instrument registrados. DOM gastos-mes-madrid, lifecycle-listeners, auth-disposal y dashboard-memo-profile en mapa/transversales, perfil serial con CPU6. El perfil virtual anterior dashboard-react-profile y su instrumento/Node se sustituyen por la regresión A/B real de106. promocion-aprobadas106 verifica cinco identidades exactas y resto del runtime contra las fuentes fijas, historial main conservado y exclusión de Android/Edge. [Preparación y gates](briefs/promocion-aprobadas-local26.md).

`e2e/lifecycle-inflight.spec.mjs` (CROSSCUTTING) conserva dos contratos cortos de
lifecycle con un pull retenido antes de entregar las filas al callsite. Hidden/offline
provoca un rechazo explícito del doble; online/reentrada recupera el mismo payload.
El éxito y el rechazo antiguos deben drenar sin cambiar bytes del estado/gastos ni
escrituras posteriores al pull recuperado, sin rechazo no manejado ni banco automático.
Los readbacks y resolvers establecen el orden; no impone un máximo global de concurrencia.
Es cobertura sintética de integración, no cancelación de sockets, suspensión del SO,
reproducción del lag ni mejora de rendimiento. La fuente183 tiene CI37810907496 SUCCESS; este port sobre main106 necesita su propia CI exacta antes de integrar.

## Selección web111: Bienes y gráfica de Inicio

`e2e/cartera-bienes-completo.spec.mjs` protege alta vacía, validación, edición, borrado confirmado/cancelado, cero, recarga y conservación de los demás datos. `e2e/cartera-bienes-toque.spec.mjs` comprueba abrir y cancelar por toque/teclado en es/en/ca y letra normal/grande. Ambos están en E2E_MAP para07 y14. `e2e/inicio-grafica-significado.spec.mjs`, registrado para03, protege el dibujo original, moneda, histórico y total desconocido. Son datos sintéticos; no sustituyen la aceptación móvil. Suite completa y CI pendientes de ejecución sobre el SHA del PR.

Inicio PR204, revisión119: inicio-v42 prueba manual real, deuda/intereses, bienes y aportaciones, unión400/30, nube acotada y nueve mutantes monetarios. La segunda revisión añade alta del formulario frente a montaje/pull, bienes legados constantes, banco→manual con escalones, deuda sin plazo y callback tardío sin sesión. Los e2e ya registrados protegen scroll vertical, cobertura por cuenta, mes natural/último día y ancho de Inversiones. La focal nueva de Inicio es serial; Claude asume funcional completa y rendimiento limpio en integración. Se conservan los rojos y A/B anteriores. [Ronda anterior](briefs/inicio-revision-nogo-20261012.md) · [segunda revisión](briefs/inicio-ronda3-bienes-20261012.md).

Revisión B PR226: lifecycle.test.ts comparte SDK real y REST estricto con carreras ante
connect/callback: sin cuentas, acuse, ancla null y ambos cursores legacy. Prueba usuario ajeno
primero, logger exacto, DELETE concurrente y timeout real8s; todas las salidas son simuladas.
Node cubre además cambios independientes de sesión/emisión en DELETE. No se consulta el backend.

### Revisión PR223 y focal remota manual

tests/helpers/bank-download-fixture.mjs comparte el handler, el updater y sus respuestas
sintéticas con Node y e2e. El spec de descarga incompleta tiene24 casos, también límites con
acuse sin id entre pulsaciones. test.yml conserva la suite completa y agrega focal_spec opcional
(ruta e2e/*.spec.mjs validada): job focal independiente,1worker/0retries, JSON como artefacto.
Su pase no convierte un rojo de la suite completa en verde ni acredita móvil/despliegue.

Integración 4.26.127 (14/10): `tests/beta-sources.test.mjs` gana `Catálogo127`, que lee el catálogo de la producción 4.26.126 (`f76b55b1`) como base inmutable y fija en lista cerrada el descriptor nuevo `bancos-reconexion-revoca` (web y seis superficies Edge), las seis huellas que se mueven y por qué, y nueve mutantes (tres de cliente y seis de servidor) que reabren la tanda. `Promoción126` pasa a leer `f76b55b1` en vez del árbol vivo. Los hashes del registro de `auth-disposal` y `auth-disposal-fit` se renuevan. Las pruebas de las tres ramas (`myinvestor-sync-outcomes`, `myinvestor-keepalive`, `bank-revoke-callback-race`, `bank-download-incomplete` y los Deno de `enablebanking`, `myinvestor` y `bank-disconnect/lifecycle`) ya estaban registradas por sus ramas.

Integración 4.26.128 (14/10): `tests/beta-sources.test.mjs` gana `Catálogo128`, que lee el catálogo de la beta 127 publicada (`ebc0c5b1`) como base y fija el descriptor nuevo `inicio-mes-pasado-mismo-dia` (el mismo alcance web que `inicio-patrimonio-flujos`, que gana `netWorthMonthsBack` y `NW_MONTHS`), las dos huellas que se mueven (`inicio-patrimonio-flujos` e `inicio-grafica-vuelve`, y por qué unidades), que el servidor y la tanda de bancos de la 127 no cambian, que el panel enseña dos tandas y diez mutantes que reabren la nueva. `Catálogo127` pasa a leer `ebc0c5b1` en vez del árbol vivo, `PERSIST91` cuenta 31 tandas con el bloque del guardado y los hashes del registro de `auth-disposal` y `auth-disposal-fit` se renuevan.


OPS-07 reservas de PR241 (17/10): el handler real en `tests/myinvestor-keepalive.test.mjs`
fija el límite de éxitos por usuario/hora sin frenar renovaciones ni ocultar otros errores,
los once códigos cerrados y el booleano de refresco en respuesta, un único reintento de
guardado con la guarda original y un timeout de 10 segundos que cubre cabeceras y cuerpo.
El reloj del timeout se acelera en el doble; el aborto usa AbortController real y un
watchdog independiente evita que una regresión cuelgue la prueba. Cubre limpieza de relojes,
excepciones, dos fallos sin tercer intento, cero filas y reconexión entre intentos.
Se conservan los 39 casos anteriores y se añaden 16: 55 verdes; cinco fallos causales
previos sobre e1395bd5 y un sexto al detectar que el límite403 ocultaba un fallo de lectura
del cuerpo. Nueve mutaciones detectadas en la revisión anterior. El test ya está registrado en el runner.
La segunda revisión añade cinco casos (60 en total): recuperación `ok → 500 → ok`
en la misma hora, cambios de presencia de cada campo del refresco y de ambos, repetición
estable y recuperación de campos. El historial sintético ordena y limita realmente,
incluido el desempate por `id`. Sobre4ab42731 esas cuatro secuencias fallan; el quinto
caso caracteriza el UPDATE aplicado con respuesta perdida que termina en `raced`.
Este último es una ambigüedad documentada, no un fallo corregido ni prueba de otro escritor.
Tres mutaciones nuevas detectadas: volver al límite anterior, comparar solo el código
y eliminar el desempate por identificador. Las nueve anteriores conservan su evidencia
sobre4ab42731 y no se suman como nuevas ni se declaran repetidas en esta revisión.
Son dobles locales, sin bancos ni SQL vivos; no acreditan CI general, integración ni despliegue.


## OPS-08 — guardas de rotación MyInvestor

`myinvestor-token-race.test.ts` está registrado en el runner junto a `myinvestor-counter.test.ts`. Ambos leen únicamente fuentes bajo `supabase/functions`, sin permisos de red ni entorno: `deno test --node-modules-dir=none --allow-read=supabase/functions supabase/functions/_shared/myinvestor-token-race.test.ts supabase/functions/_shared/myinvestor-counter.test.ts`. El primero ejecuta handlers/helper reales, simulando Supabase, cifrado y proveedor; cubre ambos intercalados, reconexión, rechazo, refresh ausente en respuesta, acuse perdido, error de lectura, cero filas y recifrado legacy. Los Node de keepalive/sync cargan el helper real, sin sustituir su decisión. Mutaciones focales y límites en el [brief](briefs/ops08-refresh-cas.md).


## FIN17: revisión F1–F5

`fin17-confirmed-absorptions.test.mjs` cubre unión sobre1000, expulsión estricta>90d, aviso local, pack y colisiones forzadas, CAS, SIGNED_OUT con guardado posterior y conflicto de Metas beta141. M9/M11/M12 reconstruidos tienen ejecuciones causales independientes. El spec homónimo abre Gastos, reabre la aplicación, verifica avisos es/en/ca, consumo por incidencia y limpieza tras SIGNED_OUT. Datos/SDK sintéticos, sin aceptación móvil ni despliegue. [Mediciones y alcance](briefs/fin17-confirmed-absorptions-20261018.md).

## UX-17 Gastos v5 · tanda 1 (20/10/2026)

`tests/gastos-v5-cifra.test.mjs` (en `steps`) comprueba por dos vías que la suma por días de la cifra viva (`gastosCifraDias`, que usa la misma regla fila a fila que `monthBudgetStats` vía `budgetRowSigned`) da el mismo gastado que el mes de `monthBudgetStats` y que la tarjeta de Inicio, el acumulado hasta un día sin cruzar meses, qué meses cubre el histórico entero y el neto de Mi ciclo. `e2e/gastos-v5.spec.mjs` (en el mapa de Gastos) abre la pantalla: cifra de arriba = Inicio, acumulado al bajar, mes cerrado sin margen contra el límite de hoy, salto por la fila de meses, filas grises de recibos y cuotas (no suman, se despliegan, abren su ficha y «Abrir en Plan» lleva a su segmento), que reagrupar no pierde filas y que Mi ciclo sigue elegible con la cifra de Inicio. Las specs que leían la tarjeta resumen o los botones de periodo usan ahora las ayudas de `e2e/fixtures.mjs` (`gastosCifra`, `gastosEstado`, `gastosPeriodo`, `gastosBajaAlDia`, `gastosBajaAlMes`, `gastosGrisFila`).

Tanda 2 (secciones): `e2e/gastos-v5-secciones.spec.mjs` (en el mapa de Gastos y de `02-ui-shared.js`, donde vive `useTironSeccion`, el tirón que comparten Plan y Gastos) abre la pantalla y comprueba los tres iconos con su pestaña activa y el globito de las suscripciones por revisar; que en Mi ciclo entre la cabecera y la lista solo está el buscador (la ayuda de Mi ciclo y las fechas del Rango viven en Filtros → Periodo, «Actualizar gastos» al pie de la lista); el tirón arriba del todo Movimientos → Categorías → Suscripciones → Movimientos con UN toque de vibración por cambio (doble del motor que apunta las llamadas) y que a mitad de lista es scroll normal; que Categorías enseña el desglose de antes, ya sin la barra del presupuesto (quitada el 26/10/2026), y que mantener pulsada una categoría abre su límite; Suscripciones como estaban y vacía («Todo en orden»); y que al volver por la barra sigue la sección que se dejó. `e2e/gastos-seccion-queda.spec.mjs` (23/12/2026) lo prueba a fondo: ida y vuelta por la barra y deslizando a Inicio, Plan y Cartera, con el calendario en su mes, y las once puertas que vienen a ver movimientos, cada una desde el calendario y desde Categorías; una puerta nueva hacia Gastos se apunta en su lista `PUERTAS`. Las specs que miraban el desglose o las suscripciones encima de la lista cambian de sección con `gastosSeccion`; la hoja de Filtros se abre y cierra con `gastosAbreFiltros`/`gastosCierraFiltros`. También que una categoría con un id que ya no existe se junte con «Otros» en una sola fila y que la suma de las filas cuadre con la cifra de la cabecera (antes salían dos filas «Otros»).

Tanda 3 (categorías → filtro): `e2e/gastos-v5-filtro.spec.mjs` (en el mapa de Gastos) abre la pantalla y comprueba que tocar una categoría en Categorías lleva a Movimientos filtrado por ella y por su mes, con la píldora de su color; que la cifra es la de su fila en Categorías (misma regla del desglose), que los totales del día la suman y que bajando dice lo de la categoría hasta el día de arriba; que el cargo de un recibo no sale con el filtro; que la línea compara con la misma categoría el mes anterior (hasta el mismo día en el mes en curso, solo si el histórico cubre ese mes entero); que la fila de meses está siempre en Categorías y con filtro y cambia de mes sin soltar la categoría (en un mes cerrado, sin límite ni barra del presupuesto); que la píldora, cambiar de sección y salir de Gastos quitan el filtro; que el límite se pone manteniendo pulsada la categoría (un toque de vibración, no filtra; con el dedo, la hoja no se cierra al soltar y arrastrar no la abre) y se quita desde el chip junto a la píldora, que dice lo que queda, sin mover el presupuesto general; y Mi ciclo sin fila de meses. `gastosPulsaLarga` (fixtures) mantiene pulsado con punteros; las specs que ponían límite tocando la categoría la mantienen pulsada.

Tanda 5 (hoja de Filtros): `e2e/gastos-v5-filtros.spec.mjs` (en el mapa de Gastos) abre la hoja y comprueba los cuatro apartados en orden (Periodo · Qué contar · Bancos · Categorías), «Restablecer» arriba y un único botón «Ver N movimientos» cuyo N es el de la lista entera (se cuenta bajando hasta «Hasta aquí», porque la lista pinta de 12 en 12); los bancos de gasto diario marcados con ✓ al entrar y «Todos los bancos» como ampliación; los tres cajones de «Qué contar» sin chip «Todo»; las cinco categorías más usadas y «Las N», con la marcada desde la cuadrícula a la vista al plegarla; y que «Restablecer» devuelve periodo, bancos y cajones de entrada. `gastos-diario-filtro`, `gastos-periodo-categorias`, `gastos-v5-secciones`, `retirada-bancaria` (relee la nube volviendo a la app) y `rendimiento` (la hora se lee en Filtros) adaptados sin quitar aserciones.

Tanda 6 (25/10, cuatro reportes del dueño): `e2e/gastos-v5-ciclos.spec.mjs` (en el mapa de Gastos y en el de `02-ui-shared.js`) comprueba que al final de Movimientos no queda pantalla vacía bajo «Hasta aquí» (ya no hay `.gx-pie`) y que con todo bajado la cabecera habla del último día; que Mi ciclo tiene su fila de ciclos fija y marcada, que cambiar a un ciclo pasado cambia lista, cifra (sin límite) y desglose y que los totales de los días suman la cifra; que el tirón de sección funciona empezando debajo de una sección vacía (comprueba que el dedo aterriza en la página y no en la sección); que con un filtro de categoría de la hoja la cifra, su desglose y el total de cada día son los de lo filtrado (con una devolución); que mantener pulsada una categoría no deja empezar una selección ni abrir el menú contextual mientras el dedo sigue puesto (y que al soltar los campos vuelven a ser seleccionables); y que a 393 px nombre y categoría de cada fila van en una línea (enteros a tamaño normal; con la letra al 130 %, recortados con «…»). `gastos-periodo-categorias` cambia de contrato: con categoría o banco filtrados la cifra de Movimientos es la de lo filtrado, la de Categorías sigue siendo la del presupuesto y la búsqueda sola no cambia nada. `gastos-v5-filtros` pasa a exigir las cinco categorías de más gasto, iguales a las cinco primeras de Categorías. `gastosBajaAlDia` (fixtures) busca por bisección el scroll que pone el día en la cabecera cuando el día está al final de la lista (lee `data-gx-vista` de `.gx-head`).

Suscripciones, calendario (23/12/2026): `tests/calendario-subs.test.mjs` prueba las cuentas (qué sale, en qué día, qué suma, qué se une y qué se pregunta) y `e2e/gastos-calendario-subs.spec.mjs` la pantalla: cambiar de mes con flecha y con el dedo, la cifra de cada mes, tocar un día, la «i», las fichas, lo que escribe cada decisión y su Deshacer, ida y vuelta con Recibos, lo que viene en un recibo, «La pagas dos veces», «¿Es la misma?» y «reducir movimiento». `e2e/gastos-v5-subs.spec.mjs` se queda con lo que ya estaba guardado antes del calendario (bajas, descartes, recibos con el mismo nombre). `gastos-suscripciones-movil` mide a 320–414 px las filas y la ficha; `gastos-v5-secciones` descarta desde la ficha; `rendimiento-tabs` comprueba que la detección se adelanta. Al soltar la hoja se mide con el reloj de mentira de `e2e/helpers/dedo.mjs`: sigue a la velocidad del dedo, frena hasta posarse, no asoma tras el taco y un día tocado mientras vuelve no se pierde. Los cuadros reales no los mide ningún test: dependen de la gráfica del PC. `e2e/gastos-subs-hueco.spec.mjs` baja del todo con 0, 1 y 12 suscripciones, a 412 y 360 px, y comprueba que la página acaba donde acaba lo que hay; también en Deudas, Metas y Recibos. Y sigue por fotogramas el paso de un mes largo a uno corto: la página baja repartida en muchos cuadros, sin golpe ni rebote. `e2e/gastos-subs-tiron.spec.mjs` tira hacia abajo desde el calendario, un día, la cabecera y la lista, en el mes de hoy, uno pasado y uno futuro (con flecha y con el dedo), y comprueba que de lado solo se pasa de mes.

Logos de los cobros (24/12/2026): `tests/marcas-logos.test.mjs` prueba la tabla con nombres que engañan (una marca dentro de otra palabra, dos a la vez, pasarelas, palabras corrientes) y que cada logo tenga su trazo; `e2e/gastos-subs-logos.spec.mjs` mira en Suscripciones el logo, el icono o las iniciales de cada fila, la ficha, «Añadir una incluida» y el lienzo, y que sin la tabla la pantalla siga entera. `logos-inversiones --check` avisa si los trazos no son los de los paquetes.



## Apuntes del mes siguiente

`tests/inicio-mes-futuro.test.mjs`, registrado en steps, usa constantes independientes en céntimos y límites UTC de Madrid: otoño, cambio de año y primavera, en cuatro zonas de dispositivo. Cubre gasto, ingreso, reservas, futuro dentro del mismo mes, transición al siguiente, bruto/neto, categorías, fallback sin nómina y ciclo acreditado. Ejecuta el consumidor V2 y el handler legacy reales con todas las filas sintéticas sin prefiltrarlas en el test; las reservas futuras se prueban aparte para detectar el scope que antes devolvía null. Los probes `--case=client`, `fallback`, `cycle`, `server-money`, `server-reserve` y `legacy` permiten corridas dirigidas que abortan al primer fallo. `--mutant=client-window`, `server-window` y `legacy-window` restituyen la frontera sin tope en memoria, sin alterar fuentes.

`e2e/inicio-mes-futuro.spec.mjs`, en CROSSCUTTING, abre Inicio real y compara sus céntimos, el resumen de Gastos y el payload real del puente widget V2/legacy en Madrid y Los Ángeles para los tres cambios de calendario. El doble sustituye solo el transporte nativo; no acredita widget físico ni servidor desplegado. El modo neto conserva su contrato existente.

El handler legacy conserva las cifras ante entradas null en reservaLog, que el lector anterior ignoraba. `informe-mes` exige ahora agosto40 sin tope explícito y conserva el histórico40+99=139 sólo con una ventana explícita infinita; todas las aserciones de informe cerrado, tarjeta y dismiss permanecen.

## Vínculo bancario y saldo inmediato (25/10/2026)

`tests/fixed-ispaidin.test.mjs`, registrado en `steps`, carga los módulos fuente y reproduce deshacer/rehacer sin pull ni `planSyncDerived`. Contrasta saldo, pendiente y proyección en céntimos con una cuenta anclada; ejecuta también los callbacks reales de totals y recordatorios. Conserva BOOK y sus marcas/calendario anteriores (incluido alquiler750 sin día el2 de noviembre); cubre ob/ob-hist, veto, lápida, retirada, PDNG, duplicados, modelo/identidad, otros meses/años, marcas manuales y el calendario. Wallet/macrodroid/tr/manual y prueba expense sin fila local conservan su frontera visual.

`e2e/fixed-ispaidin.spec.mjs`, en el mapa de07, abre las fichas reales: saldo800,23 → deshacer842,60 → rehacer800,23; Plan pasa de42,37 pendientes a cero cargos pendientes. Se espían pull/derivación y se exige cero llamadas, cuentas/gastos intactos y ningún evento bancario futuro duplicado. Datos sintéticos, Chromium aislado; no acredita aceptación móvil.


## FIN-27 R2 · Saldo al migrar el mes del BOOK

`tests/fin27-balance-reanchor.test.mjs` está registrado en `steps`; el spec homónimo se registra
en el mapa de `08-motor-bank.js`. Comprueba el saldo que pinta la cuenta por separado de la
caja BOOK y la asignación mensual, con pull cloud entrante, rekey con banco fallido o puente TR,
replay, cero/negativo y sync posterior. El DOM usa el transporte/updater reales con datos
sintéticos y conserva el servidor simulado tras un UPDATE CAS y recarga. Pruebas dirigidas
CPU1, un worker y cero reintentos; no sustituye CI general ni aceptación móvil.
[Contrato y límites](briefs/fin27-book-charge-month.md).

## Regresión SEC02 F2 de ingest

Pruebas dirigidas sin red ni proyecto vivo:

```sh
deno test --cached-only --no-lock --no-prompt --fail-fast --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,INGEST_NATIVE_TWINS --config=supabase/functions/ingest/native-identity.deno.json --import-map=supabase/functions/ingest/native-identity.imports.json supabase/functions/ingest/native-identity.test.ts
node tests/ingest-native-slots.test.mjs
```

Cubren dos eventos1990c, reenvío995c/ACK, tercer evento, carreras23505, propietarios, incertidumbre, legacy y fronteras UTC/Madrid. El handler real usa SDK/almacenamiento sintéticos; no acredita PostgreSQL/PostgREST, despliegue ni móvil. [Contrato y límites](briefs/sec02-ingest-native-slots.md).

### Ingest nativo: fase 1

Los tests ingest-native-phase1 y ingest-native-slots cargan src real, no un HTML generado. El primero ejecuta el handler contra dobles SDK/storage, ambos órdenes OB y cloud.addExpense real; incluye colisiones reales de proyección SHA y el modo OFF. native-identity.test.ts usa INGEST_NATIVE_TWINS sintético explícito y cinco permisos env, sin red. Ver [contrato SEC02 y límites de evidencia](briefs/sec02-ingest-native-slots.md); los dobles no acreditan PostgreSQL/PostgREST ni despliegue.

`supabase/functions/ingest/descartes-log.test.ts` (F6) monta el mismo handler real con los mismos permisos y comprueba que cada descarte deja una línea `ingest_descarte` en los logs sin importe, comercio, texto, token ni `user_id` entero.


## SEC02 F1 · Generación del guardado final

`supabase/functions/bank-callback/generation-fence.test.ts`, registrado en ambos runners Deno, ejecuta el handler real con SDK/proveedor/BD sintéticos y sin red ni entorno. RED causal en base y GREEN20/20: reconexión durante canje, preservación de generación/cuentas/cursor, emisión legacy nula, cambios justo al escribir, acuse final inválido y consumo previo fallido. Tres mutantes de state/emisión/NULL detectados; logs y exits originales conservados. [Contrato, comando y límites](briefs/sec02-callback-generation-fence.md).


## Auditoría de seguridad 14/11 · ronda 233 (Edge, sin desplegar)

- `supabase/functions/_shared/imports-fijos.test.ts` (Deno, en los dos runners, `--allow-read=supabase/functions`):
  todo import remoto (`https:`, `npm:`, `jsr:`) del código desplegable lleva versión x.y.z y todas las
  funciones usan la misma `supabase-js` (P2-03). Tests y fixtures quedan fuera.
- `_shared/crypto.test.ts`: sin clave, aviso `ENC_MISSING` único y sin el secreto; con
  `TOKEN_ENCRYPTION_REQUIRED=1`, no se guarda en claro (P2-04).
- `tests/bank-confirm.test.mjs` (en `run-tests` y `STEPS_SUPABASE`): `bank-connect`, `bank-callback` y
  `bank-confirm` reales sobre `baseDatos` de `helpers/banco-sintetico.mjs`. Compatibilidad sin `confirm`,
  modo confirmación web/APK, ataque con la víctima confirmando un enlace ajeno, `BANK_REQUIRE_CONFIRM=1`,
  caducidad y reconexión entre lectura y escritura (P2-01). Tres mutantes a mano (sin comprobar dueño,
  callback que activa directo, huella aceptada como state) lo ponen en rojo.
- `tests/bank-renovar.test.mjs` (en `run-tests` y `STEPS_SUPABASE`): las mismas funciones y `bank-sync`
  reales al renovar un enlace activo. Pulsar, rechazar, no volver, volver sin cuentas o en otro navegador
  no paran la lectura; confirmar cambia el permiso de una vez; y un banco ya a medias se recupera.
- `tests/bank-permiso-largo.test.mjs` (en `run-tests` y `STEPS_SUPABASE`): `bank-connect` real con listas
  inventadas de Enable Banking. Pide el tope del banco menos un día; con el dato ausente, raro, tarde o con
  error, 89 días; y ante un 400 o 422 con la fecha larga, un solo reintento con 89. Si la
  lista falló o tardó, una línea en el registro sin banco ni usuario.
- Cupos (P2-06): `prices.test.ts`, `help-assistant`, `categorize-handler` (dos mutantes nuevos) y
  `sec02-edge-limits-replay` fijan el reparto por antigüedad de cuenta de `_shared/cupos.ts`.

## Resumen para Jarvis

`tests/jarvis-resumen.test.mjs` (runner unitario) arma con `estadoComoApp` un estado inventado (filas de `expenses` en formato de la nube, recibos pausado/pagado/vencido, una cuota y dos cuentas) con el reloj fijo y `fetch` bloqueado, y comprueba el formato v1 cerrado, `gastado` y categorías a mano y contra `monthBudgetStats`, los cobros de 30 días contra `planChargesMonth`, los saldos contra `saldoCuentaMostrada`, que no salgan IBAN, ids ni correos y la escritura atómica. No toca Supabase ni la cartera real; la ejecución real (`npm run jarvis-resumen`) es manual.


`e2e/inicio-traspasos.spec.mjs` (4.26.198, 31/10/2026) abre Inicio y Gastos con un estado sembrado y comprueba en el DOM: Próximos cargos del mes siguiente («En noviembre») cuando este mes no queda nada, la sección oculta si tampoco hay y el vacío de bienvenida solo sin banco ni recibos; Últimos movimientos sin las patas de traspaso ni lo de bancos que no son de gasto diario; y en Gastos el bloque plegado «Traspasos · no cuentan» al final del día sin que cambie el total del día. Está en `E2E_MAP` de `03-tab-dash` y `04-tab-gastos`.

`e2e/recibos-gestionar-v6.spec.mjs` (9/11/2026) abre Plan → Recibos → Gestionar con un estado sembrado y comprueba la pantalla «Tus recibos» de la SPEC §3: cabecera, cifra y desglose «recibos + cuotas» que cuadran con la suma de las secciones y con `billsHeroTotal`, el paso al año, cuatro filas con su día y «Ver los N», la cuota con lo que se descuenta, «De una sola vez» sin los ya pasados, Personas, los avisos de solapes (y que «Amazon Prime» + «Movistar fibra» no dan aviso), su × guardada, los chips de banco, el buscador por nombre e importe con «Añadir "x" como recibo», y las puertas a una persona, a un recibo, a una cuota (Deudas), a lo que entra y a «¿Me lo puedo permitir?». Está en `E2E_MAP` de 14, 08, 07, 01 y shell.

`e2e/recibos-dinero.spec.mjs` (9/11/2026, 4.26.216) vigila lo que mueve dinero en Plan → Recibos: «Lo pagué de otra forma» con Desmarcar y Deshacer, que ningún sitio del motor resta del banco lo marcado a mano y que marcarlo no mueve el saldo visto, devolver un recibo saltado con Deshacer (también con saldo compensado), el día 31 en un mes de 30, la mezcla mes a mes de la marca entre dos móviles y «Ya no lo tengo» con Deshacer.

`tests/traspaso-abona-destino.test.mjs` (10/11/2026) fija que un traspaso previsto entre dos bancos propios resta en el que sale y suma en el que llega, con cifras hechas a mano: saldo, lo más justo y previsto a fin de mes de cada banco antes y después del día del traspaso (no puede saltar al pasar el día), el total que no cambia, el cierre de mes, el destino que no es propio, el traspaso sin día, el sello `trasAbonoDesde`, la cuenta de gasto diario y la llegada adelantada que el banco ya trae. `e2e/recibos-dinero.spec.mjs` lo mira en «¿Te llega?» los días 9 y 16. `tests/cifras-por-idioma.test.mjs` fija el formato de las cifras: en español y catalán el de siempre carácter a carácter, en inglés «1,234.56 €», y que lo tecleado o precargado en un campo se lee como el mismo número en los tres idiomas.

`tests/ingresos-como-recibos.test.mjs` y `e2e/plan-ingresos-recibos.spec.mjs` (12/11/2026) fijan que lo que entra y lo que mueves (`flows`) sigue el ciclo de un recibo: llega con un movimiento de Gastos del banco que lo recibe (o el que él elige, o «Lo recibí de otra forma») y pasa a «Ya ha entrado»; pasado su día sin movimiento también, «sin movimiento», porque el saldo ya lo cuenta (la vista sigue al dinero). Los casos de dinero, a mano: antes de llegar, el día que llega, adelantado (el enlace ancla como el extracto y el día previsto no suma otra vez), sin llegar, traspaso propio confirmado, dos nóminas iguales, Deshacer que no veta, un movimiento de otra cifra o de hace más de 7 días que no ancla, y un ingreso que no paga a la vez «Te deben» y una entrada; quince mutantes del motor tienen que caer. El e2e mira la sección, la ficha («No es este», elegir a mano, deshacer sin veto, de otra forma) y el alta por pasos (no deja guardar «Cada 3 meses» sin meses).

`tests/traspasos-tedeben-230.test.mjs` (12/11/2026, lo que encontró en la 230; veintitrés mutantes del motor tienen que caer) fija: (A) la salida «TRANSFERENCIA A <titular>» pasa a traspaso solo si el beneficiario es el titular con su nombre ENTERO y casa al céntimo con un traspaso previsto de ese banco (±7 días), o con su pata de llegada única más ese beneficiario o el traspaso previsto entre esos dos bancos; nunca a un hermano, un tocayo ni al casero aunque entre el mismo importe en otro banco, ni lo que él dejó o devolvió a «Otros», ni un mes cerrado salvo el adelanto de los últimos 7 días, ni se reintenta en cada pull; deja de contar en el gastado sin dejar de restar del saldo; (B) el adelanto de una entrada o traspaso del día 1 hecho el 30 del mes anterior se enlaza solo con su fecha, el mes de al lado no lo reclama, fuera de 7 días no vale y no ancla el saldo; (C) una entrada que es la parte de alguien de «Te deben» (mismo nombre, mismo importe) y esa persona quedan hechas con el mismo movimiento —también a medias, a mano, con el nombre del titular o «abono» en el concepto— sin mover el saldo, con cada pago contado en un solo mes y una sola gemela. `tests/traspaso-nombre-234.test.mjs` (revisión externa del 15/11/2026) fija que el nombre del titular como ordenante, en la nota o con «nombre de pila + dos apellidos», o un importe a un 2 % sin la otra pata, ya no vuelven traspaso un gasto real (la regla anterior, reconstruida en el test, cae en los cinco casos), y que `scripts/contar-traspasos-nombre.mjs` solo cuenta lo que esa regla pudo marcar, sin escribir. El último caso de `e2e/plan-ingresos-recibos.spec.mjs` mira en pantalla el «30 oct», el selector de un traspaso (lo que no se parece, tras «Más movimientos») y (D) que el total de «Ya ha entrado» es la suma de lo que dicen sus filas.

`tests/enlace-otro-banco-231.test.mjs` (13/11/2026, su prueba de la 4.26.231 y su revisión de dinero; quince mutantes) fija que una entrada se puede enlazar a un ingreso del importe EXACTO en otro banco tuyo (sin anclar el saldo), que casa solo únicamente si es el pago de la persona de la que es gemela, que «ABONO TRANSFERENCIA» es una transferencia y no una devolución (y un retroceso, rechazo, cancelación, promoción o bonificación no es un pago), que el nombre abreviado («Nora» → «Noraida …») solo casa con transferencia o Bizum, nombre y dos apellidos, sin empresa ni comercio ni otro nombre de pila («Mar» no es «MARKETPLACE … SL» ni «Maria …») y con el importe exacto, que el alias que él confirma al enlazar casa los meses siguientes, y que otra entrada no se queda el pago que «Te deben» da a la persona. El caso 231 de `e2e/plan-ingresos-recibos.spec.mjs` mira además la línea «Llegó a Sabadell · Cambiar la cuenta» de la ficha.

`e2e/recibos-portada-prototipo.spec.mjs` (9/11/2026, 4.26.216) mide la portada de Plan → Recibos contra el prototipo: «Ya pagados» en una línea con la letra al 110 %, tres filas en «Para revisar» (cinco con la luz que «cobró distinto», 4.26.217), «Todos ›» (`data-testid="plan-todos"`), «Por pagar» en tres renglones, «¿Y si gasto…?» con tres bancos y «¿Cuánto es?» con un nombre largo.

`e2e/recibos-cobro-distinto.spec.mjs` (10/11/2026, 4.26.217) siembra un recibo de luz sin pagar y un adeudo del mismo banco con otro nombre y unos céntimos de diferencia: sale en «Para revisar» como `data-review="cand"` con el cargo propuesto; «Sí, es este» lo pasa a «Ya pagados» y «No es este recibo» lo deja en «Por pagar», los dos con Deshacer, que lo vuelve a preguntar. La lógica (vallas, rivales, umbral) la vigila `tests/recibos-cobro-distinto.test.mjs`.

`e2e/recibos-prueba-desliz.spec.mjs` (10/11/2026; gestos rehechos el 11/11, 4.26.229, al quitar el desliz de las filas) cubre la prueba gratis, la permanencia y los gestos sobre las filas de Plan → Recibos. Los avisos salen solo con fecha y en su orden (prueba, no ha llegado, permanencia); la prueba que acaba en otro mes sale de «Por pagar» y de la cifra, pero no de «Se te van cada mes», y al año faltan sus meses. A 360 px el aviso de la prueba cabe en un renglón. «Me lo quedo» y «Ya lo he mirado» los quitan, y «Más opciones» pone, guarda y quita las dos fechas. El gesto es táctil de verdad por CDP: espera a que se vaya `#mc-load` y a que el carrusel esté quieto. Comprueba que un desliz horizontal empezando sobre el importe o el nombre de una fila de «Por pagar» o «Para revisar» cambia a Cartera sin mover la fila, sin abrir la ficha, sin posponer y sin tocar lo guardado; que hacia la derecha va a Gastos y en vertical es scroll; y que un toque en la cifra abre la ficha. El orden y la mezcla entre móviles los vigila `tests/recibos-prueba-permanencia.test.mjs`.

`e2e/recibos-apertura-ligera.spec.mjs` (10/11/2026) vigila lo que se hizo para que abrir «¿Te llega?», Tus recibos y «Editar» no deje fotogramas largos, que no se ve: una hoja de Recibos no pone `sheet-shell-off` en `<html>` pero su velo se queda los toques (y Filtros de Gastos sigue apagando la app de detrás); en «Editar» solo nace el paso a la vista y los demás llegan solos o en el toque que cambia de paso; y el ensayo en seco (`mcEnsayar`) pasa por las tres sin dejar nodos, clases ni entradas de Atrás. Los tiempos no se miden aquí: son de máquina (AGENTS §7 bis).

`tests/patrimonio-serie-oraculo.test.mjs` (14/11/2026) compara la serie de patrimonio de Inicio con la función de antes de guardar nada entre llamadas (`tests/helpers/net-worth-series-oraculo.txt`, el texto de `netWorthDebtPolicy` y `netWorthSeries` en la 4.26.232, cargado en su propio sandbox): 286 series y unos 302.000 puntos idénticos en día, valor, cobertura y `fresh`, con las cachés llenas por los estados anteriores y en frío. Recorre un histórico de 6.300 gastos en tres bancos (medianoches de Madrid, cambios de hora, fechas ilegibles, pendientes, repetidos, cajeros, traspasos emparejados, aportaciones), apuntar, editar y borrar gastos nuevos y antiguos, filas cambiadas en el sitio, deudas que cambian, cuentas sin movimientos, uno y dos bancos, el día siguiente y doce secuencias al azar; deudas cambiadas en el sitio (la caché de deuda lleva su contenido en la firma) y el móvil cambiando de zona horaria con fechas sin zona; y mata cuatro mutantes de caché (no mirar la fecha de la fila, no mirar qué día es hoy, no mirar el contenido de las deudas, no mirar la zona).

`e2e/apuntar-ficha-apertura-ligera.spec.mjs` (14/11/2026) hace lo mismo para Apuntar y la ficha de un gasto, que desde ese día tampoco ponen `sheet-shell-off` y se ensayan en seco (Apuntar a los pocos segundos de arrancar; la ficha, la primera vez que Gastos está a la vista): el ensayo nace y muere en la misma tarea, sin nodos, clases en `<html>` ni entradas de Atrás, y sin gastar la marca de efectivo que la ayuda deja para la apertura de verdad; con la hoja abierta, lo que hay bajo el dedo fuera de ella es el velo, arrastrar ahí no mueve la página de detrás, y un toque la cierra sin abrir nada; «Todas las categorías» y Filtros siguen apagando la app.

`e2e/recibos-suave.spec.mjs` (12/11/2026) mide por fotograma lo que el dueño pidió «tan suave como Personas»: todos los pliegues de Recibos llevan la misma transición que Personas en Tus recibos (rejilla, `.35s` y la curva de la casa) y el hueco de arriba crece y se va con el pliegue (`padding` con transición en `.pr6-fold-in`); un espía de `scrollIntoView`/`scrollTo`/`scrollBy`/`scrollTop` comprueba que «Ver los N», «Ver menos» y «Ya pagados» no desplazan la página; en Editar, un toque de verdad (eventos táctiles) no deja `transform` en la hoja (era el flash: la hoja subía a otra capa en cada toque), «Más opciones» no corre sola hasta arriba y «¿Lo pagas con alguien?» tiene aire; y en «¿Y si gasto…?» el importe sube en un solo movimiento a ×6, de una vez y a plazos con cifra (antes un fotograma hacía 116 de 361 px). La llegada a una deuda desde Tus recibos se mide en `e2e/deudas-ir-suave.spec.mjs`: la página ya está en la tarjeta antes de que Tus recibos empiece a irse, y no se mueve mientras sale.

`e2e/recibos-despliegue-personas.spec.mjs` (12/11/2026, tras la 230) compara por fotograma, con la CPU a ×6, «Ver los 13» de Tus recibos con «Ver los 6» de Personas, y «Ver los N» y «Ya pagados» de la portada: lo de debajo va pegado a lo que se ve (la rejilla a menos de 1fr da a la caja f·alto y a su fila f²·alto; recortando por la fila se abría un vacío de hasta 205 px), la caja de la lista no se apaga (las tarjetas llegan con el borde y se enciende su contenido) y el borde de diez recibos no va a más de 1,8 veces la velocidad de Personas (antes ~4). Contra la 230 falla con el hueco de 204 px.

`e2e/recibos-ver-menos-sube.spec.mjs` (13/11/2026) mide por fotograma, con la CPU a ×6, el «Ver menos» de «Ver los 13» en Tus recibos desde abajo del todo: la vista sube con el pliegue, a la vez y al mismo porcentaje en cada fotograma, sin volver atrás ni saltar, y deja el título de la sección a 12 px de arriba; con el título a la vista o con una lista corta, la app no escribe el scroll. Y que la cifra de «Se te van cada mes» entra sin animación (sin fotograma a opacidad 0) y que, tras el ⇆, aunque su fundido se atasque en el primer fotograma, a los 600 ms se ve.

`e2e/saldos-sin-bucle.spec.mjs` (14/11/2026), transversal, carga `estadoHeredado()` tal cual (sus cuentas de banco conectadas no tienen `key`) y otro estado con dos cuentas que comparten clave; pasado el arranque cuenta las escrituras de `micartera_v3*` durante 3 s envolviendo `localStorage.setItem` (como mucho una; en bucle eran siete), cambia de pestaña y comprueba que ninguna de esas cuentas deja cierre ni pisa el que hubiera.

`tests/sw-trozos-sin-red.test.mjs` (23/12/2026) ejecuta el service worker real y corta la red a mitad de una
actualización: al reabrir queda la versión anterior entera o la nueva con todos sus trozos y sus textos, nunca una
mezcla. Lo hace con dos versiones en la subcarpeta `/Aely/`, como se publica. También prueba cada pieza dada como
404, como página HTML o de otra versión, y el worker de la 4.26.330 (`tests/fixtures/sw-4.26.330.txt`) con sus dos
portadas pisadas. `e2e/sw-red-cortada.spec.mjs`
hace lo mismo en el navegador, de una versión a otra, y abre sin red el conversor, que va aparte. También corta la
librería de la nube (`vendor/supabase.min.js`): sigue la versión anterior y Compartido abre; si aun así falta, avisa.
Y el caso sin anterior que reponer: Suscripciones y Compartido dicen que la actualización está incompleta, no se guarda
nada, no se ejecuta ningún trozo de la otra y se completan solas sin recargar. Sin navegador, en `tests/puerta-trozo.test.mjs`.

`e2e/dos-moviles-suscripciones.spec.mjs` (23/12/2026) comprueba que un móvil atrasado (4.26.334 y 4.26.330, sacadas de su
commit) baja, guarda y vuelve a subir sin perderlo lo que apunta el calendario de suscripciones: `subsDentro` (qué es cada
recibo y qué va dentro de otro), `subsBaja` y `subsDismissed`.

`tests/historico-medianoche.test.mjs` y `e2e/dos-moviles-medianoche.spec.mjs` (22/12/2026) vigilan el histórico de saldos
con la medianoche de Madrid entre los relojes de dos móviles: ni días repetidos, ni el cierre de la víspera pisado por
el eco del otro móvil, ni una corrección a mano perdida, ni subidas sin fin. La hora va fijada, y uno de los móviles puede ser la versión publicada 4.26.320, que se saca de su commit.
La compatibilidad con la 4.26.310 NO está verificada por esta prueba (23/12/2026), y su verde no dice nada de ella: atrasada, cumple el tope de un reintento en 17 de 36 pasadas con la página minificada y en 35 de 36 con la legible. El saldo acabó bien en las 144 medidas, contando las 72 de la 4.26.320, que cumplió el tope en todas.

`tests/web-vieja-pwa.test.mjs` y `e2e/web-version-nueva.spec.mjs` (23/12/2026) vigilan la web con la ventana abierta:
que busca versión nueva sin recargar la página, que avisa una vez, que no recarga sola y que la APK no entra en ese camino. El e2e
mira también que, si la versión que manda no arranca, el «Recargar» de la pantalla de carga deja entrar a la que espera.

`tests/nueva-contrasena.test.mjs` y `e2e/nueva-contrasena.spec.mjs` (23/12/2026) vigilan el enlace de recuperar contraseña:
que la hoja sale siempre y delante de la bienvenida, con red rápida o lenta, con otra cuenta o en dos pestañas, que una
clave vacía o corta avisa sin enviar nada, y que un enlace que no sirve lo dice. Todo con nube simulada: el correo real no lo prueban.

`tests/saldos-cierres-por-clave.test.mjs` (14/11/2026) vigila una a una las reglas de `accountBalanceRows` que el e2e no separa: una sola cuenta sin identificador (también `0` o vacío) no deja cierre, un saldo desconocido no se apunta como cero (el cero real sí), dos cuentas en la misma clave no dejan ninguno y lo guardado queda intacto, y las claves únicas guardan lo mismo que antes.

`e2e/recibos-prototipo.spec.mjs` (10/11/2026, 4.26.217) compara con el prototipo lo visual de la auditoría de la 4.26.216: «Por pagar» y la categoría que no repite el nombre, «QUEDA POR PAGAR EN NOVIEMBRE» en un renglón a 360 px, el banco elegido legible en tema claro, «Tus recibos» (chip relleno, el banco filtra avisos y personas, cuota en una línea, cifra sin contar), el ojo (tapa todas las cifras de dinero y se recuerda al volver) y el dibujo de cada sugerencia del alta.

`e2e/recibos-gestionar-v6.spec.mjs` (10/11/2026, 4.26.218) suma dos pruebas: un recibo en pausa (este mes o desde el que viene) sale atenuado con «pausado hasta …» y no entra en «Se te van» ni en sus secciones, al mes y al año, igual que `billsHeroTotal`; y la barra de abajo se pinta encima de Tus recibos (sin desenfoque ni transform), no tapa la última fila, cada pestaña lo cierra y ←, atrás y el borde la devuelven a `.app-shell`.

`tests/plazos-deuda.test.mjs` (11/11/2026, 4.26.229) vigila la deuda que crea «¿Y si gasto…?» › «A plazos» (`deudaAPlazos`): al nacer 0 cuotas pagadas, saldo = financiado, `debtLeft` = n, nada en «Ya pagados» ni pendiente este mes ni en el recorrido de «¿Te llega?», y la última cuota en hoy + n; el mes siguiente su 1.ª cuota sí está pendiente en `planChargesMonth` (hoy = 0, como la vista «mes que viene») y en `billsHeroTotal` de ese mes, y tras la última ya no; con el ancla en este mes o antes `debtActiveIn` = `debtActive` en cualquier mes; plazos de 0, 1 o más de 120 no crean nada; y las deudas de siempre (ancla en este mes o antes) cuentan como antes tras el guardo del ancla futura en `debtPaidCount`/`debtActive`. Mutantes comprobados: ancla en este mes, sin el guardo en `debtPaidCount`, sin el de `debtActive`, `planChargesMonth` o `billsHeroTotal` con `debtActive` y la ventana de `debtActiveIn` un mes antes: rojo todos.

`tests/deuda-ultima-cuota.test.mjs` (15/11/2026, revisión externa, hallazgo A) vigila que una deuda a plazos cobre al céntimo lo financiado: la última cuota es principal − (n − 1) × cuota (`debtCuotaIn`, `debtUltimaAjuste`), el saldo queda a 0 con ella y `debtPaidCount` nunca pasa de n. Casos inventados (600,03/12, 100/3, 1.199,99/7, 1.200/12, 599/3, 0,05/2, 1.000/24) sumando lo que Recibos (`planChargesMonth`) cobra mes a mes, más la última en `billsHeroTotal`, `monthNetForAccount` y `pendingWalkEvents`; la cuota que no amortiza (préstamo familiar) no cambia en efectivo; un saldo heredado que el plazo no cubre no se da por pagado; la última parcial tras amortizar; el pago final aparte; hipoteca sin plazo intacta; y la gráfica de patrimonio (`netWorthDebtPolicy`) acaba en 0 y no baja más. Con el código anterior caen 18 de 20; mutantes a mano (sin ajuste en el cobro, sin tope, sin saldo a 0, sin tolerancia, sin ligadura cuota/amort, gráfica vieja, y `monthly` a pelo en Recibos, «Se te van», «¿Te llega?» o el neto del banco): rojo todos. En pantalla lo vigila `e2e/deuda-ultima-cuota.spec.mjs` (reloj fijo): Recibos pinta 50,03 € en la última de 600,03/12 y, pasado el plazo, la deuda queda a 0.

`tests/deuda-ultima-marca.test.mjs` (15/11/2026, revisión de dinero 234, H-A2) vigila que el cargo de la ÚLTIMA cuota del banco siga pasando a «Deudas» aunque ya deje el saldo a 0 (`debtCuotaReciente`, `debtUltimaCuotaEn`, `debtCuotaDelPlazo`): reloj fijo, 600,03/12 (cobrando 50,03 o 50,00), 1.200/12 y 1.199,99/7, el mismo día, días después, a fin de mes y en los días de gracia del mes siguiente, la apuntada tarde; un cargo del mes siguiente no se toma por cuota, pasada la gracia nada, y el mes de la última la deuda sigue compitiendo por el cargo en Recibos. Con el código anterior caen 21 de 23; mutantes (sin guarda de plazo, sin gracia, gracia sin fin, solo activas, contrincante solo activa): rojo todos.

`tests/cuentas-clave-repetida.test.mjs` (15/11/2026, revisión externa, R8) vigila dos cuentas con la misma clave de histórico: la serie de patrimonio ya no suma dos veces el cierre mezclado (si llega así, pasado desconocido y «—»); `accountKeysUnicas` (al cargar y al bajar de la nube) da clave propia a todas las del choque, deja lo guardado intacto, conserva orden de la lista, parte de la cuenta y el uid del banco, no toca las de banco sin rol ni las sin identificador, y es idempotente; dos móviles con las cuentas en otro orden llegan a las mismas claves (huella de banco, nombre, rol e IBAN/uid, no el puesto). Mutantes a mano (orden o sufijo por puesto, sin la guarda del lector, solo una del choque, sin `bankUid`, orden sin las nuevas, sin parte, tocar también las de banco): rojo todos. En pantalla, `e2e/cuentas-clave-repetida.spec.mjs`: la línea de Inicio queda plana (antes caía de 2.200 a 1.700 el último día) y cada cuenta vuelve a guardar su cierre.

`tests/recibos-pausa-cifra.test.mjs` (10/11/2026, 4.26.219) vigila la cifra de «Tus recibos» con recibos en pausa: al mes no suman (`billsPausado` = `fixedPausedIn` de este mes o del siguiente; una pausa caducada o futura sí suma), al año solo faltan los cobros que caen dentro de la pausa (`billsAnualDe`, contra un oráculo del calendario con mensual, trimestral, anual, `schedule` y semana), y el simulador «¿Me lo puedo permitir?» parte de `billsHeroTotal`. La prueba del pausado de `e2e/recibos-gestionar-v6.spec.mjs` lo mira en pantalla, al mes, al año y en «A plazos».

`e2e/apuntar-teclado-visible.spec.mjs` (14/11/2026, 4.26.233), transversal, abre Apuntar en varios tamaños de móvil (también con barra de gestos) y comprueba con `elementFromPoint` que ninguna tecla ni el botón quedan tapados sin deslizar; y mide el contraste de `--muted-2` y del menta del tema Claro (≥4,5:1) en Verde, Oscuro y Claro. Cae contra la build de la 4.26.232.

`e2e/textos-claros.spec.mjs` (14/11/2026, 4.26.233) vigila los textos de la auditoría: en Plan sencillo la cifra es el total y la frase nombra el banco de sus recibos; Inicio dice «libres de» en los tres idiomas y `<html lang>` sigue al idioma; Inicio enseña metas en modo normal y no en sencillo; el dólar→euro de Inversiones sale con 4 decimales y coma; y el candado pregunta con el diálogo de la app, nunca con el nativo.

Diseño 235 (16/11/2026, 4.26.235), un spec por zona tocada y todos en `E2E_MAP` de `scripts/relevant-tests.mjs`: `e2e/apuntar-rediseno.spec.mjs` (transversal) mide Apuntar a 360×640, 390×844 y 412×915 con letra normal y Enorme: importe a su tamaño y sin cortar, la hoja sin deslizar y por debajo del resumen de Gastos, el concepto que se escribe con el numérico escondido y «Listo» (simulando los dos teclados de Android; la prueba de verdad es en el móvil), la transición del margen solo en Apuntar, y lo que queda GUARDADO con Tarjeta, Efectivo y Bizum/transf. en Apuntar y en Modificar (`ent`, `noCard`). `e2e/gastos-fila.spec.mjs` y `e2e/gastos-pulsacion.spec.mjs` (sustituye a `gastos-asa-desliz`) vigilan la fila sin fecha ni banco repetido, que un toque corto abra la ficha y mantener sin mover no, que el desliz desde el borde siga cambiando de pestaña sin levantar nada y que el scroll vertical no ordene; `gastos-orden` ordena con pulsación larga. `e2e/gastos-ficha-ingreso.spec.mjs` compara lo guardado por el Gasto/Ingreso de arriba con lo que guardaba la fila retirada. `e2e/plan-altas-hoja.spec.mjs` compara campo a campo la deuda y la meta dadas de alta en su hoja (con el calendario de la app) con las de antes, y que tres toques dan UNA. `e2e/deudas-amortizar-puerta.spec.mjs`: el simulador no tiene botón y las cuotas que anuncia «Amortizar ahora» son las que baja de verdad. `e2e/bancos-avisos-compactos.spec.mjs`: franja de Inicio que lleva a los avisos de Cartera y una fila por banco. `e2e/ajustes-puertas.spec.mjs` recorre cada entrada de Ajustes (y el buscador) y comprueba los cuatro grupos. Del lote de menores: `e2e/inicio-menores-235.spec.mjs`, `e2e/gastos-menores-235.spec.mjs`, `e2e/plan-menores-235.spec.mjs`, `e2e/cartera-acciones.spec.mjs`, `e2e/atras-y-bienvenida.spec.mjs` y `tests/avatar-iniciales.test.mjs` (iniciales únicas del avatar). `e2e/gastos-ficha-importe.spec.mjs` (revisión de dinero 235): reabrir, renombrar y guardar un gasto con más de dos decimales y divisa (12,345, 1,005, 99,999) no mueve el importe ni borra `origAmount`/`origCur`.

Remate 236 (17/11/2026, 4.26.236), todos en `E2E_MAP`/`CROSSCUTTING` de `scripts/relevant-tests.mjs`: `e2e/banco-logos-ficha.spec.mjs` (transversal) abre el selector de bancos en Apuntar y en la ficha, gasto e ingreso, a 360×740 y 393×851, fotograma a fotograma (la fila de debajo no se mueve, la hoja no se desliza, logos reales y «Sin banco» guarda sin banco) y comprueba el candado de lo que trae el banco; `e2e/cartera-puertas.spec.mjs` vigila las puertas que quedan tras quitar los «Editar» de Cartera (valor a mano tocando la posición, con ticker no es botón, cancelar y basura no cambian nada, renombrar y papel desde la ficha, cuenta del banco promocionada); `e2e/ajustes-notificaciones.spec.mjs` el grupo nuevo de Notificaciones (estado del permiso en la cabecera, rótulos y los mismos interruptores); `e2e/bancos-sync-al-entrar.spec.mjs` la lectura sola al abrir (lee al arrancar si toca, no repite al volver ni a la hora, respeta la pausa) y `tests/bank-autosync.test.mjs` (en `run-tests.mjs`) el tope: 6 h, 3 al día contando las manuales, pausa hasta mañana ante 429/401/403 y reloj que retrocede. Su contraprueba: con `BANK_AUTO_GAP_MS=0` fallan 2 de 3 e2e.

Ronda 237 (17/11/2026, 4.26.237), los unitarios en `steps` de `scripts/run-tests.mjs` y los e2e en `E2E_MAP` de `scripts/relevant-tests.mjs`: `tests/deudas-fin-centimos.test.mjs` cuenta cuotas y fin en céntimos (sin plazo, con plazo, bajada ínfima, importe heredado de tres decimales que no se mueve al guardar sin cambios) y `e2e/deudas-fin-centimos.spec.mjs` lo comprueba en la tarjeta de Deudas; `tests/recibos-237-dinero.test.mjs` (dos bancos de recibos y uno diario) y `e2e/recibos-te-llega-dinero.spec.mjs` vigilan que «¿Te llega?» no reste dos veces lo que el saldo ya lleva, el compartido, el vencido sin cobro y la luz casada por comercio, con el mismo «Tienes hoy» que Cartera; `e2e/recibos-cartera-sin-cortes.spec.mjs` mide Recibos y Cartera a 360, 393 y 412 (nada recortado ni fuera de su tarjeta); `tests/suscripciones-deteccion.test.mjs` y `e2e/gastos-suscripciones-deteccion.spec.mjs` usan el mismo histórico realista de seis meses (`e2e/subs-historico.mjs`) para lo que sale y lo que no en Suscripciones, la cifra y el paso de una anual a Recibos; `tests/recompensas-tr.test.mjs` y `e2e/recompensas-tr.spec.mjs` el libro de avisos de TR (una vez a su posición, deshacer al recategorizar o borrar, pendientes sin destino, el cierre estimado) y el selector de destino; los casos del parser estricto del servidor van en `supabase/functions/ingest/ingest.test.ts` (Deno).

Ronda 238 (17/11/2026, 4.26.238): `tests/recibos-238-fijos-dobles.test.mjs` (en `run-tests.mjs`) fija que con dos cuentas de recibos del mismo banco el neto lo carga una sola, que reordenar, borrar, cambiar de rol o quitar el banco conserva el saldo de la hermana, que la migración deja pintado lo de ayer (a mano y con lectura del banco) y que la mezcla del pull de la nube lleva la marca `_netoUnaCuenta` con las cuentas; `e2e/recibos-238-fijos-dobles.spec.mjs` (en `E2E_MAP` de 00, 01, 07, 08, 11 y 14) abre Cartera y Plan › Recibos con dos cuentas de recibos de un banco.

Ronda 239 (17/11/2026, 4.26.239): `e2e/apuntar-concepto-teclado.spec.mjs` (en `E2E_MAP` de 14, 02 y `shell.html`) abre Apuntar a 360, 393 y 412 con el teclado simulado de las dos formas (ventana que encoge con `dvh` quieto y teclado encima con `visualViewport`) y zona segura de 40 px, y registra fotograma a fotograma: el concepto dentro de lo visible, sin hueco entre él y «Listo», «Listo» pegado al teclado, el concepto largo en dos renglones sin elipsis, las mismas categorías al abrir, escribiendo y tras «Listo», y la baldosa del banco con «+» o sin pintar si no hay bancos.

Ronda 240 (18/11/2026, 4.26.240): `e2e/diseno-240-plan-ajustes.spec.mjs` (en `E2E_MAP` de 01, 03, 09, 10, 11 y 14) abre Deudas, Metas, Ajustes, el Perfil e Inicio a 360, 393 y 412 con letra normal y Enorme y comprueba en el DOM: la tarjeta resumen como la de Recibos, nada recortado ni con elipsis, nombres e importes enteros, un icono de trazo distinto y sin relleno por fila de Ajustes, «Total de Gastos» en dos renglones como mucho, las metas de Inicio sin hueco y el aviso abajo con Ajustes abierto. Con la versión anterior fallan las 21.

Ronda 241 (18/11/2026, 4.26.241): `e2e/apuntar-teclado-real.spec.mjs` (en `E2E_MAP` de 14, 02 y `shell.html`) simula el teclado de Android que va encima (el `visualViewport` encoge, a pasos o solo al final, y Chrome desplaza la pantalla después) y la ventana que encoge, y mira por fotograma: al ocultar el teclado sin «Listo» vuelven el numérico, el pago, la cabecera y «Apuntar»; la hoja va pegada al teclado sin fondo entre los dos ni metida debajo; y la segunda vez las categorías no quedan bajo el teclado. Con la beta anterior fallan los cuatro primeros. `apuntar-rediseno` (DIS-05) mira la transición del margen en la subida prevista.

Ronda 242 (18/11/2026, 4.26.242), los cuatro en `steps` de `scripts/run-tests.mjs`: `tests/saldos-240.test.mjs` (el ancla, el cierre, «¿Te llega?» y la vista del Hogar con la misma regla que lo pintado), `tests/recibos-240-saldo.test.mjs` (el recibo cobrado antes de leer el banco no se resta dos veces, H3, con la hora de la lectura en la marca), `tests/dinero-240-clientes.test.mjs` (17 casos con el cliente viejo cargado de `2413ee752` por `git show`: quién ancla y quién cierra, la marca que se renueva o se invalida, «es el mismo»/«son distintos» según el cierre del mes, el sobre de efectivo, y el límite 952 que queda fijado) y `tests/valor-con-marca.test.mjs` (toda escritura del `value` de una cuenta en `src/modules` pasa por `conValor`/`ponValor` o está en la lista blanca con su porqué). `tests/recibo-invariante.test.mjs` lleva ya cinco excepciones (la tercera, el redondeo de la 237; la cuarta, H3; la quinta, el posible repetido).

Brókers por conexión (19/11/2026, rama `claude/brokers-api`): Deno `_shared/brokers/kraken.test.ts` (firma contra el ejemplo oficial de Kraken, permisos, staking y precio), `_shared/brokers/ibkr.test.ts` (SendRequest/GetStatement v3, 1019 con espera y tope, 1012/1015/1018, URL solo de IBKR) y `_shared/brokers/handlers.test.ts` (handlers reales con fetch y BD dobles: sin clave de cifrado no se llama al bróker ni se guarda, clave que opera o retira rechazada, nada de credenciales en BD en claro, consola ni respuesta), en `denoTests`. `tests/broker-api.test.mjs` (en `steps` y en el plan de supabase) prueba `brkApiSnapshot`/`brkApiReview`/`brkApiAuto` y cruza los códigos del servidor con los textos. `e2e/broker-api.spec.mjs` (en `E2E_MAP` de 00, 01, 05, 06, 10 y 11): alta de Kraken en su hoja con vista previa, clave peligrosa rechazada, e IBKR que re-ancla al abrir y propone lo nuevo. `tests/grants-migraciones.test.mjs` vigila que el cliente no lea `cred_*` de `broker_links`.

Ronda 243 (19/11/2026, 4.26.243): `e2e/csp.spec.mjs` (ronda C) vigila la CSP también contra el artefacto de producción sellado (build → stamp → minify → `scripts/csp-sellar.mjs`): arranca sin violaciones y un script inline inyectado no corre; `tests/updates.test.mjs` el `checksum` del manifiesto (`mcBundleOpts`, `mcManifestJson`); `tests/security.test.mjs` que todas las acciones de los workflows, `supabase.yml` incluido, van fijadas por SHA. `e2e/tr-aprobar-vuelve.spec.mjs` (R1, en `E2E_MAP` de 06 y 01) simula el puente de TR: aprobación tardía encadenada, volver a primer plano tras agotar la espera y el aviso con Aely detrás. `e2e/conexiones-origen.spec.mjs` (R2, en `E2E_MAP` de 10, 11, `shell.html` y 01): la fila de un toque, salir a Ajustes, abrir desde Cartera sin Ajustes debajo y volver arrastrando, el selector en hoja sin teclado, `?bank=ok` con la fila resaltada y reducir animaciones. `e2e/inicio-gastos-ronda-d.spec.mjs` (ronda D, en `E2E_MAP` de 03, 04 y `shell.html`): la fila de «Para revisar» abre Recibos, deslizar desde el buscador de Gastos solo sin foco, el nombre largo sin cortar a 360 y las dianas de 44 px de pantalla con la cifra de Categorías en Fraunces. Brókers f1: `tests/broker-motor.test.mjs` (Revolut igual que con el analizador de antes), `tests/broker-degiro.test.mjs` y `tests/broker-ibkr.test.mjs` (en `steps`) contra los ficheros sintéticos de `tests/fixtures/brokers/`, y `e2e/degiro-import.spec.mjs` / `e2e/ibkr-import.spec.mjs` (en `E2E_MAP` de 05 y 10). Los exports reales van a `tests/fixtures/local/`, ignorado por git. Deno, ronda A: `_shared/eb-revocar.test.ts`, `_shared/errores-cerrados.test.ts`, `_shared/ratelimit-ip.test.ts` y `delete-account/revocacion.test.ts` (en `denoTests`).

Ronda C2 (21/11/2026, firma del OTA): `tests/ota-firma.test.mjs` (en `steps`) firma con una clave generada en la propia prueba y comprueba lo que haría el móvil (abrir la firma con la pública y encontrar el SHA-256 del zip), que sin secreto no se firma ni se rompe, y que una clave que no es la pareja de la APK corta. `tests/updates.test.mjs` gana `mcOtaOpts` (con clave manda firma y `sessionKey`; sin firma no descarga; la APK 64 sigue en claro), `mcOtaConfirmar` (el bundle anunciado con otro número no se confirma; cualquier fallo de la comprobación sí confirma) y el `sha256` de `apk.json` en las tres llamadas a `installApk`.

Ronda 244 (19/11/2026, 4.26.244): `e2e/deudas-amortizar-ficha.spec.mjs` (en `E2E_MAP` de 09, 05 y `shell.html`) abre la ficha de una deuda y comprueba que la tarjeta ya no lleva «Amortizar ahora», que cancelar no toca nada, que amortizar baja el saldo y cierra la ficha sin crear movimiento, que el botón se apaga con algo tecleado (y dice por qué), que una deuda pagada no lo ofrece y que, si la deuda cambia con el diálogo abierto, no se amortiza; `e2e/apuntar-banco-reserva.spec.mjs` (en `E2E_MAP` de 14 y 01) y `tests/apuntar-banco-reserva.test.mjs` (en `steps`), siempre con dos bancos: la reserva es el banco del widget solo sin cuenta diaria y solo si su gasto cuenta, y al salir de Efectivo el gasto va a un banco que cuente (con el sobre de diario, nunca sin banco: el sobre no baja por un pago con tarjeta). Los e2e que usan `AskHost` cubren el margen de arriba y los botones pegados abajo.

Ronda 245 (19/11/2026, 4.26.245): `e2e/inicio-tocar-abre.spec.mjs` (en `E2E_MAP`) toca un recibo, un movimiento y una meta de Inicio y comprueba que abre su ficha, que ningún nodo de Inicio es seleccionable y que las filas de «Próximos cargos» y «Últimos movimientos» miden lo mismo en Normal y Enorme a 360 y 412; `e2e/informe-vista-previa.spec.mjs` (en `E2E_MAP` de 02, 05, 10 y shell) abre la vista previa del informe y comprueba el aviso de actualizar sin `saveToDownloads`; `tests/vibracion-fija.test.mjs` (en `steps`) que los valores de serie de la vibración están rellenos y en rango; `e2e/conexiones-origen.spec.mjs` muestrea por fotograma la entrada y la salida de Mis bancos desde Ajustes (borde monótono, opacidad 1 en cada fotograma); `degiro-import` e `ibkr-import` comprueban que no hay tarjeta de fichero y que los lectores siguen pintando Cartera.

Plan › reparto (fase 1): `tests/plan-reparto.test.mjs` (motor real con el reloj clavado al 21/11/2026, 400 estados con la invariante trozos + Libre = entra y 29 mutantes que tienen que morir; incluye el oráculo «con todo apagado, ninguna cifra actual cambia» contra `73e202963`), `tests/presupuesto-deudas-servidor.test.mjs` (cliente y `presupuesto.ts` dan el mismo reservado y presupuesto) y `e2e/plan-reparto.spec.mjs` (barra, hoja, Deudas con ficha e interruptor, Metas, puertas de siempre y Mi ciclo), registrado para 17, 18, 09, 14, 01 y `shell.html`. `tests/plan-traspaso-tabla.test.mjs` (23/12/2026) lleva la tabla cerrada de traspasos: qué llegada deja de sumar en «Entran» y cuál, con duda, se queda.

Caídas de la 4.26.272 (QA con datos reales, 1/12/2026): `tests/caidas-273.test.mjs` (Gastos → «Todo», ventana desde −Infinity, con una deuda que resta del presupuesto: no cae ni reserva) y `e2e/caidas-273.spec.mjs` (Apuntar con letra Pequeña y seis categorías a 393×727 sin bucle de filas, y el filtro «Todo» con una deuda archivada que restaba), registrado para 02, 04, 14, 17 y `shell.html`. Datos sintéticos.

Saldos y avisos de banco (2/12/2026, rama `claude/saldos-banco-cartera`): `e2e/bancos-caduca-aviso.spec.mjs` siembra Trade Republic con el permiso a 4 días y Sabadell a 40, y comprueba que Cartera avisa solo del primero con «Renovar» (tarjeta `.v4-bank-issues.soon`, umbral `BK_AVISO_CADUCA_DIAS`=7) y que Inicio no dice nada. `supabase/functions/bank-sync/demand-deadline.test.ts` (Deno) fija el reparto de los 60 s de la lectura a demanda entre las cuentas que quedan (`demandAccountDeadline`) y que `index.ts` ya no tiene el tope fijo de 15 s por cuenta.

Efectivo de Trade Republic (22/12/2026): `tests/tr-open-banking.test.mjs` fija el total según quién da el saldo, Open Banking o el puente del bróker, con `lastTrSync` en número y en texto y con y sin plugin: el límite de 30 días, el permiso caducado que no suma dos veces, que actualizar la app sin leer nada no mueve el total, el puente que lee posiciones sin efectivo (`lastTrCash`: manda el banco, y si tampoco lo da, «—»), la fecha al juntar dos móviles, y 37 mutantes que tienen que morir. `tests/sync-manual-un-aviso.test.mjs` mira que el resultado diga de cuándo es una lectura vieja del puente. `e2e/tr-efectivo-total.spec.mjs` (en `E2E_MAP` de 00, 01, 06, 08 y 11) toca la baldosa de verdad, sincroniza y lee la Liquidez de Cartera y el total de Inicio; `e2e/mis-bancos-d1.spec.mjs`, el chip de las dos fichas. Importes sintéticos.

### Ajustes de iOS y controles Android

Con el bundle recién generado, ejecutar
    node node_modules/playwright/cli.js test --config=playwright.ios.config.mjs e2e-ios/ios-nativa.spec.mjs --workers=1

El spec inyecta la API de cada plataforma sobre WebKit y una sesión simulada. Comprueba
la guía del Atajo, las opciones de Android, el bloqueo y Compartir PNG y JSON. También abre
una ficha desde un aviso de diciembre, la marca pagada y revisa que enero siga programado.
La vuelta del banco se prueba al arrancar y tras volver a primer plano. MC_IOS_IPAD=1
añade dos orientaciones del iPad. MC_IOS_CONTROL=1 incorpora Chromium. MC_IOS_MINIFICADO=1
sirve en memoria una copia minificada con el empaquetador del publicador sin modificar el build.
El CI de Apple comprueba el calendario, los destinos, la cola de exportaciones y las ondas de
vibración en ReceiptTests. El paso exige resultados de XCTest en el informe de Xcode.
La autenticación, las hojas y la entrega del sistema requieren pruebas en iOS.

Ardilla de Inicio: `e2e/ardilla-inicio.spec.mjs` (en el mapa de `03-tab-dash.js` y `16-help-assistant.js`) mira a 360 px el círculo y los píxeles del dibujo con «reducir movimiento», no cuántas imágenes hay; el globito en es/en/ca con letra pequeña y enorme sin pisar ni mover nada, que entra una sola vez aunque Inicio se repinte, y que tocarlo lo da por visto. La voltereta y los gestos van en `e2e/ardilla-motor.spec.mjs`: el motor en una página propia y, al final, dentro de la app (de la carga a su botón, sin dos ardillas a la vez, y que no vuela con candado, en la bienvenida, con «reducir movimiento» ni si te vas a otra pestaña con ella en el aire), en el móvil y en el iPad de pie y tumbado. Si la cortina se va con ella en el aire y debajo no está su botón (candado y bienvenida; iOS, Android y web), mira en cada fotograma que no se la ve nunca más que a la palabra. El caso «con el hilo ocupado al aterrizar» bloquea el hilo principal medio segundo justo en el relevo y mira en los fotogramas pintados que la de su botón sale igual, porque ese cambio lo da el compositor (va por CDP: en WebKit se salta). Cuándo salta en la carga lo mira `e2e/splash.spec.mjs` con `Capacitor` simulado: en el iPhone, en el tercer fotograma desde que monta React y escondida hasta entonces; en Android y en la web, sin esperar a React; y la cortina empieza a irse a la vez en los tres. Esos casos pasan también en WebKit: `MC_IOS_TESTDIR=e2e npx playwright test --config=playwright.ios.config.mjs splash -g "iPhone|en Android|en la web"`. Lo que entra a la vez que ella lo mira `e2e/ardilla-novedades.spec.mjs`: en la primera apertura tras actualizar, con ella en el aire no salen «Novedades», ni entra lo que contesta la nube ni cae lo que se deja para un hueco, ni React repinta un solo componente desde que la carga empieza a irse (los apunta por el gancho de las DevTools, así que si falla dice cuáles); Inicio se ve entrar al abrirse ella; se agacha sobre la carga y no sobre Inicio, también si la carga acaba con ella recién salida (la app de iPhone), e Inicio se puede tocar mientras; y «Novedades» sale igual con «reducir movimiento», si su motor no llega, si no aterriza nunca y con candado, tras abrirlo.

Y las tres a la vez, `e2e/ardilla-juntas.spec.mjs`: la primera apertura tras actualizar, en los cinco temas y con la decoración de Navidad, sin forzar ningún tiempo. Apunta cada fotograma y mira que el fondo de la carga sea siempre el del tema, que el gorro no se despegue ni en la carga ni por el aire y que «Novedades» no salga hasta que ella se ha posado; también con «reducir movimiento» y con candado.

El chat de la ardilla: `tests/chat-ardilla.test.mjs` compara al céntimo las cuentas de `chat-cifras.js` y lo que dicen las
frases con las funciones de Inicio, Gastos y Plan (mes natural y ciclo por nómina, compartidos, vacía, un solo mes, final de año);
con `--mutante=<n>` cambia una cifra y tiene que ponerse roja. `e2e/ardilla-chat.spec.mjs` lee lo pintado en el chat y en cada
pantalla y los compara, también sin red; y mira que sin `chat.js` se abra la hoja de siempre, que mientras se le espera dos toques
abran una sola y «atrás», cambiar de pestaña o de cuenta no abran ninguna, que lo que entra con ella abierta cuente, que el dedo por las barras no cambie
de pestaña, que los importes ocultos lo estén, que atrás la cierre y que quepa con la letra «Enorme» a 360 px en es/en/ca.
«Ver cuáles han subido»: `tests/chat-bajas.test.mjs` (qué es una subida, de quién es cada cargo, un aviso por cargo, y que lo
vigilado sobreviva a juntar dos móviles, a la copia y a cambiar de móvil) y `e2e/chat-bajas.spec.mjs` (marcar, página de baja,
el aviso una sola vez, los puntos de las barras y la letra «Enorme» a 360 px).
Primera apertura y tutoriales (24/12/2026): `e2e/app-vacia.spec.mjs` mira que las cinco pantallas quepan enteras en un móvil de 360x640 y
en un iPad, y que el tope elegido sea el que queda; `e2e/tutoriales.spec.mjs`, que los guiados se hagan tocando lo que señalan y que al
acabar no haya cambiado ningún dato ni se haya llamado al banco; en los de práctica, `vigila` compara además el estado entero y lo que
sube, pulsando los botones por debajo de la capa. Quien empiece de cero en un spec usa `e2e/helpers/bienvenida.mjs`.

Lo que se ahorra con una baja, a una meta o a la despensa: `tests/chat-mover.test.mjs` (cuota por meses al céntimo, doble toque y
deshacer sin perder lo cambiado entre medias; `--mutante=<n>` tiene que ponerse roja) y `e2e/chat-mover.spec.mjs`, que llega por el
chat y mira lo GUARDADO: nada antes del botón, una sola meta, con otra cartera delante no se crea ni se deshace nada, y «A la
despensa» deja el estado, el límite y la despensa iguales antes y después.

Las ardillas de la despensa: `tests/despensa-ardillas.test.mjs` (cuál sale según lo gastado, al céntimo; una vez por periodo, también con
dos móviles; que la marca no toque el dinero; `--mutante=<n>` tiene que ponerse roja) y `e2e/despensa-ardillas.spec.mjs`, que abre Inicio y
mira lo que llega a pintarse, que un toque la salte, que deslizar con el dedo la corte y que en el banco de pruebas no toque la cartera real.
También que sin red o con ella muy lenta no salga ni se dé por vista, que espere a que se vaya el aviso del presupuesto y a que se abra el
candado, y que al entrar una versión nueva los dibujos no se bajen. `tests/despensa-dibujos.test.mjs` ejecuta `sw.js`, `build-www` y el trozo
que los trae: de dónde en cada canal, una sola vez, y nada en `bundle.zip` (con el `zip` de verdad en la CI). Si cambias un `.bin`, `npm run build`.

Lo corregido en un gasto (23/12/2026): `tests/versiones-gasto.test.mjs` y `tests/sondeo-estado.test.mjs`, y en el navegador
`e2e/sin-sesion.spec.mjs`, con dos móviles y una nube de mentira. Vigilan que lo corregido sin sesión o sin red llegue una vez a la
nube y al otro móvil, que gane la última corrección, que no se cambie el cargo de otro banco, cuenta o referencia, que otra cuenta
que entre en el mismo móvil ni lo vea ni se lo lleve, y que dos compras iguales sigan siendo dos. Pesa 815 s y va repartida.

Subir al esconder la app y repetir lo que falla (23/12/2026): `tests/subida-repite.test.mjs` ejecuta el efecto de subida de App con
reloj y red inventados, y `e2e/subida-limite.spec.mjs` lo mira en el navegador con dos móviles y una nube de mentira que se corta, se
retiene o rechaza. Vigilan que haya una sola subida por cambio, que sin red no se lancen intentos en ráfaga, que nada pase a la cuenta
que entre después ni salga del modo pruebas, y que los dos móviles acaben igual. Leen `public/index.html`: hay que compilar antes.
Pesa 564 s y va repartida.

Toque que espera a su fichero (23/12/2026): `tests/toque-que-espera.test.mjs` retiene `ayuda.js` e `informe.js` y cambia
mientras la cartera, la sesión, la pantalla o el mes; con `AELY_SOURCE_REF=<sha>` corre contra una revisión anterior.
En el navegador, `e2e/toque-que-espera.spec.mjs` y los dos últimos casos de `e2e/otra-cuenta.spec.mjs`.

### Carrusel en Android

Para las regresiones de inercia, filtrar `e2e/carrusel-al-dedo.spec.mjs` con `-g "Inercia de Chromium"`. El grupo abre Chromium completo sin ventana, con el freno de red y la navegación por historial disponible. Comprueba los dos ajustes de movimiento reducido, un nuevo contacto con 95 o 150 ms de espera entre lecturas, la continuación y la inversión, las dos puntas de los meses con historial en ambos sentidos, las metas de Inicio y el arranque si se demora el módulo de Android. El navegador ligero puede ocultar la deriva al soltar. Complementar con `node --test tests/carrusel-android-apoyo.test.mjs`.

Para comparar diez pasadas con carga y una serie de treinta cambios, usar `node tools/movil/carrusel-local.mjs --muestras=10 --series=1 --distancia=213 --duracion=267 --dpr=2.75 --y=390 --gastos=260 --intervalo=620`. Revisar `repetidos`, `retrocesos`, pestaña, centrado y la secuencia completa. Son pruebas de escritorio con la WebView simulada. La latencia y la frecuencia del panel físico se comprueban en el teléfono.

En un checkout preparado, tras `npm run build`, ejecutar en PowerShell desde la raíz. Usar Chromium sin ventana, un trabajador, datos de las fixtures y el freno de red habitual.

```powershell
$pw = 'node_modules/@playwright/test/cli.js'
node $pw test --workers=1 --retries=0 e2e/carrusel-al-dedo.spec.mjs e2e/carrusel-sin-temblor.spec.mjs e2e/gestos-sin-temblor.spec.mjs e2e/swipe-pestanas.spec.mjs e2e/ajustes-entrar.spec.mjs e2e/ajustes-sin-tiron.spec.mjs e2e/hojas-borde.spec.mjs
$env:MC_E2E_ANDROID='1'
node $pw test --workers=1 --retries=0 e2e/carrusel-al-dedo.spec.mjs e2e/swipe-pestanas.spec.mjs e2e/ajustes-entrar.spec.mjs e2e/ajustes-sin-tiron.spec.mjs e2e/hojas-borde.spec.mjs e2e/ola-root.spec.mjs e2e/plan-native-wave.spec.mjs e2e/plan-swipe-segmento.spec.mjs e2e/botnav-esconder.spec.mjs e2e/botnav-indicador.spec.mjs e2e/gastos-fling-sin-tope.spec.mjs e2e/gastos-subs-tiron.spec.mjs e2e/gastos-v5-secciones.spec.mjs e2e/perfil-simetria.spec.mjs e2e/profile-anim.spec.mjs e2e/ux01-layout-shift.spec.mjs e2e/gastos-orden.spec.mjs e2e/gastos-pulsacion.spec.mjs
node $pw test --workers=1 --retries=0 e2e/rebote-barra-inferior.spec.mjs e2e/recibos-prueba-desliz.spec.mjs e2e/plan-seg-barra.spec.mjs
node $pw test --workers=1 --retries=0 e2e/cartera-orden-cuentas.spec.mjs e2e/cartera-orden-brokers.spec.mjs e2e/gastos-orden.spec.mjs
node $pw test --workers=1 --retries=0 e2e/tableta-ancho.spec.mjs --grep-invert "iPadOS 26"
Remove-Item Env:MC_E2E_ANDROID
node $pw test --workers=1 --retries=0 e2e/tableta-ancho.spec.mjs e2e/rebote-barra-inferior.spec.mjs e2e/recibos-prueba-desliz.spec.mjs e2e/plan-seg-barra.spec.mjs
node --test --test-concurrency=1 tests/presupuesto-rendimiento.test.mjs tests/track-asentar-raf.test.mjs tests/carrusel-android-apoyo.test.mjs
node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=7 --series=3 --dpr=4 --intervalo=550
node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=7 --series=3 --dpr=4 --intervalo=340 --y=500
node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=0 --series=0 --rachas=4 --privada=3
node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=0 --series=0 --rachas=2 --bloqueoRacha=50
node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=0 --series=0 --perfiles=1 --bloqueo=0
node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=0 --series=0 --privada=3 --intervalo=340 --y=500 --gcInicial=0
node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=4 --series=0 --y=500 --duracion=66 --distancia=65 --pausaFinal=42
node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=3 --series=2 --intervalo=620 --y=500 --temporada=invierno
```

La segunda pasada anuncia la plataforma Android en el puente de las fixtures y activa `ImplicitRootScroller` en Blink. La primera mantiene la web y los casos explícitos de Android e iPhone. Antes de medir la geometría espera a la página activa y, en Android, al relevo de `data-raiz`. Los casos de `ola-root` buscan una raíz válida y única. La onda del borde se confirma en el dispositivo.

- `carrusel-android-apoyo.test.mjs` hace avanzar por separado el reloj, las posiciones y la entrega del primer movimiento del segundo dedo. Comprueba los turnos de 8,33 y 16,67 ms, el retraso del hilo, la última muestra agrupada al levantar, la barra, el desmontaje y una orden de recuperación pendiente. El reloj artificial solo comprueba decisiones del controlador.
- El reloj también adelanta la caducidad de la primera muestra, retrasa la entrega de X hasta después de levantar y bloquea 50 ms el segundo aviso de dibujo. En ambos sentidos pide la vecina una sola vez. Si se vuelve a tocar entretanto, comprueba que la orden anterior se cancele. Al mantener el nuevo contacto, se ensayan dos lecturas seguidas con retraso y el paso al eje vertical mientras se confirma la última posición.
- Al volver a tocar antes de que termine el viaje a Gastos también se puede querer bajar la lista. El reloj de Node pone el primer movimiento vertical justo después de pedir la parada y comprueba el traslado de la altura. En `carrusel-al-dedo`, Chromium recibe dos pasadas y un tercer contacto. Se comprueba que la página se detiene antes del destino, que conserva exactamente la posición tras 70 ms de apoyo y que bajan más de 100 px con ese mismo dedo. Se mide antes de soltar y al llegar, conservando el scroll de Inicio. El reloj también adelanta la pausa antes de soltar, agrupa la última muestra con el final y comprueba la cancelación al volver a tocar, seguir el arrastre o desmontar. Se comprueba que la muestra que puede llegar junto con la suelta no reactive el anclaje, que el siguiente avance sí lo reactive y que al invertir un ajuste en curso se cancele la orden antigua antes del final del contacto.
- En `carrusel-android-apoyo` se prueban ambos sentidos y la llegada del movimiento pendiente antes o después de soltar. Se verifica el anclaje en cada aviso intermedio, incluso si se invierte antes de llegar al centro o se avanza a otra pestaña. Con el dedo apoyado al final de la inercia se distingue una deriva de ocho píxeles de una de nueve y se comprueba que al esperar se pueda pasar de página, bajar o detener la lista.
- Con el contacto retenido por una tarea, `carrusel-android-apoyo` comprueba la primera vuelta, el paso a la bajada vertical, la parada si el dedo sigue quieto y la frontera de 48 ms desde que se atendió el contacto. La prueba conserva el tiempo original del dedo para calcular su velocidad.
- Al encadenar tres páginas desde lejos, `carrusel-android-apoyo` comprueba en los dos sentidos la retirada de la parada intermedia, durante el arrastre y si la primera posición llega junto a la suelta. Se conserva el control opuesto de la llegada a pocos píxeles del centro.
- Para las inversiones, el reloj puede entregar la primera posición después de levantar el dedo, bloquear el segundo aviso de dibujo y agrupar el último movimiento con la suelta. También se comprueba que un nuevo apoyo anula la corrección que estuviera pendiente.
- En `cartera-orden-cuentas` se lee en Chromium si la lista bloquea el primer movimiento. Se levanta una fila, se desplaza de lado y se comprueba que ni al soltar ni al recibir `touchcancel` se pasa a Plan. La pasada siguiente debe entrar en Plan. En `gastos-orden` se prueba el mismo cambio de dueño del gesto además de ordenar operaciones del mismo día. Las pruebas de brókers cubren la lista de la portada y la pantalla independiente.
- `carrusel-al-dedo`, `swipe-pestanas` y `ola-root` añaden gestos de entrada del navegador. Se comprueban movimiento antes de soltar, interrupción y vuelta sin clic, un solo salto, pulsaciones en la barra y su recuperación, Ajustes, scroll vertical y de chips, diagonal, giro, zoom y reducción de movimiento. Un arco de 30 × 13 px sigue el eje horizontal en Android y tiene que volver exactamente a Gastos. Sigue inmóvil en la vía antigua. Con 65 px y una pausa de 44 ms se revisa el recorrido en ambos sentidos por si la pestaña vuelve y corrige de golpe. Con 460 ms se prueba la rectificación con y sin una posición final adicional. La prueba vertical exige el avance de Y y mantener la pestaña incluso cerca de la diagonal.
- `carrusel-sin-temblor` y `gestos-sin-temblor` siguen cubriendo el motor JS y Ajustes. Despachar eventos DOM fabricados y repartir rAF manualmente no inicia el scroll del navegador. Por eso se complementan con CDP.
- El banco de `tools/movil` usa Chromium completo en modo headless con inercia táctil. Alterna la portada, `bizum-concepto.js` y, cuando existe, `carrusel-android.js` de `git show <sha>:public/…` con los compilados locales. Los demás recursos son idénticos en esta comparación. Con el mismo número de gastos ficticios, bloquea 50 ms de cada 100 ms en la página, desde el primer toque. Emula el dedo en Chromium y comprueba su llegada en la traza de entrada. La [implementación de CDP](https://chromium.googlesource.com/chromium/src/+/main/content/browser/devtools/protocol/input_handler.cc) puede esperar el estado visual del renderer al inyectar eventos táctiles uno a uno. Esa espera también frenaría el dedo de prueba.
- `umbralMs` va desde el primer `MOVE` recibido por Chromium hasta `GestureScrollBegin`. `desdeMovimientoMs` cuenta desde ese mismo `MOVE` hasta la primera entrega distinta. `inicioMs` va desde `GestureScrollBegin` hasta la primera entrega de dibujo con X distinta. `repetidos` estima los intervalos vacíos entre posiciones distintas a resolución física. Usa el desplazamiento del compositor en Android y las escrituras de estilo en el motor previo. Comprueba también `entradas`, `huecoDedo`, `antes` y `despues` (px CSS/ms), `retrocesos` y `finalX`. Con `--pausaFinal=42` el dedo se detiene a propósito. Las repeticiones incluyen esa parada. `huecoEntreMovimientos` permite distinguirla de las demoras de entrada. La traza aproxima lo entregado a la pantalla virtual. No mide la presentación del panel.
- El recorrido de referencia va de Gastos a Plan. Los perfiles parten de Plan. El lector conserva también las posiciones positivas entre Inicio y Gastos para detectar si el desplazamiento sobrepasa el destino y luego vuelve. Las actualizaciones de otros elementos también pueden dar X igual a cero. Esa coordenada se excluye de la traza, así que para confirmar una llegada exacta a Inicio hace falta consultar la página. Si se rehace la caja de desplazamiento, la posición real de la página puede cambiar sin otro avance en esa traza. En esos casos contrasta el dibujo y la geometría final.
- `--perfiles=1` repite las siete trayectorias de los dos controles de temblor en ambos sentidos desde Plan. Se envían las posiciones del dedo a 120 muestras por segundo. El emulador las redondea a px CSS. El dibujo sigue la frecuencia del navegador. La salida da el objetivo `obj`, el sentido del dedo `dir`, la velocidad con el signo de la X del scroll y `cinta`, los pares de milisegundos respecto a levantar y X en puntos físicos de cada cambio dibujado. En el caso `vuelve` se espera que haya retroceso. Al bloquear el hilo, la base puede no dibujar la ida. Si hay menos de cuatro posiciones distintas se conserva la cinta, se marca `sinTrayectoria`, se observa el destino en el DOM y se dejan a `null` las repeticiones y los retrocesos. No se aplica a una máquina de 60 Hz el límite de paso por imagen de la prueba de 120 Hz.
- La serie de 30 pasadas sin bloqueo prepara las mismas pestañas y recoge objetos antes de empezar. Dura 182 ms por arrastre, tres en cada sentido. `ms` compara el intervalo medio de dibujo en los primeros 330 ms de los gestos 3 y 30. `capasEnCurso` y `maxCapas` son la mediana y el máximo durante esos dibujos. Se guarda también la lectura final, que a veces coincide con el reposo. `pasos` es la página más centrada y `marcadas` la que indica la barra. `--y=500` inicia en la lista, `--intervalo=340` encadena antes de acabar la inercia y `--cpu=6` ralentiza el renderer de las pruebas individuales.
- Se distinguen el heap instantáneo, los objetos vivos JS + Blink tras GC y la memoria privada del proceso de la página. El tercero de los gestos para el control de objetos vivos se mide repitiendo el prefijo en otro contexto. Así no se interrumpe la serie para recoger memoria. `--privada=3` repite tres series independientes con dos volcados ligeros de contadores del proceso de la página, sin forzar otra recogida en los volcados. Por defecto se recoge antes de empezar. `--gcInicial=0` deja al navegador decidir también al principio. La demora del volcado figura en la salida. Quedan fuera la RAM de la GPU y la de otros procesos. No se guarda la traza.
- `--temporada=invierno` o `--temporada=navidad` comprueba que las diez animaciones `seasonDrift` del fondo estén en marcha. Con `--intervalo=620` hay 18 segundos completos de gestos. `fondo.porSegundo` cuenta entregas a la pantalla virtual por segundo y `fondo.reposo` otro segundo al terminar. Es una señal global del compositor, sin bucle de dibujo de la prueba. No prueba que cada elemento haya cambiado ni mide el panel del teléfono.
- `--rachas=4` hace cuatro series con la semilla 7 y los recorridos de los 40 gestos de `gestos-sin-temblor`. Aquí Chromium recibe la entrada y decide cuándo dibuja. Se anotan por separado la selección tras levantar, la página más próxima al centro antes del toque siguiente, las aperturas de Ajustes y el destino final. Con reanudaciones desde unos 75 ms entre dedos puede no dar tiempo a centrar todas las páginas intermedias. Con `--bloqueoRacha=50` se añade una tarea de 50 ms cada 100 ms durante toda la racha. La fase respecto a cada gesto va cambiando. Se mantienen los guardianes del motor JS, que sí pueden repartir manualmente cada fotograma.
- La [prueba por USB](../tools/movil/README.md) contrasta el reloj, las entregas de ventana y lo observado por JS con el teléfono real y sin grabar. Con `-Accion cruce` se repite la lista vertical entre cambios de pestañas en cuatro pasadas de 24 s. Se compara la petición de frecuencia activada y desactivada con y sin los dos bucles de diagnóstico. La prueba de JVM es `CadenciaGestosTest`, con `:app:testDebugUnitTest`.

#### Historial de la vía JS

Carrusel pegado al dedo (26/12/2026): `e2e/carrusel-al-dedo.spec.mjs` mueve el dedo por CDP y comprueba que la página se mueve
antes de soltar, que en diagonal espera, que tocarla en marcha la para y que en iPhone el umbral no cambia. Las medidas, en
`docs/LAG-DESLIZAR.md`. `e2e/carrusel-sin-temblor.spec.mjs` reparte él los fotogramas (120 por segundo) y mira dónde queda la
página en cada uno: ni frenazo y acelerón al soltar, ni salto al llegar, también con un ancho de pantalla con decimales.
`e2e/gestos-sin-temblor.spec.mjs` mira lo mismo en Ajustes y en cuarenta gestos seguidos cogiendo la página en marcha, y que al
soltar afloje desde el primer fotograma: ni un tramo a velocidad fija, ni cambios de golpe, ni más de 520 ms para el 99 % del camino.

Textos de las versiones de antes (26/12/2026): `tests/textos-version-prod.test.mjs` comprueba que `public/i18n/*.json` conserva los que piden
las versiones que puede tener puestas un móvil, porque su service worker recibe estos textos antes que la portada. Cuáles son
está en `tests/textos-prod.mjs` y se cambia al publicar en producción.

Cuadre contra el banco (26/12/2026): `tests/helpers/banco-a-cifras.mjs` pasa un extracto inventado, tal como lo manda el banco, por la
cadena de una sincronización, un día tras otro, y mira que Inicio, Gastos, Plan, el widget del servidor y otro móvil digan lo mismo.
Cada cambio que protege una prueba se deshace en memoria y su caso tiene que caer. `tests/traspaso-conjunta.test.mjs` vigila que pasar
dinero a la cuenta de los dos no sea un gasto y que, con cualquier duda sobre a quién va, se quede como estaba.
`tests/paga-extra-mes.test.mjs` vigila que la paga extra y los atrasos de convenio no devuelvan margen, y que una venta, un Bizum o
una persona cualquiera que lo diga cuente como antes. `tests/comision-cajero.test.mjs` vigila que lo que cobra el banco por sacar dinero
sea un gasto y no mueva el sobre de efectivo, y que la retirada siga sin serlo aunque nombre su comisión.


Plan, días de calendario (30/12/2026): `tests/plan-enlazado-y-dias.test.mjs` incluye cambio de mes/año, hora de Madrid y esta semana; `e2e/plan-403-dias.spec.mjs` abre Plan en Mi ciclo a 360 px. El día contable no cambia.

Plan, ingreso enlazado a mano (30/12/2026): la fila y la ficha acreditan la llegada, sin cambiar `flowLlegoIn`; se comprueba estado anterior, saldo y tres fechas en `tests/plan-enlazado-y-dias.test.mjs`.

Plan, saldo inicial (30/12/2026): `tests/plan-ya-tenias.test.mjs` comprueba la lectura bancaria, cuenta inequívoca, movimientos vivos y conciliación al céntimo, recibo anterior pendiente, negativo sin lectura y los campos contables previos intactos. `e2e/plan-403-dias.spec.mjs` contrasta cabecera y hoja a 360 px; la línea no aparece si el saldo inicial no se puede acreditar.

Plan, importe de la proxima nomina (30/12/2026): `tests/nomina-si-otro-importe.test.mjs` prueba respuesta antigua y nueva, dos respuestas, deshacer incluso desde cliente anterior, edicion posterior, lectura y cambio de mes. Registro duradero y materializacion al abrir el mes siguiente; los importes del mes cobrado se conservan. Se cubre la linea y el deshacer tras recargar en `e2e/plan-403-dias.spec.mjs`. Limite legado: una edicion anterior a la migracion que difiera mas del 2 % no se distingue de una ficha no editada; se adopta una vez con deshacer visible (decision del coordinador), la edicion posterior manda.

La edicion de la proxima cantidad usa su valor proyectado en los editores y guarda solo ese periodo futuro. La prueba comprueba tanto antes del vencimiento como despues de cobrar, sin reescribir los centimos del mes anterior.
