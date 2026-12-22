# Cómo publicar Aely (sin calvarios)

Circuito oficial desde el incidente del **2026-08-06** (WEBDEBUG colado, Pages caído,
apk.json a releases fantasma, promote encolado…). Detalle técnico en `AGENTS.md` §6.

Prioridad del dueño (4/10): cerrar primero la entrega a producción de las aprobadas vigentes; después retirar esas tandas del catálogo beta conservando arrays vacíos, notas y veredictos. No estrenar otra ronda mientras se deja lo aprobado esperando sin un bloqueo concreto. El recibo web no sustituye APK ni Edge; sus entregas se acreditan por separado.

## InicioAhora y una referencia rechazada · candidata4.26.112

La versión4.26.112 añade `inc-0910-inicio-solo-actual` al catálogo229.109 conserva rechazo, f4ff/B90/d05 y guion original como referencia de sólo lectura; queda fuera de web/pruebas vigentes. SHA histórico ausente, pin o guion distinto abortan la construcción. Los dos consumidores del motor no heredan OK antiguo; ops-0410 sigue retirado. Recientes106 conserva su expresión e identidad y Nómina el cuerpo111 de seedFlows.

Presupuesto oficial del paquete integrado PASS:1.321.606 bytes minificados/360.945 gzip/3 cargas frente a topes1.326.080/361.472/3 intactos. El A/B conserva el fallo previo y mide1.328.880/362.544→1.321.606/360.945: ahorro7.274/1.599 bytes y527 de margen gzip. Validación del candidato integrado: guardián completo57 casos/1.792 mutaciones de funciones/713 de datos PASS;131 DOM de Inicio/panel/reapertura/Tour/vacíos PASS. La continuación funcional aporta728 PASS y1 captura opcional omitida, además de92 casos previos y12 del FAB;963 PASS y1 omisión en total, con12 casos del indicador abiertos por salida inesperada del documento en Chromium local. Rendimiento13 PASS serial, sin reintentos.130 de131 etapas Node pasan; el espejo local de memoria aborta por privacidad y Deno no está instalado. No se atribuye suite local completa verde. CI de la fuente exacta y cotejo de artefactos se acreditan antes de la entrega; aceptación móvil, producción y APK nuevo requieren sus gates propios.

VERSION, package/lock y documentación describen4.26.112 del canal beta. Build genera index, notas y recibo. La entrega exige CI terminal de la fuente exacta, manifiesto/ZIP/HTML/SW/catálogo/recibo coherentes y bytes cotejados en ambos espejos. La corrección112 necesita aprobación móvil propia;109 REJECTED permanece. APK, Edge y producción se acreditan por separado.

## Los 6 pasos

1. **Trabaja en `beta`** (`git push origin refs/heads/beta:refs/heads/beta` — hay tag `beta`).
   Al subir `VERSION`, añade la versión al principio de `cabeza` y de `shown` en el test beta200 de `e2e/revisar-beta.spec.mjs`: si falta, la suite de la noche sale roja (run 50719345511, 4.26.309).
   Escribe `pruebas-beta/<VERSION>.json` con las pruebas del cambio y compruébala con `npm run beta:lista`: sin ella el push no publica (AGENTS.md §6, 22/12/2026).
2. **Él prueba en el móvil** y aprueba en Ajustes → Revisar esta beta.
3. **Promote:** `gh workflow run promote-beta.yml -f confirmar=SUBIR`  
   Desde el móvil: botón «Pasar a producción» del panel Revisar esta beta (abre el workflow).
   Al acabar deja versión + commit en el artefacto `promote-nota` (`gh run download <run> -n promote-nota`)
   y en el resumen del run: de ahí lo leen aely-ios y quien vigile producción.  
   Si Actions está caído/encolado → merge manual `beta`→`main` y dilo en el parte.  
   El promote espera al run de `deploy.yml` del SHA recién fusionado. Si su suite tarda,
   continúa esperando; si el run termina rojo, falla de inmediato. Tras el verde comprueba
   `version.json` y el sello del Service Worker de ese SHA en Pages. No relances el deploy por
   un promote aún en curso. Tras el promote: `npm run test:syntax` y revisa el diff `main` vs
   `beta` (`-X theirs` traga cosas).
4. **Supabase solo manual:** push/promote no activa backend. Si cambia Wallet/ingest, requiere autorización separada, referencia revisada y una función concreta en `supabase.yml`, `migraciones=no` por defecto. Verifica la fuente activa tras el despliegue. SQL conserva `continue-on-error`: el verde general no acredita migraciones.
5. **APK nativa (si tocó Java/Kotlin/iconos o quieres APK alineada):**
   ```bash
   # versionName = VERSION, versionCode += 1 en android/app/build.gradle
   # MICARTERA_WEBDEBUG=0 en android/local.properties
   npm run release:apk
   ```
   Eso prepara, compila, verifica firma `CN=Mi Cartera`, sube el asset a `v$VERSION` y escribe
   `public/apk.json` al URL **real**. Luego commit + push a `main` (o beta→promote) para que
   Pages sirva el manifiesto.
6. **Instala** con el checklist que imprime el script (adb push + `pm install -r`), o espera a
   que Pages actualice `apk.json` y salga el aviso en la app. Confirma Mis bancos → `vX.Y.Z`.

OTA web ≠ APK: un fix en `android/**` **no** llega por Pages.

## Puente OTA legacy `/Mi-Cartera` (2026-09-12)

Al renombrar el repo a **Aely**, GitHub Pages **no** redirige
`https://juanjoavila.github.io/Mi-Cartera/`. Los móviles con la base vieja cocida
(producción 4.18.25 y **APK ≤ 44**) pedían ahí y recibían **404**: padre, pareja y el
`OtaCheckWorker` nativo se quedaban sin canal.

Por eso existe el repo público **`JuanjoAvila/Mi-Cartera`** (distinto de Aely): solo sirve
Pages con `version.json` + `bundle.zip` + `apk.json` en esa ruta, y **releases espejo**
(`beta`, `vX.Y.Z` con el APK) porque crear el repo **mata** el redirect automático de
GitHub Releases del nombre viejo. El manifiesto apunta a assets reales en **Aely** cuando
se pueda; si no, el espejo en el puente evita el 404.

⚠ **Mientras haya una APK 44 (o anterior) en circulación, ese repo / esa ruta / esas
releases espejo no se borran.** Es tirita, no cura: la cura es APK nueva con base `/Aely/`
(desde 4.19.81 en código). En cada promote hay que actualizar el puente (mismos manifiestos
+ release `beta` espejo).
Crear o tocar repos públicos en su cuenta **se pregunta antes** (feedback del mismo día).

### ⚠ La segunda trampa: el puente MATA el redirect de las Releases

GitHub redirige el nombre viejo de un repo renombrado **solo mientras no exista otro repo con
ese nombre**. Al crear el puente, ese redirect murió y saltaron dos 404 nuevos, medidos el mismo
día:

```
github.com/JuanjoAvila/Mi-Cartera/releases/download/v4.18.22/…apk   → 404  (la APK que anuncia prod)
github.com/JuanjoAvila/Mi-Cartera/releases/download/beta/version.json → 404  (BASE_BETA del worker nativo)
```

O sea: **mientras el puente exista, es él quien manda sobre ese nombre y tiene que servir TODO lo
que servía antes** — Pages *y* Releases. Hoy sirve las cuatro puertas que usa un cliente antiguo:

| puerta | quién la pide |
|---|---|
| `/Mi-Cartera/version.json` (Pages) | el JS del bundle viejo |
| `/Mi-Cartera/bundle.zip` (Pages) | la descarga del OTA |
| `/Mi-Cartera/apk.json` (Pages) | **el aviso de APK nueva** — sin esto no hay forma de sacarles de la APK vieja |
| release `beta` del repo puente | `BASE_BETA` cocido en el `OtaCheckWorker` de la APK ≤45 |

`npm run salud` comprueba las cuatro en cada vuelta, y también que el `url` del `version.json` y
del `apk.json` de producción **respondan**, no solo que existan. Antes solo se miraba el número de
versión, y por eso el 404 vivió sin que saltara nada.

### Cómo se apaga el puente (el único camino)

1. Arreglar los bloqueos de promote y promocionar a `main`.
2. Compilar la **APK nueva desde `main`** (base `/Aely/`, ya en código desde 4.19.81) y publicarla
   como release **de Aely**.
3. Apuntar a esa release los **dos** `apk.json`: el de Aely y el del puente.
4. Que los **tres** móviles la instalen. Los de la familia se enteran **por el puente**: es el
   vehículo que entrega su propio reemplazo.
5. Comprobar por telemetría que no queda ningún `versionCode ≤ 45` vivo.
6. **Entonces** borrar el repo puente. El redirect de Releases vuelve solo, y la ruta vieja de
   Pages ya no la pide nadie. Y con él se borra el bloque «Puente» de `scripts/salud.mjs`.

No se puede saltar ningún paso, y el orden importa: borrar antes del 5 deja a alguien incomunicado
sin forma de avisarle.

## Qué NUNCA hacer

| Trampa | Por qué duele |
|--------|----------------|
| `MICARTERA_WEBDEBUG=1` al publicar | Socket de depuración en la APK real (barra rara bajo la cámara, 2026-08-06). `assembleRelease` y `release:apk` **abortan**. |
| `git add -A` / meter `tools/movil/_*.png` | Ruido y capturas en el repo público. |
| Escribir `apk.json` apuntando a un release que aún no existe | La familia pulsa actualizar y descarga 404 / nada. |
| Instalar `app-debug.apk` / `.debug` “sobre” la real | Es **otra app** (`com.micartera.app.debug`). No actualiza la de producción. |
| Copiar `public/` → `www/` a mano | Bundle con `APP_VERSION:"dev"` → ese móvil **nunca** vuelve a actualizar (2026-07-25). Usa `apk:prep` / `release:apk`. |
| Push a `main` de algo que él nota, sin beta | Padre y pareja hacen de banco de pruebas. |
| `git push origin beta` a secas | Ambiguo (rama + tag). Usa `refs/heads/beta`. |

## Si GitHub Actions / Pages están caídos

- Repo y release APK **sí** se pueden dejar listos (`release:apk` + commit).
- `version.json` / `apk.json` **live** no cambian hasta que Pages recupere.
- Reintenta `gh workflow run deploy.yml --ref main` con paciencia (backoff), no spamees.
- Parte claro: «APK en GitHub OK; OTA pendiente de outage».
- Desde el móvil / viaje: checklist lista en
  [`docs/briefs/brief-crucero-verificar-pages.md`](briefs/brief-crucero-verificar-pages.md).

## Comandos útiles

```bash
npm run salud          # qué dice el repo vs qué sirve Pages ahora
npm run release:apk    # APK de producción de punta a punta
npm run apk:prep       # solo prep (también exige WEBDEBUG off)
gh run list --workflow="Deploy a GitHub Pages" --limit 3
```

## Operación: alerta de caída

`uptime.yml` corre a los minutos 7, 22, 37 y 52, y también a mano. Comprueba que la página publicada responda 200 con el título de la app, que el REST de Supabase responda y que `help-assistant` conteste a un OPTIONS sin error de servidor; no llama a ingest ni a los bancos.
La URL es la variable `SUPABASE_URL` y, si no está, `SUPABASE_PROJECT_REF` (la de `supabase.yml`). La clave anon es el secreto `SUPABASE_ANON_KEY`: no va en el repo, y no se usa ni el token de gestión ni la contraseña de la base.
Si la misma comprobación falla dos veces seguidas, abre un issue «Caída: …» con la etiqueta `uptime` o comenta el que ya esté abierto; cuando vuelve, lo cierra. El issue no lleva datos de cuentas ni de movimientos.
Sin token de GitHub, `node scripts/uptime.mjs` solo imprime el resultado.
Si falta `SUPABASE_ANON_KEY` en los secretos del repo, el job sale en rojo y no abre un issue: eso es configuración, no una caída.

## Firma del OTA en CI (ronda C2)

`scripts/ota-manifiesto.mjs` escribe `version.json` en `deploy.yml` y `beta.yml`. Siempre pone el `checksum` (SHA-256 del zip, lo que leen las APK hasta la 64). **Si existe el secreto de Actions `OTA_SIGNING_KEY`** (la clave privada RSA-2048 en PEM), añade `signature` (ese SHA-256 cifrado con la privada, 512 caracteres hexadecimales) y `keyId`. Sin el secreto no firma, no corta el despliegue y lo deja dicho en el log («SIN FIRMA»).

- **Corta el despliegue** si el secreto existe pero no es una clave RSA-2048 válida, o si `capacitor.config.json` lleva clave pública y la del secreto no es su pareja. Publicar sin firma creyendo que la lleva dejaría sin actualizaciones a las APK con clave.
- **Cliente (`mcOtaOpts`, `12-boot`).** La APK con clave lo dice en `appInfo().otaKeyId`. Con clave, la app manda al actualizador la `signature` y `sessionKey:"firmado"`, y **no descarga un manifiesto sin `signature`**. Sin clave (APK 64 o anterior), sigue el `checksum` en claro.
- **Antes de publicar una APK con clave pública (la 65):** el secreto tiene que existir y `version.json` de estable, de beta y del repo puente tienen que servir `signature`. Comprobarlo con `curl` justo antes. Si no, esos móviles se quedan sin actualizaciones hasta el siguiente despliegue firmado.
- **El repo puente** copia `version.json` tal cual, con `signature` incluida, y `bundle.zip` del mismo despliegue.
- **Vuelta atrás.** La firma cubre el zip, no la versión. Cada bundle compara al arrancar (`mcOtaConfirmar`) la versión con que se anunció con la que lleva sellada; si no casan, no se confirma, vuelve al bundle anterior y esa versión no se baja sola otra vez (`_otaRechazada`). Solo actúa en APK con clave. No cubre: cambiar de canal (instala a propósito en cualquier dirección) ni servir en estable un bundle de beta con su propio número.

## Checksum del OTA (4.26.243)

`deploy.yml` y `beta.yml` escriben en `version.json` el `checksum` = SHA-256 de `bundle.zip`, y la app (`mcBundleOpts` en `12-boot`) se lo pasa al actualizador, que recalcula el SHA-256 del zip descargado y lo tira si no casa. Un manifiesto sin `checksum` válido se trata como antes (manifiestos viejos y el repo puente). Por eso **el puente tiene que copiar `version.json` y `bundle.zip` JUNTOS**, del mismo despliegue: con el manifiesto nuevo y el zip viejo, el móvil ya no instala el bundle viejo con número nuevo (lo que pasaba antes), sino que falla la descarga. En estable el zip lleva `?v=<versión>` para que la caché de Pages no sirva el zip viejo con el manifiesto nuevo. Es integridad, no autenticidad: la firma queda para la APK.
