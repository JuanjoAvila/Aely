/* ============================================================
   ICONOS
   ============================================================ */
/* EL TRAZO DE LA ARDILLA SE LEE DE LA PANTALLA DE CARGA (`#mc-load`, shell.html), que es el único
   sitio donde está escrito: con copias, el 11/9 acabó habiendo dos logos distintos.
   ⚠ Se lee AQUÍ, al cargar el fichero, y no al pintar: cuando la app ya se ve, ese nodo se ha
   borrado. El `catch` es para los tests, que cargan este módulo sin documento. */
const ARDILLA=(function(){
  try{
    const p=document.querySelector("#mc-load path");
    return {caja:p.parentNode.getAttribute("viewBox"),d:p.getAttribute("d")};
  }catch(e){ return {caja:"0 0 1 1",d:""}; }
})();
const I = {
  // v4 nav: casa / lista / calendario / tendencia (stroke 2.1, ~22 px)
  home:(p)=>React.createElement("svg",Object.assign({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"2.1",width:22,height:22},p),React.createElement("path",{d:"M3 10.5L12 3l9 7.5"}),React.createElement("path",{d:"M5 10v10h14V10"}),React.createElement("path",{d:"M10 20v-6h4v6"})),
  calendar:(p)=>React.createElement("svg",Object.assign({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"2.1",width:22,height:22},p),React.createElement("rect",{x:3,y:5,width:18,height:16,rx:2}),React.createElement("path",{d:"M3 10h18M8 3v4M16 3v4"})),
  expense:(p)=>React.createElement("svg",Object.assign({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"2.1",width:22,height:22},p),React.createElement("path",{d:"M3 7h18M3 12h18M3 17h12"})),
  invest:(p)=>React.createElement("svg",Object.assign({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"2.1",width:22,height:22},p),React.createElement("path",{d:"M3 17l6-6 4 4 7-8M21 7v6M21 7h-6"})),
  sync:(p)=>React.createElement("svg",Object.assign({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"2.2"},p),React.createElement("path",{d:"M21 12a9 9 0 1 1-2.6-6.4M21 4v4h-4"})),
  plus:(p)=>React.createElement("svg",Object.assign({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"2.4"},p),React.createElement("path",{d:"M12 5v14M5 12h14"})),
  chev:(p)=>React.createElement("svg",Object.assign({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"2.4",width:"18",height:"18"},p),React.createElement("path",{d:"M6 9l6 6 6-6"})),
  // La ardilla de Fuvy, a un color (`currentColor`). El dibujo no está aquí: ver `ARDILLA`.
  logo:(p)=>React.createElement("svg",Object.assign({viewBox:ARDILLA.caja,fill:"currentColor","aria-hidden":"true"},p),React.createElement("path",{d:ARDILLA.d})),
};

/* ============================================================
   COMPONENTES REUTILIZABLES
   ============================================================ */
/* LOGOS DE BANCO — el PNG OFICIAL recortado, no un dibujo (2026-09-11).
   Se intentaron dibujar CUATRO veces (iniciales, formas a ojo, trazos de una captura del
   launcher, y otra ronda) y su veredicto siempre fue el mismo: «no son los logos», «parecen
   logos de aliexpress». Y tenía razón: con `<text>` de la fuente del sistema y curvas a mano
   sale una imitación, nunca el logotipo. Ahora se recorta el isotipo del original de Enable
   Banking — la misma fuente por la que la app conecta con sus bancos y que ya se enseña en el
   selector. Los genera `scripts/logos-bancos.mjs` en `public/logos/`; van FUERA del bundle
   porque el gzip está al 99 % (326/330 KB).
   Si el PNG no carga (primer arranque sin red, banco nuevo), cae al monograma de siempre. */
const BANCOS_CON_LOGO={sabadell:1,revolut:1,trade_republic:1,myinvestor:1,caixabank:1};
/* EL EFECTIVO NO ES UN BANCO, así que no hay PNG oficial que recortar: se dibuja, igual que el
   lingote del oro. Suyo, 11/9: «ponerle un logo de un billete o algo que se te ocurra, porque lo
   del euro con la cartilla marrón bastante cutre, algo como lo que hiciste para el oro que molo
   muchísimo». Mismo criterio que allí: geometría plana y dos degradados, que a 38 px es lo único
   que se lee. Un billete con su moneda delante — distinto de un vistazo de cualquier logo de
   banco, que es de lo que se trata. */
const ENTS_DIBUJADAS={efectivo:"efectivo.svg"};
/* Iniciales de un banco sin entidad propia («Banco Cetelem» → «BC», «Abanca» → «AB»): antes todos
   los de «Otro banco» llevaban «··» (menores de la pasada 4 de bancos). */
function monoDeNombre(name){
  const w=String(name||"").replace(/[^A-Za-zÀ-ÿ0-9 ]+/g," ").trim().split(/\s+/).filter(Boolean);
  if(!w.length) return "··";
  return (w.length>1?w[0][0]+w[1][0]:w[0].slice(0,2)).toUpperCase();
}
function Mono({ent, size, logo, name}){
  const e0=entOf(ent); size=size||40;
  const e=(!ENT[String(ent||"")]&&name)?Object.assign({},e0,{mono:monoDeNombre(name),label:name}):e0;
  const id=String(ent||"");
  const [roto,setRoto]=React.useState(false);
  /* `logo:false` = el monograma de colores de siempre.
     LA REGLA, que me costó dos rondas (11/9): **si la fila es un BANCO, el logo del banco; si es
     una EMPRESA, `LogoInv`**. La primera vez puse el logo a todo y las posiciones de un bróker
     salían todas con el mismo icono de banco («te cargaste los iconos de las inversiones de las
     empresas»); al arreglarlo me pasé de frenada y lo apagué también en las filas que agrupan POR
     BRÓKER, que sí son bancos — y lo cazó: «no puede ser que salgan bien los logos de las cuentas,
     que salgan los de las empresas, pero no los bancos donde están las inversiones».
     Hoy `logo:false` no lo usa nadie; se deja porque una fila puede no ser ninguna de las dos.
     Va DESPUÉS del useState a propósito: un hook no puede quedarse detrás de un return. */
  if(logo===false) return React.createElement("div",{className:"mono",style:{width:size,height:size,background:e.color+"22",color:e.color,borderColor:e.color+"44"}}, e.mono);
  if((BANCOS_CON_LOGO[id]||ENTS_DIBUJADAS[id]) && !roto){
    const dib=ENTS_DIBUJADAS[id];
    /* El dibujado se enseña más pequeño dentro del cuadro (0,66), como los de Inversiones: un
       PNG recortado ya trae su propio aire y un SVG dibujado no, así que a tamaño completo se
       veía gigante. Ese 0,66 está medido, no puesto a ojo ([[logos-bancos-recortar-no-dibujar]]). */
    const lado=dib?Math.round(size*0.66):size;
    return React.createElement("div",{className:"mono mono-logo",title:e.label,"aria-label":e.label,
      style:{width:size,height:size,background:"#fff",display:"grid",placeItems:"center",
        borderRadius:Math.round(size*0.275),flex:"0 0 auto",border:"1px solid transparent",overflow:"hidden"}},
      React.createElement("img",{src:"logos/"+(dib||(id+".png")),alt:"",width:lado,height:lado,loading:"lazy",
        decoding:"async",onError:function(){ setRoto(true); },
        style:{width:lado,height:lado,objectFit:"contain",display:"block"}}));
  }
  return React.createElement("div",{className:"mono",style:{width:size,height:size,background:entTint(e.color,13),color:e.ink||e.color,borderColor:entTint(e.color,27)}}, e.mono);
}
/* Fondo y borde translúcidos del color de una entidad. Con un hex se le pega el alfa como siempre
   («22» ≈ 13 %, «44» ≈ 27 %); con una variable CSS (IBKR va en `var(--blue)`, que cambia con el
   tema) no se puede pegar nada, así que se mezcla con transparente. */
function entTint(c, pct){
  return /^(var|color-mix)\(/.test(String(c))?"color-mix(in srgb, "+c+" "+pct+"%, transparent)":c+(pct<20?"22":"44");
}

/* Una sola palabra = un ticker («TSM», «MU»): se enseña ENTERO, que es como lo llama el bróker.
   Con la primera letra de cada palabra salían «T» y «M», que no dicen nada. */
function inicialesDe(nombre, max){
  const trozos=String(nombre||"").replace(/[^\p{L}\p{N} ]+/gu," ").trim().split(/\s+/).filter(Boolean);
  return (trozos.length===1
    ? trozos[0].slice(0,max)
    : trozos.slice(0,2).map(function(w){ return w[0]; }).join("")).toUpperCase() || "··";
}
/* LOGO DE UNA INVERSIÓN — la EMPRESA, no el banco que la custodia (2026-09-11).
   Pidió ver NVIDIA, Alphabet, Broadcom, Meta… con su logo, como los ve en Revolut y en Trade
   Republic. Eligió la opción C: los que se puedan, guardados en la app; el resto con su
   monograma y el color de la marca — un monograma correcto es mejor que un logo equivocado.
   Quién es quién lo decide `marcaDeInversion` (00-core.js), que es la ÚNICA copia de esa regla:
   `scripts/logos-inversiones.mjs` la carga de ahí para generar los SVG y para su guardián.
   Si el SVG no carga, cae al monograma de siempre. */
function LogoInv({nombre, ent, size, kind}){
  size=size||38;
  /* El hook va SIEMPRE y ANTES de cualquier return: no puede quedarse detrás de una condición. */
  const [roto,setRoto]=React.useState(false);
  const slug=(typeof marcaDeInversion==="function") ? marcaDeInversion(nombre, kind) : null;
  if(slug && !roto){
    return React.createElement("div",{className:"mono mono-logo",title:nombre||"","aria-label":nombre||"",
      style:{width:size,height:size,background:"#fff",display:"grid",placeItems:"center",
        borderRadius:Math.round(size*0.275),flex:"0 0 auto",border:"1px solid transparent",overflow:"hidden"}},
      React.createElement("img",{src:"logos/inv/"+slug+".svg",alt:"",width:size,height:size,
        loading:"lazy",decoding:"async",onError:function(){ setRoto(true); },
        style:{width:Math.round(size*0.62),height:Math.round(size*0.62),objectFit:"contain",display:"block"}}));
  }
  /* Sin icono: las iniciales DEL ACTIVO, no la insignia del bróker. Antes caía a `Mono`, así que
     TSM, MU, el oro y los dos fondos salían TODOS como «Rv», «TR» o «MI» — cinco filas distintas
     con la misma marca del custodio, que es justo lo que él llamó cutre (11/9). La fila es un
     activo: enseña lo que ES, no dónde está guardado. */
  const ini=inicialesDe(nombre,4);
  return React.createElement("div",{className:"mono",title:nombre||"","aria-label":nombre||"",
    style:{width:size,height:size,borderRadius:Math.round(size*0.275),flex:"0 0 auto",
      display:"grid",placeItems:"center",background:"var(--sur2)",color:"var(--muted)",
      border:"1px solid var(--line-soft)",fontWeight:800,
      fontSize:Math.max(10,Math.round(size*0.32)),letterSpacing:"-0.02em"}}, ini);
}
/* EL ICONO DE UN COBRO POR SU NOMBRE (orden 173, 24/12/2026): el logo si la marca es segura; si no, el icono de lo que es; y en
   «Otros», sus iniciales. La tabla y los trazos van aparte (src/lazy/marcas.js), en reposo: hasta que llegan, y sin ellos, el
   icono de la categoría. Suscripciones, y luego Gastos y Recibos, llaman a esto y a nada más. */
let _marcas=null;
function marcasCarga(){ return _marcas=_marcas||trozoCarga("marcas.js","mcMarcaDe").catch(function(){ _marcas=null; }); }
// Quien pinta iconos la llama una vez: pide la tabla y repinta cuando llega, aunque sea al volver la red.
function useMarcas(){ return useTrozo("marcas.js","mcMarcaDe",true)[0]==="ok"; }
function iconoDe(nombre, cat){
  const m=window.mcMarcaDe?mcMarcaDe(nombre,cat):{}, c=catOf(cat);
  return {marca:m.marca,icon:m.icon||c.icon,color:m.color||c.color,ini:!m.marca&&!m.icon&&c.id==="otros"?inicialesDe(nombre,2):""};
}
function IconoDe({nombre, cat, size}){
  const x=iconoDe(nombre,cat), liso=x.marca||x.ini;
  return React.createElement("span",{className:"ico-de","data-marca":x.marca||undefined,"data-ico":x.marca?"logo":x.ini?"ini":"cat","aria-hidden":true,
    style:{width:size,height:size,borderRadius:size*0.275,display:"grid",placeItems:"center",flex:"none",lineHeight:1,color:liso&&"var(--muted)",fontWeight:800,fontSize:size*(x.ini?0.36:0.58),
      background:x.marca?"#fff":x.ini?"var(--surface-2)":x.color+"22",boxShadow:liso&&"inset 0 0 0 1px var(--line)"}},
    x.marca?mcMarcaSvg(x.marca,size*0.64):x.ini||x.icon);
}
/* Ayuda contextual: un «?» discreto que explica la tarjeta en cristiano (para no-técnicos). */
function HelpTip({text}){
  const [open,setOpen]=useState(false);
  // El overlay va en un PORTAL a <body>: dentro del track de páginas hay un transform
  // permanente (translateX) que convierte al track en el contenedor de position:fixed,
  // así que sin portal la tarjeta de ayuda aparecía encima de OTRA pestaña (Resumen).
  return React.createElement(React.Fragment,null,
    React.createElement("button",{className:"helpq",onClick:function(e){ e.stopPropagation(); setOpen(true); },"aria-label":"?"},"?"),
    open && ReactDOM.createPortal(
      React.createElement("div",{className:"helpover",onClick:function(e){ e.stopPropagation(); setOpen(false); }},
        React.createElement("div",{className:"helpcard",onClick:function(e){ e.stopPropagation(); }},
          React.createElement("div",{style:{fontSize:14,lineHeight:1.55}},text),
          React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:14},onClick:function(){ setOpen(false); }},t("h_ok"))
        )
      ), document.body)
  );
}

/* ---------- Avisos de banco caído (`state.bankIssues`) ----------
   Los textos de cada caso salen de aquí para que Inicio y Cartera digan lo mismo.
   · «noacct» = enlazado pero el banco no devuelve ninguna cuenta: el texto de «permiso caducado»
     ahí despistaba, porque no hay ningún permiso que renovar (2026-07-24).
   · «pending» = se quedó a medio autorizar en el banco. No es un permiso caducado —nunca llegó a
     haberlo— ni un enlace sin cuentas: el viaje al banco no terminó. Hasta el 11/9 este caso no
     llegaba siquiera a la app (ver `bankIssuesOf`) y su CaixaBank se quedó ahí semanas sin aviso.
   · «pending» con `corto` = sí la tenía, y se quedó sin ella al renovar (ver `bankIssuesOf`).
   · «noren» = se intentó renovar, no llegó al final y la conexión de antes sigue viva.
   · TRADE REPUBLIC ENTRA POR DOS PUERTAS, Y SE ROMPEN POR SEPARADO (petición suya, 10/9). Esto es
     el permiso de Open Banking (sus COMPRAS con tarjeta, se arregla con el OAuth del banco); la
     sesión con PIN + SMS de la API propia (POSICIONES y EFECTIVO) tiene su banner aparte en
     Cartera. Cuando los dos decían «Trade Republic» no había forma de saber cuál tocar. */
function avisoBancoTxt(is){
  const lbl=is.ent?entOf(is.ent).label:(is.aspsp||"🏦");
  const corto=bankCorto(is), noacct=is.kind==="noacct", pend=is.kind==="pending", esTR=is.ent==="trade_republic";
  // Antes que TR: el permiso de TR por banco caduca igual que el de cualquier banco.
  if(is.kind==="soon") return { titulo:lbl+" · "+bkCaduca(is.dias), sub:t("bk_soon_sub"),
    cta:tf("bk_soon_cta",{bank:lbl}), btn:t("mb_renew") };
  if(is.kind==="noren") return { titulo:bankNoRenovadoTxt(is.link), sub:t("bk_soon_sub"),
    cta:tf("bk_soon_cta",{bank:lbl}), btn:t("g_note_retry") };
  return {
    titulo: esTR ? t(noacct?"bk_tr_ob_noacct":"bk_tr_ob") : tf(corto?"bk_issue_corto":pend?"bk_issue_pending":(noacct?"bk_issue_noacct":"bk_issue"),{bank:lbl}),
    sub: esTR ? t("bk_tr_ob_sub") : t(corto?"bk_issue_corto_sub":pend?"bk_issue_pending_sub":(noacct?"bk_issue_noacct_sub":"bk_issue_sub")),
    cta: esTR ? t("bk_tr_ob_cta") : tf("bk_issue_cta",{bank:lbl}),
    // El botón de la fila es corto; en TR no puede decir «Reconectar» como el del PIN + SMS
    // («Reconectar Trade Republic», banner de al lado): «Renovar» casa con «permiso caducado».
    btn: esTR ? t("bk_tr_ob_btn") : t("bank_reconnect")
  };
}
/* UNA fila por banco dentro de una sola tarjeta (diseño 233, DIS-24). Antes cada banco era una
   tarjeta de ~105 px con párrafo y botón a todo el ancho: con dos bancos caídos las cuentas
   quedaban fuera de la primera pantalla de Cartera. La explicación sigue ahí, plegada: se abre
   tocando la fila (o su «?»). El «Reconectar» llama a lo mismo que antes, solo cambia dónde va. */
function AvisosBanco({issues, onReconnect, tono}){
  const [abierto,setAbierto]=useState(null);
  if(!issues||!issues.length) return null;
  return React.createElement("div",{className:"v4-card v4-bank-issues"+(tono?" "+tono:"")},
    issues.map(function(is){
      const x=avisoBancoTxt(is), open=abierto===is.aspsp;
      return React.createElement("div",{key:"bi_"+is.aspsp,className:"v4-bank-issue"+(open?" open":"")},
        React.createElement("div",{className:"v4-bank-issue-row"},
          React.createElement("button",{type:"button",className:"v4-bank-issue-info","aria-expanded":open,
              onClick:function(){ setAbierto(open?null:is.aspsp); }},
            React.createElement(Mono,{ent:is.ent,size:28}),
            React.createElement("span",{className:"v4-bank-issue-t"},x.titulo),
            React.createElement("span",{className:"v4-bank-issue-q","aria-hidden":true},"?")),
          onReconnect && React.createElement("button",{type:"button",className:"btn btn-primary v4-bank-issue-cta","aria-label":x.cta,
            onClick:function(){ onReconnect(is.aspsp); }}, x.btn)),
        // Plegado con alto animado (grid 0fr → 1fr): abrir no da saltos (feedback 28/10).
        React.createElement("div",{className:"v4-bank-issue-sub","aria-hidden":!open},
          React.createElement("div",null,React.createElement("p",null,x.sub))));
    }));
}
/* EL PERMISO DEL BANCO CADUCA PRONTO (2/12/2026). Solo se veía dentro de Mis bancos, y a Trade
   Republic le quedaban 4 días sin que Cartera dijera nada: si caduca, el saldo se queda congelado
   hasta que alguien entra a mirar. Va en Cartera, con la misma fila que el permiso caducado pero
   en `--tan` (avisa sin alarmar), y solo la última semana: en Mis bancos se avisa desde 14 días,
   aquí una fila de dos semanas acabaría siendo ruido que no se lee. Inicio no se toca. */
const BK_AVISO_CADUCA_DIAS=7;
function bancosQueCaducan(state, links, ahora){
  const caidos=(state.bankIssues||[]).map(function(i){ return i&&i.aspsp; });
  return (links||[]).filter(function(l){
    // Lo caducado ya lo avisa `bankIssues`; sin cuentas en Cartera, aquí no hay nada que perder.
    return l && l.status==="active" && l.valid_until && caidos.indexOf(l.aspsp_name)<0 && !bankLinkSinCuentas(state,l);
  }).map(function(l){
    return { aspsp:l.aspsp_name, ent:entFromAspsp(l.aspsp_name)||null, kind:"soon",
      dias:Math.round((new Date(l.valid_until).getTime()-ahora)/86400000) };
  }).filter(function(x){ return Number.isFinite(x.dias) && x.dias<=BK_AVISO_CADUCA_DIAS; });
}
function AvisosCaducidadBanco({state, onReconnect}){
  const [links,setLinks]=useState(null);
  useEffect(function(){
    if(!cloud.enabled()) return;
    let vivo=true, vez=0;
    // Lectura de `bank_links` (BD propia), no del banco: no gasta cupo PSD2. Se repite al acabar
    // cada sync o al renovar, que es cuando la fecha puede cambiar.
    // Con la hora a la que se PIDIÓ: con un renovar a medias, unas filas de antes no dicen cómo quedó.
    // Al cambiar de cartera se vacía en el acto, y una lectura de la anterior que llegue tarde no cuenta.
    const lee=function(e){ const ini=Date.now(), n=++vez; if(e&&e.detail==="cartera") setLinks(null); bankFilasDe()
      .then(function(x){ if(vivo&&n===vez) setLinks({r:x.r,t:ini,u:x.u,o:x.o}); }).catch(function(){}); };
    const renueva=function(){ return (bankRenuevaMarca()||{}).r; };
    const h=function(e){ if(!vivo||!e||!Array.isArray(e.detail)) return;
      if(renueva()) lee(); else setLinks({r:e.detail,t:0}); };
    // Quien se fue a renovar y volvió por su cuenta no trae respuesta del banco: se mira al volver.
    const vis=function(){ if(document.visibilityState==="visible"&&renueva()) lee(); };
    lee();
    document.addEventListener("visibilitychange",vis);
    window.addEventListener("mc-bank-links-changed",lee);
    window.addEventListener("mc-bank-links",h);
    return function(){ vivo=false; document.removeEventListener("visibilitychange",vis); window.removeEventListener("mc-bank-links-changed",lee); window.removeEventListener("mc-bank-links",h); };
  },[]);
  const noren=links&&bankNoRenovado(state,links.r,Date.now(),links.t,links.u,links.o);
  const issues=links?bancosQueCaducan(state,links.r,Date.now()).filter(function(x){ return !noren||x.aspsp!==noren.aspsp_name; }):[];
  if(noren) issues.unshift({aspsp:noren.aspsp_name, ent:entFromAspsp(noren.aspsp_name)||null, kind:"noren", link:noren});
  return React.createElement(AvisosBanco,{issues:issues,onReconnect:onReconnect,tono:"soon"});
}
/* SESIÓN DE BRÓKER CADUCADA (29/11). Sustituye a la tarjeta de TR con botón de 46 px que se
   ponía encima de Cuentas y empujaba los datos, y por fin cubre MyInvestor, que caía sin que
   Cartera dijera nada. El estado lo da `brokerSesionDead()` y lo mantiene vivo `mc-broker-status`;
   aquí solo se relee: el refresco de las sesiones no se toca desde la pantalla. */
function useBrokerSesion(conMi){
  const [dead,setDead]=useState(function(){
    return typeof brokerSesionDead==="function" ? brokerSesionDead() : {trade_republic:false, myinvestor:false};
  });
  useEffect(function(){
    const put=function(ent,v){ setDead(function(d){ return d[ent]===!!v ? d : Object.assign({},d,{[ent]:!!v}); }); };
    const check=function(){
      const b=(typeof trBridge==="function")?trBridge():null;
      /* Un `connected=false` del puente no demuestra que la cookie haya muerto: solo el resultado
         firme de un sync (`_trAuthExpired`) o el `authExpired` del propio puente lo encienden. */
      if(!b||!b.status||!(typeof trPhoneSaved==="function"&&trPhoneSaved())) put("trade_republic",false);
      else Promise.resolve(b.status()).then(function(r){ put("trade_republic", !!(r&&r.authExpired) || trAuthExpiredSaved()); }).catch(function(){});
      // MyInvestor lo decide la BD (cron o sync). Sin sesión de la nube se queda lo guardado.
      if(conMi && cloud.enabled() && cloud.myinvestorStatus) Promise.resolve(cloud.myinvestorStatus()).then(function(r){
        if(r&&r.status==="expired") miSignalStatus(true);
        else if(!r||r.status==="active") miSignalStatus(false);
      }).catch(function(){});
    };
    check();
    const onVis=function(){ if(document.visibilityState==="visible") check(); };
    const onBrk=function(e){ const d=(e&&e.detail)||{}; if(d.ent) put(d.ent, d.dead); };
    const onTr=function(e){
      if(e&&e.detail&&typeof e.detail.connected==="boolean"){ put("trade_republic", !!e.detail.authExpired || trAuthExpiredSaved()); return; }
      check();
    };
    document.addEventListener("visibilitychange",onVis);
    window.addEventListener("mc-broker-status",onBrk);
    window.addEventListener("mc-tr-status",onTr);
    return function(){
      document.removeEventListener("visibilitychange",onVis);
      window.removeEventListener("mc-broker-status",onBrk);
      window.removeEventListener("mc-tr-status",onTr);
    };
  },[conMi]);
  return dead;
}
/* Una píldora de una línea, la misma para TR y MyInvestor: «Sesión caducada · hace 3 h» y
   «Reconectar». Va pegada al dato afectado y nunca encima. `soloEstado` es la versión sin botón
   para dentro de la fila de la cuenta, que ya es un botón (abrir la ficha) y no admite otro dentro;
   allí va sin «hace X», que a 360 px no cabía junto al saldo. El bróker va con su logo y no con
   su nombre: con el nombre escrito, «hace X» se cortaba a 360 px. El nombre sigue en el aria-label.
   «hace X» se repinta cada minuto, pero solo con la pantalla a la vista. */
function BrokerSesionChip({ent, at, logo, soloEstado, onReconnect}){
  const [,setTick]=useState(0);
  useEffect(function(){
    if(!at) return undefined;
    const tic=function(){ if(document.visibilityState==="visible") setTick(function(n){ return n+1; }); };
    const id=setInterval(tic,60000);
    document.addEventListener("visibilitychange",tic);
    return function(){ clearInterval(id); document.removeEventListener("visibilitychange",tic); };
  },[at]);
  const hace=at&&typeof bkHace==="function" ? bkHace(at) : "";
  const brk=entOf(ent).label;
  if(soloEstado) return React.createElement("span",{className:"v4-bs-chip estado","data-bs-chip":ent},
    React.createElement("i",{"aria-hidden":true}), React.createElement("span",{className:"v4-bs-t"},t("bs_dead")));
  return React.createElement("button",{type:"button",className:"v4-bs-chip","data-bs-chip":ent,
      "aria-label":hace?tf("bs_aria",{broker:brk,x:hace}):tf("bs_aria_0",{broker:brk}),
      onClick:function(){
        if(onReconnect){ onReconnect(ent); return; }
        // TR y MyInvestor no son Open Banking: se abre su ficha en Mis bancos, nunca un OAuth.
        try{ window.dispatchEvent(new CustomEvent("mc-open-banks",{detail:{focus:ent}})); }catch(e){}
      }},
    React.createElement("i",{"aria-hidden":true}),
    logo && React.createElement("span",{className:"v4-bs-logo","aria-hidden":true}, React.createElement(Mono,{ent:ent,size:18})),
    React.createElement("span",{className:"v4-bs-t"}, t("bs_dead")+(hace?" · "+hace:"")),
    React.createElement("span",{className:"v4-bs-cta","aria-hidden":true}, t("bs_cta")));
}
// Una línea por bróker caído; el contenedor está siempre montado para que `aria-live` avise al caer.
function BrokerSesionAvisos({dead, state}){
  const ents=["trade_republic","myinvestor"].filter(function(k){ return dead&&dead[k]; });
  return React.createElement("div",{className:"v4-bs-list"+(ents.length?" on":""),"aria-live":"polite"},
    ents.map(function(k){
      return React.createElement(BrokerSesionChip,{key:k,ent:k,logo:true,
        at:k==="trade_republic"?state.lastTrSync:state.lastMiSync});
    }));
}
/* La misma lectura en Inicio, en una franja (DIS-23): el patrimonio de Inicio puede estar
   desfasado y solo lo decía Cartera. Solo `state.bankIssues`, sin pedir nada nuevo a la nube.
   Tocarla lleva a los avisos de Cartera, donde está el arreglo. */
// Se entera al momento de que la sesión se ha cerrado y de que se ha vuelto a entrar (`mcSesionVista`).
function useSesionCerrada(dueno){
  const [,mira]=useState(0);
  useEffect(function(){
    const h=function(){ mira(function(n){ return n+1; }); };
    window.addEventListener("mc-sesion",h);
    return function(){ window.removeEventListener("mc-sesion",h); };
  },[]);
  return mcSesionCerrada(dueno);
}
// Quien salió él mismo ya lo sabe. Con los idiomas de antes en la caché (ver `mcSesTxt`) la franja espera a sus textos.
function useFranjaSesion(dueno){
  return useSesionCerrada(dueno)&&!!store.get("mc_sesion")&&bankTexto("ses_cerrada");
}
// Cuelga justo encima de la franja y la pisaba. Mientras está puesta espera, sin darse por visto.
function GlobitoArdilla({dueno, onClick}){
  if(useFranjaSesion(dueno)) return null;
  return React.createElement("button",{className:"globito","aria-live":"polite",onClick:onClick}, t("help_globito"));
}
function AvisoBancoFranja({issues, dueno}){
  // Sin sesión no se lee ningún banco: esto va antes que el fallo de uno.
  const fuera=useFranjaSesion(dueno);
  if(fuera) return React.createElement("button",{type:"button",className:"v4-bank-strip rise","data-testid":"inicio-sesion-cerrada",
    onClick:function(){ try{ window.dispatchEvent(new CustomEvent("mc-open-auth")); }catch(e){} }},
    React.createElement("span",{className:"v4-bank-strip-t"}, t("ses_cerrada")),
    React.createElement("span",{className:"v4-bank-strip-cta ses"}, t("ses_entrar")+" ›"));
  if(!issues||!issues.length) return null;
  const uno=issues.length===1;
  return React.createElement("button",{type:"button",className:"v4-bank-strip rise","data-testid":"inicio-aviso-banco",
    // Por evento (lo recoge App): ver «La franja de banco caído» en 11-app-main.
    onClick:function(){ try{ window.dispatchEvent(new CustomEvent("mc-go-bank-issues")); }catch(e){} }},
    uno?React.createElement(Mono,{ent:issues[0].ent,size:24}):null,
    React.createElement("span",{className:"v4-bank-strip-t"}, uno?avisoBancoTxt(issues[0]).titulo:tf("ini_bank_issue_many",{n:issues.length})),
    React.createElement("span",{className:"v4-bank-strip-cta"}, t("ini_bank_issue_cta")+" ›"));
}

/* ---------- ¿El lector de avisos de Trade Republic se ha quedado sordo? ----------
   Feedback 2026-11-30: un gasto de TR no entró en un OnePlus con ColorOS. Esa capa mata el lector
   de notificaciones y Android no siempre lo vuelve a enlazar: el permiso sigue concedido, Ajustes
   dice «Activo» y no llega nada. La APK ya pide el re-enlace sola; esto avisa si aun así no oye.
   La regla es CONSERVADORA a propósito: un aviso en falso enseña a ignorarlo, y callar solo
   deja las cosas como estaban antes. Hace falta TODO esto:
   · La APK sabe contarlo (`health`) y el permiso está dado. Sin permiso ya avisa `na_toast`.
   · Quien usa los avisos de TR: al menos 3 gastos apuntados por aviso en 60 días.
   · Y una prueba de que se ha perdido algo:
     a) «perdidos»: 2+ compras con tarjeta de TR que trajo el banco más de 36 h después del último
        aviso oído y sin un aviso gemelo (mismo importe, ±5 días). El margen y el gemelo existen
        porque el banco apunta con fecha de cargo, a veces días después de la compra.
     b) «silencio»: avisos casi a diario (15+ días distintos en los 30 previos) y luego 5 días sin
        ninguno. Solo si este móvil ha oído a TR alguna vez: recién instalada la APK no se sabe.
   «Último aviso oído» es lo más nuevo entre lo que dice el lector nativo (cualquier noti de TR,
   sea gasto o no) y el último gasto apuntado por aviso: si dudamos, se toma lo que cala. */
const TR_SORDO_MARGEN=36*3600000, TR_SORDO_DIA=86400000;
function trNotisSordo(acc, expenses, now){
  if(!acc||acc.health!==true||acc.granted!==true) return null;
  const notis=[], banco=[];
  (expenses||[]).forEach(function(e){
    if(!e||!e.date||!(Number(e.amount)>0)||expenseBankOf(e)!=="trade_republic") return;
    const ms=dateMs(e.date); if(!(ms>0)||ms>now) return;
    if(e.source==="macrodroid") notis.push({ms:ms, amt:Number(e.amount)});
    // Bizum/traspaso (`noCard`) no traen aviso de compra; un posible repetido aún no es una compra.
    else if((e.source==="ob"||e.source==="ob-hist")&&!e.noCard&&!e.possibleDup) banco.push({ms:ms, amt:Number(e.amount)});
  });
  if(notis.filter(function(x){ return x.ms>=now-60*TR_SORDO_DIA; }).length<3) return null;
  const nativo=Number(acc.lastTrNotifAt)||0;
  const oido=notis.reduce(function(m,x){ return Math.max(m,x.ms); }, nativo);
  const perdidos=banco.filter(function(b){
    return b.ms>oido+TR_SORDO_MARGEN && !notis.some(function(x){ return Math.abs(x.amt-b.amt)<0.005 && Math.abs(x.ms-b.ms)<=5*TR_SORDO_DIA; });
  }).length;
  if(perdidos>=2) return {motivo:"perdidos", n:perdidos, lastHeard:oido};
  if(nativo>0 && now-oido>5*TR_SORDO_DIA){
    const dias={};
    notis.forEach(function(x){ if(x.ms<=oido&&x.ms>oido-30*TR_SORDO_DIA) dias[Math.floor(x.ms/TR_SORDO_DIA)]=1; });
    if(Object.keys(dias).length>=15) return {motivo:"silencio", dias:Math.floor((now-oido)/TR_SORDO_DIA), lastHeard:oido};
  }
  return null;
}
// Cerrado = callado una semana, pero solo para ESTE episodio: si llega un aviso y vuelve a quedarse
// sordo, el último oído cambia y el aviso vuelve aunque no haya pasado la semana.
function trSordoCallado(off, r, now){
  return !!(off&&r&&off.heard===r.lastHeard&&now-off.at<7*TR_SORDO_DIA);
}
/* Misma tarjeta que los avisos de banco caído: una fila con su botón y la explicación plegada.
   Pregunta al puente al montar y al volver a primer plano, que es cuando la APK acaba de pedir el
   re-enlace y cuando vuelve de Ajustes. Sin APK (web) o con una APK vieja, no pinta nada. */
function AvisoTrSordo({expenses}){
  const [acc,setAcc]=useState(null);
  const [abierto,setAbierto]=useState(false);
  const [off,setOff]=useState(function(){ try{ return JSON.parse(localStorage.getItem("mc_trsordo_off")||"null"); }catch(e){ return null; } });
  useEffect(function(){
    const nat=natPlugin(); if(!nat||!nat.notifAccess) return undefined;
    const check=function(){
      if(document.visibilityState!=="visible") return;
      try{ nat.notifAccess().then(function(r){ setAcc(r||null); }).catch(function(){}); }catch(e){}
    };
    check();
    document.addEventListener("visibilitychange",check);
    return function(){ document.removeEventListener("visibilitychange",check); };
  },[]);
  const now=Date.now();
  const r=useMemo(function(){ return trNotisSordo(acc, expenses, Date.now()); },[acc, expenses]);
  if(!r||trSordoCallado(off,r,now)) return null;
  const nat=natPlugin();
  const cerrar=function(){
    const v={at:Date.now(), heard:r.lastHeard};
    try{ localStorage.setItem("mc_trsordo_off", JSON.stringify(v)); }catch(e){}
    setOff(v);
  };
  return React.createElement("div",{className:"v4-card v4-bank-issues","data-testid":"aviso-tr-sordo","aria-live":"polite"},
    React.createElement("div",{className:"v4-bank-issue"+(abierto?" open":"")},
      React.createElement("div",{className:"v4-bank-issue-row"},
        React.createElement("button",{type:"button",className:"v4-bank-issue-info","aria-expanded":abierto,
            onClick:function(){ setAbierto(!abierto); }},
          React.createElement(Mono,{ent:"trade_republic",size:28}),
          React.createElement("span",{className:"v4-bank-issue-t"},t("trs_title")),
          React.createElement("span",{className:"v4-bank-issue-q","aria-hidden":true},"?")),
        nat&&nat.openNotifAccess && React.createElement("button",{type:"button",className:"btn btn-primary v4-bank-issue-cta",
          onClick:function(){ pedirAccesoNotis(nat); }}, t("trs_cta"))),
      React.createElement("div",{className:"v4-bank-issue-sub","aria-hidden":!abierto},
        React.createElement("div",null,
          React.createElement("p",null,(r.motivo==="perdidos"?tf("trs_sub_lost",{n:r.n}):tf("trs_sub_quiet",{n:r.dias}))+" "+t("trs_fix")),
          React.createElement("p",null,React.createElement("button",{type:"button",className:"btn btn-ghost",onClick:cerrar},t("trs_close")))))));
}

/* El informe del mes (la imagen, su vista previa y guardarlo) va en src/lazy/informe.js. Leído ya en reposo se dibuja en el
   mismo toque; si aún no está, se pide y, si no llega, se dice. */
function shareMonthReport(state, tt, showToast, opt){
  trozoToque("informe.js","informeMes",function(yo,tarde){
    /* Si hubo que esperar, lo de ahora, con la despensa al día como en la pantalla: puede haberse apuntado algo. Salvo que haya
       cambiado el mes: el informe es del mes en que se tocó, y va entero con la foto de ese momento. */
    const vivo=tarde&&budgetYmKey(yo.ms)===budgetYmKey()&&MC_ASIST.st;
    informeMes(vivo?MC_ASIST.vista:state, vivo?MC_ASIST.tt:tt, showToast, Object.assign({nowMs:yo.ms},opt,{toque:yo}));
  },function(yo,e){
    if(e.medias) trozoFalta(e,function(){ shareMonthReport(state,tt,showToast,opt); }); else if(showToast) showToast(t("err_offline"));
  });
}
/* Descarga JSON (portabilidad RGPD): el mismo puente que el informe mensual en APK
   (`saveToDownloads`); en navegador, `<a download>` con blob. */
function mcDownloadJsonFile(text,fname,showToast){
  const blob=new Blob([text],{type:"application/json;charset=utf-8"});
  const say=function(m){ if(showToast) showToast(m); };
  const nat=natPlugin();
  const cap=typeof window!=="undefined"&&window.Capacitor;
  const ios=cap&&cap.getPlatform&&cap.getPlatform()==="ios";
  if(nat&&typeof nat.saveToDownloads==="function"){
    const rd=new FileReader();
    rd.onerror=function(){ say(ios?t("ios_share_error"):errTxt()); };
    rd.onload=function(){
      Promise.resolve(!ios&&typeof nat.ensureNotifPerm==="function"?nat.ensureNotifPerm():null).catch(function(){})
        .then(function(){
          return nat.saveToDownloads({name:fname,mime:"application/json",data:String(rd.result||""),
            title:ios?"Fuvy":t("st_export_data_done"),body:fname});
        })
        .then(function(r){
          if(ios){ if(!(r&&r.cancelled)) say(t(r&&r.ok?"ios_shared":"ios_share_error")); return; }
          say(t("st_export_data_done"));
        },function(e){ say(ios?t("ios_share_error"):errTxt(e)); });
    };
    rd.readAsDataURL(blob);
    return;
  }
  if(ios||nat){ say(t(ios?"ios_share_error":"rp_need_apk")); return; }
  const u=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=u; a.download=fname; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(u); },1000);
  say(t("st_export_data_done"));
}

function CollapsibleCard({title, sub, dot, defaultOpen, right, children, storageKey, help}){
  const [open,setOpen]=useState(()=>{
    if(storageKey){ const s=store.get("col_"+storageKey); if(s!=null) return s; }
    return defaultOpen!==false;
  });
  const toggle=()=>{ const n=!open; setOpen(n); if(storageKey) store.set("col_"+storageKey,n); };
  return React.createElement("div",{className:"card"},
    React.createElement("div",{className:"card-head",onClick:toggle},
      React.createElement("div",{className:"card-title"},
        dot && React.createElement("span",{className:"dot",style:{background:dot}}),
        React.createElement("div",null, title, sub && React.createElement("div",{className:"sub"},sub))
      ),
      React.createElement("div",{style:{display:"flex",alignItems:"center",gap:10}},
        help && React.createElement(HelpTip,{text:help}),
        right, React.createElement(I.chev,{className:"chev"+(open?" open":"")})
      )
    ),
    React.createElement("div",{className:"collapsible"+(open?" open":"")},
      React.createElement("div",null, React.createElement("div",{className:"card-body"},children))
    )
  );
}

function mcReduced(){
  try{ return document.documentElement.classList.contains("reduce-motion")||(window.matchMedia&&window.matchMedia("(prefers-reduced-motion:reduce)").matches); }catch(e){ return false; }
}
/* Curva de una transición que sigue a un dedo: sale a la velocidad que llevaba y frena hasta parar (26/12/2026). `s`: esa
   velocidad, en veces la justa para hacer lo que falta en lo que dura la transición. */
function mcCurvaDedo(s){ return "cubic-bezier("+Math.min(.32,.72/s)+","+Math.min(.72,.32*s)+",0,1)"; }
// En Android la pestaña en pantalla entrega los dos ejes al mismo scroller raíz.
// Las que esperan a los lados conservan su propio scrollTop, igual que en la web.
function mcScrollPagina(pg){ return pg&&pg.hasAttribute&&pg.hasAttribute("data-raiz")?pg.parentElement:pg; }
function mcAlBajar(pg,fn){
  const carril=pg.closest&&pg.closest(".track-nativo");
  if(carril) return mcAlBajarAndroid(carril,pg,fn);
  const avisa=()=>fn();
  pg.addEventListener("scroll",avisa,{passive:true});
  return ()=>pg.removeEventListener("scroll",avisa);
}
/* Espera a que la pestaña de `dameEl()` termine de entrar por el carrusel (su `.page` quieta en x=0
   dos frames seguidos) y entonces llama a `fn`. Al tocar algo de Inicio que abre una ficha en otra
   pestaña, la hoja subiendo a la vez que la página deslizándose eran dos movimientos cruzados
   («rapidísimo pero no suave», dueño 12/11): así el único movimiento al llegar es el de la hoja.
   Tope de ~0,75 s por si la página no llega a medirse. Devuelve con qué cancelarla. */
function mcTrasLlegar(dameEl, fn){
  let n=0, antes=null, raf=0;
  const paso=function(){
    const el=dameEl&&dameEl(), pg=el&&(el.closest(".page")||el);
    const x=pg?Math.round(pg.getBoundingClientRect().left):null;
    if((x!=null&&Math.abs(x)<2&&antes===x)||++n>=45){ raf=0; fn(); return; }
    antes=x; raf=requestAnimationFrame(paso);
  };
  raf=requestAnimationFrame(paso);
  return function(){ if(raf) cancelAnimationFrame(raf); raf=0; };
}
/* La curva de la casa (`--ease`, cubic-bezier(.22,.61,.36,1)) en JS: lo que se desplaza acompañando a un
   pliegue va con su MISMA curva y su mismo tiempo. Con otra (la cúbica a secas) el scroll iba por
   delante o por detrás del pliegue y se veían dos movimientos (Recibos, 12/11). p en [0,1]. */
function mcCurvaCasa(p){
  if(p<=0) return 0; if(p>=1) return 1;
  const bx=function(t){ return 3*t*(1-t)*(1-t)*.22+3*t*t*(1-t)*.36+t*t*t; };
  let lo=0, hi=1, t=p;
  for(let i=0;i<24;i++){ if(bx(t)<p) lo=t; else hi=t; t=(lo+hi)/2; }
  return 3*t*(1-t)*(1-t)*.61+3*t*t*(1-t)+t*t*t;
}

/* UX16: cuatro rondas adivinando fuerzas y él las rechazó todas («no vibra apenas nada», «dura un
   montón»), así que en la ronda 4 se le dio un ajustador en Ajustes (solo beta) y eligió él. El
   19/11/2026 pidió quitarlo: «la intensidad que elegí, que sea la de todos». Sus números NO están
   en la nube —el ajustador guardaba solo en su móvil, en `_mcHapticTune`— y se copiaron aquí a mano
   de su «Copiar valores» del 19/11: «ciclo 40/601ms · borde 70/20ms cada 131ms · segmento 70/40ms ·
   gráfica 7/33ms», uso touch. */
const MC_HAPTIC_DEF={fillAmp:40,fillMs:601,edgeAmp:70,edgeMs:20,edgeEvery:131,tickAmp:7,tickMs:33,segAmp:70,segMs:40};
/* Ronda 6: con uso «toque» su OnePlus 13 tira nuestra onda y toca su efecto de serie (dumpsys,
   OplusPrebakedSegment de 45 ms). Los toques que se sienten van siempre con «hardware»
   (MC_FELT_USAGE); este es el de las demás llamadas al motor. */
const MC_HAPTIC_DEF_USAGE="touch";
const MC_HAPTIC_RANGE={fillAmp:[1,255],fillMs:[300,2500],edgeAmp:[1,255],edgeMs:[4,60],edgeEvery:[60,400],tickAmp:[1,255],tickMs:[4,40],segAmp:[1,255],segMs:[4,60]};
const MC_HAPTIC_USAGES=["touch","hardware","media","unknown"];
/* Lo que eligió con el ajustador se sigue respetando en SU móvil aunque el ajustador ya no
   exista: así, aunque los de serie no se hayan rellenado aún, él no pierde lo suyo. Lo guardado
   antes de la ronda 9 se eligió con toques que no se notaban y sus fuerzas y duraciones de ciclo
   y borde se vuelven a las de serie (MC_HAPTIC_STALE). */
const MC_HAPTIC_KEY="_mcHapticTune";
const MC_HAPTIC_VER=2, MC_HAPTIC_STALE=["fillAmp","edgeAmp","edgeMs"];
function mcHapticClamp(raw){
  const out={};
  if(raw&&raw.v!==MC_HAPTIC_VER){ raw=Object.assign({},raw); MC_HAPTIC_STALE.forEach(function(k){ delete raw[k]; }); }
  Object.keys(MC_HAPTIC_DEF).forEach(function(k){
    const v=raw&&typeof raw[k]==="number"&&Number.isFinite(raw[k])?Math.round(raw[k]):MC_HAPTIC_DEF[k];
    out[k]=Math.max(MC_HAPTIC_RANGE[k][0],Math.min(MC_HAPTIC_RANGE[k][1],v));
  });
  out.usage=raw&&MC_HAPTIC_USAGES.indexOf(raw.usage)>=0?raw.usage:MC_HAPTIC_DEF_USAGE;
  out.v=MC_HAPTIC_VER;
  return out;
}
function mcHapticTune(){
  try{ return mcHapticClamp(JSON.parse(localStorage.getItem(MC_HAPTIC_KEY)||"null")); }catch(e){ return mcHapticClamp(null); }
}
// La duración del relleno manda también sobre la animación del anillo: así la vibración dura
// exactamente lo que se ve rellenarse.
function mcHapticApplyCss(tune){
  try{ document.documentElement.style.setProperty("--v42-cycle-ms",(tune||mcHapticTune()).fillMs+"ms"); }catch(e){}
}
mcHapticApplyCss();
// Misma curva que `.v42-cycle-draw` en shell.html: si cambia allí, cambia aquí.
const MC_CYCLE_EASE=[.65,0,.35,1];
function mcBezierY(x,p){
  // Bisección sobre la x de la cúbica: 24 vueltas sobran para 60 tramos de onda.
  let lo=0,hi=1,tt=x;
  const bx=function(s){ return 3*(1-s)*(1-s)*s*p[0]+3*(1-s)*s*s*p[2]+s*s*s; };
  for(let i=0;i<24;i++){ tt=(lo+hi)/2; if(bx(tt)<x) lo=tt; else hi=tt; }
  return 3*(1-tt)*(1-tt)*tt*p[1]+3*(1-tt)*tt*tt*p[3]+tt*tt*tt;
}
// Momento (0–1 de la animación) en que el trazo llega a la fracción `y` de su recorrido.
function mcBezierXAt(y,p){
  let lo=0,hi=1,x=y;
  for(let i=0;i<24;i++){ x=(lo+hi)/2; if(mcBezierY(x,p)<y) lo=x; else hi=x; }
  return x;
}
// Uso con el que su OnePlus 13 respeta fuerza y duración (dumpsys 19/10): borde y anillo.
const MC_FELT_USAGE="hardware";
/* La fuerza también alarga el toque: de la mitad (fuerza 1) a vez y media (255) de la duración
   elegida. En pulsos de 10–20 ms el motor no alcanza la amplitud pedida y 1 y 255 se sentían
   igual (ronda 9); con el tiempo encendido de por medio la diferencia no tiene pérdida. */
function mcFeltMs(ms,amp){
  return Math.max(4,Math.min(100,Math.round(ms*(0.5+Math.max(1,Math.min(255,amp))/255))));
}
// Un toque con uso «hardware», el que su OnePlus 13 toca tal cual (dumpsys del 19/10).
function mcFeltHaptic(amp,ms,extra){
  return mcHaptic("edge",Object.assign({amplitude:amp,durationMs:mcFeltMs(ms,amp),usage:MC_FELT_USAGE},extra||{}));
}
const MC_CYCLE_TICKS=8, MC_CYCLE_MIN_TICKS=5, MC_CYCLE_TICK_MS=20, MC_CYCLE_GAP_MS=50;
/* El anillo es una RISTRA DE TOQUES SUELTOS, cada uno su propia llamada, repartidos donde el
   trazo va llegando: uno por cada octavo del ciclo lleno (un 25 % son dos, un 100 % ocho) y de
   más suave a más fuerte. La ronda 7 mandaba los toques dentro de UNA onda y en su OnePlus 13
   OxygenOS sustituye la onda entera por su efecto de serie de 45 ms: «ahora solo vibra un toque,
   aún cambiando las settings». Llamadas sueltas no se pueden fundir en una.
   Ronda 10 (beta 4.26.156): «solo es un toque, no es suave de cómo va creciendo». A mitad de
   ciclo su anillo está casi vacío y un 12 % daba UN toque. El trazo tarda lo mismo esté como
   esté, así que siempre hay rampa: cinco toques como poco, más cuanto más lleno, y una subida
   de fuerza (y de duración, por mcFeltMs) que se nota de uno a otro. */
function mcCycleTicks(durationMs,fraction,amp){
  const frac=Math.max(0,Math.min(1,fraction)), dur=Math.round(durationMs);
  if(!(dur>0)||!(frac>0)||!(amp>0)) return [];
  // Y que quepan en el trazo con su hueco: si no, los últimos sonarían con el anillo ya quieto.
  const n=Math.max(1,Math.min(MC_CYCLE_MIN_TICKS+Math.round(frac*MC_CYCLE_TICKS),Math.floor(dur/MC_CYCLE_GAP_MS)-1)), out=[];
  let last=-Infinity;
  for(let i=1;i<=n;i++){
    // En mitad del trazo la curva va deprisa: sin hueco mínimo, dos toques se oirían como uno.
    const at=Math.max(Math.round(mcBezierXAt(i/n,MC_CYCLE_EASE)*dur)-MC_CYCLE_TICK_MS,last+MC_CYCLE_GAP_MS,0);
    out.push({at:at,amp:Math.max(1,Math.round(amp*(0.45+0.55*i/n)))});
    last=at;
  }
  return out;
}
/* Lanza la ristra. Va con uso «hardware» a propósito: con «toque» OxygenOS cambia cada toque
   por el suyo de serie y la fuerza del deslizador no se nota (dumpsys del 19/10). Solo el
   anillo: el borde y la gráfica le gustan como están. Devuelve la promesa del primer toque. */
function mcPlayCycle(durationMs,fraction){
  const v=mcHapticTune(), ticks=mcCycleTicks(durationMs,fraction,v.fillAmp);
  (mcPlayCycle.timers||[]).forEach(clearTimeout);
  mcPlayCycle.timers=[];
  const cap=window.Capacitor, plugin=cap&&cap.Plugins&&cap.Plugins.AelyHaptics;
  if(!ticks.length||!plugin||mcReduced()) return null;
  let answer=null;
  const first=new Promise(function(r){ answer=r; });
  ticks.forEach(function(tk,i){
    mcPlayCycle.timers.push(setTimeout(function(){
      const p=mcFeltHaptic(tk.amp,MC_CYCLE_TICK_MS,{cycle:i+1});
      if(i===0) Promise.resolve(p).then(answer);
    },tk.at));
  });
  return first;
}

// UX16: la web observa el dedo; solo Android decide si el ajuste táctil permite el toque.
function mcHaptic(method, args){
  if(mcReduced()||document.hidden) return;
  try{
    const cap=window.Capacitor, plugin=cap&&cap.Plugins&&cap.Plugins.AelyHaptics;
    if(!plugin||typeof plugin[method]!=="function") return;
    // Devuelve lo que contesta Android (null si falla; `shaped` dice si la APK ya entiende fuerza
    // y duración).
    return Promise.resolve(plugin[method](Object.assign({usage:mcHapticTune().usage},args||{}))).catch(function(){ return null; });
  }catch(e){}
}
// Un toque del borde con los valores de mcHapticTune. La APK 58 ignora fuerza y duración y sigue
// dando su toque fijo; desde la 59 manda lo que pide la web.
function mcEdgeHaptic(arrastre){
  const v=mcHapticTune();
  /* Ronda 8: «da igual la fuerza que pongas, solo vibra suave». La fuerza sí llegaba, pero con
     uso «toque» OxygenOS cambia el toque por su efecto de serie y en un choque suelto (una vez
     por arrastre desde la ronda 7) eso se nota igual a cualquier fuerza; en la 152 se repetía y
     la ristra lo disimulaba. Con uso «hardware» el motor toca nuestra fuerza y duración. */
  // Ronda 9: el cambio de segmento acaba de sonar; un borde ahora es el reflejo del mismo gesto
  // (el contenido nuevo es más corto y el scroll se recoloca solo), no una llegada de verdad.
  // Un dedo que empieza a arrastrar DESPUÉS del cambio sí llega: bajar nada más entrar en
  // Suscripciones tocaba fondo a los 330-440 ms y se quedaba mudo (26/12/2026).
  if(!arrastre&&performance.now()-(mcTickHaptic.at||-Infinity)<MC_SEG_HUSH_MS) return;
  return mcFeltHaptic(v.edgeAmp,v.edgeMs);
}
const MC_SEG_HUSH_MS=450;
// Píxeles de vuelta atrás que convierten el siguiente empuje en otro gesto: menos es temblor.
const MC_EDGE_REARM=12;
// Recorrido del dedo desde el que un toque ya es un arrastre.
const MC_EDGE_ARRASTRE=10;
/* Cambiar de segmento (Recibos/Deudas/Metas y gasto/ingreso): UN toque con su propio par
   (seg*). Hasta la ronda 8 usaba el de la gráfica con uso «toque», que OxygenOS cambia por su
   efecto de serie: le gustaba, pero ningún deslizador lo movía («me gustaría un poquito más
   suave»). Con uso hardware la fuerza y la duración son suyas. */
function mcTickHaptic(){
  // Un cambio de segmento = UN toque, aunque el mismo gesto lo pida dos veces (botón y tirón).
  const now=performance.now();
  if(now-(mcTickHaptic.at||-Infinity)<150) return;
  mcTickHaptic.at=now;
  const v=mcHapticTune();
  return mcFeltHaptic(v.segAmp,v.segMs);
}
/* ¿Maqueta de tableta? La decide `mcAncho` (shell.html) y se lee de su clase, sin repetir la cuenta:
   así el JS y el CSS no pueden discrepar al girar, con la pantalla partida o al cambiar la letra. */
function mcEsAncho(){ return document.documentElement.classList.contains("mc-ancho"); }
/* Ancho que cuenta para DECIDIR un gesto de lado. En tableta la pantalla mide hasta el doble que la
   columna de 520, y con un porcentaje del total un arrastre lento que siempre bastaba (104 px para
   cambiar de pestaña) se volvía a su sitio. En móvil es el ancho de siempre. */
function mcAnchoGesto(w){ return mcEsAncho()?Math.min(w,520):w; }
function useAncho(){
  const [ancho,setAncho]=useState(mcEsAncho);
  useLayoutEffect(function(){
    const mira=function(){ setAncho(mcEsAncho()); };
    mira();
    const mo=new MutationObserver(mira);
    mo.observe(document.documentElement,{attributes:true, attributeFilter:["class"]});
    return function(){ mo.disconnect(); };
  },[]);
  return ancho;
}
/* EL TIRÓN DE SECCIÓN: arriba del todo, arrastrar hacia abajo pasa a la siguiente sección.
   Nació en Plan (petición 2026-08-03: «no depender de la otra mano para tocar arriba») y Gastos v5
   lo pide IGUAL (SPEC §2.2, 20/10/2026): mismo gesto, mismas curvas, misma vibración. Por eso vive
   aquí y lo usan los dos: dos copias acabarían separándose, y él nota la diferencia con el dedo.
   SOLO arriba del todo tirando hacia abajo. Abajo del todo es la OLA nativa (feedback 4/8 noche),
   no el sentido inverso — si reclamábamos ese borde con `touch-action:none` + preventDefault,
   matábamos la ola. A mitad de lista = scroll normal. Eje x/y con `gestureAxis` (mismo que el
   swipe de pestañas); si sale horizontal, este gesto se aparta y deja pasar el de `.viewport`.
   `o`: {activo, seg, orden, capa(id)→nodo que se mueve, alPasar(id), respaldo (vibrar con
   `navigator.vibrate` si no hay APK, lo de siempre en Plan), ignora (selector de zonas que se
   quedan el dedo), cortaScroll (que el scroll normal no llegue al `.viewport`, como en Plan)}. */
function useTironSeccion(rootRef, o){
  const opts=useRef(o); opts.current=o;
  const enterDirRef=useRef(null);
  const seg=o.seg, activo=!!o.activo;
  useEffect(function(){
    if(!activo) return undefined;   // un único segmento (modo sencillo): no hay a dónde ir
    const root=rootRef.current; if(!root) return undefined;
    /* El dedo se escucha en la PÁGINA entera, no solo en la pantalla: la pantalla mide lo que su
       contenido, y con una sección corta o vacía («Todo en orden» de Suscripciones) debajo no
       había nada que recibiera el toque — el tirón que empezaba en la mitad baja no llegaba
       nunca (captura suya, 25/10/2026). La página es la de esta pestaña y llega al pie. */
    const zona=root.closest&&root.closest(".page")||root;
    // En el carril de Android la WebView necesita saber antes del primer movimiento que
    // no tendrá que esperar al JS de Plan o Gastos para desplazar la pestaña.
    const nativo=!!(zona.closest&&zona.closest(".track-nativo"));
    // Orden fijo, leído UNA vez por montaje y NO de un array literal del render: si el efecto
    // dependiera de él, se desmontaría y remontaría en CUALQUIER re-render, y si eso pasa a mitad
    // de un gesto (entre un touchmove y el siguiente) los listeners viejos se sueltan y los nuevos
    // arrancan con sx/sy/axis en blanco: el primer arrastre después de aterrizar se perdía así
    // (visto en el e2e de Plan: el primero no cambiaba de segmento y el segundo sí).
    const order=opts.current.orden;
    const TH=0.07, FLICK_V=0.4, FLICK_MIN=26, MAX_PULL=46;
    // Siempre se permite el eje vertical. Cambiar touch-action al empezar llega tarde y
    // dejarlo en none impediría bajar por la lista. En el carril nativo los dos ejes son
    // del navegador y el tirón de sección se observa sin cancelar el desplazamiento.
    let sx=0, sy=0, t0=0, axis=null, mode=null, dir=0, dyRaw=0, raf=0, pend=null;
    let previo=0, ancla=0, vuelve=0;   // desde dónde cuenta lo que se pinta, y la vuelta que aún no ha acabado
    let startAtTop=false, pageEl=null;
    const capaDe=function(){ return opts.current.capa(seg); };
    const paint=function(){
      raf=0;
      const el=capaDe();
      if(el) el.style.transform=pend?("translate3d(0,"+pend+"px,0)"):"";
    };
    const queue=function(v){ pend=v; if(!raf) raf=requestAnimationFrame(paint); };
    const resist=function(px){ return Math.pow(Math.min(1,px/160),0.72)*MAX_PULL; };
    const cleanup=function(el){ if(el){ el.style.transition=""; el.style.transform=""; } };
    const atTopOf=function(pg){ return !pg || (pg.scrollTop||0)<=2; };
    const onStart=function(e){
      mode=null; axis=null;
      if(document.documentElement.classList.contains("sheet-open")) return;
      if(!(e.touches&&e.touches[0])) return;
      // Zonas que se quedan el dedo a propósito (el asa de ordenar, los meses que se deslizan):
      // ahí el gesto no es nuestro, ni siquiera arriba del todo.
      const ign=opts.current.ignora;
      if(ign && e.target && e.target.closest && e.target.closest(ign)){ mode="x"; return; }
      const tt=e.touches[0];
      pageEl=mcScrollPagina(root.closest(".page"));
      sx=tt.clientX; sy=previo=tt.clientY; t0=Date.now();
      dir=0; dyRaw=0;
      startAtTop=atTopOf(pageEl);
      // Arriba del todo, tirar hacia abajo es cambiar de segmento: el vigía de bordes no debe
      // sonar además del toque de segmento (ronda 9 de la vibración).
      if(startAtTop) e.mcSegPull=true;
    };
    const onMove=function(e){
      if(axis==="x"||mode==="x") return;
      if(!(e.touches&&e.touches[0])) return;
      const tt=e.touches[0], ddx=tt.clientX-sx, ddy=tt.clientY-sy;
      if(axis===null){
        const eje=gestureAxis(ddx,ddy);
        if(!eje){ previo=tt.clientY; return; }
        axis=eje;
        if(axis==="x"){ mode="x"; return; }
        if(ddy>0 && startAtTop && atTopOf(pageEl)){
          dir=1; mode="seg";
          /* Lo recorrido hasta saber que es un tirón no se pinta: la sección saltaba 7 px al empezar (26/12/2026). Y si aún
             volvía del anterior, se coge donde se ve. Para cambiar de sección cuenta todo (`dyRaw`). */
          ancla=previo;
          const el=vuelve&&capaDe();
          if(el){
            clearTimeout(vuelve); vuelve=0;
            ancla-=160*Math.pow(Math.max(0,Math.min(1,new DOMMatrixReadOnly(getComputedStyle(el).transform).m42/MAX_PULL)),1/0.72);
            el.style.transition="";
          }
        }
        else { mode="scroll"; }
      }
      if(mode==="scroll"){
        /* Scroll normal: lo lleva el navegador y aquí NO se toca `scrollTop` (2026-10-13).
           Antes, si el gesto nacía arriba del todo, el touchstart ponía `mc-touch-own`
           (touch-action:none) y aquí se empujaba `scrollTop` a mano con TODO lo recorrido desde
           el touchstart, «porque con none el navegador no scrollea». Medido en Chromium: el
           touch-action de un gesto se decide ANTES de ejecutar el touchstart, así que esa clase
           nunca gobernaba el gesto en curso y el navegador YA estaba scrolleando en nativo. El
           empujón se sumaba encima: al bajar despacio desde el tope de Plan el contenido saltaba
           12-16 px de golpe en un frame y se quedaba por delante del dedo — la queja del dueño,
           «la pantalla se mueve sola» (INC-0710-01). En Plan solo se corta la propagación para
           que el swipe de pestañas del `.viewport` no se quede este touchmove. */
        if(opts.current.cortaScroll) e.stopPropagation();
        return;
      }
      if(mode!=="seg") return;
      e.stopPropagation();
      if((dir>0&&ddy<0)||(dir<0&&ddy>0)){ dyRaw=0; queue(0); return; }
      dyRaw=Math.abs(ddy);
      if(!nativo&&e.cancelable) e.preventDefault();
      queue(mcReduced()?0:dir*resist(Math.max(0,dir*(tt.clientY-ancla))));
    };
    const finish=function(allowCommit){
      if(raf){ cancelAnimationFrame(raf); raf=0; }
      pend=null;
      if(mode!=="seg"){
        axis=null; mode=null;
        return;
      }
      const el=capaDe();
      const dt=Math.max(1,Date.now()-t0);
      const vel=dyRaw/dt;
      const pasa=allowCommit && (dyRaw>(window.innerHeight||700)*TH || (vel>FLICK_V && dyRaw>FLICK_MIN));
      if(pasa){
        // El mismo tick que los botones de segmento y la gráfica. El respaldo sin APK es el de
        // siempre de Plan; Gastos nace sin él: un solo toque y el «sin vibración» de mcTickHaptic.
        if(!mcTickHaptic() && opts.current.respaldo){ try{ if(navigator.vibrate) navigator.vibrate(8); }catch(err){} }
        const i=order.indexOf(seg);
        const nextId=order[(i+(dir>0?1:-1)+order.length)%order.length];
        cleanup(el);
        enterDirRef.current=dir>0?"down":"up";
        opts.current.alPasar(nextId);
      } else if(el && !mcReduced()){
        el.style.transition="transform .22s cubic-bezier(.32,.72,0,1)";
        el.style.transform="";
        vuelve=setTimeout(function(){ vuelve=0; cleanup(el); }, 230);
      } else cleanup(el);
      axis=null; mode=null; dir=0; dyRaw=0;
    };
    const onTouchEnd=function(){ finish(true); };
    // `touchcancel` (el sistema se lleva el dedo): el gesto NO cuenta, se queda como estaba —
    // mismo criterio que el cierre del perfil en `onCancel` de 11-app-main.js.
    const onTouchCancel=function(){ finish(false); };
    const quita=mcTacto(zona,nativo,onStart,onMove,onTouchEnd,onTouchCancel);
    return function(){
      if(raf) cancelAnimationFrame(raf);
      quita();
    };
  },[activo, seg]);
  // Entrada sutil SOLO cuando la sección cambia por este gesto (tocar la pestaña o el icono sigue
  // siendo instantáneo, a propósito: ese toque ya es una decisión explícita del usuario).
  useEffect(function(){
    const dir=enterDirRef.current; if(!dir) return;
    enterDirRef.current=null;
    const el=opts.current.capa(seg); if(!el) return;
    const cls=dir==="down"?"v4-seg-enter-down":"v4-seg-enter-up";
    el.classList.add(cls);
    const clear=function(){ el.classList.remove(cls); el.removeEventListener("animationend",clear); };
    el.addEventListener("animationend", clear);
    const to=setTimeout(clear, 500);   // red de seguridad si el evento no llega
    return function(){ clearTimeout(to); };
  },[seg]);
  // Se devuelve para que un salto desde la propia pantalla (tocar una deuda en Recibos) entre con
  // ESTA misma animación en vez de una propia: un solo «así se cambia de sección» en la app.
  return enterDirRef;
}
function mcBindEdgeHaptics(root, blocked){
  let g=null, states=new WeakMap(), lastAt=-Infinity;
  // Un toque por arrastre: también la llegada al borde con el dedo puesto cuenta como el de ese gesto.
  const buzz=function(){ const a=vivo(); lastAt=performance.now(); if(g){ g.done=true; g.alto=g.el.scrollHeight; } mcEdgeHaptic(a); };
  /* ¿Lo que se mueve lo mueve un arrastre? El dedo ya ha recorrido MC_EDGE_ARRASTRE en vertical, sigue
     puesto o dura su inercia, y no ha habido un cambio de sección a mitad (ese recoloca la página él solo). */
  const vivo=function(){ return !!g&&g.arrastra&&g.at>=(mcTickHaptic.at||-Infinity); };
  // La inercia acaba tras 12 fotogramas sin scroll. En fotogramas y no en ms: con el móvil ocupado no se pinta, y el reloj la daría por muerta.
  const suelta=function(){
    stopPull();
    if(!g||!g.arrastra){ g=null; return; }
    const mio=g; mio.quieto=0;
    const mira=function(){ if(g!==mio) return; if(++mio.quieto>12) g=null; else requestAnimationFrame(mira); };
    requestAnimationFrame(mira);
  };
  const stopPull=function(){ if(g) g.pulling=false; };
  const end=function(){ stopPull(); g=null; };
  const boundary=function(el){
    const max=el.scrollHeight-el.clientHeight, y=el.scrollTop;
    return max>1?(y<=1?"top":y>=max-1?"bottom":null):null;
  };
  const scroller=function(target){
    // El calendario de Suscripciones solo se queda el dedo de lado (`data-cal`): de arriba abajo la página es la de siempre.
    if(!target||!target.closest||target.closest("[data-noswipe]:not([data-cal])")) return;
    for(let el=target;el&&el!==document.body;el=el.parentElement){
      const css=getComputedStyle(el);
      // La página nunca es un carrusel: el dibujo del calendario le asoma 6 px de lado y dejaba sin borde a todo Suscripciones.
      if(!el.classList.contains("page")&&!el.classList.contains("track-nativo")&&el.scrollWidth>el.clientWidth+4&&/^(auto|scroll)$/.test(css.overflowX)) return;
      if(el.scrollHeight<=el.clientHeight+1||!/^(auto|scroll)$/.test(css.overflowY)) continue;
      // Un scroller interior sin ola no debe delegar su borde en la página exterior.
      if(css.overscrollBehaviorY==="none"||(el.classList.contains("page")&&!el.classList.contains("page-scroll-host"))) return;
      return el;
    }
  };
  const quiet=function(){ return blocked()||mcReduced()||document.hidden; };
  const stateOf=function(el){
    let s=states.get(el);
    if(!s){ s={edge:boundary(el),latched:null,armed:!boundary(el)}; states.set(el,s); }
    return s;
  };
  const pulse=function(el,edge){
    const s=stateOf(el);
    if(s.latched===edge||quiet()) return;
    s.latched=edge; s.armed=false;
    buzz();
  };
  const scroll=function(e){
    if(e.target.classList&&e.target.classList.contains("track-nativo")&&!e.target.classList.contains("scroll-host-park")) return;
    const el=scroller(e.target);
    if(!el||el!==e.target) return;
    const s=stateOf(el),edge=boundary(el),max=el.scrollHeight-el.clientHeight,menos=max<s.max,mueve=vivo()&&g.el===el;
    s.max=max;
    if(mueve) g.quieto=0;
    // Si la lista se acorta sin arrastre (tocar un día), la página se queda al final sola: no ha llegado el dedo.
    if(quiet()||(menos&&!mueve)){ s.edge=edge; s.latched=edge; s.armed=false; return; }
    // El rebote de unos píxeles y otro touchstart no son una nueva llegada al mismo borde.
    const gap=Math.min(12,max/2);
    if((s.latched==="top"&&el.scrollTop>=gap)||(s.latched==="bottom"&&max-el.scrollTop>=gap)) s.latched=null;
    if(!edge&&!s.latched) s.armed=true;
    // Arrastrando no hace falta haber visto un punto intermedio: con el móvil ocupado, el primer aviso ya es el del borde.
    if(edge&&edge!==s.edge&&(s.armed||mueve)){
      // La lista ha crecido tras avisar y el mismo arrastre llega al final nuevo: sigue siendo un toque.
      if(mueve&&g.done&&el.scrollHeight>g.alto){ s.latched=edge; s.armed=false; }
      else pulse(el,edge);
    }
    s.edge=edge;
  };
  const start=function(e){
    end();
    if(!e.touches||e.touches.length!==1||quiet()) return;
    const el=scroller(e.target);
    if(!el) return;
    const t=e.touches[0], s=stateOf(el), max=el.scrollHeight-el.clientHeight;
    // La página es la misma en las tres secciones de Gastos: lo que quedó apuntado en la anterior no vale aquí.
    s.max=max; s.edge=boundary(el);
    if(s.latched&&(s.latched==="top"?el.scrollTop:max-el.scrollTop)>=Math.min(12,max/2)) s.latched=null;
    // segPull: Plan reclama este tirón desde arriba para cambiar de segmento (marca el evento).
    g={el:el,id:t.identifier,x:t.clientX,y:t.clientY,lastY:t.clientY,anchor:t.clientY,edge:s.edge,at:performance.now(),arrastra:false,pulling:false,segPull:!!e.mcSegPull};
  };
  const move=function(e){
    if(!g) return;
    if(!e.touches||e.touches.length!==1||e.touches[0].identifier!==g.id||blocked()){ end(); return; }
    // Inicio corta el rebote de arriba con preventDefault antes de fijar eje: ese movimiento se
    // salta, pero el gesto sigue siendo nuestro (antes lo soltábamos y arriba no vibraba nunca).
    if(e.defaultPrevented) return;
    const t=e.touches[0], dx=t.clientX-g.x, dy=t.clientY-g.y, step=t.clientY-g.lastY;
    g.lastY=t.clientY;
    if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)){ end(); return; }
    if(Math.abs(dy)>=MC_EDGE_ARRASTRE) g.arrastra=true;
    const edge=boundary(g.el);
    // Al aterrizar en el borde se empieza a contar desde allí: el recorrido de scroll no vale.
    if(!edge||edge!==g.edge){ stopPull(); g.edge=edge; g.anchor=t.clientY; g.peak=t.clientY; return; }
    /* Ronda 9: «son 2 vibraciones», la del segmento y otra hipersuave de llegar arriba. En el
       móvil el primer touchmove llega a unos 8 px; entre los 10 px de este empuje y los 12 en que
       Plan fija el eje (GEST_LEAD) había un hueco por el que el borde de arriba sonaba antes que
       el toque de segmento. Ese tirón no es un choque: es el gesto de Plan. */
    if(g.segPull&&edge==="top") return;
    const out=edge==="top"?1:-1;   // signo del empuje contra el borde
    if(step*out<0){
      stopPull(); g.anchor=t.clientY;
      // Volver atrás de verdad rearma: el siguiente empuje ya es otro gesto contra el borde.
      if(g.peak!=null&&(g.peak-t.clientY)*out>=MC_EDGE_REARM) g.done=false;
      return;
    }
    if(step*out>0) g.peak=t.clientY;
    if(Math.abs(dy)<=Math.abs(dx)*1.2) return;
    const outward=(t.clientY-g.anchor)*out;
    if(outward<10){ stopPull(); return; }
    if(g.pulling) return;
    g.pulling=true;
    pulse(g.el,edge);
    /* UNA vibración por arrastre contra el borde, nunca una ristra: «si mantengo el dedo y lo
       muevo vibra una locura, no de fuerza sino muchas veces» (ronda 7; la 5 repetía cada 8 px).
       Seguir tirando estando ya en el borde —también tras llegar por inercia— avisa al momento
       (ronda 3); otra solo tras soltar o tras volver atrás y empujar de nuevo. */
    if(!g.done&&!quiet()&&performance.now()-lastAt>=mcHapticTune().edgeEvery) buzz();
  };
  /* Ronda 10: «en Recibos, Deudas y Metas vibra al llegar al final, pero si sigues tirando no».
     Plan corta la propagación de su touchmove (para que el swipe de pestañas no se lo quede) y
     el tirón contra el borde nunca llegaba aquí; la llegada sí, porque esa va por `scroll`. Lo
     que vive bajo [data-edge-capture] se mira en la fase de captura, antes de que Plan lo corte. */
  /* Las hojas cortan sus toques igual (que el swipe de pestañas no se los quede): allí el arrastre no se veía y empujar abajo
     no vibraba nunca; con poco recorrido («Nueva meta», 29 px), ni llegar (barrido del 26/12/2026). */
  const HOJA=".v4-sheet,.bx-sheet,.mc-panel";
  const cerca=function(e,sel){ return e.target&&e.target.closest?e.target.closest(sel):null; };
  const startCapture=function(e){
    const hoja=cerca(e,HOJA);
    if(!hoja) return;
    e.mcEdgeSeen=true; start(e);
    if(g&&!hoja.contains(g.el)) g=null;                   // cabe entera: lo que se desliza es lo de detrás
    // Tirar hacia abajo desde arriba del todo es bajar la hoja, no un choque.
    if(g&&!hoja.matches(".mc-panel")) g.segPull=true;
  };
  const startBubble=function(e){ if(!e.mcEdgeSeen) start(e); };
  const moveCapture=function(e){ if(cerca(e,"[data-edge-capture],"+HOJA)){ e.mcEdgeSeen=true; move(e); } };
  const moveBubble=function(e){ if(!e.mcEdgeSeen) move(e); };
  // scroll no burbujea: captura también las llegadas de inercia después del touchend.
  const captura={touchstart:startCapture,touchmove:moveCapture,touchend:suelta,touchcancel:suelta,scroll:scroll};
  const burbuja={touchstart:startBubble,touchmove:moveBubble,visibilitychange:end};
  [[captura,true],[burbuja,false]].forEach(function(l){ Object.keys(l[0]).forEach(function(type){ root.addEventListener(type,l[0][type],{passive:true,capture:l[1]}); }); });
  return function(){ end(); states=new WeakMap(); [[captura,true],[burbuja,false]].forEach(function(l){ Object.keys(l[0]).forEach(function(type){ root.removeEventListener(type,l[0][type],l[1]); }); }); };
}
// Un solo objetivo: cambiar esta línea selecciona otra animación sin multiplicar disparos.
const MC_INICIO_HAPTIC={selector:".v42-cycle-draw",animation:"v42-cycle-draw"};
function mcInicioFillHaptic(e){
  const el=e.target;
  if(!el||!el.matches(MC_INICIO_HAPTIC.selector)||e.animationName!==MC_INICIO_HAPTIC.animation||e.elapsedTime!==0||mcReduced()||document.hidden) return;
  if(!window.__mcSplashGone&&document.getElementById("mc-load")) return;
  const page=el.closest(".page");
  if(!page||!page.classList.contains("page-scroll-host")) return;
  try{
    const animation=el.getAnimations().find(function(a){ return a.animationName===MC_INICIO_HAPTIC.animation; });
    if(!animation||animation.playState!=="running") return;
    const duration=animation.effect.getComputedTiming().duration;
    const seen=mcInicioFillHaptic.seen||(mcInicioFillHaptic.seen=new WeakSet());
    if(seen.has(animation)||!Number.isFinite(duration)||duration<=0) return;
    seen.add(animation);
    // animationstart sucede DESPUÉS del delay CSS y de la pausa del splash: sin segundo reloj.
    // Anillo vacío = nada que rellenar = silencio.
    const fraction=parseFloat(el.style&&el.style.getPropertyValue("--cycle-pct"))/100;
    if(!(fraction>0)) return;
    mcPlayCycle(duration,fraction);
  }catch(err){}
}

/* Iniciales del avatar, UNA regla para Inicio y Ajustes: cada sitio tenía la suya y la misma
   persona salía «EE» en Inicio y «E2» en Ajustes, o «MC» (el nombre viejo de la app) sin correo
   (auditoría de diseño 15/11/2026). Sin nombre se usa la parte del correo antes de la arroba. */
function avatarIniciales(nombre, email){
  let base=String(nombre||"").trim();
  if(!base){ const em=String(email||""); base=(em.indexOf("@")>0?em.split("@")[0]:em).replace(/[._-]+/g," ").trim(); }
  const partes=base.split(/\s+/).filter(Boolean);
  if(!partes.length) return "F";
  return (partes[0].charAt(0)+(partes.length>1?partes[1].charAt(0):"")).toUpperCase();
}

/* Sin una sola cuenta, inversión, bien ni deuda, «0,00 €» en grande no es una cifra:
   es una pantalla vacía que parece un saldo (auditoría de diseño 15/11/2026). Inicio y Cartera
   cambian la cifra por la salida: añadir la primera cuenta. Los gastos no cuentan: apuntar el primero
   no dice cuánto tienes, y el patrimonio pasaba a «0,00 €» (primer día, 13/12/2026). Con un banco
   conectado que aún no ha dado su saldo, la primera cuenta ya está: Inicio dice qué falta (22/12/2026). */
function mcSinNada(s){
  const vacio=function(k){ return !(s&&s[k]&&s[k].length); };
  return vacio("accounts")&&vacio("obAccounts")&&vacio("investments")&&vacio("assets")&&vacio("debts")&&!saldosSinLeer(s).length;
}
function abrirBancos(){ try{ window.dispatchEvent(new CustomEvent("mc-open-banks",{detail:{focus:null}})); }catch(e){} }
function PrimeraCuentaHero(){
  return React.createElement("div",{className:"v4-first-acc","data-testid":"hero-first-acc"},
    React.createElement("div",{className:"v4-first-acc-t serif","data-tour":"hero-amt"}, t("v4_net_first_acc")),
    React.createElement("button",{type:"button",className:"btn btn-primary",onClick:function(){
      abrirBancos();
    }}, t("v4_noup_cta")));
}

/* Cifra con transición compartida (B2). Ya NO cuenta desde 0: mientras la pestaña entraba
   deslizándose (`ready` aún en false) Cartera pintaba «0,00 €», y en «Tus recibos» quien tocaba un
   grupo antes de los 950 ms se quedaba viendo una cifra a medias (1518,65 por 1526,87, vídeo de la
   beta 4.26.150). Un número que no es el real es peor que no animar (AGENTS §1): se pinta la cifra
   real desde el primer frame y solo se anima el paso de un valor real a otro mientras se mira. */
function useCountUp(target, ready){
  /* Un objetivo que no es un número (un `undefined` a medio cargar, un texto) dejaba la cifra en
     NaN («NaN €») y no volvía sola: el siguiente paso partía de NaN (UX-17). Sale 0, como un
     objetivo vacío. */
  const cifraFinita=function(x){ const n=+(x||0); return isFinite(n)?n:0; };
  const tgt0=cifraFinita(target);
  const [shown,setShown]=useState(tgt0);
  const rafRef=useRef(0);
  const shownRef=useRef(tgt0);
  useEffect(function(){
    const tgt=cifraFinita(target);
    cancelAnimationFrame(rafRef.current);
    // Oculta, sin movimiento o ya en su sitio: la cifra salta a su valor real.
    if(!ready||mcReduced()||shownRef.current===tgt){
      shownRef.current=tgt; setShown(tgt);
      return undefined;
    }
    /* iOS cuenta igual que Android, sin rama propia (08/12/2026). Se probó que en iOS la cifra
       llegara ya hecha y entrara subiendo (WAAPI, como el «numericText» de Apple), y el dueño la
       quiso «como en Android»: Inicio es la referencia y el contador forma parte de ella. */
    let cancelado=false;
    const start=shownRef.current;
    const t0=performance.now(), dur=950;
    const ease=function(x){ return 1-Math.pow(1-x,3); };
    const step=function(now){
      if(cancelado) return;
      // El `now` del primer frame puede ser anterior al performance.now() de arriba: sin el suelo en 0,
      // p sale negativo y la cifra arranca POR DEBAJO de donde estaba (e2e B2: 4315 en vez de ≥4321).
      const p=Math.min(1,Math.max(0,(now-t0)/dur));
      // Al final, el objetivo exacto: `start+(tgt-start)*1` puede quedarse a un pelo por la coma
      // flotante y la cifra en reposo no coincidiría con la del resto de la app.
      const v=p>=1?tgt:start+(tgt-start)*ease(p);
      shownRef.current=v;
      setShown(v);
      if(p<1) rafRef.current=requestAnimationFrame(step);
    };
    rafRef.current=requestAnimationFrame(step);
    return function(){ cancelado=true; cancelAnimationFrame(rafRef.current); };
  },[target, ready]);
  // Oculta, el render ya lleva el valor real aunque el efecto aún no haya corrido.
  return ready?shown:cifraFinita(target);
}

/* QUÉ CIERRES SE GUARDAN HOY: una fila por cuenta, con la MISMA clave con la que luego se leen
   (`accountOrderKeyOf`: la gráfica de Inicio y la ficha de la cuenta). Antes la clave se montaba
   aquí aparte y dos cuentas podían compartirla (dos de banco sin identificador daban ambas
   «ob:undefined»): cada una pisaba el cierre de la otra, el efecto veía siempre una diferencia y
   la app se quedaba renderizando sin parar, con el estado reescrito en disco cada 400 ms y las
   pestañas sin cambiar (auditoría 14/11/2026).
   - Cuenta sin identificador: no deja cierre. No se sabría de quién es ni se podría leer luego.
   - Dos cuentas con la misma clave: no deja cierre NINGUNA. Elegir una sería guardar el saldo
     de la otra a su nombre; lo que ya hubiera bajo esa clave se queda como estaba.
   - Saldo que no se sabe (sin número, divisa sin cambio, o que el banco nunca ha dado): no se
     apunta un cero en su lugar.
   En los tres casos la cuenta sigue contando HOY con su saldo vivo; solo deja de tener pasado. */
function accountBalanceRows(state, shownAcc){
  const veces={}, rows=[];
  const add=function(item, kind, value){
    const key=accountOrderKeyOf(item,kind);
    veces[key]=(veces[key]||0)+1;
    if(key==="ob:"||key==="acc:"||typeof value!=="number"||!Number.isFinite(value)) return;
    rows.push({key:key,value:value});
  };
  ((state&&state.accounts)||[]).forEach(function(a){ add(a,"account",cuentaSinLeer(a)?null:+Number(shownAcc(a)).toFixed(2)); });
  ((state&&state.obAccounts)||[]).forEach(function(o){
    add(o,"ob",typeof o.value==="number"?toEurAmt(o.value,o.cur||"EUR",state):null);
  });
  return rows.filter(function(r){ return veces[r.key]===1; });
}
/* DOS MÓVILES A CADA LADO DE LA MEDIANOCHE (22/12/2026). Solo se miraba el último punto: con el del 24
   ya puesto por el otro móvil, el que seguía en el 23 añadía otro 23 detrás, y los dos se respondían sin
   parar (20 subidas en vez de 4) pisando el cierre del 23. Cada móvil escribe solo su día y en su sitio.
   `luego` es el día que será aquí dentro de una hora: si el posterior cabe ahí, el otro ya cruzó la
   medianoche, y la cifra que él ya apuntó en su día es un eco que no pisa el cierre de la víspera. Una
   distinta es de aquí (corregida a mano, un gasto) y se guarda. Un posterior más lejano lo puso un reloj
   adelantado: no congela los días de los demás (23/12/2026). */
function recordAccountBalances(hist, day, rows, luego){
  var out=hist||{}, changed=false;
  (rows||[]).forEach(function(r){
    if(!r.key||typeof r.value!=="number"||!Number.isFinite(r.value)) return;
    const prev=out[r.key]||[], last=prev[prev.length-1];
    if(last&&last.day===day&&last.value===r.value) return;
    const tarde=last&&last.day>day, mio=tarde&&prev.find(function(p){ return p&&p.day===day; });
    if(mio&&(mio.value===r.value||last.day<=luego&&last.value===r.value)) return;
    if(!changed){ out=Object.assign({},out); changed=true; }
    const list=prev.filter(function(p){ return p&&p.day&&p.day!==day&&typeof p.value==="number"&&Number.isFinite(p.value); });
    list.push({day:day,value:r.value});
    if(tarde) list.sort(function(a,b){ return a.day<b.day?-1:1; });
    out[r.key]=list.slice(-400);
  });
  return out;
}
// Base de «este mes» en el historial de saldos de una cuenta. `recordAccountBalances` pisa el
// punto de cada día con el último saldo visto, así que el punto del día 1 es el CIERRE del 1,
// no el arranque del mes: TR enseñaba «↓ 424,59 € este mes» yendo +101,24 € desde el cierre
// de noviembre (2/12/2026). La base es el último cierre ANTERIOR al día 1; si la cuenta no
// tiene historia de antes, el primer punto del mes y `desde` dice de qué día se cuenta.
function accountMonthBase(list, today){
  const d=today||new Date(), mesKey=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-01";
  let antes=null, delMes=null;
  (list||[]).forEach(function(p){
    if(!p||typeof p.day!=="string"||!Number.isFinite(Number(p.value))) return;
    if(p.day<mesKey){ if(!antes||p.day>=antes.day) antes=p; }
    else if(p.day.slice(0,7)===mesKey.slice(0,7)&&(!delMes||p.day<delMes.day)) delMes=p;
  });
  if(antes) return {value:Number(antes.value), day:antes.day, desde:null};
  if(delMes) return {value:Number(delMes.value), day:delMes.day, desde:delMes.day};
  return null;
}
// Las fotos de bancos desacompasados inventaban pérdidas de traspasos. El total de hoy
// se recorre hacia atrás con flujos; sólo las cuentas manuales sin movimientos usan escalones.
function recordAssetValues(history, day, assets, previous, bornId){
  let out=history||{},changed=false;
  const by={};(assets||[]).forEach(function(a){if(a.id&&Number.isFinite(a.value))by[a.id]=a;});
  const ids=new Set(Object.keys(out));Object.keys(by).forEach(function(id){ids.add(id);});
  (previous||[]).forEach(function(a){if(a.id)ids.add(String(a.id));});
  ids.forEach(function(id){
    const list=out[id]||[],last=list[list.length-1],a=by[id],value=a?a.value:0;
    if(last&&last.value===value)return;
    // La llegada de una lista tras reinstalar no acredita una compra: sólo Guardar
    // en Bienes puede marcar el alta. El montaje tampoco inventa una revaloración.
    const born=!!a&&bornId!=null&&String(bornId)===id,prior=(previous||[]).find(function(p){return String(p.id)===id;});
    if(!last&&!born&&(!prior||prior.value===value))return;
    const point={day:day,value:value};if(born||(last&&last.day===day&&last.born))point.born=true;
    const kept=list.filter(function(p){return p&&p.day<day&&Number.isFinite(p.value);});
    // Revalorar un bien heredado sin escalones dejaba el valor nuevo como primer dato y la
    // gráfica de Inicio se reiniciaba ese día. El valor anterior sí se conoce al guardar:
    // queda anotado la víspera como `legacy` y se mantiene hacia atrás (revisión 13/10).
    if(!last&&!born&&prior&&Number.isFinite(prior.value))
      kept.push({day:new Date(Date.parse(day+"T12:00:00Z")-864e5).toISOString().slice(0,10),value:prior.value,legacy:true});
    const next=kept.slice(-399).concat(point);
    if(!changed){out=Object.assign({},out);changed=true;}out[id]=next;
  });
  return changed?out:history;
}
function netWorthDay(nowMs){
  // La serie etiqueta movimientos en Madrid; «hoy» no puede cerrarla un día antes en UTC.
  const p=madridYmdParts(nowMs==null?Date.now():nowMs);
  return p.ym+"-"+String(p.d).padStart(2,"0");
}
/* La deuda de un día pasado solo depende de las deudas y de hoy: se guarda por lista entre
   llamadas. La serie la pide para cada día de tres años cada vez que cambia un gasto, y las deudas
   no han cambiado (14/11/2026). Otra lista, otro «hoy» u otro contenido empiezan de cero: la firma
   lleva las deudas enteras, así que tampoco se fía de que nadie cambie una en el sitio (hoy no lo
   hace nadie, pero esta caché sobrevive a los cambios de gastos y un despiste futuro dejaría la
   deuda de la gráfica vieja; revisión de dinero, 15/11/2026). */
const _nwDebtDays=new WeakMap();
function netWorthDebtPolicy(state, today, current){
  const parts=today.split("-").map(Number), month=parts[0]*12+parts[1]-1;
  const debts=state.debts||[], notes=[];
  // El nacimiento no cambia entre días de la misma política: validarlo dentro de at()
  // repetía parseo y formato por cada punto. Cada fila conserva su fecha, aunque repita id.
  const startDays=debts.map(function(d){ return d.months!=null&&netWorthPointOk(d.startDay,0,"9999-12-31")?d.startDay:null; });
  // Hacia atrás se deshace el cuadro de cuotas que debtBalance aplica hacia delante: saldo de
  // entonces = saldo de hoy + la amortización de cada cargo entre esa fecha y hoy, contado por
  // el día de cuota. Así el día de la cuota la gráfica solo baja los intereses y el último punto
  // es el saldo que pinta la app, también si el cargo de este mes aún no ha pasado.
  const rebuilt=function(d){ return d.months==null&&debtAmort(d)>0&&Number(d.value)>0.005&&!d.settledAt; };
  // El tipo se teclea a mano: «2,5» vale como 2.5 y un tipo cuyos intereses de un mes igualan o
  // superan la cuota (la coma olvidada) no se aplica: la deuda crecería hacia delante y la gráfica
  // inventaría una caída enorme en un mes (revisión 14/10). La «i» lo dice. El tipo sale de `debtTipoMes`,
  // el mismo con el que `debtBalance` baja el saldo.
  const rateOf=function(d){ const rate=debtTipoMes(d); return {rate:rate,bad:!rate&&debtInteres(d)>0}; };
  const at=function(d,day,startDay){
    // Una fecha de referencia explícita no pone la deuda a cero antes: con una hipoteca sellada
    // al darla de alta inflaría el patrimonio anterior en todo su principal (revisión 13/10).
    // Antes de la fecha se mantiene el saldo (o su cuadro, como las demás).
    // El día de cuota de CADA mes (un 31 cobra el 30 en noviembre), como `debtCuotasDesdeAncla`:
    // si no, el último punto no sería el saldo que pinta la app (DIN-05).
    const p=day.split("-").map(Number), charge=debtChargeDay(d,parts[0],parts[1]), chargeP=debtChargeDay(d,p[0],p[1]);
    const anchor=typeof d.asOf==="number"?d.asOf:month;
    // Las altas nuevas acreditan el día real, distinto de la primera cuota. Las anteriores
    // sólo conocen el mes; asOf también se migra/reancla y nunca acredita el nacimiento.
    if(startDay!=null){
      if(day<startDay) return 0;
    }else{
      if(d.months!=null&&Number.isInteger(d.startMonth)&&p[0]*12+p[1]-1<d.startMonth) return 0;
    }
    const paidToday=(month-anchor)+(d.months!=null&&charge<=parts[2]?1:0);
    const between=(month+(charge<=parts[2]?1:0))-((p[0]*12+p[1]-1)+(chargeP<=p[2]?1:0));
    let n=paidToday-between;
    // Con plazo, antes de la primera cuota del mes inicial se debe el saldo ancla.
    // Sin plazo, la hipoteca o el préstamo existían ya; sin cuota o liquidada, se mantiene.
    if(d.months!=null||!rebuilt(d)) n=Math.max(0,n);
    let value=Number(d.value)-debtAmort(d)*n;
    // Con tipo de interés, no toda la cuota es capital: cada mes hacia atrás se deshace
    // «saldo × (1 + tipo/12) − cuota», así la gráfica resta los intereses (antes contaba
    // la cuota entera como capital y la deuda bajaba de más cada mes; revisión 14/10). Sólo
    // hipotecas y préstamos sin plazo, que son los que se reconstruyen hacia atrás; sin tipo
    // se queda la cuota entera y la «i» lo dice. Con un `amort` propio manda ese capital.
    // Desde el ancla, el cuadro de `debtBalance`; antes de ella, se deshace partiendo de su saldo.
    const rate=rateOf(d).rate;
    if(rate){
      const desdeAncla=Math.max(0,paidToday)-between;
      value=desdeAncla>=0||!rebuilt(d)?debtBalanceAfter(d,Math.max(0,desdeAncla)):Number(d.value);
      if(rebuilt(d)) for(let k=desdeAncla;k<0;k++) value=(value+Number(d.monthly))/(1+rate);
    }
    // Con plazo, el mismo cuadro que `debtBalance`: tope de n cuotas y la última con el redondeo
    // (sin él, 600,03 en 12 se quedaba en 0,03 y pasado el plazo seguía bajando; revisión 15/11/2026).
    if(d.months!=null) value=debtBalanceAfter(d,n);
    if(n<0&&d.original>0) value=Math.min(value,Math.max(Number(d.original),Number(d.value)));
    return Math.max(0,value);
  };
  debts.forEach(function(d){
    // El ancla mensual de una hipoteca o un préstamo dados de alta (o con el saldo corregido)
    // antes de esta versión no dice cuándo nació: antes recortaba la serie a hoy y dejaba Inicio
    // sin gráfica (13/10). Se reconstruye por cuotas y se declara en la «i».
    const estimated=debtAmort(d)>0&&Number(d.value)>0.005&&!d.settledAt;
    notes.push({kind:"debt",name:d.name,estimated:estimated,constant:!estimated,noRate:estimated&&rebuilt(d)&&d.amort==null&&debtAprNum(d)==null,badRate:estimated&&rebuilt(d)&&rateOf(d).bad});
  });
  const sum=function(day){ return debts.reduce(function(n,d,i){ return n+at(d,day,startDays[i]); },0); };
  const value=current!=null?current:sum(today);
  const sig=today+"|"+JSON.stringify(debts);
  let days=_nwDebtDays.get(debts);
  if(!days||days.sig!==sig){ days={sig:sig,by:new Map()}; _nwDebtDays.set(debts,days); }
  const past=function(day){ let v=days.by.get(day); if(v===undefined){ v=sum(day); days.by.set(day,v); } return v; };
  return {current:value,notes:notes,timingUnknown:debts.some(function(d){return d.months==null&&!(dayOf(d)>0);}),at:function(day){ return day===today?value:past(day); }};
}
/* LOS AJUSTES QUE DE VERDAD LEEN LA SERIE DE PATRIMONIO Y EL PRESUPUESTO DE INICIO (20/10/2026).
   Dependían de `state.settings` entero, así que cualquier toque en Ajustes (contraste, idioma,
   tamaño de letra…) hacía que Inicio, montado detrás, recorriera otra vez todo el histórico:
   ~240 ms por cambio con 8.000 gastos a CPU×6, y el último caía justo al llegar a Cartera
   («hago cosas en Ajustes, voy a Tus cuentas y pega un tirón»). Ahora dependen solo de los campos
   que leen ellas y sus auxiliares. ⚠ Si una de ellas (o algo a lo que llamen) empieza a leer otro
   ajuste, va aquí o la cifra se quedará vieja: lo vigila `tests/inicio-deps-ajustes.test.mjs`,
   que recorre el código y además ejecuta las dos con los ajustes espiados. */
const NET_WORTH_SETTINGS=["accountListOrder","accountShare","accountShareLegacy","brokersOn","expenseBanks","obHidden","profile"];
const BUDGET_SETTINGS=["budgetCycle","expenseBanks","gTotalMode","profile"];
function settingsDeps(settings, keys){
  const s=settings||{};
  return keys.map(function(k){ return s[k]; });
}
/* Y LOS CAMPOS DEL ESTADO QUE LEEN (revisión independiente, 20/10/2026). Antes cualquier toque en
   Ajustes lo repintaba todo y tapaba los que faltaban en la lista a mano (recibos borrados,
   «no es este recibo», bancos descartados, Hogar…); con las dependencias estrechas un hueco así
   sería una cifra vieja. Se declaran todos los que leen ellas y su cierre de llamadas, y el
   guardián (`tests/inicio-deps-ajustes.test.mjs`) muta cada uno y busca los que falten.
   `accountBalanceHistory` y `settings` van aparte (`netWorthHistoryKey`, `settingsDeps`).
   `trRecompensas` (4.26.237): el libro de avisos de TR decide qué Round up sigue pendiente y suma
   al patrimonio de hoy (`rewardsPending`); sin declararlo, elegir destino dejaba la gráfica vieja.
   `catOverrides` (#342, 02/12/2026): la serie casa los traspasos con la regla de Gastos
   (`traspasoPropioDerivado`), que mira si él marcó «otros» para ese comercio.
   `gemelos` (23/12/2026): la respuesta de «¿Es la misma nómina?» mira ahí si una fila se borró.
   `obBalAt` (26/12/2026): el saldo devuelve la cuota que resta dos veces según cuándo se leyó (`lecturaDeSuSaldo`).
   `cuotaNo` (27/12/2026): lo que él marcó «no es una cuota» no prueba que la adelantada lo sea (`cuotaAdelantadaDeVerdad`). */
const NET_WORTH_STATE=["_historyOwner","accounts","aportaciones","assetValueHistory","assets","bankDismissed","bankTx","catOverrides","cierreDesde","cuotaAlias","cuotaMano","cuotaNo","debts","deleted","expenses","fixed","flows","fx","fxRates","gemelos","invHistory","investments","lastTrCash","lastTrSync","obAbsorbedConfirmed","obAbsorbedPending","obAccounts","obBalAt","obSinSaldo","oneoffs","reciboBorrado","reciboNo","shared","trAnchor","trRecompensas","trasAbonoDesde"];
const BUDGET_STATE=["_historyOwner","accounts","bankTx","budget","catOverrides","cuotaAlias","cuotaMano","cuotaNo","debts","deleted","expenses","fixed","flows","gemelos","obAbsorbedConfirmed","obAbsorbedPending","oneoffs","reciboBorrado","reciboNo","reservaLog"];
// Lo que además de gastos y cuentas lee quien pregunta si un cargo es de un recibo (`expenseBucket`, `expenseCountsBudget`): va en los memos que llegan ahí.
const RECIBO_STATE=["bankTx","catOverrides","cuotaAlias","cuotaMano","debts","fixed","flows","gemelos","oneoffs","reciboBorrado","reciboNo"];
function stateDeps(state, keys){
  const s=state||{};
  return keys.map(function(k){ return s[k]; });
}
// Un punto de histórico vale para la serie solo si `clean` (dentro de `netWorthSeries`) lo acepta.
function netWorthPointOk(d, v, today){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d||"")||typeof v!=="number"||!Number.isFinite(v)||d>today) return false;
  const ms=Date.parse(d+"T12:00:00Z");
  const utc=netWorthPointOk.utc||(netWorthPointOk.utc=new Intl.DateTimeFormat("en-CA",{timeZone:"UTC",year:"numeric",month:"2-digit",day:"2-digit"}));
  return Number.isFinite(ms)&&mcIsoDe(utc,ms)===d;
}
/* EL CIERRE DE HOY NO MUEVE LA SERIE (20/10/2026). «Tus cuentas» guarda el saldo de hoy cada vez
   que cambia (`recordAccountBalances`); con un gasto nuevo eso reescribía `accountBalanceHistory`
   y la serie entera se recalculaba por segunda vez seguida (~245 ms con 8.000 gastos), encima
   del recálculo por el propio gasto. En la serie, el punto de HOY de una cuenta que ya tiene
   cierres anteriores no se usa: hoy sale de los saldos vivos y los días pasados no lo ven. Solo
   cuenta cuando es el PRIMER cierre de esa cuenta (marca dónde empieza y su valor de antes).
   Esta clave recoge exactamente eso, más si alguna lista tiene más de un punto (`fresh`). */
const _nwHistKeys=new WeakMap();
function netWorthHistoryKey(hist, today){
  if(!hist) return "";
  const hit=_nwHistKeys.get(hist);
  if(hit&&hit.today===today) return hit.key;
  const out={}; let varios=false;
  Object.keys(hist).forEach(function(k){
    const list=Array.isArray(hist[k])?hist[k]:[];
    if(list.length>1) varios=true;
    const antes=list.some(function(p){ return p&&p.day<today&&netWorthPointOk(p.day,p.value,today); });
    out[k]=antes?list.filter(function(p){ return !(p&&p.day===today); }):list;
  });
  const key=(varios?"1":"0")+JSON.stringify(out);
  _nwHistKeys.set(hist,{today:today,key:key});
  return key;
}
function netWorthSeries(state, options){
  options=options||{};
  const today=options.today||netWorthDay();
  const deps=[today,options.liquid,options.invested,options.debtTotal,netWorthHistoryKey(state.accountBalanceHistory,today),
    options.balanceInputs&&options.balanceInputs.paidNetByBank,options.balanceInputs&&options.balanceInputs.spentByBank]
    .concat(stateDeps(state,NET_WORTH_STATE),settingsDeps(state.settings,NET_WORTH_SETTINGS));
  const cache=netWorthSeries.cache||(netWorthSeries.cache=[]);
  const hit=cache.find(function(c){ return c.deps.every(function(v,i){ return v===deps[i]; }); });
  if(hit) return hit.series;
  const gaps=[], out=[];
  const done=function(){ out.coverage=gaps;out.fresh=!(state.expenses||[]).length&&!Object.values(state.accountBalanceHistory||{}).some(function(a){return a.length>1;})&&(state.invHistory||[]).length<2;cache.unshift({deps:deps,series:out});cache.length=Math.min(cache.length,4);return out; };
  /* FALTA EL SALDO DE UNA CUENTA CONECTADA (22/12/2026): el hueco se dice siempre, y con él la
     pantalla no compara con el mes pasado. `unknown` (tampoco hay total) si no se conoce ninguno.
     La serie se vacía si no se conoce ninguno o si falta el de una cuenta CON uso: a ese cero se le
     sumaban sus gastos hacia atrás y salía una caída que no hubo. La que aún no tiene uso no está en
     las filas de abajo ni mueve sus días: la gráfica de las demás es la de siempre. */
  const ninguno=ningunSaldoLeido(state);
  if(saldosSinLeer(state).length) gaps.push({kind:"balance",sinLeer:true,unknown:ninguno});
  if(ninguno||(state.accounts||[]).some(cuentaSinLeer)) return done();
  const utcFmt=netWorthSeries.utcFmt||(netWorthSeries.utcFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"UTC",year:"numeric",month:"2-digit",day:"2-digit"}));
  const fmt=netWorthSeries.fmt||(netWorthSeries.fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}));
  const clean=function(list,day,value){
    const by={};
    (list||[]).forEach(function(p){
      const d=p&&p[day],v=p&&p[value];
      if(netWorthPointOk(d,v,today)) by[d]=Object.assign({},p,{day:d,value:v});
    });
    return Object.keys(by).sort().map(function(d){ return by[d]; });
  };
  const rows=accountRowsInOrder(state), owned=Object.create(null), hist=state.accountBalanceHistory||{}, repetida=Object.create(null);
  // Contadas sobre las listas, no sobre `rows`: con un orden guardado, dos filas con la misma clave se quedan en una.
  {const n={};(state.accounts||[]).forEach(function(a){ const k=accountOrderKeyOf(a,"account");n[k]=(n[k]||0)+1; });
   (state.obAccounts||[]).forEach(function(o){ const k=accountOrderKeyOf(o,"ob");n[k]=(n[k]||0)+1; });
   Object.keys(n).forEach(function(k){ if(n[k]>1) repetida[k]=true; });}
  const ins=options.balanceInputs?Object.assign({},options.balanceInputs,{roundup:options.balanceInputs.roundupThisMonth,monthlyInvest:options.balanceInputs.monthlyInvestThisMonth}):insumosSaldoGasto(state);
  rows.forEach(function(r){ if(r.item.ent) owned[r.item.ent]=true; });
  // Solo cuenta su parte de cada cuenta (`accountShareOf`): el saldo de hoy, sus cierres y sus
  // movimientos. Sin parte puesta el factor es 1 y la serie sale idéntica al céntimo.
  const shares=rows.map(function(r){ return accountShareOf(state,r.item,r.kind); });
  const values=rows.map(function(r,i){
    if(typeof r.item.value!=="number"||!Number.isFinite(r.item.value)) return null;
    const v=r.kind==="ob"?toEurAmt(r.item.value,r.item.cur||"EUR",state):saldoCuentaMostrada(r.item,ins);
    return typeof v==="number"&&shares[i]!==1?v*shares[i]:v;
  });
  if(values.some(function(v){ return typeof v!=="number"||!Number.isFinite(v); })){
    gaps.push({kind:"balance",unknown:true,name:rows.filter(function(r,i){ return values[i]==null; }).map(function(r){ return r.item.name||r.item.ent; }).join(", ")});return done();
  }
  /* De qué cuenta salió cada movimiento: los nuevos de Open Banking guardan la suya (`obAcc`). Los
     de antes no, y un banco con dos cuentas a partes distintas (la personal al 100 % y la conjunta
     al 50 % en Revolut) no deja saber a cuál aplicar: ahí cuentan enteros, como siempre, y la «i»
     lo dice. Repartirlos por saldo sería inventar (con las dos a cero ni siquiera hay saldo). Si
     todas las cuentas del banco tienen la misma parte, esa vale para todos sus movimientos. */
  const byBank={}, unsplit={}, decided={};
  rows.forEach(function(r,i){ if(r.item.ent) (byBank[r.item.ent]||(byBank[r.item.ent]=[])).push({r:r,s:shares[i]}); });
  /* Lo que él decidió para los movimientos viejos sin cuenta de ese banco (`accountLegacyFor`):
     «son de esta cuenta» les pone la parte de esa cuenta; «no son de esta» los deja entre las
     demás, y si todas ellas tienen la misma parte, esa. Solo hasta el día en que lo decidió: lo
     que entre después sin cuenta no lo ha visto. */
  const legacy=(state.settings||{}).accountShareLegacy||{};
  const factorOf=function(e,bank,day){
    let list=byBank[bank];
    if(e.obAcc){ const hit=list.find(function(x){ return accountOwnsMovement(x.r.item,x.r.kind,e.obAcc); }); if(hit) return hit.s; }
    const dec=!e.obAcc&&legacy[bank];
    if(dec&&day<=dec.day){
      const mine=function(x){ return accountShareKey(x.r.item,x.r.kind)===dec.key; };
      const hit=list.find(mine);
      if(hit) decided[bank]=true;
      if(hit&&!dec.no) return hit.s;
      if(hit&&list.length>1) list=list.filter(function(x){ return !mine(x); });
    }
    if(list.every(function(x){ return x.s===list[0].s; })) return list[0].s;
    // Un apunte a cero no mueve nada que haya que separar: no avisa.
    if(e.amount) unsplit[bank]=true; return 1;
  };
  const del=expenseDeletedSet(state), entries=[], byAmount={}, firstByBank={}, hours={};
  /* LO QUE SALE SOLO DE LA FECHA Y DEL COMERCIO DE UNA FILA SE GUARDA ENTRE LLAMADAS (14/11/2026).
     Apuntar un gasto cambia `state.expenses` y la serie se rehace entera: con 6.300 gastos, 263 ms
     con la CPU a ×6 por cada apunte, y más de la mitad se iba en volver a sacar de cada fila su
     instante, su día de Madrid y si el comercio es un cajero. Nada de eso depende del resto del
     estado ni de hoy. Se guarda por fila (el objeto) junto a la fecha y el comercio con que se
     calculó: una fila nueva o editada es otro objeto y se calcula, y si alguien cambiara una en el
     sitio, la fecha o el comercio dejarían de coincidir y se rehace. Todo lo demás (borrados,
     bancos, partes, traspasos, importes) se sigue calculando en cada llamada, como siempre.
     Lo vigila `tests/patrimonio-serie-oraculo.test.mjs` contra la función de antes, al céntimo. */
  const memo=netWorthSeries.rows||(netWorthSeries.rows=new WeakMap());
  (state.expenses||[]).forEach(function(e){
    if(!e||e.possibleDup||expenseIsTombstoned(e,del)||typeof e.amount!=="number"||!Number.isFinite(e.amount)||
      (e.status&&String(e.status).toUpperCase()!=="BOOK")) return;
    const bank=expenseBankOf(e);if(!owned[bank]) return;
    let m=memo.get(e);
    // Una fecha sin zona («2026-11-10T23:30:00», «10/11/2026») se lee en la hora del móvil: si el
    // móvil cambia de zona con la app abierta (de viaje), su instante es otro y la entrada no vale.
    // `off` es el desfase que tenía ese instante al calcularla; con zona en la fecha, null.
    if(!m||m.date!==e.date||m.merchant!==e.merchant||(m.off!==null&&new Date(m.ms).getTimezoneOffset()!==m.off)){
      const raw=String(e.date||"").trim(),ms=/^\d{4}-\d{2}-\d{2}/.test(raw)?Date.parse(raw):_pdMs(raw);
      m={date:e.date,merchant:e.merchant,ms:ms,day:"",civil:0,atm:false,off:null};
      if(Number.isFinite(ms)){
        if(!/^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d{2}:?\d{2}))?$/i.test(raw)) m.off=new Date(ms).getTimezoneOffset();
        const hour=Math.floor(ms/3600000),bounds=hours[hour]||(hours[hour]=[mcIsoDe(fmt,hour*3600000),mcIsoDe(fmt,hour*3600000+3599999)]);
        m.day=bounds[0]===bounds[1]?bounds[0]:mcIsoDe(fmt,ms);m.civil=Date.parse(m.day)/864e5;m.atm=isAtmWithdrawal(e.merchant);
      }
      memo.set(e,m);
    }
    const ms=m.ms,day=m.day;
    if(!Number.isFinite(ms)||day>today) return;
    // La confirmación de Gastos acredita el cajero aunque el banco use otro concepto.
    const row={expense:e,bank:bank,day:day,civil:m.civil,ms:ms,cents:Math.round(e.amount*100),f:factorOf(e,bank,day),atm:e.amount>0&&(e.withdrawalConfirmedAt||m.atm)};entries.push(row);
    if(!firstByBank[bank]||day<firstByBank[bank]) firstByBank[bank]=day;
    if(row.cents){const key=Math.abs(row.cents);(byAmount[key]||(byAmount[key]=[])).push(row);}
  });
  // La categoría sola no acredita un traspaso propio: dos patas únicas, opuestas,
  // en bancos presentes y cercanas. Repetir el importe meses después no vuelve ambiguo ese par.
  Object.keys(byAmount).forEach(function(key){
    const all=byAmount[key];if(!all.some(p=>p.cents<0))return;
    /* #342 (02/12/2026): primero los pares que ya reconoce Gastos (`traspasoPropioDerivado`, 08), con
       su misma ventana y su mismo día. Aquí había otro emparejado que exigía «traspaso» en una pata:
       la llegada de TR en «ingreso» con la salida en «otros» era traspaso en Gastos y en Mi ciclo, y
       la gráfica pintaba 2.050 € de más el día que el dinero estaba en las dos cuentas. Una sola
       regla; si en la serie el par no sale único, sigue el emparejado de siempre. */
    const der=all.filter(p=>traspasoPropioDerivado(p.expense,state));
    der.forEach(function(a){
      if(a.mate)return;
      const b=der.filter(p=>p!==a&&!p.mate&&p.bank!==a.bank&&p.cents===-a.cents&&Math.abs(diaCivilDe(p.expense)-diaCivilDe(a.expense))<=TRASPASO_VENTANA_DIAS);
      if(b.length!==1)return;
      a.ownTransfer=b[0].bank;b[0].ownTransfer=a.bank;a.mate=b[0];b[0].mate=a;
    });
    const group=der.length?all.filter(p=>!p.mate):all;
    const hinted=group.filter(p=>p.expense.category==="traspaso");if(!hinted.length)return;
    group.sort((a,b)=>a.ms-b.ms);const mates=new Map();
    hinted.forEach(a=>{
      // Son tres días civiles de Madrid: el cambio horario y la hora del apunte
      // no adelantan ni retrasan el límite de la contrapartida (14/10).
      const from=a.civil-3,to=from+6;
      let low=0,high=group.length;
      while(low<high){const mid=(low+high)>>1;if(group[mid].civil<from)low=mid+1;else high=mid;}
      for(let i=low;i<group.length&&group[i].civil<=to;i++){
        const b=group[i],cat=b.expense.category;
        // Dentro del mismo banco solo hay par si las dos patas dicen su cuenta y son distintas (de
        // la personal a la conjunta): con la misma parte sigue neutro, como antes sin par.
        const sameAcc=a.bank===b.bank&&!(a.expense.obAcc&&b.expense.obAcc&&a.expense.obAcc!==b.expense.obAcc);
        if(sameAcc||a.cents!==-b.cents||(cat&&cat!=="traspaso"&&cat!=="otros"))continue;
        // Una entrada bancaria del mismo importe no acredita los billetes del cajero.
        if(a.atm&&!isEfectivoEnt(b.bank)||b.atm&&!isEfectivoEnt(a.bank))continue;
        const ar=a.expense.transferId,br=b.expense.transferId;if(ar&&br&&ar!==br)continue;
        if(!mates.has(a))mates.set(a,new Set());if(!mates.has(b))mates.set(b,new Set());
        mates.get(a).add(b);mates.get(b).add(a);
      }
    });
    mates.forEach(function(list,a){if(list.size!==1)return;const b=Array.from(list)[0];if(mates.get(b).size===1){a.ownTransfer=b.bank;b.ownTransfer=a.bank;a.mate=b;b.mate=a;}});
  });
  // Emparejados los traspasos con el importe entero, cada movimiento pesa ya su parte.
  entries.forEach(function(row){ if(row.f!==1) row.cents=Math.round(row.expense.amount*100*row.f); });
  const manual=[], flowBanks={}, later=[];
  let first="";
  rows.forEach(function(r,i){
    const bank=r.item.ent,points=clean(hist[r.key],"day","value"),cash=isEfectivoEnt(r.item);
    const tracked=r.kind==="ob"||r.item.bankIban||(!points.length&&firstByBank[bank])||accDaily(r.item);
    if(tracked){
      flowBanks[bank]=true;
      // Antes el banco con el histórico más corto recortaba la serie entera («cobertura de TODOS
      // los bancos»): con gastos desde junio, la gráfica empezaba en septiembre (13/10). Ahora
      // arranca en el primer movimiento y, antes del suyo, cada cuenta se queda con su saldo de
      // entonces (sin flujos no hay nada que deshacer); la «i» lo declara.
      if(firstByBank[bank]&&!cash) later.push({day:firstByBank[bank],kind:"bank",name:r.item.name||(ENT[bank]&&ENT[bank].label)||bank});
    }else{
      // Cierres bajo una clave que comparten dos cuentas: son de las dos mezclados y cada una los
      // sumaba enteros (1.000 + 500 de hoy pintaban 2.000 en el pasado; revisión externa 15/11/2026).
      // Al cargar ya se separan (`accountKeysUnicas`); si aun así llegan mezclados, el pasado no se
      // sabe y no se pinta: sin gráfica y la cifra en «—», nunca una suma inventada.
      if(points.length&&repetida[r.key]){ gaps.push({kind:"balance",unknown:true,name:r.item.name||bank}); return; }
      // Antes del primer cierre, la cuenta manual conserva ese primer saldo: es la misma
      // aproximación que ya se hace sin historial y que un bien heredado, y un sobre de
      // efectivo con un cierre de hace dos semanas recortaba toda la serie a esa fecha (13/10).
      // Los cierres guardan el saldo entero: pesan la misma parte que el de hoy.
      const part=shares[i]===1?points:points.map(function(p){ return Object.assign({},p,{value:p.value*shares[i]}); });
      manual.push({kind:"manual",value:values[i],points:part,before:part.length?part[0].value:0});
      if(points.length) gaps.push({day:points[0].day,kind:"manual",name:r.item.name||bank,constant:true,prior:true});
    }
    if(points.length&&(!first||points[0].day<first)) first=points[0].day;
  });
  entries.forEach(function(e){if(!first||e.day<first)first=e.day;});
  const investments=clean(state.invHistory,"d","v"),hasInv=(state.investments||[]).length>0;
  if((state.investments||[]).some(function(i){ return invValueEur(i,state)==null; })){gaps.push({kind:"investment",unknown:true});return done();}
  const invested=options.invested!=null?options.invested:(state.investments||[]).reduce(function(n,i){ return n+(invValueEur(i,state)||0); },0)+(ins.roundup||0)+planInversionEnCamino(state, ins.monthlyInvest)+(ins.rewardsPending||0);
  // Sin foto anterior, la inversión no recorta: se mantiene su primer valor conocido (la primera
  // foto, o el de hoy si no hay ninguna) menos las aportaciones propias entre medias, como un
  // bien heredado. Antes bastaba un bróker recién dado de alta para dejar Inicio sin gráfica.
  const invKnown=investments.length?investments[0]:(hasInv||invested!==0)?{day:today,value:invested}:null;
  // Fotos con las que se casa cada aportación: las del histórico y la de hoy (lo que pinta
  // Cartera). Lo que una foto sube sobre la anterior es el hueco que puede llenar lo aportado.
  const photos=investments.filter(function(p){ return p.day<today; }).concat(invKnown?[{day:today,value:invested}]:[]);
  const room=photos.map(function(p,i){ return i?Math.round((p.value-photos[i-1].value)*100):Infinity; });
  // Un bróker sin cuenta propia en la app con aportación periódica: la salida del banco por ese
  // importe, a nombre del titular, es esa aportación aunque el banco la llame «traspaso» u
  // «otros» (MyInvestor, 500 € a fin de mes, revisión 14/10). Si el bróker tiene su cuenta (aunque
  // sea manual), la llegada ya la recoge ese saldo: contarla aquí también la sumaba dos veces.
  // Repartir en apartados no cambia el pasado: cada salida se casa con lo que valían las filas su día.
  const plansDe=day=>aportacionesEnDia(state.aportaciones,day).filter(p=>(state.investments||[]).some(i=>i.ent===p.ent));
  // «A nombre del titular»: el concepto lleva su nombre (dos palabras del perfil) o «yo mismo».
  // Una transferencia del mismo importe al casero no es una aportación.
  const holder=recNorm(state.settings&&state.settings.profile&&state.settings.profile.fullName).split(" ").filter(w=>w.length>=3);
  const toHolder=function(e){
    const text=" "+recNorm([e.merchant,e.note,e.concept].join(" "))+" ";
    return /\byo mismo\b|\bmismo titular\b|\bcuenta propia\b/.test(text)||holder.length>=2&&holder.filter(function(w){ return text.indexOf(" "+w+" ")>=0; }).length>=2;
  };
  const daily={},contribs=[],hasCash=rows.some(r=>isEfectivoEnt(r.item));
  entries.forEach(function(row){
    const e=row.expense,day=row.day;
    // Un cierre manual ya recoge su pata: sólo dos cuentas reconstruidas por flujos
    // permiten neutralizar ambas sin perder el traspaso (revisión12/10).
    // Entre dos cuentas con distinta parte el traspaso sí mueve lo suyo: 1.000 € de su cuenta a la
    // conjunta al 50 % son 500 € que pasan a ser de la pareja. Cada pata cuenta con su parte.
    if(!flowBanks[row.bank]||(row.ownTransfer&&flowBanks[row.ownTransfer]&&row.f===row.mate.f)) return;
    // Con partes distintas no cuenta ninguna pata: solo la diferencia (salida × su parte − llegada ×
    // la suya), el día de la salida. Contar cada pata en su día pintaba un bache de −1.000 mientras
    // el dinero viajaba de la personal (día 10) a la conjunta (día 12), en vez de −500 (revisión 14/10).
    if(row.ownTransfer&&flowBanks[row.ownTransfer]){ if(e.amount>0) daily[day]=(daily[day]||0)-(row.cents+row.mate.cents); return; }
    // Sin bolsillo de efectivo la retirada sale del patrimonio registrado; la categoría
    // elegida en Gastos no acredita que otra cuenta haya recibido esos billetes (14/10).
    if(!row.ownTransfer&&row.atm){
      if(!hasCash) daily[day]=(daily[day]||0)-row.cents;
      return;
    }
    const text=String(e.merchant||"").toLowerCase(),target=e.toBank||e.to||e.counterpartyBank,transfer=e.category==="traspaso";
    // Casi ningún gasto es traspaso ni «otros», y para los demás nada de esto decide: buscar en su texto el titular
    // y cada bróker era la mitad del coste de rehacer la gráfica al volver a la app (23/12/2026).
    const matches=(transfer||e.category==="otros")&&!row.ownTransfer&&e.amount>0&&/transferencia|traspaso|transfer/i.test([e.merchant,e.note,e.concept].join(" "))&&toHolder(e)&&
      plansDe(day).filter(p=>Math.abs(p.amount-e.amount)<0.005)||[];
    const plan=!!invKnown&&(transfer||e.category==="otros")&&matches.some(p=>!flowBanks[p.ent]&&!owned[p.ent]&&p.amount>0);
    // Si el plan corresponde a un bróker con cuenta propia, sus cierres ya recogen
    // ese dinero. No convertirlo en una salida ni en otra aportación (regla de 6460a3a4).
    if(!plan&&transfer&&matches.some(p=>owned[p.ent])) return;
    /* #342 (01/12/2026): si el bróker tiene su cuenta en la app reconstruida por movimientos y la
       llegada de este importe está en ellos (±3 días, sin pareja de traspaso: p. ej. la fila
       «Movimiento» de TR que quedó en «ingreso»), esa cuenta ya la suma. La salida no es enlace al
       bróker: resta como cualquier salida. Antes quedaba neutra y el patrimonio subía dos veces. */
    const llegaA=function(ent){
      return !!flowBanks[ent]&&e.amount>0&&(byAmount[Math.abs(Math.round(e.amount*100))]||[]).some(function(b){
        return b.bank===ent&&b.expense.amount<0&&!b.ownTransfer&&Math.abs(b.civil-row.civil)<=3; });
    };
    const linked=plan||transfer&&!!invKnown&&e.amount!==0&&(state.investments||[]).some(function(i){
      const name=String(i.ent||"").replace(/_/g," ").toLowerCase();
      return ((e.investmentId&&e.investmentId===i.id)||(target&&target===i.ent)||(name.length>=4&&text.includes(name)))&&!llegaA(i.ent);
    });
    // La categoría no prueba que el dinero siga en el patrimonio registrado: sin otra
    // pata propia, enlace a bróker o aportación periódica, es una salida (decisión 14/10).
    // Una salida de una sola pata hacia un bróker (traspaso con enlace, o la aportación
    // periódica) se decide abajo: si una foto de inversiones la recoge, es aportación. Sin
    // enlace no: medido con la cartera real, el vaivén diario de la bolsa «recogía» un seguro de
    // viaje o un cambio de divisa de Revolut y movía la comparación entera (14/10).
    const transit=!row.ownTransfer&&e.amount>0&&((transfer&&linked)||plan);
    if(transit||e.category==="inversion"||(e.category==="traspaso"&&linked)) contribs.push({row:row,day:day,cents:row.cents,transit:transit,plan:plan});
    else daily[day]=(daily[day]||0)-row.cents;
  });
  // El dinero que va a un bróker cuenta como inversión DESDE QUE SALE DEL BANCO y se queda ahí
  // hasta la primera foto que lo incluye, en diez días. Antes se daba por incluido en la foto del
  // mismo día: con fotos diarias y un bróker que tarda (30/9 → 6/10) salía un bache de −500 € en
  // tránsito, y el traspaso neutro dejaba todos los días anteriores 500 € más bajos (+1.452 «más
  // que el mes pasado» con +952 de verdad). Un traspaso enlazado por otra pista necesita una foto
  // que suba la mitad de lo aportado; la aportación periódica ya está identificada y basta con
  // una cuarta parte, así llega aunque la bolsa caiga ese día (+200 de 500 con −300 de bolsa).
  const WINDOW=10*864e5,todayMs=Date.parse(today+"T12:00:00Z");
  contribs.sort(function(x,y){ return x.row.ms-y.row.ms; }).forEach(function(c){
    c.absorb=null;
    if(c.cents>0) for(let i=0;i<photos.length;i++){
      if(photos[i].day<c.day||Date.parse(photos[i].day+"T12:00:00Z")-Date.parse(c.day+"T12:00:00Z")>WINDOW) continue;
      if(room[i]*(c.plan?4:2)>=c.cents){ room[i]-=c.cents; c.absorb=photos[i].day; break; }
    }
  });
  // Lo que ninguna foto recoge no se inventa. Una aportación periódica que aún puede llegar
  // (menos de diez días) sigue contando como inversión hasta ayer; hoy manda lo que dice Cartera,
  // que no sabe del dinero en camino. Pasados diez días sin foto, vuelve a ser una salida.
  // Un traspaso enlazado queda neutro, una transferencia «otros» es gasto, y una aportación
  // declarada se da por incluida el mismo día, como siempre.
  const kept=contribs.filter(function(c){
    if(c.absorb==null&&c.plan&&todayMs-Date.parse(c.day+"T12:00:00Z")<=WINDOW) c.absorb="9999-12-31";
    if(c.absorb==null&&c.transit){ if(c.plan||c.row.expense.category==="otros") daily[c.day]=(daily[c.day]||0)-c.cents; return false; }
    if(c.absorb==null) c.absorb=c.day;
    daily[c.day]=(daily[c.day]||0)-c.cents;return true;
  });
  const assetRows=[], assetHist=state.assetValueHistory||{};
  const assetIds=new Set(Object.keys(assetHist));(state.assets||[]).forEach(function(a){assetIds.add(String(a.id));});
  assetIds.forEach(function(id){
    // El valor anterior sólo vale como primer dato: tras unir dos dispositivos que revaloraron
    // el mismo bien, una segunda marca en medio pintaría una subida que nadie apuntó.
    const a=(state.assets||[]).find(function(x){return String(x.id)===id;}),points=clean(assetHist[id]||(a&&(a.valueHistory||a.history)),"day","value").filter(function(p,i){return !i||!p.legacy;});
    if(a&&(!Number.isFinite(a.value))){gaps.push({kind:"asset",name:a.name,unknown:true});return;}
    const value=a?a.value:0,legacy=points.length>0&&!!points[0].legacy;
    // Un bien con escalones propios tampoco recorta: antes del primero conserva ese primer valor.
    // El alta desde Bienes también (gráfica 1M, 30/11/2026): darlo de alta no prueba que se
    // comprara ese día, y un coche que ya tenía entraba como un salto de su valor entero. Solo
    // nace de cero si el banco enseña el pago (una salida de su importe, ±2 %, entre diez días
    // antes y tres después): ahí el dinero sale de la cuenta y entra en el bien, sin duplicarlo.
    const born=!legacy&&points.length>0&&!!points[0].born, bornCivil=born?Date.parse(points[0].day)/864e5:0, bornCents=born?Math.round(points[0].value*100):0;
    const paid=born?entries.find(function(row){
      return flowBanks[row.bank]&&!row.ownTransfer&&row.cents>0&&row.civil>=bornCivil-10&&row.civil<=bornCivil+3&&Math.abs(row.cents-bornCents)<=Math.max(100,Math.abs(bornCents)*.02);
    }):null;
    const stepped=!legacy&&points.length>0&&(!born||!paid);
    // Pagado unos días antes del alta, el bien ya existe desde el pago: si no, esos días el dinero
    // había salido de la cuenta sin entrar en ninguna parte.
    const own=paid&&paid.day<points[0].day?[{day:paid.day,value:points[0].value}].concat(points):points;
    assetRows.push({kind:"asset",value:value,points:own,before:legacy||stepped?points[0].value:0});
    if(legacy||stepped)gaps.push({day:legacy&&points.length>1?points[1].day:legacy?today:points[0].day,kind:"asset",name:a&&a.name,constant:true,prior:true});
    else if(!points.length&&a)gaps.push({kind:"asset",name:a.name,constant:true});
  });
  if(gaps.some(function(g){return g.unknown;}))return done();
  const debt=netWorthDebtPolicy(state,today,options.debtTotal);
  if(!Number.isFinite(debt.current)){gaps.push({kind:"debt",unknown:true});return done();}
  if(debt.timingUnknown)gaps.push({kind:"debt",timingUnknown:true});
  debt.notes.forEach(function(n){gaps.push(n);});
  const start=first||today;
  rows.forEach(function(r,i){ if(shares[i]!==1) gaps.push({kind:"share",name:r.item.name||r.item.ent,pct:Math.round(shares[i]*10000)/100}); });
  const anyShared=shares.some(function(s){ return s!==1; });
  Object.keys(decided).forEach(function(b){ if(flowBanks[b]&&anyShared) gaps.push({kind:"share",legacy:true,name:(ENT[b]&&ENT[b].label)||b}); });
  Object.keys(unsplit).forEach(function(b){ if(flowBanks[b]) gaps.push({kind:"share",unsplit:true,name:(ENT[b]&&ENT[b].label)||b}); });
  // Lo que se mantiene constante antes de su primer dato se declara, en corto, en la «i»; un
  // «antes del» que cae fuera de la gráfica no cuenta nada y se calla.
  for(let i=gaps.length-1;i>=0;i--)if(gaps[i].prior&&gaps[i].day<=start)gaps.splice(i,1);
  if(invKnown&&invKnown.day>start)gaps.push({day:invKnown.day,kind:"investment",constant:true});
  later.forEach(function(l){if(l.day>start)gaps.push(Object.assign({later:true},l));});
  const liquid=options.liquid!=null?options.liquid:values.reduce(function(n,v){return n+v;},0);
  const assets=(state.assets||[]).reduce(function(n,a){return n+a.value;},0),manualNow=manual.reduce(function(n,m){return n+Math.round(m.value*100);},0);
  if(!Number.isFinite(liquid)||!Number.isFinite(invested)){gaps.push({kind:"balance"});return done();}
  let cash=Math.round((liquid+invested+assets-debt.current)*100)-Math.round(invested*100)-Math.round(assets*100)+Math.round(debt.current*100)-manualNow;
  const steps=manual.concat(assetRows),indices=steps.map(function(s){return s.points.length-1;});
  // Suma acumulada por día: lo aportado hasta ese día y lo que ya recoge la foto de ese día.
  const sumBy=function(key){
    const list=kept.slice().sort(function(x,y){ return x[key]<y[key]?-1:x[key]>y[key]?1:0; });let n=0;
    const acc=list.map(function(c){ n+=c.cents;return n; });
    return function(day){ let lo=0,hi=list.length;while(lo<hi){const mid=(lo+hi)>>1;if(list[mid][key]<=day)lo=mid+1;else hi=mid;}return lo?acc[lo-1]:0; };
  };
  const happenedBy=sumBy("day"),includedBy=sumBy("absorb");
  /* EL PUNTO DE HOY SE CASA CON EL ÚLTIMO DATO (gráfica 1M, 30/11/2026). Hoy sale de lo que se ve
     en vivo y los días de antes de las fotos (inversiones) y los cierres guardados (cuentas
     manuales, bienes). Si el último dato es de hace varios días, todo lo que cambió entre medias
     caía de golpe en hoy: un escalón vertical el último día y «6.031 € más que el mes pasado»
     contado como si hubiera pasado hoy. Entre el último dato y hoy no se sabe cuándo cambió, así
     que la línea va recta de uno a otro y la «i» lo dice. Con el dato de ayer no hay hueco y lo de
     hoy se ve entero; un cobro en una cuenta del banco sale de sus movimientos y tampoco cambia. */
  const gapOf=function(day,fromCents,toCents){
    const days=Math.round((todayMs-Date.parse(day+"T12:00:00Z"))/864e5);
    return days>1&&toCents!==fromCents?{from:day,days:days,cents:toCents-fromCents}:null;
  };
  const bridges=[];
  {const lastInv=investments.filter(function(p){ return p.day<today; }).pop();
   // Lo aportado y ya recogido por la foto de hoy no es cambio de valor: se descuenta; lo que
   // sigue en camino ya lo trata la regla de arriba.
   const g=lastInv&&gapOf(lastInv.day,Math.round(lastInv.value*100)+includedBy(today)-includedBy(lastInv.day),Math.round(invested*100));
   if(g){ g.kind="investment";bridges.push(g); }}
  steps.forEach(function(s){
    // Un bien solo deja escalón cuando cambia su valor, así que uno con fecha de hoy es un cambio de
    // hoy y se ve entero. Los cierres de una cuenta manual se apuntan cada vez que se abre Cartera,
    // cambie o no: el de hoy no dice cuándo cambió.
    const past=s.points.filter(function(p){ return p.day<today; }).pop(), dated=s.kind==="asset"&&s.points.some(function(p){ return p.day===today; });
    s.bridge=past&&!dated?gapOf(past.day,Math.round(past.value*100),Math.round(s.value*100)):null;
    if(s.bridge){ s.bridge.kind=s.kind;bridges.push(s.bridge); }
  });
  bridges.forEach(function(b){ gaps.push({kind:"bridge",of:b.kind,day:b.from}); });
  const along=function(b,ms){ if(!b) return 0;const k=Math.round((ms-Date.parse(b.from+"T12:00:00Z"))/864e5);return k>0&&k<b.days?Math.round(b.cents*k/b.days):0; };
  const invBridge=bridges.find(function(b){ return b.kind==="investment"; });
  let invIndex=investments.length-1;
  for(let ms=Date.parse(today+"T12:00:00Z"),from=Date.parse(start+"T12:00:00Z");ms>=from;ms-=864e5){
    const day=mcIsoDe(utcFmt,ms);
    while(invIndex>=0&&investments[invIndex].day>day)invIndex--;
    // Antes de la primera foto vale la primera foto menos lo aportado entre medias: así una
    // aportación al bróker de agosto no sale como pérdida, aunque la foto más antigua sea de
    // septiembre. Sin suelo en cero: si se aportó más de lo que dice la foto, el total queda
    // plano en vez de pintar la aportación como una caída (revisión 13/10).
    const photo=invIndex>=0?investments[invIndex]:invKnown;
    let inv=day===today?invested:photo?photo.value+(happenedBy(day)-includedBy(photo.day))/100:0;
    let value=cash+Math.round(inv*100)-Math.round(debt.at(day)*100)+along(invBridge,ms);
    steps.forEach(function(s,i){
      while(indices[i]>=0&&s.points[indices[i]].day>day)indices[i]--;
      const v=day===today||!s.points.length?s.value:indices[i]>=0?s.points[indices[i]].value:s.before||0;
      value+=Math.round(v*100)+along(s.bridge,ms);
    });
    out.push({day:day,value:value/100});cash-=daily[day]||0;
  }
  out.reverse();
  // Solo fechas: no variar el patrimonio de ningún día por la comparación.
  out.payrollReceipts=[];
  out.payrollDays=netWorthPayrollDays(state,entries,flowBanks,out.payrollReceipts);
  return done();
}

// Mismo día de hace `months` meses en el calendario de la serie (días de Madrid). Si ese día
// no existe (31 → 30 de septiembre, 29/2 en año no bisiesto) cae en el último día del mes.
function netWorthMonthsBack(day, months){
  const end=new Date(day+"T12:00:00Z");
  const d=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()-months,1,12));
  const max=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(Math.min(max,end.getUTCDate()));
  return d.toISOString().slice(0,10);
}
const NW_MONTHS={"1m":1,"3m":3,"6m":6,"1y":12};
// Solo cobros asentados del histórico que alimenta la gráfica, usando la
// misma identidad de sueldo que Mi ciclo. No inferir nóminas por una subida
// del patrimonio ni sumar una previsión de Plan. La paga extra es un ingreso
// real en la gráfica, no el inicio de otro ciclo ordinario.
function netWorthPayrollDays(state,entries,flowBanks,abonos){
  const candidatos=entries.filter(function(r){
    const e=r.expense;
    return flowBanks[r.bank]&&r.f>0&&!r.ownTransfer&&e.amount<=-200&&
      nominaAsentada(e)&&!CAT_HOGAR_IN[e.category];
  });
  if(!candidatos.length) return [];
  const flows=nominaFlowsOf(state);
  const ordinarias=candidatos.filter(function(r){
    const e=r.expense;
    return esNomina(e,flows)&&!nominaEsta(flows.fuera,e)&&!esPagaExtra(e,state)&&!esDevolucionDeCompra(e,state);
  });
  if(abonos) ordinarias.forEach(function(r){ abonos.push({day:r.day,payer:sueldoPagador(r.expense)}); });
  return [...new Set(ordinarias.map(function(r){ return r.day; }))].sort();
}
// Las nóminas próximas pertenecen a un mismo ciclo, como en Gastos.
// Elegir el día más cercano al de calendario que deja exactamente N ciclos
// entre los dos extremos. No inventar ciclos ausentes ni acortar un mes
// a unos días si el histórico no acredita una cadencia mensual.
function netWorthRangeStart(series,months){
  const last=series[series.length-1], base=netWorthMonthsBack(last.day,months);
  if(![1,3,6].includes(months)||!series.payrollDays?.length) return base;
  const dias=series.payrollDays.filter(function(d){ return d<=last.day; }).slice().sort();
  const civil=d=>Date.parse(d+"T12:00:00Z")/864e5;
  const ciclos=[];
  for(let i=dias.length-1;i>=0;i--){
    const d=dias[i], c=ciclos[ciclos.length-1];
    if(c&&civil(c.last)-civil(d)<=NOMINAS_VENTANA_DIAS)c.first=d;
    else ciclos.push({first:d,last:d});
  }
  if(ciclos.length<=months||civil(last.day)-civil(ciclos[0].last)>45)return base;
  for(let i=0;i<months;i++){
    const salto=civil(ciclos[i].first)-civil(ciclos[i+1].first);
    if(salto<18||salto>50)return base;
  }
  let min=ciclos[months].last, max=new Date((civil(ciclos[months-1].first)-1)*864e5).toISOString().slice(0,10);
  // Varios pagadores: comparar la misma fase, no el cierre de un ciclo
  // completo contra otro que acaba de empezar. Identidad literal acreditada
  // de los cobros ordinarios; ante identidad/cadencia incierta, calendario.
  if(Array.isArray(series.payrollReceipts)){
    const grupos=ciclos.slice(0,months+1).map(function(c){return series.payrollReceipts.filter(function(r){return r.day>=c.first&&r.day<=c.last;});});
    if(grupos.some(g=>!g.length||g.some(r=>!r.payer)))return base;
    const claves=g=>[...new Set(g.map(r=>r.payer))].sort();
    const todas=claves(grupos.flat());
    if(todas.length>1){
      const hoy=claves(grupos[0]), anterior=grupos[months], esperado=claves(anterior);
      if(!hoy.every(p=>esperado.includes(p))||esperado.length<2||todas.length!==esperado.length ||
        grupos.some(g=>g.length!==claves(g).length)||grupos.slice(1).some(g=>JSON.stringify(claves(g))!==JSON.stringify(esperado)))return base;
      const pagos=anterior.filter(r=>hoy.includes(r.payer)).map(r=>r.day).sort();
      const faltan=anterior.filter(r=>!hoy.includes(r.payer)).map(r=>r.day).sort();
      if(pagos.length!==hoy.length)return base;
      min=pagos[pagos.length-1];
      if(faltan.length){
        if(faltan[0]<=min)return base; // ese ciclo no vivio la misma fase
        const limite=new Date((civil(faltan[0])-1)*864e5).toISOString().slice(0,10);
        if(limite<max)max=limite;
      }
    }
  }
  if(min>max)return base;
  const desde=base<min?min:base>max?max:base;
  return Math.abs(civil(desde)-civil(base))<=NOMINAS_VENTANA_DIAS+4?desde:base;
}
function netWorthRanges(series, today){
  if(!series||series.length<2) return [];
  const first=series[0].day, last=series[series.length-1].day;
  const out=[];
  ["1m","3m","6m","1y"].forEach(function(id){
    // Los meses del selector se comparan con hoy, no con una foto bancaria atrasada.
    if(today&&last!==today) return;
    const start=netWorthRangeStart(series,NW_MONTHS[id]);
    if(first<=start) out.push({id:id,points:series.filter(function(p){ return p.day>=start; })});
  });
  out.push({id:"all",points:series}); return out;
}
// «X más que el mes pasado» compara los dos extremos que se ven en la gráfica: con nóminas
// ordinarias acreditadas se alinea el número de ciclos en 1M/3M/6M; si no, hoy frente al
// mismo día de hace 1, 3, 6 o 12 meses, y «Todo» frente al primer punto. Se mueve cada día,
// como la gráfica (decisión del dueño, 14/10). Antes comparaba el mínimo de dos ventanas de
// 45 días suponiendo que era la víspera del cobro; con un patrimonio que sube dentro del mes
// (cuotas que son capital, bolsa) el mínimo caía en el borde de la ventana y mezclaba dos
// nóminas con un mes de gastos: decía +3.769 € con +1.452 de verdad, y cambiaba de un día a
// otro sin moverse un euro. Con menos de 45 días de serie no hay frase (lo que no se sabe no
// se inventa, AGENTS §1); el periodo además tiene que caber entero en la serie, que es justo
// cuando el selector lo ofrece, así la cifra siempre casa con la gráfica que se ve.
const NW_WINDOW=45;
function netWorthCompare(series, rangeId, today, invested){
  if(!series||series.length<NW_WINDOW+1) return null;
  const last=series[series.length-1], months=NW_MONTHS[rangeId];
  let from=series[0];
  if(months){
    const start=netWorthRangeStart(series,months);
    if(start<from.day) return null;
    from=series.find(function(p){ return p.day>=start; });
  }
  const delta=Math.round((last.value-from.value)*100)/100;
  const days=Math.round((Date.parse(last.day+"T12:00:00Z")-Date.parse(from.day+"T12:00:00Z"))/864e5);
  // El margen solo decide el color: 2 % de lo invertido (el vaivén de un día de bolsa) entre
  // 10 € y 300 €; sin tope, 150.000 € invertidos escondían un gasto extra de 2.500 € dos meses.
  const margin=Math.min(300,Math.max(10,Math.abs(invested||0)*.02));
  return {delta:delta,days:days,months:months||Math.max(1,Math.round(days/30.44)),verdict:delta>margin?"up":delta<-margin?"down":"flat",margin:margin};
}
function netWorthChartGeometry(points){
  if(!points||points.length<2) return null;
  const values=points.map(function(p){ return p.value; }), min=Math.min.apply(null,values), max=Math.max.apply(null,values);
  const mean=values.reduce(function(a,b){ return a+b; },0)/values.length;
  const span=Math.max(max-min,Math.abs(mean)*.06,1);
  // Una media sesgada puede dejar el extremo fuera del SVG. Se desplaza lo mínimo el
  // centro para conservar el margen y mostrar todos los valores, nunca recortar un pico.
  const mid=Math.max(max-span/2,Math.min(min+span/2,mean));
  const xy=values.map(function(v,i){ return {x:4+i/(values.length-1)*312,y:40-(v-mid)/span*64}; });
  const path=xy.map(function(p,i){ return (i?"L":"M")+p.x.toFixed(2)+" "+p.y.toFixed(2); }).join(" ");
  return {xy:xy,path:path,fill:path+" L316 80 L4 80 Z",span:span};
}
function netWorthDeltaMoney(value){
  // Con el ojo cerrado, como `eur`: «1.429 € más que el mes pasado» se quedaba a la vista en Inicio.
  if(DISP.oculto) return "•••• "+DISP.sym;
  return String(Math.round(Math.abs(value)*DISP.k)).replace(/\B(?=(\d{3})+(?!\d))/g,".")+" "+DISP.sym;
}
// Snapshot diario del total invertido (valor + coste opcional). Idempotente por día.
function recordInvSnapshot(hist, today, value, cost){
  const h=(hist||[]).slice();
  const pt={d:today,v:+value.toFixed(2)};
  if(cost!=null && cost>=0) pt.c=+cost.toFixed(2);
  if(h.length && h[h.length-1].d===today) h[h.length-1]=pt;
  else h.push(pt);
  if(h.length>400) h.splice(0,h.length-400);
  return h;
}
function StackedBar({segments}){
  const total=segments.reduce((a,s)=>a+s.value,0)||1;
  return React.createElement("div",null,
    React.createElement("div",{className:"stack"},
      segments.map((s,i)=>React.createElement("span",{key:i,style:{width:Math.max(2,(s.value/total)*100)+"%",background:s.color}}))
    ),
    React.createElement("div",{className:"stack-legend"},
      segments.map((s,i)=>React.createElement("div",{key:i,className:"sl-item"},
        React.createElement("span",{className:"sw",style:{background:s.color}}),
        React.createElement("span",{className:"nm"},s.label),
        React.createElement("span",{className:"vl num"},eur0(s.value))
      ))
    )
  );
}

/* ---- Cierre de overlays con el gesto/botón "atrás" del móvil (History API) ----
   Sin esto, el gesto de retroceso hace history.back() y, al no haber una entrada
   propia, SALE de la PWA. Metemos una entrada de historial por cada overlay abierto
   y, al retroceder, cerramos SOLO el de arriba (pila LIFO), no todos a la vez. */
var _mcBackStack=[];        // overlays abiertos, en orden de apertura
var _mcIgnorePop=false;     // Ayuda consulta esta señal; la propiedad la decide el token, no el booleano
var _mcBackInit=false;
var _mcBackHistory=[], _mcBackPending=null, _mcBackAt=null;
var _mcBackScheduled=false, _mcBackTurn=0, _mcBackNext=0;
var _mcBackOwner=typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():String(Date.now())+"-"+String(typeof performance!=="undefined"&&performance.now?performance.now():0);
function _mcBackSlot(state){
  var tag=state&&state.mcBack;
  if(!tag||tag.owner!==_mcBackOwner) return null;
  return _mcBackHistory.find(function(s){ return s.id===tag.id; })||null;
}
function _mcBackSame(a,b){
  var seen=[];
  var same=function(x,y){
    if(Object.is(x,y)) return true;
    if(!x||!y||typeof x!=="object"||typeof y!=="object") return false;
    var kind=Object.prototype.toString.call(x);
    if(kind!==Object.prototype.toString.call(y)) return false;
    var pair=seen.find(function(p){ return p[0]===x; });
    if(pair) return pair[1]===y;
    seen.push([x,y]);
    if(kind==="[object Date]") return Object.is(x.getTime(),y.getTime());
    if(kind==="[object RegExp]") return x.source===y.source&&x.flags===y.flags;
    if(kind==="[object Map]"||kind==="[object Set]") return x.size===y.size&&same(Array.from(x),Array.from(y));
    if(kind==="[object ArrayBuffer]"||ArrayBuffer.isView(x)){
      var xb=new Uint8Array(x.buffer||x,x.byteOffset||0,x.byteLength),yb=new Uint8Array(y.buffer||y,y.byteOffset||0,y.byteLength);
      return xb.length===yb.length&&xb.every(function(v,i){ return v===yb[i]; });
    }
    if(kind!=="[object Object]"&&kind!=="[object Array]") return false;
    if(kind==="[object Array]"&&x.length!==y.length) return false;
    var keys=Object.keys(x);return keys.length===Object.keys(y).length&&keys.every(function(k){ return Object.hasOwn(y,k)&&same(x[k],y[k]); });
  };
  // History acepta clones con ciclos/Map/Date. JSON los pierde y podría atribuir un pop ajeno.
  return same(a,b);
}
function _mcBackSchedule(){
  if(_mcBackScheduled) return;
  _mcBackScheduled=true;
  // React limpia todos los efectos antes de montar los nuevos. El lote permite transferir
  // Perfil→Ajustes sin que un back pendiente se lleve la entrada nueva (8/10/2026).
  Promise.resolve().then(function(){ _mcBackScheduled=false; _mcBackFlush(); });
}
function _mcBackAdd(close){
  _mcBackInitOnce();
  var e={close:close,active:true,slot:null,_byPop:false,failed:false,url:location.href};
  _mcBackStack.push(e); _mcBackSchedule();
  return e;
}
function _mcBackDrop(e,afterConsume){
  if(!e||!e.active){ if(afterConsume) afterConsume(false); return; }
  // Sólo el Ask terminal pide acuse: una entrada ajena, fallida o aún sin armar
  // nunca autoriza su transición. El cierre ordinario conserva su camino.
  if(afterConsume){
    if(!e.slot||e.failed||e.slot.blocked||_mcBackPending||_mcBackSlot(history.state)!==e.slot){ afterConsume(false); return; }
    e.afterConsume=afterConsume;
  }
  e.active=false;
  var i=_mcBackStack.indexOf(e); if(i>=0) _mcBackStack.splice(i,1);
  if(e.slot) e.slot.retired=_mcBackTurn;
  _mcBackSchedule();
}
function _mcBackArm(e,replace){
  var s={id:++_mcBackNext,entry:e,before:replace?replace.before:history.state,
    beforeUrl:replace?replace.beforeUrl:location.href,retired:null,blocked:false,present:true};
  var state={mcOverlay:true,mcBack:{owner:_mcBackOwner,id:s.id}};
  try{
    if(replace) history.replaceState(state,""); else history.pushState(state,"");
  }catch(err){ e.failed=true; return false; }
  if(replace){ var i=_mcBackHistory.indexOf(replace); if(i>=0) _mcBackHistory.splice(i,1); }
  else _mcBackHistory=_mcBackHistory.filter(function(old){ return old.present; });
  e.slot=s; _mcBackHistory.push(s); _mcBackAt=s;
  return true;
}
function _mcBackConsume(s){
  if(_mcBackPending||s.blocked||_mcBackSlot(history.state)!==s) return;
  // Una entrada ajena o un push fallido nunca autorizan a salir de la ruta por un cierre UI.
  _mcBackPending={from:s,state:s.before,url:s.beforeUrl}; _mcIgnorePop=true;
  try{ history.back(); }catch(err){
    s.blocked=true; _mcBackPending=null; _mcIgnorePop=false;
    var done=s.entry.afterConsume; s.entry.afterConsume=null; if(done) done(false);
  }
}
function _mcBackFlush(){
  var turn=_mcBackTurn++;
  if(_mcBackPending) return;
  var current=_mcBackSlot(history.state);
  var waiting=_mcBackStack.filter(function(e){ return !e.slot&&!e.failed&&e.url===location.href; });
  if(current&&!current.entry.active&&current.retired===turn&&waiting.length&&!current.entry.afterConsume){
    // Sólo se sustituye la entrada propia superior retirada en ESTE lote; su padre se conserva.
    if(_mcBackArm(waiting[0],current)){ waiting.shift(); current=_mcBackAt; }
  }
  if(current&&!current.entry.active){ _mcBackConsume(current); return; }
  waiting.forEach(function(e){ if(!e.failed) _mcBackArm(e,null); });
}
function _mcBackCloseNative(mode, target){
  var el=target||null;
  try{
    var active=document.activeElement, vv=window.visualViewport;
    var tag=active&&active.tagName.toLowerCase();
    // El foco también existe con teclado físico; el zoom y las barras no acreditan un IME.
    if(!el&&active&&vv&&!active.disabled&&!active.readOnly&&active.inputMode!=="none"&&Math.abs(vv.scale-1)<.05&&
      (active.isContentEditable||tag==="textarea"||(tag==="input"&&/^(text|search|tel|url|email|password|number)$/.test(active.type)))&&
      window.innerHeight-vv.height-vv.offsetTop>Math.max(80,window.innerHeight*.15)) el=active;
  }catch(err){}
  // peek toma la decisión del inicio del gesto; only nunca cierra capas al ocultar el teclado.
  if(mode==="peek") return el;
  if(el){ try{ el.blur(); }catch(err){} return true; }
  if(mode==="only") return false;
  var e=_mcBackStack[_mcBackStack.length-1];
  if(!e) return false;
  // Capacitor avisa sin recorrer History: el consumo pertenece al controlador, no a _byPop.
  _mcBackDrop(e); try{ e.close(); }catch(err){}
  return true;
}
function _mcBackInitOnce(){
  if(_mcBackInit) return; _mcBackInit=true;
  window.addEventListener("popstate", function(ev){
    var current=_mcBackSlot(ev.state), previous=_mcBackAt, pending=_mcBackPending;
    _mcBackAt=current;
    if(pending){
      _mcBackPending=null; _mcIgnorePop=false;
      var consumed=location.href===pending.url&&_mcBackSame(ev.state,pending.state);
      if(consumed){
        pending.from.present=false;
      }
      var done=pending.from.entry.afterConsume; pending.from.entry.afterConsume=null;
      if(done) done(consumed);
      _mcBackSchedule(); return;
    }
    // Llegar desde otra ruta a nuestra entrada no equivale a haber salido de ella.
    var left=[], s=previous;
    while(s&&s!==current){
      left.push(s);
      if(location.href===s.beforeUrl&&_mcBackSame(ev.state,s.before)) break;
      s=_mcBackSlot(s.before);
    }
    if(left.length&&s&&s!==current&&location.href===s.beforeUrl&&_mcBackSame(ev.state,s.before)){
      // Un go(-n) puede saltar más de una entrada. Sólo cierra la superior; los padres vivos
      // saltados recuperan protección sin recibir un callback de cierre ajeno.
      left.forEach(function(slot){ slot.present=false; if(slot!==previous&&slot.entry.active) slot.entry.slot=null; });
      var e=previous.entry;
      // El navegador ya recorrió History: rearmar sólo las capas propias que acaba de saltar
      // conserva la hoja sin restaurar a ciegas estados ajenos ni resolver su borrador.
      if(e.active&&_mcBackCloseNative("only")){ e.slot=null; _mcBackSchedule(); return; }
      if(e.active){ _mcBackDrop(e); e._byPop=true; try{ e.close(); }finally{ _mcBackSchedule(); } }
    }
    _mcBackSchedule();
  });
}
/* Una hoja con useSheetSwipe pasa aquí `swipe.close`, no su onClose: con el pelado, atrás la
   desmontaba de golpe sin bajar ni aclarar el velo (Filtros, Más…, bienes, aportar a meta; 2026-10-17). */
function useBackClose(open, onClose, identity){
  const close=useRef(null);
  const entry=useRef(null);
  // Conserva la closure de apertura y las refs financieras existentes. Sólo los propietarios
  // que cambian de paso/diálogo solicitan explícitamente otro registro con identity.
  useEffect(function(){ close.current=open?onClose:null; },[open]);
  useEffect(function(){
    _mcBackInitOnce();
    if(!open) return undefined;
    const e=_mcBackAdd(close.current);
    entry.current=e;
    return function(){ _mcBackDrop(e); if(entry.current===e) entry.current=null; };
  },[open,identity]);
  return entry;
}

/* Pantallas hijas a página completa: dentro de la WebView se puede volver desde cualquier punto,
   como en Inversiones; en Android 14+ el borde pertenece al sistema y llega por su progreso
   predictivo. La hija acompaña al dedo y solo se desmonta después de cerrar. */
function useEdgePageClose(open,onClose,on,ref,opts){
  opts=opts||{};
  const tm=useRef(null), busy=useRef(false);
  const cb=useRef(onClose); cb.current=onClose;
  const dr=useRef(null);
  const restTimer=useRef(null), restGen=useRef(0);
  const stopRest=function(){
    restGen.current++;
    if(restTimer.current){ clearTimeout(restTimer.current); restTimer.current=null; }
  };
  useEffect(function(){ return function(){ stopRest(); }; },[]);
  useEffect(function(){
    // Una misma pantalla puede montar varias hijas seguidas sin cerrar el push padre. Cada vez
    // que esta capa vuelve a ser la activa necesita recuperar el gesto (review Claude 24/9).
    if(open&&on) busy.current=false;
    return function(){ if(tm.current) clearTimeout(tm.current); };
  },[open,on]);
  // `s`: la velocidad del dedo al soltar (ver `mcCurvaDedo`). Desde el botón llega el toque, y sale de parado.
  const close=function(s){
    if(busy.current) return;
    // Una hoja por pasos que solo vuelve un paso no se va: la página regresa a su sitio y el
    // carril de pasos hace la animación. Antes salía volando entera y reaparecía de golpe un paso
    // atrás («si tiras para atrás se buguea todo», beta 4.26.200).
    if(opts.soloPaso&&opts.soloPaso()){ reset(); cb.current&&cb.current(); return; }
    stopRest();
    // Una hoja inferior se va como entró, hacia abajo: quien la monta pasa su cierre animado.
    if(opts.hoja){ opts.hoja(); return; }
    const el=ref.current;
    if(!el||mcReduced()){ cb.current&&cb.current(); return; }
    busy.current=true;
    // Al soltar, la página sigue a la velocidad del dedo: frenaba a la mitad y volvía a acelerar (26/12/2026). Antes de poner
    // la transición se pinta lo último que movió, y los -8 ms se saltan el fotograma parado con que empieza cualquiera.
    const suelta=typeof s==="number";
    if(suelta) void el.offsetWidth;
    el.classList.remove("mc-page-dragging");
    el.style.transition="transform .42s "+(suelta?mcCurvaDedo(s)+" -8ms":"cubic-bezier(.32,.72,0,1)")+", opacity .34s ease";
    el.style.setProperty("transform","translate3d(104%,0,0) rotateY(-1.2deg)","important");
    /* `opaca`: la hija sale entera, sin fundido. Con el fundido, en Mis bancos (encima de Ajustes)
       se leían a través las filas de Ajustes durante ~120 ms: texto doble (filtro de diseño 19/11). */
    if(!opts.opaca) el.style.opacity=".78";
    tm.current=setTimeout(function(){
      tm.current=null;
      cb.current&&cb.current();
    },420);
  };
  const reset=function(){
    stopRest();
    // Sin movimiento lateral no hay nada que devolver (ver `move`).
    if(opts.hoja) return;
    const el=ref.current; if(!el) return;
    el.classList.remove("mc-page-dragging");
    if(mcReduced()){
      el.style.transition=""; el.style.transform=""; el.style.opacity="";
      return;
    }
    el.style.transition="transform .24s cubic-bezier(.32,.72,0,1), opacity .2s ease";
    el.style.setProperty("transform","translate3d(0,0,0)","important");
    el.style.opacity="1";
    if(opts.plainScroll){
      /* Una matriz identidad sigue creando una capa/containing block. Al cancelar debe
         volver el CSS sin transform, incluso si el hub deja de ser activo al abrir una hija.
         Un arrastre nuevo o un cierre invalidan esta limpieza para no borrar su movimiento. */
      const gen=restGen.current;
      restTimer.current=setTimeout(function(){
        if(gen!==restGen.current) return;
        restTimer.current=null;
        if(ref.current!==el||busy.current||el.classList.contains("mc-page-dragging")) return;
        el.style.transition=""; el.style.transform=""; el.style.opacity="";
      },250);
    }
  };
  const move=function(x,p){
    /* Una hoja inferior no acompaña al dedo de lado: se veía la lista de detrás y dos pasos a la
       vez, y luego volvía de golpe (vídeo del dueño, 8/11). Atrás vuelve un paso con el carril o
       la baja; el gesto solo decide si se suelta o se cancela. */
    if(opts.hoja) return;
    const el=ref.current; if(!el||busy.current||mcReduced()) return;
    stopRest();
    el.classList.add("mc-page-dragging");
    // Gestionar conserva `transform:none!important` para que Android pinte su ola nativa; el
    // compositor debe ganar solo mientras el gesto está vivo y no puede fiarlo a una clase.
    el.style.setProperty("transition","none","important");
    el.style.setProperty("transform","translate3d("+x+"px,0,0) rotateY("+(-1.2*p)+"deg)","important");
    if(!opts.opaca) el.style.opacity=String(1-p*.22);
  };
  useEffect(function(){
    if(!open||!on) return undefined;
    const nat=natPlugin(), tog=function(v){
      if(nat&&nat.setEdgeBackEnabled){ try{ nat.setEdgeBackEnabled({enabled:v}).catch(function(){}); }catch(e){} }
    };
    var ime=null, ra=[];
    const back=function(e){
      const ph=e.phase;
      // Android puede ocultar el IME antes de invoke. La decisión pertenece al inicio del gesto,
      // sin temporizadores que absorban el siguiente atrás ni animar la página que queda debajo.
      if(ph==="start"){ ime=_mcBackCloseNative("peek"); ra=[]; }
      if(ime||_mcBackCloseNative("peek")){
        if(ph==="invoke"){ _mcBackCloseNative("only",ime); ime=null; }
        if(ph==="cancel") ime=null;
        return;
      }
      // Un AskHost vive por encima de la página. Con el callback OVERLAY, Android ya no llega al
      // back general de Capacitor: primero cerramos ese diálogo y nunca movemos el fondo debajo.
      if(document.documentElement.classList.contains("ask-open")){
        if(ph==="cancel") reset();
        if(ph==="invoke"){
          reset();
          try{ if(typeof window.__mcCloseTopAsk==="function") window.__mcCloseTopAsk(); }catch(err){}
        }
        return;
      }
      // Con el atrás de Android también sigue a la velocidad que traía (26/12/2026): se paraba un fotograma y pegaba un tirón.
      if(ph==="invoke"){
        const a=ra[0], b=ra[ra.length-1]; ra=[];
        close(a?Math.max(0,b[1]-a[1])/Math.max(1,e.timeStamp-a[0])*420/Math.max(1,(ref.current?ref.current.offsetWidth:360)*1.04-b[1]):undefined);
        return;
      }
      if(ph==="cancel"){ ra=[]; reset(); return; }
      if(ph!=="start"&&ph!=="progress") return;
      const p=Math.max(0,Math.min(1,Number(e.progress)||0)), x=p*(window.innerWidth||360);
      ra=ra.slice(-4).concat([[e.timeStamp,x]]);
      move(x,p);
    };
    window.addEventListener("mcNativeEdgeBack",back);
    window.__mcNativeEdgeBackActive=true;
    tog(true);
    const el=ref.current;
    const ev=[["touchstart",start,true],["touchmove",motion,false],["touchend",end,true],["touchcancel",cancel,true]];
    if(el){
      // React registra touchmove pasivo en esta WebView. El listener manual permite que, una vez
      // decidido el eje horizontal, el navegador no cancele el gesto antes de llegar al cierre.
      ev.forEach(function(x){ el.addEventListener(x[0],x[1],{passive:x[2]}); });
    }
    return function(){
      window.__mcNativeEdgeBackActive=false;
      window.removeEventListener("mcNativeEdgeBack",back);
      tog(false);
      if(el) ev.forEach(function(x){ el.removeEventListener(x[0],x[1]); });
    };
  },[open,on]);
  const start=function(e){
    if(!open||!on||busy.current||!(e.touches&&e.touches[0])) return;
    const target=e.target;
    if(target&&target.closest&&target.closest("input,textarea,select,[data-noswipe]")) return;
    const t=e.touches[0];
    dr.current={x:t.clientX,a:t.clientX,y:t.clientY,d:0,t:Date.now(),axis:null,m:[[e.timeStamp,t.clientX]]};
  };
  const motion=function(e){
    if(!dr.current||busy.current||!(e.touches&&e.touches[0])) return;
    const t=e.touches[0], dx=t.clientX-dr.current.x, dy=t.clientY-dr.current.y;
    dr.current.m=dr.current.m.slice(-4).concat([[e.timeStamp,t.clientX]]);
    if(dr.current.axis===null){
      dr.current.axis=gestureAxis(dx,dy);
      if(!dr.current.axis){ dr.current.a=t.clientX; return; }
      if(dr.current.axis!=="x"){ dr.current=null; return; }
      /* `a`: desde donde cuenta lo que se pinta (26/12/2026). Lo recorrido hasta saber que va de lado no se pinta, o la
         página daba un salto de 12 px al empezar; y si aún volvía de otro tirón, se coge donde se ve. Para irse cuenta todo. */
      if(!opts.hoja&&ref.current) dr.current.a-=new DOMMatrixReadOnly(getComputedStyle(ref.current).transform).m41;
    }
    if(dx<=0) return;
    dr.current.d=dx;
    const v=Math.max(0,t.clientX-dr.current.a);
    move(v,Math.min(1,v/(window.innerWidth||360)));
    if(e.cancelable) e.preventDefault();
    if(e.stopPropagation) e.stopPropagation();
  };
  const fin=function(no,ts){
    const d=dr.current; dr.current=null;
    if(!d) return;
    // Un toque para abrir categoría no ha arrastrado nada: no imponer una matriz al scroller.
    if(opts.plainScroll&&(d.axis!=="x"||d.d<=0)) return;
    const w=mcAnchoGesto((ref.current&&ref.current.clientWidth)||window.innerWidth||360);
    if(!no&&(d.d>w*.28||(d.d/Math.max(1,Date.now()-d.t)>.45&&d.d>52))){
      const u=d.m[d.m.length-1][1], v=Math.max(0,u-d.m[0][1])/Math.max(1,ts-d.m[0][0]);
      close(v*420/Math.max(1,(ref.current?ref.current.offsetWidth:360)*1.04-(u-d.a)));
      return;
    }
    reset();
  };
  const end=function(e){ fin(false,e.timeStamp); }, cancel=function(){ fin(true); };
  return {close:close};
}

/* PRIMERA VEZ DE UN GLIFO DE OTRA FUENTE (P1-13, trazas del 9/11 con la CPU a ×6). Un emoji o
   un símbolo que Manrope no tiene obliga al navegador a buscar otra fuente del sistema, y esa
   búsqueda se guarda por TAMAÑO y PESO: los iconos de categoría de Apuntar (19 px, 700) costaban
   ~120 ms la primera vez aunque los mismos emojis ya salieran en Gastos con otro tamaño. Se pagan
   una vez en un hueco libre, con las mismas clases que la hoja, fuera de la pantalla. No toca el
   bloqueo de hojas (`mcSheetLock`): medido, quitarlo no movía nada. */
function mcCalentarGlifos(){
  try{
    const d=document.createElement("div");
    d.setAttribute("aria-hidden","true");
    d.style.cssText="position:fixed;left:-9999px;top:0;width:300px;visibility:hidden;pointer-events:none;contain:strict;height:200px;";
    const cat=document.createElement("span"), ic=document.createElement("span");
    cat.className="v4-ficha-cat"; ic.className="v4-ficha-cat-icon";
    ic.textContent=CATEGORIES.map(function(c){ return c.icon; }).join("");
    cat.appendChild(ic); d.appendChild(cat);
    document.body.appendChild(d);
    void d.offsetHeight;
    mcScheduleIdle(function(){ if(d.parentNode) d.parentNode.removeChild(d); });
  }catch(e){}
}
/* Capas premontadas con `content-visibility:hidden` (segmentos de Plan): se montan en un hueco
   libre, pero su PRIMERA maquetación —texto, emojis, fuentes— se quedaba para el toque que las
   enseña (Recibos→Deudas, 133 ms a ×6). Se maqueta una vez aquí, aún con alto 0, y vuelve a
   `hidden`, que conserva lo maquetado: al enseñarla solo queda pintarla. */
function mcCalentarCapa(el){
  if(!el||!el.style||el.style.contentVisibility!=="hidden") return;
  try{ el.style.contentVisibility="visible"; void el.offsetHeight; }catch(e){}
  el.style.contentVisibility="hidden";
}
/* `soloVelo`: hojas que cuelgan de <body> con su velo a pantalla completa (las de Recibos, Apuntar
   y la ficha de un gasto). El velo
   ya se queda todos los toques, así que no hace falta apagar la app de detrás con `sheet-shell-off`:
   sus dos reglas (`pointer-events` en `.app-shell` y `touch-action` en `.page`) son propiedades que
   se HEREDAN, y cambiarlas recalcula el estilo de la pantalla entera (~700 nodos en Recibos) en el
   mismo fotograma en que la hoja empieza a subir, y otra vez al cerrarla: a 6× de CPU, 20 ms de 80
   (medido con traza, 10/11/2026). Las demás hojas siguen como estaban. */
/* ENSAYO EN SECO (10/11/2026). La PRIMERA vez que se abre una hoja cuesta el doble o el triple que
   las siguientes: el motor compila su código en ese momento, y cada fuente a un tamaño y un peso
   que aún no han salido se prepara ahí mismo (con la CPU a ×6: «¿Te llega?» 83 ms la primera vez y
   33 después; «Editar» un recibo, 133 y 67). Aquí se monta, se maqueta y se desmonta dentro de la
   MISMA tarea y en un hueco libre: no llega a pintarse y nada puede verla ni tocarla. Va en una
   raíz de React aparte y con `ensayo` en las props de quien se ensaya, que es quien deja sin poner
   su candado, su entrada de Atrás y sus clases en <html> (una marca global la leería también la
   app si le tocara repintar justo dentro de este `flushSync`). */
/* NI EN MITAD DE UN GESTO (18/11/2026). Los ensayos esperan un hueco libre, pero un dedo que
   arrastra despacio deja huecos de sobra entre `touchmove` y `touchmove`, y el ensayo caía ahí: al
   deslizar de Plan a Cartera nada más entrar en Plan, tareas de 60-270 ms a ×6 en mitad del gesto
   (traza con pila: el `mcEnsayar` de las hojas de Recibos, no el montaje de Cartera). Con un dedo
   puesto o un scroll de hace nada, el ensayo se aplaza hasta que la pantalla esté quieta; y si al
   volver hay una hoja abierta, también (sería ensayar la que ya se está viendo).
   Recién abierta la app pide más calma (24/12/2026): quien entra y se mueve deja huecos de un segundo
   entre toque y toque, y los ensayos caían todos ahí (150-250 ms seguidos con la CPU a ×4). La entrada
   cuenta como movimiento: si no, uno se colaba antes del primer toque. Y van en cola, de uno en uno: al parar
   caían todos de golpe.
   Tampoco hay ya un tope de esperas: agotado, el ensayo se hacía igual, justo con el dedo puesto. */
/* NI EN LA ENTRADA (13/12/2026). Con el splash recién quitado sube el contador del patrimonio y se dibuja la
   gráfica: un ensayo ahí congelaba la entrada 250 ms a ×6. Se espera a que termine (`mcEntradaResta`). */
let _mcDedos=-1, _mcGestoMs=-1e9, _mcEntradaMs=-1e9;
const _mcEnsayos=[];
let _mcEnsayoGen=0;
function mcEntradaResta(){ return Math.max(0,_mcEntradaMs+1500-performance.now()); }
(function(){
  try{
    window.addEventListener("mc-splash-gone",function(){ _mcGestoMs=_mcEntradaMs=performance.now(); },{once:true});
    // Inicio cuelga de este otro aviso: si al posarse ella él ya está deslizando, repinta cuando pare. La cifra ya es la buena.
    addEventListener("mc-suelo",()=>mcEnCalma(()=>dispatchEvent(new Event("mc-posada"))));
    const o={capture:true,passive:true};
    const marca=function(e){ _mcDedos=e&&e.touches?e.touches.length:0; _mcGestoMs=performance.now(); };
    window.addEventListener("touchstart",marca,o);
    window.addEventListener("touchend",marca,o);
    window.addEventListener("touchcancel",marca,o);
    window.addEventListener("scroll",function(){ _mcGestoMs=performance.now(); },o);
    document.addEventListener("visibilitychange",()=>{ while(document.hidden&&_mcCola[0]) _mcSale(); });
  }catch(e){}
})();
function mcGestoVivo(){ const ya=performance.now(); return _mcDedos>0||ya-_mcGestoMs<(ya-_mcEntradaMs<12000?2500:600); }
// Lo mismo para lo que repinta al abrir (`mcEnCalma`), pero solo si él ya ha tocado (`_mcDedos` nace en -1): el scroll que hace sola la app no cuenta.
function mcMoviendo(quieto){ const ya=performance.now(); return _mcDedos>=0&&ya-_mcEntradaMs<12000&&(_mcDedos>0||ya-_mcGestoMs<quieto); }
function mcEnsayar(el){ if(_mcEnsayos.push(el)===1) mcEnsayaUno(_mcEnsayoGen); }
// Cambia quien mira la app: la cola se vacía y el turno que quedara esperando ya no vale.
function mcEnsayosFuera(){ _mcEnsayos.length=0; _mcEnsayoGen++; }
function mcEnsayaUno(gen){
  if(gen!==_mcEnsayoGen) return;
  const h=document.documentElement.classList, luego=function(){ setTimeout(function(){ mcScheduleIdle(function(){ mcEnsayaUno(gen); },1500); },700); };
  if(mcGestoVivo()||h.contains("sheet-open")||h.contains("bills-open")){ luego(); return; }
  let host=null, root=null;
  try{
    host=document.createElement("div");
    host.setAttribute("aria-hidden","true");
    document.body.appendChild(host);
    root=ReactDOM.createRoot(host,{identifierPrefix:"ens"});
    ReactDOM.flushSync(function(){ root.render(_mcEnsayos[0]); });
    void document.body.offsetHeight;
  }catch(e){}
  try{ if(root) root.unmount(); }catch(e){}
  if(host&&host.parentNode) host.parentNode.removeChild(host);
  _mcEnsayos.shift();
  if(_mcEnsayos.length) luego();
}
/* Un ensayo suelto (Apuntar, la ficha de un gasto) en el primer hueco libre pasada `espera`: con
   una hoja abierta o algo moviéndose se aplaza, que ocupa el hilo lo que la primera apertura de
   verdad. `hacer` devuelve el elemento a ensayar, o nada si ya no hace falta. Devuelve cómo
   cancelarlo. */
function mcEnsayarEnHueco(hacer, espera){
  let vivo=true, tm=0, esperas=0;
  const sigue=function(dl){
    if(!vivo) return;
    const h=document.documentElement.classList, resta=mcEntradaResta();
    if(resta>0){ tm=setTimeout(function(){ mcScheduleIdle(sigue,1500); },resta); return; }
    if(h.contains("sheet-open")||h.contains("bills-open")){ tm=setTimeout(function(){ mcScheduleIdle(sigue,1500); },2000); return; }
    if(dl&&!dl.didTimeout&&typeof dl.timeRemaining==="function"&&dl.timeRemaining()<8&&esperas<10){
      esperas++; tm=setTimeout(function(){ mcScheduleIdle(sigue,1500); },150); return;
    }
    vivo=false;
    try{ const e=hacer(); if(e) mcEnsayar(e); }catch(err){}
  };
  tm=setTimeout(function(){ mcScheduleIdle(sigue,1500); },espera);
  return function(){ vivo=false; clearTimeout(tm); };
}
let _mcSheetLocks=0, _mcSheetDuros=0, _mcSheetPrevOverflow="";
function mcSheetLock(soloVelo){
  if(_mcSheetLocks===0){
    _mcSheetPrevOverflow=document.body.style.overflow;
    document.documentElement.classList.add("sheet-open");
  }
  _mcSheetLocks++;
  if(!soloVelo&&_mcSheetDuros++===0) document.documentElement.classList.add("sheet-shell-off");
  document.body.style.overflow="hidden";
}
function mcSheetUnlock(soloVelo){
  _mcSheetLocks=Math.max(0,_mcSheetLocks-1);
  if(!soloVelo){
    _mcSheetDuros=Math.max(0,_mcSheetDuros-1);
    if(_mcSheetDuros===0) document.documentElement.classList.remove("sheet-shell-off");
  }
  if(_mcSheetLocks===0){
    document.body.style.overflow=_mcSheetPrevOverflow;
    document.documentElement.classList.remove("sheet-open");
  }
}
/* TRAMPA DE TAB DE UN DIÁLOGO, una sola para todos (estaba copiada siete veces, con el selector y
   el filtro un poco distintos en cada una). Tab desde el último enfocable —o desde fuera de la
   lista, como el título con tabIndex=-1— va al primero; Mayús+Tab desde el primero o desde fuera,
   al último. Enfocable: a la vista, sin `disabled` y fuera de un `inert`. Devuelve false si no hay
   ninguno, y quien llama decide qué hacer con la tecla. */
function mcTabTrap(e, root){
  const list=Array.prototype.filter.call(root.querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'),
    function(el){ return !el.disabled&&el.getClientRects().length>0&&!el.closest("[inert]"); });
  if(!list.length) return false;
  const first=list[0], last=list[list.length-1], at=list.indexOf(document.activeElement);
  if(e.shiftKey&&at<=0){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey&&(at<0||at===list.length-1)){ e.preventDefault(); first.focus(); }
  return true;
}
/* Sheet bottom: swipe hacia abajo para cerrar en TODA la ficha (no solo el asa).
   Un gesto que empezó desplazando contenido le pertenece entero al scroller; solo una bajada
   NUEVA, ya desde el borde superior, mueve la hoja. Transferirlo a mitad era el salto del vídeo. */
function useSheetSwipe(open, onClose, opts){
  opts=opts||{};
  const sheetRef=useRef(null);
  const closeTimer=useRef(null);
  const lockHeld=useRef(false);
  const startY=useRef(0), startX=useRef(0), dy=useRef(0), dragging=useRef(false), armed=useRef(false), axis=useRef(null), closing=useRef(false), scrollHost=useRef(null);
  const previa=useRef(0), ancla=useRef(0), vuelta=useRef(null), muestras=useRef([]), tocada=useRef(false);
  /* El candado entra antes del primer paint de la hoja. Con useEffect había un fotograma en que
     el fondo aún podía desplazarse y el siguiente recalculaba todo al bloquearlo: en el vídeo
     real la ficha parecía recolocarse justo después de abrir (feedback 2026-09-17). */
  useLayoutEffect(function(){
    if(!open) return undefined;
    closing.current=false;
    mcSheetLock(opts.soloVelo); lockHeld.current=true;
    const block=function(e){
      const sheet=sheetRef.current;
      /* Las hojas hijas son portales hermanos en body, no descendientes del `sheetRef` padre.
         Dejar pasar cualquier `.v4-sheet` evita que el candado del padre mate el scroll táctil
         de «Todas las categorías» mientras mantiene bloqueado todo lo que queda detrás. */
      const inSheet=e.target&&e.target.closest&&e.target.closest(".v4-sheet,.mc-panel");
      if((sheet && sheet.contains(e.target))||inSheet) return;
      if(e.cancelable) e.preventDefault();
    };
    document.addEventListener("touchmove", block, {passive:false, capture:true});
    /* Desde que se toca o se escribe algo dentro puede haber algo sin guardar: un tirón corto, que sale sin querer, ya no la
       baja (26/12/2026). Las teclas cuentan estén donde estén: el importe se escribe sin foco en ningún campo. */
    tocada.current=false;
    const toca=function(e){ if(e.type==="keydown"||(sheetRef.current&&sheetRef.current.contains(e.target)&&e.target.closest("button,a,input,textarea,select,label,[role=button]"))) tocada.current=true; };
    ["click","input","keydown"].forEach(function(k){ document.addEventListener(k,toca,true); });
    return function(){
      document.removeEventListener("touchmove", block, {capture:true});
      ["click","input","keydown"].forEach(function(k){ document.removeEventListener(k,toca,true); });
      /* Hay hojas anidadas (Modificar > Todas las categorías). Solo la última devuelve el
         scroll: si la hija lo soltaba, la lista se movía detrás durante su salida animada. */
      if(closeTimer.current){ clearTimeout(closeTimer.current); closeTimer.current=null; }
      if(lockHeld.current){ lockHeld.current=false; mcSheetUnlock(opts.soloVelo); }
    };
  },[open]);
  /* React escucha touchmove en pasivo: su preventDefault no frena al scroller, y al tirar de la
     hoja desde el cuerpo el contenido se estiraba (la ola de Android) a la vez que bajaba. Este,
     nativo y decidido en el mismo toque, se queda la bajada solo cuando el scroller ya está arriba. */
  useEffect(function(){
    const el=opts.nativeScroll&&open?sheetRef.current:null;
    if(!el) return undefined;
    const tm=function(e){
      const t=e.touches&&e.touches[0], sc=scrollHost.current;
      if(!t||!armed.current||closing.current||!sc||sc.scrollTop>0) return;
      const ddy=t.clientY-startY.current, ddx=t.clientX-startX.current;
      if(ddy>0&&Math.abs(ddx)<=ddy&&e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchmove",tm,{passive:false});
    return function(){ el.removeEventListener("touchmove",tm); };
  },[open]);
  const onTouchStart=function(e){
    // Portal a body pero el árbol React sigue bajo la tab: sin esto el swipe de tabs
    // del viewport se come el scroll horizontal de chips (editar gasto ≠ Apuntar — 2026-07-17).
    if(e&&e.stopPropagation) e.stopPropagation();
    if(closing.current) return;
    if(!(e.touches&&e.touches[0])) return;
    armed.current=true;
    dragging.current=true; dy.current=0; axis.current=null;
    startY.current=previa.current=e.touches[0].clientY; startX.current=e.touches[0].clientX;
    muestras.current=[[e.timeStamp,startY.current]];
    /* En Apuntar/Modificar scrollea `.v4-sheet-body`, no la hoja exterior (esta lleva
       overflow:hidden para fijar la CTA). Mirar siempre `sheet.scrollTop` daba cero y convertía
       un scroll normal hacia arriba en un tirón de cierre de toda la ficha. */
    const target=e.target&&e.target.closest?e.target.closest(".v4-sheet-body"):null;
    scrollHost.current=target&&sheetRef.current&&sheetRef.current.contains(target)?target:sheetRef.current;
    /* Las fichas de Recibos scrollean por dentro (`.rp4-body`) y antes solo bajaban desde el asa:
       desde el cuerpo no había forma de tirarlas («no se puede tirar hacia abajo», vídeo del dueño,
       8/11). Manda el scroller de verdad: arriba del todo, la bajada es de la hoja. */
    if(opts.nativeScroll){
      let sc=sheetRef.current;
      for(let n=e.target;n&&n!==sheetRef.current&&n.nodeType===1;n=n.parentElement){
        if(n.scrollHeight>n.clientHeight+1&&/(auto|scroll)/.test(getComputedStyle(n).overflowY)){ sc=n; break; }
      }
      scrollHost.current=sc;
    }
  };
  const onTouchMove=function(e){
    if(e&&e.stopPropagation) e.stopPropagation();
    if(!dragging.current||!armed.current||closing.current) return;
    const el=sheetRef.current;
    const t=e.touches[0], ddy=t.clientY-startY.current, ddx=t.clientX-startX.current;
    muestras.current=muestras.current.slice(-4).concat([[e.timeStamp,t.clientY]]);
    if(axis.current===null){
      if(Math.abs(ddx)<8 && Math.abs(ddy)<8){ previa.current=t.clientY; return; }
      if(Math.abs(ddx)>Math.abs(ddy)*1.1){
        dragging.current=false; armed.current=false; return;
      }
      axis.current="y"; ancla.current=previa.current;
    }
    const scroller=scrollHost.current;
    if(scroller && scroller.scrollTop>0){
      dy.current=0; if(el){ el.classList.remove("dragging"); el.style.transform=""; }
      // Este gesto ya pertenece al scroll. Si alcanza el borde a mitad, no saltamos de golpe a
      // mover la hoja con todo el recorrido acumulado; un tirón nuevo sí podrá cerrarla.
      dragging.current=false; armed.current=false;
      return;
    }
    if(ddy<=0){
      if(el&&dy.current>0) vuelve(el);
      dy.current=0;
      // Dedo hacia arriba = bajar por el contenido. Queda en manos del scroller hasta soltar.
      dragging.current=false; armed.current=false;
      return;
    }
    // Resistencia tipo sheet (no 1:1): se siente más natural al tirar.
    const resist=Math.min(ddy*0.92, ddy);
    dy.current=resist;
    if(el){
      /* Si aún volvía del tirón anterior, o aún subía al abrirse, se coge donde se ve y no desde arriba. `sheetup` manda sobre
         el transform inline: sin quitarla, la hoja no seguía al dedo hasta acabar de subir y entonces saltaba (26/12/2026). */
      if(!el.classList.contains("dragging")){
        ancla.current-=new DOMMatrixReadOnly(getComputedStyle(el).transform).m42/0.92;
        clearTimeout(vuelta.current); vuelta.current=null; el.style.transition=""; el.style.animation="none";
      }
      el.classList.add("dragging");
      /* Se pinta lo que anda el dedo desde que se sabe que baja. Los 8 px que hacen falta para saberlo salían de golpe al
         empezar (26/12/2026; la regla del carrusel). Para cerrar sigue contando todo el recorrido (`dy`). */
      el.style.transform="translate3d(0,"+Math.max(0,(t.clientY-ancla.current)*0.92)+"px,0)";
    }
    // Sin preventDefault: React escucha touchmove como pasivo, así que no paraba nada y solo dejaba
    // «Unable to preventDefault inside passive event listener» en la consola (P2-11). Lo que
    // impide el scroll mientras se arrastra la hoja es su `touch-action`.
  };
  const vuelve=function(el){
    el.classList.remove("dragging");
    if(mcReduced()){ el.style.transition=""; el.style.transform=""; return; }
    const snapMs=opts.snapMs||280;
    // Los -8 ms: una transición nueva enseña su salida en el primer fotograma, y la hoja se quedaba clavada uno al soltar.
    el.style.transition="transform "+snapMs+"ms "+(opts.snapEase||"cubic-bezier(.32,.72,0,1)")+" -8ms";
    el.style.transform="translate3d(0,0,0)";
    // Un toque en ✕ o Guardar también pasa por aquí (touchend antes del click que cierra). Si la
    // hoja ya está saliendo, borrar su transform la devolvía arriba antes de desmontarse: en su
    // móvil, la hoja de Deudas reaparecía de golpe al final del cierre (medido 2026-10-17).
    clearTimeout(vuelta.current);
    vuelta.current=setTimeout(function(){ vuelta.current=null; if(closing.current) return; try{ el.style.transition=""; el.style.transform=""; }catch(err){} },snapMs);
  };
  const runClose=function(done,fromDrag,vel){
    if(closing.current) return;
    const finish=typeof done==="function"?done:onClose;
    const el=sheetRef.current;
    if(!el||mcReduced()){ finish(); return; }
    closing.current=true;
    // El transform arranca antes del setState/guardado que pueda ejecutar quien cierra: al vivir
    // en el compositor sigue avanzando aunque React tenga que recalcular la lista de Gastos.
    el.classList.remove("dragging");
    // Soltar tras arrastrar sigue con la curva rápida: continúa la velocidad del dedo. Atrás, ✕,
    // Guardar y tocar el velo salen de parado, y con esa curva la hoja hacía el 71 % del camino en
    // 66 ms y el velo se aclaraba igual de golpe: en su móvil desaparecía en ~120 ms por atrás,
    // borde o ✕ («se baja rápido y no suave» en todas las hojas; en Deudas, la más alta, se leía
    // como parpadeo — beta 4.26.140.1, 2026-10-17). Sin dedo, el ritmo pausado de la apertura.
    const ms=fromDrag?(opts.closeMs||300):420;
    // El fondo se libera al empezar la salida, no al desmontar: esperar esos 200–320 ms
    // recupera el tirón que ya se había eliminado (revisión independiente 2026-09-24).
    if(lockHeld.current){ lockHeld.current=false; mcSheetUnlock(opts.soloVelo); }
    /* Y sale justo a la del dedo (`vel`: parte de lo que falta por bajar, por ms). Con una curva fija, las hojas bajas (un
       recibo, un banco) frenaban de 20 px por fotograma a 3 y volvían a acelerar, y las altas pegaban un tirón (26/12/2026). */
    const ease=fromDrag?(opts.closeEase||mcCurvaDedo((vel||0)*ms)):"cubic-bezier(.3,0,.2,1)";
    // `sheetup` sigue mandando sobre el transform inline mientras la entrada no ha terminado:
    // cerrar a medias devolvía la hoja hacia arriba y luego saltaba abajo (1/11/2026).
    const sheetNow=getComputedStyle(el).transform;
    el.style.animation="none";
    el.style.transform=sheetNow;
    void el.offsetWidth;
    el.style.transition="transform "+ms+"ms "+ease+(fromDrag?" -8ms":"");
    el.style.transform="translate3d(0,110%,0)";
    // El velo se va con la hoja, mismo tiempo y curva. Antes solo bajaba la hoja y el velo se
    // quedaba al 28 % hasta desmontarse: la pantalla entera se aclaraba de golpe en el último
    // fotograma, medido en Deudas, Metas y también Apuntar (beta 4.26.139.1, 2026-10-17).
    const back=el.parentElement;
    if(back&&back.classList.contains("v4-sheet-back")){
      // El velo es el ::before y su entrada anima opacity (`sheetveil`). Mientras dura, esa
      // animación gana a la transición: sin congelarla, el opacity:0 de .v4-sheet-out no se
      // ve hasta que la entrada termina y el velo salta (1/11/2026). Se deja la opacidad que
      // se ve ahora y, al frame siguiente, se funde con la bajada. will-change solo lo pone
      // esa clase, no el reposo.
      const cur=getComputedStyle(back,"::before").opacity;
      back.style.setProperty("--sheet-veil",cur);
      back.classList.add("v4-sheet-hold");
      void back.offsetWidth;
      back.style.setProperty("--veil-ms",ms+"ms");
      back.style.setProperty("--veil-ease",ease);
      back.classList.add("v4-sheet-out");
    }
    const acaba=function(){
      clearTimeout(closeTimer.current);
      closeTimer.current=null;
      closing.current=false;
      finish();
    };
    /* A los `ms` del reloj de JS la bajada puede no haber acabado: con el hilo cargado la transición arranca
       más tarde que el `setTimeout`, y la hoja se quitaba con el velo aún al 23 % (rojo de
       `plan-velo-fundido`, 13/12/2026). Si queda algo en marcha se espera a que acabe y a que se pinte
       (`finished` avisa antes de pintar el último fotograma: de ahí los dos rAF). Con tope: `finish`
       puede ser un Guardar, y con la app en segundo plano no hay fotogramas. El ::before solo sale
       pidiendo el subárbol. */
    closeTimer.current=setTimeout(function(){
      const host=back||el;
      const quedan=host.getAnimations?host.getAnimations({subtree:true}).filter(function(a){
        const de=a.effect&&a.effect.target;
        return (de===el&&a.transitionProperty==="transform")||(de===back&&a.transitionProperty==="opacity");
      }):[];
      if(!quedan.length){ acaba(); return; }
      const tope=closeTimer.current=setTimeout(acaba,600);
      // Desmontada o reabierta mientras tanto: el tope ya no es el suyo y no cierra nada.
      const pintado=function(){ if(closeTimer.current===tope) acaba(); };
      Promise.allSettled(quedan.map(function(a){ return a.finished; })).then(function(){
        requestAnimationFrame(function(){ requestAnimationFrame(pintado); });
      });
    },ms);
  };
  const closeAnimated=function(done){ runClose(done,false); };
  const onTouchEnd=function(e){
    if(e&&e.stopPropagation) e.stopPropagation();
    if(closing.current) return;
    /* Un toque (sin arrastre hacia abajo) no tiene nada que devolver a su sitio. Antes también pasaba por
       el «vuelve arriba» de abajo y escribía `translate3d(0,0,0)`: cada toque en un botón de la hoja la
       subía a una capa nueva durante 280 ms. En su WebView a 120 Hz esa capa nacía sin pintar mientras
       el contenido cambiaba de alto, y la hoja entera se veía transparente 4-5 fotogramas: el «flash
       raro» al plegar «Más opciones» (vídeo del 12/11, Tus recibos asomando por detrás). */
    if(dy.current<=0){ dragging.current=false; armed.current=false; axis.current=null; scrollHost.current=null; return; }
    dragging.current=false; armed.current=false; axis.current=null;
    const dist=dy.current; dy.current=0; scrollHost.current=null;
    const el=sheetRef.current;
    if(!el){ if(dist>80) onClose(); return; }
    // Lo último que bajó el dedo llega con el toque de soltar: se pinta antes de que la hoja recupere su transición.
    void el.offsetWidth;
    const m=muestras.current, y=m[m.length-1][1], v=Math.max(0,y-m[0][1])*0.92/Math.max(1,e.timeStamp-m[0][0]);
    // Un tirón corto pero rápido también la baja, como en las páginas y el perfil (antes rebotaba, 26/12/2026), si no se ha tocado nada.
    if(dist>80||(dist>52&&v>.45&&!tocada.current)) runClose(null,true,v/Math.max(1,el.offsetHeight*1.1-(y-ancla.current)*0.92)); else vuelve(el);
  };
  const onTouchCancel=function(e){
    if(e&&e.stopPropagation) e.stopPropagation();
    // Un segundo toque cancelado durante la salida no puede borrar su transform:
    // devolvía la ficha a su sitio antes de que el temporizador la desmontase.
    if(closing.current) return;
    // Android puede cancelar un toque al entregar el scroll al WebView. No es un `touchend`:
    // confirmar aquí el cierre hacía que una ficha desapareciera o rebotara sin que él la soltara.
    const bajaba=dy.current>0, el=sheetRef.current;
    dragging.current=false; armed.current=false; axis.current=null; dy.current=0; scrollHost.current=null;
    // Vuelve como al soltar: la del bróker, que no lleva transición en su CSS, saltaba arriba de golpe (26/12/2026).
    if(el&&bajaba) vuelve(el);
  };
  return { sheetRef:sheetRef, close:closeAnimated,
    sheetTouch:{ onTouchStart:onTouchStart, onTouchMove:onTouchMove, onTouchEnd:onTouchEnd, onTouchCancel:onTouchCancel } };
}

/* Cuentas y brókers comparten el mismo HOLD y arrastre. La callback ref vuelve a enlazar
   cuando se remonta una lista; el callback de movimiento lee el estado actual sin desmontar
   listeners durante el gesto (19/10/2026). Cada pantalla conserva su modelo de orden. */
function useListLongPress(selector, attribute, enabled, onMove){
  const moveRef=React.useRef(onMove); moveRef.current=onMove;
  const listCleanRef=React.useRef(null);
  const dragRef=React.useRef(null);
  const suppressClickRef=React.useRef(0);
  const [drag,setDrag]=React.useState(null);
  /* Al soltar, cada fila va andando a su sitio: cambiaban de orden de golpe, 68-83 px en un fotograma (26/12/2026). `antes`: dónde
     se veía el centro de cada bloque (la fila levantada va algo más grande, y su borde mentiría). */
  const antesRef=React.useRef(null);
  const bloques=function(node){
    const m=new Map(); let lista=node.querySelector(selector); if(lista) lista=lista.parentNode;
    // En la pantalla de Inversiones cada fila va dentro de su tarjeta, y se mueve la tarjeta entera.
    if(lista&&lista!==node) lista=lista.parentNode;
    if(lista) Array.prototype.forEach.call(lista.children,function(el){ const r=el.getBoundingClientRect(); m.set(el,r.top+r.height/2); });
    return m;
  };
  React.useLayoutEffect(function(){
    const a=antesRef.current; if(!a) return;
    const zoom=a.node.getBoundingClientRect().width/(a.node.offsetWidth||1)||1; let movidas=0;
    bloques(a.node).forEach(function(y,el){
      const d=a.y.has(el)?(a.y.get(el)-y)/zoom:0; if(Math.abs(d)<1) return;
      movidas++;
      if(el.animate) el.animate([{transform:"translateY("+d+"px)"},{transform:"none"}],{duration:260,easing:"cubic-bezier(.22,.61,.36,1)"});
    });
    if(movidas) antesRef.current=null;
  });
  const bindListDrag=React.useCallback(function(node){
    if(listCleanRef.current){ listCleanRef.current(); listCleanRef.current=null; }
    if(!node || !enabled) return;
    const HOLD=380, carril=node.closest(".track-nativo");
    // Una fila de Cartera en reposo debe poder desplazarse aunque JS
    // esté ocupado. Solo se reserva el gesto tras la pulsación larga.
    const levanta=activa=>{
      node.classList.toggle("reordering",activa);
      if(carril&&carril.mcOrdena) carril.mcOrdena(activa);
    };
    const onTS=function(e){
      if(carril&&e.touches.length!==1) return;
      const btn=e.target.closest&&e.target.closest(selector);
      if(!btn||!node.contains(btn)) return;
      if(e.target.closest&&e.target.closest(".v4-link-mini,a,input")) return;
      const tch=e.touches&&e.touches[0]; if(!tch) return;
      const id=btn.getAttribute(attribute);
      const d={from:id,to:id,startX:tch.clientX,startY:tch.clientY,active:false,timer:null};
      d.timer=setTimeout(function(){
        d.active=true;
        levanta(true);
        dragRef.current=d;
        setDrag({from:d.from,to:d.to});
        try{ navigator.vibrate&&navigator.vibrate(15); }catch(_){}
      },HOLD);
      dragRef.current=d;
    };
    const onTM=function(e){
      const d=dragRef.current; if(!d) return;
      const tch=e.touches&&e.touches[0]; if(!tch) return;
      if(!d.active){
        if(Math.abs(tch.clientX-d.startX)>10||Math.abs(tch.clientY-d.startY)>10){
          clearTimeout(d.timer); dragRef.current=null;
        }
        return;
      }
      if(!carril) e.preventDefault();
      e.stopPropagation();
      const hit=document.elementFromPoint(tch.clientX,tch.clientY);
      const row=hit&&hit.closest&&hit.closest(selector);
      if(!row||!node.contains(row)) return;
      const to=row.getAttribute(attribute);
      if(!to||to===d.to) return;
      d.to=to; setDrag({from:d.from,to:d.to});
    };
    // Si el sistema corta el gesto (una llamada, el borde del móvil), nadie ha soltado: el orden se queda como estaba.
    const onTE=function(e){
      const d=dragRef.current; if(!d) return;
      clearTimeout(d.timer);
      if(d.active){
        levanta(false);
        suppressClickRef.current=Date.now()+450;
        if(d.from!==d.to&&e.type==="touchend"){
          antesRef.current=mcReduced()?null:{node:node,y:bloques(node)};
          setTimeout(function(){ antesRef.current=null; },300); // si al final no se movió nada, que no lo estrene otro repintado
          moveRef.current(d.from,d.to);
        }
        setDrag(null);
      }
      dragRef.current=null;
    };
    const quita=mcTacto(node,!!carril,onTS,onTM,onTE);
    listCleanRef.current=function(){
      quita();
      const d=dragRef.current;
      if(d){
        clearTimeout(d.timer);
        if(carril&&d.active) levanta(false);
        dragRef.current=null;
      }
    };
  },[enabled,selector,attribute]);
  React.useEffect(function(){
    return function(){ if(listCleanRef.current){ listCleanRef.current(); listCleanRef.current=null; } };
  },[]);
  return {bind:bindListDrag,drag:drag,suppressClickRef:suppressClickRef};
}

/* Orden guardado por clave en settings.secOrder[tab] (viaja con la cuenta). Hoy solo lo escriben
   los brókers («inv», arrastrando su fila); el de los bloques de Cartera ya no se edita desde que se
   quitó «⇅ Ordenar secciones» (16/11/2026), pero se sigue leyendo para no recolocarle la pantalla. */
function secOrderOf(s, tab, allIds){
  const stored=(((s&&s.settings)||{}).secOrder||{})[tab];
  const saved=(Array.isArray(stored)?stored:[]).filter(function(id,i,a){ return allIds.indexOf(id)>=0&&a.indexOf(id)===i; });
  return saved.concat(allIds.filter(function(id){ return saved.indexOf(id)<0; }));
}
// Solo se mueve una clave visual; los objetos financieros y las demás preferencias se conservan.
function moveSectionInList(s, tab, allIds, from, to){
  const order=secOrderOf(s,tab,allIds), i=order.indexOf(from), j=order.indexOf(to);
  if(i<0||j<0||i===j) return s;
  order.splice(i,1); order.splice(j,0,from);
  return Object.assign({},s,{settings:Object.assign({},s.settings,{secOrder:Object.assign({},(s.settings||{}).secOrder,{[tab]:order})})});
}
function brokerGroupsInOrder(s, groups){
  // Devuelve las TERNAS originales: convertirlas en ids hizo desaparecer todos los brókers en 4.7.1.
  return secOrderOf(s,"inv",groups.map(function(g){ return g[0]; })).map(function(id){
    return groups.find(function(g){ return g[0]===id; });
  });
}

/* Calendario de la casa (2026-08-17). El `input type="date"` abre el picker nativo de Android
   (gris, en inglés, tipografía ajena) — el mismo rechazo que se llevó a prompt/confirm en la
   v3.100.0. Aquí se elige el día con la misma pinta que el resto de sheets. Fecha LOCAL, no
   UTC: `toISOString().slice(0,10)` a las 23h en España ya es el día siguiente. */
function isoLocal(d){
  return dayKey(d||new Date());
}
function fmtIsoCorto(iso){
  if(!iso) return "—";
  const d=parseDate(String(iso).slice(0,10));
  if(!d||isNaN(d.getTime())) return String(iso).slice(0,10);
  return d.toLocaleDateString(loc(),{weekday:"short",day:"numeric",month:"short"});
}
// `soloMes`: el valor es un mes sin día (la fecha límite de una meta); ningún día queda marcado como elegido (filtro 253).
/* #754 (edición moderna): `rango` {desde,hasta} pinta el tramo (Viaje), `min` apaga los días anteriores y el mes se
   pasa también DESLIZANDO la rejilla, con el mes nuevo entrando desde el lado del gesto. `data-noswipe`: el gesto es
   del calendario, no del cambio de pestaña. `testid` deja que el que se está cerrando no choque con el que se abre. */
function McCal({value, onPick, soloMes, rango, min, testid}){
  const hoy=isoLocal();
  const sel=String(value||hoy).slice(0,10);
  const [view,setView]=useState(function(){
    const p=sel.split("-");
    return {y:+p[0]||new Date().getFullYear(), m:(+(p[1]||1))-1, dir:0};
  });
  const paso=function(d){ setView(function(v){ const m=v.m+d; return m<0?{y:v.y-1,m:11,dir:d}:m>11?{y:v.y+1,m:0,dir:d}:{y:v.y,m:m,dir:d}; }); };
  const gest=useRef(null);
  const first=new Date(view.y, view.m, 1);
  const startDow=(first.getDay()+6)%7;   // lunes = 0
  const daysIn=new Date(view.y, view.m+1, 0).getDate();
  const cells=[];
  for(let i=0;i<startDow;i++) cells.push(null);
  for(let d=1;d<=daysIn;d++) cells.push(d);
  const wd=[];
  for(let i=0;i<7;i++){
    wd.push(new Date(2023,0,2+i).toLocaleDateString(loc(),{weekday:"short"}).replace(/\./g,"").slice(0,2));
  }
  const isoOf=function(d){
    const m=view.m+1;
    return view.y+"-"+(m<10?"0":"")+m+"-"+(d<10?"0":"")+d;
  };
  const r0=rango&&rango.desde||"", r1=rango&&rango.hasta||"";
  // Deslizar: el dedo manda solo si el gesto sale horizontal; vertical, es scroll de la página.
  const gestos={
    // Un dedo que vuelve a bajar es un gesto nuevo: su click es un toque de verdad. Sin esto, tocar un día en los
    // 350 ms tras deslizar se tragaba y el día no se elegía (rojo de beta 307, «Hasta» se quedaba en «Desde», 20/12).
    onPointerDown:function(e){ gest.last=0; if(e.button!=null&&e.button!==0) return; gest.current={x:e.clientX,y:e.clientY,id:e.pointerId,h:false}; },
    onPointerMove:function(e){
      const g=gest.current; if(!g||g.id!==e.pointerId||g.h) return;
      const mx=e.clientX-g.x, my=e.clientY-g.y;
      if(Math.abs(mx)>10&&Math.abs(mx)>Math.abs(my)*1.2){ g.h=true; try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(_){} }
      else if(Math.abs(my)>10) gest.current=null;
    },
    onPointerUp:function(e){
      const g=gest.current; gest.current=null;
      if(!g||!g.h) return;
      const mx=e.clientX-g.x;
      if(Math.abs(mx)>40){ g.fin=Date.now(); gest.last=Date.now(); paso(mx<0?1:-1); }
    },
    onPointerCancel:function(){ gest.current=null; },
    onClickCapture:function(e){ if(gest.last&&Date.now()-gest.last<350){ e.stopPropagation(); e.preventDefault(); } }
  };
  return React.createElement("div",{className:"mc-cal","data-testid":testid||"mc-cal","data-noswipe":"1"},
    React.createElement("div",{className:"mc-cal-nav"},
      React.createElement("button",{type:"button","aria-label":t("cal_prev"),onClick:function(){ paso(-1); }},"‹"),
      React.createElement("div",{className:"mc-cal-title","aria-live":"polite"}, first.toLocaleDateString(loc(),{month:"long",year:"numeric"})),
      React.createElement("button",{type:"button","aria-label":t("cal_next"),onClick:function(){ paso(1); }},"›")
    ),
    React.createElement("div",{className:"mc-cal-grid mc-cal-wd"},
      wd.map(function(w,i){ return React.createElement("div",{key:i}, w); })
    ),
    React.createElement("div",Object.assign({key:view.y+"-"+view.m,className:"mc-cal-grid mc-cal-days"+(view.dir>0?" mc-cal-in-r":view.dir<0?" mc-cal-in-l":"")},gestos),
      cells.map(function(d,i){
        if(!d) return React.createElement("div",{key:"e"+i});
        const iso=isoOf(d), fuera=!!(min&&iso<min);
        const enR=r0&&r1&&iso>=r0&&iso<=r1;
        // `aria-disabled`, no `disabled`: un botón deshabilitado no da pointerdown y el gesto de deslizar empezado encima se perdía.
        return React.createElement("button",{key:iso,type:"button","aria-disabled":fuera?"true":undefined,
          className:"mc-cal-day"+(iso===sel&&!soloMes?" on":"")+(iso===hoy?" hoy":"")+(enR?" en-rango":"")+(enR&&iso===r0?" ini":"")+(enR&&iso===r1?" fin":""),
          onClick:function(){ if(!fuera) onPick(iso); }}, d);
      })
    ),
    React.createElement("button",{type:"button",className:"v4-chip"+(sel===hoy?" on":""),style:{marginTop:8},disabled:!!(min&&hoy<min),
      onClick:function(){ onPick(hoy); }}, t("cal_today"))
  );
}

/* ============================================================
   EDICIÓN MODERNA (#754, puntos 1 y 5 del encargo del 04/12). UN criterio para editar en toda la app:
   · campos `.ae-f` (los mismos 52 px, radio y foco menta que las celdas de las hojas de alta);
   · desplegable propio `AeSelect`: chips que se despliegan suaves debajo, nunca el <select> del sistema;
   · fecha `AeFecha`: el calendario de la casa (McCal) plegado debajo, nunca `input type="date"`
     (en Android abre el nativo gris; en iOS/iPad la rueda);
   · quitar: botón redondo `.ae-quitar` y, donde hay filas, DESLIZAR (`AeSwipe`): izquierda quita,
     derecha confirma. El botón se queda: deslizar es un atajo, no la única puerta.
   AeSelect y AeFecha van en `display:contents`: en una rejilla `.ae-grid` el botón ocupa su celda y lo
   que se despliega cruza la fila entera (grid-auto-flow dense rellena el hueco de al lado).
   ============================================================ */
function aeChevron(){
  return React.createElement("svg",{className:"ae-chev",width:16,height:16,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},
    React.createElement("path",{d:"M6 9l6 6 6-6"}));
}
// Lo que se despliega: montado mientras se abre y hasta que termina de cerrarse, para que también cierre suave.
function useAePliegue(open){
  const [vivo,setVivo]=useState(!!open);
  useEffect(function(){
    if(open){ setVivo(true); return; }
    const id=setTimeout(function(){ setVivo(false); }, mcReduced()?0:300);
    return function(){ clearTimeout(id); };
  },[open]);
  return vivo||!!open;
}
function AeSelect(p){
  const [o,setO]=useState(false);
  const open=p.open!=null?!!p.open:o, setOpen=p.onOpen||setO;
  const vivo=useAePliegue(open);
  const cur=(p.options||[]).find(function(x){ return x.value===p.value; });
  return React.createElement("div",{className:"ae-pl"},
    React.createElement("button",{type:"button",className:"ae-f ae-sel"+(open?" on":""),"aria-label":p.ariaLabel||undefined,"aria-haspopup":"listbox","aria-expanded":open?"true":"false",
      "data-ae-sel":p.name||"1",onClick:function(){ setOpen(!open); }},
      p.label&&React.createElement("span",{className:"ae-l"}, p.label),
      React.createElement("span",{className:"ae-v"+(cur?"":" ph")}, cur?cur.label:(p.placeholder||"—")),
      aeChevron()),
    vivo&&React.createElement("div",{className:"ae-fold"+(open?" open":"")},
      React.createElement("div",{inert:open?undefined:""},
        React.createElement("div",{className:"ae-opts",role:"listbox","data-ae-opts":p.name||"1"},
          (p.options||[]).map(function(x){
            const on=x.value===p.value;
            return React.createElement("button",{key:String(x.value),type:"button",role:"option","aria-selected":on?"true":"false",className:"ae-opt"+(on?" on":""),
              onClick:function(){ p.onChange(x.value); setOpen(false); }}, x.label);
          })))));
}
function AeFecha(p){
  const [o,setO]=useState(false);
  const open=p.open!=null?!!p.open:o, setOpen=p.onOpen||setO;
  const vivo=useAePliegue(open);
  return React.createElement("div",{className:"ae-pl"},
    React.createElement("button",Object.assign({type:"button",className:"ae-f ae-fecha"+(open?" on":""),"aria-expanded":open?"true":"false","data-value":p.value||""},p.attrs||{},{
      onClick:function(){ setOpen(!open); }}),
      p.label&&React.createElement("span",{className:"ae-l"}, p.label),
      React.createElement("span",{className:"ae-v"+(p.value?"":" ph")}, p.value?fmtIsoCorto(p.value):"—"),
      React.createElement("svg",{className:"ae-chev",width:16,height:16,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},
        React.createElement("rect",{x:4,y:5,width:16,height:15,rx:3}),React.createElement("path",{d:"M4 10h16M9 3v4M15 3v4"}))),
    vivo&&React.createElement("div",{className:"ae-fold"+(open?" open":"")},
      React.createElement("div",{inert:open?undefined:""},
        React.createElement(McCal,{value:p.value,rango:p.rango,min:p.min,testid:open?"mc-cal":"mc-cal-sale",
          onPick:function(iso){ p.onChange(iso); if(!p.sigue) setOpen(false); }}))));
}
// Papelera para el fondo de «deslizar para quitar» y para el botón redondo.
function aePapelera(){
  return React.createElement("svg",{width:18,height:18,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},
    React.createElement("path",{d:"M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"}));
}
function AeQuitar(p){
  return React.createElement("button",{type:"button",className:"ae-quitar","aria-label":p.label,onClick:p.onClick}, aePapelera());
}
/* Fila que se desliza. `izq`/`der`: {label, run, tono, queda}. Pasado el 35 % del ancho (de 520 como mucho en tableta), la fila sale por ese lado y se
   ejecuta; antes, vuelve a su sitio. Sin acción en un lado, el gesto se frena (resistencia) y no hace nada. El
   transform se escribe a mano en el nodo: un setState por `pointermove` es el lag de gesto que ya se cazó (lag-gesto).
   `touch-action: pan-y`: el scroll vertical sigue siendo del navegador. Tras arrastrar, el toque no cuenta como clic. */
function AeSwipe(p){
  const root=useRef(null), fg=useRef(null), g=useRef(null), ult=useRef(0);
  const pinta=function(x, anim){
    const el=fg.current, r=root.current; if(!el||!r) return;
    // Al soltar: primero lo último que movió el dedo, y sin el fotograma parado con que empieza toda transición (26/12/2026).
    if(anim) void el.offsetWidth;
    el.style.transition=anim?"transform .26s var(--ease) -8ms":"none";
    el.style.transform=x?"translate3d("+x+"px,0,0)":"";
    r.setAttribute("data-lado", x<0?"izq":x>0?"der":"");
    const bi=r.querySelector(".ae-sw-bg.izq"), bd=r.querySelector(".ae-sw-bg.der");
    [[bi,x<0],[bd,x>0]].forEach(function(b){ if(!b[0]) return; b[0].style.transition=el.style.transition.replace("transform","width");
      b[0].style.width=b[1]?Math.abs(x)+"px":"0px"; });
  };
  const fin=function(){ const s=g.current; g.current=null; return s; };
  const ev={
    onPointerDown:function(e){
      if(p.off||(e.button!=null&&e.button!==0)) return;
      if(e.target&&e.target.closest&&e.target.closest("select,.ae-fold,[data-ae-noswipe]")) return;
      g.current={x:e.clientX,a:e.clientX,y:e.clientY,id:e.pointerId,h:false,dx:0,w:(root.current&&root.current.offsetWidth)||320};
    },
    onPointerMove:function(e){
      const s=g.current; if(!s||s.id!==e.pointerId) return;
      const mx=e.clientX-s.x, my=e.clientY-s.y;
      if(!s.h){
        if(Math.abs(mx)<8&&Math.abs(my)<8){ s.a=e.clientX; return; }
        if(Math.abs(mx)>Math.abs(my)*1.2){ s.h=true; try{ fg.current.setPointerCapture(e.pointerId); }catch(_){} }
        else { g.current=null; return; }
        /* `a`: desde donde cuenta lo que se pinta. Los 8 px que hacen falta para saber que va de lado salían de golpe; y si la
           fila aún volvía, se coge donde se ve. Para la acción sigue contando todo el recorrido (`dx`). */
        const ya=new DOMMatrixReadOnly(getComputedStyle(fg.current).transform).m41;
        s.a-=(ya<0&&!p.izq)||(ya>0&&!p.der)?ya*5:ya;
      }
      const tope=function(x){ return Math.max(-s.w,Math.min(s.w,(x<0&&!p.izq)||(x>0&&!p.der)?x/5:x)); };
      s.dx=tope(mx); pinta(tope(e.clientX-s.a),false);
    },
    onPointerUp:function(){
      const s=fin(); if(!s||!s.h) return;
      ult.current=Date.now();
      const act=s.dx<0?p.izq:p.der;
      if(act&&Math.abs(s.dx)>mcAnchoGesto(s.w)*0.35){
        pinta(s.dx<0?-s.w:s.w,true);
        try{ if(navigator.vibrate) navigator.vibrate(8); }catch(_){}
        // Si la fila sigue ahí después (un pago marcado en Viaje), vuelve andando: reaparecía en su sitio de golpe (26/12/2026).
        setTimeout(function(){ act.run(); if(!act.queda) pinta(0,!mcReduced()); }, mcReduced()?0:200);
      } else pinta(0,true);
    },
    onPointerCancel:function(){ const s=fin(); if(s&&s.h) pinta(0,true); },
    onClickCapture:function(e){ if(Date.now()-ult.current<350){ e.stopPropagation(); e.preventDefault(); } }
  };
  const bg=function(lado,a){
    return a&&React.createElement("div",{className:"ae-sw-bg "+lado+" "+(a.tono||(lado==="izq"?"coral":"mint")),"aria-hidden":"true"},
      React.createElement("span",null, lado==="izq"&&!a.tono?aePapelera():null, a.label));
  };
  return React.createElement("div",Object.assign({ref:root,className:"ae-sw"+(p.className?" "+p.className:""),"data-noswipe":"1"},p.attrs||{}),
    bg("izq",p.izq), bg("der",p.der),
    React.createElement("div",Object.assign({ref:fg,className:"ae-sw-fg"},p.off?{}:ev), p.children));
}

/* Teclado numérico propio (Apuntar + Aportar a meta). Estaba copiado en dos sitios y cada
   arreglo se hacía dos veces. Extraerlo es el único refactor que pide el pulido v4 (P9/P10):
   mismo markup y mismas clases, para no tocar el CSS que afina P8. */
function applyNumPadKey(raw, ch, sep){
  raw=String(raw||"");
  if(ch==="⌫") return raw.slice(0,-1);
  if(ch===sep || ch==="," || ch==="."){
    if(raw.indexOf(",")>=0 || raw.indexOf(".")>=0) return raw;
    return (raw||"0")+sep;
  }
  // El tope es de la parte ENTERA (7 cifras) y los céntimos siempre caben: contándolos juntos, 176.328,11 se quedaba
  // en 176.328,1 y se guardaba mal sin avisar (26/12/2026). Más de dos decimales (tipo de interés, divisa), hasta 7 cifras en total.
  const p=raw.replace("-","").split(/[.,]/), ent=p[0].length;
  if(p.length>1?p[1].length>=2&&ent+p[1].length>=7:ent>=7) return raw;
  return raw==="0"?ch:(raw+ch);
}
function numPadDecSep(){
  // El teclado tenía la coma clavada. En inglés el decimal es punto, como en las cifras que se
  // pintan (`numDecSep`, 00); el parseo de abajo tolera los dos, esto es etiqueta + lo que se escribe (P10).
  return numDecSep();
}
// Importe que se precarga en la ficha para editarlo: con decimales, siempre dos («12,50», no
// «12,5» como salía con `String`, diseño 235 DIS-10); entero, sin ellos («12»). Sin miles, para que
// el teclado y `parseNumPadRaw` lo lean igual que lo tecleado. Con MÁS de dos decimales (el cambio
// de una divisa, 12,345) va tal cual: redondeado, guardar la ficha sin tocar el importe lo reescribía
// y borraba origAmount/origCur (revisión de dinero 235).
function montoEditable(x){
  const n=Math.abs(Number(x)||0);
  if(Math.round(n*100)/100!==n) return String(n).replace(".",numDecSep());
  return (Math.round(n*100)%100===0?String(Math.round(n)):n.toFixed(2)).replace(".",numDecSep());
}
function parseNumPadRaw(raw){
  // Un solo separador decimal (el teclado no pone miles). Coma o punto → float.
  return parseFloat(String(raw||"").replace(",","."))||0;
}
function NumPad({value, onChange}){
  const sep=numPadDecSep();
  const holdRef=useRef(null);
  const stopHold=function(){
    const h=holdRef.current;
    if(!h) return;
    if(h.t) clearTimeout(h.t);
    if(h.i) clearInterval(h.i);
    holdRef.current=null;
  };
  // El sheet se DESMONTA (ApuntarSheet vuelve `null` al cerrar). Si el timer sobrevive, el
  // setState del padre —que sigue montado— se come el importe del siguiente apunte (P9).
  useEffect(function(){ return stopHold; },[]);
  const tap=function(ch){
    onChange(function(r){ return applyNumPadKey(r, ch, sep); });
  };
  const delOnce=function(){
    onChange(function(r){ return String(r||"").slice(0,-1); });
  };
  const startHold=function(e){
    if(e.button!=null && e.button!==0) return;
    e.preventDefault();
    e.stopPropagation();
    stopHold();
    delOnce();
    try{ if(navigator.vibrate) navigator.vibrate(4); }catch(err){}
    const t=setTimeout(function(){
      const i=setInterval(delOnce, 70);
      if(holdRef.current) holdRef.current.i=i;
    }, 400);
    holdRef.current={ t:t, i:null };
  };
  const keys=["1","2","3","4","5","6","7","8","9",sep,"0","⌫"];
  return React.createElement("div",{className:"v4-keys"},
    keys.map(function(k){
      const isDel=k==="⌫";
      return React.createElement("button",{
        key:k, type:"button",
        // Lo lee el lector de pantalla: en inglés y catalán decía «Borrar» (auditoría 226).
        "aria-label":isDel?t("kp_borrar"):k,
        onClick:isDel?undefined:function(){ tap(k); },
        onPointerDown:isDel?startHold:undefined,
        onPointerUp:isDel?stopHold:undefined,
        onPointerCancel:isDel?stopHold:undefined,
        onPointerLeave:isDel?stopHold:undefined
      // «⌫» no está en Manrope: la primera vez el navegador buscaba otra fuente del sistema solo
      // para esa tecla y ese fotograma duraba 100 ms con la CPU a ×6 al abrir «¿Te llega?» o
      // Apuntar (trazas del 9/11, P1-13). Dibujada, cuesta lo que cualquier otra tecla.
      }, isDel?React.createElement("svg",{width:24,height:24,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},
        React.createElement("path",{d:"M21 5H9l-6 7 6 7h12zM18 9l-6 6M12 9l6 6"})):k);
    })
  );
}

/* Hoja de alta de UNA pantalla (Añadir deuda, Nueva meta, Añadir bien): el cascarón y las piezas de
   «Añadir recibo» (`.rp4`: cifra grande, teclado propio, chips, `Más datos` plegado y el botón de abajo)
   con un solo campo protagonista y el resto en celdas compactas. Cada celda numérica se teclea con el
   MISMO teclado: tocarla la elige y el teclado escribe en ella (nada de teclado del sistema, que tapaba
   media hoja). Las celdas con `onTap` son de otro tipo (fecha) y las abre quien llama.
   `vals` son los textos tal cual se teclean («1,5»): los validan y convierten quienes guardan. */
function AddHoja(p){
  const amtKey=p.amtKey, vals=p.vals, attr=p.attr||"data-rpa";
  const [act,setAct]=useState(p.actKey||amtKey), [mas,setMas]=useState(!!p.masOpen);
  const freshRef=useRef(!!vals[p.actKey||amtKey]);
  /* Scrollea `.rp4-body`, no la hoja: sin `nativeScroll` el gesto miraba el scrollTop de la hoja (siempre 0) y subir tras bajar
     era un tirón de cierre. Al dueño se le cerró el alta de una deuda al volver arriba a por el nombre (29/11). Como las de Recibos. */
  const swipe=useSheetSwipe(true,p.onClose,{nativeScroll:true}); useBackClose(true,swipe.close);
  if(p.closer) p.closer.current=swipe.close;
  const sep=numDecSep();
  const todas=p.cells.concat(p.more?p.more.cells:[]);
  const pick=function(k){
    if(p.amtDis&&k===amtKey) return; freshRef.current=!!vals[k]; setAct(k);
    // Las hojas de edición llevan más contenido y el teclado quedaba bajo el pliegue (revisión de diseño 24/11): se trae a la vista.
    if(p.keysIntoView) requestAnimationFrame(function(){ const kb=document.querySelector(".rpa .v4-keys"); if(kb&&kb.scrollIntoView) kb.scrollIntoView({block:"nearest",behavior:mcReduced()?"auto":"smooth"}); });
  };
  // Como en el importe de un recibo: el primer número que tecleas al elegir un campo con valor lo sustituye.
  const teclea=function(fn){
    const c=todas.find(function(x){ return x.key===act; }), entero=c&&c.kind==="int", fr=freshRef.current;
    freshRef.current=false;
    p.setVals(function(o){
      const nuevo=fr?fn(""):"";
      let v=fr&&nuevo!==""?nuevo:fn(o[act]||"");
      if(entero) v=v.replace(/[.,]/g,"");
      return Object.assign({},o,{[act]:v});
    });
  };
  // Con separador de miles, como el resto de la app («8.500 €»); la parte decimal tal cual se teclea.
  const miles=sep===","?".":",";
  const ver=function(raw){
    const m=/^(\d*)(?:[.,](\d*))?$/.exec(String(raw));
    if(!m) return String(raw);
    const ent=m[1].replace(/\B(?=(\d{3})+(?!\d))/g,miles);
    return String(raw).search(/[.,]/)>=0?ent+sep+(m[2]||""):ent;
  };
  const celdaEl=function(c){
    const numerica=!c.onTap, on=numerica?act===c.key:!!c.on, tiene=numerica?!!vals[c.key]:!!c.text;
    // `dis`: la celda se ve pero no se teclea (una deuda terminada o recuperada solo deja corregir el nombre).
    return React.createElement("button",{type:"button",key:c.key,className:"rpa-cell"+(on?" on":"")+(c.wide?" wide":""),"aria-pressed":on?"true":"false",disabled:!!c.dis,
      [attr]:c.key,onClick:function(){ if(numerica) pick(c.key); else { setAct(null); c.onTap(); } }},
      React.createElement("span",{className:"rpa-cell-l"}, c.label),
      React.createElement("span",{className:"rpa-cell-v num"+(tiene?"":" ph")}, numerica?(tiene?ver(vals[c.key])+(c.unit?" "+c.unit:""):(c.ph||"—")):(c.text||"—")));
  };
  // Hasta tres celdas por fila: con más, a dos.
  const grid=function(cs){ return React.createElement("div",{className:"rpa-grid",style:{gridTemplateColumns:"repeat("+(cs.length===3?3:2)+",minmax(0,1fr))"}}, cs.map(celdaEl)); };
  const raw=vals[amtKey]||"";
  return ReactDOM.createPortal(React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
    React.createElement("div",Object.assign({className:"v4-sheet pr6-ficha rp4 rpa",role:"dialog","aria-modal":true,"aria-label":p.title,"data-testid":p.testid||undefined,
      ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
      React.createElement("div",{className:"v4-sheet-handle"}),
      React.createElement("div",{className:"rp4-top"},
        React.createElement("button",{type:"button",className:"pr6-back","aria-label":t("gl_cancel"),onClick:swipe.close},"‹"),
        React.createElement("h2",{className:"rp4-h rpa-t"}, p.title),
        // Borrar, discreto y siempre a mano (arriba, no al final del scroll bajo el teclado); pide confirmación quien lo recibe.
        p.del&&React.createElement("button",{type:"button",className:"rpa-del","data-act":"hoja-eliminar","aria-label":p.del.aria||undefined,onClick:p.del.onClick}, p.del.label)),
      React.createElement("div",{className:"rp4-body"},
        React.createElement("div",{className:"rpa-in"},
          React.createElement("div",{className:"rpa-name"},
            p.nameLead||null,
            React.createElement("input",{className:"pr6-search rp4-name",[attr]:"name",value:p.name,placeholder:p.namePh,"aria-label":p.namePh,
              // Con el teclado del sistema abierto el nuestro se pliega; al salir del nombre vuelve, sobre el importe.
              onFocus:function(){ setAct(null); },onBlur:function(){ if(!p.amtDis) setAct(function(a){ return a||amtKey; }); },onChange:function(e){ p.setName(e.target.value); }})),
          React.createElement("div",{className:"rp4-amt"},
            React.createElement("span",{className:"rp4-dim"}, p.amtLabel),
            React.createElement("button",{type:"button",className:"serif num rp4-amt-v rpa-amt"+(ver(raw).length>9?" largo":""),[attr]:amtKey,"aria-label":p.amtLabel,disabled:!!p.amtDis,
              onClick:function(){ pick(amtKey); }}, raw?ver(raw)+" €":React.createElement("span",{className:"rpa-ph"},p.amtPh||"0 €"))),
          p.cells.length>0&&grid(p.cells),
          p.children||null,
          p.more&&React.createElement("div",{className:"rp5-mas"},
            React.createElement("button",{type:"button",className:"pr6-more","aria-expanded":mas?"true":"false","data-act":"mas-datos",onClick:function(){ setMas(!mas); }},
              t("ah_mas"), pr6Chev()),
            React.createElement("div",{className:"pr6-fold"+(mas?" open":"")},
              React.createElement("div",Object.assign({className:"pr6-fold-in rpa-more"},mas?null:{"aria-hidden":"true",inert:""}),
                grid(p.more.cells), p.more.children||null))),
          React.createElement("div",{className:"pr6-fold"+(act?" open":"")},
            React.createElement("div",Object.assign({className:"pr6-fold-in"},act?null:{"aria-hidden":"true",inert:""}),
              React.createElement(NumPad,{value:act?(vals[act]||""):"",onChange:teclea}))),
          p.notes||null)),
      React.createElement("div",{className:"rp4-foot"},
        React.createElement("button",{type:"button",className:"pr6-cta rp4-cta"+(p.ctaOn?"":" is-wait"),"data-act":p.ctaAct||"hoja-guardar","aria-disabled":p.ctaOn?"false":"true",
          tabIndex:p.ctaOn?0:-1,onClick:function(){ if(p.ctaOn) p.onSave(); }}, p.ctaLabel)))),document.body);
}

/* Anatomía común de Apuntar y Modificar (rediseño v4.1). Si cada ficha compone por su cuenta
   cabecera, importe, metadatos y categorías, vuelven a separarse en cuanto se toca una de ellas;
   por eso estas piezas viven en el módulo compartido y ambos modos pasan exactamente por aquí. */
/* Sin un solo gasto no hay frecuencia y el orden era el del catálogo, que empieza por las de la casa
   (Cine, Pádel, Heladería): a quien estrena la app se las sugería Apuntar. Hasta el primer gasto, unas
   de arranque; con él manda la frecuencia de siempre (app vacía, 08/12/2026). */
const CATS_ARRANQUE=["super","bares","transporte","hogar","ocio","otros"];
function expenseTopCategoryRanking(expenses, catalog, n){
  const all=(catalog||CATEGORIES).slice();
  const valid={}; all.forEach(function(c){ valid[c.id]=c; });
  const counts={}; const since=Date.now()-90*86400000;
  (expenses||[]).forEach(function(e){
    const ms=e&&dateMs(e.date);
    if(!e || e.amount<0 || !valid[e.category] || !isFinite(ms) || ms<since) return;
    counts[e.category]=(counts[e.category]||0)+1;
  });
  const order={}; all.forEach(function(c,i){ order[c.id]=i; });
  if(!(expenses||[]).length) CATS_ARRANQUE.forEach(function(id,i){ if(id in order) order[id]=i-CATS_ARRANQUE.length; });
  return all.slice().sort(function(a,b){
    return (counts[b.id]||0)-(counts[a.id]||0) || order[a.id]-order[b.id];
  }).slice(0,n||8);
}
// `n` es el tope de la rejilla: Apuntar enseña 4 (una fila con «Más»), Modificar 8.
function expenseTopCategoryPick(ranked, currentId, catalog, n){
  const all=(catalog||CATEGORIES), valid={};
  all.forEach(function(c){ valid[c.id]=c; });
  const top=(ranked||[]).slice();
  if(currentId && valid[currentId] && !top.some(function(c){ return c.id===currentId; })){
    if(top.length>=(n||8)) top[top.length-1]=valid[currentId]; else top.push(valid[currentId]);
  }
  return top;
}
/* Columnas de las rejillas de baldosas: tres, y cuatro solo desde 460 px, la misma media que usa el
   CSS (`.v4-ficha-cats`). Con la etiqueta a 12 px, sin encoger ni partir, «Supermercado» NO cabe en
   cuatro columnas ni a 412 px (medido en el e2e de etiquetas): la rejilla cede, la letra no
   (auditoría 237, P1-2, y el crítico de la v3). */
const CAT_COLS_Q="(min-width:460px)";
function useCatCols(){
  const mq=function(){ try{ return window.matchMedia(CAT_COLS_Q).matches; }catch(e){ return false; } };
  const [cols,setCols]=useState(function(){ return mq()?4:3; });
  useEffect(function(){
    const on=function(){ setCols(mq()?4:3); };
    window.addEventListener("resize",on);
    return function(){ window.removeEventListener("resize",on); };
  },[]);
  return cols;
}
// Los n primeros, sin que se quede fuera la elegida (si no cabe, ocupa el último hueco).
function catsRecorta(items, n, elegida){
  const out=(items||[]).slice(0,Math.max(0,n));
  if(n>0 && elegida && !out.some(function(c){ return c.id===elegida; })){
    const c=(items||[]).find(function(x){ return x.id===elegida; });
    if(c) out[out.length-1]=c;
  }
  return out;
}
function ExpenseCategoryGrid({items, selected, selectedMany, onPick, testPrefix, fin}){
  return React.createElement("div",{className:"v4-ficha-cats","data-testid":testPrefix||"expense-cats"},
    (items||[]).map(function(c){
      const on=selectedMany ? selectedMany.indexOf(c.id)!==-1 : selected===c.id;
      return React.createElement("button",{key:c.id,type:"button",className:"v4-ficha-cat"+(on?" on":""),
        "data-testid":(testPrefix||"expense-cat")+"-"+c.id,"aria-pressed":on,onClick:function(){ onPick(c.id); }},
        React.createElement("span",{className:"v4-ficha-cat-icon","aria-hidden":"true"},c.icon),
        React.createElement("span",null,c.label||catName(c.id)));
    }),
    fin||null
  );
}
/* Una hoja con buscador dentro, por encima del teclado del sistema. Mientras está puesto ocupa justo lo que
   queda a la vista y no cambia de alto al escribir: si encogiera con cada letra, los resultados bailarían bajo el
   dedo. Las medidas van partidas por `--zoom`, como en la ayuda. Vale para el teclado que tapa y el que encoge. */
function useHojaSobreTeclado(open){
  const [kb,setKb]=useState(null);
  useEffect(function(){
    if(!open){ setKb(null); return undefined; }
    const vv=window.visualViewport; if(!vv) return undefined;
    let base=window.innerHeight;
    const sync=function(){
      base=Math.max(base,window.innerHeight);
      const alto=Math.round(vv.height), pad=Math.round(Math.max(0,window.innerHeight-(vv.height+vv.offsetTop)));
      setKb(function(p){ return base-alto<=80?null:(p&&p.alto===alto&&p.pad===pad?p:{alto:alto,pad:pad}); });
    };
    sync();
    vv.addEventListener("resize",sync); vv.addEventListener("scroll",sync);
    return function(){ vv.removeEventListener("resize",sync); vv.removeEventListener("scroll",sync); };
  },[open]);
  if(!kb) return undefined;
  const alto="calc(("+kb.alto+"px - var(--safe-top) - 8px) / var(--zoom,1))";
  return {height:alto,maxHeight:alto,marginBottom:"calc("+kb.pad+"px / var(--zoom,1))"};
}
function CatBuscador({q, onQ, testId}){
  return React.createElement("div",{className:"searchbar cat-busca"},
    // Lupa de línea, como en el buscador de Movimientos (237, P2-7).
    React.createElement("svg",{className:"searchbar-ic",width:16,height:16,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round","aria-hidden":"true"},
      React.createElement("circle",{cx:11,cy:11,r:7}),React.createElement("path",{d:"M20 20l-3.5-3.5"})),
    React.createElement("input",{className:"searchbar-in",type:"search",enterKeyHint:"done",autoComplete:"off",placeholder:t("g_filters_search"),"aria-label":t("g_filters_search"),
      "data-testid":testId||"cat-busca",value:q,onChange:function(e){ onQ(e.target.value); },onKeyDown:function(e){ if(e.key==="Enter") e.target.blur(); }}),
    q?React.createElement("button",{className:"searchbar-x",type:"button","aria-label":t("g_filters_clear"),onClick:function(){ onQ(""); }},"✕"):null);
}
/* Lo que casa, en filas: la de dentro lleva al lado su principal, que es donde queda apuntada. */
function CatResultados({q, ids, onPick}){
  const res=buscaCategorias(q,ids);
  if(!res.length) return React.createElement("p",{className:"hint","data-testid":"cat-res-nada",role:"status"},tf("pr6_sin_resultados",{q:q.trim()}));
  return React.createElement("div",{className:"gx-cats-lista cat-res","data-testid":"cat-res"},res.map(function(r){
    const c=catOf(r.cat);
    return React.createElement("button",{key:r.cat+"/"+(r.sub||""),type:"button",className:"v4-gastos-cat gx-cat","data-testid":"cat-res-"+(r.sub||r.cat),
        onClick:function(){ onPick(r.cat,r.sub); }},
      React.createElement("span",{className:"gx-cat-ic","aria-hidden":true,style:{background:(c.color||"#6CC688")+"22",color:c.color}},c.icon||""),
      React.createElement("span",{className:"gx-cat-txt"},
        React.createElement("span",{className:"v4-gastos-cat-row"},
          React.createElement("span",{className:"v4-gastos-cat-name"},r.sub?subName(r.sub):catName(r.cat)),
          r.sub?React.createElement("small",{className:"gx-catalogo-n"},catName(r.cat)):null)));
  }));
}
// `onPick(principal, la de dentro)`: la segunda solo viene de elegir un resultado del buscador.
function ExpenseCategorySheet({open, onClose, items, selected, onPick}){
  const swipe=useSheetSwipe(!!open,onClose), sobreTeclado=useHojaSobreTeclado(!!open);
  const [q,setQ]=useState("");
  useEffect(function(){ if(open) setQ(""); },[open]);
  useBackClose(!!open,swipe.close);
  if(!open) return null;
  return ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back v4-ficha-cat-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet v4-ficha-cat-sheet"+(q.trim()?" buscando":""),style:sobreTeclado,ref:swipe.sheetRef,
        onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        React.createElement("div",{className:"v4-section-h"},
          React.createElement("span",{className:"serif",style:{fontSize:22,fontWeight:600}},t("f_cat_all_title")),
          React.createElement("button",{type:"button",className:"link","aria-label":t("au_close"),onClick:swipe.close},"✕")),
        React.createElement(CatBuscador,{q:q,onQ:setQ}),
        q.trim()
          ? React.createElement(CatResultados,{q:q,ids:(items||[]).map(function(c){ return c.id; }),onPick:function(id,sub){ onPick(id,sub); swipe.close(); }})
          : React.createElement(ExpenseCategoryGrid,{items:items,selected:selected,testPrefix:"expense-all-cat",onPick:function(id){ onPick(id); swipe.close(); }})
      )
    ),document.body);
}
/* «¿Cómo pagaste?» en una sola fila (DIS-03, 15/11). Antes eran tres mandos sueltos —píldora del
   banco, píldora 💶 y el chip «Con tarjeta» que al tocarlo pasaba a «Bizum o transferencia»— y se
   podía guardar a la vez efectivo, «con tarjeta» y Sabadell a la vista. Guarda los mismos campos de
   siempre: Tarjeta = banco y sin `noCard`; Efectivo = `ent:"efectivo"`; Bizum/transf. = banco y
   `noCard`. Quien lo usa decide qué escribe cada toque (`onMode`): aquí solo se pinta.
   Un ingreso no tiene forma de pago: conserva las dos píldoras de siempre (banco y efectivo).
   La píldora del banco no desaparece con Efectivo: se apaga sin ocupar otra cosa, para que la fila
   no salte al cambiar.
   El banco se elige EN LA MISMA FILA (16/11): al tocar la píldora, la fila se funde y en su sitio
   entran los logos. Antes se desplegaba debajo una lista de chips con 🏦 que empujaba las categorías
   bajo el teclado de golpe, y la píldora cortaba el nombre («Sab…»). Así no cambia el alto de la
   hoja, no se tapa nada, y en un gasto basta el logo (el nombre lo lleva para el lector). */
function ExpensePayRow({income, mode, onMode, cashDisabled, bankEnt, bankOn, onBank, bankOpts, onPickBank, bankLocked, cashLocked, onLocked, testPrefix}){
  const p=testPrefix||"expense";
  const elige=useDespliegue(!!bankOn&&!bankLocked&&(bankOpts||[]).length>0);
  const bankPill=function(hidden){
    /* En un ingreso la cuenta elegida se ve SIEMPRE (crítico de la v3: banco y efectivo iban los dos
       apagados y no se sabía a qué cuenta entraba el dinero): rellena como «Tarjeta» en un gasto. */
    const sel=!!income&&mode!=="cash";
    return React.createElement("button",{type:"button",className:"v4-ficha-meta-pill v4-ficha-pay-bank"+(bankOn?" on":"")+(sel?" sel":"")+(bankLocked?" locked":"")+(hidden?" off":""),
      "data-testid":p+"-bank","aria-hidden":hidden?"true":null,tabIndex:hidden?-1:null,"aria-expanded":hidden||bankLocked?null:!!bankOn,
      "aria-pressed":income?sel:null,
      onClick:hidden?undefined:(bankLocked?onLocked:onBank)},
      React.createElement(BancoIcono,{ent:bankEnt,size:22}),
      React.createElement("span",{className:"v4-bank-nom"},bankEnt?entOf(bankEnt).label:t("ap_bank_none")));
  };
  /* Tocar un logo elige y cierra; tocar el que ya está elegido solo cierra. «Sin banco» va al final:
     es lo menos habitual y, con texto, ocupa lo que dos logos. */
  const picker=elige.vivo && React.createElement("div",{className:"v4-bankpick"+(elige.dentro?" dentro":""),role:"group",
      "aria-label":t("ap_bank"),"data-testid":p+"-bank-list"},
    (bankOpts||[]).map(function(b){
      const on=bankEnt===b;
      return React.createElement("button",{key:b,type:"button",className:"v4-bankpick-op"+(on?" on":""),"aria-pressed":on,
        "aria-label":entOf(b).label,title:entOf(b).label,onClick:function(){ mcTickHaptic(); onPickBank(b); }},
        React.createElement(BancoIcono,{ent:b,size:30}));
    }),
    React.createElement("button",{type:"button",className:"v4-bankpick-op sin"+(!bankEnt?" on":""),"aria-pressed":!bankEnt,
      onClick:function(){ mcTickHaptic(); onPickBank(null); }},t("ap_bank_none")));
  const cls="v4-ficha-pay"+(income?" income":"")+(elige.dentro?" eligiendo":"");
  // Sin ningún banco que elegir la píldora no abre nada: no se pinta.
  const sinBancos=!bankEnt&&!bankLocked&&!(bankOpts||[]).length;
  if(income){
    return React.createElement("div",{className:cls},sinBancos?null:bankPill(false),
      React.createElement("button",{type:"button",disabled:!!cashDisabled,
        // Del banco, la cuenta no se cambia: el efectivo se queda visiblemente apagado.
        className:"v4-ficha-meta-pill"+(mode==="cash"?" on sel":"")+(cashDisabled?" disabled":"")+(cashLocked?" locked"+(mode!=="cash"?" bloqueada":""):""),
        "data-testid":p+"-efectivo","aria-pressed":mode==="cash",onClick:cashDisabled?undefined:function(){ onMode(mode==="cash"?"card":"cash"); }},
        React.createElement("span",null,"💶"),React.createElement("span",null,t("f_meta_cash"))),
      picker);
  }
  /* Sin ningún banco en la app no hay tarjeta ni Bizum que elegir: ofrecer «Tarjeta» marcada era
     afirmar un pago que nadie puede tener (dueño, 19/11/2026). Queda el efectivo como interruptor,
     igual que en un ingreso, si hay sobre; si no, nada. */
  if(sinBancos){
    if(cashDisabled) return null;
    return React.createElement("div",{className:cls+" solo"},
      React.createElement("button",{type:"button",className:"v4-ficha-meta-pill"+(mode==="cash"?" on sel":"")+(cashLocked?" locked"+(mode!=="cash"?" bloqueada":""):""),
        "data-testid":p+"-efectivo","aria-pressed":mode==="cash",onClick:function(){ mcTickHaptic(); onMode(mode==="cash"?"card":"cash"); }},
        React.createElement("span",null,"💶"),React.createElement("span",null,t("f_meta_cash"))));
  }
  const opt=function(id,label,testId,disabled){
    const on=mode===id;
    return React.createElement("button",{type:"button",className:"v4-seg-btn"+(on?" on":""),"aria-pressed":on,disabled:!!disabled,
      "data-testid":testId,onClick:function(){ if(!on){ mcTickHaptic(); onMode(id); } }},React.createElement("span",null,label));
  };
  return React.createElement("div",{className:cls},
    React.createElement("div",{className:"v4-seg",role:"group","aria-label":t("ap_pay_aria")},
      opt("card",t("ap_pay_card"),p+"-pay-card"),
      opt("cash",t("ap_pay_cash"),p+"-efectivo",cashDisabled),
      opt("transfer",t("ap_pay_transfer"),p+"-pay-transfer")),
    bankPill(mode==="cash"),
    picker);
}
/* El logo del banco, o un hueco con «+» si no hay banco: el 🏦 genérico parecía un banco más. */
function BancoIcono({ent, size}){
  if(ent) return React.createElement(Mono,{ent:ent,size:size});
  return React.createElement("span",{className:"v4-banco-sin","aria-hidden":"true",style:{width:size,height:size}},"+");
}
/* Montar con entrada y salida suaves: `vivo` monta, `dentro` pone la clase que anima. Al cerrar se
   espera a que acabe la transición antes de desmontar; con «reducir movimiento», sin esperar. */
function useDespliegue(open){
  const [vivo,setVivo]=useState(open);
  const [dentro,setDentro]=useState(open);
  useEffect(function(){
    if(open){
      setVivo(true);
      // Dos frames: el primero pinta el estado de salida, el segundo dispara la transición.
      let r2=0;
      const r1=requestAnimationFrame(function(){ r2=requestAnimationFrame(function(){ setDentro(true); }); });
      return function(){ cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
    }
    setDentro(false);
    const tm=setTimeout(function(){ setVivo(false); },mcReduced()?0:260);
    return function(){ clearTimeout(tm); };
  },[open]);
  return {vivo:vivo, dentro:dentro};
}
/* Lo que aparece o se va con la pantalla ya quieta (un calendario, un campo más). A pelo, la hoja entera saltaba su alto de un
   fotograma a otro (218 px al abrir la fecha de Apuntar; barrido del 26/12/2026): así crece y se encoge, y mientras se va sigue
   pintando lo último que hubo. Leer el alto fija el punto de partida y arranca en este mismo fotograma: esperando dos, como
   `useDespliegue`, lo que se cierra a la vez ya se había movido y la hoja bajaba para volver a subir. */
function Pliega(p){
  const open=p.open!=null?!!p.open:!!p.children, ref=useRef(null), ultimo=useRef(null);
  const [vivo,setVivo]=useState(open), [dentro,setDentro]=useState(open);
  if(p.children) ultimo.current=p.children;
  useLayoutEffect(function(){
    if(open){ if(ref.current) void ref.current.offsetHeight; setVivo(true); setDentro(true); return undefined; }
    setDentro(false);
    const tm=setTimeout(function(){ setVivo(false); },mcReduced()?0:300);
    return function(){ clearTimeout(tm); };
  },[open]);
  // `hueco`: el `gap` de la lista donde va, que también se pliega.
  const hueco=p.hueco||0, que=hueco?React.createElement("div",{style:{paddingTop:hueco}},ultimo.current):ultimo.current;
  return (open||vivo)&&ultimo.current ? React.createElement("div",{ref:ref,className:"v4-ficha-fold"+(open&&dentro?" open":""),style:{marginTop:-hueco}},
    React.createElement("div",Object.assign({className:"v4-ficha-fold-in"},open?null:{"aria-hidden":"true",inert:""}),que)) : null;
}
/* Lo que cambia de alto con la pantalla ya quieta (otra cosa en el mismo sitio, una fila más): el hueco crece o se encoge en
   260 ms en vez de saltar. Lo de dentro mide lo suyo desde el primer fotograma, que es lo que leen las medidas de la hoja. No
   vale para lo que anima su alto por dentro. */
function Acomoda(p){
  const ref=useRef(null);
  useLayoutEffect(function(){
    const el=ref.current, dentro=el.firstElementChild, alto=function(x){ return parseFloat(getComputedStyle(x).height)||0; };
    if(!window.ResizeObserver||!el.animate) return undefined;
    let ultimo=null, anima=null;
    const ro=new ResizeObserver(function(){
      const hoy=alto(dentro), antes=anima?alto(el):ultimo;
      if(hoy===ultimo) return;
      ultimo=el.getClientRects().length?hoy:null; // escondida no cuenta: al volver a verse no se despliega
      if(antes===null||ultimo===null||mcReduced()) return;
      if(anima) anima.cancel();
      el.className="acomoda"; // recorta por abajo mientras dura (shell.html)
      anima=el.animate([{height:antes+"px"},{height:hoy+"px"}],{duration:260,easing:"cubic-bezier(.22,.61,.36,1)"});
      anima.onfinish=function(){ anima=null; el.className=""; };
    });
    ro.observe(dentro);
    return function(){ ro.disconnect(); };
  },[]);
  return React.createElement("div",{ref:ref},React.createElement("div",{style:{display:"flow-root"}},p.children));
}
function ExpenseFichaLayout({kind, onKind, dateLabel, onDate, amount, amountEmpty, currency,
  onCurrency, locked, onLocked, focused, concept, onConcept, onConceptBlur, fxHint,
  afterMeta, categoryItems, allCategoryItems, category, onCategory, onAllCategories,
  adjustments, numpad, footer, testPrefix, catRows, catsFirst, onConceptFocus, kb, payRow, numpadOpen, onAmount, onCloseNumpad, todasEnFila, catRowsMax,
  sub, onSub, catsIngreso}){
  const isIn=kind==="ingreso";
  /* Modificar (`numpadOpen` definido): el teclado no está siempre puesto. Asomaba cortado bajo los
     ajustes y, en un movimiento del banco, ni siquiera servía (el dueño, 16/11). Al tocar el importe
     sube ABAJO del todo, pegado al pie como en Apuntar (bajo el importe le pareció «horrible»), y se
     recoge al volver a tocarlo o al tocar cualquier otra cosa de la ficha. Va en el flujo, al final:
     lo de arriba sigue alcanzándose entero desplazando la ficha. */
  const plegado=numpadOpen!==undefined;
  const conTeclado=plegado&&!!numpadOpen;
  const teclado=useDespliegue(!!numpadOpen);
  const cols=useCatCols();
  const bodyRef=useRef(null), filaAltoRef=useRef(66);
  // La subcategoría puede venir del buscador: si su chip cae fuera de la fila, se trae a la vista.
  useEffect(function(){
    const body=bodyRef.current, on=sub&&body&&body.querySelector(".v4-ficha-subs .v4-chip.on"), fila=on&&on.parentElement;
    if(!fila) return;
    const a=on.offsetLeft-fila.offsetLeft, b=a+on.offsetWidth;
    if(a<fila.scrollLeft||b>fila.scrollLeft+fila.clientWidth) fila.scrollLeft=a-(fila.clientWidth-on.offsetWidth)/2;
  },[sub,category]);
  /* Con el teclado abierto, entre «CATEGORÍA» y el teclado solo van FILAS ENTERAS de baldosas (el
     crítico de la v3: asomaban medias filas «como una franja rota»). El hueco se mide con el alto
     MÁXIMO TEÓRICO de la hoja (su max-height menos el asa y el pie), no con la hoja tal cual: medido
     con la hoja ya encogida, cada fila quitada achicaba el hueco siguiente y a 393 acababa en cero
     (crítico de la v4). Y la hoja sigue ajustada a su contenido, con el teclado justo debajo: fijarla
     a su alto máximo dejaba huecos vacíos de hasta 215 px encima del teclado (crítico de la v5).
     Caben floor(hueco / fila); si no cabe ninguna, la elegida va en la cabecera. null = sin teclado. */
  const [filasTeclado,setFilasTeclado]=useState(null);
  // El área del concepto de Apuntar mide lo que su texto, hasta dos renglones (más allá, se desliza por dentro).
  const conceptoRef=useRef(null);
  useLayoutEffect(function(){
    const el=conceptoRef.current; if(!el||el.tagName!=="TEXTAREA") return undefined;
    const mide=function(){
      const cs=getComputedStyle(el), lh=parseFloat(cs.lineHeight)||20;
      const max=2*lh+(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
      el.style.height="auto";
      const alto=el.scrollHeight;
      el.style.height=Math.min(alto,max)+"px";
      el.style.overflowY=alto>max+1?"auto":"hidden";
      // La hoja de Apuntar crece ese renglón (shell.html) para no perder una fila de categorías.
      const dos=alto>lh*1.5+(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
      if((el.getAttribute("data-renglones")==="2")!==dos) el.setAttribute("data-renglones",dos?"2":"1");
    };
    mide();
    window.addEventListener("resize",mide);
    return function(){ window.removeEventListener("resize",mide); };
  },[concept,kb,cols]);
  useLayoutEffect(function(){
    if(!conTeclado||!teclado.vivo){ if(filasTeclado!==null) setFilasTeclado(null); return undefined; }
    const mide=function(){
      const body=bodyRef.current; if(!body) return;
      const keys=body.querySelector(".v4-ficha-teclado .v4-keys"), title=body.querySelector(".v4-ficha-cat-title");
      if(!keys||!title) return;
      body.scrollTop=0;
      const zoom=parseFloat(getComputedStyle(document.body).zoom)||1, hoja=body.parentElement;
      const tile=body.querySelector(".v4-ficha-cats .v4-ficha-cat");
      if(tile) filaAltoRef.current=tile.getBoundingClientRect().height/zoom;
      const b=body.getBoundingClientRect(), tb=title.getBoundingClientRect();
      // Lo que ocupan el asa, el pie y los rellenos no cambia con las filas: el cuerpo, a su máximo, es el resto.
      const marco=hoja.getBoundingClientRect().height/zoom-body.clientHeight-rellenoExtraRef.current;
      const cuerpoMax=(parseFloat(getComputedStyle(hoja).maxHeight)||hoja.getBoundingClientRect().height/zoom)-marco;
      const libre=cuerpoMax-keys.offsetHeight-(tb.bottom-b.top)/zoom-8-12;
      const n=Math.max(0,Math.min(catRows||2,Math.floor((libre+7)/(filaAltoRef.current+7))));
      setFilasTeclado(function(v){ return v===n?v:n; });
    };
    mide();
    window.addEventListener("resize",mide);
    return function(){ window.removeEventListener("resize",mide); };
  },[conTeclado,teclado.vivo,cols,(categoryItems||[]).length]);
  /* Apuntar (`catRowsMax`): una fila, y dos si caben enteras en el alto que le queda a la hoja hasta
     su máximo (a 393 y 412 sí; a 360 no). La misma medida de filas enteras que la ficha. */
  const [filasAuto,setFilasAuto]=useState(1);
  const kbFilasRef=useRef(!!kb), kbCambioRef=useRef(0), filasAntesRef=useRef(null), kbBordeRef=useRef(!!kb);
  /* Las filas con las que la hoja ya desbordó: no se vuelve a ellas hasta que cambie lo que cabe
     (columnas, categorías, teclado o el alto de la pantalla). Sin este tope, una fila que «sobraba»
     por 2 px y desbordaba por 3 subía y bajaba sin fin dentro del layout effect y la app caía al
     pulsar «+» (React #185, QA 4.26.272 con letra Pequeña a 393×727, 1/12/2026). */
  const filasTopeRef=useRef(null), filasTopeClaveRef=useRef("");
  /* #817: la fila de subcategorías también ocupa alto. Sin contarla, al elegir Salud aparecía bajo las
     dos filas de baldosas y quedaba cortada contra el numérico (verificador, captura 1 de Apuntar). */
  const conSubs=!!onSub&&!isIn&&subsOf(category).length>0;
  useLayoutEffect(function(){
    if(!catRowsMax||todasEnFila) return undefined;
    const clave=[catRowsMax,cols,(categoryItems||[]).length,!!kb,conSubs].join("|");
    if(filasTopeClaveRef.current!==clave){ filasTopeClaveRef.current=clave; filasTopeRef.current=null; }
    const mide=function(){
      const body=bodyRef.current, hoja=body&&body.parentElement; if(!hoja) return;
      const zoom=parseFloat(getComputedStyle(document.body).zoom)||1;
      // La baldosa en las mismas unidades que la hoja (sin el zoom de la letra): medida con zoom, a
      // letra Pequeña la fila parecía más baja de lo que de verdad ocupa.
      const tile=body.querySelector(".v4-ficha-cats .v4-ficha-cat");
      if(tile) filaAltoRef.current=tile.getBoundingClientRect().height/zoom;
      const max=parseFloat(getComputedStyle(hoja).maxHeight)||0, alto=hoja.getBoundingClientRect().height/zoom;
      setFilasAuto(function(v){
        const fila=filaAltoRef.current+6, sobra=max-alto, desborda=body.scrollHeight-body.clientHeight>1, tope=filasTopeRef.current;
        if(desborda&&v>1){ filasTopeRef.current=v; return v-1; }
        // Escribiendo el concepto no se ganan filas: aparecerían de golpe con la hoja ya quieta.
        if(!desborda&&v<catRowsMax&&(tope==null||v+1<tope)&&sobra>=fila&&!kb) return v+1;
        return v;
      });
    };
    /* Mientras se pliega o despliega lo de Apuntar (el concepto con teclado, 300 ms) la hoja mide lo que
       no es: medida a mitad, al volver de «Listo» quedaba una segunda fila que luego no cabía y asomaba
       partida bajo el numérico (filtro de diseño 239, a 360). Se mide cuando ya está quieta. */
    let tm=0;
    if(kbFilasRef.current!==!!kb){
      kbFilasRef.current=!!kb; kbCambioRef.current=Date.now();
      // Al volver, de entrada las filas que había antes del teclado: una fila ganada con el teclado
      // puesto no cabe con el numérico y se quedaba debajo de él hasta medir.
      if(kb) filasAntesRef.current=filasAuto;
      else if(filasAntesRef.current!=null&&filasAntesRef.current<filasAuto){ setFilasAuto(filasAntesRef.current); filasAntesRef.current=null; }
    }
    const resto=function(){ return 400-(Date.now()-kbCambioRef.current); };
    const cuando=function(){ clearTimeout(tm); if(resto()>0) tm=setTimeout(mide,resto()); else mide(); };
    cuando();
    // Otra pantalla (o girar el móvil) puede volver a dar sitio: el tope se olvida.
    const alCambiarAlto=function(){ filasTopeRef.current=null; cuando(); };
    window.addEventListener("resize",alCambiarAlto);
    return function(){ clearTimeout(tm); window.removeEventListener("resize",alCambiarAlto); };
  },[catRowsMax,todasEnFila,filasAuto,cols,(categoryItems||[]).length,kb,concept,conSubs]);
  /* El borde de la hoja no parte por la mitad lo que hay detrás (crítico de la v5: en Apuntar a 393,
     la línea «gastado en septiembre · …»; y en la ficha, el total a 360 o un movimiento a 412). Si el
     borde cae dentro de un texto de la pantalla de detrás, sube lo justo para taparlo entero, con
     relleno arriba y sin pasar del alto máximo; si al subir cae en otro, otra vez (pocas). Con
     `offsetTop`: durante la entrada la hoja aún va desplazada y su rectángulo mentiría. */
  const rellenoBaseRef=useRef(null), rellenoExtraRef=useRef(0);
  const textoPartido=function(y){
    /* Los textos (hojas del árbol con letra) de la pantalla de detrás que el borde, a la altura y,
       corta por dentro. Se recorre podando por alto (no con elementsFromPoint: con una hoja abierta la
       app no recibe toques y no aparecería). */
    let peor=null;
    const mira=function(el){
      // Un envoltorio sin caja (`display:contents`: las columnas de tableta, en el móvil) mide 0, pero lo de dentro sí se ve.
      if(!el.getClientRects().length&&getComputedStyle(el).display==="contents"){ for(let c=el.firstElementChild;c;c=c.nextElementSibling) mira(c); return; }
      const r=el.getBoundingClientRect();
      if(r.height<=0||y<r.top||y>r.bottom||r.right<=0||r.left>=window.innerWidth) return;
      // Un buscador también es letra: su texto de ayuda no está en `textContent` (el de Gastos, partido
      // por la hoja con el teclado del sistema puesto, 17/11).
      const letra=(el.textContent||"").trim()||(el.tagName==="INPUT"&&(el.value||el.placeholder));
      if(el.childElementCount===0){ if(letra&&y>r.top+2&&y<r.bottom-2&&(!peor||r.top<peor.top)) peor=r; return; }
      for(let c=el.firstElementChild;c;c=c.nextElementSibling) mira(c);
    };
    document.querySelectorAll(".page-scroll-host").forEach(mira);
    return peor;
  };
  useLayoutEffect(function(){
    const body=bodyRef.current, hoja=body&&body.parentElement; if(!hoja) return undefined;
    if(rellenoBaseRef.current==null) rellenoBaseRef.current=parseFloat(getComputedStyle(hoja).paddingTop)||0;
    const maxPropio=hoja.style.maxHeight;
    const ajusta=function(){
      const antes=hoja.style.paddingTop;
      /* El tope de Apuntar con el teclado del sistema lo pone React (`vvAlto`): aquí solo se toca en
         la ficha, que es la única que lo acorta. Si se reponía siempre, cada `resize` del teclado le
         quitaba el tope a Apuntar y la hoja volvía a salirse por arriba. */
      hoja.style.paddingTop=""; if(plegado) hoja.style.maxHeight=maxPropio; rellenoExtraRef.current=0;
      mideBorde();
      /* Escribiendo el concepto se mide cuando la hoja ya está quieta sobre el teclado, y el borde va
         a su sitio deslizándose: de golpe se veía como un salto justo después de colocarse. */
      if(desliza&&antes!==hoja.style.paddingTop&&!mcReduced()){
        const nuevo=hoja.style.paddingTop;
        hoja.style.paddingTop=antes; void hoja.offsetHeight;
        hoja.style.transition=getComputedStyle(hoja).transition+",padding-top .25s cubic-bezier(.22,.61,.36,1)";
        hoja.style.paddingTop=nuevo;
        clearTimeout(tmBorde); tmBorde=setTimeout(function(){ hoja.style.transition=""; },300);
      }
    };
    let tmBorde=0, tmKb=0;
    const desliza=!!kb||kbBordeRef.current!==!!kb; kbBordeRef.current=!!kb;
    const mideBorde=function(){
      const zoom=parseFloat(getComputedStyle(document.body).zoom)||1;
      const max=parseFloat(getComputedStyle(hoja).maxHeight)||0, base=hoja.offsetHeight, top0=hoja.offsetTop*zoom;
      let extra=0, bajar=0;
      for(let i=0;i<4;i++){
        const y=top0-extra*zoom, r=textoPartido(y); if(!r) break;
        const mas=(y-(r.top-6))/zoom;
        // Si para taparlo habría que pasar del alto máximo, el borde baja hasta dejarlo entero encima.
        // Con el teclado, como mucho un renglón: más es una franja vacía sobre el asa (filtro 239, a 360 con Enorme).
        if(extra+mas>Math.min(max-base,kb?28:Infinity)){ if(extra===0) bajar=(r.bottom+6-y)/zoom; break; }
        extra+=mas;
      }
      if(extra>0){ hoja.style.paddingTop=(rellenoBaseRef.current+extra)+"px"; rellenoExtraRef.current=extra; }
      // Bajar acorta la hoja y su cuerpo pasa a desplazarse: vale en la ficha, no en Apuntar, que cabe entera (DIS-01).
      else if(plegado&&bajar>0&&bajar<base*0.25){
        hoja.style.maxHeight=(base-bajar)+"px";
        if(textoPartido(hoja.offsetTop*zoom)) hoja.style.maxHeight=maxPropio;
      }
    };
    // Con el teclado del sistema, una vez quietos los pliegues (300 ms) y el margen que sube la hoja (250 ms).
    const programa=function(){ clearTimeout(tmKb); tmKb=setTimeout(ajusta,360); };
    const vv=kb?window.visualViewport:null;
    /* Y al soltarlo, igual: medido a mitad del despliegue, el relleno de arriba salía de más y con letra
       Enorme la hoja asomaba por encima de la pantalla (−53 px, filtro de diseño 240). */
    if(desliza) programa(); else ajusta();
    // Y otra vez cuando la hoja termina de entrar: mientras sube, Gastos aún se está colocando debajo.
    const tm=desliza?0:setTimeout(ajusta,480);
    // Solo la suya: las animaciones de dentro también avisan aquí, y la primera vez que se pasaba de mes la hoja se corría 9 px (26/12/2026).
    const alEntrar=function(e){ if(e.target===hoja) ajusta(); };
    hoja.addEventListener("animationend",alEntrar);
    window.addEventListener("resize",kb?programa:ajusta);
    if(vv) vv.addEventListener("resize",programa);
    return function(){
      clearTimeout(tm); clearTimeout(tmKb); clearTimeout(tmBorde); hoja.style.transition="";
      hoja.removeEventListener("animationend",alEntrar); window.removeEventListener("resize",kb?programa:ajusta);
      if(vv) vv.removeEventListener("resize",programa);
    };
  // Escribiendo, el concepto que pasa a dos renglones vuelve a medir el borde: el relleno de arriba
  // puesto con uno solo dejaba una franja vacía y tapaba las categorías (filtro 239, a 360 con Enorme).
  },[catRowsMax,filasAuto,conTeclado,filasTeclado,teclado.vivo,kb,kb?concept:null]);
  const filas=conTeclado&&filasTeclado!=null?filasTeclado:(catRowsMax?(todasEnFila?1:filasAuto):(catRows||2));
  const visibles=catsRecorta(categoryItems,filas*cols,category);
  const elegida=filas===0&&category?(allCategoryItems||categoryItems||[]).find(function(c){ return c.id===category; }):null;
  /* Apuntar con el concepto enfocado (`kb`): la cabecera, el pago y el numérico se recogen con su alto
     (filas de rejilla, como el teclado de Modificar) y la hoja encoge con ellos, sin saltos. Mientras
     se escribe solo queda lo útil: el importe en pequeño, el concepto, las categorías y la sugerencia
     ✨ (queja del 17/11: «está todo como hyper apretado»). */
  const pliega=function(cls,hijo){
    if(!onConceptFocus||!hijo) return hijo||null;
    return React.createElement("div",{className:"v4-ficha-kbfold"+(cls?" "+cls:""),"aria-hidden":kb?"true":null,inert:kb?"":undefined},
      React.createElement("div",{className:"v4-ficha-kbfold-in"},hijo));
  };
  // El pago se pliega con el numérico, al ritmo con que sube la hoja (`abajo`, shell.html).
  const metaBlock=React.createElement(React.Fragment,{key:"meta"},pliega("abajo",payRow),afterMeta||null);
  // Apuntar y la ficha, la misma cabecera: «CATEGORÍA … Todas ›» (antes Apuntar llevaba una baldosa «Más»).
  const todasBtn=function(cls,hijos){
    return React.createElement("button",{type:"button",className:cls,"data-testid":(testPrefix||"expense")+"-cat-more",onClick:onAllCategories},hijos);
  };
  /* `catsIngreso`: la ficha de un ingreso YA apuntado también deja cambiar la categoría (22/12/2026: lo
     que llegaba del banco como ingreso no había forma de sacarlo de ahí). En Apuntar sigue sin salir. */
  const catsBlock=React.createElement(Acomoda,{key:"cats"},(!isIn||catsIngreso) && React.createElement(React.Fragment,null,
    /* Sin sitio para ninguna fila, la cabecera ES la elegida, y toda la línea abre el selector. Sin
       «CATEGORÍA ·» delante: el icono y el nombre ya lo dicen, y así «Inteligencia artificial» cabe
       entera a 360 (crítico de la v4). */
    !todasEnFila && elegida && React.createElement("button",{type:"button",className:"v4-ficha-cat-title v4-ficha-cat-title-btn",
        "data-testid":(testPrefix||"expense")+"-cat-elegida",onClick:onAllCategories},
      React.createElement("span",{className:"v4-ficha-cat-elegida"},(elegida.icon||"")+" "+(elegida.label||catName(elegida.id))),
      React.createElement("span",{className:"v4-ficha-todas"},tf("f_cat_all",{n:(allCategoryItems||[]).length}))),
    !todasEnFila && !elegida && React.createElement("div",{className:"v4-ficha-cat-title"},
      React.createElement("span",{className:"v4-ficha-cat-t"},t("f_cat")),
      React.createElement("span",{className:"v4-ficha-cat-acts"},
        todasBtn("v4-ficha-todas",tf("f_cat_all",{n:(allCategoryItems||[]).length})))),
    visibles.length>0 && React.createElement(ExpenseCategoryGrid,{items:visibles,selected:category,onPick:onCategory,testPrefix:(testPrefix||"expense")+"-cat",
      fin:todasEnFila?todasBtn("v4-ficha-cat v4-ficha-todas-tile",[React.createElement("span",{key:"i",className:"v4-ficha-cat-icon","aria-hidden":"true"},"⋯"),
        React.createElement("span",{key:"t"},tf("f_cat_all",{n:(allCategoryItems||[]).length}))]):null}),
    /* SUBCATEGORÍA (#817, mockup 1): bajo las baldosas, solo si la elegida tiene subs. «Sin concretar»
       marcada por defecto; un toque elige y otro desmarca. `key` = la principal: al cambiarla la fila
       entra de nuevo (animada en shell.html). */
    onSub && !isIn && subsOf(category).length>0 && React.createElement("div",{key:"sub-"+category,className:"v4-ficha-subs",role:"group",
        "aria-label":t("sub_t"),"data-testid":(testPrefix||"expense")+"-subs"},
      [""].concat(subsElegibles(category)).map(function(k){
        const on=(sub||"")===k;
        return React.createElement("button",{key:k||"_",type:"button",className:"v4-chip"+(on?" on":""),"aria-pressed":on,
            "data-testid":(testPrefix||"expense")+"-sub-"+(k||"none"),
            onClick:function(){ mcTickHaptic(); onSub(on||!k?null:k); }},k&&globalThis.FuvySubIcono?.(k),k?subName(k):t("sub_none"));
      }))));
  return React.createElement(React.Fragment,null,
    React.createElement("div",{className:"v4-sheet-body v4-ficha-body"+(plegado?" v4-ficha-plegable"+(numpadOpen?" con-teclado":""):""),
        "data-testid":testPrefix||"expense-ficha","data-kb":kb?"1":null,ref:bodyRef,
        // En el click y no antes: si se recogiera en el `pointerdown`, lo tocado se movería bajo el dedo.
        onClickCapture:plegado&&numpadOpen&&onCloseNumpad?function(e){
          if(!(e.target.closest&&e.target.closest(".v4-ficha-amount,.v4-ficha-teclado,.v4-ficha-cat-title-btn"))) onCloseNumpad();
        }:undefined},
      pliega(null,React.createElement("div",{className:"v4-ficha-head"},
        React.createElement("div",{className:"v4-seg v4-ficha-seg"},
          React.createElement("button",{type:"button",className:"v4-seg-btn"+(!isIn?" on":""),onClick:function(){ if(isIn) mcTickHaptic(); onKind("gasto"); }},t("v4_gasto")),
          React.createElement("button",{type:"button",className:"v4-seg-btn"+(isIn?" on":""),onClick:function(){ if(!isIn) mcTickHaptic(); onKind("ingreso"); }},t("v4_ingreso"))),
        // La fecha se cambia aquí: la píldora 📅 repetía lo mismo con otras mayúsculas (DIS-03/04).
        // La mayúscula va en el texto: `capitalize` subía cada palabra y en catalán salía «Dv., 18 De Set.».
        React.createElement("button",{type:"button",className:"v4-ficha-date","data-testid":(testPrefix||"expense")+"-date",onClick:onDate},pr6Cap(dateLabel)))),
      React.createElement("div",{className:"v4-ficha-amount-row"},
        React.createElement("button",{type:"button",className:"v4-ficha-amount v4-apuntar-amt serif num"+(amountEmpty?" empty":"")+(String(amount).length>8?" largo":""),
          "aria-label":t("f_amount_aria"),"aria-expanded":plegado&&!locked?!!numpadOpen:null,onClick:locked?onLocked:(onAmount||undefined)},amount),
        /* Sin la tarjeta «Lo trajo una notificación…» (16/11, «eso a la persona le da igual») y sin
           candado dibujado (los retiró de toda la app, 18/9): el importe del banco no se toca y, al
           tocarlo, sale el aviso de siempre. */
        React.createElement("button",{type:"button",className:"v4-ficha-currency"+(locked?" locked":""),
          "aria-label":locked?t("f_locked_toast"):null,"data-testid":locked?(testPrefix||"expense")+"-locked":null,
          onClick:locked?onLocked:onCurrency},currency+(locked?"":" ▾"))),
      React.createElement("div",{className:"v4-ficha-focus"+(focused?" on":"")}),
      fxHint && React.createElement("div",{className:"v4-ficha-fx"},fxHint),
      /* En Apuntar el concepto es un área de un renglón que crece a dos y parte entre palabras: en una
         línea, un concepto largo dejaba un trozo de letra pegado al borde mientras se escribía y «…» al
         terminar (filtro de diseño 239). Sigue siendo una línea de texto: Intro es «Listo» y un salto
         pegado pasa a espacio. Modificar sigue con su campo de siempre. */
      React.createElement(onConceptFocus?"textarea":"input",{className:"v4-input v4-exp-name v4-ficha-concept"+(onConceptFocus?" v4-ficha-concept-area":""),
        value:concept||"",placeholder:t("f_concept_ph"),ref:conceptoRef,rows:onConceptFocus?1:undefined,
        enterKeyHint:onConceptFocus?"done":undefined,onFocus:onConceptFocus,
        onKeyDown:onConceptFocus?function(e){ if(e.key==="Enter"){ e.preventDefault(); e.target.blur(); } }:undefined,
        onChange:function(e){ onConcept(onConceptFocus?e.target.value.replace(/[\r\n]+/g," "):e.target.value); },onBlur:onConceptBlur}),
      /* Con letra Muy grande o Enorme no cabe todo encima del teclado: las categorías, que se tocan
         en casi cada apunte, suben por delante del pago, que casi siempre se queda como viene. */
      catsFirst ? [catsBlock,metaBlock] : [metaBlock,catsBlock],
      // Las baldosas de ajustes se apartan mientras se teclea el importe: vuelven al cerrar el teclado.
      conTeclado?null:(adjustments||null),
      plegado
        ? (teclado.vivo && React.createElement("div",{className:"v4-ficha-teclado"+(teclado.dentro&&numpadOpen?" open":"")},
            React.createElement("div",Object.assign({className:"v4-ficha-teclado-in"},numpadOpen?null:{"aria-hidden":"true",inert:""}),numpad)))
        : pliega("teclas",numpad)
    ),
    footer||null
  );
}

