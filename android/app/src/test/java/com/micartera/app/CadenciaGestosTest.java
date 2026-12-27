package com.micartera.app;

import org.junit.Test;
import static org.junit.Assert.*;

public class CadenciaGestosTest {
    @Test public void soloModosQueAdmitenCambioSinCorte() {
        assertEquals(120f, CadenciaGestos.preferida(60, new float[]{90, 120, 48}), 0f);
        assertEquals(144f, CadenciaGestos.preferida(144, new float[]{60, 120}), 0f);
        assertEquals(59.94f, CadenciaGestos.preferida(59.94f, new float[]{}), 0f);
    }

    @Test public void respetaAhorroTemperaturaYControl() {
        assertTrue(CadenciaGestos.permitido(false, 0, false));
        assertTrue(CadenciaGestos.permitido(false, 1, false));
        assertFalse(CadenciaGestos.permitido(true, 0, false));
        assertFalse(CadenciaGestos.permitido(false, 2, false));
        assertFalse(CadenciaGestos.permitido(false, 5, false));
        assertFalse(CadenciaGestos.permitido(false, 0, true));
    }

    @Test public void cruzaPeticionYPulsosSinCambiarLaLista() {
        for (String orden : new String[]{"sin", "con", "pasivo"}) {
            assertFalse(MedidorGestos.conLista(orden));
            assertEquals(orden.equals("sin"), MedidorGestos.sinPeticion(orden));
            assertEquals(orden.equals("pasivo"), MedidorGestos.sinBucles(orden));
        }
        String[] cruce = {"mixto-pasivo-sin", "mixto-pasivo", "mixto", "mixto-sin"};
        for (int i = 0; i < cruce.length; i++) {
            assertTrue(MedidorGestos.conLista(cruce[i]));
            assertEquals(i < 2, MedidorGestos.sinBucles(cruce[i]));
            assertEquals(i == 0 || i == 3, MedidorGestos.sinPeticion(cruce[i]));
        }
    }

    @Test public void segundoDelFrameYLimites() {
        long t = 187654321012345L;
        assertEquals(-1, MedidorGestos.segundo(t, t - 1));
        assertEquals(0, MedidorGestos.segundo(t, t));
        assertEquals(0, MedidorGestos.segundo(t, t + 999999999L));
        assertEquals(1, MedidorGestos.segundo(t, t + 1000000000L));
        assertEquals(23, MedidorGestos.segundo(t, t + 23999999999L));
        assertEquals(-1, MedidorGestos.segundo(t, t + 24000000000L));
    }

    @Test public void soloContadoresAcotados() {
        assertEquals(-1, MedidorGestos.cuenta(-3));
        assertEquals(-1, MedidorGestos.cuenta(Integer.MAX_VALUE));
        assertEquals(120, MedidorGestos.cuenta(120));
        assertEquals(0, MedidorGestos.cuenta(0));
    }

    @Test public void distingueTreintaFijosDeUnaMediaDeTreintaYDePerdidas() {
        MedidorGestos.Segundo s = new MedidorGestos.Segundo();
        long t = 1000000000L;
        s.intervalo(0, t, -1, 0);
        assertEquals(-1, s.uiTarde);
        s.intervalo(t-16666667, t, t, 0);
        s.intervalo(t-50000000, t, t, 0);
        s.intervalo(t-33333333, t, t, 1);
        assertEquals(0, s.win33);
        assertEquals(0, s.uiTarde);
        s.intervalo(t-33333333, t, t-8333333, 0);
        assertEquals(1, s.win33);
        assertEquals(1, s.uiTarde);
    }

    @Test public void promediaTiemposDeSurfaceFlingerSoloEnParesValidos() {
        MedidorGestos.Segundo s = new MedidorGestos.Segundo();
        s.clasificado(-1, 8333333);
        s.clasificado(3000000, 0);
        assertEquals(-1, s.mediaUs(s.usoNs));
        s.clasificado(2000000, 8333333);
        s.clasificado(5000000, 8333333);
        assertEquals(3500, s.mediaUs(s.usoNs));
        assertEquals(8333, s.mediaUs(s.asignadoNs));
    }

    @Test public void distingueAusenciaDeMetricaDePlazosCumplidos() {
        MedidorGestos.Segundo s = new MedidorGestos.Segundo();
        s.coste(-1, 200, 190);
        assertEquals(-1, s.fueraPlazo);
        assertEquals(-1, s.gpu);
        s.coste(100, 100, -1);
        assertEquals(0, s.fueraPlazo);
        assertEquals(-1, s.gpu);
        s.coste(100, 110, 30);
        s.coste(100, 140, 101);
        assertEquals(2, s.fueraPlazo);
        assertEquals(1, s.gpu);
    }
}
