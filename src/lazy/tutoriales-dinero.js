/* Tutoriales de «Tu dinero»: las inversiones y preguntarle a la ardilla. Va dentro de `tutoriales.js` (scripts/build-app.mjs).
   «Tus inversiones» de verdad coge el candado y el Atrás y lee precios de la red: aquí se pinta con sus mismas clases y textos, y datos inventados.
   El chat, igual: de `chat.js` solo se usa el estilo. Montado, contestaría con los movimientos de quien mira. */
const ttCasa=()=>TT_BANCOS[2];
function ttOro(){ return t("met_xau").replace(/ \(.*/,""); }
/* Quita el signo que llevan dibujado los botones: en una frase estorba. */
function ttSin(k){ return t(k).replace(/^[^\p{L}]+/u,""); }
const ttMas=function(n){ return React.createElement("div",{style:{fontSize:11,fontWeight:750,color:"var(--mint)"}},"+"+eur0(n)); };
/* Fila del bróker: la misma en Cartera y en su pantalla. */
function ttBroker(v,p,n,abierto){
  const e=React.createElement;
  return e("button",{type:"button",className:"v4-mov",style:abierto===undefined?null:{margin:0,border:0,background:"transparent"}},
    e("div",{className:"tile",style:{background:"transparent",border:"none",padding:0}},ttLogo(ttCasa(),44)),
    e("div",{className:"nm"},e("div",null,ttCasa()[0]),e("div",{className:"meta"},n===1?t("v4_inv_position"):tf("iv_positions",{n:n}))),
    e("div",{style:{textAlign:"right",flex:"0 0 auto"}},e("div",{className:"am num"},eur0(v)),ttMas(v-p)),e(I.chev,{className:"chev"+(abierto?" open":"")}));
}
function TtCartera(){
  const e=React.createElement, l=[["d_liquid","mint",1820],["d_invest","blue",2400]];
  return e("div",{className:"tt-app tt-gastos tt-mes"},e("h1",{className:"v4-title serif"},t("v4_cartera_title")),
    e("div",{className:"v4-card v4-card-hero"},e("div",{className:"v4-micro"},t("d_networth")),e("div",{className:"serif num cartera-hero-amt"},eur0(4220)),
      e("div",{className:"v4-stackbar",style:{marginTop:16}},l.map(function(x){ return e("i",{key:x[0],style:{flex:x[2],background:"var(--"+x[1]+")"}}); })),
      e("div",{className:"v4-legend v4-legend-lineas"},l.map(function(x){ return e("button",{key:x[0],type:"button",className:"v4-legend-btn"},e("b",{style:{background:"var(--"+x[1]+")"}}),e("span",{className:"v4-legend-nom"},t(x[0]))," ",eur0(x[2])); }))),
    e("div",{className:"tt-carinv"},e("div",{className:"v4-sec-h v4-section-h"},e("span",null,t("v4_inversiones")),e("button",{type:"button",className:"link"},t("v4_all"))),
      e("div",{className:"v4-card-list"},ttBroker(2400,2200,1))));
}
/* `a`: sin alta, o cuántos datos lleva puestos. `oro`: ya guardada. `f`: 0 de hace un rato, 1 leyendo precios, 2 al día. */
function TtInver({a,oro,f}){
  const e=React.createElement, fondo=f===2?2431:2400, v=fondo+(oro?1060:0), p=2200+(oro?1000:0), hora=new Date(Date.now()-(f===2?0:108e5)).toLocaleTimeString(loc(),{hour:"2-digit",minute:"2-digit"});
  const campo=function(k,x,sel){ return e("label",{className:"v4-field-label"},t(k),sel?e("select",{className:"af-in"},e("option",null,x)):e("input",{className:"af-in",value:x,readOnly:true})); };
  const fila=function(n,v_,p_,tipo){ return e("div",{className:"row"+(tipo?" tt-oro":"")},e("div",{className:"rl"},e(LogoInv,{nombre:n,kind:tipo||"fondo",size:38}),e("div",null,e("div",{className:"rname"},n),tipo&&e("div",{className:"rsub"},t("iv_manual")))),
    e("div",{className:"rval num"},eur(v_),e("div",{className:"rvsub"},"+"+eur0(v_-p_)))); };
  return e("div",{className:"settings-push v4-investments-push open tt-app tt-inv"},e("div",{className:"settings-push-h"},e("button",{type:"button",className:"back"},"‹"),e("h1",null,t("iv_title"))),
    e("div",{className:"v4-investments-full"},
      e("section",{className:"v4-card v4-card-hero",style:{padding:20}},e("div",{className:"v4-micro"},t("iv_now")),
        e("div",{className:"serif num",style:{fontSize:"clamp(30px,10.5vw,40px)",fontWeight:550,letterSpacing:"-1px",lineHeight:1.05,marginTop:6,whiteSpace:"nowrap"}},eur(v)),
        e("div",{className:"curtoggle",style:{marginTop:12}},["€","$","£"].map(function(c,i){ return e("button",{key:c,type:"button",className:"curbtn"+(i?"":" on")},c); })),
        e("div",{className:"v4-stackbar",style:{marginTop:16}},e("i",{style:{flex:p,background:"var(--cream)"}}),e("i",{style:{flex:v-p,background:"var(--mint)"}})),
        e("div",{className:"v4-legend"},e("span",null,e("b",{style:{background:"var(--cream)"}}),tf("iv_put",{amount:eur(p)})),e("span",null,e("b",{style:{background:"var(--mint)"}}),tf("iv_gained",{amount:eur(v-p)}))),
        e("div",{style:{fontSize:13,fontWeight:750,color:"var(--mint)",marginTop:10}},tf("iv_percent",{pct:"+"+((v/p-1)*100).toFixed(2),upd:tf("iv_updated",{time:hora})}))),
      e("div",{className:"v4-sec-h tt-donde",style:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginTop:22}},e("span",null,t("iv_where")),e("button",{type:"button",className:"v4-link-mini"},t(f===1?"iv_refreshing":"iv_refresh"))),
      a!=null&&e("section",{className:"v4-card tt-alta",style:{padding:16}},e("div",{className:"v4-sec-h",style:{marginBottom:12}},t("iv_add_manual")),campo("iv_broker",ttCasa()[0],true),campo("iv_name",a>0?ttOro():""),
        e("div",{className:"tt-cuanto",style:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:8}},campo("iv_value_field",a>1?"1060":""),campo("iv_cost_field",a>2?"1000":"")),
        e("div",{className:"curtoggle",style:{marginTop:12}},["€","$"].map(function(c,i){ return e("button",{key:c,type:"button",className:"curbtn"+(i?"":" on")},c); })),
        e("div",{style:{display:"flex",gap:8,marginTop:14}},["inv_save","inv_cancel"].map(function(k,i){ return e("button",{key:k,type:"button",className:"btn "+(i?"btn-ghost":"btn-primary"),style:{minHeight:44,flex:1}},t(k)); }))),
      e("div",{className:"v4-card",style:{padding:0,overflow:"hidden",borderColor:"var(--mint-deep)"}},ttBroker(v,p,oro?2:1,true),e("div",{className:"v4-inv-drop",style:{padding:"0 14px 14px"}},fila(t("type_fondo"),fondo,2200),oro&&fila(ttOro(),1060,1000,"metal"))),
      a==null&&e("button",{type:"button",className:"v4-card tt-mas",style:{width:"100%",minHeight:52,borderStyle:"dashed",background:"transparent",color:"var(--mint)",fontWeight:800}},t("iv_add"))));
}
/* El chat. `q`: lo escrito en la caja. `f`: 0 sin preguntar, 1 pensando, 2 contestado. */
const TT_LIMITE=900, TT_QUEDA=360, TT_DIAS=12;
function TtChat({q,f}){
  const e=React.createElement, dia=e("b",null,eur0(TT_QUEDA/TT_DIAS)), si=t("ch_l_si").split("{x}"), p=eurParts(TT_QUEDA);
  const chips=(f?["ch_q_dinero","ch_q_semana"]:["ch_q_dinero","ch_q_llego","ch_q_semana"]).map(function(k){ return e("button",{key:k,type:"button",className:"ch-chip"},t(k)); });
  return e("div",{className:"v4-sheet aely-help-sheet ch-hoja"},e("div",{className:"v4-sheet-handle"}),
    e("div",{className:"aely-help-sheet-h"},e("div",{className:"ch-tit"},e("h1",{className:"serif"},t("help_title")),e("p",{className:"ch-estado"},t(f===1?"ch_mirando":"ch_miro"))),e("button",{type:"button",className:"aely-help-x"},"✕")),
    e("div",{className:"aely-help-body v4-sheet-body ch-log"+(f?"":" ch-vacia")},
      f?e("div",{className:"ch-dice"},t("ch_que")):e("div",{className:"aely-help-intro ch-bienv"},e("span",null,t("v4_hola_anon")),e("b",{className:"serif"},t("ch_que"))),
      f>0&&e("div",{className:"ch-yo ch-entra"},t("ch_q_llego")),
      f===1&&e("div",{className:"ch-puntos ch-entra"},e("i"),e("i"),e("i")),
      f===2&&e("div",{className:"ch-resp ch-entra"},e("div",{className:"ch-dice"},si[0],dia,si[1]+" "+tf("ch_l_dias",{n:TT_DIAS})),
        e("div",{className:"ch-tarj"},e("div",{className:"ch-th"},e("b",null,t("ch_l_titulo")),e("span",null,t("ch_hoy"))),
          e("div",{className:"ch-cifra"},p.ent,e("span",null,p.sep+p.dec+" "+p.sym)),e("div",{className:"ch-nota"},tf("ch_l_limite",{x:eur0(TT_LIMITE)})))),
      f!==1&&e("div",{className:"aely-help-topics"},chips,e("button",{type:"button",className:"ch-chip ch-mas"},t("ch_mas")))),
    e("div",{className:"aely-help-composer"},e("textarea",{className:"v4-bills-search aely-help-q",rows:1,readOnly:true,value:q||"",placeholder:t("ch_escribe")}),e("button",{type:"button",className:"btn btn-primary aely-help-send"},t("help_send"))));
}
/* Como `ttPlan`: sus páginas y sus pasos sobre la escena de los tutoriales. */
function ttDinero(S,o){
  const {$,quieto,espera,alto,ella}=S, E=React.createElement, di=o.di, dice=o.dice, g=()=>o.g(), pag=p=>$('[data-p="'+p+'"] .tt-car'), en=s=>pag("Inver").querySelector(s);
  let v={};
  /* Debajo de lo señalado caben ella y su bocadillo; lo que ya cabe no se mueve. */
  const sube=(p,s)=>{ const q=pag(p),e=q.querySelector(s);q.scrollTop+=Math.max(0,e.getBoundingClientRect().bottom-(alto()-1.075*g().talla()-150)); };
  const inver=(x,s)=>{ v=x;o.pinta(pag("Inver"),E(TtInver,x));pag("Inver").scrollTop=0;if(s)sube("Inver",s); };
  const pon=x=>{ v=Object.assign({},v,x);o.pinta(pag("Inver"),E(TtInver,v)); };
  const rellena=async vale=>{ for(let a=v.a+1;a<=3;a++){ if(!quieto){ await espera(420);if(!vale())return; }pon({a}); } };
  /* «Actualizar inversiones»: lee, cambia la cifra y se deja ver antes de acabar */
  const alDia=async()=>{ if(!g().ocupa()||v.f)return;const id=g().id(),vale=()=>id===g().id()&&S.viva();ella.toque();pon({f:1});await espera(quieto?200:900);if(!vale())return;pon({f:2});g().marca(en(".v4-card-hero"),5,26);await espera(quieto?1200:1500);if(vale())g().avanza(); };
  /* El chat: `hasta`, lo que tiene que quedar a la vista justo encima de la caja de escribir. */
  let c={q:"",f:0};
  const hoja=()=>$('[data-c="chat"] .sube'), ch=s=>hoja().querySelector(s), izq=()=>24+g().talla()*.5;
  const charla=(x,hasta)=>{ c=x;o.pinta(hoja(),E(TtChat,c));const l=ch(".ch-log"),e=hasta&&ch(hasta);l.scrollTop=0;if(e)l.scrollTop=Math.max(0,e.getBoundingClientRect().bottom+12-l.getBoundingClientRect().bottom); };
  const teclea=async vale=>{ const x=t("ch_q_llego");while(!quieto&&c.q.length<x.length){ await espera(c.q?42:300);if(!vale()||c.f)return;charla({q:x.slice(0,c.q.length+1),f:0}); }if(!c.f){ charla({q:x,f:0});g().marca(ch(".aely-help-send"),4,18); } };
  /* Si aún se estaba escribiendo, se acaba de escribir y se manda. */
  const manda=async()=>{ if(!g().ocupa())return;const id=g().id(),vale=()=>id===g().id()&&S.viva();ella.toque();charla({q:t("ch_q_llego"),f:0});await espera(quieto?120:200);if(!vale())return;charla({q:"",f:1});await espera(quieto?600:1300);if(vale())g().avanza(); };
  const juego={pregunta:{puntos:4,trae:()=>trozoCarga("chat.js","ChatArdilla"),pasos:[
   {n:0,pag:"Inicio",tocalo:1,foco:o.ardilla,m:7,r:40,t:dice("pregunta",0)},
   {n:1,pag:"Inicio",capa:"chat",antes:()=>charla({q:"",f:0}),foco:()=>ch(".aely-help-composer"),aro:()=>ch(".aely-help-q"),m:0,am:4,ar:18,como:"sobre",t:dice("pregunta",1),tras:teclea,toca:e=>e.closest(".aely-help-composer")?manda():g().late(),va:manda},
   {n:2,pag:"Inicio",capa:"chat",antes:()=>charla({q:"",f:2},".ch-resp"),foco:()=>ch(".ch-resp"),aro:()=>ch(".ch-tarj"),am:3,ar:26,como:"sobre",x:izq,t:dice("pregunta",2)},
   {n:3,pag:"Inicio",capa:"chat",antes:()=>charla({q:"",f:2},".ch-mas"),foco:()=>ch(".ch-mas"),am:4,ar:18,como:"sobre",x:izq,aro:()=>ch(".ch-mas"),t:dice("pregunta",3),toca:e=>e.closest(".ch-mas")?g().avanza():g().late(),va:()=>g().avanza()}]},
   inver:{puntos:4,pasos:[
   {n:0,pag:"Cartera",tocalo:1,antes:()=>sube("Cartera",".tt-carinv"),foco:()=>pag("Cartera").querySelector(".tt-carinv"),m:7,r:22,t:dice("inver",0)},
   {n:1,pag:"Inver",tocalo:1,antes:()=>inver({f:0},".tt-mas"),foco:()=>en(".tt-mas"),m:6,r:24,t:()=>tf("tt_toca_x",{x:ttSin("iv_add")})},
   {n:2,pag:"Inver",antes:()=>inver({f:0,a:0},".tt-alta"),foco:()=>en(".tt-alta"),aro:()=>en(".tt-cuanto"),m:6,r:26,am:6,t:dice("inver",2),tras:rellena},
   {n:2,pag:"Inver",antes:()=>inver({f:0,oro:1},".tt-oro"),foco:()=>en(".tt-oro"),m:6,r:18,solo:true,t:()=>tf("tt_inv_ya",{x:eur0(60)})},
   {n:3,pag:"Inver",antes:()=>inver({f:0,oro:1},".tt-donde"),tocalo:1,foco:()=>[en(".v4-card-hero"),en(".tt-donde")],aro:()=>en(".tt-donde .v4-link-mini"),m:6,r:28,am:6,ar:16,t:dice("inver",3),va:alDia}]}};
  return {juego,entra:p=>{ if(p==="Cartera"){ o.pinta(pag(p),E(TtCartera));pag(p).scrollTop=0;o.barraDe(p,"cartera"); } }};
}
