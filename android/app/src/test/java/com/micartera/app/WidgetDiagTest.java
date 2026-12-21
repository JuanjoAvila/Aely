package com.micartera.app;

import org.junit.Test;

import static org.junit.Assert.*;

public class WidgetDiagTest {
    private static final long NOW = 1_800_000_000_000L;
    private static final long START = WidgetPeriod.monthStart(NOW);

    private static String why(WidgetSnapshotArbiter.State s, String diff, long ticket, int respContract, String respKind, long respStart) {
        return WidgetDiag.reason(s, WidgetPeriod.CONTRACT, WidgetPeriod.MES, diff, ticket, START, respStart,
                "ev1", "k1", respContract, respKind, NOW);
    }

    @Test public void distingueCadaRechazoDelServidor() {
        WidgetSnapshotArbiter.State s = new WidgetSnapshotArbiter.State();
        assertEquals("ok", why(s, null, 5, WidgetPeriod.CONTRACT, WidgetPeriod.MES, START));
        assertEquals("resp_contract", why(s, null, 5, 0, WidgetPeriod.MES, START));
        assertEquals("resp_kind", why(s, null, 5, WidgetPeriod.CONTRACT, WidgetPeriod.CICLO, START));
        assertEquals("resp_window", why(s, null, 5, WidgetPeriod.CONTRACT, WidgetPeriod.MES, START - 1));
        assertEquals("scope5", why(s, "scope5", 5, WidgetPeriod.CONTRACT, WidgetPeriod.MES, START));
        assertEquals("ticket", why(s, null, 0, WidgetPeriod.CONTRACT, WidgetPeriod.MES, START));
        s.coveredEvents = "|ev1|";
        assertEquals("covered", why(s, null, 5, WidgetPeriod.CONTRACT, WidgetPeriod.MES, START));
        s.coveredEvents = ""; s.journalFull = true;
        assertEquals("full", why(s, null, 5, WidgetPeriod.CONTRACT, WidgetPeriod.MES, START));
        s.journalFull = false; s.appFence = 9;
        assertEquals("fence", why(s, null, 5, WidgetPeriod.CONTRACT, WidgetPeriod.MES, START));
    }

    @Test public void diceQueHuecoDelAlcanceNoCasaSinEnsenarlo() {
        String[] a = {"2", "1", "mes", "gasto", "[[],[]]", "1310", "[\"trade_republic\"]", "trade_republic"};
        String[] b = a.clone(); b[5] = "1600";
        assertNull(WidgetDiag.scopeDiff("x", "x", a, a));
        assertEquals("scope_empty", WidgetDiag.scopeDiff("", "x", null, a));
        assertEquals("scope5", WidgetDiag.scopeDiff("x", "y", a, b));
        assertEquals("scope_len", WidgetDiag.scopeDiff("x", "y", a, new String[]{"2"}));
        assertEquals("scope_bad", WidgetDiag.scopeDiff("x", "y", null, b));
        assertEquals("n1u0j1m0", WidgetDiag.flags(true, false, true, false));
    }
}
