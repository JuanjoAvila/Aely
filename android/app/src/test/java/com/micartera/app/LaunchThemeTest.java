package com.micartera.app;

import org.junit.Test;
import static org.junit.Assert.*;

import java.util.HashSet;
import java.util.Set;

public class LaunchThemeTest {
    @Test public void cadaTemaDeLaWebTieneSuArranque() {
        for (String id : new String[]{"green", "dark", "light", "blue", "cyber"})
            assertEquals(id, LaunchTheme.de(id).id);
    }
    @Test public void ningunoRepiteElColorNiElEstiloDeOtro() {
        Set<Integer> estilos = new HashSet<>(), colores = new HashSet<>();
        for (LaunchTheme t : LaunchTheme.values()) {
            assertTrue(t + " repite estilo", estilos.add(t.estilo));
            assertTrue(t + " repite color", colores.add(t.color));
        }
    }
    @Test public void sinTemaOConUnoDesconocidoAbreEnVerde() {
        for (String id : new String[]{null, "", "rosa", "Light", "light "})
            assertSame("«" + id + "»", LaunchTheme.VERDE, LaunchTheme.de(id));
        assertEquals("y el verde es el del manifiesto", R.style.AppTheme_NoActionBarLaunch, LaunchTheme.VERDE.estilo);
    }
    @Test public void soloElClaroLlevaLosIconosOscuros() {
        for (LaunchTheme t : LaunchTheme.values())
            assertEquals(t.id, t == LaunchTheme.CLARO, t.claro);
    }
}
