package com.micartera.app;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Lógica PURA del login nativo de DEGIRO (pieza 7 de los brókers, 01/12/2026). Sin Android dentro:
 * la usan DegiroNet/DegiroPlugin/DegiroKeepaliveWorker y la prueba DegiroAuthTest en la JVM.
 *
 * DEGIRO no tiene API oficial: es la misma que usa su web (trader.degiro.nl), como hace
 * degiro-connector. POST /login/secure/login (o /login/secure/login/totp con oneTimePassword)
 * devuelve {sessionId, status:0}; status 6 = falta el código de 2FA, 3 = clave mala, 12 = hay que
 * aprobarlo en su app. La sesión muere por inactividad (sin doc): un ping cada ~20 min la mantiene
 * y, si el usuario lo aceptó, el móvil vuelve a entrar solo con la clave y la semilla TOTP cifradas.
 * NUNCA: credenciales, semilla ni sessionId en logs ni hacia la web.
 */
final class DegiroAuth {
    private DegiroAuth() {}

    static final Object LOCK = new Object();
    static final String BASE = "https://trader.degiro.nl";
    static final String LOGIN_URL = BASE + "/login/secure/login";
    static final String TOTP_URL = BASE + "/login/secure/login/totp";
    static final String CONFIG_URL = BASE + "/login/secure/config";
    static final String PA_DEF = BASE + "/pa/secure/";

    /** Periodo del worker y «fresco»: si la app habló con DEGIRO hace menos de esto, no hace falta ping. */
    static final long PERIOD_MIN = 20;
    static final long FRESH_MS = 12L * 60_000L;
    static final long BUSY_MS = 3L * 60_000L;

    // ---- Resultado de un login -----------------------------------------------------------------

    static final String OK = "ok", TOTP = "totp", INAPP = "inapp", REJECTED = "rejected", CAPTCHA = "captcha",
            WAF = "waf", NET = "net", SERVER = "server", OTHER = "other", NO_CREDS = "no_creds", EXPIRED = "expired";

    private static final Pattern P_STATUS = Pattern.compile("\"status\"\\s*:\\s*(-?\\d+)");
    private static final Pattern RX_SID = Pattern.compile("\"sessionId\"\\s*:\\s*\"([A-Za-z0-9._-]{8,200})\"");

    /** Código de estado de DEGIRO en el cuerpo, o -1. */
    static int degiroStatus(String body) {
        if (body == null) return -1;
        Matcher m = P_STATUS.matcher(body);
        return m.find() ? Integer.parseInt(m.group(1)) : -1;
    }

    /** sessionId del cuerpo o, si no viene, de la cookie JSESSIONID. null si no hay. */
    static String sessionId(String body, java.util.List<String> setCookies) {
        if (body != null) {
            Matcher m = RX_SID.matcher(body);
            if (m.find()) return m.group(1);
        }
        if (setCookies != null) {
            for (String sc : setCookies) {
                if (sc == null) continue;
                String first = sc.split(";")[0].trim();
                if (first.startsWith("JSESSIONID=")) {
                    String v = first.substring(11);
                    if (v.matches("[A-Za-z0-9._-]{8,200}")) return v;
                }
            }
        }
        return null;
    }

    /**
     * Clasifica la respuesta del login. Solo OK deja sesión. TOTP/INAPP/REJECTED/CAPTCHA necesitan
     * al usuario: el relogin silencioso NO reintenta (insistir con una clave mala puede bloquear la
     * cuenta). WAF/NET/SERVER esperan y reintentan.
     */
    static String classifyLogin(int http, String body, String sid) {
        if (http <= 0) return NET;
        int st = degiroStatus(body);
        String low = body == null ? "" : body.toLowerCase(Locale.ROOT);
        if (http >= 200 && http < 300 && st == 0 && sid != null) return OK;
        if (st == 12 || low.contains("inapptotpneeded")) return INAPP;
        if (st == 6 || low.contains("totpneeded")) return TOTP;
        if (low.contains("captcha")) return CAPTCHA;
        if (st == 3 || low.contains("badcredentials")) return REJECTED;
        if (http == 429 || http == 403) return WAF;
        if (http >= 500) return SERVER;
        if (http >= 400) return REJECTED;
        return OTHER;
    }

    /** Lo que obliga a esperar al usuario: el worker no vuelve a probar hasta un login a mano. */
    static boolean blocks(String outcome) {
        return TOTP.equals(outcome) || INAPP.equals(outcome) || REJECTED.equals(outcome)
                || CAPTCHA.equals(outcome) || NO_CREDS.equals(outcome);
    }

    // ---- Cuerpo del login (JSON a mano: la JVM de los tests no tiene org.json) -----------------

    static String jsonStr(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') sb.append('\\').append(c);
            else if (c < 0x20) sb.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
            else sb.append(c);
        }
        return sb.append('"').toString();
    }

    static String loginBody(String user, String pass, String otp) {
        StringBuilder sb = new StringBuilder("{\"isPassCodeReset\":false,\"isRedirectToMobile\":false,");
        if (otp != null && !otp.isEmpty()) sb.append("\"oneTimePassword\":").append(jsonStr(otp)).append(',');
        sb.append("\"password\":").append(jsonStr(pass)).append(',');
        sb.append("\"queryParams\":{},");
        sb.append("\"username\":").append(jsonStr(user)).append('}');
        return sb.toString();
    }

    static String loginUrl(String otp) {
        return otp != null && !otp.isEmpty() ? TOTP_URL : LOGIN_URL;
    }

    // ---- TOTP (RFC 6238, SHA-1, 30 s, 6 cifras: lo de Google Authenticator) ---------------------

    /** Base32 (RFC 4648) sin relleno, tolera espacios y minúsculas. null si no es válida. */
    static byte[] base32(String s) {
        if (s == null) return null;
        String in = s.replace(" ", "").replace("-", "").replace("=", "").toUpperCase(Locale.ROOT);
        if (in.isEmpty()) return null;
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        int buf = 0, bits = 0;
        for (int i = 0; i < in.length(); i++) {
            int v = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(in.charAt(i));
            if (v < 0) return null;
            buf = (buf << 5) | v;
            bits += 5;
            if (bits >= 8) {
                out.write((buf >> (bits - 8)) & 0xff);
                bits -= 8;
            }
        }
        byte[] b = out.toByteArray();
        return b.length >= 10 ? b : null;
    }

    static boolean validSeed(String s) {
        return base32(s) != null;
    }

    static String totp(byte[] key, long epochMs, int digits) {
        try {
            long counter = Math.floorDiv(epochMs / 1000L, 30L);
            byte[] msg = new byte[8];
            for (int i = 7; i >= 0; i--) { msg[i] = (byte) (counter & 0xff); counter >>= 8; }
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key, "HmacSHA1"));
            byte[] h = mac.doFinal(msg);
            int o = h[h.length - 1] & 0x0f;
            int bin = ((h[o] & 0x7f) << 24) | ((h[o + 1] & 0xff) << 16) | ((h[o + 2] & 0xff) << 8) | (h[o + 3] & 0xff);
            int mod = 1;
            for (int i = 0; i < digits; i++) mod *= 10;
            return String.format(Locale.ROOT, "%0" + digits + "d", bin % mod);
        } catch (Exception e) {
            return null;
        }
    }

    static String totp(String seedB32, long epochMs) {
        byte[] k = base32(seedB32);
        return k == null ? null : totp(k, epochMs, 6);
    }

    // ---- Qué hace el worker en cada tick --------------------------------------------------------

    enum Tick { OFF, BUSY, BACKOFF, FRESH, PING, RELOGIN, DEAD }

    /**
     * @param hasSid      hay sessionId guardado
     * @param okAt        última vez que DEGIRO contestó bien (ping, login o cartera)
     * @param deadAt      >0 si la sesión murió (401) y no ha vuelto
     * @param canRelogin  hay clave guardada (opt-in) y no está bloqueada por TOTP/clave mala/captcha
     */
    static Tick tick(long now, boolean connected, boolean hasSid, long okAt, long deadAt,
                     long backoffUntil, long busyAt, boolean canRelogin) {
        if (!connected) return Tick.OFF;
        if (busyAt > 0 && now >= busyAt && now - busyAt < BUSY_MS) return Tick.BUSY;
        if (backoffUntil > now) return Tick.BACKOFF;
        if (deadAt > 0 || !hasSid) return canRelogin ? Tick.RELOGIN : Tick.DEAD;
        if (okAt > 0 && now >= okAt && now - okAt < FRESH_MS) return Tick.FRESH;
        return Tick.PING;
    }

    /** Ping: 401 = muerta; el resto como TR (WAF/red/5xx esperan con 15-30-60 min). */
    static String classifyPing(int http) {
        return TrKeepalive.classify(http);
    }

    static final String K_LOGIN = "dg_login", K_PING = "dg_ping", K_RELOGIN = "dg_relogin";

    /** Claves de prefs ("dg_bridge"). */
    static final String PREFS = "dg_bridge", P_SID = "sid", P_CONNECTED = "connected", P_LOGIN_AT = "loginAt",
            P_OK_AT = "okAt", P_SYNC_AT = "syncAt", P_DEAD = "deadAt", P_FAILS = "fails", P_BACKOFF = "backoffUntil",
            P_BUSY = "busyAt", P_BLOCK = "block", P_CODE = "lastCode", P_LOG = "log", P_PA = "paUrl";

    static byte[] utf8(String s) { return s.getBytes(StandardCharsets.UTF_8); }
}
