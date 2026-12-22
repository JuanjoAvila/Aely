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
      const bd=ev.kind==="error"?"var(--coral)":ev.kind==="feedback"?"var(--blue)":"var(--line)";
      const ic=ev.kind==="error"?"🐞 ":ev.kind==="feedback"?"💬 ":"👋 ";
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
