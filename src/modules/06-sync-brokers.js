/* ============================================================
   SINCRONIZACIÓN MYINVESTOR (beta) — API no oficial.
   ============================================================
   v4.0.12: el LOGIN se hace DESDE EL MÓVIL cuando se puede (CapacitorHttp, petición nativa
   sin CORS) — el reCAPTCHA condicional (SECURITY_001) salta casi siempre desde la IP de
   datacenter de Supabase y casi nunca desde la IP residencial del usuario, que es la misma
   vía que la app oficial. Los tokens resultantes se suben a la Edge (que los VALIDA contra
   la API antes de guardar) y sync/keepalive siguen en la nube como siempre. En web (sin
   nativo) o con APK viejo sin CapacitorHttp se cae a la vía Edge de antes. La contraseña
   NUNCA se guarda en ningún caso. Trae fondos indexados / fondos / acciones. */
function miNativeHttp(){
  try{
    const cap=window.Capacitor;
    if(!(cap&&cap.isNativePlatform&&cap.isNativePlatform())) return null;
    const p=cap.Plugins&&cap.Plugins.CapacitorHttp;
    return (p&&typeof p.request==="function")?p:null;
  }catch(e){ return null; }
}
// --- reCAPTCHA de MyInvestor resuelto EN LA WEBVIEW (intento OTA) -----------------------------
// Cuando MI responde SECURITY_001 (captcha), la app oficial genera un token de reCAPTCHA v3 en la
// web de MyInvestor y lo manda en la cabecera X-Recaptcha-Token. Aquí intentamos lo mismo desde la
// WebView de la app: cargamos el script de Google reCAPTCHA con EL SITE KEY DE MYINVESTOR (que el
// usuario pega — no es accesible de otra forma) y ejecutamos la acción. EXCEPCIÓN consciente a la
// regla de cero-CDN: solo se carga bajo demanda al conectar MI (nunca en el arranque; la app sigue
// funcionando offline para todo lo demás). Puede que MI valide el dominio del token y lo rechace
// (entonces haría falta WebView nativa); esto es el intento barato antes de tocar APK.
function miRecaptchaKey(){ try{ return (localStorage.getItem("_miRcKey")||"").trim(); }catch(e){ return ""; } }
function miLoadRecaptcha(key){
  return new Promise(function(resolve){
    try{
      const gre=window.grecaptcha && (window.grecaptcha.enterprise||window.grecaptcha);
      if(gre && gre.execute){ resolve(gre); return; }
      if(document.getElementById("mi-rc-js")){
        let n=0; const iv=setInterval(function(){
          const g=window.grecaptcha && (window.grecaptcha.enterprise||window.grecaptcha);
          if(g&&g.execute){ clearInterval(iv); resolve(g); } else if(++n>20){ clearInterval(iv); resolve(null); }
        },200);
        return;
      }
      const s=document.createElement("script"); s.id="mi-rc-js"; s.async=true; s.defer=true;
      // enterprise.js cubre las dos variantes (grecaptcha.enterprise); si la clave fuera v3 normal,
      // grecaptcha (sin enterprise) también queda expuesto por este mismo script.
      s.src="https://www.google.com/recaptcha/enterprise.js?render="+encodeURIComponent(key);
      s.onload=function(){
        let n=0; const iv=setInterval(function(){
          const g=window.grecaptcha && (window.grecaptcha.enterprise||window.grecaptcha);
          if(g&&g.execute){ clearInterval(iv); resolve(g); } else if(++n>20){ clearInterval(iv); resolve(null); }
        },200);
      };
      s.onerror=function(){ resolve(null); };
      (document.head||document.documentElement).appendChild(s);
    }catch(e){ resolve(null); }
  });
}
function miSolveCaptcha(action){
  return new Promise(function(resolve){
    const key=miRecaptchaKey(); if(!key){ resolve(null); return; }
    miLoadRecaptcha(key).then(function(gre){
      if(!gre||!gre.execute){ resolve(null); return; }
      try{
        const go=function(){ gre.execute(key,{action:action||"login"}).then(function(tok){ resolve(tok||null); }).catch(function(){ resolve(null); }); };
        if(gre.ready) gre.ready(go); else go();
      }catch(e){ resolve(null); }
    });
  });
}
function miDeviceLogin(http, loginBody, devId, captchaToken){
  // Mismas cabeceras que _shared/myinvestor.ts (la API valida x-device-id y x-myinvestor-app).
  // Origin/Referer aquí SÍ se pueden fijar: la petición sale en nativo, no la limita el navegador.
  const headers={ "Content-Type":"application/json", "Accept":"application/json",
    "Referer":"https://api.myinvestor.es", "Origin":"https://api.myinvestor.es",
    // 3.150.0 (2026-07-18): el captcha salía TAMBIÉN desde el móvil («Captcha required», foto).
    // Subir la versión declarada es la primera palanca documentada: el anti-bot de MI puntúa
    // peor a clientes con versión vieja. Mantener SIEMPRE igual que _shared/myinvestor.ts.
    "x-device-id":devId, "x-myinvestor-app":MI_APP_HDR };
  // Cuando podamos resolver el reCAPTCHA en una WebView nativa, el token viaja en estas cabeceras
  // (mismo contrato que el cliente `finanze`): X-Recaptcha-Token + acción SECURITY_CHECK. Hoy es
  // opcional y casi siempre va vacío — el plumbing queda listo para cuando exista el site key.
  if(captchaToken){ headers["X-Recaptcha-Token"]=captchaToken; headers["X-Recaptcha-Action"]="SECURITY_CHECK"; }
  return Promise.resolve(http.request({
    url:"https://api.myinvestor.es/login/api/v2/auth/token",
    method:"POST",
    headers:headers,
    data:loginBody
  })).then(function(res){ return miParseLogin(res?res.status:0, res?res.data:null); });
}
// Versión que se declara a MI. Mantener SIEMPRE igual que _shared/myinvestor.ts (y la usa también
// el relogin nativo, que la recibe de aquí para poder corregirla por OTA).
const MI_APP_HDR="version=3.150.0,platform=web";
// Respuesta del login de MI → resultado. La comparten el login a mano y el relogin silencioso.
function miParseLogin(st, j){
  st=Number(st)||0;
  if(typeof j==="string"){ try{ j=JSON.parse(j); }catch(e){ j={}; } }
  j=j||{};
  const d=(j.payload&&j.payload.data)||{};
  if(st===202) return { ok:true, otp:true, otpId:d.otpId||null, signatureRequestId:d.signatureRequestId||null };
  if(st===403&&j.status&&j.status.code==="SECURITY_001") return { ok:false, recaptcha:true, error:(j.status.message||"") };
  if(st===200||st===201){
    if(!d.accessToken) return { ok:false, status:st, error:"login sin token" };
    return { ok:true, tokens:{ accessToken:d.accessToken, refreshToken:d.refreshToken||null, refreshExpiresIn:Number(d.refreshExpiresIn||0) } };
  }
  return { ok:false, status:st, error:(j.status&&j.status.message)||d.message||("login HTTP "+st) };
}
/* RELOGIN SILENCIOSO DE MYINVESTOR (pieza 4, 01/12/2026). MI corta la sesión a las 10,0 h del
   login aunque el refresh vaya bien (21 de 24 sesiones medidas): ni el cron ni la IP lo arreglan.
   Si el usuario lo ACEPTA en la tarjeta, usuario y contraseña quedan en el móvil cifrados con el
   Keystore (MiCredsPlugin, nunca en la web ni en el servidor) y la app vuelve a entrar sola:
   antes de las 10 h si está abierta (a las 9 h) o al abrirla si ya caducó. Si MI pide código o
   captcha, o rechaza la clave, NO se reintenta: se avisa una vez y espera a que entre a mano. */
const MI_RELOGIN_AT_MS=9*3600e3;
const MI_RELOGIN_GAP_MS=10*60e3;
/* Recargar la página no para la llamada nativa de un intento cortado (20 s para conectar y 20 para leer,
   MiCredsPlugin): el reintento espera a que se haya muerto, que dos entradas a la vez las castiga el banco. */
const MI_RELOGIN_CUT_MS=45e3;
/* DE QUIÉN ES CADA SESIÓN DE BRÓKER (13/12/2026). La sesión de TR y DEGIRO, la clave de MyInvestor y sus
   marcas viven en el móvil, no en la cuenta: al salir y entrar con OTRA cuenta, la segunda veía el TR de
   la primera «conectado», con su teléfono, y podía bajarse sus posiciones. No se cierra ni se borra nada:
   las marcas se guardan a nombre de su dueño y vuelven con él, y el puente nativo contesta «sin conectar»
   a cualquier otra cuenta (`brkPuente`). `cuenta` = de quién son las marcas sueltas de ahora. */
const BRK_DOC="mc_brk_cuentas";
let brkDocMem=null;   // solo si el móvil no deja guardar: mejor recordarlo hasta cerrar que enseñar lo ajeno
function brkDoc(){
  if(brkDocMem) return brkDocMem;
  try{ const d=JSON.parse(localStorage.getItem(BRK_DOC)||"null"); return d&&d.cuenta&&d.nativo&&d.guardado?d:null; }catch(e){ return null; }
}
function brkDocPon(d){ try{ localStorage.setItem(BRK_DOC,JSON.stringify(d)); brkDocMem=null; }catch(e){ brkDocMem=d; } }
function brkCuenta(){ const d=brkDoc(); return d?d.cuenta:null; }
function brkAjeno(k){ const d=brkDoc(); return !!d&&d.nativo[k]!==d.cuenta; }
function brkNativoDe(k,de){ const d=brkDoc(); if(d){ d.nativo[k]=de; brkDocPon(d); } }
// Saca las marcas sueltas del móvil y las devuelve. El DNI que dejaban versiones viejas (`_miCid`) no se guarda.
function brkMarcasFuera(){
  const r={};
  try{
    Object.keys(localStorage).forEach(function(k){
      if(!/^(mc_tr_phone|_trAuthExpired|_trDeadNotif|_mi[A-Z].*)$/.test(k)) return;
      if(k!=="_miCid") r[k]=localStorage.getItem(k);
      localStorage.removeItem(k);
    });
  }catch(e){}
  return r;
}
/* Entra `me` (la llama `mcApartarSiAjeno`, antes de que la cartera cambie de dueño). `h` = dueño del
   estado que había; `du` = dueño de los datos de `me`. Lo de antes de este arreglo, sin marca, es de `h`:
   si `h` es la cartera compartida de alguien de este móvil, de esa persona. */
function brkEntra(me, h, du){
  if(!me) return;
  let d=brkDoc();
  if(!d){
    let de=me;
    if(h&&h!==me&&h!==du){ const m=mcDatosMapa(); de=m[h]===h?h:(Object.keys(m).find(function(k){ return m[k]===h; })||h); }
    d={cuenta:de,nativo:{tr:de,mi:de,dg:de},guardado:{}};
    if(de===me){ brkDocPon(d); return; }
  }
  if(d.cuenta===me) return;
  const salen=brkMarcasFuera(), vuelven=d.guardado[me]||{};
  if(Object.keys(salen).length) d.guardado[d.cuenta]=salen;
  delete d.guardado[me]; d.cuenta=me; brkDocPon(d);
  Object.keys(vuelven).forEach(function(k){ try{ localStorage.setItem(k,vuelven[k]); }catch(e){} });
  // Lo que ya estuviera pintado (aviso de Cartera, resumen de Ajustes) se relee.
  const dead=brokerSesionDead();
  Object.keys(dead).forEach(function(k){ brokerSignalStatus(k,dead[k]); });
  try{ window.dispatchEvent(new CustomEvent("mc-tr-status")); }catch(e){}
}
// Cuenta borrada: sus marcas se van con ella.
function brkOlvida(de){
  const d=brkDoc(); if(!d||!de) return;
  if(d.cuenta===de) brkMarcasFuera();
  delete d.guardado[de]; brkDocPon(d);
}
// Lo que contesta el puente a quien no es el dueño de la sesión guardada.
const BRK_AJENO={
  tr:{status:{connected:false}, sync:{ok:false,authExpired:true}, logout:{ok:true}, keepaliveLog:{events:[]}},
  mi:{status:{saved:false}, login:{status:0,error:"no_creds"}, clear:{ok:true}},
  dg:{status:{connected:false}, sync:{outcome:"expired"}, logout:{ok:true}, keepaliveLog:{events:[]}}
};
// La llamada que deja en el móvil la sesión (o la clave) de quien está dentro: desde ahí es suya.
const BRK_SUYA={tr:"verify", mi:"save", dg:"login"};
/* El móvil guarda UNA sesión por bróker: si la otra cuenta conecta la suya, sustituye a la anterior. Con
   TR, pedir el login ya suelta las cookies de antes (`dropDeadSession`): hasta que se apruebe no es de
   nadie, para que un cierre a medias no deje la sesión de una a nombre de la otra. */
function brkPuente(k, real){
  if(!real||!brkAjeno(k)) return real;
  const p={}, fijo=BRK_AJENO[k];
  ["status","login","verify","sync","logout","save","clear","keepaliveLog","keepaliveAck"].forEach(function(n){
    if(typeof real[n]!=="function") return;
    p[n]=function(a){
      if(!brkAjeno(k)) return real[n](a);
      if(fijo[n]) return Promise.resolve(Object.assign({},fijo[n]));
      const de=brkCuenta();
      if(k==="tr"&&n==="login") brkNativoDe(k,null);
      return Promise.resolve(real[n](a)).then(function(r){
        if(n===BRK_SUYA[k]&&r&&(r.ok===true||r.outcome==="ok")) brkNativoDe(k,de);
        return r;
      });
    };
  });
  return p;
}
function miCredsBridge(){
  try{ const p=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.MyInvestorCreds; return p&&typeof p.login==="function"?brkPuente("mi",p):null; }catch(e){ return null; }
}
// o: {now, optIn, status:"active"|"expired"|otro, loginAt, block, nextAt, lastTry, retry}
function miReloginPlan(o){
  if(!o||!o.optIn) return "off";
  if(o.block) return "blocked";
  const due=o.status==="expired"||(o.status==="active"&&o.loginAt>0&&o.now-o.loginAt>=MI_RELOGIN_AT_MS);
  if(!due) return "wait";
  if(o.nextAt&&o.now<o.nextAt) return "backoff";
  if(o.lastTry&&o.now>=o.lastTry&&o.now-o.lastTry<MI_RELOGIN_GAP_MS){
    /* Un resultado malo deja espera o bloqueo y uno bueno borra las marcas: llegar aquí es un intento SIN
       resultado, cortado por la recarga de una versión nueva o por el sistema (24/12/2026: 4 de las 11
       veces acababa entrando a mano). Se repite una vez, y solo si el servidor la da por caducada. */
    return o.retry&&o.status==="expired"?"retry":"backoff";
  }
  return "relogin";
}
// Resultado del intento → qué hacer. `block` = parar hasta que entre a mano; `retryMs` = esperar.
function miReloginOutcome(r, fails){
  if(r&&r.tokens) return {outcome:"ok"};
  if(r&&r.otp) return {outcome:"otp", block:"otp"};
  if(r&&r.recaptcha) return {outcome:"captcha", block:"captcha"};
  if(r&&r.noCreds) return {outcome:"no_creds", block:"no_creds"};
  const st=Number(r&&r.status)||0;
  // 4xx que no es espera: clave mal o cuenta bloqueada. Insistir podría BLOQUEAR su cuenta de MI.
  if(st>=400&&st<500&&st!==408&&st!==429) return {outcome:"rejected", block:"rejected"};
  const n=Math.min((Number(fails)||0)+1,4);
  return {outcome:st?"http":"net", retryMs:15*60e3*Math.pow(2,n-1), fails:n};
}
function miRelState(){
  const g=function(k){ try{ return localStorage.getItem(k)||""; }catch(e){ return ""; } };
  return { loginAt:Number(g("_miLoginAt"))||0, block:g("_miReloginBlock"), nextAt:Number(g("_miReloginNext"))||0,
    lastTry:Number(g("_miReloginTry"))||0, fails:Number(g("_miReloginFails"))||0, retry:!g("_miReloginCut") };
}
// Login bueno (a mano o solo): empieza el reloj de las 10 h y se olvida cualquier bloqueo.
function miMarkLogin(){
  try{ localStorage.setItem("_miLoginAt",String(Date.now())); ["_miReloginBlock","_miReloginNext","_miReloginFails","_miReloginTry","_miReloginCut","_miReloginNotif"].forEach(function(k){ localStorage.removeItem(k); }); }catch(e){}
}
function miLogRelogin(message, outcome, extra){
  try{ const p=cloud.logSesion&&cloud.logSesion("mi_relogin",[Object.assign({message:message, outcome:outcome, t:Date.now()},extra||{})]); if(p&&p.catch) p.catch(function(){}); }catch(e){}
}
function miDeviceIdSaved(){ try{ return localStorage.getItem("_miDeviceId")||""; }catch(e){ return ""; } }
/* El reintento de un intento cortado: null = adelante. Se mira otra vez el servidor porque el corte pudo caer
   con la sesión ya guardada, y se retira si mientras tanto alguien entró a mano. La marca de gastado va ANTES
   de entrar: si también se corta, no hay un tercero. */
function miRetryCut(st, de){
  return new Promise(function(r){ setTimeout(r,Math.max(0,st.lastTry+MI_RELOGIN_CUT_MS-Date.now())); }).then(function(){ return cloud.myinvestorStatus(); }).then(function(r){
    const x=miRelState();
    if(!r||r.status!=="expired"||brkCuenta()!==de||x.lastTry!==st.lastTry||!x.retry) return {ok:!!r&&r.status==="active"};
    localStorage.setItem("_miReloginCut","1");
    return null;
  });
}
let _miRelogin=null;
function miSilentRelogin(status){
  if(_miRelogin) return _miRelogin;
  const creds=miCredsBridge();
  if(!creds||!cloud.enabled()) return Promise.resolve({ok:false, plan:"off"});
  const done=function(x){ _miRelogin=null; return x; };
  const de=brkCuenta();
  let cut=false;
  const go=function(s){
    const st=miRelState(), now=Date.now();
    const plan=miReloginPlan({now:now, optIn:!!(s&&s.saved), status:status, loginAt:st.loginAt, block:st.block, nextAt:st.nextAt, lastTry:st.lastTry, retry:st.retry});
    if(plan==="retry") return miRetryCut(st,de).then(function(x){ cut=true; return x||go(s); });
    if(plan!=="relogin"&&!(cut&&plan==="backoff")) return {ok:false, plan:plan};
    const dev=miDeviceIdSaved();
    if(!dev) return {ok:false, plan:"off"};
    try{ localStorage.setItem("_miReloginTry",String(now)); }catch(e){}
    const info={trigger:cut?"cut":status==="expired"?"expired":"pre10h", ageMin:st.loginAt?Math.round((now-st.loginAt)/60000):null};
    return Promise.resolve(creds.login({deviceId:dev, app:MI_APP_HDR})).then(function(res){
      if(res&&res.error==="no_creds") return {noCreds:true};
      return miParseLogin(res?res.status:0, res?res.data:null);
    },function(){ return {status:0}; }).then(function(r){
      // Entró otra cuenta mientras tanto: esos tokens no se suben a la suya.
      if(brkCuenta()!==de) return {ok:false};
      const oc=miReloginOutcome(r, st.fails);
      info.http=Number(r&&r.status)||(r&&r.otp?202:r&&r.recaptcha?403:r&&r.tokens?200:null);
      if(oc.outcome==="ok"){
        return Promise.resolve(cloud.myinvestorStore({deviceId:dev, accessToken:r.tokens.accessToken, refreshToken:r.tokens.refreshToken, refreshExpiresIn:r.tokens.refreshExpiresIn})).then(function(x){
          if(x&&x.connected){ miMarkLogin(); miSignalStatus(false); miLogRelogin("mi_relogin","ok",info); return {ok:true}; }
          throw new Error("store");
        }).catch(function(){
          try{ localStorage.setItem("_miReloginNext",String(Date.now()+15*60e3)); }catch(e){}
          miLogRelogin("mi_relogin","store_failed",info); return {ok:false};
        });
      }
      if(oc.block){
        try{ localStorage.setItem("_miReloginBlock",oc.block); }catch(e){}
        miLogRelogin("mi_relogin",oc.outcome,info);
        miReloginNotify();
        return {ok:false, blocked:oc.block};
      }
      try{ localStorage.setItem("_miReloginNext",String(Date.now()+oc.retryMs)); localStorage.setItem("_miReloginFails",String(oc.fails)); }catch(e){}
      miLogRelogin("mi_relogin",oc.outcome,info);
      return {ok:false};
    });
  };
  _miRelogin=Promise.resolve(creds.status()).then(go).then(done,function(){ return done({ok:false}); });
  return _miRelogin;
}
/* Vigilante con la app ABIERTA (al volver al frente y cada 10 min): sube el registro de TR y, si
   toca (9 h desde el login de MI o caducada), lanza el relogin. Sin red mientras no toque. */
let _brkWatch=false;
function brokerSesionWatch(){
  if(_brkWatch||typeof document==="undefined") return;
  _brkWatch=true;
  const tick=function(){
    if(document.visibilityState&&document.visibilityState!=="visible") return;
    trKeepaliveDrain(); dgKeepaliveDrain();
    if(!miCredsBridge()||!cloud.enabled()) return;
    const st=miRelState();
    if(!/^re/.test(miReloginPlan({now:Date.now(), optIn:true, status:miExpiredSaved()?"expired":"active", loginAt:st.loginAt, block:st.block, nextAt:st.nextAt, lastTry:st.lastTry, retry:st.retry}))) return;
    Promise.resolve(cloud.myinvestorStatus()).then(function(r){
      if(r&&(r.status==="active"||r.status==="expired")) return miSilentRelogin(r.status);
    }).catch(function(){});
  };
  document.addEventListener("visibilitychange",tick);
  setInterval(tick,10*60e3);
}
// Un aviso, no uno por intento: MI pidió código/captcha o rechazó la clave → que entre a mano.
function miReloginNotify(){
  try{
    if(localStorage.getItem("_miReloginNotif")==="1") return;
    localStorage.setItem("_miReloginNotif","1");
  }catch(e){}
  const nat=typeof natPlugin==="function"?natPlugin():null;
  if(nat&&nat.showNotification){ try{ Promise.resolve(nat.showNotification({title:t("bk_mi_notif_title"), body:t("mi_relogin_verify"), gotoTarget:"banks|myinvestor", tag:"mi"})).catch(function(){}); }catch(e){} }
}
function MyInvestorSync({state, set, onConn, showToast}){
  const [step,setStep]=useState("idle");     // idle | otp | connected | preview
  /* El DNI/NIE ya no se recuerda (SEG-19, 19/11/2026): en localStorage queda en claro y al alcance
     de cualquier script de la página. Reconectar tras una caducidad pide escribirlo otra vez; la
     copia que dejaron las versiones de antes se borra al abrir esta tarjeta. */
  const [cid,setCid]=useState("");
  useEffect(function(){ try{ localStorage.removeItem("_miCid"); }catch(e){} },[]);
  // El campo del «site key» de reCAPTCHA es cosa del admin: a la familia le pedía F12 (F-03).
  const rcAdmin=useMemo(function(){ try{ const x=JSON.parse(localStorage.getItem("_mcAdminProfile")||"null"); return !!(x&&x.isAdmin===true); }catch(e){ return false; } },[]);
  const [expired,setExpired]=useState(false);
  const [pass,setPass]=useState("");
  const [code,setCode]=useState("");
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState("");
  const [otpInfo,setOtpInfo]=useState(null);
  const [positions,setPositions]=useState(null);
  const [map,setMap]=useState({});
  const [doneN,setDoneN]=useState(null);
  const [noSession,setNoSession]=useState(false);
  // Site key de reCAPTCHA de MyInvestor (lo pega el usuario): habilita el intento de resolver el
  // captcha en la WebView. Se guarda en localStorage para no volver a pedirlo.
  const [rcKey,setRcKey]=useState(function(){ try{ return localStorage.getItem("_miRcKey")||""; }catch(e){ return ""; } });
  const devRef=useRef(null);
  // Relogin silencioso (pieza 4): opt-in explícito, solo con la APK que trae MiCredsPlugin.
  const creds=miCredsBridge();
  const [remember,setRemember]=useState(false);
  const [credsSaved,setCredsSaved]=useState(false);
  const [relBlock,setRelBlock]=useState(function(){ return miRelState().block; });
  useEffect(function(){
    if(!creds) return;
    Promise.resolve(creds.status()).then(function(s){ const v=!!(s&&s.saved); setCredsSaved(v); setRemember(v); }).catch(function(){});
  },[]);
  // Login bueno a mano: arranca el reloj de las 10 h y guarda (o borra) la clave según la casilla.
  const onLoginOk=function(){
    miMarkLogin(); setRelBlock("");
    miLogRelogin("mi_login","manual",{trigger:"manual"});
    if(!creds) return;
    if(remember&&cid.trim()&&pass){
      Promise.resolve(creds.save({customerId:cid.trim(), password:pass})).then(function(r){ setCredsSaved(!!(r&&r.ok)); }).catch(function(){});
    } else if(credsSaved){
      Promise.resolve(creds.clear()).then(function(){ setCredsSaved(false); }).catch(function(){});
    }
  };
  const forgetCreds=function(){
    if(!creds) return;
    Promise.resolve(creds.clear()).then(function(){ setCredsSaved(false); setRemember(false); }).catch(function(){});
  };
  const deviceId=function(){
    // Mismo deviceId siempre (antes UUID nuevo → MyInvestor veía «otro móvil» y pedía captcha).
    if(devRef.current) return devRef.current;
    try{
      let d=localStorage.getItem("_miDeviceId");
      if(!d){ d=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():("mi-"+Date.now()+"-"+Math.random().toString(36).slice(2)); localStorage.setItem("_miDeviceId",d); }
      devRef.current=d; return d;
    }catch(e){ devRef.current="mi-"+Date.now(); return devRef.current; }
  };
  const adoptDeviceId=function(id){
    if(!id) return;
    try{ localStorage.setItem("_miDeviceId", String(id)); }catch(e){}
    devRef.current=String(id);
  };
  // Se entra desde el botón de aquí dentro: al volver la sesión se mira otra vez, sin cerrar la ficha.
  const [vez,setVez]=useState(0);
  useEffect(function(){
    const h=function(){ setVez(function(n){ return n+1; }); };
    window.addEventListener("mc-sesion",h);
    return function(){ window.removeEventListener("mc-sesion",h); };
  },[]);
  useEffect(function(){
    if(!cloud.enabled()){ setNoSession(true); return; }
    cloud.session().then(function(se){
      setNoSession(!se);
      if(!se) return;
      cloud.myinvestorStatus().then(function(r){
        if(r&&r.device_id) adoptDeviceId(r.device_id);
        if(r&&r.status==="active"){ setStep("connected"); return; }
        // «expired» a veces era un falso positivo (403 anti-bot). Probamos sync suave:
        // si el token sigue vivo, reactivamos sin login ni captcha (feedback 2026-07-17).
        if(r&&r.status==="expired"){
          // Con la clave guardada (opt-in) se vuelve a entrar solo antes de enseñar «caducada».
          miSilentRelogin("expired").then(function(x){
            // El reintento puede tardar: si ya entró a mano y está repasando lo leído, no se le quita de delante.
            const dentro=function(p){ return p==="preview"?p:"connected"; };
            if(x&&x.ok){ setStep(dentro); return; }
            setRelBlock(miRelState().block);
            setExpired(true);
            cloud.myinvestorSync(false).then(function(res){
              if(res&&res.ok){ setExpired(false); setStep(dentro); }
            }).catch(function(){});
          });
          return;
        }
      }).catch(function(){});
    }).catch(function(){ setNoSession(true); });
  },[vez]);
  // La fila de Mis bancos lleva el estado de la conexión (D1, 19/11): sin este aviso seguía
  // diciendo «Sin conectar» detrás de la hoja después de conectar aquí dentro.
  useEffect(function(){ if(step==="connected"&&onConn) onConn(true); },[step]);
  // El aviso de Cartera se apaga al reconectar aquí y se enciende si esta ficha ve la caducidad.
  useEffect(function(){
    if(step==="connected") miSignalStatus(false);
    else if(expired) miSignalStatus(true);
  },[step,expired]);
  // `r.error` es la frase que escribe nuestro servidor y se enseña tal cual. Un `message` es una
  // excepción: sin `errTxt` el freno del servidor (429) salía como «Edge Function returned a non-2xx
  // status code» (s24, 13/12/2026). `generica`: al sincronizar no se pide revisar la contraseña.
  const fail=function(r,generica){ setBusy(false); const dicho=r&&r.error, m=r&&r.message;
    setErr(dicho||(m?errTxt(r,generica||"mi_err"):t("mi_err")));
    try{ cloud.logEvent('error','MI: '+(bankRateLimited(r)?"HTTP 429":(dicho||m||"sin detalle"))); }catch(e){} };
  // Éxito del login en el móvil → subir tokens (la Edge los valida contra la API antes de guardar).
  const storeTokens=function(tk){
    return cloud.myinvestorStore({ deviceId:deviceId(), accessToken:tk.accessToken, refreshToken:tk.refreshToken, refreshExpiresIn:tk.refreshExpiresIn }).then(function(r){
      setBusy(false);
      if(r&&r.connected){ onLoginOk(); setExpired(false); setPass(""); setCode(""); setStep("connected"); doSync(); return; }
      fail(r);
    }).catch(fail);
  };
  const connectViaEdge=function(){
    cloud.myinvestorConnect({ customerId:cid.trim(), password:pass, deviceId:deviceId() }).then(function(r){
      setBusy(false);
      if(!r){ fail(r); return; }
      if(r.recaptcha){
        // No hay WebView para resolver captcha: pedir paciencia y NO spamear reintentos.
        // Telemetría con la VÍA usada (2026-07-18): si esto sale en Actividad, el login fue por
        // la Edge (IP datacenter) — o estás en web, o el APK no tiene CapacitorHttp. La vía
        // móvil casi nunca ve captcha; saber cuál falló es la mitad del diagnóstico.
        // El texto crudo de la API («Captcha required») no le dice nada al usuario → mensaje propio.
        setErr(t("mi_recaptcha"));
        try{ cloud.logEvent('error','MI: recaptcha vía Edge'+(miNativeHttp()?' (con nativo disponible)':' (web/APK sin CapacitorHttp)')); }catch(e){}
        return;
      }
      if(r.otp){ setOtpInfo({otpId:r.otpId, signatureRequestId:r.signatureRequestId}); setStep("otp"); return; }
      if(r.connected){ onLoginOk(); setExpired(false); setStep("connected"); doSync(); return; }
      fail(r);
    }).catch(fail);
  };
  const doConnect=function(){
    if(!cid.trim()||!pass) return; setBusy(true); setErr("");
    try{ localStorage.setItem("_miReloginCut","1"); }catch(e){}   // ya entra a mano: el reintento se retira
    const http=miNativeHttp();
    if(http){
      // Reintenta el login del móvil; si sale captcha y hay site key, lo resuelve en la WebView y
      // reintenta UNA vez con el token (retried evita bucle si MI lo rechaza por dominio).
      const attempt=function(captchaToken, retried){
        miDeviceLogin(http,{ customerId:cid.trim(), password:pass },deviceId(),captchaToken).then(function(r){
          if(r&&r.tokens){ storeTokens(r.tokens); return; }
          if(r&&r.otp){ setBusy(false); setOtpInfo({otpId:r.otpId, signatureRequestId:r.signatureRequestId}); setStep("otp"); return; }
          if(r&&r.recaptcha){
            if(!retried && miRecaptchaKey()){
              setErr(t("mi_solving_captcha"));
              miSolveCaptcha("login").then(function(tok){
                if(tok){ attempt(tok, true); }
                // Mensajes distintos por causa (2026-07-21: con el genérico era imposible saber si
                // falló Google o MyInvestor): sin token = Google no lo da fuera de su dominio.
                else { setBusy(false); setErr(t("mi_rc_fail_gen")); try{ cloud.logEvent('error','MI: no se pudo generar token reCAPTCHA en la WebView (¿dominio del site key?)'); }catch(e){} }
              });
              return;
            }
            setBusy(false);
            // retried = hubo token y aun así MI dijo captcha → lo rechazó él, no Google.
            setErr(retried?t("mi_rc_rejected"):t("mi_recaptcha"));
            try{ cloud.logEvent('error','MI: recaptcha'+(retried?' (token rechazado por MI — ¿dominio?)':(miRecaptchaKey()?'':' sin site key'))); }catch(e){}
            return;
          }
          setBusy(false); fail(r);
        }).catch(function(e){
          // CapacitorHttp peta → vía Edge de siempre, dejando rastro: sin esto era imposible saber
          // desde Actividad por qué un móvil con APK nuevo seguía viendo captcha (2026-07-18).
          try{ cloud.logEvent('error','MI: login nativo falló, caigo a Edge: '+((e&&e.message)||e)); }catch(_){}
          connectViaEdge();
        });
      };
      attempt(null, false);
      return;
    }
    connectViaEdge();
  };
  const otpViaEdge=function(){
    cloud.myinvestorConnect({ customerId:cid.trim(), password:pass, deviceId:deviceId(), otpId:otpInfo.otpId, signatureRequestId:otpInfo.signatureRequestId, code:code.trim() }).then(function(r){
      setBusy(false);
      if(r&&r.connected){ onLoginOk(); setExpired(false); setPass(""); setCode(""); setStep("connected"); doSync(); return; }
      fail(r);
    }).catch(fail);
  };
  const doOtp=function(){
    if(code.trim().length<4||!otpInfo) return; setBusy(true); setErr("");
    const http=miNativeHttp();
    if(http){
      // El OTP debe validarse por la MISMA vía que pidió el login (mismo x-device-id e IP).
      miDeviceLogin(http,{ customerId:cid.trim(), password:pass, otpId:otpInfo.otpId, signatureRequestId:otpInfo.signatureRequestId, code:code.trim() },deviceId()).then(function(r){
        if(r&&r.tokens){ storeTokens(r.tokens); return; }
        setBusy(false); fail(r);
      }).catch(function(){ otpViaEdge(); });
      return;
    }
    otpViaEdge();
  };
  const doSync=function(){
    setBusy(true); setErr(""); setDoneN(null);
    cloud.myinvestorSync(true).then(function(r){
      setBusy(false);
      // softFail = anti-bot/403: sesión sigue; no pedir OTP/captcha (feedback 2026-07-17).
      if(r&&r.softFail){ fail(r); return; }
      if(r&&r.authExpired){ setStep("idle"); setExpired(true); fail(r); return; }
      if(!r||!r.ok||!Array.isArray(r.positions)){ fail(r); return; }
      const m={};
      r.positions.forEach(function(po){ const k=po.isin||po.name; const sug=brokerSuggest({isin:po.isin,name:po.name}, brkSyncCandidates(state.investments, "myinvestor")); m[k]=sug||"__new"; });
      setPositions(r.positions); setMap(m); setStep("preview");
    }).catch(function(e){ fail(e,"err_generic"); });
  };
  const keyOf=function(p){ return p.isin||p.name; };
  const mappedN=positions?positions.filter(function(p){ return map[keyOf(p)]; }).length:0;
  const apply=function(){
    const pos=positions;
    set(function(s){
      let inv=(s.investments||[]).map(function(i){
        const po=pos.find(function(p){ return map[keyOf(p)]===i.id; });
        if(!po) return i;
        const patch={ shares:po.shares };
        if(po.cost!=null) patch.cost=po.cost;
        if(po.value!=null) patch.value=po.value;      // MI da valor en la divisa del fondo (normalmente €)
        if(po.isin&&!i.isin) patch.isin=po.isin;
        return Object.assign({},i,patch);
      });
      const created=pos.filter(function(p){ return map[keyOf(p)]==="__new"; }).map(function(po){
        return { id:uid(), ent:"myinvestor", name:po.name, isin:po.isin||null, shares:po.shares, value:po.value!=null?po.value:0, cost:po.cost!=null?po.cost:(po.value||0), cur:po.cur||"EUR" };
      });
      if(created.length) inv=inv.concat(created);
      return Object.assign({},s,{investments:inv});
    });
    setDoneN(mappedN); setPositions(null); setStep("connected");
  };
  const disconnect=function(){ forgetCreds(); try{ ["_miLoginAt","_miReloginBlock","_miReloginNext","_miReloginFails","_miReloginTry","_miReloginCut","_miReloginNotif"].forEach(function(k){ localStorage.removeItem(k); }); }catch(e){} setRelBlock(""); cloud.myinvestorDisconnect(); if(onConn) onConn(false); miSignalStatus(false); setExpired(false); setStep("idle"); setPositions(null); setCid(""); setPass(""); setOtpInfo(null); };
  const inpStyle={marginTop:8};
  // UI plana v4 (sin CollapsibleCard pesada) — feedback 2026-07-17 redesing bancos.
  const body=noSession
    ? React.createElement(React.Fragment,null,
        React.createElement("div",{className:"alarmbox",style:{marginTop:0}},t("mi_need_login")),
        React.createElement("button",{type:"button",className:"btn btn-primary btn-block","data-act":"mi-entrar",style:{marginTop:10},onClick:function(){ mcPideEntrar(showToast); }},mcSesTxt("ses_entrar")))
    : React.createElement(React.Fragment,null,
        step==="idle" && React.createElement(React.Fragment,null,
          expired && React.createElement("div",{className:"alarmbox",style:{marginTop:0}},t(relBlock?"mi_relogin_verify":"mi_expired")),
          React.createElement("input",{className:"af-in",style:inpStyle,placeholder:t("mi_user_ph"),autoComplete:"off",value:cid,onChange:function(e){ setCid(e.target.value); }}),
          React.createElement("input",{className:"af-in",style:inpStyle,type:"password",placeholder:t("mi_pass_ph"),autoComplete:"off",value:pass,onChange:function(e){ setPass(e.target.value); }}),
          creds && React.createElement("label",{className:"hint",style:{display:"flex",gap:8,alignItems:"flex-start",marginTop:10,cursor:"pointer"}},
            React.createElement("input",{type:"checkbox",checked:remember,onChange:function(e){ setRemember(e.target.checked); },style:{marginTop:2}}),
            React.createElement("span",null,t("mi_remember"))),
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:12},disabled:busy||!cid.trim()||!pass,onClick:doConnect}, busy?t("mi_connecting"):t("mi_connect")),
          // Campo avanzado del site key de reCAPTCHA: aparece al saltar el captcha (o si ya hay uno
          // guardado). Con él la app intenta resolver el captcha sola en la WebView (2026-07-20).
          rcAdmin && (err===t("mi_recaptcha") || err===t("mi_rc_fail_gen") || err===t("mi_rc_rejected") || rcKey) && React.createElement("div",{style:{marginTop:12,paddingTop:10,borderTop:"1px solid var(--line-soft)"}},
            React.createElement("div",{style:{fontSize:12,color:"var(--muted)",lineHeight:1.5,marginBottom:6}}, t("mi_rc_key_hint")),
            React.createElement("input",{className:"af-in",style:Object.assign({},inpStyle,{fontFamily:"monospace",fontSize:13}),placeholder:"6L…",autoComplete:"off",value:rcKey,onChange:function(e){ const v=e.target.value.trim(); setRcKey(v); try{ if(v) localStorage.setItem("_miRcKey",v); else localStorage.removeItem("_miRcKey"); }catch(_){} }}),
            rcKey && React.createElement("div",{style:{fontSize:11.5,color:"var(--mint)",marginTop:6}}, t("mi_rc_key_saved")),
            // Atribución obligatoria: el badge flotante de Google se oculta por CSS (salía FIJO en
            // toda la app, no solo aquí — feedback 2026-07-21) y sus términos piden citarlo en el flujo.
            rcKey && React.createElement("div",{style:{fontSize:10.5,color:"var(--muted-2)",marginTop:4}}, t("mi_rc_badge_note"))),
          // Con un site key guardado de antes la app lo sigue usando: la cita a Google se queda.
          !rcAdmin && rcKey && React.createElement("div",{style:{fontSize:10.5,color:"var(--muted-2)",marginTop:8}}, t("mi_rc_badge_note"))
        ),
        step==="otp" && React.createElement(React.Fragment,null,
          React.createElement("div",{className:"hint",style:{marginTop:0}},t("mi_otp_intro")),
          React.createElement("input",{className:"af-in num",style:Object.assign({},inpStyle,{letterSpacing:"0.3em",textAlign:"center",fontSize:20}),type:"tel",inputMode:"numeric",maxLength:8,placeholder:t("mi_otp_ph"),value:code,onChange:function(e){ setCode(e.target.value.replace(/[^0-9]/g,"")); }}),
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:12},disabled:busy||code.trim().length<4,onClick:doOtp}, busy?t("mi_verifying"):t("mi_verify"))
        ),
        step==="connected" && React.createElement(React.Fragment,null,
          // El estado ya lo dice la cabecera de la ficha («● Conectado»): repetirlo aquí era ruido (pasada 4, 24/11/2026).
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:0},disabled:busy,onClick:doSync}, busy?t("mi_syncing"):t("mi_sync")),
          creds && credsSaved && React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:8},onClick:forgetCreds},t("mi_forget")),
          React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:8},onClick:disconnect},t("mi_disconnect"))
        ),
        step==="preview" && positions && React.createElement(React.Fragment,null,
          React.createElement("div",{className:"hint",style:{marginTop:6}}, tf("mi_preview",{n:positions.length})),
          positions.map(function(po){
            return React.createElement("div",{key:keyOf(po),className:"row",style:{alignItems:"flex-start",flexDirection:"column",gap:6}},
              React.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",gap:10}},
                React.createElement("div",{style:{minWidth:0}},
                  React.createElement("div",{className:"rname"},po.name),
                  React.createElement("div",{className:"rsub"},(po.isin||"")+(po.cur&&po.cur!=="EUR"?(" · "+po.cur):""))),
                React.createElement("div",{className:"rval num"}, (po.shares!=null?po.shares:"")+" "+t("bi_shares"),
                  React.createElement("div",{className:"rsub"},eur(po.value!=null?po.value:0)))),
              React.createElement("select",{className:"af-in",value:map[keyOf(po)]||"",onChange:function(e){ const v=e.target.value; setMap(function(m){ const n=Object.assign({},m); n[keyOf(po)]=v; return n; }); }},
                React.createElement("option",{value:""},t("bi_notouch")),
                React.createElement("option",{value:"__new"},t("tr_createnew")),
                (state.investments||[]).map(function(i){ return React.createElement("option",{key:i.id,value:i.id}, i.name+(i.cur==="USD"?" ($)":"")); })
              )
            );
          }),
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:12},disabled:mappedN===0,onClick:apply},tf("mi_apply",{n:mappedN})),
          React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:8},onClick:function(){ setStep("connected"); setPositions(null); }},t("fj_cancel"))
        ),
        doneN!=null && step==="connected" && React.createElement("div",{className:"hint",style:{color:"var(--mint)",fontWeight:700,marginTop:8}},tf("mi_done",{n:doneN})),
        err && React.createElement("div",{className:"alarmbox",style:{marginTop:10}}, err)
      );
  // Vive dentro de la ficha de MyInvestor (D1): el logo, el nombre y el estado los pone la ficha.
  return React.createElement("div",{className:"bk-flow","data-broker-flow":"myinvestor"},
    step!=="connected" && React.createElement("div",{className:"hint",style:{marginTop:0,marginBottom:8}},t("mi_hint")),
    body
  );
}

/* ============================================================
   SINCRONIZACIÓN TRADE REPUBLIC (beta) — un botón, sin exportar nada.
   La conexión REAL la implementa la capa NATIVA de Android (necesita un
   navegador de verdad para el token de AWS WAF del login de TR; una función
   de servidor "pelada" recibe 403). En la web pura el puente no existe y la
   tarjeta muestra el aviso "solo en la app". El re-anclaje reutiliza el
   mapeo por ISIN del importador CSV (brokerSuggest).

   CONTRATO que la capa nativa DEBE cumplir (todo devuelve Promises):
     trBridge().status()                 -> { connected:bool }
     trBridge().login({phone,pin})       -> { ok:bool, processId?, error? }   (dispara el 2FA)
     trBridge().verify({processId,code}) -> { ok:bool, error? }               (guarda la sesión EN EL DISPOSITIVO)
     trBridge().sync()                   -> { ok:bool, positions:[{isin,name,shares,value,cost?}], cash?:number, error? }
     trBridge().logout()                 -> { ok:bool }
   `value`/`cost` en EUR (TR liquida en €). NADA de esto toca la nube de Aely:
   credenciales y sesión viven solo en el móvil.
   ============================================================ */
function trBridge(){
  try{
    if(typeof window==="undefined") return null;
    const cap=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.TradeRepublic;
    if(cap) return brkPuente("tr",cap);
    if(window.MiCarteraTR) return brkPuente("tr",window.MiCarteraTR);
  }catch(e){}
  return null;
}
// Teléfono del último login OK (solo el teléfono, NUNCA el PIN): tras un 401 real el formulario
// sale ya rellenado y reconectar queda en PIN + código (feedback 2026-07-17).
function trPhoneSaved(){ try{ return localStorage.getItem("mc_tr_phone")||""; }catch(e){ return ""; } }
/* Un `status().connected=false` solo dice que el puente no tiene su flag local (APK vieja,
   reinstalación o arranque frío); NO demuestra que TR haya rechazado el refresh. Guardamos una
   marca distinta únicamente cuando un sync devuelve `authExpired` de forma explícita. */
function trAuthExpiredSaved(){ try{ return localStorage.getItem("_trAuthExpired")==="1"; }catch(e){ return false; } }
function markTrAuthExpired(){
  try{ localStorage.setItem("_trAuthExpired","1"); }catch(e){}
  trSignalStatus(false,{authExpired:true});
}
// La tarjeta y sus consumidores (resumen de Ajustes + banner de Cartera) viven en componentes
// distintos. Cambiar solo el useState local dejaba «1 caído» hasta reiniciar aunque el login o
// el sync acabasen bien — feedback 2026-09-07. Este evento mantiene una única verdad visible.
// `ack:true` = la acción MANUAL acabó bien (conectar / sync). El consumidor pinta toast UNA vez.
 // Las consultas de status (arranque, visibility) NO llevan ack — rechazo 4.19.0/tr-reactivo.
function trSignalStatus(connected, opts){
  opts=opts||{};
  try{ window.dispatchEvent(new CustomEvent("mc-tr-status",{detail:{connected:!!connected, ack:!!opts.ack, authExpired:!!opts.authExpired}})); }catch(e){}
  brokerSignalStatus("trade_republic", !connected && (!!opts.authExpired || trAuthExpiredSaved()));
}
function markTrConnected(opts){ try{ localStorage.removeItem("_trAuthExpired"); }catch(e){} trSignalStatus(true, opts||{}); }
/* SESIÓN DE BRÓKER CADUCADA, una sola verdad para TR y MyInvestor (29/11). Cartera solo
   escuchaba `mc-tr-status`, así que un MyInvestor caído no se veía en ningún sitio salvo en
   Mis bancos. `_miExpired` guarda el último `expired` de la BD para pintarlo al abrir sin red;
   solo lo escriben el estado de la nube o un sync, nunca una suposición de la app. */
function miExpiredSaved(){ try{ return localStorage.getItem("_miExpired")==="1"; }catch(e){ return false; } }
function brokerSesionDead(){
  return { trade_republic: !!trPhoneSaved() && trAuthExpiredSaved(), myinvestor: miExpiredSaved() };
}
function brokerSignalStatus(ent, dead){
  try{ window.dispatchEvent(new CustomEvent("mc-broker-status",{detail:{ent:ent, dead:!!dead}})); }catch(e){}
}
function miSignalStatus(dead){
  try{ if(dead) localStorage.setItem("_miExpired","1"); else localStorage.removeItem("_miExpired"); }catch(e){}
  brokerSignalStatus("myinvestor", dead);
}
// Edad y causa salen SOLO del `diag` estructurado del puente (APK con login v2, 31/10/2026); la
// APK 62 no lo trae y queda unknown. Nunca deducirlas del error libre ni de lastTrSync, que fecha
// la cartera y no las cookies. El sanitizador de 00-core vuelve a filtrar cada campo.
function trLogFailure(origin, code, diag, res){
  try{ const sent=cloud.logEvent("error","tr_sync",JSON.stringify(Object.assign({schema:1,code:code,origin:origin},trDiagFields(diag),trSyncStage(res,diag)))); if(sent&&typeof sent.catch==="function") sent.catch(function(){}); }catch(e){}
}
/* Registro del keepalive nativo de TR (pieza 3): el worker apunta cada tick (y el puente cada
   login bueno) en una cola del móvil; aquí se sube a app_events (kind tr_keepalive) y solo tras
   guardarse se borra del móvil. Sirve para medir cuánto vive de verdad una sesión. */
const _kaDrain={};
function kaDrain(kind, b){
  if(_kaDrain[kind]||!b||typeof b.keepaliveLog!=="function"||!cloud.logSesion) return Promise.resolve(false);
  _kaDrain[kind]=Promise.resolve(b.keepaliveLog()).then(function(r){
    const evs=(r&&Array.isArray(r.events))?r.events:[];
    if(!evs.length) return true;
    const rows=evs.map(function(e){ return {message:e.kind, outcome:e.outcome, http:e.http, t:e.t}; });
    return Promise.resolve(cloud.logSesion(kind, rows)).then(function(ok){
      if(!ok) return false;
      return Promise.resolve(b.keepaliveAck({until:r.until})).then(function(){ return true; });
    });
  }).catch(function(){ return false; }).then(function(x){ delete _kaDrain[kind]; return x; });
  return _kaDrain[kind];
}
function trKeepaliveDrain(){ return kaDrain("tr_keepalive", trBridge()); }
// DEGIRO (pieza 7): el mismo registro, de su worker nativo (dg_login/dg_ping/dg_relogin).
function dgKeepaliveDrain(){ return kaDrain("dg_keepalive", typeof dgBridge==="function"?dgBridge():null); }
function trDiagFields(diag){
  const out={snapshotAge:"unknown"};
  if(!diag||typeof diag!=="object") return out;
  const age=diag.snapAgeMin;
  if(typeof age==="number"&&isFinite(age)) out.snapshotAge=age<0?"invalid_clock":age<5?"lt_5m":age<60?"m5_lt_60m":age<1440?"h1_lt_24h":"ge_24h";
  else if(diag.restore==="no_snapshot") out.snapshotAge="no_snapshot";
  if(diag.api==="v1"||diag.api==="v2") out.api=diag.api;
  const h=diag.http;
  if(typeof h==="number"&&h>=400) out.http=h>=500?"5xx":[400,401,403,404,405,410,426,429].indexOf(h)>=0?String(h):"other";
  if(typeof diag.trCode==="string"&&/^[A-Z][A-Z_]{2,39}$/.test(diag.trCode)) out.trCode=diag.trCode;
  if(["not_yet","no_snapshot","hot_jar","yes"].indexOf(diag.restore)>=0) out.restore=diag.restore;
  return out;
}
// En qué tramo murió un sync: el GET /session del refresco (`refresh`, con su HTTP) o el
// WebSocket (`ws`, http null porque no hubo respuesta HTTP). Los 47 auth_expired de nov/2026
// llegaban sin `http` y así no se distingue un tr_refresh caducado (401) de un WS que dice
// AUTHENTICATION con el refresco en 200 — que es lo que decide la pieza T2. El puente actual
// no lo manda en `diag`, pero sus textos de error del sync son FIJOS (TradeRepublicPlugin
// sync()): se casan contra ellos y solo sale el enum, nunca el texto. `diag.stage` gana si una
// APK futura lo trae estructurado.
function trSyncStage(res, diag){
  // Solo respuestas del puente: una excepción (sync_rejected, client_error) no llegó a ningún tramo.
  if(!res||typeof res!=="object"||!(res.ok===false||res.authExpired||res.wafBlocked||res.softFail)) return {};
  const d=diag&&typeof diag==="object"?diag:{};
  if(d.stage==="refresh"||d.stage==="ws") return d.stage==="ws"&&typeof d.http!=="number"?{stage:"ws",http:null}:{stage:d.stage};
  const e=typeof res.error==="string"?res.error:"";
  if(/^Tu sesión de TR caducó\. Vuelve a conectar/.test(e)) return typeof d.http==="number"?{stage:"refresh"}:{stage:"refresh",http:"401"};
  if(/\(refresh: ok\)/.test(e)||/^error de conexión con TR$/.test(e)||/^TR cerró la conexión \(/.test(e)) return {stage:"ws",http:null};
  const waf=/control anti-bot · HTTP (\d{3})\b/.exec(e);
  if(waf){ const h=Number(waf[1]); return typeof d.http==="number"?{stage:"refresh"}:{stage:"refresh",http:h>=500?"5xx":[400,401,403,404,405,410,426,429].indexOf(h)>=0?String(h):"other"}; }
  // Refresco sin respuesta (Failed to fetch del WAF): tampoco hubo HTTP.
  if(/control anti-bot · /.test(e)) return {stage:"refresh",http:null};
  return {stage:"other"};
}
/* Versión y plataforma que manda el login v2 de TR (ver TradeRepublicPlugin.login). Las fija
   la web de TR en cada despliegue y, si se quedan viejas, TR responde 426: viven AQUÍ para
   poder corregirlas por OTA sin APK nueva. Valores de pytr (ab39136 + #382, octubre 2026). */
const TR_V2_CLIENT={appVersion:"2.2631.13", platform:"web-pro"};
// Clave de UNA línea para la tarjeta: el texto del puente trae códigos HTTP y el estado de las
// cookies, y llegó tal cual a la pantalla de la familia (31/10/2026). Ese detalle va a telemetría.
function trErrKey(r){
  // Solo la APK 62 (puente sin `diag`) necesita actualizarse: su login v1 es el que TR está
  // retirando. Con el puente nuevo, un 400/426 de v2 se arregla por OTA (TR_V2_CLIENT) y pedir
  // «actualiza la app» a quien ya tiene la última no sirve de nada (revisión 31/10/2026).
  if(r&&!r.diag&&typeof r.error==="string"&&/^login HTTP (400|405|426)\b/.test(r.error)) return "tr_err_update";
  return "tr_err";
}
// Ambos consumidores de status comparten etiqueta: logEvent deduplica el mismo aviso en
// esta sesión aunque se remonte la tarjeta o cambie el motivo. No se toca la conexión.
function trLogStartupStatus(r){
  if(r&&(r.authExpired===true||(r.connected===false&&!!trPhoneSaved()))) trLogFailure("status_check","status_inactive");
}
/* Aprobar el login de TR sin abrir la persiana (ronda R1 de bancos, 18/11/2026). Capacitor 6.2.1
   (`Bridge.launchIntent`) manda cualquier URL ajena como ACTION_VIEW, y `market://launch` lo
   atiende Play Store abriendo la app instalada. Solo con el puente de la APK: en web no hay TR. */
const TR_LAUNCH_URL="market://launch?id=de.traderepublic.app";
function trIsApk(){ try{ return !!(window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.TradeRepublic); }catch(e){ return false; } }
// Con Fuvy detrás nada la trae al frente (Android 10+ lo prohíbe): un aviso de un toque. Los dos comparten
// etiqueta, así que «conectado» sustituye a «cuando apruebes».
function trNotifyApproved(k){
  const nat=natPlugin();
  if(nat&&nat.showNotification){ try{ Promise.resolve(nat.showNotification({title:"Fuvy", body:t(k), tag:"tr-approved"})).catch(function(){}); }catch(e){} }
}
function TRSync({state, set, totals}){
  const bridge=trBridge();
  const [step,setStep]=useState("idle");      // idle | code | preview | done
  const [phone,setPhone]=useState(trPhoneSaved());
  const [pin,setPin]=useState("");
  const [code,setCode]=useState("");
  const [busy,setBusy]=useState(false);
  const [expired,setExpired]=useState(false);   // authExpired explícito del puente: formulario con aviso propio
  const [err,setErr]=useState(false);
  const [errKey,setErrKey]=useState("");   // clave i18n de la línea de error (el detalle va a telemetría)
  const [processId,setProcessId]=useState(null);
  const [connected,setConnected]=useState(false);
  const [positions,setPositions]=useState(null);
  const [cash,setCash]=useState(null);
  const [map,setMap]=useState({});
  const [doneN,setDoneN]=useState(null);
  // Cómo se confirma el login: «code» (v1, código de 4 dígitos), «push» (v2, se aprueba en la app
  // de TR) o «authenticator» (v2 con app autenticadora). APK 62 no lo manda → «code», como siempre.
  const [flow,setFlow]=useState("code");
  const [api,setApi]=useState("v1");
  // Espera del aviso de TR: un objeto que dura lo que la tarjeta (useState sin setter, detrás del
  // resto para no mover su orden). Lo leen los oyentes de primer plano y la cadena de verify, que
  // viven más que un render. `deadline` = cuenta atrás que da TR al login (120 s).
  const wait=useState({pr:null, deadline:0, busy:false, again:false, hidden:false, avisado:false, live:true, verify:null})[0];
  useEffect(function(){
    if(!bridge||!bridge.status) return;
    Promise.resolve(bridge.status()).then(function(r){ trLogStartupStatus(r);
      // `connected` del puente es «se conectó alguna vez» y solo lo borra Desconectar: con la sesión caducada, el formulario.
      if(r&&r.connected&&!trAuthExpiredSaved()) setConnected(true); }).catch(function(){});
    // Y si caduca con la ficha ya abierta (volver de conectar el banco lee TR detrás), también el formulario.
    const h=function(e){ if(e&&e.detail&&e.detail.connected===false&&trAuthExpiredSaved()) setConnected(false); };
    window.addEventListener("mc-tr-status",h);
    return function(){ window.removeEventListener("mc-tr-status",h); };
  },[]);
  // La tarjeta pinta una línea traducida; soporte recibe la operación y enums cerrados del `diag`.
  const fail=function(e,origin,code){ setBusy(false); setErr(true); setErrKey(trErrKey(e));
    trLogFailure(origin,code,e&&e.diag,origin==="tr_card_sync"?e:undefined); };
  // Normaliza el teléfono a formato internacional (TR exige +CC…). Sin prefijo → asume España (+34).
  const normPhone=function(p){
    let s=(p||"").replace(/[\s().-]/g,"");
    if(s.indexOf("+")===0) return s;
    if(s.indexOf("00")===0) return "+"+s.slice(2);
    if(s.length===9) return "+34"+s;            // móvil español típico
    return s.indexOf("+")===0?s:"+"+s;
  };
  const doSync=function(opts){
    opts=opts||{};
    setBusy(true); setErr(false); setErrKey(""); setStep("idle"); setDoneN(null);
    return Promise.resolve().then(function(){ return bridge.sync(); }).then(function(r){
      setBusy(false);
      if(r&&r.authExpired && !r.softFail && !r.wafBlocked){
        // Caducidad explícita (sin fallo temporal): al formulario con el teléfono ya puesto. Antes se
        // pedía pulsar «Desconectar» — que además borra el snapshot bueno (feedback 2026-07-17).
        setConnected(false); markTrAuthExpired(); setStep("idle");
        // Recién aprobado, «tu sesión caducó» no es verdad para quien acaba de entrar: que lo repita.
        if(opts.recien){ setErr(true); setErrKey("tr_err"); } else setExpired(true);
        trLogFailure("tr_card_sync","auth_expired",r.diag,r);
        return;
      }
      if(r&&(r.softFail||r.wafBlocked)){ fail(r,"tr_card_sync","soft_fail"); return; }   // anti-bot: sesión sigue, no pedir 2FA
      if(!r||!r.ok||!Array.isArray(r.positions)){ fail(r,"tr_card_sync","sync_invalid"); return; }
      // Tras verify el acuse ya salió; el botón Sync pide ack propio. Fallo → fail(), sin ack.
      markTrConnected(opts.ack?{ack:true}:undefined);
      const m={};
      r.positions.forEach(function(po){
        const sug=brokerSuggest(po, brkSyncCandidates(state.investments, "trade_republic"));
        // Sin cartera previa (usuario nuevo, p.ej. la pareja) el mapeo por defecto es CREAR la
        // posición: antes todo quedaba en "no tocar" y el botón se moría en "Aplicar a 0".
        if(sug) m[po.isin]=sug;
        else if(state.investments.length===0) m[po.isin]="__new";
      });
      setMap(m); setPositions(r.positions); setCash(r.cash!=null?r.cash:null); setStep("preview");
    },function(e){ fail(e,"tr_card_sync","sync_rejected"); }).catch(function(e){ fail(e,"tr_card_sync","client_error"); });
  };
  /* Volver a Fuvy (24/12): el aviso de «conectado» sale cuando la espera ve la aprobación, y Android puede
     congelar esa espera en cuanto Fuvy queda detrás, así que a veces no salía nunca. Por eso el camino de
     vuelta se deja puesto al irse, mientras aún se puede. Uno por intento. */
  const dejaVuelta=function(){ if(wait.hidden&&wait.pr&&!wait.avisado){ wait.avisado=true; trNotifyApproved("tr_notif_va"); } };
  /* De qué intento es cada respuesta (24/12). Cerrar la ficha no cancela: si se aprueba, se está conectado y se
     dice. Empezar otro o desconectar sí: lo que conteste el de antes ya no toca nada. Va en la función y no en
     `wait` porque al cerrar y volver a abrir la ficha es otra tarjeta. */
  const nuevoIntento=function(){ wait.pr=null; return TRSync.intento=(TRSync.intento||0)+1; };
  const doLogin=function(){
    if(!phone.trim()||!pin.trim()) return;
    const n=nuevoIntento();
    setBusy(true); setErr(false); setErrKey(""); wait.avisado=false;
    Promise.resolve().then(function(){ return bridge.login(Object.assign({phone:normPhone(phone),pin:pin.trim()},TR_V2_CLIENT)); }).then(function(r){
      if(n!==TRSync.intento) return;
      setBusy(false);
      if(!r||!r.ok){ fail(r,"tr_card_login","login_failed"); return; }
      try{ localStorage.setItem("mc_tr_phone", normPhone(phone)); }catch(e){}
      const f=r.flow==="push"||r.flow==="authenticator"?r.flow:"code", a=r.api==="v2"?"v2":"v1";
      setProcessId(r.processId||null); setFlow(f); setApi(a); setStep("code");
      // Sin código que teclear: se espera la aprobación en la app de TR sin otro toque.
      if(f==="push"){
        const cd=+r.countdown>0&&+r.countdown<=300?+r.countdown:120;
        wait.deadline=Date.now()+cd*1000;
        doVerify({processId:r.processId||null,flow:f,api:a});
      }
    }).catch(function(e){ if(n===TRSync.intento) fail(e,"tr_card_login","login_failed"); });
  };
  // `now` llega solo desde doLogin: el estado de React aún no tiene el processId recién creado.
  const doVerify=function(now){
    const pr=now&&now.flow?now:{processId:processId,flow:flow,api:api};
    const push=pr.flow==="push", w=wait;
    if(!push&&code.trim().length<4) return;
    // Una sola espera a la vez: si vuelve a primer plano con una en vuelo, se repite al acabar.
    if(push){ w.pr=pr; dejaVuelta(); if(w.busy){ w.again=true; return; } w.busy=true; w.again=false; }
    setBusy(true); setErr(false); setErrKey("");
    const t0=Date.now(), n=TRSync.intento;
    // Respuesta de un intento ya sustituido: solo deja paso a la espera del nuevo.
    const viejo=function(){ if(push) w.busy=false; if(n===TRSync.intento) return false; if(w.pr&&w.live&&!w.busy) wait.verify(w.pr); return true; };
    Promise.resolve().then(function(){ return bridge.verify(Object.assign({processId:pr.processId,code:push?"":code.trim(),flow:pr.flow,api:pr.api},TR_V2_CLIENT)); }).then(function(r){
      if(viejo()) return;
      // El sondeo nativo corta a los 75 s y TR da 120: se encadena hasta su cuenta atrás. El
      // «timeout» de seguridad del puente cuenta igual, porque salta si Android congeló Aely
      // mientras se aprobaba en TR, no porque TR haya dicho que no. Entre vueltas, al menos 2 s:
      // un puente que contestase `pending` al instante no debe convertirse en un bucle.
      const sigue=push&&r&&(r.pending||(!r.ok&&!r.diag&&/timeout/i.test(String(r.error||""))));
      const gap=Math.max(0,2000-(Date.now()-t0));
      if(sigue&&w.live&&(w.again||Date.now()+gap<w.deadline)){
        setTimeout(function(){ if(w.live&&w.pr===pr) wait.verify(pr); },gap); return;
      }
      // Aún sin aprobar en la app de TR: no es un fallo, se puede volver a esperar.
      if(r&&r.pending){ setBusy(false); setErr(true); setErrKey("tr_push_pending"); trLogFailure("tr_card_verify","login_pending",r.diag); return; }
      if(!r||!r.ok){
        if(push) w.pr=null;
        // Pasada la cuenta atrás, TR ya cerró el proceso: reintentar no sirve, toca conectar otra vez.
        if(push&&Date.now()>=w.deadline){ setBusy(false); setErr(true); setErrKey("tr_push_expired"); setStep("idle"); trLogFailure("tr_card_verify","verify_failed",r&&r.diag); return; }
        fail(r,"tr_card_verify","verify_failed"); return;
      }
      if(push){ w.pr=null; if(w.hidden) trNotifyApproved("tr_notif_ok"); }
      // Acuse visible al completar el 2FA (rechazo 4.19.0/tr-reactivo). doSync sin ack otra vez.
      markTrConnected({ack:true});
      if(!w.live) return;   // ficha cerrada: no hay dónde enseñar la lectura; la trae el siguiente «Actualizar»
      setConnected(true); setExpired(false); setCode(""); doSync({recien:true});
    }).catch(function(e){ if(viejo()) return; if(push) w.pr=null; fail(e,"tr_card_verify","verify_failed"); });
  };
  wait.verify=doVerify;
  // Volver de TR con el gesto atrás tiene que bastar: al recuperar el primer plano se comprueba
  // en el acto, sin pulsar «Ya lo he aprobado». La APK avisa por Capacitor además del navegador.
  useEffect(function(){
    const w=wait; w.live=true;
    const onState=function(vis){
      w.hidden=!vis;
      if(!vis) dejaVuelta();
      if(!vis||!w.pr) return;
      if(w.busy){ w.again=true; return; }
      wait.verify(w.pr);
    };
    const onVis=function(){ onState(document.visibilityState==="visible"); };
    document.addEventListener("visibilitychange", onVis);
    const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    let sub;
    if(A&&A.addListener){
      try{ sub=Promise.resolve(A.addListener("appStateChange", function(st){ if(st&&w.live) onState(!!st.isActive); })); sub.catch(function(){}); }catch(e){}
    }
    return function(){
      w.live=false;
      document.removeEventListener("visibilitychange", onVis);
      if(sub) sub.then(function(h){ return h&&h.remove&&h.remove(); }).catch(function(){});
    };
  },[]);
  const mappedN=positions?positions.filter(function(p){ return map[p.isin]; }).length:0;
  const apply=function(){
    const pos=positions, trCash=cash;
    set(function(s){
      const next=Object.assign({},s,{investments:s.investments.map(function(i){
        const po=pos.find(function(p){ return map[p.isin]===i.id; });
        if(!po) return i;
        // `brokerAt`: desde aquí la cifra es la de TR; un Round up avisado antes ya va dentro (`aplicarRecompensasTR`).
        const patch={shares:po.shares, isin:po.isin, brokerAt:Date.now()};
        // dato EN VIVO de TR (€). Si la posición se muestra en $, se convierte con el cambio del BCE.
        if(po.value!=null){ const native=fromEurAmt(po.value,i.cur||"EUR",state); if(native!=null) patch.value=native; }
        if(po.cost!=null){ const native=fromEurAmt(po.cost,i.cur||"EUR",state); if(native!=null) patch.cost=native; }
        return Object.assign({},i,patch);
      })});
      // Posiciones mapeadas a "__new" → se CREAN en Inversiones (usuario sin cartera previa).
      const created=pos.filter(function(p){ return map[p.isin]==="__new"; }).map(function(po){
        return { id:uid(), ent:"trade_republic", name:po.name||po.isin, isin:po.isin,
                 shares:po.shares, value:po.value!=null?po.value:0,
                 cost:po.cost!=null?po.cost:(po.value!=null?po.value:0), cur:"EUR" };
      });
      if(created.length) next.investments=next.investments.concat(created);
      // EFECTIVO de TR (availableCash), por la misma puerta que «Actualizar»: ancla su cuenta o la crea, y quita la
      // del banco. La copia que había aquí no sellaba la lectura, y a quien solo usa esta tarjeta su saldo le contaba
      // como escrito a mano. Sin efectivo no se sella nada: `applyTrCash` solo apunta que el puente no lo trae.
      return applyTrCash(trCash!=null && totals ? Object.assign(next,{lastTrSync:Date.now()}) : next,trCash,totals);
    });
    setDoneN(mappedN); setPositions(null); setStep("done");
  };
  const disconnect=function(){
    if(bridge&&bridge.logout){ Promise.resolve(bridge.logout()).catch(function(){}); }
    try{ localStorage.removeItem("mc_tr_phone"); localStorage.removeItem("_trAuthExpired"); }catch(e){}
    nuevoIntento();
    setConnected(false); trSignalStatus(false); setStep("idle"); setPositions(null); setPhone(""); setPin("");
  };
  const inpStyle={marginTop:8};
  const cap=!bridge&&typeof window!=="undefined"&&window.Capacitor;
  const ios=cap&&cap.getPlatform&&cap.getPlatform()==="ios";
  const body=!bridge
    ? React.createElement("div",{className:"alarmbox",style:{marginTop:0}},t(ios?"ios_tr_unavailable":"tr_web_only"))
    : React.createElement(React.Fragment,null,
        // (El párrafo tr_tos se fusionó en tr_hint el 2026-07-18: tres textos apilados en la
        //  tarjeta «quedaban raros» — feedback del rediseño de bancos.)
        !connected && step!=="code" && React.createElement(React.Fragment,null,
          expired && React.createElement("div",{className:"alarmbox",style:{marginTop:0,marginBottom:10}},t("tr_expired_re")),
          React.createElement("input",{className:"af-in",style:inpStyle,type:"tel",inputMode:"tel",placeholder:t("tr_phone_ph"),value:phone,onChange:function(e){ setPhone(e.target.value); }}),
          React.createElement("input",{className:"af-in",style:inpStyle,type:"password",inputMode:"numeric",placeholder:t("tr_pin_ph"),value:pin,onChange:function(e){ setPin(e.target.value); },onKeyDown:function(e){ if(e.key==="Enter"&&!busy) doLogin(); }}),
          // Antes de conectar: el aviso de TR llega en cuanto se manda, y quien no lo espera se pierde (24/12).
          React.createElement("div",{className:"hint tr-va",style:{marginTop:10}},t("tr_va")),
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:12},disabled:busy||!phone.trim()||!pin.trim(),onClick:doLogin}, busy?t("tr_connecting"):t("tr_connect"))
        ),
        step==="code" && flow==="push" && React.createElement(React.Fragment,null,
          React.createElement("div",{className:"hint",style:{marginTop:0}},t("tr_push_intro")),
          // Enlace y no JS: el toque del usuario es lo que deja a la WebView entregar la URL a Android.
          trIsApk() && React.createElement("a",{className:"btn btn-primary btn-block tr-open-app",href:TR_LAUNCH_URL,style:{marginTop:12,textDecoration:"none",boxSizing:"border-box"}},t("tr_open_app")),
          React.createElement("button",{className:"btn btn-block "+(trIsApk()?"btn-ghost":"btn-primary"),style:{marginTop:trIsApk()?8:12},disabled:busy,onClick:function(){ doVerify(); }}, busy?t("tr_push_waiting"):t("tr_push_retry"))
        ),
        step==="code" && flow!=="push" && React.createElement(React.Fragment,null,
          React.createElement("div",{className:"hint",style:{marginTop:0}},t(flow==="authenticator"?"tr_auth_intro":"tr_code_intro")),
          React.createElement("input",{className:"af-in num",style:Object.assign({},inpStyle,{letterSpacing:"0.3em",textAlign:"center",fontSize:20}),type:"tel",inputMode:"numeric",maxLength:6,placeholder:t("tr_code_ph"),value:code,onChange:function(e){ setCode(e.target.value.replace(/[^0-9]/g,"")); }}),
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:12},disabled:busy||code.trim().length<4,onClick:function(){ doVerify(); }}, busy?t("tr_verifying"):t("tr_verify"))
        ),
        connected && step!=="preview" && React.createElement(React.Fragment,null,
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:0},disabled:busy,onClick:function(){ doSync({ack:true}); }}, busy?t("tr_syncing"):t("tr_sync")),
          React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:8},onClick:disconnect},t("tr_disconnect"))
        ),
        step==="preview" && positions && React.createElement(React.Fragment,null,
          React.createElement("div",{className:"hint",style:{marginTop:6}}, tf("tr_preview",{n:positions.length})),
          cash!=null && React.createElement("div",{className:"hint"}, tf("tr_cash",{x:eur(cash)})),
          positions.map(function(po){
            return React.createElement("div",{key:po.isin,className:"row",style:{alignItems:"flex-start",flexDirection:"column",gap:6}},
              React.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",gap:10}},
                React.createElement("div",{style:{minWidth:0}},
                  React.createElement("div",{className:"rname"},po.name),
                  React.createElement("div",{className:"rsub"},po.isin)
                ),
                React.createElement("div",{className:"rval num"},
                  po.shares+" "+t("bi_shares"),
                  React.createElement("div",{className:"rsub"},eur(po.value!=null?po.value:0))
                )
              ),
              React.createElement("select",{className:"af-in",value:map[po.isin]||"",onChange:function(e){ const v=e.target.value; setMap(function(m){ const n=Object.assign({},m); n[po.isin]=v; return n; }); }},
                React.createElement("option",{value:""},t("bi_notouch")),
                React.createElement("option",{value:"__new"},t("tr_createnew")),
                state.investments.map(function(i){ return React.createElement("option",{key:i.id,value:i.id}, i.name+(i.cur==="USD"?" ($)":"")); })
              )
            );
          }),
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:12},disabled:mappedN===0,onClick:apply},tf("tr_apply",{n:mappedN})),
          React.createElement("div",{className:"hint"},t("tr_apply_hint"))
        ),
        doneN!=null && React.createElement("div",{className:"hint",style:{color:"var(--mint)",fontWeight:700}},tf("tr_done",{n:doneN})),
        err && React.createElement("div",{className:"alarmbox",style:{marginTop:10}}, t(errKey||"tr_err"))
      );
  // Vive dentro de la ficha de Trade Republic (D1): cabecera y estado son de la ficha.
  return React.createElement("div",{className:"bk-flow","data-broker-flow":"trade_republic"},
    !connected && React.createElement("div",{className:"hint",style:{marginTop:0,marginBottom:8}},t("tr_hint")),
    body
  );
}

/* ============================================================
   BRÓKERS POR CONEXIÓN — IBKR (Flex) y Kraken (solo lectura), 19/11/2026.
   ============================================================
   Vive aparte y entra en Conexiones con UNA línea (`BrokerApiSection`): la pantalla de bancos se
   está rehaciendo en otra ronda y esto tiene que encajar sin tocar su acceso ni sus tarjetas.
   Alta en una hoja con dos campos y los pasos plegados; la primera lectura siempre pasa por la
   vista previa de la 243 (`BrokerFilePreview` en modo `api`). Las siguientes las hace
   `runBrokerSync` sola (App), y lo nuevo se queda propuesto aquí hasta que se revisa. */
var BRK_API_UI={
  ibkr:{ need:"bx_ibkr_need", steps:"bx_ibkr_steps", a:"bx_ibkr_a", b:"bx_ibkr_b", bMode:"numeric", phA:"bx_ph_token", phB:"bx_ph_query", url:"https://www.interactivebrokers.com/" },
  kraken:{ need:"bx_kraken_need", steps:"bx_kraken_steps", a:"bx_kraken_a", b:"bx_kraken_b", bMode:"text", phA:"bx_ph_paste", phB:"bx_ph_paste", url:"https://www.kraken.com/" },
  // DEGIRO (pieza 7): login en el móvil. Código de 2FA si lo pide; la semilla y «Recordar» son opcionales.
  degiro:{ need:"bx_degiro_need", steps:"bx_degiro_steps", a:"bx_degiro_a", b:"bx_degiro_b", bMode:"text", bType:"password", phA:"bx_degiro_a", phB:"bx_degiro_b",
    c:"bx_degiro_c", d:"bx_degiro_d", remember:"bx_degiro_rem", safe:"bx_degiro_safe", url:"https://trader.degiro.nl/" }
};
/* Hoja de alta (filtro de diseño 19/11): `.tabsheet` como el resto de hojas de la casa, cabecera
   con la ✕ a la derecha, cuerpo que DESPLAZA y el botón fijo abajo. En la primera versión el botón
   vivía dentro del cuerpo y con letra Enorme quedaba cortado por la mitad. Los pasos empiezan
   plegados en una línea: quien ya tiene la clave no tiene por qué leerlos. */
function BrokerApiSheet({ent, onClose, onDone}){
  const ui=BRK_API_UI[ent];
  const [a,setA]=useState(""), [b,setB]=useState(""), [c,setC]=useState(""), [d,setD]=useState(""), [rem,setRem]=useState(false);
  const [busy,setBusy]=useState(false), [err,setErr]=useState("");
  const [steps,setSteps]=useState(false);
  const sh=useSheetSwipe(true, onClose, {nativeScroll:true});
  useBackClose(true, sh.close);
  const go=function(){
    if(busy) return;
    setBusy(true); setErr("");
    brkConnect(ent, {a:a.trim(), b:ui.bType?b:b.trim(), c:c.trim(), d:d.trim(), remember:rem}).then(function(r){
      setBusy(false);
      if(r&&r.ok&&r.sync){ setA(""); setB(""); setC(""); setD(""); sh.close(); onDone(r.sync); return; }
      setErr(t(brkApiErr(r&&r.code)));
    }).catch(function(e){ setBusy(false); setErr(t(bankRateLimited(e)?"bx_e_rate":"bx_e_error")); });
  };
  // Título con el nombre corto («Conectar IBKR»): el largo partía en tres renglones con letra Enorme.
  const label=entOf(ent).short||entOf(ent).label;
  const campo=function(k, lab, ph, mode, val, setVal, type){
    return React.createElement("label",{className:"bx-field"}, t(lab),
      React.createElement("input",{className:"af-in bx-in",value:val,"data-bx":k,placeholder:t(ph),inputMode:mode,type:type||"text",autoComplete:"off",autoCapitalize:"off",spellCheck:false,onChange:function(e){ setVal(e.target.value); }}));
  };
  return ReactDOM.createPortal(React.createElement("div",{className:"v4-sheet-back bx-sheet-back",onClick:sh.close},
    React.createElement("div",Object.assign({className:"tabsheet bx-sheet","data-broker-api-sheet":ent,role:"dialog","aria-modal":"true","aria-label":tf("bx_connect_title",{x:label}),ref:sh.sheetRef,onClick:function(e){ e.stopPropagation(); }},sh.sheetTouch),
      React.createElement("div",{className:"v4-sheet-handle"}),
      React.createElement("div",{className:"bx-head"},
        React.createElement(Mono,{ent:ent,size:40}),
        React.createElement("h2",{className:"serif"}, tf("bx_connect_title",{x:label})),
        React.createElement("button",{type:"button",className:"bx-x","aria-label":t("au_close"),onClick:sh.close},"✕")),
      React.createElement("div",{className:"bx-body"},
        React.createElement("div",{className:"hint",style:{marginTop:0}}, t(ui.need)),
        React.createElement("button",{type:"button",className:"bx-steps-btn","data-act":"bx-steps","aria-expanded":steps?"true":"false",onClick:function(){ setSteps(!steps); }},
          React.createElement("span",{"aria-hidden":"true",className:"bx-caret"+(steps?" open":"")},"›"), t("bx_steps_btn")),
        steps && React.createElement("ol",{className:"bx-steps bf-in"},
          (t(ui.steps)||[]).map(function(st,i){ return React.createElement("li",{key:i}, st); })),
        steps && React.createElement("a",{className:"bx-open",href:ui.url,target:"_blank",rel:"noopener noreferrer"}, tf("bx_open",{x:entOf(ent).short||label})+" ↗"),
        campo("a", ui.a, ui.phA, "text", a, setA),
        campo("b", ui.b, ui.phB, ui.bMode, b, setB, ui.bType),
        ui.c && campo("c", ui.c, ui.c, "numeric", c, setC),
        ui.d && campo("d", ui.d, ui.d, "text", d, setD),
        ui.remember && React.createElement("label",{className:"bx-field",style:{flexDirection:"row",alignItems:"center",gap:8}},
          React.createElement("input",{type:"checkbox",checked:rem,"data-bx":"rem",onChange:function(e){ setRem(e.target.checked); }}), t(ui.remember)),
        err && React.createElement("div",{className:"alarmbox",role:"alert"}, err)),
      React.createElement("div",{className:"bx-foot"},
        React.createElement("button",{type:"button",className:"btn btn-primary btn-block","data-act":"bx-connect",disabled:busy||!a.trim()||!b.trim(),onClick:go}, busy?t("bx_connecting"):t("bx_connect")),
        React.createElement("div",{className:"hint bx-safe"}, t(ui.safe||"bx_safe"))))
  ), document.body);
}
/* Tarjeta: el logo de la casa (`Mono`, el mismo de las filas de bancos), el nombre y UNA cosa a la
   derecha. Sin conectar, el botón «Conectar» y nada más: el subtítulo «conectar» repetía el botón
   y la flecha de plegar no tenía nada que enseñar (filtro de diseño 19/11). Conectada, su estado
   y el acordeón con Actualizar / Revisar / Desconectar. */
function BrokerApiCard({state, set, ent, link, open, onToggle, reload, pide}){
  const [sheet,setSheet]=useState(false);
  // La baldosa de Conectar (D1) pide abrir la hoja de alta: cada toque trae un número nuevo, así
  // que volver a tocarla tras cerrar la hoja la reabre.
  useEffect(function(){ if(pide){ setErr(""); setSheet(true); } },[pide]);
  const [preview,setPreview]=useState(null);   // {parsed, map, gone}
  const [busy,setBusy]=useState("");
  const [msg,setMsg]=useState("");
  const [err,setErr]=useState("");
  const meta=(state.brokerApi||{})[ent]||null;
  const st=link&&link.status;
  const label=entOf(ent).label, short=entOf(ent).short||label;
  const pend=(meta&&meta.pend)||[];
  /* La vista previa: casa por ISIN o símbolo del mismo bróker y, si no, «no tocar». Solo cuando
     no hay NADA en tu cartera a lo que pudiera ir (ni de este bróker ni manual) sale «crear» de
     serie: si no, el usuario se quedaba ante «Aplicar a 0» sin salida (filtro de diseño 19/11). Es
     la misma regla del importador de Revolut con la cartera vacía. Aplicar sigue siendo cosa suya. */
  const openPreview=function(parsed){
    const nada=!(state.investments||[]).some(function(i){ return brkTargetOk(i, ent); });
    const m={}; parsed.positions.forEach(function(po){ m[po.key]=brkSuggest(po, state.investments, ent)||(nada?"__new":""); });
    setPreview({parsed:parsed, map:m, gone:{}});
  };
  /* Lectura de una respuesta del servidor: sin primera revisión, vista previa; con ella, al día sola. */
  const take=function(res){
    const parsed=brkApiSnapshot(res);
    if(!parsed){ setErr(t(brkApiErr(res&&res.code))); return; }
    if(!meta||!Array.isArray(meta.known)){ openPreview(parsed); return; }
    set(function(s){ const r=brkApiAuto(s, ent, parsed); return r?r.s:s; });
    setMsg(tf("bx_done",{x:short}));
  };
  const sync=function(){
    if(busy) return;
    setBusy("sync"); setErr(""); setMsg("");
    brkSync(ent, true).then(function(res){ setBusy(""); if(res&&res.authExpired) reload(); take(res); })
      .catch(function(e){ setBusy(""); setErr(t(bankRateLimited(e)?"bx_e_rate":"bx_e_error")); });
  };
  const disconnect=function(){
    askConfirm({ title:tf("bx_remove_q",{x:label}), sub:tf("bx_remove_sub",{x:label}), ok:t("bx_remove"), danger:true }).then(function(yes){
      if(!yes) return;
      setBusy("rm");
      brkDisconnect(ent).then(function(){ setBusy(""); reload(); }).catch(function(){ setBusy(""); setErr(t("bx_e_error")); });
    });
  };
  const fmt=function(x){ try{ return new Date(x).toLocaleString(loc(),{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}); }catch(e){ return ""; } };
  const activa=st==="active";
  // Mientras se revisa la primera lectura la cabecera no dice nada: lo dice la vista previa.
  // Lo decide `brkApiEstado` (pieza 5): aviso del token, caducada con la fecha de los datos, etc.
  const est=preview?null:brkApiEstado(link, meta, Date.now());
  const fx=function(x){ return /^\d{4}-\d{2}-\d{2}$/.test(String(x||""))?new Date(x+"T12:00").toLocaleDateString(loc(),{day:"numeric",month:"short"}):fmt(x); };
  const sub=est?tf(est.k,{n:est.n,x:est.k.indexOf("bx_new")===0?short:fx(est.x)}):null;
  const tok=!!est&&est.k.indexOf("bx_tok")===0;
  // Se pliega solo lo conectado. Durante la vista previa no: ahí se está decidiendo algo y la flecha
  // invitaba a cerrarlo a medias.
  const plegable=!!link&&!preview;
  const head=React.createElement("div",Object.assign({className:"bx-card-h"}, plegable?{role:"button",tabIndex:0,"aria-expanded":open?"true":"false",
      onClick:onToggle, onKeyDown:function(e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); onToggle(); } }}:{}),
    React.createElement(Mono,{ent:ent,size:40}),
    React.createElement("div",{className:"bx-card-t"},
      React.createElement("div",{className:"nm"}, label),
      sub && React.createElement("div",{className:"meta"+(est.warn?" bx-warn":"")}, sub)),
    !link && !preview && React.createElement("button",{type:"button",className:"btn btn-primary bx-cta","data-act":"bx-open",onClick:function(){ setErr(""); setSheet(true); }}, t("bx_connect")),
    plegable && React.createElement("span",{"aria-hidden":"true",className:"bx-chev"+(open?" open":"")},"▾"));
  const cardProps={className:"bx-card","data-broker-api":ent};
  // Con `key`: al conectar, la tarjeta cambia de forma mientras la hoja aún baja, y sin ella React la
  // montaba otra vez (volvía a subir, vacía).
  const hoja=sheet && React.createElement(BrokerApiSheet,{key:"hoja", ent:ent, onClose:function(){ setSheet(false); },
    onDone:function(res){ reload(); if(!open) onToggle(); take(res); }});
  const errBox=err && React.createElement("div",{className:"alarmbox",role:"alert",style:{marginTop:10}}, err);
  if(!preview&&!(link&&open)) return React.createElement("div",cardProps, head, errBox, hoja);
  const mb={flex:"1 1 auto",minWidth:0,minHeight:44,background:"var(--sur)",border:"1px solid var(--line-soft)",color:"var(--text)",borderRadius:12,padding:"10px 12px",fontSize:13,fontWeight:700,cursor:"pointer"};
  let body;
  if(preview){
    const p=preview.parsed, map=preview.map;
    const mappedN=p.positions.filter(function(x){ return map[x.key]; }).length;
    const goneList=p.snapshot?brkGoneOf(state.investments, ent, p.positions, map, p.present).filter(function(i){ return !i.fileGone; }):[];
    const goneMark={}; goneList.forEach(function(i){ if(preview.gone[i.id]!=="") goneMark[i.id]=1; });
    const goneN=Object.keys(goneMark).length;
    body=React.createElement(BrokerFilePreview,{parsed:p, ent:ent, state:state, map:map, api:true,
      setMap:function(f){ setPreview(function(pv){ return Object.assign({},pv,{map:typeof f==="function"?f(pv.map):f}); }); },
      goneList:goneList, gone:preview.gone, setGone:function(f){ setPreview(function(pv){ return Object.assign({},pv,{gone:typeof f==="function"?f(pv.gone):f}); }); },
      mappedN:mappedN, goneN:goneN, natAmt:function(n,cur){ return n==null?"—":NF.format(n)+" "+(cur||"EUR"); },
      apply:function(){ set(function(s){ return brkApiReview(s, ent, p, map, goneMark); }); setPreview(null); setMsg(tf("bx_done",{x:short})); },
      // Cancelar no decide nada: lo propuesto sigue esperando y la primera lectura se puede repetir.
      cancel:function(){ setPreview(null); }});
  } else if(activa){
    body=React.createElement(React.Fragment,null,
      (!meta||!Array.isArray(meta.known)) && React.createElement("div",{className:"hint",style:{marginTop:0}}, t("bx_first")),
      tok && React.createElement("button",{type:"button",className:"btn btn-primary btn-block",style:{minHeight:44,marginBottom:8},"data-act":"bx-open",onClick:function(){ setErr(""); setSheet(true); }}, t("bx_reconnect")),
      pend.length>0 && React.createElement("button",{type:"button",className:"btn btn-primary btn-block",style:{minHeight:44,marginBottom:8},"data-act":"bx-review",
        onClick:function(){ openPreview({positions:pend, present:[], cash:[], warnings:[], snapshot:false, to:meta.asOf||null}); }},
        tf(pend.length===1?"bx_review_one":"bx_review_n",{n:pend.length})),
      React.createElement("div",{className:"bk-actions",style:{marginTop:4}},
        React.createElement("button",{type:"button",style:mb,"data-act":"bx-sync",disabled:!!busy,onClick:sync}, busy==="sync"?t("bx_syncing"):(!meta||!Array.isArray(meta.known)?t("bx_first_btn"):t("bx_sync"))),
        React.createElement("button",{type:"button",style:Object.assign({},mb,{color:"var(--muted)",flex:"0 0 auto"}),"data-act":"bx-remove",disabled:!!busy,onClick:disconnect}, t("bx_remove"))));
  } else {
    body=React.createElement(React.Fragment,null,
      link.last_code && React.createElement("div",{className:"alarmbox",style:{marginTop:0,marginBottom:8}}, t(brkApiErr(link.last_code))),
      React.createElement("button",{type:"button",className:"btn btn-primary btn-block",style:{minHeight:48},"data-act":"bx-open",onClick:function(){ setErr(""); setSheet(true); }}, t("bx_reconnect")),
      React.createElement("button",{type:"button",className:"btn btn-ghost btn-block",style:{minHeight:44,marginTop:8},disabled:!!busy,onClick:disconnect}, t("bx_remove")));
  }
  return React.createElement("div",cardProps, head,
    React.createElement("div",{className:"bx-card-b bf-in"}, body),
    errBox,
    msg && !preview && React.createElement("div",{className:"hint",style:{color:"var(--mint)",fontWeight:700,marginTop:8}}, msg),
    hoja);
}
/* La entrada en Conexiones. Una tarjeta por bróker que uses (su chip encendido) o que ya tengas
   conectado; el estado sale de `broker_links` (solo columnas de estado: nunca la clave). */
function BrokerApiSection({state, set, brokersOn, openBank, setOpenBank}){
  const [links,setLinks]=useState(null);
  /* La hoja Conectar de «Mis bancos» (D1, 19/11) no conoce este código: sus baldosas de IBKR y
     Kraken lanzan `mc-open-broker-api` y aquí se atiende. Sin esto la baldosa cerraba Conectar y no
     pasaba nada. Ya conectado, se despliega su tarjeta; si no, se abre la hoja de alta. */
  const [pide,setPide]=useState(null);   // {ent, n}
  const linksRef=useRef(null); linksRef.current=links;
  useEffect(function(){
    const h=function(e){
      const ent=e&&e.detail&&e.detail.ent;
      if(BRK_API.indexOf(ent)<0) return;
      if((linksRef.current||[]).some(function(l){ return l.broker===ent; })){ setOpenBank("bx:"+ent); return; }
      setPide({ent:ent, n:Date.now()});
    };
    window.addEventListener("mc-open-broker-api",h);
    return function(){ window.removeEventListener("mc-open-broker-api",h); };
  },[]);
  const reload=function(){
    if(!cloud.enabled()){ setLinks([]); return; }
    brkLinks().then(function(r){ setLinks(Array.isArray(r)?r:[]); }).catch(function(){ setLinks([]); });
  };
  useEffect(reload,[]);
  if(!cloud.enabled()) return null;
  return React.createElement(React.Fragment,null, BRK_API.map(function(ent){
    const link=(links||[]).find(function(l){ return l.broker===ent; })||null;
    const pedida=!!pide && pide.ent===ent;
    if(ent==="degiro" && !dgBridge()) return null;   // solo en la APK con el plugin: sin él DEGIRO no tiene entrada (no se ofrece fichero)
    if(!link && !pedida && (brokersOn||[]).indexOf(ent)<0) return null;
    const k="bx:"+ent;
    return React.createElement(BrokerApiCard,{key:ent, ent:ent, state:state, set:set, link:link, reload:reload, pide:pedida?pide.n:0,
      open:openBank===k, onToggle:function(){ setOpenBank(openBank===k?"":k); }});
  }));
}

function InvRows({items, st, fmt, editing, showCost, draft, setF, onSell, onDelete, onValue}){
  const eurVal=(it)=> invValueEur(it, st);
  const show=fmt||eur;   // moneda local de la tab (fallback a €)
  return items.map(function(it){
    // Solo se toca lo que no tiene cotización: con ticker el valor lo pone el precio y lo
    // tecleado se perdería en la siguiente actualización.
    const tap=!editing&&onValue&&!it.ticker;
    return React.createElement(tap?"button":"div",Object.assign({className:"row"+(tap?" inv-row-tap":""),key:it.id,"data-inv-position":it.id},
      tap?{type:"button",onClick:function(){ onValue(it); }}:null),
      React.createElement("div",{className:"rl"},
        React.createElement(LogoInv,{nombre:it.name,ent:it.ent,kind:it.kind,size:38}),
        React.createElement("div",null,
          React.createElement("div",{className:"rname"},it.name),
          React.createElement("div",{className:"rsub"}, entOf(it.ent).label + (it.cur==="USD"?" \u00b7 USD":"")),
          // «Vender» no en lo que el fichero ya da por vendido: vale 0 en los totales y la venta saldría a 0 €.
          editing && !it.fileGone && React.createElement("button",{type:"button",className:"inv-row-action",style:{color:"#9BD0E0"},onClick:function(){ onSell(it); }},t("inv_sold_part")),
          editing && React.createElement("button",{type:"button",className:"inv-row-action",style:{color:"var(--coral)",marginLeft:12},onClick:function(){ onDelete(it); }},"🗑 "+t("inv_delete"))
        )
      ),
      editing
        ? React.createElement("div",{className:"editpair"},
            React.createElement("label",null, React.createElement("span",null, t("inv_value")+" "+(it.cur||"EUR")),
              React.createElement("input",{className:"num",value:(draft[it.id]||{}).value,inputMode:"decimal",onFocus:e=>e.target.select(),onChange:e=>setF(it.id,"value",e.target.value)})),
            showCost && React.createElement("label",null, React.createElement("span",null,t("inv_invested")),
              React.createElement("input",{className:"num",value:(draft[it.id]||{}).cost,inputMode:"decimal",onFocus:e=>e.target.select(),onChange:e=>setF(it.id,"cost",e.target.value)}))
          )
        : React.createElement("div",{className:"rval num"}, fxAmountText(it.value,it.cur,st,show),
            (function(){
              if(it.value==null||it.value===""||!isFinite(Number(it.value))) return null;
              const cost=invCostEur(it,st);
              if(!(cost>0)||eurVal(it)==null) return null;   // sin coste conocido no se inventa una rentabilidad
              const gain=eurVal(it)-cost;
              const pl=gain/cost*100;
              const gainShown=Math.abs(gain)<0.005?0:gain;
              const plShown=Math.abs(pl)<0.005?0:pl;
              // La portada de Cartera tiene que dejar comparar importe y porcentaje de un vistazo
              // (feedback 18/9); ambos salen de los conversores contables en €, no del valor crudo.
              return React.createElement("div",{className:"rvsub"+(gainShown<0?" neg":"")},
                (gainShown>=0?"+":"−")+show(Math.abs(gainShown))+" · "+
                (plShown>=0?"+":"−")+NF.format(Math.abs(plShown))+"%");
            })())
    );
  });
}

/* Calculadora de proyección estilo TR/Revolut: slider de aporte + banda de rango. */
function Projection({invested, defMonthly, state, currency, fmt, fmt0}){
  const [monthly,setMonthly]=useState(Math.max(0,Math.min(3000,Math.round((defMonthly!=null?defMonthly:500)/50)*50)));
  const [rate,setRate]=useState("7");
  const [years,setYears]=useState("20");
  const calc=useMemo(function(){
    const P=monthly;
    const ann=parseFloat(String(rate).replace(',','.'))||0;
    const Y=Math.max(1,Math.min(50,parseInt(years)||1));
    const init=invested||0;
    const serie=function(a){ const r=a/100/12, out=[]; for(let yy=0;yy<=Y;yy++){ const m=yy*12; out.push(init*Math.pow(1+r,m)+(r>0?P*((Math.pow(1+r,m)-1)/r):P*m)); } return out; };
    const mid=serie(ann), opt=serie(ann+2), pes=serie(Math.max(0,ann-2)), ap=[];
    for(let yy=0;yy<=Y;yy++) ap.push(init+P*12*yy);
    return {Y:Y, mid:mid, opt:opt, pes:pes, ap:ap, fv:mid[mid.length-1], aportado:ap[ap.length-1]};
  },[monthly,rate,years,invested]);

  const W=340,H=176, mL=4,mR=46,mT=10,mB=22, N=calc.mid.length, pw=W-mL-mR, ph=H-mT-mB;
  const max=calc.opt[calc.opt.length-1]||1;
  const X=function(i){ return mL+(i/(N-1))*pw; };
  const Yc=function(v){ return mT+ph-(v/max)*ph; };
  const poly=function(arr){ return arr.map(function(v,i){ return X(i)+","+Yc(v); }).join(" "); };
  let bandTop=calc.opt.map(function(v,i){ return X(i)+","+Yc(v); }).join(" L ");
  let bandBot=[]; for(let i=N-1;i>=0;i--) bandBot.push(X(i)+","+Yc(calc.pes[i]));
  const band="M "+bandTop+" L "+bandBot.join(" L ")+" Z";
  const startYear=new Date().getFullYear();
  // La serie y el deslizador conservan EUR; solo la presentación cambia de moneda.
  const kfmt=function(v){ const n=fromEurAmt(v,currency,state), sym=CUR_SYM[currency]||currency; return n==null?"—":n>=1000?(Math.round(n/1000)+"K "+sym):(Math.round(n)+" "+sym); };
  const ticks=[]; for(let i=1;i<=5;i++) ticks.push(max*i/5);
  const xl=[]; const st=4; for(let i=0;i<=st;i++){ const yi=Math.round(calc.Y/st*i); xl.push({i:yi,t:String(startYear+yi)}); }
  const inp={width:"100%",padding:"9px 8px",borderRadius:"10px",border:"1px solid var(--line-soft)",background:"var(--bg)",color:"var(--text)",fontSize:"15px",boxSizing:"border-box",textAlign:"center"};
  const lbl={fontSize:11,color:"var(--muted-2)",fontWeight:700,marginBottom:3,textAlign:"center"};
  const dot=function(c){ return React.createElement("span",{style:{width:9,height:9,borderRadius:2,background:c,display:"inline-block",marginRight:5}}); };

  // El principal conserva totals.invested; sin cambio de destino no se relabelan euros.
  if(invested==null||fxRateOf(currency,state)==null) return React.createElement("div",{className:"hint",role:"status"},"— · "+t("fx_no_rate"));
  return React.createElement("div",null,
    React.createElement("div",{style:{display:"flex",gap:20,marginBottom:10}},
      React.createElement("div",null,
        React.createElement("div",{style:{fontSize:12,color:"var(--muted)"}}, dot("var(--mint)"),t("pj_projvalue")),
        React.createElement("div",{className:"serif num",style:{fontSize:22}}, fmt0(calc.fv))),
      React.createElement("div",null,
        React.createElement("div",{style:{fontSize:12,color:"var(--muted)"}}, dot("#2f6b4a"),t("pj_contrib")),
        React.createElement("div",{className:"serif num",style:{fontSize:22,color:"var(--muted)"}}, fmt0(calc.aportado)))
    ),
    React.createElement("svg",{viewBox:"0 0 "+W+" "+H,style:{width:"100%",height:"auto",display:"block"}},
      ticks.map(function(t,i){ return React.createElement("g",{key:i},
        React.createElement("line",{x1:mL,y1:Yc(t),x2:mL+pw,y2:Yc(t),stroke:"var(--line-soft)",strokeWidth:"1"}),
        React.createElement("text",{x:mL+pw+5,y:Yc(t)+3,fontSize:"9",fill:"var(--muted-2)"}, kfmt(t))); }),
      React.createElement("path",{d:band,fill:"rgba(95,208,138,.13)"}),
      React.createElement("polyline",{points:poly(calc.ap),fill:"none",stroke:"#2f6b4a",strokeWidth:"2"}),
      React.createElement("polyline",{points:poly(calc.mid),fill:"none",stroke:"var(--mint)",strokeWidth:"2.6"}),
      React.createElement("circle",{cx:X(N-1),cy:Yc(calc.fv),r:"3.6",fill:"var(--mint)"}),
      React.createElement("circle",{cx:X(N-1),cy:Yc(calc.aportado),r:"3.6",fill:"#2f6b4a"}),
      xl.map(function(o,i){ return React.createElement("text",{key:i,x:X(o.i),y:H-6,fontSize:"9",fill:"var(--muted-2)",textAnchor:i===0?"start":(i===xl.length-1?"end":"middle")}, o.t); })
    ),
    React.createElement("div",{style:{marginTop:14}},
      React.createElement("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:5}},
        React.createElement("span",{style:{fontSize:13,color:"var(--muted)",fontWeight:600}},t("pj_monthly")),
        React.createElement("span",{className:"num",style:{fontWeight:700,fontSize:17}}, fmt0(monthly))),
      React.createElement("input",{type:"range",min:"0",max:"3000",step:"50",value:monthly,onChange:function(e){ setMonthly(parseInt(e.target.value)); },onTouchStart:function(e){e.stopPropagation();},onTouchMove:function(e){e.stopPropagation();},style:{width:"100%",accentColor:"#5FD08A"}})
    ),
    React.createElement("div",{style:{display:"flex",gap:8,marginTop:12}},
      React.createElement("div",{style:{flex:1}},React.createElement("div",{style:lbl},t("pj_rate")),React.createElement("input",{style:inp,inputMode:"decimal",value:rate,onChange:function(e){setRate(e.target.value);}})),
      React.createElement("div",{style:{flex:1}},React.createElement("div",{style:lbl},t("pj_years")),React.createElement("input",{style:inp,inputMode:"numeric",value:years,onChange:function(e){setYears(e.target.value);}}))
    ),
    React.createElement("div",{style:{display:"flex",justifyContent:"space-between",marginTop:12}},
      React.createElement("span",{style:{fontSize:12,color:"var(--muted)"}},tf("pj_gain",{y:calc.Y})),
      React.createElement("span",{style:{fontSize:14,color:"var(--mint)",fontWeight:700}},"+"+fmt0(calc.fv-calc.aportado))),
    React.createElement("div",{className:"hint",style:{marginTop:8}},tf("pj_hint",{x:fmt0(invested)}))
  );
}

/* A QUÉ POSICIÓN VA CADA AVISO DE TR (16/11/2026): un grupo para el Round up y otro para el Saveback,
   con el logo de cada posición. Tocar la elegida la quita (se apunta igual, sin sumar a ninguna).
   Escribe en la cuenta de TR, que es donde lo lee `destinoRecompensa`. Solo posiciones de TR
   (`posicionesTR`): TR no puede invertir el redondeo en un fondo de otro bróker, y el filtro de
   diseño 237 lo vio ofreciendo uno de MyInvestor, escondido al final de una fila con scroll. Ahora
   es una lista a todo el ancho, con el nombre entero y ✓ en la elegida. */
function DestinoRecompensas({state,set}){
  // El banco de la tarjeta que lo pinta (#754-3): sus posiciones y su cuenta.
  const ent=arguments[0].ent;
  const tr=ent ? cuentaRecompensa(state, ent) : null;
  const pos=posicionesRecompensa(state, ent);
  if(!tr || !pos.length) return null;
  const pon=function(patch){ set(function(s){ return Object.assign({},s,{accounts:s.accounts.map(function(a){ return a.id===tr.id?Object.assign({},a,patch):a; })}); }); };
  const grupo=function(k){
    const actual=destinoRecompensa(state, k, ent), campo=k==="roundup"?"rewardInv":"savebackInv";
    return React.createElement("div",{key:k,className:"rw-dest","data-rw":k},
      React.createElement("div",{className:"mlabel rw-dest-t"}, t(k==="roundup"?"rw_ru":"rw_sb")),
      pos.map(function(i){
        const on=!!actual && actual.id===i.id;
        return React.createElement("button",{key:i.id,type:"button",className:"rw-opt"+(on?" on":""),"aria-pressed":on,
          onClick:function(){ const p={}; p[campo]=on?"":i.id; pon(p); }},
          React.createElement(LogoInv,{nombre:i.name,ent:i.ent,kind:i.kind,size:20}),
          React.createElement("span",{className:"rw-opt-nm"}, i.name),
          React.createElement("span",{className:"rw-opt-ck","aria-hidden":true}, on?"✓":""));
      }));
  };
  return React.createElement("div",{className:"rw-dests"}, grupo("roundup"), grupo("saveback"));
}

/* ROUND UP Y SAVEBACK DE CUALQUIER BANCO (#754-3, 04/12/2026): va DENTRO de la ficha desplegada de
   cada bróker (`ent`), con lo de su cuenta. Las cifras estimadas del mes, el plan, el interés y el
   total solo los mueve la cuenta de gasto diario (la que usan el saldo y el cierre de mes): en las
   demás se elige si hay Round up, Saveback o ambos, y a qué posición va. Sin `ent`, la de gasto. */
function InvestmentRewards({state,set,ent}){
  const trAcc=ent ? cuentaRecompensa(state, ent) : state.accounts.find(function(a){ return a.spendFrom; });
  const gasto=!!(trAcc&&trAcc.spendFrom);
  const monthStartMs=+startOfMonth();
  // Cartera permanece montada aunque no sea la pestaña visible. Antes este cálculo solo vivía
  // dentro de Herramientas; al traerlo a la portada no podemos recorrer todo el histórico en cada
  // render. La referencia de expenses solo cambia cuando de verdad cambia el historial.
  const rewardsAuto=useMemo(function(){
    // `hay`: TR ya avisó de lo real este mes; entonces lo tecleado a mano no manda (`recompensasEstimadas`).
    const d=new Date(monthStartMs);
    return Object.assign({hay:trAcc?recompensasReales(state, trAcc.ent, monthStartMs, +new Date(d.getFullYear(), d.getMonth()+1, 1)).hay:{}}, recompensasDelMes(state, trAcc, monthStartMs));
  },[state.expenses,state.fixed,state.oneoffs,state.reciboNo,monthStartMs,trAcc&&trAcc.roundup,trAcc&&trAcc.saveback]);
  if(!trAcc) return null;
  const esEsta=function(a){ return trAcc.id!=null ? a.id===trAcc.id : (a.ent===trAcc.ent && !!a.spendFrom===gasto); };
  const setTr=function(patch){ set(function(s){ return Object.assign({},s,{accounts:s.accounts.map(function(a){ return esEsta(a)?Object.assign({},a,patch):a; })}); }); };
  const setTot=function(v){ set(function(s){ return Object.assign({},s,{trRewardsTotal:v}); }); };
  const numOrNull=function(v){ v=String(v).trim(); return v===""?null:(parseFloat(v.replace(',','.'))||0); };
  const mult=trAcc.roundup||0;
  const ruAuto=rewardsAuto.ru, sbAuto=rewardsAuto.sb;
  const tot=state.trRewardsTotal||0;
  const iv=state.investments.find(function(i){ return i.id===trAcc.rewardInv; });
  const invName=iv?iv.name:t("ru_pick");
  /* La cabecera dice adónde va: «desactivado» con un destino elegido se contradecía (filtro de
     diseño 237, F3). «Desactivado» solo sin destino, sin multiplicador y sin Saveback. */
  const dRu=destinoRecompensa(state,"roundup",trAcc.ent);
  const sub=dRu?tf("ru_sub_dest",{name:dRu.name}):mult>0?tf("ru_sub_on",{m:mult}):trAcc.saveback?t("rw_sb"):t("ru_sub_off");
  const activo=!!(dRu||mult>0||trAcc.saveback);
  return React.createElement(CollapsibleCard,{title:SIMPLEMODE?t("ru_title_simple"):t("ru_title"),sub:SIMPLEMODE?t("ru_sub_simple"):sub,dot:activo?"var(--tan)":"var(--muted-2)",defaultOpen:false,storageKey:gasto?"inv_ru":"inv_ru_"+trAcc.ent,help:t("h_ru")},
    React.createElement("div",{className:"mlabel",style:{textAlign:"left",marginBottom:6}},t("ru_mult")),
    React.createElement("div",{className:"curtoggle ru-mult"},
      RU_MULTS.map(function(m){ return React.createElement("button",{key:m,type:"button",className:"curbtn inv-tap"+(mult===m?" on":""),onClick:function(){ setTr({roundup:m}); }}, m===0?t("ru_off"):"×"+m); })),
    React.createElement("div",{className:"mlabel",style:{textAlign:"left",margin:"12px 0 6px"}},t("ru_dest")),
    React.createElement(DestinoRecompensas,{state:state,set:set,ent:trAcc.ent}),
    React.createElement("button",{type:"button",className:"costtoggle",style:{marginTop:12},role:"switch","aria-checked":!!trAcc.saveback,onClick:function(){ setTr({saveback:!trAcc.saveback}); }},
      React.createElement("span",{className:"cbx"+(trAcc.saveback?" on":"")}, trAcc.saveback?"✓":""),
      React.createElement("span",null,t("ru_saveback"))),
    // Estos campos modelan el efectivo de la cuenta de gasto; se conservan juntos para que el resumen
    // y el cierre mensual sigan leyendo exactamente las mismas preferencias. Solo en ella.
    gasto && React.createElement(React.Fragment,null,
    React.createElement("div",{className:"mlabel",style:{textAlign:"left",margin:"14px 0 6px"}},t("ru_plan")),
    React.createElement("div",{className:"ru-edit"},
      React.createElement("span",{className:"muted"},t("ru_plan_amt")),
      React.createElement("input",{className:"af-in num",style:{width:96,textAlign:"right",padding:"7px 9px"},inputMode:"decimal",placeholder:"0",value:trAcc.monthlyInvest!=null?trAcc.monthlyInvest:"",onChange:function(e){ setTr({monthlyInvest:numOrNull(e.target.value)}); }})),
    (trAcc.monthlyInvest>0) && React.createElement("div",{className:"hint",style:{marginTop:6}}, tf("ru_plan_hint",{x:eur0(trAcc.monthlyInvest),inv:invName})),
    React.createElement("div",{className:"ru-edit",style:{marginTop:12}},
      React.createElement("span",{className:"muted"},t("ru_interest")),
      React.createElement("input",{className:"af-in num",style:{width:96,textAlign:"right",padding:"7px 9px"},inputMode:"decimal",placeholder:"0",value:trAcc.interestApr!=null?trAcc.interestApr:"",onChange:function(e){ setTr({interestApr:numOrNull(e.target.value)}); }})),
    (trAcc.interestApr>0) && React.createElement("div",{className:"hint",style:{marginTop:6}}, tf("ru_interest_hint",{p:trAcc.interestApr})),
    React.createElement("div",{className:"ru-edit",style:{marginTop:12}},
      React.createElement("span",{className:"muted"},t("ru_month_ru")),
      React.createElement("input",{className:"af-in num",style:{width:96,textAlign:"right",padding:"7px 9px"},inputMode:"decimal",placeholder:eur0(ruAuto),value:trAcc.roundupManual!=null?trAcc.roundupManual:"",onChange:function(e){ setTr({roundupManual:numOrNull(e.target.value)}); }})),
    trAcc.saveback && React.createElement("div",{className:"ru-edit"},
      React.createElement("span",{className:"muted"},t("ru_month_sb")),
      React.createElement("input",{className:"af-in num",style:{width:96,textAlign:"right",padding:"7px 9px"},inputMode:"decimal",placeholder:eur0(sbAuto),value:trAcc.savebackManual!=null?trAcc.savebackManual:"",onChange:function(e){ setTr({savebackManual:numOrNull(e.target.value)}); }})),
    React.createElement("div",{className:"ru-edit"},
      React.createElement("span",{className:"muted"},t("ru_total")),
      React.createElement("input",{className:"af-in num",style:{width:96,textAlign:"right",padding:"7px 9px"},inputMode:"decimal",placeholder:"0",value:tot||"",onChange:function(e){ setTot(parseFloat(String(e.target.value).replace(',','.'))||0); }})),
    // Una línea: los campos de arriba vacíos se calculan solos (filtro de diseño 237: eran tres renglones).
    React.createElement("div",{className:"hint",style:{marginTop:8}}, SIMPLEMODE?t("ru_hint_simple"):t("ru_vacio")))
  );
}

/* Tipo de una posición para los desgloses (Cartera y la meta Libertad): por id conocido y, si no, por
   nombre. Fuera de Investments para que la ficha de Libertad cuente con la MISMA regla y no diga
   «solo fondos» donde Cartera ve acciones. */
const INV_TIPO_POR_ID={ "0mrszi5":"materias", "7zjaw0y":"etf", "0itlr5k":"fondo" };
function invTipoDe(it){ if(INV_TIPO_POR_ID[it.id]) return INV_TIPO_POR_ID[it.id]; if(/oro|xau|materia|plata/i.test(it.name)) return "materias"; if(/etf|all.?world|s&p|amundi/i.test(it.name)) return "etf"; if(/fondo|indexad|fidelity|msci world/i.test(it.name)) return "fondo"; return "acciones"; }
function Investments({state, set, fetchPrices, pricing, syncInv, totals, fullMode, showToast}){
  const fx=fxRateOf("USD",state);   // USD→EUR (legacy + display toggle); GBP/CHF van en state.fxRates
  const [editing,setEditing]=useState(false);
  const [showCost,setShowCost]=useState(false);
  const [draft,setDraft]=useState({});
  const [brokerOpen,setBrokerOpen]=useState({});   // qué bróker tiene las posiciones desplegadas (Cartera)
  const [editBroker,setEditBroker]=useState(null);
  const [projOpen,setProjOpen]=useState(false);   // Proyección plegada hasta que se pide (Ver todas › Proyección)
  const [manualAdd,setManualAdd]=useState(null);
  const manualAddRef=useRef(null);
  const manualNameRef=useRef(null);
  const manualTriggerRef=useRef(null);
  const manualOriginRef=useRef(null);
  const [refreshError,setRefreshError]=useState(false);
  const [invBusy,setInvBusy]=useState(false);
  const lastPriceRef=useRef(state.lastPriceSync||null);
  const notes=useRef([]);
  const refreshBefore=useRef(null);
  const refreshCheckRef=useRef(0);
  const hasTickers=state.investments.some(function(i){ return i.ticker; });
  // El selector ofrece los tres brókers soportados y cualquier bróker que YA exista en la
  // cartera. No toma cuentas bancarias ni inventa entidades: una posición importada con otro
  // id debe seguir siendo editable, pero no aparentamos que Aely conecte un cuarto bróker.
  const brokerOptions=[["revolut","Revolut","Trading activo (USD)"],["trade_republic","Trade Republic","ETF + acciones"],["myinvestor","MyInvestor","Indexado largo plazo"]];
  state.investments.forEach(function(i){
    if(i.ent&&!brokerOptions.some(function(g){ return g[0]===i.ent; })) brokerOptions.push([i.ent,entOf(i.ent).label,""]);
  });
  // Solo los brókers donde el usuario TIENE posiciones se pintan como tarjetas (antes salían
  // tres bloques vacíos y parecían conexiones activas — feedback pareja 2026-07-10).
  const groupsBase=brokerOptions.filter(function(g){ return state.investments.some(function(i){ return i.ent===g[0]; }); });
  const groups=brokerGroupsInOrder(state,groupsBase);
  const brokerDrag=useListLongPress("button.v4-mov[data-broker-key]","data-broker-key",!editing,function(from,to){
    set(function(s){ return moveSectionInList(s,"inv",groupsBase.map(function(g){ return g[0]; }),from,to); });
  });
  const brokerRowClass=function(id){
    const d=brokerDrag.drag;
    return "v4-mov"+(d&&d.from===id?" dragging":"")+(d&&d.to===id&&d.from!==id?" drag-over":"");
  };
  const start=()=>{ const d={}; state.investments.forEach(i=>d[i.id]={value:i.value,cost:i.cost}); setDraft(d); setEditing(true); };
  const cancel=()=>{ setEditing(false); setShowCost(false); };
  const save=()=>{
    const editedAt=new Date().toISOString();
    set(s=>Object.assign({},s,{investments:s.investments.map(i=>{
      const dd=draft[i.id]||{};
      const value=(dd.value!=null&&dd.value!=="")?(parseFloat(String(dd.value).replace(',','.'))||0):i.value;
      const cost=(showCost&&dd.cost!=null&&dd.cost!=="")?(parseFloat(String(dd.cost).replace(',','.'))||i.cost):i.cost;
      const patch={value:value,cost:cost};
      if(value!==i.value || cost!==i.cost) patch.manualUpdatedAt=editedAt;
      // Al editar el coste, anclamos el € contable al tipo de hoy (no se recalcula al cambiar FX).
      if(showCost&&dd.cost!=null&&dd.cost!==""){
        const newCost=parseFloat(String(dd.cost).replace(',','.'));
        if(isFinite(newCost)&&newCost!==i.cost) patch.costEur=toEurAmt(newCost, i.cur||"EUR", s);
      }
      return Object.assign({},i,patch);
    })}));
    setEditing(false); setShowCost(false);
  };
  const setF=(id,field,v)=> setDraft(d=>Object.assign({},d,{[id]:Object.assign({},d[id],{[field]:v})}));
  // Borrar una posición del todo (duplicados de un import, valores liquidados…). Antes NO se
  // podía desde la UI y los cadáveres se quedaban para siempre (feedback 2026-07-13).
  const onDelete=function(it){
    askConfirm({ title:tf("inv_delete_confirm",{name:it.name}), sub:t("inv_delete_sub"),
      ok:t("inv_delete"), danger:true }).then(function(yes){
      if(!yes) return;
      set(function(s){ return Object.assign({},s,{investments:s.investments.filter(function(i){ return i.id!==it.id; })}); });
    });
  };
  // Venta parcial: reduce valor, coste y participaciones proporcionalmente y registra el líquido vendido.
  const onSell=function(it){
    askText({ title:tf("inv_sell_prompt",{name:it.name}), sub:t("inv_sell_sub"), ph:"%",
      chips:[25,50,75,100].map(function(v){ return {v:v,label:v+" %"}; })
    }).then(function(pStr){ if(pStr!=null) sellPct(it, parseFloat(String(pStr).replace(',','.'))); });
  };
  const sellPct=function(it,pct){
    if(it&&it.fileGone) return;
    if(!(pct>0 && pct<=100)){ return; }
    const f=pct/100;
    const valueEur=invValueEur(it,state);
    if(valueEur==null){ if(showToast) showToast(t("fx_no_rate")); return; }
    const realizado=valueEur*f;   // líquido sacado, en €
    set(function(s){
      return Object.assign({},s,{
        investments:s.investments.map(function(i){
          if(i.id!==it.id) return i;
          const o=Object.assign({},i,{ value:+(i.value*(1-f)).toFixed(2), cost:(i.cost!=null?+(i.cost*(1-f)).toFixed(2):i.cost) });
          if(i.shares) o.shares=+(i.shares*(1-f)).toFixed(6);
          if(typeof i.costEur==="number") o.costEur=+(i.costEur*(1-f)).toFixed(2);
          return o;
        }),
        soldCash:+(((s.soldCash||0)+realizado)).toFixed(2)
      });
    });
  };
  const total=state.investments.reduce((a,i)=>a+(invValueEur(i, state)||0),0);
  const costTotal=state.investments.reduce((a,i)=>a+(invCostEur(i, state)||0),0);
  const costKnown=function(i){
    // En el histórico antiguo `cost:0` significaba tanto «sin dato» como un coste real cero.
    // Sin una migración con procedencia no se pueden separar: lo tratamos como desconocido para
    // no inventar rentabilidad, aunque eso oculte el caso excepcional de una posición regalada.
    return (typeof i.costEur==="number"&&isFinite(i.costEur)&&i.costEur>0)
      || (typeof i.cost==="number"&&isFinite(i.cost)&&i.cost>0);
  };
  const missingFx=state.investments.filter(function(i){ return invValueEur(i,state)==null||invCostEur(i,state)==null; }).length;

  const completeCost=state.investments.length>0&&!missingFx&&state.investments.every(costKnown);
  const missingCost=state.investments.find(function(i){ return !costKnown(i); });
  const plTotal=costTotal>0?(total-costTotal)/costTotal*100:0;
  // Moneda LOCAL de la pestaña Inversiones (no toca el resto de la app). Todo se calcula en €
  // internamente y se convierte con el cambio guardado de la moneda elegida.
  // Sin tipo válido arrancamos en EUR; solo al montar, para respetar la elección local posterior.
  const [invCur,setInvCur]=useState(function(){ const cur=(state.settings&&state.settings.currency)||"EUR"; return fxRateOf(cur,state)==null?"EUR":cur; });
  const displayMissing=fxRateOf(invCur,state)==null;
  const dsym=CUR_SYM[invCur]||invCur;
  // Cartera sigue la moneda global; la pantalla hija conserva su elección independiente.
  const f2=(value)=>value==null?"—":!fullMode?eur(value):displayMissing?"—":NF.format(fromEurAmt(value,invCur,state))+" "+dsym;
  const f0=(value)=>value==null?"—":!fullMode?eur0(value):displayMissing?"—":NF0.format(Math.round(fromEurAmt(value,invCur,state)))+" "+dsym;
  // valor y coste por bróker (en €) para el desglose de contribuciones
  const byBroker={};
  state.investments.forEach(function(i){ const v=invValueEur(i, state); const c=invCostEur(i, state); const o=byBroker[i.ent]||(byBroker[i.ent]={c:0,v:0}); o.c=c==null||o.c==null?null:o.c+c; o.v=v==null||o.v==null?null:o.v+v; });
  // rendimiento por posición (en €), ordenado de mejor a peor
  // Desglose por tipo de activo (clasificación por id conocido, con respaldo por nombre)
  const invType=invTipoDe;
  const byType={acciones:0,etf:0,fondo:0,materias:0};
  state.investments.forEach(function(i){ byType[invType(i)]+=invValueEur(i, state)||0; });
  const typeMeta=[["acciones","var(--mint)"],["etf","var(--blue)"],["fondo","#C9A0E0"],["materias","#E6C36A"]];
  const typeSegs=typeMeta.filter(function(ty){ return byType[ty[0]]>0; }).map(function(ty){ return {label:t("type_"+ty[0])+" · "+(total>0?Math.round(byType[ty[0]]/total*100):0)+"%", value:byType[ty[0]], color:ty[1]}; });

  // La pantalla hija solo cambia la presentación. Los importes siguen saliendo de los mismos
  // conversores contables de arriba; duplicarlos aquí volvería a abrir la puerta a descuadres.
  const shownTotal=useCountUp(total,!!fullMode);
  const gainTotal=total-costTotal;
  // Aviso de datos viejos: la misma fecha que Metas (`invDatosAtMs`), que cuenta también los brókers (29/11).
  const lastPriceMs=invDatosAtMs(state);
  const stale=!!lastPriceMs && Date.now()-lastPriceMs>48*60*60*1000;
  useEffect(function(){
    const next=state.lastPriceSync||null;
    if(refreshBefore.current!==null && next && next!==refreshBefore.current){
      clearTimeout(refreshCheckRef.current);
      refreshBefore.current=null;
      setRefreshError(false);
      const notices=notes.current.splice(0);
      if(showToast){
        const time=new Date(next).toLocaleTimeString(loc(),{hour:"2-digit",minute:"2-digit"});
        showToast(notices.concat([tf("iv_refresh_ok",{time:time})]).join(" · "));
      }
    }
    lastPriceRef.current=next;
  },[state.lastPriceSync]);
  useEffect(function(){ return function(){ clearTimeout(refreshCheckRef.current); }; },[]);
  const refreshPrices=function(){
    if(pricing||invBusy||(!hasTickers&&!syncInv)) return;
    const before=lastPriceRef.current;
    refreshBefore.current=before;
    notes.current=[];
    setRefreshError(false);
    setInvBusy(true);
    /* «Actualizar inversiones» son dos fases explícitas: primero la foto de TR/MyInvestor y luego
       las cotizaciones. Nunca llama a Open Banking ni corre al abrir la pantalla. */
    Promise.resolve().then(function(){ return syncInv?syncInv():null; }).then(function(r){
      if(r&&r.b){
        refreshBefore.current=null;
        if(showToast) showToast(t("g_syncing"));
        return false;
      }
      notes.current=r&&Array.isArray(r.msgs)?r.msgs.slice():[];
      if(!hasTickers){
        refreshBefore.current=null;
        if(showToast) showToast(notes.current.join(" · ")||t(r&&r.n===0?"iv_broker_none":"v4_sync_brokers_ok"));
        notes.current=[];
        return false;
      }
      /* `silent` evita que «actualizando/✓ precios» tape una caducidad o fallo de bróker. El aviso
         único se compone al cambiar el sello real de precios. */
      return Promise.resolve(fetchPrices(true)).then(function(){ return true; });
    }).then(function(didFetch){
      if(!didFetch) return;
      clearTimeout(refreshCheckRef.current);
      refreshCheckRef.current=setTimeout(function(){
        if(refreshBefore.current!==null&&lastPriceRef.current===before){
          setRefreshError(true);
          refreshBefore.current=null;
          if(showToast&&notes.current.length) showToast(notes.current.join(" · "));
          notes.current=[];
        }
      },700);
    }).catch(function(){
      setRefreshError(true);
      refreshBefore.current=null;
      if(showToast&&notes.current.length) showToast(notes.current.join(" · "));
      notes.current=[];
    }).then(function(){ setInvBusy(false); });
  };
  const restoreManualFocus=function(preferredEnt){
    const target=manualTriggerRef.current;
    const origin=manualOriginRef.current;
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      if(target&&target.isConnected){ target.focus(); return; }
      let fallback=origin?document.querySelector('[data-inv-add-origin="'+origin+'"]'):null;
      if(!fallback&&preferredEnt){
        const card=Array.from(document.querySelectorAll("[data-inv-broker]")).find(function(el){ return el.getAttribute("data-inv-broker")===preferredEnt; });
        fallback=card&&card.querySelector('[data-act="inv-add"]');
      }
      if(!fallback) fallback=document.querySelector("[data-inv-screen] h1");
      if(fallback) fallback.focus();
    }); });
  };
  const openManualAdd=function(ent,trigger){
    manualTriggerRef.current=trigger||document.activeElement;
    manualOriginRef.current=trigger&&trigger.getAttribute("data-inv-add-origin");
    setManualAdd({ent:ent||"trade_republic",name:"",value:"",cost:"",cur:"EUR"});
  };
  const closeManualAdd=function(){ setManualAdd(null); restoreManualFocus(); };
  useEffect(function(){
    if(!manualAdd) return undefined;
    const id=requestAnimationFrame(function(){
      if(manualAddRef.current) manualAddRef.current.scrollIntoView({block:"nearest",behavior:"auto"});
      requestAnimationFrame(function(){ if(manualNameRef.current) manualNameRef.current.focus(); });
    });
    return function(){ cancelAnimationFrame(id); };
  },[!!manualAdd]);
  const setManualField=function(k,v){ setManualAdd(function(x){ return Object.assign({},x,{[k]:v}); }); };
  const manualValue=manualAdd&&parseFloat(String(manualAdd.value).replace(',','.'));
  const manualCostRaw=manualAdd?String(manualAdd.cost).trim():"";
  const manualCost=manualCostRaw===""?null:parseFloat(manualCostRaw.replace(',','.'));
  const manualReady=!!(manualAdd&&manualAdd.name.trim()&&isFinite(manualValue)&&manualValue>=0
    && (manualCost===null||(isFinite(manualCost)&&manualCost>=0)));
  const saveManualAdd=function(){
    if(!manualReady) return;
    const now=new Date().toISOString();
    const item={id:uid(),ent:manualAdd.ent,name:manualAdd.name.trim(),value:+manualValue.toFixed(2),cost:manualCost===null?null:+manualCost.toFixed(2),cur:manualAdd.cur,manualUpdatedAt:now};
    set(function(s){ return Object.assign({},s,{investments:s.investments.concat([item])}); });
    setBrokerOpen(function(o){ return Object.assign({},o,{[item.ent]:true}); });
    setManualAdd(null);
    restoreManualFocus(item.ent);
    if(showToast) showToast(t("iv_added"));
  };
  const manualLabel=function(it){
    const ms=new Date(it.manualUpdatedAt||0).getTime();
    const day=function(x){ return new Date(x).toLocaleDateString(loc(),{day:"2-digit",month:"short"}); };
    /* Importada de un fichero sin cotización en vivo (DEGIRO/IBKR, 18/11): el valor es el del
       fichero y tiene que decirlo con su fecha, no hacerse pasar por un precio de hoy. Si después
       lo tocaste a mano, manda lo más reciente. */
    const fileMs=it.fileAt?new Date(it.fileAt+"T12:00:00").getTime():0;
    // Corta («15 nov · IBKR»): con letra Enorme la larga ocupaba cuatro líneas (filtro de diseño 18/11).
    if(it.fileGone) return t("iv_file_gone")+" · "+day(new Date(it.fileGone+"T12:00:00").getTime());
    return fileMs>0&&fileMs>=ms?tf("iv_file_on",{date:day(fileMs),x:entOf(it.ent).short||entOf(it.ent).label})
      :(ms>0?tf("iv_manual_on",{date:day(ms)}):t("iv_manual"));
  };
  const beginBrokerEdit=function(gid){
    start();
    setShowCost(true);
    setEditBroker(gid);
    setBrokerOpen(function(o){ return Object.assign({},o,{[gid]:true}); });
  };
  const cancelBrokerEdit=function(){ cancel(); setEditBroker(null); };
  const saveBrokerEdit=function(){ save(); setEditBroker(null); };

  if(fullMode){
    const lastTime=lastPriceMs?new Date(lastPriceMs).toLocaleTimeString(loc(),{hour:"2-digit",minute:"2-digit"}):t("iv_never");
    // Sin precios todavía no hay «Actualizado …» que decir: salía «Actualizado sin actualizar».
    const lastUpd=lastPriceMs?tf("iv_updated",{time:lastTime}):t("iv_never_full");
    const staleDay=lastPriceMs?new Date(lastPriceMs).toLocaleDateString(loc(),{weekday:"long"}):"—";
    const heroBase=completeCost?Math.max(0,Math.min(costTotal,total)):Math.max(total,1);
    const heroGain=completeCost?Math.max(0,gainTotal):0;
    const heroSum=Math.max(1,heroBase+heroGain);
    return React.createElement("div",{className:"v4-investments-full",ref:brokerDrag.bind},
      // Sin una sola inversión no hay nada que valga: «VALEN AHORA 0,00 €» parecía un saldo. Lo dice la
      // tarjeta de vacío de abajo, con su botón (primer día, 13/12/2026).
      state.investments.length>0 && React.createElement("section",{className:"v4-card v4-card-hero rise","data-inv-hero":"1",style:{padding:20}},
        /* La moneda va DEBAJO de la cifra (DIS-35, auditoría de diseño 233): a su lado le robaba
           el ancho y «5.200,00 €» se partía en dos líneas a 360 px. */
        React.createElement("div",null,
          React.createElement("div",null,
            React.createElement("div",{className:"v4-micro"},t("iv_now")),
            React.createElement("div",{className:"serif num","data-inv-total":"1",style:{fontSize:"clamp(30px,10.5vw,40px)",fontWeight:550,letterSpacing:"-1px",lineHeight:1.05,marginTop:6,whiteSpace:"nowrap"}},f2(shownTotal))),
          React.createElement("div",{className:"curtoggle","aria-label":t("iv_currency"),style:{marginTop:12}},
            ["EUR","USD","GBP"].concat(["EUR","USD","GBP"].includes(invCur)?[]:[invCur]).map(function(c){
              return React.createElement("button",{key:c,type:"button",className:"curbtn"+(invCur===c?" on":""),"aria-label":CUR_SYM[c]||c,"aria-pressed":invCur===c,onClick:function(){ setInvCur(c); }},CUR_SYM[c]||c); }))),
        React.createElement(FxNotice,{missing:missingFx+(displayMissing?1:0)}),
        stale && React.createElement("div",{className:"chip",style:{display:"inline-flex",marginTop:12}},tf("st_stale",{day:staleDay})),
        React.createElement("div",{className:"v4-stackbar","aria-hidden":"true",style:{marginTop:16}},
          React.createElement("i",{style:{flex:Math.max(.02,heroBase/heroSum*100),background:completeCost?"var(--cream)":"var(--mint)"}}),
          heroGain>0 && React.createElement("i",{style:{flex:Math.max(.02,heroGain/heroSum*100),background:"var(--mint)"}})),
        completeCost
          ? React.createElement(React.Fragment,null,
              React.createElement("div",{className:"v4-legend"},
                React.createElement("span",null,React.createElement("b",{style:{background:"var(--cream)"}}),tf("iv_put",{amount:f2(costTotal)})),
                React.createElement("span",null,React.createElement("b",{style:{background:gainTotal>=0?"var(--mint)":"var(--coral)"}}),tf(gainTotal>=0?"iv_gained":"iv_lost",{amount:f2(Math.abs(gainTotal))}))),
              React.createElement("div",{style:{fontSize:13,fontWeight:750,color:gainTotal>=0?"var(--mint)":"var(--coral)",marginTop:10}},
                tf("iv_percent",{pct:(plTotal>=0?"+":"")+plTotal.toFixed(2),upd:lastUpd})))
          : React.createElement("div",{className:"hint",style:{marginTop:12}},
              state.investments.length>0 && React.createElement("div",{className:"v4-legend"},React.createElement("span",null,React.createElement("b",{style:{background:"var(--muted-2)"}}),t("iv_gain_unknown"))),
              !missingFx && React.createElement("div",null,costTotal>0?t("iv_missing_cost"):t("iv_no_put")),
              state.investments.length>0 && React.createElement("div",{style:{marginTop:6}},lastUpd),
              state.investments.length>0&&!missingFx && React.createElement("button",{type:"button",className:"v4-link-mini","data-act":"inv-edit",style:{marginTop:8},onClick:function(){ beginBrokerEdit(missingCost&&missingCost.ent); }},t("iv_no_put_cta"))),
        React.createElement("div",{className:"hint",style:{marginTop:10}},tf("iv_fx_note",{fx:fx>0?Number(fx).toLocaleString(loc(),{maximumFractionDigits:4}):"—"}))),

      React.createElement("div",{className:"v4-sec-h",style:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginTop:22}},
        React.createElement("span",null,t("iv_where")),
        React.createElement("button",{type:"button",className:"v4-link-mini","data-act":"inv-refresh",disabled:pricing||invBusy||(!hasTickers&&!syncInv),"aria-busy":pricing||invBusy?"true":"false",onClick:refreshPrices},pricing||invBusy?t("iv_refreshing"):t("iv_refresh"))),
      refreshError && React.createElement("div",{role:"alert",className:"v4-card",style:{padding:14,border:"1px solid rgba(226,112,95,.45)",background:"rgba(226,112,95,.08)",marginBottom:12}},
        React.createElement("div",{style:{fontWeight:800}},t("iv_refresh_fail")),
        React.createElement("div",{className:"hint",style:{marginTop:4}},tf("iv_refresh_fail_sub",{time:lastTime})),
        React.createElement("button",{type:"button",className:"v4-link-mini",style:{marginTop:8},onClick:refreshPrices},t("iv_retry"))),

      manualAdd && React.createElement("section",{className:"v4-card","data-inv-manual-add":"1",ref:manualAddRef,style:{padding:16}},
        React.createElement("div",{className:"v4-sec-h",style:{marginBottom:12}},t("iv_add_manual")),
        React.createElement("label",{className:"v4-field-label"},t("iv_broker"),
          React.createElement("select",{className:"af-in",value:manualAdd.ent,onChange:function(e){ setManualField("ent",e.target.value); }},
            brokerOptions.map(function(g){ return React.createElement("option",{key:g[0],value:g[0]},g[1]); }))),
        React.createElement("label",{className:"v4-field-label"},t("iv_name"),
          React.createElement("input",{className:"af-in","data-field":"inv-name",ref:manualNameRef,value:manualAdd.name,onChange:function(e){ setManualField("name",e.target.value); }})),
        React.createElement("div",{style:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}},
          React.createElement("label",{className:"v4-field-label"},t("iv_value_field"),
            React.createElement("input",{className:"af-in",inputMode:"decimal","data-field":"inv-value",value:manualAdd.value,onChange:function(e){ setManualField("value",e.target.value); }})),
          React.createElement("label",{className:"v4-field-label"},t("iv_cost_field"),
            React.createElement("input",{className:"af-in",inputMode:"decimal","data-field":"inv-cost",value:manualAdd.cost,onChange:function(e){ setManualField("cost",e.target.value); }}))),
        React.createElement("div",{className:"curtoggle",style:{marginTop:12},"aria-label":t("iv_currency")},
          React.createElement("button",{type:"button",className:"curbtn"+(manualAdd.cur==="EUR"?" on":""),"aria-pressed":manualAdd.cur==="EUR",onClick:function(){ setManualField("cur","EUR"); }},"€"),
          React.createElement("button",{type:"button",className:"curbtn"+(manualAdd.cur==="USD"?" on":""),"aria-pressed":manualAdd.cur==="USD",onClick:function(){ setManualField("cur","USD"); }},"$")),
        React.createElement("div",{style:{display:"flex",gap:8,marginTop:14}},
          React.createElement("button",{type:"button",className:"btn btn-primary",style:{minHeight:44,flex:1},disabled:!manualReady,onClick:saveManualAdd},t("inv_save")),
          React.createElement("button",{type:"button",className:"btn btn-ghost",style:{minHeight:44,flex:1},onClick:closeManualAdd},t("inv_cancel")))),

      state.investments.length===0 && !manualAdd && React.createElement("div",{"data-inv-empty":"1",className:"v4-empty v4-card",style:{padding:20,textAlign:"center",borderStyle:"dashed"}},
        React.createElement("div",{className:"em"},"📈"),
        React.createElement("div",{className:"ti"},t("iv_empty")),
        React.createElement("div",{className:"ph"},t("iv_empty_sub")),
        React.createElement("button",{type:"button",className:"v4-cta cta","data-act":"inv-add","data-inv-add-origin":"empty",onClick:function(e){ openManualAdd(null,e.currentTarget); }},t("iv_add"))),

      groups.map(function(g){
        const gid=g[0];
        const items=state.investments.filter(function(i){ return i.ent===gid; });
        const o=byBroker[gid]||{c:0,v:0};
        const delta=o.v-o.c;
        const brokerMissing=items.some(function(i){ return invValueEur(i,state)==null||invCostEur(i,state)==null; });
        const brokerCostComplete=items.length>0&&!brokerMissing&&items.every(costKnown);
        const open=!!brokerOpen[gid];
        const isEditing=editing&&editBroker===gid;
        const panelId="iv_broker_"+gid;
        return React.createElement("div",{key:gid,className:"v4-card","data-inv-broker":gid,style:{padding:0,overflow:"hidden",borderColor:open?"var(--mint-deep)":"var(--line-soft)"}},
          React.createElement("button",{type:"button",className:brokerRowClass(gid),"data-broker-key":gid,style:{margin:0,border:0,background:"transparent"},"aria-expanded":open,"aria-controls":panelId,
            onClick:function(){ if(Date.now()<brokerDrag.suppressClickRef.current) return; setBrokerOpen(function(v){ return Object.assign({},v,{[gid]:!v[gid]}); }); }},
            React.createElement("div",{className:"tile",style:{background:"transparent",border:"none",padding:0}},React.createElement(Mono,{ent:gid,size:44})),
            React.createElement("div",{className:"nm"},
              React.createElement("div",null,g[1]),
              React.createElement("div",{className:"meta"},items.length===1?t("v4_inv_position"):tf("iv_positions",{n:items.length}),brokerMissing&&React.createElement("div",{className:"hint"},t("fx_unconverted")),
                // Lo vendido según el fichero no suma (invValueEur): se dice aquí para que el total no extrañe.
                (function(){ const n=items.filter(function(i){ return i.fileGone; }).length; return n>0&&React.createElement("div",{className:"hint","data-inv-gone":n},tf("iv_gone_out",{n:n})); })())),
            React.createElement("div",{style:{textAlign:"right",flex:"0 0 auto"}},
              React.createElement("div",{className:"am num"},f0(o.v)),
              brokerCostComplete && React.createElement("div",{style:{fontSize:11,fontWeight:750,color:delta>=0?"var(--mint)":"var(--coral)"}},(delta>=0?"+":"")+f0(delta))),
            React.createElement(I.chev,{className:"chev"+(open?" open":"")})),
          open && React.createElement("div",{id:panelId,className:"v4-inv-drop",style:{padding:"0 14px 14px"}},
            isEditing
              ? React.createElement(InvRows,{items:items,st:state,fmt:f2,editing:true,showCost:true,draft:draft,setF:setF,onSell:onSell,onDelete:onDelete})
              : items.map(function(it){
                  const v=invValueEur(it,state), c=invCostEur(it,state), d=v-c;
                  return React.createElement("div",{className:"row",key:it.id,"data-inv-position":it.id,"data-inv-gone":it.fileGone?"1":undefined},
                    React.createElement("div",{className:"rl"},
                      React.createElement(LogoInv,{nombre:it.name,ent:it.ent,kind:it.kind,size:38}),
                      React.createElement("div",null,
                        React.createElement("div",{className:"rname"},it.name),
                        React.createElement("div",{className:"rsub"},it.ticker?((it.fileGone?t("iv_file_gone")+" · ":"")+it.ticker+(it.shares!=null?" · "+tf("iv_shares",{n:it.shares}):"")):manualLabel(it)))),
                    React.createElement("div",{className:"rval num"},fxAmountText(it.value,it.cur,state,f2),
                      v!=null&&it.ticker&&c>0 && React.createElement("div",{className:"rvsub"+(d<0?" neg":"")},(d>=0?"+":"")+(d/c*100).toFixed(2)+"%")));
                }),
            React.createElement("div",{style:{display:"flex",gap:8,marginTop:10,flexWrap:"wrap"}},
              isEditing
                ? React.createElement(React.Fragment,null,
                    React.createElement("button",{type:"button",className:"btn btn-primary",style:{minHeight:44,flex:1},onClick:saveBrokerEdit},t("inv_save")),
                    React.createElement("button",{type:"button",className:"btn btn-ghost",style:{minHeight:44,flex:1},onClick:cancelBrokerEdit},t("inv_cancel")))
                : React.createElement("button",{type:"button",className:"btn btn-ghost","data-act":"inv-edit",style:{minHeight:44,flex:1},onClick:function(){ beginBrokerEdit(gid); }},t("iv_edit")),
              !isEditing && React.createElement("button",{type:"button",className:"btn btn-ghost","data-act":"inv-add",style:{minHeight:44,flex:1},onClick:function(e){ openManualAdd(gid,e.currentTarget); }},t("iv_add_position")))));
      }),

      state.investments.length>0 && !manualAdd && React.createElement("button",{type:"button",className:"v4-card","data-act":"inv-add","data-inv-add-origin":"global",style:{width:"100%",minHeight:52,borderStyle:"dashed",background:"transparent",color:"var(--mint)",fontWeight:800},onClick:function(e){ openManualAdd(null,e.currentTarget); }},t("iv_add")),
      state.soldCash>0 && React.createElement("div",{className:"v4-card",style:{display:"flex",justifyContent:"space-between",padding:15}},
        React.createElement("span",null,t("iv_cash")),React.createElement("strong",{className:"num",style:{color:"var(--mint)"}},f0(state.soldCash))),
      typeSegs.length>0 && React.createElement("section",{className:"v4-card","data-inv-type":"1",style:{padding:16}},
        React.createElement("div",{style:{fontWeight:800,marginBottom:12}},t("iv_by_type")),
        React.createElement(StackedBar,{segments:typeSegs})),
      /* PROYECCIÓN (14/10/2026): vivía en Ajustes › Dinero, lejos de las inversiones que proyecta.
         Es una simulación, no parte del saldo: va plegada al pie, con el aspecto de una ficha de
         bróker, y parte del mismo valor invertido y de las aportaciones que usaba allí. */
      React.createElement("section",{className:"v4-card","data-inv-projection-card":"1",style:{padding:0,overflow:"hidden",borderColor:projOpen?"var(--mint-deep)":"var(--line-soft)"}},
        React.createElement("button",{type:"button",className:"v4-mov",style:{margin:0,border:0,background:"transparent"},"aria-expanded":projOpen,"aria-controls":"iv_projection",
          onClick:function(){ setProjOpen(function(v){ return !v; }); }},
          React.createElement("div",{className:"tile",style:{background:"transparent",border:"none",padding:0}},"📈"),
          React.createElement("div",{className:"nm"},
            React.createElement("div",null,t("inv_proj")),
            React.createElement("div",{className:"meta"},t("inv_proj_sub"))),
          React.createElement(I.chev,{className:"chev"+(projOpen?" open":"")})),
        projOpen && React.createElement("div",{id:"iv_projection","data-inv-projection":"1",className:"v4-inv-drop",style:{padding:"0 14px 14px"}},
          React.createElement(Projection,{
            invested:(totals&&totals.invested)||0, state:state, currency:invCur, fmt:f2, fmt0:f0,
            // Sin ninguna aportación, el valor de muestra (500); con ellas, solo lo que se invierte (puede ser 0).
            defMonthly:(state.aportaciones||[]).some(function(x){ return x&&x.amount>0; })?(state.aportaciones||[]).filter(bolsaInvierte).reduce(function(a,x){ return a+(x.amount||0); },0):null
          })))
    );
  }

  /* PONER EL VALOR DE UNA POSICIÓN TOCÁNDOLA (16/11/2026). «✎ Editar a mano» al pie de la lista y
     su pista gris se quitaron a petición suya; lo que solo se hacía desde ahí —cuadrar a mano lo
     que no tiene precio automático (fondos, oro…)— vive ahora en la propia fila: se toca y se
     escribe lo que vale hoy. Vender una parte, borrar o tocar lo invertido siguen en «Ver todo»,
     en la ficha de cada bróker. */
  const pedirValor=function(it){
    askText({ title:it.name, ph:CUR_SYM[it.cur||"EUR"]||it.cur, ok:t("inv_save"),
      value:it.value==null?"":Number(it.value).toLocaleString(loc(),{useGrouping:false,maximumFractionDigits:2}) })
      .then(function(raw){
        if(raw==null) return;   // null = canceló
        // «1.350,50» es mil trescientos: con coma decimal, los puntos son de miles.
        const txt=String(raw).replace(/\s/g,""), v=parseFloat(txt.indexOf(",")>=0?txt.replace(/\./g,"").replace(",","."):txt);
        if(!isFinite(v)||v<0){ if(showToast) showToast("⚠ "+t("g_invalid")); return; }
        const value=+v.toFixed(2);
        set(function(s){
          const cur=(s.investments||[]).find(function(i){ return i.id===it.id; });
          if(!cur||cur.value===value) return s;
          return Object.assign({},s,{investments:s.investments.map(function(i){
            return i.id===it.id?Object.assign({},i,{value:value,manualUpdatedAt:new Date().toISOString()}):i;
          })});
        });
      });
  };
  return React.createElement("div",null,
    React.createElement(FxNotice,{missing:missingFx}),
    // En Cartera: mismas fichas que «Tus cuentas» (v4-mov). El resumen completo
    // vive en su pantalla hija para no montar dos veces toda la herramienta antigua.
    React.createElement(React.Fragment,null,
      React.createElement("div",{className:"v4-card-list",ref:brokerDrag.bind},
        groups.map(function(g){
        const items=state.investments.filter(function(i){ return i.ent===g[0]; });
        if(items.length===0) return null;
        const sub=byBroker[g[0]].v;
        const open=!!brokerOpen[g[0]];
        return React.createElement(React.Fragment,{key:g[0]},
          React.createElement("button",{type:"button",className:brokerRowClass(g[0]),"data-broker-key":g[0],
            onClick:function(){ if(Date.now()<brokerDrag.suppressClickRef.current) return; setBrokerOpen(function(o){ return Object.assign({},o,{[g[0]]:!o[g[0]]}); }); }},
            React.createElement("div",{className:"tile",style:{background:"transparent",border:"none",padding:0}},React.createElement(Mono,{ent:g[0],size:44})),
            React.createElement("div",{className:"nm"},
              React.createElement("div",null,g[1]),
              React.createElement("div",{className:"meta"}, items.length===1?t("v4_inv_position"):tf("v4_inv_positions",{n:items.length}),sub==null&&React.createElement("div",{className:"hint"},t("fx_unconverted")))
            ),
            React.createElement("div",{style:{display:"flex",alignItems:"center",gap:6}},
              // En Cartera con céntimos, como las cuentas de encima (auditoría de diseño 237, P2-9); la
              // pantalla de Inversiones sigue redondeando, que va en la moneda que elijas allí.
              React.createElement("div",{className:"am num"}, fullMode?f0(sub):f2(sub)),
              React.createElement(I.chev,{className:"chev"+(open?" open":"")})
            )
          ),
          // .v4-inv-drop: el mismo «rise» suave del resto de la app — antes las posiciones
          // aparecían de golpe al desplegar el bróker (feedback 2026-07-21).
          open && React.createElement("div",{className:"v4-inv-drop",style:{padding:"0 2px 8px"}},
            React.createElement(InvRows,{items:items,st:state,fmt:f2,onValue:pedirValor}),
            // Round up y Saveback de este banco, dentro de su ficha (#754-3): antes iba suelta bajo la lista.
            React.createElement(InvestmentRewards,{state:state,set:set,ent:g[0]}))
        );
        })
      ),
      /* Datos viejos: la cuenta de gasto con Round up o Saveback y ninguna posición de su banco no tiene
         ficha donde ir; sin esto no se podría apagar lo que ya resta del saldo. */
      (function(){ const g=state.accounts.find(function(a){ return a.spendFrom; });
        return g && recompensaActiva(g) && !posicionesRecompensa(state, g.ent).length
          && React.createElement("div",{style:{marginTop:12}},React.createElement(InvestmentRewards,{state:state,set:set,ent:g.ent})); })()
    )
  );
}

