package com.micartera.app;

import android.content.Context;
import android.util.Log;

import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import java.util.concurrent.TimeUnit;

/**
 * Programa TrKeepaliveWorker solo si TR está conectado (quien no usa TR no paga ni un despertar).
 * Lo llaman MainActivity al arrancar y el puente al verificar un login; logout() lo cancela.
 * Con red y sin batería baja: si Android está en Doze, WorkManager lo agrupa en sus ventanas.
 */
final class TrKeepaliveScheduler {
    static final String UNIQUE = "aely_tr_keepalive";

    private TrKeepaliveScheduler() {}

    static void ensure(Context ctx) {
        try {
            boolean on = ctx.getSharedPreferences(TrKeepaliveWorker.PREFS, Context.MODE_PRIVATE)
                    .getBoolean("connected", false);
            if (!on) { cancel(ctx); return; }
            Constraints constraints = new Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .setRequiresBatteryNotLow(true)
                    .build();
            PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(
                            TrKeepaliveWorker.class, TrKeepalive.PERIOD_MIN, TimeUnit.MINUTES,
                            5, TimeUnit.MINUTES)
                    .setConstraints(constraints)
                    .build();
            WorkManager.getInstance(ctx.getApplicationContext())
                    .enqueueUniquePeriodicWork(UNIQUE, ExistingPeriodicWorkPolicy.KEEP, req);
        } catch (Exception e) {
            Log.w("MiCartera", "TrKeepaliveScheduler: " + e.getClass().getSimpleName());
        }
    }

    static void cancel(Context ctx) {
        try {
            WorkManager.getInstance(ctx.getApplicationContext()).cancelUniqueWork(UNIQUE);
        } catch (Exception ignored) {}
    }
}
