/* AÑADIR Y EDITAR UN RECIBO POR PASOS (peso, 25/12/2026): la hoja de Plan › Recibos y de «Tus recibos». Fuera del index porque
   solo se ve al tocar «Añadir» o un recibo. La puerta es `PuertaReciboPasos` (14). Aquí solo está la hoja: lo que comparte con
   el resto (duplicados, borrador del plan, el carril de los pasos, `RpPaso`) sigue en 14. */
function ReciboPasos({mode, row, once, flujo, nombre, conPersona, state, set, totals, banks, destinos, onClose, onSaved, onEditOther, onRemove, ensayo}){
  const edit=mode==="edit";
  const y=totals.curYear, m=totals.curMonth, today=totals.today, cur=y*12+m;
  /* El mes de «Solo <mes>»: el de abrir la hoja, aunque se guarde pasada la medianoche del día 1. Solo
     cambia si ese mes ya no admite el cambio, y entonces se vuelve a preguntar. `marcado`: al elegirlo
     ya estaba marcado pagado a mano. */
  const [abierta,setAbierta]=useState({y:y,m:m,marcado:false});
  // El origen son los bancos de recibos; el destino, cualquier cuenta tuya: con solo un banco de
  // recibos la lista salía vacía y no se podía crear el traspaso (caso real del 21/11/2026).
  const bancosDestino=Array.from(new Set((destinos||[]).concat(banks)));
  /* Lo que entra y lo que mueves (`flujo`) se da de alta y se edita con ESTOS pasos desde el
     12/11/2026 («incluso la creación es diferente»): nombre, importe, cuándo, cuenta y resumen, como
     un recibo. Sin «En varios pagos» ni Más opciones (un flujo no los tiene); el día puede ir por
     regla (primer o último día hábil), como siempre; y un traspaso elige de qué cuenta sale y a cuál va. */
  const kind=edit?row.kind:(flujo?"flow":once?"oneoff":"fixed");
  const esFlujo=kind==="flow";
  const it=edit?(esFlujo&&Number.isFinite(row.monthly)?Object.assign({},row.item,{amount:Math.abs(row.monthly)}):row.item):null;
  const vivo=edit&&kind==="fixed"?(state.fixed||[]).find(function(e){ return e.id===row.id; })||it:it;
  /* Compartido (tanda 5): el importe que se teclea es lo que cobra el banco y tu parte sale del
     reparto. Uno compartido de antes (solo `bankAmount`, sin decir con quién) no se convierte
     solo: su importe sigue bloqueado hasta que digas con quién lo pagas (`viejo`). */
  const vigente=edit&&kind==="fixed"?repartoVigente(it):null;
  const viejo=edit&&kind==="fixed"&&!vigente&&Number(it.bankAmount)>0&&repartoAdmite(it);
  /* Un reparto que ya no cuadra (lo rompió un cliente viejo o una mezcla a medias) se ofrece para
     rehacerlo: sus personas vuelven al borrador y al guardar cuadra de nuevo (rev. t5, R5). */
  const roto=viejo&&Array.isArray(it.reparto)?it.reparto.filter(function(x){ return x&&typeof x.id==="string"&&x.id&&String(x.n||"").trim()&&REPARTO_VIAS.indexOf(x.via)>=0; }):[];
  const inicial=React.useMemo(function(){
    // El último día del mes ya no queda «desde mañana» en este mes: se empieza en el siguiente.
    // Con el mes en curso marcado (y desactivado) el −/+ daba el día 32 (beta, 31/10/2026).
    // «Añadir "x" como recibo» desde el buscador de Tus recibos llega con el nombre puesto.
    if(!edit) return {name:nombre||"",category:"",amount:"",variable:false,mode:once?"once":"rec",freq:"mes",months:[],day:null,
      once:{ym:today>=rp4DiasMes(cur)?cur+1:cur,day:null},plan:null,account:banks[0]||"sin_banco",reparto:[],
      fk:"income",when:"",to:null};
    if(kind==="flow"){
      const ms=Array.isArray(it.months)?it.months.slice().sort(function(a,b){ return a-b; }):[];
      // Sin `freq` guardada (los de antes) se deduce de los meses; si no cuadra con ninguna, «Una vez al año» con sus meses.
      const fr=it.freq&&RP4_FREQS.some(function(q){ return q[0]===it.freq; })?it.freq:!ms.length?"mes"
        :(["bimestral","trimestral","semestral"].find(function(q){ return goalSyncEqual(chargeMonths({freq:q}),ms); })||"año");
      const tr=it.kind==="transfer";
      return {name:it.name||"",category:"",amount:rp4Raw(it.amount),variable:false,mode:it.once?"once":"rec",freq:fr,months:fr==="mes"?[]:ms,
        day:cleanDay(it.day),when:it.when||"",once:it.once?{ym:Number(it.once.y)*12+Number(it.once.m),day:cleanDay(it.day)||1}:{ym:cur,day:today},plan:null,
        account:tr?(it.from||"sabadell"):(it.to||"sabadell"),to:tr?(it.to||null):null,fk:tr?"transfer":"income",reparto:[]};
    }
    if(kind==="oneoff") return {name:it.name||"",category:"",amount:rp4Raw(it.amount),variable:false,mode:"once",freq:"mes",months:[],day:it.day||null,
      once:{ym:(Number(it.year)||y)*12+(Number(it.month)||m),day:cleanDay(it.day)||1},plan:null,account:it.account||banks[0]||"sabadell",reparto:[]};
    const sch=hasSchedule(it);
    return {name:it.name||"",category:it.category||"",amount:rp4Raw(sch?it.schedule.reduce(function(a,x){ return a+(Number(x.amt)||0); },0):vigente||viejo?it.bankAmount:it.amount),
      variable:!!it.variable,mode:sch?"split":"rec",freq:({mensual:"mes",anual:"año"})[it.freq]||it.freq||"mes",months:Array.isArray(it.months)?it.months.slice():[],day:cleanDay(it.day),
      once:{ym:cur,day:today},plan:sch?it.schedule.map(function(x){ return {m:x.m,day:cleanDay(x.day),amt:rp4Raw(x.amt)}; }):null,account:accOf(it),
      reparto:(vigente||roto).map(function(x){ return {id:x.id,n:x.n,via:x.via,debtId:x.via==="debt"?x.debtId:null,amt:x.auto?"":rp4Raw(x.amt)}; })
        // Desde Todos › Personas con un compartido de antes: la persona entra con todo el resto a la vista.
        .concat(conPersona&&viejo&&!roto.length?[{id:conPersona.id,n:conPersona.n,via:conPersona.via,debtId:conPersona.via==="debt"?conPersona.debtId:null,
          amt:Number(it.bankAmount)>Number(it.amount)?rp4Raw(Math.round((it.bankAmount-it.amount)*100)/100):""}]:[]),
      prueba:typeof it.pruebaHasta==="string"?it.pruebaHasta:null,perm:Number(it.permHasta)>0?Number(it.permHasta):null};
  },[]);
  const [paso,setPaso]=useState(edit?4:0);
  /* Al abrir solo nace el paso que se ve. Los otros cuatro (teclado, 31 días, meses, bancos) están
     plegados fuera de la vista, pero se creaban y maquetaban con la hoja, en el fotograma en que
     empieza a subir: 434 cajas que maquetar, ahora 174 (trazas a ×6 del 10/11/2026). Llegan cuando
     ya ha subido, o en el mismo toque que cambia de paso. En el ensayo en seco van todos: es su
     primera vez. */
  const [otros,setOtros]=useState(!!ensayo);
  useEffect(function(){
    let vivo=true;
    const id=setTimeout(function(){ mcScheduleIdle(function(){ if(vivo) setOtros(true); },600); },560);
    return function(){ vivo=false; clearTimeout(id); };
  },[]);
  // Por dónde se ha llegado a cada paso: Atrás deshace ESE camino. Con «Visto en tu banco» (del
  // nombre al resumen) o al tocar una línea del resumen, volver iba por pasos que nadie había
  // abierto (beta 4.26.200: «al darle al de 2.050 hace cosas raras»).
  const rastro=useRef([]);
  // Ya se ha visto el resumen: desde un paso, el botón vuelve a él en vez de seguir uno a uno.
  const [resumido,setResumido]=useState(edit);
  const espera=useRef(0), sigue=useRef(null);
  const suelta=function(){ if(sigue.current) sigue.current(); };
  useEffect(function(){ return function(){ clearTimeout(espera.current); suelta(); }; },[]);
  // Lo siguiente que hay que elegir, a la vista y sin salto: la hoja ACOMPAÑA al plegable fotograma a
  // fotograma mientras crece o se cierra, como «¿Te llega?» en la 228. Antes esperaba 380 ms a que
  // terminara de abrirse y luego se deslizaba aparte: se abría, se paraba y daba un segundo empujón; y al
  // cerrar, el hueco desaparecía antes de tiempo y la hoja caía de golpe (vídeo del 11/11, «Más opciones»).
  const diasRef=useRef(null), mesesRef=useRef(null), pagosRef=useRef(null);
  // Al abrir «Más opciones», si no cabe entero, basta con ver con quién lo pagas: sin que la hoja corra 600 px sola.
  const masRef=useRef(null), masBtnRef=useRef(null), masHastaRef=useRef(null), extraRefs={prueba:useRef(null),perm:useRef(null)}, extraBtnRefs={prueba:useRef(null),perm:useRef(null)};
  const acompana=function(body,paso,ms,fin){
    suelta();
    let raf=0;
    const hasta=performance.now()+(mcReduced()?0:ms), t0=performance.now();
    const corta=function(){
      cancelAnimationFrame(raf); raf=0;
      body.removeEventListener("touchstart",corta); body.removeEventListener("wheel",corta);
      if(sigue.current===corta) sigue.current=null;
      if(fin) fin();
    };
    const vuelta=function(){
      const ahora=performance.now();
      paso(Math.min(1,(ahora-t0)/Math.max(1,hasta-t0)),ahora-t0);
      if(ahora<hasta) raf=requestAnimationFrame(vuelta); else corta();
    };
    // Un dedo en la hoja manda: deja de acompañar y no pelea con quien desliza.
    body.addEventListener("touchstart",corta,{passive:true}); body.addEventListener("wheel",corta,{passive:true});
    sigue.current=corta;
    raf=requestAnimationFrame(vuelta);
  };
  /* El destino se sabe desde el primer fotograma: el pliegue crece, pero lo de dentro ya está maquetado a
     su alto. La hoja va hacia él con la curva y el tiempo del pliegue. Antes perseguía el borde del pliegue
     fotograma a fotograma: con «Más opciones» (seis caras y una fila por persona, ~600 px) la hoja corría
     ~250 px en cuatro fotogramas hasta dejar el botón arriba, parte del «sale como un flash raro» (vídeo
     del 12/11; la otra parte, la hoja transparente, era el toque: ver `useSheetSwipe`). `hasta`: lo que basta ver
     cuando todo lo desplegado no cabe. */
  const mostrar=function(ref,conTitulo,hasta){
    const el=ref.current, body=el&&el.closest(".rp4-body");
    if(!body) return;
    const desde=body.scrollTop;
    acompana(body,function(p,ms){
      /* A la vista lo que hay que elegir SIN que el título del paso se salga por arriba: con «nearest» a secas
         «¿Cuándo se cobra?» quedaba cortado a media altura contra el borde del cuerpo (revisión 7/11). */
      const st=el.closest(".rp4-step"), h=st&&st.querySelector(".rp4-h"), n=hasta&&hasta.current;
      const b=body.getBoundingClientRect(), e=el.getBoundingClientRect();
      const falta=function(abajo){ return abajo>b.bottom-12?abajo-b.bottom+12:(e.top<b.top?e.top-b.top-8:0); };
      let d=falta(e.top+el.scrollHeight);
      // Solo con «titulo»: en «En varios pagos» el título no se corta; al elegir meses/días lo que se elige manda.
      // Con un ref en su lugar, lo que no se sale por arriba es esa fila: la que se ha tocado para abrir.
      const tope=conTitulo&&conTitulo.current?conTitulo.current:h;
      const techo=conTitulo&&tope?Math.max(tope.getBoundingClientRect().top-b.top-8,0):Infinity;
      // Si todo no cabe sin que se vaya arriba lo tocado, basta con `hasta`: lo demás, a mano.
      if(n&&d>techo) d=falta(n.getBoundingClientRect().bottom);
      if(d>0) d=Math.min(d,techo);
      // Los .35 s del pliegue (`.pr6-fold`); lo que sobra de vuelta recoge el relleno que aún crecía.
      const y=desde+(body.scrollTop+d-desde)*mcCurvaCasa(mcReduced()?1:ms/350);
      if(Math.abs(y-body.scrollTop)>0.5) body.scrollTop=y;
    },450);
  };
  /* Al plegar, el hueco se iba en las primeras décimas y el navegador recolocaba la hoja de golpe para no
     dejar hueco debajo. Se reserva el alto mientras la hoja baja con la misma curva del plegable. */
  const ocultar=function(ref){
    const el=ref.current, body=el&&el.closest(".rp4-body"), track=body&&body.firstElementChild;
    if(!track) return;
    const alto=body.scrollHeight, desde=body.scrollTop, vista=body.clientHeight;
    const hasta=Math.max(0,Math.min(desde,alto-el.getBoundingClientRect().height-vista));
    if(desde-hasta<1) return;
    track.style.minHeight=alto+"px";
    acompana(body,function(p){ body.scrollTop=desde-(desde-hasta)*(1-Math.pow(1-p,3)); },350,function(){ track.style.minHeight=""; });
  };
  const [f,setF]=useState(inicial);
  const [fresh,setFresh]=useState(false);
  const [scope,setScope]=useState("desde");   // null: lo elegido dejó de valer y falta elegir otra vez
  const [repregunta,setRepregunta]=useState(false);
  const [escrito,setEscrito]=useState(null);
  const hoyRef=useRef(0); hoyRef.current=cur*100+today;
  const [gone,setGone]=useState(false);
  const [padFor,setPadFor]=useState(null);
  const [tecleado,setTecleado]=useState(false);
  // Abierto si ya hay algo dentro: así se ve lo que tiene sin buscarlo (prototipo: `addMore`).
  const [mas,setMas]=useState(!!vigente||viejo||!!(inicial.prueba||inicial.perm));
  const [extra,setExtra]=useState(null);   // «prueba» o «perm» desplegado dentro de Más opciones
  const [persona,setPersona]=useState(null);   // {pid} o {draft:true}: ficha de persona encima
  const [nuevas,setNuevas]=useState(conPersona?[conPersona]:[]);       // personas creadas en este alta, aún sin recibo
  // Lo que se ha tocado al editar: solo eso va al recibo. Releer y volver a escribir lo demás
  // (unos pagos sin día, unos meses por defecto) lo cambiaría sin que nadie lo pidiera.
  const [tocado,setTocado]=useState(roto.length||conPersona&&viejo?{reparto:true}:{});
  const toca=function(){ const ks=arguments; setTocado(function(o){ const n=Object.assign({},o); Array.prototype.forEach.call(ks,function(k){ n[k]=true; }); return n; }); };
  const savedRef=useRef(false);
  const titleRef=useRef(null), sideRef=useRef(null);
  const onCloseRef=useRef(onClose); onCloseRef.current=onClose;
  // `ensayo`: montaje en seco de `mcEnsayar`, sin candado, gesto de borde ni entrada de Atrás.
  const swipe=useSheetSwipe(!ensayo,function(){ onCloseRef.current&&onCloseRef.current(); },{nativeScroll:true,soloVelo:true});
  const sheetRef=swipe.sheetRef;
  const pasoRef=useRef(paso); pasoRef.current=paso;
  const upd=function(p){ setF(function(o){ return Object.assign({},o,p); }); };
  const ir=function(n){
    clearTimeout(espera.current); suelta();
    setPadFor(null); setGone(false);
    const p=pasoRef.current, r=rastro.current;
    if(n===p) return;
    /* Del resumen a cualquier paso se apunta SIEMPRE el resumen: Atrás vuelve a él (antes, «Nombre»
       tras «Visto en tu banco» vaciaba el rastro y Atrás cerraba la hoja con el borrador; revisión
       del QA). Volver al resumen recorta el rastro hasta él; ir adonde se venía es volver. */
    const ri=n===4?r.lastIndexOf(4):-1;
    if(p===4) r.push(p);
    else if(ri>=0) r.length=ri;
    else if(r.length&&r[r.length-1]===n) r.pop(); else r.push(p);
    if(n===1) setFresh(!!f.amount);
    if(n===4) setResumido(true);
    pasoRef.current=n; setOtros(true); setPaso(n);
  };
  const padRef=useRef(padFor); padRef.current=padFor;
  // Con un teclado abierto, Atrás (botón, gesto o sistema) cierra solo el teclado (rev. t5, uso 2).
  useBackClose(padFor!=null,function(){ setPadFor(null); });
  const atras=React.useCallback(function(){
    clearTimeout(espera.current); suelta();
    if(padRef.current!=null){ setPadFor(null); return true; }
    setPadFor(null); setGone(false);
    const r=rastro.current;
    // En el primer paso atrás cierra, y la hoja baja como subió (sin animar desaparecía de golpe).
    if(!r.length){ swipe.close(); return false; }
    const n=r.pop(); pasoRef.current=n; setOtros(true); setPaso(n); return true;
  },[]);
  const atrasRef=useRef(atras); atrasRef.current=atras;
  useBackClose(!ensayo,function(){ atrasRef.current(); },paso);
  // Tercer argumento verdadero y distinto en cada paso: con el paso 0 a secas el gesto quedaba apagado.
  const side=useEdgePageClose(!ensayo,atras,"p"+paso,sideRef,{plainScroll:true,hoja:swipe.close,soloPaso:function(){ return rastro.current.length>0; }});
  // El paso de llegada se ve desde arriba: el carril cambia de contenido, no de sitio.
  const bodyRef=useRef(null), trackRef=useRef(null);
  usePasosCarril(trackRef,bodyRef,paso);
  useEffect(function(){
    const id=requestAnimationFrame(function(){ if(titleRef.current) titleRef.current.focus({preventScroll:true}); });
    return function(){ cancelAnimationFrame(id); };
  },[paso]);
  const mesesElegir=f.mode==="rec"&&f.freq!=="mes";
  const diasListos=f.mode==="rec"&&(f.freq==="mes"||f.months.length>0);
  // Tras «Cada mes» solo había días visibles; al pasar a «Una vez al año» el plegable de meses
  // aún se abría (350 ms) y parecía que solo quedaban los días 1–31 (beta 4.26.209).
  useLayoutEffect(function(){
    if(paso!==2||!mesesElegir) return;
    mostrar(mesesRef);
  },[paso,f.freq,f.mode,mesesElegir]);
  useEffect(function(){
    const onKey=function(e){
      if(document.documentElement.classList.contains("ask-open")||document.querySelector('[data-sheet="persona"]')) return;
      if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); side.close(); return; }
      if(e.key!=="Tab"||!sheetRef.current) return;
      e.stopPropagation();
      mcTabTrap(e,sheetRef.current);
    };
    document.addEventListener("keydown",onKey,true);
    return function(){ document.removeEventListener("keydown",onKey,true); };
  },[]);
  const amt=parseNumPadRaw(f.amount);
  const plan=f.mode==="split"?(f.plan||rp4PlanInicial(amt,f.name,m)):null;
  const pr=plan?rp4Plan(plan,amt):null;
  const setPlan=function(fn){ setF(function(o){ const pl=(o.plan||rp4PlanInicial(parseNumPadRaw(o.amount),o.name,m)).map(function(x){ return Object.assign({},x); }); fn(pl); return Object.assign({},o,{plan:pl}); }); };
  const onceDias=rp4DiasMes(f.once.ym);
  const ok=[
    !!String(f.name||"").trim(),
    amt>0,
    f.mode==="once"?cleanDay(f.once.day)!=null&&f.once.day<=onceDias&&f.once.ym>=cur&&(edit&&!tocado.when||rp4OnceOk(f.once,cur,today))
      :f.mode==="split"?!!(pr&&pr.ok)
      :(cleanDay(f.day)!=null||esFlujo&&!!f.when)&&(f.freq!=="año"||f.months.length>0)
        // Una entrada no mensual sin meses se proyectaría cada mes (`flowMonths` no mira la frecuencia).
        &&(!esFlujo||f.freq==="mes"||f.months.length>0),
    !!f.account&&(!esFlujo||f.fk!=="transfer"||!!f.to&&f.to!==f.account),
    true];
  /* ¿Lo pagas con alguien? (tanda 5). Las personas que ya están en otros recibos y las creadas en
     esta hoja; el nombre y la forma de pago salen de la persona, por si se editó con la hoja abierta. */
  const conocidas=personasDe(state).concat(nuevas.filter(function(x){ return !personasDe(state).some(function(p){ return p.id===x.id; }); }));
  const deQuien=function(x){ return conocidas.find(function(p){ return p.id===x.id; })||x; };
  const admite=kind==="fixed"&&f.mode==="rec"&&f.freq!=="año";
  const mensual=f.mode==="rec"&&f.freq==="mes";
  const rr=kind==="fixed"&&f.reparto.length?repartoResolver(f.reparto.map(function(x){ const q=deQuien(x);
    return {id:x.id,n:q.n,via:q.via,debtId:q.via==="debt"?q.debtId:null,amt:parseNumPadRaw(x.amt),auto:!(parseNumPadRaw(x.amt)>0)}; }),amt):null;
  // Compartir pide un recibo de cada vez, que tu parte no se quede en cero y, para descontar de
  // una deuda, que se cobre todos los meses (la cuota es la misma cada mes).
  const repOk=!rr||admite&&rr.ok&&(mensual||!rr.partes.some(function(x){ return x.via==="debt"; }));
  // Al editar solo cuenta lo tocado: un recibo viejo con pagos sin día se puede renombrar igual.
  const listo=(edit&&(kind==="fixed"||esFlujo)?ok[0]&&ok[3]&&(!tocado.amount||ok[1])&&(!(tocado.when||(f.mode==="split"&&tocado.amount))||ok[2]):ok.every(Boolean))&&repOk;
  // Visto en tu banco y duplicado: solo al dar de alta (en edición ya sabes qué recibo es).
  const visto=React.useMemo(function(){ return edit||esFlujo?[]:rp4VistoEnBanco(state); },[state.expenses,state.fixed]);
  const qn=recNorm(f.name);
  // También con el nombre de una sugerencia o del buscador: «Gas» tocado avisa igual que tecleado.
  const dup=!edit&&kind==="fixed"?rp4Duplicado(state.fixed,f.name,f.category,f.mode==="split"?0:amt):null;
  // Lo que se ve en el resumen sale del mismo recibo que se guardaría.
  const borrador=function(){
    const base={name:String(f.name).trim(),amount:amt,account:f.account};
    if(f.category) base.category=f.category;
    if(f.variable) base.variable=true;
    // Prueba gratis y permanencia (Más opciones): solo si se pusieron, nunca una fecha por defecto.
    if(kind==="fixed"&&f.mode!=="once"){ if(f.prueba) base.pruebaHasta=f.prueba; if(f.perm) base.permHasta=f.perm; }
    if(f.mode==="split") return Object.assign(base,{freq:"año",schedule:pr.sched,day:pr.sched[0].day,amount:Math.round(amt*100)/100});
    base.freq=f.freq;
    const def=chargeMonths({freq:f.freq});
    if(f.freq!=="mes"&&f.months.length){ const ms=f.months.slice().sort(function(a,b){ return a-b; }); if(!goalSyncEqual(ms,def)) base.months=ms; }
    base.day=cleanDay(f.day);
    // Compartido: el banco cobra el importe entero y tu parte es lo que queda (SPEC §6).
    if(rr&&rr.ok){ base.amount=rr.mia; base.bankAmount=Math.round(amt*100)/100; base.reparto=rr.partes; }
    else if(viejo&&!f.reparto.length){ base.amount=it.amount; base.bankAmount=it.bankAmount; }
    return base;
  };
  const otroMes=abierta.y*12+abierta.m!==y*12+m, hastaDia=otroMes?new Date(abierta.y,abierta.m,0).getDate():today;
  const cobrado=function(s,e){ return fixedPaymentState(s,e,abierta.y,abierta.m,hastaDia).paid; };
  const pagadoYa=edit&&kind==="fixed"&&vivo?cobrado(state,vivo):false;
  /* Movido «Solo diciembre» y tocado otra vez su día de siempre: el recibo no cambia, no había nada que
     guardar y se quedaba movido (beta 4.26.337, 23/12/2026). Cobrado por el banco o marcado pagado a mano,
     el mes no se reescribe: la marca no es un cobro y `fixedPaymentState` no la ve. */
  const cerrado=function(s,e){ return cobrado(s,e)||fixedMarcadoAMano(e,abierta.y,abierta.m)!=null; };
  const movido=edit&&kind==="fixed"&&vivo&&occursIn(vivo,abierta.m)&&!cerrado(state,vivo)?fixedSoloMes(vivo,abierta.y,abierta.m):null;
  const vuelve=!!(movido&&cleanDay(movido.day))&&!!tocado.dia&&f.mode==="rec"&&!hasSchedule(vivo)&&cleanDay(f.day)!=null&&cleanDay(f.day)===cleanDay(vivo.day);
  const cambios=edit&&kind==="fixed"?(function(){
    const d=borrador(), p={};
    let ks=[];
    if(tocado.name) ks=ks.concat(["name","category"]);
    if(tocado.amount) ks=ks.concat(["amount","variable"]);
    if(tocado.amount||tocado.reparto) ks=ks.concat(["amount","bankAmount","reparto"]);
    if(tocado.when) ks=ks.concat(["freq","day","months","schedule"]);
    if(tocado.account) ks.push("account");
    if(tocado.prueba) ks.push("pruebaHasta");
    if(tocado.perm) ks.push("permHasta");
    // En varios pagos el importe es la suma de los pagos: van juntos.
    if(f.mode==="split"&&(tocado.amount||tocado.when)) ks=ks.concat(["amount","freq","day","months","schedule"]);
    Array.from(new Set(ks)).forEach(function(k){
      const norm=function(v){ return v==null||v===false||(Array.isArray(v)&&!v.length)?null:v; };
      const a=norm(it[k]), b=norm(d[k]);
      if(!goalSyncEqual(a,b)) p[k]=b;
    });
    if(p.amount!=null&&rp4Cent(p.amount)===rp4Cent(it.amount)) delete p.amount;
    if(vuelve) p.day=cleanDay(f.day);
    return p;
  })():null;
  // «Solo este mes / Desde ahora» (SPEC §7): solo si cambian importe o día de un recibo de los de
  // cada vez, que se cobra este mes y aún no se ha pagado. Pagado ya, «Desde ahora» no lo toca.
  const importa=!!cambios&&("amount" in cambios||"day" in cambios);
  const cabe=function(s,e,Y,M,T){ return occursIn(e,M)&&!hasSchedule(e)&&!(e.bankAmount>0)&&!fixedPaymentState(s,e,Y,M,T).paid; };
  const pregunta=function(Y,M,T){
    return importa&&f.mode==="rec"&&!hasSchedule(it)&&!(it.bankAmount>0)&&!f.reparto.length&&!("freq" in cambios)&&!("months" in cambios)
      &&occursIn(it,M)&&occursIn(Object.assign({},it,cambios),M)&&cabe(state,vivo,Y,M,T);
  };
  const conScope=pregunta(abierta.y,abierta.m,hastaDia);
  /* El alcance elegido no se cambia solo: con «Solo diciembre» puesto, si diciembre se cobraba antes de
     guardar, el cambio pasaba a todos los meses (repaso del 23/12/2026). Si ya no vale, no se guarda y se
     pregunta otra vez; también si no había nada que preguntar en diciembre y ya es enero, que sí lo tiene. */
  const marcadoLuego=function(e){ return !abierta.marcado&&fixedMarcadoAMano(e,abierta.y,abierta.m)!=null; };
  const caduca=importa&&(scope==="mes"?!conScope||marcadoLuego(vivo):otroMes&&!conScope&&pregunta(y,m,today));
  const sinAlcance=caduca||importa&&scope==null;
  const sc=importa&&scope!=="desde"?scope:"desde";
  // Lo mismo con lo guardado AHORA. «Desde ahora» con el mes ya pagado no lo tocaba: si ese pago se deshace, sí lo tocaría.
  const vale=function(s){
    const e=(s.fixed||[]).find(function(x){ return x.id===row.id; });
    if(!e||!importa) return true;
    return sc==="mes"?cabe(s,e,abierta.y,abierta.m,hastaDia)&&!marcadoLuego(e):sc==="desde"&&(!pagadoYa||cobrado(s,e));
  };
  const guardar=function(){
    if(savedRef.current||!listo||sinAlcance) return;
    savedRef.current=true;
    const nombre=String(f.name).trim();
    if(esFlujo){
      const tr=f.fk==="transfer", d={name:nombre,kind:f.fk,amount:Math.round(amt*100)/100,to:tr?f.to:f.account,from:tr?f.account:undefined};
      if(f.mode==="once"){ const Y=Math.floor((f.once.ym-1)/12); Object.assign(d,{once:{y:Y,m:f.once.ym-Y*12},day:f.once.day,when:undefined,months:undefined,freq:undefined}); }
      else {
        const ms=f.months.slice().sort(function(a,b){ return a-b; });
        Object.assign(d,{once:undefined,freq:f.freq==="mes"?undefined:f.freq,months:f.freq==="mes"||!ms.length?undefined:ms,
          day:f.when?undefined:cleanDay(f.day),when:f.when||undefined});
      }
      if(!edit){
        const it={id:uid()};
        Object.keys(d).forEach(function(k){ if(d[k]!==undefined) it[k]=d[k]; });
        addFlowItem(set,it);
        onSaved(f.fk,nombre);
      } else {
        // Solo lo tocado: releer y reescribir lo demás cambiaría la entrada sin que nadie lo pidiera.
        const ks=[];
        if(tocado.name) ks.push("name");
        if(tocado.amount) ks.push("amount");
        if(tocado.when) ks.push("once","day","when","months","freq");
        if(tocado.account) ks.push("kind","to","from");
        const patch={};
        ks.forEach(function(k){ if(!goalSyncEqual(it[k]===undefined?null:it[k],d[k]===undefined?null:d[k])) patch[k]=d[k]; });
        if(Object.keys(patch).length) patchFlowById(set,row.id,patch);
        onSaved(f.fk,nombre,tf("rp4_saved",{name:nombre}));
      }
      swipe.close();
      return;
    }
    if(!edit){
      if(f.mode==="once"){
        const Y=Math.floor((f.once.ym-1)/12), M=f.once.ym-Y*12;
        addOneoffItem(set,{id:uid(),name:nombre,amount:Math.round(amt*100)/100,month:M,year:Y,day:f.once.day,account:f.account});
        onSaved("oneoff",nombre);
      } else {
        const nuevo=conMesDeAlta(Object.assign({id:uid()},borrador()));
        descuentoPregunta(state,function(s){ return deudasTrasReparto(s,Object.assign({},s,{fixed:(s.fixed||[]).concat([nuevo])})); }).then(function(fix){
          addFixedItem(set,nuevo);
          if(fix) set(function(s){ return conDescuentoFijado(fix,s); });
          onSaved("fixed",nombre);
          swipe.close();
        });
        return;
      }
    } else if(kind==="oneoff"){
      const Y=Math.floor((f.once.ym-1)/12), M=f.once.ym-Y*12;
      const patch={name:nombre,amount:Math.round(amt*100)/100,month:M,year:Y,day:f.once.day,account:f.account};
      // Igual que `patchOneoffById`, en una sola escritura.
      set(function(s){
        let cambia=false;
        const oneoffs=(s.oneoffs||[]).map(function(o){ if(o.id!==row.id) return o; const n=Object.assign({},o,patch); if(goalSyncEqual(n,o)) return o; cambia=true; return n; });
        return cambia?Object.assign({},s,{oneoffs:oneoffs}):s;
      });
      onSaved("oneoff",nombre,tf("rp4_saved",{name:nombre}));
    } else {
      const cambio=function(s){
        const e=(s.fixed||[]).find(function(x){ return x.id===row.id; });
        if(!e||!vale(s)) return s;
        const p=Object.assign({},cambios), solo={};
        // Otra vez con lo guardado AHORA: otro móvil pudo marcarlo pagado con la hoja abierta.
        if(vuelve&&cerrado(s,e)) delete p.day;
        // Un 31 en un mes de 30 vuelve como 30, que es su día ese mes: con el 31 quedaba un «solo este mes» de más.
        else if(vuelve&&(sc==="mes"||otroMes)&&occursIn(e,abierta.m)) p.day=diaDelMes(p.day,abierta.y,abierta.m);
        // Ya en otro mes, lo de «solo ese mes» va al suyo y lo demás del recibo, desde hoy.
        if(otroMes) ["day","amount"].forEach(function(k){ if(k in p&&(sc==="mes"||k==="day"&&vuelve)){ solo[k]=p[k]; delete p[k]; } });
        let out=s;
        if(Object.keys(solo).length&&!cobrado(s,e)&&occursIn(e,abierta.m)) out=fixedEditarRecibo(out,row.id,solo,"mes",abierta.y,abierta.m,hastaDia);
        if(Object.keys(p).length) out=fixedEditarRecibo(out,row.id,p,otroMes?"desde":sc,y,m,today);
        // Un «Lo descuento» que entra, cambia o sale mueve también la cuota de esa deuda.
        return deudasTrasReparto(s,out);
      };
      if(Object.keys(cambios).length){
        const alTocar=hoyRef.current;
        descuentoPregunta(state,cambio).then(function(fix){
          /* Mientras se contestaba lo de la deuda pudo entrar el cobro o pasar el día: se mira al escribir. En su
             propio turno y sin `flushSync`: con prisa React se saltaba un cobro recién llegado sin pintar, y la
             hoja se cerraba como guardada sin guardar nada (nube, 23/12/2026). */
          setTimeout(function(){
            const r={entra:false,aviso:tf(sc==="mes"&&!otroMes?"rp4_saved_mes":"rp4_saved",{name:nombre}),nombre:nombre};
            if(hoyRef.current===alTocar) set(function(s){ r.entra=vale(s); return r.entra?conDescuentoFijado(fix,cambio(s)):s; });
            setEscrito(r);
          },0);
        });
        return;
      }
      onSaved("fixed",nombre,tf(sc==="mes"?"rp4_saved_mes":"rp4_saved",{name:nombre}));
    }
    swipe.close();
  };
  // Con el estado ya escrito se sabe si entró: si no, la hoja sigue abierta. Antes que lo de abajo, que mira `savedRef`.
  useLayoutEffect(function(){
    if(!escrito) return;
    if(!escrito.entra){ savedRef.current=false; return; }
    onSaved("fixed",escrito.nombre,escrito.aviso);
    swipe.close();
  },[escrito]);
  useLayoutEffect(function(){
    if(!caduca||savedRef.current) return;
    if(otroMes) setAbierta({y:y,m:m,marcado:false});
    setScope(null); setRepregunta(true);
  });
  const siguiente=function(e){
    if(!ok[paso]) return;
    /* El segundo toque de un doble toque en «Siguiente»/«Listo» cae ya en el resumen (`detail` 2):
       no guarda sin haberlo visto (revisión del QA). Un toque suelto siempre lleva `detail` 1. */
    if(paso===4){ if(e&&e.detail>1) return; guardar(); return; }
    ir(resumido?4:paso+1);
  };
  const ctaLabel=paso===4?(edit?t("rp4_guardar"):t("rp4_add")):(resumido?t("rp4_listo"):t("rp4_next"));
  const ctaOn=ok[paso]&&(paso<4||listo&&!sinAlcance);
  const titulos=esFlujo?[f.fk==="transfer"?"fl_t_name_tr":"fl_t_name","fl_t_amount","fl_t_when",f.fk==="transfer"?"fl_t_from":"fl_t_to",edit?"fl_t_edit":"rp4_t_sum"]
    :["rp4_t_name","rp4_t_amount","rp4_t_when","rp4_t_account",edit?"rp4_t_edit":"rp4_t_sum"];
  const bankLabel=function(b){ return b?entOf(b).label:"—"; };
  const freqTxt=function(fr){ const x=RP4_FREQS.find(function(q){ return q[0]===fr; }); return x?gbTxt(x[1]):""; };
  const lower=function(s){ return CURLANG==="en"?s:String(s).toLowerCase(); };
  const onceY=Math.floor((f.once.ym-1)/12), onceM=f.once.ym-onceY*12;
  const proximo=pr?(pr.sched.find(function(x){ return x.m>=m; })||pr.sched[0]):null;
  const amtTxt=amt>0?(f.variable?"≈ ":"")+eur(amt):"—";
  const cuandoTxt=f.mode==="once"?((f.once.day||"—")+" "+rp4MesTxt(onceM,onceY,y))
    :f.mode==="split"?(pr?pr.sched.map(function(x){ return (x.day||"—")+" "+monthShort(x.m-1); }).join(" · "):"—")
    :esFlujo&&f.when?gbTxt(f.when==="first"?"gb_when_first":"gb_when_last")+" · "+freqTxt(f.freq).toLowerCase()
    :(cleanDay(f.day)?f.day+" · "+freqTxt(f.freq).toLowerCase():"—");
  const subTxt=[f.category&&CAT[f.category]?catName(f.category):"",esFlujo&&f.fk==="transfer"?tf("fl_de_a",{from:bankLabel(f.account),to:bankLabel(f.to)}):bankLabel(f.account),
    f.mode==="once"?t("rp4_una_vez"):f.mode==="split"?"":freqTxt(f.freq).toLowerCase()].filter(Boolean).join(" · ");
  const panel=function(i,kids){
    return React.createElement("section",{key:i,className:"pr6-step rp4-step"+(paso===i?" on":""),"data-rp4-paso":i,
      "aria-hidden":paso===i?null:"true",inert:paso===i?undefined:""},
      React.createElement("h2",{className:"rp4-h",tabIndex:-1,ref:paso===i?titleRef:null,id:paso===i?"rp4-title":undefined}, t(titulos[i])),
      paso===i||otros?kids:null);
  };
  /* «Ya tienes «Gas» · 45 € el día 5 · Ver ese», en el nombre y otra vez en el resumen: tocando una
     sugerencia se salta al importe y el aviso del primer paso no llegaba a verse. */
  const dupEl=function(key){
    const d=cleanDay(dup&&dup.day);
    return React.createElement("div",{key:key,className:"pr6-fold"+(dup?" open":"")},
      React.createElement("div",Object.assign({className:"pr6-fold-in"},dup?null:{"aria-hidden":"true",inert:""}),
        dup&&React.createElement("button",{type:"button",className:"rp4-dup","data-rp4":"dup",onClick:function(){ onEditOther(dup.id); }},
          React.createElement("span",{className:"rp4-dup-t"}, tf("rp4_dup",{name:dup.name}),
            React.createElement("span",{className:"rp4-dim num"}," · "+(d?tf("rp4_dup_dia",{x:eur(Number(dup.amount)||0),d:d}):eur(Number(dup.amount)||0)))),
          React.createElement("span",{className:"rp4-dup-go"}, t("rp4_dup_ver")))));
  };
  // 1 · Nombre
  const sugs=RP4_SUG.filter(function(u){ const l=recNorm(t("rp4_s_"+u[0])); return !tecleado||!qn||l.indexOf(qn)>=0; });
  // Lo que entra o lo que mueves: el sentido se elige aquí, antes del nombre, porque cambia lo que se pregunta después.
  const flujoTipo=esFlujo&&React.createElement("div",{key:"fk",className:"rp4-modes",role:"radiogroup","data-rp4":"tipo"},
    [["income","gb_flow_income"],["transfer","gb_flow_move"]].map(function(k){
      const on=f.fk===k[0];
      return React.createElement("button",{type:"button",role:"radio","aria-checked":on?"true":"false",key:k[0],className:"rp4-mode"+(on?" on":""),"data-rp4-tipo":k[0],
        onClick:function(){ if(on) return; upd({fk:k[0],to:k[0]==="transfer"?(bancosDestino.find(function(b){ return b!==f.account; })||null):null}); toca("account"); }}, gbTxt(k[1]));
    }));
  const flujoSugs=esFlujo&&f.fk==="income"&&!edit&&React.createElement("div",{key:"fsg",className:"rp4-sugs"},
    ["fl_s_nomina","fl_s_pension"].map(function(k){
      const label=t(k), on=f.name===label;
      return React.createElement("button",{type:"button",key:k,className:"rp4-sug"+(on?" on":""),"aria-pressed":on?"true":"false","data-rp4-sug":k,onClick:function(){
        upd({name:label}); setTecleado(false); toca("name");
        clearTimeout(espera.current); espera.current=setTimeout(function(){ ir(1); },180);
      }}, label);
    }));
  const p0=panel(0,[
    flujoTipo,
    React.createElement("input",{key:"in",className:"pr6-search rp4-name","data-rp4":"name",value:f.name,placeholder:t(esFlujo?"fl_name_ph":"rp4_name_ph"),"aria-label":t("rp4_r_name"),
      onChange:function(e){ upd({name:e.target.value,category:""}); setTecleado(true); toca("name"); }}),
    flujoSugs,
    dupEl("dup"),
    !edit&&!qn&&visto.length>0&&React.createElement("div",{key:"vb",className:"rp4-visto","data-testid":"rp4-visto"},
      React.createElement("div",{className:"pr6-lbl"}, t("rp4_visto")),
      visto.map(function(d,i){
        return React.createElement("button",{type:"button",key:i,className:"pr6-cand","data-rp4-visto":i,onClick:function(){
          upd({name:d.name,category:d.cat,amount:rp4Raw(d.amount),day:d.day,account:banks.indexOf(d.bank)>=0?d.bank:f.account,mode:"rec",freq:d.freq||"mes",months:d.months||[],variable:false});
          toca("name","amount","when","account");
          ir(4);
        }},
          React.createElement("span",{className:"pr6-dt rp4-dt-s","aria-hidden":"true"},
            React.createElement("span",{className:"d serif num"}, d.day||"—"),
            React.createElement("span",{className:"m"}, d.freq==="año"?monthShort(d.months[0]-1):t("rp4_dia"))),
          React.createElement("span",{className:"pr6-cand-t"},
            React.createElement("span",{className:"pr6-cand-n"}, d.name),
            React.createElement("span",{className:"pr6-cand-s rp4-visto-bank"}, (d.freq?freqTxt(d.freq)+" · ":"")+(d.cat?catName(d.cat)+" · ":"")+bankLabel(d.bank))),
          React.createElement("span",{className:"pr6-cand-a num"}, eur(d.amount)));
      })),
    !esFlujo&&sugs.length>0&&React.createElement("div",{key:"sg",className:"rp4-sugs"},
      sugs.map(function(u){
        const label=t("rp4_s_"+u[0]), on=f.name===label;
        return React.createElement("button",{type:"button",key:u[0],className:"rp4-sug"+(on?" on":""),"aria-pressed":on?"true":"false","data-rp4-sug":u[0],onClick:function(){
          const p={name:label,category:u[1]};
          if(u[0]==="hacienda"){ p.mode="split"; p.plan=null; }
          upd(p); setTecleado(false); toca("name"); if(p.mode) toca("when");
          clearTimeout(espera.current); espera.current=setTimeout(function(){ ir(1); },180);
        }},
          React.createElement("span",{className:"rp4-sug-i","aria-hidden":"true"},
            React.createElement("svg",{width:20,height:20,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round"},
              React.createElement("path",{d:RP4_ICO[u[0]]}))), label);
      }))
  ]);
  // 2 · Importe. El primer número que tecleas sustituye al que había.
  const p1=panel(1,[
    React.createElement("div",{key:"a",className:"rp4-amt"},
      React.createElement("span",{className:"rp4-dim"}, f.name||"—"),
      React.createElement("div",{className:"serif num rp4-amt-v"+(amt>=1e5?" largo":""),"data-rp4":"amount"}, f.amount?eur(amt):eur(0)),
      !esFlujo&&React.createElement("button",{type:"button",className:"rp4-var"+(f.variable?" on":""),"aria-pressed":f.variable?"true":"false","data-rp4":"variable",
        onClick:function(){ upd({variable:!f.variable}); toca("amount"); }}, t("rp4_variable"))),
    React.createElement(NumPad,{key:"k",value:f.amount,onChange:function(fn){
      setF(function(o){
        const nuevo=fresh?fn(""):"";
        const v=fresh&&nuevo!==""?nuevo:fn(o.amount||"");
        return Object.assign({},o,{amount:v});
      });
      setFresh(false); toca("amount");
    }})
  ]);
  // 3 · Cuándo
  const dias=function(sel,pick){
    const out=[];
    for(let d=1;d<=31;d++) out.push(React.createElement("button",{type:"button",key:d,className:"rp4-day num"+(sel===d?" on":""),"aria-pressed":sel===d?"true":"false",
      "data-rp4-dia":d,onClick:function(){ pick(d); toca("when","dia"); }}, d));
    return React.createElement("div",{className:"rp4-days",ref:diasRef}, out);
  };
  const tarjeta=function(x,i,n,soloUna){
    const ultimo=i===n-1;
    const meses=[];
    if(soloUna){ for(let k=0;k<12;k++){ const ym=cur+k, Y=Math.floor((ym-1)/12), M=ym-Y*12;
      meses.push({k:ym,on:f.once.ym===ym,dis:ym===cur&&today>=rp4DiasMes(ym),label:rp4MesTxt(M,Y,y),go:function(){
        const d=f.once.day?Math.min(f.once.day,rp4DiasMes(ym)):null;
        upd({once:{ym:ym,day:d&&rp4OnceOk({ym:ym,day:d},cur,today)?d:null}}); toca("when"); }}); } }
    else for(let M=1;M<=12;M++){ const usado=plan.some(function(o,j){ return j!==i&&o.m===M; }); meses.push({k:M,on:x.m===M,dis:usado,label:monthShort(M-1),go:function(){ setPlan(function(pl){ pl[i].m=M; }); toca("when"); }}); }
    const max=soloUna?onceDias:31;
    const mover=function(dir){
      toca("when");
      // Este mes, desde mañana: un puntual de hoy sin cargo contaría como pagado (rev. t4, B2).
      if(soloUna) setF(function(o){ const mx=rp4DiasMes(o.once.ym), mn=o.once.ym===cur?today+1:1;
        if(mn>mx) return o;
        const dd=o.once.day==null?(dir>0?mn:mx):o.once.day+dir;
        return Object.assign({},o,{once:{ym:o.once.ym,day:dd<mn?mx:dd>mx?mn:dd}}); });
      else setPlan(function(pl){ const dd=(pl[i].day||0)+dir; pl[i].day=dd<1?31:dd>31?1:dd; });
    };
    const dia=soloUna?f.once.day:x.day;
    return React.createElement("div",{key:i,className:"rp4-pago","data-rp4-pago":i},
      !soloUna&&React.createElement("div",{className:"rp4-pago-h"},
        React.createElement("span",{className:"rp4-pago-n","aria-hidden":"true"}, i+1),
        // Un pago guardado sin día enseña «—»: no se le pone uno que nadie dijo.
        React.createElement("span",{className:"num rp4-pago-f"}, (x.day||"—")+" "+monthShort(x.m-1)),
        ultimo?React.createElement("span",{className:"num rp4-pago-a rp4-dim","data-rp4":"resto"}, pr.resto>0?eur(pr.resto):"—")
          :React.createElement("button",{type:"button",className:"num rp4-pago-a"+(padFor===i?" on":""),"aria-label":tf("rp4_importe_pago",{n:i+1}),"data-rp4-importe":i,
            onClick:function(){ setPadFor(padFor===i?null:i); }}, x.amt?eur(parseNumPadRaw(x.amt)):"—"),
        n>2&&React.createElement("button",{type:"button",className:"rp4-x","aria-label":t("rp4_quitar_pago"),onClick:function(){ setPadFor(null); setPlan(function(pl){ pl.splice(i,1); }); toca("when"); }},"×")),
      !soloUna&&!ultimo&&React.createElement("div",{className:"pr6-fold"+(padFor===i?" open":"")},
        React.createElement("div",Object.assign({className:"pr6-fold-in"},padFor===i?null:{"aria-hidden":"true",inert:""}),
          React.createElement(NumPad,{value:x.amt,onChange:function(fn){ setPlan(function(pl){ pl[i].amt=fn(pl[i].amt||""); }); toca("when"); }}))),
      React.createElement("div",{className:"rp4-meses"}, meses.map(function(o){
        return React.createElement("button",{type:"button",key:o.k,className:"rp4-mes"+(o.on?" on":""),"aria-pressed":o.on?"true":"false",disabled:!!o.dis,onClick:o.go}, o.label);
      })),
      React.createElement("div",{className:"rp4-dia-row"},
        React.createElement(RpPaso,{label:t("rp4_dia_menos"),dir:-1,onStep:mover}),
        React.createElement("span",{className:"num rp4-dia-v","data-rp4":"dia"}, tf("rp4_dia_n",{d:dia?Math.min(dia,max):"—"})),
        React.createElement(RpPaso,{label:t("rp4_dia_mas"),dir:1,onStep:mover})));
  };
  const modo=function(k,label,disabled){
    const on=f.mode===k;
    return React.createElement("button",{type:"button",role:"radio","aria-checked":on?"true":"false",key:k,disabled:disabled,className:"rp4-mode"+(on?" on":""),"data-rp4-modo":k,
      onClick:function(){ if(edit&&kind==="oneoff") return; setPadFor(null); upd({mode:on?"rec":k}); toca("when"); if(!on) mostrar(pagosRef,true); }}, label);
  };
  const p2=panel(2,[
    React.createElement("div",{key:"fr",className:"pr6-fold"+(f.mode==="rec"?" open":"")},
      React.createElement("div",Object.assign({className:"pr6-fold-in"},f.mode==="rec"?null:{"aria-hidden":"true",inert:""}),
        React.createElement("div",{className:"rp4-freqs",role:"radiogroup","aria-label":t("rp4_t_when")},
          RP4_FREQS.map(function(q){
            const on=f.freq===q[0];
            return React.createElement("button",{type:"button",role:"radio","aria-checked":on?"true":"false",key:q[0],className:"rp4-mode"+(on?" on":""),"data-rp4-freq":q[0],
              onClick:function(){ upd({freq:q[0],months:q[0]==="mes"?[]:(f.freq===q[0]?f.months:(q[0]==="año"?[]:chargeMonths({freq:q[0]})))}); toca("when"); if(q[0]!=="mes") mostrar(mesesRef); }}, gbTxt(q[1]));
          })))),
    React.createElement("div",{key:"md",className:"rp4-modes",role:"radiogroup"},
      modo("once",t("rp4_once"),edit&&kind==="fixed"),
      !esFlujo&&modo("split",t("rp4_split"),edit&&kind==="oneoff")),
    React.createElement("div",{key:"ms",className:"pr6-fold"+(f.mode==="rec"&&f.freq!=="mes"?" open":"")},
      React.createElement("div",Object.assign({className:"pr6-fold-in"},f.mode==="rec"&&f.freq!=="mes"?null:{"aria-hidden":"true",inert:""}),
        React.createElement("div",{className:"pr6-lbl"}, gbTxt("gb_months_q")),
        React.createElement("div",{ref:mesesRef,className:"rp4-msel"},React.createElement(MonthPicker,{selected:f.months,onToggle:function(mm){
          setF(function(o){ const n=o.months.slice(), k=n.indexOf(mm); if(k>=0) n.splice(k,1); else n.push(mm); return Object.assign({},o,{months:n}); });
          toca("when");
          // Elegidos los meses falta el día, y quedaba debajo del botón: «ya no te muestra más
          // opciones» (beta 4.26.200). Se trae a la vista con un desplazamiento suave.
          mostrar(diasRef);
        }})),
        f.freq!=="mes"&&amt>0&&React.createElement("div",{className:"hint"}, fixedAddPreview(borrador())))),
    React.createElement("div",{key:"dd",className:"pr6-fold"+(diasListos?" open":"")},
      React.createElement("div",Object.assign({className:"pr6-fold-in"},diasListos?null:{"aria-hidden":"true",inert:""}),
        dias(esFlujo&&f.when?null:cleanDay(f.day),function(d){ upd({day:d,when:""}); }),
        // Una nómina que cae el último día hábil cambia de día cada mes: la regla de siempre de las entradas.
        esFlujo&&React.createElement("div",{className:"rp4-modes",role:"radiogroup","data-rp4":"regla"},
          [["first","gb_when_first"],["last","gb_when_last"]].map(function(w){
            const on=f.when===w[0];
            return React.createElement("button",{type:"button",role:"radio","aria-checked":on?"true":"false",key:w[0],className:"rp4-mode"+(on?" on":""),"data-rp4-regla":w[0],
              onClick:function(){ upd({when:on?"":w[0]}); toca("when"); }}, gbTxt(w[1]));
          })))),
    React.createElement("div",{key:"pl",className:"pr6-fold"+(f.mode!=="rec"?" open":"")},
      React.createElement("div",Object.assign({className:"pr6-fold-in rp4-pagos",ref:pagosRef},f.mode!=="rec"?null:{"aria-hidden":"true",inert:""}),
        f.mode==="once"&&tarjeta({},0,1,true),
        f.mode==="split"&&plan.map(function(x,i){ return tarjeta(x,i,plan.length,false); }),
        f.mode==="split"&&plan.length<12&&React.createElement("button",{type:"button",className:"pr6-more","data-rp4":"otro-pago",onClick:function(){
          toca("when");
          setPlan(function(pl){
            const ult=pl[pl.length-1], resto=rp4Plan(pl,parseNumPadRaw(f.amount)).resto;
            const libre=function(M){ return !pl.some(function(o){ return o.m===M; }); };
            let M=ult.m; for(let k=0;k<12&&!libre(M);k++) M=M%12+1;
            ult.amt=resto>0?rp4Raw(Math.round(resto/2*100)/100):"";
            pl.push({m:M,day:ult.day,amt:""});
          });
        }}, "+ "+t("rp4_otro_pago"))))
  ]);
  // 4 · Cuenta. Elegirla lleva al resumen. Un traspaso elige dos: de cuál sale y a cuál va (la segunda lleva al resumen).
  const bancoCand=function(b,on,attr,go){
    const bal=totals.bankBal&&Object.prototype.hasOwnProperty.call(totals.bankBal,b)?Number(totals.bankBal[b]):NaN;
    return React.createElement("button",Object.assign({type:"button",key:b,className:"pr6-cand"+(on?" on":""),"aria-pressed":on?"true":"false",onClick:go},attr),
      React.createElement(Mono,{ent:b,size:38}),
      React.createElement("span",{className:"pr6-cand-t"}, React.createElement("span",{className:"pr6-cand-n"}, entOf(b).label)),
      isFinite(bal)&&React.createElement("span",{className:"pr6-cand-a num"}, eur(bal)),
      React.createElement("span",{className:"pr6-ring"+(on?" on":""),"aria-hidden":"true"},"✓"));
  };
  const alResumen=function(){ clearTimeout(espera.current); espera.current=setTimeout(function(){ ir(4); },240); };
  const traspaso=esFlujo&&f.fk==="transfer";
  const p3=panel(3,[
    React.createElement("div",{key:"b",className:"pr6-cands"},
      banks.map(function(b){
        return bancoCand(b,f.account===b,{"data-rp4-banco":b},function(){
          upd(traspaso&&f.to===b?{account:b,to:null}:{account:b}); toca("account");
          if(!traspaso||f.to&&f.to!==b) alResumen();
        });
      })),
    traspaso&&React.createElement("div",{key:"dl",className:"pr6-lbl"}, t("fl_t_dest")),
    traspaso&&React.createElement("div",{key:"d",className:"pr6-cands","data-rp4":"destino"},
      bancosDestino.filter(function(b){ return b!==f.account; }).map(function(b){
        return bancoCand(b,f.to===b,{"data-rp4-destino":b},function(){ upd({to:b}); toca("account"); if(f.account) alResumen(); });
      }))
  ]);
  // 5 · Resumen
  const filas=[["rp4_r_name",f.name||"—",0],["rp4_r_amount",f.mode==="split"&&amt>0?tf("rp4_en_pagos",{x:eur(amt),n:plan.length}):amtTxt,1],
    [f.mode==="split"?"rp4_r_pays":f.mode==="once"?"rp4_r_date":"rp4_r_day",cuandoTxt,2],[traspaso?"fl_r_from":esFlujo?"fl_r_to":"rp4_r_account",bankLabel(f.account),3]]
    .concat(traspaso?[["fl_r_dest",bankLabel(f.to),3]]:[]);
  const pausa=edit&&kind==="fixed"&&vivo?pr6PausaTxt({kind:"fixed",item:vivo},cur):"";
  const baja=edit?pr6Baja(f.name):null;
  const mesNombre=lower(monthLong(abierta.m-1));
  // Más opciones › ¿Lo pagas con alguien? (SPEC §7): rejilla de personas, una fila por cada una
  // con su importe (vacío = a partes iguales) y tu parte, que es lo que queda.
  // La primera persona de un compartido de antes se lleva lo que no es tuyo: tu parte no cambia.
  const primeraDeViejo=function(o){ return viejo&&!o.reparto.length&&Number(it.bankAmount)>Number(it.amount)?rp4Raw(Math.round((it.bankAmount-it.amount)*100)/100):""; };
  const padFresco=useRef(null);
  const enReparto=function(id){ return f.reparto.some(function(x){ return x.id===id; }); };
  const ponQuita=function(q){
    setPadFor(null); toca("reparto");
    setF(function(o){ return Object.assign({},o,{reparto:o.reparto.some(function(x){ return x.id===q.id; })
      ?o.reparto.filter(function(x){ return x.id!==q.id; })
      :o.reparto.concat([{id:q.id,n:q.n,via:q.via,debtId:q.via==="debt"?q.debtId:null,amt:primeraDeViejo(o)}])}); });
  };
  const guardada=function(id){ return personasDe(state).some(function(p){ return p.id===id; }); };
  /* Más opciones › Prueba gratis y Permanencia (SPEC §7, decisión del dueño del 10/11/2026): una
     línea plegada con lo que hay («No» o la fecha) que se despliega en dos chips y un − / + que
     acelera al mantener pulsado, como el prototipo. La prueba se cuenta en días (el día en que
     empieza a cobrar) y la permanencia en meses; ninguna puede quedar antes de hoy. */
  const dos=function(n){ return String(n).padStart(2,"0"); };
  const hoyYmd=y+"-"+dos(m)+"-"+dos(today);
  const ymdMas=function(ymd,n){ const k=/^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd); return new Date(Date.UTC(+k[1],+k[2]-1,+k[3]+n)).toISOString().slice(0,10); };
  const diaMes=function(ymd){ const k=/^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd||""); return k?(+k[3])+" "+pr6Mes(+k[1]*12+(+k[2])):""; };
  const pruebaPaso=function(dir){
    toca("prueba");
    setF(function(o){ const n=ymdMas(o.prueba||ymdMas(hoyYmd,7-dir),dir); return Object.assign({},o,{prueba:n<hoyYmd?hoyYmd:n}); });
  };
  const permPaso=function(dir){
    toca("perm");
    setF(function(o){ return Object.assign({},o,{perm:Math.max(cur,(o.perm||cur+12-dir)+dir)}); });
  };
  const chip7=function(k,label,on,go){ return React.createElement("button",{type:"button",key:k,className:"rp7-chip"+(on?" on":""),"aria-pressed":on?"true":"false","data-rp7-chip":k,onClick:go},label); };
  const extraFila=function(key,label,val,on,cuerpo){
    const open=extra===key;
    return React.createElement("div",{key:key,className:"rp7-x","data-rp7":key},
      // Lo desplegado quedaba bajo «Guardar» y había que subir la hoja a mano (auditoría 226, P1-1).
      React.createElement("button",{type:"button",ref:extraBtnRefs[key],className:"rp7-row","aria-expanded":open?"true":"false",onClick:function(){ setExtra(open?null:key); if(open) ocultar(extraRefs[key]); else mostrar(extraRefs[key],extraBtnRefs[key]); }},
        React.createElement("span",{className:"rp7-k"}, label),
        React.createElement("span",{className:"rp7-v num"+(on?"":" rp4-dim"),"data-rp7-valor":key}, val),
        pr6Chev()),
      React.createElement("div",{className:"pr6-fold"+(open?" open":"")},
        React.createElement("div",Object.assign({className:"pr6-fold-in rp7-in",ref:extraRefs[key]},open?null:{"aria-hidden":"true",inert:""}), cuerpo)));
  };
  const extrasUI=[
    extraFila("prueba",t("rp7_prueba"),f.prueba?tf("rp7_hasta_dia",{x:diaMes(f.prueba)}):t("rp7_no"),!!f.prueba,[
      React.createElement("div",{key:"c",className:"rp7-chips"},
        chip7("sin",t("rp7_sin_prueba"),!f.prueba,function(){ toca("prueba"); upd({prueba:null}); }),
        chip7("mes",t("rp7_un_mes"),false,function(){ toca("prueba"); upd({prueba:ymdMas(hoyYmd,30)}); })),
      React.createElement("div",{key:"p",className:"rp4-dia-row"},
        React.createElement(RpPaso,{label:t("rp4_dia_menos"),dir:-1,onStep:pruebaPaso}),
        React.createElement("span",{className:"num rp4-dia-v rp7-fecha","data-rp7-fecha":"prueba"}, f.prueba?tf("rp7_empieza",{x:diaMes(f.prueba)}):"—"),
        React.createElement(RpPaso,{label:t("rp4_dia_mas"),dir:1,onStep:pruebaPaso}))]),
    extraFila("perm",t("rp7_perm"),f.perm?tf("rp7_hasta",{x:pr6MesAno(f.perm)}):t("rp7_no"),!!f.perm,[
      React.createElement("div",{key:"c",className:"rp7-chips"},
        chip7("sin",t("rp7_sin_perm"),!f.perm,function(){ toca("perm"); upd({perm:null}); }),
        chip7("ano",t("rp7_un_ano"),false,function(){ toca("perm"); upd({perm:cur+12}); })),
      React.createElement("div",{key:"p",className:"rp4-dia-row"},
        React.createElement(RpPaso,{label:t("rp7_mes_menos"),dir:-1,onStep:permPaso}),
        React.createElement("span",{className:"num rp4-dia-v rp7-fecha","data-rp7-fecha":"perm"}, f.perm?tf("rp7_hasta",{x:pr6MesAno(f.perm)}):"—"),
        React.createElement(RpPaso,{label:t("rp7_mes_mas"),dir:1,onStep:permPaso}))])];
  const repUI=kind==="fixed"&&f.mode!=="once"&&React.createElement("div",{key:"mas",className:"rp5-mas"},
    React.createElement("button",{type:"button",ref:masBtnRef,className:"pr6-more","aria-expanded":mas?"true":"false","data-act":"mas-opciones",onClick:function(){ setMas(function(o){ return !o; }); if(mas) ocultar(masRef); else mostrar(masRef,masBtnRef,masHastaRef); }},
      t("rp5_mas"), pr6Chev()),
    React.createElement("div",{className:"pr6-fold"+(mas?" open":"")},
      React.createElement("div",Object.assign({className:"pr6-fold-in rp5-in",ref:masRef},mas?null:{"aria-hidden":"true",inert:""}),
        React.createElement("div",{className:"pr6-lbl"}, t("rp5_con_alguien")),
        !admite?React.createElement("div",{className:"hint",ref:masHastaRef}, t("rp5_no_admite"))
          :React.createElement("div",{className:"rp5-grid","data-testid":"rp5-grid",ref:masHastaRef},
            conocidas.map(function(q){
              const on=enReparto(q.id);
              return React.createElement("button",{type:"button",key:q.id,className:"rp5-ava"+(on?" on":""),"aria-pressed":on?"true":"false","data-persona":q.id,
                disabled:q.via==="debt"&&!mensual&&!on,onClick:function(){ ponQuita(q); }},
                React.createElement("span",{className:"pe-ava","aria-hidden":"true"}, pr6Inicial(q.n)),
                React.createElement("span",{className:"rp5-ava-n"}, q.n));
            }),
            React.createElement("button",{type:"button",className:"rp5-ava","data-act":"persona-otra",onClick:function(){ setPersona({draft:true}); }},
              React.createElement("span",{className:"pe-ava","aria-hidden":"true"},"+"),
              React.createElement("span",{className:"rp5-ava-n"}, t("rp5_otra")))),
        f.reparto.map(function(x,i){
          const q=deQuien(x), r=rr&&rr.partes[i], k="r"+x.id, tecleo=parseNumPadRaw(x.amt)>0;
          return React.createElement("div",{key:x.id,className:"rp5-row","data-rp5-persona":x.id},
            React.createElement("div",{className:"rp5-row-h"},
              React.createElement("button",{type:"button",className:"rp5-nm",onClick:function(){ if(guardada(x.id)) setPersona({pid:x.id}); }},
                React.createElement("span",{className:"rp5-nm-n"}, q.n),
                React.createElement("span",{className:"rp4-dim"}, peViaTxt(state,q))),
              React.createElement("button",{type:"button",className:"num rp4-pago-a"+(padFor===k?" on":"")+(tecleo?"":" rp5-auto"),"data-rp5-importe":x.id,"aria-label":tf("rp5_importe_de",{name:q.n}),
                onClick:function(){ padFresco.current=padFor===k?null:k; setPadFor(padFor===k?null:k); }}, tecleo?eur(parseNumPadRaw(x.amt)):r&&r.amt>0?eur(r.amt):"—"),
              React.createElement("button",{type:"button",className:"rp4-x","aria-label":tf("rp5_quitar",{name:q.n}),onClick:function(){ ponQuita(q); }},"×")),
            React.createElement("div",{className:"pr6-fold"+(padFor===k?" open":"")},
              React.createElement("div",Object.assign({className:"pr6-fold-in"},padFor===k?null:{"aria-hidden":"true",inert:""}),
                React.createElement(NumPad,{value:x.amt,onChange:function(fn){
                  toca("reparto");
                  // Como en el importe: el primer número al abrir el teclado sustituye la parte que había.
                  const fresco=padFresco.current===k; padFresco.current=null;
                  setF(function(o){ return Object.assign({},o,{reparto:o.reparto.map(function(z){
                    if(z.id!==x.id) return z;
                    const nuevo=fresco?fn(""):"";
                    return Object.assign({},z,{amt:fresco&&nuevo!==""?nuevo:fn(z.amt||"")}); })}); });
                }}))));
        }),
        roto.length>0&&React.createElement("div",{className:"hint","data-testid":"rp5-rehacer"}, t("rp5_rehacer")),
        rr&&!rr.ok&&rr.mia<=0&&React.createElement("div",{className:"hint","data-testid":"rp5-supera"}, t("rp5_supera")),
        admite&&!mensual&&conocidas.some(function(q){ return q.via==="debt"; })&&React.createElement("div",{className:"hint","data-testid":"rp5-solo-mensual"}, t("rp5_descuento_mensual")),
        (rr||viejo)&&React.createElement("div",{className:"pr6-ll-row rp5-mine","data-testid":"rp5-tu-parte"},
          React.createElement("span",null, t("rp5_tu_parte")),
          React.createElement("span",{className:"num"+(rr&&!rr.ok?" rp5-mal":"")}, rr?(rr.ok?eur(rr.mia):"—"):eur(it.amount))),
        extrasUI)));
  const p4=panel(4,[
    React.createElement("div",{key:"h",className:"pr6-ficha-h rp4-sum-h"},
      React.createElement("span",{className:"pr6-dt","aria-hidden":"true"},
        React.createElement("span",{className:"d serif num"}, f.mode==="once"?(f.once.day||"—"):proximo?(proximo.day||"—"):(cleanDay(f.day)||"—")),
        React.createElement("span",{className:"m"}, f.mode==="once"?monthShort(onceM-1):proximo?monthShort(proximo.m-1):t("rp4_dia"))),
      React.createElement("span",{className:"pr6-ficha-t"},
        React.createElement("span",{className:"pr6-ficha-n"}, f.name||"—"),
        React.createElement("span",{className:"pr6-ficha-s"}, subTxt)),
      // Compartido: arriba tu parte, como en la lista. El cargo del banco sigue en la fila «Importe», que
      // es lo que se teclea; con los dos a 20,99 la cabecera contradecía al «Tu parte» de debajo (feedback 2026-11-28).
      React.createElement("span",{className:"serif num pr6-ficha-a","data-rp4":"sum-amt"}, rr&&rr.ok&&rr.mia>0?(f.variable?"≈ ":"")+eur(rr.mia):amtTxt)),
    dupEl("dup"),
    React.createElement("div",{key:"r",className:"rp4-rows"},
      filas.map(function(r){
        // Un compartido de antes no dice de quién es el resto: su importe espera a que lo digas.
        const bloqueado=r[2]===1&&viejo&&!f.reparto.length;
        return React.createElement("button",{type:"button",key:r[0],className:"rp4-row","data-rp4-fila":r[2],disabled:bloqueado,onClick:function(){ ir(r[2]); }},
          React.createElement("span",{className:"rp4-row-k"}, t(r[0])),
          React.createElement("span",{className:"rp4-row-v num"}, r[1]),
          !bloqueado&&pr6Chev());
      })),
    repUI,
    repregunta&&importa&&cerrado(state,vivo)&&React.createElement("div",{key:"scp",className:"hint",role:"status","data-testid":"rp4-scope-pagado"},
      tf("rp4_mes_pagado",{m:pr6Cap(monthLong(abierta.m-1))})),
    (conScope||repregunta&&importa)&&React.createElement("div",{key:"sc",className:"rp4-scope",role:"radiogroup","aria-label":t("rp4_scope"),"data-testid":"rp4-scope"},
      [["mes",tf("rp4_solo_mes",{m:mesNombre})],["desde",t("pr6_desde_ahora")]].map(function(o){
        const on=scope===o[0];
        return React.createElement("button",{type:"button",role:"radio","aria-checked":on?"true":"false",key:o[0],className:"rp4-mode"+(on?" on":""),"data-rp4-scope":o[0],disabled:o[0]==="mes"&&!conScope,
          onClick:function(){ setAbierta({y:abierta.y,m:abierta.m,marcado:fixedMarcadoAMano(vivo,abierta.y,abierta.m)!=null}); setScope(o[0]); }}, o[1]);
      })),
    conScope&&scope==="mes"&&!otroMes&&amt>0&&React.createElement("div",{key:"scx",className:"hint","data-testid":"rp4-scope-mes"}, tf("rp4_mes_cobra",{x:eur(amt)})),
    pausa&&React.createElement("button",{type:"button",key:"pa",className:"pr6-btn pr6-btn-wide","data-act":"bill-resume",
      onClick:function(){ set(function(s){ return fixedPausa(s,row.id,0,0); }); }}, pr6Cap(pausa)+" · "+t("pr6_reanudar")),
    edit&&gone&&baja&&React.createElement("a",{key:"bj",className:"pr6-baja",href:baja.url,target:"_blank",rel:"noopener noreferrer"}, tf("rp4_baja_antes",{name:baja.name})),
    edit&&React.createElement("button",{type:"button",key:"x",className:"pr6-btn pr6-btn-wide"+(gone?" pr6-seguro":""),"data-act":"bill-remove",
      onClick:function(){ if(!gone){ setGone(true); return; } onRemove(row); }}, gone?t("pr6_seguro_borrar"):t("pr6_ya_no"))
  ]);
  // La ficha de persona va fuera de la hoja: sus gestos y toques no pueden subir hasta esta.
  return React.createElement(React.Fragment,null,React.createElement("div",{ref:sideRef,className:"v4-sheet-back mc-edge-back",onClick:swipe.close},
    React.createElement("div",Object.assign({ref:sheetRef,className:"v4-sheet pr6-ficha rp4","data-sheet":"recibo-pasos","data-paso":paso,"data-modo":edit?"edit":"add",
      role:"dialog","aria-modal":"true","aria-labelledby":"rp4-title",
      onClick:function(e){
        e.stopPropagation();
        // «¿Seguro? Borrar» se cancela tocando en cualquier otro sitio (SPEC §7, §10).
        if(gone&&!(e.target.closest&&e.target.closest('[data-act="bill-remove"],.pr6-baja'))) setGone(false);
      }},swipe.sheetTouch),
      React.createElement("div",{className:"v4-sheet-handle"}),
      React.createElement("div",{className:"rp4-top"},
        React.createElement("button",{type:"button",className:"pr6-back","data-act":"back","aria-label":paso===(edit?4:0)?t("rp4_cerrar"):t("v4_back"),onClick:side.close},"‹"),
        !edit&&React.createElement("div",{className:"rp4-prog","aria-hidden":"true"},
          [0,1,2,3].map(function(i){ return React.createElement("i",{key:i,className:paso>=i?"on":""}); }))),
      React.createElement("div",{ref:bodyRef,className:"rp4-body"},
        React.createElement("div",{ref:trackRef,className:"pr6-track rp4-track",style:{transform:"translateX("+(-paso*100)+"%)"}}, p0,p1,p2,p3,p4)),
      React.createElement("div",{className:"rp4-foot"},
        React.createElement("button",{type:"button",className:"pr6-cta rp4-cta"+(ctaOn?"":" is-wait"),"data-act":paso===4?"confirm":"next","data-rp4-cta":"1",
          "aria-disabled":ctaOn?"false":"true",tabIndex:ctaOn?0:-1,onClick:function(e){ if(!ctaOn) return; siguiente(e); }}, ctaLabel)))),
    persona&&React.createElement(PersonaSheet,{key:persona.pid||"nueva",pid:persona.pid,draft:!!persona.draft,mensual:mensual,sinBorrar:true,state:state,set:set,totals:totals,
      onClose:function(){ setPersona(null); },
      onCreate:function(q){
        setNuevas(function(o){ return o.concat([q]); });
        toca("reparto");
        setF(function(o){ return Object.assign({},o,{reparto:o.reparto.concat([{id:q.id,n:q.n,via:q.via,debtId:q.via==="debt"?q.debtId:null,amt:primeraDeViejo(o)}])}); });
      }}));
}
