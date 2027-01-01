/* Solo la WebView con desplazamiento nativo necesita este carril y sus estilos.
   La copia local se pide durante la entrada, antes de montar las páginas. */
(function(){
  const css=document.createElement("style");
  css.textContent=`
  /* El fundido de color repinta los dos textos y sus SVG durante 200 ms por
     pasada. En el carril de Android la selección cambia de color de una vez.
     Los saltos de los iconos y el viaje de la rayita conservan sus animaciones. */
  .nav-sin-blur .botnav-nativa .botnav-tab{transition:none;}
  /* La raíz crece con su contenido. Un porcentaje de ese alto indefinido
     pierde los 64 px. Usar el alto visible sin los dos rellenos de .page. */
  .track-nativo>.page[data-raiz] .gx-root.gx-ciclos-al-bajar{
    min-height:calc(var(--alto-pagina) + 64px - var(--safe-top) - 10px - 108px - var(--safe-bottom));}
  /* WebView Android. Una sola raíz a pantalla completa para la ola y para las pestañas.
     Un scroller vertical DENTRO de otro horizontal no sirve: el recorte del padre
     impide que Chromium lo promocione. La columna activa da el alto a la fila entera.
     Las vecinas se quedan en la parte visible, cada una en su propio scrollTop. */
  .track.track-nativo{position:fixed;inset:0;width:100%;z-index:35;
    display:grid;grid-auto-flow:column;grid-auto-columns:100%;grid-template-rows:minmax(100%,auto);align-items:start;
    transform:none!important;will-change:auto;overflow:auto;overscroll-behavior:none auto;overflow-anchor:none;
    scroll-snap-type:x mandatory;scrollbar-width:none;--alto-pagina:calc(100dvh / var(--zoom,1));}
  .track.track-nativo>.page{position:sticky;inset:auto;top:0;z-index:2;margin:0;width:100%;max-width:none;
    height:var(--alto-pagina);padding-top:calc(var(--safe-top) + 10px);touch-action:auto;overflow:hidden;
    scroll-snap-align:none start;scroll-snap-stop:always;overscroll-behavior-y:auto;contain:none;}
  .track.track-nativo>.page[data-raiz]{position:relative;height:max-content;min-height:calc(var(--alto-pagina) + 1px);overflow:clip visible;}
  /* Con la Y en el carril, el borde donde se fija cada cabecera ya no incluye el
     relleno superior de la columna. Mantenerlo también en la raíz y al cederla. */
  .track.track-nativo>.page[data-raiz]::before,
  .track-nativo>.page[data-raiz] .v4-plan-techo,
  html:not(.mc-ancho) .track-nativo>.page[data-raiz] .gx-head{top:calc(var(--safe-top) + 10px);}
  html.mc-ancho .track-nativo>.page[data-raiz] .gx-root>.gx-izq{top:calc(var(--safe-top) + 18px);}
  /* El lavado y la nieve están fijos. Una copia opaca en cada cabecera
     viajaba sobre ellos como un rectángulo. Cubrir la lista solo si ha
     bajado, también mientras se ve de lado como vecina. */
  .track-nativo>.page:not([data-bajada]) :is(.gx-head,.v4-plan-techo)::before{visibility:hidden;}
  /* Girar el móvil no puede despromover y volver a promover la raíz: Chromium
     pierde la altura al volver. Centrar el contenido dentro de la pantalla. */
  html:not(.mc-ancho) .track.track-nativo>.page{padding-inline:max(18px,calc((100% - var(--col)) / 2 + 18px));}
  .track.track-nativo.scroll-host-park>.page:not(.page-scroll-host){visibility:visible;pointer-events:auto;}
  /* Al pasar de Perfil a Ajustes, alternar overflow en cada arrastre y
     suelta desmontaba la capa con todo Inicio. La tapa intercepta los
     nuevos contactos y touch-action separa el primer dedo antes de mover. */
  html:is(.bills-open,.sheet-open) .track.track-nativo,.track.track-nativo.gx-ordenando{overflow:hidden;}
  /* Solo en Inicio en reposo la derecha del dedo abre Ajustes. En plena salida
     aún se puede tocar la parte visible de Inicio para invertir la pasada.
     Chromium decide el eje ya al tocar. pan-right permite el dedo a la izquierda. */
  .track-nativo.scroll-host-park>.page-scroll-host[data-pag="dash"]{touch-action:pan-right pan-y;}
  /* Cuando el tirón abre el perfil, Inicio no debe estirarse debajo.
     Elegir antes de tocar. Se puede seguir bajando y volver desde mitad. */
  .track-nativo.scroll-host-park>.page-scroll-host[data-pag="dash"]:not([data-bajada]){touch-action:pan-right pan-down;}
  /* Los gestos locales (gráfica, calendario, buscador) y las tiras de filtros conservan
     el eje horizontal, incluso al tirar desde el último chip. */
  .track-nativo [data-noswipe]{touch-action:pan-y;}
  /* En el primer chip se admite el dedo hacia la izquierda y la lista
     vertical. Al mover la tira, bordeFila abre también la vuelta y protege
     el otro extremo. Incluye los huecos entre botones. */
  html:has(.track-nativo) :is(${mcFilasAndroid()}){
    touch-action:var(--mc-fila-x,pan-right pan-y);overscroll-behavior-x:contain;}
  /* Al mantener las vecinas visibles, "both" dejaba las entradas ya acabadas en
     capas propias. El último estado ya lo da el CSS de reposo. También las cifras
     de Gastos solo necesitan capa mientras giran (35 → 17 capas en la lista). */
  .track-nativo :is(.rise,.v4-stackbar i,.v4-goal .bar i,.v4-account-spark i,.v4-debt-bar i){animation-fill-mode:backwards;}
  .track-nativo .gx-dig-tira{will-change:auto;}
`;
  document.head.appendChild(css);
})();

function mcAlBajarAndroid(carril,pg,fn){
  let antes=mcScrollPagina(pg).scrollTop;
  const avisa=function(e){
    const sc=mcScrollPagina(pg);
    if(sc!==e.target||sc.scrollTop===antes) return;
    antes=sc.scrollTop;
    fn();
  };
  pg.addEventListener("scroll",avisa,{passive:true});
  carril.addEventListener("scroll",avisa,{passive:true});
  return function(){
    pg.removeEventListener("scroll",avisa);
    carril.removeEventListener("scroll",avisa);
  };
}

function mcAnimaCajonAndroid(el,abre,paso,t,toX,w,cajonAnim,cortarCajon){
  // Muestrear el mismo muelle sin esperar a cada rAF. En el móvil el panel
  // tiene capa propia. Los porcentajes respetan el zoom del tamaño de letra.
  // El compositor enseña la muestra de tiempo cero al siguiente dibujo.
  // Empezar por el primer avance evita repetir la última posición.
  const dt=1000/120, puntos=[];
  let d;
  do{
    d=paso(t+(puntos.length+1)*dt);
    puntos.push("translate3d("+100*(toX+d)/w+"%,0,0)");
  }while(d&&puntos.length<40);
  el.style.transition="box-shadow .3s ease";
  el.style.transform="";
  el.classList.toggle("open",abre);
  const anim=el.animate({transform:puntos},{duration:(puntos.length-1)*dt,fill:"forwards"});
  const cancela=function(el){
    // Si pulsa Atrás en plena entrada, conservar la posición visible al
    // quitar la animación. La transición de salida empieza justo ahí.
    if(el&&anim.playState!=="finished") el.style.transform=getComputedStyle(el).transform;
    anim.cancel(); cajonAnim.current=null;
    if(el) void el.offsetWidth;
  };
  cajonAnim.current=cancela;
  // Al acabar ya se puede devolver la transición al CSS. El evento finish
  // se puede entregar después del siguiente contacto. Cancelar es normal.
  anim.finished.then(function(){ if(cajonAnim.current===cancela) cortarCajon(); },function(){});
}

// El indicador de Android puede marcar el destino antes que React. Tanto
// al seguir como al invertir, su confirmación pertenece al mismo viaje.
function mcPestanasAndroid(el,tab,op){
  const {avisoBarra,setHostTab,goTab,navHiddenRef,pinNavVisible,navSinBlur,endTopClearNow,prepMountTab,easeTrack}=op;
  let adelantada=false;
  const confirma=function(i){
    // La marca provisional se retira en la misma transición que confirma
    // el destino. Al invertir no se guarda un temporizador con la ida.
    React.startTransition(function(){
      if(adelantada&&avisoBarra.current) avisoBarra.current(null);
      adelantada=false;
      setHostTab(i);
      goTab(i,true);
    });
  };
  return mcCarruselAndroid(el,tab,function(){
    // En el fondo de la lista, un arco puede desplazar un poco la X
    // antes de girar en vertical. Solo un cambio de pestaña revela la barra.
    if(!navHiddenRef.current) pinNavVisible(320);
    navSinBlur(true);
  },function(i,ligera){
    if(ligera&&avisoBarra.current){
      adelantada=true;
      avisoBarra.current(i);
    }else confirma(i);
  },function(i){
    if(adelantada) confirma(i); else setHostTab(i);
    navSinBlur(false);
    endTopClearNow(false);
  },function(i){
    React.startTransition(function(){ prepMountTab(i-1); prepMountTab(i+1); });
  },easeTrack);
}

function mcToqueBarra(){
  // El mismo paquete se usa en WebViews de distintas edades. Solo activar
  // el carril y sus botones si puede adquirir y soltar una página entera.
  if(!("onscrollend" in document)||typeof ResizeObserver!=="function"||
      !window.CSS||!CSS.supports||!CSS.supports("scroll-snap-stop","always")) return;
  /* Al parar una inercia Chromium puede entregar down y up a la barra y tragarse
     el click. Solo reponer un toque corto en el mismo botón si faltó ese click.
     No repetir un toque real ni convertir un arrastre, el + o un segundo dedo. */
  let toque=null, repuesto=null;
  const pulsa=function(e){
    const b=e.target.closest(".botnav-tab");
    if(e.type==="pointerdown"){
      // Otro apoyo tiene identidad propia, incluso en el mismo botón.
      repuesto=null;
      toque=b&&e.isPrimary&&e.pointerType==="touch"?{b:b,id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp}:null;
      return;
    }
    if(e.type==="click"){
      const n=e.nativeEvent||e, p=repuesto;
      // En un hilo lento el click confiable puede llegar DESPUÉS del rAF que lo repuso.
      // Solo suprimir el mismo contacto nativo; teclado, ratón, click propio y otro dedo no.
      const tactile=n.pointerType==="touch"||n.sourceCapabilities?.firesTouchEvents;
      if(p&&b===p.b&&n.isTrusted&&n.detail&&tactile&&
          (n.pointerType!=="touch"||n.pointerId==null||n.pointerId===p.id)&&
          Math.hypot(n.clientX-p.x,n.clientY-p.y)<9){
        repuesto=null; e.preventDefault(); e.stopPropagation();
      }
      toque=null; return;
    }
    const p=toque;
    if(!p) return;
    const cerca=p.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<9;
    if(e.type==="pointermove"&&cerca) return;
    if(e.type==="pointerup"&&b===p.b&&cerca&&e.timeStamp-p.t<400){
      requestAnimationFrame(function(){
        if(toque!==p) return;
        toque=null;
        if(b.isConnected&&b.contains(document.elementFromPoint(p.x,p.y))){ repuesto=p; b.click(); }
      });
    }else toque=null;
  };
  return {onPointerDownCapture:pulsa,onPointerMoveCapture:pulsa,onPointerUpCapture:pulsa,
    onPointerCancelCapture:pulsa,onClickCapture:pulsa};
}

// En tableta las metas se apilan. Las etiquetas que se reparten en varias
// líneas tampoco son carruseles. Las hojas se montan fuera de la pista.
function mcFilasAndroid(){
  return ".gx-meses,.chips,.v4-chips:not(.wrap),html:not(.mc-ancho) .v4-goals,.v4-bankpick,.v4-ficha-subs,html.hugetext .v4-ficha-body[data-testid='ap'] .v4-ficha-cats";
}

/* WebView Android. El navegador arrastra y conserva la lista en su caja.
   Al soltar puede tomar el relevo una frenada breve si la pantalla y el hilo
   de la página mantienen el ritmo (28/12/2026, docs/LAG-DESLIZAR.md). */
function mcCarruselAndroid(el,inicial,alMover,alMarcar,alLlegar,prepara,easeTrack){
  let actual=inicial, marcada=inicial, destino=-1, prevista=-1, diferida=-1, base=inicial;
  let tocando=false, moviendo=false, caduca=0, freno=false;
  const EJE=9, VELOCIDAD=.45, TURNO=12, PAUSA_DEDO=72;
  let ancho=0, espera=0, desde=0, previa=0, ultima=0, reanudado=0;
  let umbral, x0, y0, t0, libre, muestras, salioX;
  let sujeto=false, sinClick=false, orden=false, vertical=false;
  let viaje=0, alturaY=null, descartar=false;
  // Para una pantalla rápida medir su reloj en este apoyo, sin bucle en
  // reposo. Si el hilo va ocupado o la pantalla trabaja a 60 Hz se conserva
  // el ajuste del navegador. La X con el dedo puesto siempre es del compositor.
  let sonda=0, pulso=0, aviso=0, periodo=0, seguidos=0, lentos=0, apoyo=-1, escala=1;
  let inicioVisible=false, filtroX=false;
  let filaOrden=-1, filaAlzada=false;
  const mide=function(t){
    sonda=0;
    if(!tocando||vertical||t-t0>240) return;
    const dt=t-pulso;
    if(pulso&&dt>=4&&dt<TURNO){
      periodo=seguidos?periodo+(dt-periodo)*.2:dt;
      seguidos++; lentos=0;
    // Un intervalo aislado no cambia por sí solo el reloj que ya
    // midió este dedo. Con el impulso detenido por Android, descartarlo
    // al levantar obligaba a salir de nuevo desde reposo. Tres avisos
    // lentos seguidos o una tarea larga sí invalidan la medida.
    }else if(dt>=50||seguidos<2||++lentos>=3) seguidos=0;
    pulso=t;
    // La hora de dibujo puede preceder a la entrega del aviso. Con casi
    // 13 ms de diferencia se podía descartar un reloj aún reciente al
    // soltar. Contar la demora real hasta un solo periodo. No ampliar
    // el plazo de touchend ni la autorización previa de la WebView.
    aviso=Math.min(performance.now(),t+periodo);
    sonda=requestAnimationFrame(mide);
  };
  const bloqueaX=function(){
    el.style.scrollSnapType="none";
    el.style.overflowX="hidden";
  };
  const frena=function(dx,fin,signo,i){
    const meta=i*ancho;
    // Un segundo impulso en el extremo puede completar el trayecto que
    // queda hasta Inicio. La distancia con signo cubre el extremo ya centrado.
    if(seguidos<2||fin-aviso>2*TURNO||performance.now()-fin>2*TURNO||
        (meta-el.scrollLeft)*signo<1) return false;
    // En el OnePlus la última posición suele repetirse en touchend, 8 o
    // 16 ms después de tomarla. Incluir la espera bajaba la velocidad a la
    // mitad. Si se detuvo de verdad, la pausa sí cuenta.
    let k=muestras.length-1;
    const f=muestras[k];
    const tm=f[1]===dx&&fin-f[0]<=2*TURNO?f[0]:fin;
    while(k>0&&tm-muestras[k][0]<19) k--;
    const a=muestras[k];
    const v=Math.max(0,Math.min(4,-signo*(dx-a[1])/escala/Math.max(1,tm-a[0])));
    const ritmo=apoyo>=0&&t0-apoyo<440?Math.max(162,Math.min(295,t0-apoyo-(fin-t0)-12)):305;
    apoyo=t0;
    const dur=Math.min(ritmo,Math.max(160,2*Math.abs(meta-el.scrollLeft)/(Math.max(v,1.48)+.89)));
    clearTimeout(espera); espera=0;
    orden=true; destino=i;
    arranca();
    marca(i,true);
    // Cerrar la X sin destruir la caja que aún puede recibir la posición
    // del dedo. Descartar el impulso residual antes de volver a abrirla.
    bloqueaX();
    descartar=true;
    let tiempo=0, anterior=0, pendiente=0, previo=0, resto=Infinity;
    let dobles=0, pausa=false;
    lentos=0;
    viaje=requestAnimationFrame(function sigue(t){
      const dt=t-(anterior||fin);
      // En frío faltaron hasta siete refrescos a mitad de camino. Un
      // hueco aislado con la llegada ya en marcha no obliga a reiniciarla.
      // Ceder si el hilo ya arranca bloqueado, se vuelve a bloquear, pierde
      // un plazo de respuesta entero o entrega tres turnos de 24 ms o más.
      lentos=dt>=2*TURNO?lentos+1:0;
      if(dt>=PAUSA_DEDO||dt>=50&&(tiempo<50||pausa)||lentos>=3){
        viaje=0; rectifica(i); return;
      }
      if(dt>=50) pausa=true;
      // Entre la suelta y este dibujo puede llegar el último avance nativo.
      // Recorrer la fracción que falta desde la posición recibida, nunca
      // regresar a la anterior. La cúbica sale con v y llega con velocidad 0.
      // El primer aviso tras pedir 128 px en el OnePlus devolvió 14,
      // justo el incremento de la orden. Aceptar un adelanto del compositor
      // pero no usar una lectura anterior para reiniciar desde más atrás.
      const medida=(meta-el.scrollLeft)*signo;
      // En frío el compositor puede seguir sumando su propio impulso
      // tras varias órdenes aceptadas. Cortarlo en cuanto se vea ese
      // adelanto, sin deshacerlo. Excluir el primer paso y el redondeo.
      if(anterior&&medida<resto-2) descartaImpulso();
      if(medida<resto-.55) resto=medida;
      if(!anterior){
        pendiente=Math.min(2.7,v*dur/Math.max(1,resto));
      }else if(dt>3&&dt<periodo*1.35){
        periodo+=(dt-periodo)*.18;
      }
      // Al volver a Gastos la ventana seguía a 120, pero la web recibió
      // varios turnos a 60. Otro smooth tardaba hasta 556 ms en llegar.
      // Un dibujo tardío no dobla el avance. Si el ritmo se mantiene,
      // acercar el paso al periodo nuevo sin abandonar la trayectoria.
      dobles=anterior&&!lentos&&dt>periodo*1.5?dobles+1:0;
      anterior=t; ultima=performance.now();
      tiempo+=dobles<2?periodo:Math.min(dt,periodo*(1+Math.min(4,dobles-1)/4));
      const u=Math.min(1,tiempo/dur);
      const pos=u*u*(3-2*u)+pendiente*u*(1-u)*(1-u);
      const llega=u===1||resto<.55;
      resto*=(1-pos)/Math.max(.000001,1-previo);
      el.scrollTo({left:llega?meta:meta-signo*resto,behavior:"instant"});
      previo=pos;
      if(!llega) viaje=requestAnimationFrame(sigue);
      else{ viaje=0; termina(i); }
    });
    return true;
  };
  let cortado=false, avanceMax=0;
  const descartaImpulso=function(){
    if(!descartar) return;
    descartar=false;
    el.style.overflow="clip";
    void getComputedStyle(el).overflow;
    el.style.overflowY="";
    el.style.overflowX="hidden";
  };
  const cortaViaje=function(){
    if(sonda){ cancelAnimationFrame(sonda); sonda=0; }
    if(viaje){ cancelAnimationFrame(viaje); viaje=0; }
    descartaImpulso();
  };
  const limita=i=>Math.max(0,Math.min(el.children.length-1,i));
  const cerca=()=>limita(Math.round(el.scrollLeft/ancho));
  const en=i=>Math.abs(el.scrollLeft-i*ancho)<1;
  const lejos=x=>Math.abs(x-base*ancho)>8;
  // El toque llegó a 690 px. Al recibir el movimiento aún se leía 713,
  // pero el compositor ya había llegado a 720 y volvía. Quitar la parada
  // a los 713 hizo saltar una página entera. Cerca del centro, la X
  // que se acerca a esa parada sigue siendo del viaje anterior.
  // Al encadenar desde lejos, esperar al centro bloqueó la siguiente
  // parada. A 165 px de llegar la página ya seguía al nuevo dedo.
  // Proteger solo el tramo que queda dentro del umbral de una pasada.
  const enSalida=()=>{
    const x=el.scrollLeft;
    if(!sujeto&&(x-desde)*(base*ancho-x)>=0&&Math.abs(x-base*ancho)<umbral) desde=x;
    return en(base)||Math.abs(x-desde)<=1;
  };
  const pasaUmbral=(d,t,minimo=32)=>d>umbral||(d>minimo&&d/Math.max(1,t-t0)>VELOCIDAD);
  /* Un fling puede nacer a la altura de la primera parada y saltarse el «always».
     Solo ofrecer los anclajes vecinos. Desde la barra se puede ir a cualquiera. */
  const anclas=function(i,solo){
    for(let k=0;k<el.children.length;k++){
      el.children[k].style.scrollSnapAlign=i>=0&&Math.abs(i-k)>(solo?0:1)?"none":"";
    }
  };
  // La medida del snap de una columna sticky se calcula en su sitio ORIGINAL.
  // Si llevamos varias pantallas bajadas, extender su zona de captura hasta el
  // fondo de la fila. Un margen de snap no mueve el contenido ni añade scroll.
  let raiz=el.querySelector("[data-raiz]");
  const fondo=new ResizeObserver(function(){
    const largo=el.scrollHeight+"px";
    for(const p of el.children) p.style.scrollMarginBottom=p===raiz?"":largo;
  });
  const entregaY=function(i){
    const p=el.children[i];
    if(raiz!==p){
      const y=el.scrollTop, vuelve=p.scrollTop;
      if(raiz) raiz.removeAttribute("data-raiz");
      p.setAttribute("data-raiz","");
      // Cero también es una posición: subir del todo debe borrar la memoria anterior.
      if(raiz&&raiz.scrollTop!==y) raiz.scrollTop=y;
      if(el.scrollTop!==vuelve) el.scrollTop=vuelve;
      raiz=p;
    }
    fondo.disconnect(); fondo.observe(raiz);
  };
  const arranca=function(){
    if(moviendo) return;
    moviendo=true;
    el.classList.remove("scroll-host-park");
    alMover();
  };
  // En una racha puede no llegar ni un scrollend entre dos dedos. La barra indica
  // el destino al soltar. El scroll real y el foco se comprueban al llegar.
  const marca=function(i,ligera){
    if(marcada!==i){ marcada=i; alMarcar(i,ligera); }
  };
  const termina=function(i){
    clearTimeout(espera); espera=0;
    descartaImpulso();
    // Al deshacer un gesto, volver a abrir la X en la misma caja podía reanudar
    // el fling descartado. La vista alternaba entre origen y destino medio segundo.
    // Cancelarlo una sola vez al llegar, ya sin dedo. Conservar también la Y.
    if(orden&&moviendo&&base===i&&el.style.overflowX==="hidden") fija(true);
    const sinAncla=reanudado>0||el.style.scrollSnapType==="none";
    destino=diferida=-1; actual=base=i; reanudado=0;
    entregaY(i);
    anclas(i);
    el.style.overflowX="";
    // Si Chromium perdió el final de una inercia, puede intentar completar el
    // snap viejo (incluida su Y) al siguiente toque. Un giro también pasa por
    // termina(). Conservar la pausa hasta que se MUEVA otra vez el dedo.
    el.style.scrollSnapType=sinAncla&&el.scrollTop?"none":"";
    el.classList.add("scroll-host-park");
    if(moviendo){ moviendo=false; marca(i); alLlegar(i); }
  };
  // Sin el segundo argumento, el navegador anima el ajuste salvo
  // que esté activada la reducción de movimiento.
  const coloca=function(i,ya){
    destino=i;
    arranca();
    el.scrollTo({left:i*ancho,behavior:ya||mcReduced()?"instant":"smooth"});
    if(en(i)) termina(i); else vigila();
  };
  const rectifica=function(i){
    // Cambiar los anclajes no detiene el viaje que ya inició el navegador.
    // Pedirle que lo sustituya y confirmar la llegada por posición.
    orden=true;
    bloqueaX();
    anclas(i,true);
    coloca(i);
  };
  const fin=function(){
    if(viaje||tocando||!moviendo) return;
    // Puede ser el fin anterior, aún sin la primera posición del gesto nuevo.
    if(diferida>=0&&enSalida()){ vigila(); return; }
    // Una orden de recuperación de la pasada anterior puede acabar después
    // de la nueva. Su scrollend informa de la posición, no de la intención.
    // Si acabó en otra parada, completar la última pasada ya confirmada.
    const i=destino<0?cerca():destino;
    if(en(i)) termina(i);
    else if(!orden&&en(cerca())) rectifica(i);
    else vigila();
  };
  // Al invertir en marcha, un fin de la ida puede dejar la página quieta
  // en la salida. Si todavía falta la primera posición de la vuelta, comprobar
  // tras dos turnos cortos. Con movimiento o un viaje ya pedido, dar los 96 ms.
  const plazoRevision=()=>sinClick&&diferida>=0&&!reanudado?2*TURNO:96;
  // Hay WebViews que pierden el final de una inercia interrumpida. Mientras lleguen
  // posiciones no intervenir. Si se quedó a medias, reanudar con el motor nativo.
  const programaRevision=function(ms){
    // Con el hilo ocupado puede vencer el plazo antes de recibir el scroll
    // que ya se ve. Comprobar la posición después de los eventos del cuadro.
    const id=setTimeout(function(){
      requestAnimationFrame(function(){ if(espera===id) revisa(); });
    },ms);
    espera=id;
  };
  const revisa=function(){
    espera=0;
    if(tocando||!moviendo) return;
    const falta=plazoRevision()-(performance.now()-ultima);
    if(falta>1){ programaRevision(falta); return; }
    const i=destino<0?cerca():destino;
    if(en(i)){ termina(i); return; }
    const segundo=reanudado>0;
    // El desplazamiento reanudado ya es una orden de la aplicación. Si
    // vuelve a tocar, hay que detenerla aunque el impulso anterior sea viejo.
    impulso=0;
    ultima=reanudado=performance.now();
    coloca(i,segundo);
  };
  const vigila=function(){
    previa=ultima; ultima=performance.now();
    if(!espera&&!tocando) programaRevision(plazoRevision());
  };
  const preve=function(i){
    diferida=-1;
    if(i===(prevista<0?base:prevista)) return;
    // El dedo y la posición del compositor llegan en distinto orden. Quitar el
    // anclaje estando aún en él puede saltar una página de golpe. Si el dedo
    // llegó primero, aplicar su dirección en el primer scroll que lo confirme.
    if(enSalida()){ diferida=i; return; }
    prevista=i; anclas(i,true);
  };
  let sujetoX=-1, ultimo=0, impulso=0, paro=false, pausaEn=0;
  let intervalo=0, finBreve=0;
  const fija=function(renueva,x=el.scrollLeft){
    const y=el.scrollTop;
    if(renueva){
      // Si se interrumpió el fling antes de su primer paso, Chromium puede
      // iniciar otro snap que no cede al scrollTo. Renovar la caja sin ocultar
      // ni desmontar las páginas. El viaje de la barra sí admite corte directo.
      el.style.display="block";
      void getComputedStyle(el).display;
      el.style.display="";
    }
    // La inercia pudo avanzar entre el toque y esta parada.
    if(sujeto||renueva){ desde=x; ultima=performance.now(); }
    el.scrollTo({left:x,top:y,behavior:"instant"});
    return x;
  };
  const scroll=function(){
    // La pulsación larga ganó el contacto. Una X que entregue el compositor tarde
    // (incluso después de soltar) no es un cambio de pestaña. La lista conserva su Y.
    if(filaOrden>=0){ if(!en(filaOrden)) el.scrollLeft=filaOrden*ancho; return; }
    if(viaje) return;
    if(vertical&&tocando){
      if(alturaY!==null){
        if(el.scrollTop===alturaY) return;
        alturaY=null;
      }
      if(!en(base)) el.scrollLeft=base*ancho;
      return;
    }
    if(sujeto){
      // Puede quedar en la cola del compositor el último paso de la inercia anterior.
      if(en(base)){
        // Si ya llegó, volver a la lectura anterior hace retroceder la página
        // bajo el dedo y confunde el comienzo de la siguiente pasada.
        desde=el.scrollLeft; sujeto=cortado=false;
        el.style.overflowX=""; el.style.scrollSnapType="";
      }else if(sujetoX>=0&&Math.abs(el.scrollLeft-sujetoX)>1){
        // Los últimos avisos de la ida pueden llegar antes de reconocer
        // el nuevo gesto. Con la X abierta dejar pasar el primero y los
        // de los primeros 48 ms. Si juntos ni siquiera cubren el umbral
        // de un eje, esperar como máximo lo mismo que al pausar el dedo.
        // Renovar la caja a los 55 ms anuló la vuelta que entró a los 58.
        // Si la primera X después de parar ya venía tarde, conservar su
        // hora. Otra tarea puede retrasar también el siguiente avance.
        // Pasado el margen, solo se permite una espera más. La renovación
        // con una lectura vieja hacía volver la imagen de 705 a 597 px.
        const ahora=performance.now();
        const margen=!cortado&&el.style.overflowX!=="hidden"&&
          (sujetoX===desde||ahora-t0<(Math.abs(el.scrollLeft-desde)<EJE?PAUSA_DEDO:4*TURNO));
        if(margen||ultima&&ahora-ultima>2*TURNO){
          ultima=margen||sujetoX===desde?ahora:0; sujetoX=el.scrollLeft; return;
        }
        sujetoX=-1; fija(true);
      }
      return;
    }
    if(!moviendo&&en(actual)) return;
    if(tocando&&diferida>=0) preve(diferida);
    // Al deshacer una pasada corta, el scrollend puede llegar con el destino
    // provisional de la ida. Cerrar la vuelta en cuanto llegue a su sitio.
    if(orden&&moviendo&&en(destino)){ termina(destino); return; }
    // Puede llegar el final del impulso anterior. Tras bajar, enfocar una
    // fila sin anclajes también puede desplazar la X con la página en reposo.
    if(!moviendo&&!tocando&&(orden||diferida<0&&el.style.scrollSnapType==="none")){
      el.scrollLeft=actual*ancho; return;
    }
    arranca();
    if(tocando||orden){ vigila(); return; }
    if(diferida>=0&&!enSalida()){
      destino=diferida; diferida=-1;
      if(destino===base){ rectifica(base); return; }
      if(cerca()!==destino) anclas(destino,true);
      marca(destino);
    }
    // El compositor puede haber elegido la parada anterior antes de recibir
    // la nueva. Si YA avanzó en el sentido pedido y vuelve hacia la salida,
    // completar el viaje antes de que Blink recoloque la página de golpe.
    if(destino>=0&&destino!==base&&diferida<0){
      const sentido=destino-base, x=el.scrollLeft, paso=(x-desde)*sentido;
      if(paso>avanceMax) avanceMax=paso;
      else if(avanceMax>1&&avanceMax-paso>1&&(destino*ancho-x)*sentido>1){
        rectifica(destino); return;
      }
    }
    if(marcada!==destino&&destino>=0&&cerca()===destino) marca(destino);
    vigila();
  };
  const liberaFila=function(){
    if(!filaAlzada) return;
    filaAlzada=false;
    bloqueaX(); anclas(filaOrden,true);
    // Se suelta el overflow sólo después de cancelar el impulso que Blink aún puede tener en cola.
    // Renovar una vez la caja sin perder el scroll vertical que hizo el orden de filas.
    fija(true,filaOrden*ancho);
    if(moviendo){ orden=false; termina(filaOrden); }
    destino=diferida=prevista=-1; base=actual=filaOrden; orden=true;
    anclas(base,true);
    el.classList.remove("gx-ordenando"); el.style.overflowX=""; el.style.scrollSnapType="none";
  };
  const nuevaFila=function(){
    if(filaOrden<0) return;
    liberaFila(); filaOrden=-1;
    anclas(actual); el.style.scrollSnapType="";
  };
  const empieza=function(e){
    // Puede llegar un toque al carril mientras entra el panel. El gesto
    // pertenece al panel aunque el navegador ya haya elegido el fondo.
    // Si hay dos dedos, la posición final puede ser la de otro contacto.
    // No deducir una pasada comparando solo los extremos.
    if(e.touches.length!==1){ filtroX=true; return; }
    if(el.closest&&el.closest("html.settings-open,html.profile-open")) return;
    nuevaFila();
    cortaViaje();
    const recupera=reanudado>0&&!orden&&e.timeStamp-reanudado<2*TURNO;
    clearTimeout(espera); espera=0; reanudado=0;
    clearTimeout(caduca); freno=false; pausaEn=0;
    const porOrden=orden;
    tocando=true; orden=false; desde=el.scrollLeft;
    base=destino<0?cerca():destino;
    // Un dedo que nace en Gastos solo puede volver a Inicio. Otro apoyo
    // con Inicio ya a la vista sí puede abrir el cajón aunque React aún
    // indique Gastos. Conservar esta decisión hasta levantar el dedo.
    inicioVisible=base===0&&cerca()===0;
    filtroX=!!e.target.closest("[data-noswipe],"+filas);
    // En tableta se decide con el ancho de la columna, como en la web. Usar el
    // mismo límite al anticipar y al soltar, también tras girar o cambiar la letra.
    umbral=Math.max(50,mcAnchoGesto(ancho)*.20);
    x0=e.touches[0].clientX; y0=e.touches[0].clientY; t0=e.timeStamp;
    libre=true; vertical=salioX=false; avanceMax=0; prevista=diferida=-1;
    muestras=[[t0,0]];
    pulso=seguidos=0;
    sonda=requestAnimationFrame(mide);
    sujetoX=-1;
    sujeto=sinClick=moviendo&&lejos(desde);
    // En los últimos 8 px se puede tocar la página sin sujetarla. Una orden
    // en curso sigue necesitando el corte y los anclajes en pausa. Si se
    // reactivan aquí, el primer movimiento puede saltar una página entera.
    cortado=porOrden&&el.style.scrollSnapType==="none"&&
      (sujeto||moviendo&&el.style.overflowX==="hidden"&&!en(base));
    if(!moviendo) return;
    // Incluso a 1 px de llegar el nuevo dedo ya parte del destino. Si quedan los
    // anclajes de la página de salida, la segunda pasada seguida vuelve atrás.
    // Una orden enviada justo al tocar puede entrar dos pasadas tarde.
    // Cancelarla sin anclajes solo al inicio. Si ya iba en marcha, imponer
    // la X leída al tocar hacía volver a una posición que ya pasó.
    // El ajuste tras una pausa también puede conservar la dirección vieja
    // durante todo el nuevo arrastre. Cortarlo si ya salió la orden. Si está
    // esperando su dibujo basta la comprobación de t0 antes de enviarla.
    // Si la última posición lleva dos turnos sin llegar, la imagen ya puede
    // ir más de 100 px por delante. Dejar que la parada use la siguiente X.
    const enViaje=cortado&&el.style.overflowX==="hidden";
    // Hora de recepción en la página, que puede ir detrás del dedo.
    const ahora=performance.now();
    const tarde=ahora-ultima>2*TURNO, aplaza=enViaje&&tarde;
    if(recupera||enViaje&&!aplaza){
      el.style.scrollSnapType="none";
      // Al recibir scroll y el siguiente apoyo en el mismo turno, la orden
      // instantánea a la misma X aún dejaba pasar un paso de 10–62 px.
      // Solo cortar la caja si la posición acaba de llegar y sigue de viaje.
      fija(enViaje&&sujeto&&ahora-ultima<TURNO);
    }
    anclas(base);
    el.style.overflowX="";
    // Al coger un viaje programado con los anclajes en pausa, reactivarlos
    // aquí o al primer movimiento podía devolverlo al origen de golpe.
    // Mantenerlos en pausa hasta que se decida la siguiente parada.
    if(!cortado) el.style.scrollSnapType="";
    if(!sujeto) return;
    prepara(base);
    // Si Chromium agrupó el último movimiento con la suelta, puede haber
    // un ajuste en curso aunque no quedara impulso.
    const pausa=t0-(impulso||finBreve);
    const conImpulso=!porOrden&&impulso;
    const breve=!porOrden&&finBreve&&pausa>2*TURNO;
    // Al agarrar un impulso o un snap la página aún avanzaba 13–42 px
    // con el dedo quieto. Si acaba de llegar una X, parar en ella antes
    // del primer dibujo y dejar ambos ejes abiertos para el nuevo gesto.
    // Con un aviso aislado tras una pausa aún hay que esperar al compositor.
    if(!tarde&&ahora-previa<PAUSA_DEDO&&(breve||conImpulso&&pausa>2*TURNO)){
      el.style.scrollSnapType="none";
      fija(true);
      return;
    }
    // Si ya viene otro arrastre, ocultar la X en touchstart lo deja a la espera
    // del hilo principal. Dar margen al primer movimiento. Si sigue apoyado,
    // parar la inercia en el compositor. Durante el arrastre normal, reponer
    // la X leída al tocar hacía retroceder la página aunque en JS pareciera quieta.
    const toque=t0;
    requestAnimationFrame(function(primero){
      if(t0!==toque||!sujeto&&!aplaza) return;
      // Dos avisos separados por 0,1 ms llegaron 49 ms después del toque.
      // Si el primero ya consumió dos turnos, no alargar la parada.
      const temprano=primero-toque<2*TURNO;
      let renovado=false, corto=false;
      requestAnimationFrame(function detiene(t){
        if(t0!==toque||!tocando||vertical) return;
        if(!sujeto){
          // El segundo gesto ya empezó. El viaje anterior aún puede estar
          // empujando en sentido contrario, aunque ya se haya abierto la X.
          if(aplaza&&cortado) fija();
          return;
        }
        // Con menos de 12 ms entre turnos se puede parar la página antes
        // de recibir el primer touchmove que ya está en cola. Darle margen
        // solo en plena inercia. En los primeros 24 ms (dos turnos cortos)
        // y en los viajes de la barra, esperar más deja escapar el apoyo.
        // Chromium llegó a reconocer la bajada a los 57,5 ms. Si el primer
        // aviso solo cubrió parte de un periodo, incluso puede ser anterior
        // al toque. Tras dos pausas completas desde la suelta anterior solo
        // se espera en ese caso. El primer movimiento cancela la parada.
        const parcial=primero-toque<t-primero;
        if(breve&&temprano&&t-toque<5*TURNO&&(pausa<2*PAUSA_DEDO||parcial)){
          // Si la página ha avanzado mientras se decidía el eje, el aviso
          // que cierra esta espera también puede venir de antes de una
          // tarea. Conservar en ese caso el margen de un solo dibujo.
          renovado=enSalida(); requestAnimationFrame(detiene); return;
        }
        if(!renovado){
          corto=temprano&&conImpulso&&t-primero<TURNO;
          // Si el hilo llega más de 16 ms tarde, la X también puede ir por
          // detrás de la imagen. Dar un solo turno extra en total.
          if((corto&&pausa>2*TURNO)||performance.now()-t>16){
            renovado=true; requestAnimationFrame(detiene); return;
          }
        }
        el.style.scrollSnapType="none";
        // Al coger una inercia avanzada, el primer movimiento llegó a los
        // 46 ms. Incluso con un primer turno completo se puede detener la
        // inercia sin cerrar la X al arrastre que el compositor ya recibe.
        // También se puede agarrar una orden con la X abierta. En este
        // caso ya se cortó su impulso al tocar y la parada se comprueba
        // sin el margen extra de los desplazamientos nativos.
        // Un apoyo entregado 36 ms tarde puede parecer quieto a los 51 ms.
        // Dar al movimiento 48 ms desde que se recibió el toque para no
        // cerrar la X justo antes de que llegue la primera muestra. La
        // velocidad y la antigüedad del impulso siguen el reloj del dedo.
        const abierta=cortado||conImpulso&&(temprano||t-ahora<4*TURNO)&&pausa>2*PAUSA_DEDO;
        if(!abierta) el.style.overflowX="hidden";
        // Conservar la caja solo si el primer aviso fue parcial y los
        // dos juntos no consumieron 24 ms. El primer aviso podía incluso
        // ser anterior al toque y el segundo llegar tras una tarea larga.
        const rapido=parcial&&t-toque<2*TURNO;
        // Tras frenar, incluso un ajuste programado puede seguir avanzando
        // si la parada no cambió la X. Comprobarla antes de renovar la caja.
        if(abierta||!breve&&(corto||!porOrden&&rapido)) sujetoX=fija();
        // Si en la espera ya entró en los últimos 8 px, basta la parada
        // directa. Renovar a 5 px de llegar anulaba la bajada en cola.
        else fija(!porOrden&&lejos(el.scrollLeft));
      });
    });
  };
  // La última muestra puede seguir en cola en los dos tipos de parada.
  // Recordar cuándo se pausó el anclaje, también si se pasó por velocidad.
  const pausaAnclaje=function(){
    if(!tocando||vertical||sujeto) return false;
    pausaEn=performance.now();
    el.style.scrollSnapType="none";
    return true;
  };
  const mueve=function(e){
    if(filaOrden>=0||!tocando||vertical||!e.touches.length) return;
    const p=e.touches[0], dx=p.clientX-x0, x=Math.abs(dx), y=Math.abs(p.clientY-y0);
    // Cerca de 45 grados Chromium permite los dos ejes a la vez. Un arrastre
    // de 245 x 270 px terminaba en Plan. Conservar la lista y la inercia en Y.
    // El gesto horizontal normal no espera esta decisión ni una llamada a JS.
    if(libre&&Math.max(x,y)>EJE){
      libre=false;
      if(y>=x*.91){
        // Incluso con la X centrada y una bajada casi recta, Android
        // hacía snap hacia la página vecina DESPUÉS de soltar. Retirar
        // los anclajes desde el primer movimiento vertical. Si la lista
        // ya es la activa, dejar su desplazamiento e inercia intactos.
        el.style.scrollSnapType="none";
        alturaY=null; vertical=true;
        if(!moviendo&&x<=y*.4) return;
        // Si se empieza a bajar antes del scrollend, la lista visible todavía
        // no es dueña de la Y. Entregarla ya o se desplaza la de salida.
        // Si la inercia aún empuja en X, falta su último avance. Centrar
        // desde la posición antigua añadía hasta 42 px y Chromium devolvía
        // la altura a cero en cada corrección mientras bajaba la lista.
        const enMarcha=sujeto&&!cortado&&el.style.overflowX!=="hidden";
        sujeto=false;
        if(moviendo) entregaY(base);
        el.style.overflowX="hidden";
        anclas(base,true);
        if(enMarcha&&!en(base)){
          // El primer avance vertical ya trae la X actual. Si se está en el
          // borde y no cambia la altura, centrar tras un dibujo completo.
          alturaY=el.scrollTop;
          const gestoY=t0;
          requestAnimationFrame(function(){
            requestAnimationFrame(function(){
              if(t0!==gestoY||!tocando||!vertical||alturaY===null) return;
              alturaY=null;
              if(!en(base)) el.scrollLeft=base*ancho;
            });
          });
        }else if(!en(base)) el.scrollLeft=base*ancho;
      }else if(!sujeto&&!cortado&&el.style.scrollSnapType==="none") el.style.scrollSnapType="";
    }
    // Al retomar, la dirección puede venir ya en el primer movimiento.
    // Desenganchar aquí para que ese mismo movimiento prepare su destino.
    if(sujeto&&x>=5){
      sujeto=false;
      el.style.overflowX="";
      if(!cortado) el.style.scrollSnapType="";
    }
    // Si el dedo frena antes de levantar, touchend puede llegar cuando el
    // compositor YA está volviendo. Anticipar el anclaje sin dar la pasada por hecha.
    if(!vertical&&!sujeto&&e.touches.length===1){
      if(muestras.length<40) muestras.push([e.timeStamp,dx]);
      // Chromium puede juntar una última muestra con touchend tras una
      // pausa de más de 100 ms. Cuenta también el intervalo que la precede.
      // Puede entregar DOS movimientos juntos al levantar. El primero se
      // tomó antes de pausar y podía rearmar el anclaje en plena parada.
      // Para reanudar, las dos muestras deben ser posteriores a la pausa.
      intervalo=ultimo>t0?e.timeStamp-ultimo:0;
      paro=ultimo<pausaEn||intervalo>2*TURNO;
      ultimo=e.timeStamp;
      // Si rectifica, la vuelta también es un destino. El último touchmove
      // puede llegar pegado a touchend y aún quedar la inercia de la ida.
      const horizontal=x>y*1.1;
      if(horizontal&&x>EJE) salioX=true;
      // Dar tiempo a que el compositor reciba el anclaje antes de frenar.
      // Solo anticipar a partir del eje. Al levantar aún hay que superar
      // los 32 px para pasar por velocidad y se puede rectificar.
      const j=horizontal&&pasaUmbral(x,e.timeStamp,EJE)?limita(base-Math.sign(dx)):base;
      clearTimeout(caduca);
      if(j===base||x>umbral){
        // La primera muestra tras la pausa puede venir con touchend. Esperar
        // a ver otro avance antes de reactivar el anclaje del navegador.
        if(!cortado&&pausaEn&&!paro) el.style.scrollSnapType="";
        freno=false; preve(j);
        // En las inversiones medidas el indicador queda quieto hasta 44 ms.
        // Dar margen a una muestra agrupada. Con 24 ms se cortaba el impulso
        // y el ajuste desde una X atrasada hacía retroceder la imagen.
        if(j!==base) caduca=setTimeout(pausaAnclaje,PAUSA_DEDO);
      }else if(!freno){
        // La pasada solo cuenta por velocidad. Si el dedo se detiene, dar
        // un cuadro de margen al último movimiento agrupado por Chromium.
        // Pausar también el anclaje de vuelta hasta conocer la hora del final
        // o hasta que se decida por distancia. No bloquear al dedo en X.
        preve(j);
        // Si el último movimiento llegó tarde, el tiempo en cola ya se
        // consumió. Volver a concederlo dejaba dos ajustes en sentidos opuestos.
        const falta=x/VELOCIDAD-(performance.now()-t0);
        caduca=setTimeout(function(){
          if(pausaAnclaje()){ freno=true; preve(base); }
        },falta+16);
      }
    }
  };
  const suelta=function(e){
    if(!tocando||e.touches.length) return;
    clearTimeout(caduca); tocando=false; diferida=-1;
    cortaViaje();
    if(filaOrden>=0){ liberaFila(); return; }
    // Si estuvo quieto antes de soltar, Blink puede empezar el anclaje
    // incluso sin impulso. En tal caso el siguiente apoyo lo corta desde el inicio.
    const fin=e.timeStamp, demora=fin-ultimo;
    impulso=!paro&&ultimo>t0&&demora<=2*TURNO?fin:0;
    // La última muestra puede venir con la suelta. Comprobar los dos
    // intervalos distingue un apoyo breve de una parada completa del dedo.
    finBreve=!impulso&&!pausaEn&&ultimo>t0&&intervalo<PAUSA_DEDO&&demora<PAUSA_DEDO?fin:0;
    if(vertical){
      vertical=false; orden=true;
      el.style.overflowX="";
      if(!en(base)) el.scrollLeft=base*ancho;
      if(moviendo) termina(base); else anclas(base);
      el.style.scrollSnapType="none";
      return;
    }
    const p=e.changedTouches[0], dx=p?p.clientX-x0:0, x=Math.abs(dx);
    // El arco del pulgar puede empezar de lado y terminar empujando la
    // lista. El eje al soltar también cuenta en ese último movimiento.
    const horizontal=x>0&&x>Math.abs(p.clientY-y0)*1.1;
    const pasa=!filtroX&&e.type!=="touchcancel"&&horizontal&&pasaUmbral(x,fin);
    // Un gesto que llega entero en touchend puede estar agarrando el
    // viaje anterior. Si supera el umbral, conservar su dirección.
    if(sujeto){
      sujeto=false;
      el.style.overflowX="";
      if(!pasa){ coloca(base); return; }
    }
    // Con el hilo ocupado puede llegar touchend ANTES de la primera X del
    // compositor. En reposo esperar la confirmación del scroll. Si se retomó
    // en marcha, conservar la nueva dirección aunque aún se lea la X anterior.
    const avance=Math.abs(el.scrollLeft-desde)>1;
    // El dedo puede volver al origen antes de recibir la primera X.
    // En ese caso también hay que cortar el impulso de la vuelta.
    const tardia=!filtroX&&!avance&&(salioX||horizontal&&x>EJE);
    const signo=-Math.sign(dx), i=pasa?limita(base+signo):base;
    // La llegada instantánea no cancela el impulso que todavía prepara Blink.
    // Si abrimos ya las dos paradas, al llegar a Plan puede seguir hasta Cartera.
    // Renovar la caja y colocar la vecina una sola vez, conservando el eje vertical.
    if(mcReduced()){
      if(moviendo||avance||tardia){
        arranca(); bloqueaX(); fija(true,i*ancho); termina(i);
      }else anclas(base);
      return;
    }
    // El plazo de velocidad puede vencer antes de que Chromium entregue
    // el último movimiento junto con la suelta. En el teléfono se agruparon
    // hasta 73 ms con el carril aún avanzando. Mandan las horas del dedo.
    const reciente=demora<=2*TURNO&&intervalo<PAUSA_DEDO+TURNO;
    if(pasa&&(avance||tardia)&&(!pausaEn||reciente)&&frena(dx,fin,signo,i)) return;
    // Sin touchmove ni avance del compositor todavía, no hay garantía
    // de otro scroll que complete el viaje. Pedir la vecina aquí.
    if(pasa&&tardia){
      if(muestras.length===1){ marca(i); rectifica(i); return; }
      // Con los anclajes ya en pausa y la primera X aún en cola, hay que
      // confirmar el viaje. Si se aplaza, la inercia puede cruzar la vecina.
      if(pausaEn) arranca();
      // Con el último movimiento y la suelta juntos aún puede nacer
      // una inercia. Si sigue sin llegar X, conservar las dos señales.
      // Al invertir, renovar la caja llegó a anular el primer avance.
      else if(finBreve&&demora<=2*TURNO) impulso=fin;
    }
    // La primera posición de un gesto de 31 px que se deshizo llegó
    // tras la suelta y ya iba 102 px por detrás. Si vuelve a su origen y
    // la suelta llegó tarde, esperar también para volver al origen.
    const retorno=!pasa&&horizontal&&x>EJE&&!sinClick&&!filtroX&&
      performance.now()-fin>2*TURNO&&cerca()===base;
    if(retorno) arranca();
    if(!moviendo&&en(actual)){
      if(prevista>=0) anclas(base);
      // Hasta una pasada de 28 px puede disparar un fling antes de llegar X.
      if(tardia) diferida=i;
      return;
    }
    if(!pasa&&!retorno){ rectifica(cerca()); return; }
    if(avance||tardia) destino=i;
    if(destino>=0&&destino!==base) avanceMax=Math.max(0,(el.scrollLeft-desde)*(destino-base));
    // Un final en cola aún puede confirmar el cambio por velocidad.
    // Manda la hora del gesto. Completar el recorrido sin volver al origen.
    // Tras una pausa real el compositor puede agrupar el último avance
    // con touchend. Pedir el ajuste desde la X anterior hacía retroceder
    // hasta 6,5 px. Al invertir un ajuste anterior aún quedaban hasta
    // 63 px en cola. Dejar un dibujo completo para recibir la última X.
    // A veces la primera X llega después de soltar. Si se está invirtiendo
    // una orden también hay que esperarla. Corregir desde la lectura antigua
    // hizo volver al dibujo anterior hasta 53 px.
    // Si venció la velocidad mientras el dedo seguía moviéndose, la última
    // muestra puede ser posterior al freno. Esperar también esa posición.
    // Si ya había levantado el dedo al vencer, la orden sí puede salir ya.
    const enCola=pausaEn&&!impulso&&(!freno||ultimo>pausaEn);
    if((enCola||cortado||retorno)&&destino>=0){
      const meta=destino, dedo=t0;
      // Tras interrumpir una orden, evitar que la nueva inercia se pase
      // de la parada antes de recibir la última posición.
      if(cortado||retorno) bloqueaX();
      else el.style.scrollSnapType="none";
      marca(meta); orden=true;
      // Si una tarea bloqueó el segundo aviso, la X puede ir por detrás
      // de la imagen. Al corregir desde 611 px, el compositor ya iba por
      // 491. Dar un turno para recibir la posición actual y comprobar
      // que el dedo no haya empezado otra pasada entre tanto.
      const completa=()=>{
        if(moviendo&&orden&&!tocando&&t0===dedo&&destino===meta) rectifica(meta);
      };
      requestAnimationFrame(()=>requestAnimationFrame(t=>{
        if(performance.now()-t>16) requestAnimationFrame(completa);
        else completa();
      }));
      return;
    }
    if(freno&&destino>=0){
      marca(destino);
      rectifica(destino);
      return;
    }
    // Al retomar en marcha el segundo gesto puede acabar antes de la primera
    // parada. También cubre un último avance que solo llegó en touchend.
    if(destino>=0&&prevista!==destino&&(sinClick||cerca()!==destino)){
      // Al levantar aún puede faltar la primera X del nuevo arrastre.
      // Retirar la parada mientras se sigue en ella puede saltar una página.
      if(destino!==base&&enSalida()) diferida=destino;
      else anclas(destino,true);
    }
    if(destino>=0) marca(destino);
    vigila();
  };
  const click=function(e){
    if(sinClick&&e.detail){ e.stopPropagation(); e.preventDefault(); sinClick=false; }
  };
  const ir=function(i,barra){
    if((!barra&&i===marcada)||(i===actual&&!moviendo)) return;
    nuevaFila(); cortaViaje();
    clearTimeout(caduca);
    tocando=sujeto=vertical=libre=false;
    diferida=-1;
    marcada=i;
    orden=true;
    if(moviendo) bloqueaX();
    anclas(-1);
    // Solo saltos de la barra entre columnas no contiguas de tableta. Con
    // smooth de extremo a extremo se medía más de un segundo. Conservar
    // los 420 ms y la entrada de siempre sin transformar la raíz. En cuanto
    // toca el contenido, la X vuelve a ser del navegador.
    if(!moviendo&&Math.abs(i-actual)>1&&mcEsAncho()&&!mcReduced()){
      const x=el.scrollLeft, hasta=i*ancho, t=performance.now();
      destino=i;
      arranca();
      el.style.scrollSnapType="none";
      viaje=requestAnimationFrame(function paso(ahora){
        const p=Math.max(0,(ahora-t)/420);
        if(p<1){
          el.scrollLeft=x+(hasta-x)*easeTrack(p);
          viaje=requestAnimationFrame(paso);
        }else{
          viaje=0;
          el.scrollLeft=hasta;
          el.style.scrollSnapType="";
          termina(i);
        }
      });
      return;
    }
    coloca(i);
  };
  // Con "contain" Chromium todavía recorría el historial al tirar hacia
  // fuera desde un extremo. El navegador elige el eje ANTES de touchstart.
  // Prepararlo al desplazarse la tira, sin interceptar ni cancelar touchmove.
  const filas=mcFilasAndroid();
  const bordeFila=function(f){
    const x=f.scrollLeft;
    const accion=x<1?"":x+f.clientWidth>f.scrollWidth-1?"pan-left pan-y":"auto";
    // Al girar una tableta las metas pasan a ser una columna. La variable
    // solo actúa mientras siga siendo una tira, sin dejar el eje bloqueado.
    if(f.style.getPropertyValue("--mc-fila-x")!==accion) f.style.setProperty("--mc-fila-x",accion);
  };
  const enFila=function(e){
    const f=e.target;
    if(f!==el&&f.matches&&f.matches(filas)) bordeFila(f);
  };
  const redimensiona=function(){
    const w=parseFloat(getComputedStyle(el).width)||el.clientWidth||1;
    if(w===ancho) return;
    cortaViaje();
    ancho=w;
    if(el.ownerDocument) el.ownerDocument.querySelectorAll(filas).forEach(bordeFila);
    escala=el.getBoundingClientRect&&el.getBoundingClientRect().width/w||1;
    const i=destino<0?actual:destino;
    if(!en(i)) coloca(i,true); else if(moviendo) termina(i);
  };
  anclas(inicial);
  entregaY(inicial);
  redimensiona();
  const tam=new ResizeObserver(redimensiona);
  tam.observe(el);
  window.addEventListener("resize",redimensiona);
  // Solo la WebView de Android consulta una vez durante el arrastre si puede
  // cortar su impulso al soltar. No espera a touchmove, que puede venir junto
  // a touchend. Bit 1 para la anterior y bit 2 para la siguiente.
  el.mcImpulso=function(){
    if(!tocando||vertical||filtroX||seguidos<2||performance.now()-pulso>2*TURNO||mcReduced()||
        el.closest&&el.closest("html.settings-open,html.profile-open,html.sheet-open,html.bills-open,.profile-gesturing,.gx-ordenando")) return 0;
    return (base>0?1:0)|(base<el.children.length-1?2:0);
  };
  // Al arrastrar una fila se oculta la X y no se deduce una pasada de
  // sus extremos aunque la lista consuma los movimientos intermedios.
  el.mcOrdena=activa=>{
    if(!activa){ liberaFila(); return; }
    if(filaAlzada) return;
    filtroX=filaAlzada=true; filaOrden=base;
    cortaViaje(); clearTimeout(caduca); clearTimeout(espera); espera=0;
    destino=diferida=prevista=-1; sujeto=vertical=false;
    bloqueaX(); anclas(filaOrden,true);
    el.classList.add("gx-ordenando");
    if(!en(filaOrden)) fija(true,filaOrden*ancho);
  };
  window.addEventListener("scroll",enFila,{capture:true,passive:true});
  const quitaTacto=mcTacto(el,true,empieza,mueve,suelta,suelta,{scroll,scrollend:fin});
  el.addEventListener("click",click,true);
  // Puede seguir viéndose casi media página de Gastos aunque la barra
  // ya marque Inicio. Con otro dedo primero terminar de llegar. Solo el
  // tramo que se recorre a partir de ahí puede arrastrar Ajustes.
  return {ir,desdeInicio:()=>!filtroX&&inicioVisible&&(desde<=8||el.scrollLeft<=8),cerrar(){
    tocando=sujeto=orden=false;
    delete el.mcImpulso; delete el.mcOrdena; el.classList.remove("gx-ordenando");
    cortaViaje(); clearTimeout(espera); espera=0; clearTimeout(caduca); tam.disconnect(); fondo.disconnect();
    window.removeEventListener("resize",redimensiona);
    window.removeEventListener("scroll",enFila,true);
    quitaTacto();
    el.removeEventListener("click",click,true);
  }};
}
