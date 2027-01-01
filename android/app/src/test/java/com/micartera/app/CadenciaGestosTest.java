package com.micartera.app;

import org.junit.Test;
import android.view.View;
import static org.junit.Assert.*;

public class CadenciaGestosTest {
    private static CadenciaGestos.ImpulsoPagina toque() {
        return new CadenciaGestos.ImpulsoPagina(800, 720, 1400, 1440);
    }

    @Test public void preguntaUnaVezYConservaElSentido() {
        for (int signo : new int[]{-1, 1}) {
            CadenciaGestos.ImpulsoPagina p = toque();
            assertFalse(p.consultar(720 + 88 * signo, 1402, 32));
            assertFalse(p.consultar(720 + 44 * signo, 1403, 47));
            assertTrue(p.consultar(720 + 91 * signo, 1406, 55));
            assertFalse(p.consultar(720 + 155 * signo, 1410, 64));
            p.confirma(signo > 0 ? "1" : "2");
            assertTrue(p.soltar(720 + 312 * signo, 1419, 106));
            assertFalse(p.soltar(720 + 312 * signo, 1419, 107));
        }
    }

    @Test public void laConsultaAnteriorNoSirveParaOtroDedoNiDespuesDeLevantar() {
        CadenciaGestos.ImpulsoPagina a = toque(), b = toque();
        assertTrue(a.consultar(610, 1420, 67));
        assertFalse(a.soltar(390, 1420, 120));
        assertTrue(b.consultar(613, 1411, 61));
        a.confirma("3");
        assertFalse(a.soltar(390, 1420, 122));
        assertFalse(b.soltar(390, 1414, 115));
    }

    @Test public void sinRespuestaDeLaPaginaNoHayCorteNiSalidaAAjustes() {
        for (String m : new String[]{null, "null", "0", "2", "true", "12"}) {
            CadenciaGestos.ImpulsoPagina p = toque();
            assertTrue(p.consultar(810, 1401, 59));
            p.confirma(m);
            assertFalse(p.soltar(1110, 1410, 100));
        }
    }

    @Test public void nuncaCortaLaListaAunqueElDedoAcabeDeLado() {
        CadenciaGestos.ImpulsoPagina p = toque();
        assertFalse(p.consultar(730, 1270, 43));
        assertFalse(p.consultar(620, 1370, 73));
        p.confirma("3");
        assertFalse(p.soltar(380, 1370, 117));

        p = toque();
        assertTrue(p.consultar(610, 1400, 52));
        p.confirma("3");
        assertFalse(p.consultar(560, 1180, 77));
        assertFalse(p.soltar(380, 1340, 125));
    }

    @Test public void renunciaSiSeFrenaSeInvierteOSeLevantaEnDiagonal() {
        for (int[] fin : new int[][]{{1050, 1400, 120}, {469, 1410, 194},
                {420, 1400, 250}, {415, 1170, 121}, {600, 1400, 112}}) {
            CadenciaGestos.ImpulsoPagina p = toque();
            assertTrue(p.consultar(610, 1400, 50));
            p.confirma("3");
            assertFalse(p.soltar(fin[0], fin[1], fin[2]));
        }
        CadenciaGestos.ImpulsoPagina p = toque();
        assertTrue(p.consultar(610, 1400, 50));
        p.confirma("3");
        assertTrue(p.soltar(500, 1405, 95));
    }

    @Test public void soloAdmiteHorizontalesClarosDeUnDedo() {
        assertTrue(CadenciaGestos.lateral(260, 37, 1440, 88));
        assertTrue(CadenciaGestos.lateral(-245, 90, 1440, 143));
        assertFalse(CadenciaGestos.lateral(-245, 270, 1440, 143));
        assertFalse(CadenciaGestos.lateral(25, 2, 1440, 120));
        assertFalse(CadenciaGestos.lateral(250, -3, 1440, 700));
        assertFalse(CadenciaGestos.lateral(250, -3, 0, 145));
    }

    @Test public void ensayoCaducaYCompensaLosCambiosDeSentido() {
        CadenciaGestos.EnsayoImpulso ensayo = new CadenciaGestos.EnsayoImpulso(1000);
        assertFalse(ensayo.vigente(999));
        assertTrue(ensayo.vigente(1000));
        assertTrue(ensayo.vigente(48999));
        assertFalse(ensayo.vigente(49000));
        for (int fase = 0; fase < 4; ++fase) {
            int[] n = new int[4];
            for (int i = fase; i < 32; i += 4) ++n[CadenciaGestos.EnsayoImpulso.modo(i)];
            assertArrayEquals(new int[]{2, 2, 2, 2}, n);
        }
    }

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

    @Test public void soloLaPruebaWebPideFrecuenciaSinToqueFisico() {
        for (String orden : new String[]{"con", "sin", "pasivo", "mixto", "mixto-pasivo",
                "mixto-pasivo-sin", "mixto-sin", "leer", "borrar", "parar"}) {
            assertFalse(CadenciaGestos.pruebaWeb(orden, true, 36));
        }
        assertFalse(CadenciaGestos.pruebaWeb("mixto-web", false, 36));
        assertFalse(CadenciaGestos.pruebaWeb("mixto-web", true, 30));
        assertTrue(CadenciaGestos.pruebaWeb("mixto-web", true, 31));
        assertTrue(MedidorGestos.conLista("mixto-web"));
        assertFalse(MedidorGestos.sinBucles("mixto-web"));
        assertFalse(MedidorGestos.sinPeticion("mixto-web"));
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

    @Test public void separaPeticionDeFuvyDeLaPreferenciaDeLaVista() {
        MedidorGestos.Segundo s = new MedidorGestos.Segundo();
        s.vista(0, true);
        s.vista(Float.POSITIVE_INFINITY, true);
        assertEquals(0, s.vLect);
        assertEquals(-1, s.vHz);
        s.vista(View.REQUESTED_FRAME_RATE_CATEGORY_HIGH, false);
        s.vista(View.REQUESTED_FRAME_RATE_CATEGORY_HIGH, true);
        s.vista(29.97f, true);
        assertEquals(30, s.vHz);
        s.vista(View.REQUESTED_FRAME_RATE_CATEGORY_DEFAULT, true);
        s.vista(View.REQUESTED_FRAME_RATE_CATEGORY_LOW, false);
        assertEquals(5, s.vLect);
        assertEquals(2, s.vAlta);
        assertEquals(1, s.v30);
        assertEquals(3, s.vPide);
        assertEquals(2, s.vOtra);
        assertEquals(30, s.vHz);
    }

    @Test public void soloLaPeticionNumericaEntre29Y31CuentaComoTreinta() {
        MedidorGestos.Segundo s = new MedidorGestos.Segundo();
        for (float hz : new float[]{28.99f, 29f, 30f, 31f, 31.01f, 119.9f}) s.vista(hz, false);
        assertEquals(6, s.vLect);
        assertEquals(3, s.v30);
        assertEquals(0, s.vPide);
        assertEquals(0, s.vOtra);
        assertEquals(0, s.vAlta);
        assertEquals(120, s.vHz);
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
