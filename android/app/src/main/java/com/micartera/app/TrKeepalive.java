package com.micartera.app;

import java.util.LinkedHashMap;
import java.util.List;

/**
 * Lógica PURA del keepalive de Trade Republic (pieza 3 de los brókers, 01/12/2026). Sin Android
 * dentro: la usa TrKeepaliveWorker y la prueba TrKeepaliveTest en la JVM.
 *
 * Diagnóstico que la motiva (app_events nov/2026): el refresh de TR da 401 cuando la sesión pasa
 * ≥1 h sin usarse; nunca cae con la app en uso. Con la app cerrada nadie llamaba a
 * /api/v1/auth/web/session, así que el tr_refresh moría solo. El worker lo llama cada ~20 min.
 *
 * El registro (tr_login / tr_refresh con su resultado y HTTP) se guarda en una cola de líneas
 * `t|kind|outcome|http` en prefs y la web lo sube a app_events al abrir. Nunca lleva cookies.
 */
final class TrKeepalive {
    private TrKeepalive() {}

    static final Object LOCK = new Object();

    /** Periodo del worker. 15 es el mínimo de Android; 20 deja margen al tope de ~1 h sin uso. */
    static final long PERIOD_MIN = 20;
    /** Si la app ya renovó la sesión hace menos de esto, el tick no hace nada (ni red ni batería). */
    static final long FRESH_MS = 12L * 60_000L;
    /** Una llamada del puente en vuelo (sync/login) hace menos de esto: no pisar su rotación. */
    static final long BUSY_MS = 3L * 60_000L;
    static final long BACKOFF_BASE_MS = 15L * 60_000L;
    static final long BACKOFF_CAP_MS = 60L * 60_000L;
    static final int LOG_CAP = 300;

    enum Decision { SKIP_OFF, SKIP_DEAD, SKIP_BUSY, SKIP_BACKOFF, SKIP_FRESH, RUN }

    static Decision decide(long now, boolean connected, boolean hasSnap, long snapAt, long deadAt,
                           long backoffUntil, long busyAt) {
        if (!connected || !hasSnap) return Decision.SKIP_OFF;
        // Tras un 401 real no se insiste cada 20 min: la sesión solo vuelve con un login nuevo,
        // y ese (o un sync bueno) borra la marca (ver onSessionAlive).
        if (deadAt > 0) return Decision.SKIP_DEAD;
        if (busyAt > 0 && now >= busyAt && now - busyAt < BUSY_MS) return Decision.SKIP_BUSY;
        if (backoffUntil > now) return Decision.SKIP_BACKOFF;
        if (snapAt > 0 && now >= snapAt && now - snapAt < FRESH_MS) return Decision.SKIP_FRESH;
        return Decision.RUN;
    }

    static final String OK = "ok", EXPIRED = "expired", WAF = "waf", NET = "net", SERVER = "server", OTHER = "other";

    /** http ≤ 0 = no hubo respuesta (red, timeout, TLS). */
    static String classify(int http) {
        if (http == 200 || http == 201 || http == 204) return OK;
        if (http == 401) return EXPIRED;
        // 202 con desafío, 403/405 del AWS WAF y 429: anti-bot. La sesión puede seguir viva.
        if (http == 202 || http == 403 || http == 405 || http == 429) return WAF;
        if (http <= 0) return NET;
        if (http >= 500) return SERVER;
        return OTHER;
    }

    /** Solo los fallos pasajeros esperan; 401 tiene su propia marca y OK lo limpia todo. */
    static boolean backsOff(String outcome) {
        return WAF.equals(outcome) || NET.equals(outcome) || SERVER.equals(outcome) || OTHER.equals(outcome);
    }

    /** 15, 30, 60, 60… min. Más allá de 1 h no tiene sentido: es lo que tarda TR en caducarla. */
    static long backoffMs(int fails) {
        if (fails <= 0) return 0;
        long ms = BACKOFF_BASE_MS;
        for (int i = 1; i < fails && ms < BACKOFF_CAP_MS; i++) ms *= 2;
        return Math.min(ms, BACKOFF_CAP_MS);
    }

    // ---- Cookies (solo nombres tr_*; los valores no salen nunca de prefs/jar) -----------------

    /** "a=1; b=2" → mapa nombre → "nombre=valor", el PRIMERO gana (RFC 6265: el path más específico va antes). */
    static LinkedHashMap<String, String> trCookies(String raw) {
        LinkedHashMap<String, String> out = new LinkedHashMap<>();
        if (raw == null) return out;
        for (String part : raw.split(";")) {
            String p = part.trim();
            int eq = p.indexOf('=');
            if (eq <= 0) continue;
            String name = p.substring(0, eq);
            if (name.startsWith("tr_")) out.putIfAbsent(name, p);
        }
        return out;
    }

    /**
     * Snapshot nuevo = el de antes con lo que TR acaba de rotar encima. Un Set-Cookie vacío o con
     * Max-Age=0 / Expires en el pasado retira la cookie. Devuelve null si no queda sesión.
     */
    static String applySetCookies(String snap, List<String> setCookies, long now) {
        LinkedHashMap<String, String> keep = trCookies(snap);
        if (setCookies != null) {
            for (String sc : setCookies) {
                if (sc == null) continue;
                String[] segs = sc.split(";");
                String first = segs[0].trim();
                int eq = first.indexOf('=');
                if (eq <= 0) continue;
                String name = first.substring(0, eq).trim();
                if (!name.startsWith("tr_")) continue;
                String value = first.substring(eq + 1).trim();
                boolean gone = value.isEmpty();
                for (int i = 1; i < segs.length && !gone; i++) {
                    String a = segs[i].trim().toLowerCase(java.util.Locale.ROOT);
                    if (a.startsWith("max-age=")) {
                        try { gone = Long.parseLong(a.substring(8).trim()) <= 0; } catch (NumberFormatException ignored) {}
                    } else if (a.startsWith("expires=") && a.contains("1970")) {
                        gone = true;
                    }
                }
                if (gone) keep.remove(name);
                else keep.put(name, name + "=" + value);
            }
        }
        if (!keep.containsKey("tr_refresh") && !keep.containsKey("tr_session")) return null;
        StringBuilder sb = new StringBuilder();
        for (String v : keep.values()) { if (sb.length() > 0) sb.append("; "); sb.append(v); }
        return sb.toString();
    }

    static String names(String snap) {
        StringBuilder sb = new StringBuilder();
        for (String n : trCookies(snap).keySet()) { if (sb.length() > 0) sb.append(","); sb.append(n); }
        return sb.toString();
    }

    /** Valor de una cookie concreta (para la cabecera x-aws-waf-token), o null. */
    static String cookieValue(String raw, String name) {
        if (raw == null) return null;
        for (String part : raw.split(";")) {
            String p = part.trim();
            if (p.startsWith(name + "=")) {
                String v = p.substring(name.length() + 1);
                return v.isEmpty() ? null : v;
            }
        }
        return null;
    }

    // ---- Cola de eventos: líneas "t|kind|outcome|http" -----------------------------------------

    static final String K_LOGIN = "tr_login", K_REFRESH = "tr_refresh";

    static String appendLog(String log, long t, String kind, String outcome, int http) {
        String line = t + "|" + kind + "|" + outcome + "|" + http;
        String all = (log == null || log.isEmpty()) ? line : log + "\n" + line;
        String[] lines = all.split("\n");
        if (lines.length <= LOG_CAP) return all;
        StringBuilder sb = new StringBuilder();
        for (int i = lines.length - LOG_CAP; i < lines.length; i++) {
            if (sb.length() > 0) sb.append("\n");
            sb.append(lines[i]);
        }
        return sb.toString();
    }

    /** Quita lo ya subido (t ≤ until). Lo que llegó después se queda para la próxima. */
    static String ackLog(String log, long until) {
        if (log == null || log.isEmpty()) return "";
        StringBuilder sb = new StringBuilder();
        for (String line : log.split("\n")) {
            long t = parseT(line);
            if (t > until) { if (sb.length() > 0) sb.append("\n"); sb.append(line); }
        }
        return sb.toString();
    }

    static long parseT(String line) {
        int bar = line == null ? -1 : line.indexOf('|');
        if (bar <= 0) return -1;
        try { return Long.parseLong(line.substring(0, bar)); } catch (NumberFormatException e) { return -1; }
    }

    /** Línea → {t, kind, outcome, http} o null si está rota. */
    static Object[] parseLine(String line) {
        if (line == null) return null;
        String[] f = line.split("\\|");
        if (f.length != 4) return null;
        try {
            return new Object[]{Long.parseLong(f[0]), f[1], f[2], Integer.parseInt(f[3])};
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Claves de prefs ("tr_bridge") que usa el keepalive. */
    static final String P_DEAD = "kaDeadAt", P_FAILS = "kaFails", P_BACKOFF = "kaBackoffUntil",
            P_BUSY = "kaBusyAt", P_LOG = "kaLog";
}
