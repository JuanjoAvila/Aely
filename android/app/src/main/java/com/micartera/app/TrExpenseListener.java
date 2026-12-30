package com.micartera.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Lector de notificaciones:
 *   1) Trade Republic → Edge Function `ingest` (apunta el gasto; parsea en servidor).
 *   2) Otros bancos (Caixa, Sabadell…) → NO parsea importe; marca ping + broadcast para
 *      que la WebView dispare `bankSync` por Open Banking (alpha22 / v3.111).
 *
 * La URL con el token NO va en el código (el repo es público): se lee de
 * BuildConfig.INGEST_URL, que app/build.gradle rellena desde local.properties
 * (clave MICARTERA_INGEST_URL) — fichero que git ignora.
 */
public class TrExpenseListener extends NotificationListenerService {

    // Paquete de Trade Republic (verificar en el móvil: Ajustes → Apps → Trade Republic).
    private static final String TR_PACKAGE = "de.traderepublic.app";
    private static final Pattern HAS_AMOUNT = Pattern.compile("\\d+[.,]\\d+");

    /** Broadcast que escucha MiCarteraPlugin para emitir el evento JS `bankNotif`. */
    public static final String ACTION_BANK_NOTIF = "com.micartera.app.BANK_NOTIF";

    // Paquetes de apps bancarias ES (IDs habituales; si falta alguno se añade sin parsear texto).
    private static final Set<String> BANK_PACKAGES = new HashSet<>(Arrays.asList(
            "es.lacaixa.mobile.android.newwapicon",   // CaixaBank
            "com.caixabank.mobile.android",
            "com.caixabank.app",
            "com.bancsabadell.android",               // Sabadell
            "com.bancsabadell.wallet",
            "com.bbva.bbvacontigo",                    // BBVA
            "es.bancosantander.android",              // Santander
            "com.ing.mobile",                         // ING
            "www.ingdirect.nativeframe",
            "com.bankinter.android",
            "com.imaginbank.app",
            "com.openbank",
            "es.unicaja.unicajamovil",
            "com.kutxabank.android",
            "es.evobanco.bancomovil",
            "com.abanca.bm.android",
            "es.ibercaja.ibercaja",
            "com.db.pbc.mibanco"
    ));

    /* GOOGLE WALLET (2026-08-06). El paquete NO está adivinado: se leyó del móvil del usuario con
       `adb shell pm list packages`. Los otros dos son variantes históricas del mismo Wallet, por si
       una actualización o un cambio de país devuelve el ID viejo; si no existen, no molestan.

       Wallet importa porque notifica TODAS las tarjetas —incluida Revolut, que aquí no tiene Open
       Banking— y porque es lo que salta al pagar con Google Pay. El gasto de 76,08 € de Splau del
       6/8 «desapareció» exactamente por no escuchar aquí: la noti estaba en el móvil, intacta. */
    private static final Set<String> WALLET_PACKAGES = new HashSet<>(Arrays.asList(
            "com.google.android.apps.walletnfcrel",   // el de su móvil, verificado
            "com.google.android.apps.wallet",
            "com.google.android.gms"
    ));

    /* El canal de las notis de PAGO de Wallet, leído del móvil con `dumpsys notification`:
       `tapandpay.transactions.low`. Filtrar por canal es mucho más fino que filtrar por texto —
       los pases de embarque, las tarjetas de fidelización y los avisos de «tarjeta añadida» van por
       canales distintos y ni se miran. Si algún día Google lo renombra, Wallet dejará de entrar y
       ESTA es la línea que hay que mirar (no habrá falsos positivos, solo silencio). */
    private static final String WALLET_CHANNEL = "tapandpay";

    /*
     * SALUD DEL LECTOR (feedback 2026-11-30: un gasto de TR no entró en el OnePlus 13). ColorOS y
     * otras capas «ahorradoras» matan este servicio y Android no siempre lo vuelve a enlazar: el
     * permiso sigue concedido, Ajustes dice «Activo» y aun así no llega nada hasta reiniciar el
     * móvil. Se apunta cuándo conectó, cuándo se cayó y cuándo oyó a TR por última vez para que
     * la web pueda avisar con datos, y no con una suposición.
     */
    static final String SALUD_PREFS = "micartera_trlistener";
    // Vive en el proceso: si el sistema mató el proceso, al reabrir la app arranca en false y
    // solo vuelve a true cuando Android enlaza el servicio de verdad. Las prefs no valen para
    // esto, porque al matar el proceso no llega `onListenerDisconnected` y dirían «conectado».
    static volatile boolean conectado = false;

    private void marca(String clave) {
        try {
            getSharedPreferences(SALUD_PREFS, MODE_PRIVATE).edit()
                    .putLong(clave, System.currentTimeMillis()).apply();
        } catch (Exception ignored) {}
    }

    /**
     * Pide a Android que vuelva a enlazar el lector si hay permiso y no está conectado. Es
     * inocuo si ya lo estaba. `requestRebind` existe desde API 24; en 23 (minSdk) no hay nada que
     * hacer salvo el aviso de la web.
     */
    static void rebindSiSordo(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || conectado || ctx == null) return;
        try {
            boolean permiso = androidx.core.app.NotificationManagerCompat
                    .getEnabledListenerPackages(ctx).contains(ctx.getPackageName());
            if (!permiso) return;
            requestRebind(new ComponentName(ctx, TrExpenseListener.class));
        } catch (Exception ignored) {}
    }

    @Override
    public void onListenerDisconnected() {
        conectado = false;
        instancia = null;
        marca("lastOff");
        // Sin esto el servicio se queda sordo hasta reiniciar: Android no lo re-enlaza solo
        // después de una desconexión, y ColorOS lo desconecta a menudo (2026-11-30).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try { requestRebind(new ComponentName(this, TrExpenseListener.class)); } catch (Exception ignored) {}
        }
        super.onListenerDisconnected();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        String pkg = sbn.getPackageName();
        if (TR_PACKAGE.equals(pkg)) {
            // Cualquier noti de TR prueba que el lector la oye, sea gasto o no: es lo que mira el
            // aviso de «no recibo tus notificaciones de TR».
            marca("lastTr");
            handleNotiGasto(sbn, "tr");
            return;
        }
        if (WALLET_PACKAGES.contains(pkg)) {
            if (esPagoDeWallet(sbn)) handleNotiGasto(sbn, "wallet");
            return;
        }
        // MyInvestor (#754): solo su compra de fondo (Cargo de <fondo> en tu cuenta); el resto lo
        // descarta el servidor. Por nombre de paquete: no hay un id verificado en su movil.
        if (esMyInvestor(pkg)) {
            handleNotiGasto(sbn, "myinvestor");
            return;
        }
        if (BANK_PACKAGES.contains(pkg)) {
            handleBankWake(pkg);
        }
    }

    /**
     * ¿Esta noti de Wallet es una compra? Se decide por el CANAL, no por el texto.
     *
     * `com.google.android.gms` está en la lista de paquetes y publica notificaciones de mil cosas;
     * sin este filtro entraría cualquiera que llevara un número con decimales. Con el canal, solo
     * pasan las de pago. Si el móvil es tan viejo que no hay canales (anterior a Android 8), se
     * prefiere no apuntar nada antes que apuntar basura.
     */
    private boolean esPagoDeWallet(StatusBarNotification sbn) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
        String canal = sbn.getNotification().getChannelId();
        return canal != null && canal.contains(WALLET_CHANNEL);
    }

    /* BARRIDO AL RECONECTAR (#754-6, bar «1801086», 04/12/2026). TR y Wallet avisaron del mismo
       pago a las 10:03 y el servidor no recibió NINGUNO (ni fila ni descarte), mientras otra compra
       entró 27 min después: el lector estaba desenchufado (ColorOS) y Android no reentrega lo que
       se publicó mientras tanto, aunque siga en la barra. Al reconectar se pasan las notis activas
       de TR/Wallet por el MISMO camino que en vivo; la huella del evento (key + postTime) es la
       misma, así que lo ya apuntado vuelve como «mismo evento nativo» y no duplica. */
    static final long BARRIDO_MS = 24L * 60 * 60 * 1000;

    static boolean barrible(String pkg, long postTime, long now) {
        if (pkg == null || postTime <= 0 || now < postTime || now - postTime >= BARRIDO_MS) return false;
        return TR_PACKAGE.equals(pkg) || WALLET_PACKAGES.contains(pkg);
    }

    /* BARRIDO AL VOLVER A LA APP (#966, mismo bar, 09/12/2026 09:30). TR y Wallet avisaron y no
       llegó nada al servidor; a las 10:01 abrió la app con las dos notis aún en la barra y tampoco.
       El barrido solo corría en `onListenerConnected`, y si Android no llega a desenlazar el lector
       (ColorOS lo congela sin desconectarlo) ese aviso no vuelve a sonar. Al volver a primer plano
       se barre también; la huella del evento hace que lo ya apuntado vuelva como duplicado. */
    static volatile TrExpenseListener instancia = null;
    static final long BARRIDO_VOLVER_MS = 60L * 1000;
    private static volatile long ultimoBarridoVolver = 0;

    static void barrerAlVolver() {
        final TrExpenseListener l = instancia;
        long now = System.currentTimeMillis();
        if (l == null || !conectado || now - ultimoBarridoVolver < BARRIDO_VOLVER_MS) return;
        ultimoBarridoVolver = now;
        new Thread(() -> { l.barrerActivas(); l.vaciarCola(); }).start();
    }

    private void barrerActivas() {
        StatusBarNotification[] activas;
        try { activas = getActiveNotifications(); } catch (Exception e) { return; }
        if (activas == null) return;
        long now = System.currentTimeMillis();
        for (StatusBarNotification sbn : activas) {
            try {
                if (sbn == null || !barrible(sbn.getPackageName(), sbn.getPostTime(), now)) continue;
                if (TR_PACKAGE.equals(sbn.getPackageName())) handleNotiGasto(sbn, "tr");
                else if (esPagoDeWallet(sbn)) handleNotiGasto(sbn, "wallet");
            } catch (Exception ignored) {}
        }
    }

    /**
     * Noti de banco tradicional: solo despierta sync OB. Sin leer importe/comercio
     * (las notis suelen ser genéricas y se rompen; PSD2 trae el movimiento real).
     */
    private void handleBankWake(String pkg) {
        android.content.SharedPreferences prefs =
                getSharedPreferences("micartera_banksync", MODE_PRIVATE);
        // Defecto ON; Ajustes → «Al detectar aviso del banco…» lo apaga vía setNotifPrefs.
        if (!prefs.getBoolean("onNotif", true)) return;

        long now = System.currentTimeMillis();
        // Debounce nativo 2 min (límite PSD2 desatendido ~4/día + no martillar al abrir la app).
        if (now - prefs.getLong("lastPing", 0) < 120000) return;
        prefs.edit()
                .putLong("lastPing", now)
                .putBoolean("pending", true)
                .putString("lastPkg", pkg != null ? pkg : "")
                .apply();

        Intent i = new Intent(ACTION_BANK_NOTIF);
        i.setPackage(getPackageName());
        sendBroadcast(i);
    }

    /**
     * Una noti que representa un gasto → `ingest`. `fuente` dice de dónde viene, porque el formato
     * cambia: Trade Republic lo mete todo en la frase («Has gastado 12,50 € en Mercadona») y Wallet
     * pone el comercio en el TÍTULO y el importe en el texto. El servidor necesita saberlo para no
     * escanear el título de Wallet buscando ruido (ahí el título es el nombre del bar).
     */
    private void handleNotiGasto(StatusBarNotification sbn, String fuente) {
        // MULTIUSUARIO (migración 0008): la URL de `ingest` con el token del usuario la guarda la
        // web en estas prefs (Ajustes → "Apuntar aquí mis gastos de TR"). Sin ella no hay a dónde
        // mandar → no hacemos nada (evita apuntar en la cuenta de otro).
        // ⚠ El fallback a BuildConfig.INGEST_URL SOLO en la APK de depuración (14/9, OPS-06): en
        // release llevaba el token del dueño y un móvil sin token propio le mandaba sus gastos a él.
        String ingestUrl = getSharedPreferences("micartera_ingest", MODE_PRIVATE).getString("url", "");
        if ((ingestUrl == null || ingestUrl.isEmpty()) && BuildConfig.DEBUG) ingestUrl = BuildConfig.INGEST_URL;
        if (ingestUrl == null || ingestUrl.isEmpty()) return;
        final String INGEST_URL = ingestUrl;

        CharSequence titleCs = sbn.getNotification().extras.getCharSequence("android.title");
        CharSequence textCs = sbn.getNotification().extras.getCharSequence("android.text");
        CharSequence bigCs = sbn.getNotification().extras.getCharSequence("android.bigText");
        final String title = titleCs != null ? titleCs.toString() : "";
        // Solo notificaciones con pinta de movimiento (mencionan un importe). Si el importe no viene
        // en `android.text`, en TR se mira bigText y, con verbo de compra, el título (ver textoConImporte).
        final String text = textoConImporte(fuente, textCs != null ? textCs.toString() : "",
                bigCs != null ? bigCs.toString() : "", title);
        if (text.isEmpty()) return;

        long now = System.currentTimeMillis();

        /* Identidad del EVENTO, no de sus datos financieros. Android conserva key/postTime al
           reentregar una notificación activa; dos compras reales conservan ids distintos aunque
           coincidan importe y comercio. El SHA evita mandar al servidor package/key/texto. */
        final long postedAt = sbn.getPostTime() > 0 ? sbn.getPostTime() : now;
        String nativeKey = sbn.getKey();
        // `getKey()` existe desde API 21, pero el fallback deja identidad estable en fabricantes
        // que devuelvan vacío: package + id + tag son los campos con los que Android casa updates.
        if (nativeKey == null || nativeKey.isEmpty()) {
            nativeKey = sbn.getPackageName() + "|" + sbn.getId() + "|" + String.valueOf(sbn.getTag());
        }
        final String evento = stableEventId(fuente, sbn.getPackageName(), nativeKey, postedAt);

        // Dos compras con el mismo texto son eventos distintos; A debe seguir recordado tras B.
        // El monitor del helper cubre también la lectura y apply entre instancias del listener.
        final android.content.SharedPreferences dd =
                getSharedPreferences("micartera_ingest_dedupe", MODE_PRIVATE);
        if (!NativeEventDebounce.admit(evento, now, new NativeEventDebounce.Store() {
            private final Set<String> eventKeys = new HashSet<>();

            public Map<String, Long> read() {
                Map<String, Long> accepted = new HashMap<>();
                for (Map.Entry<String, ?> entry : dd.getAll().entrySet()) {
                    String key = entry.getKey();
                    if (key == null || !key.startsWith("event_")) continue;
                    eventKeys.add(key);
                    if (entry.getValue() instanceof Long) {
                        accepted.put(key.substring(6), (Long) entry.getValue());
                    }
                }
                return accepted;
            }

            public void write(Map<String, Long> accepted) {
                android.content.SharedPreferences.Editor edit = dd.edit();
                // Solo esta familia de claves: sig/ts antiguos no identifican un evento.
                for (String key : eventKeys) edit.remove(key);
                for (Map.Entry<String, Long> entry : accepted.entrySet()) {
                    edit.putLong("event_" + entry.getKey(), entry.getValue());
                }
                edit.apply();
            }
        })) return;

        new Thread(() -> {
            String body;
            try {
                /* `postTime`, no el reloj de este hilo: Android puede reentregar una notificación
                   antigua al reconectar el listener. Sellarla otra vez con «ahora» convirtió el
                   mismo pago de las 14:24 en otro de las 14:59. */
                body = new JSONObject()
                        .put("texto", text)
                        .put("titulo", title)
                        .put("fuente", fuente)
                        .put("fecha", String.valueOf(postedAt))
                        .put("evento", evento)
                        .toString();
            } catch (Exception e) {
                return;   // JSONObject.put solo lanza con claves nulas; aquí no puede pasar.
            }
            if (postIngest(INGEST_URL, body) == REINTENTAR) encolar(INGEST_URL, body);
            vaciarCola();
        }).start();
    }

    /**
     * Verbo de compra con tarjeta: sin él, un importe fuera de text (bigText o título) no basta
     * (devoluciones, cotizaciones, saldos, alertas, órdenes…). Alineado con COMPRA_TARJETA de
     * supabase/functions/_shared/ingest_logic.ts, más catalán «vas pagar/gastar» y «spent» suelto.
     */
    private static final Pattern VERBO_COMPRA = Pattern.compile(
            "(?iu)\\b(gastaste|pagaste|spent|has\\s+gastado|has\\s+pagado"
            + "|pago\\s+con\\s+tarjeta|compra\\s+con\\s+tarjeta|you\\s+paid"
            + "|has\\s+gastat|has\\s+pagat|vas\\s+pagar|vas\\s+gastar)\\b");

    /** Con verbo de compra; el espacio duro (U+00A0) y el estrecho (U+202F) cuentan como espacio. */
    static boolean conVerboCompra(String s) {
        if (s == null || s.isEmpty()) return false;
        return VERBO_COMPRA.matcher(s.replace('\u00A0', ' ').replace('\u202F', ' ')).find();
    }

    private static boolean conImporte(String s) {
        return s != null && !s.isEmpty() && (s.contains("€") || HAS_AMOUNT.matcher(s).find());
    }

    /** Compat: el camino de Trade Republic. */
    static String textoConImporte(String text, String bigText, String title) {
        return textoConImporte("tr", text, bigText, title);
    }

    /**
     * El `texto` que se manda a `ingest`, o "" si la noti no parece un movimiento.
     *  · text con importe → text, igual que siempre (TR y Wallet).
     *  · Wallet sin importe en text → "" (sin cambios: su título es el comercio).
     *  · TR: NUNCA se sustituye text. Se le suma bigText (solo bigText si ya contiene a text), para
     *    que el servidor siga viendo el ruido de text («alerta de precio», «orden ejecutada»…).
     *  · TR con el importe solo en bigText: únicamente si text+bigText trae verbo de compra; si no,
     *    devoluciones, cotizaciones o saldos saldrían como gasto por defecto en el servidor.
     *  · TR con el importe solo en el título: únicamente si el título trae verbo de compra; entonces
     *    se añade AL FINAL (el servidor saca importe y comercio del texto) y el título sigue igual.
     */
    static String textoConImporte(String fuente, String text, String bigText, String title) {
        text = text != null ? text : "";
        bigText = bigText != null ? bigText : "";
        if (conImporte(text)) return text;
        if (!"tr".equals(fuente)) return "";
        String cuerpo = bigText.isEmpty() ? text
                : (text.isEmpty() || bigText.contains(text)) ? bigText : (text + " " + bigText);
        if (conImporte(bigText)) return conVerboCompra(cuerpo) ? cuerpo.trim() : "";
        if (conImporte(title) && conVerboCompra(title)) return (cuerpo + " " + title).trim();
        return "";
    }

    static boolean esMyInvestor(String pkg) {
        return pkg != null && pkg.toLowerCase(Locale.ROOT).contains("myinvestor");
    }

    /** Huella estable y opaca. Si SHA-256 no existiera, se omite: nunca se usa un hash débil. */
    static String stableEventId(String fuente, String pkg, String key, long postedAt) {
        try {
            String raw = String.valueOf(fuente) + "\n" + String.valueOf(pkg) + "\n" +
                    String.valueOf(key) + "\n" + postedAt;
            byte[] dig = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder out = new StringBuilder("v1_");
            for (byte b : dig) out.append(String.format(Locale.ROOT, "%02x", b & 0xff));
            return out.toString();
        } catch (Exception ignored) {
            return "";
        }
    }

    // ---- Envío + COLA DE REINTENTOS -------------------------------------------------------
    // Hasta ahora un fallo de red se tragaba con `catch (Exception ignored)` y ahí moría el gasto:
    // sin fila, sin aviso y sin error en el panel, porque el error pasaba en el móvil y nunca
    // llegaba a contarse. Es la explicación de un gasto suelto que no entra y que no se puede
    // diagnosticar después (el de Splau, 2026-08-06): dentro de un centro comercial la cobertura
    // va y viene justo cuando llega la noti del pago. Ahora lo que no sale se guarda y se
    // reintenta en la siguiente noti y al reconectar el lector.

    private static final int OK = 0;
    private static final int REINTENTAR = 1;   // red caída, timeout, 5xx, 429 → vuelve a intentarse
    private static final int DESCARTAR = 2;    // 4xx de verdad (token inválido…): reintentar no arregla nada

    /** Prefs de la cola. Una sola clave con un JSONArray: son pocos elementos y raros. */
    private static final String COLA_PREFS = "micartera_ingest_cola";
    private static final int COLA_MAX = 30;
    private static final long COLA_TTL = 7L * 24 * 60 * 60 * 1000;   // una semana

    /* De uno en uno: Trade Republic y Wallet avisan a la vez de la misma compra, y con dos envíos en vuelo no se
       sabe qué pagos lleva el total que contesta cada uno. El widget decía 120 € por 130 € (29/12/2026). Por orden
       de llegada, para que un pago nuevo no espere a la cola entera. */
    private static final java.util.concurrent.locks.ReentrantLock FILA = new java.util.concurrent.locks.ReentrantLock(true);

    private int postIngest(String ingestUrl, String body) {
        FILA.lock();
        try { return enviar(ingestUrl, body); }
        finally { FILA.unlock(); }
    }

    private int enviar(String ingestUrl, String body) {
        HttpURLConnection conn = null;
        long widgetTicket = MiCarteraWidget.beginIngest(this);
        try {
            // EL TOKEN VIAJA EN CABECERA, NO EN LA URL (seguridad, 2026-07-25). Un `?token=…`
            // acaba en sitios donde no debería: logs de acceso del proxy, historial de
            // peticiones, trazas de error, cabeceras Referer. Es la única credencial que
            // protege la función que apunta gastos en tu cuenta, así que fuera del query
            // string. La Edge Function ya aceptaba `x-ingest-token` desde el principio, de
            // modo que un APK viejo con el token en la URL SIGUE FUNCIONANDO: se puede
            // desplegar sin coordinar versiones.
            String[] parts = splitIngest(ingestUrl);
            conn = (HttpURLConnection) new URL(parts[0]).openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            if (!parts[1].isEmpty()) conn.setRequestProperty("x-ingest-token", parts[1]);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(15000);
            conn.setDoOutput(true);
            conn.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
            int code = conn.getResponseCode();
            String resp = readAll(code >= 400 ? conn.getErrorStream() : conn.getInputStream());
            if (code >= 200 && code < 300) {
                if (!resp.isEmpty()) handleResponse(resp, widgetTicket, new JSONObject(body).optString("evento", ""));
                return OK;
            }
            // 429 es el freno por IP de la Edge Function y 408 un timeout: ambos pasan solos.
            if (code >= 500 || code == 429 || code == 408) return REINTENTAR;
            return DESCARTAR;
        } catch (Exception e) {
            return REINTENTAR;   // sin red, DNS caído, timeout… todo esto se cura esperando
        } finally {
            try { if (conn != null) conn.disconnect(); }
            finally { MiCarteraWidget.finishIngest(this, widgetTicket); }
        }
    }

    /** Guarda un envío fallido para más tarde. Con la URL: el token puede cambiar entre medias. */
    private void encolar(String ingestUrl, String body) {
        try {
            android.content.SharedPreferences p = getSharedPreferences(COLA_PREFS, MODE_PRIVATE);
            org.json.JSONArray cola = leerCola(p);
            cola.put(new JSONObject().put("u", ingestUrl).put("b", body).put("ts", System.currentTimeMillis()));
            // Si se desborda se tiran los MÁS VIEJOS: un gasto de hace días ya se habrá apuntado
            // a mano, el de hace un minuto no.
            while (cola.length() > COLA_MAX) cola.remove(0);
            p.edit().putString("items", cola.toString()).apply();
        } catch (Exception ignored) {}
    }

    /**
     * Reintenta lo que quedó pendiente. Se llama tras cada noti de TR y al conectar el lector
     * (que es cuando el móvil suele recuperar la red o volver de una reinstalación).
     * Lo que sigue fallando se queda en la cola; lo caducado se tira.
     */
    private void vaciarCola() {
        android.content.SharedPreferences p = getSharedPreferences(COLA_PREFS, MODE_PRIVATE);
        org.json.JSONArray cola = leerCola(p);
        if (cola.length() == 0) return;

        org.json.JSONArray quedan = new org.json.JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < cola.length(); i++) {
            JSONObject it = cola.optJSONObject(i);
            if (it == null) continue;
            String body = it.optString("b", "");
            String url = it.optString("u", "");
            if (body.isEmpty() || url.isEmpty()) continue;
            // Caducado: una semana después el gasto ya no lo arregla nadie desde aquí, y seguir
            // reintentando en cada noti es martillear al servidor para nada.
            if (now - it.optLong("ts", now) > COLA_TTL) continue;
            if (postIngest(url, body) == REINTENTAR) quedan.put(it);
        }
        if (quedan.length() == 0) p.edit().remove("items").apply();
        else p.edit().putString("items", quedan.toString()).apply();
    }

    private static org.json.JSONArray leerCola(android.content.SharedPreferences p) {
        try {
            return new org.json.JSONArray(p.getString("items", "[]"));
        } catch (Exception e) {
            return new org.json.JSONArray();
        }
    }

    /**
     * Android desconecta y reconecta este servicio por su cuenta (actualizaciones, memoria, boot).
     * Reconectar es la mejor pista de que hay red otra vez, así que es el momento de vaciar cola.
     */
    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        conectado = true;
        instancia = this;
        marca("lastOn");
        new Thread(() -> { barrerActivas(); vaciarCola(); }).start();
    }

    /**
     * Parte la URL de ingest en {URL sin el token, token}. El token se guardó dentro del query
     * string (`…/ingest?token=abc`) desde el primer día; aquí se saca para mandarlo en cabecera.
     * Conserva cualquier OTRO parámetro que hubiera, y si no hay token devuelve la URL intacta
     * (así un ajuste antiguo o una URL escrita a mano siguen valiendo).
     */
    static String[] splitIngest(String raw) {
        if (raw == null) return new String[]{"", ""};
        int q = raw.indexOf('?');
        if (q < 0) return new String[]{raw, ""};
        String token = "";
        StringBuilder rest = new StringBuilder();
        for (String kv : raw.substring(q + 1).split("&")) {
            if (kv.isEmpty()) continue;
            if (kv.startsWith("token=")) { token = kv.substring(6); continue; }
            rest.append(rest.length() == 0 ? "?" : "&").append(kv);
        }
        // El servidor lee el query con searchParams, que DECODIFICA. Al pasarlo a cabecera hay que
        // decodificar aquí para mandar el mismo valor. Los tokens por usuario son hex (mcRandomToken)
        // y decodifican a sí mismos; esto solo importa para un token legacy con caracteres raros.
        try { token = java.net.URLDecoder.decode(token, "UTF-8"); } catch (Exception ignored) {}
        return new String[]{raw.substring(0, q) + rest, token};
    }

    private static String readAll(InputStream is) {
        if (is == null) return "";
        try (InputStream in = is; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    private static String eur(double n) {
        NumberFormat nf = NumberFormat.getInstance(new Locale("es", "ES"));
        nf.setMinimumFractionDigits(2);
        nf.setMaximumFractionDigits(2);
        return nf.format(n) + " €";
    }

    private static String eur0(double n) {
        NumberFormat nf = NumberFormat.getInstance(new Locale("es", "ES"));
        nf.setMaximumFractionDigits(0);
        return nf.format(Math.round(n)) + " €";
    }

    /** Confirmación + alerta de presupuesto + widget, con lo que devuelve `ingest`. */
    private void handleResponse(String resp, long widgetTicket, String event) {
        try {
            JSONObject r = new JSONObject(resp);
            if (!r.optBoolean("ok", false)) return;
            String tipo = r.optString("tipo", "");
            if (r.optBoolean("skipped", false) || tipo.equals("ignorado")) return;   // ruido: ni noti ni widget

            double importe = r.optDouble("importe", 0);
            String comercio = r.optString("comercio", "");
            // #754-6: el nombre que él le puso a un comercio con código; ids y deep-link siguen con el código.
            String visto = r.optString("comercio_visto", comercio);
            if (r.optBoolean("possibleDup", false)) {
                /* Un alias TR/Wallet no es otro gasto confirmado ni algo que podamos borrar solos.
                   Queda fuera de las cifras y se abre en Gastos para decidir con el movimiento real. */
                String ack = r.optString("ack", comercio);
                Notif.show(this, "⚠ Posible repetido",
                        eur(importe) + " · revísalo en Gastos", Notif.idFor("dup|" + ack),
                        "exp|" + importe + "|" + comercio);
                return;
            }
            /* Id derivado del GASTO, no del reloj: si el mismo cargo se procesa dos veces (Android
               reentrega `onNotificationPosted` cuando el banco actualiza su propia noti), la
               confirmación sustituye a la anterior en vez de apilarse («las notis se duplican»,
               2026-07-26). Sigue siendo una noti por gasto distinto. */
            int id = Notif.idFor("exp|" + importe + "|" + comercio);

            // La alerta se mira ANTES de la confirmación: si es «gasto tocho», esa noti ya dice
            // importe y comercio → la "✓ Gasto apuntado" salía ADEMÁS, duplicada (feedback 2026-07-21).
            JSONObject alert = r.optJSONObject("alert");
            String alertKind = alert != null ? alert.optString("kind", "") : "";
            boolean big = alertKind.equals("big");

            // Ajuste "confirmar gastos" (punto 9): TR ya avisa del cargo, así que la confirmación
            // "✓ Gasto apuntado" es opcional (MiCartera.setNotifPrefs). Los avisos de presupuesto
            // de abajo salen SIEMPRE — esos no los da el banco.
            boolean confirm = getSharedPreferences("micartera_notifprefs", MODE_PRIVATE)
                    .getBoolean("expenseConfirm", true);
            // Punto 5: deep-link a la ficha del gasto — al tocar la noti, la web abre este gasto en Gastos.
            String gotoTok = "exp|" + importe + "|" + comercio;
            if (confirm && !big) {
                if (tipo.equals("ingreso")) {
                    Notif.show(this, "💰 Dinero recibido", "+" + eur(-importe) + " · " + visto, id, gotoTok);
                } else if (tipo.equals("gasto_nocard")) {
                    Notif.show(this, "🔄 Bizum enviado apuntado", eur(importe) + " · " + visto, id, gotoTok);
                } else {
                    Notif.show(this, "✓ Gasto apuntado", eur(importe) + " en " + visto, id, gotoTok);
                }
            }

            if (alert != null) {
                double spent = alert.optDouble("monthSpent", 0);
                double budget = alert.optDouble("budget", 0);
                if (alertKind.equals("over")) {
                    Notif.show(this, "🚨 Presupuesto superado", "Llevas " + eur0(spent) + " de " + eur0(budget) + " este mes", id + 1);
                } else if (alertKind.equals("p95")) {
                    // p95/p50 añadidos 2026-07-18 (los calcula `ingest`; con APK viejo se ignoran sin romper)
                    Notif.show(this, "🔶 ¡95% del presupuesto!", eur0(spent) + " de " + eur0(budget) + " este mes", id + 1);
                } else if (alertKind.equals("p80")) {
                    long p = budget > 0 ? Math.round(spent / budget * 100) : 0;
                    Notif.show(this, "⚠️ Ya llevas el " + p + "% del presupuesto", eur0(spent) + " de " + eur0(budget) + " este mes", id + 1);
                } else if (alertKind.equals("p50")) {
                    Notif.show(this, "🟢 Mitad del presupuesto", eur0(spent) + " de " + eur0(budget) + " este mes", id + 1);
                } else if (big) {
                    // Sustituye a la confirmación (arriba se salta): una sola noti, con su deep-link.
                    Notif.show(this, "💥 Gasto tocho apuntado", eur(importe) + " en " + visto, id + 1, gotoTok);
                }
            }

            JSONObject month = r.optJSONObject("month");
            // La APK antigua sigue leyendo month. El cálculo nuevo viaja aparte para no
            // hacerle pasar un neto de ciclo por gasto mensual (despliegues en distinto orden).
            JSONObject widget = r.optJSONObject("widget");
            if (widget != null) month = widget;
            if (month != null) {
                // Presupuesto y efectivo tienen reglas distintas: una inversión no gasta
                // presupuesto pero sí resta saldo. La Edge vieja solo mandaba `counts`.
                boolean counts = month.has("counts")
                        ? month.optInt("counts", 0) == 1
                        : tipo.startsWith("gasto");
                boolean cashCounts = month.has("cashCounts")
                        ? month.optInt("cashCounts", 0) == 1 : counts;
                long periodStart = month.optLong("periodStart", 0);
                if (periodStart == 0) {
                    // Edge anterior: la fecha del gasto permite rechazar una respuesta de otro mes.
                    try {
                        java.text.SimpleDateFormat fmt = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT);
                        fmt.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
                        periodStart = MiCarteraWidget.monthStart(fmt.parse(r.optString("fecha", "")).getTime());
                    } catch (Exception ignored) { return; }
                }
                String widgetEvent = month.optString("eventKey", "");
                // La Edge anterior no devolvía eventKey: su ACK es el ID de fila, que también
                // cubre el pull. El evento crudo carece del prefijo guardado por la Edge (FIN-05).
                if (widgetEvent.isEmpty()) widgetEvent = r.optString("ack", "");
                if (widgetEvent.isEmpty()) widgetEvent = event;
                // widget=null de un servidor nuevo declara ventana/scope no acreditados;
                // sólo la ausencia del campo identifica el servidor legacy compatible.
                if (!r.has("widget") && month.optInt("contract", 0) < WidgetPeriod.CONTRACT) {
                    long eventAt = 0;
                    try {
                        java.text.SimpleDateFormat fmt = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT);
                        fmt.setLenient(false); fmt.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
                        eventAt = fmt.parse(r.optString("fecha", "")).getTime();
                    } catch (Exception ignored) {}
                    if (MiCarteraWidget.saveLegacyPayment(this, widgetTicket, eventAt, widgetEvent,
                            month.optString("expenseKey", ""), importe, r.optString("cat", ""), cashCounts)) return;
                }
                MiCarteraWidget.saveMonth(this, widgetTicket, periodStart,
                        widgetEvent, month.optString("expenseKey", ""),
                        month.optDouble("spent", 0),
                        month.optDouble("budget", 0),
                        month.optDouble("budgetLeft", -1),   // −1 = ingest viejo, no lo manda
                        month.has("shownDelta") ? month.optDouble("shownDelta", Double.NaN) : Double.NaN,
                        month.has("againstDelta") ? month.optDouble("againstDelta", Double.NaN) : Double.NaN,
                        // Un servidor anterior no los manda: el widget vuelve a pintar `spent`.
                        month.optDouble("gastado", Double.NaN), month.optDouble("gastadoDelta", Double.NaN),
                        importe,
                        counts, cashCounts,
                        // `contract`/`periodKind` solo los manda un ingest v2 (INC-2909-01 E2).
                        month.optInt("contract", 0), month.optString("periodKind", ""), month.optString("scope", ""));
            }
        } catch (Exception ignored) {}
    }
}
