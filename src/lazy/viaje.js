/* MODO VIAJE, la pantalla (Compartido → un viaje). Fuera del index desde el 23/12/2026: solo la abre quien tiene un
   viaje. La pide la puerta `ViajeView` de 19-viaje.js, donde se quedan las cuentas (saldos, propuestas del banco y
   Bizums) con sus pruebas: aquí no se calcula dinero, solo se pinta. */

function vjMoney(c){ return eur(c/100); }
function vjOrig(o){
  if(!o||!o.cur) return null;
  try{ return new Intl.NumberFormat(loc(),{style:"currency",currency:o.cur,currencyDisplay:"narrowSymbol"}).format(o.amount); }catch(_){ return NF.format(o.amount)+" "+o.cur; }
}
function vjFecha(iso){ const d=new Date(dateMs(iso)); return isFinite(d)?d.toLocaleDateString(loc(),{day:"numeric",month:"short"}):""; }
// La cifra grande como en Inicio: los céntimos más pequeños. Con los importes ocultos, tal cual.
function VjHero(p){
  const s=vjMoney(p.c), m=/^(-?[\d.,\s  ]*?)([.,]\d{2})(\s*\S+)$/.exec(s);
  return React.createElement("div",{className:"v4-hero vj-hero"},
    React.createElement("div",{className:"v4-micro"}, p.label),
    React.createElement("div",{className:"v4-hero-amt","data-testid":p.testid||undefined},
      m&&!DISP.oculto?[m[1],React.createElement("span",{key:"d",className:"vj-dec"}, m[2]+m[3])]:s),
    p.sub&&React.createElement("div",{className:"vj-hero-sub"+(p.subTone?" "+p.subTone:"")}, p.sub));
}
function ViajeHoja({state, set, showToast, g, onBack, onDelete}){
  const v=g.viaje, yo=v.yo||g.people[0], cerrado=!!v.cerrado;
  const [tab,setTab]=useState("gastos");
  const [confId,setConfId]=useState(null);
  const vConfs=typeof pagoConflictosDe==="function"?pagoConflictosDe(state,"v",g.id):[];
  const [sel,setSel]=useState(null);         // ids propuestos marcados (null = todos)
  const [abierto,setAbierto]=useState(null); // gasto desplegado para cambiar el reparto o quitarlo
  const [adding,setAdding]=useState(false);
  const [f,setF]=useState({desc:"",amount:"",payer:yo});
  const nombre=function(p){ return p===yo?t("vj_you"):p; };
  const upd=function(fn){ set(function(s){ return Object.assign({},s,{shared:(s.shared||[]).map(function(x){ return x.id===g.id?fn(x):x; })}); }); };
  const updV=function(fn){ upd(function(x){ return Object.assign({},x,{viaje:fn(Object.assign({},x.viaje))}); }); };
  const sb=viajeSaldos(g), prop=cerrado?{gastos:[],cobros:[],pagos:[]}:viajePropuestas(state,g);
  const marcados=prop.gastos.filter(function(e){ return sel==null||sel.indexOf(e.id)>=0; });
  const toggle=function(id){ const cur=sel==null?prop.gastos.map(function(e){ return e.id; }):sel; setSel(cur.indexOf(id)>=0?cur.filter(function(x){ return x!==id; }):cur.concat([id])); };
  const anadir=function(){
    if(!marcados.length) return;
    const nuevos=marcados.map(function(e){ return viajeGastoDeBanco(e,g); });
    upd(function(x){ return Object.assign({},x,{expenses:nuevos.concat(x.expenses||[])}); }); setSel(null);
  };
  const quitar=function(id){ upd(function(x){ return Object.assign({},x,{expenses:(x.expenses||[]).filter(function(e){ return e.id!==id; })}); }); setAbierto(null); };
  const partes=function(e,p){
    upd(function(x){ return Object.assign({},x,{expenses:(x.expenses||[]).map(function(y){
      if(y.id!==e.id) return y;
      const cur=(y.parts&&y.parts.length)?y.parts:x.people, has=cur.indexOf(p)>=0, nx=has?cur.filter(function(q){ return q!==p; }):cur.concat([p]);
      return nx.length?Object.assign({},y,{parts:x.people.filter(function(q){ return nx.indexOf(q)>=0; })}):y;
    })}); });
  };
  const anadirManual=function(){
    const c=vjCents(importeLeido(f.amount));
    if(importeMalEscrito(f.amount)&&showToast) showToast("⚠ "+t("g_invalid"));
    if(c<=0) return;
    const ex={id:uid(), desc:(f.desc||"").trim()||t("sh_exp"), amount:+(c/100).toFixed(2), payer:f.payer||yo, parts:g.people.slice(), date:new Date().toISOString()};
    upd(function(x){ return Object.assign({},x,{expenses:[ex].concat(x.expenses||[])}); });
    setF({desc:"",amount:"",payer:yo}); setAdding(false);
  };
  const cobro=function(pr,si){
    if(si) updV(function(w){ return Object.assign(w,{pagos:(w.pagos||[]).concat([{id:uid(), de:pr.de, a:yo, amount:+(vjCents(-pr.e.amount)/100).toFixed(2), bankId:pr.e.id, date:pr.e.date}])}); });
    else updV(function(w){ return Object.assign(w,{descartados:(w.descartados||[]).concat([pr.e.id])}); });
  };
  const [pagoAviso,setPagoAviso]=useState(null);
  const pagoAvisoT=useRef(null);
  const deshacerPago=function(){
    const a=pagoAviso; clearTimeout(pagoAvisoT.current); setPagoAviso(null);
    if(a&&a.u) set(function(s){ return viajeDeshacerPago(s,a.u); });
  };
  const pago=function(pr,aQuien){
    if(aQuien){
      // Deshacer: se apunta el id del pago que deja esta confirmación (PR #375).
      let antes=null, despues=null;
      set(function(s){ antes=s; despues=viajeAplicarPago(s,g.id,pr.e,aQuien); return despues; });
      const u=antes&&despues!==antes?viajePagoDeshacerDe(despues,g.id,pr.e.id):null;
      if(u){ clearTimeout(pagoAvisoT.current); setPagoAviso({u:u,msg:t("vj_pago_done")}); pagoAvisoT.current=setTimeout(function(){ setPagoAviso(null); },6000); }
    }
    else updV(function(w){ return Object.assign(w,{descartados:(w.descartados||[]).concat([pr.e.id])}); });
  };
  const marcarPagado=function(st){
    askConfirm({title:tf("vj_mark_paid_q",{from:nombre(st.from),to:nombre(st.to),x:vjMoney(st.c)}), ok:t("vj_mark_paid")}).then(function(yes){
      if(!yes) return;
      updV(function(w){ return Object.assign(w,{pagos:(w.pagos||[]).concat([{id:uid(), de:st.from, a:st.to, amount:+(st.c/100).toFixed(2), date:new Date().toISOString()}])}); });
    });
  };
  const cerrar=function(){
    const pend=sb.cobrar+sb.pagar;
    askConfirm({title:t("vj_close_q"), sub:pend?tf("vj_close_pending",{x:vjMoney(pend)}):t("vj_close_sub"), ok:t("vj_close")}).then(function(yes){
      if(yes) updV(function(w){ return Object.assign(w,{cerrado:new Date().toISOString()}); });
    });
  };
  const reabrir=function(){ updV(function(w){ return Object.assign(w,{cerrado:null}); }); };

  const fila=function(key,tile,title,meta,am,extra,onClick,cls){
    return React.createElement(onClick?"button":"div",{key:key,type:onClick?"button":undefined,className:"v4-mov vj-row"+(cls?" "+cls:""),onClick:onClick||undefined},
      tile, React.createElement("div",{className:"nm"}, React.createElement("div",{className:"nm-title"}, title), meta&&React.createElement("div",{className:"meta"}, meta)),
      am, extra||null);
  };
  const amEl=function(c,orig,tone){ return React.createElement("div",{className:"am vj-am"+(tone?" "+tone:"")}, vjMoney(c), orig&&React.createElement("small",null,orig)); };
  const fechaTile=function(iso){ const d=new Date(dateMs(iso)); return React.createElement("div",{className:"tile vj-date","aria-hidden":true},
    isFinite(d)?[React.createElement("b",{key:"d"},d.getDate()),React.createElement("small",{key:"m"},d.toLocaleDateString(loc(),{month:"short"}).replace(".",""))]:"—"); };
  const avatar=function(p){ return React.createElement("div",{className:"tile vj-av"+(p===yo?" me":""),"aria-hidden":true}, (nombre(p)||"?").charAt(0).toUpperCase()); };

  let body;
  if(tab==="gastos"){
    const gastos=(g.expenses||[]).slice().sort(function(a,b){ return dateMs(b.date)-dateMs(a.date); });
    body=[
      React.createElement(VjHero,{key:"h",label:t("vj_total"),c:sb.total,testid:"viaje-total",sub:tf("vj_n_gastos",{n:gastos.length})}),
      prop.gastos.length>0&&React.createElement("div",{key:"bh",className:"v4-sec-h vj-sec"}, t("vj_bank_h"), React.createElement("span",null, tf("vj_bank_n",{n:prop.gastos.length}))),
      prop.gastos.length>0&&React.createElement("div",{key:"b",className:"v4-card vj-card","data-testid":"viaje-propuestos"},
        prop.gastos.map(function(e){
          const on=sel==null||sel.indexOf(e.id)>=0, dev=(e.amount||0)<0;
          return fila(e.id, React.createElement("span",{className:"vj-check"+(on?" on":""),"aria-hidden":true}, on?"✓":""),
            e.merchant||t("sh_exp"), [dev?t("vj_refund"):null, vjFecha(e.date), vjOrig(e.origCur?{amount:Math.abs(Number(e.origAmount)||0),cur:e.origCur}:null)].filter(Boolean).join(" · "),
            amEl(vjCents(e.amount),null,dev?"pos":null), null, function(){ toggle(e.id); }, on?"on":null);
        }),
        React.createElement("button",{type:"button",className:"btn btn-primary btn-block vj-main","data-act":"viaje-anadir",disabled:!marcados.length,onClick:anadir},
          marcados.length?tf("vj_add_n",{n:marcados.length}):t("vj_pick")),
        React.createElement("div",{className:"vj-lock"}, t("vj_private"))),
      React.createElement("div",{key:"gh",className:"v4-sec-h vj-sec"}, t("vj_gastos_h")),
      React.createElement("div",{key:"g",className:"v4-card vj-card","data-testid":"viaje-gastos"},
        gastos.length===0&&React.createElement("div",{className:"hint"}, t("vj_none")),
        gastos.map(function(e){
          const n=(e.parts&&e.parts.length)||g.people.length, quien=e.payer===yo?t("vj_paid_you"):tf("vj_paid_by",{who:e.payer});
          const open=abierto===e.id&&!cerrado;
          // #754: deslizar a la izquierda lo quita (el toque sigue abriendo el reparto y su «Quitar»).
          return React.createElement(React.Fragment,{key:e.id},
            React.createElement(AeSwipe,{off:cerrado,izq:{label:t("vj_remove"),run:function(){ quitar(e.id); }}},
            fila(e.id, fechaTile(e.date), e.desc, quien+" · "+(n===g.people.length?tf("vj_all",{n:n}):tf("vj_some",{a:n,n:g.people.length})),
              amEl(vjCents(e.amount),vjOrig(e.orig),e.amount<0?"pos":null), null, cerrado?null:function(){ setAbierto(open?null:e.id); })),
            React.createElement("div",{className:"ae-fold"+(open?" open":"")}, React.createElement("div",{inert:open?undefined:""},
            React.createElement("div",{className:"vj-edit"},
              React.createElement("div",{className:"mlabel"}, t("vj_split")),
              React.createElement("div",{className:"sh-parts"}, g.people.map(function(p){ const on=!(e.parts&&e.parts.length)||e.parts.indexOf(p)>=0;
                return React.createElement("button",{key:p,type:"button",className:"sh-part"+(on?" on":""),onClick:function(){ partes(e,p); }}, nombre(p)); })),
              React.createElement("button",{type:"button",className:"btn btn-ghost btn-block",style:{color:"var(--coral)"},onClick:function(){ quitar(e.id); }}, t("vj_remove"))))));
        })),
      !cerrado&&(adding
        ? React.createElement("div",{key:"m",className:"add-form vj-add"},
            React.createElement("input",{className:"ae-f",placeholder:t("sh_exp_ph"),value:f.desc,onChange:function(ev){ setF(Object.assign({},f,{desc:ev.target.value})); }}),
            React.createElement("label",{className:"ae-f"},
              React.createElement("input",{className:"num",inputMode:"decimal",placeholder:NF.format(0),value:f.amount,onChange:function(ev){ setF(Object.assign({},f,{amount:ev.target.value})); }}),
              React.createElement("i",{"aria-hidden":"true"},"€")),
            // Quién pagó: chips (los mismos del reparto), no el <select> del sistema (#754).
            React.createElement("div",{className:"sh-parts vj-payer"}, g.people.map(function(p){ const on=(f.payer||yo)===p;
              return React.createElement("button",{key:p,type:"button",className:"sh-part"+(on?" on":""),"aria-pressed":on?"true":"false",onClick:function(){ setF(Object.assign({},f,{payer:p})); }}, nombre(p)); })),
            React.createElement("button",{className:"btn btn-primary btn-block",onClick:anadirManual}, t("vj_add_manual")),
            React.createElement("button",{className:"btn btn-ghost btn-block",onClick:function(){ setAdding(false); }}, t("sh_cancel")))
        : React.createElement("button",{key:"m",className:"btn btn-ghost btn-block vj-add-btn",onClick:function(){ setF({desc:"",amount:"",payer:yo}); setAdding(true); }}, "+ "+t("vj_add_manual")))
    ];
  } else if(tab==="saldos"){
    const mio=sb.bal[yo]||0;
    const sub=mio>0?tf("vj_put_owed",{a:vjMoney(sb.puso[yo]||0),b:vjMoney(mio)}):mio<0?tf("vj_put_owe",{a:vjMoney(sb.puso[yo]||0),b:vjMoney(-mio)}):tf("vj_put_even",{a:vjMoney(sb.puso[yo]||0)});
    const suma=g.people.reduce(function(a,p){ return a+(sb.bal[p]||0); },0);
    body=[
      React.createElement(VjHero,{key:"h",label:t("vj_your_part"),c:sb.parte[yo]||0,testid:"viaje-tu-parte",sub:sub,subTone:mio>0?"pos":mio<0?"neg":null}),
      React.createElement("div",{key:"ph",className:"v4-sec-h vj-sec"}, t("vj_per_person"), React.createElement("span",null, tf("vj_sum",{x:vjMoney(suma)}))),
      React.createElement("div",{key:"p",className:"v4-card vj-card","data-testid":"viaje-saldos"},
        g.people.map(function(p){ const b=sb.bal[p]||0;
          return fila(p, avatar(p), nombre(p), tf("vj_put",{x:vjMoney(sb.puso[p]||0)}),
            React.createElement("div",{className:"am vj-am "+(b>0?"pos":b<0?"neg":"")}, (b>0?"+":"")+vjMoney(b)));
        }))
    ];
  } else {
    const mio=sb.cobrar>0||!sb.pagar;
    body=[
      React.createElement(VjHero,{key:"h",label:t(mio?"vj_to_collect":"vj_to_pay"),c:mio?sb.cobrar:sb.pagar,testid:"viaje-pendiente",sub:cerrado?t("vj_closed"):null}),
      (prop.cobros.length>0||prop.pagos.length>0)&&React.createElement("div",{key:"dh",className:"v4-sec-h vj-sec"}, t("vj_detected")),
      prop.pagos.map(function(pr){
        const amtStr=vjMoney(vjCents(pr.e.amount)), bank=viajeBancoLabel(pr.e), multi=pr.generico&&pr.opciones.length>1;
        const titulo=pr.generico
          ?(multi?(bank?tf("vj_gen_multi_bank",{x:amtStr,bank:bank}):tf("vj_gen_multi",{x:amtStr}))
            :(bank?tf("vj_gen_q_bank",{x:amtStr,bank:bank,who:pr.a}):tf("vj_gen_q",{x:amtStr,who:pr.a})))
          :tf("vj_paid_to",{who:pr.a});
        const meta=pr.generico?vjFecha(pr.e.date):[pr.e.merchant,vjFecha(pr.e.date)].filter(Boolean).join(" · ");
        const card=React.createElement("div",{className:"v4-card vj-card vj-cobro","data-testid":"viaje-pago"},
          React.createElement("div",{className:"vj-cobro-t"}, titulo),
          React.createElement("div",{className:"meta"}, meta),
          React.createElement("div",{className:"vj-cobro-amt neg"}, "-"+amtStr),
          React.createElement("div",{className:"vj-cobro-btns"},
            multi
              ? pr.opciones.map(function(who){
                  return React.createElement("button",{key:who,type:"button",className:"btn btn-ghost","data-act":"viaje-pago-si","data-who":who,onClick:function(){ pago(pr,who); }}, who);
                }).concat([React.createElement("button",{key:"no",type:"button",className:"btn btn-ghost vj-no","data-act":"viaje-pago-no",onClick:function(){ pago(pr,null); }}, t("vj_no_paid"))])
              : [
                  React.createElement("button",{key:"si",type:"button",className:"btn btn-ghost","data-act":"viaje-pago-si",onClick:function(){ pago(pr,pr.a); }}, t("vj_yes_paid")),
                  React.createElement("button",{key:"no",type:"button",className:"btn btn-ghost vj-no","data-act":"viaje-pago-no",onClick:function(){ pago(pr,null); }}, t("vj_no_paid"))
                ]));
        return multi
          ? React.createElement(React.Fragment,{key:pr.e.id},card)
          : React.createElement(AeSwipe,{key:pr.e.id,className:"vj-cobro-sw",der:{label:t("vj_yes_paid"),run:function(){ pago(pr,pr.a); }},izq:{label:t("vj_no_paid"),tono:"gris",run:function(){ pago(pr,null); }}}, card);
      }),
      prop.cobros.map(function(pr){
        // #754: a la derecha «es del viaje», a la izquierda «no»; los dos botones siguen debajo.
        return React.createElement(AeSwipe,{key:pr.e.id,className:"vj-cobro-sw",der:{label:t("vj_is_trip"),run:function(){ cobro(pr,true); }},izq:{label:t("vj_not_trip"),tono:"gris",run:function(){ cobro(pr,false); }}},
          React.createElement("div",{className:"v4-card vj-card vj-cobro","data-testid":"viaje-cobro"},
          React.createElement("div",{className:"vj-cobro-t"}, pr.e.merchant||pr.de),
          React.createElement("div",{className:"meta"}, vjFecha(pr.e.date)+" · "+t("vj_is_trip_q")),
          React.createElement("div",{className:"vj-cobro-amt pos"}, "+"+vjMoney(vjCents(-pr.e.amount))),
          React.createElement("div",{className:"vj-cobro-btns"},
            React.createElement("button",{type:"button",className:"btn btn-ghost","data-act":"viaje-cobro-si",onClick:function(){ cobro(pr,true); }}, t("vj_is_trip")),
            React.createElement("button",{type:"button",className:"btn btn-ghost vj-no","data-act":"viaje-cobro-no",onClick:function(){ cobro(pr,false); }}, t("vj_not_trip")))));
      }),
      React.createElement("div",{key:"sh",className:"v4-sec-h vj-sec"}, t("vj_who_pays")),
      React.createElement("div",{key:"s",className:"v4-card vj-card","data-testid":"viaje-liquidar"},
        sb.settle.length===0&&React.createElement("div",{className:"hint"}, t("vj_all_settled")),
        sb.settle.map(function(st,i){
          const tuyo=st.from===yo||st.to===yo;
          // #754: deslizar a la derecha = «Marcar pagado» (pide confirmación igual que el toque).
          return React.createElement(AeSwipe,{key:i,off:cerrado,der:{label:t("vj_mark_paid"),run:function(){ marcarPagado(st); }}},
            fila(i, avatar(tuyo?(st.from===yo?st.to:st.from):st.from), nombre(st.from)+" → "+nombre(st.to), tuyo?t("vj_pending"):t("vj_between"),
            React.createElement("div",{className:"am vj-am"}, vjMoney(st.c)), null, cerrado?null:function(){ marcarPagado(st); }, tuyo?null:"ajeno"));
        })),
      cerrado
        ? React.createElement("button",{key:"c",className:"btn btn-ghost btn-block vj-main",onClick:reabrir}, t("vj_reopen"))
        : React.createElement("button",{key:"c",className:"btn btn-primary btn-block vj-main","data-act":"viaje-cerrar",onClick:cerrar}, t("vj_close"))
    ];
  }

  return React.createElement("div",{className:"vj","data-testid":"viaje"},
    React.createElement("button",{className:"sh-back",onClick:onBack},"‹ "+t("sh_back")),
    React.createElement("div",{className:"vj-head"},
      React.createElement("div",null,
        React.createElement("h2",{className:"vj-name"}, g.name),
        React.createElement("div",{className:"meta"}, vjRango(v)+" · "+tf("vj_people",{n:g.people.length}))),
      React.createElement("span",{className:"vj-badge"+(cerrado?" off":"")}, "✈ "+t(cerrado?"vj_closed":"vj_badge"))),
    vConfs.length>0&&React.createElement("div",{className:"meta","data-testid":"viaje-sin-conciliar",style:{color:"var(--coral)",fontWeight:600,marginBottom:4}}, t("pg_sin_conciliar")),
    vConfs.length>0&&React.createElement(PagoConflictoAviso,{confs:vConfs,state:state,onElegir:setConfId}),
    confId&&React.createElement(PagoConflictoHoja,{state:state,set:set,showToast:showToast,bankId:confId,onClose:function(){ setConfId(null); }}),
    React.createElement("div",{className:"v4-seg v4-plan-tabs",role:"tablist"},
      ["gastos","saldos","cierre"].map(function(k){ return React.createElement("button",{key:k,type:"button",role:"tab","aria-selected":tab===k,className:"v4-seg-btn"+(tab===k?" on":""),"data-tab":"viaje-"+k,onClick:function(){ setTab(k); }}, t("vj_tab_"+k)); })),
    body,
    React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:18,color:"var(--coral)"},onClick:onDelete}, t("sh_delgroup")),
    React.createElement(PagoDeshacerAviso,{aviso:pagoAviso,onDeshacer:deshacerPago})
  );
}
// Alta del viaje (en la lista de Compartido). Tú vas siempre el primero; el resto, separados por comas.
function ViajeCrearHoja({set, onDone, onCancel}){
  const hoy=new Date(), iso=function(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
  const [f,setF]=useState({name:"",desde:iso(hoy),hasta:iso(hoy),con:""});
  const [cal,setCal]=useState(null);   // qué fecha tiene el calendario abierto: "desde" | "hasta" | null
  const mal=vjDayMs(f.hasta)<vjDayMs(f.desde);
  const crear=function(){
    if(mal||!isFinite(vjDayMs(f.desde))||!isFinite(vjDayMs(f.hasta))) return;
    const yo=t("vj_me_name"), otros=[];
    String(f.con||"").split(/[,;\n]/).map(function(x){ return x.trim(); }).forEach(function(x){ if(x&&x!==yo&&otros.indexOf(x)<0) otros.push(x); });
    const g={id:uid(), name:(f.name||"").trim()||t("vj_badge"), emoji:"✈️", people:[yo].concat(otros), expenses:[],
      viaje:{desde:f.desde, hasta:f.hasta, yo:yo, pagos:[], descartados:[], cerrado:null}};
    set(function(s){ return Object.assign({},s,{shared:(s.shared||[]).concat([g])}); });
    onDone(g.id);
  };
  const ch=function(k){ return function(e){ const o={}; o[k]=e.target.value; setF(Object.assign({},f,o)); }; };
  return React.createElement("div",{className:"add-form vj-crear","data-testid":"viaje-crear"},
    React.createElement("input",{className:"ae-f",placeholder:t("vj_name_ph"),value:f.name,onChange:ch("name"),"data-vj":"name"}),
    /* #754: el calendario de la app, nunca el `input type="date"` (nativo de Android, rueda en iOS). Elegir la ida abre la
       vuelta con el tramo marcado; la vuelta no deja días anteriores a la ida. */
    React.createElement("div",{className:"ae-grid"},
      React.createElement(AeFecha,{label:t("vj_from"),value:f.desde,attrs:{"data-vj":"desde"},rango:{desde:f.desde,hasta:f.hasta},
        open:cal==="desde",onOpen:function(o){ setCal(o?"desde":null); },
        onChange:function(v){ setF(Object.assign({},f,{desde:v,hasta:vjDayMs(f.hasta)<vjDayMs(v)?v:f.hasta})); setCal("hasta"); },sigue:true}),
      React.createElement(AeFecha,{label:t("vj_to"),value:f.hasta,attrs:{"data-vj":"hasta"},rango:{desde:f.desde,hasta:f.hasta},min:f.desde,
        open:cal==="hasta",onOpen:function(o){ setCal(o?"hasta":null); },
        onChange:function(v){ setF(Object.assign({},f,{hasta:v})); setCal(null); },sigue:true})),
    mal&&React.createElement("div",{className:"hint",style:{color:"var(--coral)"}}, t("vj_dates_bad")),
    React.createElement("input",{className:"ae-f",placeholder:t("vj_people_ph"),value:f.con,onChange:ch("con"),"data-vj":"con"}),
    React.createElement("button",{className:"btn btn-primary btn-block","data-act":"viaje-crear",disabled:mal,onClick:crear}, t("vj_create")),
    React.createElement("button",{className:"btn btn-ghost btn-block",onClick:onCancel}, t("sh_cancel")));
}

/* Hoja para elegir dónde cuenta un cargo apuntado en más de un sitio (PR #375). */
function PagoConflictoHoja({state, set, showToast, bankId, onClose}){
  const [foto,setFoto]=useState(function(){ return pagoConflictoFoto(state,bankId); });
  const elegibles=foto?foto.destinos.filter(function(d){ return d.elegible; }):[];
  const [winKey,setWinKey]=useState(function(){ return elegibles[0]?elegibles[0].key:""; });
  const [acciones,setAcciones]=useState({});
  const [stale,setStale]=useState(false);
  if(!foto) return null;
  const nomCargo=foto.cargo&&(foto.cargo.merchant||foto.cargo.concept||foto.cargo.note)||"";
  const setAcc=function(k,v){ setAcciones(function(prev){ const n=Object.assign({},prev); n[k]=v; return n; }); };
  const guardar=function(){
    let res=null;
    set(function(s){ res=pagoConflictoGuardar(s,foto,{winKey:winKey,acciones:acciones}); return res.state; });
    if(!res) return;
    if(res.stale){
      setStale(true);
      setFoto(res.foto);
      const els=res.foto?res.foto.destinos.filter(function(d){ return d.elegible; }):[];
      setWinKey(els[0]?els[0].key:"");
      setAcciones({});
      return;
    }
    if(res.ok){
      if(showToast) showToast(t(res.estado==="ok"?"pg_conf_ok":"pg_conf_pend"));
      onClose();
    }
  };
  const filasAjuste=foto.destinos.filter(function(df){
    if(!df.elegible) return false;
    const esG=df.key===winKey;
    if(esG) return (!df.hasLive&&df.tipo==="d"&&df.applyCent>0)||(df.tipo==="v"&&df.pagos&&df.pagos.length>1);
    return df.hasLive;
  });
  return React.createElement(RptHoja,{title:t("pg_conf_elegir"),onClose:onClose,testid:"pago-conflicto-hoja"},
    React.createElement("div",{className:"meta",style:{marginBottom:10}}, (nomCargo?nomCargo+" · ":"")+eur(foto.importe/100)),
    stale&&React.createElement("div",{className:"v4-card","data-testid":"pago-conf-stale",style:{borderColor:"var(--coral)",color:"var(--coral)",marginBottom:10,padding:10}}, t("pg_conf_cambio")),
    React.createElement("div",{className:"rpt-sech",style:{marginTop:4}}, React.createElement("span",null,t("pg_conf_donde"))),
    React.createElement("div",{style:{display:"flex",flexDirection:"column",gap:6,marginBottom:12}},
      foto.destinos.map(function(df){
        if(!df.elegible){
          return React.createElement("div",{key:df.key,className:"meta","data-testid":"pago-conf-rastro",style:{padding:"6px 10px",opacity:0.75}},
            (df.nombre||t("pg_st_"+df.estado))+" · "+tf("pg_conf_rastro",{st:t("pg_st_"+df.estado)}));
        }
        const on=winKey===df.key;
        return React.createElement("button",{key:df.key,type:"button",className:"btn "+(on?"btn-primary":"btn-ghost"),"data-act":"pago-conf-win","data-dest":df.key,"aria-pressed":on?"true":"false",onClick:function(){ setWinKey(df.key); }},
          df.nombre+(df.tipo==="d"&&df.saldo!=null?" · "+eur(df.saldo/100):""));
      })),
    filasAjuste.length>0&&React.createElement("div",{className:"rpt-sech"}, React.createElement("span",null,t("pg_conf_ajustes"))),
    filasAjuste.map(function(df){
      const esG=df.key===winKey, acc=acciones[df.key]||"ajustar";
      if(df.tipo==="d"){
        const destSaldo=esG?df.applySaldo:df.revertSaldo;
        const txt=df.nombre+": "+eur(df.saldo/100)+" → "+eur(destSaldo/100);
        return React.createElement("div",{key:df.key,className:"v4-card","data-testid":"pago-conf-cifra","data-dest":df.key,style:{padding:10,marginBottom:8}},
          React.createElement("div",{style:{fontWeight:600,marginBottom:6}}, txt),
          React.createElement("div",{style:{display:"flex",gap:6,flexWrap:"wrap"}},
            React.createElement("button",{type:"button",className:"btn "+(acc==="ajustar"?"btn-primary":"btn-ghost"),"data-act":"pago-conf-ajustar","data-dest":df.key,onClick:function(){ setAcc(df.key,"ajustar"); }}, tf("pg_conf_cambiar",{x:eur(destSaldo/100)})),
            React.createElement("button",{type:"button",className:"btn "+(acc==="dejar"?"btn-primary":"btn-ghost"),"data-act":"pago-conf-dejar","data-dest":df.key,onClick:function(){ setAcc(df.key,"dejar"); }}, t("pg_conf_dejar"))));
      }
      return React.createElement("div",{key:df.key,className:"v4-card","data-testid":"pago-conf-cifra","data-dest":df.key,style:{padding:10,marginBottom:8}},
        React.createElement("div",{style:{fontWeight:600,marginBottom:6}}, df.nombre+": "+t("pg_conf_quitar_vj")+" ("+eur(df.cent/100)+")"),
        React.createElement("div",{style:{display:"flex",gap:6,flexWrap:"wrap"}},
          React.createElement("button",{type:"button",className:"btn "+(acc==="ajustar"?"btn-primary":"btn-ghost"),"data-act":"pago-conf-ajustar","data-dest":df.key,onClick:function(){ setAcc(df.key,"ajustar"); }}, t("pg_conf_quitar_vj")),
          React.createElement("button",{type:"button",className:"btn "+(acc==="dejar"?"btn-primary":"btn-ghost"),"data-act":"pago-conf-dejar","data-dest":df.key,onClick:function(){ setAcc(df.key,"dejar"); }}, t("pg_conf_dejar"))));
    }),
    React.createElement("button",{type:"button",className:"btn btn-primary btn-block",style:{marginTop:12},"data-act":"pago-conf-guardar",onClick:guardar}, t("pg_conf_guardar")),
    React.createElement("button",{type:"button",className:"btn btn-ghost btn-block",onClick:onClose}, t("sh_cancel"))
  );
}
