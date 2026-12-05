package com.micartera.app;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.Assert.*;

public class TrKeepaliveTest {
    private static final long NOW = 1_800_000_000_000L;
    private static final long MIN = 60_000L;

    @Test public void soloLlamaConSesionGuardadaYSinMotivoParaEsperar() {
        assertEquals(TrKeepalive.Decision.RUN, TrKeepalive.decide(NOW, true, true, NOW - 30 * MIN, 0, 0, 0));
        assertEquals(TrKeepalive.Decision.SKIP_OFF, TrKeepalive.decide(NOW, false, true, 0, 0, 0, 0));
        assertEquals(TrKeepalive.Decision.SKIP_OFF, TrKeepalive.decide(NOW, true, false, 0, 0, 0, 0));
        assertEquals("tras un 401 real no se insiste", TrKeepalive.Decision.SKIP_DEAD,
                TrKeepalive.decide(NOW, true, true, NOW - 90 * MIN, NOW - 60 * MIN, 0, 0));
        assertEquals(TrKeepalive.Decision.SKIP_BACKOFF, TrKeepalive.decide(NOW, true, true, NOW - 90 * MIN, 0, NOW + MIN, 0));
        assertEquals("la app acaba de renovar: ni red ni batería", TrKeepalive.Decision.SKIP_FRESH,
                TrKeepalive.decide(NOW, true, true, NOW - 5 * MIN, 0, 0, 0));
        assertEquals("un sync del puente en vuelo: no pisar su rotación", TrKeepalive.Decision.SKIP_BUSY,
                TrKeepalive.decide(NOW, true, true, NOW - 90 * MIN, 0, 0, NOW - MIN));
        assertEquals("un reloj hacia atrás no bloquea para siempre", TrKeepalive.Decision.RUN,
                TrKeepalive.decide(NOW, true, true, NOW + 999 * MIN, 0, 0, NOW + 999 * MIN));
    }

    @Test public void clasificaComoElPuente() {
        assertEquals(TrKeepalive.OK, TrKeepalive.classify(200));
        assertEquals(TrKeepalive.OK, TrKeepalive.classify(201));
        assertEquals(TrKeepalive.EXPIRED, TrKeepalive.classify(401));
        for (int h : new int[]{202, 403, 405, 429}) assertEquals(TrKeepalive.WAF, TrKeepalive.classify(h));
        assertEquals(TrKeepalive.NET, TrKeepalive.classify(-1));
        assertEquals(TrKeepalive.SERVER, TrKeepalive.classify(503));
        assertEquals(TrKeepalive.OTHER, TrKeepalive.classify(404));
        assertFalse("401 no espera: tiene su marca", TrKeepalive.backsOff(TrKeepalive.EXPIRED));
        assertFalse(TrKeepalive.backsOff(TrKeepalive.OK));
        assertTrue("WAF no marca caducada, espera", TrKeepalive.backsOff(TrKeepalive.WAF));
    }

    @Test public void esperaCreceHastaUnaHora() {
        assertEquals(0, TrKeepalive.backoffMs(0));
        assertEquals(15 * MIN, TrKeepalive.backoffMs(1));
        assertEquals(30 * MIN, TrKeepalive.backoffMs(2));
        assertEquals(60 * MIN, TrKeepalive.backoffMs(3));
        assertEquals(60 * MIN, TrKeepalive.backoffMs(40));
    }

    @Test public void laRotacionPisaElSnapshotYConservaElDispositivo() {
        String snap = "tr_session=S0; tr_refresh=R0; tr_device=D";
        String next = TrKeepalive.applySetCookies(snap, Arrays.asList(
                "tr_session=S1; Path=/; Secure; HttpOnly",
                "tr_refresh=R1; Path=/api/v1/auth; Max-Age=3600; Secure",
                "aws-waf-token=W; Path=/"), NOW);
        assertEquals("tr_session=S1; tr_refresh=R1; tr_device=D", next);
        assertEquals("tr_session,tr_refresh,tr_device", TrKeepalive.names(next));
        assertFalse("el token del WAF no va al snapshot", next.contains("aws"));
    }

    @Test public void sinRotacionQuedaIgualYUnaCookieBorradaSale() {
        String snap = "tr_session=S0; tr_refresh=R0";
        assertEquals(snap, TrKeepalive.applySetCookies(snap, Collections.emptyList(), NOW));
        assertEquals("tr_refresh=R0", TrKeepalive.applySetCookies(snap,
                Collections.singletonList("tr_session=; Expires=Thu, 01 Jan 1970 00:00:00 GMT"), NOW));
        assertNull("sin sesión no se guarda nada",
                TrKeepalive.applySetCookies("tr_refresh=R0", Collections.singletonList("tr_refresh=x; Max-Age=0"), NOW));
    }

    @Test public void cabeceraConLaMismaCookieDosVecesGanaLaPrimera() {
        assertEquals("tr_refresh=NUEVA", TrKeepalive.trCookies("tr_refresh=NUEVA; x=1; tr_refresh=VIEJA").get("tr_refresh"));
        assertEquals("W1", TrKeepalive.cookieValue("a=1; aws-waf-token=W1", "aws-waf-token"));
        assertNull(TrKeepalive.cookieValue("a=1", "aws-waf-token"));
    }

    @Test public void colaDeEventosConTopeYAcuse() {
        String log = "";
        for (int i = 0; i < TrKeepalive.LOG_CAP + 5; i++)
            log = TrKeepalive.appendLog(log, 1000 + i, TrKeepalive.K_REFRESH, TrKeepalive.OK, 200);
        String[] lines = log.split("\n");
        assertEquals(TrKeepalive.LOG_CAP, lines.length);
        assertEquals("se tiran los más viejos", 1005L, TrKeepalive.parseT(lines[0]));
        String rest = TrKeepalive.ackLog(log, 1000 + TrKeepalive.LOG_CAP + 2);
        assertEquals(2, rest.split("\n").length);
        Object[] f = TrKeepalive.parseLine(TrKeepalive.appendLog("", 5, TrKeepalive.K_LOGIN, TrKeepalive.EXPIRED, 401));
        assertArrayEquals(new Object[]{5L, "tr_login", "expired", 401}, f);
        assertNull(TrKeepalive.parseLine("roto"));
        assertEquals("", TrKeepalive.ackLog(null, 0));
    }
}
