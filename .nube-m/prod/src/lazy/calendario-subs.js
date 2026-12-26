/* CALENDARIO DE SUSCRIPCIONES, la pantalla (Gastos › Suscripciones, 23/12/2026). Las cuentas, en calendario-logica.js; la hoja
   que se pasa, en calendario-hoja.js. Los tres salen en public/calendario-subs.js, que se pide en reposo y va en la caché
   sin red. React pinta los botones de los días, la lista y las fichas, y solo con la hoja quieta. */
(function(){
  var estilo=document.createElement("style");
  estilo.textContent=
    '.cs{position:relative;}'+
    '.cs-cal{position:relative;margin:38px auto 0;touch-action:pan-y;perspective:1500px;perspective-origin:50% 35%;z-index:2;}'+
    '.cs-escena{position:absolute;inset:0;transform-style:preserve-3d;}'+
    '.cs-taco{position:absolute;inset:0;border-radius:20px;background:var(--surface-2);border:1px solid var(--line);transform:translate3d(0,9px,-3px) scaleX(.955);opacity:.45;}'+
    '.cs-taco+.cs-taco{transform:translate3d(0,5px,-2px) scaleX(.978);opacity:.75;}'+
    '.cs-quieta{position:absolute;left:0;top:0;transform:translateZ(0);}'+
    '.cs-anillas{position:absolute;left:0;top:-11px;transform:translateZ(3px);pointer-events:none;}'+
    '.cs-toques{position:absolute;inset:0;}'+
    '.cs-toques button{position:absolute;padding:0;border:0;background:none;color:inherit;border-radius:14px;cursor:pointer;-webkit-tap-highlight-color:transparent;}'+
    '.cs-flecha::before{content:"";position:absolute;inset:5px;border-radius:50%;background:var(--text);opacity:0;transition:opacity .2s;}'+
    '.cs-flecha:active:not(:disabled)::before{opacity:.14;}'+
    '.cs-toques .cs-flecha:disabled{cursor:default;}'+
    '.cs-aro{position:absolute;left:0;top:0;width:48px;height:46px;margin:-22px 0 0 -23px;box-sizing:border-box;border-radius:16px;border:2px solid var(--text);opacity:0;pointer-events:none;transition:opacity .16s;}'+
    // La ardilla asoma por detrás del calendario y se agacha cuando le pasa la hoja por encima.
    '.cs-ardilla{position:absolute;right:20px;top:-66px;width:98px;height:98px;pointer-events:none;transition:transform .42s cubic-bezier(.3,1.35,.5,1);will-change:transform;}'+
    // En la tableta la sección hace su propio scroll y le cortaba la cabeza: ahí el sitio lo pone el calendario.
    'html.mc-ancho .cs-cal{margin-top:66px;}'+
    '.cs-ardilla.agachada{transform:translateY(74px);transition:transform .12s ease-in;}'+
    // El fondo de la cabecera termina antes de su última línea para no cortarle la cabeza; encogida la tapa como siempre.
    '[data-secc="subs"] .gx-head:not(.compact)::before{bottom:28px;}'+
    '.cs-ardilla .ard{position:absolute;inset:0;display:block;}'+
    '.cs-lista{position:relative;display:flow-root;margin-top:30px;transition:opacity .13s linear,transform .13s linear;}'+
    '.cs-lista.fuera{opacity:0;transform:translateY(5px);}'+
    '.cs-tit{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 12px;margin:-10px 0 2px;padding:0 0 0 4px;}.cs-tit h2{font-size:15px;font-weight:800;margin:0;}'+
    '.cs-nueva{min-height:44px;margin-left:auto;padding:0 4px;border:0;background:none;display:flex;align-items:center;gap:6px;color:var(--mint-hi);font:700 14px Manrope,sans-serif;text-align:left;cursor:pointer;}.cs-nueva svg{flex:none;}'+
    '.cs-solo{display:flex;justify-content:center;margin-top:8px;}.cs-solo .cs-nueva{margin:0;}'+
    '.cs-fila{width:100%;box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;padding:12px 16px;margin-bottom:6px;background:var(--surface);border:1px solid var(--line-soft);border-radius:20px;color:inherit;font:inherit;text-align:left;cursor:pointer;}'+
    '.cs-ic{width:44px;height:44px;box-sizing:border-box;border-radius:22px;flex:none;display:grid;place-items:center;font-size:20px;}'+
    // Lo que ya viene dentro de un recibo: aro a rayas, sin relleno y sin importe.
    '.cs-ic.va{background:none!important;border:1.5px dashed;}'+
    /* El importe va al lado mientras la palabra más larga del nombre quepa entera; si no, baja él. Lo decide la letra pintada y no
       un ancho fijo: en Linux «Subscription» ocupa un pelo más y a 412 con Enorme se partía en la ficha (23/12/2026). */
    '.cs-tx{flex:1 1 min-content;min-width:0;max-width:calc(100% - 58px);display:flex;flex-direction:column;}.cs-cab .cs-tx{max-width:calc(100% - 66px);}'+
    // El nombre baja de renglón entre palabras y lo que no cabe acaba en «…»: nunca «Crunchyr/oll». Entero, en su ficha.
    '.cs-nm{font-size:16px;font-weight:600;line-height:1.35;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;text-overflow:ellipsis;}'+
    '.cs-me{font-size:13px;line-height:1.5;color:var(--muted);}'+
    '.cs-rev{color:var(--tan);font-weight:700;}'+
    '.cs-am{flex:none;margin-left:auto;display:flex;flex-direction:column;align-items:flex-end;}'+
    ".cs-am b{font:600 19px/1.35 'Fraunces',Georgia,serif;white-space:nowrap;}"+
    '.cs-pag .cs-ic{opacity:.62;}.cs-pag .cs-nm,.cs-pag b{color:var(--muted);}'+
    /* Con letra Enorme en un móvil de 360 el importe dejaba al nombre 74 px (23/12/2026). Como en Recibos: el nombre ocupa todo el
       ancho y el importe baja. */
    '.cs-estrecho .cs-tx{max-width:none;}.cs-estrecho .cs-am{margin-left:0;}.cs-estrecho .cs-fila{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px 12px;padding:12px;}.cs-estrecho .cs-fila .cs-ic{width:36px;height:36px;font-size:17px;grid-row:1/3;}'+
    '.cs-estrecho .cs-fila .cs-am{flex-direction:row-reverse;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:0 8px;}.cs-estrecho .cs-fila .cs-am>*{white-space:nowrap;}'+
    '.cs-estrecho .cs-cab{display:grid;grid-template-columns:auto minmax(0,1fr);row-gap:14px;}.cs-estrecho .cs-cab .cs-am{grid-column:2;align-items:flex-start;margin-top:-8px;}'+
    '.cs-ok{color:var(--mint-hi);font-weight:700;}'+
    '.cs-con{width:26px;height:26px;border-radius:13px;display:grid;place-items:center;font-size:14px;background:var(--surface-2);}'+
    ".cs-vacio{display:flex;flex-direction:column;align-items:center;gap:16px;padding:84px 20px;text-align:center;font:500 26px/1.2 'Fraunces',Georgia,serif;}"+
    '.cs-vacio div{width:76px;height:76px;border-radius:38px;display:grid;place-items:center;background:color-mix(in srgb,var(--mint) 14%,transparent);color:var(--mint-hi);}'+
    '.cs-ficha{display:flex;flex-direction:column;gap:14px;}'+
    '.cs-ficha h1{margin:0;font-size:20px;font-weight:700;line-height:1.35;outline:0;overflow-wrap:break-word;}'+
    '.cs-cab{display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;}.cs-cab .cs-ic{width:52px;height:52px;border-radius:26px;font-size:24px;}.cs-cab .cs-am b{font-size:24px;}'+
    '.cs-hist{background:var(--bg);border-radius:16px;padding:4px 0;}.cs-hist div{display:flex;justify-content:space-between;padding:10px 14px;font-size:15px;}.cs-hist b{font-weight:600;white-space:nowrap;padding-left:8px;}'+
    '.cs-lleva{display:flex;flex-direction:column;gap:10px;}.cs-lleva>.cs-me{padding-left:4px;}.cs-lleva.una{flex-direction:row;align-items:center;justify-content:space-between;}'+
    '.cs-pills{display:flex;flex-wrap:wrap;gap:8px;}'+
    '.cs-pill{min-height:44px;padding:0 15px 0 12px;border-radius:22px;border:1px solid var(--line);background:var(--surface);color:inherit;display:flex;align-items:center;gap:8px;font:600 15px Manrope,sans-serif;text-align:left;cursor:pointer;}'+
    '.cs-pill i{font-style:normal;font-size:17px;}'+
    '.cs-pill.otra{border-style:dashed;border-color:var(--muted-2);background:none;}'+
    '.cs-pill.si{border-color:var(--mint);background:color-mix(in srgb,var(--mint) 14%,var(--surface));}'+
    '.cs-mas{width:44px;height:44px;padding:0;border-radius:22px;display:grid;place-items:center;border:1.5px dashed var(--muted-2);background:none;color:inherit;cursor:pointer;}'+
    '.cs-pill,.cs-mas,.cs-que button{transition:transform .16s var(--ease);}.cs-pill:active,.cs-mas:active,.cs-que button:active{transform:scale(.95);}'+
    '.cs-dos{display:flex;flex-direction:column;padding:11px 16px;border-radius:16px;background:color-mix(in srgb,var(--tan) 11%,var(--bg-2));}.cs-dos .cs-rev{font-size:15px;line-height:1.35;}'+
    '.cs-que{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}.cs-que.par{grid-template-columns:1fr 1fr;}'+
    '.cs-que button{min-height:92px;padding:4px;border-radius:18px;border:1px solid var(--line);background:var(--surface);color:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 14px/1.35 Manrope,sans-serif;cursor:pointer;}'+
    '.cs-que.par button{min-height:50px;}'+
    '.cs-que i{font-style:normal;font-size:22px;line-height:1.4;}.cs-que .cs-me{font-size:12px;font-weight:500;}'+
    // Tres tarjetas en fila no caben con la letra Enorme en un móvil de 320 (la tercera se salía): una debajo de otra.
    '.cs-estrecho .cs-que:not(.par){grid-template-columns:1fr;}.cs-estrecho .cs-que:not(.par) button{min-height:54px;padding:6px 14px;flex-direction:row;justify-content:flex-start;gap:10px;text-align:left;}.cs-estrecho .cs-que:not(.par) .cs-me{margin-left:auto;text-align:right;}'+
    '.cs-btn{min-height:44px;width:100%;border:0;border-radius:16px;background:none;color:var(--muted);font:600 14px Manrope,sans-serif;cursor:pointer;}'+
    '.cs-btn:disabled{opacity:.45;cursor:default;}'+
    '.cs-btn.p{min-height:50px;background:var(--mint);color:var(--on-mint);font-weight:700;font-size:16px;}'+
    '.cs-clave{display:flex;align-items:center;gap:14px;font-size:16px;font-weight:600;padding:4px 0;}.cs-clave i{width:32px;height:32px;box-sizing:border-box;border-radius:16px;display:grid;place-items:center;font-style:normal;font-weight:800;}'+
    '.cs-snack{position:fixed;left:50%;bottom:calc(80px + var(--safe-bottom));z-index:205;max-width:calc(100% - 24px);box-sizing:border-box;display:flex;align-items:center;gap:6px;padding:0 6px 0 18px;border-radius:24px;background:var(--text);color:var(--bg);font-size:14px;font-weight:600;transform:translate(-50%,0);animation:cs-sube .28s var(--ease);}'+
    '.cs-snack span{min-width:0;padding:8px 12px 8px 0;}'+
    // El verde fijo se lee sobre el blanco de los temas oscuros; en el claro el aviso es oscuro y va en menta clara.
    '.cs-snack button{flex:none;min-height:46px;padding:0 12px;border:0;background:none;font:800 14px Manrope,sans-serif;color:#0B6B45;cursor:pointer;}'+
    'html[data-theme="light"] .cs-snack button{color:#7FE0B0;}'+
    '@keyframes cs-sube{from{opacity:0;transform:translate(-50%,16px);}}'+
    '.cs-estado{position:relative;display:inline-block;height:19px;vertical-align:top;}.cs-estado span{display:inline-block;white-space:nowrap;}'+
    '.cs-estado .sale{position:absolute;left:0;top:0;}'+
    // La cifra rueda más despacio que en Movimientos, y cada casilla un poco después que la de su derecha.
    '[data-secc="subs"] .gx-dig-tira{transition:transform .62s cubic-bezier(.3,.9,.3,1);}'+
    '.gx-num.cs-rueda .gx-dig{transition:none;}'+
    '[data-secc="subs"] .gx-num-ent .gx-dig .gx-dig-tira{transition-delay:.105s;}'+
    '[data-secc="subs"] .gx-num-ent .gx-dig:nth-last-child(2) .gx-dig-tira{transition-delay:.07s;}'+
    '[data-secc="subs"] .gx-num-ent .gx-dig:nth-last-child(1) .gx-dig-tira{transition-delay:.035s;}'+
    '@media (prefers-reduced-motion:reduce){.cs *,.cs-snack,[data-secc="subs"] .gx-dig-tira{transition:none!important;animation:none!important;}}'+
    'html.reduce-motion :is(.cs *,.cs-snack,[data-secc="subs"] .gx-dig-tira){transition:none!important;animation:none!important;}';
  document.head.appendChild(estilo);

  var h=React.createElement, DIA=864e5;
  /* Icono y color por el nombre (`recNorm`): la categoría es la misma para casi todas y un calendario entero de televisores
     no dice nada. Lo que no se reconoce lleva el de su categoría. */
  var PINTAS=[
    [/\b(spotify|music|musica|deezer|tidal|soundcloud)\b/,"🎧","#9BD0E0"],
    [/\b(dazn|deporte|esports|sport|sports|nba|futbol)\b/,"⚽","#8FD694"],
    [/\b(playstation|psn|xbox|nintendo|game pass|steam|gaming|juegos)\b/,"🎮","#7B8CDE"],
    [/\b(icloud|google one|google storage|dropbox|onedrive|nube|cloud|nuvol|drive|backup)\b/,"☁️","#7FB5E8"],
    [/\b(prensa|premsa|news|diario|periodico|times|revista|substack)\b/,"📰","#6A9FD8"],
    [/\b(audible|kindle|storytel|libros|nextory|scribd)\b/,"📚","#E6C36A"],
    [/\b(gimnasio|gym|fitness|basic fit|mcfit|strava)\b/,"🏋️","#E8A26A"],
    [/\b(youtube|youtubepremium|twitch|video|videos|filmin|prime video|primevideo|amazon prime|amznprime)\b/,"🎬","#C58BE8"],
    [/\b(netflix|hbo|hbomax|disney|disneyplus|series|skyshowtime|apple tv|movistar plus)\b/,"📺","#E86F8F"]
  ];
  var vistas=new Map();
  function pinta(q){
    var k=q.nombre+"|"+q.cat, p=vistas.get(k); if(p) return p;
    var n=recNorm(q.nombre), x=PINTAS.find(function(y){ return y[0].test(n); });
    if(x) p={icon:x[1],color:x[2]}; else { var c=catOf(q.cat); p={icon:c.icon,color:c.color}; }
    vistas.set(k,p); return p;
  }
  // Lo que suele venir dentro de un recibo, por su nombre y con el icono de siempre: sin logos. Las cinco últimas, tras «Más».
  var CONOCIDAS=["Prime Video","Netflix","HBO Max","Disney+","SkyShowtime","Apple TV","DAZN","Movistar Plus+","Spotify","YouTube Premium","Filmin"], DE_ENTRADA=6;
  // Escrita a mano («netflix», «NETFLIX ») es la de la lista, con su nombre bien puesto.
  function nombreDe(x){ x=String(x||"").replace(/\s+/g," ").trim().slice(0,40); return CONOCIDAS.find(function(n){ return recNorm(n)===recNorm(x); })||x; }
  // Cada `toLocaleDateString` monta su formateador, y aquí va uno por fila y por día: se guardan. El día va en UTC de principio a
  // fin, para que un cambio de huso con la app abierta no lo mueva.
  var formatos=new Map();
  function fecha(ym,d,op){
    var a=csAM(ym), k=loc()+JSON.stringify(op), f=formatos.get(k); if(!f) formatos.set(k,f=new Intl.DateTimeFormat(loc(),Object.assign({timeZone:"UTC"},op)));
    return f.format(new Date(Date.UTC(a.y,a.m-1,d))).replace(",","");
  }
  function alta(x){ return x.charAt(0).toUpperCase()+x.slice(1); }
  function mesNom(ym){ return monthLong(csAM(ym).m-1); }
  function euros(n){ return n==null?"—":eur(n); }
  function cuando(q,ym,hoy){
    if(q.pag||!q.dia) return ""; var a=csAM(ym), n=Math.round((Date.UTC(a.y,a.m-1,q.dia)-Date.UTC(hoy.y,hoy.m-1,hoy.d))/DIA);
    return n===0?t("pr6_hoy"):n===1?t("pr6_manana"):n>1&&n<=31?tf("pr6_en_dias",{n:n}):"";
  }
  function pide(it){ return !!(it.ojo||it.duda||it.dos||it.vuelve)&&!it.dentro; }
  function frec(it){
    if(it.fijo){ var f=it.fijo.freq; return t({semana:"gv5_sub_cadasem",bimestral:"gb_freq_2m",trimestral:"gb_freq_3m",semestral:"gb_freq_6m",anual:"gb_freq_y","año":"gb_freq_y"}[f]||"gb_freq_m"); }
    return t(it.per==="semana"?"gv5_sub_cadasem":it.per==="anio"?"gb_freq_y":it.cada===2?"gb_freq_2m":"gb_freq_m");
  }
  function cruz(n){ return h("svg",{width:20,height:20,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:n,strokeLinecap:"round","aria-hidden":true},h("path",{d:"M12 5v14M5 12h14"})); }

  /* Al pasar de mes, cada casilla de la cifra se desliza a su sitio con `transform`. En Movimientos anima el ancho, y eso recoloca
     la página en cada cuadro: aquí era un tirón de la hoja que vuela justo debajo. */
  var luego=null;
  function recoloca(cambia){
    var num=document.querySelector('[data-secc="subs"] .gx-num'), x0=new Map();
    if(!num||mcReduced()||!num.animate) return cambia();
    var cada=function(fn){ num.querySelectorAll(".gx-dig,.gx-sep").forEach(fn); };
    cada(function(e){ x0.set(e,e.getBoundingClientRect().left); if(e.csVa){ e.csVa.cancel(); e.csVa=null; } });
    num.classList.add("cs-rueda"); luego=[]; try{ ReactDOM.flushSync(cambia); }finally{ var fin=luego; luego=null; }
    var z=gxZoom(), va=[];
    cada(function(e){ if(x0.has(e)){ var d=(x0.get(e)-e.getBoundingClientRect().left)/z; if(Math.abs(d)>.5) va.push([e,d]); } });
    fin.forEach(function(fn){ fn(); });
    va.forEach(function(v){ v[0].csVa=v[0].animate([{transform:"translateX("+v[1]+"px)"},{transform:"none"}],{duration:200,easing:"cubic-bezier(.22,.61,.36,1)"}); });
  }

  /* El texto de debajo de la cifra se funde con el que entra y la «i» se desliza hasta su sitio nuevo. */
  function Estado(p){
    var ref=React.useRef(null), antes=React.useRef(null);
    React.useLayoutEffect(function(){
      var e=ref.current, viejo=antes.current, nuevo=e.lastElementChild; antes.current={txt:p.txt,w:nuevo.offsetWidth};
      if(!viejo||viejo.txt===p.txt||mcReduced()||!nuevo.animate) return undefined;
      var s=document.createElement("span"), dx=viejo.w-antes.current.w; s.className="sale"; s.textContent=viejo.txt; s.setAttribute("aria-hidden","true");
      var anima=function(){
        var op={duration:300,easing:"cubic-bezier(.22,.61,.36,1)"}; e.insertBefore(s,nuevo);
        nuevo.animate([{opacity:0,transform:"translateY(7px)"},{opacity:1,transform:"none"}],op);
        s.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(-7px)"}],Object.assign({fill:"forwards"},op));
        var i=e.closest(".gx-status"); i=i&&i.querySelector(".gx-info");
        if(i&&dx) i.animate([{transform:"translateX("+dx+"px)"},{transform:"none"}],op);
      };
      // Escribir después de que `recoloca` haya medido: si no, la página se recoloca dos veces en el mismo cuadro.
      if(luego) luego.push(anima); else anima();
      var id=setTimeout(function(){ s.remove(); },320);
      return function(){ clearTimeout(id); s.remove(); };
    },[p.txt]);
    return h("span",{className:"cs-estado",ref:ref},h("span",null,p.txt));
  }

  function Ardilla(){
    var osc=document.documentElement.dataset.theme==="light"?"-oscura":"";
    return h("span",{className:"ard"},h("span",{className:"ard-salto"},
      h("span",{className:"ard-hueco"},h("span",{className:"ard-cola"},h("span",{className:"ard-mece"},h("img",{alt:"",decoding:"async",src:"ardilla-cola"+osc+".webp"})))),
      h("img",{className:"ard-cuerpo",alt:"",decoding:"async",src:"ardilla-cuerpo"+osc+".webp"}),
      h("i",{className:"ard-ojo"+(osc?" ard-osc":"")}),h("i",{className:"ard-comp"})));
  }

  function Fila(p){
    var q=p.q, s=pinta(q), rev=!q.pag&&pide(q.item), f=q.dia?fecha(p.ym,q.dia,{weekday:"long",day:"numeric"}):"—", con=q.con?pinta({nombre:q.con,cat:q.item.va.cat}):null;
    return h("button",{type:"button",className:"cs-fila"+(q.pag?" cs-pag":""),"data-key":q.key,"data-testid":"sub-fila",onClick:function(){ p.abre(q.item); }},
      h("span",{className:"cs-ic"+(q.dentro?" va":""),"aria-hidden":true,style:{background:s.color+"22",borderColor:s.color}},s.icon),
      h("span",{className:"cs-tx"},h("span",{className:"cs-nm"},q.nombre),
        h("span",{className:"cs-me"},q.sinRecibo?h("span",{className:"cs-rev"},t("cs_sinrecibo")):q.dentro?tf("cs_vacon",{x:q.con})
          :!rev?f:q.dos?h("span",{className:"cs-rev"},t("cs_dos")):h(React.Fragment,null,h("span",{className:"cs-rev"},t("cs_revisar"))," · "+f))),
      h("span",{className:"cs-am"},q.dentro?h("span",{className:"cs-con","aria-hidden":true},con?con.icon:"—"):h("b",null,euros(q.imp)),
        h("span",{className:"cs-me"+(q.pag&&!q.suelto?" cs-ok":"")},q.suelto?t("cs_aparte"):q.pag?"✓ "+t("cs_pagada"):cuando(q,p.ym,p.hoy))));
  }

  function Pregunta(p){
    var f=p.f, s=pinta({nombre:f.name,cat:f.category||"telefonia"});
    return h("button",{type:"button",className:"cs-fila","data-testid":"sub-pregunta",onClick:p.abre},
      h("span",{className:"cs-ic","aria-hidden":true,style:{background:s.color+"22"}},s.icon),
      h("span",{className:"cs-tx"},h("span",{className:"cs-nm"},tf("cs_inc_q",{x:f.name})),
        h("span",{className:"cs-me"},h("span",{className:"cs-rev"},t("cs_revisar"))," · Prime Video, Netflix…")));
  }

  /* La hoja de abajo: la ficha de una, elegir cuál viene en un recibo y qué significa cada marca. `f` es una FOTO: tras decidir,
     la suscripción cambia o se va, y la hoja se cierra enseñando la de antes. Lo que lleva «incluida» se elige marcando varias. */
  function Hoja(p){
    var open=!!p.f, swipe=useSheetSwipe(open,p.onClose); useBackClose(open,swipe.close);
    var tit=React.useRef(null), id=React.useId(), alto=React.useRef(0), f=p.f;
    React.useEffect(function(){ if(open&&tit.current) tit.current.focus({preventScroll:true}); },[open,f&&f.modo]);
    // Al abrirse las opciones la hoja cambia de alto: salta a su sitio y se desliza, solo se mueve.
    React.useLayoutEffect(function(){
      var e=open&&swipe.sheetRef.current; if(!e){ alto.current=0; return; }
      var a=alto.current, n=e.offsetHeight; alto.current=n;
      if(a&&n!==a&&e.animate&&!mcReduced()) e.animate([{transform:"translateY("+(n-a)+"px)"},{transform:"none"}],{duration:260,easing:"cubic-bezier(.22,.61,.36,1)"});
    });
    if(!open) return null;
    var hace=function(fn){ return function(){ if(p.pulsada()) return; if(fn()!==false) swipe.close(); }; };
    var cab=function(x){ return h("h1",{id:id,ref:tit,tabIndex:-1},x); };
    var cuerpo;
    if(f.modo==="info") cuerpo=[cab(t("cs_titulo")),h("div",{key:"l"},[
        [h("i",{style:{background:"var(--mint)",color:"var(--on-mint)"}},p.m.hoy.d),t("cs_l_hoy")],[h("i",{style:{color:"var(--mint-hi)"}},"✓"),t("cs_l_pag")],
        [h("i",null,h("b",{style:{width:10,height:10,borderRadius:5,background:"var(--tan)"}})),t("cs_revisar")],[h("i",{style:{border:"1.5px dashed var(--muted)"}}),t("cs_l_dentro")]
      ].map(function(x,i){ return h("div",{key:i,className:"cs-clave"},x[0],x[1]); }))];
    var pill=function(k,x,si,fn,cls){ return h("button",{key:k,type:"button",className:"cs-pill"+(si?" si":"")+(cls||""),"aria-pressed":si==null?undefined:si,onClick:fn},h("i",{"aria-hidden":true},pinta(x).icon),x.nombre); };
    // Recibos y suscripciones, cada grupo en su sitio.
    var sitios=function(es,fn){ return [false,true].map(function(sub){
      var l=f.donde.filter(function(o){ return !!o.sub===sub; });
      return l.length>0&&h("div",{key:sub?"s":"r",className:"cs-pills","data-sitios":sub?"subs":"recibos"},l.map(function(o){ return pill(o.key,o,es===o.key,hace(function(){ return fn(o,es===o.key); })); }));
    }); };
    if(f.modo==="nueva"){
      var sel=f.sel, propias=f.propias, l=CONOCIDAS.slice(0,f.mas?CONOCIDAS.length:DE_ENTRADA).concat(propias), rx=f.recibo;
      var otraMas=f.mas?t("rp5_otra"):t("cs_mas");
      cuerpo=[cab(rx?tf("cs_inc_q",{x:rx.name}):t("cs_cual")),
        h("div",{key:"p",className:"cs-pills"},l.map(function(n){ return pill(n,{nombre:n,cat:"suscripciones"},sel.indexOf(n)>=0,function(){ p.elige(n); }); }).concat(
          h("button",{key:"+",type:"button",className:"cs-pill otra","data-sub-accion":f.mas?"otra-nombre":"mas",onClick:f.mas?p.escribe:p.masNombres},cruz(2.4),otraMas))),
        !rx&&sel.length>0&&h("div",{key:"l",className:"cs-lleva"},h("span",{className:"cs-me"},t("cs_dentro")),sitios(null,function(o){ return p.acciones.incluye(sel,o); })),
        rx&&h("button",{key:"g",type:"button",className:"cs-btn p",disabled:!sel.length,"data-sub-accion":"guardar",onClick:hace(function(){ return p.acciones.incluye(sel,{nombre:rx.name,preg:rx.id,pon:rx.pon||{recibo:rx.id}}); })},t("save")),
        rx&&h("button",{key:"n",type:"button",className:"cs-btn","data-sub-accion":"ninguna",onClick:hace(function(){ return p.acciones.ninguna(rx); })},t("cs_ninguna"))];
    }
    else if(f.modo!=="info"){
      var it=f.it, s=pinta(it), q=f.q, dentro=!!it.dentro, rec=dentro?it.va:it.dos?it.dos.va:null, dos=!!it.dos&&!dentro, act=p.acciones;
      var dia=dentro&&it.recibo?dayIn(it.recibo):q&&q.dia, meta=dentro?(rec?tf("cs_vacon",{x:rec.nombre}):t("cs_sinrecibo")):frec(it);
      if(dia&&it.per!=="semana") meta+=" · "+tf("cs_dia",{d:dia});
      var otra=it.duda&&(it.duda.recibo||it.duda.item), otraNom=otra&&(otra.name||otra.nombre);
      var boton=function(k,txt,fn,cls){ return h("button",{key:k,type:"button",className:"cs-btn"+(cls||""),"data-sub-accion":k,onClick:hace(fn)},txt); };
      cuerpo=[
        h("div",{key:"c",className:"cs-cab"},h("span",{className:"cs-ic"+(dentro?" va":""),"aria-hidden":true,style:{background:s.color+"22",borderColor:s.color}},s.icon),
          h("div",{className:"cs-tx"},cab(it.nombre),h("span",{className:"cs-me"},meta)),
          !dentro&&h("span",{className:"cs-am"},h("b",null,euros(f.imp)))),
        it.vuelve&&h("div",{key:"v",className:"cs-dos"},h("span",{className:"cs-rev"},t("gv5_sub_vuelve"))),
        dos&&h("div",{key:"d",className:"cs-dos"},h("span",{className:"cs-rev"},t("cs_dos")),rec&&h("span",{className:"cs-me"},tf("cs_yava",{x:rec.nombre}))),
        otra&&h("div",{key:"m",className:"cs-lleva"},h("span",{className:"cs-me"},tf("cs_misma",{x:otraNom})),h("div",{className:"cs-que par"},
          h("button",{type:"button","data-sub-accion":"misma",onClick:hace(function(){ return act.misma(it,true); })},t("cs_misma_si")),
          h("button",{type:"button","data-sub-accion":"otra",onClick:hace(function(){ return act.misma(it,false); })},t("cs_misma_no")))),
        !it.ojo&&(f.donde.length>0||rec)&&h("div",{key:"l",className:"cs-lleva"+(rec||f.abre?"":" una")},h("span",{className:"cs-me"},t("cs_dentro")),
          f.abre?sitios(rec&&rec.key,function(o,era){ return act.dentro(it,o,era); })
          :h("div",{className:"cs-pills"},rec?pill(rec.key,rec,true,p.abreDonde)
            :h("button",{type:"button",className:"cs-mas","aria-label":t("cs_elige"),onClick:p.abreDonde},cruz(2.6)))),
        it.filas.length>0&&h("div",{key:"h",className:"cs-hist"},it.filas.slice(-3).reverse().map(function(r,i){
          return h("div",{key:i},h("span",null,new Date(r.ms).toLocaleDateString(loc(),{day:"numeric",month:"short",year:"numeric"})),h("b",null,eur(r.amount))); })),
        it.ojo&&h("div",{key:"q",className:"cs-lleva"},h("span",{className:"cs-me"},t("cs_que")),h("div",{className:"cs-que"},
          [["sub","🔁",t("cs_q_sub"),t("cs_q_sub_d")],["recibos","🧾",t("cs_q_rec"),t("cs_q_rec_d")],["no","🛍️",t("cs_q_no"),t("cs_q_no_d")]].map(function(x){
            return h("button",{key:x[0],type:"button","data-sub-accion":x[0],onClick:hace(function(){ return x[0]==="no"?act.suelto(it):act.recibo(it,x[0]==="sub"?"sub":"recibo"); })},
              h("i",{"aria-hidden":true},x[1]),x[2],h("span",{className:"cs-me"},x[3])); }))),
        !dentro&&dos&&boton("baja",t("gv5_sub_baja"),function(){ return act.baja(it); }," p"),
        !dentro&&dos&&boton("distintas",t("cs_distintas"),function(){ return act.distintas(it); }),
        !dentro&&!it.ojo&&!dos&&boton("recibos",t("cs_esrecibo"),function(){ return act.recibo(it,"recibo"); }),
        !dentro&&!dos&&boton("baja",t("gv5_sub_baja"),function(){ return act.baja(it); }),
        dentro&&boton("nombre",t("cs_nombre"),function(){ act.nombre(it); })
      ];
    }
    return ReactDOM.createPortal(h("div",{className:"v4-sheet-back"+(p.estrecho?" cs-estrecho":""),onClick:swipe.close},
      h("div",Object.assign({className:"v4-sheet cs-ficha","data-sheet":f.modo==="info"?"sub-info":f.modo==="nueva"?"sub-nueva":"sub-ficha",role:"dialog","aria-modal":"true","aria-labelledby":id,ref:swipe.sheetRef,
        style:{maxHeight:"calc(90dvh / var(--zoom,1))"},onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
        h("div",{className:"v4-sheet-handle"}),h.apply(null,[React.Fragment,null].concat(cuerpo)))),document.body);
  }

  /* La página acaba donde acaba la lista. Reservar siempre 330 px dejaba media pantalla vacía con una sola suscripción
     (23/12/2026); sin reservar nada, al pasar a un mes con menos el navegador recolocaba la página de golpe. El alto de antes se
     aguanta solo mientras la página baja hasta su nuevo final, y con un dedo puesto espera: manda él. */
  function Suelo(lista,caja){
    var alto=0, raf=0, toca=false, y0=null, t0=0, tope=0;
    var suelta=function(){ cancelAnimationFrame(raf); raf=0; lista().style.minHeight=""; };
    var paso=function(ts){
      raf=requestAnimationFrame(paso); if(toca){ y0=null; return; }
      if(y0==null){ y0=caja.scrollTop; t0=ts; }
      if(y0<=tope+1) return suelta();
      var x=Math.min(1,(ts-t0)/Math.min(560,260+(y0-tope)*.6));
      caja.scrollTop=y0-(y0-tope)*x*x*(3-2*x); if(x===1) suelta();
    };
    // El fin del toque se escucha en lo tocado: si es una fila que se va con el cambio, a la página ya no le llega. Y hasta que
    // de ahí se vaya el último dedo: con dos, la escucha se gastaba con el primero y la página no bajaba nunca (24/12/2026).
    var tocan=[], fines=["touchend","touchcancel"];
    var fin=function(e){
      var o=e.currentTarget; if(e.target!==o||e.targetTouches.length) return;
      fines.forEach(function(k){ o.removeEventListener(k,fin); }); tocan=tocan.filter(function(x){ return x!==o; }); toca=tocan.length>0;
    };
    var pone=function(e){ var o=e.target; toca=true; if(tocan.indexOf(o)<0){ tocan.push(o); fines.forEach(function(k){ o.addEventListener(k,fin,{passive:true}); }); } };
    var rueda=function(){ y0=null; };
    caja.addEventListener("touchstart",pone,{passive:true}); caja.addEventListener("wheel",rueda,{passive:true});
    return {
      aguanta:function(){ var e=lista(); if(e&&alto&&!raf) e.style.minHeight=alto+"px"; },
      ajusta:function(){
        var e=lista(), u=e.lastElementChild;
        var hay=u.offsetTop+u.offsetHeight+(parseFloat(getComputedStyle(u).marginBottom)||0), sobra=e.offsetHeight-hay; alto=hay;
        tope=Math.max(0,caja.scrollHeight-sobra-caja.clientHeight); y0=null;
        if(sobra<1||mcReduced()||caja.scrollTop<=tope+1) suelta(); else if(!raf) raf=requestAnimationFrame(paso);
      },
      suelta:function(){ if(lista()) suelta(); },
      fin:function(){ cancelAnimationFrame(raf); caja.removeEventListener("touchstart",pone); caja.removeEventListener("wheel",rueda); }
    };
  }

  function Calendario(p){
    var m=p.m, state=p.state, set=p.set, activa=p.activa;
    var raiz=React.useRef(null), R=React.useRef({}).current, api=React.useRef(null), mRef=React.useRef(m), pRef=React.useRef(p);
    mRef.current=m; pRef.current=p;
    var v0=React.useState({k:m.hoy.ym,dia:null}), vista=v0[0], setVista=v0[1];     // lo que enseña la lista
    var d0=React.useState(null), dia=d0[0], setDia=d0[1];                             // el día marcado
    var w0=React.useState(0), ancho=w0[0], setAncho=w0[1];
    var f0=React.useState(null), ficha=f0[0], setFicha=f0[1];
    var s0=React.useState(null), snack=s0[0], setSnack=s0[1];
    var dicho=React.useRef(null), turno=React.useRef(0), hecho=React.useRef(0), mudo=React.useRef(false), trasQuitar=React.useRef(null);
    var vacia=!m.items.length, estrecho=ancho>0&&ancho<280;
    var min=React.useMemo(function(){ return m.items.reduce(function(a,it){ return it.filas.length?Math.min(a,csYmDe(String(it.filas[0].e.date))):a; },m.hoy.ym); },[m]), max=m.hoy.ym+12;
    var donde=React.useMemo(function(){ return m.donde(null); },[m]);

    // `rueda`: 1, pasando de mes; 2, lo mismo pero solo la cifra (el texto llega en la llamada siguiente).
    var linea=function(k,rueda){
      var r=mRef.current.mes(k), txt=tf(r.pasado?"cs_pagado":"cs_porpagar",{m:mesNom(k)}), di=pRef.current.lineaRef.current;
      if(!di) return;
      if(rueda===2&&dicho.current!=null) txt=dicho.current; dicho.current=txt;
      var cambia=function(){ di(mRef.current.items.length?{n:r.total,ym:null,pre:h(Estado,{txt:txt})}:{n:null,ym:null,pre:""}); };
      if(rueda) recoloca(cambia); else cambia();
    };
    var fuera=function(){ if(R.lista) R.lista.classList.add("fuera"); };
    var marca=function(d){
      setDia(d); var mio=++turno.current;
      if(mcReduced()) return setVista({k:api.current.mes(),dia:d});
      fuera(); setTimeout(function(){ if(mio===turno.current&&api.current) setVista({k:api.current.mes(),dia:d}); },140);
    };
    // La hoja se monta una vez; lo que cambia (datos, límites) lo lee por las refs.
    React.useLayoutEffect(function(){
      if(vacia) return undefined;
      var capa=raiz.current.parentElement, vivo=true, o={cal:R.cal,quieta:R.quieta,anillas:R.anillas,hueco:R.hueco,ardilla:R.ardilla,aro:R.aro,
        ancho:function(){ return capa.clientWidth; }, zoom:gxZoom, cobros:function(k){ return mRef.current.mes(k).cobros; }, pinta:pinta, hoy:m.hoy, min:min, max:max,
        linea:linea, fuera:fuera, elige:setDia, posada:function(k){ turno.current++; setDia(null); setVista({k:k,dia:null}); }};
      // En tableta se desliza la sección; en el móvil, la página.
      R.suelo=Suelo(function(){ return R.lista; },raiz.current.closest(document.documentElement.classList.contains("mc-ancho")?".gx-secc":".page"));
      var a=api.current=calHoja(o); R.o=o; a.mide(); setAncho(capa.clientWidth);
      var ro=new ResizeObserver(function(){ if(capa.clientWidth){ a.mide(); setAncho(capa.clientWidth); } }); ro.observe(capa);
      if(document.fonts) Promise.all(["700 18px Manrope","500 18px Manrope"].map(function(x){ return document.fonts.load(x); })).then(function(){ if(vivo){ a.fuentes(); R.cal.dataset.listo="1"; } },function(){});
      // A cero: al volver de «sin ninguna» el ancho es el mismo, y sin cambiarlo no salían los botones de los días.
      return function(){ vivo=false; ro.disconnect(); a.fin(); R.suelo.fin(); R.suelo=null; api.current=null; setAncho(0); };
    },[vacia]);
    React.useEffect(function(){
      if(vacia) return undefined;
      var io=new IntersectionObserver(function(l){ if(api.current) api.current.aLaVista(activa&&l[l.length-1].isIntersecting); }); io.observe(R.cal);
      return function(){ io.disconnect(); if(api.current) api.current.aLaVista(false); };
    },[vacia,activa]);
    var antes=React.useRef(m);
    React.useLayoutEffect(function(){
      var a=api.current; if(!a){ linea(m.hoy.ym); return; }
      var h0=antes.current.hoy, otro=h0.ym!==m.hoy.ym||h0.d!==m.hoy.d, lim=R.o.min!==min||R.o.max!==max;
      R.o.hoy=m.hoy; R.o.min=min; R.o.max=max; antes.current=m;
      if(otro||lim) a.fuentes(); else a.refresca();
      if(!a.volando()) linea(a.mes());
    },[m,min,max,p.l10n]);
    React.useLayoutEffect(function(){ if(R.lista) R.lista.classList.remove("fuera"); },[vista]);
    // Antes de que nadie mida la página con la lista nueva: medirla ya la recoloca.
    React.useInsertionEffect(function(){ if(R.suelo) R.suelo.aguanta(); },[vista,m]);
    React.useLayoutEffect(function(){ if(R.suelo) R.suelo[activa?"ajusta":"suelta"](); },[vista,m,activa,p.l10n]);
    React.useEffect(function(){ if(!activa) setFicha(null); },[activa]);
    React.useEffect(function(){ if(!snack) return undefined; var id=setTimeout(function(){ setSnack(null); },5000); return function(){ clearTimeout(id); }; },[snack]);
    p.infoRef.current=function(){ setFicha({modo:"info"}); };

    /* ---- Lo que se decide ---- */
    var avisa=function(txt,deshacer){ setSnack({txt:txt,deshacer:deshacer}); };
    var pon=function(c,fn){ set(function(s){ var x={}; x[c]=fn(s[c]); return Object.assign({},s,x); }); };
    // Quitar un recibo, o deshacer uno recién apuntado, es el camino entero de Plan: marcas, saldo, meses cerrados y nube.
    var quitar=useBillUndo(state,set,!!activa,function(tkn){
      if(mudo.current){ mudo.current=false; return; }
      var y=trasQuitar.current; trasQuitar.current=null; var vuelve=y&&y();
      avisa(y?y.txt:t("gb_removed"),function(){ quitar.undo(tkn); if(vuelve) vuelve(); });
    },function(k){ mudo.current=false; trasQuitar.current=null; p.showToast(t(k||"gb_undo_changed")); });
    /* De baja o suelta: se guardan las dos claves, la del turno (la que lee un móvil sin actualizar) y la del importe. */
    var ponBaja=function(series){
      var viejas={};
      pon("subsBaja",function(b){ var n=Object.assign({},b); series.forEach(function(x){ [x.key,csClave(x)].forEach(function(k){ if(!(k in viejas)) viejas[k]=n[k]; n[k]=x.lastMs; }); }); return n; });
      return function(){ pon("subsBaja",function(b){ var n=Object.assign({},b); Object.keys(viejas).forEach(function(k){ if(viejas[k]==null) delete n[k]; else n[k]=viejas[k]; }); return n; }); };
    };
    /* El único sitio que escribe en `subsDentro`: quita las que diga `fuera`, pone las nuevas con la hora de ahora (manda la última)
       y devuelve cómo dejar la lista como estaba, con todas las quitadas y no solo la que se veía. */
    var cambia=function(sale,nuevas){
      var viejas=[], ids=nuevas.map(function(x){ return x.id; }), mia=function(d){ return ids.indexOf(d.id)>=0; }, sella=function(l){ var a=Date.now(); return l.map(function(d,i){ return Object.assign({},d,{en:a+i}); }); };
      nuevas=sella(nuevas);
      pon("subsDentro",function(l){ l=l||[]; viejas=l.filter(function(d){ return mia(d)||sale(d,l); }); return l.filter(function(d){ return viejas.indexOf(d)<0; }).concat(nuevas); });
      return function(){ pon("subsDentro",function(l){
        return (l||[]).filter(function(d){ return !mia(d)&&!viejas.some(function(v){ return v.id===d.id; }); }).concat(sella(viejas.slice().sort(function(a,b){ return (a.en||0)-(b.en||0); }))); }); };
    };
    var nada=function(){ return false; };
    // La misma apuntada en dos móviles es una: se cambia o se quita entera.
    var igualQue=function(d){ var k=csDentro(state.subsDentro,d); return function(o,l){ return o.id===d.id||!!k&&csDentro(l,o)===k; }; };
    // Contestado queda para no volver a preguntarlo, aunque luego se quite.
    var contesta=function(ids){ return ids.filter(function(k,i){ return k&&ids.indexOf(k)===i&&m.sinDecir(k); }).map(function(k){ return {id:uid(),preg:k}; }); };
    // El recibo del que cuelga directamente; dentro de otra suscripción, ninguno.
    var directo=function(x){ return x.va?null:x.recibo; };
    var acciones={
      // «Suscripción» o «Recibo» en una del banco es «Pasar a Recibos»: entra en Plan con lo que cobra de verdad.
      recibo:function(it,tipo){
        var txt=tf(tipo==="sub"?"cs_s_sub":"cs_s_rec",{x:it.nombre});
        if(it.fijo){
          return avisa(txt,calSubsMarca(set,it.fijo.id,tipo));
        }
        var x=it.serie, cs=state.accounts||[], acc=cs.find(function(a){ return accRole(a)==="fijos"; })||cs.find(function(a){ return accRole(a)==="ambos"; });
        // Con cuentas, pero ninguna de recibos, se queda como estaba; sin ninguna cuenta no se inventa banco.
        var ent=(acc&&acc.ent)||(cs.length?"sabadell":"sin_banco"), m1=csAM(csMes(x.filas)).m;
        // Sin categoría, como los demás creadores: con ella, el mismo cobro desde otra tarjeta y otra categoría ya no lo pagaría.
        var n=conMesDeAlta({id:uid(),name:it.nombre,amount:x.ultimo,freq:x.per==="semana"?"semana":x.per==="anio"?"anual":x.cada===2?"bimestral":"mes",account:ent});
        if(x.per==="anio") n.months=[m1]; else if(x.per==="mes"&&x.cada===2) n.months=[0,1,2,3,4,5].map(function(i){ return (m1+1+2*i)%12+1; }).sort(function(a,b){ return a-b; });
        var d=csDia(x.filas,csLento(x)); if(x.per!=="semana"&&d) n.day=d;
        pon("fixed",function(l){ return (l||[]).concat([n]); });
        var desmarca=calSubsMarca(set,n.id,tipo);
        avisa(txt,function(){ mudo.current=true; desmarca(); quitar.remove(n.id); });
      },
      suelto:function(it){
        var ks=[it.serie.key,it.clave], mias=ks.filter(function(k){ return (state.subsDismissed||[]).indexOf(k)<0; });
        pon("subsDismissed",function(l){ return (l||[]).concat(mias.filter(function(k){ return (l||[]).indexOf(k)<0; })); });
        avisa(tf("cs_s_no",{x:it.nombre}),function(){ pon("subsDismissed",function(l){ return (l||[]).filter(function(k){ return mias.indexOf(k)<0; }); }); });
      },
      baja:function(it){
        var con=it.dos&&it.dos.recibo, txt=con?tf("cs_s_solo",{x:it.nombre,y:con.name}):tf("cs_s_baja",{x:it.nombre});
        if(!it.fijo) return avisa(txt,ponBaja([it.serie]));
        // Está en Recibos: dejarla quita el recibo, y eso sí cambia Plan. Se dice antes.
        return askConfirm({title:tf("gv5_sub_baja_q",{n:it.nombre}),sub:t("cs_baja_plan"),ok:t("gv5_sub_baja_si")}).then(function(ok){
          if(!ok) return;
          var y=function(){ return it.series.length?ponBaja(it.series):null; }; y.txt=txt; trasQuitar.current=y; quitar.remove(it.fijo.id);
        });
      },
      distintas:function(it){ avisa(t("cs_distintas"),cambia(nada,[Object.assign({},it.dos.dentro,{distinta:true})])); },
      misma:function(it,si){
        var x={id:uid(),clave:it.clave,misma:si}; if(it.duda.recibo) x.recibo=it.duda.recibo.id; else x.con=it.duda.item.clave;
        avisa(si?t("cs_s_misma"):t("cs_distintas"),cambia(nada,[x]));
      },
      dentro:function(it,o,era){
        var d=it.dentro||it.dos&&it.dos.dentro, sale=d?igualQue(d):nada;
        if(era) return avisa(tf(it.dentro?"cs_s_quitada":"cs_s_sinpar",{x:it.nombre}),cambia(sale,contesta([directo(d)])));
        // Apuntada hoy, cuenta desde este mes: los de antes no se saben.
        var x=Object.assign({desde:m.hoy.ym},d||{id:uid(),nombre:it.nombre,category:it.cat}); delete x.recibo; delete x.va; Object.assign(x,o.pon); if(it.clave) x.clave=it.clave;
        avisa(tf("cs_s_va",{x:it.nombre,y:o.nombre}),cambia(sale,[x].concat(contesta([d&&directo(d),o.preg||directo(x)]))));
      },
      // Varias de una vez en el mismo sitio. No llevan importe: van en lo que ya se paga.
      incluye:function(nombres,o){
        var l=nombres.map(function(n){ return Object.assign({id:uid(),nombre:n,category:"suscripciones",desde:m.hoy.ym},o.pon); });
        avisa(l.length===1?tf("cs_s_va",{x:nombres[0],y:o.nombre}):tf("cs_s_van",{n:l.length,y:o.nombre}),cambia(nada,l.concat(contesta([o.preg||directo(l[0])]))));
      },
      ninguna:function(f){ avisa(tf("cs_s_ning",{x:f.name}),cambia(nada,contesta([f.id]))); },
      nombre:function(it){
        askText({title:t("cs_llama"),mode:"text",value:it.nombre,ok:t("save"),chips:CONOCIDAS.slice(0,DE_ENTRADA).map(function(n){ return {v:n,label:n}; })}).then(function(raw){
          var n=nombreDe(raw), es=igualQue(it.dentro), l=state.subsDentro||[]; if(raw==null||!n||n===it.nombre) return;
          // Con el mismo id, para que siga dentro de ella lo que ya lo estaba. «Son distintas» se dijo del nombre de antes.
          avisa(tf("cs_s_nom",{x:n}),cambia(nada,l.filter(function(d){ return es(d,l); }).map(function(d){ var x=Object.assign({},d,{nombre:n}); delete x.distinta; return x; })));
        });
      }
    };
    // Dos toques seguidos no deciden dos veces: la hoja tarda en irse y el botón sigue debajo del dedo.
    var pulsada=function(){ var a=Date.now(); if(a-hecho.current<500) return true; hecho.current=a; return false; };
    var abre=function(it){
      var q=[0,1,2,3,4,5,6,7,8,9,10,11,12].reduce(function(r,i){ return r||m.mes(m.hoy.ym+i).cobros.find(function(c){ return c.key===it.key&&!c.suelto; })||null; },null);
      setFicha({modo:"ficha",it:it,q:q,imp:it.fijo?q&&q.imp!=null?q.imp:Number(it.fijo.amount)||null:it.serie?it.serie.ultimo:null,abre:!!(it.dentro&&!it.va),donde:m.donde(it)});
    };
    // Apuntar una o varias: las de un recibo por el que se pregunta (`f`) o, con el botón, las que sean y luego dónde van.
    var apunta=function(f){ setFicha({modo:"nueva",recibo:f||null,sel:[],propias:[],mas:false,donde:donde}); };
    var enFicha=function(fn){ setFicha(function(f){ return f&&Object.assign({},f,fn(f)); }); };
    var elige=function(n,solo){ enFicha(function(f){ var hay=f.sel.indexOf(n)>=0; return {sel:hay?solo?f.sel:f.sel.filter(function(x){ return x!==n; }):f.sel.concat(n)}; }); };

    var hoja=h(Hoja,{f:ficha,m:m,acciones:acciones,pulsada:pulsada,estrecho:estrecho,onClose:function(){ setFicha(null); },elige:elige,
      abreDonde:function(){ enFicha(function(){ return {abre:true}; }); }, masNombres:function(){ enFicha(function(){ return {mas:true}; }); },
      escribe:function(){ askText({title:t("cs_llama"),mode:"text",ok:t("ask_ok")}).then(function(raw){
        var n=nombreDe(raw); if(!n) return;
        enFicha(function(f){ return CONOCIDAS.concat(f.propias).indexOf(n)>=0?{}:{propias:f.propias.concat(n)}; }); elige(n,true);
      }); }});
    var preguntas=m.preguntas.map(function(f){ return h(Pregunta,{key:"p:"+f.id,f:f,abre:function(){ apunta(f); }}); });
    var nueva=donde.length>0&&h("button",{type:"button",className:"cs-nueva",onClick:function(){ apunta(null); }},cruz(2.6),t("cs_anade"));
    var aviso=snack&&ReactDOM.createPortal(h("div",{className:"cs-snack",role:"status","data-testid":"sub-aviso"},h("span",null,snack.txt),
      h("button",{type:"button",onClick:function(){ setSnack(null); snack.deshacer(); }},t("f_undo"))),document.body);
    var ref=function(k){ return function(e){ R[k]=e; }; };
    var refs=React.useMemo(function(){ return ["cal","quieta","anillas","hueco","ardilla","aro","lista"].reduce(function(a,k){ a[k]=ref(k); return a; },{}); },[]);
    if(vacia) return h("div",{className:"cs",ref:raiz},h("div",{className:"cs-vacio"},h("div",{"aria-hidden":true},h("svg",{width:34,height:34,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:3,strokeLinecap:"round",strokeLinejoin:"round"},h("path",{d:"M5 13l4.5 4.5L19 7"}))),t("cs_vacia")),
      preguntas,nueva&&h("div",{className:"cs-solo"},nueva),hoja,aviso);

    var k=vista.k, mes=m.mes(k), porDia={}, W=Math.min(ancho,520);
    mes.cobros.forEach(function(q){ if(q.dia) (porDia[q.dia]=porDia[q.dia]||[]).push(q); });
    var l=mes.cobros, titulo=alta(mesNom(k));
    if(vista.dia!=null&&porDia[vista.dia]){ l=porDia[vista.dia]; titulo=alta(fecha(k,vista.dia,{weekday:"long",day:"numeric",month:"long"})); }
    else if(k===m.hoy.ym&&l.length){ var pte=l.filter(function(q){ return !q.pag; }); titulo=t(pte.length?"cs_proximas":"cs_pagadas");
      // El cobro que no paga su recibo va con él: sin verlo no se entiende que siga pendiente.
      if(pte.length) l=l.filter(function(q){ return !q.pag||q.suelto&&pte.some(function(o){ return o.key===q.key; }); }); }
    var urge=function(q){ return !q.pag&&pide(q.item)||q.sinRecibo?1:0; };
    l=l.slice().sort(function(a,b){ return urge(b)-urge(a)||(a.dia||99)-(b.dia||99); });
    return h("div",{className:"cs"+(estrecho?" cs-estrecho":""),ref:raiz},
      h("section",{className:"cs-cal",ref:refs.cal,"data-cal":true,"data-noswipe":"1","data-testid":"sub-cal","aria-label":t("cs_aria"),onClick:function(e){
          var a=api.current; if(!a||a.comido(e)) return; var b=e.target.closest("button");
          if(b&&b.dataset.f){ if(!b.disabled) a.paso(+b.dataset.f); return; }
          if(a.volando()) return;
          var d=b&&b.dataset.d&&+b.dataset.d!==dia?+b.dataset.d:null; if(d==null&&dia==null) return; a.elige(d); marca(d);
        }},
        // Con la letra Enorme el calendario mide menos de 320 y la ardilla pisaba la «i»: encoge con él.
        h("div",{className:"cs-ardilla",ref:refs.ardilla,"aria-hidden":true,style:{zoom:Math.max(.6,Math.min(1,(W-150)/170))}},h(Ardilla)),
        h("div",{className:"cs-escena"},h("div",{className:"cs-taco"}),h("div",{className:"cs-taco"}),h("canvas",{className:"cs-quieta",ref:refs.quieta}),h("canvas",{className:"cs-anillas",ref:refs.anillas})),
        h("div",{ref:refs.hueco}),h("div",{className:"cs-aro",ref:refs.aro}),
        h("div",{className:"cs-toques"},
          [[-1,t("cs_mes_ant"),W-92,k>min],[1,t("cs_mes_sig"),W-50,k<max]].map(function(f){ return h("button",{key:"f"+f[0],type:"button",className:"cs-flecha","data-f":f[0],"aria-label":f[1],disabled:!f[3],style:{left:f[2],top:18.5,width:44,height:44}}); }),
          // Solo se tocan los días que tienen algo que enseñar.
          W>0&&api.current?Object.keys(porDia).map(function(d){
            var c=api.current.centro(k,+d);
            return h("button",{key:k+"-"+d,type:"button","data-d":d,"aria-pressed":dia===+d,style:{left:c.x-c.w/2,top:c.y-c.h/2,width:c.w,height:c.h},
              "aria-label":fecha(k,+d,{day:"numeric",month:"long"})+": "+porDia[d].map(function(q){ return q.nombre+(q.dentro?", "+tf("cs_vacon",{x:q.con}):" "+euros(q.imp)+(q.suelto?", "+t("cs_aparte"):q.pag?", "+t("cs_pagada"):q.dos?", "+t("cs_dos"):pide(q.item)?", "+t("cs_revisar"):"")); }).join("; ")});
          }):null)),
      h("section",{className:"cs-lista",ref:refs.lista,"data-testid":"sub-lista"},h("div",{className:"cs-tit"},h("h2",null,titulo),nueva),
        // Se pregunta en el mes de hoy; mirando otro mes o un día, no.
        k===m.hoy.ym&&vista.dia==null&&preguntas,
        l.map(function(q,i){ return h(Fila,{key:q.key+"-"+(q.dia||0)+"-"+i,q:q,ym:k,hoy:m.hoy,abre:abre}); })),
      hoja,aviso);
  }
  window.calSubsModelo=csModelo;
  // «Es una suscripción» en la ficha de un recibo: a la luz o al seguro no se les ofrece, salvo que se marcaran a mano como recibo.
  // Qué es un recibo: la respuesta nueva sustituye a las de antes, y devuelve cómo dejarlas como estaban.
  function calSubsMarca(set,id,tipo){
    var viejas=[], n={id:uid(),fijo:id,tipo:tipo,en:Date.now()}, es=function(d){ return !!d.tipo&&d.fijo===id; };
    set(function(s){ var l=s.subsDentro||[]; viejas=l.filter(es); return Object.assign({},s,{subsDentro:l.filter(function(d){ return !es(d); }).concat([n])}); });
    return function(){ set(function(s){ return Object.assign({},s,{subsDentro:(s.subsDentro||[]).filter(function(d){ return d.id!==n.id; }).concat(viejas)}); }); };
  }
  window.calSubsMarca=calSubsMarca;
  window.calSubsPuede=function(s,f){ var d=csUltima(s,function(d){ return d.tipo&&d.fijo===f.id; }); return csTipoFijo(s,f)!=="sub"&&(!!d&&d.tipo==="recibo"||csTipo(f.name,f.category==="recibos"?"":f.category)!=="recibo"); };
  /* Gastos se repinta entero al cambiar de pestaña, también al ir de Inicio a Plan, y este calendario iba detrás sin verse: 31 ms
     de fechas dentro del toque (traza con la CPU x6, 23/12/2026). Solo se repinta si cambia algo que lee. `showToast` nace nueva
     en cada pintado de App y hace siempre lo mismo; el tema lo mira la ardilla en <html>, por eso va aparte. */
  var Quieto=React.memo(Calendario,function(a,b){ return ["m","state","set","activa","l10n","tema"].every(function(k){ return a[k]===b[k]; }); });
  window.CalendarioSubs=function CalendarioSubs(p){ return h(Quieto,Object.assign({},p,{tema:document.documentElement.dataset.theme})); };
})();
