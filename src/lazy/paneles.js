/* PANELES DE AJUSTES QUE CASI NUNCA SE ABREN: Actividad, Privacidad y Términos, y Sugerencias. Van fuera del index
   desde la 4.26.319 (22/12/2026); los piden sus puertas de 10-app-components (`PuertaPanel`) al abrirlos. */
function ActividadHoja({events, onReload, onClose}){
  const [flt,setFlt]=useState("all");   // all | error | feedback
  useBackClose(true, onClose);   // gesto atrás del móvil: cierra esta pantalla
  const chip=function(on){ return {background:on?"var(--mint)":"var(--surface-2)",color:on?"var(--on-mint)":"var(--text)",border:on?"none":"1px solid var(--line)",borderRadius:20,padding:"6px 13px",fontSize:12.5,fontWeight:700,cursor:"pointer"}; };
  const nErr=(events||[]).filter(function(ev){ return ev.kind==="error"; }).length;
  const nFb=(events||[]).filter(function(ev){ return ev.kind==="feedback"; }).length;
  const nBeta=(events||[]).filter(function(ev){ return ev.kind==="beta"; }).length;   // veredictos de beta probada en el móvil
  const list=(events||[]).filter(function(ev){ return flt==="all" || ev.kind===flt; });
  return React.createElement("div",{style:PANEL_WRAP}, React.createElement("div",{style:PANEL_INNER},
    React.createElement(SubPushHead,{onBack:onClose,title:"👁 Actividad"}),
    React.createElement("div",{style:{color:"var(--muted)",fontSize:13,lineHeight:1.5,marginBottom:12}},
      events===null ? "Cargando…" : ((events||[]).length+" eventos · "+nErr+" error(es) · solo tú ves esto")),
    React.createElement("div",{style:{display:"flex",gap:8,marginBottom:12,flexWrap:"wrap"}},
      React.createElement("button",{style:chip(flt==="all"),onClick:function(){ setFlt("all"); }},"Todo"),
      React.createElement("button",{style:chip(flt==="error"),onClick:function(){ setFlt("error"); }},"🐞 Solo errores"+(nErr?" ("+nErr+")":"")),
      React.createElement("button",{style:chip(flt==="feedback"),onClick:function(){ setFlt("feedback"); }},"💬 Sugerencias"+(nFb?" ("+nFb+")":"")),
      React.createElement("button",{style:chip(flt==="beta"),onClick:function(){ setFlt("beta"); }},"🧪 Betas"+(nBeta?" ("+nBeta+")":""))),
    events!==null && list.length===0 && React.createElement("div",{style:{fontSize:13,color:"var(--muted)",padding:"14px 0"}},
      flt==="error" ? "Sin errores en los últimos eventos. 🎉" : flt==="feedback" ? "Sin sugerencias todavía (llegan desde el popup de Novedades)." : flt==="beta" ? "Ninguna beta revisada todavía (se aprueban desde Ajustes → Dev → Pruebas → Revisar esta beta)." : "Sin eventos todavía (los pings/errores de los usuarios aparecerán aquí)."),
    list.map(function(ev,i){
      const d=new Date(ev.created_at);
      const when=d.toLocaleDateString("es-ES",{day:"2-digit",month:"2-digit"})+" "+d.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"});
      const bd=ev.kind==="error"?"var(--coral)":ev.kind==="feedback"||ev.kind==="aviso"?"var(--blue)":"var(--line)";
      const ic=ev.kind==="error"?"🐞 ":ev.kind==="feedback"||ev.kind==="aviso"?"💬 ":"👋 ";
      return React.createElement("div",{key:i,style:{padding:"10px 12px",borderRadius:12,border:"1px solid "+bd,background:"var(--surface)",marginBottom:8,fontSize:12,lineHeight:1.5}},
        React.createElement("div",{style:{display:"flex",justifyContent:"space-between",gap:8}},
          React.createElement("span",{style:{fontWeight:800}},ic+(ev.email||"¿?")),
          React.createElement("span",{style:{color:"var(--muted-2)",flex:"0 0 auto"}},when)),
        ev.kind==="error" && React.createElement("div",{style:{color:"var(--coral)",overflowWrap:"anywhere"}},ev.message),
        ev.kind==="feedback" && React.createElement("div",{style:{overflowWrap:"anywhere"}},ev.message),
        ev.kind!=="ping" && ev.detail && React.createElement("div",{style:{color:"var(--muted-2)",fontSize:10.5,overflowWrap:"anywhere"}},ev.detail),
        React.createElement("div",{style:{color:"var(--muted-2)",fontSize:10.5}},"v"+(ev.app_version||"?")+" · "+(ev.platform||"?"))
      );
    }),
    React.createElement("button",{style:{width:"100%",padding:"12px",borderRadius:12,border:"1px solid var(--line)",background:"var(--surface-2)",color:"var(--text)",fontWeight:700,fontSize:14,marginTop:8,cursor:"pointer"},onClick:onReload},"↻ Recargar")
  ));
}

/* Privacidad DENTRO de la app (2026-07-17): antes era window.open("privacy.html","_blank"), que en
   el móvil abría una ventana sin safe-area (el título quedaba bajo el notch, «muy arriba») y de la
   que «costaba tirar para atrás». Ahora es un panel con cabecera, gesto atrás y el mismo diseño que
   el resto — mismo patrón que Actividad. El contenido va en i18n (pv_*), en los tres idiomas.
   `k` elige el texto: "pv" privacidad, "tm" términos de uso (12/12, fila 5 de la lista de salida: el
   alta enlaza los dos sin salir de la app). `z` lo sube por encima de la hoja de cuenta (z120). */
function PrivacidadHoja({onClose, k, z}){
  useBackClose(true, onClose);   // gesto atrás del móvil: cierra esta pantalla
  /* Claves escritas enteras (no K+"_title"): i18n-keys las busca literales para saber que se usan. */
  const L=k==="tm"
    ? ["📄 ",t("tm_title"),t("tm_updated"),t("tm_s1_h"),t("tm_s1"),t("tm_s2_h"),t("tm_s2"),t("tm_s3_h"),t("tm_s3"),t("tm_s4_h"),t("tm_s4")]
    : ["🛡️ ",t("pv_title"),t("pv_updated"),t("pv_s1_h"),t("pv_s1"),t("pv_s2_h"),t("pv_s2"),t("pv_s3_h"),t("pv_s3"),t("pv_s4_h"),t("pv_s4")];
  const wrap={position:"fixed",inset:0,zIndex:z||96,overflowY:"auto",background:"var(--bg)",color:"var(--text)",padding:"calc(var(--safe-top) + 18px) 18px calc(var(--safe-bottom) + 32px)",fontFamily:"'Manrope',sans-serif"};
  const inner={maxWidth:560,margin:"0 auto"};
  const card={background:"var(--sur)",border:"1px solid var(--line-soft)",borderRadius:18,padding:"6px 16px 14px",marginTop:14,boxShadow:"var(--shadow)"};
  const h2={fontSize:14.5,fontWeight:800,color:"var(--mint)",margin:"16px 0 8px",letterSpacing:.2};
  const pS={fontSize:14,lineHeight:1.6,color:"var(--text)",margin:0};
  const sec=function(h, body){
    return React.createElement("div",{style:card},
      React.createElement("div",{style:Object.assign({},h2,{marginTop:8})}, h),
      Array.isArray(body)
        ? React.createElement("ul",{style:{margin:0,paddingLeft:"1.15em"}}, body.map(function(x,i){ return React.createElement("li",{key:i,style:{fontSize:14,lineHeight:1.6,marginBottom:6}}, x); }))
        : React.createElement("p",{style:pS}, body)
    );
  };
  return React.createElement("div",{style:wrap}, React.createElement("div",{style:inner},
    React.createElement(SubPushHead,{onBack:onClose,title:L[0]+L[1]}),
    React.createElement("div",{style:{color:"var(--muted)",fontSize:12.5,marginBottom:4}}, L[2]),
    sec(L[3], L[4]),
    sec(L[5], L[6]),
    sec(L[7], L[8]),
    sec(L[9], L[10])
  ));
}

/* Sugerencias con pantalla propia (2026-07-18): antes la caja vivía dentro del popup de
   Novedades y quedaba enterrada entre versiones. Novedades queda solo como historial. */
function SugerenciasHoja({state, set, showToast, onClose}){
  useBackClose(true, onClose);
  const [fb,setFb]=useState("");
  const [sending,setSending]=useState(false);
  const notes=(state&&state.verNotes)||[];
  const sendFb=function(){
    const txt=fb.trim(); if(!txt||sending) return;
    // El apunte se guarda SIEMPRE en el estado (sincroniza y se ve abajo); el envío a
    // app_events es aparte y avisa si no pudo (sin perder nada).
    const note={id:uid(), v:CONFIG.APP_VERSION, text:txt, date:new Date().toISOString()};
    set(function(s){ return Object.assign({},s,{verNotes:[note].concat(s.verNotes||[])}); });
    setSending(true);
    Promise.resolve().then(function(){ return cloud.feedback(txt); })
      .then(function(){ showToast(t("wn_fb_sent")); })
      .catch(function(){ showToast(t("wn_fb_offline")); })
      .then(function(){ setSending(false); });
    setFb("");
  };
  const delNote=function(id){ set(function(s){ return Object.assign({},s,{verNotes:(s.verNotes||[]).filter(function(n){ return n.id!==id; })}); }); };
  const inp={width:"100%",minHeight:96,padding:"10px 12px",borderRadius:12,border:"1px solid var(--line)",background:"var(--bg-2)",color:"var(--text)",fontSize:14,fontFamily:"'Manrope',sans-serif",boxSizing:"border-box",resize:"vertical"};
  return React.createElement("div",{style:PANEL_WRAP}, React.createElement("div",{style:PANEL_INNER},
    React.createElement(SubPushHead,{onBack:onClose,title:t("wn_fb_title")}),
    React.createElement("div",{style:{color:"var(--muted)",fontSize:13,lineHeight:1.5,marginBottom:12}}, t("wn_fb_hint")),
    React.createElement("textarea",{style:inp,placeholder:t("wn_fb_ph"),value:fb,onChange:function(e){ setFb(e.target.value); }}),
    React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:10},disabled:!fb.trim()||sending,onClick:sendFb}, sending?"…":("💬 "+t("wn_fb_send"))),
    notes.length>0 && React.createElement("div",{style:{marginTop:16}},
      React.createElement("div",{style:{fontWeight:700,fontSize:12,color:"var(--muted)",marginBottom:6}}, t("wn_yours")),
      notes.map(function(n){ return React.createElement("div",{key:n.id,style:{display:"flex",gap:8,alignItems:"flex-start",padding:"7px 0",borderTop:"1px solid var(--line)",fontSize:12,lineHeight:1.5}},
        React.createElement("div",{style:{flex:1,overflowWrap:"anywhere"}}, React.createElement("span",{style:{color:"var(--muted-2)"}},"v"+n.v+" · "+new Date(n.date).toLocaleDateString(loc(),{day:"2-digit",month:"2-digit"})+" — "), n.text),
        React.createElement("button",{className:"ex-del",title:"🗑",onClick:function(){ delNote(n.id); }},"🗑")); })
    )
  ));
}

/* «CONTAR UN PROBLEMA» (orden 69). La cola vive en el móvil (mcAvisos*, 00-core): se guarda ANTES de enviar y
   cada aviso lleva su id, que es lo que impide repetirlo si la respuesta se pierde por el camino. */
function avisoId(){
  return "av-"+Array.from(crypto.getRandomValues(new Uint8Array(12)),function(b){ return ("0"+b.toString(16)).slice(-2); }).join("");
}
/* La tabla no tiene clave única: un insert sin respuesta puede haber entrado. Se apunta en la cola antes de mandarlo y,
   mientras no pasen estos 2 minutos, solo se busca su fila; no se manda otra. Vale también tras cerrar la app y entre
   pestañas. AVISO_LIBRE ocupa lo mismo que una fecha: apuntar el intento no necesita sitio con el móvil lleno. */
const AVISO_GRACIA=120000, AVISO_LIBRE=1e12;
var _avisosYendo=null, _avisosVivos={}, _avisosVisto={}, _avisosReloj=0, _avisosEspera=60000;
/* Cuánto hace del intento. La hora del móvil se ajusta sola y un salto de 3 minutos soltaba un segundo envío con el
   primero en marcha: solo cuenta para lo pasado antes de ver la marca (app reabierta); desde ahí, el reloj que no salta. */
function avisoHace(id, intento){
  let v=_avisosVisto[id];
  if(!v||v.i!==intento) v=_avisosVisto[id]={i:intento,h:Math.max(0,Date.now()-intento),m:performance.now()};
  return v.h+performance.now()-v.m;
}
/* Envía lo pendiente, de uno en uno. `true` = no queda nada. Una sola tanda a la vez: arranque, vuelta de la
   red y botón pueden coincidir. */
function avisosVacia(){
  if(!_avisosYendo) _avisosYendo=avisosTurno().then(function(ok){
    _avisosYendo=null;
    const de=mcAvisosDe();
    if(ok&&de&&mcAvisosLee(de).some(mcAvisoPendiente)) return avisosVacia();   // llegó otro al cerrar la tanda
    // Con la red puesta nadie más lo despierta (freno, nube caída): se insiste, cada vez más espaciado.
    clearTimeout(_avisosReloj);
    if(ok||!de) _avisosEspera=60000;
    else{ _avisosReloj=setTimeout(avisosVacia,_avisosEspera); _avisosEspera=Math.min(_avisosEspera*2,1800000); }
    return ok;
  });
  return _avisosYendo;
}
// Entre pestañas manda el cerrojo del navegador; donde no lo haya queda la marca del intento.
async function avisosTurno(){
  const cerrojo=typeof navigator!=="undefined"&&navigator.locks;
  try{ return cerrojo?await cerrojo.request("mc-avisos",{ifAvailable:true},function(c){ return c?avisosTanda():false; }):await avisosTanda(); }catch(e){ return false; }
}
// Siempre sobre lo que hay AHORA en el disco: otra pestaña puede haber guardado desde que se pintó la lista.
function avisoPon(de, id, mas){
  const x=mcAvisosLee(de).find(function(y){ return y.id===id||!!y.va&&y.va.id===id; });
  return !!x&&mcAvisoGuarda(de,Object.assign({},x,x.id===id?mas:{va:Object.assign({},x.va,mas)}));
}
async function avisosTanda(){
  const vistos={}; let todo=true;
  for(;;){
    const de=mcAvisosDe(); if(!de) return false;
    const a=mcAvisosLee(de).find(function(x){ return mcAvisoPendiente(x)&&!vistos[x.ok?x.va.id:x.id]; });
    if(!a){
      mcAvisosLee(de).slice(40).forEach(function(x){ if(!mcAvisoPendiente(x)) localStorage.removeItem(MC_AVISO+de+":"+x.id); });
      return todo;
    }
    const va=a.ok?a.va:null, id=va?va.id:a.id;
    const m=va?{id:id,tipo:"respuesta",re:a.id,va:va.si,arreglo:va.v,banco:va.banco,at:va.at,ver:va.ver}:Object.assign({},a,{ok:undefined,va:undefined,intento:undefined});
    vistos[id]=1;
    let salio, reloj, vencido=false, marcado=false, sale;
    const corte=typeof AbortController==="function"?new AbortController():null;
    const marca=function(){
      if(vencido||mcSandboxTransition()||mcAvisosDe()!==de) return false;
      const x=mcAvisosLee(de).find(function(y){ return y.id===a.id; }), y=va?x&&x.va:x;
      if(!y||y.id!==id||y.ok||performance.now()-_avisosVivos[id]<AVISO_GRACIA||avisoHace(id,y.intento||0)<AVISO_GRACIA) return false;
      const ya=Date.now(); marcado=avisoPon(de,id,{intento:ya});
      // Si ajustan la hora justo a la del intento anterior, la marca sale igual: la espera empieza de nuevo de todas formas.
      if(marcado){ sale=_avisosVivos[id]=performance.now(); delete _avisosVisto[id]; avisoHace(id,ya); }
      return marcado;
    };
    // Una red colgada no contesta nunca y dejaría la cola cerrada hasta reabrir la app. Tampoco cuenta como vivo más de
    // los 2 minutos: puede no acabar ni al cortarlo, y perder el aviso es peor que otra fila con su mismo id.
    try{
      const envio=cloud.aviso(de,m,marca,corte&&corte.signal), fin=function(){ if(_avisosVivos[id]===sale) delete _avisosVivos[id]; };
      envio.then(fin,fin);
      salio=await Promise.race([envio,new Promise(function(r){ reloj=setTimeout(function(){ vencido=true; if(corte) corte.abort(); r(); },20000); })]);
    }catch(e){}
    clearTimeout(reloj);
    if(salio===undefined) return false;   // sin red o sin respuesta: a los demás les pasaría igual
    if(salio!==true){ todo=false; if(salio===false&&marcado) avisoPon(de,id,{intento:AVISO_LIBRE}); continue; }
    if(!avisoPon(de,id,{ok:true,mov:undefined,diag:undefined,intento:undefined})) return false;   // enviado: ya no ocupa
    window.dispatchEvent(new Event("mc-avisos"));
  }
}
/* Lo que se contesta baja en su fichero, como las novedades: [{id, v}] para lo arreglado y [{id, e}] para las demás
   respuestas. La app publicada antes de las respuestas solo lee las que traen `v`, así que ve las otras como «Enviado». */
function avisosResueltos(){
  return fetch(releaseNotesUrl().replace("release-notes.json","avisos-resueltos.json"),{credentials:"same-origin"})
    .then(function(r){ return r.ok?r.json():[]; })
    .then(function(x){ return Array.isArray(x)?x.filter(function(r){ return r&&typeof r.id==="string"&&(typeof r.e==="string"||/^\d+\.\d+\.\d+$/.test(r.v)); }):[]; })
    .catch(function(){ return []; });
}
/* Versión que lo arregla, o null. Solo cuenta la que ya lleva puesta: antes no puede comprobarlo. */
function avisoArreglo(a, res, ver){
  return res.reduce(function(v,r){ return r.id===a.id&&r.v&&!mcIsNewer(r.v,mcVerBase(ver))&&(!v||mcIsNewer(r.v,v))?r.v:v; },null);
}
/* Las frases son las aprobadas, tal cual: la app no redacta otras. */
const AVISO_FRASES={dato:"av_r_dato",sabido:"av_r_sabido",ayuda:"av_r_ayuda",apuntada:"av_r_apuntada",no:"av_r_no",banco:"av_r_banco",borrar:"av_r_borrar",fuera:"av_r_fuera"};
// Manda la última. Una que esta versión no conoce (servidor más nuevo) deja el aviso en «Enviado».
function avisoRespuesta(a, res){
  const e=res.reduce(function(x,r){ return r.id===a.id&&typeof r.e==="string"?r.e:x; },null);
  return Object.prototype.hasOwnProperty.call(AVISO_FRASES,e)?e:null;
}
// Un «no» vuelve a preguntar cuando sale un arreglo posterior; un «sí» queda cerrado.
function avisoPregunta(a, v){ return !!(a.ok&&v&&(!a.va||a.va.banco||(!a.va.si&&mcIsNewer(v,a.va.v)))); }
/* Del diagnóstico de «Paga un recibo» sale solo el porqué, contado: su texto entero lleva nombre, importe y referencia de
   todos los recibos del mes, y quien avisa habla de un movimiento. El motivo va tras la última flecha, sin su paréntesis. */
function avisoDiag(state, exp){
  const n={}, rel=expensePaymentRelationUI(state,exp), igual=fixedPaymentIdentity(expenseBankOf(exp),exp);
  reciboDiagText(state,exp).split("\n").forEach(function(l){
    if(l.indexOf("RECIBO ")!==0) return;
    const m=l.slice(l.lastIndexOf("→ ")+2).replace(/ \(.*$/,""); n[m]=(n[m]||0)+1;
  });
  return ["origen:"+String(exp.source||"-").split(/[:#~]/)[0]+" estado:"+(exp.status||"-")+" posible repetido:"+!!exp.possibleDup+" relación:"+(rel?rel.kind:"-"),
    "iguales en el extracto:"+(state.bankTx||[]).filter(function(x){ return fixedPaymentIdentity(x.ent,x)===igual; }).length,
    "recibos del mes: "+(Object.keys(n).map(function(m){ return m+" "+n[m]; }).join(" · ")||"ninguno")].join("\n");
}
function avisoMov(state, exp){
  let diag;
  try{ diag=avisoDiag(state,exp); }catch(e){}   // un diagnóstico roto no puede impedir contar el fallo
  return {mov:{id:exp.id,date:exp.date,merchant:exp.merchant,amount:exp.amount,income:!!exp.income,category:exp.category,sub:exp.sub,bank:expenseBankOf(exp)},diag:diag};
}
function AvisosHoja({exp, state, set, showToast, onClose, onSalir}){
  useBackClose(true, onClose);
  const de=mcAvisosDe();
  const [tipo,setTipo]=useState(null);
  const [txt,setTxt]=useState("");
  const [yendo,setYendo]=useState(false);
  const [res,setRes]=useState([]);
  const [,setVez]=useState(0);
  const candado=useRef(false);
  const pinta=function(){ setVez(function(n){ return n+1; }); };
  useEffect(function(){
    let vivo=true;
    window.addEventListener("mc-avisos",pinta); window.addEventListener("storage",pinta);
    avisosResueltos().then(function(r){ if(vivo) setRes(r); });
    avisosVacia();
    return function(){ vivo=false; window.removeEventListener("mc-avisos",pinta); window.removeEventListener("storage",pinta); };
  },[]);
  useEffect(function(){ if(!de) onClose(); },[de]);
  if(!de) return null;
  // Con la cartera de otra persona delante, sus movimientos no salen de aquí.
  const propia=mcDataUidDe(de)===de&&!mcDatosDudoso(de);
  const tipos=[["falta",t("av_falta")],["sobra",t("av_sobra")],["repetido",t("av_repetido")],["importe",t("av_importe")],
    ["ajeno",t("av_ajeno")],["carga",t("av_carga")],["idea",t("av_idea")],["otra",t("av_otra")]];
  const lista=mcAvisosLee(de);
  const enviar=function(){
    if(!tipo||candado.current) return;
    // Con el formulario abierto pueden cambiar la cuenta o la cartera: se vuelve a mirar al guardar.
    if(mcAvisosDe()!==de){ showToast(t("err_generic")); return; }
    const a=Object.assign({id:avisoId(),tipo:tipo,texto:txt.trim(),at:new Date().toISOString(),ver:CONFIG.APP_VERSION,donde:exp?"movimiento":"ajustes",intento:AVISO_LIBRE},
      exp&&propia&&mcDataUidDe(de)===de&&!mcDatosDudoso(de)?avisoMov(state,exp):null);
    if(!mcAvisoGuarda(de,a)){ showToast(t("av_full")); return; }
    candado.current=true; setYendo(true); setTipo(null); setTxt("");
    avisosVacia().then(function(ok){ candado.current=false; setYendo(false); showToast(t(ok?"av_sent":"av_saved")); });
  };
  /* Mis bancos, Ajustes y la ayuda se abren por debajo de esta hoja y de la ficha: primero se cierra todo, y no
     se abre nada hasta que History ha terminado de volver. */
  const sal=function(abre){
    onClose(); if(onSalir) onSalir();
    let n=0;
    setTimeout(function espera(){ if(_mcIgnorePop&&++n<20) return setTimeout(espera,20); abre(); }, onSalir?450:60);
  };
  const abre=function(nombre,detail){ window.dispatchEvent(new CustomEvent(nombre,{detail:detail})); };
  const botones={
    ayuda:["ayuda",t("av_abrir_ayuda"),function(){
      abre("mc-open-help",helpOpenDetail(state,null,set&&function(ok){
        set(function(s){ return Object.assign({},s,{settings:Object.assign({},s.settings,{helpAiOk:!!ok,helpAiAsked:true})}); });
      }));
    }],
    banco:["bancos",t("bp_title"),function(){ abre("mc-open-banks",{focus:null}); }],
    borrar:["ajustes",t("av_ir_ajustes"),function(){ abre("mc-open-settings"); setTimeout(function(){ abre("mc-settings-grupo","account"); },80); }]
  };
  const boton=function(id,texto,onClick){
    return React.createElement("button",{key:id,type:"button",className:"v4-chip","data-testid":"aviso-"+id,onClick:onClick},texto);
  };
  // Los nombres de banco son los de sus cuentas; con la cartera de otra persona delante no salen de aquí.
  const bancos=propia?Array.from(new Set(widgetBankAccounts(state).map(function(c){ return c.ent; }))):[];
  const nombreBanco=function(e){ return e==="otro"?t("av_otro"):entOf(e).label; };
  const responde=function(a,campos){
    if(mcAvisosDe()!==de) return;
    if(!avisoPon(de,a.id,{va:Object.assign({id:avisoId(),at:new Date().toISOString(),ver:CONFIG.APP_VERSION,intento:AVISO_LIBRE},campos)})) showToast(t("av_full"));
    pinta(); avisosVacia();
  };
  const para=function(e){ e.stopPropagation(); };   // los gestos del portal suben a la pestaña o al cajón
  return React.createElement("div",{className:"mc-panel","data-testid":"avisos",style:PANEL_WRAP,onTouchStart:para,onTouchMove:para,onTouchEnd:para,onTouchCancel:para}, React.createElement("div",{style:PANEL_INNER},
    React.createElement(SubPushHead,{onBack:onClose,title:t("av_title")}),
    React.createElement("div",{className:"hint",style:{marginBottom:14}}, t(!exp?"av_hint":propia?"av_hint_mov":"av_hint_sin")),
    exp&&propia&&React.createElement("div",{style:{fontWeight:700,fontSize:14,marginBottom:14,overflowWrap:"anywhere"}}, exp.merchant+" · "+eur(exp.amount)),
    React.createElement("div",{style:{fontWeight:700,fontSize:13,marginBottom:8}}, t("av_que")),
    React.createElement("div",{className:"v4-chips wrap"}, tipos.map(function(x){ return React.createElement("button",{key:x[0],type:"button",className:"v4-chip"+(tipo===x[0]?" on":""),
      "aria-pressed":tipo===x[0],"data-testid":"aviso-"+x[0],onClick:function(){ setTipo(x[0]); }},x[1]); })),
    React.createElement("textarea",{placeholder:t("av_ph"),"aria-label":t("av_ph"),maxLength:2000,value:txt,onChange:function(e){ setTxt(e.target.value); },
      style:{width:"100%",minHeight:96,padding:"10px 12px",borderRadius:12,border:"1px solid var(--line)",background:"var(--bg-2)",color:"var(--text)",fontSize:14,fontFamily:"'Manrope',sans-serif",boxSizing:"border-box",resize:"vertical"}}),
    React.createElement("button",{type:"button",className:"btn btn-primary btn-block",style:{marginTop:10},"data-testid":"aviso-enviar",disabled:!tipo||yendo,onClick:enviar}, yendo?"…":t("wn_fb_send")),
    lista.length>0&&React.createElement("div",{style:{marginTop:22}},
      React.createElement("div",{style:{fontWeight:700,fontSize:13,marginBottom:6}}, t("av_mine")),
      lista.map(function(a){
        const v=avisoArreglo(a,res,CONFIG.APP_VERSION), pregunta=avisoPregunta(a,v), n=tipos.find(function(x){ return x[0]===a.tipo; });
        const r=a.ok&&!v?avisoRespuesta(a,res):null, dicho=r==="dato"&&a.va&&a.va.banco;
        return React.createElement("div",{key:a.id,"data-testid":"aviso-fila",style:{padding:"10px 0",borderTop:"1px solid var(--line)",fontSize:13,lineHeight:1.5}},
          React.createElement("div",{style:{display:"flex",justifyContent:"space-between",gap:10}},
            React.createElement("span",{style:{fontWeight:700}}, n?n[1]:a.tipo),
            React.createElement("span",{style:{color:"var(--muted)",flex:"0 0 auto"}}, new Date(a.at).toLocaleDateString(loc(),{day:"2-digit",month:"2-digit"}))),
          a.texto&&React.createElement("div",{style:{overflowWrap:"anywhere"}}, a.texto),
          React.createElement("div",{"data-testid":"aviso-estado",style:{color:a.ok&&v?"var(--mint)":r?"var(--text)":"var(--muted)"}},
            !a.ok?t("av_st_wait"):r?t(AVISO_FRASES[r])+(dicho?" · "+nombreBanco(dicho):""):!v?t("av_st_sent"):tf("av_st_fixed",{v:v})+(pregunta||!a.va?"":" · "+t(a.va.si?"av_va":"av_no_va"))),
          pregunta&&React.createElement("div",{style:{display:"flex",alignItems:"center",gap:8,marginTop:6}},
            React.createElement("span",{style:{flex:1,fontWeight:700}}, t("av_ask")),
            React.createElement("button",{type:"button",className:"v4-chip","data-testid":"aviso-si",onClick:function(){ responde(a,{si:true,v:v}); }}, t("av_yes")),
            React.createElement("button",{type:"button",className:"v4-chip","data-testid":"aviso-no",onClick:function(){ responde(a,{si:false,v:v}); }}, t("av_no"))),
          r==="dato"&&!dicho&&React.createElement("div",{className:"v4-chips wrap",style:{marginTop:6}},
            bancos.concat("otro").map(function(e){ return boton(e==="otro"?"otro":"banco-"+e,nombreBanco(e),function(){ responde(a,{banco:e}); }); })),
          Object.prototype.hasOwnProperty.call(botones,r)&&React.createElement("div",{className:"v4-chips wrap",style:{marginTop:6}},
            boton(botones[r][0],botones[r][1],function(){ sal(botones[r][2]); })));
      }))
  ));
}
