/* Pregúntame: aquí queda lo que Inicio necesita (el botón, la foto de sus cifras y quien abre la hoja). La hoja y sus
   respuestas van en src/lazy/ayuda.js → public/ayuda.js, fuera del index desde el 23/12/2026. */
const HELP_ACTION_LABELS={cash:"help_open_cash",accounts:"help_open_accounts",goals:"help_open_goals",debts:"help_open_debts",banks:"help_open_banks",expenses:"help_open_expenses",history:"help_open_history",receipts:"help_open_receipts",settings:"settings"};
/* Pregúntame reutiliza el resumen financiero puro: pendiente = fixed+deudas no
   cobrados del mes (misma regla que totals.pendingThisMonth), no nº de bancos. */
function helpSnap(state, totals){
  state=state||{}; totals=totals||{};
  // Si el resumen falla, lo que queda no se sabe: NaN, no «te quedan 0 €».
  var budAmt=0, spent=NaN, rem=NaN;
  try{
    if(typeof dashboardBudgetStats==="function"){
      var bud=dashboardBudgetStats(state);
      budAmt=bud.budget!=null?bud.budget:(state.budget||0);
      spent=Math.max(0, bud.against==null?0:Number(bud.against));
      rem=bud.remaining!=null?bud.remaining:(budAmt-spent);
    }else{
      budAmt=Number(state.budget)||0;
      spent=totals.spent==null?0:Number(totals.spent);
      rem=totals.remaining!=null?Number(totals.remaining):(budAmt-spent);
    }
  }catch(e){ budAmt=Number(state.budget)||0; }
  var pendN=0, pendTot=0;
  try{
    var today=totals.today||new Date().getDate();
    var cm=totals.curMonth!=null?totals.curMonth:(new Date().getMonth()+1);
    var cy=totals.curYear!=null?totals.curYear:new Date().getFullYear();
    if(typeof pendingBillsSummary==="function"){
      var pending=pendingBillsSummary(state,cm,cy,today);
      pendN=pending.count; pendTot=pending.total;
    }else if(totals.pendingThisMonth!=null){
      pendTot=Number(totals.pendingThisMonth);
      pendN=pendTot>0?1:pendTot<=0?0:null;
    }
  }catch(e2){
    // Sin resumen ni total no se sabe si queda algo: `null`, no «cero recibos».
    pendTot=totals.pendingThisMonth==null?null:Number(totals.pendingThisMonth);
    pendN=pendTot==null?null:pendTot>0?1:pendTot<=0?0:null;
  }
  var bals={}, balsCount={};
  try{
    var shownOpts={
      injTR:totals.injTR||0,
      spentByBank:totals.spentByBank||{},
      paidNetByBank:totals.paidNetByBank||{},
      roundup:totals.roundupThisMonth||0,
      monthlyInvest:totals.monthlyInvestThisMonth||0
    };
    (state.accounts||[]).forEach(function(a){
      if(!a||!a.ent) return;
      balsCount[a.ent]=(balsCount[a.ent]||0)+1;
      // Misma cifra que la fila de Cartera (no a.bal / dynBal inexistente).
      var shown=typeof saldoCuentaMostrada==="function"
        ? saldoCuentaMostrada(a, shownOpts)
        : (Number(a.value)||0);
      bals[a.ent]=(bals[a.ent]||0)+shown;
    });
  }catch(e3){
    bals=Object.assign({},totals.bankBal||{});
  }
  var fixedAcc=(state.accounts||[]).find(function(a){ return typeof accFixed==="function"&&accFixed(a); });
  // La proyección solo se atribuye a la cuenta marcada para recibos; sin ella no se adivina banco.
  var mainKey=(fixedAcc&&fixedAcc.ent)||null;
  var mainLabel=mainKey;
  try{ if(mainKey&&typeof entOf==="function") mainLabel=(entOf(mainKey).label)||mainKey; }catch(e4){}
  var projected=mainKey&&totals.projectedByBank&&isFinite(Number(totals.projectedByBank[mainKey]))
    ? Number(totals.projectedByBank[mainKey]) : null;
  // Una cuenta de ese banco sin leer entra en la previsión como cero: no se sabe cómo acaba el mes.
  var mainSinLeer=!!mainKey&&typeof cuentaSinLeer==="function"
    &&(state.accounts||[]).some(function(a){ return a&&a.ent===mainKey&&cuentaSinLeer(a); });
  // Los recibos que faltan están cubiertos solo si se sabe el saldo de TODOS los bancos que los pagan y en ninguno falta (Plan, «¿Te llega?»).
  var apartado=false;
  try{ apartado=pendTot>0&&planRecibosBancos(totals,planChargesMonth(state,cm,cy,today),null).every(function(b){ return b.known&&b.min>=0; }); }catch(e5){}
  return {
    apartado:apartado,
    budget:budAmt, spent:spent, remaining:rem,
    pendingCount:pendN, pendingTotal:pendTot,
    mainProjected:projected,
    mainBank:mainLabel||"",
    mainSinLeer:mainSinLeer,
    balances:bals,
    balanceCounts:balsCount,
    sinLeer:totals.sinLeer
  };
}
// Lo de AHORA, no lo del momento en que se abrió la hoja: con ella abierta puede entrar una lectura del banco y daba la cifra vieja.
// `conLimite`: hay un límite puesto, aunque esté todo apartado y el que queda sea 0.
function helpSnapAhora(snap){
  const s=MC_ASIST.st&&MC_ASIST.st.current;
  return s&&MC_ASIST.tt?Object.assign(helpSnap(s,MC_ASIST.tt),{conLimite:s.budget>0}):snap;
}
function helpOpenDetail(state, totals, onConsent){
  state=state||{};
  return {
    simple:!!(state.settings&&state.settings.simpleMode),
    hasCash:(state.accounts||[]).some(function(a){ return typeof isEfectivoEnt==="function"?isEfectivoEnt(a):a.ent==="efectivo"; }),
    helpAiOk:!!(state.settings&&state.settings.helpAiOk),
    helpAiAsked:!!(state.settings&&state.settings.helpAiAsked),
    onConsent:onConsent,
    // Si la hoja tarda en llegar, lo mismo con lo que hay entonces.
    alDia:function(){ return helpOpenDetail(MC_ASIST.st.current, MC_ASIST.tt, onConsent); },
    snap:helpSnap(state, totals)
  };
}
/* ÓRDENES (#938): el intérprete y su ejecutor van en public/asistente.js, fuera del bundle, y se
   piden al preguntar (precacheado: vale sin conexión). Si no llega a tiempo, contesta la ayuda.
   App deja aquí el estado vivo y `set`; Gastos, `setCat` y la tarjeta de traspaso. */
var MC_ASIST={};
function asistPide(text, ui){
  if(!MC_ASIST.carga) MC_ASIST.carga=new Promise(function(ok){
    var s=document.createElement("script");
    s.onload=ok;
    s.onerror=function(){ MC_ASIST.carga=null; s.remove(); ok(); };
    s.src="asistente.js";
    mcSuyo(s.src,function(){ document.head.appendChild(s); },s.onerror);
  });
  return Promise.race([MC_ASIST.carga,new Promise(function(ok){ setTimeout(ok,1500); })]).then(function(){
    return !!(MC_ASIST.api&&ui.vivo()&&MC_ASIST.api.responde(text,ui));
  }).catch(function(){ return false; });
}

/* El botón de Inicio que abre «Pregúntame». Dentro va la figura de la pantalla de carga (`#mc-load`, shell.html),
   pieza por pieza: la voltereta acaba justo encima de esta y public/ardilla.js las mueve por su clase. */
function ArdillaBoton({onClick}){
  const ref=React.useRef(null);
  React.useEffect(function(){
    let fin=null;
    const vive=function(){ if(!fin&&window.mcArdilla) fin=mcArdilla.vive(ref.current); };
    vive();
    window.addEventListener("mc-ardilla",vive); // el motor va en su fichero y puede llegar después que el botón
    return function(){ window.removeEventListener("mc-ardilla",vive); if(fin) fin(); };
  },[]);
  return React.createElement("button",{ref:ref,className:"ardilla","aria-label":t("help_title"),onClick:onClick,
    // El chat se pide al poner el dedo, no al arrancar: el arranque no paga lo que quizá no se abra.
    onPointerDown:function(){ trozoCarga("chat.js","ChatArdilla").catch(function(){}); }},
    React.createElement("span",{className:"ard"}, React.createElement("span",{className:"ard-salto"},
      React.createElement("span",{className:"ard-hueco"}, React.createElement("span",{className:"ard-cola"}, React.createElement("span",{className:"ard-mece"},
        React.createElement("img",{alt:"",decoding:"sync",src:"ardilla-cola.webp"})))),
      React.createElement("img",{className:"ard-cuerpo",alt:"",decoding:"sync",src:"ardilla-cuerpo.webp"}),
      React.createElement("i",{className:"ard-ojo"}), React.createElement("i",{className:"ard-comp"}))));
}

function HelpHost(){
  const [open,setOpen]=React.useState(false);
  const [ctx,setCtx]=React.useState({simple:false,hiddenTabs:[],hasCash:true,snap:{},helpAiOk:false,helpAiAsked:false,onConsent:null});
  const [online,setOnline]=React.useState(true);
  const triggerRef=React.useRef(null);
  React.useEffect(function(){
    let ultimo=null; // el toque que está esperando
    const onOpen=function(e){
      const boton=document.activeElement;
      const chat=function(){ return typeof window.ChatArdilla==="function"; };
      const pide=function(){
        if(ultimo) ultimo.fin(); // dos toques: manda el último, y el primero no deja su «atrás» puesto
        /* Son dos ficheros: la hoja (ayuda.js), sin la que no hay nada que abrir, y el chat, al que se espera poco: si no llega, la hoja
           de siempre. Se piden a la vez; con los dos ya cargados abre en el mismo toque. */
        const trae=chat()?null:Promise.race([trozoCarga("chat.js","ChatArdilla"),new Promise(function(ok){ setTimeout(ok,900); })]).catch(function(){});
        /* «Atrás» mientras se espera es arrepentirse: gasta esta entrada y no abre. Sin ella salía de la app y la hoja se abría detrás.
           Va antes de `trozoToque`, que la toma como parte del sitio: si deja de ser la de arriba, `sigue()` ya dice que no. */
        const abajo=_mcBackStack.length>0;
        const espera=trae||typeof window.HelpAssistant!=="function"?_mcBackAdd(function(){ if(ultimo) ultimo.fin(); }):null;
        const abre=function(yo,tarde){
          const ya=function(){ yo.fin(); muestra((tarde||trae)&&e.detail&&e.detail.alDia&&MC_ASIST.st?e.detail.alDia():(e&&e.detail)||{},boton,chat()); };
          if(!trae) return ya();
          trae.then(function(){ if(yo.sigue()) ya(); else yo.fin(); });
        };
        const prepara=function(yo){
          const fin=yo.fin;
          ultimo=yo; yo.abajo=abajo;
          yo.fin=function(){ if(ultimo===yo) ultimo=null; _mcBackDrop(espera); fin(); };
        };
        trozoToque("ayuda.js","HelpAssistant",abre,function(yo){
          yo.fin();
          askConfirm({title:t("err_offline"),cancel:t("au_close"),ok:t("help_try_again")}).then(function(otra){ if(otra) setTimeout(pide,0); });
        },prepara);
      };
      pide();
    };
    const muestra=function(d,boton,chat){
      triggerRef.current=boton;
      setCtx({
        simple:!!d.simple,
        hiddenTabs:Array.isArray(d.hiddenTabs)?d.hiddenTabs:[],
        hasCash:d.hasCash!==false,
        snap:d.snap&&typeof d.snap==="object"?d.snap:{},
        helpAiOk:!!d.helpAiOk,
        helpAiAsked:!!d.helpAiAsked,
        onConsent:typeof d.onConsent==="function"?d.onConsent:null,
        chat:chat
      });
      setOpen(true);
    };
    const onNet=function(){ if(navigator.onLine!==false) setOnline(true); else redViva().then(function(ok){ setOnline(!!ok); }); };
    window.addEventListener("mc-open-help", onOpen);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    try{ if(navigator.onLine===false) onNet(); }catch(e){}
    return function(){
      window.removeEventListener("mc-open-help", onOpen);
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
    };
  },[]);
  // Está montado desde que se entra: aprovecha para dejar leídas también las piezas sueltas de otras pantallas.
  useEffect(function(){ trozosCalienta([["ayuda.js","HelpAssistant"],["proyeccion.js","Projection"],["informe.js","informeMes"]]); },[]);
  if(!open) return React.createElement(EsperaToque,null);
  const signedIn=!!(typeof window!=="undefined"&&window.__mcEmail);
  const navigate=function(id){
    try{
      if(id==="cash"){
        var fab=document.querySelector('.botnav-fab[data-tour="apuntar"]');
        if(!fab) return;
        window.__mcApuntarCash=true;
        fab.click();
        return;
      }
      if(id==="expenses"){ var g=document.querySelector('.botnav-tab[data-tour="gastos"]'); if(g){ React.startTransition(gastosVeMovs); g.click(); } return; }
      if(id==="accounts"){ var c=document.querySelector('.botnav-tab[data-tour="cartera"]'); if(c) c.click(); return; }
      if(id==="goals"||id==="debts"||id==="receipts"){
        var ptab=document.querySelector('.botnav-tab[data-tour="plan"]');
        if(ptab) ptab.click();
        var frames=0;
        var openSegment=function(){
          try{
            var segId=id==="receipts"?"recibos":(id==="debts"?"deudas":"metas");
            var buttons=document.querySelectorAll('.page-live .v4-seg-btn[data-seg="'+segId+'"], .v4-seg-btn[data-seg="'+segId+'"]');
            if(buttons.length){ buttons[0].click(); return; }
          }catch(e){}
          frames++;
          if(frames<36) requestAnimationFrame(openSegment);
        };
        requestAnimationFrame(openSegment);
        return;
      }
      if(id==="banks"){ window.dispatchEvent(new CustomEvent("mc-open-banks",{detail:{focus:null}})); return; }
      if(id==="history"){
        window.dispatchEvent(new CustomEvent("mc-open-settings"));
        setTimeout(function(){ try{ window.dispatchEvent(new CustomEvent("mc-open-history")); }catch(e){} }, 80);
        return;
      }
      if(id==="settings"){ window.dispatchEvent(new CustomEvent("mc-open-settings")); }
    }catch(e){}
  };
  /* Cierre: useBackClose hace history.back con _mcIgnorePop (el popstate no sirve
     para saber cuándo abrir OTRO overlay). Botnav basta con 2 rAF; bancos/ajustes
     esperan a que baje _mcIgnorePop (tope 400 ms). */
  const afterClose=function(then, waitHistory){
    setOpen(false);
    if(!waitHistory){
      requestAnimationFrame(function(){ requestAnimationFrame(then); });
      return;
    }
    var done=false, n=0;
    var finish=function(){
      if(done) return; done=true; clearInterval(iv); then();
    };
    var iv=setInterval(function(){
      n++;
      try{ if(!_mcIgnorePop||n>20) finish(); }catch(e){ finish(); }
    }, 20);
  };
  const closeAndRestore=function(){
    var el=triggerRef.current;
    setOpen(false);
    requestAnimationFrame(function(){ if(el&&document.contains(el)&&el.focus) el.focus({preventScroll:true}); });
  };
  // `ctx` ya viene saneado de `onOpen`: no se repasa otra vez al pintar.
  return React.createElement(PuertaTrozo,{src:"ayuda.js",comp:"HelpAssistant",p:Object.assign({},ctx,{
    onClose:closeAndRestore,
    online:online, signedIn:signedIn,
    onAction:function(id){
      if(!Object.prototype.hasOwnProperty.call(HELP_ACTION_LABELS,id)) return;
      var overlay=id==="banks"||id==="history"||id==="settings";
      afterClose(function(){ navigate(id); }, overlay);
    }
  })});
}
