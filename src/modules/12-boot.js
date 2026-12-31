/* ---------- Actualizaciones: OTA web bundle + APK nativo + aviso push/local ----------
   Este fichero es SOLO el transporte (descargas, service worker, notis): publica window._mc*
   y avisa con eventos mc-sw-update / mc-ota-ready / mc-apk-update. El estado de UI (pills,
   botones, chequeo manual) vive en useUpdates() — 10-app-components.js (mapa completo allí).
   La app nativa arranca del bundle LOCAL (instantáneo, offline) y este bloque baja el bundle
   nuevo de GitHub Pages en segundo plano. Bug fix 2026-07-15: si _otaPending ya coincidía con
   version.json, el chequeo salía sin enseñar el botón — ahora restauramos el bundle al arrancar.
   Notificación al móvil cuando hay update lista (pareja no depende de enterarse a mano). */
var _mcNative=false;
try{ _mcNative=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()); }catch(e){}
/* Una recarga no desmonta React limpiamente. Si ocurrió con Recibos abierto, el callback
   predictivo podía sobrevivir sin oyente y tragarse Atrás en la raíz. La marca y el registro se
   ponen a cero antes de montar nada; el hook los activará de nuevo si abre una hija. */
window.__mcNativeEdgeBackActive=false;
if(_mcNative){
  try{
    var _mcBN=natPlugin();
    if(_mcBN&&_mcBN.setEdgeBackEnabled) _mcBN.setEdgeBackEnabled({enabled:false});
  }catch(e){}
}
var _mcOtaBASE="https://juanjoavila.github.io/Aely/";
var _mcOtaChecking=false;
/* En iOS nativo el OTA está APAGADO (04/12/2026). La nativa de iPad se instala con un .ipa de
   prueba que lleva arreglos (barra dentro de la pantalla, columna de iPad) que el bundle publicado
   aún no tiene: bajarlo la dejaría rota otra vez. Desde el 22/12/2026 su binario ni lleva
   el plugin (`ios.includePlugins`), pero de esta guarda dependen los avisos y la fila del canal en
   Ajustes. Cada versión se instala con un .ipa nuevo. Android y la web no pasan por aquí. */
function mcOtaApagado(){
  try{ return !!(window.Capacitor&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==="ios"); }catch(e){ return false; }
}

/* ---------- CANAL DE ACTUALIZACIONES: estable vs beta ----------
   Petición 2026-07-24: poder probar una versión EN EL MÓVIL antes de que le llegue al resto de la
   familia. GitHub Pages solo sirve una versión (la de `main`), así que la beta NO va por Pages:
   se publica como assets de una Release fija con la etiqueta `beta` (workflow .github/workflows/
   beta.yml). Así lo estable de Pages —lo que ven el padre y la pareja— no se toca jamás.

   El canal es LOCAL de cada móvil (localStorage): no viaja en el estado ni a la nube, para que
   activar la beta en un móvil no arrastre a los demás. Se enciende desde Ajustes y solo lo ve el
   dueño (profiles.is_admin). */
var _mcBetaBASE="https://github.com/JuanjoAvila/Aely/releases/download/beta/";
function mcChannel(){ try{ return localStorage.getItem("_mcChannel")==="beta" ? "beta" : "stable"; }catch(e){ return "stable"; } }
function mcSetChannel(c){
  try{
    if(c==="beta") localStorage.setItem("_mcChannel","beta");
    else localStorage.removeItem("_mcChannel");
    // Al cambiar de canal, olvida lo que había pendiente del canal anterior: si no, una beta a
    // medio descargar seguiría ofreciéndose después de volver a estable.
    localStorage.removeItem("_otaPending");
    localStorage.removeItem("_otaNotifVer");
    localStorage.removeItem("_apkNotifVer");
  }catch(e){}
}
function mcUpdBase(){ return mcChannel()==="beta" ? _mcBetaBASE : _mcOtaBASE; }
/* Los manifiestos de la beta viven en los assets de una Release de GitHub, y esos assets NO se
   pueden leer con `fetch` desde la app: `github.com/.../releases/download/…` responde un 302 a
   `release-assets.githubusercontent.com` y NINGUNO de los dos saltos manda cabeceras CORS
   (comprobado con curl el 2026-07-25). El origen de la WebView es `https://localhost`, así que el
   navegador tira la respuesta y `fetch` peta con un TypeError vacío — exactamente el mismo
   síntoma que daba la CSP, por eso arreglar la CSP (necesario) no destapó esto.
   La petición la hace ANDROID (CapacitorHttp), que no sabe ni de CORS ni de CSP — la misma vía
   que usa el login de MyInvestor (06-sync-brokers). En web se queda el `fetch` de siempre: el
   canal beta solo existe dentro del APK. */
function mcNativeHttp(){
  try{
    var cap=window.Capacitor;
    if(!(cap&&cap.isNativePlatform&&cap.isNativePlatform())) return null;
    var p=cap.Plugins&&cap.Plugins.CapacitorHttp;
    return (p&&typeof p.request==="function")?p:null;
  }catch(e){ return null; }
}
/* Devuelve algo con la forma mínima de una Response (ok/status/json), venga del fetch o del nativo. */
function mcGetJson(url){
  var nat=mcNativeHttp();
  if(!nat) return fetch(url,{cache:"no-store"});
  return nat.request({url:url, method:"GET", headers:{"Cache-Control":"no-cache"}}).then(function(r){
    var st=Number((r&&r.status)||0), body=r&&r.data;
    return { ok:st>=200&&st<300, status:st, json:function(){
      // GitHub sirve el asset como application/octet-stream, así que el cuerpo llega en crudo.
      return (body&&typeof body==="object")?body:JSON.parse(String(body||"null"));
    }};
  });
}
/* Baja un manifiesto (version.json / apk.json) del canal activo.
   La caída a estable es SOLO para «todavía no hay beta publicada» (404). Cualquier otro fallo se
   propaga: tragárselo es lo que dejó el canal beta roto en silencio: el móvil leía el manifiesto
   de PRODUCCIÓN y contestaba «✓ estás a la última» con la beta publicada delante. Un canal que no
   responde no es un canal sin novedades. */
function mcFetchManifest(name){
  // `from` dice de qué canal salió el manifiesto REALMENTE. Sin ese dato la caída a estable es
  // invisible, y una caída invisible fue exactamente el fallo del 2026-07-26 con la APK: el móvil
  // en beta leía el apk.json de PRODUCCIÓN sin decirlo, comparaba 34 contra 34 y se callaba.
  var marca=function(r,from){ if(r) r.from=from; return r; };
  var estable=function(){ return mcGetJson(_mcOtaBASE+name+"?ts="+Date.now()).then(function(r){ return marca(r,"stable"); }); };
  if(mcChannel()!=="beta"){
    return estable().then(function(r){ if(!r.ok) throw new Error(name+": "+r.status); return r; });
  }
  return mcGetJson(_mcBetaBASE+name+"?ts="+Date.now()).then(function(r){
    if(r.ok) return marca(r,"beta");
    if(r.status===404) return estable();   // la release `beta` no existe o aún no tiene ese asset
    throw new Error("beta/"+name+": HTTP "+r.status);
  }, function(e){
    throw new Error("beta/"+name+": "+((e&&e.message)||e));
  });
}

/* QUÉ SE LE PIDE AL INSTALADOR DEL OTA (SEG-01, 18/11/2026).
   El bundle se instalaba sin comprobar nada: un zip truncado, uno que la caché de Pages sirve aún
   viejo con el version.json ya nuevo, o uno cambiado por el camino entraba igual y se quedaba como
   la app del móvil. Los workflows publican ahora el SHA-256 del zip en `checksum`, y el plugin
   (Capgo 6.50.1, el de todas las APK con OTA) lo calcula al bajar y TIRA el bundle si no casa.
   Sin `checksum` (manifiesto publicado antes de esto, o el del repo puente) se instala como
   siempre: exigirlo dejaría sin actualizaciones a quien lee un manifiesto viejo. Esto es
   integridad, no autenticidad: quien pudiera cambiar el zip en Pages cambiaría también el
   manifiesto. La firma con clave propia llega con la APK que lleve la clave pública.
   En estable el zip lleva `?v=`: Pages cachea `bundle.zip` unos minutos y, con el checksum,
   servir el viejo ya no instala nada malo, pero haría fallar cada intento hasta que caducara.
   En beta no: es un asset de release, que no pasa por esa caché.
   El zip sale del MISMO canal que el manifiesto (`_from`, ver mcManifestJson): un móvil en beta
   cuyo version.json cae a estable (404 en la release) pedía el zip de beta con el checksum del
   estable, y el plugin lo tiraba cada vez (revisión de seguridad de la ronda C). */
function mcManifestJson(r){
  return Promise.resolve(r.json()).then(function(v){
    if(v&&typeof v==="object") v._from=r.from;
    return v;
  });
}
function mcBundleOpts(v){
  var base=v._from==="stable"?_mcOtaBASE:mcUpdBase(), o={url:base+"bundle.zip", version:v.version};
  if(base===_mcOtaBASE) o.url+="?v="+encodeURIComponent(v.version);
  var c=typeof v.checksum==="string"?v.checksum.trim().toLowerCase():"";
  if(/^[0-9a-f]{64}$/.test(c)) o.checksum=c;
  return o;
}

/* LA FIRMA DEL OTA (SEG-01, ronda C2, 21/11/2026).
   La APK que lleva la clave pública (65 en adelante) lo dice en `appInfo().otaKeyId`. En esa APK
   el actualizador solo comprueba la firma si se le manda `sessionKey` no vacío: con el checksum
   en claro lo daría por bueno, y quien escribiera en Pages colaría su bundle. Así que, con clave,
   se manda la `signature` del manifiesto y, si el manifiesto no la trae, NO se descarga.
   `sessionKey` va sin `:` a propósito: con dos partes el actualizador intentaría descifrar el zip.
   Sin clave (APK 64 o anterior) todo sigue como antes: esa APK no sabría abrir la firma.
   Si `appInfo` falla se trata como «sin clave»: quien ataca Pages no puede hacerlo fallar, y lo
   contrario dejaría sin actualizaciones a un móvil sano por un tropiezo del puente. */
function mcOtaKeyId(){
  var mc=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.MiCartera;
  if(!mc||!mc.appInfo) return Promise.resolve("");
  return Promise.resolve().then(function(){ return mc.appInfo(); }).then(function(i){
    return (i&&typeof i.otaKeyId==="string")?i.otaKeyId:"";
  }, function(){ return ""; });
}
function mcOtaOpts(v){
  return mcOtaKeyId().then(function(k){
    var o=mcBundleOpts(v);
    if(!k) return o;
    var f=typeof v.signature==="string"?v.signature.trim().toLowerCase():"";
    if(!/^[0-9a-f]{512}$/.test(f)) throw new Error(t("ota_sin_firma"));
    o.checksum=f; o.sessionKey="firmado";
    return o;
  });
}

/* UN BUNDLE VIEJO NO PUEDE VOLVER CON NÚMERO NUEVO (R2 de la revisión de la ronda B).
   La firma cubre el zip, no la versión: quien escribiera en Pages podría servir un bundle antiguo
   —bien firmado en su día— anunciándolo como el último. Lo para el propio bundle al arrancar: el
   actualizador recuerda con qué versión se lo anunciaron y, si no es la que lleva sellada dentro,
   no se da por bueno y se vuelve al anterior. Todo bundle firmado lleva ya esta comprobación,
   porque la firma en CI nace con ella. Solo con clave: sin ella no hay firma que reutilizar.
   Devuelve la versión anunciada si hay que rechazar, o "" en cualquier otro caso (también si
   algo falla: ante la duda el bundle se confirma, que no confirmarlo lo desinstala). */
function mcOtaVueltaAtras(up){
  return mcOtaKeyId().then(function(k){
    if(!k||!up.current) return "";
    return up.current().then(function(c){
      var b=c&&c.bundle;
      if(!b||b.id==="builtin"||typeof b.version!=="string"||!b.version) return "";
      return b.version!==CONFIG.APP_VERSION?b.version:"";
    });
  }).catch(function(){ return ""; });
}
/* Confirma el bundle al actualizador (si no, a los 10 s lo desinstala) salvo que sea una vuelta
   atrás. El plazo existe para que nada de la comprobación pueda dejar el bundle sin confirmar. */
function mcOtaConfirmar(up){
  var hecho=false;
  var listo=function(){ if(hecho) return; hecho=true; up.notifyAppReady().catch(function(){}); };
  var plazo=setTimeout(listo, 3000);
  var mira; try{ mira=mcOtaVueltaAtras(up); }catch(e){ mira=Promise.resolve(""); }
  return mira.then(function(anunciada){
    clearTimeout(plazo);
    if(!anunciada||hecho){ listo(); return false; }
    hecho=true;
    // Se apunta para no volver a bajarla en cada arranque mientras siga publicada.
    try{ localStorage.setItem("_otaRechazada", anunciada); localStorage.removeItem("_otaPending"); }catch(e){}
    try{ cloud.logEvent('error','OTA vuelta atrás: anunciada '+anunciada+', dentro '+CONFIG.APP_VERSION); }catch(_){}
    if(up.reset) up.reset({toLastSuccessful:true}).catch(function(){});
    return true;
  }, function(){ clearTimeout(plazo); listo(); return false; });
}

/* La APK comprueba el SHA-256 del fichero que baja si se le pasa (desde la 65; las anteriores
   ignoran el campo). Sale de `apk.json`; si no viene o no tiene forma de SHA-256 no se manda,
   porque la APK rechaza uno mal escrito en vez de instalar sin comprobar. */
function mcApkArgs(info){
  var o={url:info&&info.url};
  var s=info&&typeof info.sha256==="string"?info.sha256.trim().toLowerCase():"";
  if(/^[0-9a-f]{64}$/.test(s)) o.sha256=s;
  return o;
}

/* QUÉ VERSIÓN SIRVE PRODUCCIÓN AHORA MISMO (2026-07-28).
   Siempre desde Pages (`_mcOtaBASE`), pase lo que pase con el canal: producción ES `main`, y el
   móvil en beta también tiene derecho a saber por dónde va el resto de la familia.

   Existe por una petición suya: «cuando suba algo a prod, la beta no haya nada para aprobar
   porque lógicamente ya lo hice para que subiera prod». El panel de revisión no tenía forma de
   saberlo —solo miraba la versión que lleva puesta— así que seguía pidiendo que aprobara una
   beta que él mismo había promocionado horas antes. Con esto, el panel compara y se calla.

   Se comparten las consultas en vuelo; reabrir o volver refresca la entrega. Sin red se conserva
   la última evidencia pública comprobada para no resucitar lo estrenado. Sin evidencia previa,
   `null` mantiene la incertidumbre. */
var _mcProdVerCache=null;
var _mcProdVerPending=false;
var _mcProdVerLast=null;
try{ _mcProdVerLast=JSON.parse(localStorage.getItem("_betaProdDelivery")||"null"); }catch(e){}
window._mcProdDeliveryChecked=!!(_mcProdVerLast&&_mcProdVerLast.entregas&&_mcProdVerLast.entregas.pruebas);
if(_mcProdVerLast){
  window._mcProdApk=_mcProdVerLast.apk;window._mcProdApkRevisiones=_mcProdVerLast.native;
  window._mcProdEntregas=_mcProdVerLast.entregas;
}
window._mcProdVersion=function(opts){
  // Reabrir la revisión o volver del móvil debe consultar la entrega actual, no la del arranque.
  if(opts&&opts.refresh&&!_mcProdVerPending) _mcProdVerCache=null;
  if(_mcProdVerCache) return _mcProdVerCache;
  var pide=function(f){ return mcGetJson(_mcOtaBASE+f+"?ts="+Date.now())
    .then(function(r){ return r.ok?r.json():null; }).catch(function(){ return null; }); };
  // La APK estable decide si una tanda nativa ya se entregó; la web sola no la lleva (30/9).
  _mcProdVerPending=true;
  _mcProdVerCache=Promise.all([pide("version.json"),pide("apk.json"),pide("beta-delivery.json")]).then(function(r){
    if(!r[0]&&_mcProdVerLast) r=[{version:_mcProdVerLast.version},
      {versionCode:_mcProdVerLast.apk,revisiones:_mcProdVerLast.native},_mcProdVerLast.entregas];
    else if(r[0]&&_mcProdVerLast&&r[0].version===_mcProdVerLast.version){
      if(!r[1]) r[1]={versionCode:_mcProdVerLast.apk,revisiones:_mcProdVerLast.native};
      if(!r[2]) r[2]=_mcProdVerLast.entregas;
      var known=_mcProdVerLast.entregas;
      if(r[2]&&known&&/^[a-f0-9]{40}$/i.test(r[2].sourceSha||"")&&r[2].sourceSha===known.sourceSha&&known.pruebas)
        r[2]=Object.assign({},r[2],{pruebas:known.pruebas});
    }
    // Compatibilidad con el recibo anterior: el guion servido acredita la función estrenada,
    // mientras los recibos nativo/Edge siguen exigiendo su entrega propia.
    return (r[2]&&!r[2].pruebas?pide("release-notes.json"):Promise.resolve(null)).then(function(notes){
      r[2]=betaPruebasEntrega(r[2],notes,r[0]&&r[0].version);
    window._mcProdApk=r[1]&&r[1].versionCode>0?r[1].versionCode:null;
    window._mcProdApkRevisiones=r[1]&&r[1].revisiones||null;
    window._mcProdEntregas=r[2];
    window._mcProdDeliveryChecked=!!(r[0]&&r[0].version&&r[2]&&r[2].pruebas);
    if(r[0]&&r[0].version&&r[2]){
      _mcProdVerLast={version:String(r[0].version),apk:window._mcProdApk,native:window._mcProdApkRevisiones,entregas:r[2]};
      // Solo artefactos públicos: perder red no vuelve a pedir las funciones ya estrenadas.
      try{ var stored=JSON.stringify(_mcProdVerLast); if(localStorage.getItem("_betaProdDelivery")!==stored) localStorage.setItem("_betaProdDelivery",stored); }catch(e){}
    }
    _mcProdVerPending=false;
    return (r[0]&&r[0].version)?String(r[0].version):null;
    });
  }).catch(function(){
    // Un recibo mal formado no puede bloquear para siempre el botón de reintentar.
    _mcProdVerPending=false;_mcProdVerCache=null;
    return _mcProdVerLast&&_mcProdVerLast.version||null;
  });
  return _mcProdVerCache;
};

/* CAMBIAR DE CANAL NO ES «ACTUALIZAR»: ES INSTALAR LO QUE TOCA EN EL CANAL NUEVO.
   El OTA solo va hacia ADELANTE (`_mcNewerVer`), así que apagar la beta dejaba el móvil con el
   bundle de pruebas puesto para siempre: la única salida era esperar a que producción pasara ese
   número. Feedback 2026-07-26: «si quito el canal beta no vuelve a la versión inferior, se queda
   con la actual». Aquí se instala la versión del canal destino EN LA DIRECCIÓN QUE SEA — que es lo
   que uno espera al apagar el interruptor: volver a lo que tiene el resto de la familia. */
window._mcApplyChannelBundle=function(opts){
  var toast=opts&&opts.showToast;
  var up=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.CapacitorUpdater;
  if(!up||!up.download) return Promise.resolve(false);
  return mcFetchManifest("version.json")
    .then(mcManifestJson)
    .then(function(v){
      if(!v||!v.version||v.version===CONFIG.APP_VERSION) return false;
      if(toast) toast(tf("st_up_applying",{v:v.version}));
      /* NUNCA fiarse de `v.url` del manifiesto (2026-09-12): tras el renombre Aely, producción
         seguía anunciando `.../Mi-Cartera/bundle.zip` y el cambio de canal petaba aunque el
         bundle existiera en `/Aely/`. La base la decide el cliente (`mcUpdBase`); el manifiesto
         solo aporta el número de versión (y el checksum del zip, ver mcBundleOpts). */
      return mcOtaOpts(v).then(function(o){ return up.download(o); })
        .then(function(b){
          try{ localStorage.setItem("_otaPending", v.version); }catch(e){}
          return up.set({id:b.id}).then(function(){ return true; });
        });
    }).catch(function(e){
      var m=(e&&e.message)||String(e);
      if(toast) toast("⚠ "+m);
      try{ cloud.logEvent('error','canal '+mcChannel()+': '+m.slice(0,200)); }catch(_){}
      return false;
    });
};

window._mcNewerVer=function(a,b){
  a=String(a).split("."); b=String(b).split(".");
  for(var i=0;i<Math.max(a.length,b.length);i++){
    var x=parseInt(a[i]||0,10), y=parseInt(b[i]||0,10);
    if(x!==y) return x>y;
  }
  return false;
};

window._mcNotifyUpdate=function(version, kind){
  var title="Fuvy";
  var body=kind==="apk"&&version?tf("upd_notif_apk",{v:version}):(version?tf("upd_notif",{v:version}):t("upd_notif_web"));
  try{
    var nat=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.MiCartera;
    if(nat&&nat.showNotification){
      // `tag` para que el nativo use un id ESTABLE y el aviso se sustituya en vez de apilarse
      // («las notis se duplican», 2026-07-26). Con APK vieja se ignora sin romper nada.
      var opts={title:title, body:body, tag:"update|"+(kind==="apk"?"apk":"ota")};
      if(_mcNative) opts.gotoTarget=kind==="apk"?"update|apk":"update|ota";
      nat.showNotification(opts).catch(function(){});
      // Marca en nativo para que el worker no vuelva a avisar la misma versión.
      try{
        if(nat.syncOtaState){
          var patch={version:CONFIG.APP_VERSION};
          if(kind==="apk") patch.markNotifiedApk=version;
          else if(version) patch.markNotifiedVer=version;
          nat.syncOtaState(patch).catch(function(){});
        }
      }catch(e){}
      return;
    }
  }catch(e){}
  /* Camino WEB (sin plugin nativo). `new Notification(...)` NO vale en una página controlada por
     un Service Worker: Chrome —y por tanto Android entero— lanza «Illegal constructor. Use
     ServiceWorkerRegistration.showNotification() instead». Esta app SIEMPRE tiene SW, así que ese
     camino estaba roto desde el principio; se veía en la telemetría (app_events 24/07, canal beta)
     como promesa sin capturar, porque el `new Notification` de dentro del `.then` escapaba del
     try/catch de fuera — un try SÍNCRONO no atrapa lo que peta dentro de una promesa.
     Ahora se pide la notificación al registro del SW, con el constructor como último recurso
     (navegadores de escritorio antiguos sin SW). Detectado 2026-07-25. */
  var tag="mc-update-"+(version||"web");
  var pintar=function(){
    try{
      if(navigator.serviceWorker && navigator.serviceWorker.ready){
        navigator.serviceWorker.ready.then(function(reg){
          if(reg && reg.showNotification) reg.showNotification(title,{body:body, tag:tag});
          else new Notification(title,{body:body, tag:tag});
        }).catch(function(){});
        return;
      }
      new Notification(title,{body:body, tag:tag});
    }catch(e){}
  };
  try{
    if(typeof Notification!=="undefined"){
      if(Notification.permission==="granted"){
        pintar();
      }else if(Notification.permission==="default"){
        // .catch además del .then: si el usuario deniega o el navegador rechaza la promesa,
        // antes quedaba otra promesa sin capturar que ensuciaba la telemetría de errores.
        Notification.requestPermission().then(function(p){
          if(p==="granted") pintar();
        }).catch(function(){});
      }
    }
  }catch(e){}
};

/* Al arrancar: enseña al worker qué versión web hay (tras OTA ≠ versionName del APK) y
   si el nativo YA avisó en background, no repetimos la noti al abrir. */
window._mcSyncOtaNative=function(){
  try{
    var nat=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.MiCartera;
    if(!nat||!nat.syncOtaState) return;
    nat.syncOtaState({version:CONFIG.APP_VERSION, channel:mcChannel()}).then(function(r){
      try{
        /* Estas marcas dicen «de esta versión YA se avisó». Antes se copiaba lo que dijera el
           nativo tal cual, así que una marca VIEJA del worker de fondo pisaba la buena y el aviso
           volvía a salir — sumándose al que ya había puesto la app. Ese era el «las notis se
           duplican» que se ve desde la web (2026-07-26). Una marca solo puede ir hacia adelante. */
        var mayor=function(k, v){
          if(!v) return;
          var cur=localStorage.getItem(k);
          if(!cur || window._mcNewerVer(v, cur)) localStorage.setItem(k, v);
        };
        if(r) mayor("_otaNotifVer", r.bgNotifiedVer);
        if(r) mayor("_apkNotifVer", r.bgNotifiedApk);
      }catch(e){}
    }).catch(function(){});
  }catch(e){}
};

window._mcSignalOtaPending=function(version){
  if(!version) return;
  try{ localStorage.setItem("_otaPending", version); }catch(e){}
  try{ window.dispatchEvent(new CustomEvent("mc-ota-ready")); }catch(e){}
};

/* La recarga cortaba la vuelta a entrar en MyInvestor a medio camino y tocaba hacerla a mano (24/12/2026).
   Se la espera, pero con tope: una versión nueva no se queda sin poner por un banco que no contesta o que falla. */
function mcTrasRelogin(){
  var p=typeof _miRelogin!=="undefined"&&_miRelogin;
  return p?Promise.race([p.catch(function(){}),new Promise(function(r){ setTimeout(r,20000); })]):Promise.resolve();
}

window._mcSignalOtaReady=function(id, version, opts){
  if(!id||!version) return;
  var silent=opts&&opts.silent;
  var up=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.CapacitorUpdater;
  window._mcOtaReady={id:id, version:version};
  var yendo=false;   // tocar otra vez durante la espera no la pone dos veces
  window.__mcApplyOta=function(toast){
    if(yendo) return;
    yendo=true;
    if(toast&&typeof _miRelogin!=="undefined"&&_miRelogin) toast(tf("st_up_applying",{v:version}));
    mcTrasRelogin().then(function(){ yendo=false; if(up) return up.set({id:id}); }).catch(function(){});
  };
  try{ localStorage.setItem("_otaPending", version); }catch(e){}
  try{ window.dispatchEvent(new CustomEvent("mc-ota-ready")); }catch(e){}
  var lastN=null; try{ lastN=localStorage.getItem("_otaNotifVer"); }catch(e){}
  if(!silent&&lastN!==version){
    try{ localStorage.setItem("_otaNotifVer", version); }catch(e){}
    window._mcNotifyUpdate(version, "ota");
  }
};

window._mcRestoreOtaPending=function(){
  try{
    if(mcOtaApagado()) return;
    var pend=localStorage.getItem("_otaPending");
    if(!pend||!window._mcNewerVer(pend, CONFIG.APP_VERSION)) return;
    if(window._mcOtaReady&&window._mcOtaReady.id) return;
    var up=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.CapacitorUpdater;
    if(!up||!up.getNext) return;
    up.getNext().then(function(next){
      // silent:false → si aún no se notificó esta versión, avisa al abrir (antes no avisaba
      // al restaurar y parecía que «solo notifica cuando entro», feedback 2026-07-16).
      if(next&&next.id) window._mcSignalOtaReady(next.id, next.version||pend, {silent:false});
    }).catch(function(){});
  }catch(e){}
};

window._mcDownloadOta=function(up, v, opts){
  var manual=opts&&opts.manual;
  var toast=opts&&opts.showToast;
  // Pill YA mientras descarga (antes solo al terminar → «tarda un montón», 2026-07-16).
  if(!manual) window._mcSignalOtaPending(v.version);
  if(manual&&toast) toast(tf("st_up_applying",{v:v.version}));
  return mcOtaOpts(v).then(function(o){ return up.download(o); })
    .then(function(b){
      if(manual){
        try{ localStorage.setItem("_otaPending", v.version); }catch(e){}
        return mcTrasRelogin().then(function(){ return up.set({id:b.id}); }).then(function(){ return true; });
      }
      return up.next({id:b.id}).then(function(){
        window._mcSignalOtaReady(b.id, v.version, {silent:false});
      }).then(function(){ try{ localStorage.setItem("_otaPending", v.version); }catch(e){} return true; });
    });
};

window._mcCheckOtaUpdates=function(opts){
  if(_mcOtaChecking) return Promise.resolve(false);
  if(mcOtaApagado()) return Promise.resolve(false);
  var up=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.CapacitorUpdater;
  if(!up) return Promise.resolve(false);
  _mcOtaChecking=true;
  var manual=opts&&opts.manual;
  // En beta, si el manifiesto no está (aún no hay ninguna beta publicada, o la release se borró),
  // se cae a estable en vez de dejar el móvil sin actualizaciones.
  return mcFetchManifest("version.json")
    .then(mcManifestJson)
    .then(function(v){
      if(!v||!v.version) return false;
      if(v.version===CONFIG.APP_VERSION){
        try{ localStorage.removeItem("_otaPending"); localStorage.removeItem("_otaNotifVer"); }catch(e){}
        return false;
      }
      if(!window._mcNewerVer(v.version, CONFIG.APP_VERSION)) return false;
      // Una versión que ya se rechazó al arrancar (ver mcOtaVueltaAtras) no se vuelve a bajar
      // sola en cada arranque; a mano sí se puede reintentar.
      var rech=null; try{ rech=localStorage.getItem("_otaRechazada"); }catch(e){}
      if(!manual&&rech===v.version) return false;
      var pend=null; try{ pend=localStorage.getItem("_otaPending"); }catch(e){}
      if(pend===v.version){
        if(window._mcOtaReady&&window._mcOtaReady.id){
          if(manual&&window.__mcApplyOta) window.__mcApplyOta(opts.showToast);
          return true;
        }
        if(up.getNext){
          return up.getNext().then(function(next){
            if(next&&next.id){
              window._mcSignalOtaReady(next.id, v.version, {silent:!manual});
              if(manual&&window.__mcApplyOta) window.__mcApplyOta(opts.showToast);
              return true;
            }
            return window._mcDownloadOta(up, v, opts);
          });
        }
      }
      return window._mcDownloadOta(up, v, opts);
    }).catch(function(e){
      var m=(e&&e.message)||String(e);
      if(opts&&opts.showToast) opts.showToast(errTxt(e));
      // A la telemetría también: el chequeo automático no tiene toast, y sin rastro un canal que
      // no contesta es indistinguible de «no hay nada nuevo» (así se perdieron semanas de beta).
      try{ cloud.logEvent('error','OTA '+mcChannel()+': '+m.slice(0,200)); }catch(_){}
      return false;
    }).finally(function(){ _mcOtaChecking=false; });
};

window._mcSignalApkUpdate=function(info, silent){
  window._mcApkUpdate=info;
  try{ window.dispatchEvent(new CustomEvent("mc-apk-update")); }catch(e){}
  var lastN=null; try{ lastN=localStorage.getItem("_apkNotifVer"); }catch(e){}
  if(!silent&&lastN!==info.versionName){
    try{ localStorage.setItem("_apkNotifVer", info.versionName); }catch(e){}
    window._mcNotifyUpdate(info.versionName, "apk");
  }
};

/* NINGÚN CAMINO DE LA APK SE PUEDE CALLAR (2026-07-26).
   «apk.json anuncia la 35, estoy en la 34, y al intentarlo no pasa nada»: esta función tenía
   CUATRO `return false` mudos y el de arriba del todo ni siquiera llegaba a mirar nada. El que
   contestaba era el de comparar números —el móvil leía el manifiesto de producción, que decía 34,
   y 34 no es mayor que 34—, así que la app se quedaba tan tranquila y él sin saber por qué.
   `_mcApkWhy` guarda SIEMPRE en una línea qué se ha mirado y qué ha salido (qué canal, qué número
   ofrece y cuál llevas puesto), y Ajustes lo pega al «estás a la última». Un motivo escrito vale
   más que otra ronda de suposiciones. */
window._mcApkWhy=null;
window._mcCheckApkUpdate=function(opts){
  var manual=opts&&opts.manual;
  var toast=opts&&opts.showToast;
  var autoInstall=opts&&opts.autoInstall!==false;   // al detectar APK nueva, abre el instalador sola
  var porque=function(m){ window._mcApkWhy=m; return false; };
  var mc=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.MiCartera;
  if(!mc||!mc.appInfo) return Promise.resolve(porque(t("apk_why_noapp")));
  if(!mc.installApk) return Promise.resolve(porque(t("apk_why_oldapk")));
  /* La variante de Google Play (BuildConfig.PLAY, 12/12/2026) no puede instalarse APKs a sí misma:
     Play lo prohíbe y le quitamos el permiso. Se mira ANTES de bajar apk.json para que esa app ni
     ofrezca el pill ni lance la noti de «actualizar app»: sus versiones llegan por la tienda. La
     web (bundle OTA) sigue igual. Si appInfo falla, se sigue el camino de siempre, que ya lo explica. */
  return Promise.resolve().then(function(){ return mc.appInfo(); }).then(function(i){ return !!(i&&i.play); }, function(){ return false; })
  .then(function(play){
  if(play) return porque(t("apk_why_play"));
  return mcFetchManifest("apk.json")
    .then(function(r){ var from=r.from; return Promise.resolve(r.json()).then(function(a){ return {a:a, from:from}; }); })
    .then(function(m){
      var a=m.a, canal=t(m.from==="beta"?"apk_ch_beta":"apk_ch_stable");
      if(!a||!a.versionCode||!a.url) return porque(tf("apk_why_manifest",{ch:canal}));
      return mc.appInfo().then(function(info){
        var mia=info&&info.versionCode!=null?Number(info.versionCode):null;
        if(mia==null) return porque(t("apk_why_noinfo"));
        window._mcApkWhy=tf("apk_why_state",{ch:canal, want:String(a.versionCode), have:String(mia)});
        if(Number(a.versionCode)<=mia) return false;
        var payload={url:a.url, versionName:a.versionName||("v"+a.versionCode), sha256:a.sha256};
        window._mcSignalApkUpdate(payload, !!manual);
        var startInstall=function(){
          if(toast) toast(tf("st_up_apk",{v:payload.versionName}));
          return mc.installApk(mcApkArgs(payload)).then(function(r){
            if(r&&r.needsPermission&&toast) toast(t("apk_perm"));
            return true;
          });
        };
        // Manual (Ajustes / deep-link noti) o auto al abrir: mismo camino — Android exige
        // un «Instalar» del sistema, pero ya no hace falta encontrar el pill (familia 2026-07-17).
        if(manual || autoInstall){
          if(manual) return startInstall();
          return new Promise(function(resolve){
            setTimeout(function(){
              startInstall().then(resolve).catch(function(){ resolve(true); });
            }, 900);
          });
        }
        return true;
      });
    }).catch(function(e){
      var m=(e&&e.message)||String(e);
      window._mcApkWhy="⚠ "+m;
      if(toast&&manual) toast("⚠ "+m);
      try{ cloud.logEvent('error','APK '+mcChannel()+': '+m.slice(0,200)); }catch(_){}
      return false;
    });
  });
};

(function(){
  try{
    var up=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.CapacitorUpdater;
    if(!up) return;
    mcOtaConfirmar(up);
    window._mcSyncOtaNative();
    window._mcRestoreOtaPending();
    setTimeout(function(){
      window._mcCheckOtaUpdates();
      window._mcCheckApkUpdate();
    }, 120);
  }catch(e){}
})();

if('serviceWorker' in navigator && location.protocol.indexOf('http')===0 && !_mcNative){
  // El SW es stale-while-revalidate: arranque INSTANTÁNEO desde caché y la versión fresca
  // se descarga por detrás. NO forzamos skipWaiting solos (eso causaba el "se abre y se
  // recarga sola"). En su lugar, cuando hay una versión nueva ESPERANDO, avisamos con un
  // botón "Actualizar": SOLO al pulsarlo activamos el SW nuevo y recargamos (control del
  // usuario, sin sorpresas). Si no pulsa, la versión nueva entra sola al siguiente arranque.
  var _mcWaiting=null, _mcReloading=false, _mcUserInitiated=false, _mcReg=null, _mcMirado=0, _mcHabiaControl=false;
  function _mcSignalUpdate(w){
    var avisa=function(){ _mcWaiting=w; try{ window.dispatchEvent(new CustomEvent('mc-sw-update')); }catch(e){} };
    if(!window.mcMedias) return avisa();
    /* El almacén puede no contestar nunca, sin dar error (Chatin, 25/12/2026): a los 8 s, el botón de siempre. Con él puesto manda
       quien lo toca: si la copia acaba más tarde, ya no entra sola. */
    var tope=setTimeout(function(){ if(_mcWaiting!==w&&_mcLleno!==w&&w.state==='installed') avisa(); },8000);
    _mcMedias().then(function(mia){ if(_mcWaiting===w) return; if(!mia){ clearTimeout(tope); return avisa(); }
      return _mcLlena(w).then(function(){ clearTimeout(tope); if(_mcWaiting!==w) _mcEntra(w,20); }); });
  }
  // La orden, cuando ninguna pantalla está pidiendo su pieza: esas peticiones son las que volvían a arrancar el viejo (ver `_mcLlena`).
  function _mcEntra(w,n){
    setTimeout(function(){
      if(n&&Object.keys(_trozos).some(function(k){ return _trozos[k].camino.length||_trozos[k].esperan.length; })) return _mcEntra(w,n-1);
      w.postMessage('skipWaiting');
    },300);
  }
  /* COMPLETA SIN ESPERAR A QUE EL WORKER ENTRE (24/12/2026). Con la orden dada, Chromium para el viejo; si en ese instante le llega
     una petición lo vuelve a arrancar, y el nuevo se queda esperando 5 minutos aunque se le repita (3 de 22 medidas desde la
     4.26.330). Lo que ya bajó se pone también en la caché que contesta, solo si lleva el mismo sello que esta
     página. No se borra nada, y si se corta a mitad cada pieza sigue diciendo de quién es: la siguiente apertura termina. */
  var _mcLleno=null;
  function _mcLlena(w){
    if(_mcLleno===w) return Promise.resolve();
    return caches.keys().then(function(ks){
      ks=ks.filter(function(k){ return k.indexOf("micartera-")===0; });
      if(ks.length<2) return false;
      return Promise.all([caches.open(ks[0]),caches.open(ks[ks.length-1])]).then(function(cs){
        return cs[1].match("./index.html").then(function(r){ return r?r.text():""; }).then(function(h){
        if(h.indexOf('data-mc="'+mcSello+'"')<0) return false;
        // También en las direcciones con `?v=` de un reintento: el worker viejo busca sin mirar la consulta y da la primera que encuentra.
        return cs[1].keys().then(function(qs){ return Promise.all(qs.map(function(q){
          return Promise.all([cs[1].match(q),cs[0].keys(q,{ignoreSearch:true})]).then(function(x){ return x[0]&&Promise.all([q].concat(x[1]).map(function(d){ return cs[0].put(d,x[0].clone()); })); });
        })); }); });
      }).then(function(x){ if(x!==false){ _mcLleno=w; window.dispatchEvent(new CustomEvent("mc-trozos")); } });
    }).catch(function(){});
  }
  /* LA PÁGINA ES DE UNA VERSIÓN Y EL WORKER QUE MANDA, DE OTRA (24/12/2026): la actualización se cortó y no quedaba portada
     anterior que reponer (`mcVersionEntera`, más abajo). Se sigue con lo que hay y, en cuanto vuelve la red, se baja lo que
     falta: si el paquete que llega es el de esta misma página entra callado, porque no cambia lo que se ve ni hay que recargar.
     Si ya es de otra versión, el botón de siempre. Con la versión entera no se escucha nada. */
  var _mcPara=null;
  function _mcMedias(){
    return caches.keys().then(function(ks){
      var vs=ks.filter(function(k){ return k.indexOf("micartera-")===0; }).map(function(k){ return k.slice(10).replace(/-\d{4}-\d\d-\d\d-[^-]*$/,""); });
      window.mcMedias=!!vs.length&&vs[0]!==CONFIG.APP_VERSION;
      if(window.mcMedias&&!_mcPara) _mcPara=trozoInsiste(function(){
        if(!_mcReg) return;
        if(_mcReg.waiting&&!_mcWaiting) _mcSignalUpdate(_mcReg.waiting); else _mcReg.update().catch(function(){});
      });
      if(!window.mcMedias&&_mcPara){ _mcPara(); _mcPara=null; langPackNuevos(); }
      return window.mcMedias&&vs[vs.length-1]===CONFIG.APP_VERSION;
    }).catch(function(){ return false; });
  }
  if(window.mcSello&&window.caches) _mcMedias();
  window.__mcApplyUpdate=function(){
    if(!_mcWaiting){ location.reload(); return; }
    _mcUserInitiated=true;
    /* Si el worker ya está activo (otra pestaña lo activó, o WebKit avisó tarde), `skipWaiting`
       no hace nada y no llega `controllerchange`: el botón se quedaba colgado. Recargar basta
       (2026-12-03, arnés WebKit iPhone). */
    if(_mcWaiting.state==='activated' || _mcWaiting.state==='redundant'){ _mcReloading=true; location.reload(); return; }
    _mcWaiting.postMessage('skipWaiting');       // el SW en espera hace skipWaiting → controllerchange
  };
  // SOLO recargamos si la actualización la pidió el usuario con el botón. Sin este guard,
  // la PRIMERA instalación del SW (clients.claim) dispara controllerchange y recargaría sola
  // — el viejo bug "se abre y se recarga" (v3.20) que no queremos de vuelta.
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    /* Se avisa al EMPEZAR a activarse, con lo de la versión vieja aún guardado: se mira otra vez cuando acaba de borrarlo, o la
       página se quedaba creyéndose a medias con todo ya en su sitio (medido en Chromium, 24/12/2026). */
    var w=navigator.serviceWorker.controller, mira=function(){ if(_mcPara) _mcMedias(); };
    mira(); if(w&&_mcPara) w.addEventListener('statechange', mira);
    if(!_mcUserInitiated || _mcReloading) return; _mcReloading=true; location.reload();
  });
  /* La ventana del PC se queda abierta semanas y el navegador solo mira si hay versión nueva al
     cargar la página: seguía en la vieja sin enterarse (orden 82, 23/12/2026). Lo llama el tic de
     useUpdates; dice si hay una esperando, y NUNCA recarga. El freno es de 29 min y no de 30 para
     que el propio tic de 30 no se lo salte por unos milisegundos. */
  window._mcCheckSwUpdate=function(){
    if(!_mcReg) return false;
    if(Math.abs(Date.now()-_mcMirado)>=29*60*1000){
      _mcMirado=Date.now();
      // Ventana abierta desde la primera visita: al cargar no había control, pero lo que llegue ya es versión nueva.
      if(_mcReg.active){
        _mcHabiaControl=true;
        if(_mcReg.waiting&&_mcReg.waiting!==_mcWaiting) _mcSignalUpdate(_mcReg.waiting);
      }
      // Sin red no se gasta el turno: se vuelve a mirar en el siguiente tic, sin error ni aviso.
      _mcReg.update().catch(function(){ _mcMirado=0; });
    }
    return !!(_mcWaiting&&_mcReg.waiting);
  };
  window.addEventListener('load', function(){
    /* ¿Había SW controlando ANTES de registrar? Eso distingue actualización de primera instalación.
       Antes se miraba el controller vivo dentro de `statechange`, pero en WebKit (Safari/iPhone)
       el `installed` llega cuando el SW ya hizo `clients.claim()`, y la PRIMERA visita salía con
       «Nueva versión» falsa (5 de 6 arranques medidos; 2026-12-03, e2e-ios/sw-aviso-version). */
    _mcHabiaControl=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(function(reg){
      _mcReg=reg; _mcMirado=Date.now();   // registrar ya ha mirado
      if(reg.waiting && _mcHabiaControl) _mcSignalUpdate(reg.waiting);  // ya había una esperando
      reg.addEventListener('updatefound', function(){
        var nw=reg.installing; if(!nw) return;
        nw.addEventListener('statechange', function(){
          // "installed" + había controller al arrancar = actualización (no es la primera instalación).
          // Si ya pasó a activo cuando llega el aviso, tampoco hay nada que esperar.
          if(nw.state==='installed' && _mcHabiaControl && reg.waiting) _mcSignalUpdate(reg.waiting);
        });
      });
    }).catch(function(){});
  });
}
/* UNA PÁGINA NUEVA NO ARRANCA CON LOS TROZOS DE LA ANTERIOR (Chatin, 24/12/2026). El service worker que manda
   en un salto es el de la versión VIEJA, y el de la 4.26.330 guarda la página nueva nada más bajar: si la red cae ahí,
   al reabrir salía la nueva con las pantallas de la otra, y las que estrenaba decían «Sin conexión». Ese worker ya está
   en los aparatos, así que lo mira la página, antes de montar nada: la caché que contesta es la primera, y su nombre
   dice de qué versión es. Si es otra, se repone SU portada (se guardó dos veces, «./» y «./index.html», y solo se pisa la
   que se abre) y se recarga: sigue la anterior, entera, hasta que la nueva termine de instalarse. La tercera copia, a la
   que ese worker no llega, la guardan el nuevo antes de bajar nada (`respalda`, sw.js) y esta misma vuelta.
   Ante cualquier duda se arranca como siempre: sin copia entera, con un enlace de la nube o del banco en la dirección
   (recargar podría gastarlo), si la caché no contesta en 2 s o si ya se volvió hace nada. */
function mcVersionEntera(sigue){
  var tope=0, listo=function(){ if(tope){ clearTimeout(tope); tope=0; sigue(); } };
  tope=setTimeout(listo,2000);
  try{
    if(_mcNative||!navigator.serviceWorker||!navigator.serviceWorker.controller||!window.caches||location.search||location.hash||window._mcEnlace) return listo();
    var de=function(r){ return r?r.clone().text().then(function(h){ return (h.match(/APP_VERSION: ?"([^"]+)"/)||[])[1]; }):Promise.resolve(); };
    caches.keys().then(function(ks){
      var manda=ks.filter(function(k){ return k.indexOf("micartera-")===0; })[0];
      var ver=manda&&manda.slice(10).replace(/-\d{4}-\d\d-\d\d-[^-]*$/,"");
      if(!ver||ver===CONFIG.APP_VERSION||Date.now()-(+sessionStorage.getItem("_mcVuelta")||0)<5000) return listo();
      return Promise.all([caches.open(manda),caches.open("mc-antes")]).then(function(cs){
        var c=cs[0], a=cs[1];
        return Promise.all([c.match("./"),c.match("./index.html"),a.match("./__antes")]).then(function(rs){
          return Promise.all(rs.map(de)).then(function(vs){
            var buena=rs[vs.indexOf(ver)];
            if(!buena||!tope) return listo();
            return a.put("./__antes",buena.clone()).catch(function(){}).then(function(){ return c.put(location.href,buena); }).then(function(){ return caches.match(location.href,{ignoreSearch:true}); }).then(de).then(function(v){
              if(v!==ver||!tope) return listo();
              sessionStorage.setItem("_mcVuelta",String(Date.now()));
              clearTimeout(tope); tope=0; location.reload();
            });
          });
        });
      });
    }).catch(listo);
  }catch(e){ listo(); }
}
/* PINTAR EL SPLASH ANTES DE MONTAR LA APP. `render()` aquí mismo encadena con el parseo del
   bundle sin soltar el hilo, así que el navegador no llegaba a pintar NADA hasta tener el árbol
   de React entero: pantalla negra y splash invisible (vídeo del usuario, 2026-07-25). Dos rAF
   sueltan el hilo el tiempo justo para que se pinte lo que ya está en el DOM —el splash— antes
   de empezar. No retrasa nada perceptible: son dos frames.
   A/B idiomas (4.19.103): si el guardado es en/ca, esperamos el JSON ANTES del montaje para
   no pintar un frame en español. El splash sigue visible mientras tanto. */
/* NADIE PUEDE METER LA APP EN UN MARCO (SEG-21, 18/11/2026). Una web ajena podría cargarla en un
   <iframe> invisible y hacer que el dedo pulse aquí creyendo pulsar allí (clickjacking), con la
   sesión de la nube abierta. `frame-ancestors` no vale en una <meta> y GitHub Pages no manda
   X-Frame-Options (medido con curl ese día), así que se corta aquí: dentro de un marco no se
   monta nada y la página queda en blanco. La APK y la PWA cargan siempre en la ventana principal,
   y si mirar `top` lo prohíbe el navegador, también es un marco. */
var _mcEnMarco=false;
try{ _mcEnMarco=window.self!==window.top; }catch(e){ _mcEnMarco=true; }
if(_mcEnMarco){ try{ document.documentElement.style.display="none"; }catch(e){} }
(function(){
  if(_mcEnMarco) return;
  var montar=function(){
    ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(ErrorBoundary,null,React.createElement(App)));
  };
  var trasSplash=function(){
    if(typeof requestAnimationFrame!=="function"){ montar(); return; }
    var faltan=2, va=function(){ if(!--faltan) montar(); };
    requestAnimationFrame(function(){ requestAnimationFrame(va); });
    // La APK ya trae la pieza. Pedirla a la vez que los dos dibujos de entrada.
    // Una copia incompleta o lenta conserva el gesto web y nunca frena el arranque
    // más que el plazo que ya usa el apuntador de la beta.
    var c=window.Capacitor;
    if(c&&c.getPlatform&&c.getPlatform()==="android"&&!mcIsIOS()&&"onscrollend" in document
        &&typeof ResizeObserver==="function"&&CSS.supports("scroll-snap-stop","always")){
      faltan++;
      var listo=function(){ if(listo){ listo=null; va(); } };
      setTimeout(listo,400);
      trozoCarga("carrusel-android.js","mcCarruselAndroid").then(listo,listo);
    }
    /* Solo en la beta y hasta que esta versión tenga su apertura apuntada: el apuntador de tirones (src/lazy/panel-beta.js)
       tiene que estar antes del primer dibujo. Viene de la copia del móvil a la vez que esos dos fotogramas; si tarda, sin él. */
    if(mcChannel()!=="beta"||localStorage.getItem("_mcTironesV")===CONFIG.APP_VERSION) return va();
    var pon=function(){ pon=null; try{ mcApunta(); }catch(e){} va(); };
    setTimeout(function(){ if(pon) pon(); },400);
    trozoCarga("panel-beta.js","mcApunta").then(function(){ if(pon) pon(); },function(){});
  };
  mcVersionEntera(function(){
  var lg=(typeof peekSavedLang==="function") ? peekSavedLang() : "es";
  if(typeof ensureLangPack==="function"){
    // ready null = no llegó ni es (sin red y sin caché): se monta igual en es con lo que haya.
    ensureLangPack(lg).then(function(ready){
      if(typeof CURLANG!=="undefined") CURLANG=ready||"es";
      trasSplash();
    }, trasSplash);
  } else trasSplash();
  });
})();
// Tras pintar Resumen: carga Sentry sin pelearse con el arranque (antes bloqueaba ~340 KB).
mcScheduleIdle(function(){ mcLoadSentryDeferred(); }, 1800);
