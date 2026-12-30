## Estado: fusión a tres vías entre móviles de la misma cuenta (03/12/2026)

Antes, `syncFromCloud` (11) daba el estado ENTERO al lado con `_savedAt` mayor, que es el reloj del móvil: si A subía una deuda después de que B cambiara un saldo, el saldo de B se perdía sin aviso, y un reloj adelantado ganaba siempre. Ahora, con base fiable, las claves sin sincronización propia se deciden contra la base con `fusionarEstado3(base, local, nube, opts)` (00, junto a `mergeExpenses`), una función pura probada en `tests/state-merge-3way.test.mjs`.

- **Base**: `_stateSync = {owner, revision, base, conflictos}`. La base es lo último que este móvil vio de la nube al bajar (`estadoSyncPull`) o lo que subió con ACK (`estadoSyncAck`), en forma `estadoSyncBase` (slimForCloud sin las claves de fuera). Vive solo en el móvil: no sube (slimForCloud), ni va a la copia diaria ni al export, se borra al cerrar sesión y su cambio no dispara otra subida (`goalSyncMetadataOnly`).
- **Reglas por clave**: solo cambió un lado → ese lado; igual en los dos → lo local tal cual. Cambiaron los dos: listas con `id` único → por id (alta se queda; baja con el otro lado sin tocar = baja; baja contra edición = se queda la edición, como Metas y las lápidas versionadas de deuda; misma fila editada en los dos = la fila ENTERA del `_savedAt` mayor, porque sus campos de dinero van juntos). Objeto plano (`settings`) → lo mismo una clave más abajo. Escalar o lista sin ids → gana `_savedAt` como antes.
- **Grupos**: `_netoUnaCuenta` va con `accounts` y `trRecompensas` con `investments`. Si cada lado trae una marca distinta, el grupo entero va al más nuevo.
- **Conflictos**: cada decisión por `_savedAt` con los dos lados cambiados se apunta en `_stateSync.conflictos` (los de la última bajada, máximo 50). No hay UI.
- **Sin base fiable → lo de antes, exacto**: primer pull, base de otro titular, fresh login, `dropTx`, Metas mandando la nube entera (`cloudOnly`) o `_dataVer` distinto en cada lado. Nunca se inventa una base.
- **Fuera (sigue su camino de antes)**: expenses, bankTx, obAbsorbed*, goals/_goalSync/reservaLog/settings.reservaRules, fixed/debts/debtDeleted/_planSync (Plan ya es a tres vías), deleted(At), reciboBorrado(At), reciboNo(At), gemelos, históricos de saldo y valor, _historyOwner, settings.pr6Fotos, settings.profile, ahorroMes y los sellos `_savedAt`, `lastSync`, `lastBackup` y `_dataVer`. La lista está en `ESTADO3_FUERA` (00).

### Sondeo: B ve lo de A sin reiniciar (03/12/2026)

- **Qué**: con la app visible, cada `STATE_PEEK_MS` (45 s) y al volver a primer plano (`visibilitychange` o `appStateChange`), `cloud.peekStateRevision()` (00) pide solo `updated_at`. Si `estadoSondeoCambio(conocida, nube)` (revisión real y distinta de `cloudUpdatedAtRef`, que mueven las lecturas y los ACK propios) → `syncFromCloud(s, {sondeo:true})`, que fusiona a tres vías como cualquier bajada. Igual → nada: ni render ni escritura. Sin fila (null) tampoco se baja.
- **Puerta pura `estadoSondeoToca`** (00, `tests/sondeo-estado.test.mjs`): no mira sin sesión o de otro titular, sin red, en pruebas (`mcSandbox`/transición), oculta, con una lectura en vuelo, sin lectura válida de este titular (lo resuelve el camino de siempre), con la subida esperando su debounce (`cloudPushPendingRef`) o con una escritura en vuelo (`pendingWrites`). Lo local sube primero; si choca, el CAS relee y fusiona.
- **Coste**: un móvil visible añade ~1,3 GET por minuto de una fila sin datos; oculto, cero. Un fallo dobla la espera (`estadoSondeoEspera`) hasta 5 min y no avisa; `sondeo:true` calla también el toast de error de la bajada. El de nube con formato inválido se sigue enseñando (es un aviso de datos, no de red).
- **UI durante la bajada**: `syncFromCloud` solo cambia el estado de la cartera; no toca qué ficha está abierta. Probado con la hoja «Añadir bien» a medio escribir (e2e, caso e): sigue abierta y con su texto. Las demás fichas no están probadas una a una; una que pinte su borrador desde el estado de la cartera vería el valor nuevo.
- **Prueba**: `e2e/dos-moviles-convergen.spec.mjs`, dos contextos contra una nube en memoria con CAS por `updated_at`; el test acorta los 45 s envolviendo `setTimeout` en su contexto (como fin04 con el debounce), sin global nuevo en producción.
- **Con dos correos** (la invitada lee la cartera de X) vale igual desde el 05/12/2026: hasta entonces la invitada desempaquetaba lo de X con su uid y no adoptaba nunca la fila, así que ni sondeaba. `e2e-ios/dos-correos.spec.mjs` («R11 sin volver») lo vigila.

**Límites.** El estado se baja al arrancar, al iniciar sesión, tras un conflicto de CAS y con el sondeo de arriba (hasta 45 s de retraso con las dos apps abiertas; no hay Realtime). Una misma fila editada en los dos móviles se queda con la del reloj mayor (no campo a campo). Un móvil con una versión anterior sigue ganando entero por `_savedAt` al bajar. Tras fusionar, `_savedAt` es el del lado que ganaba entero, no la hora de la fusión. Las derivaciones del arranque (`seedFlows`, `reconcileTR`…) pueden hacer que lo local difiera de la base sin edición del usuario: en el peor caso esa clave se decide por `_savedAt`, como antes.

### Cartera compartida con dos correos: identidad `u` y dueño de datos `du` (05/12/2026)

Diseño completo y riesgos en `docs/ios/CARTERA-COMPARTIDA.md`. Aquí, el flujo de datos tal como está.

- **Dos uid.** `u` = identidad (sesión, quién lee, CAS, sondeo). `du` = de quién son los datos:
  `mcDataUid(session)` (00-core.js:1740) devuelve el titular apuntado en `mc_datos_dueno` (`MC_DATOS_KEY`, 00-core.js:1730) para esa
  identidad o `u` si no comparte (`mcDataUidDe`, 00-core.js:1735); `cloud.datosUid` lo expone
  (00-core.js:2568). Sin delegación `du===u` y nada cambia.
- **Quién apunta el dueño.** Solo la pregunta de arranque `datosPregunta` (11-app-main.js:879), que
  llama a la RPC `datos_mi_dueno` y, si la respuesta cambió, baja la otra cartera como un inicio de
  sesión (`freshLogin`), nunca con un push del estado vacío. Si falta la 0035 la RPC no existe y se
  sigue con `u`.
- **Cómo llega al servidor.** El `fetch` del cliente añade `x-aely-datos: <du>` cuando `du!==u`
  (00-core.js:1840, salvo `prices` y `help-assistant`); la RLS de la 0035 (permisiva por membresía +
  restrictiva por cabecera) deja solo las filas de ese titular, y las Edge Functions de banco y
  broker usan `uidDeDatos` (`_shared/datos.ts:33`).
- **Puerta común.** Lo local de la invitada nunca llega a la fila de X: `mcLocalEsDeDatos`
  (00-core.js:1770) decide si lo local es de X y, si no, `mcApartarLocal` (00-core.js:1776) lo guarda
  entero en `micartera_v3_apartado` y la base queda marcada `_sinBase` hasta adoptar la fila de X.
  Detalle y límites en CARTERA-COMPARTIDA.md §10.
- **Otra cuenta en el mismo móvil (4.26.302).** La misma puerta corre al entrar, antes de leer la nube
  (`mcApartarSiAjeno`): lo de la cuenta anterior se aparta y vuelve con ella, con la última base vista
  (`_baseSalida`) para subir lo que quedó pendiente. Las marcas de bróker van por cuenta en
  `mc_brk_cuentas` y `brkPuente` (06) niega la sesión nativa a quien no es su dueño. El móvil guarda una
  sola sesión por bróker. Borrar la cuenta borra su copia (`mcOlvidaCuenta`).
- **Qué se desempaqueta con qué uid.** La fila de X trae las colas de absorción y las bases de
  Metas/Plan a nombre de X, así que `syncFromCloud` y `commitCloudRead` usan `du` para `ob*`,
  `goalSyncPull` y `planSyncPull` (11-app-main.js:961, 1002, 1003). Con `u` la invitada no adoptaba la
  cartera de X ni sondeaba (arreglado el 05/12).
- **Convergencia: sondeo de 45 s, sin Realtime.** El mismo sondeo de arriba (`STATE_PEEK_MS`,
  00-core.js:5234; puerta `estadoSondeoToca`, 00-core.js:5245; efecto en 11-app-main.js:1841). Un
  gasto o un ajuste de A mueve la revisión de `app_state`; B lo ve en el siguiente sondeo con la app
  visible o al volver a primer plano. No hay suscripción Realtime ni migración de publicación.
  Lo prueba `e2e-ios/dos-correos.spec.mjs` (dos contextos WebKit, nube en memoria con CAS y una RLS
  de juguete por `user_id`; no toca la BD real).
- **Hoja Ajustes › Cuenta › Compartir cartera** (`src/modules/19-compartir-datos.js` la puerta, `src/lazy/compartir-datos.js` la hoja,
  `CompartirDatosSheet`; fila en 10-app-components.js:3220, montaje en :3362, solo con sesión y nube).
  Casos: sola (Invitar / Tengo un código), titular (miembros con Quitar + Invitar a otra persona),
  miembro (desde cuándo + Salir), sin la 0035 (aviso) y sin red (Reintentar). Usa las RPC de la 0035
  envueltas en `cloud` (`createDataInvite`, `joinDataShare`, `leaveDataShare`, `kickDataMember`, en
  `CLOUD_WRITES`) y la lectura `cloud.dataMembers()`. Unirse o salir no apunta el dueño: avisa,
  cierra la hoja y recarga a los 800 ms; el arranque lo apunta. Unirse hace antes `backupState`.
  Prueba: `e2e-ios/compartir-datos.spec.mjs` (iPhone y iPad).

Candidata de entrada propia: writer singular setIncomeOwnTransfer en CLOUD_WRITES, CAS/ACK por fila y resultado parcial en operación secuencial. No incorpora marcas a source ni cambia schema; inversa individual. [Contrato y concurrencia](briefs/own-transfer-income-manual.md).

## Saldos sin leer: `obSinSaldo`, `cuentaSinLeer` y `saldosSinLeer` (4.26.312, 22/12/2026)

- **El problema**: una cuenta recién conectada llega sin saldo y su `value` es 0. Restarle los gastos y los recibos del mes daba miles de euros en negativo con aspecto de dato bueno.
- **`cuentaSinLeer(a)`** (`00-core.js`): conectada y sin ninguna huella de lectura. Vale 0 en las sumas, no se le resta nada y en pantalla es «—». Una cuenta leída alguna vez, aunque su saldo sea viejo, no entra aquí.
- **`state.obSinSaldo`** (`08-motor-bank.js`): las cuentas que el banco anunció sin saldo y la app aún no ha creado, como `{aspsp,ent,key}` y sin importes. Se rehace en cada lectura, viaja en la copia y en la fusión entre móviles la decide `obAccounts`.
- **`saldosSinLeer(state)`** junta las dos cosas por banco y es la única fuente de «Falta el saldo de X». `ningunSaldoLeido(state)`: no hay ni un saldo conocido, y entonces el total es «—», también con deudas o inversiones.
- **En `totals`** (`11-app-main.js`), un banco con una cuenta sin leer no aparece en `bankBal`, `projectedByBank` ni `minByBank`: quien pregunta por él encuentra que no hay dato, no un 0. Así «¿Te llega?» puede decir «—», o lo que falta en otro banco que sí se conoce.

## Mis bancos: pantalla hija y vuelta al origen (ronda R2 de bancos, 18/11/2026; entrada de antes desde el 19/11)

- `BankPanel` (10) es un `.settings-push.v4-banks-push` que monta **App** (11), no Ajustes: entra por la derecha, sale con ‹, atrás o arrastre (`useEdgePageClose` con `opaca`: sale solo con `transform`, sin fundido, para que no se lea Ajustes a través).
- Por dentro (D1, 19/11): la lista de bancos (`.bk-row`, logo en baldosa de 44 px y anillo solo si caducó o caduca pronto, fechas en relativo con `bkHace`/`bkCaduca`), la ficha de cada banco en hoja (`.bk-ficha`, sustituye al acordeón) y la hoja Conectar (`.bk-pick`: logos, «Otro banco» con el buscador, y los brókers con conexión propia). Atrás va por pasos: hoja → pantalla → origen (y dentro de Conectar, «Otro banco» → baldosas). Los chips «¿Qué brókers usas?» ya no existen: un bróker se añade desde Conectar. Inversiones usa las mismas filas (`.bk-row[data-broker]`): Trade Republic, MyInvestor y el CSV de Revolut abren su ficha (`data-bk-ficha="<ent>"`) con su conexión dentro (`.bk-flow`); Revolut sale una vez, y si está como banco su CSV vive en esa ficha. El estado de un bróker («Al día», «Sin conectar», «Sesión caducada») y el ✓ de Conectar salen de la misma fuente: TR, del puente del móvil (`status()` y el evento `mc-tr-status`); MyInvestor, de `myinvestor_links` en la nube. IBKR y Kraken (conexión por API, 4.26.246) salen en Conectar como baldosas que lanzan el evento `mc-open-broker-api` `{ent}`; lo atiende `BrokerApiSection` (06), montada bajo Inversiones: si ya está conectado despliega su tarjeta y, si no, abre la hoja de alta (4.26.247; antes nadie escuchaba el evento).
- En Ajustes la entrada es la de siempre (19/11, a petición suya): el grupo «Bancos» con su resumen y dentro «Gestionar mis bancos» (`[data-bank-manage]`), que dispara `mc-open-banks` con `origin:"settings"`. La fila de un toque «Conexiones» de la R2 ya no existe.
- Toda puerta dispara `mc-open-banks` (`detail.focus`, `detail.origin`). App guarda `banks={origen,focus,accion}`: el origen es `settings` si Ajustes está abierto o lo pide su fila; si no, la pestaña de delante. Desde Cartera ya no se abre Ajustes debajo.
- Al cerrar, `BankPanel` llama `onClose(accion)`. Solo con acción (conectar TR por `mc-tr-status` con `ack`, o la vuelta de autorizar un banco) App avisa y resalta la fila del origen (`.cx-vuelta`, 1,8 s): la cabecera del grupo «Bancos» de Ajustes (`[data-bank-grp] > .set-row`, la que lleva el resumen) o la cuenta de ese banco en Cartera.
- Autorizar sale de la app: `connect` deja `sessionStorage.mc_bk_vuelta` = `{n,k,o}` y `bank|ok` / `?bank=ok` (`vueltaDelBanco`) reabren Mis bancos con ese banco y el mismo origen.
- El resumen del grupo «Bancos» se entera de la lista por `mc-bank-links`, que emite `BankPanel` al cargarla.

## Confirmación de traspaso propio (candidata, 01/11/2026)

Antes de mostrar la pregunta, `cloud.canConfirmOwnTransfer` comprueba sesión y ambas filas por owner/UUID y foto exacta. Sólo hace lecturas; no llama a los guards de subida que pueden liquidar absorciones. Una identidad local válida puede diferir de la remota: no se busca un gemelo por parecido, no se realinea el UUID ni se remapea el orden. La acción sólo se pinta con una comprobación positiva del plan actual; mientras la lectura está pendiente, falla o supera diez segundos, o los UUID no coinciden, permanece ausente. La elegibilidad local se recalcula en cada render; una firma JSON del plan completo (propietario, ambas fotos íntegras y cuentas) conserva su referencia cuando sólo cambia estado ajeno, evitando repetir lecturas. Los cambios semánticos, de relaciones de pago, cuentas, propietario, modo o cierre invalidan la oferta y descartan respuestas anteriores, incluso si se reabre el mismo movimiento. Al pulsar vuelve a comprobar antes de abrir `askChoice`. El modo pruebas valida únicamente su pareja sintética y no consulta este sondeo remoto.

La disponibilidad de la pregunta no es un acuse ni reserva la fila: el writer final conserva sus relecturas, CAS y ACK. El sondeo no añade marcas persistidas ni cambia dinero. Cobertura R4 específica: UUID divergente de salida/entrada, lectura pendiente/fallida, cambio remoto entre habilitar y pulsar, y respuestas tardías tras cambiar propietario/cuentas/importe o cerrar y reabrir la ficha; control positivo y sandbox separados.

`ownTransferPlan` congela owner, ambas filas y cuentas conocidas. La coincidencia es solo una oferta: UUID únicos, fuentes OB, signos opuestos y céntimos exactos, bancos distintos, entrada categorizada como traspaso, como máximo dos días civiles `Europe/Madrid`, unicidad en ambos sentidos y salida sin recibo/cuota/meta. No usa el nombre como prueba ni aprende reglas sobre otros movimientos.

La ficha usa `askChoice` del host de confirmaciones existente: valores `yes`/`no`; Escape, Atrás, fondo y Cancelar devuelven `null`. `cloud.decideOwnTransfer` pertenece a `CLOUD_WRITES`, exige owner y fotos remotas por UUID, revalida estado antes de enviar, hace CAS de todos los campos leídos de la salida y exige un único ACK exacto. SÍ escribe solo `cat`; NO solo `source`. Un ACK de salida sigue siendo válido si cambia después la contraparte: la relectura detecta el límite, no deshace dinero ni escribe en la entrada. Un cambio de sesión o de la salida local impide aplicar el acuse a otro contexto.

El rechazo viaja en `#ownno` antes del ordinal final, se deserializa y se conserva de forma monótona al refrescar o consolidar el mismo UUID. No se propaga por semejanza a otro UUID. `expenseSourcePatch` protege las escrituras de banco, duplicado y recibo con lectura y CAS. Las cuotas conservan literalmente su comportamiento anterior: la marca local se aplica sin esperar a la nube y su escritura se envía después. `setExpenseDeuda` y la rama de `setExpenseCat` que quita deuda son idénticos a la base `d7f2c9ad`; no usan esa protección ni se añade otra en segundo plano.

**Límite aceptado expresamente en la revisión R5:** esos dos writers restaurados, dentro de esta candidata nueva, pueden borrar un `#ownno` remoto que la copia local todavía desconoce. El serializer sí conserva un NO conocido localmente. El efecto de perder la marca es volver a ofrecer la pregunta, nunca confirmar el traspaso ni mover dinero por sí solo. Este límite es distinto del de un cliente antiguo; ambos se documentan, sin presentar el primero como una propiedad de todos los writers actualizados.

La protección contra un pull iniciado antes del ACK de SÍ vive en un `WeakMap`, sin añadir campos persistidos a la salida. No impide una corrección posterior. No hay garantía atómica entre salida y entrada ni frente a clientes antiguos; ambos límites están aceptados y constan en CHANGELOG. Cobertura dirigida: `tests/own-transfer-confirm.test.mjs` y `e2e/own-transfer-confirm.spec.mjs`.

Los writers de banco, duplicado y recibo resuelven con `{acknowledged:true,rows:[{id}],alreadyApplied:false}` tras un UPDATE protegido y acuse exacto. Si todas las marcas de recibo ya coinciden, éste devuelve `alreadyApplied:true` sin UPDATE, después de validar UUID, propietario, foto completa y autorización vigente; no escribe de nuevo para demostrar el mismo estado. El doble de pruebas respeta la proyección de `select`. `expenseSourcePatch` compara la foto semántica completa desde el primer intento y permite un único reintento si se añadió exactamente un `#ownno` sin otro cambio. El cero posterior, la relectura fallida y el conflicto semántico se propagan como error. Este contrato de acuse no se aplica a las cuotas.

Los estados de escritura de la ficha se indexan por owner/UUID y cada operación sólo puede limpiar su propio estado. El aviso y el pie de confirmación pertenecen a acciones que la persona inició en esa fila; las cuotas automáticas no crean estados de error de ficha. La recuperación de SÍ/NO llama al pull real y concilia la decisión esperada contra la salida actual, también cuando el pull se adelanta al rechazo. `ownTransferOutgoingValid` vuelve a comprobar elegibilidad, lápidas y vínculos durables externos después del ACK y al aplicar: `fixed.paymentProofs` puede cambiar sin modificar el objeto expense. Esta comprobación no revierte el UPDATE ya enviado ni convierte un conflicto saliente en una carrera aceptada de contraparte.

En la ficha, `runSourceAction` espera el acuse y la sesión dentro de un plazo de diez segundos, revalida la foto del movimiento y sus vínculos y sólo informa éxito si el reducer se aplicó. Las acciones incompatibles de la misma fila se serializan. `Actualizar movimientos` llama al pull real de gastos; no borra el aviso si falla. `setCuota` y el efecto automático recuperan los cuerpos de la base: marca local inmediata y envío remoto posterior, sin veto por ACK, timeout, fila ausente o UUID local distinto del remoto. La recategorización que quita deuda conserva su reparación `catStale`/`recat`, y la separación de gemelos conserva la reparación del pull.

### Mapa de escrituras de movimientos y conservación del rechazo

Todas las entradas de persistencia de `expenses` del cliente viven en `cloud` (`00-core.js`). Los callers no escriben directamente en la tabla; los motores, el pull y las pantallas invocan estas mismas entradas. El mapa distingue conservar un NO local de proteger uno remoto desconocido:

| Writer y callers | Tratamiento de `source` y de `#ownno` | Acuse, guard y límite |
| --- | --- | --- |
| `addExpense` / `subirGasto`; `addExpensesBatch` desde importación histórica | Serializan el NO local con `expenseSourceForCloud`. `upsert` con `ignoreDuplicates:true` no sobrescribe una fila existente. | No es reparación de `source` remoto. Si `subirGasto` detecta recibo ya existente, usa `setExpenseRecibo`. |
| `setExpenseBank`, ficha `setBank` | Reconstruye el banco; `expenseSourcePatch` conserva NO remoto leído y protege cambios concurrentes. | CAS semántico y ACK; la acción manual espera y revalida su foto. |
| `setExpenseDup`, decisión manual de gemelos, reparaciones de gemelos y del pull | Reconstruye `#dup`; mismo helper y protección de NO. | CAS y ACK. La acción explícita espera; las reparaciones existentes siguen enviándose en segundo plano. |
| `setExpenseRecibo`, ficha, motores de recibos, Plan y `syncCloudExpenses` | Lee las filas compatibles por atributos y banco, conserva los sufijos remotos y pasa la foto a `expenseSourcePatch` si cambia la marca. | CAS y ACK al escribir; `alreadyApplied:true` sin UPDATE si todas las filas ya coinciden y se validan. La ficha revalida su intención; motores/Plan conservan su circuito previo de envío. |
| `setExpenseMeta`, `persistMetaWrite` en ficha | Conserva los sufijos leídos, incluido NO; discrimina ordinal/referencia y compara `source` antes del UPDATE. | Devuelve número de filas escritas o ya iguales; `metaPend` sólo se retira con `ackMetaWrite`. No usa el nuevo helper. |
| `setExpenseDeuda`, `setCuota` y efecto automático de App | **Writer idéntico a base.** Serializa NO local; puede borrar NO remoto desconocido. | La marca local no espera ACK. La ausencia de fila remota no veta el chip ni la exclusión de gasto. Límite R5 aceptado: sólo puede reofrecer la pregunta. |
| `setExpenseCat` al quitar deuda, ficha y reparación `recat` | **Rama idéntica a base.** Reconstruye `source` sin deuda; conserva NO local, puede borrar NO remoto desconocido. | Mantiene `expenseCloudEq`, conteo de filas y `catStale`/`recat`. Mismo límite R5 explícito; sin protección adicional de fondo. |
| `setExpenseCat` sin quitar deuda; `confirmExpenseWithdrawal` | Sólo cambian `cat`, no `source`. | Conservan el NO remoto al no escribir ese campo; la retirada mantiene su CAS y revalidación propios. |
| `decideOwnTransfer` desde la pregunta de ficha | SÍ sólo `cat`; NO sólo `source` con el rechazo. | Foto completa, owner, UUID, CAS, ACK exacto y guards de salida. La contraparte no se escribe ni hay transacción entre ambas filas. |
| `setExpenseNoCard`, `setExpenseNote`, `renameExpense` | No escriben `source`. Renombrar compara la foto remota; su alta opcional delega en `addExpense`. | Sin modificación del rechazo; se mantienen sus contratos originales. |
| `deleteExpense`, `deleteExpensesByIds`, `settleObAbsorbed` | Borran filas según sus contratos; no reconstruyen `source` ni transportan un NO a otra identidad. | Son borrado/absorción, no una garantía de conservar una fila eliminada. |

`expenseFromRow`, `refreshExpenseFromCloud`, `mergeExpenses` y el guard temporal de SÍ son lectores/reconciliadores locales, no writers remotos adicionales. `pushState` y copias de seguridad guardan sus documentos, no actualizan `expenses.source`. El blindaje `CLOUD_WRITES` sigue anulando toda escritura de nube en modo pruebas; la decisión de traspaso en ese modo se aplica sólo a su estado local de pruebas y no presenta un acuse remoto ficticio. Este mapa acredita el cliente de esta candidata, no servidores ni aplicaciones antiguas.

## FIN29/30: alias de nombre separados del borrado (candidata local, 28/10/2026)

## Aportación mensual TR: flujo de confirmación separado (candidata 01/11/2026)

La nueva acción de la ficha confirma solo una fila por UUID y titular. El cliente lee la fila
remota, condiciona el UPDATE de `cat` a su foto completa y exige exactamente una fila de ACK,
incluidos origen, fecha, importe, comercio, nota y nombre original. Los campos NULL se filtran
con `is(null)`. Cero filas, error, cambio de sesión o de la fila local no acreditan confirmación.
El writer está en `CLOUD_WRITES`: sandbox impide la consulta. No cambia esquema ni backend.

No pasa por el selector genérico de categoría: conserva efectivo, participaciones, valor,
coste, recompensas, fijos y cuotas. La pregunta para una fila opaca es «¿Es tu aportación
mensual?». Aceptarla no aprende un patrón por «Movimiento» o por importe. Si el banco aporta
un destino semántico inequívoco en concepto/nota (ISIN, nombre del fondo o plan), la aceptación
explícita guarda una autorización versionada independiente de `monthlyInvest` después del ACK
y del guardado partido con lectura de disco. Un fallo de persistencia no habilita el automatismo.

La recurrencia nueva compara el campo y valor original completos (solo normaliza espacios/caso),
misma cuenta/bróker, débito en céntimos exactos del importe confirmado por la persona, BOOK y
días 1-5 no futuros. La fila y la transacción deben coincidir entre sí y, en cada recurrencia,
con ese importe consentido; no hay un importe fijo ni tolerancia de un céntimo. No usa notas
editadas, tarjetas/MCC de compra, filas ambiguas o fecha anterior al consentimiento; confirmar
una fila de noviembre en diciembre no autoriza un 3 de diciembre ya pasado. Los pulls que
cambian el permiso lo invalidan, sin mezclar datos financieros ni habilitarlo desde configuración.
Las comparaciones de permiso durable y propósito son canónicas, también en claves anidadas:
el orden devuelto por jsonb no cambia el consentimiento. La evidencia por ISIN exige dos letras,
nueve alfanuméricos y un dígito de control ISO 6166 válido; un código mal formado o con control
incorrecto aislado no acredita destino semántico.
Solo los IDs cuya categoría cambia por este plan omiten la compra virtual del sync; la ruta
legacy conserva sus efectos. El puente sigue aportando posiciones/cash; OB, los movimientos y, si
el puente no ha leído el efectivo en 30 días, también el efectivo.

El plazo de 10 s en Gastos retira la confirmación local, pero no puede deshacer un UPDATE ya
enviado. Si termina tarde, la siguiente lectura de gastos vuelve a leer la nube y converge,
también tras una lectura fallida; no reenvía la confirmación ni aprende permiso sin ACK y
guardado durable. Las pruebas ejecutan la carrera real de Gastos, el writer y `syncCloudExpenses`
con transporte y relojes sintéticos. En el caso preexistente de CAS perdido por importe remoto
cambiado, el sync intenta un backfill con el mismo UUID: `addExpense` usa ignoreDuplicates y
el conflicto de clave primaria no sobrescribe la fila. No se modifica ese flujo en esta tanda.

**Límite expreso:** el reconocedor legacy por `monthlyInvest` y su prueba MCC 5411 se conservan.
Por eso esta candidata no demuestra ausencia global de clasificación sin consentimiento ni
corrige la simulación de cierre. El riesgo y la decisión pendiente del dueño están en BACKLOG.
Las pruebas usan sobres sintéticos; no acreditan que TR real entregue notas de destino ni una
aceptación móvil. Estado: candidata privada, sin integración/publicación en este corte.


Un renombrado bancario nuevo guarda `expense-rename|identidad|clave` en la partición
existente de lápidas. La identidad codifica banco, cuenta y referencia; si falta la
cuenta, exige el UUID. La clave conserva día, importe con signo y ordinal. El lector
solo retira esa versión del nombre, sin aplicar el alias a `obName`. Volver al nombre
anterior levanta su alias con las mismas horas y topes existentes (500 lápidas y 200
horas). El borrado explícito y su deshacer mantienen `expense-account` y sus vínculos;
las lápidas legacy no se migran ni se reinterpretan por semejanza. El espejo TypeScript
solo reproduce esta lectura offline; no acredita el widget desplegado.

El backfill de Gastos conserva una cobertura separada para una versión remota retirada
por un alias activo: exige lectura válida, titular y sesión vigentes, UUID idéntico,
banco/cuenta/referencia completos, instante, importe firmado finito y ordinal canónico.
No presume ausencias ni presta identidad de otra fila; el gasto realmente ausente sigue
subiéndose. La prueba sucesora conserva el writer y el undo reales: transporte con
ignoreDuplicates y UPDATE23505 atómico, tres resultados de DELETE y reenvíos de
restauración con filas completas y 640/320/640. El oráculo original31d09ebd queda
congelado como evidencia privada.

El alias TS replica expenseFromRow: ob: con evento y dup en el primer tramo u
ordinal mayor que uno es macrodroid y no recibe alias OB. Ob-hist conserva su
tratamiento; RED JS320/TS0 y seis controles acreditan solo paridad offline.
R4 usa el ensamblado actual y remotas de instantes distintos del mismo día,
manteniendo oráculos960/640. El RED R8 previo perdía noCard y devolvía ingreso a
traspaso (split/net20000→0) al tercer pull; se conserva como evidencia privada.
La decisión posterior conserva lo elegido realmente en la ficha: un renombrado
bancario sin cambio de importe/fecha guarda solo las diferencias category/noCard
en expenseEditPending, dentro de la fila local y su persistencia existente.
Refresh protege cada valor vigente hasta leer ese mismo valor en el mismo UUID,
bajo las guardas existentes de owner/sesión/generación e identidad de la mezcla.
La confirmación es por campo; los otros pendientes y uuidPreserved permanecen.
La categoría sintetizada por keepCategoryChoices tampoco confirma: catStale local
o entrante identifica sus dos vías de protección, sin impedir confirmar noCard.
Una coincidencia con otro UUID, un ACK solo de nombre, cero filas, un rechazo o un
upsert DO NOTHING no son recibos de esos metadatos. Tras la confirmación, los
cambios remotos posteriores vuelven a mandar. La cola/writer no se amplían: un
pendiente que no logra subirse sigue pendiente, también tras reiniciar; la guarda
no promete una nueva política de reintentos ni una subida eventual.
El alias TS nuevo replica comercio||Gasto del lector JS, también cuando falta el
nombre; las claves legacy conservan su semántica. El RED JS0/TS320 queda preservado.
Los seeds remotos respetan usuario/instante/importe/comercio únicos: separar +1ms
dentro del mismo día conserva las claves diarias y las cifras originales.
Pasan55 pruebas afectadas (R8 14, main2, R5 11 y R7 28); falta revisión financiera
independiente del SHA final y no hay publicación ni aceptación real/móvil.

## Plan: primera lectura y versiones de borrado

Sin base privada del dispositivo, `planSyncPull` recibe la misma preferencia `localNewer` que Metas. Con base conocida conserva tres vías; una alta concurrente no pasa a LWW por carecer de fila en esa base. Las pruebas de pago viajan por mes sin formar parte del grupo financiero; el contador de vínculo bancario es monotónico y se valida antes de proteger una deuda con gasto local vivo.

Las lápidas de deuda son `{id,version}`, con SHA-256 del JSON canónico completo de la fila (orden de claves estable, tipos, arrays, null, unknown, owner, restoredAt y debtLinkRevision). Se aceptan snapshots legados y se deduplican por id tipado/versión. No hay caducidad, expulsión ni tope que bloquee sincronizar o borrar: el crecimiento es acumulativo. Una edición o recuperación distinta no coincide con la versión borrada; una cuota vinculada viva protege la identidad antes de aplicar lápidas.

Un marcador de commit inválido es metadata privada, no una edición. El token privado de intención distingue incluso dos ediciones en el mismo milisegundo; cada vuelo consume el que capturó al empezar. Ningún Plan inválido se acredita listo ni se sube, y una intención posterior puede pedir una nueva lectura antes del CAS.

H2 candidata, ronda 2: saldo y movimientos independientes por cuenta, valor/fecha de identidades devueltas fallidas retenidos por UID/IBAN; cuentas extra omitidas retiradas y asignación única libre tras reservar vínculos exactos. Capacidad explícita y fallback conservador para móviles antiguos. Cursor y ACK siguen movimientos y persistencia local, con la excepción de desbordamiento existente. [Contrato y límites](briefs/h2-saldos-movimientos-20261018.md).

# Arquitectura — Aely

**Aviso nativo de recibos, contrato opcional `charge.eve` v1 (candidato).** La app entrega
`{v,title,body,coverage,calculatedOn,dueOn}` dentro de cada cargo de `setAlertData`; el plugin
ya conserva ese objeto. `AlertCheckWorker` solo acepta tipos reales, cobertura
`enough|short|unknown`, texto completo de una línea y fechas que coincidan con hoy y mañana
del reloj local existente y con el mes/día del cargo. Usa el título/cuerpo literalmente:
el cálculo de «¿Te llega?» y la lectura válida pertenecen a la web. Si falta el objeto, es
inválido o no se recalculó hoy, mantiene el aviso anterior sin afirmar saldo. No consulta
el banco ni cambia sellos, importes, deduplicación o el hueco existente al cambiar de mes.
El test JVM ejecuta el worker con un reloj temporal determinista y dobles de Android/JSON;
no acredita el parser real, WorkManager, una APK ni la entrega con la app cerrada. Sin JDK
la prueba falla explícitamente; por defecto usa `JAVA_HOME`/`PATH` y conserva sus artefactos
en un temporal propio.

**Sincronización del estado entre móviles (beta 4.26.170, FIN-04 fase 2 A + SAVEDAT).** El
estado (todo menos los gastos, que viven en su tabla) viaja entero por «último que escribe»
(`_savedAt`) en `app_state`, con este orden en `11-app-main.js`:

1. **Primer pull.** Al arrancar, al iniciar sesión, al reconectar y al volver a primer plano sin
   lectura válida se llama a `syncFromCloud`, que hace un solo vuelo por titular
   (`cloudPullRef`): GET del estado, mezcla en un `set(…,false)` y, después, los gastos.
   La lectura queda acreditada (`cloudReadRef`, `read.ready/valid`, revisión en
   `cloudUpdatedAtRef`) solo cuando React **compromete** ese estado (`commitCloudRead` en un
   `useLayoutEffect`); un updater evaluado y descartado no acredita nada.
   El GET de `cloud.pullState` también tiene un plazo de 25 s, con el mismo criterio que
   `EXP_READ_PLAZO`: solo se releva si hay otra lectura solicitada. Antes del plazo las
   peticiones comparten promesa; al vencer, o al solicitar después, una única lectura nueva
   toma el relevo y todas esperan su resultado. Una respuesta o error del GET sustituido
   no mezcla, no acredita revisión ni mes y no libera el vuelo nuevo. La sesión se compara
   por identidad, no solo por UID. El relevo conserva `freshLogin`/`dropTx` y termina al
   recibir el GET: nunca sustituye una mezcla pendiente de commit ni sus gastos a mitad;
   una intención previa se drena después de completar ambos. Sin nueva petición la red
   lenta sigue viva; el transporte no se aborta ni cambia la API de nube.
   Un cambio de objeto de sesión (también `TOKEN_REFRESHED` con la misma UID) o desmontar
   cancela explícitamente la espera local del vuelo y su commit pendiente. La cancelación
   ocurre fuera del updater, no acredita el mes y no deja promesas retenidas si React
   descarta ese updater. Si el UID sigue siendo el mismo, el efecto de autenticación
   programa una lectura de la sesión vigente fuera del callback de Supabase; conserva
   `freshLogin`/`dropTx`, agrupa renovaciones consecutivas y evita un segundo vuelo si
   ya empezó otro disparador. La intención privada en `cloudPullRef.resume` permite
   que ese primer disparador consuma las mismas opciones; el turno diferido comprueba
   su identidad y queda inerte si ya se consumió, aunque el vuelo nuevo haya terminado. `cloud.session` respeta ese relevo y no encola una lectura
   del objeto anterior. Salir, cambiar de titular o desmontar descarta el relevo pendiente;
   un login de otro titular conserva su lectura propia con las opciones de aislamiento.
2. **Nada sube antes.** `pushAppState` sin lectura confirmada del mismo titular no envía:
   relanza la lectura. El debounce (1,2 s) toma la copia comprometida al dispararse.
   Desde el 23/12/2026 (#1106) esconder la app adelanta ese envío: Android congela la página y el
   cambio se quedaba en el móvil. Con una lectura en vuelo no se adelanta y con otra subida en vuelo
   espera a su acuse. Lo que falla se repite solo mientras la app se ve: sin red a los 5, 10, 20… s con
   tope de 5 min (`subidaEspera`); un rechazo del servidor (`subidaRechazada`), tres veces más y luego
   una prueba por vuelta. Lo fallido conserva su hora: entrar y salir no la adelanta, el evento
   `online` sí. **Límites:** la hora es la del reloj del móvil, así que con él atrasado cada entrada y
   salida la aplaza; una red que cae y vuelve sin parar lanza un intento por aviso; y si un reintento
   choca con un cambio real de otro móvil, lee y junta igual pero sin el aviso `st_sync_conflict`.
3. **INSERT o CAS.** Sin fila en la nube se crea con `insert` (nunca `upsert`); si el otro
   móvil la creó entre medias (23505), una relectura limitada. Con fila, `update` con CAS por
   titular y `updated_at` leído; cero filas = conflicto → aviso `st_sync_conflict` y relectura.
   La respuesta exige una fila con revisión y la sesión revalidada. Un reflejo idéntico de lo
   leído (salvo `_savedAt`/`lastSync`) no se reenvía si no hay escrituras pendientes.
4. **Gastos en un solo vuelo.** `syncCloudExpenses` comparte el vuelo de la misma sesión; una
   petición que llega durante el GET marca una **relectura pendiente** y la promesa común no se
   resuelve hasta drenarla (un gasto escrito por el otro móvil durante el GET se ve sin otro
   evento). **Plazo de lectura (4.26.171, `EXP_READ_PLAZO`=25 s):** un GET que ni responde ni
   falla retenía el vuelo y, con él, todas las bajadas hasta reiniciar la app. Si hay una
   relectura pendiente y el vuelo lleva 25 s, la relectura lo **releva**: sube `wS` (la
   respuesta tardía ya no se mezcla), libera `wP`/`wOwner`, lanza la lectura nueva y resuelve
   con ella la promesa del vuelo viejo (`Promise.race`), de modo que `syncFromCloud` tampoco se
   queda colgado. Sin nadie esperando no se corta nada. `cloud.pullState` usa el relevo
   descrito en el primer paso, limitado al GET de estado.
5. **`_savedAt` de arranque.** `set(updater, edited)` solo sella con `edited=true` (formularios,
   dinero, aportación mensual). Mantenimiento (fotos de presupuesto, inversión, bienes y saldos,
   widget, divisas, logros, cuotas), adopción del remoto, pull de gastos y acuses guardan sin
   sellar: abrir una copia vieja ya no la hace «más nueva» que la edición del otro móvil.
   El sync de brókers de arranque y la copia diaria esperan al primer pull válido.

Pendiente (fase 2 B, PR294): fusionar por objeto las ediciones simultáneas de recibos y deudas;
hoy dos ediciones a la vez del estado siguen resolviéndose por LWW con aviso de conflicto.
El detalle de cada ronda de revisión está en los párrafos siguientes y en los briefs.

FIN04 fase 2, candidata A R3: el envío exige una lectura del mismo titular y solo
crea con INSERT tras acreditar ausencia. Tras un fallo inicial, conexión, regreso
o edición reabren GET. Un formato inválido avisa y permite rescate local con CAS
si conserva revisión y titular, sin acreditar aportación mensual. El refresco
pendiente conserva la última lectura buena; una colisión 23505 provoca relectura.
Lectura y revisión se acreditan en el commit de React; evaluar el updater
no habilita escrituras ni persiste colas. Un merge pendiente bloquea también el ACK
de un envío anterior y su updater diferido. El backup espera lectura válida
comprometida y actualiza `lastBackup` sin renovar `_savedAt`.
ACK exacto y sesión se comprueban también dentro del updater.
[Contrato y límites](briefs/fin04-primera-lectura.md).

FIN04 Plan reconstruido: recibos y deudas se mezclan contra la última base confirmada,
por campos independientes y grupos financieros atómicos; nunca se suman dos saldos.
El ACK ancla el payload enviado, conservando las ediciones posteriores. `_planSync`
y los borradores por identidad son privados del dispositivo, particionados fuera
del estado principal y excluidos de nube, Hogar y exportaciones.

La acción «Sin día de cobro · ponle día» de Plan (también sencillo) y Deudas reutiliza
`DebtEditSheet`, sus conflictos y su guardado. Solo aparece en cuotas activas sin día válido;
el borrador de esa ruta empieza vacío si también falta el día en la copia local en revisión,
y enfoca el día. Un día local válido se conserva. Abrir, escribir y cancelar no guardan.
El editor legado usa 1 como respaldo al comparar días: esta ruta de UI persiste `day:1`
únicamente tras elegirlo y guardar un resultado válido, después de cualquier revalidación de
plazo. El borrador, el resultado y la confirmación financieros siguen intactos; el resto de
entradas al editor conserva su comportamiento. No cambia importes, totales ni anclas duales.
`debtDeleted` viaja con el estado y conserva la copia exacta que se borró: una copia
intacta desaparece, una edición distinta permanece. El borrado sigue protegido si
hay cuotas vinculadas. Las marcas offline `paidYm`/`paidDay` y `wait` sobreviven
al pull y la recarga, también al actualizar un cliente sin base privada anterior,
si conservan importe y cuenta; no se inventan pruebas bancarias.
La pausa de un recibo (`pausedFrom`/`pausedUntil`, año*12+mes; el «hasta» no se incluye) viaja
en el recibo dentro de `app_state` y la mezcla de tres vías la trata como un solo grupo, para no
juntar el «desde» de un móvil con el «hasta» de otro. Un cliente anterior la ignora y la conserva
(no reconstruye recibos campo a campo). Un recibo en pausa y sin cobrar no cuenta en el mes
(`fixedEnPausa`: Plan, Inicio, totales, previsión de saldo y avisos de la víspera); si el banco lo
cobra igualmente es un pago y se ve. Pausar conserva normalmente el saldo mostrado
(`conSaldoMostrado`), como los vínculos de pago. Reanudar deshace esa misma compensación de
base, también al mover una pausa vigente a un intervalo futuro o terminado: las exclusiones
legadas vuelven a su base anterior, sin descontar el recibo por segunda vez.
La prueba gratis (`pruebaHasta`, "AAAA-MM-DD": el día en que empieza a cobrar) y la permanencia
(`permHasta`, año*12+mes en que acaba) también viajan en el recibo dentro de `app_state`. Son
opcionales, las teclea él en «Más opciones» y solo dan un aviso en «Para revisar» (la prueba hoy o
mañana; la permanencia este mes o el siguiente, hasta «Ya lo he mirado», que guarda esa fecha en
`revisado.perm`). La permanencia no mueve ninguna cifra. Los meses de antes del mes en que acaba la
prueba no se cobran (decisión del dueño del 10/11, como el prototipo): `fixedSinCobroIn` (07) es
pausa o prueba, y lo leen lo que queda por pagar (`planChargesMonth`), el recorrido de «¿Te
llega?», `totals`, los avisos de la víspera y el año (`billsAnualDe`); «Se te van cada mes»
(`billsPausado`) y Pausar (`fixedPausa`) siguen leyendo solo la pausa. El mes en que acaba, `dayIn`
devuelve el día de fin de la prueba (antes o después del día del recibo, como el prototipo): el
primer cobro llega ese día, y aviso, ficha, víspera, Inicio y «¿Te llega?» dicen el mismo. Cada una es un grupo propio en la mezcla de tres vías, y
un cliente anterior las ignora y las conserva.
La excepción es una lectura manual **nueva y
trazable** anterior al día de un recibo vencido e impagado: una única cuenta de recibos de ese
banco puede retirar o restaurar esa proyección manteniendo su base leída. No se infiere nada
de fechas antiguas: el editor legacy podía conservar `saldoLeidoAt` tras cambiar el importe.
`manualBalanceReads` guarda fuera de `accounts` la pareja `_savedAt`/`stateAt` y snapshots por
identidad, entidad, rol, base y hora de lectura. Sólo una corrección manual con importe cambiado
crea la prueba; ambas puertas de edición calculan la inversa con el estado fresco y verifican los
céntimos mostrados. Confirmar una cifra igual conserva la base, sella `saldoLeidoAt` como una
lectura nueva para t3 e invalida la prueba de base manual; no acredita otra base por igualdad.
La pausa/reanudación
sólo conserva la prueba del ID verificado mediante un intento privado, puro y no serializable,
revalidado después del reconciliador; no acredita una lectura nueva.
**Cobertura conservadora:** cualquier edición ordinaria ajena invalida todas las pruebas. La
pareja coherente sobrevive al guardado/lectura y viaja íntegra en `app_state`; una adopción,
cambio de rol/base/banco o un cliente antiguo con sello desfasado no la revalida. Sin prueba,
con varias cuentas de recibos del banco, conexión bancaria, TR nativo, fecha inválida/futura,
mismo día o posterior, pausar conserva el saldo mostrado y reanudar sigue la vía de base.
Sólo cuando la pausa nueva retira efectivamente una compensación guarda en el recibo
`manualPauseBalance` (versión, mes local, ID y entidad de su cuenta). Esta marca de origen es
distinta de la prueba de lectura; viaja atómicamente con el intervalo en la mezcla de tres vías.
Reanudar esa pausa mantiene la base entrante sólo de su cuenta original, con prueba íntegra o
tras perderla por una edición/cliente viejo; las demás cuentas conservan su compensación de
base. La marca se consume al reactivar, también moviendo el intervalo, y no se deduce de la
ausencia de prueba. Conserva el origen mientras la pausa siga vigente al cambiar de mes;
iniciar otra pausa desde un mes que ya no estaba pausado no lo hereda. Una lectura posterior
no reclasifica una pausa legada.
Si el ID del recibo se duplica mientras está pausado, reactivarlo (borrar el intervalo o
moverlo al futuro o a un intervalo terminado) no compensa ninguna cuenta: conserva todas las
cuentas entrantes y sus bases exactas, aunque se haya perdido la prueba de lectura. El ID ya no
permite atribuir el cargo a una fila; por prudencia también se omite la compensación de base
de otras cuentas en esa operación. No se confunde con duplicar el ID de una cuenta.
**Límite de clientes antiguos:** un móvil sin actualizar que reanuda una pausa trazable ejecuta
su propia compensación anterior. El cliente nuevo no puede impedir esa escritura ni garantizar
que el móvil antiguo respete la marca de origen; conservar campos desconocidos no actualiza
su lógica de reanudación. Esta protección exige reanudar desde un cliente actualizado y no
repara datos que otro cliente ya haya escrito.
TR manual sí puede ser elegible
si el puente no ha leído en 30 días, aunque su baldosa esté tocada. El calendario compara días de
Madrid; si el motor local está en otro día, falla prudente. `_savedAt` usa el reloj existente: no
garantiza distinguir un cliente antiguo con
timestamp exactamente coincidente o reloj revertido. Si un cliente elimina también la marca
de origen del recibo, su estado resulta indistinguible del legado y rige la vía de base: la
protección ante pérdida de prueba presupone que se conservan los campos desconocidos del
recibo, como hacen los editores anteriores. No es una reparación completa de todos
los saldos manuales. No se alteran las dos comparaciones semánticas de nube ni se avanza un
sello por sí solo: la invalidación es un cambio real una vez y no genera un ticker de escrituras.
Lo vigila `tests/recibos-manual-pausa.test.mjs`, registrado en el runner, con writers, setter,
callback, almacenamiento y ambas puertas de nube reales bajo dobles offline. La matriz de
intervalos cubre pausa actual corta/larga, futura, terminada y borrada; sus mutantes separan
la compensación de base, la nueva, la pérdida de su origen y la atomicidad del intervalo. Cada
exclusión compara cuentas y céntimos antes/pausa/reanudación con un oráculo separado de base;
dos pasadas dirigidas pueden cargar además las funciones reales de bd1019d2 y beta t4 7ac1d934a.
El oráculo temporal exige resultados concretos en UTC y Madrid, medianoche y ambos cambios DST;
el mutante R2 retira sólo el sellado de una confirmación idéntica. R1 conserva el límite del
reloj de clientes antiguos descrito arriba; no se declara resuelto todo saldo manual.
`revisado` (`{distinto, fantasma}` con el
año*12+mes) guarda los avisos de «Para revisar» ya contestados; posponer es solo de ese móvil
(almacén local, hasta el día siguiente).
Los avisos de la víspera usan el mismo cálculo que «¿Te llega?».
`receiptEveProducer` comparte la cifra de cada banco con el aviso de la víspera: usa
`planCoverState(totals, banco, 0, planChargesMonth(...).pendingBills)`, incluida la corrección
existente de cuotas sin día. No vuelve a recorrer el dinero ni descuenta de nuevo el recibo.
Solo afirma suficiencia con banco explícito, saldo finito, lectura acreditada por
`saldoLeidoDelBanco`, desde la medianoche local del día anterior a la víspera y nunca posterior
al instante del cálculo, y sin incidencias/saldos rancios actuales. Una fuente de lectura
aplicable con hora futura deja el aviso neutro aunque otra cuenta o conexión oculte esa hora
en el mínimo del banco. El texto expresa el mínimo previsto del mes en ese banco, conservando
su cifra y signo; no afirma que el recibo de mañana sea impagable. Sin esa evidencia conserva
el aviso genérico. Las dos llamadas a `setAlertData` y la notificación web comparten el calendario
memorizado y su texto localizado en es/en/ca; los cambios de saldo, lectura, pagos, flujos,
idioma y fecha invalidan ese calendario. El banco de pruebas no envía estos avisos ni calendarios.

Cada cargo puede llevar `eve:{v:1,title,body,coverage,calculatedOn,dueOn}`. Es un mensaje
precalculado, no una orden de consultar el banco. `coverage` es `enough`, `short` o `unknown`;
este último nunca afirma nada del saldo. `calculatedOn` corresponde al día local real del
cálculo y debe coincidir con el año/mes/día de `totals`; `dueOn` es la fecha exacta del cargo.
Solo se añade suficiencia para mañana. El consumidor nativo debe validar tipos, versión,
fecha real actual/mañana y correspondencia con `ym`/`day` antes de usar el texto completo.
Un objeto ausente, inválido o de otro día conserva el aviso anterior por cargo. El plugin
actual conserva los campos adicionales de `charges`; una APK anterior los ignora. El cambio
WEB por sí solo no implementa ni valida ese consumidor nativo, su APK o una notificación física.

El calendario omite pagados con los mismos predicados del aviso web, sin escribir `paidYm`.
Los identificadores, sellos mensuales y el intercambio `fired` antes del aviso web se conservan.
Con la app cerrada el dato sigue siendo el cálculo guardado; si no se recalculó en el día de
la notificación no se afirma suficiencia. No hay TTL financiero por horas, temporizador nuevo
ni lectura bancaria programada. Se conserva el límite del calendario de mes actual: el worker
no inventa previsión del siguiente mes ni corrige aquí el hueco del primer día de mes.

«¿Te llega?» lee el recorrido día a día de `totals` (11), que pasa por
`minWalk` (08). A igualdad de día primero
salen los cargos y luego entran las entradas. Los eventos salen de `pendingWalkEvents` (08), la
única lista: la usa `totals` (píldora, hoja, mínimo diario, `safeLiq` del widget); `bankPendingEvents`
es esa lista filtrada por banco. «¿Y si gasto…?» no recorre nada por su cuenta: resta el gasto (o, a
plazos, solo la entrada) del mínimo de su banco con `planRecibosBancos`, y `AffordSim` (08) saca de
ahí el colchón de cada cuenta y la cuota. Un recibo sale del
recorrido si Plan lo pinta pagado (`fixedPaymentState`) Y ese pago ya está en el saldo
(`reciboEnElSaldo`): siempre si movió el saldo mostrado (`paidYm` o cargo enlazado con día); con
cualquier otra prueba, solo si el saldo se leyó desde fuera el DÍA SIGUIENTE al pago o después (la
prueba trae el día, no la hora). `saldoLeidoDelBanco` da la lectura de cada cuenta del banco y se
queda con la MÁS VIEJA (una cuenta sin lectura → no se afirma nada). Fuentes de lectura: Open
Banking (cuenta re-anclada por la sincronización + `obBalAt` de ese banco; `lastBankSync` no vale,
se sella aunque el banco no diera saldo), el puente de Trade Republic (`applyTrCash` sella
`saldoLeidoAt` en la cuenta; sin ese sello, la hora del efectivo, `lastTrCash`), el saldo corregido a
mano (también sella `saldoLeidoAt`) y `balanceAt` de una cuenta adoptada. `bankTx` no es lectura. Sin lectura posterior, un aviso de Wallet o un BOOK sin fila siguen restando (lo fija
`fixed-ispaidin`) y la hoja los enseña en su fila «Pagado, aún sin restar del saldo».
`saldoLeidoAt` viaja en la cuenta dentro de `app_state` (sin servidor); un cliente viejo lo ignora. Lo de hoy o vencido
sin cobro es un cargo de HOY (decisión del dueño, 28/10/2026). Una frescura con una conexión
del banco caída o rancia no se enseña. `totals.evsByBank` expone esos eventos (los
traspasos y entradas con su id) para que la hoja enseñe justo los que ha recorrido. La frescura es
`obBalAt` (la hora de lectura que da el servidor; sin lectura no se dice nada). Editar la nómina
desde la hoja es `patchFlowById`, lo mismo que Todos: no hay campos nuevos.

«Solo este mes» (alta y edición por pasos, Plan › Recibos v6 tanda 4) vive en el recibo:
`soloMes = {año*12+mes: {amt?, day?}}`. Lo leen `occAmountIn(e,m,y)` y `dayIn(e,m,y)` (07)
SOLO cuando se les pasa el año; sin año (medias de `fixedMonthlyOf`, previsiones de otros años)
sale el recibo de siempre. El contrato de las pruebas de pago (`fixedPaymentContract`) no lo
mira: añadir o quitar un «solo este mes» no invalida ninguna prueba y un cliente viejo, que lo
ignora, calcula el mismo contrato. «Desde ahora» (`fixedEditarRecibo`, 08) cambia el recibo y
deja en `soloMes` el importe y el día con que se pagaron los meses ya pagados de los últimos doce
(y este, si ya está pagado), así su cargo sigue casando igual y los avisos y «Este año» leen lo de
siempre; las pruebas de esos meses se atan al contrato nuevo conservando su importe real, y la
marca `paidYm` de un mes pagado no se borra. Si este mes ya está pagado o no toca, «Solo este
mes» va como «Desde ahora». Como `patchFixedById`, no compensa el saldo mostrado: un día movido
que el calendario daba por cobrado y el banco no trae vuelve al saldo. En la mezcla de
tres vías `soloMes` va en el grupo financiero (con importe, día, cuenta…). Una edición que no toca
importe ni día no toca `soloMes` de este mes. Un mes pagado que el recibo nuevo ya no cobra
(otros meses o pagos) queda en `soloMes` con `on:true`, y `occursIn(e,m,y)` lo sigue contando
como suyo; sin año manda el calendario nuevo. «Solo este mes» guarda lo tecleado como cargo de
ese mes, también en un anual repartido.

Con el mes pagado por una prueba persistida válida (`fixedPaymentProof` o `paidYm` con día válido),
guardar un importe equivalente en céntimos y un día equivalente según `cleanDay` conserva los
valores del recibo anterior en las dos rutas de edición. La mera presencia de `day` en el parche
no recalcula la marca: un BOOK persistido no se convierte en `paidYm` por guardar lo mismo.
Así conserva «Pagado, aún sin restar del saldo» y el recorrido pendiente. Un BOOK recién llegado
en el feed, sin prueba persistida reconocida, conserva el recálculo anterior, también con `wait`
de este mes; ver un cargo o una notificación en `fixedPaymentState` no los hace persistidos.
Los cambios reales de importe o día mantienen su contrato anterior; esta corrección no redefine
cuándo un pago bancario está incluido en el saldo ni repara marcas escritas por otros clientes.
Con `day` presente se conserva el recálculo previo si cambia el día global, el día efectivo o
el importe efectivo del mes: un mes pagado congelado no oculta el cambio global, y retirar un
override de «Solo este mes» tampoco equivale a guardar el mismo cargo.

Un cliente viejo (la primera apertura tras el OTA, mientras el Service Worker sirve el bundle
anterior) ignora `soloMes`: en el mes de «Solo este mes» ve el importe del recibo (real, pero no
el que se puso). Tras «Desde ahora» con meses pagados por BOOK compara el BOOK con el importe
nuevo: los meses pasados le salen sin pagar, octubre pagado por el importe nuevo, y su
`planSyncDerived` puede borrar `paidYm`/`paidDay` de este mes y subirlo a la nube. Las pruebas
de un enlace a mano (`expense`) sí le siguen valiendo. El cliente nuevo sigue correcto aunque el
viejo quite `paidYm`, porque la prueba re-atada vale. Es lo mismo que ya hacía la ficha de antes
(`patchFixedById`) en el propio móvil. «Solo una vez» es un cargo puntual (`oneoffs`) que se
apunta desde mañana (uno de hoy contaría como pagado por calendario sin cargo detrás) y «En
varios pagos» es `schedule` (cada año, `freq:"año"`); «Cambia cada mes» es `variable:true`,
solo para el «≈». No hay columnas ni servidor nuevos.

Personas y recibos compartidos (Plan › Recibos v6 tanda 5) se construyen encima de lo que había:
`amount` = tu parte y `bankAmount` = lo que cobra el banco. Lo nuevo es `reparto` en el recibo,
`[{id, n, via, debtId?, amt, auto?}]` (via `bizum`/`transfer`/`debt`), con cada parte ya resuelta
en euros (las vacías se reparten a partes iguales al guardar, el céntimo que sobra es tuyo), y
`repartoCobrado = {año*12+mes: [ids]}` para «Ya me lo ha pagado» (un `"!persona:ingreso"` en esa
lista veta ese ingreso para esa persona: lo apunta «Deshacer» sobre algo que casó solo; deshacer una
marca a mano no veta). Lo recibido también se lee de los ingresos del mes (`teDebenRecibido`, 08):
casa si el texto del banco lleva el nombre entero de la persona, no es dinero tuyo (traspaso entre
tus bancos, concepto a nombre del titular), ni una devolución, ni está atado a un recibo, deuda o
meta, y el importe va de la mitad de su parte más pequeña a lo que debe más un céntimo por parte;
un pago a medias deja `falta` (lo único que suma el total de «Te deben»). Solo se lee: no cambia ningún
gasto ni ingreso. Una entrada prevista (`flows`, income) cuyo nombre lleva el de UNA persona y cuyo
importe es lo que debe ese mes o una de sus partes es su gemela (`flowGemelaDe`, 230): el movimiento
que la acredita (enlazado a mano, o el que coge sola si el banco nombra a la persona) paga a la persona,
y el pago que «Te deben» casó acredita a la entrada (`flowPagoGemela`); el saldo sigue solo con la
entrada (`flowLlegoIn`). Una entrada también acepta el ingreso del importe exacto en otro banco tuyo
(`flowFilaOtroBanco`, 231): a mano siempre, solo si es el pago de su persona gemela, y nunca ancla.
La ficha lo dice («Llegó a <banco> · Cambiar la cuenta», que abre la edición; nada cambia solo).
«Te deben» casa una persona por su nombre entero, por un ALIAS que él confirmó al enlazar a mano un
pago a su entrada gemela (`debenAprenderAlias`: «debenAlias|persona|nombre» en `reciboNo`, viaja y se
une por hora; nunca su propio nombre, ni de un ingreso que no diga transferencia o Bizum, ni de un
comercio con categoría aprendida; con `reciboNo` lleno, los alias son lo último que se olvida) o por el nombre abreviado («Nora» → «Noraida …») con todas sus vallas: transferencia o
Bizum, nombre y dos apellidos, ni empresa ni comercio, la primera palabra no es otro nombre de pila,
importe exacto de lo que debe o una parte y sin otra persona que case igual (`debenNombra`). La
misma regla aparta ese ingreso de las demás entradas (`flowNombraPersona`). «Abono» a secas ya no es
devolución (en Sabadell es cualquier transferencia recibida); sí retroceso, rechazo, cancelación,
promoción o bonificación. Las entradas y traspasos del día 1 a 7 aceptan el adelanto del mes anterior
dentro de sus 7 días (`flowFilasElegibles`, `flowEsSuMes`), solo para lo que se ve: el ancla del saldo
es del mismo mes. No hay lista de personas
aparte: viven en las partes de los recibos (`personasDe`), dentro de `state.fixed`. El reparto
solo vale (`repartoVigente`, 08) si cuadra al céntimo, tu parte + partes = `bankAmount`, y en un
recibo de cada vez (sin `schedule` ni anual repartido); si no cuadra se ignora entero: ni «Te
deben» ni descuento de deuda. En un mes con importe congelado en `soloMes` (compartir un recibo ya
pagado este mes va como «Desde ahora») o en pausa sin pagar, ese mes no hay partes.
Todo lo que suma «lo que pagas» sigue usando tu parte (`amount`); el recorrido de «¿Te llega?»
(`pendingWalkEvents`, y con él el mínimo, `safeLiq` y el widget) y `pendingByBank` usan lo que
cobra el banco (`bankAmount`), también en los compartidos de antes sin reparto. Una parte
«Lo descuento» (`via:"debt"`, solo en recibos de todos los meses y con la deuda viva) no sale en
«Te deben»: la cuota de esa deuda en Plan, Inicio y Todos es `monthly` + descuento («pagas 197 € +
53 € de Pepephone»), mientras que lo que sale del banco, el casado de la cuota y el recorrido
siguen con `monthly`. Solo se ofrece en deudas sin interés (`deudaDescontable`): en una con interés
reescribir cuota y amortización apagaría el interés de la reconstrucción del patrimonio. Al poner,
cambiar o quitar un descuento, `deudasTrasReparto` mueve `monthly` y deja `amort`, pero solo si
la deuda cuadraba antes del cambio (`amort` = `monthly` + lo que se descontaba). Al borrar,
`useBillUndo` aplica `billUndoRemove` con ese ajuste; `billUndoRestore` valida el snapshot
comprometido y restaura su delta al deshacer. Una cuota bajada a
mano (197 que amortiza 250) no cuadra al poner el descuento y no se toca; ya puesto sí cuadra
(197 + 53), así que al quitarlo o pasar esa parte a Bizum vuelve a 250 sin `amort`. Cambiar quién
paga va por `fixedEditarRecibo` «Desde ahora»; si el banco cobra lo mismo, un mes ya pagado guarda
también con quién se repartió (`soloMes[ym].reparto`, validado contra `soloMes[ym].amt`), para no
perder su «Te deben» ni su descuento. En la mezcla de tres vías `reparto` va en el grupo
financiero (con `amount` y `bankAmount`); `repartoCobrado` se une mes a mes e id a id (dos móviles
que marcan a personas distintas suman las dos; quitar una marca la quita si el otro no la tocó).

**Interés de una deuda.** `apr` es el TIN (el del cuadro del banco): el mes paga `apr/12`. Todo sale
de `debtTipoMes` (07): saldo (`debtBalanceAfter`), cuotas que quedan (`debtCuotasPara`), aviso de
cuota que no cubre, «¿Cuándo amortizar?» y la gráfica (`netWorthDebtPolicy`, que hacia atrás lo
deshace); el servidor repite la cuenta en `presupuesto.ts` y `deuda-interes` compara las dos. Vale 0, y
entonces la cuota baja la deuda entera como siempre, sin interés, con plazo (la cuota, el plazo y el
pago final se validan entre sí sin intereses), con un `amort` propio distinto de la cuota y con un tipo
cuyos intereses se comen la cuota. Mover saldo, cuota, día o tipo pasa por `debtReancla`: el
saldo que se veía con `asOf` de hoy, para que el cambio no reescriba los meses pasados. El mes del ancla
sustituida queda en `cuotaDesde` (el más antiguo): solo lo lee `grmCuotaEn`, para que el gasto medio
siga contando la cuota de los meses cerrados.

Cuando un cambio afecta a varias deudas descuadradas, `descuentoPregunta` las pregunta en
secuencia. «Dejarla como está» se refiere a esa deuda: conserva las respuestas aceptadas de
las otras. En el guardado de `PersonaSheet`, `conDescuentoFijado` aplica esas respuestas y el
cambio de reparto en un único `set` final, sin escrituras entre preguntas. El Node
`deudas-lo-descuento` acciona ese guardado real con dos deudas y respuestas aplazadas, tanto
aceptando ambas como cancelando la segunda; comprueba saldo al céntimo, plazo, entrada
inmutable y número de escrituras. Su filtro opcional `AELY_LO_DESCUENTO_CASES=r164` ejecuta
solo esos dos casos; sin filtro conserva también los anteriores.

El e2e del mismo nombre cubre quitar un recibo compartido y borrar a una persona: la pregunta
de ajuste aparece antes del cambio y cancelarla conserva la deuda completa, también tras
recargar. El recibo se quita o la persona sale del reparto según la acción original. Esto no
acredita una escritura única en todas las rutas: quitar/añadir recibo y aplicar los ajustes
siguen siendo llamadas separadas. Deshacer el ajuste aceptado al quitar un recibo requiere
el cambio separado anotado en el backlog; estas pruebas no lo implementan.

Editar deuda rechaza la transición de interés desconocido/cero a positiva mientras haya una relación
`via:"debt"` con su id en el reparto base, aunque esté pausada o sea futura. La guardia
`debtEditRateError` también comprueba `soloMes.reparto` futuro o del mes actual pendiente;
excluye los meses pasados y el actual ya pagado según `fixedPaymentState`, igual que el productor
del histórico. Así, quitar el descuento permite poner interés sin borrar repartos de pagos anteriores.
Se comprueba antes de guardar y contra el estado fresco del updater, además de `planEditCommit`:
el rechazo devuelve el mismo estado completo, conserva el borrador y muestra una línea que pide
quitar primero el descuento del recibo compartido. No ajusta cuota, amortización ni plazo,
ni repara registros con interés positivo preexistente. Metas conserva su guardado habitual.

El previsto a fin de mes de `totals` (`pendingByBank`, `projectedByBank`: ficha de cuenta y
asistente) usa la misma regla que el recorrido (`fixedCargoBanco`). Un cliente viejo ignora los
campos nuevos (los conserva con `Object.assign`) y ve tu parte y lo que cobra el banco, que son
reales; su mezcla puede juntar un reparto de un móvil con el importe de otro, o cambiar tu parte
o quitar el compartido, y entonces el cliente nuevo deja de usar ese reparto porque no cuadra: no
salen esas personas en Personas ni en «Te deben». Al editar ese recibo, sus personas vuelven al
borrador con un aviso para revisarlas, y al guardar el reparto cuadra otra vez. Un compartido de
antes (solo `bankAmount`) al que se le añade una persona le da todo el resto (tu parte no cambia), y
desde Todos › Personas se abre su edición con esa parte a la vista para ajustarla antes de guardar.
Sin servidor ni columnas nuevas; el resumen del Hogar (13) no cambia.
El resumen del mes cerrado (Plan › Recibos v6 tanda 6, del día 1 al 7) NO relee el mes con el
estado de hoy (revisión NO-GO 31/10/2026: altas y bajas posteriores y el extracto caducado lo
cambiaban). Mientras un mes está en curso, cada cálculo de Plan guarda su foto en
`settings.pr6Fotos[año*12+mes] = {d: día, it: [{id, n, a (céntimos de tu parte), st, pa?, pb?, v?, d?}]}`
(`planRecibosConFoto`, 08; solo si cambió, sin sello de edición, últimos tres meses). `st`: «p»
pagado con prueba, «s» pagado sin cargo del banco (marca a mano, calendario), «q» no llegó
(tocaba con dos días de margen y el banco tiene movimientos de ese mes después) y «?» no se sabe.
`planRecibosMesCerrado` parte de la foto y solo la mejora con lo que hoy se acredita (un «?» o
«q» que hoy sale pagado); una foto anterior al último movimiento del mes convierte sus «q» en «?».
Sin foto, el mes se acredita con la lectura de hoy solo si no puede quedarse corta
(`pr6SinFotoAcreditado`, rechazo de la beta 206): todos sus cargos pagados con prueba guardada o
marca, ningún recibo o puntual borrado desde el día 1 de ese mes (`reciboBorradoAt`) que hoy siga
fuera de la lista (un «Deshacer» también sella la hora y no cuenta) y ningún gasto de ese mes
enlazado a algo que hoy no sale. Si no, o con algún «?», la cifra es null («sin datos»), nunca más
baja que la real, y el mes anterior sigue la misma regla. La tarjeta enseña la comparación siempre,
con su porqué si no hay cifra. Los recibos nuevos llevan `createdYm` (`conMesDeAlta`: alta
por pasos, importación, Gastos «Pasar a Recibos», alta vieja y el motor) y no cuentan en meses
anteriores; `createdYm` es un grupo propio en la mezcla de tres vías y no lo lee nada más.
Mezcla entre móviles (revisión R2): cada móvil calcula su foto con SUS datos (el extracto no
viaja), así que no gana «la última»: al bajar de la nube (`syncFromCloud`, 11) `pr6FotosUnion` (08)
mezcla mes a mes cargo a cargo quedándose con lo que más sabe (p > s > q > ?, luego la marca `x`,
luego el texto) y el día mayor. Es conmutativa e idempotente: los dos móviles convergen y desde
ahí ninguno escribe. El escritor tampoco baja nunca un estado, solo guarda si cambia el contenido
(un día nuevo sin movimientos del banco posteriores no cuenta) y devuelve el MISMO estado si no
(AGENTS §7 bis). Un cargo sin pagar que Plan deja de enseñar dentro del mes (borrado o pausado)
se marca `x` y no cuenta al leer. Al leer, lo de hoy solo sube un cargo a pagado: nunca baja un
«no se sabe» a «no llegó». Un cliente viejo no escribe ni lee fotos ni `createdYm`; sus
escritores copian `settings` y el recibo con `Object.assign`, así que los conserva. El descarte de
la tarjeta es `settings.pr6CerradoNo = año*12+mes`. La vista «Dic ›» es la misma lectura que los
cargos del mes que viene de Inicio (`planChargesMonth` con hoy = 0). El primer uso importa con
`addFixedItem` los cargos de `rp4VistoEnBanco` cobrados todos los meses seguidos, como recibos
mensuales con su día, su banco y el importe del último cargo.

Si la lápida alcanza una fila con un borrador privado pendiente, la fila sigue
borrada y el borrador se ofrece en Plan → Deudas. Recuperar solo precarga el editor,
con importes de solo lectura; Guardar valida y recupera el mismo ID mediante un
acto humano marcado con `restoredAt`. La lápida antigua no borra ese acto nuevo;
un borrado posterior captura su nueva copia. Descartar requiere confirmación.
Nada del borrador entra en los importes ni en la nube antes de Guardar.
Un Plan inválido conserva el estado local, emite el aviso tras el commit de React
y termina el vuelo fallido: el siguiente evento puede leer y guardar una respuesta
válida, sin habilitar el backup ni la aportación mensual con la lectura abortada.

R4 comparte el vuelo completo de estado y gastos entre reentradas de la misma sesión.
Una respuesta de otra sesión no acredita ese vuelo. Tras un GET confirmado, el envío
omite el reflejo idéntico salvo `_savedAt`/`lastSync`, normalizando las confirmaciones
remotas sin incorporar las del disco local. Cualquier escritura pendiente del titular
impide ese atajo, incluso si procede de una lectura reemplazada: una reversión humana
no puede desaparecer detrás de un ACK antiguo. Los cambios reales mantienen CAS y su
aviso de conflicto. Una lectura antigua tampoco deshace el backup local terminado hoy
por el mismo titular; el reintento de absorciones no fabrica una edición.

R5 conserva una sola lectura de gastos simultánea y marca una relectura pendiente
si llega otra solicitud durante el GET. El token pertenece al titular y al objeto
de sesión; al terminar, incluso con error, solo ese vuelo puede drenarlo. La promesa
compartida espera la relectura, para que el widget no dé por actualizada una foto
anterior a un gasto remoto nuevo. Sin solicitud pendiente, el error se propaga;
una sesión nueva cancela la pendiente antigua sin perder su propio vuelo ni las
ediciones locales que se mezclan con el estado vigente.

SAVEDAT R2 aplica ese criterio al histórico derivado de bienes y a la clasificación
automática de cuotas: persisten sin renovar `_savedAt`. El bootstrap del bróker
espera el primer pull completo y válido del titular; comprueba de nuevo la sesión
y la lectura al ejecutar la tarea diferida. Su respuesta válida posterior puede
sellar posiciones reales sin dar prioridad a la cartera anterior al GET. La
actualización de precios solicitada desde la interfaz conserva su sello: `silent`
controla los avisos, no convierte una acción humana en mantenimiento automático.

FIN04 fase 1 candidata R2: renombrado parcial con ACK y cola durable; nota local pendiente
hasta confirmación exacta. Carga/mezcla de UUID prefiere la copia viva, conserva metadatos
editados y mantiene separados importes o referencias conflictivos.
R3 evita serializar la identidad en cada fila y aparta un renombrado tras tres fallos con
contador durable y aviso único; libera la cola y exige reintento explícito o una intención nueva.
Sin cambios de esquema, servidor ni LWW de recibos/deudas.
[Contrato y límites](briefs/fin04-fase1-renombrar-nota.md).

FIN-11 candidata privada desde FIN-10/FIN-15 coexistentes: `obAbsorbedPending`
protege por titular fuera de la poda de lápidas. Una partición local con readback
precede a la retirada; refresco cloud/online reintenta hasta cuatro objetivos y
solo retira la intención tras confirmación remota y ACK durable. BankSync no borra.
La limpieza corre en segundo plano después del pull completo: su espera o fallo no
retiene `nubeLista`; un pull fallido sigue impidiendo consultar el banco.
Los lectores filtran pendientes antes de consumir la referencia FIN-15 entre días;
comodín de cuenta simétrico FIN-10 intacto. Un alias sin cuenta no autoriza DELETE.
[Contrato, evidencia y límites](briefs/fin11-absorciones-pendientes-20261017.md).
## INC-0410 · port privado para beta 141

La sincronización de Metas conserva por titular una base de metas/reglas/asientos. Fusiona metas a tres vías por campos, con saved/target/done/doneAt indivisibles y nube más registro local ante conflicto, sin sumar saldos absolutos. Las reservas locales se conservan si sus metas afectadas no tienen conflicto de campo; la divergencia distinta de ambos lados o ese acople rechaza la foto financiera completa y guarda el local saneado. Conflictos cap3 en clave privada por modo/titular, fuera de pushes/backups; ACK sin re-sello/bucle y notificación durable única. El caso A120/Z50 llega a17000c tras replay mensual; en el inverso de subida se mantiene15000c y los17000c requieren reaplicación manual20. Port de lógica revisada, preservando beta v4. [Contrato y límites](briefs/inc-0410-lww-rechazo-20261017.md).

FIN-15 (beta 4.26.138): el lector servidor `filasComoLaApp` usa banco + referencia `#ref`
para reconocer el mismo apunte en días distintos, como las mezclas del cliente. Aplica
primero las lápidas y conserva el dedup por contenido para filas antiguas sin referencia.
No modifica el importador ni deduce equivalencias entre referencias distintas por importe/comercio.
Month y widget v2 usan el mismo lector; Claude despliega `ingest` antes del cliente.
UX15 (beta 4.26.138): Gastos → «Actualizar gastos» conserva `onSync` →
`syncCloudExpenses` → `cloud.pullExpenses`, con lectura opcional de parejas
y reconciliación/backfill existentes. Recupera gastos de todos los orígenes
ya guardados en nube, incluidas notificaciones; no solicita `bank-sync`.
Gastos v5, tanda 5 (decisión del dueño, 20/10): el botón se retiró y `onSync`/`syncing`/`syncStatus`
salieron de App. La relectura sigue en `syncCloudExpenses`, que ya corría sola al arrancar (tras el
pull), en cada vuelta a primer plano (`onVis`) y al tocar la noti de un gasto; no se añadió ningún
sync bancario. La hora de la última lectura (`mcOnLecturaNube`, `SyncHora`) y la explicación de su
alcance viven al pie de Gastos → Filtros.
El alcance se explica junto al botón en es/en/ca. [Contrato y límites](briefs/ux15-sincronizar-gastos-20261016.md).

## Candidata: compras iguales con referencias distintas

El importador y las mezclas conservan referencias distintas mediante las ranuras ordinales
existentes. La referencia viaja en `source` como `#ref`, y el borrado conserva su identidad
en el vínculo «sin aviso» ya existente, junto a la lápida de ranura. Sin esquema nuevo.
[Contrato y límites](briefs/compras-identicas-ids-distintos-20261014.md).

Sucesor Compras4 (15/10, PR235): el commit del estado conserva una lápida específica al absorber
el BOOK que ya había entrado durante una lectura truncada. `obPendingAbsorbedState` exige la
adopción del pendiente anterior y la desaparición de la fila BOOK de la misma referencia,
banco, día e importe/nombre. `obAbsorptionKey` identifica banco, referencia y ranura, sin UUID;
así otro móvil con UUID distinto la respeta y otra referencia que reutiliza la ranura queda viva.
La clave viaja en `deleted` por el transporte de estado existente. `expenseIsTombstoned` y
`filasComoLaApp` la leen en cliente, month y widget. No cambia la decisión de cuándo adoptar.
El lector de ingest debe desplegarse antes del cliente; fuentes y pruebas aún no son despliegue.

## MyInvestor: intención manual y contador por versión · candidato (14/10/2026)

`cloud.myinvestorSync(userInitiated)` transmite únicamente el booleano explícito. La hoja
distingue su apertura automática del botón; App transmite `opts.manual===true` sin modificar
el orden, los efectos o el reanclaje financiero. Una reconexión genera versiones nuevas de
conexión y contador; una lectura buena sólo cambia la del contador. La escritura condicionada
y su fila devuelta impiden que una petición antigua reinicie o caduque la sesión nueva.
La cuenta vive en los buckets versionados de `rate_limits`; los anteriores no participan en
el contador actual. Migración y Edge aún sin desplegar: ver el orden en SETUP-SUPABASE.

## Emparejado candidato PR228

La asignación de avisos y bancos vive en reconcileGemelosAutomaticos y se invoca desde importObExpenses, el updater, el arranque y el pull. Las marcas se devuelven antes de subir los apuntes. Los pares automáticos se derivan de filas; gemelos conserva decisiones y reservas históricas. La caché no se persiste: índices por referencia y grupos banco/importe, con fechas de Madrid cacheadas. Un cambio no financiero conserva las parejas. Una retirada de #dup recibida de otra versión se respeta como decisión humana. El arranque indexa el array. La sincronización tiene que pasar el estado anterior: sin él, cada importación repartía otra vez todos los grupos aunque el índice ya existiera. Si los vínculos o las lápidas cambian de referencia y el array de gastos es nuevo, se recalientan solo los grupos de lo que cambió; una decisión que no se localiza en las filas reparte todos los grupos, el mismo resultado que el cálculo completo. [Contrato actual, migración y límites](briefs/tr-emparejado-automatico-20261013.md).

## InicioAhora y archivo109 · versión4.26.112 del canal beta

Se retiran Ring, MiniPie y TabCoach sin consumidores, su CSS asociado y doce iconos sin uso. V4Ring sigue activo (SparklineInv y .spark se retiraron el 14/10/2026 con la ficha antigua de Inversiones); el flujo financiero, idiomas, notas e histórico se conservan. El presupuesto del paquete integrado y131 comprobaciones DOM propias pasan; el guardián conserva identidades111/106 y archivo109.

Dashboard pasa `tt.netWorth` y el `shownNet` existente a `NetWorthNow`. La animación, idioma/divisa, total financiero e histórico persistido conservan su comportamiento; una entrada no numérica/finita se presenta como «—» y se explica. Sparkline se retira y los snapshots no se tratan como observaciones fechadas. El cuerpo de seedFlows es exactamente el de111, preservando Nómina. Recientes106 se reancla a la misma expresión sin cambiar su identidad ni recibo.

`beta-archives.json` fija exclusivamente109 con descriptor/guion originales, f4ff/B90/d05. El motor coteja pin, fuente Git y digest antes de leer HEAD; no recalcula109 contra NetWorthNow. El catálogo conserva el guion y añade `referenciaHistorica.estado="ausente"`; el recibo omite109 de web/pruebas y separa referenciasHistoricas. Panel y listo bloquean nuevas decisiones/promoción, conservan rechazo y detalle por su huella exacta, sin alias ni aprobación heredada. Los dos consumidores del motor cambian identidad por sus nuevos lectores; ops-0410 retirado no vuelve al catálogo.

Al enviar el último veredicto activo, `gestoReal.current=false` impide que el scroll posterior renueve la marca de reapertura. Restaurar scroll no cuenta como gesto; pointerdown sí la renueva. La integración sobre b58ca7a4 conserva Bienes111, Nómina111 e identidad106. Presupuesto oficial del paquete integrado PASS:1.321.606 bytes minificados/360.945 gzip/3 cargas frente a topes1.326.080/361.472/3 intactos. El A/B conserva el fallo previo y mide1.328.880/362.544→1.321.606/360.945: ahorro7.274/1.599 bytes y527 de margen gzip. Validación del candidato integrado: guardián completo57 casos/1.792 mutaciones de funciones/713 de datos PASS;131 DOM de Inicio/panel/reapertura/Tour/vacíos PASS. La continuación funcional aporta728 PASS y1 captura opcional omitida, además de92 casos previos y12 del FAB;963 PASS y1 omisión en total, con12 casos del indicador abiertos por salida inesperada del documento en Chromium local. Rendimiento13 PASS serial, sin reintentos.130 de131 etapas Node pasan; el espejo local de memoria aborta por privacidad y Deno no está instalado. No se atribuye suite local completa verde. CI de la fuente exacta y cotejo de artefactos se acreditan antes de la entrega; aceptación móvil, producción y APK nuevo requieren sus gates propios.

## Historial de overlays · candidata110 sobre109

El controlador de02 mantiene propietarios vivos, slots de History y un consumo pendiente
identificado. Altas/bajas se reconcilian al final del lote de efectos; sólo una entrada propia
retirada en ese lote puede transferirse por replaceState. Los padres cubiertos se retiran sin
consumir al hijo y se compactan al alcanzarlos. Se preserva el estado de la ruta anterior y no
se hace back si la entrada actual es ajena. El botón Capacitor delega en el controlador porque
no produjo una navegación web. El hook conserva la closure de apertura; sólo Wizard/Ask
solicitan rearme por identidad de paso/diálogo, leyendo sus refs existentes. Sin cambios de
sincronización, guardado ni importes. Node/build y18 DOM comprobados en ventana101; los ocho
flujos principales reproducen rojo en la base histórica. El artefacto
aislado pasa los caps1291/352 asignados por root. La unión oficial sobre109 se midió
con gzipSync({level:9}): delta final3.413 B crudos/1.134 B gzip; topes1295/353/3 autorizados.
VERSION/package son110, con nota y unidad propias es/en/ca;30 guardianes/18 DOM del port pasan,
sin publicación110 ni aceptación móvil. Las tres unidades109 y las cinco retiradas siguen
intactas. [Acta](briefs/inc-0810-backclose-handover.md).

## Cola de revisión beta (4.26.92)

El recibo web acredita código y añade el guion estrenado en `pruebas`. La cola elimina una función antigua cuando ese guion está en producción y existe su recibo web; las diferencias en dependencias siguen en la auditoría, sin resucitar automáticamente la petición antigua. Una corrección nueva tiene nota y tanda en una versión posterior a producción. APK y Edge requieren sus recibos propios. Para recibos anteriores, solo se usa el histórico servido cuando su cabecera coincide con producción; sin evidencia se mantiene pendiente. Reabrir y volver a primer plano refrescan esta consulta de artefactos públicos, sin sincronizar bancos.


## Widget80 sobre guardias de nómina y retirada

V2 sigue dashboardBudgetStats de Inicio, declara ventana/ancla/magnitud/reservas/bancos/idioma y solo confirma eventos recibidos del último pull completo. Java conserva desconocidos hasta ACK/lápida; no inventa delta con ingestlegacy ni degrada contrato por timeout. El injerto mantiene readStartedAt/merge de79 y su conciliación de recibos, así como importación de ingresos BOOK no futuros de78. Source821 se mantiene equivalente; los cambios de esas primitivas se revisan con scopes transitorios de funciones/datos de79. APK52 exclusiva beta, no despliegue Edge/SQL. [Acta](briefs/inc-2909-01-widget.md).

## Ingresos bancarios pendientes y futuros (INC-3009-02)

`importObExpenses` admite abonos con estado normalizado BOOK o ausente y fecha bancaria
YYYY-MM-DD válida no posterior a hoy Madrid (`madridYmdParts`). Rechaza antes de seen/keys,
permitiendo que el mismo abono futuro entre al llegar su día. PDNG y estados desconocidos no
crean ingresos; sin estado conserva compatibilidad, sin confirmar por ello el flujo adelantado.
No altera cargos, saldos API ni filas históricas. El calendario de ancla/periodo local del ciclo
queda fuera y puede diferir del día Madrid en UTC. Lista blanca conserva riesgo OTHR documentado;
no añade telemetría financiera. [Acta](briefs/inc-3009-nomina-anticipada.md).


## Presupuesto de Inicio mensual (INC-2909-02)

`dashboardBudgetStats` pide el modo `"mes"` al argumento opcional `budgetMode` de `monthBudgetStats`, sin otro recorrido del histórico ni cambiar `gTotalMode`. Desde el 26/10/2026 (decisión del dueño) el mes natural compara con el límite **gasto − ingresos sin la nómina**: Bizums recibidos y devoluciones devuelven margen; la nómina no (con el neto entero dejaba el mes a 0 %, que es lo que corrigió INC-2909-02). La nómina se identifica con `esNomina` (`04-tab-gastos.js`), la MISMA regla que abre Mi ciclo en `budgetPaydayOf`: ingreso ≥200 €, no neutro ni Bizum ni posible duplicado, con «nómina/salario/sueldo/…» en comercio, nota o concepto, o que casa con un ingreso periódico de Plan; sin la ventana de 45 días, así que una nómina anticipada al 28 se aparta en SU mes y dos en un mes se apartan las dos. Desde el 26/12/2026 se apartan también la paga extra y los atrasos de convenio aunque el banco no diga «nómina» (`esPagaExtra`), sin abrir ciclo ni ser la nómina que espera el Plan. En este modo lo usado nunca baja de 0: unos ingresos mayores que el gasto no estiran el límite. `monthBudgetStats` devuelve además `nomina`, `nominas` y `noNominas` (claves de los ingresos grandes que decidió). Frase, anillo, margen, Pregúntame, avisos, reto, la línea de Gastos, la tarjeta y la imagen del mes cerrado (`limiteDeStats`: `budgetStatsFromAmounts(..., cycle?"net":"mes", nomina)`), las rachas (`underBudgetStreak`, con el límite de cada mes) y el widget v2 (`spent` = `against`) dicen lo mismo; la cifra grande de Gastos y de la tarjeta sigue la preferencia. El ciclo reconocido conserva neto, incluso negativo. APK51 conserva su payload legado. No modifica saldos ni escrituras.

Mes cerrado, candidata con pruebas dirigidas A/B verificadas (criterio del 31/10/2026): `closedMonthBudgetStats` deriva la clave de la ventana de Madrid, consulta exclusivamente su propia foto de `budgetByMonth` y calcula tarjeta e imagen con el mismo motor y reservas de ese mes. Acepta números finitos ≥0 y cadenas decimales sin espacios ni exponentes (compatibilidad heredada); excluye coerciones de booleanos/objetos, hexadecimal, negativos e infinitos. Ausencia/null conserva gasto/ingreso/ahorro sin porcentaje ni margen y explica «Límite de este mes no guardado»; 0 guardado tiene motivo de límite no configurado; inválidos dicen no disponible. Una foto positiva agotada por reservas conserva presupuesto utilizable 0 y margen calculado: es distinta de una foto 0. No rellena ni repara estado. La cifra grande sigue el modo preferido; la comparación usa gasto−ingresos sin nómina. El reporte de Ajustes sin ventana explícita conserva el límite actual. Rachas, persistencia, mes actual y Mi ciclo no cambian. La candidata pasa los 11 casos Node del informe, los 20 de presupuesto y los 9 del spec de navegador (DOM, canvas, toBlob y File PNG); sin reintentos, omisiones ni flaky. La base pasa los 20 controles de presupuesto y reproduce el fallo histórico en dos rojos causales, Node y DOM; el caso DOM de la base no alcanzó la creación de imagen. Es validación dirigida con datos sintéticos, no una suite global ni compartición física. Pendientes revisión final, integración por Claude, entrega en beta y aceptación móvil; sin entrega acreditada ni ProductREADY.

INC-0210-03, candidata84: Gastos pasa una ventana explícita opcional a `monthBudgetStats` y `categorySpentByMonth`, calculada por el mismo `presetBoundsMs` de la lista. Los demás lectores conservan su ventana anterior. Las cifras y categorías leen el mismo array diferido que las filas; búsqueda, banco y categoría siguen siendo filtros exploratorios. El rango usa medianoche/final del día locales; mes y tres meses terminan al cierre del mes seleccionado, y Mi ciclo al final de hoy. La nómina ancla y los ingresos del ciclo conservan sus reglas. Fuera del mes/ciclo actual no hay presupuesto histórico ni acumulado registrado: se muestran presupuesto/margen desconocidos con motivo y se omiten barras de límites mensuales de categoría. No modifica preferencias, datos, saldos ni el payload nativo.

## Presupuesto por cobro real (4.26.65)

`settings.budgetCycle` es opt-in y viaja con `app_state`. `budgetPaydayOf` exige un ingreso registrado de al menos 200 € en los últimos 45 días, identificable por nombre, nota/concepto bancario de nómina o por un flujo periódico de ingreso que casa por banco, mes, nombre e importe. Excluye categorías neutras, Bizum legado, fechas futuras, posibles duplicados y descartados; así un traspaso posterior no reinicia el límite. Ese cobro abre la ventana actual de `monthBudgetStats` y `categorySpentByMonth`; al cruzar el día 1 no se reinicia. La propia fila que abre el ciclo se excluye de los ingresos del presupuesto, pues en modo Balance sumarla al margen permitiría gastar por encima del límite elegido. Si falta nómina reconocida, se muestra «Sin nómina detectada» y se usa el mes natural. Gastos abre en «Mi ciclo» mientras el ajuste esté activo; una entrada desde la ficha de banco conserva su filtro específico. Sin ajuste, el filtro informativo «Mi ciclo» conserva `lastPaydayOf` y los informes con fecha explícita siguen siendo mensuales.

Desde 4.26.65, solo el ciclo activo usa balance neto como consumo del límite, aunque el mes natural esté configurado en modo Gastos. Todos los ingresos reales del ciclo reducen ese consumo, incluidos Bizums, alquileres, trabajo extra y devoluciones de cualquier banco; una nómina nueva reconocida abre el siguiente ciclo, por elección explícita del dueño. Solo queda fuera la nómina ancla, categorías neutras, lápidas, posibles duplicados y apuntes futuros. Como los gastos siguen limitados a bancos diarios, los ingresos de otros bancos pueden elevar el margen por encima del límite elegido. Los gastos siguen limitados a los bancos diarios y el desglose por categoría muestra importes brutos. La barra de Gastos usa el neto del mismo período. El filtro de bancos afecta a las filas visibles, no a esa cabecera.

Inicio, Gastos, ayuda local, logros y avisos comparten `monthBudgetStats`. El aviso de umbral se identifica por inicio de período, para que el 1 no duplique el aviso de un ciclo abierto el 26. Inicio no calcula una cuota diaria para el ciclo porque desconoce el día exacto del siguiente cobro; solo el ciclo activo excluye apuntes futuros, mientras el mes natural mantiene `endMs=Infinity` igual que el widget Android y `ingest`. El payload nativo se calcula expresamente para mes natural. No se modifica Edge, Android ni el histórico de movimientos. El cobro visible en «Mi ciclo» debe comprobarse: concepto y flujo son indicios, no una identidad bancaria inequívoca.

## Inicio, Gastos y abonos adelantados (4.26.62)

En la 4.26.62, `monthBudgetStats` conservaba la ventana de mes natural y la misma selección de bancos para Inicio, Gastos y widget. En modo Balance, `shown` es el valor absoluto de ingresos menos gastos; solo la cabecera de Gastos lo presenta como balance. Inicio usa `balance` con signo y `spent` para que un superávit nunca se anuncie como dinero gastado. El anillo sigue midiendo `against` neto, limitado a cero si los ingresos superan las compras, y lo dice en su subtítulo. La actividad del período depende de movimientos, no de que el neto sea positivo.

`flowPaidIn` conserva la regla de calendario y consulta el `bankTx` local ya descargado. Un abono único `BOOK` del banco y mes previstos, con importe compatible y hasta siete días anterior al planificado, retira el ingreso de las listas y proyecciones pendientes; un parecido ambiguo sigue previsto. `lastPaydayOf` ancla Mi ciclo al apunte real de `expenses`, sin convertirlo en identidad de una nómina. No se lanza otra sincronización ni se cambia el histórico bancario o el backend.

En 4.26.62, `reconcileEarlyIncomeAnchors` conserva en el flujo solo `paidYm/paidDay/paidBank/paidAmount` tras una atribución inequívoca. `bankTx` continúa local; el marcador y las cuentas reancladas viajan juntos en `app_state`. `monthNetForAccount` emplea el día confirmado para ese mes y el planificado para los demás. La base `value` se despeja en la misma transición con la fórmula real de `saldoCuentaMostrada`, de forma que el saldo visible no cambia al actualizar. El reconocimiento se repite sin efecto al cargar, al adoptar la nube y tras una sincronización bancaria; si no hay feed válido se conserva el estado anterior. Cerrar sesión vacía `bankTx`, y un cambio efectivo de usuario lo descarta antes de adoptar su nube; `INITIAL_SESSION` y `TOKEN_REFRESHED` conservan el feed en frío porque pueden adelantarse a `getSession`. Si hay varias cuentas de recibos en la misma entidad, `bankTx` no identifica la cuenta de destino y la confirmación automática se omite. Desde 4.26.238 el `paidNet` de una entidad lo carga una sola de sus cuentas de recibos (`cuentaDelNetoDeBanco`, la primera `accFixed` del array; `paidNetDeCuenta` da 0 a las demás), y reordenar, borrar, cambiar de rol o quitar el banco pasan por `conservaNetoDeBanco` para que la hermana no cambie de saldo. La migración de una vez `migraNetoUnaCuenta` (marca `_netoUnaCuenta`, en `seedFlows`) reescribe `value` para que se siga pintando lo de antes; al adoptar la nube la marca va con las cuentas (si la nube no la trae, se quita y se migra). Un cliente de versión anterior no interpreta el marcador aunque comparta `accounts.value`, por lo que no se debe sincronizar el mismo banco desde clientes de distinta versión durante la prueba. Cambiar importe o banco invalida el marcador y conserva el saldo actual. No se reconstruyen meses pasados ni se atribuyen transacciones ambiguas.

La marca del ancla (4.26.242): cada `value` de una cuenta lleva a su lado `anclaReglas` (`selloAncla(v,t)`: el propio valor y la hora de la lectura del banco con la que se ancló, `ANCLA_REGLAS` = 240). Solo vale si coincide con el `value` actual, así que cualquier escritura que no la renueve (un cliente viejo, un camino olvidado) la invalida sola; por eso todos los escritores pasan por `conValor`/`ponValor` (07) y `tests/valor-con-marca.test.mjs` lo vigila con una lista blanca razonada. Con la marca válida: el cierre de mes usa la regla nueva y apunta `cierreReglas[ym]=240` (los 12 últimos); un recibo cobrado antes de su día y ya leído (H3, `fixedCobradoAntesDeLeer`) no se resta dos veces; «¿Te llega?» lee la hora de la marca de la cuenta que carga los recibos (`lecturaDeSusRecibos`). Sin marca válida en una diaria con `balSaldo`, el cierre usa la regla vieja (`cierreConReglaVieja`), y «es el mismo»/«son distintos» de un posible repetido mueven la base según la regla con la que se cerró ese mes (`saldoTrasResolverRepetido`). Límite conocido: si ancla el cliente nuevo y cierra uno viejo, el saldo sale por debajo del banco hasta la siguiente lectura (no convivir `beta` y `main` en una cuenta al cambiar de mes).

La nómina que puede haber llegado antes (4.26.397): mientras nadie conteste, `adelantoPreguntas` solo pregunta; ni Plan, ni el saldo, ni el cierre del mes cambian por una sospecha. La pregunta sigue viva después del día 1. La respuesta se guarda en `reciboNo` y, si el cierre ya había sumado el ingreso, `adelantoMueve` corrige el `value` de esa cuenta en el mismo guardado (`tests/nomina-pregunta-viva.test.mjs`).

Un traspaso previsto entre dos bancos propios tiene dos patas y una sola regla, `flowAbonaEn` (08): la que sale resta en el origen el día previsto, como siempre; la que llega suma en el destino si ese banco tiene una cuenta de recibos (la de gasto diario con recarga mensual ya recibe su dinero por `inject`) y el traspaso es posterior a `trasAbonoDesde`. La leen los tres sitios que deben coincidir: `monthNetForAccount` (saldo pintado y cierre de mes), `projectedByBank` de `totals` (con `transferInByBank`) y `pendingWalkEvents` («¿Te llega?», mínimo del mes y simulador). `trasAbonoDesde` (aaaammdd) es el día en que la regla llegó a la cartera; lo sella `sellarAbonoTraspasos` al cargar y al adoptar la nube, viaja en `app_state` y sin él no abona nada: así el saldo de una cuenta a mano no sube al actualizar por un traspaso que ya llevaba dentro. La llegada adelantada usa el mismo reconocimiento que la nómina (`flowLlegoIn`, `reconcileEarlyIncomeAnchors` con el abono `BOOK` del banco que recibe); la salida sigue por calendario (`flowPaidIn`), porque el extracto del destino no dice si el origen ya la restó.

## Persistencia del widget (4.26.55)

El journal conserva eventos no cubiertos por la foto cloud. El parser tolera indentación del XML únicamente en líneas vacías e identificadores; vuelve a evaluar journalFull tras una foto de app, sin descartar entradas dañadas ni deltas desconocidos. La serialización nueva usa separadores entre eventos sin salto final. El tamaño restante sigue limitado; una recuperación necesita APK51, no OTA.

## Apuntes iguales sin id y aviso reclamado una vez (rama `claude/tr-iguales-ordinal`, 12/10/2026)

Un apunte de banco SIN id (Trade Republic por Open Banking: sin `entry_reference` ni comercio) tenía por identidad banco+día+importe con signo+nombre del banco, así que k apuntes iguales del mismo día se fundían en uno (5 bizums de 12 € → 1 fila, −48 €). Ahora el segundo igual y siguientes llevan `obOrd` (2, 3…); el primero no lleva nada y conserva EXACTAMENTE su clave, lápidas y filas de versiones anteriores incluidas. El ordinal se deriva de cuántos iguales trae el banco (ranuras 1..k, asignadas por contenido, no por posición): si tengo j y el banco trae k entran k−j; si trae menos no se borra nada. La regla vive en `obOrdinalOf`/`obOrdinalSufijo` (00-core) y la leen `keyOfExpense` (mezcla con la nube, lápidas, FIN-03), `importObExpenses` (clave del importador: `kOf`/`scopedKOf`), `expenseSourceForCloud`/`expenseFromRow` (viaje) y `claveComoLaApp`/`ordinalDeSource` en `_shared/presupuesto.ts` (widget). Los apuntes CON id no cambian; `reconcileObDupes` (cashback y, desde la 230, la salida de un traspaso tuyo: `salidasTraspasoPropio` pasa a «traspaso» una salida en «Otros» que el banco llama transferencia si su beneficiario (`obName` o comercio, nunca concepto ni nota) es el titular con su nombre ENTERO y casa al céntimo con un traspaso previsto de ese banco ±7 días, o tiene su pata de llegada única al céntimo y además su beneficiario es el titular o hay un traspaso previsto entre esos dos bancos (desde la 234: el nombre en otro texto o un importe aproximado sin la otra pata ya no bastan; se quitan «transferencia realizada a…» delante y la referencia detrás, y si no hay acreedor y el concepto es solo su nombre, hace falta la otra pata); nunca lo que él dejó en «Otros» o sacó de traspaso (`traspasoNo|…` en `reciboNo`), lo rechazado, ni lo anterior al adelanto del mes pasado (sus últimos 7 días); se escribe con `setExpenseCat`, una vez cada 6 h si la nube no la acepta, así el widget cuenta igual) no lo necesita. El histórico (`histCandExisting`, clave por contenido 1:1) tampoco, pero sí mira las lápidas y los vínculos: un candidato cuya clave de ranura 1 tiene lápida en `deleted` o figura como `banco` en `gemelos` es «ya lo tienes apuntado» (`histCandLapidas`), no nuevo. Sin eso, lo contestado «es el mismo» volvía premarcado y entraba con lápida: invisible en la lista, pero restando del saldo de la cuenta diaria (`expenseCountsCash` no excluye lápidas a propósito: la base anclada puede incluirlas) y resubido en cada pull (el backfill de `syncCloudExpenses` ahora salta las filas con lápida).

Viaje: en `source` como último tramo `#n2` (`ob:trade_republic#dup#n2`), que un móvil o servidor anterior ignora (`split("#")[0]` sigue dando el banco y `[1]` la marca `dup`), y en `fecha` como mediodía + (ordinal−1) ms, porque el índice único de `expenses` es usuario+fecha+importe+comercio y sin ello la segunda fila igual chocaría y nunca subiría. Determinista: dos móviles que suban el mismo ordinal escriben la misma fila. Un móvil anterior funde las k filas al bajar (ve una, como hoy) y su importador no añade ninguna.

**Formato completo de `source` para un apunte de banco** (lo que leen `expenseFromRow`, `expenseBankOf`, `partirEntDeuda` y `bancoDeSource`/`ordinalDeSource` del servidor): `ob:<ent>[~deuda.<id> | ~recibo.<id> | ~meta.<id>][#dup][#n<k>]`, y lo mismo con `ob-hist:` (que no lleva `~deuda.`). Los tramos `~` van pegados al banco (una app anterior lee un banco raro y deja la fila fuera: el lado seguro); los tramos `#` van detrás y una app anterior los ignora. `~recibo.<id>` lo escribe la entrega del recibo que entra en Gastos; esta rama ya lo lee aunque no lo escriba. Cualquier lector o escritor nuevo de `source` (FIN-04 incluido) tiene que aceptar exactamente esa expresión: `/^ob(-hist)?:[^~#]+(~(deuda|recibo|meta)\.[A-Za-z0-9_-]+)*(#dup)?(#n\d{1,6})?$/`. `~meta.<id>` (aportación a una meta, 24/10/2026) es distinta en el lado seguro: una app anterior y el servidor sin desplegar leen el banco limpio y la CUENTAN como gasto normal (ver «Aportación a una meta» más abajo).

**Versiones mezcladas en la misma cuenta** (beta en un móvil, producción en otro): el móvil anterior baja las k filas y las funde en una (ve la de siempre); si edita o resuelve esa fila la vuelve a subir SIN `#n` y sin el milisegundo, así que su escritura choca con la ranura 1 (misma fecha, importe y comercio) y no toca las demás. No hay pérdida muda: las filas 2..k siguen en la tabla y el móvil nuevo las sigue viendo; lo único que converge contestando es la marca `#dup` de la ranura 1, que el viejo puede quitar o poner. Un servidor sin `ordinalDeSource` funde las k en el widget hasta que se despliegue `ingest` (orden de despliegue en `SETUP-SUPABASE.md`).

**Dos entradas del banco para un solo cargo** (revisión de la entrega 1): un banco puede entregar el mismo cargo como «pendiente» y como contabilizado en la misma respuesta, idénticos en todo lo demás. La señal es el `status`: en un grupo de iguales cada pendiente se da por cubierta por una contabilizada y solo las pendientes que sobran son cargos aparte (`importObExpenses`, `firme`). Sin señal —todas con el mismo estado, como una repetición al paginar— no hay nada que distinga «repetida» de «dos bizums iguales» y mandan los k del banco: es la función de esta entrega. El histórico sigue fundiendo los k iguales de una cuenta en un candidato (`skippedUniq`) y por eso nunca mete más de uno por grupo.

Un aviso (noti/Wallet) empareja UNA sola vez: `state.gemelos` ({avisoId, aviso, banco}, tope 500, viaja en `app_state` como `deleted`; entre móviles se UNE gane quien gane el estado —`fusionarGemelos` en `syncFromCloud`—, porque un vínculo es un hecho que vio un móvil y el otro no puede desmentir por no tenerlo; en esta rama `deleted` se une por hora mediante `lapidasUnion`, por la dependencia Recibos) se da de alta al marcar «posible repetido» (`gemelosDeImportacion` tras `importObExpenses` y tras el histórico), se conserva al resolver «es el mismo» y se suelta con «son distintos»; `gemeloOtraVia` e `histCandCercanos` saltan los avisos reclamados (`avisosEmparejados`). Borrar a mano un apunte OB o resolver sin gemelo localizable deja `{aviso:"", banco}`; una lápida de ranura 1 sin vínculo es, por tanto, un «es el mismo» de una versión anterior y el importador da por reclamado el primer aviso que casa. El emparejado automático por cuenta de filas decide sobre este mismo vínculo: añade `auto`, `ent`, `at` y `separado`. Agrupa por banco, fecha civil de Madrid e importe en céntimos con signo; cada fila sin id bancario consume como máximo un aviso no manual. Mantiene las dos filas internas, pero el banco lleva `possibleDup` (viaja como `#dup`) y `autoGemelo` local para ocultarlo en Gastos. El arranque y el updater central reconstruyen la marca desde los vínculos; separar levanta ambas marcas, conserva el vínculo y su hora, y gana a una copia antigua. Las uniones solo usan decisiones del mismo titular. `gemelosCambiosNube` compara las filas recibidas con la decisión local para reparar la marca mediante la API existente: es un intento sin acuse de fila, no una confirmación remota. El detalle y el límite de avisos idénticos se conservan en el acta de la candidata. Servidor: `presupuesto.ts` cambiado en la rama, SIN desplegar; un servidor sin él sigue fundiendo las k filas iguales en el widget. Límite que queda: dos AVISOS idénticos (mismo día, importe y comercio) siguen fundiéndose en la nube y al bajar (clave sin id).

## Lápidas y contabilidad local (4.26.54)

`expenseCountsBudget` excluye filas cubiertas por `deleted` mediante `expenseIsTombstoned`; presupuesto y categorías heredan el criterio del servidor antes de `statsDelMes`. Gastos y últimos movimientos de Inicio las ocultan sin podar arrays ni borrar por ausencia. Copias de seguridad conservan el histórico crudo. No cambia identidad ni decisiones de duplicados. UUID manual y claves antiguas siguen vigentes. WeakMap indexa cada array `deleted`; los escritores lo reemplazan por copia y los memos de presupuesto dependen de él.

`expenseCountsCash` y `insumosSaldoGasto` conservan su comportamiento: no se trasladan las lápidas de presupuesto a los anclajes de saldo. Una base histórica puede haberse despejado incluyendo esa contribución; retirarla sin reanclaje verificable movería efectivo. Este arreglo del Gastado no migra bases ni pretende resolver la contabilidad de una lápida en una cuenta calculada. Tras instalar APK51, el widget recupera sus cifras y Gastado/Disponible se mantienen al reabrir. El saldo mostrado difiere de la captura anterior a abrir la app: su coherencia entre ambas fotos no queda validada. FIN-05 sigue pendiente de repetir pago real.

## Clasificación bancaria opcional (beta 4.26.53.1)

`mapTransaction` mantiene nombre/nota/identidad y transmite `concept` solo desde remittance_information más `mcc` opcional de cuatro dígitos. La descripción del código bancario sigue en note pero nunca se usa para clasificar como comercio. `flattenBankTx` y `histFlattenHistoryLinks` transmiten esos campos a `categoryOfBankTx`, usado solo al crear nuevos gastos. La categoría aprendida/reconocida por nombre gana; después concept solo con tarjeta y nombre genérico Movimiento/Movement/Transaction/vacío, excluyendo transferencia/Bizum/recibo/alquiler/nómina/devolución/refund; después MCC acotado (5411 super, 5462 pan, 5812/5813/5814 bares). Un Otros aprendido gana también; categorías neutras/modelados/ingresos conservan sus rutas. No cambia identidad, nombre persistido, dedup, lápidas, ACK ni histórico existente. Note conserva el concepto visible. Sin datos útiles, Otros. Cliente antiguo ignora ambos campos y cliente nuevo mantiene comportamiento anterior sin ellos; bank-sync compartido desplegado con autorización el 26/9/2026 (Action 36271682736, SHA 6408c2fa), sin migraciones. Cliente publicado en beta 4.26.53.1, Action 36271729679/SHA 1f8a3b23. Sin sincronización real TR verificada; véase el brief TR para evidencia y límites.

Contratos oficiales: [Enable Banking Transaction](https://enablebanking.com/docs/api/reference/#transaction) y [Visa Merchant Data Standards, abril 2026](https://usa.visa.com/dam/VCOM/download/merchants/visa-merchant-data-standards-manual.pdf). No se ha verificado que TR entregue estos campos en una conexión real.

## Descarga de gastos cloud (FIN-07, 4.26.52)

`pullExpenses` recorre la tabla accesible por RLS con `id DESC` y `id < cursor`, en páginas de hasta 1000. Una página corta puede reflejar un límite de PostgREST; solo una página vacía termina. UUID es clave primaria estable; `fecha` puede editarse y no sirve de cursor. Se valida progreso estricto y se acumula en memoria, sin mezclar ni guardar por página. El resultado vuelve en fecha DESC/id DESC para conservar la prioridad previa de la mezcla y los ACK de FIN-05. Un error/payload inválido rechaza todo; `syncCloudExpenses` no actualiza estado ni coveredEvents con páginas parciales.

La lectura entera se repite en cada vuelta a primer plano, así que lo que no cambia no se rehace (19/10/2026). `expensesFromRows` reutiliza el gasto de la lectura anterior cuando las 13 columnas que lee `expenseFromRow` (`EXPENSE_ROW_COLS`) son idénticas, la categoría resuelta en vivo coincide (lo aprendido a mano puede cambiarla sin tocar la fila) y nadie ha tocado el objeto desde entonces; si no, reconstruye. `autoCategory` recuerda el barrido de palabras clave por texto normalizado (`_AC_KW`, tope 5.000), pero `USER_OVERRIDES` se consulta antes, en vivo. Si la mezcla deja todo igual salvo `lastSync`, el updater devuelve el estado anterior: no hay render ni escritura. La hora de la lectura viaja aparte por `mcSetLecturaNube`: la escuchan el efecto del widget (un contador en App, para que reciba igual la prueba de lectura de FIN-05) y la línea «Última sincronización» de Gastos (`SyncHora`, que muestra la más reciente de `lastSync` y la lectura).

No hay snapshot común entre peticiones: filas existentes que conservan UUID y visibilidad se recorren una vez; altas en un tramo ya recorrido y ediciones posteriores a la lectura se recuperan en otro pull. Una ausencia nunca se convierte en borrado, lápida ni decisión de duplicado. `mergeExpensesFromCloud` mantiene su identidad FIN-03 y reglas de notas; una sola mezcla final conserva referencias cuando no cambia nada y el guardado partido. Con backend actual no se promete detectar filas que pierden visibilidad mientras se descarga.

`flattenBankTx` ya reúne `accounts[].transactions` sin tope global y guarda el feed diario en `bankTx`. No equivale a un histórico bancario completo: Edge diario pide mes vigente con margen, y el proveedor tiene límites de 2000 filas/12 páginas/tiempo por cuenta. El import histórico separado conserva UID/cuenta y avisos de recorte. El aplanado diario conserva banco, no UID; ampliar esa identidad exige otro objetivo. Una descarga completa de expenses no elimina estos límites externos. Sin cambio ni despliegue de Edge/migraciones. El orden por PK funciona sin nuevo índice compuesto user_id/id; su coste bajo RLS queda pendiente de medición backend autorizada.

## Liquidación y archivo de deudas (4.26.67)

`debtBalance` proyecta el saldo con `value`, `asOf` y la amortización mensual; un 0 calculado no prueba el pago bancario. `settledAt` solo se fija tras confirmación explícita en Plan → Deudas o una amortización total introducida por la persona. `archivedAt` se admite únicamente con saldo cero y liquidación confirmada; oculta la tarjeta de la lista activa, pero conserva la deuda y su `id` en `state.debts`. Gastos y sus filtros siguen resolviendo los movimientos con `debtId` contra esa colección completa. Mostrar de nuevo una deuda archivada no la convierte en pendiente: para corregir un saldo real positivo se edita, y esa edición limpia la marca de liquidación. El borrado físico se bloquea si alguna fila de gasto está vinculada. No se crean pagos ni se reescribe el histórico.

El mes `ymNow` y el día de cobro de deuda usan Europe/Madrid, igual que `startDay` y la serie de Inicio. Todos los consumidores de `ymNow` pertenecen a deudas: alta manual, compra financiada, migración sin ancla, edición sin plazo, saldo, actividad y pago final. La migración sólo completa `asOf` ausente; no modifica anclas conocidas ni acredita nacimiento. `startDay` conserva el nacimiento real y no aplaza el cargo del mismo día: una financiación de 1.000 € que amortiza 100 € debe 900 € el día 1 si cobra ese día, y 1.000 € si cobra el día 5. Las cuotas previas compensan el cargo del mes según ese mismo día de Madrid; los préstamos sin plazo conservan su proyección por meses completos.

## Ahorro mensual en Metas (4.26.25)

`state.aportaciones` es planificación, no un libro de movimientos. Sus importes alimentan
`totals.ahorroMensual`, que usan las fechas estimadas de las metas y la proyección de
Inversiones. `SavingsPlanCard` devuelve la puerta a Plan → Metas y edita una copia local:
Guardar reemplaza el array una vez; Cancelar no toca el estado. Esta pantalla nunca crea
`expenses`, ingresos, traspasos ni operaciones bancarias. El importe acepta separadores de
miles y decimales del idioma sin rebajar silenciosamente una aportación.

## Plan y recibos v4.1 (4.26.8)

`planChargesMonth` en `08-motor-bank.js` es la fuente única para separar cargos pagados,
pendientes, deudas, traspasos e ingresos del mes. Es un helper puro: Plan (`14-v4-screens.js`) y
Pregúntame (`16-help-assistant.js`) consumen el mismo resultado, de modo que el anillo, la cuenta
con menos margen y la respuesta local no pueden discrepar. Una deuda sin día sigue restando como
pendiente, pero nunca se convierte en una fecha visible inventada. Un saldo ausente conserva el
estado desconocido; no se normaliza a cero.

Inicio, el saldo y «Puedes gastar» del widget siguen esa misma regla con una deuda sin día (`debtSinDia`, 07):
está pendiente hasta que se marca a mano su cargo o se le pone día. También la paga el cargo que enlazó la app, si el mes
anterior tiene ya el suyo y el saldo se leyó otro día posterior al cargo (`cuotaSinDiaProbada`, 08). El `value` de las cuentas se sigue anclando
con el día 1, como en las versiones anteriores; `cuotasSinDiaEnElSaldo` suma al pintar lo que aún no ha salido,
solo si el `value` viene de antes de este mes. Al cerrar el mes la cuota se resta, como un recibo sin día.
Si el mes en que se ancló sigue sin cerrar, el `value` lleva aún aquella cuota y se descuenta (`cuotasSinDiaSinCerrar`):
pasa entre el cambio de mes y el cierre, y al actualizar sin cuenta diaria, porque el cierre salta esos meses (`cierreDesde`).
Con qué mes se ancló cada cuenta lo dice `anclaReglas.ap`, la hora en que se aplicó su saldo, y no `lastBankSync`, que se sella al leer cualquier banco.
Una cuenta del banco sin `ap` la ancló una versión anterior a la 4.26.372 y no se deduce cuándo: hasta que se aplica una lectura suya,
saldo, previsto, «Puedes gastar», estado de la cuota y cierre de mes dan lo mismo que antes (pagada desde el día 1 en Inicio, salvo
Recibos, que la espera). Lo decide solo `cuotaSinDiaComoAntes` (07). El cargo marcado a mano la paga también ahí.
`saldoLeidoAt` no vale en su lugar: conectar una cuenta que se tecleó conserva la hora vieja con el `value` nuevo. El puente de TR (`applyTrCash`, 00) guarda su `ap`;
una cuenta sin banco sigue con la hora de lo tecleado.

Inicio y la clasificación de fijos de Plan usan `fixedPaymentState` para separar fecha prevista
y evidencia de pago (INC-3009-01). Un cargo BOOK hasta hoy, del banco y mes, con nombre/importe
compatibles solo acredita pago si hay un único cargo y recibo/cuenta compatible. El importe puede
ser el bruto compartido o el de esa ocurrencia del calendario. `paidYm` + `paidDay` válido conserva
la confirmación en otro dispositivo sin feed. No se escribe estado al renderizar. Sin evidencia,
un fijo vencido sigue pendiente y se muestra «Sin pago acreditado»; sin día muestra —.

Editar el día usa la misma lectura antes de persistir una confirmación. La conciliación advisory
puede aportar cobertura para `wait` únicamente con feed reciente del mismo día local; esa ausencia
no acredita un pago ni prueba impago. No dispara una sincronización bancaria automática. La
proyección monetaria (`isPaidIn`, `monthNetForAccount`) conserva su contrato de calendario para
no reanclar saldos por esta corrección de tarjetas. Deudas, puntuales e ingresos no cambian en
INC-3009-01. El caso real aún exige comprobación móvil; un feed ausente, incompleto o ambiguo
no permite identificar un recibo por suposición.

`BillsManagePush`, también en `14-v4-screens.js`, es la única pantalla de gestión de recibos. Se
abre desde Plan o desde Ajustes → Dinero. En un arranque frío, Ajustes deja la intención en
`window.__mcOpenBillsPending` y Plan la consume cuando su montaje diferido existe; no se fuerza
el montaje, no se duplica el gestor y no se toca `11-app-main.js`. Las hojas de alta y detalle son
diálogos hermanos con nombre accesible, contención y restauración de foco y pila Atrás propia.
`useEdgePageClose` es el compositor compartido con `InvestmentsPush`: dentro de la WebView acepta
el deslizamiento horizontal desde cualquier zona no interactiva; en Android 14+ consume el progreso
predictivo del borde a través de `MiCartera.setEdgeBackEnabled`. Solo hay un callback mientras una
de esas hijas está abierta y se devuelve Atrás a Capacitor si la web no confirma un receptor.
Los pictogramas de los recibos salen de `billGlyph`, un mapa local por nombre/tipo; no cambian el
banco del movimiento ni cargan una librería o servicio externo.

## Pregúntame híbrido (4.26.3)

`16-help-assistant.js` y `src/lazy/ayuda.js` son una ayuda de una pregunta y una respuesta corta. La capa local funciona
sin red y es la única que calcula cifras: reutiliza `monthBudgetStats`, `pendingBillsSummary`,
`saldoCuentaMostrada` y la proyección de la cuenta marcada para recibos. Las acciones pertenecen
a un catálogo cerrado y solo navegan a pantallas existentes; no escriben dinero ni disparan
sincronizaciones. `HelpHost` vive fuera de las pestañas y espera el montaje de Plan mediante
`requestAnimationFrame` acotado, sin cambiar `PlanTab` ni `11-app-main.js`.

La Edge `help-assistant` es un clasificador opcional, no un asesor financiero ni una segunda fuente
de cifras. Recibe exclusivamente `question` y `language`, verifica sesión y límites y pide a OpenAI
ids estructurados de tema/intención/banco. Nunca recibe estado, cuentas, movimientos, saldos o
reglas personales. Cliente y servidor rechazan patrones de IBAN, tarjeta, PIN/CVV, contraseña,
clave y token; cliente y Edge validan además el cruce tema→frase antes de mostrar una acción.

La consulta requiere consentimiento informado y revocable. Usa Responses, Structured Outputs,
`store:false`, salida de 180 tokens y `reasoning:low`; el modelo se elige con
`OPENAI_HELP_MODEL` y por defecto es `gpt-5.6-sol`. Sin `AELY_HELP_AI_ENABLED=true` o
`OPENAI_API_KEY`, devuelve 503 controlado y la ayuda local continúa. 404, 429, 503 y timeout nunca
se presentan como una respuesta de IA. Activación, coste y límites están en
[`briefs/asistente-hibrido-2026-09-16.md`](briefs/asistente-hibrido-2026-09-16.md).

### La despensa y sus tres ardillas: `public/despensa.js`, fuera del bundle (28/12/2026)

Tres ficheros de `src/lazy/`: `despensa-oferta.js` (las cuentas y la franja), `despensa.js` (el toque y la que celebra) y
`despensa-gestos.js` (las otras dos). Se piden solo con el límite agotado (`DespensaPuerta`, 03). Cuál sale:

- **Celebra**: al tocar «Usarlos» si lo guardado llega a tapar lo pasado, también si lo deja justo a cero.
- **Triste**: al tocar «Usarlos» si no llega. El dinero se guarda igual y antes que la animación.
- **Se guarda la bellota**: al pasarse del límite, aunque sea un céntimo, con la despensa vacía. Una vez por periodo; justo en el límite, no.

La marca de «ya vista» es `settings.despEsc`, el inicio del periodo y nada más: `fusionarEstado3` junta los ajustes clave a clave, así que
dos móviles no se pisan, y no toca `expenses`. Se pone al empezar la escena; si no se ha podido enseñar, no se pone. La triste también la pone.

Las posturas van en `public/despensa-esconde.bin` y `despensa-triste.bin`, una cada 1/60 s: cabecera JSON y las webp seguidas. `mcDespensa.espera`
las pide con Inicio a la vista y parado, nunca en el arranque ni en mitad de un gesto, ni con el candado puesto; la de la bellota espera
además a que se vaya cualquier aviso («Presupuesto del mes agotado»). Con «reducir movimiento» no se piden. Deslizar, cambiar de pestaña o
mandar la app al fondo corta la escena en ese fotograma.

**Las baja solo quien las va a ver, y una vez.** Son 1,4 MB: ni `sw.js` las precachea, ni van en `bundle.zip`, ni en `www/` (la APK). Se guardan
en una caché aparte, `aely-dibujo-<escena>-<huella>`, que el SW no borra al cambiar de versión. `build-app` mete el SHA-256 de cada una en
`public/despensa.js`, que sí va en el paquete firmado: lo que no case no se usa ni se guarda. De dónde salen:

| Dónde | De dónde |
|---|---|
| Web | de su propia carpeta |
| App, canal estable (e iOS) | de Pages, con `fetch`: deja leerlas desde otro origen y está en el `connect-src` |
| App Android, canal beta | sueltas en la release `beta`, por `CapacitorHttp`, que GitHub no deja leerlas con `fetch`; si no están, de Pages |

Sin red, tres intentos y se queda quieta. Si en 8 s no ha llegado, no sale: lo bajado se guarda y vale para la próxima vez que se vea Inicio.
En ninguno de los dos casos se da por vista. La triste, sin sus posturas, se queda en un fundido, con el dinero igual.

### El chat de la ardilla: `public/chat.js`, fuera del bundle (23/12/2026)

La hoja que abre la ardilla de Inicio. Cuatro ficheros de `src/lazy/`: `chat-cifras.js` (las cuentas, puras), `chat-ardilla.js`
(ella: el vuelo del círculo a la cabecera, mirar, asomarse), `chat.js` (hoja, hilo y `window.MC_CHAT`, cuyo contrato va en su
cabecera) y `chat-preguntas.js` (las tres preguntas). **Ninguna cifra se calcula en el chat:** salen de `dashboardBudgetStats`,
`cycleTiming` y `cyclePaceState` (Inicio), `planChargesMonth` (Recibos) y `categorySpentByMonth` (Categorías de Gastos); si una
pantalla cambia su cuenta, el chat cambia con ella. «¿En qué se me va?» compara meses naturales cerrados: el mes en curso y un
primer mes a medias no sirven para decir que algo ha subido. Sin ningún mes cerrado ni gastos en este, enseña el último mes con
gastos y lo nombra. Lo que no se sabe sale «—» con el porqué.

`HelpAssistant` (16) sigue llevando lo de siempre (órdenes, temas, permiso de la IA) y le pasa al chat su respuesta ya pintada;
lo que se pregunta con los botones no sale del móvil. `chat.js` se pide al posar el dedo, no al arrancar; si no llega, se
espera 900 ms y se abre la hoja de ayuda de siempre: nunca un toque sin respuesta. Mientras espera, «atrás», cambiar de pestaña o
de cuenta lo anulan. Las respuestas leen los datos de ahora (`helpSnapAhora`), no los de cuando se abrió la hoja. Ampliar el chat es llamar a `MC_CHAT` desde
otro fichero, sin tocar estos.

**Las que han subido: `public/chat-bajas.js`** (24/12/2026). `chat-bajas.js` (cuentas, vigilancia, aviso) y `chat-bajas-hoja.js`
(sus hojas); la puerta, `chat-bajas-puerta.js`, va al final de `chat.js`. Aparte porque el aviso tiene que llegar sin abrir el
chat: `App` (11) lo pide solo si hay algo vigilado y, con cuenta, después de leer la nube. Los cobros son los de `csModelo`
(calendario). Guarda dos listas en el estado, unidas por `id` en `fusionarEstado3`: `subsVigila` (qué se vigila y desde qué
día) y `subsAvisado` (la huella de los cargos ya avisados). Van separadas: en la misma fila, quitar la vigilancia en un móvil
mientras el otro avisaba la resucitaba. Ninguna cifra de dinero las lee.

### La primera apertura y los tutoriales: `public/tutoriales.js`, fuera del bundle (24/12/2026)

Seis ficheros de `src/lazy/`: `tutoriales-ardilla.js` (ella: saltar, posar, mirar; y su CSS), `tutoriales-guia.js` (el velo, la luz, el
bocadillo y pasar de paso), `tutoriales-bienvenida.js` (las cinco pantallas de quien abre la app por primera vez, con crear cuenta y
entrar dentro), `tutoriales-plan.js` (los de «Tu plan»), `tutoriales-dinero.js` (los de «Tu dinero») y `tutoriales.js`
(Ajustes → Tutoriales). «Tus inversiones» no se monta de verdad: lee precios de la red; se pinta con sus clases y datos inventados. El chat
tampoco: de `chat.js` solo se usa el estilo, y la respuesta es inventada. «Conoce Fuvy» es una guía más y también la primera vez: App lo abre solo tras la bienvenida (`tourSeen:false`, `tutOpen` en `"primera"`), con un saludo y un cierre que ofrece conectar el banco. En el bundle solo quedan las puertas: `Onboarding` (10) y `TutorialesHoja` (11).

`Onboarding` pinta un fondo en `#root`, y con él se retira la pantalla de carga; la bienvenida cuelga del `body`. Quien guarda el tope y
da la app por empezada sigue siendo `finish`, en 10. Solo sale con `onboarded:false`; `__mcBootReady` espera entonces a este fichero.

**Un guiado enseña, no hace.** «Conecta tu banco» usa pantallas de prueba con bancos inventados (leer uno de verdad gastaría una de las
pocas lecturas al día que da PSD2). «Apunta un gasto» monta la hoja real, `ApuntarSheet`, con `ensayo` y un estado inventado, y la guía
nunca pulsa su botón. «Cada gasto en su sitio» pinta Gastos, la ficha y el límite con las clases y los nombres de la app, sin montar
sus pantallas: esas guardan. «Tu presupuesto y la despensa» hace lo mismo con la tarjeta del mes, sin `despensa.js`. «Tus suscripciones» monta el calendario de verdad con recibos inventados y un `set` que no hace
nada. Lo que se toca encima de Inicio cae en una capa transparente. Los hechos se guardan en `micartera_tut_hechos`
(solo en ese móvil); ninguna otra cosa se escribe.

«Tu plan» enseña las piezas de verdad: la lista (`PlanRecibos`, `RptDeudasVista`, `RptMetasVista`), la hoja del recibo y «¿Te llega?», con
estado inventado, `set` vacío y `ensayo`. Las que cogen el candado y el Atrás (altas, fichas, aportar) se pintan con sus clases. Su página
cuelga del `body` y no de `.tt`, porque las hojas de verdad también, y la lista «Todos» va `inert`: su «Añadir» abriría la hoja de verdad.
Los tutoriales pequeños van en `mas`, al pie de la hoja del suyo, y no cuentan en «n de m».

Para añadir uno: su línea en `ttLista` (textos `tt_*` en 01, en los tres idiomas), su dibujo en `TT_DIB`, sus pasos en `JUEGO` y su
celebración en `fiesta`. Un paso dice dónde ocurre (`pag`, `capa`), qué se ilumina (`foco`, `aro`), qué pasa al tocarlo y su texto; con
`manten`, dejar el dedo puesto también es tocar. Sin
pasos en `JUEGO`, la tarjeta abre solo su hoja con la explicación.

### Importar una hoja: `public/import-hoja.js`, fuera del bundle (recorte-303)

`15-import-hoja.js` solo tiene la puerta (`SheetImport`, `hojaCarga`). El lector y sus pantallas están en
`src/lazy/import-hoja.js` y se piden al tocar la fila de Ajustes. El SW lo precachea y el OTA y el APK lo
llevan dentro, así que abre sin conexión; si no llega en 8 s se avisa y la fila se puede volver a tocar.
Los 8 s son de quien espera, no de la petición: tocar mientras la precarga en reposo sigue en camino estrena plazo, y a los 4 s
sin respuesta (o si aquella falla) se pide una vez más. Lo que está en camino no se tira al vencer: manda la primera que
trae la pantalla y la otra ya no se ejecuta; nunca hay más de dos (`tests/puerta-trozo`, `e2e/compartir-perezoso`).

La carga (`trozoCarga`) y la puerta (`PuertaTrozo`) son comunes: desde i307 (20/12/2026) también van así
«Compartir cartera» (`19-compartir-datos.js` → `src/lazy/compartir-datos.js` → `public/compartir-datos.js`) y el
conversor de monedas (`CurConverterPanel` en 10-app-components → `src/lazy/conversor.js` → `public/conversor.js`).
Desde recorte-312 (22/12/2026), también importar el histórico del banco (`BankHistoryImport` y las `hist*` que solo
usa ella → `src/lazy/import-banco.js` → `public/import-banco.js`); lo que comparte con el sync diario sigue en 08.
Desde la 4.26.317, también las copias automáticas (`AutoBackupsPanel` → `src/lazy/copias.js` → `public/copias.js`).
Desde el 26/12/2026, la unión de las metas con la nube (`cloud.pullState` → `src/lazy/metas-nube.js` → `public/metas-nube.js`).
No es una pantalla: si no llega, la lectura falla como sin red y no se sube nada hasta la siguiente.
Desde la 4.26.319, Actividad, Privacidad y Términos, y Sugerencias (`PuertaPanel` → `src/lazy/paneles.js` →
`public/paneles.js`).
Desde el 23/12/2026, «Revisar esta beta» (`BetaReviewPanel` → `src/lazy/panel-beta.js` → `public/panel-beta.js`); la
lista, las huellas y los veredictos siguen en 10. Y la pantalla y el alta de un viaje (`ViajeView` y `ViajeCrear` →
`src/lazy/viaje.js` → `public/viaje.js`), con sus cuentas en 19. Y lo de dentro de
Compartido (`Shared`, `HogarMesCard` y `HogarSection` → `src/lazy/compartido.js` → `public/compartido.js`): la foto del
hogar y las cuentas siguen en 08, 10 y 13. La hoja de «Pregúntame» (`HelpAssistant` → `src/lazy/ayuda.js` →
`public/ayuda.js`): el botón, la foto de sus cifras y `HelpHost`, en 16. Y la proyección que se despliega al pie de
Inversiones (`Projection` → `src/lazy/proyeccion.js` → `public/proyeccion.js`). Desde el 25/12/2026, los paneles de
bróker de «Mis bancos» (`TRSync`, `MyInvestorSync`, `BrokerImport`, `BrokerApiCard` y su alta → `src/lazy/brokers.js` →
`public/brokers.js`): los puentes, las sesiones, la lectura sola y lo que aplica posiciones siguen en 05 y 06, porque
corren sin abrirlos; la puerta es `PanelBroker` (06). La hoja de añadir y editar un recibo por pasos (`ReciboPasos` →
`src/lazy/recibo-pasos.js` → `public/recibo-pasos.js`): se pide al ver Recibos y al abrir «Tus recibos»; la puerta es
`PuertaReciboPasos` (14). Y la propia «Tus recibos» con su ficha y su alta de antes (`BillsManagePush`, `BillsItemSheet` y
`BillsAddWizard` → `src/lazy/gestionar-recibos.js` → `public/gestionar-recibos.js`, 30/12/2026): se pide al ver Recibos; la
puerta es `PuertaGestionar` (14), la misma para el modo sencillo. Los pasos para conectar CaixaBank desde un móvil (`bancoPasos` →
`src/lazy/banco-pasos.js` → `public/banco-pasos.js`, 26/12/2026): su página abre la app si el navegador es de móvil y la
vuelta a la web sale bloqueada; la puerta es `bancoSale` (08), por la que pasan los dos sitios que abren un banco (10 y
11). Si la pieza no carga, el banco se abre como siempre. imagin no pasa por ella: no deja entrar por la web. Y el informe del
mes (`shareMonthReport`, en 02, pide `src/lazy/informe.js` → `public/informe.js`).
Y el calendario de Suscripciones (`CalendarioSubs`), tres ficheros en uno:
`src/lazy/calendario-logica.js` (qué es suscripción y qué cobra cada mes), `calendario-hoja.js` (la hoja que se pasa,
un lienzo WebGL movido fuera de React) y `calendario-subs.js` (la pantalla) → `public/calendario-subs.js`. La detección
(`detectSubscriptions`) sigue en 01. Y qué marca es cada nombre: `src/lazy/marcas.js` (la única tabla nombre → marca, nombre
limpio y logo) y `marcas-trazos.js` (los trazos, que genera `npm run logos:inv`; los que no traen los paquetes, con su origen y licencia, en `scripts/marcas-cuadro.mjs`) → `public/marcas.js`. Quien lo pinta es
`IconoDe` (02), con el icono de la categoría si no llega.
Desde el 26/12/2026, el cajón de Ajustes (`SettingsHoja` → `src/lazy/ajustes.js` → `public/ajustes.js`): la puerta es
`SettingsPanel` (10), que lo pide al premontarse en reposo y guarda los avisos que lleguen antes que él (abrir el histórico o
el panel de beta).
`trozosCalienta` los deja leídos en
reposo, ya arrancada la app (al premontar Ajustes o al montar `HelpHost`), para que abrirlo no tarde más que antes.

La Ayuda y el informe pasan por `trozoToque` (15): se dibujan con cifras, así que lo que llega tarde se abre solo si siguen
la misma cartera y la misma pantalla, con el estado de entonces; el informe es siempre el del mes en que se tocó. Vive un
toque, el último, y si tarda se ve `EsperaToque` con su «Cancelar» (`tests/toque-que-espera`, `e2e/toque-que-espera`).

«Contar un problema» (orden 69, `AvisosHoja` en `paneles.js`) solo existe con la seña de administrador, en beta y
fuera del modo pruebas (`mcAvisosDe`, 00-core). El aviso se guarda antes en `localStorage`, cada uno en su clave
(`micartera_aviso:<uid>:<id>`, para que una pestaña no pise lo de otra) y fuera del estado, y `avisosVacia` lo manda con `cloud.aviso` a `app_events` (kind `aviso`, id propio en `message`):
busca su id antes de insertar y exige la fila devuelta. La tabla no tiene clave única, así que el intento se apunta en la
cola justo antes del insert y, sin respuesta, no se manda otro en 2 minutos (contados con `performance.now()`: la hora del móvil salta): solo se busca la fila. Pasados esos 2 minutos, un envío que no
acaba tampoco frena el siguiente; si al final llegaban los dos, quedan dos filas con el mismo id. Entre pestañas, Web
Locks (`mc-avisos`) y esa misma marca. Se reintenta al abrir, al volver la red, al abrir la hoja y solo, de 1 a 30 min.
`mcAvisoDetalle` acota por campos (el JSON sale entero) y el diagnóstico solo cuenta motivos, sin datos de otros recibos.
«Tus avisos» es de ese móvil. Lo arreglado se apunta en `src/data/avisos-resueltos.json` (`[{id, v}]`), que
`build-app` publica aparte. `scripts/avisos.mjs` ordena filas ya guardadas en un JSON local; no lee de la nube.
Las demás respuestas van en el mismo fichero como `[{id, e}]` (nunca `e` y `v` en la misma fila), con `e` de:
`dato`, `sabido`, `ayuda`, `apuntada`, `no`, `banco`, `borrar`, `fuera`. Frases fijas y aprobadas, sin servidor:
el arreglo gana a la respuesta, manda la última y una `e` desconocida (o una app anterior) enseña «Enviado».

Cada trozo nuevo: línea en `build-app`, en el `SHELL` de `public/sw.js`, en `check-syntax` y en `E2E_MAP`
(`e2e/compartir-perezoso` los abre sin red y sin copia). ReservaRules/bolsasAplica no se movieron aunque la app
no los llama: los anclan tandas de `scripts/beta-sources.json` y moverlos cambia su huella de revisión.

### Órdenes: `public/asistente.js`, fuera del bundle (#938, fase 1)

«El cargo de 25 es la piscina» o «pon el cargo de 60 en ropa», sin modelo ni red. Son dos ficheros de
`src/lazy/` que `build-app` une en `public/asistente.js`: el intérprete (`asistente.js`), que solo lee,
y el ejecutor (`asistente-ejecutor.js`). Van aparte porque el index no tiene margen en su presupuesto.
Se piden con la primera pregunta y el SW los precachea, así que valen sin conexión; si no llegan en
1,5 s contesta la ayuda de siempre.

- `16-help-assistant.js` declara `MC_ASIST` y pregunta primero al intérprete; si la frase no es una
  orden sigue el camino de arriba. `11-app-main.js` le deja el estado vivo y `set`; `04-tab-gastos.js`,
  `setCat` y la tarjeta de traspaso. El ejecutor llama a las funciones que ya usa cada ficha
  (`linkFixedPayment`, `marcarCuotaAMano`, `setCat`…): no hay otra regla de dinero que mantener.
- Nada se escribe sin el «Sí» de `askConfirm`, que enumera lo que cambia. Entre la tarjeta y el «Sí»
  puede entrar el banco o el otro móvil: `vigente` se repite justo antes de escribir y, si algo de lo
  enseñado (o la categoría del cargo) ya es distinto, no se toca nada y se dice.
- Una palabra sin entender, una negación o dos órdenes juntas frenan la orden. Varios cargos posibles
  se ofrecen para elegir; nunca se adivina.
- La frase no sale del móvil, tampoco para avisar de lo que no se entendió.

## Lectura bancaria (4.25.4)

**Candidato de descarga incompleta (13/10, sin desplegar).** `readReason` separa fallo del
proveedor, respuesta inválida o continuación repetida de los topes propios de páginas, filas y
tiempo. Los avisos es/en/ca distinguen ambos grupos y el tramo antiguo pendiente (`gapPending`),
que por sí solo no significa que se haya cortado la lectura actual. El fallback
`bank_read_partial` sigue atendiendo respuestas de servidores anteriores sin motivo.
El diagnóstico diario e histórico añade `reasons` y `failureCodes` de vocabulario cerrado,
también ante un error con cero páginas; no registra cuentas ni texto del proveedor.

`flattenBankTx(links, prev.bankTx)` conserva el extracto anterior de un banco incompleto y de
bancos omitidos en esa respuesta. Solo añade al banco incompleto filas nuevas BOOK con id único,
importe finito y fecha válida no futura; no reemplaza ids conocidos ni toma decisiones con
filas sin identidad de una cuenta cortada. Si solo falla el SIGUIENTE trozo antiguo y todas
las cuentas entregadas están completas, las filas sin id del prefijo ya sellado sí se guardan:
conservan la multiplicidad máxima por grupo y estado, sin sumar lectura y caché.119 puede
acusar ese prefijo; descartarlo por el fallo posterior quemaría filas. Los bancos completos
conservan su comportamiento anterior. El mismo
extracto conservado alimenta las pruebas de pago y el guardado final de App. El importador
mantiene sus lápidas, ordinales y vínculos de gemelos. Un fallo del proveedor/tiempo o una clave
repetida no ofrece cursor ni acuse del tramo sin recibir; los trozos antiguos ya sellados sí
pueden entregar su cursor. Se conserva la excepción previa de desbordamiento de la ventana por
páginas/filas descrita abajo; no se cambia el protocolo119.

Revisión de reservas13/10, sólo fuente: el desborde de ventana con acuse119 admite el prefijo
sin id por multiplicidad máxima, incluso con page_limit/row_limit en cuentas. Otros cortes siguen
exigiendo identidad segura; el sellado no admite fechas futuras. previous omitido se trata como [].
Un expired explícito retira sólo el snapshot crudo, conservando el libro de Gastos. Timeout y límite
de ventana tienen avisos distintos; el pendiente antiguo con cuentas completas conserva el
actualizado del saldo. [Revisión y gates](briefs/bancos-descarga-incompleta-20261013.md).

Detalle, evidencia sintética y límites: [brief del candidato](briefs/bancos-descarga-incompleta-20261013.md).

`bank-sync` usa `fetchBankTransactions` para sync e histórico: continúa aunque una página esté
vacía si hay cursor; máximo 12 páginas, 2000 filas y presupuesto acotado por cuenta. El deadline global
de 60 segundos permite devolver las cuentas leídas y señalar las que no pudieron consultarse. Conserva resultados
parciales y los declara con `truncated` / `transactionError`. El histórico incluye enlaces
inactivos sin consultarlos. `bankReadWarnings` traduce errores por banco en la previsualización;
el sync manual tampoco anuncia «al día» cuando la lectura está incompleta. El histórico acepta
una lista de bancos, consulta solo esos enlaces y los recorre estrictamente de uno en uno: no abre
dos sesiones PSD2 simultáneas. Tras un 429 el cliente conserva una espera de seis horas y no vuelve
a llamar ni recomienda reconectar.
La UI no manda varios bancos dentro de la misma invocación: los recorre en serie y hace una
petición `bank-sync(dateFrom,[banco])` por cada uno. Así conserva la cola estricta que evita 429,
pero cada banco estrena el deadline de 60 segundos; uno lento no puede dejar al siguiente sin
turno. La Edge deja un diagnóstico cerrado por lectura (`ok`/`empty`/`partial`/`error`, cuentas,
filas, duración y `dateFrom`) sin uid, IBAN, comercio, importe ni payload bancario.

**Tramo antiguo del sync a demanda (INC-2709-06).** El sync pide el día 1 del mes menos 8 días y
el cliente tiraba lo anterior: quien pasaba semanas sin sincronizar perdía ese tramo. Ahora, si
el cliente manda `recoverGaps:true` y el último éxito (`bank_links.last_sync`) cae antes de esa
ventana, `bank-sync` lee además lo que falta, con estas reglas (`bank-sync/demand-window.ts`):

- La lectura de siempre (saldos y ventana) va primero, para todos los bancos, y nada del tramo
  puede cambiarla: el tramo va después, en su propio `try`, y su fallo solo deja el cursor quieto.
- El tramo se pide por trozos de fechas cerrados (`date_from` y `date_to`), de antiguo a nuevo. Un
  trozo solo cuenta si todas las cuentas del enlace lo paginaron entero; el primero es un solo día.
- `last_sync` hace de cursor, sin columna nueva: un trozo sellado deja el último milisegundo de
  su último día, y el final del tramo deja «ahora». No sale de la fecha de las filas, así que el
  orden en que pagine el banco da igual, y solo sube (`lt`).
- Doce llamadas a `/transactions` por cuenta y pulsación, compartidas entre ventana y tramo. Un
  hueco largo se rellena en varias pulsaciones; la respuesta lo dice con `gapPending`.
- Si la ventana no cabe en esas doce llamadas (o en las 2000 filas del lector) no hay tramo posible y `last_sync` sube a «ahora»,
  como antes de existir el tramo. Con un error a media lectura o una cuenta caída no se mueve.
- El banco no entrega más de 90 días: un hueco mayor se pide desde ese tope y se señala con
  `gapBeyondCap`.
- **Reconectar conserva el cursor (11/10).** Reconectar el mismo banco es la misma fila de
  `bank_links` con otra autorización (`bank-connect` hace upsert). Si vuelven exactamente las
  mismas cuentas (`bank-callback/reconnect.ts`: por IBAN y divisa, o por `identification_hash`;
  el `uid` no vale, cambia en cada sesión) `bank-callback` no toca `last_sync` y la lectura
  siguiente recupera el hueco como cualquier otro. Si cambian las cuentas, no hay identidad
  estable o es la primera vez, `last_sync` queda a null y el enlace arranca con la ventana de
  siempre: el cursor es del enlace y una cuenta nueva no puede heredarlo. Un hash o una divisa
  que falta en UN lado no desmiente (los enlaces anteriores a guardar el hash solo tienen IBAN);
  solo un dato conocido en los dos y distinto. Y «sin cuentas» solo borra cuentas y cursor si el
  banco lo confirma: si el GET de la sesión falla, `bank-callback` sale con `msg=error` sin
  tocar la fila.
- **Confirmación por quien inició (P2-01, 14/11, en fuente).** El `state` ata la vuelta del banco
  con quien llamó a `bank-connect`, no con quien vuelve: otra cuenta podía hacer que alguien
  autorizara su banco en ella. En modo confirmación (el state lleva `.c`: el cliente manda
  `confirm:true`, o el secreto `BANK_REQUIRE_CONFIRM=1` lo fuerza) `bank-callback` canjea igual,
  pero deja el enlace en `pending` con la huella SHA-256 de un token de un solo uso en `state`
  (`confirm:<hex>`) y manda el token a quien vuelve (`?bank=confirm&t=` en la web,
  `back.html?confirm=` en la APK). `bank-confirm` (JWT) lo pasa a `active` solo si el enlace es
  del usuario que llama, dentro de la hora siguiente a emitir el state y sobre la misma
  generación. `bank-sync` solo lee `active`, así que hasta entonces no se descarga nada. Sin
  `.c` todo sigue como antes. En el cliente son `back.html` y `vueltaBancoConfirma`
  (`11-app-main.js`), que solo confirma si este móvil salió a conectar. Repetir la vuelta del
  banco no da falsa alarma (22/12/2026): del último token aceptado queda en el móvil su huella
  (`mc_bk_hecho`), y con ella la vuelta repetida ni avisa ni llama al servidor.
- **Renovar no toca lo que funciona (23/12).** Pulsar «Renovar» ponía el enlace en `pending`: si el
  banco fallaba o la vuelta caía en otro navegador, se paraban saldo y movimientos de un permiso
  todavía vivo. Con el enlace `active` y con sesión, `bank-connect` solo guarda el `state` y su hora
  en `renov_issued_at`. El permiso nuevo espera en `renov` y `bank-confirm` lo cambia todo de una
  vez (sesión, cuentas, vigencia y `state_issued_at`); sin modo confirmación lo hace `bank-callback`.
  Si no llega, o vuelve sin cuentas legibles, el enlace sigue como estaba. Un enlace nuevo, caducado
  o a medias pasa por `pending`, como siempre. Quitar el banco o borrar la cuenta cierran también el
  permiso que esperaba; al borrar la cuenta va después de los activos y con tope propio, sin quitarles
  sitio. Lo vigilan `tests/bank-renovar.test.mjs` y `delete-account/revocacion.test.ts`.
- **Cuánto dura el permiso (26/12).** `bank-connect` pide el tope que publica Enable Banking para ese
  banco (`maximum_consent_validity`, en segundos) menos un día: casi todos dejan 180 días, alguno 90.
  Si la consulta falla, tarda más de 2,5 s o el dato no es creíble, pide 89 y conecta igual. Los
  permisos ya dados conservan su fecha. Lo vigila `tests/bank-permiso-largo.test.mjs`.
- Un cliente que no manda `recoverGaps` recibe solo la ventana; con hueco, su `last_sync` no sube
  para no quemar el tramo que un cliente nuevo sí puede guardar.
- **Acuse (12/10).** El cursor se escribía al leer del banco, antes de que el móvil tuviera las
  filas: una respuesta perdida dejaba ese trozo sin pedir nunca más. El cliente que acusa manda
  `acks` (un objeto por nombre de banco, vacío la primera vez) y con él `bank-sync` no escribe
  `last_sync` por lo que acaba de leer: lo entrega en `ack` (`cursor|clave del enlace`) y el
  cliente lo devuelve en la pulsación siguiente, que es cuando se escribe (`ackCursor`: de ese
  enlace y esa autorización, con la forma exacta que emite el servidor, no futuro, nunca hacia
  atrás; la escritura va filtrada por `id` y solo se da por hecha si no devolvió error).
  `last_sync` va así una pulsación por detrás. Sin `acks` (clientes anteriores) el cursor se sigue
  escribiendo en la misma llamada. El cliente nuevo contra una función sin acuse no recibe `ack`
  y no guarda nada.
  - **Un enlace sin cursor recibe su punto de partida en el servidor.** Con `last_sync` nulo y
    cliente de acuse, la primera lectura que responde escribe la víspera de la ventana, sellada
    (`chunkCursor`), con filtro `is null`. No dice que nadie tenga filas, solo desde qué día se
    sigue: si el punto de partida viviera solo en el acuse del móvil que pulsó, otro dispositivo
    encontraría el enlace en null y leería «la ventana de hoy». «Ahora» sigue viajando en `ack`.
  - **El acuse es local al dispositivo.** Vive en su clave de `localStorage`
    (`micartera_v3_oback`, `obAckLoad`/`obAckSave`/`obAckDrop` en 00-core), fuera del estado:
    el estado sube a la nube y otro móvil lo adopta entero, y un móvil no puede acusar filas
    que recibió otro. Se escribe detrás de sus filas: `runBankSync` deja el acuse pendiente,
    el efecto de `lastBankSync` vuelca el estado y `obAckSave` comprueba en disco que entró.
    La marca vive en la clave ligera y las filas en la de gastos: si alguna escritura de gastos
    falló en esta sesión (sin cuota), `obAckSave` compara además el histórico en disco con el
    del estado y sin él no acusa; si nunca falló no lo toca.
  - **El banco de pruebas no acusa.** Allí `obAckLoad` devuelve vacío y `obAckSave` no escribe:
    `acks` viaja vacío, el servidor espera y el cursor real no se mueve (lo vigila `security`).
  - **Reconectar invalida los acuses anteriores.** La clave del enlace (`ackLinkKey`) es su id
    y su `state_issued_at`, que cambia con cada autorización: al pulsar si el enlace no funcionaba,
    y al entrar el permiso nuevo si se renovaba uno activo. Tras reconectar,
    el cursor lo decide solo `bank-callback` (conservado o null) y un acuse emitido antes no
    lo mueve: lo que ese móvil tuviera de más se lee otra vez y se deduplica por `ext_id`.
  - Quitar un banco borra su acuse (`obAckDrop`).
- **Banco que filtra por fecha valor.** La app pinta la fecha contable, que puede ir uno o dos
  días antes de la que el banco usa para `date_from`. `syncFrom` va 3 días por debajo del primer
  día pedido (`demandFloor`) para que el cliente no tire esas filas; al banco no se le pide más.

Cada enlace de la respuesta lleva `syncFrom` (día más antiguo que puede traer; el cliente solo
acepta lo anterior a su margen desde ahí, por banco, con el día del suelo incluido) y `balanceAt` (hora de lectura del saldo, que
es lo que pinta «Saldo actualizado»: `last_sync` puede ir por detrás). En `importObExpenses` lo
anterior al margen se apunta con su fecha real pero no compra participaciones, y casa contra todo
lo modelado, toque o no este mes.

**Cerrar el mes sin cuenta de gasto diario** (24/12/2026). `reconcileTR` cierra las demás cuentas aunque no haya ninguna diaria.
`cierreSinDiaria` guarda hasta qué mes cerró esta regla y solo vale si coincide con `trAnchor`: si no, no se cierra lo de antes y
se cuenta desde el mes en curso, porque las versiones anteriores dejaban el ancla parada y los saldos se corregían a mano.
En ese caso `cierreDesde` guarda los meses saltados («primero/siguiente al último»): quedaron sin restar del `value`; los de antes sí se cerraron.

**El cargo de un recibo entra en Gastos, sin contar (12/10/2026).** El cargo del banco que
casa con un recibo o un puntual del Plan ya no se descarta: entra con `reciboId`, en el sync
diario (`importObExpenses`) y en «Importar histórico». **Invariante:** lleva la marca exactamente
lo que antes se tiraba (mismo predicado: banco, `recAmtClose` y `recNameMatch`), y esa fila no
mueve ninguna cifra, así que el gastado, el presupuesto, el saldo pintado, el previsto y el
cierre de mes son los de antes. `tests/recibo-invariante` lo comprueba contra el código de la
4.26.119; afinar el predicado es mover cifras. La marca se pone al importar y se guarda; no hay
pasada que la recalcule. **Esa es la única cifra que cambia, y a propósito:** la 4.26.119
volvía a juzgar el cargo en cada sync, de modo que el seguro anual o el puntual cobrado a fin de
mes se tiraba en su mes y entraba como una compra al sincronizar el mes siguiente, y lo mismo el
cargo de un recibo al que después se le subía el importe. Ahora sigue marcado: el gastado es
menor que antes en exactamente esas compras (26 de 1.500 extractos medidos, nunca mayor) y el
saldo no cambia. `cargoDeRecibo(e, s)` es la puerta única: devuelve el recibo vivo o
null (si la fila es además cuota gana la deuda; un recibo borrado o un veto anulan la marca), y
la usan `expenseCountsCash`, el cajón, el anclaje de `applyBankBalances`, el cierre de
`reconcileTR` (también su `obFed`: un cargo de recibo no cuenta como «el banco ya trae sus
movimientos», o el cierre dejaría de restar el redondeo), el redondeo de Cartera
(`recompensasDelMes`), la retirada de efectivo (no se puede reconocer como tal), la foto del
hogar e Inicio. Lo
dudoso se distingue solo en la etiqueta (`cargoDeReciboFirme`): «Recibo: X» si es el cargo con
el que `fixedPaymentState` da por pagado el recibo y lleva su nombre por palabras completas;
«¿Recibo: X?» si solo se parece. La marca viaja en `source` como `ob:<ent>~recibo.<id>` u
`ob-hist:<ent>~recibo.<id>`: una app anterior o el servidor del widget leen un banco
inexistente y la excluyen sin conocerla, igual que con `~deuda.`. El orden de los sufijos es
`ob:<ent>[~deuda.<id> | ~recibo.<id>][#dup][#n<k>]`. Toda escritura de la marca sobre una fila
que ya está en la nube pasa por `cloud.setExpenseRecibo`, que la pone si la fila local la lleva
y la quita si no: busca por fecha, importe y comercio (el id local puede no ser el de la nube, y
un UPDATE por id que no casa no toca nada ni da error), lee antes de escribir y solo toca filas
`ob:<ent>` u `ob-hist:<ent>`, conservando prefijo, `#dup` y `#n<k>`; una cuota, un aviso del
móvil o un gasto a mano que coincidan no se tocan, y a un posible repetido no se le pone marca.
La usan el alta cuando la fila ya existía, «No es este recibo», su vuelta atrás y el borrado de
un recibo.

**Aportación a una meta (24/10/2026).** Desde la ficha de un cargo del banco (`ob`/`ob-hist`, gasto
> 0, sin cuota ni recibo, ni posible repetido ni pendiente: `metaAdmiteMarca`) se marca «Es
aportación a la meta X». La fila lleva `goalId` y viaja como `~meta.<goalId>`, que solo se escribe
si no hay `~deuda.` ni `~recibo.` (una marca por gasto; si llegan juntas gana la deuda y después el
recibo, en `partirEntDeuda`, `expenseSourceForCloud` y `uniqueExpenseUuids`). La marca sola
(`metaDeGasto`) la saca de `expenseCountsBudget` —y con ello del gastado, la cifra de Gastos, Inicio,
Categorías, la racha, el informe del mes y la foto del hogar— pero NO de `expenseCountsCash`: el
dinero salió de la cuenta y el saldo lo sigue restando. Cajón `meta`, fila gris «Metas · no
cuentan». El progreso de la meta es `saved` + lo marcado (`metaAportes`, en céntimos, sin posibles
repetidos ni lápidas), calculado al vuelo y nunca escrito en `saved`; las pantallas pintan
`metaConAportes` y las hojas que editan reciben la meta tal cual. Una meta con aportaciones no se
borra (`metaTieneAportes`). En la nube la escribe `cloud.setExpenseMeta` (misma búsqueda que la del
recibo; no toca filas con cuota o recibo) y devuelve cuántas filas quedaron como la local: la fila
queda `metaPend` hasta ese acuse (`ackMetaWrite`), y mientras tanto el pull no la pisa (se reintenta al montar Gastos, al volver la red y a primer plano: `reintentaMetas`). Solo toca la fila exacta: mismo ordinal, misma referencia del banco si se conoce y nunca un `#dup` al ponerla, para no marcar el cargo gemelo; sin
`metaPend`, el pull adopta lo que diga la nube, también la AUSENCIA de marca, que es como la
retirada hecha en el otro móvil llega a este. El servidor la excluye con `esAportacionAMeta`
(`_shared/presupuesto.ts`); hasta que se despliegue, el widget la cuenta como gasto.

**Recibos sueltos (26/10/2026).** Los cargos de un recibo ya no van a una fila gris: `GastosLista` (04-tab-gastos) solo agrupa los cajones `deuda`, `meta` e inversión (`GX_GRIS`); un recibo sale como tarjeta suelta atenuada (`MovRow` con cajón `recibo`, «Recibo: X») que abre su ficha. `grisDeGasto` sigue diciendo `recibo` para que el filtro de categoría lo deje fuera como antes. Ninguna regla de qué cuenta cambia.

**Fila gris de Inversiones y cifra con filtros (4.26.172).** Un cargo de categoría `inversion` con importe positivo y cajón `neutra` va a la fila gris «Inversiones · no cuentan» (`grisDeGasto`, 04-tab-gastos); los traspasos, las cuotas sin deuda y las ventas siguen sueltos y atenuados. El destino de cada cargo (`inversionEtiqueta`) sale, por orden de certeza, de la posición que compró ese cargo (`investInvId`), de un bróker nombrado en el comercio o el concepto, o de la posición de recompensas de la cuenta; si no hay ninguna, no pone nada. «Abrir en Cartera ›» pasa por `goInversiones` (11-app-main), el único sitio del destino. Ninguna regla de qué cuenta cambia. Con un filtro de la hoja (categorías, bancos o «Qué contar») la cifra de arriba y el total de cada día son los de lo filtrado (`gastosFilaVista`): suman las filas de la lista salvo los cajones que la tarjeta marca como «no cuenta» (`GX_NO_SUMA`: inversión y traspasos, otro banco, posibles repetidos, cuotas, recibos y aportaciones a metas), a no ser que ese cajón se haya pedido en «Qué contar» (las metas no están entre sus chips, así que con filtro nunca suman). En Mi ciclo, la fila de ciclos busca cada ciclo pasado con la misma regla que el en curso (el cobro que lo abre) y lo trata como un mes cerrado: sin límite. Al bajar gastos de la nube, el aviso del móvil gana al cargo de recibo de su mismo
día, importe y comercio llegue en el orden que llegue (`mergeExpensesFromCloud`), que es lo que
pasa cuando el aviso estaba antes. «No es este recibo»
(`quitarCargoDeRecibo`) quita la marca, guarda el veto en `state.reciboNo` (recibo + identidad
del cargo, y recibo + id de fila + identidad, para que otro móvil con otro id local pueda
levantarlo) con su hora en `state.reciboNoAt`, y retira la prueba de pago. Al bajar
el estado de la nube, `reciboNoUnion` resuelve clave a clave: gana lo último que se dijo, sea
vetar o levantar; sin hora, o con la misma, se suman; quien cambia una clave apunta siempre una
hora posterior a la que ya constaba, aunque su reloj vaya atrasado. «Confirmar pago de X» con un cargo
cualquiera NO lo marca: el gastado se queda como estaba, igual que en la 4.26.119 y como dice
su diálogo. La excepción es confirmar con el mismo cargo del que se dijo «no es este recibo»
(`reponerCargoDeRecibo`): eso lo deshace, levanta el veto y devuelve la marca, y el diálogo lo
avisa con el texto de la marca, solo si la marca puede volver (`admiteMarcaDe`: fila del banco
y del banco del recibo). Vale también para un puntual, que la ficha ofrece únicamente cuando se
vetó para ese cargo. Borrar un recibo o un puntual pasa por `quitarDelPlan` → `sinCargoDelPlan`:
solo sus filas del periodo en curso (el del gastado: mes natural o «Mi ciclo», `budgetPeriodOf`)
pierden la marca, en el móvil y en la nube, porque el servidor del widget deja fuera todo
`~recibo.` sin saber si el recibo existe. Las de periodos ya cerrados la conservan y sus cifras
no se mueven: `state.reciboBorrado[id]` (`{d: desde cuándo, n: nombre}`) viaja en el estado y
`cargoDeRecibo` sigue dando por cargo de aquel recibo lo anterior a `d`, con su nombre, y por
gasto normal lo posterior, también en el móvil que aún tiene esas filas marcadas. Las tres
re-anclan la base (`conSaldoMostrado`) para que el saldo pintado no se mueva fuera de un sync.

**Con los apuntes iguales del mismo día (ordinal).** El veto de «No es este recibo» lleva el
ordinal de la fila (`reciboNoIdentidad`): suelta solo el cargo tocado, en la app y en la nube
(la fila con ordinal viaja con su fecha un milisegundo después, así que la escritura por
fecha, importe y comercio da con ella). Cuando el aviso del móvil gana al cargo marcado, la
fila que queda es la misma de antes —su id y el orden a mano, la categoría, la nota y el «no
tarjeta» que se le pusieron— con el origen del aviso, y App reescribe sin marca la fila del
banco en la nube (`sinMarca`): con una marcada y otra no, el servidor contaba una u otra según
el orden de lectura. **Límite conocido:** dos cargos iguales el mismo día que casan con
un recibo entran LOS DOS marcados y ninguno cuenta, igual que antes se tiraban los dos; si uno
era una compra aparte, hay que decirlo con «No es este recibo». Ese «No es este recibo» tiene
vuelta atrás desde la ficha también en un recibo FIJO (13/10/2026): la ficha ofrece el recibo
vetado para ese cargo aunque el vínculo a mano no sea posible (`fixedExpenseEligible` exige un
cargo único en su mes) y `reponerCargoDeRecibo` levanta el veto y devuelve la marca si la fila
la admite; el recibo sigue pendiente, como antes del veto, porque el motor no elige entre dos
iguales.

**Entre móviles.** El estado viaja entero por «último que escribe» (`_savedAt`).
SAVEDAT distingue mantenimiento/lectura/acuse de edición: se persisten sin renovar
el sello, conservando el de la edición real. El conflicto entre ediciones concurrentes
conserva sus límites LWW. [Contrato](briefs/savedat-arranque.md).
Lo que no puede perderse se une en `syncFromCloud`, gane el estado que gane:
los vínculos aviso↔apunte (`fusionarGemelos`), los vetos (`reciboNoUnion`), las lápidas
(`lapidasUnion`) y los recibos borrados (`recibosBorradosUnion`); las dos últimas solo con lo
local del mismo titular. Vetos, lápidas y recibos borrados comparten regla (`unionPorHora`):
clave a clave gana lo último que se dijo, y lo que no lleva hora en ningún lado se suma.

*Lápidas.* Ponerla y levantarla («Deshacer» un borrado, o editar un gasto hasta una clave que
constaba retirada) apuntan su hora en `state.deletedAt`, siempre posterior a la que constara; se
guardan las 200 decisiones más recientes. Sin eso la lápida que A ya levantó volvería desde B
y «Deshacer» sería irreversible. Una lápida SIN hora la puso una versión anterior de la app:
frente a un «Deshacer» de aquí gana solo si el estado que la trae se guardó después (es un
borrado posterior); si se guardó antes, gana el «Deshacer». Tope de 500: las que llevan hora no
se caen y de las demás se cae primero lo que solo traía la nube. **Límites:** (1) un «Deshacer»
hecho en un móvil con versión anterior no apunta hora: si ese móvil había bajado la lápida con
su hora, la unión se la devuelve; (2) con el reloj de un móvil adelantado, su «Deshacer» puede
ganar a un borrado real posterior hecho en otro que no lo había bajado; (3) pasadas 200
decisiones más recientes la hora se pierde y esa clave vuelve a sumarse.

*Recibos borrados.* Todo borrado de un recibo o un puntual deja `reciboBorrado[id]` (`d`, `n`
y, si soltó cargos del periodo, `x` con sus filas) y su hora en `reciboBorradoAt`, tuviera o no
cargos marcados. Un recibo que consta borrado sale de `fixed`/`oneoffs` aunque el estado ganador
lo traiga: sin eso el móvil atrasado seguía con el recibo y su cargo marcado (gastado 40)
mientras el otro y el widget contaban el cargo (102,40). Borrar un recibo SÍ tiene «Deshacer»
(Plan, `undoLastBill`, lo devuelve con el mismo id por `addFixedItem`/`addOneoffItem` →
`conReciboEnPlan`): levanta el borrado con una hora posterior y devuelve la marca, aquí y en la
nube, a las filas de `x`. `reciboBorrado` no tiene tope: de cada entrada depende que los cargos
de meses cerrados sigan sin contar. **Límite:** el resto del Plan sigue siendo «último que
escribe»; si tras un «Deshacer» gana el estado de otro móvil que aún no tiene el recibo, el
recibo no está en ese estado (ya no consta como borrado, pero tampoco vuelve solo).

*Gastos.* Al bajar la tabla, si la nube trae varias filas con la misma clave (el aviso y el
cargo del banco), refresca la local la de su mismo id, que es donde se escribió lo que se
cambió en ella (categoría, «no tarjeta»); sin ninguna, la primera (espera al final del pull,
sin otra pasada por la tabla). Un apunte con id del banco y otro idéntico sin id (mismo banco,
día, importe y nombre) son EL MISMO cargo: entra una fila, la del id, que ocupa la ranura 1
del grupo de iguales; dos con id y uno sin id, una; uno con id y dos sin id, dos. Antes
entraban dos filas con la misma clave, o una, según el orden, y el pull las fundía. Editar un
gasto retira la clave vieja y levanta la nueva si constaba (10 → 12 → 10 escondía el gasto), y
en la nube encadena el borrado de la fila vieja y el alta de la corregida (`subeEdicionesDeGasto`;
misma id: en paralelo el alta chocaba con la clave primaria, `23505`). Si el borrado falla, el
alta no se lanza y la edición espera en una cola en memoria hasta la siguiente edición o el
evento `online`. Lo que se quede sin subir (sin sesión, o la app cerrada antes de volver la red) lo
arregla la lectura siguiente desde el 23/12/2026: `versionesDeGasto` compara lo corregido aquí con la
fila de su mismo id y, si la lápida es posterior a la fila, `subeVersion` la cambia. Con un banco, una
cuenta o una referencia conocidos y distintos no se toca. Si dos móviles corrigen el mismo apunte a mano
queda la última corrección (`aplicaVersiones`); a menos de 5 s manda la nube. `ranuraLibre` deja como
dos las compras iguales llevadas al mismo día o importe. **Límite:** dos móviles sin red que corrigen a
la vez dos compras iguales al mismo importe chocan en el índice único y en uno puede faltar una. Los eventos de error de `addExpense`/`deleteExpense`
llevan la puerta de origen (`GASTO_ORIGENES`).

**Condición de publicación (medida en la revisión del 13/10).** Un dispositivo con la 4.26.120
—el ordinal SIN esta entrega— lee `ob:<ent>~recibo.<id>` con el banco limpio y CUENTA el cargo
(102,40 frente a 40), y al reescribir esa fila le borra la marca. Lo mismo el `ingest` de la
120. Por tanto: la 4.26.120 no se promociona a producción sin esta entrega, y el `ingest` de
esta rama se despliega antes que su web (ver `docs/SETUP-SUPABASE.md`). La entrega está
integrada en la candidata 4.26.122, encima de la 4.26.121 (Inicio v4.2), que lleva dentro la 120:
la condición vale igual para la 121. En esa unión `tests/recibo-invariante` sigue comparando
contra `ccf58e5f` (la 4.26.119 más el ordinal, sin Inicio) y da las mismas cifras.

La misma frontera rige el sync diario: `app_events` puede guardar el banco, una clase estable y
recuentos agregados, pero nunca transacciones ni campos del proveedor. El volcado temporal usado
para diagnosticar el signo de Trade Republic se retiró al encontrarlo todavía activo en una
sincronización normal; `tests/security.test.mjs` impide reintroducirlo con otro mensaje.

El cliente conserva todas las filas recibidas, sin cupo global de 150. La ventana temporal y
las reglas de dedup de la importación diaria no cambian. No se añade ninguna sincronización.

Deshacer histórico (4.19.14): calcula sobre el estado actual del updater, conserva el lote con
`cloudPending` antes del DELETE y solo limpia ese lote tras confirmación. La ausencia de sesión
es un error recuperable, nunca un borrado exitoso. Un pull concurrente no puede resucitar los ids
que acaba de confirmar el DELETE; el resto del estado permanece intacto.

## Principios de diseño

### 1. Sin JSX/Babel en el navegador
La app usa `React.createElement` directo. Meter JSX + Babel en el navegador provocaba errores de `import jsx-runtime` y pantalla en blanco. `createElement` directo = robusto y sin sorpresas. **No reintroducir un transpilador en runtime.**

### 2. Un único artefacto desplegable
`public/index.html` lleva React, ReactDOM, CSS y lógica **inlineados**. Es el artefacto que ha demostrado ser fiable.

**Fuente editable (v3.108+):** el código vive en **`src/modules/*.js`** + **`src/shell.html`**. `scripts/build-app.mjs` los ensambla en un solo `public/index.html`. El CI ejecuta `build-app` antes de sellar versión y minificar. **No edites `public/index.html` a mano** salvo emergencia (y `apk.json`).

> ⚠️ **No crear un `index.html` en la raíz.** GitHub Actions solo despliega `public/`.

**Sin CDNs de terceros en el arranque:** supabase-js, Sentry y fuentes van auto-hospedados en `public/vendor/` y `public/fonts/`. Offline completo.

**Minificación en CI:** `scripts/minify-html.mjs` — **nunca** `minifyIdentifiers` (globales `t`, `cloud`, …).

**Rendimiento (v3.108 → 3.113):**
- Lazy mount de pestañas; **cold start solo monta la pestaña activa** (vecinas tras ~1,6 s idle) — evita el tirón al abrir Gastos tras vaciar apps en Android.
- `content-visibility` en `.page`; sync/FX diferidos con `requestIdleCallback`.
- En Gastos: `useDeferredValue` + trabajo pesado (suscripciones, chips banco) solo con pestaña activa.

**Observabilidad:** Sentry opcional vía `CONFIG.SENTRY_DSN` — ver [SENTRY.md](SENTRY.md). Secret en GitHub Actions **ya configurado**; el deploy inyecta el DSN.

**Tests:** unit (Node), Deno (Edge Functions), Playwright E2E — ver [TESTING.md](TESTING.md).

### 3. Service Worker stale-while-revalidate
Caché al instante + revalidación en segundo plano para iconos, notas y avisos. Cadena de versión sellada en CI.
La portada, sus trozos (`public/*.js` sacados del index), `vendor/` y los textos de `i18n/` van en paquete: el worker
lee de la portada recién bajada qué piezas pide, las baja a memoria y comprueba que son de esa versión por el sello que
`stamp-version` pone en la portada (`data-mc`), en los trozos (`/*mc:…*/`) y en los textos (`_v`). Si falta una, aunque
sea un 404, o es de otra versión, no guarda nada, no se activa y no borra lo anterior; un icono o un logo no frenan.
Antes de bajar nada copia la portada anterior a `mc-antes`, porque el worker de la 4.26.330 pisa la suya: con ella
`mcVersionEntera` (`12-boot.js`) vuelve a la anterior entera. El paquete se sirve solo de su
propia caché. Una versión entra entera con el botón «Nueva versión» o al cerrar y abrir, no al recargar; si la descarga se corta, sigue
la anterior entera y se reintenta al abrir (`tests/sw-trozos-sin-red`). Los dos botones «Recargar» de emergencia
también dejan pasar a la que espera.
Queda un caso sin anterior que reponer: el worker viejo pisa sus dos portadas («./» y «./index.html») y el nuevo no llega
a bajar. Se ve la portada nueva con sus datos y se puede apuntar; `mcPon` (`shell.html`) lee el sello de cada trozo antes de
ejecutarlo y el de otra versión cuenta como que falta. La pantalla que falta dice «Actualización incompleta», con
«Reintentar» (`useTrozo`, `15-import-hoja.js`), y no guarda nada. Al volver la red se completa sola, sin recargar
(`_mcMedias`, `12-boot.js`): lo bajado se copia a la caché que contesta (`_mcLlena`), porque Chromium puede tardar 5 minutos en dejar
entrar al worker nuevo si el viejo recibe una petición justo al pararse; por eso la orden espera a que no haya piezas en camino
(`_mcEntra`). Con la versión entera y sin red, el aviso sigue siendo «Sin conexión».

**Web con la ventana abierta:** el navegador solo busca un `sw.js` nuevo al cargar la página. Con ella
abierta lo pregunta `_mcCheckSwUpdate` (`12-boot.js`) desde el tic de `useUpdates()`: cada 30 min y al
volver a primer plano, como mucho una vez cada media hora. Si hay versión esperando sale la pastilla;
nunca recarga sola. En la APK no existe.

**Android OTA (v3.107+ / 4.0.9):** chequeo de `version.json` al abrir / volver a primer plano / cada ~30 min **con la app abierta**, y además un **WorkManager** (~15 min, con red) que avisa con noti local **con la app cerrada**. Al tocar la noti se abre la app y aplica el bundle. Sin FCM (no hace falta cuenta Google ni tokens). APK nativo alineado: `versionName`/`versionCode` en `android/app/build.gradle` + `public/apk.json` → release GitHub.

**Reparto del código de updates (v4.1.0):** dos capas, no mezclar.
- **`12-boot.js` = transporte.** Descargas OTA/APK, registro del SW, notis. Publica `window._mc*`
  y avisa con los eventos `mc-sw-update` / `mc-ota-ready` / `mc-apk-update`.
- **`useUpdates()` en `10-app-components.js` = estado de UI.** Un solo hook con los TRES
  canales (SW web esperando · bundle OTA listo/descargando · APK nueva) + acciones
  (`applyUpdate`, `installApk`). App lo consume en una línea (`const upd=useUpdates()`)
  y pinta las pills. Antes eran 3 efectos sueltos en App — el «spaghetti» del feedback
  2026-07-18. Si tocas updates: la lógica nueva va al hook, el transporte al boot.


**Cold start (3.113.3):** Sentry se inyecta tras el primer pintado (no bloquea ~340 KB); Ajustes se monta al abrir el cajón; el swipe pre-monta la pestaña destino durante el gesto. El coste duro restante es parse del monolito + `loadState` — sin code-split no desaparece del todo.

**Splash de entrada (v4.10.0).** `#mc-load` vive en `src/shell.html`, fuera de React (es lo único que
se ve mientras arranca el bundle). Ya no se retira en cuanto React pinta: espera a
**`window.__mcBootReady`**, que pone `mcBootReady()` (`00-core.js`, idempotente) desde cuatro sitios
—sin nube, sin sesión, con el candado o en el alta, y al terminar el primer `syncFromCloud`—.
Motivo: el estado local se pinta al instante y la nube tarda, así que se veía el patrimonio VIEJO y
un segundo después el bueno (vídeo del usuario: 125.899 € → 189.371 €). Topes en el vigilante:
1,8 s de espera y, si React ni siquiera ha pintado a los 8 s, un botón de reintentar — antes el
`clearInterval` de emergencia dejaba el splash puesto para siempre y sin salida.

**Lo que se carga detrás del splash (11/10/2026).** Con la cortina puesta, App monta las otras tres
pestañas en UNA sola tanda, en un efecto justo después del primer commit (`11-app-main.js`, junto
al reparto en huecos libres). No hay señal nueva entre la app y el vigilante: los dos corren en el
mismo hilo, así que mientras dura ese render la cortina no puede levantarse, y al levantarse
(`mc-splash-gone`) las cuatro pestañas ya están montadas — lo comprueba `e2e/splash.spec.mjs`.
Antes dependía de los huecos libres: medido con la CPU ×6, en la mitad de los arranques se entraba
con 3 de 4 montadas y la que faltaba caía a la vista. Si la cortina ya no está
(candado, alta), ese efecto no hace nada y sigue mandando el reparto en huecos libres.
El splash es la ardilla saliendo de un salto por detrás de «Fuvy»: el trazo va dentro del HTML,
sus dos capas son ficheros (`ardilla-cuerpo.webp` y `ardilla-cola.webp`) y un guion pegado a `#mc-load`,
antes de los scripts pesados, la mueve con `Element.animate`. Solo
`transform` y `opacity`: es lo único que el compositor mueve con el hilo principal ocupado. Sin JS o
con «reducir movimiento» ya está puesta y quieta. En la app de iPhone la página no se ve hasta después de
montar React: allí espera escondida y salta en el tercer fotograma desde el primer hijo de `#root`. Si la cortina
se levanta antes de que salte, no la espera: ella se va con la palabra sin saltar.
Si va por el aire al ir a levantarse la cortina, se pregunta a `mcArdilla.puede` (`public/ardilla.js`, que la carga
pide aparte) si la espera su botón: con él a la vista, la carga aguanta entera, palabra incluida, hasta que ella
aterriza (0,66 s como mucho; en la app de iPhone es lo normal, porque allí salta más tarde), y mientras tanto Inicio ya
se puede tocar. En el suelo, la figura sale de `#mc-load` a `<body>` y se le ofrece a `mcArdilla.vuela`: da una
voltereta hasta ese botón, que lleva la misma figura
(`ArdillaBoton`, 16-help-assistant.js), y luego gesticula allí (`mcArdilla.vive`). Si no hay voltereta (candado,
bienvenida), se va con la palabra, también en el aire: no aterriza encima del texto.

**El color de la carga es el del tema (22/12/2026, #1185).** El script del `<head>` pone `data-theme` antes de que
se pinte nada, y la cortina usa su `--bg`: antes era verde oscura en todos y en claro se pasaba de casi negro a
blanco al abrir. También marca `html.mc-cargando`, que deja la página lisa, sin los brillos del tema, hasta que el
vigilante empieza a levantar la cortina. En claro la ardilla es verde oscura: son otros dos ficheros
(`ardilla-cuerpo-oscura.webp` y `ardilla-cola-oscura.webp`), no un filtro, que teñiría también lo que lleve puesto,
y se aclara al llegar porque la de su botón es blanca. Si la nube trae otro tema con la carga puesta, `applyTheme`
la cambia con `mcViste`. En la app de Android, lo que se ve antes de la web es de ese mismo color desde la APK 73:
se lo dice `applyTheme` ([cómo](SETUP-ANDROID.md#abrir-del-color-del-tema-y-giro-de-la-pantalla-necesita-apk-73-1185)).
En iPhone sigue siendo verde oscuro.

Con «Decoración de temporada» ella lleva además el complemento de la elegida, igual en la carga, por el aire y en su
botón. Es `.ard-comp`, dentro de `.ard-salto`: se mueve con el cuerpo sin que el motor sepa que existe. Va como fondo de
CSS colgado de `html[data-season]`, no como `<img>`: sin temporada no hay caja ni descarga, y cambiarla en Ajustes la
cambia al momento. El script del `<head>` pone `data-season` con la regla de `applySeason`; la carga espera ese fichero
dentro del mismo tope que sus capas y, si no llega, sale sin él y así se queda hasta su botón. La caja del complemento
tiene los mismos lados y los mismos pies que la del cuerpo: con otra, el navegador las redondea distinto y asoma una raya
de fondo entre los dos. Los ocho ficheros los saca `scripts/ardilla-temporadas.mjs`, con lo que va detrás de ella ya
recortado por su silueta, y los guarda el service worker.

**Con la ardilla en el aire no entra nada pesado (22/12/2026).** Mientras vuela a su botón la app acaba de
montarse, y justo entonces caían «Novedades», las notas, lo que se deja para un hueco libre y la respuesta de la
nube: con la CPU ×4 la hoja salía unos 700 ms antes de que ella se posara, y si la nube tardaba se abría detrás
de la cortina, le tapaba el botón y no había voltereta. `window.__mcVuelo` dice dónde está (sin definir con la
cortina puesta, 1 desde que se levanta, 2 posada o sin voltereta) y `mc-posada` avisa de que ya está. En
`00-core.js`, `mcAlPosarse` y `mcEnTierra` esperan a ese aviso; la nube y las notas se piden igual de pronto, y es
su respuesta la que espera, también el acuse de lo que se sube: las notas llegan como texto y se leen y comprueban con ella posada, y «Novedades» sale ya
con ellas (o a los 1,5 s, si no llegan). Sin ardilla, con «reducir movimiento» o con candado el aviso sale al irse la
cortina; si ella no aterriza, a los 3,5 s.

En ese tramo React no repinta nada, tampoco Inicio: sus tarjetas, la gráfica, el anillo y las barras de las metas son
animaciones CSS que esperan paradas en su primer fotograma detrás de la cortina y arrancan al abrirse (`mcl-abre`, en
shell.html); la cuenta del patrimonio y el globito, al posarse ella. La cortina se levanta en la primera vuelta del
vigilante que llega a su hora, señal de que el hilo ya está libre (diez vueltas de espera como mucho), y no empieza a
abrirse hasta que ella se agacha (600 ms como mucho), aunque deja pasar los toques desde el primer momento. Lo
comprueba `e2e/ardilla-novedades.spec.mjs`.

Desde 4.25.1, si `navigator.onLine===false`, App y Dashboard abren `mcBootReady` inmediatamente:
`loadState` ya terminó de forma síncrona y esperar a la nube solo creaba un frame vacío. Con red se
mantiene el margen para evitar el salto de cifras. Ajustes guarda `_mcAdminProfile` únicamente con
`uid` + `isAdmin:true` para conservar la zona Dev sin red; es una preferencia visual por usuario,
se borra al cerrar sesión y nunca sustituye la RLS que protege los datos administrativos.

**Presupuesto de tamaño (v4.10.0):** `tests/presupuesto-rendimiento.test.mjs` mide el artefacto
minificado y su gzip contra topes escritos a mano. Es la otra mitad del rendimiento: `e2e/rendimiento`
vigila que el trabajo no crezca con el histórico; esto vigila lo que hay que bajar y parsear.

### 4. Migraciones de datos versionadas
`_dataVer` en `localStorage` permite cambiar la forma de los datos sembrados sin borrar los del usuario.

## Flujo de datos

### Consulta de copias (OPS-02, publicada4.26.56)

`CopiasHoja` (`src/lazy/copias.js`, tras la puerta `AutoBackupsPanel`) valida la copia y la mantiene en su estado React propio. El visor compara
UUID/campos e importes guardados con la cartera actual y pagina los registros. No llama al
`set` de App, `mcSaveRaw` ni a escritores cloud; el pull ordinario de App continúa sobre la
cartera activa, sin mezclar la copia. Legado/UUID repetidos de la cartera actual quedan sin
correspondencia segura. Copia corrupta rechazada antes de abrir.
La recuperación compartida permanece desactivada: el antiguo reemplazo conectado, reproducido
en la base `857441d7`, modificaba `app_state` y podía resucitar borrados por backfill. El diseño
de una aplicación financiera requiere identidad/revisión/ACK y autorización propios.
[Ensayo histórico, aceptación del visor y límites](briefs/ops02-restauracion-probada.md).

Los importes que la app envía al widget (`spent`, `budget`, `cash`, `budgetLeft`, `safeLiq` y `afford`) están en EUR implícitos y Android los pinta en euros, conservando la unidad de los cálculos y de sus deltas. `settings.currency` solo cambia la visualización dentro de la app; no convierte estas cifras ni selecciona la moneda del widget.

El widget recibe la cifra de `dashboardBudgetStats` desde la app al cambiar sus cifras. Al volver a primer plano,
`visibilitychange` o `App.appStateChange` disparan primero la lectura de gastos de Supabase y
solo tras completarla se envía el snapshot local: el estado anterior a la notificación no puede
deshacer su cifra. No se sincroniza Open Banking. En Android, `WidgetSnapshotArbiter` asigna un
ticket a cada ingest: el absoluto mensual más reciente gana por `readAt`, cada evento mueve el
efectivo de TR una sola vez. Cada push lleva los IDs vistos y las lápidas; el nativo reaplica
los eventos todavía ausentes del pull y descarta los cubiertos o borrados. Los eventos aún en
vuelo se aplican por su contribución a gasto y presupuesto; una inversión
planificada baja el efectivo sin volver a reservarse en la liquidez segura. El período
es Europe/Madrid; si cambia sin una lectura nueva, el widget muestra «—» hasta recibir datos.
Antes del pull, `beginWidgetRead` espera a que terminen los intentos POST nativos previos y entrega una generación de lectura y su corte de tickets. Terminar un intento no acredita un pago: la cola de retry se conserva y su siguiente intento recibe un ticket posterior. `syncCloudExpenses` conserva la marca sólo después de recibir todas las páginas y mezclar sus filas; un error o una lectura superada no la envía. La foto con marca nueva sustituye el registro heredado, incluidos los flags de identidad perdida. Los pagos posteriores al corte se reaplican con las mismas reglas e identidades: los cubiertos por la foto no se suman otra vez y los ausentes conservan su contribución pendiente. La marca se consume una vez; reenviar la foto no retira una incertidumbre nueva.

Los campos `readGeneration` y `nativeCut` son aditivos. Una APK anterior los ignora. Una APK nueva con web anterior mantiene la conciliación por ACK y el aviso de identidad perdida hasta recibir la web que acredita la lectura; con ambas partes actualizadas, abrir y completar la lectura recupera el widget sin borrar datos. Una lectura fallida conserva la duda.

Al convertir `expenses` con `expenseFromRow`, las categorías especiales `ingreso`, `inversion`
y `traspaso` se conservan aunque no pertenezcan al catálogo ordinario de categorías.

La categoría elegida a mano no la deshace un pull (4.26.86). Antes de mezclar,
`keepCategoryChoices` mira la procedencia local de la fila: `catStale` son las categorías que
la tabla puede devolver todavía y `catAckAt` la hora en que `cloud.setExpenseCat` confirmó que
escribió al menos una fila. Sin confirmación se conserva lo local y se reintenta con el id de la
fila de la nube. Con confirmación, una lectura empezada después es la verdad, diga lo que diga.
Ninguno de los dos campos viaja a la nube.

Las equivalencias futuras son `catRules` (en `app_state`): comercio exacto + banco + con o sin
tarjeta → categoría e instante en que se enseñó; vale para fechas posteriores a ese instante. Solo las aplica el pull, y solo a filas que el
dispositivo ve por primera vez. `catOverrides` sigue siendo lo que usan las palabras clave al
importar. Como `app_state` es último-en-escribir-gana, una regla recién creada puede no haber
llegado a otro dispositivo, o perderse si este sube un estado más viejo: allí la fila entra con la
categoría del servidor hasta que la tabla reciba la corrección. El servidor sigue categorizando
por palabra clave.

```
[Notificación TR en Android]
        │  Lector nativo Aely
        ▼
[POST → Edge Function `ingest`]   (?token= por usuario)
        │  clasifica + categoriza (KW)
        ▼
[Postgres: expenses]  → app al volver a primer plano o al Sincronizar

[Notificación Caixa/Sabadell/…]
        │  bankNotif → runBankSync (sin parsear importe)
        ▼
[importObExpenses]  settings.expenseBanks → Gastos (ent en source ob:…)

[Categoría de un alta]  lo aprendido (catOverrides/catRules, también por comercioBase) → KW
        (la app ya no llama a la Edge `categorize`: ver CATEGORIZE.md)
```

El lector Android asigna a cada notificación de compra una identidad estable con origen, paquete,
`StatusBarNotification.getKey()` y `postTime`; el fallback usa paquete, id y tag. No incluye título
ni texto porque Wallet puede reformular una compra ya entregada. La Edge `ingest` persiste esa
identidad en `expenses.ingest_event_id` (migración 0025) y solo devuelve confirmación después de
insertar. Un reintento o una carrera `23505` devuelve el gasto ya existente. Si Wallet identifica
la tarjeta de TR y coincide el importe dentro de dos horas, la segunda señal se descarta en silencio;
dos avisos de la misma puerta se conservan porque pueden ser dos compras reales. El orden de
despliegue es migración 0025 → `ingest` → APK: una OTA sin APK no cambia la identidad nativa.

Mientras siga instalada una APK anterior, Wallet y TR pueden llegar sin `ingest_event_id`. Para
cerrar también la carrera entre dos POST simultáneos, `ingest` inserta cada compra como pendiente,
repite la comparación cuando la fila ya existe y solo entonces libera la más antigua. Sin identidad
nativa no se borra por parecido: la posterior se conserva con `#dup`, fuera de las cifras, y al
APK antiguo se responde `skipped` para no duplicar la confirmación. Con identidad actual, la señal
cruzada posterior sí se retira. Si la
comprobación, retirada o liberación falla, el defecto seguro es dejar la fila posterior pendiente y
fuera de las cifras, nunca sumarla a ciegas ni pedir al usuario que resuelva el doble aviso normal.
La decisión «Es el mismo» / «Son distintos» se mantiene para coincidencias de Open Banking, que sí
pueden ser ambiguas. La búsqueda del lector se limita a orígenes de
notificación —no a filas de Open Banking— y un pull que coincida con la breve fase pendiente adopta
después también el origen confirmado por el servidor.

Cotizaciones: Edge `prices` → Finnhub/Yahoo. FX: Frankfurter `EUR→USD,GBP,CHF` → `state.fxRates` (XXX→EUR) + `state.fx` (USD legado). Coste invertido editable ancla `costEur`. Moneda de visualización (`DISP`): EUR/USD/GBP/CHF desde 4.1.0; sin FX descargado se queda en € (nunca inventar tipo).

### Open Banking: lectura sola al entrar, con tope (16/11/2026; antes SOLO a demanda, v4.1.0)

En la 4.1.0 se retiró el auto-sync al abrir/volver a primer plano: con 30-90 min de margen, una
consulta PSD2 desatendida en cada apertura hacía que Caixa/Sabadell marcaran el consentimiento
como uso robótico y lo caducaran «cada dos por tres» (feedback 2026-07-18). El 16/11/2026 el
dueño pidió volver a tenerlo al día sin tocar nada, «una vez al día o las que estén permitidas».

Enable Banking no recibe cabeceras de usuario presente (`bank-sync` no manda `Psu-*`), así que
PSD2 trata TODA lectura como desatendida, también la del botón: unas 4 al día por cuenta. El
tope vive en el cliente (`08-motor-bank.js`, junto a `bankRateRemember`):

- `cloud.bankSync` y `cloud.bankSyncHistory` (00) apuntan cada lectura de este móvil en
  `localStorage._bankAutoSync` (`{dia, n, at, pausa}`, día de Madrid): manuales y solas.
- `bankAutoToca(reg, lastBankSync, now)` deja salir la sola solo si la última lectura (la buena,
  `lastBankSync`, que viaja en `app_state` desde otro móvil, o el último intento de este) fue hace
  **6 h** o más y hoy van **menos de 3**. Con una a mano detrás, 4 como mucho. Sin ninguna
  lectura previa no sale: el banco recién conectado ya sincroniza al volver de autorizar.
- Un 429 (de la Edge o de un banco dentro de la respuesta), un 401/403 o una sesión terminada
  (`bankAutoFrena`) ponen `pausa` = hoy: nada solo hasta mañana. Un enlace que ya estaba
  caducado no pausa (la Edge no lo consulta). Un fallo de red cuenta el intento y espera 6 h.
- El efecto de App (11, «LOS BANCOS AL DÍA SIN TOCAR NADA») mira al arrancar (3 s) y al volver a
  primer plano (1,5 s, `visibilitychange` + `appStateChange`), decide después del pull de la nube
  y lanza `runBankSync({auto:true})` en idle. `bankSyncing` impide dos a la vez; el modo pruebas
  no la lanza. `opts.auto` calla los fallos (ya los pinta el banner de bancos) y solo avisa de los
  movimientos que entran (`ob_imported`). Sin movimientos nuevos `importObExpenses` no crea
  array de gastos: el histórico no se reescribe.
- El botón manual no se bloquea nunca: el tope solo frena la sola.

Disparadores:

| Disparador | Dónde |
|---|---|
| Al entrar (arranque o primer plano) | con el tope de arriba |
| Botón «↻ Sincronizar bancos» | Cartera, junto a «Tus cuentas» (visible con `hasBankLink`) |
| ↻ de la cabecera de Mis bancos (lee todos) | Mis bancos (Ajustes → Bancos → Gestionar mis bancos, o el aviso de Cartera) |
| Recién autorizado (`?bank=ok` / goto `bank\|ok`) | `11-app-main.js` |
| Cambio del rol de un banco (`mc-bank-role-changed`) | `11-app-main.js` |
| Noti del banco (evento real del usuario) | apagado por defecto; si se activa expresamente, presupuesto persistente de 1 cada 12 h |

No hay lectura programada del banco: los `pg_cron` son `myinvestor-keepalive` y, con la 0030, la
purga diaria de `rate_limits`; ninguno lee Open Banking. La «lectura el día del recibo» de Recibos v6 (SPEC §11.1) sigue sin hacer y
pendiente de decisión del dueño (31/10/2026): Enable Banking no recibe cabeceras de usuario
presente, así que cualquier lectura cuenta como desatendida y gasta el cupo diario del banco, y
el extracto (`bankTx`) solo vive en el móvil, de modo que lo que leyera un cron en el servidor no
llegaría a casar ningún recibo sin subir movimientos a la nube.

El sincronizador general también consulta el puente nativo de Trade Republic cuando existe. Su
`availableCash` y la tarjeta específica de TR pasan por el mismo reanclaje (`applyTrCash`), para
que dos botones equivalentes no dejen saldos distintos, y los dos sellan `lastTrSync` (posiciones) y
`lastTrCash` (efectivo, también si es 0). El puente puede traer posiciones sin efectivo: entonces
`lastTrCash` no se renueva y, si no existía, queda en 0 = «no lo trae». Un estado anterior sin ese campo
usa `lastTrSync` hasta su primera lectura. Al juntar dos móviles queda la lectura más reciente. Con TR también
por Open Banking, su efectivo lo da uno solo (`saldoLoMandaPuenteNativo`, 08): el puente, si está
encendido (baldosa tocada o posición de TR) y ha leído el efectivo hace menos de 30 días; si no, el banco;
y si tampoco él lo da, ese saldo falta (`saldosSinLeer`) y se enseña «—», no 0. Encendido
sin haber leído (iPhone, web, Android sin conectar) no manda: hasta el 22/12/2026 sí, el saldo del banco
se tiraba y el efectivo contaba 0. Cuando entra el efectivo del puente, las cuentas de TR salen de
`obAccounts`, y un permiso caducado no las conserva si ese dinero ya está en su cuenta: sumaba dos
veces. Un saldo del puente de hace un día o más no es «al día»: Conexiones y el resultado de sincronizar
dicen de cuándo es (`lecturaVieja`). En enlaces Open Banking multicuenta, los movimientos se leen
desde cada `accounts[].transactions`; el bloque superior es solo la copia retrocompatible de la
primera cuenta y no se suma dos veces.

Un fallo pasajero no equivale a un permiso caducado. Open Banking solo pone el enlace en
`expired` ante un código de sesión terminada de Enable Banking (`EXPIRED_SESSION`,
`CLOSED_SESSION`, `REVOKED_SESSION`; ver `ebFailure`), venga con el HTTP que venga. Un 401 con
otro código, o sin ninguno, no decide solo: si ninguna cuenta del banco respondió, `bank-sync`
pregunta una vez por enlace con `GET /sessions/{id}` (`ebSessionVerdict`). Solo `AUTHORIZED`
es una sesión viva; cualquier otro estado de `SessionStatus`, o un `SESSION_DOES_NOT_EXIST`,
caduca el enlace. Si la sesión vive, o la consulta no responde claro (sin id guardado, 5xx,
red), el enlace se conserva y queda un `app_events` con el código (lista cerrada del enum
`ErrorCode`, u `OTRO`) y lo que dijo la consulta.
403/404, límites 429, 5xx y timeouts también lo conservan. MyInvestor sigue la misma idea
(`miReadWithRefresh`): solo el refresco rechazado con 400/401 deja `expired`, y solo si la fila
sigue teniendo el refresco que se usó (sync y keepalive comparten token: el que llega segundo
recibe el rechazo del viejo). Un 403/429/5xx, una respuesta sin token, la red caída o no poder
guardar los tokens rotados responden `softFail` y no tocan el enlace. El caso «refresco
aceptado y el acceso sigue en 401» responde `softFail` dos veces y a la tercera en seis horas
caduca; el contador es el limitador de la migración 0019 (`rate_limits`), que cuenta veces
dentro de la ventana, no veces seguidas, y si no responde no caduca.

Límites conocidos de esta regla, sin arreglar (13/10):

- El **histórico** (`bank-sync` con `dateFrom`) no pregunta por la sesión ni toca el enlace:
  devuelve `eb_401` ante cualquier 401 y el cliente lo traduce siempre a «falta completar la
  conexión» (`bankReadWarnings`), también cuando el fallo es de la aplicación.
- En `myinvestor-sync`, el detalle de una cuenta que responde algo distinto de 200 y de 401
  (403, 404, 5xx) se **salta**: la respuesta es `ok:true` con las posiciones de las demás, o
  vacía. Solo el 401 del detalle corta con `softFail` (`detail_401`). No se cambia el resto sin
  saber qué devuelve MyInvestor para una cuenta de valores cerrada.
- El aviso suave de «Actualizar» lo redacta el cliente (`bank_syncsoft`: «no hace falta
  reconectar») y es el mismo para todo `softFail` de MyInvestor, también las dos primeras
  veces del caso anterior. El texto distinto del servidor solo se ve en la tarjeta de
  MyInvestor.
**Desconexión y carrera con callback, candidato13/10 sin desplegar.** `bank-disconnect`
descifra con `decryptSessionId` antes de codificar el id en el DELETE. Antes enviaba el valor
cifrado y callaba el fallo, aunque borrase la fila. Ahora el fallo deja `app_events` con paso
y código cerrado; nunca id, ciphertext, JWT o mensaje del proveedor. La fila local se borra
igualmente, incluso si falla el registro. Los ids legacy siguen funcionando.

La escritura final de estado de `bank-sync` compara dentro del UPDATE los `session_id` y
`state_issued_at` que leyó: una sesión o generación distintas no reciben el resultado antiguo.
Se usa el valor guardado, no el descifrado; las columnas null legacy se comparan con `IS NULL`.
No hay SELECT adicional entre comparación y escritura. Un callback completado mientras el
sync espera gana tanto al resultado caducado como al correcto que antes adelantaba `last_sync`.
El payload y los demás bloques de cursor/acuse, `bank-callback` y `keepsCursor` se conservan.
[Alcance, dependencia de Claude y evidencia](briefs/bancos-revoca-callback-20261013.md).

Trade Republic guarda aparte `_trAuthExpired`: que el puente arranque todavía sin sesión visible
no enciende el aviso de reconexión. Al sincronizar a mano se intenta primero reutilizar y validar
la sesión guardada, y solo una respuesta explícita `authExpired` pide volver a iniciar sesión.

El presupuesto de notificaciones vive en `localStorage`, no solo en memoria, para proteger también
los APK ya instalados que reciben el cambio por OTA. El cooldown por 429 también persiste ahí para
que repetir un botón no vuelva a gastar peticiones durante la ventana indicada por el proveedor.

**No reintroducir** un sync por apertura/foreground sin repensar esto: el histórico está en el
CHANGELOG 4.1.0 y en el comentario del propio código.

**El `state` del OAuth (v4.10.0).** `bank-connect` genera un `state` (uuid, con sufijo `.app` si la
petición viene de la APK) y lo guarda en `bank_links` junto a su hora (`state_issued_at`, o
`renov_issued_at` si renueva un enlace activo). `bank-callback`
—que no tiene sesión— localiza al usuario por ese `state`, y es lo ÚNICO que ata la vuelta del banco
con una cuenta. Como viaja en la URL de vuelta (historial del navegador, Referer, logs por el
camino), ahora **caduca a los 30 minutos** y **se gasta**: se pone a `null` ANTES de canjear el
`code`, así que un fallo a mitad tampoco lo deja vivo.

### Seguridad de las Edge Functions (v4.10.0)

| Qué | Dónde | Nota |
|---|---|---|
| CORS con lista blanca | `_shared/cors.ts` → `withCors(handler)` | Envuelve el handler entero: pasan por ahí TODAS las respuestas, incluidas las de los `catch`. El origen sale de `APP_URL` + `https://localhost` (WebView APK) + localhost con puerto. |
| Límite de peticiones | `_shared/ratelimit.ts` + migración `0019` | En Postgres (una sentencia atómica), no en memoria: los isolates van y vienen. **Si falla, deja pasar.** |
| Token de ingest | cabecera `x-ingest-token`, comparación en tiempo constante | Desde 4.9.0; en query string aún se acepta por compatibilidad con APKs viejos. |

`tests/edge-sintaxis.test.mjs` hace cumplir la primera fila: falla si alguna función vuelve a
escribir `Access-Control-Allow-Origin: "*"`.

### Cartera v4: quién edita qué (v4.1.0)

- Cuenta **manual**: nombre + rol + saldo editables (Cartera → Editar).
- Cuenta **re-anclada por el banco** (tiene `bankIban`): solo nombre + rol; el saldo lo trae
  el banco (mostrarlo bloqueado, no dejar mentirse). Esta distinción es además la base de la
  posible capa freemium (ver ROADMAP).
- Cuenta **extra OB** (`obAccounts`): abre la misma ficha, con saldo bloqueado; permite renombrar
  (`obLabels`) y solo se promociona con rol mediante una elección explícita (`promoteObAccount`).
  Su posición se guarda en `settings.accountListOrder`, mezclada visualmente con `accounts` sin
  moverla de modelo ni alterar saldo, rol o presupuesto.
- **Parte mía** (14/10/2026): cualquier cuenta (manual, re-anclada o extra OB) puede contar solo
  en parte en el patrimonio (una conjunta al 50 %). Vive en `settings.accountShare`, con clave
  `iban:<IBAN>` si lo hay (sobrevive a reconectar y a promocionar) o la de orden de la fila; sin
  entrada = 100 %. La aplican el total de Cartera (`liquid` en `totals`) y `netWorthSeries`
  (saldo de hoy, cierres manuales y flujos de esa cuenta). Gastos, presupuesto, recibos, widget
  y `bankBal` usan el saldo entero. Los movimientos OB guardan su cuenta en `obAcc` (IBAN o uid,
  de `bank-sync` → `flattenBankTx` → `importObExpenses`; `tagObAccountsFromBankTx` la recupera en
  lo ya apuntado que el banco vuelve a mandar). ⚠ `obAcc` **solo vive en el móvil que sincroniza**:
  la tabla `expenses` no tiene columna para ella y no sube a la nube, así que otro móvil, una
  reinstalación o un apunte que solo llega por la nube (el histórico del servidor incluido) no la
  tienen y cuentan como «sin cuenta». Una principal re-anclada sin IBAN guarda el uid del banco en
  `bankUid` para reconocer los suyos. Un traspaso entre dos cuentas con partes distintas cuenta solo
  la diferencia, el día de la salida. Un
  movimiento sin cuenta en un banco cuyas cuentas tienen partes distintas cuenta entero y la «i»
  de Inicio lo dice, salvo que él decida en la ficha de qué cuenta son: `settings.accountShareLegacy[ent]`
  = `{key, no, day}` (sin reescribir gastos; vale para lo que entró sin cuenta hasta ese día; se deshace).
- La ficha guarda un cierre diario real por cuenta en `accountBalanceHistory`, indexado por la
  misma clave estable del orden (`acc:<id>` / `ob:<key>`) y limitado a400 puntos mediante
  `recordAccountBalances`, compartido con Inicio. El día civil es el de Madrid. El gráfico de
  14 días y la variación desde el día 1 solo aparecen cuando existen esos cierres: no se reconstruye
  saldo histórico a partir de gastos ni se atribuye la previsión agregada si hay dos cuentas del
  mismo banco. El primer cierre espera `mc-boot-ready`, que ya representa dato local definitivo sin
  red o el final del primer pull con red; así un snapshot viejo no se convierte en base mensual.
  Inicio no vuelve a calcular la serie por ese cierre de HOY (20/10/2026): `netWorthHistoryKey`
  deja fuera el punto de hoy de una cuenta que ya tiene cierres anteriores (la serie lo saca de los
  saldos vivos) y solo lo cuenta si es el primero. De los ajustes, la serie y el presupuesto de Inicio
  dependen solo de los campos que leen (`NET_WORTH_SETTINGS`, `BUDGET_SETTINGS`), así que tocar
  Ajustes ya no recorre el histórico. Lo vigila `tests/inicio-deps-ajustes`.
- La política de deuda de Inicio valida `startDay` una vez por fila al construirse y conserva
  el día válido en un array local, alineado con las deudas. No usa sus IDs como clave ni modifica
  el estado: otra política revalida sus propias filas. Los días posteriores solo comparan la
  fecha preparada; una fecha inválida o ausente conserva el fallback mensual de `startMonth`.
  Los préstamos sin plazo no adquieren nacimiento por `asOf` ni por esta preparación.
- El rol (recibos/diario/todo) vive AQUÍ; en v4.0.x quedó inaccesible (solo existía en el
  Wealth v3 no montado) — no volver a dejar el rol sin puerta.
- Inversiones abre como pantalla hija propia desde Cartera y solo actualiza precios cuando se pulsa
  su acción: no hay sincronización al montar. La Proyección vive en esa misma pantalla (ficha plegada al pie de «Ver todas tus inversiones»);
  el interruptor «Actualizar precios al abrir» se retiró (no hacía nada). Redondeo y Saveback siguen en Cartera porque afectan al flujo diario, no a la valoración.

> **Apps Script / `GAS_URL`: archivado.** No reabrir.

## Aprendizajes clave

- Repo público → jamás secretos ni CSV reales.
- Fuente única: `src/modules/` + `npm run build`.
- Diálogos: `askText` / `askConfirm` (no `prompt` nativo).
- APK `apk.json`: URL = nombre exacto del asset.
- RLS Hogar: no hacer EXISTS sobre `household_members` desde su propia policy → `0014` + `is_household_member` SECURITY DEFINER.
- **Rediseños: auditar puertas de entrada.** La v4 dejó huérfanos el rol de cuenta, Hogar/Compartido, la huella y el logout — todo código vivo sin camino en la UI (se recuperaron en 4.1.0). Al quitar una pantalla, listar qué solo se alcanzaba desde ella.
- **Props que sombrean globales:** `Shared({uid})` tapaba el generador global `uid()` y crear un grupo petaba. Si un prop se llama como un global, renombrar al destructurar (`uid:userId`).
- **Carruseles horizontales dentro del track de tabs:** necesitan `stopPropagation` en touchstart/touchmove (metas de Inicio, chips de Gastos) o el gesto mueve las dos cosas a la vez.
- **PSD2 y syncs desatendidos:** consultar el banco en cada apertura ≈ bot → consentimiento caducado. Sincronizar solo con motivo (acción del usuario o evento real).
- **`navigator.share` en WebView** puede rechazar en silencio: siempre con fallback (descarga) + aviso.

---

## Estado de fases

| Fase | Contenido | Estado |
|------|-----------|--------|
| **0–4** | Control, Supabase, multi-usuario, RGPD, APK/OTA | **HECHO** |
| **5** Nice-to-have | Metas, gráficas, notis, FX multi, categorías IA opcional | **HECHO** en lo razonable |

### Multimoneda (v3.113)

- **Hecho:** tipos vivos USD/GBP/CHF→EUR; patrimonio/inversiones/OB vía `toEurAmt` / `invValueEur` / `invCostEur`; anclar `costEur` al editar coste.
- **No es (ni se persigue):** contabilidad de doble partida con FX histórico por cada compra antigua sin fecha, ni paridad al céntimo con Revolut (spread del bróker).

### Categorías (v3.113; sin IA desde el 19/11/2026)

- KW locales + lo aprendido de cada corrección (`setCat` → `catOverrides`/`catRules`). Ver [CATEGORIZE.md](CATEGORIZE.md).
- El ajuste de IA y la llamada a la Edge `categorize` se quitaron: nunca hubo `OPENAI_API_KEY`. La Edge sigue desplegada, sin uso.

---

## Backlog actual (post v4.1.0)

### Hecho reciente
- Lote feedback 2026-07-18 (v4.1.0): OB a demanda, Cartera editable completa (rol/bienes/inversiones), gráfico multiseleccionable, Hogar/huella/logout recuperados, monedas £/CHF, `useUpdates()`, nav flotante, Ajustes compacto+animado, sugerencias con pantalla propia, informe con fallback.
- v4.0.x: rediseño completo (SPEC-v4), MyInvestor login desde el móvil, OB sin falsos «caducado».

### Pendiente (a demanda)
- **MyInvestor captcha:** el plumbing está en 4.6.0 (`miDeviceLogin` acepta `captchaToken` → cabeceras `X-Recaptcha-Token`/`X-Recaptcha-Action`). Falta la WebView nativa que resuelve el reCAPTCHA de `myinvestor.es` y produce el token (site key + APK). Ver ROADMAP.
- **Logos de banco auto-hospedados** en las filas de cuentas (ver ROADMAP).
- **Freemium / suscripciones** (ver ROADMAP — solo diseño, nada implementado).
- Play Store (Data safety + NotificationListener).
- Feedback de uso real.

### Compatibilidad y recuperación del widget

El listener prefiere la respuesta `widget` v2 de ingest y conserva compatibilidad con
`month` legacy. Con fecha/identidad/céntimos fiables aplica únicamente la contribución del pago
a la foto guardada de Inicio, usando sus bancos y magnitud; nunca sustituye un neto de ciclo por
un total mensual. Una barrera de ticket protege el pago incremental frente a absolutos previos.
El servidor mantiene month intacto para APK antiguas y calcula widget desde el periodo,
ancla y scope de app_state; si no los acredita, devuelve null. Sin sync bancaria nueva ni SQL.
El cálculo opcional del widget tiene su propio bloque de errores: si falla, los avisos de presupuesto y la respuesta mensual siguen disponibles.

### Elección del banco del widget (4.26.50)

`settings.widgetBank` guarda una entidad bancaria del estado principal. `widgetBankOf` resuelve la elección y vuelve a la cuenta `spendFrom` si falta. App envía `cashEnt`, `cashLabel`, `cash` y `safeLiq` de ese banco con el presupuesto global existente. El efecto depende también de `cashEnt`: bancos con cifras iguales deben actualizar el widget. No cambia los roles, filtros de gasto, servidor ni contrato nativo; las cuentas del mismo banco se agregan. Efectivo y Familia se excluyen de la elección explícita y sus opciones. El automático conserva el spendFrom original, incluido Efectivo si era diario.

FIN-06: FX puro devuelve null sin tipo (nunca 1:1). Las sumas vivas omiten conversiones desconocidas con aviso de total incompleto; el original permanece en cuentas OB/inversiones. No se ancla ni registra histórico EUR incompleto. Frankfurter v1 descarga todo el catálogo BCE y conserva tipos guardados para offline; USD de respaldo procede de state.fx, sin valor ficticio para estados nuevos. Movimientos persistidos siguen en EUR y no se migran.

## SEC-03: frontera de diagnósticos

Cliente probado y aprobado en beta 4.26.57.1; entrega exclusiva cliente 4.26.57 mediante PR49, Edge sin despliegue: los errores automáticos se reducen antes del transporte a operación y clase cerrada; app_events ya no añade el correo de sesión. El sobre Sentry se reconstruye por lista permitida (tipo/código/posición/versión/plataforma), sin contextos, breadcrumbs, tracing ni URL de petición. Feedback y notas de beta explícitos redactan patrones sensibles y filtran campos, con límites semánticos. user_id sigue siendo necesario para RLS: no es telemetría anónima. Matriz, pruebas y límites Edge/gateway en [SEC-03](briefs/sec03-privacidad-logs.md).

SES-01, primera entrega web: los fallos finales de la tarjeta TR (login, verificación y sync) y
del sync manual general pasan por `trLogFailure` y el `cloud.logEvent` existente. Se conserva
`kind:error`, `message:tr_sync`; `detail` se reconstruye con `schema:1` y tres enums cerrados:

| Campo | Valores admitidos |
|---|---|
| `code` | `auth_expired`, `soft_fail`, `sync_invalid`, `sync_rejected`, `status_rejected`, `status_inactive`, `client_error`, `login_failed`, `verify_failed`, `login_pending`, `unknown` |
| `origin` | `tr_card_sync`, `broker_manual_sync`, `tr_card_login`, `tr_card_verify`, `status_check`, `unknown` |
| `snapshotAge` | `unknown`, `no_snapshot`, `invalid_clock`, `lt_5m`, `m5_lt_60m`, `h1_lt_24h`, `ge_24h` |
| `api` (opcional) | `v1`, `v2` |
| `http` (opcional) | `400`, `401`, `403`, `404`, `405`, `410`, `426`, `429`, `5xx`, `other` |
| `trCode` (opcional) | `errorCode` de TR que case `^[A-Z][A-Z_]{2,39}$` (sin dígitos ni `@`) |
| `restore` (opcional) | `not_yet`, `no_snapshot`, `hot_jar`, `yes` |

La APK 62 no entrega edad estructurada y emite `snapshotAge:unknown` sin campos opcionales. Desde
el login v2 (31/10/2026) el puente devuelve en los fallos un `diag` aparte del texto de `error`, y
`trDiagFields` lo traduce: la edad sale de `diag.snapAgeMin` en minutos. Los tramos reservan menos
de5min, de5min a menos de1h, de1h a menos de24h y 24h o más; no se calcula edad desde
`lastTrSync`, el texto del error ni timestamps del cliente. Los nombres de cookie del `diag` no
viajan. La tarjeta pinta una sola línea traducida (`trErrKey`), nunca el texto del puente.
JSON inválido, campos extra y valores fuera de lista no pasan al registro. El prefijo antiguo
`TR sync:` conserva la ruta sin analizar su texto para inferir una causa.

`auth_expired` solo describe el flag del puente sin `softFail`/`wafBlocked`; no prueba HTTP401,
ni distingue refresh de WebSocket. `soft_fail` describe esos flags temporales; los rechazos de
promesa o excepciones síncronas del puente sync se registran como `sync_rejected`, sin texto crudo.
Las excepciones del procesamiento local (`brokerSuggest` o `applyBrokerPositions`) son
`client_error`: el segundo argumento de `.then` recoge solo el rechazo del puente, y el catch
posterior separa nuestro procesamiento. Un fallo de TR conserva el resultado parcial de
MyInvestor y el orden previo de los avisos.

Revisión1: al arrancar, `trLogStartupStatus` observa `authExpired:true` o `connected:false` con
teléfono guardado. Emite `status_inactive` con `origin:status_check` y edad `unknown`, sin enviar
el teléfono ni cambiar la conexión. La tarjeta y el sync automático general usan la misma
etiqueta: el dedupe existente de `logEvent` permite un solo INSERT por sesión aunque se remonte
la tarjeta o cambie el motivo. Un status ausente/inválido, conectado o desconectado sin teléfono
no emite este evento salvo `authExpired:true` explícito. No se deduce HTTP401 ni caducidad remota
del flag local; no se añade sync bancario, notificación ni reintento. TR sigue solo a demanda.
El bundle se genera con `npm run build`; el guardián de privacidad coteja sus helpers y
sanitizador con la fuente para detectar un `public/index.html` atrasado.

No hay escritor remoto nuevo, SQL ni Edge: se conservan el dedupe y tope20 por sesión, el bloqueo
de `logEvent` en modo pruebas y la entrega best-effort. No se envían cookies, edad exacta,
URL, error libre, teléfono, PIN/OTP, posiciones ni importes. El detalle no añade PII; la fila
sigue incluyendo `user_id` por RLS. Las pruebas Node ejercitan los handlers de la tarjeta y el
transporte `cloud.logEvent` con un INSERT sintético capturado, además del flujo general. No
sustituyen DOM, móvil ni validación de cookies. La instrumentación nativa y su APK quedan para
otra tanda; esta entrega no mide la vigencia remota del snapshot ni cambia sesión o reintentos.

## Evidencia de pago de recibos · INC-3009-01

Inicio y Plan consultan `fixedPaymentState`. El feed BOOK solo acredita un cargo del mes, no futuro, con nombre/importe/banco compatibles y atribución única. El importe sin identidad no prueba pago. En la sincronización bancaria a demanda, `reconcileFixedPaymentProofs` conserva esa evidencia en `fixed[].paymentProofs[year*12+month]`, dentro de app_state; bankTx continúa siendo local y no viaja a la nube.

Gastos → ficha → «Paga un recibo» permite confirmar explícitamente un cargo con nombre u origen bancario distintos. Requiere un único movimiento positivo, no duplicado/neutro/borrado ni asignado a deuda, del mes del recibo. El previsto no es una factura: una igualdad o tolerancia de importe excluiría agua variable y divisas. El diálogo muestra importe real y previsto y exige afirmar el pago completo; si es parcial se cancela. Ninguna diferencia acredita pago automáticamente ni aprende por parecido. El vínculo se puede deshacer. La prueba conserva identidad, banco, fecha e importe del cargo y firma del modelo; cambios de nombre, cuenta o importe la invalidan, y el cargo no se reutiliza para dos recibos. Sin feed ni expenses locales, la confirmación viaja con el fijo. Una lápida, duplicidad, PDNG o asignación a deuda/ingreso observados impiden usarla; el id detecta ediciones que cambiaron su clave.

Vincular `paymentProofs` no escribe `paidYm`, `paidDay`, cuentas, gastos, categoría ni anclajes. `isPaidIn(e,m,t,y,s)` consulta el estado actual con `fixedPaymentProof`: solo una prueba expense de vínculo con fila local `ob`/`ob-hist` adelanta el calendario, usando `fixedPaymentDerivedDay`. Así, deshacer y rehacer un vínculo bancario actualiza saldo, pendientes, simulación y recordatorios sin esperar a un pull ni a `planSyncDerived`. BOOK conserva su comportamiento anterior con calendario y marcas persistidas. Las notificaciones, gastos manuales y pruebas expense sin fila local siguen acreditando solo la UI. Marcas manuales y calendario conservan su regla; veto, lápida, duplicidad, modelo, identidad y mes se validan antes de usar una prueba expense. La ocurrencia se cuenta una sola vez y leer no persiste nada. No se añaden sincronizaciones automáticas, tablas, funciones Edge ni cambios nativos.

En «Ya pagado», `paidBank` muestra el banco real del cargo confirmado. El banco previsto del recibo continúa en `bank` para su calendario y proyección: acreditar un pago desde otra entidad no cambia automáticamente los recibos futuros.

Si el importe bruto real difiere del previsto, Plan muestra «Cargo» con el bruto acreditado y «Previsto» con la magnitud del calendario, también en el total. `paidAmount` y `plannedBankAmount` solo permiten nombrar esa diferencia; `amount` sigue siendo la previsión propia. Un compartido previsto de42 bruto/21 propio y cargo real44 no permite inferir22 propios. La vinculación conserva21 previsto y muestra44 de cargo por separado, sin recalcular saldo ni gasto.

Al renombrar un cargo bancario con nombre original estable, el editor retira la clave vieja para que no se reimporte. `rekeyFixedPaymentExpense` sigue la nueva clave únicamente si identidad bancaria/id, modelo, elegibilidad y unicidad siguen vigentes; conserva los campos de pago y el saldo. Una lápida del cargo nuevo continúa siendo destructiva. Renombrar una notificación sin nombre original estable cambia identidad: la prueba deja de acreditar y requiere confirmación explícita nueva. Una prueba válida tras renombrar también viaja en app_state sin gastos locales; estado y gastos siguen siendo transportes separados, sin transacción distribuida nueva.

## Panel beta: identidad y entrega (OPS-3009-03, integración75)

`scripts/beta-sources.json` declara fuentes y bloques inequívocos por tanda/superficie; `beta-revisions.mjs` normaliza CRLF y genera SHA-256. Una tanda moderna sin alcance o bloque activo ausente/ambiguo aborta build. No hay fallback global ni recibo de Android/Edge a partir de Git. `beta-delivery.json` acredita web ensamblada y sourceSha real en CI (null local). Los alcances no son un análisis automático de dependencias: deben auditarse al cambiar lectores o helpers.

`betaHuella` combina guion y código; `betaVerdictFor` comparte reglas entre panel y listo. Última decisión rechazada/retirada prevalece, historial conserva decisiones anteriores, desde solo hereda código/guion iguales auditados. Tres revisiones siguen idénticas; cuatro widgets cambian realmente en web por Inicio73, sin cambios Android/Edge ni referencia histórica repinada. Aprobación y entrega exacta son distintas; sin recibo de una superficie requerida se conserva pendiente. El APK51 es legado y no acredita widget52.

## Ampliación auditada de cobertura (panel75)

`beta-source-code.mjs` delimita declaraciones con vm.Script y contempla funciones, const/flechas, datos de nivel superior y sus dependencias transitivas de lógica00/01/08. Ignora comentarios, textos, regex y propiedades; distingue lecturas en ternarios y recoge varias variables de una declaración. Una plantilla interpolada no admitida aborta. Los guardianes mutan cuerpos y valores de cada dependencia; una ancla que desaparece debe abortar build. Se incluyen zona horaria/cachés de mes, REC_GRACE, categorías/reglas, CONFIG, lápidas, divisa y formato numérico. Solo datos de textos/idiomas se excluyen con motivo explícito en benignData; benignCalls conserva sus excepciones de traducción/transporte/telemetría. El recorrido de identificadores es conservador y no es un análisis general de llamadas dinámicas, aliases/métodos o variables de otros módulos; los alcances requieren revisión al editar lectores.

TR y ayuda conservan fuente idéntica tras ampliar cobertura; sus hashes ampliados se calculan desde03569d63056abf0e8c7cfb471b6ce7e7b43aa182. Arranque se compara desdeac1176f340c1d68cc20dab11b9ed9f162d3d20c5. `auditoria.ampliada` identifica ese commit, huella original y digest de las superficies ampliadas. El builder verifica identidad del commit y correspondencia con codigoDesde/revisionesDesde originales, conserva esos datos en referenciaAnterior y compara con el digest histórico ampliado. src conserva intactas las siete referencias originales; un helper nuevo que difiere del commit histórico exige revisión nueva, aunque versión y guion sean iguales. No se pincha el baseline a HEAD. El builder vuelve a leer Git histórico y calcula el digest del descriptor almacenado en auditoria.ampliada.scope: rechaza incluso metadata forjada de forma coherente con un helper de HEAD. Si falta el commit/archivo histórico, aborta; Tests descarga fetch-depth:0. Una ampliación futura conserva el descriptor anterior hasta que se audita otro desde el mismo commit.

## Reconocer una retirada importada (candidata INC-2909-03)

`confirmExpenseWithdrawal` confirma `cat:traspaso` por UUID del usuario, atributos y `source` exactos,
con comparación de la categoría previa y RETURNING de una sola fila. No usa el fallback por terna;
sin ACK no hay cambio local. El sello local `withdrawalConfirmedAt` protege únicamente pulls iniciados
antes del ACK; `syncCloudExpenses` pasa el instante de inicio a la mezcla. No se amplía FIN-04 ni se
remapea identidad. La oferta de sumar una retirada importada a efectivo se retira mientras falte un
registro atómico entre tabla y cuenta: una importación nunca incrementa por esta puerta `accounts.value`.
Los apuntes manuales de efectivo siguen disponibles. [Contrato y límites](briefs/inc-2909-03-retirada-caixa.md).

`withdrawalReceiptLink` lee la prueba durable expense del mes por key/UUID/identidad bancaria,
sin exigir que este móvil tenga feed válido. Esa misma lectura deja visible Deshacer vínculo;
la retirada exige quitarlo primero mediante `linkFixedPayment`. El método cloud exige un lector
del estado actual y revalida antes de escribir. Tras UPDATE devuelve solo el ACK válido, con
una marca efímera `withdrawalUpdated` que no se escribe en la tabla. Rechazar ese ACK porque
llegó un vínculo dejaba la fila remota neutra y paid=false en A tras pull, pero paid=true en B
sin feed. `reconcileConfirmedWithdrawal` vuelve a comprobar UUID/atributos/categoría local y,
solo con ese UPDATE confirmado, deshace la prueba expense coincidente por el helper existente
antes de aplicar la retirada. No borra otros cargos/meses, paidYm/paidDay, cuentas ni importes.
La ficha informa de que el recibo queda pendiente y se compartirá al sincronizar. Un ACK de
lectura, ausente, inválido o denegado no permite deshacer pruebas. Ambas puertas de Paga un
recibo esperan mientras la retirada está pendiente. `linkFixedPayment(null)` elimina la prueba,
no crea una lápida: sincroniza metadatos mediante el CAS existente de app_state. No hay
transacción entre expenses y app_state ni garantía de atomicidad entre clientes; un timeout con
commit remoto sin ACK y la concurrencia posterior siguen requiriendo conciliación separada.

## Revisión de comprobaciones: persistencia81

_betaReviewMarks guarda por huella {marks:{indice:estado},notes:{indice:comentario}}. El lector migra marcas antiguas solo si su propietario/alias auditado coincide; un texto repetido no identifica una tanda. Los veredictos enviados tienen historial separado: eliminar marcas no invalida un OK vigente, y una decisión posterior veta la anterior. Empezar de cero vacía progreso/comentarios scoped sin eliminar una retirada guardada.

`build-app` incorpora `_rnSha`, SHA-256 del catálogo JSON completo, en una variable propia del panel fuera de CONFIG. `ensureReleaseNotes` exige que WebCrypto confirme esa identidad antes de aceptar o guardar las notas; una respuesta exitosa antigua del Service Worker tampoco vale. `_rnBetaRound_` usa la compilación completa (incluido el sufijo) y guarda `{sha,notes}` con una entrada por tanda moderna. Solo recupera ese envelope cuando su identidad coincide con el bundle actual. No rescata `_rnHead_` sin verificación. Sin WebCrypto, catálogo válido ni caché de esa compilación muestra comprobaciones sin confirmar, conservando el historial de decisiones. No acredita entrega ni aprobación. La identidad de las tandas y sus equivalencias se generan desde unidades y SHAs Git auditados; Android/Edge requieren sus recibos propios.

Al aceptar un catálogo verificado se purgan únicamente otras claves `_rnBetaRound_*` antes de escribir la actual, para liberar cuota compartida con los datos financieros. Panel y Novedades muestran un reintento explícito si no hay notas verificadas; vuelven a aplicar el mismo SHA-256 y mantienen desconocido hasta recuperar el catálogo.

Sin versión de producción, betaChecklist conserva todas las tandas modernas hasta la versión actual y añade una sola vez la nota actual con puntos implícitos. Una nota con tandas:[] no aporta puntos; la cabeza moderna ya incluida no se duplica. No altera las huellas ni acredita entrega por número de versión.

INC-0210-01: el estado visual de una cuota y sus eventos futuros consumen debtPaymentState (vínculo explícito del gasto, cargo válido y único, mes de vencimiento cercano). El saldo actual y el principal siguen usando sus anclas/fórmulas anteriores; reconocer un cargo ya incluido por el banco no vuelve a descontarlo. No hay nuevo emparejamiento por nombre ni escritura en el histórico.

Beta 4.26.200 (decisión del dueño): la fila que ÉL marcó a mano como cuota («Es la cuota de…», `marcarCuotaAMano`) lleva `debtManual:true` y paga la cuota ese mes con lo que cobró el banco aunque no sea la cuota exacta. Lo que enlaza el motor (`cuotasDeDeudaPorMarcar`: banco + céntimo + día, por nombre o por el comercio aprendido en `cuotaAlias`) sigue necesitando el céntimo exacto. Si hay una exacta, manda esa; dos a mano sin exacta no eligen por orden. La marca viaja en `source` como tramo `~mano` tras `~deuda.<id>` (`ob:sabadell~deuda.x~mano#…`): un cliente viejo lo ignora y lee la cuota de siempre; el servidor busca `~deuda.` y corta el banco en `~`, sin cambios. En la mezcla baja con su deuda; una fila de la nube con la misma deuda y sin la marca no la quita (un móvil viejo que reescribe la fila la pierde en la nube; el que la marcó la conserva). La fila de Plan lleva `paidAmount` frente a `plannedBankAmount` y se pinta como un recibo cobrado distinto. Siguen igual: la deuda sin día (no se acredita), el origen bancario (`ob` o BOOK único) y la ventana del mes.

## Liberación de reservas de Metas (INC-0310-01)

La candidata de edición 8/10 usa `editReservaRule` en el mismo ID y conserva `mensual` y campos desconocidos. Compara semánticamente la copia que abrió el formulario con la única regla de ese ID al escribir: cambio o borrado rechazan, incluso si solo cambió un campo desconocido; el orden de claves JSONB no es una edición. Valida meta activa, tipo e importe con céntimos representables; un no-op sin mensual pendiente devuelve el mismo estado. Solo asienta la regla mensual editada si falta su identidad de este mes; los asientos previos y sus metas permanecen intactos. El resultado del updater se observa sin persistirlo y el cierre exige la configuración objetivo en el estado: un rechazo al rebasar una escritura provisional recupera el borrador, una edición posterior legítima no lo reabre. La referencia de operación impide atribuirle el resultado de otra edición. No añade sincronizaciones ni cambia el last-write-wins entre dispositivos. [Contrato y pruebas](briefs/inc-0810-metas-editar-regla.md).

Borrar una regla confirmada elimina su configuración y añade asientos de reserva inversos con la misma fecha/identidad, `releaseOf` y fecha de liberación, solo para asignaciones comprobables con identidad única y sin liberación previa. Una configuración reaparecida no permite compensar dos veces. Liberaciones parciales o registros ambiguos conservan el pendiente para revisión separada. No borra asientos originales, ahorro aportado ni movimientos bancarios. El total del registro libera únicamente el descuento atribuido a esa regla; cliente y servidor actuales lo leen igual. La identidad de nómina permanece aplicada. Configuración y log viajan juntos por `slimForCloud` y el sync last-write-wins existente; no se promete reconciliación de escrituras simultáneas ni reparación de reglas huérfanas antiguas. [Contrato y pruebas](briefs/inc-0310-01-meta-regla.md).


Movilidad88 conserva el histórico y todos los contratos87; catálogo diario añade multas/zona_azul/peajes solo para altas inequívocas. Los lectores financieros siguen los mismos IDs y gastos diarios; no añade sync automático.

### Resultados de brókers (4.26.89, candidata)

El resumen manual conserva por separado éxito, caducidad y fallo temporal de Trade Republic y MyInvestor. Un éxito parcial se presenta aunque el otro falle; una consulta MyInvestor fallida no se interpreta como ausencia de enlace. TR continúa a demanda y MyInvestor conserva el throttle automático. No cambia la aplicación de posiciones ni se despliega servidor.

### Brókers por fichero (4.26.243; sin tarjeta desde la 4.26.245)

Desde la 4.26.245 Mis bancos ya no enseña las tarjetas de fichero de DEGIRO e IBKR (`BROKER_CHIPS` vuelve a TR/MyInvestor/Revolut): esos brókers llegarán por conexión automática. El motor de abajo se queda para esa conexión, que tendrá que enseñar vista previa y dejar mapear igual.

DEGIRO e Interactive Brokers entran por fichero, procesado en el móvil como el CSV de Revolut: nada sube a ningún sitio. `05-dialogs-inv.js` tiene un motor común (`BROKER_PROFILES` + `brokerAnalyze` + `brokerDetect`) que analiza, propone y aplica con `brkApplyFile`: solo lo mapeado, por defecto «no tocar», sugerencias solo por ISIN o ticker exacto dentro del mismo bróker, y el coste que no viene se respeta. Lo que un fichero completo ya no trae se marca `fileGone` (sin borrar) y pesa 0 en `invValueEur`/`invCostEur` (00-core), así que sale del patrimonio, de Inversiones y del coste; si vuelve a aparecer, la marca se quita. Las posiciones sin ticker guardan `fileSym`/`fileExch` y el valor del fichero con `fileAt`, y lo dicen («valor del {fecha} según {bróker}»). La Edge `prices` no se toca en esta fase.

### El banco de un gasto apuntado a mano (4.26.244)

Un gasto sin banco suma al gastado y se atribuye a la cuenta diaria (`gastoDelMesPorBanco`: `expenseBankOf(e)||dailyEnt`); uno con el `ent` de un banco que no está en `expenseBankEnts` pasa a «otro banco» y deja de sumar. Por eso Apuntar (`ApuntarSheet`, 14) elige el banco con cuidado: la cuenta diaria si la hay; si no, `apuntarBancoReserva` (01) da el banco del widget solo cuando ninguna cuenta es diaria ni tiene `spendFrom`, el banco sigue entre las cuentas, no es de inversión (rol «extra») y su gasto cuenta; si no, ninguno. Al salir de Efectivo (`cardBankEnt`), sin cuenta diaria vuelve a la reserva o a ningún banco; con el sobre de efectivo como diaria, al primer banco que cuente y, si ninguno cuenta, a `bankOpts[0]`: nunca sin banco, porque se atribuiría al sobre y el sobre bajaría por un pago con tarjeta.

«Amortizar ahora» vive en la ficha de la deuda (`DebtEditSheet`, 09). `doAmort` relee la deuda del último estado pintado (`estadoRef`) y, si `deudaAmortizada` no aplicaría nada, no escribe y avisa; si aplica, la ficha se cierra, porque su borrador llevaba el pendiente de antes y «Guardar cambios» lo devolvería.

### Inicio que abre lo que tocas (4.26.245)

Las filas de «Próximos cargos» y «Últimos movimientos» y las metas de Inicio (03) llevan `data-inicio-recibo`, `data-inicio-gasto` y `data-inicio-meta` (no `data-goal-id`/`data-recibo`, que son los selectores de Plan). Tocar llama a `onGoPlan(seg, {reciboId|goalId})` u `onGoGastos(e)` (11): App guarda `planGoto` o `gotoExp` (`focusExp` acepta `id`) y lleva a la pestaña; Plan (14) y Gastos (04) abren la ficha con `mcTrasLlegar` (02), que espera a que la `.page` esté quieta en x=0 dos frames (tope ~0,75 s) para que la hoja no suba a medio carrusel. La pantalla entera de Inicio es `user-select:none` (shell): con una pulsación larga el WebView seleccionaba el texto seleccionable más cercano, aunque fuera de otro bloque.

### Vibración de serie e informe del mes (4.26.245)

No hay ajustador: `MC_HAPTIC_DEF`/`MC_HAPTIC_DEF_USAGE` (02) son los valores que eligió el dueño, y `mcHapticTune` solo lee `_mcHapticTune` del móvil si existe (lo que guardó él). `mcHapticApplyCss` fija también la duración del anillo de Inicio. El informe del mes (`shareMonthReport` → `monthReportPreview` → `saveMonthReport`, 02) pinta un canvas 1080×1350, lo enseña en `AskHost` con `img` y guarda con `MiCarteraPlugin.saveToDownloads` (MediaStore en Android 10+, `Notif.showFile` para abrirlo); sin ese método nativo (APK anterior a la 65) avisa de actualizar y no escribe nada; en un navegador, descarga normal.

### Brókers por conexión: IBKR Flex y Kraken (4.26.246; el servidor, sin desplegar hasta la promoción)

Sustituye al fichero como camino principal (el dueño: «que nadie tenga que entrar en la app del bróker»). Molde MyInvestor, pero solo con credenciales de **solo lectura**:

- **Servidor.** `broker_links` (0031) guarda la credencial cifrada (`cred_a`/`cred_b`, `enc:v1:`) y el estado; el cliente solo lee `broker, status, last_sync, last_code, meta` (grant por columnas). `broker-connect` valida contra el bróker antes de guardar y se niega sin `TOKEN_ENCRYPTION_KEY`; en Kraken rechaza sin guardar cualquier clave que pueda operar o retirar (`GetApiKeyInfo`), y `broker-sync` lo vuelve a mirar en cada lectura (si cambió, borra la credencial). El nonce de Kraken lo avanza la BD (`broker_next_nonce`, atómico). La lógica vive en `_shared/brokers/{ibkr,kraken,handlers}.ts` con dependencias inyectadas; las tres `index.ts` solo cablean Supabase, `fetch` y el cifrado.
- **Qué viaja.** `broker-sync` no escribe posiciones: IBKR devuelve el XML de Flex tal cual y lo interpreta en el móvil `ibkrParseFlexXml` (el mismo parser del fichero: un solo lector por formato); Kraken devuelve posiciones ya con precio en € (o en $ si no hay par en €) del `Ticker` público, staking sumado al activo y coste `null` («—»). Lo que no tiene precio no entra: queda en `present` para que no se marque como vendido.
- **Cliente.** `brkApiSnapshot` convierte la respuesta en lo mismo que sale de un fichero. La **primera** lectura pasa siempre por la vista previa de la 243 (`BrokerFilePreview` en modo `api`) y `brkApiReview` aplica solo lo mapeado con `src:"api:<bróker>"`, guardando las claves vistas en `state.brokerApi[ent].known`. Las siguientes las hace `runBrokerSync` (al abrir, 30 min Kraken / 12 h IBKR, o a mano) con `brkApiAuto`: re-ancla **solo los vínculos que el usuario eligió en la vista previa** (`brokerApi[ent].links`, clave del bróker → id de la posición; de reserva, lo que ya es `src:"api:…"` por su ISIN o `fileSym`) — nunca vuelve a emparejar por ISIN o ticker lo que se dejó en «no tocar» (revisión de dinero 19/11: dos posiciones a mano con el mismo ISIN contaban doble) —, marca `fileGone` solo lo que puso esta conexión, y lo **nuevo se propone** (`brokerApi[ent].pend`) en la tarjeta, nunca se crea solo (decisión del dueño, 19/11). Sin respuesta completa (`ok` + `snapshot`) no se toca nada. Una cuenta IBKR sin ninguna posición (sección Open Positions vacía) sí es lectura completa: lo vendido sale. El efectivo del bróker se enseña en la vista previa pero **no suma al patrimonio** por ahora. Kraken: la clave se acepta solo con permisos de una lista PERMITIDA de consulta. **Pendiente de una cuenta real:** si los saldos `.F` (auto-earn) de `BalanceEx` ya van incluidos en el saldo base, sumarlos contaría doble; hoy se suman y se avisa como staking. Lo que tiene `src:"api:…"` no se ofrece a los importadores de otros brókers (`brkTargetOk`).
- **Dónde se ve.** `BrokerApiSection` (06) entra en «Mis bancos» debajo de Inversiones: una tarjeta por bróker que esté en `brokersOn`, ya conectado o pedido desde su baldosa de Conectar (desde la 4.26.247 no hay chips), alta en hoja con dos campos y los pasos plegados, y Actualizar/Desconectar cuando está activo.

## Guardado del estado: solo lo comprometido (4.26.94)

El estado se escribe en disco desde un `useLayoutEffect` de `App` que corre tras cada commit y llama a `mcPersistCommit` (00-core): apunta el estado recién pintado como volcado pendiente, marca el histórico de gastos solo si cambió su referencia **y sus filas** (desde la 4.26.171 un array nuevo con las mismas filas en el mismo orden no cuenta: la relectura al reconectar devolvía el mismo histórico y reescribía `_exp` entero en cada reconexión) y arma, si no lo había, el temporizador de 400 ms. `set()` solo calcula el estado siguiente y sella `_savedAt`; no apunta nada ni arma temporizadores.

Antes el volcado se apuntaba dentro del updater de `set()`. React puede ejecutar un updater sobre un estado que luego abandona —dos escrituras encoladas en el mismo instante, una urgente y otra no— y después reutilizar un resultado ya calculado sin volver a llamarlo; el volcado se quedaba entonces con el estado abandonado. Se vio en el alta de reglas de Metas: en pantalla la regla no existía y en disco sí. Un estado que la app nunca llegó a tener no se guarda.

Como es código común, el bloque de guardado forma parte del alcance de revisión de toda tanda cuyo código llama a `set` de App (18 de 25, decidido contra el código por `beta-sources`): cambiarlo vuelve a pedir su prueba. Una aprobación heredada por equivalencia de código deja de aplicarse cuando el código cambia; su registro histórico no se toca.

**Pestañas de la WebView Android.** En `11-app-main.js`, `mcCarruselAndroid` observa el desplazamiento nativo y sincroniza la pestaña marcada y la que se asienta. La vía se elige con la plataforma de Capacitor y la disponibilidad de snap con parada y `scrollend`. La web, iOS y los motores antiguos mantienen su carrusel. La regla `.track.track-nativo` de `shell.html` crea una sola raíz de pantalla completa para X e Y. La columna `[data-raiz]` da la altura. Al llegar, el carril guarda la Y anterior en la columna saliente y recupera la de la entrante. Las vecinas son columnas pegadas arriba con su propia Y, inertes mientras no sean la página activa. El recorte de un carril horizontal padre impediría a Chromium usar una hija como raíz implícita para la ola. Al abrir una hoja se retira el desplazamiento del fondo.

Para leer, escribir o escuchar la altura de una pestaña se usan `mcScrollPagina(pg)` y `mcAlBajar(pg, fn)` en `02-ui-shared.js`. Los controles con desplazamiento horizontal propio conservan el gesto. El movimiento de una fila de Gastos bloquea el carril al levantarla. Durante el arrastre ordinario los observadores son pasivos. El control de frecuencia en Java y la prueba USB se describen en [Android](SETUP-ANDROID.md#frecuencia-durante-el-gesto-y-diagnóstico-usb).

**Lista de Gastos sin pintar lo que no se ve (4.26.173).** Cada día de Movimientos es `.gx-dia{content-visibility:auto}` con `containIntrinsicSize:"auto <alto estimado>px"` (`GX_DIA_CAB + filas·GX_FILA_ALTO + grises·GX_GRIS_ALTO`, que siguen a `.gx-list .v4-mov` y `.gx-gris-h` de shell.html). Un día lejano sigue en el DOM con sus cifras pero no se recorre ni se pinta, de modo que el desliz entre pestañas (que saca la página del modo fijo y la vuelve a meter) cuesta lo mismo con 600 filas bajadas que con 12. Dos trampas: el alto estimado tiene que ser realista (con uno corto la lista pesa menos de lo que mide, el centinela se queda dentro de sus 2.000 px y la paginación se para) y `.sentinel` lleva `overflow-anchor:none` (si no, el navegador lo elige de ancla del scroll). En Mi ciclo la fila de ciclos ya no es fija en Movimientos: sale al bajar como la de Meses, y `.gx-root.gx-ciclos-al-bajar` suma 64 px de scroll para que salga también con una lista corta.

**Envío a la nube solo con cambio de estado (4.26.172).** El efecto que decide qué estado subir apunta `cloudUploadState` solo si el estado del render es otro que el del último efecto (`cloudEffectState.current!==state`) y no es un cambio de solo metadatos de Metas. Antes, `goalSyncMetadataOnly(Y,Y)` daba false con el mismo estado, y el primer re-render tras un ACK (un desliz entre pestañas, la barra al hacer scroll) contaba como edición: un `pushState`, otro ACK con un `_goalSync` nuevo y un repintado de las cuatro pestañas por cada gesto, desde la beta 141. Y el host de scroll (`.page.page-scroll-host`) lleva `touch-action:pan-y`, el mismo valor que `.page`: al quitarse y ponerse en cada desliz, el cambio de valor obligaba a Chromium a recalcular el subárbol entero de la página (unos 7.100 nodos con Gastos bajado).

Se conserva lo demás: una escritura como mucho cada 400 ms, volcado inmediato en `pagehide` y al pasar a oculto, guardado partido (`micartera_v3`, `micartera_v3_exp` y `micartera_v3_balhist`), ninguna escritura al montar ni cuando un updater devuelve el mismo estado, y las salvaguardas del modo pruebas (`mcSkipPersist`, `mcRecargarSinVolcar`). Límite: una escritura pedida y aún no pintada cuando llega `pagehide` no se vuelca; antes tampoco estaba garantizado, salvo cuando React la calculaba por adelantado.

**Cuando el histórico no cabe (22/12/2026).** Si la escritura de `_exp` falla por falta de sitio, `store.set` la deja en `_mem` y los guardados siguientes llegan con `expenses:false`, porque los gastos no han vuelto a cambiar: el apunte se perdía al cerrar la app. Mientras la marca siga en `_mem`, `mcSaveRaw` lo reintenta en cada guardado con los gastos del estado y devuelve si están en disco. `writeNow` avisa una vez por apertura y nunca al esconder la app. Sin un fallo antes, el histórico se sigue escribiendo solo cuando cambian los gastos.

El historial por cuenta se guarda separado porque sus400 cierres no deben reescribirse al cambiar otro dato. `mcSaveRaw` conserva la referencia y el contenido de la última foto; una referencia nueva con el mismo contenido no escribe `_balhist` otra vez. La partición lleva `{schema:1,revision,history}`. Mientras falla esa escritura, la clave principal conserva la foto y `_balHistoryRevision`; si falla limpiar la principal después de guardar la partición, `mcLoadRaw` elige la revisión durable más reciente. No se borra la única copia cuando una escritura falla. El mismo contrato usa `micartera_sandbox_balhist` en modo pruebas y su reset no toca la partición real. Esta arquitectura llega con Inicio v4.2 (PR204) y está integrada en la candidata 4.26.121; publicación en beta y aceptación móvil pendientes.

### Ciclo de sesión y desmontaje (candidata102)

El efecto inicial conserva el disposer devuelto por `cloud.onAuth`. Al desmontar, desactiva sus continuaciones, cancela el timer de arranque y libera la suscripción. Una Promise o un idle tardío no inicia otra lectura ni actualiza estado. No cancela trabajos ya iniciados ni modifica el orden de decisiones de identidad.

### Recientes de Dashboard · candidata106

La derivación de tres recientes conserva el filtro de lápidas y el orden estable por fecha. `useMemo` depende de `state.expenses` y `state.deleted`; abrir presupuesto o modificar settings no vuelve a recorrer el histórico. Los setters deben seguir conservando referencias cuando no cambian y generar referencias nuevas al editar/eliminar/sincronizar. No depende de todo state ni de fecha civil: la lista ordena fechas originales sin ventana temporal. No cambia dinero ni sincronización.


## Ciclo de vida y recientes · candidata selectiva106

cloud.onAuth devuelve la retirada de su suscripción. App cancela timer y callbacks de sesión al desmontar; los handles tardíos de appStateChange/bankNotif se liberan aunque lleguen después del cleanup. Conserva las opciones de login/cambio de titular. Dashboard memoiza sólo sus tres recientes por las referencias expenses/deleted: editar, altas y lápidas invalidan; abrir presupuesto no repite filtro/sort. No añade sincronización bancaria automática.

## Candidata107/108/110 · 9/10/2026

`useBackClose(open,onClose,identity)` transfiere la entrada propia de historial entre overlays dentro del mismo lote de efectos. Tokens y propietario distinguen pops propios/ajenos; el callback Capacitor usa el mismo controlador y BillsAddWizard registra la identidad del paso. AskHost re-registra el diálogo actual. Corresponde a la revisión110 aprobada; la cualificación de esta selección todavía está pendiente.

`editReservaRule` compara la copia de apertura con el estado fresco, conserva id/contrato/campos desconocidos y no reescribe un asiento mensual ya aplicado. `applyReservaMensual` admite limitar el asiento pendiente a la regla editada. La línea mensual conserva la meta original del asiento si la regla cambia de destino. Corresponde a108; no se introducen sincronizaciones bancarias nuevas. [Alcance y gates](briefs/promocion-107-108-110-local26.md).

Revisión de Inicio PR204 sobre119: historial local400/nube14 unido por fecha sólo para el propietario vigente; callback tardío sin sesión conserva el estado previo. El alta de Bienes se acredita sólo en Guardar; un bien legado sin escalones mantiene su valor actual hacia atrás con cobertura explícita. Con escalones reales se limita al tramo conocido, salvo el bien legado que se revalora: `recordAssetValues` anota la víspera el valor que tenía (`legacy`) y la serie lo mantiene hacia atrás (ajuste del 13/10, integrado en la 4.26.121 junto a la unión de `gemelos` de la 120, que ocupa el mismo punto del pull). Traspasos sólo se neutralizan entre dos cuentas de flujo; deudas sin plazo sitúan la amortización histórica en el día conocido de cuota, conservando el saldo actual. La caché depende de referencias financieras y día de Madrid. Contrato y gates: [ronda anterior](briefs/inicio-revision-nogo-20261012.md) y [segunda revisión](briefs/inicio-ronda3-bienes-20261012.md).

Revisión de reservas PR226 (13/10, sin desplegar): todas las escrituras por enlace comparan
la sesión/emisión leídas, incluidos cursores119 legacy y el expired sin cuentas. La revocación
tiene tope8s; un DELETE local condicionado conserva la nueva generación y devuelve409 si cambió.
Sin snapshot no se borra una conexión que aparezca tarde. Libro y balances no se editan.

## Emparejado automático: candidata TR NO-GO 2

El refresco aislado de Gastos lee las decisiones de `gemelos` antes de los gastos cuando
hay parejas automáticas locales. Sólo une esas decisiones; no adopta otra parte de la
cartera. Una fila sin `#dup` no acredita separación: manda la decisión explícita más
reciente, incluso si su escritura de marca sigue pendiente. La lápida de un apunte
oculto borrado a mano conserva el rastro «sin aviso» para no reclamar el aviso del
siguiente cargo igual. Editar la fecha dentro de la ventana de un día mantiene el par.
Contrato, pruebas y límites de entrega: [TR NO-GO 2](briefs/tr-emparejado-nogo2-20261014.md).


## Candidata OPS-08: escritura de tokens MyInvestor

Keepalive y sync usan `_shared/myinvestor-refresh-save.ts`: CAS por usuario/conexión/refresh almacenado, más acceso cuando no rota el refresh. Hasta dos intentos del mismo patch cifrado, con readback propio/competidor/indeterminado; ningún reintento del banco. Sync recifra legacy bajo esa guarda antes de releer el snapshot. Cero filas no es éxito. La serialización del consumo externo queda fuera (propuesta OPS-09). Sin despliegue acreditado por esta candidata. [Contrato](briefs/ops08-refresh-cas.md).


## FIN17: confirmadas tras ACK, candidata F1–F5

El registro confirmado se une fuera de LWW; el umbral1000 nunca bloquea sincronización por capacidad. El pack v1 conserva testigos completos tras hashes con colisión, se persiste por propietario solo si cambia y no se duplica en el estado ligero. Push completo omitido solo con payload semántico y CAS iguales; los lectores servidor deben admitir el pack antes de publicar el cliente. Aviso local consumible y limpieza de particiones en SIGNED_OUT. [Contrato y límites](briefs/fin17-confirmed-absorptions-20261018.md).

## FIN-19: gastos iguales de bancos distintos (4.26.160)

La identidad de un gasto bancario lleva banco y cuenta cuando se conocen, de modo que dos compras iguales (día, importe y comercio) en Sabadell y CaixaBank cuentan las dos en el cliente (`00-core.js`), el widget y el servidor (`_shared/presupuesto.ts`). Las lápidas de borrado llevan ámbito (banco/cuenta y `obName`); el renombrado desde la ficha usa las claves sin ámbito de FIN04 y las levanta al volver al nombre original. El contador del pull valida cada campo de identidad antes de reutilizar claves y no depende del orden de las filas. Las filas antiguas sin cuenta conservan el comportamiento anterior. Límite conocido (FIN-29): la lápida de un renombrado es la misma que la de un borrado sin ámbito, así que renombrar una de dos filas iguales de cuentas distintas oculta la otra (vuelve al total de antes de FIN-19). Detalle de rondas en `docs/briefs/fin19-cross-bank-identity.md`.


## Inicio: frontera mensual de apuntes futuros

`budgetPeriodOf` delimita el mes natural con [día 1 de Madrid, día 1 del mes siguiente). Los apuntes y reservas futuros del mismo mes cuentan; los del siguiente se cuentan en su mes. Inicio, el resumen mensual de Gastos y el puente del widget usan esa ventana. Sin nómina acreditada, Mi ciclo conserva su fallback mensual; con ancla real conserva su límite de mañana. El modo balance de Gastos y del widget legacy sigue siendo configurable; Inicio mensual y V2 conservan el gasto bruto.

El caller mensual de ingest acota su lectura y una copia de las reservas antes de calcular los absolutos y deltas legacy; no modifica app_state ni el helper compartido de presupuesto. V2 aplica el mismo extremo superior a filas y reservas antes de validar el scope: una reserva del próximo mes no invalida la foto actual. Las pruebas locales de fuentes de servidor no acreditan despliegue, APK instalada ni aceptación física.

## Resumen para Jarvis

`npm run jarvis-resumen` (`scripts/jarvis-resumen.mjs`) deja en `%LOCALAPPDATA%/Aely/jarvis-resumen.json` lo que el asistente personal del dueño lee en su PC. Es una herramienta local de solo lectura, como `errores.mjs`: lee `app_state` y la tabla `expenses` con la `service_role` de `.env.local` (carpeta desde la que se ejecuta, gitignored), no escribe en Supabase ni en el repo y no imprime la clave. Con varios usuarios en la nube elige el de `AELY_JARVIS_USER` (correo o `user_id`, también en `.env.local`); sin él y con más de uno, sale con error en vez de adivinar.

- **Estado:** el de un primer inicio de sesión. `app_state` (sin gastos, `slimForCloud`) pasa por la cadena de `loadState`/`syncFromCloud`, y el histórico entero por `expensesFromRows` y la mezcla de `syncCloudExpenses`. El extracto local del banco (`bankTx`) no viaja a la nube: un recibo que el móvil da por pagado solo por ese extracto puede salir aquí como pendiente.
- **Cifras:** con el bundle cargado por `load-pure-logic`, nunca con una copia. `mes.gastado` = `monthBudgetStats(...).spent` con la ventana de Gastos › Meses (el «gastado» del mes natural, también en modo Balance); `porCategoria` = `categorySpentByMonth` con la misma ventana, nombres de `catName`. `proximosCobros` = `planChargesMonth` (pausados y pagados fuera) de este mes desde hoy y del siguiente hasta hoy+30; lo vencido sin pagar no sale; sin día, `fecha:null` (solo el mes en curso); cuotas como `deuda`, el resto como `recibo` (Plan no distingue suscripciones). `cuentas` = `accountRowsInOrder` con `saldoCuentaMostrada`/`insumosSaldoGasto` y `leidoEn` de `saldoLeidoDelBanco` (null si no hay lectura externa).
- **Formato v1:** `{version, generadoEn, mes:{gastado, porCategoria:[{cat, importe}]}, proximosCobros:[{nombre, importe, fecha, tipo}], cuentas:[{nombre, saldo, leidoEn}]}`, euros con dos decimales, sin IBAN, ids, correos ni tokens. Escritura atómica (temporal + rename). `tests/jarvis-resumen.test.mjs` fija formato, cifras por dos vías y ausencia de identificadores con un estado inventado y sin red.


## Candidata: Deshacer recibo y ajustes de «Lo descuento»

En Todos, retirar un recibo espera las preguntas por deuda: cada respuesta aceptada se aplica y cada cancelación conserva esa deuda. `billUndoRemove` compone retirada y ajustes en una única actualización. Las precondiciones incluyen el recibo, las deudas implicadas, los demás recibos que contribuyen a sus descuentos, el titular y la ventana temporal. Si cambian mientras se pregunta, no se aplican respuestas antiguas.

El token local de Deshacer conserva el recibo y los campos realmente modificados de cada deuda, con su presencia anterior. Guarda además el posterior completo de todas las deudas vinculadas, incluso cuando cancelar el ajuste dejó su delta vacío. Un vínculo a una deuda ausente guarda también esa ausencia: si aparece durante la ventana, se rechaza todo; si sigue ausente, no se inventa una deuda. Incluye ajustes automáticos y campos derivados como `settledAt`/`archivedAt`; no restaura una cartera global. Antes de llamar a `conReciboEnPlan` o compensar saldos, comprueba presencia, unicidad e igualdad de todas esas deudas. Si cualquiera cambió, desapareció o se duplicó, no restaura nada: tampoco el recibo, las marcas ni otra deuda elegible; devuelve el mismo estado, sin envíos, y muestra un único aviso. Las deudas ajenas al recibo no bloquean. Un recibo recreado —también como puntual— o una lápida posterior también impiden la reposición. Se conserva la frontera de los gastos: las marcas solo vuelven a cargos cuya identidad y estado financiero siguen coincidiendo; etiquetas posteriores se conservan y las marcas omitidas tienen un aviso propio, distinto del rechazo total. Cuando procede reponer y la retirada compensaba un cargo marcado, el saldo se calcula sobre el delta completo recibo/deudas y las cuentas vigentes. El fallo al quitar tiene texto propio; los tres avisos son equivalentes en castellano, inglés y catalán.

`useBillUndo` encola la intención local en una transición de React y solo escribe desde su layout si la hoja sigue abierta; acredita el commit mediante un símbolo no serializable y el estado observado en layout, también al rechazar una respuesta obsoleta. Los cinco segundos empiezan después de responder y comprometer el cambio; caducidad, doble toque, cierre y desmontaje invalidan el token o la presentación pendiente. Los efectos de nube quedan fuera del updater. La cola local por titular e identidad del cargo ordena retirada y reposición mediante la puerta existente `setExpenseRecibo`; un error produce aviso y no acredita sincronización remota. No introduce API de servidor ni promete atomicidad entre dispositivos. El acuse simbólico puede seguir retenido en memoria por las copias del estado: limpiarlo exigiría otra escritura general o cambiar su mecanismo de confirmación. Esa limpieza no trivial queda pendiente, sin añadir escrituras ni alterar la concurrencia en estos remates.

Guardianes dirigidos: `tests/lo-descuento-undo.test.mjs` y `e2e/lo-descuento-undo.spec.mjs`, registrados en los runners. Candidata separada de la ampliación anterior de pruebas de Lo descuento: pendiente revisión de dinero e integración; no acredita beta servida ni aceptación móvil.

## Plan › reparto del periodo y «Restar del presupuesto» (fase 1)

`planReparto(state, {saldo})` (`src/modules/17-plan-reparto.js`) reparte lo que entra en seis trozos que suman lo que entra, al céntimo: Recibos (tu parte de `planChargesMonth`, sin deudas), Deudas (cuota del banco + lo que descuentas de un recibo compartido + el pago final del mes), Metas (por meta, el mayor entre su ritmo `metaRitmoMensual` y lo ya movido: reservas del periodo + gastos con `goalId`), Ahorro (aportaciones o inversión real, sin lo que va a una meta), Gastos (`max(presupuesto, gastado)`, con `expenseBucket` cuenta + otro banco) y Libre. Respeta el mes natural y Mi ciclo (`repPeriodo`: un ciclo toca dos meses de calendario y cada recibo cae una sola vez). Sin la nómina de este periodo (o sin ninguna entrada) no hay Libre ni porcentajes. La llegada de un traspaso entre cuentas propias que el banco manda como «ingreso» no suma solo con prueba de que es tuya (`traspasoSeguro`, 08; con duda se queda); Gastos e Inicio usan el detector más amplio, `traspasoPropioDerivado` sin `seguro`. Todo se calcula al vuelo: no escribe en el estado.

`limiteSugerido(state, nowMs)`, en el mismo módulo, propone el presupuesto de Gastos: sueldos − Recibos − las Deudas que el límite no resta ya por `restarPres`, dejando un 20 % de los sueldos para ahorrar, a la baja a 10 €. Lo que este periodo ya se ha apartado para metas (los apuntes de `reservaLog`, menos la despensa, siga la meta activa, cumplida o borrada) baja el límite por su lado, así que va dentro de ese 20 % y no se quita otra vez; si aparta más, manda lo que aparta. Lo que una regla mensual aún va a apartar hasta el fin previsto del periodo (`fin`) se prevé preguntándoselo a `applyReservaMensual`, que es quien lo asienta: es una vez por mes civil, así que se le pregunta por hoy y por el día 1 que quede dentro del ciclo, encadenados. Se le pasa la propia propuesta como límite, porque una regla en % depende de ella. Con un % y una meta a la que le falta poco puede haber varias cifras que cuadren consigo mismas o ninguna (al subir el límite, el primer apunte cumple la meta y el segundo ya no sale): se propone la más alta que cuadra y que, con lo de hoy ya apartado, sigue siendo la más alta, para que al reabrir salga la misma; si no hay ninguna, no propone nada. Con la nómina retrasada, el día 1 siguiente no se prevé: no se sabe si será de este ciclo. Si el 20 % no cabe, el ahorro que quepa sin dejar menos de 100 € en Inicio. La despensa no entra. La hoja enseña sueldos, recibos, deudas y ahorro en euros enteros (`limiteCuenta`): si al redondear no suman, se corrige la cifra que más se movió; si las metas ya cubren el 20 %, no se escribe ahorro y, cuando el redondeo a 10 € deja algo, la línea acaba en « = lo que queda». Recibos y Deudas son los de `planReparto` con `unMes`, que elige los cargos con `repCargosDeUnMes`: cada recibo y cada cuota mensual cuenta una vez, caiga donde caiga el borde del ciclo (del 31/01 al 28/02 un cargo del 30 no cae en ningún mes; el Plan lo deja para el ciclo siguiente) y aunque de una nómina retrasada salgan dos; lo anual, lo bimestral y lo puntual, solo si sale de esta nómina, por la fecha en que se cobró. Mensual es «Cada mes» o más de seis meses al año; un seguro anual en dos plazos seguidos son dos pagos, y si los dos salen de esta nómina se restan los dos. Lo mismo un recibo de cada mes al que le cambias el día una vez, o que el banco cobra otro día: si por eso salen dos cargos de esta nómina, cuentan los dos. El sueldo lo da `repSueldoHabitual`, por pagador y por ritmo de cobro (20-40 días entre cobros), no por meses de calendario: una nómina que se adelanta al 30 no cuenta dos veces y la paga extra no lo sube. **Si el histórico no permite saberlo, no propone nada**: un solo cobro, menos de 40 días de histórico, dos cobros al mes del mismo pagador, un pagador a medias, una bajada sin confirmar, un sueldo que depende de algo pendiente en el banco, dos recibos o dos deudas con el mismo identificador, una cuota con «Restar» en el borde del ciclo (este no la descuenta y el siguiente sí), o una nómina que puedes haberte reenviado tú a otra cuenta, del mismo banco o de otro (misma cifra, salida a la vista, tu nombre, tu banco o nadie que diga quién paga). La cuenta la dice `expenseKnownIdentity`; dos sueldos en la misma cuenta sí se suman. Sin recibos ni deudas en el Plan, o si salen menos de 100 €, tampoco. Lo usa `BudgetSheet` solo con la hoja abierta y no guarda nada por su cuenta. `aportacionDetectada(state, r)` hace lo mismo con el ahorro: con dinero ya invertido en el periodo y ninguna aportación, «Añadir X €» la crea por ese importe, con banco solo si todo salió del mismo bróker. El total no cambia: lo invertido deja de contar como extra y pasa a cubrir el plan.

El interruptor por deuda `restarPres` (apagado = campo ausente) significa «mi presupuesto ya incluye esta cuota»: `reservaDeudasPeriodo` calcula por deuda y periodo lo que baja el límite de Gastos, sin tocar `reservaLog`. `monthBudgetStats` lo suma a lo reservado y saca del gastado el cargo de cuota aún sin enlazar (`cuotasDeDeudaPorMarcar`), para que no reste dos veces; sin ningún interruptor el resultado es el de antes. El widget lo espeja en `supabase/functions/_shared/presupuesto.ts` (`reservadoDeudas`); `tests/presupuesto-deudas-servidor.test.mjs` exige la misma cifra en cliente y servidor. Lo que el espejo no conoce: recibos en pausa o prueba ya pagados, y el cargo de cuota sin enlazar (llega al servidor ya con su marca o cuenta como gasto hasta que la app lo enlaza).

Pantallas en `18-plan-deudas-metas.js`: barra fina (`RptBarra`), hoja de reparto, filas y fichas de Deudas (escalera `deudasEscalera`, interruptor, datos) y de Metas (`metasResumen`, previsión de siempre con `goalEta`). Las aportaciones manuales a una meta suben `saved` sin fecha: no se asignan a ningún mes; solo cuentan lo que ya tiene fecha (reserva o gasto marcado).

### Puente de Fuvy en iOS

El contrato está en docs/ios/NATIVO.md. AppDelegate y MiCartera conservan en memoria un
destino del banco y otro de notificación. La página consulta consumeGoto al montar, al
volver a visible y al recibir gotoReady. Cada destino se consume una sola vez.
La autorización del banco sigue condicionada por la marca local y el titular. Los recibos
se programan localmente con texto sin saldo y se reconcilian por mes, id y fecha de disparo.
