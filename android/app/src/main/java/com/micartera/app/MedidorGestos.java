package com.micartera.app;

import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.LongSparseArray;
import android.view.Choreographer;
import android.view.FrameMetrics;
import android.view.MotionEvent;
import android.view.SurfaceControl;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONException;
import java.io.PrintWriter;

/**
 * Muestra acotada en RAM, a petición por dumpsys. No se dibuja un contador encima de
 * la app: podría subir la frecuencia que queremos medir. Un pulso del reloj, un frame
 * de ventana, uno clasificado por SurfaceFlinger y una posición web son cosas distintas.
 */
@android.annotation.TargetApi(26)
final class MedidorGestos {
    static final int SEGUNDOS = 24;
    private static final long SEGUNDO = 1_000_000_000L;
    static final class Segundo {
        int toques, movimientos, hz = -1, modoHz = -1, preferida, alta, ahorro = -1, calor = -1;
        int pulsos, ventana, perdidos, sf, appTarde, sfTarde, fueraPlazo = -1, gpu = -1;
        int raf = -1, cambiosX = -1, cambiosY = -1, tareas = -1;
        int win33, uiTarde = -1, conTiempo;
        int vLect, vAlta, v30, vPide, vOtra, vHz = -1;
        long usoNs, asignadoNs;

        // Una categoría negativa o el valor por defecto (NaN) también son
        // lecturas. El cero puede indicar API inactiva y no permite concluir.
        void vista(float valor, boolean pide) {
            if (valor == 0 || Float.isInfinite(valor)) return;
            vLect++;
            boolean altaLeida = valor == View.REQUESTED_FRAME_RATE_CATEGORY_HIGH;
            if (altaLeida) vAlta++;
            if (valor > 0) {
                vHz = Math.round(valor);
                if (valor >= 29 && valor <= 31) v30++;
            }
            if (pide) {
                vPide++;
                if (!altaLeida) vOtra++;
            }
        }

        void intervalo(long anterior, long t, long previsto, int faltan) {
            // Una media de 30 fps también puede salir de una secuencia irregular.
            // Para buscar el patrón 1 de 4 del vídeo, excluir huecos de la sonda.
            long dt = t - anterior;
            if (anterior > 0 && faltan == 0 && dt >= 30_000_000L && dt <= 36_666_667L) win33++;
            if (previsto > 0) uiTarde = Math.max(0, uiTarde) + (t > previsto ? 1 : 0);
        }

        void clasificado(long usado, long asignado) {
            if (usado < 0 || asignado <= 0) return;
            usoNs += usado;
            asignadoNs += asignado;
            conTiempo++;
        }

        long mediaUs(long ns) { return conTiempo == 0 ? -1 : ns / conTiempo / 1000; }

        void coste(long plazo, long total, long grafica) {
            if (plazo <= 0) return;
            if (total >= 0) fueraPlazo = Math.max(0, fueraPlazo) + (total > plazo ? 1 : 0);
            if (grafica >= 0) gpu = Math.max(0, gpu) + (grafica > plazo ? 1 : 0);
        }
    }

    private final Window ventana;
    private final WebView web;
    private final CadenciaGestos politica;
    private final Handler hilo = new Handler(Looper.getMainLooper());
    private final Runnable fin = this::parar;
    private Segundo[] filas;
    private long inicio, anterior;
    private int completos, carril, esperaWeb;
    private boolean activo, conVentana, conSuperficie;
    private String modo;
    private Window.OnFrameMetricsAvailableListener escucha;
    private Runnable quitaSF;

    MedidorGestos(Window ventana, WebView web, CadenciaGestos politica) {
        this.ventana = ventana;
        this.web = web;
        this.politica = politica;
    }

    // Solo se reciben las modalidades enumeradas en CadenciaGestos.diagnostico.
    // En el cruce se mantiene la lista y se varían por separado la petición de
    // frecuencia y los dos relojes que podrían enmascarar una caída a 30 Hz.
    static boolean conLista(String modo) { return modo.startsWith("mixto"); }
    static boolean sinBucles(String modo) { return modo.contains("pasivo"); }
    static boolean sinPeticion(String modo) { return modo.equals("sin") || modo.endsWith("-sin"); }
    boolean control() { return activo && sinPeticion(modo); }

    static int segundo(long inicio, long t) {
        long dt = t - inicio;
        return dt < 0 || dt >= SEGUNDOS * SEGUNDO ? -1 : (int)(dt / SEGUNDO);
    }

    private Segundo fila(long t) {
        int i = segundo(inicio, t);
        return !activo || i < 0 ? null : filas[i];
    }

    void toque(int accion) {
        if (!activo) return;
        Segundo s = fila(System.nanoTime());
        if (s == null) return;
        if (accion == MotionEvent.ACTION_DOWN) s.toques++;
        if (accion == MotionEvent.ACTION_MOVE) s.movimientos++;
    }

    private final Choreographer.FrameCallback pulso = new Choreographer.FrameCallback() {
        public void doFrame(long t) {
            if (!activo) return;
            Segundo s = fila(t);
            if (s != null) {
                if (s.pulsos++ == 0) politica.estado(s);
            }
            Choreographer.getInstance().postFrameCallback(this);
        }
    };

    void inicia(String modo) {
        parar();
        this.modo = modo;
        final boolean pasivo = sinBucles(modo);
        final Segundo[] muestra = filas = new Segundo[SEGUNDOS];
        for (int i = 0; i < SEGUNDOS; ++i) {
            filas[i] = new Segundo();
            if (pasivo) filas[i].pulsos = -1;
        }
        completos = carril = 0;
        conVentana = conSuperficie = false;
        esperaWeb = -1;
        anterior = 0;
        activo = true;
        inicio = System.nanoTime();
        final LongSparseArray<Segundo> ids = new LongSparseArray<>();
        escucha = (w, m, perdidos) -> {
            if (filas != muestra || !activo) return;
            // Fecha del frame real, no del callback (pueden llegar varios juntos).
            long t = m.getMetric(FrameMetrics.VSYNC_TIMESTAMP);
            Segundo s = fila(t);
            if (s == null) return;
            s.perdidos += perdidos;
            if (t <= anterior) return;
            s.intervalo(anterior, t, m.getMetric(FrameMetrics.INTENDED_VSYNC_TIMESTAMP), perdidos);
            anterior = t;
            if (pasivo && s.ventana == 0) politica.estado(s);
            s.ventana++;
            // Muestra en el momento del aviso. Si hay cola puede corresponder
            // a un dibujo posterior al VSYNC con el que se agrupó esta fila.
            politica.observaVista(s);
            if (Build.VERSION.SDK_INT >= 31) {
                s.coste(m.getMetric(FrameMetrics.DEADLINE), m.getMetric(FrameMetrics.TOTAL_DURATION),
                        m.getMetric(FrameMetrics.GPU_DURATION));
            }
            if (Build.VERSION.SDK_INT >= 36 && conSuperficie) {
                long id = m.getMetric(FrameMetrics.FRAME_TIMELINE_VSYNC_ID);
                if (id >= 0) ids.put(id, s);
            }
        };
        try {
            ventana.addOnFrameMetricsAvailableListener(escucha, hilo);
            conVentana = true;
            if (Build.VERSION.SDK_INT >= 36) {
                quitaSF = Api36.escucha(web, ids);
                conSuperficie = true;
            }
        } catch (RuntimeException | LinkageError ignored) {}
        if (!pasivo) Choreographer.getInstance().postFrameCallback(pulso);
        // Handler trunca a ms y el inicio está en ns. Evitar que por una fracción
        // de ms la última fila parezca incompleta. fila() corta a los 24 s exactos.
        hilo.postDelayed(fin, SEGUNDOS * 1000L + 1);
        // Ningún texto procedente del cable ni de la pantalla pasa al código o a la salida.
        String js = SONDA.replace("DURACION", Integer.toString(SEGUNDOS))
                .replace("MEDIR_RAF", pasivo ? "false" : "true");
        // En una instalación sin cuenta las listas pueden no tener recorrido.
        // Solo en debug y por orden expresa. No se toca el estado de React ni
        // se crean movimientos. Al salir, incluso por tiempo, se quita la lista.
        if (BuildConfig.DEBUG && conLista(modo)) {
            js = js.replace("/* ENSAYO */", """
                const pg=el.querySelector('.page[data-pag="gastos"]');
                if(!nativo || !pg) return 0;
                muestra=document.createElement("div");
                muestra.setAttribute("aria-hidden","true");
                // Con Manrope, centrar el texto junto a números proporcionales
                // desplazaba el principio de cada fila hasta 11 px de pantalla.
                muestra.style.cssText="white-space:pre;line-height:64px;text-align:center;pointer-events:none;"
                    +"font-variant-numeric:tabular-nums;"
                    +"background:repeating-linear-gradient(transparent 0 63px,currentColor 63px 64px)";
                muestra.textContent=Array.from({length:160},(_,i)=>"Prueba de scroll · "+String(i+1).padStart(3,"0")).join(String.fromCharCode(10));
                pg.appendChild(muestra);
                """);
        }
        try {
            web.evaluateJavascript(js, r -> {
                if (filas != muestra) return;
                esperaWeb = (int)((System.nanoTime() - inicio) / 1_000_000);
                carril = "1".equals(r) ? 1 : "2".equals(r) ? 2 : 0;
            });
        } catch (RuntimeException ignored) {}
    }

    void parar() {
        if (!activo) return;
        activo = false;
        completos = (int)Math.min(SEGUNDOS, (System.nanoTime() - inicio) / SEGUNDO);
        hilo.removeCallbacks(fin);
        if (!sinBucles(modo)) Choreographer.getInstance().removeFrameCallback(pulso);
        if (conVentana) {
            try { ventana.removeOnFrameMetricsAvailableListener(escucha); } catch (RuntimeException ignored) {}
        }
        escucha = null;
        if (quitaSF != null) {
            try { quitaSF.run(); } catch (RuntimeException | LinkageError ignored) {}
            quitaSF = null;
        }
        final Segundo[] muestra = filas;
        try {
            web.evaluateJavascript("window.__mcFinFps && window.__mcFinFps()", r -> {
                if (muestra != filas || r == null || r.length() > 2048) return;
                try {
                    JSONArray res = new JSONArray(r);
                    if (res.length() != SEGUNDOS) return;
                    for (int i = 0; i < SEGUNDOS; i++) {
                        JSONArray f = res.getJSONArray(i);
                        muestra[i].raf = cuenta(f.getInt(0));
                        muestra[i].cambiosX = cuenta(f.getInt(1));
                        muestra[i].tareas = cuenta(f.getInt(2));
                        muestra[i].cambiosY = cuenta(f.getInt(3));
                    }
                } catch (JSONException ignored) {}
            });
        } catch (RuntimeException ignored) {}
    }

    static int cuenta(int valor) { return valor >= 0 && valor <= 1000 ? valor : -1; }

    void imprime(PrintWriter out) {
        if (filas == null) { out.println("FUVY sin muestra"); return; }
        out.println("FUVY " + modo + (activo ? " midiendo " + SEGUNDOS + " s" : " segundos=" + completos)
                + " API=" + Build.VERSION.SDK_INT + " carril=" + carril + " inicioWebMs=" + esperaWeb
                + " ventana=" + (conVentana ? 1 : 0) + " superficie=" + (conSuperficie ? 1 : 0));
        if (activo) return;
        out.println("FUVY s down move Hz modoHz pref alta ahorro calor pulso win perdidos SF appTarde sfTarde plazo GPU rAF X JS50 win33 uiTarde appUs topeUs Y vLect vAlta v30 vPide vOtra vHz");
        for (int i = 0; i < completos; ++i) {
            Segundo s = filas[i];
            out.println("FUVY " + i + " " + s.toques + " " + s.movimientos + " " + s.hz
                    + " " + s.modoHz + " " + s.preferida + " " + s.alta + " " + s.ahorro + " " + s.calor
                    + " " + s.pulsos + " " + s.ventana + " " + s.perdidos + " " + s.sf
                    + " " + s.appTarde + " " + s.sfTarde + " " + s.fueraPlazo + " " + s.gpu
                    + " " + s.raf + " " + s.cambiosX + " " + s.tareas + " " + s.win33 + " " + s.uiTarde
                    + " " + s.mediaUs(s.usoNs) + " " + s.mediaUs(s.asignadoNs) + " " + s.cambiosY
                    + " " + s.vLect + " " + s.vAlta + " " + s.v30 + " " + s.vPide + " " + s.vOtra + " " + s.vHz);
        }
    }

    // El compositor clasifica con retraso. Usar el ID del frame, no el segundo de entrega.
    @android.annotation.TargetApi(36)
    private static final class Api36 {
        static Runnable escucha(WebView web, LongSparseArray<Segundo> ids) {
            SurfaceControl.OnJankDataListenerRegistration reg = web.getRootSurfaceControl()
                    .registerOnJankDataListener(web.getContext().getMainExecutor(), datos -> {
                        for (SurfaceControl.JankData d : datos) {
                            long id = d.getVsyncId();
                            Segundo s = ids.get(id);
                            if (s == null) continue;
                            ids.remove(id);
                            s.sf++;
                            s.clasificado(d.getActualAppFrameTimeNanos(), d.getScheduledAppFrameTimeNanos());
                            int tipo = d.getJankType();
                            if ((tipo & SurfaceControl.JankData.JANK_APPLICATION) != 0) s.appTarde++;
                            if ((tipo & SurfaceControl.JankData.JANK_COMPOSER) != 0) s.sfTarde++;
                        }
                    });
            return () -> {
                try { reg.flush(); } finally { reg.removeAfter(0); }
            };
        }
    }

    // Solo se cuentan posiciones distintas, nunca se guardan coordenadas. El modo pasivo
    // deja que Chromium solicite sus propios fotogramas, sin un bucle rAF de diagnóstico.
    private static final String SONDA = """
        (()=>{
          const el=document.querySelector(".track");
          if(!el)return 0;
          const n=DURACION, raf=MEDIR_RAF, t=performance.now(), seg=()=>Math.floor((performance.now()-t)/1000);
          const nativo=el.classList.contains("track-nativo");
          const filas=Array.from({length:n},()=>[raf?0:-1,nativo?0:-1,-1,nativo?0:-1]);
          let id=0, x=el.scrollLeft, y=el.scrollTop, obs, muestra;
          /* ENSAYO */
          const cuadro=()=>{const i=seg(); if(i<n){filas[i][0]++; id=requestAnimationFrame(cuadro)}};
          const cambio=()=>{
            const i=seg(); if(i>=n)return;
            const a=el.scrollLeft, b=el.scrollTop;
            if(a!==x){x=a; filas[i][1]++}
            if(b!==y){y=b; filas[i][3]++}
          };
          if(raf) id=requestAnimationFrame(cuadro);
          if(nativo) el.addEventListener("scroll",cambio,{passive:true});
          try{if(window.PerformanceObserver&&PerformanceObserver.supportedEntryTypes.includes("longtask")){
            obs=new PerformanceObserver(l=>{for(const e of l.getEntries()){
              const i=Math.floor((e.startTime-t)/1000); if(i>=0&&i<n)filas[i][2]++;
            }});
            obs.observe({type:"longtask"});
            filas.forEach(f=>f[2]=0);
          }}catch(_){}
          const parar=()=>{
            cancelAnimationFrame(id);
            el.removeEventListener("scroll",cambio);
            if(obs)obs.disconnect();
            if(muestra)muestra.remove();
          };
          const reloj=setTimeout(parar,n*1000);
          window.__mcFinFps=()=>{clearTimeout(reloj); parar(); delete window.__mcFinFps; return filas};
          return nativo?1:2;
        })()
        """;
}
