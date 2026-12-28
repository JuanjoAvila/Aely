/* LOS PANELES DE BRÓKER de «Mis bancos» (peso, 25/12/2026): la conexión de Trade Republic, MyInvestor, IBKR, Kraken y
   DEGIRO, y el CSV de Revolut. Fuera del index porque solo se ven al abrir la ficha de un bróker: eran 43 KB que todos los
   móviles leían en cada arranque. La puerta es `PanelBroker` (06) y la lista de tarjetas, `BrokerApiSection` (06).
   Aquí solo hay pantalla: los puentes, el estado de cada sesión, la lectura sola (`runBrokerSync`) y lo que casa o aplica
   posiciones (05 y 06) siguen en el index, porque se usan sin abrir esto. */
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
            if(x&&x.ok){ setStep("connected"); return; }
            setRelBlock(miRelState().block);
            setExpired(true);
            cloud.myinvestorSync(false).then(function(res){
              if(res&&res.ok){ setExpired(false); setStep("connected"); }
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
  const disconnect=function(){ forgetCreds(); try{ ["_miLoginAt","_miReloginBlock","_miReloginNext","_miReloginFails","_miReloginTry","_miReloginNotif"].forEach(function(k){ localStorage.removeItem(k); }); }catch(e){} setRelBlock(""); cloud.myinvestorDisconnect(); if(onConn) onConn(false); miSignalStatus(false); setExpired(false); setStep("idle"); setPositions(null); setCid(""); setPass(""); setOtpInfo(null); };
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
      let next=Object.assign({},s,{investments:s.investments.map(function(i){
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
      next=marcaTrSinCasar(next,pos,function(p){ return map[p.isin]; });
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
        React.createElement(Pliega,{open:steps},React.createElement("ol",{className:"bx-steps"},
          (t(ui.steps)||[]).map(function(st,i){ return React.createElement("li",{key:i}, st); })),
          React.createElement("a",{className:"bx-open",href:ui.url,target:"_blank",rel:"noopener noreferrer"}, tf("bx_open",{x:entOf(ent).short||label})+" ↗")),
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
/* Solo Revolut entra por fichero, y no por gusto: su parte de inversión no tiene conexión posible
   (Open Banking no cubre la cuenta de bolsa y su API no da acciones; entrar por su web pide
   aprobar en su app cada vez). Todos los demás brókers entran con su cuenta, como TR y MyInvestor
   («sin csv ni excels», 01/12/2026): las tarjetas de fichero de DEGIRO e IBKR, que ya no se
   pintaban desde el 19/11, se fueron con sus pasos de «exporta el CSV». */
var BROKER_FILE_CARDS={
  revolut:{ btn:"bi_rev_steps_btn", steps:"bi_rev_steps", file:"bi_file", accept:".csv,text/csv,text/plain" }
};
/* Importación por fichero, dentro de la ficha de Revolut en «Mis bancos».
   Previsualización obligatoria + mapeo por posición antes de aplicar: el usuario cuadra contra
   la app de su bróker y decide. Re-ancla participaciones y coste a las posiciones mapeadas (o
   crea nuevas). No pisa un ISIN real con el ticker. */
function BrokerImport({state, set, fetchPrices}){
  const ent="revolut";
  const card=BROKER_FILE_CARDS[ent];
  const [text,setText]=useState("");
  const [parsed,setParsed]=useState(null);
  const [map,setMap]=useState({});
  const [mcost,setMcost]=useState({});      // coste € que TÚ tecleas para un metal (Revolut no lo trae)
  const [err,setErr]=useState(null);        // null | "bad" | "pnl" | "aux" | "other:<bróker>"
  /* La pata en EUROS de las conversiones a metal vive en el extracto de la cuenta NORMAL de
     Revolut, que no trae ni una posición. Se RECUERDA entre análisis para que los ficheros se
     puedan soltar de uno en uno y en cualquier orden.
     Feedback 2026-07-25: el usuario subió justo ese fichero —el que le hacía falta para que el
     oro dijera cuánto gana— y le saltó «No he podido leer el CSV», cuando se había leído
     perfectamente: los 1.000 € de sus seis conversiones a XAU estaban ahí. El error era del
     importador, que solo daba por «entendido» un fichero si sacaba POSICIONES. */
  const fiatRef=useRef({});
  const [doneN,setDoneN]=useState(null);
  const [steps,setSteps]=useState(false);
  // Coste efectivo de una posición: el del CSV si viniera, y para los metales el que teclees tú
  // (así el «sube/baja» sale — sin coste no hay % contra el que comparar, feedback 2026-07-17).
  const costOf=function(po){
    if(po.metal){ const n=importeLeido(mcost[po.ticker]); if(n>0) return n; }
    return po.cost;
  };
  // Cada fichero es O acciones O materias primas (formatos que no se parecen en nada, ver
  // revoParseCommodities). Se admiten VARIOS a la vez y se fusionan: la cartera de Revolut
  // vive repartida en dos extractos y pedir dos pasadas era pedir que se le olvide una.
  const analyzeAll=function(txts){
    setErr(null); setDoneN(null);
    // La memoria entre tandas (fiatRef) es lo que deja soltar el extracto en € hoy y el de metales
    // mañana, o Transacciones antes que Cartera: ver brokerAnalyze.
    const r=brokerAnalyze(ent, txts, fiatRef.current);
    // Un fichero que SOLO aporta datos de ayuda está perfectamente entendido: lo que falta es el
    // otro. Decirlo así, en vez de «formato raro», es la diferencia entre saber qué subir y
    // probar ficheros a ciegas.
    if(r.err){ setErr(r.err); setParsed(null); return; }
    const acc=r.acc;
    const m={};
    acc.positions.forEach(function(po){
      // el metal primero por su vía (más específica que el matcher por palabras del nombre)
      const sug=(po.metal?revoMetalSuggest(po.ticker,state.investments):null)
        || brokerSuggest({ticker:po.ticker,name:po.name}, brkSyncCandidates(state.investments, "revolut"));
      // Sin sugerencia clara el defecto es NO TOCAR (antes era «crear nueva» y el import
      // sembraba posiciones extra de valores ya vendidos — feedback 2026-07-13). Solo con
      // la cartera vacía compensa crear todo de serie.
      m[po.key]=sug||((state.investments||[]).length?"":"__new");
    });
    setParsed(acc); setMap(m);
  };
  const analyze=function(txt){ analyzeAll([txt!=null?txt:text]); };
  const onFile=function(e){
    const files=Array.prototype.slice.call((e.target&&e.target.files)||[]); if(!files.length) return;
    Promise.all(files.map(function(f){ return new Promise(function(res){
      const r=new FileReader(); r.onload=function(){ res(String(r.result||"")); }; r.onerror=function(){ res(""); }; r.readAsText(f);
    }); })).then(function(txts){
      // con un solo fichero se rellena el textarea (permite reintentar «Analizar»); con varios
      // no: pegados uno detrás de otro serían un churro que ningún parser reconoce.
      setText(txts.length===1?txts[0]:"");
      analyzeAll(txts);
    });
  };
  const mappedN=parsed?parsed.positions.filter(function(p){ return map[p.key]; }).length:0;
  const apply=function(){
    const pos=parsed.positions;
    set(function(s){
      let inv=(s.investments||[]).map(function(i){
        const po=pos.find(function(p){ return map[p.ticker]===i.id; });
        if(!po) return i;
        const pcost=costOf(po);
        const patch={ shares:po.shares };
        if(pcost!=null) patch.cost=pcost;        // metales: si tecleaste el coste, entra; si no, se respeta el que hubiera
        if(!i.isin) patch.ticker=po.ticker;      // nunca pisar un ISIN real con un ticker
        // el valor se re-escala al nuevo nº de participaciones con el último precio conocido
        // (value/shares viejos). Antes el valor se quedaba tal cual y el % contra el coste
        // nuevo salía disparatado: un Broadcom con más acciones que ayer aparecía a −39%
        // cuando Revolut decía −6% (feedback 2026-07-13, «rotísimo»).
        const pps=(i.shares>0 && i.value>0)?(i.value/i.shares):null;
        // sin precio por participación (p.ej. el oro, que se llevaba a mano y sin «shares»)
        // el valor de partida es el coste; si tampoco hay coste, se deja el que ya tenía.
        // En los dos casos dura un suspiro: fetchPrices() al final lo pone en vivo.
        patch.value=+((pps!=null?pps*po.shares:(pcost!=null?pcost:(i.value||0)))).toFixed(2);
        return Object.assign({},i,patch);
      });
      const created=pos.filter(function(p){ return map[p.ticker]==="__new"; }).map(function(po){
        // sin precio en vivo (Revolut no da ISIN para el feed) → value arranca = coste; el usuario lo afina a mano.
        // Metal: si tecleaste el coste entra (así el % sube/baja sale); si no, cost null (sin % falso)
        // y value lo pone el precio en vivo (XAU→oro spot).
        const pcost=costOf(po);
        return { id:uid(), ent:"revolut", name:po.name, ticker:po.ticker, shares:po.shares,
                 value:pcost!=null?pcost:0, cost:pcost!=null?pcost:null, cur:po.cur||"EUR" };
      });
      if(created.length) inv=inv.concat(created);
      return Object.assign({},s,{investments:inv});
    });
    setDoneN(mappedN); setParsed(null); setText("");
    // y nada más re-anclar, precios en vivo en silencio: el valor pasa de «último conocido» a real
    if(fetchPrices) setTimeout(function(){ fetchPrices(true); },50);
  };
  // Vive dentro de la ficha de su bróker en Mis bancos (D1, 19/11): sin tarjeta ni monograma propio.
  const cardProps={className:"bk-flow","data-broker-file":ent};
  // El fichero de otro bróker no se manda a «su tarjeta», que ya no existe: se dice que ese entra
  // con su cuenta desde Mis bancos.
  const errTxt=!err?null:(err==="aux"?t("bi_err_fiat"):(err==="pnl"?t("bi_err_pnl")
    :(err.indexOf("other:")===0?tf("bf_err_other",{x:entOf(err.slice(6)).label}):t("bi_err"))));
  return React.createElement("div",cardProps,
    React.createElement("div",{className:"hint",style:{marginTop:0,marginBottom:8}},t("bi_hint")),
    React.createElement("button",{className:"chip",style:{marginBottom:10},onClick:function(){ setSteps(!steps); }}, (steps?"▾ ":"▸ ")+t(card.btn)),
    steps && React.createElement("ol",{className:"bf-in",style:{margin:"0 0 12px",paddingLeft:18,fontSize:12.5,color:"var(--muted)",lineHeight:1.6}},
      (t(card.steps)||[]).map(function(st,i){ return React.createElement("li",{key:i,style:{marginBottom:4}}, st); })
    ),
    !parsed && doneN==null && React.createElement(React.Fragment,null,
      React.createElement("label",{className:"btn btn-ghost btn-block",style:{cursor:"pointer",marginBottom:8}}, t(card.file),
        React.createElement("input",{type:"file",accept:card.accept,multiple:true,style:{display:"none"},onChange:onFile})),
      React.createElement("textarea",{className:"af-in",style:{width:"100%",minHeight:70,fontFamily:"monospace",fontSize:11,boxSizing:"border-box"},placeholder:t("bi_paste_ph"),value:text,onChange:function(e){ setText(e.target.value); }}),
      React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:8},disabled:!text.trim(),onClick:function(){ analyze(); }}, t("bi_analyze"))
    ),
    // «aux» no es un fallo: el fichero se leyó bien y sus datos están guardados. Va en caja
    // neutra (no de alarma) para no dar por roto lo que ha funcionado.
    err && React.createElement("div",{className:err==="aux"?"hint":"alarmbox",style:{marginTop:10}}, errTxt),
    parsed && React.createElement("div",{className:"bf-in"},
      React.createElement("div",{className:"hint",style:{marginTop:6}}, tf(parsed.positions.length===1?"bi_summary_one":"bi_summary",{n:parsed.positions.length, from:parsed.from||"—", to:parsed.to||"—"})),
      parsed.skipped>0 && React.createElement("div",{className:"hint",style:{marginTop:0}}, tf("bi_skipped",{n:parsed.skipped})),
      mappedN<parsed.positions.length && React.createElement("div",{className:"hint",style:{marginTop:4}}, t("bi_unmatched_hint")),
      parsed.positions.map(function(po){
        // desglose de la reconstrucción («N compras · M ventas · splits») para poder auditar
        // por qué salen estas participaciones cuando no cuadran con la app de Revolut
        const ops=[ po.buys>0?tf("bi_buys",{n:po.buys}):null, po.sells>0?tf("bi_sells",{n:po.sells}):null, po.splits>0?tf("bi_splits",{n:po.splits}):null ].filter(Boolean).join(" · ");
        return React.createElement("div",{key:po.ticker,className:"row",style:{alignItems:"flex-start",flexDirection:"column",gap:6}},
          React.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",gap:10}},
            React.createElement("div",{style:{minWidth:0}},
              React.createElement("div",{className:"rname"},(po.metal?po.name:po.ticker)+(po.cur&&po.cur!=="EUR"?(" · "+po.cur):"")),
              React.createElement("div",{className:"rsub"}, po.shares+" "+t(po.metal?"bi_oz":"bi_shares")+(ops?(" · "+ops):""))),
            // el coste de un metal no viene en el extracto: si lo tecleaste abajo lo mostramos, si no «—»
            React.createElement("div",{className:"rval num"}, (function(){ const c=costOf(po); return c!=null?eur(c):"—"; })())),
          React.createElement("select",{className:"af-in",value:map[po.ticker]||"",onChange:function(e){ const v=e.target.value; setMap(function(m){ const n=Object.assign({},m); n[po.ticker]=v; return n; }); }},
            React.createElement("option",{value:""},t("bi_notouch")),
            React.createElement("option",{value:"__new"},t("tr_createnew")),
            (state.investments||[]).map(function(i){ return React.createElement("option",{key:i.id,value:i.id}, i.name+(i.cur==="USD"?" ($)":"")); })
          ),
          // Metal: campo OPCIONAL para teclear lo que te costó en €. Revolut no lo trae en el CSV,
          // así que sin esto el oro/plata nunca puede pintar «sube/baja». Lo dejamos a mano y claro
          // (feedback 2026-07-17). Solo se pide si vas a tocar la posición (mapeada o nueva).
          po.metal && map[po.ticker] && React.createElement("input",{className:"af-in num",inputMode:"decimal",
            placeholder:t("bi_metal_cost_ph"), value:mcost[po.ticker]||"",
            onChange:function(e){ const v=e.target.value; setMcost(function(m){ const n=Object.assign({},m); n[po.ticker]=v; return n; }); }}),
          po.metal && map[po.ticker] && importeMalEscrito(mcost[po.ticker]) && React.createElement("div",{className:"hint",role:"alert"},t("g_invalid"))
        );
      }),
      // Si el coste ha salido solo (extracto en € cruzado) hay que DECIRLO: si no, el usuario ve
      // un número que no ha tecleado y no sabe de dónde sale ni si puede fiarse.
      parsed.positions.some(function(p){ return p.metal; }) && React.createElement("div",{className:"hint",style:{marginTop:4}},
        t(parsed.positions.some(function(p){ return p.metal && p.cost!=null; })?"bi_metal_auto":"bi_metal_hint")),
      (parsed.dividends>0) && React.createElement("div",{className:"hint",style:{marginTop:2}}, tf("bi_cash_info",{int:eur(0), div:eur(parsed.dividends)})),
      React.createElement("div",{className:"hint",style:{marginTop:2}}, t("bi_usd_hint")),
      React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:12},disabled:mappedN===0,onClick:apply}, tf(mappedN===1?"bi_apply_one":"bi_apply",{n:mappedN})),
      React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:8},onClick:function(){ setParsed(null); }}, t("fj_cancel")),
      React.createElement("div",{className:"hint"},t("bi_apply_hint"))
    ),
    doneN!=null && React.createElement("div",{className:"hint",style:{color:"var(--mint)",fontWeight:700,marginTop:8}}, tf(doneN===1?"bi_done_one":"bi_done",{n:doneN}))
  );
}
/* Vista previa de DEGIRO / IBKR. Por fila: qué trae el fichero (participaciones, valor en su
   moneda) y el coste, o «—» con el porqué. Nada se aplica sin elegir a qué posición va. */
function BrokerFilePreview({parsed, ent, state, map, setMap, goneList, gone, setGone, mappedN, goneN, natAmt, apply, cancel, api}){
  // `api`: la misma vista para la conexión automática; solo cambian las frases que hablan de «fichero».
  const brokerName=entOf(ent).short||entOf(ent).label;
  const setOne=function(k,v){ setMap(function(m){ const n=Object.assign({},m); n[k]=v; return n; }); };
  const taken={}; Object.keys(map).forEach(function(k){ const v=map[k]; if(v && v!=="__new") taken[v]=1; });
  const sinPareja=parsed.positions.filter(function(p){ return !map[p.key]; });
  const warn=parsed.warnings||[];
  const sm={fontSize:12,color:"var(--muted)",lineHeight:1.4};
  const nPos=parsed.positions.length, nAp=mappedN+goneN;
  return React.createElement("div",{className:"bf-in"},
    // Una cartera de DEGIRO no trae fecha: sin ella, «· — → —» no dice nada y se quita.
    React.createElement("div",{className:"hint",style:{marginTop:6}}, (nPos===1?t("v4_inv_position"):tf("iv_positions",{n:nPos}))+(parsed.to?" · "+new Date(parsed.to+"T12:00:00").toLocaleDateString(loc(),{day:"2-digit",month:"short",year:"numeric"}):"")),
    sinPareja.length>0 && React.createElement("div",{style:{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",margin:"4px 0 6px"}},
      React.createElement("span",{className:"hint",style:{margin:0,flex:"1 1 160px"}}, t("bf_unmatched")),
      React.createElement("button",{type:"button",className:"chip","data-act":"bf-create-all",style:{minHeight:44},onClick:function(){
        setMap(function(m){ const n=Object.assign({},m); sinPareja.forEach(function(p){ n[p.key]="__new"; }); return n; }); }},
        sinPareja.length===1?t("bf_create_one"):tf("bf_create_all",{n:sinPareja.length}))),
    parsed.positions.map(function(po){
      // En la vía por conexión un coste que no llega no se pinta como «—» suelto: ya lo dice su línea.
      const cost=po.costEur!=null?eur(po.costEur):(po.cost!=null?natAmt(po.cost,po.cur):(api?null:"—"));
      /* Cripto (Kraken): la cantidad va en su unidad («0,25 BTC»), no en «participaciones», que son de
         fondos; y el símbolo no se repite en una tercera línea si ya es el nombre (filtro de diseño 19/11). */
      const cripto=api && !po.isin && po.sym && po.sym===po.name;
      const qty=po.shares.toLocaleString(loc(),{maximumFractionDigits:8})+" "+(cripto?po.sym:t("bi_shares"));
      return React.createElement("div",{key:po.key,className:"row","data-bf-row":po.key,style:{alignItems:"flex-start",flexDirection:"column",gap:6}},
        React.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",gap:10}},
          React.createElement("div",{style:{minWidth:0}},
            React.createElement("div",{className:"rname",style:{overflowWrap:"anywhere"}}, po.name+(po.cur!=="EUR"?" · "+po.cur:"")),
            React.createElement("div",{className:"rsub"}, qty+" · "+natAmt(po.valueHint,po.cur)),
            (po.isin||po.sym) && !cripto && React.createElement("div",{className:"rsub",style:{opacity:.8}}, po.isin||po.sym)),
          cost && React.createElement("div",{className:"rval num",style:{flex:"0 0 auto"}}, cost)),
        // Sin coste, o con coste sin anclar en €: se dice por qué en una línea.
        po.costWhy && React.createElement("div",{style:sm}, t("bf_cost_"+po.costWhy)),
        React.createElement("select",{className:"af-in bf-sel",value:map[po.key]||"",onChange:function(e){ setOne(po.key,e.target.value); }},
          React.createElement("option",{value:""},t("bi_notouch")),
          React.createElement("option",{value:"__new"},t("tr_createnew")),
          /* Una posición, una fila (revisión de dinero 19/11, R3): con dos filas a la misma solo se
             aplicaba la primera y la otra no sumaba nunca. La ya elegida en otra fila sale apagada. */
          (state.investments||[]).filter(function(i){ return brkTargetOk(i, ent); }).map(function(i){ return React.createElement("option",{key:i.id,value:i.id,disabled:!!taken[i.id]&&map[po.key]!==i.id}, i.ent===ent?i.name:i.name+" · "+(entOf(i.ent).short||entOf(i.ent).label)); })));
    }),
    goneList.length>0 && React.createElement("div",{style:{marginTop:10}},
      React.createElement("div",{className:"bk-sec",style:{marginBottom:4}}, api?tf("bx_gone_title",{x:brokerName}):t("bf_gone_title")),
      goneList.map(function(i){
        // El selector debajo y a todo el ancho, como en las filas de arriba: al lado, con letra
        // Enorme, el nombre bajaba a tres líneas.
        return React.createElement("div",{key:i.id,className:"row","data-bf-gone":i.id,style:{alignItems:"flex-start",flexDirection:"column",gap:6}},
          React.createElement("div",{className:"rname",style:{overflowWrap:"anywhere"}}, i.name),
          React.createElement("select",{className:"af-in bf-sel",value:gone[i.id]===""?"":"mark",
            onChange:function(e){ const v=e.target.value==="mark"?"mark":""; setGone(function(g){ const n=Object.assign({},g); n[i.id]=v; return n; }); }},
            React.createElement("option",{value:"mark"},t("bf_gone_mark")),
            React.createElement("option",{value:""},t("bi_notouch"))));
      })),
    warn.map(function(w,j){ return React.createElement("div",{key:j,className:"hint",style:{marginTop:4}}, tf("bf_w_"+w.k,{x:w.name||"",n:w.n||0})); }),
    (parsed.cash||[]).length>0 && React.createElement("div",{className:"hint",style:{marginTop:4}},
      tf(api?"bx_cash":"bf_cash",{x:parsed.cash.map(function(c){ return natAmt(c.amt,c.cur); }).join(" · ")})),
    React.createElement("div",{className:"hint",style:{marginTop:4}}, api?tf("bx_value",{x:brokerName}):t("bf_value_file")),
    React.createElement("div",{className:"bf-foot"},
      React.createElement("button",{className:"btn btn-ghost",style:{flex:"0 0 auto",minHeight:44},onClick:cancel}, t("fj_cancel")),
      /* Por conexión, «nada que aplicar» también es una respuesta: una cuenta vacía o todo en «no
         tocar» se confirma con «Listo» y queda decidido; si no, la primera lectura no acababa nunca. */
      React.createElement("button",{className:"btn btn-primary","data-act":"bf-apply",style:{flex:1,minHeight:44},disabled:nAp===0&&!api,onClick:apply}, nAp===0&&api?t("bx_review_done"):tf(nAp===1?"bi_apply_one":"bi_apply",{n:nAp})))
  );
}
