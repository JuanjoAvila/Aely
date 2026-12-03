package com.micartera.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import java.util.concurrent.TimeUnit;

/**
 * Mantiene viva la sesión de DEGIRO con la app CERRADA (pieza 7, mismo patrón que TrKeepaliveWorker).
 * Cada ~20 min: ping barato; si DEGIRO dice 401 y el usuario guardó clave (+semilla TOTP), vuelve a
 * entrar solo. TOTP sin semilla, clave mala, captcha o aprobación en su app → se marca bloqueada y
 * NO se insiste hasta un login a mano. Red/WAF/5xx → espera 15/30/60 min. Solo si DEGIRO está conectado.
 */
public class DegiroKeepaliveWorker extends Worker {
    static final String UNIQUE = "aely_dg_keepalive";

    public DegiroKeepaliveWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            synchronized (DegiroAuth.LOCK) { tick(getApplicationContext()); }
        } catch (Throwable ignored) {}
        return Result.success();
    }

    static void tick(Context ctx) {
        SharedPreferences p = DegiroNet.prefs(ctx);
        long now = System.currentTimeMillis();
        DegiroAuth.Tick t = DegiroAuth.tick(now, p.getBoolean(DegiroAuth.P_CONNECTED, false),
                p.getString(DegiroAuth.P_SID, null) != null, p.getLong(DegiroAuth.P_OK_AT, 0),
                p.getLong(DegiroAuth.P_DEAD, 0), p.getLong(DegiroAuth.P_BACKOFF, 0),
                p.getLong(DegiroAuth.P_BUSY, 0), DegiroNet.canRelogin(ctx));
        if (t == DegiroAuth.Tick.PING) {
            String o = DegiroNet.ping(ctx);
            if (DegiroAuth.EXPIRED.equals(o) && DegiroNet.canRelogin(ctx)) DegiroNet.relogin(ctx);
        } else if (t == DegiroAuth.Tick.RELOGIN) {
            DegiroNet.relogin(ctx);
        }
    }

    static void ensure(Context ctx) {
        try {
            if (!DegiroNet.prefs(ctx).getBoolean(DegiroAuth.P_CONNECTED, false)) { cancel(ctx); return; }
            Constraints cs = new Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .setRequiresBatteryNotLow(true)
                    .build();
            PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(DegiroKeepaliveWorker.class,
                    DegiroAuth.PERIOD_MIN, TimeUnit.MINUTES, 5, TimeUnit.MINUTES)
                    .setConstraints(cs).build();
            WorkManager.getInstance(ctx.getApplicationContext())
                    .enqueueUniquePeriodicWork(UNIQUE, ExistingPeriodicWorkPolicy.KEEP, req);
        } catch (Exception e) {
            Log.w("MiCartera", "DegiroKeepalive: " + e.getClass().getSimpleName());
        }
    }

    static void cancel(Context ctx) {
        try { WorkManager.getInstance(ctx.getApplicationContext()).cancelUniqueWork(UNIQUE); } catch (Exception ignored) {}
    }
}
