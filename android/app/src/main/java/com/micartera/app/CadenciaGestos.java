package com.micartera.app;

import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.Display;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import java.io.PrintWriter;

/** Una preferencia de esta ventana, solo durante el arrastre y su inercia. El sistema
 *  conserva la última palabra. Nunca cambiar de resolución ni forzar un modo de pantalla. */
final class CadenciaGestos {
    private final Window ventana;
    private final WebView web;
    private final PowerManager energia;
    private final Handler hilo = new Handler(Looper.getMainLooper());
    private final Runnable retira = this::retirar;
    private long consulta, renovar;
    private int calor = -1;
    private boolean ahorro, sinLectura, activa, equilibraba, boost, solicitaWeb, restaurarWeb;
    private float anterior, pedido;
    private MedidorGestos medida;

    CadenciaGestos(Window ventana, WebView web) {
        this.ventana = ventana;
        this.web = web;
        energia = web.getContext().getSystemService(PowerManager.class);
    }

    static float preferida(float actual, float[] alternativas) {
        float hz = actual;
        for (float otra : alternativas) if (otra > hz) hz = otra;
        return hz;
    }

    static boolean permitido(boolean ahorro, int calor, boolean control) {
        return !control && !ahorro && calor < PowerManager.THERMAL_STATUS_MODERATE;
    }

    // No hacer consultas al sistema a 120 Hz. En una racha basta una por segundo.
    void muestrea() {
        long ahora = SystemClock.uptimeMillis();
        if (ahora < consulta) return;
        consulta = ahora + 1000;
        try {
            ahorro = energia.isPowerSaveMode();
            if (Build.VERSION.SDK_INT >= 29) calor = energia.getCurrentThermalStatus();
            sinLectura = false;
        } catch (RuntimeException e) {
            sinLectura = ahorro = true; // Si no conocemos la política de energía, conservarla.
            calor = -1;
        }
        // Si Chromium ya sustituyó nuestra petición, no recuperar la anterior al
        // acabar el gesto aunque la vista vuelva a HIGH por su cuenta.
        if (Build.VERSION.SDK_INT >= 35 && restaurarWeb) restaurarWeb = sigueAlta();
        if (activa && !permitido(ahorro, calor, false)) retirar();
    }

    // Los gestos enviados a la WebView por su depurador no pasan por
    // Activity.dispatchTouchEvent. Solo en este ensayo se simula la petición
    // de frecuencia. No simula un MotionEvent ni modifica los contadores.
    static boolean pruebaWeb(String modo, boolean debug, int api) {
        return debug && api >= 31 && "mixto-web".equals(modo);
    }

    static boolean lateral(float dx, float dy, float ancho, long ms) {
        return ancho > 0 && Math.abs(dx) > ancho * .12f && Math.abs(dy) < Math.abs(dx) * .68f
                && ms >= 40 && ms <= 350;
    }

    // Prueba por USB en la APK de depuración. No guarda las posiciones.
    // Una marca por apoyo permite emparejarlo con los avisos del carril.
    static final class EnsayoImpulso {
        static final long LIMITE_MS = 48000;
        private static final String ORDEN = "0123230110323210";
        private final long inicio;
        private final StringBuilder marcas = new StringBuilder();
        private int indice;
        private boolean lectura;
        private long dedo = -1;
        private float x, y;

        EnsayoImpulso(long inicio) { this.inicio = inicio; }

        static int modo(int i) { return ORDEN.charAt(i % ORDEN.length()) - '0'; }

        boolean vigente(long ahora) { return ahora >= inicio && ahora - inicio < LIMITE_MS; }

        void observa(CadenciaGestos sesion, MotionEvent e, int accion) {
            if (!vigente(SystemClock.uptimeMillis())) return;
            if (accion == MotionEvent.ACTION_DOWN) {
                dedo = -1;
                if (marcas.length() >= 192) return;
                marcas.append('-');
                x = e.getX();
                y = e.getY();
                dedo = e.getDownTime();
                return;
            }
            if (e.getPointerCount() != 1 || accion == MotionEvent.ACTION_CANCEL) dedo = -1;
            if (accion != MotionEvent.ACTION_UP || dedo != e.getDownTime()) return;
            dedo = -1;
            WebView web = sesion.web;
            if (!lateral(e.getX()-x, e.getY()-y, web.getWidth(), e.getEventTime()-e.getDownTime())) return;
            int k = marcas.length() - 1, modo = modo(indice++);
            if (modo == 0) { marcas.setCharAt(k, '0'); return; }
            Runnable corta = () -> {
                // Una orden de este apoyo nunca debe alcanzar el siguiente.
                if (sesion.ensayo != this || marcas.length() != k + 1
                        || !vigente(SystemClock.uptimeMillis()) || !web.hasWindowFocus()) return;
                try {
                    web.flingScroll(0, 0);
                    marcas.setCharAt(k, (char)('0' + modo));
                } catch (RuntimeException ignorada) { marcas.setCharAt(k, 'x'); }
            };
            if (modo == 1) corta.run();
            else if (modo == 2) sesion.hilo.post(corta);
            else web.postOnAnimation(corta);
        }
    }

    private EnsayoImpulso ensayo;

    // La última muestra del compositor puede adelantarse a touchend. Pedir
    // permiso durante el arrastre, sin bloquearlo. Nunca enviar posiciones a la
    // página ni cortar una lista, los filtros o la salida a Ajustes.
    static final class ImpulsoPagina {
        final long inicio;
        private final float x, y, ancho;
        private int sentido;
        private boolean permite, cerrado;

        ImpulsoPagina(long inicio, float x, float y, float ancho) {
            this.inicio = inicio;
            this.x = x;
            this.y = y;
            this.ancho = ancho;
        }

        boolean consultar(float actualX, float actualY, long ms) {
            if (cerrado || ancho <= 0) return false;
            float dx = actualX - x, dy = Math.abs(actualY - y);
            if (ms > 240 || (dy > ancho * .025f && dy >= Math.abs(dx) * .91f)) {
                cerrado = true;
                return false;
            }
            if (sentido != 0 || ms < 42 || Math.abs(dx) < ancho * .04f || dy >= Math.abs(dx) * .68f) return false;
            sentido = dx > 0 ? 1 : 2;
            return true;
        }

        void confirma(String mascara) {
            if (cerrado || sentido == 0) return;
            permite = "3".equals(mascara) || (sentido == 1 ? "1" : "2").equals(mascara);
        }

        boolean soltar(float actualX, float actualY, long ms) {
            if (cerrado) return false;
            cerrado = true;
            float dx = actualX - x;
            // Solo una pasada rápida o un recorrido suficiente para cambiar.
            return permite && ms <= 240 && (dx > 0 ? 1 : 2) == sentido
                    && lateral(dx, actualY - y, ancho, ms)
                    && (Math.abs(dx) > ancho * .20f || Math.abs(dx) * 700 > ancho * ms);
        }
    }

    private ImpulsoPagina pagina;

    private void observaPagina(MotionEvent e, int accion, EnsayoImpulso registro) {
        if (accion == MotionEvent.ACTION_DOWN) {
            pagina = new ImpulsoPagina(e.getDownTime(), e.getX(), e.getY(), web.getWidth());
            if (registro != null) {
                registro.dedo = registro.marcas.length() < 192 ? e.getDownTime() : -1;
                if (registro.dedo >= 0) registro.marcas.append('-');
            }
            return;
        }
        ImpulsoPagina gesto = pagina;
        if (gesto == null) return;
        if (e.getPointerCount() != 1 || accion == MotionEvent.ACTION_CANCEL
                || e.getDownTime() != gesto.inicio) {
            pagina = null;
            return;
        }
        long ms = e.getEventTime() - gesto.inicio;
        if (accion == MotionEvent.ACTION_MOVE && gesto.consultar(e.getX(), e.getY(), ms)) {
            try {
                web.evaluateJavascript("document.querySelector('.track-nativo')?.mcImpulso?.()||0",
                        gesto::confirma);
            } catch (RuntimeException ignorada) {} // Si no contesta a tiempo, sigue el ajuste normal.
        } else if (accion == MotionEvent.ACTION_UP) {
            if (!gesto.soltar(e.getX(), e.getY(), ms) || web.getWidth() != gesto.ancho) {
                pagina = null;
                return;
            }
            // Tras dispatchTouchEvent, sin esperar al próximo dibujo. Una
            // pulsación nueva o salir de la app invalida la orden pendiente.
            long limite = e.getEventTime() + 24;
            hilo.post(() -> {
                if (gesto != pagina) return;
                pagina = null;
                if (SystemClock.uptimeMillis() > limite || !web.hasWindowFocus()
                        || !web.isShown() || web.getWidth() != gesto.ancho) return;
                boolean aplicada = false;
                try {
                    web.flingScroll(0, 0);
                    aplicada = true;
                } catch (RuntimeException ignorada) {}
                if (registro != null && registro == ensayo && registro.dedo == gesto.inicio)
                    registro.marcas.setCharAt(registro.marcas.length() - 1, aplicada ? '2' : 'x');
            });
        }
    }

    void observa(MotionEvent evento) {
        int accion = evento.getActionMasked();
        EnsayoImpulso prueba = BuildConfig.DEBUG ? ensayo : null;
        if (prueba != null && !prueba.vigente(SystemClock.uptimeMillis())) prueba = null;
        if (prueba != null && !prueba.lectura) prueba.observa(this, evento, accion);
        else if (Build.VERSION.SDK_INT >= 31) observaPagina(evento, accion, prueba);
        if (medida != null) medida.toque(accion);
        if (Build.VERSION.SDK_INT < 31) return;
        if (accion == MotionEvent.ACTION_DOWN || (accion == MotionEvent.ACTION_MOVE
                && SystemClock.uptimeMillis() >= renovar)) {
            long ahora = SystemClock.uptimeMillis();
            renovar = ahora + 800;
            muestrea();
            if (!permitido(ahorro, calor, medida != null && medida.control())) return;
            if (!activa) pedir();
            // También se suelta si un sistema o un diálogo se queda el final del gesto.
            aplaza(1600);
        } else if (activa && (accion == MotionEvent.ACTION_UP || accion == MotionEvent.ACTION_CANCEL)) {
            aplaza(600);
        }
    }

    private void aplaza(int ms) {
        hilo.removeCallbacks(retira);
        hilo.postDelayed(retira, ms);
    }

    @android.annotation.TargetApi(31)
    private void pedir() {
        activa = true;
        if (Build.VERSION.SDK_INT >= 35) {
            try {
                anterior = web.getRequestedFrameRate();
                web.setRequestedFrameRate(View.REQUESTED_FRAME_RATE_CATEGORY_HIGH);
                solicitaWeb = true;
                restaurarWeb = anterior != View.REQUESTED_FRAME_RATE_CATEGORY_HIGH && sigueAlta();
            } catch (RuntimeException | LinkageError ignored) {}
            try {
                if (!ventana.getFrameRateBoostOnTouchEnabled()) {
                    ventana.setFrameRateBoostOnTouchEnabled(true);
                    boost = true;
                }
            } catch (RuntimeException | LinkageError ignored) {}
            try {
                if (ventana.isFrameRatePowerSavingsBalanced()) {
                    ventana.setFrameRatePowerSavingsBalanced(false);
                    equilibraba = true;
                }
            } catch (RuntimeException | LinkageError ignored) {}
        }
        try {
            WindowManager.LayoutParams p = ventana.getAttributes();
            Display pantalla = web.getDisplay();
            if (pantalla == null || p.preferredDisplayModeId != 0 || p.preferredRefreshRate != 0) return;
            Display.Mode modo = pantalla.getMode();
            float hz = preferida(modo.getRefreshRate(), modo.getAlternativeRefreshRates());
            if (hz <= 60) return;
            pedido = p.preferredRefreshRate = hz;
            ventana.setAttributes(p);
        } catch (RuntimeException | LinkageError ignored) {}
    }

    @android.annotation.TargetApi(35)
    private boolean sigueAlta() {
        try { return web.getRequestedFrameRate() == View.REQUESTED_FRAME_RATE_CATEGORY_HIGH; }
        catch (RuntimeException | LinkageError ignored) { return false; }
    }

    // AwContents puede volver a escribir la preferencia al dibujar. Leer el
    // campo local durante el diagnóstico, sin invalidar la vista ni forzar HIGH.
    void observaVista(MedidorGestos.Segundo s) {
        if (Build.VERSION.SDK_INT < 35) return;
        try { s.vista(web.getRequestedFrameRate(), solicitaWeb); }
        catch (RuntimeException | LinkageError ignored) {}
    }

    private void retirar() {
        hilo.removeCallbacks(retira);
        if (!activa) return;
        activa = false;
        if (Build.VERSION.SDK_INT >= 35) {
            try {
                if (restaurarWeb && sigueAlta()) web.setRequestedFrameRate(anterior);
            } catch (RuntimeException | LinkageError ignored) {}
            try {
                if (boost) ventana.setFrameRateBoostOnTouchEnabled(false);
            } catch (RuntimeException | LinkageError ignored) {}
            try {
                if (equilibraba) ventana.setFrameRatePowerSavingsBalanced(true);
            } catch (RuntimeException | LinkageError ignored) {}
            solicitaWeb = restaurarWeb = boost = equilibraba = false;
        }
        try {
            WindowManager.LayoutParams p = ventana.getAttributes();
            if (pedido != 0 && p.preferredRefreshRate == pedido) {
                p.preferredRefreshRate = 0;
                ventana.setAttributes(p);
            }
        } catch (RuntimeException ignored) {}
        pedido = 0;
    }

    void estado(MedidorGestos.Segundo s) {
        muestrea();
        s.ahorro = sinLectura ? -1 : ahorro ? 1 : 0;
        s.calor = calor;
        s.alta = solicitaWeb ? 1 : 0;
        s.preferida = Math.round(pedido);
        try {
            Display pantalla = web.getDisplay();
            if (pantalla != null) {
                s.hz = Math.round(pantalla.getRefreshRate());
                s.modoHz = Math.round(pantalla.getMode().getRefreshRate());
            }
        } catch (RuntimeException ignored) {}
    }

    void pausa() {
        pagina = null;
        ensayo = null;
        retirar();
        if (medida != null) medida.parar();
    }

    // Solo por la consola de diagnóstico de Android. No hay intent, URL ni puente web.
    void diagnostico(PrintWriter salida, String orden) {
        if (Build.VERSION.SDK_INT < 26) {
            salida.println("FUVY requiere API 26");
            return;
        }
        if (BuildConfig.DEBUG && ("impulso".equals(orden) || "impulso-ver".equals(orden))
                && web.hasWindowFocus()) {
            pagina = null;
            ensayo = new EnsayoImpulso(SystemClock.uptimeMillis());
            ensayo.lectura = "impulso-ver".equals(orden);
            salida.println("FUVY " + orden + " durante 48 s");
            return;
        }
        if (BuildConfig.DEBUG && "impulso-fin".equals(orden)) {
            salida.println("FUVY impulso " + (ensayo == null ? "inactivo" : ensayo.marcas));
            ensayo = null;
            return;
        }
        if (medida == null) medida = new MedidorGestos(ventana, web, this);
        switch (orden) {
            case "sin":
            case "con":
            case "pasivo":
            case "mixto":
            case "mixto-sin":
            case "mixto-pasivo":
            case "mixto-pasivo-sin":
            case "mixto-web":
                if (!BuildConfig.DEBUG && MedidorGestos.conLista(orden)) {
                    salida.println("FUVY la lista temporal requiere la app de pruebas");
                    return;
                }
                if (!web.hasWindowFocus()) {
                    salida.println("FUVY abre la app en primer plano");
                    return;
                }
                retirar();
                medida.inicia(orden);
                if (pruebaWeb(orden, BuildConfig.DEBUG, Build.VERSION.SDK_INT)) {
                    muestrea();
                    if (permitido(ahorro, calor, false)) {
                        pedir();
                        aplaza(6000);
                    }
                }
                break;
            case "parar": pausa(); break;
            case "borrar": pausa(); medida = null; break;
            case "leer": break;
            default: salida.println("FUVY sin | con | pasivo | parar | leer | borrar"); return;
        }
        if (medida != null) medida.imprime(salida);
        else salida.println("FUVY borrado");
    }
}
