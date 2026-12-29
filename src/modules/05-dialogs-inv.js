/* ============================================================
   DIÁLOGOS DE LA APP (askText / askConfirm)
   ============================================================
   window.prompt/confirm pintan el cuadro NATIVO del sistema: gris, con la tipografía de
   Android y botones «CANCEL/OK» en inglés aunque la app esté en español. Cantaba tanto que
   la primera petición de fuera del círculo técnico fue justo esa (2026-07-15).
   askText → Promise<string|null> (null = canceló) · askConfirm → Promise<bool>.
   Son PROMESAS: el prompt nativo era síncrono, así que al portar un sitio hay que mover lo
   de después dentro del .then() (ojo con los early-return del patrón viejo).
   Sin host montado ya NO caen al diálogo nativo (auditoría 14/11/2026: era el último camino a
   «CANCEL/OK»): cuentan como «cancelar». La pantalla del candado, que era el caso, monta su
   propio `AskHost` (ver el `if(locked)` de App). */
var askEmit=null;
function askDialog(o){
  return new Promise(function(resolve){
    if(!askEmit){ try{ console.warn("askDialog sin AskHost"); }catch(e){} resolve(o.input?null:false); return; }
    askEmit(Object.assign({},o,{resolve:resolve}));
  });
}
function askText(o){ return askDialog(Object.assign({input:true},o)); }
// Un importe en euros: null = canceló, NaN = vacío. Lo que no se lee bien no se adivina: se dice y se vuelve a pedir.
function askImporte(o){
  return askText(o).then(function(raw){
    if(raw==null) return null;
    if(importeMalEscrito(raw)) return askImporte(Object.assign({},o,{value:raw,sub:"⚠ "+t("g_invalid")}));
    const n=importeLeido(raw); return n==null?NaN:n;
  });
}
function askConfirm(o){ return askDialog(Object.assign({input:false},o)); }
/* ACCESO A NOTIFICACIONES CON AVISO DESTACADO (col.1 #8, política de Play de datos sensibles).
   Antes de mandar a Ajustes de Android se dice qué lee, para qué y qué sale del móvil, y se pide un
   «Aceptar» explícito. Sin él NO se abre el ajuste. El consentimiento es del móvil (el permiso
   también lo es): se guarda en `mc_notis_consent`. `deps` solo para los tests. */
var NOTIS_CONSENT_KEY="mc_notis_consent";
function notisConsentido(store){
  try{ var v=JSON.parse((store||localStorage).getItem(NOTIS_CONSENT_KEY)||"null"); return !!(v&&v.ok===true); }catch(e){ return false; }
}
function pedirAccesoNotis(nat, deps){
  deps=deps||{};
  var store=deps.store||localStorage, ask=deps.ask||askConfirm;
  if(!nat||!nat.openNotifAccess) return Promise.resolve(false);
  var abrir=function(){
    try{ return Promise.resolve(nat.openNotifAccess()).then(function(){ return true; },function(){ return true; }); }
    catch(e){ return Promise.resolve(true); }
  };
  if(notisConsentido(store)) return abrir();
  return Promise.resolve(ask({title:t("nc_title"),
      points:[[t("nc_reads_h"),t("nc_reads")],[t("nc_why_h"),t("nc_why")],[t("nc_out_h"),t("nc_out")]],
      sub:null,ok:t("nc_ok"),cancel:t("nc_no")})).then(function(ok){
    if(ok!==true) return false;
    try{ store.setItem(NOTIS_CONSENT_KEY, JSON.stringify({ok:true,at:Date.now(),v:1})); }catch(e){}
    return abrir();
  });
}
/* ELEGIR ENTRE VARIAS, no solo sí/no (2026-09-10).
   Nace de una decisión suya: al quitar un banco, «que te pregunte» qué hacer con sus movimientos.
   Con `askConfirm` habría que inventarse cuál de las dos cosas es «aceptar», y eso es adivinar con
   su dinero — que es justo lo que no queremos.
   `options`: [{v, label, sub}]. Resuelve con el `v` elegido, o `null` si cancela.
   Sin `AskHost` montado, como `askDialog`: cancelar. */
function askChoice(o){
  const opts=(o&&o.options)||[];
  return new Promise(function(resolve){
    if(!askEmit){ resolve(null); return; }
    askEmit(Object.assign({},o,{input:false,options:opts,resolve:resolve}));
  });
}
function AskHost(){
  const [cur,setCur]=useState(null);
  const [val,setVal]=useState("");
  const sheetRef=useRef(null);
  const returnFocusRef=useRef(null);
  useEffect(function(){
    askEmit=function(o){ setVal(o.value!=null?String(o.value):""); setCur(o); };
    return function(){ askEmit=null; };
  },[]);
  /* Marca el documento mientras hay diálogo: el CSS apaga el halo de `.v4-cta` debajo
     (si no, Guardar se lee a través del velo al borrar un gasto — 12/9).
     useLayoutEffect, no useEffect: con el efecto normal el primer frame pinta el
     ask encima CON el halo mint todavía encendido, y él lo veía «muy rápido pero
     se nota» (3er rechazo 13/9). Layout corre antes del paint. */
  useLayoutEffect(function(){
    var root=document.documentElement;
    if(cur) root.classList.add("ask-open");
    else root.classList.remove("ask-open");
    return function(){ root.classList.remove("ask-open"); };
  },[cur]);
  // Una acción terminal no puede recargar antes del back que limpia ESTE Ask:
  // esa navegación cancela el reload. Cancelar y los demás Ask resuelven como siempre.
  const done=function(r){
    const f=cur.resolve; setCur(null); setVal("");
    if(cur.terminal&&r===true){
      mcSandboxTransition(true);
      _mcBackDrop(back.current,function(consumed){
        if(!consumed) mcSandboxTransition(false);
        f(consumed);
      });
    }
    else f(r);
  };
  const ok=function(){ done(cur.input?String(val):true); };
  // Con opciones, cancelar es `null` («no he elegido»), no `false` («he dicho que no»): con tres
  // caminos posibles, un `false` se confundiría con haber elegido el primero.
  const cancel=function(){ done((cur.input||(cur.options||[]).length>0)?null:false); };
  const cancelRef=useRef(null); cancelRef.current=cancel;
  // Al encadenar diálogos la entrada cambia, pero la closure de apertura conserva esta ref:
  // Atrás debe resolver el Ask actual, no volver a cancelar el primero de la cadena.
  const back=useBackClose(!!cur,function(){ if(cancelRef.current) cancelRef.current(); },cur);
  useEffect(function(){
    if(!cur) return undefined;
    // El callback predictivo vive fuera de React y tiene prioridad sobre AndroidX mientras una
    // pantalla hija está abierta. Esta puerta le permite cerrar primero el Ask que la cubre.
    const close=function(){ cancel(); };
    window.__mcCloseTopAsk=close;
    return function(){ if(window.__mcCloseTopAsk===close) delete window.__mcCloseTopAsk; };
  },[cur]);
  useEffect(function(){
    if(!cur) return undefined;
    returnFocusRef.current=document.activeElement;
    const id=requestAnimationFrame(function(){
      const root=sheetRef.current;
      if(!root) return;
      const first=root.querySelector('input:not([disabled]),button:not([disabled]),select:not([disabled]),textarea:not([disabled]),[href],[tabindex]:not([tabindex="-1"])');
      if(first) first.focus(); else root.focus();
    });
    const keydown=function(e){
      const root=sheetRef.current;
      if(!root) return;
      if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); cancel(); return; }
      if(e.key!=="Tab") return;
      if(!mcTabTrap(e,root)){ e.preventDefault(); root.focus(); }
    };
    document.addEventListener("keydown",keydown);
    return function(){
      cancelAnimationFrame(id);
      document.removeEventListener("keydown",keydown);
      const back=returnFocusRef.current;
      requestAnimationFrame(function(){
        if(back&&back.isConnected){ back.focus(); return; }
        // Al confirmar un borrado, el botón que abrió Ask puede desaparecer en el mismo render.
        // En ese caso dejamos el foco en el título de la pantalla que sigue abierta, no en body.
        const fallback=document.querySelector("[data-inv-screen] h1")||document.querySelector(".settings-push.open h1")||document.querySelector(".botnav-fab");
        if(fallback) fallback.focus();
      });
    };
  },[cur]);
  /* En iPhone y en Chrome sin APK el teclado va ENCIMA de la página: no encoge la ventana, solo
     `visualViewport`, y «Cancelar» y «Aceptar» quedaban detrás (22/12/2026). El hueco va como relleno del
     velo, que sigue tapando la pantalla entera. En la APK encoge la ventana y el hueco es 0. */
  useLayoutEffect(function(){
    const vv=window.visualViewport, sheet=sheetRef.current, velo=sheet&&sheet.parentElement;
    if(!cur||!cur.input||!vv||!velo) return undefined;
    let puesto=0;
    const quita=function(){
      velo.removeAttribute("data-kb"); velo.style.removeProperty("--ask-kb"); velo.style.removeProperty("--ask-vt");
    };
    const sync=function(){
      const tapa=Math.round(window.innerHeight-(vv.height+vv.offsetTop));
      // Menos de 80 px son barras del navegador; con la página ampliada con los dedos no se sabe qué tapa.
      const kb=tapa>80&&Math.abs(vv.scale-1)<.05?tapa:0;
      if(kb){
        velo.style.setProperty("--ask-kb",kb+"px"); velo.style.setProperty("--ask-vt",Math.max(0,Math.round(vv.offsetTop))+"px");
        velo.setAttribute("data-kb",vv.height<=520?"bajo":"1");
      } else quita();
      /* Safari avisa una sola vez y la hoja saltaba 300 px: ese salto se anima. Si el aviso llega por
         pasos, cada paso ya es pequeño y otra transición encima rebota (como en la ayuda). */
      const salto=kb-puesto; puesto=kb;
      if(Math.abs(salto)>120&&sheet.animate&&!mcReduced())
        sheet.animate([{transform:"translateY(calc("+salto+"px / var(--zoom,1)))"},{transform:"none"}],{duration:240,easing:"cubic-bezier(.22,.61,.36,1)"});
    };
    sync();
    vv.addEventListener("resize",sync); vv.addEventListener("scroll",sync); window.addEventListener("resize",sync);
    return function(){
      vv.removeEventListener("resize",sync); vv.removeEventListener("scroll",sync); window.removeEventListener("resize",sync);
      quita();
    };
  },[cur]);
  if(!cur) return React.createElement(HelpHost,null);
  return React.createElement(React.Fragment,null,
    React.createElement(HelpHost,null),
    ReactDOM.createPortal(
    React.createElement("div",{className:"askback"+(cur.compact?" ask-compact":"")+(cur.img?" ask-preview":""),onClick:cancel},
      React.createElement("div",{className:"tabsheet",ref:sheetRef,role:"dialog","aria-modal":"true",
        "aria-labelledby":cur.img?null:"ask-dialog-title","aria-label":cur.img?cur.title:null,tabIndex:-1,onClick:function(e){ e.stopPropagation(); }},
        // Con vista previa el título solo repetía el de la imagen y le quitaba altura (Enorme a
        // 360, filtro de diseño 19/11): queda para el lector de pantalla, no se pinta.
        !cur.img && React.createElement("div",{className:"ts-title",id:"ask-dialog-title"},cur.title),
        cur.sub && React.createElement("div",{className:"ts-hint"},cur.sub),
        // `points`: aviso destacado en filas cortas (consentimiento de notificaciones, col.1 #8).
        cur.points && React.createElement("ul",{className:"ask-points"}, cur.points.map(function(p,i){
          return React.createElement("li",{key:i},React.createElement("b",null,p[0]),React.createElement("span",null,p[1])); })),
        // `img`: vista previa de lo que se va a guardar (informe del mes, 19/11/2026).
        cur.img && React.createElement("img",{className:"ask-img",src:cur.img,alt:cur.title||"",draggable:false}),
        // `live(valor)`: una línea que depende de lo tecleado (p. ej. cuotas que quita amortizar).
        // null = no se pinta: el diálogo no enseña nada que aún no se sabe. Su hueco sí se guarda: si
        // apareciera con la primera cifra, el campo bajaba un renglón bajo el dedo (filtro de diseño 242).
        // A la derecha, encima de la cifra que acompaña.
        cur.input && cur.live && (function(){ const x=cur.live(val); return React.createElement("div",{className:"ts-hint ask-live","data-ask-live":x?"1":undefined},x||""); })(),
        cur.input && React.createElement("input",{className:"af-in num ask-in"+(cur.compact?" ask-in-compact":""),autoFocus:true,
          type:cur.secret?"password":"text",
          inputMode:cur.secret?"text":(cur.mode||"decimal"), placeholder:cur.ph||"", value:val,
          onChange:function(e){ setVal(e.target.value); },
          onKeyDown:function(e){ if(e.key==="Enter") ok(); }}),
        cur.input && (cur.chips||[]).length>0 && React.createElement("div",{className:"ask-chips"},
          cur.chips.map(function(c){ return React.createElement("button",{key:String(c.v),className:"chip",
            onClick:function(){ setVal(String(c.v)); }}, c.label); })),
        /* Varias opciones, una debajo de otra y cada una con su explicación. En fila no caben:
           lo que hay que leer aquí no es la etiqueta, es la consecuencia. */
        (cur.options||[]).length>0 && React.createElement("div",{className:"ask-opts"},
          cur.options.map(function(op){
            return React.createElement("button",{key:String(op.v),type:"button",className:"ask-opt",
              onClick:function(){ done(op.v); }},
              React.createElement("span",{className:"ask-opt-t"}, op.label),
              op.sub && React.createElement("span",{className:"ask-opt-s"}, op.sub));
          })),
        React.createElement("div",{className:"ask-btns"},
          React.createElement("button",{className:"btn btn-ghost",onClick:cancel}, cur.cancel||t("fj_cancel")),
          // `alt`: una segunda acción que no es cancelar (Compartir junto a Guardar). Resuelve "alt".
          cur.alt && React.createElement("button",{className:"btn btn-ghost",onClick:function(){ done("alt"); }}, cur.alt),
          // Con opciones, el botón de aceptar sobra: elegir una YA es aceptar.
          (cur.options||[]).length===0 && React.createElement("button",{className:"btn btn-primary",style:cur.danger?{background:"linear-gradient(160deg,#E2705F,#C4553F)",color:"#fff"}:null,
            onClick:ok}, cur.ok||t("ask_ok")))
      )
    ), document.body));
}

/* ============================================================
   TAB: INVERSIONES
   ============================================================ */
/* CANDIDATAS DE UN BRÓKER QUE SE SINCRONIZA SOLO (revisión de dinero 19/11, D7). `brokerSuggest`
   busca por ISIN o ticker en TODA la cartera, y el sync de TR/MyInvestor lo usa sin vista previa
   cada 30 min: con VWCE en IBKR (por conexión) y en TR, el de TR le ponía sus 4 participaciones a
   la de IBKR, IBKR se las devolvía a las 12 h, y mientras tanto el patrimonio contaba TR dos veces.
   Fuera lo que ya lleva otra sincronización: lo que puso una conexión (`src:"api:…"`) y lo de los
   otros brókers que se sincronizan solos. Lo demás (manual, de fichero, de cualquier `ent`) sigue
   siendo candidato, como hasta hoy: hay carteras con posiciones de TR que se crearon a mano con
   otro `ent` y que, con un filtro por `ent` estricto, dejarían de actualizarse sin aviso. */
// D8 (tercera revisión): fuera también lo importado por fichero de OTRO bróker (`csv:degiro` con el
// mismo ISIN que TR), y las del propio bróker primero, para que la suya gane a una manual que case.
function brkSyncCandidates(investments, ent){
  const out=(investments||[]).filter(function(i){
    const src=String(i.src||"");
    if(src.indexOf("api:")===0) return false;
    if(src.indexOf("csv:")===0 && src!=="csv:"+ent) return false;
    return i.ent===ent || !BRK_OWN_SYNC[i.ent];
  });
  return out.filter(function(i){ return i.ent===ent; }).concat(out.filter(function(i){ return i.ent!==ent; }));
}
// sugerencia de mapeo ISIN→posición (la usa la sincro TR): primero por ISIN guardado, luego por palabras del nombre
function brokerSuggest(pos, investments){
  const byIsin=investments.find(function(i){ return i.isin && i.isin===pos.isin; });
  if(byIsin) return byIsin.id;
  // ticker exacto (Revolut solo da ticker: «NVDA» no casa por nombre con «NVIDIA» y sin esto
  // el importador proponía crear duplicados de posiciones que ya existían — feedback 2026-07-13)
  const tk=String(pos.ticker||pos.isin||"").toUpperCase();
  if(tk){ const ms=investments.filter(function(i){ return i.ticker && String(i.ticker).toUpperCase()===tk; });
    // con ticker repetido (duplicados históricos del import), manda la posición VIVA (value>0)
    const byTicker=ms.find(function(i){ return i.value>0; })||ms[0]; if(byTicker) return byTicker.id; }
  const words=String(pos.name||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").split(/[^a-z0-9&]+/).filter(function(w){ return w.length>=4; });
  let best=null, bestScore=0;
  investments.forEach(function(i){
    const nm=String(i.name||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
    const score=words.reduce(function(a,w){ return a+(nm.indexOf(w)>=0?1:0); },0);
    if(score>bestScore){ bestScore=score; best=i.id; }
  });
  return best;
}

// Normaliza un número con separadores ambiguos a "decimal = punto". Cubre los DOS formatos
// que Revolut mezcla según el idioma de la cuenta (feedback 2026-07-13: una cuenta ES exporta
// "88,94 €" y el parser viejo lo leía como 8894 → posiciones con costes disparatados):
//   US "1,108.22" · EU "1.108,22" · solo coma "88,94" (decimal) / "1,108" (miles) · solo punto.
function revoNum(s){
  if(s.indexOf('.')>=0 && s.indexOf(',')>=0){
    if(s.lastIndexOf(',')>s.lastIndexOf('.')) s=s.replace(/\./g,"").replace(/,/g,".");  // EU: punto=miles, coma=decimal
    else s=s.replace(/,/g,"");                                                          // US: coma=miles
  } else if(s.indexOf(',')>=0){
    const parts=s.split(',');
    if(parts.length===2 && parts[1].length!==3) s=parts[0]+"."+parts[1];   // "88,94" / "0,76672417" → decimal
    else s=s.replace(/,/g,"");                                             // "1,108" / "1,234,567" → miles
  } else if(s.split('.').length>2){ s=s.replace(/\./g,""); }               // "1.234.567" → miles EU
  return s;
}
// "$1,108.22 " / "€88,94" / "($0.01)" / "-$30.93" / "$0" → número con signo (decimal = punto).
function revoAmt(s){
  s=String(s==null?"":s).trim(); if(!s) return null;
  let neg=false;
  if(/^\(.*\)$/.test(s)){ neg=true; s=s.slice(1,-1); }      // negativo estilo contable
  if(s.indexOf('-')>=0||s.indexOf('−')>=0) neg=true;    // guion ASCII o signo menos unicode
  s=revoNum(s.replace(/[^0-9.,]/g,""));                      // fuera símbolo, espacios, signo → decimal=punto
  if(s===""||s===".") return null;
  const n=parseFloat(s); if(!isFinite(n)) return null;
  return neg?-n:n;
}
/* ============================================================
   MOTOR COMÚN DE IMPORTACIÓN POR FICHERO (plan de brókers, fases 0 y 1 — 18/11/2026)
   ============================================================
   Revolut fue el primero y todo vivía dentro de su tarjeta. Para DEGIRO e Interactive Brokers
   (un amigo del dueño los usa) se saca el esqueleto común: cada bróker es una lista de PERFILES,
   uno por tipo de fichero, y el motor hace siempre lo mismo con ellos:
     1. primera pasada: los ficheros que solo AYUDAN (el extracto en € de los metales, las
        Transacciones de DEGIRO) dejan sus datos en una memoria que dura entre análisis, para que
        se puedan soltar en cualquier orden y de uno en uno;
     2. segunda pasada: el primer perfil que entiende el fichero saca posiciones;
     3. la misma clave en dos ficheros: manda el último.
   Revolut se queda EXACTAMENTE como estaba (sus tests son la red): sus tres perfiles llaman a
   las mismas funciones y en el mismo orden que el `analyzeAll` de antes.
   Todo se procesa en el móvil y no se sube a ningún sitio (AGENTS §9). */
var BRK_ISIN=/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
function brkNum(s, dec){
  s=String(s==null?"":s).trim(); if(!s) return null;
  let neg=false;
  if(/^\(.*\)$/.test(s)){ neg=true; s=s.slice(1,-1); }
  if(s.indexOf("-")>=0||s.indexOf("−")>=0) neg=true;
  let d=s.replace(/[^0-9.,]/g,""); if(!/\d/.test(d)) return null;
  if(dec===",") d=d.replace(/\./g,"").replace(/,/g,".");
  else if(dec===".") d=d.replace(/,/g,"");
  else d=revoNum(d);
  const n=parseFloat(d); return isFinite(n)?(neg?-n:n):null;
}
function brkIsoDate(s){
  s=String(s||"").trim(); let m;
  if((m=/^(\d{4})-?(\d{2})-?(\d{2})/.exec(s))) return m[1]+"-"+m[2]+"-"+m[3];
  if((m=/^(\d{1,2})[\-\/.](\d{1,2})[\-\/.](\d{4})/.exec(s))) return m[3]+"-"+("0"+m[2]).slice(-2)+"-"+("0"+m[1]).slice(-2);
  return null;
}
/* Peniques (GBX/GBp, Londres): el BCE no tiene cambio para ellos y tomarlos por libras multiplica
   por 100. Con el «Valor en EUR» del fichero (y sin un coste nativo que se quedaría huérfano) la
   posición va en €; si no, se pasa a libras ÷100, que es exacto. */
function brkPence(po){
  if(po.cur!=="GBX" && po.cur!=="GBp") return po;
  if(po.valueEurHint!=null && (po.cost==null || po.costEur!=null))
    return Object.assign(po,{cur:"EUR", valueHint:po.valueEurHint, cost:po.costEur, price:null});
  const d=function(n){ return n==null?null:+(n/100).toFixed(4); };
  return Object.assign(po,{cur:"GBP", valueHint:d(po.valueHint), cost:po.cost==null?null:+(po.cost/100).toFixed(2), price:d(po.price)});
}
/* ---- Interactive Brokers: Flex Query (XML o CSV) y Activity Statement ----
   El XML se lee con una expresión regular y no con DOMParser: Flex lo trae todo en atributos de
   etiquetas de una línea, y así el MISMO parser corre en los tests de Node (que no tienen DOM) y
   valdrá tal cual para la fase 3, cuando el mismo XML llegue por la API. */
function brkXmlUnesc(s){ return String(s).replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&"); }
function brkXmlTags(text, name){
  const out=[]; const re=new RegExp("<"+name+"\\b([^>]*?)\\/?>","g"); let m;
  while((m=re.exec(text))){ const o={}; m[1].replace(/([A-Za-z_][\w.\-]*)\s*=\s*"([^"]*)"/g,function(_,k,v){ o[k.toLowerCase()]=brkXmlUnesc(v); return ""; }); out.push(o); }
  return out;
}
var IBKR_SKIP={ OPT:1, FOP:1, FUT:1, WAR:1, CFD:1, CASH:1, "EQUITY AND INDEX OPTIONS":1, FUTURES:1, FOREX:1, OPTIONS:1 };
/* Filas ya normalizadas (claves en minúscula, las de Flex) → posiciones. Con SUMMARY y LOT a la
   vez manda SUMMARY; si solo hay lotes, se suman. */
function ibkrPositions(rows, dec){
  const by={}; const accts={}; const warnings=[], present=[]; let deriv=0, shorts=0;
  rows.forEach(function(r){
    const cat=String(r.assetcategory||r.assetclass||"").toUpperCase();
    if(IBKR_SKIP[cat]){ deriv++; return; }
    const isin=String(r.isin||r.securityid||"").trim().toUpperCase();
    const sym=String(r.symbol||"").trim(); const exch=String(r.listingexchange||"").trim();
    const key=BRK_ISIN.test(isin)?isin:(sym+(exch?"@"+exch:""));
    if(!key) return;
    const lvl=String(r.levelofdetail||"SUMMARY").toUpperCase();
    /* POR CUENTA (revisión de dinero 18/11): un Flex de varias cuentas (individual + conjunta, IRA…)
       trae una fila SUMMARY por cuenta y por valor. Quedarse con la última dejaba VWCE 20+5 en 5 y
       el patrimonio 2.402 € más bajo sin aviso. Cada cuenta manda su SUMMARY (o sus lotes) y se suman. */
    const acct=String(r.accountid||r.clientaccountid||r.account||"").trim();
    if(acct) accts[acct]=1;
    const g=by[key]||(by[key]={});
    const a=g[acct]||(g[acct]={sum:null,lots:[]});
    if(lvl==="LOT") a.lots.push(r); else a.sum=r;
  });
  const positions=[];
  const nAcct=Object.keys(accts).length;
  if(nAcct>1) warnings.push({k:"accounts",n:nAcct});
  Object.keys(by).forEach(function(key){
    const g=by[key]; const rs=[];
    Object.keys(g).forEach(function(k){ const a=g[k]; Array.prototype.push.apply(rs, a.sum?[a.sum]:a.lots); });
    const r0=rs[0];
    /* Lo que el fichero TRAE pero no se importa (dos monedas, cantidad ilegible) sigue
       presente: si no, `brkGoneOf` lo marcaba «ya no está» y salía del patrimonio algo que se
       tiene (segunda revisión de dinero 18/11: VWCE en € y en $, −2.402 € sin motivo). */
    const sigue=function(){ present.push(key); if(r0.symbol) present.push(String(r0.symbol).trim()); };
    // El mismo valor en dos monedas no se suma: se avisa y no entra.
    const curs={}; rs.forEach(function(r){ curs[String(r.currency||r.currencyprimary||"").trim().toUpperCase()]=1; });
    if(Object.keys(curs).length>1){ warnings.push({k:"mixcur",name:String(r0.description||r0.symbol||key).trim()}); sigue(); return; }
    const num=function(r,k){ return brkNum(r[k],dec); };
    const tot=function(k){ let s=0,ok=true; rs.forEach(function(r){ const v=num(r,k); if(v==null) ok=false; else s+=v; }); return ok?s:null; };
    const q=tot("position")!=null?tot("position"):tot("quantity");
    if(q==null){ sigue(); return; }
    // Corta: no se importa y la larga de antes ya no está (si quedara presente, seguiría sumando).
    if(q<0){ shorts++; return; }
    if(!(q>0)) return;
    const cur=String(r0.currency||r0.currencyprimary||"").trim().toUpperCase()||null;
    const val=tot("positionvalue"), costN=tot("costbasismoney"), mark=num(r0,"markprice");
    const isin=BRK_ISIN.test(String(r0.isin||r0.securityid||"").toUpperCase())?String(r0.isin||r0.securityid).toUpperCase():null;
    /* Coste en € anclado SOLO si la posición ya es en euros. `fxRateToBase` es el cambio del DÍA
       DEL INFORME, no el de cuando compraste: anclarlo congelaría un coste que no pagaste. Sin
       ancla, la app convierte el coste nativo al cambio de hoy, como con cualquier valor en $. */
    const po={ key:key, isin:isin, sym:String(r0.symbol||"").trim()||null, exch:String(r0.listingexchange||"").trim()||null,
      name:String(r0.description||r0.symbol||key).trim(), shares:+q.toFixed(8), cur:cur||"EUR",
      valueHint:val, price:mark, cost:costN==null?null:+Math.abs(costN).toFixed(2), costEur:null,
      costWhy:costN==null?"no_cost":(cur==="EUR"?null:"fx_today"), buys:0, sells:0 };
    if(cur==="EUR" && po.cost!=null) po.costEur=po.cost;
    if(!cur) warnings.push({k:"nocur",name:po.name});
    // Dos vías: cantidad × precio de marca (× multiplicador) contra el valor que trae el fichero.
    const mult=num(r0,"multiplier")||num(r0,"mult")||1;
    if(mark!=null && val!=null && Math.abs(q*mark*mult-val)>Math.max(0.05,Math.abs(val)*0.005)) warnings.push({k:"check",name:po.name});
    positions.push(brkPence(po));
  });
  if(deriv) warnings.push({k:"deriv",n:deriv});
  if(shorts) warnings.push({k:"short",n:shorts});
  return { positions:positions, warnings:warnings, present:present };
}
function ibkrCash(rows, dec){
  const out=[];
  rows.forEach(function(r){ const c=String(r.currency||r.currencyprimary||"").toUpperCase(); const v=brkNum(r.endingcash,dec);
    if(c && c.indexOf("BASE")<0 && v!=null && Math.abs(v)>0.004) out.push({cur:c,amt:v}); });
  return out;
}
function ibkrParseFlexXml(text){
  text=String(text||"");
  if(text.indexOf("<FlexQueryResponse")<0 && text.indexOf("<FlexStatement")<0) return null;
  const pos=ibkrPositions(brkXmlTags(text,"OpenPosition"),".");
  const cash=ibkrCash(brkXmlTags(text,"CashReportCurrency"),".");
  const st=brkXmlTags(text,"FlexStatement")[0]||{};
  const to=brkIsoDate(st.todate||((brkXmlTags(text,"OpenPosition")[0]||{}).reportdate)||"");
  if(!pos.positions.length && !cash.length) return null;
  return { positions:pos.positions, cash:cash, warnings:pos.warnings, present:pos.present, skipped:0, dividends:0, fees:0, from:brkIsoDate(st.fromdate||""), to:to, snapshot:true };
}
/* Posiciones del bróker que el fichero ya NO trae (vendidas). No se borran solas: se marcan con
   la fecha, y borrarla es cosa del usuario desde Editar. Sin esto vuelven los «cadáveres» y las
   resurrecciones de las sagas de Revolut y Trade Republic. Solo con un fichero de cartera
   COMPLETA (snapshot): con unas transacciones sueltas no se puede saber qué ya no está. */
function brkGoneOf(investments, ent, positions, map, present){
  const keys={};
  (present||[]).forEach(function(x){ x=String(x||"").toUpperCase(); if(!x) return; if(BRK_ISIN.test(x)) keys[x]=1; else keys["s:"+x.split("@")[0]]=1; });
  positions.forEach(function(p){ if(p.isin) keys[p.isin]=1; if(p.sym) keys["s:"+String(p.sym).toUpperCase()]=1; if(map[p.key]) keys["#"+map[p.key]]=1; });
  // También por el símbolo del fichero: una posición sin ISIN que SIGUE en el fichero (aunque se
  // deje en «no tocar») no está vendida, y marcarla la sacaría del patrimonio.
  const sym=function(i){ const x=String(i.fileSym||i.ticker||"").toUpperCase(); return x && keys["s:"+x]; };
  return (investments||[]).filter(function(i){ return i.ent===ent && !keys["#"+i.id] && !(i.isin && keys[i.isin]) && !sym(i) && (i.src==="csv:"+ent||i.src==="api:"+ent||i.isin); });
}
// Brókers con sincronización propia: sus posiciones no se ofrecen al importar un fichero de otro,
// porque cambiarlas de bróker haría que su sincronización las volviera a crear (contaría doble).
// Lo que ya re-ancla una conexión por API (IBKR, Kraken: `src:"api:…"`) tampoco: su sync la
// volvería a poner donde estaba.
var BRK_OWN_SYNC={ trade_republic:1, myinvestor:1 };
function brkTargetOk(i, ent){ return i.ent===ent || (!BRK_OWN_SYNC[i.ent] && String(i.src||"").indexOf("api:")!==0); }
/* Aplicar (DEGIRO, IBKR y los que vengan). Solo lo mapeado; lo que el fichero no trae se
   respeta. El precio en vivo NO se engancha: `prices` aún no sabe la moneda de cada cotización
   (un GBp tomado por GBP multiplica por 100), así que el símbolo del fichero se guarda aparte
   (`fileSym`) y el valor es el del fichero, con su fecha, hasta que eso esté. */
function brkApplyFile(s, ent, positions, map, goneMark, at, src){
  // `src`: de dónde viene el dato — "csv:<bróker>" por fichero, "api:<bróker>" por conexión.
  src=src||"csv:"+ent;
  const used={};
  let inv=(s.investments||[]).map(function(i){
    if(goneMark[i.id]) return Object.assign({},i,{fileGone:at});
    const po=brkTargetOk(i, ent) && positions.find(function(p){ return map[p.key]===i.id; });
    if(!po) return i;
    used[po.key]=1;
    const patch={ shares:po.shares, ent:ent, src:src };
    const sameCur=!i.cur||i.cur===po.cur;
    // Cambiar de moneda solo si el fichero trae también el coste: un coste viejo en € dentro de
    // una posición en $ haría mentir la ganancia.
    const curOk=sameCur || po.cost!=null || po.costEur!=null || !(Number(i.cost)>0);
    if(curOk){
      patch.cur=po.cur;
      if(po.valueHint!=null){ patch.value=+po.valueHint.toFixed(2); patch.fileAt=at; }
      if(po.cost!=null || po.costEur!=null){
        patch.cost=po.cost; patch.costEur=po.costEur;
        // Un `costEur` anclado (el € que de verdad se pagó) no se tira si el fichero trae lo mismo
        // que ya había —mismas participaciones y mismo coste nativo— pero sin ancla propia.
        if(po.costEur==null && typeof i.costEur==="number" && sameCur && i.shares===po.shares && Number(i.cost)===po.cost) patch.costEur=i.costEur;
      }
    }
    if(patch.value==null){ const pps=(i.shares>0 && i.value>0)?(i.value/i.shares):null; if(pps!=null) patch.value=+(pps*po.shares).toFixed(2); }
    if(!i.isin && po.isin) patch.isin=po.isin;
    if(po.sym){ patch.fileSym=po.sym; if(po.exch) patch.fileExch=po.exch; }
    const out=Object.assign({},i,patch);
    delete out.fileGone;
    if(out.costEur==null) delete out.costEur;
    return out;
  });
  const created=positions.filter(function(p){ return map[p.key]==="__new" && !used[p.key]; }).map(function(po){
    const o={ id:uid(), ent:ent, name:po.name, shares:po.shares, cur:po.cur||"EUR", src:src,
      value:po.valueHint!=null?+po.valueHint.toFixed(2):(po.cost!=null?po.cost:0), cost:po.cost };
    if(po.valueHint!=null) o.fileAt=at;
    if(po.costEur!=null) o.costEur=po.costEur;
    if(po.isin) o.isin=po.isin;
    if(po.sym){ o.fileSym=po.sym; if(po.exch) o.fileExch=po.exch; }
    return o;
  });
  if(created.length) inv=inv.concat(created);
  return Object.assign({},s,{investments:inv});
}

/* ---- Brókers por CONEXIÓN: IBKR (Flex Web Service) y Kraken (clave de solo lectura), 19/11 ----
   El dueño no quería ficheros: «que nadie tenga que entrar en la app del bróker». La credencial se
   guarda cifrada en el servidor (`broker-connect`) y `broker-sync` devuelve lo que hay; el dinero
   se decide AQUÍ con el mismo motor que los ficheros de la 243:
   · La PRIMERA lectura pasa por la vista previa: se elige a qué posición va cada cosa, «no tocar»
     de serie. Esas claves quedan como «conocidas» (`brokerApi[ent].known`).
   · Las siguientes re-anclan solas lo que ya casa (ISIN o símbolo, mismo bróker) y marcan lo que
     ya no está (solo lo que puso esta conexión). Una posición NUEVA no se crea sola: se propone
     (`pend`) y se revisa con la misma vista previa. Decisión del dueño, 19/11.
   · Solo con una lectura COMPLETA (`ok` y `snapshot`): una parcial no marca nada. */
var BRK_API=["ibkr","kraken","degiro"];
// IBKR da el cierre del último día hábil: más de dos veces al día no trae nada nuevo.
var BRK_API_THROTTLE={ ibkr:12*3600*1000, kraken:30*60*1000, degiro:30*60*1000 };
var BRK_API_CODES=["flex_1012","flex_1015","flex_1013","flex_1014","flex_1018","flex_1019","flex_1025","flex_temp","flex_no_positions","flex_bad",
  "kraken_perm","kraken_no_funds","kraken_ip","kraken_otp","kraken_key","kraken_nonce","kraken_rate","kraken_temp","kraken_bad",
  "no_key","rate","expired","not_linked","dg_totp","dg_inapp","dg_rejected","dg_captcha","dg_input","dg_net","datos_no_disponibles"];
/** Código cerrado del servidor → clave de texto. Lo desconocido, al genérico: nunca un texto del bróker. */
function brkApiErr(code){ return BRK_API_CODES.indexOf(code)>=0?"bx_e_"+code:"bx_e_error"; }
/* Respuesta de broker-connect/-sync → lo mismo que sale de un fichero. IBKR manda su XML tal cual
   y lo lee `ibkrParseFlexXml`; Kraken ya viene en posiciones, y aun así se revisa cada número:
   una cantidad o un valor que no sea un número positivo no entra (quedaría en 0 €). */
function brkApiSnapshot(res){
  if(!res||res.ok!==true||res.snapshot!==true) return null;
  if(res.broker==="ibkr"){
    const xml=String(res.flexXml||"");
    const p=ibkrParseFlexXml(xml);
    if(p) return p;
    /* Cuenta VACÍA (revisión de dinero 19/11): sin ninguna <OpenPosition> y sin efectivo, el parser
       del fichero devuelve null y se tomaba por un error, así que al venderlo TODO nada salía como
       «ya no está» y el valor viejo seguía sumando. El servidor ya ha comprobado que la sección
       existe: una lectura completa con cero posiciones es un dato, no un fallo. Si hay alguna
       posición que el parser no supo leer, sigue siendo error (no se marca nada). */
    if(xml.indexOf("<FlexQueryResponse")<0 || !/<OpenPositions[\s/>]/.test(xml) || /<OpenPosition\s/.test(xml)) return null;
    const st=brkXmlTags(xml,"FlexStatement")[0]||{};
    return { positions:[], present:[], cash:[], warnings:[], skipped:0, dividends:0, fees:0, from:null, to:brkIsoDate(st.todate||"")||null, snapshot:true };
  }
  if(res.broker==="degiro") return dgParsePortfolio(res.update, res.info, res.asOf);
  if(res.broker!=="kraken"||!Array.isArray(res.positions)) return null;
  const present=(Array.isArray(res.present)?res.present:[]).map(String);
  const positions=[];
  res.positions.forEach(function(p){
    if(!p||!p.key) return;
    const q=Number(p.shares), v=Number(p.valueHint);
    if(!(q>0)||!(v>0)||!isFinite(v)){ present.push(String(p.sym||p.key)); return; }
    positions.push({ key:String(p.key), isin:null, sym:String(p.sym||p.key), exch:null, name:String(p.name||p.key), shares:q,
      cur:p.cur==="USD"?"USD":"EUR", valueHint:v, price:Number(p.price)||null, cost:null, costEur:null, costWhy:"api_nocost", buys:0, sells:0 });
  });
  return { positions:positions, present:present, cash:Array.isArray(res.cash)?res.cash:[], warnings:Array.isArray(res.warnings)?res.warnings:[],
    skipped:0, dividends:0, fees:0, from:null, to:/^\d{4}-\d{2}-\d{2}$/.test(String(res.asOf||""))?res.asOf:null, snapshot:true };
}
/* ---- DEGIRO por login nativo (pieza 7, 01/12/2026) ----
   Sin API oficial: el móvil entra como su web (plugin `Degiro`, HTTP nativo: el fetch del WebView no
   puede por CORS), guarda el sessionId y lo mantiene vivo con un worker; si el usuario lo acepta,
   clave + semilla TOTP cifradas en el Keystore para volver a entrar solo. Aquí solo llega la cartera
   en bruto (`update` + `info` de DEGIRO) y se convierte en lo mismo que sale de un fichero, así la
   tarjeta, la vista previa y `brkApiAuto` son las de IBKR/Kraken. Nada pasa por el servidor. */
function dgBridge(){ try{ const p=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.Degiro; return p&&typeof p.sync==="function"?(typeof brkPuente==="function"?brkPuente("dg",p):p):null; }catch(e){ return null; } }
var DG_CODE={ totp:"dg_totp", inapp:"dg_inapp", rejected:"dg_rejected", captcha:"dg_captcha", waf:"rate", bad_input:"dg_input", expired:"expired", no_creds:"expired" };
function dgCode(o){ return DG_CODE[o]||"dg_net"; }
/** Estado del móvil → una fila como las de `broker_links`, para que `brkApiEstado` diga lo mismo:
 *  caducada = «datos del…», último intento fallido = «sin actualizar desde…», nunca «al día». */
function dgLink(st){
  if(!st||!st.connected) return null;
  const iso=function(ms){ return Number(ms)>0?new Date(Number(ms)).toISOString():null; };
  const dead=Number(st.deadAt)>0;
  return { broker:"degiro", status:dead?"expired":"active", last_sync:iso(st.syncAt), last_code:!dead&&st.code?dgCode(st.code):null, meta:{} };
}
function dgSyncRes(r){
  if(r&&r.outcome==="ok") return { ok:true, broker:"degiro", snapshot:true, update:r.update, info:r.info, asOf:isoLocal() };
  const why=r&&r.relogin&&r.relogin!=="ok"?r.relogin:(r&&r.outcome);
  return { ok:false, broker:"degiro", code:dgCode(why), authExpired:!!r&&r.outcome==="expired" };
}
function dgVals(row){ const o={}; (row&&Array.isArray(row.value)?row.value:[]).forEach(function(f){ if(f&&f.name) o[f.name]=f.value; }); return o; }
/* Cartera de DEGIRO (`/trading/secure/v5/update?portfolio=0` + `/product_search/.../products/info`).
   Cada fila trae id, tipo, participaciones y precio en la moneda del producto; nombre, ISIN y
   moneda vienen del `info`. Lo que no cuadre (sin moneda, cantidad o precio raros) queda «presente»:
   no se marca como vendido. Las cerradas vienen con 0 participaciones: esas sí se van. El efectivo
   (filas CASH) no entra todavía. */
function dgParsePortfolio(updateJson, infoJson, asOf){
  let up, info;
  try{ up=typeof updateJson==="string"?JSON.parse(updateJson):updateJson; info=typeof infoJson==="string"?JSON.parse(infoJson||"{}"):(infoJson||{}); }catch(e){ return null; }
  const rows=up&&up.portfolio&&up.portfolio.value;
  if(!Array.isArray(rows)) return null;
  const prods=(info&&info.data)||{}, positions=[], present=[];
  rows.forEach(function(row){
    const v=dgVals(row), id=String(row&&row.id!=null?row.id:(v.id||""));
    if(v.positionType!=="PRODUCT"||!/^\d{1,15}$/.test(id)) return;
    const q=Number(v.size);
    if(q===0) return;
    const p=prods[id]||{}, price=Number(v.price), be=Number(v.breakEvenPrice);
    const cur=/^[A-Z]{3}$/.test(String(p.currency||""))?p.currency:null;
    const sym=String(p.symbol||id);
    if(!(q>0)||!(price>0)||!isFinite(q*price)||!cur){ present.push(sym); return; }
    const cost=be>0&&isFinite(be)?+(be*q).toFixed(2):null;
    positions.push({ key:"dg:"+id, isin:/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(String(p.isin||""))?p.isin:null, sym:sym, exch:null,
      name:String(p.name||sym), shares:q, cur:cur, valueHint:+(q*price).toFixed(2), price:price,
      cost:cost, costEur:null, costWhy:cost==null?"api_nocost":null, buys:0, sells:0 });
  });
  return { positions:positions, present:present, cash:[], warnings:[], skipped:0, dividends:0, fees:0, from:null,
    to:/^\d{4}-\d{2}-\d{2}$/.test(String(asOf||""))?asOf:null, snapshot:true };
}
/* Un solo sitio sabe de dónde sale cada bróker: IBKR/Kraken del servidor, DEGIRO del móvil. */
function brkLinks(){
  const dg=dgBridge();
  const srv=cloud.enabled()&&cloud.brokerLinks?Promise.resolve(cloud.brokerLinks()).catch(function(){ return []; }):Promise.resolve([]);
  const nat=dg?Promise.resolve(dg.status()).catch(function(){ return null; }):Promise.resolve(null);
  return Promise.all([srv,nat]).then(function(a){
    const l=(Array.isArray(a[0])?a[0]:[]).filter(function(x){ return x&&x.broker!=="degiro"; }), d=dgLink(a[1]);
    return d?l.concat([d]):l;
  });
}
function brkSync(ent, manual){
  if(ent!=="degiro") return cloud.brokerSync(ent, manual);
  const dg=dgBridge();
  return dg?Promise.resolve(dg.sync()).then(dgSyncRes):Promise.resolve({ok:false, code:"not_linked"});
}
/** `f` = {a, b, c, d, remember}: IBKR/Kraken usan a y b; DEGIRO usuario, clave, código y semilla. */
function brkConnect(ent, f){
  if(ent!=="degiro") return cloud.brokerConnect(ent, f.a, f.b);
  const dg=dgBridge();
  if(!dg) return Promise.resolve({ok:false, code:"not_linked"});
  return Promise.resolve(dg.login({username:f.a, password:f.b, otp:f.c||"", seed:f.d||"", remember:f.remember===true})).then(function(r){
    if(!r||r.outcome!=="ok") return {ok:false, code:dgCode(r&&r.outcome)};
    return brkSync("degiro", true).then(function(sync){ return {ok:true, sync:sync}; });
  });
}
function brkDisconnect(ent){
  if(ent!=="degiro") return cloud.brokerDisconnect(ent);
  const dg=dgBridge();
  return dg?Promise.resolve(dg.logout()):Promise.resolve({ok:true});
}
/* Qué dice la cabecera de la tarjeta (pieza 5, 01/12). El token Flex caduca y Flex solo lo dice
   ya muerto: el servidor guarda la fecha estimada (`tokenExpiresAt`; enlaces viejos: alta + 365 d)
   y aquí se avisa 15 días antes. Caducado o con la última lectura fallida, NUNCA «al día»: antes
   salía «al día · 3 nov» con datos de semanas. `local` = state.brokerApi[ent] (pend, asOf). */
var BRK_TOKEN_AVISO_D=15;
function brkApiEstado(link, local, now){
  if(!link) return null;
  const m=link.meta||{}, dato=(local&&local.asOf)||link.last_sync;
  const muerta=function(k){ return dato?{k:k, x:dato, warn:true}:{k:"bx_sub_exp", warn:true}; };
  if(link.status!=="active") return muerta("bx_sub_exp_at");
  const exp=Date.parse(m.tokenExpiresAt||"")||(Date.parse(m.connectedAt||"")+365*864e5);
  if(isFinite(exp) && link.broker==="ibkr"){
    const d=Math.ceil((exp-now)/864e5);
    if(d<=0) return muerta("bx_tok_gone");
    if(d<=BRK_TOKEN_AVISO_D) return {k:d===1?"bx_tok_1":"bx_tok_soon", n:d, warn:true};
  }
  if(link.last_code) return link.last_sync?{k:"bx_sub_stale", x:link.last_sync, warn:true}:{k:brkApiErr(link.last_code), warn:true};
  const pend=(local&&local.pend)||[];
  if(pend.length) return {k:pend.length===1?"bx_new_one":"bx_new_n", n:pend.length};
  return link.last_sync?{k:"bx_sub_on", x:link.last_sync}:null;
}
function brkApiMeta(s, ent, meta){
  const o=Object.assign({},s.brokerApi||{}); o[ent]=meta;
  return Object.assign({},s,{brokerApi:o});
}
/* EL VÍNCULO ES LA DECISIÓN (revisión de dinero 19/11). La vista previa guarda en `links` a qué
   posición fue cada clave del bróker, y la lectura automática SOLO re-ancla esos vínculos. Antes
   volvía a emparejar por ISIN o ticker con `brkSuggest`, que también encuentra lo que el usuario
   dejó en «no tocar»: VWCE llevado a mano en dos posiciones (suya y de su pareja, mismo ISIN)
   pasaba a valer el bróker entero en una y seguía sumando la otra (+600 € inventados). Y una
   posición con ticker distinto del símbolo del bróker («BTC-EUR» frente a «BTC») dejaba de casar
   y se congelaba sin aviso. */
function brkApiLinkOf(inv, ent, links, po){
  const id=links[po.key];
  if(id && inv.some(function(i){ return i.id===id; })) return id;
  // De reserva, solo lo que ya puso esta conexión y por lo que guardó ella (ISIN o su símbolo).
  const own=inv.find(function(i){ return i.ent===ent && i.src==="api:"+ent && ((po.isin && i.isin===po.isin) || (!po.isin && po.sym && i.fileSym===po.sym)); });
  return own?own.id:null;
}
/** Lo que el usuario decidió en la vista previa (primera lectura o revisión de nuevas). */
function brkApiReview(s, ent, parsed, map, goneMark){
  const was=(s.brokerApi||{})[ent]||{};
  const at=parsed.to||isoLocal();
  const before={}; (s.investments||[]).forEach(function(i){ before[i.id]=1; });
  const next=brkApplyFile(s, ent, parsed.positions, map, goneMark||{}, at, "api:"+ent);
  const nuevas=(next.investments||[]).filter(function(i){ return !before[i.id]; });
  const links=Object.assign({},was.links||{});
  parsed.positions.forEach(function(po){
    const v=map[po.key];
    if(v && v!=="__new") links[po.key]=v;
    else if(v==="__new"){
      const c=nuevas.find(function(i){ return po.isin?i.isin===po.isin:(i.fileSym===po.sym && !i.isin); });
      if(c) links[po.key]=c.id;
    }
    // «no tocar» no deja vínculo: esa clave queda conocida y la automática no la toca nunca.
  });
  const known=(was.known||[]).slice();
  parsed.positions.forEach(function(p){ if(known.indexOf(p.key)<0) known.push(p.key); });
  const pend=(was.pend||[]).filter(function(p){ return known.indexOf(p.key)<0; });
  return brkApiMeta(next, ent, Object.assign({},was,{known:known, links:links, pend:pend, at:Date.now(), asOf:at}));
}
/** Lectura automática tras la primera: re-ancla lo que casa, marca lo vendido, PROPONE lo nuevo.
 *  Sin primera revisión (`known`) no toca nada: devuelve null. */
function brkApiAuto(s, ent, parsed){
  const was=(s.brokerApi||{})[ent];
  if(!was||!Array.isArray(was.known)||!parsed||!parsed.snapshot) return null;
  const map={}, pend=[];
  /* Un vínculo a una posición que ya no existe (la borraste) se suelta y la clave vuelve a
     proponerse: si no, desaparecía para siempre sin forma de recuperarla (revisión 19/11, R1). */
  const inv=s.investments||[], links={}, known=was.known.slice();
  Object.keys(was.links||{}).forEach(function(k){
    if(inv.some(function(i){ return i.id===was.links[k]; })) links[k]=was.links[k];
    else { const j=known.indexOf(k); if(j>=0) known.splice(j,1); }
  });
  parsed.positions.forEach(function(po){
    const id=brkApiLinkOf(inv, ent, links, po);
    if(id) map[po.key]=id;
    else if(known.indexOf(po.key)<0) pend.push(po);
  });
  const goneMark={};
  brkGoneOf(s.investments, ent, parsed.positions, map, parsed.present).forEach(function(i){ if(i.src==="api:"+ent && !i.fileGone) goneMark[i.id]=1; });
  const at=parsed.to||isoLocal();
  const next=brkApplyFile(s, ent, parsed.positions, map, goneMark, at, "api:"+ent);
  return { s:brkApiMeta(next, ent, Object.assign({},was,{known:known, links:links, pend:pend, at:Date.now(), asOf:at})),
    n:Object.keys(map).length, pend:pend.length, gone:Object.keys(goneMark).length };
}
