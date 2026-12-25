package com.micartera.app;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

import static org.junit.Assert.*;

public class BankTabTest {
    private static Set<String> con(String... p) { return new HashSet<>(Arrays.asList(p)); }

    @Test public void soloSeAbrenWebsHttps() {
        for (String u : new String[]{"https://banco.example/entrar?a=1&b=%20#x", "HTTPS://banco.example"})
            assertTrue(u, BankTab.urlValida(u));
        for (String u : new String[]{null, "", "https://", "https:///x", "http://banco.example", "micartera://bank?ok=1",
                "intent://x#Intent;end", "javascript:alert(1)", " https://banco.example", "https://banco.example/a b"})
            assertFalse(String.valueOf(u), BankTab.urlValida(u));
    }

    @Test public void chromeVaPrimeroAunqueNoSeaElPredeterminado() {
        assertEquals(BankTab.CHROME, BankTab.elige(con("org.otro", BankTab.CHROME), "org.otro"));
        assertEquals(BankTab.CHROME, BankTab.elige(con(BankTab.CHROME), null));
    }

    @Test public void sinChromeSoloElPredeterminadoYSiSabeAbrirPestanas() {
        assertEquals("org.otro", BankTab.elige(con("org.otro", "org.tercero"), "org.otro"));
        assertNull(BankTab.elige(con("org.tercero"), "org.otro"));
        assertNull(BankTab.elige(con("org.tercero"), null));
        assertNull(BankTab.elige(Collections.<String>emptySet(), "org.otro"));
    }
}
