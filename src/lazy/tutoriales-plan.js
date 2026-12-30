/* Tutoriales de «Tu plan»: recibos, una deuda y una meta. Va dentro de `tutoriales.js` (scripts/build-app.mjs).
   Las listas y las hojas de recibos son las DE VERDAD con datos inventados y un `set` que no hace nada; las que cogen el candado
   y el Atrás (alta, fichas, aportar) se pintan aquí con sus mismas clases y textos.
   La página cuelga del body y no de `.tt`: las hojas de verdad también, y `.tt` va por encima de todas y las taparía. */
const TT_CUENTA={id:"tt1",ent:"Banco Faro",name:"Banco Faro",value:1820.6,role:"ambos"}, ttNada=function(){};
/* El «hoy» de la lista: nunca después del 12, para que la luz del 28 salga siempre por pagar. */
function ttDia(x){ const q=new Date(); return x||Math.min(12,q.getDate()); }
function ttEstado(o){
  return Object.assign({_dataVer:6,_savedAt:Date.now(),onboarded:true,budget:900,monthStartNet:0,history:[],accounts:[TT_CUENTA],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],
    goals:[],expenses:[],aportaciones:[],obAccounts:[],settings:{}},o);
}
/* `f`: 0 sin la luz, 1 con ella por pagar, 2 ya cobrada por el banco. `entre`: el del móvil va a medias, para que haya con quién. */
function ttLuz(){ return {id:"ttluz",name:t("rp4_s_luz"),amount:45.5,day:28,freq:"mes",account:"Banco Faro",category:"luz"}; }
function ttRecibos(f,entre){
  const q=new Date(), y=q.getFullYear(), m=q.getMonth()+1, hoy=ttDia(f===2?28:0), pago=function(id,name,amount,d){ return {id:id,ent:"Banco Faro",merchant:name,amount:amount,date:y+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0"),status:"BOOK"}; };
  const state=ttEstado({fixed:[Object.assign({id:"ttmov",name:t("tt_movil"),amount:42.9,day:f===2?3:20,freq:"mes",account:"Banco Faro",category:"telefonia"},entre?{amount:21.45,bankAmount:42.9,reparto:[{id:"tther",n:t("tt_hermana"),via:"bizum",amt:21.45}]}:null)].concat(f?[ttLuz()]:[]),
    bankTx:f===2?[pago("ttp1",t("tt_movil"),42.9,3),pago("ttp2",t("rp4_s_luz"),45.5,28)]:[]});
  const charges=planChargesMonth(state,m,y,hoy), queda=1820.6-(charges.pendingBills||[]).reduce(function(a,x){ return a+x.amount; },0);
  return {state:state,charges:charges,totals:{curMonth:m,curYear:y,today:hoy,mainBank:"Banco Faro",bankBal:{"Banco Faro":1820.6},minByBank:{"Banco Faro":queda},minDayByBank:{"Banco Faro":28},sinLeer:{}},evidence:paymentEvidenceUI(state,y,m,hoy)};
}
function ttDeudas(f){
  const d=function(id,name,value,original,monthly,day){ return {id:id,name:name,value:value,original:original,settledAt:value?null:isoLocal(new Date()),monthly:monthly,months:Math.ceil(value/monthly),day:day,account:"Banco Faro"}; };
  return ttEstado({debts:(f?[d("ttcoche",t("tt_coche"),f===2?0:4500,4500,150,28)]:[]).concat([d("ttport",t("tt_portatil"),360,720,60,27)])});
}
const TT_META=1200;
function ttFin(){ const q=new Date(); return {y:q.getFullYear()+1,m:9}; }
function ttMetas(f){
  const q=new Date(), z=ttFin();
  return ttEstado({goals:(f?[{id:"ttviaje",name:t("tt_viaje"),emoji:"✈️",target:TT_META,saved:f===2?150:0,monthly:150,deadline:z.y+"-"+String(z.m).padStart(2,"0")+"-30"}]:[]).concat([{id:"ttbici",name:t("tt_bici"),emoji:"🚲",target:300,saved:180,monthly:40}])});
}
/* La página de Plan con su pestaña encendida. */
function TtPlan({v,f}){
  const e=React.createElement;
  const tabs=e("div",{className:"v4-seg v4-plan-tabs",role:"tablist"},["recibos","deudas","metas"].map(function(k){ return e("button",{key:k,type:"button",role:"tab","aria-selected":k===v,className:"v4-seg-btn"+(k===v?" on":""),"data-seg":k},t("v4_plan_"+k)); }));
  const datos=useMemo(function(){ return v==="recibos"?ttRecibos(f):v==="deudas"?ttDeudas(f):ttMetas(f); },[v,f]);
  const h={abrir:ttNada,editar:ttNada,crear:ttNada}, cuerpo=v==="recibos"
    ?e(PlanRecibos,Object.assign({key:f,set:ttNada,manageOpen:false,setManageOpen:ttNada,manageEdit:null,setManageEdit:ttNada,showToast:ttNada,onGoDebts:ttNada,activo:false,onEditDebtDay:ttNada,clearFoco:ttNada,tabs:tabs,onAbrirReparto:ttNada},datos))
    :v==="deudas"?e(React.Fragment,null,e(RptDeudasVista,{state:datos,r:planReparto(datos,{}),visibles:datos.debts,archivadas:[],h:h,total:datos.debts.reduce(function(a,d){ return a+debtBalance(d); },0),showArchive:false,setShowArchive:ttNada,tabs:tabs,onAdd:ttNada,onInfo:ttNada}),e(TtAmortiza,{abierto:f===3}))
    :e(RptMetasVista,{state:datos,set:ttNada,totals:{curMonth:new Date().getMonth()+1,curYear:new Date().getFullYear(),bankBal:{"Banco Faro":1820.6}},goals:datos.goals,vacia:false,h:h,tabs:tabs,onAdd:ttNada,onInfo:ttNada,onOferta:ttNada});
  return e("div",{className:"v4-screen v4-plan"},e("div",{className:"v4-plan-cab"},e("h1",{className:"v4-title serif"},t("v4_plan_title"))),cuerpo);
}
/* «¿Cuándo amortizar?» con 450 € puestos: tres cuotas de 150 menos. La de verdad recuerda si la dejaste abierta. */
function TtAmortiza({abierto}){
  const e=React.createElement, q=new Date(), cuando=function(n){ const d=new Date(q.getFullYear(),q.getMonth()+n,1); return monthLong(d.getMonth())+" "+d.getFullYear(); };
  return e("div",{className:"v4-tip dbx-tools"},e("section",{className:"dbx-sec tt-amort","data-open":abierto?"1":"0"},
    e("button",{type:"button",className:"dbx-hd"},e("span",{className:"dbx-hd-t"},e("b",null,t("da_title")),e("small",null,t("da_sub"))),e(I.chev,{className:"dbx-chev"+(abierto?" open":"")})),
    e("div",{className:"collapsible"+(abierto?" open":"")},e("div",null,e("div",{className:"dbx-in"},
      e("div",{className:"dbx-tiles"},[["da_rate","","%"],["da_amount","450","€"]].map(function(x){ return e("label",{key:x[0],className:"dbx-tile"},e("span",null,t(x[0])),e("span",{className:"dbx-amt"},e("input",{className:"serif num",value:x[1],readOnly:true,tabIndex:-1}),e("b",null,x[2]))); })),
      e("div",{className:"dbx-res"},e("div",{className:"dbx-res-row"},e("i",{className:"rpt-dot ok"}),e("span",null,tf("da_cut",{n:3,d:cuando(27),d0:cuando(30)})))))))));
}
const ttAsa=function(){ return React.createElement("div",{className:"v4-sheet-handle"}); };
/* Alta de una deuda o una meta. `f`: cuántos datos van ya puestos. */
function TtNueva({k,f}){
  const e=React.createElement, z=ttFin(), meta=k==="meta";
  const cel=meta?[["ah_ya_ahorrado",null],["ah_fecha",monthLong(z.m-1)+" "+z.y]]:[["ah_cuota","150 €"],["ah_dia_cobro","28"]];
  return e(React.Fragment,null,ttAsa(),e("div",{className:"rp4 rpa tt-nueva"},
    e("div",{className:"rp4-top"},e("button",{type:"button",className:"pr6-back","aria-label":t("v4_back")},"‹"),e("h2",{className:"rp4-h rpa-t"},t(meta?"v4_goal_new":"db_newdebt"))),
    e("div",{className:"rpa-in"},
      e("div",{className:"rpa-name"},meta&&e("button",{type:"button",className:"rpa-emo","aria-label":t("ah_icono")},"✈️"),e("div",{className:"pr6-search rp4-name"},f>0?t(meta?"tt_viaje":"tt_coche"):"")),
      e("div",{className:"rp4-amt"},e("span",{className:"rp4-dim"},t(meta?"ah_objetivo":"ah_debes")),e("button",{type:"button",className:"serif num rp4-amt-v rpa-amt"},f>1?eur0(meta?TT_META:4500):e("span",{className:"rpa-ph"},"0 €"))),
      e("div",{className:"rpa-grid",style:{gridTemplateColumns:"repeat(2,minmax(0,1fr))"}},cel.map(function(c,i){ const v=c[1]&&f>(meta?2:2+i)?c[1]:null; return e("button",{key:c[0],type:"button",className:"rpa-cell"},e("span",{className:"rpa-cell-l"},t(c[0])),e("span",{className:"rpa-cell-v num"+(v?"":" ph")},v||(c[0]==="ah_dia_cobro"||c[0]==="ah_fecha"?"—":"0 €"))); }))),
    e("div",{className:"rp4-foot"},e("button",{type:"button",className:"pr6-cta rp4-cta"},t(meta?"gl_create":"db_add")))));
}
/* El gasto de la cuota. `f`: 0 sin marcar, 1 eligiendo cuál, 2 elegida. */
function TtCuota({f}){
  const e=React.createElement;
  return e(React.Fragment,null,ttAsa(),
    e("div",{className:"v4-ficha-amount-row"},e("div",{className:"v4-ficha-amount serif num"},eur(150))),
    e("div",{className:"v4-input v4-ficha-concept"},t("tt_cuota")),
    e("div",{className:"v4-ficha-adjust"},e("div",{className:"v4-ficha-cats v4-ficha-ajustes"},
      e("button",{type:"button",className:"v4-ficha-cat v4-ficha-ajuste tt-deuda"+(f?" on":""),"aria-label":t("f_debt_row"),"aria-pressed":!!f},e("span",{className:"v4-ficha-cat-icon"},DEUDA_CAT.icon),f===2?e("span",{className:"value"},t("tt_coche")):e("span",null,t("f_adj_deuda"))),
      e("button",{type:"button",className:"v4-ficha-cat v4-ficha-ajuste"},e("span",{className:"v4-ficha-cat-icon"},"📝"),e("span",null,t("f_note_row")))),
      f>0&&e("div",{className:"v4-chips wrap v4-ficha-adjust-open"},["tt_coche","tt_portatil"].map(function(k,i){ return e("button",{key:k,type:"button",className:"v4-chip"+(f===2&&!i?" on":""),"data-deuda":i},DEUDA_CAT.icon+" "+t(k)); }))),
    e("div",{className:"v4-ficha-foot"},e("span",{className:"v4-ficha-saved"},t("f_autosaved")),e("button",{type:"button",className:"v4-ficha-done"},t("done"))));
}
/* La ficha de la meta y su «Aportar». */
function TtMeta(){
  const e=React.createElement, z=ttFin();
  return e(React.Fragment,null,ttAsa(),e("div",{className:"v4-sheet-body rpt-sb"},e("div",{className:"rpt-sh"},e("div",{className:"rpt-st"},"✈️ "+t("tt_viaje"))),
    e("div",{className:"rpt-big num"},eur0(0)),e("div",{className:"rpt-hs"},tf("rpt_m_de",{x:eur0(TT_META),p:0})),e("div",{className:"rpt-bar"},e("i",{style:{width:"0%"}})),
    e("div",{className:"rpt-sg"},rptKv(t("rpt_m_faltan"),eur0(TT_META)),rptKv(t("rpt_m_fecha"),monthLong(z.m-1)+" "+z.y))),
    e("div",{className:"rpt-sf"},rptPie(e("button",{key:"a",type:"button",className:"rpt-btn"},t("gl_contribute")),ttNada,ttNada)));
}
function TtAporta({f}){
  const e=React.createElement;
  return e(React.Fragment,null,ttAsa(),e("div",{className:"serif",style:{fontSize:20,fontWeight:600,textAlign:"center",marginBottom:12}},"✈️ "+tf("gl_contribute_title",{name:t("tt_viaje")})),
    e("div",{className:"v4-apuntar-amt serif num"},eur0(f?150:0)),
    e("div",{className:"v4-exp-sec"},t("gl_contribute_from")),e("div",{className:"v4-chips"},e("button",{type:"button",className:"v4-chip on"},"🏦 Banco Faro")),
    e("button",{type:"button",className:"v4-cta",style:{marginTop:18}},tf("gl_contribute_save",{x:eur0(f?150:0)})));
}
/* «Ya está pagado». `f`: 0 la ficha del recibo, 1 qué cargo es, 2 elegido. */
function TtPagado({f}){
  const e=React.createElement, q=new Date(), l=t("rp4_s_luz");
  if(!f) return e(React.Fragment,null,ttAsa(),
    e("div",{className:"pr6-ficha-h"},e("div",{className:"pr6-dt"},e("div",{className:"d serif num"},"28"),e("div",{className:"m"},monthShort(q.getMonth()))),
      e("div",{className:"pr6-ficha-t"},e("div",{className:"pr6-ficha-n"},l),e("div",{className:"pr6-ficha-s"},tf("pr6_se_cobra",{d:28,bank:"Banco Faro"}))),e("div",{className:"serif num pr6-ficha-a"},eur(45.5))),
    e("div",{className:"pr6-btns pr6-acts"},e("button",{type:"button",className:"pr6-btn pr6-btn-main tt-pagado"},t("pr6_ya_pagado_btn")),e("button",{type:"button",className:"pr6-btn"},t("pr6_editar")),e("button",{type:"button",className:"pr6-btn"},t("pr6_pausar"))));
  return e(React.Fragment,null,ttAsa(),
    e("div",{className:"pr6-pick-h"},e("button",{type:"button",className:"pr6-back","aria-label":t("v4_back")},"‹"),e("div",null,e("div",{className:"serif pr6-pick-t"},t("pr6_cual_cargo")),e("div",{className:"pr6-ficha-s"},l+" · "+eur(45.5)))),
    e("div",{className:"pr6-cands"},[["tt_luz_cargo",45.5,"y"],["tt_sitio_super",42.18,"t"]].map(function(c,i){ const on=f===2&&!i;
      return e("button",{key:c[0],type:"button",className:"pr6-cand"+(on?" on":"")},e(Mono,{ent:"Banco Faro",size:38}),e("div",{className:"pr6-cand-t"},e("div",{className:"pr6-cand-n"},t(c[0])),e("div",{className:"pr6-cand-s"},t(i?"g_today":"g_yesterday")+" · Banco Faro")),e("div",{className:"pr6-cand-a num"},eur(c[1])),e("span",{className:"pr6-ring"},on?"✓":"")); })),
    e("button",{type:"button",className:"pr6-btn pr6-btn-wide"},t("pr6_marcar_a_mano")));
}
/* Lo de estos tutoriales sobre la escena: su página, sus hojas y sus pasos. `o.g()` es la guía; `o.pinta`, `o.barraEn` y `o.dice`, los de la sección. */
function ttPlan(S,o){
  const {$,quieto,espera,donde,alto,ella}=S, E=React.createElement, app=s=>document.querySelector(s), nada=ttNada, di=o.di, dice=o.dice, g=()=>o.g();
  let caja=null, hoja=null, ve="", van=0;
  const cuelga=(cls,mudo)=>{ const e=document.createElement("div");e.className=cls;if(mudo)e.setAttribute("aria-hidden","true");document.body.append(e);return e; };
  const suelta=h=>{ if(h)setTimeout(()=>{ h.r.unmount();h.e.remove(); },0); };
  /* la página: se crea al entrar y se va al salir */
  const plan=(v,f)=>{ if(!caja){ const e=cuelga("tt-plan",1);e.innerHTML='<div class="tt-plan-in"></div>';caja={e,r:ReactDOM.createRoot(e.firstChild,{identifierPrefix:"ttp"})};o.barraEn(e,"plan"); }
    ve=v;caja.e.classList.toggle("abre",v==="recibos"&&f===2);ReactDOM.flushSync(()=>caja.r.render(E(TtPlan,{key:v,v,f})));caja.e.firstChild.scrollTop=0; };
  const cierra=()=>{ const c=caja;caja=null;if(c){ c.e.remove();setTimeout(()=>c.r.unmount(),0); } };
  const p=s=>caja&&caja.e.querySelector(s);
  /* Debajo de lo señalado tienen que caber ella y su bocadillo de dos líneas. Lo que ya cabe no se mueve. */
  const sube=s=>{ const e=p(s),q=caja.e.firstChild;if(e)q.scrollTop+=Math.max(0,e.getBoundingClientRect().bottom-(alto()-1.075*g().talla()-150)); };
  /* Las hojas de verdad, en seco: ni candado, ni Atrás, ni guardar. */
  const monta=(c,modo)=>{ const e=cuelga("tt-recibo"),r=ReactDOM.createRoot(e,{identifierPrefix:"tth"}),d=ttRecibos(modo==="edit"||c==="llega"?1:0,modo==="edit"),luz=ttLuz();hoja={e,r,c,modo};van=0;
    const com={state:d.state,set:nada,totals:d.totals,onClose:nada,ensayo:true};
    ReactDOM.flushSync(()=>r.render(c==="llega"?E(LlegaSheet,Object.assign({pack:d.charges},com)):c==="todos"?E(window.BillsManagePush,Object.assign({open:true,onGoDebts:nada},com))
      :E(window.ReciboPasos,Object.assign({mode:modo||"add",row:modo==="edit"?{kind:"fixed",id:luz.id,item:luz}:null,banks:["Banco Faro"],destinos:["Banco Faro"],onSaved:nada,onEditOther:nada,onRemove:nada},com))));
    /* la lista de verdad abriría la hoja de verdad: con la guía puesta no se llega a sus botones ni con un lector de pantalla */
    if(c==="todos"){ const b=app('[data-screen="bills-home"]');if(b)b.inert=true; } };
  const deVerdad={recibo:"add",editar:"edit",llega:""};
  /* hojas de ella: `f` es por dónde va cada una */
  const el={nueva:f=>E(TtNueva,{k:ve==="metas"?"meta":"deuda",f}),cuota:f=>E(TtCuota,{f}),meta:()=>E(TtMeta),aporta:f=>E(TtAporta,{f}),pagado:f=>E(TtPagado,{f})}, va_={};
  const pon=(c,f)=>{ va_[c]=f;o.pinta($('[data-c="'+c+'"] .sube'),el[c](f)); };
  const capa=c=>{ if(hoja){ const h=hoja;hoja=null;suelta(h); }if(c in deVerdad)monta(c,deVerdad[c]);else if(el[c])pon(c,0); };
  const cs=(c,s)=>$('[data-c="'+c+'"] '+(s||".sube"));
  /* la hoja del recibo */
  const rp=s=>app('[data-sheet="recibo-pasos"] '+s), hr=()=>app('[data-sheet="recibo-pasos"]'), enPaso=n=>()=>{ const h=hr();return h&&+h.dataset.paso>=n?h:null; };
  const toque=s=>{ const b=rp(s);if(b)b.click();return !!b; }, cifras=()=>numPadDecSep()==="."?"45.5":"45,5";
  const tecla=c=>{ const b=[...document.querySelectorAll('[data-sheet="recibo-pasos"] [data-rp4-paso="1"] .v4-keys button')].find(e=>e.textContent.trim()===c);if(b)b.click(); };
  const nombre=()=>{ if(hr()&&+hr().dataset.paso<1&&!van)toque('[data-rp4-sug="'+(rp('[data-rp4-sug="luz"]')?"luz":t("rp4_s_luz"))+'"]'); };
  const importe=()=>{ const n=cifras();while(van<n.length)tecla(n[van++]); };
  const teclea=async vale=>{ if(quieto)return importe();const n=cifras();while(van<n.length){ await espera(230);if(!vale())return;tecla(n[van++]); } };
  /* Que no lo corte el botón de abajo de la hoja. A mano y solo en vertical: `scrollIntoView` movía también el carril de los pasos. */
  const asoma=e=>{ let q=e&&e.parentElement;while(q&&!(q.scrollHeight>q.clientHeight+1&&/auto|scroll/.test(getComputedStyle(q).overflowY)))q=q.parentElement;if(q)q.scrollTop+=Math.max(0,e.getBoundingClientRect().bottom-q.getBoundingClientRect().bottom+8); };
  const cuando=()=>{ if(+hr().dataset.paso===1){ importe();toque("[data-rp4-cta]"); } };
  /* la hoja vuelve arriba al cambiar de paso: se baja al medirla */
  const dias=()=>{ const h=enPaso(2)(),d=h&&rp('[data-rp4-dia="28"]');if(d)asoma(d.parentElement);return h; };
  const dia28=async vale=>{ await espera(quieto?0:500);if(vale())toque('[data-rp4-dia="28"]'); };
  /* rellena una hoja de ella dato a dato */
  const rellena=(c,n)=>async vale=>{ for(let f=va_[c]+1;f<=n;f++){ if(!quieto){ await espera(420);if(!vale())return; }pon(c,f); } };
  const tras_=async(ms)=>{ if(!g().ocupa())return;const id=g().id();ella.toque();await espera(quieto?200:ms);if(id===g().id()&&S.viva())g().avanza(); };
  const pestana=()=>caja&&caja.e.querySelector('[data-seg="'+ve+'"]');
  const trae=()=>trozoCarga("recibo-pasos.js","ReciboPasos"), traeTodos=()=>Promise.all([trae(),trozoCarga("gestionar-recibos.js","BillsManagePush")]), editar=o_=>Object.assign({pag:"Plan",antes:()=>plan("recibos",1),capa:"editar",foco:hr,como:"sobre"},o_);
  const quien='[data-persona="tther"]', parte='[data-rp5-persona="tther"]', luz='[data-recibo="fixed_ttluz"]';
  const juego={
  recibos:{puntos:4,trae:traeTodos,pasos:[
   {n:0,pag:"Plan",antes:()=>{ plan("recibos",0);sube('[data-testid="plan-todos"]'); },tocalo:1,foco:()=>p('[data-testid="plan-todos"]'),m:6,r:20,t:()=>tf("tt_plan_abre",{x:t("pr6_todos")})},
   {n:0,pag:"Todos",tocalo:1,foco:()=>app('[data-screen="bills-home"] .pr6-mg-add'),m:6,r:24,solo:true,t:()=>tf("tt_toca_x",{x:t("mg_anadir")})},
   {n:1,pag:"Plan",capa:"recibo",antes:()=>{ if(hoja)nombre(); },foco:enPaso(1),aro:()=>rp('[data-rp4="amount"]').parentElement,ar:20,am:6,como:"sobre",t:di("tt_rec_cuanto"),tras:teclea},
   {n:1,pag:"Plan",capa:"recibo",antes:cuando,foco:dias,aro:()=>rp('[data-rp4-dia="28"]').parentElement,ar:18,am:4,como:"sobre",solo:true,t:di("tt_rec_cuando"),tras:dia28},
   {n:1,pag:"Plan",antes:()=>{ plan("recibos",1);sube(luz); },foco:()=>p(luz),m:5,r:20,solo:true,t:()=>tf("tt_rec_sale",{x:t("rp4_s_luz")})},
   {n:2,pag:"Plan",antes:()=>{ plan("recibos",1);sube('[data-testid="plan-llega"]'); },tocalo:1,foco:()=>p('[data-testid="plan-llega"]'),m:6,r:20,t:dice("recibos",2)},
   {n:2,pag:"Plan",capa:"llega",foco:()=>app('[data-testid="llega-banco"]').closest(".v4-sheet"),aro:()=>app('[data-testid="llega-banco"]'),ar:20,am:4,como:"sobre",solo:true,t:di("tt_rec_llega")},
   {n:3,pag:"Plan",antes:()=>{ plan("recibos",2);sube('[data-testid="plan-paid"]'); },foco:()=>p('[data-testid="plan-paid"]'),m:5,r:22,t:dice("recibos",3)}]},
  "r-varios":{puntos:3,trae,pasos:[
   editar({n:0,antes:()=>{ plan("recibos",1);asoma(rp('[data-act="mas-opciones"]')); },aro:()=>rp('[data-act="mas-opciones"]'),am:4,ar:18,t:()=>tf("tt_vs_g1",{x:t("rp5_mas")}),toca:e=>e.closest('[data-act="mas-opciones"]')?g().avanza():g().late()}),
   editar({n:1,antes:()=>{ plan("recibos",1);abreMas(); },aro:()=>rp(quien),x:()=>innerWidth-64,am:4,ar:18,t:dice("r-varios",1),toca:e=>e.closest(quien)?g().avanza():g().late()}),
   editar({n:2,antes:()=>{ plan("recibos",1);abreMas();if(!rp(parte))toque(quien); },foco:()=>{ const e=rp('[data-testid="rp5-tu-parte"]');if(e)asoma(e);return hr(); },aro:()=>[rp(parte),rp('[data-testid="rp5-tu-parte"]')],am:4,ar:18,t:dice("r-varios",2)})]},
  "r-meses":{puntos:2,trae,pasos:[
   editar({n:0,antes:()=>{ plan("recibos",1);aCuando(); },foco:()=>hr()&&+hr().dataset.paso===2?hr():null,aro:()=>rp(".rp4-freqs"),am:5,ar:18,t:()=>tf("tt_ms_g1",{x:t("rp4_t_when")})}),
   editar({n:1,antes:()=>{ plan("recibos",1);aCuando(); },foco:()=>hr()&&+hr().dataset.paso===2?hr():null,aro:()=>rp('[data-rp4-freq="bimestral"]'),am:4,ar:16,t:dice("r-meses",1),tras:async vale=>{ await espera(quieto?0:600);if(vale())toque('[data-rp4-freq="bimestral"]'); }})]},
  "r-varia":{puntos:1,trae,pasos:[
   editar({n:0,antes:()=>{ plan("recibos",1);toque('[data-rp4-fila="1"]'); },foco:()=>hr()&&+hr().dataset.paso===1?hr():null,aro:()=>rp('[data-rp4="variable"]'),am:5,ar:18,t:dice("r-varia",0),
    toca:e=>{ if(!e.closest('[data-rp4="variable"]'))return g().late();toque('[data-rp4="variable"]');tras_(700); }})]},
  "r-pagado":{puntos:3,pasos:[
   {n:0,pag:"Plan",antes:()=>{ plan("recibos",1);sube(luz); },tocalo:1,foco:()=>p(luz),m:5,r:20,t:dice("r-pagado",0)},
   {n:1,pag:"Plan",capa:"pagado",antes:()=>pon("pagado",0),foco:()=>cs("pagado"),aro:()=>cs("pagado",".tt-pagado"),ar:18,am:1,como:"sobre",t:()=>tf("tt_toca_x",{x:t("pr6_ya_pagado_btn")}),toca:e=>e.closest(".tt-pagado")?g().avanza():g().late()},
   {n:2,pag:"Plan",capa:"pagado",antes:()=>pon("pagado",1),foco:()=>cs("pagado"),aro:()=>[cs("pagado",".pr6-cands"),cs("pagado",".pr6-btn-wide")],ar:20,am:1,como:"sobre",t:()=>tf("tt_pg_g3",{x:t("pr6_marcar_a_mano")}),
    toca:e=>{ if(e.closest(".pr6-btn-wide"))return tras_(200);if(e.closest(".pr6-cand")!==cs("pagado",".pr6-cand"))return g().late();pon("pagado",2);tras_(700); }}]},
  deuda:{puntos:5,pasos:[
   {n:0,pag:"Plan",antes:()=>plan("deudas",0),tocalo:1,foco:()=>p('[data-act="debt-add"]'),m:6,r:22,t:dice("deuda",0)},
   {n:1,pag:"Plan",capa:"nueva",antes:()=>{ if(ve!=="deudas")plan("deudas",0);pon("nueva",0); },foco:()=>cs("nueva"),x:()=>innerWidth-64,aro:()=>[cs("nueva",".rp4-amt"),cs("nueva",".rpa-grid")],ar:18,am:4,como:"sobre",t:dice("deuda",1),tras:rellena("nueva",4)},
   {n:1,pag:"Plan",antes:()=>{ plan("deudas",1);sube('[data-debt-id="ttcoche"]'); },foco:()=>p('[data-debt-id="ttcoche"]'),m:5,r:20,solo:true,t:di("tt_deu_sale")},
   {n:2,pag:"Gastos",antes:()=>o.gastos({cuota:1}),tocalo:1,foco:()=>$(".tt-gastos .v4-mov"),m:5,r:22,t:di("tt_deu_gasto")},
   {n:2,pag:"Gastos",capa:"cuota",antes:()=>pon("cuota",0),foco:()=>cs("cuota"),x:()=>innerWidth-64,aro:()=>cs("cuota",".tt-deuda"),ar:20,am:4,como:"sobre",solo:true,t:()=>tf("tt_deu_es",{x:t("f_adj_deuda"),y:t("tt_coche")}),
    toca:e=>{ if(e.closest(".tt-deuda")){ pon("cuota",1);ella.toque();return g().marca(cs("cuota",'[data-deuda="0"]'),5,18); }if(e.closest('[data-deuda="0"]')){ pon("cuota",2);return tras_(650); }g().late(); },va:()=>{ pon("cuota",2);tras_(650); }},
   {n:3,pag:"Plan",antes:()=>{ plan("deudas",1);sube(".tt-amort"); },tocalo:1,foco:()=>p(".tt-amort"),m:5,r:20,t:dice("deuda",3)},
   {n:3,pag:"Plan",antes:()=>{ plan("deudas",3);sube(".tt-amort .dbx-res"); },foco:()=>p(".tt-amort .dbx-res"),m:6,r:18,solo:true,t:di("tt_deu_quitas")},
   {n:4,pag:"Plan",antes:()=>{ plan("deudas",2);sube('[data-sec="cero"]'); },foco:()=>p('[data-sec="cero"]'),m:6,r:20,t:dice("deuda",4)}]},
  meta:{puntos:4,pasos:[
   {n:0,pag:"Plan",antes:()=>plan("metas",0),tocalo:1,foco:()=>p('[data-act="goal-new"]'),m:6,r:22,t:dice("meta",0)},
   {n:1,pag:"Plan",capa:"nueva",antes:()=>{ if(ve!=="metas")plan("metas",0);pon("nueva",0); },foco:()=>cs("nueva"),x:()=>innerWidth-64,aro:()=>cs("nueva",".rpa-in"),ar:18,am:4,como:"sobre",t:dice("meta",1),tras:rellena("nueva",3)},
   {n:1,pag:"Plan",antes:()=>{ plan("metas",1);sube('[data-goal-id="ttviaje"]'); },foco:()=>p('[data-goal-id="ttviaje"]'),m:5,r:20,solo:true,t:di("tt_met_sale")},
   {n:2,pag:"Plan",antes:()=>{ plan("metas",1);sube('[data-goal-id="ttviaje"]'); },tocalo:1,foco:()=>p('[data-goal-id="ttviaje"]'),m:5,r:20,t:di("tt_met_toca")},
   {n:2,pag:"Plan",capa:"meta",foco:()=>cs("meta"),aro:()=>cs("meta",".rpt-btn"),ar:20,am:4,como:"sobre",solo:true,t:()=>tf("tt_met_aporta",{x:t("gl_contribute")}),toca:e=>e.closest(".rpt-btn")?g().avanza():g().late()},
   {n:2,pag:"Plan",capa:"aporta",foco:()=>cs("aporta"),aro:()=>[cs("aporta",".v4-apuntar-amt"),cs("aporta",".v4-cta")],ar:20,am:7,como:"sobre",solo:true,t:di("tt_met_pon"),tras:rellena("aporta",1),toca:e=>e.closest(".v4-cta")?g().avanza():g().late()},
   {n:3,pag:"Plan",antes:()=>{ plan("metas",2);sube('[data-goal-id="ttviaje"]'); },foco:()=>p('[data-goal-id="ttviaje"]'),m:5,r:20,t:dice("meta",3)}]}};
  function abreMas(){ const b=rp('[data-act="mas-opciones"]');if(b&&b.getAttribute("aria-expanded")!=="true")b.click(); }
  function aCuando(){ if(hr()&&+hr().dataset.paso!==2)toque('[data-rp4-fila="2"]'); }
  return {juego,plan,capa,pestana,entra:x=>{ if(x==="Todos")return monta("todos");if(hoja&&hoja.c==="todos")capa("");if(!caja)plan("recibos",0); },cierra,barra:()=>p(".botnav"),fin(){ cierra();capa(""); }};
}
