/* IMPORTAR UNA HOJA DE GASTOS: solo la puerta. El lector (.xlsx, .docx, .pdf y CSV) y sus cuatro
   pasos viven en src/lazy/import-hoja.js → public/import-hoja.js, fuera del index (recorte-303,
   14/12): eran 25 KiB que todos los móviles parseaban en cada arranque para algo que se usa una vez
   o ninguna. El service worker lo precachea y el paquete de la app lo lleva dentro: abre sin red. */
var _hojaCarga=null;
function hojaCarga(){
  if(!_hojaCarga) _hojaCarga=new Promise(function(ok,mal){
    var s=document.createElement("script");
    s.onload=ok;
    // Sin soltar la promesa, un corte de red dejaría el importador roto hasta reabrir la app.
    s.onerror=function(){ _hojaCarga=null; s.remove(); mal(new Error("import-hoja")); };
    s.src="import-hoja.js";
    document.head.appendChild(s);
  });
  return _hojaCarga;
}
function SheetImport(props){
  const [lista,setLista]=useState(typeof HojaImport==="function");
  useEffect(function(){
    if(lista) return undefined;
    let vivo=true;
    const falla=function(){ if(!vivo) return; vivo=false; props.showToast(t("err_offline")); props.onClose(); };
    // Una red colgada no avisa nunca: sin tope, tocar la fila no haría nada y no diría por qué.
    const tope=setTimeout(falla,8000);
    hojaCarga().then(function(){ if(vivo) setLista(true); },falla).then(function(){ clearTimeout(tope); });
    return function(){ vivo=false; clearTimeout(tope); };
  },[]);
  return lista?React.createElement(HojaImport,props):null;
}
