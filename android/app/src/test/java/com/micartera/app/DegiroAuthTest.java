package com.micartera.app;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.Assert.*;

/** Pieza 7 (DEGIRO por login nativo). Respuestas SINTÉTICAS: nunca credenciales reales. */
public class DegiroAuthTest {
    private static final long NOW = 1_800_000_000_000L;
    private static final long MIN = 60_000L;

    @Test public void totpComoGoogleAuthenticator() {
        // RFC 6238, apéndice B (SHA-1): semilla "12345678901234567890" en base32.
        String seed = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
        assertEquals("287082", DegiroAuth.totp(seed, 59_000L));
        assertEquals("081804", DegiroAuth.totp(seed, 1_111_111_109_000L));
        assertEquals("con espacios y minúsculas, como la enseña DEGIRO", "287082",
                DegiroAuth.totp("gezd gnbv gy3t qojq gezd gnbv gy3t qojq", 59_000L));
        assertNull("semilla rota no da código", DegiroAuth.totp("no-es-base32!", NOW));
        assertFalse(DegiroAuth.validSeed("ABC"));
        assertTrue(DegiroAuth.validSeed(seed));
    }

    @Test public void cuerpoDelLoginEscapaYUsaLaRutaTotpSoloConCodigo() {
        String b = DegiroAuth.loginBody("usuario-sintetico", "cla\"ve\\x", null);
        assertTrue(b.contains("\"password\":\"cla\\\"ve\\\\x\""));
        assertFalse(b.contains("oneTimePassword"));
        assertEquals(DegiroAuth.LOGIN_URL, DegiroAuth.loginUrl(null));
        String t = DegiroAuth.loginBody("u", "p", "123456");
        assertTrue(t.contains("\"oneTimePassword\":\"123456\""));
        assertEquals(DegiroAuth.TOTP_URL, DegiroAuth.loginUrl("123456"));
    }

    @Test public void clasificaLasRespuestasDelLogin() {
        String ok = "{\"isPassCodeEnabled\":false,\"locale\":\"es_ES\",\"sessionId\":\"SINTETICO0001.prod_b_1\",\"status\":0,\"statusText\":\"success\"}";
        String sid = DegiroAuth.sessionId(ok, null);
        assertEquals("SINTETICO0001.prod_b_1", sid);
        assertEquals(DegiroAuth.OK, DegiroAuth.classifyLogin(200, ok, sid));
        assertEquals("sessionId por cookie si el cuerpo no lo trae", "COOKIESINT01",
                DegiroAuth.sessionId("{\"status\":0}", Collections.singletonList("JSESSIONID=COOKIESINT01; Path=/; Secure")));
        assertEquals(DegiroAuth.TOTP, DegiroAuth.classifyLogin(202, "{\"status\":6,\"statusText\":\"totpNeeded\"}", null));
        assertEquals("aprobar en su app no es lo mismo que el código", DegiroAuth.INAPP,
                DegiroAuth.classifyLogin(200, "{\"status\":12,\"statusText\":\"inAppTOTPNeeded\",\"inAppToken\":\"x\"}", null));
        assertEquals(DegiroAuth.REJECTED, DegiroAuth.classifyLogin(400, "{\"status\":3,\"statusText\":\"badCredentials\"}", null));
        assertEquals(DegiroAuth.CAPTCHA, DegiroAuth.classifyLogin(400, "{\"captchaRequired\":true}", null));
        assertEquals(DegiroAuth.WAF, DegiroAuth.classifyLogin(429, "", null));
        assertEquals(DegiroAuth.SERVER, DegiroAuth.classifyLogin(503, "", null));
        assertEquals(DegiroAuth.NET, DegiroAuth.classifyLogin(0, null, null));
        assertEquals("200 sin sessionId no es sesión", DegiroAuth.OTHER, DegiroAuth.classifyLogin(200, "{\"status\":0}", null));
        for (String o : Arrays.asList(DegiroAuth.TOTP, DegiroAuth.INAPP, DegiroAuth.REJECTED, DegiroAuth.CAPTCHA, DegiroAuth.NO_CREDS))
            assertTrue("no reintentar solo: " + o, DegiroAuth.blocks(o));
        for (String o : Arrays.asList(DegiroAuth.WAF, DegiroAuth.NET, DegiroAuth.SERVER, DegiroAuth.OK))
            assertFalse(o, DegiroAuth.blocks(o));
    }

    @Test public void elWorkerPingueaReentraOSeEstaQuieto() {
        assertEquals(DegiroAuth.Tick.OFF, DegiroAuth.tick(NOW, false, true, 0, 0, 0, 0, true));
        assertEquals(DegiroAuth.Tick.PING, DegiroAuth.tick(NOW, true, true, NOW - 30 * MIN, 0, 0, 0, false));
        assertEquals("habló con DEGIRO hace nada", DegiroAuth.Tick.FRESH, DegiroAuth.tick(NOW, true, true, NOW - 5 * MIN, 0, 0, 0, false));
        assertEquals("caducada con clave guardada: vuelve a entrar", DegiroAuth.Tick.RELOGIN,
                DegiroAuth.tick(NOW, true, true, NOW - 90 * MIN, NOW - 60 * MIN, 0, 0, true));
        assertEquals("caducada sin clave (o bloqueada): quieta", DegiroAuth.Tick.DEAD,
                DegiroAuth.tick(NOW, true, false, 0, NOW - 60 * MIN, 0, 0, false));
        assertEquals(DegiroAuth.Tick.BACKOFF, DegiroAuth.tick(NOW, true, true, 0, 0, NOW + MIN, 0, true));
        assertEquals("login/sync de la app en vuelo", DegiroAuth.Tick.BUSY, DegiroAuth.tick(NOW, true, true, 0, 0, 0, NOW - MIN, true));
        assertEquals(DegiroAuth.EXPIRED, DegiroAuth.classifyPing(401));
        assertEquals(DegiroAuth.OK, DegiroAuth.classifyPing(200));
    }
}
