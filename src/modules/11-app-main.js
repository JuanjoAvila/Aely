// Motivo con identidad: `runBankSync` no llamó al banco porque no había pull de la nube (15/9).
const SYNC_SIN_NUBE={motivo:"sync-sin-nube"};
// El worker no vuelve a leer el banco: solo puede enseñar el cálculo de ESTA víspera.
// La cifra es la de «¿Te llega?», incluidas las cuotas sin día de planCoverState.
function receiptEveProducer(state,totals,now){
  now=now||new Date();
  const dateKey=function(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
  const calculatedOn=dateKey(now), tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,12);
  const current=totals.curYear===now.getFullYear()&&totals.curMonth===now.getMonth()+1&&totals.today===now.getDate();
  const readSince=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1).getTime(), readNow=now.getTime();
  const futureRead=function(v){ const at=typeof v==="number"?v:Date.parse(v); return isFinite(at)&&at>readNow; };   // la del puente de TR es un número
  const byBank=Object.create(null);
  let pending=null;
  return function(charge,bank){
    const due=new Date(totals.curYear,totals.curMonth-1,charge.day,12);
    const validDay=typeof charge.day==="number"&&Number.isInteger(charge.day)&&due.getFullYear()===totals.curYear&&due.getMonth()+1===totals.curMonth&&due.getDate()===charge.day;
    const dueOn=validDay?dateKey(due):"";
    const name=String(charge.name||"?").replace(/[\r\n\u2028\u2029]+/g," ");
    const vals={name:name,x:eur(charge.amount)};
    const eve={v:1,title:t("rc_title_tmrw"),body:tf("rc_body_tmrw",vals),coverage:"unknown",calculatedOn:calculatedOn,dueOn:dueOn};
    if(!current||dueOn!==dateKey(tomorrow)||typeof bank!=="string"||!bank) return eve;
    if(!Object.prototype.hasOwnProperty.call(byBank,bank)){
      const bal=totals.bankBal&&Object.prototype.hasOwnProperty.call(totals.bankBal,bank)?totals.bankBal[bank]:null;
      let bankOB=false, future=false;
      const stale=(state.bankIssues||[]).some(function(i){ return i&&i.ent===bank; })
        ||(state.accounts||[]).some(function(a){
          if(!a||a.ent!==bank) return false;
          if(a.bankIban||a.bankUid||a.balSaldo!=null) bankOB=true;
          if(futureRead(a.saldoLeidoAt)||futureRead(a.balanceAt)) future=true;
          return a.balanceStale;
        })
        ||(state.obAccounts||[]).some(function(a){ return a&&a.ent===bank&&a.stale; });
      // Una lectura futura no se vuelve fiable porque otra cuenta o conexion tenga un sello anterior.
      if(bankOB&&!future) future=Object.keys(state.obBalAt||{}).some(function(asp){ return entFromAspsp(asp)===bank&&futureRead(state.obBalAt[asp]); });
      if(!future&&bank==="trade_republic"&&saldoLoMandaPuenteNativo(state,bank)) future=futureRead(trEfectivoAt(state));
      const readAt=saldoLeidoDelBanco(state,bank);
      let min=null;
      if(typeof bal==="number"&&isFinite(bal)&&!stale&&readAt>0&&readAt>=readSince&&readAt<=readNow&&!future){
        if(pending===null) pending=planChargesMonth(state,totals.curMonth,totals.curYear,totals.today).pendingBills;
        const cover=planCoverState(totals,bank,0,pending);
        if(cover&&typeof cover.min==="number"&&isFinite(cover.min)) min=cover.min;
      }
      byBank[bank]=min;
    }
    const min=byBank[bank];
    if(min===null) return eve;
    eve.coverage=min<-0.005?"short":"enough";
    eve.body=tf(eve.coverage==="short"?"rc_body_tmrw_short":"rc_body_tmrw_enough",Object.assign({},vals,{saldo:eur(min),bank:String(entOf(bank).label).replace(/[\r\n\u2028\u2029]+/g," ")}));
    return eve;
  };
}
/* LOS CARGOS DEL MES, UNA VEZ (24/12/2026). Inicio, Plan, el reparto, la despensa y el asistente piden lo mismo por su
   lado: medido en su móvil, tres veces en los primeros 6 s y 100 ms de parón (el peor, al entrar en Gastos). Se guarda lo
   último calculado mientras no cambie NADA del estado: la clave son todos sus campos, no una lista de los que se leen, para
   que uno nuevo no deje una cifra vieja. Fuera solo quedan la hora de guardado, el histórico de saldos y los ajustes que
   no son el perfil: `plan-recordado.test` comprueba que el cálculo no los lee. Además, el día (el suyo y el de Madrid), el
   idioma y de quién es la cartera. Va aquí y no dentro para no mover la cuenta. Lo devuelto es compartido: no se modifica. */
const _planMemo=[];
planChargesMonth=(function(calcula){ return function(s,m,y,today){
  s=s||{};
  const k=[m,y,today,netWorthDay(),new Date().toDateString(),mcStateKey(),t("db_balloon_tag"),t("fj_income"),t("fj_transfer"),(s.settings||{}).profile];
  Object.keys(s).forEach(function(c){ if(!/^(_savedAt|accountBalanceHistory|settings)$/.test(c)) k.push(c,s[c],(s[c]||{}).length); });
  const i=_planMemo.findIndex(function(x){ return x.k.length===k.length&&x.k.every(function(v,n){ return v===k[n]; }); });
  const x=i<0?{k:k,v:calcula(s,m,y,today)}:_planMemo.splice(i,1)[0];
  _planMemo.unshift(x); _planMemo.splice(4);
  return x.v;
}; })(planChargesMonth);
/* Monta la barra de abajo donde le toca: en su sitio o, con Tus recibos encima (N8), en <body>. */
function BarraFuera({fuera, actual, aviso, children}){
  const [adelanto,marca]=useState(null);
  React.useImperativeHandle(aviso,function(){ return marca; },[]);
  const tab=adelanto===null?actual:adelanto;
  // El indicador viaja con la barra. Durante una frenada rápida puede
  // pintar el destino sin tener que renderizar primero toda la aplicación.
  const indRef=useRef(null);
  const tabPrevRef=useRef(tab);
  /* ⚠ `useLayoutEffect` Y NO `useEffect`, y esta vez importa de verdad (2026-08-01).
     La clase `rodea` es la que acompasa los dos ejes del salto: le cambia al CONTENEDOR la
     duración y la curva para que casen con las del span (ver `.botnav-ind.rodea` en el shell).
     Con `useEffect` la clase llega DESPUÉS de pintar, o sea después de que React haya escrito el
     `translateX` nuevo — y para entonces el navegador ya ha arrancado la transición horizontal
     con el muelle de .32s. Cambiar `transition` a una transición ya en marcha no la re-negocia:
     sigue con lo que empezó. Resultado: el arreglo del acompasado no se aplicaría NUNCA en el
     único movimiento para el que existe. `useLayoutEffect` corre antes del pintado, así que la
     clase y el `translateX` entran en el mismo frame y la transición nace ya acompasada. */
  useLayoutEffect(function(){
    const antes=tabPrevRef.current; tabPrevRef.current=tab;
    const el=indRef.current;
    if(!el || antes===tab) return undefined;
    const cruza=(antes<=1)!==(tab<=1);
    const span=el.firstElementChild;
    /* Si el arco iba a mitad y llega OTRO cambio de pestaña, reiniciar `rodea` dejaba la rayita
       a medias (Y ya subida, X a mitad) y el nuevo translate la atravesaba por el + — feedback
       2026-08-05 «si lo hago muy rápido se corta y atraviesa». Arreglo: SNAP al destino (sin
       transición ni animación) y NO relanzar el arco en esa interrupción. El siguiente cruce
       limpio (sin `rodea` colgada) vuelve a saltar por encima. */
    if(el.classList.contains("rodea")){
      el.classList.remove("rodea");
      el.style.transition="none";
      if(span){ span.style.animation="none"; span.style.transform="none"; }
      void el.offsetWidth;
      el.style.transition="";
      if(span){ span.style.animation=""; span.style.transform=""; }
      return undefined;
    }
    if(!cruza) return undefined;
    el.classList.add("rodea");
    const id=setTimeout(function(){ el.classList.remove("rodea"); }, 460);
    return function(){ clearTimeout(id); };
  },[tab]);
  /* AQUÍ HABÍA UNA RACHA DE TEMPORADA EN CADA CAMBIO DE PESTAÑA, Y LA QUITÓ ÉL.
     Se puso el 28/7 leyendo «alguna animación chula si deslizas», y la rechazó dos veces seguidas
     con las palabras más claras que se pueden dar: «que al cambiar de tab no sigan cayendo» y «va
     bien pero no quiero eso. Solo quiero que pase al principio». Queda escrito para que a nadie
     le parezca una buena idea reponerlo: la caída es del ARRANQUE y de nada más. La temática se
     nota el resto del tiempo en la ambientación fija (anillo del + y halos), que es lo que sí le
     gusta — «como hiciste con el botón + que está chulo». */
  const nav=children(tab,indRef);
  return fuera?ReactDOM.createPortal(nav, document.body):nav;
}
/* LA PESTAÑA QUE NO SE VE SE PONE AL DÍA APARTE (23/12/2026). Las cuatro están montadas, y un gasto nuevo de la nube
   las repintaba todas en una sola tarea: al volver a la app la pantalla se quedaba parada casi medio segundo por tres
   pestañas que nadie estaba mirando. La que se ve recibe su contenido en el acto, como siempre; las otras siguen con
   el que tenían y React las rehace justo después, a trozos y dejando pasar el dedo y los frames. Al entrar en una
   recibe el suyo de ahora aunque no hubiera terminado; solo la vecina que asoma al arrastrar puede ir un instante por
   detrás. Mientras espera se queda con lo ÚLTIMO PINTADO y no con el valor diferido de React: saliendo de una pestaña
   recién cambiada, ese es el de antes del cambio, y el gasto que él acababa de ver desaparecería un momento.
   `de` es de quién es la cartera: al entrar otra persona no se espera nada, o al arrastrar asomaría el dinero de la
   anterior. */
function PaginaAparte({el,viva,de}){
  const luego=useDeferredValue(el), puesto=useRef({el:el,de:de});
  const sale=viva||luego===el||puesto.current.de!==de?el:puesto.current.el;
  useLayoutEffect(function(){ puesto.current={el:sale,de:de}; });
  return sale;
}
// Está montada siempre y nadie la ha tocado: si su trozo tarda o falta, se calla y espera. Con `PuertaTrozo`, una
// actualización a medias sacaba al abrir un aviso que no se podía cerrar (25/12/2026).
function BizumConceptoPuerta(p){
  const [e]=useTrozo("bizum-concepto.js","BizumConceptoHoja",true);
  return e==="ok"?React.createElement(window.BizumConceptoHoja,p):null;
}
// Por defecto se puede cancelar el movimiento. La columna de Android
// deja que el navegador elija el eje y avance sin esperar al programa.
function mcTacto(el,pasiva,inicio,mueve,suelta,cancela=suelta,otros){
  const eventos={...otros,touchstart:inicio,touchmove:mueve,touchend:suelta,touchcancel:cancela};
  const tipos=Object.keys(eventos);
  for(const k of tipos) el.addEventListener(k,eventos[k],{passive:k!=="touchmove"||pasiva});
  return ()=>{ for(const k of tipos) el.removeEventListener(k,eventos[k]); };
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
      if(raiz&&y) raiz.scrollTop=y;
      if(y||vuelve) el.scrollTop=vuelve;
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
  const empieza=function(e){
    // Puede llegar un toque al carril mientras entra el panel. El gesto
    // pertenece al panel aunque el navegador ya haya elegido el fondo.
    // Si hay dos dedos, la posición final puede ser la de otro contacto.
    // No deducir una pasada comparando solo los extremos.
    if(e.touches.length!==1){ filtroX=true; return; }
    if(el.closest&&el.closest("html.settings-open,html.profile-open")) return;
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
    filtroX=!!e.target.closest("[data-noswipe],.gx-meses,.chips,.v4-chips,.v4-goals,.v4-bankpick,.v4-ficha-subs");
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
    if(!tocando||vertical||!e.touches.length) return;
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
    cortaViaje();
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
  const redimensiona=function(){
    const w=parseFloat(getComputedStyle(el).width)||el.clientWidth||1;
    if(w===ancho) return;
    cortaViaje();
    ancho=w;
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
    if(activa) filtroX=true;
    el.classList.toggle("gx-ordenando",activa);
  };
  const quitaTacto=mcTacto(el,true,empieza,mueve,suelta,suelta,{scroll,scrollend:fin});
  el.addEventListener("click",click,true);
  // Puede seguir viéndose casi media página de Gastos aunque la barra
  // ya marque Inicio. Con otro dedo primero terminar de llegar. Solo el
  // tramo que se recorre a partir de ahí puede arrastrar Ajustes.
  return {ir,desdeInicio:()=>inicioVisible&&(desde<=8||el.scrollLeft<=8),cerrar(){
    tocando=sujeto=orden=false;
    delete el.mcImpulso; delete el.mcOrdena; el.classList.remove("gx-ordenando");
    cortaViaje(); clearTimeout(espera); espera=0; clearTimeout(caduca); tam.disconnect(); fondo.disconnect();
    window.removeEventListener("resize",redimensiona);
    quitaTacto();
    el.removeEventListener("click",click,true);
  }};
}
function App(){
  const [state,setStateRaw]=useState(loadState);
  useEffect(function(){ mcScheduleIdle(mcCalentarGlifos,6000); },[]);
  const [modeChangePending,setModeChangePending]=useState(false);
  useEffect(function(){
    let timer=null;
    const clear=function(){ if(timer!==null){ clearTimeout(timer); timer=null; } };
    const changed=function(){
      if(!mcSandboxTransition()){ clear(); setModeChangePending(false); }
    };
    const requested=function(){
      if(!mcSandboxTransition()||timer!==null) return;
      timer=setTimeout(function(){
        timer=null;
        if(!mcSandboxTransition()) return;
        setModeChangePending(true);
        // Diagnóstico local cerrado: solo si sigue vivo este documento después del reload.
        performance.mark("mc_mode_change_reopen_required");
      },1800);
    };
    window.addEventListener("mc-sandbox-transition",changed);
    window.addEventListener("mc-sandbox-reload-requested",requested);
    window.addEventListener("pagehide",clear);
    return function(){ clear(); window.removeEventListener("mc-sandbox-transition",changed); window.removeEventListener("mc-sandbox-reload-requested",requested); window.removeEventListener("pagehide",clear); };
  },[]);
  const [tab,setTab]=useState(0);
  // Lazy mount: solo monta pestañas visitadas + vecinas (swipe) → menos trabajo en arranque.
  // mountNeighbors=false al cold start: NO montar Gastos/Fijos en el primer pintado (lag al
  // vaciar apps en Android — vídeo feedback 2026-07-16). Tras idle corto, vecinas OK.
  const [mountedTabs,setMountedTabs]=useState(function(){ return {}; });
  const [mountNeighbors,setMountNeighbors]=useState(false);
  const tabRef=useRef(tab); useEffect(function(){ tabRef.current=tab; });   // pestaña activa (la usa el gesto atrás nativo)
  // Nav inferior que se esconde al bajar y reaparece al subir (estilo Revolut, petición 2026-07-17).
  // navHiddenRef espeja el estado para no re-render en cada píxel de scroll; scrollTab evita que el
  // primer scroll tras cambiar de pestaña (scrollTop distinto) lo lea como un salto y esconda la barra.
  const [navHidden,setNavHidden]=useState(false);
  const navHiddenRef=useRef(false);
  const lastScrollY=useRef(0);
  const scrollTab=useRef(0);
  // Botnav y ola nativa (5/8 noche + corrección 16/9):
  // · Llegar al final NO cambia la barra. Ocultarla allí creaba el «stopper» antes del rebote
  //   nativo; volver a tirar disparaba un dy negativo del rubber-band y la enseñaba otra vez.
  // · La barra solo cambia por desplazamiento REAL: bajar contenido la oculta y subirlo la muestra.
  // · ARRIBA / swipe de tabs: NUNCA `botnav-ola-clear`. Ese clear↔unclear era el
  //   «aparece y desaparece todo el rato» al llegar al tope y al cambiar de pestaña
  //   (feedback 2026-08-05). La barra se queda; la ola sigue debajo.
  // · Pin breve al llegar al tope / al swipear tabs: ni hide ni clear en la racha.
  const navBotSync=useRef(0);
  const navHideArmed=useRef(false);
  const bottomOverscroll=useRef(false);
  /* El rubber-band de Android puede devolver `scrollTop` hacia arriba aunque el dedo siga
     empujando hacia el fondo. La dirección real del dedo separa ese rebote de un «subir» suyo. */
  const fingerScrollDir=useRef(0), fingerScrollAt=useRef(0), fingerLastY=useRef(0);
  const navPinUntil=useRef(0);
  const navPinned=function(){ return Date.now()<navPinUntil.current; };
  const pinNavVisible=function(ms){
    navPinUntil.current=Date.now()+(ms||1200);
    if(navBotSync.current){ clearTimeout(navBotSync.current); navBotSync.current=0; }
    navHideArmed.current=false;
    try{
      const nav=document.querySelector(".botnav");
      if(nav) nav.classList.remove("botnav-hidden","botnav-ola-clear");
    }catch(e){}
    bottomOverscroll.current=false;
    if(navHiddenRef.current){ navHiddenRef.current=false; setNavHidden(false); }
  };
  const endTopClearNow=function(doReveal){
    try{
      const nav=document.querySelector(".botnav");
      if(nav) nav.classList.remove("botnav-ola-clear");
    }catch(e){}
    if(doReveal&&navHiddenRef.current) revealNav();
  };
  const applyNavHide=function(){
    if(navPinned()) return;
    navBotSync.current=0;
    navHideArmed.current=false;
    navHiddenRef.current=true;
    try{
      const nav=document.querySelector(".botnav");
      if(nav) nav.classList.add("botnav-hidden");
    }catch(e){}
    /* ⚠ CON EL DEDO PUESTO NO SE RE-RENDERIZA APP. Lo que ESCONDE la barra es la clase de arriba;
       el `setState` solo pone a React de acuerdo con el DOM, y hacerlo a mitad de gesto repinta la
       app entera — que es literalmente el rechazo 4.12.0.17 («si te mueves en Deudas/Metas y
       deslizas acto seguido, se laguea»).
       Antes esto no podía pasar porque `onPageScroll` se iba de vacío con cualquier dedo; al
       acotarlo al gesto de pestaña (11/9, para que la barra se escondiera bajando despacio) volvió
       a ser posible. Se ve en el guardián de rendimiento: aislado pasa, pero con la suite entera
       en paralelo se fue a 85 ms contra un tope de 80.
       Así que el estado se guarda y se vuelca en cuanto levanta el dedo (`onEnd`). Visualmente es
       idéntico: la clase ya está puesta. */
    if(dragging.current){ navFlush.current=true; return; }
    setNavHidden(true);
  };
  const armNavHide=function(inmediato){
    if(navPinned()) return;
    if(navHideArmed.current || navHiddenRef.current) return;
    navHideArmed.current=true;
    if(navBotSync.current) clearTimeout(navBotSync.current);
    /* `inmediato` = esconderla YA, sin esperar (2026-09-11). Suyo: «la barra ocúltala antes, en
       cuanto baje, sin quitarme la animación suave». Las dos cosas a la vez sí se pueden: lo que
       da la suavidad es la TRANSICIÓN CSS de `.botnav`, no este retraso. */
    if(inmediato){ applyNavHide(); return; }
    navBotSync.current=setTimeout(applyNavHide, 550);
  };
  const revealNav=function(){
    if(navBotSync.current){ clearTimeout(navBotSync.current); navBotSync.current=0; }
    navHideArmed.current=false;
    try{
      const nav=document.querySelector(".botnav");
      if(nav) nav.classList.remove("botnav-hidden","botnav-ola-clear");
    }catch(e){}
    if(!navHiddenRef.current) return;
    navHiddenRef.current=false;
    /* Misma regla que `applyNavHide` (4.19.69): con el dedo puesto solo se toca el DOM; el
       `setState` espera a soltar. Rechazo 12/9: *«si hago seguido, SUBIR en gastos… se laguea»*
       — el hide ya aplazaba, el reveal no, y al subir se repintaba App entera. */
    if(dragging.current){ navFlush.current=true; return; }
    setNavHidden(false);
  };
  // Marca de tiempo del último scroll REAL de una página. La usa `freezeShell` para no pagar el
  // congelado cuando no hace falta (ver allí). Se apunta antes de cualquier corte: durante el
  // gesto también interesa, porque justo eso es el momentum que se quiere detectar.
  const lastScrollAt=useRef(0);
  /* ¿Queda un `setState` de la barra pendiente de volcar al levantar el dedo? Ver `applyNavHide`. */
  const navFlush=useRef(false);
  /* PONE A REACT DE ACUERDO CON EL DOM, y hay que llamarlo desde TODOS los caminos por los que se
     suelta el dedo, no solo del limpio.
     ⚠ La primera versión (4.19.69) solo volcaba en `onEnd`, y lo cazó Cursor con el dato que lo
     cierra: **en su móvil 174 de 185 gestos acaban en `touchcancel`**, no en `touchend`. O sea que
     el volcado casi nunca habría corrido en su mano. Y lo que quedaba era peor que no aplazar
     nada: el DOM con la clase puesta, las refs en `true` y React creyendo que la barra está a la
     vista, así que **el siguiente re-render le quitaba la clase y la barra reaparecía sola**.
     Los e2e no lo ven: un gesto sintético siempre termina limpio. */
  const flushNavHide=function(){
    if(!navFlush.current) return;
    navFlush.current=false;
    setNavHidden(!!navHiddenRef.current);
  };
  const discardNavHideFlush=function(){
    /* En el borde no hay nada que reconciliar: la clase ya está puesta y el className consulta
       también la ref. El timer de 700 ms de 4.25.2 solo retrasaba el mismo re-render hasta mitad
       de la ola nativa, por eso el primer tirón seguía muriendo y el segundo sí entraba. */
    navFlush.current=false;
  };
  /* Alto del contenido en el scroll anterior. Sirve para distinguir «ha bajado él» de «la
     pantalla se ha recolocado sola»: al tocar un chip de rol en Cartera la tarjeta estira o
     encoge, el navegador ajusta el `scrollTop` y dispara un `scroll` que NADIE ha pedido. Sin
     esto, la barra se iba en ese momento — y justo debajo del dedo que iba a tocar una pestaña.
     Se mira el ALTO y no si hay un dedo puesto, porque en su móvil tocar el chip también es un
     dedo: lo que de verdad separa los dos casos es que en uno cambia `scrollHeight` y en el otro
     no. */
  const ultimoScrollH=useRef(0);
  const onPageScroll=function(e){
    const sc=e.currentTarget, carrusel=sc===trackRef.current;
    if(carrusel&&(!sc.classList.contains("scroll-host-park")||sc.scrollTop===lastScrollY.current&&scrollTab.current===tab)) return;
    const pagina=carrusel?sc.children[tab]:sc;
    // Antes de cualquier salida: el fondo de la barra de estado (`.page[data-bajada]`, shell.html) también hace falta al
    // deslizar entre pestañas. Atributo y no clase: el `className` de React se la comería en el siguiente render.
    pagina.toggleAttribute("data-bajada",sc.scrollTop>0);
    // Las páginas premontadas se recolocan al cambiar sus datos; su scroll no puede esconder
    // la barra ni pisar la lectura de la pantalla visible (DOM Metas, 4/10).
    if(trackRef.current && pagina!==trackRef.current.children[tab]) return;
    if(!carrusel&&sc.parentElement.classList.contains("track-nativo")) return;
    lastScrollAt.current=Date.now();
    /* Mientras el dedo CAMBIA DE PESTAÑA, el momentum del scroll vertical sigue disparando
       eventos. Cada uno podía llamar a setNavHidden y re-renderizar App entera a mitad del
       gesto — eso es el «si te mueves en Deudas/Metas y deslizas acto seguido, se laguea»
       (rechazo 4.12.0.17). El perfil ya congelaba el scroll; el swipe de pestañas no.

       ⚠ PERO ESTO DECÍA `if(dragging.current) return;` A SECAS, y `dragging` se pone en el
       `touchstart` de CUALQUIER gesto, no solo el de pestaña. O sea que TODOS los eventos de
       scroll con el dedo puesto se tiraban a la basura, y la barra solo podía esconderse con
       los del momentum de después de soltar: se escondía con un manotazo y NUNCA con un scroll
       lento y controlado. Eso es exactamente su «ya no lo hace apenas nunca» (11/9).
       Medido antes de tocar nada: arrastre de 369 px en Inicio → la barra no se movió; el mismo
       recorrido puesto por JS (`scrollTop=200`) → se escondió al instante. La máquina estaba
       bien; lo que no llegaba era el aviso del dedo. */
    if(dragging.current && gestureMode.current==="tab") return;
    const y=e.currentTarget.scrollTop;
    // Cambió la pestaña (o es la primera lectura): sincroniza sin actuar. Cada .page tiene su propio
    // scrollTop y sin esto pasar de una tab scrolleada a otra escondería la barra de golpe.
    /* El pin era de 1000 ms y se comía el PRIMER gesto entero: entras en una pestaña, bajas, y la
       barra no puede esconderse hasta un segundo después — con lo que para cuando podía, el dedo
       ya había parado. 320 ms siguen cubriendo el asentamiento del cambio de pestaña, que es para
       lo que está (que no se esconda de golpe al llegar a la pestaña nueva). */
    if(scrollTab.current!==tab){ scrollTab.current=tab; lastScrollY.current=y; ultimoScrollH.current=e.currentTarget.scrollHeight; bottomOverscroll.current=false; revealNav(); pinNavVisible(320); return; }
    /* Si el contenido ha cambiado de alto, el motor a veces recoloca `scrollTop` solo
       (chip de rol, lista que pagina). Eso NO es un gesto suyo — no esconder la barra.
       ⚠ PERO con host a pantalla (ola 12/9) el `scrollHeight` también se recalcula tarde
       al montar Gastos, y este `return` se comía gestos REALES (dy grande): la barra no
       se escondía y él veía el «stopper» / «bajas y no hace nada, luego sí». Solo se
       ignora si el scrollTop casi no se movió. */
    const sh=e.currentTarget.scrollHeight;
    const dy=y-lastScrollY.current;
    if(ultimoScrollH.current && sh!==ultimoScrollH.current){
      const crecio=sh>ultimoScrollH.current;
      ultimoScrollH.current=sh;
      lastScrollY.current=y;
      // Al cambiar una regla puede variar el alto estando ya arriba: el tope debe recuperar
      // la navegación aunque el navegador no haya desplazado el contenido (DOM Metas, 4/10).
      if(Math.abs(dy)<6 && y>8) return;
      /* Gastos pagina por scroll (tandas de GX_TANDA): al crecer la lista el motor recoloca
         `scrollTop` hacia arriba (-96 px medidos) y eso parecía una subida suya: la barra
         escondida reaparecía sola en pleno descenso. Un salto hacia arriba con el contenido recién
         crecido solo cuenta como subida si hay un dedo subiendo contenido ahora mismo. */
      if(crecio && dy<0 && y>8 && !(fingerScrollDir.current===-1 && (Date.now()-fingerScrollAt.current)<900)) return;
    } else {
      ultimoScrollH.current=sh;
      lastScrollY.current=y;
    }
    if(y<=8){
      // Tope: barra QUIETA y visible. Sin ola-clear. Pin solo al aterrizar / al revelar,
      // no en cada frame del rubber-band (si no el pin no caduca nunca).
      bottomOverscroll.current=false;
      if(navHiddenRef.current){
        revealNav();
        pinNavVisible(1000);
      } else {
        if(navBotSync.current){ clearTimeout(navBotSync.current); navBotSync.current=0; }
        navHideArmed.current=false;
        if(dy<-2) pinNavVisible(700);
      }
      return;
    }
    const max=e.currentTarget.scrollHeight-e.currentTarget.clientHeight;
    if(max>0 && y>=max-4){
      /* El borde pertenece al navegador, no a la navegación de la app. Mantener el estado que ya
         tuviera la barra deja al WebView reproducir la ola tanto visible como oculta; ocultarla
         aquí era el primer gesto «muerto» y revelarla en el rebote era el segundo fallo. */
      bottomOverscroll.current=true;
      if(navBotSync.current){ clearTimeout(navBotSync.current); navBotSync.current=0; }
      navHideArmed.current=false;
      return;
    }
    if(Math.abs(dy)<6) return;
    /* «En cuanto baje»: antes pedía haber bajado 56 px Y esperaba 550 ms más. Ahora basta con
       haber salido del tope y se esconde en el acto — la curva calmada de `.botnav` sigue
       poniendo la suavidad que él pide. */
    if(dy>0 && y>24){ armNavHide(true); }
    else if(dy<0){
      /* En el borde, `scrollTop` NO demuestra la intención: el stretch de Android puede devolver
         cientos de px aunque él siga empujando hacia abajo. La barra solo reaparece si hay una
         dirección de dedo OPUESTA y reciente (dedo baja = subir contenido). El umbral de 160 px
         era el fallo real: un rebote grande lo cruzaba y abría la barra sin que él subiera. */
      if(bottomOverscroll.current){
        const fingerSubeContenido=fingerScrollDir.current===-1 && (Date.now()-fingerScrollAt.current)<900;
        if(!fingerSubeContenido) return;
      }
      bottomOverscroll.current=false;
      revealNav();
    }
  };
  const applyNavHideRef=useRef(applyNavHide);
  applyNavHideRef.current=applyNavHide;
  useEffect(function(){
    const onScrollEnd=function(ev){
      const p=ev&&ev.target;
      const y=p&&p.scrollTop!=null?p.scrollTop:null;
      const max=p&&p.scrollHeight!=null?(p.scrollHeight-p.clientHeight):0;
      const atTop=y!=null && y<=8;
      const atBottom=max>0 && y!=null && y>=max-4;
      if(atTop){
        // Nunca aplicar hide al llegar ARRIBA (antes el delay del borde escondía la barra en el tope).
        if(navBotSync.current){ clearTimeout(navBotSync.current); navBotSync.current=0; }
        navHideArmed.current=false;
        return;
      }
      if(atBottom){
        // Un scrollend en el borde no manda sobre la barra: la ola nativa debe correr sola.
        if(navBotSync.current){ clearTimeout(navBotSync.current); navBotSync.current=0; }
        navHideArmed.current=false;
        bottomOverscroll.current=true;
        return;
      }
      if(!navHideArmed.current) return;
      if(navBotSync.current){ clearTimeout(navBotSync.current); navBotSync.current=0; }
      navBotSync.current=setTimeout(function(){ applyNavHideRef.current(); }, 0);
    };
    document.addEventListener("scrollend", onScrollEnd, true);
    return function(){ document.removeEventListener("scrollend", onScrollEnd, true); };
  },[]);
  const [gotoExp,setGotoExp]=useState(null);               // punto 5: gasto a enfocar al tocar la noti ({amount,merchant,ts})
  const [gastosForceAll,setGastosForceAll]=useState(0);    // al importar una hoja, aterrizar en Gastos con el filtro en "Todo" (si no, "Este mes" tapa lo importado)
  const [planGoto,setPlanGoto]=useState(null);             // segmento de Plan a forzar desde «Ver plan» ({id,ts})
  const [tutOpen,setTutOpen]=useState(false);              // Ajustes → Tutoriales; "primera", «Conoce Fuvy» tras la bienvenida
  const primeraVista=useRef(false);                        // ya ha salido (o lo ha intentado) en esta sesión
  const [toast,setToast]=useState(null);
  const [syncReport,setSyncReport]=useState(null);

  // INC-0410 guardado: de aquí al límite está cuándo y qué estado se escribe en disco. Cambiarlo invalida las revisiones que prometen conservar algo al cerrar o recargar.
  // Persistencia DEBOUNCED (2026-07-18): antes cada set() serializaba TODO el estado a
  // localStorage en el hilo principal (varios cientos de KB) → los micro-tirones esporádicos
  // («a veces se ralentiza, cuando chuta va hiper fluida»). Ahora se escribe como mucho 1 vez
  // cada 400 ms con el último valor, y SIEMPRE se vuelca al esconder/cerrar la app (pagehide +
  // visibilitychange) para no perder nada si Android mata el proceso.
  //
  // Y desde 2026-07-24 el guardado va PARTIDO (ver mcSaveRaw en 00-core): el histórico de gastos
  // solo se reescribe cuando ha cambiado de verdad. El debounce por sí solo no bastaba, porque lo
  // que costaba caro era el TAMAÑO de cada escritura, y ese crecía cada día con el histórico: por
  // eso la app iba poniéndose más lenta cuanto más se usaba. `p.exp` recuerda si en la tanda
  // pendiente hubo algún cambio de gastos.
  const persistRef=useRef({t:null,val:null,exp:false});
  const writeNow=function(p){
    const v=p.val; const withExp=p.exp;
    p.val=null; p.exp=false;
    /* Sembrar la cartera de pruebas y recargar deja un volcado pendiente que `pagehide` fuerza
       justo después, con el estado de React de hace un momento: eso reescribía encima lo que se
       acababa de sembrar, y la cartera de pruebas volvía a estar llena. Ver `mcRecargarSinVolcar`
       en 00-core. Hallazgo de Cursor al revisar la tanda. */
    if(typeof mcSkipPersist==="function" && mcSkipPersist()) return;
    // Sin sitio en el móvil los gastos no entran y en pantalla no se notaba. Se dice una vez por apertura
    // (el reintento va en cada guardado) y nunca al esconder la app, que ahí no lo lee nadie.
    if(v!=null && mcSaveRaw(mcStateKey(), v, {expenses:withExp})===false && !p.aviso && document.visibilityState!=="hidden"){
      p.aviso=true; showToast("⚠ "+t("st_exp_nosave"));
    }
  };
  const flushPersist=useCallback(function(){
    const p=persistRef.current;
    if(p.t){ clearTimeout(p.t); p.t=null; }
    writeNow(p);
  },[]);
  // El updater solo calcula: ni apunta el volcado ni arma el temporizador (ver `mcPersistCommit`).
  const set=useCallback((updater,edited=true)=>{ setStateRaw(prev=>{
    let next=typeof updater==="function"?updater(prev):updater;
    if(next===prev) return prev;
    if(next.expenses!==prev.expenses||next.gemelos!==prev.gemelos||next.deleted!==prev.deleted) next=reconcileGemelosAutomaticos(next,prev);
    // Un saque borrado o corregido, aquí o en el otro móvil, mueve también el sobre (`saquesAlDia`, 00).
    if(next.expenses!==prev.expenses||next.accounts!==prev.accounts||next.deleted!==prev.deleted) next=saquesAlDia(next);
    // Solo la lectura que acaba de llegar recién abierta la app. Después de los gemelos, que pueden rehacer filas.
    const lee=edited?null:next[cloudMergeKey.current];
    if(lee&&lee!==prev[cloudMergeKey.current]&&lee.read.conserva) next=goalSyncKeepEqual(prev,next);
    return edited?planSyncEditState(next,Date.now()):next;
  }); },[]);
  // En el propio commit (layout, no pasivo): así un `pagehide` inmediato ya vuelca este estado.
  const committedRef=useRef(state);
  useLayoutEffect(function(){
    const prev=committedRef.current;
    committedRef.current=state;
    mcPersistCommit(persistRef.current, prev, state, function(){
      return setTimeout(function(){ const q=persistRef.current; q.t=null; writeNow(q); },400);
    });
  },[state]);
  useEffect(function(){
    const onVis=function(){ if(document.visibilityState==="hidden") flushPersist(); };
    document.addEventListener("visibilitychange",onVis);
    window.addEventListener("pagehide",flushPersist);
    return function(){
      flushPersist();
      document.removeEventListener("visibilitychange",onVis);
      window.removeEventListener("pagehide",flushPersist);
    };
  },[flushPersist]);
  // INC-0410 guardado: límite.
  /* ⚠ EL TEMPORIZADOR DEL TOAST ANTERIOR SE CANCELA (13/9, tanda «actualizo y no me dice nada»).
     Cada toast programaba su propio `setToast(null)` a 2,2 s sin tocar el de antes, así que dos
     avisos seguidos se pisaban: el temporizador del PRIMERO borraba el SEGUNDO a mitad. Los largos
     (un resumen de sincronización) duran algo más para que dé tiempo a leerlos. */
  const toastTimer=useRef(0);
  /* Un aviso con cifras puede llegar como función: se vuelve a formatear en cada pintado y el ojo
     esconde también la cifra del que ya está en pantalla (auditoría de la 222, P2-13). */
  // `aviso` es uno que no se puede perder: dura más, `toca` dice qué abre, y `visto` solo se llama si acabó en pantalla sin que otro lo pisara.
  const showToast=(m,aviso)=>{ setToast(typeof m==="function"?{f:m,toca:aviso&&aviso.toca}:m); if(toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current=setTimeout(()=>{ toastTimer.current=0; if(aviso&&document.visibilityState!=="hidden") aviso.visto(); setToast(null); }, aviso||typeof m==="string"&&trQueFalta(m) ? 8000 : String((typeof m==="function"?m():m)||"").length>60 ? 4000 : 2200);   // con botón, tiempo para tocarlo
    // Telemetría: TODO error que ve el usuario en pantalla viaja a app_events. Antes solo se
    // subían los crashes/errores no capturados — los fallos "domados" (✕/⚠ en un toast, como el
    // permission denied del ingest) eran invisibles para el admin (bug 2026-07-11).
    try{ const s=String((typeof m==="function"?m():m)||""); if(/^[✕⚠✗]/.test(s)) cloud.logEvent('error','TOAST: '+s.slice(0,300)); }catch(e){}
  };
  useEffect(function(){
    const warning=function(event){
      const owner=stateRef.current&&stateRef.current._historyOwner;
      if(event&&event.detail&&event.detail!==owner)return;
      if(obAbsorbedTakeNotice(owner)||obAbsorbedTakeNotice(""))showToast("⚠ "+t("ob_absorbed_review"));
    };
    window.addEventListener("mc-ob-absorbed-warning",warning);
    warning();
    return function(){window.removeEventListener("mc-ob-absorbed-warning",warning);};
  },[]);
  // Moneda de visualización: convierte todos los importes (en €) a la moneda elegida en Ajustes.
  // GBP/CHF usan fxRates (XXX→EUR, del BCE) — si aún no ha llegado el FX, se queda en € antes
  // que enseñar un número inventado (regla de la casa: nunca inventar un tipo de cambio).
  (function(){
    const c=(state.settings&&state.settings.currency)||"EUR";
    const r=fxRateOf(c,state);
    if(c!=="EUR" && r>0){ DISP.sym=CUR_SYM[c]||c; DISP.k=1/r; }
    else { DISP.sym="€"; DISP.k=1; }
    DISP.oculto=!!(state.settings&&state.settings.ocultarImportes);
  })();
  const savedLang=(state.settings&&state.settings.lang)||"es";
  const [langLoaded,setLangLoaded]=useState(0);
  // El pull también cambia el idioma: a diferencia del botón de Ajustes, no había pedido su
  // JSON y los textos seguían en español hasta recargar (UX18). Cargarlo solo repinta la UI;
  // no vuelve a guardar preferencias ni altera la revisión de la nube. Una respuesta de un
  // idioma que ya dejamos atrás no tiene autoridad para cambiar el actual.
  useEffect(function(){
    let active=true;
    const load=function(){
      if(langPackReady(savedLang)) return;
      ensureLangPack(savedLang).then(function(ready){
        if(active&&ready===savedLang) setLangLoaded(function(n){ return n+1; });
      });
    };
    // Textos cambiados con la app abierta (`langPackNuevos`): ya están, solo falta repintar.
    const nuevos=function(){ load(); setLangLoaded(function(n){ return n+1; }); };
    load();
    window.addEventListener("online",load); window.addEventListener("mc-idioma",nuevos);
    return function(){ active=false; window.removeEventListener("online",load); window.removeEventListener("mc-idioma",nuevos); };
  },[savedLang]);
  CURLANG = langPackReady(savedLang)?savedLang:"es";
  // `<html lang>` fijo en «es» hacía que el lector de pantalla leyera el inglés y el catalán con
  // voz castellana (auditoría de diseño 14/11/2026).
  if(document.documentElement.lang!==CURLANG) document.documentElement.lang=CURLANG;
  SIMPLEMODE = !!(state.settings&&state.settings.simpleMode); // modo sencillo → etiquetas sin jerga

  /* ---------- Sincronización en la nube (Supabase) ---------- */
  const [session,setSession]=useState(null);
  const uid = session && session.user ? session.user.id : null;
  mcMiUid=uid;
  const stateRef=useRef(state); useLayoutEffect(function(){ stateRef.current=state; });
  // Al cambiar de cuenta o de cartera, y también al estrenarla, lo que quedara por ensayar llevaba los datos de antes: fuera.
  useLayoutEffect(function(){ return mcEnsayosFuera; },[uid]);
  useLayoutEffect(function(){ return mcEnsayosFuera; },[state._historyOwner]);
  useEffect(function(){ MC_ASIST.st=stateRef; MC_ASIST.set=set; return function(){ MC_ASIST.st=null; }; },[]);
  const obAbsorbedLive=useRef(true),obAbsorbedCursor=useRef({owner:null,offset:0}),obAbsorbedWriteBlocked=useRef(false);
  useEffect(function(){obAbsorbedLive.current=true;return function(){obAbsorbedLive.current=false;};},[]);
  const retryObAbsorbedCloud=function(){
    /* La cola es de la cartera cuyas filas se borran: `syncFromCloud` la guarda con du y
       `settleObAbsorbed` ya exige que la sesión apunte a ese dueño. Con la identidad, la invitada
       salía en la puerta (su `_historyOwner` es X) y sus absorciones no se confirmaban nunca en la
       nube (p6-ack-du, 05/12/2026). Sin cartera compartida du===u: nada cambia. */
    const getOwner=function(){const s=obAbsorbedLive.current&&sessionRef.current;return s&&s.user&&(cloud.datosUid?cloud.datosUid(s):s.user.id);};
    const owner=getOwner(),cursor=obAbsorbedCursor.current;
    if(cursor.owner!==owner){cursor.owner=owner;cursor.offset=0;}
    return obAbsorbedRetry(function(){return stateRef.current;},getOwner,function(updater){set(updater,false);},cursor.offset).then(function(offset){if(getOwner()===owner)cursor.offset=offset;});
  };
  const sessionRef=useRef(null);
  const cloudUpdatedAtRef=useRef(null);   // sello del servidor para sync sin pisar otro dispositivo
  const cloudReadRef=useRef(null);   // una lectura fallida o de otro titular nunca habilita escrituras
  const cloudPullRef=useRef(null);   // el refresco pendiente no borra la última lectura confirmada
  // De cuándo son los cálculos en pantalla: al abrir, o la última lectura que los rehízo (`nubePuedeConservar`).
  if(!cloudPullRef.calculado) cloudPullRef.calculado=Date.now();
  const cloudPushPendingRef=useRef(false);   // hay una subida esperando su debounce: el sondeo no mira
  // El símbolo solo viaja entre estados de React: JSON no lo persiste ni lo envía a la nube.
  const cloudMergeKey=useRef(Symbol("cloud-merge"));
  const commitCloudRead=function(){
    const marker=state[cloudMergeKey.current],read=marker&&marker.read;
    if(!read||!read.merging||cloudPullRef.current!==read||!sessionRef.current||sessionRef.current.user.id!==read.owner)return;
    if(marker.planInvalid){
      // Abortar también termina el vuelo: el siguiente evento debe poder hacer otro GET.
      // El aviso espera al commit; React puede evaluar y descartar el updater varias veces.
      cloudReadRef.current=read;cloudUpdatedAtRef.current=null;
      stateRef.current=state;
      read.valid=false;read.ready=false;read.planInvalid=true;read.merging=false;read.commit(false);
      showToast(t("plan_sync_invalid"));return;
    }
    // La persistencia y los avisos también esperan al commit; un render descartado no escribe.
    // Se guardan a nombre de la cartera leída (`read.du`), como los escribió `syncFromCloud`.
    const pending=state.obAbsorbedPending||[],confirmed=state.obAbsorbedConfirmed||[];
    if(marker.blocked||pending.length&&!obAbsorbedPersist(read.du,pending)||confirmed.length&&!obConfirmedPersist(read.du,confirmed)){
      obAbsorbedWriteBlocked.current=true;read.merging=false;read.commit(false);obAbsorbedWarn("merge",read.du);return;
    }
    stateRef.current=state;
    cloudUpdatedAtRef.current=read.revision;cloudReadRef.current=read;
    if(read.mezclaAt&&!read.conserva) cloudPullRef.calculado=read.mezclaAt;
    read.ready=true;read.valid=true;read.merging=false;read.commit(true);
  };
  useLayoutEffect(commitCloudRead,[state]);
  // La base corresponde al payload confirmado, no al estado que pudo editarse durante el envío.
  const pushAppState=function(u,snapshot){
    const read=cloudReadRef.current;
    if(!sessionRef.current || sessionRef.current.user.id!==u) return Promise.resolve(null);
    // Invariante (00-core, `mcApartarLocal`): una base que no salió de la fila de X no sube a X.
    if(mcSinBase(snapshot,cloud.datosUid?cloud.datosUid(sessionRef.current):u))return Promise.resolve(null);
    if(cloudPullRef.current&&cloudPullRef.current.merging)return Promise.resolve(null);
    if(!read || read.owner!==u || !read.ready){
      // Reintentar la lectura, no el snapshot anterior a ella: el estado mezclado tendrá su debounce.
      if(!cloudPullRef.current&&!(read&&read.planInvalid&&planSyncEditToken(snapshot)===read.editIntent)) syncFromCloud(sessionRef.current);
      return Promise.resolve(null);
    }
    // Se compara y se acusa lo que viaja (`goalNubeEscribe`).
    const sent=goalNubeEscribe(slimForCloud(snapshot),snapshot._goalSync),expected=cloudUpdatedAtRef.current;
    /* Un día repetido por un móvil sin actualizar echa de la nube el más antiguo de los 14 que viajan. La base
       lo recuerda (`estadoSyncPull`): si aquí vale lo mismo no hay nada que subir, y si se ha corregido, sí.
       Sin ese recuerdo se sube una vez, y el acuse ya lo deja apuntado (23/12/2026). */
    const meta=snapshot._stateSync,visto=meta&&meta.owner===u&&meta.base&&meta.base.accountBalanceHistory||{};
    // El uid de los DATOS: con la cartera compartida el núcleo rechaza la identidad (ob_confirmed_owner).
    const du=cloud.datosUid?cloud.datosUid(sessionRef.current):u;
    // Tras releer a otro móvil, el cache del último ACK tiene otra revisión. Un sello local
    // por sí solo tampoco justifica un CAS contra esa foto: realimentaría los dos clientes.
    /* Las confirmadas se comparan con du, el mismo dueño con que las empaqueta `pushState`. Con la
       identidad, a la invitada el paquete de X no se abría (null) y cada lectura que fusionaba
       acababa en un PATCH sin nada nuevo (p-dc-menores, 06/12/2026). */
    const payloadKey=function(data,remote){
      const value=slimForCloud(remote?Object.assign({},data,{accountBalanceHistory:mergeAccountBalanceHistory(visto,data.accountBalanceHistory)}):data),confirmed=remote?obConfirmedJoin(value.obAbsorbedConfirmed,[],du):obConfirmedMerge(value,null,du);
      if(!confirmed)return null;
      value.obAbsorbedConfirmed=obConfirmedPack(confirmed,du);delete value._savedAt;delete value.lastSync;
      // Se compara ordenado: ordenar lo de un móvil sin actualizar no es un cambio que subir.
      value.accountBalanceHistory=mergeAccountBalanceHistory({},value.accountBalanceHistory);
      return obStateCanonical(goalFirmaClave(value));
    };
    const sentKey=payloadKey(sent);
    // El contador sobrevive a las relecturas: un envío anterior aún puede cambiar la nube.
    const writes=cloudReadRef.pendingWrites||(cloudReadRef.pendingWrites=Object.create(null));
    if(!writes[u]&&sentKey!==null&&read.baseData&&payloadKey(read.baseData,true)===sentKey)return Promise.resolve({updated_at:expected,unchanged:true});
    writes[u]=(writes[u]||0)+1;read.baseData=null;
    return cloud.pushState(du,sent,expected).then(function(r){
      if(cloudReadRef.current!==read || !sessionRef.current || !sessionRef.current.user || sessionRef.current.user.id!==u) return null;
      // Un ACK anterior tampoco acredita la base mientras React prepara otra lectura.
      if(cloudPullRef.current&&cloudPullRef.current.merging)return null;
      if(r && r.updated_at && cloudUpdatedAtRef.current===expected){
        cloudUpdatedAtRef.current=r.updated_at;
        // pushState puede haber incorporado confirmaciones durables posteriores al snapshot.
        // Su cache conoce ese payload exacto; aquí sólo comparamos con un GET confirmado.
        read.baseData=null;
        setStateRaw(function(prev){
          if(cloudReadRef.current!==read||!sessionRef.current||sessionRef.current.user.id!==u)return prev;
          if(cloudPullRef.current&&cloudPullRef.current.merging)return prev;
          /* Metas y Plan se acusan con el mismo dueño con que los marcó `syncFromCloud` (du); con la
             identidad, a la invitada el ACK no le casaba y su base se quedaba en la revisión de antes
             de subir (p6-ack-du, 05/12/2026). `_stateSync` va con u en la bajada y aquí igual. */
          return estadoSyncAck(planSyncAck(goalSyncAck(prev,du,sent,expected,r.updated_at),du,sent,expected,r.updated_at),u,sent,expected,r.updated_at);
        });
      }
      return r;
    }).catch(function(e){
      if(e&&e.code==="23505"&&cloudReadRef.current===read&&sessionRef.current&&sessionRef.current.user.id===u){
        read.ready=false;return {conflict:true};
      }
      throw e;
    }).finally(function(){if(--writes[u]===0)delete writes[u];});
  };
  const notifyGoalConflicts=function(){
    // Los conflictos llevan el dueño de los datos: con la identidad la invitada no se enteraba nunca.
    const meta=state._goalSync,du=uid&&cloud.datosUid?cloud.datosUid(session):uid;
    if(meta && meta.owner===du) {
      goalSyncNotify(mcStateKey(),meta,function(){ cloud.logEvent("error","GOALS_SYNC_CONFLICT"); });
    }
  };
  useEffect(function(){
    notifyGoalConflicts();
  },[state._goalSync,uid]);
  const bankSyncing=useRef(false);          // evita syncs de banco solapados
  const bankSyncEnCurso=useRef(null);       // la promesa de esa lectura, para quien pulse a la vez
  // Promesa → true si el pull de arranque (estado + gastos) terminó bien. La espera `runBankSync`.
  const pullOkRef=useRef(null);
  /* Los avisos de metas (`goalAvisosPaso`): un choque, una que vuelve o un total que no quedó como se puso. Se apuntan aquí y se enseñan
     en el pintado siguiente, de uno en uno y cuando no hay otro toast. El del choque y el «ha vuelto» eran toasts sueltos que se daban
     por vistos antes de salir: con la app escondida o con otro encima no los leía nadie (24/12/2026). */
  const [avisosMetas,setAvisosMetas]=useState(0), avisosAntes=useRef(null);
  useEffect(function(){
    const antes=avisosAntes.current; avisosAntes.current=state;
    if(!state._goalSync||state._goalSync.owner!==(uid&&cloud.datosUid?cloud.datosUid(session):uid)) return;
    if(goalAvisosTras(antes,state,flushPersist)) setAvisosMetas(function(n){ return n+1; });
  },[state.goals,state.metasQuitadas,state.reservaLog,state._goalSync,uid]);
  useEffect(function(){
    // Solo si hay alguno esperando: si no, cada vuelta a la app la repintaba entera, también con la ardilla en el aire (CI del 25/12/2026).
    const mira=function(){ if(document.visibilityState!=="hidden"&&goalAvisosSiguiente(stateRef.current)) setAvisosMetas(function(n){ return n+1; }); };
    document.addEventListener("visibilitychange",mira);
    return function(){ document.removeEventListener("visibilitychange",mira); };
  },[]);
  /* Las reglas mensuales de Metas se aplican al guardarlas; esto asienta el MES EN CURSO al abrir
     la app. Con nube, solo cuando termina bien ESE pull de estado, nunca con uno anterior: el
     estado gana entero por `_savedAt`, y una escritura automática sobre un estado local atrasado
     lo haría «más nuevo» que la nube y pisaría lo aportado desde otro móvil (el mismo fallo del
     +18,09 del 15/9, ver `runBankSync`). Un pull de hace horas no prueba nada, y si falla no se
     aporta. Límite a propósito: con la app cerrada no corre, y un mes sin abrirla no se recupera.
     Sin nada que aplicar, `applyReservaMensual` devuelve el mismo estado y `set` no escribe. */
  const reservaMensualAlDia=function(pull){
    return pull.then(function(ok){ if(ok) set(function(s){ return applyReservaMensual(s); }); });
  };
  /* La app puede seguir viva al cambiar de mes: al volver a primer plano, SOLO si queda una
     aportación de este mes por asentar, se baja primero el estado de la nube (el mismo
     `syncFromCloud` del arranque, que al terminar bien asienta) y un vuelo a la vez. Con todo al
     día no se pide nada. Sin sesión no hay pull que lo acredite: no se aporta. No toca bancos. */
  const reservaMensualVuelo=useRef(false);
  const reservaMensualAlVolver=function(){
    if(document.visibilityState==="hidden" || reservaMensualVuelo.current) return;
    if(!reservaMensualPendiente(stateRef.current)) return;
    // Sin nube configurada no hay otro dispositivo al que pisar.
    if(!cloud.enabled()){ set(function(s){ return applyReservaMensual(s); }); return; }
    if(!sessionRef.current) return;
    reservaMensualVuelo.current=true;
    const fin=function(){ reservaMensualVuelo.current=false; };
    syncFromCloud(sessionRef.current);
    (pullOkRef.current||Promise.resolve(false)).then(fin,fin);
  };
  useEffect(function(){
    if(!cloud.enabled()) reservaMensualAlVolver();
    document.addEventListener("visibilitychange",reservaMensualAlVolver);
    // Android puede volver a primer plano sin `visibilitychange`: en la app nativa el aviso fiable
    // es el de Capacitor. Sin él, el mes nuevo no se asentaba al volver (revisión del coordinador).
    const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    let sub=null, disposed=false;
    if(A&&A.addListener){
      try{
        sub=Promise.resolve(A.addListener("appStateChange", function(st){ if(!disposed&&st&&st.isActive) reservaMensualAlVolver(); }));
        sub.catch(function(){});
      }catch(e){}
    }
    return function(){
      disposed=true;
      document.removeEventListener("visibilitychange",reservaMensualAlVolver);
      // addListener puede resolver después del cleanup: liberar también ese handle tardío.
      if(sub) sub.then(function(h){ if(h&&h.remove) return h.remove(); }).catch(function(){});
    };
  },[]);
  /* Lo añadido desde la despensa, al día (`despensaAlDia`, src/lazy/despensa-oferta.js) cada vez que cambia el estado. Solo se PINTA:
     abrir la app no puede bajar, vaciar ni cerrar lo guardado (23/12/2026). `vista` es el estado con eso puesto, para las pantallas,
     el widget y los avisos; lo que se guarda, se sube o se copia es `state`. Espera a la lectura de la nube en curso, gastos
     incluidos: con el asiento del otro móvil pero sin su nómina todavía parecería que no sobra nada. */
  const [despVista,setDespVista]=useState(null), despAhora=useRef(null), despensaLectura=useRef(null);
  useEffect(function(){
    let vivo=true;
    // Solo si cambia: con otra edición a medias, avisar de lo mismo repinta App, que rehace esa edición con otro sello, sale otro
    // `state` y vuelve aquí sin fin. Al pasar un gasto a otra categoría la app se quedaba colgada (23/12/2026).
    const deja=function(v){ if(v!==despAhora.current){ despAhora.current=v; setDespVista(v); } };
    const pon=function(){
      if(!vivo) return;
      if(!despensaToques(state.reservaLog).some(function(x){ return x.amount<0; })){ deja(null); return; }
      // Va aparte del index (precacheado). Si no llega, se ve lo guardado.
      trozoCarga("despensa.js","mcDespensa").then(function(){
        if(vivo) deja(despensaVista(state,despAhora.current));
      },function(){});
    };
    if(!cloudReadRef.current) pon();
    (pullOkRef.current||Promise.resolve(false)).then(function(ok){
      const leida=cloudReadRef.current;
      if(ok) despensaLectura.current=leida;
      if(!cloud.enabled()||!leida||leida===despensaLectura.current) pon();
    });
    return function(){ vivo=false; };
  },[state]);
  const vista=useMemo(function(){
    return despVista&&goalSyncEqual(despVista.de,state.reservaLog)?Object.assign({},state,{reservaLog:despVista.log}):state;
  },[state,despVista]);
  // INC-0410 mensual: límite del asiento del mes en App.
  const wR=useRef(false),wS=useRef(0),wP=useRef(null),wC=useRef([]),wRead=useRef(null),wOwner=useRef(null);
  const bankJustConnected=useRef(false);    // marca la vuelta de ?bank=ok para sincronizar en cuanto haya sesión

  // Trae los gastos de la tabla y los mezcla en el estado (dedup).
  const syncCloudExpenses=function(){
    const EXP_READ_PLAZO=25000;   // ms que una lectura de gastos puede retener a la siguiente
    const readStartedAt=Date.now();
    const readSession=sessionRef.current;
    const readOwner=sessionRef.current&&sessionRef.current.user&&sessionRef.current.user.id;
    const readDu=readOwner&&cloud.datosUid?cloud.datosUid(readSession):readOwner;
    if(readOwner) mcApartarSiAjeno(stateRef,set,readOwner,readDu);
    // Una petición nueva puede llegar tras una escritura remota que el GET en vuelo no vio.
    // Compartimos su promesa, pero ésta no termina hasta drenar la relectura pendiente.
    if(wP.current&&wOwner.current&&wOwner.current.session===readSession&&wOwner.current.owner===readOwner){
      const w=wOwner.current;w.again=true;
      return Date.now()-w.startedAt>=EXP_READ_PLAZO?w.relevar():wP.current;
    }
    const flight={session:readSession,owner:readOwner,again:false,startedAt:Date.now(),relevar:null};
    if(readOwner){
      const confirmed=obConfirmedMerge(stateRef.current,null,readOwner);
      if(!confirmed)return Promise.reject(new Error("ob_confirmed_merge"));
      const pending=obAbsorbedMerge(stateRef.current._historyOwner===readOwner?stateRef.current.obAbsorbedPending:[],[],readOwner);
      if(!pending)return Promise.reject(new Error("ob_absorbed_merge"));
      // Releer lo mismo no rehace el estado: esto corre en cada vuelta a primer plano (19/10/2026).
      set(function(prev){
        if(prev._historyOwner!==readOwner) return prev;
        if(pending===prev.obAbsorbedPending&&Array.isArray(prev.obAbsorbedConfirmed)&&JSON.stringify(prev.obAbsorbedConfirmed)===JSON.stringify(confirmed)) return prev;
        return Object.assign({},prev,{obAbsorbedConfirmed:confirmed,obAbsorbedPending:pending});
      },false);
    }
    const ps=++wS.current;
    wR.current=false;
    wRead.current=null;
    // Sólo la lectura terminada puede retirar el aviso heredado. La APK anterior ignora
    // estos campos; si no conoce el inicio de lectura, seguimos enviando sin acreditarlo.
    const native=natPlugin();
    // Un POST nativo sin cobertura no debe retener el histórico de la app. Si el corte
    // tarda, esta lectura continúa sin prueba y conserva la incertidumbre del widget.
    const readMark=new Promise(function(resolve){
      let finished=false;
      const done=function(mark){ if(finished) return; finished=true; clearTimeout(tm); resolve(mark); };
      const tm=setTimeout(function(){ done(null); },4000);
      Promise.resolve().then(function(){
        return !mcSandbox()&&native&&native.beginWidgetRead?native.beginWidgetRead():null;
      }).then(done,function(){ done(null); });
    });
    const readProof={valid:false,userId:null};
    const pull=readMark.then(function(mark){
      if(ps!==wS.current){ return wP.current; }
      // Gastos también refresca sin pull general al volver al primer plano. Antes de reparar
      // #dup necesita la decisión más reciente: una separación local vieja no puede deshacer
      // «volver a unir» del otro móvil. Sólo mezclamos gemelos, no el resto de la cartera.
      const needsGemelos=(stateRef.current.gemelos||[]).some(function(g){return g.auto;})||(stateRef.current.expenses||[]).some(function(e){return e.autoGemelo||e.gemeloSeparado;});
      return (needsGemelos?cloud.pullState():Promise.resolve(null)).then(function(pack){
      if(ps!==wS.current||sessionRef.current!==readSession) return {total:0,nuevos:0};
      const cloudGemelos=pack&&pack.data&&Array.isArray(pack.data.gemelos)?pack.data.gemelos:[];
      let preparada=null;
      return cloud.pullExpenses(readProof).then(function(rows){
        const vigente=function(){ return ps===wS.current&&sessionRef.current===readSession; };
        if(!vigente()||!lecturaGrande(rows)) return rows;
        return lecturaARatos(rows,function(){ return stateRef.current; },vigente,readStartedAt).then(function(l){ preparada=l; return rows; });
      }).then(function(rows){
      // Si otra lectura empezó después, este resultado puede ser una foto anterior aunque
      // haya llegado el último. No mezclarlo con el estado ni reenviarlo al widget (FIN-05).
      if(sessionRef.current!==readSession)return {total:0,nuevos:0};
      if(ps!==wS.current) return wP.current;
      // La cobertura se forma al enviar, con la ventana vigente: el ciclo no acaba el día 1.
      wC.current=rows;
      // FIN-07: el paginador solo resuelve al terminar; un error intermedio no mezcla ni
      // confirma páginas sueltas. La ausencia sigue sin significar borrado, incluso al terminar.
      const delSet=expenseDeletedSet(stateRef.current);
      // Las filas iguales a las de la lectura anterior conservan su gasto (ver `expensesFromRows`).
      const leidas=expensesFromRows(rows, stateRef.current._historyOwner);
      // Con la lectura preparada y nada tocado desde entonces, lo de aquí ya está hecho: repetirlo eran 70 ms a CPU ×4 (24/12/2026).
      const hechas=lecturaVale(preparada,stateRef.current)&&preparada.leidas===leidas?preparada:null;
      let incoming=hechas?hechas.incoming:leidas.filter(function(e){ return e.amount!==0 && !expenseIsTombstoned(e, delSet); });
      // Backfill: sube a la tabla TODO gasto local que aún no esté en ella (no solo los manuales).
      // Esto garantiza que la tabla sea la fuente de verdad COMPLETA antes de dejar de duplicar
      // los gastos en app_state (ver slimForCloud). Upsert idempotente (ignoreDuplicates).
      const claveDe=hechas?hechas.clave:keyOfExpense;
      const tableKeys=hechas?hechas.tabla:{}; if(!hechas) incoming.forEach(function(e){ tableKeys[keyOfExpense(e)]=e.id; });
      // Una versión retirada del nombre sigue siendo una fila remota real del mismo titular.
      // La cobertura no presume banco/cuenta/referencia ni acepta importes no finitos.
      const tableRenames=Object.create(null), renombradas=new Set();
      const renameCoverageKey=function(e){
        if(!e||!isExpenseUuid(e.id)||typeof e.amount!=="number"||!Number.isFinite(e.amount)||e.amount===0||
          !expenseKnownIdentity(e)||typeof e.obAcc!=="string"||!e.obAcc.trim()||typeof e.extId!=="string"||!e.extId.trim())return "";
        const key=expenseRenameKey(e);
        // Misma normalización canónica de ordinal que el lector, no identidad literal de un inválido.
        return key?JSON.stringify([e.id,key.split("|")[1],String(e.date),e.amount,obOrdinalOf(e)]):"";
      };
      // Sin ningún nombre retirado no hay nada que buscar en la tabla.
      if(delSet&&Object.keys(delSet).some(function(k){ return k.indexOf("expense-rename|")===0; })&&readProof.valid&&readProof.userId===readOwner&&sessionRef.current===readSession&&stateRef.current._historyOwner===readOwner){
        (Array.isArray(rows)?rows:[]).forEach(function(raw){
          if(!raw||raw.user_id!==readOwner||!isExpenseUuid(raw.id))return;
          const e=expenseFromRow(raw),key=expenseRenameKey(e),coverage=key&&delSet[key]&&renameCoverageKey(e);
          if(coverage){tableRenames[coverage]=1;renombradas.add(e.id);}
        });
      }
      // Una fila local con lápida nunca vuelve en `incoming` (se filtra arriba), así que sin esta
      // comprobación se resubía en CADA pull como «huérfana» (revisión 12/10/2026): él ya dijo que
      // ese apunte no cuenta, y la tabla no tiene que volver a verlo.
      // En lotes (`subirGastosEnLotes`): la primera vez, sin nada en la nube, es el histórico entero.
      let backfill=[]; const tapados=[];
      if(mcLocalEsDeDatos(stateRef.current,readOwner,readDu)) (stateRef.current.expenses||[]).forEach(function(e){
        if(e.amount===0) return;
        const id=tableKeys[claveDe(e)];
        // La que ya está tal cual en la tabla, que son casi todas, no necesita mirar lápidas ni nombres viejos.
        if(id&&id===e.id || renombradas.has(e.id)&&tableRenames[renameCoverageKey(e)] || expenseIsTombstoned(e, delSet)) return;
        if(!id) backfill.push(e); else tapados.push(e);
      });
      // Las correcciones que no llegaron a la nube no son altas: su fila vieja sigue allí con el mismo id.
      // La clave no dice el banco: una igual de otro también la da por subida, y la corrección no salía.
      const ver=versionesDeGasto(stateRef.current, backfill.concat(tapados), rows);
      if(stateRef.sinExplicar) stateRef.sinExplicar(gastoSinExplicar(backfill.concat(tapados), ver, rows, delSet));
      if(ver.cambia.length||ver.gana.length||ver.pierde.length){
        const aparte=new Set(ver.pierde), vencidas=new Set(ver.gana.map(function(p){ return p.fila.id; }));
        ver.cambia.concat(ver.gana).forEach(function(p){ aparte.add(p.buena); subeVersion(p, readDu); });
        backfill=backfill.filter(function(e){ return !aparte.has(e); });
        incoming=incoming.filter(function(e){ return !vencidas.has(e.id); });
        set(function(prev){ return ps!==wS.current||sessionRef.current!==readSession?prev:aplicaVersiones(prev, ver); },false);
      }
      subirGastosEnLotes(backfill, "backfill");
      /* AQUÍ NO VA UN REPASO QUE RE-MARQUE LOS POSIBLES REPETIDOS VIEJOS (B09-D, 2026-09-08).
         Lo escribí y lo retiré: `addExpense` va con ignoreDuplicates y nunca cambia el `source` de
         una fila ya presente, así que los pendientes anteriores a esta versión siguen contando en
         el servidor hasta que él los resuelva. Tentaba arreglarlo subiendo la marca desde lo local.
         Reventaba por dos sitios (los reprodujo Codex ejecutando el bloque real):
           1. Si el móvil A ya resolvió «son distintos», la nube queda SIN marca. El móvil B, que
              aún la tiene puesta en local, no puede distinguir «fila vieja sin migrar» de
              «decisión ya tomada»: volvía a marcarla y DESHACÍA la decisión de A. Un pull no
              puede reabrir algo que él ya cerró.
           2. La fila remota puede tener otro uuid que la local (justo por ignoreDuplicates).
              `expenseCloudEq` filtra por id, el UPDATE afecta a cero filas y no da error: nos
              habríamos creído que estaba persistido.
         Para hacerlo bien hace falta decisión persistida con identidad fiable y un ACK — es el
         bloqueo de identidad de gastos, no un parche de esta ronda. */
      // "nuevo" = no lo teníamos en NINGÚN origen local (así, ya sincronizado → 0 → "Ya estás al día")
      const previousExpenses=stateRef.current.expenses||[];
      // Lo preparado cuenta si acaba en las mismas filas: una versión retirada arriba lo descarta.
      const lista=lecturaVale(preparada,stateRef.current)&&preparada.incoming.length===incoming.length
        &&incoming.every(function(e,i){ return e===preparada.incoming[i]; })?preparada:null;
      if(lista) incoming=lista.incoming;
      const identityScope=lista?lista.scope:expenseIdentityScopes(previousExpenses,incoming);
      const count=lista?lista.nuevos:gastosNuevosDeLectura(previousExpenses,incoming,identityScope);
      // Lo que esta lectura deja por escribir en la nube sale una vez, aunque React repita el updater.
      const trasLeer=unaSubida(function(x){
        x.sinMarca.forEach(function(e){ cloud.setExpenseRecibo(e).catch(function(){}); });
        x.quitados.forEach(function(e){ borrarGastoNube(e,"noti-publicidad"); });
        subirRecatObDupes(x.recat);
        x.elegidas.forEach(function(r){
          cloud.setExpenseCat(r.expense, r.cat).then(function(n){
            if(n>0) set(function(p){ const l=ackCategoryWrite(p.expenses, r.expense, r.cat, Date.now()); return l===p.expenses?p:Object.assign({},p,{expenses:l}); },false);
          }).catch(function(){});
        });
        if(!readProof.valid||!sessionRef.current||!sessionRef.current.user||sessionRef.current.user.id!==readProof.userId) return;
        x.repairs.forEach(function(r){ cloud.setExpenseDup(r.expense,r.dup).catch(function(){}); });
      });
      set(function(prev){
        if(ps!==wS.current||sessionRef.current!==readSession)return prev;
        // Refrescar una sola vez conserva el guardado partido: no reescribir el histórico
        // por página ni cuando las filas recibidas son iguales a las que ya había.
        const hecha=lista&&lecturaVale(lista,prev)?lista:null;
        const kept=hecha?hecha.kept:keepCategoryChoices(prev.expenses, incoming, readStartedAt,identityScope);
        const merged=hecha?hecha.merged:mergeExpensesFromCloud(kept.prev, kept.incoming, readStartedAt, expenseDeletedSet(prev),identityScope,leidas);
        const next=merged.list;
        // El aviso ganó a un cargo de recibo: su fila del banco deja de llevar la marca en la nube,
        // o el servidor contaría una u otra según el orden en que las lea (`sinMarca`, en `trasLeer`).
        const igual=!merged.changed && next.length===(prev.expenses||[]).length
          && next.every(function(e,i){ return e===(prev.expenses||[])[i]; });
        // Call site 3/3 de fixMovInvasion (tras pull expenses). Contención 4.18.6: sin bloque (b).
        const base=Object.assign({},prev,{expenses: igual?prev.expenses:next, gemelos:cloudGemelos.length?fusionarGemelos(prev.gemelos,cloudGemelos):prev.gemelos, lastSync:Date.now()});
        // La publicidad que el lector de notis apuntó como gasto (fallo 5 de la 277) se retira
        // aquí, con los gastos ya bajados: antes del pull la lista aún no la tiene.
        const promo=quitaPublicidadNoti(base);
        const rec=reconcileObDupes(fixMovInvasion(promo.state),prev);
        // reconcileObDupes: solo recat (cashback); nunca DELETE automático por similitud.
        // Aquí y no al bajar el estado: hasta leer la tabla no se sabe si el otro móvil aportó a una meta ya quitada.
        // Sin la pieza que une las metas no ha habido lectura del estado: lo apartado espera a la siguiente.
        rec.state=reconcileGemelosAutomaticos(rec.state,prev);
        if(typeof goalSyncDevuelve==="function") rec.state=goalSyncDevuelve(rec.state);
        // kept.recat: su categoría elegida, con la identidad de la fila de la NUBE (el id local
        // puede ser otro y el UPDATE no tocaría nada).
        trasLeer({sinMarca:merged.sinMarca, quitados:promo.quitados, recat:rec.recat, elegidas:kept.recat, repairs:gemelosCambiosNube(rec.state,incoming)});
        /* Si la nube no trajo nada nuevo, el estado se queda como estaba (19/10/2026): solo
           cambiaría `lastSync`, y eso bastaba para repintar las cuatro pestañas y reescribir la
           cartera en CADA vuelta a primer plano. La hora de la lectura viaja por `mcSetLecturaNube`. */
        let mismo=Object.prototype.hasOwnProperty.call(prev,"lastSync");
        if(mismo){
          let n=0;
          for(const k in rec.state){ n++; if(k!=="lastSync" && rec.state[k]!==prev[k]){ mismo=false; break; } }
          if(mismo){ for(const k in prev) n--; mismo=n===0; }
        }
        if(mismo) return prev;
        return rec.state;
      },false);
      wR.current=true;
      // Una lista vacía sin sesión o del modo pruebas no acredita el histórico remoto.
      const current=sessionRef.current;
      wRead.current=readProof.valid && current && current.user && readProof.userId===current.user.id
        && !mcSandbox() && mark && typeof mark.readGeneration==="string" && typeof mark.nativeCut==="string"?mark:null;
      mcSetLecturaNube(Date.now());
      return { total:incoming.length, nuevos:count };
      });
      });
    });
    // Un GET que ni responde ni falla (red móvil muerta) retenía el singleflight y, con él, todas
    // las bajadas hasta reiniciar la app (diagnóstico de la beta 170). Pasado el plazo, la
    // relectura pendiente releva al vuelo: su respuesta tardía ya no se mezcla (`ps` deja de ser
    // el vigente) y quien esperaba a este vuelo recibe el resultado de la lectura nueva.
    let relevo=null,plazo=null;
    const relevada=new Promise(function(resolve){relevo=resolve;});
    flight.relevar=function(){
      if(wP.current!==completed||wOwner.current!==flight||sessionRef.current!==readSession)return wP.current;
      clearTimeout(plazo);
      wS.current++;wP.current=null;wOwner.current=null;
      const next=syncCloudExpenses();relevo(next);return next;
    };
    // Sin nadie esperando relectura no se corta: una red lenta pero viva termina su lectura.
    plazo=setTimeout(function(){if(flight.again)flight.relevar();},EXP_READ_PLAZO);
    const finish=function(result,failed){
      clearTimeout(plazo);
      // El cierre viejo no toca el vuelo de una sesión nueva, aunque conserve el mismo UID.
      if(wP.current===completed&&wOwner.current===flight){
        wP.current=null;wOwner.current=null;
        if(flight.again&&sessionRef.current===readSession&&readSession&&readSession.user&&readSession.user.id===readOwner)return syncCloudExpenses();
        /* Al volver a primer plano el SDK estrena objeto de sesión con la misma cuenta y la lectura que
           acababa de salir se descartaba callada: lo del otro móvil no llegaba (22/12/2026). Se repite
           con la nueva. Tras salir y entrar no: ahí manda la bajada del estado, que ya trae sus gastos. */
        const now=sessionRef.current;
        if(now!==readSession&&readOwner&&now&&now.user&&now.user.id===readOwner){
          const known=cloudReadRef.current;
          if(known&&known.ready&&known.owner===readOwner)return syncCloudExpenses();
        }
      }
      if(failed)throw result;
      return result;
    };
    const completed=Promise.race([pull,relevada]).then(function(result){
      if(ps!==wS.current||sessionRef.current!==readSession)return result;
      // La barrera del banco espera el pull completo, pero no los DELETE de la cola (FIN11).
      // Su fallo conserva la intención y no invalida la lectura que ya se mezcló.
      Promise.resolve().then(retryObAbsorbedCloud).catch(function(){});
      return result;
    }).then(function(result){return finish(result,false);},function(error){return finish(error,true);});
    wP.current=completed;wOwner.current=flight;
    return completed;
  };

  /* ¿De quién son los datos? (p2c, 4c). Se pregunta una vez por identidad y arranque, en la primera
     bajada. Con algo ya sabido se baja a la vez y quien no comparte no espera a nadie; sin nada
     sabido se espera la respuesta, y si no llega no se baja ni se sube (la invitada recién instalada
     sin red escribiría en una cartera suya vacía): se reintenta. Si la respuesta cambia lo sabido
     (unirse, salir, expulsada) es OTRA cartera: se baja como un inicio de sesión y sin el extracto
     local, nunca subiendo lo de antes encima. Devuelve true si se queda con la bajada. */
  const datosRef=useRef({me:null});
  const datosPregunta=function(s,opts){
    const me=s.user.id;let d=datosRef.current;
    if(d.me!==me){clearTimeout(d.tmr);datosRef.current=d={me:me,hecho:false,vuelo:false,tmr:null};}
    // Ya preguntado o preguntándose: sigue la bajada normal, cuya puerta para si aún no se sabe.
    if(d.hecho||d.vuelo) return false;
    d.vuelo=true;
    const antes=cloud.datosSabido(me),sigue=Object.assign({},opts,{datosVisto:true});
    if(antes) syncFromCloud(s,sigue);
    cloud.datosMiDueno().then(function(du){
      d.vuelo=false;
      const cur=sessionRef.current;
      if(datosRef.current!==d||!cur||!cur.user||cur.user.id!==me) return;
      if(!du){ if(!antes) d.tmr=setTimeout(function(){ const c=sessionRef.current; if(datosRef.current===d&&c&&c.user&&c.user.id===me) syncFromCloud(c,opts); },30000); return; }
      d.hecho=true;
      if(!antes){ syncFromCloud(cur,sigue); return; }
      if(du===antes) return;
      // La lectura en vuelo era de la cartera de antes: se suelta, igual que al cambiar de cuenta.
      if(cloudPullRef.current&&cloudPullRef.current.commit)cloudPullRef.current.commit(false);
      cloudReadRef.current=null;cloudUpdatedAtRef.current=null;cloudPullRef.current=null;
      syncFromCloud(cur,{freshLogin:true,dropTx:true,datosVisto:true});
    },function(){ d.vuelo=false; });
    return true;
  };

  // Al iniciar sesión: adopta el estado de la nube (o sube el local la 1ª vez) y trae gastos.
  const syncFromCloud=function(s, opts){
    if(!s || !s.user) return;
    const u=s.user.id,du=cloud.datosUid?cloud.datosUid(s):u;
    if(!sessionRef.current || sessionRef.current.user.id!==u)return;
    // La puerta común (00-core), antes de preguntar y de leer nada: sin red tampoco se ve lo de otra cuenta.
    mcApartarSiAjeno(stateRef,set,u,du);
    if(!(opts&&opts.datosVisto)&&typeof cloud.datosMiDueno==="function"&&datosPregunta(s,opts))return;
    // Sin saber de quién es la cartera no se baja: se daría por lista la propia, vacía (p2c, medio 1).
    if(cloud.datosDudoso&&cloud.datosDudoso(u))return;
    const STATE_READ_PLAZO=25000,readSession=sessionRef.current;
    if(cloudPullRef.current&&cloudPullRef.current.owner===u&&cloudPullRef.current.session===readSession){
      const current=cloudPullRef.current;
      // Solo el GET puede quedar retenido por la red: la mezcla y sus gastos terminan juntos.
      if(current.waiting){current.again=true;if(Date.now()-current.startedAt>=STATE_READ_PLAZO)return current.relevar();}
      return current.promise;
    }
    // El primer disparador tras renovar consume también las opciones del vuelo cancelado.
    const resume=cloudPullRef.resume;
    if(resume&&resume.owner===u){opts=resume.opts;cloudPullRef.resume=null;}
    /* `owner` es la IDENTIDAD (quién lee: sesión, sondeo, CAS); `du` es de quién es la cartera leída. Las
       colas de absorción, sus ACK y las bases de Metas y Plan son de la cartera, no de quien la mira: la
       fila de X las trae empaquetadas a nombre de X (`obConfirmedPack`), y desempaquetarlas con el uid
       de una invitada daba null → escrituras bloqueadas y plan inválido. La invitada no adoptaba nunca
       la cartera de X ni sondeaba (R11, P6 2.ª pasada, 05/12/2026). Sin delegación du===u: nada cambia. */
    const read={owner:u,du:du,session:readSession,opts:opts,startedAt:Date.now(),waiting:true,again:false,ready:false,editIntent:planSyncEditToken(stateRef.current)};cloudPullRef.current=read;
    goalSyncActivate(mcStateKey(),du);planSyncActivate(mcStateKey(),du);
    const freshLogin=!!(opts&&opts.freshLogin);   // acaba de INICIAR SESIÓN (no un reconecta del mismo user)
    // INC-0410 mensual: el asiento solo vale si ESTE pull leyó un estado válido (o aún no hay ninguno).
    const mensualPuerta=reservaMensualPuerta();
    const transport=cloud.pullState().then(function(cloudPack){
      if(cloudPullRef.current!==read||sessionRef.current!==readSession)return;
      read.waiting=false;clearTimeout(plazo);
      mensualPuerta.lee(cloudPack);
      // INC-0410 mensual: límite de la lectura válida.
      const cloudCruda=cloudPack ? cloudPack.data : null, cloudState=goalNubeLee(cloudCruda).data;
      if(cloudPullRef.current!==read||!sessionRef.current||sessionRef.current.user.id!==u)return;
      // No confundir datos corruptos, una revisión ausente o un error con una cuenta nueva.
      if(cloudPack && (!validCloudState(cloudState)||!cloudPack.updated_at)){
        showToast("⚠ "+t("err_cloud_format"));
        // Una revisión real permite rescatar la copia del mismo titular con CAS. No acredita
        // un mes sin aportar, ni permite crear una fila o enviar datos de otra cuenta.
        const local=stateRef.current;
        // Con datos de otro, solo una copia de X con algo dentro: la base apartada (vacía) no rescata nada.
        if(cloudPack.updated_at&&validCloudState(local)&&(!local._historyOwner||local._historyOwner===du)&&(!freshLogin||local._historyOwner===du)
          &&mcLocalEsDeDatos(local,u,du)&&!mcSinBase(local,du)&&(du===u||(local.accounts||[]).length)){
          cloudUpdatedAtRef.current=cloudPack.updated_at;cloudReadRef.current=read;read.ready=true;
          return pushAppState(u,local).then(function(r){if(r&&r.conflict)read.collision=true;});
        }
        return;
      }
      // Si dos colas llenas no caben juntas, no se pierde ninguna ni se sobrescribe la remota.
      // El CAS se conserva sin avanzar hasta poder unirlas; el refresco siguiente puede reintentarlo.
      /* Lo guardado a nombre de la IDENTIDAD de una invitada (`_obabs_<uid>`, `_oback_<uid>`) no se migra
         a la clave de X ni se lee junto a ella: cada entrada lleva su `owner` y habla de filas de SU
         cartera (user_id propio); pasarla a X ocultaría o borraría gastos de X que casaran por día e
         importe. Nunca hubo nada de X bajo esa clave (las escrituras validan `p.owner`). Se queda en el
         disco sin tocar y vuelve a contar si sale de la cartera compartida (du vuelve a ser ella). */
      if(cloudState){
        read.confirmed=obConfirmedMerge(stateRef.current,cloudState,du);
        if(!read.confirmed){obAbsorbedWriteBlocked.current=true;return;}
        const own=stateRef.current._historyOwner===du?stateRef.current.obAbsorbedPending:[];
        const pending=obAbsorbedMerge(own,cloudState.obAbsorbedPending,du);
        if(!pending||pending.length&&!obAbsorbedPersist(du,pending)){obAbsorbedWriteBlocked.current=true;return;}
        read.pending=pending;read.at=Date.now();
      }
      obAbsorbedWriteBlocked.current=false;
      if(cloudState && validCloudState(cloudState)){
        read.baseData=cloudCruda;
        read.revision=cloudPack.updated_at;read.merging=true;
        const committed=new Promise(function(resolve){read.commit=resolve;});
        // Fuera del updater: React puede repetirlo, y las dos veces tiene que decidir lo mismo.
        read.mezclaAt=Date.now();read.conserva=!!cloudPullRef.calculado&&nubePuedeConservar(cloudPullRef.calculado,read.mezclaAt,stateRef.current);
        // LAST-WRITE-WINS: si lo LOCAL es más reciente (p.ej. cambios hechos sin conexión),
        // NO lo pisamos con la nube vieja; solo unimos los gastos (aditivo). Si la nube es más
        // nueva o igual, adoptamos su estado. Los gastos SIEMPRE se mezclan (nunca se pierden).
        // EXCEPCIÓN CLAVE (fresh login): al INICIAR SESIÓN (móvil nuevo / reinstalado) la nube es la
        // verdad SIEMPRE. Sin esto, una cartera vacía recién creada podía "ganar" y machacar la nube.
        set(function(prev){
          // Cerrar sesión mientras llega el pull no autoriza aplicar una cartera vieja
          // ni sustituir los 400 cierres locales por la ventana corta de nube.
          if(cloudPullRef.current!==read||sessionRef.current!==readSession)return prev;
          /* Lo local solo es de este titular si lleva su marca, o si no la lleva y el titular es quien entra.
             Una invitada que ya traía cartera propia (marca suya o ninguna) y se une a X sin nada apuntado
             en `mc_datos_dueno` no hacía fresh login: si su `_savedAt` era más nuevo que la fila de X, lo
             local quedaba de base, se marcaba como de X y se SUBÍA encima de la fila de X (verificador de
             p2d, 04/12/2026). Sin ser de X, lo local no gana nunca a la nube de X. */
          const localDeDu=prev._historyOwner?prev._historyOwner===du:du===u;
          const sameOwner=!(opts&&opts.dropTx)&&(!freshLogin||prev._historyOwner===du)&&localDeDu;
          const preferenceDeleted=expenseDeletedSet({deleted:(cloudState.deleted||[]).concat(sameOwner?prev.deleted||[]:[])});
          const merged=mergeExpenses(prev.expenses, cloudState.expenses||[], preferenceDeleted);
          /* Una base que NO salió de la fila de X (la apartada, `_sinBase`) no gana nunca a la nube de X,
             aunque una edición de este rato le haya sellado `_savedAt` (verif-p2d 3.ª: la fila de X acababa
             VACÍA). La nube es la base y lo apuntado se pone encima (`mcEncimaDeDatos`, más abajo). */
          const sinBase=mcSinBase(prev,du);
          const localNewer=!freshLogin && localDeDu && !sinBase && (prev._savedAt||0) > (cloudState._savedAt||0);
          let baseObj = localNewer ? Object.assign({},prev,{expenses:merged.list})
                                     : Object.assign({},prev,cloudState,{expenses:merged.list});
          // Igual las lápidas y los recibos borrados (13/10/2026): un borrado que vio un móvil no
          // lo deshace el estado más antiguo del otro. Ver `lapidasUnion` y `recibosBorradosUnion`.
          // Solo con lo local del MISMO titular: la lápida de otra cuenta que hubo en este móvil
          // escondería un gasto de esta que coincidiera en día, importe y comercio.
          const goalState=goalSyncPull(prev,cloudCruda,du,cloudPack.updated_at,!sameOwner||sinBase,localNewer);
          const planState=planSyncPull(Object.assign({},prev,{expenses:sameOwner?merged.list:cloudState.expenses||[]}),cloudState,du,cloudPack.updated_at,!sameOwner||sinBase,localNewer);
          if(!planState)return Object.assign({},prev,{[cloudMergeKey.current]:{read:read,planInvalid:true}});
          if(goalState._goalSync.cloudOnly) baseObj=Object.assign({},prev,cloudState,{expenses:merged.list,bankTx:prev.bankTx});
          Object.assign(baseObj,goalState,planState);
          // Las apartadas van con las metas: las que no trae quien gana, y las de otro titular, no se heredan de lo que había aquí.
          if(!goalState.metasQuitadas) delete baseObj.metasQuitadas;
          // La firma es de la fila, y aquí la recuerda `_goalSync`: en el estado, cada subida del otro la cambiaría y repintaría la app.
          delete baseObj.metasFirma;
          /* La marca de la migración de la 238 (`_netoUnaCuenta`) va con las CUENTAS, no con quien gane
             el resto. Si las cuentas vienen de la nube sin marca (las subió esta versión antes de migrar,
             o un móvil viejo), la local no puede quedarse: `seedFlows` no las migraría y el arranque
             pintaba 1.000/560 en vez de 970/500, y lo subía así (revisión 238, segunda vuelta). Una
             cuenta migrada nunca viaja sin su marca, así que quitarla aquí no migra dos veces. */
          if(!localNewer||goalState._goalSync.cloudOnly){
            if(cloudState._netoUnaCuenta) baseObj._netoUnaCuenta=true; else delete baseObj._netoUnaCuenta;
            /* Igual el libro de Round up / Saveback (`trRecompensas`): dice qué avisos están YA sumados
               a las posiciones, así que va con las INVERSIONES que gana. Una nube sin la clave (un móvil
               que nunca vio un aviso no la escribe) dejaba el libro local encima de las posiciones de la
               nube: el aviso constaba como sumado sin estarlo y no se volvía a aplicar nunca, 12,96 € que
               desaparecían de la cartera (CI de beta 240, recompensas-tr con la máquina lenta). Sin libro,
               `aplicarRecompensasTR` lo suma una vez sobre lo bajado. */
            if(cloudState.trRecompensas) baseObj.trRecompensas=cloudState.trRecompensas; else delete baseObj.trRecompensas;
            /* `ahorroMes` lo subió esta versión; una nube sin él (versión anterior) no puede quedarse con el de OTRA
               cuenta de este móvil. Sin campo vale la suma de sus aportaciones y el próximo arranque lo fija. */
            if(cloudState.ahorroMes===undefined&&!sameOwner) delete baseObj.ahorroMes;
            // Ni con la hora del efectivo de TR de esa otra cuenta: mandaría un puente que aquí no ha leído.
            if(cloudState.lastTrCash===undefined&&!sameOwner) delete baseObj.lastTrCash;
          }
          /* Fusión a tres vías (03/12/2026, `fusionarEstado3` en 00-core): con base fiable de ESTE titular,
             las claves sin sincronización propia se deciden contra lo último que este móvil vio de la nube,
             en vez de ganar enteras por `_savedAt` (el reloj del móvil): el saldo que puso el otro móvil ya
             no se pierde porque este subiera una deuda. Sin base, con fresh login, con otra cuenta o con
             Metas mandando la nube entera, todo sigue como arriba. Los conflictos no se enseñan: quedan en
             `_stateSync.conflictos` para diagnóstico. Lo que viene después (reservas, lápidas, gemelos…)
             sigue su camino sobre el resultado. */
          const estadoSync=estadoSyncPull(prev,cloudState,u,cloudPack.updated_at,sameOwner&&!freshLogin&&!sinBase&&!goalState._goalSync.cloudOnly,localNewer);
          const encima=sinBase?mcEncimaDeDatos(prev,cloudState,du):null;
          if(encima) encima.claves.forEach(function(k){ if(Object.prototype.hasOwnProperty.call(encima.estado,k)) baseObj[k]=encima.estado[k]; else delete baseObj[k]; });
          // Adoptada la fila de X, la base ya salió de ella: es lo único que quita la marca.
          delete baseObj._sinBase;
          if(estadoSync.fusion){
            const f=estadoSync.fusion;
            f.claves.forEach(function(k){ if(Object.prototype.hasOwnProperty.call(f.estado,k)) baseObj[k]=f.estado[k]; else delete baseObj[k]; });
          }
          baseObj._stateSync=estadoSync._stateSync;
          delete baseObj.obAbsorbedIssue;
          // Con lo que un móvil viejo se llevó sin querer al quitar una meta ya repuesto, igual que lo ha contado `goalSyncPull`.
          const reserveSource=goalState._goalSync.keepLocalReserves?prev:goalNubeSinMeta({data:cloudState},sameOwner&&!sinBase?prev._goalSync:null).data;
          baseObj.settings=Object.assign({},baseObj.settings,{reservaRules:goalSyncCopy((reserveSource.settings||{}).reservaRules||[])});
          baseObj.reservaLog=despensaJunta(goalSyncCopy(reserveSource.reservaLog||[]),sameOwner?prev.reservaLog:[],cloudState.reservaLog);
          // Una separación pertenece a su titular; la cuenta anterior de este móvil no decide aquí.
          const gem=sameOwner?fusionarGemelos(prev.gemelos,cloudState.gemelos):(cloudState.gemelos||[]);
          if(gem!==baseObj.gemelos) baseObj.gemelos=gem;
          if(sameOwner){
            if(prev.deleted||cloudState.deleted) Object.assign(baseObj, lapidasUnion(prev, cloudState));
            if(prev.reciboBorrado||cloudState.reciboBorrado) Object.assign(baseObj, recibosBorradosUnion(baseObj, prev, cloudState));
          }
          const pending=obAbsorbedJoin(sameOwner?prev.obAbsorbedPending:[],read.pending,du,true);
          const confirmed=obConfirmedJoin(sameOwner?prev.obAbsorbedConfirmed:[],read.confirmed,du,true,read.at,true);
          if(!pending||!confirmed)return Object.assign({},prev,{[cloudMergeKey.current]:{read:read,blocked:true}});
          baseObj.obAbsorbedPending=pending;
          baseObj.obAbsorbedConfirmed=confirmed;
          // La nube lleva una ventana corta: un cliente antiguo no debe borrar los cierres
          // locales. El marcador sólo delimita este historial, nunca concede una sesión.
          if(sessionRef.current&&sessionRef.current.user&&sessionRef.current.user.id===u){
            /* Con lo local más nuevo, `baseObj` traía el histórico de aquí y la nube no se miraba: la víspera que
               corregía a mano el móvil atrasado se perdía, y se le devolvía la de antes (23/12/2026). */
            const visto=prev._stateSync&&prev._stateSync.owner===u&&prev._stateSync.base||{};
            baseObj.accountBalanceHistory=sameOwner?mergeAccountBalanceHistory(prev.accountBalanceHistory,cloudState.accountBalanceHistory,localNewer&&!goalState._goalSync.cloudOnly?visto.accountBalanceHistory||{}:null):cloudState.accountBalanceHistory||{};
            baseObj.assetValueHistory=sameOwner?mergeAccountBalanceHistory(prev.assetValueHistory,baseObj.assetValueHistory):cloudState.assetValueHistory||{};
            baseObj._historyOwner=du;
          }
          // El extracto local no pertenece a la nube: al cambiar de usuario podría confirmar
          // una nómina ajena. Los eventos de arranque/refresco compiten con getSession y no
          // prueban por sí solos que haya otro titular (feedback 27/9).
          if(opts&&opts.dropTx) baseObj.bankTx=[];
          // Los «no es este recibo» no se pisan con la lista de quien llegó el último: clave a
          // clave gana lo más reciente que se dijo, sea ponerlo o levantarlo (`reciboNoUnion`).
          if(prev.reciboNo||cloudState.reciboNo) Object.assign(baseObj, reciboNoUnion(prev, cloudState));
          if(sameOwner&&(prev.bizumConcepto||cloudState.bizumConcepto)) baseObj.bizumConcepto=bizumConceptoUnion(prev.bizumConcepto, cloudState.bizumConcepto);
          else if(!sameOwner&&cloudState.bizumConcepto) baseObj.bizumConcepto=bizumConceptoPoda(cloudState.bizumConcepto);
          // Un mismo cargo aceptado sin red en dos móviles con destinos distintos cuenta una sola vez (PR #375).
          baseObj=pagoDecisionesConcilia(baseObj);
          // Las fotos del mes de Plan › Recibos se mezclan mes a mes con lo que más sabe cada una
          // (`pr6FotosUnion`, 08): gane quien gane el estado, los dos móviles acaban con la misma.
          const fotosL=sameOwner&&(prev.settings||{}).pr6Fotos, fotosN=(cloudState.settings||{}).pr6Fotos;
          if(fotosL||fotosN){
            const fotos=pr6FotosUnion((baseObj.settings||{}).pr6Fotos, fotosL===(baseObj.settings||{}).pr6Fotos?fotosN:fotosL);
            if(fotos!==(baseObj.settings||{}).pr6Fotos) baseObj.settings=Object.assign({},baseObj.settings,{pr6Fotos:fotos});
          }
          // Usuario que ya tenía cartera en la nube: no repetir onboarding en otro dispositivo.
          if(freshLogin && (cloudState.accounts||[]).length) baseObj.onboarded=true;
          if(freshLogin && ((cloudState.accounts||[]).length || (cloudState.monthStartNet||0)>0)) baseObj.setupHint=false;
          // Sello de los traspasos que abonan (`flowAbonaEn`, 08): el de la nube, que es de donde
          // vienen los saldos; si la subió un móvil sin actualizar, sigue el de aquí (ya en `baseObj`).
          baseObj=sellarAbonoTraspasos(baseObj);
          // Call site 2/3 de fixMovInvasion (syncFromCloud). Contención dentro de la fn, no aquí.
          baseObj=trMonthlyInvalidatePull(prev,baseObj);
          // El saque que borró el otro móvil se va ANTES de cerrar el mes: si no, el cierre lo dejaba dentro del saldo.
          const seeded=seedFlows(fixMovInvasion(fixRevoDupes(fixInvAuto(fixInvSold(reconcileTR(saquesAlDia(baseObj,prev)))))));
          const now=new Date();
          // Lo de la nube también: el otro móvil puede traer una regla borrada que aún resta.
          // Y las claves de cuenta repetidas que traiga (R8, `accountKeysUnicas`): misma clave que al cargar.
          const next=liberarReservasHuerfanas(accountKeysUnicas(reconcileEarlyIncomeAnchors(seeded,now.getFullYear(),now.getMonth()+1,now.getDate())));
          // Una lectura vieja no deshace el backup que este mismo titular ya terminó hoy.
          const backup=prev._historyOwner===u&&prev.lastBackup===new Date().toISOString().slice(0,10)?{lastBackup:prev.lastBackup}:null;
          return Object.assign({},planSyncDerived(next,prev),backup,{[cloudMergeKey.current]:{read:read,mezcla:true}});
        },false);
        // Evaluar (incluso repetir) el updater no acredita nada: esperamos el commit de React.
        return committed;
      } else {
        // También una ausencia tardía despierta backup y debounce después del commit.
        read.revision=null;read.merging=true;
        const committed=new Promise(function(resolve){read.commit=resolve;});
        set(function(prev){if(cloudPullRef.current!==read||sessionRef.current!==readSession)return prev;
          /* Cuenta sin fila: lo de aquí pasa a ser suyo (se sube justo debajo), así que se sella ya. Sin el
             sello, la primera sesión entera iba sin dueño y al reabrir ganaba la nube: lo que aún no había
             subido se perdía (13/12/2026). Nunca sobre el sello de otro, ni para quien ve una cartera ajena. Y con la fila acreditada como ausente, la
             base vacía de quien entra donde había otra cuenta ya es la buena: con `_sinBase` no subiría nunca. */
          const sello=(!prev._historyOwner||mcSinBase(prev,u))&&(!cloud.datosUid||cloud.datosUid(readSession)===u)?{_historyOwner:u,_sinBase:undefined}:null;
          /* Y lo leído, que no hay nada, queda de base: si la fila la crea otro móvil antes de que suba lo de
             aquí, se suman las dos partes. Sin base ganaba entera una de las dos (14/12/2026). */
          const next=Object.assign({},prev,sello,{[cloudMergeKey.current]:{read:read}});
          if(next._historyOwner===u&&(next._stateSync||{}).owner!==u){ // ni la base de quien miraba esta cartera
            const nada=buildEmpty();
            next._stateSync=estadoSyncPull(null,nada,u)._stateSync;next._goalSync=goalSyncPull(nada,nada,u)._goalSync;
          }
          return next;},false);
        return committed.then(function(applied){if(applied)return pushAppState(u,stateRef.current).then(function(r){if(r&&r.conflict)read.collision=true;});});
      }   // ausencia acreditada: INSERT, nunca upsert
    }).then(function(){
      // El vuelo incluye gastos: otro refresco no puede sustituir su lectura a mitad del pull.
      if(cloudPullRef.current!==read||sessionRef.current!==readSession)return;
      return syncCloudExpenses();
    });
    let relevo=null,plazo=null;
    const relevada=new Promise(function(resolve){relevo=resolve;});
    read.cancel=function(){
      if(cloudPullRef.current!==read)return;
      clearTimeout(plazo);read.waiting=false;read.merging=false;read.ready=false;
      if(read.commit)read.commit(false);
      cloudPullRef.current=null;relevo();
    };
    read.relevar=function(){
      if(cloudPullRef.current!==read||sessionRef.current!==readSession||!read.waiting)return cloudPullRef.current&&cloudPullRef.current.promise;
      clearTimeout(plazo);read.waiting=false;cloudPullRef.current=null;
      // Mantener opts del vuelo original: un refresco no pierde freshLogin ni dropTx.
      const next=syncFromCloud(s,opts);read.replacement=next;relevo(next);return next;
    };
    // Como EXP_READ_PLAZO: sin otra petición una red lenta sigue viva, sin abortar el backend.
    plazo=setTimeout(function(){if(read.again)read.relevar();},STATE_READ_PLAZO);
    const finish=function(result,failed){
      clearTimeout(plazo);read.waiting=false;
      const own=cloudPullRef.current===read&&sessionRef.current===readSession;
      if(cloudPullRef.current===read)cloudPullRef.current=null;
      // Cada vuelo consume la intención con la que empezó. Otra edición puede compartir
      // milisegundo con ella; el token privado también distingue ese caso sin persistirlo.
      if(own&&!failed&&read.planInvalid&&planSyncEditToken(stateRef.current)!==read.editIntent&&cloudReadRef.current===read)return syncFromCloud(s,opts);
      // INSERT puede competir con otro móvil. Una relectura inmediata resuelve esa carrera;
      // si tampoco sirve, el próximo evento volverá a intentar, sin bucle de 409.
      if(own&&!failed&&read.collision&&cloudReadRef.current===read&&!(opts&&opts.afterCollision))return syncFromCloud(s,Object.assign({},opts,{afterCollision:true}));
      if(own&&read.again)return syncFromCloud(s,opts);
      if(failed)throw result;
      return result;
    };
    // Una respuesta o un error viejos pueden ganar la carrera mientras el sucesor espera:
    // también ese camino debe adoptar su promesa, sin liberar su guardián ni acreditar el mes.
    const completed=Promise.race([transport.then(function(result){return read.replacement||result;},function(e){if(read.replacement)return read.replacement;throw e;}),relevada])
      .then(function(result){return finish(result,false);},function(e){return finish(e,true);});
    read.promise=completed;
    const pull=completed.then(function(){if(!read.ready||cloudReadRef.current!==read||sessionRef.current!==readSession)throw new Error("cloud_read_not_applied");});
    pullOkRef.current=pull.then(function(){ return true; }, function(){ return false; });
    reservaMensualAlDia(pullOkRef.current.then(mensualPuerta.vale));
    // INC-0410 mensual: límite del pull de estado del que depende el asiento.
    // Una lectura que lanzó el sondeo (`opts.sondeo`) no avisa si falla: nadie la pidió y el siguiente reintenta.
    completed.catch(function(e){ if(!read.replacement&&sessionRef.current===readSession&&!(opts&&opts.sondeo)) mcSiRedViva(function(){ if(sessionRef.current===readSession) showToast(errTxt(e,"err_cloud_pull")); }); })   // si estás sin conexión, ni avisamos (es normal)
      // Pase lo que pase, el splash se va: lo que se vea a partir de aquí ya es lo definitivo
      // (o lo mejor que hay). Ver el porqué en el script del final de shell.html.
      .then(mcBootReady, mcBootReady);
    return completed;
  };

  // CAPA 2 — Open Banking: lee el saldo del banco y re-ancla el motor (= editar el saldo a mano,
  // pero con el número real). opts.manual = avisa siempre (botón "Actualizar saldo").
  // opts.auto = la lectura sola al entrar (16/11/2026, `bankAutoToca`): calla los fallos, que ya
  // pinta el banner de bancos, y solo cuenta lo que ha entrado.
  /* Al sincronizar A MANO se lanzan a la vez bancos y brókers y cada uno tenía su toast: ganaba el
     último en acabar y el otro no se veía nunca («si actualizo… no me dice nada», 12/9). Con
     `opts.collect` cada uno deja su aviso en la lista y `sincronizarAMano` enseña UNO solo. */
  /* El último aviso de fallo de la lectura del BANCO: al cerrar Conexiones tras renovarlo, gana a
     «✓ renovado». Los de los brókers no cuentan (`brk`): quedaba guardado el «sesión caducada» de una
     sincronización anterior y salía justo después de entrar bien en Trade Republic (24/12/2026). */
  const avisoSync=useRef(null);
  const avisaSync=function(opts,m){ if(String(m).charAt(0)==="⚠"&&!(opts&&opts.brk)) avisoSync.current=m; if(opts&&opts.collect) opts.collect.push(m); else showToast(m); };
  const runBankSync=function(opts){
    opts=opts||{};
    if(!cloud.enabled() || !sessionRef.current) return Promise.resolve();
    /* Pulsar «Actualizar» con la lectura sola de al entrar aún en marcha no hacía nada y no decía
       nada (F-10): parecía que el botón no iba. Se avisa al momento y se espera a esa misma lectura,
       sin lanzar otra encima (los bancos leen dos seguidas como un bot). */
    if(bankSyncing.current){
      if(opts.manual) showToast(t("bank_sync_ya"));
      return bankSyncEnCurso.current||Promise.resolve();
    }
    bankSyncing.current=true; avisoSync.current=null;
    // De quién es esta lectura: si entra otra cuenta mientras el banco contesta, lo suyo ni se apunta ni se sube.
    const dueno=sessionRef.current.user&&sessionRef.current.user.id;
    const sigueDentro=function(){ const s=sessionRef.current; return !!(s&&s.user&&s.user.id===dueno); };
    /* Las filas de `bank_links` en crudo, EN PARALELO al sync. Hacen falta porque el sync no ve
       los enlaces `pending` (la Edge solo consulta active/expired/error), y un banco que se quedó
       a medio autorizar no salía por ningún lado: ni saldo, ni movimientos, ni aviso. Suyo, 11/9:
       «al sincronizar no sale ni un aviso ni nada, he tenido que venir aquí para ver qué pasaba».
       Va con `catch` a lista vacía: si esto falla, el sync sigue como siempre. */
    const pDb=Promise.resolve().then(function(){ return cloud.bankLinks(); }).catch(function(){ return []; });
    /* PRIMERO LA NUBE, LUEGO EL BANCO (15/9, el «+18,09» de su balance). El 13/9 una web que
       llevaba tres días cerrada sincronizó Trade Republic con su estado local VIEJO: no conocía los
       tres «Movimiento» que él ya había renombrado desde el móvil, los volvió a meter con id nuevo y
       al bajar la nube había dos de cada (24,49 € de más en el gastado). `importObExpenses` deduplica
       contra lo LOCAL, así que sin un pull completo de esta sesión no se llama al banco: ni gastos
       ni saldos (`applyBankBalances` ancla con esos mismos gastos). Si el pull de arranque falló, se
       reintenta una vez. Límite: si OTRO móvil aún no ha subido su cambio, esto no lo ve (identidad
       de gastos, FIN-03). */
    const nubeLista=(pullOkRef.current||Promise.resolve(false)).then(function(ok){
      if(ok) return true;
      return syncCloudExpenses().then(function(){ pullOkRef.current=Promise.resolve(true); return true; },
        function(){ return false; });
    });
    /* `opts.solo` = {ent, aspsp}: la ficha de UNA cuenta en Cartera lee solo su banco (fallo 4 de
       la 277). Hacen falta las filas de `bank_links` ANTES de llamar, para sacar el nombre que
       filtra el servidor; de ahí en adelante `solo` hace que lo de los demás bancos se conserve. */
    let solo=null;
    const enCurso=nubeLista.then(function(ok){
      if(!ok) throw SYNC_SIN_NUBE;
      return opts.solo ? pDb.then(function(db){ solo=bancoSoloDe(db, opts.solo); }) : null;
    }).then(function(){
      /* ACUSE (12/10). El servidor movía su cursor al LEER del banco: si la respuesta no llegaba
         al móvil, ese trozo no se volvía a pedir nunca. Ahora cada respuesta trae el cursor que
         le toca (`ack`) y aquí se devuelve el de la pulsación anterior, que se guardó en este
         dispositivo cuando sus filas ya estaban en disco (`obAckLoad`, 00-core). `acks` va
         siempre, aunque esté vacío: es lo que le dice al servidor que espere al acuse en vez
         de avanzar por su cuenta. */
      return Promise.all([cloud.bankSync({recoverGaps:true,acks:obAckLoad(),accountPhases:1,auto:opts.auto===true}, solo&&solo.aspsps), pDb]);
    }).then(function(par){
      if(!sigueDentro()) return;
      const res=par[0], dbLinks=(par[1]||[]).filter(function(l){ return !solo||(l&&solo.set[String(l.aspsp_name||"").toLowerCase()]); });
      const links=obSoloMarca((res&&res.links)||[], solo);
      // Telemetría (caso CaixaBank 2026-07-11): banco que sincroniza «bien» (ok!==false) pero no
      // trae NINGUNA cuenta con saldo utilizable → invisible para el usuario (ni rol ni patrimonio).
      // Se canta a app_events con el detalle por cuenta para poder diagnosticarlo desde Actividad.
      try{
        links.forEach(function(l){
          if(!l || l.ok===false) return;
          const accs=Array.isArray(l.accounts)?l.accounts:[];
          const claimed=accs.filter(function(a){ return a && (l.accountPhases===1?a.balanceOk===true:a.ok!==false); });
          const usable=claimed.some(function(a){ return pickBankBalance(a.balances)!=null; });
          if(claimed.length && !usable){
            cloud.logEvent('error','OB '+(l.aspsp||'?')+': sync ok pero sin cuentas con saldo utilizable',
              JSON.stringify(accs.slice(0,6).map(function(a){ return {ok:a&&a.ok, nbal:((a&&a.balances)||[]).length, types:((a&&a.balances)||[]).map(function(b){ return b&&b.type; })}; })));
          }
        });
      }catch(e){}
      const preview=applyBankBalances(stateRef.current, links);   // función pura: solo para decidir el aviso
      let obAdded=[];                                             // compras de tarjeta importadas (roles de cuenta)
      /* El acuse de esta respuesta NO se guarda todavía: espera a que el estado que lleva sus
         filas esté escrito (efecto de `obAckPend`, abajo). `at` es la marca que une las dos
         cosas, y se fija aquí fuera porque el updater puede ejecutarse más de una vez. */
      const at=Date.now(), ack={};
      links.forEach(function(l){ if(l&&l.ack) ack[l.aspsp]=l.ack; });
      /* LO QUE HAY QUE SUBIR ESPERA AL MISMO EFECTO (14/12/2026). Se leía justo después de `set()`, y con
         el móvil cargado React aún no había ejecutado el updater: la lista iba vacía y ni el gasto nuevo,
         ni la marca de recibo, ni la recategorización salían hacia la nube. El updater solo apunta ids
         (puede ejecutarse dos veces y cada vez nacen ids distintos) y `sube` manda las filas que de verdad
         están en el estado ya guardado, una vez cada una y con su `#dup`. `antes` es la lectura anterior
         si React juntó las dos en un solo commit: sin ella, lo suyo no saldría. */
      const pend={at:at,ack:ack,antes:obAckPend.current,altas:{},recibos:{},recat:{}};
      let avisado=false;                                          // el aviso de banco caído manda sobre el de importados
      pend.sube=function(s){
        if(pend.antes) pend.antes.sube(s);
        if(!sigueDentro()) return;
        const altas=[], recibos=[], recat=[];
        (s.expenses||[]).forEach(function(e){
          if(!e) return;
          const r=pend.recat[e.id];
          if(pend.altas[e.id]){ altas.push(e); return; }          // el alta ya lleva su marca y su categoría
          if(pend.recibos[e.id]&&e.reciboId) recibos.push(e);
          if(r&&e.category===r.cat) recat.push(r);
        });
        altas.forEach(function(e){ subirGasto(e, "ob-import"); });
        if(cloud.enabled()) recibos.forEach(function(e){ cloud.setExpenseRecibo(e).catch(function(){}); });
        subirRecatObDupes(recat);
        // En sync automática (la que dispara la noti del banco) se avisa solo de lo que ha entrado.
        // Si has pulsado tú «↻ Sincronizar bancos», esto se junta con el resultado de abajo: dos
        // avisos seguidos por una sola acción tuya eran ruido (feedback 2026-07-26).
        if(altas.length && !opts.manual && !avisado) showToast(tf("ob_imported",{n:altas.length}));
      };
      obAckPend.current=pend;
      set(function(prev){
        const txs=flattenBankTx(links, prev.bankTx);
        // ORDEN anti-doble-conteo: primero entran las compras de tarjeta como gastos, y DESPUÉS
        // se re-ancla con el saldo real del banco (que ya incluye esas compras).
        // `links` lleva el suelo del tramo recuperado (`syncFrom`): sin él, lo anterior al margen se tira.
        prev=separaConElBanco(prev, txs, links);
        const imported=importObExpenses(prev, txs, links);
        const monthlyPlan=trMonthlyImportPlan(prev,imported,txs,at), add=monthlyPlan.rows;
        // Aporte automático reconocido (categoría "inversion", ver importObExpenses): compra ya
        // mismo participaciones en el fondo enlazado, con el importe REAL del banco — mismo cálculo
        // que `reconcileTR` usaba a ciegas, ahora disparado por el dato de verdad (2026-08-03).
        let invState=prev;
        (add||[]).forEach(function(e){
          if(e.category!=="inversion"||monthlyPlan.changed.has(e.id)) return;
          const ib=applyInvestBuy(invState, e.ent, e.amount);
          if(!ib) return;
          invState=ib.state;
          e.investInvId=ib.invId; e.investShares=ib.shares; e.investCInv=ib.cInv; e.investAmountEur=ib.amountEur;
          e.investLibro=1; invState=apuntaCompra(invState,e,ib);   // para poder devolverlo desde cualquier móvil
        });
        // Las cuotas de deuda que entran ahora suben YA marcadas (4.21.0): si esperaran al efecto,
        // la actualización en la nube podría llegar antes que la fila.
        if(add){
          cuotasDeDeudaPorMarcar(Object.assign({},invState,{expenses:add.concat(invState.expenses||[])})).forEach(function(a){
            if(add.indexOf(a.e)<0) return;
            a.e.category=DEUDA_CAT.id; a.e.debtId=a.debtId;
          });
        }
        obAdded=add||[];
        // Los avisos que acaban de quedar reclamados viajan con el estado (12/10/2026): así otro
        // móvil, o la siguiente sincronización, no vuelven a ofrecer el mismo aviso como gemelo.
        const vinculos=gemelosDeImportacion(add, invState.expenses);
        if(vinculos.length){
          const gem=pushGemelos(invState.gemelos, vinculos);
          if(gem!==invState.gemelos) invState=Object.assign({},invState,{gemelos:gem});
        }
        // El índice vive en el array anterior. Sin este segundo argumento cada
        // sincronización repartía otra vez todo el histórico, aunque el arranque ya
        // lo hubiera indexado (31/10/2026). Va después de los vínculos: los dos
        // lados comparten gemelos y solo se recalientan los grupos del alta.
        // Con lo del banco ya dentro, lo mismo que el pull: el Saveback y sus dos apuntes (#684).
        const ob=obDupesTrasImportar(Object.assign({},invState,{expenses:add?add.concat(invState.expenses||[]):invState.expenses}),add);
        ob.nube.forEach(function(r){ pend.recat[r.expense.id]=r; });
        const paired=reconcileGemelosAutomaticos(ob.state,invState);
        invState=paired;
        const pairedById={}; (paired.expenses||[]).forEach(function(e){ pairedById[e.id]=e; });
        obAdded=(add||[]).map(function(e){ return pairedById[e.id]||e; });
        obAdded.forEach(function(e){ pend.altas[e.id]=1; });
        const baseExp=paired.expenses;
        // Rellena el CONCEPTO de lo que ya estaba apuntado con lo que acaba de traer el banco
        // (2026-07-24): si no, el histórico viejo —el que se consulta— seguiría sin explicar nada.
        const withNotes=tagObAccountsFromBankTx(enrichNotesFromBankTx(baseExp, txs), txs);
        const withExp=(withNotes!==(invState.expenses||[])) ? Object.assign({},invState,{expenses:withNotes}) : invState;
        const now=new Date(), withTx=Object.assign({},withExp,{bankTx:txs});
        // Los recibos, con el día de Madrid, el de cada cargo; la nómina de abajo va con el del saldo, que es el del móvil.
        const hoy=madridYmdParts(+now), withProofs=reconcileFixedPaymentProofs(withTx,hoy.y,hoy.m,hoy.d);
        /* Un cargo enlazado a mano a su recibo antes de que el enlace marcara la fila (el «Lloguer» de la
           pareja, 02/12/2026) recibe su marca aquí, con el banco recién leído, y se sube. */
        const marcados=marcarCargosEnlazados(withProofs,hoy.y,hoy.m,hoy.d);
        marcados.subir.forEach(function(e){ pend.recibos[e.id]=1; });
        const anchored=reconcileEarlyIncomeAnchors(marcados.state,now.getFullYear(),now.getMonth()+1,now.getDate());
        const r=applyBankBalances(anchored, links);
        /* Cuándo se leyó el saldo de cada banco, dicho por el servidor. `last_sync` ya no vale
           para pintarlo: con el tramo antiguo a medias es un cursor que va por detrás. El banco
           que hoy no dio saldo conserva la hora del que sigue en pantalla. */
        const balAt=Object.assign({},prev.obBalAt);
        links.forEach(function(l){ if(l&&l.balanceAt) balAt[l.aspsp]=l.balanceAt; });
        return Object.assign({}, r.state, { lastBankSync:at, hasBankLink: links.length?true:prev.hasBankLink, bankTx: txs, bankIssues: bankIssuesTrasLeer(prev.bankIssues, links, dbLinks), obBalAt:balAt }, solo?bankSelloSolo(prev,at):null);
      });
      // INC-2909-03: tabla y saldo de efectivo no tienen una confirmación atómica compartida.
      // Ofrecer +€ desde cada importación podía sumarlos otra vez en otro móvil; la ficha explica
      // el límite. Los apuntes manuales de efectivo conservan su recorrido propio.
      const bankLabelOf=function(l){ const e=entFromAspsp(l&&l.aspsp); return e?entOf(e).label:((l&&l.aspsp)||"🏦"); };
      // Saldo del banco: SOLO cuando lo pides tú (opts.manual). Antes también saltaba en cada sync
      // automático al abrir la app («el dinero de los bancos me sale, no me vale para nada»
      // — feedback 2026-07-15): el saldo ya se ve en Patrimonio, no hace falta interrumpir.
      // A mano, una fila por banco conectado con su resultado (`filasSyncBancos`): ni un banco
      // callado ni «4 bancos al día» contando cuentas (rechazo de la 4.12.0.17), y el caído no
      // sale «al día».
      const issues=bankIssuesOf(links, dbLinks);
      const readWarnings=bankReadWarnings(links, dbLinks);
      readWarnings.forEach(function(w){ if(w.key==="bank_read_rate") bankRateRemember(w.ent||w.bank); });
      if(opts.manual && links.length){
        filasSyncBancos(stateRef.current, links, dbLinks, preview.synced, obAdded, issues, readWarnings)
          .forEach(function(m){ avisaSync(opts, m); });
      }
      // Tramo antiguo (INC-2709-06), solo si lo has pedido tú: lo que el banco ya no entrega y,
      // si queda tramo por traer, bankReadWarnings lo distingue del corte de una lectura.
      // Son filas del aviso de siempre, no un diálogo que espere respuesta.
      if(opts.manual) links.forEach(function(l){
        if(l&&l.gapBeyondCap) avisaSync(opts,"⚠ "+tf("bank_gap_cap",{bank:bankLabelOf(l)}));
      });
      // ── BANCO SIN CONECTAR: avisar y dejar el banner de Cartera a la vista ─────────────────
      // Petición del padre (2026-07-24) + corrección 2026-07-26: la noti lleva a Cartera (donde
      // está el banner con el botón), NO abre sola Mis bancos ni la autorización del banco.
      // Abrir OAuth automáticamente con varios bancos caídos gastaba el permiso de un solo uso
      // (invalid_request) y dejaba al usuario dando vueltas aunque el banco dijera «OK».
      if(issues.length){
        const lbl=issues[0].ent?entOf(issues[0].ent).label:(issues[0].aspsp||"🏦");
        const claveNoti=bankCorto(issues[0]) ? "bk_issue_corto" : issues[0].kind==="pending" ? "bk_notif_pending"
          : (issues[0].kind==="noacct" ? "bk_notif_noacct" : "bk_notif_one");
        const msg=issues.length>1
          ? tf("bk_notif_n",{n:issues.length})
          : tf(claveNoti,{bank:lbl});
        // A mano, el banco caído ya tiene su fila en `filasSyncBancos`, junto a los que fueron bien.
        if(!opts.auto && !opts.manual){ avisado=true; avisaSync(null, "⚠ "+msg); }
        if(opts.manual){
          const nat=natPlugin();
          if(nat&&nat.showNotification){
            try{ nat.showNotification({title:t("bk_notif_title"), body:msg, gotoTarget:"banks|"+(issues[0].aspsp||""), tag:"banks"}).catch(function(){}); }catch(e){}
          }
          // Deja Cartera delante para que el banner se vea sin buscar.
          const ci=tabOrderOf(stateRef.current).indexOf("cartera");
          if(ci>=0) setTab(ci);
        }
      }
      // El fallo pasajero (rate-limit PSD2, 5xx…) no pide reconectar: solo un aviso suave y solo
      // si lo pediste tú, en su fila de `filasSyncBancos` (feedback 2026-07-17: «se caen cada dos
      // por tres» era el «reconéctate» de un hipo). En auto-sync nos callamos: se reintenta solo.
      // Ni un solo banco enlazado: en vez del callejón sin salida («No tienes ningún banco
      // conectado») le abrimos el panel para que lo conecte ahí mismo.
      else if(!preview.synced.length && !links.length && opts.manual){
        avisaSync(opts, t("bank_none"));
        setTimeout(abrirBancos, 700);
      }
    }).catch(function(e){
      if(e===SYNC_SIN_NUBE){
        cloud.logEvent("error","bankSync sin pull de la nube: no se llama al banco", opts.manual?"manual":"auto");
        if(opts.manual) avisaSync(opts, "⚠ "+t("bank_sync_sin_nube"));
        return;
      }
      if(opts.manual) avisaSync(opts, "⚠ "+t(bankRateLimited(e)?"bank_rate_limit":"bank_syncfail"));
      else if(!opts.auto) mcSiRedViva(function(){ avisaSync(null, "⚠ "+t(bankRateLimited(e)?"bank_rate_limit":"bank_syncfail")); });
    }).finally(function(){
      bankSyncing.current=false;
      /* AVISA DE QUE LA LISTA DE BANCOS HA CAMBIADO (2026-09-12, reportado por el desde la app:
         «si conectas un banco... no te aparece hasta que no tires para atras y vuelvas a entrar
         en la zona de bancos»). `BankPanel` carga sus links en un `useEffect(..., [uid])`, o sea
         UNA vez al montar; si la pantalla ya estaba montada cuando vuelves de autorizar, sigue
         enseñando la lista de antes hasta que la cierras y la abres. Se avisa SIEMPRE al acabar
         un sync —haya ido bien o mal—, porque el caso que a el le fallaba es justo el de despues
         de conectar, que es cuando la fila acaba de nacer. */
      try{ window.dispatchEvent(new CustomEvent("mc-bank-links-changed")); }catch(e){}
    });
    bankSyncEnCurso.current=enCurso;
    return enCurso;
  };
  /* EL ACUSE SE GUARDA DETRÁS DE SUS FILAS, NUNCA DELANTE. Aquí el estado que las lleva ya está
     comprometido (su `lastBankSync` es la marca de esa respuesta) y el guardado lo tiene
     apuntado desde el commit: se vuelca ahora y `obAckSave` comprueba en disco que entró antes
     de escribir el acuse (el estado y, si alguna escritura de gastos falló, también el
     histórico: por eso se le pasa). Si la app se cierra antes de llegar aquí no queda ni lo
     uno ni lo otro, y la pulsación siguiente vuelve a pedir el mismo trozo. Lo que esa lectura
     tiene que subir a la nube (`sube`) sale aquí, lo último: con la fila ya en el móvil, si la app
     se cierra a mitad el gasto lo repone el repaso del pull siguiente. */
  const obAckPend=useRef(null);
  useEffect(function(){
    const p=obAckPend.current;
    if(!p || state.lastBankSync!==p.at) return;
    obAckPend.current=null;
    flushPersist();
    obAckSave(p.at, p.ack, state.expenses);
    p.sube(state);
  },[state.lastBankSync]);

  /* LOS BANCOS AL DÍA SIN TOCAR NADA (16/11/2026, orden del dueño). Al arrancar y al volver a
     primer plano se mira si toca leer el banco; el tope (6 h y 3 al día contando las tuyas, pausa
     hasta mañana tras un 429 o un permiso rechazado) lo decide `bankAutoToca` (08). Va en idle y
     con margen tras el arranque para no sumar trabajo al primer pintado, y `runBankSync` ya espera
     al pull de la nube y no se solapa (`bankSyncing`). El modo pruebas no la lanza: leer el banco
     gasta su cupo PSD2 real. */
  useEffect(function(){
    if(!uid) return;
    let tmr=null, parado=false;
    // Se decide DESPUÉS del pull: `lastBankSync` viaja en la nube y otro móvil puede haber leído ya.
    const toca=function(){
      const s=stateRef.current||{};
      return !parado && document.visibilityState!=="hidden" && !!s.hasBankLink && !mcSandbox() && bankAutoToca(bankAutoLee(), bankUltimaGeneral(s), Date.now());
    };
    const intenta=function(){
      if(!toca()) return;
      Promise.resolve(pullOkRef.current).then(function(){
        if(toca()) mcScheduleIdle(function(){ if(toca()) runBankSync({auto:true}); }, 4000);
      });
    };
    const onVis=function(){
      if(document.visibilityState!=="visible") return;
      clearTimeout(tmr); tmr=setTimeout(intenta, 1500);
    };
    tmr=setTimeout(intenta, 3000);
    document.addEventListener("visibilitychange", onVis);
    // La APK avisa también por Capacitor (como el efecto de primer plano); el temporizador junta los dos.
    const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    let sub;
    if(A&&A.addListener){
      try{ sub=Promise.resolve(A.addListener("appStateChange", function(st){ if(st&&st.isActive&&!parado) onVis(); })); sub.catch(function(){}); }catch(e){}
    }
    return function(){
      parado=true; clearTimeout(tmr);
      document.removeEventListener("visibilitychange", onVis);
      if(sub) sub.then(function(h){ return h&&h.remove&&h.remove(); }).catch(function(){});
    };
  },[uid]);

  /* ── Auto-refresh de brókers al abrir (petición 2026-07-15: «que se actualicen solos») ──
     SILENCIOSO a propósito y CONSERVADOR: solo re-ancla las posiciones que YA están mapeadas
     (mismo ISIN/ticker). Nunca crea ni borra: lo nuevo se sigue revisando a mano en su tarjeta
     con su previsualización, que es donde tú decides. Sin toasts ni de éxito ni de fallo — si la
     sesión caducó o no hay red, se calla y te enteras al entrar en la tarjeta (que ya lo canta). */
  const BROKER_SYNC_THROTTLE=30*60*1000;   // 30 min: abrir la app 5 veces seguidas no machaca a TR/MI
  const brokerSyncing=useRef(false);

  // Re-ancla contra el bróker las posiciones reconocidas y sella la marca de tiempo.
  const applyBrokerPositions=function(positions, stampKey, cash, recibo){
    set(function(s){
      const keyOf=function(p){ return p.isin||p.ticker||p.name; };
      const m={};
      // Solo entre lo que no lleva otra sincronización (D7): ver `brkSyncCandidates`.
      const cand=brkSyncCandidates(s.investments, stampKey==="lastTrSync"?"trade_republic":"myinvestor");
      (positions||[]).forEach(function(po){ const sug=brokerSuggest(po, cand); if(sug) m[keyOf(po)]=sug; });
      const inv=(s.investments||[]).map(function(i){
        const po=(positions||[]).find(function(p){ return m[keyOf(p)]===i.id; });
        if(!po) return i;
        const patch={};
        if(po.shares!=null) patch.shares=po.shares;
        // el bróker da € (TR/MI); si la posición se muestra en $, se convierte con el cambio del BCE
        if(po.value!=null){ const native=fromEurAmt(po.value,i.cur||"EUR",s); if(native!=null) patch.value=native; }
        if(po.cost!=null){ const native=fromEurAmt(po.cost,i.cur||"EUR",s); if(native!=null) patch.cost=native; }
        if(po.isin && !i.isin) patch.isin=po.isin;
        return Object.assign({},i,patch);
      });
      const stamp={}; stamp[stampKey]=Date.now();
      let next=Object.assign({},s,{investments:inv},stamp);
      // El sync general recibía `availableCash` de TR pero lo tiraba: solo la tarjeta de TR
      // re-anclaba el efectivo, así que ambos botones daban resultados distintos (2026-09-07).
      // Sin efectivo también pasa por ahí: apunta que el puente no lo trae, y el saldo lo da el banco.
      if(stampKey==="lastTrSync"){
        const antes=next; next=applyTrCash(antes,cash,totals);
        if(recibo&&typeof cash==="number"&&next!==antes) recibo.trLeido=huellaTr(next,uid);   // `filasSinAvisoTr`
      }
      return next;
    });
  };

  // opts.manual = botón «Sincronizar» de Cartera (2026-07-18): además de MyInvestor entra
  // Trade Republic (solo a demanda: el TR de arranque deslogueaba APKs viejos) y se salta el
  // throttle. En automático (al abrir) sigue siendo solo MI, silencioso y con throttle.
  // Aviso TR (2026-07-26): TR NO es Open Banking — va por otro camino y se quedaba mudo al
  // caducar. Ahora, si la sesión murió de verdad, hay toast + noti estable + evento para que
  // el banner de Cartera se entere, sin meterlo en bankIssuesOf.
  const signalTrDead=function(){
    try{ localStorage.setItem("_trAuthExpired","1"); }catch(e){}
    try{ window.dispatchEvent(new CustomEvent("mc-tr-status",{detail:{connected:false}})); }catch(e){}
    if(typeof brokerSignalStatus==="function") brokerSignalStatus("trade_republic", true);
    try{
      if(localStorage.getItem("_trDeadNotif")==="1") return;
      localStorage.setItem("_trDeadNotif","1");
    }catch(e){}
    // TR corta la sesión a menudo: con Fuvy delante ya lo dice la pantalla, con su botón. Otro aviso encima es insistir.
    if(document.visibilityState==="visible") return;
    const nat=natPlugin();
    if(nat&&nat.showNotification){
      try{ nat.showNotification({title:t("bk_tr_notif_title"), body:t("bk_tr_notif_body"), gotoTarget:"tr|reconnect", tag:"tr"}).catch(function(){}); }catch(e){}
    }
  };
  /* MyInvestor caído: el mismo aviso que TR (chip en Cartera y UNA noti), también en automático,
     que es cuando el cron lo deja en `expired` sin que él haya tocado nada (29/11). */
  const signalMiStatus=function(dead){
    if(typeof miSignalStatus==="function") miSignalStatus(dead);
    if(!dead){ try{ localStorage.removeItem("_miDeadNotif"); }catch(e){} return; }
    try{
      if(localStorage.getItem("_miDeadNotif")==="1") return;
      localStorage.setItem("_miDeadNotif","1");
    }catch(e){}
    const nat=natPlugin();
    if(nat&&nat.showNotification){
      try{ nat.showNotification({title:t("bk_mi_notif_title"), body:t("bk_tr_notif_body"), gotoTarget:"banks|myinvestor", tag:"mi"}).catch(function(){}); }catch(e){}
    }
  };
  /* «Sale conectado pero no te avisa ni nada que se ha conectado bien» — su rechazo de
     `4.19.0/tr-reactivo`, y el 10/9 dijo qué botón: **«sincronizar bancos el boton»**.
     El toast solo salía con `markTrConnected({ack:true})`, y eso pasaba en dos sitios: tras
     verificar el 2FA y con el «Sincronizar» de la tarjeta de TR. Sincronizar bancos dejaba TR
     conectado y se quedaba mudo, así que él no sabía si había funcionado.
     Ahora avisa, pero SOLO cuando hay algo que contar: lo pidió él (`manual`) Y TR estaba
     marcado como caído. Si ya estaba bien, sincronizar no tiene por qué felicitarse — un toast
     en cada sync es el ruido que hizo que se rechazaran los toasts del poll. */
  const signalTrAlive=function(opts){
    var revivido=false;
    try{ revivido=localStorage.getItem("_trDeadNotif")==="1"; }catch(e){}
    try{ localStorage.removeItem("_trDeadNotif"); }catch(e){}
    const ack=!!(opts&&opts.manual&&revivido);
    if(typeof markTrConnected==="function") markTrConnected(ack?{ack:true}:undefined);
    else try{ window.dispatchEvent(new CustomEvent("mc-tr-status",{detail:{connected:true, ack:ack}})); }catch(e){}
  };
  /* Botón «Actualizar» (Cartera y Ajustes): bancos y brókers a la vez, y UN aviso con todo. */
  /* Con `sel` ({soloBanco, ent, aspsp}, la ficha de una cuenta) solo ese banco: «tocar un banco →
     sincronizar» leía todos (fallo 4 de la 277). De los brókers, solo si la cuenta es de uno. */
  const sincronizarAMano=function(sel){
    const col=[], uno=sel&&sel.soloBanco ? {ent:sel.ent||null, aspsp:sel.aspsp||null} : null;
    const brk=!uno ? runBrokerSync({manual:true, collect:col})
      : (uno.ent==="trade_republic" ? runBrokerSync({manual:true, collect:col, soloTr:true})
        : (uno.ent==="myinvestor" ? runBrokerSync({manual:true, collect:col, soloMi:true}) : null));
    return Promise.all([runBankSync({manual:true, collect:col, solo:uno}), brk]).then(function(){
      const rows=listaAvisosSync(filasConPuenteLeido(col)); rows.recibo=col;
      if(rows.length) setSyncReport(rows);
    });
  };
  const runBrokerSync=function(opts){
    opts=Object.assign({brk:true},opts);
    if(brokerSyncing.current) return Promise.resolve({b:1,n:0});
    brokerSyncing.current=true;
    const jobs=[];
    const st=stateRef.current||{};
    const updatedB=[],expiredB=[],soft=[],sinEfectivo=[]; let tried=0;
    // Lo leído para una cuenta no se apunta en la que haya entrado mientras tanto (13/12/2026).
    const de=typeof brkCuenta==="function"?brkCuenta():null, otraCuenta=function(){ return typeof brkCuenta==="function"&&brkCuenta()!==de; };
    // Estado de TR: se consulta también en automático (solo status, sin sync) para que el
    // banner de Cartera no se quede mirando un "conectado" viejo tras matar la app.
    const bridge=(typeof trBridge==="function") ? trBridge() : null;
    // `soloMi`: la ficha de MyInvestor lee solo MyInvestor (fallo 4 de la 277).
    if(!opts.soloMi && bridge && bridge.status){
      // Sube lo que el keepalive de fondo apuntó con la app cerrada (pieza 3). Aparte: no frena el sync.
      if(typeof trKeepaliveDrain==="function") trKeepaliveDrain();
      if(typeof dgKeepaliveDrain==="function") dgKeepaliveDrain();
      jobs.push(Promise.resolve(bridge.status()).then(function(r){
        if(!opts.manual) trLogStartupStatus(r);
        const hadPhone=typeof trPhoneSaved==="function"&&!!trPhoneSaved();
        const syncTr=function(){
          tried++; let request;
          try{ request=bridge.sync(); }catch(e){ soft.push("Trade Republic"); trLogFailure("broker_manual_sync","sync_rejected"); return Promise.resolve(); }
          return Promise.resolve(request).then(function(res){
          if(otraCuenta()) return;
          if(res&&res.authExpired&&!res.softFail&&!res.wafBlocked){ expiredB.push("Trade Republic"); signalTrDead(); trLogFailure("broker_manual_sync","auth_expired",res.diag,res); return; }
          /* anti-bot/hipo: en automático silencio y se reintenta luego. Pero si lo has pedido TÚ, callarse
             es el «sale conectado pero no te avisa ni nada» (rechazo tr-reactivo, 8/9): se dice. */
          if(!res||!res.ok||!Array.isArray(res.positions)){ soft.push("Trade Republic"); trLogFailure("broker_manual_sync",res&&(res.softFail||res.wafBlocked)?"soft_fail":"sync_invalid",res&&res.diag,res); return; }
          signalTrAlive({manual:opts.manual});
          applyBrokerPositions(res.positions, "lastTrSync", res.cash, opts.collect); updatedB.push("Trade Republic");
          // Sin efectivo en la respuesta, el saldo de la cuenta de TR sigue el de antes: «al día» a secas mentía.
          if(res.cash==null && (st.accounts||[]).some(function(a){ return a&&a.ent==="trade_republic"; })) sinEfectivo.push("Trade Republic");
        },function(){ soft.push("Trade Republic"); trLogFailure("broker_manual_sync","sync_rejected"); }).catch(function(){ soft.push("Trade Republic"); trLogFailure("broker_manual_sync","client_error"); }); };
        if(!(r&&r.connected)){
          /* `connected=false` no es una prueba de caducidad: APK vieja, flag perdido o puente en
             frío. En automático no molestamos; si él pulsa Sincronizar validamos la cookie real
             con `sync()` y solo pedimos 2FA si TR responde `authExpired`. */
          if(!opts.manual || !hadPhone || !bridge.sync) return;
          return syncTr();
        }
        // `connected` es «se conectó alguna vez»: con la caducidad ya sabida, abrir Fuvy la borraba y TR volvía a
        // salir «al día» (24/12). Solo la quita una lectura que salga bien.
        if(!(typeof trAuthExpiredSaved==="function"&&trAuthExpiredSaved())) signalTrAlive({manual:opts.manual});
        if(!opts.manual || !bridge.sync) return;   // sync TR solo a demanda
        return syncTr();
      }).catch(function(){ if(opts.manual){ soft.push("Trade Republic"); trLogFailure("status_check","status_rejected"); } }));
    }
    // MyInvestor — Edge Function (funciona en web y en app). `soloTr`: la vuelta de conectar un banco.
    if(!opts.soloTr && cloud.enabled() && sessionRef.current && (opts.manual || Date.now()-(st.lastMiSync||0) >= BROKER_SYNC_THROTTLE)){
      jobs.push(cloud.myinvestorStatus().then(function(r){
        // Relogin silencioso (pieza 4, opt-in): a las 9 h del login o si ya caducó, antes de avisar.
        const rel=(typeof miSilentRelogin==="function"&&r&&(r.status==="expired"||r.status==="active"))?miSilentRelogin(r.status):null;
        return Promise.resolve(rel).then(function(x){ return x&&x.ok?Object.assign({},r,{status:"active"}):r; });
      }).then(function(r){
        /* #860 (07/12): `expired` en la BD no prueba que la sesión haya muerto. El keepalive la marca
           al ver RECHAZADO un refresco, pero el token de acceso puede seguir vivo: el sync lo usa
           antes de refrescar y vuelve a dejar el enlace `active`. Avisar con la BD a secas mandaba
           «MyInvestor está desconectado» y un minuto después Mis bancos lo enseñaba sincronizado.
           Igual que la ficha de MyInvestor (06), se prueba con un sync antes de avisar; solo un
           `authExpired` del sync (o un sync que no se puede hacer) deja el aviso. */
        if(otraCuenta()) return;
        const bdExpired=!!(r&&r.status==="expired");
        if(!bdExpired && !(r && r.status==="active")){ if(!r) signalMiStatus(false); return; }
        const cuenta=!bdExpired||opts.manual;   // en automático, lo ya caducado no suma al resumen (como antes)
        if(cuenta) tried++;
        const miDead=function(){ signalMiStatus(true); if(cuenta) expiredB.push("MyInvestor"); };
        return cloud.myinvestorSync(opts.manual===true).then(function(res){
          if(otraCuenta()) return;
          if(res&&res.authExpired){ miDead(); return; }
          if(bdExpired && !(res&&res.ok&&Array.isArray(res.positions))){ miDead(); return; }
          if(!res || !res.ok || !Array.isArray(res.positions)){ if(opts.manual) soft.push("MyInvestor"); return; }
          signalMiStatus(false);
          applyBrokerPositions(res.positions, "lastMiSync"); updatedB.push("MyInvestor");
        });
      }).catch(function(){ if(opts.manual) soft.push("MyInvestor"); }));
    }
    /* IBKR y Kraken por conexión (19/11): una lectura del estado y un job por bróker activo. Solo
       re-ancla lo que ya casa y marca lo vendido (`brkApiAuto`); lo nuevo queda PROPUESTO en su
       tarjeta. Sin la primera revisión hecha en la vista previa no se toca nada. */
    // `typeof`: los tests que montan runBrokerSync a solas no cargan el motor de 05.
    if(!opts.soloTr && !opts.soloMi && typeof BRK_API!=="undefined" && typeof brkLinks==="function" && cloud.enabled() && sessionRef.current && cloud.brokerLinks){
      const apiDue=BRK_API.filter(function(ent){
        const m=(st.brokerApi||{})[ent];
        return m && Array.isArray(m.known) && (opts.manual || Date.now()-(m.at||0) >= BRK_API_THROTTLE[ent]);
      });
      if(apiDue.length) jobs.push(brkLinks().then(function(rows){
        return Promise.all((rows||[]).filter(function(l){ return apiDue.indexOf(l.broker)>=0; }).map(function(l){
          const name=entOf(l.broker).label;
          if(l.status!=="active"){ if(opts.manual){ tried++; expiredB.push(name); } return; }
          tried++;
          return brkSync(l.broker, opts.manual===true).then(function(res){
            if(otraCuenta()) return;
            if(res&&res.authExpired){ expiredB.push(name); return; }
            const parsed=brkApiSnapshot(res);
            if(!parsed){ if(opts.manual) soft.push(name); return; }
            set(function(s){ const r=brkApiAuto(s, l.broker, parsed); return r?r.s:s; });
            updatedB.push(name);
          }).catch(function(){ if(opts.manual) soft.push(name); });
        }));
      }).catch(function(){}));
    }
    return Promise.all(jobs).catch(function(){}).then(function(){
      brokerSyncing.current=false;
      if(opts.manual){
        if(expiredB.length){
          expiredB.forEach(function(bank){ avisaSync(opts, bank==="Trade Republic"?t("v4_tr_inv_exp"):tf("v4_sync_broker_exp",{b:bank})); });
          // TR: deja Cartera delante para que el banner se vea (mismo patrón que OB).
          if(expiredB.indexOf("Trade Republic")>=0){
            const ci=tabOrderOf(stateRef.current).indexOf("cartera");
            if(ci>=0) setTab(ci);
          }
        }
        // Un fallo parcial no borra lo actualizado ni permite dar por al día al otro bróker.
        updatedB.forEach(function(bank){ avisaSync(opts, tf("v4_sync_broker_ok",{b:bank})); });
        sinEfectivo.forEach(function(bank){ avisaSync(opts, "⚠ "+tf("v4_sync_broker_sin_efectivo",{b:bank})); });
        soft.forEach(function(bank){ if(expiredB.indexOf(bank)<0) avisaSync(opts, "⚠ "+tf("bank_syncsoft",{bank:bank})); });
      }
      // Contrato compacto por presupuesto: b=ocupado, n=intentos; syncInv añade msgs=avisos.
      return {b:0,n:tried};
    });
  };
  /* La pantalla de Inversiones no debe sincronizar también los BANCOS. Su botón actualiza primero
     TR/MyInvestor y después las cotizaciones; sigue siendo a demanda para no caducar sesiones. */
  const syncInv=function(){
    const rows=[];
    return runBrokerSync({manual:true,collect:rows,inv:true}).then(function(r){
      r.msgs=rows; return r;
    });
  };

  // Detecta sesión al cargar y escucha cambios (incluida la vuelta del magic link).
  useEffect(()=>{
    if(!cloud.enabled()){ mcBootReady(); return; }   // sin nube no hay nada que esperar detrás del splash
    /* Offline conocido: el estado local ya está listo y no debe aparecer un Inicio vacío ni un
       instante. Con red se conserva el margen de 2500 ms para no pintar cifras que luego saltan. */
    try{ if(navigator.onLine===false) mcBootReady(); }catch(e){}
    // Al desmontar no deben quedar callbacks que cambien sesión o inicien otra lectura.
    var alive=true,resumePull=null,resumeTimer=null;
    // La renovación invalida el objeto viejo, pero conserva la intención y opciones del pull.
    // Diferir la nueva llamada evita entrar en Supabase dentro de su callback de autenticación.
    const renewPull=function(s){
      const read=cloudPullRef.current;
      if(resumePull&&(!s||resumePull.owner!==s.user.id)){clearTimeout(resumeTimer);resumePull=null;cloudPullRef.resume=null;}
      if(!read||read.session===s||!read.cancel)return;
      if(s&&read.owner===s.user.id){
        resumePull={owner:read.owner,opts:read.opts};cloudPullRef.resume=resumePull;clearTimeout(resumeTimer);
        resumeTimer=setTimeout(function(){
          const pending=resumePull;resumePull=null;
          if(!pending||cloudPullRef.resume!==pending)return;
          cloudPullRef.resume=null;
          const current=sessionRef.current;
          if(alive&&pending&&current&&current.user.id===pending.owner&&!cloudPullRef.current)syncFromCloud(current,pending.opts);
        },0);
      }
      read.cancel();
    };
    const boot=()=>{ if(alive) mcBootReady(); }, tmr=setTimeout(boot, 2500);
    cloud.session().then(s=>{
      clearTimeout(tmr);
      if(!alive) return;
      if(sessionRef.current!==s)renewPull(s);
      setSession(sessionRef.current=s); mcSesionVista(!!s);
      if(!s){if(cloudPullRef.current&&cloudPullRef.current.commit)cloudPullRef.current.commit(false);cloudReadRef.current=null;cloudUpdatedAtRef.current=null;cloudPullRef.current=null;}
      if(s){if(!resumePull&&!cloudPullRef.current)mcScheduleIdle(()=>{ if(sessionRef.current===s&&!cloudPullRef.current){ if(alive) syncFromCloud(s); } },2500,"arranque");}else boot();
    }, ()=>{ clearTimeout(tmr); boot(); });
    const off=cloud.onAuth((s,ev)=>{
      if(!alive) return;
      const prev=sessionRef.current;
      const login=s&&(!prev||prev.user.id!==s.user.id);
      // También TOKEN_REFRESHED cambia el objeto sin cambiar UID: fuera del updater se
      // cancela su espera de commit, que React puede descartar sin ejecutar sus efectos.
      if(prev!==s)renewPull(s);
      if(!s||login){if(cloudPullRef.current&&cloudPullRef.current.commit)cloudPullRef.current.commit(false);cloudReadRef.current=null;cloudUpdatedAtRef.current=null;cloudPullRef.current=null;}
      setSession(sessionRef.current=s); mcSesionVista(!!s);
      // Cerrar sesión rompe la asociación implícita del extracto local con el titular. El
      // próximo login no debe heredar sus apuntes, aunque no exista cartera en la nube.
      // Otra cuenta (o ninguna): ni gastos memorizados ni hora de lectura de la anterior.
      if(login&&prev||!s&&ev==="SIGNED_OUT") expenseRowMemoReset();
      if(login&&prev) set(estadoSinIngestToken);   // otra cuenta en el mismo móvil: sin el token de la anterior
      if(!s&&ev==="SIGNED_OUT"){
        // El evento ya trae sesión nula: la partición pertenece a la sesión saliente.
        const owner=prev&&prev.user&&prev.user.id;
        const du=prev&&prev.user?(cloud.datosUid?cloud.datosUid(prev):prev.user.id):null;
        /* La invitada guarda lo de la cartera de X con el dueño de los DATOS (du): absorciones confirmadas,
           su aviso y la cola. Con solo la identidad, al salir se quedaba todo eso de X en su móvil
           (p-dc-menores, 06/12/2026). Solo las claves de esta sesión y de este móvil: la nube no se toca. */
        const salientes=owner?(du&&du!==owner?[owner,du]:[owner]):[];
        salientes.forEach(function(o){
          const key=obConfirmedStorageKey(o);
          try{obConfirmedStorage().removeItem(key);}catch(e){}
          obConfirmedReadCache.delete(key);obConfirmedBlocked.delete(o);
          obAbsorbedClearNotice(o);
        });
        /* Los conflictos de Metas/Plan se guardan con el dueño de los DATOS: con solo la identidad, los
           de la invitada (de X) se quedaban en el móvil y sin bloquear. Se borra también lo que quedara
           a nombre propio de antes de unirse, y el bloqueo queda en du, el de lo vivo (p6-ack-du). */
        if(prev&&prev.user){
          if(du!==prev.user.id){goalSyncClear(mcStateKey(),prev.user.id);planSyncClear(mcStateKey(),prev.user.id);}
          goalSyncClear(mcStateKey(),du);planSyncClear(mcStateKey(),du);
        }
        // Y el token de ingest de esa cuenta no se queda en el estado del móvil (SEG-08, también sin puente).
        // De la cola de cada dueño quedan solo los identificadores: sin ACK, la intención sobrevive al cierre (FIN-11).
        set(p=>{salientes.forEach(function(o){obAbsorbedSignOut(o,p);});return estadoSinIngestToken(Object.assign({},p,{bankTx:[],_baseSalida:mcBaseSalida(p),_goalSync:null,_planSync:null,_stateSync:null,obAbsorbedPending:[],obAbsorbedConfirmed:[]}));},false);
      }
      // Vuelta del email de recuperación: abre el panel para poner contraseña nueva.
      if(ev==="PASSWORD_RECOVERY"){ setRecovery(true); setShowAuth(true); }
      // Contraseña ya puesta, aquí o en otra pestaña: la hoja sobra.
      if(ev==="USER_UPDATED"){ setRecovery(false); setShowAuth(false); }
      if(ev==="ENLACE_ROTO"){ setAuthStart("roto"); setShowAuth(true); }
      // login ya acredita otro titular si había sesión; dropTx no debe releer esos IDs.
      /* Abrir la app con la sesión ya puesta NO es un login: aquí llega igual (INITIAL_SESSION o
         TOKEN_REFRESHED se adelantan a getSession y `prev` es null), y como login la nube ganaba siempre:
         lo apuntado sin cobertura, o justo antes de cerrar, se perdía al reabrir (13/12/2026). Se
         reconoce por la base de esta misma cuenta, que cerrar sesión borra (`_stateSync:null`), no por
         el nombre del evento, que cambia con el token caducado.
         Volver a entrar con la cuenta que salió, o cambiar a una que ya estuvo aquí, recupera esa base con
         su estado (`mcApartarSiAjeno`): lo que no llegó a subir sigue siendo lo último suyo. */
      const vuelve=!!login&&mcApartarSiAjeno(stateRef,set,s.user.id,cloud.datosUid?cloud.datosUid(s):s.user.id);
      const local=stateRef.current,base=local&&local._stateSync;
      const reabre=(!prev||vuelve)&&ev!=="PASSWORD_RECOVERY"&&!!s&&!!base&&base.owner===s.user.id&&local._historyOwner===s.user.id&&(!cloud.datosUid||cloud.datosUid(s)===s.user.id);
      if(login) syncFromCloud(s, {freshLogin:!reabre,
        dropTx:!!prev&&!reabre});
    });
    return ()=>{ alive=false;clearTimeout(resumeTimer);resumePull=null;cloudPullRef.resume=null;
      // Un vuelo que termina tras desmontar no conserva autoridad para releer ni escribir.
      if(cloudPullRef.current&&cloudPullRef.current.cancel)cloudPullRef.current.cancel();
      else if(cloudPullRef.current&&cloudPullRef.current.commit)cloudPullRef.current.commit(false);
      cloudPullRef.current=null;cloudReadRef.current=null;cloudUpdatedAtRef.current=null;sessionRef.current=null;
      clearTimeout(tmr); off(); };
  },[]);

  // Empuja el estado a la nube (debounced) cuando cambie y haya sesión. Sin los gastos (ya en su tabla).
  // OJO con el nombre del timer: se llamaba `t` y TAPABA la función global de i18n `t()` — dentro
  // del callback `t("st_sync_conflict")` petaba («t is not a function»), el `.catch` se lo tragaba y
  // el conflicto de dos móviles NUNCA se resolvía (ni aviso ni re-sync). Bug encontrado 2026-07-24.
  const cloudEffectState=useRef(null);
  const cloudUploadState=useRef(state);
  // Un ACK privado no debe limpiar el debounce de una edición posterior que sigue pendiente.
  /* Y un render SIN cambio de estado tampoco es una edición (25/10, «bajas en Gastos, deslizas y
     el lagazo se queda»). `goalSyncMetadataOnly(Y,Y)` da false —mismo `_goalSync`—, así que el
     primer re-render de App tras un ACK (el `setHostTab` de cada desliz, la barra al scrollear)
     tomaba Y como estado nuevo: otro envío 1,2 s después, otro ACK con `_goalSync` nuevo, y las
     cuatro pestañas repintadas — Gastos con todas las filas que hubieras bajado. Un envío a la
     nube y un repintado entero por cada gesto, sin fin. */
  /* Tras mezclar una lectura SIEMPRE se repasa si hay algo que subir, aunque la mezcla deje lo mismo que había:
     lo apuntado sin red es justo eso, igual aquí y distinto en la nube (`goalSyncKeepEqual`, 23/12/2026). */
  const marcaNube=state[cloudMergeKey.current], mezclada=!!(marcaNube&&marcaNube.mezcla&&(cloudEffectState.current||{})[cloudMergeKey.current]!==marcaNube);
  if(cloudEffectState.current!==state && !goalSyncMetadataOnly(cloudEffectState.current,state,cloudMergeKey.current)) cloudUploadState.current=state;
  if(mezclada) cloudUploadState.current=state;
  cloudEffectState.current=state;
  const uploadState=cloudUploadState.current;
  /* AL ESCONDER SE SUBE YA (23/12/2026, #1106). Cambiar el límite y salir dentro de esos 1,2 s dejaba el límite
     nuevo solo en el widget: Android congela la página y la nube seguía con el viejo. `esconde` adelanta el
     envío pendiente (no añade otro). Lo que ya falló conserva su `hora`: esconder y volver no es red nueva, y
     diez idas y vueltas sin red llegaban a lanzar un intento por aviso. Solo `red` la adelanta. */
  const subidaRef=useRef(null);
  const subidaVuelo=useRef(null);           // la promesa del envío en curso, también de un estado anterior
  useEffect(function(){
    // `debe`: el último envío de ESTE estado falló. Otra edición u otra cuenta estrenan efecto y no lo heredan.
    let tmr=null,vivo=true,debe=false,fallos=0,rechazos=0,plazo=0,hora=0,vuelta=false;
    const para=function(){ clearTimeout(tmr); tmr=null; cloudPushPendingRef.current=false; };
    // Repetirla no cambia nada: un mismo gesto llega por Capacitor y por la página.
    const repite=function(){
      if(!vivo||!debe) return;
      para();
      // Escondida no se insiste: lo hace `vuelve`. `navigator.onLine` no se mira porque con VPN miente.
      if(document.visibilityState!=="visible"||mcSandboxTransition()) return;
      // Agotados los rechazos queda una prueba por cada vuelta a la app.
      if(rechazos>3&&!vuelta) return;
      tmr=setTimeout(function(){
        // Con una lectura en vuelo, primero lee: fusiona y puede que lo suba ella.
        if(cloudPullRef.current||subidaVuelo.current){ hora=Date.now()+1000; repite(); } else envia();
      },Math.max(0,Math.min(plazo,hora-Date.now())));   // el tope, por si atrasan el reloj del aparato
    };
    const envia=function(){
      para();
      if(obAbsorbedWriteBlocked.current||!sessionRef.current||sessionRef.current.user.id!==uid)return;
      const repetido=debe; debe=vuelta=false;
      const vuelo=pushAppState(uid,stateRef.current).then(function(r){
        fallos=rechazos=0;
        if(r && r.conflict){
          // Repetir algo que sí llegó (solo se perdió la respuesta) choca con uno mismo: no es otro móvil.
          if(!repetido) showToast(t("st_sync_conflict"));
          syncFromCloud(sessionRef.current);
        }
      }).catch(function(e){
        if(!vivo) return;
        debe=true; fallos++; if(subidaRechazada(e)) rechazos++;
        plazo=subidaEspera(fallos,rechazos); hora=Date.now()+plazo; repite();
      }).then(function(){ if(subidaVuelo.current===vuelo) subidaVuelo.current=null; });
      subidaVuelo.current=vuelo;
    };
    const queue=function(){
      para(); debe=false;
      if(!uid||mcSandboxTransition()) return;
      cloudPushPendingRef.current=true;
      tmr=setTimeout(envia,1200);
    };
    const esconde=function(){
      if(!vivo||mcSandboxTransition()) return;
      vuelta=true;
      if(!cloudPushPendingRef.current) return para();
      // Con una lectura en vuelo se queda el temporizador: subir ahora sería sin haber leído.
      if(cloudPullRef.current) return;
      // Con otro envío en curso, el CAS chocaría con uno mismo: se espera a su acuse.
      if(subidaVuelo.current) subidaVuelo.current.then(function(){ if(cloudPushPendingRef.current) esconde(); }); else envia();
    };
    // Al volver la red ya hay quien lee y fusiona; esto solo acorta la espera por si no se enteró del corte.
    const red=function(){ if(debe&&!rechazos){ fallos=0; hora=Math.min(hora,Date.now()+1000); repite(); } };
    const transition=function(){
      if(mcSandboxTransition()){
        para();
        // Cerrar los escritores no autoriza escribir la cartera real: sembrar pruebas
        // debe ser un no-op sobre ella. El pagehide existente vuelca SOLO su búfer pendiente
        // cuando se cierra de verdad el documento (incluida la entrada al modo vacío).
      }else queue();   // un acuse fallido cancela la transición, no el guardado normal
    };
    subidaRef.current={esconde:esconde,vuelve:repite,red:red};
    window.addEventListener("mc-sandbox-transition",transition);
    queue();
    return function(){ vivo=false; para(); window.removeEventListener("mc-sandbox-transition",transition); };
  },[uploadState,uid]);

  // Al volver, los gastos pueden haber cambiado en la nube aunque el pull anterior sea reciente.
  // Los bancos OB no se leen aquí (van con su tope, `bankAutoToca`); esta lectura no gasta su cupo PSD2.
  /* Red doble para APKs antiguas: el nativo nuevo ya limita estas consultas, pero la OTA debe
     proteger también el móvil que aún no haya instalado ese APK. La marca vive en localStorage
     para que matar/abrir la app no reinicie el cupo. Los botones manuales no pasan por aquí. */
  const allowBankNotifSync=function(){
    const now=Date.now(), day=Math.floor(now/86400000);
    try{
      /* Las lecturas desatendidas gastaban el cupo PSD2 y dejaban el histórico en 429. Solo se
         hacen si la persona lo activó de forma expresa; el valor antiguo implícito era ON. */
      if(!((stateRef.current.settings||{}).bankSyncOnNotif===true)) return false;
      const last=Number(localStorage.getItem("_bankNotifSyncAt")||0);
      const savedDay=Number(localStorage.getItem("_bankNotifSyncDay")||-1);
      const used=savedDay===day?Number(localStorage.getItem("_bankNotifSyncUsed")||0):0;
      if(now-last < 12*60*60*1000 || used>=1) return false;
      localStorage.setItem("_bankNotifSyncAt",String(now));
      localStorage.setItem("_bankNotifSyncDay",String(day));
      localStorage.setItem("_bankNotifSyncUsed",String(used+1));
      return true;
    }catch(e){ return false; }
  };
  useEffect(function(){
    if(!uid) return;
    const onVis=function(){
      if(document.visibilityState!=="visible") return;
      setCalendarDay(madridDay());
      // Un ingest puede escribir mientras la app está oculta incluso tras un pull reciente.
      // Releer antes de dejar que el widget reciba el snapshot local de reentrada (FIN-05).
      const read=cloudReadRef.current;
      if(!read||read.owner!==uid||!read.ready)syncFromCloud(sessionRef.current);
      else syncCloudExpenses().catch(function(){});
      // El banco NO se lee aquí: cada vuelta leyéndolo tumbó consentimientos por «uso robótico»
      // (2026-07-18). La lectura sola al entrar va en su propio efecto, con tope (16/11/2026).
      // APK: ping pendiente del listener de notis de banco (si la app estaba en frío).
      const nat=natPlugin();
      if(nat&&nat.consumeBankSyncPing){
        try{ nat.consumeBankSyncPing().then(function(r){
          if(r&&r.ping&&allowBankNotifSync()) mcScheduleIdle(function(){ runBankSync({}); });
        }).catch(function(){}); }catch(e){}
      }
    };
    document.addEventListener("visibilitychange", onVis);
    // Capacitor devuelve una promesa: liberar también el handle que llega después del cleanup.
    const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    let sub, off;
    if(A&&A.addListener){
      try{ sub=Promise.resolve(A.addListener("appStateChange", st=>!off&&st&&st.isActive&&onVis())); sub.catch(()=>{}); }catch(e){}
    }
    return ()=>{
      off=true;
      document.removeEventListener("visibilitychange", onVis);
      if(sub) sub.then(h=>h&&h.remove&&h.remove()).catch(()=>{});
    };
  },[uid]);
  // Aparte y por cuenta: colgarlos arriba volvería a suscribirse a Capacitor con cada cambio.
  useEffect(function(){
    if(!uid) return;
    const avisa=function(k){ if(subidaRef.current) subidaRef.current[k](); };
    const onVis=function(){ avisa(document.visibilityState==="visible"?"vuelve":"esconde"); };
    const onHide=function(){ avisa("esconde"); }, onRed=function(){ avisa("red"); };
    document.addEventListener("visibilitychange",onVis);
    window.addEventListener("pagehide",onHide); window.addEventListener("online",onRed);
    const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    let sub,quitado=false;
    if(A&&A.addListener){
      try{ sub=Promise.resolve(A.addListener("appStateChange",function(st){ if(!quitado&&st) avisa(st.isActive?"vuelve":"esconde"); })); sub.catch(function(){}); }catch(e){}
    }
    return function(){
      quitado=true; document.removeEventListener("visibilitychange",onVis);
      window.removeEventListener("pagehide",onHide); window.removeEventListener("online",onRed);
      if(sub) sub.then(function(h){ if(h&&h.remove) h.remove(); }).catch(function(){});
    };
  },[uid]);

  /* SONDEO DE app_state (03/12/2026): la misma cuenta en dos móviles. Antes B no veía lo que cambió A
     hasta reiniciar la app (al volver solo se releían los gastos). Ahora, con la app VISIBLE, cada
     `STATE_PEEK_MS` y al volver a primer plano se pregunta solo la revisión (`peekStateRevision`); si
     es otra que la última conocida (lectura o ACK propio), se hace el `syncFromCloud` de siempre, que
     ya fusiona a tres vías. Igual = nada: ni render ni escritura. La puerta (`estadoSondeoToca`) no
     mira con una lectura o una subida en curso: lo local sube primero y, si choca, el CAS relee.
     La bajada va con `sondeo:true` para no avisar si falla; las fichas abiertas guardan su borrador
     en su propio estado, así que una bajada no las cierra (e2e/dos-moviles-convergen.spec.mjs, e). */
  useEffect(function(){
    if(!uid) return;
    let tmr=null,off=false,fallos=0,mirando=false;
    let pronto=[],preguntados="";
    const visible=function(){ return document.visibilityState==="visible"; };
    const puerta=function(){
      const read=cloudReadRef.current,s=sessionRef.current,writes=cloudReadRef.pendingWrites;
      let offline=false; try{ offline=navigator.onLine===false; }catch(e){}
      return estadoSondeoToca({uid:uid,sesion:s&&s.user&&s.user.id,offline:offline,sandbox:mcSandbox()||mcSandboxTransition(),visible:visible(),
        leyendo:!!cloudPullRef.current,lecturaLista:!!(read&&read.owner===uid&&read.ready),subidaPendiente:cloudPushPendingRef.current,escribiendo:!!(writes&&writes[uid]),
        // Riesgo 6: con la subida bloqueada lo local no sube; bajar encima lo enterraría.
        subidaBloqueada:!!obAbsorbedWriteBlocked.current});
    };
    const programar=function(ms){ clearTimeout(tmr); tmr=null; if(off||!visible()) return; tmr=setTimeout(mirar,ms); };
    const espera=function(ms){ return pronto.length?pronto.shift():ms; };
    // Lo llama `syncCloudExpenses` en cada lectura. Cuelga de `stateRef`, como `pendingWrites` de `cloudReadRef`.
    stateRef.sinExplicar=function(cuales){
      if(cuales===preguntados) return;
      preguntados=cuales; pronto=cuales?STATE_PEEK_PRONTO.slice():[];
      if(cuales&&!mirando) programar(espera(STATE_PEEK_MS));
    };
    const mirar=function(){
      clearTimeout(tmr); tmr=null;
      if(off||mirando) return;
      // Con la puerta cerrada no se ha mirado: la mirada no se gasta, o con una lectura lenta en curso se irían las tres en balde.
      if(!puerta()) return programar(pronto.length?STATE_PEEK_PRONTO[2]:STATE_PEEK_MS);
      mirando=true;
      const conocida=cloudUpdatedAtRef.current;
      cloud.peekStateRevision().then(function(rev){
        fallos=0;
        // Mientras llegaba la respuesta pudo subir este móvil (su ACK mueve la revisión), empezar otra
        // lectura o cambiar la cuenta: entonces esta respuesta ya no dice nada.
        // La sesión renovada de la misma cuenta sí vale: `puerta` ya mira de quién es.
        if(off||cloudUpdatedAtRef.current!==conocida||!puerta()) return;
        if(estadoSondeoCambio(conocida,rev)) return syncFromCloud(sessionRef.current,{sondeo:true});
      },function(){ fallos++; }).catch(function(){}).then(function(){
        mirando=false;
        if(!off) programar(espera(estadoSondeoEspera(fallos)));
      });
    };
    const onVis=function(){ if(visible()) mirar(); else { clearTimeout(tmr); tmr=null; } };
    document.addEventListener("visibilitychange", onVis);
    const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    let sub;
    if(A&&A.addListener){
      try{ sub=Promise.resolve(A.addListener("appStateChange", function(st){ if(!off&&st&&st.isActive) mirar(); })); sub.catch(function(){}); }catch(e){}
    }
    programar(STATE_PEEK_MS);
    return function(){
      off=true; clearTimeout(tmr); tmr=null; stateRef.sinExplicar=null;
      document.removeEventListener("visibilitychange", onVis);
      if(sub) sub.then(function(h){ if(h&&h.remove) h.remove(); }).catch(function(){});
    };
  },[uid]);

  // APK alpha22: noti de Caixa/Sabadell/… → evento nativo bankNotif → sync OB (sin parsear importe).
  useEffect(function(){
    if(!uid) return;
    const nat=natPlugin();
    if(!nat||!nat.addListener) return undefined;
    let sub, off;
    const onPing=function(){
      if(off) return;
      if(!(stateRef.current||{}).hasBankLink) return;
      if(!allowBankNotifSync()) return;
      mcScheduleIdle(function(){ runBankSync({}); });
    };
    try{
      sub=Promise.resolve(nat.addListener("bankNotif", onPing)); sub.catch(function(){});
    }catch(e){}
    return ()=>{
      off=true;
      // La sesión puede retirarse antes de que el puente entregue el handle.
      if(sub) sub.then(h=>h&&h.remove&&h.remove()).catch(()=>{});
    };
  },[uid]);

  // PUNTO 5 · Noti → ficha del gasto. Al tocar la notificación de un gasto, la parte nativa deja un
  // "goto" (token) que aquí consumimos: saltamos a la pestaña Gastos y abrimos la ficha del gasto.
  // Token: "exp|<importe>|<comercio>" (o "gastos" a secas). En frío se lee al arrancar; en caliente,
  // al volver a primer plano (visibilitychange). Solo hace algo en la app nativa (natPlugin+consumeGoto).
  /* Al volver de autorizar un banco: quita YA el cartel de los que la nube marca activos, sin esperar
     al sync de todos (ver `issuesTrasReconectar`). Si falla la consulta, no pasa nada: el sync de
     detrás lo arregla como antes. La respuesta puede esperar a que él pare (`mcEnCalma`): si mientras
     entró otra cuenta, esos bancos no son los suyos y su aviso se queda (Chatin, 25/12/2026). */
  const limpiaCartelReconectado=function(){
    const quien=function(){ return ((sessionRef.current||{}).user||{}).id; }, u=quien(), o=stateRef.current._historyOwner;
    Promise.resolve().then(function(){ return cloud.bankLinks(); }).then(function(db){
      set(function(s){
        if(quien()!==u||(o&&s._historyOwner!==o)) return s;
        const nx=issuesTrasReconectar(s.bankIssues, db);
        return nx===s.bankIssues ? s : Object.assign({}, s, { bankIssues:nx });
      });
    }).catch(function(){});
  };
  /* LA VUELTA DEL BANCO, igual para la APK (`bank|…`) y la web (`?bank=…`).
     Solo cuenta si este móvil salió a conectar hace poco (`bankVueltaAdmite`, SEG-16): un `ok`
     que abra otra web o app no pinta nada ni gasta una lectura del banco. */
  /* El saldo de TR lo manda el puente nativo, no la lectura del banco. Al volver de renovar TR solo
     se leía el banco: el permiso nuevo traía el atraso de movimientos y el saldo pintado se desviaba
     hasta pulsar «Sincronizar», que sí relee el puente (beta 4.26.277, 2/12/2026). */
  const leeTrasConectar=function(){
    return Promise.resolve(runBankSync({manual:true})).then(function(){
      if(!saldoLoMandaPuenteNativo(stateRef.current,"trade_republic")||typeof trBridge!=="function"||!trBridge()) return;
      return runBrokerSync({manual:true,soloTr:true});
    });
  };
  const falloBanco=function(m,e){ bankAvisaFallo(stateRef.current, showToast, m, e); };
  const bancoConectado=function(nombre){
    bankRenuevaLlego(nombre);
    showToast("✓ "+t("bank_connected"));
    set(function(s){ return s.hasBankLink?s:Object.assign({},s,{hasBankLink:true}); });
    vueltaDelBanco();
    // Sin sesión todavía (arranque en frío): la lectura sale del efecto de `uid`, más abajo.
    if(sessionRef.current){ limpiaCartelReconectado(); leeTrasConectar(); }
    else bankJustConnected.current=true;
  };
  /* En una carga en frío la sesión aún no está en `sessionRef`: se espera a que `getSession` conteste
     antes de comparar la marca con la cuenta (H1). Sin sesión, una marca con titular no vale. */
  const conTitular=function(fn){
    const s=sessionRef.current;
    if(s){ fn(s.user.id); return; }
    Promise.resolve().then(function(){ return cloud.session(); }).then(function(x){ fn((x&&x.user&&x.user.id)||""); },function(){ fn(""); });
  };
  const vueltaBancoOk=function(){
    conTitular(function(u){ if(bankVueltaAdmite("ok", u, Date.now())) bancoConectado(); });
  };
  /* SEG-02: el banco vuelve con un token de un solo uso y el enlace sigue sin activar hasta que
     esta app lo canjea con su sesión. Un token que no salió de aquí no se manda al servidor. Un
     corte de red se reintenta una vez; si no, el enlace queda a medias y hay que reconectar. */
  const vueltaBancoConfirma=function(raw){
    const tok=bankConfirmToken(raw);
    if(!tok){ showToast("⚠ "+t("bank_err_state")); return; }
    if(!bankConfirmEmpieza(tok)) return;   // la misma vuelta, repetida: ni aviso ni servidor
    conTitular(function(u){
    if(!bankVueltaAdmite("confirm", u, Date.now())){
      bankConfirmAcaba(tok,false);
      falloBanco("⚠ "+t("bank_err_state")); return;
    }
    const canjea=function(){ return cloud.bankConfirm(tok).then(function(d){ if(!d) throw new Error("error"); return d; }); };
    canjea().then(null,function(e){
      if(!bankCanjeFalloDeRed(e)) throw e;
      return new Promise(function(res){ setTimeout(res,2500); }).then(canjea);
    }).then(function(d){
      bankConfirmAcaba(tok,true);
      bankVueltaCierra();
      bancoConectado(d.aspsp_name);
    },function(e){
      bankConfirmAcaba(tok,false);
      falloBanco("⚠ "+t("bank_error"),e);
      try{ cloud.logEvent("error","bankConfirm: "+String((e&&e.message)||e).slice(0,120)); }catch(_){}
    });
    });
  };
  const handleGoto=function(g){
    if(!g||typeof g!=="string") return;
    if(g.indexOf("bank|")===0){
      const parts=g.split("|"), resto=parts.slice(2).join("|");
      if(parts[1]==="ok") vueltaBancoOk();
      // La APK solo sabe pasar `ok` o un `msg`: el token de confirmar viaja como `confirm:<token>`.
      else if(resto.indexOf("confirm:")===0) vueltaBancoConfirma(resto.slice(8));
      else {
        // SEC-01: códigos cortos del Edge; el texto crudo de la URL NO se pinta (4.23.0).
        falloBanco(bankCallbackErrorToast(parts.slice(2).join("|")));
      }
      return;
    }
    // APK ANTES que el genérico update|: "update|apk".indexOf("update|")===0 y nunca
    // llegaba al instalador (feedback 2026-07-17 — padre/pareja tocaban la noti y no pasaba).
    if(g.indexOf("update|")===0&&typeof mcOtaApagado==="function"&&mcOtaApagado()) return;
    if(g==="update|apk"){
      const nat=natPlugin();
      const run=function(apk){
        // Igual que en el pill: una noti que al tocarla no hace nada ni dice nada es indistinguible
        // de una noti rota (2026-07-26).
        if(!nat){ showToast(t("apk_why_noapp")); return; }
        if(!nat.installApk){ showToast(t("apk_why_oldapk")); return; }
        if(!apk||!apk.url){ showToast(window._mcApkWhy||t("st_up_ok")); return; }
        showToast(t("apk_downloading"));
        nat.installApk(mcApkArgs(apk)).then(function(r){
          if(r&&r.needsPermission) showToast(t("apk_perm"));
        }).catch(function(e){ showToast(errTxt(e)); });
      };
      if(window._mcApkUpdate&&window._mcApkUpdate.url){
        run(window._mcApkUpdate);
        return;
      }
      // Frío: la noti abre la app antes de que el chequeo de apk.json acabe.
      if(window._mcCheckApkUpdate){
        window._mcCheckApkUpdate({manual:true, showToast:showToast}).catch(function(){});
      }
      return;
    }
    if(g==="update|ota"||g.indexOf("update|")===0){
      if(window.__mcApplyOta){ window.__mcApplyOta(); return; }
      if(window.__mcApplyUpdate){ window.__mcApplyUpdate(); return; }
      return;
    }
    // Noti «banco caído» / «TR desconectado» (2026-07-26): SOLO Cartera, con el banner a la vista.
    // Antes abría además Mis bancos (y a veces lanzaba la autorización), y con dos bancos caídos
    // se disparaban dos OAuth: la segunda volvía con invalid_request aunque el banco dijera OK.
    // El padre sigue viendo el aviso delante; el toque que reconecta es el del banner, no la noti.
    if(g==="banks" || g.indexOf("banks|")===0 || g==="tr" || g.indexOf("tr|")===0){
      const ci=tabOrderOf(stateRef.current).indexOf("cartera");
      if(ci>=0) setTab(ci);
      return;
    }
    // Aviso de recibo o cuota (f860b): Plan con ese recibo, o Deudas con esa cuota.
    if(g.indexOf("recibo|")===0){
      const id=g.slice(7), pi=tabOrderOf(stateRef.current).indexOf("plan");
      if(id.indexOf("debt_")===0) setPlanGoto({id:"deudas",ts:Date.now(),debtId:id.slice(5)});
      else {
        // La notificación de iOS trae el id de la ficha. Plan usa el de la fila de planChargesMonth.
        const cap=typeof window!=="undefined"&&window.Capacitor;
        const ios=cap&&cap.getPlatform&&cap.getPlatform()==="ios";
        setPlanGoto({id:"recibos",ts:Date.now(),reciboId:ios&&id?"fixed_"+id:id||null});
      }
      if(pi>=0) setTab(pi);
      return;
    }
    if(g==="gastos" || g.indexOf("exp|")===0){
      const gi=tabOrderOf(stateRef.current).indexOf("gastos");
      gastosVeMovs();
      if(gi>=0) setTab(gi);
      if(g.indexOf("exp|")===0){
        const parts=g.split("|");
        const amount=Math.abs(parseFloat(String(parts[1]||"").replace(',','.'))||0);
        const merchant=parts.slice(2).join("|").trim();   // el comercio podría llevar "|"
        syncCloudExpenses().catch(function(){});   // el gasto de la noti puede no haber bajado aún
        setGotoExp({amount:amount, merchant:merchant, ts:Date.now()});
      }
    }
  };
  useEffect(function(){
    const nat=natPlugin();
    if(!nat || !nat.consumeGoto) return;
    const pull=function(){ try{ nat.consumeGoto().then(function(r){ if(r&&r.goto) handleGoto(r.goto); }).catch(function(){}); }catch(e){} };
    // En iOS Safari puede entregar la URL DESPUÉS de visible. Suscribir antes de leer
    // cubre también un toque en un aviso con la página ya en primer plano.
    let ready;
    const cap=typeof window!=="undefined"&&window.Capacitor;
    if(cap&&cap.getPlatform&&cap.getPlatform()==="ios"&&nat.addListener){
      try{ ready=Promise.resolve(nat.addListener("gotoReady",pull)); ready.catch(function(){}); }catch(e){}
    }
    pull();
    const onGoto=function(){ if(document.visibilityState==="visible") pull(); };
    document.addEventListener("visibilitychange", onGoto);
    return function(){
      document.removeEventListener("visibilitychange", onGoto);
      if(ready) ready.then(h=>h&&h.remove&&h.remove()).catch(function(){});
    };
  },[]);

  // Copia de seguridad diaria del estado completo en la nube (1×/día, tras asentarse el arranque).
  useEffect(function(){
    if(!uid) return;
    const today=new Date().toISOString().slice(0,10);
    if(state.lastBackup===today) return;
    const tm=setTimeout(function(){
      const read=cloudReadRef.current;
      if(!read||read.owner!==uid||!read.ready||!read.valid||cloudPullRef.current&&cloudPullRef.current.merging)return;
      if(!sessionRef.current||sessionRef.current.user.id!==uid)return;
      cloud.backupState(uid, stateRef.current)
        .then(function(){ if(cloudReadRef.current!==read||!sessionRef.current||sessionRef.current.user.id!==uid)return;set(function(s){ return Object.assign({},s,{lastBackup:today}); },false); })
        .catch(function(){});   // tabla 0002 sin aplicar u offline → se reintenta otro día
    }, 4000);
    return function(){ clearTimeout(tm); };
  },[uid,state.lastBackup,state[cloudMergeKey.current]]);

  /* Activar el canal beta desde una URL: ?canal=beta (y ?canal=estable para volver).
     Sirve para arrancar el canal en un móvil cuya app todavía no tiene el interruptor de Ajustes.

     ⚠ EL CANAL SOLO SIRVE EN LA APP ANDROID. Las actualizaciones por canal viajan por el OTA de
     Capgo (`_mcCheckOtaUpdates`), que lo primero que hace es salirse si no existe
     `Capacitor.Plugins.CapacitorUpdater` — o sea, SIEMPRE en la web. En el navegador la versión la
     manda el Service Worker, que sirve lo que haya en GitHub Pages, o sea `main`, o sea
     producción. Por eso aquí se avisa en vez de callar: poner el canal en la web y quedarte
     esperando una beta que no puede llegar es justo la confusión que hubo el 2026-07-24.

     Sin riesgo de que te la cuelen por un enlace: la URL de la beta está fija en el código y
     apunta a la release de este mismo repo, así que lo peor que puede pasar es que recibas tu
     propia beta — y se ve en el pie de Ajustes y se desactiva en un toque. */
  useEffect(function(){
    let p=null; try{ p=new URLSearchParams(location.search); }catch(e){}
    const c=p && p.get("canal");
    if(!c || typeof mcSetChannel!=="function") return;
    try{ history.replaceState(null, "", location.pathname + location.hash); }catch(e){}
    if(typeof mcOtaApagado==="function"&&mcOtaApagado()) return;
    const nativo=(typeof _mcNative!=="undefined") && _mcNative;
    if(c==="beta"){
      mcSetChannel("beta");
      showToast(nativo ? "🚧 Canal beta activado en este dispositivo"
                       : "🚧 Canal beta guardado · OJO: en el navegador NO llega la beta (solo en la app Android)");
    }
    else if(c==="estable"||c==="stable"){ mcSetChannel("stable"); showToast("📦 Canal estable"); }
    // Igual que el interruptor de Ajustes: el canal nuevo se instala en el acto, suba o baje.
    if(window._mcApplyChannelBundle) window._mcApplyChannelBundle({showToast:showToast});
  },[]);

  // CAPA 2 — vuelta del banco (?bank=ok, ?bank=confirm&t=… o ?bank=error). Avisa y limpia la URL.
  useEffect(function(){
    if(!cloud.enabled()) return;
    let params=null; try{ params=new URLSearchParams(location.search); }catch(e){}
    const bankParam=params && params.get("bank");
    if(!bankParam) return;
    try{ history.replaceState(null, "", location.pathname + location.hash); }catch(e){}   // que no se repita al recargar
    if(bankParam==="ok") vueltaBancoOk();
    else if(bankParam==="confirm") vueltaBancoConfirma(params.get("t"));
    else if(bankParam==="error"){
      // SEC-01: mismos códigos que el puente nativo; NUNCA pintar `msg` crudo (4.23.0).
      falloBanco(bankCallbackErrorToast(params.get("msg")||""));
    }
  },[]);

  // CAPA 2 — al abrir, el banco YA NO se sincroniza solo (2026-07-18): el sync desatendido en
  // cada apertura hacía que Caixa/Sabadell marcaran el consentimiento como uso robótico y lo
  // caducaran una y otra vez. Solo queda el sync justo tras autorizar un banco (vuelta del
  // ?bank=ok): lo acaba de pedir la persona. El viejo bootstrap por `bankTx===undefined` también
  // era una consulta al abrir y consumía el cupo sin tocar ningún botón.
  useEffect(function(){
    if(!uid) return;
    if(bankJustConnected.current){ bankJustConnected.current=false; limpiaCartelReconectado(); leeTrasConectar(); return; }
  },[uid, state.hasBankLink]);

  // Y lo mismo para los brókers que SÍ sincronizan solos (TR nativo + MyInvestor): al abrir,
  // Brokers: sync suave al abrir (solo si ya conectados). Nunca crea posiciones nuevas.
  // TR/MI: authExpired/softFail/waf se callan — no piden OTP/captcha (feedback 2026-07-17).
  const brokerBootOwner=useRef(null);
  useEffect(function(){
    if(!uid){brokerBootOwner.current=null;return;}
    const read=cloudReadRef.current;
    if(brokerBootOwner.current===uid||!read||read.owner!==uid||!read.ready||!read.valid)return;
    let off=false;
    // La respuesta del bróker no puede convertir una copia anterior al GET en la más nueva.
    (pullOkRef.current||Promise.resolve(false)).then(function(ok){
      if(!ok||off)return;
      mcScheduleIdle(function(){
        if(off||brokerBootOwner.current===uid||!sessionRef.current||sessionRef.current.user.id!==uid||cloudReadRef.current!==read||!read.ready||!read.valid)return;
        brokerBootOwner.current=uid;runBrokerSync();
        if(typeof brokerSesionWatch==="function") brokerSesionWatch();   // piezas 3-4: registro TR y relogin MI con la app abierta
      });
    });
    return function(){off=true;};
  },[uid,state[cloudMergeKey.current]]);

  /* Cuotas de deuda a «Deudas» (4.21.0): sea cual sea la vía por la que entró el cargo (sync del
     banco, noti de TR, pull de otro móvil) o si él acaba de crear la deuda. La pasada devuelve
     null cuando no hay nada nuevo, así que marcar no vuelve a disparar el efecto en bucle. */
  useEffect(function(){
    const r=marcarCuotasDeDeuda(stateRef.current);
    if(!r) return;
    set(function(prev){ const r2=marcarCuotasDeDeuda(prev); return r2 ? r2.state : prev; },false);
    if(cloud.enabled()) r.marcadas.forEach(function(e){
      cloud.setExpenseDeuda(e).catch(function(err){ cloud.logEvent("error","setExpenseDeuda: "+keyOfExpense(e), _errCloudMsg(err)); });
    });
  // La marca de la lectura: la pasada se repite con cada bajada aunque traiga lo mismo (`goalSyncKeepEqual`).
  },[state.expenses, state.debts, state.cuotaNo, state.cuotaAlias, state.cuotaMano, state[cloudMergeKey.current]]);

  /* El cargo enlazado a su recibo gana la marca SIN esperar a leer el banco (#796, 05/12/2026). En la
     281 la pasada solo corría al enlazar y con la respuesta del sync del banco; el «Lloguer» de la
     pareja se enlazó el 1/12 con una versión anterior y su banco no se volvía a leer (último sync el
     3/12): la prueba de pago estaba, la fila seguía sin marca y el ciclo de Inicio la contaba (200 %).
     Igual que las cuotas: corre con cualquier cambio de gastos o recibos (arranque, pull, otro móvil)
     y no vuelve a disparar en bucle porque una fila marcada ya no se marca otra vez. */
  useEffect(function(){
    const hoy=madridYmdParts(Date.now()), y=hoy.y, m=hoy.m, d=hoy.d;
    const r=marcarCargosEnlazados(stateRef.current, y, m, d);
    if(!r.subir.length) return;
    set(function(prev){ return marcarCargosEnlazados(prev, y, m, d).state; },false);
    if(cloud.enabled()) r.subir.forEach(function(e){ cloud.setExpenseRecibo(e).catch(function(){}); });
  },[state.expenses, state.fixed, state.reciboNo,state[cloudMergeKey.current]]);

  /* Round up / Saveback que avisa TR → a su posición, una sola vez (16/11/2026, `aplicarRecompensasTR`).
     Llegan por cualquier vía que traiga gastos (pull, otro móvil) y la pasada devuelve el mismo estado
     si no hay nada nuevo. Cambia la cartera, así que NUNCA sobre una foto vieja: primero se baja el
     estado de la nube y solo si ese pull termina bien se aplica, encima de lo bajado (revisión 236,
     P1-A). Es el patrón de `reservaMensualAlVolver`: el estado gana entero por `_savedAt`, y escribir
     sobre una copia atrasada la haría «más nueva» y pisaría lo editado desde otro móvil (el +18,09 del
     15/9). Un vuelo a la vez; si el pull falla, se reintenta con el siguiente cambio. */
  const recompensasVuelo=useRef(false);
  useEffect(function(){
    if(recompensasVuelo.current) return;
    if(aplicarRecompensasTR(stateRef.current, Date.now())===stateRef.current) return;
    const aplica=function(){ set(function(prev){ return aplicarRecompensasTR(prev, Date.now()); }); };
    if(!cloud.enabled()){ aplica(); return; }
    if(!sessionRef.current) return;
    recompensasVuelo.current=true;
    const fin=function(){ recompensasVuelo.current=false; };
    syncFromCloud(sessionRef.current);
    (pullOkRef.current||Promise.resolve(false)).then(function(ok){ fin(); if(ok) aplica(); },fin);
  // Sin la marca de la lectura, un aviso que esperaba a la sesión se quedaba sin sumar si la nube traía lo mismo.
  },[state.expenses, state.accounts, state.investments, state.deleted, state.trRecompensas,state[cloudMergeKey.current]]);

  const [showAuth,setShowAuth]=useState(false);
  const [recovery,setRecovery]=useState(false);
  const [drawerOpen,setDrawerOpen]=useState(false);
  /* Tus recibos abierto (Plan › Recibos › Todos): la barra de abajo se le pinta encima, colgada de
     <body> (ver `mc-bills-open` en 14-v4-screens.js), y entra siempre a la vista (N8, 10/11/2026). */
  const [billsOpen,setBillsOpen]=useState(false);
  useEffect(function(){
    var on=function(ev){
      var v=!!ev.detail;
      if(v) revealNav();
      setBillsOpen(v);
    };
    window.addEventListener("mc-bills-open", on);
    return function(){ window.removeEventListener("mc-bills-open", on); };
  },[]);
  // v4: Ajustes es push a pantalla completa (SPEC §9). drawerMounted = primera apertura.
  const [drawerMounted,setDrawerMounted]=useState(false);
  const [apuntarOpen,setApuntarOpen]=useState(false);
  // Perfil pull-down (Inicio): panel hermano al shell, como Ajustes (feedback 2026-07-17).
  const [profileOpen,setProfileOpen]=useState(false);
  const [profileMounted,setProfileMounted]=useState(false);
  const profileRef=useRef(null);
  const pDY=useRef(0), pT=useRef(0);
  useEffect(function(){ if(drawerOpen) setDrawerMounted(true); },[drawerOpen]);
  useEffect(function(){ if(profileOpen) setProfileMounted(true); },[profileOpen]);
  useBackClose(drawerOpen, function(){ setDrawerOpen(false); });
  /* 15/9: al CERRAR Ajustes (gesto, atrás, ‹, botnav…) se olvida la marca de reapertura del
     panel beta. Si no, cada muerte de WebView reabre Ajustes en bucle. No corre en el montaje
     inicial (drawerOpen ya es false): solo tras haber estado abierto. */
  const drawerWasOpen=useRef(false);
  useEffect(function(){
    if(drawerOpen){ drawerWasOpen.current=true; return; }
    if(!drawerWasOpen.current) return;
    drawerWasOpen.current=false;
    if(typeof betaOlvidarVuelta==="function") betaOlvidarVuelta();
  },[drawerOpen]);
  useBackClose(profileOpen, function(){ setProfileOpen(false); });
  useEffect(function(){
    try{ window.__mcEmail=(session&&session.user&&session.user.email)||""; }catch(e){}
  },[session]);
  // APK Android: el gesto/botón "atrás". En navegador lo maneja la History API (useBackClose); en la
  // app nativa Capacitor NO enruta el gesto por el historial de la WebView (cierra la Activity y SALE),
  // así que lo capturamos con @capacitor/app: cerramos el overlay de arriba (_mcBackStack) o vamos al
  // Resumen; solo salimos si no hay nada que cerrar y ya estás en el Resumen.
  // (tabRef, sincronizado con la pestaña activa, se declara arriba junto a `tab`.)
  useEffect(function(){
    const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    if(!A||!A.addListener) return undefined;
    const h=A.addListener("backButton", function(){
      if(_mcBackCloseNative()) return;
      if(tabRef.current>0){ setTab(0); return; }
      try{ A.exitApp(); }catch(e){}
    });
    return function(){ try{ Promise.resolve(h).then(function(x){ x&&x.remove&&x.remove(); }); }catch(e){} };
  },[]);
  /* En un ordenador, Escape es el «atrás» del móvil: cierra la capa de arriba. Solo unas pocas hojas lo
     atendían; Ajustes, el perfil, Apuntar o la ficha de un gasto no (23/12/2026). En `window` llega
     después de esas hojas, que ya cortan o marcan la tecla, y aquí no se cierra otra más. */
  useEffect(function(){
    const tecla=function(e){
      if(e.key!=="Escape"||e.defaultPrevented||e.repeat||e.isComposing) return;
      if(!document.documentElement.classList.contains("mc-pc")) return;
      if(_mcBackCloseNative()) e.preventDefault();
    };
    window.addEventListener("keydown",tecla);
    return function(){ window.removeEventListener("keydown",tecla); };
  },[]);
  const [locked,setLocked]=useState(function(){ return bio.enabled(); });
  // Con el candado puesto o en pleno alta no hay ninguna cifra que pueda cambiar debajo, así que
  // el splash sobra: se retira ya en vez de robarle al usuario el segundo de espera de la nube.
  // La bienvenida va en su propio fichero: la pantalla de carga espera a tenerlo, para no enseñar un hueco entre las dos.
  useEffect(function(){
    if(locked) mcBootReady();
    else if(state.onboarded===false) trozoCarga("tutoriales.js","BienvenidaArdilla").then(mcBootReady,mcBootReady);
  },[locked, state.onboarded]);
  // Premonta Settings/Perfil en idle: la 1ª vez que arrastras salía el panel negro vacío
  // (contenido solo al soltar — feedback 2026-07-18). El shell cerrado no se ve.
  useEffect(function(){
    if(state.onboarded===false||locked) return undefined;
    var cancelled=false;
    mcScheduleIdle(function(){
      if(cancelled) return;
      setDrawerMounted(true);
      setProfileMounted(true);
    }, 1400);
    return function(){ cancelled=true; };
  },[state.onboarded, locked]);

  // Estado de conexión: la app es offline-first (todo en localStorage); esto solo informa y, al
  // reconectar, sube los cambios hechos sin red. Sin conexión NO se rompe ni se pierde nada.
  const [online,setOnline]=useState(true);   // el aviso de «sin conexión» solo sale si una prueba REAL de red falla (redViva)
  const wasOnline=useRef(online);
  // Actualizaciones (SW web + OTA + APK): TODO el estado vive en useUpdates (10-app-components).
  // Antes eran tres efectos sueltos aquí — el «spaghetti» del feedback 2026-07-18.
  const upd=useUpdates();
  // («Personalizar widgets del Resumen» y su evento mc-dash-edit se retiraron el 2026-07-18:
  //  apuntaban al Dashboard v3, que ya no existe en la nav v4.)
  useEffect(function(){
    const h=function(){ setDrawerOpen(true); };
    window.addEventListener("mc-open-settings",h);
    return function(){ window.removeEventListener("mc-open-settings",h); };
  },[]);
  /* VOLVER AL PANEL DE PRUEBAS DONDE LO DEJÓ (2026-09-10 → 15/9).
     Probar un punto de la beta obliga a SALIR de la app —pagar, mirar el widget, abrir otra app— y
     Android le mata la WebView mientras tanto. Sin esto, cada vuelta aterriza en Inicio y hay que
     rehacer Ajustes → Revisar la beta → bajar hasta donde iba; con cinco puntos por tanda son
     cinco veces. `betaDebeReabrirse()` solo dice que sí si salió estando dentro, hace menos de
     2 h, y aún no se usó esa marca (una sola reapertura automática). Cerrar a propósito borra.
     El evento va en un `setTimeout(0)` a posta: `setDrawerOpen(true)` todavía no ha montado
     Ajustes en este tick, y quien escucha `mc-open-beta-review` vive dentro. */
  useEffect(function(){
    if(typeof mcOtaApagado==="function"&&mcOtaApagado()) return;
    if(typeof betaDebeReabrirse!=="function" || !betaDebeReabrirse()) return;
    if(typeof betaMarcarReabierto==="function") betaMarcarReabierto();
    setDrawerOpen(true);
    const id=setTimeout(function(){ window.dispatchEvent(new CustomEvent("mc-open-beta-review")); },0);
    return function(){ clearTimeout(id); };
  },[]);
  /* CONEXIONES SE ABRE SUELTA, sin Ajustes debajo (R2, 18/11). Antes cada puerta —el banner de
     Cartera, el vacío de Gastos, la ayuda— abría Ajustes y encima «Mis bancos», y al cerrar se
     caía en Ajustes aunque vinieras de Cartera. Ahora se apunta el ORIGEN (Ajustes si está abierto
     o lo pide su fila; si no, la pestaña de delante) y al cerrar se vuelve justo ahí.
     `focus` lo manda el sync/la noti: ese banco se resalta y se centra (petición 2026-07-24). */
  const [banks,setBanks]=useState(null);   // null | {origen, focus, accion}
  useEffect(function(){
    const h=function(e){
      const d=(e&&e.detail)||{};
      setBanks(function(b){ return Object.assign({origen:d.origin||(drawerOpen?"settings":tabOrderOf(stateRef.current)[tabRef.current])},b,{focus:d.focus||"",vez:Date.now()}); });
    };
    window.addEventListener("mc-open-banks",h);
    return function(){ window.removeEventListener("mc-open-banks",h); };
  },[drawerOpen]);
  /* Al cerrar con algo hecho dentro (conectar o renovar), la pantalla de origen resalta la fila de
     ese banco y avisa; el resalte se apaga solo en 1,8 s. Un atrás sin cambios vuelve callado. */
  const cierraBancos=function(ac){
    const b=banks; setBanks(null);
    try{ window.dispatchEvent(new CustomEvent("mc-tr-status")); }catch(e){}   // Ajustes y Cartera releen TR
    if(!ac||!b) return;
    const ent=ac.ent||entFromAspsp(ac.n)||"";
    /* Si la lectura del banco tras renovar falló, gana su aviso: «✓ renovado» encima lo tapaba y
       quedaba solo el éxito (filtro de diseño R2, 19/11). Y la fila de Ajustes relee el estado,
       que si no seguía diciendo «pide renovar» justo después del aviso. */
    showToast((ac.n&&avisoSync.current) || "✓ "+tf(ac.k==="r"?"cx_renewed":"cx_connected",{bank:ent?entOf(ent).label:ac.n}));
    try{ window.dispatchEvent(new CustomEvent("mc-bank-links-changed")); }catch(e){}
    let el=null;
    if(b.origen==="settings") el=drawerRef.current&&drawerRef.current.querySelector("[data-bank-grp] > .set-row");
    else {
      // Las filas de «Tus cuentas» de ese banco: las manuales por id y las del banco por su clave.
      const s=stateRef.current, sel=[], pg=trackRef.current&&trackRef.current.children[tabOrderOf(s).indexOf(b.origen)];
      (s.accounts||[]).concat(s.obAccounts||[]).forEach(function(a){ if(a.ent===ent) sel.push(a.key?'[data-ob-key="'+a.key+'"]':'[data-account-id="'+a.id+'"]'); });
      if(pg&&sel.length) el=pg.querySelector(sel.join(","));
    }
    if(!el) return;
    try{ el.scrollIntoView({block:"center",behavior:mcReduced()?"auto":"smooth"}); }catch(e){}
    el.classList.add("cx-vuelta");
    setTimeout(function(){ el.classList.remove("cx-vuelta"); },1800);
  };
  // Vuelta de autorizar un banco (`bank|ok` en la APK, `?bank=ok` en la web): de nuevo a
  // Conexiones con ese banco delante, y con el origen que tenía antes de salir de la app.
  const vueltaDelBanco=function(){
    let p=null;
    try{ p=JSON.parse(sessionStorage.getItem("mc_bk_vuelta")); sessionStorage.removeItem("mc_bk_vuelta"); }catch(e){}
    if(!p) return;
    if(p.o==="settings"){ setDrawerMounted(true); setDrawerOpen(true); }
    else { const i=tabOrderOf(stateRef.current).indexOf(p.o); if(i>=0) setTab(i); }
    setBanks({origen:p.o, focus:p.n, accion:{n:p.n, k:p.k}});
  };
  // La misma hoja que el + desde dentro de una pantalla (el vacío de Gastos, diseño 235 DIS-18).
  // Por evento y no por prop: la lista de Gastos es un `React.memo` y una función nueva en cada
  // render lo dejaría de adorno.
  useEffect(function(){
    const h=function(){ setApuntarOpen(true); };
    window.addEventListener("mc-open-apuntar",h);
    return function(){ window.removeEventListener("mc-open-apuntar",h); };
  },[]);
  /* RESYNC AUTOMÁTICO AL CAMBIAR EL ROL DE UN BANCO (2026-08-01, su rechazo de la tanda
     `bancos`: «cambiar el banco de gasto diario... sigue sin salir en gastos es absurdo»).
     `pickRole` (07-tab-patri-fijos.js) escribe el rol nuevo en `state.accounts`/`settings` al
     instante — y `expenseBankEnts` YA lo ve (se recalcula fresco cada vez, no hay caché) — pero
     eso solo decide qué banco CUENTA la próxima vez que se sincroniza. El banco nuevo puede
     llevar DÍAS sin sincronizar porque antes no era «suyo»: sus compras de esta semana existen
     en Enable Banking pero no en `state.expenses` hasta que algo pida `cloud.bankSync()`, y
     cambiar un rol no lo pedía. El usuario ve el cambio hecho en Patrimonio y espera ver sus
     compras en Gastos — no un tercer paso de «ahora sincroniza a mano». */
  useEffect(function(){
    // `runBankSync` lee `sessionRef`/`bankSyncing` (refs, siempre al día) y no cierra sobre
    // estado obsoleto, así que referenciarla aquí con deps vacías es seguro.
    const h=function(){ runBankSync(); };
    window.addEventListener("mc-bank-role-changed",h);
    return function(){ window.removeEventListener("mc-bank-role-changed",h); };
  },[]);
  // Hogar y gastos compartidos: sacado de Ajustes (2026-07-18: «es una funcionalidad de la app,
  // no un ajuste»). Se abre desde Cartera (dinero compartido) por evento, como Mis bancos.
  const [sharedOpen,setSharedOpen]=useState(false);   // SharedPanel gestiona su propio useBackClose
  useEffect(function(){
    // Sin la librería de la nube (un corte la dejó sin guardar) el panel no se pinta: la fila no hacía nada, ni avisaba.
    const h=function(){ if(cloud.enabled()) setSharedOpen(true); else showToast(t("err_offline")); };
    window.addEventListener("mc-open-shared",h);
    return function(){ window.removeEventListener("mc-open-shared",h); };
  },[]);
  // Banner «Reconectar {banco}» de Cartera: el ÚNICO toque que lanza la autorización.
  // Candado compartido (bankConnectOnce): dos toques seguidos no gastan el permiso dos veces.
  const reconnectBank=function(aspsp){
    if(!cloud.enabled()||!sessionRef.current){ mcPideEntrar(showToast); return; }
    bancoSale(aspsp,function(){
    showToast(bancoAbriendoTxt(aspsp));
    bankConnectOnce(aspsp,"ES",sessionRef.current.user.id).then(function(d){ location.href=d.url; })
      .catch(function(e){
        if(e&&e.code==="busy"){ showToast("⚠ "+t("bank_error_busy")); return; }
        if(e&&e.code==="cartera"){ showToast(bankOtraCarteraTxt(e)); return; }
        if(bankRateLimited(e)){ showToast("⚠ "+t("bank_rate_limit")); return; }
        falloBanco("⚠ "+t("bank_error"),e);
      });
    });
  };
  // El botón del aviso de Trade Republic: directo a la entrada que falta, sin buscarla en Ajustes.
  const conectaTr=function(cual){
    setToast(null);
    if(cual==="inv"){ window.dispatchEvent(new CustomEvent("mc-open-banks",{detail:{focus:"trade_republic"}})); return; }
    const is=(stateRef.current.bankIssues||[]).find(function(i){ return i&&entFromAspsp(i.aspsp)==="trade_republic"; });
    reconnectBank(is?is.aspsp:"Trade Republic");
  };
  useEffect(function(){
    // navigator.onLine / el evento offline MIENTEN con VPN (Tailscale) en la WebView de Android:
    // solo cuentan como «posible corte»; el aviso sale si redViva() falla y se reintenta espaciado.
    let vivo=true, tok=0, timer=null, intento=0;
    const para=function(){ if(timer){ clearTimeout(timer); timer=null; } };
    const comprueba=function(){
      para(); const mio=++tok;
      redViva().then(function(ok){
        if(!vivo||mio!==tok) return;
        setOnline(!!ok);
        if(ok){ intento=0; return; }
        timer=setTimeout(comprueba,Math.min(30000,4000*Math.pow(2,intento++)));
      });
    };
    const on=function(){ tok++; para(); intento=0; setOnline(true); };
    const off=function(){ intento=0; comprueba(); };
    window.addEventListener("online",on); window.addEventListener("offline",off);
    try{ if(navigator.onLine===false) comprueba(); }catch(e){}
    return function(){ vivo=false; para(); window.removeEventListener("online",on); window.removeEventListener("offline",off); };
  },[]);
  useEffect(function(){
    if(online && !wasOnline.current && uid){ retryObAbsorbedCloud().then(function(){
      if(obAbsorbedWriteBlocked.current||!sessionRef.current||sessionRef.current.user.id!==uid)return;
      return syncFromCloud(sessionRef.current);
    }).catch(function(){}); }   // reconectó → lee antes de enviar lo de offline
    wasOnline.current=online;
  },[online,uid]);
  useEffect(function(){ if(online&&uid) mcAvisosReintenta(); },[online,uid]);

  // Cajón de Ajustes tipo Revolut: panel full-bleed desde la izquierda; el app se emborrona debajo.
  // El SHELL del panel vive siempre montado (si no, el swipe de borde no tiene ref que mover —
  // feedback 2026-07-17). SettingsPanel (pesado) sí se monta lazy la 1ª vez.
  const drawerRef=useRef(null), appShellRef=useRef(null), gestureMode=useRef(null);
  const dW=function(){ return window.innerWidth||360; };
  /* RECORRIDO DEL CAJÓN EN PANTALLA ANCHA (iPad, 3/12/2026). Por encima de 520 px el cajón es la
     columna centrada y aparca a `-(50vw + 50%)` (shell.html): de abierto a cerrado viaja
     (pantalla + su ancho)/2, no su ancho. Arrastrarlo en `%` de su ancho medido con `innerWidth`
     lo hacía saltar 145 px (280 tumbado) al reclamar el gesto y luego ir más lento que el dedo.
     Aquí se pinta en px sobre ese recorrido. Devuelve 0 en el móvil: allí sigue el `%` de siempre,
     que ya iba 1:1, para no cambiar ni un valor. Se lee UNA vez por gesto (offsetWidth fuerza
     layout; ver el porqué de `trackW`). */
  const drawerRecorrido=function(){
    const w=dW();
    if(w<=520) return 0;
    // Tableta a lo ancho: el cajón sale del borde izquierdo y viaja solo su ancho.
    if(mcEsAncho()) return (drawerRef.current&&drawerRef.current.offsetWidth)||520;
    return (w+((drawerRef.current&&drawerRef.current.offsetWidth)||520))/2;
  };
  const drawerRec=useRef(0), ajVeloRef=useRef(null);
  /* El cajón no sale de la columna en pantalla ancha (08/12/2026): sin esto, en el iPad Ajustes
     cruzaba el margen izquierdo mientras entraba y salía, con Inicio todavía quieto en la columna.
     Durante el arrastre el `clip-path` acompaña al `transform` escrito a mano (lo que asoma por la
     izquierda de la columna es justo lo que se ha desplazado); en reposo y al soltar lo lleva
     `.aj-cajon` en shell.html con la misma curva. `drawerRec` vale 0 en el móvil: ahí no se toca.
     A lo ancho no hay margen que tapar y recortar repinta el panel entero en cada movimiento del
     dedo (22/12/2026): ahí solo va el velo. */
  const cajonRecorte=function(px){
    const el=drawerRef.current; if(!el||!drawerRec.current) return;
    el.style.clipPath=px==null||mcEsAncho()?"":"inset(0 -40px 0 "+px+"px)";
    // El velo de tableta va con el dedo: es un color liso en su capa, solo cambia la opacidad.
    const velo=ajVeloRef.current;
    if(velo){
      velo.style.transition=px==null?"":"none";
      velo.style.visibility=px==null?"":"visible";
      velo.style.opacity=px==null?"":String(1-px/drawerRec.current);
    }
  };
  /* AJUSTES SE ASIENTA CON EL MUELLE DEL CARRUSEL (26/12/2026, fuera de iOS). Al soltar arrancaba la curva fija del
     CSS: un fotograma parado y un acelerón hasta el doble, fuera como fuera el dedo. Solo tras un gesto: abrir por
     botón, «‹» y Atrás siguen con su curva. `cajonPx`: dónde va el panel con el dedo. */
  const cajonRaf=useRef(0), cajonHacia=useRef(null), cajonPx=useRef(null), cajonPintado=useRef(null);
  const cajonAnim=useRef(null);
  const pintaCajon=function(px,pct){
    const el=drawerRef.current;
    if(el) el.style.transform="translate3d("+(pct==null?px+"px":pct+"%")+",0,0)";
    cajonRecorte(-px);
  };
  const cortarCajon=function(){
    const el=drawerRef.current, anim=cajonAnim.current;
    if(!cajonRaf.current&&!anim) return;
    if(anim){
      // Si pulsa Atrás en plena entrada, conservar la posición visible al
      // quitar la animación. La transición de salida empieza justo ahí.
      if(el&&anim.playState!=="finished") el.style.transform=getComputedStyle(el).transform;
      anim.cancel(); cajonAnim.current=null;
      if(el) void el.offsetWidth;
    }
    cancelAnimationFrame(cajonRaf.current); cajonRaf.current=0;
    if(el) el.style.transition="";
  };
  // Tanto al entrar como al salir se pinta y se anota una sola posición del
  // cajón por muestra. En el móvil el panel se coloca en % por el zoom.
  const sigueCajon=function(dist,cierra){
    const rec=drawerRec.current, ancho=rec||dW();
    const fraccion=Math.min(1,Math.max(0,dist/ancho));
    const fuera=cierra?fraccion:1-fraccion, px=-fuera*ancho;
    const pct=cierra?-100*fraccion:-100+100*fraccion;
    pintaCajon(px,rec?null:pct);
    cajonPx.current=px;
    if(cajonRaf.current) return;
    cajonPintado.current=null; cajonHacia.current=null;   // con el dedo puesto no va a ningún sitio
    const mira=function(now){
      cajonPintado.current=anotaPintado(cajonPintado.current,now,cajonPx.current);
      cajonRaf.current=requestAnimationFrame(mira);
    };
    cajonRaf.current=requestAnimationFrame(mira);
  };
  const asentarCajon=function(abre){
    const el=drawerRef.current, p=cajonPintado.current;
    cortarCajon();
    if(!el) return;
    el.classList.remove("dragging");
    const w=dW(), movil=nativo&&!drawerRec.current&&!!el.animate;
    if((!p&&!movil)||mcIsIOS()||mcReduced()){
      el.style.transform="";
      cajonRecorte(null);
      return;
    }
    const toX=abre?0:-(drawerRec.current||w);
    const x=p?p.x:cajonPx.current, v=p&&p.v!=null?p.v:velDedo(soltadoEn.current);
    const t=movil?performance.now():p.t;
    const paso=muelleDesde({x,t,v},toX,movil);
    cajonHacia.current=abre;
    if(movil){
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
      cajonAnim.current=anim;
      // Al acabar ya se puede devolver la transición al CSS. El evento finish
      // se puede entregar después del siguiente contacto. Cancelar es normal.
      anim.finished.then(function(){ if(cajonAnim.current===anim) cortarCajon(); },function(){});
      return;
    }
    // El zoom de la letra cambia la relación entre el recorrido del dedo
    // y los píxeles del panel. En pantalla ancha ya se midió en los del panel.
    const escala=drawerRec.current?1:(parseFloat(getComputedStyle(el).width)||w)/w;
    // La sombra sigue con su fundido; mover y recortar los lleva el muelle.
    el.style.transition="box-shadow .42s ease";
    pintaCajon(x*escala);
    let llego=false;
    const anda=function(now){
      if(!llego){
        const d=paso(now);
        pintaCajon((toX+d)*escala); llego=!d;
        cajonRaf.current=requestAnimationFrame(anda); return;
      }
      /* Ya pintado en su sitio exacto: ahora mandan las clases. Soltarlo a falta de un punto le daba al velo de tableta
         otro fundido entero. La transición vuelve un fotograma después, o animaría el cambio de px a clase. */
      el.style.transform="";
      cajonRecorte(null);
      cajonRaf.current=requestAnimationFrame(cortarCajon);
    };
    cajonRaf.current=requestAnimationFrame(anda);
  };
  // El velo solo cambia al decidir abrir o cerrar. Mientras arrastra,
  // el fondo de la página conserva la misma composición.
  const veloAjustes=function(abre){
    if(appShellRef.current) appShellRef.current.classList.toggle("settings-dim",!!abre);
  };
  /* Tutoriales se abre desde Ajustes y vuelve ahí: se queda puesto debajo para verse al apartarla con el dedo. */
  const ajustesPuestos=drawerOpen||tutOpen===true;
  useEffect(function(){
    document.documentElement.classList.toggle("settings-open", !!drawerOpen);
    if(!dragging.current && gestureMode.current!=="drawer"){
      veloAjustes(drawerOpen);
      // Si ya va hacia ahí desde el dedo, se le deja llegar; con «‹» o Atrás a medias, se corta y manda la curva.
      if((cajonRaf.current||cajonAnim.current) && cajonHacia.current===drawerOpen) return;
      if(drawerRef.current){
        cortarCajon();
        drawerRef.current.classList.toggle("open", ajustesPuestos);
        drawerRef.current.style.transform="";
        cajonRecorte(null);
      }
    }
    return function(){ document.documentElement.classList.remove("settings-open"); };
  },[drawerOpen]);
  const dimLayerRef=useRef(null);
  const veloPerfil=function(abre){
    const visible=!!abre;
    if(appShellRef.current) appShellRef.current.classList.toggle("profile-dim",visible);
    const dim=dimLayerRef.current||document.querySelector(".profile-dim-layer");
    if(dim){
      // Opacidad fija al abrir/cerrar — NUNCA interpolar frame a frame (re-pintaba el fondo).
      dim.style.opacity=visible?"1":"0";
      dim.classList.toggle("on",visible);
      // En Android móvil Perfil cubre toda la pantalla. Aplicar el filtro
      // al soltar cambiaba bruscamente el fondo mientras el panel aún era
      // pequeño. Mantener el mismo velo del arrastre y el fundido.
      dim.classList.toggle("blurred",visible&&(!nativo||window.innerWidth>520));
    }
    try{
      const av=document.querySelector(".v4-avatar");
      if(av) av.classList.toggle("pulling",visible);
    }catch(e){}
  };
  const freezeShell=function(on, kind){
    if(!appShellRef.current) return;
    if(on){
      /* ⚠ `gesture-freeze` NO se pone al deslizar entre pestañas, y esto valía 28 ms por gesto.
         Lo único que hace esa clase es `pointer-events:none` sobre el shell… y `pointer-events`
         es una propiedad HEREDADA, así que tocarla en la raíz invalida el estilo del árbol
         ENTERO. Trazado con la CPU x6 en el escenario del rechazo: un solo `UpdateLayoutTree` de
         28,6 ms, el trozo más gordo de la tarea que rompía el frame. Tiene sentido en el perfil y
         en el cajón (se superponen y no quieres que un dedo toque lo de debajo), pero deslizando
         entre pestañas no protege de nada: un arrastre de más de 10 px ya no genera click. */
      appShellRef.current.classList.add("dragging");
      if(kind!=="tab") appShellRef.current.classList.add(bloqueoPanel);
      if(kind==="profile") appShellRef.current.classList.add("profile-gesturing");
      // Bloquea el scroll de la página activa: si pelea con el gesto → lag.
      // · perfil (2026-07-18): pull-down vs scroll de Inicio.
      // · tab (2026-07-26): tras scrollear Deudas/Metas, el momentum vertical seguía vivo
      //   mientras el track se desplazaba en horizontal — rechazo 4.12.0.17.
      if((kind==="profile" || kind==="tab") && trackRef.current&&!nativo){
        const pageEl=trackRef.current.children[tabRef.current];
        if(pageEl){
          /* ⚠ `overflow:hidden` SOBRE UNA PÁGINA SCROLLEADA NO ES GRATIS, y era el «al entrar en
             Deudas, moverte, y luego deslizar va con muchísimo lag» (rechazos .17 → .23). El
             navegador colapsa el rango de scroll: tira el scrollTop a 0 y repinta la página
             entera, y al soltar se restaura y vuelve a repintar. Trazado con la CPU x6 en el
             escenario exacto: **321 `Paint`, 113 `UpdateLayoutTree` y 95 `Layerize` en un solo
             gesto** — no una tarea larga que salte a la vista, sino 126 ms en trocitos. Por eso
             SOLO pasaba si te habías movido dentro: sin scroll no hay nada que colapsar.

             Congelar hacía falta de verdad (el momentum vertical peleaba con el translateX del
             track), pero solo cuando hay momentum VIVO. Si scrolleaste, paraste y luego deslizas
             —que es el caso normal— no hay nada contra lo que pelear. Así que el candado caro se
             pone solo si hubo scroll en los últimos 200 ms.

             ⚠ AQUÍ VIVÍA `pageEl.style.touchAction="none"`, Y NO SERVÍA PARA NADA — salvo para
             dejar la app muerta. El navegador decide qué puede hacer con un gesto **en el
             `touchstart`**, mirando el `touch-action` de ese momento; cambiarlo con el dedo ya
             puesto no afecta al gesto en curso (así lo dice la especificación y así se comporta
             Chromium). O sea que como freno del momentum era decorativo. Lo que sí hacía era
             quedarse puesto: si el gesto no acababa en `touchend` —y no acaba casi nunca, ver
             `onCancel`—, la página se quedaba con `touch-action:none` y **el dedo dejaba de mover
             la lista** hasta el siguiente gesto que terminara bien. Medido en su móvil por CDP el
             2026-07-27: gesto cortado → dos deslizadas reales sin mover un píxel (scroll 473 →
             473 → 473) → un gesto limpio → vuelve a ir (473 → 820). Eso es el «tirón». */
          /* Abajo del todo NUNCA overflow:hidden: es el candado que deja la ola en nada aunque el
             eje ya sea vertical en el siguiente tirón (medido 5/8 + hot-patch). El translateX del
             track con momentum se aguanta con preventDefault del eje x; el candado caro solo
             aporta cuando hay scroll de verdad a mitad de lista. */
          // Primero el reloj, que es gratis: medir la página aquí obliga a recolocarla a mitad del gesto, y sin scroll
          // reciente la medida no decide nada (24/12: hasta 8 ms por deslizada con la CPU a la mitad).
          const maxY=Date.now()-lastScrollAt.current<200?pageEl.scrollHeight-pageEl.clientHeight:null;
          if(maxY!==null && !(maxY>0 && maxY-(pageEl.scrollTop||0)<=2)){
            pageEl.dataset.mcLockY=String(pageEl.scrollTop||0);
            pageEl.style.overflow="hidden";
          }
        }
      }
    } else {
      appShellRef.current.classList.remove(bloqueoPanel,"dragging","profile-gesturing");
      if(trackRef.current){
        /* Se sueltan TODAS las páginas, no solo la activa. Si el gesto cambió de pestaña,
           `tabRef` ya apunta a la nueva y la que se congeló se quedaba con el candado puesto
           para siempre. Son cuatro elementos: barato y no deja rincones. */
        const pgs=trackRef.current.children;
        for(let i=0;i<pgs.length;i++){
          const pageEl=pgs[i]; if(!pageEl||!pageEl.style) continue;
          if(pageEl.style.overflow) pageEl.style.overflow="";
          if(pageEl.style.touchAction) pageEl.style.touchAction="";   // limpia el de versiones viejas
          const y=parseFloat(pageEl.dataset.mcLockY);
          if(!isNaN(y)) try{ pageEl.scrollTop=y; }catch(e){}
          delete pageEl.dataset.mcLockY;
        }
      }
    }
  };
  // Ancla la animación del perfil al avatar REAL (vídeo Revolut 2026-07-17): transform-origin en
  // su centro y escala inicial = diámetro del avatar / ancho del panel. Se mide en cada apertura
  // (safe-area, fuente o rotación cambian el rect). offsetWidth/offsetLeft y NO getBoundingClientRect:
  // el panel puede estar ya escalado y el rect vendría transformado.
  const profSetOrigin=function(){
    const el=profileRef.current; if(!el) return;
    try{
      const av=document.querySelector(".v4-avatar"); if(!av) return;
      const a=av.getBoundingClientRect();
      const w=el.offsetWidth||window.innerWidth||360;
      const L=el.offsetLeft||0;   // panel fixed centrado (max-width 520): su borde izquierdo real
      el.style.setProperty("--pp-ox",Math.round(a.left+a.width/2-L)+"px");
      el.style.setProperty("--pp-oy",Math.round(a.top+a.height/2-(el.offsetTop||0))+"px");   // en tableta es una tarjeta: no empieza arriba
      el.style.setProperty("--pp-s0",String(Math.max(0.06,a.width/Math.max(1,w))));
    }catch(e){}
  };
  const profS0=function(){
    const el=profileRef.current;
    const v=el?parseFloat(el.style.getPropertyValue("--pp-s0")):NaN;
    return isNaN(v)?0.12:v;
  };
  /* CERRAR = ABRIR AL REVÉS (petición 2026-07-25: «es hacer exactamente lo mismo que cuando se
     abre pero al cerrarse»). Eso vale para la CURVA —lo que se siente mientras el dedo va— y por
     eso hay una sola: antes abrir dividía por 0,55 y elevaba a 0,85, y cerrar por 0,48 y a 0,88.

     ⚠ EL UMBRAL NO PUEDE SER EL MISMO, y unificarlo fue el error de la 4.11.0: cerrar pasó de
     pedir ~0,062 de la pantalla (52 px) a pedir 0,11 (94 px), **casi el doble**, y él lo cazó a la
     primera al probar la beta: «al mantener el dedo y deslizar, a la mínima vuelve a la posición
     inicial con la pantalla del perfil abierta» (veredicto de beta, 2026-07-26). El tirón de
     siempre dejó de llegar, así que el panel rebotaba a abierto una y otra vez.

     Los dos gestos no compiten contra lo mismo: ABRIR sale de Inicio, donde pelea con el scroll de
     la página y con el deslizamiento entre pestañas, así que tiene que ser deliberado; CERRAR pasa
     DENTRO del panel, donde lo único que compite es su propio scroll y eso ya se resuelve antes
     (`scrollTop`). Mismo tacto, distinto peaje — y quien venga detrás que no los vuelva a igualar. */
  const PROF_DIV=0.52, PROF_POW=0.86;
  const PROF_TH_OPEN=0.11, PROF_TH_CLOSE=0.062;
  const profResist=function(ddy){
    const h=window.innerHeight||700;
    return Math.pow(Math.min(1,Math.max(0,ddy/(h*PROF_DIV))),PROF_POW);
  };
  // Cuánto habría que haber tirado para ver el panel COMO SE VE: quien lo coge a medio camino lo lleva desde ahí.
  const profTirado=function(abre){
    const el=profileRef.current; if(!el) return 0;
    const s0=profS0(), r=(new DOMMatrixReadOnly(getComputedStyle(el).transform).a-s0)/(1-s0);
    return (window.innerHeight||700)*PROF_DIV*Math.pow(Math.min(1,Math.max(0,abre?r:1-r)),1/PROF_POW);
  };
  // ¿Ese tirón basta para cambiar de estado? Mismo criterio de velocidad, umbral por sentido.
  const profPasa=function(dist, dt, th){
    const h=window.innerHeight||700;
    return dist>h*th || ((dist/Math.max(1,dt))>0.35 && dist>28);
  };
  /* NO ACEPTAR UN GESTO NUEVO MIENTRAS EL PANEL SE ESTÁ YENDO (misma petición: «si alguien le da
     por mantener el dedo mientras se va con la animación, que no se vuelva loco»).
     La transición dura 0,48 s. Si en ese rato empieza otro gesto, lo primero que hace es poner
     `.dragging` —que es `transition:none`—, así que la animación en vuelo se corta en seco y el
     panel PEGA UN SALTO desde donde iba hasta donde diga el dedo. Con el velo y el avatar a
     medio camino, eso es exactamente «volverse loco».
     Afinado 2026-07-26 (rechazo «stopper»): el candado SE QUEDA, pero (1) se pone YA en el
     cierre real, no en el useEffect de después —si no, hay una ventana en la que un segundo
     dedo corta la animación—, (2) cerrar durante la apertura SÍ se deja (el usuario quiere
     salir; lo que se bloquea es abrir desde Inicio a mitad de transición), y (3) transitionend
     limpia el timeout y solo vale si es de la generación actual. */
  const profBusy=useRef(false), profBusyT=useRef(null), profBusyGen=useRef(0);
  const profClearBusy=function(){
    profBusy.current=false;
    if(profileRef.current) profileRef.current.style.removeProperty("--pp-c");   // la curva era de ese tirón
    if(profBusyT.current){ clearTimeout(profBusyT.current); profBusyT.current=null; }
  };
  const profMarkBusy=function(){
    const gen=++profBusyGen.current;
    profBusy.current=true;
    if(profBusyT.current) clearTimeout(profBusyT.current);
    // 500 ms = 480 de la CSS + margen pequeño. Antes 560 y se notaba «sordo» al cerrar rápido.
    profBusyT.current=setTimeout(function(){ if(profBusyGen.current===gen) profClearBusy(); }, 500);
  };
  useEffect(function(){
    const el=profileRef.current; if(!el) return undefined;
    const fin=function(e){
      if(e.target!==el || e.propertyName!=="transform") return;
      // Solo la generación en curso: un transitionend viejo no desbloquea una animación nueva.
      profClearBusy();
    };
    el.addEventListener("transitionend", fin);
    return function(){ el.removeEventListener("transitionend", fin); };
  },[]);
  useEffect(function(){
    document.documentElement.classList.toggle("profile-open", !!profileOpen);
    if(!dragging.current && gestureMode.current!=="profile"){
      // Apertura por tap / cierre programático (✕, Ajustes, atrás). El cierre por gesto ya
      // puso el candado en profileEnd; aquí cubrimos el resto.
      if(!profBusy.current) profMarkBusy();
      if(profileOpen) profSetOrigin();   // re-ancla al avatar ANTES de animar (apertura por tap)
      veloPerfil(profileOpen);
      if(profileRef.current){
        profileRef.current.classList.toggle("open", !!profileOpen);
        profileRef.current.style.transform="";
        profileRef.current.style.opacity="";
        profileRef.current.style.borderRadius="";
      }
    }
    return function(){ document.documentElement.classList.remove("profile-open"); };
  },[profileOpen]);
  const dOrigen=useRef(0), dSX=useRef(0), dSY=useRef(0), dAx=useRef(null), dDrag=useRef(false), dDX=useRef(0), dT=useRef(0);
  const drawerStart=function(e){ const t=e.touches[0]; recorrido.current=[[e.timeStamp,t.clientX,t.clientY]]; drawerRec.current=drawerRecorrido(); dSX.current=t.clientX; dSY.current=t.clientY; dAx.current=null; dDrag.current=true; dDX.current=0; dT.current=Date.now(); };
  const drawerMove=function(e){
    if(!dDrag.current) return;
    const t=e.touches[0], ddx=t.clientX-dSX.current, ddy=t.clientY-dSY.current;
    recorrido.current.push([e.timeStamp,t.clientX,t.clientY]); if(recorrido.current.length>40) recorrido.current.shift();
    if(dAx.current===null){
      if(Math.abs(ddx)<8 && Math.abs(ddy)<8) return;
      dAx.current=Math.abs(ddx)>Math.abs(ddy)?"x":"y";
      if(dAx.current==="x"&&drawerRef.current){
        // Al coger el cajón en plena entrada partir de su posición visible.
        // La decisión de cerrar solo tiene en cuenta lo que hizo este dedo.
        dOrigen.current=nativo&&!drawerRec.current?Math.min(0,drawerRef.current.getBoundingClientRect().left):0;
        cortarCajon(); drawerRef.current.classList.add("dragging"); freezeShell(true,"drawer");
      }
    }
    if(dAx.current!=="x") return;
    dDX.current=Math.min(0,ddx);
    sigueCajon(-ddx-dOrigen.current,true);
  };
  const drawerEnd=function(e){
    if(!dDrag.current) return; dDrag.current=false;
    soltadoEn.current=e.timeStamp;
    freezeShell(false);
    const dist=-dDX.current, dt=Math.max(1,Date.now()-dT.current);
    const cierra=dist/(drawerRec.current||dW())>.35 || dist>24&&dist/dt>.35;
    if(dAx.current==="x") asentarCajon(!cierra);
    setDrawerOpen(!cierra);
    veloAjustes(!cierra);
    dAx.current=null;
  };
  // 15/9: cerrar Ajustes con el panel beta abierto también olvida la marca
  // (si no, Ajustes se reabre en bucle tras cada muerte de WebView).
  const cierraAjustes=function(){
    if(typeof betaOlvidarVuelta==="function") betaOlvidarVuelta();
    setDrawerOpen(false);
  };
  // El navegador se lleva el gesto (ver `onCancel`): Ajustes se queda como estaba, sin decidir.
  const restauraCajon=function(){
    cortarCajon();
    const el=drawerRef.current;
    if(el){ el.classList.remove("dragging"); el.style.transform=""; }
    cajonRecorte(null);
  };
  const drawerCancel=function(){
    if(!dDrag.current) return; dDrag.current=false; dAx.current=null; dDX.current=0;
    restauraCajon();
    freezeShell(false);
  };
  // Cerrar perfil tirando ABAJO (arriba→abajo): misma escala al avatar en reversa.
  // Abrir ya es pull-down desde Inicio; cerrar «tira hacia atrás» el mismo gesto (feedback 2026-07-17).
  const pSX=useRef(0), pSY=useRef(0), pAx=useRef(null), pDrag=useRef(false);
  // La muestra anterior del dedo, y desde dónde cuenta lo que se pinta.
  const pPrevia=useRef(0), pAncla=useRef(0);
  const pMu=useRef([]);   // las últimas escalas pedidas y cuándo: a qué velocidad iba el dedo al soltar
  /* RENDIMIENTO DEL GESTO DE CERRAR (feedback 2026-07-25: «la animación se vuelve loquísima y
     ralentiza la app»). Dos causas, las dos de libro, y la comparación con el drawer de Ajustes
     —que va fino— las canta:
       · El drawer escribe SOLO `transform: translate3d(...)`, que el compositor resuelve sin
         repintar. El perfil escribía además `borderRadius` EN CADA touchmove, y border-radius
         obliga a REPINTAR el panel entero: en un móvil de 120 Hz, hasta 120 repintados por
         segundo de una pantalla completa. La lección ya estaba escrita tres líneas más arriba
         para el velo («opacidad fija, nunca interpolar por frame») pero al radio no se le aplicó.
       · `touchmove` dispara más veces que frames pinta la pantalla, así que se hacían varias
         escrituras de estilo por frame; todas menos la última se tiran a la basura, pero cada
         una fuerza su recálculo.
     Arreglo: el radio se pone UNA vez al enganchar el gesto, y transform/opacity (las dos que sí
     son de compositor) se pintan dentro de un requestAnimationFrame, como mucho una vez por frame. */
  const pRaf=useRef(0), pNext=useRef(null);
  const profilePaint=function(){
    pRaf.current=0;
    const v=pNext.current, el=profileRef.current;
    if(!v||!el) return;
    el.style.transform="scale("+v.sc+")";
    el.style.opacity=String(v.op);
  };
  const profileQueue=function(sc,op,ts){
    pMu.current=pMu.current.slice(-4).concat([[ts,sc]]);
    pNext.current={sc:sc,op:op};
    if(!pRaf.current) pRaf.current=requestAnimationFrame(profilePaint);
  };
  const profileCancelPaint=function(){
    if(pRaf.current){ cancelAnimationFrame(pRaf.current); pRaf.current=0; }
    pNext.current=null;
  };
  /* ENGANCHAR / SOLTAR el panel. Lo comparten los DOS gestos: la apertura (pull-down en Inicio,
     dentro de onMove) y el cierre (tirar abajo dentro del perfil, profileMove). Estaban escritos
     por duplicado y por eso la apertura se quedó sin los dos arreglos que sí recibió el cierre
     —el radio fijo de la 4.9.0 y el no-interpolar opacidad de la 4.9.1—: el usuario seguía viendo
     al ABRIR el perfil y el Resumen mezclados, y a tirones (vídeo 2026-07-25). Un solo sitio. */
  const profileGrab=function(){
    pMu.current=[];
    const el=profileRef.current; if(!el) return;
    profSetOrigin();                       // re-ancla al avatar REAL antes de mover nada
    el.classList.add("dragging");
    freezeShell(true,"profile");
    // Velo y radio FIJOS, una sola vez. Interpolarlos obliga a repintar la pantalla entera en
    // cada touchmove (hasta 120 veces por segundo en un móvil de 120 Hz).
    const dim=dimLayerRef.current;
    if(dim){ dim.style.opacity="1"; dim.classList.add("on"); dim.classList.remove("blurred"); }
    el.style.borderRadius="24px";
    // OPACO desde el primer píxel: el panel ocupa la pantalla entera, así que fundirlo deja ver
    // el perfil y el Resumen a la vez, los dos legibles. Lo que se mueve es la ESCALA, nunca el alfa.
    el.style.opacity="1";
    // Y el avatar se aparta: si sigue ahí mientras la tarjeta sale de él, se ven los dos.
    try{ const av=document.querySelector(".v4-avatar"); if(av) av.classList.add("pulling"); }catch(e){}
  };
  const profileRelease=function(abierto,ts){
    const el=profileRef.current; if(!el) return;
    /* Al soltar, el panel sigue como iba el dedo (26/12/2026): se pinta lo último que pidió (antes se tiraba) y la transición
       sale a su velocidad y sin el fotograma parado con que empieza cualquiera (los -8 ms). Se quedaba clavado y luego
       pegaba un tirón. Si vuelve atrás, la curva de siempre. */
    const m=pMu.current, ult=m[m.length-1];
    if(ult){
      const falta=(abierto?1:profS0())-ult[1], v=(ult[1]-m[0][1])/Math.max(1,ts-m[0][0]);
      if(pRaf.current) cancelAnimationFrame(pRaf.current);
      profilePaint(); void el.offsetWidth;
      el.style.setProperty("--pp-c",(v*falta>0?mcCurvaDedo(v*480/falta):"cubic-bezier(.32,.72,0,1)")+" -8ms");
      el.classList.toggle("open",!!abierto);   // antes de soltar: si no, sale un instante hacia el lado que no es
    }
    pMu.current=[];
    profileCancelPaint();   // un frame en cola pintaría DESPUÉS de limpiar y dejaría el panel a medias
    el.classList.remove("dragging");
    el.style.transform=""; el.style.opacity=""; el.style.borderRadius="";
    freezeShell(false);
  };
  /* ¿DE QUIÉN ES ESTE DEDO: DEL CIERRE O DEL SCROLL? Se decide AL POSARLO, no en cada frame.
     Aquí estaba el fallo que sobrevivió a tres rondas de arreglos, y que ninguna prueba veía
     porque todas empezaban con el panel arriba del todo. Reproducido por fin el 2026-07-26 con el
     panel scrolleado (`scrollTop=220`, lo normal: su contenido mide ~1.680 px y él lo MIRA antes
     de cerrarlo): 132 px de arrastre hacia abajo no cerraban nada, solo scrolleaban, y al soltar
     el perfil seguía abierto. Eso es «al mantener el dedo y deslizar, a la mínima vuelve a la
     posición inicial con la pantalla del perfil abierta».
     Con la regla vieja —«mientras quede scroll, el dedo es del scroll»— para cerrar había que
     recoger los 220 px de scroll Y ADEMÁS arrastrar otros 53 en el mismo gesto: 273 px de un
     tirón en una pantalla de 851. Nadie hace eso. Ahora:
       · La FRANJA DE ARRIBA del panel es asa: un arrastre que empieza ahí cierra, esté como esté
         el scroll. Es donde vive la cabecera cuando el panel está arriba, y donde la mano va a
         buscarla igualmente cuando no lo está (la cabecera se va con el scroll: comprobado que
         apuntar a `.profile-pull-h` no sirve de nada estando abajo). Sin tocar el diseño.
       · Fuera de esa franja, manda dónde estaba el scroll al posar el dedo: arriba → cierra;
         más abajo → scrollea, y si el scroll llega al tope durante el MISMO gesto, el cierre
         toma el relevo re-anclando una vez (no en cada frame). Verificado: 220 px de scroll se
         recogen y el panel empieza a encoger sin soltar el dedo.
     Tirar hacia ARRIBA nunca es del cierre: eso siempre scrollea, se agarre donde se agarre. */
  const PROF_ASA=72;
  const pOwn=useRef(false);
  const profileStart=function(e){
    // Cerrar SÍ se deja aunque la apertura aún anime: el usuario quiere salir y el ✕ ya
    // funcionaba sin el candado. Lo que el candado debe impedir es un segundo gesto que
    // CORTE un cierre en vuelo (`.dragging` = transition:none → salto). Eso se cubre
    // poniendo el candado síncrono en profileEnd al cerrar de verdad, más pointer-events:none
    // del CSS mientras cierra. Bloquear aquí el arranque del cierre era el «stopper» de 560 ms.
    const t=e.touches[0]; pSX.current=t.clientX; pSY.current=pPrevia.current=t.clientY; pAx.current=null; pDrag.current=true; pDY.current=0; pT.current=Date.now();
    const el=profileRef.current;
    let asa=false;
    try{ asa=(t.clientY-el.getBoundingClientRect().top)<PROF_ASA; }catch(_){}
    pOwn.current = asa || !el || el.scrollTop<=0;
  };
  const profileMove=function(e){
    if(!pDrag.current) return;
    const t=e.touches[0];
    if(!pOwn.current){
      // El dedo es del scroll. Cuando llegue al tope, el cierre toma el relevo desde AQUÍ mismo:
      // re-anclar una sola vez evita el salto a miniatura que daba el re-anclaje por frame.
      if(profileRef.current && profileRef.current.scrollTop>0){
        pSX.current=t.clientX; pSY.current=t.clientY; pAx.current=null; pDY.current=0; pT.current=Date.now();
        return;
      }
      pOwn.current=true;
      pSX.current=t.clientX; pSY.current=pPrevia.current=t.clientY; pAx.current=null; pDY.current=0; pT.current=Date.now();
      return;
    }
    const ddx=t.clientX-pSX.current, ddy=t.clientY-pSY.current;
    /* ESTE preventDefault NO HACÍA NADA HASTA HOY. React registra `onTouchMove` como listener
       PASIVO, así que el navegador lo ignoraba y dejaba un aviso en consola que nadie miraba
       («Unable to preventDefault inside passive event listener invocation»). Resultado: el
       navegador se quedaba el gesto para scrollear y el cierre competía contra él y perdía. Por
       eso los listeners se registran ahora a mano con `{passive:false}` (ver el efecto de abajo).
       Solo se corta el gesto hacia ABAJO: hacia arriba el dedo es del scroll, siempre. */
    if(ddy>0 && e.cancelable) e.preventDefault();
    if(pAx.current===null){
      if(Math.abs(ddx)<8 && Math.abs(ddy)<8){ pPrevia.current=t.clientY; return; }
      pAx.current=Math.abs(ddy)>Math.abs(ddx)?"y":"x";
      // Lo recorrido hasta saber que baja no se pinta: el panel daba un salto de 13 px al empezar (26/12/2026). Para cerrar
      // sigue contando todo (`pDY`). Y si aún se abría, se coge como se ve.
      if(pAx.current==="y"){ pAncla.current=pPrevia.current-profTirado(false); profileGrab(); }
    }
    if(pAx.current!=="y") return;
    pDY.current=Math.max(0,ddy);
    const s0c=profS0(), sc=1-(1-s0c)*profResist(t.clientY-pAncla.current);   // misma curva que abrir, en reversa
    /* EL PANEL NO SE DESVANECE MIENTRAS ARRASTRAS (vídeo del usuario, 2026-07-25). Antes bajaba
       la opacidad hasta 0,2 (`1-resist*0.8`), y como el panel ocupa la pantalla entera el
       resultado era ver el PERFIL Y EL RESUMEN A LA VEZ, los dos legibles, superpuestos. Eso es
       lo que se veía «loquísimo»: no era solo el tirón, era la mezcla de dos pantallas.
       Lo mismo vale para ABRIR: se creyó que la apertura no interpolaba opacidad y sí lo hacía
       (`opacity: resist*3`), así que el primer tercio del tirón enseñaba las dos pantallas
       superpuestas. Los dos gestos van ahora por profileGrab(): opacos, escalando desde el
       avatar y con el velo oscureciendo el fondo. Un fundido de una capa a pantalla completa
       sobre contenido siempre da papilla, por muy suave que sea. */
    profileQueue(sc, 1, e.timeStamp);
  };
  const profileEnd=function(e){
    if(!pDrag.current) return; pDrag.current=false;
    const dist=pDY.current;
    const dt=Math.max(1,Date.now()-pT.current);
    const stay=!profPasa(dist, dt, PROF_TH_CLOSE);
    profileRelease(stay, e.timeStamp);
    pOwn.current=false;
    if(pAx.current!=="y"){ pAx.current=null; return; }
    /* EL CANDADO SOLO PARA LA ANIMACIÓN QUE CAMBIA DE ESTADO — la del panel yéndose.
       Se pone AQUÍ, síncrono, ANTES de setProfileOpen(false): si espera al useEffect, hay una
       ventana en la que un segundo touchstart todavía ve profBusy=false, engancha `.dragging`
       y corta la transición (el «vuelve loco» original). El rebote (stay=true) NO lo pone:
       bloquearlo dejaba la app sorda al segundo intento (veredicto beta 2026-07-26). */
    if(!stay) profMarkBusy();
    setProfileOpen(stay);
    veloPerfil(stay);
    pAx.current=null; pDY.current=0;
  };

  /* LOS TOQUES DEL PERFIL SE REGISTRAN A MANO, NO POR PROPS DE REACT. React ata `onTouchStart` y
     `onTouchMove` al contenedor raíz **en modo pasivo**, y en un listener pasivo `preventDefault()`
     es papel mojado: el navegador se queda el gesto para scrollear y el cierre no tiene nada que
     hacer. Solo dejaba un aviso en consola («Unable to preventDefault inside passive event
     listener invocation») que no rompía ningún test. Con `{passive:false}` el gesto es nuestro.
     `touchcancel` cuenta como final: si el sistema se lleva el dedo (una noti, el borde de la
     pantalla) y no lo tratáramos, el panel se quedaría encogido a medias y con `.dragging` puesto,
     o sea sin transición, para siempre. */
  useEffect(function(){
    const el=profileRef.current;
    if(!el||!profileOpen) return undefined;
    return mcTacto(el,false,profileStart,profileMove,profileEnd);
  },[profileOpen]);

  const [authStart,setAuthStart]=useState("in");   // modo con el que se abre AuthPanel ("in"/"up")
  const onCloudClick=function(){
    if(!cloud.enabled()){ showToast(t("err_cloud_off")); return; }
    setAuthStart("in");
    setShowAuth(true);
  };
  const onSignupClick=function(){
    if(!cloud.enabled()){ showToast(t("err_cloud_off")); return; }
    setAuthStart("up");   // onboarding → "Crear cuenta" directo, sin pasar por el login (punto 5)
    setShowAuth(true);
  };
  // La fila «Iniciar sesión» de Ajustes (08/12). AuthPanel va a z 120 y Ajustes a 70: se abre
  // ENCIMA sin cerrarlo, así al entrar se vuelve a Ajustes con Compartir cartera y Cuenta ya puestos.
  useEffect(function(){
    const h=function(){ if(!cloud.enabled()) return; setAuthStart("in"); setShowAuth(true); };
    window.addEventListener("mc-open-auth",h);
    return function(){ window.removeEventListener("mc-open-auth",h); };
  },[]);

  const madridDay=function(){ return netWorthDay(); };
  const [calendarDay,setCalendarDay]=useState(madridDay);
  // Una lectura de la nube sin cambios ya no toca `state.lastSync`; el widget tiene que recibir
  // su prueba de lectura igual (FIN-05), así que la escucha aparte. Repinta App, no las pestañas.
  // Contador y no la hora: dos lecturas en el mismo milisegundo tienen que contar como dos.
  const [lecturaNube,setLecturaNube]=useState(0);
  useEffect(function(){ return mcOnLecturaNube(function(){ setLecturaNube(function(n){ return n+1; }); }); },[]);
  useEffect(function(){
    const onVis=function(){ if(document.visibilityState==="visible") setCalendarDay(madridDay()); };
    document.addEventListener("visibilitychange",onVis);
    return function(){ document.removeEventListener("visibilitychange",onVis); };
  },[]);
  const totals=useMemo(()=>{
    // Solo lo que sale de bancos de gasto diario (y a mano): si no, un cargo de Sabadell
    // «solo para ver» restaría del efectivo de TR (2026-08-05).
    // Efectivo de TR = base del mes + nómina (si ya entró el último día laborable) − gasto del mes.
    // El round-up & saveback (#19) se aplican al CERRAR el mes (reconcileTR), persistidos, para que
    // todas las pestañas lean lo mismo. El mes en curso se muestra como informativo en Inversiones.
    // SALDO DINÁMICO: cada banco = base (inicio de mes) + movimientos YA ocurridos este mes.
    // La diaria resta SOLO lo suyo (`spentByBank[ent]`), no thisMonthSpent entero: si no, un
    // cargo de Revolut se come TR (257 € el 2026-08-18). thisMonthSpent se queda para Hogar / fallback.
    // ⚠ Los insumos salen de `insumosSaldoGasto` (01-i18n), la MISMA función con la que
    // `applyAccountRole` re-ancla al cambiar de rol. No volver a calcularlos aquí en línea: tres
    // rechazos suyos del salto de saldo fueron copias de esto que no cuadraban (13/9).
    const ins=insumosSaldoGasto(state);
    const thisMonthExp=ins.thisMonthExp;
    const thisMonthSpent=thisMonthExp.reduce((a,e)=>a+e.amount,0);
    const injTR=ins.injTR;
    const roundupThisMonth=ins.roundup;
    const savebackThisMonth=ins.saveback;
    // Aporte periódico a inversión (plan de ahorro TR, p.ej. 50€/mes al FTSE): sale del efectivo
    // y compra participaciones. Igual que el round-up, se muestra restado en vivo y se persiste al cerrar mes.
    const monthlyInvestThisMonth=ins.monthlyInvest;
    const trRewardsTotal = state.trRewardsTotal||0;
    const curMonth=ins.curMonth, curYear=ins.curYear, today=ins.today;   // día de hoy (para separar pagado/pendiente)
    const paidNetByBank=ins.paidNetByBank;
    const spentByBank=ins.spentByBank;
    // el round-up y el aporte periódico del mes ya salieron del efectivo de gasto (TR) hacia la inversión (en tránsito)
    const dynBal=function(a){
      return saldoCuentaMostrada(a, {
        injTR:injTR, spentByBank:spentByBank, paidNetByBank:paidNetByBank,
        roundup:roundupThisMonth, monthlyInvest:monthlyInvestThisMonth
      });
    };
    // cuentas extra de Open Banking (2ª cuenta de un banco, compartidas…): saldo puro, suma al líquido
    // Del patrimonio solo cuenta SU parte de cada cuenta (una conjunta al 50 %, `accountShareOf`).
    // `bankBal` y todo lo de abajo siguen con el saldo entero: es lo que hay en el banco para
    // pagar recibos, y eso no depende de quién lo puso.
    const obLiquid=(state.obAccounts||[]).reduce((a,o)=> a + (toEurAmt(o.value||0, o.cur||"EUR", state)||0)*accountShareOf(state,o,"ob"), 0);
    const liquid=state.accounts.reduce((a,i)=> a + dynBal(i)*accountShareOf(state,i,"account"), 0) + obLiquid;
    const investedBase=state.investments.reduce((a,i)=>a+(invValueEur(i, state)||0),0);
    const investedCost=state.investments.reduce((a,i)=>a+(invCostEur(i, state)||0),0);
    const rewardsPending=ins.rewardsPending;
    const invested=investedBase + roundupThisMonth + savebackThisMonth + monthlyInvestThisMonth + rewardsPending;
    const assetsTotal=state.assets.reduce((a,i)=>a+i.value,0);
    const debtTotal=state.debts.reduce((a,d)=>a+debtBalance(d),0);   // saldo proyectado (baja solo cada mes)
    const activos=liquid+invested+assetsTotal;
    const netWorth=activos-debtTotal;
    // Lo que `liquid` y `netWorth` no llevan porque el banco aún no lo ha dado, para decirlo donde salgan.
    const sinLeer=saldosSinLeer(state), ningunSaldo=ningunSaldoLeido(state);
    // La mensualidad de cada recibo sale de `fixedMonthlyOf`, la misma que los grupos de «Tus
    // recibos»: con `amount×FREQ_M` un recibo de importe distinto por cobro (seguro 172,05 + 166,94)
    // ignoraba su `schedule` y la cabecera no cuadraba con la suma de sus grupos (beta 4.26.150).
    const fijosVar=state.fixed.reduce((a,e)=>a+fixedMonthlyOf(e),0);
    const cuotas=state.debts.reduce((a,d)=>a+(debtActive(d)?debtCuotaIn(d,curYear,curMonth):0),0);
    const fijosMensual=fijosVar+cuotas;
    const ahorroMensual=state.aportaciones.reduce((a,x)=>a+x.amount,0);
    // --- MOTOR DINÁMICO: cargos de fijos que tocan ESTE mes, por banco ---
    // Un recibo en pausa (y sin cobrar) no se cobra este mes: ni suma ni baja el saldo previsto.
    const fijoDelMes=e=> occursIn(e,curMonth,curYear) && !fixedEnPausa(state,e,curYear,curMonth,today);
    const fijosEsteMes=state.fixed.reduce((a,e)=> fijoDelMes(e) ? a+occAmountIn(e,curMonth,curYear) : a, 0);
    const cargosMes=fijosEsteMes+cuotas;                 // fijos del mes + cuotas de deuda (todos los bancos)
    // saldo disponible por banco (la cuenta de gasto descuenta el gasto del mes)
    // Un banco con una cuenta sin leer no tiene saldo: sin su propiedad, quien pregunta enseña «—». Con un 0,
    // Plan decía «Falta 300 €» de un banco del que no se sabe nada (22/12/2026).
    const bankBal={};
    const mudo={};
    state.accounts.forEach(a=>{ if(cuentaSinLeer(a)) mudo[a.ent]=1; bankBal[a.ent]=(bankBal[a.ent]||0)+dynBal(a); });
    Object.keys(mudo).forEach(b=>{ delete bankBal[b]; });
    // cargos del mes por banco, separando lo YA PAGADO (día ya pasado) de lo PENDIENTE.
    // El saldo del banco ya refleja lo pagado; para "lo que te queda" solo cuenta lo pendiente.
    const chargesByBank={}, pendingByBank={};
    let paidThisMonth=0, pendingThisMonth=0;
    const acc=(amt,bank,paid)=>{ chargesByBank[bank]=(chargesByBank[bank]||0)+amt;
      if(paid){ paidThisMonth+=amt; }
      else { pendingThisMonth+=amt; pendingByBank[bank]=(pendingByBank[bank]||0)+amt; } };
    /* Deja de estar pendiente lo que ya resta el saldo (`fixedRestaDelSaldo`, la regla del saldo
       mostrado y de «¿Te llega?») y lo pagado de otra forma (`fixedPagadoFuera`). Antes iba con
       `isPaidIn` a secas: un recibo en espera que el extracto ya daba por cobrado, o cobrado antes de
       su día, salía restado en el saldo Y pendiente en el previsto a fin de mes (ronda 240). Tampoco
       lo que el banco cobró antes de su día y ya trae la lectura (`fixedCobradoAntesDeLeer`, 07). */
    const bpMes=fixedSaldoBp(state,curYear,curMonth,today), lecturaDe={};
    const leidaDe=b=> (b in lecturaDe)?lecturaDe[b]:(lecturaDe[b]=lecturaDeSusRecibos(state,b));
    const fijoCobrado=e=> fixedRestaDelSaldo(state,e,curYear,curMonth,today,bpMes)||fixedPagadoFuera(state,e,curYear,curMonth,today)
      ||fixedCobradoAntesDeLeer(state,e,curYear,curMonth,today,leidaDe(accOf(e)))!=null;
    state.fixed.forEach(e=>{ if(fijoDelMes(e)) acc(occAmountIn(e,curMonth,curYear),accOf(e),fijoCobrado(e)); });
    // Por banco cuenta lo que sale del banco: en un compartido, el importe entero (`fixedCargoBanco`,
    // la regla del recorrido de «¿Te llega?»). Los totales del mes siguen con tu parte. Sin esto el
    // previsto a fin de mes de la ficha de cuenta y del asistente salía 88 € por encima (rev. t5, R2).
    state.fixed.forEach(e=>{
      if(!fijoDelMes(e)) return;
      const b=accOf(e), extra=fixedCargoBanco(e,curMonth,curYear)-occAmountIn(e,curMonth,curYear);
      if(!(Math.abs(extra)>0.0001)) return;
      chargesByBank[b]=(chargesByBank[b]||0)+extra;
      if(!fijoCobrado(e)) pendingByBank[b]=(pendingByBank[b]||0)+extra;
    });
    // Una cuota a trozos (`debtCuotaPartes`) cuenta lo cobrado como pagado y lo que falta como pendiente,
    // igual que Recibos: entera en un lado u otro, el previsto se desviaba justo en lo que falta.
    state.debts.forEach(d=>{
      if(!debtActive(d)) return;
      const cp=debtCuotaPartes(state,d,curYear,curMonth,today), bl=debtBalloonIn(d,curYear,curMonth), b=d.account||"sabadell";
      if(cp.paid) acc(cp.pagado+bl,b,true);
      else{ if(cp.pagado>0) acc(cp.pagado,b,true); acc(cp.falta+bl,b,false); }
    });
    (state.oneoffs||[]).forEach(o=>{ if(oneoffOccurs(o,curYear,curMonth) && (o.amount||0)!==0) acc(o.amount,o.account||"sabadell",isPaidThisMonth(o,today)); });
    // --- CASH-FLOW: ingresos (nómina) y transferencias recurrentes PENDIENTES este mes ---
    // El saldo del banco ya refleja lo que ya ocurrió (día pasado); solo proyectamos lo pendiente.
    const incomeInByBank={}, transferOutByBank={}, transferInByBank={};
    let pendingIncome=0, pendingTransferOut=0;
    // Lo que un traspaso pendiente dejará en el banco que lo recibe (`flowAbonaEn`, 08): la suma
    // de los bancos no cambia por mover dinero entre ellos; cada banco, sí.
    (state.flows||[]).forEach(f=>{
      const to=flowOccursIn(f,curMonth,curYear)?flowAbonaEn(state,f,curYear,curMonth):null;
      if(to&&!flowLlegoIn(state,f,curYear,curMonth,today)) transferInByBank[to]=(transferInByBank[to]||0)+(f.amount||0);
    });
    (state.flows||[]).forEach(f=>{
      if(!flowOccursIn(f,curMonth,curYear) || flowPaidIn(state,f,curYear,curMonth,today)) return;
      const amt=f.amount||0;
      if(f.kind==="income"){ const b=f.to||"sabadell"; incomeInByBank[b]=(incomeInByBank[b]||0)+amt; pendingIncome+=amt; }
      else if(f.kind==="transfer"){ const b=f.from||"sabadell"; transferOutByBank[b]=(transferOutByBank[b]||0)+amt; pendingTransferOut+=amt; }
    });
    // disponible proyectado a fin de mes por banco = saldo + ingresos pend + traspasos que llegan − traspasos que salen − fijos pend
    const allBanks={}; [bankBal,incomeInByBank,transferOutByBank,transferInByBank,pendingByBank].forEach(o=>Object.keys(o).forEach(b=>allBanks[b]=1));
    const projectedByBank={};
    Object.keys(allBanks).forEach(b=>{ if(!mudo[b]) projectedByBank[b]=(bankBal[b]||0)+(incomeInByBank[b]||0)+(transferInByBank[b]||0)-(transferOutByBank[b]||0)-(pendingByBank[b]||0); });
    // --- SIMULACIÓN INTRA-MES: recorre el resto del mes por día y busca el saldo MÍNIMO.
    // Importa el ORDEN: si los fijos se cobran antes de que entre la nómina, puedes quedarte
    // en negativo a mitad de mes aunque a fin de mes cuadres. Sin día: cargos al principio
    // (día 0, peor caso) e ingresos al final (día 99). ---
    // Los eventos salen de `pendingWalkEvents` (08), la misma lista que el simulador: lo de hoy o
    // vencido sin cobro acreditado cuenta como cargo de HOY (decisión del dueño 28/10/2026).
    const evsByBank={};
    pendingWalkEvents(state,curYear,curMonth,today).forEach(ev=>{ (evsByBank[ev.bank]=evsByBank[ev.bank]||[]).push(ev); });
    const minByBank={}, minDayByBank={};
    // Un banco con solo recibos vencidos sin cobrar no está en `pendingByBank` (que va por fecha):
    // también se recorre, o «¿Te llega?» lo pintaría como banco sin saldo.
    Object.keys(Object.assign({},allBanks,evsByBank)).forEach(b=>{ if(mudo[b]) return; const r=minWalk(bankBal[b]||0, evsByBank[b]); minByBank[b]=r.min; minDayByBank[b]=r.minDay; });
    // foco en el banco principal de gastos fijos (Sabadell)
    const mainBank="sabadell";
    const mainBal=bankBal[mainBank]||0;
    const mainCharges=chargesByBank[mainBank]||0;
    const mainPending=pendingByBank[mainBank]||0;
    const mainIncome=incomeInByBank[mainBank]||0;
    const mainTransferOut=transferOutByBank[mainBank]||0;
    const liquidTrasFijos=mainBal-mainPending;           // lo que quedaría tras los fijos PENDIENTES (sin contar nómina/transfers)
    const mainProjected=projectedByBank[mainBank]||0;    // disponible proyectado a fin de mes (con cash-flow)
    const mainMin=minByBank[mainBank]!=null?minByBank[mainBank]:mainBal;   // saldo mínimo del mes (peor momento)
    const mainMinDay=minDayByBank[mainBank]||0;
    // alarma: el saldo mínimo del mes se va a negativo (cubre tanto el bajón intra-mes como no llegar a fin de mes)
    const bankAlerts=Object.keys(minByBank).filter(b=> minByBank[b] < -0.005);
    const sinProgramar=state.fixed.filter(needsMonth).length; // anuales sin mes asignado (nudge)
    /* DEPENDENCIAS: ojo al tocar este bloque — la lista de abajo tiene que incluir TODO
       `state.loQueSea` que se lea aquí dentro (incluidos los que leen las funciones auxiliares:
       monthNetForAccount → fixed/debts/oneoffs/flows; flowPaidIn → bankTx;
       toEurAmt/invValueEur → fx y fxRates; el recorrido, `saldoLeidoDelBanco` → obBalAt;
       `saldosSinLeer` → obSinSaldo y los ajustes obHidden y brokersOn; quién da el efectivo de TR → lastTrCash o, antes, lastTrSync). */
    return {fxMissing:fxMissingOf(state),sinLeer,ningunSaldo,rewardsPending,liquid,invested,investedCost,assetsTotal,debtTotal,activos,netWorth,thisMonthSpent,spentByBank,injTR,fijosMensual,ahorroMensual,cargosMes,fijosEsteMes,liquidTrasFijos,curMonth,curYear,today,sinProgramar,bankBal,chargesByBank,pendingByBank,paidThisMonth,pendingThisMonth,mainBank,mainBal,mainCharges,mainPending,bankAlerts,incomeInByBank,transferOutByBank,transferInByBank,pendingIncome,pendingTransferOut,projectedByBank,mainIncome,mainTransferOut,mainProjected,minByBank,minDayByBank,mainMin,mainMinDay,evsByBank,roundupThisMonth,savebackThisMonth,monthlyInvestThisMonth,trRewardsTotal,paidNetByBank};
  // Antes esto dependía de `[state]` entero. Como `set()` sella `_savedAt` al editar, el
  // objeto de estado es nuevo siempre → el memo NUNCA acertaba y este cálculo (que recorre gastos,
  // fijos, deudas, flujos y simula el mes día a día) se rehacía al abrir una ficha, al escribir en
  // el buscador, al salir un toast… Con las porciones reales solo se recalcula cuando cambia el
  // dinero de verdad (parte gorda del «se ralentiza cuanto más la uso» — 2026-07-24).
  },[state.accounts,state.expenses,state.bankTx,state.investments,state.assets,state.debts,state.fixed,
     state.flows,state.oneoffs,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner,state.aportaciones,state.obAccounts,(state.settings||{}).accountShare,
     state.obSinSaldo,(state.settings||{}).obHidden,(state.settings||{}).brokersOn,state.lastTrSync,state.lastTrCash,
     state.trRewardsTotal,state.trRecompensas,state.fx,state.fxRates,state.reciboNo,state.trasAbonoDesde,state.obBalAt,state.trAnchor,state.cierreDesde,calendarDay]);

  const budgetMonth=budgetYmKey();
  // Las cifras de ahora, para «Pregúntame» (`helpSnapAhora`) y para lo que se abre tarde (`trozoToque`). Va detrás de `budgetMonth`
  // porque tres pruebas del dinero recortan y ejecutan lo que hay desde `totals` hasta él, y ahí no existe MC_ASIST.
  MC_ASIST.tt=totals; MC_ASIST.vista=vista;
  useEffect(function(){
    const patch=ensureBudgetMonthSnap(state);
    if(patch) set(function(s){ return Object.assign({},s,patch); },false);
  },[budgetMonth,state.budget,state.budgetByMonth]);

  /* Una sola racha compartida por Inicio y el detector de logros. Con históricos grandes,
     calcularla otra vez dentro de cada pantalla triplicaba el recorrido al terminar un sync. */
  const budgetStreak=useMemo(function(){ return underBudgetStreak(vista); },
    [state.expenses,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner,state.budgetByMonth,state.accounts,vista.reservaLog,
     state.settings&&state.settings.expenseBanks,state.settings&&state.settings.gTotalMode,budgetMonth].concat(stateDeps(state,RECIBO_STATE)));

  const [pricing,setPricing]=useState(false);
  // Tipos BCE vía frankfurter (gratis, sin key). URL canónica: api.frankfurter.dev.
  // ⚠ 2026-08-05: api.frankfurter.app hace 301 → .dev; la CSP solo tenía .app, así que en el
  // WebView el fetch moría en el redirect (mismo patrón que release-assets de GitHub). El dólar
  // «funcionaba» por el state.fx legacy; lira/libra/… daban «Sin tipo de cambio».
  // Traemos el catálogo completo del proveedor actual, sin descartar tipos por un selector corto.
  const refreshFx=function(){
    const url="https://api.frankfurter.dev/v1/latest?from=EUR";
    return fetch(url).then(function(r){ if(!r||!r.ok) return null; return r.json(); }).then(mcEnTierra).then(function(d){
      const rates=d&&d.rates;
      if(!rates) return null;
      const fxRates={};
      for(const c in rates){ if(Number.isFinite(Number(rates[c]))&&rates[c]>0) fxRates[c]=+(1/rates[c]).toFixed(12); }   // XXX→EUR
      const usd=fxRates.USD;
      const fxDate=d.date||null;
      set(function(s){
        const prev=fxTableOf(s);
        let changed=false;
        for(const k in fxRates){ if(Math.abs((prev[k]||0)-fxRates[k])>=0.000000000001){ changed=true; break; } }
        if(!Object.keys(fxRates).length) return s;
        if(!changed && (usd==null || Math.abs((s.fx||0)-(usd||0))<0.0001) && s.fxDate===fxDate) return s;
        const patch={fxRates:Object.assign({},prev,fxRates)};
        if(usd>0) patch.fx=+(usd.toFixed(4));
        if(fxDate) patch.fxDate=fxDate;
        return Object.assign({},s,patch);
      },false);
      return fxRates;
    }).catch(function(){ return null; });
  };
  useEffect(function(){ mcScheduleIdle(refreshFx, 4000); },[]);   // FX tras primer pintado
  useEffect(function(){ applyTheme(state.settings&&state.settings.theme); },[state.settings&&state.settings.theme]);  // tema de color
  // Accesibilidad + temática de temporada: tamaño de letra, reducir animaciones, contraste, estación.
  useEffect(function(){ applyTextSize(textSizeOf(state)); },[state.settings&&state.settings.textSize, state.settings&&state.settings.bigText]);
  useEffect(function(){ applyReduceMotion(!!(state.settings&&state.settings.reduceMotion)); },[state.settings&&state.settings.reduceMotion]);
  useEffect(function(){ applyContrast(!!(state.settings&&state.settings.hiContrast)); },[state.settings&&state.settings.hiContrast]);
  useEffect(function(){ applySeason(state.settings&&state.settings.season); },[state.settings&&state.settings.season]);
  // App Android: pide el permiso de notificaciones (Android 13+) una sola vez al arrancar.
  useEffect(function(){
    const nat=natPlugin();
    const cap=typeof window!=="undefined"&&window.Capacitor;
    if(nat && !(cap&&cap.getPlatform&&cap.getPlatform()==="ios") && nat.ensureNotifPerm){ try{ nat.ensureNotifPerm().catch(function(){}); }catch(e){} }
    // Aviso si el lector de gastos TR perdió el acceso a notificaciones (se pierde al
    // desinstalar/reinstalar y el gasto NO llega — bug Consum 2026-07-06). Arreglo en Ajustes.
    if(nat && nat.notifAccess){ try{ nat.notifAccess().then(function(r){ if(r&&r.granted===false) showToast(t("na_toast")); }).catch(function(){}); }catch(e){} }
  },[]);
  // Telemetría solo-admin: errores no capturados de CUALQUIER usuario → app_events (RLS: solo
  // los lee el admin) + ping 1×/día para saber quién usa la app. Cero datos financieros.
  useEffect(function(){
    // Sentry ya no está cargado de entrada (R-06): hasta que lo esté, el error se le pasa a mano.
    // Una vez cargado los recoge él solo, y pasárselos otra vez los duplicaría.
    const aSentry=function(err){ if(!_mcSentryReady) mcCaptureError(err); };
    const onErr=function(ev){ aSentry(ev.error||new Error(ev.message||"error")); try{ cloud.logEvent('error', ev.message||'error', ((ev.error&&ev.error.stack)||String(ev.filename||'')+':'+(ev.lineno||'')) ); }catch(e){} };
    const onRej=function(ev){ aSentry(ev.reason); try{ const r=ev.reason; cloud.logEvent('error', 'Promise: '+(((r&&r.message)||String(r))).slice(0,300), r&&r.stack); }catch(e){} };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return function(){ window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  },[]);
  useEffect(function(){
    if(!uid) return;
    const today=new Date().toISOString().slice(0,10);
    try{
      if(localStorage.getItem("_evPing")===today) return;
      localStorage.setItem("_evPing", today);
    }catch(e){}
    cloud.logEvent('ping','app abierta');
  },[uid]);
  // (Antes aquí saltaba un toast «🐞 N errores nuevos» en CADA apertura. Era telemetría de admin
  // interrumpiendo al usuario por algo que no puede accionar en ese momento — y como el admin usa
  // la app a diario, saltaba constantemente. RETIRADO 2026-07-15: los errores se siguen guardando y
  // se consultan cuando TÚ quieras en Ajustes → Actividad, que ya lleva su contador.)
  // Propaga al lector nativo si debe confirmar cada gasto con una noti (ajuste st_trnotif)
  // y si una noti de banco debe disparar bankSync (alpha22). Se re-envía al arrancar.
  useEffect(function(){
    const nat=natPlugin();
    if(!nat || !nat.setNotifPrefs) return;
    try{ nat.setNotifPrefs({
      expenseConfirm:!(state.settings&&state.settings.trNotifyConfirm===false),
      bankSyncOnNotif:!!(state.settings&&state.settings.bankSyncOnNotif===true)
    }).catch(function(){}); }catch(e){}
  },[state.settings&&state.settings.trNotifyConfirm, state.settings&&state.settings.bankSyncOnNotif]);
  // Re-propaga al lector nativo la URL de ingest con el token del usuario (apuntado multiusuario
  // de TR, 0008). Se re-envía al arrancar y al cambiar: una reinstalación pierde las prefs nativas.
  useEffect(function(){
    const nat=natPlugin();
    if(!nat || !nat.setIngestUrl) return;
    const on=!!(state.settings&&state.settings.trIngest);
    if(!on || !uid) return;
    /* El token se lee de su tabla y ya no vive en `settings` (SEG-08). El que dejó ahí una versión
       anterior se usa una última vez si la tabla no responde, y se quita del estado en cuanto la
       tabla lo tiene: así deja de subir a la nube y a sus copias. Sin red no se re-propaga nada;
       el lector conserva la URL que ya tenía. */
    const viejo=(state.settings&&state.settings.ingestToken)||"";
    let off=false;
    cloud.getIngestToken().then(function(enNube){
      if(off) return;
      const tok=enNube||viejo;
      if(!tok) return;
      try{ nat.setIngestUrl({url:mcIngestUrl(tok)}).catch(function(){}); }catch(e){}
    }).catch(function(){
      if(off || !viejo) return;
      try{ nat.setIngestUrl({url:mcIngestUrl(viejo)}).catch(function(){}); }catch(e){}
    });
    return function(){ off=true; };
  },[state.settings&&state.settings.trIngest, uid]);
  /* SEG-08, también sin puente nativo (web/PWA, H4 de la revisión E2): el token que dejó una versión
     anterior en `settings` se quita en cuanto su tabla lo tiene. Antes solo lo hacía el efecto de
     arriba, que sale pronto sin la app nativa, y el token seguía subiendo a la nube y a sus copias. */
  useEffect(function(){
    if(!uid || !(state.settings&&state.settings.ingestToken)) return;
    let off=false;
    cloud.getIngestToken().then(function(enNube){
      if(off||!enNube) return;
      set(estadoSinIngestToken);
    }).catch(function(){});
    return function(){ off=true; };
  },[state.settings&&state.settings.ingestToken, uid]);
  // App Android: alimenta el widget de pantalla de inicio (gasto + saldo de la cuenta diaria).
  // La APK 51 conserva su payload mensual histórico, igual que ingest activo. Un widget v2
  // declara `widgetContract` y pinta ventana/cifra de Inicio en su idioma (INC-2909-01).
  const [wV2,setWV2]=useState(null);
  useEffect(function(){
    const nat=natPlugin();
    if(!nat || !nat.widgetContract){ setWV2(false); return; }
    let vivo=true,tm;
    // La APK 51 no tiene el método: la llamada falla y se sigue con el mes natural.
    const query=function(){
      let expired=false;
      tm=setTimeout(function(){
        expired=true;
        // Un puente colgado no demuestra legacy: la APK nueva oculta cifras hasta negociar.
        try{ Promise.resolve(nat.widgetWaiting()).catch(function(){}); }catch(e){}
        tm=setTimeout(query,3000);
      },3000);
      // `wV2` guarda además QUÉ APK es (su versionCode): la 53 necesita el inicio del ciclo
      // de otra forma (ver el payload). Sin ese dato vale `true`: contrato completo.
      Promise.resolve().then(function(){ return nat.widgetContract(); })
        .then(function(r){ return r&&r.v>=2?(nat.appInfo?nat.appInfo().then(function(i){ return i&&i.versionCode||true; },function(){ return true; }):true):false; })
        .then(function(v){ if(vivo&&!expired){ clearTimeout(tm); setWV2(v); } })
        .catch(function(){ if(vivo&&!expired){ clearTimeout(tm); setWV2(false); } });
    };
    query();
    return function(){ vivo=false; clearTimeout(tm); };
  },[]);
  // La cifra del widget se rehace con los datos y con su ventana, no en cada gesto. La ventana sí se mira siempre: la nómina
  // caduca a los 45 días EXACTOS, a cualquier hora, y la cifra y el ancla tienen que salir de la misma mirada.
  const wPer=budgetPeriodOf(vista,wV2?null:Date.now()), wDia=madridYmdParts(Date.now());
  const budW=useMemo(function(){ return monthBudgetStats(vista,null,null,wV2&&"mes",wPer); },[wV2,vista,USER_CAT_RULES,wPer.startMs,wPer.todayEndMs,wPer.cycle&&wPer.cycle.inc,wDia.ym+wDia.d]);
  const trAccW=widgetBankOf(state);
  const wAnchor=wPer.cycle?keyOfExpense(wPer.cycle.inc):"";
  const wScope=wV2?widgetScopeOf(state,budW,wAnchor,trAccW&&trAccW.ent):"";
  // `noAnclas` no está en el alcance: sin compararla aparte, un ingreso grande nuevo que no cambia
  // el alcance (uno recurrente) no llegaría a la nube y el widget volvería a quedarse sin foto (#996).
  const wNoAnclas=wV2?JSON.stringify(budW.noAnclas||[]):"";
  // Se prepara el alcance compartido para la entrega propia de ingest; el activo sigue legacy.
  useEffect(function(){
    if(!wV2) return;
    // La nómina que abre el ciclo no cuenta en su neto; su identidad debe viajar con la ventana.
    // En el mes natural viajan las nóminas y los ingresos grandes que no lo son (ver `widgetScopeOf`).
    const w=state.widgetPeriod;
    if(w && w.v===2 && w.scope===wScope && JSON.stringify(w.noAnclas||[])===wNoAnclas) return;
    const next=widgetPeriodOf(budW,wAnchor,wScope);
    set(function(s){ return Object.assign({},s,{widgetPeriod:next}); },false);
  },[wV2,wScope,wNoAnclas,state.widgetPeriod]);
  /* CON UNA CUENTA DE ESE BANCO SIN LEER NO HAY SALDO QUE MANDAR (22/12/2026): el widget suma las de
     ese banco y daría por bueno un cero o una suma a medias, también con la app cerrada. Sin `cash` ni
     `safeLiq` quita la línea del saldo y «Puedes gastar» es lo que deja el presupuesto, como cuando no
     hay banco elegido. Al llegar el saldo cambian las dos piezas y se vuelve a mandar. */
  const widgetSinLeer=!!trAccW&&state.accounts.some(function(a){ return a.ent===trAccW.ent&&cuentaSinLeer(a); });
  const widgetCash=trAccW&&!widgetSinLeer ? Math.round((totals.bankBal[trAccW.ent]||0)*100)/100 : null;
  // El límite combina presupuesto global y liquidez del banco elegido. Se mandan las piezas
  // por separado para que el nativo las actualice con la app cerrada (FIN-05).
  const widgetBudgetLeft=(function(){
    const bl = budW.remaining!=null ? Math.max(0, budW.remaining)
      : ((state.budget>0) ? Math.max(0, state.budget - (totals.thisMonthSpent||0)) : null);
    return bl!=null ? Math.round(bl*100)/100 : null;
  })();
  const widgetSafeLiq=(function(){
    const dailyEnt = trAccW && trAccW.ent;
    if(dailyEnt==null||widgetSinLeer) return null;
    const min = (totals.minByBank && totals.minByBank[dailyEnt]!=null) ? totals.minByBank[dailyEnt] : (totals.bankBal[dailyEnt]||0);
    // El mínimo no lleva las cuotas sin día: también faltan por salir (como en `planCoverState`).
    const sl = Math.max(0, min-cuotasSinDiaPorCobrar(state,dailyEnt,totals.curYear,totals.curMonth,totals.today));
    return Math.round(sl*100)/100;
  })();
  useEffect(function(){
    const nat=natPlugin();
    if(!nat || !nat.updateWidget) return;
    // Mientras se negocia, una foto legacy rebajaría el contrato ya guardado por la APK nueva.
    if(wV2==null) return;
    if(cloud.enabled() && (!uid || !wR.current)) return;
    const data={
      /* LA APK 53 NO SABE LEER UN INICIO DE CICLO ENTERO (rechazo de la beta 115, feedback
         2026-10-11): los milisegundos le llegan como Long, su lector solo admite Double y se
         queda con el día 1 del mes. Al compararlo con el alcance descarta la foto en mudo y el
         widget no sale de «Abre la app para actualizar». Con medio milisegundo viaja como
         Double y ella misma lo trunca al valor exacto: la 53 se cura sin instalar nada, también
         el pago con la app cerrada. Solo la 53 y solo en ciclo: en el mes natural el día 1 ya
         era lo correcto, la 52 sigue como estaba y desde la 54 el nativo lee cualquier número. */
      periodStart:budW.periodStart+(wV2===53&&budW.cycle?.5:0),
      // V2 acredita también filas anteriores recibidas: pueden afectar al saldo aunque ya no
      // consuman esta ventana. No se confirma por fecha, ni por una foto sin identidad.
      coveredEvents:widgetCoveredEvents(wC.current,budW.periodStart,Date.now(),!!wV2),
      deletedKeys:"|"+(state.deleted||[]).map(encodeURIComponent).join("|")+"|",
      // V2: lo que Inicio compara con el límite (neto en el ciclo, gasto menos ingresos sin la
      // nómina en el mes), porque el nativo dibuja «quedan / de más» como límite − `spent`; con el
      // bruto decía 422 € de más cuando Inicio decía 64 € por debajo (26/10/2026). La APK51
      // (sin contrato) conserva su payload legado.
      spent:Math.round(((wV2||budW.cycle?budW.against:budW.shown)||0)*100)/100,
      budget:budW.budget!=null?budW.budget:(state.budget||0)
    };
    if(wV2){ data.contract=2; data.periodKind=budW.cycle?"ciclo":"mes"; data.magnitude=budW.cycle?"neto":"gasto"; data.lang=CURLANG; data.scope=wScope; }
    if(wRead.current){ data.readGeneration=wRead.current.readGeneration; data.nativeCut=wRead.current.nativeCut; }
    if(widgetCash!=null){ data.cash=widgetCash; data.cashEnt=trAccW.ent; data.cashLabel=entOf(trAccW.ent).label; }
    if(widgetBudgetLeft!=null) data.budgetLeft=widgetBudgetLeft;
    if(widgetSafeLiq!=null) data.safeLiq=widgetSafeLiq;
    // APK 41 (la de producción) todavía lee `afford` y si no llega BORRA «Puedes gastar».
    // Las piezas nuevas son para la APK 42. Mandar las dos: 41 usa afford, 42 usa las piezas.
    const widgetAfford=widgetBudgetLeft!=null && widgetSafeLiq!=null
      ? Math.round(Math.min(widgetBudgetLeft, widgetSafeLiq)*100)/100
      : (widgetBudgetLeft!=null ? widgetBudgetLeft : widgetSafeLiq);
    if(widgetAfford!=null) data.afford=widgetAfford;
    const push=function(){ try{ nat.updateWidget(data).catch(function(){}); }catch(e){} };
    push();
    // Re-empuja al VOLVER a primer plano (feedback 2026-07-20: el widget de MIUI/HyperOS no
    // siempre coge el dato nuevo con la app cerrada). Reenvía lo último bueno para forzar el
    // re-pintado del widget aunque el estado no haya cambiado.
    const onVis=function(){ if(document.visibilityState==="visible" && !cloud.enabled()) push(); };
    document.addEventListener("visibilitychange", onVis);
    // Android puede volver sin visibilitychange. Si ingest pisó el widget mientras estaba
    // cerrada y las cifras locales no cambian, las deps tampoco fuerzan otro push (B09-D).
    const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    let sub=null, disposed=false;
    if(A&&A.addListener){
      try{
        sub=Promise.resolve(A.addListener("appStateChange", function(st){ if(!disposed&&st&&st.isActive){ setCalendarDay(madridDay()); if(!cloud.enabled()) push(); } }));
        sub.catch(function(){});
      }catch(e){}
    }
    return function(){
      disposed=true;
      document.removeEventListener("visibilitychange", onVis);
      // addListener puede resolver después del cleanup: liberar también ese handle tardío.
      if(sub) sub.then(function(h){ if(h&&h.remove) return h.remove(); }).catch(function(){});
    };
  // Otra lectura con filas idénticas también recupera el legado: no depender sólo de
  // cifras o del reloj, que puede coincidir con el último lastSync.
  },[budW.shown,budW.against,budW.cycle,budW.periodStart,budW.budget,wV2,wScope,CURLANG,state.budget,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner,state.lastSync,lecturaNube,widgetCash,trAccW&&trAccW.ent,widgetBudgetLeft,widgetSafeLiq,calendarDay,uid,wRead.current]);
  // Tour de bienvenida: «Conoce Fuvy» con la ardilla, la 1ª vez tras el onboarding (tourSeen=false), con la app ya pintada
  useEffect(function(){
    if(state.onboarded===false) primeraVista.current=false;
    // No arrancarlo encima del login (showAuth) ni con el cajón abierto: causaba el caos
    // "tutorial + iniciar sesión a la vez" del primer arranque. Una vez por sesión: si no llega
    // por falta de red, se cierra sin darlo por visto y vuelve a salir en el siguiente arranque.
    // Si lo que no llegó fue la bienvenida, tampoco: saldrá detrás de ella.
    if(state.tourSeen===false && state.onboarded!==false && !locked && !tutOpen && !showAuth && !drawerOpen && !primeraVista.current){
      const tm=setTimeout(function(){ primeraVista.current=true;
        try{ if(localStorage.getItem(BIENV_PEND)) return; }catch(e){}
        setTutOpen("primera");
      },700);
      return function(){ clearTimeout(tm); };
    }
  },[state.tourSeen,state.onboarded,locked,showAuth,drawerOpen,tutOpen]);
  const abreTutoriales=function(){ setDrawerOpen(false); setProfileOpen(false); setTutOpen(true); };
  // ✨ Novedades: al estrenar una versión nueva, popup UNA vez (petición 2026-07-12: la pareja
  // no se entera de qué trae cada update). No en el primer arranque de un usuario nuevo (sella
  // silencioso tras el onboarding), ni encima del login/candado/tour.
  const [whatsNew,setWhatsNew]=useState(false);
  const newsTimer=useRef(null); const newsDone=useRef(false);
  // NOTAS-BUNDLE: el index ya no lleva el histórico; se pide en cuanto la app está usable
  // para que el panel de beta y Novedades no salgan vacíos el primer frame.
  const [,setRnTick]=useState(0);
  useEffect(function(){
    if(typeof ensureReleaseNotes!=="function") return;
    // Se piden ya; repintar la app con ellas espera a que la ardilla de la carga se pose.
    ensureReleaseNotes().then(mcEnTierra).then(function(){ setRnTick(function(n){ return n+1; }); });
  },[]);
  // Se mira al programarla y otra vez al ir a abrirla: mientras espera puede salir el recorrido o el candado.
  const newsLibre=useRef(false); newsLibre.current=!(state.onboarded===false||locked||showAuth||tutOpen);
  useEffect(function(){
    if(newsDone.current) return;
    // Espera a que la app esté lista (no encima del onboarding/candado/login/tour).
    if(!newsLibre.current) return;
    var seen=null; try{ seen=localStorage.getItem("_seenVersion"); }catch(e){}
    /* SE COMPARA POR VERSIÓN BASE, NO por el sello exacto (bug 2026-08-05: «me sale en beta
       todo el rato para actualizar, no sé porqué»). En beta el sello lleva sufijo de compilación
       (4.15.0.4) que sube en CADA push aunque la versión de cara al usuario (VERSION, las notas)
       sea la misma — hoy mismo salieron 4-5 compilaciones de la 4.15.0. Comparando el sello a
       pelo, el popup de Novedades volvía a saltar en cada una de ellas con las MISMAS notas: no
       hay nada nuevo que contar y aun así interrumpe. `betaChecklist`/`WhatsNew` ya casan por
       base (`mcVerBase`) para saber qué versión estás viendo; a esta puerta le faltaba el mismo
       criterio. En estable la base y el sello son el mismo string, así que no cambia nada para
       el resto de la familia. */
    if(seen===mcVerBase(CONFIG.APP_VERSION)){ newsDone.current=true; return; }   // ya vista esta versión
    if(newsTimer.current) return;                                     // ya programado: no reprogramar ni cancelar
    // OJO: NO sellamos aquí ni devolvemos cleanup que mate el timer — un re-render que cambie las
    // deps cancelaría el popup y, al re-entrar ya sellado, no volvería a disparar (bug 2026-07-12).
    // Sellamos al DISPARAR. Los usuarios nuevos ya vienen sellados por el onboarding (finish).
    // Y no sale hasta que la ardilla de la carga se posa (22/12): si la nube tardaba, se abría DETRÁS de la
    // cortina, le tapaba el botón y no había voltereta; si no, le salía debajo en pleno vuelo.
    // Ni hasta que sus notas están leídas, que se leen en ese momento: abierta antes, entraba vacía y a tirones.
    // Segundo y medio como mucho, por si la red no contesta.
    newsTimer.current=setTimeout(function(){ mcAlPosarse(function(){
      Promise.race([ensureReleaseNotes(),new Promise(function(ok){ setTimeout(ok,1500); })]).then(function(){
        newsTimer.current=null;
        if(newsDone.current||!newsLibre.current) return;
        newsDone.current=true;
        try{ localStorage.setItem("_seenVersion",mcVerBase(CONFIG.APP_VERSION)); }catch(e){}
        setWhatsNew(true);
      });
    }); },420);
  },[state.onboarded,locked,showAuth,tutOpen]);
  // El calendario pertenece a la sesión que lo envió. No borrarlo durante el arranque
  // mientras se restaura la sesión, ni dejar importes del titular anterior tras salir.
  const alertOwner=useRef(null);
  // La identidad y el dueño de la cartera pueden ser distintos al compartir datos.
  // Solo se compara la pareja en memoria. Al puente no se envía ninguno de los dos.
  const alertCap=typeof window!=="undefined"&&window.Capacitor;
  const iosAlerts=alertCap&&alertCap.getPlatform&&alertCap.getPlatform()==="ios";
  const alertDataOwner=uid&&iosAlerts&&!mcSandbox()?mcDataUidDe(uid):null;
  const alertAccount=alertDataOwner&&mcLocalEsDeDatos(state,uid,alertDataOwner)?uid+"|"+alertDataOwner:null;
  useEffect(function(){
    if(!iosAlerts||mcSandbox()) return;
    if((alertOwner.current&&alertOwner.current!==alertAccount)||(alertDataOwner&&!alertAccount)){
      const bridge=natPlugin();
      if(bridge&&bridge.setAlertData) bridge.setAlertData({charges:[],signedOut:true}).catch(function(){});
    }
    alertOwner.current=alertAccount;
  },[alertAccount,alertDataOwner]);
  // Calendario de cargos del mes (fijos + cuotas) para el intercambio con el nativo: lo usan
  // el efecto de avisos de la víspera Y el push al AlertCheckWorker — misma lista en ambos.
  const alertCalendar=useMemo(function(){
    // El último día del mes la víspera ya es del mes siguiente: el worker solo avisa si el
    // calendario es del mes de MAÑANA, y con el del mes en curso el alquiler o la cuota del
    // día 1 no avisaban nunca (f860b). Ese día se manda el mes siguiente, sin nada cobrado aún.
    const sig=totals.today===new Date(totals.curYear,totals.curMonth,0).getDate();
    const cap=typeof window!=="undefined"&&window.Capacitor;
    const ios=!!(cap&&cap.getPlatform&&cap.getPlatform()==="ios");
    const month=function(sig){
      const cm=sig?totals.curMonth%12+1:totals.curMonth, cy=sig&&totals.curMonth===12?totals.curYear+1:totals.curYear, td=sig?0:totals.today;
      const ym=cy+"-"+String(cm).padStart(2,"0");
      const charges=[];
      const eveMes=ios?null:receiptEveProducer(state,totals);
      // El texto de la víspera del día 1 es el neutro: su fecha es la de mañana, no la del mes en curso.
      // Cargo de los días 1-3 que el banco adelantó al último hábil de este mes: ya está pagado.
      const adelantadoFijo=function(e,d,amt){
        return cobradoAdelantado(state,accOf(e),e.name,amt,totals.curYear,totals.curMonth,totals.today,d);
      };
      const eveOf=sig?function(c,bank){ const ev=eveMes(c,bank); if(c.day===1) ev.dueOn=ym+"-01"; return ev; }:eveMes;
      (state.fixed||[]).forEach(function(e){
        // Pausado = este mes no se cobra: avisar la víspera de algo que no llega sería mentir.
        if(!occursIn(e,cm,cy)||fixedSinCobroIn(e,cy,cm)) return;
        if(isPaidIn(e,cm,td,cy,state)||fixedPagadoFuera(state,e,cy,cm,td)) return;
        const d=dayIn(e,cm,cy); const amt=occAmountIn(e,cm,cy)||0;
        if(d==null||!(amt>0)) return;
        if(sig&&adelantadoFijo(e,d,amt)) return;
        const c={id:String(e.id),name:e.name||(ios?t("ios_bill"):"Recibo"),amount:+amt.toFixed(2),day:d};
        if(!ios) c.eve=eveOf(c,e.account);
        charges.push(c);
      });
      (state.debts||[]).forEach(function(d){
        if(!debtActive(d)||!(d.monthly>0)) return;
        // Sin día se avisa la víspera del 1, como siempre; pasado el 1 no hay fecha de la que avisar.
        if(!sig&&debtSinDia(d)) return;
        const cp=debtCuotaPartes(state,d,cy,cm,td);
        if(cp.paid||ios&&!(cp.falta>0)) return;
        if(sig&&cobradoAdelantado(state,accOf(d),d.name,cp.falta,totals.curYear,totals.curMonth,totals.today,debtChargeDay(d,cy,cm,state))) return;
        const c={id:"debt_"+d.id,name:d.name||(ios?t("ios_instalment"):"Cuota"),amount:+cp.falta.toFixed(2),day:debtChargeDay(d,cy,cm,state)};
        if(!ios) c.eve=eveOf(c,d.account);
        charges.push(c);
      });
      const fired=[];
      charges.forEach(function(c){ try{ if(localStorage.getItem("_rc1_"+c.id+"_"+ym)==="1") fired.push(c.id); }catch(e){} });
      if(ios) charges.forEach(function(c){
        // dayIn conserva el tipo de la ficha. El puente Swift espera un entero en JSON.
        c.day=Number(c.day);
        c.generic={title:t("rc_title_tmrw"),body:tf("rc_body_tmrw",{name:c.name,x:eur(c.amount)})};
        c.ym=ym;
        c.sent=fired.indexOf(c.id)>=0;
      });
      return {ym:ym,charges:charges,fired:fired};
    };
    const cal=month(sig);
    // Sin worker que refresque a fin de mes, se entrega también el calendario siguiente.
    // Swift conserva por orden de fecha lo que cabe. Cada sello pertenece a su propio mes.
    if(ios){
      cal.ios=true;
      if(!sig) cal.charges=cal.charges.concat(month(true).charges);
    }
    return cal;
  },[state.fixed,state.debts,state.oneoffs,state.flows,state.accounts,state.obAccounts,state.expenses,state.bankTx,
     state.deleted,state.reciboNo,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner,
     state.obBalAt,state.lastTrSync,state.lastTrCash,state.bankIssues,state.settings,totals,calendarDay,CURLANG,DISP.k,DISP.sym]);
  const alertCalendarOf=function(){ return alertCalendar; };
  // Recordatorio de recibos: TODOS avisan LA VÍSPERA (petición 2026-07-18: «el banco no te
  // avisa, la app podría»); los gordos además con 2–3 días de antelación como hasta ahora.
  // Incluye también las cuotas de deuda. Una noti por cargo y mes. Importes con eur() EXACTO:
  // redondear aquí hizo que «la luz» saliera como 90 € cuando el cargo real era 89,54 (2026-07-21).
  useEffect(function(){
    if(state.onboarded===false||locked||showAuth) return;
    if(mcSandbox()) return;
    const nat=natPlugin();
    if(!nat||!nat.showNotification) return;
    const today=totals.today||new Date().getDate();
    const cm=totals.curMonth,cy=totals.curYear;
    const minAmt=Math.max(80, (totals.fijosMensual||0)*0.12);
    const cal=alertCalendarOf();
    if(cal.ios&&!alertAccount) return;
    // El último día el calendario ya es del mes siguiente: los sellos de este mes van con su mes.
    const ym=cy+"-"+String(cm).padStart(2,"0");
    let cancelled=false;
    const messageOf=function(id,name,amt,mes){
      const c=cal.ym===(mes||ym)&&cal.charges.find(function(c){ return c.id===id; });
      return c&&c.eve||{title:t("rc_title_tmrw"),body:tf("rc_body_tmrw",{name:name||"?",x:eur(amt)})};
    };
    // Tocar el aviso abre ESE recibo o ESA cuota en Plan (f860b: abría Inicio y había que buscarlo).
    const notify=function(key,title,body,id){
      // A las 08:00 aún no hay sello. La víspera en iOS es exclusivamente del sistema.
      if(cal.ios&&key.indexOf("_rc1_")===0) return;
      try{ if(localStorage.getItem(key)==="1") return; localStorage.setItem(key,"1"); }catch(err){}
      try{ nat.showNotification({title:title,body:body,gotoTarget:"recibo|"+id}).catch(function(){}); }catch(err){}
    };
    const run=function(){
      if(cancelled) return;
      // El intercambio de sellos puede resolver tras medianoche: ese cálculo ya no es de hoy.
      const now=new Date();
      if(totals.curYear!==now.getFullYear()||totals.curMonth!==now.getMonth()+1||totals.today!==now.getDate()) return;
      (state.fixed||[]).forEach(function(e){
        if(!occursIn(e,cm,cy)||fixedSinCobroIn(e,cy,cm)) return;
        const d=dayIn(e,cm,cy); if(d==null) return;
        if(isPaidIn(e,cm,today,cy,state)||fixedPagadoFuera(state,e,cy,cm,today)) return;
        const amt=occAmountIn(e,cm,cy)||0;
        if(!(amt>0)) return;
        const daysLeft=d-today;
        if(daysLeft===1){
          const msg=messageOf(String(e.id),e.name,amt);
          notify("_rc1_"+e.id+"_"+ym, msg.title, msg.body, e.id);
        } else if(amt>=minAmt && daysLeft>=2 && daysLeft<=3){
          notify("_rc_"+e.id+"_"+ym+"_"+d, t("rc_title"), tf("rc_body",{name:e.name||"?",x:eur(amt),d:String(d)}), e.id);
        }
      });
      // cuotas de deuda (hipoteca, financiaciones…): también avisan la víspera
      (state.debts||[]).forEach(function(d){
        if(!debtActive(d) || !(d.monthly>0)) return;
        const cp=debtCuotaPartes(state,d,cy,cm,today);
        if(cp.paid) return;
        if(debtChargeDay(d,cy,cm,state)-today!==1) return;
        const msg=messageOf("debt_"+d.id,d.name,cp.falta);
        notify("_rc1_debt_"+d.id+"_"+ym, msg.title, msg.body, "debt_"+d.id);
      });
      // Lo de primeros de mes se avisa desde el mes anterior (f860b): la víspera del día 1 el
      // último día, y los gordos con 2–3 días de antelación, como dentro del mes.
      const fin=new Date(cy,cm,0).getDate();
      if(today<fin-2) return;
      const nm=cm%12+1, ny=cm===12?cy+1:cy, nym=ny+"-"+String(nm).padStart(2,"0");
      (state.fixed||[]).forEach(function(e){
        if(!occursIn(e,nm,ny)||fixedSinCobroIn(e,ny,nm)) return;
        const d=dayIn(e,nm,ny); if(d==null) return;
        const daysLeft=fin-today+d;
        if(daysLeft>3) return;
        if(isPaidIn(e,nm,0,ny,state)||fixedPagadoFuera(state,e,ny,nm,0)) return;
        const amt=occAmountIn(e,nm,ny)||0;
        if(!(amt>0)) return;
        if(cobradoAdelantado(state,accOf(e),e.name,amt,cy,cm,today,d)) return;
        if(daysLeft===1){
          const msg=messageOf(String(e.id),e.name,amt,nym);
          notify("_rc1_"+e.id+"_"+nym, msg.title, msg.body, e.id);
        } else if(amt>=minAmt&&daysLeft>=2){
          notify("_rc_"+e.id+"_"+nym+"_"+d, t("rc_title"), tf("rc_body",{name:e.name||"?",x:eur(amt),d:String(d)}), e.id);
        }
      });
      if(today!==fin) return;
      (state.debts||[]).forEach(function(d){
        if(!debtActive(d)||!(d.monthly>0)||debtChargeDay(d,ny,nm,state)!==1) return;
        const cp=debtCuotaPartes(state,d,ny,nm,0);
        if(cp.paid||!(cp.falta>0)) return;
        if(cobradoAdelantado(state,accOf(d),d.name,cp.falta,cy,cm,today,1)) return;
        const msg=messageOf("debt_"+d.id,d.name,cp.falta,nym);
        notify("_rc1_debt_"+d.id+"_"+nym, msg.title, msg.body, "debt_"+d.id);
      });
    };
    // ANTES de avisar, sella lo que el NATIVO ya avisó. Este efecto corría en paralelo al
    // intercambio de sellos (asíncrono) y ganaba la carrera: el worker había avisado la víspera
    // con el importe exacto y al abrir la app salía una SEGUNDA noti redondeada (bug 2026-07-21).
    const pushCalendar=function(){
      if(!nat.setAlertData){ run(); return; }
      try{
        nat.setAlertData(cal).then(function(r){
          // La respuesta de una cartera que ya se cerró no puede sellar la siguiente.
          if(cal.ios&&cancelled) return;
          ((r&&r.fired)||[]).forEach(function(id){ try{ localStorage.setItem("_rc1_"+id+"_"+cal.ym,"1"); }catch(e){} });
          run();
        }).catch(run);
      }catch(e){ run(); }
    };
    pushCalendar();
    // Si dio permiso en Ajustes, al regresar puede que no cambie ni el día ni la cartera.
    const resume=function(){ if(document.visibilityState==="visible") pushCalendar(); };
    if(cal.ios) document.addEventListener("visibilitychange",resume);
    return function(){
      cancelled=true;
      if(cal.ios) document.removeEventListener("visibilitychange",resume);
    };
  },[state.onboarded,locked,showAuth,alertCalendar,alertCalendar.ios&&alertAccount]);

  // Empuja el calendario de recibos del mes al NATIVO (APK ≥29): AlertCheckWorker avisa la
  // víspera aunque la app esté CERRADA. Intercambio de sellos para no avisar dos veces:
  // mandamos lo que la web ya avisó (_rc1_*) y sellamos lo que avisó el nativo. Se mantiene
  // aparte del efecto de arriba para que el calendario llegue al worker TAMBIÉN con la app
  // bloqueada o a medio onboarding (el de arriba sale temprano en esos casos).
  useEffect(function(){
    if(mcSandbox()) return;
    const nat=natPlugin();
    if(!nat||!nat.setAlertData||alertCalendar.ios) return;
    const cal=alertCalendarOf();
    try{
      nat.setAlertData(cal).then(function(r){
        ((r&&r.fired)||[]).forEach(function(id){ try{ localStorage.setItem("_rc1_"+id+"_"+cal.ym,"1"); }catch(e){} });
      }).catch(function(){});
    }catch(e){}
  },[alertCalendar]);

  // Avisos de presupuesto al cruzar 50/80/95/100% (petición 2026-07-18). Una noti por umbral
  // y mes; si al abrir ya vas por el 97%, solo suena el umbral MÁS ALTO (los demás se sellan
  // en silencio para no disparar tres de golpe). Suena también como toast en la app.
  // Misma cifra que Inicio: desactivar Mi ciclo no debe borrar el gasto mensual
  // de los avisos aunque Gastos esté en Balance (feedback 2026-09-30).
  // accounts + settings enteros en deps: dashboardBudgetStats → expenseBankEnts (B09-A2 /
  // 2026-09-07). Sin ellos, quitar/añadir un banco de gasto diario no reevaluaba el % y
  // podía dejar selladas (o sin disparar) las banderas _bn* del mes.
  // settings entero también re-corre al cambiar expenseOrder (arrastre 4.19.0): inofensivo
  // porque _bn* son idempotentes y `seen` impide repetir el toast/noti.
  useEffect(function(){
    if(state.onboarded===false||locked) return;
    // Antes de restaurar la sesión no hay permiso para avisar ni se debe gastar el sello.
    if(typeof alertCalendar!=="undefined"&&alertCalendar.ios&&(!alertAccount||showAuth)) return;
    const bs=dashboardBudgetStats(vista);
    const bud=bs.budget!=null?bs.budget:0; if(!(bud>0)) return;
    const spent=Math.max(0, bs.against||0);
    const pct=spent/bud*100;
    // Sin ciclo se conserva la clave histórica de aviso; al cobrar, el inicio real
    // abre otra tanda de avisos aunque siga siendo el mismo mes del calendario.
    const ym=bs.cycle?String(bs.periodStart):new Date().toISOString().slice(0,7);
    let fired=false;
    [100,95,80,50].forEach(function(th){
      if(pct<th) return;
      const k="_bn"+th+"_"+ym;
      let seen=true;
      try{ seen=localStorage.getItem(k)==="1"; localStorage.setItem(k,"1"); }catch(e){}
      if(seen||fired) return;
      fired=true;
      const msg=function(){ return tf("bn_"+th,{x:eur0(spent),b:eur0(bud),p:Math.round(pct)}); };
      showToast(msg);
      const nat=natPlugin();
      if(nat&&nat.showNotification){ try{ nat.showNotification({title:"Fuvy",body:msg()}).catch(function(){}); }catch(e){} }
    });
  },[state.onboarded,locked,typeof alertCalendar!=="undefined"&&alertCalendar.ios&&!showAuth&&alertAccount,state.expenses,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner,state.budget,vista.reservaLog,state.accounts,state.settings].concat(stateDeps(state,RECIBO_STATE)));
  // Snapshot diario del total invertido (€) para el gráfico de evolución (#6). Se actualiza si cambia valor/coste hoy.
  const invSnapRef=useRef("");
  useEffect(function(){
    if(!(totals.invested>0)||totals.fxMissing>0) return;
    const today=netWorthDay();
    const v=+totals.invested.toFixed(2);
    const c=+(totals.investedCost||0).toFixed(2);
    const key=today+"|"+v+"|"+c;
    if(invSnapRef.current===key) return;
    invSnapRef.current=key;
    set(function(s){
      const h=recordInvSnapshot(s.invHistory, today, v, c);
      return h===s.invHistory?s:Object.assign({},s,{invHistory:h});
    },false);
  },[totals.invested, totals.investedCost, totals.fxMissing,calendarDay]);

  // Una edición manual sólo acredita su fecha: no se proyecta el precio nuevo hacia atrás.
  const assetSnapRef=useRef(state.assets);
  useEffect(function(){
    const previous=assetSnapRef.current;assetSnapRef.current=state.assets;
    const today=netWorthDay();
    if(recordAssetValues(state.assetValueHistory,today,state.assets,previous)===state.assetValueHistory)return;
    set(function(s){
      const h=recordAssetValues(s.assetValueHistory,today,s.assets,previous);
      return h!==s.assetValueHistory?Object.assign({},s,{assetValueHistory:h}):s;
    },false);
  },[state.assets,calendarDay]);

  /* «Te aviso si veo un cobro parecido» (chat de la ardilla): qué cargo toca sale de public/chat-bajas.js, que solo se pide con algo
     vigilado. Con cuenta espera a la nube: otro móvil pudo avisarlo ya. */
  useEffect(function(){
    if(!(state.subsVigila||[]).length||state.onboarded===false||locked||showAuth||mcSandbox()||alertDataOwner&&!alertAccount) return;
    let vivo=true;
    const tm=setTimeout(function(){
      trozoCarga("chat-bajas.js","cbAvisa").then(function(){
        const read=cloudReadRef.current, quien=sessionRef.current?sessionRef.current.user.id:null;
        if(!vivo||(uid||null)!==quien||uid&&!(read&&read.owner===uid&&read.ready&&read.valid)||cloudPullRef.current&&cloudPullRef.current.merging) return;
        window.cbAvisa(stateRef.current,{nat:natPlugin(),toast:showToast,set:set});
      }).catch(function(){});
    },3000);
    return function(){ vivo=false; clearTimeout(tm); };
  },[uid,alertDataOwner,alertAccount,state.subsVigila,state.subsAvisado,state.expenses,state.onboarded,locked,showAuth,state[cloudMergeKey.current]]);
  // GAMIFICACIÓN: detecta logros nuevos y subidas de nivel → toast/confeti (1ª vez siembra sin avisar).
  useEffect(function(){
    const g=gamifOf(vista, totals, budgetStreak);
    const stored=state.badges||[];
    const nowUnlocked=g.badges.filter(function(b){return b.unlocked;}).map(function(b){return b.id;});
    const fresh=nowUnlocked.filter(function(id){ return stored.indexOf(id)<0; });
    const seeded=state.gmLevel!=null;
    const levelUp=seeded && g.lvl>state.gmLevel;
    if(!fresh.length && !levelUp && seeded) return;
    set(function(s){ return Object.assign({},s,{badges:Array.from(new Set((s.badges||[]).concat(nowUnlocked))),gmLevel:g.lvl}); },false);
    if(levelUp){ showToast(tf("gm_levelup",{n:g.lvl+1})); }   // rediseño 1c: subir de nivel = aviso tranquilo, sin confeti (el confeti se reserva a metas)
    else if(fresh.length && seeded){ showToast(tf("gm_badge_new",{x:t("gm_b_"+fresh[0])})); }
  },[state.expenses,state.goals,state.budget,state.budgetByMonth,state.trRewardsTotal,
     state.accounts,vista.reservaLog,state.settings&&state.settings.expenseBanks,
     state.settings&&state.settings.gTotalMode,budgetStreak].concat(stateDeps(state,RECIBO_STATE)));
  const fetchPrices=function(silent){
    refreshFx();   // y también al pulsar "Precios USD"
    const withTicker=state.investments.filter(function(i){ return i.ticker; });
    if(withTicker.length===0){ if(!silent) showToast(t("pr_no_tickers")); return Promise.resolve(); }
    if(!(cloud.enabled() && uid)){ if(!silent) showToast(t("pr_login")); return Promise.resolve(); }
    if(!silent){ setPricing(true); showToast(t("pr_updating")); }
    const symbols=Array.from(new Set(withTicker.map(function(i){ return String(i.ticker).toUpperCase(); })));
    return Promise.resolve(cloud.prices(symbols)).then(function(data){
      if(data && data.ok===false) throw new Error(data.error||"el servidor devolvió un error");
      const prices = data && (data.prices||data.quotes||data); // admite {prices:{...}} o {...}
      // si el servidor responde OK pero sin cotizaciones, no es "sin cambios": es un fallo de Finnhub
      if(!prices || Object.keys(prices).length===0){
        if(!silent) showToast("✕ "+t("pr_none"));
        return;
      }
      // cuántos tickers nuestros llegan con precio válido (se calcula desde el estado actual,
      // no dentro del updater de set() que corre en diferido y dejaría el conteo en 0)
      const matched=state.investments.filter(function(i){
        return i.ticker && i.shares && prices[i.ticker]!=null && parseFloat(prices[i.ticker])>0;
      });
      set(function(prev){
        const inv=prev.investments.map(function(i){
          if(i.ticker && prices[i.ticker]!=null){
            const price=parseFloat(prices[i.ticker]);
            if(price>0 && i.shares){ return Object.assign({},i,{value:+(i.shares*price).toFixed(2)}); }
          }
          return i;
        });
        return Object.assign({},prev,{investments:inv,lastPriceSync:Date.now()});
      });
      if(!silent) showToast(matched.length>0?("✓ "+matched.length+" precios actualizados"):"Sin cambios");
    }).catch(function(err){
      if(!silent) showToast(errTxt(err));
    }).then(function(){ if(!silent) setPricing(false); });
  };

  const tabIds = tabOrderOf(state);
  // El carril se instala una vez. Al retomarlo, el cierre inicial no sabe qué
  // vecinas se montaron después. Pedir el mismo estado tras un cambio de pestaña
  // ejecutaba App de nuevo aunque React no llegara a pintar nada (30 de 62).
  const montadasRef=useRef(mountedTabs);
  useLayoutEffect(function(){ montadasRef.current=mountedTabs; },[mountedTabs]);
  const prepMountId=function(id){
    if(!id||nativo&&montadasRef.current[id]) return;
    setMountedTabs(function(m){ return m[id]? m : Object.assign({},m,{[id]:true}); });
  };
  const prepMountTab=function(i){ prepMountId(tabIds[i]); };
  // startTransition: la animación del track va primero; React monta la pestaña en segundo plano.
  const goTab=function(i,deslizando){
    // `tabRef` y no `tab`: este cierre viaja dentro de las páginas memoizadas (ver `contenidos`
    // más abajo), que a propósito NO se rehacen al cambiar de pestaña. Leyendo `tab` se quedaría
    // con el de cuando se construyó la página y, si coincidiera con el destino, este `return`
    // temprano se tragaría el salto: «Ver más → Gastos» sin hacer nada.
    if(i<0||i>=tabIds.length) return;
    if(!deslizando&&nativo&&avisoBarra.current) avisoBarra.current(null);
    if(i===tabRef.current){ if(!deslizando&&carril.current) carril.current.ir(i,true); return; }
    /* TODO EN LA MISMA TRANSICIÓN, Y ESTO ERA EL LAG QUE ÉL SEGUÍA NOTANDO (2026-07-27).
       `revealNav()` y los `prepMount*` son `setState` URGENTES, mientras que el cambio de pestaña
       iba en `startTransition`: React los atiende en carriles distintos, así que al soltar el dedo
       se renderizaba App DOS VECES —una urgente y otra de transición— justo encima de la animación
       del carrusel. Su repro lo dejó ver: el caso lento no era «Gastos arriba», era que **la barra
       inferior estaba escondida y tenía que reaparecer**, y reaparecer es precisamente lo que
       dispara el render urgente. Medido con frames (que es lo que se nota, no las tareas largas):
         Gastos arriba + barra escondida (su caso lento)   peor frame 100-117 ms
         Gastos arriba + barra ya visible                  peor frame  83 ms
         Gastos bajado (su caso fluido)                    peor frame  83 ms
       Ocultar TODO el contenido de arriba de Gastos no cambiaba nada (100 ms), así que no era lo
       que se pintaba: era el render de más. Con todo en la misma transición, una sola pasada. */
    React.startTransition(function(){
      revealNav();   // cambiar de pestaña siempre muestra la barra (petición 2026-07-17)
      prepMountTab(i);
      if(i>0) prepMountId(tabIds[i-1]);
      if(i<tabIds.length-1) prepMountId(tabIds[i+1]);
      setTab(i);
    });
  };
  // «Ver más» desde Resumen: la pestaña destino conserva su scroll y aterrizabas a mitad de
  // Metas/Gastos (feedback 2026-07-18) → estos enlaces resetean el scroll de la página destino.
  const goTabTop=function(i){
    if(i<0) return;
    goTab(i);
    const pg=trackRef.current&&trackRef.current.children&&trackRef.current.children[i];
    if(pg) mcScrollPagina(pg).scrollTop=0;
  };
  /* Entrar en Gastos a ver movimientos. En transición, para que el cambio de sección y el de pestaña
     salgan en la misma pasada (ver `goTab`). Apuntar sin salir de Gastos no mueve de sección. */
  const goGastosMovs=function(){
    const i=tabIds.indexOf("gastos");
    if(i>=0&&i!==tabRef.current) React.startTransition(gastosVeMovs);
    goTabTop(i);
  };
  /* ADÓNDE LLEVA «Abrir en Cartera ›» DE LA FILA GRIS DE INVERSIONES (Gastos v5, 25/10/2026).
     El destino vive SOLO aquí a propósito: cuando exista la pestaña de inversiones (petición
     del dueño, «ya le añadiremos que se redirija a una tab nueva»), se cambia esta función y
     nada más. Hoy: Cartera, con el bloque «Tus inversiones» arriba. El bloque se puede haber
     reordenado, así que se busca por su marca; se baja con `scrollTop` de la propia página y no
     con `scrollIntoView`, que también movería el carrusel de pestañas. */
  const goInversiones=function(){
    const i=tabIds.indexOf("cartera");
    if(i<0) return;
    goTabTop(i);
    requestAnimationFrame(function(){
      const pg=trackRef.current&&trackRef.current.children&&trackRef.current.children[i];
      const sec=pg&&pg.querySelector('[data-cartera-sec="inversiones"]');
      if(!sec) return;
      const sc=mcScrollPagina(pg);
      sc.scrollTop=Math.max(0,sc.scrollTop+sec.getBoundingClientRect().top-sc.getBoundingClientRect().top-12);
    });
  };

  /* swipe — distingue eje vertical/horizontal, menos sensible */
  const startX=useRef(0), startY=useRef(0), startT=useRef(0), dx=useRef(0), axis=useRef(null), dragging=useRef(false), trackRef=useRef(null);
  const carril=useRef(null), avisoBarra=useRef(null), desdeInicio=useRef(false);
  const nativo=useMemo(function(){
    const c=window.Capacitor;
    return !!(c&&c.getPlatform&&c.getPlatform()==="android"&&!mcIsIOS()&&"onscrollend" in document
      &&typeof ResizeObserver==="function"&&CSS.supports("scroll-snap-stop","always"));
  },[]);
  // En el carril nativo tapar desde el primer arrastre con la misma
  // caja que ya intercepta los toques cuando el panel está abierto.
  // Evita cambiar pointer-events en cada página que se ve por debajo.
  const bloqueoPanel=nativo?"tapada":"gesture-freeze";
  /* Al parar una inercia Chromium puede entregar down y up a la barra y tragarse
     el click. Solo reponer un toque corto en el mismo botón si faltó ese click.
     No repetir un toque real ni convertir un arrastre, el + o un segundo dedo. */
  const toqueBarra=useRef(null);
  const vigilaBarra=function(e){
    const b=e.target.closest(".botnav-tab");
    if(e.type==="pointerdown"){
      toqueBarra.current=b&&e.isPrimary&&e.pointerType==="touch"?{b:b,id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp}:null;
      return;
    }
    const p=toqueBarra.current;
    if(!p) return;
    if(e.type==="pointermove"&&p.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<9) return;
    if(e.type==="pointerup"&&b===p.b&&p.id===e.pointerId&&e.timeStamp-p.t<400&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<9){
      requestAnimationFrame(function(){
        if(toqueBarra.current!==p) return;
        toqueBarra.current=null;
        if(b.isConnected&&b.contains(document.elementFromPoint(p.x,p.y))) b.click();
      });
    }else toqueBarra.current=null;
  };
  const toqueTab=nativo?vigilaBarra:undefined;
  /* PINTAR UNA VEZ POR FRAME, NO UNA POR `touchmove` (2026-09-10, medido en su OnePlus).
     Su queja, con sus palabras: «si desplazas fluido no se nota apenas, es ir LENTO y ahí se nota
     el tirón, no va super smooth». Y tenía razón otra vez: arrastrando despacio, el avance del
     carrusel frame a frame salía así —

         -0,24  -0,25  -0,25  0  -0,25  0  -0,24  0  -0,25  0  -0,25  0 …

     un frame sí y otro no. La pantalla va a 120 Hz y el táctil manda ~2,7 eventos por frame (696
     `touchmove` para 253 frames, muchos con la MISMA marca de tiempo: llegan en ráfaga). Escribir
     `transform` dentro de cada `touchmove` no hace que se pinte más veces —el navegador pinta como
     mucho una vez por frame— pero sí desalinea CUÁNDO se escribe respecto a cuándo se pinta: hay
     frames que se llevan dos escrituras y frames que se quedan sin ninguna.
     Deslizando rápido eso no se ve, porque cada frame avanza varios píxeles y un frame repetido se
     pierde entre los demás. Deslizando despacio el avance es de 0,25 px por frame: la mitad de los
     frames quietos se nota como un temblorcillo. De ahí que solo lo notara yendo lento.

     Arreglo: `touchmove` solo APUNTA a dónde va el dedo; el `transform` se escribe en un
     `requestAnimationFrame`, o sea exactamente una vez por frame pintado y pegado al reloj de la
     pantalla. Es el patrón de siempre para arrastres, y aquí además cuesta menos trabajo que antes.
     ⚠ La animación de soltar (`animarA`) NO pasa por aquí: escribe su propio transform y hay que
     cancelar el rAF del arrastre antes, o se pelean por el mismo elemento. */
  const dragRaf=useRef(0), dragOff=useRef(null);
  // Lo último que se vio con el dedo puesto: hora del fotograma, dónde y a qué velocidad (null: aún no se sabe).
  const pintado=useRef(null);
  const anotaPintado=function(a,now,x){
    const dt=a?now-a.t:0;
    if(!a) return {t:now,x:x,v:null,mov:null};
    if(dt<=0) return a;
    // Un fotograma suelto sin muestra del dedo no es que se haya parado, ni el que trae las dos va el doble: la media.
    const mov=(x-a.x)/dt;
    return {t:now,x:x,v:mov&&a.mov!==0?mov:(mov+(a.mov||0))/2,mov:mov};
  };
  const pintarArrastre=function(now){
    dragRaf.current=0;
    const el=trackRef.current, off=dragOff.current;
    /* `axis` también, no solo `dragging` (lo caza Cursor en la review): si el dedo se va en
       vertical a mitad del gesto, el arrastre de pestañas deja de mandar pero el rAF seguía vivo
       reescribiendo el último `off` hasta que el dedo se levantaba. No se ve —el valor es el
       mismo— pero es un bucle por frame haciendo trabajo para nada, y justo en el momento en que
       el usuario está scrolleando y hace falta cada milisegundo. */
    if(!el || off==null || !dragging.current || axis.current!=="x") return;
    el.style.transform="translate3d("+off+"px,0,0)";
    pintado.current=anotaPintado(pintado.current,now,off);
    dragRaf.current=requestAnimationFrame(pintarArrastre);
  };
  const pedirPintado=function(px){
    dragOff.current=px;
    if(!dragRaf.current) dragRaf.current=requestAnimationFrame(pintarArrastre);
  };
  const pararPintado=function(){
    if(dragRaf.current){ cancelAnimationFrame(dragRaf.current); dragRaf.current=0; }
    dragOff.current=null;
  };
  /* ⚠ DÓNDE EMPIEZA A MOVERSE EL CARRUSEL — el tironcillo que él lleva viendo desde el 10/9.
     MEDIDO en su móvil (OnePlus 13, toques reales por `adb input swipe`, no sintéticos):
       lento  → el dedo se mueve 721 ms sin que la pantalla responda, y entonces salta 36,1 px.
       rápido → el mismo hueco de ~30 px, pero solo 173 ms, y salta 37,1 px.
     Mismo salto, cuatro veces menos silencio. Por eso decía «si desplazas fluido no se nota
     apenas, es ir lento y ahí se nota»: lo que se ve no es el salto, es el TIEMPO callado antes.

     El hueco viene de la guarda de arriba, que no suelta el eje horizontal hasta `|ddx|>36` para
     que el carrusel no le robe el scroll vertical. Esa guarda se queda: quitarla es volver al bug
     de la deriva lateral. Lo que NO tiene por qué pasar es que, al soltarse, pinte los 36 px
     acumulados DE GOLPE. Con el ancla, el carrusel arranca en 0 y sigue al dedo 1:1 desde ahí.

     ⚠ El ancla es SOLO para lo que se ve. `dx.current` sigue siendo el recorrido crudo, porque de
     él dependen el umbral de cambio de pestaña, el flick y el premontado de la vecina; restarle 36
     también a eso pediría 108 px para cambiar de pestaña y el gesto se volvería pesado. */
  const ancla=useRef(0);
  const arrastreDesde=useRef(0);
  const trackW=useRef(0);   // ancho del carrusel, medido al empezar el gesto (ver onMove)
  const prepped=useRef(0);    // qué vecina se ha premontado ya EN ESTE gesto (ver onMove)
  /* EL CARRUSEL SE MUEVE EN PÍXELES, NO EN PORCENTAJES — y esto valía la mitad del lag.
     Iba con `translateX(-100%)`, y un porcentaje en un `transform` se resuelve contra el ancho
     del propio elemento, o sea que **hay que consultar el layout para saber a cuántos píxeles
     equivale**. En un valor fijo eso se hace una vez; escrito en cada `touchmove` durante un
     arrastre, se paga por frame y saca el gesto del compositor. Medido en el escenario del
     rechazo (scroll en Deudas → deslizar, CPU x12): **146 → 76 ms** de tareas largas solo por
     este cambio. Con `translate3d(px,0,0)` no hay nada que resolver y además el `,0,0` pide capa
     propia explícitamente.
     Se usa en TODAS las escrituras del track, no solo en la del arrastre: si unas fueran en `%` y
     otras en píxeles, la transición al soltar interpolaría entre dos listas de funciones
     distintas y el navegador caería a interpolar matrices. */
  /* LA BARRA DE ABAJO DESENFOCA LO QUE PASA POR DETRÁS, Y ESO SE PAGA EN CADA FRAME (2026-07-27).
     Su repro, que es el que lo destapó: «cuando en Gastos estás ARRIBA DEL TODO… vas a Deudas, te
     mueves, y vuelves a Gastos: hay lag. Si en Gastos estabas abajo, no hay nada de lag, va ultra
     fluido». La diferencia entre los dos casos es que al bajar en una lista **la barra inferior se
     esconde**, y una barra escondida no tiene nada que desenfocar.

     `.botnav` lleva `backdrop-filter: blur(16px)`: el navegador tiene que recalcular el desenfoque
     cada vez que cambia lo que hay detrás — y al deslizar entre pestañas, detrás se mueve la app
     entera. Medido: la barra se repinta 47 veces en un solo gesto. Y acotado con el tope teórico:

       barra visible, con desenfoque (como estaba)   181 ms
       barra visible, SIN desenfoque                 145 ms
       barra fuera del pintado (tope teórico)        141 ms

     O sea que el coste de la barra durante un desliz es CASI TODO su desenfoque, y quitarlo se
     lleva prácticamente el máximo posible. Como el diseño no se toca (petición suya), se apaga
     solo mientras hay movimiento y vuelve al terminar: exactamente lo que ya se hace con el velo
     del perfil, que tampoco desenfoca durante el arrastre. A 0,42 s de transición nadie ve la
     diferencia; lo que sí se nota es el tirón. */
  const navBlurT=useRef(0);
  const navBlurOff=useRef(false);
  const navSinBlur=function(off){
    if(navBlurT.current){ clearTimeout(navBlurT.current); navBlurT.current=0; }
    navBlurOff.current=!!off;
    if(!appShellRef.current) return;
    appShellRef.current.classList.toggle("nav-sin-blur", !!off);
  };
  const navSinBlurTrasTransicion=function(){
    // Respaldo por tiempo: si el asentamiento rAF se cancela a mitad, el desenfoque no se queda.
    if(navBlurT.current) clearTimeout(navBlurT.current);
    navBlurT.current=setTimeout(function(){
      navBlurT.current=0;
      navBlurOff.current=false;
      if(appShellRef.current) appShellRef.current.classList.remove("nav-sin-blur");
    }, 480);
  };
  useEffect(function(){ return function(){ if(navBlurT.current) clearTimeout(navBlurT.current); }; },[]);
  /* Con decimales: `offsetWidth` redondea, y en una pantalla de 390,24 px el carrusel paraba corrido 0,24 px
     por pestaña hasta que la página fija lo corregía de golpe (el salto al final, 26/12/2026). */
  const trackAnchoAhora=function(){ return (trackRef.current&&trackRef.current.offsetWidth&&parseFloat(getComputedStyle(trackRef.current).width))||window.innerWidth||360; };
  const trackX=function(i){ return "translate3d("+(-i*(trackW.current||trackAnchoAhora()))+"px,0,0)"; };
  /* Host de scroll nativo (ola = stretch de Android como Ajustes). En reposo la pestaña activa
     pasa a `position:fixed` (`.page-scroll-host`) y el track aparca con `left` SIN transform —
     un ancestro con transform mata el overscroll nativo (medido 5/8 en su Oppo). Al deslizar
     tabs se sale del modo y vuelve el translate3d.

     ⚠ Las clases van también en el `className` de React (`hostTab`). Si solo se ponían por
     `classList`, el primer `setNavHidden` del fling re-renderizaba App y React pisaba el
     atributo a `"page"` / `"track"` → se perdía el fixed a mitad del momentum y la ola del
     flick no salía (el tirón con el dedo ya abajo sí, porque no había setState en ese momento). */
  const scrollHostOn=useRef(false);
  const [hostTab,setHostTab]=useState(0);
  const hostTabRef=useRef(0);
  const leaveScrollHost=function(){
    const el=trackRef.current; if(!el) return;
    const w=trackW.current||trackAnchoAhora();
    let i=tabRef.current;
    // ANTES de quitar el host: mismo padding ST+10 sin fixed (ver `.scroll-host-swipe` en shell).
    // Si se pone después, un frame con padding 6px + scrollTop viejo corta la cabecera.
    // La clase la SELLA React vía `hostTab<0` (className del track); classList es refuerzo
    // hasta el re-render. html.* evita depender de :has en WebViews viejos.
    el.classList.add("scroll-host-swipe");
    try{ document.documentElement.classList.add("scroll-host-swipe"); }catch(e){}
    // Si estábamos aparcados con left, recuperar transform antes de arrastrar
    if(scrollHostOn.current){
      const leftPx=parseFloat(el.style.left);
      if(!isNaN(leftPx)) i=Math.round(-leftPx/w);
      el.style.left="";
      el.classList.remove("scroll-host-park");
      el.style.transform="translate3d("+(-(i*(trackW.current||w)))+"px,0,0)";
    }
    const pgs=el.children;
    for(let k=0;k<pgs.length;k++){
      if(pgs[k]&&pgs[k].classList) pgs[k].classList.remove("page-scroll-host");
    }
    scrollHostOn.current=false;
    if(hostTabRef.current!==-1){ hostTabRef.current=-1; setHostTab(-1); }
    try{ if(viewportRef.current) viewportRef.current.classList.remove("scroll-host-open"); }catch(e){}
    try{ if(appShellRef.current) appShellRef.current.classList.remove("scroll-host-on"); }catch(e){}
  };
  const enterScrollHost=function(i){
    const el=trackRef.current; if(!el) return;
    // Solo bloquear si el carrusel se está ARRASTRANDO ahora. Antes: `if(dragging) return`
    // y si el asentamiento (rAF) acababa con un dedo nuevo puesto, NUNCA se re-entraba —
    // estado random «como sin parches» + tabs/ola muertos hasta ir a Resumen (5/8).
    if(dragging.current && gestureMode.current==="tab") return;
    const w=trackW.current||trackAnchoAhora();
    const toX=-(i*w);
    el.classList.remove("dragging");
    el.classList.add("scroll-host-park");
    el.style.transform="none";
    el.style.left=toX+"px";
    const pgs=el.children;
    for(let k=0;k<pgs.length;k++){
      if(!pgs[k]||!pgs[k].classList) continue;
      pgs[k].classList.toggle("page-scroll-host", k===i);
    }
    // Host ya lleva el padding: quitar el modo gesto (si no, anula el padding del .app).
    el.classList.remove("scroll-host-swipe");
    try{ document.documentElement.classList.remove("scroll-host-swipe"); }catch(e){}
    scrollHostOn.current=true;
    if(hostTabRef.current!==i){ hostTabRef.current=i; setHostTab(i); }
    try{ if(viewportRef.current) viewportRef.current.classList.add("scroll-host-open"); }catch(e){}
    try{ if(appShellRef.current) appShellRef.current.classList.add("scroll-host-on"); }catch(e){}
    endTopClearNow(false);
    try{
      const nav=document.querySelector(".botnav");
      if(nav) nav.classList.remove("botnav-ola-clear");
    }catch(e){}
  };
  // Red de seguridad: si el host se perdió (gesto cancelado / settle a medias), recuperarlo.
  const ensureScrollHost=function(){
    if(nativo) return;
    if(asentando()) return;                               // el asentamiento ya lo pondrá
    if(dragging.current && gestureMode.current==="tab") return;
    /* React vuelve a escribir `className` en cualquier setState. Las refs podían decir «host
       activo» mientras el DOM ya había perdido las dos clases que dejan libre la ola nativa. */
    if(scrollHostOn.current && hostTabRef.current===tabRef.current
      && appShellRef.current&&appShellRef.current.classList.contains("scroll-host-on")
      && viewportRef.current&&viewportRef.current.classList.contains("scroll-host-open")) return;
    enterScrollHost(tabRef.current);
  };
  /* ASENTAR EL CARRUSEL CON rAF, NO CON transition CSS — 2026-07-27, medido en SU móvil.
     La transition de 0,42 s producía exactamente este ritmo al soltar el dedo:
       25 8 25 8 25 8 … (trece veces) → 60 Hz a trompicones durante todo el asentamiento.
     El arrastre con el dedo iba a 8,3 ms clavados (120 Hz). WAAPI igual de malo; acortar la
     transition a 0,18 s dejaba 6 saltos (proporcional). Con rAF escribiendo transform: **0
     saltos**, cuatro veces seguidas. Herramienta: tools/movil/ab-waapi.mjs / huecos.mjs.
     Curva = la misma cubic-bezier(.32,.72,0,1) que tenía el CSS (feedback 2026-07-17). */
  const settleRaf=useRef(0);
  const settleGen=useRef(0);
  const settleTo=useRef(-1);
  /* EN iOS EL ASIENTO VA POR `el.animate()`, NO POR rAF (08/12/2026, «en el iPad va como el culo»).
     Lo de arriba se midió en SU Android y ahí se queda. En la WebView de iOS el rAF va como mucho
     a 60 Hz aunque el iPad sea de 120 y se frena con cualquier pintado lento del hilo principal;
     una animación de `transform` con WAAPI la lleva Core Animation fuera de ese hilo. Misma curva
     y misma duración. `settleAnim` hace en iOS el papel de `settleRaf`: quien pregunta si hay un
     asiento en vuelo, o lo corta, pasa por `asentando()` / `cortarAsiento()`. */
  const settleAnim=useRef(null);
  // Velocidad del dedo al soltar (px/ms), para que en iOS el muelle salga con ella. La deja onEnd
  // y la consume el asiento siguiente: un asiento por toque de pestaña sale con la de siempre.
  const velSuelta=useRef(0);
  /* PEGADO AL DEDO (26/12/2026, solo fuera de iOS, que lleva su propio muelle). La curva fija de 420 ms
     sale siempre igual, así que un dedo rápido se notaba cortado al soltar. `impulso`: dónde y a qué
     velocidad iba lo último pintado, que es de donde sale el muelle; lo deja quien suelta el dedo y lo
     consume el asiento siguiente.
     `recorrido`: últimas posiciones del dedo [ms, px], para medir su velocidad de los últimos ~40 ms y no
     la media del gesto, si no dio tiempo a pintar dos fotogramas. `soltadoEn`: cuándo se levantó, con el
     reloj del dedo.
     `enganche`: pestaña a la que iba el asiento que el dedo ha parado (-1: ninguno). */
  const impulso=useRef(null), recorrido=useRef([]), enganche=useRef(-1), soltadoEn=useRef(0);
  const velDedo=function(ahora){
    const r=recorrido.current, u=r[r.length-1];
    if(!u||ahora-u[0]>60) return 0;   // el dedo ya estaba parado al levantarse
    let a=u;
    for(let k=r.length-2;k>=0&&u[0]-a[0]<40;k--) a=r[k];
    return u[0]>a[0]?(u[1]-a[1])/(u[0]-a[0]):0;
  };
  const soltarEnganche=function(){
    const i=enganche.current; if(i<0) return;
    enganche.current=-1;
    impulso.current={x:trackPxAhora(),v:0};
    asentarTrack(i);
    navSinBlurTrasTransicion();
  };
  const asentando=function(){ return !!(settleRaf.current||settleAnim.current); };
  const cortarAsiento=function(){
    if(settleRaf.current){ cancelAnimationFrame(settleRaf.current); settleRaf.current=0; }
    const a=settleAnim.current;
    if(a){
      settleAnim.current=null;
      // Se deja escrito dónde iba: al cancelar, el track saltaría al destino hasta el siguiente frame.
      const el=trackRef.current;
      if(el) el.style.transform="translate3d("+trackPxAhora()+"px,0,0)";
      try{ a.cancel(); }catch(e){}
    }
  };
  const trackPxAhora=function(){
    const el=trackRef.current; if(!el) return 0;
    const cur=getComputedStyle(el).transform;
    if(!cur||cur==="none") return 0;
    const m=cur.match(/matrix\([^,]+,[^,]+,[^,]+,[^,]+,\s*(-?[\d.]+)/);
    return m?parseFloat(m[1]):0;
  };
  const easeTrack=function(x){
    // Resuelve Y de cubic-bezier(.32,.72,0,1) para progreso X ∈ [0,1].
    var lo=0, hi=1, t=x, i, u, bx;
    for(i=0;i<10;i++){
      t=(lo+hi)/2; u=1-t;
      bx=3*u*u*t*0.32 + 3*u*t*t*0 + t*t*t;
      if(bx<x) lo=t; else hi=t;
    }
    u=1-t;
    return 3*u*u*t*0.72 + 3*u*t*t*1 + t*t*t;
  };
  const VEL_LIBRE=0.43;   // px/ms: por debajo, coger velocidad no se ve
  /* EL MUELLE, uno para el carrusel y para Ajustes. Es una FRENADA: la página sale a la velocidad a la que iba y afloja
     desde el primer fotograma hasta pararse en su sitio. Lo que falta baja como (1-t/T)^n; con n de 2 a 3 sale justo a
     esa velocidad, y si iba más deprisa se acorta T. Hasta la 391 un tope la dejaba a la velocidad del dedo unos 20
     fotogramas, y esa recta se notaba «rara» (26/12/2026).
     SOLO SUBE SI NO LLEGARÍA EN T, por ir el dedo muy despacio, y poco a poco: por fotograma de 120 Hz, ×1,3 como
     mucho y sin cambiar más de una quinta parte de su velocidad mayor. Un muelle de amortiguación crítica, para llegar
     a tiempo, sube siempre; y como el dedo afloja al levantarse, eso es un bache: 5,6 de 40 gestos seguidos, y así 1,5.
     `dt` va acotado: un fotograma perdido se nota menos si la página sigue desde donde estaba que si pega el salto.
     Devuelve lo que falta en cada fotograma; 0, llegó. */
  const muelleDesde=function(imp,toX,compositor){
    const punto=1/(window.devicePixelRatio||1), lado=Math.sign(imp.x-toX);   // un punto real de la pantalla
    let falta=Math.abs(imp.x-toX), v=-imp.v*lado, antes=imp.t||performance.now();   // v>0: hacia su sitio
    // En Ajustes conservar el tiempo según distancia y velocidad, dejando
    // de los 295 ms tres pasos para los últimos tres puntos de pantalla.
    if(compositor&&v<0) v=0;
    let queda=compositor?Math.min(270,Math.max(145,2*falta/(Math.max(v,1.48)+.89))):Math.min(540,300+falta);   // T, en ms: el 99 % del camino, en 500 como mucho
    if(v>0) queda=Math.min(queda,3*falta/v);
    const n=Math.min(3,Math.max(2,v*queda/(falta||1))), cambio=.2*Math.max(Math.abs(v),n*falta/queda);
    return function(now){
      // Al entregar el panel al compositor, continuar el primer paso a la
      // velocidad pintada si aún queda espacio. La aceleración empieza después.
      const dt=Math.min(25,Math.max(0,now-antes)), f=compositor&&antes===imp.t&&v>0?0:dt*.12;
      antes=Math.max(antes,now);
      if(!dt) return lado*falta;
      // Frena hasta tres puntos antes y esos los anda de uno en uno: el final de una frenada seca se ve como un salto.
      let paso=Math.max(0,falta-3*punto)*(queda>dt?1-Math.pow(1-dt/queda,n):1); queda-=dt;
      // Si el dedo iba hacia el otro lado, frena en dos o tres fotogramas y vuelve: no se clava.
      paso=Math.min(paso,dt*(v<0?v+2*cambio*f:Math.min(v+cambio*f,Math.max(VEL_LIBRE,v*Math.pow(1.3,f)))));
      if(paso>=0) paso=Math.min(falta,Math.max(punto,paso));   // no se pasa de largo
      v=paso/dt; falta-=paso;
      return lado*falta;
    };
  };
  const asentarTrack=function(i){
    if(nativo){ if(carril.current) carril.current.ir(i); return; }
    const el=trackRef.current; if(!el) return;
    if(asentando() && settleTo.current===i) return;   // ya vamos ahí: no reiniciar
    cortarAsiento();
    const gen=++settleGen.current;
    const vDedo=velSuelta.current; velSuelta.current=0;
    const imp=impulso.current; impulso.current=null;
    settleTo.current=i;
    leaveScrollHost();   // animar con transform, no con left
    el.classList.remove("dragging");
    const toX=-(i*(trackW.current||trackAnchoAhora()));
    if(document.documentElement.classList.contains("reduce-motion")){
      el.style.transform="translate3d("+toX+"px,0,0)";
      settleTo.current=-1;
      navSinBlur(false);
      enterScrollHost(i);
      return;
    }
    const fromX=imp?imp.x:trackPxAhora();
    const punto=1/(window.devicePixelRatio||1);   // un punto real de la pantalla
    if(Math.abs(fromX-toX)<(mcIsIOS()?0.5:Math.min(0.5,punto))){
      el.style.transform="translate3d("+toX+"px,0,0)";
      settleTo.current=-1;
      navSinBlurTrasTransicion();
      enterScrollHost(i);
      return;
    }
    const dur=420;
    if(mcIsIOS() && typeof el.animate==="function"){
      el.style.transform="translate3d("+toX+"px,0,0)";
      /* Muelle de Apple que SALE con la velocidad del dedo (08/12/2026): con la curva fija, un
         swipe rápido se frenaba al soltar y volvía a arrancar. `v0` en recorridos por duración;
         por debajo de la pendiente de la curva de siempre (dedo lento o al revés), la de siempre. */
      const v0=vDedo*dur/(toX-fromX);
      const anim=el.animate([{transform:"translate3d("+fromX+"px,0,0)"},{transform:"translate3d("+toX+"px,0,0)"}],
        {duration:dur,easing:mcMuelle(v0>2.25?v0:2.25)});
      settleAnim.current=anim;
      anim.onfinish=function(){
        if(gen!==settleGen.current||settleAnim.current!==anim) return;
        settleAnim.current=null; settleTo.current=-1;
        navSinBlur(false);
        enterScrollHost(i);
      };
      return;
    }
    if(imp){
      const paso=muelleDesde(imp,toX);
      const muelle=function(now){
        if(gen!==settleGen.current) return;
        const d=paso(now);
        el.style.transform="translate3d("+(toX+d)+"px,0,0)";
        if(d){ settleRaf.current=requestAnimationFrame(muelle); return; }
        settleRaf.current=0; settleTo.current=-1;
        navSinBlur(false);
        enterScrollHost(i);
      };
      settleRaf.current=requestAnimationFrame(muelle);
      return;
    }
    const t0=performance.now();
    const step=function(now){
      if(gen!==settleGen.current) return;
      // Mismo motivo que useCountUp: un primer frame con `now` anterior a t0 daría p<0 y el track
      // retrocedería un instante antes de avanzar.
      const p=Math.min(1,Math.max(0,(now-t0)/dur));
      const x=fromX+(toX-fromX)*easeTrack(p);
      el.style.transform="translate3d("+x+"px,0,0)";
      if(p<1){ settleRaf.current=requestAnimationFrame(step); }
      else {
        settleRaf.current=0; settleTo.current=-1;
        el.style.transform="translate3d("+toX+"px,0,0)";
        navSinBlur(false);
        enterScrollHost(i);
      }
    };
    settleRaf.current=requestAnimationFrame(step);
  };
  useEffect(function(){
    return function(){ cortarCajon(); if(settleRaf.current) cancelAnimationFrame(settleRaf.current); if(settleAnim.current){ try{ settleAnim.current.cancel(); }catch(e){} } };
  },[]);
  /* Aquí vivían revealDots()/hideDotsSoon(), que encendían y apagaban el indicador de puntitos
     del swipe. Ese indicador se lo llevó por delante el rediseño v4: `.app.v4 .dots` está oculto
     con `display:none !important` y ningún módulo crea ya el elemento (comprobado buscando
     `showDots` y `className:"dots"` en todo `src/`: no aparece en un solo render). Lo que
     sobrevivió fue su maquinaria de estado, y cobraba peaje —`setShowDots(true)` al declararse el
     gesto horizontal y `setShowDots(false)` 1,1 s después—: DOS re-renders completos de App por
     cada pasada de dedo entre pestañas, para no pintar absolutamente nada. Retirado 2026-07-26. */
  const onStart=(e)=>{
    if(e.touches&&e.touches.length>1) return;
    if(drawerOpen||profileOpen) return;
    // Sheets portaleados desde una tab (editar gasto): el DOM está en body pero el árbol
    // React burbujea hasta aquí — sin esto, scroll de chips mueve las tabs (2026-07-17).
    if(document.documentElement.classList.contains("sheet-open")) return;
    /* ZONAS QUE NO SON NUESTRAS. Los toques se escuchan a mano (ver el efecto de más abajo), y un
       listener nativo en `.viewport` se dispara ANTES que los de React, así que el
       `stopPropagation` de `stopSwipe` ya no llegaría a tiempo: hay que mirarlo aquí.
         · `[data-noswipe]`: buscador y rango de fechas de Gastos, que lo piden explícitamente.
           Ordenar los movimientos de Gastos NO va por aquí: es una pulsación larga que se queda el
           dedo con `stopPropagation` solo cuando ya ha levantado la fila (ver `gxReorden`).
         · cualquier cosa con scroll horizontal propio (las filas de chips): el dedo es del
           navegador, no nuestro. Antes esto «funcionaba» de rebote —el navegador se quedaba el
           gesto porque no podíamos impedírselo— y ahora que sí podemos hay que ser explícitos. */
    const t=e.target;
    if(t&&t.closest&&t.closest("[data-noswipe]")) return;
    for(let el=nativo?null:t; el&&el!==document.body; el=el.parentElement){
      if(el.classList&&el.classList.contains("page")) break;
      if(el.scrollWidth>el.clientWidth+4){
        const ox=getComputedStyle(el).overflowX;
        if(ox==="auto"||ox==="scroll") return;
      }
    }
    /* RED DE SEGURIDAD. `touchcancel` cubre el caso conocido, pero un gesto también puede morirse
       sin avisar de ninguna manera: si la app se va a segundo plano con el dedo puesto, no llega
       ni `touchend` ni `touchcancel` y el candado se queda. Soltar siempre antes de empezar no
       cuesta nada (son cuatro `style.x=""` y quitar clases) y garantiza que NINGÚN dedo se
       encuentre la app bloqueada por el gesto anterior. Si algún día vuelve a haber una fuga,
       aquí se cura sola. */
    if(dragging.current) onCancel();
    /* TOCAR EL CARRUSEL EN MARCHA LO PARA (26/12/2026): el dedo lo coge donde está. Antes seguía
       solo hasta que el gesto se declaraba horizontal y ahí pegaba el cambio. Con menos de 8 px por
       recorrer se deja llegar: a la vista ya está parado, y ese toque es para pulsar algo. En iOS,
       como estaba. */
    enganche.current=-1;
    if(asentando() && !mcIsIOS() && Math.abs(trackPxAhora()+settleTo.current*(trackW.current||trackAnchoAhora()))>8){
      enganche.current=settleTo.current;
      cortarAsiento();
      settleGen.current++; settleTo.current=-1;
    }
    // Si un gesto anterior dejó el host/freeze/barra a medias, recuperar ANTES del nuevo dedo.
    try{
      if(appShellRef.current && appShellRef.current.classList.contains(bloqueoPanel)) freezeShell(false);
    }catch(e){}
    if(enganche.current<0) ensureScrollHost();   // parado a medias no hay host: ponerlo saltaría
    /* ⛔ NO PROMOVER AQUÍ LA CAPA DEL TRACK — PROBADO Y REVERTIDO EL 2026-08-18.
       Se intentó `trackRef.current.style.willChange="transform"` en el touchstart, para que el
       compositor creara la capa del carrusel con el dedo aún quieto en vez de a mitad del gesto.
       Resultado medido en su OnePlus 13: el parpadeo **siguió igual** Y además apareció un fallo
       nuevo que él vio al instante — «se baja todo un poco hacia abajo al scrollear».
       La causa está escrita 200 líneas más abajo, en `ensureScrollHost`: «el track aparca con
       `left` SIN transform — un ancestro con transform mata el overscroll nativo». **`will-change:
       transform` crea el MISMO containing block que `transform`**, así que el `position:fixed` de
       `.page-scroll-host` deja de referirse a la pantalla y pasa a referirse al track: todo el
       contenido se desplaza al scrollear.
       Regla que deja esto: en este carrusel, NADA de `transform`/`will-change:transform`/`filter`/
       `perspective` en el track ni en ningún ancestro del host mientras el host sea `fixed`. */
    if(nativo){
      desdeInicio.current=carril.current&&trackRef.current.contains(t)?carril.current.desdeInicio:()=>tab===0;
    }
    dragging.current=true; axis.current=null; dx.current=0; ancla.current=0; startT.current=Date.now(); gestureMode.current=null;
    // El ancho del track, UNA vez y aquí: el layout todavía está limpio (no se ha congelado nada
    // ni añadido clases), así que esta lectura no fuerza reflow. Ver el porqué largo en `onMove`.
    if(!nativo) trackW.current=trackAnchoAhora();
    prepped.current=0;
    pDY.current=0; pT.current=Date.now();
    startX.current=e.touches?e.touches[0].clientX:e.clientX;
    startY.current=e.touches?e.touches[0].clientY:e.clientY;
    recorrido.current=[[e.timeStamp,startX.current,startY.current]];
    fingerLastY.current=startY.current; fingerScrollDir.current=0; fingerScrollAt.current=Date.now();
    // Ajustes SOLO desde Resumen (feedback 2026-07-27): el borde en el resto de pestañas
    // pillaba gestos normales. No montar Settings/Perfil en touchstart (vídeo 2026-07-18).
  };
  const onMove=(e)=>{
    if(!dragging.current||drawerOpen||profileOpen) return;
    // Solo quedan dos gestos del shell en la primera pantalla: Perfil y Ajustes.
    if(nativo&&!desdeInicio.current()) return;
    if(document.documentElement.classList.contains("sheet-open")) return;
    const x=e.touches?e.touches[0].clientX:e.clientX;
    const y=e.touches?e.touches[0].clientY:e.clientY;
    const ddx=x-startX.current, ddy=y-startY.current;
    // Llegando a Inicio, un NUEVO dedo a la derecha ya puede abrir el cajón
    // aunque la inercia de la vuelta desde Gastos todavía no haya terminado.
    if(nativo&&ddx<=0&&!gestureMode.current&&!trackRef.current.classList.contains("scroll-host-park")) return;
    const ios=mcIsIOS(), parado=enganche.current>=0;
    // Con el carrusel parado a medias manda la pestaña a la que iba: `tab` puede no haber cambiado aún.
    const base=parado?enganche.current:nativo?0:tab;
    const rec=recorrido.current, previo=rec[rec.length-1];
    rec.push([e.timeStamp,x,y]); if(rec.length>40) rec.shift();
    // Inicio arriba: cortar overscroll/rebote ANTES de fijar eje (vídeo 2026-07-18).
    if(axis.current===null && tab===0 && ddy>0 && Math.abs(ddy)>=Math.abs(ddx)){
      const pages=trackRef.current&&trackRef.current.children;
      const pageEl=pages&&pages[tab];
      if(!nativo&&(!pageEl||pageEl.scrollTop<=2) && e.cancelable) e.preventDefault();
    }
    if(axis.current===null){
      // Mismo criterio que el gesto vertical de Plan, y a propósito el MISMO código
      // (`gestureAxis` en 00-core.js): que cada uno decidiera el eje por su cuenta sobre el mismo
      // dedo es lo que hacía que una bajada con deriva lateral acabara cambiando de pestaña.
      let eje=gestureAxis(ddx,ddy), pronto=parado;
      if(nativo&&eje==="x"&&ddx<=0) return;
      const deLado=Math.abs(ddx)>Math.abs(ddy)*3;
      if(parado && deLado && Math.abs(ddx)>5) eje="x";   // ya va de lado: no hay nada que distinguir
      if(!eje) return;
      /* A MITAD, ABAJO o ARRIBA: el arco del pulgar gana `x` pronto → preventDefault +
         leaveScrollHost + freezeShell matan scroll/ola. Una diagonal sigue siendo scroll/ola,
         también en el fondo; pero un horizontal inequívoco tiene que cambiar de pestaña sin
         obligarle a subir antes (feedback 23/9). El vídeo Oppo del 16/9 queda cubierto porque su
         deriva tenía componente vertical y no supera esta guarda. */
      if(eje==="x" && !parado){
        const pages0=trackRef.current&&trackRef.current.children;
        const pg0=mcScrollPagina(pages0&&pages0[base]);
        if(pg0){
          const st0=pg0.scrollTop||0, max0=pg0.scrollHeight-pg0.clientHeight;
          const atTop=st0<=2;
          const mid0=st0>2 && max0-st0>2;
          const atBottom=max0>0 && (max0-st0)<=2;
          /* El arco real del Oppo llegó a 55 px laterales, pero ya llevaba 10 px verticales antes
             de girar hacia la ola. Esperar siempre a 60 px hacía que Android cancelara muchos
             horizontales antes de que el carrusel pudiera reclamarlos. Android puede cancelar
             la segunda muestra si la primera se deja al scroll, así que la frontera debe poder
             decidir con una: solo menos de 3 px verticales desde 36 px es recto; 38/3 seguido de
             un giro conserva la ola. Si deriva más, sigue el umbral seguro de 60 px. */
          let horizontalClaro=Math.abs(ddy)<16 && Math.abs(ddx)>36;
          if(atBottom){
            const adx=Math.abs(ddx), ady=Math.abs(ddy);
            horizontalClaro=(ady<3 && adx>36) || (ady<12 && adx>60);
          }
          /* A LOS ~12 px SI VA CLARAMENTE DE LADO (26/12/2026). Esperando a 36, un gesto rápido se
             soltaba antes de que la página se moviera. Uno en diagonal sigue como estaba, y también
             el fondo de la lista (la ola), Ajustes y iOS. La última muestra tiene que seguir de lado:
             el arco del pulgar empieza recto y se tuerce. */
          else if(!ios && deLado && !(ddx>0 && base===0)) horizontalClaro=pronto=Math.abs(x-previo[1])>=Math.abs(y-previo[2]);
          if((atBottom||atTop||mid0) && !horizontalClaro){
            return;
          }
        }
      }
      axis.current=eje;
      // Desde AQUÍ cuenta el movimiento visible: lo recorrido hasta reclamar el eje no se pinta.
      // Reclamado pronto se pinta ya lo que el dedo ha avanzado desde la muestra anterior: es un
      // fotograma suyo, no un salto, y sin él un gesto rápido pierde otro fotograma parado.
      if(eje==="x") ancla.current=pronto?Math.sign(ddx)*Math.min(Math.abs(ddx),Math.max(parado?5:12,Math.abs(previo[1]-startX.current))):ddx;
      if(axis.current==="x"){
        /* AJUSTES SOLO DESDE RESUMEN (feedback 2026-07-27). El borde (`EDGE_OPEN`) en el resto
           de pestañas pillaba gestos normales y era un coñazo. Y el candado de 450 ms tras
           cambiar de pestaña («encadenando») era el stopper al llegar a Resumen y querer abrir
           Ajustes al momento: el primer desliz no contaba y hacía falta el segundo. Ahora:
           Resumen + desliz a la derecha = Ajustes, sin espera; en cualquier otra pestaña ese
           gesto es solo cambio de tab (o nada). */
        const openSettings = ddx>0 && base===0 && (nativo||tab===0);
        if(openSettings){
          soltarEnganche();
          gestureMode.current="drawer";
          drawerRec.current=drawerRecorrido();
          setDrawerMounted(true);   // por si el idle aún no ha premontado (1ª vez sin negro)
          // Al reabrir mientras se cierra, el borde aún visible no
          // debe desaparecer al reclamar el eje. El umbral al soltar
          // sigue dependiendo solo del movimiento del nuevo dedo.
          if(nativo&&cajonAnim.current&&!drawerRec.current&&drawerRef.current){
            ancla.current-=drawerRef.current.getBoundingClientRect().right;
          }
          cortarCajon();
          if(drawerRef.current) drawerRef.current.classList.add("dragging");
          freezeShell(true,"drawer");
        } else {
          gestureMode.current="tab";
          /* Al encadenar otro swipe antes de los 420 ms, el asiento anterior aún escribía
             transform y el arrastre arrancaba desde la pestaña ya terminada: al invertir el
             dedo, el track retrocedía hacia el destino viejo (19/10). Se entrega el movimiento
             en la posición visible, solo cuando el eje horizontal ya es nuestro. */
          const enAsiento=asentando()||parado;
          if(parado) startT.current=Date.now();   // el rato que lo tuvo parado no es parte del gesto
          const desde=enAsiento?trackPxAhora():-(tab*(trackW.current||360));
          if(enAsiento){
            cortarAsiento();
            settleGen.current++; settleTo.current=-1;
          }
          arrastreDesde.current=desde;
          pintado.current=null;
          pinNavVisible(1400);   // barra fija durante el swipe y el asiento
          leaveScrollHost();   // salir del fixed: el carrusel vuelve a translate3d
          if(trackRef.current) trackRef.current.classList.add("dragging");
          navSinBlur(true);   // ver `navSinBlur`: el desenfoque de la barra se paga POR FRAME
          // Congela el scroll de la página: sin esto, el momentum vertical de Deudas/Metas
          // pelea con el translateX del track (mismo patrón que el perfil, 2026-07-18).
          freezeShell(true,"tab");
        }
      } else if(axis.current==="y" && tab===0 && ddy>0){
        const pages=trackRef.current&&trackRef.current.children;
        const pageEl=mcScrollPagina(pages&&pages[base]);
        const atTop=!pageEl||pageEl.scrollTop<=2;
        const fromAv=!!(e.target&&e.target.closest&&e.target.closest(".v4-avatar"));
        /* ABRIR el perfil ignora el candado si el panel ya está cerrado (feedback 2026-07-27).
           El candado evita cortar una animación EN VUELO con `.dragging` (= salto). Tras cerrar,
           `profMarkBusy` aguantaba 500 ms y el tercer gesto (abrir otra vez) se tragaba. Cerrar
           en caliente ya se dejaba; reabrir con el panel cerrado también — y si la CSS del cierre
           aún corre, se cancela limpia ANTES de enganchar (sin saltar a medias). */
        if((atTop||fromAv) && (!profBusy.current || !profileOpen)){
          pAncla.current=previo[2]-profTirado(true);   // lo recorrido hasta aquí no se pinta; si aún se cerraba, se coge como se ve
          if(profBusy.current && profileRef.current){
            const el=profileRef.current;
            el.classList.remove("dragging");
            el.style.transform=""; el.style.opacity=""; el.style.borderRadius="";
            profClearBusy();
          }
          gestureMode.current="profile";
          setProfileMounted(true);
          profileGrab();   // mismo enganche que el cierre: velo y radio fijos, panel opaco
        }
      }
    }
    if(axis.current==="y" && gestureMode.current==="profile"){
      pDY.current=ddy;
      const s0o=profS0(), so=s0o+(1-s0o)*profResist(y-pAncla.current);   // misma curva que cerrar
      // Por rAF, como el cierre: touchmove dispara más veces que frames pinta la pantalla, y
      // todas las escrituras menos la última se tiran a la basura habiendo forzado su recálculo.
      profileQueue(so, 1, e.timeStamp);
      if(!nativo&&e.cancelable) e.preventDefault();
      return;
    }
    /* ⚠ AQUÍ HABÍA UN REBOTE CASERO, Y SE QUITÓ ENTERO (2026-08-01, tercer intento, por fin con
       la descripción exacta: «cuando bajas hasta abajo del todo y tiras más, se ve como un
       efecto OLA de todas las cosas que hay en pantalla — eso es lo que quiero, lo mismo que
       Ajustes y el perfil»).
       Y Ajustes/el perfil (`.settings-push`/`.settings-slide`) NUNCA tuvieron un rebote nuestro:
       ese "efecto ola" que él ve ahí es el rebote NATIVO de Chromium/Android — el navegador
       estira TODO el contenido de la pantalla como una goma cuando llegas al final y sigues
       tirando. `.page` (las cuatro pestañas) es la ÚNICA zona con `overscroll-behavior-y:none`
       en toda la app, puesto a propósito el 28/7 para que un rebote JS propio no se pisara con
       el nativo. Ese rebote propio es justo lo que él llevaba tres rondas rechazando por no
       parecerse — porque es OTRO efecto, con otra física, por diseño.
       La solución no era afinar la curva una cuarta vez: era dejar que el navegador haga aquí
       LO MISMO que ya hace en Ajustes y en el perfil. Sin JS, sin `reb`, sin `REB_MAX` — el
       `overscroll-behavior-y:none` de `.page` también se ha quitado (ver shell.html), así que
       las cuatro pestañas se comportan exactamente como los otros dos sitios que él pone como
       referencia, porque ahora es LITERALMENTE el mismo mecanismo. */
    if(axis.current!=="x") return;
    dx.current=ddx;
    if(gestureMode.current==="drawer"){
      /* La guarda de eje retiene ~36 px antes de reclamar el gesto: pintar el delta crudo hacía
         aparecer Ajustes de golpe. Se pinta desde el ancla, igual que las pestañas; la decisión
         al soltar conserva `dx.current` para no endurecer la apertura (feedback 18/9, punto 22). */
      sigueCajon(ddx-ancla.current,false);
      if(!nativo&&e.cancelable) e.preventDefault();
      return;
    }
    /* EL ANCHO SE MIDE UNA VEZ, AL EMPEZAR EL GESTO — aquí estaba el lag de verdad (rechazos
       .17 → .23: «al entrar en Deudas, moverte, y luego deslizar va con muchísimo lag»).
       Esto leía `trackRef.current.offsetWidth` EN CADA `touchmove`, y leer `offsetWidth` obliga al
       navegador a recalcular el layout de forma SÍNCRONA. Con la página sin scrollear el layout
       está limpio y la lectura sale gratis; pero congelar el scroll le pone `overflow:hidden`, eso
       ensucia el layout, y entonces cada lectura se convierte en un reflow COMPLETO del documento.
       Por eso solo se notaba «si te movías dentro»: hacían falta las dos cosas a la vez, y por
       separado ninguna cantaba. Trazado con la CPU x6: 113 `UpdateLayoutTree` y 322 `Paint` en un
       solo gesto — no una tarea larga que salte a la vista, sino 126 ms en trocitos.
       Es layout-thrashing de manual, y la cura es la de manual: leer una vez, fuera del bucle. El
       ancho del track no cambia mientras el dedo está en la pantalla. */
    const w=trackW.current||360;
    // Lo que se PINTA arranca en 0 desde que el gesto es nuestro (ver `ancla`); lo que se DECIDE
    // sigue usando el recorrido crudo.
    const dxVis=dx.current-ancla.current;
    let off=(arrastreDesde.current+dxVis)/w*100;
    // Sin rubber-band a la derecha en Inicio (ese gesto es Ajustes) — evitaba el rebote raro.
    // Los bordes conservan también el origen visible si se interrumpió un asiento (19/10).
    if(base===tabIds.length-1&&dxVis<0) off=(arrastreDesde.current+dxVis*0.28)/w*100;
    else if(parado&&base===0) off=Math.min(0,off);   // parado yendo a Inicio: sigue al dedo hasta el tope
    else if(tab===0&&dxVis>0) off=arrastreDesde.current/w*100;
    else if(tab===0&&dx.current>0) off=-tab*100;
    // Solo se APUNTA a dónde va; lo escribe el rAF, una vez por frame pintado (ver `pedirPintado`).
    pedirPintado(off*w/100);
    /* ESTE `preventDefault` ES EL QUE FALTABA, Y ES TODO EL PROBLEMA (2026-07-27).
       Sin él, el navegador considera que el gesto es SUYO en cuanto huele scroll: se lo lleva,
       manda `touchcancel` y el arrastre de pestañas se queda a medias. Medido en su móvil:
       **174 de 185 gestos suyos acabaron cancelados**, y **6 de cada 18 arrastres del carrusel
       volvían a la pestaña de la que salieron** — o sea, deslizaba y no pasaba nada. Eso es su
       «hay un stopper» y su «se pierde la fluidez de golpe»: no es que fuera lento, es que un
       tercio de sus deslizadas no contaban.
       Con el eje ya declarado horizontal, el gesto es nuestro y hay que decirlo. Ojo: solo
       funciona porque los listeners se registran a mano con `{passive:false}` (ver el efecto de
       abajo) — exactamente el mismo agujero que se arregló en el perfil el 18/7 y que aquí se
       quedó sin arreglar. */
    if(e.cancelable) e.preventDefault();
    /* Y ESTO SE PEDÍA EN CADA `touchmove`. `prepMountTab` acaba en un `setMountedTabs` que
       devuelve el MISMO objeto si la pestaña ya estaba montada, así que React se ahorra el
       re-render… pero no se ahorra la llamada, ni la comprobación, ni el trabajo de programar la
       actualización: en un arrastre son ~35 veces para no cambiar nada. Con una marca por gesto
       basta, porque montar es idempotente y la dirección no cambia a mitad de arrastre. */
    if(dx.current<-24 && base<tabIds.length-1 && prepped.current!==1){ prepped.current=1; prepMountTab(base+1); }
    else if(dx.current>24 && base>0 && prepped.current!==-1){ prepped.current=-1; prepMountTab(base-1); }
  };
  const onEnd=()=>{
    if(!dragging.current) return;
    const pxDedo=dragOff.current;   // `pararPintado` lo borra
    const endPages=trackRef.current&&trackRef.current.children;
    const endPage=mcScrollPagina(endPages&&endPages[tabRef.current]);
    const endMax=endPage?(endPage.scrollHeight-endPage.clientHeight):0;
    const endAtBottom=axis.current!=="x" && endMax>0 && (endMax-(endPage.scrollTop||0))<=4;
    dragging.current=false;
    if(endAtBottom) discardNavHideFlush();
    else flushNavHide();   // el setState aplazado de la barra (ver applyNavHide)
    // El rAF del arrastre se para AQUÍ: a partir de ahora manda `animarA`, y si los dos escriben
    // el mismo `transform` se pisan y el soltar daría un tirón peor que el que veníamos a quitar.
    pararPintado();
    if(axis.current==="y" && gestureMode.current==="profile"){
      const dist=pDY.current;
      const dt=Math.max(1,Date.now()-startT.current);
      // El candado lo pone el efecto cuando el estado cambia de verdad; el rebote no lo necesita
      // y bloquearlo deja la app sorda al segundo intento (ver profileEnd).
      /* UMBRAL DE ABRIR. Antes pedía 0,16 de la pantalla —unos 136 px en su móvil— y en el vídeo
         se ve el panel asomar en miniatura y volverse a cerrar una y otra vez: el tirón no
         llegaba, y desde fuera parece que la app parpadea sola. 0,11 (~95 px) sigue muy por encima
         de un roce sin querer, y aquí SÍ hace falta ser exigente: este gesto compite con el scroll
         de Inicio y con el cambio de pestaña. Cerrar va por su propio umbral, ver PROF_TH_CLOSE. */
      const open=profPasa(dist, dt, PROF_TH_OPEN);
      profileRelease(open, soltadoEn.current);
      setProfileOpen(open);
      veloPerfil(open);
      pDY.current=0;
    } else if(axis.current==="x"){
      if(gestureMode.current==="drawer"){
        freezeShell(false);
        const dw=drawerRec.current||dW(), dist=dx.current, dt=Math.max(1,Date.now()-startT.current);
        const open = dist > dw*0.35 || ((dist/dt)>0.4 && dist>28);
        asentarCajon(open);
        setDrawerOpen(open);
        veloAjustes(open);
      } else {
        // El desenfoque NO vuelve al soltar: el carrusel sigue moviéndose 0,42 s, y ahí es
        // donde más se nota. `asentarTrack` lo apaga al terminar; el timer es el respaldo.
        navSinBlurTrasTransicion();
        freezeShell(false);   // suelta el scroll que congelamos al fijar el eje horizontal
        const w=trackRef.current?trackRef.current.offsetWidth:360;
        const dist=dx.current;
        const dt=Math.max(1,Date.now()-startT.current);
        const vel=dist/dt;
        const distTh=Math.max(50, mcAnchoGesto(w)*0.20);
        const flick=Math.abs(vel)>0.45 && Math.abs(dist)>32;
        const parado=enganche.current>=0, base=parado?enganche.current:tab;
        enganche.current=-1;
        let nt=base;
        if((dist<-distTh || (flick&&dist<0)) && base<tabIds.length-1) nt=base+1;
        else if((dist>distTh || (flick&&dist>0)) && base>0) nt=base-1;
        // Limpiar modo ANTES de asentar: si no, enterScrollHost puede creer que seguimos en tab-drag.
        gestureMode.current=null;
        axis.current=null;
        endTopClearNow(true);
        // Devuelto a la pestaña de la que salía antes de que React cambiase: `goTab` lo daría por hecho.
        if(nt!==base && nt===tabRef.current) React.startTransition(function(){ setTab(nt); });
        else if(nt!==base) goTab(nt);
        velSuelta.current=vel;
        if(!mcIsIOS() && pxDedo!=null){
          const tope=(base===tabIds.length-1 && dist<ancla.current) || (base===0 && pxDedo>=0);
          /* Se sale de lo último PINTADO y de su hora, no de donde está el dedo: el primer paso era solo lo que
             faltaba hasta el dedo (un frenazo) y el segundo llevaba ya el muelle entero (26/12/2026). El tramo
             no se pierde, lo recorre el muelle. Si no dio tiempo a pintar nada, se sale del dedo. */
          const v=velDedo(soltadoEn.current)*(tope?(base===0?0:0.28):1), p=pintado.current;
          impulso.current=p?{x:p.x,t:p.t,v:p.v==null?v:p.v}:{x:pxDedo,v:v};
        }
        asentarTrack(nt);
        return;
      }
    } else {
      // Scroll vertical normal: por si un leaveScrollHost quedó a medias, recuperar.
      if(enganche.current>=0){
        soltarEnganche();
        // El toque que lo paró no pulsa lo que hubiera debajo: con la página en marcha, eso es al azar.
        const el=viewportRef.current, traga=function(ev){ ev.stopPropagation(); ev.preventDefault(); };
        if(el){ el.addEventListener("click",traga,{capture:true,once:true}); setTimeout(function(){ el.removeEventListener("click",traga,true); },80); }
      } else ensureScrollHost();
      endTopClearNow(false);
    }
    gestureMode.current=null;
    axis.current=null;
  };
  /* EL GESTO QUE NO ACABA EN `touchend` — y aquí estaba el «tirón» de verdad, cuatro rechazos.
     Cuando el navegador decide que un gesto es SUYO (lo normal: cualquier arrastre que acabe
     scrolleando la lista) se lleva el dedo y avisa con `touchcancel`. **`touchend` ya no llega
     nunca.** Y `.viewport` solo tenía `onTouchStart/onTouchMove/onTouchEnd`, así que en ese
     camino no se ejecutaba NADA de lo que suelta el gesto: ni `freezeShell(false)`, ni quitar
     `.dragging` del track, ni devolver el carrusel a su sitio, ni encender otra vez el
     desenfoque de la barra. Con el dedo real pasa constantemente — en su móvil, **174 de 185
     gestos terminaron cancelados** (medido por CDP el 2026-07-27).

     Lo que se sentía: la app se quedaba con la página bloqueada y el carrusel plantado a medio
     camino. Deslizas y no se mueve nada; insistes; en cuanto un gesto termina bien, se suelta
     todo de golpe y la pantalla PEGA EL SALTO. Es exactamente su «hay un stopper», su «no se
     mueve y luego va a trompicones» y su «a veces sí y a veces no» — y explica por qué un día
     entero de medir rendimiento no lo encontró: **la app no iba lenta, iba bloqueada**. Ningún
     banco de pruebas lo reprodujo porque un gesto sintético siempre termina con un `touchend`
     limpio; solo un dedo de verdad hace que el navegador se lleve el gesto.

     El perfil, la tabbar y las fichas ya escuchaban `touchcancel`; las pestañas y Ajustes, no. */
  const onCancel=function(){
    if(!dragging.current) return;
    const cancelledAxis=axis.current;
    const pages=trackRef.current&&trackRef.current.children;
    const pageEl=mcScrollPagina(pages&&pages[tabRef.current]);
    const maxY=pageEl?(pageEl.scrollHeight-pageEl.clientHeight):0;
    const cancelledAtBottom=cancelledAxis!=="x" && maxY>0 && (maxY-(pageEl.scrollTop||0))<=4;
    const browserScrollCancel=cancelledAxis!=="x";
    if(gestureMode.current==="profile"){
      flushNavHide();   // el perfil no usa el overscroll inferior del host
      profileRelease(profileOpen);
      veloPerfil(profileOpen);   // el gesto no cuenta: se queda como estaba
      pDY.current=0;
      dragging.current=false; axis.current=null; gestureMode.current=null;
      pararPintado();
      freezeShell(false);
      return;
    }
    // El desenfoque vuelve YA (no como al soltar): aquí no hay transición del carrusel que proteger.
    navSinBlur(false);
    cancelSwipe(browserScrollCancel, cancelledAtBottom);
  };
  /* LOS TOQUES DE LAS PESTAÑAS, A MANO Y CON `{passive:false}` — el mismo arreglo que necesitó el
     perfil el 18/7 y que aquí nunca se aplicó. React ata `onTouchMove` al contenedor raíz en modo
     PASIVO, y en un listener pasivo `preventDefault()` no hace nada: solo deja un aviso en consola
     que ningún test mira. Resultado, medido en su móvil: el navegador se quedaba uno de cada tres
     arrastres para scrollear, mandaba `touchcancel`, y la deslizada no cambiaba de pestaña.
     Con el listener a mano el gesto es nuestro de verdad. `touchcancel` sigue atado (`onCancel`)
     porque el sistema —una noti, el borde de la pantalla— también puede llevárselo. */
  const viewportRef=useRef(null);
  /* LA RAYITA SALTA POR ENCIMA DEL + (petición suya 2026-07-28). Solo cuando el cambio de
     pestaña CRUZA el hueco del FAB —slots: 0 Inicio · 1 Gastos · 2 el + · 3 Plan · 4 Cartera—,
     que es el único caso en que el indicador le pasa por la cara. Entre contiguas se desliza
     como siempre.
     Sin `useState` A PROPÓSITO: esto corre en cada cambio de pestaña, y un estado aquí son dos
     repintados de la app entera por gesto — exactamente el tipo de trabajo atado al momento en
     que el usuario toca que costó siete vueltas sacar del carrusel (ver CHANGELOG 4.12.0). La
     clase se pone y se quita sobre el nodo y React ni se entera. */
  /* AQUÍ VIVÍA EL REBOTE CASERO DE LAS PESTAÑAS, Y SE QUITÓ ENTERO EL 2026-08-01 — leer el
     comentario en `onMove` (más arriba, donde estaba la rama que lo dibujaba) para el porqué:
     la premisa de origen («la WebView no hace rubber-band, solo un fogonazo de borde») era la
     causa de que tres rondas de retoques nunca se pareciesen a Ajustes/el perfil — esos dos
     sitios NUNCA tuvieron rebote nuestro, corren con el `overscroll-behavior` por defecto del
     navegador, y ESE es el efecto que él pedía copiar. `.page` ya no lo bloquea (shell.html). */
  /* Métricas de uso: qué pestañas se usan de verdad. Una etiqueta cerrada y nada más — ni qué hay
     dentro, ni cuánto dinero, ni cuándo. El dedupe de `logEvent` hace que cada pestaña cuente una
     vez por sesión, que es la medida que sirve para decidir qué sobra. Ver `USO_OK` en 00-core. */
  useEffect(function(){
    try{ cloud.logUso("tab_"+(tabIds[tab]||"inicio")); }catch(e){}
  },[tab, tabIds]);
  const gestRef=useRef({});
  gestRef.current={ s:onStart, m:onMove, e:function(e){ soltadoEn.current=e.timeStamp; onEnd(); }, c:onCancel, v:soltarEnganche };
  const hapticBlockRef=useRef(null);
  hapticBlockRef.current=function(){
    return locked||state.onboarded===false||gestureMode.current==="profile"||gestureMode.current==="drawer"||gestureMode.current==="tab"||
      (dDrag.current&&dAx.current==="x")||(pDrag.current&&pOwn.current&&pAx.current==="y");
  };
  useEffect(function(){
    // Observador pasivo aparte: no reclama el gesto ni cambia la física de los scrollers.
    return mcBindEdgeHaptics(document,function(){ return hapticBlockRef.current(); });
  },[]);
  const enlazaGestos=(el,pasiva)=>mcTacto(el,pasiva,e=>gestRef.current.s(e),
    e=>gestRef.current.m(e),e=>gestRef.current.e(e),e=>gestRef.current.c(e));
  useEffect(function(){
    const el=viewportRef.current; if(!el) return undefined;
    /* Hacia dónde va el dedo se apunta en CAPTURA: Plan corta el touchmove de su scroll y, sin
       esto, tras tocar el fondo la barra no volvía al subir (22/12/2026). */
    const d=function(e){
      const y=e.touches[0].clientY, paso=y-fingerLastY.current, baja=Math.abs(y-startY.current);
      // Un dedo que paró el carrusel y va a subir o bajar lo suelta ya: esperando al eje, la lista se
      // movía con la página a medio camino (26/12/2026).
      if(enganche.current>=0&&axis.current===null&&baja>5&&baja>=Math.abs(e.touches[0].clientX-startX.current)) gestRef.current.v();
      if(!dragging.current||Math.abs(paso)<2) return;
      // 1 = el dedo sube y empuja el contenido hacia el fondo; -1 = el usuario vuelve hacia arriba.
      fingerScrollDir.current=paso<0?1:-1;
      fingerScrollAt.current=Date.now(); fingerLastY.current=y;
    };
    el.addEventListener("touchmove", d, {passive:true, capture:true});
    const quita=enlazaGestos(el,nativo);
    return function(){
      el.removeEventListener("touchmove", d, true);
      quita();
    };
  /* ⚠ LAS DEPS NO SON DECORACIÓN (bug encontrado y reproducido el 2026-08-18).
     `App` sale por `return` ANTES del `.viewport` en dos casos —candado (`locked`) y onboarding
     (`state.onboarded===false`)—, así que en esos arranques `viewportRef.current` es `null`, este
     efecto se rinde en el `if(!el)` y, con `[]`, NO SE VOLVÍA A EJECUTAR NUNCA. Al desbloquear o
     al terminar el onboarding la app se pintaba entera pero **sin un solo listener de gestos**:
     medido con CDP, `.viewport` con 0 listeners, y los toques llegaban al documento sin que nadie
     los recogiera. Los gestos de pestañas no volvían hasta cerrar y reabrir la app.
     A quien mordía: cualquiera que ESTRENA la app (su padre y su pareja, su primer día).
     (Faltaban estas deps; el efecto de arrastre de pestañas que las llevaba ya no existe.) */
  },[locked, state.onboarded]);
  /* LOS MÁRGENES DEL iPAD TAMBIÉN SON DE LOS GESTOS (08/12/2026). En pantalla ancha la app vive en
     la columna de 520 px y a cada lado quedaban 157 px muertos (el 38 % del ancho en un iPad en
     vertical): deslizar ahí no cambiaba de pestaña, y desde el borde REAL de la pantalla Ajustes no
     se abría. Los toques se escuchaban solo en `.viewport`, que es la columna. Dos franjas fijas a
     los lados (`.mc-margen`, solo con `min-width:521px` y `min-height:521px`) entregan el dedo a
     los mismos manejadores. No se escucha en el documento: en iOS un `touchmove` no pasivo ahí
     haría esperar al hilo principal a CADA scroll de la app. */
  const margenIzqRef=useRef(null), margenDerRef=useRef(null);
  useEffect(function(){
    const margenes=[margenIzqRef.current,margenDerRef.current].filter(Boolean);
    const quitar=margenes.map(el=>enlazaGestos(el,false));
    return ()=>quitar.forEach(f=>f());
  // Mismas deps que el de `.viewport`: con candado u onboarding App sale antes de pintar las franjas.
  },[locked, state.onboarded]);
  // En la WebView Android compatible, la barra pide el viaje al mismo scroller que
  // usa el dedo. En los demás casos sigue asentarTrack por rAF. No reiniciar un
  // desplazamiento cuando React confirma la pestaña que acaba de marcar el gesto.
  // Mismo apagado de desenfoque que ya tiene el swipe, aquí también (2026-08-03, bug 1 «la rayita
  // atraviesa el + a velocidad alta»). Un toque directo en la barra TAMBIÉN mueve el carrusel por
  // detrás (`asentarTrack`), y `.botnav` con `backdrop-filter` recalcula el desenfoque en cada
  // frame en que cambia lo de detrás — el mismo coste ya medido en el swipe (181→145 ms sin él).
  // A velocidad alta (varios toques seguidos, sin dejar asentar el anterior) ese coste se acumula
  // justo en la ventana de ~220 ms en la que tiene que pintarse el pico del arco de la rayita:
  // menos trabajo de sobra en el hilo principal ahí es menos probable perderse ese frame. Llamarlo
  // también cuando el asentamiento viene de un swipe (que ya lo gestiona en `onEnd`) es inofensivo:
  // `navSinBlur`/`navSinBlurTrasTransicion` solo tocan una clase y un timer, sin efectos duplicados.
  useLayoutEffect(function(){
    const el=trackRef.current;
    if(!nativo||!el) return;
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
    carril.current=mcCarruselAndroid(el,tab,function(){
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
    return function(){ carril.current.cerrar(); carril.current=null; navSinBlur(false); };
  },[nativo,locked,state.onboarded,tabIds.join("|")]);
  useEffect(function(){
    if(nativo){ if(carril.current) carril.current.ir(tab); return; }
    if(dragging.current) return;
    navSinBlur(true);
    asentarTrack(tab);
    navSinBlurTrasTransicion();
  },[tab]);
  // Contrapartida de medir en píxeles: un porcentaje se re-resolvía solo al girar el móvil, y un
  // píxel no. Si cambia el ancho (rotación, ventana partida), se tira la medida
  // cacheada y se vuelve a colocar el carrusel. Fuera del gesto, para no medir con el dedo puesto.
  useEffect(function(){
    /* El teclado solo cambia el ALTO, y la colocación va en px de ancho: no hay nada que recolocar.
       Salir y volver a entrar al host re-renderizaba App dos veces y recalculaba los estilos de
       toda la página en cada paso del teclado al subir: «¿Me lo puedo permitir?» iba a tirones al
       tocar el importe (vídeo del dueño, 8/11). */
    if(nativo) return;
    let ancho=trackAnchoAhora();
    const alRedimensionar=function(){
      const w=trackAnchoAhora();
      if(w===ancho) return;
      ancho=w;
      trackW.current=0;
      if(trackRef.current&&!dragging.current){
        // Snap sin animar: el ancho nuevo cambia el destino en px; animar desde el viejo salta.
        cortarAsiento();
        settleTo.current=-1;
        leaveScrollHost();
        trackW.current=trackAnchoAhora();
        trackRef.current.style.transform=trackX(tab);
        enterScrollHost(tab);
      }
    };
    window.addEventListener("resize",alRedimensionar);
    window.addEventListener("orientationchange",alRedimensionar);
    return function(){ window.removeEventListener("resize",alRedimensionar); window.removeEventListener("orientationchange",alRedimensionar); };
  },[tab]);
  /* La letra también cambia el ancho, y sin `resize`: con el viejo guardado el siguiente cambio de
     pestaña deslizaba hasta donde ya no era (22/12/2026). El aparcado va en px: se recoloca igual. */
  useEffect(function(){
    trackW.current=0;
    if(scrollHostOn.current&&trackRef.current) trackRef.current.style.left=-(tabRef.current*trackAnchoAhora())+"px";
  },[state.settings&&state.settings.textSize, state.settings&&state.settings.bigText]);
  // `data-noswipe` además del stopPropagation: los toques de las pestañas van por listener nativo
  // y ese se dispara antes que los de React (ver `onStart`).
  const stopSwipe={ "data-noswipe":"1", onTouchStart:(e)=>e.stopPropagation(), onTouchMove:(e)=>e.stopPropagation() };
  // Cancela el gesto de tabs/ajustes a mitad (chips de Gastos: scroll interno sin cambiar de pestaña).
  const cancelSwipe=function(keepNav, keepDomOnly){
    if(!dragging.current) return;
    if(keepDomOnly) discardNavHideFlush();
    else flushNavHide();
    dragging.current=false; axis.current=null; gestureMode.current=null; dx.current=0; ancla.current=0;
    pararPintado();   // touchcancel: el navegador nos quita el gesto, hay que soltar el rAF igual
    /* Un `touchcancel` vertical significa «el navegador se quedó el scroll», no «cambia de tab».
       Revelar aquí era la barra que aparecía al volver a tirar abajo estando ya en el final. */
    endTopClearNow(!keepNav);
    if(keepNav){
      /* En un scroll vertical el host ya está colocado y es precisamente quien pinta el stretch
         nativo. Sacarlo a transform para «asentar» el carrusel cortaba la primera ola al fondo;
         aquí solo se comprueba la red de seguridad, que no toca el DOM si el host sigue bien. */
      if(enganche.current>=0) soltarEnganche(); else ensureScrollHost();
    } else {
      // En un swipe horizontal cancelado sí hay que devolver el carrusel a su pestaña real.
      asentarTrack(enganche.current>=0?enganche.current:tabRef.current);
      enganche.current=-1;
    }
    // Si Ajustes ya va hacia su sitio, el gesto cancelado es otro: se le deja llegar.
    if(!(cajonRaf.current||cajonAnim.current) || cajonHacia.current==null){
      restauraCajon();
    }
    freezeShell(false);
    veloAjustes(drawerOpen);
  };

  useEffect(function(){
    var id=tabIds[tab];
    prepMountId(id);
  },[tab, tabIds.join("|")]);
  /* La franja de banco caído de Inicio (DIS-23) llega por evento y no por prop de Dashboard:
     así ni su firma ni `goInversiones` (que vigila nav-indicator) cambian. Aterriza como
     «Abrir en Cartera ›»: Cartera arriba y se baja hasta los avisos con el `scrollTop` de la
     propia página, sin `scrollIntoView`, que movería el carrusel de pestañas. Sin deps a
     propósito: el manejador ve siempre el `goTabTop` y las pestañas del último render. */
  useEffect(function(){
    const h=function(){
      const i=tabIds.indexOf("cartera");
      if(i<0) return;
      goTabTop(i);
      requestAnimationFrame(function(){
        const pg=trackRef.current&&trackRef.current.children&&trackRef.current.children[i];
        const sec=pg&&pg.querySelector(".v4-bank-issues");
        if(!sec) return;
        const sc=mcScrollPagina(pg);
        sc.scrollTop=Math.max(0,sc.scrollTop+sec.getBoundingClientRect().top-sc.getBoundingClientRect().top-12);
      });
    };
    window.addEventListener("mc-go-bank-issues",h);
    return function(){ window.removeEventListener("mc-go-bank-issues",h); };
  });
  // De los avisos de metas (`avisosMetas`), el que toca. Aquí abajo porque al tocarlo cambia de pestaña.
  useEffect(function(){
    if(toast||locked||document.visibilityState==="hidden"||!uid||!state._goalSync||state._goalSync.owner!==(cloud.datosUid?cloud.datosUid(session):uid)) return;
    const owner=state._goalSync.owner, a=goalAvisosSiguiente(state);
    if(!a) return;
    const visto=function(){ goalAvisosVisto(owner,a); };
    showToast(function(){ return goalAvisoTexto(a,stateRef.current); },{visto:visto,toca:function(){
      visto(); clearTimeout(toastTimer.current); setToast(null); setDrawerOpen(false); setProfileOpen(false); setBanks(null);
      const i=tabIds.indexOf("plan"); if(i<0) return;
      setPlanGoto({id:"metas",ts:Date.now(),goalId:a.goalId}); goTabTop(i);
    }});
  },[avisosMetas,toast,locked,uid]);
  // Metas › Libertad («Empieza cuando quieras», «Ver proyección ›») aterriza en Cartera › Inversiones por evento,
  // como la franja de arriba: así Plan no necesita que le bajen `goInversiones` por props.
  useEffect(function(){
    const h=function(){ goInversiones(); };
    window.addEventListener("mc-go-inversiones",h);
    return function(){ window.removeEventListener("mc-go-inversiones",h); };
  });
  // Tras el primer pintado: NO montar vecinas en auto. Montar ±1 al toque/swipe (prepMountTab)
  // evitaba un segundo hitch a ~900 ms junto con WhatsNew (feedback 2026-07-16).
  //
  // PERO montarlas al TOCAR significa montarlas DENTRO del gesto (feedback 2026-07-26: «las
  // primeras veces que deslizas entre pestañas va a tirones, luego se suaviza»). Medido con la
  // CPU estrangulada x6: 1ª deslizada 218+149+69+65 ms de tareas largas, 2ª 97 ms, 3ª y 4ª
  // limpias — exactamente lo que él describió. El coste de montar no se puede evitar, pero sí
  // ELEGIR CUÁNDO se paga: aquí se paga en huecos libres, una pestaña por hueco, antes de que
  // nadie toque la pantalla. Se mantienen los 3,2 s del primer hueco (mover eso reabre el hitch
  // de los 900 ms) y el `prepMountTab` del toque, que sigue haciendo de red por si el usuario
  // desliza antes de que dé tiempo a todo.
  useEffect(function(){
    if(state.onboarded===false||locked) return;
    var cancelled=false;
    mcScheduleIdle(function(){
      if(cancelled) return;
      setMountNeighbors(true);
      var pend=tabIds.slice();
      var siguiente=function(){
        if(cancelled) return;
        var id=pend.shift();
        if(!id){
          // Y el PERFIL, con la misma lógica: montarlo cuesta lo que cuesta (es la pantalla más
          // larga de la app, ~1.680 px), y hasta ahora se pagaba dentro del propio toque, porque
          // `onOpenProfile` hacía `setProfileMounted(true)` y a los dos frames abría. Medido con
          // la CPU x12: abrir la primera vez costaba el doble que las siguientes. Montado ya en
          // un hueco libre, la primera vez cuesta lo mismo que la quinta (2026-07-26).
          setProfileMounted(true);
          return;
        }
        prepMountId(id);
        mcScheduleIdle(siguiente, 900);
      };
      mcScheduleIdle(siguiente, 900);
    }, 3200);
    return function(){ cancelled=true; };
  },[state.onboarded, locked, tabIds.join("|")]);
  // CALENTAR DETRÁS DEL SPLASH (2026-10-11, petición suya: que lo que tenga que cargar ocurra
  // detrás de la pantalla de entrada y al entrar nada vaya a tirones). El efecto de arriba elige
  // CUÁNDO se paga el montaje de las otras pestañas, pero sin garantía de acabar antes de que se
  // levante la cortina: va por huecos libres, una pestaña por hueco. Medido con la CPU x6, en la
  // mitad de los arranques se entraba con 3 de 4 montadas y la que faltaba caía en el primer
  // segundo a la vista (frames de 50 ms). Mientras la cortina está puesta nadie mira, así que
  // se pagan ahí, todas.
  // TODAS EN UNA SOLA TANDA, A PROPÓSITO, y no una por hueco como arriba: el vigilante que
  // retira la cortina (final de shell.html) corre en este mismo hilo, así que mientras dura este
  // render NO puede levantarla, y después espera a que el hilo quede libre (una vuelta suya a su
  // hora). La cortina no se levanta con las pestañas a medio montar sin que haga falta ninguna
  // señal nueva entre la app y el vigilante. Repartido en huecos, el vigilante se colaría entre
  // dos pestañas y se entraría con el trabajo a medias.
  // Va en un efecto y no en el estado inicial: así el primer commit sigue siendo solo Inicio y
  // los efectos de arranque (la primera lectura de la nube) salen ANTES de este trabajo, que
  // corre mientras la red contesta en vez de retrasarla.
  // Solo con la cortina puesta. Si ya no está (se desbloqueó el candado, se terminó el alta) hay
  // alguien mirando: una tarea así de larga sería justo el tirón que se quiere evitar, y de eso
  // se sigue encargando el reparto en huecos libres de arriba.
  useEffect(function(){
    if(state.onboarded===false||locked||window.__mcSplashGone||!document.getElementById("mc-load")) return;
    setMountedTabs(function(m){
      var n=Object.assign({},m);
      tabIds.forEach(function(id){ n[id]=true; });
      return n;
    });
  },[]);
  useEffect(function(){ if(tab>tabIds.length-1) setTab(0); },[tabIds.length]);   // modo simple reduce pestañas → no dejar un índice fuera de rango
  const TABBYID={}; TABS.forEach(function(tt){ TABBYID[tt.id]=tt; });
  const pageFor=function(id){
    const simple=!!(state.settings&&state.settings.simpleMode);
    if(id==="dash") return React.createElement(Dashboard,{state:vista,totals:totals,set:set,showToast:showToast,
      onOpenSettings:function(){ setDrawerOpen(true); },
      onOpenProfile:function(){
        // Montar cerrado un frame y luego abrir: si montas ya con .open no hay animación de entrada.
        setProfileMounted(true);
        requestAnimationFrame(function(){ requestAnimationFrame(function(){ profSetOrigin(); setProfileOpen(true); }); });
      },
      // Con un movimiento, Gastos abre SU ficha por id: el mismo camino que la noti de un gasto
      // (`focusExp`), que sin id casa por importe y comercio.
      onGoGastos:function(e){
        if(e&&e.id) setGotoExp({id:e.id,amount:Math.abs(Number(e.amount)||0),merchant:e.merchant||"",ts:Date.now()});
        goGastosMovs();
      },
      // `foco`: {reciboId} o {goalId} para abrir ese recibo o esa meta al llegar (ver PlanTab).
      onGoPlan:function(seg,foco){ if(seg) setPlanGoto(Object.assign({id:seg,ts:Date.now()},foco||null)); const i=tabIds.indexOf("plan"); if(i>=0) goTabTop(i); }});
    // Sin prop `active`: ver `mcOnGastosActive` — si viaja por props, entrar en Gastos
    // reconstruye el árbol entero encima del gesto (asimetría Deudas→Gastos vs →Cartera).
    if(id==="gastos") return React.createElement(Expenses,{state:vista,set:set,showToast:showToast,stopSwipe:stopSwipe,focusExp:gotoExp,clearFocus:function(){ setGotoExp(null); },forceAllTs:gastosForceAll,onRefreshExpenses:syncCloudExpenses,
      // «Abrir en Plan · Deudas/Metas» de las filas grises (Gastos v5): mismo camino que Inicio.
      // `debtId`: si todas las cuotas del bloque son de una misma deuda, se aterriza en su tarjeta.
      onGoPlan:function(seg,debtId){ if(seg) setPlanGoto({id:seg,ts:Date.now(),debtId:debtId}); const i=tabIds.indexOf("plan"); if(i>=0) goTabTop(i); },
      onGoInversiones:goInversiones});
    if(id==="plan") return React.createElement(PlanTab,{state:vista,set:set,totals:totals,showToast:showToast,simple:simple,gotoSeg:planGoto,clearGoto:function(){ setPlanGoto(null); }});
    // El «Sincronizar» de Cartera actualiza TODO lo conectado: Open Banking + TR + MyInvestor
    // (petición 2026-07-18: «que también sincronice Trade Republic y MyInvestor»).
    if(id==="cartera") return React.createElement(CarteraTab,{state:vista,set:set,totals:totals,fetchPrices:fetchPrices,pricing:pricing,simple:simple,showToast:showToast,onBankSync:sincronizarAMano,syncInv,onReconnectBank:reconnectBank});
    return null;
  };

  /* LAS CUATRO PESTAÑAS NO SE VUELVEN A PINTAR POR ABRIR EL PERFIL (medido 2026-07-26).
     Aquí estaba el coste real de «abrir el perfil sigue yendo lento», y no era la animación:
     con la CPU x12, el toque costaba ~195 ms de hilo bloqueado **incluso quitando el panel
     entero del DOM**, y con TODAS las transiciones apagadas seguía costando lo mismo. Lo que se
     paga es el re-render de App: las cuatro páginas se construyen aquí dentro, así que cualquier
     estado de App —`profileOpen`, el velo, el toast, la barra que se esconde al hacer scroll—
     re-renderizaba Inicio + Gastos + Plan + Cartera enteras. En reposo la traza lo confirma:
     0 ms de tareas largas sin tocar nada, ~195 ms en cuanto cambia un estado de App.
     Las hipótesis «bonitas» (el panel de 1.680 px que se re-rasteriza, el velo, la sombra, el
     radio animado) se midieron una por una y NO son: mueven el rasterizado, que va en otro hilo
     y no bloquea. Están anotadas en el CHANGELOG con su número para no repetirlas.
     ⚠ Las dependencias son TODO lo que leen estas páginas y los cierres que les pasamos, no solo
     lo que se ve en las props: si añades una prop que dependa de otro estado de App, añádelo aquí
     o la pestaña se quedará con un valor viejo. Fuera quedan a propósito los estados de las capas
     de encima (perfil, cajón, toast, barra inferior, pills de update), que es justo el ahorro.

     Y `tab` TAMPOCO ES DEPENDENCIA — segunda vuelta, 2026-07-27. Con `tab` dentro, cambiar de
     pestaña seguía reconstruyendo las cuatro páginas, y eso es exactamente lo que él siguió
     notando: «vas a deudas, te mueves dentro de deudas y luego deslizas a otra tab, es horrible».
     Medido a x12: entrar en Deudas 172 ms, moverse dentro 0 ms (eso ya estaba), **deslizar fuera
     219 ms**. Al quedar fuera, cambiar de pestaña solo re-renderiza los cuatro `div` de arriba
     (que sí necesitan `tab` para la clase `page-live`); React ve el MISMO elemento hijo por
     referencia y se salta el subárbol entero. De ahí que el mapa de abajo ya no vaya memoizado:
     cuatro `createElement` de un `div` no cuestan nada, y lo caro es lo que cuelga de ellos.
     El precio de sacar `tab` son los cierres que lo leían (`goTab`, `cancelSwipe`): ahora leen
     `tabRef`, con el porqué escrito en cada uno.

     Y `drawerOpen` TAMPOCO (20/10/2026). Estaba en la lista aunque ninguna página lo lee: abrir o
     cerrar Ajustes reconstruía las cuatro, y al tocar Cartera desde el cajón ese trabajo caía
     encima del cambio de pestaña («voy de Ajustes a Tus cuentas y pega un tirón»). El cajón es una
     capa de encima, como el perfil. Lo vigila `tests/inicio-deps-ajustes.test.mjs`. */
  const contenidos=useMemo(function(){
    var out={};
    tabIds.forEach(function(id){ if(id!=="gastos") out[id]=pageFor(id); });
    return out;
    // eslint-disable-next-line
  },[vista, totals, budgetStreak, tabIds.join("|"), gotoExp, planGoto, pricing, uid, locked, langLoaded]);
  /* Gastos iba en memo aparte POR la prop `active` — y esa prop era el lag. Ahora se entera
     por bus (`mcSetGastosActive` abajo) y comparte deps con las otras: entrar/salir de Gastos
     ya NO reconstruye Expenses. Se deja el memo propio por si mañana vuelve a necesitar algo
     que las otras no (focusExp sigue aquí). */
  const contenidoGastos=useMemo(function(){
    return tabIds.indexOf("gastos")>=0 ? pageFor("gastos") : null;
    // eslint-disable-next-line
  },[vista, totals, tabIds.join("|"), gotoExp, planGoto, pricing, uid, locked, gastosForceAll, langLoaded]);
  // Ajustes, ya montado y cerrado, se repintaba entero con cada cambio de pestaña y cada barra que se esconde (24/12/2026).
  // Cerrado solo sigue a sus datos; abierto se rehace siempre, como antes, y así ningún toque usa un cierre viejo.
  const ajustes=useMemo(function(){
    return drawerMounted && React.createElement(SettingsPanel,{state:state,vista:vista,set:set,onClose:cierraAjustes,showToast:showToast,uid:uid,onTutoriales:abreTutoriales,totals:totals,refreshFx:refreshFx,
      goGastos:function(){ setDrawerOpen(false); setGastosForceAll(Date.now()); const i=tabIds.indexOf("gastos"); if(i>=0) goTabTop(i); }});
    // eslint-disable-next-line
  },[drawerMounted,state,vista,totals,uid,langLoaded,drawerOpen?{}:0]);
  // Aviso barato a Expenses: sin setState en App que no haga falta, y sin re-render de Gastos.
  useEffect(function(){ mcSetGastosActive(tabIds[tab]==="gastos"); },[tab, tabIds]);
  useEffect(function(){ mcSetCarteraActive(tabIds[tab]==="cartera"); },[tab, tabIds]);
  // Build .22: portal en `#root` z-0; `.app`/`.page` transparentes; lavado en `.season-glow`.
  const season=(state.settings&&state.settings.season)||"";
  const reduceMo=!!(state.settings&&state.settings.reduceMotion);
  // El destello va SIEMPRE que haya temática: el portal lleva el fondo sólido + lavado; reduce-motion
  // solo quita las partículas, no el degradado quieto.
  const seasonOn=!!(season && season!=="none");
  const seasonPool=(seasonOn && !reduceMo) ? SEASON_AMB[season] : null;
  // useMemo: mismos spans entre re-renders → la animación CSS no se reinicia al cambiar de tab.
  const seasonLayers=useMemo(function(){
    if(!seasonOn) return null;
    const N=10, out=[];
    for(let i=0;seasonPool&&i<N;i++){
      const em=seasonPool[i%seasonPool.length];
      const rnd=function(seed){ const x=Math.sin((i+1)*seed)*10000; return x-Math.floor(x); };
      const left=Math.round(rnd(12.9898)*96);
      const sz=14+Math.round(rnd(4.1)*8);
      const dur=16+rnd(7.7)*8;
      const delay=-(rnd(3.3)*dur);
      const sway=(4+Math.round(rnd(5.5)*14))*(rnd(9.1)>0.5?1:-1);
      const spin=(rnd(2.2)>0.5?1:-1)*(60+Math.round(rnd(6.6)*100));
      const op=0.14+rnd(1.7)*0.14;
      out.push(React.createElement("span",{key:i,
        style:{left:left+"vw",fontSize:sz+"px",animationDuration:dur+"s",animationDelay:delay+"s",
          "--sway":sway+"px","--spin":spin+"deg","--op":op}}, em));
    }
    // En `#root`, no en body: body z-1 bajo `#root` z-2 nunca se ve en el swipe (build .21).
    var portalRoot=document.getElementById("root")||document.body;
    return ReactDOM.createPortal(
      React.createElement("div",{className:"season-portal","aria-hidden":"true"},
        React.createElement("div",{className:"season-glow","data-season":season,"aria-hidden":"true"}),
        seasonPool ? React.createElement("div",{className:"season-amb","data-season":season,"aria-hidden":"true"}, out) : null
      ),
      portalRoot
    );
  }, [seasonOn, seasonPool, season]);
  const paginas=tabIds.map(function(id,i){
    var live=mountNeighbors||nativo ? Math.abs(tab-i)<=1 : (i===tab);
    var show=live||!!mountedTabs[id];
    var isHost=hostTab===i;
    // `page-scroll-host` EN el className de React (no solo classList): si no, cualquier
    // setState de App (botnav al bajar) lo borra y el fling pierde la ola nativa.
    return React.createElement("div",{className:"page"+(show?" page-live":"")+(isHost?" page-scroll-host":""),"data-pag":id,key:id,onScroll:onPageScroll,
      inert:nativo&&!isHost?"":undefined},
      show ? React.createElement(PaginaAparte,{el:id==="gastos"?contenidoGastos:contenidos[id],viva:i===tab,de:state._historyOwner}) : null
    );
  });

  const modeChangeWarning=modeChangePending && React.createElement("div",{role:"alert",className:"mode-change-warning",
    style:{position:"fixed",top:0,left:0,right:0,zIndex:2147483647,padding:"16px",background:"var(--bg)",color:"var(--text)",borderBottom:"2px solid var(--accent)",fontSize:14}},t("mode_change_reopen"));
  // Con su propio AskHost: la salida de emergencia del candado («No puedo usar la huella») es un
  // askConfirm, y sin host caía al confirm nativo de Android (y ahora, a cancelar).
  // `key`: con la hoja de entrar ya abierta, el enlace tiene que cambiarla por la de la contraseña nueva.
  const authHoja=showAuth && React.createElement(AuthPanel,{key:recovery?"nueva":authStart,session:session,onClose:function(){ setShowAuth(false); setRecovery(false); },showToast:showToast,recovery:recovery,startMode:authStart});
  if(locked) return React.createElement(React.Fragment,null,modeChangeWarning,React.createElement(LockScreen,{onUnlock:function(){ setLocked(false); }}),React.createElement(AskHost,null));
  if(state.onboarded===false) return React.createElement(React.Fragment,null,
    modeChangeWarning,
    React.createElement(Onboarding,{set:set, cuenta:cloud.enabled()&&!session, showToast:showToast}),
    authHoja,
    toast && React.createElement("div",{className:"toast"},toast.f?toast.f():toast)
  );

  // El mismo dedo puede empezar en el panel o en la franja que le queda
  // por cubrir. El fondo no debe pasar a Gastos al cerrar Ajustes.
  const cierreCajon=drawerOpen?{onTouchStart:drawerStart,onTouchMove:drawerMove,
    onTouchEnd:drawerEnd,onTouchCancel:drawerCancel}:null;
  const cierreFondo=nativo?cierreCajon:null;
  return React.createElement("div",{className:"app v4"+(mcSandbox()?" sandbox":"")},
    modeChangeWarning,
    // seasonLayers → portal en document.body (ver useMemo arriba)
    seasonLayers,
    // Banda de MODO PRUEBAS, siempre visible (2026-07-24). Sin ella es cuestión de tiempo apuntar
    // un gasto de verdad en la cartera de mentira y volverse loco buscándolo. Tocarla te saca.
    mcSandbox() && React.createElement("button",{type:"button",className:"sandbox-bar",
      onClick:function(){ mcExitSandbox(); mcSandboxReload(); }},
      "🧪 MODO PRUEBAS · los datos no son reales · toca para salir"),
    React.createElement("div",{className:"app-shell"+(hostTab>=0?" scroll-host-on":"")+(navBlurOff.current?" nav-sin-blur":""),ref:appShellRef,...cierreFondo},
      React.createElement("div",{className:"viewport"+(hostTab>=0?" scroll-host-open":""),ref:viewportRef},
        React.createElement("div",{className:"track"+(nativo?" track-nativo":"")+(hostTab>=0?" scroll-host-park":" scroll-host-swipe"),ref:trackRef,onScroll:nativo?onPageScroll:undefined}, paginas)
      ),
      // Márgenes de pantalla ancha (iPad): ver `margenIzqRef`. En el móvil no se pintan.
      React.createElement("div",{className:"mc-margen mc-margen-izq",ref:margenIzqRef,"aria-hidden":"true"}),
      React.createElement("div",{className:"mc-margen mc-margen-der",ref:margenDerRef,"aria-hidden":"true"}),
      // Una sola barra: dentro de `.app-shell` siempre, salvo con Tus recibos abierto, que va a <body>
      // para pasarle por encima (`billsOpen`). Cambiar de padre la remonta; es idéntica, no se nota.
      React.createElement(BarraFuera,{fuera:billsOpen,actual:tab,aviso:avisoBarra},function(tab,indRef){
      return React.createElement("nav",{className:"botnav"+(nativo?" botnav-nativa":"")+(billsOpen?" botnav-bills":"")+((navHidden||navHiddenRef.current)&&(nativo||!drawerOpen)&&!profileOpen&&!billsOpen?" botnav-hidden":""),"aria-label":t("nav_aria"),
        onPointerDownCapture:toqueTab,onPointerMoveCapture:toqueTab,onPointerUpCapture:toqueTab,onPointerCancelCapture:toqueTab,onClickCapture:toqueTab},
        React.createElement("div",{className:"botnav-row"},
          React.createElement("div",{className:"botnav-ind"+(drawerOpen||profileOpen?" hide":""),ref:indRef,
            style:{transform:"translateX("+(tab<=1?tab*100:(tab+1)*100)+"%)"}},
            React.createElement("span",null)
          ),
          React.createElement("button",{className:"botnav-tab"+(tab===0&&!drawerOpen&&!profileOpen?" active":""),"data-tour":"inicio",onTouchStart:function(){ prepMountTab(0); },onClick:function(){ setDrawerOpen(false); setProfileOpen(false); goTab(0); }},
            React.createElement(I.home,null), t("tab_dash")),
          React.createElement("button",{className:"botnav-tab"+(tab===1&&!drawerOpen&&!profileOpen?" active":""),"data-tour":"gastos",onTouchStart:function(){ prepMountTab(1); },onClick:function(){ setDrawerOpen(false); setProfileOpen(false); goTab(1); }},
            React.createElement(I.expense,null), t("tab_gastos")),
          React.createElement("div",{className:"botnav-fab-slot"},
            React.createElement("button",{className:"botnav-fab","aria-label":t("v4_apuntar"),"data-tour":"apuntar",onClick:function(){ setApuntarOpen(true); }},
              React.createElement(I.plus,{width:26,height:26,stroke:"currentColor"}))
          ),
          React.createElement("button",{className:"botnav-tab"+(tab===2&&!drawerOpen&&!profileOpen?" active":""),"data-tour":"plan",onTouchStart:function(){ prepMountTab(2); },onClick:function(){ setDrawerOpen(false); setProfileOpen(false); goTab(2); }},
            React.createElement(I.calendar,null), t("tab_plan")),
          React.createElement("button",{className:"botnav-tab"+(tab===3&&!drawerOpen&&!profileOpen?" active":""),"data-tour":"cartera",onTouchStart:function(){ prepMountTab(3); },onClick:function(){ setDrawerOpen(false); setProfileOpen(false); goTab(3); }},
            React.createElement(I.invest,null), t("tab_cartera"))
        )
      ); })
    ),
    React.createElement(AskHost,null),
    React.createElement(BizumConceptoPuerta,{state:state,set:set,bloqueada:!!(tutOpen||whatsNew||apuntarOpen||syncReport||showAuth||banks||drawerOpen||profileOpen)}),
    cloud.enabled() && sharedOpen && React.createElement(SharedPanel,{state:state,set:set,uid:uid,totals:totals,showToast:showToast,
      meEmail:(session&&session.user&&session.user.email)||null,onClose:function(){ setSharedOpen(false); }}),
    React.createElement(ApuntarSheet,{open:apuntarOpen,onClose:function(){ setApuntarOpen(false); },state:state,set:set,showToast:showToast,
      goGastos:goGastosMovs}),
    tutOpen && React.createElement(PuertaTrozo,{src:"tutoriales.js",comp:"TutorialesHoja",p:{primera:tutOpen==="primera",onClose:function(){ setTutOpen(false); if(tutOpen!=="primera") setDrawerOpen(true); },
      alVerlo:function(){ set(function(s){ return Object.assign({},s,{tourSeen:true}); }); },showToast:showToast,goTab:goTab}}),
    whatsNew && React.createElement(WhatsNew,{onClose:function(){ setWhatsNew(false); },showToast:showToast,set:set,state:state}),
    (upd.updateReady||upd.otaReady) && React.createElement("button",{className:"update-pill",onClick:function(){ upd.applyUpdate(showToast); }},
      (upd.otaReady&&!upd.otaDownloaded)?t("upd_downloading"):t("upd_ready")),
    upd.apkUpd && React.createElement("button",{className:"update-pill",onClick:function(){ upd.installApk(showToast); }}, tf("apk_ready",{v:upd.apkUpd.versionName})),
    !online && React.createElement("div",{className:"offline-pill"}, t("off_pill")),
    // Con Ajustes o el perfil encima no hay barra de abajo que salvar: el aviso baja a su sitio en
    // vez de quedarse flotando sobre las filas (auditoría 237, P2-13).
    toast && React.createElement(toast.toca?"button":"div",{type:toast.toca?"button":undefined,className:"toast"+(toast.toca?" toast-toca":"")+(drawerOpen||profileOpen||banks?" toast-low":""),onClick:toast.toca||undefined},toast.f?toast.f():toast,
      !toast.f&&trQueFalta(toast) && React.createElement("button",{type:"button",className:"bk-renew",style:{display:"block",margin:"10px auto 0"},onClick:function(){ conectaTr(trQueFalta(toast)); }}, t("bs_cta"))),
    // «Sincronizar bancos» desde aquí también trae Trade Republic (`sincronizarAMano`), como en Cartera.
    banks && React.createElement(BankPanel,{state:state,set:set,showToast:showToast,uid:uid,onBankSync:sincronizarAMano,totals:totals,fetchPrices:fetchPrices,
      focusAspsp:banks.focus,focusVez:banks.vez,origen:banks.origen,accion:banks.accion,onClose:cierraBancos}),
    syncReport && ReactDOM.createPortal(React.createElement(SyncReportSheet,{items:filasSinAvisoTr(syncReport,state,uid),onTr:conectaTr,onClose:function(){ setSyncReport(null); }}),document.body),
    authHoja,
    // Con Ajustes o el perfil encima, los toques se quedan aquí (el porqué, en `.shell-tapa` de shell.html).
    React.createElement("div",Object.assign({className:"shell-tapa","aria-hidden":"true",
      style:cierreFondo?{visibility:"visible"}:null},cierreFondo)),
    // Velo de Ajustes: solo en tableta a lo ancho.
    React.createElement("div",Object.assign({className:"aj-velo"+(ajustesPuestos?" on":""),ref:ajVeloRef,
      "aria-hidden":"true",onClick:cierraAjustes},cierreCajon)),
    React.createElement("div",Object.assign({
      className:"settings-push aj-cajon"+(ajustesPuestos?" open":""),ref:drawerRef
    },cierreCajon),
      React.createElement("div",{className:"settings-push-h"},
        React.createElement("button",{className:"back","aria-label":t("v4_back"),onClick:cierraAjustes},"‹"),
        React.createElement("h1",null, t("settings"))
      ),
      /* «Sincronizar bancos» de Ajustes ahora sincroniza TAMBIÉN Trade Republic, como ya hacía el
         de Cartera. Antes solo lanzaba `runBankSync` (Open Banking), así que el botón que él usa
         para arreglar TR ni siquiera lo tocaba: para él TR es un banco más —lo tiene en el widget—
         y esperar que adivine que va por otro camino es cosa nuestra, no suya. */
      ajustes
    ),
    React.createElement("div",{className:"profile-dim-layer"+(profileOpen?" on":""),ref:dimLayerRef,style:profileOpen?{opacity:"1"}:undefined,"aria-hidden":"true",
      // Solo recibe toques en tableta a lo ancho, donde el perfil es una tarjeta con fondo alrededor.
      onClick:function(){ setProfileOpen(false); }}),
    /* Los gestos NO van por props de React (ver el efecto `profileOpen` de arriba): React registra
       `onTouchMove` como pasivo y ahí `preventDefault()` no hace nada. */
    React.createElement("div",{
      className:"profile-pull"+(profileOpen?" open":""),
      ref:profileRef
    },
      profileMounted && React.createElement(ProfilePanel,{state:state,set:set,
        onClose:function(){ setProfileOpen(false); },
        signedIn:!!(session&&session.user),
        onSignin:function(){ setProfileOpen(false); onCloudClick(); },
        onSignup:function(){ setProfileOpen(false); onSignupClick(); },
        onOpenSettings:function(){ setProfileOpen(false); setDrawerOpen(true); }})
    )
  );
}

