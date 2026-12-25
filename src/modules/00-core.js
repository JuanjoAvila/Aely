/* ============================================================
   AELY v3 — fuente JSX (se compila con runtime clásico)
   ============================================================ */
const { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, useDeferredValue } = React;

/* ---------- CONFIG ---------- */
const CONFIG = {
  PAGE_SIZE: 12,
  TR_INJECTION: 1500,          // €/mes que entran al efectivo de TR con la nómina (1000 caprichos + 500 colchón). Los 50 del FTSE van aparte (manual).
  // --- Supabase (Fase 1). La anon key es pública por diseño (va protegida con RLS). ---
  SUPABASE_URL: "https://sfyfjagbnhbplrljpbvh.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNmeWZqYWdibmhicGxybGpwYnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3NzYyODAsImV4cCI6MjA5NzM1MjI4MH0.umMHOZanC4aRSBqiNAjsegyXxcZ-Q-g2oTQtS1JXzZk",
  APP_VERSION: "dev",          // lo sella el CI en cada deploy (scripts/stamp-version.mjs)
  SENTRY_DSN: "",              // opcional: inyectar SENTRY_DSN en CI (scripts/build-app.mjs)
  // Captcha de altas (Cloudflare Turnstile, #826 fila 14). APAGADO mientras esté vacío: no se carga
  // nada de fuera ni se manda token. Encenderlo son TRES cosas a la vez, o el alta se rompe:
  // la clave de sitio aquí, `challenges.cloudflare.com` en script-src y frame-src de la CSP
  // (src/shell.html) y el captcha activado en Supabase → Auth con la clave secreta.
  TURNSTILE_SITE_KEY: "",
};

/* ---------- Entitlements (0036, camino-a-vender §5): de SOLO LECTURA y con la bandera APAGADA ----------
   `ent` es la fila de public.entitlements del usuario (o null si no hay). Con ACCESO_DE_PAGO=false
   devuelve true siempre: hoy nada cambia para nadie. Cuando se encienda: plan de pago activo, o prueba
   activa con trial_hasta en el futuro. El cliente nunca escribe esa tabla (RLS: solo service_role). */
const ACCESO_DE_PAGO = false;
function tieneAcceso(ent, ahoraMs){
  if(!ACCESO_DE_PAGO) return true;
  if(!ent || ent.estado!=="activo") return false;
  if(ent.plan==="pro" || ent.plan==="gratis") return true;
  if(ent.plan!=="prueba" || !ent.trial_hasta) return false;
  const fin=Date.parse(ent.trial_hasta);
  return Number.isFinite(fin) && fin>(ahoraMs==null?Date.now():ahoraMs);
}

/* ---------- iOS (iPad/iPhone): ramas propias de fluidez (08/12/2026) ----------
   «En el iPad va como el culo, sin el pulido de Android» (08/12). Lo que se afina para el iPad va
   detrás de esto o de la clase `html.mc-ios`, para que Android siga EXACTAMENTE con lo que se midió
   en su móvil. Cuatro señales porque ninguna sola vale: la app nativa (Capacitor), el Safari del
   iPad que se presenta como un Mac (`MacIntel` con pantalla táctil), el UA de iPhone/iPad y
   `-webkit-touch-callout`, que solo existe en iOS (el mismo criterio que usa shell.html). */
var _mcIOS=null;
function mcIsIOS(){
  if(_mcIOS!=null) return _mcIOS;
  var si=false;
  try{
    var n=navigator, ua=n.userAgent||"";
    si=!!(window.Capacitor&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==="ios")
      || /iPad|iPhone|iPod/.test(ua)
      || (n.platform==="MacIntel" && n.maxTouchPoints>1)
      || !!(window.CSS&&CSS.supports&&CSS.supports("-webkit-touch-callout","none"));
  }catch(e){}
  _mcIOS=si;
  return si;
}
try{ if(mcIsIOS()) document.documentElement.classList.add("mc-ios"); }catch(e){}

/* ---------- Muelle estilo Apple (solo iOS, 08/12/2026) ----------
   «Que fluya como en Android pero con animaciones de Apple, que se note premium» (08/12). Apple no
   anima con curvas fijas sino con muelles: el panel SALE con la velocidad que llevaba el dedo y
   frena solo, sin el parón inicial de una curva. CSS no tiene muelles, pero `linear()` (Safari
   17.2) acepta la curva muestreada punto a punto, y así la sigue moviendo el compositor (120 Hz en
   ProMotion) y no el rAF del hilo principal, que en WebKit va a 60.
   `v0` = velocidad de salida en recorridos por duración (2,25 es la pendiente con la que sale la
   cubic-bezier(.32,.72,0,1) de siempre); tope 9 = la rigidez: más rápido se pasaría del destino.
   `rebote` (0..1) deja pasarse un pelo y volver, solo para lo pequeño (el toque): en un panel a
   pantalla completa pasarse enseña el borde de lo que hay detrás. Sin `linear()`, la curva de
   siempre. La variable `--mc-muelle` de shell.html es esta misma con v0=2,25, ya calculada. */
var _mcMuelleCache={}, _mcLinearOk=null;
function mcMuelle(v0, rebote){
  if(_mcLinearOk==null){
    try{ _mcLinearOk=!!(window.CSS&&CSS.supports&&CSS.supports("transition-timing-function","linear(0, 1)")); }catch(e){ _mcLinearOk=false; }
  }
  if(!_mcLinearOk) return rebote?"cubic-bezier(.3,1.25,.5,1)":"cubic-bezier(.32,.72,0,1)";
  var z=rebote?Math.max(.4,1-rebote):1;
  // Rigidez elegida para que a la duración le quede <0,1 % por recorrer: el final no se ve como corte.
  var w=z>=1?9:7/z;
  v0=Math.round(Math.max(0,Math.min(w,v0==null?2.25:v0))*4)/4;
  var k=v0+"|"+z;
  if(_mcMuelleCache[k]) return _mcMuelleCache[k];
  var pts=[], i, t, e, x, wd=w*Math.sqrt(Math.max(0,1-z*z));
  for(i=0;i<=32;i++){
    t=i/32; e=Math.exp(-z*w*t);
    x=z>=1 ? 1-(1+(w-v0)*t)*e : 1-e*(Math.cos(wd*t)+((z*w-v0)/wd)*Math.sin(wd*t));
    pts.push(i===32?1:Math.round(x*10000)/10000);
  }
  return (_mcMuelleCache[k]="linear("+pts.join(",")+")");
}

/* ---------- Respuesta al toque estilo Apple (solo iOS, 08/12/2026) ----------
   En Android cada toque vibra (`mcTickHaptic`); el iPad no tiene motor de vibración y el toque se
   quedaba mudo. Lo visual sustituye al háptico: pestañas, botones y tarjetas encogen a 0,97 al
   posar el dedo y vuelven con un rebote de muelle al soltar, como los botones de iOS.
   - Con `scale` (la propiedad suelta) y WAAPI: no pisa el `transform` ni las transiciones que ya
     tenga cada elemento, y lo compone la GPU.
   - Espera 60 ms antes de encoger: si el dedo arranca un scroll o un swipe, no parpadea nada
     (lo mismo que hace iOS con los toques dentro de una lista).
   - Fuera lo que ya encoge por su cuenta con `:active` (filas, teclado, el +…) y lo grande: un
     panel entero encogiendo no es un botón, es un mareo.
   Un solo oyente pasivo en el documento: no hace esperar al scroll. */
(function(){
  try{
    if(!mcIsIOS()) return;
    var SEL='button,[role="button"],.botnav-tab,.chip,.v4-seg-btn,.v4-tocable';
    var FUERA='.botnav-fab,.v4-keys button,.v4-bs-chip,.ae-opt,.ae-quitar,.rpt-btn,.v4-goal,.dbx-tile,.v4-mov,.v4-charge,.rpt-row,.v4-nogoal-row,[disabled],[aria-disabled="true"]';
    var el=null, anim=null, reloj=0, x0=0, y0=0;
    var quieto=function(){
      var d=document.documentElement;
      return d.classList.contains("reduce-motion") || (typeof mcReduced==="function" && mcReduced());
    };
    var suelta=function(rebota){
      if(reloj){ clearTimeout(reloj); reloj=0; }
      var t=el, a=anim; el=null; anim=null;
      if(!t) return;
      var desde=".97";
      if(a){ try{ var s=getComputedStyle(t).scale; if(s&&s!=="none") desde=s; a.cancel(); }catch(e){} }
      try{
        // Sin encoger aún (toque rápido): el gesto entero de golpe, para que el toque se note.
        t.animate(a?[{scale:desde},{scale:"1"}]:[{scale:"1"},{scale:".97",offset:.3},{scale:"1"}],
          {duration:a?420:360,easing:rebota?mcMuelle(0,.3):mcMuelle(4)});
      }catch(e){}
    };
    document.addEventListener("touchstart",function(e){
      if(el) suelta(false);
      if(!e.touches||e.touches.length!==1||quieto()) return;
      var t=e.target&&e.target.closest?e.target.closest(SEL):null;
      if(!t||t.closest(FUERA)||typeof t.animate!=="function") return;
      if(t.offsetHeight>200) return;
      el=t; x0=e.touches[0].clientX; y0=e.touches[0].clientY;
      reloj=setTimeout(function(){
        reloj=0;
        if(!el) return;
        try{ anim=el.animate([{scale:"1"},{scale:".97"}],{duration:200,easing:mcMuelle(4),fill:"forwards"}); }catch(e){}
      },60);
    },{passive:true,capture:true});
    document.addEventListener("touchmove",function(e){
      if(!el||!e.touches||!e.touches[0]) return;
      // Se ha convertido en scroll o en swipe: vuelve sin rebote y sin el toque rápido.
      if(Math.abs(e.touches[0].clientX-x0)>10||Math.abs(e.touches[0].clientY-y0)>10){
        if(!anim){ if(reloj){ clearTimeout(reloj); reloj=0; } el=null; return; }
        suelta(false);
      }
    },{passive:true,capture:true});
    document.addEventListener("touchend",function(){ if(el) suelta(true); },{passive:true,capture:true});
    document.addEventListener("touchcancel",function(){ if(el) suelta(false); },{passive:true,capture:true});
  }catch(e){}
})();

/* ---------- Rendimiento: trabajo no urgente tras el primer pintado ---------- */
/* CON LA ARDILLA DE LA CARGA EN EL AIRE NO ENTRA NADA PESADO (22/12/2026, la primera apertura tras
   actualizar). `__mcVuelo` la lleva el final de shell.html: 1 desde que la carga empieza a irse y 2 al
   posarse, o al irse sin voltereta; tiene su propio tope, así que lo que espera aquí siempre acaba entrando. */
function mcAlPosarse(fn){
  if(window.__mcVuelo===2||(!window.__mcVuelo&&!document.getElementById("mc-load"))) fn();
  else window.addEventListener("mc-suelo",fn,{once:true});
}
// Para la cadena de una promesa. Un fotograma después de posarse: a ella se la ve ya quieta en su botón antes
// de que los datos repinten la app entera. El reloj es por si no hay fotogramas (segundo plano). Sin nada que esperar
// devuelve `v` tal cual, no una promesa: quien la llama sin `v` sabe así si le toca esperar.
function mcEnTierra(v,acuse){
  const w=window.__mcVuelo;
  if(w!==1) return acuse||!w||!mcMoviendo(900)?v:new Promise(mcEnCalma).then(()=>v);
  return new Promise(function(ok){ mcAlPosarse(function(){
    requestAnimationFrame(function(){ setTimeout(ok,0); }); setTimeout(ok,250);
  }); }).then(()=>mcEnTierra(v,acuse));
}
/* NI ENCIMA DE SU PRIMER GESTO (24/12/2026, en vídeo: desliza a 0,3 s de irse la carga y la pantalla le sigue 95 ms
   tarde, con dos saltos de un tercio). Lo que esperaba a la ardilla caía justo entonces. Recién abierta la app, con el
   dedo puesto o la pantalla aún moviéndose, espera a que pare y sale de uno en uno, con aire para pintar entre medias.
   Nada se queda sin hacer: a los 4 s le basta una pausa corta, a los 8 sale aunque siga tocando, y al esconder la app
   sale todo a la vez (Android puede cerrarla ahí, y con la bajada sin aplicar no se sube lo que acabe de apuntar). */
const _mcCola=[];
let _mcReloj=0;   // uno solo: con dos, lo que llegaba al vaciarse la cola salía pegado a lo anterior
function mcEnCalma(fn){ _mcCola.push([fn,Date.now()]); if(!_mcReloj) _mcSale(); }
function _mcSale(){
  clearTimeout(_mcReloj); _mcReloj=0;
  const x=_mcCola[0]; if(!x) return;
  const edad=Date.now()-x[1];
  _mcReloj=setTimeout(_mcSale,50);   // antes de hacer nada: si una falla, las de detrás salen igual
  if(document.hidden||edad>8000||!mcMoviendo(edad<4000?900:450)){ _mcCola.shift(); x[0](); }
}
/* Sin `requestIdleCallback` (Safari y la WebView de iOS no lo traen, medido 08/12) esto era un
   `setTimeout(fn,16)`: las ~28 tareas «para cuando haya hueco» salían todas a la vez al arrancar,
   encima de los primeros gestos. En el banco, el reposo de Inicio recién abierto daba frames de
   115 ms en el iPad y 0 en Android; 4 s después, 0 en los dos. Ahora esperan a 1,2 s después de
   quitar el splash y salen de una en una, con aire entre medias. Chromium (Android) sigue por
   `requestIdleCallback` y no pasa nunca por la cola. */
var _mcIdleCola=[], _mcIdleAbierta=false, _mcIdleArmada=false, _mcIdleEnCurso=false, _mcSplashFueraEn=0;
try{ if(typeof requestIdleCallback!=="function") window.addEventListener("mc-splash-gone",function(){ _mcSplashFueraEn=Date.now(); },{once:true}); }catch(e){}
function _mcIdleBombea(){
  if(_mcIdleEnCurso||!_mcIdleAbierta||!_mcIdleCola.length) return;
  _mcIdleEnCurso=true;
  setTimeout(function(){
    _mcIdleEnCurso=false;
    // El tope de 6 s puede abrir la cola con la carga aún puesta: lo que quede sigue al posarse la ardilla. En WebKit
    // se montaban Apuntar, Deudas y Metas con ella en el aire (22/12).
    const e=mcEnTierra();
    if(e){ e.then(_mcIdleBombea); return; }
    var fn=_mcIdleCola.shift();
    // Un fallo de una tarea no puede atascar a las que vienen detrás; se relanza aparte para que
    // siga llegando al registro de errores como antes.
    try{ fn(); }catch(e){ setTimeout(function(){ throw e; },0); }
    _mcIdleBombea();
  }, 60);
}
function _mcIdleAbre(){ _mcIdleAbierta=true; _mcIdleBombea(); }
// Los relojes se arman con la PRIMERA tarea, no al cargar: así no hay temporizadores sueltos donde
// nadie encola nada.
function _mcIdleArma(){
  if(_mcIdleArmada) return;
  _mcIdleArmada=true;
  try{
    if(window.__mcSplashGone||!document.getElementById("mc-load")){
      // Sin marca pero con el splash ya fuera: es otro oyente del MISMO aviso, que corre antes que el
      // nuestro. Para él el splash se fue ahora mismo.
      var desde=_mcSplashFueraEn||(window.__mcSplashGone?Date.now():0);
      setTimeout(_mcIdleAbre, desde?Math.max(0,desde+1200-Date.now()):0);
      return;
    }
    window.addEventListener("mc-splash-gone",function(){ setTimeout(_mcIdleAbre,1200); },{once:true});
    // Tope: si el splash no avisa nunca, la cola no se queda cerrada para siempre.
    setTimeout(_mcIdleAbre,6000);
  }catch(e){ _mcIdleAbre(); }
}
function mcScheduleIdle(fn, timeoutMs, modo){
  timeoutMs=timeoutMs||2500;
  try{
    if(typeof requestIdleCallback==="function"){
      // El hueco puede tocar (o vencer su plazo) en plena voltereta o con él deslizando: entonces se pide otro después.
      // La primera lectura de la nube no: se pide ya, y es su respuesta la que espera (`mcEnTierra`).
      requestIdleCallback(modo==="arranque"?fn:function(d){
        const e=mcEnTierra();
        if(e) e.then(()=>mcScheduleIdle(fn,timeoutMs)); else fn(d);
      },{timeout:timeoutMs});
      return;
    }
  }catch(e){ setTimeout(fn, 16); return; }
  // Lo que el splash ESPERA no puede ir a una cola que solo se abre después de quitarlo (08/12): el
  // primer pull de la nube caía aquí, el splash lo aguardaba hasta su tope de 1,8 s y se iba sin
  // él, con las cifras saltando ya a la vista. En WebKit, 2151 ms de splash frente a 1205 en beta.
  if(modo==="arranque"){ setTimeout(fn, 16); return; }
  _mcIdleCola.push(fn);
  _mcIdleArma();
  _mcIdleBombea();
}

/* Gastos necesita saber si es la pestaña activa (para heavyOk y reset de chips), pero eso NO
   puede viajar como prop: cada cambio de `active` reconstruía Expenses entero justo al aterrizar
   el gesto, y eso era la asimetría «Deudas→Gastos lag / Deudas→Cartera fluido» (el destino
   Cartera no toca Gastos; el destino Gastos sí, vía `gastosActiva` en el memo). Bus + ref: el
   árbol de Gastos se queda quieto; solo corren efectos baratos si hace falta. */
var _mcGastosActive=false;
var _mcGastosActiveCbs=[];
function mcSetGastosActive(on){
  on=!!on;
  if(_mcGastosActive===on) return;
  _mcGastosActive=on;
  for(var i=0;i<_mcGastosActiveCbs.length;i++){
    try{ _mcGastosActiveCbs[i](on); }catch(e){}
  }
}
function mcOnGastosActive(cb){
  if(typeof cb!=="function") return function(){};
  _mcGastosActiveCbs.push(cb);
  try{ cb(_mcGastosActive); }catch(e){}
  return function(){
    var i=_mcGastosActiveCbs.indexOf(cb);
    if(i>=0) _mcGastosActiveCbs.splice(i,1);
  };
}

/* CUÁNDO TERMINÓ LA ÚLTIMA LECTURA DE GASTOS DE LA NUBE (19/10/2026). Antes lo decía solo
   `state.lastSync`, y por eso cada vuelta a primer plano rehacía el estado entero aunque la nube no
   trajera nada nuevo: un frame de 150-300 ms con un histórico grande. Ahora una lectura sin
   cambios deja el estado como estaba y avisa por aquí, que es lo que necesitan el widget (tiene
   que recibir la prueba de lectura, FIN-05) y la línea «Última sincronización» de Gastos. */
var _mcLecturaNube=0;
var _mcLecturaNubeCbs=[];
function mcSetLecturaNube(ms){
  _mcLecturaNube=ms;
  for(var i=0;i<_mcLecturaNubeCbs.length;i++){
    try{ _mcLecturaNubeCbs[i](ms); }catch(e){}
  }
}
function mcOnLecturaNube(cb){
  if(typeof cb!=="function") return function(){};
  _mcLecturaNubeCbs.push(cb);
  try{ cb(_mcLecturaNube); }catch(e){}
  return function(){
    var i=_mcLecturaNubeCbs.indexOf(cb);
    if(i>=0) _mcLecturaNubeCbs.splice(i,1);
  };
}

/* B2 — Cartera necesita el mismo aviso «eres la activa» que Gastos, y por el MISMO motivo: si
   viaja como prop, entrar en Cartera reconstruye el árbol encima del gesto. El count-up no puede
   engancharse al montaje (las pestañas vecinas se premontan) ni a IntersectionObserver (los
   paneles desplazados salen «visibles»). El bus ya existía para Gastos; aquí se replica. No toca
   el carrusel ni los gestos — solo el mismo useEffect de tab que ya llama a mcSetGastosActive. */
var _mcCarteraActive=false;
var _mcCarteraActiveCbs=[];
function mcSetCarteraActive(on){
  on=!!on;
  if(_mcCarteraActive===on) return;
  _mcCarteraActive=on;
  for(var i=0;i<_mcCarteraActiveCbs.length;i++){
    try{ _mcCarteraActiveCbs[i](on); }catch(e){}
  }
}
function mcOnCarteraActive(cb){
  if(typeof cb!=="function") return function(){};
  _mcCarteraActiveCbs.push(cb);
  try{ cb(_mcCarteraActive); }catch(e){}
  return function(){
    var i=_mcCarteraActiveCbs.indexOf(cb);
    if(i>=0) _mcCarteraActiveCbs.splice(i,1);
  };
}

/* Le dice al SPLASH de entrada que ya puede irse: lo que se vea a partir de ahora es lo bueno.
   El vigilante vive al final de shell.html y no depende de esto para retirarse (tiene un tope de
   1,8 s), así que llamar de más es gratis y no llamar nunca solo devuelve el comportamiento viejo.
   Idempotente a propósito: lo llaman varios caminos (sin nube, sin sesión, candado, alta, y el
   final del primer pull de la nube) y ninguno sabe de los demás.
   Emite `mc-boot-ready` para que Inicio pueda quitar los esqueletos (B4) sin sondear. */
function mcBootReady(){
  try{
    if(window.__mcBootReady) return;
    window.__mcBootReady=true;
    window.dispatchEvent(new Event("mc-boot-ready"));
  }catch(e){}
}

/* EJE DE UN GESTO: "x", "y" o null (todavía no está claro).
   Lo comparten el swipe horizontal entre pestañas (11-app-main.js) y el vertical de Plan
   (14-v4-screens.js). Vive AQUÍ y no duplicado en cada uno porque tenerlo por duplicado es
   exactamente lo que se rompió: dos gestos decidiendo por su cuenta sobre el mismo dedo.

   Antes se decidía por proporción (|ddx| > |ddy|·1,25) en cuanto el dedo pasaba de 10 px. Pero el
   pulgar de una mano que agarra el móvil sale primero de lado y baja después: a los 10 px, un
   tirón hacia abajo lleva 4 px de lado y 1 hacia abajo, así que se declaraba HORIZONTAL para
   siempre. Medido el 4/8 a mitad de una lista de Deudas, bajando 190 px: con 80 px de deriva la
   app se iba a la pestaña de Gastos («al ir hacia abajo se vuelve loco y cambia también de tabs»)
   y con 40-60 px el scroll se quedaba muerto sin más («hay un stopper... como un muro invisible»).

   Ahora un eje tiene que sacarle VENTAJA CLARA al otro en píxeles, no en proporción. Un desliz
   horizontal de verdad la saca a los ~12 px —igual de rápido que antes—, y una bajada con deriva
   ya no gana por haber salido de lado. Si el dedo va en diagonal exacta no gana nadie y se queda
   el scroll del navegador, que es lo que el usuario espera. */
const GEST_LEAD=12;   // px de ventaja de un eje sobre el otro para reclamarlo
const GEST_MAX=64;    // sin ventaja clara a esta distancia, decide el mayor (no dejar el gesto colgado)
function gestureAxis(ddx,ddy){
  const ax=Math.abs(ddx), ay=Math.abs(ddy);
  if(ax-ay>=GEST_LEAD) return "x";
  if(ay-ax>=GEST_LEAD) return "y";
  if(Math.max(ax,ay)>=GEST_MAX) return ax>ay?"x":"y";
  return null;
}

// SEC-03: un error puede contener el movimiento completo o una credencial. Soporte conserva
// clases cerradas; el texto libre solo se admite en el feedback que el usuario decide enviar.
function mcLogCode(err){
  const msg=String((err&&(err.code||err.message))||err||"");
  const sql=msg.match(/\b(23505|23503|23502|42501|42703|42P01|PGRST116|PGRST204|PGRST301)\b/);
  if(sql) return sql[1];
  const http=msg.match(/\b(?:EB|HTTP)\s+([45]\d{2})\b/i);
  if(http) return "http_"+http[1];
  if(/timeout|abort/i.test(msg)) return "timeout";
  if(/network|fetch/i.test(msg)) return "network";
  return "unavailable";
}
/* El toast de un fallo: una frase traducida, nunca el `e.message` crudo (salían «✕ Failed to
   fetch», «✕ Edge Function returned a non-2xx status code» o el castellano de la nube con la app
   en inglés — auditoría 14/11/2026). Los casos que el usuario puede arreglar tienen su frase; el
   resto, la genérica. Un error lanzado con una clave de LANG por mensaje se traduce, y uno que ya
   viene traducido (`throw new Error(t("exp_pull_invalid"))`) se enseña tal cual.
   El detalle va a la consola como clase cerrada (`mcLogCode`, SEC-03), no a la pantalla. */
// `generica`: la frase de reserva de ese sitio (p. ej. que lo que falló es la nube).
function errTxt(e,generica){
  const m=String((e&&e.message)||e||"");
  // `c`: el código de GoTrue (signup_disabled, over_email_send_rate_limit, captcha_failed...).
  const c=String((e&&typeof e==="object"&&e.code)||"");
  try{ console.warn("toast:",mcLogCode(e)); }catch(_){}
  if(m&&Object.values(LANG[CURLANG]||LANG.es).indexOf(m)>=0) return "✕ "+m;
  const k=LANG.es[m]!=null?m
    // El freno de nuestras Edge Functions: supabase-js solo lo deja en el status de `context`.
    :e&&e.context&&e.context.status===429?"err_ratelimit"
    :/invalid login credentials/i.test(m)?"err_login"
    :/contraseña incorrecta|wrong password/i.test(m)?"err_pass"
    :/already (been )?registered/i.test(m)?"err_registered"
    :/email not confirmed/i.test(m)?"err_unconfirmed"
    :/signups? not allowed|signup_disabled|email signups are disabled|email_provider_disabled/i.test(m+" "+c)?"err_signup_off"
    :/rate limit|over_(email_send|request|sms_send)_rate_limit|only request this after|too many requests/i.test(m+" "+c)?"err_ratelimit"
    :c==="same_password"?"err_samepass"
    :/captcha/i.test(m+" "+c)?"err_captcha"
    :/failed to fetch|network|load failed/i.test(m)||mcSinRed()?"err_offline"
    :generica||"err_generic";
  return "✕ "+t(k);
}
function mcLogText(raw){
  const omit=typeof t==="function"?t("log_private"):"[redacted]";
  return String(raw||"").replace(/https?:\/\/\S+/gi,omit)
    .replace(/\b[A-Z]{2}\s*\d{2}(?:[ -]?[A-Z0-9]){11,30}\b/gi,omit)
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,omit)
    .replace(/(?:\+\d{1,3}(?:[ ()-]?\d){7,14}(?!\d)|\b[67]\d{2}(?:[ -]?\d{3}){2}\b)/g,omit)
    .replace(/\b(?:bearer\s+\S+|(?:token|password|passwd|secret|authorization|api[_-]?key)\s*[:=]\s*(?:bearer\s+)?(?:"[^"]*"|'[^']*'|[^\s,;]+))/gi,omit)
    // Tarjeta (13-19 cifras), DNI/NIE y fijo (s19): quien cuenta un fallo a veces pega el recibo entero.
    .replace(/\b\d(?:[ -]?\d){12,18}\b/g,omit)
    .replace(/\b(?:\d{8}|[XYZ]\d{7})[ -]?[A-Z]\b/gi,omit)
    .replace(/\b[89]\d{2}(?:[ -]?\d{3}){2}\b/g,omit)
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,omit)
    .slice(0,2000);
}
// Las puertas que escriben un gasto en la nube (`subirGasto` / `borrarGastoNube`).
const GASTO_ORIGENES=["v4-apuntar","gastos-apuntar","gastos-editar","gastos-borrar","gastos-deshacer","gastos-dup","ob-import","ob-absorbed","backfill","noti-publicidad"];
function mcLogEvent(kind,message,detail){
  const m=String(message||"");
  if(kind==="error"&&m==="ob_absorbed"){
    let p;try{p=JSON.parse(detail);}catch(e){return null;}
    return p&&["full","persist","merge","retry","owner","confirmed_full","confirmed_persist","confirmed_merge"].includes(p.code)?{message:m,detail:JSON.stringify({code:p.code})}:null;
  }
  if(kind==="error" && m==="GOALS_SYNC_CONFLICT") return {message:"goals_sync_conflict",detail:'{"code":"goals_sync_conflict"}'};
  if(kind==="use") return USO_OK.indexOf(m)>=0?{message:m,detail:null}:null;
  if(kind==="perf"){
    const match=m.match(/^([a-z_]+) (\d+(?:\.\d)?)s$/);
    return match&&USO_OK.indexOf(match[1])>=0&&Number(match[2])<=86400?{message:m,detail:null}:null;
  }
  if(kind==="ping") return m==="app abierta"?{message:m,detail:null}:null;
  if(kind==="hist"){
    let p; try{ p=JSON.parse(detail); }catch(e){ return null; }
    const out={};
    ["bankReported","bankPayload","llegan","nuevos","dups","coincideDayAmt","skippedAllow","skippedBad","skippedExt","skippedUniq","acctAtCap","expensesN"].forEach(function(k){ if(Number.isSafeInteger(p[k])&&p[k]>=0&&p[k]<=1000000) out[k]=p[k]; });
    ["truncExplicit","uiMinAfterFrom","pullCappedLikely"].forEach(function(k){ if(typeof p[k]==="boolean") out[k]=p[k]; });
    ["minDate","dateFrom"].forEach(function(k){ if(typeof p[k]==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(p[k])) out[k]=p[k]; });
    return {message:"hist_read",detail:JSON.stringify(out)};
  }
  if(kind!=="error") return null;
  // SES-01: el error nativo puede traer cookies/URL/credenciales. Solo reconstruimos enums;
  // ni el texto antiguo ni un HTTP401 suelto demuestran dónde murió la sesión de TR.
  if(m==="tr_sync" || /^TR sync:/.test(m)){
    let p=null; try{ if(typeof detail==="string") p=JSON.parse(detail); }catch(e){}
    const field=function(k,allowed){ return p&&p.schema===1&&!Array.isArray(p)&&Object.prototype.hasOwnProperty.call(p,k)&&typeof p[k]==="string"&&allowed.indexOf(p[k])>=0?p[k]:"unknown"; };
    const out={schema:1,
      code:field("code",["auth_expired","soft_fail","sync_invalid","sync_rejected","status_rejected","status_inactive","client_error","login_failed","verify_failed","login_pending","unknown"]),
      origin:field("origin",["tr_card_sync","broker_manual_sync","tr_card_login","tr_card_verify","status_check","unknown"]),
      snapshotAge:field("snapshotAge",["unknown","no_snapshot","invalid_clock","lt_5m","m5_lt_60m","h1_lt_24h","ge_24h"])};
    // Login v2 de TR (31/10/2026): un «login HTTP 400» sin saber qué API ni qué código devolvió
    // TR no deja distinguir «retiraron v1» de «cabecera que falta». Solo viajan si son enums (o
    // un errorCode de TR: MAYÚSCULAS y «_», sin dígitos ni «@», así no cabe teléfono, PIN ni correo).
    const opt=function(k,ok){ const v=field(k,[p&&p[k]]); if(v!=="unknown"&&ok(v)) out[k]=v; };
    opt("api",function(v){ return v==="v1"||v==="v2"; });
    opt("http",function(v){ return ["400","401","403","404","405","410","426","429","5xx","other"].indexOf(v)>=0; });
    opt("trCode",function(v){ return /^[A-Z][A-Z_]{2,39}$/.test(v); });
    opt("restore",function(v){ return ["not_yet","no_snapshot","hot_jar","yes"].indexOf(v)>=0; });
    // Tramo del sync (refresh | ws | other); http null = «no hubo respuesta HTTP» (WS o red), que
    // no es lo mismo que un evento viejo sin el campo (ver trSyncStage).
    opt("stage",function(v){ return v==="refresh"||v==="ws"||v==="other"; });
    if(out.stage&&out.http===undefined&&p.http===null) out.http=null;
    return {message:"tr_sync",detail:JSON.stringify(out)};
  }
  const routes=[[/^addExpense\b/,"addExpense"],[/^deleteExpense\b/,"deleteExpense"],[/^updateExpense\b/,"updateExpense"],[/^setExpenseDup\b/,"setExpenseDup"],[/^setExpenseDeuda\b/,"setExpenseDeuda"],[/^MI:/,"myinvestor"],[/^bankConnect\b/,"bank_connect"],[/^OB /,"ob_balance"],[/^bankSync sin pull/,"bank_sync_pull"],[/^CRASH:/,"render_crash"],[/^TOAST:/,"toast"],[/^Promise:/,"unhandled_promise"],[/^canal /,"channel_update"],[/^OTA /,"ota_update"],[/^APK /,"apk_update"],[/^import hoja:/,"import_sheet"]];
  let route="unhandled_error";
  routes.some(function(r){ if(r[0].test(m)){ route=r[1]; return true; } return false; });
  /* DESDE DÓNDE se escribía el gasto (13/10/2026): un `23505` de `addExpense` no decía si venía
     de editar, del repaso tras el pull o del banco, y hubo que deducirlo leyendo código. Solo
     viaja si es una de las puertas conocidas: el resto del mensaje lleva el movimiento (SEC-03). */
  const out={code:mcLogCode(detail||m)};
  const origen=/^(?:addExpense|deleteExpense|updateExpense) ([a-z0-9-]+):/.exec(m);
  if(origen&&GASTO_ORIGENES.indexOf(origen[1])>=0) out.origin=origen[1];
  return {message:route,detail:JSON.stringify(out)};
}
/* SESIONES DE BRÓKER QUE AGUANTAN (piezas 3 y 4, 01/12/2026). Una fila de app_events por evento:
   el keepalive nativo de TR (tr_login / tr_refresh) y el relogin silencioso de MyInvestor. Sirve
   para medir login→caída de verdad. Vocabulario CERRADO y nada más: ni cookies, ni tokens, ni
   usuario, ni texto de la API. `at` es la hora real del evento (el de TR se sube al abrir la app). */
const SESION_KINDS={
  /* `widget`/`widget_flags` (#1106): por qué el nativo deja el widget en «—» tras un pago. Viajan en la
     cola de TR; códigos cerrados, sin importes ni alcance (WidgetDiag.java). */
  tr_keepalive:{messages:["tr_login","tr_refresh","widget","widget_flags"], outcomes:["ok","expired","waf","net","server","other",
    "legacy_window","resp_contract","resp_kind","resp_window","scope_empty","scope_bad","scope_len","ticket","covered","deleted","full","fence"]
    .concat([0,1,2,3,4,5,6,7].map(function(i){ return "scope"+i; }))
    .concat(Array.from({length:16},function(_,b){ return "n"+(b>>3&1)+"u"+(b>>2&1)+"j"+(b>>1&1)+"m"+(b&1); }))},
  mi_relogin:{messages:["mi_relogin","mi_login"], outcomes:["ok","otp","captcha","rejected","net","http","store_failed","no_creds","manual"]},
  dg_keepalive:{messages:["dg_login","dg_ping","dg_relogin"], outcomes:["ok","expired","totp","inapp","rejected","captcha","waf","net","server","other","no_creds"]}
};
function mcSesionRow(kind, ev){
  const k=SESION_KINDS[kind]; if(!k||!ev||typeof ev!=="object") return null;
  if(k.messages.indexOf(ev.message)<0||k.outcomes.indexOf(ev.outcome)<0) return null;
  const t=Number(ev.t);
  if(!Number.isSafeInteger(t)||t<1.6e12||t>4.1e12) return null;
  const out={schema:1, outcome:ev.outcome, at:new Date(t).toISOString()};
  const h=Number(ev.http);
  out.http=Number.isInteger(h)&&h>=100&&h<=599?h:null;
  if(ev.trigger==="pre10h"||ev.trigger==="expired"||ev.trigger==="manual") out.trigger=ev.trigger;
  const age=Number(ev.ageMin);
  if(ev.ageMin!=null&&Number.isInteger(age)&&age>=0&&age<=525600) out.ageMin=age;
  return {kind:kind, message:ev.message, detail:JSON.stringify(out)};
}
function mcSentryEvent(ev){
  if(!ev) return null;
  // Se reconstruye el sobre: una lista negra dejaba escapar breadcrumbs, contextos, URLs y vars.
  const out={platform:"javascript",level:"error",release:"mi-cartera@"+CONFIG.APP_VERSION,environment:(typeof _mcNative!=="undefined"&&_mcNative)?(window.Capacitor&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==="ios"?"ios":"android"):"web"};
  if(/^[a-f0-9]{32}$/.test(ev.event_id||"")) out.event_id=ev.event_id;
  const types=["Error","TypeError","RangeError","ReferenceError","SyntaxError","URIError","EvalError"];
  const values=ev.exception&&ev.exception.values;
  out.exception={values:(Array.isArray(values)?values.slice(0,4):[{}]).map(function(v){
    const e={type:types.indexOf(v.type)>=0?v.type:"Error",value:mcLogCode(v.value)};
    if(v.stacktrace&&Array.isArray(v.stacktrace.frames)){
      e.stacktrace={frames:v.stacktrace.frames.slice(-40).map(function(f){
        const frame={};
        if(/(?:^|\/)index\.html(?:[?#]|$)/.test(String(f.filename||""))) frame.filename="index.html";
        if(Number.isSafeInteger(f.lineno)&&f.lineno>0&&f.lineno<1000000) frame.lineno=f.lineno;
        if(Number.isSafeInteger(f.colno)&&f.colno>0&&f.colno<1000000) frame.colno=f.colno;
        return frame;
      })};
    }
    return e;
  })};
  return out;
}
function mcSafeError(err){
  const e=new Error(mcLogCode(err));
  const types=["Error","TypeError","RangeError","ReferenceError","SyntaxError","URIError","EvalError"];
  e.name=err&&types.indexOf(err.name)>=0?err.name:"Error";
  // Solo posiciones en el bundle; la primera línea del stack vuelve a contener el mensaje crudo.
  e.stack=e.name+": "+e.message;
  String(err&&err.stack||"").split("\n").slice(1,41).forEach(function(line){
    const pos=line.match(/(?:^|\/)index\.html(?:[?#][^\s]*)?:(\d+):(\d+)\)?$/);
    if(pos) e.stack+="\n    at index.html:"+pos[1]+":"+pos[2];
  });
  return e;
}
function mcBetaLog(p){
  p=p||{}; const out={};
  ["summary","tanda","tandaTitulo"].forEach(function(k){ if(typeof p[k]==="string") out[k]=mcLogText(p[k]).slice(0,500); });
  ["version","notas"].forEach(function(k){ if(/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(p[k]||"")) out[k]=p[k]; });
  if(/^(?:approved|rejected|revoked)$/.test(p.verdict||"")) out.verdict=p.verdict;
  if(/^[0-9a-f]{8}(?::[0-9a-f]{64})?$/.test(p.huella||"")) out.huella=p.huella;
  if(/^\d{1,6}$/.test(p.apk||"")) out.apk=p.apk;
  ["probados","fallos","sinProbar","noProbable","heredados"].forEach(function(k){ if(Number.isSafeInteger(p[k])&&p[k]>=0&&p[k]<=1000) out[k]=p[k]; });
  if(Array.isArray(p.noProbables)) out.noProbables=p.noProbables.slice(0,30).map(function(x){ return mcLogText(x).slice(0,140); });
  if(Array.isArray(p.detalle)) out.detalle=p.detalle.slice(0,30).map(function(x){ return {item:mcLogText(x&&x.item).slice(0,140),nota:mcLogText(x&&x.nota).slice(0,300)}; });
  return out;
}

var _mcSentryReady=false;
var _mcSentryQueue=[];
/* El interruptor «Enviar diagnóstico y uso» de Ajustes promete «apágalo y no se envía nada», y
   Sentry iba por libre: solo miraba el DSN, que CI inyecta en beta y producción (#826 fila 19).
   Se mira aquí y en beforeSend porque Sentry, una vez iniciado, captura por su cuenta los errores
   globales sin pasar por mcCaptureError. Sin localStorage (tests en vm) cuenta como encendido. */
function mcTelemetriaOff(){
  try{ return localStorage.getItem("aely_telemetria_off")==="1"; }catch(e){ return false; }
}
function mcInitSentry(){
  if(!CONFIG.SENTRY_DSN || typeof Sentry==="undefined") return;
  try{
    Sentry.init({
      dsn: CONFIG.SENTRY_DSN,
      release: "mi-cartera@"+CONFIG.APP_VERSION,
      environment: (typeof _mcNative!=="undefined"&&_mcNative)?(window.Capacitor&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==="ios"?"ios":"android"):"web",
      tracesSampleRate: 0,
      sendDefaultPii: false,
      autoSessionTracking: false,
      beforeBreadcrumb: function(){ return null; },
      beforeSendTransaction: function(){ return null; },
      beforeSend: function(ev){ return mcTelemetriaOff() ? null : mcSentryEvent(ev); }
    });
    _mcSentryReady=true;
    while(_mcSentryQueue.length){
      var q=_mcSentryQueue.shift();
      try{ Sentry.captureException(q.err); }catch(e){}
    }
  }catch(e){}
}
/* Sentry (~340 KB) solo se baja cuando hay un error que contar (R-06). Desde el 16/7 se inyectaba
   tras el primer pintado, pero en CADA arranque: con DSN en producción eran 340 KB que se
   parseaban siempre para no mandar casi nunca nada. El arranque sigue llamando aquí en reposo y
   solo carga si algo falló antes; un error posterior lo carga desde `mcCaptureError`. */
function mcLoadSentryDeferred(){
  if(!CONFIG.SENTRY_DSN || !_mcSentryQueue.length) return;
  if(typeof Sentry!=="undefined"){ mcInitSentry(); return; }
  if(document.querySelector('script[data-mc-sentry]')) return;
  var s=document.createElement("script");
  s.src="vendor/sentry.bundle.min.js";
  s.async=true;
  s.setAttribute("data-mc-sentry","1");
  s.onload=function(){ mcInitSentry(); };
  s.onerror=function(){};
  (document.head||document.documentElement).appendChild(s);
}

function mcCaptureError(err, ctx){
  try{
    if(!CONFIG.SENTRY_DSN || mcTelemetriaOff()) return;
    const safe=mcSafeError(err);
    if(typeof Sentry!=="undefined"&&_mcSentryReady){ Sentry.captureException(safe); return; }
    // Cola corta: un error justo al abrir no se pierde si Sentry aún está bajando.
    if(_mcSentryQueue.length<8) _mcSentryQueue.push({err:safe});
    mcLoadSentryDeferred();
  }catch(e){}
}

/* ---------- Categorías de gasto variable ---------- */
const CATEGORIES = [
  { id:"super",      name:"Supermercado",        color:"#5FD08A", icon:"🛒" },
  { id:"pan",        name:"Panadería",           color:"#E0B080", icon:"🥖" },
  { id:"bares",      name:"Bares y restaurantes", color:"#E6C36A", icon:"🍽️" },
  { id:"cine",       name:"Cine",                color:"#E8A0C8", icon:"🍿" },
  { id:"padel",      name:"Pádel",               color:"#6BCB77", icon:"🎾" },
  { id:"heladeria",  name:"Heladería",           color:"#F5A3C7", icon:"🍦" },
  { id:"ia",         name:"Inteligencia artificial",color:"#C9A0E0", icon:"🤖" },
  { id:"ocio",       name:"Ocio",                color:"#9BD0E0", icon:"🎭" },
  { id:"gaming",     name:"Videojuegos",         color:"#7B8CDE", icon:"🎮" },
  { id:"viajes",     name:"Viajes",              color:"#5B8DEF", icon:"✈️" },
  { id:"transporte", name:"Transporte",          color:"#7FB5E8", icon:"🚇" },
  { id:"gasolina",   name:"Gasolina",            color:"#E8945F", icon:"⛽" },
  { id:"taxi",       name:"Taxi",                color:"#E6C36A", icon:"🚕" },
  { id:"parking",    name:"Parking",             color:"#8AA0B8", icon:"🅿️" },
  { id:"multas",     name:"Multas",              color:"#C97D5F", icon:"🚨" },
  { id:"zona_azul",  name:"Zona azul",           color:"#8AA0B8", icon:"🅿️" },
  { id:"peajes",     name:"Peajes",              color:"#7FB5E8", icon:"🛣️" },
  // Mantenimiento del vehículo (taller, ITV, ruedas…); gasolina, parking y peajes ya tienen la suya.
  { id:"coche",      name:"Coche",               color:"#E07A7A", icon:"🚗" },
  /* AGUA, LUZ Y GAS POR SEPARADO (2026-09-12). Antes era una sola, «Luz, gas y agua», con un ⚡
     de icono. Suyo: *«sale un símbolo de rayito en Aigües de Barcelona que no encaja para nada…
     Agua por un lado con su símbolo, luz por otro y gas por otro»*. Tenía razón: el recibo del
     agua con un rayo al lado. Se midió antes de partirla: solo había **2 filas** en `energia` en
     toda la familia y **ningún límite por categoría** puesto, así que no hay nada que reasignar.
     ⚠ `energia` ya NO existe como id. Las filas viejas se curan por `resolveCategory` (que cae a
     `autoCategory` si la categoría guardada no está en `CAT`) y por el remapeo en `seedFlows`
     (migrate NO corre en estados actuales — `_dataVer>=6`). */
  { id:"agua",       name:"Agua",                color:"#6FC3E8", icon:"💧" },
  { id:"luz",        name:"Luz",                 color:"#E8C547", icon:"💡" },
  { id:"gas",        name:"Gas",                 color:"#E8945F", icon:"🔥" },
  { id:"tasas",      name:"Impuestos y multas",  color:"#C97D5F", icon:"🏛️" },
  { id:"recibos",    name:"Recibos",             color:"#8FB8C9", icon:"🧾" },
  { id:"compras",    name:"Compras",             color:"#C9A0E0", icon:"🛍️" },
  { id:"educacion",  name:"Educación",           color:"#6A9FD8", icon:"📚" },
  { id:"salud",      name:"Salud",               color:"#6FD6C9", icon:"💊" },
  { id:"pelu",       name:"Peluquería",          color:"#D8A3C8", icon:"💇" },
  { id:"mascotas",   name:"Mascotas",            color:"#C4A574", icon:"🐾" },
  /* BELLEZA (#1105, 20/12: «nueva categoría belleza… añade todas las que se me olviden»). Estética, uñas,
     depilación, perfumería y cosmética de tienda. Solo altas (`categoriaNuevaDeAlta`) o a mano: lo
     guardado como Peluquería o Compras no se mueve. Peluquería sigue aparte (pelo y barbería). */
  { id:"belleza",    name:"Belleza",             color:"#E58FAE", icon:"💅" },
  { id:"hogar",      name:"Hogar",               color:"#B7C98A", icon:"🏠" },
  { id:"regalos",    name:"Regalos",             color:"#E89CB0", icon:"🎁" },
  { id:"joyeria",    name:"Joyería",             color:"#D4AF37", icon:"💍" },
  /* CINCO CAJONES QUE PIDIÓ (#794, 05/12: «Si dale»). Coche ya existía (taller, ITV); estas cuatro
     son nuevas. Solo las ponen las ALTAS (`categoriaNuevaDeAlta`) o él a mano: lo ya guardado como
     Compras, Ocio o Recibos no se mueve, ni al releer ni en `migrate`. */
  { id:"ropa",       name:"Ropa y calzado",      color:"#D98BB5", icon:"👕" },
  { id:"seguros",    name:"Seguros",             color:"#7FA8D8", icon:"🛡️" },
  { id:"deporte",    name:"Deporte",             color:"#5FC2A0", icon:"🏋️" },
  { id:"comisiones", name:"Comisiones bancarias", color:"#A0A8B8", icon:"🏦" },
  /* OCHO MÁS DE LA TAXONOMÍA (06/12, «todas y mas… que no se me escape nada»). Igual que las cuatro de
     arriba: solo altas (`categoriaNuevaDeAlta`) o a mano. Préstamos NO es categoría: son subs de Deudas. */
  { id:"vivienda",   name:"Vivienda",            color:"#9C7FD1", icon:"🔑" },
  { id:"telefonia",  name:"Teléfono e internet", color:"#45B5AA", icon:"📶" },
  { id:"suscripciones", name:"Suscripciones",    color:"#E86F8F", icon:"📺" },
  { id:"juego",      name:"Lotería y apuestas",  color:"#F2B134", icon:"🎰" },
  { id:"tabaco",     name:"Tabaco y vapeo",      color:"#9E8B7A", icon:"🚬" },
  { id:"hijos",      name:"Hijos",               color:"#FFB38A", icon:"🧸" },
  { id:"donaciones", name:"ONG y donaciones",    color:"#6FB3D9", icon:"🤝" },
  { id:"autonomo",   name:"Trabajo y autónomo",  color:"#7D9A5C", icon:"💼" },
  /* Se conserva para LEER el histórico que ya se guardó como Bizum. Desde 4.26.42 no se ofrece
     al apuntar ni se adivina: Bizum es la forma de pago; el gasto real sigue siendo restaurante,
     salud, etc. No migramos filas antiguas a ciegas porque no podemos saber para qué eran. */
  { id:"bizum",      name:"Bizum",               color:"#5B9FE8", icon:"📲" },
  { id:"otros",      name:"Otros",               color:"#8FA89A", icon:"📦" },
];
const CAT = Object.fromEntries(CATEGORIES.map(c=>[c.id,c]));
// Catálogo para CLASIFICAR gastos nuevos. `CATEGORIES` sigue completo para pintar y filtrar los
// Bizum antiguos hasta que el usuario les asigne su finalidad real uno a uno.
const XC=CATEGORIES.filter(c=>c.id!=="bizum");
const INGRESO_CAT = { id:"ingreso", name:"Ingreso", color:"#5FD08A", icon:"💰" };
// Ni gasto ni ingreso: dinero que sale del efectivo pero va a un fondo (round-up/cashback/aporte
// automático de un bróker). Ver `applyInvestBuy` en 08-motor-bank.js y `reconcileTR` en este fichero.
const INVERSION_CAT = { id:"inversion", name:"Inversión", color:"#D4AF37", icon:"📈" };
// Dinero TUYO que cambia de cuenta (la nómina que te traspasas de un banco a otro para el mes).
// Se apunta —«Mi ciclo» se ancla a él, ver `lastPaydayOf`— pero no es dinero nuevo: no suma a los
// ingresos del mes, o al conectar también el banco de origen se contaría dos veces (2026-08-04).
const TRASPASO_CAT = { id:"traspaso", name:"Traspaso", color:"#8AA0B8", icon:"🔄" };
/* LA CUOTA DE UNA DEUDA QUE MANDA EL BANCO (4.21.0, idea suya del 12/9: «categorías automáticas
   por las deudas… y así se pudieran filtrar»). Antes `importObExpenses` la TIRABA para no contarla
   dos veces: ya resta en el Plan. Ahora entra, con `debtId`, pero neutra: se ve y se filtra, y no
   suma al gastado del mes. El saldo de gasto SÍ la sigue contando, a propósito (ver
   `expenseCountsCash`). La pone `marcarCuotasDeDeuda`: no sale en el selector de categorías. */
const DEUDA_CAT = { id:"deudas", name:"Deudas", color:"#C98A7A", icon:"💳" };
/* LA APORTACIÓN FIJA DEL HOGAR (convivencia, 01/12/2026). Lo que la persona con la que vives te
   pasa cada mes para los gastos de casa. Decisión del dueño (01/12): es un INGRESO con categoría propia
   visible, «Aportación pareja»: va al cajón «ingreso» de la lista (`expenseBucket`) y suma a lo que entra
   en el mes (Plan, `planReparto`), pero NO es nómina, ni abre «Mi ciclo», ni entra en el titular de
   gastos ni devuelve margen al presupuesto. Por eso sigue en `CAT_NEUTRAS` para las cifras del
   presupuesto (una sola regla, memoria «misma regla en dos sitios») y las tres excepciones la
   distinguen por `CAT_HOGAR_IN`. Ver `aporteHogarMes`. */
const APORTE_HOGAR_CAT = { id:"hogar_aporte", name:"Aportación pareja", color:"#7FB3A6", icon:"🏠" };
const CAT_HOGAR_IN = { hogar_aporte:1 };
// Categorías que NO son gasto ni ingreso: mueven dinero, no lo crean ni lo consumen.
const CAT_NEUTRAS = { inversion:1, traspaso:1, deudas:1, hogar_aporte:1 };
const catOf = (id)=> id==="ingreso" ? INGRESO_CAT : (id==="inversion" ? INVERSION_CAT : (id==="traspaso" ? TRASPASO_CAT : (id==="deudas" ? DEUDA_CAT : (id==="hogar_aporte" ? APORTE_HOGAR_CAT : (CAT[id] || CAT.otros)))));
const catName = (id)=> t("cat_"+(catOf(id).id));   // nombre traducido de la categoría
/* SUBCATEGORÍAS OPCIONALES (#817, 06/12: «lo de las subcategorias me gusta»). La principal no cambia
   (presupuestos, límites, filtros y servidor leen solo `category`). La sub vive en `state.subcats`
   (clave del gasto → id) y viaja con el estado como `merchantAlias`: sin columna en `expenses`,
   ningún upsert de un móvil viejo la puede borrar. Una sub solo vale bajo su principal. El súper,
   que es la de por defecto al apuntar, no tiene: Apuntar se ve igual que antes. */
const SUBCATS={bares:["cafe","restaurante","delivery","comida_rapida","copas"],
  salud:["farmacia","dentista","optica","medico","fisio","psicologo","analisis"],
  coche:["taller","itv","lavado","ruedas","recambios","renting"],
  hogar:["muebles","reformas","limpieza","bricolaje","jardin","electrodomesticos","mudanza","tintoreria","envios"],
  ocio:["conciertos","museos","parques","feria","teatro","hobbies"],
  compras:["electronica","libros","online","cosmetica","segunda_mano","grandes_almacenes"],
  mascotas:["veterinario","pienso","peluqueria_canina","guarderia_canina"],
  belleza:["unas","estetica_facial","depilacion_laser","perfumeria","spa"],
  viajes:["alojamiento","vuelos","actividades","tren_larga","ferry_crucero","alquiler_coche"],
  deporte:["gimnasio","equipamiento","clases","inscripciones","esqui"],
  seguros:["seg_coche","seg_hogar","seg_salud","seg_vida","seg_decesos","seg_mascota"],
  educacion:["cursos","material","colegio","universidad","idiomas","autoescuela"],
  /* Taxonomía completa (06/12): subs de las ocho nuevas, de las que no tenían y de los ingresos. La de
     Deudas recoge lo que iba a ser la categoría Préstamos. Ids únicos en todo el catálogo (i18n `sub_<id>`). */
  vivienda:["alquiler_vivienda","hipoteca","comunidad","trastero"],telefonia:["movil","fibra","fijo"],
  suscripciones:["streaming_video","musica","nube","software","prensa","deporte_tv"],
  juego:["loterias","once","apuestas","casino"],tabaco:["estanco","vapeo"],
  hijos:["guarderia","comedor","extraescolares","juguetes","bebe","canguro"],donaciones:["ong","iglesia","micromecenazgo"],
  autonomo:["cuota_reta","gestoria","coworking","material_trabajo","col_prof"],
  deudas:["cuota_prestamo","financiacion","tarjeta_credito","intereses_deuda"],
  transporte:["publico","sharing","carga_ev","carsharing"],ropa:["ropa_adulto","calzado","ropa_deporte","complementos"],
  recibos:["alarma"],tasas:["irpf","ibi","notaria"],pelu:["barberia","estetica","depilacion"],
  comisiones:["mantenimiento","tarjeta","descubierto","cajero","broker","cripto_fee","divisa"],regalos:["flores","celebraciones"],
  ingreso:["nomina","pension","paro","ayudas","alquiler_cobrado","devolucion_hacienda","venta_2mano","bizum_recibido",
    "reembolso","intereses_cobrados","dividendos","facturas","premios","regalo_recibido","gastos_empresa"]};
function subsOf(cat){ return Object.prototype.hasOwnProperty.call(SUBCATS,cat)?SUBCATS[cat]:[]; }
function resolveSub(cat,sub){ return sub&&subsOf(cat).indexOf(sub)>=0?sub:null; }
function subOf(e,s){
  const m=s&&s.subcats;
  return e&&m&&typeof m==="object"?resolveSub(e.category,m[keyOfExpense(e)]):null;
}
function subPon(map,e,sub){
  const k=keyOfExpense(e),v=sub==null?null:resolveSub(e&&e.category,sub);
  if(sub!=null&&!v) return map;
  const out=Object.assign({},map||{});
  if(v) out[k]=v; else delete out[k];
  return out;
}
/* Editar importe/fecha/comercio (o el ACK de un renombrado) cambia `keyOfExpense`: la sub se
   muda a la clave nueva, o se quedaba huérfana y el gasto volvía a «sin concretar» en todos los
   móviles. Si la principal cambió y la sub no le vale, se cae. */
function subRekey(s,old,next){
  const m=s&&s.subcats,k=old&&keyOfExpense(old),v=m&&typeof m==="object"&&k?m[k]:null;
  if(!v||!next||keyOfExpense(next)===k&&resolveSub(next.category,v))return s;
  const out=Object.assign({},m);delete out[k];
  const nv=resolveSub(next.category,v);if(nv)out[keyOfExpense(next)]=nv;
  return Object.assign({},s,{subcats:out});
}
/* El caché renueva los ficheros uno a uno: la página nueva puede abrir con los idiomas de la versión anterior, y
   lo recién llegado salía crudo y no se encontraba. Hasta que llegan los suyos vale esto, en es, en y ca. */
const CAT_ANTES={cat_sinonimos:["@bares:bar tapas canas cervezas;@salud:podologo podologa parafarmacia;cafe:cafe desayunos;farmacia:medicinas medicamentos pastillas",
  "@bares:pub tapas beers;@salud:podiatrist parapharmacy;cafe:coffee breakfast;farmacia:medicines medication pills",
  "@bares:bar tapes canyes cerveses;@salud:podoleg podologa parafarmacia;cafe:cafe esmorzars;farmacia:medicines medicaments pastilles"]};
function catTexto(k){ const v=LANG[CURLANG],r=CAT_ANTES[k]; return v&&v[k]||r&&r[["es","en","ca"].indexOf(CURLANG)]||t(k); }
function subName(id){ return catTexto("sub_"+id); }
function subEtiqueta(e,s){ const v=subOf(e,s); return v?catName(e.category)+" · "+subName(v):""; }
/* EL CATÁLOGO ENTERO (#860, 07/12: «darle un sitio claro donde verlas»): las elegibles, Deudas e
   Ingreso, con sus subs. Lo pinta «Todas las categorías» en Gastos › Categorías, tengan gasto o no. */
function catalogoCategorias(){ return XC.concat([DEUDA_CAT,INGRESO_CAT]).map(function(c){ return {id:c.id,subs:subsOf(c.id).slice()}; }); }

/* BUSCAR UNA CATEGORÍA ESCRIBIENDO (23/12/2026, pedido por la familia: faltaban «medicinas» y «un café»,
   y estaban, pero dentro de Salud y de Bares). Mira también las de dentro, por su nombre y por cómo las
   llama la gente (`cat_sinonimos`, en el idioma de la app; «@» marca una principal). */
const _sinCat={txt:null,m:null};
function catSinonimos(){
  const txt=catTexto("cat_sinonimos");
  if(_sinCat.txt!==txt){
    const m={};
    txt.split(";").forEach(function(l){ const i=l.indexOf(":"); if(i>0) m[l.slice(0,i).trim()]=catKey(l.slice(i+1)); });
    _sinCat.txt=txt; _sinCat.m=m;
  }
  return _sinCat.m;
}
const CAT_BUSCA_VACIAS={un:1,una:1,unos:1,unas:1,uns:1,unes:1,el:1,la:1,los:1,las:1,els:1,les:1,de:1,del:1,en:1,y:1,i:1,the:1,a:1,and:1,of:1,d:1,l:1};
/* `ids` = las principales que ofrece quien pregunta. Devuelve [{cat, sub}] con lo que mejor casa delante:
   el nombre antes que el sinónimo, y a igualdad la principal antes que la de dentro. */
function buscaCategorias(q, ids){
  const palabras=function(x){ return catKey(x).split(/[^a-z0-9]+/).filter(Boolean); };
  const todas=palabras(q); if(!todas.length) return [];
  const utiles=todas.filter(function(p){ return !CAT_BUSCA_VACIAS[p]; }), pide=utiles.length?utiles:todas;
  const junto=pide.join(" "), sin=catSinonimos(), out=[];
  const casa=function(ws){ return pide.every(function(p){ return ws.some(function(w){ return w.indexOf(p)===0; }); }); };
  const mira=function(cat,sub){
    const ws=palabras(sub?subName(sub):catName(cat)), nombre=ws.join(" ");
    // Un trozo de en medio («mercado») solo cuenta con tres letras: con dos salía medio catálogo.
    const r=nombre.indexOf(junto)===0?0:casa(ws)?1:casa(ws.concat(palabras(sin[sub||"@"+cat])))?2:junto.length>2&&nombre.indexOf(junto)>0?3:-1;
    if(r>=0) out.push({cat:cat,sub:sub,r:r*2+(sub?1:0),i:out.length});
  };
  (ids||[]).forEach(function(id){ mira(id,null); subsOf(id).forEach(function(s){ mira(id,s); }); });
  return out.sort(function(a,b){ return a.r-b.r||a.i-b.i; }).map(function(x){ return {cat:x.cat,sub:x.sub}; });
}

/* Autodetección de categoría por comercio (mismas keywords que el GAS, ampliadas) */
/* Overrides personales: comercios concretos que mapeas a tu manera (substring en minúsculas) */
// (vacío desde v3.73: los overrides personales viven en state.catOverrides de cada usuario;
//  el "mapfre→bares" del creador se siembra solo en su cartera demo en seedFlows)
const MERCHANT_OVERRIDES = {};
// Overrides PERSONALES del usuario (comercio→categoría), que aprende al recategorizar a mano.
// Se puebla desde state.catOverrides al cargar. Tiene prioridad sobre las keywords.
let USER_OVERRIDES = {};
// Reglas de equivalencia que él ha enseñado: comercio+banco+tarjeta → {cat, at}. Se pueblan
// desde state.catRules; las usa solo el pull (ver `keepCategoryChoices`), no las keywords.
let USER_CAT_RULES = {};
function catKey(merchant){ return (merchant||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").trim(); }
/* EL VOCABULARIO CERRADO DE LAS MÉTRICAS DE USO (ver `cloud.logUso`, más abajo).
   Todo lo que se puede medir está en esta lista y en ningún otro sitio. Es a propósito: con una
   etiqueta libre, el primer `logUso("gasto en "+comercio)` que alguien escriba con buena
   intención se lleva el nombre de una tienda a una tabla de la nube, y esto es una app de
   finanzas de una familia (AGENTS §9). Añadir una métrica es añadir una línea AQUÍ, donde se ve
   en el diff y se puede discutir antes de que viaje nada. */
const USO_OK=[
  // Pantallas: cuáles se usan de verdad y cuáles sobran.
  "tab_inicio","tab_gastos","tab_plan","tab_cartera",
  "abre_perfil","abre_ajustes","abre_hogar","abre_novedades",
  // Acciones: qué hace la gente, no con qué.
  "apunta_gasto","apunta_ingreso","crea_meta","crea_deuda","amortiza","edita_presupuesto",
  "sync_bancos","sync_brokers","import_hoja","import_csv","export_backup","informe_mes",
];
/* Orden del objeto = prioridad al clasificar. Cosas finas ANTES que el cajón (pan/cine
   antes que bares; padel DESPUÉS de bares —«restaurante de pádel» es comida; viajes antes
   que ocio; mascotas/energía antes que hogar; recibos DESPUÉS de ocio —«movistar plus» es
   streaming, el teléfono Movistar no). Alineado con ingest_logic.ts.

   «bar» va SIN espacio detrás (2026-08-06): con `"bar "` sólo picaban los nombres que siguen con
   algo («BAR PEPE»), y los que ACABAN en bar —«1331 BAR», «SNACK BAR»— caían en «otros». Sin
   espacio son 3 letras y entra por el `hit()` de abajo, con límite de palabra: el mismo que evita
   que «Barcelona» acabe en bares. */
const KW = {
  pan:["panaderia","pasteleria","pastisseria","fleca","forn de pa","forn ","obrador","croissant","boulangerie","bakery","granier","santagloria","santa gloria","panificadora","brioche","horno de pan","horno artesano","panaria","el forn","viena ","entpan","panetteria"],
  cine:["cinema","cine","cinesa","yelmo","kinepolis","odeon","mk2","renoir","multicines","entradas.com","atrapalo","ticketmaster","imax","cinemes","filmotech"],
  // Heladería ANTES que bares: si no, «heladería X» caía en restaurantes.
  heladeria:["heladeria","gelateria","ice cream","llaollao","llao llao","ocool","frosti","haagen","ben & jerry","ben and jerry","grom ","amorino"],
  bares:["pizzeria","pizzería","restaurante","bar","cafe","cafeteria","mcdonald","burger","pizza","sushi","tapas","cerveceria","bodega","bocadillo","kebab","pollo","grill","braseria","taberna","comida","food","lunch","dinner","brunch","desayuno","telepizza","glovo","just eat","uber eats","kfc","five guys","fiveguys","goiko","tgb","taco bell","tacobell","domino","papa john","subway","starbucks","vips","foster","montadito","rodilla","pans &","pans ","wok ","ramen","poke","taco","churreria","churros","asador","brasa","marisqueria","mariscos","pub ","shawarma","doner","döner","nandos","popeyes","dunkin","donut","tim hortons","cien montaditos","la sureña","sureña","muerde la pasta","ginos","la tagliatella","tagliatella","udon","wagamama","honest greens","croqueteria","tortilleria","gastrobar","vermuteria","coctel","cocktail","vending","expendedor","deliveroo","too good to go","toogoodtogo","mcdonalds","mcdonald's","burger king","hamburgues","cervecer","cerveseria","fosters hollywood","ladydiana","100 montaditos","comida a domicilio","lizarran","bocatta"],
  // Pádel DESPUÉS de bares: «restaurante de pádel» debe ser comida (feedback histórico).
  padel:["padel","pádel","playtomic","paddle","club de padel","club padel","pista padel","padel pro","world padel","premier padel","indoor padel"],
  super:["carniceria","carnicería","pescaderia","pescadería","charcuteria","carnisseria","peixateria","mercadona","lidl","aldi","carrefour","dia","bonpreu","bon preu","consum","eroski","spar","alcampo","simply","supermercado","market","fresco","verduleria","fruteria","hipercor","caprabo","condis","ahorramas","ahorramás","gadis","froiz","bm supermarket","family cash","supeco","costco","makro","amazon fresh","glovo market","compra online mercadona","bonarea","bon area","coviran","covirán","masymas","hiperdino","ametller origen","plusfresc","cash fresh","leclerc","sorli"],
  // Viajes ANTES que ocio/transporte: booking/vueling no son «ocio» ni solo «metro».
  viajes:["booking","airbnb","hotel","hostal","hostel","apartament turistic","apartamento turistico","vueling","iberia","ryanair","easyjet","vuelos","vuelo ","aeropuerto","airport","expedia","trivago","kayak","edreams","rumbo","logitravel","civitatis","getyourguide","amadeus","renfe ave","hotelbeds","marriott","hilton","ibis ","nh hotel","melia","meliá","barcelo","barceló","ac hotel","travelodge","pension ","pensión ","camping","ferry","balearia","grimaldi","cruise","crucero","tourist","turismo"],
  transporte:["transport","renfe","fgc","tmb","metro","autobus","bus ","taxi","cabify","uber","gasolina","repsol","cepsa","shell","bp ","galp","autopista","peaje","tram","bicing","blablacar","flixbus","moove","bolt","ouigo","iryo","avlo","rodalies","emt ","alsa","avanza","ok mobility","sixt","hertz","europcar","petrocat","ballenoil","plenergy","carrefour gas","gasoleo","gasóleo","diesel","diésel","carburante","recarga electr","electrolinera","tesla supercharger","free now","freenow","taxi barcelona","ambitus","waylet","petronor","meroil","esclatoil","cooltra","zity","free2move","yego"],
  parking:["parking","parquimetro","parkimetro","parquímetro","aparcament","aparcamiento","saba","b:sm","bsm","empark","interparking","apk2","apk80","onepark","elparking","easypark","telpark","zona azul","zona verde","area verde","àrea verda","grua municipal","indigo parking","secure parking"],
  // Coche tras parking. Sin «aire» suelto (choca con aire acondicionado y gasolineras); solo afecta a altas nuevas.
  coche:["taller","itv","lavado de coche","lavado coche","lavadero","autolavado","car wash","neumatico","neumatic","norauto","midas","feu vert","cambio de aceite","recambio","carglass"],
  // Energía ANTES que hogar (luz/gas no es «muebles»).
  /* AGUA / LUZ / GAS: tres listas donde antes había una (2026-09-12).
     ⚠ EL ORDEN IMPORTA, y aquí más que en ningún sitio: `agua` va PRIMERA a propósito. Las
     comercializadoras de luz venden también gas y agua a veces, y si `luz` fuese antes, un
     «AIGUES DE BARCELONA» con la palabra «energia» en el concepto caería en luz. Con `agua`
     delante, lo específico gana a lo genérico.
     ⚠ Y las AMBIGUAS —Naturgy, Endesa, Iberdrola, TotalEnergies— venden luz Y gas, y por el
     nombre del comercio **no se puede saber cuál es**. Van a `luz`, que es la factura más común,
     y si él le cambia la categoría a mano el override se lo aprende para siempre. Decidido con
     Cursor (voto A, 12/9). Leer la `nota` del banco —que SÍ lo dice: su recibo literal es
     «AGUA AIGUES DE BARCELONA SUBMINISTRAMENT D»— es otra tanda: cambia la firma de
     `autoCategory` y habría que moverla en los DOS lados del espejo a la vez.
     ⚠ Esto es un REPARTO de la lista que ya había, no una ampliación: las palabras son las
     mismas de `energia`, cada una en su sitio. La única nueva es `nedgia` (la distribuidora de
     gas de Cataluña), y entra porque sin ella no hay forma de que él PRUEBE la categoría Gas.
     Traía media docena más —emasesa, hidraqua, butano, electricidad…— y las quité: ninguna tenía
     un movimiento suyo detrás, y el presupuesto de gzip estaba a 0,1 KB del tope. */
  agua:["aigues de barcelona","aigües de barcelona","agbar","aqualia","sorea","canal de isabel","factura agua","factura aigua"],
  luz:["endesa","iberdrola","naturgy","repsol luz","holaluz","octopus energy","octopus ","totalenergies","total energies","factor energia","factor energía","lucera","pepeenergy","pepe energy","energia ","energía ","suministro electric","suministro eléctric","factura luz","tarifas luz","potencia contratada"],
  gas:["gas natural","factura gas","nedgia"],
  tasas:["gencat","generalitat","atc ","agencia tributaria","aeat","ajuntament","ayuntamiento","diputacio","diputación","dgt","multa","multa transit","sancion","sanción","tribut","impost","impuesto","tax agency","taxes","ibi","ivtm","basura","residus","residuos","canon agua","canon de l'aigua","tasa","taxa","registro mercantil","registro civil","notaria","notaría","gestoria","gestoría","procurador","abogado","lexnet","catastro","seguretat social","seguridad social","tgss","recaudacion","recaudación","zona bajas emisiones","zbe","hacienda","hisenda","modelo 100","modelo 303","autoliquidacion","autoliquidación","plusvalia","plusvalía","impuesto circulacion"],
  educacion:["universidad","universitat","uab ","upc ","upf ","ub ","uoc ","uned","campus","matricula","matrícula","academia","academía","curso ","cursos","formacion","formación","master ","máster","mba ","udemy","coursera","domestika","linkedin learning","skillshare","colegio","escola","guarderia","guardería","escuela infantil","libro de texto","libreria universitaria","openenglish","open english","british council","oxford house","academia de ingles","academia d'angles","autoescuela","autoescola","dgt examen","permiso conducir"],
  // Videojuegos ANTES que ocio/compras: Steam e Instant Gaming no son «Netflix» ni «Amazon».
  gaming:["steam","instant gaming","instantgaming","instant-gaming","g2a","eneba","cdkeys","humble bundle","epic games","battle.net","vs gamers","versus gamers","playstation store","xbox store","nintendo eshop","nintendo e-shop"],
  // Suscripciones de IA separadas de Ocio (feedback 2026-09-07): son herramientas de trabajo
  // distintas de Netflix/Spotify y el presupuesto tiene que poder enseñarlas por separado.
  ia:["anthropic","claude","claude.ai","openai","chatgpt","chat gpt","gpt-","cursor","midjourney","perplexity","github copilot"],
  ocio:["spotify","netflix","hbo","disney","playstation","xbox","nintendo","fnac","museo","teatro","concierto","decathlon","gym","gimnasio","sport","bolera","google one","google play","googleplay","play store","playstore","icloud","apple.com","apple servic","youtube premium","youtube music","prime video","amazon prime","twitch","crunchyroll","dazn","filmin","movistar plus","rakuten","audible","deezer","tidal","dropbox","notion","canva","duolingo","atraccion","atracción","parque tematico","zoologic","zoológico","aquarium","aquari","escape room","ocio","basic fit","basic-fit","dir ","metropolitan","synergym","fitness park","puregym","mcfit","crossfit","bowling","karaoke","laser tag","minigolf","parque de atracciones","portaventura","ferrari land","tibidabo","skyshowtime","vivagym","viva gym","altafit","anytime fitness","holmes place","go fit","gofit","dreamfit"],
  // Recibos DESPUÉS de ocio: «movistar plus» es streaming; el teléfono Movistar, no.
  // Impuestos en tasas; Sanitas/Adeslas en salud (luz/agua/gas ya van por su lista).
  recibos:["vodafone","yoigo","masmovil","mas movil","pepephone","jazztel","finetwork","simyo","lowi","parlem","digi espa","digi mobil","digi mov","movistar","orange es","orange espana","orange spain","orange fibra","orange movil","o2 es","o2 espa","telefonia","telefonica","fibra optica","factura movil","recibo movil","mapfre","allianz","axa ","axa.","pelayo","zurich","genesis seguro","direct seguros","mutua madrilena","linea directa","reale seguro","helvetia","alquiler","comunidad de prop","administracion de finca","adm fincas","cuota comunidad","prosegur","securitas direct","avatel","adamo","euskaltel","telecable","catalana occidente"],
  compras:["media markt","zara","mango","primark","stradivarius","bershka","pull &","pull&","el corte","amazon","amzn","aliexpress","pccomponentes","mediamarkt","worten","nike","adidas","foot locker","alehop","ale hop","ale-hop","tiger","flying tiger","normal ","tedi","action","casa ","muy mucho","sostrene","søstrene","kiabi","lefties","springfield","cortefiel","jd sports","sprinter","shein","temu","massimo","oysho","cyrillus","calzedonia","intimissimi","clas ohlson","veritas","douglas perfum","cofidis","papeleria","papelería","copisteria","copistería","liberia","libreria","druni","primor","sephora","perfumeria","fnac ","game ","app store","apple store","samsung store","xiaomi store","coolmod","uniqlo","h&m","hm ","pull and bear","bimba y lola","swatch"],
  salud:["farmacia","fcia","clinica","clínica","medico","médico","doctor","dra.","dr.","consulta","ambulatorio","urgencias","hospital","optica","óptica","fisio","fisioterapia","masaje","podologo","podólogo","psicologo","psicólogo","psiquiatra","sanitas","adeslas","asisa","dkv","mutua","quiron","quirón","cima","cap ","centro medico","centro médico","laboratorio","analisis","análisis","radiologia","radiología","dentista","dental","ortodoncia","oculista","oftalmo","cruz verde","procare","vitaldent","vital dent","donte","dental company","general optic","multiopticas","multioptics","promofarma","dosfarma","atida","pocoyofarma"],
  pelu:["peluqueria","perruqueria","barberia","barber","estilis","hair","salon de belleza","nails","manicura","pedicura","lash","cejas","estetica","belleza","depilacion","depilación","corte de pelo","tinte pelo","balayage"],
  // Mascotas ANTES que hogar.
  mascotas:["zooplus","kivet","tiendanimal","miscota","animalis","kiwoko","pienso","veterinario","veterinari","clinica veterinaria","clínica veterinaria","peluqueria canina","peluquería canina","petsia","dogfy","affinity pet","royal canin","hills pet","purina","advance dog","advance cat","gos ","gat ","perro","gato","mascota"],
  hogar:["ikea","leroy","bricomart","bauhaus","ferreteria","muebles","sofa","sofá","lampara","lámpara","tintoreria","tintorería","lavanderia","lavandería","mrw","seur","correos","amazon locker","bricodepot","bricodépôt","aki ","aki.","ferretería","manitas","limpieza hogar","limpiapro","blink ","dyson","rowenta","bosch electro","balay","teka","conforama","jysk","maisons du monde","kave home","bricor"],
  regalos:["regalo","flores","floristeria","floristería","perfumeria","perfumería","interflora","teleflorist","rosas ","ramo ","douglas"],
  joyeria:["joyeria","joyeros","tiffany","cartier","swarovski","tous ","pandora"],
};
/* ¿QUÉ DÍA ES ESTO? EN HORA LOCAL, COMO LO QUE SE LEE EN PANTALLA (2026-09-11/12).
   `dayKey` era `d.toISOString().slice(0,10)` —**UTC**— mientras la etiqueta de la cabecera sale de
   `toLocaleDateString`, que es la hora del móvil. En España cualquier gasto entre las 00:00 y las
   02:00 cae en el día UTC ANTERIOR, así que un día se partía en dos grupos y la misma fecha salía
   DOS VECES seguidas como cabecera. Se ve en su captura del 11/9: «DOMINGO, 6 SEPT» y justo debajo
   otra vez «DOMINGO, 6 SEPT». Medido en Europe/Madrid antes de tocar nada:
     06/09 01:00 local → clave 2026-09-05, etiqueta «domingo, 6 sept»   ← el que parte el día
     06/09 12:00 local → clave 2026-09-06, etiqueta «domingo, 6 sept»
     07/09 00:30 local → clave 2026-09-06, etiqueta «lunes, 7 sept»     ← y este se cuela en el 6
   Afectaba igual a «Hoy» y «Ayer», que salen de comparar esta misma clave: de madrugada, lo de hoy
   se etiquetaba como ayer. Mismo fallo que ya se arregló para el mes (`inicioDeMesMs`, B09-B): la
   app vive en la hora del móvil, no en UTC.

   ⚠ Y VIVE AQUÍ, EN CORE, NO EN i18n: no es traducción, es la regla de qué día es cada cosa, y la
   usan DOS sitios que tienen que decir lo mismo — las cabeceras de Gastos y el orden a mano
   (`sortExpensesForDisplay` / `moveExpenseWithinDay`). Aquellos partían el día con el prefijo ISO
   del string guardado, o sea otra vez UTC: un gasto de madrugada se veía bajo su día local pero su
   clave de orden era la del día anterior, así que **arrastrarlo no hacía nada** — `moveExpenseWithinDay`
   comparaba los dos días, no coincidían y devolvía el estado sin tocar. Dos reglas para la misma
   pregunta es el patrón que ya costó caro ([[misma-regla-en-dos-sitios]]). */
const dayKey=(d)=> String(d.getFullYear())+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
/* El día de un GASTO, que guarda la fecha como texto. Pasa por `dateMs` (que ya sabe de los
   formatos raros del histórico) y de ahí a la clave local. */
function diaDeGasto(e){ return dayKey(new Date(dateMs(e&&e.date))); }

/* PALABRAS QUE SOLO VALEN ENTERAS (2026-09-11). El emparejador va por substring en cuanto una
   palabra tiene 4 letras o más, y eso muerde cuando una MARCA es el principio de una palabra
   corriente. Medido con sus gastos reales de septiembre:

     «AIGUES DE BARCELONA»       → viajes   (debería ser energía)
     «SQ *PASTABAR BARCELONA S.» → viajes   (pasa a «otros»: ver abajo)
     «Taxi Barcelona»            → viajes   (debería ser transporte)

   Culpa de **«barcelo»**, que está en viajes por la cadena de hoteles Barceló y casa dentro de
   BARCELONA. Él vive en Barcelona: le afecta a todo lo que lleve la ciudad en el nombre y no lo
   haya pillado antes una regla anterior.

   Con esta lista, el término pasa por el mismo camino de límite de palabra que ya usaban «bar» o
   «bus»: «Hotel Barceló Sants» sigue casando, «Aigües de Barcelona» ya no.

   `PASTABAR` se queda en **«otros»**, y es lo correcto: «bar» pide límite de palabra y PASTABAR no
   lo tiene, así que nunca fue un bar por mérito propio — caía en viajes de rebote por Barceló.
   Meterle «pastabar» a la lista sería hacerle un traje a un comercio.
   ⚠ La MISMA lista vive en `supabase/functions/_shared/ingest_logic.ts`, y el guardián
   `categorias-dual` exige que digan lo mismo. */
const KW_PALABRA={
  "barcelo":1,    // la cadena Barceló ⊂ BARCELONA — «Aigües de Barcelona» salía como viaje
  /* Las tres de abajo las encontró Cursor buscando la misma forma, y las MIDIÓ antes de
     proponerlas. La de `saba` es la más fea de esta casa, porque es a la vez el aparcamiento SABA
     y el banco de su familia: «Transferencia a banco Sabadell» salía como **Parking**. */
  "saba":1,       // SABA aparcamientos ⊂ SABADELL
  "zara":1,       // Zara ⊂ ZARAGOZA
  "hospital":1,   // hospital ⊂ HOSPITALET
  "midas":1,      // Midas (talleres) como palabra entera
  "mango":1,      // la tienda Mango ⊂ MANGOpay, la pasarela de pago de Vinted (2026-09-12)
  /* Revisión de dinero del 19/11, medidas contra la base: llevan espacio o son un apellido, y
     sueltas casaban dentro de otra cosa. Enteras siguen reconociendo la cadena. */
  "go fit":1,     // ⊂ dieGO FITó, santiaGO FITa: una transferencia a una persona salía como ocio
  "bon area":1,   // ⊂ carBON AREA
  "leclerc":1,    // ⊂ LECLERCq (un apellido)
};
/* PALABRAS QUE TIENEN QUE EMPEZAR PALABRA (2026-09-12). Hermana de `KW_PALABRA`, pero NO la misma,
   y la diferencia es la que hace que funcione:

     · `KW_PALABRA` son PREFIJOS de una palabra más larga (BARCELOna, SABAdell). Necesitan límite
       por los DOS lados, porque el fallo está en lo que viene detrás.
     · `KW_INICIO` son SUFIJOS o infijos (aPOLLOn, tranSPORTe). Les basta con límite por DELANTE.

   Si a estas les pidiera los dos lados, dejarían de reconocer los PLURALES: «POLLOS ASADOS» ya no
   sería un bar. Por eso son dos listas y no una.

   Salieron de barrer sus 237 comercios distintos, y cada una lleva detrás un movimiento SUYO de
   verdad — aquí no se meten palabras por sospecha:

     «Transporte publico»      → ocio     por  sport  ⊂ tranSPORTe      (el peor: ese nombre se repite)
     «BRESSOLGRAMENET S.A.»    → bares    por  ramen  ⊂ bressolgRAMENet
     «APOLLON GALLERY»         → bares    por  pollo  ⊂ aPOLLOn

   ⚠ `mango` ⊂ MANGOpay parecía de esta familia y NO lo es: mango EMPIEZA la palabra, así que
   exigirle límite por delante no lo arregla. Es un prefijo, o sea `KW_PALABRA`. Lo pilló el test.
   ⚠ Probada y DESCARTADA la regla general «límite por delante para TODO término de ≥4 letras»:
   rompe KIWIBURGER y TELEPIZZA, que hoy aciertan de rebote. Medido, no supuesto.
   ⚠ La MISMA lista vive en `supabase/functions/_shared/ingest_logic.ts`, y el guardián
   `categorias-dual` exige que digan lo mismo. */
const KW_INICIO={
  "sport":1,      // ⊂ tranSPORTe
  "ramen":1,      // ⊂ bressolgRAMENet (Santa Coloma de Gramenet)
  "pollo":1,      // ⊂ aPOLLOn
};
/* Retirada de cajero / ATM → traspaso (neutro). Mismas claves en ingest_logic.ts. */
/* Categoría al ALTA de un movimiento nuevo (OB/import/ingest). ATM → traspaso.
   NUNCA meter esto en autoCategory: migrate recategoriza «otros» en cada carga y
   cambiaría totales de meses ya cerrados (bloqueo Claude 2026-09-08, misma regla que IA). */
/* QUÉ CATEGORÍA SUGERIR MIENTRAS ESCRIBES EL CONCEPTO EN APUNTAR (13/9, brief
   `docs/briefs/brief-ia-al-escribir-concepto.md`, opción A elegida por él).
   Función pura: la pantalla le pasa lo que hay y ella dice qué hacer. Dos reglas:
   1. Lo que TÚ tocas manda: si ya elegiste un chip a mano, nada lo mueve (`kwCat` null).
   2. Lo aprendido de tus correcciones y las palabras clave (`categoryOfNewMerchant`) se aplican solas.
   Sin chip de IA desde el 19/11: la Edge `categorize` nunca tuvo OPENAI_API_KEY, así que la «IA»
   solo repetía estas mismas palabras clave con una llamada de red de por medio.
   o = { concepto, tocadaAMano } */
function sugerenciaApuntar(o){
  o=o||{};
  const texto=String(o.concepto||"").trim();
  if(texto.length<3) return { kwCat:null };
  const kw=categoryOfNewMerchant(texto);
  return { kwCat: kw && kw!=="otros" && CAT[kw] && !o.tocadaAMano ? kw : null };
}
function categoryOfNewMerchant(merchant){
  if(isAtmWithdrawal(merchant)) return "traspaso";
  const cat=autoCategory(merchant);
  if(USER_OVERRIDES[catKey(merchant)] && !CAT_NEUTRAS[USER_OVERRIDES[catKey(merchant)]]) return cat;
  const base=aprendidoPorBase(USER_OVERRIDES, merchant, function(v){ return v; });
  if(base && CAT[base] && !CAT_NEUTRAS[base]) return base;
  return mobilityCategoryOfNewMerchant(merchant,cat);
}
/* LO APRENDIDO VALE PARA EL MISMO COMERCIO AUNQUE EL BANCO LO ESCRIBA DISTINTO (19/11).
   Lo que él corrige se guardaba por el texto EXACTO: «Mercadona 1234» no enseñaba nada a
   «MERCADONA 5678», ni «Pepe Mobile, S.L.U.» a «PEPE MOBILE SLU». Medido antes de tocar: las tres
   parejas caían otra vez en la palabra clave, y él veía que «no aprende».
   La base quita lo que cambia de un cargo a otro sin cambiar de sitio: signos, números (tienda,
   tarjeta, fecha) y letras sueltas (S.A., S.L.U.). Solo para ALTAS: `autoCategory` también relee
   el «Otros» viejo y movería meses cerrados. Y no vale si lo que queda es genérico («Compra 123»,
   «Transferencia») —el mismo agujero que «Movimiento» en `setCat`— ni si dos correcciones de la
   misma base dicen cosas distintas: entonces no se sabe cuál quiso y manda la palabra clave. */
const BASE_GENERICA={compra:1,compras:1,pago:1,pagos:1,tarjeta:1,tarj:1,transferencia:1,transf:1,trf:1,bizum:1,
  recibo:1,cargo:1,abono:1,ingreso:1,traspaso:1,nomina:1,movimiento:1,gasto:1,operacion:1,adeudo:1,domiciliacion:1,
  devolucion:1,comision:1,de:1,del:1,en:1,la:1,el:1,con:1,por:1,para:1,enviado:1,recibido:1,
  /* Pasarelas y mercados cuyo único distintivo es un código («AMZN Mktp ES*2K4XY12Z0», «PAYPAL
     *1234567»): corregir UN pedido mandaba todos los siguientes a esa categoría. Y el tipo de
     local con un número («Taxi 4421», «Bar 21», «Farmacia 0453») son comercios distintos. Con
     nombre detrás («PAYPAL *STEAM», «Bar Pepe») siguen aprendiéndose (revisión de dinero, 19/11). */
  amzn:1,amazon:1,mktp:1,marketplace:1,paypal:1,sumup:1,izettle:1,zettle:1,
  taxi:1,bar:1,cafe:1,cafeteria:1,restaurante:1,restaurant:1,tienda:1,botiga:1,parking:1,aparcamiento:1,
  farmacia:1,fcia:1,gasolinera:1,supermercado:1,estanco:1,kiosko:1,quiosco:1,panaderia:1,peluqueria:1,
  hotel:1,cuota:1,prestamo:1,factura:1,pedido:1};
// La forma jurídica («SLU» junta o «S.L.U.» en letras sueltas) no distingue un comercio de otro.
const BASE_SOCIEDAD={sa:1,sl:1,slu:1,sau:1,sll:1,slp:1,scp:1,sccl:1,cb:1,ltd:1,inc:1,gmbh:1,bv:1,srl:1};
function comercioBase(merchant){
  const w=catKey(merchant).replace(/[^a-z0-9]+/g," ").split(" ").filter(function(x){ return x.length>1 && !/\d/.test(x) && !BASE_SOCIEDAD[x]; });
  return w.some(function(x){ return x.length>=3 && !BASE_GENERICA[x]; }) ? w.join(" ") : "";
}
const _baseIdx=new WeakMap();
/* `map` es USER_OVERRIDES o USER_CAT_RULES (se reasignan enteros al cambiar: el índice se
   recalcula solo). `sufijo` separa la base del resto de la clave; `cat` saca la categoría. */
function aprendidoPorBase(map, merchant, cat, sufijo){
  const b=comercioBase(merchant);
  if(!b || !map) return null;
  let idx=_baseIdx.get(map);
  if(!idx){
    idx={};
    for(const k in map){
      const i=sufijo?k.indexOf("|"):-1, kb=comercioBase(i<0?k:k.slice(0,i))+(i<0?"":k.slice(i)), v=map[k], c=cat(v);
      if(!kb || kb.charAt(0)==="|" || !c) continue;
      if(idx[kb]===undefined) idx[kb]=v;
      else if(idx[kb] && cat(idx[kb])!==c) idx[kb]=null;
      // Misma categoría por dos caminos: vale desde la PRIMERA vez que lo enseñó.
      else if(idx[kb] && sufijo && v.at<idx[kb].at) idx[kb]=v;
    }
    _baseIdx.set(map, idx);
  }
  return idx[b+(sufijo||"")]||null;
}
// Solo altas nuevas: autoCategory también se usa para leer/migrar «Otros» antiguos.
// Una marca energética sola no prueba carburante; comida y suministros conservan su finalidad.
/* LAS CATEGORÍAS NUEVAS DE #794 SOLO PARA ALTAS. Afinan lo que ya decía la palabra clave: la tienda
   de ropa sale de Compras, el gimnasio de Ocio, la aseguradora de Recibos, la comisión de Otros. No
   van en `KW` a propósito: `autoCategory` relee filas guardadas y `migrate` lo que está en «otros», y
   así le cambiarían meses cerrados. Espejo EXACTO en `ingest_logic.ts` (guardián `categorias-dual`). */
function categoriaNuevaDeAlta(c,cat){
  /* TRES QUE YA SALÍAN MAL (taxonomía 06/12): una palabra corta de otra lista casaba dentro del
     nombre. PokerStars ⊂ «poke» (bares), Grimaldi ⊂ «aldi» (súper), BiciMAD ⊂ «cima» (salud). Solo
     altas: en `KW` cambiarían lo ya guardado. */
  if(cat==="super" && /\bgrimaldi\b/.test(c)) return "viajes";
  if((cat==="salud"||cat==="otros") && /\bbicimad\b/.test(c)) return "transporte";
  /* Juego ANTES que nada: «sportium» empieza por «sport» (ocio) y «pokerstars» por «poke» (bares). */
  /* «JUEGOS ONCE» casa «gos » (perro en catalán, mascotas) en la app. */
  if((cat==="otros"||cat==="bares"||cat==="ocio"||cat==="compras"||cat==="tasas"||cat==="mascotas") &&
    /\b(loterias?|loteria nacional|selae|la primitiva|bonoloto|euromillones?|tulotero|juegos ?once|cupon (?:de la )?once|bet365|codere|sportium|bwin|luckia|william hill|betfair|kirolbet|retabet|marathonbet|casinos?|bingo|pokerstars|casumo)\b/.test(c)) return "juego";
  if((cat==="otros"||cat==="recibos"||cat==="tasas") && !/\bobreras\b/.test(c) &&
    /\b(comision(?:es)?|comissio(?:ns)?|commissions?|cuota (?:de )?mantenimiento|mantenimiento (?:de )?(?:la )?(?:cuenta|tarjeta)|quota (?:de )?manteniment|cuota (?:anual )?(?:de )?tarjeta|descubierto|bank fees?|card fees?|account fees?|monthly fees?)\b/.test(c)) return "comisiones";
  if((cat==="recibos"||cat==="otros") &&
    /\b(seguros?|segur|asegurador[a-z]*|poliza|polissa|mapfre|allianz|axa|pelayo|zurich|genesis|direct seguros|mutua madrilena|linea directa|reale|helvetia|catalana occidente|generali|santalucia|santa lucia|verti|insurance)\b/.test(c)) return "seguros";
  if((cat==="ocio"||cat==="compras"||cat==="otros") &&
    /\b(gym|gimnasio|gimnas|fitness|basic ?fit|synergym|crossfit|vivagym|viva gym|altafit|holmes place|go ?fit|dreamfit|mcfit|decathlon|sprinter|polideportivo|poliesportiu|club deportivo|club esportiu|piscina municipal|yoga|pilates)\b/.test(c)) return "deporte";
  // Benetton y las otras marcas de ropa de la lista: caían en «otros» (#1107).
  if((cat==="compras"||cat==="otros") && !/\bzara home\b/.test(c) &&
    /\b(zara|mango|primark|stradivarius|bershka|pull ?& ?bear|pull and bear|lefties|kiabi|springfield|cortefiel|massimo dutti|oysho|uniqlo|desigual|h ?& ?m|c ?& ?a|deichmann|skechers|foot locker|calzedonia|intimissimi|tezenis|womens? ?secret|benetton|sisley|pepe jeans|tommy hilfiger|jack ?& ?jones|sfera|celio|pimkie|zapateria|sabateria|zapatos|calzado|ropa|roba|boutique|clothing|shoes)\b/.test(c)) return "ropa";
  // «Clínica veterinaria» caía en Salud por «clinica» (salud va antes que mascotas en KW).
  if((cat==="salud"||cat==="otros"||cat==="compras") && /\b(veterinari[a-z]*|vet)\b/.test(c)) return "mascotas";
  /* BELLEZA (#1105): antes de las demás, que no casan estas palabras. */
  // «Nails Bar» no es un bar: la palabra corta de Bares ganaba a la de uñas.
  if(cat==="bares" && /\b(nails?|brows?|lash|manicura|pedicura|wax) bar\b/.test(c)) return "belleza";
  if((cat==="pelu"||cat==="compras"||cat==="regalos"||cat==="salud"||cat==="otros") && !/\b(peluquer[a-z]*|perruquer[a-z]*|barber[a-z]*|hair)\b/.test(c) &&
    /\b(estetica|belleza|beauty|nails|manicura|pedicura|lash|cejas|depilacion|depilacio|sephora|douglas|primor|perfumerias?|spa|masajes?|wax(?:ing)?)\b/.test(c)) return "belleza";
  /* LAS OCHO DE LA TAXONOMÍA (06/12, «todas y más»). Mismo trato que las de #794: solo altas, y cada
     una solo desde la que hoy se lleva ese gasto. Préstamos no es categoría: cuelga de Deudas. */
  if((cat==="recibos"||cat==="otros") &&
    /\b(movistar|vodafone|orange (?:es|espana|spain|fibra|movil)|yoigo|simyo|lowi|digi (?:mobil|espa|mov)[a-z]*|pepephone|lebara|lycamobile|o2 (?:es|espa)[a-z]*|jazztel|masmovil|mas movil|finetwork|avatel|adamo|parlem|euskaltel|telecable|virgin telco|fibra optica|telefono fijo|telefonia|linia fixa)\b/.test(c)) return "telefonia";
  if((cat==="recibos"||cat==="otros"||cat==="compras") &&
    /\b(alquiler (?:de )?(?:la )?(?:vivienda|piso|casa|habitacion)|lloguer (?:del? )?(?:pis|habitatge)|fianza alquiler|hipotecas?|prestamo hipotecario|mortgage|rent payment|comunidad (?:de )?(?:prop[a-z]*|vecinos)|cuota comunidad|comunitat (?:de )?(?:propietaris|veins)|administracion de fincas|administrador de fincas|derrama|trastero|guardamuebles|bluespace|homebox|idealista|fotocasa|habitaclia)\b/.test(c)) return "vivienda";
  /* FERIA (#860, 07/12: «faltan Feria»). La caseta, la tómbola o los cacharritos llegaban a Otros. */
  if((cat==="otros"||cat==="compras") &&
    /\b(ferias?|fira|fires|recinto ferial|real de la feria|atracciones de feria|tombola|autos de choque)\b/.test(c)) return "ocio";
  if((cat==="ocio"||cat==="compras"||cat==="otros"||cat==="recibos") &&
    /\b(netflix|hbo|hbo max|max\.com|disneyplus|disney plus|prime video|amazon prime|filmin|movistar plus|skyshowtime|atresplayer|mitele plus|apple tv|spotify|apple music|youtube (?:music|premium)|deezer|tidal|audible|storytel|kindle unlimited|icloud|google one|dropbox|onedrive|microsoft 365|office 365|adobe|notion|canva|duolingo|1password|nordvpn|real[- ]?debrid|alldebrid|premiumize|crunchyroll|kiosko y mas|zinio|nytimes|dazn|laliga tv|movistar laliga|nba league pass)\b|\bdisney\+/.test(c)) return "suscripciones";
  if((cat==="otros"||cat==="compras") &&
    /\b(estanco|estanc|expendeduria|tabacos?|tabac|tabacs|tabaqueria|vape|vapeo|vaper|vapers|iqos|smokers)\b/.test(c)) return "tabaco";
  if((cat==="educacion"||cat==="compras"||cat==="otros"||cat==="ocio") && !/\b(canin[ao]s?|perros?|gossos?)\b/.test(c) &&
    /\b(guarderias?|escola bressol|escoles bressol|escuela infantil|llar d.?infants|kindergarten|nursery|comedor escolar|menjador escolar|ampa|extraescolar(?:es|s)?|casal d.?estiu|campamentos?|colonias|summer camp|kids ?& ?us|juguettos|toys ?r ?us|imaginarium|toy planet|jugueteria|joguineria|lego store|prenatal|chicco|bebitus|tuc tuc|okaidi|panales|canguro|cangur|babysitter|nanny|sitly)\b/.test(c)) return "hijos";
  if((cat==="otros"||cat==="recibos"||cat==="compras"||cat==="ocio") &&
    /\b(cruz roja|creu roja|caritas|unicef|acnur|medicos sin fronteras|metges sense fronteres|msf|oxfam|intermon|save the children|greenpeace|aldeas infantiles|manos unidas|wwf|amnistia internacional|aecc|donativos?|donacion|donacio|parroquia|diocesis|xtantos|patreon|verkami|goteo|gofundme|ko-fi|kickstarter)\b/.test(c)) return "donaciones";
  if((cat==="tasas"||cat==="otros"||cat==="compras"||cat==="educacion"||cat==="recibos") &&
    /\b(cuota (?:de )?autonomos?|autonomos|autonoms|tgss reta|cuota reta|reta autonomos|regimen especial (?:de )?trabajadores autonomos|coworking|wework|talent garden|regus|utopicus|taxdown|quipu|holded|infoautonomos|cuota colegial|colegio oficial|ilustre colegio)\b/.test(c)) return "autonomo";
  return null;
}
function mobilityCategoryOfNewMerchant(merchant,cat){
  const c=catKey(merchant);
  const nueva=categoriaNuevaDeAlta(c,cat);
  if(nueva) return nueva;
  // La sanción manda sobre el lugar donde ocurrió; una app de parking, una administración
  // o una autopista sin detalle no prueban estos destinos. Solo altas nuevas (petición3/10).
  if(cat==="transporte" || cat==="otros" || cat==="tasas" || cat==="parking"){
    if(/\bmult[ae]s?\b|\bsancio(?:n)? (?:de )?(?:trafico|transit)\b|\b(?:traffic|parking) fines?\b/.test(c)) return "multas";
    if(/\bzona (?:azul|blava)\b|\bestacionamiento regulado\b|\baparcament regulat\b/.test(c)) return "zona_azul";
    if(/\bpeajes?\b|\bpeatges?\b|\btoll (?:road|payment)\b/.test(c)) return "peajes";
  }
  if(cat!=="transporte" && cat!=="otros") return cat;
  if(/\buber[^a-z0-9]*eats\b/.test(c)) return "bares";
  if(/\b(recarga|recarrega|carga|carrega)\b.*electric|electric.*\b(recarga|recarrega|carga|carrega)\b|\bev charging\b|\bcharging station\b/.test(c)) return "transporte";
  if(/\brepsol\b/.test(c)){
    if(/\bluz\b|electric|energia/.test(c)) return "luz";
    if(/\bgas natural\b|\bfactura gas\b/.test(c)) return "gas";
  }
  if(/\b(gasolina|gasolinera|gasoleo|carburante|fuel|petrol|benzina|ballenoil|plenergy|petrocat|petronor|meroil|esclatoil)\b|\bestacion de servicio\b|\bcarrefour gas\b|\b(repsol|cepsa|shell|bp|galp)\b.*\bdiesel\b/.test(c)) return "gasolina";
  if(/\b(taxi|cabify|uber|moove|bolt|free ?now|ambitus)\b/.test(c)) return "taxi";
  return cat;
}
function isAtmWithdrawal(merchant){
  const c=(merchant||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  if(!c) return false;
  if(c.indexOf("cajero")!==-1) return true;
  if(c.indexOf("cash withdrawal")!==-1 || c.indexOf("cashwithdrawal")!==-1) return true;
  if(c.indexOf("retirada de efectivo")!==-1) return true;
  if(c.indexOf("reintegro")!==-1) return true;
  if(c.indexOf("retrait")!==-1 && c.indexOf("espece")!==-1) return true;
  if(/\batm\b/.test(c)) return true;
  return false;
}
/* Cada vuelta a primer plano rebaja el histórico entero y `expenseFromRow` vuelve a adivinar la
   categoría de TODAS las filas sin categoría propia: ~0,3 ms por fila a CPU×6, un frame congelado
   de 300-480 ms con 3.500 gastos justo al volver (diagnóstico de lag, 19/10/2026). Las palabras
   clave son constantes, así que el barrido se recuerda por texto normalizado; los overrides del
   usuario se siguen leyendo en vivo porque cambian al recategorizar. Con tope para no crecer.
   ⚠ Si `KW`, `KW_PALABRA`, `KW_INICIO` o `MERCHANT_OVERRIDES` llegan a cambiar en ejecución
   (palabras aprendidas…), ese punto tiene que vaciar `_AC_KW` o devolvería categorías viejas. */
const _AC_KW=new Map();
function autoCategory(merchant){
  const c=(merchant||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const key=c.trim();
  if(USER_OVERRIDES[key] && !CAT_NEUTRAS[USER_OVERRIDES[key]]) return USER_OVERRIDES[key];
  let cat=_AC_KW.get(c);
  if(cat===undefined){
    if(_AC_KW.size>=5000) _AC_KW.clear();
    cat=autoCategoryKw(c); _AC_KW.set(c,cat);
  }
  return cat;
}
function autoCategoryKw(c){
  // "Inversi\u00f3n" NUNCA se adivina por comercio (2026-08-04). Es una categor\u00eda de DESTINO del dinero,
  // no un tipo de tienda: solo la pone el aporte autom\u00e1tico reconocido por importe exacto
  // (`importObExpenses`) o el usuario a mano. Sin este blindaje, un override envenenado \u2014el que
  // dej\u00f3 el bug de "Movimiento", ver `fixMovInvasion`\u2014 convierte en Inversi\u00f3n CUALQUIER gasto que
  // pase por aqu\u00ed: fue lo que volvi\u00f3 a marcar solo un parking de zona azul de 9,50 \u20ac cada vez que
  // abr\u00eda la app, porque `migrate` re-categoriza todo lo que est\u00e9 en "otros" y no sea manual.
  for(const k in MERCHANT_OVERRIDES){ if(c.indexOf(k)!==-1) return MERCHANT_OVERRIDES[k]; }  // overrides de ejemplo
  // Keywords cortas (bar, bus…) con límite de palabra: si no, "Barcelona" caía en bares
  // por el substring «bar» (bug Kinepolis 2026-07-17).
  const hit=function(hay, needle){
    if(needle.length>=4 && !KW_PALABRA[needle] && !KW_INICIO[needle]) return hay.indexOf(needle)!==-1;
    const soloInicio=!!KW_INICIO[needle];   // le basta con EMPEZAR palabra: así «pollos» sigue casando
    let i=0;
    while((i=hay.indexOf(needle,i))!==-1){
      const before=i===0 || /[^a-z0-9]/.test(hay.charAt(i-1));
      const after=i+needle.length>=hay.length || /[^a-z0-9]/.test(hay.charAt(i+needle.length));
      if(before && (soloInicio || after)) return true;
      i++;
    }
    return false;
  };
  /* El NOMBRE de una cadena no manda sobre lo que dice el resto del texto (revisión de dinero,
     19/11; misma regla en `ingest_logic.ts`). Un súper con surtidor (BonÀrea, Leclerc, Carrefour)
     cobra el carburante con su nombre, y «super» se mira antes: «BONAREA GASOLINERA GUISSONA» es
     gasolina, también al releer lo guardado. El aparcamiento de un súper («Parking Leclerc») sigue
     buscando en las listas de después. Y «Adamo Telecom Iberia» es una operadora, no la aerolínea. */
  for(const cat in KW){
    if(!KW[cat].some(function(k){ return hit(c,k); })) continue;
    if(cat==="super"){
      if(/\b(gasolinera|gasoleo|carburante)\b|\bestacion de servicio\b|\bcarrefour gas\b/.test(c)) return "gasolina";
      if(/\b(parking|aparcamiento|aparcament)\b/.test(c)) continue;
    }
    if(cat==="viajes" && /\btelecom\b/.test(c)) continue;
    return cat;
  }
  return "otros";
}
function resolveCategory(sheetCat, merchant){
  // "ambas": usa la del Sheet; si falta o es "otros", autodetecta por comercio
  // Las especiales están fuera de CAT. Reinterpretarlas al bajar la nube convertía inversión
  // y traspaso en gasto ordinario, aunque el servidor los excluyera (B09-D, 2026-09-08).
  if(sheetCat==="ingreso"||sheetCat==="inversion"||sheetCat==="traspaso"||sheetCat==="deudas") return sheetCat;
  if(sheetCat && sheetCat!=="otros" && CAT[sheetCat]) return sheetCat;
  return autoCategory(merchant);
}

/* ---------- Entidades (bancos/brókers) ---------- */
const ENT = {
  sabadell:       { label:"Sabadell",       mono:"Sb", color:"#4A9FE8" },
  revolut:        { label:"Revolut",        mono:"Rv", color:"#5FD08A" },
  trade_republic: { label:"Trade Republic", mono:"TR", color:"#E6C36A" },
  myinvestor:     { label:"MyInvestor",     mono:"MI", color:"#C9A0E0" },
  // Brókers por fichero (18/11): sin PNG oficial que recortar, el monograma de la casa, nunca un logo
  // dibujado. Colores ya de la app y sin repetir el de otro banco (#E2705F es Santander); IBKR en azul y no
  // en coral, que en esta app es pérdida y alerta. `ink`: el color de las letras cuando el del fondo es
  // tan claro que en tema claro no llega a 3:1 (`--ink-cian` solo existe en claro: #2F7F98). `short`: la línea de origen («15 nov · IBKR»), que con letra grande no cabía.
  degiro:         { label:"DEGIRO",         mono:"DG", color:"#9BD0E0", ink:"var(--ink-cian,#9BD0E0)" },
  ibkr:           { label:"Interactive Brokers", mono:"IB", color:"var(--blue)", short:"IBKR" },
  // Kraken por clave de solo lectura (19/11): sin logo que recortar, monograma; el color neutro de la
  // casa (`--cream` se oscurece solo en claro) para no repetir el morado de MyInvestor.
  kraken:         { label:"Kraken",         mono:"Kr", color:"var(--cream)" },
  caixabank:      { label:"CaixaBank",      mono:"Cx", color:"#3FA9E0" },
  bbva:           { label:"BBVA",           mono:"BB", color:"#4B7FD6" },
  santander:      { label:"Santander",      mono:"Sa", color:"#E2705F" },
  ing:            { label:"ING",            mono:"IN", color:"#E2A05F" },
  openbank:       { label:"Openbank",       mono:"Ob", color:"#E2705F" },
  bankinter:      { label:"Bankinter",      mono:"Bk", color:"#E2A05F" },
  n26:            { label:"N26",            mono:"N2", color:"#3FB8A0" },
  kutxabank:      { label:"Kutxabank",      mono:"Ku", color:"#5FB0D0" },
  abanca:         { label:"Abanca",         mono:"Ab", color:"#5F90D0" },
  unicaja:        { label:"Unicaja",        mono:"Un", color:"#5FA0C0" },
  cajamar:        { label:"Cajamar",        mono:"Cj", color:"#6FB08A" },
  imagin:         { label:"imagin",         mono:"im", color:"#3FC0A8" },
  // Para el alta manual (#1128): faltaban bancos de aquí tan
  // comunes como Ibercaja. Monograma y colores que ya usa la app, sin logo dibujado.
  ibercaja:       { label:"Ibercaja",       mono:"Ib", color:"#5F90D0" },
  caja_rural:     { label:"Caja Rural",     mono:"CR", color:"#6FB08A" },
  laboral_kutxa:  { label:"Laboral Kutxa",  mono:"LK", color:"#5FB0D0" },
  cajasur:        { label:"Cajasur",        mono:"Cs", color:"#3FB8A0" },
  deutsche_bank:  { label:"Deutsche Bank",  mono:"DB", color:"#4B7FD6" },
  targobank:      { label:"Targobank",      mono:"Tg", color:"#5FA0C0" },
  familia:        { label:"Familia",        mono:"Fa", color:"#E2705F" },
  // Sobre de billetes (tanda 6): nunca Open Banking, no es gasto diario.
  efectivo:       { label:"Efectivo",       mono:"€",  color:"#8FA89A" },
};
/* «sin_banco»: el recibo o la deuda que se apunta sin tener aún ninguna cuenta. Antes nacía en «Sabadell»,
   inventado y guardado (primer día, 13/12/2026). Va escrito y no vacío porque los motores leen una cuenta
   vacía como Sabadell (lo de antes), y fuera de ENT para que ningún selector lo ofrezca como banco. */
const entOf = (id)=> id==="familia"&&CURLANG!=="es" ? Object.assign({},ENT.familia,{label:t("sv_familia")}) : ENT[id] || { label:id==="sin_banco"?t("sv_sin_banco"):id, mono:"··", color:"#8FA89A" };
/* BOLSAS DE AHORRO. `state.aportaciones` sigue siendo la ÚNICA lista (el ahorro al mes es su suma); cada fila puede llevar
   `bolsa`: "emergencia", "inversion" o "propia" (una bolsa que añade el usuario, con su `name`). Sin marca —todo lo de antes—
   es «otros»: no se migra ni se reescribe nada, y un móvil con la versión anterior sigue sumando lo mismo. */
const BOLSAS_FIJAS=["emergencia","inversion","otros"];
function bolsaDe(a){ const b=a&&a.bolsa; return b==="emergencia"||b==="inversion"||b==="propia"?b:"otros"; }
// Lo que una inversión del mes puede cubrir: «Inversión» y lo de siempre. Emergencia y las propias, no.
function bolsaInvierte(a){ const b=bolsaDe(a); return b==="inversion"||b==="otros"; }
// Dónde se puede haber invertido el dinero de una bolsa (el banco de la fila es un bróker).
const BOLSA_BROKERS=["trade_republic","myinvestor","degiro","ibkr","kraken"];
function bolsaEnBroker(a){ return !!a&&BOLSA_BROKERS.indexOf(a.ent)>=0; }
/* QUÉ META ALIMENTA CADA APORTACIÓN (#991, 10/12/2026: «libertad para todo lo que sea bolsa y ahorro para el colchón»).
   Desde el trozo 9 la hoja de Ahorro no tiene selector de apartado y las filas nacen sin `bolsa` («otros»): su «Fondo de
   emergencia» de 1.000 €/mes no llegaba al colchón y la Libertad decía «Al mes 0 €». Se DEDUCE, sin escribir nada:
   marcada de emergencia, o sin marca y con nombre de colchón → el colchón; inversión y el resto sin marca → la Libertad.
   Las propias son de su propia meta (`mbOfertas`), de ninguna de las dos. */
const BOLSA_COLCHON_RE=/emerg[eè]nc|colch[oó]n|matal[aà]s/i;
function bolsaMetaDe(a){
  const b=bolsaDe(a);
  if(b==="emergencia") return "emergencia";
  if(b==="inversion") return "libertad";
  if(b==="otros") return BOLSA_COLCHON_RE.test(String(a&&a.name||""))?"emergencia":"libertad";
  return null;
}
// Lo que la aportación mensual manda a «emergencia» (colchón) o «libertad», en céntimos y fila a fila.
function aportacionMetaCts(state, kind){
  return ((state&&state.aportaciones)||[]).reduce(function(n,a){ return n+(a&&bolsaMetaDe(a)===kind?Math.round((Number(a.amount)||0)*100):0); },0);
}
// Emergencia, Inversión, las propias y al final «Otros». `c` en céntimos, sumando fila a fila.
function bolsasDeAhorro(aps){
  const rows=(aps||[]).filter(Boolean);
  const suma=function(f){ return f.reduce(function(n,a){ return n+Math.round((Number(a.amount)||0)*100); },0); };
  const fijas=BOLSAS_FIJAS.map(function(k){
    const filas=rows.filter(function(a){ return bolsaDe(a)===k; });
    return {key:k,kind:k,filas:filas,c:suma(filas)};
  });
  const propias=rows.filter(function(a){ return bolsaDe(a)==="propia"; }).map(function(a){
    return {key:"propia:"+a.id,kind:"propia",name:a.name,filas:[a],c:suma([a])};
  });
  return fijas.slice(0,2).concat(propias,fijas.slice(2));
}
function bolsaNombre(b){ return b.kind==="propia"?(b.name||t("d_saving")):t("bolsa_"+b.kind); }
/* AHORRO AL MES, UN NÚMERO (diseño de Metas, 29/11/2026): `state.ahorroMes` en € (null = sin fijar). Desde el 30/11/2026
   ninguna pantalla lo lee ni lo escribe (el dueño quitó el campo de la hoja del presupuesto: el ahorro se lleva en Metas),
   pero el dato es suyo y no se borra: la migración y su validación siguen, para que una copia con él no se lea dañada y
   la nube de la versión anterior no lo pierda. Devuelve céntimos. */
function ahorroMesFijado(s){ const v=s&&s.ahorroMes; return typeof v==="number"&&isFinite(v)&&v>=0; }
function ahorroMesCts(s){
  if(ahorroMesFijado(s)) return bolsaCts(s.ahorroMes);
  return ((s&&s.aportaciones)||[]).reduce(function(n,a){ return n+(a?Math.round((Number(a.amount)||0)*100):0); },0);
}
/* La migración, una vez y al cargar: `ahorroMes` = la suma de las aportaciones, al céntimo (sin filas, null). Solo si el
   campo no existe —`null` es «sin fijar» y se respeta— y sin tocar las filas: ni `bolsa`, ni `viene`, ni `previo`. */
function ahorroMesMigrado(s){
  if(!s||typeof s!=="object"||s.ahorroMes!==undefined) return s;
  const aps=(Array.isArray(s.aportaciones)?s.aportaciones:[]).filter(Boolean);
  return Object.assign({},s,{ahorroMes:aps.length?ahorroMesCts({aportaciones:aps})/100:null});
}
/* Lo cambiado en la hoja de Inicio, sobre la lista del momento de escribir. `cambios` = {clave: euros} SOLO de las bolsas
   tocadas (null = quitar una propia); `nuevas` = [{name,amount}]. Una bolsa con una fila cambia su importe (conserva id,
   banco y nombre); sin filas, nace una; con VARIAS filas no se toca (se editan una a una en Cartera): repartir un total
   entre ellas sería inventar.
   Lo que en un mismo guardado baja de una fila y sube en otra es el mismo dinero, euro por euro (en el orden de la hoja);
   lo que sube de más es dinero nuevo. La fila que lo recibe lo apunta en `viene` [{id,ent,amount,d,con,queda}] (fila y
   banco de origen, día, y cómo quedaron las dos filas): así `planReparto` no cuenta dos veces lo invertido ese mes.
   Aparte, cada fila que cambia en un reparto guarda en `previo` [{d,ent,amount}] lo que valía hasta ese día, para que
   la gráfica no reescriba el pasado (`de` = fila que desapareció en el reparto).
   Solo cambia de banco la fila sin banco (o nueva) cuyo importe ENTERO viene de uno: con una parte no se le inventa. */
function bolsaCts(v){ return Math.round(Math.max(0,Number(v)||0)*100); }
/* Lo de `viene` que aún vale: del periodo en curso y con las dos filas tal como quedaron. Pasado el mes es dinero de
   la propia fila, y una edición por fuera (también desde una versión anterior, que conserva el campo) lo anula. */
function vieneVigente(row, aps, desdeMs, hastaMs){
  return ((row&&row.viene)||[]).filter(function(v){
    const ms=Date.parse(v.d+"T12:00:00Z");
    if(!(ms>=desdeMs&&(hastaMs==null||ms<hastaMs))||bolsaCts(row.amount)!==bolsaCts(v.con)) return false;
    if(v.id===row.id) return true;
    const o=(aps||[]).find(function(x){ return x&&x.id===v.id; });
    return v.queda==null?!o:!!o&&bolsaCts(o.amount)===bolsaCts(v.queda)&&(o.ent||"")===v.ent;
  });
}
/* Las aportaciones tal como valían un día, para reconocer la salida de entonces. Sin repartos, la lista de siempre.
   El mismo día del reparto valen las de antes y las de después. */
function aportacionesEnDia(aps, day){
  const out=[];
  (aps||[]).forEach(function(a){
    if(!a) return;
    if(!a.previo){ out.push(a); return; }
    const historias={"":[]};
    a.previo.forEach(function(p){ (historias[p.de||""]=historias[p.de||""]||[]).push(p); });
    Object.keys(historias).forEach(function(de){
      const l=historias[de].slice().sort(function(x,y){ return x.d<y.d?-1:x.d>y.d?1:0; });
      const i=l.findIndex(function(p){ return p.d>=day; });
      if(i>=0) out.push(l[i]);
      if(i<0||l[i].d===day){
        const luego=i>=0&&l[i+1]?l[i+1]:(de?null:a);
        if(luego) out.push(luego);
      }
    });
  });
  return out;
}
function isEfectivoEnt(aOrEnt){
  const e=(aOrEnt&&typeof aOrEnt==="object")?aOrEnt.ent:aOrEnt;
  return e==="efectivo";
}

function fxTableOf(s){
  const tbl=Object.assign({},s&&s.fxRates||{});
  // El respaldo USD es un tipo guardado, nunca una cotización ficticia para un estado vacío.
  if((!Number.isFinite(Number(tbl.USD))||!(Number(tbl.USD)>0))&&Number.isFinite(Number(s&&s.fx))&&Number(s&&s.fx)>0) tbl.USD=Number(s.fx);
  return tbl;
}
function fxRateOf(cur,s){
  const c=String(cur||"EUR").trim().toUpperCase();
  const r=c==="EUR"?1:Number(fxTableOf(s)[c]);
  return Number.isFinite(r)&&r>0?r:null;
}
/** Sin cambio no hay EUR: los consumidores conservan el original y avisan del total parcial. */
function toEurAmt(amount, cur, s){
  if(amount==null) return null;
  const n=Number(amount), r=fxRateOf(cur,s);
  return Number.isFinite(n)&&r!=null&&Number.isFinite(n*r)?+(n*r).toFixed(2):null;
}
function fromEurAmt(amountEur, cur, s){
  if(amountEur==null) return null;
  const n=Number(amountEur), r=fxRateOf(cur,s);
  return Number.isFinite(n)&&r!=null&&Number.isFinite(n/r)?n/r:null;
}
function fxAmountText(amount,cur,s,fmt){
  const converted=toEurAmt(amount,cur,s);
  return converted==null ? NF.format(Number(amount)||0)+" "+String(cur||"EUR").toUpperCase()+" · "+t("fx_unconverted") : (fmt||eur)(converted);
}
function fxMissingOf(s){
  return (s.obAccounts||[]).filter(function(o){ return toEurAmt(o.value,o.cur,s)==null; }).length+
    (s.investments||[]).filter(function(i){ return invValueEur(i,s)==null||invCostEur(i,s)==null; }).length;
}
function FxNotice({missing}){
  return missing>0 ? React.createElement("div",{className:"hint","data-fx-incomplete":"1",role:"status"},t("fx_total_incomplete")) : null;
}
/** Coste en € anclado (costEur) o conversión spot del cost nativo. */
/* Lo que el fichero del bróker ya NO trae (`fileGone`, vendido) pesa 0 en todos los totales
   (revisión de dinero 18/11): marcado pero sumando, su valor congelado contaba dos veces si se
   vendió para comprar otra cosa. La fila sigue a la vista, con su aviso, para borrarla o corregirla. */
function invCostEur(i, s){
  if(!i||i.fileGone) return 0;
  if(typeof i.costEur==="number"&&isFinite(i.costEur)) return i.costEur;
  return toEurAmt(i.cost||0, i.cur||"EUR", s);
}
function invValueEur(i, s){
  if(i&&i.fileGone) return 0;
  return toEurAmt(i&&i.value||0, i&&i.cur||"EUR", s);
}
/* DE CUÁNDO SON LOS DATOS DE INVERSIÓN (29/11/2026). El aviso «datos del miércoles» de Cartera y
   Metas miraba solo `lastPriceSync`, que escribe la consulta manual de cotizaciones: si los brókers
   sincronizaban después, las cifras eran de hoy y el aviso seguía diciendo que eran viejas. Vale lo
   más reciente entre esa consulta, el `brokerAt` de cada posición (puente de TR) y el sello de la
   última lectura buena del bróker de cada posición (TR, MyInvestor, conexiones por API). Solo cuentan
   las posiciones que suman: lo vendido (`fileGone`) pesa 0 y su fecha no refresca nada. Una sola regla
   para todos los avisos (misma-regla-en-dos-sitios). → ms, 0 si no hay ninguna fecha. */
function invDatosAtMs(state){
  const ms=function(v){ const n=typeof v==="number"?v:Date.parse(v||""); return isFinite(n)&&n>0?n:0; };
  const api=(state&&state.brokerApi)||{};
  let best=ms(state&&state.lastPriceSync);
  ((state&&state.investments)||[]).forEach(function(i){
    if(!i||i.fileGone) return;
    let n=ms(i.brokerAt);
    const src=String(i.src||"");
    if(src.indexOf("api:")===0){ const m=api[src.slice(4)]; if(m) n=Math.max(n,ms(m.at)); }
    else if(i.ent==="trade_republic") n=Math.max(n,ms(state.lastTrSync));
    else if(i.ent==="myinvestor") n=Math.max(n,ms(state.lastMiSync));
    if(n>best) best=n;
  });
  return best;
}

/* ---------- Storage (localStorage con fallback) ---------- */
const _mem = {};
const store = {
  get(k){ try{ const v=localStorage.getItem(k); return v==null?null:JSON.parse(v);}catch(e){ return (k in _mem)?_mem[k]:null; } },
  set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){ _mem[k]=v; } },
  del(k){ try{ localStorage.removeItem(k); }catch(e){ delete _mem[k]; } },
};

/* ---------- Guardado PARTIDO del estado (2026-07-24) ----------
   ESTA es la causa gorda del «cuanto más tiempo la uso, más se ralentiza, hasta ir lagueadísima».

   Cada `set()` programaba un guardado que serializaba y escribía el estado ENTERO —el histórico de
   gastos incluido— en localStorage. Y `set()` se llama por todo: abrir una ficha, un toast, un
   sync, el snapshot diario de inversiones… Mientras tanto, el histórico crece cada día con lo que
   entra del banco y del lector de notificaciones. Medido en este entorno (un portátil):

       500 gastos →  64 KB →  0,6 ms        5.000 gastos →  637 KB →  5,1 ms
     2.000 gastos → 254 KB →  2,7 ms       20.000 gastos → 2561 KB → 19,5 ms

   En la WebView de un móvil eso es fácilmente 10-20× más, o sea CENTENARES de milisegundos de hilo
   principal bloqueado, una y otra vez, mientras tocas la pantalla. Y empeora solo con el tiempo:
   exactamente el síntoma descrito.

   Arreglo: los gastos van a SU PROPIA clave y solo se reescriben cuando los gastos han cambiado de
   verdad. Como la inmensa mayoría de los `set()` no los tocan, el guardado frecuente pasa a ser de
   unos pocos KB y deja de crecer con el histórico.

   Compatibilidad: los estados de antes lo llevan todo en la clave principal; al cargar se detecta
   y se parte solo. Si algún día se vuelve a una versión anterior, esa versión no vería los gastos
   en local — pero los recupera del primer sync, porque la tabla `expenses` de la nube es la fuente
   de verdad. */
const EXP_SUFFIX="_exp";
/* Dentro de cada lista los días van en orden. Un punto que llega DESPUÉS de uno posterior lo ha puesto
   una versión de antes en un móvil al que aún no le había llegado la medianoche (23, 24, 23). Si trae la
   misma cifra que el posterior es su eco y no pisa el cierre; si trae otra, se corrigió allí y vale
   (23/12/2026, la misma regla que `recordAccountBalances`).
   Con `base` (los días de la última nube que vio este móvil) lo local es lo más nuevo: de la nube entran
   los días que aquí faltan o que aquí nadie ha tocado desde entonces. */
function mergeAccountBalanceHistory(local, incoming, base){
  local=local||{};incoming=incoming||{};if(local===incoming)return local;
  if(base)base=mergeAccountBalanceHistory({},base);
  let out=local,changed=false;
  Object.keys(incoming).forEach(function(key){
    const before=Array.isArray(local[key])?local[key]:[],by={};let mio=null;
    [before,Array.isArray(incoming[key])?incoming[key]:[]].forEach(function(l,nube){
      let max=null;
      if(nube&&base){mio=Object.assign({},by);(base[key]||[]).forEach(function(p){if(mio[p.day]&&mio[p.day].value===p.value)delete mio[p.day];});}
      l.forEach(function(p){
        if(!(p&&/^\d{4}-\d{2}-\d{2}$/.test(p.day||"")&&typeof p.value==="number"&&Number.isFinite(p.value)))return;
        if(!max||p.day>=max.day)max=p;else if(by[p.day]&&p.value===max.value)return;
        if(!mio||!mio[p.day])by[p.day]=p;
      });
    });
    const list=Object.keys(by).sort().slice(-400).map(function(day){return by[day];});
    if(list.length===before.length&&list.every(function(p,i){return p.day===before[i].day&&p.value===before[i].value&&p.born===before[i].born&&p.legacy===before[i].legacy;}))return;
    if(!changed){out=Object.assign({},local);changed=true;}out[key]=list;
  });
  return out;
}
function mcLoadRaw(key){
  if(key.endsWith("_goal_conflicts")||key.endsWith("_plan_conflicts")) return store.get(key);
  const base=store.get(key);
  if(!base) return null;
  const exp=store.get(key+EXP_SUFFIX);
  if(Array.isArray(exp)) base.expenses=exp;      // formato nuevo (partido)
  else if(!Array.isArray(base.expenses)) base.expenses=[];
  let hist=null,durable=false;
  try{const raw=localStorage.getItem(key+"_balhist");hist=raw==null?null:JSON.parse(raw);durable=raw!=null;}catch(e){hist=_mem[key+"_balhist"]||null;}
  if(hist&&typeof hist==="object"&&!Array.isArray(hist)){
    // Las dos escrituras pueden fallar por separado: gana la revisión durable más
    // reciente, tanto si quedó en la clave ligera como si quedó en la partida.
    const partition=hist.schema===1&&hist.history&&typeof hist.history==="object";
    if(partition){
      const newer=base._balHistoryRevision>hist.revision || (base._balHistoryRevision==null&&(base._savedAt||0)>(hist.savedAt||0));
      if(!hist.owner||!base._historyOwner||hist.owner===base._historyOwner){
        base.accountBalanceHistory=newer?mergeAccountBalanceHistory(hist.history,base.accountBalanceHistory):mergeAccountBalanceHistory(base.accountBalanceHistory,hist.history);
      }
    }else if(!(base._balHistoryRevision>0)){
      // Compatibilidad con el primer formato partido, aún sin revisión.
      base.accountBalanceHistory=Object.assign({},base.accountBalanceHistory||{},hist);
    }
  }
  const history=base.accountBalanceHistory||{},revision=Math.max(base._balHistoryRevision||0,hist&&hist.revision||0);
  const body=JSON.stringify(history),partition={schema:1,revision:revision,savedAt:hist&&hist.savedAt||0,owner:base._historyOwner,history:history};
  const saved=mcSaveRaw.balanceHistory||(mcSaveRaw.balanceHistory={});
  saved[key]={ref:history,history:history,body:body,revision:revision,owner:base._historyOwner,partition:JSON.stringify(partition),durable:durable&&hist&&hist.schema===1&&(!hist.owner||hist.owner===base._historyOwner)&&JSON.stringify(hist.history)===body};
  delete base._balHistoryRevision;
  if(base._goalSync){
    const meta=base._goalSync,legacy=Object.prototype.hasOwnProperty.call(meta,"conflicts");
    const disk=legacy?{records:goalSyncStore(key,meta)}:mcLoadRaw(key+"_goal_conflicts");
    base._goalSync=Object.assign({},meta,{conflicts:disk && (!disk.owner || disk.owner===meta.owner)?goalSyncRecords(disk.records):[]});
    if(legacy) mcSaveRaw(key,base,{expenses:false});
  }
  if(base._planSync){
    const meta=base._planSync,disk=store.get(key+"_plan_conflicts");
    base._planSync=Object.assign({},meta,{conflicts:disk&&disk.owner===meta.owner?planSyncRecords(disk.records):[]});
  }
  return obConfirmedRestore(obAbsorbedRestore(base,key),key);
}
/* SE GUARDA LO QUE SE HA PINTADO, NO LO QUE SE CALCULÓ (INC-0410, 4/10/2026).
   Antes `set()` apuntaba el volcado pendiente DENTRO del updater. React puede ejecutar un updater
   sobre un estado que luego abandona —dos escrituras encoladas en el mismo instante, una urgente y
   otra no— y reutilizar después un resultado ya calculado sin volver a llamarlo: el volcado se
   quedaba con el estado abandonado. Visto en el alta de reglas de Metas: en pantalla la regla no
   existía y en disco sí. Un estado que la app nunca llegó a tener no es una cartera que guardar.
   Aquí solo se entra tras un commit: `prev` es el último estado comprometido que se vio y
   `state` el nuevo. Devuelve si hay algo que escribir. Conserva las tres garantías de siempre:
   una escritura como mucho cada `schedule`, el histórico de gastos solo si cambió su REFERENCIA
   (AGENTS §7 bis) y nada al montar, porque entonces `prev===state`. */
function mcPersistCommit(p, prev, state, schedule){
  if(prev===state) return false;
  p.val=state;
  // Una copia con las mismas filas no es un cambio de gastos. Desde la 4.26.170 la cartera se
  // relee también al recuperar la red, y esa mezcla devolvía el mismo histórico en otro array:
  // cada reconexión reescribía `_exp` entero (diagnóstico de la beta 170, ver §7 bis).
  const a=prev.expenses,b=state.expenses;
  if(a!==b&&!(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every(function(e,i){return e===b[i];}))) p.exp=true;
  if(!p.t) p.t=schedule();
  return true;
}
/* opts.expenses===false → guarda solo la parte ligera (lo normal).

   OJO con la primera vez tras actualizar: el estado viejo lleva los gastos DENTRO de la clave
   principal y todavía no existe la clave `_exp`. Si en ese primer guardado se hiciera caso a
   `expenses:false`, se reescribiría la clave principal ya SIN gastos y la de gastos no se
   crearía nunca → histórico perdido en el móvil hasta el siguiente sync. Por eso, mientras no
   exista la clave partida, los gastos se escriben SIEMPRE. */
function mcSaveRaw(key, s, opts){
  if(!s) return;
  if(key.endsWith("_goal_conflicts")){ store.set(key,{owner:s.owner,records:goalSyncRecords(s.records)}); return; }
  const rest=Object.assign({},s);
  if(s._planSync){planSyncStore(key,s._planSync);rest._planSync=Object.assign({},s._planSync);delete rest._planSync.conflicts;}
  delete rest.expenses;
  if(s._historyOwner&&Array.isArray(s.obAbsorbedConfirmed)&&(!s.obAbsorbedConfirmed.length||obConfirmedPersist(s._historyOwner,s.obAbsorbedConfirmed,key)))delete rest.obAbsorbedConfirmed;
  delete rest.obAbsorbedIssue;
  if(s._goalSync){
    goalSyncStore(key,s._goalSync);
    rest._goalSync=Object.assign({},s._goalSync); delete rest._goalSync.conflicts;
  }
  // La caché pertenece a este escritor; su inicialización queda dentro de la función
  // que vigilan las revisiones, sin otro dato global compartido fuera de su alcance.
  const saved=mcSaveRaw.balanceHistory||(mcSaveRaw.balanceHistory={});
  const empty=mcSaveRaw.emptyHistory||(mcSaveRaw.emptyHistory={});
  const history=s.accountBalanceHistory||empty,cached=saved[key],sameOwner=cached&&cached.owner===s._historyOwner;
  if(!cached||cached.ref!==history||!sameOwner){
    const partition=cached?null:store.get(key+"_balhist"),main=cached?null:store.get(key);
    const versioned=partition&&partition.schema===1&&partition.history;
    const prior=sameOwner?cached.history:versioned&&(!partition.owner||partition.owner===s._historyOwner)?partition.history:{};
    const merged=mergeAccountBalanceHistory(prior,history);
    const body=sameOwner&&merged===cached.history?cached.body:JSON.stringify(merged);
    const previous=cached?cached.body:partition?JSON.stringify(versioned?partition.history:partition):null;
    const revision=Math.max(cached&&cached.revision||0,versioned&&partition.revision||0,main&&main._balHistoryRevision||0);
    // Referencia nueva con el mismo contenido no vuelve a escribir 400 cierres por cuenta.
    const unchanged=sameOwner&&body===previous;
    const next=unchanged||body===previous&&versioned?revision:revision+1;
    saved[key]={ref:history,history:merged,body:body,revision:next,owner:s._historyOwner,
      partition:unchanged?cached.partition:JSON.stringify({schema:1,revision:next,savedAt:s._savedAt||Date.now(),owner:s._historyOwner,history:merged}),durable:unchanged&&cached.durable};
  }
  const entry=saved[key];
  rest.accountBalanceHistory=entry.history;
  rest._balHistoryRevision=entry.revision;
  // Un fallo no marca el contenido como guardado: el mismo objeto reintenta cuando
  // vuelve a haber espacio. Sin fallo, primer plano sólo escribe la parte ligera.
  if(!entry.durable){try{localStorage.setItem(key+"_balhist",entry.partition);entry.durable=true;delete _mem[key+"_balhist"];}catch(e){}}
  if(entry.durable)delete rest.accountBalanceHistory;
  const expKey=key+EXP_SUFFIX;
  const yaPartido=(function(){ try{ return localStorage.getItem(expKey)!=null; }catch(e){ return false; } })();
  /* Lo que no cabe, `store.set` lo deja en `_mem`. El guardado siguiente ya viene con `expenses:false`
     (los gastos no han vuelto a cambiar), así que el apunte no llegaba nunca al disco y se perdía al
     cerrar (22/12/2026). Mientras siga ahí se reintenta en cada guardado; sin un fallo antes, el
     histórico no se escribe ni una vez más. Devuelve si los gastos están en disco. */
  const skipExp = yaPartido && !(expKey in _mem) && opts && opts.expenses===false;
  if(!skipExp){ delete _mem[expKey]; store.set(expKey, s.expenses||[]); }   // primero los gastos: si algo peta a
  store.set(key, rest);                                                      // medias, nunca queda un estado sin ellos
  return !(expKey in _mem);
}

/* ---------- BANCO DE PRUEBAS (modo sandbox) ----------
   Petición 2026-07-24: «un entorno de pruebas solamente para mí dentro de mi móvil, para probar
   las cosas antes de que se suban a prod para el resto» (su padre y su pareja).

   Cómo funciona: el estado de pruebas vive en OTRA clave de localStorage y, mientras estás
   dentro, la app NO ESCRIBE NADA en la nube. Así puedes borrar cuentas, trastear con deudas o
   importar movimientos a lo bestia sin que nada de eso llegue a Supabase ni a los móviles de tu
   padre y tu pareja. Al salir, tu cartera real está exactamente como la dejaste.

   Se ENTRA copiando los datos reales (probar con una cartera vacía no vale para nada), y la copia
   se queda guardada entre sesiones para poder seguir donde lo dejaste. */
const STATE_KEY_REAL = "micartera_v3";
const STATE_KEY_TEST = "micartera_sandbox";

/* La bandera CRUDA de localStorage. Solo la miran Ajustes (para pintar el interruptor) y las
   funciones de entrar/salir. Para todo lo demás se usa `mcSandbox()`. */
function mcSandboxFlag(){ try{ return localStorage.getItem("_mcSandbox")==="1"; }catch(e){ return false; } }

/* En qué modo se está EJECUTANDO esta sesión. Se fija en la primera consulta y ya no cambia
   aunque cambie la bandera, y eso es justo lo que arregla un bug feo que pilló el e2e
   `modo-pruebas.spec.mjs` (2026-07-24):

     salir del modo pruebas hacía `mcExitSandbox()` y luego `location.reload()`. Entre las dos
     cosas saltaba el volcado pendiente del estado (el `flushPersist` de `pagehide`), que
     preguntaba «¿en qué clave guardo?» — y como la bandera ya estaba quitada, escribía el estado
     DE PRUEBAS encima de la CARTERA REAL. Es decir: el modo pruebas se cargaba los datos de
     verdad justo al salir, que es exactamente lo contrario de lo que promete.

   Con el valor fijado, una sesión que arrancó en pruebas guarda en la clave de pruebas hasta que
   se cierra, pase lo que pase con la bandera. Entrar y salir siempre recargan, así que la sesión
   siguiente ya arranca con el modo nuevo. */
var _mcSandboxPinned=null;
// La ventana termina con el documento: el siguiente arranque vuelve a evaluar su modo.
var _mcSandboxTransition=false;
function mcSandboxTransition(on){
  if(arguments.length&&_mcSandboxTransition!==(on===true)){
    _mcSandboxTransition=on===true;
    window.dispatchEvent(new CustomEvent("mc-sandbox-transition"));
  }
  return _mcSandboxTransition;
}
// El aviso de recuperación se arma DESPUÉS de pedir la recarga. Si el documento
// se descarga normalmente, nunca llega al plazo del fallback de App.
function mcSandboxReload(){
  location.reload();
  window.dispatchEvent(new CustomEvent("mc-sandbox-reload-requested"));
}
function mcSandbox(){
  if(_mcSandboxPinned===null) _mcSandboxPinned=mcSandboxFlag();
  return _mcSandboxPinned;
}
function mcStateKey(){ return mcSandbox()? STATE_KEY_TEST : STATE_KEY_REAL; }

/* Portabilidad RGPD (art. 20): solo EXPORTAR, nunca reimportar a mano (retirado 2026-08-04:
   el import sobrescribía el estado entero; lo arriesgado era eso, no tener una copia legible).
   Se redactan campos con token/secret/password/key en el nombre; el export nunca vuelve a meter
   sesiones ni claves en el fichero. */
const MC_EXPORT_SCHEMA=1;
function mcExportSensitiveKey(name){
  const k=String(name||"");
  if(/token|secret|password|passwd/i.test(k)) return true;
  if(/^key$/i.test(k)) return true;
  // p. ej. apiKey, refresh_token, private_key — sin pillar «monkey» ni «category».
  if(/(?:^|_)(?:[a-z]*_)?(?:api[_-]?)?key(?:$|_)/i.test(k)) return true;
  if(/(?:^|_)(?:access|refresh|private|public|session|auth)[_-]?key/i.test(k)) return true;
  return false;
}
function mcRedactForExport(val){
  if(val==null) return val;
  const t=typeof val;
  if(t==="string"||t==="number"||t==="boolean") return val;
  if(Array.isArray(val)) return val.map(mcRedactForExport);
  if(t!=="object") return val;
  const out={};
  Object.keys(val).forEach(function(key){
    if(mcExportSensitiveKey(key)) return;
    out[key]=mcRedactForExport(val[key]);
  });
  return out;
}
function mcBuildUserExport(){
  const key=mcStateKey();
  const raw=mcLoadRaw(key);
  if(!raw||typeof raw!=="object") throw new Error("export_empty");
  let clone;
  try{ clone=JSON.parse(JSON.stringify(raw)); }catch(e){ throw new Error("export_json"); }
  return {
    schema:MC_EXPORT_SCHEMA,
    exportedAt:new Date().toISOString(),
    appVersion:CONFIG.APP_VERSION,
    stateKey:key,
    state:mcRedactForExport(clone)
  };
}

/* ⚠ MODO INICIAL ≠ BANCO DE PRUEBAS (11/9, SEGUNDO rechazo suyo: «sigue sin funcionar»).
   El banco de pruebas normal SIGUE LEYENDO de la nube a propósito —«probar con datos de verdad es
   justo la gracia»—, y eso es correcto para él. Pero es incompatible con «ver la app como recién
   instalada»: siembras la cartera vacía, la app recarga, `syncFromCloud` trae su estado real y,
   como la cartera recién sembrada no tiene `_savedAt`, la nube GANA el last-write-wins y se la
   vuelve a llenar entera. Por eso se veía «entra sin más al banco de pruebas» y «no resetea nada».

   Yo lo di por arreglado el 10/9 probándolo en un navegador SIN sesión de nube: con el doble de
   Supabase devolviendo vacío, el fallo no existe. Su móvil sí tiene sesión. Es el caso de siempre:
   si él lo ve y mi medida sale limpia, la medida está mal hecha.

   Así que el modo inicial lleva bandera propia y, mientras está puesta, la nube tampoco ENTRA. */
var _mcVacioPinned=null;
function mcSandboxVacioFlag(){ try{ return localStorage.getItem("_mcSandboxVacio")==="1"; }catch(e){ return false; } }
function mcSandboxVacio(){
  if(_mcVacioPinned===null) _mcVacioPinned=mcSandboxVacioFlag();
  return _mcVacioPinned;
}
/* Entra al banco de pruebas sembrándolo con una copia de lo real (si aún no había copia). Recarga
   la app para que TODO (incluido el arranque) lea ya la clave de pruebas. */
/* ⚠ SIEMPRE por `mcLoadRaw`/`mcSaveRaw`, NUNCA por `store` a pelo (2026-09-10, rechazo suyo de
   `4.19.21/modo-inicial`). El estado está PARTIDO: lo ligero en la clave y los gastos en
   `<clave>_exp`. Escribir la clave a pelo deja la mitad de los gastos viva, y como al arrancar se
   lee por `mcLoadRaw`, esa mitad vuelve. Aquí además había un segundo fallo del mismo origen:
   `store.get(STATE_KEY_REAL)` devuelve la mitad LIGERA, así que entrar al banco de pruebas te
   copiaba la cartera sin un solo gasto. */
function mcEnterSandbox(seedFrom){
  mcSandboxTransition(true);
  try{
    if(!store.get(STATE_KEY_TEST)) mcSaveRaw(STATE_KEY_TEST, seedFrom||mcLoadRaw(STATE_KEY_REAL)||{});
    localStorage.setItem("_mcSandbox","1");
  }catch(e){}
}
/* Entrar y salir NO cambian el modo de la sesión en curso a propósito (ver mcSandbox): quien las
   llama recarga inmediatamente después, y así lo que quede por volcar se guarda en la clave
   correcta, la de la sesión que se está cerrando. */
function mcExitSandbox(){ mcSandboxTransition(true); try{ localStorage.removeItem("_mcSandbox"); localStorage.removeItem("_mcSandboxVacio"); }catch(e){} }
/* MODO INICIAL (peticion suya, 9/9/2026): el banco de pruebas COPIA la cartera real, asi que no
   habia forma de ver la app como la ve alguien que acaba de instalarla — y justo eso es lo que hay
   que probar del pulido v4 (hero sin grafico, tarjetas vacias, racha a cero). Sus palabras: «si no,
   te marcare el 50% de las pruebas que no puedo reproducirlo».
   Siembra la cartera de PRUEBAS vacia. Nunca toca la real: escribe en STATE_KEY_TEST y punto.
   ⚠ `onboarded:false` (10/9 noche, rechazo suyo): la fila dice «como recién instalada» y él
   esperaba el onboarding. Antes iba a `true` a propósito para mirar la tarjeta vacía de
   presupuesto sin pasar por el stepper — pero eso mentía en el copy y «tampoco furula» el reset
   a cero. Quien quiera saltarse el onboarding en pruebas toca «Saltar» (deja budget 0 si no
   cambia el stepper… en realidad finish pone el budget del stepper; al saltar con default 700).
   Para pantallas vacías tras onboarding: salta y no añadas cuentas. */
/* ⚠ RECHAZADA LA PRIMERA VERSIÓN (10/9): «no funciona, entra sin más al banco de pruebas» y
   «tampoco pasa nada, solamente sigue en el banco de pruebas como estaba, no resetea nada».
   Tenía toda la razón y la causa era esta línea: `store.set(STATE_KEY_TEST, {...expenses:[]})`
   escribía los gastos vacíos DENTRO de la clave principal, pero la app no los lee de ahí — los
   lee de `micartera_sandbox_exp` (estado partido, ver `mcLoadRaw`). Como él ya había entrado
   antes al banco de pruebas, esa clave existía con sus gastos dentro y volvían todos al recargar.
   Vaciaba cuentas y presupuesto, y dejaba los gastos: la cartera de pruebas parecía la de siempre.

   El test que lo tapaba leía `localStorage.getItem("micartera_sandbox")` a pelo, o sea la mitad
   que sí se vaciaba, y salía verde mientras en su móvil no funcionaba nada. Ahora se comprueba
   por donde lo lee la app. Es el mismo patrón de siempre: la regla escrita en dos sitios y un
   test que solo mira uno. */
function mcSeedSandboxVacio(){
  mcSandboxTransition(true);
  try{ localStorage.setItem("_mcSandboxVacio","1"); }catch(e){}
  mcSaveRaw(STATE_KEY_TEST, {
    _dataVer:6, onboarded:false, tourSeen:false, setupHint:false, _netoUnaCuenta:true,
    budget:0, monthStartNet:0, history:[],
    accounts:[], investments:[], assets:[], debts:[], fixed:[], flows:[], oneoffs:[], goals:[],
    expenses:[], settings:{}
  });
}
/* ⚠ NO VUELQUES EL ESTADO VIEJO ENCIMA DE LO QUE ACABO DE SEMBRAR (hallazgo de Cursor al revisar,
   10/9). El guardado va con 400 ms de retraso, y `pagehide` lo fuerza justo antes de recargar.
   Secuencia mala, y es EXACTAMENTE la queja que estamos arreglando: estás dentro del banco de
   pruebas, tocas «Vaciar la cartera de pruebas» → se siembra vacía → `location.reload()` →
   `pagehide` vuelca el estado de React de hace un momento, que todavía lleva TODO, y como la
   sesión está fijada en pruebas lo escribe en la clave de pruebas. Vuelve a estar llena.
   Con esto el volcado pendiente se descarta: lo que acabamos de escribir a mano es la verdad.
   Solo se levanta justo antes de una recarga, así que no apaga el guardado de nada vivo. */
var _mcSkipPersist=false;
function mcSkipPersist(){ return _mcSkipPersist; }
/* Separadas a propósito: `mcMarcarNoVolcar` es lo que se puede comprobar en un test —recargar de
   verdad se lleva por delante la propia página y no deja mirar nada—, y `mcRecargarSinVolcar` es
   lo que llama la UI. No es un atajo para las pruebas: son dos cosas distintas de verdad. */
function mcMarcarNoVolcar(){ _mcSkipPersist=true; }
function mcRecargarSinVolcar(){
  // Solo el estado de PRUEBAS viejo puede pisar su semilla. Si salimos de REAL,
  // pagehide debe conservar las ediciones reales pendientes en su clave fijada.
  if(mcSandbox()) mcMarcarNoVolcar();
  mcSandboxReload();
}
/* Tira la cartera de pruebas y empieza otra desde cero copiando la real otra vez.
   Las DOS mitades: borrar solo la ligera dejaba `micartera_sandbox_exp` huérfana, y la siguiente
   entrada al banco de pruebas se encontraba los gastos de la sesión anterior mezclados con la
   copia nueva de la cartera real. */
function mcResetSandbox(){ store.del(STATE_KEY_TEST+"_plan_conflicts");delete _mem[STATE_KEY_TEST+"_plan_conflicts"];if(planSyncStore.cache)delete planSyncStore.cache[STATE_KEY_TEST]; store.del(STATE_KEY_TEST); store.del(STATE_KEY_TEST+EXP_SUFFIX); store.del(STATE_KEY_TEST+"_balhist"); store.del(STATE_KEY_TEST+GOAL_AVISOS); store.del(STATE_KEY_TEST+"_goal_conflicts"); delete _mem[STATE_KEY_TEST+"_goal_conflicts"]; if(goalSyncStore.cache)delete goalSyncStore.cache[STATE_KEY_TEST]; if(mcSaveRaw.balanceHistory) delete mcSaveRaw.balanceHistory[STATE_KEY_TEST]; try{ localStorage.removeItem("_mcSandboxVacio"); }catch(e){} }

/* ---------- ACUSE del cursor de bancos: LOCAL a este dispositivo (12/10/2026) ----------
   `bank-sync` no mueve su cursor al leer del banco: entrega en cada respuesta el que le tocaría
   (`ack`) y espera a que este móvil se lo devuelva en la pulsación siguiente, con las filas ya
   guardadas aquí. Nació dentro del estado (`state.obAck`) y la revisión encontró dos agujeros:
     · el estado sube a la nube y otro dispositivo lo adopta entero, así que un móvil B acababa
       devolviendo el acuse de filas que solo había importado el móvil A;
     · el banco de pruebas guarda su estado aparte: un acuse nacido allí movía el cursor REAL
       sin que la cartera real hubiera recibido esas filas.
   Por eso vive en SU clave, que ni sube ni se adopta, y en modo pruebas ni se guarda ni se
   envía: se manda vacío, que es lo que le dice al servidor que no avance por su cuenta. El
   precio es pequeño: en pruebas el tramo antiguo se queda en su primer trozo, y el cursor lo
   mueve la cartera real cuando sincroniza ella.
   Viaja en el cuerpo de `cloud.bankSync` como `acks`, junto a `recoverGaps`; una función que
   no lo conoce lo ignora y no devuelve `ack`, así que aquí no se guarda nada. */
const OB_ACK_KEY="micartera_v3_oback";
function obAckLoad(){
  if(mcSandbox()) return {};
  const a=store.get(OB_ACK_KEY);
  return a&&typeof a==="object"&&!Array.isArray(a) ? a : {};
}
/* Se escribe DESPUÉS de las filas y solo si están en disco. `at` es el `lastBankSync` que el
   mismo `set` dejó en el estado junto a ellas: si el volcado no ha llegado (la app se cerró
   antes, o se descartó a propósito) no hay acuse, y la pulsación siguiente repite el trozo.
   Esa marca vive en la clave LIGERA y las filas en la de gastos, que es la grande: sin cuota
   puede entrar la primera y no la segunda, y el acuse se guardaba sin sus filas (revisión del
   12/10). `store.set` deja en `_mem` lo que no pudo escribir, así que mirar si la clave de
   gastos está ahí cuesta una búsqueda y no toca el histórico: si nunca falló, lo último que
   se escribió es lo que hay en disco. Solo cuando alguna vez falló en esta sesión se compara
   de verdad (`expenses` es el histórico del estado que lleva la marca), y eso serializa el
   histórico entero: es caro, pero solo lo paga un móvil que ya se quedó sin sitio, una vez
   por sincronización. Si sigue sin entrar no hay acuse hasta que los gastos se reescriban. */
function obAckSave(at, ack, expenses){
  if(mcSandbox()) return false;
  const disk=store.get(STATE_KEY_REAL);
  if(!disk || disk.lastBankSync!==at) return false;
  const expKey=STATE_KEY_REAL+EXP_SUFFIX;
  if(expKey in _mem){
    try{ if(localStorage.getItem(expKey)!==JSON.stringify(expenses||[])) return false; }catch(e){ return false; }
  }
  store.set(OB_ACK_KEY, Object.assign(obAckLoad(), ack));
  return true;
}
// Al quitar un banco su enlace se borra en el servidor: ese acuse ya no es de nadie.
function obAckDrop(aspsp){
  const a=obAckLoad();
  if(!(aspsp in a)) return;
  delete a[aspsp];
  store.set(OB_ACK_KEY, a);
}

/* ---------- Supabase: sincronización en la nube (Fase 1) ----------
   Offline-first: si no hay librería/red o no hay sesión, la app funciona igual con localStorage.
   Al iniciar sesión (magic link) se sincroniza el estado entre dispositivos.
   - app_state (JSONB): todo el estado de la app (cuentas, inversiones, gastos…).
   - tabla expenses: buzón donde MacroDroid (y la app) escriben gastos; la app los lee al sincronizar. */
/* ---------- Red de seguridad: la columna `nota` puede no existir todavía ----------
   `deploy.yml` (la web) y `supabase.yml` (la base de datos) corren EN PARALELO en el mismo push,
   y el paso de migraciones lleva `continue-on-error: true` — a este repo ya le pasó que una
   migración se quedó sin aplicar y el job salió verde igual (la 0015 del Hogar).

   Sin esto, el cliente nuevo mandaría `nota`/`nota_edit` a una tabla que aún no las tiene,
   PostgREST devolvería «column does not exist» y el upsert fallaría ENTERO: los gastos dejarían
   de subir a la nube. Y como los llamantes hacen `.catch(function(){})`, fallaría en silencio —
   que es la peor forma de fallar en una app de dinero.

   Así que si la columna no está, se reintenta sin ella: se pierde el concepto (una comodidad),
   nunca el gasto (el dato). La bandera vive solo en memoria: al reabrir la app se vuelve a
   intentar, de modo que en cuanto la migración se aplique esto se cura solo. */
var _mcNotaCols=true;
function _isMissingNotaCol(err){
  const m=String((err&&err.message)||err||"").toLowerCase();
  return m.indexOf("nota")>=0 && (m.indexOf("column")>=0 || m.indexOf("does not exist")>=0 || m.indexOf("schema cache")>=0);
}
/* Lo mismo para la divisa original (`importe_orig`/`divisa`, migración 0020, 2026-08-06). Mismo
   razonamiento y misma prioridad: en un viaje, perder «eran 1.520 ₺» es una lástima; perder el
   gasto entero porque la migración va un rato por detrás del bundle es inaceptable. */
var _mcDivisaCols=true;
function _isMissingDivisaCol(err){
  const m=String((err&&err.message)||err||"").toLowerCase();
  return (m.indexOf("importe_orig")>=0 || m.indexOf("divisa")>=0) &&
         (m.indexOf("column")>=0 || m.indexOf("does not exist")>=0 || m.indexOf("schema cache")>=0);
}
/* Y lo mismo para `ob_name` (migración 0021, 2026-08-17): cómo llamaba el banco al movimiento
   antes de que él lo renombrara. Sin ella el renombrado sigue funcionando a la vista; lo que se
   pierde es la protección contra que el siguiente sync recree el gasto. Molesto, no grave: nunca
   vale la pena tirar el apunte por esto. */
var _mcObNameCol=true;
function _isMissingObNameCol(err){
  const m=String((err&&err.message)||err||"").toLowerCase();
  return m.indexOf("ob_name")>=0 &&
         (m.indexOf("column")>=0 || m.indexOf("does not exist")>=0 || m.indexOf("schema cache")>=0);
}
async function withNotaFallback(run){
  let r=await run(_mcNotaCols, _mcDivisaCols, _mcObNameCol);
  if(r && r.error && _mcNotaCols && _isMissingNotaCol(r.error)){
    _mcNotaCols=false;                       // esta sesión ya no lo intenta más
    r=await run(false, _mcDivisaCols, _mcObNameCol);
  }
  if(r && r.error && _mcDivisaCols && _isMissingDivisaCol(r.error)){
    _mcDivisaCols=false;
    r=await run(_mcNotaCols, false, _mcObNameCol);
  }
  if(r && r.error && _mcObNameCol && _isMissingObNameCol(r.error)){
    _mcObNameCol=false;
    r=await run(_mcNotaCols, _mcDivisaCols, false);
  }
  if(r && r.error) throw r.error;
  return r;
}

/* FIN-07 (26/9): `fecha` es editable y moverla entre páginas saltaba una fila existente.
   El UUID es único y estable: recorrerlo no depende de empates ni de cambios de fecha.
   No hay snapshot entre SELECT: un alta en un tramo ya recorrido llega en el siguiente pull.
   Una página corta puede ser el límite del servidor; solo una vacía confirma el final.
   El progreso estricto frena respuestas repetidas sin imponer un techo al histórico. */
async function mcPullExpensesPaged(fetchPage){
  const all=[];
  let cursor=null;
  for(;;){
    const chunk=await fetchPage(cursor);
    if(!Array.isArray(chunk)) throw new Error(t("exp_pull_invalid"));
    if(!chunk.length){
      // La mezcla conserva el primer gemelo de cada clave. Mantener el orden previo por fecha
      // evita que el UUID aleatorio cambie la fila elegida o el orden de coveredEvents (FIN-05).
      all.sort(function(a,b){
        const ms=Date.parse(b.fecha)-Date.parse(a.fecha);
        if(ms) return ms;
        // timestamptz conserva microsegundos; Date.parse pierde los tres últimos. Mantenerlos
        // evita elegir otro gemelo cuando dos fechas caen en el mismo milisegundo.
        const af=String(a.fecha).match(/\.(\d+)/), bf=String(b.fecha).match(/\.(\d+)/);
        const au=(af?af[1]:"").padEnd(6,"0"), bu=(bf?bf[1]:"").padEnd(6,"0");
        return au<bu?1:au>bu?-1:(a.id<b.id?1:a.id>b.id?-1:0);
      });
      return all;
    }
    for(let i=0;i<chunk.length;i++){
      const row=chunk[i], id=row&&row.id;
      if(typeof id!=="string" || !id) throw new Error(t("exp_pull_invalid"));
      const key=id.toLowerCase();   // Postgres compara UUID sin distinguir mayúsculas.
      if(cursor && key>=cursor) throw new Error(t("exp_pull_invalid"));
      cursor=key;
      all.push(row);
    }
  }
}


/* HOGAR ENDURECIDO (SEG-10, ronda F, 19/11/2026). La migración 0028 trae `join_household`, que
   devuelve {ok,code} en vez de lanzar: con la excepción de `join_household_by_code` el freno de la
   0022 deshacía su propio contador y no contaba los fallos. Trae también la caducidad del código y
   que el dueño pueda expulsar. Está escrita, pero una BD puede no tenerla aún: por eso cada paso
   sabe caer a lo de antes en vez de romper el Hogar de la familia. Puras y con `sb` por parámetro
   para poder probarlas sin red (tests/hogar-endurecido.test.mjs). */
const HH_CODIGO_DIAS=30;
/* La 0028 rechaza (23514, `households_codigo_largo`) cualquier invite_code nuevo o cambiado de menos
   de 10 letras/cifras; los viejos de 6 siguen valiendo mientras no se toquen. Por eso el cliente no
   deja salir uno corto: ni al crear ni al regenerar (un update con código corto en un hogar viejo
   fallaría igual). 12 de tope: más y se truncaría al guardar (ver createHousehold). */
const HH_CODIGO_MIN=10;
function hhNormalizarCodigo(code){
  return String(code||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,12);
}
function hhCodigoNuevo(code){
  const c=hhNormalizarCodigo(code);
  if(c.length<HH_CODIGO_MIN) throw new Error("invite_code_too_short");
  return c;
}
function hhSinRpc(error){
  const e=error||{};
  return e.code==="PGRST202"||e.code==="42883"||e.status===404||/could not find the function/i.test(String(e.message||""));
}
function hhSinColumna(error){
  const e=error||{}, m=String(e.message||"");
  return (e.code==="PGRST204"||e.code==="42703"||/column/i.test(m))&&/invite_expires_at/.test(m);
}
async function hhUnirse(sb, code){
  const p={ p_code:String(code||"").trim() };
  const r=await sb.rpc("join_household",p);
  if(!r.error){
    const d=r.data||{};
    if(d.ok) return d.household_id||null;
    throw new Error(String(d.code||"invalid_code"));
  }
  if(!hhSinRpc(r.error)) throw r.error;
  const v=await sb.rpc("join_household_by_code",p);
  if(v.error) throw v.error;
  return v.data;
}
// El `.select()` distingue «hecho» de «la política no te deja»: sin permiso, la RLS no da error,
// simplemente no toca ninguna fila.
async function hhRegenerarCodigo(sb, hid, code, nowMs){
  code=hhCodigoNuevo(code);
  let caduca=new Date((nowMs!=null?nowMs:Date.now())+HH_CODIGO_DIAS*864e5).toISOString();
  let r=await sb.from("households").update({ invite_code:code, invite_expires_at:caduca }).eq("id",hid).select("id");
  if(r.error&&hhSinColumna(r.error)){
    caduca=null;
    r=await sb.from("households").update({ invite_code:code }).eq("id",hid).select("id");
  }
  if(r.error) throw r.error;
  if(!r.data||!r.data.length) throw new Error("not_allowed");
  return { invite_code:code, invite_expires_at:caduca };
}
async function hhExpulsar(sb, hid, userId){
  const r=await sb.from("household_members").delete().eq("household_id",hid).eq("user_id",userId).select("user_id");
  if(r.error) throw r.error;
  if(!r.data||!r.data.length) throw new Error("not_allowed");
}
/* La fila propia se busca por `user_id`: la RLS deja ver a TODOS los miembros del hogar, así que el
   `.limit(1)` de antes podía devolver la de otro y dar su rol (un miembro viéndose dueño o al revés).
   La lista de miembros es solo para expulsar: si falla, el Hogar se pinta igual. */
async function hhLeerHogar(sb){
  const {data:ses}=await sb.auth.getSession();
  const me=ses&&ses.session&&ses.session.user&&ses.session.user.id;
  if(!me) return { household:null, snapshots:[], members:[] };
  const {data:mem,error:e1}=await sb.from("household_members").select("household_id,role").eq("user_id",me).limit(1);
  if(e1) throw e1;
  if(!mem||!mem.length) return { household:null, snapshots:[], members:[] };
  const hid=mem[0].household_id;
  const {data:hh,error:e2}=await sb.from("households").select("*").eq("id",hid).maybeSingle();
  if(e2) throw e2;
  if(!hh) return { household:null, snapshots:[], members:[] };
  const {data:snaps,error:e3}=await sb.from("household_snapshots")
    .select("user_id,payload,published_at").eq("household_id",hid);
  if(e3) throw e3;
  let members=[];
  try{
    const r=await sb.from("household_members").select("user_id,role").eq("household_id",hid);
    if(!r.error&&Array.isArray(r.data)) members=r.data;
  }catch(e){}
  return { household:hh, snapshots:snaps||[], myRole:mem[0].role, me:me, members:members };
}
// Un código viejo (los de 6 de antes del 13/9) o caducado: el dueño ve «Regenerar» destacado.
function hhCodigoFlojo(hh, nowMs){
  if(!hh) return false;
  const c=String(hh.invite_code||"").replace(/[^A-Za-z0-9]/g,"");
  if(c.length<10) return true;
  const ms=hh.invite_expires_at?Date.parse(hh.invite_expires_at):NaN;
  return isFinite(ms)&&ms<(nowMs!=null?nowMs:Date.now());
}

/* CARTERA COMPARTIDA CON DOS CORREOS (docs/ios/CARTERA-COMPARTIDA.md, 03/12/2026). Sus padres
   entran cada uno con SU correo y ven las mismas cuentas: el invitado trabaja sobre las filas del
   titular. `mcDataUid(session)` es el uid de los DATOS (el de la identidad si no comparte) y se
   recuerda por identidad en localStorage, porque sin red hay que seguir sabiendo de quién es la
   cartera. Solo lo cambia una respuesta de `datos_mi_dueno`: sin la migración 0035 la RPC no existe
   y todo queda como antes. Hogar, el token del Atajo y la telemetría siguen siendo de la identidad. */
const MC_DATOS_KEY="mc_datos_dueno", MC_DATOS_CLIENTE=1;
const MC_UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function mcDatosMapa(){
  try{ const m=JSON.parse(localStorage.getItem(MC_DATOS_KEY)||"{}"); return m&&typeof m==="object"&&!Array.isArray(m)?m:{}; }catch(e){ return {}; }
}
function mcDataUidDe(me){
  if(!me) return null;
  const d=mcDatosMapa()[me];
  return typeof d==="string"&&MC_UUID_RE.test(d)?d:me;
}
function mcDataUid(session){ return mcDataUidDe(session&&session.user&&session.user.id||null); }
function mcDatosRecordar(me,owner){
  if(!me) return;
  const m=mcDatosMapa();
  // Lo propio también se apunta: «es mío, confirmado» no es lo mismo que «no lo sé» (medio 2 de p2b).
  if(owner) m[me]=owner; else delete m[me];
  try{ if(Object.keys(m).length) localStorage.setItem(MC_DATOS_KEY,JSON.stringify(m)); else localStorage.removeItem(MC_DATOS_KEY); }catch(e){}
}
// Sin la función (servidor sin 0035) se vuelve a lo propio. Cualquier otro fallo —sin red, 500—
// NO borra lo sabido: perder el dueño por un túnel dejaría al invitado viendo una cartera vacía.
// Y si no hay nada sabido, falla CERRADO (null): contestar con el uid propio mandaba a un invitado
// recién instalado, sin red, a escribir en una cartera suya vacía (verif-p2, medio 2).
function mcDatosSinFuncion(err){
  const c=err&&String(err.code||""),st=err&&Number(err.status);
  return c==="PGRST202"||c==="42883"||st===404;
}
function mcDatosSabido(me){ return me&&Object.prototype.hasOwnProperty.call(mcDatosMapa(),me)?mcDataUidDe(me):null; }
/* El «falla cerrado» de arriba solo era un null que nadie miraba: las escrituras seguían saliendo con
   el uid propio (verif-p2b, medio 1). Esta es la identidad cuyo dueño NO se sabe, mientras se
   pregunta o porque la RPC cayó sin nada apuntado. Con ella puesta no sale ninguna escritura de
   DATOS (envoltorio de CLOUD_WRITES) y la App no baja la cartera: se espera a saberlo. */
let mcDatosSinSaber=null;
// Sin nada apuntado para esta identidad tampoco se sabe: la primera vez se espera a preguntarlo.
function mcDatosDudoso(me){ return !!me&&(mcDatosSinSaber===me||!mcDatosSabido(me)); }
// El dueño de los datos solo si está confirmado; con la duda, "".
function mcDatosSeguro(me){ return me&&!mcDatosDudoso(me)?mcDataUidDe(me):""; }
// Quién entra y de quién es la cartera, juntos, para comparar dos momentos. Sin saberlo, "".
function mcDatosToque(me){ return me&&!mcDatosDudoso(me)?me+" "+mcDataUidDe(me):""; }
/* PUERTA COMÚN de la cartera compartida (verif-p2d 2.ª, 04/12/2026). Tres pasadas tapando caminos uno a
   uno y el verificador encontraba otro: los gastos de la invitada mezclados y subidos a la tabla de X,
   el rescate por formato inválido y las claves que la fila de X no trae (quedaba el valor de ella).
   Todos salían de lo mismo: lo LOCAL de la invitada entraba en la mezcla con X. Con datos de otro
   (du≠me), lo local solo es de X si lleva su marca; si no, se aparta ENTERO antes de mezclar nada y la
   base pasa a ser un estado vacío ya marcado como de X: no queda nada suyo que mezclar ni que subir. */
function mcLocalEsDeDatos(s, me, du){
  if(!s||!me||!du) return true;
  /* Con lo propio manda la mezcla de siempre, pero solo si lo de aquí es suyo o de nadie: salir y entrar
     con OTRA cuenta en el mismo móvil enseñaba en la segunda el dinero de la primera y le subía sus
     gastos (13/12/2026). Lo que no tiene dueño es lo apuntado sin cuenta, y se lo lleva quien entra:
     el PRIMERO (`_entra`), que sin nube `_historyOwner` no llega y se lo quedaba el siguiente. */
  if(du===me&&!s._historyOwner) return !s._entra||s._entra===me;
  return s._historyOwner===du;
}
/* Lo último que este móvil vio de la nube, guardado DENTRO del estado al salir: sin ello, al volver la
   misma cuenta lo que no llegó a subir no se distingue de algo viejo y ganaba la nube (13/12/2026).
   Viaja solo con su estado y no sube (`slimForCloud`). Los conflictos no: salir los borra a propósito. */
function mcBaseSalida(s){
  const o=s&&s._historyOwner,m=s&&s._stateSync;
  if(!o||!m||m.owner!==o) return s&&s._baseSalida||null;
  const base={owner:o};
  ["_stateSync","_goalSync","_planSync"].forEach(function(k){
    if(s[k]&&s[k].owner===o){ base[k]=Object.assign({},s[k]); if(base[k].conflicts) base[k].conflicts=[]; }
  });
  return base;
}
function mcBaseVuelve(s, me){
  const b=s&&s._baseSalida;
  if(!b||b.owner!==me||s._historyOwner!==me) return s;
  const r=Object.assign({},s); delete r._baseSalida;
  ["_stateSync","_goalSync","_planSync"].forEach(function(k){ if(b[k]&&!r[k]) r[k]=b[k]; });
  return r;
}
// Lo apartado no se pierde: queda tal cual en el móvil, por titular, y sigue en la fila propia de la nube.
const MC_APARTADO_SUFIJO="_apartado";
function mcApartarLocal(s, me, du){
  const de=s&&(s._historyOwner||s._entra)||me,key=mcStateKey()+MC_APARTADO_SUFIJO;
  try{
    const todos=store.get(key)||{},antes=todos[de];
    /* Una base que aún no bajó de la nube y está vacía no pisa una copia con datos, ni una vieja a la más
       nueva. Cuenta cualquier lista: una cartera solo con deudas o metas también se guarda. */
    const listas=buildEmpty(),algo=!!s&&Object.keys(listas).some(function(k){ return k!=="verNotes"&&Array.isArray(listas[k])&&(s[k]||[]).length>0; });
    if(s&&!(antes&&antes.borrada)&&(algo||antes&&!s._sinBase)&&(!antes||(s._savedAt||0)>=(antes._savedAt||0))){
      const copia=Object.assign({},estadoSinIngestToken(s)),salida=mcBaseSalida(s);
      delete copia._goalSync; delete copia._planSync; delete copia._stateSync; delete copia._baseSalida;
      if(salida) copia._baseSalida=salida;
      todos[de]=copia; store.set(key,todos);
    }
  }catch(e){}
  // El idioma y el tema son del móvil, no de la cartera: no saltan al cambiar de cuenta.
  const delMovil={}; ["lang","theme"].forEach(function(k){ const v=s&&s.settings&&s.settings[k]; if(v!==undefined) delMovil[k]=v; });
  // Vuelve quien ya estuvo en este móvil: lo suyo, tal como lo dejó.
  const suya=du===me?mcApartado(me):null;
  if(suya&&(suya._historyOwner||suya._entra)===me) return Object.assign({},suya,{settings:Object.assign({},suya.settings,delMovil)});
  const base=buildEmpty();
  Object.assign(base.settings,delMovil);
  base.onboarded=!!(s&&s.onboarded); base.tourSeen=!!(s&&s.tourSeen); base.setupHint=false;
  base._historyOwner=du;
  /* INVARIANTE (verif-p2d 3.ª, 04/12/2026): la marca de X no basta para subir a la fila de X. Esta base
     NO salió de la nube de X: lleva `_sinBase` hasta que `syncFromCloud` adopte la fila de X (es lo único
     que la quita). Mientras la lleve, no se sube a X (`pushAppState`) ni gana a la nube en la primera
     mezcla, aunque una edición le selle `_savedAt`: lo apuntado en ese rato va ENCIMA de la fila de X
     (`mcEncimaDeDatos`), con esta foto vacía como base de la fusión a tres vías. */
  base._sinBase={owner:du,base:estadoSyncBase(base)};
  return base;
}
// Una base que no salió de la nube de `du` (la apartada).
function mcSinBase(s, du){ return !!(s&&s._sinBase&&s._sinBase.owner===du); }
/* Lo que la invitada cambió sobre la base apartada, aplicado sobre la fila de X: fusión a tres vías con
   la foto vacía de base; si choca con algo de X, gana X (`localNewer:false`). → {estado, claves} o null. */
function mcEncimaDeDatos(prev, nube, du){
  if(!mcSinBase(prev,du)||!nube) return null;
  const f=fusionarEstado3(prev._sinBase.base,prev,nube,{localNewer:false});
  return f.claves.length?f:null;
}
/* Se aplica a la entrada de `syncFromCloud` y `syncCloudExpenses` (11): lo local de otra cartera se
   aparta ya en la referencia (lo que lean a continuación) y en el estado de React. */
function mcApartarSiAjeno(ref, set, u, du){
  // Las sesiones de bróker de este móvil también tienen dueño (06): se deciden con el estado de antes.
  if(typeof brkEntra==="function") brkEntra(u,ref.current&&ref.current._historyOwner,du);
  /* Lo que iba sin dueño se marca aquí, al entrar y sin esperar a la red. No con `_historyOwner`: ese dice
     que la nube ya se leyó, y con él lo apuntado sin cuenta contaría como copia buena de esta (14/12/2026). */
  const paso=function(s){
    const l=mcLocalEsDeDatos(s,u,du)?s:mcApartarLocal(s,u,du);
    if(l&&!l._historyOwner&&!l._entra) return Object.assign({},l,{_entra:u});
    return du===u?mcBaseVuelve(l,u):l;
  };
  const antes=ref.current,nuevo=paso(antes);
  if(nuevo===antes) return false;
  expenseRowMemoReset();   // ni las filas ni la hora de lectura de la cartera que sale
  ref.current=nuevo;
  set(function(prev){ return prev===antes?nuevo:paso(prev); },false);
  // Los bancos en pantalla también eran de la de antes: su «caduca en 4 días · Renovar» seguía puesto en la nueva.
  if(!mcLocalEsDeDatos(antes,u,du)) try{ window.dispatchEvent(new CustomEvent("mc-bank-links-changed",{detail:"cartera"})); }catch(e){}
  return true;
}
/* Cuenta borrada: su copia apartada también se va. Queda solo la seña de que no existe, porque su última
   cartera sigue en pantalla hasta que entre otra y entonces se volvería a apartar (13/12/2026). */
function mcOlvidaCuenta(de){
  if(!de||mcSandbox()) return;
  const key=mcStateKey()+MC_APARTADO_SUFIJO,todos=store.get(key)||{};
  todos[de]={borrada:true}; store.set(key,todos);
  goalAvisosGuarda(de,null);
  if(typeof brkOlvida==="function") brkOlvida(de);
  mcAvisosClaves(de).forEach(function(k){ localStorage.removeItem(k); });
  const marcas=store.get("mc_marcas")||{};
  Object.keys(marcas).forEach(function(k){ if((marcas[k].de||de)===de) delete marcas[k]; });
  store.set("mc_marcas",marcas);
}
/* «Contar un problema» (orden 69). Lo ve solo el administrador y en beta: su familia también puede tener la
   beta, así que el canal por sí solo no basta. `mcMiUid` es la sesión que pinta App; la seña de administrador
   es la misma que guarda Ajustes para «Actividad», y al enviar la vuelve a preguntar la nube.
   La cola va por persona y fuera del estado: no viaja con la cartera ni llega a quien la comparte. Cada aviso en su
   clave: con una lista única, la pestaña que guardaba su lectura vieja borraba lo recién escrito en otra (23/12/2026). */
const MC_AVISO="micartera_aviso:";
let mcMiUid=null;
function mcAvisosDe(){
  if(!mcMiUid||mcSandbox()||mcChannel()!=="beta") return null;
  try{ const x=JSON.parse(localStorage.getItem("_mcAdminProfile")); return x&&x.uid===mcMiUid&&x.isAdmin===true?mcMiUid:null; }catch(e){ return null; }
}
function mcAvisosClaves(de){
  const r=[];
  try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k.indexOf(MC_AVISO+de+":")===0) r.push(k); } }catch(e){}
  return r;
}
// Del más nuevo al más viejo. Uno ilegible no tapa a los demás.
function mcAvisosLee(de){
  return mcAvisosClaves(de).map(function(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } })
    .filter(function(a){ return a&&a.id; }).sort(function(a,b){ return a.at<b.at?1:a.at>b.at?-1:0; });
}
// `false` si no cabe: quien escribe tiene que saberlo, y `store` se lo tragaría.
function mcAvisoGuarda(de,a){
  try{ localStorage.setItem(MC_AVISO+de+":"+a.id,JSON.stringify(a)); return true; }catch(e){ return false; }
}
/* Lo que viaja, siempre JSON entero y dentro del tope de la tabla (16.000): cortar el texto ya serializado lo dejaba
   ilegible. 2.000 caracteres ocupan como mucho 12.000 escapados, así que lo escrito cabe siempre; cae antes lo demás. */
function mcAvisoDetalle(a){
  const d=Object.assign({},a,{texto:a.texto?mcLogText(a.texto):undefined,
    mov:a.mov?Object.assign({},a.mov,{merchant:mcLogText(a.mov.merchant).slice(0,200)}):undefined,
    diag:a.diag?String(a.diag).split("\n").map(mcLogText).join("\n").slice(0,2000):undefined});
  ["diag","mov"].forEach(function(k){ if(d[k]&&JSON.stringify(d).length>15900){ delete d[k]; d.corto=true; } });
  return JSON.stringify(d);
}
function mcAvisoPendiente(a){ return !a.ok||!!(a.va&&!a.va.ok); }
// Al arrancar y al volver la red: sin nada pendiente no se baja ni el trozo.
function mcAvisosReintenta(){
  const de=mcAvisosDe();
  if(!de||!mcAvisosLee(de).some(mcAvisoPendiente)) return;
  mcScheduleIdle(function(){ trozoCarga("paneles.js","AvisosHoja").then(function(){ return window.avisosVacia(); }).catch(function(){}); });
}
/* ¿SE HA CERRADO LA SESIÓN DE ESTE APARATO? (22/12/2026). Al cambiar la contraseña en otro móvil este se queda
   fuera sin tocar nada, y «Mis bancos» decía «Aún no hay nada conectado»: parecía todo perdido. Se sabe así:
     · Aquí hubo cuenta: la cartera local lleva dueño (y esa cuenta no se ha borrado).
     · La sesión ya se ha leído y no hay ninguna.
     · No queda sesión guardada. Sin cobertura, o mientras se renueva al abrir, la guardada sigue ahí:
       eso NO es una sesión cerrada, y avisar entonces sería mentir. */
let _haySesion=null;   // null = todavía no se ha leído
/* «mc_sesion»: aquí hay una sesión que su dueño no ha cerrado. Inicio solo avisa si la marca sigue puesta cuando la
   sesión ya no está. Es la señal de que la había y no la de que salió, porque quien salió con una versión anterior no
   dejó ninguna y se le avisaría siempre. */
let _saliendo=false;
function mcSesionVista(hay){
  if(hay&&!_saliendo) mcSesionMarca();   // al salir, el token puede renovarse a la vez: eso no es entrar
  if(hay&&_haySesion) return;   // el «no hay» se repite: sin cobertura primero falla la renovación y la guardada se borra después
  _haySesion=!!hay;
  try{ window.dispatchEvent(new CustomEvent("mc-sesion")); }catch(e){}
}
function mcSesionGuardada(){
  try{ for(let i=0;i<localStorage.length;i++) if(/^sb-.+-auth-token$/.test(localStorage.key(i))) return true; return false; }
  catch(e){ return true; }   // sin poder mirar no se afirma nada
}
// De quién es una sesión guardada, sin pedírsela a la librería: null si no hay o no se lee.
function mcSesionDe(k){ try{ return JSON.parse(localStorage.getItem(k)).user.id||null; }catch(e){ return null; } }
/* Pone la marca si queda guardada la sesión de una cuenta que existe. La de una cuenta borrada se queda en el aparato
   cuando la red se corta justo al salir: avisar al caducar sería hablarle de una cuenta que ya borró. */
function mcSesionMarca(){
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i); if(!/^sb-.+-auth-token$/.test(k)) continue;
      const ap=mcApartado(mcSesionDe(k));
      if(!(ap&&ap.borrada)){ store.set("mc_sesion",1); return; }
    }
  }catch(e){}
}
// Antes de crear el cliente, que borra la guardada si ya no vale: así se avisa también a quien la pierde al abrir.
mcSesionMarca();
function mcSesionCerrada(dueno){
  if(_haySesion!==false||!dueno||!cloud.enabled()||mcSandbox()||mcSesionGuardada()) return false;
  const ap=mcApartado(dueno);
  return !(ap&&ap.borrada);
}
/* Recién actualizada, la página puede ser nueva y los idiomas guardados los de antes, sin estos textos: hasta que
   lleguen se dice con los de la hoja de entrar, que si no saldrían las claves. */
function mcSesTxt(k){
  const v=t(k);
  return v&&v!==k?v:k==="ses_cerrada_bancos"?"":t(k==="ses_entrar"?"au_enter":"au_signin");
}
// Lo que pide sesión lleva a entrar, no a un aviso que se lee y se olvida. Sin cobertura no hay por dónde entrar.
function mcPideEntrar(showToast){
  if(!cloud.enabled()){ showToast(t("err_cloud_off")); return; }
  if(mcSesionGuardada()&&_haySesion!==true){ showToast(t("err_offline")); return; }
  try{ window.dispatchEvent(new CustomEvent("mc-open-auth")); }catch(e){}
}
function mcApartado(de){ const todos=store.get(mcStateKey()+MC_APARTADO_SUFIJO); return todos&&todos[de]||null; }
// El `sub` del JWT que va a salir: la cabecera se decide por la identidad de ESA petición y no por
// una variable global, para que otra sesión en el mismo móvil no herede la cabecera de la anterior.
function mcJwtSub(auth){
  const m=/^Bearer\s+[^.]+\.([^.]+)\./.exec(String(auth||""));
  if(!m) return null;
  try{
    const b=m[1].replace(/-/g,"+").replace(/_/g,"/"),p=JSON.parse(atob(b+"===".slice((b.length+3)%4)));
    return p&&typeof p.sub==="string"?p.sub:null;
  }catch(e){ return null; }
}
/* Las lecturas filtran por el uid de datos y no se fían solo de la RLS: un invitado con la cabecera
   podría ver dos filas, y `maybeSingle` fallaría o daría la que no es. Sin sesión, como antes. */
function mcDatosFiltro(q, session){
  const du=mcDataUid(session);
  return du?q.eq('user_id',du):q;
}
/* UN SOLO RELOJ PARA DECIDIR QUÉ CORRECCIÓN ES LA ÚLTIMA: EL DE LA NUBE (25/12/2026). La hora de una lápida la
   ponía el reloj del móvil y se comparaba con el `created_at` de la fila: con el reloj 5 minutos atrasado, la
   corrección hecha la última perdía y el gasto volvía al importe de antes. Cada respuesta de la nube trae su
   hora (`Date`): se apunta cuánto se separa la del móvil, y queda guardado para valer sin red y tras cerrar.
   `Date` viene en segundos enteros: de ahí el medio segundo de más. Por menos de un segundo no se toca: es el
   error de la medida, y un reloj en hora se queda exactamente como estaba. Con eso, dos móviles se separan menos
   que `VERSION_MARGEN_MS`. Una respuesta lenta no dice en qué momento se firmó: solo cuenta si la diferencia pasa
   de lo que tardó, que entonces la corrección siempre acerca, y la siguiente rápida la afina. */
const RELOJ_IDA_MAX=1500, RELOJ_RUIDO=1000;
let _relojDesvio=null, _relojSellos=null;
function relojDesvio(){
  if(_relojDesvio===null) _relojDesvio=Number(store.get("mc_reloj"))||0;
  return _relojDesvio;
}
// La hora de la nube según este móvil. Sin medida, la suya de siempre.
function horaNube(){ return Date.now()+relojDesvio(); }
function relojMide(res, salida, gastos){
  try{
    const llega=Date.now(), ida=llega-salida, nube=Date.parse(res.headers.get("date"));
    if(ida<0) return;
    // Solo gasta la espera una lectura de gastos que salió bien: un fallo de otra tabla, que tampoco trae hora, la agotaba.
    if(!Number.isFinite(nube)){ if(gastos&&res.ok) relojRepasa(llega,true); return; }
    const desvio=Math.round(nube+500-(salida+llega)/2), lenta=ida>RELOJ_IDA_MAX;
    if(Math.abs(desvio-relojDesvio())>RELOJ_RUIDO+(lenta?ida:0)){ _relojDesvio=desvio; store.set("mc_reloj",desvio); }
    else if(lenta) return;
    relojRepasa(llega);
  }catch(e){}
}
/* LA HORA PUESTA SIN RED ES PROVISIONAL (25/12/2026). El desvío guardado deja de valer si el reloj del móvil se
   cambia sin conexión: quien lo llevaba mal y lo ponía en hora perdía su corrección, y antes de medir el desvío no.
   Cada hora puesta aquí se apunta (`mc_sellos`: hora dada → reloj, desvío, tiempo de la sesión y, si es de una
   corrección, qué sesión) y la primera medida la repasa. Con el desvío igual, valía. Si cambió, el tiempo de la
   sesión dice si el reloj se movió antes o después. Con el teléfono en reposo ese tiempo se para y con la app
   cerrada se pierde: entonces no se sabe, y se decide como antes de medir relojes. Una corrección que sigue en la
   cola ganaba por subir la última: la más tardía de las dos posibles, sin pasar de ahora. Lo demás se comparaba
   con la hora del móvil: la del medio entre los dos desvíos y ninguno, que nunca se aleja más que ella. */
function relojFijo(){ return typeof performance!=="undefined"&&performance.now?performance.now():NaN; }
function relojSesion(){ return typeof performance!=="undefined"&&performance.timeOrigin||0; }
function relojSellos(){ return _relojSellos||(_relojSellos=store.get("mc_sellos")||{}); }
function horaSella(edicion){
  const crudo=Date.now(), d=relojDesvio(), todos=relojSellos();
  todos[crudo+d]=[crudo,d,relojFijo(),edicion?relojSesion():0];
  Object.keys(todos).slice(0,-100).forEach(function(k){ delete todos[k]; });
  store.set("mc_sellos",todos);
  return crudo+d;
}
/* `sinHora`: la nube contestó sin decir la suya, y no hay con qué medir. Con una sola respuesta así no se da nada por
   definitivo: la corrección en cola tomaba la hora de subirla y, con el reloj bien, ganaba a la que otro móvil hizo
   después (25/12/2026). Se cuenta (`x[4]`) y mientras tanto está en duda; a la tercera ya no se espera más y es una
   hora a ciegas: el reloj de aquí tal cual, que pudo cambiarse sin red. Entonces se decide como antes de medir
   relojes: se borra y se da de alta, y la hora la pone la nube. */
const RELOJ_SIN_HORA=3;
function sinHoraNube(t){ const x=relojSellos()[t]; return Array.isArray(x)&&x[4]||0; }
function horaDudosa(t){ const n=sinHoraNube(t); return n>0&&n<RELOJ_SIN_HORA; }
function horaCiega(t){ return sinHoraNube(t)>=RELOJ_SIN_HORA; }
/* Las correcciones que esperaban a que se entrara con la cuenta, no a la red (`x[5]`, ver `updateExpense`). Se marcan
   todas a la vez: la cola solo prueba la primera, y las de detrás subían encima de lo que otro móvil corrigió después. */
function sellaSinSesion(){
  const todos=relojSellos(), faltan=Object.keys(todos).filter(function(k){ const x=todos[k]; return Array.isArray(x)&&x[3]&&!x[5]; });
  faltan.forEach(function(k){ todos[k][5]=1; });
  if(faltan.length) store.set("mc_sellos",todos);
}
function esperabaSesion(t){ const x=relojSellos()[t]; return Array.isArray(x)&&!!x[5]; }
function relojRepasa(ahora, sinHora){
  const todos=relojSellos(), nuevo=relojDesvio(), cerca=function(a,b){ return Math.abs(a-b)<=5000; };
  let toca=false;
  Object.keys(todos).forEach(function(k){
    const x=todos[k]; if(!Array.isArray(x)) return;
    const d=x[1], va=ahora-x[0], sesion=relojFijo()-x[2], enCola=x[3]&&x[3]===relojSesion();
    if(sinHora){ if(x[3]&&!horaCiega(k)){ x[4]=(x[4]||0)+1; toca=true; } return; }
    toca=true;
    if(Math.abs(nuevo-d)<=RELOJ_RUIDO) delete todos[k];
    else if(cerca(va,sesion)) todos[k]=x[0]+nuevo;
    else if(cerca(va+nuevo-d,sesion)) todos[k]=x[0]+d;
    else if(enCola) todos[k]=Math.min(x[0]+Math.max(d,nuevo),ahora+nuevo);
    else todos[k]={aprox:Math.min(x[0]+[d,nuevo,0].sort(function(a,b){ return a-b; })[1],ahora+nuevo)};
  });
  if(toca) store.set("mc_sellos",todos);
}
// La hora ya repasada de una corrección o una lápida puesta aquí. La de otro móvil, o una que valía, como viene.
function horaReal(t){ const x=relojSellos()[t]; return typeof x==="number"?x:x&&x.aprox||(horaCiega(t)?x[0]:t); }
// La que no se pudo saber: por ella no se quita a nadie su versión de un cargo del banco, que antes no se tocaba.
function horaIncierta(t){ const x=relojSellos()[t]; return !!(x&&x.aprox)||horaCiega(t); }
function horasReales(at){
  const out=Object.assign({},at);
  Object.keys(out).forEach(function(k){ out[k]=horaReal(out[k]); });
  return out;
}
// Va como `global.fetch` del cliente: así la cabecera llega a tablas, RPC y `functions.invoke`.
// Los móviles con versión vieja no la mandan y la RLS les enseña solo lo suyo (sin mezclar).
function mcDatosFetch(input, init){
  let me=null;
  try{
    const h=new Headers(init&&init.headers);me=mcJwtSub(h.get("Authorization"));const du=mcDataUidDe(me);
    // `prices` y `help-assistant` no llevan datos de nadie (cotizaciones; la pregunta y el cupo son de
    // la identidad) y con su CORS desplegado rechazan la cabecera: sin ella, y no dependen de
    // redesplegarlas para que la invitada tenga precios y ayuda (medio 4 de p2b, medio 2 de verif-p2b).
    const url=String(input&&input.url||input||"");
    if(me&&du!==me&&!/\/functions\/v1\/(?:prices|help-assistant)(?:[?#/]|$)/.test(url)){ h.set("x-aely-datos",du); init=Object.assign({},init,{headers:h}); }
  }catch(e){}
  // Último punto antes de salir y sin más esperas: el permiso del banco, solo para la cartera en la que se tocó.
  if(/\/functions\/v1\/bank-connect(?:[?#/]|$)/.test(String(input&&input.url||input||""))&&(!_bankToque||_bankToque!==mcDatosToque(me))) return Promise.reject(bankOtraCartera());
  const salida=Date.now(), sale=(typeof fetch==="function"?fetch:window.fetch)(input, init);
  // Solo las tablas: lo demás puede venir de una caché, con la hora de entonces. Se mira aparte, sin tocar ni esperar la respuesta.
  if(CONFIG.SUPABASE_URL&&String(input&&input.url||input||"").indexOf(CONFIG.SUPABASE_URL+"/rest/v1/")===0&&sale&&sale.then) sale.then(function(r){ relojMide(r,salida,/\/rest\/v1\/expenses(?:\?|$)/.test(String(input&&input.url||input||""))); },function(){});
  return sale;
}

/* El token del captcha solo viaja si hay clave de sitio: con el captcha apagado en Supabase un
   captchaToken de más no molesta, pero sin clave no hay token que mandar y la llamada queda como
   siempre (el alta abierta del 08/12 funciona hoy así). */
function conCaptcha(opts, key, token){ return key&&token ? Object.assign({},opts,{captchaToken:token}) : opts; }
/* Pide un token invisible a Turnstile. Sin clave resuelve "" sin tocar la red. Si el script no
   llega o tarda, también "": GoTrue lo rechaza y errTxt lo cuenta como err_captcha, en vez de
   dejar el botón colgado. */
function captchaToken(key){
  if(!key||typeof document==="undefined") return Promise.resolve("");
  return new Promise(function(resolve){
    var hecho=false, fin=function(v){ if(!hecho){ hecho=true; resolve(v||""); } };
    setTimeout(function(){ fin(""); },15000);
    var pinta=function(){
      try{
        var box=document.createElement("div"); box.style.display="none"; document.body.appendChild(box);
        window.turnstile.render(box,{ sitekey:key, size:"invisible", callback:function(tok){ fin(tok); box.remove(); }, "error-callback":function(){ fin(""); box.remove(); } });
      }catch(e){ fin(""); }
    };
    if(window.turnstile) return pinta();
    var s=document.createElement("script");
    s.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.onload=pinta; s.onerror=function(){ fin(""); };
    document.head.appendChild(s);
  });
}

/* Vuelta de un enlace del correo. La librería avisa de «recuperar contraseña» UNA vez, en cuanto valida el
   enlace, y con buena red eso pasa antes de que la app escuche: salía la bienvenida y nunca se pedía la
   contraseña (23/12/2026). Se apunta de quién es (sin el token) hasta que la cambie o salga, así tampoco se
   pierde al recargar. La librería ya ha leído la dirección cuando esto corre: el token se quita de la barra y
   del historial sin esperar a la red. */
const cloud = (function(){
  let sb = null;
  const statePushCache=new Map();
  function mcVueltaCorreo(auth){
    const K="mc_recupera", u=new URL(location.href), q=u.searchParams, h=new URLSearchParams(u.hash.slice(1));
    // `code` no se puede canjear aquí (este cliente no lo pide): cuenta como enlace que no sirve.
    const code=q.has("code"), enlace=code||["access_token","error_code"].some(function(k){ return h.has(k)||q.has(k); });
    // Si la ventana se recarga antes de que la nube conteste, del enlace ya no queda nada y se seguía dentro sin decirlo
    // (24/12/2026). Queda esta marca, sin datos y solo en esta pestaña, para avisar una vez de que hay que pedir otro.
    const marca=function(op){ try{ return sessionStorage[op]("mc_enlace_medias","1"); }catch(e){} }, quita=function(){ marca("removeItem"); };
    let medias=!enlace&&!!marca("getItem");
    // mcVersionEntera lo mira al arrancar: aquí se borra de la dirección y recargar lo perdería
    if(enlace||medias) window._mcEnlace=true;
    if(enlace){
      marca("setItem");
      // Al recargar, el navegador corta la petición y eso también llega aquí como respuesta: en el turno siguiente,
      // que una página que se va ya no ejecuta, la marca solo se quita si la nube ha contestado.
      const luego=function(){ setTimeout(quita,0); }; auth.initialize().then(luego,luego);
      ["code","access_token","refresh_token","expires_in","expires_at","token_type","type","error","error_code","error_description"].forEach(function(k){ q.delete(k); });
      history.replaceState(history.state,"",u.pathname+u.search);
    }
    auth.onAuthStateChange(function(ev,s){
      if(ev==="PASSWORD_RECOVERY"&&s) store.set(K,s.user.id);
      else if(ev==="USER_UPDATED"||ev==="SIGNED_OUT") store.del(K);
    });
    return function(s,cb){
      const avisa=medias; if(avisa){ medias=false; quita(); }
      if(s&&store.get(K)===s.user.id) cb(s,"PASSWORD_RECOVERY");
      else if(enlace) auth.initialize().then(function(r){ if(code||r.error) cb(s,"ENLACE_ROTO"); });
      else if(avisa) cb(s,"ENLACE_ROTO");
    };
  }
  try {
    if (window.supabase && CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY) {
      sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { global:{ fetch:mcDatosFetch } });
      try{ sb.mcVuelta=mcVueltaCorreo(sb.auth); }catch(e){}
    }
  } catch(e){ sb = null; }
  return {
    enabled(){ return !!sb; },
    async session(){ if(!sb) return null; const {data}=await sb.auth.getSession(); return data.session; },
    onAuth(cb){ const sub=sb&&sb.auth.onAuthStateChange((ev,s)=>{ if(ev==="SIGNED_OUT")statePushCache.clear();cb(s,ev); if(ev==="INITIAL_SESSION"&&sb.mcVuelta) sb.mcVuelta(s,cb); }); return ()=>{ if(sub) sub.data.subscription.unsubscribe(); }; },
    async signIn(email){
      if(!sb) throw new Error("nube no disponible");
      const K=CONFIG.TURNSTILE_SITE_KEY;
      const {error}=await sb.auth.signInWithOtp({ email:email, options:conCaptcha({ emailRedirectTo: location.href.split('#')[0] },K,await captchaToken(K)) });
      if(error) throw error;
    },
    // La marca se quita antes, que otra pestaña se entera en cuanto se cierra. Sin red no se cierra nada: vuelve a su sitio.
    async signOut(){
      _saliendo=true; store.del("mc_sesion"); bankRenuevaCierra();
      try{ if(sb) await sb.auth.signOut(); }
      finally{ _saliendo=false; mcSesionMarca(); }
    },
    async signInPassword(email,password){ if(!sb) throw new Error("nube no disponible"); const K=CONFIG.TURNSTILE_SITE_KEY; const {error}=await sb.auth.signInWithPassword({email:email,password:password,options:conCaptcha({},K,await captchaToken(K))}); if(error) throw error; },
    async signUpPassword(email,password){ if(!sb) throw new Error("nube no disponible"); const K=CONFIG.TURNSTILE_SITE_KEY; const {data,error}=await sb.auth.signUp({email:email,password:password,options:conCaptcha({},K,await captchaToken(K))}); if(error) throw error; return data; },
    async resetPassword(email){ if(!sb) throw new Error("nube no disponible"); const K=CONFIG.TURNSTILE_SITE_KEY; const {error}=await sb.auth.resetPasswordForEmail((email||"").trim(), conCaptcha({ redirectTo: location.href.split('#')[0] },K,await captchaToken(K))); if(error) throw error; },
    async updatePassword(newPass){ if(!sb) throw new Error("nube no disponible"); const {error}=await sb.auth.updateUser({ password:newPass }); if(error) throw error; },
    async pullState(){
      if(!sb) return null;
      const {data,error}=await mcDatosFiltro(sb.from('app_state').select('data,updated_at'),await this.session()).maybeSingle();
      if(error) throw error;
      return data ? { data:data.data, updated_at:data.updated_at } : null;
    },
    // Solo la revisión, sin el estado: es lo que pregunta el sondeo cada 45 s (`estadoSondeoToca`).
    async peekStateRevision(){
      if(!sb) return null;
      const {data,error}=await mcDatosFiltro(sb.from('app_state').select('updated_at'),await this.session()).maybeSingle();
      if(error) throw error;
      return data&&data.updated_at||null;
    },
    async pushState(uid, data, lastKnownUpdatedAt){
      if(!sb || !uid) return null;
      const current=await this.session();if(!current||mcDataUid(current)!==uid)throw new Error("ob_confirmed_owner");
      // Un estado cargado para OTRA cartera (cambio de cuenta o de dueño a medias) no sube encima de
      // esta: pisaría la fila del titular con lo de otro (verif-p2, medio 3).
      if(data&&data._historyOwner&&data._historyOwner!==uid)throw new Error("state_owner");
      const confirmed=obConfirmedMerge(data,null,uid);if(!confirmed)throw new Error("ob_confirmed_merge");
      data=Object.assign({},data,{obAbsorbedConfirmed:obConfirmedPack(confirmed,uid)});delete data.obAbsorbedIssue;
      if((data.obAbsorbedPending||[]).some(function(p){return !obAbsorbedValid(p,uid);})||(data.obAbsorbedPending||[]).length>OB_ABSORBED_MAX)throw new Error("ob_absorbed_owner");
      const semantic=Object.assign({},data);delete semantic._savedAt;
      const body=obStateCanonical(semantic),cached=statePushCache.get(uid);
      if(lastKnownUpdatedAt&&cached&&cached.revision===lastKnownUpdatedAt&&cached.body===body)return {updated_at:lastKnownUpdatedAt,unchanged:true};
      statePushCache.delete(uid);
      const now=new Date().toISOString();
      if(lastKnownUpdatedAt){
        const {data:rows,error}=await sb.from('app_state')
          .update({ user_id:uid, data:data, updated_at:now })
          .eq('user_id', uid).eq('updated_at', lastKnownUpdatedAt)
          .select('updated_at');
        if(error) throw error;
        const ownerAfter=await this.session();if(!ownerAfter||mcDataUid(ownerAfter)!==uid)throw new Error("ob_confirmed_owner");
        if(!rows || rows.length!==1 || !rows[0].updated_at) return { conflict:true };
        statePushCache.set(uid,{body:body,revision:rows[0].updated_at});
        return { updated_at:rows[0].updated_at };
      }
      // Crear la fila es cosa de su titular. Una invitada sin fila del titular que leer subía SU
      // cartera a nombre de X (verif-p2c, medio de dinero): falla cerrado, no-op como sin saber el dueño.
      if(current.user.id!==uid) return null;
      const {data:rows,error}=await sb.from('app_state')
        // Sin revisión solo se puede crear: otro móvil pudo dar de alta la fila tras el pull.
        .insert({ user_id:uid, data:data, updated_at:now })
        .select('updated_at');
      if(error) throw error;
      const ownerAfter=await this.session();if(!ownerAfter||mcDataUid(ownerAfter)!==uid)throw new Error("ob_confirmed_owner");
      if(!rows || rows.length!==1 || !rows[0].updated_at) return { conflict:true };
      statePushCache.set(uid,{body:body,revision:rows[0].updated_at});
      return { updated_at: rows[0].updated_at };
    },
    async pullExpenses(readProof){
      if(readProof){ readProof.valid=false; readProof.userId=null; }
      if(!sb) return [];
      // Sólo el lector que confirma una foto nativa necesita esta prueba explícita: ni
      // una sesión caída ni otra cuenta pueden acreditar la ausencia de pagos pendientes.
      const readSession=async function(){
        const {data,error}=await sb.auth.getSession();
        const s=data&&data.session;
        if(error) throw error;
        if(!s || !s.user || !mcDataUid(s) || (s.expires_at!=null
          && (!Number.isFinite(Number(s.expires_at)) || Number(s.expires_at)*1000<=Date.now()))) throw new Error("exp_pull_session");
        return mcDataUid(s);
      };
      const readUser=readProof?await readSession():null;
      const PAGE=1000,current=await this.session();
      const fetchPage=async function(cursor){
        let q=mcDatosFiltro(sb.from('expenses').select('*'),current)
          .order('id',{ascending:false})
          .limit(PAGE);
        if(cursor) q=q.lt('id',cursor);
        const {data,error}=await q;
        if(error) throw error;
        return data;
      };
      const rows=await mcPullExpensesPaged(fetchPage);
      if(readProof){
        if(await readSession()!==readUser) throw new Error("exp_pull_session_changed");
        readProof.userId=readUser; readProof.valid=true;
      }
      return rows;
    },
    // `owner` (opcional): de quién es el gasto. Si la sesión ya es de otro titular, no sale (null).
    async addExpense(e, owner){
      if(!sb) return;
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return;
      if(owner&&mcDataUid(session)!==owner) return null;
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))return null;
      // source lleva el banco embebido (ob:caixa…) para filtrar en Gastos tras reinstalación
      // sin columna nueva en Supabase (feedback 2026-07-16).
      const base={ user_id:mcDataUid(session), fecha:e.date, importe:e.amount, comercio:e.merchant, cat:e.category, source:expenseSourceForCloud(e), no_card:!!e.noCard };
      // La huella existente también debe sobrevivir si otro móvil vuelve a insertar esta fila.
      if(e.nativeTwin&&e.ingestEventId) base.ingest_event_id=e.ingestEventId;
      // Id local = id de fila cuando es uuid (2026-09-07). Sin esto la tabla genera otro uuid
      // y las escrituras por id no casarían hasta el siguiente pull.
      if(isExpenseUuid(e&&e.id)) base.id=e.id;
      const nota={ nota:(e.note?String(e.note).slice(0,160):null), nota_edit:!!e.noteEdited };
      // Lo que tecleó de verdad, cuando no fue en euros (migración 0020). El `importe` sigue siendo
      // el euro convertido —la app cuenta en euros— pero sin esto, en cuanto el gasto daba la
      // vuelta por la nube ya no constaba que fueran liras: un viaje entero en € pelados.
      const divisa={ importe_orig:(e.origCur?Math.abs(Number(e.origAmount)||0):null), divisa:(e.origCur||null) };
      // Cómo lo llamaba el banco (migración 0021). Sin esto, renombrar el «Movimiento» de Trade
      // Republic hacía que el siguiente sync no reconociera la fila y metiera el gasto otra vez.
      const obn={ ob_name:(e.obName!=null?String(e.obName).slice(0,160):null) };
      let denied=false;
      const r=await withNotaFallback(
        async function(conNota, conDivisa, conObName){
          if(!await obConfirmedCanUpload(e,mcDataUid(session),sb)){denied=true;return {data:null,error:null};}
          let fila=base;
          if(conNota) fila=Object.assign({},fila,nota);
          if(conDivisa) fila=Object.assign({},fila,divisa);
          if(conObName) fila=Object.assign({},fila,obn);
          // ignoreDuplicates + onConflict user_id,fecha,importe,comercio: si ya hay fila, NO
          // inserta (el id mandado se ignora). Local puede quedar con uuid distinto al de la
          // nube hasta el pull — igual que antes de mandar id. El pull adopta r.id.
          const q=sb.from('expenses').upsert(
            fila,
            { onConflict:'user_id,fecha,importe,comercio', ignoreDuplicates:true }
          );
          // Solo el cargo de un recibo pregunta si la fila entró: es el único que tiene que
          // hacer algo cuando ya estaba (`subirGasto`). El resto sube como siempre.
          return e.reciboId ? q.select('id') : q;
        }
      );
      if(denied)return null;
      return !!(r && r.data && r.data.length);
    },
    /* LA MARCA DE RECIBO DE UNA FILA QUE YA ESTÁ EN LA NUBE: la pone si `e` la lleva y la quita
       si no. Se busca por fecha, importe y comercio, que es la clave del duplicado: el id local
       puede no ser el de esa fila (la subió otro móvil), y un UPDATE por id que no casa no toca
       nada ni da error (cuarta revisión: el veto levantado en un móvil no llegaba al otro).
       Se lee antes de escribir para tocar SOLO una fila del banco, `ob:<ent>` u `ob-hist:<ent>`:
       la cuota de una deuda, un aviso del móvil o un gasto a mano que coincidan se quedan como
       están, y a un «posible repetido» no se le pone marca. Prefijo, `#dup` y `#n<k>` se conservan. */
    async setExpenseRecibo(e){
      if(!sb || !e || !e.ent) throw new Error("expense unavailable");
      marcaSinSubir(e.id,"reciboId",e.reciboId||null);
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("session unavailable");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))throw new Error("expense upload denied");
      const {data,error}=await sb.from('expenses').select('user_id,id,source,fecha,importe,comercio,cat')
        .eq('user_id',mcDataUid(session)).eq('fecha',e.date).eq('importe',e.amount).eq('comercio',e.merchant);
      if(error) throw error;
      const rows=[],keys=["user_id","id","source","fecha","importe","comercio","cat"];
      let alreadyApplied=true;
      for(const r of data||[]){
        const m=/^(ob|ob-hist):([^~#]+)(~recibo\.[^~#]*)?((?:#.*)?)$/.exec(String(r.source||""));
        if(!m || m[2]!==e.ent || (e.reciboId && m[4].indexOf("#dup")>=0)) continue;
        const src=m[1]+":"+m[2]+reciboSufijo(e.reciboId)+m[4];
        if(!isExpenseUuid(r.id)||r.user_id!==mcDataUid(session)||!keys.every(function(k){return Object.prototype.hasOwnProperty.call(r,k);}))throw new Error("expense snapshot unavailable");
        if(!await obConfirmedCanUpload(expenseFromRow(r),mcDataUid(session),sb))throw new Error("expense upload denied");
        // Una marca ya leída y validada no necesita otra escritura para acreditar el mismo estado.
        if(src===r.source){rows.push({id:r.id});continue;}
        const w=await expenseSourcePatch(sb,mcDataUid(session),e,{source:src},r);
        if(w.error) throw w.error;
        rows.push.apply(rows,w.data);alreadyApplied=false;
      }
      if(!rows.length)throw new Error("expense source unavailable");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))throw new Error("expense owner changed");
      marcaSinSubir(e.id,"reciboId");
      return {acknowledged:true,rows:rows,alreadyApplied:alreadyApplied};
    },
    /* LA MARCA DE APORTACIÓN A META (24/10/2026), con la misma búsqueda que la del recibo y por lo
       mismo: el id local puede no ser el de la fila de la nube. Solo toca filas `ob:<ent>` u
       `ob-hist:<ent>` de ESE banco y SIN cuota ni recibo: si la nube dice que la fila ya es de un
       recibo o de una deuda, la meta no se escribe (una marca por gasto). Devuelve cuántas filas
       quedan como `e` dice —escritas ahora o ya iguales—: con 0 no hay acuse y la marca local se
       sigue protegiendo (`metaPend`), porque un UPDATE que no casa no da error. */
    async setExpenseMeta(e){
      if(!sb || !e || !e.ent) return 0;
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return 0;
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))return 0;
      const {data,error}=await sb.from('expenses').select('id,source,fecha,importe,comercio')
        .eq('user_id',mcDataUid(session)).eq('fecha',e.date).eq('importe',e.amount).eq('comercio',e.merchant);
      if(error) throw error;
      // La fila tiene que ser ESA y no su gemela: dos bizums iguales del mismo día solo se
      // distinguen por el ordinal (`#n<k>`) y la referencia del banco (`#ref`). Sin mirarlos, marcar
      // uno marcaba los dos y tras el pull la meta contaba el doble (revisión del 25/10/2026). Hoy
      // el índice único ya separa las gemelas por el milisegundo de la fecha, pero esa garantía
      // vive en otro sitio; la misma comprobación que el pull (`ordinalDeTramos`) y la retirada
      // (dos referencias conocidas no se sustituyen) no cuesta nada. Y como el recibo, a un
      // posible repetido no se le pone marca; quitarla sí, por si la tenía de antes.
      const ord=obOrdinalOf(e), ref=e.extId!=null?String(e.extId):undefined;
      let n=0;
      for(const r of data||[]){
        const m=/^(ob|ob-hist):([^~#]+)(~meta\.[^~#]*)?((?:#.*)?)$/.exec(String(r.source||""));
        if(!m || m[2]!==e.ent || (e.goalId && m[4].indexOf("#dup")>=0)) continue;
        if(ordinalDeTramos(m[4].split("#").slice(1))!==ord) continue;
        const refNube=bankRefDeSource(m[4]);
        if(ref && refNube && refNube!==ref) continue;
        const src=m[1]+":"+m[2]+metaSufijo(e.goalId)+m[4];
        if(src===r.source){ n++; continue; }
        if(!await obConfirmedCanUpload(expenseFromRow(r),mcDataUid(session),sb))continue;
        const w=await sb.from('expenses').update({ source:src }).eq('user_id',mcDataUid(session)).eq('id',r.id).eq('source',r.source).select('id');
        if(w.error) throw w.error;
        if(Array.isArray(w.data)&&w.data.length) n++;
      }
      return n;
    },
    /* IMPORT HISTÓRICO — batch con RETURNING id (tanda 3, agujero A).
       ignoreDuplicates + onConflict terna: Postgres NO devuelve las filas que chocaron.
       Solo los ids ACK son borrables después. NO toca addExpense (camino paralelo). */
    async addExpensesBatch(expenses){
      if(!sb) return { cloudIds:[], offline:true };
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return { cloudIds:[], offline:true };
      const candidates=(expenses||[]).filter(Boolean),list=[];
      for(const e of candidates)if(await obConfirmedCanUpload(e,mcDataUid(session),sb))list.push(e);
      if(!list.length) return { cloudIds:[], offline:false };
      const uid=mcDataUid(session);
      const r=await withNotaFallback(async function(conNota, conDivisa, conObName){
        const checked=[];for(const e of list)if(await obConfirmedCanUpload(e,uid,sb))checked.push(e);
        // Una fila posterior puede haber cambiado de sesión después de aprobar la anterior.
        // Desde esta barrera hasta construir el envío no hay más awaits; el registro se relee después.
        const current=await sb.auth.getSession(),activeSession=!current.error&&current.data&&current.data.session;
        if(!activeSession||!activeSession.user||mcDataUid(activeSession)!==uid||(activeSession.expires_at!=null&&(!Number.isFinite(Number(activeSession.expires_at))||Number(activeSession.expires_at)*1000<=Date.now())))return {data:[],error:null};
        const records=obConfirmedRead(uid);
        const active=records&&!obConfirmedBlocked.has(uid)?checked.filter(function(e){return !obConfirmedMatches(e,records,uid);}):[];
        const filas=active.map(function(e){
          const base={ user_id:uid, fecha:e.date, importe:e.amount, comercio:e.merchant, cat:e.category, source:expenseSourceForCloud(e), no_card:!!e.noCard };
          // La huella existente también debe sobrevivir si otro móvil vuelve a insertar esta fila.
          if(e.nativeTwin&&e.ingestEventId) base.ingest_event_id=e.ingestEventId;
          if(isExpenseUuid(e&&e.id)) base.id=e.id;
          let fila=base;
          if(conNota) fila=Object.assign({},fila,{ nota:(e.note?String(e.note).slice(0,160):null), nota_edit:!!e.noteEdited });
          if(conDivisa) fila=Object.assign({},fila,{ importe_orig:(e.origCur?Math.abs(Number(e.origAmount)||0):null), divisa:(e.origCur||null) });
          if(conObName) fila=Object.assign({},fila,{ ob_name:(e.obName!=null?String(e.obName).slice(0,160):null) });
          return fila;
        });
        if(!filas.length)return {data:[],error:null};
        return sb.from('expenses').upsert(
          filas,
          { onConflict:'user_id,fecha,importe,comercio', ignoreDuplicates:true }
        ).select('id');
      });
      const rows=(r&&r.data)||[];
      return { cloudIds:rows.map(function(row){ return row.id; }).filter(Boolean), offline:false };
    },
    /* Borrado SOLO por id (uuid). Camino del undo del histórico: nunca por terna.
       No sustituye a deleteExpense (gastos viejos sin uuid siguen el fallback de atributos). */
    async deleteExpensesByIds(ids){
      if(!sb) throw new Error("cloud unavailable");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("session unavailable");
      const uuids=(ids||[]).filter(isExpenseUuid);
      if(!uuids.length) return;
      const {error}=await sb.from('expenses').delete().eq('user_id', mcDataUid(session)).in('id', uuids);
      if(error) throw error;
    },
    // Persiste el BANCO elegido de un gasto (va embebido en source: manual:caixabank…) para
    // que sobreviva a reinstalaciones — mismo truco que ob: (2026-07-18).
    async setExpenseBank(e, ent){
      if(!sb || !e) throw new Error("expense unavailable");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("session unavailable");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb)||!await obConfirmedCanUpload(Object.assign({},e,{ent:ent||undefined}),mcDataUid(session),sb))throw new Error("expense upload denied");
      const src=expenseSourceForCloud(Object.assign({},e,{ent:ent||undefined}));
      const {data,error}=await expenseSourcePatch(sb,mcDataUid(session),e,{source:src});
      if(error) throw error;
      return {acknowledged:true,rows:data,alreadyApplied:false};
    },
    // Persiste la DECISIÓN sobre un posible repetido (B09-D, 2026-09-08). Sin esto, «son
    // distintos» solo quitaba la marca en el móvil: la fila seguía siendo `ob:ent#dup` en la nube,
    // el servidor la seguía descontando del presupuesto y el siguiente pull volvía a apagarla.
    // Tocar solo el estado local no arregla nada; la fila vuelve de la nube.
    async setExpenseDup(e, isDup){
      if(!sb || !e) throw new Error("expense unavailable");
      marcaSinSubir(e.id,"possibleDup",!!isDup);
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("session unavailable");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))throw new Error("expense upload denied");
      const src=expenseSourceForCloud(Object.assign({},e,{possibleDup:!!isDup}));
      const {data,error}=await expenseSourcePatch(sb,mcDataUid(session),e,{source:src});
      if(error) throw error;
      if(data.length) marcaSinSubir(e.id,"possibleDup");
      return {acknowledged:true,rows:data,alreadyApplied:false};
    },
    // Persiste el flag 💳/🔄 en la tabla (si no, el siguiente pull lo pisaría en gastos de la nube).
    async setExpenseNoCard(e, noCard){
      if(!sb) return;
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return;
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))return;
      const {error}=await expenseCloudEq(sb.from('expenses').update({ no_card:!!noCard }), mcDataUid(session), e);
      if(error) throw error;
      // El acuse suelta la marca pendiente de la ficha; sin él se reintenta (04-tab-gastos).
      return {acknowledged:true};
    },
    // Concepto escrito a mano (o corregido) por el usuario. `nota_edit` lo blinda: el siguiente
    // sync del banco no lo pisa con la descripción cruda del extracto (2026-07-24).
    async setExpenseNote(e, note){
      if(!sb) throw new Error("cloud unavailable");
      const auth=await sb.auth.getSession(), session=!auth.error&&auth.data&&auth.data.session;
      if(!session) throw new Error("session unavailable");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))throw new Error("expense unavailable");
      // Si la migración 0017 aún no está aplicada, esto no puede hacer nada útil: se avisa al
      // llamante en vez de fallar mudo (aquí el concepto ES el dato que el usuario quiere guardar).
      const raw=String(note||"").slice(0,160)||null;
      const q=expenseCloudEq(sb.from('expenses').update({ nota:raw, nota_edit:true }), mcDataUid(session), e);
      if(typeof q.select!=="function")throw new Error("note identity unavailable");
      const {data,error}=await q.select("id,user_id,fecha,importe,comercio,nota,nota_edit");
      if(error){ if(_isMissingNotaCol(error)) _mcNotaCols=false; throw error; }
      const current=await sb.auth.getSession(), active=!current.error&&current.data&&current.data.session;
      const row=Array.isArray(data)&&data.length===1&&data[0], k=expenseCloudKeys(e);
      // Éxito HTTP con cero filas no confirma nada. Tampoco una respuesta de otra identidad
      // o una sesión que cambió mientras se guardaba (FIN04, 19/10/2026).
      if(!active||mcDataUid(active)!==mcDataUid(session)||!row||!isExpenseUuid(row.id)||row.user_id!==mcDataUid(session)||row.nota!==raw||row.nota_edit!==true||
        (k.by==="id"?row.id!==k.id:k.by!=="attrs"||Date.parse(row.fecha)!==Date.parse(k.fecha)||Number(row.importe)!==Number(k.importe)||row.comercio!==k.comercio))throw new Error("note unconfirmed");
      return row;
    },
    // Renombrar solo cambia el comercio: DELETE+alta restauraba la nota antigua que llevaba
    // el otro móvil. La fila y sus importes, categoría, source y vínculos permanecen intactos.
    async renameExpense(e, merchant, allowCreate){
      if(!sb)throw new Error("cloud unavailable");
      const auth=await sb.auth.getSession(), session=!auth.error&&auth.data&&auth.data.session;
      if(!session)throw new Error("session unavailable");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))throw new Error("expense unavailable");
      const lookup=function(){return expenseCloudEq(sb.from('expenses').select('*'),mcDataUid(session),e);};
      let read=await lookup();
      if(!read.error&&Array.isArray(read.data)&&read.data.length===0&&allowCreate){
        const now=await sb.auth.getSession();
        if(now.error||!now.data.session||mcDataUid(now.data.session)!==mcDataUid(session))throw new Error("session unavailable");
        // El alta existente ignora duplicados: nunca sustituye una nota de otro móvil.
        // Después se exige la MISMA identidad; una colisión de terna no confirma nada.
        await cloud.addExpense(e);read=await lookup();
      }
      const rows=read.data;
      if(read.error)throw read.error;
      const row=Array.isArray(rows)&&rows.length===1&&rows[0], name=String(merchant||"").trim();
      if(!row||!name||!isExpenseUuid(row.id)||row.user_id!==mcDataUid(session)||Date.parse(row.fecha)!==Date.parse(e.date)||Number(row.importe)!==Number(e.amount)||(row.comercio!==(e.merchant||"")&&row.comercio!==name))throw new Error("rename identity changed");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb)||!await obConfirmedCanUpload(expenseFromRow(row),mcDataUid(session),sb))throw new Error("expense unavailable");
      const current=await sb.auth.getSession(), active=!current.error&&current.data&&current.data.session;
      if(!active||mcDataUid(active)!==mcDataUid(session))throw new Error("session unavailable");
      if(row.comercio===name)return row; // ACK perdido tras commit: reintento idempotente.
      const patch={comercio:name};
      if(/^(ob|ob-hist):/.test(row.source||"")&&row.ob_name==null)patch.ob_name=row.comercio;
      const result=await sb.from('expenses').update(patch).eq('user_id',mcDataUid(session)).eq('id',row.id)
        .eq('fecha',row.fecha).eq('importe',row.importe).eq('comercio',row.comercio).eq('source',row.source).select('*');
      if(result.error)throw result.error;
      const ack=Array.isArray(result.data)&&result.data.length===1&&result.data[0];
      const after=await sb.auth.getSession(), still=!after.error&&after.data&&after.data.session;
      if(!still||mcDataUid(still)!==mcDataUid(session)||!ack||ack.id!==row.id||ack.user_id!==mcDataUid(session)||ack.comercio!==name||Number(ack.importe)!==Number(row.importe)||Date.parse(ack.fecha)!==Date.parse(row.fecha)||ack.source!==row.source)throw new Error("rename unconfirmed");
      return ack;
    },
    /* CAMBIAR EL IMPORTE O EL DÍA DE UN GASTO ES UN SOLO UPDATE POR ID (25/12/2026). Antes se borraba la
       fila y se volvía a dar de alta: otro móvil que leyera entre medias no veía el gasto, y si el alta
       fallaba seguía sin verlo. El UPDATE va condicionado a que la fila siga como se leyó (user_id, id,
       fecha, importe, comercio, source), igual que renameExpense. Se escriben fecha, importe y
       comercio, y lo que esa corrección cambia de verdad o se puso aquí sin red y aún no había subido (la nota).
       Lo demás se queda como esté en la nube, también si lo cambió otro móvil. El id no se toca.
       created_at se renueva y lleva dentro la hora en que se hizo la corrección (`hora`, ver `firmaCorreccion`):
       `versionesDeGasto` la compara con la de las otras para saber cuál es la última. Con la de la subida ganaba
       el último móvil que recuperaba la red; con la del primer día, la corrección vieja.
       Si la fila ya no es la que se corrigió, `pisa(fila)` dice si aun así manda la de aquí (`correccionManda`);
       `cambiada` recibe la versión que había en la nube, con el nombre que se queda.
       → "ok" | "falta" (no está en la nube) | "otra" (otro móvil la cambió) | "borrada" | "choque" (clave
       única ocupada por otro gasto) | "ajena" (la sesión ya es de otro titular) | "ciega" (la nube no dice su hora) | null (no salió). */
    async updateExpense(orig, upd, owner, hora, pisa, cambiada){
      if(!sb||!isExpenseUuid(orig&&orig.id))return null;
      const auth=await sb.auth.getSession(), session=!auth.error&&auth.data&&auth.data.session;
      if(!session){ sellaSinSesion(); return null; }
      const uid=mcDataUid(session);
      if(owner&&uid!==owner)return "ajena";
      const misma=async function(){ const r=await sb.auth.getSession(), s=!r.error&&r.data&&r.data.session; return !!s&&mcDataUid(s)===uid; };
      const lee=async function(){ const r=await sb.from('expenses').select('*').eq('user_id',uid).eq('id',orig.id); if(r.error)throw r.error; return r.data||[]; };
      const cifras=function(row,e){ return Date.parse(row.fecha)===Date.parse(e.date)&&Number(row.importe)===Number(e.amount); };
      /* El nombre va aparte: otro móvil pudo renombrarlo y este no haberlo leído. Exigir el mismo nombre descartaba la
         corrección, y con cuenta el gasto desaparecía de los demás (25/12/2026). Se conserva el de la nube, salvo que
         esta corrección también lo cambie o que la nube siga con el del banco (`ob_name`) y aquí se renombrara sin red. */
      const nombreDe=function(row){
        const suyo=row.comercio||"", mio=upd.merchant||"";
        return mio!==(orig.merchant||"")||(orig.obName!=null&&suyo===String(orig.obName)&&cifras(row,orig))?mio:suyo;
      };
      const hecha=function(row){ return cifras(row,upd)&&(row.comercio||"")===nombreDe(row); };
      if(!await obConfirmedCanUpload(orig,uid,sb))return null;
      let rows=await lee();
      // La nube contestó sin su hora: se vuelve a preguntar antes de decidir con la de aquí (ver `relojRepasa`).
      for(let i=0;i<RELOJ_SIN_HORA&&horaDudosa(hora);i++)rows=await lee();
      if(!rows.length)return "falta";
      const row=rows.length===1&&rows[0];
      // La versión anterior no guardaba en la cola lo corregido sin sesión: si otro móvil lo cambió, lo decide la lectura.
      if(horaCiega(hora))return esperabaSesion(hora)&&!(row&&cifras(row,orig))?"otra":"ciega";
      if(!row)return "otra";
      const avisa=function(cifrasDe){ if(cambiada)cambiada(Object.assign({},orig,cifrasDe,{merchant:row.comercio||""}),nombreDe(row)); };
      // Ya está como la corregida, también en la categoría y «no tarjeta» que esta edición sube: respuesta
      // perdida tras escribir, y repetir no cambia nada.
      const pend=upd.expenseEditPending||{};
      // `catStale`: la nube sigue con una de las que él ya quitó aquí, sin red. Otra que no conste la puso otro móvil.
      const catPend=!!upd.category&&upd.category!==row.cat&&(upd.category!==orig.category||pend.category===upd.category||(upd.catStale||[]).indexOf(row.cat)>=0);
      const ncPend=!!upd.noCard!==!!row.no_card&&(!!upd.noCard!==!!orig.noCard||pend.noCard!==undefined);
      // La nota puesta sin red iba en el alta de antes. Sin `notePending` la de la nube puede ser de otro móvil: no se toca.
      const nota=String(upd.note||"").slice(0,160)||null;
      const notaPend=!!upd.notePending&&row.nota!==undefined&&((row.nota||null)!==nota||!row.nota_edit);
      const marcas=marcasDeEdicion(upd,expenseFromRow(row),catPend);
      if(hecha(row)&&!catPend&&!ncPend&&!notaPend&&!marcas){ avisa(); return "ok"; }
      if(!cifras(row,orig)&&!(pisa&&await pisa(row)))return "otra";
      if(!await obConfirmedCanUpload(expenseFromRow(row),uid,sb))return null;
      // La clave única de la tabla mira también los microsegundos, y ahí va la firma (`firmaCorreccion`): ya no choca sola
      // con otro gasto igual del mismo instante. Se mira antes de escribir.
      const iguales=await sb.from('expenses').select('id,fecha').eq('user_id',uid).eq('importe',upd.amount).eq('comercio',nombreDe(row));
      if(iguales.error)throw iguales.error;
      if((iguales.data||[]).some(function(r){ return r.id!==row.id&&Date.parse(r.fecha)===Date.parse(upd.date); }))return "choque";
      if(!await misma())return null;
      // La categoría y «no tarjeta» solo si esta edición las cambió (marcar como ingreso): lo que otro móvil
      // puso mientras tanto no se pisa.
      const patch=Object.assign({importe:upd.amount,comercio:nombreDe(row)},firmaCorreccion(upd.date,row.source,horaReal(hora)||horaNube(),horaNube()));
      // También si la nube se quedó con otra (un cambio de categoría que no llegó): el alta de antes
      // escribía la fila entera con la categoría de aquí.
      // O si el renombre del banco dejó la categoría pendiente de subir (`expenseEditPending`): el alta de
      // antes la escribía. Una categoría que otro móvil cambió en la nube no se pisa.
      if(catPend)patch.cat=String(upd.category);
      if(ncPend)patch.no_card=!!upd.noCard;
      if(notaPend){ patch.nota=nota; patch.nota_edit=true; }
      // Lo demás que el alta de antes también dejaba al día, solo si hace falta: con otro importe ya no
      // vale «eran 1.520 ₺»; sin el nombre del banco su siguiente lectura metía el gasto otra vez; y el
      // ordinal separa dos cargos iguales (`ranuraLibre`): sin él se fundían en uno.
      if(!upd.origCur&&Number(upd.amount)!==Number(row.importe)&&(row.importe_orig!=null||row.divisa!=null)){ patch.importe_orig=null; patch.divisa=null; }
      if(upd.obName!=null&&row.ob_name==null)patch.ob_name=String(upd.obName).slice(0,160);
      const deFila=expenseFromRow(row);
      if(marcas||obOrdinalOf(upd)!==obOrdinalOf(deFila))patch.source=expenseSourceForCloud(Object.assign({},deFila,{obOrd:upd.obOrd},marcas));
      let q=sb.from('expenses').update(patch).eq('user_id',uid).eq('id',row.id)
        .eq('fecha',row.fecha).eq('importe',row.importe).eq('comercio',row.comercio);
      q=row.source==null?q.is('source',null):q.eq('source',row.source);
      const res=await q.select('id,fecha,importe,comercio');
      if(res.error){
        if(String(res.error.code)!=="23505")throw res.error;
        return "choque";
      }
      if(Array.isArray(res.data)&&res.data.length===1){
        Object.keys(marcas||{}).forEach(function(k){ marcaSinSubir(upd.id,k); });
        if(!await misma())return null;
        // De un apunte a mano que otro móvil cambió con la versión anterior no se sabe quién fue el último: se pisa sin
        // retirar su versión, como hacía ella, y si la suya era la última la vuelve a subir. Del banco no la recupera.
        if(cifras(row,orig)||!isManualExpenseSource(row.source)||correccionFirmada(row)||horaDeFila(row)+VERSION_MARGEN_MS<horaReal(hora)) avisa({date:row.fecha,amount:Number(row.importe)});
        return "ok";
      }
      // Cero filas: otro móvil la cambió o la borró entre la lectura y el UPDATE. No se crea nada a ciegas.
      const otra=await lee();
      if(!otra.length)return "borrada";
      return otra.length===1&&hecha(otra[0])?"ok":"otra";
    },
    // CATEGORÍA en la tabla. Sin esto, `syncCloudExpenses` —que reemplaza los gastos de origen
    // "supabase" con lo que hay en la tabla— pisaba en el siguiente pull cualquier recategorización
    // hecha en el móvil, incluida la que aparta un cashback a «Inversión» (2026-08-04).
    async setExpenseCat(e, cat){
      if(!sb) return;
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return;
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))return 0;
      const upd={ cat:String(cat||"otros") };
      // Sacar una cuota de «Deudas» a mano le quita también la marca en la nube; si no, el
      // siguiente pull le devolvería el `debtId` (4.21.0).
      if(e&&e.debtId&&cat!=="deudas") upd.source=expenseSourceForCloud(Object.assign({},e,{debtId:undefined}));
      // Devuelve cuántas filas cambió: un UPDATE por id que no casa no da error, y sin ese número
      // la app daba por subida una categoría que la tabla nunca recibió (2026-10-02).
      const q=expenseCloudEq(sb.from('expenses').update(upd), mcDataUid(session), e);
      const {data,error}=await (typeof q.select==="function" ? q.select("id") : q);
      if(error) throw error;
      return Array.isArray(data) ? data.length : 0;
    },
    // Una pareja local puede conservar UUID distintos de nube: no ofrecer una decisión imposible.
    // Este sondeo no reutiliza guards de subida, que pueden liquidar absorciones escribiendo.
    async canSetIncomeOwnTransfer(plan, readState, peer){
      const ready=function(){const s=readState();return !mcSandbox()&&!mcSandboxTransition()&&incomeOwnTransferPlanValid(s,plan)&&(!peer||JSON.stringify(incomeOwnTransferPeer(s,plan))===JSON.stringify(peer));};
      if(!sb||!ready())return false;
      try{
        const auth=await sb.auth.getSession(),session=!auth.error&&auth.data&&auth.data.session;
        if(!incomeOwnTransferSession(session,plan.owner)||!ready())return false;
        for(const e of peer?[plan.incoming,peer.outgoing]:[plan.incoming]){
          const r=await sb.from('expenses').select(INCOME_OWN_TRANSFER_COLS).eq('user_id',plan.owner).eq('id',e.id).maybeSingle();
          if(r.error||!incomeOwnTransferRowMatches(e,r.data,plan.owner)||!ready())return false;
        }
        const last=await sb.auth.getSession();
        return !last.error&&incomeOwnTransferSession(last.data&&last.data.session,plan.owner)&&ready();
      }catch(err){return false;}
    },
    async setIncomeOwnTransfer(plan, readState, peer){
      const ready=function(after){return !mcSandbox()&&!mcSandboxTransition()&&incomeOwnTransferWriteValid(readState(),plan,peer,after);};
      if(!sb||!ready())throw new Error("income transfer unavailable");
      const owner=plan.owner,sessionOK=async function(){const r=await sb.auth.getSession();return !r.error&&incomeOwnTransferSession(r.data&&r.data.session,owner);};
      if(!await sessionOK()||!ready())throw new Error("income transfer owner changed");
      const e=peer?peer.outgoing:plan.incoming,category=peer?"traspaso":plan.category;
      if(peer){
        const incoming=await sb.from('expenses').select(INCOME_OWN_TRANSFER_COLS).eq('user_id',owner).eq('id',plan.incoming.id).maybeSingle();
        if(incoming.error||!incomeOwnTransferRowMatches(Object.assign({},plan.incoming,{category:"traspaso"}),incoming.data,owner)||!ready())throw new Error("income transfer peer changed");
      }
      const r=await sb.from('expenses').select(INCOME_OWN_TRANSFER_COLS).eq('user_id',owner).eq('id',e.id).maybeSingle(),row=r.data;
      if(r.error||!incomeOwnTransferRowMatches(e,row,owner))throw new Error("income transfer row changed");
      if(!await obConfirmedCanUpload(e,owner,sb)||!await sessionOK()||!ready())throw new Error("income transfer unavailable");
      // Nota y nombre bancario también forman parte del CAS: pueden revelar una nómina o Bizum.
      let q=sb.from('expenses').update({cat:category});
      INCOME_OWN_TRANSFER_COLS.split(',').forEach(function(k){q=row[k]===null?q.is(k,null):q.eq(k,row[k]);});
      const result=await q.select(INCOME_OWN_TRANSFER_COLS),rows=result.data;
      if(result.error||!Array.isArray(rows)||rows.length!==1||!INCOME_OWN_TRANSFER_COLS.split(',').every(function(k){return Object.prototype.hasOwnProperty.call(rows[0],k)&&rows[0][k]===(k==='cat'?category:row[k]);}))throw new Error("income transfer unconfirmed");
      if(!await sessionOK()||!ready(true))throw new Error("income transfer changed after send");
      return rows[0];
    },
    async canConfirmOwnTransfer(plan, readState){
      const ready=function(){return !mcSandbox()&&!mcSandboxTransition()&&ownTransferPlanValid(readState(),plan);};
      if(!sb||!ready())return false;
      const owner=plan.owner,cols="id,user_id,source,cat,fecha,importe,comercio";
      const sessionOK=async function(){const r=await sb.auth.getSession(),s=!r.error&&r.data&&r.data.session;return !!s&&s.user&&mcDataUid(s)===owner&&(s.expires_at==null||Number.isFinite(Number(s.expires_at))&&Number(s.expires_at)*1000>Date.now());};
      try{
        if(!await sessionOK()||!ready())return false;
        for(const e of [plan.outgoing,plan.incoming]){
          const r=await sb.from('expenses').select(cols).eq('user_id',owner).eq('id',e.id).maybeSingle();
          if(r.error||!ownTransferRowMatches(e,r.data,owner)||!ready())return false;
        }
        return await sessionOK()&&ready();
      }catch(err){return false;}
    },
    // Un UPDATE sin filas no confirma una retirada: FIN-04 permite UUID locales divergentes.
    // No buscar gemelos por parecido ni tocar importe, origen o saldo para salvar esa identidad.
    async confirmTrMonthlyInvestment(e, readState){
      let expectedOwner=null;
      const ready=function(){ const s=readState(); return s&&s.user&&(!expectedOwner||mcDataUid(s)===expectedOwner)&&trMonthlyProposal(s,e,Date.now()); };
      if(!sb || !ready() || !isExpenseUuid(e&&e.id)) throw new Error("monthly investment unavailable");
      const owner=await sb.auth.getSession(), session=owner.data&&owner.data.session;
      if(owner.error||!session) throw new Error("session unavailable");
      expectedOwner=mcDataUid(session);
      if(!ready()) throw new Error("session unavailable");
      const cols="id,user_id,fecha,importe,comercio,source,cat,nota,ob_name,no_card,nota_edit,ingest_event_id";
      const read=await sb.from('expenses').select(cols).eq('user_id',mcDataUid(session)).eq('id',e.id).maybeSingle();
      if(read.error||!read.data||read.data.user_id!==expectedOwner||!trMonthlyRowMatches(e,read.data)) throw new Error("monthly investment changed");
      const row=read.data;
      const active=await sb.auth.getSession();
      if(active.error||!active.data.session||mcDataUid(active.data.session)!==mcDataUid(session)||!ready()) throw new Error("session unavailable");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb)) throw new Error("monthly investment unavailable");
      // El timeout o un cambio de fila/titular durante la guardia retira el permiso antes del envío.
      if(!ready()) throw new Error("monthly investment unavailable");
      let q=sb.from('expenses').update({cat:"inversion"}).eq('user_id',mcDataUid(session)).eq('id',e.id);
      // El NULL del extracto también forma parte de la foto que la persona confirmó.
      ["fecha","importe","comercio","source","cat","nota","ob_name","no_card","nota_edit","ingest_event_id"].forEach(function(k){ q=row[k]==null?q.is(k,null):q.eq(k,row[k]); });
      const result=await q.select(cols), after=await sb.auth.getSession();
      const ack=Array.isArray(result.data)&&result.data.length===1&&result.data[0];
      if(result.error||after.error||!after.data.session||mcDataUid(after.data.session)!==mcDataUid(session)||!ready()||!ack||ack.user_id!==mcDataUid(session)||ack.cat!=="inversion"||!trMonthlyRowMatches(e,ack,true)||["fecha","importe","comercio","source","nota","ob_name","no_card","nota_edit","ingest_event_id"].some(function(k){return ack[k]!==row[k];})) throw new Error("monthly investment unconfirmed");
      return ack;
    },
    async decideOwnTransfer(plan, decision, readState){
      const ready=function(){return ownTransferPlanValid(readState(),plan);};
      if(!sb||!["yes","no"].includes(decision)||!ready())throw new Error("transfer unavailable");
      const owner=plan.owner, cols="id,user_id,source,cat,fecha,importe,comercio";
      const sessionOK=async function(){const r=await sb.auth.getSession(),s=!r.error&&r.data&&r.data.session;return !!s&&s.user&&mcDataUid(s)===owner&&(s.expires_at==null||Number.isFinite(Number(s.expires_at))&&Number(s.expires_at)*1000>Date.now());};
      if(!await sessionOK())throw new Error("transfer owner changed");
      const read=async function(e){
        const r=await sb.from('expenses').select(cols).eq('user_id',owner).eq('id',e.id).maybeSingle();
        if(r.error||!ownTransferRowMatches(e,r.data,owner))throw new Error("transfer row changed");
        return r.data;
      };
      const row=await read(plan.outgoing);await read(plan.incoming);
      if(!await obConfirmedCanUpload(plan.outgoing,owner,sb)||!await sessionOK()||!ready())throw new Error("transfer unavailable");
      const patch=decision==="yes"?{cat:"traspaso"}:{source:expenseSourceForCloud(Object.assign({},plan.outgoing,{ownTransferRejected:true}))};
      let q=sb.from('expenses').update(patch);
      Object.keys(row).forEach(function(k){q=q.eq(k,row[k]);});
      const result=await q.select(cols), rows=result.data;
      if(result.error||!Array.isArray(rows)||rows.length!==1||!Object.keys(row).every(function(k){return rows[0][k]===(Object.prototype.hasOwnProperty.call(patch,k)?patch[k]:row[k]);}))throw new Error("transfer unconfirmed");
      if(!await sessionOK()||!ownTransferOutgoingValid(readState(),plan,decision))throw new Error("transfer changed after send");
      // La contraparte se relee, pero esto no es una transacción de dos filas: jamás se escribe en ella.
      let peerChanged=!ready();
      try{await read(plan.incoming);}catch(err){peerChanged=true;}
      if(!await sessionOK()||!ownTransferOutgoingValid(readState(),plan,decision))throw new Error("transfer owner changed after ack");
      // El ACK de la salida ya acredita el cambio: una contraparte distinta no lo revierte.
      return Object.assign({},rows[0],{ownTransferPeerChanged:peerChanged});
    },
    async confirmExpenseWithdrawal(e, readState){
      const ready=function(){ const s=typeof readState==="function"&&readState(); return !!s&&canRecognizeWithdrawal(e,s); };
      if(!sb || !isExpenseUuid(e&&e.id) || !ready()) throw new Error("withdrawal unavailable");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("session unavailable");
      const cols="id,source,cat,fecha,importe,comercio";
      const read=await sb.from('expenses').select(cols).eq('user_id',mcDataUid(session)).eq('id',e.id).maybeSingle();
      if(read.error) throw read.error;
      const row=read.data;
      if(!withdrawalRowMatches(e,row)) throw new Error("withdrawal identity changed");
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))throw new Error("withdrawal unavailable");
      // El vínculo puede llegar mientras se consulta la fila: no neutralizar un pago compartido.
      if(!ready()) throw new Error("withdrawal unavailable");
      if(row.cat==="traspaso") return row;
      /* La nube guarda «otros» y la app enseña la que deduce del comercio (`expenseFromRow`): se
         compara lo que se ve con lo que se ve. Con la cruda, una fila así nunca pasaba a Traspaso
         y sincronizar no lo arreglaba (#937, iPhone de su madre, 08/12/2026). El UPDATE sigue
         atado a la categoría cruda leída. */
      if(resolveCategory(row.cat,row.comercio||"")!==e.category) throw new Error("withdrawal category changed");
      const result=await sb.from('expenses').update({cat:"traspaso"})
        .eq('user_id',mcDataUid(session)).eq('id',e.id).eq('source',row.source).eq('cat',row.cat)
        .eq('fecha',row.fecha).eq('importe',row.importe).eq('comercio',row.comercio).select(cols);
      if(result.error) throw result.error;
      const ack=result.data;
      if(!Array.isArray(ack) || ack.length!==1 || ack[0].cat!=="traspaso" || !withdrawalRowMatches(e,ack[0]))
        throw new Error("withdrawal unconfirmed");
      // El UPDATE ya ocurrió: un vínculo llegado durante el envío no convierte su ACK en error.
      // Esta marca es solo del retorno, nunca de la tabla; permite conciliar únicamente ese envío.
      return Object.assign({},ack[0],{withdrawalUpdated:true});
    },
    // Cuota de deuda marcada por `marcarCuotasDeDeuda` (4.21.0): categoría y, si es de Open
    // Banking, la marca en `source`. La de la noti (`macrodroid`) conserva su source: un
    // `macrodroid~…` lo leería el servidor como «a mano» y lo SUMARÍA; ahí basta `cat:deudas`.
    // Devuelve cuántas filas cambió: con 0 no hay acuse y la cuota puesta a mano se reintenta (`cuotaPend`).
    async setExpenseDeuda(e){
      if(!sb) return 0;
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return 0;
      if(!await obConfirmedCanUpload(e,mcDataUid(session),sb))return 0;
      const q=expenseCloudEq(sb.from('expenses').update({ cat:"deudas", source:expenseSourceForCloud(e) }), mcDataUid(session), e);
      const {data,error}=await (typeof q.select==="function" ? q.select("id") : q);
      if(error) throw error;
      return Array.isArray(data) ? data.length : 0;
    },
    // null = no ha salido (sin sesión, o la sesión ya es de otro titular que `owner`): no es un borrado hecho.
    // `fila`: la fila leída de la tabla. Con ella solo se borra si sigue igual: la corregida conserva el id y,
    // si otro móvil la cambió entre la lectura y el borrado, un DELETE por id se llevaría lo suyo.
    async deleteExpense(e, owner, fila){
      if(!sb) return null;
      const {data:{session}}=await sb.auth.getSession();
      if(!session || owner&&mcDataUid(session)!==owner) return null;
      let q=expenseCloudEq(sb.from('expenses').delete(), mcDataUid(session), e);
      if(fila) q=q.eq("fecha",fila.fecha).eq("importe",fila.importe).eq("comercio",fila.comercio);
      const {error}=await q;
      if(error) throw error;
    },
    // El acuse pertenece al objetivo leído, nunca a una referencia compartida con la superviviente.
    async settleObAbsorbed(p, currentOwner){
      if(!sb||mcSandbox()||!obAbsorbedValid(p,p&&p.owner)) return false;
      const owner=p.owner, controller=new AbortController(), timer=setTimeout(function(){controller.abort();},8000);
      const active=async function(){
        if(currentOwner()!==owner)return false;
        const r=await sb.auth.getSession(),s=r.data&&r.data.session;
        return !r.error&&s&&mcDataUid(s)===owner&&(s.expires_at==null||Number.isFinite(Number(s.expires_at))&&Number(s.expires_at)*1000>Date.now())&&currentOwner()===owner;
      };
      const query=async function(q){const r=await q.abortSignal(controller.signal);if(r.error||!Array.isArray(r.data))throw new Error("ob_absorbed_read");return r.data;};
      const columns="id,fecha,importe,comercio,source,ob_name";
      const find=async function(){
        if(!await active())throw new Error("ob_absorbed_owner");
        const exact=await query(sb.from('expenses').select(columns).eq('user_id',owner).eq('id',p.id).limit(2));
        if(exact.length>1)throw new Error("ob_absorbed_cardinality");
        if(exact.length){if(!obAbsorbedCandidate(p,exact[0],false))throw new Error("ob_absorbed_changed");return exact[0];}
        const day=p.key.split("|")[5],end=new Date(Date.parse(day+"T00:00:00Z")+86400000).toISOString();
        const rows=await query(sb.from('expenses').select(columns).eq('user_id',owner).gte('fecha',day+"T00:00:00Z").lt('fecha',end).limit(201));
        if(rows.length>=201)throw new Error("ob_absorbed_incomplete");
        const possible=rows.filter(function(r){return obAbsorbedPossible(p,r);});
        if(possible.length>1||possible.length===1&&!obAbsorbedCandidate(p,possible[0],true))throw new Error("ob_absorbed_ambiguous");
        return possible[0]||null;
      };
      try{
        if(p.idsOnly){
          if(!await active())return false;
          const keep=await query(sb.from('expenses').select(columns).eq('user_id',owner).eq('id',p.keepId).limit(2));
          if(keep.length!==1)return false;
          const witness=expenseFromRow(keep[0]),key=obAbsorptionKey(witness);
          if(!key||(key!==p.keepKey&&key!==p.keepRefKey)||!Number.isFinite(witness.amount)||witness.amount<=0)return false;
          // El importe y comercio se acreditan de nuevo con la superviviente, nunca con el objetivo.
          p=Object.assign({},p,{amount:witness.amount,merchant:witness.merchant||""});delete p.idsOnly;
        }
        const target=await find();
        if(!target)return !!await active();
        if(!await active())return false;
        const rows=await query(sb.from('expenses').delete().eq('user_id',owner).eq('id',target.id)
          .eq('source',target.source).eq('fecha',target.fecha).eq('importe',target.importe).eq('comercio',target.comercio).select('id'));
        if(rows.length===1&&rows[0].id===target.id)return !!await active();
        // Cero filas puede ser una carrera o una respuesta perdida: volver a leer, no inventar éxito.
        return rows.length===0&&!await find()&&!!await active();
      }catch(e){obAbsorbedWarn("retry",p.owner);return false;}
      finally{clearTimeout(timer);}
    },
    async prices(symbols){
      if(!sb) throw new Error("nube no disponible");
      // manda los tickers reales de la cartera: la función ya no está clavada a 6 símbolos
      const opts=(symbols&&symbols.length)?{body:{symbols:symbols}}:undefined;
      const {data,error}=await sb.functions.invoke('prices',opts);
      if(error) throw error;
      return data;
    },
    async askHelp(question,language){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke("help-assistant",{body:{question:String(question||"").slice(0,600),language:language}});
      if(error){
        if(error.context&&error.context.status===429) return {ok:false,error:"limited"};
        throw error;
      }
      return data;
    },
    // Copia de seguridad diaria del estado COMPLETO (idempotente por día) + poda a 30 días.
    // Best-effort: si la tabla aún no existe (migración 0002 sin aplicar), simplemente falla y se ignora.
    async backupState(uid, data){
      const snapshot=Object.assign({},data); delete snapshot._goalSync; delete snapshot._planSync; delete snapshot._stateSync; delete snapshot._baseSalida;
      if(!sb || !uid) return;
      const today=new Date().toISOString().slice(0,10);
      // La invitada solo tiene SELECT e INSERT delegados (0035): si el titular ya hizo la copia de hoy,
      // un upsert normal pide UPDATE y falla. La suya no pisa la del día ni poda.
      // Sin `this`: los arneses de copia sacan el método suelto, y sin sesión legible se queda como antes.
      let me=null; try{ const r=await sb.auth.getSession(); me=r&&r.data&&r.data.session&&r.data.session.user&&r.data.session.user.id||null; }catch(e){}
      const ajena=!!me&&me!==uid;
      const {error}=await sb.from('state_backups').upsert(
        // Sin los datos tipo banco del perfil (decisión del dueño, 14/10/2026): la copia también sale de aquí.
        { user_id:uid, day:today, data:perfilSinDatosBanco(snapshot) },
        ajena?{ onConflict:'user_id,day', ignoreDuplicates:true }:{ onConflict:'user_id,day' }
      );
      if(error) throw error;
      if(ajena) return;
      const cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
      try{ await sb.from('state_backups').delete().eq('user_id',uid).lt('day',cutoff); }catch(e){}
    },
    // Días con copia automática disponible (más reciente primero). Solo lectura: la copia ya
    // se escribe sola cada día (backupState); esto es lo que faltaba para poder MIRARLAS y
    // restaurar una, en vez de que vivan escritas pero invisibles (2026-07-31).
    async listBackupDays(uid){
      if(!sb || !uid) return [];
      const {data,error}=await sb.from('state_backups').select('day').eq('user_id',uid).order('day',{ascending:false}).limit(30);
      if(error) throw error;
      return (data||[]).map(function(r){ return r.day; });
    },
    async getBackup(uid, day){
      if(!sb || !uid || !day) return null;
      const {data,error}=await sb.from('state_backups').select('data').eq('user_id',uid).eq('day',day).maybeSingle();
      if(error) throw error;
      return data ? data.data : null;
    },
    // ---- Open Banking (Enable Banking) · Capa 2 ----
    // Genera el enlace de login del banco (la Edge Function guarda el 'pending').
    async bankConnect(aspsp_name, country){
      if(!sb) throw new Error("nube no disponible");
      // platform:"app" → bank-callback devuelve la página puente micartera:// (vuelve a la APP,
      // no al navegador — bloqueante 3 del feedback pareja). En web, redirect normal con ?bank=.
      const native=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
      // Quien tocó, que es para quien sale el permiso: al contestar el servidor la sesión ya puede ser de otra persona.
      const toque=_bankToque, u=toque.split(" ")[0];
      // `confirm:true` (SEG-02): el banco no queda activo al volver, sino cuando ESTA app lo confirma
      // con su sesión (`bankConfirm`). Un servidor que no conozca el campo lo ignora y vuelve con
      // el `ok` de siempre, que la app sigue aceptando.
      const confirm=native ? await bankPuenteConfirma() : true;
      const {data,error}=await sb.functions.invoke('bank-connect',{ body:{ aspsp_name:aspsp_name||"Banco de Sabadell", country:(country||"ES"), platform:(native?"app":"web"), confirm:confirm } });
      // supabase-js envuelve lo que lanza el `fetch`: el freno de `mcDatosFetch` llega dentro.
      if(error) throw (error.context&&error.context.code==="cartera"?error.context:error);
      if(!data || !data.ok) throw new Error((data&&data.error)||"no se pudo conectar");
      let quien=""; try{ const s=(await sb.auth.getSession()).data.session; quien=s?s.user.id:""; }catch(e){}
      // Otra persona, u otra cartera: no se la manda al banco con un permiso que no es suyo.
      if((quien&&quien!==u)||mcDatosToque(u)!==toque) throw bankOtraCartera();
      bankVueltaAbre(u, Date.now());
      return data;   // { ok, url }
    },
    // Segunda mitad de conectar un banco (SEG-02): canjea el token de un solo uso que trae la
    // vuelta. El servidor solo activa el enlace si es del usuario de esta sesión.
    async bankConfirm(token){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('bank-confirm',{ body:{ token:token } });
      if(error) throw error;
      if(!data || !data.ok) throw new Error((data&&data.error)||"error");
      return data;   // { ok, aspsp_name }
    },
    // Lista de bancos soportados por Enable Banking para el selector (con logo).
    async bankAspsps(country){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('bank-aspsps',{ body:{ country:(country||"ES") } });
      if(error) throw error;
      if(!data || !data.ok) throw new Error((data&&data.error)||"no se pudieron listar los bancos");
      return data.aspsps||[];
    },
    // Trae saldo (+ movimientos, que en Capa 2 ignoramos) de los bancos enlazados.
    // `body` es `{recoverGaps:true}`: avisa al servidor de que este cliente guarda también lo
    // anterior a la ventana de siempre (INC-2709-06); una función vieja ignora el campo. No es
    // `dateFrom`: eso abriría el histórico de solo lectura, que no toca saldos.
    // Cada lectura, a mano o sola, entra en el tope diario de la sola (`bankAutoToca`, 08).
    // `aspsps`: solo esos bancos (la ficha de una cuenta en Cartera); sin él, todos.
    async bankSync(body, aspsps){
      if(!sb) throw new Error("nube no disponible");
      const uno=Array.isArray(aspsps)&&aspsps.length>0; bankAutoCuenta(uno);
      if(uno) body=Object.assign({},body,{aspsps:aspsps});
      const {data,error}=await sb.functions.invoke('bank-sync',{ body });
      if(error){
        // `auto_cupo`: la lectura sola de la cartera ya la hizo otro móvil (cupo compartido, P5). Es
        // «ya leído», no un 429 del banco: pausar hasta mañana dejaría a este sin leer en todo el día.
        if(body&&body.auto===true&&await edgeErrorCode(error)==="auto_cupo") throw new Error("auto_cupo");
        if(bankRateLimited(error)) bankAutoPausa(); throw error;
      }
      if(!data || !data.ok){ if(data&&data.error==="rate_limit") bankAutoPausa(); throw new Error((data&&data.error)||"sync falló"); }
      if(bankAutoFrena(data.links)) bankAutoPausa();
      return data;   // { ok, dryRun, links:[{aspsp, iban, balances, transactions}] }
    },
    // IMPORTAR HISTÓRICO: trae movimientos desde dateFrom (YYYY-MM-DD, tope PSD2 ~90 días).
    // Modo lectura pura del servidor (no toca saldos). Devuelve { links:[{aspsp, accounts:[{transactions}]}] }.
    async bankSyncHistory(dateFrom, aspsps){
      if(!sb) throw new Error("nube no disponible");
      const body={ dateFrom:dateFrom };
      if(Array.isArray(aspsps)) body.aspsps=aspsps;
      bankAutoCuenta();
      const {data,error}=await sb.functions.invoke('bank-sync',{ body:body });
      if(error){ if(bankRateLimited(error)) bankAutoPausa(); throw error; }
      if(!data || !data.ok) throw new Error((data&&data.error)||"histórico falló");
      return data;
    },
    // Quita un banco enlazado (revoca en Enable Banking + borra la fila). Reversible: reconectar.
    async bankDisconnect(aspsp_name){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('bank-disconnect',{ body:{ aspsp_name } });
      if(error) throw error;
      if(!data || !data.ok) throw new Error((data&&data.error)||"no se pudo quitar el banco");
      return data;   // { ok }
    },
    /* ¿De quién son los datos que enseño? Se pregunta al entrar y al sondear; si la respuesta
       cambia (unirse, salir, expulsado) la App lo trata como cambio de cuenta. Devuelve el uid de
       datos que queda, o null sin sesión o si la sesión cambió mientras se preguntaba. */
    async datosMiDueno(){
      if(!sb) return null;
      const s=await this.session(),me=s&&s.user&&s.user.id;
      if(!me) return null;
      const sabido=function(){ const d=mcDatosSabido(me); mcDatosSinSaber=d?null:me; return d; };
      if(!mcDatosSabido(me)) mcDatosSinSaber=me;   // mientras se pregunta tampoco se sabe
      else if(mcDatosSinSaber!==me) mcDatosSinSaber=null;
      let r=null;
      try{ r=await sb.rpc('datos_mi_dueno'); }catch(e){ return sabido(); }
      const s2=await this.session();
      if(!s2||!s2.user||s2.user.id!==me) return null;
      if(r&&r.error){ if(!mcDatosSinFuncion(r.error)) return sabido(); mcDatosRecordar(me,me); mcDatosSinSaber=null; return me; }
      const owner=r&&typeof r.data==="string"?r.data.toLowerCase():"";
      if(!MC_UUID_RE.test(owner)) return sabido();
      mcDatosRecordar(me,owner); mcDatosSinSaber=null;
      return mcDataUidDe(me);
    },
    // Lo que la App necesita saber del dueño sin leer la caché por su cuenta (síncronas, sin red).
    datosUid(session){ return mcDataUid(session); },
    datosDudoso(me){ return mcDatosDudoso(me); },
    datosSabido(me){ return mcDatosSabido(me); },
    // Las cuatro escriben: van a CLOUD_WRITES. Devuelven el jsonb tal cual ({ok, code, …}).
    async datosRpc(name, args){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.rpc(name, args||{});
      if(error) throw error;
      return data;
    },
    async createDataInvite(){ return this.datosRpc('datos_crear_invitacion'); },
    async joinDataShare(code){ return this.datosRpc('datos_unirse',{ p_code:String(code||"").replace(/[^A-Za-z0-9]/g,"").toUpperCase(), p_cliente:MC_DATOS_CLIENTE }); },
    async leaveDataShare(){ return this.datosRpc('datos_salir'); },
    async kickDataMember(memberId){ return this.datosRpc('datos_expulsar',{ p_member:memberId }); },
    // Enganche de la hoja «Compartir cartera» (19). Solo lectura: la RLS de la 0035 da al titular sus miembros y al miembro su fila.
    async dataMembers(){
      if(!sb) return [];
      const {data,error}=await sb.from('data_share_members').select('member_id,owner_id,joined_at');
      if(error) throw error;
      return data||[];
    },
    // Estado de los enlaces para pintar "conectado ✓" / caducidad (RLS: solo lo del usuario).
    // `de` sale con quién las pide y de quién son, tomado al filtrar: la cartera puede cambiar mientras llegan.
    async bankLinks(de){
      if(!sb) return [];
      const ses=await this.session();
      if(de){ de.u=ses&&ses.user&&ses.user.id||""; de.o=mcDatosSeguro(de.u); }
      const {data,error}=await mcDatosFiltro(sb.from('bank_links').select('aspsp_name,aspsp_country,iban,status,valid_until,last_sync,accounts'),ses);
      if(error) throw error;
      return data||[];
    },
    // --- MyInvestor (API no oficial, fondos indexados) — mismo patrón que Trade Republic pero
    // por Edge Function (funciona en web y app; MyInvestor no lleva WAF en frío como TR). La
    // contraseña viaja SOLO en connect y NUNCA se guarda: se persisten solo los tokens.
    async myinvestorConnect(payload){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('myinvestor-connect',{ body:payload });
      if(error) throw error;
      return data;
    },
    // Login hecho EN EL MÓVIL (IP residencial → sin reCAPTCHA, patrón TR): aquí solo se suben
    // los tokens resultantes; la Edge los VALIDA contra la API antes de guardarlos.
    async myinvestorStore(payload){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('myinvestor-connect',{ body:Object.assign({storeTokens:true},payload||{}) });
      if(error) throw error;
      return data;
    },
    async myinvestorSync(userInitiated){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('myinvestor-sync',{body:{userInitiated:userInitiated===true}});
      if(error) throw error;
      return data;
    },
    async myinvestorDisconnect(){
      if(!sb) return;
      try{ await sb.functions.invoke('myinvestor-disconnect'); }catch(e){}
    },
    // --- Brókers por API (IBKR Flex, Kraken solo lectura; 0031). La credencial viaja SOLO en
    // brokerConnect y se guarda cifrada en el servidor; aquí solo se lee el estado (grant por
    // columnas: nunca `cred_*`). brokerSync devuelve posiciones y no escribe ninguna.
    async brokerConnect(broker, a, b){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('broker-connect',{ body:{ broker:broker, a:a, b:b } });
      if(error) throw error;
      return data;
    },
    async brokerSync(broker, userInitiated){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('broker-sync',{ body:{ broker:broker, userInitiated:userInitiated===true } });
      if(error) throw error;
      return data;
    },
    async brokerDisconnect(broker){
      if(!sb) throw new Error("nube no disponible");
      const {data,error}=await sb.functions.invoke('broker-disconnect',{ body:{ broker:broker } });
      if(error) throw error;
      return data;
    },
    async brokerLinks(){
      if(!sb) return [];
      const {data,error}=await sb.from('broker_links').select('broker,status,last_sync,last_code,meta');
      if(error) throw error;
      return data||[];
    },
    async myinvestorStatus(){
      if(!sb) return null;
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return null;
      // Solo columnas NO sensibles (grant a nivel de columna; los tokens no se exponen).
      // device_id: para reutilizar el mismo móvil al reconectar (menos captchas).
      // Es el de la CARTERA: `myinvestor-connect` guarda el enlace con el uid de datos (P5), y la
      // invitada lo lee por la política delegada de la 0035 (p2c). Sin compartir, el suyo, como antes.
      const {data,error}=await mcDatosFiltro(sb.from('myinvestor_links').select('status,last_sync,updated_at,device_id'),session).maybeSingle();
      // Sin fila no hay enlace; un fallo al consultarlo no permite callar el resultado manual.
      if(error) throw error;
      return data||null;
    },
    // --- ingest MULTIUSUARIO (0008_ingest_tokens): cada persona apunta SUS gastos de TR en SU
    // cuenta. Guarda/actualiza el token del usuario (upsert por user_id, RLS: solo el suyo).
    async setIngestToken(token){
      if(!sb) throw new Error("nube no disponible");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("sin sesión");
      const {error}=await sb.from('ingest_tokens').upsert(
        { token:token, user_id:session.user.id },
        { onConflict:'user_id' }
      );
      if(error) throw error;
    },
    // El token vive SOLO en su tabla (SEG-08): antes iba además en `settings`, y de ahí al estado
    // de la nube y a sus copias diarias. Quien lo necesita (activar, reinstalar) lo lee de aquí.
    async getIngestToken(){
      if(!sb) return null;
      const {data,error}=await sb.from('ingest_tokens').select('token').maybeSingle();
      if(error) throw error;
      return data&&data.token ? String(data.token) : null;
    },
    async clearIngestToken(){
      if(!sb) return;
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return;
      try{ await sb.from('ingest_tokens').delete().eq('user_id',session.user.id); }catch(e){}
    },
    // --- Telemetría solo-admin (0006_app_events): errores y pings de quien usa la app.
    // best-effort SIEMPRE (nunca rompe nada); máx 20 por sesión y dedupe del mismo mensaje.
    // Se corta entera si la persona la apagó en Ajustes (#826 fila 19): oponerse al tratamiento
    // tiene que ser un interruptor, no un correo, y la política de privacidad ya lo promete. Vive en
    // localStorage del dispositivo y no en el estado porque aquí se llega sin estado (errores
    // globales, el arranque). `feedback` y `betaReport` no lo miran: esos los pulsa la persona.
    async logEvent(kind, message, detail){
      try{
        if(!sb) return;
        try{ if(localStorage.getItem("aely_telemetria_off")==="1") return; }catch(e){}
        const safe=mcLogEvent(kind,message,detail);
        if(!safe) return;
        this._evSent=this._evSent||{}; this._evN=this._evN||0;
        const key=kind+"|"+safe.message+"|"+(safe.detail||"");
        if(this._evSent[key] || this._evN>=20) return;
        this._evSent[key]=1; this._evN++;
        const {data:{session}}=await sb.auth.getSession();
        if(!session) return;
        await sb.from('app_events').insert({
          user_id:session.user.id,
          email:null,
          kind:kind||'error',
          message:safe.message.slice(0,500),
          detail:safe.detail?String(safe.detail).slice(0,2000):null,
          app_version:CONFIG.APP_VERSION,
          platform:(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())?(window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==='ios'?'ios':'android'):'web'
        });
      }catch(e){}
    },
    // Filas de sesión de bróker (mcSesionRow): van en UNA inserción y no gastan el tope de 20 de
    // logEvent (un día de keepalive son ~70 ticks). El freno de 600/10 min de la BD sigue mandando.
    async logSesion(kind, events){
      // Apagada, se da por «enviado»: si devolviera false la cola del móvil reintentaría sin fin.
      try{ if(localStorage.getItem("aely_telemetria_off")==="1") return true; }catch(e){}
      if(!sb||!Array.isArray(events)) return false;
      const rows=events.slice(0,300).map(function(e){ return mcSesionRow(kind,e); }).filter(Boolean);
      if(!rows.length) return true;
      const {data:{session}}=await sb.auth.getSession();
      if(!session) return false;
      const plat=(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())?(window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==='ios'?'ios':'android'):'web';
      const {error}=await sb.from('app_events').insert(rows.map(function(r){
        return {user_id:session.user.id, email:null, kind:r.kind, message:r.message, detail:r.detail, app_version:CONFIG.APP_VERSION, platform:plat};
      }));
      return !error;
    },
    /* MÉTRICAS DE USO — qué pantallas se usan, NUNCA quién ni con cuánto dinero.
       Pendiente desde la review del 2026-07-25 y hecho ahora por el motivo que ya estaba escrito
       en el ROADMAP: «el histórico de uso no se recupera hacia atrás». Con tres usuarios parece
       que no urge, y es justo al revés — el día que haya treinta, los seis meses anteriores no
       se pueden reconstruir.

       LO QUE SE MANDA es una etiqueta de un vocabulario CERRADO (`USO_OK`) y nada más. Ni el
       importe, ni el comercio, ni el banco, ni el texto que haya escrito. Si mañana alguien
       quiere medir algo nuevo, tiene que añadir su etiqueta aquí — que es exactamente la puerta
       que se quiere: se ve en el diff y se puede discutir. Un `logEvent('use', loQueSea)` libre
       acabaría llevándose el nombre de un comercio a la primera de cambio.

       Comparte el tope de 20/sesión y el dedupe de `logEvent`, así que una pantalla cuenta UNA
       vez por sesión: se mide cuántas sesiones tocan cada cosa, no cuántas veces se toca. Para lo
       que sirve esto —saber qué sobra y qué falta— es la medida buena, y además es la barata. */
    logUso(que){
      if(USO_OK.indexOf(que)<0) return;   // vocabulario cerrado: lo que no está, no viaja
      return this.logEvent('use', que);
    },
    /* Cuánto tardan las cosas que Supabase NO puede ver porque pasan en el móvil: una
       sincronización, un import. Las duraciones de las Edge Functions y el SQL caro ya los da su
       panel (Logs + Query Performance) y rehacerlos sería trabajo tirado — esto es solo el hueco
       que queda. Se redondea a medio segundo: la diferencia entre 3,1 s y 3,4 s no cambia
       ninguna decisión, y menos precisión es menos huella. */
    logPerf(que, ms){
      if(USO_OK.indexOf(que)<0) return;
      const s=Math.round(Number(ms||0)/500)/2;
      if(!isFinite(s)||s<0) return;
      return this.logEvent('perf', que+" "+s.toFixed(1)+"s");
    },
    // Sugerencias/errores del popup de Novedades → app_events con kind 'feedback'.
    // A diferencia de logEvent, NO comparte el tope de 20/sesión ni el dedupe (un feedback
    // no puede perderse en silencio) y FALLA visible (el caller avisa si no se pudo enviar).
    async feedback(text){
      if(!sb) throw new Error("sin nube");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("sin sesión");
      const s=mcLogText(text);
      const {error}=await sb.from('app_events').insert({
        user_id:session.user.id,
        email:null,
        kind:'feedback',
        message:s.slice(0,500),
        detail:s.length>500?s.slice(0,2000):null,
        app_version:CONFIG.APP_VERSION,
        platform:(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())?(window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==='ios'?'ios':'android'):'web'
      });
      if(error) throw error;
    },
    /* «Contar un problema» (orden 69): kind 'aviso' en app_events, con su id propio en `message`. `true` si la fila está
       (también la de un intento cuya respuesta se perdió); `false` si seguro que no entró: el freno de la tabla son 0 filas
       SIN error; `null` si no toca. Si lanza después de `marca`, no se sabe. La tabla no tiene clave única, así que quien
       impide repetir es `marca`: se llama pegada al insert, vuelve a mirar cuenta y cola, y deja apuntado el intento. */
    async aviso(de,a,marca,corte){
      if(!sb) throw new Error("sin nube");
      const suya=async function(){ const {data:{session}}=await sb.auth.getSession(); return !!session&&session.user.id===de; };
      if(!await suya()) throw new Error("otra sesión");
      const yo=await sb.from('profiles').select('is_admin').maybeSingle();
      if(yo.error) throw yo.error;
      if(!yo.data||yo.data.is_admin!==true) throw new Error("solo administrador");
      const ya=await sb.from('app_events').select('id,message').eq('user_id',de).eq('kind','aviso').eq('message',a.id).limit(1);
      if(ya.error) throw ya.error;
      if((ya.data||[]).some(function(f){ return f.message===a.id; })) return true;
      if(!await suya()||!marca()) return null;
      const q=sb.from('app_events').insert({
        user_id:de,
        email:null,
        kind:'aviso',
        message:a.id,
        detail:mcAvisoDetalle(a),
        app_version:CONFIG.APP_VERSION,
        platform:(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())?(window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==='ios'?'ios':'android'):'web'
      }).select('id');
      const {data,error,status}=await (corte&&q.abortSignal?q.abortSignal(corte):q);
      if(error&&status>=400&&status<500) return false;
      if(error) throw error;
      return !!(data&&data.length);
    },
    // Veredicto de una beta probada EN EL MÓVIL (2026-07-24): «esto lo he probado y va / esto
    // falla». Va a app_events (kind 'beta'), que ya existe con RLS solo-admin — cero infraestructura
    // nueva para algo que solo usa el dueño. Como `feedback`, sin dedupe y fallando visible: un
    // «no subas esto, que está roto» no se puede perder en silencio.
    async betaReport(payload){
      if(!sb) throw new Error("sin nube");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("sin sesión");
      const p=mcBetaLog(payload);
      const {error}=await sb.from('app_events').insert({
        user_id:session.user.id,
        email:null,
        kind:'beta',
        message:String(p.summary||"").slice(0,500),
        detail:JSON.stringify(p).slice(0,2000),
        app_version:CONFIG.APP_VERSION,
        platform:(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())?(window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==='ios'?'ios':'android'):'web'
      });
      if(error) throw error;
    },
    // Panel del admin: últimos eventos de TODOS los usuarios (RLS deja leer solo al admin).
    async adminEvents(limit){
      if(!sb) return [];
      const {data,error}=await sb.from('app_events')
        .select('email,kind,message,detail,app_version,platform,created_at')
        .order('created_at',{ascending:false}).limit(limit||60);
      if(error) throw error;
      return data||[];
    },
    async fetchProfile(){
      if(!sb) return null;
      const {data,error}=await sb.from('profiles').select('is_admin').maybeSingle();
      if(error) throw error;
      return data;
    },
    async deleteAccount(password){
      if(!sb) throw new Error("nube no disponible");
      // La petición sale con la sesión leída aquí, y así se sabe de quién es el OK aunque en otra pestaña entre otra cuenta.
      const yo=await cloud.session(), de=yo&&yo.user.id;
      const {data,error}=await sb.functions.invoke('delete-account',Object.assign({ body:{ password:password } }, yo?{ headers:{ Authorization:"Bearer "+yo.access_token } }:null));
      // 409: es titular de una cartera compartida y borrarla se llevaría la del otro (R6).
      if(error){ if(await edgeErrorCode(error)==="titular_con_miembros") throw new Error("titular_con_miembros"); throw error; }
      if(!data || !data.ok) throw new Error((data&&data.error)||"no se pudo borrar la cuenta");
      mcOlvidaCuenta(de);   // antes de salir: si la salida falla, su sesión ya no vuelve a poner la marca
      // Por aquí también se sale queriendo, y quita la marca. Pero si mientras tanto ha entrado otra cuenta, la sesión y la marca son suyas.
      const queda=mcSesionDe(sb.auth.storageKey);
      if(!queda||queda===de) await cloud.signOut();
      return data;
    },
    // ---- Hogar compartido (snapshots Fase 1) ----
    async createHousehold(name, inviteCode){
      if(!sb) throw new Error("nube no disponible");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("sin sesión");
      // 12 y no 8 (13/9): los códigos nuevos son de 10; con 8 se truncaban al crear y nadie podía unirse.
      const code=hhCodigoNuevo(inviteCode);
      // id generado AQUÍ y sin .select(): el RETURNING del insert pasa por la policy de SELECT
      // y el creador aún no es miembro → 0 filas y el alta petaba (error real 2026-07-18:
      // «new row violates row-level security policy for table households» = además faltaba
      // la policy de INSERT en la BD → migración 0015).
      const hid=(window.crypto&&crypto.randomUUID)?crypto.randomUUID()
        :"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(c){ const r=Math.random()*16|0; return (c==="x"?r:(r&0x3|0x8)).toString(16); });
      const hh={ id:hid, name:String(name||"Mi hogar").slice(0,80), invite_code:code, created_by:session.user.id };
      const {error}=await sb.from("households").insert(hh);
      if(error) throw error;
      const {error:e2}=await sb.from("household_members").insert({
        household_id:hid, user_id:session.user.id, role:"owner",
      });
      if(e2) throw e2;
      return hh;
    },
    async joinHousehold(code){
      if(!sb) throw new Error("nube no disponible");
      return hhUnirse(sb, code);
    },
    async regenHouseholdCode(householdId, code){
      if(!sb) throw new Error("nube no disponible");
      return hhRegenerarCodigo(sb, householdId, code);
    },
    async kickHouseholdMember(householdId, userId){
      if(!sb) throw new Error("nube no disponible");
      return hhExpulsar(sb, householdId, userId);
    },
    async fetchHouseholdBundle(){
      if(!sb) return { household:null, snapshots:[], members:[] };
      return hhLeerHogar(sb);
    },
    async publishHouseholdSnapshot(householdId, payload){
      if(!sb) throw new Error("nube no disponible");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("sin sesión");
      const {error}=await sb.from("household_snapshots").upsert({
        household_id:householdId,
        user_id:session.user.id,
        payload:payload,
        published_at:new Date().toISOString(),
      }, { onConflict:"household_id,user_id" });
      if(error) throw error;
    },
    async leaveHousehold(householdId){
      if(!sb) throw new Error("nube no disponible");
      const {data:{session}}=await sb.auth.getSession();
      if(!session) throw new Error("sin sesión");
      await sb.from("household_snapshots").delete().eq("household_id",householdId).eq("user_id",session.user.id);
      const {error}=await sb.from("household_members").delete().eq("household_id",householdId).eq("user_id",session.user.id);
      if(error) throw error;
    },
  };
})();

/* Escritura de gastos a la nube CON rastro (2026-09-11). Antes cada sitio hacia
   `.catch(function(){})` y la fila se quedaba solo en el movil -> widget != app
   (512 sin abrir / 497 en pantalla). Un helper, un log; la proxima escritura no nace muda.
   Portado a mano desde `tanda/catch-addExpense-log` (4.18.24): mergearla entera arrastraba
   media rama vieja de `main` y dejaba 7 tests en conflicto. */
/* Clave de dedup / lápida. 2026-09-11 Paso 0 (Bizums): un apunte MANUAL no se fusiona con
   nada — si lo tecleó él, existe. Antes `día|importe|comercio` se comía los Bizums de 14,90 €
   que apuntaba a mano tras perderlos en OB. Comercio específico (APOLLON) sigue igual. */
function isManualExpenseSource(source){
  const s=String(source||"");
  return !s || s==="manual" || s.indexOf("manual:")===0 || s==="supabase";
}
function keyOfExpenseLegacy(e){
  return String(e&&e.date).slice(0,10)+"|"+(e&&e.amount)+"|"+((e&&e.merchant)||"");
}
/* EL SEGUNDO APUNTE IGUAL DEL DÍA ES OTRO APUNTE (12/10/2026: «5 bizums iguales se apuntaban
   como uno»). Trade Republic por Open Banking no manda id ni comercio, así que cinco bizums de
   12 € del mismo día eran una sola clave día|importe|«Movimiento» y entraba UNO: faltaban 48 €.
   Un apunte de banco lleva `obOrd` (2, 3…) cuando ya hay otro igual el mismo día; el
   primero no lleva nada, para que su clave sea EXACTAMENTE la de siempre y sigan casando las
   lápidas y las filas guardadas por las versiones anteriores. El ordinal no se saca de la
   posición en la respuesta del banco (cambia entre sincronizaciones) sino de cuántos iguales hay.
   La regla vive aquí y la leen: `keyOfExpense` (mezcla con la nube, lápidas), `importObExpenses`
   (clave del importador), `expenseSourceForCloud`/`expenseFromRow` (viaje) y el espejo del
   servidor en `_shared/presupuesto.ts` (`ordinalDeSource`). */
function obOrdinalOf(e){
  const n=e&&e.obOrd;
  return (typeof n==="number" && n>1 && Math.floor(n)===n) ? n : 1;
}
function obOrdinalSufijo(e){
  const n=obOrdinalOf(e);
  return n>1 ? "|#"+n : "";
}
/* Fecha con la que viaja un apunte con ordinal: el mediodía de siempre + (ordinal−1) ms. El
   índice único de la tabla es usuario+fecha+importe+comercio, así que sin esto la segunda fila
   igual chocaría y nunca llegaría a la nube. Un milisegundo no se enseña en ningún sitio y es
   DETERMINISTA: dos móviles que suban el mismo ordinal escriben la misma fila, no dos. */
function fechaConOrdinal(iso, ord){
  const n=(typeof ord==="number" && ord>1) ? ord : 1;
  if(n===1) return iso;
  const ms=Date.parse(iso);
  return isFinite(ms) ? new Date(ms+(n-1)).toISOString() : iso;
}
/* Dos referencias distintas no pueden compartir ranura: además de fundirse al bajar la nube,
   chocarían con su índice único al subir. Se reutiliza el ordinal de TR, conservando las
   ranuras ya guardadas y sin tocar los avisos ni el primer cargo (14/10/2026).
   Con `aRatos` devuelve la cuenta sin hacer, para que `lecturaARatos` suelte el hilo cada pocas filas (24/12/2026):
   es el mismo código de una vez o por ratos, así que da lo mismo. */
function expenseBankIdOrdinals(list,reserved,identityScope,aRatos){
  const tramos=function*(l,fn){ for(let i=0,n=l?l.length:0;i<n;i++){ fn(l[i],i); if(i%25===24) yield; } };
  const cuenta=(function*(){
  const identity=identityScope||expenseIdentityScopes(list),scope=function(e){return expenseReferenceScope(e,identity);};
  const groups=new Map(); let out=list;
  // Un pull anterior al asiento puede traer el mismo UUID aún pendiente: no puede restaurar
  // su referencia vieja ni reservar otra ranura para una fila que ya se contabilizó.
  const versions=new Map(),previousRefs=new Map();
  yield* tramos(list,function(e){if(!e||!esFilaDeBanco(e)||!e.id||!e.extId)return;const k=scope(e)+"|"+e.id,old=versions.get(k);if(!old||(old.obPending&&!e.obPending))versions.set(k,e);if(e.obPendingRef&&!e.obPending)previousRefs.set(obReferenceKey(scope(e),e.obPendingRef,e.amount),e);});
  yield* tramos(list,function(e,i){
    if(!e||!e.obPending||!esFilaDeBanco(e))return;
    const alias=previousRefs.get(obReferenceKey(scope(e),e.extId,e.amount)),v=alias&&keyOfExpenseLegacy(alias)===keyOfExpenseLegacy(e)?alias:versions.get(scope(e)+"|"+e.id);
    if(v&&!v.obPending){if(out===list)out=list.slice();out[i]=Object.assign({},e,{extId:v.extId,date:v.date,obOrd:v.obOrd,obPendingRef:v.obPendingRef,obPending:undefined});}
  });
  // `out` puede pasar a ser una copia a media vuelta: se recorre la de antes, como hacía el `forEach`.
  yield* tramos(out,function(e,i){
    if(!e||!esFilaDeBanco(e)||!e.extId||!isFinite(dateMs(e.date)))return;
    const key=scope(e)+"|"+String(e.date).slice(0,10)+"|"+e.amount+"|"+(e.obName!=null?e.obName:e.merchant||"");
    let g=groups.get(key); if(!g){g={ids:new Map(),slots:new Set()};groups.set(key,g);}
    let n=g.ids.get(String(e.extId));
    if(!n){n=obOrdinalOf(e);while(g.slots.has(n)||(reserved&&reserved(e,n)))n++;g.ids.set(String(e.extId),n);g.slots.add(n);}
    if(n===obOrdinalOf(e))return;
    if(out===list)out=list.slice();
    const base=new Date(dateMs(e.date)-(obOrdinalOf(e)-1)).toISOString();
    out[i]=Object.assign({},e,{date:fechaConOrdinal(base,n),obOrd:n>1?n:undefined});
  });
  return out;
  })();
  if(aRatos) return cuenta;
  let p; do p=cuenta.next(); while(!p.done); return p.value;
}
function keyOfExpense(e){
  const base=keyOfExpenseLegacy(e);
  if(isManualExpenseSource(e&&e.source)) return base+"|"+String((e&&e.id)||"");
  return base+obOrdinalSufijo(e)+(e&&e.nativeTwin&&e.ingestEventId?"|evt:"+encodeURIComponent(e.ingestEventId):"");
}
/* FIN19: desconocido conserva el grupo por contenido. Solo dos identidades COMPLETAS
   distintas separan dinero. El aviso ocupa una sola ranura, nunca une transitivamente
   las cuentas. La elección estable de ranura no escribe banco ni cuenta en la fila. */
function expenseKnownIdentity(e){
  const bank=e&&expenseBankOf(e),acc=e&&e.obAcc;
  return bank&&acc&&!isManualExpenseSource(e.source)?JSON.stringify([bank,String(acc)]):"";
}
function expenseIdentityScopes(rows,other){
  // Solo una fila incompleta necesita buscar candidata. El histórico conocido no paga
  // ese índice y el pull comparte las claves dentro de su foto, nunca entre estados.
  const known=new WeakMap(),keys=new WeakMap(),assigned=new WeakMap(),pairs=new Map(),referenceKeys=new WeakMap(),mergeKeys=new WeakMap(),aliases=new WeakMap();
  let contents,bankContents,ids,refs,indexed;
  const extra=[];
  const keyOf=function(e){let key=keys.get(e);if(key===undefined){const same=aliases.get(e);key=same?keyOf(same):keyOfExpense(e);keys.set(e,key);}return key;};
  const knownOf=function(e){
    if(!e)return "";
    let id=known.get(e);if(id!==undefined)return id;
    const same=aliases.get(e);if(same){id=knownOf(same);known.set(e,id);return id;}
    const bank=expenseBankOf(e),acc=e.obAcc;
    id="";
    if(bank&&acc&&!isManualExpenseSource(e.source)){
      let accounts=pairs.get(bank);if(!accounts){accounts=new Map();pairs.set(bank,accounts);}
      const account=String(acc);id=accounts.get(account);
      if(id===undefined){id=expenseKnownIdentity(e);accounts.set(account,id);}
    }
    known.set(e,id);return id;
  };
  const build=function(request){
    contents=new Map();bankContents=new Map();ids=new Map();refs=new Map();
    indexed=new WeakSet();
    const wantedKeys=new Set(),wantedIds=new Set(),wantedRefs=new Set();
    // Los avisos incompletos suelen ser pocos. Indexar referencias e ids de todo el
    // histórico para ellos duplica el coste del pull aunque no puedan coincidir.
    const want=function(e){
      if(!e||(e.obAcc&&expenseBankOf(e))||isManualExpenseSource(e.source))return;
      indexed.add(e);wantedKeys.add(keyOf(e));
      if(e.id)wantedIds.add(e.id);
      if(esFilaDeBanco(e)&&e.extId)wantedRefs.add(e.extId);
    };
    extra.push(request);
    // Las copias con identidad validada por el contador ya están representadas en rows.
    const candidates=scope.unmatched||other||[];
    (rows||[]).forEach(want);candidates.forEach(want);extra.forEach(want);
    const unique=function(map,key,id){if(!map.has(key))map.set(key,id);else if(map.get(key)!==id)map.set(key,"");};
    const add=function(e){
      if(!e)return;
      const key=keyOf(e),content=wantedKeys.has(key),uuid=wantedIds.has(e.id),ref=wantedRefs.has(e.extId)&&esFilaDeBanco(e);
      if(!content&&!uuid&&!ref)return;
      const id=knownOf(e);if(!id)return;
      const bank=expenseBankOf(e);
      if(content){
        const old=contents.get(key),bankKey=bank+"|"+key,bankOld=bankContents.get(bankKey);
        if(!old||id<old)contents.set(key,id);
        if(!bankOld||id<bankOld)bankContents.set(bankKey,id);
      }
      if(uuid)unique(ids,bank+"|"+e.id,id);
      if(ref)unique(refs,obReferenceKey(bank,e.extId,e.amount),id);
    };
    (rows||[]).forEach(add);candidates.forEach(function(e){if(!aliases.has(e))add(e);});
  };
  const scope=function(e){
    const complete=knownOf(e);if(complete||isManualExpenseSource(e&&e.source))return complete;
    const same=aliases.get(e);if(same)return scope(same);
    let id=assigned.get(e);if(id!==undefined)return id;
    if(!contents||!indexed.has(e))build(e);
    const bank=expenseBankOf(e),key=keyOf(e);
    // Un aviso con banco no puede cambiar qué presupuesto paga la compra.
    id=ids.get(bank+"|"+e.id)||(esFilaDeBanco(e)&&e.extId&&refs.get(obReferenceKey(bank,e.extId,e.amount)))||bankContents.get(bank+"|"+key)||contents.get(key)||"";
    assigned.set(e,id);return id;
  };
  scope.key=keyOf;scope.known=knownOf;scope.rows=rows;scope.other=other;
  scope.referenceKeys=referenceKeys;scope.mergeKeys=mergeKeys;
  // Solo el contador valida todos los campos de identidad antes de prestar una clave.
  // Esto no omite la fila: la mezcla aún refresca categoría, nota y demás decisiones.
  scope.alias=function(e,p){if(e!==p)aliases.set(e,p);};
  return scope;
}
function expenseMergeKey(e,scope){
  let key=scope&&scope.mergeKeys?scope.mergeKeys.get(e):undefined;if(key!==undefined)return key;
  const base=scope&&scope.key?scope.key(e):keyOfExpense(e);
  key=isManualExpenseSource(e&&e.source)?base:(scope?scope(e):expenseKnownIdentity(e))+"|"+base;
  if(scope&&scope.mergeKeys)scope.mergeKeys.set(e,key);
  return key;
}
function expenseReferenceScope(e,scope){
  let result=scope.referenceKeys&&scope.referenceKeys.get(e);if(result!==undefined)return result;
  const known=scope.known?scope.known(e):expenseKnownIdentity(e);
  if(known)result=known;
  else{
    const id=scope(e),bank=expenseBankOf(e)||"";
    // El fallback por contenido no convierte una referencia de otro banco en la misma.
    result=id.indexOf("["+JSON.stringify(bank)+",")===0?id:bank;
  }
  if(scope.referenceKeys)scope.referenceKeys.set(e,result);
  return result;
}
/* Las lápidas antiguas no traían identidad: siguen leyéndose sin reinterpretarlas.
   Las nuevas de una cuenta conocida solo retiran esa cuenta, también tras persistir. */
function expenseDeletionKey(e){
  const id=expenseKnownIdentity(e);
  return id?"expense-account|"+encodeURIComponent(id)+"|"+keyOfExpense(e):keyOfExpense(e);
}
// Renombrar retira una versión del nombre, no la compra. Con cuenta se conserva
// también la referencia; sin ella solo un UUID acredita la fila, nunca la similitud.
function expenseRenameKey(e){
  if(!e||!esFilaDeBanco(e))return "";
  const known=expenseKnownIdentity(e),bank=expenseBankOf(e)||"",acc=String(e.obAcc||""),ref=String(e.extId||"");
  if(!known&&!isExpenseUuid(e.id))return "";
  return "expense-rename|"+encodeURIComponent(JSON.stringify([bank,acc,ref,known?"":e.id]))+"|"+keyOfExpense(e);
}
function expenseUnknownDeletionMatches(e,delSet){
  if(expenseKnownIdentity(e)||isManualExpenseSource(e&&e.source))return false;
  const index=obAbsorptionIndex(delSet).scoped;
  const bank=expenseBankOf(e),acc=e&&e.obAcc;
  return (index.get(keyOfExpense(e))||[]).some(function(id){return (!bank||bank===id[0])&&(!acc||String(acc)===id[1]);});
}
/* El vínculo «sin aviso» ya acompaña al borrado; conserva también su referencia, sin gastar
   otra lápida ni reducir las 500 existentes. Deshacer desactiva el vínculo al levantarla. */
// Una devolución puede reutilizar la referencia de su compra: el signo separa ambas,
// sin partir el mismo cargo cuando cambia de importe o fecha al contabilizarse.
function obPolarity(amount){ return Number(amount)>0?1:Number(amount)<0?-1:0; }
function obReferenceKey(bank,ref,amount){ return amount===0 ? "" : (bank||"")+"|"+ref+"|"+obPolarity(amount); }
function bankDeletionLegacyKey(g){
  const key=String(g.banco||"");
  return key.indexOf("expense-account|")===0?key.split("|").slice(2).join("|"):key;
}
function bankDeletionScope(g,scoped){
  const key=String(g.banco||"");
  if(scoped&&key.indexOf("expense-account|")===0){try{return decodeURIComponent(key.split("|")[1]);}catch(e){}}
  return g.ent||"";
}
function bankDeletionLink(e){
  const g={aviso:"",banco:expenseDeletionKey(e)};
  if(e.extId){g.bankRef=String(e.extId);g.ent=expenseBankOf(e)||"";g.bankRefV=2;g.bankRefSign=obPolarity(e.amount);}
  return g;
}
// El mapa de lápidas se cachea por la referencia de deleted. Su índice también: recorrer
// 500 claves por cada fila convertía un render de 20000 movimientos en diez millones.
const obAbsorptionIndexes=new WeakMap(),expenseConfirmedSets=new WeakMap();
function obAbsorptionIndex(delSet){
  let index=obAbsorptionIndexes.get(delSet);if(index)return index;
  index={any:Object.create(null),missing:Object.create(null),scoped:new Map()};
  Object.keys(delSet).forEach(function(k){
    if(!delSet[k])return;
    // Las lápidas de cuenta comparten esta única pasada, también con filas legacy.
    if(k.indexOf("expense-account|")===0){
      const parts=k.split("|");let id;try{id=JSON.parse(decodeURIComponent(parts[1]));}catch(err){return;}
      if(!Array.isArray(id)||id.length!==2||!id.every(function(x){return typeof x==="string"&&x;}))return;
      const base=parts.slice(2).join("|");if(!index.scoped.has(base))index.scoped.set(base,[]);index.scoped.get(base).push(id);return;
    }
    const p=k.split("|");if(!(p.length===6&&p[0]==="ob-absorbed2")&&!(p.length===7&&p[0]==="ob-absorbed3"))return;
    const base=p.slice(0,4).join("|")+"|"+p[5]+(p.length===7?"|"+p[6]:"");
    index.any[base]=1;if(!p[4])index.missing[base]=1;
  });
  obAbsorptionIndexes.set(delSet,index);return index;
}
/* El escritor usa ESTE MISMO predicado antes de proteger la fila retirada. Si falta la
   cuenta en cualquiera de los dos lados, nunca puede alcanzar a la superviviente. */
function obAbsorptionMatches(e,delSet){
  const absorbed=obAbsorptionKey(e);if(absorbed&&delSet[absorbed])return true;
  if(!absorbed)return false;
  // Las tres versiones comparten base: codificarla tres veces penalizaba cada render.
  const p=absorbed.split("|"),base=p.slice(1,4).join("|");
  const legacy="ob-absorbed|"+base;if(delSet[legacy])return true;
  const old="ob-absorbed2|"+base+"|"+p[4]+"|"+p[5];if(delSet[old])return true;
  const index=obAbsorptionIndex(delSet),lookup=e.obAcc?index.missing:index.any;
  return !!(lookup["ob-absorbed3|"+base+"|"+p[5]+"|"+p[6]]||lookup["ob-absorbed2|"+base+"|"+p[5]]);
}
/* Lápidas anteriores al Paso 0 guardaban la clave sin id: siguen ocultando ese manual. */
function expenseIsTombstoned(e, delSet){
  if(e&&esFilaDeBanco(e)&&e.amount===0)return true; // Una preautorización a cero no es un movimiento.
  if(!delSet) return false;
  const confirmed=expenseConfirmedSets.get(delSet);
  if(confirmed&&obConfirmedMatches(e,confirmed.list,confirmed.owner))return true;
  if(obAbsorptionMatches(e,delSet))return true;
  const k=keyOfExpense(e);
  const rename=expenseRenameKey(e);
  if(delSet[expenseDeletionKey(e)]||delSet[k]||(rename&&delSet[rename])||expenseUnknownDeletionMatches(e,delSet)) return true;
  // Otro móvil pudo borrar antes del renombrado. Solo la lápida de cuenta distingue
  // ese borrado de la clave antigua que el propio renombrado deja al editar.
  if(e&&e.obName!=null&&e.obName!==e.merchant&&!isManualExpenseSource(e.source)){
    const original=Object.assign({},e,{merchant:e.obName});
    if((expenseKnownIdentity(original)&&delSet[expenseDeletionKey(original)])||expenseUnknownDeletionMatches(original,delSet))return true;
  }
  if(isManualExpenseSource(e&&e.source) && delSet[keyOfExpenseLegacy(e)]) return true;
  // Las lápidas previas a la identidad nativa conservan el alcance que ya tenían.
  if(e&&e.ingestEventId&&delSet[keyOfExpenseLegacy(e)+obOrdinalSufijo(e)]) return true;
  return false;
}
/* Signo, cuenta y día acotan las absorciones nuevas. Las claves antiguas se conservan solo
   para leer lo ya borrado: sus datos perdidos no permiten reparar colisiones históricas. */
function obAbsorptionKey(e,legacy){
  if(e&&esFilaDeBanco(e)&&e.amount===0)return null;
  const bank=e&&expenseBankOf(e);
  const base=e&&esFilaDeBanco(e)&&bank&&e.extId ? encodeURIComponent(bank)+"|"+encodeURIComponent(String(e.extId))+"|"+obOrdinalOf(e) : null;
  return base ? (legacy===true?"ob-absorbed|"+base:(legacy===2?"ob-absorbed2|":"ob-absorbed3|")+base+"|"+encodeURIComponent(String(e.obAcc||""))+"|"+String(e.date||"").slice(0,10)+(legacy===2?"":"|"+obPolarity(e.amount))) : null;
}
/* FIN-11: la intención sobrevive al cierre y a la poda de las 500 lápidas. Guardar primero
   en una partición pequeña con readback: el fallback en memoria no acredita persistencia. */
const OB_ABSORBED_MAX=200,obAbsorbedWarnings=new Set(),obAbsorbedRuns=new Map(),obAbsorbedNotices=new Map();
function obAbsorbedNoticeKey(owner){return mcStateKey()+"_obissue_"+encodeURIComponent(owner||"");}
function obAbsorbedTakeNotice(owner){
  const key=obAbsorbedNoticeKey(owner),notice=obAbsorbedNotices.get(key)||store.get(key);
  if(!notice||notice.shown)return false;
  const shown=Object.assign({},notice,{shown:true});obAbsorbedNotices.set(key,shown);store.set(key,shown);return true;
}
function obAbsorbedClearNotice(owner){
  const key=obAbsorbedNoticeKey(owner);obAbsorbedNotices.delete(key);store.del(key);
}
function obAbsorbedWarn(code,owner){
  if(!["full","persist","merge","retry","owner","confirmed_full","confirmed_persist","confirmed_merge"].includes(code))return;
  const key=obAbsorbedNoticeKey(owner);
  if(!obAbsorbedNotices.has(key)&&!store.get(key)){const notice={code:code,shown:false};obAbsorbedNotices.set(key,notice);store.set(key,notice);}
  if(!obAbsorbedWarnings.has(code)){
    obAbsorbedWarnings.add(code);
    try{Promise.resolve(cloud.logEvent("error","ob_absorbed",JSON.stringify({code:code}))).catch(function(){});}catch(e){}
  }
  // El aviso se pinta fuera del updater financiero; tampoco transporta datos del movimiento.
  Promise.resolve().then(function(){try{window.dispatchEvent(new CustomEvent("mc-ob-absorbed-warning",{detail:owner||""}));}catch(e){}});
}
/* FIN17: un ACK no es una intención pendiente. Esta memoria tiene su propio límite y
   nunca desaparece al podar las lápidas normales. No es un cerco atómico del servidor. */
const OB_CONFIRMED_MAX=1000,OB_CONFIRMED_AGE=90*86400000,obConfirmedBlocked=new Set(),obConfirmedIndexes=new WeakMap(),obConfirmedReadCache=new Map();
function obStateCanonical(value){
  return JSON.stringify(value,function(k,v){if(v&&typeof v==="object"&&!Array.isArray(v)){const sorted={};Object.keys(v).sort().forEach(function(key){sorted[key]=v[key];});return sorted;}return v;});
}
function obConfirmedHash(text){
  let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);
}
function obConfirmedPack(list,owner){
  const d=[],seen=new Map(),r=Object.create(null),put=function(s){if(!seen.has(s)){seen.set(s,d.length);d.push(s);}return seen.get(s);};
  // El hash solo agrupa: cada colisión conserva TODOS los testigos exactos, nunca decide un match.
  const rows=list.map(function(p){return [p.id,p.key,p.keepId,p.keepKey,typeof p.ackAt==="number"&&Number.isFinite(p.ackAt)&&p.ackAt>0?p.ackAt:null];});
  rows.sort(function(a,b){const x=JSON.stringify(a),y=JSON.stringify(b);return x<y?-1:x>y?1:0;});
  rows.forEach(function(row){const hash=obConfirmedHash(JSON.stringify(row.slice(0,4))),bucket=r[hash]||(r[hash]=[]);bucket.push(row.slice(0,4).map(put).concat([row[4]]));});
  return {v:1,o:owner,d:d,r:r};
}
function obConfirmedUnpack(value,owner){
  if(value==null||Array.isArray(value))return value;
  if(value.v!==1||value.o!==owner||!Array.isArray(value.d)||!value.d.every(function(s){return typeof s==="string";})||!value.r||typeof value.r!=="object"||Array.isArray(value.r))return null;
  const list=[];
  for(const bucket of Object.values(value.r)){
    if(!Array.isArray(bucket))return null;
    for(const row of bucket){
      if(!Array.isArray(row)||row.length!==5||!row.slice(0,4).every(function(n){return Number.isInteger(n)&&n>=0&&n<value.d.length;}))return null;
      list.push({owner:owner,id:value.d[row[0]],key:value.d[row[1]],keepId:value.d[row[2]],keepKey:value.d[row[3]],ackAt:row[4]});
    }
  }
  return list;
}
// Desde que la clave de absorción lleva el signo (v3) una devolución no oculta su compra, pero
// las colas guardadas por versiones anteriores (v2) siguen siendo válidas: se aceptan las dos.
function obAbsorbedKeyOk(k){
  const a=String(k||"").split("|");
  return (a.length===6&&a[0]==="ob-absorbed2"||a.length===7&&a[0]==="ob-absorbed3"&&/^(?:-1|0|1)$/.test(a[6]))&&!!a[1]&&!!a[2]&&/^[1-9]\d{0,5}$/.test(a[3])&&/^\d{4}-\d{2}-\d{2}$/.test(a[5]);
}
function obConfirmedValid(p,owner){
  const key=obAbsorbedKeyOk;
  return !!p&&!!owner&&p.owner===owner&&isExpenseUuid(p.id)&&isExpenseUuid(p.keepId)&&p.id!==p.keepId&&key(p.key)&&key(p.keepKey)&&Object.prototype.hasOwnProperty.call(p,"ackAt");
}
function obConfirmedJoin(a,b,owner,evict,now,quiet){
  const left=a,right=b;a=obConfirmedUnpack(a,owner);b=obConfirmedUnpack(b,owner);
  if(left!=null&&a==null||right!=null&&b==null)return null;
  if(a!=null&&!Array.isArray(a)||b!=null&&!Array.isArray(b))return null;
  const out=[],seen=new Map();
  for(const p of (Array.isArray(a)?a:[]).concat(Array.isArray(b)?b:[])){
    if(p&&p.owner!==owner)continue;
    if(!obConfirmedValid(p,owner))return null;
    const k=JSON.stringify([p.key,p.keepKey,p.keepId]),i=seen.get(k);
    if(i==null){seen.set(k,out.length);out.push(p);}
    else{
      const q=out[i],valid=function(n){return typeof n==="number"&&Number.isFinite(n)&&n>0;};
      const at=valid(q.ackAt)&&valid(p.ackAt)?Math.max(q.ackAt,p.ackAt):null;
      if(q.ackAt!==at)out[i]=Object.assign({},q,{ackAt:at});
    }
  }
  if(out.length>OB_CONFIRMED_MAX){
    if(!evict)return out;
    const cut=(now==null?Date.now():now)-OB_CONFIRMED_AGE;
    const eligible=out.filter(function(p){return typeof p.ackAt==="number"&&Number.isFinite(p.ackAt)&&p.ackAt>0&&p.ackAt<cut;}).sort(function(x,y){return x.ackAt-y.ackAt;});
    const n=Math.min(out.length-OB_CONFIRMED_MAX,eligible.length);
    const drop=new Set(eligible.slice(0,n)),kept=out.filter(function(p){return !drop.has(p);});
    // El tope no autoriza perder ACK recientes ni parar toda la cartera (revisión FIN17).
    if(!quiet&&kept.length>OB_CONFIRMED_MAX&&!obAbsorbedWarnings.has("confirmed_full")){
      obAbsorbedWarnings.add("confirmed_full");
      try{Promise.resolve(cloud.logEvent("error","ob_absorbed",JSON.stringify({code:"confirmed_full"}))).catch(function(){});}catch(e){}
    }
    return kept;
  }
  return Array.isArray(a)&&out.length===a.length&&out.every(function(p,i){return p===a[i];})?a:out;
}
function obConfirmedMatches(e,list,owner){
  if(!Array.isArray(list)||!list.length)return false;
  let index=obConfirmedIndexes.get(list);
  if(!index||index.owner!==owner){
    index={owner:owner,keep:Object.create(null),gone:Object.create(null),ids:new Set()};
    list.forEach(function(p){if(obConfirmedValid(p,owner)){index.keep[p.keepKey]=1;index.gone[p.key]=1;index.ids.add(p.keepId);}});
    obConfirmedIndexes.set(list,index);
  }
  // El veto de TODAS las supervivientes precede al match: jamás se oculta una por referencia.
  if(e&&index.ids.has(e.id)||obAbsorptionMatches(e,index.keep))return false;
  return obAbsorptionMatches(e,index.gone);
}
function obConfirmedStorageKey(owner,key){return (key||mcStateKey())+"_oback_"+encodeURIComponent(owner);}
function obConfirmedStorage(){return typeof localStorage!=="undefined"?localStorage:window.localStorage;}
function obConfirmedRead(owner,key){
  if(!owner)return null;
  try{const storageKey=obConfirmedStorageKey(owner,key),raw=obConfirmedStorage().getItem(storageKey),cached=obConfirmedReadCache.get(storageKey);
    if(cached&&cached.raw===raw)return cached.list;
    if(raw==null){const empty=[];obConfirmedReadCache.set(storageKey,{raw:raw,list:empty});return empty;}
    const p=JSON.parse(raw);if(p.v!==1&&(p.owner!==owner||!Array.isArray(p.confirmed)))return null;
    const list=obConfirmedJoin(p.v===1?p:p.confirmed,[],owner);if(list)obConfirmedReadCache.set(storageKey,{raw:raw,list:list});return list;
  }catch(e){return null;}
}
function obConfirmedPersist(owner,list,key){
  if(!owner||!Array.isArray(list)||list.some(function(p){return !obConfirmedValid(p,owner);}))return false;
  // JSON omite undefined: una edad ilegible se conserva como null, nunca como pérdida del ACK.
  const durable=list.map(function(p){return typeof p.ackAt==="number"&&Number.isFinite(p.ackAt)&&p.ackAt>0?p:Object.assign({},p,{ackAt:null});});
  try{const body=JSON.stringify(obConfirmedPack(durable,owner)),k=obConfirmedStorageKey(owner,key);
    const storage=obConfirmedStorage();if(storage.getItem(k)!==body)storage.setItem(k,body);return storage.getItem(k)===body;
  }catch(e){return false;}
}
function obConfirmedMerge(local,remote,owner,key){
  const disk=obConfirmedRead(owner,key),own=local&&local._historyOwner===owner?local.obAbsorbedConfirmed:[];
  const joined=disk&&obConfirmedJoin(disk,own,owner),list=joined&&obConfirmedJoin(joined,remote&&remote.obAbsorbedConfirmed,owner,true);
  // Una unión vacía no incorpora ningún ACK: no necesita inventar una escritura durable vacía.
  if(!list||list.length&&!obConfirmedPersist(owner,list,key)){obConfirmedBlocked.add(owner);obAbsorbedWarn("confirmed_merge",owner);return null;}
  obConfirmedBlocked.delete(owner);return list;
}
function obConfirmedRestore(s,key){
  const owner=s&&s._historyOwner;if(!owner)return s;
  const list=obConfirmedMerge(s,null,owner,key);
  const next=Object.assign({},s);delete next.obAbsorbedIssue;
  if(list)next.obAbsorbedConfirmed=list;return next;
}
function obConfirmedAck(s,p,owner){
  const disk=obConfirmedRead(owner),own=disk&&obConfirmedJoin(disk,s.obAbsorbedConfirmed,owner);
  const record={owner:owner,id:p.id,key:p.key,keepId:p.keepId,keepKey:p.keepKey,ackAt:Date.now()};
  const list=own&&obConfirmedJoin(own,[record],owner,true);
  if(!list){obAbsorbedWarn("confirmed_full",owner);return null;}
  if(!obConfirmedPersist(owner,list)){obAbsorbedWarn("confirmed_persist",owner);return null;}
  return list;
}
async function obConfirmedCanUpload(e,owner,sdk){
  // Revalidar el MISMO SDK que enviará la escritura, incluso en métodos ligados a otra instancia.
  if(!sdk||!sdk.auth||typeof sdk.auth.getSession!=="function")return false;
  const response=await sdk.auth.getSession(),session=!response.error&&response.data&&response.data.session;
  if(!session||!session.user||mcDataUid(session)!==owner||(session.expires_at!=null&&(!Number.isFinite(Number(session.expires_at))||Number(session.expires_at)*1000<=Date.now())))return false;
  const list=obConfirmedRead(owner);
  if(!list||obConfirmedBlocked.has(owner)){obAbsorbedWarn("confirmed_merge",owner);return false;}
  return !obConfirmedMatches(e,list,owner);
}
function obAbsorbedValid(p,owner){
  if(!p||!owner||p.owner!==owner||!isExpenseUuid(p.id)||!isExpenseUuid(p.keepId)||p.id===p.keepId)return false;
  return obAbsorbedKeyOk(p.key)&&obAbsorbedKeyOk(p.keepKey)&&(p.idsOnly===true
      ?Object.keys(p).every(function(k){return ["owner","id","key","keepId","keepKey","keepRefKey","idsOnly"].includes(k);})
        &&(p.keepRefKey==null||typeof p.keepRefKey==="string"&&obAbsorbedKeyOk(p.keepRefKey))
      :typeof p.merchant==="string"&&typeof p.amount==="number"&&Number.isFinite(p.amount)&&p.amount>0);
}
function obAbsorbedJoin(a,b,owner,quiet){
  const out=[],seen=new Set();
  (Array.isArray(a)?a:[]).concat(Array.isArray(b)?b:[]).forEach(function(p){
    if(!obAbsorbedValid(p,owner))return;
    const key=p.id+"|"+p.key;if(!seen.has(key)){seen.add(key);out.push(p);}
  });
  if(out.length>OB_ABSORBED_MAX){if(!quiet)obAbsorbedWarn("merge",owner);return null;}
  return Array.isArray(a)&&out.length===a.length&&out.every(function(p,i){return p===a[i];})?a:out;
}
function obAbsorbedStorageKey(owner,key){return (key||mcStateKey())+"_obabs_"+encodeURIComponent(owner);}
function obAbsorbedIdsKey(owner,key){return (key||mcStateKey())+"_obabs_ids_"+encodeURIComponent(owner);}
function obAbsorbedDisk(owner,key,ids){
  try{
    const raw=localStorage.getItem(ids?obAbsorbedIdsKey(owner,key):obAbsorbedStorageKey(owner,key));if(raw==null)return [];
    const pack=JSON.parse(raw),list=obAbsorbedJoin(pack.pending,[],owner);
    if(pack.owner===owner&&list&&Array.isArray(pack.pending)&&list.length===pack.pending.length)return list;
  }catch(e){}
  obAbsorbedWarn("persist",owner);return null;
}
function obAbsorbedMerge(a,b,owner,key){
  const disk=obAbsorbedDisk(owner,key,false),ids=obAbsorbedDisk(owner,key,true),list=obAbsorbedJoin(a,b,owner);
  if(!disk||!ids||!list)return null;
  const durable=obAbsorbedJoin(ids,disk,owner),merged=durable&&obAbsorbedJoin(durable,list,owner);
  // El disco conserva prioridad; releer el mismo contenido no debe invalidar los memos.
  return merged&&Array.isArray(a)&&merged.length===a.length&&merged.every(function(p,i){
    const q=a[i];return p===q||q&&Object.keys(p).length===Object.keys(q).length&&Object.keys(p).every(function(k){return Object.prototype.hasOwnProperty.call(q,k)&&p[k]===q[k];});
  })?a:merged;
}
function obAbsorbedSignOut(owner,s){
  if(!owner)return;
  const list=obAbsorbedMerge(s&&s._historyOwner===owner?s.obAbsorbedPending:[],[],owner);if(!list)return;
  try{
    if(list.length){
      const pending=list.map(function(p){
        const keep=s&&s._historyOwner===owner&&(s.expenses||[]).find(function(e){return e.id===p.keepId&&obAbsorptionKey(e)===p.keepKey;});
        const ref=keep&&keep.obPendingRef?obAbsorptionKey(Object.assign({},keep,{extId:keep.obPendingRef})):p.keepRefKey;
        const id={owner:owner,id:p.id,key:p.key,keepId:p.keepId,keepKey:p.keepKey,idsOnly:true};if(ref)id.keepRefKey=ref;return id;
      });
      const key=obAbsorbedIdsKey(owner),body=JSON.stringify({owner:owner,pending:pending});
      localStorage.setItem(key,body);if(localStorage.getItem(key)!==body)throw new Error("ob_absorbed_readback");
    }
    localStorage.removeItem(obAbsorbedStorageKey(owner));
  }catch(e){obAbsorbedWarn("persist",owner);}
}
function obAbsorbedIdsAck(owner,p){
  const list=obAbsorbedDisk(owner,undefined,true);if(!list)return false;
  const next=list.filter(function(q){return q.id!==p.id||q.key!==p.key;});if(next.length===list.length)return true;
  try{
    const key=obAbsorbedIdsKey(owner),body=JSON.stringify({owner:owner,pending:next});
    if(next.length)localStorage.setItem(key,body);else localStorage.removeItem(key);
    if(localStorage.getItem(key)===(next.length?body:null))return true;
  }catch(e){}
  obAbsorbedWarn("persist",owner);return false;
}
function obAbsorbedPersist(owner,list){
  if(!owner||!Array.isArray(list)||list.length>OB_ABSORBED_MAX||list.some(function(p){return !obAbsorbedValid(p,owner);}))return false;
  try{
    const key=obAbsorbedStorageKey(owner),body=JSON.stringify({owner:owner,pending:list});
    localStorage.setItem(key,body);if(localStorage.getItem(key)===body)return true;
  }catch(e){}
  obAbsorbedWarn("persist",owner);return false;
}
function obAbsorbedRestore(s,key){
  const owner=s&&s._historyOwner;if(!owner)return s;
  const list=obAbsorbedMerge(s.obAbsorbedPending,[],owner,key);
  return list?Object.assign({},s,{obAbsorbedPending:list}):s;
}
function obAbsorbedEnqueue(s,e,keep){
  const owner=s&&s._historyOwner;
  const p={owner:owner,id:e.id,key:obAbsorptionKey(e),keepId:keep.id,keepKey:obAbsorptionKey(keep),amount:e.amount,merchant:e.merchant||""};
  if(!obAbsorbedValid(p,owner)){obAbsorbedWarn("owner",owner);return null;}
  const list=obAbsorbedJoin(s.obAbsorbedPending,[p],owner);
  if(!list){obAbsorbedWarn("full",owner);return null;}
  return obAbsorbedPersist(owner,list)?list:null;
}
function obAbsorbedCandidate(p,row,alias){
  if(!row||!isExpenseUuid(row.id)||row.id===p.keepId||typeof row.source!=="string"||typeof row.fecha!=="string"||typeof row.comercio!=="string")return false;
  const e=expenseFromRow(row),key=obAbsorptionKey(e);
  if(e.obPending||e.amount!==p.amount||e.merchant!==p.merchant||!key||!obAbsorptionMatches(e,{[p.key]:1})||obAbsorptionMatches(e,{[p.keepKey]:1}))return false;
  // Sin UUID compartido, una cuenta ausente ya no acredita una coincidencia destructiva.
  return !alias||!!p.key.split("|")[4]&&!!e.obAcc&&key===p.key;
}
// No encontrar un candidato borrable no prueba ausencia: un alias editado/legacy es incertidumbre.
function obAbsorbedPossible(p,row){
  if(!row||!row.id||typeof row.source!=="string")return true;
  const e=expenseFromRow(row),key=obAbsorptionKey(e);
  if(key)return obAbsorptionMatches(e,{[p.key]:1});
  return esFilaDeBanco(e)&&encodeURIComponent(expenseBankOf(e)||"")===p.key.split("|")[1]
    &&String(e.date||"").slice(0,10)===p.key.split("|")[5]&&e.amount===p.amount&&e.merchant===p.merchant;
}
async function obAbsorbedRetry(getState,getOwner,apply,offset){
  const owner=getOwner(),s=getState();
  if(!owner||!s||s._historyOwner!==owner||mcSandbox()||!cloud.enabled())return offset||0;
  if(obAbsorbedRuns.has(owner))return obAbsorbedRuns.get(owner);
  const list=obAbsorbedMerge(s.obAbsorbedPending,[],owner);if(!list)return offset||0;
  // Con la misma cola no hay estado nuevo: esto corre en cada vuelta a primer plano y reescribía la cartera.
  apply(function(prev){return getOwner()===owner&&prev._historyOwner===owner&&prev.obAbsorbedPending!==list?Object.assign({},prev,{obAbsorbedPending:list}):prev;});
  const start=(offset||0)%Math.max(1,list.length);
  const batch=list.slice(start).concat(list.slice(0,start)).slice(0,4);
  const run=(async function(){
    for(const p of batch){
      if(getOwner()!==owner)break;
      if(!await cloud.settleObAbsorbed(p,getOwner)||getOwner()!==owner)continue;
      apply(function(prev){
        if(getOwner()!==owner||prev._historyOwner!==owner)return prev;
        const before=prev.obAbsorbedPending||[],next=before.filter(function(q){return q.id!==p.id||q.key!==p.key;});
        if(next.length===before.length)return prev;
        const confirmed=obConfirmedAck(prev,p,owner);if(!confirmed)return prev;
        if(!obAbsorbedPersist(owner,next))return Object.assign({},prev,{obAbsorbedConfirmed:confirmed});
        if(!obAbsorbedIdsAck(owner,p))return Object.assign({},prev,{obAbsorbedConfirmed:confirmed});
        const state=Object.assign({},prev,{obAbsorbedPending:next,obAbsorbedConfirmed:confirmed});
        if(!next.length){obAbsorbedClearNotice(owner);delete state.obAbsorbedIssue;}
        return state;
      });
    }
    return (start+batch.length)%Math.max(1,list.length);
  })();
  obAbsorbedRuns.set(owner,run);
  try{return await run;}finally{obAbsorbedRuns.delete(owner);}
}
function _errCloudMsg(err){
  return mcLogCode(err);
}
function subirGasto(e, donde, owner){
  if(!cloud.enabled()) return Promise.resolve();
  return cloud.addExpense(e, owner).then(function(nueva){
    if(nueva===null)return; // denegado por confirmación: no es un duplicado que haya que retocar
    /* El alta ignora duplicados: si la fila ya estaba en la nube sin la marca de recibo (otro
       móvil la importó antes), allí seguiría como una compra y el widget contaría lo que la app
       no cuenta. Solo entonces se le pone; la que acaba de entrar ya la lleva (la primera
       sincronización hacía una escritura de más por cada cargo). */
    if(e && e.reciboId && !nueva) return cloud.setExpenseRecibo(e);
  }).catch(function(err){
    cloud.logEvent("error","addExpense "+(donde||"?")+": "+keyOfExpense(e), _errCloudMsg(err));
  });
}
/* La primera subida del histórico (nada en la nube: móvil nuevo o cuenta recién creada) iba fila a
   fila: 20.000 gastos eran 20.000 peticiones, cada una con su sesión. Ahora va en lotes por
   `addExpensesBatch`, el mismo alta idempotente (ignoreDuplicates sobre la terna) que ya usa el
   importador del histórico, uno detrás de otro para no saturar la conexión del móvil. Los cargos de
   recibo siguen sueltos por `subirGasto`: son los únicos que, si la fila ya estaba, tienen que
   ponerle la marca (`setExpenseRecibo`).
   Un lote que falla por el SERVIDOR se repite fila a fila: el upsert es una sola sentencia y una fila
   mala (el `23505` de una edición cuya fila vieja sigue en la nube) tumbaba las 500, en cada pull
   (rev. de la ronda E1: 700 de 1.199 subidos). Esas ya las aparta antes `versionesDeGasto`.
   Sin red no: 500 peticiones fallando no ganan nada; se apunta una vez y lo reintenta el pull. */
const GASTOS_POR_LOTE=500;
function subirGastosEnLotes(list, donde){
  if(!cloud.enabled()) return Promise.resolve();
  const sueltos=[], lote=[];
  (list||[]).forEach(function(e){ if(e) (e.reciboId||!cloud.addExpensesBatch ? sueltos : lote).push(e); });
  // Uno solo no gana nada con el lote y `subirGasto` es el camino de siempre.
  if(lote.length===1) sueltos.push(lote.pop());
  const ps=sueltos.map(function(e){ return subirGasto(e, donde); });
  let cadena=Promise.resolve();
  for(let i=0;i<lote.length;i+=GASTOS_POR_LOTE){
    const trozo=lote.slice(i,i+GASTOS_POR_LOTE);
    cadena=cadena.then(function(){ return cloud.addExpensesBatch(trozo); }).then(null, function(err){
      // «addExpense <origen>:» para que Actividad lo clasifique con su código y su origen.
      if(renameFalloDeRed(err)){ cloud.logEvent("error","addExpense "+(donde||"?")+": lote de "+trozo.length, _errCloudMsg(err)); return; }
      return Promise.all(trozo.map(function(e){ return subirGasto(e, donde); }));
    });
  }
  return Promise.all(ps.concat([cadena]));
}
// → true si la nube lo borró (o no hay nube); false si falló: quien encadena un alta lo mira.
function borrarGastoNube(e, donde){
  if(!cloud.enabled()) return Promise.resolve(true);
  return cloud.deleteExpense(e, e.owner).then(function(r){ return !e.lapida||r!==null; }, function(err){
    cloud.logEvent("error","deleteExpense "+(donde||"?")+": "+keyOfExpense(e), _errCloudMsg(err));
    return false;
  });
}

/* BORRADOS QUE LA NUBE AÚN NO HA CONFIRMADO (14/12/2026). Sin red, el borrado se intentaba una vez y la
   fila se quedaba en la tabla para siempre: la lápida la esconde en los móviles, pero el widget y el
   servidor la seguían contando. `borradosPend` es solo de este móvil (`slimForCloud` la quita) y guarda
   lo justo para repetir el DELETE. Cada uno lleva su titular y su lápida: si la lápida ya no está
   (Deshacer, una copia restaurada), ese gasto vive y no se borra. */
const BORRADOS_PEND_MAX=500;
function borradoPendiente(s,e){
  return {owner:(s&&s._historyOwner)||null,lapida:expenseDeletionKey(e),id:e.id,date:e.date,amount:e.amount,merchant:e.merchant};
}
function borradosPendPon(list,nuevos){
  return (list||[]).filter(function(b){ return !nuevos.some(function(n){ return n.id===b.id&&n.lapida===b.lapida; }); }).concat(nuevos).slice(-BORRADOS_PEND_MAX);
}
// Sin cambios devuelve la MISMA lista: no es motivo para reescribir el estado.
function borradosPendQuita(list,fuera){
  const out=(list||[]).filter(function(b){ return !fuera.some(function(n){ return n.id===b.id&&n.lapida===b.lapida; }); });
  return out.length===(list||[]).length?list:out;
}
// Los que toca repetir ahora: de este titular y con su lápida puesta.
function borradosPorSubir(s){
  const lapidas=new Set((s&&s.deleted)||[]);
  return ((s&&s.borradosPend)||[]).filter(function(b){ return b&&(b.owner||null)===(s._historyOwner||null)&&lapidas.has(b.lapida); });
}
/* Borra en la nube y, con su acuse, lo saca de la cola. → promesa, para que Deshacer la espere. Fuera del
   componente, como `cuotaEnVuelo`: las pruebas recortan `delExpense`/`undoLastDelete` del monolito y un
   cierre del componente se quedaba fuera del trozo (ReferenceError en cinco suites). */
const borradoEnVuelo={};
function subirBorrado(b, set){
  const k=b.lapida+"|"+b.id;
  if(borradoEnVuelo[k]) return borradoEnVuelo[k];
  const p=borrarGastoNube(b,"gastos-borrar").then(function(ok){
    delete borradoEnVuelo[k];
    if(ok) set(function(s){ const l=borradosPendQuita(s.borradosPend,[b]); return l===s.borradosPend?s:Object.assign({},s,{borradosPend:l}); });
  });
  return borradoEnVuelo[k]=p;
}

/* UNA SUBIDA POR ACCIÓN (14/12/2026). Lo que sube un `set()` se sabe dentro de su updater, y React puede
   ejecutarlo dos veces: con el móvil cargado, la cuota y la meta salían dos veces hacia la nube. Se crea una
   por acción, fuera del updater, y se le pasa lo que sale en cada pasada (null, nada): manda lo último, una
   vez. Solo repite si una pasada posterior al envío da otra cosa; si no, la nube se quedaría con lo viejo. */
function unaSubida(sube){
  let v, t=0, ya;
  return function(x){
    v=x;
    if(!t) t=setTimeout(function(){
      t=0; const k=JSON.stringify(v);
      if(v==null||k===ya) return;
      ya=k; sube(v);
    },0);
  };
}

/* ---------- Blindaje del banco de pruebas ----------
   Mientras estás en modo pruebas, TODA operación que ESCRIBA en la nube se anula. Es la garantía
   que hace que el modo pruebas sirva para algo: puedes romper lo que quieras y no llega nada a
   Supabase, así que ni tu padre ni tu pareja ven un solo cambio.

   Se hace envolviendo `cloud` por fuera (no método a método) para que no se pueda escapar ninguna
   por despiste. Las LECTURAS (pullState, bankSync, prices…) siguen funcionando: probar con datos
   de verdad es justo la gracia. `bankConnect` y compañía también se cortan: mandan al banco a
   autorizar de verdad, y eso sí toca producción.

   Si añades un método a `cloud` que ESCRIBA algo, añádelo a esta lista. */
const CLOUD_WRITES=[
  "setIncomeOwnTransfer",
  "decideOwnTransfer",
  "pushState","addExpense","addExpensesBatch","setExpenseBank","setExpenseDup","setExpenseNoCard","setExpenseNote","renameExpense","updateExpense","setExpenseCat","confirmExpenseWithdrawal","confirmTrMonthlyInvestment","setExpenseDeuda","setExpenseRecibo","setExpenseMeta","deleteExpense","deleteExpensesByIds","settleObAbsorbed",
  "backupState","bankConnect","bankConfirm","bankDisconnect","myinvestorConnect","myinvestorStore",
  "myinvestorDisconnect","brokerConnect","brokerDisconnect","setIngestToken","clearIngestToken","logEvent","logSesion","logUso","logPerf","feedback","betaReport","aviso",
  "deleteAccount","createHousehold","joinHousehold","publishHouseholdSnapshot","leaveHousehold",
  "regenHouseholdCode","kickHouseholdMember",
  "createDataInvite","joinDataShare","leaveDataShare","kickDataMember",
];

/* Lecturas que METEN DATOS en la cartera. Solo se cortan en MODO INICIAL (mcSandboxVacio), nunca
   en el banco de pruebas normal. Sin esto, la cartera vacía dura lo que tarda el primer pull.
   `prices` y las de sesión se quedan fuera a propósito: no traen movimientos
   ni saldos, y cortarlas haría que la app pareciera rota en vez de recién instalada. */
/* Las de la PERSONA y no de la cartera: siguen aunque no se sepa de quién son los datos. Unirse
   tiene que poder ir justo cuando no se sabe, y la telemetría o Hogar no escriben en la cartera. */
const CLOUD_WRITES_IDENTIDAD=["setIngestToken","clearIngestToken","logEvent","logUso","logPerf","feedback","betaReport","aviso",
  "deleteAccount","createHousehold","joinHousehold","publishHouseholdSnapshot","leaveHousehold","regenHouseholdCode",
  "kickHouseholdMember","createDataInvite","joinDataShare","leaveDataShare","kickDataMember"];
const CLOUD_READS_QUE_LLENAN=[
  "pullState","pullExpenses","bankSync","bankSyncHistory","bankLinks","bankAspsps",
  "myinvestorSync","myinvestorStatus","brokerSync","brokerLinks","listBackupDays","getBackup","fetchHouseholdBundle",
];
(function(){
  CLOUD_WRITES.forEach(function(name){
    const real=cloud[name];
    if(typeof real!=="function") return;   // método renombrado: mejor enterarse en los tests que fallar mudo
    cloud[name]=function(){
      if(mcSandbox()||mcSandboxTransition()) return Promise.resolve(null);   // también entre confirmar y el arranque destino
      return real.apply(cloud, arguments);
    };
  });
  CLOUD_READS_QUE_LLENAN.forEach(function(name){
    const real=cloud[name];
    if(typeof real!=="function") return;   // método renombrado: mejor enterarse en los tests que fallar mudo
    cloud[name]=function(){
      // Solo el MODO INICIAL. El banco de pruebas normal sigue leyendo de la nube, como debe.
      if(mcSandboxVacio()) return Promise.resolve(name==="pullExpenses" ? [] : null);
      return real.apply(cloud, arguments);
    };
  });
})();

// Dueño de los datos sin saber (p2c, medio 1): las escrituras de la cartera son un no-op como en
// pruebas, que los llamantes ya conocen. Envoltorio aparte del de pruebas: cada uno con su motivo.
(function(){
  CLOUD_WRITES.forEach(function(name){
    const real=cloud[name];
    if(typeof real!=="function"||CLOUD_WRITES_IDENTIDAD.indexOf(name)>=0) return;
    cloud[name]=function(){ return mcDatosSinSaber?Promise.resolve(null):real.apply(cloud, arguments); };
  });
})();

// Lo que contesta la nube repinta la app entera: con la ardilla de la carga en el aire, espera a que se pose. También
// el acuse de lo subido, que llega algo más de un segundo después de lo bajado, y la lista de bancos, que lee Ajustes.
// Y si falla, también: el aviso de que no hay conexión repinta igual.
// A que él pare de deslizar solo espera lo bajado, que al llegar mira de quién es. Los bancos no: quien los pidió
// puede haberse cerrado, y con otra cuenta dentro le cambiaría si tiene banco (Chatin, 25/12/2026).
(function(){
  const alVuelo={pushState:1,bankLinks:1};
  ["pullState","pullExpenses","pushState","bankLinks"].forEach(function(name){
    const real=cloud[name];
    if(typeof real!=="function") return;
    cloud[name]=function(){ return Promise.resolve(real.apply(cloud, arguments)).then(v=>mcEnTierra(v,alVuelo[name]),function(e){
      return Promise.resolve(mcEnTierra(0,alVuelo[name])).then(function(){ throw e; });
    }); };
  });
})();

/* LA CUOTA DE DEUDA VIAJA EN `source` COMO `ob:<ent>~deuda.<debtId>` (4.21.0).
   Sin migración, igual que el banco y el `#dup`. ⚠ `~` y NO `#`: el servidor desplegado hace
   `split("#")[0]`, así que `ob:sabadell#deuda.x` lo leería como Sabadell y SUMARÍA la cuota al
   widget. Con `~` cualquier servidor sin esta regla —y cualquier app vieja de la familia— lee un
   banco raro («sabadell~deuda.x») que no está en la lista de gasto diario y la deja fuera: el
   lado seguro. Espejo en `_shared/presupuesto.ts` (`esCuotaDeDeuda`). */
/* `~mano` detrás = la marcó él a mano («Es la cuota de…»), no el motor. Solo esa paga la cuota
   aunque el banco cobre otro importe (`debtPaymentState`, beta 4.26.200). Un lector viejo ignora el
   tramo (`partirEntDeuda` solo mira los que conoce) y el servidor busca `~deuda.` en cualquier
   sitio del banco: los dos leen la cuota igual que antes y no inventan nada. */
function deudaSufijo(debtId, aMano){
  const id=String(debtId||"").replace(/[^A-Za-z0-9_-]/g,"");
  return id ? "~deuda."+id+(aMano?"~mano":"") : "";
}
/* EL CARGO DE UN RECIBO VIAJA COMO `ob:<ent>~recibo.<id>` (decisión suya del 12/10/2026: «yo
   solo quiero que salga todo en gastos»). El adeudo que casa con un recibo del Plan ya no se
   tira: entra en la lista, pero el recibo ya resta por su lado, así que la fila no puede mover
   ninguna cifra. Mismo truco y mismo motivo que la cuota: una app vieja de la familia o el
   servidor del widget leen un banco raro («sabadell~recibo.x») y la dejan fuera sin saber nada
   de esto. Vale también para `ob-hist:`, que es por donde entra desde «Importar histórico». */
function reciboSufijo(reciboId){
  const id=String(reciboId||"").replace(/[^A-Za-z0-9_-]/g,"");
  return id ? "~recibo."+id : "";
}
/* LA APORTACIÓN A UNA META VIAJA COMO `ob:<ent>~meta.<goalId>` (decisión suya del 24/10/2026: «es
   aportación a la meta X»). Es la tercera marca y la más débil: solo se escribe si la fila no es
   ya cuota ni recibo (una marca por gasto). Con `~` por lo mismo que las otras dos, pero aquí el
   lado seguro es otro: una app vieja de la familia (`partirEntDeuda` ignora tramos que no conoce)
   y el servidor sin desplegar (`bancoDeSource` corta en `~`) leen el banco limpio y la cuentan
   como un gasto normal, los dos igual. Ninguno la saca del saldo, que es lo que importa: el dinero
   salió de la cuenta. Espejo en `_shared/presupuesto.ts` (`esAportacionAMeta`). */
function metaSufijo(goalId){
  const id=String(goalId||"").replace(/[^A-Za-z0-9_-]/g,"");
  return id ? "~meta."+id : "";
}
/* Parte el tramo de banco de un `source` OB: «sabadell~deuda.x» → {ent:"sabadell", debtId:"x"};
   «sabadell~recibo.y» → {ent:"sabadell", reciboId:"y"}. Las marcas se leen en cualquier orden:
   una app anterior que marca como cuota una fila de recibo sube «sabadell~recibo.y~deuda.x» (para
   ella el banco ES «sabadell~recibo.y»). Si vienen las dos GANA LA DEUDA, igual que al subir
   (`expenseSourceForCloud`) y en local (`marcarCuotaAMano`): es lo que la persona dijo a mano. */
function partirEntDeuda(tramo){
  const partes=String(tramo||"").split("~");
  let debtId=null, reciboId=null, goalId=null, aMano=false;
  partes.slice(1).forEach(function(p){
    if(p==="mano") aMano=true;
    else if(p.indexOf("deuda.")===0) debtId=p.slice(6)||null;
    else if(p.indexOf("recibo.")===0) reciboId=p.slice(7)||null;
    else if(p.indexOf("meta.")===0) goalId=p.slice(5)||null;
  });
  // La meta solo vale sola: con cuota o recibo, la fila ya es de ellos (una marca por gasto).
  return { ent:partes[0]||null, debtId:debtId, debtManual:!!(debtId&&aMano), reciboId:debtId?null:reciboId, goalId:(debtId||reciboId)?null:goalId };
}
/* Tramos de un `source` OB tras el banco: «ob:tr#dup#n3» → ["dup","n3"]. El ordinal es el tramo
   `n<k>`; `dup` sigue siendo la marca de posible repetido. Espejo en `presupuesto.ts`. */
function ordinalSufijoCloud(e){
  const n=obOrdinalOf(e);
  return n>1 ? "#n"+n : "";
}
function ordinalDeTramos(tramos){
  for(let i=0;i<(tramos||[]).length;i++){
    const m=/^n(\d{1,6})$/.exec(String(tramos[i]||""));
    if(m){ const n=parseInt(m[1],10); if(n>1) return n; }
  }
  return 1;
}
/* La referencia debe sobrevivir al pull: sin ella, una lectura parcial no distingue un
   cargo nuevo de una ranura ya ocupada. Los lectores anteriores ignoran este tramo. */
function bankRefSufijoCloud(e){ return e&&e.extId ? "#ref"+encodeURIComponent(String(e.extId))+(e.obPendingRef?"#prevref"+encodeURIComponent(String(e.obPendingRef)):"")+(e.obPending?"#pdng":"") : ""; }
function bankRefDeSource(raw,tag){
  const m=(tag==="acc"?/#acc([^#]*)/:tag==="prevref"?/#prevref([^#]*)/:/#ref([^#]*)/).exec(raw); if(!m)return undefined;
  try{return decodeURIComponent(m[1])||undefined;}catch(_){return undefined;}
}
/* Codifica el banco en `source` de la tabla (sin migración SQL): ob:caixa, ob-hist:sabadell,
   macrodroid (= Trade Republic). Así el filtro por banco sobrevive a reinstalaciones. */
function nativeEventFromSource(raw){
  if(String(raw||"").indexOf("native:trade_republic#")!==0) return undefined;
  const m=/#e([^#]+)(?:#|$)/.exec(String(raw));
  try{return m?decodeURIComponent(m[1]):undefined;}catch(_){return undefined;}
}
function expenseSourceForCloud(e){
  const ent=e&&e.ent; const s=(e&&e.source)||"manual";
  // El prefijo propio conserva identidad y hora original sin convertir el aviso en banco.
  if(e&&e.nativeTwin&&e.ingestEventId) return "native:trade_republic#e"+encodeURIComponent(e.ingestEventId)+"#t"+(e.ingestOriginalTime||Date.parse(e.date))+((e&&e.possibleDup)?"#dup":"")+"#n"+obOrdinalOf(e);
  // POSIBLE REPETIDO PENDIENTE (B09-D, 2026-09-08): la decisión tiene que VIAJAR. Hasta hoy
  // `possibleDup` solo existía en el móvil: la app lo excluía del total del mes y el servidor
  // —que solo lee fecha/importe/comercio/cat/source— lo sumaba. De ahí que el widget dijera más
  // que Inicio. Se codifica dentro de `source`, igual que el banco: cero migración en el
  // Supabase compartido y viaja por OTA.
  //
  // POR QUÉ SUFIJO `#dup` Y NO UN PREFIJO `ob-dup:` (voto de Codex, y tiene razón): un prefijo
  // nuevo es una cara desconocida para el servidor VIEJO, que lo leería como «sin banco» → «a
  // mano» → CUENTA. Un gasto de un banco que hoy queda fuera del presupuesto empezaría a sumar
  // en cuanto saliera el OTA, aunque el ingest no se hubiera desplegado. Con el sufijo, el
  // servidor viejo ve el banco "trade_republic#dup", no lo encuentra en la lista de bancos de
  // gasto diario y lo EXCLUYE: exactamente lo que queremos. El fallo degrada al lado seguro y
  // el arreglo no depende de desplegar el Supabase compartido.
  //
  // Lo que NO viaja es `possibleDupOf` (el gemelo): tras reinstalar, «es el mismo» sigue
  // borrando la fila OB pero ya no puede traspasarle el extId al gemelo.
  //
  // EL ORDINAL VIAJA COMO `#n2`, SIEMPRE EL ÚLTIMO TRAMO (12/10/2026). Un lector antiguo —móvil o
  // servidor— hace `split("#")`: lee el banco en [0] y mira si [1] es «dup». Un tramo más al
  // final no le cambia nada: ve el banco limpio y la marca de repetido donde siempre. Con `~`
  // dentro del banco (como la cuota) ese móvil leería un banco raro y sacaría la fila del
  // presupuesto; con `#` detrás la lee como hoy. Ver `obOrdinalOf`.
  // Orden: ob:<ent>[~deuda.<id>[~mano] | ~recibo.<id> | ~meta.<id>][#dup][#ref<id>][#prevref<id>][#pdng][#acc<cuenta>][#ownno][#n<k>].
  // La cuenta debe sobrevivir al pull para no ensanchar la lápida al reinstalar u otro móvil.
  const acc=(e&&e.obAcc?"#acc"+encodeURIComponent(String(e.obAcc)):"")+(e&&e.ownTransferRejected?"#ownno":"");
  if(ent&&(s==="ob"||String(s).indexOf("ob:")===0)) return "ob:"+ent+(deudaSufijo(e&&e.debtId,e&&e.debtManual)||reciboSufijo(e&&e.reciboId)||metaSufijo(e&&e.goalId))+((e&&e.possibleDup)?"#dup":"")+bankRefSufijoCloud(e)+acc+ordinalSufijoCloud(e);
  if(ent&&(s==="ob-hist"||String(s).indexOf("ob-hist:")===0)) return "ob-hist:"+ent+(reciboSufijo(e&&e.reciboId)||metaSufijo(e&&e.goalId))+((e&&e.possibleDup)?"#dup":"")+bankRefSufijoCloud(e)+acc+ordinalSufijoCloud(e);
  // Un alias TR/Wallet pendiente usa temporalmente el encoding OB que entienden también las OTA
  // anteriores; al resolver «son distintos» vuelve a su origen real `macrodroid`.
  if(s==="macrodroid"||s==="tr") return (e&&e.possibleDup)||obOrdinalOf(e)>1
    ? "ob:trade_republic"+((e&&e.possibleDup)?"#dup":"")+ordinalSufijoCloud(e) : "macrodroid";
  if(s==="supabase") return "manual";
  // Manual CON banco elegido (2026-07-18): mismo truco que ob: — el banco viaja en source
  // y sobrevive a reinstalaciones sin migración SQL.
  if(ent&&(s==="manual"||String(s).indexOf("manual:")===0)) return "manual:"+ent;
  return s||"manual";
}
/* ---------- Token aleatorio de VERDAD (256 bits) ----------
   Lo usa el token de ingest, que es lo ÚNICO que protege la función que apunta gastos en tu
   cuenta: quien lo adivine puede meterte movimientos falsos. Antes se generaba con
   `crypto.randomUUID()` (bien) pero, si no existía, caía a `Date.now()+Math.random()` — que es
   PREDECIBLE: Math.random no es criptográfico y el instante se puede acotar. Encima se le pegaba
   otro `Math.random()` que no añadía entropía real, solo daba sensación de token largo.

   Ahora: 32 bytes de crypto.getRandomValues en hexadecimal. Si el navegador no tiene un generador
   seguro devolvemos null y la función que llama AVISA en vez de generar un token flojo — más vale
   no activar la captura automática que activarla con un token adivinable (2026-07-24). */
/* Lo que se le pasa al lector nativo. El token va en la URL porque es el único contrato que
   entienden las APK instaladas (`setIngestUrl({url})`); el nativo lo separa y lo manda en la
   cabecera `x-ingest-token`, así que por la red no viaja en la URL. */
function mcIngestUrl(tok){ return CONFIG.SUPABASE_URL+"/functions/v1/ingest?token="+encodeURIComponent(tok); }
function mcRandomToken(){
  try{
    const c=window.crypto||window.msCrypto;
    if(c&&c.getRandomValues){
      const b=new Uint8Array(32); c.getRandomValues(b);
      let s=""; for(let i=0;i<b.length;i++) s+=("0"+b[i].toString(16)).slice(-2);
      return s;
    }
    if(c&&c.randomUUID) return String(c.randomUUID()).replace(/-/g,"");
  }catch(e){}
  return null;
}
/* UUID de fila de gasto (2026-09-07). La tabla `expenses.id` es uuid PK; el id corto de
   `uid()` no casaba con la nube y las escrituras iban por fecha|importe|comercio (tocaban
   gemelos). Nuevos gastos nacen con uuid; los viejos (8 chars) siguen el fallback por atributos. */
function isExpenseUuid(id){
  return typeof id==="string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}
function mcExpenseId(){
  try{
    const c=typeof window!=="undefined"?(window.crypto||window.msCrypto):null;
    if(c&&c.randomUUID) return c.randomUUID();
    if(c&&c.getRandomValues){
      const b=new Uint8Array(16); c.getRandomValues(b);
      b[6]=(b[6]&0x0f)|0x40; b[8]=(b[8]&0x3f)|0x80;
      const h=[]; for(let i=0;i<16;i++) h.push(("0"+b[i].toString(16)).slice(-2));
      return h[0]+h[1]+h[2]+h[3]+"-"+h[4]+h[5]+"-"+h[6]+h[7]+"-"+h[8]+h[9]+"-"+h[10]+h[11]+h[12]+h[13]+h[14]+h[15];
    }
  }catch(e){}
  // Sin crypto (tests Node): mismo fallback que createHousehold — isExpenseUuid lo acepta.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(ch){
    const r=Math.random()*16|0; return (ch==="x"?r:(r&0x3|0x8)).toString(16);
  });
}
/* Clave de escritura en la tabla: uuid si lo hay; si no, atributos (gastos viejos del móvil).
   Sin fecha o importe NO se escribe: un .eq solo por user_id borraría (o tocaría) TODOS los
   gastos del usuario — agujero viejo que el botón «es el mismo» pisa a diario (2026-09-07). */
function expenseCloudKeys(e){
  if(isExpenseUuid(e&&e.id)) return {by:"id", id:e.id};
  const fecha=e&&e.date;
  const importe=e&&e.amount;
  if(fecha==null || fecha==="" || importe==null || importe==="") return {by:"abort"};
  return {by:"attrs", fecha:fecha, importe:importe, comercio:(e&&e.merchant)||""};
}
function expenseCloudEq(q, userId, e){
  const k=expenseCloudKeys(e);
  // Abort silencioso: el llamante hace `const {error}=await …` y no revienta; cero queries.
  if(k.by==="abort") return { data:null, error:null };
  q=q.eq("user_id", userId);
  if(k.by==="id") return q.eq("id", k.id);
  return q.eq("fecha",k.fecha).eq("importe",k.importe).eq("comercio",k.comercio);
}

/* ---------- Lápidas de gastos borrados ----------
   `state.deleted` guarda claves de `keyOfExpense` para que el siguiente pull no resucite un
   gasto borrado. Manuales llevan id en la clave (Paso 0); las lápidas viejas sin id siguen
   casando vía `expenseIsTombstoned`. Tope 500 (2026-07-24). */
const DELETED_MAX=500;
function pushDeleted(list, key){
  const out=(list||[]).concat([key]);
  return out.length>DELETED_MAX ? out.slice(out.length-DELETED_MAX) : out;
}
/* ENTRE MÓVILES, LAS LÁPIDAS SE UNEN, NO SE PISAN (13/10/2026). `deleted` viajaba con el estado
   entero por «último que escribe»: el móvil B, que no había visto borrar un gasto en A, subía su
   lista sin esa lápida y el gasto volvía (o el banco lo metía otra vez). Una lápida es un hecho
   que vio un móvil; el otro no puede desmentirla por no tenerla.
   Pero unir a secas haría IRREVERSIBLE el «Deshacer» de un borrado: la lápida que A ya quitó
   seguiría en B, y B se la devolvería a A. Por eso cada lápida que se pone o se levanta deja
   apuntado CUÁNDO en `deletedAt` (las 200 decisiones más recientes; las anteriores quedan sin
   hora), y al unir gana, clave a clave, lo último que se dijo — la regla de los vetos de recibo
   (`reciboNoUnion`). Sin hora en ningún lado, o con la misma, se suman.
   UNA HORA FRENTE A NINGUNA: una lápida sin hora la puso un móvil con una versión anterior (las
   de esta versión nacen con ella, y la copia que otro móvil baja de la nube la arrastra). Gana
   a un «Deshacer» de aquí solo si el estado que la trae se guardó DESPUÉS de ese «Deshacer»: es
   un borrado posterior. Si no, gana el «Deshacer». Límite: un «Deshacer» hecho en un móvil con
   versión anterior no apunta hora y lo pisa la lápida con hora de los demás. */
const DELETED_AT_MAX=200;
/* Lo último que se dijo de cada clave, entre dos listas con sus horas. → {lista, at}.
   `sa`/`sb` (cuándo se guardó cada estado) solo los pasan las lápidas: ver arriba. */
function unionPorHora(na, ta, nb, tb, sa, sb){
  na=na||[]; nb=nb||[]; ta=ta||{}; tb=tb||{};
  const enA={}, enB={}, at={}, lista=[], vistas={};
  na.forEach(function(k){ enA[k]=1; }); nb.forEach(function(k){ enB[k]=1; });
  const mira=function(k){
    if(vistas[k]) return;
    vistas[k]=1;
    let a=ta[k]||0, b=tb[k]||0;
    if(a||b) at[k]=Math.max(a,b);
    if(a && !b && enB[k] && !enA[k]) b=sb||0;
    else if(b && !a && enA[k] && !enB[k]) a=sa||0;
    if(a===b ? enA[k]||enB[k] : (a>b?enA:enB)[k]) lista.push(k);
  };
  na.concat(nb,Object.keys(ta),Object.keys(tb)).forEach(mira);
  return { lista:lista, at:at };
}
/* Topes. De las horas se quedan las 200 más recientes. De las lápidas, 500: las que llevan hora
   no se caen nunca (son las últimas decisiones, entre ellas la recién puesta) y de las demás se
   cae lo de delante — lo que solo traía la nube y lo más antiguo de este móvil. */
function lapidasTope(deleted, at){
  const claves=Object.keys(at);
  if(claves.length>DELETED_AT_MAX) claves.sort(function(a,b){ return at[b]-at[a]; }).slice(DELETED_AT_MAX).forEach(function(k){ delete at[k]; });
  let sobran=deleted.length-DELETED_MAX;
  const out={ deleted:sobran>0 ? deleted.filter(function(k){ return at[k] || sobran--<=0; }) : deleted };
  if(Object.keys(at).length) out.deletedAt=at;
  return out;
}
/* Pone la lápida de `key` con su hora, siempre posterior a la que constara: con el reloj de este
   móvil atrasado perdería contra un «Deshacer» del otro. → {deleted, deletedAt} para el estado. */
function lapidaPon(s, key, ahora){
  const at=Object.assign({}, s&&s.deletedAt);
  at[key]=Math.max(ahora||horaSella(), (at[key]||0)+1);
  return lapidasTope(pushDeleted(s&&s.deleted, key), at);
}
/* Levanta la lápida de `key` («Deshacer», o editar un gasto hasta dejarlo como uno que ya se
   había retirado) y apunta cuándo. Todas las copias: `pushDeleted` nunca miró si ya estaba.
   → {deleted, deletedAt} */
function lapidaLevanta(s, key, ahora){
  const at=Object.assign({}, s&&s.deletedAt);
  at[key]=Math.max(ahora||horaSella(), (at[key]||0)+1);
  return lapidasTope(((s&&s.deleted)||[]).filter(function(k){ return k!==key; }), at);
}
/* La corrección (importe o día) con la hora en que se hace, que es la misma de la lápida de su clave vieja. Viaja con
   el gasto porque la lápida se une con la del otro móvil y la corrección puede subir horas después. */
function gastoCorregido(s, orig, upd){
  if(upd.amount===orig.amount&&upd.date===orig.date) return upd;
  const k=expenseDeletionKey(orig);
  return Object.assign({},upd,{corregidoAt:Math.max(horaSella(true), (((s&&s.deletedAt)||{})[k]||0)+1)});
}
/* LO QUE SE LE PUSO A UN GASTO Y NO LLEGÓ A LA NUBE (25/12/2026): la marca de recibo y la de repetido se suben
   una sola vez. Sin red se quedaban aquí, y solo llegaban si luego se corregía el gasto, porque el alta escribía
   la fila entera. Ahora consta en el móvil qué falta por subir y la corrección lo lleva; lo que no consta pudo
   cambiarlo otro móvil y no se toca. Sin `v`, la nube ya lo tiene. `de` es la cuenta: al borrarla se van las suyas.
   Del recibo se guarda además lo que la nube podía tener al ponerlo (`antes`: lo leído, lo subido desde aquí y lo que
   quedó a medias). Si luego trae otro, lo puso otro móvil después y manda: antes, corregir el importe se lo cambiaba.
   Sin haber leído la nube en esta sesión no consta, y la marca se sube como siempre. */
let _marcaNube=new Map();
function marcaSinSubir(id, campo, v){
  const todas=store.get("mc_marcas")||{}, suya=Object.assign({de:mcMiUid},todas[id]), recibo=campo==="reciboId";
  if(v===undefined){
    if(!(campo in suya)) return;
    if(recibo){ _marcaNube.set(id,suya[campo]); delete suya.antes; }
    delete suya[campo];
  }else{
    if(recibo){
      const leida=_expRowMemo.get(id), antes=(suya.antes||[]).concat(campo in suya?[suya[campo]]:[],leida?[leida.e.reciboId||null]:[],_marcaNube.has(id)?[_marcaNube.get(id)]:[]);
      if(suya.antes||leida||_marcaNube.has(id)) suya.antes=Array.from(new Set(antes));
    }
    suya[campo]=v;
  }
  const out=Object.assign({},todas); delete out[id];
  if(Object.keys(suya).length>1) out[id]=suya;
  Object.keys(out).slice(0,-100).forEach(function(k){ delete out[k]; });   // las 100 últimas
  store.set("mc_marcas",out);
}
// → lo que hay que cambiarle a las marcas de la fila `nube` al subir la corrección `upd`, o null.
function marcasDeEdicion(upd, nube, catPend){
  const p=(store.get("mc_marcas")||{})[upd.id]||{}, out={};
  // Una marca por gasto: si la nube dice que ya es cuota o aportación, el recibo no se escribe (`setExpenseRecibo`).
  if("reciboId" in p&&(upd.reciboId||null)===p.reciboId&&(nube.reciboId||null)!==p.reciboId&&(!p.antes||p.antes.indexOf(nube.reciboId||null)>=0)&&!nube.debtId&&!nube.goalId) out.reciboId=p.reciboId;
  if("possibleDup" in p&&!!upd.possibleDup===p.possibleDup&&!!nube.possibleDup!==p.possibleDup) out.possibleDup=p.possibleDup;
  // Sacarlo de «Deudas» le quita también la cuota, como `setExpenseCat`; si no, la siguiente lectura la devolvía.
  if(catPend&&nube.debtId&&!upd.debtId&&upd.category!=="deudas") out.debtId=out.debtManual=null;
  return Object.keys(out).length?out:null;
}
// La nube ya tiene la nota de `e`: deja de constar pendiente, salvo que mientras tanto se haya escrito otra.
/* `e.nube` es la versión que esa corrección cambió en la nube. Si no era la de aquí (otro móvil la había renombrado o
   corregido), se retira también: sin eso el otro móvil seguía con la suya, y el que baja no adoptaba el día. El
   nombre que tenía allí se queda aquí. */
function notaConfirmada(s, e){
  const suya=function(x){ return x.id===e.id&&x.notePending&&x.noteEditAt===e.noteEditAt; };
  if(e.notePending&&(s.expenses||[]).some(suya)) s=Object.assign({},s,{expenses:s.expenses.map(function(x){ return suya(x)?Object.assign({},x,{notePending:false}):x; })});
  if(!e.nube) return s;
  const otro=function(x){ return x.id===e.id&&x.merchant===e.merchant&&x.merchant!==e.nube.merchant; };
  if((s.expenses||[]).some(otro)) s=Object.assign({},s,{expenses:s.expenses.map(function(x){ return otro(x)?Object.assign({},x,{merchant:e.nube.merchant}):x; })});
  const v=e.nube.vieja, k=expenseDeletionKey(v), igual=Number(v.amount)===Number(e.amount)&&Date.parse(v.date)===Date.parse(e.date);
  // Si aquí ya solo está la vieja, se volvió a ella después. Con las dos (se leyó antes de subir), sobra.
  const esta=function(clave){ return (s.expenses||[]).some(function(x){ return x.id===e.id&&expenseDeletionKey(x)===clave; }); };
  if(igual||(s.deleted||[]).indexOf(k)>=0||(esta(k)&&!esta(expenseDeletionKey(Object.assign({},e,{merchant:e.nube.merchant}))))) return s;
  return Object.assign({},s,lapidaPon(s,k,horaReal(e.corregidoAt)));
}
/* UNA RETIRADA NO VA ANTES DE LO QUE DICE EL MÓVIL (25/12/2026): la versión anterior sella las suyas con su reloj y
   decide comparándolas con la hora de la fila. Puesta en hora de la nube, la de un móvil adelantado 2 min dejaba de
   rescatar la última corrección, y el móvil sin actualizar se quedaba con la primera. Es el mismo instante, dicho
   por el más adelantado de los dos relojes. */
function horaDeRetirar(t){ return Math.max(t,t-relojDesvio()); }
/* EDITAR UN GASTO retira su clave vieja (o el pull lo resucitaría con los datos de antes)… y
   levanta la de la clave NUEVA si constaba (13/10/2026): corregir 10 → 12 y volver a 10 dejaba
   la fila casando con la lápida de la primera edición, y el gasto desaparecía de las cuentas y
   del widget (gastado 0). → {deleted, deletedAt} */
function lapidasAlEditar(s, keyOrig, keyUpd, ahora){
  ahora=horaDeRetirar(ahora||horaSella());
  const pon=lapidaPon(s, keyOrig, ahora);
  return pon.deleted.indexOf(keyUpd)<0 ? pon : lapidaLevanta(Object.assign({}, s, pon), keyUpd, ahora);
}
/* DOS COMPRAS IGUALES CORREGIDAS AL MISMO DÍA O IMPORTE SIGUEN SIENDO DOS (23/12/2026). El día elegido va
   sin hora y el índice único de la tabla no mira banco ni cuenta: la fila vieja ya se había borrado, el alta
   de la corregida chocaba con la otra y se ignoraba, y el gasto faltaba en el otro móvil. Sale el primer
   milisegundo libre. En lo del banco, además, el ordinal siguiente (`obOrd`) cuando la otra ocupa el
   suyo; con la misma referencia es el mismo cargo y se queda como estaba. Un aviso del móvil no lleva
   ordinal (viajaría como apunte del banco): si se funde con la otra, se deja también como estaba. */
function ranuraLibre(list, orig, upd){
  const dia=String(upd.date).slice(0,10), otras=(list||[]).filter(function(e){
    return e&&e.id!==orig.id&&e.amount===upd.amount&&e.merchant===upd.merchant&&String(e.date).slice(0,10)===dia; });
  if(!otras.length) return upd;
  let out=upd;
  if(!isManualExpenseSource(upd.source)){
    const ocupada=function(x){
      const scope=expenseIdentityScopes(otras.concat([x])), k=expenseMergeKey(x,scope), banco=expenseBankOf(x);
      return otras.some(function(e){
        const suyo=expenseBankOf(e);
        return (esFilaDeBanco(e)?!(e.extId&&suyo===banco&&String(e.extId)===String(x.extId)):banco&&suyo&&suyo!==banco)&&expenseMergeKey(e,scope)===k;
      });
    };
    if(!esFilaDeBanco(upd)){ if(ocupada(upd)) return upd; }
    else while(ocupada(out)) out=Object.assign({},out,{obOrd:obOrdinalOf(out)+1});
  }
  const ms=dateMs(upd.date); let n=0;
  if(!Number.isFinite(ms)) return out;
  while(otras.some(function(e){ return dateMs(e.date)===ms+n; })) n++;
  return n?Object.assign({},out,{date:new Date(ms+n).toISOString()}):out;
}
function lapidasAlRenombrar(s,orig,upd){
  if(!esFilaDeBanco(orig))return lapidasAlEditar(s,keyOfExpense(orig),keyOfExpense(upd));
  const before=expenseRenameKey(orig),after=expenseRenameKey(upd);
  return before&&after&&before!==after?lapidasAlEditar(s,before,after):{};
}
/* LA NUBE AL EDITAR UN GASTO: EL ALTA ESPERA AL BORRADO, Y CADA EDICIÓN A LA ANTERIOR
   (13/10/2026). La fila corregida conserva su id: lanzadas a la vez, si el alta llegaba antes
   que el borrado chocaba con la fila vieja por la clave primaria (el `23505` de `addExpense`
   en Actividad), el borrado se llevaba después la vieja y la nube se quedaba sin el gasto hasta
   el siguiente repaso. Si el borrado FALLA (sin red) el alta no se lanza —sería ese mismo
   `23505`, seguro—: la edición se queda en `cola.pend` y se reintenta con la siguiente edición
   o al volver la conexión. La cola vive en memoria y sin sesión no retiene nada: lo que se quede sin
   subir lo arregla `versionesDeGasto` en la siguiente lectura. La nota es la que tenga el gasto al subir (`vivo`), no
   la de cuando se corrigió: pudo escribirse otra mientras esperaba. `owner` es de quién era la cartera al
   editar: si entretanto entra otra cuenta en este móvil, la corrección no acaba en la suya.
   `cola` = {pend:[{orig,upd,owner,vivo,subida}], fin:Promise}; `vivo()` da el gasto de ahora y `subida(e)` avisa
   de que la nube ya tiene la corrección. La nota sale de `vivo()`: pudo escribirse otra mientras esperaba. */
// Fallo de transporte (sin conexión, fetch caído, sesión que no se pudo leer), no respuesta
// del servidor. El cliente de Supabase devuelve el fetch caído como `{message:"TypeError: …"}`.
/* RED VIVA. `navigator.onLine` y el evento `offline` mienten con VPN (Tailscale) en la WebView de
   Android: dan false con red buena. Solo son una SOSPECHA; la prueba es una petición ligera
   (timeout ~4 s, sin caché, cualquier respuesta HTTP vale): al propio origen (HEAD no pasa por el
   service worker; no en la APK, donde el origen es local) y al backend de Supabase ya configurado.
   Solo se llama cuando el navegador dice «offline»: con la red buena no hay sondeos. */
let _redVivaAt=0, _redVivaPend=null;
function redViva(o){
  o=o||{};
  const f=o.fetch||(typeof fetch==="function"?fetch:null);
  if(!f) return Promise.resolve(false);
  if(_redVivaPend&&!o.fetch) return _redVivaPend;
  const ms=o.timeoutMs||4000, urls=[], q="?_="+Date.now();
  try{
    const nat=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
    if(!nat&&typeof location!=="undefined"&&/^https?:$/.test(location.protocol)) urls.push("./manifest.json"+q);
  }catch(e){}
  if(CONFIG.SUPABASE_URL) urls.push(CONFIG.SUPABASE_URL+"/auth/v1/health"+q);
  const una=function(u){ return new Promise(function(res){
    let fin=false; const ac=typeof AbortController==="function"?new AbortController():null;
    const acaba=function(v){ if(fin)return; fin=true; clearTimeout(tm); res(v); };
    const tm=setTimeout(function(){ try{ ac&&ac.abort(); }catch(e){} acaba(false); },ms);
    try{ Promise.resolve(f(u,{method:"HEAD",mode:o.fetch?undefined:"no-cors",cache:"no-store",signal:ac?ac.signal:undefined})).then(function(){ acaba(true); },function(){ acaba(false); }); }catch(e){ acaba(false); }
  }); };
  const p=new Promise(function(res){
    let n=urls.length, ya=false;
    if(!n) return res(false);
    urls.forEach(function(u){ una(u).then(function(ok){
      if(ya) return;
      if(ok){ ya=true; _redVivaAt=Date.now(); res(true); }
      else if(--n===0){ ya=true; res(false); }
    }); });
  }).then(function(v){ if(_redVivaPend===p) _redVivaPend=null; return v; });
  if(!o.fetch) _redVivaPend=p;
  return p;
}
// Síncrono: el navegador dice offline Y no hay prueba reciente (60 s) de red viva.
function mcSinRed(){
  try{ return typeof navigator!=="undefined"&&navigator.onLine===false&&(Date.now()-_redVivaAt)>60000; }catch(e){ return false; }
}
// Ejecuta fn si hay red (flag bueno o prueba real OK); evita callar un error real por un flag falso.
function mcSiRedViva(fn){
  let off=false; try{ off=navigator.onLine===false; }catch(e){}
  if(!off) return fn();
  return redViva().then(function(ok){ if(ok) fn(); });
}
const RENAME_BACKOFF_MS=[2000,8000,30000];
function renameFalloDeRed(err){
  if(mcSinRed())return true;
  if(!err)return false;
  if(err instanceof TypeError)return true;
  return /failed to fetch|networkerror|network request failed|load failed|internet ?disconnected|err_internet|session unavailable|cloud unavailable/i.test(String(err.message||err));
}
function subeEdicionesDeGasto(cola){
  const paso=function(){
    const p=cola.pend[0];
    if(!p) return;
    if(p.rename){
      if(!cloud.enabled()||mcSandbox()||mcSandboxTransition())return;
      // En espera de su reintento (lo marca Gastos): una llamada encadenada no lo adelanta.
      if(p.waitUntil>Date.now())return;
      const orig=p.current();
      if(!orig){cola.pend.shift();return paso();} // intención sustituida o fila retirada
      return cloud.renameExpense(orig,p.rename.merchant,true).then(function(ack){
        if(!ack)throw new Error("rename unconfirmed");
        cola.pend.shift();p.ack(orig,ack);
      }).catch(function(err){
        /* Sin red no es un rechazo: no cuenta para apartarlo y se queda pendiente con su ⏳.
           Antes los tres intentos se gastaban en ~9 ms sin cobertura y el nombre volvía al
           viejo, sin subirse solo al volver la red (rojo de la beta 4.26.153, 20/10/2026). */
        if(renameFalloDeRed(err)){ if(p.fail)p.fail(orig,null,false,true); return; }
        const failures=Math.max(p.failures||0,orig.renamePending&&orig.renamePending.failures||0)+1;
        p.failures=failures;const quarantined=failures>=3;
        if(quarantined)cola.pend.shift();
        if(p.fail)p.fail(orig,failures,quarantined);
        if(quarantined)return paso(); // un rechazo persistente no retiene otras ediciones
      });
    }
    // Un solo UPDATE por id en vez de borrar y dar de alta (25/12/2026): ver `cloud.updateExpense`.
    if(!cloud.enabled()) return;
    const vivo=p.vivo&&p.vivo();
    const upd=vivo?Object.assign({},p.upd,{note:vivo.note,noteEdited:vivo.noteEdited,noteEditAt:vivo.noteEditAt,notePending:vivo.notePending}):p.upd;
    return escribeEdicionNube(p.orig, upd, p.owner, upd.corregidoAt, p.subida, function(fila){ return correccionManda(fila,upd.corregidoAt); }).then(function(hecho){
      if(!hecho) return; // sin red o sin sesión: se queda en la cola, como antes
      cola.pend.shift();
      return paso();
    });
  };
  cola.fin=cola.fin.then(paso);
  return cola.fin;
}
/* UN GASTO CORREGIDO CUYA CORRECCIÓN NO LLEGÓ A LA NUBE (22/12/2026). Pasa al corregir el importe o el día
   con la sesión cerrada, o sin red si la app se cierra antes de que vuelva. Este móvil lo enseñaba bien,
   pero la fila vieja seguía en la tabla con el mismo id: el alta de la corregida chocaba con ella en cada
   lectura y, como la vieja tiene lápida, en otro móvil de la cuenta el gasto no salía.
   Se compara lo local que falta en la tabla (`faltan`) con la fila (`rows`) de su mismo id:
     · `cambia`: la de la nube está retirada aquí y la lápida es POSTERIOR a esa fila. Se cambia por la
       corregida. Si la fila es más nueva que la lápida, la volvió a poner otro móvil y aún no ha llegado
       su estado: no se toca. Sin hora no se sabe, y tampoco.
     · Las dos siguen vivas (los dos móviles corrigieron lo mismo): salían DOS gastos. Queda uno, el de la
       corrección más reciente: `gana` si es la de aquí, `pierde` si es la de la nube. Solo apuntes a mano, o
       del banco si la fila lleva la hora de una corrección (`correccionFirmada`: si no, es la de su alta), y
       solo por importe o día: un cambio de nombre no renueva `created_at` y se desharía el del otro.
       Los relojes de dos móviles no van clavados y las lápidas unidas no dicen de quién son: por debajo
       de unos segundos de diferencia manda la nube, que es la que ven todos. Entre dos con la hora de la nube medida
       (la fila firmada y la de aquí cierta) basta con lo que yerra la medida (`firmaMargen`): con 3 s ya se sabe.
   La hora de la corrección de aquí es la que lleva el gasto (`corregidoAt`): la de la lápida, una vez unida con
   la del otro móvil, ya es la mayor de las dos y no dice de quién es. Sin ella (corregido con una versión
   anterior), la de la lápida. `hora` es la que se escribe en la nube con la corrección.
   → {cambia:[{fila,vieja,buena,hora}], gana:[{fila,vieja,buena,hora}], pierde:[e]} */
const VERSION_MARGEN_MS=5000;
function versionesDeGasto(s, faltan, rows){
  const out={cambia:[],gana:[],pierde:[]};
  const cand=(faltan||[]).filter(function(e){ return e&&isExpenseUuid(e.id); });
  if(!cand.length) return out;
  const porId=new Map(), ids=new Set(cand.map(function(e){ return e.id; }));
  (rows||[]).forEach(function(r){ if(r&&ids.has(r.id)) porId.set(r.id,r); });
  if(!porId.size) return out;
  /* Si otro gasto ya ocupa en la nube la fecha, el importe y el comercio de la corrección, su alta se ignora
     por repetida: borrar antes la fila vieja dejaba a la nube sin el gasto (Chatin, 24/12/2026). No se toca nada. */
  const ocupada=function(e,fila){ return (rows||[]).some(function(r){ return !!r&&r.id!==e.id&&r.user_id===fila.user_id
    &&Date.parse(r.fecha)===Date.parse(e.date)&&Number(r.importe)===Number(e.amount)&&(r.comercio||"")===(e.merchant||""); }); };
  const at=horasReales(s&&s.deletedAt), puestas=new Set((s&&s.deleted)||[]), del=expenseDeletedSet(s||{});
  cand.forEach(function(e){
    // Sin hora propia (corregido con la versión anterior, o traído de la nube) se compara como ella, con la de subir: la
    // lápida puede ser de otro móvil con el reloj adelantado, y la versión recién leída tapaba la que la acababa de cambiar.
    const fila=porId.get(e.id), nacio=fila?(e.corregidoAt?horaDeFila(fila):Date.parse(fila.created_at)):NaN;
    if(!fila||fila.comercio==null||!Number.isFinite(nacio)) return;
    const vieja=expenseFromRow(fila), par={fila:fila,vieja:vieja,buena:e};
    if(keyOfExpense(vieja)===keyOfExpense(e)) return;
    // Banco, cuenta o referencia conocidos y distintos: es otro cargo, aunque comparta id. No se borra.
    if(esFilaDeBanco(e)&&esFilaDeBanco(vieja)&&["ent","obAcc","extId"].some(function(k){
      return vieja[k]&&e[k]&&String(vieja[k])!==String(e[k])&&!(k==="extId"&&String(vieja[k])===String(e.obPendingRef)); })) return;
    const claves=[expenseDeletionKey(vieja),keyOfExpense(vieja)].filter(function(k){ return puestas.has(k); });
    if(claves.length){
      const quitada=Math.max.apply(null,claves.map(function(k){ return at[k]||0; }));
      if(quitada>nacio&&!ocupada(e,fila)) out.cambia.push(Object.assign(par,{hora:horaReal(e.corregidoAt)||quitada}));
      return;
    }
    // Retirada por otra vía (una lápida de las antiguas, sin id): no está viva. Darla por ganadora quitaba
    // la de aquí y la suya no se enseña: el gasto desaparecía.
    if(expenseIsTombstoned(vieja,del)) return;
    if((!isManualExpenseSource(e.source)||!isManualExpenseSource(vieja.source))&&!(correccionFirmada(fila)&&e.corregidoAt&&!horaIncierta(e.corregidoAt))) return;
    if(horaDudosa(e.corregidoAt)) return; // sin la hora de la nube no se decide todavía
    const cifra=function(k){ return k.split("|").slice(0,2).join("|"); }, mia=cifra(keyOfExpense(e));
    if(cifra(keyOfExpense(vieja))===mia) return;
    let hora=horaReal(e.corregidoAt)||0;
    // A ciegas una de las dos, como la versión anterior: con la retirada más tardía que conste.
    // Sin firma, también, y con lo que marca este reloj: así decide la anterior, y es lo que la fila deja saber.
    const deAntes=!correccionFirmada(fila);
    if(deAntes&&hora) hora=Math.max(hora,hora-relojDesvio());
    if(!hora||horaCiega(e.corregidoAt)||deAntes) puestas.forEach(function(k){ if(at[k]>hora&&k.endsWith("|"+e.id)&&cifra(k)!==mia) hora=at[k]; });
    if(!hora) return;
    const margen=deAntes||!e.corregidoAt||horaIncierta(e.corregidoAt)?VERSION_MARGEN_MS:firmaMargen(fila);
    if(hora<=nacio+margen) out.pierde.push(e); else if(!ocupada(e,fila)) out.gana.push(Object.assign(par,{hora:horaReal(e.corregidoAt)||hora}));
  });
  return out;
}
/* Lo mismo sobre el estado. La lápida de la que gana se levanta CON HORA aunque no conste: si el otro móvil
   resolvió a la vez al revés, cada uno retiraba la del otro y el gasto desaparecía de los dos. Un
   milisegundo por detrás de la retirada: en el empate exacto tampoco se pierde.
   Con el mismo importe la vencida no se retira: por su id se funde con la que gana, y un móvil sin actualizar
   (no adopta el día) se quedaría con la suya retirada, sin el gasto.
   Con la hora de `horaDeRetirar`. */
function aplicaVersiones(s, v, ahora){
  if(!v.gana.length&&!v.pierde.length) return s;
  const t0=ahora||horaDeRetirar(horaNube()), fuera=new Set(v.pierde.map(keyOfExpense).concat(v.gana.map(function(p){ return keyOfExpense(p.vieja); })));
  const expenses=(s.expenses||[]).filter(function(e){ return !fuera.has(keyOfExpense(e)); });
  let next=expenses.length===(s.expenses||[]).length?s:Object.assign({},s,{expenses:expenses});
  v.gana.forEach(function(p){
    if(p.vieja.amount!==p.buena.amount) next=Object.assign({},next,lapidaPon(next,expenseDeletionKey(p.vieja),t0));
    next=Object.assign({},next,lapidaLevanta(next,expenseDeletionKey(p.buena),t0+1));
  });
  return next;
}
/* La corrección que no llegó a la nube cambia la fila vieja con UN UPDATE por id, condicionado a que siga
   como la leyó esta lectura (`p.vieja`). Antes la borraba y la daba de alta: entre medias no existía.
   Si falla, lo repite la siguiente lectura. */
function subeVersion(p, owner, subida){
  if(!cloud.enabled()) return Promise.resolve();
  return escribeEdicionNube(p.vieja, p.buena, owner, p.hora, subida);
}
/* LA HORA DE CORREGIR VIAJA EN LA FILA (25/12/2026). La versión anterior borraba y daba de alta: su `created_at` es la hora de
   SUBIRLA, no la de corregir, y al volver la red parecía posterior a una corrección de aquí hecha después. Las de ahora
   van firmadas en los microsegundos de `fecha` (1 a 999): la app, el servidor y la versión anterior solo escriben
   milisegundos y al leerla los quitan. En `created_at` no valía: la pone Postgres con los microsegundos que toquen, y una
   fila de la anterior acabada en 001 o 003 pasaba por firmada.
   `created_at` sigue siendo la hora de subir, una décima antes como mucho, porque la versión anterior la compara con sus
   retiradas: con la de corregir, un móvil suyo con el reloj adelantado deshacía una corrección posterior. Lo que se tardó
   en subir se reparte entre los cien mil microsegundos de esa décima y los de `fecha`, en escala logarítmica: yerra 20 ms
   tras un día sin red y 7 s tras un año. Antes iba en 5000 valores y tras un día erraba dos minutos hacia el futuro.
   Un cargo del banco (`ob:`) no se firma: la versión anterior le pone el recibo y la meta buscándolo por su `fecha`
   exacta, y no lo encontraría. Sin firma se decide como ella. */
const FIRMA_TRAMO=100, FIRMA_VALORES=FIRMA_TRAMO*1000*999, FIRMA_ESCALA=Math.log(1+10*365*864e5/FIRMA_TRAMO)/(FIRMA_VALORES-1);
// Los microsegundos sueltos de una hora de la nube. Postgres quita los ceros del final: `.00025` son 250.
function microsDe(iso){ const m=/\.(\d+)/.exec(String(iso||"")); return m?Number(m[1].padEnd(6,"0").slice(3,6)):0; }
function conMicros(ms, n){ return new Date(ms).toISOString().replace("Z",String(n).padStart(3,"0")+"Z"); }
function firmaCorreccion(fecha, source, ms, sube){
  const dia=Date.parse(fecha);
  if(!Number.isFinite(dia)||/^ob(-hist)?:/.test(String(source||""))) return {fecha:fecha,created_at:new Date(sube).toISOString()};
  let base=Math.floor(sube/FIRMA_TRAMO)*FIRMA_TRAMO;
  const valor=function(){ return Math.min(FIRMA_VALORES-1,Math.floor(Math.log(1+(base+2*FIRMA_TRAMO-Math.min(ms,sube))/FIRMA_TRAMO)/FIRMA_ESCALA)); };
  if(base+valor()/999000>sube) base-=FIRMA_TRAMO; // nunca posterior a la subida
  const n=valor(), us=Math.floor(n/999);
  return {fecha:conMicros(dia,1+n%999),created_at:conMicros(base+Math.floor(us/1000),us%1000)};
}
function correccionFirmada(fila){ return microsDe(fila.fecha)>0&&!/^ob(-hist)?:/.test(String(fila.source||"")); }
// La hora de una fila: la de corregir si la lleva dentro; si no, su `created_at`.
function horaDeFila(fila){
  const t=Date.parse(fila.created_at); if(!correccionFirmada(fila)) return t;
  const n=((t%FIRMA_TRAMO)*1000+microsDe(fila.created_at))*999+microsDe(fila.fecha)-1;
  return t-t%FIRMA_TRAMO+2*FIRMA_TRAMO-Math.round(FIRMA_TRAMO*(Math.exp(n*FIRMA_ESCALA)-1));
}
/* Lo que puede errar esa hora frente a la de aquí: lo que se deja sin corregir en cada reloj (`relojMide`) y el redondeo. Con
   menos diferencia no se sabe quién fue el último, y se decide como la versión anterior: el último que sube. */
function firmaMargen(fila){ return 2*RELOJ_RUIDO+Math.ceil((Date.parse(fila.created_at)-horaDeFila(fila))*FIRMA_ESCALA); }
/* La cola va a subir una corrección hecha a `hora` y la fila ya no es la que se corrigió: ¿manda la de aquí? Si nació
   antes, sí; firmada, si no nació antes (con su margen) es posterior de verdad. Sin firma manda el último que sube, como hace la versión anterior.
   Las retiradas que constan no sirven para saber si el otro corrigió después (25/12/2026): llevan el reloj de ese
   móvil, y con él una hora adelantado una corrección anterior a la de aquí pasaba por posterior y se perdía. */
function correccionManda(fila, hora){
  const h=horaReal(hora), nacio=horaDeFila(fila);
  if(!h||!Number.isFinite(nacio)) return false;
  return correccionFirmada(fila)?nacio<h+firmaMargen(fila):true;
}
/* Escribe en la nube la corrección de `orig` a `upd`. → true si ya no hay que repetirla.
   · "falta": la fila aún no está en la nube. Si aquí consta retirada, la borró otro móvil y no vuelve
     (regla de siempre de las lápidas); si no, el alta de siempre.
   · "otra", "borrada" y "choque": no se crea nada a ciegas ni se borra el otro gasto. La siguiente lectura
     lo decide con `versionesDeGasto` y las lápidas: si otro gasto ocupa el sitio, no toca nada y cada uno
     sigue viendo su versión; si la borraron, no vuelve. */
function escribeEdicionNube(orig, upd, owner, hora, subida, pisa){
  const deAntes=function(){
    return borrarGastoNube(owner?Object.assign({},orig,{owner:owner}):orig, "gastos-editar").then(function(ok){
      return ok?subirGasto(upd, "gastos-editar", owner).then(function(){ return true; }):false;
    });
  };
  // Sin uuid no hay fila que buscar por id: el camino de antes (gastos muy viejos).
  if(!isExpenseUuid(orig&&orig.id)||!cloud.updateExpense) return deAntes();
  let nube=null;
  return cloud.updateExpense(orig, upd, owner, hora, pisa, function(vieja,merchant){ nube={vieja:vieja,merchant:merchant}; }).then(function(r){
    if(r==="ok"&&subida) subida(nube?Object.assign({},upd,{nube:nube}):upd);
    // Sin hora de la nube la pone ella con el alta, como antes: la de un reloj que nadie midió decidía peor (25/12/2026).
    if(r==="ciega") return deAntes();
    if(r==="falta"){
      const s=typeof mcLoadRaw==="function"?mcLoadRaw(mcStateKey()):null;
      if(s&&expenseIsTombstoned(upd,expenseDeletedSet(s))) return true;
      return subirGasto(upd, "gastos-editar", owner).then(function(){ return true; });
    }
    return r!=null;
  }).catch(function(err){
    cloud.logEvent("error","updateExpense gastos-editar: "+keyOfExpense(orig), _errCloudMsg(err));
    // Un rechazo de la base (dato o permiso) no cambia por repetirlo: no retiene las ediciones de detrás,
    // y la siguiente lectura lo vuelve a intentar. Sin red o sin sesión sí se queda en la cola.
    return /^(22|23|42)/.test(String((err&&err.code)||""));
  });
}
/* El nombre confirmado sigue en merchant; el borrador vive con el gasto, en la partición
   durable ya existente. Un ACK de otra intención no borra lo escrito después. */
function expenseRenameDraft(s,orig,merchant,at){
  const rows=(s.expenses||[]).map(function(e){return e.id===orig.id&&e.date===orig.date&&e.amount===orig.amount?Object.assign({},e,{renamePending:{merchant:merchant,at:at}}):e;});
  return Object.assign({},s,{expenses:rows});
}
function expenseRenameFailure(s,orig,intent,failures){
  let changed=false;
  const rows=(s.expenses||[]).map(function(e){
    if(e.id!==orig.id||e.date!==orig.date||e.amount!==orig.amount||!e.renamePending||e.renamePending.at!==intent.at)return e;
    changed=true;return Object.assign({},e,{renamePending:Object.assign({},e.renamePending,{failures:failures,quarantined:failures>=3})});
  });
  return changed?Object.assign({},s,{expenses:rows}):s;
}
/* AVISO DE NOMBRE PENDIENTE SOLO SI DE VERDAD TARDA (12/11/2026). El borrador nace al tocar
   «Listo» y la nube suele confirmarlo en un segundo; aun así la ficha pintaba al instante
   «pendiente… al volver la conexión» con el móvil conectado, y el aviso empujaba la hoja justo
   antes de cerrarse (vídeo del OnePlus, beta 4.26.230). La marca `slow` la pone Gastos si a los
   RENAME_AVISO_MS sigue sin ACK; un rechazo del servidor (`failures`) se enseña en el acto. */
const RENAME_AVISO_MS=5000;
function renameAvisoVisible(p){ return !!p&&!!(p.quarantined||p.slow||(p.failures||0)>0); }
function expenseRenameSlow(s,orig,intent){
  let changed=false;
  const rows=(s.expenses||[]).map(function(e){
    if(e.id!==orig.id||e.date!==orig.date||e.amount!==orig.amount||!e.renamePending||e.renamePending.at!==intent.at||e.renamePending.slow)return e;
    changed=true;return Object.assign({},e,{renamePending:Object.assign({},e.renamePending,{slow:true})});
  });
  return changed?Object.assign({},s,{expenses:rows}):s;
}
function expenseRenameAck(s,orig,intent,ack){
  if(!ack||ack.comercio!==intent.merchant||Number(ack.importe)!==orig.amount||Date.parse(ack.fecha)!==Date.parse(orig.date)||(isExpenseUuid(orig.id)&&ack.id!==orig.id))return s;
  let before,after;const deleted=expenseDeletedSet(s);
  const rows=(s.expenses||[]).map(function(e){
    if(e.id!==orig.id||e.date!==orig.date||e.amount!==orig.amount||e.merchant!==orig.merchant||expenseIsTombstoned(e,deleted))return e;
    before=e;after=Object.assign({},e,{merchant:ack.comercio,expenseEditAt:intent.at});
    if(after.renamePending&&after.renamePending.at===intent.at)delete after.renamePending;
    if(ack.ob_name!=null)after.obName=ack.ob_name;
    if(!e.notePending&&(e.noteEditAt||0)===(orig.noteEditAt||0)&&e.note===orig.note&&ack.nota_edit){after.note=ack.nota||undefined;after.noteEdited=true;}
    return after;
  });
  return before?subRekey(rekeyFixedPaymentExpense(Object.assign({},s,{expenses:rows},lapidasAlRenombrar(s,before,after),nominaEdita(s,before,after)),before,after),before,after):s;
}
// → {deleted[, deletedAt]}. La lista local, tal cual, si la nube no aporta nada: la leen los `useMemo`.
function lapidasUnion(local, nube){
  const na=(local&&local.deleted)||[];
  // Las lápidas llevan la hora del servidor y `_savedAt` la de este móvil: se pasa a la misma para compararlas.
  // La del estado de la nube la puso otro móvil, con un desvío que aquí no se sabe: se queda como viene.
  const u=unionPorHora(na, horasReales(local&&local.deletedAt), nube&&nube.deleted, horasReales(nube&&nube.deletedAt), local&&local._savedAt&&local._savedAt+relojDesvio(), nube&&nube._savedAt);
  // Lo que solo trae la nube, delante: el tope corta por ahí y no por lo último de este móvil.
  const mias={}; na.forEach(function(k){ mias[k]=1; });
  const out=lapidasTope(u.lista.length>DELETED_MAX ? u.lista.filter(function(k){ return !mias[k]; }).concat(u.lista.filter(function(k){ return mias[k]; })) : u.lista, u.at);
  if(out.deleted.length===na.length && out.deleted.every(function(k,i){ return k===na[i]; })) out.deleted=na;
  return out;
}

/* ---------- UN AVISO EMPAREJA UNA SOLA VEZ (12/10/2026) ----------
   `state.gemelos` guarda qué fila de la puerta del aviso (noti del móvil, Wallet…) ya quedó
   reclamada por qué apunte del banco: {avisoId:<id de la noti>, aviso:<su keyOfExpense>,
   banco:<keyOfExpense del apunte OB>}. Manda el id: dos avisos idénticos (dos cafés de 1,50 € en
   el mismo sitio) comparten clave y, reclamando por clave, el segundo apunte del banco se quedaba
   sin su aviso. La clave queda para entradas sin id y para «separar» desde la ficha.
   Hasta hoy el vínculo solo vivía en `possibleDupOf`, que no viaja a la nube y muere
   con la fila OB al contestar «es el mismo». Consecuencia medida en un mes sintético de 122
   cargos: el mismo aviso era reclamado por DOS apuntes del banco en sincronizaciones distintas y,
   contestando siempre «es el mismo», se perdían 29,90 €. Viaja en `app_state` como `deleted`,
   con el mismo tope. Se da de alta al emparejar (pendiente) y se conserva al resolver «es el
   mismo»; «son distintos» manual lo suelta. El emparejado automático conserva también
   `auto`, `ent`, `at` y `separado`: separar guarda una decisión con hora sobre el mismo vínculo. */
const GEMELOS_MAX=500;
function gemeloAvisoKey(e){ return keyOfExpense(e); }
function gemeloDe(aviso, filaBanco){ return { avisoId:(aviso&&aviso.id)?String(aviso.id):undefined, aviso:gemeloAvisoKey(aviso), banco:keyOfExpense(filaBanco) }; }
function pushGemelos(list, nuevos){
  const base=(list||[]).filter(function(g){ return g && typeof g.aviso==="string"; });
  const firma=function(g){ return (g.avisoId||g.aviso)+"\u0000"+g.banco; };
  const ya={}; base.forEach(function(g){ ya[firma(g)]=1; });
  let out=base;
  (nuevos||[]).forEach(function(g){
    if(!g || typeof g.aviso!=="string" || typeof g.banco!=="string") return;
    const k=firma(g);
    const at=Number(g.at)||0;
    if(ya[k]){
      const i=out.findIndex(function(x){ return firma(x)===k; }), old=out[i];
      if(g.bankRef&&!old.bankRef){if(out===base)out=base.slice();out[i]=Object.assign({},old,{bankRef:String(g.bankRef),ent:g.ent||old.ent,...(g.bankRefV===2&&[-1,0,1].includes(g.bankRefSign)?{bankRefV:2,bankRefSign:g.bankRefSign}:{})});}
      if(!g.auto||at<(old.at||0)||(at===(old.at||0)&&(!g.separado||old.separado))) return;
      if(out===base) out=base.slice();
      out[i]=Object.assign({},old,{auto:true,at:at,separado:!!g.separado,ent:g.ent||old.ent});
      return;
    }
    ya[k]=1;
    if(out===base) out=base.slice();
    const it={aviso:g.aviso, banco:g.banco};
    if(g.bankRef){it.bankRef=String(g.bankRef);it.ent=g.ent||"";if(g.bankRefV===2&&[-1,0,1].includes(g.bankRefSign)){it.bankRefV=2;it.bankRefSign=g.bankRefSign;}}
    if(g.avisoId) it.avisoId=String(g.avisoId);
    if(g.auto){ it.auto=true; it.at=at; if(g.ent) it.ent=g.ent; if(g.separado) it.separado=true; }
    out.push(it);
  });
  if(out===base) return list||base;
  // Una separación reciente no se pierde al unir muchos vínculos automáticos sin decisión humana.
  return out.length>GEMELOS_MAX ? out.slice().sort(function(a,b){ return (a.at||0)-(b.at||0); }).slice(-GEMELOS_MAX) : out;
}
/* Quita el vínculo de un apunte OB (por su clave) — «son distintos». */
function quitarGemeloDe(list, bancoKey){
  if(!Array.isArray(list) || !list.length) return list;
  const out=list.filter(function(g){ return !(g && g.banco===bancoKey); });
  return out.length===list.length ? list : out;
}
/* ENTRE MÓVILES, LOS VÍNCULOS SE UNEN, NO SE PISAN (12/10/2026, revisión de la entrega 1). El
   estado viaja entero por «último que escribe»: si A reclamaba un aviso y B subía su estado un
   segundo después sin ese vínculo, el de A desaparecía y el mismo aviso volvía a ofrecerse como
   gemelo de otro apunte — justo la doble reclamación que `gemelos` existe para impedir. Un vínculo
   es un hecho («este aviso ya tiene su apunte del banco»), igual que una lápida: lo sabe quien lo
   vio, y el que no lo vio no puede desmentirlo por no tenerlo. Por eso, gane quien gane el estado,
   `gemelos` es la UNIÓN de los dos. Desde el emparejado automático, separar conserva una hora
   y gana a la copia antigua (en empate también gana separar). Los vínculos manuales anteriores
   siguen sin decisión con hora y pueden volver desde un móvil atrasado. Devuelve la lista local
   tal cual si la nube no aporta nada. */
function fusionarGemelos(local, nube){
  if(!Array.isArray(nube) || !nube.length) return Array.isArray(local) ? local : (nube||[]);
  return pushGemelos(Array.isArray(local) ? local : [], nube);
}
/* Avisos ya reclamados: los del registro MÁS los que un apunte OB pendiente de este móvil
   señala con `possibleDupOf` (ese enlace es local y puede ir por delante del registro).
   → { keys:{aviso→1}, ids:{idAviso→1} }. Una pasada sobre los gastos, no una por apunte. */
function avisosEmparejados(state){
  const keys={}, ids={};
  ((state&&state.gemelos)||[]).forEach(function(g){ if(!g) return; if(g.avisoId) ids[g.avisoId]=1; else if(g.aviso) keys[g.aviso]=1; });
  ((state&&state.expenses)||[]).forEach(function(e){ if(e && e.possibleDup && e.possibleDupOf) ids[e.possibleDupOf]=1; });
  return { keys:keys, ids:ids };
}
function avisoYaEmparejado(emp, e){
  if(!emp || !e) return false;
  if(e.id && emp.ids[e.id]) return true;
  return !!emp.keys[gemeloAvisoKey(e)];
}
/* Los vínculos que deja una importación (sync diario o histórico): cada fila nueva marcada
   «posible repetido» reclama el aviso al que apunta. Se derivan de las filas y no los devuelve el
   importador, para no tocar el contrato `importObExpenses → add` que vigilan varios tests. */
function gemelosDeImportacion(add, expenses){
  const out=[];
  if(!add || !add.length) return out;
  let porId=null;
  add.forEach(function(e){
    if(!e || !e.possibleDup || !e.possibleDupOf || e.autoGemelo) return;
    if(!porId){ porId={}; (expenses||[]).forEach(function(x){ if(x&&x.id) porId[x.id]=x; }); }
    const tw=porId[e.possibleDupOf];
    if(tw) out.push(gemeloDe(tw, e));
  });
  return out;
}

/* ---------- CONCEPTO de un movimiento (mensaje del bizum, descripción del banco) ----------
   Petición del padre (2026-07-24): «solo salía el título y tenía que ir al banco todo el rato
   para saber lo que era». El dato SÍ venía — Enable Banking manda `remittance_information` y la
   noti de TR trae el texto entero — pero se tiraba a la basura al mapear el movimiento.

   `note` es texto libre del banco/la noti; `noteEdited` marca los que ha escrito el usuario a mano
   para que un re-sync del banco no le pise lo que él escribió. */
const NOTE_MAX=160;
/* Limpia el concepto: recorta, quita ruido y NO repite lo que ya se ve en el título del
   movimiento (si el banco manda «BIZUM DE MARIA» y el título ya es «Bizum de María», no
   pintamos la misma frase dos veces debajo). */
function cleanNote(raw, merchant){
  let s=String(raw==null?"":raw).replace(/\s+/g," ").trim();
  if(!s) return "";
  // Referencias internas que no le dicen nada a nadie: "REF 000123456789", "MANDATO ...".
  s=s.replace(/\b(?:ref(?:erencia)?|mandato|mandate|id)\.?\s*:?\s*[A-Z0-9]{8,}\b/gi,"").replace(/\s+/g," ").trim();
  if(!s) return "";
  const norm=function(x){ return String(x||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim(); };
  const nm=norm(merchant), ns=norm(s);
  if(!ns) return "";
  if(nm && (ns===nm || (nm.length>3 && ns.indexOf(nm)===0 && ns.length-nm.length<3))) return "";
  return s.slice(0,NOTE_MAX);
}
/* Concepto que se PINTA de un gasto (string vacío = no hay nada que enseñar). */
function expenseNote(e){
  if(!e) return "";
  return cleanNote(e.note, e.merchant);
}
/* Banco de un gasto (ent) o null si es a mano / desconocido. */
function expenseBankOf(e){
  if(!e) return null;
  if(e.ent) return e.ent;
  const s=String(e.source||"");
  if(s==="macrodroid"||s==="tr"||s.indexOf("native:trade_republic#")===0) return "trade_republic";
  if(s==="myinvestor") return "myinvestor";      // aviso de MyInvestor (#754): la compra de su fondo
  if(s.indexOf("ob:")===0) return partirEntDeuda(s.slice(3).split("#")[0]).ent;   // «#dup» = posible repetido (B09-D); «~deuda.» = cuota
  // El histórico lleva las mismas marcas («~recibo.», «#dup», «#n2») y el banco tiene que salir igual de limpio.
  if(s.indexOf("ob-hist:")===0) return partirEntDeuda(s.slice(8).split("#")[0]).ent;
  if(s.indexOf("manual:")===0) return s.slice(7)||null;
  return null;
}
/* Gasto del mes partido por banco de origen. A mano (sin banco) → cuenta diaria.
   Por qué: dynBal restaba thisMonthSpent ENTERO al principal cuando expenseBanks tiene
   varios — un cargo de Revolut se comía Trade Republic (257,17 € el 2026-08-18). */
function gastoDelMesPorBanco(gastosDelMes, dailyEnt){
  const map={};
  (gastosDelMes||[]).forEach(function(e){
    const b=expenseBankOf(e)||dailyEnt||null;
    if(!b) return;
    map[b]=(map[b]||0)+(e.amount||0);
  });
  return map;
}
/* ============================================================
   ¿QUÉ MARCA ES ESTA INVERSIÓN? (2026-09-11)
   Pidió ver el logo de cada empresa en Inversiones, como los ve en Revolut y Trade Republic.
   Los brókers mandan `{isin, name}` y NADA de imagen —comprobado en `miPositionsFrom` y en
   `TradeRepublicPlugin`— así que hay que reconocer la marca por el NOMBRE.

   Vive AQUÍ y no en el script que genera los SVG a propósito: si la regla estuviera en los dos
   sitios sería la séptima copia de la misma lógica, y hoy eso nos ha mordido tres veces
   (`misma-regla-en-dos-sitios`). `scripts/logos-inversiones.mjs` la carga de aquí con
   `load-pure-logic.mjs` y comprueba que hay un fichero para cada marca que esto puede devolver.

   Se compara POR PALABRAS y no con expresiones regulares: al pasar este fichero por el shell se
   perdieron DOS veces las barras invertidas, y sin ellas «amd» casa dentro de cualquier palabra
   — sin dar un solo error. Aquí un fallo callado es ponerle a una empresa la cara de otra.
   Ante la duda, SIN logo: el monograma correcto es mejor que el logotipo equivocado.
   ============================================================ */
function palabrasDeNombre(nombre){
  return String(nombre||"").toLowerCase().normalize("NFD")
    .replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(Boolean);
}
/* Un FONDO que lleve dentro el nombre de una empresa NO es esa empresa: un «AMD Ryzen Fondo
   Tecnológico» o un «iShares Metaverse UCITS» no llevan logo. Se mira ANTES que las marcas. */
const PALABRAS_DE_FONDO=["fondo","fund","etf","ucits","index","indexado","sicav",
  "vanguard","ishares","amundi","msci","lyxor","xtrackers",
  // índices: un «FTSE All-World» no lleva ninguna de las de arriba y es un fondo igual
  "ftse","stoxx","nasdaq"];
/* ⚠ REVOLUT LOS LLAMA POR EL TICKER, no por el nombre (su captura del 11/9: `NVDA`, `GOOG`,
   `AVGO`, `TSM`, `MU`), mientras que Trade Republic manda «Meta Platforms» y Revolut manda «AMD».
   Por eso en la primera versión solo salían AMD y Meta: las otras cinco llegaban como ticker.
   El ticker solo vale si el nombre ENTERO es ese ticker: buscarlo dentro de un nombre largo haría
   que un «MU» o un «TSM» sueltos se llevaran un logo que no les toca. */
const TICKERS_INVERSION={ nvda:"nvidia", goog:"alphabet", googl:"alphabet", avgo:"broadcom",
  amd:"amd", meta:"meta", tsm:"tsmc", mu:"micron" };
/* `clave` = palabras que TODAS tienen que estar en el nombre. */
const MARCAS_INVERSION=[
  {slug:"nvidia",   clave:["nvidia"]},
  {slug:"amd",      clave:["advanced","micro"]},
  {slug:"amd",      clave:["amd"]},
  {slug:"meta",     clave:["meta","platforms"]},
  {slug:"alphabet", clave:["alphabet"]},
  {slug:"broadcom", clave:["broadcom"]},
  {slug:"tsmc",     clave:["taiwan","semiconductor"]},
  {slug:"micron",   clave:["micron"]},
];
/* CATEGORÍAS, para lo que no es una empresa con logotipo (2026-09-11, petición suya: «para el oro
   métele un lingote, y para el FTSE All-World y el MSCI World algo distintivo, al final uno es un
   ETF y otro un fondo indexado»). Aquí SÍ se dibuja, y es legítimo: no hay marca que copiar, es
   iconografía de categoría — al revés que con los logos de banco, donde dibujar salió mal cuatro
   veces seguidas. */
function categoriaDeInversion(nombre, kind){
  const p=palabrasDeNombre(nombre);
  if(!p.length) return null;
  // Oro y metales: el lingote.
  if(p.indexOf("oro")>=0 || p.indexOf("xau")>=0 || p.indexOf("gold")>=0) return "oro";
  const esFondo=(function(){
    for(let i=0;i<PALABRAS_DE_FONDO.length;i++) if(p.indexOf(PALABRAS_DE_FONDO[i])>=0) return true;
    return false;
  })();
  if(!esFondo) return null;
  /* ETF o fondo indexado. `kind` lo manda MyInvestor (`indexed`/`fund`); Trade Republic no manda
     nada, así que ahí se mira el nombre. No es perfecto y no lo puede ser con un nombre suelto:
     ante la duda cae a fondo, que es lo más común en su cartera. */
  if(kind==="indexed") return "fondo-indice";
  if(p.indexOf("etf")>=0 || p.indexOf("ucits")>=0) return "etf-mundo";
  if(kind==="fund") return "fondo-indice";
  // «FTSE All-World» de Trade Republic llega sin `kind` y sin la palabra ETF, pero lo es.
  if(p.indexOf("ftse")>=0 || (p.indexOf("all")>=0 && p.indexOf("world")>=0)) return "etf-mundo";
  return "fondo-indice";
}
function marcaDeInversion(nombre, kind){
  const p=palabrasDeNombre(nombre);
  if(!p.length) return null;
  // Categoría primero: el oro y los fondos nunca son una empresa.
  const cat=categoriaDeInversion(nombre, kind);
  if(cat) return cat;
  for(let i=0;i<PALABRAS_DE_FONDO.length;i++) if(p.indexOf(PALABRAS_DE_FONDO[i])>=0) return null;
  // Ticker: solo si el nombre es EXACTAMENTE eso y nada más.
  if(p.length===1 && TICKERS_INVERSION[p[0]]) return TICKERS_INVERSION[p[0]];
  for(let i=0;i<MARCAS_INVERSION.length;i++){
    const m=MARCAS_INVERSION[i];
    let todas=true;
    for(let j=0;j<m.clave.length;j++) if(p.indexOf(m.clave[j])<0){ todas=false; break; }
    if(todas) return m.slug;
  }
  return null;
}
/* Saldo mostrado de la cuenta de gasto diario, y su inversa al editar / sincronizar.
   Vivían copiadas en cinco sitios; si se cambia dynBal y no las inversas, teclear el
   saldo guarda un número torcido — peor que el bug (brief 2026-08-18). */
function saldoCuentaGasto(o){
  o=o||{};
  var v=(o.value||0)+(o.injTR||0)-(o.spentOwn||0)-(o.roundup||0)-(o.monthlyInvest||0);
  if(o.ambos) v+=(o.paidNet||0);
  return v;
}
function valueDesdeSaldo(o){
  o=o||{};
  var v=(o.shown||0)-(o.injTR||0)+(o.spentOwn||0)+(o.roundup||0)+(o.monthlyInvest||0);
  if(o.ambos) v-=(o.paidNet||0);
  return +v.toFixed(2);
}
/* EL NETO DEL MES DE UN BANCO LO LLEVA UNA SOLA CUENTA (ronda 238, revisión de dinero R2).
   Los recibos, cuotas, nóminas y traspasos se apuntan a un BANCO (`accOf`), no a una cuenta, y
   `paidNetByBank[ent]` es lo ya cobrado de ese banco. Cada cuenta lo sumaba entero: con dos
   cuentas de recibos del mismo banco (la corriente y la de ahorro que trae Open Banking, las dos
   «fijos» por defecto) un Teléfono de 30 € bajaba 120 € el «Tienes hoy» del banco, porque el mapa
   ya llegaba doble y cada cuenta se lo restaba. Ahora el mapa lleva, sin que se vea al recorrerlo,
   qué cuenta carga el neto (`cuentaDelNetoDeBanco`, 01-i18n), y viaja con el mapa a todo el que
   lo pase. Un mapa hecho a mano sin esa marca se comporta como antes. */
function paidNetDeCuenta(a, paidMap){
  if(!a||!paidMap) return 0;
  const pn=paidMap[a.ent]||0;
  if(!pn) return 0;
  const lleva=paidMap.cuentaDe;
  if(!lleva || !Object.prototype.hasOwnProperty.call(lleva,a.ent)) return pn;
  const m=lleva[a.ent];
  // Marca = id de la cuenta, o la cuenta misma si no tiene id (dos sin id no lo cargan las dos).
  return (m!==null&&typeof m==="object" ? m===a : m===a.id) ? pn : 0;
}
/* EL GASTO EN EFECTIVO LO LLEVA UN SOLO SOBRE (14/12/2026). El gasto dice «efectivo», no qué sobre, y cada
   uno se lo restaba entero: 20 y 30 con un gasto de 7 daban 36 en vez de 43. Es también el que recibe lo que
   entra sin decir cuál. Se elige por id y no por orden: la lista puede ir en otro orden en el otro móvil. */
function sobreDelGasto(accounts){
  const sobres=(accounts||[]).filter(isEfectivoEnt);
  return sobres.find(accDaily)||sobres.reduce(function(m,a){ return !m||a.id!=null&&(m.id==null||String(a.id)<String(m.id))?a:m; },null);
}
// Como `paidNetDeCuenta`: un mapa sin la marca (hecho a mano) se comporta como antes.
function gastoDeCuenta(a, spentMap){
  const v=(a&&spentMap&&spentMap[a.ent])||0, m=spentMap&&spentMap.sobre;
  if(!v||!m||!isEfectivoEnt(a)) return v;
  return (m.id!=null ? m.id===a.id : m===a) ? v : 0;
}
/* CUENTA CONECTADA CUYO BANCO NUNCA HA DADO SU SALDO (22/12/2026). Su `value` no es un saldo sino un
   hueco: restarle los gastos y los recibos del mes pintaba miles de euros en negativo como si fueran
   ciertos. Vale 0 y falta hasta la primera lectura buena. Leída alguna vez = `balSaldo`, o IBAN, uid o
   `balanceAt` (las de antes de ese rastro y las que eran extra del banco, que pasan a rancias sin él);
   tecleada, o del puente de TR = `saldoLeidoAt`. Cambiar su uso no toca ninguna de esas marcas. */
function cuentaSinLeer(a){
  return !!a&&a.balanceStale===true&&a.balSaldo==null&&!a.bankIban&&!a.bankUid&&!a.balanceAt&&!a.saldoLeidoAt;
}
/* Saldo que se PINTA de una cuenta. Diaria → fórmula TR. Efectivo → value − gastos propios
   (nadie re-ancla el sobre). Resto → value + paidNet, SIN restar gastos: las manuales sin OB
   las ajusta él a mano (decisión pendiente del dueño; NO ensanchar a «sin bankIban»). */
function saldoCuentaMostrada(a, o){
  o=o||{};
  if(!a||cuentaSinLeer(a)) return 0;
  const spentMap=o.spentByBank||{};
  const paidMap=o.paidNetByBank||{};
  const pn=paidNetDeCuenta(a, paidMap);
  if(typeof accDaily==="function" ? accDaily(a) : (a.role==="diario"||a.role==="ambos"||a.spendFrom)){
    return saldoCuentaGasto({
      value:a.value, injTR:o.injTR||0, spentOwn:gastoDeCuenta(a,spentMap),
      roundup:o.roundup||0, monthlyInvest:o.monthlyInvest||0,
      ambos:(typeof accRole==="function"?accRole(a)==="ambos":a.role==="ambos"), paidNet:pn
    });
  }
  var v=(a.value||0)+pn;
  if(isEfectivoEnt(a)) v-=gastoDeCuenta(a,spentMap);
  return v;
}
/* Crea el sobre si no existe. Valor inicial opcional. Lo mete en expenseBanks (presupuesto sí).
   El valor es lo que hay HOY en la cartera: lo pagado en metálico este mes antes de crearlo ya no está ahí.
   Sin sumárselo a la base, contar 100 después de gastar 20 enseñaba 80 (24/12/2026). Nace con la hora de lo
   contado, como un saldo tecleado: sin cuenta diaria, el cierre pendiente del mes pasado le restaba lo de antes. */
function ensureEfectivoAccount(state, initialValue){
  if(!state) return state;
  const accounts=(state.accounts||[]).slice();
  if(accounts.some(isEfectivoEnt)) return state;
  const v=(initialValue!=null && isFinite(Number(initialValue))) ? +Number(initialValue).toFixed(2) : 0;
  const sobre={ id:(typeof uid==="function"?uid():("ef-"+Date.now())), ent:"efectivo", name:"Efectivo", value:v, role:"fijos", saldoLeidoAt:new Date().toISOString() };
  accounts.push(sobre);
  const settings=Object.assign({}, state.settings||{});
  const eb=(settings.expenseBanks||[]).slice();
  if(eb.indexOf("efectivo")<0) eb.push("efectivo");
  settings.expenseBanks=eb;
  /* ⚠ Y SOLO GASTO DIARIO (13/9, hotfix suyo y de su padre: «el efectivo te lo crea de gasto
     diario y recibo… al editarlo no te da a elegir que solo sea para gasto diario»). Sin
     `dailyOnlyBanks` el sobre salía como «Gasto diario · Recibos»: en expenseBanks cuenta para el
     día a día y, con rol `fijos`, también para recibos. El efectivo no tiene recibos domiciliados. */
  const d0=(settings.dailyOnlyBanks||[]).slice();
  if(d0.indexOf("efectivo")<0) d0.push("efectivo");
  settings.dailyOnlyBanks=d0;
  const next=Object.assign({}, state, { accounts:accounts, settings:settings });
  sobre.value=+(2*v-saldoCuentaMostrada(sobre, insumosSaldoGasto(next))).toFixed(2);
  return next;
}
/* Borrar el sobre: no toca los gastos (siguen con ent efectivo); saca efectivo de expenseBanks.
   Si queda otro y hereda el gasto del mes, conserva el saldo que enseñaba (`conservaNetoDeBanco`). */
function removeEfectivoAccount(state, id){
  if(!state) return state;
  const accounts=(state.accounts||[]).filter(function(a){
    if(id && a.id===id) return false;
    if(!id && isEfectivoEnt(a)) return false;
    return true;
  });
  const settings=Object.assign({}, state.settings||{});
  settings.expenseBanks=(settings.expenseBanks||[]).filter(function(e){ return e!=="efectivo"; });
  settings.dailyOnlyBanks=(settings.dailyOnlyBanks||[]).filter(function(e){ return e!=="efectivo"; });
  return conservaNetoDeBanco(state, Object.assign({}, state, { accounts:accounts, settings:settings }));
}
/* Saqué del cajero: traspaso neutro en el banco + sube el sobre.
   El saque resta UNA vez. En la cuenta de gasto diario ya lo hace el propio apunte, que cuenta en su saldo como
   cualquier cargo: bajar además su value quitaba 100 al sacar 50 (24/12/2026). En las demás el apunte no resta,
   así que baja el value de una cuenta del banco, salvo con IBAN: ahí el −€ lo trae la siguiente lectura. */
function applySaqueCajero(state, fromEnt, amount, id){
  if(!state || !fromEnt) return state;
  const amt=Math.abs(Number(amount)||0);
  if(!(amt>0)) return state;
  const st=applyEntradaEfectivo(state, amt, id), sube=st.accounts.find(function(a){ return (state.accounts||[]).indexOf(a)<0&&isEfectivoEnt(a); });
  const e={
    id:(typeof mcExpenseId==="function"?mcExpenseId():(typeof uid==="function"?uid():("cajero-"+Date.now()))),
    date:new Date().toISOString(),
    merchant:"Cajero",
    amount:amt,
    category:"traspaso",
    source:"manual",
    ent:fromEnt,
    noCard:true
  };
  const con=Object.assign({}, st, { expenses:[e].concat(st.expenses||[]) });
  const paga=pagaSaque(con, e);
  return Object.assign(con, { accounts:st.accounts.map(function(a){
    if(a===sube) return saqueApunta(a, e);
    // Un movimiento real que el banco aún no trae: la marca sigue valiendo (`conValor`; puede ser OB por `bankUid`).
    return paga&&a===paga ? saqueApunta(conValor(a, +((a.value||0)-amt).toFixed(2)), e) : a;
  }) });
}
/* ¿El apunte `e` baja ya por sí solo lo que se ve de la cuenta `a`? Se mira lo pintado y no solo el rol: con el
   mes ya cerrado por otro móvil (`ahoraDelSaldo`) el apunte no resta. */
function saqueRestaSolo(state, a, e){
  if(!accDaily(a)) return false;
  const sin=(state.expenses||[]).filter(function(x){ return x&&x.id!==e.id; });
  const ve=function(exps){ return saldoCuentaMostrada(a, insumosSaldoGasto(Object.assign({}, state, {expenses:exps}))); };
  return Math.abs(ve(sin)-ve([e].concat(sin)))>0.005;
}
// La cuenta a mano a la que hay que bajarle el `value` por el saque `e`, o null si ya resta solo o lo trae el banco.
function pagaSaque(state, e){
  const suyas=state.accounts.filter(function(a){ return a.ent===e.ent && !isEfectivoEnt(a); }), diaria=suyas.find(accDaily);
  if(diaria && saqueRestaSolo(state, diaria, e)) return null;
  // Con dos cuentas a mano del mismo banco bajaban las dos: baja la que lleva los recibos, o la primera.
  const sinIban=suyas.filter(function(a){ return !a.bankIban; });
  return sinIban.find(accDaily)||sinIban.find(function(a){ return llevaNetoDeBanco(state.accounts, a); })||sinIban[0]||null;
}
/* EL SAQUE QUEDA APUNTADO EN LAS CUENTAS QUE MOVIÓ (25/12/2026): el sobre que subió y, si hubo, la cuenta a mano que
   bajó. Va en la cuenta y no en el gasto porque la tabla de gastos no tiene dónde guardarlo, y porque la cuenta
   viaja entera entre móviles: el saldo y su apunte llegan siempre juntos y nadie lo mueve dos veces.
   `v` lo ya aplicado, `k` su lápida, `ent` y `d` banco y día. Los 60 últimos: más atrás no se corrigen saques. */
function saqueApunta(a, e, v){
  const m=Object.assign({}, a.saques), q=m[e.id]&&m[e.id].q;
  m[e.id]=Object.assign({v:v!=null?v:e.amount, k:expenseDeletionKey(e), ent:e.ent||"", d:e.date}, q?{q:1}:null);
  const ks=Object.keys(m);
  if(ks.length>60) ks.sort(function(x,y){ return dateMs(m[x].d)-dateMs(m[y].d); }).slice(0, ks.length-60).forEach(function(k){ delete m[k]; });
  return Object.assign({}, a, {saques:m});
}
/* BORRAR O CORREGIR UN SAQUE DEVUELVE LO SUYO AL SOBRE (25/12/2026). Al restar una sola vez, borrar el de 50 devolvía
   los 50 al banco y el sobre se los quedaba: dinero inventado. Pasa por el `set` de la app y no por cada botón: así
   vale igual para borrar, deshacer, corregir, cambiar de banco o lo que llegue del otro móvil, y repetirlo no mueve
   nada. Un saque sin apuntar (los de antes) no se toca. Si la fila falta sin lápida, la lista está a medias.
   LA FILA BORRADA EN EL OTRO MÓVIL TAMBIÉN SE QUITA DE AQUÍ: la unión de gastos solo suma, así que seguía en la
   lista y el banco la restaba mientras el sobre ya había bajado (950/100: 50 menos). Solo la de un saque apuntado y
   con su lápida; en la nube no se borra nada, y si lo deshacen vuelve con la lectura. Al corregir el importe pasaba
   igual: quedaban la versión vieja y la nueva, y el banco restaba las dos.
   Al bajar la nube, `prev` es lo que había aquí: si este móvil ya cerró el mes con el saque dentro del saldo a mano,
   el sobre que baja, donde el otro ya lo devolvió, dejaba 950/100. El sobre se queda con lo que el banco pagó (`q`). */
function saquesAlDia(state, prev){
  const cuentas=(state&&state.accounts)||[];
  if(!cuentas.some(function(a){ return a&&a.saques; })) return state;
  const delSet=expenseDeletedSet(state), filas=new Map(), ids=new Set();
  cuentas.forEach(function(a){ if(a&&a.saques) Object.keys(a.saques).forEach(function(id){ ids.add(id); }); });
  const fuera=new Set();
  (state.expenses||[]).forEach(function(e){
    if(!e||!ids.has(e.id)) return;
    if(!expenseIsTombstoned(e, delSet)) filas.set(e.id, e);
    // Con SU clave: una lápida antigua, sin id, puede ser de otro igual y el sobre tampoco se mueve por ella.
    else if(delSet&&delSet[expenseDeletionKey(e)]) fuera.add(e);
  });
  // Corregido, las cuentas llegan antes que la fila nueva: se escribe con lo apuntado en ellas. Sin ella, un mes que se cerrase justo ahí no lo restaba.
  const corregida=function(e){
    if(filas.has(e.id)) return null;
    const a=cuentas.find(function(c){ const y=c&&c.saques&&c.saques[e.id]; return y&&y.v>0&&!delSet[y.k]; }), y=a&&a.saques[e.id];
    const n=y&&Object.assign({}, e, {amount:y.v, date:y.d, ent:y.ent||undefined});
    if(!n||expenseDeletionKey(n)!==y.k) return null;
    filas.set(n.id, n);
    return n;
  };
  if(fuera.size) state=Object.assign({}, state, {expenses:state.expenses.map(function(e){ return fuera.has(e)?corregida(e):e; }).filter(Boolean)});
  const mas=function(a, x){ return x ? conValor(a, +((a.value||0)+x).toFixed(2)) : a; };
  let accounts=cuentas;
  if(prev&&prev.trAnchor) fuera.forEach(function(e){
    const suyas=accounts.filter(function(a){ return a.ent===e.ent&&!isEfectivoEnt(a); }), diaria=suyas.find(accDaily);
    const era=diaria&&(prev.accounts||[]).find(function(a){ return a.id===diaria.id; });
    if(!era||diaria.bankIban||era.value!==diaria.value||mkOf(new Date(e.date))>=prev.trAnchor||suyas.some(function(a){ return a.saques&&a.saques[e.id]; })) return;
    accounts=accounts.map(function(a){
      const y=isEfectivoEnt(a)&&a.saques&&a.saques[e.id];
      return !y||y.q||y.v===e.amount ? a : Object.assign({}, mas(a, e.amount-y.v), {saques:Object.assign({}, a.saques, {[e.id]:Object.assign({}, y, {q:1})})});
    });
  });
  const cambia=function(vieja, nueva){ accounts=accounts.map(function(a){ return a===vieja?nueva:a; }); };
  ids.forEach(function(id){
    const fila=filas.get(id), nuevoK=fila&&expenseDeletionKey(fila);
    const toca=accounts.filter(function(a){
      const y=a&&a.saques&&a.saques[id];
      return y&&(fila ? y.k!==nuevoK||y.v!==fila.amount||y.ent!==(fila.ent||"")||y.d!==fila.date : y.v!==0&&delSet&&delSet[y.k]);
    });
    if(!toca.length) return;
    const antes=function(y){ return {id:id, date:y.d, amount:y.v, merchant:"Cajero", category:"traspaso", source:"manual", ent:y.ent||undefined, noCard:true}; };
    const n=fila?fila.amount:0, foto=accounts;
    const restaba=function(a, y){ return y.v!==0&&saqueRestaSolo(state, a, antes(y)); };
    toca.forEach(function(a){
      const y=a.saques[id], ent=fila?fila.ent||"":y.ent, suyas=foto.filter(function(b){ return b.ent===y.ent&&!isEfectivoEnt(b); }), diaria=suyas.find(accDaily);
      const solo=!!diaria&&restaba(diaria, y), e=fila||Object.assign(antes(y), {amount:0});
      const apunta=function(b){ return fila ? saqueApunta(b, e, n) : Object.assign({}, b, {saques:Object.assign({}, b.saques, {[id]:Object.assign({}, y, {v:0}, solo?{s:1}:null)})}); };
      if(!isEfectivoEnt(a)){
        // La cuenta que pagó, mientras el saque sea de su banco. Lo que ya baja el propio apunte (pasó a ser la diaria) no se devuelve otra vez, y con IBAN lo trae el banco.
        const tenia=a.ent!==y.ent||restaba(a, y)?0:y.v, debe=!fila||a.ent!==ent||saqueRestaSolo(state, a, fila)?0:n;
        cambia(a, apunta(a.bankIban?a:mas(a, tenia-debe)));
        return;
      }
      const pagada=suyas.some(function(b){ return b.saques&&b.saques[id]; });
      /* Mes ya cerrado en una cuenta a mano: el saque está dentro de su saldo y el banco no lo devuelve. Bajar el
         sobre haría desaparecer el dinero, así que se queda (`q`, para que deshacer tampoco lo suba). */
      const quieto=!!y.q||(y.v!==0&&!pagada&&!solo&&(diaria?!diaria.bankIban:suyas.some(function(b){ return !b.bankIban; })));
      const b=apunta(quieto?a:mas(a, n-y.v));
      if(quieto) b.saques[id].q=1;
      cambia(a, b);
      /* Otro banco, u otro mes en el que el apunte ya no resta: lo paga quien toque ahora, si no lo ha pagado ya.
         `s`: lo restaba el propio apunte cuando se devolvió. Al pasarlo de mes en el otro móvil, la lápida llega antes
         que la fila nueva: sin recordarlo, volvía al sobre y no lo pagaba nadie (1.000/150). */
      if(!fila||!n||quieto||(ent===y.ent&&!solo&&!y.s)) return;
      const paga=pagaSaque(Object.assign({}, state, {accounts:accounts}), fila);
      if(paga&&!(paga.saques&&paga.saques[id])) cambia(paga, saqueApunta(mas(paga, -n), fila));
    });
  });
  return accounts===cuentas ? state : Object.assign({}, state, {accounts:accounts});
}
/* Entró efectivo (propina, te devuelven…): solo sube UN sobre, el de la ficha abierta o, si no se dice (o se
   borró mientras), el que lleva el gasto (`sobreDelGasto`). Con dos, uno de cada móvil o «Cartera» y «Hucha», subían los dos: entrar 5
   sumaba 10 (14/12/2026). */
function applyEntradaEfectivo(state, amount, id){
  if(!state) return state;
  const amt=Math.abs(Number(amount)||0);
  if(!(amt>0)) return state;
  let st=ensureEfectivoAccount(state, 0);
  const sobres=st.accounts.filter(isEfectivoEnt),sobre=sobres.find(function(a){ return a.id===id; })||sobreDelGasto(sobres);
  const accounts=st.accounts.map(function(a){
    if(a!==sobre) return a;
    return conValor(a, +((a.value||0)+amt).toFixed(2));
  });
  return Object.assign({}, st, { accounts:accounts });
}
// La pareja solo ofrece una pregunta. La decisión pertenece a la persona, nunca al nombre del comercio.
const ownTransferRecent=new WeakMap();
async function expenseSourcePatch(sdk,owner,e,patch,snapshot){
  const cols='user_id,id,source,fecha,importe,comercio,cat',keys=cols.split(',');
  const read=snapshot?{data:[snapshot]}:await expenseCloudEq(sdk.from('expenses').select(cols),owner,e);
  if(read.error)return read;
  const data=[];
  for(let row of read.data||[]){
    if(!isExpenseUuid(row.id)||row.user_id!==owner||!keys.every(function(k){return Object.prototype.hasOwnProperty.call(row,k);}))return {data:[],error:new Error("expense snapshot unavailable")};
    for(let attempt=0;attempt<2;attempt++){
    let source=patch.source;
    if(/#ownno(?:#|$)/.test(row.source)&&!/#ownno(?:#|$)/.test(source))source=source.replace(/(#n\d+)$/,"#ownno$1");
    if(/#ownno(?:#|$)/.test(row.source)&&!/#ownno(?:#|$)/.test(source))source+="#ownno";
    if(!await obConfirmedCanUpload(e,owner,sdk))return {data:[],error:new Error("expense owner changed")};
    // La categoría también pertenece a la foto: un NO concurrente nunca autoriza pisar otra decisión.
    let q=sdk.from('expenses').update(Object.assign({},patch,{source:source}));
    keys.forEach(function(k){q=row[k]===null?q.is(k,null):q.eq(k,row[k]);});
    const result=await q.select('id');
    if(result.error)return result;
    if(Array.isArray(result.data)&&result.data.length===1&&result.data[0].id===row.id){
      if(!await obConfirmedCanUpload(e,owner,sdk))return {data:[],error:new Error("expense owner changed")};
      data.push(result.data[0]);break;
    }
    if(!Array.isArray(result.data)||result.data.length)return {data:[],error:new Error("expense source unconfirmed")};
    if(attempt)return {data:[],error:new Error("expense source conflict")};
    const fresh=await sdk.from('expenses').select(cols).eq('user_id',owner).eq('id',row.id).maybeSingle(),next=fresh.data;
    if(fresh.error||!next||/#ownno(?:#|$)/.test(row.source)||(String(next.source).match(/#ownno(?=#|$)/g)||[]).length!==1
      ||next.source.replace(/#ownno(?=#|$)/g,'')!==row.source
      ||!keys.filter(function(k){return k!=='source';}).every(function(k){return Object.prototype.hasOwnProperty.call(next,k)&&row[k]===next[k];}))return {data:[],error:fresh.error||new Error("expense source conflict")};
    row=next;
    }
  }
  return {data:data,error:data.length?null:new Error("expense source unavailable")};
}
function ownTransferCents(e){
  const n=e&&e.amount,c=Math.round(n*100);
  return typeof n==="number"&&Number.isFinite(n)&&Number.isSafeInteger(c)&&Math.abs(n*100-c)<0.000001?c:null;
}
const INCOME_OWN_TRANSFER_COLS="id,user_id,source,cat,fecha,importe,comercio,nota,ob_name";
function incomeOwnTransferSession(session,owner){
  return !!session&&!!session.user&&mcDataUid(session)===owner&&(session.expires_at==null||Number.isFinite(Number(session.expires_at))&&Number(session.expires_at)*1000>Date.now());
}
function incomeOwnTransferExcluded(s,e){
  return /\bbizum\b/.test(recNorm([e.merchant,e.note,e.concept,e.obName].join(" ")))
    ||esNomina(Object.assign({},e,{category:"ingreso",concept:[e.concept,e.obName].join(" ")}),nominaFlowsOf(s));
}
function incomeOwnTransferPending(e){return !!e&&(!!e.notePending||!!(e.catStale&&e.catStale.length)||!!(e.uuidPreserved&&Object.prototype.hasOwnProperty.call(e.uuidPreserved,"category")));}
function incomeOwnTransferEligible(s,e,context){
  if(!s||!s._historyOwner||!ownTransferBankRow(s,e,context)||!(ownTransferCents(e)<0)||!["ingreso","traspaso"].includes(e.category)
    ||e.reciboId||e.debtId||e.goalId||e.metaPend||incomeOwnTransferPending(e)
    ||incomeOwnTransferExcluded(s,e)||withdrawalReceiptLink(s,e)||cargoDeRecibo(e,s)||expensePaymentRelationUI(s,e))return false;
  const rows=(s.expenses||[]).filter(function(x){return x&&x.id===e.id;});
  return rows.length===1&&JSON.stringify(rows[0])===JSON.stringify(e);
}
function incomeOwnTransferPlan(s,e){
  if(!incomeOwnTransferEligible(s,e))return null;
  return {owner:s._historyOwner,incoming:JSON.parse(JSON.stringify(e)),category:e.category==="ingreso"?"traspaso":"ingreso",accounts:JSON.stringify(s.accounts||[]),flows:JSON.stringify(s.flows||[])};
}
function incomeOwnTransferPlanValid(s,p,after,context){
  if(!s||!p||!p.incoming||s._historyOwner!==p.owner||JSON.stringify(s.accounts||[])!==p.accounts||JSON.stringify(s.flows||[])!==p.flows
    ||p.category!==(p.incoming.category==="ingreso"?"traspaso":"ingreso"))return false;
  const e=(s.expenses||[]).find(function(x){return x&&x.id===p.incoming.id;});
  if(!incomeOwnTransferEligible(s,e,context))return false;
  const snapshot=JSON.stringify(e);
  return snapshot===JSON.stringify(p.incoming)||!!after&&snapshot===JSON.stringify(Object.assign({},p.incoming,{category:p.category}));
}
function incomeOwnTransferPeer(s,p,after){
  const deleted=expenseDeletedSet(s);
  if(!incomeOwnTransferPlanValid(s,p,after,{deleted:deleted})||p.category!=="traspaso")return null;
  const view=Object.assign({},s,{expenses:s.expenses.map(function(e){return e.id===p.incoming.id?Object.assign({},e,{category:"traspaso"}):e;})});
  const context=ownTransferIndex(view,p.incoming,deleted);
  const candidates=ownTransferNear(context,p.incoming).filter(function(e){return ownTransferBankRow(view,e,context);});
  if(candidates.length!==1||incomeOwnTransferPending(candidates[0])||incomeOwnTransferExcluded(s,candidates[0]))return null;
  const outgoing=candidates[0];
  const incomingCandidates=ownTransferNear(context,outgoing).filter(function(e){return ownTransferBankRow(view,e,context);});
  if(incomingCandidates.length!==1||incomingCandidates[0].id!==p.incoming.id)return null;
  const plan=ownTransferPlan(view,outgoing,context);
  return plan&&plan.incoming.id===p.incoming.id?plan:null;
}
function incomeOwnTransferRowMatches(e,r,owner){
  return !!r&&INCOME_OWN_TRANSFER_COLS.split(',').every(function(k){return Object.prototype.hasOwnProperty.call(r,k);})
    &&ownTransferRowMatches(e,r,owner)&&(r.nota||"")===(e.note||"")&&(r.ob_name||"")===(e.obName||"");
}
function incomeOwnTransferWriteValid(s,p,peer,after){
  if(!peer)return incomeOwnTransferPlanValid(s,p,after);
  if(p.category!=="traspaso"||!incomeOwnTransferPlanValid(s,p,true))return false;
  const incoming=(s.expenses||[]).find(function(e){return e.id===p.incoming.id;}),outgoing=(s.expenses||[]).find(function(e){return e.id===peer.outgoing.id;});
  return !!incoming&&incoming.category==="traspaso"&&!!outgoing&&!incomeOwnTransferPending(outgoing)&&!incomeOwnTransferExcluded(s,outgoing)
    &&JSON.stringify(peer.incoming)===JSON.stringify(Object.assign({},p.incoming,{category:"traspaso"}))
    &&(after?ownTransferOutgoingValid(s,peer,"yes"):JSON.stringify(incomeOwnTransferPeer(s,p,true))===JSON.stringify(peer));
}
function applyIncomeOwnTransfer(s,p,at,ack){
  if(!incomeOwnTransferPlanValid(s,p,!!ack)||ack&&!incomeOwnTransferRowMatches(Object.assign({},p.incoming,{category:p.category}),ack,p.owner))return s;
  let changed=false;
  const expenses=s.expenses.map(function(e){if(e.id!==p.incoming.id)return e;const next=Object.assign({},e,{category:p.category});ownTransferRecent.set(next,at);changed=true;return next;});
  return changed?Object.assign({},s,{expenses:expenses}):s;
}
function ownTransferDay(e){
  const ms=Date.parse(e&&e.date);if(!Number.isFinite(ms))return NaN;
  const p=madridYmdParts(ms);return Date.UTC(p.y,p.m-1,p.d)/86400000;
}
function ownTransferAccount(s,e){
  if(!e||!e.obAcc||!e.ent)return null;
  const a=(s.accounts||[]).filter(function(x){return x&&x.ent===e.ent&&[x.bankIban,x.bankUid].filter(Boolean).map(String).includes(String(e.obAcc));});
  if(a.length) return a.length===1?a[0]:null;
  /* La cuenta que no sabe su IBAN (Trade Republic por su puente, que no lo trae) es la del banco si es la
     ÚNICA de ese banco y ninguna otra declara uno (fallo de la pareja, 02/12/2026: su traspaso de CaixaBank
     a TR contaba como ingreso y «Es un traspaso entre mis cuentas» no salía; tuvo que borrar la fila).
     Con un IBAN declarado que no casa, el movimiento es de otra cuenta y sigue sin ser tuyo. */
  const delBanco=(s.accounts||[]).filter(function(x){return x&&x.ent===e.ent;});
  return delBanco.length===1&&!delBanco[0].bankIban&&!delBanco[0].bankUid?delBanco[0]:null;
}
// El índice vive solo durante esta consulta: un guardado vuelve a comprobar el estado fresco.
// Los UUID se cuentan en TODO el histórico, incluso cuando su otra copia tiene otro importe.
function ownTransferIndex(s,e,deleted){
  const ids=new Map(),buckets=new Map(),days=new Map(),amount=Math.abs(ownTransferCents(e));
  (s.expenses||[]).forEach(function(x){
    if(!x)return;
    const previous=ids.get(x.id);ids.set(x.id,{row:x,count:previous?previous.count+1:1});
    const cents=ownTransferCents(x);if(cents===null||!amount||Math.abs(cents)!==amount)return;
    const day=ownTransferDay(x);days.set(x,day);if(!Number.isFinite(day))return;
    let banks=buckets.get(cents);if(!banks){banks=new Map();buckets.set(cents,banks);}
    let dates=banks.get(x.ent);if(!dates){dates=new Map();banks.set(x.ent,dates);}
    const rows=dates.get(day)||[];rows.push(x);dates.set(day,rows);
  });
  return {ids:ids,buckets:buckets,days:days,deleted:deleted===undefined?expenseDeletedSet(s):deleted};
}
// La misma ventana que el traspaso que se reconoce solo (`TRASPASO_VENTANA_DIAS`, 08): con dos, uno se ofrecía y el otro no.
function ownTransferNear(context,e){
  const banks=context.buckets.get(-ownTransferCents(e)),day=context.days.has(e)?context.days.get(e):ownTransferDay(e),rows=[];
  if(!banks||!Number.isFinite(day))return rows;
  banks.forEach(function(dates,bank){if(bank!==e.ent)for(let d=day-TRASPASO_VENTANA_DIAS;d<=day+TRASPASO_VENTANA_DIAS;d++){
    const found=dates.get(d);if(found)found.forEach(function(x){rows.push(x);});
  }});
  return rows;
}
function ownTransferBankRow(s,e,context){
  return !!e&&isExpenseUuid(e.id)&&["ob","ob-hist"].includes(e.source)&&!e.possibleDup&&!e.obPending&&!e.renamePending&&!e.expenseEditPending
    &&!!ownTransferAccount(s,e)&&Number.isFinite(context&&context.days&&context.days.has(e)?context.days.get(e):ownTransferDay(e))
    &&!expenseIsTombstoned(e,context?context.deleted:expenseDeletedSet(s));
}
function ownTransferPair(s,e,context){
  if(!s||!s._historyOwner||!e||!(ownTransferCents(e)>0))return null;
  context=context||ownTransferIndex(s,e);
  if(!ownTransferBankRow(s,e,context)||e.ownTransferRejected
    ||["traspaso","ingreso","deudas","inversion"].includes(e.category)||e.reciboId||e.debtId||e.goalId||e.metaPend
    ||withdrawalReceiptLink(s,e)||cargoDeRecibo(e,s)||expensePaymentRelationUI(s,e))return null;
  const same=context.ids.get(e.id);
  if(!same||same.count!==1||JSON.stringify(same.row)!==JSON.stringify(e))return null;
  const peers=ownTransferNear(context,e).filter(function(x){return x.category==="traspaso"&&!x.reciboId&&!x.debtId&&!x.goalId&&ownTransferBankRow(s,x,context);});
  if(peers.length!==1||context.ids.get(peers[0].id).count!==1)return null;
  // Una entrada tampoco se puede prestar a dos salidas, aunque una ya esté corregida o rechazada.
  if(ownTransferNear(context,peers[0]).filter(function(x){return ownTransferBankRow(s,x,context);}).length!==1)return null;
  return peers[0];
}
function ownTransferPlan(s,e,context){
  const peer=ownTransferPair(s,e,context);if(!peer)return null;
  return {owner:s._historyOwner,outgoing:JSON.parse(JSON.stringify(e)),incoming:JSON.parse(JSON.stringify(peer)),accounts:JSON.stringify(s.accounts||[])};
}
function ownTransferPlanValid(s,p){
  if(!s||!p||s._historyOwner!==p.owner||JSON.stringify(s.accounts||[])!==p.accounts)return false;
  const peer=ownTransferPair(s,p.outgoing);
  return !!peer&&JSON.stringify(peer)===JSON.stringify(p.incoming);
}
function ownTransferOutgoingValid(s,p,decision){
  if(!s||!p||s._historyOwner!==p.owner)return false;
  const rows=(s.expenses||[]).filter(function(e){return e.id===p.outgoing.id;});
  if(rows.length!==1)return false;
  // El ACK no autoriza una salida vinculada después del envío: el recibo vive fuera de expenses.
  if(!ownTransferBankRow(s,rows[0])||withdrawalReceiptLink(s,rows[0])||cargoDeRecibo(rows[0],s)||expensePaymentRelationUI(s,rows[0]))return false;
  const snapshot=JSON.stringify(rows[0]);
  return snapshot===JSON.stringify(p.outgoing)||["yes","no"].includes(decision)&&snapshot===JSON.stringify(Object.assign({},p.outgoing,decision==="yes"?{category:"traspaso"}:{ownTransferRejected:true}));
}
/* La nube guarda «otros» y la app enseña la categoría que deduce del comercio (`expenseFromRow`): se compara
   lo que se ve con lo que se ve, como en la retirada (#937, 08/12/2026). Con la cruda, «Es un traspaso entre
   mis cuentas» fallaba siempre en esas filas. Los UPDATE siguen atados a la fila cruda leída. */
function ownTransferRowMatches(e,r,owner){
  return !!r&&r.user_id===owner&&r.id===e.id&&isExpenseUuid(r.id)&&r.source===expenseSourceForCloud(e)
    &&resolveCategory(r.cat,r.comercio||"")===e.category&&Date.parse(r.fecha)===Date.parse(e.date)&&Number(r.importe)===e.amount&&r.comercio===e.merchant;
}
function applyOwnTransferDecision(s,p,decision,at,ack){
  if(!["yes","no"].includes(decision))return s;
  const expected=p&&Object.assign({},p.outgoing,decision==="yes"?{category:"traspaso"}:{ownTransferRejected:true});
  if(ack?(!ownTransferOutgoingValid(s,p,decision)||!ownTransferRowMatches(expected,ack,p.owner)):!ownTransferPlanValid(s,p))return s;
  return Object.assign({},s,{expenses:s.expenses.map(function(e){
    if(e.id!==p.outgoing.id)return e;
    const next=Object.assign({},e,decision==="yes"?{category:"traspaso"}:{ownTransferRejected:true});
    if(decision==="yes")ownTransferRecent.set(next,at);
    return next;
  })});
}
// La persona reconoce esta salida concreta; no inferirlo del nombre ni recategorizar historia.
function withdrawalReceiptLink(state,e){
  if(!state||!e) return null;
  const date=diaMadrid(e.date),ym=Number(date.slice(0,4))*12+Number(date.slice(5,7));
  // Se mira el vínculo durable, aunque el feed local ya no lo acredite. B puede no tener feed;
  // deshacer por la puerta existente elimina esta misma prueba de los metadatos compartidos.
  return (state.fixed||[]).find(function(f){
    return fixedPaymentClaveDe(f,ym,e)!=null;
  })||null;
}
function canRecognizeWithdrawal(e,state){
  const eligible=!!(e && (e.source==="ob"||e.source==="ob-hist") && e.ent && e.ent!=="efectivo"
    && Number.isFinite(e.amount) && e.amount>0 && !e.possibleDup && !e.debtId
    && e.category!=="deudas" && e.category!=="inversion");
  if(!eligible||!state) return eligible;
  const matches=(state.expenses||[]).filter(function(x){ return x.id===e.id; });
  if(matches.length!==1) return false;
  const current=matches[0];
  // El cargo de un recibo tampoco: como retirada sumaría al efectivo lo que el recibo ya restó.
  return canRecognizeWithdrawal(current)&&!withdrawalReceiptLink(state,current)&&!cargoDeRecibo(current,state)
    &&(current.category===e.category||current.category==="traspaso")
    &&withdrawalRowMatches(e,{id:current.id,source:expenseSourceForCloud(current),fecha:current.date,importe:current.amount,comercio:current.merchant});
}
function withdrawalRowMatches(e, row){
  if(!row)return false;
  var source=expenseSourceForCloud(e),remote=row.source,localRef=bankRefDeSource(source),remoteRef=bankRefDeSource(remote);
  // La fila anterior a #ref sigue siendo la misma UUID. Dos referencias conocidas no se sustituyen.
  if(localRef&&remoteRef&&localRef!==remoteRef)return false;
  if(/^ob(?:-hist)?:/.test(source)&&/^ob(?:-hist)?:/.test(remote)){
    if((/#ref/.test(source)&&!localRef)||(/#ref/.test(remote)&&!remoteRef))return false;
    source=source.replace(/#ref[^#]*/,"");remote=remote.replace(/#ref[^#]*/,"");
    // Añadir #acc no invalida el mismo UUID legacy; dos cuentas conocidas sí se distinguen.
    const localAcc=bankRefDeSource(source,"acc"),remoteAcc=bankRefDeSource(remote,"acc");
    if(localAcc&&remoteAcc&&localAcc!==remoteAcc)return false;
    if((/#acc/.test(source)&&!localAcc)||(/#acc/.test(remote)&&!remoteAcc))return false;
    source=source.replace(/#acc[^#]*/,"");remote=remote.replace(/#acc[^#]*/,"");
  }
  return !!(row.id===e.id && remote===source
    && Number(row.importe)===e.amount && Date.parse(row.fecha)===Date.parse(e.date)
    && row.comercio===e.merchant);
}
function applyRecognizedWithdrawal(state, expense, confirmedAt){
  const rows=state.expenses||[];
  const matches=rows.filter(function(e){ return e.id===expense.id; });
  if(matches.length!==1 || !canRecognizeWithdrawal(matches[0],state)) return state;
  const current=matches[0];
  if(current.amount!==expense.amount || current.date!==expense.date || current.merchant!==expense.merchant
     || expenseSourceForCloud(current)!==expenseSourceForCloud(expense)
     || (current.category!==expense.category && current.category!=="traspaso")) return state;
  if(current.category==="traspaso") return state;
  // Solo blinda lecturas arrancadas antes del ACK, sin vetar una corrección posterior del móvil B.
  return Object.assign({},state,{expenses:rows.map(function(e){ return e===current
    ? Object.assign({},e,{category:"traspaso",withdrawalConfirmedAt:confirmedAt}) : e; })});
}
function reconcileConfirmedWithdrawal(state, expense, ack, confirmedAt){
  if(!ack || ack.cat!=="traspaso" || !withdrawalRowMatches(expense,ack)) return state;
  const matches=(state.expenses||[]).filter(function(e){ return e.id===expense.id; });
  if(matches.length!==1) return state;
  const current=matches[0], recibo=withdrawalReceiptLink(state,current);
  /* La marca que el efecto del #796 (`marcarCargosEnlazados`) le pone a la fila cuando llega la
     prueba de pago con el UPDATE en vuelo es consecuencia de ESE vínculo, no otra identidad: cambia
     el `source` (~recibo.<id>) y la hacía «cargo de recibo», así que la retirada confirmada no se
     aplicaba (CI beta 283, retirada-bancaria «vínculo bajado»). Se compara sin ella y se va con la
     prueba; sin prueba el efecto ya no la vuelve a poner. */
  const marcada=!!(recibo&&current.reciboId&&current.reciboId===recibo.id);
  const igual=marcada?Object.assign({},current,{reciboId:undefined}):current;
  if(!canRecognizeWithdrawal(current) || (current.category!==expense.category && current.category!=="traspaso")
    || !withdrawalRowMatches(expense,{id:current.id,source:expenseSourceForCloud(igual),fecha:current.date,importe:current.amount,comercio:current.merchant})) return state;
  let next=state;
  if(recibo){
    // Solo un UPDATE confirmado permite deshacer el vínculo que llegó durante su envío.
    // Se sincronizan metadatos por la misma puerta de Deshacer, sin tocar dinero ni otros pagos.
    if(ack.withdrawalUpdated!==true) return state;
    const ds=diaMadrid(current.date),y=Number(ds.slice(0,4)),m=Number(ds.slice(5,7));
    next=linkFixedPayment(state,current.id,null,y,m,new Date(y,m,0).getDate());
    if(marcada&&typeof desmarcarCargoEnlazado==="function"){
      const d=desmarcarCargoEnlazado(next,current.id,recibo.id,state); if(d) next=d.state;
    }
  }
  return applyRecognizedWithdrawal(next,expense,confirmedAt);
}
function sinTrDelBanco(ob){ return ob.filter(function(o){ return !(o&&(o.ent||entFromAspsp(o.aspsp))==="trade_republic"); }); }
/* EFECTIVO REAL DE TRADE REPUBLIC (availableCash) → base guardada de su cuenta.
   Lo usan los DOS botones que hablan con el puente nativo: la tarjeta de TR y el sincronizador
   general. Antes cada uno tenía un contrato distinto: la tarjeta aplicaba `cash` y el general lo
   tiraba, así que el saldo solo cuadraba al volver a sincronizar por Open Banking.
   Sella `lastTrCash`, la fecha del EFECTIVO: el puente puede traer las posiciones sin él, y con `lastTrSync`
   a solas mandaba en un saldo que no había dado (22/12/2026). Un 0 leído es un dato y sella igual. Sin
   efectivo no se renueva; si no había ninguna fecha queda 0, «no lo trae», y manda el banco (`trEfectivoAt`, 08). */
function applyTrCash(state, cash, totals){
  if(!state) return state;
  if(cash==null || !isFinite(Number(cash))) return state.lastTrCash==null?Object.assign({},state,{lastTrCash:0}):state;
  if(!totals) return state;
  const shown=Number(cash);
  const accounts=state.accounts||[];
  // Hora de esta lectura: «¿Te llega?» sabe así que lo cobrado antes ya está en el saldo
  // (`saldoLeidoDelBanco`, revisión t3 R4: sin ella un recibo ya cobrado en TR se restaba otra vez).
  const ahora=Date.now(), leido=new Date(ahora).toISOString();
  const hasTR=accounts.some(function(a){ return a.ent==="trade_republic"; });
  // Con el sello de esta lectura, las cuotas sin día dejan de sumarse al pintar (`cuotasSinDiaEnElSaldo`, 07).
  const dia=ahoraDelSaldo(state), sinDia=function(s){ return cuotasSinDiaEnElSaldo(s,"trade_republic",dia.getFullYear(),dia.getMonth()+1,dia.getDate()); };
  const deMas=hasTR ? sinDia(state)-sinDia(Object.assign({},state,{accounts:accounts.map(function(a){ return a.ent==="trade_republic"?Object.assign({},a,{saldoLeidoAt:leido,anclaReglas:selloAncla(a.value,null,ahora)}):a; })})) : 0;
  const next=hasTR ? accounts.map(function(a){
    if(a.ent!=="trade_republic") return a;
    const pn=paidNetDeCuenta(a, totals.paidNetByBank)-(llevaNetoDeBanco(accounts, a)?deMas:0);
    const spentOwn=(totals.spentByBank&&totals.spentByBank[a.ent])||0;
    const stored=accDaily(a)
      ? valueDesdeSaldo({shown:shown,injTR:totals.injTR||0,spentOwn:spentOwn,roundup:totals.roundupThisMonth||0,monthlyInvest:totals.monthlyInvestThisMonth||0,ambos:accRole(a)==="ambos",paidNet:pn})
      : shown-pn;
    // Ancla con la regla de la 240 (`insumosSaldoGasto`): marca sin hora (`selloAncla`, 07). Sin ella, una TR que
    // antes sincronizó por Open Banking (`balSaldo`) cerraría con la regla vieja. La hora no es la del extracto,
    // así que no activa H3 (`lecturaDeSusRecibos` pide `t`). Sí lleva `ap`: es una lectura suya (`cuotaSinDiaComoAntes`, 07).
    return Object.assign({},a,{value:+stored.toFixed(2),saldoLeidoAt:leido,anclaReglas:selloAncla(+stored.toFixed(2),null,ahora)});
  }) : accounts.concat([{id:uid(),ent:"trade_republic",name:"Trade Republic",value:+shown.toFixed(2),note:"",saldoLeidoAt:leido}]);
  // Si TR también está por Open Banking, su efectivo es este mismo: sale de las cuentas del banco en el acto.
  // Se quedaba hasta la siguiente lectura buena, que con el permiso caducado no llega, y sumaba dos veces.
  const ob=state.obAccounts||[], otras=sinTrDelBanco(ob);
  return Object.assign({},state,{accounts:next,lastTrCash:Date.now()},otras.length<ob.length?{obAccounts:otras}:null);
}

/* Orden visual de Gastos. El banco muchas veces solo trae DÍA, no hora: inventar una hora para
   ordenar sería mentir. Se conserva el día y el usuario decide el orden dentro de ese día; los
   ids viven en settings para que viajen con la cuenta aunque `expenses` se guarde por separado. */
function sortExpensesForDisplay(expenses, state){
  const saved=((state&&state.settings)||{}).expenseOrder||{};
  const cache={};
  const pos=function(day,id){
    const list=saved[day];
    if(!Array.isArray(list)||!list.length) return null;
    if(!cache[day]){ const m={}; list.forEach(function(x,i){ m[x]=i; }); cache[day]=m; }
    return cache[day][id]!=null?cache[day][id]:Infinity;
  };
  /* EL DÍA DE CADA GASTO, UNA SOLA VEZ. `diaDeGasto` construye un `Date`, y un `sort` llama al
     comparador ~n·log n veces: Cursor lo midió con 5.000 gastos y salía **127 ms contra 7 ms** del
     `slice` de string que había antes — 18×. En un mes normal no se nota porque el sort va sobre la
     lista YA filtrada, pero con el filtro en «Todo» y su histórico entero sí rozaría.
     Con esto se calcula n veces en vez de n·log n y el coste vuelve a ser el de comparar strings. */
  const diaDe={};
  const dia=function(e){
    const k=e&&e.id;
    if(k==null) return diaDeGasto(e);
    if(diaDe[k]===undefined) diaDe[k]=diaDeGasto(e);
    return diaDe[k];
  };
  return (expenses||[]).slice().sort(function(a,b){
    const da=dia(a), db=dia(b);
    if(da!==db) return db.localeCompare(da);
    const pa=pos(da,a.id), pb=pos(db,b.id);
    if(pa!=null||pb!=null){ if(pa!==pb) return (pa==null?Infinity:pa)-(pb==null?Infinity:pb); }
    return dateMs(b.date)-dateMs(a.date);
  });
}
function moveExpenseWithinDay(state, fromId, toId){
  if(!state || !fromId || !toId || fromId===toId) return state;
  const byId={}; (state.expenses||[]).forEach(function(e){ if(e&&e.id) byId[e.id]=e; });
  const from=byId[fromId], to=byId[toId];
  /* El MISMO día que enseña la cabecera (local, `diaDeGasto`). Antes era el prefijo ISO del string
     guardado —UTC— así que un gasto de madrugada tenía una clave distinta de la de sus vecinos en
     pantalla: los dos `day` no coincidían, esta función devolvía el estado sin tocar y **arrastrarlo
     no hacía nada**. ⚠ El orden guardado (`settings.expenseOrder`) va indexado por esa clave: los
     días que él ya hubiera ordenado a mano Y tuvieran algo de madrugada pierden ese orden a mano y
     vuelven a salir por hora. Es una vez, y a cambio se puede reordenar. */
  const day=from&&diaDeGasto(from);
  if(!from||!to||day!==diaDeGasto(to)) return state;
  const ids=sortExpensesForDisplay((state.expenses||[]).filter(function(e){ return diaDeGasto(e)===day; }),state).map(function(e){ return e.id; });
  const i=ids.indexOf(fromId), j=ids.indexOf(toId); if(i<0||j<0) return state;
  ids.splice(i,1); ids.splice(j,0,fromId);
  const settings=Object.assign({},state.settings,{expenseOrder:Object.assign({},((state.settings||{}).expenseOrder)||{},{[day]:ids})});
  return Object.assign({},state,{settings:settings});
}
/* Cartera → Tus cuentas: una cuenta recién conectada vive en `obAccounts` hasta que el usuario
   elige su rol. No se puede meter en `accounts` solo para ordenarla: eso inventaría si paga recibos
   o gasto diario y podría mover presupuesto/saldos. El orden visual mezcla ambas listas mediante
   una clave estable, sin tocar el modelo financiero (rechazo real CaixaBank 2026-09-16). */
function accountOrderKeyOf(item, kind){
  if(kind==="ob") return "ob:"+String(item&&item.key||"");
  return String((item&&item.accountOrderKey)||("acc:"+String(item&&item.id||"")));
}
function accountRowsInOrder(state){
  const rows=(state&&state.accounts||[]).map(function(a){
    return {key:accountOrderKeyOf(a,"account"),kind:"account",item:a};
  }).concat((state&&state.obAccounts||[]).map(function(o){
    return {key:accountOrderKeyOf(o,"ob"),kind:"ob",item:o};
  }));
  const order=((state&&state.settings||{}).accountListOrder)||[];
  if(!Array.isArray(order)||!order.length) return rows;
  const byKey={}; rows.forEach(function(r){ byKey[r.key]=r; });
  const seen={}, out=[];
  order.forEach(function(k){ if(byKey[k]&&!seen[k]){ seen[k]=true; out.push(byKey[k]); } });
  rows.forEach(function(r){ if(!seen[r.key]) out.push(r); });
  return out;
}
/* UNA CLAVE POR CUENTA, AL CARGAR (revisión externa 15/11/2026, R8). Dos cuentas con la misma clave
   leían la misma lista de cierres: con 1.000 y 500 hoy, la gráfica de patrimonio daba 2.000 en los días
   pasados. Y desde la 233 una clave repetida no guarda cierres (`accountBalanceRows`), así que el error
   se quedaba congelado. Aquí cada cuenta (de `accounts`) que comparte clave recibe una propia:
   - TODAS las del choque, no «la de antes»: lo guardado bajo esa clave es de las dos mezclado y no se
     sabe de quién es cada día. Se queda donde está, sin borrar ni repartir; desde hoy cada una apunta
     el suyo y antes de su primer cierre la gráfica la mantiene con su saldo, como una cuenta nueva.
   - Una de banco aún sin rol (`obAccounts`) conserva la suya: es el uid que manda el banco.
   - Sin identificador («acc:», «ob:») no se toca: la 233 ya no le guarda cierres.
   - Lo que él puso con la clave vieja sigue valiendo: el orden de la lista (las nuevas donde estaba la
     vieja), la parte de la cuenta y, si la clave era el uid del banco («ob:»), ese uid en `bankUid`
     para que sus movimientos sigan siendo suyos (`accountOwnsMovement`).
   Idempotente: con las claves ya únicas devuelve el mismo objeto. La clave nueva sale del id y de una
   huella de lo que no cambia entre móviles (banco, nombre, rol, IBAN/uid), NO del puesto en la lista:
   con el puesto, dos móviles con las cuentas en otro orden cruzaban las claves y, con ellas, los
   cierres (revisión de dinero 234, H-B2). Dos cuentas idénticas en todo eso son intercambiables y el
   empate se resuelve por orden. */
function accountKeysHuella(a){
  const txt=[a.ent,a.name,a.role,a.bankIban,a.bankUid].map(function(x){ return x==null?"":String(x); }).join("|");
  let h=0x811c9dc5;
  for(let i=0;i<txt.length;i++){ h^=txt.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; }
  return ("0000000"+h.toString(16)).slice(-8);
}
function accountKeysUnicas(state){
  const accs=(state&&state.accounts)||[];
  if(accs.length<2&&!(accs.length&&(state.obAccounts||[]).length)) return state;
  const veces={};
  accountRowsInOrder(Object.assign({},state,{settings:null})).forEach(function(r){ veces[r.key]=(veces[r.key]||0)+1; });
  const choca=function(k){ return veces[k]>1&&k!=="acc:"&&k!=="ob:"; };
  if(!accs.some(function(a){ return choca(accountOrderKeyOf(a,"account")); })) return state;
  const usadas=Object.assign({},veces), nuevas={}, claveDe={};
  accs.map(function(a,i){ return {a:a,i:i,vieja:accountOrderKeyOf(a,"account"),huella:accountKeysHuella(a)}; })
    .filter(function(x){ return choca(x.vieja); })
    .sort(function(x,y){ return x.huella<y.huella?-1:x.huella>y.huella?1:x.i-y.i; })
    .forEach(function(x){
      const raiz="acc:"+String(x.a.id)+"~"+x.huella;
      let n=1, k=raiz;
      while(usadas[k]) k=raiz+"~"+(++n);
      usadas[k]=1; claveDe[x.i]=k; (nuevas[x.vieja]||(nuevas[x.vieja]=[])).push(k);
    });
  const accounts=accs.map(function(a,i){
    const k=claveDe[i];
    if(!k) return a;
    const vieja=accountOrderKeyOf(a,"account"), o=Object.assign({},a,{accountOrderKey:k});
    if(/^ob:./.test(vieja)&&!a.bankUid&&!a.bankIban) o.bankUid=vieja.slice(3);
    return o;
  });
  const st=state.settings||{}, settings=Object.assign({},st);
  // Si la vieja la sigue usando una de banco, esa se queda en su sitio, detrás de las nuevas.
  const deBanco={}; (state.obAccounts||[]).forEach(function(o){ deBanco[accountOrderKeyOf(o,"ob")]=true; });
  if(Array.isArray(st.accountListOrder)) settings.accountListOrder=st.accountListOrder.reduce(function(out,k){ return out.concat(nuevas[k]?nuevas[k].concat(deBanco[k]?[k]:[]):[k]); },[]);
  if(st.accountShare){
    const share=Object.assign({},st.accountShare);
    Object.keys(nuevas).forEach(function(v){ if(share[v]!=null) nuevas[v].forEach(function(k){ share[k]=share[v]; }); });
    settings.accountShare=share;
  }
  return Object.assign({},state,{accounts:accounts,settings:settings});
}
/* LA PARTE MÍA DE UNA CUENTA (14/10/2026). Una conjunta con la pareja contaba entera en el
   patrimonio: el saldo que la llenaron los dos salía como suyo y la gráfica de Inicio arrancaba
   ~4.300 € alta. El porcentaje vive en `settings.accountShare` y NO en la cuenta: las de Open
   Banking se reconstruyen en cada sincronización y una marca puesta en ellas se perdería. La
   clave es el IBAN cuando lo hay (sobrevive a reconectar el banco, que cambia el uid, y a darle
   rol a la cuenta); sin IBAN, la de orden de la fila. Sin entrada = 100 %: un estado viejo no
   cambia ni un céntimo. Solo mueve el PATRIMONIO; gastos, presupuesto y recibos no la miran. */
function accountIbanKey(iban){ const s=String(iban||"").replace(/\s/g,"").toUpperCase(); return s?"iban:"+s:""; }
function accountShareKey(item, kind){
  return accountIbanKey(item&&(item.bankIban||(kind==="ob"?item.iban:null)))||accountOrderKeyOf(item,kind);
}
function accountSharePct(state, item, kind){
  const map=(state&&state.settings||{}).accountShare;
  if(!map) return null;
  const v=map[accountShareKey(item,kind)];
  return typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100?v:null;
}
function accountShareOf(state, item, kind){ const p=accountSharePct(state,item,kind); return p==null?1:p/100; }
// «50», «50,5», «33.33 %»: entre 0 y 100, con coma o punto. Lo demás no vale (null).
function parseAccountShare(raw){
  const s=String(raw==null?"":raw).replace(/[\s%]/g,"").replace(",",".");
  if(!/^\d+(\.\d+)?$/.test(s)) return null;
  const n=Math.round(Number(s)*100)/100;
  return n>=0&&n<=100?n:null;
}
// 100 BORRA la entrada (vuelve a «sin campo»), así poner y quitar deja el estado como estaba.
function setAccountShare(state, item, kind, pct){
  const key=accountShareKey(item,kind), prev=(state.settings||{}).accountShare||{};
  const next=Object.assign({},prev);
  if(pct==null||pct===100) delete next[key]; else next[key]=pct;
  const settings=Object.assign({},state.settings);
  if(Object.keys(next).length) settings.accountShare=next; else delete settings.accountShare;
  return Object.assign({},state,{settings:settings});
}
// Dos titulares en el nombre que da el banco: «ANA PÉREZ & LUIS GIL», «Ana y Luis».
function accountLooksJoint(name){
  const s=String(name||"").trim();
  return /\S\s*&\s*\S/.test(s)||/[A-Za-zÀ-ÿ]{2,}\s+(?:y|i)\s+[A-ZÀ-Þ][A-Za-zÀ-ÿ]+/.test(s);
}
// ¿Este movimiento de banco salió de esta cuenta? `obAcc` es el IBAN (o el uid sin IBAN) que
// mandó la sincronización; los movimientos de antes de guardarlo no lo llevan.
function accountOwnsMovement(item, kind, acc){
  if(!acc) return false;
  const iban=accountIbanKey(item&&(item.bankIban||item.iban));
  // Sin IBAN, el uid: el de la fila OB, el de la promocionada (su clave de orden) o el que el
  // banco dejó al re-anclar una cuenta principal (`bankUid`, `applyBankBalances`).
  const uidOf=kind==="ob"?String(item&&item.key||""):item&&item.bankUid?String(item.bankUid):/^ob:/.test(item&&item.accountOrderKey||"")?item.accountOrderKey.slice(3):"";
  return (!!iban&&iban===accountIbanKey(acc))||(!!uidOf&&uidOf===String(acc));
}
/* LOS MOVIMIENTOS VIEJOS SIN CUENTA LOS ATRIBUYE ÉL, no la app (14/10/2026). Lo anterior a
   guardar `obAcc` no dice de qué cuenta salió, y en un banco con la personal al 100 % y la
   conjunta al 50 % contaban enteros. La ficha le pregunta; su respuesta va a
   `settings.accountShareLegacy[ent]` = {key, no, day} sin reescribir ningún gasto, y vale para
   lo que entró sin cuenta hasta ese día. Quitarla deja todo como estaba. */
function accountLegacyCount(state, ent){
  return (state&&state.expenses||[]).filter(function(e){
    return e&&!e.obAcc&&e.amount&&(e.source==="ob"||e.source==="ob-hist")&&expenseBankOf(e)===ent;
  }).length;
}
function setAccountLegacy(state, ent, decision){
  const next=Object.assign({},(state.settings||{}).accountShareLegacy);
  if(decision) next[ent]=decision; else delete next[ent];
  const settings=Object.assign({},state.settings);
  if(Object.keys(next).length) settings.accountShareLegacy=next; else delete settings.accountShareLegacy;
  return Object.assign({},state,{settings:settings});
}
function moveAccountInList(state, fromId, toId){
  if(!state||!fromId||!toId||fromId===toId) return state;
  const rows=accountRowsInOrder(state);
  const keyOf=function(raw){
    const direct=rows.find(function(r){ return r.key===raw; });
    if(direct) return direct.key;
    const legacy=rows.find(function(r){ return r.kind==="account"&&r.item&&r.item.id===raw; });
    return legacy&&legacy.key;
  };
  const from=keyOf(fromId), to=keyOf(toId);
  if(!from||!to||from===to) return state;

  /* Compatibilidad: si solo hay cuentas con rol y aún no existe orden mixto, conserva el contrato
     histórico (el array `accounts` ya guarda el orden de todos los móviles publicados). */
  const saved=((state.settings||{}).accountListOrder)||[];
  if(!(state.obAccounts||[]).length && (!Array.isArray(saved)||!saved.length)){
    const acc=(state.accounts||[]).slice();
    const i=acc.findIndex(function(a){ return accountOrderKeyOf(a,"account")===from; });
    const j=acc.findIndex(function(a){ return accountOrderKeyOf(a,"account")===to; });
    if(i<0||j<0||i===j) return state;
    const item=acc.splice(i,1)[0]; acc.splice(j,0,item);
    // Reordenar puede cambiar qué cuenta carga el neto de su banco; el saldo no se mueve (238).
    return conservaNetoDeBanco(state, Object.assign({},state,{accounts:acc}));
  }

  const keys=rows.map(function(r){ return r.key; });
  const i=keys.indexOf(from), j=keys.indexOf(to);
  if(i<0||j<0||i===j) return state;
  const item=keys.splice(i,1)[0]; keys.splice(j,0,item);
  const next={settings:Object.assign({},state.settings,{accountListOrder:keys})};
  /* Cuando ya no queda ninguna cuenta pendiente, `accounts` vuelve a ser la lista completa. Se
     alinea también su orden para que los lectores anteriores al orden mixto no vean otra cosa;
     las claves guardadas se regeneran desde `rows`, así desaparecen las de bancos desconectados. */
  if(!(state.obAccounts||[]).length){
    const byKey={}; (state.accounts||[]).forEach(function(a){ byKey[accountOrderKeyOf(a,"account")]=a; });
    next.accounts=keys.map(function(k){ return byKey[k]; }).filter(Boolean);
  }
  return conservaNetoDeBanco(state, Object.assign({},state,next));
}
/* Resuelve un OB marcado como posible repetido (2026-09-07).
   same=true  → se queda el gemelo con nombre (noti/manual) y se borra la fila OB.
   same=false → son dos cargos reales: se quita la marca y la fila OB ya cuenta. */
function resolvePossibleDup(state, expenseId, same){
  if(!state || !expenseId) return state;
  const ex=(state.expenses||[]).find(function(e){ return e && e.id===expenseId; });
  if(!ex || !ex.possibleDup) return state;
  const bancoKey=keyOfExpense(ex);
  if(same){
    const twinId=ex.possibleDupOf;
    const twin=twinId && (state.expenses||[]).find(function(e){ return e && e.id===twinId; });
    let expenses=(state.expenses||[]).filter(function(e){ return e && e.id!==expenseId; });
    // Si el gemelo no tenía extId del banco, se lo pasa la fila OB al fundirse.
    if(twin && ex.extId && !twin.extId){
      expenses=expenses.map(function(e){
        return e.id===twin.id ? Object.assign({},e,{extId:ex.extId}) : e;
      });
    }
    // El aviso queda reclamado para siempre (12/10/2026): la fila OB se va, pero el vínculo
    // sobrevive en `gemelos` para que el siguiente apunte igual del banco no lo vuelva a pedir.
    // Sin gemelo localizable (fila bajada de otro móvil) el rastro queda «sin aviso» para que el
    // importador no lo tome por un «es el mismo» de una versión anterior.
    const gemelos=pushGemelos(state.gemelos, [twin ? gemeloDe(twin, ex) : {aviso:"", banco:bancoKey}]);
    const out=Object.assign({},state,{expenses:expenses});
    if(gemelos!==state.gemelos) out.gemelos=gemelos;
    return saldoTrasResolverRepetido(state, out, ex);
  }
  // «Son distintos»: la fila cuenta y el aviso vuelve a estar libre.
  const out=Object.assign({},state,{expenses:(state.expenses||[]).map(function(e){
    if(e.id!==expenseId) return e;
    const u=Object.assign({},e);
    delete u.possibleDup; delete u.possibleDupOf;
    return u;
  })});
  const sueltos=quitarGemeloDe(state.gemelos, bancoKey);
  if(sueltos!==state.gemelos) out.gemelos=sueltos;
  return saldoTrasResolverRepetido(state, out, ex);
}
/* RESOLVER UN POSIBLE REPETIDO Y EL SALDO DE LA CUENTA DIARIA (ronda 240, revisión de dinero P2-A,
   P3-C y P2-B). El posible repetido no resta mientras dura la duda: ni al pintar, ni al anclar con la
   lectura del banco, ni al cerrar el mes (`expenseCountsCash`). Al resolverlo:
   - Si la cuenta tiene una lectura del banco (o un saldo tecleado) del día de la fila o posterior,
     esa lectura ya era la verdad —la fila salió de ese extracto—: se conserva lo que se pinta
     (`conSaldoMostrado`). Sin esto, «son distintos» quedaba 48 € por debajo del banco hasta el
     siguiente sync.
   - Sin esa lectura, en el mes en curso basta con lo que hace el pintado al quitar la marca o la fila.
   - De un mes YA CERRADO (anterior a `trAnchor`) no lo corregiría nadie: en una cuenta a mano no hay
     lectura. Se desplaza la base justo lo que ese cierre habría restado de más o de menos
     (`gastoDelCierre` antes y después, CON LA REGLA CON LA QUE SE CERRÓ ESE MES):
       · cierre nuevo (`cierreReglas[mes]`, lo escribe `reconcileTR`): el repetido no restó.
         «Son distintos» resta el importe y su redondeo; «es el mismo», nada.
       · cierre viejo (sin entrada: un cliente anterior o la regla vieja de `cierreConReglaVieja`): el
         importe ya restó. «Es el mismo» lo devuelve; «son distintos» solo resta su redondeo, que ese
         cierre no estimó (era un posible repetido) y la compra de verdad sí lleva.
   La marca de anclaje se renueva (`conValor`): mover la base así no cambia con qué reglas se ancló. */
function saldoTrasResolverRepetido(antes, despues, ex){
  const b=expenseBankOf(ex)||((antes.accounts||[]).find(function(a){ return a&&a.spendFrom; })||{}).ent;
  const cuenta=(antes.accounts||[]).find(function(a){ return a&&accDaily(a)&&a.ent===b; });
  if(!cuenta) return despues;
  const f=new Date(dateMs(ex.date));
  if(saldoLeidoDelBanco(antes, b, cuenta)>=new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime()) return conSaldoMostrado(antes, despues);
  const key=mkOf(f);
  if(!cuenta.spendFrom || !antes.trAnchor || !(key<antes.trAnchor)) return despues;
  const viejo=!((cuenta.cierreReglas||{})[key]>=ANCLA_REGLAS);
  const c0=gastoDelCierre(antes, cuenta, key, f.getFullYear(), f.getMonth(), viejo), c1=gastoDelCierre(despues, cuenta, key, f.getFullYear(), f.getMonth(), viejo);
  const delta=+((c1.spent+c1.ru)-(c0.spent+c0.ru)).toFixed(2), dRu=+(c1.ru-c0.ru).toFixed(2);
  if(Math.abs(delta)<0.005) return despues;
  const out=Object.assign({}, despues, {accounts:(despues.accounts||[]).map(function(a){
    if(a!==cuenta) return a;
    const n=conValor(a, +((a.value||0)-delta).toFixed(2));
    // Lo que el cierre de ese mes estimó, con la compra: el aviso real de TR lo deshará con estas cifras (`aplicarRecompensasTR`).
    const ce=a.trCierreEstimado;
    if(Math.abs(dRu)>=0.005 && a.rewardInv && ce && ce.ym===key){
      const x=Object.assign({eur:0,inv:a.rewardInv,c:0,sh:0}, ce.roundup);
      const inv=(despues.investments||[]).find(function(i){ return i.id===a.rewardInv; });
      const r=inv?compraDeRecompensa(inv, dRu, despues.fx):null;
      n.trCierreEstimado=Object.assign({}, ce, {roundup:{eur:+(x.eur+dRu).toFixed(2), inv:x.inv, c:+(x.c+(r?r.cInv:0)).toFixed(6), sh:+(x.sh+(r&&r.precio?r.cInv/r.precio:0)).toFixed(6)}});
    }
    return n;
  })});
  /* El redondeo que ahora sale de la cuenta va a la posición destino, como en el cierre: así el patrimonio
     solo baja la compra (revisión de 240-dinero, P3: bajaba 48 en vez de 47,50). Sin destino, como el
     cierre: solo el acumulado. */
  if(Math.abs(dRu)>=0.005 && cuenta.rewardInv){
    out.investments=(despues.investments||[]).map(function(i){
      if(i.id!==cuenta.rewardInv) return i;
      const r=compraDeRecompensa(i, dRu, despues.fx);
      return Object.assign({}, i, {shares:r.shares, value:r.value, cost:r.cost});
    });
    out.trRewardsTotal=+(((despues.trRewardsTotal||0)+dRu)).toFixed(2);
  }
  return out;
}
/* Convierte una fila de la tabla `expenses` al formato interno de la app. */
function expenseFromRow(r){
  const raw=String(r.source||"manual");
  let ent=null, source=raw, dup=false, debtId=null, debtManual=false, reciboId=null, goalId=null, ord=1;
  const nativeTwin=raw.indexOf("native:trade_republic#")===0, nativeTime=nativeTwin&&/#t(\d+)(?:#|$)/.exec(raw);
  if(nativeTwin){ ent="trade_republic"; source="macrodroid"; dup=raw.split("#").indexOf("dup")>=0; ord=ordinalDeTramos(raw.split("#").slice(1)); }
  else if(raw==="macrodroid"||raw==="tr"){ ent="trade_republic"; source="macrodroid"; }
  // «ob:ent#dup» = posible repetido que sigue pendiente de su decisión (B09-D): vuelve marcado,
  // así que la app lo sigue dejando fuera del total tras un pull, un reinicio o un segundo móvil.
  // «ob:ent~deuda.id» = cuota de esa deuda (4.21.0): vuelve con su `debtId` para el filtro.
  // «…#n2» = segundo apunte igual del mismo día (12/10/2026): vuelve con su `obOrd`, que es lo que
  // hace que la clave de mezcla no lo funda con el primero. Siempre es el último tramo.
  // «ob:ent~recibo.id» = cargo de ese recibo del Plan: vuelve con su `reciboId` y no mueve cifras.
  // «ob:ent~meta.id» = aportación a esa meta (24/10/2026): vuelve con su `goalId`.
  else if(raw.indexOf("ob:")===0){ const p=raw.slice(3).split("#"); const pe=partirEntDeuda(p[0]); ent=pe.ent; debtId=pe.debtId; debtManual=pe.debtManual; reciboId=pe.reciboId; goalId=pe.goalId; source=(r.ingest_event_id&&(p[1]==="dup"||ordinalDeTramos(p.slice(1))>1))?"macrodroid":"ob"; dup=p[1]==="dup"; ord=ordinalDeTramos(p.slice(1)); }
  else if(raw.indexOf("ob-hist:")===0){ const p=raw.slice(8).split("#"); const pe=partirEntDeuda(p[0]); ent=pe.ent; reciboId=pe.reciboId; goalId=pe.goalId; source="ob-hist"; dup=p[1]==="dup"; ord=ordinalDeTramos(p.slice(1)); }
  else if(raw.indexOf("manual:")===0){ ent=raw.slice(7)||null; source="manual"; }   // manual con banco elegido
  else if(raw==="supabase"){ source="manual"; }   // legado: antes el pull marcaba todo como supabase
  return {
    id: r.id,
    ingestEventId: r.ingest_event_id || nativeEventFromSource(raw),
    nativeTwin: nativeTwin || undefined,
    ingestOriginalTime: nativeTime ? Number(nativeTime[1]) : undefined,
    date: new Date(r.fecha).toISOString(),
    merchant: r.comercio || "Gasto",
    amount: Number(r.importe) || 0,
    // misma autodetección que el path del Sheet: si la cat es genérica, la deduce por comercio
    category: resolveCategory(r.cat, r.comercio || ""),
    source: source,
    ent: ent||undefined,
    noCard: r.no_card ? true : undefined,   // bizum/transfer: fuera del round-up (columna 0005)
    note: r.nota || undefined,              // concepto del banco / mensaje del bizum (columna 0017)
    noteEdited: r.nota_edit ? true : undefined,
    // La divisa de verdad del apunte (columna 0020). Sin leerla de vuelta, el rastro se perdía en
    // el primer pull: se escribía al subir y nadie lo bajaba.
    origAmount: r.importe_orig!=null ? Number(r.importe_orig) : undefined,
    origCur: r.divisa || undefined,
    // Cómo lo llamaba el banco antes de que él lo renombrara (columna 0021). Se lee de vuelta a
    // propósito: es EXACTAMENTE lo que le pasó a la divisa —se escribía al subir y nadie lo
    // bajaba—, y aquí perderlo significa que el siguiente sync duplica el gasto renombrado.
    obName: r.ob_name!=null ? String(r.ob_name) : undefined,
    possibleDup: dup ? true : undefined,
    debtId: debtId || undefined,
    debtManual: debtId&&debtManual ? true : undefined,
    reciboId: reciboId || undefined,
    goalId: goalId || undefined,
    obOrd: ord>1 ? ord : undefined,
    extId: source==="ob"||source==="ob-hist" ? bankRefDeSource(raw) : undefined,
    obPending: (source==="ob"||source==="ob-hist")&&/#pdng(?:#|$)/.test(raw) ? true : undefined,
    obPendingRef: source==="ob"||source==="ob-hist" ? bankRefDeSource(raw,"prevref") : undefined,
    obAcc: source==="ob"||source==="ob-hist" ? bankRefDeSource(raw,"acc") : undefined,
    ownTransferRejected: (source==="ob"||source==="ob-hist")&&/#ownno(?:#|$)/.test(raw) ? true : undefined,
  };
}
/* LA FILA QUE NO HA CAMBIADO NO SE VUELVE A CONVERTIR (diagnóstico de lag, 19/10/2026).
   `syncCloudExpenses` baja el histórico ENTERO en cada vuelta a primer plano y lo pasaba todo por
   `expenseFromRow`: con 3.500 gastos, un frame congelado justo al volver, y además cada gasto
   salía como objeto NUEVO, así que la mezcla nunca podía devolver el mismo array y el estado se
   rehacía entero aunque la nube dijera exactamente lo mismo que antes.
   Se reutiliza el gasto de la lectura anterior SOLO si es indistinguible del que saldría ahora:
     · las 13 columnas que lee `expenseFromRow` son idénticas (`Object.is`: null ≠ ausente, "5" ≠ 5);
     · la categoría se vuelve a resolver en vivo —depende de lo que él aprendió a mano, que cambia
       sin que cambie la fila— y tiene que dar lo mismo;
     · el objeto no lo ha tocado nadie desde entonces (se compara con su copia campo a campo).
   Ante cualquier diferencia se reconstruye: un gasto con un dato viejo es peor que un frame lento.
   ⚠ Si `expenseFromRow` empieza a leer otra columna, va en `EXPENSE_ROW_COLS` (lo vigila
   `tests/pull-sin-cambios.test.mjs`) o esa columna dejaría de refrescarse. */
const EXPENSE_ROW_COLS=["id","fecha","comercio","importe","cat","source","ingest_event_id","no_card","nota","nota_edit","importe_orig","divisa","ob_name"];
let _expRowMemo=new Map();
let _expRowLista=null;   // lo que dejó convertido `lecturaARatos`, para la lectura que lo pidió
// De quién es la memoria (dueño del histórico | modo pruebas). Al cambiar se olvida entera, y
// también la hora de la última lectura: nunca se reutiliza un gasto de otra cuenta ni del banco
// de pruebas, aunque hoy saliera igual (revisión independiente, 19/10/2026).
let _expRowCtx=null;
function expenseRowMemoReset(){ _expRowMemo=new Map(); _expRowLista=null; _expRowCtx=null; mcSetLecturaNube(0); }
function expenseRowMemoOk(h, r){
  for(let i=0;i<EXPENSE_ROW_COLS.length;i++){ if(!Object.is(h.r[i], r[EXPENSE_ROW_COLS[i]])) return false; }
  let n=0;
  for(const k in h.snap){ if(!Object.prototype.hasOwnProperty.call(h.e,k) || !Object.is(h.e[k], h.snap[k])) return false; n++; }
  for(const k in h.e) n--;
  return n===0 && h.e.category===resolveCategory(r.cat, r.comercio || "");
}
function expensesFromRows(rows, owner){
  const l=expRowsAbre(rows, owner), lista=_expRowLista;
  if(lista){ _expRowLista=null; if(lista.rows===rows && lista.ctx===l.ctx && lista.reglas===USER_CAT_RULES && lista.propias===USER_OVERRIDES) return lista.out; }
  expRowsTramo(l, Infinity);
  return expRowsCierra(l);
}
function expRowsAbre(rows, owner){
  const ctx=String(owner||"")+"|"+(mcSandbox()?1:0);
  if(ctx!==_expRowCtx){ if(_expRowCtx!==null) expenseRowMemoReset(); _expRowCtx=ctx; }
  return { ctx:ctx, rows:rows, prev:_expRowMemo, next:new Map(), out:new Array(rows.length), i:0 };
}
// Convierte hasta acabar o hasta que se pase la hora `tope` (se mira cada 25 filas). ¿Ha acabado?
function expRowsTramo(l, tope){
  const rows=l.rows, out=l.out, next=l.next;
  for(let i=l.i;i<rows.length;i++){
    if(i%25===0 && i>l.i && Date.now()>=tope){ l.i=i; return false; }
    const r=rows[i];
    const h=r && r.id!=null ? l.prev.get(r.id) : null;
    if(h && expenseRowMemoOk(h, r)){ out[i]=h.e; next.set(r.id, h); continue; }
    const e=expenseFromRow(r);
    out[i]=e;
    if(r && r.id!=null) next.set(r.id, { r:EXPENSE_ROW_COLS.map(function(c){ return r[c]; }), e:e, snap:Object.assign({}, e) });
  }
  l.i=rows.length;
  return true;
}
function expRowsCierra(l){
  // Solo lo de esta lectura: lo que ya no baja se olvida y la memoria no crece con el tiempo.
  _expRowMemo=l.next;
  return l.out;
}
/* Los sellos de guardar y sincronizar no mueven ningún gasto, y cada lectura de la nube los cambia. Se declara lo que NO se
   lee y no lo que se lee: un campo nuevo del estado cuenta como cambio, nunca deja una cuenta vieja (23/12/2026). */
const MC_SELLOS={_savedAt:1,_stateSync:1,_goalSync:1,_planSync:1,lastSync:1};
function mcMismoEstadoSinSellos(a, b){
  if(a===b) return true;
  for(const k in a) if(!MC_SELLOS[k]&&a[k]!==b[k]) return false;
  for(const k in b) if(!MC_SELLOS[k]&&!(k in a)) return false;
  return true;
}
/* LA LECTURA GRANDE SE PREPARA A RATOS (23/12/2026). Con años de histórico, convertir las filas y mezclarlas iba en una
   sola tarea y congelaba la pantalla recién levantada la cortina (170 ms con el procesador a un cuarto; más en un móvil
   justo). Aquí se hace lo mismo por trozos, soltando el hilo entre uno y otro, y sin tocar nada: ni estado ni nube.
   Lo preparado vale solo si al acabar el estado y las reglas de categoría son los de la foto; si él ha tocado algo
   entre medias, quien mezcla lo calcula todo con lo de ahora, como siempre. Con la app escondida no se cede: nadie mira
   y el navegador frena los temporizadores. → lo preparado, o null. */
const LECTURA_A_RATOS=400, LECTURA_RATO_MS=8;
function lecturaGrande(rows){
  return Array.isArray(rows) && rows.length>LECTURA_A_RATOS && typeof document!=="undefined" && document.visibilityState==="visible";
}
/* Si la app se esconde a media lectura, lo que queda va seguido: con el temporizador frenado esperaría a que él volviera.
   También despierta el descanso ya empezado: escondida justo entonces, Android congela ese temporizador. */
function mcCedeHilo(){
  if(document.visibilityState!=="visible") return Promise.resolve();
  return new Promise(function(sigue){
    const ya=function(){ document.removeEventListener("visibilitychange",ya); sigue(); };
    document.addEventListener("visibilitychange",ya); setTimeout(ya,0);
  });
}
async function lecturaARatos(rows, estado, vigente, readStartedAt, vez){
  const foto=estado(), reglas=USER_CAT_RULES, propias=USER_OVERRIDES;
  const vale=function(){ return vigente() && reglas===USER_CAT_RULES && propias===USER_OVERRIDES && mcMismoEstadoSinSellos(foto, estado()); };
  // Si algo cambió a media lectura se empieza otra vez con lo de ahora: dejarlo para quien mezcla era hacerlo de un tirón.
  const otra=function(){ return vigente()&&!(vez>1) ? lecturaARatos(rows, estado, vigente, readStartedAt, (vez||0)+1) : null; };
  if(!Array.isArray(foto.expenses)) return null;
  const l=expRowsAbre(rows, foto._historyOwner);
  while(!expRowsTramo(l, Date.now()+LECTURA_RATO_MS)){ await mcCedeHilo(); if(!vale() || _expRowCtx!==l.ctx) return otra(); }
  const out=expRowsCierra(l), del=expenseDeletedSet(foto);
  _expRowLista={ rows:rows, ctx:l.ctx, reglas:reglas, propias:propias, out:out };
  const incoming=out.filter(function(e){ return e.amount!==0 && !expenseIsTombstoned(e, del); });
  await mcCedeHilo(); if(!vale()) return otra();
  const scope=expenseIdentityScopes(foto.expenses, incoming), nuevos=gastosNuevosDeLectura(foto.expenses, incoming, scope);
  await mcCedeHilo(); if(!vale()) return otra();
  const kept=keepCategoryChoices(foto.expenses, incoming, readStartedAt, scope);
  /* Las claves con las que se casa cada fila son la mitad de la mezcla (200 de 390 ms con 6.000 gastos y el procesador a
     un sexto: el tirón al volver a la app). El ámbito las recuerda: se calculan antes y por ratos, y no deciden nada.
     Si `keepCategoryChoices` cambió una lista, la mezcla no acepta el de antes y lo repetía todo: va uno con las suyas. */
  const suyo=kept.prev===foto.expenses&&kept.incoming===incoming?scope:expenseIdentityScopes(kept.prev, kept.incoming);
  const filas=kept.prev.concat(kept.incoming), propiasN=kept.prev.length, tabla={};
  for(let i=0, fin=Date.now()+LECTURA_RATO_MS; i<filas.length; i++){
    const e=filas[i], ref=e&&esFilaDeBanco(e)&&e.extId;
    if(ref) expenseReferenceScope(e, suyo);
    if(e&&(!ref||i<propiasN)) expenseMergeKey(e, suyo);
    // Qué hay ya en la tabla, con la clave de la propia fila: la del ámbito puede ser prestada de la local.
    if(i>=propiasN) tabla[keyOfExpense(e)]=e.id;
    if(i%25===24&&Date.now()>=fin){ await mcCedeHilo(); if(!vale()) return otra(); fin=Date.now()+LECTURA_RATO_MS; }
  }
  // `out`, la lectura entera: sin ella, una fila que cambió de cuenta y quedó tapada por la lápida de otra desaparecía.
  // Y casarlas, también por ratos: con 6.000 gastos y las claves hechas aún eran 55 ms seguidos a media velocidad (24/12/2026).
  const mezcla=mergeExpensesFromCloud(kept.prev, kept.incoming, readStartedAt, del, suyo, out, true);
  let paso=mezcla.next();
  for(let fin=Date.now()+LECTURA_RATO_MS; !paso.done; paso=mezcla.next())
    if(Date.now()>=fin){ await mcCedeHilo(); if(!vale()) return otra(); fin=Date.now()+LECTURA_RATO_MS; }
  const merged=paso.value;
  await mcCedeHilo(); if(!vale()) return otra();
  return { foto:foto, reglas:reglas, propias:propias, leidas:out, incoming:incoming, tabla:tabla, clave:suyo.key, scope:scope, nuevos:nuevos, kept:kept, merged:merged };
}
function lecturaVale(l, s){ return !!l && l.reglas===USER_CAT_RULES && l.propias===USER_OVERRIDES && mcMismoEstadoSinSellos(l.foto, s); }
/* Cuántos gastos de la lectura no estaban en NINGÚN origen local. */
function gastosNuevosDeLectura(previousExpenses, incoming, identityScope){
  // La nube ordena por id, no como la lista local, y esta puede conservar avisos.
  // Solo una identidad completa idéntica acredita presencia; colisiones o cambios
  // vuelven al cálculo con ámbito. El mapa pertenece a esta foto, nunca al siguiente pull.
  const prevIds=new Map();
  previousExpenses.forEach(function(e){ if(e&&e.id)prevIds.set(e.id,prevIds.has(e.id)?null:e); });
  const missing=[];let count=0;
  incoming.forEach(function(e){
    const p=e&&prevIds.get(e.id);
    if(p&&p.id===e.id&&p.date===e.date&&p.amount===e.amount&&p.merchant===e.merchant
      &&p.source===e.source&&p.ent===e.ent&&p.obAcc===e.obAcc&&p.obOrd===e.obOrd&&p.extId===e.extId){identityScope.alias(e,p);return;}
    missing.push(e);
  });
  identityScope.unmatched=missing;
  if(missing.length){
    // Un UUID absorbido puede seguir en la nube. Solo su clave con ámbito
    // acredita presencia; el resto del histórico no necesita esa clave compuesta.
    const wanted=new Set(missing.map(identityScope.key)),prevKeys={},seenC={};
    previousExpenses.forEach(function(e){if(wanted.has(identityScope.key(e)))prevKeys[expenseMergeKey(e,identityScope)]=1;});
    missing.forEach(function(e){const k=expenseMergeKey(e,identityScope);if(!seenC[k]){seenC[k]=1;if(!prevKeys[k])count++;}});
  }
  return count;
}

/* La preferencia de estado no acredita una compra: exige la misma identidad y dinero.
   Cuenta ausente solo casa con ausente; nunca presta identidad a otra cuenta conocida. */
function obBookedPreferenceKey(e){
  const bank=e&&expenseBankOf(e), day=String(e&&e.date||"").slice(0,10), cents=Math.round(Number(e&&e.amount)*100);
  if(!e||!esFilaDeBanco(e)||!bank||!e.extId||!String(e.extId).trim()||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isSafeInteger(cents)||!e.merchant)return "";
  // Sin la meta: es una marca suya sobre el gasto, no del banco, y el BOOK que la lleva y su
  // pendiente sin ella siguen siendo el mismo cargo.
  const marks=expenseSourceForCloud(e.goalId?Object.assign({},e,{goalId:undefined}):e).split("#").filter(function(t){return !/^(?:pdng|n\d{1,6})$/.test(t)&&!/^ref|^acc/.test(t);}).join("#");
  return JSON.stringify([bank,String(e.extId),day,obOrdinalOf(e),String(e.obAcc||""),cents,e.merchant,e.category||"",marks]);
}
function preferBookedExpenses(rows,delSet){
  // Sin pendientes no hay estado que promover. La referencia barata solo recorta
  // candidatas; la clave completa sigue exigiendo cuenta, día, dinero y marcas.
  const candidates=new Set();
  rows.forEach(function(e){if(e&&e.obPending&&esFilaDeBanco(e)&&e.extId)candidates.add(expenseBankOf(e)+"|"+e.extId);});
  if(!candidates.size)return rows;
  const books=new Set(); let out=rows;
  rows.forEach(function(e){if(e&&!e.obPending&&e.extId&&candidates.has(expenseBankOf(e)+"|"+e.extId)&&!expenseIsTombstoned(e,delSet)){const k=obBookedPreferenceKey(e);if(k)books.add(k);}});
  rows.forEach(function(e,i){
    if(!e||!e.obPending||expenseIsTombstoned(e,delSet))return;
    const k=obBookedPreferenceKey(e);if(!k||!books.has(k))return;
    // Solo el estado del BOOK: conserva UUID, orden y decisiones del superviviente local.
    if(out===rows)out=rows.slice();out[i]=Object.assign({},e);delete out[i].obPending;
  });
  return out;
}
/* ---------- FUSIÓN A TRES VÍAS DEL ESTADO (03/12/2026) ----------
   Dos móviles con la MISMA cuenta se pisaban: `syncFromCloud` daba el estado ENTERO al de
   `_savedAt` mayor, que es el reloj del móvil. A subía una deuda, B había cambiado un saldo, y el
   saldo de B desaparecía sin aviso; con el reloj adelantado ganaba siempre el mismo. Aquí se
   decide clave a clave contra la BASE: lo último que este móvil vio de la nube (al bajar) o
   subió con éxito (ACK), guardado en `_stateSync`, que nunca sube (`slimForCloud`). Mismo patrón
   que Metas (`mergeGoalsThreeWay`) y Plan (`planSyncPull`).
   - Solo cambió un lado → vale ese lado. Igual en los dos → lo local, tal cual (byte a byte).
   - Cambiaron los dos y son listas con `id` único → por id: un alta se conserva, una baja con el
     otro lado sin tocar es baja, y baja contra edición deja la EDICIÓN (la regla de Metas y de
     las lápidas de deuda versionadas: un borrado no se lleva una edición que no vio) y se apunta.
     Una misma fila editada en los dos: la fila ENTERA del `_savedAt` mayor, no campo a campo,
     porque los campos de dinero van juntos (valor y fecha de lectura del saldo, cantidad y valor).
   - Objeto plano (`settings`…): el mismo criterio una clave más abajo, y ahí se para.
   - Escalar o lista sin ids → gana `_savedAt` (la regla de antes) y se apunta en `conflictos`.
   Sin base (primer pull, base de otro titular, o `_dataVer` distinto en cada lado) devuelve
   EXACTAMENTE lo de antes: nunca se inventa una base. Las claves con sincronización propia
   salen también como antes y su camino las rehace en `syncFromCloud` (11-app-main.js):
   expenses (mergeExpenses), bankTx/obAbsorbedIssue (no viajan, slimForCloud), obAbsorbedPending/
   obAbsorbedConfirmed (obAbsorbedJoin/obConfirmedJoin), goals/metasQuitadas/_goalSync/reservaLog y
   settings.reservaRules (goalSyncPull), fixed/debts/debtDeleted/_planSync (planSyncPull),
   deleted/deletedAt (lapidasUnion), reciboBorrado/reciboBorradoAt (recibosBorradosUnion),
   reciboNo/reciboNoAt (reciboNoUnion), gemelos (fusionarGemelos), accountBalanceHistory/
   assetValueHistory/_balHistoryRevision/_historyOwner (mergeAccountBalanceHistory),
   settings.pr6Fotos (pr6FotosUnion), settings.profile (perfilSinDatosBanco: la nube no lleva lo
   del banco), ahorroMes (va con las reservas), y los sellos _savedAt/lastSync/lastBackup/_dataVer.
   `lastTrCash` (hora del efectivo del puente de TR) no va por `_savedAt`: queda la lectura más reciente, y
   su 0 («el puente no lo trae») no borra la buena del otro móvil.
   La marca de migración `_netoUnaCuenta` va con `accounts`, y el libro `trRecompensas` con
   `investments`: si cada lado trae una marca distinta, el grupo entero va al más nuevo (mezclar
   cuentas migradas con otras sin migrar, o posiciones con el libro de otras, descuadra euros). */
const ESTADO3_FUERA=new Set(["expenses","bankTx","borradosPend","obAbsorbedIssue","obAbsorbedPending","obAbsorbedConfirmed","goals","metasQuitadas","_goalSync","reservaLog",
  "fixed","debts","debtDeleted","_planSync","deleted","deletedAt","reciboBorrado","reciboBorradoAt","reciboNo","reciboNoAt","bizumConcepto","gemelos",
  "accountBalanceHistory","assetValueHistory","_balHistoryRevision","_historyOwner","ahorroMes","_stateSync","_savedAt","lastSync","lastBackup","_dataVer"]);
const ESTADO3_AJUSTES_FUERA=["reservaRules","pr6Fotos","profile"];
const ESTADO3_MARCAS={_netoUnaCuenta:"accounts",trRecompensas:"investments"};
const ESTADO3_GRUPOS={accounts:"_netoUnaCuenta",investments:"trRecompensas"};
function estadoSyncAjustes(v){
  if(!v||typeof v!=="object"||Array.isArray(v))return v;
  const out=Object.assign({},v);ESTADO3_AJUSTES_FUERA.forEach(function(k){delete out[k];});return out;
}
// La base es la foto de lo que viaja (slimForCloud) sin lo que tiene sincronización propia. El histórico de
// saldos la tiene, pero necesita saber qué días tocó este móvil (`mergeAccountBalanceHistory`).
function estadoSyncBase(s){
  const c=slimForCloud(s||{}),out={};
  Object.keys(c).forEach(function(k){
    if(ESTADO3_FUERA.has(k)&&k!=="accountBalanceHistory"||c[k]===undefined)return;
    out[k]=goalSyncCopy(k==="settings"?estadoSyncAjustes(c[k]):c[k]);
  });
  return out;
}
// → {estado, conflictos, claves}. `estado` es el de antes (gana entero) con las `claves` fusionadas.
function fusionarEstado3(base, local, nube, opts){
  local=local||{};nube=nube||{};
  const localNewer=opts&&typeof opts.localNewer==="boolean"?opts.localNewer:(local._savedAt||0)>(nube._savedAt||0);
  const hoy=localNewer?local:Object.assign({},local,nube),conflictos=[],claves=[];
  const plano=function(v){return !!v&&typeof v==="object"&&!Array.isArray(v);};
  // Una base `{}` no es una foto de nada: tomarla por buena convertía todo en «alta» y
  // resucitaba las bajas de este móvil (verificación 03/12/2026). Vale como «sin base».
  if(!plano(base)||!Object.keys(base).length||!goalSyncEqual(local._dataVer,nube._dataVer))return {estado:hoy,conflictos:conflictos,claves:claves};
  const AUSENTE=Symbol("ausente"),gana=localNewer?"local":"nube";
  const val=function(o,k){return plano(o)&&Object.prototype.hasOwnProperty.call(o,k)&&o[k]!==undefined?o[k]:AUSENTE;};
  const eq=function(a,b){return a===b||a!==AUSENTE&&b!==AUSENTE&&goalSyncEqual(a,b);};
  const apunta=function(r,sub){if(sub!==undefined)r.sub=sub;conflictos.push(r);};
  // Una lista que falta en un lado no es «la borré entera»: es un estado a medias (o de antes de
  // existir la clave), y con la base delante se llevaba por delante la de la nube. Se queda la del otro.
  const lista=function(o,otro,k){const v=val(o,k),w=val(otro,k);return v===AUSENTE&&Array.isArray(w)?w:v;};
  // Ids repetidos, filas sin id o una base que no es lista: no hay identidad fiable → null (gana `_savedAt`).
  const indice=function(rows){
    const m=new Map();
    // Clave en texto: un 1 en un móvil y un "1" en otro son el mismo elemento (con el Map crudo
    // salían dos filas y el dinero se sumaba doble — verificación 03/12/2026).
    for(const r of rows){ if(!plano(r)||!(typeof r.id==="string"&&r.id||Number.isFinite(r.id))||m.has(String(r.id)))return null; m.set(String(r.id),r); }
    return m;
  };
  // Por lo mismo, al comparar filas da igual si el id viaja como número o como texto.
  const mismaFila=function(a,b){
    const n=function(r){return plano(r)&&typeof r.id==="number"?Object.assign({},r,{id:String(r.id)}):r;};
    return goalSyncEqual(n(a),n(b));
  };
  const porId=function(clave,b,l,n,sub){
    const bm=b===AUSENTE?new Map():Array.isArray(b)?indice(b):null,lm=indice(l),nm=indice(n);
    if(!bm||!lm||!nm)return null;
    const out=[],ids=[...nm.keys()].concat([...lm.keys()].filter(function(id){return !nm.has(id);}));
    ids.forEach(function(id){
      const old=bm.get(id),izq=lm.get(id),der=nm.get(id);
      if(!izq||!der){
        const vive=izq||der;
        if(!old){out.push(vive);return;}            // alta en un lado
        if(mismaFila(vive,old))return;               // baja en un lado y el otro sin tocar
        out.push(vive);apunta({clave:clave,id:id,tipo:"borrado-contra-edicion",borradoEn:izq?"nube":"local"},sub);return;
      }
      if(izq===der||mismaFila(izq,der)||old&&mismaFila(der,old)){out.push(izq);return;}
      if(old&&mismaFila(izq,old)){out.push(der);return;}
      out.push(localNewer?izq:der);apunta({clave:clave,id:id,tipo:"mismo-elemento",gana:gana},sub);
    });
    return out;
  };
  const elegir=function(clave,b,l,n,sub){
    if(eq(l,n))return l;
    if(eq(l,b))return n;
    if(eq(n,b))return l;
    if(sub===undefined&&plano(l)&&plano(n)){
      const out={},bb=plano(b)?b:{};
      new Set(Object.keys(l).concat(Object.keys(n))).forEach(function(k){
        const v=elegir(clave,val(bb,k),val(l,k),val(n,k),k);if(v!==AUSENTE)out[k]=v;
      });
      return out;
    }
    if(Array.isArray(l)&&Array.isArray(n)){const m=porId(clave,b,l,n,sub);if(m)return m;}
    apunta({clave:clave,tipo:"valor",gana:gana},sub);
    return localNewer?l:n;
  };
  const estado=Object.assign({},hoy),pon=function(k,v){claves.push(k);if(v===AUSENTE)delete estado[k];else estado[k]=v;};
  const todas=new Set(Object.keys(local).concat(Object.keys(nube),Object.keys(base)));
  todas.forEach(function(k){
    if(ESTADO3_FUERA.has(k)||ESTADO3_MARCAS[k]&&todas.has(ESTADO3_MARCAS[k]))return;
    if(k==="obSinSaldo"&&todas.has("obAccounts"))return;   // la decide `obAccounts`, abajo
    const marca=ESTADO3_GRUPOS[k];
    if(marca){
      const g=function(o,otro){return [lista(o,otro,k),val(o,marca)];},gl=g(local,nube),gn=g(nube,local),gb=g(base);
      const igualG=function(x,y){return eq(x[0],y[0])&&eq(x[1],y[1]);};
      let r;
      if(igualG(gl,gn)||igualG(gn,gb))r=gl;
      else if(igualG(gl,gb))r=gn;
      else if(eq(gl[1],gn[1]))r=[elegir(k,gb[0],gl[0],gn[0]),gl[1]];
      else{apunta({clave:k,tipo:"marca-distinta",gana:gana});r=localNewer?gl:gn;}
      pon(k,r[0]);pon(marca,r[1]);return;
    }
    if(k==="settings"){
      // Lo de fuera (reservas, fotos, perfil) sigue al que gana entero; lo demás, clave a clave.
      const l=val(local,k),n=val(nube,k),h=val(hoy,k);
      const cut=function(v){return v===AUSENTE?v:estadoSyncAjustes(v);};
      let r=elegir(k,cut(val(base,k)),cut(l),cut(n));
      if(plano(r)&&plano(h)){r=Object.assign({},r);ESTADO3_AJUSTES_FUERA.forEach(function(sk){if(val(h,sk)!==AUSENTE)r[sk]=h[sk];});}
      pon(k,eq(r,l)?l:eq(r,n)?n:r);return;
    }
    if(k==="lastTrCash"){
      const f=[val(local,k),val(nube,k)].filter(function(v){return Number.isFinite(v);});
      pon(k,f.length?Math.max.apply(null,f):AUSENTE);return;
    }
    const l=lista(local,nube,k),n=lista(nube,local,k);
    /* CADA BANCO SE LEE POR SU CUENTA (22/12/2026). Son listas sin id y chocaban enteras: un móvil leía un
       banco, el otro uno distinto, y el saldo nuevo de uno de los dos se perdía. Banco a banco, y sus saldos
       que faltan con él, que salen de la misma lectura. En el mismo banco vale entera la más nueva. */
    if(k==="obAccounts"&&Array.isArray(l)&&Array.isArray(n)&&!eq(l,n)){
      const f="obSinSaldo",fl=lista(local,nube,f),fn=lista(nube,local,f),nom=function(r){return String(r&&r.aspsp||"").toLowerCase();};
      const de=function(v,x){return Array.isArray(v)?v.filter(function(r){return nom(r)===x;}):[];};
      const todos=(localNewer?l.concat(n):n.concat(l)).concat(Array.isArray(fl)?fl:[],Array.isArray(fn)?fn:[]),ob=[],faltan=[];
      new Set(todos.map(nom)).forEach(function(x){
        const L=de(l,x),N=de(n,x),B=de(val(base,k),x);
        if(eq(L,N)){ob.push.apply(ob,L);faltan.push.apply(faltan,elegir(f,de(val(base,f),x),de(fl,x),de(fn,x)));return;}
        const choca=!eq(L,B)&&!eq(N,B),deLocal=choca?localNewer:eq(N,B);
        if(choca)apunta({clave:k,id:x,tipo:"valor",gana:gana});
        ob.push.apply(ob,deLocal?L:N);faltan.push.apply(faltan,de(deLocal?fl:fn,x));
      });
      pon(k,eq(ob,l)?l:eq(ob,n)?n:ob);
      if(todas.has(f))pon(f,eq(faltan,fl)?fl:eq(faltan,fn)?fn:faltan);
      return;
    }
    const r=elegir(k,val(base,k),l,n);
    pon(k,r);
    // Con las cuentas del banco iguales en los dos, lo que falta se decide como cualquier clave.
    if(k==="obAccounts"&&todas.has("obSinSaldo")){
      const f="obSinSaldo",fl=lista(local,nube,f),fn=lista(nube,local,f);
      pon(f,elegir(f,val(base,f),fl,fn));
    }
  });
  /* El efectivo de TR, una vez: un móvil leyó el puente (`accounts`) y el otro el banco (`obAccounts`), y cada
     lista venía de uno. Si la cuenta tiene saldo, la del banco sobra cuando manda el puente, y también cuando
     ya no manda (más de 30 días, o sin la baldosa) si esa cuenta la puso él y no va atada al banco: es el
     mismo dinero, y la siguiente lectura del banco la pone al día (22/12/2026). */
  const mandaTr=saldoLoMandaPuenteNativo(estado,"trade_republic");
  if(estado.obAccounts&&(estado.accounts||[]).some(function(a){ return a&&a.ent==="trade_republic"&&!cuentaSinLeer(a)&&(mandaTr||estado.lastTrCash>0&&!(a.bankIban||a.bankUid||a.balSaldo!=null)); })) estado.obAccounts=sinTrDelBanco(estado.obAccounts);
  return {estado:estado,conflictos:conflictos,claves:claves};
}
/* Al bajar: fusiona solo con base fiable (mismo titular, y quien llama lo exige además sin
   fresh login ni cambio de cuenta) y deja como base nueva la nube recién leída. Los conflictos de
   la última bajada quedan en `_stateSync.conflictos` (diagnóstico, sin UI; máx. 50). */
function estadoSyncPull(prev,remote,owner,revision,fiable,localNewer){
  const meta=prev&&prev._stateSync&&prev._stateSync.owner===owner?prev._stateSync:null;
  const f=fiable&&meta?fusionarEstado3(meta.base,prev,remote,{localNewer:localNewer}):null;
  /* Un móvil sin actualizar repite un día y echa de la nube el más antiguo de los 14. Aquí sí se vio: se queda
     en la base, o al corregirlo no se distinguía de uno que nadie ha tocado y no subía (23/12/2026). */
  const base=estadoSyncBase(remote),hist=base.accountBalanceHistory||{},antes=fiable&&meta&&meta.base&&meta.base.accountBalanceHistory||{};
  Object.keys(hist).forEach(function(k){
    const limpio=mergeAccountBalanceHistory({},{k:hist[k]}).k||[];
    if(!antes[k]||!limpio.length||hist[k].length<14||limpio.length===hist[k].length)return;
    hist[k]=antes[k].filter(function(p){return p.day<limpio[0].day;}).concat(limpio).slice(-14);
  });
  return {fusion:f&&f.claves.length?f:null,_stateSync:{owner:owner,revision:revision||null,base:base,conflictos:f?f.conflictos.slice(0,50):[]}};
}
// Tras un envío confirmado la nube es lo enviado: esa es la base nueva (como `planSyncAck`).
function estadoSyncAck(prev,owner,sent,expected,revision){
  const meta=prev._stateSync;
  if(meta&&(meta.owner!==owner||meta.revision!==expected))return prev;
  return Object.assign({},prev,{_stateSync:{owner:owner,revision:revision,base:estadoSyncBase(sent),conflictos:meta&&meta.conflictos||[]}});
}
/* SONDEO DE LA REVISIÓN (03/12/2026). Con la misma cuenta en dos móviles, B no veía lo de A hasta
   reiniciar: solo se releían los gastos al volver. Con la app visible se pregunta cada poco SOLO
   `updated_at` (`cloud.peekStateRevision`) y, si es otro, se hace el `syncFromCloud` de siempre.
   45 s: un móvil visible añade ~1,3 peticiones de una fila sin datos por minuto. Un fallo dobla la
   espera hasta 5 min: sin red o con la nube caída no se insiste ni se avisa. */
const STATE_PEEK_MS=45000, STATE_PEEK_MAX_MS=300000;
function estadoSondeoEspera(fallos){
  const n=Math.max(0,Math.min(10,fallos|0));
  return Math.min(STATE_PEEK_MAX_MS,STATE_PEEK_MS*Math.pow(2,n));
}
/* REPETIR UNA SUBIDA QUE FALLÓ (23/12/2026). Nadie la repetía: sin red un momento, el límite nuevo se quedaba
   en el móvil hasta el cambio siguiente y el widget en «—», porque descarta la foto de otro límite. Sin red se
   insiste a los 5, 10, 20… s, con tope de 5 min. Un NO del servidor se repite tres veces y se deja: después
   solo se prueba al volver a la app, y no antes de 5 s del anterior. */
function subidaRechazada(e){ return !!(e&&(typeof e.code==="string"&&e.code||/^(ob|state)_/.test(e.message||""))); }
function subidaEspera(fallos,rechazos){
  return rechazos>3?5000:Math.min(STATE_PEEK_MAX_MS,5000*Math.pow(2,Math.max(0,Math.min(10,fallos-1))));
}
/* La puerta del sondeo, pura. Ante la duda NO se mira: lo de antes (bajar al arrancar y al chocar
   al subir) sigue funcionando sin él. Sin sesión, sin red, en pruebas, oculta, con una lectura en
   vuelo o sin una lectura válida de este titular (eso lo resuelve el camino de siempre), y con una
   subida pendiente o en vuelo: primero sube; si choca, el CAS ya relee y fusiona. Tampoco con la
   subida BLOQUEADA (`obAbsorbedWriteBlocked`): el debounce retorna sin dejar nada pendiente y la
   puerta veía vía libre para bajar encima de un local sin subir (riesgo 6 de la relectura). */
function estadoSondeoToca(c){
  if(!c||!c.uid||!c.sesion||c.sesion!==c.uid)return false;
  if(c.offline||c.sandbox||!c.visible)return false;
  if(c.leyendo||!c.lecturaLista||c.subidaPendiente||c.escribiendo||c.subidaBloqueada)return false;
  return true;
}
// Solo una revisión DISTINTA y real justifica bajar. Sin fila (null) no se baja: crear la fila
// es cosa del arranque, y una respuesta vacía por un fallo no debe disparar un INSERT.
function estadoSondeoCambio(conocida,nube){
  return typeof nube==="string"&&nube!==""&&nube!==conocida;
}
/* Une gastos en la lista local con dedup. ADITIVO: nunca borra los que ya tenías.
   Manuales: clave con id (Paso 0, 2026-09-11) — no se comen entre sí ni con el banco. */
function mergeExpenses(prevList, incoming, delSet){
  const combined=preferBookedExpenses((prevList||[]).concat(incoming||[]),delSet),scope=expenseIdentityScopes(combined);
  const rows=expenseBankIdOrdinals(combined,null,scope);
  const previousLength=(prevList||[]).length;
  prevList=rows.slice(0,previousLength); incoming=rows.slice(previousLength);
  const seen={}; const list=[]; const refs=new Map();
  const mergeKey=function(e){const ref=esFilaDeBanco(e)&&e.extId&&obReferenceKey(expenseReferenceScope(e,scope),e.extId,e.amount);let k=ref&&refs.get(ref);if(!k){k=expenseMergeKey(e,scope);if(ref)refs.set(ref,k);}return k;};
  (prevList||[]).forEach(function(e){ if(esFilaDeBanco(e)&&e.amount===0)return; const k=mergeKey(e); if(!seen[k]){ seen[k]=1; list.push(e); } });
  let nuevos=0;
  (incoming||[]).forEach(function(e){ if(esFilaDeBanco(e)&&e.amount===0)return; const k=mergeKey(e); if(!seen[k]){ seen[k]=1; list.push(e); nuevos++; } });
  return { list:list, nuevos:nuevos };
}
/* Refresca una fila LOCAL con lo que manda la nube SIN sustituir el array entero (12/9).
   El pull filtraba `source!=="supabase"`, pero `expenseFromRow` ya no emite nunca `"supabase"`
   (lo convierte a `"manual"`). Resultado: keep se quedaba con TODAS las filas locales y solo
   añadía claves nuevas — categoría/importe/nota de una fila ya vista nunca se actualizaban.
   Caso medido: Aigües en nube=`energia` y el móvil seguía en `viajes` tras «Ya estás al día».
   Reglas: no pisar `cat` de un apunte manual; no pisar `note` si él la editó; nunca borrar. */
function refreshExpenseFromCloud(local, incoming, readStartedAt){
  if(local===incoming)return local;
  if(!local||!incoming) return local||incoming;
  const manual=isManualExpenseSource(local.source);
  let out=local;
  const preserved=local.uuidPreserved||{};
  const editPending=local.expenseEditPending||{};
  // `noCard` pendiente se guarda como booleano (false sobrevive al reinicio); en el gasto y en la
  // nube viaja como true/undefined, así que se compara por su valor de verdad.
  const igual=function(k,a,b){return k==="noCard"?!!a===!!b:a===b;};
  const protects=function(k){return !igual(k,incoming[k],local[k])&&((Object.prototype.hasOwnProperty.call(preserved,k)&&preserved[k]===local[k])||(Object.prototype.hasOwnProperty.call(editPending,k)&&igual(k,editPending[k],local[k])));};
  const put=function(k,v){
    const a=local[k], b=v;
    if(a===b) return;
    if(a==null && (b==null||b===undefined||b==="")) return;
    if(out===local) out=Object.assign({},local);
    if(b===undefined||b===false||b===""){ if(a!=null){ out[k]=undefined; delete out[k]; } return; }
    out[k]=b;
  };
  // Una cuota ya marcada no vuelve a «otros» porque la nube aún no se haya enterado (4.21.0): la
  // subida puede ir por detrás del pull, y la fila de la noti ni siquiera lleva la marca en `source`.
  const cuotaLocal=local.debtId && local.category==="deudas";
  const withdrawalRecent=readStartedAt!=null && (local.withdrawalConfirmedAt>=readStartedAt||ownTransferRecent.get(local)>=readStartedAt);
  if(local.id===incoming.id&&incoming.ownTransferRejected)put("ownTransferRejected",true);
  if(!manual && !cuotaLocal && !withdrawalRecent && !protects("category") && incoming.category!=null && incoming.category!=="") put("category", incoming.category);
  if(incoming.amount!=null && isFinite(incoming.amount)) put("amount", incoming.amount);
  if(incoming.merchant!=null && incoming.merchant!=="") put("merchant", incoming.merchant);
  if(!protects("noCard")&&Object.prototype.hasOwnProperty.call(incoming,"noCard")) put("noCard", incoming.noCard||undefined);
  if(Object.prototype.hasOwnProperty.call(incoming,"obName")) put("obName", incoming.obName);
  if(incoming.extId) put("extId",incoming.extId);
  if(incoming.ingestEventId) put("ingestEventId",incoming.ingestEventId);
  if(incoming.nativeTwin){ put("nativeTwin",true); put("ingestOriginalTime",incoming.ingestOriginalTime); put("obOrd",incoming.obOrd); }
  // Un pull legacy sin cuenta no prueba que haya desaparecido la que ya sabemos.
  if(incoming.obAcc) put("obAcc",incoming.obAcc);
  if(Object.prototype.hasOwnProperty.call(incoming,"obPending")) put("obPending",incoming.obPending);
  if(incoming.obPendingRef) put("obPendingRef",incoming.obPendingRef);
  if(Object.prototype.hasOwnProperty.call(incoming,"origAmount")) put("origAmount", incoming.origAmount);
  if(Object.prototype.hasOwnProperty.call(incoming,"origCur")) put("origCur", incoming.origCur);
  /* `possibleDup` SÍ viaja (sufijo #dup del source). `possibleDupOf` NO: expenseFromRow no lo
     declara, y un put(undefined) borraba el gemelo local en CADA pull (ámbar Claude 12/9). */
  if(incoming.possibleDup) put("possibleDup", true);
  else if(incoming.possibleDup===false || incoming.possibleDup==null){
    /* Una fila sin #dup puede ser anterior a la reparación: no acredita «son distintos».
       En una pareja automática la decisión viaja en gemelos; false explícito conserva
       las respuestas del formato antiguo, distinto del undefined que decodifica la tabla. */
    if(Object.prototype.hasOwnProperty.call(incoming,"possibleDup") && !incoming.possibleDup && (!local.autoGemelo||incoming.possibleDup===false)){
      put("possibleDup", undefined);
      if(local.autoGemelo){put("gemeloSeparado",local.autoGemelo);put("autoGemelo",undefined);put("possibleDupOf",undefined);}
      /* Ventana mínima del anti-race de ingest: la fila nace #dup y después se libera. Si un pull
         cae justo entre ambos pasos, el siguiente debe adoptar también el origen confirmado;
         apagar solo la marca dejaba una notificación TR localmente disfrazada de Open Banking. */
      if((incoming.source==="macrodroid"||incoming.source==="wallet") && local.possibleDup){
        put("source",incoming.source);
        if(Object.prototype.hasOwnProperty.call(incoming,"ent")) put("ent",incoming.ent);
      }
    }
  }
  if(incoming.possibleDupOf!=null) put("possibleDupOf", incoming.possibleDupOf);
  /* Cuota de deuda (4.21.0): la marca que baja se adopta; una fila de la nube SIN marca no borra
     la local — el upsert con ignoreDuplicates puede dejar la fila vieja de la nube sin el sufijo. */
  // `cuotaPend`: él la puso a mano y la nube aún no lo ha confirmado; hasta entonces manda la de aquí.
  const cuotaPend=cuotaSinSubir(local);
  if(cuotaPend&&incoming.debtId===local.debtId&&incoming.category===local.category&&!!incoming.debtManual===!!local.debtManual) put("cuotaPend", undefined);
  if(incoming.debtId&&!protects("debtId")&&!(cuotaPend&&incoming.debtId!==local.debtId)){
    /* La marca «a mano» va con su deuda: baja con ella; una fila de la nube con la MISMA deuda y sin
       la marca no la quita (subida pendiente o un móvil viejo que la reescribió sin `~mano`). */
    if(incoming.debtManual) put("debtManual", true);
    else if(incoming.debtId!==local.debtId) put("debtManual", undefined);
    put("debtId", incoming.debtId);
  }
  /* Cargo de recibo (12/10/2026): la marca que baja se adopta, como la de la cuota. Una fila de
     la nube sin marca tampoco borra la local; la RETIRADA viaja por `reciboNo` en el estado, y
     `cargoDeRecibo` la respeta aunque esta fila siga marcada aquí. */
  if(incoming.reciboId && !incoming.debtId && !local.debtId && esFilaDeBanco(local)) put("reciboId", incoming.reciboId);
  /* Aportación a una meta (24/10/2026): aquí la nube SÍ manda también cuando no trae marca, porque
     quitarla en el otro móvil tiene que llegar a este y no hay otra vía (la cuota y el recibo
     tienen su lápida en el estado; esta no la necesita). Lo que la protege de una lectura vieja
     es `metaPend`: mientras este móvil no tenga el acuse de SU cambio, la fila local manda; en
     cuanto la nube dice lo mismo, deja de protegerse. Sin `metaPend` en las filas de la noti o a
     mano no hay nada que adoptar: la marca solo existe en las del banco. */
  if(esFilaDeBanco(local)){
    const metaIn=incoming.goalId||undefined;
    if(local.metaPend){ if((local.goalId||undefined)===metaIn) put("metaPend", undefined); }
    else put("goalId", metaIn);
  }
  // `bancoPend`: el banco que él eligió sin acuse. Si la nube ya lo tiene (acuse perdido), se adopta.
  if(local.bancoPend&&(incoming.ent||"")===(local.bancoPend.ent||"")){ put("ent", incoming.ent||undefined); put("bancoPend", undefined); }
  if(!local.noteEdited && Object.prototype.hasOwnProperty.call(incoming,"note")) put("note", incoming.note);
  const confirmed=Object.keys(preserved).filter(function(k){return incoming[k]===preserved[k]||((k==="debtId"||k==="noCard")&&!incoming[k]&&!preserved[k]);});
  if(confirmed.length){
    if(out===local)out=Object.assign({},local);
    const rest=Object.assign({},preserved);confirmed.forEach(function(k){delete rest[k];});
    if(Object.keys(rest).length)out.uuidPreserved=rest;else delete out.uuidPreserved;
  }
  // Una coincidencia semántica con otro UUID no es el recibo de esta escritura de ficha.
  // keepCategoryChoices puede sintetizar categoría desde catStale o una regla aprendida:
  // esa protección no es un eco remoto. Los otros campos se confirman por separado.
  const editConfirmed=local.id&&local.id===incoming.id?Object.keys(editPending).filter(function(k){return igual(k,editPending[k],local[k])&&igual(k,incoming[k],editPending[k])&&(k!=="category"||(!local.catStale&&!incoming.catStale));}):[];
  if(editConfirmed.length){
    if(out===local)out=Object.assign({},local);
    const rest=Object.assign({},editPending);editConfirmed.forEach(function(k){delete rest[k];});
    if(Object.keys(rest).length)out.expenseEditPending=rest;else delete out.expenseEditPending;
  }
  /* NO realinear `id` aquí: settings.expenseOrder indexa por id local, y en OB el uuid de la
     nube suele diferir (ignoreDuplicates). Cambiarlo huérfana el orden a mano (4.19.74). Tanda
     propia con remap de expenseOrder + possibleDupOf si hace falta para los PATCH. */
  if(out!==local&&ownTransferRecent.has(local))ownTransferRecent.set(out,ownTransferRecent.get(local));
  return out;
}
/* Mezcla el pull con lo local: refresca campos de claves ya vistas y solo AÑADE las nuevas.
   Nunca elimina una clave que solo exista en local (contención 4.18.6 / FIN-07). */
function esFilaDeBanco(e){ return e.source==="ob" || e.source==="ob-hist"; }
/* PUBLICIDAD QUE EL LECTOR DE NOTIS APUNTÓ COMO GASTO (fallo 5 de la 277, 02/12/2026). TR mandó
   «Invita a tus amigos… y obtén un 4,07 % TAE» y el servidor lo dio por gasto de 4,07 €. El
   servidor ya lo descarta (`RE_PROMO` de ingest_logic); esto quita el que ya se coló. Solo filas
   de notificación (nunca del banco ni a mano) cuyo concepto es promoción Y habla de un
   porcentaje: las dos cosas a la vez, para no tocar un «BAR GANADEROS» ni un «TIN TIN SHOP».
   Se quitan como un borrado (lápida + nube), así que tampoco vuelven con el pull. */
function esPublicidadDeNoti(e){
  if(!e || (e.source!=="macrodroid" && e.source!=="wallet")) return false;
  const t=String((e.merchant||"")+" "+(e.note||"")).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  return /\b(invita|invite|obten|amigos|friends)\b/.test(t) && /%|\b(tae|tin)\b/.test(t);
}
/* → {state, quitados}. Sin nada que quitar devuelve el MISMO estado (no reescribe el histórico). */
function quitaPublicidadNoti(s){
  const list=(s&&s.expenses)||[], quitados=list.filter(esPublicidadDeNoti);
  if(!quitados.length) return {state:s, quitados:quitados};
  let next=Object.assign({},s,{expenses:list.filter(function(e){ return quitados.indexOf(e)<0; })});
  quitados.forEach(function(e){ next=Object.assign(next,lapidaPon(next,expenseDeletionKey(e))); });
  return {state:next, quitados:quitados};
}
/* El nombre forma parte de la clave histórica, pero no crea otra fila con el MISMO UUID.
   En copias locales antiguas conserva por separado la última edición y la última nota humana;
   sin reloj, prefiere la copia viva y, a igualdad, la última. Un importe o referencia
   conflictivos se conservan por separado: la unicidad no puede borrar dinero. */
function expenseUuidIdentity(e,index){
  // Un UUID legacy conflictivo no autoriza a borrar dinero ni otra referencia bancaria.
  if(!e)return null;
  const first=index.get(e.id);
  if(!first&&!isExpenseUuid(e.id))return null;
  for(let p=first;p;p=p.next){
    const a=p.row;
    if(a===e||(a.amount===e.amount&&(expenseBankOf(a)||"")===(expenseBankOf(e)||"")&&(a.extId||"")===(e.extId||"")&&(!a.obAcc||!e.obAcc||String(a.obAcc)===String(e.obAcc)||!expenseBankOf(a)||isManualExpenseSource(a.source)||isManualExpenseSource(e.source))))return p;
  }
  // Casi todos los UUID son únicos: solo se comparan campos al volver a ver uno.
  const entry={row:e,next:first};index.set(e.id,entry);return entry;
}
function uniqueExpenseUuids(rows,delSet,index){
  const at=index||new Map(), out=[]; let changed=false;
  (rows||[]).forEach(function(e){
    const id=expenseUuidIdentity(e,at);
    if(!id||id.at===undefined){if(id)id.at=out.length;out.push(e);return;}
    changed=true;const i=id.at, a=out[i];
    const ad=expenseIsTombstoned(a,delSet),ed=expenseIsTombstoned(e,delSet);
    const winner=ad!==ed?(ad?e:a):((e.expenseEditAt||0)>=(a.expenseEditAt||0)?e:a);
    const note=(e.noteEditAt||0)!==(a.noteEditAt||0)?((e.noteEditAt||0)>(a.noteEditAt||0)?e:a):(e.noteEdited?e:a.noteEdited?a:winner);
    const merged=Object.assign({},winner,{note:note.note,noteEdited:note.noteEdited,noteEditAt:note.noteEditAt,notePending:note.notePending});
    if(a.ownTransferRejected||e.ownTransferRejected)merged.ownTransferRejected=true;
    const guarded=Object.assign({},a.uuidPreserved,e.uuidPreserved);
    const edited=function(x){return !!(x.catStale&&x.catStale.length)||x.catAckAt!=null;};
    const recentA=ownTransferRecent.get(a)||0,recentE=ownTransferRecent.get(e)||0;
    const newest=Math.max(a.catAckAt||0,e.catAckAt||0,a.expenseEditAt||0,e.expenseEditAt||0);
    const cat=Math.max(recentA,recentE)>newest?(recentE>=recentA?e:a):(edited(e)?e:edited(a)?a:winner);
    if(ownTransferRecent.has(cat))ownTransferRecent.set(merged,ownTransferRecent.get(cat));
    if(cat.category!=null){merged.category=cat.category;if(cat.catStale)merged.catStale=cat.catStale;if(cat.catAckAt!=null)merged.catAckAt=cat.catAckAt;}
    ['debtId','reciboId','noCard','goalId','metaPend'].forEach(function(k){
      const has=function(x){return Object.prototype.hasOwnProperty.call(x,k)&&x[k]!==undefined;};
      const selected=has(e)?e:has(a)?a:null;
      if(selected)merged[k]=selected[k];
    });
    // La marca «a mano» es de la fila que da la deuda, no de la otra copia.
    { const de=e.debtId!==undefined?e:a.debtId!==undefined?a:null; if(de&&de.debtManual&&de.debtId===merged.debtId) merged.debtManual=true; else delete merged.debtManual;
      if(de&&de.cuotaPend&&de.debtId===merged.debtId) merged.cuotaPend=true; else delete merged.cuotaPend; }
    if(merged.debtId)delete merged.reciboId;
    if(merged.debtId||merged.reciboId){ delete merged.goalId; delete merged.metaPend; }
    // Lo recuperado de otra copia no se pierde otra vez en un pull viejo.
    ['category','debtId','noCard'].forEach(function(k){if(merged[k]!==undefined&&a[k]!==e[k])guarded[k]=merged[k];});
    if(Object.keys(guarded).length)merged.uuidPreserved=guarded;
    const ap=a.renamePending,ep=e.renamePending;if(ap||ep)merged.renamePending=!ap?ep:!ep?ap:ep.at>=ap.at?ep:ap;
    out[i]=merged;
  });
  return changed?out:rows;
}
/* EL BANCO CORRIGE LA CUENTA DE UNA FILA (23/12/2026). La clave lleva la cuenta: la corregida entraba como otra
   y el gasto contaba dos veces. Es la misma fila si coinciden id, banco, comercio, importe y ordinal y no se
   contradicen las referencias: adopta la cuenta y el día de la nube y conserva todo lo demás. El día también, porque
   con el de antes la de la nube entraba como otra fila con el mismo id y se guardaba 50 por 25; solo se queda el de
   aquí si lo puso él. Si el móvil ya guardaba varias copias de ese id, pasan todas y se juntan en una sin perder lo
   suyo; con una sola que no case no se toca ninguna, porque elegir copiaba la categoría y la nota de una compra en
   otra, hasta de otro banco. Tampoco si la nube da ese id en dos cuentas ni si en la cuenta de antes, en la
   corregida o sin cuenta hay otro movimiento con la misma referencia: pasarían a ser uno.
   CON OTRA COMPRA IGUAL NO SE CAMBIA (23/12/2026): mismo día, importe y nombre, en la cuenta que sea, con el
   ordinal que sea y aunque sea un aviso o de otro banco. Al irse una, otra igual heredaba su ordinal y la lápida
   de una tercera la tapaba, aunque llegara después: se veían dos compras de tres. Si la igual aparece cuando ya
   se cambió, `separaIguales` lo deshace.
   LA LÁPIDA DE OTRA COMPRA NO LA TAPA (23/12/2026). La lápida dice cuenta, día, importe y comercio, no de cuál de
   dos compras iguales era: al pasar a una cuenta donde se había borrado una igual, el único gasto real dejaba de
   contar. Solo se cambia de cuenta si allí no queda tapada. Y la lápida puede llegar después (al volver a la app se
   leen los gastos, no el estado): `obAccAntes`, solo local, guarda las cuentas de las que viene, con el nombre y el
   día que tenía en cada una (y el de la nube, si aquí se quedó otro), y si la nube aún tiene la fila y aquí ha quedado tapada, también se deshace. Borrada de
   verdad ya no está en la nube. */
// El comercio, como lo dijo el banco: si él renombró el gasto, sigue siendo la misma fila.
function comercioDelBanco(e){ return e.obName!=null?e.obName:(e.merchant||""); }
// Lo que comparten dos compras iguales: con el nombre de él (por ese se borra) y con el del banco (por ese se reparten los ordinales).
function clavesDeIgual(e){ return [e.merchant||"",comercioDelBanco(e)].map(function(m){ return keyOfExpenseLegacy(Object.assign({},e,{merchant:m})); }); }
// Las de los días en los que estuvo antes de que la nube le cambiara también el día.
function clavesDeAntes(e){ return [].concat.apply([],(e.obAccAntes||[]).filter(function(a){ return a[2]; }).map(function(a){ return clavesDeIgual(Object.assign({},e,{merchant:a[1],date:a[2]})); })); }
// De quién es cada clave: su id, o null si es de más de uno.
function duenoDeClave(rows,claves){
  const de=new Map();
  rows.forEach(function(x){ if(!x||isManualExpenseSource(x.source)) return; claves(x).forEach(function(k){ const id=de.get(k); de.set(k,id===undefined||id===x.id?x.id:null); }); });
  return de;
}
/* Una fila que ya cambió de cuenta y ahora tiene otra igual (o la va a tener, con el nombre o el día que trae la
   nube), o que ha quedado tapada y sigue en la nube: la lista vuelve a ser la que habría sin el cambio. En su sitio,
   una copia por cada cuenta que tuvo, y ella al final, que es donde la habría puesto la nube: así cada una recupera
   su ordinal al repartirse, y la tapada guarda su hueco (sin ella el banco no dejaba entrar otra compra igual).
   `leidas`: la lectura entera de la nube; `incoming` llega de la app sin las filas con lápida. */
function separaIguales(rows,incoming,delSet,leidas){
  const importes=new Set(), movidas=new Map(), sigue=new Map();
  (rows||[]).forEach(function(e){ if(e&&e.obAccAntes){ importes.add(e.amount); movidas.set(e.id,[]); } });
  if(!importes.size) return rows;
  (incoming||[]).forEach(function(n){ const suyas=n&&movidas.get(n.id); if(suyas){ importes.add(n.amount); clavesDeIgual(n).forEach(function(k){ suyas.push(k); }); } });
  if(delSet) (leidas||incoming||[]).forEach(function(n){ if(n&&movidas.has(n.id)) sigue.set(n.id,n); });
  const tapada=function(e){ const n=sigue.get(e.id); return n&&expenseIsTombstoned(e,delSet)&&expenseIsTombstoned(refreshExpenseFromCloud(e,n),delSet); };
  // Solo lo de esos importes: esto corre en cada vuelta a la app con todo el histórico.
  const de=duenoDeClave(rows.concat(incoming||[]).filter(function(x){ return x&&importes.has(x.amount); }),clavesDeIgual);
  const out=[], alFinal=[]; let cambia=false;
  rows.forEach(function(e){
    if(!e||!e.obAccAntes||!tapada(e)&&!clavesDeIgual(e).concat(movidas.get(e.id)).concat(clavesDeAntes(e)).some(function(k){ return de.has(k)&&de.get(k)!==e.id; })){ out.push(e); return; }
    cambia=true;
    // Si volvió a una cuenta en la que ya estuvo con otro día, ahí la nube no habría puesto otra: se queda la de entonces.
    const volvio=e.obAccAntes.some(function(a){ return a[0]===e.obAcc; });
    e.obAccAntes.concat(volvio?[]:[[e.obAcc,e.merchant]]).forEach(function(a,i){
      const x=Object.assign({},e,{obAcc:a[0],merchant:a[0]===e.obAcc?e.merchant:a[1],date:a[2]||e.date}); delete x.obAccAntes;
      if(ownTransferRecent.has(e)) ownTransferRecent.set(x,ownTransferRecent.get(e));
      (i<e.obAccAntes.length?out:alFinal).push(x);
    });
  });
  return cambia?out.concat(alFinal):rows;
}
function cuentasDeLaNube(rows,incoming,delSet,fusion,readStartedAt){
  const nube=new Map();
  const deBanco=function(e){ return e&&e.id&&e.obAcc&&!isManualExpenseSource(e.source)&&expenseBankOf(e); };
  const casa=function(e,n){ return expenseBankOf(e)===expenseBankOf(n)&&e.amount===n.amount&&comercioDelBanco(e)===comercioDelBanco(n); };
  const dia=function(e){ return String(e.date).slice(0,10); };
  (incoming||[]).forEach(function(e){
    if(!deBanco(e)) return;
    const otra=nube.get(e.id);
    nube.set(e.id,otra===undefined||otra&&String(otra.obAcc)===String(e.obAcc)?e:null);
  });
  if(!nube.size) return rows;
  let out=rows, copias=null, sitios=null;
  const suya=function(e){ return expenseBankOf(e)+"|"+e.id; }, vistas=new Set();
  // Otra igual, o la misma referencia en una de sus cuentas o sin cuenta: la app daría las dos por una.
  const sitio=function(e,acc){ return clavesDeIgual(e).concat(e.extId?[JSON.stringify([expenseBankOf(e),acc?String(acc):"","r",e.extId])]:[]); };
  const ocupa=function(k){ const id=sitios.get(k); return id!==undefined&&id!==this.id; };
  const esElla=function(e,n){
    return deBanco(e)&&isExpenseUuid(e.id)&&casa(e,n)&&obOrdinalOf(e)===obOrdinalOf(n)
      &&!(e.extId&&n.extId&&e.extId!==n.extId&&e.extId!==n.obPendingRef);
  };
  (rows||[]).forEach(function(e){
    const n=e&&nube.get(e.id);
    if(!n||String(n.obAcc)===String(e.obAcc)||vistas.has(n)||!esElla(e,n)) return;
    vistas.add(n);
    // El banco puede renombrar la cuenta entera: se agrupan una vez, no una pasada por fila.
    if(!copias){ copias=new Map(); rows.forEach(function(x,i){ if(x){ const k=suya(x), l=copias.get(k); if(l) l.push(i); else copias.set(k,[i]); } }); }
    const donde=copias.get(suya(e)), ellas=donde.map(function(i){ return rows[i]; });
    if(!ellas.every(function(x){ return esElla(x,n); })) return;
    // Si el día de aquí lo puso él, la versión de la nube está retirada en la cuenta de aquí: su día se queda.
    const mia=delSet&&ellas.find(function(x){ return dia(x)!==dia(n)&&expenseIsTombstoned(Object.assign({},n,{obAcc:x.obAcc}),delSet); });
    const buena=mia||n, antes=[];
    ellas.forEach(function(x){
      (x.obAccAntes||[]).concat([[x.obAcc,x.merchant]]).forEach(function(a){
        const de=a[2]||dia(x)===dia(buena)?a:[a[0],a[1],x.date];
        // La cuenta a la que vuelve solo se apunta si allí tenía otro día.
        if(antes.some(function(b){ return b[0]===a[0]; })||a[0]===n.obAcc&&(!de[2]||dia({date:de[2]})===dia(buena))) return;
        antes.push(de);
      });
    });
    // Con el día de aquí, el de la nube también se apunta: es con el que ella la habría puesto en esa cuenta.
    if(mia&&!antes.some(function(b){ return b[0]===n.obAcc; })) antes.push([n.obAcc,n.merchant,n.date]);
    // Al juntar varias manda la referencia de la que ya estaba en esa cuenta: con la de otra, un renombrado de otro móvil no la reconocía y sumaba una más.
    const alli=ellas.find(function(x){ return x.obAcc===n.obAcc; });
    const nuevas=ellas.map(function(x){
      const y=Object.assign({},x,{obAcc:n.obAcc,date:dia(x)===dia(buena)?x.date:buena.date,obAccAntes:antes});
      if(alli){ if(alli.extId) y.extId=alli.extId; else delete y.extId; }
      return y;
    });
    // Lo que quedaría tras la fusión (`refresca`): el nombre nuevo de la nube no lo tapa la lápida del viejo.
    if(delSet&&nuevas.some(function(x){ return expenseIsTombstoned(refreshExpenseFromCloud(x,n),delSet); })) return;
    if(!sitios) sitios=duenoDeClave(rows.concat(incoming),function(x){ return sitio(x,x.obAcc); });
    if(ellas.some(function(x){ return clavesDeAntes(x).some(ocupa,x)||[x.obAcc,n.obAcc,""].some(function(acc){ return sitio(x,acc).concat(sitio(n,acc)).some(ocupa,x); }); })) return;
    if(out===rows) out=rows.slice();
    donde.forEach(function(i,j){
      let x=nuevas[j];
      if(ownTransferRecent.has(ellas[j])) ownTransferRecent.set(x,ownTransferRecent.get(ellas[j]));
      // Con varias copias, `uniqueExpenseUuids` las deja en una: lo que solo era una lectura vieja no puede pasar por elección suya.
      if(fusion&&donde.length>1) x=refreshExpenseFromCloud(x,n,readStartedAt);
      out[i]=x;
    });
  });
  return out;
}
// Con `aRatos`, la cuenta sin hacer: como en `expenseBankIdOrdinals`.
function mergeExpensesFromCloud(prevList, incoming, readStartedAt, delSet,identityScope,leidas,aRatos){
  const tramos=function*(l,fn){ for(let i=0,n=l?l.length:0;i<n;i++){ fn(l[i],i); if(i%25===24) yield; } };
  const cuenta=(function*(){
  const antes=prevList; prevList=cuentasDeLaNube(separaIguales(prevList,incoming,delSet,leidas),incoming,delSet,true,readStartedAt);
  yield;
  const ids=new Map(),unique=uniqueExpenseUuids(prevList,delSet,ids), deduped=unique!==antes;
  prevList=unique;
  yield;
  const all=(prevList||[]).concat(incoming||[]),combined=preferBookedExpenses(all,delSet);
  const scope=identityScope&&!deduped&&combined===all&&identityScope.rows===prevList&&identityScope.other===incoming?identityScope:expenseIdentityScopes(combined);
  const rows=yield* expenseBankIdOrdinals(combined,null,scope,true);

  const previousLength=(prevList||[]).length;
  const identitiesChanged=rows.some(function(e,i){return i<previousLength&&e!==prevList[i];});
  prevList=rows.slice(0,previousLength); incoming=rows.slice(previousLength);
  const byKey={}; const order=[]; const refs=new Map(); let zeroRemoved=false;
  const mergeKey=function(e){const id=expenseUuidIdentity(e,ids);if(id&&id.key!==undefined)return id.key;const ref=esFilaDeBanco(e)&&e.extId&&obReferenceKey(expenseReferenceScope(e,scope),e.extId,e.amount);let k=ref&&refs.get(ref);if(!k){k=expenseMergeKey(e,scope);if(ref)refs.set(ref,k);}if(id)id.key=k;return k;};

  yield* tramos(prevList,function(e){
    if(esFilaDeBanco(e)&&e.amount===0){zeroRemoved=true;return;}
    const k=mergeKey(e);
    if(!byKey[k]){ byKey[k]=e; order.push(k); }
  });
  let changed=deduped||identitiesChanged||zeroRemoved; let nuevos=0; const seen={};
  /* EL AVISO DEL MÓVIL GANA AL CARGO DE RECIBO DE SU MISMO DÍA, IMPORTE Y COMERCIO, llegue cuando
     llegue (cuarta revisión, 13/10/2026). Con el aviso ya en la lista el banco no añade su fila y
     el aviso cuenta, como siempre; si el aviso bajaba después, se fundía con la fila marcada y
     dejaba de contar (10,99 frente a 0 según el orden). Ahora los dos órdenes acaban igual.
     La fila que queda es LA MISMA de antes (su id, y con él el orden a mano; la categoría, la
     nota y el «no tarjeta» que él puso) con el origen del aviso y sin la marca. Y la fila del
     banco pierde la marca también en la nube (`sinMarca`, lo sube quien llama): con una
     marcada y otra no, el servidor contaba 10,99 o 0 según cuál leyera primero; sin marca, las
     dos son el mismo gasto y da igual cuál se quede. Se repite en cada pull mientras la nube
     siga trayendo la marca, por si aquella escritura no llegó. */
  const sinMarca=[];
  const suelta=function(fila){ const x=Object.assign({},fila); delete x.reciboId; sinMarca.push(x); return x; };
  const ganaAviso=function(k,inc){
    const loc=byKey[k];
    if(esFilaDeBanco(inc)){ if(inc.reciboId && !esFilaDeBanco(loc)) suelta(inc); return false; }
    if(!loc.reciboId) return false;
    byKey[k]=Object.assign({},suelta(loc),{source:inc.source,ent:inc.ent});
    changed=true;
    return true;
  };
  /* SI LA NUBE TRAE VARIAS FILAS CON ESTA CLAVE, REFRESCA LA QUE ES ESTA: la de su mismo id
     (13/10/2026). El aviso y el cargo del banco comparten clave y son dos filas en la nube; lo que
     él cambia aquí (categoría, «no tarjeta») se escribe por id en UNA de ellas. Refrescaba la
     primera que llegara: si era la otra, el segundo pull le devolvía la categoría y la tarjeta del
     aviso. Sin ninguna con su id (lo subió otro móvil), la primera, como siempre: esa espera
     en `espera` hasta ver si detrás viene la suya, sin otra pasada por la tabla. */
  const espera={}, hecha={}; let hayEspera=false;
  // Un mapa vacío sin confirmados no contiene nada que pueda ocultar la fila.
  // Los confirmados viven en WeakMap: su presencia mantiene la comprobación completa.
  const checkDeleted=delSet&&(Object.keys(delSet).length>0||expenseConfirmedSets.has(delSet));
  const refresca=function(k,inc){
    if(checkDeleted&&expenseIsTombstoned(inc,delSet)&&!expenseIsTombstoned(byKey[k],delSet))return;
    const loc=byKey[k]; let merged=refreshExpenseFromCloud(loc, inc, readStartedAt);
    /* EL DÍA CAMBIADO EN EL OTRO MÓVIL (22/12/2026). La corregida baja con el mismo id e importe, así que
       se funde con la de aquí, y se quedaba la fecha de aquí: al llegar la lápida de esa versión el gasto
       no salía ni recargando, con la fila bien puesta en la nube. En lo del banco la fecha también se
       mueve al contabilizarse: ahí solo se adopta si la versión de aquí ya está retirada, y no por ser el
       repetido de otra: con otro día dejaría de casar con esa lápida y volvería a contar. */
    if(inc.id===loc.id&&inc.date&&String(inc.date).slice(0,10)!==String(merged.date).slice(0,10)
      &&(isManualExpenseSource(loc.source)||(checkDeleted&&!obAbsorptionMatches(merged,delSet)&&expenseIsTombstoned(merged,delSet)))){
      merged=Object.assign({},merged,{date:inc.date});
      if(inc.obOrd!==merged.obOrd){ if(inc.obOrd) merged.obOrd=inc.obOrd; else delete merged.obOrd; }
    }
    // El importe corregido llega por la referencia; sin su ordinal caía en la ranura de otra igual y se fundían.
    else if(inc.id===loc.id&&merged.amount!==loc.amount&&inc.amount===merged.amount&&inc.obOrd&&inc.obOrd!==merged.obOrd)
      merged=Object.assign({},merged,{date:inc.date,obOrd:inc.obOrd});
    if(merged!==loc){ byKey[k]=merged; changed=true; }
  };
  yield* tramos(incoming,function(inc){
    if(esFilaDeBanco(inc)&&inc.amount===0)return;
    const k=mergeKey(inc);
    if(seen[k]){
      if(!ganaAviso(k,inc) && !hecha[k] && inc.id===byKey[k].id){ hecha[k]=1; delete espera[k]; refresca(k,inc); }
      return;
    }
    seen[k]=1;
    const loc=byKey[k];
    if(!loc){ byKey[k]=inc; order.push(k); changed=true; nuevos++; return; }
    if(ganaAviso(k,inc)) return;
    if(inc.id===loc.id){ hecha[k]=1; refresca(k,inc); }
    else { espera[k]=inc; hayEspera=true; }
  });
  if(hayEspera) for(const k in espera) refresca(k,espera[k]);
  const list=order.map(function(k){ return byKey[k]; });
  return { list:list, changed:changed, nuevos:nuevos, sinMarca:sinMarca };
  })();
  if(aRatos) return cuenta;
  let p; do p=cuenta.next(); while(!p.done); return p.value;
}

/* LA CATEGORÍA QUE ÉL ELIGIÓ NO LA DESHACE UN PULL (2026-10-02).
   Corregía a Restaurantes un comedor cuyo nombre lleva el de una aseguradora y cada día volvía a
   Recibos, por dos caminos: (1) la nube seguía con la categoría vieja —el UPDATE va por id y puede
   no tocar ninguna fila sin dar error— y `refreshExpenseFromCloud` pisa la de toda fila no manual;
   (2) el cargo del día siguiente lo categoriza el servidor por palabra clave, sin conocer lo
   aprendido, y `resolveCategory` acepta lo que venga.
   No se arregla con una regla de aseguradoras: el alias es ambiguo y un seguro de verdad tiene
   que seguir en Recibos. Se respeta SU decisión, y solo donde la tomó:
     · `catStale` (solo local) guarda las categorías que la nube aún puede devolver mientras la
       subida no esté CONFIRMADA. Sin confirmar, manda lo local y se reintenta con la identidad
       de la fila de la nube. Confirmada (`catAckAt`), cualquier lectura empezada después es la
       verdad, aunque diga la categoría vieja: es que la cambió en otro móvil.
       También en lo apuntado a mano: ahí la lectura no pisa la categoría, pero sin esta marca la elegida
       sin sesión o sin red no se volvía a subir nunca (23/12/2026).
     · una regla por comercio exacto + banco + con/sin tarjeta (`catRules`): un recibo domiciliado
       con el mismo nombre en otro banco no es el mismo sitio. La fila que este móvil ve por
       primera vez, con fecha POSTERIOR al instante en que lo enseñó, nace con lo aprendido.
       Lo anterior no se toca, tampoco en un móvil recién instalado ni al corregir un gasto
       antiguo; una fecha sin hora del mismo día cae antes y se queda como venga.
   Va ANTES de `mergeExpensesFromCloud` y solo prepara sus entradas: devuelve las mismas
   referencias si no hay nada que proteger, para no reescribir el histórico en cada pull. */
function catRuleKey(e){ return catKey(e&&e.merchant)+"|"+((e&&e.ent)||"")+"|"+((e&&e.noCard)?"0":"1"); }
/* ALIAS DE COMERCIO POR CÓDIGO (#754-6, 05/12/2026). Trade Republic avisa a veces con el código
   del comercio («Gastaste 4,50 € en 1801086») y él quiere llamarlo por su nombre. El nombre se
   guarda por código en `state.merchantAlias` (viaja con el estado, como `catRules`) y solo cambia
   lo que SE VE: la fila conserva `merchant` = código porque forma parte de la clave de borrados
   (`keyOfExpense`) y del casado del aviso de TR con el de Wallet. Así vale para los pagos pasados
   y para los siguientes con ese código sin reescribir nada. Las apuntadas a mano no tienen código. */
const COMERCIO_CODIGO_RE=/^\d{4,}$/;
function comercioCodigo(e){
  const m=String((e&&e.merchant)||"").trim();
  return e&&!isManualExpenseSource(e.source)&&COMERCIO_CODIGO_RE.test(m)?m:"";
}
function comercioVisto(e,alias){
  const c=comercioCodigo(e),a=c&&alias&&Object.prototype.hasOwnProperty.call(alias,c)?alias[c]:"";
  return typeof a==="string"&&a.trim()?a.trim():((e&&e.merchant)||"");
}
// → el mapa nuevo; nombre vacío o igual al código lo olvida.
function comercioAliasPon(alias,codigo,nombre){
  const out=Object.assign({},alias||{}),n=String(nombre||"").trim();
  if(!n||n===codigo) delete out[codigo]; else out[codigo]=n;
  return out;
}
function catStaleAfter(e, newCat){
  if(!e || e.category===newCat) return e&&e.catStale;
  const prev=(e.catStale||[]).filter(function(c){ return c!==newCat; });
  return prev.indexOf(e.category)<0 ? prev.concat([e.category]) : prev;
}
// La nube confirmó que escribió `cat` en esa fila: desde `at`, lo que lea de ella es verdad.
function ackCategoryWrite(list, row, cat, at){
  const scope=expenseIdentityScopes((list||[]).concat([row])),k=expenseMergeKey(row,scope);
  let out=list;
  (list||[]).forEach(function(e,i){
    if(!e.catStale || e.category!==cat || e.catAckAt!=null || expenseMergeKey(e,scope)!==k) return;
    if(out===list) out=list.slice();
    out[i]=Object.assign({},e,{catAckAt:at});
  });
  return out;
}
function keepCategoryChoices(prevList, incoming, readStartedAt,identityScope){
  const out={ prev:prevList, incoming:incoming, recat:[] };
  // La cuenta corregida solo sirve aquí para casar la fila con la de la nube: cambiarla lo decide la fusión, que ve las lápidas.
  const antes=prevList; prevList=cuentasDeLaNube(prevList,incoming);
  let scope=identityScope&&identityScope.rows===prevList&&identityScope.other===incoming?identityScope:null;
  const mergeKey=function(e){if(!scope)scope=expenseIdentityScopes(prevList,incoming);return expenseMergeKey(e,scope);};
  // De una compra guardada en dos filas manda la que lleva lo que él puso: la otra pudo quedarse con la categoría vieja y la marca.
  const stale={}; let hayStale=false;
  (prevList||[]).forEach(function(e,i){ if(e && e.catStale){ const k=mergeKey(e); if(stale[k]==null||e.catStale.indexOf(e.category)<0) stale[k]=i; hayStale=true; } });
  let minAt=Infinity;
  for(const k in USER_CAT_RULES){ const at=USER_CAT_RULES[k]&&USER_CAT_RULES[k].at; if(Number.isFinite(at) && at<minAt) minAt=at; }
  if(!hayStale && minAt===Infinity) return out;
  // `expenseFromRow` emite siempre ISO en UTC: comparar texto descarta el histórico sin parsear.
  const minIso=minAt===Infinity ? "" : new Date(minAt).toISOString();
  let prevKeys=null;
  const esNueva=function(k){
    if(!prevKeys){ prevKeys={}; (prevList||[]).forEach(function(e){ prevKeys[mergeKey(e)]=1; }); }
    return !prevKeys[k];
  };
  const swap=function(i, row){ if(out.incoming===incoming) out.incoming=incoming.slice(); out.incoming[i]=row; };
  const soltar=function(at, loc){
    if(out.prev===antes) out.prev=(antes||[]).slice();
    const libre=Object.assign({},loc); delete libre.catStale; delete libre.catAckAt;
    if(ownTransferRecent.has(loc))ownTransferRecent.set(libre,ownTransferRecent.get(loc));
    out.prev[at]=libre;
  };
  (incoming||[]).forEach(function(inc, i){
    if(hayStale){
      const at=stale[mergeKey(inc)];
      if(at!=null){
        const loc=out.prev[at];
        if(!loc.catStale) return;   // misma clave repetida en el pull: ya se resolvió arriba
        if(loc.catAckAt!=null){
          // Lectura empezada antes de la confirmación (o sin hora): puede ser una foto vieja.
          if(readStartedAt!=null && loc.catAckAt<readStartedAt) soltar(at, loc);
          else if(inc.category!==loc.category) swap(i, Object.assign({},inc,{category:loc.category}));
        }else if(inc.category!==loc.category && loc.catStale.indexOf(inc.category)>=0){
          swap(i, Object.assign({},inc,{category:loc.category}));
          out.recat.push({ expense:inc, cat:loc.category });
        }else{
          // La nube ya dice lo mismo, o decidió otra cosa en otro móvil: deja de proteger.
          soltar(at, loc);
        }
        return;
      }
    }
    if(minAt===Infinity || !CAT[inc.category] || isManualExpenseSource(inc.source)) return;
    if(!(inc.date>minIso)) return;
    // Fecha ilegible = no se sabe si es posterior: no se toca (`dateMs` la daría por hoy).
    const ms=Date.parse(inc.date);
    const rk=catRuleKey(inc);
    // Mismo banco y forma de pago, aunque el comercio venga escrito distinto (`aprendidoPorBase`).
    const rule=USER_CAT_RULES[rk] || aprendidoPorBase(USER_CAT_RULES, inc.merchant, function(v){ return v&&v.cat; }, rk.slice(rk.indexOf("|")));
    if(!rule || rule.cat===inc.category || !CAT[rule.cat] || !(ms>rule.at)) return;
    if(!esNueva(mergeKey(inc))) return;
    swap(i, Object.assign({},inc,{category:rule.cat, catStale:[inc.category]}));
    out.recat.push({ expense:inc, cat:rule.cat });
  });
  return out;
}
/* Lo aprendido ANTES de existir las reglas no trae ni fecha ni contexto. No se inventan: se
   deducen de las filas que él ya tiene corregidas (mismo comercio, categoría = la aprendida) y
   valen desde hoy. Sin ninguna fila que lo pruebe no hay regla, y la próxima corrección la crea.
   Una vez, y solo con gastos cargados: llegan en un segundo viaje (ver `fixMovInvasion`). */
function seedCatRules(s){
  if(!s || s._catRulesSeed || !Array.isArray(s.expenses) || !s.expenses.length) return s;
  const ov=s.catOverrides||{}, rules=Object.assign({}, s.catRules||{}), ahora=Date.now();
  if(Object.keys(ov).length){
    s.expenses.forEach(function(e){
      if(!e || isManualExpenseSource(e.source)) return;
      const cat=ov[catKey(e.merchant)], k=catRuleKey(e);
      if(cat && cat===e.category && CAT[cat] && !rules[k]) rules[k]={ cat:cat, at:ahora };
    });
  }
  return Object.assign({}, s, { catRules:rules, _catRulesSeed:true });
}

/* ¿El estado bajado de la nube tiene forma válida? Evita machacar lo local con algo corrupto/parcial.
   (Los arrays pueden estar vacíos —usuario nuevo— pero deben EXISTIR y ser arrays.) */
function validCloudState(s){
  if(!s || typeof s!=="object") return false;
  return ["accounts","investments","debts","fixed"].every(function(k){ return Array.isArray(s[k]); });
}

/* La copia se inspecciona sin normalizarla: corregirla al abrir ocultaría datos dañados y
   haría pasar por recuperación una identidad inventada (ensayo OPS-02, 2026-09-27). */
function validateBackupSnapshot(s){
  const object=function(v){ return v!=null && typeof v==="object" && !Array.isArray(v); };
  const bad=function(reason){ return {ok:false,reason:reason}; };
  if(!object(s)) return bad("root");
  const required=["accounts","investments","debts","fixed","expenses"];
  for(const key of required){ if(!Array.isArray(s[key])) return bad("arrays"); }
  const arrays=required.concat(["assets","goals","metasQuitadas","flows","oneoffs","aportaciones","shared","obAccounts","obSinSaldo"]);
  for(const key of arrays){
    if(s[key]==null && required.indexOf(key)<0) continue;
    if(!Array.isArray(s[key]) || s[key].some(function(v){ return !object(v); })) return bad("rows");
  }
  if(s.settings!=null && !object(s.settings)) return bad("settings");
  // `ahorroMes` es un número de euros o null (sin fijar); otra cosa es una copia dañada, no un ahorro.
  if(s.ahorroMes!=null && (typeof s.ahorroMes!=="number" || !Number.isFinite(s.ahorroMes) || s.ahorroMes<0)) return bad("ahorro");
  if(s.deleted!=null && (!Array.isArray(s.deleted) || s.deleted.some(function(k){ return typeof k!=="string"; }))) return bad("deleted");
  const seen=Object.create(null);
  for(const e of s.expenses){
    if(isExpenseUuid(e.id)){
      if(seen[e.id]) return bad("duplicate_id");
      seen[e.id]=true;
    }
    if(typeof e.amount!=="number" || !Number.isFinite(e.amount)) return bad("amount");
    // La app conserva también fechas d/m/a y milisegundos. No convertirlas ni usar
    // dateMs: su fallback a hoy haría pasar una fecha ilegible por una fecha conocida.
    const rawDate=typeof e.date==="string"?e.date.trim():e.date;
    const ms=typeof rawDate==="number"?new Date(rawDate).getTime():typeof rawDate==="string" && rawDate?_pdMs(rawDate):NaN;
    if(!Number.isFinite(ms)) return bad("date");
    const iso=typeof rawDate==="string" && rawDate.match(/^(\d{4})-(\d{2})-(\d{2})(?:T|$)/);
    const human=typeof rawDate==="string" && rawDate.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if(iso || human){
      let y=+(iso?iso[1]:human[3]); if(human && y<100) y+=2000;
      const m=+(iso?iso[2]:human[2]), d=+(iso?iso[3]:human[1]);
      const check=new Date(0); check.setUTCHours(0,0,0,0); check.setUTCFullYear(y,m-1,d);
      if(check.getUTCFullYear()!==y || check.getUTCMonth()!==m-1 || check.getUTCDate()!==d) return bad("date");
    }
    // Metadatos antiguos se muestran crudos, nunca se aplican: no impedir inspeccionarlos.
    // Sin UUID válido se conserva la fila separada, sin inventar una identidad.
    if(e.origAmount!=null && (typeof e.origAmount!=="number" || !Number.isFinite(e.origAmount))) return bad("amount");
  }
  // Un objeto recibido de JSON no tiene ciclos ni NaN; esto protege también llamadas locales.
  const json=function(v,depth){
    if(depth>40) return false;
    if(v===null || typeof v==="string" || typeof v==="boolean") return true;
    if(typeof v==="number") return Number.isFinite(v);
    if(typeof v!=="object") return false;
    return Object.keys(v).every(function(k){ return json(v[k],depth+1); });
  };
  if(!json(s,0)) return bad("json");
  return {ok:true};
}

/* El perfil guarda SOLO nombre y apodo. Antes se pedían nacionalidad, dirección, teléfono,
   residencia fiscal, trabajo, sueldo, origen del patrimonio y propósito inversor (copiado de la
   ficha de un banco) y todo eso viajaba a la nube con el estado. Decisión del dueño, 2026-10-14:
   fuera por privacidad. Se aplica al CARGAR el estado y al SUBIRLO, así una copia vieja que
   vuelva de la nube no los resucita y la fila de la nube se reescribe sin ellos en la
   primera subida. Idempotente: si ya está limpio devuelve el mismo objeto. */
function perfilSinDatosBanco(s){
  const st=s&&s.settings, p=st&&st.profile;
  if(!p||typeof p!=="object") return s;
  const ks=Object.keys(p);
  if(ks.every(function(k){ return k==="handle"||k==="fullName"; })) return s;
  const np={};
  if(p.handle!=null) np.handle=p.handle;
  if(p.fullName!=null) np.fullName=p.fullName;
  return Object.assign({},s,{settings:Object.assign({},st,{profile:np})});
}
/* Para el push FRECUENTE a la nube (cada ~1,2s): los gastos viven en su tabla `expenses`
   (fuente de verdad), así que NO los duplicamos en el JSONB de app_state → se mantiene ligero
   aunque haya miles de gastos. El backup diario sí guarda el estado completo. */
// INC-0410: la base y los borradores en conflicto son privados de ESTE dispositivo.
// Comparar por campo permite conservar dos ediciones disjuntas sin sumar saldos absolutos.
function goalSyncEqual(a,b){
  if(a===b) return true;
  if(!a || !b || typeof a!=="object" || typeof b!=="object" || Array.isArray(a)!==Array.isArray(b)) return false;
  const ak=Object.keys(a),bk=Object.keys(b);
  return ak.length===bk.length && ak.every(function(k){ return Object.prototype.hasOwnProperty.call(b,k) && goalSyncEqual(a[k],b[k]); });
}
function goalSyncCopy(v){ return v===undefined?undefined:JSON.parse(JSON.stringify(v)); }
/* LO QUE NO CAMBIA CONSERVA SU OBJETO (23/12/2026, «la primera vez que abres se laguea un montón»).
   La primera lectura de la nube traía casi siempre lo mismo que ya había, pero en objetos nuevos: `useMemo`
   compara por referencia, así que se rehacía la app entera justo al irse la ardilla. Aquí cada porción con el
   contenido idéntico sigue siendo la de antes; el valor no cambia nunca, solo quién lo guarda. Las claves
   privadas (`_goalSync`, `_planSync`…) se dejan: sus efectos SÍ tienen que enterarse de cada lectura. */
function goalSyncKeepEqual(prev,next){
  if(!prev||!next||prev===next) return next;
  const hay=Object.prototype.hasOwnProperty;
  const junta=function(a,b){
    let out=b;
    Object.keys(b).forEach(function(k){
      if(k[0]==="_"||a[k]===b[k]||!hay.call(a,k)||!goalSyncEqual(a[k],b[k])) return;
      if(out===b) out=Object.assign({},b);
      out[k]=a[k];
    });
    return out;
  };
  const out=junta(prev,next),p=prev.settings,n=out.settings;
  if(!p||!n||p===n) return out;
  // Un ajuste distinto no puede arrastrar a los demás: Inicio y Plan miran cada ajuste por separado.
  const ajustes=junta(p,n);
  return ajustes===n?out:Object.assign({},out,{settings:ajustes});
}
/* Y solo si lo pintado es de HACE NADA, o sea la primera lectura tras abrir (30 s). Muchos `useMemo` leen la hora sin
   tenerla en sus deps (el ciclo de nómina mira 45 días atrás a la hora exacta, el reparto mira el mes) y quien
   los ponía al día en cada lectura de después era justo esa sustitución. Conservar también entonces dejaría cifras de
   ayer; una señal de «día nuevo» no basta, porque el ciclo cambia sin cambiar el día. El día sí se mira: abrir
   a las 23:59 y leer a las 00:00 es otro día, el del móvil o el de Madrid (en Canarias no coinciden).
   Tampoco si en ese rato vence algo a su hora exacta: la nómina a los 45 días (`lastPaydayOf`), el sueldo a los 40 y 110
   (`repSueldoHabitual`), la lectura de Trade Republic al día y a los 30 (`saldoLoMandaPuenteNativo`), una suscripción
   que deja de estar viva a los 21 días la semanal y a los 400 la anual (`detectSubscriptions`) o un apunte con hora de
   dentro de un momento. Si se conserva justo ahí, lo vencido sigue contando hasta la próxima lectura. */
function nubePuedeConservar(calculado,ahora,s){
  if(!(ahora>=calculado&&ahora-calculado<30000)) return false;   // un reloj que retrocede tampoco vale
  const dia=function(ms){ return new Date(ms).toDateString()+netWorthDay(ms); };
  if(dia(calculado)!==dia(ahora)) return false;
  const vence=function(ms){ return [0,1,21,30,40,45,110,400].some(function(d){ const t=ms+d*86400000; return t>=calculado&&t<=ahora; }); };
  const exps=s&&s.expenses||[], marcas=gastosMs(exps);
  // `gastosMs` pone «ahora» a una fecha ilegible, y esa no vence: contarla dejaría sin conservar siempre.
  return ![s&&s.lastTrCash,s&&s.lastTrSync].some(function(x){ return x&&vence(new Date(x).getTime()); })
    &&!exps.some(function(e,i){ return vence(marcas[i])&&!!e&&!isNaN(_pdMs(String(e.date||"").trim())); });
}
/* Asientos de la despensa (`usarDespensa`, 17-plan-reparto) en `reservaLog`.
   Solo lo cambia un toque de la persona: deshacer lo deja a 0 con `deshecha` y no se borra, y así no lo resucita el móvil que
   aún no lo vio. Sin esa marca, un importe menor es la rebaja que las versiones hasta la 341 guardaban solas al abrir, y no se
   acepta: gana el mayor. Lo que de verdad sobra se mira al pintar (`despensaAlDia`).
   `n` es la vez que se usa en el periodo y `v` cuántas se ha vuelto a usar esa misma vez tras deshacerla. */
function esDespensa(x){ return !!x&&Number.isFinite(x.despensa); }
// Los que son un toque; los que llevan `de` los escribe `despensaCon`.
function despensaToques(log){ return (log||[]).filter(function(x){ return esDespensa(x)&&!x.de&&typeof x.id==="string"&&isFinite(x.amount); }); }
function despensaMs(x){ return Date.parse(x.date); }
function despensaMes(ms){ return madridYmdParts(ms).ym; }
/* El inicio de «Mi ciclo» puede moverse (otra nómina, un cobro corregido) y sigue siendo el mismo periodo: hasta lo que separa a
   las nóminas de un grupo. El medio día de más es por el cambio de hora: con uno entero, dos ciclos a 11 días justos eran uno. */
function despensaMismo(a, b){ return Math.abs(a-b)<(NOMINAS_VENTANA_DIAS+0.5)*864e5; }
// ¿Se hizo uno sabiendo ya del otro? Entonces son dos toques, tengan el número que tengan.
function despensaVisto(a, b){ return (a.vio||[]).includes(b.id)||(b.vio||[]).includes(a.id); }
/* ¿Es el mismo toque, anotado en dos móviles? La misma vez, sin haberse visto, y el más antiguo cae en el periodo del más nuevo:
   de haberlo conocido llevaría el número siguiente. Así da igual que uno esté en «mes» y el otro en «Mi ciclo». Antes de ese
   inicio son dos toques, salvo que el inicio sea el mismo movido unos días. */
function despensaPar(a, b){
  if(a.id===b.id) return true;
  if(a.n!==b.n||despensaVisto(a,b)) return false;
  const ta=despensaMs(a), tb=despensaMs(b);
  return Math.min(ta,tb)>=(ta<=tb?b:a).despensa||!!a.ciclo===!!b.ciclo&&despensaMismo(a.despensa,b.despensa);
}
function despensaUne(g, x){
  const vg=g.v||1, vx=x.v||1, extra={};
  // En orden: los dos móviles tienen que escribir lo mismo.
  const vio=Array.from(new Set((g.vio||[]).concat(x.vio||[]))).sort();
  if(vio.length) extra.vio=vio;
  // Vuelta a usar tras deshacerla, manda la última.
  if(vg!==vx) return Object.assign({},vx>vg?x:g,extra);
  const f=despensaMs, mg=despensaMes(f(g)), mx=despensaMes(f(x));
  // En el mes del primero. Dentro de él, la que sigue sin cerrar: si toca cerrarla, se ve al pintar.
  const suya=mg!==mx?mx<mg:!!x.cerrada===!!g.cerrada?(x.cerrada?f(x)<f(g):f(x)>f(g)):!!g.cerrada, q={};
  if(x.deshecha||g.deshecha){ extra.amount=0; extra.deshecha=true; }else extra.amount=Math.min(g.amount,x.amount);
  if(suya) extra.date=x.date;
  const out=Object.assign({},g,extra);
  if(!x.cerrada) delete out.cerrada;
  delete out.q;
  Object.keys(g.q||{}).forEach(function(k){ if(x.q&&x.q[k]>0) q[k]=Math.min(g.q[k],x.q[k]); });
  if(Object.keys(q).length) out.q=q;
  return out;
}
/* El registro con lo que se ha quitado a un toque de un mes que ya pasó (`q`, en céntimos por mes): ese mes no se toca, y la baja
   va en un asiento positivo en el mes en que se quitó. Se rehace desde el toque, así que no puede quedar suelto. */
function despensaCon(log){
  const out=(log||[]).filter(function(x){ return !esDespensa(x)||!x.de; });
  despensaToques(out).forEach(function(x){
    let hay=Math.round(-x.amount*100);
    Object.keys(x.q||{}).sort().forEach(function(mes){
      const c=Math.min(hay,x.q[mes]);
      if(!(c>0)||mes<=despensaMes(despensaMs(x))) return;
      hay-=c;
      out.push({id:x.id+"|"+mes,amount:c/100,date:new Date(inicioDeMesMs(Date.parse(mes+"-15T12:00:00Z"))).toISOString(),despensa:x.despensa,de:x.id});
    });
  });
  return out;
}
// El registro `log` con los asientos de la despensa de las dos partes, uno por toque.
function despensaJunta(log, a, b){
  const suyas=[], f=despensaMs;
  despensaToques((a||[]).concat(b||[])).sort(function(x,y){ return f(x)-f(y)||x.despensa-y.despensa||(x.id<y.id?-1:x.id>y.id?1:0); }).forEach(function(x){
    let i=suyas.findIndex(function(g){ return g.id===x.id; });
    if(i<0) i=suyas.findIndex(function(g){ return despensaPar(g,x); });
    if(i<0) suyas.push(Object.assign({},x)); else suyas[i]=despensaUne(suyas[i],x);
  });
  return despensaCon((log||[]).filter(function(x){ return !esDespensa(x); }).concat(suyas));
}
/* Sin los asientos de la despensa: se unen solos (`despensaJunta`) y no son de ninguna meta. Contándolos, usarla en un móvil
   mientras el otro aparta para una meta era un conflicto y se perdía una de las dos cosas. */
function goalSyncReserves(s){ return {rules:(s.settings||{}).reservaRules||[],log:(s.reservaLog||[]).filter(function(x){ return !esDespensa(x); })}; }
function goalSyncSnapshot(s){
  // La copia recuperable conserva también cuentas/deudas y campos desconocidos, sin duplicar históricos.
  const prune=function(v){
    if(v==null || typeof v!=="object")return v;
    if(Array.isArray(v))return v.map(prune);
    const out={};Object.keys(v).forEach(function(k){
      // Un campo sin valor no llega al disco: guardándolo aquí, la copia nunca cuadraba con la leída y el aviso no salía.
      if(v[k]===undefined||["expenses","bankTx","profile","_goalSync","_planSync","_stateSync","_balHistoryRevision"].indexOf(k)>=0 || /(?:history|histories|historico|historicos)$/i.test(k))return;
      Object.defineProperty(out,k,{value:prune(v[k]),enumerable:true,writable:true,configurable:true});
    });return out;
  };
  return prune(s);
}
function goalSyncRecords(list){
  const out=[];
  (Array.isArray(list)?list:[]).forEach(function(r){
    if(!r || !r.local) return;
    const v={code:r.code,local:goalSyncSnapshot(r.local)};
    if(r.goalId) v.goalId=r.goalId; if(r.fields) v.fields=goalSyncCopy(r.fields); if(r.mano) v.mano=true; if(r.duda) v.duda=true; if(r.copia) v.copia=goalSyncCopy(r.copia); if(r.notified) v.notified=true;
    const same=function(x){const a=Object.assign({},x),b=Object.assign({},v);delete a.notified;delete b.notified;return goalSyncEqual(a,b);};
    const i=out.findIndex(same);if(i<0) out.push(v);else if(v.notified) out[i].notified=true;
  });
  // Los estados enteros pesan y bastan tres; una copia de dinero que se perdió no la puede sacar otra más nueva.
  let sobran=out.filter(r=>!r.copia).length-3;
  return out.filter(r=>r.copia||sobran--<=0);
}
function goalSyncStore(key,meta){
  const blocked=goalSyncStore.blocked||(goalSyncStore.blocked={});
  if(blocked[key]===meta.owner) return [];
  const cache=goalSyncStore.cache||(goalSyncStore.cache={}),cached=cache[key];
  if(cached && cached.owner===meta.owner && cached.input===meta.conflicts)return cached.records;
  const part=key+"_goal_conflicts",disk=mcLoadRaw(part),records=goalSyncRecords(meta.conflicts);
  records.forEach(function(r){
    if(disk && disk.owner===meta.owner && (disk.records||[]).some(function(old){const a=Object.assign({},old),b=Object.assign({},r);delete a.notified;delete b.notified;return old.notified && goalSyncEqual(a,b);})) r.notified=true;
  });
  const next={owner:meta.owner,records:records};
  if(!goalSyncEqual(disk,next)) mcSaveRaw(part,next);
  cache[key]={owner:meta.owner,input:meta.conflicts,records:records};
  return records;
}
function goalSyncNotify(key,meta,emit){
  const records=goalSyncStore(key,meta),pending=records.filter(function(r){return !r.notified;});
  if(!pending.length) return;
  pending.forEach(function(r){r.notified=true;});
  const next={owner:meta.owner,records:records},part=key+"_goal_conflicts";mcSaveRaw(part,next);
  // Sin confirmación durable no se emite: el fallback en memoria no prueba un próximo arranque.
  try{if(!goalSyncEqual(JSON.parse(localStorage.getItem(part)),next)){delete goalSyncStore.cache[key];return;}}catch(e){delete goalSyncStore.cache[key];return;}
  pending.forEach(function(r){emit(r);});
}
function goalSyncClear(key,owner){
  const disk=mcLoadRaw(key+"_goal_conflicts");
  if(disk && disk.owner===owner){store.del(key+"_goal_conflicts");delete _mem[key+"_goal_conflicts"];}
  const blocked=goalSyncStore.blocked||(goalSyncStore.blocked={});blocked[key]=owner;
  if(goalSyncStore.cache)delete goalSyncStore.cache[key];
}
function goalSyncActivate(key,owner){
  const blocked=goalSyncStore.blocked;if(blocked && blocked[key]===owner)delete blocked[key];
}
/* METAS EN VARIOS MÓVILES (24/12/2026). Dos cosas se aprendieron con dinero de por medio:
   - QUITAR UNA META LA APARTA. El aporte es una marca en el gasto y viaja por su tabla, así que quien quita la meta puede no saber
     que el otro la está usando. Pasa a `metasQuitadas`, que viaja, y se sigue fusionando igual que las de la lista: si hay que
     devolverla está al día y no hace falta reconstruirla. Los móviles sin actualizar no ven esa lista, pero la conservan.
   - LO GUARDADO SON DOS COSAS: lo suyo y los asientos de las reservas. Compararlo entero perdía el asiento de un móvil cuando el otro
     tocaba la cifra (50 € de menos). Cada parte se une por su lado y lo guardado se rehace con el registro que queda.
   - LO SUYO VA EN `marca`, con su signo: {m: "+" sumó o "=" fijó, s: lo suyo, id: una por escritura, de: la que había en la nube al
     escribir, n: los aportes a mano aún sin confirmar, por: el asiento automático que la causó}. De `saved` solo no se puede sacar: está
     recortado a 0. Unir no la rehace nunca y su hora no existe a propósito: dos relojes no deciden dinero. */
function goalSyncAsentado(log,id){
  // Liberar una reserva no se lo quita a la meta: solo cuentan los asientos originales.
  return (log||[]).reduce((n,x)=>x&&x.goalId===id&&x.amount>0&&!x.releaseOf?n+(typeof x.aportado==="number"?x.aportado:x.amount):n,0);
}
function goalSyncMarcaId(g){ return g&&g.marca&&g.marca.id||""; }
// Vale si con los asientos de esa misma copia da lo que enseña. Si no, la tocó después un móvil que no la conoce.
function goalSyncVale(g,asentado){ const m=g.marca; return !!m&&!!m.id&&typeof m.s==="number"&&goalSyncNum(Math.max(0,m.s+asentado))===goalSyncNum(g.saved); }
function goalSyncSuyo(g,asentado){ return goalSyncVale(g,asentado)?g.marca.s:goalSyncNum((Number(g.saved)||0)-asentado); }
/* ESCRIBIR LO SUYO: la meta `g` enseñando `saved`, con su marca. Es el único sitio que la pone. `modo` "+" suma; "=" fija. Se parte
   de lo que se VE: con la cuenta por debajo de 0 enseña 0, y quien pone 50 tiene que ver 50. PURA: el id viene de fuera. */
function goalSyncEscribe(s,g,saved,modo,id,por){
  // Sin sesión, lo confirmado está en `_baseSalida`. Sin mirarlo, un aporte que ya estaba en la nube pasaba por perdido y la copia ofrecía
  // sumarlo otra vez: 270 en vez de 220 (25/12/2026).
  const fuera=s&&!s._goalSync&&s._baseSalida, gs=fuera&&fuera.owner===s._historyOwner?fuera._goalSync:s&&s._goalSync;
  const base=gs&&(gs.base||[]).concat(gs.apartadas||[]).find(x=>x&&x.id===g.id), de=goalSyncMarcaId(base), antes=g.marca, viva=antes&&antes.id&&antes.id!==de?antes:null;
  const m={m:modo,s:goalSyncNum(saved-goalSyncAsentado(s&&s.reservaLog,g.id)),id:id};
  if(de) m.de=de;
  // Varios aportes sin red son varios: si se pierden, se ofrecen todos menos los que sí llegaron.
  const n=(modo==="+"||por)&&viva&&viva.n||[];
  if(modo==="+") m.n=n.concat([[id,goalSyncNum(saved-(g.saved||0))]]); else if(n.length) m.n=n;
  if(por){ m.por=por; if(viva&&(!viva.por||viva.mano)) m.mano=true; }
  return Object.assign({},g,{saved:saved,marca:m});
}
/* La meta `g` justo antes de recibir el asiento `idAsiento` creado AQUÍ. Si enseñaba 0 debiendo, parte de 0; el id sale del asiento para
   que dos móviles que asientan el mismo mes hagan la misma escritura. Leerlo de la nube nunca pasa por aquí. */
function goalSyncAntesDeAsentar(s,g,idAsiento){
  const a=goalSyncAsentado(s.reservaLog,g.id);
  return goalSyncSuyo(g,a)+a<0?goalSyncEscribe(s,g,0,"=","s"+idAsiento,idAsiento):g;
}
/* ¿La escritura `r` de la nube se hizo habiendo leído la `l` de aquí? "si", "no" o "?" si no se puede saber: entre las dos hubo otras que
   este móvil no vio. `b`, la confirmada. */
function goalSyncVino(l,r,b){
  const idL=l.id, idR=r&&r.id||"", deR=r&&r.de||"";
  // También si la de la nube lleva dentro el aporte de aquí: la hizo este mismo móvil encima.
  if(idR===idL||deR===idL||(r&&r.n||[]).some(y=>y[0]===idL)) return "si";
  return idR===b||deR===(l.de||"")?"no":"?";
}
// Cada móvil asienta el mes a su hora: el mismo asiento con otra fecha, o en otro sitio de la lista, no es un cambio. Ni qué marca vio.
function goalSyncSinFecha(r){
  const pon=l=>l.slice().sort((a,b)=>String(a&&a.id)<String(b&&b.id)?-1:String(a&&a.id)>String(b&&b.id)?1:0);
  return {rules:pon(r.rules||[]),log:pon((r.log||[]).map(x=>{ if(!x||!x.id) return x; const y=Object.assign({},x); delete y.date; delete y.vio; return y; }))};
}
// Lo guardado y su marca no se comparan aquí. Que esté cumplida tampoco, porque sale de ello; menos en Libertad, donde no depende de lo apartado.
function goalSyncCampos(){
  const claves=new Set();
  Array.from(arguments).forEach(g=>Object.keys(g||{}).forEach(k=>{ if(k!=="saved"&&k!=="marca"&&(g.kind==="libertad"||k!=="done"&&k!=="doneAt")) claves.add(k); }));
  return [...claves];
}
function goalSyncMismo(a,b,k){
  // Aportar sin elegir banco deja `fromBank` sin valor, y el disco y la nube lo quitan: no es un cambio.
  const v=o=>Object.prototype.hasOwnProperty.call(o,k)?o[k]:undefined;
  return goalSyncEqual(v(a),v(b));
}
function goalSyncNum(v){ return +(Number(v)||0).toFixed(2); }
// Cambiar la marca ES escribir lo suyo, aunque la cifra quede igual.
function goalSyncTotal(x,b,a,ab){ return goalSyncMarcaId(x)!==goalSyncMarcaId(b)||goalSyncSuyo(x,a)!==goalSyncSuyo(b,ab); }
// ¿Ha escrito alguien en `x` desde `b`? Un asiento sube lo guardado, pero no es escribir. `a` y `ab`, lo asentado en cada una.
function goalSyncEscrita(x,b,a,ab){
  return goalSyncTotal(x,b,a,ab)||goalSyncCampos(x,b).some(k=>!goalSyncMismo(x,b,k));
}
// La meta `g` con `saved` guardado. Cumplida la dice quien ya enseñaba esa cifra; si no la enseñaba nadie, la regla de su tipo.
function goalSyncConGuardado(g,saved,lados){
  const de=lados.find(x=>goalSyncNum(x.saved)===saved), out=Object.assign({},g);
  if(!de) out.saved=saved; else if("saved" in de) out.saved=de.saved; else delete out.saved;
  if(g.kind==="libertad") return out;
  const igual=lados.find(x=>goalSyncNum(x.saved)===saved&&goalSyncEqual(x.target,g.target));
  if(igual){ ["done","doneAt"].forEach(k=>{ if(k in igual) out[k]=igual[k]; else delete out[k]; }); return out; }
  out.done=saved>=g.target&&(g.kind!=="emergencia"||g.target>0);
  const cuando=lados.find(x=>x.done&&x.doneAt);
  out.doneAt=out.done?(cuando?cuando.doneAt:new Date().toISOString()):null;
  return out;
}
/* `c` lleva lo que rodea a las metas: las apartadas (`apartadas`) y las reservas de cada lado (`b` lo confirmado, `l` este móvil, `r` la
   nube), si las reservas chocan y cuáles tienen un gasto aportado. */
function mergeGoalsThreeWay(base,local,remote,c){
  c=c||{}; local=Array.isArray(local)?local:[]; remote=Array.isArray(remote)?remote:[];
  const index=function(rows,apartadas){
    const m=new Map();
    for(const g of rows){ if(!g || typeof g.id!=="string" || !g.id || m.has(g.id)) return null; m.set(g.id,{g:g}); }
    // En las dos listas solo la deja un móvil sin actualizar: manda la de siempre, que es la que él ve.
    (apartadas||[]).forEach(g=>{ if(g && typeof g.id==="string" && g.id && !m.has(g.id)) m.set(g.id,{g:g,q:true}); });
    return m;
  };
  const de=k=>c[k]||{}, sin={rules:[],log:[]};
  const l=index(local,de("l").apartadas),r=index(remote,de("r").apartadas),b=Array.isArray(base)?index(base,de("b").apartadas):null;
  if(!l || !r || !b){
    return {goals:goalSyncCopy(remote),apartadas:goalSyncCopy(de("r").apartadas||[]),conflicts:goalSyncEqual(local,remote)?[]:[{code:"goals_base_missing",local:goalSyncCopy(local)}]};
  }
  const B=de("b").reservas||sin,L=de("l").reservas||sin,R=de("r").reservas||sin,log=c.choque||goalSyncEqual(L,B)?R.log:L.log;
  const aporte=c.aporte||(()=>false), goals=[],apartadas=[],conflicts=[];
  // Una regla o un asiento de esa meta que no estaban ni en lo confirmado ni en quien la quitó: la está usando.
  const nuevo=(X,Y,id)=>["rules","log"].some(k=>X[k].some(x=>x&&x.goalId===id&&(k==="rules"||x.amount>0&&!x.releaseOf)&&![B,Y].some(o=>o[k].some(y=>y&&y.id===x.id&&goalSyncEqual(x,y)))));
  new Set([...r.keys(),...l.keys(),...b.keys()]).forEach(function(id){
    const old=b.get(id); let left=l.get(id),right=r.get(id),g,q,suyo;
    if(old && !left) left={g:old.g,q:true,falta:true};
    // De las dos listas solo desaparece si la quitó un móvil sin actualizar: vale lo confirmado, apartado.
    if(old && !right) right={g:old.g,q:true,falta:true};
    const al=left?goalSyncAsentado(left.falta?B.log:L.log,id):0, ar=right?goalSyncAsentado(right.falta?B.log:R.log,id):0, af=goalSyncAsentado(log,id), lados=[right,left].filter(Boolean).map(x=>x.g);
    const enUno=(x,a)=>{ g=Object.assign({},x.g); q=!!x.q; suyo=goalSyncSuyo(x.g,a); }, idB=goalSyncMarcaId(old&&old.g), fields=[];
    let choca=null,distinto=false;
    if(!right) enUno(left,al);
    else if(!left || c.choque) enUno(right,ar);
    else if(!old){
      if(!goalSyncEscrita(left.g,right.g,al,ar)){ enUno(right,ar); q=!!(left.q||right.q); }
      else if(right.q && !left.q) enUno(left,al);
      else{
        enUno(right,ar);
        // Con marca, si se pierde lo suyo lo dice ella (abajo); aquí solo los demás campos.
        distinto=!goalSyncMarcaId(left.g)||goalSyncCampos(left.g,right.g).some(k=>!goalSyncMismo(left.g,right.g,k));
      }
    } else {
      const ab=goalSyncAsentado(B.log,id); g={};
      goalSyncCampos(right.g,left.g,old.g).forEach(function(k){
        let source=right.g;
        if(goalSyncMismo(right.g,old.g,k)) source=left.g;
        else if(!goalSyncMismo(left.g,old.g,k) && !goalSyncMismo(left.g,right.g,k)) fields.push(k);
        if(Object.prototype.hasOwnProperty.call(source,k)) Object.defineProperty(g,k,{value:source[k],enumerable:true,writable:true,configurable:true});
      });
      // Lo suyo: quien lo escribió. Fijar un total vale sobre los asientos que se conocían; los de después suman siempre.
      const lw=goalSyncTotal(left.g,old.g,al,ab), rw=goalSyncTotal(right.g,old.g,ar,ab), sl=goalSyncSuyo(left.g,al), sr=goalSyncSuyo(right.g,ar), w=rw?right.g:left.g;
      suyo=rw?sr:sl; if(w.marca) g.marca=w.marca;
      if(lw && rw && sl!==sr && !goalSyncMarcaId(left.g)) fields.push("saved");
      /* Lo escribió un móvil sin marca y los dos enseñan el mismo total con asientos distintos: no se sabe si ya los contaba. Sumarlos
         otra vez sería inventar dinero: se queda ese total, se avisa y la copia lleva los dos: ese y el que sería sumándolos. */
      if(lw!==rw && al!==ar && sl!==sr && goalSyncNum(left.g.saved)===goalSyncNum(right.g.saved) && !goalSyncVale(w,rw?ar:al)){
        const x=goalSyncNum(left.g.saved),y=goalSyncNum(sl+af); choca={total:y===x?goalSyncNum(sr+af):y,queda:x,dos:true};
        suyo=goalSyncNum((left.g.saved||0)-af); g.marca={m:"?",s:suyo,id:"?"+idB}; if(idB) g.marca.de=idB;
      }
      // Apartada en lo confirmado y de vuelta con otra cifra que no firma nadie: también es de un móvil sin actualizar. Aquí y no solo en «en
      // las dos listas»: si otro móvil lee antes, la nube ya llega con una sola y este se quedaba sin su copia (fila 65).
      if(old.q && !right.q && rw && !goalSyncVale(right.g,ar)) choca={total:goalSyncNum(left.g.saved),queda:goalSyncNum(right.g.saved)};
      const lu=goalSyncEscrita(left.g,old.g,al,ab)||nuevo(L,R,id), ru=goalSyncEscrita(right.g,old.g,ar,ab)||nuevo(R,L,id);
      q=old.q?!!(left.q&&right.q):left.q&&right.q?true:left.q?!ru:right.q?!lu:false;
    }
    /* Lo escrito a mano aquí y sin confirmar que no queda. Con quien lo cambió después de leerlo no se ha perdido nada; si no lo leyó, copia
       de lo que se puso y de sus aportes (los que sí llegaron no se ofrecen); y si no se puede saber, se dice que ha cambiado y la copia
       lleva los aportes solo para consultarlos (`duda`): el envío pudo llegar sin respuesta y sumarlos los contaría dos veces. */
    const lm=left&&!left.falta&&left.g.marca, vino=lm&&lm.id&&lm.id!==idB&&(!lm.por||lm.mano)&&goalSyncMarcaId(g)!==lm.id?goalSyncVino(lm,g.marca,idB):"si";
    // Lo mismo puesto en los dos no ha perdido nada; el mismo total con un aporte de menos, sí.
    const n=vino!=="si"?(lm.n||[]).filter(x=>x[0]!==goalSyncMarcaId(g)&&x[0]!==(g.marca||{}).de&&!((g.marca||{}).n||[]).some(y=>y[0]===x[0])):[], queda=goalSyncNum(Math.max(0,suyo+af));
    if(vino!=="si"&&(n.length||goalSyncNum(left.g.saved)!==queda)){
      if(old) fields.push("saved");
      choca={id:lm.id,total:goalSyncNum(left.g.saved),queda:queda};
      if(n.length) choca.n=n;
      if(vino==="?") choca.duda=true;
    }
    if((fields.length||choca||distinto) && !(left.q&&q)){
      const c1={code:"goals_field_conflict",goalId:id,local:goalSyncCopy(left.g)};
      if(old) c1.fields=fields;
      if(choca) c1.copia=goalSyncCopy(choca);
      if(vino==="?"&&fields.length<2&&!distinto) c1.duda=true; else c1.mano=true;
      conflicts.push(c1);
    }
    // En las dos listas y con otra cifra (solo la deja un móvil sin actualizar): manda la de siempre y de la otra queda copia, si no la hay ya.
    const doble=(de("r").apartadas||[]).find(x=>x&&x.id===id);
    if(right&&!right.q&&doble&&goalSyncNum(doble.saved)!==goalSyncNum(right.g.saved)&&!conflicts.some(k=>k.goalId===id&&k.copia&&k.copia.total===goalSyncNum(doble.saved))) conflicts.push({code:"goals_dos_listas",goalId:id,local:goalSyncCopy(doble),mano:true,copia:{total:goalSyncNum(doble.saved),queda:goalSyncNum(right.g.saved)}});
    if(q && aporte(id)) q=false;
    (q?apartadas:goals).push(goalSyncCopy(goalSyncConGuardado(g,Math.max(0,goalSyncNum(suyo+af)),lados)));
  });
  return {goals:goals,apartadas:apartadas,conflicts:conflicts};
}
// Con aportes a la vista no se quita: devuelve el mismo estado. `mias` recuerda qué quitó ESTE móvil, para decírselo si vuelve. PURA.
function goalSyncQuita(s,id){
  const g=(s.goals||[]).find(x=>x.id===id), meta=s._goalSync;
  if(!g || metaTieneAportes(s,id)) return s;
  const goals=s.goals.filter(x=>x.id!==id);
  // Sin nada confirmado con la nube no se une (se elige un estado entero): apartarla no serviría a nadie.
  if(!meta) return Object.assign({},s,{goals:goals});
  return Object.assign({},s,{goals:goals,metasQuitadas:(s.metasQuitadas||[]).filter(x=>x.id!==id).concat(g),
    _goalSync:Object.assign({},meta,{mias:(meta.mias||[]).filter(x=>x!==id).concat(id)})});
}
// Tras una lectura BUENA de la tabla de gastos: vuelve lo apartado que tiene un aporte vivo. Sin nada que devolver, el mismo estado.
function goalSyncDevuelve(s){
  const l=s.metasQuitadas||[], vuelven=l.length?l.filter(g=>metaTieneAportes(s,g.id)):l;
  if(!vuelven.length) return s;
  const hay=id=>(s.goals||[]).some(x=>x.id===id), out=Object.assign({},s,{goals:(s.goals||[]).concat(vuelven.filter(g=>!hay(g.id))),metasQuitadas:l.filter(g=>vuelven.indexOf(g)<0)});
  if(s._goalSync&&s._goalSync.mias) out._goalSync=goalSyncConMias(s._goalSync,s._goalSync.mias,out.goals);
  return out;
}
function goalSyncConMias(meta,mias,goals){
  const out=Object.assign({},meta), l=(mias||[]).filter(id=>!goals.some(g=>g&&g.id===id));
  if(l.length) out.mias=l; else delete out.mias;
  return out;
}
// Lo que él quitó en este móvil y ha vuelto entre dos estados. Si a la vez pierde algo hecho a mano, ya se lo dice el otro aviso.
function goalSyncVueltas(prev,next){
  const m=prev&&prev._goalSync, n=next._goalSync;
  if(!m || !m.mias || prev.goals===next.goals) return [];
  if(n && (n.conflicts||[]).some(c=>c.mano&&!(m.conflicts||[]).some(o=>goalSyncEqual(o,c)))) return [];
  return m.mias.filter(id=>!(prev.goals||[]).some(g=>g.id===id)).map(id=>(next.goals||[]).find(g=>g.id===id)).filter(Boolean);
}
/* ¿Pierde este móvil algo hecho A MANO en un choque de reservas? Una regla, un asiento que no sea el automático del mes, algo escrito
   en una meta o haberla quitado. Lo automático se vuelve a asentar solo: avisar de eso sería alarmar por nada. */
function goalSyncPierde(l,b,r,quedan){
  const tiene=(o,k,x)=>o.reservas[k].some(y=>y&&y.id===x.id&&goalSyncEqual(x,y));
  if(["rules","log"].some(k=>{
    const cuenta=x=>x&&(k==="rules"||x.amount>0&&!x.releaseOf&&String(x.id).indexOf("mensual|")!==0);
    return l.reservas[k].some(x=>cuenta(x)&&!tiene(b,k,x)&&!tiene(r,k,x))||b.reservas[k].some(x=>cuenta(x)&&!l.reservas[k].some(y=>y&&y.id===x.id)&&r.reservas[k].some(y=>y&&y.id===x.id));
  })) return true;
  return l.goals.concat(l.apartadas).some(g=>{
    const q=l.goals.indexOf(g)<0, enB=b.goals.concat(b.apartadas).find(x=>x.id===g.id), queda=quedan.goals.find(x=>x.id===g.id), final=queda||quedan.apartadas.find(x=>x.id===g.id);
    if(q) return !!queda&&b.apartadas.indexOf(enB)<0;
    if(!enB) return !!final&&goalSyncEscrita(g,final,goalSyncAsentado(l.reservas.log,g.id),goalSyncAsentado(r.reservas.log,g.id));
    const suyo=(x,o)=>goalSyncSuyo(x,goalSyncAsentado(o.reservas.log,g.id)), m=g.marca, auto=m&&(m.por&&!m.mano||final&&goalSyncVino(m,final.marca,"")==="si");
    return !final||!auto&&suyo(g,l)!==suyo(enB,b)&&suyo(g,l)!==suyo(final,r)&&goalSyncNum(g.saved)!==goalSyncNum(final.saved)||goalSyncCampos(g,enB).some(k=>!goalSyncMismo(g,enB,k)&&!goalSyncMismo(g,final,k));
  });
}
/* AVISOS Y COPIAS DE LAS METAS, solo de este móvil y por titular. Fijar un total vale sobre los asientos que se conocían y los demás
   suman, así que a quien puso 200 puede salirle 250: se le dice. Y lo escrito a mano que se perdió queda aquí para consultarlo o sumarlo.
   Va fuera del estado porque el aviso no puede viajar (nada que unir ni que subir) y cerrar sesión no puede borrarlo.
   {apuntes: {meta: el total puesto y los asientos que ya se conocían}, cola: por enseñar, copias, hechas: conflictos ya pasados aquí} */
const GOAL_AVISOS="_goal_avisos";
function goalAvisosLee(owner){ return Object.assign({apuntes:{},cola:[],copias:[],hechas:[]},(store.get(mcStateKey()+GOAL_AVISOS)||{})[owner]); }
function goalAvisosGuarda(owner,v){
  const key=mcStateKey()+GOAL_AVISOS,todos=store.get(key)||{};
  if(v) todos[owner]=v; else delete todos[owner];
  store.set(key,todos);
}
// Los asientos de una meta, con lo que valen: el mismo id con otra cifra no es otro asiento.
function goalAvisosAsientos(log,id){
  const out={};
  (log||[]).forEach(x=>{ if(x&&x.id&&x.goalId===id&&x.amount>0&&!x.releaseOf) out[x.id]=[x.amount,typeof x.aportado==="number"?x.aportado:x.amount]; });
  return out;
}
/* Un paso tras cada cambio de metas o reservas: `v`, lo apuntado; `prev`, el estado anterior (null al arrancar); `s`, el de ahora.
   PURA, y sin novedades devuelve la misma `v`. */
function goalAvisosPaso(v,prev,s){
  const meta=s._goalSync, log=s.reservaLog||[], lista=(s.goals||[]).concat(s.metasQuitadas||[]), en=id=>lista.find(g=>g&&g.id===id);
  const w={apuntes:Object.assign({},v.apuntes),cola:v.cola.slice(),copias:v.copias.slice(),hechas:v.hechas.slice()};
  // El del choque no dice de qué meta es: con uno por enseñar basta, y se queda el último para que ver el de antes no lo dé por visto.
  const encola=a=>{ const i=w.cola.findIndex(x=>x.tipo===a.tipo&&(a.tipo==="70"||x.goalId===a.goalId&&x.id===a.id)); if(i<0) w.cola.push(a); else w.cola[i]=a; };
  const guarda=(g,copia,extra)=>w.copias.push(Object.assign({goalId:g.id,name:g.name},copia,extra));
  const tocadas={}, vivos={};
  let aMano=false;
  (meta.conflicts||[]).forEach(c=>{
    // El de reservas lleva el estado entero: de él, solo la huella.
    const k=c.goalId?c.code+"|"+c.goalId+"|"+(c.copia&&c.copia.id||JSON.stringify(c.copia||c.local)):c.code+"|"+obConfirmedHash(JSON.stringify(c.local));
    vivos[k]=true;
    if(w.hechas.indexOf(k)>=0) return;
    w.hechas.push(k);
    if(c.mano){ aMano=true; encola({tipo:"70",goalId:c.goalId||"",id:k}); }
    if(!c.goalId) return;
    tocadas[c.goalId]=true;
    if(c.duda) encola({tipo:"74",goalId:c.goalId,id:c.copia&&c.copia.id||k});
    if(c.copia) guarda(c.local,c.copia);
  });
  if(prev) goalSyncVueltas(prev,s).forEach(g=>encola({tipo:"71",goalId:g.id}));
  const base=(meta.base||[]).concat(meta.apartadas||[]);
  lista.forEach(g=>{
    const m=g&&g.marca, id=goalSyncMarcaId(g); let ap=g&&w.apuntes[g.id];
    const cierra=()=>{ delete w.apuntes[g.id]; w.cola=w.cola.filter(x=>x.tipo!=="73"||x.goalId!==g.id); };
    const nueva=id&&m.m!=="?"&&(!ap||ap.id!==id)&&id!==goalSyncMarcaId(base.find(x=>x&&x.id===g.id));
    /* Aportar encima del total puesto (o que la nube se quede con el total y no con ese aporte) no quita que falten por contar reservas:
       el apunte sigue con la marca nueva y la cifra que tocaría. `suyas`, las marcas de antes: quien vio una ya sabía el total. */
    if(ap&&ap.id!==id&&(nueva?m.m==="+"&&[ap.id,ap.de].indexOf(m.de||"")>=0:(ap.suyas||[]).indexOf(id)>=0)){
      const dicho=goalSyncNum(Math.max(0,Object.keys(ap.sabe).reduce((n,k)=>n+ap.sabe[k][1],m.s))), mueve=goalSyncNum(dicho-ap.dicho), total=ap.total;
      w.cola=w.cola.map(x=>{ if(x.tipo!=="73"||x.goalId!==g.id) return x; const desde=goalSyncNum(x.desde+mueve); return Object.assign({},x,{id:id,desde:desde,primera:desde===goalSyncNum(total)}); });
      ap=w.apuntes[g.id]=Object.assign({},ap,{id:id,de:m.de||"",dicho:dicho,suyas:(ap.suyas||[]).filter(x=>x!==id).concat(ap.id).slice(-30)});
    } else if(nueva){
      // Escrita aquí y aún sin confirmar: el apunte de antes ya no dice nada, porque quien escribe parte de lo que ve.
      cierra();
      if(m.m==="="&&!m.por) w.apuntes[g.id]={id:id,de:m.de||"",total:g.saved,dicho:g.saved,sabe:goalAvisosAsientos(log,g.id)};
      return;
    }
    if(!ap) return;
    const queda=goalSyncNum(g.saved);
    if(ap.id!==id||!goalSyncVale(g,goalSyncAsentado(log,g.id))){
      // La cambió otro. Si el choque ya se cuenta, basta; si no, se dice lo que se sabe y nada más.
      const vino=ap.id===id||!m?"?":goalSyncVino(ap,m,ap.de);
      cierra();
      if(tocadas[g.id]||vino==="si"||vino==="no"&&queda===goalSyncNum(ap.dicho)) return;
      // La quitó este móvil y sigue quitada: el resultado es el que ya tenía (fila 72). Queda la copia, y si vuelve se le dice (71).
      if((meta.mias||[]).indexOf(g.id)<0||(s.goals||[]).indexOf(g)>=0) encola({tipo:vino==="no"?"70":"74",goalId:g.id,id:ap.id});
      guarda(g,{id:ap.id,total:ap.dicho,queda:queda},vino==="no"?null:{duda:true});
      return;
    }
    // Apartada no se enseña ni se da por sabido: si vuelve, se dice entonces.
    if((s.goals||[]).indexOf(g)<0) return;
    const hay=goalAvisosAsientos(log,g.id);
    if(goalSyncEqual(hay,ap.sabe)) return;
    const suyos={}; log.forEach(x=>{ if(x&&x.vio&&(x.vio===ap.id||(ap.suyas||[]).indexOf(x.vio)>=0)) suyos[x.id]=true; });
    const nuevos=Object.keys(hay).filter(k=>!ap.sabe[k]&&!suyos[k]), mas=goalSyncNum(nuevos.reduce((n,k)=>n+hay[k][1],0));
    const otro=Object.keys(ap.sabe).some(k=>!goalSyncEqual(hay[k],ap.sabe[k]));
    // Los de quien ya había leído el total no se cuentan, pero mueven la cifra de la que parte el aviso siguiente.
    const desde=goalSyncNum(ap.dicho+Object.keys(hay).filter(k=>!ap.sabe[k]&&suyos[k]).reduce((n,k)=>n+hay[k][1],0));
    const callado=!nuevos.length&&(!otro||tocadas[g.id]||aMano||queda===goalSyncNum(ap.dicho));
    if(!callado){
      const i=w.cola.findIndex(x=>x.tipo==="73"&&x.goalId===g.id), a=w.cola[i];
      const y={tipo:"73",goalId:g.id,id:ap.id,desde:a?a.desde:desde,mas:goalSyncNum((a?a.mas:0)+mas),primera:a?a.primera:!ap.avisado&&desde===goalSyncNum(ap.total)};
      if(otro||a&&(a.solo||desde!==goalSyncNum(ap.dicho))) y.solo=true;
      if(a) w.cola[i]=y; else w.cola.push(y);
    }
    w.apuntes[g.id]=Object.assign({},ap,{sabe:hay,dicho:queda},callado?null:{avisado:true});
  });
  // Lo que ya está sumado (o llegó) no se vuelve a ofrecer, y de una meta que ya no existe no queda nada.
  w.copias=w.copias.map(c=>{
    const g=c.n&&en(c.goalId), esta=id=>goalSyncLleva(g,id), n=g&&c.n.filter(x=>!esta(x[0])&&!esta("r"+x[0]));
    return !g||n.length===c.n.length?c:n.length?Object.assign({},c,{n:n}):null;
  }).filter(c=>c&&en(c.goalId));
  Object.keys(w.apuntes).forEach(id=>{ if(!en(id)) delete w.apuntes[id]; });
  w.cola=w.cola.filter(a=>a.tipo==="70"||en(a.goalId)&&(a.tipo!=="71"||(s.goals||[]).some(g=>g.id===a.goalId)));
  // Para consultar bastan las últimas; las que llevan un aporte no se tiran nunca.
  let sobran=w.copias.filter(c=>!c.n).length-10; w.copias=w.copias.filter(c=>c.n||sobran--<=0);
  // Olvidar un choque que sigue guardado haría volver la copia que ya se quitó.
  w.hechas=w.hechas.filter((k,i,l)=>i>=l.length-60||vivos[k]);
  return goalSyncEqual(w,v)?v:w;
}
// `guarda` lleva antes el estado al disco: con el apunte escrito y el estado no, tras una caída se avisaría de algo que nunca pasó.
function goalAvisosTras(prev,s,guarda){
  const owner=s._goalSync.owner,v=goalAvisosLee(owner),w=goalAvisosPaso(v,prev,s);
  if(w===v) return false;
  guarda(); goalAvisosGuarda(owner,w); return true;
}
// El primero que se puede enseñar: antes los que dicen qué ha pasado que los de cifras, y el de una meta apartada espera a que vuelva.
function goalAvisosSiguiente(s){
  const m=s._goalSync, cola=m?goalAvisosLee(m.owner).cola:[];
  return cola.find(a=>a.tipo==="70"||a.tipo==="71")||cola.find(a=>a.tipo!=="73"||(s.goals||[]).some(g=>g.id===a.goalId))||null;
}
// Visto es ESTE contenido: si mientras se enseñaba entró otro asiento, el aviso ya es otro y sale.
function goalAvisosVisto(owner,a){
  const v=goalAvisosLee(owner),cola=v.cola.filter(x=>!goalSyncEqual(x,a));
  if(cola.length!==v.cola.length) goalAvisosGuarda(owner,Object.assign({},v,{cola:cola}));
}
function goalAvisoTexto(a,s){
  if(a.tipo==="70"||a.tipo==="74") return t(a.tipo==="70"?"gl_choque":"gl_otro_total");
  const g=(s.goals||[]).find(x=>x.id===a.goalId)||{};
  if(a.tipo==="71") return tf("gl_vuelve",{name:g.name||""});
  const hay=goalSyncNum(g.saved), x=n=>Number.isInteger(n)?eur0(n):eur(n);
  if(a.solo||goalSyncNum(a.desde+a.mas)!==hay) return tf("gl_hay",{name:g.name||"",z:x(hay)});
  return tf(a.primera?"gl_entraron":"gl_entraron_mas",{x:x(a.desde),y:x(a.mas),z:x(hay)});
}
function goalSyncLleva(g,id){ return goalSyncMarcaId(g)===id||!!(g&&g.marca)&&(g.marca.n||[]).some(x=>x[0]===id); }
// Sumar los aportes perdidos: el id sale del que se perdió, así que tocarlo dos veces los suma una. PURA.
function goalCopiaSuma(s,id,n){
  const goals=(s.goals||[]).map(g=>g.id!==id?g:n.reduce((x,y)=>goalSyncLleva(x,"r"+y[0])||goalSyncLleva(x,y[0])?x:goalSuma(s,x,y[1],"r"+y[0]),g));
  return goals.every((g,i)=>g===s.goals[i])?s:Object.assign({},s,{goals:goals});
}
// La meta `g` con `amt` más puestos a mano. PURA: el id viene de fuera.
function goalSuma(s,g,amt,id){
  const saved=Math.max(0,(g.saved||0)+amt), done=saved>=g.target;
  return Object.assign(goalSyncEscribe(s,g,saved,"+",id),{done:done,doneAt:done&&!g.doneAt?new Date().toISOString():g.doneAt});
}
function goalSyncPull(prev,remote,owner,revision,dropLocal,localNewer){
  const kept=!dropLocal && prev._goalSync && prev._goalSync.owner===owner?prev._goalSync:null;
  const nube=goalSyncReserves(remote),reserves=goalSyncSinFecha(nube),baseReserves=kept&&kept.reserves?goalSyncSinFecha(kept.reserves):reserves;
  const newer=localNewer===undefined?(prev._savedAt||0)>(remote._savedAt||0):localNewer;
  const localReserves=goalSyncSinFecha(goalSyncReserves(prev)),localChanged=!goalSyncEqual(localReserves,baseReserves),remoteChanged=!goalSyncEqual(reserves,baseReserves);
  const reject=!!kept && !dropLocal && localChanged && remoteChanged && !goalSyncEqual(localReserves,reserves);
  const keepLocalReserves=!dropLocal && (kept?localChanged&&!remoteChanged:newer);
  let merged,usadas;
  if(!kept){
    // Sin nada confirmado no se une: un estado entero, y sus apartadas van con él. De otro titular no entra nada.
    const de=!dropLocal && newer?prev:remote;
    merged={goals:goalSyncCopy(de.goals||[]),apartadas:goalSyncCopy(de.metasQuitadas||[]),conflicts:[]}; usadas=!!de.metasQuitadas;
  } else {
    // En la lectura del estado solo cuentan los aportes de aquí sin acuse; los demás pueden estar ya retirados y los dice la tabla de gastos.
    let uso=null; const aporte=id=>{ if(!uso) uso=metaAportes(Object.assign({},prev,{expenses:(prev.expenses||[]).filter(e=>e.metaPend)})); return !!uso[id]; };
    const lado=(goals,apartadas,reservas)=>({goals:goals||[],apartadas:apartadas||[],reservas:reservas});
    const b=lado(kept.base,kept.apartadas,baseReserves),l=lado(prev.goals,prev.metasQuitadas,localReserves),r=lado(remote.goals,remote.metasQuitadas,reserves);
    merged=mergeGoalsThreeWay(kept?kept.base:null,prev.goals,remote.goals,{b:b,l:l,r:r,choque:reject,aporte:aporte});
    if(reject){ merged.conflicts=[{code:"goals_reserve_conflict",local:goalSyncSnapshot(prev)}].concat(merged.conflicts.filter(x=>x.copia)); if(goalSyncPierde(l,b,r,merged)) merged.conflicts[0].mano=true; }
    usadas=!!(kept.apartadas||prev.metasQuitadas||remote.metasQuitadas||merged.apartadas.length);
  }
  const conflicts=kept?goalSyncRecords(kept.conflicts):[];
  merged.conflicts.forEach(function(c){ if(!conflicts.some(function(v){ return goalSyncEqual(v,c); })) conflicts.push(c); });
  const meta={owner:owner,revision:revision||null,base:goalSyncCopy(remote.goals||[]),reserves:goalSyncCopy(nube),keepLocalReserves:keepLocalReserves,cloudOnly:reject,conflicts:goalSyncRecords(conflicts)};
  if(remote.metasQuitadas) meta.apartadas=goalSyncCopy(remote.metasQuitadas);
  // Lista nueva aunque valga lo mismo: quien lee decide si la conserva (`nubePuedeConservar`), porque hay cálculos de metas que dependen de la hora.
  const out={goals:merged.goals,_goalSync:kept?goalSyncConMias(meta,kept.mias,merged.goals):meta};
  // Una vez usada se escribe siempre, aunque quede vacía: sin la clave, un móvil sin actualizar devolvería la suya.
  if(usadas) out.metasQuitadas=goalSyncEqual(prev.metasQuitadas,merged.apartadas)?prev.metasQuitadas:merged.apartadas;
  return out;
}
function goalSyncAck(prev,owner,sent,expected,revision){
  const meta=prev._goalSync;
  if(meta && (meta.owner!==owner || meta.revision!==expected)) return prev;
  const ya={owner:owner,revision:revision,base:goalSyncCopy(sent.goals||[]),reserves:goalSyncCopy(goalSyncReserves(sent)),conflicts:meta?(meta.conflicts||[]):[]};
  if(sent.metasQuitadas) ya.apartadas=goalSyncCopy(sent.metasQuitadas);
  return Object.assign({},prev,{_goalSync:meta?goalSyncConMias(ya,meta.mias,prev.goals||[]):ya});
}
const PLAN_EDIT_INTENT=Symbol("plan-edit-intent");
function planSyncEditToken(s){return s&&s[PLAN_EDIT_INTENT];}
// Una fecha antigua pudo sobrevivir a otro editor: sólo estas transiciones nuevas acreditan
// una lectura manual. El intento es privado y puro; React puede evaluar el updater dos veces.
const MANUAL_BALANCE_INTENT=Symbol("manualBalanceIntent"), MANUAL_BALANCE_TYPED=Symbol("manualBalanceTyped");
function manualBalanceModel(a){
  return a?{id:a.id,ent:a.ent,value:a.value,role:accRole(a),spendFrom:!!a.spendFrom,readAt:a.saldoLeidoAt}:null;
}
function manualBalanceTarget(a){return a?{id:a.id,ent:a.ent,role:accRole(a),spendFrom:!!a.spendFrom}:null;}
function manualBalanceSame(a,b){
  return !!a&&!!b&&["id","ent","value","role","spendFrom","readAt"].every(function(k){return a[k]===b[k];});
}
function manualBalanceAccount(s,id){
  const rows=(s.accounts||[]).filter(function(a){return a.id===id;});
  return rows.length===1?rows[0]:null;
}
function manualBalanceIsManual(s,a){
  return !!a&&!a.bankIban&&!a.bankUid&&a.balSaldo==null&&!a.balanceAt&&!saldoLoMandaPuenteNativo(s,a.ent);
}
function manualBalanceRead(s,id){
  const env=s.manualBalanceReads,a=manualBalanceAccount(s,id);
  if(s[MANUAL_BALANCE_INTENT]||!env||env.schema!==1||!Number.isFinite(env.stateAt)||env.stateAt<=0||env.stateAt!==s._savedAt||!env.byId||!Object.prototype.hasOwnProperty.call(env.byId,id)) return null;
  const p=env.byId[id],ms=p&&Date.parse(p.readAt);
  return p&&p.origin==="manual-v1"&&typeof p.value==="number"&&Number.isFinite(p.value)&&ms>0&&ms<=env.stateAt&&ms<=Date.now()&&manualBalanceIsManual(s,a)&&manualBalanceSame(p,manualBalanceModel(a))?p:null;
}
function manualBalanceStage(next,source,kind,rows){
  const out=Object.assign({},next);delete out.manualBalanceReads;
  out[MANUAL_BALANCE_INTENT]={source:source,envelope:source.manualBalanceReads,savedAt:source._savedAt,kind:kind,rows:rows};
  return out;
}
function manualBalanceCommit(s,at){
  const intent=s[MANUAL_BALANCE_INTENT];
  if(!intent&&!s.manualBalanceReads) return s;
  const out=Object.assign({},s);delete out[MANUAL_BALANCE_INTENT];delete out.manualBalanceReads;
  // Cualquier edición ajena rompe la trazabilidad; nunca se pone al día una marca heredada.
  if(!intent||!Number.isFinite(at)||at<=0||!intent.source||intent.source._savedAt!==intent.savedAt||intent.source.manualBalanceReads!==intent.envelope||s._savedAt!==intent.savedAt||intent.savedAt!=null&&(!Number.isFinite(intent.savedAt)||at<=intent.savedAt)||!["read","pause"].includes(intent.kind)) return out;
  const byId=Object.create(null);
  (Array.isArray(intent.rows)?intent.rows:[]).forEach(function(r){
    if(!r||!r.next||!r.before) return;
    const before=manualBalanceAccount(intent.source,r.next.id),after=manualBalanceAccount(s,r.next.id),ms=Date.parse(r.next.readAt);
    if(!manualBalanceSame(r.before,manualBalanceModel(before))||!manualBalanceSame(r.next,manualBalanceModel(after))||!manualBalanceIsManual(s,after)||!Number.isFinite(r.next.value)||!(ms>0&&ms<=at)||r.next.origin!=="manual-v1") return;
    if(intent.kind==="pause"&&!manualBalanceSame(manualBalanceRead(intent.source,r.next.id),r.next)) return;
    byId[r.next.id]=Object.assign({},r.next);
  });
  if(Object.keys(byId).length) out.manualBalanceReads={schema:1,stateAt:at,byId:byId};
  return out;
}
function manualBalanceWrite(s,readings){
  const input=insumosSaldoGasto(s),rows=[],submitted=Object.create(null);
  (readings||[]).forEach(function(r){if(r&&Number.isFinite(r.typed)&&r.expected) submitted[r.id]=r;});
  // Lo tecleado se ancla con lo que se restará DESPUÉS de sellar la hora: ese sello puede cambiarlo (`cuotasSinDiaEnElSaldo`, 07).
  const leido=new Date().toISOString();
  const netoTras=insumosSaldoGasto(Object.assign({},s,{accounts:(s.accounts||[]).map(function(a){ return Object.prototype.hasOwnProperty.call(submitted,a.id)?Object.assign({},a,{saldoLeidoAt:leido}):a; })})).paidNetByBank;
  let changed=false,editable=false;
  const accounts=(s.accounts||[]).map(function(a){
    if(!Object.prototype.hasOwnProperty.call(submitted,a.id)||!manualBalanceAccount(s,a.id)||a.bankIban||a.bankUid||a._obKey) return a;
    const r=submitted[a.id],target=manualBalanceTarget(a);
    if(!["id","ent","role","spendFrom"].every(function(k){return r.expected[k]===target[k];})) return a;
    editable=true;
    const typed=+(r.typed).toFixed(2),shown=saldoCuentaMostrada(a,input);
    // La misma cifra sigue siendo una lectura nueva (t3), aunque no acredite otra base manual.
    // Sin leer enseña 0 y su base no vale: teclear «0» también tiene que anclarla.
    const pn=paidNetDeCuenta(a,netoTras);
    if(!cuentaSinLeer(a)&&Math.round(typed*100)===Math.round(shown*100)){
      changed=true;
      const dif=+(paidNetDeCuenta(a,input.paidNetByBank)-pn).toFixed(2);
      return Object.assign({},Math.abs(dif)>0.005?conValor(a,+((a.value||0)+dif).toFixed(2)):a,{saldoLeidoAt:leido});
    }
    const spent=gastoDeCuenta(a,input.spentByBank);
    const value=accDaily(a)?valueDesdeSaldo({shown:typed,injTR:input.injTR,spentOwn:spent,roundup:input.roundup,monthlyInvest:input.monthlyInvest,ambos:accRole(a)==="ambos",paidNet:pn}):isEfectivoEnt(a)?+(typed+spent).toFixed(2):+(typed-pn).toFixed(2);
    const n=Object.assign({},a,{value:value,saldoLeidoAt:leido});
    changed=true;
    // Editabilidad y procedencia no son lo mismo: TR nativo sigue admitiendo corregir saldo,
    // aunque esa lectura nunca autorice a retirar una proyección al pausar.
    if(manualBalanceIsManual(s,a)) rows.push({before:manualBalanceModel(a),next:Object.assign(manualBalanceModel(n),{origin:"manual-v1"}),typed:typed});
    return n;
  });
  if(!editable) return s;
  const next=changed?Object.assign({},s,{accounts:accounts}):s,after=insumosSaldoGasto(next);
  const exact=rows.filter(function(r){const a=manualBalanceAccount(next,r.next.id);return a&&Math.round(saldoCuentaMostrada(a,after)*100)===Math.round(r.typed*100);});
  return manualBalanceStage(next,s,"read",exact);
}
function planSyncEditState(s,at){return Object.assign({},manualBalanceCommit(s,at),{_savedAt:at,[PLAN_EDIT_INTENT]:{}});}
function goalSyncMetadataOnly(prev,next,commitKey){
  if(!prev || prev._goalSync===next._goalSync && prev._planSync===next._planSync && prev._stateSync===next._stateSync && (!commitKey || prev[commitKey]===next[commitKey])) return false;
  return [...new Set([...Object.keys(prev),...Object.keys(next)])].every(function(k){ return k==="_goalSync" || k==="_planSync" || k==="_stateSync" || k==="_savedAt" || prev[k]===next[k]; });
}
// Plan comparte la base confirmada de Metas; cada grupo financiero se elige entero.
// La ausencia sola no borra: la lápida conserva la copia exacta que se eliminó.
// Una edición concurrente distinta sigue viva aunque el otro móvil ya la haya quitado.
function mergePlanThreeWay(base,local,remote,kind,deleted,localNewer){
  local=Array.isArray(local)?local:[];remote=Array.isArray(remote)?remote:[];
  const index=function(rows){const m=new Map();for(const r of rows||[]){if(!r || !(typeof r.id==="string"&&r.id || typeof r.id==="number"&&Number.isFinite(r.id)) || m.has(r.id))return null;if(kind==="debts"&&!planSyncDebtRevisionValid(r))return null;m.set(r.id,r);}return m;};
  const b=index(base),l=index(local),r=index(remote),rows=[],conflicts=[];let invalid=false;
  if(!l||!r||Array.isArray(base)&&!b)return {rows:local,conflicts:[],invalid:true};
  if(kind==="debts"){
    const gone=planSyncDebtDeletedIndex(deleted);
    for(const [id,row] of l)if(planSyncDebtDeletedHas(gone,row))l.delete(id);
    for(const [id,row] of r)if(planSyncDebtDeletedHas(gone,row))r.delete(id);
  }
  const payment=kind==="fixed"?["paidYm","paidDay"]:[];
  // La pausa viaja entera: «desde» de un móvil con «hasta» del otro sería una pausa que nadie pidió.
  const pause=kind==="fixed"?["pausedFrom","pausedUntil","manualPauseBalance"]:[];
  new Set([...r.keys(),...l.keys()]).forEach(function(id){
    const old=b&&b.get(id),left=l.get(id),right=r.get(id);
    if(!left || !right){rows.push(left||right);return;}
    const keys=[...new Set([...Object.keys(old||{}),...Object.keys(left),...Object.keys(right)])];
    if(["owner","user_id","type"].some(function(k){return Object.prototype.hasOwnProperty.call(left,k)!==Object.prototype.hasOwnProperty.call(right,k)||!goalSyncEqual(left[k],right[k]);})){
      rows.push(right);conflicts.push({kind:kind,id:id,fields:keys,local:goalSyncCopy(left)});return;
    }
    const independent=kind==="fixed"?["name","cat","category"]:["name","note"];
    // `soloMes` va con lo que se cobra: «Desde ahora» cambia el importe Y congela los meses pagados
    // en la misma edición; mezclar el importe de un móvil con los meses del otro no lo pidió nadie.
    // `reparto` (tanda 5) también: tu parte + las partes = lo que cobra el banco, y media suma de
    // cada móvil no cuadraría (el cliente nuevo la descartaría, pero no hace falta llegar ahí).
    const financial=kind==="fixed"?["amount","bankAmount","account","freq","months","schedule","day","soloMes","reparto"]:
      keys.filter(function(k){return independent.indexOf(k)<0 && ["id","owner","user_id","type","debtLinkRevision"].indexOf(k)<0;});
    const groups=[financial];
    if(payment.length)groups.push(payment);
    if(pause.length)groups.push(pause);
    keys.forEach(function(k){if(financial.indexOf(k)<0 && payment.indexOf(k)<0 && pause.indexOf(k)<0)groups.push([k]);});
    const merged={},fields=[];let paidSource=right,waitSource=right;
    groups.forEach(function(group){
      const has=function(o,k){return !!o && Object.prototype.hasOwnProperty.call(o,k);};
      const same=function(a,c){return group.every(function(k){return has(a,k)===has(c,k)&&(!has(a,k)||goalSyncEqual(a[k],c[k]));});};
      if(kind==="debts"&&group[0]==="debtLinkRevision"){
        const values=[old,left,right].filter(function(o){return has(o,"debtLinkRevision");}).map(function(o){return o.debtLinkRevision;});
        if(values.some(function(v){return !Number.isSafeInteger(v)||v<0;})){invalid=true;return;}
        if(values.length)merged.debtLinkRevision=Math.max.apply(null,values);
        return;
      }
      if(kind==="fixed"&&group[0]==="paymentProofs"&&[old,left,right].every(function(o){return !has(o,"paymentProofs")||o.paymentProofs&&typeof o.paymentProofs==="object"&&!Array.isArray(o.paymentProofs);})){
        const before=old&&old.paymentProofs||{},a=left.paymentProofs||{},c=right.paymentProofs||{},proofs={};
        new Set([...Object.keys(before),...Object.keys(a),...Object.keys(c)]).forEach(function(month){
          const equal=function(x,y){return has(x,month)===has(y,month)&&(!has(x,month)||goalSyncEqual(x[month],y[month]));};
          let source=c;
          if(equal(c,before))source=a;
          else if(!equal(a,before)&&!equal(a,c)&&fields.indexOf("paymentProofs")<0)fields.push("paymentProofs");
          if(has(source,month))Object.defineProperty(proofs,month,{value:source[month],enumerable:true,writable:true,configurable:true});
        });
        if(has(left,"paymentProofs")||has(right,"paymentProofs"))merged.paymentProofs=has(left,"paymentProofs")&&goalSyncEqual(proofs,a)?left.paymentProofs:has(right,"paymentProofs")&&goalSyncEqual(proofs,c)?right.paymentProofs:proofs;
        return;
      }
      /* «Lo pagué de otra forma» (`pagadoAMano`, {año*12+mes: día}) se mezcla mes a mes, como las
         pruebas de pago: dos móviles que marcan meses distintos conservan las dos marcas, y la
         primera lectura sin base no tira la marca local (revisión de dinero 9/11, C3). */
      if(kind==="fixed"&&group[0]==="pagadoAMano"&&[old,left,right].every(function(o){return !has(o,"pagadoAMano")||o.pagadoAMano&&typeof o.pagadoAMano==="object"&&!Array.isArray(o.pagadoAMano);})){
        const before=old&&old.pagadoAMano||{},a=left.pagadoAMano||{},c=right.pagadoAMano||{},out={};
        new Set([...Object.keys(before),...Object.keys(a),...Object.keys(c)]).forEach(function(month){
          const equal=function(x,y){return has(x,month)===has(y,month)&&(!has(x,month)||x[month]===y[month]);};
          let source=c;
          if(equal(c,before))source=a;
          else if(!equal(a,before)&&!equal(a,c)&&fields.indexOf("pagadoAMano")<0)fields.push("pagadoAMano");
          if(has(source,month))Object.defineProperty(out,month,{value:source[month],enumerable:true,writable:true,configurable:true});
        });
        if(Object.keys(out).length)merged.pagadoAMano=goalSyncEqual(out,a)&&has(left,"pagadoAMano")?left.pagadoAMano:goalSyncEqual(out,c)&&has(right,"pagadoAMano")?right.pagadoAMano:out;
        return;
      }
      /* «Ya me lo ha pagado» (tanda 5): dos móviles que marcan a personas distintas suman las dos
         marcas; quitarla en uno la quita si el otro no la tocó (rev. t5, R3). Mes a mes, id a id. */
      if(kind==="fixed"&&group[0]==="repartoCobrado"&&[old,left,right].every(function(o){return !has(o,"repartoCobrado")||o.repartoCobrado&&typeof o.repartoCobrado==="object"&&!Array.isArray(o.repartoCobrado);})){
        const b0=old&&old.repartoCobrado||{},a=left.repartoCobrado||{},c=right.repartoCobrado||{},out={};
        new Set([...Object.keys(b0),...Object.keys(a),...Object.keys(c)]).forEach(function(month){
          const lista=function(o){return Array.isArray(o[month])?o[month]:[];};
          const la=lista(a),lc=lista(c),lb=lista(b0),ids=[];
          la.concat(lc).forEach(function(id){
            if(ids.indexOf(id)>=0)return;
            const enA=la.indexOf(id)>=0,enC=lc.indexOf(id)>=0,enB=lb.indexOf(id)>=0;
            if(enA&&enC||enA&&!enB||enC&&!enB)ids.push(id);
          });
          if(ids.length)Object.defineProperty(out,month,{value:ids,enumerable:true,writable:true,configurable:true});
        });
        if(Object.keys(out).length)merged.repartoCobrado=goalSyncEqual(out,a)?left.repartoCobrado:goalSyncEqual(out,c)?right.repartoCobrado:out;
        return;
      }
      let source=right;
      // La primera lectura tras actualizar aún no tiene base privada: una marca offline
      // no desaparece por esa ausencia si la nube conserva exactamente su importe y cuenta.
      const legacyMark=!old&&kind==="fixed"&&["paidYm","wait"].indexOf(group[0])>=0
        &&group.every(function(k){return !has(right,k);})&&group.some(function(k){return has(left,k);})
        &&["amount","bankAmount","account"].every(function(k){return goalSyncEqual(left[k],right[k]);});
      // Sin una base de este dispositivo rige el sello de la edición real, como en Metas.
      // Una alta concurrente sobre base conocida sigue siendo un conflicto de tres vías.
      if(!Array.isArray(base)&&typeof localNewer==="boolean")source=localNewer||legacyMark?left:right;
      else if(legacyMark||old && same(right,old))source=left;
      else if((!old || !same(left,old)) && !same(left,right))fields.push.apply(fields,group);
      if(group[0]==="paidYm")paidSource=source;
      if(group[0]==="wait")waitSource=source;
      group.forEach(function(k){if(has(source,k))Object.defineProperty(merged,k,{value:source[k],enumerable:true,writable:true,configurable:true});});
    });
    // Una marca offline pertenece al importe y cuenta que se confirmaron, no a otro recibo.
    if(kind==="fixed"){
      const matches=function(source){return goalSyncEqual(source.amount,merged.amount)&&goalSyncEqual(source.bankAmount,merged.bankAmount)&&source.account===merged.account;};
      if(!matches(paidSource)){delete merged.paidYm;delete merged.paidDay;}
      if(!matches(waitSource))delete merged.wait;
    }
    rows.push(goalSyncEqual(merged,left)?left:goalSyncEqual(merged,right)?right:merged);
    if(fields.length)conflicts.push({kind:kind,id:id,fields:fields,local:goalSyncCopy(left)});
  });
  return {rows:goalSyncEqual(rows,local)?local:rows,conflicts:conflicts,invalid:invalid};
}
function planSyncDebtRevisionValid(row){return !!row&&(!Object.prototype.hasOwnProperty.call(row,"debtLinkRevision")||Number.isSafeInteger(row.debtLinkRevision)&&row.debtLinkRevision>=0);}
function planSyncDebtCanonical(row){
  // Las claves JSON propias, incluso __proto__, también forman parte de la versión.
  return JSON.stringify(row,function(k,v){if(v&&typeof v==="object"&&!Array.isArray(v)){const sorted=Object.create(null);Object.keys(v).sort().forEach(function(key){Object.defineProperty(sorted,key,{value:v[key],enumerable:true});});return sorted;}return v;});
}
function planSyncDebtVersion(row){
  // El contador bancario no describe una edición humana: la versión firma TODO el JSON.
  // SHA-256 síncrono mantiene puro el updater; los tests contrastan con otra implementación.
  const bytes=new TextEncoder().encode(planSyncDebtCanonical(row)),size=Math.ceil((bytes.length+9)/64)*64,data=new Uint8Array(size),view=new DataView(data.buffer);
  data.set(bytes);data[bytes.length]=128;view.setUint32(size-8,Math.floor(bytes.length/536870912));view.setUint32(size-4,(bytes.length*8)>>>0);
  const k=planSyncDebtVersion.rounds||(planSyncDebtVersion.rounds=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Uint32Array(64),ror=function(x,n){return (x>>>n)|(x<<(32-n));};
  for(let offset=0;offset<size;offset+=64){
    for(let i=0;i<16;i++)w[i]=view.getUint32(offset+i*4);
    for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(ror(x,7)^ror(x,18)^(x>>>3))+w[i-7]+(ror(y,17)^ror(y,19)^(y>>>10)))>>>0;}
    let a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],f=h[5],g=h[6],z=h[7];
    for(let i=0;i<64;i++){const t1=(z+(ror(e,6)^ror(e,11)^ror(e,25))+((e&f)^(~e&g))+k[i]+w[i])>>>0,t2=((ror(a,2)^ror(a,13)^ror(a,22))+((a&b)^(a&c)^(b&c)))>>>0;z=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
    [a,b,c,d,e,f,g,z].forEach(function(v,i){h[i]=(h[i]+v)>>>0;});
  }
  return "sha256:"+h.map(function(v){return v.toString(16).padStart(8,"0");}).join("");
}
function planSyncDebtDeletedIndex(rows){
  const index=new Map();
  for(const row of rows||[]){const version=Object.keys(row).length===2&&typeof row.version==="string"&&/^sha256:[a-f0-9]{64}$/.test(row.version)?row.version:planSyncDebtVersion(row);let versions=index.get(row.id);if(!versions){versions=new Set();index.set(row.id,versions);}versions.add(version);}
  return index;
}
function planSyncDebtDeletedHas(index,row){
  const versions=row&&index.get(row.id);return !!versions&&versions.has(planSyncDebtVersion(row));
}
function planSyncDebtDeleted(local,remote){
  const rows=[],seen=new Map();
  for(const list of [local,remote]){
    if(list===undefined)continue;
    if(!Array.isArray(list))return null;
    for(const item of list){
      if(!item||typeof item!=="object"||Array.isArray(item)||!(typeof item.id==="string"&&item.id||typeof item.id==="number"&&Number.isFinite(item.id)))return null;
      const compact=Object.keys(item).length===2&&typeof item.version==="string"&&/^sha256:[a-f0-9]{64}$/.test(item.version),version=compact?item.version:planSyncDebtVersion(item);
      let versions=seen.get(item.id);if(!versions){versions=new Set();seen.set(item.id,versions);}
      if(!versions.has(version)){versions.add(version);rows.push(compact?item:{id:item.id,version:version});}
    }
  }
  return goalSyncEqual(rows,local)?local:rows;
}
function planSyncDeleteDebt(s,id){
  const row=(s.debts||[]).find(function(d){return d.id===id;});
  if(!row||(s.expenses||[]).some(function(e){return e.debtId===id;}))return s;
  const deleted=planSyncDebtDeleted(s.debtDeleted,[row]);
  if(!deleted)return s;
  let next=Object.assign({},s,{debts:s.debts.filter(function(d){return d.id!==id;}),debtDeleted:deleted});
  const conflict=planSyncConflict(s,"debts",id);
  if(conflict)next=planSyncDiscard(next,conflict);
  return next;
}
function planSyncRecoverDebt(s,record,next){
  // Recuperar es una decisión explícita del editor, nunca un efecto del pull.
  // La marca del acto humano distingue esta fila de la copia que el otro móvil borró.
  if(!record||!next||next.id!==record.id||!goalSyncEqual(planSyncConflict(s,"debts",record.id),record)
    ||(s.debts||[]).some(function(d){return d.id===record.id;})
    ||typeof next.restoredAt!=="string"||!Number.isFinite(Date.parse(next.restoredAt)))return s;
  return planSyncDiscard(Object.assign({},s,{debts:(s.debts||[]).concat([next])}),record);
}
function planSyncRecords(list){
  const out=[];
  (Array.isArray(list)?list:[]).forEach(function(r){
    if(!r || ["fixed","debts"].indexOf(r.kind)<0 || r.id==null || !r.local)return;
    const v={kind:r.kind,id:r.id,fields:Array.isArray(r.fields)?r.fields.slice():[],local:goalSyncCopy(r.local)};
    const i=out.findIndex(function(x){return x.kind===v.kind&&x.id===v.id;});
    if(i<0){out.push(v);return;}
    const old=out[i];old.fields.forEach(function(k){
      if(v.fields.indexOf(k)>=0)return;
      if(Object.prototype.hasOwnProperty.call(old.local,k))Object.defineProperty(v.local,k,{value:old.local[k],enumerable:true,writable:true,configurable:true});else delete v.local[k];
    });
    v.fields=[...new Set(old.fields.concat(v.fields))];out[i]=v;
  });
  return out;
}
function planSyncPull(prev,remote,owner,revision,dropLocal,localNewer){
  const meta=!dropLocal&&prev._planSync&&prev._planSync.owner===owner?prev._planSync:null;
  if([dropLocal?[]:prev.debts,remote.debts].some(function(list){return Array.isArray(list)&&list.some(function(row){return !planSyncDebtRevisionValid(row);});}))return null;
  const deleted=planSyncDebtDeleted(dropLocal?undefined:prev.debtDeleted,remote.debtDeleted);
  if(!deleted)return null;
  const result={},conflicts=meta?planSyncRecords(meta.conflicts):[];let invalid=false;
  const local=dropLocal?{}:prev;
  // El transporte compacto también puede ser la copia local de un envío confirmado.
  // Una metadata ilegible o de otro titular aborta; no equivale a no haber lápidas.
  const confirmed=obConfirmedJoin(local.obAbsorbedConfirmed,remote.obAbsorbedConfirmed,owner);
  if(!confirmed)return null;
  const newer=localNewer===undefined?(prev._savedAt||0)>(remote._savedAt||0):localNewer;
  const deletedExpenses=expenseDeletedSet({_historyOwner:owner,deleted:(local.deleted||[]).concat(remote.deleted||[]),obAbsorbedPending:(local.obAbsorbedPending||[]).concat(remote.obAbsorbedPending||[]),obAbsorbedConfirmed:confirmed});
  const linked=(local.expenses||[]).concat(remote.expenses||[]).filter(function(e){return e&&!expenseIsTombstoned(e,deletedExpenses);});
  const gone=planSyncDebtDeletedIndex(deleted),linkedIds=new Set(linked.map(function(e){return e.debtId;}));
  const protect=function(rows){if(!Array.isArray(rows))return rows;return rows.map(function(d){
    if(!d||typeof d!=="object")return d;
    if(!linkedIds.has(d.id)||!planSyncDebtDeletedHas(gone,d))return d;
    return Object.assign({},d,{debtLinkRevision:(Number(d.debtLinkRevision)||0)+1});
  });};
  // Bizum distintos confirmados en la misma deuda desde dos móviles: se suman antes de mezclar (19-viaje).
  const pagos=!dropLocal&&typeof pagoDeudasJunta==="function"?pagoDeudasJunta(prev,remote,meta&&meta.base&&meta.base.debts):{local:prev.debts,nube:remote.debts};
  ["fixed","debts"].forEach(function(kind){
    const left=kind==="debts"?protect(dropLocal?remote.debts:pagos.local):dropLocal?remote[kind]:prev[kind],right=kind==="debts"?protect(pagos.nube):remote[kind];
    const merged=dropLocal?mergePlanThreeWay(remote[kind],left,right,kind,deleted):mergePlanThreeWay(meta&&meta.base&&meta.base[kind],left,right,kind,deleted,newer);
    if(merged.invalid)invalid=true;
    result[kind]=goalSyncEqual(merged.rows,prev[kind])?prev[kind]:merged.rows;
    conflicts.push.apply(conflicts,merged.conflicts);
  });
  result.debtDeleted=deleted;
  const alive=function(c){return c.kind==="debts"||!((prev.reciboBorrado||{})[c.id] || (remote.reciboBorrado||{})[c.id]);};
  result._planSync={owner:owner,revision:revision,base:{fixed:goalSyncCopy(remote.fixed||[]),debts:goalSyncCopy(remote.debts||[])},conflicts:planSyncRecords(conflicts.filter(alive))};
  return invalid?null:result;
}
function planSyncAck(prev,owner,sent,expected,revision){
  const meta=prev._planSync;
  if(meta && (meta.owner!==owner || meta.revision!==expected))return prev;
  return Object.assign({},prev,{_planSync:{owner:owner,revision:revision,base:{fixed:goalSyncCopy(sent.fixed||[]),debts:goalSyncCopy(sent.debts||[])},conflicts:meta?meta.conflicts||[]:[]}});
}
function planSyncStore(key,meta){
  if((planSyncStore.blocked||{})[key]===meta.owner)return [];
  const cache=planSyncStore.cache||(planSyncStore.cache={}),cached=cache[key];
  if(cached&&cached.owner===meta.owner&&cached.input===meta.conflicts)return cached.records;
  const records=planSyncRecords(meta.conflicts),next={owner:meta.owner,records:records},part=key+"_plan_conflicts";
  if(!goalSyncEqual(store.get(part),next))store.set(part,next);
  cache[key]={owner:meta.owner,input:meta.conflicts,records:records};return records;
}
function planSyncClear(key,owner){
  const part=key+"_plan_conflicts",disk=store.get(part);
  if(disk&&disk.owner===owner){store.del(part);delete _mem[part];}
  const blocked=planSyncStore.blocked||(planSyncStore.blocked={});blocked[key]=owner;
  if(planSyncStore.cache)delete planSyncStore.cache[key];
}
function planSyncActivate(key,owner){
  const blocked=planSyncStore.blocked;if(blocked&&blocked[key]===owner)delete blocked[key];
}
function planSyncConflict(s,kind,id){
  const meta=s._planSync;
  if(!meta || meta.owner!==s._historyOwner)return null;
  return (meta.conflicts||[]).find(function(c){return c.kind===kind&&c.id===id;})||null;
}
function planSyncDiscard(s,record){
  const meta=s._planSync;
  if(!meta || !record || !goalSyncEqual(planSyncConflict(s,record.kind,record.id),record))return s;
  return Object.assign({},s,{_planSync:Object.assign({},meta,{conflicts:meta.conflicts.filter(function(c){return c.kind!==record.kind||c.id!==record.id;})})});
}
function slimForCloud(s){
  const c=perfilSinDatosBanco(Object.assign({},s));delete c.expenses;delete c.bankTx;delete c.obAbsorbedIssue;delete c.borradosPend;
  delete c._goalSync;
  delete c._planSync;delete c._stateSync;delete c._sinBase;delete c._baseSalida;delete c._entra;
  if(s.accountBalanceHistory){
    const hist={};Object.keys(s.accountBalanceHistory).forEach(function(key){hist[key]=s.accountBalanceHistory[key].slice(-14);});
    c.accountBalanceHistory=hist;
  }
  if(s.assetValueHistory){
    const hist={};Object.keys(s.assetValueHistory).forEach(function(key){hist[key]=s.assetValueHistory[key].slice(-14);});
    c.assetValueHistory=hist;
  }
  return c;
}

/* ---------- Desbloqueo biométrico (huella / Face ID vía WebAuthn) ----------
   Candado LOCAL por dispositivo: tras iniciar sesión una vez, la app pide huella al abrir.
   No verifica en servidor (suficiente para uso personal); es una capa de UX tipo app de banco. */
function bufToB64(buf){ const b=new Uint8Array(buf); let s=""; for(let i=0;i<b.length;i++) s+=String.fromCharCode(b[i]); return btoa(s); }
function b64ToBuf(b64){ const s=atob(b64); const a=new Uint8Array(s.length); for(let i=0;i<s.length;i++) a[i]=s.charCodeAt(i); return a.buffer; }
/* Cada plataforma registra solo los métodos que ofrece. null en la web. */
function natPlugin(){
  try{ return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.MiCartera) || null; }catch(e){ return null; }
}
const bio = {
  nativeIOS(){
    const cap=typeof window!=="undefined"&&window.Capacitor;
    return !!(cap&&cap.getPlatform&&cap.getPlatform()==="ios");
  },
  // La WebView delega en el sistema. La web sigue usando WebAuthn.
  supported(){ if(natPlugin()) return true; return !!(window.PublicKeyCredential && navigator.credentials && location.protocol==="https:"); },
  enabled(){ return !!store.get("bio_cred"); },
  async verifyNative(nat){
    const result=await nat.bioVerify();
    // En iOS una respuesta vacía o negativa tampoco acredita la identidad.
    if(this.nativeIOS()&&(!result||result.ok!==true)) throw new Error("lk_failed");
  },
  async enable(uid, email){
    const nat=natPlugin();
    if(nat){
      const r=await nat.bioAvailable();
      // El mensaje es una clave de LANG: `errTxt` la enseña en el idioma de la app.
      if(!r || !r.available) throw new Error(this.nativeIOS()?"ios_bio_need":"au_bio_need");
      await this.verifyNative(nat);
      store.set("bio_cred", { native:true });
      return true;
    }
    if(!this.supported()) throw new Error("au_bio_nosupport");
    const cred = await navigator.credentials.create({ publicKey:{
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp:{ id: location.hostname, name:"Fuvy" },
      user:{ id: new TextEncoder().encode(String(uid||email||"user")), name: email||"usuario", displayName: email||"Fuvy" },
      pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
      authenticatorSelection:{ authenticatorAttachment:"platform", userVerification:"required", residentKey:"preferred" },
      timeout:60000,
    }});
    store.set("bio_cred", { id: bufToB64(cred.rawId) });
    return true;
  },
  disable(){ try{ localStorage.removeItem("bio_cred"); }catch(e){} store.set("bio_cred", null); },
  async unlock(){
    const c = store.get("bio_cred"); if(!c) return true;
    if(c.native){
      const nat=natPlugin();
      if(!nat){ if(this.nativeIOS()) throw new Error("lk_failed"); return true; }
      await this.verifyNative(nat);
      return true;
    }
    await navigator.credentials.get({ publicKey:{
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      allowCredentials:[{ type:"public-key", id: b64ToBuf(c.id) }],
      userVerification:"required",
      timeout:60000,
    }});
    return true;  // si no lanza, la huella se verificó
  },
};

/* UNA SOLA AUTORIZACIÓN BANCARIA A LA VEZ (2026-07-26).
   El permiso de Enable Banking caduca a los 30 min y es de un solo uso. Si dos toques (noti +
   banner, o dos bancos a la vez) lanzan bankConnect, la segunda vuelve con error=invalid_request
   aunque el banco diga «Operación realizada correctamente». Un candado compartido por Cartera y
   Mis bancos evita gastar el permiso dos veces. */
// El SDK conserva el Response en context; no se deduce la cuota del texto libre del banco.
// El código que devuelve una Edge Function con un status no 2xx: supabase-js deja la respuesta en
// `error.context` sin leer. Se clona para no gastar el cuerpo a quien venga detrás.
async function edgeErrorCode(e){
  try{ const r=e&&e.context; if(!r||typeof r.clone!=="function") return null; const j=await r.clone().json(); return j&&typeof j.error==="string"?j.error:null; }catch(_){ return null; }
}
function bankRateLimited(e){ return !!(e&&((e.context&&e.context.status===429)||e.message==="rate_limit")); }
var _bankConnectBusy=null;
/* TRADE REPUBLIC POR OPEN BANKING: CONVIVE, NO SE BLOQUEA (2026-08-01).
   El 31/7 esto se cerró a cal y canto —`bankConnectBlocked`— tras el susto de «todos los gastos
   del mes contados como ingresos» al conectar TR desde el buscador de bancos. Pero bloquear no era
   arreglar, y él lo dijo con razón: «en vez de mirar qué hacer, porque quizás pueden convivir
   ambas integraciones... no me dio opción».

   Y conviven. Repasado el código entero, el susto tenía dos causas SEPARADAS:
   · La de verdad era `mapTransaction`: faltaba un `Math.abs()` antes de aplicar el signo del
     `credit_debit_indicator`, así que un ASPSP que manda el importe YA firmado doblaba el signo.
     Eso está arreglado en `enablebanking.ts` y no dependía de este bloqueo para nada.
   · La otra es real pero pequeña y tiene dueño claro: el SALDO. El puente nativo re-ancla la
     cuenta TR con `availableCash`; Open Banking re-anclaría la misma cuenta con su propio saldo y
     otra fórmula → bailaría según cuál sincronizara la última.

   Reparto: el puente nativo manda en el saldo (`saldoLoMandaPuenteNativo`, en 08-motor-bank.js:
   si ha leído en los últimos 30 días; si no, el saldo también es el de Open Banking) y en las
   posiciones, y Open Banking aporta los MOVIMIENTOS — que es lo que se ganaba y nadie
   estaba mirando: las compras con la tarjeta de TR entrando solas en Gastos en vez de a mano.
   Los movimientos van deduplicados por `ext_id`, así que no hay doble conteo posible. */
/* LA VUELTA DEL BANCO SOLO VALE SI ESTE MÓVIL SALIÓ A CONECTAR (SEG-16, auditoría del 14/11).
   `micartera://bank?ok=1` y `…/?bank=ok` los puede abrir cualquier web o app: sin esta marca, eso
   pintaba «Banco conectado» y gastaba una lectura del cupo diario del banco. `bankConnect` la deja
   al salir; dura lo que el servidor da para confirmar (una hora). Va en localStorage y no en
   sessionStorage porque Android puede matar la app mientras se autoriza en el navegador.
   · «ok» vale una vez. La marca no se borra: detrás aún puede llegar la confirmación de verdad.
   · «confirm» vale mientras haya marca; la cierra `bankVueltaCierra` cuando el servidor acepta.
   Los avisos de error no pasan por aquí: son textos fijos y no hacen nada. */
const BANK_VUELTA_KEY="mc_bk_pend", BANK_VUELTA_MS=60*60*1000;
function bankVueltaAbre(uid, now){
  try{ localStorage.setItem(BANK_VUELTA_KEY, JSON.stringify({u:uid||"", t:now})); }catch(e){}
}
/* SEG-08: el token de ingest vive en su tabla, no en `settings` (que sube a la nube y a sus copias).
   Quita el que dejó una versión anterior; el estado va tal cual si no hay nada que quitar. */
function estadoSinIngestToken(s){
  if(!s||!s.settings||!s.settings.ingestToken) return s;
  const st=Object.assign({},s.settings); delete st.ingestToken;
  return Object.assign({},s,{settings:st});
}
function bankVueltaCierra(){ try{ localStorage.removeItem(BANK_VUELTA_KEY); }catch(e){} }
function bankVueltaAdmite(tipo, uid, now){
  let p=null;
  try{ p=JSON.parse(localStorage.getItem(BANK_VUELTA_KEY)); }catch(e){}
  if(!p || typeof p.t!=="number") return false;
  if(now<p.t || now-p.t>BANK_VUELTA_MS){ bankVueltaCierra(); return false; }
  // Otra cuenta en el mismo móvil: no es la que salió a conectar. Sin sesión conocida (carga en frío)
  // tampoco vale: quien llama espera a la sesión antes de preguntar (H1 de la revisión E2).
  if(p.u && p.u!==uid) return false;
  if(tipo==="confirm") return true;
  if(tipo!=="ok" || p.ok) return false;
  try{ localStorage.setItem(BANK_VUELTA_KEY, JSON.stringify({u:p.u, t:p.t, ok:1})); }catch(e){ return false; }
  return true;
}
/* LA MISMA VUELTA PUEDE LLEGAR DOS VECES (22/12/2026): `back.html` abre la app solo y deja además un
   botón. La repetida encontraba la marca ya cerrada, o el token ya gastado, y daba un error con el banco
   recién conectado. Se recuerda la huella —nunca el token— del que se está canjeando y del último que
   aceptó el servidor. Cualquier otro sigue pasando por `bankVueltaAdmite`. */
const BANK_HECHO_KEY="mc_bk_hecho";
var _bankConfirmando="";
function bankConfirmEmpieza(tok){
  const h=obConfirmedHash(tok); let hecho=null;
  try{ hecho=localStorage.getItem(BANK_HECHO_KEY); }catch(e){}
  if(h===_bankConfirmando || h===hecho) return false;
  _bankConfirmando=h;
  return true;
}
function bankConfirmAcaba(tok, aceptado){
  const h=obConfirmedHash(tok);
  if(aceptado){ try{ localStorage.setItem(BANK_HECHO_KEY, h); }catch(e){} }
  else if(_bankConfirmando===h) _bankConfirmando="";   // si no salió, la misma vuelta puede reintentarlo
}
/* En la APK la vuelta pasa por `back.html` de PRODUCCIÓN, y una versión de la app puede llegar
   al móvil antes que esa página (el canal beta solo cambia la app). Un `back.html` que no sepa
   reenviar el token devolvería «error» con el banco a medio conectar, así que solo se pide
   confirmar si la página publicada ya lo reenvía. Si no se puede saber, como hasta ahora. */
function bankPuenteConfirma(){
  const espera=new Promise(function(res){ setTimeout(function(){ res(false); },4000); });
  const mira=Promise.resolve().then(function(){ return fetch(_mcOtaBASE+"back.html?ts="+Date.now(),{cache:"no-store"}); })
    .then(function(r){ return r.ok ? r.text() : ""; })
    .then(function(html){ return html.indexOf('"confirm:"')>=0; })
    .catch(function(){ return false; });
  return Promise.race([mira,espera]);
}
/* Un corte de red al invocar una Edge Function NO llega como `TypeError`: supabase-js lo envuelve en
   `FunctionsFetchError` («Failed to send a request to the Edge Function»), que `renameFalloDeRed` no
   reconoce. Sin esto el canje de la confirmación no se reintentaba nunca y el token, ya fuera de la
   URL, se perdía con el banco a medio conectar (revisión de la ronda E2). */
function bankCanjeFalloDeRed(err){
  if(err&&(err.name==="FunctionsFetchError"||/failed to send a request to the edge function/i.test(String(err.message||"")))) return true;
  return renameFalloDeRed(err);
}
// El token de confirmación tal como lo emite el servidor (43 caracteres base64url), o "".
function bankConfirmToken(raw){
  const m=String(raw||"");
  return /^[A-Za-z0-9_-]{43}$/.test(m) ? m : "";
}
/* El permiso sale para la cartera que se veía AL TOCAR (23/12/2026): mientras se leen las filas se podía
   cambiar de cartera y el banco se conectaba en la otra. `me` lo da quien llama, en el mismo toque. */
var _bankToque="";
function bankOtraCartera(k){ const e=new Error("cartera"); e.code="cartera"; e.txt=k||"bank_error_cartera"; return e; }
function bankOtraCarteraTxt(e){ return "⚠ "+t(bankTexto(e.txt)?e.txt:"bank_error"); }
function bankConnectOnce(aspsp_name, country, me){
  if(_bankConnectBusy){
    const err=new Error("busy");
    err.code="busy";
    return Promise.reject(err);
  }
  const toque=mcDatosToque(me);
  if(!toque) return Promise.reject(bankOtraCartera("bx_e_datos_no_disponibles"));
  _bankToque=toque;
  // La foto de antes de salir: con ella se sabe luego si lo que se intentaba renovar sigue vivo.
  let id="", antes=null;
  _bankConnectBusy=bankFilasPronto()
    .then(function(f){
      if(mcDatosToque(me)!==toque||(f.u&&f.u!==me)) throw bankOtraCartera();
      antes=bankRenuevaMarca();
      id=bankRenuevaSale(f.r, aspsp_name, Date.now(), f.u, f.o);
      return cloud.bankConnect(aspsp_name, country);
    })
    // Si falla sin haber salido, el error lleva su intento: de ese sí se sabe de qué banco es.
    .then(function(d){ bankRenuevaFuera(id); return d; },function(e){
      // No llegó a salir: no hubo intento. Solo si la marca sigue siendo la suya (cerrar sesión la quita).
      if(e&&e.code==="cartera"){ const p=bankRenuevaMarca(); if(id&&p&&p.i===id) bankRenuevaPon(antes); }
      else if(e) e.intento=id;
      throw e;
    })
    .finally(function(){ _bankConnectBusy=null; _bankToque=""; });
  return _bankConnectBusy;
}

/* ---------- Helpers ---------- */
// Punto de miles también con cuatro cifras: el español de Intl no lo pone hasta las cinco, y la
// app decía «1426,23 €» junto a «193.993,44 €» y al «1.912 €» del widget nativo (capturas del
// dueño, 26/10/2026). Un motor sin `"always"` lo toma como `true`: vuelve a lo de antes, sin romper.
// Con la app en inglés las cifras van en formato inglés, «1,234.56 €» (auditoría de Recibos, P2-10:
// antes salían «1.234,56 €» junto a textos en inglés). El símbolo se queda detrás: su sitio es
// maquetación (las cifras grandes parten entero, decimales y símbolo) y lo comparten 30 monedas.
// En español y en catalán no cambia nada: los dos siguen con el formato de siempre.
// `CURLANG` nace en 01-i18n; antes de eso (y en los tests que cargan solo esto), español.
const NF_ES=[new Intl.NumberFormat('es-ES',{maximumFractionDigits:0,useGrouping:"always"}), new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"})];
const NF_EN=[new Intl.NumberFormat('en-GB',{maximumFractionDigits:0,useGrouping:"always"}), new Intl.NumberFormat('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"})];
const nfIngles=function(){ try{ return CURLANG==="en"; }catch(e){ return false; } };
const NF  = {format:function(n){ return (nfIngles()?NF_EN:NF_ES)[1].format(n); }};
const NF0 = {format:function(n){ return (nfIngles()?NF_EN:NF_ES)[0].format(n); }};
// Separador decimal de lo que pinta `NF`: lo usan las cifras partidas (`eurParts`) y los
// importes que se precargan en un campo, para que se lean igual que el resto de la pantalla.
const numDecSep=function(){ return nfIngles()?".":","; };
// Moneda de visualización. Todos los importes de la app están en € (base); DISP los convierte
// a la moneda elegida (k = factor sobre €, sym = símbolo). Se fija en App según ajustes + fx.
// `DISP.oculto` (el ojo, SPEC Plan Recibos §8) lo fija App desde `settings.ocultarImportes` en cada render.
let DISP = { sym:"€", k:1 };
// Símbolos de las monedas de visualización (Ajustes → Dinero). Todas contra € vía fxRates (BCE).
// TRY (lira turca) añadida 2026-08-05: crucero — sin ella el selector no ofrecía la divisa real
// del viaje y la «moneda de visualización» parecía no hacer nada al no haber tipo.
const CUR_SYM = { EUR:"€", USD:"$", GBP:"£", CHF:"CHF", JPY:"¥", CAD:"C$", AUD:"A$", CNY:"CN¥", MXN:"MX$", SEK:"kr", NOK:"kr", DKK:"kr", PLN:"zł", BRL:"R$", INR:"₹", TRY:"₺" };
// Monedas ofrecidas en el selector y la comparativa (deben venir en el fetch del BCE / frankfurter).
const CUR_LIST = ["EUR","USD","GBP","CHF","TRY","JPY","CAD","AUD","CNY","MXN","SEK","NOK","DKK","PLN","BRL","INR","CZK","HKD","HUF","IDR","ILS","ISK","KRW","MYR","NZD","PHP","RON","SGD","THB","ZAR"];
/* El ojo vive en los formateadores para que no se escape ninguna cifra (SPEC §8). También en los
   avisos del móvil, que se leen con la pantalla bloqueada: con el ojo puesto, nada de importes. */
const eur  = (n)=> DISP.oculto ? "•••• "+DISP.sym : NF.format((n||0)*DISP.k)+" "+DISP.sym;
const eur0 = (n)=> DISP.oculto ? "•••• "+DISP.sym : NF0.format(Math.round((n||0)*DISP.k))+" "+DISP.sym;
