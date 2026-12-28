/* IMPORTAR UNA HOJA DE GASTOS: solo la puerta. El lector (.xlsx, .docx, .pdf y CSV) y sus cuatro
   pasos viven en src/lazy/import-hoja.js → public/import-hoja.js, fuera del index (recorte-303,
   14/12): eran 25 KiB que todos los móviles parseaban en cada arranque para algo que se usa una vez
   o ninguna. El service worker lo precachea y el paquete de la app lo lleva dentro: abre sin red.
   La carga y la puerta son comunes a todo lo que va en src/lazy con pantalla propia (también
   «Compartir cartera» y el conversor de monedas, i307): un solo sitio con las trampas de abajo resueltas. */
var _trozos={};   // fichero → { camino: sus etiquetas sin contestar, la primera delante; esperan: quién lo espera; n: pedidas; medias: llegó la de otra versión }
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
      if(s.medias) T.medias=true;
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
    mcPon(s);
  };
  /* EL PLAZO ES DE QUIEN ESPERA, no de la petición (Chatin, 23/12/2026). Una red colgada no contesta nunca, así que hace falta
     un límite; pero contado desde la precarga en reposo, tocar a los 7,9 s avisaba y cerraba a la décima. Cada uno tiene
     sus 8 s, y vencerlos no tira lo que está en camino: si llega tarde, se aprovecha. Quien se suma a una petición de
     otro puede pedir UNA más: a los 4 s sin respuesta, o si aquella falla. */
  return new Promise(function(ok,mal){
    let quedan=3, otra=T.esperan.length>0&&T.camino.length>0, pausa=0;
    const n=T.n, suma=otra;
    // Si ya se sabe que falta, quien toca no espera a los reintentos: sale el aviso y se sigue pidiendo por detrás (`useTrozo`).
    const sabido=!!(T.medias||window.mcMedias);
    const fin=function(){
      clearTimeout(tope); clearTimeout(medio); clearTimeout(pausa);
      T.esperan=T.esperan.filter(function(f){ return f!==mira; });
      if(esta()) return ok();
      const e=new Error(src); e.medias=!!(T.medias||window.mcMedias); mal(e);
    };
    /* Que «cargue» no basta: sin red y sin copia, el service worker contesta con index.html y onload salta igual; y un
       fichero con varias pantallas puede venir de la caché de antes de que naciera la que se pide (CopiasVisor con el
       copias.js viejo, 23/12/2026). Pintar el componente entonces tiraba la app entera a la pantalla de error. Con red se
       vuelve a pedir: el service worker da la copia que tiene y baja la nueva por detrás, así que tras un respiro ya es la
       buena. No se borra nada: si la red falla, la copia vieja sigue abriendo las demás pantallas. */
    const mira=function(bien){
      if(esta()) return fin();
      if(T.camino.length||pausa) return;
      if(sabido||navigator.onLine===false||!(bien?quedan:otra)) return fin();
      if(!bien){ otra=false; return pide(true); }
      quedan--;
      pausa=setTimeout(function(){ pausa=0; if(!T.camino.length) pide(true); },700);
    };
    const tope=setTimeout(fin,sabido?1500:8000);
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
   `falla(yo, e)`: no llegó, y quien tocó sigue delante (`e.medias`, porque la actualización está a medias: `trozoFalta`). `prepara(yo)`: antes de nada, para quien deba limpiar algo al acabar (`yo.fin`). */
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
  const acaba=function(f){ return function(x){ const va=yo.sigue(); yo.espera=false; if(va) f(yo,f===falla?x:true); if(!va||f===falla) yo.fin(); }; };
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
/* ACTUALIZACIÓN INCOMPLETA (24/12/2026): la portada es de una versión y sus piezas no han llegado, o son de otra. La pantalla
   que falta lo dice, en vez de salir vacía como si se hubieran borrado los datos, y no escribe nada. Los textos van aquí y no en
   public/i18n: en ese estado los textos también pueden ser los de la otra versión. */
const MEDIAS_TXT={
  es:["Actualización incompleta","Vuelve a conectar para terminarla. Tus datos siguen guardados.","Reintentar","Cerrar","Sin conexión","Esta pantalla no se ha podido cargar. Tus datos siguen guardados.","Abriendo…"],
  en:["Update incomplete","Reconnect to finish it. Your data is still saved.","Retry","Close","No connection","This screen couldn’t be loaded. Your data is still saved.","Opening…"],
  ca:["Actualització incompleta","Torna a connectar per acabar-la. Les teves dades continuen desades.","Reintentar","Tancar","Sense connexió","Aquesta pantalla no s’ha pogut carregar. Les teves dades continuen desades.","Obrint…"]};
function mediasTxt(i){ return (MEDIAS_TXT[CURLANG]||MEDIAS_TXT.es)[i]; }
// Llama a `f` cuando puede haber vuelto la red: al avisar el navegador, al completarse las piezas (`_mcLlena`), al volver a la app y cada minuto a la vista. → cómo parar.
function trozoInsiste(f){
  const ve=function(){ if(!document.hidden) f(); }, sw=navigator.serviceWorker, cada=setInterval(ve,60000);
  // El navegador avisa ANTES de que la red conteste: si solo se pedía en ese instante, fallaba y «Sin conexión» seguía un minuto con red (25/12/2026).
  let luego=[];
  const calla=function(){ luego.splice(0).forEach(clearTimeout); }, red=function(){ calla(); luego=[1500,5000,15000].map(function(ms){ return setTimeout(ve,ms); }); ve(); };
  window.addEventListener("online",red); window.addEventListener("mc-trozos",ve); document.addEventListener("visibilitychange",ve);
  if(sw) sw.addEventListener("controllerchange",ve);
  return function(){
    clearInterval(cada); calla(); window.removeEventListener("online",red); window.removeEventListener("mc-trozos",ve); document.removeEventListener("visibilitychange",ve);
    if(sw) sw.removeEventListener("controllerchange",ve);
  };
}
/* Pide la pantalla `comp` y dice cómo está: "ok", "falta" (no hay red), "medias" (es de otra versión), "tarda" (sigue en
   camino, y a los 300 ms se dice: en blanco parecía vacía) o "" si aún no se sabe.
   Mientras falte se vuelve a pedir sola, sin recargar. Con `falla`, la red caída no espera: se llama y se acabó.
   Con la ardilla de la carga en el aire no se dice nada hasta que se pose (27/12/2026): el calendario de Gastos llegaba
   entonces y repintaba la pestaña debajo de ella. Al dedo no se le espera (el `true`): esta pantalla la acaba de abrir él. */
function useTrozo(src, comp, pide, vez, falla){
  const [e,setE]=useState(typeof window[comp]==="function"?"ok":""), [va,setVa]=useState(false), otra=useRef(null);
  useEffect(function(){
    if(!pide||e==="ok") return undefined;
    let vivo=true, yendo=false, medias=e==="medias", para=null, quedan=3, luego=0;
    const tarda=setTimeout(function(){ Promise.resolve(mcEnTierra(0,true)).then(function(){ if(vivo) setE(function(x){ return x||"tarda"; }); }); },300);
    const fin=function(){ vivo=false; clearTimeout(tarda); clearTimeout(luego); if(para) para(); };
    const intenta=function(){
      if(!vivo||yendo) return;
      yendo=true;
      trozoCarga(src,comp).then(function(){ return "ok"; },function(x){ if(x.medias) medias=true; return medias?"medias":"falta"; }).then(function(x){ return mcEnTierra(x,true); }).then(function(x){
        yendo=false;
        if(!vivo) return;
        clearTimeout(tarda);
        if(x==="ok"||(x==="falta"&&falla)) fin(); else if(!para) para=trozoInsiste(otra.current);
        if(x==="falta"&&falla) return falla();
        if(x==="medias"&&quedan-->0) luego=setTimeout(intenta,700);
        setVa(false); setE(x);
      });
    };
    otra.current=function(){ clearTimeout(luego); quedan=3; intenta(); };
    intenta();
    return fin;
  },[pide,vez]);
  // Con otra versión ya bajada y esperando, sus piezas no son las de esta página: lo que la completa es entrar en ella.
  return [e, va, function(){ if(e==="medias"&&typeof _mcWaiting!=="undefined"&&_mcWaiting) return window.__mcApplyUpdate(); setVa(true); otra.current(); }];
}
function MediasHoja({va, otra, onClose}){
  useBackClose(true,onClose);
  return ReactDOM.createPortal(React.createElement("div",{className:"askback",onClick:onClose},
    React.createElement("div",{className:"tabsheet",role:"dialog","aria-modal":"true","aria-label":mediasTxt(0),"data-testid":"trozo-medias",onClick:function(ev){ ev.stopPropagation(); }},
      React.createElement("div",{className:"ts-title"},mediasTxt(0)),
      React.createElement("div",{className:"ts-hint"},mediasTxt(1)),
      React.createElement("div",{className:"ask-btns"},
        React.createElement("button",{type:"button",className:"btn btn-ghost",onClick:onClose},mediasTxt(3)),
        React.createElement("button",{type:"button",className:"btn btn-primary",disabled:va,onClick:otra},mediasTxt(2))))),document.body);
}
// Lo que se abre de un toque (`trozoToque`) y no ha llegado: dice por qué, y deja reintentar.
function trozoFalta(e, otra, no){
  const m=e&&e.medias;
  askConfirm({title:m?mediasTxt(0):t("err_offline"),sub:m?mediasTxt(1):"",cancel:m?mediasTxt(3):t("au_close"),ok:m?mediasTxt(2):t("help_try_again")}).then(function(si){
    if(!si){ if(no) no(); return; }
    if(m&&typeof _mcWaiting!=="undefined"&&_mcWaiting) window.__mcApplyUpdate(); else setTimeout(otra,0);
  });
}
function AbriendoTrozo(){ return ReactDOM.createPortal(React.createElement("div",{className:"toast toast-low",role:"status","data-testid":"trozo-abriendo"},mediasTxt(6)),document.body); }
// Pinta `comp` cuando su trozo está. Sin red avisa y cierra; con la actualización a medias lo dice y se queda hasta completarse.
function PuertaTrozo({src, comp, p}){
  const [e,va,otra]=useTrozo(src,comp,true,0,function(){ if(p.showToast) p.showToast(t("err_offline")); p.onClose(); });
  if(e==="medias") return React.createElement(MediasHoja,{va:va,otra:otra,onClose:p.onClose});
  if(e==="tarda") return React.createElement(AbriendoTrozo);
  return e==="ok"?React.createElement(window[comp],p):null;
}
function SheetImport(props){ return React.createElement(PuertaTrozo,{src:"import-hoja.js",comp:"HojaImport",p:props}); }
