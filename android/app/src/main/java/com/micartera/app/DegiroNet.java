package com.micartera.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Red y estado de la sesión de DEGIRO (pieza 7). Lo comparten DegiroPlugin (app abierta) y
 * DegiroKeepaliveWorker (app cerrada), siempre bajo DegiroAuth.LOCK para no pisarse el sessionId.
 * HTTP nativo (HttpURLConnection): el fetch del WebView no puede por CORS.
 * El sessionId vive en prefs privadas y solo viaja a trader.degiro.nl (se comprueba cada URL).
 */
final class DegiroNet {
    private DegiroNet() {}

    static final String UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

    static final class Resp {
        int http;
        String body = "";
        List<String> cookies = new ArrayList<>();
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(DegiroAuth.PREFS, Context.MODE_PRIVATE);
    }

    static boolean ownUrl(String u) {
        return u != null && u.startsWith(DegiroAuth.BASE + "/") && u.indexOf('@') < 0;
    }

    static Resp http(String method, String url, String body, String sid) {
        Resp r = new Resp();
        if (!ownUrl(url)) { r.http = 0; return r; }
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setRequestMethod(method);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(25000);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("Origin", DegiroAuth.BASE);
            c.setRequestProperty("Referer", DegiroAuth.BASE + "/login/");
            if (sid != null) c.setRequestProperty("Cookie", "JSESSIONID=" + sid);
            if (body != null) {
                byte[] out = DegiroAuth.utf8(body);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json;charset=UTF-8");
                try (OutputStream os = c.getOutputStream()) { os.write(out); }
                java.util.Arrays.fill(out, (byte) 0);
            }
            r.http = c.getResponseCode();
            for (Map.Entry<String, List<String>> h : c.getHeaderFields().entrySet()) {
                if (h.getKey() != null && "set-cookie".equalsIgnoreCase(h.getKey())) r.cookies.addAll(h.getValue());
            }
            InputStream in = r.http >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in != null) {
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] b = new byte[8192]; int n;
                while ((n = in.read(b)) > 0 && bo.size() < 2 * 1024 * 1024) bo.write(b, 0, n);
                in.close();
                r.body = bo.toString("UTF-8");
            }
        } catch (Exception e) {
            r.http = 0;
        } finally {
            if (c != null) c.disconnect();
        }
        return r;
    }

    static void log(Context ctx, String kind, String outcome, int http) {
        SharedPreferences p = prefs(ctx);
        p.edit().putString(DegiroAuth.P_LOG, TrKeepalive.appendLog(p.getString(DegiroAuth.P_LOG, ""),
                System.currentTimeMillis(), kind, outcome, http)).apply();
    }

    static boolean canRelogin(Context ctx) {
        return DgCredStore.saved(ctx) && prefs(ctx).getString(DegiroAuth.P_BLOCK, "").isEmpty();
    }

    private static void alive(Context ctx, long now) {
        prefs(ctx).edit().putLong(DegiroAuth.P_OK_AT, now).remove(DegiroAuth.P_DEAD).remove(DegiroAuth.P_FAILS)
                .remove(DegiroAuth.P_BACKOFF).remove(DegiroAuth.P_CODE).commit();
    }

    private static void failed(Context ctx, String outcome, long now) {
        SharedPreferences p = prefs(ctx);
        SharedPreferences.Editor e = p.edit().putString(DegiroAuth.P_CODE, outcome);
        if (DegiroAuth.EXPIRED.equals(outcome)) {
            e.putLong(DegiroAuth.P_DEAD, now).remove(DegiroAuth.P_SID);
        } else if (DegiroAuth.blocks(outcome)) {
            e.putLong(DegiroAuth.P_DEAD, now).remove(DegiroAuth.P_SID).putString(DegiroAuth.P_BLOCK, outcome);
        } else if (TrKeepalive.backsOff(outcome)) {
            int f = p.getInt(DegiroAuth.P_FAILS, 0) + 1;
            e.putInt(DegiroAuth.P_FAILS, f).putLong(DegiroAuth.P_BACKOFF, now + TrKeepalive.backoffMs(f));
        }
        e.commit();
    }

    /** Login con usuario/clave/código. OK guarda el sessionId y limpia toda marca de caída o bloqueo. */
    static String login(Context ctx, String user, String pass, String otp, String kind) {
        long now = System.currentTimeMillis();
        Resp r = http("POST", DegiroAuth.loginUrl(otp), DegiroAuth.loginBody(user, pass, otp), null);
        String sid = DegiroAuth.sessionId(r.body, r.cookies);
        String outcome = DegiroAuth.classifyLogin(r.http, r.body, sid);
        if (DegiroAuth.OK.equals(outcome)) {
            prefs(ctx).edit().putString(DegiroAuth.P_SID, sid).putBoolean(DegiroAuth.P_CONNECTED, true)
                    .putLong(DegiroAuth.P_LOGIN_AT, now).remove(DegiroAuth.P_BLOCK).commit();
            alive(ctx, now);
        } else if (DegiroAuth.K_RELOGIN.equals(kind)) {
            failed(ctx, outcome, now);
        }
        log(ctx, kind, outcome, r.http);
        return outcome;
    }

    /** Relogin silencioso con lo guardado en Keystore (y el código TOTP calculado de la semilla). */
    static String relogin(Context ctx) {
        String[] cred = DgCredStore.load(ctx);
        if (cred == null) {
            failed(ctx, DegiroAuth.NO_CREDS, System.currentTimeMillis());
            log(ctx, DegiroAuth.K_RELOGIN, DegiroAuth.NO_CREDS, 0);
            return DegiroAuth.NO_CREDS;
        }
        String otp = cred[2].isEmpty() ? null : DegiroAuth.totp(cred[2], System.currentTimeMillis());
        String out = login(ctx, cred[0], cred[1], otp, DegiroAuth.K_RELOGIN);
        cred[1] = null; cred[2] = null;
        return out;
    }

    private static String paUrl(Context ctx) {
        String u = prefs(ctx).getString(DegiroAuth.P_PA, DegiroAuth.PA_DEF);
        return ownUrl(u) ? u : DegiroAuth.PA_DEF;
    }

    /** Ping barato (datos del cliente). 401 = sesión muerta. */
    static String ping(Context ctx) {
        long now = System.currentTimeMillis();
        String sid = prefs(ctx).getString(DegiroAuth.P_SID, null);
        if (sid == null) return DegiroAuth.EXPIRED;
        Resp r = http("GET", paUrl(ctx) + "client?sessionId=" + sid, null, sid);
        String outcome = DegiroAuth.classifyPing(r.http);
        if (DegiroAuth.OK.equals(outcome)) alive(ctx, now); else failed(ctx, outcome, now);
        log(ctx, DegiroAuth.K_PING, outcome, r.http);
        return outcome;
    }

    /** Cartera: {outcome, http, update, info}. update/info son el JSON de DEGIRO tal cual (lo lee la web). */
    static String[] fetch(Context ctx) {
        long now = System.currentTimeMillis();
        String sid = prefs(ctx).getString(DegiroAuth.P_SID, null);
        if (sid == null) return new String[]{DegiroAuth.EXPIRED, "0", null, null};
        Resp cfg = http("GET", DegiroAuth.CONFIG_URL, null, sid);
        String[] bad = check(ctx, cfg, now);
        if (bad != null) return bad;
        try {
            JSONObject d = new JSONObject(cfg.body).getJSONObject("data");
            String trading = d.getString("tradingUrl"), pa = d.optString("paUrl", DegiroAuth.PA_DEF),
                    search = d.getString("productSearchUrl");
            if (!ownUrl(trading) || !ownUrl(pa) || !ownUrl(search)) return new String[]{DegiroAuth.OTHER, String.valueOf(cfg.http), null, null};
            prefs(ctx).edit().putString(DegiroAuth.P_PA, pa).apply();
            Resp cl = http("GET", pa + "client?sessionId=" + sid, null, sid);
            if ((bad = check(ctx, cl, now)) != null) return bad;
            long acc = new JSONObject(cl.body).getJSONObject("data").getLong("intAccount");
            Resp up = http("GET", trading + "v5/update/" + acc + ";jsessionid=" + sid + "?portfolio=0&totalPortfolio=0", null, sid);
            if ((bad = check(ctx, up, now)) != null) return bad;
            JSONArray ids = new JSONArray();
            JSONArray rows = new JSONObject(up.body).getJSONObject("portfolio").optJSONArray("value");
            for (int i = 0; rows != null && i < rows.length(); i++) {
                JSONObject row = rows.optJSONObject(i);
                if (row == null) continue;
                String id = row.optString("id", "");
                if (id.matches("[0-9]{1,15}")) ids.put(id);
            }
            String info = "{}";
            if (ids.length() > 0) {
                Resp pi = http("POST", search + "v5/products/info?intAccount=" + acc + "&sessionId=" + sid, ids.toString(), sid);
                if ((bad = check(ctx, pi, now)) != null) return bad;
                info = pi.body;
            }
            alive(ctx, now);
            prefs(ctx).edit().putLong(DegiroAuth.P_SYNC_AT, now).commit();
            return new String[]{DegiroAuth.OK, String.valueOf(up.http), up.body, info};
        } catch (Exception e) {
            failed(ctx, DegiroAuth.OTHER, now);
            return new String[]{DegiroAuth.OTHER, "0", null, null};
        }
    }

    private static String[] check(Context ctx, Resp r, long now) {
        String o = DegiroAuth.classifyPing(r.http);
        if (DegiroAuth.OK.equals(o)) return null;
        failed(ctx, o, now);
        if (DegiroAuth.EXPIRED.equals(o)) log(ctx, DegiroAuth.K_PING, o, r.http);
        return new String[]{o, String.valueOf(r.http), null, null};
    }

    /** Desconectar: fuera sesión, registro, clave y worker. */
    static void clearAll(Context ctx) {
        prefs(ctx).edit().clear().commit();
        DgCredStore.clear(ctx);
        DegiroKeepaliveWorker.cancel(ctx);
    }
}
