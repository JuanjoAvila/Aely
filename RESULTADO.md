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

## Registro local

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

8. Manifiesto de App y comprobación de las dos categorías, doce tipos y ausencia de seguimiento. Se limita la retención del registro local y se descartan sus marcas al perder permiso. Validación con plistlib, XML de storyboard y esquema y 68 identificadores PBX sin referencias huérfanas, EXIT 0. Archive SIN PROBAR.

## Auditoría completa de detección nativa

Líneas en a77b46f05. Los números de dos cifras identifican el prefijo del módulo de src/modules. Se incluyen accesos directos, isNativePlatform y las decisiones condicionadas por _mcNative. La web sigue con sus rutas anteriores. Safari de iPad se distingue de la app mediante getPlatform.

| Fuente y línea | Android | iOS nativo |
|---|---|---|
| shell.html 47 | Marca el arranque nativo | Misma marca |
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
| 02 2390 | Coordina setEdgeBackEnabled | Ausente |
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
| 12 10, 15, 17 | Inicializa nativo y gesto Android | Nativo sin setEdgeBackEnabled |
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
| EmailAddress, UserID | Inicio de sesión, sincronización, recuperación y copias. El identificador de usuario también acompaña a app_events para análisis. |
| DeviceID | Identificador reutilizado en la conexión opcional de MyInvestor, guardado en el enlace. Funcionalidad. |
| PaymentInfo, OtherFinancialInfo, PurchaseHistory | IBAN, saldos, activos, ingresos, deuda, comercio y movimientos. Funcionalidad financiera y sincronización. |
| OtherUserContent, CustomerSupport | Notas, preguntas de ayuda avanzada con consentimiento y sugerencias. Funcionalidad. |
| ProductInteraction | Aperturas y pantallas de vocabulario cerrado. Análisis. |
| CrashData, PerformanceData, OtherDiagnosticData | Fallos de renderizado, tiempos de sincronización, errores y estados de sesión saneados. Operación y análisis de fiabilidad. |

La oposición al diagnóstico se comprueba en el cliente. app_events guarda user_id aunque email sea nulo. La política indica que la CSP bloquea Sentry. La clasificación de errores no depende de que Sentry esté activo. El CSV se procesa en el dispositivo y la biometría la resuelve el sistema. La app solo recibe el resultado. No hay lectura de notificaciones de otras apps en iOS. Antes de publicar, alinear la ficha y la política con el identificador de MyInvestor, la ayuda y los proveedores efectivamente habilitados.

### Actualizaciones y cifrado

La [regla 2.5.2](https://developer.apple.com/app-store/review/guidelines/#software-requirements) restringe la descarga, instalación o ejecución de código que añada o cambie funciones. La mera vinculación del pod no demuestra ese comportamiento. capacitor.config.json desactiva autoUpdate y deja las URL vacías, 12-boot.js corta restauración y chequeo en iOS y la UI bloquea el canal. El plugin conserva métodos invocables. Para distribución conviene retirarlo del artefacto iOS si no se usa o verificar también en Release que ninguna ruta, estado persistido o configuración remota active código descargado. No se garantiza la aceptación de Apple. No se ha cambiado el OTA.

Se omite ITSAppUsesNonExemptEncryption según el encargo. [Apple distingue el cifrado del sistema](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations) de las implementaciones incorporadas y pide [evaluar el producto final](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption). HTTPS del sistema, LocalAuthentication y la protección de ficheros por iOS no bastan para clasificar el paquete entero. Hay SHA-256 en JS para integridad y el pod incluye CryptoKit, CommonCrypto y código RSA sobre BigInt. Que el OTA no se ejecute no demuestra que esas implementaciones hayan desaparecido del binario. Revisar el archive con sus dependencias y territorios antes de contestar en App Store Connect. No se ha declarado exención ni se han usado cuentas de Apple.
