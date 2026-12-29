/* EL CHAT DE LA ARDILLA. Va aparte del index: se pide al tocarla y, si no llega, se abre la hoja de ayuda de siempre (16-help-assistant).
   CONTRATO: lo que puede usar quien monte algo encima es `window.MC_CHAT` y nada más.
   · pregunta(id, texto, fn): un botón para preguntar. `texto()` la da en el idioma de ahora; `fn()` devuelve una respuesta o su promesa.
     Repetir un id lo sustituye en su sitio y devuelve la `fn` de antes: así se amplía una respuesta sin tocar este fichero.
   · di(respuesta): contesta en el hilo; con el chat cerrado no hace nada y devuelve false. respuesta = {yo, estado, frase, sigue, tarjeta, luego, botones, chips, gesto}.
     estado: la línea bajo «Pregúntame». frase: texto, o trozos con lo que va en negrita: ["Gastas ", {b:"26 €"}]. sigue: otra frase, en su bocadillo; luego: lo mismo, tras la tarjeta.
     yo: lo que ha elegido, en su burbuja. chips = [{texto, fn}]: qué contestar; mientras sea lo último dicho, salen en vez de las preguntas.
   · tarjeta = {titulo, lado, cifra, sub, bien, barras, lista, nota, pie, extra, iconos, botones}. `cifra` va en euros (null sale «—» y `sub` dice por qué).
     barras = {vals, letras, sel, marcas, curso, al(i)}; con `curso` (el mes sin acabar, o -1) la cola se eriza con lo gastado; `al(i)` devuelve {lado, cifra, sub, bien, voz} del mes que toca el dedo.
     Con `hasta`, las de antes de la elegida van con ella; con `fijo`, ya no se elige. extra(i): un adorno de React dentro de la tarjeta.
     lista = [{dia, mes, nombre, sub, importe, aprox}], importes en euros (`aprox` pone «≈»; `mes` es la línea bajo el día). El que oculta los importes es el chat: no los formatees antes.
     iconos: elementos de React, juntos a la izquierda, con el título grande y la nota al lado; así solo lleva `titulo`, `nota` y `botones`.
     nota: la letra pequeña del final. pie = {texto, ojo}: otra frase tras ella; con `ojo`, en su línea y resaltada.
   · botones = [{texto, fn, principal}]: al tocar, `fn()` puede devolver otra respuesta; si no, se repinta (pudo cambiar su tarjeta). Los de la tarjeta van dentro; los otros, debajo.
   · hoja(elemento, alto, escena): hoja encima con la ardilla asomada. `elemento`: uno de React o `function(cierra)` que lo devuelve; `alto`: tope en px.
     Devuelve {cierra}. Atrás, tirar, la X y el velo la cierran solos y vuelve al chat.
     escena = {en, llega(ella, capa)}: en vez de asomarse va entera a ese sitio de la hoja (un selector) y avisa al llegar.
   · cierra(): fuera el chat, con la hoja que tenga encima. repinta(estado): vuelve a pintar el hilo, con otra línea de estado si se da.
   · gesto(nombre, x, y): "mira" (hacia ese punto de la pantalla), "piensa", "eriza" (x de 0 a 1), "contenta" o "" (normal).
   · estado(): lo guardado ahora mismo, para calcular. cifras: las cuentas de chat-cifras.js (gasto, llego, semana), puras.
   · fin(): cómo acaba el mes la cuenta de los recibos, con la respuesta de la ayuda ({cue, vars}) y `apartado`,
     lo que falta de recibos si el saldo lo cubre (si no, null). Con el chat cerrado, null. */
(function(){
  var preguntas=[], vista=null;
  function pide(id,texto,fn){
    var p=preguntas.find(function(x){ return x.id===id; }), antes=p&&p.fn;
    if(p){ p.texto=texto; p.fn=fn; } else preguntas.push({id:id,texto:texto,fn:fn});
    if(vista) vista.repinta();
    return antes;
  }
  function manda(que,nada){ return function(a,b,c){ return vista?vista[que](a,b,c):nada; }; }
  window.MC_CHAT={pregunta:pide,di:manda("di",false),hoja:manda("hoja",{cierra:function(){}}),gesto:manda("gesto"),cierra:manda("cierra"),repinta:manda("repinta"),fin:manda("fin",null),
    estado:function(){ return MC_ASIST.st&&MC_ASIST.st.current; },cifras:chatCifras};

  /* Solo `transform` y `opacity`, y los colores del tema. En claro la cabecera va oscura por lo mismo que su círculo de Inicio: ella
     es blanca. En Cyberpunk la menta mezclada con su violeta sale gris: lo que pregunta uno y las barras van en el violeta de la
     maqueta aprobada. */
  var CSS=".v4-sheet.aely-help-sheet.ch-hoja{height:calc((100dvh - var(--safe-top) - 14px) / var(--zoom,1));max-height:calc((100dvh - var(--safe-top) - 14px) / var(--zoom,1));padding:0;}"+
    ".ch-hoja{--ch-yo:color-mix(in srgb,var(--mint) 24%,var(--sur2));--ch-barra:color-mix(in srgb,var(--mint) 26%,var(--sur2));}html[data-theme=cyber] .ch-hoja{--ch-yo:#40287C;--ch-barra:#3A2A68;}"+
    ".aely-help-back.ch-atras::before{background:rgba(5,3,10,.68);}"+
    ".ch-hoja>.v4-sheet-handle{position:absolute;top:10px;left:50%;margin:0 0 0 -20px;z-index:1;}"+
    ".ch-hoja>.aely-help-sheet-h{position:relative;display:block;height:118px;padding:0;border-bottom:1px solid var(--line);container-type:inline-size;}"+
    "html[data-theme=light] .ch-hoja>.aely-help-sheet-h{--text:#F4F4F6;--muted:#B9B9C2;--line-soft:#3A3A42;--sur:#26262C;background:linear-gradient(150deg,#1F1F25,#17171B);color:var(--text);border-radius:26px 26px 0 0;}"+
    ".ch-tit{position:absolute;left:18px;right:146px;bottom:16px;}"+
    ".ch-tit h1{font-size:25px;letter-spacing:-.3px;line-height:1.25;}"+
    ".ch-tit p{margin:2px 0 0;min-height:18px;font-size:13px;line-height:1.35;font-weight:500;color:var(--muted);}"+
    "@container (max-width:330px){.ch-tit h1{font-size:20px;}}"+
    ".ch-hoja .aely-help-x,.ch-panel>.aely-help-x{position:absolute;right:12px;top:14px;z-index:2;}"+
    ".ch-cabina{position:absolute;right:50px;bottom:0;width:98px;height:98px;}"+
    ".ch-ella{position:absolute;left:0;top:0;width:156px;height:156px;transform-origin:0 0;z-index:1;display:block;pointer-events:none;}.ch-ella *{pointer-events:none;}"+
    /* Las capas de lo que se mueve, fijas desde que nace: si nacían con la animación y morían al acabar, en su Android había un cuadro con la
       hoja sin fondo y la ardilla sin cola, y la cola saltaba al menearse (vídeo del 28/12/2026; lo mismo que el velo de .v4-sheet-back). */
    ".ch-ella,.ch-ella .ard-salto,.ch-ella .ard-cola,.ch-ella .ard-ojo,.ch-mira,.ch-sube>.ch-panel{will-change:transform;}.ch-patas i{will-change:transform,opacity;}"+
    // Asomada, solo se ve de los hombros arriba y entre cabeza y cola se veía lo de detrás: la cola se arrima al lomo y es un solo cuerpo.
    // El % es de la caja del hueco, 1,9 veces la ardilla (shell.html): aquí no se le cambia el tamaño, que la cola sale a la mitad.
    ".ch-asomada .ard-hueco{transform:translateX(-9.5%);}"+
    ".ch-ella .ard{width:156px;height:156px;}"+
    ".ch-cab,.ch-cv,.ch-mira{position:absolute;inset:0;width:100%;height:100%;display:block;}.ch-cab{transform-origin:37.1% 49.4%;}.ch-mira{transition:transform .14s ease-out;}"+
    ".ch-pelo{position:absolute;left:46.83%;top:21%;width:31.57%;height:55.29%;}.ch-cv,.ch-pelo{opacity:0;}"+
    ".ch-tira .ch-cv,.ch-pelos .ch-pelo{opacity:1;}.ch-tira .ard-cuerpo,.ch-pelos .ard-mece>img{opacity:0;}"+
    ".ch-feliz{position:absolute;left:22.6%;top:30.4%;width:11.2%;height:6.6%;overflow:visible;opacity:0;transform:rotate(-13.45deg);}.ch-contenta .ch-feliz{opacity:1;}.ch-contenta .ard-ojo{opacity:0;}"+
    ".ch-vuelo{position:absolute;inset:0;z-index:90;pointer-events:none;}.ch-fuera{position:fixed;z-index:12002;}"+
    ".ch-log.aely-help-body{position:relative;display:flex;flex-direction:column;gap:12px;padding:16px 16px 20px;}.ch-log>*{flex:none;margin:0;}.ch-log::before{content:\"\";flex:1 1 0;margin-bottom:-12px;}"+
    ".ch-log.ch-vacia::before{display:none;}.ch-log>.ch-bienv{flex:1 0 auto;display:grid;place-content:center;justify-items:center;gap:4px;text-align:center;padding:12px 0 20px;font-size:15px;font-weight:600;color:var(--muted);}"+
    ".ch-bienv b{font-size:29px;font-weight:560;letter-spacing:-.3px;line-height:1.2;color:var(--text);text-wrap:balance;}"+
    ".ch-dice,.ch-yo,.ch-log .aely-help-answer>.aely-help-phrase{padding:11px 15px;font-size:16px;line-height:1.42;overflow-wrap:anywhere;color:var(--text);}"+
    ".ch-dice,.ch-log .aely-help-answer>.aely-help-phrase{align-self:flex-start;max-width:88%;border:1px solid var(--line);border-radius:18px 18px 18px 6px;background:var(--sur2);font-weight:550;text-wrap:pretty;}"+
    ".ch-yo{align-self:flex-end;max-width:84%;border-radius:18px 18px 6px 18px;background:var(--ch-yo);font-weight:600;}"+
    ".ch-puntos{align-self:flex-start;display:flex;gap:6px;padding:17px 16px;border:1px solid var(--line);border-radius:18px 18px 18px 6px;background:var(--sur2);}"+
    ".ch-puntos i{width:8px;height:8px;border-radius:50%;background:var(--mint);animation:chpunto .72s ease-in-out infinite;}.ch-puntos i:nth-child(2){animation-delay:.12s;}.ch-puntos i:nth-child(3){animation-delay:.24s;}"+
    ".ch-resp{display:flex;flex-direction:column;gap:12px;}.ch-entra{animation:chentra .32s cubic-bezier(.22,.61,.36,1) both;}"+
    ".ch-log>.aely-help-answer{align-self:stretch;}.ch-log .aely-help-answer>.aely-help-phrase{width:fit-content;margin:0;letter-spacing:0;}.ch-log .aely-help-answer>.hint{margin:0 0 6px;}"+
    ".ch-log>.aely-help-topics{gap:8px;}.ch-chip{min-height:46px;padding:10px 16px;border-radius:14px;border:1px solid color-mix(in srgb,var(--mint) 42%,transparent);background:color-mix(in srgb,var(--mint) 9%,transparent);color:var(--mint-hi,var(--mint));font-family:inherit;font-size:15px;font-weight:700;line-height:1.25;text-align:left;cursor:pointer;transition:transform .15s;}"+
    "html[data-theme=light] .ch-chip{color:var(--mint);}.ch-chip:active{transform:scale(.98);}.ch-chip.ch-mas{border-color:var(--line);background:none;color:var(--muted);}"+
    ".ch-tarj{position:relative;padding:16px;border:1px solid var(--line);border-top:2px solid color-mix(in srgb,var(--mint) 55%,var(--line));border-radius:24px;background:linear-gradient(180deg,var(--sur),var(--bg-2));}"+
    ".ch-th{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:0 10px;font-size:14px;font-weight:700;color:var(--muted);}.ch-th b{color:var(--text);font-weight:800;font-size:15px;}.ch-th span{white-space:nowrap;}"+
    ".ch-cifra{font:560 44px/1.08 'Fraunces',Georgia,serif;letter-spacing:-1.3px;margin-top:4px;font-variation-settings:\"opsz\" 40;color:var(--text);white-space:nowrap;}.ch-cifra span{font-size:23px;color:var(--muted);letter-spacing:-.4px;}"+
    ".ch-sub{font-size:14px;font-weight:650;color:var(--tan);line-height:1.4;margin-top:2px;min-height:20px;}.ch-sub.ch-ok{color:var(--mint);}"+
    ".ch-calc{display:flex;align-items:center;gap:5px;font-size:11.5px;color:var(--muted-2);font-weight:550;margin-top:5px;line-height:1.35;}.ch-calc svg{width:11px;height:13px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;}"+
    ".ch-nota{font-size:13px;color:var(--muted);line-height:1.4;margin-top:8px;}.ch-nota .aely-help-phrase{font:inherit;letter-spacing:inherit;}.ch-nota .ch-ojo{display:block;margin-top:6px;font-size:14px;font-weight:650;color:var(--text);}"+
    ".ch-barras{display:flex;align-items:flex-end;height:134px;margin:8px -4px 0;touch-action:pan-y;cursor:pointer;border-radius:12px;user-select:none;-webkit-user-select:none;}"+
    ".ch-bc{flex:1;min-width:0;height:100%;padding:0 2.5px;display:flex;flex-direction:column;justify-content:flex-end;}"+
    ".ch-bc i{display:block;border-radius:6px;background:var(--ch-barra);transform-origin:50% 100%;animation:chcrece .36s cubic-bezier(.22,.61,.36,1) both;}"+
    ".ch-bc b{font-size:11px;font-weight:700;color:var(--muted-2);text-align:center;height:22px;line-height:24px;flex:none;}.ch-bc u{width:6px;height:6px;border-radius:50%;background:var(--tan);margin:0 auto 6px;flex:none;}"+
    ".ch-bc.ch-on i{background:linear-gradient(180deg,var(--mint-hi,var(--mint)),var(--mint));}.ch-bc.ch-on b{color:var(--mint);}.ch-bc.ch-va i{background:var(--mint);}"+
    ".ch-lista{margin-top:10px;}.ch-cargo{display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--line);}.ch-cargo:first-child{border-top:0;}"+
    ".ch-dt{width:44px;text-align:center;flex:none;}.ch-dt b{display:block;font:600 19px/1 'Fraunces',serif;}.ch-dt span{display:block;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:var(--muted-2);font-weight:700;margin-top:3px;}"+
    ".ch-nm{flex:1;min-width:0;font-weight:700;font-size:15px;line-height:1.3;overflow-wrap:anywhere;}.ch-nm span{display:block;font-size:12.5px;color:var(--muted);font-weight:500;margin-top:2px;}.ch-am{font:550 17px 'Fraunces',serif;white-space:nowrap;}"+
    ".ch-aviso{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;}.ch-aviso>div:last-child{flex:1 1 150px;min-width:0;overflow-wrap:anywhere;}.ch-aviso b{display:block;font-size:20px;font-weight:600;line-height:1.2;}.ch-aviso .ch-nota{margin-top:3px;}"+
    ".ch-ics{display:flex;flex:none;}.ch-ics>span{padding:3px;margin:-3px;border-radius:16px;background:var(--sur);}.ch-ics>span+span{margin-left:-11px;}"+
    ".ch-btn{width:100%;min-height:50px;border-radius:14px;font-size:15px;}.ch-tarj .ch-btn{margin-top:14px;}"+
    ".ch-hoja>.aely-help-composer{flex-direction:row;align-items:flex-end;padding:10px 12px calc(10px + var(--safe-bottom));background:var(--bg-2);}.aely-help-back[data-help-kb=\"1\"] .ch-hoja>.aely-help-composer{padding-bottom:10px;}"+
    ".ch-hoja .aely-help-q{flex:1;width:auto;min-width:0;min-height:48px;height:48px;border-radius:14px;padding:12px 14px;line-height:22px;field-sizing:content;}@supports (field-sizing:content){.ch-hoja .aely-help-q{height:auto;}}"+
    ".ch-hoja .aely-help-send{flex:none;width:auto;height:48px;border-radius:14px;padding:0 16px;font-size:15px;}"+
    ".ch-encima::before{background:rgba(5,3,10,.68);}.v4-sheet.ch-sube{position:relative;display:block;overflow:visible;max-height:none;background:none;border:0;padding:0;box-shadow:none;}"+
    ".ch-asoma{position:absolute;right:26px;bottom:100%;width:126px;height:84px;}.ch-patas{position:absolute;right:0;top:0;width:100%;height:0;pointer-events:none;z-index:2;}"+
    ".ch-patas i{position:absolute;top:-6px;width:17px;height:12px;border-radius:9px 9px 8px 8px;background:linear-gradient(180deg,#fff,#E4E5EA);box-shadow:0 2px 3px rgba(0,0,0,.28);transform:translateY(-3px);opacity:0;transition:transform .18s,opacity .12s;}"+
    ".ch-patas i:nth-child(1){right:115px;}.ch-patas i:nth-child(2){right:90px;}.ch-patas.ch-on i{transform:none;opacity:1;}"+
    ".ch-panel{position:relative;z-index:1;display:flex;flex-direction:column;overflow:hidden;background:var(--bg-2);border:1px solid var(--line);border-bottom:0;border-radius:26px 26px 0 0;box-shadow:0 -8px 28px rgba(0,0,0,.28);padding-top:12px;}"+
    ".ch-panel>.v4-sheet-body{padding:10px 18px calc(18px + var(--safe-bottom));overscroll-behavior:none;scrollbar-width:none;}.ch-panel>.v4-sheet-body::-webkit-scrollbar{display:none;}"+
    "@keyframes chpunto{0%,60%,100%{transform:none;opacity:.45}30%{transform:translateY(-5px);opacity:1}}@keyframes chentra{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}@keyframes chcrece{from{transform:scaleY(.04)}to{transform:none}}"+
    "html.reduce-motion :is(.ch-entra,.ch-puntos i,.ch-bc i){animation:none;}@media (prefers-reduced-motion:reduce){:is(.ch-entra,.ch-puntos i,.ch-bc i){animation:none;}}";
  var estilo=document.createElement("style"); estilo.textContent=CSS; document.head.appendChild(estilo);

  var h=React.createElement;
  // Sin tildes ni signos: «en que se me va el dinero» escrito a mano es la misma pregunta que el botón.
  function llano(s){ return String(s||"").normalize("NFD").replace(/[^a-zA-Z0-9 ]/g,"").replace(/\s+/g," ").trim().toLowerCase(); }
  function frase(f){ return Array.isArray(f)?f.map(function(x,i){ return x&&x.b!=null?h("b",{key:i},x.b):x; }):f; }
  function cifra(n){
    if(n==null) return "—";
    var p=eurParts(n);
    return [p.sign+p.ent,h("span",{key:"d"},(DISP.oculto?"":p.sep+p.dec)+"\u00a0"+p.sym)];
  }

  function Barras(p){
    var b=p.b, n=b.vals.length, ref=React.useRef(null), dedo=React.useRef(false);
    var tope=Math.max.apply(null,b.vals.map(function(v){ return v||0; }).concat(1e-9));
    // Con los importes ocultos la altura también los contaría: todas iguales.
    var parte=function(i){ return DISP.oculto?.5:Math.max(0,b.vals[i]||0)/tope; };
    var va=function(e){
      var r=ref.current.getBoundingClientRect(), i=Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left)/r.width*n)));
      if(p.ella){ p.ella.mira(e.clientX,e.clientY); if(!DISP.oculto&&b.curso!=null) p.ella.eriza(chatCifras.cola(b.vals,i,b.curso)); }
      if(i!==p.sel) p.pon(i);
    };
    var fin=function(){ if(!dedo.current) return; dedo.current=false; if(p.ella) p.ella.suelta(); };
    var info=b.al?b.al(p.sel)||{}:{};
    return h("div",{ref:ref,className:"ch-barras",role:"slider",tabIndex:0,"aria-label":p.nombre,"aria-valuemin":1,"aria-valuemax":n,"aria-valuenow":p.sel+1,
      "aria-valuetext":info.voz||[info.lado,info.cifra==null?"—":eur(info.cifra),info.sub].filter(Boolean).join(", "),
      onPointerDown:function(e){ dedo.current=true; try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(x){} va(e); },
      onPointerMove:function(e){ if(dedo.current) va(e); },onPointerUp:fin,onPointerCancel:fin,
      onKeyDown:function(e){ var d={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key]; if(!d) return; e.preventDefault(); p.pon(Math.max(0,Math.min(n-1,p.sel+d))); }},
      b.vals.map(function(v,i){
        return h("div",{key:i,className:"ch-bc"+(i===p.sel?" ch-on":b.hasta&&i<p.sel?" ch-va":"")},(b.marcas||[]).indexOf(i)>=0&&h("u"),
          h("i",{style:{height:(v==null?3:Math.max(6,parte(i)*((b.marcas||[]).length?100:108)))+"px",animationDelay:i*18+"ms"}}),h("b",null,b.letras[i]));
      }));
  }
  function Botones(p){
    return (p.lista||[]).map(function(b,i){
      return h("button",{key:i,type:"button",className:"btn ch-btn "+(b.principal?"btn-primary":"btn-ghost"),onClick:function(){ p.toca(b); }},b.texto);
    });
  }
  function Tarjeta(p){
    var c=p.c, b=c.barras, s=React.useState(b?(b.sel!=null?b.sel:b.vals.length-1):0), al=b&&b.al&&b.al(s[0]), d=al?Object.assign({},c,al):c;
    if(c.iconos) return h("div",{className:"ch-tarj"},
      h("div",{className:"ch-aviso"},h("div",{className:"ch-ics","aria-hidden":"true"},c.iconos.map(function(x,i){ return h("span",{key:i},x); })),
        h("div",null,h("b",{className:"serif"},c.titulo),c.nota&&h("div",{className:"ch-nota"},c.nota))),
      h(Botones,{lista:c.botones,toca:p.toca}));
    return h("div",{className:"ch-tarj"},
      h("div",{className:"ch-th"},h("b",null,c.titulo),d.lado&&h("span",null,d.lado)),
      d.cifra!==undefined&&h("div",{className:"ch-cifra"},cifra(d.cifra)),
      d.sub&&h("div",{className:"ch-sub"+(d.bien?" ch-ok":"")},d.sub),
      h("div",{className:"ch-calc"},h("svg",{viewBox:"0 0 11 13","aria-hidden":"true"},h("rect",{x:1,y:1,width:9,height:11,rx:2}),h("path",{d:"M4.4 9.8h2.2"})),t("ch_calc")),
      c.extra&&c.extra(s[0]),b&&h(Barras,{b:b,sel:s[0],pon:function(i){ if(!b.fijo) s[1](i); },ella:p.ella,nombre:c.titulo}),
      c.lista&&c.lista.length>0&&h("div",{className:"ch-lista"},c.lista.map(function(x,i){
        return h("div",{key:i,className:"ch-cargo"},h("div",{className:"ch-dt"},h("b",null,x.dia==null?"—":x.dia),x.mes&&h("span",null,x.mes)),
          h("div",{className:"ch-nm"},x.nombre,x.sub&&h("span",null,x.sub)),h("div",{className:"ch-am"},x.importe==null?"—":(x.aprox?"≈ ":"")+eur(x.importe)));
      })),
      (c.nota||c.pie)&&h("div",{className:"ch-nota"},c.nota,c.nota&&c.pie&&" ",c.pie&&h("span",{className:"aely-help-phrase"+(c.pie.ojo?" ch-ojo":"")},c.pie.texto)),
      h(Botones,{lista:c.botones,toca:p.toca}));
  }

  // La hoja de encima: ella sube a asomarse por el borde y, al cerrar, vuelve a la cabecera.
  function Encima(p){
    var swipe=useSheetSwipe(true,p.fuera), atras=React.useRef(null), asoma=React.useRef(null), panel=React.useRef(null), s=React.useState(false), nace=React.useRef(Date.now()), en=p.o.escena;
    var cierra=function(){ swipe.close(p.fuera); };
    p.o.cierra=cierra;
    useBackClose(true,cierra);
    React.useLayoutEffect(function(){
      var ella=p.ella(), ido=false, antes=document.activeElement;
      var baja=function(){ if(ido) return; ido=true; s[1](false); p.vuelve(); };
      // Las patas se agarran al borde a la vez que ella asoma, y se sueltan a la vez que se agacha (`baja`).
      if(ella&&en) ella.ve({e:panel.current.querySelector(en.en),a:156,x:0,y:0,hoja:swipe.sheetRef.current},p.capa(),function(){ if(!ido) en.llega(ella,p.capa()); });
      else if(ella) ella.cambia({e:asoma.current,a:126,x:0,y:14,asoma:true},function(){ if(!ido) s[1](true); });
      var ojo=new MutationObserver(function(){ if(atras.current&&atras.current.classList.contains("v4-sheet-out")) baja(); });
      ojo.observe(atras.current,{attributes:true,attributeFilter:["class"]});
      var x=panel.current.querySelector(".aely-help-x"); if(x) x.focus({preventScroll:true});
      // Delante de los de la hoja del chat: Escape y Tab son de esta.
      var tecla=function(e){
        if(document.documentElement.classList.contains("ask-open")||e.key!=="Escape"&&e.key!=="Tab") return;
        e.stopImmediatePropagation();
        if(e.key==="Escape"){ e.preventDefault(); cierra(); } else if(!mcTabTrap(e,panel.current)) e.preventDefault();
      };
      document.addEventListener("keydown",tecla,true);
      return function(){ ojo.disconnect(); document.removeEventListener("keydown",tecla,true); baja(); if(ella) ella.ya(); if(antes&&antes.focus) antes.focus({preventScroll:true}); };
    },[]);
    return h("div",{ref:atras,className:"v4-sheet-back ch-encima",
      // El segundo toque de un doble toque cae ya en el velo: la hoja se iba nada más salir.
      onClick:function(e){ e.stopPropagation(); if(Date.now()-nace.current>400) cierra(); }},
      h("div",Object.assign({className:"v4-sheet ch-sube",ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
        h("div",{ref:asoma,className:"ch-asoma","aria-hidden":"true"}),
        h("div",{className:"ch-patas"+(s[0]?" ch-on":""),"aria-hidden":"true"},h("i"),h("i")),
        h("div",{ref:panel,className:"ch-panel",role:"dialog","aria-modal":"true",style:{maxHeight:"min("+(p.o.alto||640)+"px,calc((100dvh - var(--safe-top)) / var(--zoom,1) - 110px))"}},
          h("div",{className:"v4-sheet-handle"}),
          h("button",{type:"button",className:"aely-help-x","aria-label":t("au_close"),onClick:cierra},"✕"),
          h("div",{className:"v4-sheet-body"},typeof p.o.que==="function"?p.o.que(cierra):p.o.que))));
  }

  /* La hoja del chat. Lo que contesta la ayuda de siempre (órdenes, temas, permiso de la IA) lo sigue llevando HelpAssistant y llega
     ya pintado en `p.respuesta`; aquí solo se le da sitio en el hilo. hilo: {yo}, {r}: respuesta, {viva}: la de la ayuda, {viejo}. */
  window.ChatArdilla=function(p){
    var hl=React.useState([]), hilo=hl[0], setHilo=hl[1], pen=React.useState(false), piensa=pen[0], es=React.useState(""), mt=React.useState(false), rp=React.useState(0), en=React.useState(null);
    var atras=React.useRef(null), cabina=React.useRef(null), capa=React.useRef(null), log=React.useRef(null), ella=React.useRef(null), turno=React.useRef(0), nid=React.useRef(0), hecha=React.useRef(""), sobre=React.useRef(null);
    var pp=React.useRef(p); pp.current=p;
    var sitio=function(){ return {e:cabina.current,a:98,x:0,y:6.6}; };
    var mete=function(){
      var nuevos=[].slice.call(arguments), a=pp.current.answer;
      setHilo(function(v){
        // Solo hay una respuesta viva de la ayuda: al preguntar otra cosa, la de antes se queda en su frase.
        return v.map(function(x){ return x.viva?(a?{id:x.id,viejo:a.phrase}:null):x; }).filter(Boolean).concat(nuevos.map(function(x){ return Object.assign({id:++nid.current},x); }));
      });
    };
    var di=function(r){
      if(!r||!(r.frase||r.sigue||r.tarjeta||r.botones)) return false;
      var yo=r.yo?[{yo:r.yo}]:[];
      pp.current.corta(); turno.current++; pen[1](false); mete.apply(null,yo.concat({r:r})); es[1](r.estado||""); mt[1](false);
      if(ella.current) ella.current.gesto(r.gesto||"");
      return true;
    };
    // `fn` puede tardar o fallar: los puntos salen mientras tanto y el fallo se dice, no se queda pensando.
    var espera=function(fn,ms){
      var yo=++turno.current;
      pen[1](true); es[1](t("ch_mirando")); if(ella.current) ella.current.gesto("piensa");
      Promise.all([Promise.resolve().then(fn),new Promise(function(ok){ setTimeout(ok,ms); })]).then(function(x){ return x[0]; },function(){ return {frase:t("ch_falla")}; }).then(function(r){
        if(yo!==turno.current||!vista) return;
        if(!di(r)){ pen[1](false); es[1](""); if(ella.current) ella.current.gesto(""); }
      });
    };
    var responde=function(q){ p.corta(); mete({yo:q.texto()}); hecha.current=q.id; espera(q.fn,mcReduced()?200:760); };
    var toca=function(b){
      var r=b.fn&&b.fn();
      if(r&&typeof r.then==="function") espera(function(){ return r; },300); else if(r&&typeof r==="object") di(r); else rp[1](function(n){ return n+1; });
    };
    var envia=function(e){
      if(e) e.preventDefault();
      // Enviar vacía la casilla, así que el botón no se apaga con ella: tocarlo sin texto lleva a escribir.
      var texto=p.question.trim(); if(p.busy) return;
      if(!texto){ var q0=document.getElementById("help-question"); if(q0) q0.focus(); return; }
      var q=preguntas.find(function(x){ return llano(x.texto())===llano(texto); });
      if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
      p.setQuestion("");
      if(q) return responde(q);
      turno.current++; pen[1](false); es[1](""); mt[1](false); hecha.current="";
      if(ella.current) ella.current.gesto("");
      mete({yo:texto},{viva:true}); p.corta(); p.send();
    };
    var tema=function(x){
      turno.current++; hecha.current=""; mt[1](false);
      mete({yo:t(x.title)},{viva:true}); p.corta(); p.tema(x);
    };
    React.useLayoutEffect(function(){
      var hoja=atras.current.querySelector(".ch-hoja"), el=ella.current=chatElla();
      el.sale(Object.assign(sitio(),{hoja:hoja}),capa.current);
      var ojo=new MutationObserver(function(){ if(atras.current&&atras.current.classList.contains("v4-sheet-out")) el.vuelve(); });
      ojo.observe(atras.current,{attributes:true,attributeFilter:["class"]});
      var esta=vista={repinta:function(e){ if(e!=null) es[1](e); rp[1](function(n){ return n+1; }); },cierra:function(){ pp.current.requestClose(); if(sobre.current&&sobre.current.cierra) sobre.current.cierra(); },di:di,fin:function(){ var s=helpSnapAhora(pp.current.snap); return Object.assign({apartado:s.apartado?s.pendingTotal:null},helpAnswerFromSnap("end_of_month",s)); },gesto:function(a,x,y){ el.gesto(a,x,y); },
        hoja:function(que,alto,escena){ var o=sobre.current={que:que,alto:alto,escena:escena,id:++nid.current}; en[1](o); return {cierra:function(){ if(o.cierra) o.cierra(); }}; }};
      return function(){ if(vista===esta) vista=null; turno.current++; ojo.disconnect(); el.fuera(); ella.current=null; };
    },[]);
    /* El hilo va pegado abajo mientras es corto: al llegar la respuesta, lo que ya estaba subía 466 px de un fotograma a otro
       (barrido del 26/12/2026). La foto se hace al dibujar, con la página aún como estaba: cada cosa se desliza desde donde se
       veía, y lo nuevo viaja con lo que tiene encima. Si lo que cambia es el alto del hilo (el teclado), no se toca.
       Todo sale a la vez y con la misma curva, así que lo que no se pisa al salir no se pisa nunca. Lo que ya estaba debajo de
       algo nuevo no cabe donde estaba («Hecho.» nacía encima de las preguntas, 29/12/2026): entra detrás, apareciendo. */
    var viajes=React.useRef(new WeakMap());
    var foto=function(){ var l=log.current; return l&&{alto:l.clientHeight,y:l.scrollTop,l:[].map.call(l.children,function(x){ return [x,x.offsetTop,x.offsetHeight]; })}; }, antes=foto();
    React.useLayoutEffect(function(){
      var ya=foto(), d=0, fin=-1e9, va=viajes.current;
      if(!antes||antes.alto!==ya.alto||mcReduced()) return;
      var l=ya.l.map(function(a){ var v=antes.l.find(function(b){ return b[0]===a[0]; }); return {el:a[0],y:a[1],alto:a[2],d:v&&v[1]-antes.y-(a[1]-ya.y),igual:v&&v[2]===a[2]}; });
      if(l.length===antes.l.length&&l.every(function(x){ return x.igual&&Math.abs(x.d)<=1; })) return;
      l.forEach(function(x){
        // Lo que le quedaba por andar del viaje anterior, para seguir desde donde se ve.
        var a=va.get(x.el), p=a&&a.v.playState==="running"?a.v.effect.getComputedTiming().progress:null, suyo=x.d==null?null:x.d+(p==null?0:a.d*(1-p)), tarde=suyo!=null&&x.y+suyo<fin-1;
        if(suyo!=null&&!tarde) d=suyo;
        fin=x.y+x.alto+d;
        if(a){ a.v.cancel(); va.delete(x.el); }
        if(!x.el.animate) return;
        var como={duration:320,easing:"cubic-bezier(.22,.61,.36,1)"};
        if(tarde) x.el.animate([{opacity:0},{opacity:1}],como);
        if(Math.abs(d)>1) va.set(x.el,{d:d,v:x.el.animate([{transform:"translateY("+d+"px)"},{transform:"none"}],Object.assign({composite:"add"},como))});
      });
    });
    // Lo último que ha preguntado, arriba; lo que le contesta, debajo. El final, por las cajas: lo que aún viaja alarga scrollHeight.
    React.useEffect(function(){
      var l=log.current, yos=l.querySelectorAll(".ch-yo"), u=yos[yos.length-1], z=l.lastElementChild;
      if(u) l.scrollTo({top:Math.max(0,Math.min(u.offsetTop-16,z.offsetTop+z.offsetHeight+20-l.clientHeight)),behavior:mcReduced()?"auto":"smooth"});
    },[hilo,piensa,p.answer]);
    var n=hilo.length, ult=n&&hilo[n-1], pensando=piensa||p.busy&&!p.answer, elige=ult&&ult.r&&ult.r.chips;
    var hola=greet();
    return h("div",{ref:atras,className:"v4-sheet-back aely-help-back ch-atras",onClick:p.requestClose,"data-help-kb":p.kb?"1":"0"},
      h("div",Object.assign({className:"v4-sheet aely-help-sheet ch-hoja","data-sheet":"help",role:"dialog","aria-modal":"true","aria-labelledby":"help-title",style:p.sheetStyle,ref:p.sheetRef,inert:en[0]?"":undefined,onClick:function(e){ e.stopPropagation(); }},p.sheetTouch),
        h("div",{className:"v4-sheet-handle"}),
        h("div",{className:"aely-help-sheet-h"},
          h("div",{className:"ch-tit"},h("h1",{id:"help-title",className:"serif"},t("help_title")),h("p",{className:"ch-estado"},es[0]||t("ch_miro"))),
          h("div",{ref:cabina,className:"ch-cabina","aria-hidden":"true"}),
          h("button",{type:"button",className:"aely-help-x","data-act":"back","aria-label":t("au_close"),onClick:p.requestClose},"✕")),
        h("div",{ref:log,className:"aely-help-body v4-sheet-body ch-log"+(n?"":" ch-vacia")},
          n?h("div",{className:"ch-dice"},t("ch_que")):h("div",{className:"aely-help-intro ch-bienv"},h("span",null,hola),h("b",{className:"serif"},t("ch_que"))),
          p.estadoIA,
          hilo.map(function(x){
            if(x.yo) return h("div",{key:x.id,className:"ch-yo ch-entra"},x.yo);
            if(x.viejo) return h("div",{key:x.id,className:"ch-dice"},x.viejo);
            if(x.viva) return p.respuesta&&h(React.Fragment,{key:x.id},p.respuesta);
            return h("div",Object.assign({key:x.id,className:"ch-resp ch-entra"},x===ult&&!piensa?{role:"status","aria-live":"polite"}:null),
              x.r.frase&&h("div",{className:"ch-dice"},frase(x.r.frase)),x.r.sigue&&h("div",{className:"ch-dice"},frase(x.r.sigue)),x.r.tarjeta&&h(Tarjeta,{c:x.r.tarjeta,ella:ella.current,toca:toca}),x.r.luego&&h("div",{className:"ch-dice"},frase(x.r.luego)),h(Botones,{lista:x.r.botones,toca:toca}));
          }),
          pensando&&h("div",{className:"ch-puntos ch-entra","aria-label":t("ch_mirando")},h("i"),h("i"),h("i")),
          p.avisoIA&&h("div",{className:"hint aely-help-remote-note",role:"alert","aria-live":"assertive"},p.avisoIA),
          !pensando&&h("div",{className:"aely-help-topics"},
            mt[0]?p.temas.map(function(x){ return h("button",{key:x.id,type:"button",className:"rchip aely-help-topic",onClick:function(){ tema(x); }},t(x.title)); }):
              elige?elige.map(function(b){ return h("button",{key:b.texto,type:"button",className:"ch-chip",onClick:function(){ toca(b); }},b.texto); }):
              preguntas.filter(function(q){ return q.id!==hecha.current; }).map(function(q){ return h("button",{key:q.id,type:"button",className:"ch-chip","data-pregunta":q.id,onClick:function(){ responde(q); }},q.texto()); })
                .concat(h("button",{key:"mas",type:"button",className:"ch-chip ch-mas",onClick:function(){ mt[1](true); }},t("ch_mas"))))),
        h("form",{className:"aely-help-composer",onSubmit:envia},
          h("textarea",{id:"help-question",className:"v4-bills-search aely-help-q",rows:1,maxLength:600,value:p.question,enterKeyHint:"send",placeholder:t("ch_escribe"),"aria-label":t("help_question"),
            onTouchStart:function(e){ e.stopPropagation(); },onTouchMove:function(e){ e.stopPropagation(); },onChange:function(e){ p.setQuestion(e.target.value); },
            onKeyDown:function(e){ if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing) envia(e); }}),
          h("button",{type:"submit",className:"btn btn-primary aely-help-send",disabled:p.busy},t(p.busy?"help_wait":"help_send")))),
      h("div",{ref:capa,className:"ch-vuelo","aria-hidden":"true"}),
      en[0]&&h(Encima,{key:en[0].id,o:en[0],ella:function(){ return ella.current; },capa:function(){ return capa.current; },fuera:function(){ sobre.current=null; en[1](null); },
        vuelve:function(){ if(ella.current&&cabina.current&&!atras.current.classList.contains("v4-sheet-out")) ella.current.cambia(sitio()); }}));
  };
  function greet(){
    var m=String(window.__mcEmail||"").split("@")[0].replace(/[._]/g," ").trim().split(/\s+/)[0]||"";
    return m?tf("v4_hola",{n:m.charAt(0).toUpperCase()+m.slice(1)}):t("v4_hola_anon");
  }
})();
