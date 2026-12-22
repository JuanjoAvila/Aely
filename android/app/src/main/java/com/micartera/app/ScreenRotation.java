package com.micartera.app;

/* EL MÓVIL NO GIRA Y LA TABLETA SÍ (orden del 22/12/2026), como el iPhone y el iPad. Aquí solo se
   decide, sin nada de Android, para que lo pruebe un JUnit; lo aplica MainActivity. */
final class ScreenRotation {
    // Donde Android empieza a llamarla tableta. Desde la 16, ahí ni siquiera hace caso de un bloqueo.
    static final int TABLETA_DP = 600;

    // A pantalla partida el ancho es el de la ventana, no el del aparato: una tableta parecería un móvil.
    static boolean soloVertical(int anchoMenorDp, boolean partida) {
        return !partida && anchoMenorDp < TABLETA_DP;
    }

    private ScreenRotation() {}
}
