/* ============================================================
   PLAN › REPARTO DEL PERIODO (A dónde va tu sueldo) — motor puro
   Prototipo aprobado por el dueño: coord-notas/diseno-deudas-metas/prototipo.html.
   TODO en céntimos enteros y cada euro en UN solo trozo:
     Recibos · Deudas · Metas · Ahorro · Gastos · Libre = lo que entra.
   Respeta el mes natural y «Mi ciclo» (`repPeriodo`). Nada de esto se escribe en el estado: se
   calcula al vuelo, así que apagar el interruptor devuelve cada cifra a como estaba.
   ============================================================ */
const REP_DIAS_ENTRADA_PREVIA=120;
const repCts=function(x){ return Math.round((Number(x)||0)*100); };
const repDiasDe=function(y,m){ return new Date(y,m,0).getDate(); };
/* La ventana del periodo. Mes natural: día 1 de Madrid → día 1 siguiente. «Mi ciclo»: del cobro de la
   nómina al mismo día del mes siguiente. `meses` son los meses de calendario que toca: los recibos y
   las cuotas son de calendario, y en un ciclo caen en dos.
   Lo gastado y lo reservado llegan hasta hoy (`gastoEndMs`), no hasta ese fin: si la nómina se retrasa, el ciclo sigue
   abierto en Gastos e Inicio, y cortarlo aquí daba 100 € en el Plan y 150 en Gastos (22/12/2026). */
function repPeriodoDe(startMs, cycleStart, nowMs){
  const now=nowMs!=null?nowMs:Date.now(), hoy=madridYmdParts(now);
  if(cycleStart){
    const sy=cycleStart.getFullYear(), sm=cycleStart.getMonth()+1, sd=cycleStart.getDate();
    const em0=sm%12, ey=sy+(sm===12?1:0), em=em0+1, ed=Math.min(sd,repDiasDe(ey,em));
    const endMs=new Date(ey,em-1,ed).getTime();
    const tomorrow=new Date(now); tomorrow.setHours(24,0,0,0);
    return {cycle:true,startMs:startMs,endMs:endMs,gastoEndMs:tomorrow.getTime(),hoy:hoy,
      meses:[{y:sy,m:sm},{y:ey,m:em}],ini:{y:sy,m:sm,d:sd},fin:{y:ey,m:em,d:ed}};
  }
  const p=madridYmdParts(startMs+12*3600000), endMs=inicioDeMesMs(startMs+35*864e5);
  return {cycle:false,startMs:startMs,endMs:endMs,gastoEndMs:endMs,hoy:hoy,meses:[{y:p.y,m:p.m}],ini:null,fin:null,y:p.y,m:p.m};
}
function repPeriodo(state, nowMs){
  const now=nowMs!=null?nowMs:Date.now();
  const payday=state&&state.settings&&state.settings.budgetCycle?budgetPaydayOf(state,now):null;
  return payday?repPeriodoDe(payday.start.getTime(),payday.start,now):repPeriodoDe(inicioDeMesMs(now),null,now);
}
/* ¿Cae este cargo (año, mes 1-12, día o null) dentro del periodo? Un cargo sin día se cuenta en el
   periodo que contiene el día 1 de su mes: una sola vez por mes, nunca en dos ciclos. */
function repEnPeriodo(P, y, m, day){
  if(!P.cycle) return y===P.y && m===P.m;
  const k=function(yy,mm,dd){ return (yy*12+mm-1)*32+dd; };
  const dd=day==null?1:Math.min(day,repDiasDe(y,m));
  const v=k(y,m,dd);
  return v>=k(P.ini.y,P.ini.m,P.ini.d) && v<k(P.fin.y,P.fin.m,P.fin.d);
}
// «Hoy» de cada mes para el motor de recibos: el actual, el que ya pasó entero, o el que aún no ha llegado.
function repHoyDe(P, y, m){
  const a=y*12+m, b=P.hoy.y*12+P.hoy.m;
  return a===b?P.hoy.d:(a<b?31:0);
}
/* Lo que una deuda cuesta de TU bolsillo ese mes (céntimos): lo que sale del banco (`debtCuotaIn`) MÁS lo
   que descuentas de un recibo compartido (`deudaDescuentoMes`: ese dinero también es tuyo, solo que sale
   del banco dentro del recibo). Es la misma cifra que cuenta la fila de la deuda en Recibos («pagas 197 € + 53 €
   de Pepephone» = 250) y lo que cuenta «Queda por pagar». Restar el descuento en vez de sumarlo dejaría fuera
   del reparto dinero que sí sale (197 − 53 = 144 cuando de verdad se pagan 250). Con el recibo, que cuenta SOLO
   tu parte, cada euro queda en un solo trozo: recibo 90 € (50 tuyos) + cuota 260 € = 50 + 300. */
function repCuotaPropia(state, d, y, m, today){
  const a=repCts(debtCuotaIn(d,y,m));
  if(!(a>0)) return {cuota:0,desc:0,propia:0};
  const desc=repCts(deudaDescuentoMes(state,d,y,m,today).amt);
  return {cuota:a,desc:desc,propia:a+desc};
}
/* Los cargos del banco que SON la cuota de una deuda pero siguen sin enlazar (`cuotasDeDeudaPorMarcar`
   es la misma regla que los enlaza). No son gasto diario aunque nadie los marque: el Plan ya cuenta la
   cuota en Deudas (bug 3, 21/12/2026). Se guarda por referencia de gastos y deudas. */
const _repSinEnlazarMemo=new WeakMap();
function repCuotasSinEnlazar(state){
  const exps=(state&&state.expenses)||[];
  const k=[state&&state.debts,state&&state.cuotaNo,state&&state.cuotaAlias];
  const hit=_repSinEnlazarMemo.get(exps);
  if(hit&&hit.k.every(function(x,i){ return x===k[i]; })) return hit.m;
  const m=new Map();
  try{ (cuotasDeDeudaPorMarcar(state)||[]).forEach(function(a){ m.set(a.e,a.debtId); }); }catch(e){}
  _repSinEnlazarMemo.set(exps,{k:k,m:m});
  return m;
}
function repHayInterruptor(state){ return (state&&state.debts||[]).some(function(d){ return d&&d.restarPres===true; }); }
/* LA RESERVA DE CADA DEUDA, CALCULADA (céntimos): el interruptor «Restar del presupuesto» significa
   «mi presupuesto ya incluye esta cuota», así que en su periodo el límite de gastos baja lo que cuesta
   la cuota. NO se escribe en `reservaLog`: se deduce del plan cada vez, así apagarlo (o acabar la deuda)
   devuelve el presupuesto sin liberar nada a mano ni poder quedarse a medias. Solo la cuota (tu parte);
   el pago final no entra: no es una cuota que un presupuesto mensual vaya a incluir.
   → {total, porDeuda:{id:céntimos}} */
function reservaDeudasPeriodo(state, P){
  const out={total:0,porDeuda:{}};
  if(!repHayInterruptor(state)) return out;
  (state.debts||[]).forEach(function(d){
    if(!d||d.restarPres!==true) return;
    let c=0;
    P.meses.forEach(function(mm){
      if(!debtCuentaEnMes(d,mm.y,mm.m)) return;
      const dy=cleanDay(dayOf(d));
      if(!repEnPeriodo(P,mm.y,mm.m,dy)) return;
      c+=repCuotaPropia(state,d,mm.y,mm.m,repHoyDe(P,mm.y,mm.m)).propia;
    });
    if(c>0){ out.porDeuda[d.id]=c; out.total+=c; }
  });
  return out;
}
/* Lo que `monthBudgetStats` necesita de todo esto: los euros que restan del límite. Las cuotas sin
   enlazar las deja fuera él siempre, con o sin interruptor. Sin ningún interruptor no toca nada. */
function reservaDeudasParaPresupuesto(state, startMs, cycleStart, nowMs){
  if(!repHayInterruptor(state)) return {euros:0};
  /* Una ventana sin principio (Gastos → «Todo», que empieza en −Infinity) no es un periodo de
     presupuesto: no tiene mes del que reservar. Antes se le pedía su mes de Madrid y la app entera
     caía con «Invalid time value» (QA 4.26.272, 1/12/2026). */
  if(!isFinite(startMs)) return {euros:0};
  const P=repPeriodoDe(startMs,cycleStart||null,nowMs);
  // Solo el periodo en curso o futuro: uno ya cerrado (meses pasados, racha, imagen de mes cerrado)
  // queda como sin el interruptor, porque las deudas de HOY no dicen lo que pasó entonces.
  // El reloj es el real: `nowMs` de un mes cerrado apunta a ese mes, no a hoy.
  if(P.endMs<=Date.now()) return {euros:0};
  const r=reservaDeudasPeriodo(state,P);
  return {euros:r.total>0?r.total/100:0};
}

const REP_DEVOLUCION_RE=/\b(devolucion|devoluciones|reembolso|retrocesion|anulacion|refund|chargeback|reversal|rechazo)\b/;
const REP_CARGO_RE=/\b(recibos?|adeudos?|domiciliacion|transferencias?|transf|traspasos?)\b/;
/* La devolución de algo que Gastos no cuenta (una compra de otro banco, un recibo): el Plan tampoco lo sumó, así que ni baja
   lo gastado ni es dinero nuevo. Lo que devuelve Hacienda, una fianza o un Bizum recibido, sí entra. */
function repEsDevolucion(e){
  const x=recNorm([e.merchant,e.note,e.concept,e.obName].join(" "));
  return e.category!=="bizum"&&REP_DEVOLUCION_RE.test(x)&&(!DEVOLUCION_AJENA_RE.test(x)||REP_CARGO_RE.test(x));
}
/* Los porcentajes del reparto: enteros que SIEMPRE suman 100, repartiendo los restos a los trozos con más
   decimales. La base es lo que entra; si falta dinero, la base es lo que hay que pagar (el total asignado):
   así cada trozo es su parte del plan y nunca se ve 236 % (sobre un sueldo de 1.500 se ven 3.539 de plan).
   Lo que falta se dice aparte, también sobre ese total (faltaP), y ya va dentro de los trozos. */
function repPorcentajes(trozos, entra, total, falta){
  if(!(entra>0)) return trozos.map(function(){ return null; });
  const base=falta&&total>0?total:entra, target=100;
  const raw=trozos.map(function(x){ return x.c*100/base; }), fl=raw.map(Math.floor);
  const resto=target-fl.reduce(function(p,q){ return p+q; },0);
  raw.map(function(x,i){ return [x-fl[i],i]; }).sort(function(p,q){ return q[0]-p[0]||p[1]-q[1]; })
    .slice(0,Math.max(0,resto)).forEach(function(p){ fl[p[1]]++; });
  return fl;
}
/* EL REPARTO. `o.saldo` (euros) es lo que hay en tus cuentas; sin él no se dice si «lo cubre».
   Devuelve céntimos en todo menos `saldo`/`queda`, que también lo son (`*C`). Invariante, probada en
   test: trozos + libre = entra, al céntimo, en todos los estados. */
function planReparto(state, o){
  o=o||{};
  state=state||{};
  const P=o.periodo||repPeriodo(state,o.nowMs), now=o.nowMs!=null?o.nowMs:Date.now();
  const delSet=expenseDeletedSet(state), flows=nominaFlowsOf(state);
  const viva=function(e){ return e&&!e.possibleDup&&!e.autoGemelo&&!expenseIsTombstoned(e,delSet); };
  const sinEnlazar=repCuotasSinEnlazar(state);
  /* ---- Entra, y lo que se gastó ---- */
  let entra=0, devolucion=0, traspaso=0, nominaLlego=false, gastado=0, metaGastos={}, inversion=0, otrosDia=0; const inversionIds=[];
  // El ciclo entero, no solo su primera nómina: con varios sueldos todas van a «Entran» (21/12/2026).
  const cicloPay=P.cycle&&state.settings&&state.settings.budgetCycle?budgetPaydayOf(state,now):null;
  const cicloInc=cicloPay&&cicloPay.inc;
  const desdePrevio=P.startMs-REP_DIAS_ENTRADA_PREVIA*864e5;
  let nominaAntes=flows.length>0;
  (state.expenses||[]).forEach(function(e){
    if(!e) return;
    const ms=dateMs(e.date), neg=Number(e.amount)<0;
    if(neg&&!nominaAntes&&ms>=desdePrevio&&ms<P.startMs&&e.amount<=-200&&viva(e)&&!CAT_NEUTRAS[e.category]&&esNomina(e,flows)) nominaAntes=true;
    if(ms<P.startMs||ms>=P.gastoEndMs||!viva(e)) return;
    if(neg){
      // «Aportación pareja» (01/12/2026): dinero que entra este mes, pero nunca la nómina ni lo que Gastos netea.
      if(CAT_HOGAR_IN[e.category]){ entra+=repCts(-e.amount); return; }
      if(CAT_NEUTRAS[e.category]){ if(e.category==="traspaso") traspaso+=repCts(-e.amount); return; }
      const c=repCts(-e.amount);
      /* Los otros ingresos del día a día (`esOtroIngresoDeGastos`, la regla de Gastos) son dinero que ha entrado: van a
         «Entran» enteros y NO bajan lo gastado. Solo lo baja la devolución de una compra (`esDevolucionDeCompra`, la misma de
         `gastadoDeSumas`): así la fila Gastos es el número de Gastos e Inicio (directiva del dueño, 21/12/2026). */
      if(esOtroIngresoDeGastos(e,state,flows,P.cycle?cicloInc:null,P.cycle?(cicloPay||true):false)){
        if(esDevolucionDeCompra(e,state)){ devolucion+=c; return; }
        otrosDia+=c;
        if(e.amount<=-200&&e.category!=="bizum"&&esNomina(e,flows)) nominaLlego=true;
      }else{
        const nom=e.amount<=-200&&esNomina(e,flows);
        if(nom||!repEsDevolucion(e)) entra+=c;
        if(nom) nominaLlego=true;
      }
      return;
    }
    if(!(e.amount>0)) return;
    const b=expenseBucket(e,state), c=repCts(e.amount);
    /* UNA sola fuente con Gastos (`expenseCountsBudget`, la de `monthBudgetStats`): lo gastado del Plan es el
       MISMO número que el de Gastos. Antes sumaba también el cajón «otrobanco» (cargos de bancos que no son
       de gasto diario: recibos y cuotas que cobra ese banco), que ya van en Recibos y Deudas: se contaban
       dos veces (22/11: 814 € en Gastos y 1.527 € en el Plan). */
    if(b==="cuenta"&&expenseCountsBudget(e,state)){ if(!sinEnlazar.has(e)) gastado+=c; }
    else if(b==="meta"){ const id=metaDeGasto(e); metaGastos[id]=(metaGastos[id]||0)+c; }
    else if(b==="neutra"&&e.category==="inversion"&&recompensaDe(e)!=="saveback"){ inversion+=c; inversionIds.push(e.id); }
  });
  /* Lo devuelto que no cabe en lo gastado (una compra del periodo anterior) es dinero que ha entrado: queda en «Entran».
     Sin esto desaparecía del Plan. */
  const devolSobra=Math.max(0,devolucion-gastado);
  gastado=Math.max(0,gastado-devolucion);
  // Con nómina esperada y sin llegar, nada de % ni de Libre. Sin nómina de ninguna clase, lo que haya entrado.
  const esperaNomina=!nominaLlego&&nominaAntes;
  /* ---- Recibos (tu parte, sin deudas) ---- */
  let recC=0, recQ=0, nRec=0, nCuotasPag=0;
  P.meses.forEach(function(mm){
    const pack=planChargesMonth(state,mm.m,mm.y,repHoyDe(P,mm.y,mm.m));
    pack.pendingBills.concat(pack.paidBills).forEach(function(x){
      if(x.kind==="debt"||x.kind==="balloon"||x.kind==="transfer"||x.kind==="income"||!(x.amount>0)) return;
      if(!repEnPeriodo(P,mm.y,mm.m,x.day)) return;
      /* Pagado, cuenta lo que cobró el banco, como «Ya pagados» (`planChargeChanged`): sumando lo previsto, la
         hoja y la lista no casaban por los céntimos de cada recibo que cambia de cifra. */
      const c=repCts(x.amount+(planChargeChanged(x)?x.paidAmount-x.plannedBankAmount:0));
      recC+=c; nRec++;
      if(!x.paid) recQ+=c;
    });
  });
  /* ---- Deudas: tu parte de la cuota (banco + lo descontado de un recibo compartido) y el pago final, que es dinero que sale ---- */
  let deuC=0, deuQ=0, nDeu=0; const deudas=[];
  P.meses.forEach(function(mm){
    (state.debts||[]).forEach(function(d){
      if(!d||!debtCuentaEnMes(d,mm.y,mm.m)) return;
      const dy=cleanDay(dayOf(d));
      if(!repEnPeriodo(P,mm.y,mm.m,dy)) return;
      const hoyM=repHoyDe(P,mm.y,mm.m), q=repCuotaPropia(state,d,mm.y,mm.m,hoyM), bl=repCts(debtBalloonIn(d,mm.y,mm.m));
      if(!(q.cuota>0)&&!(bl>0)) return;
      const st=debtPaymentState(state,d,mm.y,mm.m,hoyM), pagada=!!st.paid;
      nDeu++;
      /* Lo pagado y lo que falta, con la regla de Recibos (`cuotaFaltaDe`): a trozos falta lo que no ha salido aún
         del banco, y cobrada entera cuenta lo que cobró (660,90 por 660,85). Deudas leía solo «pagada sí/no» y con
         195 cobrados decía «0,00 pagados» (cuadre de la 4.26.273). Con «Lo descuento» manda la cuota: el cargo del
         banco no lleva la parte que sale dentro del recibo. */
      const todo=q.propia+bl, pagadoC=pagada?(st.paidAmount>0&&!(q.desc>0)?repCts(st.paidAmount):todo):(st.parcial?Math.min(todo,repCts(st.parcial.pagado)):0);
      const faltaC=pagada?0:repCts(cuotaFaltaDe(todo/100,st.parcial));
      /* Pagada, el trozo es lo cobrado (`pagadoC`), no la cuota prevista: con una cuota de 120 enlazada a un cargo
         de 80 el reparto restaba 40 € que no han salido (bug 1, 21/12/2026). Con «Lo descuento», `pagadoC` ya es
         la cuota entera. */
      deuC+=pagada?pagadoC:todo;
      if(pagada) nCuotasPag++;
      deuQ+=faltaC;
      deudas.push({id:d.id,c:pagada?Math.max(0,pagadoC-bl):q.propia,finalC:bl,pagada:pagada,restar:d.restarPres===true,pagadoC:pagadoC,faltaC:faltaC,
        parcial:!pagada&&st.parcial?{pagado:st.parcial.pagado,falta:faltaC/100,cuota:todo/100}:null});
    });
  });
  const resD=reservaDeudasPeriodo(state,P);
  /* ---- Metas: lo mayor entre el ritmo previsto y lo ya movido (reservas + gastos con meta) ---- */
  const hecho={};
  let reservasC=0, despensaC=0;
  (state.reservaLog||[]).forEach(function(x){
    const ms=new Date(x&&x.date).getTime();
    if(!isFinite(ms)||ms<P.startMs||ms>=P.gastoEndMs) return;
    const c=repCts(x.amount);
    reservasC+=c;
    // Lo añadido desde la despensa sube el límite, pero no es dinero de ninguna meta.
    if(esDespensa(x)){ despensaC-=c; return; }
    const id=x.goalId||"?"; hecho[id]=(hecho[id]||0)+c;
  });
  Object.keys(metaGastos).forEach(function(id){ hecho[id]=(hecho[id]||0)+metaGastos[id]; });
  let metC=0, metQ=0, nMet=0;
  const abiertas={};
  (state.goals||[]).forEach(function(g){
    if(!g||g.done||(g.saved||0)>=(g.target||0)&&g.target>0) return;
    abiertas[g.id]=1;
    const ritmo=repCts(metaRitmoReglas(state,g)), h=Math.max(0,hecho[g.id]||0);
    if(ritmo>0) nMet++;
    metC+=Math.max(ritmo,h); metQ+=Math.max(0,ritmo-h);
  });
  Object.keys(hecho).forEach(function(id){ if(!abiertas[id]) metC+=Math.max(0,hecho[id]); });
  /* ---- Ahorro: aportaciones planificadas o inversión real, sin lo que ya va a una meta ---- */
  /* Lo planificado es la suma de las aportaciones (el plan por bróker y banco). Del 29 al 30/11/2026 mandaba `ahorroMes`,
     el «Ahorro al mes» de la hoja del presupuesto; el dueño lo quitó («que se deje como estaba antes») y lo que se aparta
     para metas ya va en su fila, «Metas», con sus reglas. `ahorroMes` se queda guardado, pero no se lee. */
  const ahoPlan=(state.aportaciones||[]).reduce(function(a,x){ return a+repCts(x&&x.amount); },0);
  /* Lo invertido este mes cubre «Inversión» y «Otros»; lo que sobre, las filas de emergencia o propias cuyo banco es un
     bróker (es el mismo dinero: no cuenta dos veces), y lo que a otra fila le llegó de un bróker al repartir en este
     periodo (`vieneVigente`).
     Las demás van aparte. Sin bolsas marcadas, la cuenta es la de siempre: max(plan, invertido). `bolsas` + `ahoExtra`
     suman la fila al céntimo. */
  const ahoNoInv=Math.min(ahoPlan,(state.aportaciones||[]).filter(function(x){ return x&&!bolsaInvierte(x); }).reduce(function(a,x){ return a+repCts(x.amount); },0));
  const ahoInv=ahoPlan-ahoNoInv;
  const ahoBroker=(state.aportaciones||[]).filter(function(x){ return x&&!bolsaInvierte(x); }).reduce(function(a,x){
    let propio=repCts(x.amount), enBroker=0;
    // Con la nómina siguiente aún sin entrar, el ciclo en curso pasa de su fin nominal: sin tope.
    vieneVigente(x,state.aportaciones,P.startMs,P.cycle&&now>=P.endMs?null:P.endMs).forEach(function(v){ const c=Math.min(propio,repCts(v.amount)); propio-=c; if(bolsaEnBroker(v)) enBroker+=c; });
    return a+enBroker+(bolsaEnBroker(x)?propio:0);
  },0), ahoBrokerC=Math.min(ahoBroker,ahoNoInv);
  const sobra=Math.max(0,inversion-ahoInv), cubre=Math.min(sobra,ahoBrokerC), ahoExtra=sobra-cubre;
  const ahoC=ahoPlan+ahoExtra, ahoQ=ahoPlan-Math.min(ahoInv,inversion)-cubre;
  const bolsas=bolsasDeAhorro(state.aportaciones).filter(function(b){ return b.c>0; });
  /* ---- Gastos: lo gastado DE VERDAD (26/11, lo vio el dueño en su móvil) ----
     Antes la fila era max(presupuesto, gastado): con 808 € gastados de 1.325 restaba los 1.325 y «Te sobran» salía 517 €
     más baja de lo que de verdad sobra. Y con una cuota en «Restar del presupuesto» la cuenta se leía doble: la cuota va
     en Deudas y el presupuesto que restaba Gastos era el que «ya la incluye». Ahora Gastos es solo lo gastado (que nunca
     lleva la cuota: enlazada es cajón «deuda» y sin enlazar la quita `sinEnlazar`), y lo que queda de presupuesto es una
     previsión aparte (`previsto`): la hoja la dice en una línea, sin mezclarla con lo que ya ha pasado. */
  const bud=typeof state.budget==="number"&&state.budget>0?repCts(state.budget):null;
  const limRaw=bud==null?null:bud-reservasC-resD.total, lim=limRaw==null?null:Math.max(0,limRaw);
  const gasC=gastado;
  /* Contra el límite, los otros ingresos dan margen, como en Gastos e Inicio (`against`): sin esto la hoja decía «De más
     55,56 €» con Gastos en «84,79 € por debajo» (21/12/2026). Lo gastado que se enseña sigue siendo el entero. */
  const contra=Math.max(0,gastado-otrosDia);
  const gasQ=lim==null?0:Math.max(0,lim-contra);
  const entraTotal=entra+otrosDia+devolSobra;
  const entraC=esperaNomina||!(entraTotal>0)?null:entraTotal;
  const total=recC+deuC+metC+ahoC+gasC;
  const libre=entraC==null?null:entraC-total, falta=libre!=null&&libre<0?-libre:0;
  const trozos=[{k:"rec",c:recC},{k:"deu",c:deuC},{k:"met",c:metC},{k:"aho",c:ahoC},{k:"gas",c:gasC}];
  if(libre!=null&&libre>0) trozos.push({k:"lib",c:libre});
  const pct=repPorcentajes(trozos,entraC,total,falta>0);
  trozos.forEach(function(x,i){ x.p=pct[i]; });
  const faltaP=falta>0&&total>0?Math.min(100,Math.max(1,Math.round(falta*100/total))):0;
  /* ---- Lo que QUEDA por pagar este mes y si tu saldo lo cubre ---- */
  const quedaC=recQ+deuQ+gasQ+metQ+ahoQ;
  const saldoC=o.saldo==null||!isFinite(o.saldo)?null:repCts(o.saldo);
  const pasa=resD.total>0&&limRaw!=null&&contra>limRaw;
  let st="normal";
  if(entraC==null) st="wait";
  else if(falta>0) st=saldoC==null?"faltan":(saldoC>=quedaC?"cubre":"nollega");
  else if(libre===0) st="todo";
  else if(bud==null) st="nobud";
  return {periodo:P,now:now,st:st,entra:entraC,esperaNomina:esperaNomina,trozos:trozos,total:total,libre:libre,falta:falta,
    siGastasTodo:lim!=null&&contra<lim,sinPresupuesto:bud==null,
    faltaP:faltaP,rec:recC,deu:deuC,met:metC,aho:ahoC,gas:gasC,gastado:gastado,contra:contra,presupuesto:lim,presupuestoRaw:limRaw,presupuestoBruto:bud,reservasC:reservasC,despensa:despensaC,inversion:inversion,ahoPlan:ahoPlan,bolsas:bolsas,ahoExtra:ahoExtra,
    previsto:gasQ,libreSiGastas:libre==null?null:libre-gasQ,
    reservaDeudas:resD.total,porDeuda:resD.porDeuda,pasa:pasa,pasaC:pasa?contra-limRaw:0,
    queda:quedaC,qRec:recQ,qDeu:deuQ,qGas:gasQ,qMet:metQ,qAho:ahoQ,saldo:saldoC,hueco:saldoC==null?0:Math.max(0,quedaC-saldoC),
    nRec:nRec,nCuotasPag:nCuotasPag,recPagado:recC-recQ,sinAportacion:!(ahoPlan>0),inversionIds:inversionIds,nDeu:nDeu,nMet:nMet,deudas:deudas,devolucion:devolucion,traspaso:traspaso,otros:otrosDia,quedaPagar:recQ+deuQ};
}

/* LA DESPENSA (22/12/2026): con el límite agotado, Inicio ofrece meter en el presupuesto lo que de verdad sobra este periodo.
   Se guarda como un asiento NEGATIVO y sin meta en `reservaLog`, el registro que ya restan del límite la app, el servidor y las
   versiones anteriores: así suben a la vez Inicio, Gastos, Plan, el mes cerrado, la racha, el widget y los avisos, sin tocar
   `state.budget`. `despensa` es el inicio del periodo y `n` la vez que se usa en él. La unión entre móviles, en `despensaJunta`. */
/* Lo que hay guardado, en céntimos, o null si no hay aviso que dar. `libre` ya lleva restado TODO lo gastado, también lo que
   pasa del límite: se le devuelve ese exceso para no restarlo dos veces. */
function despensaGuardado(r){
  if(r.sinPresupuesto||r.libre==null||r.presupuestoRaw<0) return null;
  return r.contra<r.presupuesto?null:Math.max(0,r.libre+r.contra-r.presupuestoRaw);
}
function despensaOferta(state, nowMs){
  if(!(state&&state.budget>0)||(state.accounts||[]).some(cuentaSinLeer)) return null;
  const r=planReparto(state,{nowMs:nowMs}), c=despensaGuardado(r);
  if(!(c>0)) return null;
  // El aviso sale en la tarjeta de Inicio: si Plan e Inicio no ven lo mismo, no se ofrece dinero.
  const b=dashboardBudgetStats(state), P=r.periodo;
  if(b.budget==null||b.periodStart!==P.startMs||!!b.cycle!==!!P.cycle||repCts(b.budget)!==r.presupuesto||repCts(b.against)!==r.contra) return null;
  const suyos=despensaToques(state.reservaLog).filter(function(x){ return despensaDe(x,P); });
  let n=suyos.reduce(function(a,x){ return Math.max(a,x.n||0); },0), v=1;
  /* Deshecha la última, volver a usarla es esa misma vez y no la siguiente: el otro móvil, que no vio nada de esto, la tiene con
     ese número. Con el siguiente, al juntarse caía sobre su segunda vez y se perdía una de las dos. */
  const ult=suyos.filter(function(x){ return x.n===n; }), otra=n>0&&ult.every(function(x){ return !(x.amount<0)&&despensaEn(x,P); });
  if(otra) v=1+ult.reduce(function(a,x){ return Math.max(a,x.v||1); },1); else n++;
  return {c:c,masC:r.contra-r.presupuesto,n:n,v:v,ciclo:P.cycle,inicio:P.startMs,sobra:otra?ult:[],id:"despensa|"+P.startMs+"|"+n+(v>1?"|"+v:"")};
}
function despensaCuenta(x, P){ const ms=new Date(x.date).getTime(); return ms>=P.startMs&&ms<P.gastoEndMs; }
// ¿Se usó en este mismo periodo, aunque su inicio se haya movido unos días?
function despensaEn(x, P){ return !!x.ciclo===P.cycle&&despensaMismo(x.despensa,P.startMs); }
// ¿Es de este periodo? Porque resta en él o porque se usó en él.
function despensaDe(x, P){ return despensaCuenta(x,P)||!x.cerrada&&despensaEn(x,P); }
// Lo que queda puesto de un toque, en céntimos.
function despensaQueda(x){ return Math.max(0,Object.keys(x.q||{}).reduce(function(a,m){ return a-x.q[m]; },repCts(-x.amount))); }
/* El asiento del toque `o`. Por el periodo también: otro móvil pudo anotarlo antes con otro inicio y quedarse el suyo. */
function despensaToque(state, o){
  const P=repPeriodo(state,o.ms), de=despensaToques(state.reservaLog).filter(function(x){ return x.n===o.n; });
  let g=de.filter(function(x){ return x.despensa===o.inicio; });
  if(!g.length) g=de.filter(function(x){ return despensaMismo(x.despensa,o.inicio); });
  if(!g.length) g=de.filter(function(x){ return despensaCuenta(x,P); });
  return g.reduce(function(a,x){ return !a||(x.v||1)>(a.v||1)||(x.v||1)===(a.v||1)&&new Date(x.date)>new Date(a.date)?x:a; },null);
}
// Lo que mantiene puesto el toque `o`, en céntimos.
function despensaMetido(state, o){ const x=despensaToque(state,o); return x?despensaQueda(x):0; }
/* `o` es la oferta que se veía al tocar, con la hora del toque (`ms`). Se recalcula sobre el estado de ahora: un segundo toque
   ya no la encuentra, y nunca entra más de lo que decía la franja ni de lo que hay. PURA. */
function usarDespensa(state, o){
  const of=despensaOferta(state,o.ms);
  if(!of||of.n!==o.n||!despensaMismo(of.inicio,o.inicio)) return state;
  const c=Math.min(of.c,o.c);
  if(!(c>0)) return state;
  const x={id:of.id,amount:-c/100,date:new Date(o.ms).toISOString(),despensa:of.inicio,n:of.n};
  if(of.v>1) x.v=of.v;
  if(of.ciclo) x.ciclo=true;
  const log=(state.reservaLog||[]).filter(function(y){ return of.sobra.indexOf(y)<0; });
  // Los que ya conocía este móvil: con ellos no se puede confundir nunca (`despensaPar`). Dos meses bastan.
  const vio=despensaToques(log).filter(function(y){ return y.despensa>of.inicio-62*864e5; }).map(function(y){ return y.id; });
  if(vio.length) x.vio=vio;
  return Object.assign({},state,{reservaLog:despensaCon(log.concat([x]))});
}
function deshacerDespensa(state, o){
  const x=despensaToque(state,o);
  if(!x||!(x.amount<0)) return state;
  return Object.assign({},state,{reservaLog:despensaCon(state.reservaLog.map(function(y){ return y===x?Object.assign({},x,{amount:0}):y; }))});
}
/* Lo añadido, al día. PURA; sin nada que cambiar devuelve el MISMO estado.
   · Periodo: si la nómina se adelanta a antes del toque, el asiento caería en el ciclo nuevo; se cierra en el suyo. Si es el
     mismo ciclo el que empieza unos días más tarde, se trae a su inicio para que siga contando. Solo entre ciclos y sin salir de
     su mes: al pasar de «Mi ciclo» a «mes», o a los 45 días sin nómina, octubre ya cerrado perdía lo suyo y lo ganaba noviembre.
   · Una vez por toque: con nóminas encadenadas, dos móviles que no conocen las mismas pueden anotarlo con inicios más separados
     de lo que mira `despensaPar`. Aquí ya se sabe cuál es el ciclo: dentro de él manda `n`.
   · Tope: lo añadido no pasa de lo que de verdad sobra, también con más gastado que el límite (un recibo nuevo se lleva su
     parte). Baja lo justo y no vuelve a subir solo (dos móviles se lo quitarían y pondrían): si vuelve a sobrar, se ofrece
     otra vez al agotarse. Lo usado en un mes que ya pasó no se toca: la baja va en el mes de hoy (`despensaCon`). */
function despensaAlDia(state, nowMs){
  if(!(state&&state.reservaLog||[]).some(function(x){ return esDespensa(x)&&x.amount<0; })) return state;
  const P=repPeriodo(state,nowMs), hoy=despensaMes(nowMs), f=function(x){ return new Date(x.date).getTime(); };
  let cambia=false, log=state.reservaLog;
  if(P.cycle){
    log=log.map(function(x){
      if(!esDespensa(x)||!x.ciclo||!(x.amount<0)||x.cerrada) return x;
      const ms=f(x), mismo=despensaMismo(x.despensa,P.startMs), va=mismo?P.startMs:P.startMs-1;
      if(mismo?ms>=P.startMs:!(P.startMs>x.despensa&&ms>=P.startMs)) return x;
      if(despensaMes(va)!==despensaMes(ms)) return x;
      cambia=true;
      return Object.assign({},x,{date:new Date(va).toISOString()},mismo?null:{cerrada:true});
    });
    const usos=[];
    despensaToques(log).filter(function(x){ return x.ciclo&&despensaDe(x,P); }).sort(function(a,b){ return f(a)-f(b)||(a.id<b.id?-1:1); }).forEach(function(x){
      const g=usos.find(function(g){ return g.x.n===x.n&&!despensaVisto(g.x,x); });
      if(!g){ usos.push({x:x,de:[x]}); return; }
      g.x=despensaUne(g.x,x); g.de.push(x);
    });
    usos.forEach(function(g){
      if(g.de.length<2) return;
      cambia=true;
      log=log.map(function(y){ return y===g.de[0]?g.x:y; }).filter(function(y){ return g.de.indexOf(y)<0; });
    });
  }
  let out=cambia?Object.assign({},state,{reservaLog:despensaCon(log)}):state;
  const r=planReparto(out,{nowMs:nowMs});
  if(r.libre==null||r.sinPresupuesto||!(r.despensa>0)) return out;
  // `libre` ya lleva restado lo gastado: con eso de vuelta, es el límite que el dinero respalda.
  const baja=Math.min(r.despensa,Math.max(0,r.presupuestoRaw-r.libre-r.contra));
  if(!(baja>0)) return out;
  let resta=baja;
  log=out.reservaLog.slice();
  for(let i=log.length-1;i>=0&&resta>0;i--){
    const x=log[i];
    if(!esDespensa(x)||x.de||!(x.amount<0)||!despensaCuenta(x,P)) continue;
    const c=Math.min(resta,despensaQueda(x)); resta-=c;
    if(!(c>0)) continue;
    log[i]=Object.assign({},x,despensaMes(f(x))===hoy?{amount:-(repCts(-x.amount)-c)/100||0}
      :{q:Object.assign({},x.q,{[hoy]:(x.q&&x.q[hoy]||0)+c})});
  }
  return Object.assign({},out,{reservaLog:despensaCon(log)});
}

/* MES DE LA ÚLTIMA CUOTA de una deuda (año*12+mes0), o null sin plazo ni saldo. UNA sola fuente: la usan la
   fecha «acabas en» de la ficha y la escalera. Con plazo, `debtLeft` solo descuenta la cuota de ESTE mes si su
   día ya pasó: si aún está por cobrar sigue contando y la última cae en mes actual + n − 1. Una compra con
   el ancla en un mes futuro aún no ha pagado nada: su 1.ª cuota cae en el ancla y la última en ancla + n − 1.
   Sin plazo (saldo estimado) el saldo solo baja al cambiar de mes: mes actual + n. */
function debtUltimoMes(d, nowMs, li){
  if(li===undefined) li=debtLeftInfo(d);
  if(!li) return null;
  const p=madridYmdParts(nowMs!=null?nowMs:Date.now());
  const futura=d.months!=null&&li.n>0&&typeof d.asOf==="number"&&d.asOf>ymAbs(p.y,p.m-1);
  const pendiente=d.months!=null&&li.n>0&&!futura&&debtChargeDay(d,p.y,p.m)>p.d;
  return futura?d.asOf+li.n-1:p.y*12+p.m-1+li.n-(pendiente?1:0);
}
/* LA ESCALERA DE CUOTAS (ficha de Deudas): cuánto pagas de cuotas hoy y cuánto bajará cuando acabe cada
   deuda, en orden de fin. Cifras de TU parte (la misma que el reparto) y fechas del plan; sin plazo,
   estimadas con lo que amortizas (`debtLeftInfo`). Sin saldo o sin cuota que acabe, la deuda no sale.
   → {hoy: céntimos, pasos:[{id, v: céntimos que quedan, ultimo: mes absoluto (año*12+mes0) de su última
   cuota, desde: el mes siguiente, final: céntimos del pago final}]} */
function deudasEscalera(state, nowMs){
  const hoy=madridYmdParts(nowMs!=null?nowMs:Date.now());
  const vivas=[];
  (state&&state.debts||[]).forEach(function(d){
    if(!d||!debtActive(d)) return;
    const q=repCuotaPropia(state,d,hoy.y,hoy.m,hoy.d), li=debtLeftInfo(d);
    if(!(q.propia>0)||!li||!(li.n>0)) return;
    vivas.push({id:d.id,c:q.propia,ultimo:debtUltimoMes(d,nowMs),final:repCts(d.balloon)});
  });
  vivas.sort(function(a,b){ return a.ultimo-b.ultimo; });
  let v=vivas.reduce(function(a,x){ return a+x.c; },0);
  const hoyC=v, pasos=vivas.map(function(x){ v-=x.c; return {id:x.id,c:x.c,v:Math.max(0,v),ultimo:x.ultimo,desde:x.ultimo+1,final:x.final}; });
  return {hoy:hoyC,pasos:pasos};
}
/* Lo de arriba de Metas: lo que apartas al mes y lo que te falta para llegar a tiempo. La previsión de
   cada meta es la de siempre (`goalEta` con `metaRitmoMensual`); aquí solo se suma. */
function metasResumen(state){
  let ritmo=0, ahorrado=0, objetivo=0, hueco=0, vencidas=0, conFecha=0, colchon=false, metas=0;
  (state&&state.goals||[]).forEach(function(g){
    // Qué entra en la suma, para decirlo junto a la cifra: «9.132 de 18.544» con el Colchón en 8.157 y la Libertad en
    // 8.748 justo debajo no casaba a simple vista (dueño, 01/12).
    if(g&&metaKindDe(g)==="emergencia") colchon=true;
    else if(g&&!metaKindDe(g)) metas++;
    // La Libertad no suma a la cabecera: con cientos de miles de objetivo aplastaría el resto de metas (diseño de
    // Metas §6). El colchón sí, con su objetivo calculado; sin gasto medido aún solo cuenta lo ahorrado.
    if(!g||metaKindDe(g)==="libertad") return;
    const gv=metaKindDe(g)?metaVista(g,state):metaConAportes(g,state);
    ahorrado+=repCts(gv.saved); objetivo+=repCts(gv.sinObjetivo?0:gv.target);
    if(gv.sinObjetivo) return;
    if(g.done||goalRemaining(gv)<=0) return;
    const r=repCts(metaRitmoReglas(state,g));
    ritmo+=r;
    if(g.deadline) conFecha++;
    const eta=goalEta(gv,metaRitmoMensual(state,g));
    if(eta.cls!=="warn") return;
    const dl=monthsUntil(g.deadline);
    if(dl!=null&&dl<=0) vencidas++;
    else if(dl!=null) hueco+=Math.max(0,Math.ceil(repCts(goalRemaining(gv))/dl)-r);
  });
  return {ritmo:ritmo,ahorrado:ahorrado,objetivo:objetivo,hueco:hueco,vencidas:vencidas,conFecha:conFecha,colchon:colchon,metas:metas};
}

/* EL ICONO SALE DEL NOMBRE (no lo elige nadie). Por palabra entera: «casa» a secas no es la hipoteca (una
   «financiación del gimnasio en casa» salía con la casita) y «uni» dentro de «unidad» no es estudios.
   Lo que se le debe a alguien de la familia lleva una persona, no la tarjeta genérica. */
function debtIcoKind(name){
  const n=String(name||"").toLowerCase();
  const w=function(re){ return new RegExp("(^|[^a-záéíóúàèòïüñç])(?:"+re+")(?=$|[^a-záéíóúàèòïüñç])").test(n); };
  // Lo que se le debe a alguien de la familia lleva una persona, no la tarjeta genérica: «Mamá»
  // con una tarjeta parecía una financiación del banco (auditoría 237, P2-7). Va por palabra entera
  // para que «papelería» no sea «papá».
  const persona=/(^|[^a-záéíóúàèòïüñç])(mam[aá]|pap[aá]|madre|padre|famil\w*|herman[oa]s?|abuel[oa]s?|t[ií][oa]s?|amig[oa]s?|suegr[oa]s?|mum|mom|dad|mother|father|brother|sister|friend|grandma|grandpa|mare|pare|germ[àa]n?a?|avi|[àa]via)(?=$|[^a-záéíóúàèòïüñç])/;
  return w("coche|auto|car|seat|bmw|moto")?"car":w("hipoteca|hipotecas|mortgage|piso|vivienda")?"home":w("m[óo]vil|phone|iphone")?"phone":w("estudios?|m[áa]ster|master|universidad|uni|carrera")?"study":persona.test(n)?"person":"card";
}
