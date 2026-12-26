/* Contenido del cajón de Ajustes (el cajón deslizante lo gestiona App). Fuera del index desde el 26/12/2026 (recorte de la portada):
   src/lazy/ajustes.js → public/ajustes.js. La puerta `SettingsPanel` sigue en 10-app-components. */
function SettingsHoja({state, vista, set, onClose, showToast, uid, onTutoriales, totals, refreshFx, goGastos}){
  const cap=typeof window!=="undefined"&&window.Capacitor;
  const ios=cap&&cap.getPlatform&&cap.getPlatform()==="ios";
  const adminCacheKey="_mcAdminProfile";
  const adminCached=function(id){
    if(!id) return false;
    try{
      const x=JSON.parse(localStorage.getItem(adminCacheKey)||"null");
      return !!(x&&x.uid===id&&x.isAdmin===true);
    }catch(e){ return false; }
  };
  const saveAdminCached=function(id,on){
    try{
      if(id&&on) localStorage.setItem(adminCacheKey,JSON.stringify({uid:id,isAdmin:true}));
      else localStorage.removeItem(adminCacheKey);
    }catch(e){}
  };
  const [expand,setExpand]=useState(null);   // fila-acordeón abierta: "lang" | "gview" | "tabs" | "cur" | null
  const [newsOpen,setNewsOpen]=useState(false);   // histórico de Novedades (WhatsNew reabierto a mano)
  const [privOpen,setPrivOpen]=useState(false);    // política de privacidad DENTRO de la app (no _blank)
  const [avisoOpen,setAvisoOpen]=useState(false);   // «Contar un problema» (orden 69)
  const [fbOpen,setFbOpen]=useState(false);        // sugerencias (mudadas fuera de Novedades, 2026-07-18)
  const [bioOn,setBioOn]=useState(bio.enabled());  // candado con huella (volvió a Ajustes, 2026-07-18)
  const [telOn,setTelOn]=useState(function(){ try{ return localStorage.getItem("aely_telemetria_off")!=="1"; }catch(e){ return true; } });
  const toggleBio=function(){
    if(bioOn){ bio.disable(); setBioOn(false); showToast(t(ios?"ios_au_bio_dis":"au_bio_dis")); return; }
    bio.enable(uid, meEmail).then(function(){ setBioOn(true); showToast(t(ios?"ios_au_bio_en":"au_bio_en")); })
      .catch(function(e){ showToast(errTxt(e)); });
  };
  const doSignOut=function(){
    askConfirm({ title:t("au_signout"), ok:t("au_signout"), danger:true }).then(function(yes){
      if(!yes) return;
      cloud.signOut().then(function(){ saveAdminCached(null,false); showToast(t("au_signedout")); onClose(); });
    });
  };
  // Telemetría: el panel «Actividad» SOLO existe para el admin (gate por email de la sesión;
  // la RLS de app_events lo re-valida en servidor — sin sesión de admin no devuelve filas).
  // El último sí se guarda por UID: offline no se puede consultar profiles, pero tampoco debe
  // desaparecer toda la zona Dev. Es una puerta visual, no un permiso de servidor.
  const [meEmail,setMeEmail]=useState(null);
  const [isAdmin,setIsAdmin]=useState(function(){ return adminCached(uid); });
  useEffect(function(){
    const cached=adminCached(uid);
    setIsAdmin(cached);
    if(!cloud.enabled()||!uid){ return; }
    // Ajustes se monta cerrado al arrancar: lo que le contesta la nube no se pinta con la ardilla de la carga en el aire.
    cloud.session().then(mcEnTierra).then(function(s){ setMeEmail((s&&s.user&&s.user.email)||null); }).catch(function(){});
    cloud.fetchProfile().then(mcEnTierra).then(function(p){
      const on=!!(p&&p.is_admin);
      saveAdminCached(uid,on);
      setIsAdmin(on);
    }).catch(function(){ setIsAdmin(cached); });
  },[uid]);
  // «Buscar actualización» a mano (feedback 2026-07-10: «no me sale ningún botón para actualizar
  // manualmente»): consulta apk.json (APK) y version.json (web) al momento, sin esperar al arranque.
  const checkUpdates=function(){
    const nat=natPlugin();
    if(!nat||!nat.appInfo){ showToast(t("apk_why_noapp")); return; }
    // «Estás a la última» a secas no distingue «no hay nada nuevo» de «he mirado donde no era»:
    // con la 35 publicada en la beta y el móvil leyendo el manifiesto de producción, la respuesta
    // era la misma frase de siempre (2026-07-26). Ahora el resumen dice qué canal se ha mirado,
    // qué APK ofrece y cuál llevas puesta, que es lo que hacía falta para no adivinar.
    Promise.resolve(window._mcCheckApkUpdate?window._mcCheckApkUpdate({manual:true, showToast:showToast}):false)
      .then(function(apkDone){
        if(apkDone) return;
        const cierre=function(){
          var por=window._mcApkWhy?" · "+window._mcApkWhy:"";
          showToast(t("st_up_ok")+" · web v"+CONFIG.APP_VERSION+por);
        };
        if(window._mcCheckOtaUpdates){
          return window._mcCheckOtaUpdates({manual:true, showToast:showToast}).then(function(otaDone){
            if(otaDone) return;
            cierre();
          });
        }
        cierre();
      });
  };
  const [events,setEvents]=useState(null);
  const [actOpen,setActOpen]=useState(false);   // pantalla «Actividad» (antes acordeón: crecía sin fin)
  const [betaOpen,setBetaOpen]=useState(false);  // pantalla «Revisar la beta» (solo en canal beta)
  /* El arranque pide reabrir el panel cuando salió de la app para probar un punto y Android le
     mató la WebView (ver BETA_ABIERTO_KEY). Se hace por evento y no por prop porque Ajustes se
     monta al abrir el cajón, así que quien arranca no puede pasarle nada todavía. */
  useEffect(function(){
    const h=function(){ setBetaOpen(true); };
    window.addEventListener("mc-open-beta-review",h);
    return function(){ window.removeEventListener("mc-open-beta-review",h); };
  },[]);
  const [hojaOpen,setHojaOpen]=useState(false);  // importar una hoja de gastos (Excel/CSV)
  const [histOpen,setHistOpen]=useState(false);  // importar histórico del banco (Ajustes → Importaciones)
  useEffect(function(){
    const h=function(){ setHistOpen(true); };
    window.addEventListener("mc-open-history", h);
    return function(){ window.removeEventListener("mc-open-history", h); };
  },[]);
  const [autoBackOpen,setAutoBackOpen]=useState(false);  // copias automáticas diarias (state_backups)
  useEffect(function(){ trozosCalienta([["compartido.js","Shared"],["viaje.js","ViajeHoja"]].concat(!ios&&mcChannel()==="beta"?[["panel-beta.js","BetaReviewHoja"]]:[])); },[]);
  const prodVer=useProdVersion();                // Pages ahora (cruda); null mientras pregunta
  const loadEvents=function(){
    cloud.adminEvents(200).then(function(rows){
      setEvents(rows||[]);
      try{ localStorage.setItem("_evSeen", String(Date.now())); }catch(e){}   // el aviso de "errores nuevos" se resetea
      // feedback visible: sin esto, recargar con los mismos datos parecía "no hacer nada" (2026-07-11)
      const nErr=(rows||[]).filter(function(r){ return r.kind==="error"; }).length;
      showToast("↻ "+(rows||[]).length+" eventos · "+nErr+" error(es)");
    }).catch(function(e){ setEvents([]); showToast(errTxt(e)); });
  };
  // ¿El lector de gastos TR tiene acceso a notificaciones? (se pierde al reinstalar la app).
  // Se re-chequea al volver a la app (visibilitychange): al activar el permiso y volver, el aviso se quita solo.
  // null = aún no se sabe: la fila de Notificaciones no pinta «Activo» antes de preguntar al móvil.
  const [notifOk,setNotifOk]=useState(null);
  useEffect(function(){
    const check=function(){
      const nat=natPlugin();
      if(nat&&nat.notifAccess){ try{ nat.notifAccess().then(function(r){ setNotifOk(!(r&&r.granted===false)); }).catch(function(){}); }catch(e){} }
    };
    check();
    document.addEventListener("visibilitychange",check);
    return function(){ document.removeEventListener("visibilitychange",check); };
  },[]);
  // --- Banco (Open Banking) ---
  const [bankLinks,setBankLinks]=useState(null);   // null = cargando, [] = ninguno (resumen)
  const [trConn,setTrConn]=useState(false);        // TR también cuenta como banco conectado (feedback 2026-07-10)
  const [trKnown,setTrKnown]=useState(false);      // tuvo TR alguna vez (mc_tr_phone) → puede estar «caído»
  const [trExpired,setTrExpired]=useState(false);  // solo authExpired firme, no un status frío vacío
  // Versión nativa del APK (hueco 2026-07-26): sin esto Ajustes solo mostraba la OTA y no
  // sabías si el icono/splash nuevos estaban puestos o seguías en la 34.
  const [apkVer,setApkVer]=useState(null);
  useEffect(function(){
    const refreshTr=function(){
      const known=!!(typeof trPhoneSaved==="function"&&trPhoneSaved());
      setTrKnown(known);
      if(!known){ setTrConn(false); setTrExpired(false); }
      const b=trBridge(); if(!b||!b.status) return;
      Promise.resolve(b.status()).then(function(r){
        setTrConn(!!(r&&r.connected));
        setTrExpired(!!(r&&r.authExpired) || (typeof trAuthExpiredSaved==="function"&&trAuthExpiredSaved()));
      }).catch(function(){});
    };
    refreshTr();
    const onTr=function(e){
      if(e&&e.detail&&typeof e.detail.connected==="boolean"){
        setTrConn(!!e.detail.connected);
        setTrKnown(!!e.detail.connected || !!(typeof trPhoneSaved==="function"&&trPhoneSaved()));
        setTrExpired(!!e.detail.authExpired || (typeof trAuthExpiredSaved==="function"&&trAuthExpiredSaved()));
        // Solo si la acción MANUAL acabó bien (detalle.ack). Status/poll no tosta — rechazo TR.
        if(e.detail.ack && e.detail.connected) showToast(t("tr_connected"));
        return;
      }
      refreshTr();
    };
    window.addEventListener("mc-tr-status", onTr);
    return function(){ window.removeEventListener("mc-tr-status", onTr); };
  },[uid]);
  useEffect(function(){
    const nat=natPlugin();
    if(!nat||!nat.appInfo) return;
    /* EL NÚMERO QUE HACE FALTA ES EL versionCode, NO EL versionName (feedback 2026-07-26, tercera
       vez que lo pide): «sale la versión web y la versión de la app pero no sale la interesante,
       la de la APK, no sé si está en 34 o 35 o vete tú a saber». Y tenía razón — `versionName` es
       "4.12.0", O SEA EXACTAMENTE LO MISMO que la versión web, así que la fila no le decía nada
       nuevo. Lo que distingue una APK de otra es el `versionCode` (34, 35…), que es además lo que
       compara `apk.json` para ofrecerle la instalación. Sin ese número no puede saber si un fallo
       nativo —el icono, por ejemplo— es un bug o es que no ha instalado la APK nueva. */
    Promise.resolve(nat.appInfo()).then(function(info){
      if(!info) return;
      var nombre=info.versionName?String(info.versionName):"";
      var codigo=info.versionCode!=null?String(info.versionCode):"";
      if(codigo) setApkVer(nombre?nombre+" ("+codigo+")":"("+codigo+")");
      else if(nombre) setApkVer(nombre);
    }).catch(function(){});
  },[]);
  // Conexiones la monta App (ver `BankPanel`); su lista llega aquí por evento al cargarse.
  useEffect(function(){
    const h=function(e){ if(e&&Array.isArray(e.detail)) setBankLinks(e.detail); };
    window.addEventListener("mc-bank-links",h);
    return function(){ window.removeEventListener("mc-bank-links",h); };
  },[]);
  useEffect(function(){
    // Sin sesión no hay bancos que leer: la lectura no llegaba a contestar y el resumen se quedaba
    // en «…» para siempre, como si cargara (app vacía, 08/12/2026).
    if(!cloud.enabled()||!uid){ setBankLinks([]); return; }
    // Y otra vez cada vez que la lista puede haber cambiado (fin de un sync, vuelta de renovar):
    // con Conexiones ya cerrada nadie más le avisaba y la fila seguía en «pide renovar» (R2, 19/11).
    let vez=0;
    const lee=function(e){ const n=++vez; if(e&&e.detail==="cartera") setBankLinks(null); cloud.bankLinks().then(function(rows){
      if(n!==vez) return;
      setBankLinks(rows||[]);
      if((rows||[]).some(function(r){ return r.status==='active'||r.status==='pending'; })){
        set(function(s){ return s.hasBankLink?s:Object.assign({},s,{hasBankLink:true}); });
      }
    }).catch(function(){ setBankLinks(function(v){ return v||[]; }); }); };
    lee();
    window.addEventListener("mc-bank-links-changed",lee);
    // El turno sube también al irse: lo pedido con la cuenta de antes no pinta sus bancos en la siguiente.
    return function(){ vez++; window.removeEventListener("mc-bank-links-changed",lee); };
  },[uid]);
  // Botones de opción de los desplegables (tema, moneda, letra…). Los demás controles usan el
  // sistema de filas .set-row/.swx. Bajan de tamaño para no parecer listones (feedback 2026-07-18).
  const btn={width:"100%",padding:"10px 12px",borderRadius:"12px",border:"none",background:"var(--mint)",color:"var(--on-mint)",fontWeight:700,fontSize:"14px",marginTop:"10px",cursor:"pointer"};
  /* Presupuesto mensual: se edita en Resumen (BudgetSheet). Bancos de gasto diario: en Cartera.
     Quitados de aquí el 2026-08-05 — eran duplicados muertos / confusos (feedback suyo). */
  /* `doExport`/`doImport` (copia manual a fichero JSON) retirados el 2026-08-04 a petición suya:
     la copia automática diaria en la nube ya cubre el caso y se restaura desde Ajustes → Copia de
     seguridad. El importar a mano además sobrescribía el estado ENTERO de golpe, que es la clase de
     botón que no quieres al lado de nada. El <input type=file> que lo disparaba también se fue. */
  // --- Rediseño Claude Design (2026-07-10): tarjetas con filas agrupadas (.set-card/.set-row),
  // valores a la derecha, acordeones para las opciones y switches iOS (.sw). El contenido y la
  // lógica son los mismos de siempre; solo cambia la presentación.
  const setS=function(patch){ set(function(s){ return Object.assign({},s,{settings:Object.assign({},s.settings,patch)}); }); };
  const toggleExp=function(k){ setExpand(expand===k?null:k); };
  const row=function(k,icon,label,value,onClick,right){
    return React.createElement("button",{key:k,className:"set-row",onClick:onClick},
      React.createElement("span",{className:"sr-ic"},setIco(k,icon)),
      React.createElement("span",{className:"sr-lb"},label),
      value!=null && React.createElement("span",{className:"sr-val"},value),
      right!==undefined ? right : React.createElement("span",{className:"sr-chev"+(expand===k?" open":"")},"›")
    );
  };
  const sw=function(on){ return React.createElement("span",{className:"swx"+(on?" on":"")}); };
  const curLang=(state.settings&&state.settings.lang)||"es";
  const langRequest=useRef(0);
  // Dos descargas pueden terminar al revés: solo la última elección conserva permiso para
  // guardarse. Cambiar de idioma desde nube o desmontar Ajustes invalida también la anterior.
  useEffect(function(){ return function(){ langRequest.current++; }; },[curLang]);
  const curTheme=(state.settings&&state.settings.theme)||"green";
  const curCur=(state.settings&&state.settings.currency)||"EUR";
  const curSeason=(state.settings&&state.settings.season)||"none";
  const curTextSize=textSizeOf(state);
  const simOn=!!(state.settings&&state.settings.simpleMode);
  // Conversor de monedas: pantalla propia (CurConverterPanel), no acordeón — ver su comentario.
  const [convOpen,setConvOpen]=useState(false);
  const [cdOpen,setCdOpen]=useState(false);   // compartir la cartera con otro correo (19-compartir-datos.js)
  const segBtn=function(on){ return Object.assign({},btn,{flex:"1 1 30%",marginTop:0,background:on?"var(--mint)":"var(--surface-2)",color:on?"var(--on-mint)":"var(--text)",border:on?"none":"1px solid var(--line)"}); };
  // ── Secciones colapsables + buscador (feedback 2026-07-13: «Ajustes se está haciendo
  // kilométrico»). Cada tarjeta es ahora un grupo plegado (estado en localStorage); el
  // buscador filtra grupos por título y palabras clave y los abre de golpe. ──
  const [q,setQ]=useState("");
  const normQ=function(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,""); };
  const [grps,setGrps]=useState({});
  // Al abrir la app TODAS las secciones arrancan encogidas (petición 2026-07-18): ya no se
  // recuerda el estado abierto entre sesiones — solo dentro de la sesión actual (grps en memoria).
  const isOpen=function(id){ const v=grps[id]; return v!=null ? v : false; };
  const toggleGrp=function(id){ const v=!isOpen(id); setGrps(function(g){ const n=Object.assign({},g); n[id]=v; return n; }); };
  // «Ir a Ajustes» desde un aviso: deja abierta su sección y a la vista (solo se mueve el cajón, no la página).
  useEffect(function(){
    const h=function(e){
      const id=e.detail;
      setQ(""); setGrps(function(g){ const n=Object.assign({},g); n[id]=true; return n; });
      setTimeout(function(){
        const el=document.querySelector('.settings-push.open [data-grp="'+id+'"]'); if(!el) return;
        let c=el.parentElement;
        while(c&&!(c.scrollHeight>c.clientHeight&&/auto|scroll/.test(getComputedStyle(c).overflowY))) c=c.parentElement;
        if(c) c.scrollTop+=el.getBoundingClientRect().top-c.getBoundingClientRect().top-72;
      },360);
    };
    window.addEventListener("mc-settings-grupo",h);
    return function(){ window.removeEventListener("mc-settings-grupo",h); };
  },[]);
  let grpMatches=0;   // cuántos grupos pasan el filtro del buscador (para el «sin resultados»)
  const grp=function(id,icon,title,keywords,val){
    const kids=Array.prototype.slice.call(arguments,5);
    const nq=normQ(q).trim();
    if(nq && normQ(title+" "+(keywords||"")).indexOf(nq)<0) return null;
    grpMatches++;
    const open=nq!==""?true:isOpen(id);
    // Despliegue ANIMADO con el patrón .collapsible (grid-rows): montar/desmontar en seco se
    // sentía «robótico» (feedback 2026-07-18). El contenido queda siempre montado (solo Ajustes,
    // coste asumible) y la altura transiciona suave en ambos sentidos.
    // Es una fila de la tarjeta de su `seccion`, no una tarjeta propia (DIS-40).
    return React.createElement("div",{className:"set-sub","data-grp":id},
      React.createElement("button",{className:"set-row",onClick:function(){ toggleGrp(id); }},
        React.createElement("span",{className:"sr-ic"},setIco(id,icon)),
        React.createElement("span",{className:"sr-lb",style:{fontWeight:800}},title),
        val!=null && React.createElement("span",{className:"sr-val"},val),
        React.createElement("span",{className:"sr-chev"+(open?" open":"")},"›")),
      React.createElement("div",{className:"collapsible"+(open?" open":"")},
        React.createElement("div",null, React.createElement.apply(null,[React.Fragment,null].concat(kids)))
      )
    );
  };
  // Una fila suelta (sin desplegable) en la tarjeta de su grupo; el buscador la ve como a un grupo.
  const suelta=function(k,icon,label,keywords,onClick){
    const nq=normQ(q).trim();
    if(nq && normQ(label+" "+(keywords||"")).indexOf(nq)<0) return null;
    grpMatches++;
    return React.createElement("div",{className:"set-sub"}, row(k,icon,label,null,onClick));
  };
  // Cabecera + UNA tarjeta con lo que quede tras el buscador; si no queda nada, ni la cabecera.
  const seccion=function(titulo){
    const kids=Array.prototype.slice.call(arguments,1).filter(Boolean);
    if(!kids.length) return null;
    return React.createElement(React.Fragment,null,
      React.createElement("div",{className:"v4-set-sec"},titulo),
      React.createElement.apply(null,["div",{className:"set-card"}].concat(kids)));
  };
  const avisoFila=mcAvisosDe()&&suelta("aviso","💬",t("av_title"),t("av_kw"),function(){ setAvisoOpen(true); });
  return React.createElement(React.Fragment,null,
    React.createElement("div",{className:"v4-set-profile"},
      React.createElement("div",{className:"v4-set-av"}, avatarIniciales(profileOf(state).fullName, meEmail)),
      React.createElement("div",{style:{minWidth:0,flex:1}},
        React.createElement("div",{style:{fontWeight:800,fontSize:16}}, meEmail?meEmail.split("@")[0]:"Fuvy"),
        React.createElement("div",{style:{fontSize:12.5,color:"var(--muted)",marginTop:2}}, meEmail||t("v4_set_profile_local")),
        // Sin correo la línea de arriba ya dice dónde viven los datos: repetirla aquí la ponía
        // dos veces seguidas (captura del iPad, 4/12/2026).
        (uid||meEmail)?React.createElement("div",{style:{fontSize:12,color:"var(--mint)",marginTop:4,fontWeight:700}}, uid?t("v4_set_profile_sync"):t("v4_set_profile_local")):null
      )
    ),
    /* Buscador con la lupa de trazo de «Tus recibos» y, a su lado, el ojo de los importes, que ocupa
       el sitio del «?» (dueño, 22/12/2026): «Pregúntame» queda solo en Inicio. En una cuenta vacía no
       hay nada que tapar y no sale, salvo que ya estuviera tapado: es la única vuelta atrás. */
    React.createElement("div",{className:"set-search"},
      React.createElement("label",{className:"set-search-box"},
        React.createElement("svg",{className:"set-search-ic",viewBox:"0 0 24 24",width:18,height:18,fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round","aria-hidden":"true"},
          React.createElement("circle",{cx:11,cy:11,r:6.5}),React.createElement("path",{d:"M16 16l4.5 4.5"})),
        React.createElement("input",{className:"set-search-in",placeholder:t("st_search_ph"),"aria-label":t("st_search_ph"),value:q,onChange:function(e){ setQ(e.target.value); }})),
      (DISP.oculto||!mcSinNada(state))&&React.createElement(OjoImportes,{set:set})),
    avisoFila && React.createElement("div",{className:"set-card"},avisoFila),
    avisoOpen && ReactDOM.createPortal(React.createElement(AvisosPanel,{state:state,set:set,showToast:showToast,onClose:function(){ setAvisoOpen(false); }}),document.body),

    /* AJUSTES EN CUATRO GRUPOS (diseño 233, DIS-40, aprobado 15/11). Había siete cabeceras con una
       sola fila que repetía su título («APARIENCIA › Apariencia») y cosas en grupos que no les
       tocaban (la ayuda con IA en «Tu cuenta» junto a cerrar sesión, el informe del mes en
       «Avanzado»). Ahora cada grupo es UNA tarjeta y cada desplegable de siempre es una fila suya.
       Los ids de desplegables y filas no cambian. «Borrar mi cuenta» sigue la última de la suya. */
    seccion(t("v4_set_g_look"),
    grp("general","🎨",t("v4_set_appear"),"idioma language tema theme color temática temporada mundial halloween navidad verano invierno pascua otoño otono primavera cyberpunk neon apariencia look",null,
      React.createElement("div",{className:"v4-theme-row","aria-label":t("theme")},
        THEMES.map(function(th){
          return React.createElement("button",{key:th[0],type:"button",title:t("th_"+th[0]),"aria-label":t("th_"+th[0]),"aria-pressed":curTheme===th[0],"data-theme-id":th[0],
            className:"v4-theme-sw"+(curTheme===th[0]?" on":""),
            style:{background:th[2]},
            onClick:function(){ applyTheme(th[0]); setS({theme:th[0]}); }});
        })
      ),
      // Temáticas de temporada (Mundial/Halloween/Navidad…): color de acento + animación ambiental.
      row("season","🎉",t("st_theme_season"),t("th_"+(curSeason==="none"?"none":curSeason)),function(){ toggleExp("season"); }),
      expand==="season" && React.createElement("div",{className:"set-exp"},
        React.createElement("div",{style:{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}},
          SEASONS.map(function(se){
            return React.createElement("button",{key:se[0],onClick:function(){ applySeason(se[0]); setS({season:se[0]}); },style:segBtn(curSeason===se[0])}, se[1]+" "+t("th_"+se[0]));
          })),
        React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.5,margin:"8px 2px 0"}}, t("st_theme_season_hint"))),
      row("lang","🌐",t("language"),(LANGS.find(function(L){return L[0]===curLang;})||LANGS[0])[1],function(){ toggleExp("lang"); }),
      expand==="lang" && React.createElement("div",{className:"set-exp"},
        React.createElement("div",{style:{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}},
          LANGS.map(function(L){
            return React.createElement("button",{key:L[0],onClick:function(){
              var lg=L[0];
              var request=++langRequest.current;
              // en/ca pueden no estar en el bundle: carga el JSON antes de cambiar CURLANG
              // para no pintar un frame a medias en español (A/B idiomas, 4.19.103).
              var go=function(){ if(request!==langRequest.current) return; CURLANG=lg; setS({lang:lg}); };
              if(typeof ensureLangPack==="function") ensureLangPack(lg).then(go, go); else go();
            },style:segBtn(curLang===L[0])}, L[1]);
          })))
    ),
    grp("a11y","♿",t("v4_set_a11y"),"accesibilidad letra grande tamaño texto contraste animaciones reduce motion accessibility",t("ts_"+curTextSize),
      // Sin subtítulos: el nombre ya lo dice (auditoría 237, P1-7), tampoco bajo el tamaño de letra; el
      // bloque de los botones de letra se vigila en beta-sources hasta su cierre (reanclado en la 240).
      React.createElement("div",{style:{padding:"6px 14px 4px"}},
        React.createElement("div",{style:{fontSize:13,fontWeight:700,marginBottom:6}}, t("st_textsize")),
        React.createElement("div",{style:{display:"flex",gap:8,flexWrap:"wrap"}},
          [["small","ts_small"],["normal","ts_normal"],["big","ts_big"],["huge","ts_huge"]].map(function(ts){
            return React.createElement("button",{key:ts[0],type:"button","data-ts":ts[0],"aria-pressed":curTextSize===ts[0],onClick:function(){ applyTextSize(ts[0]); setS({textSize:ts[0]}); },style:Object.assign({},segBtn(curTextSize===ts[0]),{flex:"1 1 40%"})}, t(ts[1]));
          }))
      ),
      (function(){ const on=!!(state.settings&&state.settings.reduceMotion);
        return row("redmo",on?"🐢":"🎞️",t("st_reduce_motion"),null,function(){ applyReduceMotion(!on); setS({reduceMotion:!on}); }, sw(on)); })(),
      (function(){ const on=!!(state.settings&&state.settings.hiContrast);
        return row("hicon",on?"🌗":"🌓",t("st_contrast"),null,function(){ applyContrast(!on); setS({hiContrast:!on}); }, sw(on)); })()
    )),
    seccion(t("v4_set_g_money"),
    // Dinero: moneda de visualización (ahora SÍ convierte) + comparativa + cómo se ve el total
    // de gastos. Presupuesto y bancos de gasto diario viven en Resumen / Cartera (2026-08-05).
    // La moneda se ve en la cabecera solo con el grupo plegado: abierto, la fila de dentro ya la dice
    // y salía «€ Euro» dos veces seguidas (auditoría 237, P2-11).
    grp("money","💱",t("v4_set_money"),"moneda divisa currency euro dolar lira try conversor convertir comparar dinero plan recibos bills rebuts presupuesto nòmina nómina salario cobro ciclo payday budget",
      (isOpen("money")||normQ(q).trim())?null:t("cur_"+curCur.toLowerCase()),
      row("cur","💱",t("currency"),t("cur_"+curCur.toLowerCase()),function(){ toggleExp("cur"); }),
      expand==="cur" && React.createElement("div",{className:"set-exp"},
        React.createElement("div",{style:{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}},
          CUR_LIST.map(function(c){
            return React.createElement("button",{key:c,onClick:function(){
              // Sin tipo la app se quedaba en € en silencio. Pedimos FX y aplicamos con los
              // rates DEVUELTOS (no solo con state): el set() de refreshFx puede ir un tick
              // detrás y applyCur(s) vería todavía el estado viejo.
              const applyCur=function(s, rates){
                const tbl=rates?Object.assign({},fxTableOf(s),rates):fxTableOf(s);
                const r=c==="EUR"?1:tbl[c];
                if(c!=="EUR"&&!(r>0)) return null;
                const patch={settings:Object.assign({},s.settings,{currency:c})};
                if(rates){
                  patch.fxRates=Object.assign({},fxTableOf(s),rates);
                  if(rates.USD>0) patch.fx=+(rates.USD.toFixed(4));
                }
                return Object.assign({},s,patch);
              };
              if(applyCur(state)){
                set(function(s){ return applyCur(s)||s; });
                showToast(t("cur_"+c.toLowerCase()));
                return;
              }
              showToast(t("fx_waiting"));
              Promise.resolve(refreshFx&&refreshFx()).then(function(rates){
                set(function(s){
                  const next=applyCur(s, rates);
                  if(!next){ showToast(t("fx_no_rate")); return s; }
                  showToast(t("cur_"+c.toLowerCase()));
                  return next;
                });
              });
            },style:Object.assign({},segBtn(curCur===c),{flex:"1 1 44%"})}, t("cur_"+c.toLowerCase()));
          })),
        React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.5,margin:"8px 2px 0"}}, t("currency_hint"))),
      // Conversor: pantalla propia (CurConverterPanel) — ya NO es un acordeón aquí dentro.
      // Con 16 monedas (×2 listas, origen y destino) Ajustes se hacía interminable en el móvil
      // (feedback 2026-08-05). La fila solo abre la pantalla; el buscador vive allí.
      row("curcmp","🔁",t("st_cur_convert"),null,function(){ setConvOpen(true); }),
      (function(){
        const gm=(state.settings&&state.settings.gTotalMode)||"split";
        return React.createElement(React.Fragment,null,
          row("gview","🧮",t("st_gview"),t(gm==="net"?"st_gview_net":"st_gview_split"),function(){ toggleExp("gview"); }),
          expand==="gview" && React.createElement("div",{className:"set-exp"},
            [["split","st_gview_split","st_gview_split_d"],["net","st_gview_net","st_gview_net_d"]].map(function(op){
              return React.createElement("div",{key:op[0],style:{marginTop:8}},
                React.createElement("button",{onClick:function(){ setS({gTotalMode:op[0]}); },style:segBtn(gm===op[0])}, (gm===op[0]?"✓ ":"")+t(op[1])),
                React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.5,margin:"5px 2px 0"}}, t(op[2]))
              );
            })
          )
        );
      })(),
      // Su mes de gasto puede empezar con el cobro real, no con el día 1. La elección queda
      // en su perfil y se puede deshacer sin tocar los movimientos (feedback pareja 28/9).
      // Solo el interruptor: «Mi ciclo» al lado y el párrafo de debajo partían la etiqueta en tres
      // renglones y repetían lo que ya dice el interruptor (auditoría 237, P1-4).
      row("budgetcycle","📅",t("st_budget_cycle"),null,function(){
        setS({budgetCycle:!(state.settings&&state.settings.budgetCycle)});
      },sw(!!(state.settings&&state.settings.budgetCycle))),
      // «Cambiar mis recibos» salió de Ajustes (14/10/2026: se gestionan desde Plan › Recibos › Gestionar).
      // Solo se queda en modo sencillo, donde Plan no enseña «Gestionar» (NO-GO §5bis.2) y esta era la
      // ÚNICA puerta. Plan/Dinero: flag pendiente + click Plan + evento (sin setTimeout; cold start idle).
      simOn && row("bills","📋",t("v4s_change_bills"),null,function(){
        try{ window.__mcOpenBillsPending=true; }catch(e){}
        if(typeof onClose==="function") onClose();
        var ptab=document.querySelector('.botnav-tab[data-tour="plan"]');
        if(ptab) ptab.click();
        try{ window.dispatchEvent(new CustomEvent("mc-open-bills")); }catch(e){}
      })
    ),
    cloud.enabled() && (function(){
      const links=bankLinks;
      // Issues de la última sync también cuentan: si no, el resumen decía «3 conectados» con
      // uno caído en Cartera (rechazo 4.12.0.18). TR desconectado (tuvo teléfono, no conectado)
      // entra en nDead por su propio camino — no es Open Banking.
      const issueAsp={};
      (state.bankIssues||[]).forEach(function(is){ if(is&&is.aspsp) issueAsp[String(is.aspsp).toLowerCase()]=1; });
      // ⚠ En el banco de pruebas NO cuentes el TR nativo del móvil (11/9). La sesión de TR vive
      // en el aparato (plugin + mc_tr_phone), fuera de la cartera de pruebas. Con modo vacío
      // bankLinks ya viene cortado, pero trConn seguía sumando +1 → «1 conectado» con Mis bancos
      // vacío. En producción se sigue contando (feedback 2026-07-10).
      const enPruebas=typeof mcSandbox==="function" && mcSandbox();
      const nActive=(links||[]).filter(function(r){
        if(r.status!=='active') return false;
        return !issueAsp[String(r.aspsp_name||"").toLowerCase()];
      }).length + (!enPruebas && trConn?1:0);
      const nDeadDb=(links||[]).filter(function(r){ return r.status==='expired'||r.status==='error'||issueAsp[String(r.aspsp_name||"").toLowerCase()]; }).length;
      const trDead=!enPruebas && trKnown&&trExpired;
      const nDead=nDeadDb + (trDead?1:0);
      // Plural de verdad y sin «⚠ … — reconéctalo»: con letra Enorme el resumen ocupaba tres
      // renglones (filtro de diseño 19/11, textos mínimos).
      const nC=function(n){ return n===1?t("bp_summary_n_one"):tf("bp_summary_n",{n:n}); };
      const nX=function(n){ return n===1?t("bp_summary_exp_one"):tf("bp_summary_exp",{n:n}); };
      let summary = links===null ? "…"
        : nActive>0 ? (nC(nActive) + (nDead?" · "+nX(nDead):""))
        : nDead>0 ? nX(nDead)
        : ((links||[]).some(function(r){return r.status==='pending';}) ? t("bank_pending") : t("bp_summary_none"));
      if(trDead && summary.indexOf("Trade Republic")<0) summary += (summary&&summary!=="…"?" · ":"") + t("bp_summary_tr_dead");
      /* La entrada vuelve a ser la de siempre: el grupo «Bancos» con «Gestionar mis bancos» dentro
         (petición suya del 19/11, «dejarlo como antes»). De la R2 se queda cómo entra y sale la
         pantalla —deslizando y montada por App—, así que la fila no la abre aquí: se lo pide a App.
         `data-bank-grp` es a quien resalta App al volver con algo hecho: la cabecera del grupo, que
         es la que enseña el resumen y se ve también con el grupo plegado. */
      const g=grp("banks","🏦",t("bank_section"),"banco bancos bank conectar caixabank revolut sabadell trade republic myinvestor broker open banking sincronizar",summary,
        React.cloneElement(row("bankmanage","🏦",t("bp_manage"),null,function(){
          try{ window.dispatchEvent(new CustomEvent("mc-open-banks",{detail:{focus:null,origin:"settings"}})); }catch(e){}
        }),{"data-bank-manage":""})
      );
      return g && React.cloneElement(g,{"data-bank-grp":""});
    })(),
    /* ATAJO DE IPHONE (aely-ios, 03/12). En Android el lector nativo recibe la URL de `ingest` sin
       que nadie la vea; en la PWA no hay puente y la URL no salía en ningún sitio, así que en un
       iPhone era imposible montar el Atajo que apunta las compras de Apple Pay (docs/ios/ATAJOS.md).
       Misma clave y misma URL que usa Android (`mcIngestUrl`): se reutiliza la de su tabla y solo
       si no hay ninguna se crea. La URL lleva la clave: va al portapapeles, nunca a pantalla. */
    /* Y solo en iPhone/iPad: en el Chrome de Android también falta el puente y salía «Atajo de iPhone»
       a quien no tiene iPhone (08/12, app vacía). En la app de Android no sale porque hay plugin. */
    (ios||(!natPlugin()&&mcIsIOS())) && cloud.enabled() && uid && grp("iosshortcut","📲",t("st_ios_shortcut"),"atajo iphone ios shortcut apple pay wallet ingest url apuntar compras",null,
      React.cloneElement(row("iosurl","🔗",t("st_ios_copy_url"),null,function(){
        const urlP=cloud.getIngestToken().then(function(enNube){
          const tok=enNube||mcRandomToken();
          if(!tok) throw new Error(t("st_tring_nornd"));
          return Promise.resolve(enNube?null:cloud.setIngestToken(tok)).then(function(){ return mcIngestUrl(tok); });
        });
        const aviso=function(m){ showToast(m===t("hv_copied")?t("st_ios_copied"):m); };
        const aMano=function(){ urlP.then(function(u){ copiarTexto(u,aviso); }).catch(function(e){ showToast(errTxt(e)); }); };
        // Safari solo deja escribir en el portapapeles dentro del toque: tras esperar a la nube,
        // `writeText` falla. Con un ClipboardItem que recibe la PROMESA el permiso se pide ya.
        if(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write){
          try{
            navigator.clipboard.write([new ClipboardItem({"text/plain":urlP.then(function(u){ return new Blob([u],{type:"text/plain"}); })})])
              .then(function(){ showToast(t("st_ios_copied")); },aMano);
            return;
          }catch(e){}
        }
        aMano();
      }),{"data-ios":"url"}),
      React.createElement("div",{className:"hint",style:{padding:"0 14px 12px"}},t("st_ios_hint"))
    ),
    (function(){
      const nat=natPlugin();
      if(!nat || (!nat.setNotifPrefs && !nat.notifAccess)) return null;
      const on=!(state.settings&&state.settings.trNotifyConfirm===false);
      const bankSyncOn=!!(state.settings&&state.settings.bankSyncOnNotif===true);
      const ingOn=!!(state.settings&&state.settings.trIngest);
      const toggleIng=function(){
        if(!ingOn){
          try{ if(nat.ensureNotifPerm) nat.ensureNotifPerm().catch(function(){}); }catch(e){}
          // El token ya no se guarda en `settings` (SEG-08): se reutiliza el de su tabla, o el que
          // dejó ahí una versión anterior, y solo si no hay ninguno se crea uno.
          const viejo=(state.settings&&state.settings.ingestToken)||"";
          cloud.getIngestToken().then(function(enNube){
            const tok=enNube||viejo||mcRandomToken();
            if(!tok){ showToast(t("st_tring_nornd")); return; }
            return Promise.resolve(enNube?null:cloud.setIngestToken(tok)).then(function(){
              try{ if(nat.setIngestUrl) return nat.setIngestUrl({url:mcIngestUrl(tok)}); }catch(e){}
            }).then(function(){
              set(function(s){ const st=Object.assign({},s.settings,{trIngest:true}); delete st.ingestToken; return Object.assign({},s,{settings:st}); });
              showToast(t("st_tring_on"));
            });
          }).catch(function(e){ showToast(errTxt(e)); });
        } else {
          try{ if(nat.setIngestUrl) nat.setIngestUrl({url:""}).catch(function(){}); }catch(e){}
          cloud.clearIngestToken();
          setS({trIngest:false}); showToast(t("st_tring_off"));
        }
      };
      /* NOTIFICACIONES, rehecha el 16/11 («hiper cutre», suyo): eran cuatro interruptores iguales con
         un párrafo debajo de cada uno y el permiso, que es lo que decide si algo funciona, en una caja
         roja FUERA del grupo, entre secciones. Ahora el permiso es la primera fila y se ve sin abrir
         (valor del grupo); debajo, lo que se lee y lo que te avisa, una línea por fila como mucho.
         Mismas claves de ajustes y mismas llamadas nativas que antes. */
      const permiso=notifOk==null?null:React.createElement("span",{className:"nt-st"+(notifOk?" ok":" ko")},t(notifOk?"nt_on":"nt_off"));
      const abrirAcceso=function(){ pedirAccesoNotis(nat); };   // aviso + «Aceptar» antes de Android (col.1 #8)
      // Logos de los bancos que se sincronizan al llegar su aviso: los conectados por Open Banking.
      const bancos=[];
      (bankLinks||[]).forEach(function(l){
        const e=typeof entFromAspsp==="function"?entFromAspsp(l&&l.aspsp_name):null;
        if(e && bancos.indexOf(e)<0) bancos.push(e);
      });
      const logos=function(ents){
        return React.createElement("span",{className:"nt-logos"}, ents.slice(0,4).map(function(e){ return React.createElement(Mono,{key:e,ent:e,size:16}); }));
      };
      // Fila con una línea de apoyo bajo el título (sin párrafos: una línea útil o nada).
      const fila=function(k,icon,label,sub,onClick,right){
        return React.createElement("button",{key:k,type:"button",className:"set-row nt-row","data-nt":k,onClick:onClick},
          React.createElement("span",{className:"sr-ic"},setIco(k,icon)),
          React.createElement("span",{className:"sr-tx"},
            React.createElement("span",{className:"sr-lb"},label),
            sub && React.createElement("span",{className:"sr-sub"},sub)),
          right);
      };
      return grp("notifs","🔔",t("st_notifs"),"notificaciones notifications permiso acceso apunte automatico gastos trade republic google wallet avisos banco sync caixabank sabadell",permiso,
        nat.notifAccess && fila("access","📲",t("nt_access"),null,abrirAcceso,
          // El estado ya lo dice la cabecera del grupo; aquí, sin permiso, lo que toca: activarlo.
          React.createElement(React.Fragment,null,
            notifOk===false?React.createElement("span",{className:"nt-fix"},t("nt_fix")):permiso,
            React.createElement("span",{className:"sr-chev"},"›"))),
        notifOk===false && row("narestr","❔",t("nt_restricted_q"),null,function(){ toggleExp("narestr"); }),
        notifOk===false && expand==="narestr" && React.createElement("div",{className:"set-exp hint"}, t("na_restricted")),
        React.createElement("div",{className:"sc-title"},t("nt_sec_read")),
        fila("tring",React.createElement(Mono,{ent:"trade_republic",size:24}),t("st_tring"),t("st_tring_hint"),toggleIng,sw(ingOn)),
        nat.setNotifPrefs && fila("banksync","🏦",t("st_banksync_notif"),
          React.createElement(React.Fragment,null,bancos.length?logos(bancos):null,t("st_banksync_notif_hint")),function(){ setS({bankSyncOnNotif:!bankSyncOn}); },sw(bankSyncOn)),
        nat.setNotifPrefs && React.createElement("div",{className:"sc-title"},t("nt_sec_tell")),
        nat.setNotifPrefs && fila("trnotif","🔔",t("st_trnotif"),t("st_trnotif_hint"),function(){ setS({trNotifyConfirm:!on}); },sw(on))
      );
    })(),
    !ios &&
    natPlugin() && grp("widget","💳",t("st_widget_bank"),"widget banco bank cuenta tarjeta puedes gastar",null,
      React.createElement("select",{className:"af-in","aria-label":t("st_widget_bank"),value:widgetBankAccounts(state).some(function(a){ return a.ent===(state.settings||{}).widgetBank; })?(state.settings||{}).widgetBank:"",onChange:function(e){ setS({widgetBank:e.target.value}); }},
        [""].concat(Array.from(new Set(widgetBankAccounts(state).map(function(a){ return a.ent; })))).map(function(e){ return React.createElement("option",{key:e,value:e},e?entOf(e).label:t("st_widget_auto")); })
      ),
      React.createElement("div",{className:"hint",style:{padding:12}},t("st_widget_bank_hint"))
    ),
    grp("easy","🍃",t("v4_set_easy"),"modo sencillo simple mode tutorial tutoriales tutorials tour empezar fácil easy start",null,
      row("simple","🍃",t("st_simple_lbl"),null,function(){
        const sim=!simOn;
        setS({simpleMode:sim});
      }, sw(simOn)),
      React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",padding:"0 14px 10px"}}, t("st_mode_hint")),
      onTutoriales && row("tutoriales","🐿️",t("tt_tit"),null,onTutoriales)
    )),
    // (Hogar y gastos compartidos se movió FUERA de Ajustes 2026-07-18: es una funcionalidad de
    //  la app, no un ajuste. Ahora se abre desde Cartera → «Hogar y gastos compartidos».)
    seccion(t("v4_set_g_data"),
    /* IMPORTACIONES, todas juntas (2026-08-04). Desde tanda 4 el histórico vive SOLO aquí: se
       quitó el botón duplicado de «Mis bancos» (plan puertas + K). */
    grp("import","📥",t("st_imports"),"importar import excel hoja csv gastos historico banco extracto",null,
      row("imphoja","📗",t("ih_title"),null,function(){ setHojaOpen(true); }),
      row("imphist","🏦",t("bp_hist_btn"),null,function(){ setHistOpen(true); })
    ),
    /* COPIA DE SEGURIDAD: solo la automática. El exportar/importar JSON a mano se retiró
       (2026-08-04, petición suya: «quítame lo de importar y exportar datos dado que ya hay el
       automático») — la copia diaria se guarda sola en la nube y se restaura desde aquí, así que el
       fichero manual era una vía paralela que además podía sobrescribir el estado entero de golpe. */
    cloud.enabled() && uid && grp("backup","🗄️",t("backup"),"copia seguridad backup restaurar automatica",null,
      row("autoback","🕐",t("bk_auto_title"),null,function(){ setAutoBackOpen(true); })
    ),
    grp("userdata","📤",t(ios?"ios_export":"st_export_data"),"exportar descargar datos portabilidad gdpr json rgpd copia fichero",null,
      row("exportdata","📤",t(ios?"ios_export":"st_export_data_row"),null,function(){
        askConfirm({title:t(ios?"ios_export":"st_export_data"),sub:t(ios?"st_export_data_hint":"st_export_data_confirm"),ok:t(ios?"rp_share":"st_export_data_ok"),cancel:t("au_close")})
          .then(function(ok){
            if(!ok) return;
            try{
              const pack=mcBuildUserExport();
              const data=JSON.stringify(pack,null,2);
              const fname="aely-datos-"+new Date().toISOString().slice(0,10)+".json";
              mcDownloadJsonFile(data,fname,showToast);
              try{ cloud.enabled()&&cloud.logUso("export_backup"); }catch(e){}
            }catch(e){ showToast(errTxt(e)); }
          });
      }),
      React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.45,padding:"0 14px 12px"}}, t("st_export_data_hint"))
    ),
      // Era lo único de «Avanzado»: es un resumen de tus datos, no una opción avanzada.
      totals && suelta("report","📸",t("rp_btn").replace(/^[^ ]+ /,""),"informe report mes month resumen",function(){ shareMonthReport(vista, totals, showToast); }),
    grp("news","✨",t("st_news"),"novedades news version sugerencias feedback historial whatsnew","v"+CONFIG.APP_VERSION,
      row("news","✨",t("st_news_row"),null,function(){ setNewsOpen(true); }),
      row("fb","💬",t("st_feedback"),null,function(){ setFbOpen(true); })
    ),
    !ios &&
    natPlugin() && grp("updates","⬇️",t("st_updates"),"actualizar update version apk buscar widget",
      apkVer ? tf("st_ver_both",{w:CONFIG.APP_VERSION,a:apkVer}) : tf("st_ver_web",{v:CONFIG.APP_VERSION}),
      row("upd","⬇️",t("st_update"),
        apkVer ? tf("st_ver_both",{w:CONFIG.APP_VERSION,a:apkVer}) : ("v"+CONFIG.APP_VERSION),
        checkUpdates),
      React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.45,padding:"0 14px 12px"}}, t("st_widget_hint"))
    )),
    newsOpen && React.createElement(WhatsNew,{onClose:function(){ setNewsOpen(false); },showToast:showToast,set:set,state:state}),
    fbOpen && ReactDOM.createPortal(React.createElement(FeedbackPanel,{state:state,set:set,showToast:showToast,onClose:function(){ setFbOpen(false); }}), document.body),
    seccion(t("v4_set_g_account"),
    // Sin sesión esta sección no enseñaba nada y Ajustes no tenía por dónde entrar: el login solo
    // se abría desde la bienvenida, y quien la pasó sin cuenta se quedaba atrapado (iPad, 08/12:
    // «en ajustes no hay manera de conectar lo de las cuentas»). App abre AuthPanel encima.
    cloud.enabled() && !uid && suelta("signin","🔑",t("au_signin"),"entrar iniciar sesion login sign in cuenta correo email",function(){
      try{ window.dispatchEvent(new CustomEvent("mc-open-auth")); }catch(e){}
    }),
    cloud.enabled() && uid && suelta("datosshare","👥",t("cd_title"),"compartir cartera share wallet compartida pareja padres invitar codigo unirse",function(){ setCdOpen(true); }),
    cloud.enabled() && uid && grp("account","👤",t("st_account"),"cuenta privacidad borrar delete privacy huella biometria fingerprint cerrar sesion logout salir",null,
      meEmail && React.createElement("div",{style:{padding:"0 16px 10px",fontSize:12.5,color:"var(--muted)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}, meEmail),
      // Huella y cerrar sesión volvieron aquí (2026-07-18): con el rediseño solo existían
      // dentro del AuthPanel, al que ya no se llegaba estando logueado.
      bio.supported()
        ? row("biolock","◎",bioOn?t(ios?"ios_au_bio_off":"au_bio_off"):t(ios?"ios_au_bio_on":"au_bio_on"),null,toggleBio, sw(bioOn))
        : React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.45,padding:"0 14px 10px"}}, t("au_nobio")),
      row("helpai","✨",t("help_remote_setting"),null,function(){
        var enabled=!!(state.settings&&state.settings.helpAiOk);
        if(enabled){ setS({helpAiOk:false,helpAiAsked:true}); return; }
        askConfirm({title:t("help_consent_title"),sub:t("help_consent_body"),ok:t("help_consent_yes"),cancel:t("help_consent_no")})
          .then(function(ok){ setS({helpAiOk:!!ok,helpAiAsked:true}); });
      },sw(!!(state.settings&&state.settings.helpAiOk))),
      React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.45,padding:"0 14px 10px"}},t("help_remote_setting_hint")),
      // Oponerse a la telemetría sin escribir a nadie (#826 fila 19): apagarla no pregunta nada,
      // porque quitar un envío nunca puede salir mal.
      row("telemetria","📈",t("st_telemetry"),null,function(){
        const on=!telOn;
        try{ if(on) localStorage.removeItem("aely_telemetria_off"); else localStorage.setItem("aely_telemetria_off","1"); }catch(e){}
        setTelOn(on);
      },sw(telOn)),
      React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.45,padding:"0 14px 10px"}},t("st_telemetry_hint")),
      row("priv","🛡️",t("st_privacy"),null,function(){ setPrivOpen(true); }),
      row("signout","🚪",t("au_signout"),null,doSignOut),
      row("delacc","🗑️",t("st_delete_acc"),null,function(){
        askConfirm({ title:t("st_delete_acc"), sub:t("st_delete_acc_sub"), ok:t("st_delete_acc_ok"), danger:true })
          .then(function(ok){
            if(!ok) return;
            askText({ title:t("st_delete_acc_pwd"), sub:t("st_delete_acc_pwd_sub"), ph:"••••••••", ok:t("st_delete_acc_ok"), secret:true })
              .then(function(pwd){
                if(pwd==null) return;
                const borrada=uid;
                cloud.deleteAccount(String(pwd)).then(function(){
                  mcOlvidaCuenta(borrada);
                  showToast(t("st_delete_acc_done"));
                  onClose();
                }).catch(function(e){ showToast(e&&e.message==="titular_con_miembros"?t("st_delete_acc_members"):errTxt(e)); });
              });
          });
      })
    )),
    // Admin al FINAL (fuera del flujo diario). Sentry de prueba quitado: no aporta en móvil.
    // Sin traducir a propósito: es la consola privada del dueño, como «Actividad».
    isAdmin && React.createElement(React.Fragment,null,
      React.createElement("div",{className:"v4-set-sec"}, "Dev"),
      React.createElement("div",{className:"set-card",style:{borderColor:"var(--blue)"}},
        React.createElement("div",{className:"sc-title"},"👁 Actividad"),
        row("act","📡","Quién usa la app y sus errores",events?String(events.length):null,function(){ setActOpen(true); if(events===null) loadEvents(); })
      ),
      /* ── ENTORNO DE PRUEBAS (petición 2026-07-24) ──────────────────────────────────────────
         Dos cosas distintas, a propósito:
           · Canal beta  → QUÉ versión recibe ESTE móvil. En beta te llegan las versiones antes de
             publicarlas en Pages, así puedes probarlas antes de que le lleguen a tu padre y a tu
             pareja (ellos siguen en estable, que sale de `main` y no se toca).
           · Banco de pruebas → CON QUÉ DATOS trabajas. Copia de tu cartera en otra clave local y
             cero escrituras en la nube: rompe lo que quieras, no sale de este móvil.
         Solo lo ve el dueño (profiles.is_admin), que es lo que pedía: «solamente para mí». */
      React.createElement("div",{className:"set-card",style:{borderColor:"var(--blue)"}},
        React.createElement("div",{className:"sc-title"},"🧪 Pruebas"),
        (function(){
          const canal=typeof mcOtaApagado!=="function"||!mcOtaApagado();
          const beta=canal && (typeof mcChannel==="function") && mcChannel()==="beta";
          return React.createElement(React.Fragment,null,
            canal && row("chan", beta?"🚧":"📦", beta?"Canal: BETA (pruebas)":"Canal: estable", null, function(){
              askConfirm({
                title: beta?"¿Volver al canal estable?":"¿Pasar este móvil al canal beta?",
                sub: beta
                  ? "Dejarás de recibir las versiones de prueba. La próxima actualización será la publicada para todos."
                  : "Solo ESTE móvil recibirá las versiones de prueba (bundle.zip / apk.json de la release «beta»). Tu padre y tu pareja se quedan en la estable. Si aún no hay ninguna beta publicada, se sigue actualizando con la estable.",
                ok: beta?"Volver a estable":"Activar beta",
              }).then(function(yes){
                if(!yes) return;
                mcSetChannel(beta?"stable":"beta");
                showToast(beta?"📦 Canal estable":"🚧 Canal beta activado");
                setS({});   // repinta Ajustes para que la fila refleje el canal nuevo
                // Y se instala YA lo que toque en el canal nuevo, arriba o abajo: apagar la beta
                // tiene que devolver el móvil a lo que usa el resto (feedback 2026-07-26).
                if(window._mcApplyChannelBundle) window._mcApplyChannelBundle({showToast:showToast});
              });
            }, sw(beta)),
            canal && React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.45,padding:"0 14px 10px"}},
              // El canal SOLO manda en la app Android: en el navegador la versión la sirve Pages
              // (= main = producción) y el OTA de Capgo ni existe. Decirlo aquí evita quedarse
              // esperando una beta que no puede llegar (confusión real del 2026-07-24).
              (typeof _mcNative!=="undefined" && !_mcNative)
                ? "⚠ Estás en el navegador: aquí el canal no hace nada, la beta solo llega a la app Android."
                : (beta?"Este móvil recibe las versiones antes que nadie.":"Este móvil recibe lo mismo que el resto de la familia.")),
            // «Code review» pero probando la app: la checklist sale de las notas de esta versión.
            // Solo tiene sentido estando en beta — en estable no hay nada que aprobar.
            beta && (function(){
              const missing=window._mcProdDeliveryChecked===false;
              const pack=missing?{tandas:[],items:[]}:betaChecklist(CONFIG.APP_VERSION, prodVer, window._mcProdApk);
              const c=betaMarksCount(pack);
              // Con la versión ya subida a producción la fila deja de cantar «3/8» — ese contador
              // se leía como trabajo pendiente cada vez que abría Ajustes, y no lo era (2026-07-28).
              if(!missing&&!pack.tandas.length) return null;
              return row("betarev","🔍","Revisar esta beta", missing?"—":c.tot?(c.n+"/"+c.tot):null, function(){ betaMarcarAbierto(); setBetaOpen(true); });
            })(),
            (function(){
              // La bandera CRUDA: Ajustes pinta el estado que tendrá la PRÓXIMA sesión, que es lo
              // que el interruptor cambia. El resto de la app usa mcSandbox() (fijado al arrancar).
              const sandbox=(typeof mcSandboxFlag==="function") && mcSandboxFlag();
              return React.createElement(React.Fragment,null,
                row("sbx", sandbox?"🧪":"🏦", sandbox?"Banco de pruebas: DENTRO":"Banco de pruebas", null, function(){
                  if(sandbox){
                    askConfirm({ title:"¿Salir del banco de pruebas?", sub:"Vuelves a tu cartera real. La de pruebas se queda guardada por si quieres seguir otro día.", ok:"Salir a mi cartera real", terminal:true })
                      .then(function(yes){ if(!yes) return; mcExitSandbox(); mcSandboxReload(); });
                  }else{
                    askConfirm({ title:"¿Entrar al banco de pruebas?", sub:"Se copia tu cartera actual a un espacio aparte. Dentro NO se escribe nada en la nube: puedes trastear a gusto y tu cartera real (y la de tu padre y tu pareja) no se entera.", ok:"Entrar a probar", terminal:true })
                      .then(function(yes){ if(!yes) return; mcEnterSandbox(state); mcSandboxReload(); });
                  }
                }, sw(sandbox)),
                // MODO INICIAL: la app como recien instalada, dentro del banco de pruebas. Sin esto
                // no habia manera de mirar las pantallas vacias sin vaciarse la cartera de verdad.
                !sandbox && row("sbx0","🌱","Probar con la app vacía",null,function(){
                  askConfirm({ title:"¿Ver la app como recién instalada?", sub:"Entras al banco de pruebas con una cartera VACÍA y el onboarding de la primera vez. Tu cartera real no se toca y sigue esperándote al salir.", ok:"Entrar vacío", terminal:true })
                    .then(function(yes){ if(!yes) return; mcSeedSandboxVacio(); mcEnterSandbox(); mcRecargarSinVolcar(); });
                }),
                sandbox && row("sbx0d","🌱","Vaciar la cartera de pruebas",null,function(){
                  askConfirm({ title:"¿Dejarla como recién instalada?", sub:"La cartera de pruebas se queda vacía y vuelve el onboarding. Tu cartera real no se toca.", ok:"Vaciar", danger:true, terminal:true })
                    .then(function(yes){ if(!yes) return; mcSeedSandboxVacio(); mcRecargarSinVolcar(); });
                }),
                sandbox && row("sbxr","♻️","Volver a copiar mi cartera real",null,function(){
                  askConfirm({ title:"¿Empezar las pruebas de cero?", sub:"Se tira la cartera de pruebas actual y se copia otra vez la real. Tu cartera real no se toca.", ok:"Copiar de nuevo", danger:true, terminal:true })
                    .then(function(yes){ if(!yes) return; mcExitSandbox(); mcResetSandbox(); mcRecargarSinVolcar(); });
                }),
                React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.45,padding:"0 14px 10px"}},
                  sandbox?"Estás en datos de prueba. Nada de lo que hagas aquí sale de este móvil.":"Copia tu cartera a un espacio aparte para probar sin miedo.")
              );
            })()
          );
        })()
      )
    ),
    !ios && betaOpen && ReactDOM.createPortal(React.createElement(BetaReviewPanel,{showToast:showToast,onClose:function(){ setBetaOpen(false); }}), document.body),
    hojaOpen && ReactDOM.createPortal(React.createElement(SheetImport,{state:state,set:set,showToast:showToast,goGastos:goGastos,onClose:function(){ setHojaOpen(false); }}), document.body),
    // Allow-list = bancos OB conectados (misma regla que antes desde Mis bancos).
    // La pantalla va aparte (src/lazy/import-banco.js, recorte-312): la puerta la pide al abrirla.
    histOpen && ReactDOM.createPortal(React.createElement(PuertaTrozo,{src:"import-banco.js",comp:"BankHistoryImport",p:{
      state:state,set:set,showToast:showToast,onClose:function(){ setHistOpen(false); },
      bankLinks:bankLinks,goGastos:goGastos,
      linkEnts:(function(){
        const ents=[];
        (bankLinks||[]).forEach(function(l){
          if(!l) return;
          const e=entFromAspsp(l.aspsp_name||l.aspsp); if(e&&ents.indexOf(e)<0) ents.push(e);
        });
        return ents.length?ents:null;
      })()
    }}), document.body),
    autoBackOpen && ReactDOM.createPortal(React.createElement(AutoBackupsPanel,{state:state,showToast:showToast,uid:uid,onClose:function(){ setAutoBackOpen(false); }}), document.body),
    actOpen && ReactDOM.createPortal(React.createElement(ActivityPanel,{showToast:showToast,events:events,onReload:loadEvents,onClose:function(){ setActOpen(false); }}), document.body),
    privOpen && ReactDOM.createPortal(React.createElement(PrivacyPanel,{showToast:showToast,onClose:function(){ setPrivOpen(false); }}), document.body),
    cdOpen && React.createElement(CompartirDatosSheet,{uid:uid,state:state,showToast:showToast,onClose:function(){ setCdOpen(false); }}),
    convOpen && ReactDOM.createPortal(React.createElement(CurConverterPanel,{state:state,refreshFx:refreshFx,onClose:function(){ setConvOpen(false); }}), document.body),

    (function(){ const nq=normQ(q).trim(); return (nq&&grpMatches===0)?React.createElement("div",{className:"hint",style:{marginTop:14,textAlign:"center"}},t("st_search_none")):null; })(),
    // El canal y las DOS versiones (OTA + APK) se cantan en el pie: si el icono no cambia,
    // aquí se ve al momento si sigues en una APK vieja aunque la web ya esté al día (2026-07-26).
    React.createElement("div",{style:{textAlign:"center",color:"var(--muted-2)",fontSize:"12px",marginTop:"22px"}},
      "Fuvy · "+(apkVer
        ? tf("st_ver_both",{w:CONFIG.APP_VERSION,a:apkVer})
        : ("v"+CONFIG.APP_VERSION))+((!ios&&typeof mcChannel==="function"&&mcChannel()==="beta")?" · 🚧 beta":""))
  );

}
