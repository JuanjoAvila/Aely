package com.micartera.app;

/* LA APP ABRE DEL COLOR DE SU TEMA (#1185, 22/12/2026). Lo primero que se ve lo pinta Android antes
   de que exista la web, así que el color tiene que saberlo él: la web le dice el tema al aplicarlo
   (MiCarteraPlugin.setTheme) y se guarda para la próxima vez. Aquí solo se decide, sin nada de
   Android, para que lo pruebe un JUnit; lo pinta MainActivity. */
enum LaunchTheme {
    VERDE("green", R.style.AppTheme_NoActionBarLaunch, R.color.colorPrimary, false),
    OSCURO("dark", R.style.AppTheme_NoActionBarLaunch_Oscuro, R.color.arranque_oscuro, false),
    CLARO("light", R.style.AppTheme_NoActionBarLaunch_Claro, R.color.arranque_claro, true),
    AZUL("blue", R.style.AppTheme_NoActionBarLaunch_Azul, R.color.arranque_azul, false),
    CYBER("cyber", R.style.AppTheme_NoActionBarLaunch_Cyber, R.color.arranque_cyber, false);

    final String id;        // el de THEMES en la web
    final int estilo, color;
    final boolean claro;    // fondo claro: la hora y la batería van oscuras

    LaunchTheme(String id, int estilo, int color, boolean claro) {
        this.id = id; this.estilo = estilo; this.color = color; this.claro = claro;
    }

    // Recién instalada no hay tema guardado, y una web más nueva puede traer uno que esta APK no
    // conoce: verde, lo mismo que hace la web.
    static LaunchTheme de(String id) {
        for (LaunchTheme t : values()) if (t.id.equals(id)) return t;
        return VERDE;
    }
}
