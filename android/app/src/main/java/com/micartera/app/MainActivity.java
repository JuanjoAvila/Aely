package com.micartera.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.window.BackEvent;
import android.window.OnBackAnimationCallback;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import androidx.core.content.ContextCompat;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import java.io.FileDescriptor;
import java.io.PrintWriter;

public class MainActivity extends BridgeActivity {
    private Object edgeBackCallback;
    private CadenciaGestos cadencia;
    private LaunchTheme tema = LaunchTheme.VERDE;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        /* ACTIVA de verdad la librería de compatibilidad del splash (2026-08-01). Estaba en
           build.gradle desde el principio pero nunca se llamaba — sin esto, el tema
           `Theme.SplashScreen` de styles.xml no coordina su comportamiento con esta Activity y
           en versiones antiguas de Android (< 12, minSdk 23) el splash "de verdad" no siempre se
           encadena bien con el primer pintado. Tiene que ir ANTES de super.onCreate(), que es
           justo cuando la librería necesita enganchar la ventana. */
        SplashScreen.installSplashScreen(this);
        registerPlugin(MiCarteraPlugin.class);       // antes de super.onCreate (así lo pide Capacitor)
        registerPlugin(TradeRepublicPlugin.class);   // puente TR (beta)
        registerPlugin(MiCredsPlugin.class);         // MyInvestor: relogin silencioso con clave cifrada (opt-in)
        registerPlugin(DegiroPlugin.class);          // DEGIRO: login nativo + keepalive (pieza 7)
        registerPlugin(AelyHapticsPlugin.class);     // UX16: ajuste táctil del sistema
        super.onCreate(savedInstanceState);
        ponOrientacion();
        /* La barra fina que Android dibuja en el borde pertenece a la WebView, no a los scrollers
           CSS: `scrollbar-width:none` y `::-webkit-scrollbar` ya estaban aplicados a toda la app
           y aun así seguía visible en cada pantalla (feedback real 2026-09-23). Desactivar solo
           el indicador nativo conserva el scroll, la inercia y el rubber-band; no cambia ningún
           `overflow` ni la navegación de la web. Tiene que ir después de `super`, cuando
           Capacitor ya ha creado el Bridge y su WebView. */
        try {
            android.webkit.WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.setVerticalScrollBarEnabled(false);
                webView.setHorizontalScrollBarEnabled(false);
                cadencia = new CadenciaGestos(getWindow(), webView);
            }
        } catch (Throwable ignored) {}
        /* Si el splash no encadenó bien al NoActionBar (falta postSplashScreenTheme o OEM raro),
           la ActionBar nativa deja una franja bajo la cámara encima de la WebView (2026-08-06). */
        try {
            if (getSupportActionBar() != null) getSupportActionBar().hide();
        } catch (Throwable ignored) {}
        /* INSPECCIÓN DE LA WEBVIEW EN EL MÓVIL DE VERDAD (2026-07-27). Sin esto no hay forma de
           medir el lag donde ocurre: `dumpsys gfxinfo` da 120 fps aunque la web esté congelada,
           porque una WebView pinta siempre su ÚLTIMO fotograma disponible y Android lo cuenta como
           frame bueno. Con esto, `chrome://inspect` (o CDP por adb) ve el proceso de render real y
           se puede medir el gesto que falla con sus datos y su dedo. Así se encontró el candado
           que no se soltaba (docs/LAG-DESLIZAR.md §0).
           ⚠ APAGADO salvo que se compile con MICARTERA_WEBDEBUG=1 en local.properties: la APK que
           publica el CI NO abre el socket. El de casa sí, y por adb desde un PC autorizado.
           ⚠ DESPUÉS de super.onCreate() a propósito: Capacitor hace
           `WebView.setWebContentsDebuggingEnabled(config.isWebContentsDebuggingEnabled())` al
           montar el puente (Bridge.java:599), o sea que en release lo APAGA. Si esta línea va
           antes, Capacitor la pisa y el socket no aparece nunca. */
        if (BuildConfig.WEB_DEBUG) {
            try { android.webkit.WebView.setWebContentsDebuggingEnabled(true); } catch (Throwable ignored) {}
        }
        // Edge-to-edge: la WebView pinta bajo status bar Y nav bar; el CSS usa --safe-top/--safe-bottom.
        try {
            Window w = getWindow();
            WindowCompat.setDecorFitsSystemWindows(w, false);
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                w.setStatusBarContrastEnforced(false);
                w.setNavigationBarContrastEnforced(false);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = w.getAttributes();
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                w.setAttributes(lp);
            }
            View decor = w.getDecorView();
            decor.setSystemUiVisibility(decor.getSystemUiVisibility()
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        } catch (Exception ignored) {}
        tema = LaunchTheme.de(getSharedPreferences("micartera_tema", Context.MODE_PRIVATE).getString("tema", null));
        pintaTema();
        stashGoto(getIntent());                      // punto 5: la app se ABRIÓ tocando una noti de gasto
        // Chequeo OTA/APK en background (app cerrada) — sin esto la noti solo salta al abrir.
        OtaCheckScheduler.ensure(this);
        // Avisos de recibos «la víspera» con la app cerrada (APK 29, 2026-07-18).
        AlertCheckScheduler.ensure(this);
        // Keepalive de Trade Republic con la app cerrada (pieza 3, 01/12/2026). Solo si TR está conectado.
        TrKeepaliveScheduler.ensure(this);
        DegiroKeepaliveWorker.ensure(this);
    }

    /* Aquí y no en onCreate: Android busca la actividad por su token y, si aún no la tiene apuntada,
       se calla y no guarda nada. */
    @Override
    protected void onPostCreate(Bundle savedInstanceState) {
        super.onPostCreate(savedInstanceState);
        avisaArranque();
    }

    /* El tema que acaba de aplicar la web (#1185). Lo dice en cada arranque, así que casi siempre es
       el que ya está puesto. */
    void ponTema(String id) {
        LaunchTheme nuevo = LaunchTheme.de(id);
        if (nuevo == tema) return;
        tema = nuevo;
        getSharedPreferences("micartera_tema", Context.MODE_PRIVATE).edit().putString("tema", tema.id).apply();
        pintaTema();
        avisaArranque();
    }

    /* Entre el arranque de Android y el primer dibujo de la web se ve la WebView vacía y, detrás, la
       ventana. Capacitor pone la primera siempre en verde y la segunda sale del modo claro u oscuro
       del móvil: las dos, del color del tema. */
    private void pintaTema() {
        try {
            int color = ContextCompat.getColor(this, tema.color);
            getWindow().setBackgroundDrawable(new ColorDrawable(color));
            if (getBridge() != null && getBridge().getWebView() != null) getBridge().getWebView().setBackgroundColor(color);
            WindowInsetsControllerCompat barras = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            barras.setAppearanceLightStatusBars(tema.claro);
            barras.setAppearanceLightNavigationBars(tema.claro);
        } catch (Exception ignored) {}
    }

    /* Con qué estilo abre Android 12+ la PRÓXIMA vez. Se repite en cada arranque porque lo guarda el
       sistema, no la app: si lo pierde, se arregla solo. */
    private void avisaArranque() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        try { getSplashScreen().setSplashScreenTheme(tema.estilo); } catch (Exception ignored) {}
    }

    /* Orden del 22/12/2026: el móvil no gira y la tableta sí. El manifiesto bloquea a todos y aquí se
       suelta la tableta. */
    private void ponOrientacion() {
        boolean partida = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && isInMultiWindowMode();
        setRequestedOrientation(ScreenRotation.soloVertical(getResources().getConfiguration().smallestScreenWidthDp, partida)
                ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
    }

    // Un plegable pasa de móvil a tableta (y al revés) sin volver a abrir la app.
    @Override
    public void onConfigurationChanged(Configuration nueva) {
        super.onConfigurationChanged(nueva);
        ponOrientacion();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        stashGoto(intent);                           // punto 5: la app YA estaba abierta y tocas la noti
    }

    /* Las hijas de Inversiones y Recibos se dibujan dentro de la WebView. Android se queda el
       touchmove web no llega y la página solo empezaba a salir al soltar el dedo (prueba física
       2026-09-18). Mientras esa hija está abierta, este callback API 34 entrega el progreso real
       a la web. Fuera de ella se quita y el callback normal de Capacitor conserva Atrás. */
    void setEdgeBackEnabled(boolean enabled) {
        if (Build.VERSION.SDK_INT < 34) return;
        if (enabled && edgeBackCallback == null) {
            edgeBackCallback = EdgeBackApi34.register(this);
        } else if (!enabled && edgeBackCallback != null) {
            EdgeBackApi34.unregister(this, edgeBackCallback);
            edgeBackCallback = null;
        }
    }

    private void emitEdgeBack(String phase, float progress) {
        if (bridge == null) return;
        float p = Math.max(0f, Math.min(1f, progress));
        bridge.triggerWindowJSEvent("mcNativeEdgeBack",
                "{\"phase\":\"" + phase + "\",\"progress\":" + Float.toString(p) + "}");
    }

    /* Una recarga de la WebView no ejecuta el cleanup de React. Si ocurrió con una hija abierta,
       el callback podría sobrevivir sin oyente: antes de consumirlo exigimos la marca viva y,
       si el renderer no responde en 300 ms, lo soltamos y delegamos a Capacitor. */
    private void invokeEdgeBack() {
        if (bridge == null || bridge.getWebView() == null) {
            setEdgeBackEnabled(false);
            getOnBackPressedDispatcher().onBackPressed();
            return;
        }
        final android.webkit.WebView webView = bridge.getWebView();
        final boolean[] settled = { false };
        final Runnable handoff = () -> {
            if (settled[0]) return;
            settled[0] = true;
            setEdgeBackEnabled(false);
            getOnBackPressedDispatcher().onBackPressed();
        };
        webView.postDelayed(handoff, 300);
        webView.evaluateJavascript("Boolean(window.__mcNativeEdgeBackActive)", value -> {
            if (settled[0]) return;
            if ("true".equals(value)) {
                settled[0] = true;
                webView.removeCallbacks(handoff);
                emitEdgeBack("invoke", 1f);
            } else {
                handoff.run();
            }
        });
    }

    private static final class EdgeBackApi34 {
        static Object register(MainActivity activity) {
            OnBackAnimationCallback callback = new OnBackAnimationCallback() {
                @Override
                public void onBackStarted(BackEvent event) {
                    activity.emitEdgeBack("start", event.getProgress());
                }

                @Override
                public void onBackProgressed(BackEvent event) {
                    activity.emitEdgeBack("progress", event.getProgress());
                }

                @Override
                public void onBackCancelled() {
                    activity.emitEdgeBack("cancel", 0f);
                }

                @Override
                public void onBackInvoked() {
                    activity.invokeEdgeBack();
                }
            };
            activity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    // AndroidX usa DEFAULT y puede volver a registrar su callback al cambiar el
                    // foco. Mientras la hija está abierta, OVERLAY garantiza que el progreso siga
                    // llegando a su compositor; al cerrarla lo quitamos y Capacitor recupera Atrás.
                    OnBackInvokedDispatcher.PRIORITY_OVERLAY, callback);
            return callback;
        }

        static void unregister(MainActivity activity, Object callback) {
            activity.getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(
                    (OnBackInvokedCallback) callback);
        }
    }

    // Primero entregar el gesto a la WebView. El observador nunca decide quién lo consume.
    @Override
    public boolean dispatchTouchEvent(MotionEvent evento) {
        boolean atendido = super.dispatchTouchEvent(evento);
        if (cadencia != null) cadencia.observa(evento);
        return atendido;
    }

    @Override
    public void dump(String prefijo, FileDescriptor fd, PrintWriter salida, String[] args) {
        if (args != null && args.length == 2 && "fuvy-fps".equals(args[0])) {
            // Una instalación de pruebas anterior puede conservar una web
            // descargada. Seleccionar solo los recursos de esta APK y solo
            // para la sesión. No borrar la actualización ni guardar la ruta.
            if (BuildConfig.DEBUG && "local".equals(args[1])) {
                final com.getcapacitor.Bridge actual = getBridge();
                if (actual == null || actual.getWebView() == null || !hasWindowFocus()) {
                    salida.println("FUVY abre la app de pruebas");
                } else if ("public".equals(actual.getServerBasePath())) {
                    salida.println("FUVY recursos de la APK");
                } else {
                    actual.getWebView().evaluateJavascript(
                            "!navigator.onLine && document.hasFocus() && !!document.querySelector('.track')"
                            + " && !!document.querySelector('.botnav-tab.active[data-tour=inicio]')"
                            + " && !document.querySelector('.sheet-open,.settings-open,.bills-open,.profile-open')",
                            listo -> {
                                if ("true".equals(listo) && actual == getBridge() && hasWindowFocus()) {
                                    if (cadencia != null) cadencia.pausa();
                                    actual.setServerAssetPath("public");
                                }
                            });
                    salida.println("FUVY requiere estar sin Internet en Inicio. Repite para comprobar");
                }
                return;
            }
            if (cadencia != null) cadencia.diagnostico(salida, args[1]);
            else salida.println("FUVY WebView no disponible");
            return;
        }
        super.dump(prefijo, fd, salida, args);
    }

    @Override
    public void onPause() {
        if (cadencia != null) cadencia.pausa();
        super.onPause();
    }

    @Override
    public void onDestroy() {
        if (cadencia != null) cadencia.pausa();
        setEdgeBackEnabled(false);
        super.onDestroy();
    }

    // Guarda el deep-link en prefs; la web lo consume al volver a primer plano con
    // MiCartera.consumeGoto(). Dos orígenes: extra "mc_goto" de una notificación de gasto
    // (→ salta a la ficha) o el esquema micartera:// de la vuelta del banco (Open Banking):
    // micartera://bank?ok=1 → "bank|ok" · micartera://bank?msg=... → "bank|error|<msg>".
    private void stashGoto(Intent intent) {
        if (intent == null) return;
        String g = intent.getStringExtra("mc_goto");
        if (g == null || g.isEmpty()) {
            android.net.Uri u = intent.getData();
            if (u != null && "micartera".equals(u.getScheme()) && "bank".equals(u.getHost())) {
                String msg = u.getQueryParameter("msg");
                g = (msg != null && !msg.isEmpty()) ? "bank|error|" + msg : "bank|ok";
            }
        }
        if (g == null || g.isEmpty()) return;
        getSharedPreferences("micartera_goto", Context.MODE_PRIVATE)
                .edit().putString("pending", g).apply();
    }
}
