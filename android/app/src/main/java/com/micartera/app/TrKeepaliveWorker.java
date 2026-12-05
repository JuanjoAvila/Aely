package com.micartera.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import android.webkit.WebSettings;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Mantiene viva la sesión de Trade Republic con la app CERRADA (pieza 3, 01/12/2026).
 *
 * Cada ~20 min (con red) hace lo mismo que el primer paso de TradeRepublicPlugin.sync(): un GET a
 * /api/v1/auth/web/session con las cookies de la sesión. TR rota tr_session/tr_refresh en la
 * respuesta; se guardan en el jar de la WebView Y en el snapshot de prefs, igual que hace el
 * puente, para que la app al abrir encuentre la sesión al día y no un refresh ya consumido.
 * Sin WebSocket: el fallo medido era del refresh (401 tras ≥1 h sin uso), no del WS.
 *
 * Reglas: 401 = sesión caducada de verdad → se marca y se deja de llamar hasta un login o sync
 * bueno. WAF/429/red/5xx → espera creciente (15/30/60 min) SIN marcar caducada. Nunca se escribe
 * en el log de Android ni una cookie ni un valor: solo el resultado y el HTTP, a la cola kaLog.
 */
public class TrKeepaliveWorker extends Worker {
    static final String PREFS = "tr_bridge";
    private static final String API = "https://api.traderepublic.com";
    private static final String SESSION_URL = API + "/api/v1/auth/web/session";
    private static final String APP = "https://app.traderepublic.com";

    public TrKeepaliveWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        try {
            synchronized (TrKeepalive.LOCK) { tick(ctx); }
        } catch (Throwable ignored) {
            // Sin WebView instalada o jar ilegible: no hay nada útil que hacer en este tick.
        }
        return Result.success();
    }

    static void tick(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        String snap = p.getString("cookieSnap", "");
        TrKeepalive.Decision d = TrKeepalive.decide(now, p.getBoolean("connected", false),
                snap != null && !snap.isEmpty(), p.getLong("cookieSnapAt", 0),
                p.getLong(TrKeepalive.P_DEAD, 0), p.getLong(TrKeepalive.P_BACKOFF, 0),
                p.getLong(TrKeepalive.P_BUSY, 0));
        if (d != TrKeepalive.Decision.RUN) return;

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        // Jar frío (Android tiró las cookies de sesión al matar el proceso): se re-inyecta el
        // snapshot exactamente como restoreCookies() del puente. Jar caliente: no se pisa.
        String cur = cm.getCookie(SESSION_URL);
        if (cur == null || !cur.contains("tr_refresh=")) {
            for (String part : snap.split(";")) {
                String c = part.trim();
                if (!c.isEmpty()) cm.setCookie(API, c + "; Path=/; Secure; SameSite=None");
            }
            cur = cm.getCookie(SESSION_URL);
        }
        if (cur == null || cur.isEmpty()) cur = snap;

        int http = -1;
        List<String> setCookies = new ArrayList<>();
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(SESSION_URL).openConnection();
            conn.setRequestMethod("GET");
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("Cookie", cur);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("Origin", APP);
            conn.setRequestProperty("Referer", APP + "/");
            try { conn.setRequestProperty("User-Agent", WebSettings.getDefaultUserAgent(ctx)); } catch (Throwable ignored) {}
            // Lo mismo que hace AwsWafIntegration.fetch en la web de TR: el token del WAF viaja en
            // cabecera (la cookie es de app.*, no cruza a api.*). Si no hay token, va sin él.
            String waf = TrKeepalive.cookieValue(cm.getCookie(APP), "aws-waf-token");
            if (waf != null) conn.setRequestProperty("x-aws-waf-token", waf);
            http = conn.getResponseCode();
            for (Map.Entry<String, List<String>> h : conn.getHeaderFields().entrySet()) {
                if (h.getKey() != null && "set-cookie".equalsIgnoreCase(h.getKey()) && h.getValue() != null)
                    setCookies.addAll(h.getValue());
            }
            try {
                InputStream in = http >= 400 ? conn.getErrorStream() : conn.getInputStream();
                if (in != null) { byte[] b = new byte[1024]; while (in.read(b) > 0) { /* se descarta */ } in.close(); }
            } catch (Exception ignored) {}
        } catch (Exception e) {
            http = -1;
        } finally {
            if (conn != null) conn.disconnect();
        }

        String outcome = TrKeepalive.classify(http);
        SharedPreferences.Editor ed = p.edit();
        if (TrKeepalive.OK.equals(outcome)) {
            for (String sc : setCookies) cm.setCookie(API, sc);
            String next = TrKeepalive.applySetCookies(snap, setCookies, now);
            if (next != null) {
                ed.putString("cookieSnap", next)
                  .putString("cookieSnapNames", TrKeepalive.names(next))
                  .putLong("cookieSnapAt", now);
            }
            ed.remove(TrKeepalive.P_FAILS).remove(TrKeepalive.P_BACKOFF).remove(TrKeepalive.P_DEAD);
        } else if (TrKeepalive.EXPIRED.equals(outcome)) {
            ed.putLong(TrKeepalive.P_DEAD, now).remove(TrKeepalive.P_FAILS).remove(TrKeepalive.P_BACKOFF);
        } else if (TrKeepalive.backsOff(outcome)) {
            int fails = p.getInt(TrKeepalive.P_FAILS, 0) + 1;
            ed.putInt(TrKeepalive.P_FAILS, fails).putLong(TrKeepalive.P_BACKOFF, now + TrKeepalive.backoffMs(fails));
        }
        ed.putString(TrKeepalive.P_LOG, TrKeepalive.appendLog(p.getString(TrKeepalive.P_LOG, ""), now,
                TrKeepalive.K_REFRESH, outcome, http));
        ed.commit();
        cm.flush();
    }
}
