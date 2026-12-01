package com.micartera.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Relogin silencioso de MyInvestor (pieza 4, 01/12/2026). Contrato con la web (06-sync-brokers.js):
 *
 *   status()                          -> { saved, at }
 *   save({customerId, password})      -> { ok }          (opt-in: cifra con Keystore, ver MiCredStore)
 *   clear()                           -> { ok }
 *   login({deviceId, app})            -> { status, data } (POST /login/api/v2/auth/token con lo guardado)
 *
 * La contraseña entra UNA vez por save() y no vuelve a salir: login() la usa aquí dentro y
 * devuelve a la web solo la respuesta de MyInvestor, que la web ya sabía leer (miParseLogin).
 * OTP y captcha no se resuelven aquí: la web avisa y espera al usuario (no reintenta en bucle).
 */
@CapacitorPlugin(name = "MyInvestorCreds")
public class MiCredsPlugin extends Plugin {
    private static final String LOGIN_URL = "https://api.myinvestor.es/login/api/v2/auth/token";
    private static final String APP_DEF = "version=3.150.0,platform=web";

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("saved", MiCredStore.saved(getContext()));
        r.put("at", MiCredStore.savedAt(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void save(final PluginCall call) {
        final String cid = call.getString("customerId", "");
        final String pass = call.getString("password", "");
        if (cid == null || pass == null || cid.trim().isEmpty() || pass.isEmpty()
                || cid.length() > 64 || pass.length() > 128 || cid.indexOf('\u0000') >= 0 || pass.indexOf('\u0000') >= 0) {
            JSObject r = new JSObject(); r.put("ok", false); call.resolve(r); return;
        }
        new Thread(() -> {
            JSObject r = new JSObject();
            try { MiCredStore.save(getContext(), cid.trim(), pass); r.put("ok", true); }
            catch (Exception e) { r.put("ok", false); }
            call.resolve(r);
        }).start();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        MiCredStore.clear(getContext());
        JSObject r = new JSObject(); r.put("ok", true);
        call.resolve(r);
    }

    @PluginMethod
    public void login(final PluginCall call) {
        String dev = call.getString("deviceId", "");
        String app = call.getString("app", APP_DEF);
        final String deviceId = dev != null && dev.matches("[A-Za-z0-9-]{1,80}") ? dev : "";
        final String appHdr = app != null && app.matches("version=[0-9.]{1,16},platform=[a-z]{1,16}") ? app : APP_DEF;
        if (deviceId.isEmpty()) { JSObject r = new JSObject(); r.put("status", 0); r.put("error", "device"); call.resolve(r); return; }
        new Thread(() -> {
            JSObject r = new JSObject();
            String[] cred = MiCredStore.load(getContext());
            if (cred == null) { r.put("status", 0); r.put("error", "no_creds"); call.resolve(r); return; }
            HttpURLConnection conn = null;
            try {
                JSONObject body = new JSONObject();
                body.put("customerId", cred[0]);
                body.put("password", cred[1]);
                byte[] out = body.toString().getBytes(StandardCharsets.UTF_8);
                cred[1] = null;
                conn = (HttpURLConnection) new URL(LOGIN_URL).openConnection();
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setUseCaches(false);
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(20000);
                // Mismas cabeceras que miDeviceLogin (06-sync-brokers.js) y _shared/myinvestor.ts.
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Accept", "application/json");
                conn.setRequestProperty("Referer", "https://api.myinvestor.es");
                conn.setRequestProperty("Origin", "https://api.myinvestor.es");
                conn.setRequestProperty("x-device-id", deviceId);
                conn.setRequestProperty("x-myinvestor-app", appHdr);
                try (OutputStream os = conn.getOutputStream()) { os.write(out); }
                java.util.Arrays.fill(out, (byte) 0);
                int st = conn.getResponseCode();
                InputStream in = st >= 400 ? conn.getErrorStream() : conn.getInputStream();
                String data = "";
                if (in != null) {
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] b = new byte[4096]; int n;
                    while ((n = in.read(b)) > 0 && bo.size() < 256 * 1024) bo.write(b, 0, n);
                    in.close();
                    data = bo.toString("UTF-8");
                }
                r.put("status", st);
                r.put("data", data);
            } catch (Exception e) {
                r.put("status", 0);
                r.put("error", "net");
            } finally {
                if (conn != null) conn.disconnect();
            }
            call.resolve(r);
        }).start();
    }
}
