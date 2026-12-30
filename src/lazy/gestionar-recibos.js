/* «TUS RECIBOS» (peso, 30/12/2026): la pantalla de gestionar recibos con su ficha y su alta de antes. Fuera del index porque solo
   se ve al abrirla. La puerta es `PuertaGestionar` (14), y lo que comparte con el resto (deshacer, filas, duplicados) sigue en 14. */
function BillsManagePush({open, onClose, state, set, totals, simple, editId, addNow, onGoDebts, ensayo}){
  // En el ensayo en seco (`mcEnsayar`) se pinta igual, pero no toca <html>, el foco ni el Atrás.
  const vivo=!!open&&!ensayo;
  const [q,setQ]=React.useState("");
  // Tus recibos (SPEC §3): cifras al año, banco elegido en los chips, secciones desplegadas y el aviso que se va.
  const [anual,setAnual]=React.useState(false);
  const [banco,setBanco]=React.useState(null);
  /* La cifra grande se funde al CAMBIAR (⇆, un banco), no al entrar: ya entra la pantalla entera. Con
     `v4fade` también al montar, en su móvil se quedó a opacidad 0 y la tarjeta salió con el hueco de la
     cifra y solo «recibos … + cuotas …» debajo (captura del 13/11): esa animación es lo único que puede
     apagarla dejando su sitio, y si no arranca o no acaba su primer fotograma es 0. Y si una vez cambiada
     se queda a medias, a los 600 ms se da por acabada: la cifra se ve sí o sí. */
  const heroClave=(anual?"a":"m")+"|"+(banco||""), heroVista=useRef({k:heroClave,swap:false}), heroAmtRef=useRef(null);
  if(heroVista.current.k!==heroClave) heroVista.current={k:heroClave,swap:true};
  useEffect(function(){
    const el=heroAmtRef.current;
    if(!heroVista.current.swap||!el||!el.getAnimations) return undefined;
    const tm=setTimeout(function(){ el.getAnimations().forEach(function(a){ if(a.playState!=="finished"){ try{ a.finish(); }catch(e){} } }); },600);
    return function(){ clearTimeout(tm); };
  },[heroClave]);
  const [abiertos,setAbiertos]=React.useState({});
  const [solapeSale,setSolapeSale]=React.useState(null);
  const [detail,setDetail]=React.useState(null);
  const [reviewBill,setReviewBill]=React.useState(null);
  const [addStep,setAddStep]=React.useState(null);
  // Hoja por pasos (tanda 4): {mode:"add"|"edit", row?, once?, n}. Recibos y puntuales; los
  // ingresos y el modo sencillo siguen con el alta y la ficha de antes.
  const [pasos,setPasos]=React.useState(null);
  useEffect(function(){ if(vivo) reciboPasosCarga(); },[vivo]);
  // Ficha de persona (tanda 5): {pid} para una que ya está en recibos, {} para una nueva.
  const [persona,setPersona]=React.useState(null);
  const [addForm,setAddForm]=React.useState({name:"",amount:"",freq:"mes",months:[],day:"",when:"",account:"sabadell",kind:"fixed"});
  const [undoBill,setUndoBill]=React.useState(null);
  const undoTimer=React.useRef(null);
  const [savedBill,setSavedBill]=React.useState(null);
  const fixedUndo=useBillUndo(state,set,open,function(token){
    editOnly.current=false; setDetail(null); setPasos(null);
    if(undoTimer.current) clearTimeout(undoTimer.current);
    const snap={kind:"fixed",token:token}; setUndoBill(snap);
    undoTimer.current=setTimeout(function(){ setUndoBill(function(current){ return current===snap?null:current; }); undoTimer.current=null; },5000);
  },function(key,finish){
    if(finish){ editOnly.current=false; setDetail(null); setPasos(null); }
    setSavedBill({msg:t(key||"gb_undo_changed")});
  });
  const rootRef=React.useRef(null);
  const titleRef=React.useRef(null);
  const prevFocus=React.useRef(null);
  const popRef=React.useRef(null);
  const detailRef=React.useRef(null);
  const addStepRef=React.useRef(null);
  const openerRef=React.useRef(null);
  const hadSheetRef=React.useRef(false);
  const pageSwipe=useEdgePageClose(vivo,onClose,!detail&&!addStep&&!pasos&&!persona,rootRef,{plainScroll:true});
  const cm=totals.curMonth, cy=totals.curYear;
  // Ola nativa (INC-2709-03, 19/10): Android solo la pinta en el scroller RAÍZ, y Chromium
  // promociona un `fixed` a pantalla completa como raíz implícita SOLO si es el único candidato
  // (RootScrollerController: «only promote if we have a unique match»). Con Gestionar abierto
  // seguían desplazables debajo el host de Plan (y Ajustes si se entró desde ahí): dos o tres
  // candidatos → ninguno raíz → sin ola. Lo de debajo deja de desplazar mientras esto está
  // abierto; `overflow:hidden` conserva su scrollTop para la vuelta.
  /* La barra de abajo se queda a la vista, como en el prototipo (N8, decisión del dueño 10/11/2026).
     Vive dentro de `.app-shell`, que con temporada es su propio contexto de apilamiento (z 1): por
     mucho z-index que lleve no puede pasar por encima de esto, que cuelga de <body>. App la saca a
     <body> mientras dura `mc-bills-open`; sigue sin transform ni desenfoque, así que no corta la ola.
     Tocar una pestaña la cierra: sin eso se quedaba encima de la pestaña nueva. */
  const closeTabRef=React.useRef(null);
  React.useEffect(function(){
    if(!vivo) return undefined;
    var h=document.documentElement;
    h.classList.add("bills-open");
    try{ window.dispatchEvent(new CustomEvent("mc-bills-open",{detail:true})); }catch(e){}
    // En captura, antes que el cambio de pestaña: la activa (Plan) cierra deslizando, otra de golpe.
    var onTab=function(ev){
      var b=ev.target&&ev.target.closest&&ev.target.closest(".botnav-tab");
      if(b&&closeTabRef.current) closeTabRef.current(b.classList.contains("active"));
    };
    document.addEventListener("click", onTab, true);
    return function(){
      h.classList.remove("bills-open");
      document.removeEventListener("click", onTab, true);
      try{ window.dispatchEvent(new CustomEvent("mc-bills-open",{detail:false})); }catch(e){}
    };
  },[vivo]);
  React.useEffect(function(){
    if(!open){
      editOnly.current=false;
      setQ(""); setAnual(false); setBanco(null); setAbiertos({}); setSolapeSale(null); setDetail(null); setAddStep(null); setPasos(null); setPersona(null);
      if(undoTimer.current){ clearTimeout(undoTimer.current); undoTimer.current=null; }
      setUndoBill(null);
      setSavedBill(null);
    }
  },[open]);
  React.useEffect(function(){
    return function(){ if(undoTimer.current) clearTimeout(undoTimer.current); };
  },[]);
  React.useEffect(function(){
    if(!savedBill) return undefined;
    const id=setTimeout(function(){ setSavedBill(null); },4500);
    return function(){ clearTimeout(id); };
  },[savedBill]);
  const pop=React.useCallback(function(){
    if(detail){ setDetail(null); return; }
    if(addStep){ setAddStep(null); return; }
    if(pasos){ closePasos(); return; }   // como cerrar la hoja: si aún carga, desde Recibos vuelve a Recibos
    pageSwipe.close();
  },[detail, addStep, pasos]);
  popRef.current=pop; detailRef.current=detail; addStepRef.current=addStep||pasos||persona;
  // Con la misma pestaña (Plan) se cierra deslizando, como el ‹; con otra, de golpe: la pestaña nueva ya entra.
  closeTabRef.current=function(anim){ editOnly.current=false; if(anim) pageSwipe.close(); else onClose(); };
  /* «Editar» desde la ficha de Recibos (v6): entra directo en la edición de ESE recibo y, al
     cerrarla, vuelve a Recibos en vez de dejarte en Todos, que nadie había pedido abrir. */
  const editOnly=React.useRef(false);
  const onCloseRef=React.useRef(onClose); onCloseRef.current=onClose;
  React.useEffect(function(){
    if(!open||editId==null) return;
    // También lo que entra y lo que mueves: «Editar» de su ficha en Recibos llega aquí igual.
    const r=billsGroupRows(state,"serv",cm,cy).concat(billsGroupRows(state,"prox",cm,cy),billsGroupRows(state,"in",cm,cy))
      .find(function(x){ return String(x.id)===String(editId); });
    if(r){ editOnly.current=true; abrirFila(r); }
  },[open,editId]);
  /* «Empezar» del primer uso sin cargos en el banco (SPEC §9): directo al alta por pasos y, al
     cerrarla, de vuelta a Recibos, igual que «Editar» desde la ficha. */
  React.useEffect(function(){
    if(!open||!addNow||simple) return;
    editOnly.current=true;
    setPasos({mode:"add",once:false,n:addNow});
  },[open,addNow]);
  const closeDetail=React.useCallback(function(){
    setDetail(null);setReviewBill(null);
    if(editOnly.current){ editOnly.current=false; onCloseRef.current(); }
  },[]);
  const closeAdd=React.useCallback(function(){ setAddStep(null); },[]);
  const closePasos=React.useCallback(function(){
    setPasos(null);
    if(editOnly.current){ editOnly.current=false; onCloseRef.current(); }
  },[]);
  /* Un recibo o un puntual se edita en la hoja por pasos; con un conflicto de sincronización
     pendiente, la ficha de antes, que es la que sabe revisarlo. */
  const abrirFila=function(r){
    if(!simple&&(r.kind==="fixed"&&!planSyncConflict(state,"fixed",r.id)||r.kind==="oneoff"||r.kind==="flow")){ setPasos({mode:"edit",row:r,n:Date.now()}); return; }
    setDetail(r);
  };
  useBackClose(vivo, pop);
  // Dialog a11y: foco inicial/restore SOLO al abrir/cerrar el hub (deps=[open]).
  // Si remonta al cambiar detail/addStep, el cleanup restaura foco y el rAF roba el h1
  // detrás de la ficha (Claude BAJA + Codex 2100Z).
  React.useEffect(function(){
    if(!vivo) return undefined;
    prevFocus.current=document.activeElement;
    var id=requestAnimationFrame(function(){ if(titleRef.current) titleRef.current.focus(); });
    var onKey=function(e){
      if(document.documentElement.classList.contains("ask-open")) return;
      if(detailRef.current||addStepRef.current){
        // Hojas hijas (portal) atrapan Tab/Escape en capture; aquí no robamos foco.
        return;
      }
      if(e.key==="Escape"){ e.preventDefault(); popRef.current&&popRef.current(); return; }
      if(e.key!=="Tab"||!rootRef.current) return;
      mcTabTrap(e,rootRef.current);
    };
    document.addEventListener("keydown", onKey);
    return function(){
      cancelAnimationFrame(id);
      document.removeEventListener("keydown", onKey);
      var el=prevFocus.current;
      /* Sin desplazar (vídeo del dueño, 11/11): «Todos» vive en Plan, y si al cerrar con un
         desliz rápido el dedo ya iba hacia otra pestaña, el foco a pelo hacía que el navegador
         desplazara `.viewport` de lado para enseñarlo y asomaba Cartera a medio carrusel. */
      if(el&&typeof el.focus==="function") try{ el.focus({preventScroll:true}); }catch(err){}
    };
  },[vivo]);
  // Al cerrar ficha/alta: devolver foco al control que las abrió (Codex 2100Z).
  React.useEffect(function(){
    var sheet=!!(detail||addStep||pasos);
    if(hadSheetRef.current&&!sheet&&open){
      var el=openerRef.current;
      var id=requestAnimationFrame(function(){
        if(el&&typeof el.focus==="function"&&(!rootRef.current||rootRef.current.contains(el))){
          // Sin desplazar: con las secciones en la misma pantalla, el foco devuelto movía la lista
          // hasta el «Añadir» o la fila tocada al cerrar la hoja.
          try{ el.focus({preventScroll:true}); }catch(err){}
        }
      });
      hadSheetRef.current=false;
      return function(){ cancelAnimationFrame(id); };
    }
    hadSheetRef.current=sheet;
    return undefined;
  },[detail, addStep, pasos, open]);
  /* Tus recibos (SPEC §3, prototipo del 26/10): secciones planas en vez de los grupos de la v4.1
     que abrían otra pantalla. Las filas salen de `billsGroupRows` y cada sección suma su
     `monthly`, la misma cuenta que `billsHeroTotal`: la cifra de arriba ES la suma de Recibos y
     Cuotas, no otra fórmula que pueda descuadrarse. El banco filtra también la cifra; buscar no.
     Un pausado (`r.paused`) se queda en la lista, atenuado y con «pausado hasta X», pero no suma
     (P2-9, decisión del dueño 10/11/2026): sumarlo prometía un gasto que ese mes no llega.
     Al año cada fila pone lo suyo de los próximos doce meses (`r.anual`, sin los cobros de la
     pausa) y la cifra sigue siendo la suma de las secciones, que suman eso mismo (P2-b). */
  /* Las filas se calculan una vez por estado: desplegar una sección, abrir una hoja encima o montar
     el resto de la pantalla repintan esto con el MISMO `state`, y cada repintado volvía a recorrer
     todos los recibos, cuotas y traspasos (la mitad de lo que tardaba este componente al abrir
     «Editar», perfil a ×6 del 10/11/2026). */
  const todas=React.useMemo(function(){
    if(!open) return null;
    const de=function(g){ return billsGroupRows(state,g,cm,cy); };
    return {serv:de("serv").sort(function(a,b){ return (cleanDay(a.item.day)||32)-(cleanDay(b.item.day)||32); }),
      debt:de("debt").sort(function(a,b){ return (cleanDay(a.item.day)||32)-(cleanDay(b.item.day)||32); }),once:de("prox"),"in":de("in")};
  },[open,state,cm,cy]);
  /* El último cargo casado de cada recibo, si fue otra cifra que la prevista (bug 5, C1: p. ej. Agua 64,50
     con 60,00 previstos y nadie lo veía). Solo se enseña: el previsto no se reescribe desde el banco,
     que pelearía con la nube y pisaría lo que él puso (AGENTS §9). Tres meses atrás bastan: lo que no
     se cobró en ese tiempo no tiene «último cargo» que decir. */
  const ultCargo=React.useMemo(function(){
    if(!open) return null;
    const out={};
    (state.fixed||[]).forEach(function(e){
      if(!e||e.id==null) return;
      for(let i=0;i<3;i++){
        const m=(cm-1-i+12)%12+1, y=cy-(cm-1-i<0?1:0);
        if(!occursIn(e,m,y)) continue;
        const st=fixedEstadoMes(state,e,y,m,i===0?totals.today:31);
        if(!st.paid) continue;
        const prev=e.bankAmount>0?Number(e.bankAmount):occAmountIn(e,m,y), x=Math.abs(Number(st.paidAmount)||0);
        if(x>0&&Math.abs(x-prev)>=0.5) out[e.id]={x:x,day:st.day,m:mesDelDia(st,m)};
        return;
      }
    });
    return out;
  },[open,state,cm,cy,totals.today]);
  const mg=todas?(function(){
    const pasa=function(r){ return !banco||r.bank===banco; };
    const bancos=[];
    ["serv","debt","once","in"].forEach(function(g){ todas[g].forEach(function(r){ if(r.bank&&bancos.indexOf(r.bank)<0) bancos.push(r.bank); }); });
    const filtradas={}, suma={};
    const cuanto=function(r){ const m=Math.abs(Number(r.monthly)||0); return anual?(r.anual!=null?r.anual:m*12):(r.paused?0:m); };
    Object.keys(todas).forEach(function(g){
      filtradas[g]=todas[g].filter(pasa);
      suma[g]=filtradas[g].reduce(function(a,r){ return a+Math.round(cuanto(r)*100); },0)/100;
    });
    return {todas:todas,filas:filtradas,suma:suma,bancos:bancos.length>1?bancos:[]};
  })():null;
  /* La cifra va directa, sin contar: al cambiar de mes a año o de banco pasaba casi un segundo por
     cifras que no existen (1.987,95 €, 277,65 €…) y cada paso repintaba la pantalla entera
     (auditoría 216, N4). El cambio lo marca el fundido de `.pr6-mg-sum .pr6-big`. */
  const hero=mg?Math.round((mg.suma.serv+mg.suma.debt)*100)/100:0;
  /* Lo que queda por debajo de la primera pantalla se monta un fotograma después: abrir Tus recibos
     maquetaba ~500 nodos de golpe y, con la CPU a ×6, ese fotograma pasaba de 120 ms (P1-13). La
     pantalla entra de lado, así que lo de abajo llega antes de que se vea. */
  const [resto,setResto]=React.useState(!!ensayo);
  React.useEffect(function(){
    if(!open){ setResto(false); return undefined; }
    let id=requestAnimationFrame(function(){ id=requestAnimationFrame(function(){ setResto(true); }); });
    return function(){ cancelAnimationFrame(id); };
  },[open]);
  if(!open) return null;
  const banks=Array.from(new Set((state.accounts||[]).map(function(a){ return a.ent; }).filter(Boolean)));
  if(!banks.length) banks.push("sin_banco");
  const billBanks=(state.accounts||[]).filter(function(a){
    const r=accRole(a); return r==="fijos"||r==="ambos"||!a.role;
  });
  const bankList=billBanks.length?billBanks.map(function(a){ return a.ent; }):banks;
  const personas=personasDe(state);
  const openDetail=function(row){
    openerRef.current=document.activeElement;
    setSavedBill(null);
    abrirFila(row);
  };
  const startAdd=function(kind,nombre){
    openerRef.current=document.activeElement;
    setSavedBill(null);
    if(!simple&&(kind==="fixed"||kind==="oneoff"||kind==="flow")){ setPasos({mode:"add",once:kind==="oneoff",flujo:kind==="flow",nombre:nombre||"",n:Date.now()}); return; }
    setAddForm({name:nombre||"",amount:"",freq:"mes",months:[],day:"",when:"",account:bankList[0]||"sin_banco",kind:kind||"fixed",
      month:cm, year:cy, flowKind:"income"});
    setAddStep("what");
  };
  const confirmSaved=function(kind,name,msg){
    // El toast global decía solo «Guardado» mientras el alta se iba: aquí queda visible
    // qué se añadió en la pantalla de Recibos, también al salir de una lista hija.
    setSavedBill({kind:kind,name:name,msg:msg||null});
  };
  const removeWithUndo=function(row){
    setSavedBill(null);
    if(row.kind==="fixed"){ fixedUndo.remove(row.id); return; }
    const snap={kind:row.kind, item:Object.assign({},row.item)};
    if(row.kind==="flow") removeFlowById(set,row.id);
    else if(row.kind==="oneoff") removeOneoffById(set,row.id);
    else return;
    // Tras borrar se queda en Todos: ahí está el «Deshacer».
    editOnly.current=false;
    setDetail(null); setPasos(null);
    if(undoTimer.current) clearTimeout(undoTimer.current);
    setUndoBill(snap);
    undoTimer.current=setTimeout(function(){ setUndoBill(null); undoTimer.current=null; },5000);
  };
  const undoLastBill=function(){
    if(!undoBill) return;
    if(undoBill.kind==="fixed"&&fixedUndo.undo(undoBill.token)===false) return;
    if(undoTimer.current){ clearTimeout(undoTimer.current); undoTimer.current=null; }
    if(undoBill.kind==="flow") addFlowItem(set,undoBill.item);
    else if(undoBill.kind==="oneoff") addOneoffItem(set,undoBill.item);
    setUndoBill(null);
  };
  /* Buscar por nombre (sin acentos) o por el principio del importe («39,9» encuentra 39,90 €),
     como el prototipo. Mientras se busca, todo a la vista y sin avisos ni personas. */
  const sinTilde=function(x){ return String(x||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,""); };
  const qq=sinTilde(q.trim());
  const casa=function(r){
    if(!qq) return true;
    if(sinTilde(r.name).indexOf(qq)>=0) return true;
    if(!/^[\d.,]+$/.test(qq)) return false;
    // «4.99» y «4,99» son lo mismo para quien busca (el teclado del móvil pone uno u otro), y
    // «1.250» es mil doscientos cincuenta: se prueban las dos lecturas del separador.
    // También por lo que cobra el banco: en un compartido es lo que sale en el extracto, no tu parte
    // («29,94» no encontraba el YouTube de 4,99 €; auditoría 226).
    return [r.monthly,r.item&&r.item.bankAmount,r.cash].some(function(v){
      if(!(Math.abs(Number(v))>0)) return false;
      const a=Math.abs(Number(v)).toFixed(2);
      return a.indexOf(qq.replace(/\./g,"").replace(",","."))===0||a.indexOf(qq.replace(/,/g,""))===0;
    });
  };
  const lower=function(x){ return CURLANG==="en"?x:String(x).toLowerCase(); };
  const amt=function(x,variable){ return (variable?"≈ ":"")+eur(x); };
  // El próximo cobro de un recibo (de este mes en adelante): su día, su mes y su importe.
  const proximo=function(e){
    for(let i=0;i<12;i++){
      const m=(cm-1+i)%12+1, y=cy+Math.floor((cm-1+i)/12);
      if(!occursIn(e,m,y)) continue;
      /* Un compartido cuyo mes ya pagado se pagó ENTERO antes de repartirlo queda congelado en `soloMes`
         con el cargo del banco y sin reparto (`fixedEditarRecibo`, «Desde ahora»). Ese 20,99 es real para
         ese mes, pero en la lista de recibos se leía como si tu parte fuera esa con «compartido» al lado:
         la fila dice lo que te toca del recibo de ahora (feedback 2026-11-28). */
      const o=repartoVigente(e)&&fixedSoloMes(e,y,m);
      const congelado=o&&o.amt!=null&&!o.reparto;
      return {m:m,y:y,day:cleanDay(dayIn(e,m,y)),amt:occAmountIn(congelado?Object.assign({},e,{soloMes:null}):e,m,y)};
    }
    return {m:cm,y:cy,day:cleanDay(e.day),amt:Number(e.amount)||0};
  };
  const diaCobroFlujo=function(f){
    const est=flowEstadoMes(state,f,cy,cm,totals.today);
    if(est&&est.llego&&est.day) return est.day;
    const ll=f.llegadas||{}, k=Object.keys(ll).map(Number).filter(function(x){ return x<=cy*12+cm; }).sort(function(a,b){ return b-a; })[0];
    const l=k!=null&&ll[k];
    return l?(recDay(l.date)||cleanDay(l.mano)||null):null;
  };
  const fila=function(r){
    const e=r.item||{};
    if(r.kind==="fixed"){
      const nx=proximo(e), sch=hasSchedule(e), anualF=e.freq==="año"||e.freq==="anual";
      // `lower` respeta el inglés por los meses; la frecuencia va a mitad de frase y en inglés salía
      // «Sabadell · Once a year» (auditoría 4.26.218).
      const fr=sch?pr6Lista(e.schedule.slice().sort(function(a,b){ return a.m-b.m; }).map(function(x){ return (cleanDay(x.day)||"—")+" "+lower(monthShort(x.m-1)); }))
        :(e.freq&&e.freq!=="mes"&&e.freq!=="mensual"?gbTxt((RP4_FREQS.find(function(f){ return f[0]===e.freq; })||[0,"gb_freq_y"])[1]).toLowerCase():"");
      const pausa=pr6PausaTxt(r,cy*12+cm), uc=ultCargo&&ultCargo[e.id];
      return {d1:nx.day||"—",d2:sch||anualF?monthShort(nx.m-1):t("mg_dia"),paused:!!pausa,
        sub:pausa||[e.category&&CAT[e.category]?pr6CatDe(catName(e.category),e.name):"",entOf(r.bank).label,fr,repartoVigente(e)?t("mg_compartido"):"",
          uc?tf("mg_ult_cargo",{x:eur(uc.x),d:(uc.day?uc.day+" ":"")+lower(monthShort(uc.m-1))}):""].filter(Boolean).join(" · "),
        amt:amt(anual?r.anual:nx.amt,e.variable)};
    }
    if(r.kind==="debt"){
      const from=r.descuento>0?deudaDescuentoDe(state,e):[];
      // «Mamá · 197 € + 53 € de Pepephone» (SPEC §3): con lo que pone otro, el banco sobra y la
      // línea se partía en dos a 412 px (auditoría 216, P2-1).
      return {d1:cleanDay(e.day)||"—",d2:t("mg_dia"),
        sub:from.length?tf("mg_mas",{a:cycleMoney(r.cash),b:cycleMoney(r.descuento),from:pr6Lista(from)}):entOf(r.bank).label,
        amt:eur(anual?r.anual:Math.abs(Number(r.monthly)||0))};
    }
    if(r.kind==="oneoff") return {d1:cleanDay(e.day)||"—",d2:monthShort((Number(e.month)||cm)-1),
      sub:[e.category&&CAT[e.category]?pr6CatDe(catName(e.category),e.name):"",entOf(r.bank).label].filter(Boolean).join(" · "),amt:eur(Math.abs(Number(r.monthly)||0))};
    /* La nómina de «último/primer laborable» se guarda con `when` y sin `day`: leer solo `day` la dejaba
       en «— DÍA» (bug 5, B). Sin día ni `when`, el del último cobro que la acredita; sin nada, se dice. */
    const dF=flowDay(e,cy,cm)||diaCobroFlujo(e);
    return {d1:dF||"—",d2:dF?t("mg_dia"):"",income:r.income,
      sub:(dF?"":t("mg_sin_dia")+" · ")+t(r.income?"fj_income_tag":"fj_transfer_tag")+" · "+entOf(r.bank).label,
      amt:(r.income?"+":"")+eur(Math.abs(Number(r.monthly)||0))};
  };
  const tocarFila=function(r){
    // Una cuota se cambia en Deudas (SPEC §3): se cierra esto y se llega a su tarjeta.
    // Deudas se coloca debajo y, ya en su sitio, Tus recibos se va como con «Atrás» (ver `irADeuda`).
    // Si Deudas no llegara a avisar (otra navegación a medias), Tus recibos se va igual.
    if(r.kind==="debt"&&onGoDebts&&!simple){
      let ido=false; const vete=function(){ if(!ido){ ido=true; pageSwipe.close(); } };
      onGoDebts(r.id,vete); setTimeout(vete,900); return;
    }
    openDetail(Object.assign({},r,r.kind==="debt"?{locked:!simple}:null));
  };
  const filaEl=function(r){
    const f=fila(r);
    return React.createElement("button",{type:"button",className:"v4-charge pr6-row v4-bills-row"+(f.paused?" pr6-mg-off":""),key:r.kind+"_"+r.id,
      "data-bill-id":r.id,"data-kind":r.kind,"aria-label":[r.name,f.sub,f.amt].filter(Boolean).join(" · "),onClick:function(){ tocarFila(r); }},
      React.createElement("span",{className:"dt","aria-hidden":"true"},
        React.createElement("span",{className:"d serif num"}, f.d1),
        React.createElement("span",{className:"m"}, f.d2)),
      React.createElement("span",{className:"nm"},
        React.createElement("span",{className:"pr6-nm"}, r.name||"—",React.createElement(PlanConflictDot,{record:planSyncConflict(state,r.kind==="debt"?"debts":r.kind,r.id)})),
        React.createElement("span",{className:"sub"}, f.sub)),
      React.createElement("span",{className:"am serif num"+(f.income?" pos":"")}, f.amt));
  };
  const plus=React.createElement("svg",{width:15,height:15,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.6,strokeLinecap:"round","aria-hidden":"true"},
    React.createElement("path",{d:"M12 5v14M5 12h14"}));
  // `pr6Tres` pliega con un booleano; aquí cada sección guarda el suyo en `abiertos`.
  const abrirSec=function(id){ return function(fn){ setAbiertos(function(o){ return Object.assign({},o,{[id]:fn(!!o[id])}); }); }; };
  const seccion=function(id,titulo,derecha,add){
    const rows=mg.filas[id].filter(casa);
    /* «Lo que entra» se pinta también vacía: es la única puerta de alta de la nómina, y quien no tenía
       ningún flujo guardado se quedaba sin sección y sin «Añadir» (bug 5, 21/12/2026). */
    if(!rows.length&&(qq||(id!=="serv"&&id!=="in"))) return null;
    const hueco=!rows.length&&id==="in"&&add?React.createElement("button",{type:"button",className:"pr6-empty pr6-mg-hueco","data-mg-hueco":id,
      "data-act":add.act,onClick:add.go}, t("mg_in_vacio")):null;
    return React.createElement("section",{className:"pr6-sec pr6-mg-sec",key:id,"data-mg-sec":id,"aria-label":titulo},
      React.createElement("div",{className:"pr6-sec-h"},
        React.createElement("span",{className:"pr6-mg-st"},
          React.createElement("span",null,titulo),
          React.createElement("span",{className:"pr6-mg-ss num","data-mg-sum":id}, derecha)),
        add&&React.createElement("button",{type:"button",className:"link pr6-mg-add","data-act":add.act,"aria-label":add.label,onClick:add.go}, plus,t("mg_anadir"))),
      // Buscando, todas las que casan: plegadas no se encontrarían.
      hueco||(qq?rows.map(filaEl):pr6Tres(rows,filaEl,!!abiertos[id],abrirSec(id),"mg-mas-"+id,{"data-mg-more":id})));
  };
  const porMes=function(x){ return tf(anual?"mg_por_ano":"mg_por_mes",{x:eur(x)}); };
  const secciones=[
    seccion("serv",t("mg_recibos"),porMes(mg.suma.serv),{act:"bill-add",label:t("mg_add_recibo"),go:function(){ startAdd("fixed"); }}),
    seccion("debt",gbTxt("gb_g_debt"),porMes(mg.suma.debt),null),
    seccion("once",t("mg_una_vez"),t("mg_no_repiten"),{act:"bill-add-once",label:t("mg_add_once"),go:function(){ startAdd("oneoff"); }}),
    // Entradas y traspasos no están en el prototipo, pero solo aquí se dan de alta y se cambian:
    // sin esta sección se quedaban sin puerta (AGENTS §7). No suman a lo que se te va.
    seccion("in",gbTxt("gb_g_in"),gbTxt("gb_g_in_sub"),{act:"bill-add-flow",label:t("mg_add_flow"),go:function(){ startAdd("flow"); }})
  ].filter(Boolean);
  const nadaQ=!!qq&&secciones.length===0;
  /* Solapes (SPEC §3): detector prudente en 08 (`recibosSolapes`). La × lo guarda en `settings`
     como el resumen del mes cerrado, para que no vuelva en el otro móvil; si cambia qué recibos
     se solapan, la clave cambia y el aviso vuelve. */
  const solapesNo=(state.settings&&state.settings.recSolapesNo)||[];
  /* Con un banco elegido, solo los solapes y las personas de ese banco: «Spotify y YouTube» seguía
     con Revolut aunque YouTube se cobra en Sabadell (auditoría 216, N3). */
  const bancoDe={}; mg.todas.serv.forEach(function(r){ bancoDe[r.id]=r.bank; });
  const enBanco=function(id){ return !banco||bancoDe[id]===banco; };
  const solapes=qq?[]:recibosSolapes(state).filter(function(o){
    return solapesNo.indexOf(o.key)<0&&o.key.split(":")[1].split(",").every(enBanco);
  });
  const quitarSolape=function(o){
    setSolapeSale(o.key);
    setTimeout(function(){
      setSolapeSale(null);
      set(function(s){ const prev=(s.settings&&s.settings.recSolapesNo)||[]; if(prev.indexOf(o.key)>=0) return s;
        return Object.assign({},s,{settings:Object.assign({},s.settings||{},{recSolapesNo:prev.concat([o.key]).slice(-20)})}); });
    },mcReduced()?0:380);
  };
  const ICO_SOLAPE={musica:"M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z",series:"M4 5h16v11H4zM8 20h8M12 16v4"};
  const solapeEl=function(o){
    const n=o.nombres.length, lista=pr6Lista(o.nombres);
    const titulo=o.tipo==="musica"?tf("mg_ov_musica",{list:lista}):tf("mg_ov_series",{n:n,list:lista});
    const sub=tf(n===2?(o.tipo==="musica"?"mg_ov_m2":"mg_ov_v2"):(o.tipo==="musica"?"mg_ov_mn":"mg_ov_vn"),{x:eur(o.mensual),n:n});
    const sale=solapeSale===o.key;
    return React.createElement("div",Object.assign({className:"pr6-cz"+(sale?" fuera":""),key:o.key},sale?{"aria-hidden":"true",inert:""}:null),
      React.createElement("div",{className:"pr6-cz-in"},
        React.createElement("div",{className:"pr6-cerr pr6-mg-ov","data-solape":o.tipo},
          React.createElement("div",{className:"pr6-cerr-h"},
            React.createElement("span",{className:"pr6-cerr-ico","aria-hidden":"true"},
              React.createElement("svg",{width:16,height:16,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",strokeLinejoin:"round"},
                React.createElement("path",{d:ICO_SOLAPE[o.tipo]}))),
            React.createElement("span",{className:"pr6-cerr-t"},
              React.createElement("span",{className:"pr6-cerr-n"}, titulo),
              React.createElement("span",{className:"num pr6-cerr-l"}, sub)),
            React.createElement("button",{type:"button",className:"pr6-cerr-x","aria-label":t("mg_ov_x"),"data-act":"solape-x",onClick:function(){ quitarSolape(o); }},
              React.createElement("svg",{width:14,height:14,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.4,strokeLinecap:"round","aria-hidden":"true"},
                React.createElement("path",{d:"M6 6l12 12M18 6L6 18"})))))));
  };
  // Personas (SPEC §3/§6): con quién compartes recibos; tocar abre su ficha, «Añadir» una nueva.
  const personasVer=personas.map(function(p){ return banco?Object.assign({},p,{recibos:p.recibos.filter(function(r){ return enBanco(r.id); })}):p; })
    .filter(function(p){ return p.recibos.length>0; });
  const personasEl=!qq&&(state.fixed||[]).length>0&&React.createElement("section",{className:"pr6-sec pr6-mg-sec","data-mg-sec":"people","aria-label":gbTxt("pe_title")},
    React.createElement("div",{className:"pr6-sec-h"},
      React.createElement("span",{className:"pr6-mg-st"},
        React.createElement("span",null,gbTxt("pe_title")),
        React.createElement("span",{className:"pr6-mg-ss"}, t("mg_personas_sub"))),
      React.createElement("button",{type:"button",className:"link pr6-mg-add","data-act":"persona-add","aria-label":gbTxt("pe_add"),
        onClick:function(){ openerRef.current=document.activeElement; setPersona({}); }}, plus,t("mg_anadir"))),
    personasVer.length>0&&React.createElement("div",{className:"pr6-mg-pl","data-testid":"pe-lista"},
      pr6Tres(personasVer,function(p){
        const total=p.recibos.reduce(function(a,r){ return a+Math.round(r.amt*100); },0)/100;
        const d=p.via==="debt"&&(state.debts||[]).find(function(o){ return o.id===p.debtId; });
        const sub=tf("mg_persona_sub",{list:pr6Lista(p.recibos.map(function(r){ return r.name; })),x:cycleMoney(total)})+(d?" · "+tf("mg_se_descuenta",{x:d.name}):"");
        return React.createElement("button",{type:"button",className:"pr6-mg-pe",key:p.id,"data-persona":p.id,"aria-label":p.n+" · "+sub,
          onClick:function(){ openerRef.current=document.activeElement; setPersona({pid:p.id}); }},
          React.createElement("span",{className:"pe-ava","aria-hidden":"true"}, pr6Inicial(p.n)),
          React.createElement("span",{className:"nm"},
            React.createElement("span",{className:"pr6-nm"}, p.n),
            React.createElement("span",{className:"sub"}, sub)),
          React.createElement("svg",{className:"pr6-mg-go",width:14,height:14,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.4,strokeLinecap:"round","aria-hidden":"true"},
            React.createElement("path",{d:"M9 6l6 6-6 6"})));
      },!!abiertos.people,abrirSec("people"),"mg-mas-people",{"data-mg-more":"people"})));
  const hub=React.createElement("div",{className:"v4-bills-hub","data-screen":"bills-home"},
    React.createElement("div",{className:"settings-push-h pr6-mg-h"},
      React.createElement("button",{type:"button",className:"back","data-act":"back","aria-label":t("v4_back"),onClick:pop},
        React.createElement("svg",{width:20,height:20,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},
          React.createElement("path",{d:"M19 12H5M11 6l-6 6 6 6"}))),
      React.createElement("h1",{id:"bills-manage-title",tabIndex:-1,ref:titleRef}, gbTxt("gb_title"))),
    // Tocar la tarjeta pasa de lo de cada mes a lo del año (y vuelta), también en filas y secciones.
    React.createElement("button",{type:"button",className:"v4-card v4-card-hero pr6-sum pr6-mg-sum","data-bills-hero":"1","aria-pressed":anual?"true":"false",
      onClick:function(){ setAnual(function(a){ return !a; }); }},
      React.createElement("span",{className:"v4-micro pr6-mg-lbl"}, anual?t("mg_al_ano"):gbTxt("gb_hero_label"),
        React.createElement("svg",{width:14,height:14,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.4,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},
          React.createElement("path",{d:"M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"}))),
      React.createElement("span",{className:"serif num pr6-big v4-bills-hero-amt"+(heroVista.current.swap?" pr6-big-swap":""),"data-bills-total":"1",key:heroClave,ref:heroAmtRef}, eur(hero)),
      mg.suma.debt>0&&mg.suma.serv>0&&React.createElement("span",{className:"pr6-count num","data-bills-desglose":"1"},
        tf("mg_desglose",{a:eur(mg.suma.serv),b:eur(mg.suma.debt)}))),
    React.createElement("label",{className:"pr6-mg-q"},
      pr6Lupa(),
      React.createElement("input",{type:"search",className:"pr6-mg-qi","data-bills-search":"1",value:q,placeholder:gbTxt("gb_search"),"aria-label":gbTxt("gb_search"),
        onChange:function(e){ setQ(e.target.value); }})),
    mg.bancos.length>0&&React.createElement("div",{className:"v4-chips pr6-mg-chips",role:"radiogroup","aria-label":t("mg_cuenta")},
      [null].concat(mg.bancos).map(function(b){
        const on=banco===b;
        return React.createElement("button",{type:"button",role:"radio","aria-checked":on?"true":"false",className:"v4-chip"+(on?" on":""),key:b||"todas","data-mg-bank":b||"todas",
          onClick:function(){ setBanco(b); }}, b?entOf(b).label:t("mg_todas"));
      })),
    secciones.slice(0,resto||qq?3:1),
    (resto||qq)&&solapes.map(solapeEl),
    (resto||qq)&&personasEl,
    (resto||qq)&&secciones.slice(3),
    nadaQ&&React.createElement("div",{className:"pr6-mg-nada","data-bills-noresults":"1"},
      React.createElement("span",null, tf("mg_nada",{q:q.trim()})),
      React.createElement("button",{type:"button",className:"pr6-cta","data-act":"bill-add-q",onClick:function(){ startAdd("fixed",q.trim().charAt(0).toUpperCase()+q.trim().slice(1)); }},
        plus,tf("mg_anadir_q",{q:q.trim()})))
    /* Sin «¿Me lo puedo permitir?» al final: repetía «¿Y si gasto…?» de «¿Te llega?» y el
       prototipo no la lleva (petición del dueño, 11/11/2026). Lo que no repetía, «a plazos» y el
       colchón de cada cuenta, vive ahora dentro de «¿Y si gasto…?» (`AffordSim`). */
  );
  return ReactDOM.createPortal(
    React.createElement(React.Fragment,null,
      React.createElement("div",{ref:rootRef,className:"settings-push open v4-bills-push mc-page-enter","data-bills-manage":"1","data-screen":"bills-home",
        role:"dialog","aria-modal":"true","aria-labelledby":"bills-manage-title"},
        hub),
      persona && React.createElement(PersonaSheet,{key:persona.pid||"nueva",pid:persona.pid,state:state,set:set,totals:totals,onClose:function(){ setPersona(null); },
        onCompartidoViejo:function(id,p){ const r=billsGroupRows(state,"serv",cm,cy).find(function(x){ return x.id===id; }); if(r) setPasos({mode:"edit",row:r,conPersona:p,n:Date.now()}); }}),
      detail && (detail.kind==="fixed"&&planSyncConflict(state,"fixed",detail.id)&&!reviewBill?React.createElement(PlanConflictSheet,{
        record:planSyncConflict(state,"fixed",detail.id),current:(state.fixed||[]).find(function(f){return f.id===detail.id;})||detail.item,onClose:closeDetail,
        onDiscard:function(){const c=planSyncConflict(state,"fixed",detail.id);set(function(s){return planSyncDiscard(s,c);});closeDetail();},
        onReview:function(){setReviewBill(planSyncConflict(state,"fixed",detail.id));setDetail(Object.assign({},detail,{item:(state.fixed||[]).find(function(f){return f.id===detail.id;})||detail.item}));}
      }):React.createElement(BillsItemSheet,{
        row:detail, state:state, set:set, banks:bankList, simple:simple,review:reviewBill,
        onClose:function(){setReviewBill(null);closeDetail();}, onRemove:removeWithUndo
      })),
      addStep && React.createElement(BillsAddWizard,{
        step:addStep, setStep:setAddStep, form:addForm, setForm:setAddForm, banks:bankList, destinos:banks.filter(function(b){ return b!=="familia"; }),
        onClose:closeAdd, set:set, onSaved:confirmSaved
      }),
      pasos && React.createElement(PuertaReciboPasos,{key:pasos.mode+"_"+(pasos.row?pasos.row.kind+pasos.row.id:"n")+"_"+pasos.n,
        p:{mode:pasos.mode, row:pasos.row, once:pasos.once, flujo:pasos.flujo, nombre:pasos.nombre, conPersona:pasos.conPersona, state:state, set:set, totals:totals, banks:bankList, destinos:banks.filter(function(b){ return b!=="familia"; }),
        onClose:closePasos, onSaved:confirmSaved, onRemove:removeWithUndo,
        onEditOther:function(id){ const r=billsGroupRows(state,"serv",cm,cy).find(function(x){ return x.id===id; }); if(r) setPasos({mode:"edit",row:r,n:Date.now()}); }
      }}),
      savedBill && !addStep && !pasos && React.createElement("div",{className:"v4-undo-toast v4-bills-saved",role:"status","data-testid":"bills-saved"},
        React.createElement("span",null,
          React.createElement("strong",null,savedBill.msg||gbTxt("gb_saved_"+savedBill.kind)),
          !savedBill.msg&&React.createElement("small",null,savedBill.name))),
      undoBill && React.createElement(BillUndoToast,{onUndo:undoLastBill})
    ),
    document.body);
}

function BillsItemSheet({row, state, set, banks, simple, onClose, onRemove,review}){
  const item=planReviewDraft(row.item,review);
  const [reviewPatch,setReviewPatch]=React.useState({});
  const [reviewError,setReviewError]=React.useState("");
  const reviewCommit=usePlanEditSave({state:state,set:set,field:"fixed",item:row.item,review:review,onClose:onClose});
  const locked=row.kind==="debt"&&!simple;
  const [name,setName]=React.useState(item.name||"");
  const [amount,setAmount]=React.useState(review&&review.fields.indexOf("amount")>=0&&item.amount!=null?String(item.amount):"");
  const [freq,setFreq]=React.useState(item.freq||"mes");
  // En deudas, months es el plazo NUMÉRICO; solo los recibos guardan meses como lista
  // (crash real al abrir una cuota, 2026-09-27).
  const [months,setMonths]=React.useState(row.kind==="fixed"&&Array.isArray(item.months)?item.months.slice():[]);
  const [day,setDay]=React.useState(item.day?String(item.day):"");
  const [when,setWhen]=React.useState(item.when||"");
  const [account,setAccount]=React.useState(review?item.account||row.bank||banks[0]||"sabadell":row.bank||banks[0]||"sabadell");
  const [amort,setAmort]=React.useState(item.amort!=null?ahorroEditable(+item.amort):"");
  const hasSched=hasSchedule(item);
  // La fila del hub es una foto: la pausa se lee del recibo vivo para que «Reanudar» se vaya al tocarlo.
  const vivo=row.kind==="fixed"?(state.fixed||[]).find(function(e){ return e.id===row.id; }):null;
  const now=new Date(), pausaEdit=vivo?pr6PausaTxt({kind:"fixed",item:vivo},now.getFullYear()*12+now.getMonth()+1):"";
  const titleRef=React.useRef(null);
  const sideRef=React.useRef(null);
  const swipe=useSheetSwipe(true,onClose,{nativeScroll:true});
  // Hoja inferior: atrás la baja, no la saca de lado (vídeo del dueño, 8/11).
  const side=useEdgePageClose(true,onClose,true,sideRef,{plainScroll:true,hoja:swipe.close});
  const sheetRef=swipe.sheetRef;
  const titleId="bills-item-title";
  React.useEffect(function(){ if(!review)setAmount(""); },[row.id]);
  useBackClose(true, side.close);
  // Portal hermano del hub: dialog propio con trap/Escape; restore lo hace el hub (Codex 2050/2100Z).
  // deps=[]: si [onClose] remonta, cada tecla (saveMeta→set) reenfoca el h1 (Claude NO-GO / Codex 2120Z).
  React.useEffect(function(){
    var id=requestAnimationFrame(function(){ if(titleRef.current) titleRef.current.focus(); });
    var onKey=function(e){
      if(document.documentElement.classList.contains("ask-open")) return;
      if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); side.close(); return; }
      if(e.key!=="Tab"||!sheetRef.current) return;
      // Siempre cortar: el hub escucha en bubble y ve foco fuera de rootRef (portal) → lo robaba (Codex 2105Z).
      e.stopPropagation();
      mcTabTrap(e,sheetRef.current);
    };
    document.addEventListener("keydown", onKey, true);
    return function(){
      cancelAnimationFrame(id);
      document.removeEventListener("keydown", onKey, true);
      // Restore lo hace el hub (openerRef); aquí no pisar ese foco (Codex 2100Z).
    };
  },[]);
  const saveAmt=function(e){
    const b=e.currentTarget;
    if(locked||hasSched||b.disabled) return;
    // Al céntimo, como el resto de entradas de dinero: 10,354 descuadraba cuotas y saldos (revisión 237).
    const n=Math.round(parseNumPadRaw(amount)*100)/100;
    if(!amount.trim()) return;
    // La ficha se cerraba en el mismo toque y «Guardado» apenas llegaba a verse. Sellar primero
    // evita un segundo set si el usuario repite el toque y deja una confirmación breve en su sitio.
    b.disabled=true;
    b.textContent="✓ "+gbTxt("gb_save_ok");
    // Sin cambio no se escribe: redondear un importe heredado de tres decimales movía el saldo (rev. 237 R1).
    const prev=row.kind==="debt"?item.monthly:row.kind==="flow"?Math.abs(item.amount):item.amount;
    if(typeof prev==="number"&&Math.round(prev*100)===Math.round((row.kind==="flow"?Math.abs(n):n)*100)){ setTimeout(function(){ if(b.isConnected) swipe.close(); },650); return; }
    if(row.kind==="fixed") patchFixedById(set,item.id,{amount:n});
    else if(row.kind==="flow") patchFlowById(set,item.id,{amount:Math.abs(n)});
    else if(row.kind==="oneoff") patchOneoffById(set,item.id,{amount:n});
    else if(row.kind==="debt"&&simple) patchDebtFields(set,item.id,{monthly:n});
    setTimeout(function(){ if(b.isConnected) swipe.close(); },650);
  };
  const saveMeta=function(patch){
    if(locked) return;
    if(review){setReviewPatch(function(p){return Object.assign({},p,patch);});return;}
    if(row.kind==="fixed") patchFixedById(set,item.id,patch);
    else if(row.kind==="flow") patchFlowById(set,item.id,patch);
    else if(row.kind==="oneoff") patchOneoffById(set,item.id,patch);
    else if(row.kind==="debt"&&simple) patchDebtFields(set,item.id,patch);
  };
  const saveReview=function(){
    const patch=Object.assign({},reviewPatch);
    if(!name.trim()||day!==""&&cleanDay(day)==null){setReviewError("plan_edit_invalid");return;}
    if(amount.trim()&&!hasSched){const n=Math.round(parseNumPadRaw(amount)*100)/100;if(!Number.isFinite(n)){setReviewError("plan_edit_invalid");return;}patch.amount=n;}
    reviewCommit.save(planFixedReviewResult(state,row.item,review,patch));
  };
  const freqs=[["mes","gb_freq_m"],["bimestral","gb_freq_2m"],["trimestral","gb_freq_3m"],["semestral","gb_freq_6m"],["año","gb_freq_y"]];
  return React.createElement("div",{ref:sideRef,className:"v4-sheet-back mc-edge-back",onClick:swipe.close},
    React.createElement("div",Object.assign({ref:sheetRef,className:"v4-sheet","data-sheet":"bill",role:"dialog","aria-modal":"true","aria-labelledby":titleId,
      onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
      React.createElement("div",{className:"v4-sheet-handle"}),
      React.createElement("div",{className:"settings-push-h",style:{padding:"0 0 8px"}},
        React.createElement("button",{type:"button",className:"back","data-act":"back","aria-label":t("v4_back"),onClick:side.close},"‹"),
        React.createElement("h1",{id:titleId,tabIndex:-1,ref:titleRef}, name||row.name||"—")),
      !locked && React.createElement("input",{className:"v4-bills-search",value:name,placeholder:t("pt_name_ph"),
        onChange:function(e){ const v=e.target.value; setName(v); saveMeta({name:v}); }}),
      React.createElement("div",{className:"v4-account-balance",style:{marginTop:12}},
        React.createElement("div",{className:"v4-micro"}, locked?gbTxt("gb_locked"):t("pt_ficha_saldo")),
        React.createElement("div",{className:"v4-account-amount serif num"}, eur(Math.abs(row.monthly||item.amount||0))),
        hasSched && React.createElement("div",{className:"hint"}, gbTxt("gb_bill_locked_amt")),
        !locked && !hasSched && React.createElement("div",{className:"v4-account-correct",style:{marginTop:10}},
          React.createElement("div",{className:"v4-account-correct-amount serif num"}, amount?eur(parseNumPadRaw(amount)):"—"),
          React.createElement(NumPad,{value:amount,onChange:function(next){
            setAmount(function(prev){ return typeof next==="function"?next(prev):next; });
          }}),
          !review&&React.createElement("button",{type:"button",className:"v4-bills-add",style:{width:"100%",marginTop:8},onClick:saveAmt,"aria-live":"polite"}, t("done")))),
      row.kind==="fixed" && !locked && React.createElement("div",{style:{marginTop:14}},
        React.createElement("div",{className:"v4-ficha-k"}, gbTxt("gb_step_how_often")),
        freqs.map(function(f){
          const on=freq===f[0];
          return React.createElement("button",{key:f[0],type:"button",className:"v4-ficha-op"+(on?" on":""),
            onClick:function(){ setFreq(f[0]); const p={freq:f[0]}; if(f[0]==="mes"){ p.months=[]; } setMonths(f[0]==="mes"?[]:months); saveMeta(p); }},
            React.createElement("span",{className:"v4-ficha-radio"}),
            React.createElement("span",{className:"v4-ficha-ot"}, gbTxt(f[1])));
        }),
        freq!=="mes" && React.createElement("div",{style:{marginTop:8}},
          React.createElement("div",{className:"v4-ficha-k"}, gbTxt("gb_months_q")),
          React.createElement(MonthPicker,{selected:months,onToggle:function(m){
            setMonths(function(cur){
              const n=cur.slice(); const i=n.indexOf(m); if(i>=0) n.splice(i,1); else n.push(m);
              saveMeta({months:n.slice().sort(function(a,b){ return a-b; }), freq:freq});
              return n;
            });
          }}))),
      (row.kind==="flow"||row.kind==="fixed"||(row.kind==="debt"&&simple)) && React.createElement("div",{style:{marginTop:14}},
        React.createElement("div",{className:"v4-ficha-k"}, gbTxt("gb_step_when")),
        row.kind==="flow" && [["","gb_when_day"],["first","gb_when_first"],["last","gb_when_last"]].map(function(w){
          const on=(when||"")===w[0];
          return React.createElement("button",{key:w[0]||"day",type:"button",className:"v4-ficha-op"+(on?" on":""),
            onClick:function(){ setWhen(w[0]); if(w[0]){ setDay(""); saveMeta({when:w[0], day:null}); } else saveMeta({when:"", day:cleanDay(day)}); }},
            React.createElement("span",{className:"v4-ficha-radio"}),
            React.createElement("span",{className:"v4-ficha-ot"}, gbTxt(w[1])));
        }),
        (!when) && React.createElement("input",{className:"v4-bills-search",inputMode:"numeric",placeholder:t("fj_day"),value:day,
          onChange:function(e){ const v=e.target.value; setDay(v); saveMeta({day:cleanDay(v), when:""}); }})),
      !locked && React.createElement("div",{style:{marginTop:14}},
        React.createElement("div",{className:"v4-ficha-k"}, gbTxt("gb_step_account")),
        bankListButtons(banks, account, function(b){ setAccount(b); const p=row.kind==="flow"?(item.kind==="income"?{to:b}:{from:b}):{account:b}; saveMeta(p); })),
      row.kind==="debt"&&simple && React.createElement("input",{className:"v4-bills-search",style:{marginTop:8},value:amort,placeholder:t("fj_amort"),
        onChange:function(e){ setAmort(e.target.value); }, onBlur:function(){ const n=importeLeido(amort); if(n==null) return;
          // Tocar el campo sin cambiar nada no escribe (rev. 237 R1): lo guardado se queda tal cual.
          if(item.amort!=null&&Math.round(item.amort*100)===Math.round(n*100)) return;
          setAmort(ahorroEditable(n)); saveMeta({amort:n}); }}),
      row.kind==="debt"&&simple && importeMalEscrito(amort) && React.createElement("div",{role:"alert",className:"hint"},t("g_invalid")),
      review&&["cat","category"].filter(function(k){return review.fields.indexOf(k)>=0;}).map(function(k){return React.createElement("label",{key:k},t("plan_conflict_category"),React.createElement("input",{className:"v4-bills-search",value:reviewPatch[k]==null?"":String(reviewPatch[k]),onChange:function(e){saveMeta({[k]:e.target.value});}}));}),
      (reviewError||reviewCommit.error)&&React.createElement("div",{role:"alert",className:"hint"},t(reviewError||reviewCommit.error)),
      review&&React.createElement("button",{type:"button",className:"btn btn-primary btn-block",disabled:reviewCommit.pending,onClick:saveReview},t("db_savechanges")),
      !review&&pausaEdit&&React.createElement("button",{type:"button",className:"btn btn-ghost btn-block","data-act":"bill-resume",style:{marginTop:16},
        onClick:function(){ set(function(s){ return fixedPausa(s,row.id,0,0); }); }}, pr6Cap(pausaEdit)+" · "+t("pr6_reanudar")),
      !review&&!locked && row.kind!=="debt" && React.createElement("button",{type:"button",className:"v4-ficha-quitar","data-act":"bill-remove",style:{width:"100%",marginTop:16},
        onClick:function(){ onRemove(row); }}, gbTxt("gb_del")),
      locked && React.createElement("div",{className:"hint",style:{marginTop:16}}, gbTxt("gb_locked"))
    ));
}

function BillsAddWizard({step, setStep, form, setForm, banks, destinos, onClose, set, onSaved}){
  const setF=function(patch){ setForm(function(f){ return Object.assign({},f,patch); }); };
  const freqs=[["mes","gb_freq_m"],["bimestral","gb_freq_2m"],["trimestral","gb_freq_3m"],["semestral","gb_freq_6m"],["año","gb_freq_y"]];
  const stepRef=React.useRef(step), formRef=React.useRef(form);
  const savedRef=React.useRef(false);
  const titleRef=React.useRef(null);
  const sideRef=React.useRef(null);
  const onCloseRef=React.useRef(onClose);
  onCloseRef.current=onClose;
  const swipe=useSheetSwipe(true,function(){ onCloseRef.current&&onCloseRef.current(); },{nativeScroll:true});
  const sheetRef=swipe.sheetRef;
  const titleId="bills-add-title";
  stepRef.current=step; formRef.current=form;
  const stepBack=React.useCallback(function(){
    const cur=stepRef.current, f=formRef.current||{};
    if(cur==="what"){ swipe.close(); return false; }
    if(cur==="amount") setStep("what");
    else if(cur==="freq"||cur==="monthyear") setStep("amount");
    else if(cur==="months") setStep("freq");
    else if(cur==="when"||cur==="preview") setStep(f.kind==="oneoff"?"monthyear":(f.freq==="mes"?"freq":"months"));
    else { swipe.close(); return false; }
    return true;
  },[setStep]);
  const stepBackRef=React.useRef(stepBack);
  stepBackRef.current=stepBack;
  useBackClose(true,function(){ stepBackRef.current(); },step);
  // El primer paso ya sale con la ola: la de bajada de la hoja (`hoja`), nunca de lado; los demás
  // vuelven un paso con su transición (vídeo del dueño, 8/11).
  const side=useEdgePageClose(true,stepBack,step,sideRef,{plainScroll:true,hoja:swipe.close,soloPaso:function(){ return stepRef.current!=="what"; }});
  React.useLayoutEffect(function(){
    // El fondo persiste entre pasos; cada Atrás debe dejar el anterior centrado y listo para otro.
    const el=sideRef.current; if(!el) return;
    el.classList.remove("mc-page-dragging");
    el.style.cssText="";
  },[step]);
  // Solo reenfocar título al cambiar de paso — nunca al teclear el form (Codex 2120Z).
  React.useEffect(function(){
    var id=requestAnimationFrame(function(){ if(titleRef.current) titleRef.current.focus(); });
    return function(){ cancelAnimationFrame(id); };
  },[step]);
  // Trap Tab/Escape estable (stepBack vía ref).
  React.useEffect(function(){
    var onKey=function(e){
      if(document.documentElement.classList.contains("ask-open")) return;
      if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); side.close(); return; }
      if(e.key!=="Tab"||!sheetRef.current) return;
      e.stopPropagation();
      mcTabTrap(e,sheetRef.current);
    };
    document.addEventListener("keydown", onKey, true);
    return function(){ document.removeEventListener("keydown", onKey, true); };
  },[]);
  const fixedDraft=function(amt){
    const it={name:form.name||"Recibo",amount:amt,freq:form.freq||"mes",account:form.account};
    if(form.freq!=="mes"&&form.months&&form.months.length) it.months=form.months.slice().sort(function(a,b){ return a-b; });
    return it;
  };
  const commit=function(){
    if(savedRef.current) return;
    const amt=parseFloat(String(form.amount).replace(",","."))||0;
    if(!(amt>0)) return;
    // La hoja sigue montada durante la salida. Sin este guardo, dos toques rápidos creaban
    // dos recibos distintos antes de que acabara la animación (feedback 2026-09-18, punto 12).
    savedRef.current=true;
    if(form.kind==="flow"){
      const it={id:uid(),kind:form.flowKind||"income",name:form.name||(form.flowKind==="income"?"Ingreso":"Movimiento"),amount:amt};
      if(form.when) it.when=form.when; else { const d=cleanDay(form.day); if(d) it.day=d; }
      if(it.kind==="income") it.to=form.account; else { it.from=form.account; it.to=(destinos||banks).find(function(b){ return b!==form.account; })||form.account; }
      addFlowItem(set,it);
    } else if(form.kind==="oneoff"){
      const it={id:uid(),name:form.name||"Cargo",amount:amt,month:form.month,year:form.year,account:form.account};
      const d=cleanDay(form.day); if(d) it.day=d;
      addOneoffItem(set,it);
    } else {
      const it=conMesDeAlta(Object.assign({id:uid()},fixedDraft(amt)));
      const d=cleanDay(form.day); if(d) it.day=d;
      addFixedItem(set,it);
    }
    onSaved(form.kind==="flow"?(form.flowKind||"income"):form.kind,String(form.name||"").trim());
    swipe.close();
  };
  // La vista previa lee el MISMO recibo que se guardará: si no, vuelve a contar otra cosa (FIN-21).
  const preview=function(){
    const amt=parseFloat(String(form.amount).replace(",","."))||0;
    if(!(amt>0)||form.kind!=="fixed") return null;
    return fixedAddPreview(fixedDraft(amt));
  };
  const title=step==="what"?gbTxt("gb_step_what"):step==="amount"?gbTxt("gb_step_how_much"):
    step==="freq"?gbTxt("gb_step_how_often"):step==="months"?gbTxt("gb_months_q"):
    step==="monthyear"?gbTxt("gb_step_monthyear"):gbTxt("gb_step_when");
  return React.createElement("div",{ref:sideRef,className:"v4-sheet-back mc-edge-back",onClick:swipe.close},
    React.createElement("div",Object.assign({ref:sheetRef,className:"v4-sheet","data-sheet":"bill-add","data-step":step,role:"dialog","aria-modal":"true","aria-labelledby":titleId,
      onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
      React.createElement("div",{className:"v4-sheet-handle"}),
      React.createElement("div",{className:"settings-push-h",style:{padding:"0 0 8px"}},
        React.createElement("button",{type:"button",className:"back","data-act":"back","aria-label":t("v4_back"),onClick:side.close},"‹"),
        React.createElement("h1",{id:titleId,tabIndex:-1,ref:titleRef}, title)),
      step==="what" && React.createElement(React.Fragment,null,
        React.createElement("input",{className:"v4-bills-search",autoFocus:true,value:form.name,placeholder:gbTxt("gb_step_what"),
          onChange:function(e){ setF({name:e.target.value}); }}),
        React.createElement("button",{type:"button",className:"v4-cta","data-act":"next",style:{marginTop:16},disabled:!String(form.name||"").trim(),
          onClick:function(){ setStep("amount"); }}, gbTxt("gb_next"))),
      step==="amount" && React.createElement(React.Fragment,null,
        React.createElement("div",{className:"v4-account-correct-amount serif num"}, form.amount?eur(parseNumPadRaw(form.amount)):"—"),
        React.createElement(NumPad,{value:form.amount||"",onChange:function(next){ setF({amount:typeof next==="function"?next(form.amount||""):next}); }}),
        React.createElement("button",{type:"button",className:"v4-cta","data-act":"next",style:{marginTop:12},disabled:!(parseFloat(String(form.amount).replace(",","."))>0),
          onClick:function(){ setStep(form.kind==="oneoff"?"monthyear":"freq"); }}, t("done"))),
      step==="freq" && form.kind==="fixed" && React.createElement(React.Fragment,null,
        freqs.map(function(f){
          return React.createElement("button",{key:f[0],type:"button",className:"v4-ficha-op"+(form.freq===f[0]?" on":""),
            onClick:function(){ setF({freq:f[0], months:f[0]==="mes"?[]:(form.months||[])}); }},
            React.createElement("span",{className:"v4-ficha-radio"}),
            React.createElement("span",{className:"v4-ficha-ot"}, gbTxt(f[1])));
        }),
        React.createElement("button",{type:"button",className:"v4-cta","data-act":"next",style:{marginTop:12},onClick:function(){
          setStep(form.freq==="mes"?"when":"months");
        }}, t("done"))),
      step==="freq" && form.kind==="flow" && React.createElement(React.Fragment,null,
        [["income",gbTxt("gb_flow_income")],["transfer",gbTxt("gb_flow_move")]].map(function(k){
          return React.createElement("button",{key:k[0],type:"button",className:"v4-ficha-op"+(form.flowKind===k[0]?" on":""),
            onClick:function(){ setF({flowKind:k[0]}); }},
            React.createElement("span",{className:"v4-ficha-radio"}),
            React.createElement("span",{className:"v4-ficha-ot"}, k[1]));
        }),
        React.createElement("button",{type:"button",className:"v4-cta","data-act":"next",style:{marginTop:12},onClick:function(){ setStep("when"); }}, t("done"))),
      step==="months" && React.createElement(React.Fragment,null,
        React.createElement("div",{className:"v4-ficha-k"}, gbTxt("gb_months_q")),
        React.createElement(MonthPicker,{selected:form.months||[],onToggle:function(m){
          setF({months:(function(){ const n=(form.months||[]).slice(); const i=n.indexOf(m); if(i>=0) n.splice(i,1); else n.push(m); return n; })()});
        }}),
        preview() && React.createElement("div",{className:"hint",style:{marginTop:10}}, preview()),
        React.createElement("button",{type:"button",className:"v4-cta","data-act":"next",style:{marginTop:12},onClick:function(){ setStep("when"); }}, t("done"))),
      step==="monthyear" && React.createElement(React.Fragment,null,
        React.createElement("div",{className:"af-row",style:{marginBottom:10}},
          React.createElement("input",{className:"v4-bills-search",inputMode:"numeric",value:String(form.month),onChange:function(e){ setF({month:parseInt(e.target.value,10)||1}); },placeholder:gbTxt("gb_month")}),
          React.createElement("input",{className:"v4-bills-search",inputMode:"numeric",value:String(form.year),onChange:function(e){ setF({year:parseInt(e.target.value,10)||new Date().getFullYear()}); },placeholder:gbTxt("gb_year")})),
        React.createElement("button",{type:"button",className:"v4-cta","data-act":"next",style:{marginTop:12},onClick:function(){ setStep("when"); }}, t("done"))),
      step==="when" && React.createElement(React.Fragment,null,
        form.kind==="flow" && [["","gb_when_day"],["first","gb_when_first"],["last","gb_when_last"]].map(function(w){
          return React.createElement("button",{key:w[0]||"d",type:"button",className:"v4-ficha-op"+((form.when||"")===w[0]?" on":""),
            onClick:function(){ setF({when:w[0], day:w[0]?"":form.day}); }},
            React.createElement("span",{className:"v4-ficha-radio"}),
            React.createElement("span",{className:"v4-ficha-ot"}, gbTxt(w[1])));
        }),
        !form.when && React.createElement("input",{className:"v4-bills-search",inputMode:"numeric",placeholder:t("fj_day"),value:form.day||"",
          onChange:function(e){ setF({day:e.target.value}); }}),
        React.createElement("div",{className:"v4-ficha-k",style:{marginTop:12}}, gbTxt("gb_step_account")),
        bankListButtons(banks, form.account, function(b){ setF({account:b}); }),
        form.kind==="fixed" && form.freq==="mes" && preview() && React.createElement("div",{className:"hint",style:{marginTop:10}}, preview()),
        React.createElement("button",{type:"button",className:"v4-cta","data-act":"confirm",style:{marginTop:16},onClick:commit}, gbTxt("gb_add_btn")))
    ));
}
