/* Pregúntame: una pregunta → una frase + un botón. Cifras solo en el móvil.
   Destinos cerrados; la Edge (si se activa) solo elige ids/cue, nunca prosa ni dinero. */
const HELP_TOPICS=[
  {id:"cash",title:"help_cash",body:"help_cash_body",cue:"help_cue_cash",actions:["cash","accounts"]},
  {id:"goals",title:"help_goals",body:"help_goals_body",cue:"help_cue_goals",actions:["goals","debts"]},
  {id:"debts",title:"help_debts",body:"help_debts_body",cue:"help_cue_debts",actions:["debts","goals"]},
  {id:"banks",title:"help_banks",body:"help_banks_body",cue:"help_cue_banks",actions:["banks","expenses"]},
  {id:"history",title:"help_history",body:"help_history_body",cue:"help_cue_history",actions:["history","banks"]},
  {id:"categories",title:"help_categories",body:"help_categories_body",cue:"help_cue_categories",actions:["expenses"]},
  {id:"receipts",title:"help_receipts",body:"help_receipts_body",cue:"help_cue_receipts",actions:["receipts","banks"]}
];
const HELP_ACTION_LABELS={cash:"help_open_cash",accounts:"help_open_accounts",goals:"help_open_goals",debts:"help_open_debts",banks:"help_open_banks",expenses:"help_open_expenses",history:"help_open_history",receipts:"help_open_receipts",settings:"settings"};
const HELP_CUES=["help_cue_cash","help_cue_cash_add","help_cue_goals","help_cue_goals_simple","help_cue_debts","help_cue_banks","help_cue_history","help_cue_categories","help_cue_receipts","help_cue_budget_left","help_cue_budget_none","help_cue_budget_over","help_cue_budget_unknown","help_cue_next_bills","help_cue_next_bills_one","help_cue_next_bills_amount","help_cue_next_bills_none","help_cue_next_bills_unknown","help_cue_end_ok","help_cue_end_warn","help_cue_end_unknown","help_cue_clarify","help_cue_balance","help_cue_balance_miss","help_cue_balance_many"];
const HELP_INTENTS=["budget_left","next_bills","end_of_month","account_balance"];
/* Ents reales del catálogo (misma clave que state.accounts[].ent). */
const HELP_BANKS=["sabadell","caixabank","revolut","trade_republic","myinvestor","efectivo","other"];
const HELP_BANK_RE=[
  ["sabadell",/\bsabadell\b/],
  ["caixabank",/\b(caixa|caixabank)\b/],
  ["revolut",/\brevolut\b/],
  ["trade_republic",/\b(trade republic|traderepublic|\btr\b)\b/],
  ["myinvestor",/\bmyinvestor\b/],
  ["efectivo",/\b(efectivo|efectiu|cash)\b/]
];
function helpBankLabel(key){
  if(key==="trade_republic") return "Trade Republic";
  if(key==="caixabank") return "CaixaBank";
  if(!key||key==="other") return "";
  return key.charAt(0).toUpperCase()+key.slice(1);
}
function helpTopic(id){ return HELP_TOPICS.find(function(x){ return x.id===id; }); }
function helpNorm(q){ return String(q||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""); }
function helpLooksSecret(q){
  var s=String(q||"");
  if(/\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]){11,30}\b/i.test(s)) return true;
  if(/\b(?:\d[ -]*?){13,19}\b/.test(s)) return true;
  if(/\b(pin|cvv|cvc|password|contrasena|contraseña|clave|token)\b\s*(?:es\s+|[:=]\s*)[^\s]{3,}/i.test(s)) return true;
  if(/\b(?:sk|pk|tok)_[A-Za-z0-9_-]{12,}\b/.test(s)) return true;
  return false;
}
function helpLocalBank(question){
  var q=helpNorm(question);
  for(var i=0;i<HELP_BANK_RE.length;i++){ if(HELP_BANK_RE[i][1].test(q)) return HELP_BANK_RE[i][0]; }
  return null;
}
function helpLocalTopics(question){
  var q=helpNorm(question);
  var hits=[];
  var add=function(id,re){ if(re.test(q)) hits.push(id); };
  add("cash",/\b(efectivo|efectiu|cash|cajero|caixer|atm|billetes|monedas)\b/);
  add("categories",/\b(categoria[s]?|categoritz\w*|categoriz\w*|categoris\w*|categor[yi]\w*|mapfre|clasific\w*|classific\w*|otros|altres)\b/);
  add("history",/\b(historic\w*|history|import\w*|extracto[s]?|extracte[s]?|statement[s]?)\b/);
  add("goals",/\b(ahorr\w*|estalvi\w*|saving[s]?|save|meta[s]?|goal[s]?)\b/);
  add("debts",/\b(deuda[s]?|deute[s]?|debt[s]?|prestamo[s]?|prestec[s]?|loan[s]?|hipoteca|mortgage|cuota[s]?)\b/);
  add("receipts",/\b(recibo[s]?|rebut[s]?|bill[s]?|domicili\w*)\b/);
  add("banks",/\b(banco[s]?|banc[s]?|bank[s]?|caixa\w*|sabadell|revolut|trade republic|sincron\w*|actualiz\w*|sync\w*|no (sale|carga|aparece|llega|leyo)|missing)\b/);
  return hits.slice(0,3);
}
/* «Dónde añado el efectivo» crea/abre la cuenta; «dónde apunto una compra» sigue llevando a
   Apuntar. Las raíces son deliberadas: «apunto», «apuntar» y «compras» no pueden escaparse. */
function helpCashWantsAccounts(question){
  var q=helpNorm(question);
  if(!/\b(efectivo|efectiu|cash)\b/.test(q)) return false;
  /* `compr\w*` también casaba con «compruebo», así que consultar dónde ver el efectivo acababa
     en Apuntar. Enumeramos formas de compra y dejamos las raíces flexibles solo donde no hay esa
     colisión; las variantes «añado/meto/pongo» sí son crear o alimentar la cuenta. */
  if(/\b(apunt\w*|gast\w*|compr(?!ob|ueb)\w*|pag\w*|paid|pay\w*|sac\w*|retir\w*|treur\w*|tret\w*|record\w*|spend\w*|spent|purchas\w*|expens\w*|bought|buy\w*|despes\w*|withdr[ae]w\w*|cajero|caixer|atm|billete|moneda)\b/.test(q)) return false;
  return /\b(donde|where|on|anad\w*|afeg\w*|agreg\w*|crea\w*|add\w*|cuenta|account|pon\w*|met\w*|tenir|tener)\b/.test(q);
}
function helpPrimaryForTopic(topicId, question){
  var item=helpTopic(topicId);
  if(!item) return null;
  if(topicId==="cash"&&helpCashWantsAccounts(question)) return "accounts";
  return item.actions[0];
}
function helpCueForCashQuestion(question){
  return helpCashWantsAccounts(question)?"help_cue_cash_add":"help_cue_cash";
}
function helpLocalIntent(question){
  var q=helpNorm(question);
  // «¿cómo cambio el presupuesto?» es guía, no cifra (P2 Claude 16/9).
  if(/\b(como|how)\b/.test(q) && /\b(presupuesto|pressupost|budget|recibo|rebut|bill|meta|goal|deuda|deute|debt)\b/.test(q))
    return null;
  if(/\b(cuanto|quant|how much)\b/.test(q) && /\b(queda|remain|left|presupuesto|pressupost|budget)\b/.test(q))
    return "budget_left";
  if(/\b(me queda|em queda)\b/.test(q) && /\b(mes|month|presupuesto|budget)\b/.test(q)
    && !/\b(cuota|recibo|rebut|deuda|deute|bill|debt)\b/.test(q))
    return "budget_left";
  if(/\b(que recibos|quins? rebuts?|what bills|recibos.*falt|rebuts.*falt|proximos cargos|propers carrecs)\b/.test(q)
    || /\b(recibo|rebut|bill)\b/.test(q) && /\b(falt|pend|queda|next)\b/.test(q))
    return "next_bills";
  if(/\b(llego|arribo|fin de mes|fi de mes|end of (the )?month|llegare)\b/.test(q))
    return "end_of_month";
  if(/\b(cuanto (tengo|hay)|quant (tinc|hi ha)|how much.*(have|in)|saldo|balance)\b/.test(q) && helpLocalBank(question))
    return "account_balance";
  return null;
}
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
    snap:helpSnap(state, totals)
  };
}
function helpValidatedTopics(value){
  if(!Array.isArray(value)||value.length>3||value.some(function(id){ return typeof id!=="string"||!helpTopic(id); })) return [];
  return value.filter(function(id,i){ return typeof id==="string"&&helpTopic(id)&&value.indexOf(id)===i; });
}
function helpValidatedCue(value){
  return (typeof value==="string"&&HELP_CUES.indexOf(value)>=0)?value:null;
}
function helpCueForTopic(topicId, value){
  var item=helpTopic(topicId);
  if(!item) return null;
  // El proveedor solo clasifica: la frase siempre queda ligada al tema local elegido.
  var cue=helpValidatedCue(value);
  if(cue&&cue!==item.cue) cue=null;
  return cue||item.cue;
}
function helpAnswerFromSnap(intent, snap, bank){
  snap=snap||{};
  if(intent==="budget_left"){
    var bud=snap.budget==null?0:Number(snap.budget);
    var rem=snap.remaining!=null?Number(snap.remaining):(bud-(snap.spent==null?0:Number(snap.spent)));
    if(bud<=0&&!snap.conLimite) return {cue:"help_cue_budget_none",action:"expenses",vars:null};
    // Decía «Te quedan NaN €» (auditoría, 13/12/2026).
    if(!isFinite(bud)||!isFinite(rem)) return {cue:"help_cue_budget_unknown",action:"expenses",vars:{x:"—"}};
    if(rem< -0.005) return {cue:"help_cue_budget_over",action:"expenses",vars:{x:Math.abs(rem),money:true}};
    return {cue:"help_cue_budget_left",action:"expenses",vars:{x:Math.max(0,rem),b:bud,money:true}};
  }
  if(intent==="next_bills"){
    var n=snap.pendingCount==null?null:(Number(snap.pendingCount)||0);
    var tot=snap.pendingTotal==null?NaN:Number(snap.pendingTotal);
    // Un total que no es un número no son cero euros: decía «2 recibos por 0 €» (revisión de s22, 13/12/2026).
    if(!isFinite(tot)&&n!==0) return {cue:"help_cue_next_bills_unknown",action:"receipts",vars:{n:n==null?"—":n,x:"—"}};
    if(!(tot>0)&&!(n>0)) return {cue:"help_cue_next_bills_none",action:"receipts",vars:null};
    if(!(n>0)) return {cue:"help_cue_next_bills_amount",action:"receipts",vars:{x:tot,moneyX:true}};
    if(n===1) return {cue:"help_cue_next_bills_one",action:"receipts",vars:{n:1,x:tot,moneyX:true}};
    return {cue:"help_cue_next_bills",action:"receipts",vars:{n:n,x:tot,moneyX:true}};
  }
  if(intent==="end_of_month"){
    var proj=snap.mainProjected;
    var bankName=snap.mainBank||"";
    // Decía «Ojo: Sabadell acabaría en -300 €». La frase es la de `saldosFaltaTexto`.
    if(snap.mainSinLeer) return {cue:"v42_net_falta",action:"accounts",vars:{bank:bankName}};
    if(proj==null||!isFinite(Number(proj))) return {cue:"help_cue_end_unknown",action:"receipts",vars:null};
    var ok=Number(proj)>=0;
    return {cue:ok?"help_cue_end_ok":"help_cue_end_warn",action:"receipts",vars:{x:Number(proj),bank:bankName,money:true,aprox:true}};
  }
  if(intent==="account_balance"){
    var bals=snap.balances||{};
    var counts=snap.balanceCounts||{};
    var key=bank&&HELP_BANKS.indexOf(bank)>=0?bank:null;
    if(!key||key==="other") return {cue:"help_cue_balance_miss",action:"accounts",vars:null};
    var label=helpBankLabel(key);
    // El banco no ha dado su saldo: decía «En Sabadell tienes 0,00 €».
    if((snap.sinLeer||[]).some(function(b){ return b.ent===key; }))
      return {cue:"v42_net_falta",action:"accounts",vars:{bank:label}};
    if((counts[key]||0)>1)
      return {cue:"help_cue_balance_many",action:"accounts",vars:{bank:label,n:String(counts[key])}};
    if(bals[key]==null||!isFinite(Number(bals[key])))
      return {cue:"help_cue_balance_miss",action:"accounts",vars:null};
    return {cue:"help_cue_balance",action:"accounts",vars:{bank:label,x:Number(bals[key]),moneyX:true}};
  }
  return null;
}
function helpFormatVars(vars){
  if(!vars) return null;
  var out={};
  Object.keys(vars).forEach(function(k){
    if(k==="money"||k==="moneyX"||k==="aprox") return;
    var v=vars[k];
    // El mismo formato que Inicio: decía «290 €» con 289,80 € a la vista detrás de la hoja. Solo se
    // redondea cómo acabará el mes, que es una previsión y así lo dice la frase («unos…»).
    if((vars.money&&(k==="x"||k==="b"))||(vars.moneyX&&k==="x")) out[k]=vars.aprox?eur0(v):cycleMoney(v);
    else out[k]=String(v);
  });
  return out;
}
function helpPhrase(cue, vars){
  if(!cue) return "";
  var raw=t(cue);
  if(!vars) return raw;
  return String(raw).replace(/\{(\w+)\}/g,function(_,k){ return vars[k]!=null?String(vars[k]):""; });
}
function helpStepLines(topicId){
  var item=helpTopic(topicId);
  if(!item) return [];
  /* Una beta llegó a pintar el separador como «/n». Normalizamos también packs de idioma ya
     cacheados y devolvemos tres instrucciones cortas, no un párrafo dentro de otro párrafo. */
  return String(t(item.body)||"").replace(/[\\/]n/g,"\n").split(/\n+/).map(function(x){ return x.trim(); }).filter(Boolean).slice(0,3);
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
    document.head.appendChild(s);
  });
  return Promise.race([MC_ASIST.carga,new Promise(function(ok){ setTimeout(ok,1500); })]).then(function(){
    return !!(MC_ASIST.api&&ui.vivo()&&MC_ASIST.api.responde(text,ui));
  }).catch(function(){ return false; });
}

function HelpAssistant({onClose,onAction,onConsent,online,signedIn,simple,hiddenTabs,hasCash,snap,helpAiOk,helpAiAsked,chat}){
  const [question,setQuestion]=useState("");
  const [asked,setAsked]=useState("");
  const [answer,setAnswer]=useState(null); /* {phrase, action, topicIds, stepsId, low, extra} */
  const [busy,setBusy]=useState(false);
  const [stepsOpen,setStepsOpen]=useState(false);
  const [consentOpen,setConsentOpen]=useState(false);
  const [remoteOk,setRemoteOk]=useState(!!helpAiOk);
  const [remoteAsked,setRemoteAsked]=useState(!!helpAiAsked);
  const [remoteTried,setRemoteTried]=useState(false);
  const [remoteNotice,setRemoteNotice]=useState(null);
  const [kbPad,setKbPad]=useState(0), [vvAlto,setVvAlto]=useState(0);
  const requestRef=useRef(0);
  const dialogRef=useRef(null);
  const swipe=useSheetSwipe(true, onClose);
  const requestClose=function(){ swipe.close(onClose); };
  useBackClose(true, requestClose);
  useEffect(function(){
    var root=dialogRef.current;
    if(!root) return undefined;
    // Abrir con el textarea enfocado levantaba el teclado y tapaba toda la explicación antes de
    // poder leerla. El diálogo conserva foco accesible en Volver; el teclado nace al tocar la caja.
    var first=root.querySelector('[data-act="back"]');
    if(first) first.focus({preventScroll:true});
    var keys=function(e){
      // Con una tarjeta encima, Escape y Tab son suyos: cerraba también esta hoja.
      if(document.documentElement.classList.contains("ask-open")) return;
      if(e.key==="Escape"){ e.preventDefault(); requestClose(); return; }
      if(e.key!=="Tab") return;
      if(!mcTabTrap(e,root)) e.preventDefault();
    };
    document.addEventListener("keydown",keys);
    return function(){ document.removeEventListener("keydown",keys); };
  },[]);
  /* El teclado móvil reduce visualViewport: recolocamos la hoja encima, no debajo. */
  useEffect(function(){
    var sync=function(){
      try{
        var vv=window.visualViewport;
        if(!vv){ setKbPad(0); return; }
        var pad=Math.max(0, window.innerHeight-(vv.height+vv.offsetTop));
        setKbPad(pad>24?Math.round(pad):0); setVvAlto(Math.round(vv.height));
      }catch(e){ setKbPad(0); }
    };
    sync();
    if(window.visualViewport){
      window.visualViewport.addEventListener("resize",sync);
      window.visualViewport.addEventListener("scroll",sync);
    }
    window.addEventListener("resize",sync);
    return function(){
      if(window.visualViewport){
        window.visualViewport.removeEventListener("resize",sync);
        window.visualViewport.removeEventListener("scroll",sync);
      }
      window.removeEventListener("resize",sync);
    };
  },[]);

  // Cerrada la hoja, una respuesta que llega tarde no puede abrir ninguna tarjeta.
  useEffect(function(){ return function(){ requestRef.current++; }; },[]);

  const paintLocal=function(text){
    if(helpLooksSecret(text)){
      setAnswer({phrase:t("help_secret"),action:null,topicIds:[],stepsId:null,low:false});
      return;
    }
    var intent=helpLocalIntent(text);
    if(intent){
      var built=helpAnswerFromSnap(intent, helpSnapAhora(snap), helpLocalBank(text));
      if(built){
        setAnswer({phrase:helpPhrase(built.cue, helpFormatVars(built.vars)),action:built.action,topicIds:[],stepsId:null,low:false,intent:intent});
        return;
      }
    }
    var topics=helpLocalTopics(text);
    if(topics.length===1){
      var tid=topics[0];
      var item=helpTopic(tid);
      var cue1=tid==="cash"?helpCueForCashQuestion(text)
        :((simple&&tid==="goals")?"help_cue_goals_simple":(item.cue||item.title));
      setAnswer({phrase:t(cue1),action:helpPrimaryForTopic(tid,text),topicIds:topics,stepsId:tid,low:false});
      return;
    }
    if(topics.length>1){
      setAnswer({phrase:t("help_cue_clarify"),action:null,topicIds:topics,stepsId:null,low:true});
      return;
    }
    setAnswer({phrase:t("help_unknown"),action:null,topicIds:[],stepsId:null,low:true});
  };

  const send=function(e){
    if(e) e.preventDefault();
    var text=question.trim(); if(!text) return;
    if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
    var id=++requestRef.current, vivo=function(){ return id===requestRef.current; };
    setBusy(false); setAsked(text); setStepsOpen(false); setRemoteTried(false); setRemoteNotice(null);
    if(helpLooksSecret(text)){ paintLocal(text); return; }
    setBusy(true);
    asistPide(text,{vivo:vivo,pinta:function(a){ if(vivo()) setAnswer(a); }}).then(function(suya){
      if(!vivo()) return;
      setBusy(false);
      if(!suya) paintLocal(text);
    });
    // OpenAI es opcional: solo con consentimiento, sesión y una duda local poco clara.
  };
  const askOnline=async function(forceOk){
    if(busy||!online||!signedIn||!cloud.enabled()||!(remoteOk||forceOk)||!asked) return;
    if(helpLooksSecret(asked)) return;
    var id=++requestRef.current; setRemoteTried(true); setBusy(true); setRemoteNotice(null);
    var timer;
    try{
      var result=await Promise.race([cloud.askHelp(asked,CURLANG),new Promise(function(resolve,reject){ timer=setTimeout(function(){ reject(new Error("timeout")); },20000); })]);
      if(id!==requestRef.current) return;
      if(!result||result.ok===false){
        setRemoteNotice(result&&result.error==="limited"?"help_limited":"help_unavailable");
        return;
      }
      var selected=helpValidatedTopics(result&&result.topics);
      var intent=(result&&HELP_INTENTS.indexOf(result.intent)>=0)?result.intent:null;
      var bank=(result&&HELP_BANKS.indexOf(result.bank)>=0)?result.bank:helpLocalBank(asked);
      if(intent){
        var built=helpAnswerFromSnap(intent, helpSnapAhora(snap), bank);
        if(built){ setAnswer({phrase:helpPhrase(built.cue, helpFormatVars(built.vars)),action:built.action,topicIds:[],stepsId:null,low:result.confidence==="low",intent:intent}); return; }
      }
      if(selected.length){
        var topId=selected[0];
        var cue=topId==="cash"?helpCueForCashQuestion(asked):helpCueForTopic(topId,result&&result.cue);
        setAnswer({phrase:t(cue),action:helpPrimaryForTopic(topId,asked),topicIds:selected,stepsId:topId,low:result.confidence==="low"});
      } else {
        setAnswer({phrase:t("help_unknown"),action:null,topicIds:[],stepsId:null,low:true});
      }
    }catch(err){
      if(id===requestRef.current) setRemoteNotice("help_unavailable");
    }finally{ clearTimeout(timer); if(id===requestRef.current) setBusy(false); }
  };
  const chooseTopic=function(tid,sourceQuestion){
    var item=helpTopic(tid); if(!item) return;
    var source=sourceQuestion!=null?sourceQuestion:(asked||question);
    var cueT=tid==="cash"?helpCueForCashQuestion(source)
      :((simple&&tid==="goals")?"help_cue_goals_simple":(item.cue||item.title));
    setAnswer({phrase:t(cueT),action:helpPrimaryForTopic(tid,source),topicIds:[tid],stepsId:tid,low:false});
    setStepsOpen(false);
  };
  const runAction=function(id){
    swipe.close(function(){ onAction(id); });
  };
  const primaryAction=answer&&answer.action;
  const primaryBlocked=primaryAction&&((simple&&(primaryAction==="goals"||primaryAction==="debts"))||(["expenses","accounts","goals","debts","receipts"].indexOf(primaryAction)>=0&&(hiddenTabs||[]).indexOf(primaryAction==="expenses"?"gastos":primaryAction==="accounts"?"cartera":"plan")>=0));
  const ctaId=primaryBlocked?"settings":(primaryAction==="cash"&&!hasCash?"accounts":primaryAction);
  const ctaLabel=primaryBlocked?"help_show_settings":(ctaId==="accounts"&&primaryAction==="cash"&&!hasCash?"help_create_cash":HELP_ACTION_LABELS[ctaId]);
  /* `100dvh - teclado` llevaba el borde superior a 0: en Android el título quedaba debajo de la
     barra de estado. Reservar safe-top evita el recorte; no interpolamos cada resize del teclado,
     porque perseguir una visualViewport animada con otra transición producía el rebote duro.
     Las dos medidas van partidas por `--zoom`: son px de pantalla y la hoja vive dentro del body con el zoom del
     tamaño de letra. Sin partir, con letra Pequeña subía 275 px de los 299 del teclado y «Preguntar» salía cortado;
     con Grande y Enorme subía de más (23/12/2026). */
  const sheetStyle=kbPad?{maxHeight:"calc(("+vvAlto+"px - var(--safe-top) - 8px) / var(--zoom,1))",marginBottom:"calc("+kbPad+"px / var(--zoom,1))"}:null;

  const estadoIA=remoteOk && React.createElement("p",{className:"hint aely-help-remote-status","data-testid":"help-remote-status"}, t("help_remote_status_on"));
  const respuesta=answer && React.createElement("div",{className:"aely-help-answer",role:"status","aria-live":"polite"},
      // Solo con algo que proponer: encima de «No lo tengo claro» se contradecían.
      answer.low && (answer.intent||answer.topicIds.length>0) && React.createElement("div",{className:"hint"}, t("help_maybe")),
      React.createElement("p",{className:"aely-help-phrase"}, answer.phrase),
      answer.extra||null,
      ctaId && React.createElement("button",{type:"button",className:"btn btn-ghost aely-help-cta","data-testid":"help-cta",onClick:function(){ runAction(ctaId); }},
        t(ctaLabel)),
      answer.stepsId && React.createElement("button",{type:"button",className:"v4-link-mini",style:{marginTop:8},onClick:function(){ setStepsOpen(function(v){ return !v; }); }},
        stepsOpen?t("help_steps_hide"):t("help_steps_show")),
      stepsOpen && answer.stepsId && React.createElement("ol",{className:"hint aely-help-steps","data-testid":"help-steps"},
        helpStepLines(answer.stepsId).map(function(line,i){ return React.createElement("li",{key:i},line); })),
      answer.topicIds && answer.topicIds.length>1 && React.createElement("div",{className:"aely-help-topics",style:{marginTop:10}},
        answer.topicIds.map(function(tid){
          return React.createElement("button",{key:tid,type:"button",className:"rchip aely-help-topic",onClick:function(){ chooseTopic(tid,asked); }}, t(helpTopic(tid).title));
        })),
      answer.low && React.createElement("div",{className:"aely-help-topics",style:{marginTop:10}},
        HELP_TOPICS.slice(0,4).map(function(x){
          return React.createElement("button",{key:x.id,type:"button",className:"rchip aely-help-topic",onClick:function(){ chooseTopic(x.id,asked); }}, t(x.title));
        })),
      online && signedIn && cloud.enabled() && asked && answer.low && remoteOk && React.createElement("button",{type:"button",className:"btn btn-ghost",style:{marginTop:8},disabled:busy,onClick:function(){ askOnline(false); }}, t(remoteTried?"help_try_again":"help_remote_try")),
      online && signedIn && cloud.enabled() && asked && answer.low && !remoteOk && !remoteAsked && React.createElement("button",{type:"button",className:"btn btn-ghost",style:{marginTop:8},onClick:function(){ setConsentOpen(true); }}, t("help_remote_try")),
      consentOpen && React.createElement("div",{className:"aely-help-consent"},
        React.createElement("div",{style:{fontWeight:800}},t("help_consent_title")),
        React.createElement("p",{className:"hint",style:{margin:"7px 0 0"}},t("help_consent_body")),
        React.createElement("div",{className:"ask-btns",style:{marginTop:12}},
          React.createElement("button",{type:"button",className:"btn btn-ghost",onClick:function(){ setConsentOpen(false); setRemoteAsked(true); if(onConsent) onConsent(false); }},t("help_consent_no")),
          React.createElement("button",{type:"button",className:"btn btn-primary",onClick:function(){ setConsentOpen(false); setRemoteAsked(true); setRemoteOk(true); if(onConsent) onConsent(true); askOnline(true); }},t("help_consent_yes"))))
    );
  const temaDe=function(x){ const title=t(x.title); setQuestion(title); chooseTopic(x.id,title); setAsked(title); };
  /* El chat de la ardilla (src/lazy/chat.js) pone la hoja y el hilo; lo que se contesta aquí va dentro tal cual. */
  if(chat) return React.createElement(window.ChatArdilla,{snap:snap,question:question,setQuestion:setQuestion,answer:answer,busy:busy,send:send,kb:kbPad,sheetStyle:sheetStyle,
    sheetRef:function(el){ swipe.sheetRef.current=el; dialogRef.current=el; },sheetTouch:swipe.sheetTouch,requestClose:requestClose,respuesta:respuesta,estadoIA:estadoIA,avisoIA:remoteNotice&&t(remoteNotice),temas:HELP_TOPICS,
    tema:function(x){ temaDe(x); setQuestion(""); },
    corta:function(){ requestRef.current++; setBusy(false); setAnswer(null); setStepsOpen(false); setConsentOpen(false); setRemoteNotice(null); }});

  return React.createElement("div",{className:"v4-sheet-back aely-help-back",onClick:requestClose,"data-help-kb":kbPad?"1":"0"},
    React.createElement("div",Object.assign({className:"v4-sheet aely-help-sheet","data-sheet":"help",role:"dialog","aria-modal":"true","aria-labelledby":"help-title",style:sheetStyle,ref:function(el){ swipe.sheetRef.current=el; dialogRef.current=el; },onClick:function(e){ e.stopPropagation(); }}, swipe.sheetTouch),
      React.createElement("div",{className:"v4-sheet-handle"}),
      React.createElement("div",{className:"aely-help-sheet-h"},
        React.createElement("h1",{id:"help-title",className:"serif"}, t("help_title")),
        // Es una hoja: se cierra con una X, no con el «‹» de las pantallas (auditoría de diseño 15/11).
        React.createElement("button",{type:"button",className:"aely-help-x","data-act":"back","aria-label":t("au_close"),onClick:requestClose},"✕")),
      React.createElement("div",{className:"aely-help-body v4-sheet-body"},
        React.createElement("p",{className:"hint aely-help-intro"}, t("help_intro")),
        estadoIA,
        !answer && React.createElement("div",{className:"aely-help-topics"},
          HELP_TOPICS.map(function(x){
            return React.createElement("button",{key:x.id,type:"button",className:"rchip aely-help-topic",onClick:function(){ temaDe(x); }}, t(x.title));
          })),
        respuesta,
        remoteNotice && React.createElement("div",{className:"hint aely-help-remote-note",role:"alert","aria-live":"assertive",style:{marginTop:10}},t(remoteNotice))
      ),
      React.createElement("form",{className:"aely-help-composer",onSubmit:send},
        React.createElement("textarea",{id:"help-question",className:"v4-bills-search aely-help-q",rows:2,maxLength:600,value:question,
          placeholder:t("help_placeholder"),"aria-label":t("help_question"),
          onTouchStart:function(e){ e.stopPropagation(); },onTouchMove:function(e){ e.stopPropagation(); },
          onChange:function(e){ setQuestion(e.target.value); }}),
        React.createElement("button",{type:"submit",className:"btn btn-primary aely-help-send",disabled:!question.trim()||busy}, t(busy?"help_wait":"help_send")))
    )
  );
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
  const triggerRef=React.useRef(null), toqueRef=React.useRef(0), esperaRef=React.useRef(null);
  React.useEffect(function(){
    const onOpen=function(e){
      const d=(e&&e.detail)||{};
      const sale=document.activeElement, toque=++toqueRef.current;
      if(esperaRef.current) _mcBackDrop(esperaRef.current);
      esperaRef.current=null;
      const abre=function(){ triggerRef.current=sale; setOpen(true); };
      const chat=function(){ return typeof window.ChatArdilla==="function"; };
      const listo=function(){ setCtx(function(c){ return Object.assign({},c,{chat:chat()}); }); abre(); };
      setCtx({
        simple:!!d.simple,
        hiddenTabs:Array.isArray(d.hiddenTabs)?d.hiddenTabs:[],
        hasCash:d.hasCash!==false,
        snap:d.snap&&typeof d.snap==="object"?d.snap:{},
        helpAiOk:!!d.helpAiOk,
        helpAiAsked:!!d.helpAiAsked,
        onConsent:typeof d.onConsent==="function"?d.onConsent:null,
        chat:chat()
      });
      if(chat()) return abre();
      /* El chat viene en su fichero. Si no ha llegado se le espera poco, y si no llega se abre la hoja de siempre: nunca un toque
         muerto. Solo abre si en ese rato no ha cambiado de pestaña, de pantalla ni de cartera (mismas condiciones que `trozoToque`). */
      const aqui=function(){ const b=document.querySelector(".botnav-tab.active"); return [b&&b.getAttribute("data-tour"),mcStateKey(),_mcBackStack[_mcBackStack.length-1]].concat(uid?mcDataUidDe(mcMiUid)||"":[]); };
      // «Atrás» mientras se espera es arrepentirse: gasta esta entrada y no abre. Sin ella salía de la app y la hoja se abría detrás.
      const espera=esperaRef.current=_mcBackAdd(function(){ toqueRef.current++; });
      const uid=mcDataUidDe(mcMiUid), antes=aqui();
      Promise.race([trozoCarga("chat.js","ChatArdilla"),new Promise(function(ok){ setTimeout(ok,900); })]).catch(function(){}).then(function(){
        const sigue=toque===toqueRef.current&&aqui().every(function(x,i){ return x===antes[i]; });
        _mcBackDrop(espera);
        if(sigue) listo();
      });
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
  if(!open) return null;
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
  return React.createElement(HelpAssistant,Object.assign({},ctx,{
    onClose:closeAndRestore,
    online:online, signedIn:signedIn,
    onAction:function(id){
      if(!Object.prototype.hasOwnProperty.call(HELP_ACTION_LABELS,id)) return;
      var overlay=id==="banks"||id==="history"||id==="settings";
      afterClose(function(){ navigate(id); }, overlay);
    }
  }));
}
