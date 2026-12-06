# Atajos de iOS → `ingest` (pagos con Apple Pay)

**Para quién:** quien use Aely en iPhone (PWA o app) y pague con Apple Pay. En iOS no se pueden leer
las notificaciones de otras apps; esto sustituye al lector de Google Wallet de Android.
**Estado:** servidor probado (`tests/ingest-atajos-ios.test.mjs`, handler real, sin red). **SIN PROBAR
EN iPHONE REAL**: toques y formato de variables según iOS 17, pendientes de confirmar.

## Contrato (lo que entiende hoy el servidor)
- Token: cabecera `x-ingest-token` (o `?token=`). Sin token o desconocido → 403 (`ingest/index.ts:69-97`). Freno 60/min por IP → 429 (`:78-80`).
- `fuente:"wallet"` → comercio = `titulo`, importe = `texto` (`ingest/index.ts:119,159-184`, `_shared/wallet.ts:110`). El título no se escanea como ruido (`_shared/ingest_logic.ts:251`).
- Importe: número + símbolo o código, en cualquier orden y separador (`wallet.ts:54-98`). «12,50 €», «1.234,56 €», «€12.50», «EUR 12.50» valen; «12,50» sin moneda, «0,00 €» o vacío → `200 {skipped:true, error:"wallet: sin importe reconocible"}`, no se apunta (`index.ts:163`).
- Otra divisa: se convierte con los tipos de la app; sin tipo no se apunta (`index.ts:165-178`).
- `evento`: solo `[A-Za-z0-9_-]`, máx. 160 (`_shared/ingest_identity.ts:26-31`). Mismo evento otra vez → `200 {dup:true, ack}` sin fila nueva (`index.ts:132-139`). Un evento no válido cae al camino viejo, que ESCONDE una segunda compra igual el mismo día (test lo demuestra).
- `fecha`: NO mandarla; el servidor pone la hora de llegada. Una fecha ISO y el epoch en ms se leen bien (`parseFecha` en `_shared/ingest_logic.ts`; hasta 06/12 la ISO caía en 1970).
- OK → `200 {ok:true, tipo:"gasto", fecha, importe, comercio, cat, …}` (`index.ts:511`).

## Cuerpo JSON exacto que manda el Atajo
```
POST https://<PROJECT_REF>.supabase.co/functions/v1/ingest
x-ingest-token: <TU-TOKEN>
Content-Type: application/json

{"fuente":"wallet","titulo":"<Comercio>","texto":"<Importe>","evento":"ios-<hash>"}
```
`<hash>` = SHA256 de «Comercio + Importe + Fecha actual con segundos» (solo letras y números).

## Pasos en el iPhone (iOS 17 o posterior)
1. Abre **Atajos** → pestaña **Automatización** → **+** (o **Nueva automatización**).
2. Elige **Transacción**. En **Tarjetas**, marca tus tarjetas de Wallet; deja categorías y comercios en «Cualquiera».
3. Marca **Ejecutar inmediatamente** (y desactiva **Notificar al ejecutar** si no quieres aviso). Toca **Siguiente**.
4. **Nueva automatización en blanco** → **Añadir acción**.
5. Acción **Texto**: escribe `ios`, y toca para insertar las variables **Entrada del atajo → Comercio**, **Entrada del atajo → Importe** y **Fecha actual** (formato con segundos).
6. Acción **Generar hash** → tipo **SHA256**, entrada = el **Texto** del paso 5.
7. Acción **Obtener contenido de URL**. URL: la de arriba. Toca **Mostrar más**:
   - **Método**: POST.
   - **Cabeceras** → **Añadir nueva cabecera**: clave `x-ingest-token`, valor `<TU-TOKEN>`.
   - **Cuerpo de la solicitud**: **JSON** (no texto libre: así escapa las comillas), 4 campos Texto:
     `fuente` = `wallet` · `titulo` = Comercio · `texto` = Importe · `evento` = `ios-` + Hash.
8. Toca **OK**. Paga algo con Apple Pay y comprueba que aparece en Aely.

## De dónde saca el token quien solo tiene la PWA
**Hoy no puede.** La única pantalla que crea el token (Ajustes → notificaciones TR,
`src/modules/10-app-components.js:3033-3056`) devuelve `null` si no hay plugin nativo (`:3035`), y ni
siquiera en Android se enseña: se pasa directo al lector. Cambio de `src/` necesario (sin aplicar):
en ese bloque, si `!nat`, pintar una fila «Atajo de iPhone» con botón **Copiar token** que haga
`cloud.getIngestToken()` → si no hay, `mcRandomToken()` + `cloud.setIngestToken(tok)` →
`navigator.clipboard.writeText(tok)`, y otro para copiar la URL (`mcIngestUrl` sin `?token`).
Mientras tanto, solo un admin puede leerlo de `ingest_tokens` (ver `docs/SETUP-INGEST-TOKEN.md`).

## Límites
- Solo pagos con **Apple Pay** de tarjetas en Wallet. No cubre Bizum, recibos, transferencias ni compras online o con la tarjeta física.
- Requiere **iOS 17+**. Si el iPhone está bloqueado y el Atajo no puede ejecutarse, ese pago se pierde (no hay cola ni reintento).
- Si la misma compra entra también por banco (Open Banking), no hay emparejado Atajo↔banco: revisar duplicados.

## Comprobar en el primer iPhone
1. Que «Transacción» existe y se dispara sin preguntar con **Ejecutar inmediatamente**.
2. Qué texto exacto da **Importe** (¿«12,50 €»? ¿con espacio duro? ¿solo número?). Sin moneda → no entra.
3. Que **Comercio** llega con el nombre (y no vacío) en pagos en tienda y en apps.
4. Que **Generar hash** da solo hexadecimal (si no, el dedup no funciona).
5. Respuesta 200 con `ok:true` y la fila en Aely con hora correcta; repetir el Atajo a mano → `dup:true`.
6. Pago en otra divisa (si hay ocasión): entra convertido o deja rastro «sin tipo».

## Cambio de servidor propuesto (opcional, sin aplicar)
Solo si se quiere mandar `fecha` ISO desde el Atajo (`supabase/functions/ingest/index.ts:49-53`):
```diff
-  const n = parseInt(t);
-  const d = !isNaN(n) && n > 0 ? new Date(n) : new Date(t);
+  const s = String(t || "").trim();
+  const d = /^\d+$/.test(s) && Number(s) > 0 ? new Date(Number(s)) : new Date(s);
```
