package com.micartera.app;

import org.junit.Test;
import static org.junit.Assert.*;

public class ScreenRotationTest {
    @Test public void elMovilVaDePieYLaTabletaComoSeSujete() {
        for (int dp : new int[]{320, 360, 411, 480, 599}) assertTrue(dp + " dp", ScreenRotation.soloVertical(dp, false));
        for (int dp : new int[]{600, 673, 800, 1280}) assertFalse(dp + " dp", ScreenRotation.soloVertical(dp, false));
    }
    @Test public void aPantallaPartidaNoSeBloqueaNada() {
        for (int dp : new int[]{320, 411, 800}) assertFalse(dp + " dp", ScreenRotation.soloVertical(dp, true));
    }
}
