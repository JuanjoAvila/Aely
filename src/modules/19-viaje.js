/* ============================================================
   MODO VIAJE (VIAJE-01) — un grupo de Compartido con fechas.
   Diseño: coord-notas/diseno-viaje (23/11). Decisiones tomadas con lo que recomendaba la propuesta
   (Juanjo no contestó y el 01/12 lo puso primero en la cola):
   1. El importe es el que COBRÓ el banco en euros; la divisa original solo se enseña.
   3. Al cerrar con saldos sin cobrar, se quedan en el viaje (no pasan a Deudas).
   4. Un Bizum de alguien del viaje se propone siempre, pero solo cuenta con su toque.
   5. Cada uno activa su viaje: lo del banco solo lo ve quien lo añade.
   La 2 (contar solo «tu parte» en las estadísticas) y que el Bizum no sume como ingreso tocan las
   cifras de Gastos y del ciclo: van aparte, con revisión de dinero. Por eso aquí NO se promete.
   Todo en CÉNTIMOS: los saldos suman 0 exacto y el reparto de 1.100,80 entre 3 no pierde ni gana
   un céntimo (el `sharedBalances` de siempre reparte en euros con decimales y redondea al final).
   ============================================================ */
function vjCents(x){ return Math.round((Number(x)||0)*100); }
function vjDayMs(iso){ const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso||"")); return m?new Date(+m[1],+m[2]-1,+m[3]).getTime():NaN; }
const VJ_DIA=86400000;
// Los Bizum de vuelta llegan días después de volver: se miran hasta 30 días tras la fecha de vuelta.
const VJ_COBRO_DIAS=30;

/* SALDOS DEL VIAJE, en céntimos. Cada gasto se reparte a partes iguales entre `parts`; el céntimo que
   sobra va a los primeros en el orden de `people` (así el reparto es estable y la suma cuadra siempre).
   Los pagos entre personas (`viaje.pagos`) mueven el saldo: quien paga sube, quien cobra baja.
   Devuelve también lo tuyo (`yo`): tu parte, lo que pusiste y lo que te queda por cobrar o pagar. */
function viajeSaldos(g){
  const people=(g&&g.people)||[], v=(g&&g.viaje)||{}, yo=v.yo||people[0];
  const bal={}, puso={}, parte={}; people.forEach(function(p){ bal[p]=0; puso[p]=0; parte[p]=0; });
  let total=0;
  ((g&&g.expenses)||[]).forEach(function(e){
    const c=vjCents(e.amount); if(!c) return;
    const ps=people.filter(function(p){ return !(e.parts&&e.parts.length)||e.parts.indexOf(p)>=0; });
    if(!ps.length) return;
    total+=c;
    const payer=e.payer in bal?e.payer:yo;
    bal[payer]+=c; puso[payer]+=c;
    const base=Math.trunc(c/ps.length); let resto=c-base*ps.length;
    ps.forEach(function(p){
      let s=base; if(resto>0){ s+=1; resto--; } else if(resto<0){ s-=1; resto++; }
      bal[p]-=s; parte[p]+=s;
    });
  });
  (v.pagos||[]).forEach(function(pg){
    const c=vjCents(pg.amount); if(!c||!(pg.de in bal)||!(pg.a in bal)) return;
    bal[pg.de]+=c; bal[pg.a]-=c;
  });
  const cred=[], deb=[];
  people.forEach(function(p){ if(bal[p]>0) cred.push({name:p,c:bal[p]}); else if(bal[p]<0) deb.push({name:p,c:-bal[p]}); });
  /* Liquidación: primero las deudas CONTIGO (tú cobras o pagas directamente), luego lo que queda entre
     los demás. Mismo número de pagos que el voraz de siempre en los casos normales, y lo que te toca a ti
     sale en filas propias, no mezclado con lo de otros. */
  const settle=[];
  const pagar=function(d,c){ const x=Math.min(d.c,c.c); if(x>0){ settle.push({from:d.name,to:c.name,c:x}); d.c-=x; c.c-=x; } };
  const yoC=cred.find(function(x){ return x.name===yo; }), yoD=deb.find(function(x){ return x.name===yo; });
  if(yoC) deb.slice().sort(function(a,b){ return b.c-a.c; }).forEach(function(d){ pagar(d,yoC); });
  if(yoD) cred.slice().sort(function(a,b){ return b.c-a.c; }).forEach(function(c){ pagar(yoD,c); });
  const ds=deb.filter(function(x){ return x.c>0; }).sort(function(a,b){ return b.c-a.c; }), cs=cred.filter(function(x){ return x.c>0; }).sort(function(a,b){ return b.c-a.c; });
  let i=0,j=0; while(i<ds.length&&j<cs.length){ pagar(ds[i],cs[j]); if(!ds[i].c) i++; if(!cs[j].c) j++; }
  return {yo:yo, total:total, bal:bal, puso:puso, parte:parte, settle:settle,
    cobrar:settle.filter(function(s){ return s.to===yo; }).reduce(function(a,s){ return a+s.c; },0),
    pagar:settle.filter(function(s){ return s.from===yo; }).reduce(function(a,s){ return a+s.c; },0)};
}

// Ids de movimientos del banco que ya están en algún viaje (como gasto o como pago): no se proponen otra vez.
function viajeIdsUsados(state){
  const out={};
  (state.shared||[]).forEach(function(g){
    (g.expenses||[]).forEach(function(e){ if(e.bankId) out[e.bankId]=1; });
    const v=g.viaje; if(!v) return;
    (v.pagos||[]).forEach(function(p){ if(p.bankId) out[p.bankId]=1; });
    (v.descartados||[]).forEach(function(id){ out[id]=1; });
  });
  return out;
}

// ¿El texto del movimiento nombra a esta persona? Mismas vallas que «Te deben» (`debenNombre`): sin nombre de ≥3 letras, no casa.
function viajePersonaDe(e, people, yo){
  const txt=" "+recNorm([e.merchant,e.note,e.concept].filter(Boolean).join(" "))+" ";
  const quien=people.filter(function(p){ if(p===yo) return false; const w=debenNombre(p); return !!w&&w.every(function(k){ return txt.indexOf(" "+k+" ")>=0; }); });
  return quien.length===1?quien[0]:null;
}

/* LO QUE PROPONE EL BANCO. `gastos`: cargos de tus cuentas entre la ida y la vuelta (y las devoluciones
   que no son de nadie del viaje). `cobros`: entradas que nombran a una persona del viaje, desde la ida
   hasta 30 días después de volver. Nunca se añade nada sin su toque. Fuera: cuotas, recibos, metas,
   traspasos e inversiones (no son gasto del viaje) y los posibles repetidos. */
function viajePropuestas(state, g){
  const v=g&&g.viaje; if(!v) return {gastos:[], cobros:[]};
  const d0=vjDayMs(v.desde), d1=vjDayMs(v.hasta); if(!isFinite(d0)||!isFinite(d1)) return {gastos:[], cobros:[]};
  const fin=d1+VJ_DIA, finCobro=fin+VJ_COBRO_DIAS*VJ_DIA, usados=viajeIdsUsados(state), yo=v.yo||g.people[0];
  const gastos=[], cobros=[];
  (state.expenses||[]).forEach(function(e){
    if(!e||!e.id||usados[e.id]||e.possibleDup||e.debtId||e.reciboId||e.goalId) return;
    if(CAT_NEUTRAS[e.category]) return;
    const t0=dateMs(e.date); if(!isFinite(t0)||t0<d0) return;
    const amt=Number(e.amount)||0; if(!amt) return;
    if(amt>0){ if(t0<fin) gastos.push(e); return; }
    if(traspasoPropioDerivado(e,state)) return;
    const quien=viajePersonaDe(e,g.people||[],yo);
    if(quien){ if(t0<finCobro) cobros.push({e:e, de:quien}); return; }
    if(t0<fin&&e.category!=="ingreso") gastos.push(e);
  });
  const porFecha=function(a,b){ return dateMs(a.date||a.e.date)-dateMs(b.date||b.e.date); };
  return {gastos:gastos.sort(porFecha), cobros:cobros.sort(porFecha)};
}

// El gasto del viaje que nace de un movimiento del banco: lo pagaste tú, entre todos, con el importe en euros que cobró el banco.
function viajeGastoDeBanco(e, g){
  const v=g.viaje||{}, x={id:uid(), bankId:e.id, desc:e.merchant||t("sh_exp"), amount:+(vjCents(e.amount)/100).toFixed(2),
    payer:v.yo||g.people[0], parts:g.people.slice(), date:e.date};
  if(e.origCur&&e.origAmount!=null) x.orig={amount:Math.abs(Number(e.origAmount)||0), cur:e.origCur};
  return x;
}

function vjMoney(c){ return eur(c/100); }
function vjOrig(o){
  if(!o||!o.cur) return null;
  try{ return new Intl.NumberFormat(loc(),{style:"currency",currency:o.cur,currencyDisplay:"narrowSymbol"}).format(o.amount); }catch(_){ return NF.format(o.amount)+" "+o.cur; }
}
function vjFecha(iso){ const d=new Date(dateMs(iso)); return isFinite(d)?d.toLocaleDateString(loc(),{day:"numeric",month:"short"}):""; }
function vjRango(v){
  const a=vjDayMs(v.desde), b=vjDayMs(v.hasta); if(!isFinite(a)||!isFinite(b)) return "";
  const f=function(ms){ return new Date(ms).toLocaleDateString(loc(),{day:"numeric",month:"short"}); };
  return f(a)+" – "+f(b);
}
// La cifra grande como en Inicio: los céntimos más pequeños. Con los importes ocultos, tal cual.
function VjHero(p){
  const s=vjMoney(p.c), m=/^(-?[\d.,\s  ]*?)([.,]\d{2})(\s*\S+)$/.exec(s);
  return React.createElement("div",{className:"v4-hero vj-hero"},
    React.createElement("div",{className:"v4-micro"}, p.label),
    React.createElement("div",{className:"v4-hero-amt","data-testid":p.testid||undefined},
      m&&!DISP.oculto?[m[1],React.createElement("span",{key:"d",className:"vj-dec"}, m[2]+m[3])]:s),
    p.sub&&React.createElement("div",{className:"vj-hero-sub"+(p.subTone?" "+p.subTone:"")}, p.sub));
}

function ViajeView({state, set, g, onBack, onDelete}){
  const v=g.viaje, yo=v.yo||g.people[0], cerrado=!!v.cerrado;
  const [tab,setTab]=useState("gastos");
  const [sel,setSel]=useState(null);         // ids propuestos marcados (null = todos)
  const [abierto,setAbierto]=useState(null); // gasto desplegado para cambiar el reparto o quitarlo
  const [adding,setAdding]=useState(false);
  const [f,setF]=useState({desc:"",amount:"",payer:yo});
  const nombre=function(p){ return p===yo?t("vj_you"):p; };
  const upd=function(fn){ set(function(s){ return Object.assign({},s,{shared:(s.shared||[]).map(function(x){ return x.id===g.id?fn(x):x; })}); }); };
  const updV=function(fn){ upd(function(x){ return Object.assign({},x,{viaje:fn(Object.assign({},x.viaje))}); }); };
  const sb=viajeSaldos(g), prop=cerrado?{gastos:[],cobros:[]}:viajePropuestas(state,g);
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
    const c=vjCents(String(f.amount).replace(",",".")); if(c<=0) return;
    const ex={id:uid(), desc:(f.desc||"").trim()||t("sh_exp"), amount:+(c/100).toFixed(2), payer:f.payer||yo, parts:g.people.slice(), date:new Date().toISOString()};
    upd(function(x){ return Object.assign({},x,{expenses:[ex].concat(x.expenses||[])}); });
    setF({desc:"",amount:"",payer:yo}); setAdding(false);
  };
  const cobro=function(pr,si){
    if(si) updV(function(w){ return Object.assign(w,{pagos:(w.pagos||[]).concat([{id:uid(), de:pr.de, a:yo, amount:+(vjCents(-pr.e.amount)/100).toFixed(2), bankId:pr.e.id, date:pr.e.date}])}); });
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
      prop.cobros.length>0&&React.createElement("div",{key:"dh",className:"v4-sec-h vj-sec"}, t("vj_detected")),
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
    React.createElement("div",{className:"v4-seg v4-plan-tabs",role:"tablist"},
      ["gastos","saldos","cierre"].map(function(k){ return React.createElement("button",{key:k,type:"button",role:"tab","aria-selected":tab===k,className:"v4-seg-btn"+(tab===k?" on":""),"data-tab":"viaje-"+k,onClick:function(){ setTab(k); }}, t("vj_tab_"+k)); })),
    body,
    React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:18,color:"var(--coral)"},onClick:onDelete}, t("sh_delgroup"))
  );
}

// Alta del viaje (en la lista de Compartido). Tú vas siempre el primero; el resto, separados por comas.
function ViajeCrear({set, onDone, onCancel}){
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
