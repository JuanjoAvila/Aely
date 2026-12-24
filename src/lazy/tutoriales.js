/* TUTORIALES: la página con sus tarjetas, la hoja de cada uno y los guiados que la app necesita enseñar tocando.
   Los guiados usan la app de verdad donde se puede (tu círculo, el «+») y pantallas de prueba con sus mismas clases donde habría que
   leer el banco o guardar algo. Nada de aquí escribe en el estado: lo único que queda es la lista de hechos, en este aparato.
   PARA AÑADIR UNO: su línea en `ttLista`, su dibujo en `TT_DIB`, su premio en `fiesta` y, si es guiado, sus pasos en `juego`. */
const TT_HECHOS="micartera_tut_hechos";
const TT_DIB={
banco:'<path class="a" d="M20 42L49 22l29 20v5H20z"/><rect class="b" x="26" y="51" width="8" height="22" rx="2"/><rect class="b" x="45" y="51" width="8" height="22" rx="2"/><rect class="b" x="64" y="51" width="8" height="22" rx="2"/><rect class="a" x="19" y="77" width="60" height="7" rx="3"/><path class="l pu" d="M84 60h22"/><rect class="c" x="110" y="18" width="36" height="66" rx="9"/><rect class="a" x="117" y="28" width="22" height="8" rx="4"/><rect class="b" x="117" y="41" width="22" height="8" rx="4"/><rect class="b" x="117" y="54" width="22" height="8" rx="4"/>',
gasto:'<path class="s" d="M62 34q-6-6 0-12t0-12M78 34q-6-6 0-12t0-12"/><path class="l" d="M94 50h7a9.500 9.500 0 0 1 0 19h-9" style="stroke-width:5"/><path class="a" d="M45 42h50v23a18 18 0 0 1-18 18H63a18 18 0 0 1-18-18z"/><path class="s" d="M38 90h64"/><circle class="c" cx="118" cy="33" r="15"/><path class="l" d="M118 26v14M111 33h14"/>'};
/* `s` son los pasos de su hoja y, los que se tocan, también lo que dice ella. `min` va en la tarjeta. */
function ttLista(){
  return [
    {id:"banco",g:t("tt_g_empezar"),n:t("tt_banco_n"),k:"blue",q:t("tt_banco_q"),s:[t("tt_banco_1"),tf("tt_banco_2",{a:t("bp_title"),b:t("mb_connect")}),t("tt_banco_3"),t("tt_banco_4"),t("tt_banco_5")]},
    {id:"gasto",g:t("tt_g_dia"),n:t("tt_gasto_n"),k:"tan",q:t("tt_gasto_q"),s:[t("tt_gasto_1"),t("tt_gasto_2"),t("tt_gasto_3"),tf("tt_gasto_4",{x:tf("f_cta_add",{x:""}).trim()})]}];
}
/* Bancos inventados: un tutorial no enseña marcas ajenas ni parece que ya tengas una cuenta allí. */
const TT_BANCOS=[["Banco Faro","#3E7FC4"],["Banco Lago","#1F9E8A"],["Caja Olmo","#4E9B4A"],["Banco Brisa","#7A68D8"],["Banco Cometa","#D9783C"]];
function ttLogo(b,lado){ return React.createElement("span",{className:"tt-logo",style:{"--k":b[1],width:lado,height:lado,fontSize:lado*.46}},b[0].split(" ").pop()[0]); }
/* «Mis bancos» de prueba. `f`: 0 sin conectar, 1 conectado hace un rato (o ahora mismo), 2 a punto de caducar. */
function TtBancos({f,ya,banco}){
  const e=React.createElement, dos=f===2;
  return e("div",{className:"settings-push v4-banks open tt-app"},
    e("div",{className:"settings-push-h"},e("button",{type:"button",className:"back"},"‹"),e("h1",null,t("bp_title")),e("button",{type:"button",className:"bk-add"},"+")),
    f===0?e("div",{className:"bk-vacio"},e("div",{className:"bk-vacio-t"},t("mb_vacio")),e("button",{type:"button",className:"btn btn-primary tt-con"},t("mb_connect")))
    :e(React.Fragment,null,
      e("div",{className:"bk-upd"},e("span",null,ya||dos?t("mb_rel_now"):bkHace(Date.now()-72e5)),e("button",{type:"button",className:"bk-rf"},REFRESH_ICO())),
      e("div",{className:"bk-sec"},t("mb_sec_cuentas")),
      e("div",{className:"bk-list"},e("div",{className:"bk-row"},
        e("div",{className:"bk-slot"+(dos?" warn":""),style:{width:56,height:56}},
          dos&&e("svg",{width:56,height:56,"aria-hidden":"true"},e("circle",{className:"trk",cx:28,cy:28,r:26.5}),e("circle",{className:"val",cx:28,cy:28,r:26.5,strokeDasharray:"13 166.5"})),
          ttLogo(banco,44)),
        e("div",{className:"bk-tx"},e("div",{className:"bk-top"},e("span",{className:"bk-nm"},banco[0]),e("span",{className:"bk-am num"},eur(1820.6))),
          e("div",{className:"bk-mt"},e("span",{className:dos?"warn":"nw"},dos?bkCaduca(7):ya?t("mb_rel_now"):bkHace(Date.now()-72e5))),
          dos&&e("div",{className:"bk-act"},e("button",{type:"button",className:"bk-renew"},t("mb_renew"))))))));
}
function TtElige({si}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),
    e("div",{className:"sub-push-h"},e("h1",null,t("mb_connect")),e("button",{type:"button",className:"back"},"✕")),
    e("div",{className:"bk-grid"},TT_BANCOS.map(function(b,i){ return e("button",{type:"button",key:b[0],className:"bk-tile"+(si===i?" tt-si":""),"data-b":i},e("span",{className:"bk-tile-ic"},ttLogo(b,56)),e("span",{className:"bk-tile-lb"},b[0])); }),
      e("button",{type:"button",className:"bk-tile"},e("span",{className:"bk-tile-otro"},SRCH_ICO()),e("span",{className:"bk-tile-lb"},t("mb_other")))));
}
function TtPermiso({banco}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),e("div",{className:"tt-per"},ttLogo(banco,56),e("h1",null,banco[0]),e("p",null,t("tt_permiso")),
    e("button",{type:"button",className:"btn btn-primary tt-dar"},t("tt_dar"))));
}
function TtGastos(){
  const e=React.createElement, nada=function(){}, dia=function(d){ const x=new Date(); x.setDate(x.getDate()-d); return isoLocal(x); };
  const g=[[0,[["Súper","super",42.18],["Cañas","bares",12.6]]],[1,[["Abrigo","ropa",59.9],["Abono","transporte",21.8]]]];
  const nom={"Súper":t("tt_super"),"Cañas":t("tt_canas"),"Abrigo":t("tt_abrigo"),"Abono":t("tt_abono")};
  return e("div",{className:"tt-app tt-gastos"},e("h1",{className:"v4-title serif"},t("v4_gastos_title")),
    g.map(function(x){ return e("section",{key:x[0],className:"gx-dia"},
      e("div",{className:"gx-dia-h"},e("span",{className:"gx-dia-t"},t(x[0]?"g_yesterday":"g_today")),e("span",{className:"gx-dia-tot num"},eur(x[1].reduce(function(s,m){ return s+m[2]; },0)))),
      x[1].map(function(m){ return e(MovRow,{key:m[0],e:{id:"tt-"+m[0],merchant:nom[m[0]],amount:m[2],category:m[1],date:dia(x[0])},l:"",onOpen:nada}); })); }));
}
function ttPaginaHtml(){
  return '<section class="pag" data-p="Tut"><div class="barra-t"><button type="button" class="v" aria-label="'+t("v4_back")+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1 tabindex="-1">'+t("tt_tit")+'</h1></div>'
    +'<div class="portada"><p>'+t("tt_portada")+'</p><div class="ap"></div></div><div class="avan"><span></span><div><i></i></div></div><div class="grupos"></div></section>'
    +'<section class="pag" data-p="Bancos" aria-hidden="true"></section><section class="pag" data-p="Gastos" aria-hidden="true"><div class="tt-mov"></div></section>'
    +["elige","permiso"].map(function(c){ return '<div class="capa" data-c="'+c+'"><div class="velo"></div><div class="sube panel tt-hoja"></div></div>'; }).join("")
    +'<div class="capa" data-c="ficha"><div class="velo"></div><div class="sube panel fic" role="dialog" aria-modal="true"></div></div>'+ttCapas();
}
/* `d()` son las props al día; `avisa("guia"|"ficha"|"")` dice a React qué cierra Atrás. */
function ttTutoriales(S,d,avisa){
  const {raiz,$,$$,quieto,espera,ancho,alto,donde,ahora,confeti,corro,ella}=S, TUTS=ttLista(), cual=id=>TUTS.find(x=>x.id===id), pTut=$('[data-p="Tut"]'), F=$(".fic");
  const CASA={e:$(".ap"),a:112,x:0,y:8,lado:1,k:1};
  let hechos=new Set(), pag="Tut", capa, fichaDe="", tHoja=0, banco=TT_BANCOS[0], hoja=null, gx=0;
  try{ hechos=new Set((JSON.parse(localStorage.getItem(TT_HECHOS))||[]).filter(cual)); }catch(e){}
  const apunta=id=>{ hechos.add(id);try{ localStorage.setItem(TT_HECHOS,JSON.stringify([...hechos])); }catch(e){} };
  /* pantallas de prueba: React, con las clases y los trozos de la app */
  const raices=new Map(), pinta=(donde_,el)=>{ let r=raices.get(donde_);if(!r)raices.set(donde_,r=ReactDOM.createRoot(donde_,{identifierPrefix:"tt"+raices.size}));ReactDOM.flushSync(()=>r.render(el)); };
  const E=React.createElement, app=s=>document.querySelector(s);
  const bancos=(f,ya)=>pinta($('[data-p="Bancos"]'),E(TtBancos,{f,ya,banco}));
  const ir=p=>{ pag=p;$$(".pag").forEach(e=>e.classList.toggle("on",e.dataset.p===p));if(p==="Inicio"){ d().goTab(0);const n=app(".botnav");if(n)n.classList.remove("botnav-hidden");let e=circulo();for(;e&&e!==document.body;e=e.parentElement)if(e.scrollTop)e.scrollTop=0;window.scrollTo(0,0); }
    if(p==="Gastos"){ pinta($(".tt-mov"),E(TtGastos));barraDe(); } };
  const circulo=()=>[...document.querySelectorAll(".v4-avatar")].find(e=>{ const x=e.getBoundingClientRect();return x.width>0&&x.left>=0&&x.right<=innerWidth+1; });
  /* la barra de abajo, copiada tal cual y con Gastos encendido */
  const barraDe=()=>{ const p=$('[data-p="Gastos"]'),v=p.querySelector(".botnav"),n=app(".botnav:not(.tt .botnav)");if(v)v.remove();if(!n)return;const c=n.cloneNode(true),tabs=[...n.querySelectorAll(".botnav-tab")],i=tabs.findIndex(e=>e.dataset.tour==="gastos"),de=tabs.findIndex(e=>e.classList.contains("active"));
    c.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));c.classList.remove("botnav-hidden");c.querySelectorAll(".botnav-tab").forEach((e,k)=>{ e.classList.toggle("active",k===i);e.removeAttribute("aria-current"); });
    const ind=c.querySelector(".botnav-ind");if(ind&&i>=0&&de>=0)ind.style.translate=(donde_x(tabs[i])-donde_x(tabs[de]))+"px 0";p.append(c); };
  const donde_x=e=>e.getBoundingClientRect().left;
  /* La hoja de Apuntar es la de verdad, con datos inventados: `ensayo` la monta sin candado ni Atrás, y la guía nunca pulsa su botón. */
  const abreApuntar=v=>{ if(!v){ const h=hoja;hoja=null;if(h)setTimeout(()=>{ h.r.unmount();h.e.remove(); },0);return; }if(hoja)return;
    const e=document.createElement("div"),r=ReactDOM.createRoot(e,{identifierPrefix:"tta"}),nada=()=>{};e.className="tt-apuntar";document.body.append(e);hoja={e,r};van=0;
    const estado={_dataVer:6,onboarded:true,budget:700,monthStartNet:0,history:[],accounts:[{id:"tt1",ent:"Banco Faro",name:"Banco Faro",type:"cuenta",balance:1820.6,role:"diario"},{id:"tt2",ent:"efectivo",name:"Efectivo",type:"efectivo",balance:40}],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],goals:[],expenses:[],settings:{}};
    ReactDOM.flushSync(()=>r.render(E(ApuntarSheet,{open:true,ensayo:{banco:"Banco Faro"},state:estado,set:nada,onClose:nada,showToast:nada}))); };
  const abre=c=>{ if(c===capa)return;const a=capa;capa=c;if(a==="apuntar")abreApuntar(false);$$(".capa").forEach(e=>e.classList.toggle("on",e.dataset.c===c));
    if(c==="apuntar")abreApuntar(true);else if(c==="elige")pinta($('[data-c="elige"] .sube'),E(TtElige,{}));else if(c==="permiso")pinta($('[data-c="permiso"] .sube'),E(TtPermiso,{banco})); };
  /* lo que se rellena delante de ti: teclas y concepto de la hoja de verdad */
  const hs=s=>app(".v4-exp-sheet "+s), ejemplo=()=>[t("tt_cafe"),numPadDecSep()==="."?"1.5":"1,5"];
  const tecla=c=>{ const b=[...document.querySelectorAll(".v4-exp-sheet .v4-keys button")].find(e=>e.textContent.trim()===c);if(b)b.click(); };
  const escribe=x=>{ const i=hs(".v4-ficha-concept");if(!i)return;Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),"value").set.call(i,x);i.dispatchEvent(new Event("input",{bubbles:true})); };
  const lleno=()=>{ const i=hs(".v4-ficha-concept");return i?i.value:""; };
  // `van`: teclas ya puestas. Si se pasa de paso a medio escribir, se acaba lo que falta y no se empieza otra vez.
  let van=0;
  const golpe=()=>{ if(lleno()===ejemplo()[0])return;const[c,n]=ejemplo();while(van<n.length)tecla(n[van++]);escribe(c); };
  const despacio=async vale=>{ if(lleno())return;const[c,n]=ejemplo();if(quieto)return golpe();while(van<n.length){ await espera(230);if(!vale())return;tecla(n[van++]); }for(let i=1;i<=c.length;i++){ await espera(i===1?300:95);if(!vale())return;escribe(c.slice(0,i)); } };
  const elige=(e,s)=>{ const b=e.closest&&e.closest(s);if(!b)return false;b.click();ella.toque();return true; };
  const eligeBanco=i=>{ banco=TT_BANCOS[i];pinta($('[data-c="elige"] .sube'),E(TtElige,{si:i})); };
  const alDia=async()=>{ if(!g.ocupa())return;const id=g.id();ella.toque();const s=$(".bk-rf svg");if(!quieto){ s.animate([{transform:"none"},{transform:"rotate(360deg)"}],{duration:620,easing:"ease-in-out"});await espera(560); }if(id!==g.id()||!S.viva())return;bancos(1,true);await espera(quieto?200:340);if(id===g.id()&&S.viva())g.avanza(); };
  const g=ttGuia(S,{ir,abre,barra:()=>pag==="Gastos"?$('[data-p="Gastos"] .botnav'):pag==="Inicio"?app(".botnav"):null,acaba:(id,r)=>termina(id,r)});
  const dice=(id,i)=>()=>cual(id).s[i], di=k=>()=>t(k), nace=()=>{ if(!quieto)[...$$(".tt-gastos .v4-mov")].slice(0,2).forEach((e,i)=>e.animate([{opacity:0,transform:"translateY(-14px) scale(.96)"},{opacity:1,transform:"none"}],{duration:380,delay:300+i*260,fill:"backwards",easing:"cubic-bezier(.3,1.35,.5,1)"})); };
  const JUEGO={
  banco:{puntos:5,pasos:[
   {n:0,pag:"Inicio",tocalo:1,foco:circulo,m:7,r:40,t:di("tt_banco_0")},
   {n:1,pag:"Bancos",antes:()=>bancos(0),tocalo:1,foco:()=>$(".tt-con"),m:8,r:20,t:dice("banco",1)},
   {n:2,pag:"Bancos",capa:"elige",antes:()=>bancos(0),foco:()=>$('[data-c="elige"] .sube'),aro:()=>$(".bk-tile"),ar:20,am:3,como:"sobre",t:di("tt_banco_eliges"),toca:e=>{ const b=e.closest(".bk-tile");if(b&&b.dataset.b){ eligeBanco(+b.dataset.b);g.avanza(); }else g.late(); },va:()=>{ eligeBanco(0);g.avanza(); }},
   {n:2,pag:"Bancos",capa:"permiso",antes:()=>bancos(0),foco:()=>$('[data-c="permiso"] .sube'),aro:()=>$(".tt-dar"),ar:20,am:4,como:"sobre",solo:true,t:di("tt_banco_das"),toca:e=>e.closest(".tt-dar")?g.avanza():g.late()},
   {n:3,pag:"Bancos",antes:()=>bancos(1),tocalo:1,foco:()=>$(".bk-upd"),aro:()=>$(".bk-rf"),m:6,am:4,ar:30,t:dice("banco",3),va:alDia},
   {n:3,pag:"Gastos",antes:nace,foco:()=>[$(".tt-gastos .gx-dia-h"),...[...$$(".tt-gastos .v4-mov")].slice(0,2)],solo:true,t:di("tt_banco_entran")},
   {n:4,pag:"Bancos",antes:()=>bancos(2),foco:()=>$(".tt .bk-row")||$(".bk-row"),m:6,r:26,t:dice("banco",4)}]},
  gasto:{puntos:4,pasos:[
   {n:0,pag:"Inicio",tocalo:1,foco:()=>app(".botnav-fab"),m:8,r:40,como:"sobre",x:F=>F.x+F.w+g.talla()*.44,suelo:()=>donde(app(".botnav"))[1]+7,t:dice("gasto",0)},
   {n:1,pag:"Inicio",capa:"apuntar",foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-amount"),hs(".v4-ficha-concept")],como:"sobre",t:dice("gasto",1),tras:despacio},
   {n:2,pag:"Inicio",capa:"apuntar",antes:golpe,foco:()=>app(".v4-exp-sheet"),aro:()=>hs(".v4-ficha-pay"),como:"sobre",t:dice("gasto",2),toca:e=>elige(e,".v4-ficha-pay .v4-ficha-meta-pill")?g.avanza():g.late()},
   {n:3,pag:"Inicio",capa:"apuntar",antes:golpe,foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-cats"),hs(".v4-cta")],como:"sobre",t:dice("gasto",3),toca:e=>e.closest(".v4-cta")?g.avanza():elige(e,".v4-ficha-cats .v4-ficha-cat")||g.late()}]}};
  const dib=x=>`<span class="dib"><svg viewBox="0 0 160 98" aria-hidden="true">${TT_DIB[x.id]}</svg></span>`;
  $(".grupos").innerHTML=[...new Set(TUTS.map(x=>x.g))].map(q=>{ const l=TUTS.filter(x=>x.g===q);return`<h2 class="grupo">${q}</h2><div class="rej">${l.map((x,i)=>`<button type="button" class="tu${l.length%2&&i===l.length-1?" ancha":""}" data-tu="${x.id}" style="--k:var(--${x.k})">${dib(x)}<b>${x.n}</b><em>${tf("tt_pasos",{n:JUEGO[x.id]?JUEGO[x.id].puntos:x.s.length})}</em><span class="pil"></span><span class="hec">✓ ${t("tt_hecho")}</span></button>`).join("")}</div>`; }).join("");
  const refresca=()=>{ $$(".tu").forEach(e=>{ const v=hechos.has(e.dataset.tu);e.classList.toggle("hecho",v);e.querySelector(".pil").textContent=t(v?"tt_repetir":"tt_empezar");e.querySelector(".hec").toggleAttribute("hidden",!v); });const n=hechos.size;$(".avan span").textContent=tf("tt_avance",{n,m:TUTS.length});$(".avan i").style.transform=`scaleX(${n/TUTS.length})`; };
  const tarjeta=id=>$(`[data-tu="${id}"]`);
  /* vuelves a la sección con su tarjeta a la vista */
  const aLaVista=id=>{ const e=tarjeta(id),y0=donde(e)[1]+pTut.scrollTop;pTut.scrollTop=y0+e.offsetHeight+20>alto()?y0-alto()*.42:0; };
  /* a su sitio; si ha quedado fuera de la vista, ya está allí sentada: nunca cruza la pantalla corriendo */
  const aCasa=async o=>{ ella.baja(120);const y=donde(CASA.e)[1];if(y<0){ ella.pon(CASA);return true; }return ella.ve(CASA,o); };
  /* celebrar al volver: corto, y distinto en cada uno */
  const fiesta={banco:()=>{ corro(["💳","🏦","💶"]);ella.voltereta(); },gasto:()=>{ corro(["☕","🛒","🚌"]);ella.saltitos(); }};
  const premia=async(id,entra)=>{ const nuevo=!hechos.has(id),e=tarjeta(id),k=++gx;refresca();aLaVista(id);const llega=await aCasa({alto:entra?44:30});if(!S.viva())return;apunta(id);if(k!==gx||g.activo())return;refresca();if(!llega||pag!=="Tut")return;
    if(!quieto)e.animate([{transform:"none"},{transform:"scale(1.045)",offset:.4},{transform:"none"}],{duration:480,easing:"ease-in-out"});if(entra&&fiesta[id])fiesta[id]();else ella.colazo();if(nuevo&&hechos.size===TUTS.length)confeti();
    if(entra&&id==="gasto")d().showToast(t("tt_gasto_fin")); };
  /* una capa puesta: lo de debajo no se lee ni se tabula */
  const modo=m=>{ avisa(m);document.documentElement.classList.toggle("tt-guia",m==="guia");pTut.inert=!!m; };
  const empieza=(id,q)=>{ gx++;modo("guia");abre(undefined);ella.para();g.empieza(id,JUEGO[id],q); };
  const termina=(id,r)=>{ modo("");ir("Tut");if(r.hecho)return premia(id,true);refresca();aLaVista(id);ficha(id); };
  /* dos toques seguidos no abren ni cierran lo que hay debajo */
  const doble=()=>performance.now()-tHoja<350;
  /* la hoja de cada uno: ella se sienta en el borde y mira los pasos. Cada paso se toca */
  const ficha=id=>{ const x=cual(id),j=!!JUEGO[id];gx++;fichaDe=id;tHoja=performance.now();F.setAttribute("aria-label",x.n);
    F.innerHTML=`<i class="asa"></i><div style="--k:var(--${x.k})">${dib(x)}</div><h1 tabindex="-1">${x.n}</h1><p class="q">${x.q}</p>${j?`<p class="tq">${t("tt_toca")}</p>`:""}<ol>${x.s.map((s,i)=>j?`<li class="to"><button type="button" data-paso="${i}"><i>${i+1}</i><span>${s}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></li>`:`<li><i>${i+1}</i><span>${s}</span></li>`).join("")}</ol><div class="pie"><button type="button" class="btn pri" data-ver>${j?t(hechos.has(id)?"tt_otra":"tt_ver"):t("tt_c_vale")}</button>${j?`<button type="button" class="btn nada" data-no>${t("tt_cerrar")}</button>`:""}</div>`;
    modo("ficha");abre("ficha");const b=F.querySelector(".dib"),s=F.scrollHeight-F.clientHeight;if(s>0&&s<=44)b.style.height=Math.max(48,b.offsetHeight-s)+"px";F.scrollTop=0;F.querySelector("h1").focus({preventScroll:true});
    const y=alto()-F.offsetHeight,a=Math.min(98,Math.floor(y/1.075));ella.baja();ella.ve({a,x:ancho()-26-a,y:y+4-.93*a,lado:1},{alto:36}).then(v=>{ if(v&&S.viva()&&capa==="ficha"){ ella.mira(ancho()*.3,y+190);ella.menea(); } }); };
  /* q: "ver" (el botón verde), el número de un paso, o nada para cerrar */
  const cierraFicha=q=>{ if(doble())return;tHoja=performance.now();const id=fichaDe,j=JUEGO[id];if(j&&q==="ver")return empieza(id);if(j&&q!==undefined)return empieza(id,{suelto:true,desde:j.pasos.findIndex(p=>p.n===q)});
    modo("");abre(undefined);const e=tarjeta(id);if(e)e.focus({preventScroll:true});return q?premia(id):aCasa({alto:30}); };
  raiz.addEventListener("click",ev=>{ const b=ev.target.closest("button,.velo");if(!b||g.activo())return;
    if(b.closest('[data-c="ficha"]')){ if(b.dataset.paso)cierraFicha(+b.dataset.paso);else if(b.hasAttribute("data-ver"))cierraFicha("ver");else cierraFicha();return; }
    if(b.dataset.tu){ if(doble())return;tHoja=performance.now();return hechos.has(b.dataset.tu)||!JUEGO[b.dataset.tu]?(tHoja=0,ficha(b.dataset.tu)):empieza(b.dataset.tu); }
    if(b.closest(".barra-t"))d().onClose(); });
  const tecl=ev=>{ if(g.activo()||ev.isComposing)return;if(ev.key==="Escape"){ ev.preventDefault();ev.stopPropagation();capa==="ficha"?cierraFicha():d().onClose(); }else if(ev.key==="Tab")mcTabTrap(ev,capa==="ficha"?F:pTut); };
  document.addEventListener("keydown",tecl,true);
  ir("Tut");refresca();ella.pon(CASA);$(".barra-t h1").focus({preventScroll:true});ella.menea();
  return { atras(){ if(g.activo())g.termina({salta:true});else if(capa==="ficha")cierraFicha(); },
    fin(){ g.fin();document.removeEventListener("keydown",tecl,true);document.documentElement.classList.remove("tt-guia");abreApuntar(false);const l=[...raices.values()];setTimeout(()=>l.forEach(r=>r.unmount()),0); } };
}
function TutorialesHoja(props){
  const raiz=useRef(null), vivo=useRef(null), datos=useRef(null);
  const [clave,setClave]=useState("");
  datos.current=props;
  useEffect(function(){
    ttEstilo();
    raiz.current.innerHTML=ttPaginaHtml();
    const S=ttEscena(raiz.current), h=ttTutoriales(S,function(){ return datos.current; },setClave);
    vivo.current=h;
    return function(){ h.fin(); S.fin(); };
  },[]);
  useBackClose(true,function(){ datos.current.onClose(); });
  useBackClose(!!clave,function(){ vivo.current.atras(); },clave);
  return ReactDOM.createPortal(React.createElement("div",{className:"tt tt-tut",ref:raiz,role:"dialog","aria-modal":"true","aria-label":t("tt_tit")}),document.body);
}
