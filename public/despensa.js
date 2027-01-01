/* LA DESPENSA: la oferta, el toque, deshacer, mantenerla al día y su franja en Inicio. Se junta con despensa.js en public/despensa.js
   (build-app) y se pide solo con el límite agotado (`DespensaPuerta`, 03-tab-dash) o con algo ya añadido (11-app-main). En el index
   van contarla y unir dos móviles, que tienen que valer siempre. El dinero se guarda al tocar; la animación va después. */
/* Lo que hay guardado, en céntimos, o null si no hay aviso que dar. `libre` ya lleva restado TODO lo gastado, también lo que
   pasa del límite: se le devuelve ese exceso para no restarlo dos veces. */
function despensaGuardado(r){
  if(r.sinPresupuesto||r.libre==null||r.presupuestoRaw<0) return null;
  return r.contra<r.presupuesto?null:Math.max(0,r.libre+r.contra-r.presupuestoRaw);
}
// Lo que hay para dar, o null si no se sabe: con una cuenta sin leer, un 0 puede no serlo.
function despensaMira(state, nowMs){
  if(!(state&&state.budget>0)||(state.accounts||[]).some(cuentaSinLeer)) return null;
  const r=planReparto(state,{nowMs:nowMs}), c=despensaGuardado(r);
  if(c==null) return null;
  // El aviso sale en la tarjeta de Inicio: si Plan e Inicio no ven lo mismo, no se ofrece dinero.
  const b=dashboardBudgetStats(state), P=r.periodo;
  if(b.budget==null||b.periodStart!==P.startMs||!!b.cycle!==!!P.cycle||repCts(b.budget)!==r.presupuesto||repCts(b.against)!==r.contra) return null;
  return {r:r,c:c,P:P};
}
/* LA QUE SE GUARDA LA BELLOTA (28/12/2026): te has pasado del límite y no queda nada que dar. Devuelve el inicio del periodo si toca
   enseñarla, o null. Una vez por periodo, y nunca justo en el límite. La marca (`settings.despEsc`) es ese inicio y nada más: `fusionarEstado3`
   junta los ajustes clave a clave, así que dos móviles no se pisan, y no toca ni un gasto. Un inicio movido unos días es el mismo periodo. */
function despensaVacia(state, nowMs){
  const m=despensaMira(state,nowMs);
  if(!m||m.c>0||!(m.r.contra>m.r.presupuesto)) return null;
  const v=state.settings&&state.settings.despEsc, i=m.P.startMs;
  return v>=i||v!=null&&despensaMismo(v,i)?null:i;
}
function despensaMarca(state, inicio){
  const v=state.settings&&state.settings.despEsc;
  return v>=inicio?state:Object.assign({},state,{settings:Object.assign({},state.settings,{despEsc:inicio})});
}
function despensaOferta(state, nowMs){
  const m=despensaMira(state,nowMs);
  if(!m||!(m.c>0)) return null;
  const r=m.r, c=m.c, P=m.P;
  const suyos=despensaToques(state.reservaLog).filter(function(x){ return despensaDe(x,P); });
  let n=suyos.reduce(function(a,x){ return Math.max(a,x.n||0); },0), v=1;
  /* Deshecha la última, volver a usarla es esa misma vez y no la siguiente: el otro móvil, que no vio nada de esto, la tiene con
     ese número. Con el siguiente, al juntarse caía sobre su segunda vez y se perdía una de las dos. */
  const ult=suyos.filter(function(x){ return x.n===n; }), otra=n>0&&ult.every(function(x){ return !(x.amount<0)&&despensaEn(x,P); });
  if(otra) v=1+ult.reduce(function(a,x){ return Math.max(a,x.v||1); },1); else n++;
  return {c:c,masC:r.contra-r.presupuesto,n:n,v:v,ciclo:P.cycle,inicio:P.startMs,sobra:otra?ult:[],id:"despensa|"+P.startMs+"|"+n+(v>1?"|"+v:"")};
}
function despensaCuenta(x, P){ const ms=new Date(x.date).getTime(); return ms>=P.startMs&&ms<P.gastoEndMs; }
// ¿Se usó en este mismo periodo, aunque su inicio se haya movido unos días?
function despensaEn(x, P){ return !!x.ciclo===P.cycle&&despensaMismo(x.despensa,P.startMs); }
// ¿Es de este periodo? Porque resta en él o porque se usó en él.
function despensaDe(x, P){ return despensaCuenta(x,P)||!x.cerrada&&despensaEn(x,P); }
// Lo que queda puesto de un toque, en céntimos.
function despensaQueda(x){ return Math.max(0,Object.keys(x.q||{}).reduce(function(a,m){ return a-x.q[m]; },repCts(-x.amount))); }
/* Lo añadido, al día: solo para PINTAR (`despensaVista`). Lo guardado no lo baja, vacía ni cierra ningún aparato por su cuenta, solo
   un toque: al que le faltaban datos le salía que sobraba menos, guardaba su rebaja y vaciaba la despensa del móvil (23/12/2026).
   PURA; sin nada que cambiar devuelve el MISMO estado.
   · Periodo: si la nómina se adelanta a antes del toque, el asiento caería en el ciclo nuevo; se cierra en el suyo. Si es el
     mismo ciclo el que empieza unos días más tarde, se trae a su inicio para que siga contando. Solo entre ciclos y sin salir de
     su mes: al pasar de «Mi ciclo» a «mes», o a los 45 días sin nómina, octubre ya cerrado perdía lo suyo y lo ganaba noviembre.
   · Una vez por toque: con nóminas encadenadas, dos móviles que no conocen las mismas pueden anotarlo con inicios más separados
     de lo que mira `despensaPar`. Aquí ya se sabe cuál es el ciclo: dentro de él manda `n`.
   · Tope: lo añadido no pasa de lo que de verdad sobra, también con más gastado que el límite (un recibo nuevo se lleva su
     parte). Baja lo justo, y si vuelve a sobrar vuelve a estar. Lo usado en un mes que ya pasó no se toca: la baja va en el
     mes de hoy (`despensaCon`).
   `despensaOrden` es lo de los dos primeros puntos, sin el tope: sobre eso se guarda un toque. */
function despensaHay(state){ return (state&&state.reservaLog||[]).some(function(x){ return esDespensa(x)&&x.amount<0; }); }
function despensaOrden(state, nowMs){
  if(!despensaHay(state)) return state;
  const P=repPeriodo(state,nowMs), f=despensaMs;
  let cambia=false, log=state.reservaLog;
  if(P.cycle){
    log=log.map(function(x){
      if(!esDespensa(x)||!x.ciclo||!(x.amount<0)||x.cerrada) return x;
      const ms=f(x), mismo=despensaMismo(x.despensa,P.startMs), va=mismo?P.startMs:P.startMs-1;
      if(mismo?ms>=P.startMs:!(P.startMs>x.despensa&&ms>=P.startMs)) return x;
      if(despensaMes(va)!==despensaMes(ms)) return x;
      cambia=true;
      return Object.assign({},x,{date:new Date(va).toISOString()},mismo?null:{cerrada:true});
    });
    const usos=[];
    despensaToques(log).filter(function(x){ return x.ciclo&&despensaDe(x,P); }).sort(function(a,b){ return f(a)-f(b)||(a.id<b.id?-1:1); }).forEach(function(x){
      const g=usos.find(function(g){ return g.x.n===x.n&&!despensaVisto(g.x,x); });
      if(!g){ usos.push({x:x,de:[x]}); return; }
      g.x=despensaUne(g.x,x); g.de.push(x);
    });
    usos.forEach(function(g){
      if(g.de.length<2) return;
      cambia=true;
      log=log.map(function(y){ return y===g.de[0]?g.x:y; }).filter(function(y){ return g.de.indexOf(y)<0; });
    });
  }
  return cambia?Object.assign({},state,{reservaLog:despensaCon(log)}):state;
}
function despensaAlDia(state, nowMs, info){
  if(!despensaHay(state)) return state;
  const out=despensaOrden(state,nowMs), P=repPeriodo(out,nowMs), hoy=despensaMes(nowMs), f=despensaMs;
  const recibos=info?[]:null;
  const r=planReparto(out,{nowMs:nowMs,recibo:recibos?function(x,c){
    const extra=c-repCts(x.amount); if(!x.paid||!(extra>0)) return;
    const fila=recibos.find(function(y){return y.id===x.id;});
    if(fila) fila.extra+=extra; else recibos.push({id:x.id,name:x.name||"",extra:extra});
  }:null});
  if(r.libre==null||r.sinPresupuesto||!(r.despensa>0)) return out;
  // `libre` ya lleva restado lo gastado: con eso de vuelta, es el límite que el dinero respalda.
  const baja=Math.min(r.despensa,Math.max(0,r.presupuestoRaw-r.libre-r.contra));
  if(!(baja>0)) return out;
  let resta=baja;
  const log=out.reservaLog.slice();
  for(let i=log.length-1;i>=0&&resta>0;i--){
    const x=log[i];
    if(!esDespensa(x)||x.de||!(x.amount<0)||!despensaCuenta(x,P)) continue;
    const c=Math.min(resta,despensaQueda(x)); resta-=c;
    if(!(c>0)) continue;
    log[i]=Object.assign({},x,despensaMes(f(x))===hoy?{amount:-(repCts(-x.amount)-c)/100||0}
      :{q:Object.assign({},x.q,{[hoy]:(x.q&&x.q[hoy]||0)+c})});
  }
  // El exceso de recibos solo explica la diferencia marginal de la baja.
  // Si entraron otros cargos, no atribuirles a los recibos toda la reducción.
  if(info&&resta===0){
    const extra=recibos.reduce(function(a,x){return a+x.extra;},0);
    const sin=Math.min(r.despensa,Math.max(0,r.presupuestoRaw-r.libre-r.contra-extra));
    if(baja>sin) info.nota={baja:baja-sin,recibos:recibos};
  }
  return Object.assign({},out,{reservaLog:despensaCon(log)});
}
function despensaMotivo(vista, original, ahora){
  if(!Array.isArray(original)||original===vista.reservaLog)return null;
  const info={}, calculada=despensaAlDia(Object.assign({},vista,{reservaLog:original}),ahora,info);
  return info.nota&&goalSyncEqual(calculada.reservaLog,vista.reservaLog)?info.nota:null;
}
function despensaNota(nota){
  if(!nota)return null;
  const textos={es:["Por recibos más caros, la despensa aporta "," menos. Excesos: ","Recibo"],en:["More expensive bills reduce the stash contribution by ",". Overpayments: ","Bill"],ca:["Pels rebuts més cars, el rebost hi posa "," menys. Excessos: ","Rebut"]};
  const z=textos[CURLANG]||textos.es, lista=nota.recibos.map(function(x){return (x.name||z[2])+" +"+eur(x.extra/100);}).join("; ");
  return React.createElement("p",{className:"hint","data-testid":"budget-sheet-despensa-recibos",style:{margin:"12px 0 0"}},z[0]+eur(nota.baja/100)+z[1]+lista+".");
}
// Lo que App enseña en lugar de `state.reservaLog`, o null si es lo mismo. Nunca se guarda.
function despensaVista(state, antes){
  const v=despensaAlDia(state,Date.now());
  if(v===state) return null;
  return antes&&goalSyncEqual(antes.log,v.reservaLog)&&goalSyncEqual(antes.de,state.reservaLog)?antes:{de:state.reservaLog,log:v.reservaLog};
}
/* El asiento del toque `o`. Por el periodo también: otro móvil pudo anotarlo antes con otro inicio y quedarse el suyo. */
function despensaToque(state, o){
  const P=repPeriodo(state,o.ms), de=despensaToques(state.reservaLog).filter(function(x){ return x.n===o.n; });
  let g=de.filter(function(x){ return x.despensa===o.inicio; });
  if(!g.length) g=de.filter(function(x){ return despensaMismo(x.despensa,o.inicio); });
  if(!g.length) g=de.filter(function(x){ return despensaCuenta(x,P); });
  return g.reduce(function(a,x){ return !a||(x.v||1)>(a.v||1)||(x.v||1)===(a.v||1)&&new Date(x.date)>new Date(a.date)?x:a; },null);
}
// Lo que mantiene puesto el toque `o`, en céntimos.
function despensaMetido(state, o){ const x=despensaToque(state,o); return x?despensaQueda(x):0; }
/* `o` es la oferta que se veía al tocar, con la hora del toque (`ms`). Se recalcula sobre el estado de ahora: un segundo toque
   ya no la encuentra, y nunca entra más de lo que decía la franja ni de lo que hay. PURA. */
function usarDespensa(guardado, o){
  const state=despensaOrden(guardado,o.ms), of=despensaOferta(state,o.ms);
  if(!of||of.n!==o.n||!despensaMismo(of.inicio,o.inicio)) return guardado;
  const c=Math.min(of.c,o.c);
  if(!(c>0)) return guardado;
  const x={id:of.id,amount:-c/100,date:new Date(o.ms).toISOString(),despensa:of.inicio,n:of.n};
  if(of.v>1) x.v=of.v;
  if(of.ciclo) x.ciclo=true;
  const log=(state.reservaLog||[]).filter(function(y){ return of.sobra.indexOf(y)<0; });
  // Los que ya conocía este móvil: con ellos no se puede confundir nunca (`despensaPar`). Dos meses bastan.
  const vio=despensaToques(log).filter(function(y){ return y.despensa>of.inicio-62*864e5; }).map(function(y){ return y.id; });
  if(vio.length) x.vio=vio;
  return Object.assign({},state,{reservaLog:despensaCon(log.concat([x]))});
}
// `deshecha` dice que lo quitó la persona: un 0 sin ella es la rebaja de una versión anterior (`despensaUne`).
function deshacerDespensa(guardado, o){
  const state=despensaOrden(guardado,o.ms||Date.now()), x=despensaToque(state,o);
  if(!x||!(x.amount<0)) return guardado;
  return Object.assign({},state,{reservaLog:despensaCon(state.reservaLog.map(function(y){ return y===x?Object.assign({},x,{amount:0,deshecha:true}):y; }))});
}
/* Lo que se podrá gastar con ello puesto, en céntimos: el «Te sobran» de Plan. Lo guardado lleva dentro lo que tapa, y enseñarlo
   entero ponía 30 € aquí y 20 € en Plan (22/12/2026). En negativo, lo que se seguiría por encima. */
function despensaLibre(c,mas){ return c-mas; }
// Sin céntimos cuando no los hay; al contar se fijan, para que no aparezcan y desaparezcan.
function despensaTexto(c,centimos){ return centimos?eur(Math.abs(c)/100):cycleMoney(Math.abs(c)/100); }
function Despensa({state, set, agotado, hoy}){
  const of=useMemo(function(){ return agotado?despensaOferta(state,Date.now()):null; },[agotado,hoy].concat(RPT_DEPS_REPARTO(state)));
  const [hecho,setHecho]=useState(null), [avisa,setAvisa]=useState(false);
  const ard=useRef(null), tocada=useRef(null), mueve=useRef(null), id=of&&of.id, corto=!!of&&of.c<of.masC;
  const vacia=useMemo(function(){ return agotado&&!of?despensaVacia(state,Date.now()):null; },[agotado,of,hoy,state.settings].concat(RPT_DEPS_REPARTO(state)));
  const sitio=useRef(null), guarda=useRef(null);
  useEffect(function(){
    if(id) mcDespensa.pinta(ard.current);
  },[id]);
  // Si no llega a cubrirlo saldrá la triste: sus posturas se piden al verse la oferta, para que al tocar ya estén.
  useEffect(function(){
    if(!corto) return undefined;
    return mcDespensa.espera(ard.current.closest(".v42-cycle-section"),"triste");
  },[id,corto]);
  /* La que se guarda la bellota. Se da por vista al empezar, no al acabar: cortada a medias no vuelve a salir. Por eso, al quedar
     anotada, aquí solo se deja de esperar; la escena en marcha la corta que aparezca algo que dar o que ya no se pase. */
  useEffect(function(){
    if(vacia==null) return undefined;
    const sec=sitio.current.closest(".v42-cycle-section");
    return mcDespensa.espera(sec,"esconde",function(){
      guarda.current=mcDespensa.esconde(sec,{texto:t("desp_guardo")});
      if(guarda.current) set(function(s){ return despensaMarca(s,vacia); });
    });
  },[vacia]);
  useEffect(function(){ if((id||!agotado)&&guarda.current) guarda.current.corta(); },[id,agotado]);
  useLayoutEffect(function(){ if(hecho&&mueve.current) mueve.current.arranca(); },[hecho]);
  useEffect(function(){
    if(!hecho) return undefined;
    const sale=setTimeout(function(){ setAvisa(true); },hecho.aviso), quita=setTimeout(function(){ setHecho(null); },hecho.aviso+5000);
    return function(){ clearTimeout(sale); clearTimeout(quita); setAvisa(false); };
  },[hecho]);
  useEffect(function(){ return function(){ if(mueve.current) mueve.current.corta(); if(guarda.current) guarda.current.corta(); }; },[]);
  const usar=function(){
    // El segundo toque llega antes que la pantalla nueva: se cierra aquí y no solo en la cuenta.
    if(!of||tocada.current===of.id) return;
    const o={n:of.n,inicio:of.inicio,c:of.c,ms:Date.now()}, c=despensaMetido(usarDespensa(state,o),o);
    if(!(c>0)) return;
    tocada.current=of.id;
    if(mueve.current) mueve.current.corta();
    mueve.current=null;
    // Lo que se ve no puede parar lo que se guarda.
    try{ if(typeof mcDespensa==="function") mueve.current=mcDespensa(ard.current.closest(".v42-cycle-section"),{llega:c>=of.masC,de:-of.masC,a:c-of.masC,texto:despensaTexto}); }catch(e){}
    // Con la triste ya se ha dicho que no queda nada: ese periodo no sale también la otra.
    set(function(s){ const n=usarDespensa(s,o); return n===s||c>=of.masC?n:despensaMarca(n,of.inicio); });
    setHecho({n:of.n,inicio:of.inicio,c:c,aviso:mueve.current?mueve.current.aviso:0});
  };
  const deshacer=function(){
    if(mueve.current) mueve.current.corta();
    const h=Object.assign({ms:Date.now()},hecho); setHecho(null);
    set(function(s){ return deshacerDespensa(s,h); });
  };
  // Lo que de verdad quedó puesto, y no lo que se iba a poner: si entre medias llega un recibo, el aviso anunciaba de más.
  // Y `da`, con lo gastado AHORA: un gasto que entraba durante el aviso dejaba en pantalla la cifra de antes.
  const puesto=hecho?despensaMetido(state,hecho):0, da=puesto>0?Math.min(puesto,planReparto(state,{}).libre):0;
  const libre=of?despensaLibre(of.c,of.masC):0;
  return React.createElement(React.Fragment,null,
    vacia!=null&&React.createElement("span",{hidden:true,ref:sitio}),
    of&&React.createElement("div",{className:"desp-franja","data-testid":"despensa-franja"},
      React.createElement("div",{className:"desp-t"}, despensaPartes(libre>0?"desp_t":"desp_tapa",{x:React.createElement("b",null,despensaTexto(libre>0?libre:of.c))})),
      React.createElement("div",{className:"desp-s"}, libre<0?tf("desp_falta",{x:despensaTexto(libre)}):!libre?t("desp_justo"):of.masC>0?tf("desp_mas",{x:despensaTexto(of.masC)}):t("desp_s")),
      React.createElement("button",{type:"button",className:"btn btn-primary",onClick:usar}, t("desp_usar")),
      React.createElement("span",{className:"ard","aria-hidden":true,ref:ard})),
    puesto>0&&avisa&&ReactDOM.createPortal(React.createElement("div",{className:"v4-undo-toast",role:"status","data-testid":"despensa-deshacer"},
      React.createElement("span",null, tf(da>0?"desp_hecho":"desp_tapado",{x:despensaTexto(da>0?da:puesto)})),
      React.createElement("button",{type:"button",onClick:deshacer}, t("f_undo"))),document.body));
}
/* LA DESPENSA DE LA ARDILLA: la figura con su bellota y lo que pasa al tocar «Usarlos» en Inicio.
   Tiempos y fórmulas, los del vídeo aprobado el 22/12/2026: no se tocan a ojo. El dinero ya está guardado cuando esto empieza: aquí
   solo se enseña. Se mueve una COPIA de la tarjeta de antes, encima de la de verdad, que ya tiene las cifras nuevas y dice dónde
   acaba cada texto; así React no ve nada de esto y, si algo falla, debajo está lo bueno.
   Posturas y opacidad van en fotogramas de WAAPI (siguen aunque la página trabaje; nunca `linear()`, que en iOS se para). Con
   `requestAnimationFrame`, y el mismo reloj, solo lo que no es una postura: los números, el anillo y el alto de la franja. */
(function(){
  // Los estilos de la franja vienen aquí: el index va justo de peso y solo hacen falta cuando se ofrece.
  var css=document.createElement("style");
  css.textContent='.desp-franja{position:relative;padding:14px 16px 16px;border-top:1px solid color-mix(in srgb,var(--bellota) 30%,transparent);background:color-mix(in srgb,var(--bellota) 9%,transparent);}'+
    '.desp-t{font-size:16px;font-weight:700;line-height:1.35;color:var(--text);}'+
    '.desp-t b{color:var(--bellota);font-weight:800;white-space:nowrap;}'+
    '.desp-s{font-size:12.5px;line-height:1.4;color:var(--muted);margin:3px 118px 0 0;}'+
    '.desp-franja .btn{width:auto;margin-top:12px;height:44px;padding:0 18px;}'+
    '.desp-franja .ard{position:absolute;right:6px;bottom:-6.5px;width:108px;height:108px;}';
  document.head.appendChild(css);
  var S=108, ALTO=76, T={empuja:170,despega:250,aterriza:850,suelta:550,llega:960,cuenta:620,seVa:1560,saltaFuera:1690,cierra:[1880,2420],aviso:2250};
  var BELLOTA='<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"><defs><filter id="dsp-vO" x="-40%" y="-40%" width="180%" height="190%" color-interpolation-filters="sRGB"><feComponentTransfer in="SourceAlpha" result="inv"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer><feGaussianBlur in="inv" stdDeviation="1.5" result="b"/><feOffset in="b" dx="-1.1" dy="-1.1" result="o1"/><feFlood flood-color="#4a1f04" flood-opacity="0.8"/><feComposite in2="o1" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="sh"/><feGaussianBlur in="inv" stdDeviation="1.05" result="b2"/><feOffset in="b2" dx="0.88" dy="0.88" result="o2"/><feFlood flood-color="#ffe2b8" flood-opacity="0.55"/><feComposite in2="o2" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="hl"/><feGaussianBlur in="SourceAlpha" stdDeviation="1.1"/><feOffset dx=".5" dy="1.3" result="d"/><feFlood flood-color="#14161c" flood-opacity="0.3"/><feComposite in2="d" operator="in" result="ds"/><feMerge><feMergeNode in="ds"/><feMergeNode in="SourceGraphic"/><feMergeNode in="hl"/><feMergeNode in="sh"/></feMerge></filter><filter id="dsp-vOc" x="-40%" y="-40%" width="180%" height="190%" color-interpolation-filters="sRGB"><feComponentTransfer in="SourceAlpha" result="inv"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer><feGaussianBlur in="inv" stdDeviation="1.1" result="b"/><feOffset in="b" dx="-0.8" dy="-1" result="o1"/><feFlood flood-color="#2c1505" flood-opacity="0.75"/><feComposite in2="o1" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="sh"/><feGaussianBlur in="inv" stdDeviation="0.77" result="b2"/><feOffset in="b2" dx="0.64" dy="0.8" result="o2"/><feFlood flood-color="#ffdcb0" flood-opacity="0.45"/><feComposite in2="o2" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="hl"/><feGaussianBlur in="SourceAlpha" stdDeviation="1.1"/><feOffset dx=".5" dy="1.3" result="d"/><feFlood flood-color="#14161c" flood-opacity="0.45"/><feComposite in2="d" operator="in" result="ds"/><feMerge><feMergeNode in="ds"/><feMergeNode in="SourceGraphic"/><feMergeNode in="hl"/><feMergeNode in="sh"/></feMerge></filter><linearGradient id="dsp-gO" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#f3b265"/><stop offset=".5" stop-color="#dc8a3a"/><stop offset="1" stop-color="#b0641f"/></linearGradient><linearGradient id="dsp-gOc" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#b98350"/><stop offset="1" stop-color="#7d4d22"/></linearGradient><filter id="dsp-bo" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="1"/></filter><clipPath id="dsp-cOc"><path id="dsp-pOc" d="M-7.3-1.4C-7.8-6-4-9-0-9C4-9 7.8-6 7.3-1.4C4.4 .7-4.4 .7-7.3-1.4Z"/></clipPath><clipPath id="dsp-cO"><path id="dsp-pO" d="M-6.1-2C-6.6 4.6-3.6 9-.9 10.6C-.5 10.9-.3 11.7 0 12.3C.3 11.7 .5 10.9 .9 10.6C3.6 9 6.6 4.6 6.1-2Z"/></clipPath></defs><g transform="translate(16.6 58.6) rotate(9)"><g filter="url(#dsp-vO)"><use href="#dsp-pO" fill="url(#dsp-gO)"/></g><path d="M-3.9 1.6C-4 4.6-2.9 7-1.7 8.2" stroke="#fff1da" stroke-width="1.2" stroke-linecap="round" fill="none" opacity=".6" filter="url(#dsp-bo)"/><g clip-path="url(#dsp-cO)"><path d="M-7-.6C-4 1.8 4 1.8 7-.6L7-3H-7Z" fill="#3b1704" opacity=".7" filter="url(#dsp-bo)"/></g><g filter="url(#dsp-vOc)"><path d="M-.8-8.4C-.7-9.6-1-10.4-1.6-11.1L.4-11.5C1-10.6 1.2-9.6 1.1-8.4Z" fill="#8c5a2e"/></g><g filter="url(#dsp-vOc)"><use href="#dsp-pOc" fill="url(#dsp-gOc)"/><g clip-path="url(#dsp-cOc)"><path d="M-11.25 -7.6Q-10 -5.5 -8.75 -7.6M-8.75 -7.6Q-7.5 -5.5 -6.25 -7.6M-6.25 -7.6Q-5 -5.5 -3.75 -7.6M-3.75 -7.6Q-2.5 -5.5 -1.25 -7.6M-1.25 -7.6Q0 -5.5 1.25 -7.6M1.25 -7.6Q2.5 -5.5 3.75 -7.6M3.75 -7.6Q5 -5.5 6.25 -7.6M6.25 -7.6Q7.5 -5.5 8.75 -7.6M8.75 -7.6Q10 -5.5 11.25 -7.6M-10 -6.2Q-8.75 -4.1 -7.5 -6.2M-7.5 -6.2Q-6.25 -4.1 -5 -6.2M-5 -6.2Q-3.75 -4.1 -2.5 -6.2M-2.5 -6.2Q-1.25 -4.1 0 -6.2M0 -6.2Q1.25 -4.1 2.5 -6.2M2.5 -6.2Q3.75 -4.1 5 -6.2M5 -6.2Q6.25 -4.1 7.5 -6.2M7.5 -6.2Q8.75 -4.1 10 -6.2M10 -6.2Q11.25 -4.1 12.5 -6.2M-11.25 -4.8Q-10 -2.7 -8.75 -4.8M-8.75 -4.8Q-7.5 -2.7 -6.25 -4.8M-6.25 -4.8Q-5 -2.7 -3.75 -4.8M-3.75 -4.8Q-2.5 -2.7 -1.25 -4.8M-1.25 -4.8Q0 -2.7 1.25 -4.8M1.25 -4.8Q2.5 -2.7 3.75 -4.8M3.75 -4.8Q5 -2.7 6.25 -4.8M6.25 -4.8Q7.5 -2.7 8.75 -4.8M8.75 -4.8Q10 -2.7 11.25 -4.8M-10 -3.4Q-8.75 -1.3 -7.5 -3.4M-7.5 -3.4Q-6.25 -1.3 -5 -3.4M-5 -3.4Q-3.75 -1.3 -2.5 -3.4M-2.5 -3.4Q-1.25 -1.3 0 -3.4M0 -3.4Q1.25 -1.3 2.5 -3.4M2.5 -3.4Q3.75 -1.3 5 -3.4M5 -3.4Q6.25 -1.3 7.5 -3.4M7.5 -3.4Q8.75 -1.3 10 -3.4M10 -3.4Q11.25 -1.3 12.5 -3.4M-11.25 -2Q-10 0.1 -8.75 -2M-8.75 -2Q-7.5 0.1 -6.25 -2M-6.25 -2Q-5 0.1 -3.75 -2M-3.75 -2Q-2.5 0.1 -1.25 -2M-1.25 -2Q0 0.1 1.25 -2M1.25 -2Q2.5 0.1 3.75 -2M3.75 -2Q5 0.1 6.25 -2M6.25 -2Q7.5 0.1 8.75 -2M8.75 -2Q10 0.1 11.25 -2" stroke="#3b1f0a" stroke-width=".42" fill="none" opacity=".75"/></g></g></g><ellipse cx="22.6" cy="58.8" rx="3.4" ry="4.8" fill="#2a1002" opacity=".5" filter="url(#dsp-bo)"/></svg>';
  var lim=function(u){ return Math.min(1,Math.max(0,u)); }, suave=function(u){ u=lim(u); return u*u*(3-2*u); };
  var sale=function(u,p){ return 1-Math.pow(1-lim(u),p||3); }, entre=function(t,a,b){ return lim((t-a)/(b-a)); }, mez=function(a,b,q){ return a+(b-a)*q; };
  function rebote(t,t0,a,f,z){ var u=(t-t0)/1000; return u>0?a*Math.exp(-z*2*Math.PI*f*u)*Math.sin(2*Math.PI*f*u):0; }
  var C={x:S/2,y:S/2}, P={x:S*.5,y:S*.9326}, M={x:S*.166,y:S*.586}; // centro, pies y mano

  // Se va: se agacha, brinca y cae por detrás del borde de abajo.
  function seVa(t,p){
    p.e+=-.15*suave((t-T.seVa)/90)*(1-suave((t-(T.saltaFuera-45))/45))+.12*suave((t-(T.saltaFuera-45))/45)*(1-suave((t-T.saltaFuera)/180));
    if(t>T.saltaFuera){ var s=(t-T.saltaFuera)/1000, g=2*34/(.135*.135), v=g*.135; p.y+=-v*s+g*s*s/2; p.x-=20*s/.4; p.r-=17*suave(s/.42); }
    return p;
  }
  function colaSeVa(t){ return 9*suave((t-T.seVa)/110)*(1-suave((t-T.saltaFuera)/160))-6*suave((t-T.saltaFuera)/220); }
  // Alegre: lo guardado llega. Subida, giro (grados), aplastado y ladeo desde los pies.
  function voltereta(t){
    var u=entre(t,T.despega,T.aterriza), w=(u-.07*(1-Math.exp(-u/.07)))/(1-.07*(1-Math.exp(-1/.07))); // primero sube, luego voltea
    var p={x:-7*Math.sin(Math.PI*u),y:-ALTO*4*u*(1-u),r:-360*(1-Math.pow(1-w,1.9)),l:0}, prisa=suave((t-T.empuja)/(T.despega-T.empuja));
    p.e=t<T.empuja?-.17*suave(t/T.empuja*1.05):t<T.despega?mez(-.17,.12,prisa):.12*(1-suave((t-T.despega)/200));
    p.e+=rebote(t,T.aterriza,-.34,3.2,.34);
    p.l+=6*suave(t/T.empuja)*(1-prisa)-8*prisa*(1-suave((t-T.despega)/190)); // coge impulso hacia atrás y despega volcada
    p.l+=7*suave((t-1010)/170)*(1-suave((t-(T.seVa-40))/140));               // levanta la cara hacia la cifra
    return seVa(t,p);
  }
  function colaVoltereta(t){
    return 10*suave(t/T.empuja)*(1-suave((t-T.despega)/220))+15*Math.sin(Math.PI*entre(t,T.despega,T.aterriza))+rebote(t,T.aterriza,20,2.5,.26)+colaSeVa(t);
  }
  /* Un gesto por caso, con sus tiempos `t` (ms desde el toque): `apaga` la franja, `viejos` los textos de antes y `viaje` de la cifra a su
     sitio, estos dos desde que llega la bellota. TRISTE: no llega a cubrirlo; ni salta ni golpea la cifra, y ella viene dibujada
     (despensa-gestos.js). */
  var GESTOS={
    alegre:{ella:voltereta,cola:colaVoltereta,arco:38,golpe:.08,t:Object.assign({apaga:[T.seVa,200],viejos:[-220,155],viaje:[30,330],curva:2.6},T)},
    triste:{triste:true,golpe:0,t:{suelta:370,llega:900,cuenta:560,cierra:[3880,4480],aviso:4300,apaga:[2130,320],viejos:[-160,220],viaje:[60,420],curva:2.2}}
  };

  function matriz(e){
    return new DOMMatrix().translate(e.x,e.y).translate(C.x,C.y).rotate(e.r).translate(-C.x,-C.y).translate(P.x,P.y).rotate(e.l).scale(e.sx,e.sy).translate(-P.x,-P.y);
  }
  function postura(g,t){ var e=g.ella(t); e.sx=Math.pow(1+e.e,-.8); e.sy=1+e.e; return e; }
  function ojo(t){ return 1-.92*Math.max(lim(1-Math.abs(t-1120)/62),lim(1-Math.abs(t-1265)/62)); }
  function uno(r,s){ return r.querySelector(s); }
  function op(v){ return {opacity:v.toFixed(3)}; }
  function quieta(){ return matchMedia("(prefers-reduced-motion:reduce)").matches||document.documentElement.classList.contains("reduce-motion"); }

  function pinta(ard){
    if(!ard||ard.firstChild) return;
    ard.innerHTML='<span class="ard-salto"><span class="ard-hueco"><span class="ard-cola"><span class="ard-mece"><img alt="" decoding="sync" src="ardilla-cola.webp"></span></span></span>'+
      BELLOTA+'<img class="ard-cuerpo" alt="" decoding="sync" src="ardilla-cuerpo.webp"><i class="ard-ojo"></i></span>';
  }

  /* Al tocar, con la tarjeta de antes todavía puesta. `o`: {llega, de, a (céntimos, en negativo lo pasado), texto(céntimos)}.
     Devuelve cuándo sale el aviso, `arranca` (ya con la tarjeta nueva pintada) y `corta`. */
  function mcDespensa(sec,o){
    var card=uno(sec,".desp"), franja=uno(card,".desp-franja"), ard=uno(card,".ard");
    if(!franja||!card.animate||!document.timeline) return null;
    var g=o.llega?GESTOS.alegre:GESTOS.triste, T=g.t, poses=g.triste&&mcDespensa.lista("triste"), z=sec.getBoundingClientRect().width/sec.offsetWidth||1, base=sec.getBoundingClientRect();
    var caja=function(el){ var r=el.getBoundingClientRect(); return {x:(r.left-base.left)/z,y:(r.top-base.top)/z,w:r.width/z,h:r.height/z}; };
    var rc=caja(card), rf=caja(franja), ra=caja(ard), rn=caja(uno(card,".serif")), rt=caja(uno(card,".v4-budget-txt"));
    var copia=card.cloneNode(true), capa=null, anims=[], reloj=0, viva=true;
    var piezas=copia.querySelectorAll("*"); for(var i=0;i<piezas.length;i++) piezas[i].style.animation="none";
    copia.setAttribute("aria-hidden","true"); copia.setAttribute("data-despensa","copia");
    // Con `cssText` se pierde el estilo que la tarjeta lleva puesto (03-tab-dash): sin repetirlo volvía el relleno de `.v4-card`.
    copia.style.cssText="padding:0;overflow:hidden;position:absolute;pointer-events:none;box-sizing:border-box;left:"+rc.x+"px;top:"+rc.y+"px;width:"+rc.w+"px";
    var fr=uno(copia,".desp-franja"), quieto=quieta()||!ard.firstChild||g.triste&&!poses; // sin sus posturas, solo se desvanece: nunca celebra
    sec.appendChild(copia);

    function corta(){
      if(!viva) return; viva=false;
      cancelAnimationFrame(reloj); anims.forEach(function(a){ a.cancel(); });
      copia.remove(); if(capa) capa.remove(); if(poses) mcDespensa.suelta("triste",true);
      card.style.visibility=""; sec.style.paddingBottom="";
    }
    function arranca(){
      if(!viva) return;
      base=sec.getBoundingClientRect();
      card.style.visibility="hidden"; sec.style.paddingBottom=rf.h+"px";
      if(quieto){ // La cifra cambia sin contar, la tarjeta no se mueve y la franja se desvanece.
        uno(copia,".v42-cycle").replaceWith(uno(card,".v42-cycle").cloneNode(true));
        uno(copia,".v42-cycle").style.visibility="visible";
        piezas=copia.querySelectorAll(".v42-cycle *"); for(var i=0;i<piezas.length;i++) piezas[i].style.animation="none";
        var se=fr.animate([{opacity:1},{opacity:0}],{duration:220,easing:"ease",fill:"both"}); anims.push(se); se.onfinish=corta;
        return;
      }
      mueve();
    }
    function mueve(){
      var FIN=T.cierra[1], bx=ra.x-rc.x, by=ra.y-rc.y;
      // Por encima de la tarjeta: cola, bellota y cuerpo, para que la bellota vuele siempre entre las dos.
      capa=document.createElement("div"); capa.setAttribute("aria-hidden","true"); capa.setAttribute("data-despensa","figura");
      capa.style.cssText="position:absolute;z-index:5;pointer-events:none;clip-path:inset(-220px -18px 1px -18px);left:"+rc.x+"px;top:"+rc.y+"px;width:"+rc.w+"px";
      var fig=uno(fr,".ard"), svg=uno(fig,"svg");
      var pon=function(n){ n.style.cssText="position:absolute;inset:auto;overflow:visible;transform-origin:0 0;left:"+bx+"px;top:"+by+"px;width:"+S+"px;height:"+S+"px"; capa.appendChild(n); return n; };
      if(!g.triste){
        var atras=pon(fig.cloneNode(true)), bell=pon(svg.cloneNode(true)), delante=pon(fig.cloneNode(true));
        [[atras,"svg,.ard-cuerpo,.ard-ojo"],[delante,"svg,.ard-hueco"]].forEach(function(x){ x[0].querySelectorAll(x[1]).forEach(function(n){ n.remove(); }); });
      }
      svg.style.visibility="hidden"; fig.style.visibility="hidden"; // se queda: sus degradados los usa la que vuela
      // La franja, con lo suyo dentro de una caja que no encoge al cerrarse.
      var dentro=document.createElement("div"); dentro.style.cssText="padding:15px 16px 16px;height:"+rf.h+"px;box-sizing:border-box";
      while(fr.firstChild) dentro.appendChild(fr.firstChild);
      fr.appendChild(dentro); fr.style.cssText="box-sizing:border-box;overflow:hidden;padding:0;border-top:0;height:"+rf.h+"px";
      // Los textos de llegada, encima y donde los deja la tarjeta de verdad.
      var txt=uno(copia,".v4-budget-txt"), nuevo=uno(card,".v4-budget-txt"), rr=caja(nuevo), rq=caja(uno(nuevo,".serif")), final=nuevo.cloneNode(true);
      var cifra=uno(txt,".serif"), viejos=[].filter.call(txt.querySelectorAll("span,.v42-cycle-pace"),function(n){ return n!==cifra; });
      txt.style.position="relative"; final.style.cssText="position:absolute;visibility:visible;left:0;top:"+(rr.y-rt.y)+"px;width:"+rr.w+"px"; txt.appendChild(final);
      uno(final,".serif").style.visibility="hidden";
      var rotulo=uno(final,".v42-cycle-of"), deMas=null;
      if(g.triste){ // «de más» no cambia: va con la cifra, y solo se releva lo de detrás, el límite
        var parte=function(n){ var x=n.textContent.split(" · "); n.textContent=""; return x.map(function(y,i){ var s=document.createElement("span"); s.textContent=(i?" · ":"")+y; n.appendChild(s); return s; }); };
        deMas=uno(txt,".v42-cycle-of"); var antes=parte(deMas), luego=parte(rotulo); viejos=viejos.filter(function(n){ return n!==deMas; });
        if(antes[1]&&luego[1]){ viejos.push(antes[1]); luego[0].style.visibility="hidden"; rotulo=luego[1]; } else viejos.push(antes[0]);
      }
      var linea=uno(final,".v42-cycle-pace");
      cifra.style.cssText+=";display:inline-block;position:relative;z-index:6;white-space:nowrap;transform-origin:"+rq.w/2+"px 60%"; // por delante de la bellota
      var dx=rq.x-rn.x, dy=rq.y-rn.y, meta={x:rn.x+rn.w/2-rc.x-bx,y:rn.y+rn.h/2-rc.y-by};
      // Anillo: el tramo normal y el de la despensa, de como estaban a como quedan.
      var aro=function(c){ return {l:parseFloat(c.getAttribute("stroke-dasharray")),r:parseFloat(c.getAttribute("transform").slice(7))}; };
      var va=copia.querySelectorAll(".v42-cycle-ring circle"), fin=card.querySelectorAll(".v42-cycle-ring circle"), L0=aro(va[1]).l, L1=aro(fin[1]).l, nar=null, N0=null, N1=null;
      if(fin[2]){
        N1=aro(fin[2]); nar=va[2]||va[1].parentNode.appendChild(fin[2].cloneNode()); nar.style.animation="none";
        N0=va[2]?aro(va[2]):{l:0,r:N1.r+1.8*N1.l}; // nace en su centro
      }
      uno(copia,".v42-cycle").style.transition="color .4s ease "+T.llega+"ms"; uno(copia,".v42-cycle").style.color=uno(card,".v42-cycle").style.color;
      var pct=uno(copia,".v42-cycle-percent").firstChild, pct0=pct.nodeValue, pct1=uno(card,".v42-cycle-percent").firstChild.nodeValue;
      // Los números: de lo que ponía a lo que queda. Contando, los céntimos solo salen si los hay al empezar o al acabar.
      var dice0=cifra.textContent, dice1=uno(nuevo,".serif").textContent, paso=o.de%100||o.a%100?1:100;
      var dice=function(c){ return c<=0?dice0:c>=T.cuenta?dice1:o.texto(Math.floor(mez(o.de,o.a,sale(c/T.cuenta,T.curva))/paso)*paso,paso===1); };
      /* En esta letra cada número mide distinto y al contar temblaría el «€»: el hueco se ajusta con `word-spacing` para que el ancho
         sea el mayor de los 70 ms siguientes, suavizado; así, justo antes del golpe, el «€» se aparta y hace sitio. */
      var PASO=5, N=14, C0=-300, mide={}, tira=[], crudo=[], c, k;
      var regla=cifra.cloneNode(); regla.style.cssText="position:absolute;visibility:hidden;left:0;top:0"; cifra.parentNode.appendChild(regla);
      for(c=C0;c<=T.cuenta+300;c+=PASO){ k=dice(c); tira.push(k); if(!mide[k]){ var s=document.createElement("span"); s.textContent=k; s.style.cssText="position:absolute;white-space:nowrap"; regla.appendChild(s); mide[k]=s; } }
      Object.keys(mide).forEach(function(x){ mide[x]=mide[x].getBoundingClientRect().width/z; }); regla.remove();
      crudo=tira.map(function(x){ return mide[x]; });
      var techo=crudo.map(function(_,i){ return Math.max.apply(null,crudo.slice(i,i+N)); }), peso=[], total=0;
      for(k=0;k<N;k++){ peso.push(1-Math.cos(2*Math.PI*(k+.5)/N)); total+=peso[k]; }
      var anchos=techo.map(function(_,i){ return peso.reduce(function(a,q,j){ return a+q*techo[Math.max(0,i-j)]; },0)/total; });
      var ancho=function(c){ var i=Math.min(anchos.length-1.001,Math.max(0,(c-C0)/PASO)), k=Math.floor(i); return mez(anchos[k],anchos[k+1],i-k); };

      // ---- Posturas, un fotograma cada 1/60 s
      var anima=function(el,f){
        for(var p=[],n=Math.ceil(FIN*60/1000),i=0;i<=n;i++){ p.push(Object.assign({offset:i/n},f(FIN*i/n))); }
        var a=el.animate(p,{duration:FIN,fill:"both"}); a.pause(); anims.push(a);
      };
      var figura=g.triste?mcDespensa.triste(poses,capa,svg,bx,by,meta,T,parseFloat(getComputedStyle(card).borderBottomRightRadius)||0):null;
      if(!figura){
        var ella=function(t){ return {transform:matriz(postura(g,t)).toString()}; };
        anima(atras,ella); anima(delante,ella);
        anima(uno(atras,".ard-cola"),function(t){ return {transform:"rotate("+g.cola(t).toFixed(2)+"deg)"}; });
        anima(uno(delante,".ard-ojo"),function(t){ var k=ojo(t); return {transform:"rotate(-13.45deg) scale("+(1+.2*(1-k)).toFixed(3)+","+k.toFixed(3)+")"}; });
        // Bellota: en la mano hasta soltarla; luego vuela en arco hasta la cifra y se mete en ella.
        var e0=postura(g,T.suelta), a=matriz(e0).transformPoint(new DOMPoint(M.x,M.y)), cima=Math.min(a.y,meta.y)-g.arco, h1=a.y-cima, h2=meta.y-cima, qs=1/(1+Math.sqrt(h2/h1));
        anima(bell,function(t){
          if(t<=T.suelta) return Object.assign(ella(t),{opacity:1});
          var q=(t-T.suelta)/(T.llega-T.suelta), y=q<qs?cima+h1*Math.pow((q-qs)/qs,2):cima+h2*Math.pow((q-qs)/(1-qs),2), en=entre(t,T.llega-45,T.llega+45);
          return {opacity:(1-suave((en-.45)/.55)).toFixed(3),transform:new DOMMatrix().translate(mez(a.x,meta.x,Math.min(q,1.02)),q>1?meta.y+4*lim((q-1)/.15):y)
            .rotate(e0.r+e0.l-(e0.r?360+e0.r:0)*sale(q,2)).scale(1-.65*suave(en)).translate(-M.x,-M.y).toString()};
        });
        anima(bell.lastElementChild,function(t){ return op(.5*(1-suave((t-T.suelta)/60))); }); // la sombra de la mano
      }
      anima(uno(dentro,".btn"),function(t){ var h=suave((t+10)/70)*(1-suave((t-110)/160)); return {transform:"translateY("+(1.5*h).toFixed(2)+"px) scale("+(1-.055*h).toFixed(4)+")"}; });
      // Cifra: golpe y viaje a su sitio
      anima(cifra,function(t){ var c=t-T.llega, h=1+g.golpe*(c<=0?0:c<80?suave(c/80):1-suave((c-80)/190)), v=suave((c-T.viaje[0])/T.viaje[1]);
        return {transform:"translate("+(dx*v).toFixed(2)+"px,"+(dy*v).toFixed(2)+"px) scale("+h.toFixed(4)+")"}; });
      if(deMas) anima(deMas,function(t){ return {transform:"translateY("+(dy*suave((t-T.llega-T.viaje[0])/T.viaje[1])).toFixed(2)+"px)"}; });
      viejos.forEach(function(n){ anima(n,function(t){ return op(1-suave((t-T.llega-T.viejos[0])/T.viejos[1])); }); });
      anima(rotulo,function(t){ return op(suave((t-T.llega-300)/170)); });
      if(linea) anima(linea,function(t){ var c=t-T.llega; return {opacity:suave((c-400)/220).toFixed(3),transform:"translateY("+(7*(1-sale((c-400)/260))).toFixed(2)+"px)"}; });
      if(nar&&!va[2]) anima(nar,function(t){ return op(suave((t-T.llega-230)/90)); });
      [].forEach.call(dentro.children,function(n){ anima(n,function(t){ return op(1-suave((t-T.apaga[0])/T.apaga[1])); }); });
      sec.appendChild(capa);

      // ---- Lo que no es postura
      var poco=function(t){
        var c=t-T.llega, d=dice(c), an=suave(c/600), nn=suave((c-230)/370), u=g.triste?sale(c/T.cuenta,T.curva):entre(c,140,580), L=mez(L0,L1,an);
        if(cifra.textContent!==d) cifra.textContent=d;
        cifra.style.wordSpacing=(c>-200&&c<T.cuenta+200&&mide[d]?ancho(c)-mide[d]:0).toFixed(2)+"px";
        va[1].setAttribute("stroke-dasharray",L.toFixed(2)+" 100");
        if(nar){ nar.setAttribute("stroke-dasharray",mez(N0.l,N1.l,nn).toFixed(2)+" 100"); nar.setAttribute("transform","rotate("+mez(N0.r,N1.r,nn).toFixed(2)+" 38 38)"); }
        var p0=parseInt(pct0,10), p1=parseInt(pct1,10); pct.nodeValue=u<=0||isNaN(p0)&&u<.5?pct0:u>=1||isNaN(p0)||isNaN(p1)?pct1:String(Math.round(mez(p0,p1,u)));
        var ci=suave(entre(t,T.cierra[0],T.cierra[1])), alto=Math.round(rf.h*(1-ci)*2)/2, ti=1-suave((ci-.35)/.6);
        var tono=function(q){ return "color-mix(in srgb,var(--bellota) "+(q*ti).toFixed(2)+"%,transparent)"; };
        fr.style.height=alto+"px"; fr.style.background=tono(9); fr.style.boxShadow="inset 0 1px 0 "+tono(30);
        sec.style.paddingBottom=alto+"px"; capa.style.height=(rc.h-rf.h+alto)+"px";
        if(figura) figura(t);
      };
      poco(0);
      reloj=requestAnimationFrame(function(){
        var t0=document.timeline.currentTime; anims.forEach(function(a){ a.startTime=t0; });
        (function va(){ if(!viva) return; var t=document.timeline.currentTime-t0;
          if(t>=FIN||figura&&(document.hidden||Math.abs(sec.getBoundingClientRect().left-base.left)>1)) return corta(); // dura más: al deslizar o cambiar de pestaña se corta
          poco(Math.max(0,t)); reloj=requestAnimationFrame(va); })();
      });
    }
    return {aviso:quieto?250:T.aviso,arranca:arranca,corta:corta};
  }
  mcDespensa.pinta=pinta;
  mcDespensa.util={S:S,M:M,BELLOTA:BELLOTA,lim:lim,suave:suave,sale:sale,entre:entre,mez:mez,quieta:quieta};
  window.mcDespensa=mcDespensa;
})();
/* LA DESPENSA: las dos ardillas que no celebran (28/12/2026). La TRISTE, al tocar «Usarlos» cuando lo guardado no llega a tapar lo
   que te has pasado; la que SE GUARDA LA BELLOTA, una vez por periodo, al pasarte con la despensa vacía. Tiempos y fórmulas, los de
   los dos vídeos aprobados el 23/12/2026: no se tocan a ojo. Ella son posturas ya dibujadas, una cada 1/60 s, en un fichero por
   escena (public/despensa-<escena>.bin) que solo se baja cuando esa escena puede salir, y una vez: ni el service worker ni bundle.zip lo llevan. */
(function(){
  var u=mcDespensa.util, S=u.S, M=u.M, lim=u.lim, suave=u.suave, sale=u.sale, entre=u.entre, mez=u.mez;
  var css=document.createElement("style");
  css.textContent='.desp-guarda{box-sizing:border-box;overflow:hidden;padding:0;border-top:0;height:0;}'+
    '.desp-guarda>div{height:104px;padding:0 16px;display:flex;align-items:center;}'+
    // Por delante de la cola, que al irse la tapaba en pantallas estrechas. El borde es del color de la franja: solo se nota encima de
    // la cola, y sin él, en los temas oscuros, eran letras claras sobre blanco.
    '.desp-guarda .desp-t{z-index:6;line-height:1.4;white-space:pre-line;--borde:0 0 3px color-mix(in srgb,var(--bellota) 9%,var(--bg-2));text-shadow:var(--borde),var(--borde),var(--borde),var(--borde),var(--borde),var(--borde);}'+
    '.desp-polvo{position:absolute;border-radius:50%;opacity:0;background:radial-gradient(circle,var(--muted) 15%,transparent 68%);}';
  document.head.appendChild(css);

  /* ---- Las posturas. Formato: uint32 con lo que mide la cabecera, la cabecera JSON y las webp seguidas. `img` es [x,y,ancho,alto,desde,
     bytes] y `capas` dice qué imagen toca en cada paso (-1, ninguna). Se dibujan unas pocas por delante y se sueltan al pasar:
     todas a la vez son más de 60 MB. */
  var PASO=1000/60, LEJOS=12, paquetes={};
  function dibuja(P,k){
    if(k<0||P.fotos[k]) return;
    var d=P.img[k], f=P.fotos[k]={};
    f.lista=createImageBitmap(new Blob([new Uint8Array(P.buf,P.base+d[4],d[5])],{type:"image/webp"})).then(function(b){ if(P.fotos[k]===f) f.b=b; else b.close(); });
    f.lista.catch(function(){}); // una que no se deja dibujar no para la escena
  }
  function adelanta(P,i){
    // Cuenta como pantalla moviéndose (`mcGestoVivo`): un ensayo de los de abrir la app caía a mitad y la paraba 200 ms con la CPU a ×4.
    _mcGestoMs=performance.now();
    var quiero={}, c, j;
    for(c in P.capas) for(j=i;j<=i+LEJOS&&j<P.capas[c].length;j++) quiero[P.capas[c][j]]=1;
    for(c in P.puesta) quiero[P.puesta[c]]=1;
    for(j in P.fotos) if(!quiero[j]){ if(P.fotos[j].b) P.fotos[j].b.close(); delete P.fotos[j]; }
    for(j in quiero) dibuja(P,+j);
  }
  /* ---- De dónde salen. Con cada versión se volvían a bajar los 1,4 MB, aunque nadie se pasara del límite: van en una caché aparte que se
     llama como su contenido y no como la versión (sw.js la respeta), así que solo se bajan otra vez si cambia el dibujo. La huella
     viaja en este fichero: lo que no case (una página en su lugar, otra versión del dibujo, algo cortado) no se usa ni se guarda. */
  var SELLOS={"triste":"cf6e806102dbbee0e0630fab30be27245e7641c679f20759683df410667dbb4f","esconde":"f0c24310157d0a982f2a62b1ec14e73a3b7446e050a14f8a6dd56c95034b3690"}, CAJA="aely-dibujo-", ESPERA=60000; // los pone build-app
  function entero(n,buf){
    return crypto.subtle.digest("SHA-256",buf).then(function(h){
      var s=Array.prototype.map.call(new Uint8Array(h),function(b){ return ("0"+b.toString(16)).slice(-2); }).join("");
      if(s!==SELLOS[n]) throw new Error(n+" no es el dibujo de esta version");
      return buf;
    });
  }
  function pide(url){
    var c=new AbortController(), r=setTimeout(function(){ c.abort(); },ESPERA); // colgada a medias, no se podría volver a pedir
    return fetch(url,{signal:c.signal}).then(function(r){ if(!r.ok) throw new Error(url+" "+r.status); return r.arrayBuffer(); }).finally(function(){ clearTimeout(r); });
  }
  /* En la app instalada el paquete no los trae. La estable los pide a Pages, que deja leerlos desde otra web y está en la CSP. Los de
     una beta aún no están allí: van sueltos en su release, que no lo deja, y por eso se bajan por el lado nativo. */
  function red(n){
    var f="despensa-"+n+".bin", v="?v="+SELLOS[n].slice(0,8), h=_mcNative&&mcChannel()==="beta"&&mcNativeHttp(), pages=function(){ return pide(_mcOtaBASE+f+v).then(function(b){ return entero(n,b); }); };
    if(!_mcNative) return pide(f+v).then(function(b){ return entero(n,b); });
    if(!h) return pages();
    return h.request({url:_mcBetaBASE+f+v,method:"GET",responseType:"arraybuffer",connectTimeout:15000,readTimeout:ESPERA}).then(function(r){
      if(r.status!==200) throw new Error(n+" "+r.status); return entero(n,b64ToBuf(r.data));
    }).catch(pages);
  }
  function trae(n){
    var caja=CAJA+n+"-"+SELLOS[n].slice(0,16), clave=_mcOtaBASE+"despensa-"+n+".bin"; // https también donde la app no lo es: si no, no deja guardar
    // Sin caché (ventana privada, sin sitio) se enseña igual: solo se vuelve a bajar.
    return Promise.resolve().then(function(){ return caches.match(clave,{cacheName:caja}); }).then(function(r){ return r.arrayBuffer(); }).then(function(b){ return entero(n,b); }).catch(function(){
      return red(n).then(function(b){
        Promise.resolve().then(function(){ return caches.open(caja); }).then(function(c){ return c.put(clave,new Response(b.slice(0))); }).then(function(){ return caches.keys(); })
          .then(function(ks){ return Promise.all(ks.map(function(k){ return k!==caja&&k.indexOf(CAJA+n+"-")===0&&caches.delete(k); })); }).catch(function(){});
        return b;
      });
    });
  }
  // Trae la escena y deja dibujado el principio. Si falla, se puede volver a pedir.
  function prepara(n){
    if(typeof createImageBitmap!=="function") return Promise.reject(new Error("sin createImageBitmap"));
    var va=paquetes[n]||(paquetes[n]=trae(n).then(function(buf){
      var largo=new DataView(buf).getUint32(0,true), P=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,largo)));
      P.buf=buf; P.base=4+largo; P.fotos={}; P.puesta={}; return P;
    }));
    return va.then(function(P){
      if(P.sale) return P;
      P.puesta={}; adelanta(P,0);
      return Promise.all(Object.keys(P.fotos).map(function(k){ return P.fotos[k].lista; })).then(function(){ return paquetes[n].lista=P; });
    }).catch(function(e){ if(paquetes[n]===va) delete paquetes[n]; throw e; });
  }
  function lista(n){ return paquetes[n]&&paquetes[n].lista||null; }
  // Suelta lo dibujado; el fichero se queda. Mientras se está enseñando, solo la suelta quien la enseña (`ya`).
  function suelta(n,ya){ var P=lista(n); if(!P||P.sale&&!ya) return; for(var k in P.fotos) if(P.fotos[k].b) P.fotos[k].b.close(); P.fotos={}; P.sale=false; paquetes[n].lista=null; }
  function lienzo(P,en,bx,by){
    var c=P.caja, n=document.createElement("canvas"); n.width=Math.round((c[1]-c[0])*348); n.height=Math.round((c[3]-c[2])*348);
    n.style.cssText="position:absolute;will-change:transform;left:"+(bx+c[0]*S)+"px;top:"+(by+c[2]*S)+"px;width:"+(c[1]-c[0])*S+"px;height:"+(c[3]-c[2])*S+
      "px;transform-origin:"+(S/2-c[0]*S)+"px "+(.9326-c[2])*S+"px";
    en.appendChild(n); return n;
  }
  // Pinta el paso en su lienzo. Si aún no está dibujada, se queda la de antes: nunca un hueco.
  function pinta(P,capa,n,i){
    var k=P.capas[capa][i], f=P.fotos[k], g;
    if(k===P.puesta[capa]||k>=0&&!(f&&f.b)) return;
    g=n.getContext("2d"); g.clearRect(0,0,n.width,n.height); if(k>=0) g.drawImage(f.b,P.img[k][0],P.img[k][1]);
    P.puesta[capa]=k;
  }
  function pasoDe(P,t){ return Math.min(P.mueve.length-1,Math.max(0,Math.round(t/PASO))); }
  function bellota(svg,en,bx,by){
    var n=svg.cloneNode(true); n.style.cssText="position:absolute;inset:auto;overflow:visible;transform-origin:0 0;will-change:transform;left:"+bx+"px;top:"+by+"px;width:"+S+"px;height:"+S+"px"; en.appendChild(n); return n;
  }

  /* ---- LA TRISTE: suelta la bellota hacia la cifra, mira cómo no llega, se gira y se va despacio. `meta`, el centro de la cifra. Aquí
     va todo en el mismo fotograma, sin WAAPI: la postura es un dibujo, y con el resto por su lado la bellota se le iba de la mano. */
  mcDespensa.triste=function(P,capa,svg,bx,by,meta,T,radio){
    P.sale=true;
    var bell=bellota(svg,capa,bx,by), ella=lienzo(P,capa,bx,by);
    var encima=bellota(svg,capa,bx,by), sombra=bell.lastElementChild; encima.lastElementChild.remove(); // la misma, por delante: al soltarla no se mete detrás del hocico
    var mano=function(t){ var h=P.mano[Math.min(P.mano.length-1,pasoDe(P,t))]; return {x:h[0],y:h[1],r:h[2]}; };
    var a=mano(T.suelta), cima=Math.min(a.y,meta.y)-13, h1=a.y-cima, h2=meta.y-cima, qs=1/(1+Math.sqrt(h2/h1));
    return function(t){
        var i=pasoDe(P,t), mv=P.mueve[i], m=new DOMMatrix(), ob=1;
        adelanta(P,i); pinta(P,"ella",ella,i);
        ella.style.transform="translate("+mv[0]+"px,"+(-3*Math.max(0,1-Math.pow((t-2250)/90,2))).toFixed(2)+"px) scale("+Math.pow(mv[1],-.6).toFixed(4)+","+mv[1]+")";
        m=m.translate(-9*suave((t-345)/45)*(1-suave((t-470)/300)),0); // sale hacia fuera, para librar el hocico
        if(t<=T.suelta){ var h=mano(t); m=m.translate(h.x,h.y).rotate(h.r); }
        else{
          var v=(t-T.suelta)/(T.llega-T.suelta), q=v<1?v*(.62+.38*v):v, en=entre(t,T.llega-60,T.llega+60);
          var y=q<qs?cima+h1*Math.pow((q-qs)/qs,2):cima+h2*Math.pow((q-qs)/(1-qs),2);
          m=m.translate(mez(a.x,meta.x,Math.min(q,1.02)),q>1?meta.y+3*lim((q-1)/.15):y).rotate(a.r-(40+a.r)*suave(q)).scale(1-.65*suave(en)); ob=1-suave((en-.4)/.6);
        }
        bell.style.transform=encima.style.transform=m.translate(-M.x,-M.y).toString();
        bell.style.opacity=ob.toFixed(3); encima.style.opacity=(ob*suave((t-T.suelta)/45)).toFixed(3); sombra.style.opacity=(.5*(1-suave((t-300)/90))).toFixed(3);
        // Al irse, el borde de la tarjeta la tapa: antes no, que la cola asoma por fuera.
        capa.style.clipPath=t<2330?"inset(-220px -18px 1px -18px)":"inset(-220px 1px 1px -18px round 0 0 "+radio+"px 0)";
    };
  };

  /* ---- LA QUE SE GUARDA LA BELLOTA: la franja se abre, asoma con ella, la abraza, mira y sale corriendo. La cifra y el anillo no se
     tocan. `o`: {texto, fin}. Se pide con la escena ya lista (`prepara`), o sin ella con las animaciones reducidas. Un toque la
     salta; si Inicio se mueve de sitio (deslizar, cambiar de pestaña) o la app se va al fondo, se corta en ese fotograma. */
  var ALTO=104, G={abre:260,sube:[60,330],texto:[110,250],borra:[2020,2160],cierra:[2060,2420],salta:180};
  // Al arrancar, polvo en los pies: [ms, x, tamaño, deriva, sube]
  var POLVO=[[1255,52,15,-20,5],[1300,46,20,-27,9],[1345,55,17,-24,4],[1395,50,23,-32,10],[1440,62,17,-26,5],[1490,78,15,-22,4]];
  function pasa(v){ v=lim(v)-1; return 1+2.2*v*v*v+1.2*v*v; } // llega, se pasa un poco y vuelve
  mcDespensa.esconde=function(sec,o){
    var card=sec.querySelector(".desp"), quieto=u.quieta(), P=quieto?null:lista("esconde"), viva=true, reloj=0, capa=null, se=null;
    if(!card||!card.animate||!quieto&&!P) return null;
    var franja=document.createElement("div"); franja.className="desp-franja desp-guarda"; franja.setAttribute("role","status"); franja.setAttribute("data-testid","despensa-guarda");
    franja.innerHTML='<div><div class="desp-t"></div></div>'; var dentro=franja.firstChild, frase=dentro.firstChild; frase.textContent=o.texto;
    var z=sec.getBoundingClientRect().width/sec.offsetWidth||1, x0=sec.getBoundingClientRect().left;
    function corta(){
      if(!viva) return; viva=false;
      cancelAnimationFrame(reloj); document.removeEventListener("click",toca,true); document.removeEventListener("visibilitychange",corta);
      if(se) se.cancel(); franja.remove(); if(capa) capa.remove(); if(P) suelta("esconde",true); if(o.fin) o.fin();
    }
    var saltado=0, ahora=0;
    function toca(e){
      // Lo que se toca en la tarjeta es para saltarla; en cualquier otro sitio, el toque hace además lo suyo.
      if(card.contains(e.target)){ e.stopPropagation(); e.preventDefault(); }
      if(quieto||!ahora) corta(); else if(!saltado) saltado=ahora;
    }
    function quieta(){ return Math.abs(sec.getBoundingClientRect().left-x0)<=1; }
    if(P) P.sale=true;
    document.addEventListener("click",toca,true); document.addEventListener("visibilitychange",corta);
    card.appendChild(franja);
    if(quieto){ // Reducir movimiento: la frase y ella con su bellota, quietas; solo aparecen y se van.
      var ard=document.createElement("span"); ard.className="ard"; franja.appendChild(ard); mcDespensa.pinta(ard); franja.style.height=ALTO+"px";
      se=franja.animate([{opacity:0},{opacity:1,offset:.09},{opacity:1,offset:.91},{opacity:0}],{duration:2420,easing:"linear",fill:"both"}); se.onfinish=corta;
      (function mira(){ if(!viva) return; if(!quieta()) return corta(); reloj=requestAnimationFrame(mira); })();
      return {corta:corta};
    }
    var rs=sec.getBoundingClientRect(), rc=card.getBoundingClientRect(), w=rc.width/z, h0=rc.height/z, bx=w-1-6-S, by=h0+ALTO-1-S+6.5, radio=parseFloat(getComputedStyle(card).borderBottomRightRadius)||0;
    capa=document.createElement("div"); capa.setAttribute("aria-hidden","true"); capa.setAttribute("data-despensa","figura");
    capa.style.cssText="position:absolute;z-index:5;pointer-events:none;visibility:hidden;left:"+(rc.left-rs.left)/z+"px;top:"+(rc.top-rs.top)/z+"px;width:"+w+"px;clip-path:inset(-220px 1px 1px -18px round 0 0 "+radio+"px 0)";
    var grupo=document.createElement("div"); grupo.style.cssText="position:absolute;inset:0;will-change:transform"; capa.appendChild(grupo);
    var polvo=POLVO.map(function(p){ var n=document.createElement("i"); n.className="desp-polvo"; n.style.cssText="left:"+(bx+p[1]-p[2]/2)+"px;top:"+(by+.945*S-p[2]*.8)+"px;width:"+p[2]+"px;height:"+p[2]+"px"; grupo.appendChild(n); return n; });
    var molde=document.createElement("span"); molde.innerHTML=u.BELLOTA;
    var ella=lienzo(P,grupo,bx,by), bell=bellota(molde.firstChild,grupo,bx,by), manos=lienzo(P,grupo,bx,by); bell.lastElementChild.remove(); // las manos, por delante de la bellota
    sec.appendChild(capa);
    function pon(t){
      var i=pasoDe(P,t), mv=P.mueve[i], h=P.mano[i], salto=P.salto[i]||0, fuera=saltado?suave((t-saltado)/G.salta):0;
      var ab=sale(t/G.abre,3)*(1-suave(entre(t,G.cierra[0],G.cierra[1])))*(1-fuera), alto=Math.round(ALTO*ab*2)/2, ti=suave(ab/.35);
      var tono=function(q){ return "color-mix(in srgb,var(--bellota) "+(q*ti).toFixed(2)+"%,transparent)"; };
      franja.style.height=alto+"px"; franja.style.background=tono(9); franja.style.boxShadow="inset 0 1px 0 "+tono(30);
      frase.style.opacity=(suave(entre(t,G.texto[0],G.texto[1]))*(1-suave(entre(t,G.borra[0],G.borra[1])))*(1-lim(fuera*2))).toFixed(3);
      frase.style.transform="translateY("+(8*(1-sale(entre(t,G.texto[0],G.texto[1]+80)))).toFixed(2)+"px)";
      capa.style.visibility=t>G.sube[0]&&t<1900?"":"hidden"; capa.style.opacity=(1-lim(fuera*2)).toFixed(3); capa.style.height=(h0+alto)+"px";
      // Asoma desde abajo con la bellota.
      grupo.style.transform="translateY("+(alto-ALTO+122*(1-pasa(entre(t,G.sube[0],G.sube[1])))).toFixed(2)+"px)";
      adelanta(P,i); pinta(P,"ella",ella,i); pinta(P,"manos",manos,i);
      ella.style.transform=manos.style.transform="translate("+mv[0]+"px,"+-salto+"px) scale("+Math.pow(mv[1],-.6).toFixed(4)+","+mv[1]+")";
      bell.style.transform=new DOMMatrix().translate(h[0]+mv[0],h[1]-salto).rotate(h[2]).translate(-M.x,-M.y).toString();
      POLVO.forEach(function(p,k){
        var v=(t-p[0])/380, n=polvo[k]; n.style.opacity=v<=0||v>=1?0:(.5*suave(v/.12)*(1-suave((v-.25)/.75))).toFixed(3);
        n.style.transform="translate("+(p[3]*sale(v,2)).toFixed(2)+"px,"+(-p[4]*sale(v,2)).toFixed(2)+"px) scale("+mez(.45,1.15,sale(v,2)).toFixed(3)+")";
      });
    }
    pon(0);
    reloj=requestAnimationFrame(function(t0){
      (function va(ms){
        if(!viva) return; if(!quieta()) return corta();
        ahora=Math.max(0,ms-t0); if(ahora>=G.cierra[1]||saltado&&ahora>=saltado+G.salta) return corta();
        pon(ahora); reloj=requestAnimationFrame(va);
      })(t0);
    });
    return {corta:corta};
  };
  /* Espera a que Inicio se vea de verdad, sin la carga, una hoja o el tutorial encima y ya parado, y entonces trae la escena `n`: ni el
     arranque ni el gesto de cambiar de pestaña cargan con ella. Con ella lista, y si se sigue viendo, `empieza`. Con el PIN o la huella Inicio
     no está; y a un aviso («Presupuesto del mes agotado») le deja acabar, que sale por el mismo motivo y se pisaban.
     Si no llega o tarda más de `TARDE`, se deja para la próxima vez que se vea Inicio: saltar cuando ya se está a otra cosa sería peor.
     Lo que se quedó bajando se guarda igual. Devuelve cómo dejarlo. */
  var TARDE=8000, AVISOS=".toast,.mode-change-warning,.v4-undo-toast", esperan={};
  mcDespensa.espera=function(sec,n,empieza){
    var card=sec.querySelector(".desp"), reloj=0, viva=true, antes=null, desde=0, delante=false, duerme=false, listo=u.quieta(), fallos=0;
    esperan[n]=(esperan[n]||0)+1;
    function seVe(){
      if(document.hidden||document.getElementById("mc-load")||empieza&&document.querySelector(AVISOS)) return null;
      var r=card.getBoundingClientRect(), x=r.left+r.width/2, en=function(y,q){ var e=document.elementFromPoint(x,y); return !!e&&q.contains(e); };
      // Para empezar tiene que caber también lo que se abre debajo.
      return en(r.top+8,card)&&en(r.bottom-8,card)&&(!empieza||en(r.bottom+ALTO-8,sec.parentNode))?Math.round(r.left)+","+Math.round(r.top):null;
    }
    function mira(){
      var d=seVe(), quieto=d&&d===antes; antes=d;
      if(quieto&&listo){ if(empieza) empieza(); return para(); }
      if(quieto&&!desde&&!duerme){
        desde=performance.now();
        prepara(n).then(function(){
          if(viva&&!duerme) listo=true; else if(viva||!esperan[n]) suelta(n);
          desde=0;
        },function(){ desde=0; if(++fallos>2) duerme=true; }); // sin red: dos intentos más
      }
      if(!listo&&(duerme||desde&&performance.now()-desde>TARDE)){ duerme=true; return; }
      reloj=setTimeout(mira,350);
    }
    // Otra vez delante, tras irse de Inicio o de la app: se vuelve a intentar.
    function otra(){ clearTimeout(reloj); duerme=false; fallos=0; antes=null; if(desde) desde=performance.now(); if(viva&&delante&&!document.hidden) mira(); }
    var ojo=new IntersectionObserver(function(x){ var d=x[x.length-1].isIntersecting; if(d!==delante){ delante=d; otra(); } });
    function para(){ clearTimeout(reloj); ojo.disconnect(); document.removeEventListener("visibilitychange",otra); if(viva) esperan[n]--; viva=false; }
    ojo.observe(card); document.addEventListener("visibilitychange",otra);
    return function(){ var a=viva; para(); if(a||!empieza) suelta(n); };
  };
  mcDespensa.prepara=prepara; mcDespensa.lista=lista; mcDespensa.suelta=suelta;
})();
