/* REVISAR LA BETA (Ajustes → «Revisar esta beta»). Va fuera del index desde el 23/12/2026: solo se
   abre en el canal beta y la bajaba y la leía en cada arranque toda la familia. La pide la puerta
   `BetaReviewPanel` de 10-app-components. Aquí vive solo la pantalla: la lista, las huellas, los veredictos
   y la marca de reapertura se quedan en 10, que los usan también Ajustes y `npm run listo`. */

/* BOTÓN «PASAR A PRODUCCIÓN» (auditoría 11/12, punto 9). Subir a `main` exigía una cadena de
   avisos (aely-ios → aely → él) para algo que es UN clic suyo. Las betas pendientes son las notas
   > producción y ≤ la que corre en este móvil: `beta.yml` solo publica el bundle si su CI pasó
   entera, así que lo que ha llegado aquí ya está en verde. Sin las dos puntas numéricas no se
   lista nada: inventarse una cola sin saber qué hay en producción es peor que callar. */
var PROMOTE_URL="https://github.com/JuanjoAvila/Aely/actions/workflows/promote-beta.yml";
function betaPendientesProd(version, prodVersion){
  var base=mcVerBase(version), prod=mcVerBase(prodVersion);
  if(!/^\d+\.\d+\.\d+$/.test(base)||!/^\d+\.\d+\.\d+$/.test(prod)) return [];
  if(typeof RELEASE_NOTES==="undefined"||!RELEASE_NOTES.length) return [];
  return RELEASE_NOTES.filter(function(n){ return n&&n.v&&mcIsNewer(n.v,prod)&&!mcIsNewer(n.v,base); })
    .map(function(n){ return { v:n.v, t:rnT(n.t,"es")||"" }; });
}
/* EL APUNTADOR DE TIRONES (24/12/2026). «Al abrir se ralentiza en cualquier pantalla y a los segundos va bien»: ni el
   banco de la nube ni una traza por cable decían QUÉ trabajo era en su móvil. La beta lo apunta sola en su primera
   apertura: cada trozo de hilo de 8 ms o más (un fotograma a 120 Hz) de los 10 primeros segundos, con el nombre del
   código que corría, quién lo despertó y si había un dedo puesto. Solo nombres del código, milisegundos y momento: ni
   importes, ni comercios, ni textos; se queda en el móvil y se lee arriba del todo de esta pantalla.
   Un trozo va desde el primer aviso (dedo, fotograma, hueco, reloj o un componente que se pinta) hasta que llega un
   mensaje mandado en ese momento: el navegador lo entrega después de pintar, así que el dibujo entra en la cuenta. Lo
   que se pinta sin pasar por nuestro código (una animación de CSS) no se ve. Vive aquí y no en el index para que no
   pese a quien no lleva la beta; y con una apertura ya apuntada (5 toques) no se vuelve a poner. */
var MC_TIRON_FUNCIONES=["loadState","mcSaveRaw","mcLoadRaw","netWorthSeries","reconcileGemelosAutomaticos","mergeExpensesFromCloud","mergeExpenses","expensesFromRows","monthBudgetStats","dashboardBudgetStats","recibosSinMarcaDeMes","mcEnsayaUno","planReparto","planChargesMonth","billsGroupRows"];
// Las direcciones que pueden salir con su nombre. Cualquier otra es «red» y nada más: una dirección puede llevar datos.
var MC_TIRON_RED=["app_state","expenses","bank-sync","ingest","token","user","health","version.json","asistente.js","calendario-subs.js","chat.js","compartido.js","despensa.js","marcas.js","paneles.js","tour.js","viaje.js"];
function mcApunta(){
  var W=window, raf=W.requestAnimationFrame, ric=W.requestIdleCallback, st=W.setTimeout, ahora=function(){ return performance.now(); };
  var vivo=true, dedos=0, toques=0, telon=0, trozo=null, pila=[], lista=[], puestas=[], evento=0, vistoEv=0, num=0, ret=false, canal=new MessageChannel();
  var suma=function(n,ms){ trozo.p[n]=(trozo.p[n]||0)+ms; };
  /* Tras tocar o soltar, el navegador retiene los mensajes hasta el fotograma siguiente. Contar esa espera sacaba trozos
     de 16-20 ms donde la traza no tenía ninguno. Mientras retiene (`ret`) el trozo acaba en lo último que corrió (`u`), y lo
     que venga más de 1 ms después es otro trozo. */
  var abre=function(quien,toca){
    if(ret&&trozo&&!pila.length&&(quien||!evento)&&ahora()-trozo.u>1) cierra();
    if(!trozo){ trozo={a:ahora(),u:ahora(),q:[],p:{},vistos:0,r0:0,r1:0,v0:0,v1:0,dedo:false}; canal.port2.postMessage(trozo.id=++num); }
    if(toca){ ret=true; trozo.u=ahora(); } else if(/^[fd]|^ro/.test(quien)) ret=false;   // fotograma, dedo que se mueve o rodar
    if(quien&&trozo.q.indexOf(quien)<0) trozo.q.push(quien);
    if(dedos) trozo.dedo=true;
  };
  canal.port1.onmessage=function(e){ if(trozo&&trozo.id===e.data) cierra(); };
  var cierra=function(){
    var z=trozo, d=(ret?z.u:ahora())-z.a;
    if(d>=8&&vivo&&lista.length<240){
      // Lo de React entre componente y componente no lleva nombre de nadie: es el rato que va del primero al último menos ellos.
      var re=z.r1-z.r0-(z.v1-z.v0); if(re>0) suma("React",re);
      var con=0, p={}; Object.keys(z.p).forEach(function(k){ con+=z.p[k]; if(z.p[k]>=.5) p[k]=+z.p[k].toFixed(1); });
      if(d-con>=.5) p.dibujo=+(d-con).toFixed(1);
      var tab=document.querySelector(".botnav-tab.active");
      lista.push([Math.round(z.a),+d.toFixed(1),z.dedo?1:0,z.q.length?z.q.join("+"):"react",tab&&tab.getAttribute("data-tour")||"",p]);
    }
    trozo=null;
  };
  // Tiempo propio de cada nombre: lo que gasta el de dentro no se le cuenta también al de fuera.
  var corre=function(nombre,quien,f,yo,args,nuevo){
    var hace=function(){ return nuevo?Reflect.construct(f,args):f.apply(yo,args); };
    if(!vivo) return hace();
    abre(quien);
    var z=trozo, m={dentro:0}, a=ahora(), base=!pila.length;
    if(base&&!quien&&!z.r0){ z.r0=a; z.v0=z.vistos; }
    pila.push(m);
    try{ return hace(); }
    finally{
      pila.pop(); var b=ahora(), d=b-a;
      if(trozo===z&&z){
        z.u=b;
        suma(nombre,d-m.dentro);
        if(base){ z.vistos+=d; if(!quien){ z.r1=b; z.v1=z.vistos; } } else pila[pila.length-1].dentro+=d;
      }
    }
  };
  var envuelve=function(f,quien){ return typeof f!=="function"?f:function(){ return corre(quien+(f.name?" "+f.name:""),quien,f,this,arguments); }; };
  W.requestAnimationFrame=function(f){ return raf.call(W,envuelve(f,"fotograma")); };
  if(ric) W.requestIdleCallback=function(f,o){ return ric.call(W,envuelve(f,"hueco"),o); };
  W.setTimeout=function(f){ var a=[].slice.call(arguments); a[0]=envuelve(f,"reloj"); return st.apply(W,a); };
  /* Los componentes se quedan envueltos para siempre: devolverles su función de antes sería OTRO componente para React y
     desmontaría la app entera a los diez segundos. Pasado el rato, el envoltorio solo mira una bandera. Las clases no se tocan. */
  Object.keys(W).forEach(function(n){
    var comp=/^[A-Z][a-z]/.test(n), f;
    if(!comp&&MC_TIRON_FUNCIONES.indexOf(n)<0) return;
    f=W[n];
    if(typeof f!=="function"||f.prototype&&f.prototype.isReactComponent) return;
    var g=function(){ return corre(n,"",f,this,arguments,new.target); };
    Object.assign(g,f); g.prototype=f.prototype; W[n]=g;
    if(!comp) puestas.push([n,g,f]);
  });
  // El dedo: el aviso entra por la ventana antes que nadie y sale por ella el último; en medio, el gesto.
  var entra=function(e){
    var toca=!/move|scroll/.test(e.type);
    if(e.type==="touchstart") toques++;
    if(e.touches) dedos=e.touches.length;
    abre(e.type==="scroll"?"rodar":"dedo",toca); evento=ahora(); vistoEv=trozo.vistos;
    if(toca) raf.call(W,function(){ if(vivo) abre("fotograma"); });   // el fotograma de después, aunque no lleve código nuestro
  };
  var sale=function(){
    if(!evento||!trozo) return;
    var d=ahora()-evento-(trozo.vistos-vistoEv);
    if(trozo.r0>=evento) d-=trozo.r1-trozo.r0-(trozo.v1-trozo.v0);   // React contestó dentro del propio aviso: ya va en lo suyo
    evento=0; trozo.u=ahora();
    if(d>0){ suma("gesto",d); trozo.vistos+=d; }
  };
  var tipos=["touchstart","touchmove","touchend","touchcancel","click"], op={capture:true,passive:true};
  tipos.concat("scroll").forEach(function(k){ W.addEventListener(k,entra,op); });
  tipos.forEach(function(k){ W.addEventListener(k,sale,{passive:true}); });
  var acaba=function(){
    if(!vivo) return; vivo=false;
    var fin=ahora();
    W.requestAnimationFrame=raf; if(ric) W.requestIdleCallback=ric; W.setTimeout=st;
    puestas.forEach(function(x){ if(W[x[0]]===x[1]) W[x[0]]=x[2]; });
    tipos.concat("scroll").forEach(function(k){ W.removeEventListener(k,entra,op); W.removeEventListener(k,sale); });
    document.removeEventListener("visibilitychange",oculta);
    if(!telon) return;
    var guarda=function(){ try{
      var v=CONFIG.APP_VERSION, antes=mcTironesLee();
      if(antes&&antes.v===v&&antes.n>=toques) return;
      // Quién lo despertó, si nadie avisó: una respuesta de la red que acababa de llegar. Con nombre solo si está en la lista.
      var red=performance.getEntriesByType("resource");
      lista.forEach(function(x){
        if(x[3]!=="react") return;
        var r=red.filter(function(q){ return q.responseEnd>0&&q.responseEnd<=x[0]+2&&q.responseEnd>x[0]-60; }).pop();
        if(r){ var f=r.name.split("?")[0].split("/").pop(); x[3]="red"+(MC_TIRON_RED.indexOf(f)<0?"":" "+f); }
      });
      lista.forEach(function(x){ x[0]=Math.round(x[0]-telon); });
      localStorage.setItem("_mcTirones",JSON.stringify({v:v,h:Date.now(),t:Math.round(telon),s:Math.round(Math.min(10000,fin-telon)),n:toques,c:lista}));
      if(toques>=5) localStorage.setItem("_mcTironesV",v);
    }catch(e){} };
    if(ric) ric.call(W,guarda,{timeout:3000}); else st.call(W,guarda,200);
  };
  var oculta=function(){ if(document.hidden) acaba(); };
  document.addEventListener("visibilitychange",oculta);
  W.addEventListener("mc-splash-gone",function(){ telon=ahora(); st.call(W,acaba,10000); },{once:true});
  st.call(W,acaba,25000);
}
function mcTironesLee(){ try{ var x=JSON.parse(localStorage.getItem("_mcTirones")); return x&&Array.isArray(x.c)?x:null; }catch(e){ return null; } }
/* Lo apuntado, para UNA captura: por eso va en letra pequeña y sin nada que desplegar dentro. */
function TironesTarjeta(){
  const [x,setX]=useState(mcTironesLee);
  if(!x) return null;
  const F=1000/120, n1=function(v){ return (Math.round(v*10)/10).toFixed(1).replace(".",","); };
  const seg=[0,0,0,0,0,0,0,0,0,0], nom={}, por={}, dedo=[0,0], antes=[0,0];
  x.c.forEach(function(c){
    if(c[0]<0){ antes[0]++; antes[1]+=c[1]; return; }
    seg[Math.min(9,Math.floor(c[0]/1000))]+=c[1]/F; dedo[c[2]]+=c[1]/F;
    const q=por[c[3]]||(por[c[3]]=[0,0]); q[0]++; q[1]+=c[1];
    Object.keys(c[5]).forEach(function(k){ const a=nom[k]||(nom[k]=[0,0,0]); a[0]+=c[5][k]; a[1]++; a[2]=Math.max(a[2],c[5][k]); });
  });
  const orden=function(o,i){ return Object.keys(o).sort(function(a,b){ return o[b][i]-o[a][i]; }); };
  const peores=x.c.filter(function(c){ return c[0]>=0; }).sort(function(a,b){ return b[1]-a[1]; }).slice(0,9);
  const linea=function(k,txt,fuerte){ return React.createElement("div",{key:k,style:{color:fuerte?"var(--text)":"var(--muted)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:fuerte===2?"nowrap":"normal"}},txt); };
  const titulo=function(txt){ return React.createElement("div",{style:{fontWeight:800,color:"var(--text)",marginTop:6}},txt); };
  return React.createElement("div",{"data-testid":"beta-tirones",style:{fontSize:10.5,lineHeight:1.4,marginBottom:14,padding:"10px 12px",borderRadius:14,background:"var(--surface-2)",border:"1px solid var(--line-soft)",fontVariantNumeric:"tabular-nums"}},
    React.createElement("div",{style:{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}},
      React.createElement("b",{style:{fontSize:12.5}},"⏱ Primeros "+Math.round(x.s/1000)+" s · v"+x.v+" · "+new Date(x.h).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"})),
      React.createElement("button",{className:"chip",style:{fontSize:10.5,padding:"3px 9px"},onClick:function(){ try{ localStorage.removeItem("_mcTirones"); localStorage.removeItem("_mcTironesV"); }catch(e){} setX(null); }},"Medir otra vez")),
    linea("r","Saltos: "+n1(dedo[1])+" con dedo, "+n1(dedo[0])+" sin dedo · "+x.n+" toques · telón a "+n1(x.t/1000)+" s (antes, "+antes[0]+" trozos, "+Math.round(antes[1])+" ms)",1),
    linea("s","Por segundo: "+seg.map(function(v){ return Math.round(v); }).join(" · "),1),
    titulo("Qué corría (ms en total · veces · el peor)"),
    React.createElement("div",{style:{display:"grid",gridTemplateColumns:"1fr 1fr",columnGap:10}},
      orden(nom,0).slice(0,16).map(function(k){ return linea(k,Math.round(nom[k][0])+" · "+nom[k][1]+" · "+Math.round(nom[k][2])+" "+k,2); })),
    titulo("Quién lo despierta (trozos · ms)"),
    linea("q",orden(por,1).slice(0,8).map(function(k){ return k+" "+por[k][0]+" · "+Math.round(por[k][1]); }).join("  |  ")),
    titulo("Los peores"),
    peores.map(function(c,i){ return linea(i,n1(c[0]/1000)+" s · "+Math.round(c[1])+" ms · "+(c[2]?"dedo":"sin dedo")+" · "+c[3]+" · "+c[4]+": "+Object.keys(c[5]).sort(function(a,b){ return c[5][b]-c[5][a]; }).slice(0,3).map(function(k){ return k+" "+Math.round(c[5][k]); }).join(", ")); }));
}
function BetaReviewHoja({onClose, showToast}){
  /* Cerrar A PROPÓSITO borra la marca; que la app se muera por detrás, no. Esa es toda la
     diferencia entre «he terminado» y «he salido a probar». */
  const cerrarDeVerdad=function(){ gestoReal.current=null; betaOlvidarVuelta(); if(onClose) onClose(); };
  useBackClose(true, cerrarDeVerdad);
  const wrapRef=useRef(null);
  const scrollPuesto=useRef(false);
  // 15/9: NO setItem al montar — la reapertura automática no debe renovar las 2 h.
  /* ⚠ Y EL SCROLL SOLO NO ES INTERACCIÓN (review 16/9). Devolverlo a la misma altura hace
     `scrollTop=y`, y eso dispara `scroll` igual que si hubiera arrastrado el dedo. Con el
     `betaMarcarAbierto()` colgado del scroll a secas, CADA reapertura automática renovaba la
     marca y borraba `_betaPanelReabierto` — el mismo bucle de su rechazo de 4.24.2, solo que por
     la otra puerta. Verificado con `beta-panel-reopen`: la marca cambiaba sola al restaurar.
     Ahora la renueva el DEDO (`pointerdown`); el scroll posterior (inercia) la mantiene viva
     mientras lee, pero un scroll sin gesto previo no cuenta. */
  const gestoReal=useRef(false);
  const tocar=function(){ gestoReal.current=true; betaMarcarAbierto(); };
  const recordarScroll=function(){
    // El último scroll del desmontaje llega después de ‹ Ajustes en algunos WebView. `null` es
    // terminal: cerrar a propósito no puede volver a sembrar la marca que acaba de borrar.
    if(gestoReal.current===null) return;
    const el=wrapRef.current; if(!el) return;
    try{ localStorage.setItem(BETA_SCROLL_KEY, String(el.scrollTop)); }catch(e){}
    if(gestoReal.current) betaMarcarAbierto();
  };
  const prod=useProdVersion();
  const [notesReady,setNotesReady]=useState(RELEASE_NOTES&&RELEASE_NOTES.length?1:0);
  useEffect(function(){
    var alive=true;
    ensureReleaseNotes().then(function(){ if(alive) setNotesReady(function(n){ return n+1; }); });
    return function(){ alive=false; };
  },[]);
  const proofMissing=window._mcProdDeliveryChecked===false;
  const pack=notesReady&&!proofMissing?betaChecklist(CONFIG.APP_VERSION, prod, window._mcProdApk):{ v:mcVerBase(CONFIG.APP_VERSION), t:"", items:[], tandas:[] };
  const yaEnProd=(proofMissing||!notesReady||!RELEASE_NOTES.length||!prod||!/^\d+\.\d+\.\d+$/.test(mcVerBase(CONFIG.APP_VERSION)))
    ? null
    : (!pack.tandas.length && !mcIsNewer(mcVerBase(CONFIG.APP_VERSION), prod) ? prod : false);
  // La clave por compilación conserva el formato antiguo; la herencia se decide por huella.
  // Repetir un texto en otra tanda no debe apropiarse de su marca o de su comentario.
  const pendientesProd=notesReady&&!proofMissing?betaPendientesProd(CONFIG.APP_VERSION, prod):[];
  const storeKey="_betaReview_"+CONFIG.APP_VERSION;
  const okKey="_betaReviewOk";
  const notaKey="_betaReviewNotas";   // Formato antiguo para rescate compatible, no identifica la tanda.
  const heredarOk=function(){ return betaStoredMarks(pack,true); };
  // El ledger por huella/índice manda; el legado solo se lee si el alcance sigue compatible.
  const heredarNotas=function(){ return betaScopedMarks(pack,store.get(notaKey)||{},false,"notes",true); };
  // {i: "ok" | "ko" | "na"} + notas de los que fallan. Lo heredado va DEBAJO de lo marcado en esta
  // compilación: si ya has tocado algo aquí, manda lo tuyo. (Con `||` en vez de mezcla, haber
  // marcado una sola casilla en esta beta apagaba la herencia entera.)
  const [marks,setMarks]=useState(function(){ return Object.assign(heredarOk(), betaScopedMarks(pack,store.get(storeKey)||{},true)); });
  const [notes,setNotes]=useState(function(){ return Object.assign(heredarNotas(), betaScopedMarks(pack,store.get(storeKey+"_n")||{},true,"notes")); });
  const [busy,setBusy]=useState(false);
  // Veredicto POR TANDA: {idTanda: "approved"|"rejected"}. Antes era uno solo para toda la beta,
  // y con varias cosas en vuelo eso obliga a esperar a la más lenta para subir la más rápida.
  const [sent,setSent]=useState(function(){ return betaSavedVerdicts(pack); });
  // Lo aprobado ocupa solo su cabecera; abrirlo para consultar nunca cambia el veredicto.
  // Va por huella: el id cambia al llegar la versión de producción, y la tanda abierta se replegaba sola.
  const [expanded,setExpanded]=useState({});
  /* UNO A UNO DENTRO DE LA TANDA (petición suya 2026-09-10, y no era una petición de estilo:
     «si estoy haciendo pruebas en 1, no quiero tener que bajar hasta abajo del todo para dar la
     siguiente y así sucesivamente porque si tiene 5 para probar en 1 tanda y tengo que estar
     leyendo porque no me lo aprendo todo de memoria, te lo juro que me muero»).
     El punto marcado se ENCOGE a una línea y el siguiente sin marcar se trae solo a la vista, así
     que la lista mengua según prueba y el botón de aprobar sube hacia él en vez de huir.
     ⚠ Un ✗ NUNCA se encoge: debajo tiene el «¿qué pasa exactamente?», y esconderlo sería tragarse
     lo único que hace útil un rechazo. `itemOpen` guarda solo lo que él abre A MANO para repasar,
     que manda sobre la regla automática. */
  const [itemOpen,setItemOpen]=useState({});
  const itemRefs=useRef({});
  // Pages responde después de montar el panel. Al llegar las tandas antiguas, recuperar
  // también sus marcas y partes; el primer useState solo conocía la versión más reciente.
  useEffect(function(){
    setMarks(Object.assign(heredarOk(),betaScopedMarks(pack,store.get(storeKey)||{},true)));
    setNotes(Object.assign(heredarNotas(),betaScopedMarks(pack,store.get(storeKey+"_n")||{},true,"notes")));
    setSent(betaSavedVerdicts(pack));
  },[JSON.stringify(pack.tandas)]);
  /* Devolverlo a la MISMA altura, y solo una vez. Va atado a que las tandas estén pintadas y no
     al montaje: las notas viejas llegan de Pages después, y restaurar antes deja el scroll a
     media página o a cero porque todavía no hay contenido que recorrer. */
  useEffect(function(){
    if(scrollPuesto.current || !wrapRef.current || !pack.items.length) return;
    var y=0;
    try{ y=parseInt(localStorage.getItem(BETA_SCROLL_KEY)||"0",10)||0; }catch(e){}
    scrollPuesto.current=true;
    if(y>0) requestAnimationFrame(function(){ if(wrapRef.current) wrapRef.current.scrollTop=y; });
  },[JSON.stringify(pack.tandas), pack.items.length]);
  // Cuántos venían ya marcados de compilaciones anteriores, para decírselo en vez de que parezca
  // que el panel se ha inventado unos ✓ que él no ha puesto en esta ronda.
  // Se separan los ✓/«no probable» de los ✗: el aviso de arriba no puede decir «los diste por
  // buenos» de una cruz, y las cruces heredadas además se señalan una a una (viene de antes →
  // compruébalo), que es la diferencia entre ahorrarle trabajo y mentirle.
  const heredadas=useRef((function(){ var h=heredarOk(), propias=store.get(storeKey)||{}, buenos=0, ko={}, archived={}, cursor=0;
    pack.tandas.forEach(function(g){g.items.forEach(function(){if(g.referenciaHistorica)archived[cursor]=true;cursor++;});});
    Object.keys(h).forEach(function(i){ if(archived[i]||propias[i]!==undefined) return; if(h[i]==="ko") ko[i]=true; else buenos++; });
    return {buenos:buenos, ko:ko, nKo:Object.keys(ko).length}; })());
  const heredados=useRef(heredadas.current.buenos);
  const save=function(m,n){ store.set(storeKey,m); if(n) store.set(storeKey+"_n",n); };
  const recordarOk=function(m,n){
    var prev=store.get(okKey)||{};
    var ids=store.get("_betaMarksHuella")||{}, i=0, historicalItems={};
    pack.tandas.forEach(function(g){if(g.referenciaHistorica)g.items.forEach(function(it){historicalItems[it]=true;});});
    // Un texto legado puede repetirse: el punto nuevo usa su ledger propio sin sobrescribir el archivo.
    pack.tandas.forEach(function(g){ g.items.forEach(function(it){
      if(!g.referenciaHistorica&&!historicalItems[it]){if(m[i]) ids[it]=g.huella; else delete ids[it];}
      i++;
    }); });
    store.set("_betaMarksHuella",ids);
    pack.items.forEach(function(it,i){
      if(historicalItems[it])return;
      if(m[i]==="ok"||m[i]==="na"||m[i]==="ko") prev[it]=m[i]; else delete prev[it];
    });
    store.set(okKey,prev);
    betaRememberMarks(pack,m,n===undefined?notes:n);
  };
  // También se mantiene el formato antiguo; setNote guarda primero la nota con su huella.
  // Guardar al escribir evita perder la frase si Android mata la app antes de enviarla.
  const recordarNota=function(i,txt){
    var prev=store.get(notaKey)||{};
    var it=pack.items[i]; if(it==null) return;
    if(pack.tandas.some(function(g){return g.referenciaHistorica&&g.items.indexOf(it)>=0;}))return;
    if(txt&&txt.trim()) prev[it]=txt; else delete prev[it];
    store.set(notaKey,prev);
  };
  /* Traer el siguiente punto sin probar a la vista. Se hace por `ref` y no por id de DOM porque
     el panel se remonta al llegar las tandas viejas de Pages y los ids se repetirían.
     `block:"center"` a propósito: con `start` el punto queda pegado al borde de arriba y en el
     móvil se lo come la barra de estado. Si ya no queda ninguno sin probar, se lleva al botón de
     veredicto de esa tanda — que es justo el momento en que él quiere llegar abajo. */
  const traerALaVista=function(el){
    if(!el||!el.scrollIntoView) return;
    try{ el.scrollIntoView({behavior:"smooth",block:"center"}); }catch(e){ try{ el.scrollIntoView(); }catch(e2){} }
  };
  const mark=function(i,v,g){
    betaMarcarAbierto();   // tocar un punto = interacción real (15/9)
    setMarks(function(p){ const m=Object.assign({},p); if(m[i]===v) delete m[i]; else m[i]=v; save(m,null); recordarOk(m);
      // Quitar el ✗ se lleva su comentario: si ya no falla, la nota es ruido en el parte siguiente.
      if(m[i]!=="ko") recordarNota(i,"");
      /* Solo se avanza cuando el punto queda RESUELTO y encogido (✓ o «no lo puedo probar»).
         Con un ✗ se queda donde está: tiene que escribir qué falla. Y al DESmarcar tampoco se
         mueve nada, porque desmarcar es volver atrás a mirar algo. */
      if(g && (m[i]==="ok"||m[i]==="na")){
        var sig=null;
        for(var k=0;k<g.idx.length;k++){ var j=g.idx[k]; if(j!==i && !m[j]){ sig=j; break; } }
        var clave=sig!==null ? sig : "fin-"+g.id;
        // El ref se lee DENTRO del timeout: antes de repintar, el nodo del punto que se encoge
        // todavía ocupa su altura vieja y el scroll caería en el sitio equivocado.
        setTimeout(function(){ traerALaVista(itemRefs.current[clave]); },90);
      }
      return m; });
  };
  const setNote=function(i,txt){
    betaMarcarAbierto();   // escribir nota = interacción real (15/9)
    setNotes(function(p){ const n=Object.assign({},p); n[i]=txt; store.set(storeKey+"_n",n); betaRememberMarks(pack,marks,n); recordarNota(i,txt); return n; });
  };

  // La vista usa índices globales. El guardado los convierte a índices de cada tanda:
  // mover otra fila o repetir su texto no mezcla las comprobaciones ya hechas.
  const grupos=(function(){
    var out=[], i=0;
    (pack.tandas||[]).forEach(function(g){
      var idx=g.items.map(function(){ return i++; });
      out.push(Object.assign({},g,{idx:idx}));
    });
    return out;
  })();
  const cuenta=function(idx){
    var r={ok:0,ko:0,na:0};
    idx.forEach(function(i){ var m=marks[i]; if(m==="ok")r.ok++; else if(m==="ko")r.ko++; else if(m==="na")r.na++; });
    r.pend=idx.length-r.ok-r.ko-r.na;
    return r;
  };
  // No se reindexa el ledger: sólo los puntos activos intervienen en el progreso de esta revisión.
  const activos=[];
  grupos.forEach(function(g){if(!g.referenciaHistorica)activos.push.apply(activos,g.idx);});
  const total=activos.length;
  const ok=activos.filter(function(i){ return marks[i]==="ok"; }).length;
  const ko=activos.filter(function(i){ return marks[i]==="ko"; }).length;
  // «No se puede probar» (petición suya 2026-07-26): hay cosas que no dependen de él —que llegue
  // la nómina, que el banco mande una notificación, un icono que solo se ve con la APK instalada—
  // y no tenían casilla. Al no poder marcarlas, contaban como pendientes y BLOQUEABAN el aprobar,
  // así que o mentía marcando «va bien» o la beta se quedaba sin veredicto. Esto NO bloquea.
  const na=activos.filter(function(i){ return marks[i]==="na"; }).length;

  /* EL VEREDICTO DICE TAMBIÉN QUÉ APK LLEVABA PUESTA (2026-07-26).
     El veredicto ya viajaba con la versión web (4.12.0.27), pero no con el `versionCode` del APK,
     y eso costó una sesión entera: «en deudas sigue igual» con los arreglos ya publicados, sin
     forma de saber si los tenía puestos —esa noche salieron seis betas seguidas— ni si el fallo
     era nativo (el icono) o web. Ahora lo dice el propio parte, y nadie tiene que preguntar. */
  const [apkCode,setApkCode]=useState(null);
  useEffect(function(){
    const nat=natPlugin();
    if(!nat||!nat.appInfo) return;
    Promise.resolve(nat.appInfo()).then(function(info){
      if(info&&info.versionCode!=null) setApkCode(String(info.versionCode));
    }).catch(function(){});
  },[]);
  /* EL VEREDICTO ES DE UNA TANDA, NO DE LA BETA ENTERA.
     El parte lleva el `id` de la tanda para que quien promociona sepa QUÉ subir: con varias cosas
     en vuelo, «aprobada» a secas no dice nada. `scripts/errores.mjs --kind=beta` las enseña una
     por línea. Cuando una versión no declara tandas, el id es "todo" y el parte queda igual que
     siempre — el histórico de veredictos se sigue leyendo sin cambiar nada. */
  const enviar=function(g, verdict){
    if(busy||g.referenciaHistorica) return;
    setBusy(true);
    const c=cuenta(g.idx);
    const fallos=g.idx.map(function(i,j){ return marks[i]==="ko" ? {item:g.items[j].slice(0,140), nota:(notes[i]||"").slice(0,300)} : null; }).filter(Boolean);
    const conApk=CONFIG.APP_VERSION+(apkCode?" (APK "+apkCode+")":"");
    const etiq=g.t?(" ["+g.id+"] "+g.t):"";
    const payload={
      verdict:verdict, version:CONFIG.APP_VERSION, apk:apkCode, notas:pack.v,
      tanda:g.id, tandaTitulo:g.t||null, huella:g.huella,
      probados:c.ok, fallos:c.ko, sinProbar:c.pend, noProbable:c.na, heredados:heredados.current,
      noProbables:g.idx.map(function(i,j){ return marks[i]==="na" ? g.items[j].slice(0,140) : null; }).filter(Boolean),
      detalle:fallos,
      summary:(verdict==="approved" ? "✅ APROBADA " : verdict==="revoked"?"↺ RETIRADA ":"⛔ RECHAZADA ")+conApk+etiq+
        " · "+c.ok+" ok / "+c.ko+" fallo(s) / "+c.pend+" sin probar"+(c.na?" / "+c.na+" no probable(s)":"")+
        (fallos.length? " · "+fallos.map(function(f){ return f.nota||f.item; }).join(" | ") : "")
    };
    cloud.betaReport(payload)
      .then(function(){
        setSent(function(p){
          const n=Object.assign({},p); n[g.id]=verdict==="revoked"?null:verdict;
          const saved=Object.assign({},store.get(storeKey+"_v")||{},n);
          grupos.forEach(function(x){
            if(!saved["h:"+x.huella] && /^(approved|rejected)$/.test(p[x.id]||"")) saved["h:"+x.huella]={verdict:p[x.id],at:0};
          });
          saved["h:"+g.huella]={verdict:verdict,at:Date.now()}; saved._h=1;
          store.set(storeKey+"_v",saved);   // no retirar el OK local si el servidor rechaza la retirada
          /* 15/9: si ya no quedan tandas sin veredicto en esta compilación, no reabrir Ajustes. */
          var activeGroups=grupos.filter(function(x){return !x.referenciaHistorica;});
          var ids=activeGroups.length ? activeGroups.map(function(x){ return x.id; }) : ["todo"];
          var todas=ids.every(function(id){ return n[id]==="approved"||n[id]==="rejected"; });
          // El scroll pendiente de este gesto no debe reabrir una revisión ya terminada.
          if(todas){ gestoReal.current=false; betaOlvidarVuelta(); }
          return n;
        });
        // Encoger SIEMPRE al enviar, apruebe o rechace. Dejar la rechazada abierta era lo que le
        // obligaba a bajar por encima de una tanda ya juzgada para llegar a la siguiente.
        setExpanded(function(p){ return Object.assign({},p,{[g.id]:verdict==="revoked"}); });
        showToast(verdict==="approved"?"✅ Aprobada · queda registrado":verdict==="revoked"?t("beta_revoked"):"⛔ Enviado · no se sube");
      })
      // El código y no el mensaje: el texto crudo del error puede traer datos de la petición y este
      // aviso acaba en capturas que se comparten (revisión externa 234).
      .catch(function(e){ showToast("✕ No se pudo enviar · "+mcLogCode(e)); })
      .finally(function(){ setBusy(false); });
  };

  const wrap={position:"fixed",inset:0,zIndex:96,overflowY:"auto",background:"var(--bg)",color:"var(--text)",padding:"calc(var(--safe-top) + 18px) 18px calc(var(--safe-bottom) + 28px)",fontFamily:"'Manrope',sans-serif"};
  const inner={maxWidth:480,margin:"0 auto"};
  const btn=function(on,color){ return {flex:1,background:on?color:"var(--surface-2)",color:on?"var(--on-mint)":"var(--text)",
    border:on?"none":"1px solid var(--line)",borderRadius:12,padding:"9px 6px",fontSize:13,fontWeight:800,cursor:"pointer"}; };

  return React.createElement("div",{style:wrap,className:"beta-review",ref:wrapRef,onScroll:recordarScroll,onPointerDown:tocar},
    React.createElement("div",{style:inner},
    React.createElement(SubPushHead,{onBack:cerrarDeVerdad,title:"🧪 Revisar la beta"}),
    React.createElement(TironesTarjeta),
    // Y a la vista, no solo en el parte: si un fallo es del icono o del instalador, lo primero que
    // hay que saber es qué APK lleva puesta — y hasta ahora aquí solo salía la versión web.
    React.createElement("div",{style:{color:"var(--muted)",fontSize:13,lineHeight:1.5,marginBottom:4}},
      "v"+CONFIG.APP_VERSION+(apkCode?" · APK "+apkCode:"")+(pack.t?" · "+pack.t:"")),
    React.createElement("div",{style:{color:"var(--muted-2)",fontSize:12,lineHeight:1.5,marginBottom:14}},
      yaEnProd
        ? "Esta versión ya está en producción, así que no hay nada pendiente ni hace falta aprobarla otra vez."
        : t("beta_review_intro")),
    // YA ESTÁ EN PRODUCCIÓN → no se pide veredicto (2026-07-28). Promocionar ES aprobar: pedirle
    // que apruebe otra vez lo que él mismo subió hace horas es ruido, y encima ruido que parece
    // trabajo pendiente cada vez que abre Ajustes.
    yaEnProd && React.createElement("div",{style:{fontSize:13,lineHeight:1.55,marginBottom:14,padding:"12px 14px",borderRadius:14,
      background:"var(--surface-2)",color:"var(--text)",border:"1px solid var(--mint-dim)"}},
      React.createElement("b",null,"✅ Ya está en producción"),
      React.createElement("div",{style:{color:"var(--muted)",marginTop:4}},
        "La v"+yaEnProd+" es la que tienen ahora tu padre y tu pareja. Esta beta ya pasó por aquí.")),
    // UN botón para todas: el promote sin `tandas` sube `beta` entera, que ya lleva todas las
    // pendientes. Es un enlace al workflow y no una llamada: lanzarlo desde aquí pediría un token
    // de escritura en el cliente de un repo público (ver la cabecera de promote-beta.yml). GitHub
    // pide escribir SUBIR al lanzarlo, que es la confirmación que ya existía.
    !yaEnProd && pendientesProd.length>0 && React.createElement("div",{"data-testid":"beta-promote",style:{fontSize:13,lineHeight:1.55,marginBottom:14,padding:"12px 14px",borderRadius:14,
      background:"var(--surface-2)",color:"var(--text)",border:"1px solid var(--line-soft)"}},
      React.createElement("b",null,"🚀 Pendiente de pasar a producción"),
      React.createElement("div",{style:{color:"var(--muted)",marginTop:4,marginBottom:10}},
        pendientesProd.map(function(n){ return React.createElement("div",{key:n.v},"v"+n.v+(n.t?" · "+n.t:"")); })),
      React.createElement("a",{className:"btn btn-primary",href:PROMOTE_URL,target:"_blank",rel:"noopener noreferrer",
        style:{display:"block",textAlign:"center",textDecoration:"none"}},
        pendientesProd.length===1?"Pasar a producción":"Pasar las "+pendientesProd.length+" a producción")),
    (heredados.current>0||heredadas.current.nKo>0) && !yaEnProd && React.createElement("div",{style:{fontSize:12,lineHeight:1.5,marginBottom:14,padding:"9px 12px",borderRadius:12,
      background:"var(--surface-2)",color:"var(--muted)",border:"1px solid var(--line-soft)"}},
      heredados.current>0 && React.createElement("div",null,
        "✓ "+heredados.current+(heredados.current===1?" punto viene ya marcado":" puntos vienen ya marcados")+
        " porque los diste por buenos en una compilación anterior y su texto no ha cambiado. No hace falta repetirlos; si quieres, tócalos para desmarcar."),
      heredadas.current.nKo>0 && React.createElement("div",{style:{marginTop:heredados.current>0?7:0,color:"var(--coral)"}},
        "✗ "+heredadas.current.nKo+(heredadas.current.nKo===1?" fallo que marcaste antes sigue aquí, con lo que escribiste":" fallos que marcaste antes siguen aquí, con lo que escribiste")+
        ". No hace falta que lo vuelvas a teclear: si esta compilación lo arregla, tócalo y ponlo en ✓.")),

    // Progreso
    !yaEnProd && total>0 && React.createElement("div",{"data-testid":"beta-active-progress",style:{display:"flex",gap:10,alignItems:"center",marginBottom:14}},
      React.createElement("div",{style:{flex:1,height:8,borderRadius:8,background:"var(--surface-2)",overflow:"hidden"}},
        React.createElement("div",{style:{width:(total?Math.round((ok+ko+na)/total*100):0)+"%",height:"100%",
          background:ko?"var(--coral)":"var(--mint)",transition:"width .25s ease"}})),
      React.createElement("span",{style:{fontSize:12.5,fontWeight:700,color:"var(--muted)"}}, (ok+ko+na)+"/"+total)),

    /* Dos casos distintos con la lista vacía, y decir el que no es despista (review de Cursor,
       8/9): si la versión declara `tandas` es que las aprobó TODAS —el caso normal a partir de
       ahora—; si no declara ninguna es una versión suelta sin checklist. */
    !yaEnProd && total===0 && React.createElement("div",{"data-testid":"beta-active-empty",style:{fontSize:13,color:"var(--muted)"}},
      proofMissing||!(RELEASE_NOTES&&RELEASE_NOTES.length) ? t("beta_notes_unavailable") :
      grupos.some(function(g){return !!g.referenciaHistorica;})?t("beta_historical_no_active"):
      pack.tandas.length===0 && (RELEASE_NOTES||[]).some(function(n){ return n && n.tandas; })
        ? "✅ No queda nada por probar: has aprobado todas las tandas de esta ronda."
        : "Esta versión no trae notas, así que no hay checklist. Prueba lo que hayas tocado."),

    !RELEASE_NOTES.length && React.createElement(ReleaseNotesRetry,{onReady:function(){ setNotesReady(function(n){ return n+1; }); }}),
    proofMissing&&React.createElement("button",{className:"btn btn-ghost",onClick:function(){ window.dispatchEvent(new CustomEvent("mc-prod-refresh")); }},t("st_cur_compare_retry")),

    /* UNA SECCIÓN POR TANDA, cada una con su veredicto (petición suya 2026-07-29).
       El punto de todo esto: que una tanda lista pueda subir HOY sin esperar a la que todavía
       tiene un fallo. Antes el botón era uno solo para la beta entera, así que un punto rojo en
       cualquier sitio bloqueaba lo demás — que es justo lo que le pasa en el trabajo cuando una
       rama se queda atrás y arrastra a las otras. */
    grupos.map(function(g){
      const historicalDetails=g.referenciaHistorica?betaHistoricalDetails(g):null;
      const c=cuenta(g.referenciaHistorica?[]:g.idx);
      const v=sent[g.id];
      const listo=c.pend===0 && c.ko===0;
      const entrega=g.entrega||betaEstadoEntrega(g,window._mcProdApk);
      const superficies=function(estado){ return Object.keys(entrega).filter(function(s){ return entrega[s]===estado; }).map(function(s){ return s==="native"?t("beta_android_app"):s==="edge"?t("beta_server"):s; }).join(", "); };
      const pendientes=superficies("pending"), inciertas=superficies("unknown");
      /* Con veredicto —APROBADA O RECHAZADA— la tanda se encoge a su cabecera. Antes solo se
         encogían las aprobadas y él lo dijo con todas las letras (2026-09-10): «las que se
         aprueban se encogen, las que se rechazan también se deberían poder encoger». Tenía razón
         y el motivo es el mismo en los dos casos: una tanda ya juzgada solo estorba entre las que
         le faltan por probar. Se sigue pudiendo abrir para repasar lo que escribió. */
      const open=expanded[g.huella]!==undefined ? expanded[g.huella] : !v;
      return React.createElement("div",{key:g.id,className:"beta-tanda","data-beta-historical":g.referenciaHistorica?"true":undefined},
        React.createElement("button",{type:"button",className:"beta-tanda-h beta-tanda-toggle",
          "aria-expanded":open,"aria-controls":"beta-body-"+g.id,
          onClick:function(){ setExpanded(function(p){ return Object.assign({},p,{[g.huella]:!open}); }); }},
          React.createElement("span",{className:"beta-tanda-t"}, g.t||t("beta_group")),
          React.createElement("span",{className:"beta-tanda-n"+(v==="approved"?" ok":v==="rejected"?" ko":"")},
            v==="approved" ? "✅ aprobada" : v==="rejected" ? "⛔ rechazada" : g.referenciaHistorica?t("beta_historical_no_verdict"):(c.ok+c.ko+c.na)+"/"+g.idx.length),
          React.createElement("span",{className:"beta-tanda-fold"},(open?"▾ ":"▸ ")+t(open?"beta_collapse":"beta_expand"))),
        g.referenciaHistorica && React.createElement("div",{className:"hint beta-tanda-entrega"},t("beta_historical_absent")),
        !g.referenciaHistorica && v==="approved" && React.createElement("div",{className:"hint beta-tanda-estado"},t("beta_approved_pending")),
        !v && (g.cambio||[]).length>0 && React.createElement("div",{className:"hint beta-tanda-estado"},tf("beta_revision_changed",{x:g.cambio.map(function(s){ return s==="native"?"Android":s==="edge"?t("beta_server"):s; }).join(", ")})),
        (pendientes||inciertas) && React.createElement("div",{className:"hint beta-tanda-entrega"},
          [pendientes?tf("beta_delivery_pending",{x:pendientes}):"",inciertas?tf("beta_delivery_unknown",{x:inciertas}):""].filter(Boolean).join(" ")),
        React.createElement("div",{id:"beta-body-"+g.id,hidden:!open},
        g.idx.map(function(i,j){
          const it=g.items[j], m=marks[i];
          if(g.referenciaHistorica){
            const detail=historicalDetails[j]||{}, label=detail.mark==="ko"?"beta_historical_failed":detail.mark==="ok"?"beta_historical_ok":detail.mark==="na"?"beta_historical_na":null;
            return React.createElement("div",{key:i,className:"beta-item","data-beta-historical-item":"true"},
              React.createElement("div",null,it),
              label&&React.createElement("div",{className:"hint beta-historical-mark"},t(label)),
              detail.note?React.createElement("div",{className:"hint beta-historical-note",style:{whiteSpace:"pre-wrap"},"aria-label":t("beta_historical_note")},detail.note)
                :React.createElement("div",{className:"hint beta-historical-note-missing"},t("beta_historical_note_missing")));
          }
          const borde=m==="ko"?"var(--coral)":m==="ok"?"var(--mint)":m==="na"?"var(--muted-2)":"var(--line-soft)";
          /* Resuelto = encogido. Abierto queda lo que le falta por probar y lo que falla (que
             lleva debajo el comentario), más lo que él abra a mano para repasar. */
          const resuelto=(m==="ok"||m==="na");
          const abierto=itemOpen[i]!==undefined ? itemOpen[i] : !resuelto;
          if(!abierto){
            return React.createElement("button",{key:i,type:"button",className:"beta-item beta-item-done",
              ref:function(el){ itemRefs.current[i]=el; },
              onClick:function(){ setItemOpen(function(p){ return Object.assign({},p,{[i]:true}); }); },
              style:{display:"flex",gap:9,alignItems:"center",width:"100%",textAlign:"left",cursor:"pointer",
                border:"1px solid "+borde,borderRadius:14,padding:"9px 12px",marginBottom:8,
                background:"var(--sur)",color:"var(--text)",opacity:m==="na"?0.6:0.78}},
              React.createElement("span",{style:{fontSize:13,flexShrink:0}}, m==="ok"?"✓":"—"),
              React.createElement("span",{style:{fontSize:12.5,lineHeight:1.4,flex:1,overflow:"hidden",
                textOverflow:"ellipsis",whiteSpace:"nowrap"}}, it),
              React.createElement("span",{style:{fontSize:11,color:"var(--muted-2)",flexShrink:0}}, "▸"));
          }
          return React.createElement("div",{key:i,className:"beta-item",
            ref:function(el){ itemRefs.current[i]=el; },
            style:{border:"1px solid "+borde,
            borderRadius:16,padding:"12px 14px",marginBottom:10,background:"var(--sur)",opacity:m==="na"?0.72:1}},
            React.createElement("div",{style:{fontSize:13.5,lineHeight:1.5,marginBottom:10}}, it),
            // Una cruz que viene de la compilación anterior se dice, para que no parezca que la
            // acaba de poner él ni que el panel se inventa fallos. El comentario sigue debajo.
            m==="ko" && heredadas.current.ko[i] && React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",marginTop:-4,marginBottom:9}},
              "↩ lo marcaste en la compilación anterior · compruébalo y ponlo en ✓ si ya va"),
            React.createElement("div",{style:{display:"flex",gap:8}},
              React.createElement("button",{type:"button",style:btn(m==="ok","var(--mint)"),onClick:function(){ mark(i,"ok",g); }}, "✓ Va bien"),
              React.createElement("button",{type:"button",style:btn(m==="ko","var(--coral)"),onClick:function(){ mark(i,"ko",g); }}, "✗ Falla")),
            React.createElement("button",{type:"button",style:Object.assign({},btn(m==="na","var(--muted-2)"),{marginTop:8,width:"100%"}),
              onClick:function(){ mark(i,"na",g); }}, "— No lo puedo probar"),
            m==="ko" && React.createElement("input",{className:"v4-exp-note-in",style:{marginTop:10},
              placeholder:"¿Qué pasa exactamente?",value:notes[i]||"",
              onChange:function(e){ setNote(i,e.target.value); }}),
            /* Si lo ha abierto A MANO para repasar algo que ya dio por bueno, hace falta una
               salida: sin esto se le queda desplegado para siempre y vuelve el problema de la
               lista larga. Solo sale en ese caso, no en un punto que aún no ha probado. */
            resuelto && itemOpen[i] && React.createElement("button",{type:"button",className:"btn btn-ghost btn-block",
              style:{marginTop:10,fontSize:12.5},
              onClick:function(){ setItemOpen(function(p){ const n=Object.assign({},p); delete n[i]; return n; }); }},
              "▴ Volver a encogerlo")
          );
        }),
        // El veredicto de ESTA tanda. Con la versión ya en producción no se pide ninguno.
        // El `ref` es el destino del último ✓: probado el último punto, lo que se le trae a la
        // vista es el botón de aprobar, no un hueco.
        React.createElement("div",{ref:function(el){ itemRefs.current["fin-"+g.id]=el; }},
        g.referenciaHistorica ? React.createElement("div",{className:"hint beta-veredicto"},v==="rejected"?t("beta_historical_rejected"):v==="approved"?t("beta_historical_approved"):t("beta_historical_no_verdict"))
        : yaEnProd ? null
        : v ? React.createElement("div",{className:"beta-veredicto",style:{borderColor:v==="approved"?"var(--mint)":"var(--coral)"}},
            React.createElement("div",{style:{fontWeight:800,fontSize:14,marginBottom:5}},
              v==="approved" ? "✅ Aprobada" : "⛔ Rechazada"),
            v==="rejected" && React.createElement("div",{style:{fontSize:12.5,color:"var(--muted)",lineHeight:1.5}},
              "Queda registrado con lo que falla. Esta tanda no sube; las demás pueden seguir su camino."),
            React.createElement("button",{type:"button",className:"btn btn-ghost btn-block",style:{marginTop:10},
              disabled:busy,onClick:function(){ enviar(g,"revoked"); }},
              "↺ Cambiar de opinión"))
        : React.createElement(React.Fragment,null,
            c.ko>0 && React.createElement("button",{type:"button",className:"v4-danger",style:{marginTop:6},disabled:busy,
              onClick:function(){ enviar(g,"rejected"); }}, busy?"Enviando…":("⛔ Reportar "+c.ko+" fallo(s) · no subir")),
            React.createElement("button",{type:"button",className:"v4-cta",style:{marginTop:10,opacity:listo?1:0.45},
              disabled:busy||!listo,onClick:function(){ enviar(g,"approved"); }},
              busy?"Enviando…":(g.t?"✅ Aprobar esta tanda":"✅ Aprobar esta beta")),
            !listo && React.createElement("div",{style:{fontSize:12,color:"var(--muted-2)",textAlign:"center",marginTop:8,lineHeight:1.5}},
              c.ko>0 ? "Hay algo marcado como que falla: arréglalo antes de aprobar."
                     : "Te quedan "+c.pend+" cosa(s) por probar.")
          )))
      );
    }),

    React.createElement("button",{type:"button",className:"btn btn-ghost btn-block",style:{marginTop:14},
      disabled:busy||grupos.some(function(g){ return sent[g.id]==="approved"||sent[g.id]==="rejected"; }),
      onClick:function(){
        const reset={}; grupos.forEach(function(g){ reset[g.id]=null; });
        // Reiniciar los puntos no borra la retirada: si desaparece, un OK antiguo vuelve a casar.
        store.del(storeKey); store.del(storeKey+"_n");
        recordarOk({},{}); pack.items.forEach(function(_,i){ recordarNota(i,""); });
        setMarks({}); setNotes({}); setSent(reset); setExpanded({}); setItemOpen({});
      }},
      "↺ Empezar la revisión de cero"),
    grupos.some(function(g){ return sent[g.id]==="approved"||sent[g.id]==="rejected"; }) &&
      React.createElement("div",{className:"hint",style:{marginTop:8}},t(grupos.some(function(g){return !g.referenciaHistorica&&(sent[g.id]==="approved"||sent[g.id]==="rejected");})?"beta_reset_verdicts":"beta_historical_reset_locked"))
  ));
}
