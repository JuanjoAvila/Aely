package com.micartera.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;

import java.util.HashSet;
import java.util.Set;

/**
 * La web de un banco en una pestaña del navegador (Custom Tab), sin librería (25/12/2026).
 *
 * El enlace de CaixaBank se abría como cualquier otro y, con su app instalada, el salto a
 * ad.caixabank.es la abría; al firmar, la vuelta a su web salía bloqueada. Con el enlace dirigido a un
 * navegador concreto (`setPackage`), Chrome no salta solo a la app de un sitio: se queda en la página o
 * pregunta. Si la persona TOCA un enlace que abre la app, ahí sí puede salir: eso lo decide Chrome.
 */
final class BankTab {
    private static final String SERVICIO = "android.support.customtabs.action.CustomTabsService";
    private static final String SESION = "android.support.customtabs.extra.SESSION";
    static final String CHROME = "com.android.chrome";

    private BankTab() {}

    /** Solo webs https: lo que llega aquí se abre fuera de la app. */
    static boolean urlValida(String url) {
        return url != null && url.matches("(?i)https://[^\\s/?#][^\\s]*");
    }

    /** Chrome si está; si no, el navegador predeterminado. null = ninguno sabe abrir pestañas. */
    static String elige(Set<String> conPestanas, String predeterminado) {
        if (conPestanas.contains(CHROME)) return CHROME;
        return predeterminado != null && conPestanas.contains(predeterminado) ? predeterminado : null;
    }

    /** Navegadores instalados que abren pestañas. Hace falta el `<queries>` del manifiesto para verlos. */
    static String navegador(Context ctx) {
        PackageManager pm = ctx.getPackageManager();
        Set<String> con = new HashSet<>();
        for (ResolveInfo r : pm.queryIntentServices(new Intent(SERVICIO), 0)) {
            if (r.serviceInfo != null) con.add(r.serviceInfo.packageName);
        }
        ResolveInfo def = pm.resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://"))
                .addCategory(Intent.CATEGORY_BROWSABLE), PackageManager.MATCH_DEFAULT_ONLY);
        return elige(con, def != null && def.activityInfo != null ? def.activityInfo.packageName : null);
    }

    /** La sesión nula es lo que convierte un enlace normal en pestaña.
     *  Tarea aparte (NEW_TASK): hay que salir a CaixaBankNow a confirmar, y MainActivity es singleTask;
     *  en la misma tarea, volver por el icono de Fuvy cerraba la pestaña con el permiso a medias. */
    static Intent intent(String url, String paquete) {
        Bundle extras = new Bundle();
        extras.putBinder(SESION, null);
        return new Intent(Intent.ACTION_VIEW, Uri.parse(url))
                .setPackage(paquete)
                .putExtras(extras)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }
}
