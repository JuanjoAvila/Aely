/* IMPORTAR UNA HOJA DE GASTOS: solo la puerta. El lector (.xlsx, .docx, .pdf y CSV) y sus cuatro
   pasos viven en src/lazy/import-hoja.js → public/import-hoja.js, fuera del index (recorte-303,
   14/12): eran 25 KiB que todos los móviles parseaban en cada arranque para algo que se usa una vez
   o ninguna. El service worker lo precachea y el paquete de la app lo lleva dentro: abre sin red.
   La carga y la puerta son comunes a todo lo que va en src/lazy con pantalla propia (también
   «Compartir cartera» y el conversor de monedas, i307): un solo sitio con las trampas de abajo resueltas. */
var _trozos={};
function trozoCarga(src, nombre){
  const pide=function(url){ return new Promise(function(ok,mal){
    var s=document.createElement("script");
    // Lo que cargó sin traer la pantalla no deja su etiqueta: al reintentar quedaban dos.
    s.onload=function(){ if(typeof window[nombre]!=="function") s.remove(); ok(); };
    s.onerror=function(){ s.remove(); mal(new Error(src)); };
    s.src=url;
    document.head.appendChild(s);
  }); };
  /* Que «cargue» no basta: sin red y sin copia, el service worker contesta con index.html y onload salta igual; y un
     fichero con varias pantallas puede venir de la caché de antes de que naciera la que se pide (Actividad con el
     copias.js viejo, 23/12/2026). Pintar el componente entonces tiraba la app entera a la pantalla de error. Con red se
     vuelve a pedir: el service worker da la copia que tiene y baja la nueva por detrás, así que tras un respiro ya es la
     buena. No se borra nada: si la red falla, la copia vieja sigue abriendo las demás pantallas. */
  const mira=function(quedan){ return function(){
    if(typeof window[nombre]==="function") return undefined;
    if(!quedan||navigator.onLine===false) throw new Error(src);
    return new Promise(function(ok){ setTimeout(ok,700); })
      .then(function(){ return pide(src+"?v="+Date.now()); }).then(mira(quedan-1));
  }; };
  const p=_trozos[src]=(_trozos[src]||pide(src)).then(mira(3));
  // Sin soltar la promesa, un corte de red dejaría la pantalla rota hasta reabrir la app.
  p.catch(function(){ if(_trozos[src]===p) delete _trozos[src]; });
  return p;
}
// Deja leídos de antemano, en reposo, los trozos que se abren de verdad: al tocar la fila ya están.
function trozosCalienta(lista){
  mcScheduleIdle(function(){ lista.forEach(function(x){ trozoCarga(x[0],x[1]).catch(function(){}); }); },1500);
}
function hojaCarga(){ return trozoCarga("import-hoja.js","HojaImport"); }
// Pinta `comp` cuando su trozo está; si no llega, avisa y cierra (la hoja nunca se queda en blanco).
function PuertaTrozo({src, comp, p}){
  const [lista,setLista]=useState(typeof window[comp]==="function");
  useEffect(function(){
    if(lista) return undefined;
    let vivo=true;
    const falla=function(){ if(!vivo) return; vivo=false; if(p.showToast) p.showToast(t("err_offline")); p.onClose(); };
    // Una red colgada no avisa nunca: sin tope, tocar la fila no haría nada y no diría por qué.
    const tope=setTimeout(falla,8000);
    trozoCarga(src,comp).then(function(){ if(vivo) setLista(true); },falla).then(function(){ clearTimeout(tope); });
    return function(){ vivo=false; clearTimeout(tope); };
  },[]);
  return lista?React.createElement(window[comp],p):null;
}
function SheetImport(props){ return React.createElement(PuertaTrozo,{src:"import-hoja.js",comp:"HojaImport",p:props}); }
