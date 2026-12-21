package com.micartera.app;

/**
 * Por qué un pago deja el widget en «—» (#1106, 20/12/2026). El servidor manda foto buena en
 * cada pago («INGEST widget: ok» en app_events) y aun así el widget se vacía: lo decide el nativo
 * y sin el motivo no se distingue entre alcance distinto, ventana, contrato o banderas.
 * Solo códigos de un vocabulario cerrado (el mismo que filtra `SESION_KINDS` en la web):
 * ni importes, ni comercios, ni el alcance — solo QUÉ hueco del alcance no casa.
 */
final class WidgetDiag {
    private WidgetDiag() {}

    /** Motivo de `applyMonth`, calculado ANTES de aplicar (el estado aún es el guardado). */
    static String reason(WidgetSnapshotArbiter.State s, int contract, String kind, String scopeDiff,
                         long ticket, long currentPeriod, long respStart, String event, String expenseKey,
                         int respContract, String respKind, long now) {
        if (contract < WidgetPeriod.CONTRACT) {
            if (respStart != WidgetPeriod.monthStart(now)) return "legacy_window";
        } else {
            if (respContract < WidgetPeriod.CONTRACT) return "resp_contract";
            String k = WidgetPeriod.CICLO.equals(kind) ? WidgetPeriod.CICLO : WidgetPeriod.MES;
            if (!k.equals(respKind)) return "resp_kind";
            if (respStart != currentPeriod) return "resp_window";
            if (scopeDiff != null) return scopeDiff;
        }
        if (ticket <= 0) return "ticket";
        if (WidgetSnapshotArbiter.has(s.coveredEvents, event)) return "covered";
        if (WidgetSnapshotArbiter.has(s.deletedKeys, expenseKey)) return "deleted";
        if (s.journalFull) return "full";
        if (ticket <= s.appFence) return "fence";
        return "ok";
    }

    /**
     * Qué hueco del alcance difiere (0-7) o por qué no se puede comparar. `null` = iguales.
     * Recibe los elementos ya serializados para no depender de org.json (los tests JVM no lo tienen).
     */
    static String scopeDiff(String saved, String resp, String[] savedParts, String[] respParts) {
        if (saved == null || saved.isEmpty()) return "scope_empty";
        if (saved.equals(resp)) return null;
        if (savedParts == null || respParts == null) return "scope_bad";
        if (savedParts.length != respParts.length) return "scope_len";
        for (int i = 0; i < savedParts.length && i < 8; i++)
            if (!savedParts[i].equals(respParts[i])) return "scope" + i;
        return "scope_bad";
    }

    /** Lo que mirará `build()`: n=negotiating, u=unknownPending, j=journalFull, m=otra ventana. */
    static String flags(boolean negotiating, boolean unknownPending, boolean journalFull, boolean stale) {
        return "n" + (negotiating ? 1 : 0) + "u" + (unknownPending ? 1 : 0)
                + "j" + (journalFull ? 1 : 0) + "m" + (stale ? 1 : 0);
    }
}
