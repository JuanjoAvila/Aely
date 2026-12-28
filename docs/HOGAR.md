# Hogar compartido (Fase 1 + 2)

> **Dónde está (desde v4.10.0):** toca tu **avatar en Inicio** → Perfil → sección **«Tu gente»**.
> (Antes: al final de Cartera en 4.6.1 —donde no lo veía nadie— y en Ajustes → Conexiones en 4.1.0.)
> Con la nav v4 (4 tabs + FAB) la pestaña «Compartido» desapareció y esta pantalla quedó
> huérfana hasta la 4.1.0. Ahí viven el Hogar (esta doc) Y los grupos de gastos compartidos
> (crucero, cenas…). Toda mención antigua a «Compartido → …» = esa pantalla de Ajustes.

## Qué hace

Como la cuenta conjunta de CaixaBank, pero **sin mezclar datos**:

1. Persona A crea un **Hogar** → recibe un código de 10 caracteres (los de 6 de antes siguen valiendo)
2. Persona B entra en **Hogar y compartido → Unirme con código**
3. Cada uno pulsa **Actualizar mi vista** → publica un snapshot (patrimonio, cuentas)
4. Todos ven la **suma fusionada** + detalle por miembro (solo lectura)

Des-compartir = salir del hogar (borra tu snapshot, no toca el `app_state` del otro).

### El dueño (SEG-10, ronda F, 19/11/2026)

- **Regenerar código**: chip junto al código. Un código viejo (menos de 10 caracteres) o caducado
  sale en rojo con «Regenerar código» como botón principal. El código anterior deja de valer.
  Con la `0028` aplicada caduca a los 30 días (`invite_expires_at`); sin ella el cliente reintenta
  sin la columna y el código no caduca.
- **Quitar a un miembro**: sección «Miembros», solo para el dueño. Necesita la política de la
  `0028`: sin ella la RLS no borra nada (sin error) y la app avisa «Aún no se puede quitar a nadie».
- **Unirse**: primero `join_household` (0028, cuenta los fallos en el freno); si la BD no la tiene
  (`PGRST202`), `join_household_by_code` como antes.
- El rol propio se lee por `user_id`: la RLS deja ver a todos los miembros y el `.limit(1)` de antes
  podía devolver la fila de otro.
- Lógica en `00-core.js` (`hhUnirse`, `hhRegenerarCodigo`, `hhExpulsar`, `hhLeerHogar`,
  `hhCodigoFlojo`); pruebas en `tests/hogar-endurecido.test.mjs` y `e2e/hogar-endurecido.spec.mjs`.

## Migraciones Supabase

1. `0013_households.sql` — tablas del hogar (una vez).
2. `0014_household_rls_no_recursion.sql` — **si ves**  
   `infinite recursion detected in policy for relation "household_members"`  
   pégalo en **SQL Editor → Run** (arregla las políticas RLS).
3. `0015_household_policies_rebuild.sql` — **si ves**  
   `new row violates row-level security policy for table "households"`  
   (error real del 2026-07-18 al crear un hogar): reconstruye TODAS las políticas de
   las 3 tablas (a la BD le faltaba la de INSERT) y además deja visible el hogar recién
   creado para su creador. Idempotente.
4. `0027_hogar_funciones_sin_anon.sql` (14/11/2026, en fuente, sin aplicar) — quita a `anon` el
   EXECUTE de `join_household_by_code` e `is_household_member` (Supabase se lo da explícito a cada
   función nueva y el `revoke … from public` de 0013–0022 no lo quitaba). No cambia nada con
   sesión: las políticas son `to authenticated`. Idempotente.
5. `0028_hogar_endurecer.sql` (ronda A, en fuente, sin aplicar) — `join_household`, caducidad del
   código, códigos nuevos de ≥10, expulsar (dueño) y borrar la vista del que sale. El cliente de la
   ronda F funciona con y sin ella (ver «El dueño»).

> **Desde 2026-07-18 el CI aplica las migraciones solo** (workflow «Deploy Supabase»,
> `db push --include-all`; antes abortaba en silencio por las dos «0012» aplicadas a mano).
> Plan B si el CI no puede: pegar el fichero en **SQL Editor → Run**.

## Probar con dos cuentas

1. Cuenta A: Ajustes → Conexiones → Hogar y compartido → Crear hogar → copia el código
2. Cuenta B (otro email): misma pantalla → Unirme → código
3. Ambas: **Actualizar mi vista**
4. Deberíais ver patrimonio sumado

## Fase 2 (v3.110+)

Al pulsar **Actualizar mi vista**, el snapshot incluye también:

- gastos del mes por categoría (sin comercios)
- total de fijos + top 5 fijos por miembro

La UI del hogar muestra gasto fusionado y barras por categoría. **No hace falta otra migración SQL.**

## No confundir con las personas de Recibos (tanda 5, 31/10/2026)

Plan › Recibos › Todos › **Personas** (con quién compartes un recibo, «Te deben», «Lo descuento»)
no es el Hogar: no usa sus tablas ni su sincronización. Las personas viven dentro de los recibos
(`reparto` en `state.fixed`, viaja en `app_state`). El resumen que publica «Actualizar mi vista»
no cambia: el total de fijos sigue siendo tu parte de cada recibo, como antes.

## Modo viaje (VIAJE-01, `src/modules/19-viaje.js`)

Misma pantalla, debajo de los grupos: **«✈ Crear viaje»** (nombre, ida, vuelta y con quién). Un
viaje es un grupo de `state.shared` con `viaje:{desde,hasta,yo,pagos[],descartados[],cerrado}`;
viaja en `app_state` como el resto de grupos, sin tablas ni migración.

- **Gastos**: el banco propone los cargos de tus cuentas entre la ida y la vuelta (fuera cuotas,
  recibos, metas, traspasos e inversiones) y las devoluciones. Nada entra sin «Añadir N al viaje»;
  lo añadido guarda `bankId` y no se vuelve a proponer. Importe = lo que cobró el banco en euros;
  la divisa original (`origAmount`/`origCur`) solo se enseña.
- **Saldos / Cierre**: `viajeSaldos` en céntimos (los saldos suman 0 exacto; el céntimo suelto va a
  los primeros de la lista). Un Bizum que nombra a alguien del viaje (mismas vallas que «Te deben»,
  `debenNombre`) se propone hasta 30 días después de volver; «Es del viaje» lo apunta como pago y
  baja lo pendiente. Cerrar con saldos pendientes los deja apuntados en el viaje (no pasan a Deudas).
- **Pagos que salen de tu cuenta** (4.26.367): un cargo que nombra a alguien del viaje, o sin nombre y con el
  importe exacto de lo que le debes, se propone como pago, nunca como gasto. Lo mismo en Plan › Deudas
  (`deudaPropuestas`). Nada se apunta sin el toque, y se puede deshacer. Si dos móviles sin red ponen el mismo
  cargo en sitios distintos, no se compensa solo: sale «Sin conciliar» y se elige (`pagoDec|` y `pagoRes|` en
  `reciboNo`, fuera de su tope de 400).
- **Sin tocar cifras de la app**: los gastos del viaje siguen contando entero en Gastos y el Bizum
  sigue siendo ingreso. Contar solo «tu parte» y sacar el Bizum de ingresos es la fase 2, con
  revisión de dinero.
