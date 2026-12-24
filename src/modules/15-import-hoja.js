/* IMPORTAR UNA HOJA DE GASTOS: solo la puerta. El lector (.xlsx, .docx, .pdf y CSV) y sus cuatro
   pasos viven en src/lazy/import-hoja.js → public/import-hoja.js, fuera del index (recorte-303,
   14/12): eran 25 KiB que todos los móviles parseaban en cada arranque para algo que se usa una vez
   o ninguna. El service worker lo precachea y el paquete de la app lo lleva dentro: abre sin red.
   La carga y la puerta son comunes a todo lo que va en src/lazy con pantalla propia (también
   «Compartir cartera» y el conversor de monedas, i307): un solo sitio con las trampas de abajo resueltas. */
var _trozos={};   // fichero → { camino: sus etiquetas sin contestar, la primera delante; esperan: quién lo espera; n: pedidas }
function trozoCarga(src, nombre){
  const T=_trozos[src]||(_trozos[src]={camino:[],esperan:[],n:0});
  const esta=function(){ return typeof window[nombre]==="function"; };
  if(esta()) return Promise.resolve();
  /* Quitar la etiqueta de este documento no basta: al llegar se ejecutaría y cambiaría por otra la pantalla ya abierta.
     Pasada a otro documento, no se ejecuta. */
  const fuera=function(s){ s.onload=s.onerror=null; document.implementation.createHTMLDocument("").adoptNode(s); };
  const pide=function(otra){
    const s=document.createElement("script");
    const llega=function(bien){ return function(){
      T.camino=T.camino.filter(function(x){ return x!==s; });
      // Manda la primera que trae la pantalla. La que no la trae no deja su etiqueta: al reintentar quedaban dos.
      if(bien&&esta()) T.camino.splice(0).forEach(fuera); else s.remove();
      T.esperan.slice().forEach(function(f){ f(bien); });
    }; };
    s.onload=llega(true); s.onerror=llega(false);
    // Como mucho dos en camino: la primera, que con una red lenta es la que va más adelantada, y la última.
    if(T.camino.length>1) fuera(T.camino.splice(1,1)[0]);
    // Otra dirección: a la misma, el navegador la pone a esperar detrás de la que no contesta.
    s.src=otra||T.camino.length?src+"?v="+Date.now():src;
    T.camino.push(s); T.n++;
    // Si mientras se miraba su sello ya no hace falta (`fuera`), no se pone.
    mcSuyo(s.src,function(){ if(s.onload) document.head.appendChild(s); },function(){ if(s.onerror) s.onerror(); });
  };
  /* EL PLAZO ES DE QUIEN ESPERA, no de la petición (Chatin, 23/12/2026). Una red colgada no contesta nunca, así que hace falta
     un límite; pero contado desde la precarga en reposo, tocar a los 7,9 s avisaba y cerraba a la décima. Cada uno tiene
     sus 8 s, y vencerlos no tira lo que está en camino: si llega tarde, se aprovecha. Quien se suma a una petición de
     otro puede pedir UNA más: a los 4 s sin respuesta, o si aquella falla. */
  return new Promise(function(ok,mal){
    let quedan=3, otra=T.esperan.length>0&&T.camino.length>0, pausa=0;
    const n=T.n, suma=otra;
    const fin=function(){
      clearTimeout(tope); clearTimeout(medio); clearTimeout(pausa);
      T.esperan=T.esperan.filter(function(f){ return f!==mira; });
      if(esta()) ok(); else mal(new Error(src));
    };
    /* Que «cargue» no basta: sin red y sin copia, el service worker contesta con index.html y onload salta igual; y un
       fichero con varias pantallas puede venir de la caché de antes de que naciera la que se pide (CopiasVisor con el
       copias.js viejo, 23/12/2026). Pintar el componente entonces tiraba la app entera a la pantalla de error. Con red se
       vuelve a pedir: el service worker da la copia que tiene y baja la nueva por detrás, así que tras un respiro ya es la
       buena. No se borra nada: si la red falla, la copia vieja sigue abriendo las demás pantallas. */
    const mira=function(bien){
      if(esta()) return fin();
      if(T.camino.length||pausa) return;
      // Con la actualización a medias se insiste hasta el plazo: el paquete se está completando.
      if(navigator.onLine===false||!(bien||_mcMedias?quedan:otra)) return fin();
      if(!bien&&otra){ otra=false; return pide(true); }
      if(!_mcMedias) quedan--;
      pausa=setTimeout(function(){ pausa=0; if(!T.camino.length) pide(true); },700);
    };
    const tope=setTimeout(fin,8000);
    const medio=suma?setTimeout(function(){ if(otra&&T.camino.length&&T.n===n){ otra=false; pide(true); } },4000):0;
    T.esperan.push(mira);
    if(!suma) pide(false);
  });
}
// Deja leídos de antemano, en reposo, los trozos que se abren de verdad: al tocar la fila ya están.
function trozosCalienta(lista){
  mcScheduleIdle(function(){ lista.forEach(function(x){ trozoCarga(x[0],x[1]).catch(function(){}); }); },1500);
}
/* EL TOQUE QUE ESPERA A SU TROZO (Chatin, 23/12/2026). Lo que se abre de un toque pero se dibuja con lo que hay (la Ayuda, el
   informe del mes) no puede usar lo de cuando llega ni lo de cuando se tocó sin mirar: con la red lenta salía con cifras
   viejas, encima de otra pantalla, con la sesión ya cerrada o con el mes cambiado. Aquí queda el momento del toque, y al llegar
   se abre solo si siguen la misma cartera y la misma pantalla. Vive UNO: el último toque manda, así que dos no abren dos. */
var _toque=null, _toquePinta=null;
function toqueCartera(){ return [mcStateKey(),mcDataUidDe(mcMiUid)||""]; }
function toqueSitio(){
  let tab="";
  try{ tab=document.querySelector(".botnav-tab.active").getAttribute("data-tour"); }catch(e){}
  return [tab,_mcBackStack[_mcBackStack.length-1]];
}
/* `abre(yo, tarde)`: `tarde` es que hubo que esperar, y entonces lo del toque puede haberse quedado viejo.
   `falla(yo)`: no llegó, y quien tocó sigue delante. `prepara(yo)`: antes de nada, para quien deba limpiar algo al acabar (`yo.fin`). */
function trozoToque(src, nombre, abre, falla, prepara){
  const de=toqueCartera(), en=toqueSitio();
  const yo={ms:Date.now(),abajo:!!en[1],
    // Sin sesión todavía (la app acaba de abrirse) no es otra cartera: es la misma, aún sin nombre.
    suya:function(){ const x=toqueCartera(); return x[0]===de[0]&&(!de[1]||x[1]===de[1]); },
    sigue:function(){ const x=toqueSitio(); return _toque===yo&&yo.suya()&&x[0]===en[0]&&x[1]===en[1]; },
    fin:function(){ if(_toque===yo) _toque=null; if(_toquePinta) _toquePinta(); }};
  _toque=yo;
  if(prepara) prepara(yo);
  if(typeof globalThis[nombre]==="function"){ if(_toquePinta) _toquePinta(); abre(yo,false); return; }
  yo.espera=true;
  if(_toquePinta) _toquePinta();
  const acaba=function(f){ return function(){ const va=yo.sigue(); yo.espera=false; if(va) f(yo,true); if(!va||f===falla) yo.fin(); }; };
  trozoCarga(src,nombre).then(acaba(abre),acaba(falla));
}
/* Lo que se ve mientras tanto, con su Cancelar. No tapa nada: se puede seguir usando la app, y si se va a otra pantalla
   se esconde. Los 300 ms son para que con la red normal no parpadee. */
function EsperaToque(){
  const [,pinta]=useState(0);
  useEffect(function(){
    const p=function(){ pinta(function(n){ return n+1; }); };
    _toquePinta=p;
    // Al irse la app (candado, error) no queda nadie esperando.
    return function(){ if(_toquePinta===p) _toquePinta=null; _toque=null; };
  },[]);
  const yo=_toque, espera=!!(yo&&yo.espera);
  useEffect(function(){
    if(!espera) return undefined;
    const iv=setInterval(function(){ if(_toquePinta) _toquePinta(); },150);
    return function(){ clearInterval(iv); };
  },[espera]);
  if(!espera||Date.now()-yo.ms<300||!yo.sigue()) return null;
  return React.createElement("div",{className:"toast toque-espera"+(yo.abajo?" toast-low":""),role:"status"},
    React.createElement("span",null,t("tq_abriendo")),
    React.createElement("button",{type:"button",onClick:yo.fin},t("fj_cancel")));
}
function hojaCarga(){ return trozoCarga("import-hoja.js","HojaImport"); }
// Pinta `comp` cuando su trozo está; si no llega, avisa y cierra (la hoja nunca se queda en blanco).
function PuertaTrozo({src, comp, p}){
  const [lista,setLista]=useState(typeof window[comp]==="function");
  useEffect(function(){
    if(lista) return undefined;
    let vivo=true;
    const falla=function(){ if(!vivo) return; vivo=false; if(p.showToast) p.showToast(t("err_offline")); p.onClose(); };
    trozoCarga(src,comp).then(function(){ if(vivo) setLista(true); },falla);
    return function(){ vivo=false; };
  },[]);
  return lista?React.createElement(window[comp],p):null;
}
function SheetImport(props){ return React.createElement(PuertaTrozo,{src:"import-hoja.js",comp:"HojaImport",p:props}); }
