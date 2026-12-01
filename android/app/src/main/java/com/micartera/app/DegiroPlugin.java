package com.micartera.app;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * DEGIRO por login nativo (pieza 7, 01/12/2026). Contrato con la web (05/06):
 *
 *   status()                                         -> {connected, saved, seed, loginAt, okAt, syncAt, deadAt, block, code}
 *   login({username, password, otp, seed, remember}) -> {outcome, http}
 *   sync()                                           -> {outcome, http, update, info}  (relogin silencioso si caducó)
 *   logout()                                         -> {ok}
 *   keepaliveLog() / keepaliveAck({until})           -> registro dg_* para app_events (sin datos)
 *
 * La clave y la semilla entran UNA vez por login() y no vuelven a salir; el sessionId no sale nunca.
 */
@CapacitorPlugin(name = "Degiro")
public class DegiroPlugin extends Plugin {

    private static boolean okStr(String s, int max) {
        return s != null && !s.isEmpty() && s.length() <= max && s.indexOf('\u0000') < 0;
    }

    private SharedPreferences prefs() { return DegiroNet.prefs(getContext()); }

    private void busy() { prefs().edit().putLong(DegiroAuth.P_BUSY, System.currentTimeMillis()).apply(); }

    @PluginMethod
    public void status(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences p = prefs();
        JSObject r = new JSObject();
        r.put("connected", p.getBoolean(DegiroAuth.P_CONNECTED, false));
        r.put("saved", DgCredStore.saved(ctx));
        r.put("seed", DgCredStore.hasSeed(ctx));
        r.put("loginAt", p.getLong(DegiroAuth.P_LOGIN_AT, 0));
        r.put("okAt", p.getLong(DegiroAuth.P_OK_AT, 0));
        r.put("syncAt", p.getLong(DegiroAuth.P_SYNC_AT, 0));
        r.put("deadAt", p.getLong(DegiroAuth.P_DEAD, 0));
        r.put("block", p.getString(DegiroAuth.P_BLOCK, ""));
        r.put("code", p.getString(DegiroAuth.P_CODE, ""));
        call.resolve(r);
    }

    @PluginMethod
    public void login(final PluginCall call) {
        final String user = call.getString("username", "");
        final String pass = call.getString("password", "");
        final String otpIn = call.getString("otp", "");
        final String seedIn = call.getString("seed", "");
        final boolean remember = Boolean.TRUE.equals(call.getBoolean("remember", false));
        final String seed = seedIn == null ? "" : seedIn.replace(" ", "").toUpperCase(java.util.Locale.ROOT);
        if (!okStr(user, 80) || !okStr(pass, 128) || (otpIn != null && !otpIn.isEmpty() && !otpIn.matches("[0-9]{6,8}"))
                || (!seed.isEmpty() && (seed.length() > 128 || !DegiroAuth.validSeed(seed)))) {
            JSObject r = new JSObject(); r.put("outcome", "bad_input"); r.put("http", 0); call.resolve(r); return;
        }
        new Thread(() -> {
            JSObject r = new JSObject();
            synchronized (DegiroAuth.LOCK) {
                busy();
                String otp = otpIn != null && !otpIn.isEmpty() ? otpIn
                        : (seed.isEmpty() ? null : DegiroAuth.totp(seed, System.currentTimeMillis()));
                String outcome = DegiroNet.login(getContext(), user.trim(), pass, otp, DegiroAuth.K_LOGIN);
                if (DegiroAuth.OK.equals(outcome)) {
                    try {
                        if (remember) DgCredStore.save(getContext(), user.trim(), pass, seed);
                        else DgCredStore.clear(getContext());
                    } catch (Exception e) { r.put("saveFailed", true); }
                    DegiroKeepaliveWorker.ensure(getContext());
                }
                r.put("outcome", outcome);
            }
            call.resolve(r);
        }).start();
    }

    @PluginMethod
    public void sync(final PluginCall call) {
        new Thread(() -> {
            JSObject r = new JSObject();
            synchronized (DegiroAuth.LOCK) {
                busy();
                Context ctx = getContext();
                String[] f = DegiroNet.fetch(ctx);
                // Caducada y con clave guardada: relogin silencioso y una sola vuelta más.
                if (DegiroAuth.EXPIRED.equals(f[0]) && DegiroNet.canRelogin(ctx)) {
                    String rl = DegiroNet.relogin(ctx);
                    r.put("relogin", rl);
                    if (DegiroAuth.OK.equals(rl)) f = DegiroNet.fetch(ctx);
                }
                r.put("outcome", f[0]);
                r.put("http", Integer.parseInt(f[1]));
                if (f[2] != null) { r.put("update", f[2]); r.put("info", f[3]); }
            }
            call.resolve(r);
        }).start();
    }

    @PluginMethod
    public void logout(PluginCall call) {
        synchronized (DegiroAuth.LOCK) { DegiroNet.clearAll(getContext()); }
        JSObject r = new JSObject(); r.put("ok", true);
        call.resolve(r);
    }

    @PluginMethod
    public void keepaliveLog(PluginCall call) {
        String log = prefs().getString(DegiroAuth.P_LOG, "");
        JSArray evs = new JSArray();
        long until = 0;
        if (log != null && !log.isEmpty()) {
            for (String line : log.split("\n")) {
                Object[] f = TrKeepalive.parseLine(line);
                if (f == null) continue;
                JSObject e = new JSObject();
                e.put("t", f[0]); e.put("kind", f[1]); e.put("outcome", f[2]); e.put("http", f[3]);
                evs.put(e);
                until = Math.max(until, (Long) f[0]);
            }
        }
        JSObject r = new JSObject(); r.put("events", evs); r.put("until", until);
        call.resolve(r);
    }

    @PluginMethod
    public void keepaliveAck(PluginCall call) {
        long until = call.getLong("until", 0L);
        synchronized (DegiroAuth.LOCK) {
            prefs().edit().putString(DegiroAuth.P_LOG, TrKeepalive.ackLog(prefs().getString(DegiroAuth.P_LOG, ""), until)).commit();
        }
        JSObject r = new JSObject(); r.put("ok", true);
        call.resolve(r);
    }
}
