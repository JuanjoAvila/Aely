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
7. Acción **Obtener contenido de URL**. URL: pega la que copia Aely en **Ajustes → Atajo de iPhone →
   Copiar URL del Atajo** (ya lleva tu token como `?token=`, así que no hace falta cabecera). Toca **Mostrar más**:
   - **Método**: POST.
   - (Alternativa sin token en la URL: quítale el `?token=…` y añade la cabecera `x-ingest-token` con ese valor.)
   - **Cuerpo de la solicitud**: **JSON** (no texto libre: así escapa las comillas), 4 campos Texto:
     `fuente` = `wallet` · `titulo` = Comercio · `texto` = Importe · `evento` = `ios-` + Hash.
8. Toca **OK**. Paga algo con Apple Pay y comprueba que aparece en Aely.

## De dónde saca el token quien solo tiene la PWA
**Ajustes → Atajo de iPhone → Copiar URL del Atajo** (`src/modules/10-app-components.js`, grupo
`iosshortcut`). Solo se pinta sin puente nativo (en Android la URL se le pasa al lector sin enseñarla),
en iPhone/iPad (`mcIsIOS()`; desde el 08/12 ya no sale en el Chrome de Android) y con sesión en la nube. Reutiliza el token de `ingest_tokens` o, si no hay, crea uno con
`mcRandomToken()` y lo guarda (`cloud.setIngestToken`), igual que el interruptor de Android. Copia
`mcIngestUrl(tok)` al portapapeles; no se enseña en pantalla. Lo prueba `e2e/ingest-url-pwa.spec.mjs`.
Pendiente en iPhone real: que Safari deje copiar tras esperar a la nube (se usa `ClipboardItem`
con promesa para eso; si falla, cae a `writeText`/`execCommand`).

## Límites
- Solo pagos con **Apple Pay** de tarjetas en Wallet. No cubre Bizum, recibos, transferencias ni compras online o con la tarjeta física.
- Requiere **iOS 17+**. Si el iPhone está bloqueado y el Atajo no puede ejecutarse, ese pago se pierde (no hay cola ni reintento).
- Si el servidor no responde bien (corte de la base de datos), el Atajo **no reintenta**: el servidor prueba tres veces en menos de un segundo antes de rendirse, pero si sigue caído ese pago no entra y hay que apuntarlo a mano.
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
