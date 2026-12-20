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
