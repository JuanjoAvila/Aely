/* EL CHAT DE LA ARDILLA. Va aparte del index: se pide al tocarla y, si no llega, se abre la hoja de ayuda de siempre (16-help-assistant).
   CONTRATO: lo que puede usar quien monte algo encima es `window.MC_CHAT` y nada más.
   · pregunta(id, texto, fn): un botón para preguntar. `texto()` la da en el idioma de ahora; `fn()` devuelve una respuesta o su promesa.
     Repetir un id lo sustituye en su sitio y devuelve la `fn` de antes: así se amplía una respuesta sin tocar este fichero.
   · di(respuesta): contesta en el hilo; con el chat cerrado no hace nada y devuelve false. respuesta = {estado, frase, tarjeta, botones, gesto}.
     estado: la línea bajo «Pregúntame». frase: texto, o trozos con lo que va en negrita: ["Gastas ", {b:"26 €"}].
   · tarjeta = {titulo, lado, cifra, sub, bien, barras, lista, nota, botones}. `cifra` va en euros (null sale «—» y `sub` dice por qué).
     barras = {vals, letras, sel, marcas, al(i)}; `al(i)` devuelve {lado, cifra, sub, bien, voz} del mes que toca el dedo.
     lista = [{dia, mes, nombre, sub, importe}], importes en euros. El que oculta los importes es el chat: no los formatees antes.
   · botones = [{texto, fn, principal}]: al tocar, `fn()` puede devolver otra respuesta. Los de la tarjeta van dentro; los otros, debajo.
   · hoja(elemento, alto): hoja encima con la ardilla asomada. `elemento`: uno de React o `function(cierra)` que lo devuelve; `alto`: tope en px.
     Devuelve {cierra}. Atrás, tirar, la X y el velo la cierran solos y vuelve al chat.
   · gesto(nombre, x, y): "mira" (hacia ese punto de la pantalla), "piensa", "eriza" (x de 0 a 1), "contenta" o "" (normal).
   · estado(): lo guardado ahora mismo, para calcular. cifras: las cuentas de chat-cifras.js (gasto, llego, semana), puras. */
(function(){
  var preguntas=[], vista=null;
  function pide(id,texto,fn){
    var p=preguntas.find(function(x){ return x.id===id; }), antes=p&&p.fn;
    if(p){ p.texto=texto; p.fn=fn; } else preguntas.push({id:id,texto:texto,fn:fn});
    if(vista) vista.repinta();
    return antes;
  }
  function manda(que,nada){ return function(a,b,c){ return vista?vista[que](a,b,c):nada; }; }
  window.MC_CHAT={pregunta:pide,di:manda("di",false),hoja:manda("hoja",{cierra:function(){}}),gesto:manda("gesto"),
    estado:function(){ return MC_ASIST.st&&MC_ASIST.st.current; },cifras:chatCifras};
})();
