# Fuvy nativa · codex/ios-nativa

Base a77b46f05. Swift SIN COMPILAR en Windows. Ni publicación ni instalación.

## Evidencia previa (líneas de la base)

1. Main.storyboard:14 arranca CAPBridgeViewController de Capacitor sin registro local. Única fuente en App, AppDelegate.swift. 00:6702 busca MiCartera.
2. Info.plist sin NSFaceIDUsageDescription ni traducciones. 00:6709,6734 delegan en el puente si existe.
3. AppDelegate:8 devuelve true sin delegado. 11:3181 pide permiso al montar, 3481–3583 avisa también antes de las 10 y envía el calendario dos veces. El mes siguiente solo se envía el último día.
4. 02:567,594 piden permiso y las dos resoluciones usan el mensaje de Descargas.
5. Sin AelyHaptics en Sources. 02 y 04 buscan el plugin de vibración.
6. Falta CFBundleURLTypes. AppDelegate solo reenvía al proxy. 11:2124–2132 no escucha la llegada posterior a visible.
7. 00:452,511,3108,3122,3173,3193 rotulan Android. 10:3152,3243,3295 deciden por presencia del plugin.
8. Resources de App no incluye PrivacyInfo.xcprivacy.

## Primera serie de commits hasta cec507874

1. Puente y consumo único. Rojo ENOENT, EXIT 1. Contrato JS, baja de bankNotif sin evento, registro y target en tests/ios-nativa.test.mjs. Las implementaciones se incorporan en 2–4 y 6.
   HECHO 942a89d66, EXIT 0. NO HACE FALTA cambiar bankNotif ni la propagación de cancelación JS.
2. LocalAuthentication con código alternativo y motivo localizado. Prueba de plist roja EXIT 1, verificación de fuentes y rechazo JS. Swift SIN COMPILAR.
   HECHO 9df8efe51, EXIT 0.
3. Rojo JS en el permiso en frío, EXIT 1. Se conserva el calendario Android y su doble envío. En iOS solo se envía tras entrar, con mes y texto neutro por fila y anticipo del día 1. El sistema es el único emisor de vísperas. Las otras alertas se separan por prefijo. Cola hasta completar cada sustitución. Al salir se vacía. Registro de solicitudes aceptadas con fecha vencida y ya no pendientes, incluso si se borró el banner. iOS no acredita lectura ni entrega efectiva bajo concentración, revocación del permiso o cambios de reloj. El límite se repone al actualizar el calendario. XCTest puro y paso en simulador SIN COMPILAR.
   HECHO e29c59a99, EXIT 0 en ios-nativa y 102 casos adicionales de recibos.
4. Rojo EXIT 1, cancelar anunciaba dos éxitos. PNG y JSON en hoja con ancla, ficheros temporales protegidos y cola. Sin URI persistente porque la app receptora decide el destino. Swift SIN COMPILAR.
   HECHO 9b00c7782, EXIT 0 para las dos cancelaciones, dos éxitos y controles Android/web.
5. Core Haptics con control por capacidad, tiempos y amplitudes acotados, rampa y reinicio. usage solo diagnóstico, api es la versión mayor de iOS. SIN COMPILAR.
   HECHO 9ac0f1b9c, EXIT 0 de contrato estático y pertenencia al target.
6. Rojo EXIT 1 en confirmación tras visible. Señal retenida gotoReady antes del primer consumo. El evento no lleva el token. También cubre un toque tardío en un aviso. Sin persistir el token en disco. NO HACE FALTA cambiar bankVueltaAdmite, el puente web ni la apertura de Safari. XCTest de URL SIN COMPILAR.
   HECHO f64910dc7, EXIT 0. Se ejercitaron el efecto y los validadores reales en VM, sin banco.
7. Rojo en las cuatro filas de eventos mal etiquetadas y Atajo ausente en WebKit, EXIT 1 en ambos casos. Android de control pasó. Ajustes, bloqueo, permisos, textos y actualización separados por plataforma. En iOS no se ofrece quitar el candado sin autenticarse, ni se abre si falta el puente. El historial común no se modifica, su vista excluye instrucciones de otras plataformas. NO HACE FALTA editar el transporte OTA.
   HECHO 401b23377. EXIT 0 de ios-nativa y del e2e en seis combinaciones de WebKit. La primera pasada de test:relevant detectó dos fallos en auth-disposal y auth-disposal-fit. Se desacopló el cambio de titular del efecto de autenticación y se leyó getPlatform directamente en las cuatro escrituras de cloud. Al mutar el código mientras se editaba hubo un intento inválido de fit. Las dos repeticiones a fuente estable terminaron con EXIT 0.

8. HECHO 59fc2cdb5. Manifiesto de App y comprobación de las dos categorías, doce tipos y ausencia de seguimiento. Se limita la retención del registro local y se descartan sus marcas al perder permiso. Validación con plistlib, XML de storyboard y esquema y 68 identificadores PBX sin referencias huérfanas, EXIT 0. Archive SIN PROBAR.

## Auditoría completa de detección nativa

Líneas en a77b46f05. Los números de dos cifras identifican el prefijo del módulo de src/modules. El cotejo con las fuentes cubre 39 líneas con natPlugin() incluida la definición, diez con isNativePlatform, cinco con Plugins.MiCartera y nueve con _mcNative. Se añaden los accesos directos a la vibración y getPlatform. La web sigue con sus rutas anteriores.

| Fuente y línea | Android | iOS nativo |
|---|---|---|
| shell.html 47 | Marca el arranque nativo | Misma marca |
| 00 48 | Diseño convencional | El diseño iOS incluye Safari. Para operaciones nativas se distingue el puente con getPlatform |
| 00 452, 511 | Sentry en android | ios tanto en init como en el evento saneado |
| 00 2871 | bank-connect con plataforma app | Igual, vuelve por Safari |
| 00 3108, 3122, 3173, 3193 | Eventos, sesión, sugerencia y beta en android | ios en los cuatro |
| 00 4264 | Omite prueba HTTP del manifiesto local | Igual |
| 00 6701–6702 | Busca MiCartera | Siete métodos y listeners de Capacitor |
| 00 6706 | Ofrece biometría del sistema | Face ID, Touch ID o código |
| 00 6709 | Comprueba disponibilidad y verifica al activar | Misma secuencia, sin activar al cancelar |
| 00 6734 | Verifica para desbloquear | Rechazo conserva el candado, también si falta el plugin |
| 02 405 | Consulta notifAccess | Ausente, sin lectura |
| 02 417 | Reparación del lector TR | Sin estado de lector, no se muestra |
| 02 541 | Vista previa sin Web Share | Igual, Compartir por UIKit |
| 02 561 | PNG a Descargas, permiso y aviso | Hoja con ancla, sin pedir permiso |
| 02 589 | JSON a Descargas, permiso y aviso | Igual que PNG |
| 02 1030, 1047 | Pulsos del anillo y envío a AelyHaptics | Mismos argumentos, Core Haptics solo si se admite |
| 02 2390 | Coordina setEdgeBackEnabled | Ausente |
| 04 3527 | Consulta info().debug para el diagnóstico de recibos | Verdadero solo con DEBUG |
| 06 14 | CapacitorHttp para conexión compatible | Igual si existe |
| 06 304 | Aviso de reconexión de MyInvestor | Aviso local |
| 06 743 | Notificación de aprobación TR | Sin puente TR, no se habilita esa conexión |
| 10 80 | Instalador del botón de actualización | Sin botón |
| 10 1902 | appInfo en revisión beta | Sin revisión ni appInfo |
| 10 2727 | Buscar actualización manual | No se ofrece |
| 10 2784 | Estado del permiso del lector | Ausente |
| 10 2826 | Versión del APK | Solo versión integrada |
| 10 3152 | Sin guía de Atajo | Guía con sesión y nube |
| 10 3175 | Preferencias de lectura y permisos | Sin métodos, sección ausente |
| 10 3243 | Elegir banco del widget | Oculto |
| 10 3295 | Actualizaciones y ayuda del widget | Ocultas |
| 10 3395 | Explica canal beta | Selector y explicación ocultos, se conserva el banco de pruebas |
| 10 3499 | Ayuda del lector en Android | Sin lector, mcIsIOS ya lo excluye |
| 11 685 | beginWidgetRead al sincronizar | Sin contrato de widget |
| 11 1389 | Aviso de banco caído | Aviso local con destino |
| 11 1536 | Sesión TR caducada | Sin conexión nativa TR |
| 11 1550 | Sesión MI caducada | Aviso local con destino |
| 11 1887 | consumeBankSyncPing | Ausente |
| 11 1964 | bankNotif desde lector | Listener inerte, baja al desmontar |
| 11 2067 | Destino de APK | Descarta destinos de actualización |
| 11 2124 | consumeGoto al montar y al volver | También al recibir gotoReady |
| 11 2167 | URL para cambiar el canal | No cambia canal ni instala |
| 11 3180 | Permiso al montar y comprobación del lector | Sin petición en frío |
| 11 3214 | setNotifPrefs | Ausente |
| 11 3224 | setIngestUrl del lector | Ausente, enlace manual del Atajo |
| 11 3262 | Versión de widget | Ausente |
| 11 3317 | updateWidget | Ausente |
| 11 3481 | Sella y avisa también la víspera | Programa con sesión, no duplica la víspera por JS |
| 11 3579 | Empuja incluso bloqueado | Se omite el segundo envío |
| 11 3618 | Umbral de presupuesto | Notificación local tras entrar |
| 12 9–10, 15, 17 | Inicializa nativo y gesto Android | Nativo sin setEdgeBackEnabled |
| 12 29 | El sistema de actualización sigue activo | mcOtaApagado devuelve true, sin cambios |
| 12 67 | HTTP nativo si está | Disponible, OTA desactivado |
| 12 146 | Clave de OTA | Sin clave, sin OTA |
| 12 318, 323 | Avisos y destino de actualización | Sin origen de aviso de actualización |
| 12 377 | syncOtaState | Método ausente |
| 12 526 | appInfo e installApk | Ambos ausentes |
| 12 591 | Sin service worker en app | Igual |

El cierre de sesión añade en 11 una limpieza del calendario iOS. Los listeners extra son los de JSExport.swift, no se simula la recepción de pagos. La clase nativa de actualización no se usa como detector de iOS.

## Privacidad y distribución

El manifiesto de App está en Resources. Los dos motivos proceden del [catálogo de motivos de Apple](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitypereasons).

| Categoría | Motivo | Uso identificado |
|---|---|---|
| UserDefaults | CA92.1 | LocalAlerts conserva id, mes y fecha para esta app en el dominio estándar, sin grupo compartido. Capgo también usa preferencias internas. |
| FileTimestamp | C617.1 | CapgoUpdater.swift consulta atributos y contentModificationDateKey al limpiar ficheros de su propio contenedor. Se incluye por el código enlazado aunque el OTA esté apagado. El exportador solo escribe y elimina una copia temporal propia. |

En las fuentes revisadas no se identifica motivo de acceso directo a capacidad libre de disco, teclados o tiempo desde el arranque por la app. Revisar el informe combinado del archive y los manifiestos de los pods resueltos en Mac. Los del SDK y su firma se comprueban por separado. El manifiesto de App no suple los de terceros.

### Datos que pueden salir del dispositivo

Clasificación según [definiciones de Apple](https://developer.apple.com/app-store/app-privacy-details/) y [formato del manifiesto](https://developer.apple.com/documentation/bundleresources/describing-data-use-in-privacy-manifests). Fuentes del producto en public/privacy.html, 00-core.js (cloud, mcLogEvent, logSesion, logUso, logPerf y feedback), 06-sync-brokers.js y 08-motor-bank.js. Se consideran vinculados porque pueden asociarse a una cuenta. Sin rastreo entre apps o sitios, publicidad ni dominios de rastreo.

| Declaración | Motivo y finalidad |
|---|---|
| Name | Perfil opcional, datos sincronizados y copia diaria. ProfilePanel de 14-v4-screens.js recoge el nombre. En 00-core.js perfilSinDatosBanco conserva fullName y handle en slimForCloud y backupState. El apodo está cubierto por UserID. [Tipos de datos de Apple](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacycollecteddatatypes/nsprivacycollecteddatatype). |
| EmailAddress, UserID | Inicio de sesión, sincronización, recuperación y copias. El identificador de usuario también acompaña a app_events para análisis. |
| DeviceID | Identificador reutilizado en la conexión opcional de MyInvestor, guardado en el enlace. Funcionalidad. |
| PaymentInfo, OtherFinancialInfo, PurchaseHistory | IBAN, saldos, activos, ingresos, deuda, comercio y movimientos. Funcionalidad financiera y sincronización. |
| OtherUserContent, CustomerSupport | Notas, preguntas de ayuda avanzada con consentimiento y sugerencias. Funcionalidad. |
| ProductInteraction | Aperturas y pantallas de vocabulario cerrado. Análisis. |
| CrashData, PerformanceData, OtherDiagnosticData | Fallos de renderizado, tiempos de sincronización, errores y estados de sesión saneados. Operación y análisis de fiabilidad. |

La oposición al diagnóstico se comprueba en el cliente. app_events guarda user_id aunque email sea nulo. La política indica que la CSP bloquea Sentry. La clasificación de errores no depende de que Sentry esté activo. El CSV se procesa en el dispositivo y la biometría la resuelve el sistema. La app solo recibe el resultado. No hay lectura de notificaciones de otras apps en iOS. Antes de publicar, alinear la ficha y la política con el nombre opcional del perfil, el identificador de MyInvestor, la ayuda y los proveedores efectivamente habilitados.

### Actualizaciones y cifrado

La [regla 2.5.2](https://developer.apple.com/app-store/review/guidelines/#software-requirements) restringe la descarga, instalación o ejecución de código que añada o cambie funciones. La mera vinculación del pod no demuestra ese comportamiento. capacitor.config.json desactiva autoUpdate y deja vacías statsUrl, channelUrl y updateUrl. En iOS 12-boot.js corta restauración y chequeo y la interfaz bloquea el canal.

CapgoCapacitorUpdater conserva métodos invocables. La [regla 2.5.19](https://developer.apple.com/app-store/review/guidelines/#software-requirements) también trata las funciones ocultas, inactivas o indocumentadas. Para distribución, la opción con menos riesgo es retirar del binario iOS el actualizador que no se usa. Si se conserva, revisar en Release las preferencias persistidas, la configuración, los métodos accesibles y el tráfico, y documentar el comportamiento ante App Review. No se garantiza la aceptación de Apple. El OTA y las dependencias se han dejado intactos.

Se omite ITSAppUsesNonExemptEncryption según el encargo. [Apple distingue el cifrado del sistema](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations) de las implementaciones incorporadas y pide [evaluar el producto final](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption). HTTPS del sistema, LocalAuthentication y la protección de ficheros por iOS no bastan para clasificar el paquete entero. Hay SHA-256 en JS para integridad y el pod incluye CryptoKit, CommonCrypto y código RSA sobre BigInt. Que el OTA no se ejecute no demuestra que esas implementaciones hayan desaparecido del binario. Revisar el archive con sus dependencias y territorios antes de contestar en App Store Connect. No se ha declarado exención ni se han usado cuentas de Apple.

## Casos de rotura

| Caso | Esperado | Observado |
|---|---|---|
| Arranque sin sesión o con bloqueo | Ninguna petición de avisos al montar | VM iOS sin ensureNotifPerm ni calendario sin sesión. Android sí pide al montar. Diálogo real SIN PROBAR. |
| Permiso denegado y retirada del banner | No sellar lo denegado. No repetir lo disparado al quitarlo | Revisión de fuentes y XCTest testLedger añadido. SIN COMPILAR. Revocar descarta las marcas nativas por prudencia. |
| Sin Face ID inscrito | Admite código si lo hay, con ningún método falla sin activar | VM simula no disponible y rechazo, EXIT 0. Código real SIN PROBAR. |
| Cancelar la autenticación o perder el plugin | No abre la cartera | Rechazo comprobado en JS, EXIT 0. Sin atajo para desactivar antes de verificar en iOS. |
| Día 1, día 31, 31 de febrero, cambio de año y ambos cambios de hora | Día civil anterior a las 10, inmediata si ya toca, fecha imposible descartada | VM comprueba salto diciembre/enero y ausencia de aviso anticipado a las 8. XCTest testEve y testCivilDates SIN COMPILAR. |
| 71 recibos, duplicados y huecos ocupados | Primero los más cercanos, máximo 64 descontando otras solicitudes | XCTest testCapacity y testCivilDates SIN COMPILAR. |
| Pagado, editado o eliminado, dos envíos y salida de sesión | Sustituir solo recibos. Vaciar al salir | JS comprueba el envío único y la salida, y los tests existentes cubren pagos. Cola y sustitución del sistema SIN PROBAR. |
| Dos exportaciones seguidas y dos cancelaciones | PNG y JSON sin diálogo adicional, cancelar en silencio | Doble JS con las dos llamadas seguidas, EXIT 0 en las tres plataformas. Cola, ancla y archivos en dispositivo SIN PROBAR. |
| Banco con app cerrada, visible antes de la URL y vuelta ajena | Entrega única y marca del mismo titular | VM con sesión diferida acepta ok, canjea confirm una vez y descarta sin marca. EXIT 0. URLComponents, apertura real y proxy SIN COMPILAR. |
| Sin motor, reinicio y Release | Sin vibración ni excepción si no hay motor. Recuperar en el próximo gesto. debug falso | Contrato de fuentes EXIT 0. Sensación y ciclo de vida SIN PROBAR. |

## Integrar e instalar · instrucciones sin ejecutar

1. Partir de a77b46f05 y aplicar los commits de codex/ios-nativa en orden de ascendencia. La primera serie es 942a89d66, 9df8efe51, e29c59a99, 9b00c7782, 9ac0f1b9c, f64910dc7, 401b23377, 59fc2cdb5, 0303c0749 y cec507874. La revisión posterior es 084a70ec0, c3d8a24e8, 3de414891, d8da04fde, 61f32e5d4, 62047ead4, 4338041e5, 31742d6d3 y f2c9e9a11. No instalar una revisión intermedia.
2. En la integración, mantener el id com.micartera.app y el mínimo iOS 15. Declarar una entrada propia en scripts/beta-sources.json para el contrato web, detección, bio, seis productores de telemetría, exportaciones, diccionarios, TR, Ajustes, permisos, avisos y consumo de destinos. Conservar los alcances anteriores y añadir los lectores transitivos. El validador de scripts/beta-revisions.mjs solo admite src/, android/, supabase/ y scripts/. Antes de declarar la superficie nativa iOS hay que admitir ios/ con la misma validación de rutas, registrar Swift, plist, strings, storyboard, manifiesto y proyecto, y distinguir la entrega de binario iOS de una APK. Una beta web no entrega estas piezas. Actualizar los inventarios y sus pruebas de mutación en la integración. Sin editar esos registros aquí.
3. Ejecutar npm ci, npm run build, npm run test:syntax, node tests/i18n-keys.test.mjs, node tests/ios-nativa.test.mjs y npm run test:relevant. Comprobar el alcance contra la base completa, pues --git local mira HEAD~1. Con Playwright libre, MC_IOS_IPAD=1 y node node_modules/playwright/cli.js test --config=playwright.ios.config.mjs e2e-ios/ios-nativa.spec.mjs --workers=1.
4. En el Mac de integración, node scripts/build-www.mjs y npx -y -p @capacitor/cli@6.2.1 cap sync ios. Abrir ios/App/App.xcworkspace. Ejecutar xcodebuild test -workspace ios/App/App.xcworkspace -scheme ReceiptTests -destination "id=<UDID del simulador>" y los tres jobs de ios-build en la rama ios/** del equipo. Revisar log, capturas, manifiestos agregados, idiomas y que los métodos locales sigan tras sync. El CI de la base no valida estos commits.
5. Con datos ficticios en simulador de iPhone e iPad, comprobar la hoja de Ajustes, el alta con y sin biometría, cancelar, código y nuevo intento, idioma de Face ID, primer aviso sin aviso previo de permiso, pago y borrado. Probar micartera://bank?ok=1 y la variante msg=confirm%3A con token de pruebas, en frío y caliente, con y sin marca válida, exclusivamente contra entorno simulado.
6. Antes de instalar en iPad real revisar firma, perfil, privacidad y cifrado con el equipo. Conservar copia y binario anterior. Instalar la compilación autorizada encima con el mismo identificador. Comprobar ambas orientaciones, dos Compartir seguidos, cancelar y abrir PNG/JSON desde Archivos. Revisar ausencia de lector, widget y OTA. Probar avisos con app cerrada, banner abierto, toque a Plan, permiso revocado y restaurado, y cambios desde otro móvil tras sincronizar. Comprobar háptica en hardware con y sin motor tras bloquear, reabrir y en Release.
7. Vuelta atrás. Con esta versión aún instalada, cerrar sesión para vaciar solicitudes y desactivar antes el bloqueo desde Tu cuenta tras verificar identidad. La base no entiende el candado nativo. Reinstalar la compilación anterior autorizada sobre la misma app sin borrar datos. En código, revertir en orden inverso los commits de integración y reconstruir con sync y el mismo id. Comprobar que no quedan avisos programados ni cambios de datos o de canal.

### Declaración propuesta para beta, sin ejecutar

- Parte web de la tanda. En 00-core.js incluir mcIsIOS, natPlugin, bio, mcSentryEvent, mcInitSentry y los miembros de cloud para logEvent, logSesion, feedback y betaReport. En 01-i18n.js registrar las entradas iOS de los tres idiomas. En 02-ui-shared.js abarcar monthReportPreview, saveMonthReport y mcDownloadJsonFile. En 06-sync-brokers.js incluir TRSync.
- En 10-app-components.js incluir LockScreen, AuthPanel, SettingsPanel, useUpdates, useProdVersion y WhatsNew con sus dependencias. En 11-app-main.js incluir la suscripción a gotoReady, consumo, bloqueo del canal, permiso, limpieza de sesión, calendario y avisos de presupuesto. Verificar los lectores de mcOtaApagado sin cambiar el OTA.
- Parte iOS del binario, una vez se admita en el catálogo. Declarar los delegados y puentes, ReceiptPlan, HapticPlan, LocalAlerts, BankReturn, Info.plist y las tres traducciones, PrivacyInfo.xcprivacy, Main.storyboard y project.pbxproj. Identificar la compilación probada de iPhone y iPad por separado de la entrega web y la APK.
- En la primera ronda los cuatro procesos de beta-sources se pararon en dependencias sin vigilar de mcNativeIOS. Esa función ya no existe. No añadir el descriptor provisional que se probó en memoria en aquella ronda. En la nueva revisión se pudieron calcular las 23 revisiones siguientes sin cambiar scripts/beta-sources.json. Las doce que leen mcIsIOS detectaron su mutación. Esta comprobación específica no sustituye al inventario general.

beta-panel-veredictos, widget-banco, inc-2909-02-inicio-natural, inc-3009-nomina-anticipada, ops-0410-panel-cola, limpieza-ajustes-perfil, vibracion-ajustador, vibracion-ajustador-r2, recibos-cifra-cuadra, cartera-sin-lagazo, vibracion-r4, plan-recibos-t3, tr-login-v2, pro03-aviso-te-llega, diseno-235, remate-236, dinero-238, diseno-240, beta-243, beta-245, beta-247, beta-248, beta-267.

## Resultados históricos de Windows

La ejecución de test:relevant de la primera serie terminó en EXIT 1 en 5007,5 s. Se corrigieron y repitieron individualmente auth-disposal, auth-disposal-fit y budget-notis-deps. Seguían pendientes beta-sources y docs-frescura. Deno no estaba instalado y el runner no inició Chromium. Tras 0303c0749 la primera serie no pudo repetir WebKit por concurrencia. Esa repetición se realizó en cec507874 antes de continuar.

## Revisión local sobre cec507874

Se parte de los ocho puntos ya implementados y su corrección de presupuesto. En cec507874 se repitieron build, ios-nativa y las seis combinaciones de WebKit con un worker, EXIT 0. Swift y XCTest SIN COMPILAR en Windows.

### Punto 3 · Calendario y titular

En cec507874, 11-app-main.js solo adelantaba el día 1 del mes siguiente, confiaba en que el día viniera como número y no revisaba los permisos al volver de Ajustes. Comprobaba la sesión sin comparar el titular de la cartera. LocalAlerts retiraba todos los avisos propios en cada envío, incluidos los que no variaban.

| Prueba | Esperado y observado |
|---|---|
| Cerrar el 30 de diciembre con un recibo del día 2 guardado como texto | Rojo EXIT 1. Ahora viajan ambos meses, incluido el 2 de enero como número y la cuota de enero. El día 31 ya se usa enero como mes principal. El calendario real también excluye un pago adelantado y refleja edición y borrado. EXIT 0. |
| Sesión en recuperación, bloqueo, cartera ajena o compartida | Rojo EXIT 1 por envío ajeno y por dos umbrales de presupuesto sellados. Se usa la regla de titular de datos de la app. Sin envío al titular equivocado, sí al invitado autorizado. EXIT 0. |
| Permiso concedido en Ajustes sin cambiar datos | Rojo EXIT 1. Al volver visible, iOS reenvía el calendario. Al ocultarse y al desmontar no queda un envío pendiente desde la página. EXIT 0. |
| Sin permiso, sello del mes, respuesta tardía después de salir | El doble sin sellos no dispara la víspera en JS. Un sello válido se anota una vez en su mes. El efecto desmontado descarta la respuesta. EXIT 0. Permiso real SIN PROBAR. |
| Sustitución y disparos | Se preservan las solicitudes intactas y se retiran solo las obsoletas de recibos. iOS [reemplaza las pendientes del mismo identificador](https://developer.apple.com/documentation/usernotifications/unnotificationrequest/identifier). Tras aceptar un alta se vuelve a consultar qué sigue pendiente antes de devolver fired. XCTest de sustitución, febrero bisiesto y deduplicación por mes SIN COMPILAR. |

Pruebas locales de esta corrección con EXIT 0 en ios-nativa, budget-notis-deps, recibos-vispera-cambio-de-mes, pro03-receipt-eve-forecast y fixed-ispaidin. Las tres últimas suman 102 casos.

### Punto 2 · Cancelación de la autenticación

HECHO el seguimiento de avisos de 084a70ec0. Sobre ese commit, dos pulsaciones antes del temporizador de LockScreen produjeron tres peticiones de autenticación en la VM. Tras resolverlo, otra prueba roja detectó que bio aceptaba una respuesta negativa resuelta por un puente defectuoso. Ambas con EXIT 1. En iOS una pulsación anula el temporizador, se ignoran pulsaciones mientras se evalúa la anterior y se exige ok verdadero tanto al activar como al entrar. Android y WebAuthn mantienen sus criterios.

EXIT 0 en ios-nativa, no-lock-icons, build y WebKit con un worker, 9/9. Las tres vistas dejaron la navegación desmontada tras cancelar, sin enviar calendario ni pedir permiso. Con un nuevo toque y confirmación volvió la navegación y se envió el calendario. Son dobles de Capacitor. LocalAuthentication SIN COMPILAR.

HECHO c3d8a24e8. auth-disposal y auth-disposal-fit también terminaron con EXIT 0.

### Punto 4 · Compartir

En c3d8a24e8, sin el plugin en iOS, el PNG y el JSON anunciaban éxito por la ruta web. Rojo EXIT 1. También se reconocía como fallo una [cancelación explícita de Cocoa](https://developer.apple.com/documentation/foundation/nsusercancellederror-swift.var). Se distingue del error de escritura o envío, se espera al cierre de la primera hoja y se devuelve uri nula porque el destino final no es una ruta de la app.

EXIT 0 en build e ios-nativa. El recorrido de exportación en WebKit pasó 3/3 con un worker. Desde Ajustes se abrieron la vista previa y la confirmación, se decodificó un PNG y se leyó un JSON de esquema 1. Al simular la cancelación en ambas operaciones no apareció éxito ni error ni se pidió permiso. La cola, el ancla en iPad y la cancelación de la extensión siguen SIN PROBAR en UIKit.

HECHO 3de414891.

### Punto 5 · Reanudar la vibración

Sobre 3de414891, ios-nativa EXIT 1. [NotificationCenter](https://developer.apple.com/documentation/foundation/notificationcenter/addobserver%28_%3Aselector%3Aname%3Aobject%3A%29?language=objc) exige un argumento en el selector. Al activarse la app el observador ya recibe la notificación y reinicia el motor. Se conserva el reinicio en [resetHandler](https://developer.apple.com/documentation/corehaptics/chhapticengine/resethandler-swift.property) y en el siguiente gesto. Un uso desconocido devuelve TOUCH como en Java. HapticPlan separa el cálculo para que XCTest compruebe los límites, los silencios, la rampa y los valores no finitos sin motor.

EXIT 0 en ios-nativa y ux16-haptics. Swift y XCTest SIN COMPILAR. El reinicio y la intensidad física siguen SIN PROBAR.

HECHO d8da04fde.

### Punto 6 · Arranque en frío

En d8da04fde, consumeGoto vacío resolvía sin objeto y un aviso podía sustituir la vuelta del banco antes del montaje. Rojo EXIT 1 en el contrato de respuesta. Se conserva en memoria el último destino de cada origen, se consume el banco primero y otra señal vacía avisa si queda un toque pendiente. Una segunda apertura de ok no borra una confirmación que espera al consumidor. La respuesta vacía es {} como en Java. NO HACE FALTA leer dos veces la URL. Esta app sin escenas devuelve true al iniciar y [UIKit llama a open una vez inicializada](https://developer.apple.com/documentation/uikit/uiapplicationdelegate/application%28_%3Aopen%3Aoptions%3A%29). Se mantiene el proxy de Capacitor.

EXIT 0 en ios-nativa, bank-confirm, bank-callback-msg, bank-callback-state y ronda-e2-nucleo. La VM ejecutó el script de back.html para ok, confirmación y errores, y el consumidor real con la sesión retrasada. Solo el titular hizo un canje, incluso al coincidir vuelta a visible y evento. Los toques abrieron Recibos y Deudas en Plan una vez cada uno en la VM. Marca de salida y Android sin cambios. XCTest con los dos órdenes de llegada SIN COMPILAR. Safari y la entrega del sistema SIN PROBAR.

HECHO 61f32e5d4.

### Punto 7 · Plataforma e historial

En 61f32e5d4 el componente Novedades aún ofrecía leer avisos y ver el widget. También prometía saldo futuro y el evento web de actualización podía emitir un aviso. Rojos EXIT 1 en la VM. Se filtra al pintar en iOS, por texto original y traducción, antes de contar las tarjetas, conservando las cuotas en inglés. No se toca el histórico. El hook de actualizaciones evita suscribirse en iOS incluso con datos de una actualización anterior. Sin cambios en 12-boot.js.

Se separan el diseño y las capacidades nativas en el detector existente mcIsIOS. Rojo EXIT 1 con un navegador que se identifica como iPhone. El modo native solo consulta Capacitor, sin heredar la caché visual. Las unidades independientes de calendario, historial y TR leen la plataforma del puente directamente. El presupuesto usa la plataforma de su calendario. Desaparece la función global mcNativeIOS de la primera ronda. Sin excepciones en los validadores ni escrituras en el catálogo, betaRevision pudo leer las 23 entradas indicadas arriba. Las 12 que dependen ahora de mcIsIOS detectaron la mutación de la propia función, EXIT 0.

EXIT 0 en ios-nativa, updates, logs-privacidad, no-lock-icons, budget-notis-deps y las 102 comprobaciones adicionales de recibos. Durante la corrección pasaron novedades-idiomas, novedades-vinnetas y el recorrido de Ajustes 6/6 con guía abierta y canal pendiente simulado. El primer build tras unificar el detector falló leyendo un objeto histórico local. Se comprobó su existencia con git cat-file y git show y se repitió el mismo build con EXIT 0.

HECHO 62047ead4.

### Punto 8 · Datos del perfil

En 62047ead4, el caso sintético de slimForCloud conserva nombre y apodo pero el manifiesto no declaraba Name. Rojo EXIT 1. Añadida la finalidad de funcionalidad, con vínculo a cuenta y sin seguimiento. EXIT 0 en ios-nativa y en la lectura independiente de los dos plist, traducciones, storyboard, esquema y 71 identificadores PBX con referencias resueltas. Trece categorías de datos y dos motivos de acceso. El archive y el informe de privacidad de Xcode siguen SIN PROBAR.

HECHO 4338041e5.

### Punto 3 · Pruebas de simulador

En 4338041e5, testCivilDates compartía id entre dos recibos distintos de marzo. Al aplicar la clave mes e id a las fechas de la prueba con un cálculo civil independiente, se obtuvieron tres fechas en vez de las cuatro esperadas, EXIT 1. Se separan los dos recibos y se mantiene el duplicado de octubre. La comprobación de las cuatro fechas pasó con EXIT 0.

Solo se ha editado el paso XCTest del job simulador. Se elige un iPad con versión compatible aunque no coincida la versión menor y se comprueba que [el resumen de Xcode](https://developer.apple.com/documentation/xcode-release-notes/xcode-16_3-release-notes) tenga casos y todos pasen. EXIT 1 y luego 0 en ios-nativa. Probadas entradas de simuladores sintéticas y resúmenes vacío, incompleto y completo. YAML y sintaxis del shell EXIT 0. Se identificaron once métodos XCTest. Swift SIN COMPILAR, job SIN PROBAR.

HECHO 31742d6d3.

### Punto 7 · Control heredado de Trade Republic

En 31742d6d3 tr-login-v2 dio EXIT 1 en once casos al montar la tarjeta sin window. Se limita la consulta de plataforma a la ayuda sin puente y se admite la ausencia de navegador también en Novedades. EXIT 0 en tr-login-v2 e ios-nativa, incluidas las ayudas para las tres plataformas y el entorno sin ventana.

También EXIT 0 en exportar-datos, ingest-atajos-ios, relevant-tests, release-notes-max, novedades-idiomas, novedades-vinnetas y widget-puente-ciclo. aislamiento-dos-usuarios devolvió EXIT 0 indicando que omitía la prueba porque Docker no estaba en marcha. Se considera SIN PROBAR.

HECHO f2c9e9a11. Repetidos build, test:syntax, i18n-keys e ios-nativa con EXIT 0.

### Punto 7 · Mantener la versión aprobada de la navegación

En f2c9e9a11 el plan completo de npm run test:relevant dio EXIT 1 en 13.583,4 s. Se midieron 402 etapas. Fallaron cuatro apartados.

- auth-disposal-fit detectó que el modo native de mcIsIOS cambiaba la identidad aprobada de la navegación. Se restaura íntegra la función visual de a77b46f05. El bloqueo usa bio.nativeIOS y las demás operaciones consultan la plataforma de Capacitor en su punto de entrada. Safari conserva los gestos y la ruta web.
- En beta-sources pasó 1/4. Los procesos 2/4, 3/4 y 4/4 agotaron 2.400 s cada uno. El mensaje de dos segundos de paso-con-plazo es el caso sintético de su propia prueba, que pasó.
- docs-frescura exige publicar una versión después de modificar seis módulos. VERSION, notas y CHANGELOG quedan reservados al equipo.
- presupuesto-rendimiento dio 628.128 B gzip con la reserva del publicador, 416 B por encima del máximo de 627.712 B.

No se ejecutó el bloque automático de Playwright por los fallos anteriores. El runner indicó que Deno no está instalado. No se modificaron pruebas heredadas, registros ni límites.

Con el detector visual restaurado, EXIT 0 en auth-disposal-fit, auth-disposal, ios-nativa, tr-login-v2, logs-privacidad, no-lock-icons, updates, budget-notis-deps, recibos-vispera-cambio-de-mes, pro03-receipt-eve-forecast y fixed-ispaidin. Las tres últimas suman 102 comprobaciones. Se verificó que el ejecutable Git de Windows invocado directamente y su lanzador devuelven la misma versión, auxiliares y cuatro objetos de prueba idénticos. Para reducir tiempo de creación de procesos se dio preferencia al ejecutable directo en el PATH de estos comandos.

### Punto 3 · Destino al tocar un aviso

El calendario identifica la ficha por su id y Plan busca la fila que devuelve `planChargesMonth` con el prefijo `fixed_`. La prueba con el cálculo real y el listener dio EXIT 1 al recibir `r` en lugar de `fixed_r`. Se traduce el id al recibir el aviso en iOS. Android conserva el id original y las cuotas siguen abriendo Deudas. EXIT 0 en ios-nativa, recibos-vispera-cambio-de-mes, ronda-e2-nucleo, bank-confirm, bank-callback-msg y bank-callback-state. El recorrido WebKit añade la apertura de la ficha, el pago de diciembre manteniendo enero y las dos vueltas del banco. Su ejecución se detalla en la última comprobación.

HECHO 15b8060d4. El recorrido del bundle normal pasó 28/28 con EXIT 0, siete casos por cada uno de los tres tamaños de WebKit y Chromium de control. En los cuatro se abrió la ficha al recibir la señal después de visible, quedó enero al pagar diciembre y el banco se sincronizó una sola vez por vuelta con datos simulados.

### Empaquetado de la parte web

En 15b8060d4 la prueba de peso dio EXIT 1 con 628.196 B comprimidos y reserva de publicación. La nueva comprobación de empaquetado también dio EXIT 1. Se extiende la técnica de React.createElement en scripts/minify-html.mjs a los portales, la serialización y lectura JSON y la consulta de propiedades propias. Cada llamada conserva el método vigente, el receptor y los argumentos. Si el nombre está ocupado se deja intacto. Se mantiene la configuración de esbuild, sin renombrar identificadores ni modificar el límite o los proveedores. El calendario de Android sigue calculando avisos incluso sin filas devueltas por el puente.

EXIT 0 en ios-nativa, presupuesto-rendimiento y updates. Con el mismo build y reserva se midieron 2.246.656 B minificados y 627.500 B gzip, 212 B de margen. Comprobados datos heredados, errores de parseo, instrumentación tardía y nombres locales. La repetición con MC_IOS_MINIFICADO=1 verificó que cada navegación recibió la copia minificada y terminó 28/28 con EXIT 0.

HECHO 3936a2121.

### Punto 7 · Todas las versiones de Novedades

En 3936a2121, una comprobación de las 395 versiones abrió en iOS una viñeta de la 4.16.0 que prometía apuntar pagos por Google Pay. EXIT 1. También quedaban referencias a la carpeta Descargas, la lectura de TR, el canal de pruebas y la descarga de actualizaciones. El componente contrasta el original y la traducción sin cambiar las notas. En español, inglés y catalán quedan 359 versiones con 1.007 viñetas en la vista iOS. Android y web conservan todas las viñetas en el mismo orden por versión. Se comprobó también que el ojo de Plan oculta los importes del texto programado.

El empaquetado comparte también Promise.resolve. La prueba roja dio EXIT 1. Se comprobó que la promesa nativa conserva su identidad y que sigue funcionando un objeto con método then. EXIT 0 en ios-nativa, novedades-idiomas, novedades-vinnetas, release-notes-max, tr-login-v2, updates, build, test:syntax, i18n-keys y presupuesto-rendimiento. Con la reserva sintética, 2.245.200 B minificados y 627.448 B gzip, 264 B bajo el límite. La batería de siete recorridos se repitió entera después de estos cambios. EXIT 0, 28/28 sobre el build y 28/28 sobre la copia minificada, en ambos casos con un solo worker.
