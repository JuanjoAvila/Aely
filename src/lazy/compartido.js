/* COMPARTIDO, la pantalla entera (Ajustes → Hogar y compartido): el hogar, «Hogar este mes» y los grupos de gastos.
   Fuera del index desde el 23/12/2026: se abre de tarde en tarde. La pide `SharedPanel` de 10-app-components.
   Las cuentas y la foto que se sube al hogar no están aquí: siguen en 08 y 13, con sus pruebas. Aquí, solo las
   dos que no usa nadie más: el saldo de un grupo y el banco de la aportación. */

// Balances de un grupo: neto por persona (+ le deben / − debe) y liquidación mínima (quién paga a quién).
function sharedBalances(g){
  const people=(g&&g.people)||[];
  const bal={}; people.forEach(function(p){ bal[p]=0; });
  ((g&&g.expenses)||[]).forEach(function(e){
    const amt=e.amount||0; if(!amt) return;
    const parts=(e.parts&&e.parts.length)?e.parts:people; if(!parts.length) return;
    const share=amt/parts.length;
    bal[e.payer]=(bal[e.payer]||0)+amt;
    parts.forEach(function(p){ bal[p]=(bal[p]||0)-share; });
  });
  Object.keys(bal).forEach(function(k){ bal[k]=+bal[k].toFixed(2); });
  const cred=[], deb=[];
  Object.keys(bal).forEach(function(k){ if(bal[k]>0.005)cred.push({name:k,amt:bal[k]}); else if(bal[k]<-0.005)deb.push({name:k,amt:-bal[k]}); });
  cred.sort(function(a,b){return b.amt-a.amt;}); deb.sort(function(a,b){return b.amt-a.amt;});
  const settle=[]; let i=0,j=0;
  while(i<deb.length&&j<cred.length){ const pay=Math.min(deb[i].amt,cred[j].amt); settle.push({from:deb[i].name,to:cred[j].name,amount:+pay.toFixed(2)}); deb[i].amt-=pay; cred[j].amt-=pay; if(deb[i].amt<0.005)i++; if(cred[j].amt<0.005)j++; }
  return {bal:bal, settle:settle, total:+(((g&&g.expenses)||[]).reduce(function(a,e){return a+(e.amount||0);},0)).toFixed(2)};
}

// El banco donde suele entrar: el de la última aportación apuntada, o null.
function convivenciaBancoHabitual(s){
  let best=null;
  (s.expenses||[]).forEach(function(e){ if(e&&CAT_HOGAR_IN[e.category]&&(!best||dateMs(e.date)>dateMs(best.date))) best=e; });
  return best?expenseBankOf(best):null;
}

function HogarMesCard({state, set, showToast, uid:userId}){
  const conv=convivenciaDe(state);
  const now=new Date(), y=now.getFullYear(), m=now.getMonth()+1;
  const [form,setForm]=useState(null);
  const [wiz,setWiz]=useState(null);
  const [cortando,setCortando]=useState(false);
  const cfg=state.convivencia||{};
  const bancos=(function(){ const seen={}, out=[]; (state.accounts||[]).forEach(function(a){ if(a&&a.ent&&a.ent!=="efectivo"&&!seen[a.ent]){ seen[a.ent]=1; out.push(a.ent); } }); return out; })();
  const abrirForm=function(){
    const mm=cfg.matcher||{};
    const fl=convivenciaFlujo(state);
    setForm({persona:cfg.persona||"", importe:String(cfg.importe||CONVIVENCIA_DEF.importe), desde:cfg.desde||convYm(y,m)+"-01",
      texto:mm.texto||"", cats:Array.isArray(cfg.cats)?cfg.cats.slice():CONVIVENCIA_DEF.cats.slice(),
      banco:cfg.banco||(fl&&fl.to)||convivenciaBancoHabitual(state)||bancos[0]||""});
  };
  const guardar=function(){
    const imp=parseFloat(String(form.importe).replace(",","."));
    if(!(imp>0)||!CONV_DIA_RE.test(form.desde)) return;
    set(function(s){
      let n=convivenciaActivar(s,{persona:form.persona.trim(), importe:+imp.toFixed(2), desde:form.desde, cats:form.cats, banco:form.banco||null, matcher:Object.assign({},(s.convivencia&&s.convivencia.matcher)||{},{texto:form.texto.trim()})});
      const fl=convivenciaFlujo(n);
      if(fl&&form.banco&&fl.to!==form.banco) n=convivenciaPrever(n, form.banco);
      return n;
    });
    setForm(null); if(showToast) showToast(t("cv_saved"));
  };
  // Antes de cortar, copia del estado en la nube (`convivenciaCopiaAntes`); si falla, se pregunta.
  const aplicar=function(){
    const sel=Object.keys(wiz).filter(function(k){ return wiz[k]; }).map(function(k){ const p=k.split("|"); return {kind:p[0], id:p.slice(1).join("|")}; });
    if(!sel.length){ setWiz(null); return; }
    if(cortando) return;
    setCortando(true);
    const cortar=function(msg){ set(function(s){ return convivenciaCortarRepartos(s,sel); }); setWiz(null); setCortando(false); if(showToast) showToast(t(msg)); };
    convivenciaCopiaAntes(userId, state).then(function(r){ cortar(r==="ok"?"cv_copia_ok":"cv_cut_done"); }, function(){
      askConfirm({title:t("cv_cut_title"), sub:t("cv_copia_err"), ok:t("cv_cut_apply")}).then(function(yes){ if(yes) cortar("cv_cut_done"); else setCortando(false); });
    });
  };
  const prever=function(on){
    set(function(s){ return on?convivenciaPrever(s, cfg.banco||convivenciaBancoHabitual(s)||bancos[0]):convivenciaQuitarPrevision(s); });
    if(showToast) showToast(t(on?"cv_prever_done":"cv_prever_off"));
  };
  const deshacer=function(){ set(function(s){ return convivenciaDeshacerCorte(s); }); if(showToast) showToast(t("cv_undo_done")); };
  if(form){
    const togCat=function(id){ setForm(Object.assign({},form,{cats:form.cats.indexOf(id)>=0?form.cats.filter(function(x){ return x!==id; }):form.cats.concat([id])})); };
    return React.createElement("div",{className:"card add-form","data-testid":"cv-form",style:{padding:"14px 16px",marginBottom:12}},
      React.createElement("div",{className:"gm-sec-h"}, t("cv_title")),
      React.createElement("div",{className:"af-row"},
        React.createElement("input",{className:"af-in",placeholder:t("cv_persona_ph"),value:form.persona,onChange:function(e){ setForm(Object.assign({},form,{persona:e.target.value})); }}),
        React.createElement("input",{className:"af-in num",inputMode:"decimal",value:form.importe,onChange:function(e){ setForm(Object.assign({},form,{importe:e.target.value})); }})),
      React.createElement("input",{className:"af-in",style:{marginTop:8},placeholder:t("cv_texto_ph"),value:form.texto,onChange:function(e){ setForm(Object.assign({},form,{texto:e.target.value})); }}),
      /* #754: el calendario y el desplegable de la app (AeFecha, AeSelect), nunca el date ni el <select> del sistema. */
      React.createElement("div",{className:"ae-grid",style:{marginTop:8}},
        React.createElement(AeFecha,{value:form.desde,attrs:{"data-cv":"desde"},
          onChange:function(v){ setForm(Object.assign({},form,{desde:v})); }}),
        bancos.length>0&&React.createElement(AeSelect,{name:"cv-banco",ariaLabel:t("cv_banco"),value:form.banco,
          options:bancos.map(function(b){ return {value:b,label:entOf(b).label}; }),
          onChange:function(v){ setForm(Object.assign({},form,{banco:v})); }})),
      React.createElement("div",{className:"mlabel",style:{textAlign:"left",margin:"8px 0 4px"}}, t("cv_cats")),
      React.createElement("div",{className:"sh-parts"}, XC.map(function(c){ const on=form.cats.indexOf(c.id)>=0; return React.createElement("button",{key:c.id,type:"button",className:"sh-part"+(on?" on":""),onClick:function(){ togCat(c.id); }}, c.icon+" "+catName(c.id)); })),
      React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:10},onClick:guardar}, t("cv_save")),
      React.createElement("button",{className:"btn btn-ghost btn-block",onClick:function(){ setForm(null); }}, t("sh_cancel")));
  }
  if(!conv) return React.createElement("button",{className:"btn btn-ghost btn-block","data-testid":"cv-activar",style:{marginBottom:12},onClick:abrirForm}, "🏠 "+t("cv_activar"));
  if(wiz){
    const cand=convivenciaCandidatos(state);
    return React.createElement("div",{className:"card","data-testid":"cv-wizard",style:{padding:"14px 16px",marginBottom:12}},
      React.createElement("div",{className:"gm-sec-h"}, t("cv_cut_title")),
      React.createElement("div",{className:"hint",style:{marginBottom:8}}, tf("cv_cut_hint",{desde:fmtIsoCorto(conv.desde)})),
      cand.length===0&&React.createElement("div",{className:"hint"}, t("cv_cut_none")),
      cand.map(function(x){ const k=x.kind+"|"+x.id; return React.createElement("label",{key:k,className:"sh-exp",style:{cursor:"pointer"}},
        React.createElement("input",{type:"checkbox",checked:!!wiz[k],onChange:function(e){ const n=Object.assign({},wiz); n[k]=e.target.checked; setWiz(n); }}),
        React.createElement("div",{className:"sh-exp-mid"}, React.createElement("div",{className:"sh-exp-desc"}, x.name||"—")),
        x.bankAmount?React.createElement("span",{className:"num"}, eur(x.amount)+" → "+eur(x.bankAmount)):null); }),
      React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:10},disabled:cortando,onClick:aplicar}, t("cv_cut_apply")),
      React.createElement("button",{className:"btn btn-ghost btn-block",onClick:function(){ setWiz(null); }}, t("sh_cancel")));
  }
  const h=hogarDelMes(state,y,m);
  const hayCand=convivenciaCandidatos(state).length>0, hayMig=(cfg.migracion||[]).length>0;
  const dudas=h?aporteHogarDudas(state,y,m).slice(0,3):[];
  const prevista=!!convivenciaFlujo(state);
  const fila=function(lab,val,extra){ return React.createElement("div",{className:"sh-settle"}, React.createElement("span",null,lab), React.createElement("span",Object.assign({className:"num"},extra||{}),val)); };
  return React.createElement("div",{className:"card","data-testid":"cv-mes",style:{padding:"14px 16px",marginBottom:12}},
    React.createElement("div",{className:"gm-sec-h"}, t("cv_mes_title")),
    h?React.createElement(React.Fragment,null,
      fila(t("cv_gastos"),eur(h.gastos)),
      h.aporte>0?fila(conv.persona?tf("cv_aporte_de",{n:conv.persona}):t("cv_aporte"),"− "+eur(h.aporte))
        :fila(conv.persona?tf("cv_aporte_de",{n:conv.persona}):t("cv_aporte"),tf("cv_esperado",{x:eur(h.esperado)}),{style:{opacity:.7}}),
      h.aporte>0&&h.falta>0&&React.createElement("div",{className:"hint"}, tf("cv_falta",{x:eur(h.falta)})),
      h.coste<0?fila(t("cv_sobra"),eur(-h.coste),{style:{color:"var(--mint)",fontWeight:700}})
        :fila(t("cv_coste"),eur(h.coste),{style:{fontWeight:700}}),
      h.gastos>0&&h.aporte>0&&React.createElement("div",{className:"hint"}, tf("cv_cubre",{p:h.cubre})))
      :React.createElement("div",{className:"hint"}, t("cv_fuera")),
    dudas.length>0&&React.createElement("div",{style:{marginTop:8}}, dudas.map(function(e){ return React.createElement(AporteHogarAviso,{key:e.id,state:state,set:set,ex:e,showToast:showToast,conNombre:true}); })),
    React.createElement("div",{className:"af-row",style:{marginTop:8}},
      React.createElement("button",{className:"btn btn-ghost",onClick:abrirForm}, t("cv_ajustes")),
      React.createElement("button",{className:"btn btn-ghost","data-testid":"cv-prever",onClick:function(){ prever(!prevista); }}, t(prevista?"cv_prever_quitar":"cv_prever")),
      hayCand&&React.createElement("button",{className:"btn btn-ghost","data-testid":"cv-cut",onClick:function(){ setWiz({}); }}, t("cv_cut_btn")),
      hayMig&&React.createElement("button",{className:"btn btn-ghost",onClick:deshacer}, t("cv_undo"))));
}
function Shared({state, set, uid:userId, totals, showToast, meEmail}){
  const groups=state.shared||[];
  const [openId,setOpenId]=useState(null);
  const [addingG,setAddingG]=useState(false);
  const [gForm,setGForm]=useState({name:"",emoji:"🧳",p1:"Yo",p2:""});
  const [addingE,setAddingE]=useState(false);
  const [eForm,setEForm]=useState({desc:"",amount:"",payer:"",parts:[]});
  const [newPerson,setNewPerson]=useState("");
  const SH_EMOJIS=["🧳","🛳️","🏖️","🏠","🎉","🍽️","🚗","⛷️","🎟️","👫"];

  const upd=function(id,fn){ set(function(s){ return Object.assign({},s,{shared:(s.shared||[]).map(function(g){ return g.id===id?fn(g):g; })}); }); };
  const addGroup=function(){
    const ppl=[gForm.p1||"Yo"]; if(gForm.p2&&gForm.p2.trim()) ppl.push(gForm.p2.trim());
    const g={id:uid(),name:gForm.name||t("sh_newdefault"),emoji:gForm.emoji||"🧳",people:ppl,expenses:[]};
    set(function(s){ return Object.assign({},s,{shared:(s.shared||[]).concat([g])}); });
    setGForm({name:"",emoji:"🧳",p1:"Yo",p2:""}); setAddingG(false); setOpenId(g.id);
  };
  const delGroup=function(id){
    askConfirm({ title:t("sh_delgroup_q"), ok:t("sh_delgroup"), danger:true }).then(function(yes){
      if(!yes) return;
      set(function(s){ return Object.assign({},s,{shared:(s.shared||[]).filter(function(g){return g.id!==id;})}); }); setOpenId(null);
    });
  };
  const addPerson=function(g){ const nm=(newPerson||"").trim(); if(!nm||g.people.indexOf(nm)>=0) return; upd(g.id,function(x){ return Object.assign({},x,{people:x.people.concat([nm])}); }); setNewPerson(""); };
  const startAddE=function(g){ setEForm({desc:"",amount:"",payer:g.people[0]||"",parts:g.people.slice()}); setAddingE(true); };
  const addExpense=function(g){
    const amt=parseFloat(String(eForm.amount).replace(',','.'))||0; if(amt<=0) return;
    const parts=(eForm.parts&&eForm.parts.length)?eForm.parts:g.people.slice();
    const ex={id:uid(),desc:eForm.desc||t("sh_exp"),amount:+amt.toFixed(2),payer:eForm.payer||g.people[0],parts:parts,date:new Date().toISOString()};
    upd(g.id,function(x){ return Object.assign({},x,{expenses:[ex].concat(x.expenses||[])}); });
    setAddingE(false);
  };
  const delExpense=function(g,eid){ upd(g.id,function(x){ return Object.assign({},x,{expenses:(x.expenses||[]).filter(function(e){return e.id!==eid;})}); }); };
  const toggleParts=function(p){ setEForm(function(f){ const has=f.parts.indexOf(p)>=0; return Object.assign({},f,{parts:has?f.parts.filter(function(x){return x!==p;}):f.parts.concat([p])}); }); };

  const open=groups.find(function(g){return g.id===openId;});
  const [creandoViaje,setCreandoViaje]=useState(false);

  // Un grupo con fechas es un viaje (VIAJE-01): pantalla propia, con lo del banco y saldos en céntimos.
  if(open&&open.viaje) return React.createElement(ViajeView,{state:state,set:set,showToast:showToast,g:open,onBack:function(){ setOpenId(null); },onDelete:function(){ delGroup(open.id); }});
  if(open){
    const bb=sharedBalances(open);
    return React.createElement("div",null,
      React.createElement("button",{className:"sh-back",onClick:function(){ setOpenId(null); setAddingE(false); }},"‹ "+t("sh_back")),
      React.createElement("div",{className:"total-bar"},
        React.createElement("div",null,React.createElement("div",{className:"tl"}, open.emoji+" "+open.name),React.createElement("div",{className:"tn num"},eur(bb.total))),
        React.createElement("div",{className:"cnt"}, open.people.length+" "+t("sh_people"))
      ),
      // Balances / quién debe a quién
      React.createElement("div",{className:"card",style:{padding:"14px 16px"}},
        React.createElement("div",{className:"gm-sec-h"}, t("sh_balances")),
        bb.settle.length===0
          ? React.createElement("div",{className:"hint"}, t("sh_settled"))
          : bb.settle.map(function(st,i){ return React.createElement("div",{key:i,className:"sh-settle"},
              React.createElement("span",null, React.createElement("b",null,st.from), " → ", React.createElement("b",null,st.to)),
              React.createElement("span",{className:"num sh-owe"}, eur(st.amount))); })
      ),
      // Personas
      React.createElement("div",{className:"card",style:{padding:"14px 16px",marginTop:12}},
        React.createElement("div",{className:"gm-sec-h"}, t("sh_people_h")),
        React.createElement("div",{className:"sh-people"}, open.people.map(function(p){ return React.createElement("span",{key:p,className:"sh-chip"}, p+" · "+eur0(bb.bal[p]||0)); })),
        React.createElement("div",{className:"af-row",style:{marginTop:8}},
          React.createElement("input",{className:"af-in",placeholder:t("sh_addperson_ph"),value:newPerson,onChange:function(e){ setNewPerson(e.target.value); }}),
          React.createElement("button",{className:"btn btn-ghost",style:{flex:"0 0 auto"},onClick:function(){ addPerson(open); }},"+"))
      ),
      // Gastos del grupo
      React.createElement("div",{className:"card",style:{padding:"14px 16px",marginTop:12}},
        React.createElement("div",{className:"gm-sec-h"}, t("sh_expenses")),
        (open.expenses||[]).length===0 && React.createElement("div",{className:"hint"}, t("sh_noexp")),
        (open.expenses||[]).map(function(e){ return React.createElement("div",{key:e.id,className:"sh-exp"},
          React.createElement("div",{className:"sh-exp-mid"},
            React.createElement("div",{className:"sh-exp-desc"}, e.desc),
            React.createElement("div",{className:"sh-exp-meta"}, tf("sh_paidby",{who:e.payer})+" · "+((e.parts&&e.parts.length)||open.people.length)+" "+t("sh_people"))),
          React.createElement("div",{style:{display:"flex",alignItems:"center",gap:8}},
            React.createElement("span",{className:"num",style:{fontWeight:700}}, eur(e.amount)),
            React.createElement("button",{className:"ex-del",onClick:function(){ delExpense(open,e.id); }},"✕"))
        ); }),
        // Un grupo cerrado por la convivencia (01/12/2026) ya no suma gastos: queda su saldo hasta saldarlo.
        open.cerradoDesde ? React.createElement("div",{className:"hint",style:{marginTop:10}}, tf("cv_grupo_cerrado",{desde:fmtIsoCorto(open.cerradoDesde)}))
        : addingE
          ? React.createElement("div",{className:"add-form",style:{marginTop:10}},
              React.createElement("input",{className:"af-in",placeholder:t("sh_exp_ph"),value:eForm.desc,onChange:function(e){ setEForm(Object.assign({},eForm,{desc:e.target.value})); }}),
              React.createElement("div",{className:"af-row"},
                React.createElement("input",{className:"af-in num",inputMode:"decimal",placeholder:NF.format(0)+" €",value:eForm.amount,onChange:function(e){ setEForm(Object.assign({},eForm,{amount:e.target.value})); }}),
                React.createElement("select",{className:"af-in",value:eForm.payer,onChange:function(e){ setEForm(Object.assign({},eForm,{payer:e.target.value})); }}, open.people.map(function(p){ return React.createElement("option",{key:p,value:p},p); }))),
              React.createElement("div",{className:"mlabel",style:{textAlign:"left",margin:"8px 0 4px"}}, t("sh_split")),
              React.createElement("div",{className:"sh-parts"}, open.people.map(function(p){ const on=eForm.parts.indexOf(p)>=0; return React.createElement("button",{key:p,type:"button",className:"sh-part"+(on?" on":""),onClick:function(){ toggleParts(p); }}, p); })),
              React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:10},onClick:function(){ addExpense(open); }}, t("sh_addexp")),
              React.createElement("button",{className:"btn btn-ghost btn-block",onClick:function(){ setAddingE(false); }}, t("sh_cancel")))
          : React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:10},onClick:function(){ startAddE(open); }}, "+ "+t("sh_addexp"))
      ),
      React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:12,color:"var(--coral)"},onClick:function(){ delGroup(open.id); }}, t("sh_delgroup"))
    );
  }

  // Vista de lista de grupos
  return React.createElement("div",null,
    React.createElement(HogarMesCard,{state:state,set:set,showToast:showToast,uid:userId}),
    React.createElement(HogarSection,{state:state,totals:totals,uid:userId,showToast:showToast,meEmail:meEmail}),
    React.createElement("div",{className:"gm-sec-h",style:{margin:"8px 0 10px"}}, t("sh_groups_title")),
    groups.length===0 && !addingG && React.createElement("div",{className:"empty"},
      React.createElement("div",{className:"ttl"}, t("sh_empty_t")), t("sh_empty_d")),
    groups.map(function(g){
      // Un viaje cuenta con sus pagos ya hechos y en céntimos: con `sharedBalances` la lista decía «3 pendientes» de algo ya cobrado.
      const vs=g.viaje?viajeSaldos(g):null, bb=vs?{total:vs.total/100,settle:vs.settle}:sharedBalances(g); return React.createElement("div",{key:g.id,className:"card sh-card",onClick:function(){ setOpenId(g.id); }},
      React.createElement("span",{className:"sh-emoji"}, g.emoji||"🧳"),
      React.createElement("div",{style:{flex:1,minWidth:0}},
        React.createElement("div",{className:"sh-name"}, g.name),
        g.viaje&&React.createElement("div",{className:"sh-sub"}, vjRango(g.viaje)+(g.viaje.cerrado?" · "+t("vj_closed"):"")),
        React.createElement("div",{className:"sh-sub"}, eur(bb.total)+" · "+g.people.length+" "+t("sh_people")+(bb.settle.length?(" · "+tf("sh_pending",{n:bb.settle.length})):" · "+t("sh_settled_short")))),
      React.createElement("span",{className:"sh-arrow"}, "›")
    ); }),
    addingG
      ? React.createElement("div",{className:"add-form",style:{marginTop:12}},
          React.createElement("input",{className:"af-in",placeholder:t("sh_name_ph"),value:gForm.name,onChange:function(e){ setGForm(Object.assign({},gForm,{name:e.target.value})); }}),
          React.createElement("div",{className:"emoji-pick",style:{marginTop:8}}, SH_EMOJIS.map(function(em){ return React.createElement("button",{key:em,type:"button",className:(gForm.emoji===em?"on":""),onClick:function(){ setGForm(Object.assign({},gForm,{emoji:em})); }}, em); })),
          React.createElement("div",{className:"af-row",style:{marginTop:8}},
            React.createElement("input",{className:"af-in",placeholder:t("sh_you"),value:gForm.p1,onChange:function(e){ setGForm(Object.assign({},gForm,{p1:e.target.value})); }}),
            React.createElement("input",{className:"af-in",placeholder:t("sh_other_ph"),value:gForm.p2,onChange:function(e){ setGForm(Object.assign({},gForm,{p2:e.target.value})); }})),
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:10},onClick:addGroup}, t("sh_create")),
          React.createElement("button",{className:"btn btn-ghost btn-block",onClick:function(){ setAddingG(false); }}, t("sh_cancel")))
      : React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:12},onClick:function(){ setAddingG(true); }}, React.createElement(I.plus,{width:16,height:16}), t("sh_newgroup")),
    creandoViaje
      ? React.createElement(ViajeCrear,{set:set,showToast:showToast,onDone:function(id){ setCreandoViaje(false); setOpenId(id); },onCancel:function(){ setCreandoViaje(false); }})
      : !addingG&&React.createElement("button",{className:"btn btn-ghost btn-block","data-act":"viaje-nuevo",style:{marginTop:8},onClick:function(){ setCreandoViaje(true); }}, "✈ "+t("vj_create"))
  );
}
function HogarSection({state, totals, uid, showToast, meEmail}){
  const [hh,setHh]=useState(null);
  const [snaps,setSnaps]=useState([]);
  const [busy,setBusy]=useState(false);
  const [joinCode,setJoinCode]=useState("");
  const [createName,setCreateName]=useState("");
  const [mode,setMode]=useState(null);
  const [members,setMembers]=useState([]);
  const [myRole,setMyRole]=useState(null);

  const reload=function(){
    if(!cloud.enabled()||!uid) return Promise.resolve();
    setBusy(true);
    return cloud.fetchHouseholdBundle().then(function(b){
      setHh(b.household); setSnaps(b.snapshots||[]); setMembers(b.members||[]); setMyRole(b.myRole||null);
    }).catch(function(e){
      showToast(errTxt(e));
    }).finally(function(){ setBusy(false); });
  };

  useEffect(function(){ reload(); },[uid]);

  const merged=useMemo(function(){ return mergeHouseholdSnapshots(snaps); },[snaps]);

  const publish=function(){
    if(!hh) return;
    setBusy(true);
    const payload=buildHouseholdSnapshot(state, totals, meEmail);
    cloud.publishHouseholdSnapshot(hh.id, payload).then(function(){
      showToast(t("hh_pub_ok"));
      return reload();
    }).catch(function(e){ showToast(errTxt(e)); }).finally(function(){ setBusy(false); });
  };

  const doCreate=function(){
    const nm=(createName||"").trim()||t("hh_default_name");
    setBusy(true);
    cloud.createHousehold(nm, mcInviteCode()).then(function(){
      showToast(t("hh_created"));
      setMode(null);
      return reload();
    }).catch(function(e){
      const m=(e&&e.message)||String(e);
      // RLS rota en la BD (caso real 2026-07-18, se arregla con la migración 0015): a la familia
      // le decimos que no se guardó; lo de Supabase no lo puede arreglar ella (auditoría 14/11/2026).
      if(m.indexOf("too_short")>=0){ showToast(t("hh_code_short")); return; }
      showToast(m.indexOf("row-level security")>=0 ? ("✕ "+t("hh_rls_fix")) : errTxt(e));
    }).finally(function(){ setBusy(false); });
  };

  const doJoin=function(){
    const code=(joinCode||"").trim();
    if(code.length<4){ showToast(t("hh_code_short")); return; }
    setBusy(true);
    cloud.joinHousehold(code).then(function(){
      showToast(t("hh_joined"));
      setMode(null); setJoinCode("");
      return reload();
    }).catch(function(e){
      const m=(e&&e.message)||String(e);
      showToast(m.indexOf("too_many")>=0 ? ("⚠ "+t("hh_code_wait")) : (m.indexOf("invalid")>=0?t("hh_code_bad"):errTxt(e)));
    }).finally(function(){ setBusy(false); });
  };

  const doLeave=function(){
    if(!hh) return;
    askConfirm({ title:t("hh_leave_q"), sub:t("hh_leave_sub"), ok:t("hh_leave_ok"), danger:true }).then(function(yes){
      if(!yes) return;
      setBusy(true);
      cloud.leaveHousehold(hh.id).then(function(){
        showToast(t("hh_left"));
        setHh(null); setSnaps([]);
      }).catch(function(e){ showToast(errTxt(e)); }).finally(function(){ setBusy(false); });
    });
  };

  /* SEG-10: el código ya no vale para siempre. Regenerarlo invalida el anterior (quien lo tuviera
     apuntado ya no entra) y, con la migración 0028, caduca a los 30 días. */
  const doRegen=function(){
    if(!hh) return;
    askConfirm({ title:t("hh_regen_q"), sub:t("hh_regen_sub"), ok:t("hh_regen") }).then(function(yes){
      if(!yes) return;
      setBusy(true);
      cloud.regenHouseholdCode(hh.id, mcInviteCode()).then(function(r){
        if(r) setHh(Object.assign({},hh,r));
        showToast(t("hh_regen_ok"));
      }).catch(function(e){ showToast(((e&&e.message)||"").indexOf("too_short")>=0?t("hh_code_short"):errTxt(e)); }).finally(function(){ setBusy(false); });
    });
  };
  // Quitar a alguien solo lo puede el dueño, y solo con la 0028 aplicada (su política de borrado):
  // sin ella la RLS no borra nada y lo decimos en vez de fingir que salió.
  const doKick=function(m){
    if(!hh||!m) return;
    askConfirm({ title:tf("hh_kick_q",{name:m.name}), sub:t("hh_kick_sub"), ok:t("hh_kick_ok"), danger:true }).then(function(yes){
      if(!yes) return;
      setBusy(true);
      cloud.kickHouseholdMember(hh.id, m.userId).then(function(){
        showToast(t("hh_kicked"));
        return reload();
      }).catch(function(e){
        const msg=(e&&e.message)||String(e);
        showToast(msg.indexOf("not_allowed")>=0 ? ("⚠ "+t("hh_kick_no")) : errTxt(e));
      }).finally(function(){ setBusy(false); });
    });
  };

  if(!cloud.enabled()){
    return React.createElement("div",{className:"card",style:{padding:"14px 16px",marginBottom:14}},
      React.createElement("div",{className:"gm-sec-h"},"🏠 "+t("hh_title")),
      React.createElement("div",{className:"hint"}, t("hh_need_cloud"))
    );
  }
  if(!uid){
    return React.createElement("div",{className:"card",style:{padding:"14px 16px",marginBottom:14}},
      React.createElement("div",{className:"gm-sec-h"},"🏠 "+t("hh_title")),
      React.createElement("div",{className:"hint",style:{marginBottom:10}}, t("hh_need_login")),
      React.createElement("button",{type:"button",className:"btn btn-primary btn-block","data-act":"hh-entrar",onClick:function(){ mcPideEntrar(showToast); }}, mcSesTxt("ses_entrar"))
    );
  }

  if(!hh){
    return React.createElement("div",{className:"card",style:{padding:"14px 16px",marginBottom:14}},
      React.createElement("div",{className:"gm-sec-h"},"🏠 "+t("hh_title")),
      React.createElement("div",{className:"hint",style:{marginBottom:10}}, t("hh_intro")),
      mode!=="create" && mode!=="join" && React.createElement("div",{style:{display:"flex",flexDirection:"column",gap:8}},
        React.createElement("button",{className:"btn btn-primary btn-block",onClick:function(){ setMode("create"); }}, t("hh_create")),
        React.createElement("button",{className:"btn btn-ghost btn-block",onClick:function(){ setMode("join"); }}, t("hh_join"))
      ),
      mode==="create" && React.createElement("div",{style:{marginTop:8}},
        React.createElement("input",{className:"af-in",placeholder:t("hh_name_ph"),value:createName,onChange:function(e){ setCreateName(e.target.value); }}),
        React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:8},onClick:doCreate,disabled:busy}, t("hh_create_go")),
        React.createElement("button",{className:"btn btn-ghost btn-block",onClick:function(){ setMode(null); }}, t("sh_cancel"))
      ),
      mode==="join" && React.createElement("div",{style:{marginTop:8}},
        React.createElement("input",{className:"af-in",placeholder:t("hh_code_ph"),value:joinCode,onChange:function(e){ setJoinCode(e.target.value.toUpperCase()); },style:{letterSpacing:"0.15em",fontWeight:700}}),
        React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:8},onClick:doJoin,disabled:busy}, t("hh_join_go")),
        React.createElement("button",{className:"btn btn-ghost btn-block",onClick:function(){ setMode(null); }}, t("sh_cancel"))
      )
    );
  }

  const maxCat=merged.expensesByCat.length?merged.expensesByCat[0].spent:1;
  const isOwner=myRole==="owner"||(!!uid&&hh.created_by===uid);
  const flojo=isOwner&&hhCodigoFlojo(hh);
  const caduca=hh.invite_expires_at?new Date(hh.invite_expires_at):null;
  // Los nombres salen de la vista que cada uno publica; quien aún no ha publicado es «Miembro».
  const otros=isOwner?members.filter(function(m){ return m&&m.user_id&&m.user_id!==uid; }).map(function(m){
    const s=merged.members.find(function(x){ return x.userId===m.user_id; });
    return { userId:m.user_id, name:(s&&s.name&&s.name!=="?")?s.name:t("hh_member") };
  }):[];

  return React.createElement("div",{className:"card",style:{padding:"14px 16px",marginBottom:14},"data-hogar":"1"},
    React.createElement("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}},
      React.createElement("div",{style:{minWidth:0}},
        React.createElement("div",{className:"gm-sec-h"},"🏠 "+hh.name),
        React.createElement("div",{className:"hint","data-hogar-code":"1",style:{overflowWrap:"anywhere"}}, tf("hh_code_show",{c:hh.invite_code})
          +(caduca&&isFinite(caduca.getTime())&&!flojo?" · "+tf("hh_code_until",{d:caduca.toLocaleDateString(loc(),{day:"2-digit",month:"2-digit"})}):""))),
      React.createElement("button",{className:"btn btn-ghost",style:{flex:"0 0 auto",fontSize:12},onClick:doLeave}, t("hh_leave"))
    ),
    flojo && React.createElement("div",{"data-hogar-flojo":"1",style:{marginTop:10}},
      React.createElement("div",{className:"hint",style:{color:"var(--coral)"}}, t("hh_code_old")),
      React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:8},disabled:busy,"data-act":"hh-regen",onClick:doRegen}, t("hh_regen"))),
    isOwner && !flojo && React.createElement("button",{className:"chip",style:{marginTop:8},disabled:busy,"data-act":"hh-regen",onClick:doRegen}, t("hh_regen")),
    React.createElement("div",{className:"total-bar",style:{marginTop:12,marginBottom:0}},
      React.createElement("div",null,
        React.createElement("div",{className:"tl"}, t("hh_fused_net")),
        React.createElement("div",{className:"tn num"}, merged.ningunSaldo?"—":eur(merged.netWorth)),
        merged.sinLeer&&React.createElement("div",{className:"hint","data-hogar-falta":"total"}, t("hh_falta")),
        React.createElement("div",{className:"hint"}, merged.members.length===1?t("hh_members_one"):tf("hh_members_n",{n:merged.members.length}))
      )
    ),
    // Fase 2 · gasto del hogar este mes
    React.createElement("div",{style:{marginTop:14,display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}},
      React.createElement("div",{className:"metric",style:{padding:12}},
        React.createElement("div",{className:"mlabel"}, t("hh_spent_m")),
        React.createElement("div",{className:"num",style:{fontWeight:800,fontSize:18}}, eur0(merged.thisMonthSpent))),
      React.createElement("div",{className:"metric",style:{padding:12}},
        React.createElement("div",{className:"mlabel"}, t("hh_fixed_m")),
        React.createElement("div",{className:"num",style:{fontWeight:800,fontSize:18}}, eur0(merged.fixedMonthly)))
    ),
    merged.expensesByCat.length>0 && React.createElement("div",{style:{marginTop:14}},
      React.createElement("div",{className:"gm-sec-h"}, t("hh_cats")),
      merged.expensesByCat.slice(0,6).map(function(c){
        const cat=catOf(c.id);
        const pct=Math.max(4, Math.round(100*c.spent/maxCat));
        return React.createElement("div",{key:c.id,style:{marginTop:8}},
          React.createElement("div",{style:{display:"flex",justifyContent:"space-between",fontSize:13}},
            React.createElement("span",null, (cat.icon||"")+" "+catName(c.id)),
            React.createElement("span",{className:"num",style:{fontWeight:700}}, eur0(c.spent))),
          React.createElement("div",{className:"bar",style:{marginTop:4}},
            React.createElement("i",{style:{width:pct+"%",background:cat.color||"var(--mint)"}}))
        );
      })
    ),
    merged.members.map(function(m,i){
      return React.createElement("div",{key:m.userId||i,style:{marginTop:12,paddingTop:12,borderTop:"1px solid var(--line-soft)"}},
        React.createElement("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"center"}},
          React.createElement("span",{style:{fontWeight:700}}, m.name),
          React.createElement("span",{className:"num",style:{fontWeight:700}}, m.ningunSaldo?"—":eur(m.netWorth))),
        m.sinLeer&&React.createElement("div",{className:"hint","data-hogar-falta":"persona",style:{marginTop:4}}, t("hh_falta")),
        React.createElement("div",{className:"hint",style:{marginTop:4}},
          t("hh_spent_m")+": "+eur0(m.thisMonthSpent)+" · "+t("hh_fixed_m")+": "+eur0(m.fixedMonthly)),
        (m.accounts||[]).slice(0,6).map(function(a,j){
          return React.createElement("div",{key:j,className:"liqrow",style:{fontSize:12.5,marginTop:4}},
            React.createElement("span",{className:"muted"}, (a.label||a.name)),
            // La que su banco aún no ha dado no vale cero.
            React.createElement("span",{className:"num"}, a.sinLeer&&!DISP.oculto?"—":eur0(a.value)));
        }),
        (m.fixedTop||[]).length>0 && React.createElement("div",{style:{marginTop:6}},
          React.createElement("div",{className:"hint",style:{fontSize:11}}, t("hh_fixed_top")),
          m.fixedTop.map(function(f,j){
            return React.createElement("div",{key:j,className:"liqrow",style:{fontSize:12,marginTop:2}},
              React.createElement("span",{className:"muted"}, f.name),
              React.createElement("span",{className:"num"}, eur0(f.amount)));
          })
        ),
        m.publishedAt && React.createElement("div",{className:"hint",style:{fontSize:11,marginTop:4}},
          // Sin segundos ni año: «Actualizado 18 nov, 11:00» (filtro de diseño, ronda F).
          t("hh_updated")+" "+new Date(m.publishedAt).toLocaleString(loc(),{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}))
      );
    }),
    otros.length>0 && React.createElement("div",{"data-hogar-miembros":"1",style:{marginTop:14,paddingTop:12,borderTop:"1px solid var(--line-soft)"}},
      React.createElement("div",{className:"gm-sec-h"}, t("hh_members")),
      otros.map(function(m){
        return React.createElement("div",{key:m.userId,className:"liqrow","data-hogar-miembro":m.userId,style:{alignItems:"center",gap:8,marginTop:6}},
          React.createElement("span",{style:{minWidth:0,overflowWrap:"anywhere"}}, m.name),
          React.createElement("button",{className:"chip",style:{flex:"0 0 auto"},disabled:busy,onClick:function(){ doKick(m); }}, t("hh_kick")));
      })),
    React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:14},onClick:publish,disabled:busy},
      busy?t("hh_pub_busy"):t("hh_publish")),
    React.createElement("div",{className:"hint",style:{marginTop:8}}, t("hh_pub_hint"))
  );
}
