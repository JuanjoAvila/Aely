# Cartera compartida: dos correos, una sola cartera

Diseño (03/12/2026), ya construido: el servidor llegó a `main` con la 4.26.285 y el cliente se
integra sobre ella (06/12/2026). Las citas `fichero:línea` que nombran una función están al día con ese
cliente; las listas de números sueltos del §4 son del código del 03/12, antes de construirlo: inventario de
lo que se revisó, no la posición actual.

## 1. Qué se pide

Dos personas, **cada una con su correo y su contraseña**, ven y editan **la misma cartera
entera**: cuentas, gastos, deudas, metas, fijos, inversiones, ajustes. No hay parte privada.
Lo que apunta una lo ve la otra. La opción «el mismo correo en los dos móviles» queda descartada.

Lo que ya existe y se reutiliza:

- Fusión a tres vías del estado (`fusionarEstado3`, `src/modules/00-core.js:5127`) y sondeo
  ligero de la revisión (`peekStateRevision`, `00-core.js:1874`). Dos móviles sobre la misma
  fila de `app_state` ya convergen: eso es justo lo que hace falta aquí.
- El patrón de Hogar para invitar (código largo con caducidad, freno de intentos y tope global,
  `supabase/migrations/0028_hogar_endurecer.sql:82-158`; funciones `security definer` sin
  recursión, `0014_household_rls_no_recursion.sql:8`).

## 2. Dos modelos comparados

| | (1) Cartera nueva (`wallets`) | (2) Delegación al titular |
|---|---|---|
| Tablas nuevas | `wallets`, `wallet_members`, `wallet_state` | `data_shares`, `data_share_members` |
| Cambia `expenses` | columna `wallet_id`, backfill, índice de dedup nuevo (`0001_init.sql:26`) | **nada**: las filas siguen con `user_id` = titular |
| Cambia `app_state` | se sustituye por `wallet_state` | **nada**: se sigue usando la fila del titular |
| Ingest y dedup | reescribir la clave `user_id,fecha,importe,comercio` | igual que hoy, solo se traduce el uid |
| Partes privadas | posibles | no (y no hacen falta) |
| Tamaño | L-XL, migración de datos en producción | M-L, sin mover un solo dato |

**Elegido: (2) delegación.** Como aquí no hay nada privado, no hace falta separar «lo mío» de
«lo común»: basta con que el invitado lea y escriba **las filas del titular**. No se mueve ningún
dato existente, el índice de dedup y la función ingest siguen valiendo, y la fusión a tres vías
que ya resuelve dos móviles del mismo usuario resuelve también dos personas.

Concepto central: el **uid de datos**. Para el titular es su propio uid. Para el invitado es el
uid del titular. Todo lo que hoy usa `session.user.id` como dueño de datos pasa a usar el uid de
datos; lo que lo usa como identidad (sesión, Hogar, token de Atajos, borrar cuenta) no cambia.

## 3. Base de datos (migración `0035_datos_compartidos.sql`, solo fichero hasta que se aplique)

```sql
create table public.data_shares(
  owner_id uuid primary key references auth.users(id) on delete cascade,
  invite_code text unique, invite_expires_at timestamptz,
  created_at timestamptz not null default now());
create table public.data_share_members(
  member_id uuid primary key references auth.users(id) on delete cascade, -- uno por persona
  owner_id  uuid not null references public.data_shares(owner_id) on delete cascade,
  joined_at timestamptz not null default now(),
  check (member_id <> owner_id));
alter table public.data_shares enable row level security;
alter table public.data_share_members enable row level security;
-- Lectura: el titular ve su fila y sus miembros; el miembro ve la suya. Escrituras SOLO por RPC.
create policy data_shares_sel on public.data_shares for select to authenticated
  using (owner_id = auth.uid() or exists(select 1 from public.data_share_members m
         where m.owner_id = data_shares.owner_id and m.member_id = auth.uid()));
create policy data_share_members_sel on public.data_share_members for select to authenticated
  using (member_id = auth.uid() or owner_id = auth.uid());

-- La llave: el miembro solo actúa como titular si lo PIDE (cabecera) y si es miembro.
-- Las políticas comparan user_id con un valor calculado UNA vez por consulta ((select f()) =
-- initplan): con f(user_id) la lectura sin filtro dejaba el índice y llamaba a la función en
-- cada gasto, también para quien no comparte (revisión 03/12).
create or replace function public.datos_cabecera_uid() returns uuid   -- null sin cabecera; 0000… si no es un uuid
language sql stable set search_path = public as $$ … $$;
create or replace function public.datos_dueno_delegado() returns uuid -- el titular de la cabecera si eres su miembro
language sql stable security definer set search_path = public as $$
  select m.owner_id from public.data_share_members m
   where m.member_id = auth.uid() and m.owner_id = public.datos_cabecera_uid()
$$;

create policy app_state_delegado on public.app_state for all to authenticated
  using (user_id = (select public.datos_dueno_delegado()))
  with check (user_id = (select public.datos_dueno_delegado()));
-- Con la cabecera puesta, SOLO las filas de ese titular (aunque al cliente se le olvide un filtro).
create policy app_state_cabecera on public.app_state as restrictive for all to authenticated
  using ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid()))
  with check (…igual…);
-- Igual para public.expenses (delegado + restrictiva).
create policy state_backups_delegado_sel on public.state_backups for select to authenticated
  using (user_id = (select public.datos_dueno_delegado()));
create policy state_backups_delegado_ins on public.state_backups for insert to authenticated
  with check (user_id = (select public.datos_dueno_delegado()));   -- sin update ni delete: el miembro no borra copias
create policy bank_links_delegado_sel on public.bank_links for select to authenticated
  using (user_id = (select public.datos_dueno_delegado()));        -- solo leer el estado de los bancos
revoke all on function public.datos_dueno_delegado(), public.datos_cabecera_uid() from public, anon;
grant execute on function public.datos_dueno_delegado(), public.datos_cabecera_uid() to authenticated;
grant select on public.data_shares, public.data_share_members to authenticated;
```

RPC (`security definer`, `set search_path = public`, sin `anon`, con el freno de 0028):

- `datos_mi_dueno()` → `owner_id` si eres miembro, si no `auth.uid()`. Es lo que el cliente
  consulta al entrar y en cada sondeo.
- `datos_crear_invitacion()` → solo quien no es miembro de otra cartera; código ≥ 12 caracteres,
  caduca a las 48 h, uno vivo cada vez (rota el anterior).
- `datos_unirse(p_code, p_cliente int)` → rechaza código caducado o malo (cuenta fallo como
  `join_household`, tope global), rechaza si ya eres miembro, si eres titular con miembros, o si
  `p_cliente` es menor que la versión de contrato del cliente nuevo. Borra el código al usarlo.
- `datos_salir()` (miembro) y `datos_expulsar(p_member)` (titular).

Por qué la cabecera `x-aely-datos` en vez de una política a pelo: **los móviles con versión
vieja no la mandan**, así que para ellos no cambia nada (ver §7). Y la política restrictiva hace
que, con la cabecera, sea imposible mezclar filas propias y del titular en una misma lectura.

## 4. Cliente: qué cambia (fichero:línea)

Pieza nueva en `00-core.js`: `mcDataUid(session)` (uid de datos, cacheado por identidad en
`localStorage` para funcionar sin red) y el `fetch` del cliente de Supabase envuelto para añadir
`x-aely-datos` cuando el uid de datos no es el propio (`createClient`, `00-core.js:1850`, opción
`global.fetch`). Así la cabecera llega también a `functions.invoke`.

Lecturas que hoy NO filtran por `user_id` y se fían de la RLS (con dos filas visibles
`maybeSingle` fallaría o mezclaría): **añadir `.eq('user_id', mcDataUid(...))`**

- `pullState` `00-core.js:1867` · `peekStateRevision` `:1874` · `pullExpenses` `:1918`
- `bankLinks` `:2590`
- `getIngestToken` `:2677` se queda **por identidad** (el token es de la persona, ver §5).

Usos de `session.user.id` / `current.user.id` como dueño de datos → `mcDataUid(session)`:
`00-core.js` 1599, 1664 (comprobación de titular en `pushState`), 1729, 1732, 1749, 1780, 1782,
1790, 1791, 1794, 1799, 1812, 1814, 1833, 1834, 1848, 1850, 1887, 1896, 1898, 1910, 1912, 1921,
1922, 1931, 1935, 1943, 1953, 1954, 1958, 1966, 1967, 1969, 1973, 1978, 1988, 1995, 2059, 2062,
2066, 2067, 2070, 2075, 2110, 2114, 2120, 2137, 2138, 2145, 3005, 4053. Revisar uno a uno
2374, 2386 (`setIngestToken`: identidad), 2403, 2419, 2468, 2488, 2534-2576 (Hogar: identidad).
`backupState`/`listBackupDays`/`getBackup` `:2437-2465` reciben ya el uid: se les pasa el de datos.
Las comprobaciones `obConfirmedCanUpload(e, uid, sb)` y el `obConfirmed*` por uid
(`00-core.js:3300`, `:1949-1955`) siguen igual con el uid de datos: el registro local de
confirmaciones queda bajo el titular y empieza vacío en el móvil del invitado.

`src/modules/11-app-main.js`: `uid`/`u` = uid de datos en 489, 494, 508, 530, 552, 561, 568,
640, 651, 712, 795, 813, 839, 858-859, 881, 888, 899, 918, 982. `_historyOwner` (888, 899,
918) pasa a ser el uid de datos. **Si `datos_mi_dueno()` cambia** (unirse, salir, expulsado) se
trata como cambio de cuenta: ruta `freshLogin` con `dropTx` (918), nunca como «nube vacía».

Otros: `10-app-components.js:127`, `04-tab-gastos.js:625`, `14-v4-screens.js:2910`.

Modo pruebas: las RPC nuevas que escriben (`createDataInvite`, `joinDataShare`,
`leaveDataShare`, `kickDataMember`) van a `CLOUD_WRITES` (`00-core.js:3500`);
`tests/security.test.mjs` ya aborta si falta una.

## 5. Bancos, Atajos y funciones

- **Ingest / Atajos** (`supabase/functions/ingest/index.ts:89-90`): el token sigue siendo de la
  persona (`ingest_tokens` por identidad). Tras resolver `user_id`, se traduce: si es miembro,
  `userId = owner_id`. Todo lo demás (dedup `:136-322`, divisa `:166`) ya va por `userId`.
  Así cada iPhone tiene su Atajo y los dos apuntan en la misma cartera.
- **Leer bancos cuando lo pulsa el invitado**: helper `_shared/datos.ts`
  `uidDeDatos(admin, user, req)` que devuelve el titular solo si llega `x-aely-datos` y la
  pertenencia existe. Se usa en `bank-sync/index.ts:145,178,186`, `bank-connect:23,33,62`,
  `bank-confirm:42-65`, `bank-disconnect`, `myinvestor-sync:31-136`, `myinvestor-connect/
  disconnect`, `broker-sync:20-21`, `broker-connect/disconnect`. `bank-callback:233` ya usa
  `link.user_id` y no cambia. El cupo `rateLimit` pasa a ir por titular: los dos comparten tope.
- **Cupo PSD2**: hoy el tope de lecturas automáticas vive en `localStorage` de cada móvil
  (`08-motor-bank.js:6711-6785`, `bankAutoToca`). Dos móviles = el doble de lecturas y riesgo de
  que el banco caduque el permiso. Se añade un tope en servidor para lecturas automáticas por
  titular y banco en `bank-sync` (mismo criterio: 6 h, 3 al día) antes de abrir la función a
  un segundo móvil.
- **Borrar cuenta** (`delete-account/index.ts:23`): el titular con miembros recibe 409 «saca
  antes a la otra persona» (si no, el `on delete cascade` de `app_state`/`expenses` borra la
  cartera de los dos). El miembro borra solo lo suyo y su pertenencia.

## 6. Unirse y salir: qué pasa con los datos

- **Al unirse**: los datos propios del invitado **no se tocan ni se borran**; simplemente dejan
  de verse mientras sea miembro (sus filas siguen con su uid). Antes de cambiar, el cliente hace
  `backupState` del estado local propio. «Traer lo mío» (fusionar sus gastos en la común) queda
  fuera de la primera entrega: hoy una de las dos personas parte de cero.
- **Al salir o ser expulsado**: la cartera común se queda con el titular. El que sale vuelve a
  ver sus datos de antes de unirse; su móvil tira la copia local de la común (ruta `freshLogin`).
  «Llevarme una copia» sería un paquete aparte, si se pide.
- Hogar (`docs/HOGAR.md`, `13-hogar.js`) sigue siendo por identidad y no se toca.

## 7. Móviles con versión vieja

- **Titular con app vieja**: no le afecta nada; la política delegada no le da filas ajenas.
- **Invitado con app vieja** (otro móvil suyo sin actualizar): no manda `x-aely-datos`, así que
  la RLS le enseña solo sus filas de siempre, como si no se hubiera unido. No mezcla ni duplica.
  Lo malo: en ese móvil no ve la común. `datos_unirse` exige el contrato nuevo del cliente que
  se une, y en Ajustes se avisa de actualizar los demás móviles.

## 8. Riesgos uno por uno y el test que lo cubre

| # | Riesgo | Test |
|---|--------|------|
| R1 | Un tercero lee la cartera con la cabecera puesta | RLS con 3 usuarios: el ajeno con `x-aely-datos` = titular ve 0 filas (`tests/datos-compartidos-rls.test.mjs`, fake sb como `tests/hogar-endurecido.test.mjs`, más SQL contra Postgres local si hay) |
| R2 | El miembro mezcla filas propias y del titular | restrictiva: con cabecera, `select` sin filtro devuelve solo las del titular |
| R3 | Expulsado y el móvil lee «0 filas» como cartera vacía y sube un estado vacío | `tests/datos-dueno-cambia.test.mjs`: `datos_mi_dueno` cambia → `freshLogin`, nunca `pushState` vacío; `with check` rechaza el insert |
| R4 | Un gasto del Atajo del invitado cae en otra cartera | `tests/ingest-atajos-ios.test.mjs` ampliado: token de miembro → fila con `user_id` del titular; token de no miembro → el suyo |
| R5 | Dos móviles leen el banco el doble y caduca el permiso | Deno: `bank-sync` con dos usuarios del mismo titular respeta el tope compartido |
| R6 | El titular borra su cuenta y se lleva la del otro | Deno: `delete-account` con miembros → 409 |
| R7 | Ediciones a la vez pisan saldos o deudas | ya cubierto por `tests/state-merge-3way.test.mjs`; añadir caso «dos identidades, mismo uid de datos» |
| R8 | Móvil viejo del invitado duplica gastos | fake sb sin cabecera: ve solo lo suyo, cero escrituras con `user_id` del titular |
| R9 | Modo pruebas escribe en producción con las RPC nuevas | `tests/security.test.mjs` (ya existe, aborta si faltan en `CLOUD_WRITES`) |
| R10 | Código de invitación adivinable | test SQL estático: longitud ≥ 12, caducidad, freno y tope global, sin `anon` |
| R11 | Dos personas, dos sesiones, convergen | e2e con dos contextos WebKit y nube simulada (`e2e-ios/dos-correos.spec.mjs`, base `e2e-ios/dos-moviles-webkit.spec.mjs`) |

## 9. Plan en paquetes (ficheros disjuntos, lanzables en paralelo)

Contrato común fijado aquí para que puedan ir a la vez: cabecera `x-aely-datos: <uid titular>`,
RPC `datos_mi_dueno/datos_crear_invitacion/datos_unirse/datos_salir/datos_expulsar`, helper de
cliente `mcDataUid(session)`.

| Paq. | Ficheros | Rojo → verde | Tam. | Hoy sin producción |
|------|----------|--------------|------|--------------------|
| P1 Migración | `supabase/migrations/0035_datos_compartidos.sql`, `tests/datos-compartidos-sql.test.mjs` | test estático de políticas, restrictiva, `search_path`, grants y sin `anon`: rojo sin el fichero | M | Sí (aplicarla: **dueño**) |
| P2 Núcleo cliente | `src/modules/00-core.js`, `tests/datos-delegados-cliente.test.mjs` | fake sb: sin filtro `user_id` en `pullState` mezcla dos filas (rojo); con `mcDataUid` y cabecera, solo titular (verde); R8, R9 | L | Sí |
| P3 App | `src/modules/11-app-main.js`, `10-app-components.js`, `04-tab-gastos.js`, `14-v4-screens.js`, `tests/datos-dueno-cambia.test.mjs` | R3: cambio de dueño → `freshLogin`, nunca push vacío | M | Sí |
| P4 Pantalla | `src/modules/19-compartir-datos.js` (nuevo), `src/modules/01-i18n.js` (es/en/ca), `scripts/relevant-tests.mjs` (línea nueva), `e2e-ios/compartir-datos.spec.mjs` | e2e: invitar muestra código; unirse con código malo avisa; salir vuelve a lo propio | M | Sí |
| P5 Funciones | `supabase/functions/_shared/datos.ts`, `ingest`, `bank-*`, `myinvestor-*`, `broker-*`, `delete-account` (`index.ts`), sus `*.test.ts` + `denoTests` del runner | R4, R5, R6 | L | Sí (desplegar: **dueño**) |
| P6 e2e dos personas | `e2e-ios/dos-correos.spec.mjs`, fixture propia | R11: A apunta, B lo ve en < 60 s sin pisar lo suyo | M | Sí |
| P7 Docs | `docs/ARQUITECTURA.md`, `docs/SETUP-SUPABASE.md`, `docs/ios/PLAN.md` | — | S | **Hecho 05/12/2026** |

Orden de entrega: P1-P6 en paralelo → P7 → beta. Necesita al dueño: aplicar 0035 en Supabase,
desplegar las funciones de P5 y probar en dos móviles. Hasta aplicar la migración el cliente
nuevo funciona igual que hoy (`datos_mi_dueno` inexistente → uid propio), como Hogar con 0028.

## 10. Límites conocidos (p2d, 04/12/2026)

- **Cambio de dueño a mitad de sesión: no hay código.** La App pregunta `datos_mi_dueno` una vez
  por identidad y arranque (`datosPregunta`, `11-app-main.js`). Si la invitada sale o la expulsan
  desde OTRO móvil, este sigue con el dueño apuntado hasta que se vuelva a abrir la app: lee la
  cartera de X con la cabecera (la RLS de la 0035 ya no le da filas) y sus escrituras las rechaza
  el `with check`. No mezcla ni sube nada a la cartera equivocada, pero hasta reabrir ve la cartera
  vacía o vieja. Cerrarlo costaría: volver a preguntar al volver a primer plano con tope (como el
  sondeo de 45 s, 1 RPC por vuelta) y al recibir un rechazo de RLS; si la respuesta cambia, la
  misma rama de `datosPregunta` que ya existe (soltar la lectura y bajar como inicio de sesión).
  Unas 30-40 líneas en `11-app-main.js` + un e2e con dos respuestas de la RPC. Tamaño M.
- **Escrituras mientras no se sabe el dueño** (no-op del envoltorio de `CLOUD_WRITES`): lo
  escrito queda en local. Los gastos nuevos los vuelve a subir el repaso de `syncCloudExpenses` y
  el estado se mezcla y sube en la bajada siguiente; un borrado queda en su cola. Ver el resultado
  de p2d para los renombres y las marcas sueltas de gasto.
- **Invitada que ya traía cartera propia** (verificador de p2d, 04/12/2026, arreglado): con nada
  apuntado en `mc_datos_dueno`, la primera bajada no es fresh login, y si su estado local era más
  nuevo que la fila de X la mezcla de `syncFromCloud` lo dejaba de base, lo marcaba como de X y lo
  subía ENCIMA de la fila de X. Ahora lo local solo cuenta como de X si lleva la marca
  `_historyOwner` de X (o no lleva marca y X es quien entra): si no, gana siempre la nube de X.
  Lo cubre `e2e/invitada-cartera-propia.spec.mjs` (rojo antes del arreglo, cinco variantes).
- **Puerta común: lo local de la invitada no llega a NADA de X** (verif-p2d 2.ª, 04/12/2026). Tras
  tres pasadas tapando caminos sueltos quedaban otros tres: sus gastos mezclados y subidos a la tabla
  de X por el repaso de `syncCloudExpenses`, el rescate por formato inválido de `syncFromCloud` y las
  claves que la fila de X no trae (se quedaba el valor de ella y subía). Caminos por los que algo
  local llega a X con du≠uid: (1) la mezcla de estado de `syncFromCloud` y su subida con
  `pushState`; (2) el rescate por formato inválido; (3) la creación de fila sin revisión (ya cerrada
  en `pushState`); (4) la mezcla de gastos de `syncCloudExpenses`; (5) su repaso
  (`subirGastosEnLotes` → `addExpense`/`addExpensesBatch`); (6) las ediciones sueltas de gasto
  (`setExpense*`, `renameExpense`, `deleteExpense*`, `setExpenseRecibo`…), que actúan sobre los
  gastos que haya en local, y las marcas pendientes que viajan dentro de cada gasto. Todas parten del
  estado local, así que la puerta está a la entrada: `mcLocalEsDeDatos` (00-core) dice si lo local es
  de X (con du≠uid, solo si lleva la marca `_historyOwner` de X) y si no, `mcApartarLocal` lo guarda
  ENTERO en `micartera_v3_apartado` (por titular; lo lee `mcApartado(uid)`) y deja como base un
  estado vacío ya marcado como de X. Se aplica al empezar `syncFromCloud` y `syncCloudExpenses`,
  y el repaso y el rescate lo vuelven a mirar. Lo apartado no se pierde: queda en el móvil y en la
  fila propia de la invitada en la nube (hasta donde la hubiera subido). Lo cubre
  `e2e/invitada-local-apartado.spec.mjs` (8 variantes; con el código anterior las 8 en rojo: 6 con
  fuga real a la fila o la tabla de X, G4 y F2 solo por no apartar).
  Fuera de la puerta, a propósito: (a) con du==uid manda la mezcla de siempre (cambio de cuenta con
  fresh login); (b) lo que se apunta estando ya marcada como de X es de X; (c) los backups diarios van
  a la fila de la propia identidad; (d) **no hay vuelta automática**: si la invitada sale de la cartera
  compartida, lo apartado no se restaura solo (costaría: al pasar du a uid con apartado de uid y sin
  fila propia, ofrecerlo; S-M).
- **Sin fila del titular no se crea nada a su nombre** (p2d): `pushState` sin revisión solo lo hace
  el titular. Si X aún no ha subido nunca su cartera, la invitada no ve nada hasta que X la suba.
- **Invariante: solo sube a la fila de X un estado cuya base salió de la fila de X** (verif-p2d 3.ª,
  04/12/2026). La base apartada nacía con la marca de X y, si la invitada apuntaba algo antes de la
  primera bajada (lectura lenta), la edición le sellaba `_savedAt`, ganaba a la nube en la mezcla y la
  fila de X acababa VACÍA (cuentas, presupuesto, puntuales, activos, categorías). Ahora `mcApartarLocal`
  le pone además `_sinBase` (con la foto vacía de base) y SOLO la adopción de la fila de X en
  `syncFromCloud` la quita. Mientras la lleve: `pushAppState` no la sube, el rescate no la usa, no gana
  la mezcla (`localNewer` falso) y lo apuntado en ese rato va ENCIMA de la fila de X (`mcEncimaDeDatos`:
  fusión a tres vías con la foto vacía de base; si choca con algo de X, gana X). La marca no viaja a la
  nube (`slimForCloud`) y sobrevive a recargar. Lo cubren `tests/invitada-base-de-x.test.mjs` (cuenta,
  presupuesto con y sin el de X, puntual) y `e2e/invitada-base-de-x.spec.mjs` (gasto, ajuste, gasto con
  recarga, lectura retrasada 12-15 s). Límites: las metas y el plan editados en ese rato no se conservan
  (su sincronización propia toma la nube de X); si X no tiene fila, la base apartada no sube nunca (falla
  cerrado, como arriba).
  Por qué `localNewer` necesita `!sinBase` aunque `mcEncimaDeDatos` reponga casi todo (verif-p2d 6.ª,
  m1): sin él, lo que la fusión a tres vías deja fuera (`ahorroMes`, y todo si la fila de X es de otra
  `_dataVer`) se quedaba con la base vacía. Lo prueban por comportamiento los casos «bloque real» del
  unitario, que corren el bloque construido de `syncFromCloud` (rojos al quitar `!sinBase`).
  Fila de X sin `_netoUnaCuenta` (móvil de X anterior a la 238; verif-p2d 6.ª, m2): la cuenta que la
  invitada apunte antes de la primera bajada se descarta y quedan las cuentas de X. Es lo querido por el
  invariante («si choca con X, gana X»): la marca de migración va con `accounts` como grupo y mezclar
  cuentas migradas con otras sin migrar descuadra euros (`seedFlows` restaría el neto dos veces o
  ninguna). Coste: esa cuenta se pierde en silencio (ventana de segundos, solo con X en versión vieja);
  la cartera propia apartada no se toca. No se cambia producto.

- **R11, arreglo u → du (P6, 05/12/2026): por qué la invitada no adoptaba la cartera de X.** Con dos
  correos hay dos uid: la IDENTIDAD `u` (quien tiene la sesión) y el dueño de los datos `du`
  (`cloud.datosUid(s)`, 00-core.js:2568; `11-app-main.js:909` en `syncFromCloud`). La fila de X
  lleva las colas de absorción (`obAbsorbedConfirmed`) empaquetadas a nombre de X, y las bases de
  Metas y Plan son de la cartera, no de quien la mira. `syncFromCloud` las desempaquetaba con `u`:
  salía null, se bloqueaban las escrituras de absorción (`obAbsorbedWriteBlocked`) y Metas/Plan
  quedaban inválidos. Efecto medido: B nunca adoptaba la fila de X (cuentas = [], `sinBase`), su
  sondeo no miraba (`lecturaLista:false`, puerta `estadoSondeoToca` en 00-core.js:5245) y solo veía
  lo de A al volver a primer plano o al reiniciar. Ahora `ob*`, Metas y Plan se leen con `du`
  (`11-app-main.js:964` `obConfirmedMerge(…,du)`, `:1005` `goalSyncPull(…,du,…)`, `:1006`
  `planSyncPull(…,du,…)`; comentario del porqué en `:925-929`). Sin delegación `du===u` y no cambia
  nada. Lo vigila `e2e-ios/dos-correos.spec.mjs` («R11 sin volver», sin `test.fail`): rojo al
  devolver `11-app-main.js` al de antes del arreglo, verde con él (webkit iPhone y iPad).
- **Colas de absorción guardadas con la identidad (`_obabs_<u>`, `_oback_<u>`): no se migran.** Son
  de la cartera propia de la invitada y cada entrada lleva su `owner`; pasarlas a X podría ocultar o
  borrar gastos de X que casen por día e importe (`11-app-main.js:958` explica el porqué). Vuelven a
  contar si ella sale de la cartera compartida.
- **Cerrada (p-dc-menores, 06/12): al cerrar sesión la invitada se lleva también lo de du=X.** Antes
  las confirmadas (`_oback_`), el aviso (`_obissue_`) y la cola (`_obabs_`) se limpiaban solo con la
  identidad y las de X se quedaban en el disco. Ahora se recorre `[u, du]` (`11-app-main.js:1719-1725`)
  y la cola de cada uno pasa a solo identificadores (`:1735`, la intención sin ACK sobrevive, FIN-11),
  igual que con la identidad. Metas y Plan, como antes, con `du` y con `u` si difiere (`:1729-1732`).
  Solo claves de este móvil y de esa sesión: lo de otros dueños y la nube no se tocan.
- **Cerrada (p6-ack-du, 05/12): ACK, aviso de conflictos y reintento de absorciones usan `du`.**
  `retryObAbsorbedCloud` (`11-app-main.js:493-501`, `getOwner` devuelve `du`), `goalSyncAck`/`planSyncAck`
  con `du` (`:578`) y `notifyGoalConflicts` compara `meta.owner` con `du` (`:589-592`). Antes iban con
  `u` y para una invitada el ACK no avanzaba la base de Metas y Plan, ni se reintentaban sus
  absorciones. Guardián: `tests/invitada-ack-du.test.mjs`.
- **Cerrada (p-dc-menores, 06/12): B ya no sube un PATCH sin cambios tras cada lectura que fusiona.**
  `payloadKey` (`11-app-main.js:552-556`) comparaba las confirmadas con la identidad: el paquete de
  X (`o:X`, como lo deja `pushState`) no se abría, salía null y nunca había «sin cambios». Ahora usa
  `du`, el mismo dueño que `pushState`. Guardianes: `tests/invitada-ack-du.test.mjs` (0 subidas tras
  una lectura sin nada nuevo, 1 con un cambio) y la quietud de `e2e-ios/dos-correos.spec.mjs`, que
  falla si B sube solo el sello (`_savedAt`/`lastSync`): sin el arreglo, 2 por prueba.
