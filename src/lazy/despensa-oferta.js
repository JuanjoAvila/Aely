/* LA DESPENSA: la oferta, el toque, deshacer, mantenerla al día y su franja en Inicio. Se junta con despensa.js en public/despensa.js
   (build-app) y se pide solo con el límite agotado (`DespensaPuerta`, 03-tab-dash) o con algo ya añadido (11-app-main). En el index
   van contarla y unir dos móviles, que tienen que valer siempre. El dinero se guarda al tocar; la animación va después. */
/* Lo que hay guardado, en céntimos, o null si no hay aviso que dar. `libre` ya lleva restado TODO lo gastado, también lo que
   pasa del límite: se le devuelve ese exceso para no restarlo dos veces. */
function despensaGuardado(r){
  if(r.sinPresupuesto||r.libre==null||r.presupuestoRaw<0) return null;
  return r.contra<r.presupuesto?null:Math.max(0,r.libre+r.contra-r.presupuestoRaw);
}
function despensaOferta(state, nowMs){
  if(!(state&&state.budget>0)||(state.accounts||[]).some(cuentaSinLeer)) return null;
  const r=planReparto(state,{nowMs:nowMs}), c=despensaGuardado(r);
  if(!(c>0)) return null;
  // El aviso sale en la tarjeta de Inicio: si Plan e Inicio no ven lo mismo, no se ofrece dinero.
  const b=dashboardBudgetStats(state), P=r.periodo;
  if(b.budget==null||b.periodStart!==P.startMs||!!b.cycle!==!!P.cycle||repCts(b.budget)!==r.presupuesto||repCts(b.against)!==r.contra) return null;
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
function despensaAlDia(state, nowMs){
  if(!despensaHay(state)) return state;
  const out=despensaOrden(state,nowMs), P=repPeriodo(out,nowMs), hoy=despensaMes(nowMs), f=despensaMs;
  const r=planReparto(out,{nowMs:nowMs});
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
  return Object.assign({},out,{reservaLog:despensaCon(log)});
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
  const ard=useRef(null), tocada=useRef(null), mueve=useRef(null), id=of&&of.id;
  useEffect(function(){
    if(id) mcDespensa.pinta(ard.current);
  },[id]);
  useLayoutEffect(function(){ if(hecho&&mueve.current) mueve.current.arranca(); },[hecho]);
  useEffect(function(){
    if(!hecho) return undefined;
    const sale=setTimeout(function(){ setAvisa(true); },hecho.aviso), quita=setTimeout(function(){ setHecho(null); },hecho.aviso+5000);
    return function(){ clearTimeout(sale); clearTimeout(quita); setAvisa(false); };
  },[hecho]);
  useEffect(function(){ return function(){ if(mueve.current) mueve.current.corta(); }; },[]);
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
    set(function(s){ return usarDespensa(s,o); });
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
    of&&React.createElement("div",{className:"desp-franja","data-testid":"despensa-franja"},
      React.createElement("div",{className:"desp-t"}, despensaPartes(libre>0?"desp_t":"desp_tapa",{x:React.createElement("b",null,despensaTexto(libre>0?libre:of.c))})),
      React.createElement("div",{className:"desp-s"}, libre<0?tf("desp_falta",{x:despensaTexto(libre)}):!libre?t("desp_justo"):of.masC>0?tf("desp_mas",{x:despensaTexto(of.masC)}):t("desp_s")),
      React.createElement("button",{type:"button",className:"btn btn-primary",onClick:usar}, t("desp_usar")),
      React.createElement("span",{className:"ard","aria-hidden":true,ref:ard})),
    puesto>0&&avisa&&ReactDOM.createPortal(React.createElement("div",{className:"v4-undo-toast",role:"status","data-testid":"despensa-deshacer"},
      React.createElement("span",null, tf(da>0?"desp_hecho":"desp_tapado",{x:despensaTexto(da>0?da:puesto)})),
      React.createElement("button",{type:"button",onClick:deshacer}, t("f_undo"))),document.body));
}
