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
   periodo que contiene el día 1 de su mes: una sola vez por mes, nunca en dos ciclos.
   `hastaHoy`: si la nómina se retrasa, lo que ha caído entre el fin del ciclo y hoy también sale de ESTA nómina, como
   lo gastado (`gastoEndMs`). Sin ello un alquiler de 500 € no estaba en ningún trozo y Libre decía 940 por 440
   (auditoría 22/12/2026, H3). La reserva del presupuesto no lo usa: el presupuesto es de un mes, incluye una cuota. */
function repEnPeriodo(P, y, m, day, hastaHoy){
  if(!P.cycle) return y===P.y && m===P.m;
  const k=function(yy,mm,dd){ return (yy*12+mm-1)*32+dd; };
  const dd=day==null?1:Math.min(day,repDiasDe(y,m));
  const v=k(y,m,dd);
  return v>=k(P.ini.y,P.ini.m,P.ini.d) && (v<k(P.fin.y,P.fin.m,P.fin.d) || !!hastaHoy&&v<=k(P.hoy.y,P.hoy.m,P.hoy.d));
}
// Los meses con cargos de este periodo: con el retraso, hoy puede estar en un tercer mes.
function repMesesDeCargos(P){
  return P.cycle&&P.hoy.y*12+P.hoy.m>P.fin.y*12+P.fin.m?P.meses.concat([{y:P.hoy.y,m:P.hoy.m}]):P.meses;
}
// «Hoy» de cada mes para el motor de recibos: el actual, el que ya pasó entero, o el que aún no ha llegado.
function repHoyDe(P, y, m){
  const a=y*12+m, b=P.hoy.y*12+P.hoy.m;
  return a===b?P.hoy.d:(a<b?31:0);
}
/* CADA MENSUAL, UNA VEZ POR NÓMINA (23/12/2026). Los ciclos no miden lo mismo que los meses: con la nómina el 31/01, un alquiler del
   30 no caía entre ese día y el 28/02 y Libre decía 640 € de más; con una nómina adelantada o retrasada, el mismo ciclo sumaba dos.
   Un vencimiento es el recibo (o la deuda) y su mes, nunca el importe ni el día en que se cobró. Cada ciclo cuenta los que caen en él
   y no contó ya uno anterior; si no le queda ninguno, el del mes en que acaba (o el siguiente), que entonces es suyo y no se repite.
   Solo con ciclos anteriores que de verdad van de mes en mes (REP_CADENA días entre inicios). Con la primera nómina conocida, una paga
   suelta por medio o cobrando por quincenas no se sabe de quién es cada mes: se queda lo que cae en la ventana, sin rellenar. */
const REP_CADENA=[20,45];
const repDiaNum=function(y,m,d){ return Date.UTC(y,m-1,d)/864e5; };
const _repNominasMemo=new WeakMap();
// Las nóminas del histórico se apartan una vez por referencia; quién abre cada ciclo lo sigue decidiendo `lastPaydayOf`.
function repNominas(state){
  const s=state||{}, exps=s.expenses||[], del=expenseDeletedSet(state), hit=_repNominasMemo.get(exps);
  // Con lo que lee cada pago: vetar un cargo o recibir otro del banco cambia qué mes contó cada ciclo.
  const k=[del,s.flows,s.bankTx,s.fixed,s.debts,s.accounts,s.reciboNo,s.cuotaNo,s.cuotaAlias];
  if(hit&&hit.k.every(function(x,i){ return x===k[i]; })) return hit;
  const flows=nominaFlowsOf(state||{});
  const out={del:del,k:k,xs:exps.filter(function(e){ return e&&e.amount<=-200&&esNomina(e,flows); }),cadenas:{}};
  _repNominasMemo.set(exps,out);
  return out;
}
function repInicioA(N, ms){ const p=lastPaydayOf(N.xs,ms,N.del,null,true); return p?p.start.getTime():null; }
// Los inicios de ciclo seguidos hasta `startMs`, del más viejo al suyo, o null si no hay ninguno fiable antes.
function repCadena(state, startMs){
  const N=repNominas(state), hit=N.cadenas[startMs];
  if(hit!==undefined) return hit;
  const S=[startMs];
  for(;;){
    const a=repInicioA(N,S[0]-1), dias=a==null?0:Math.round((S[0]-a)/864e5);
    if(dias<REP_CADENA[0]||dias>REP_CADENA[1]) break;
    S.unshift(a);
  }
  return N.cadenas[startMs]=S.length>1?{ini:S.map(function(ms){ const d=new Date(ms); return repDiaNum(d.getFullYear(),d.getMonth()+1,d.getDate()); }),ya:new WeakMap()}:null;
}
const repMesDe=function(k){ return {y:Math.floor((k-1)/12),m:(k-1)%12+1}; };
/* Cuándo vence en el mes `k` (año*12+mes): {n: día, d: el día escrito, nuevo: antes no se cobraba}, o null pasada la última
   cuota (con la deuda aún viva, `debtCuentaEnMes` diría que sí). En pausa ocupa su sitio con cero y no se rellena con otro mes. */
function repVence(it, deuda, k){
  const x=repMesDe(k), y=x.y, m=x.m;
  if(deuda){
    if(typeof it.asOf==="number"&&it.months!=null&&k>it.asOf+it.months) return null;
    const d=cleanDay(dayOf(it))||1;
    return {n:repDiaNum(y,m,Math.min(d,repDiasDe(y,m))),d:d,nuevo:it.asOf>ymNow()&&k===it.asOf+1};
  }
  const o=fixedSoloMes(it,y,m), s=(it.schedule||[]).find(function(q){ return q.m===m; }), p=repMesDe(k-1);
  return {n:repDiaNum(y,m,cleanDay(dayIn(it,m,y))||1),d:cleanDay(o&&o.day)||cleanDay(s?s.day:it.day)||1,nuevo:fixedEnPruebaIn(it,p.y,p.m)};
}
// Un ciclo: `plazo`, los suyos; `tarde`, los que han caído después con la nómina retrasada; `suelto`, el adelantado que cambió de día.
// `sobra`: el del mes siguiente que ya no hace falta adelantar, porque el del mes anterior ha salido en este ciclo.
function repCicloDe(it, deuda, ini, sig, ya, rellena, cargosDe, dia){
  const a=new Date(ini*864e5), e=a.getUTCFullYear()*12+a.getUTCMonth()+2, f=repMesDe(e);
  const fin=repDiaNum(f.y,f.m,Math.min(a.getUTCDate(),repDiasDe(f.y,f.m))), plazo=[], tarde=[];
  for(let k=e-1;k<=e+1;k++){
    const v=ya.has(k)?null:repVence(it,deuda,k);
    if(v&&v.n>=ini&&v.n<fin) plazo.push(k); else if(v&&v.n>=fin&&v.n<sig) tarde.push(k);
  }
  let suelto=null, sobra=null;
  if(rellena&&!plazo.length){
    const k=!ya.has(e)?e:e+1;
    if(ya.has(k)) return repCicloDe(it,deuda,ini,sig,new Set(),rellena,cargosDe,dia); // más de un mes por delante: se empieza de cero
    const v=repVence(it,deuda,k), antes=repVence(it,deuda,k-1);
    // Con el día cambiado, el mes anterior ya salió en su ciclo: solo se cuenta este si cae antes de la próxima nómina. Con el agua del 30
    // pasada al 5 solo en noviembre, del 28/11 al 28/12 se apartaban 120 € que salen el 30/12, y el ciclo siguiente los volvía a contar (23/12/2026).
    if(v&&!v.nuevo&&(v.d===antes.d||v.n<repDiaNum(f.y,f.m,Math.min(dia,repDiasDe(f.y,f.m))))){
      plazo.push(k);
      if(cargosDe(k-1).some(function(p){ return p.n>=ini&&p.n<sig; })) sobra=k;
      if(v.d!==antes.d||sobra) suelto=k;
    }
  }
  return {plazo:plazo,tarde:tarde,suelto:suelto,sobra:sobra,ya:ya};
}
// La cuota de un mes con todo lo cobrado hasta hoy: la del 28/06 puede salir el 2/07, y con «hoy» a fin de junio no se veía.
function repEstadoCuota(state, d, y, m, P){
  const h=Math.max(0,repDiaNum(P.hoy.y,P.hoy.m,P.hoy.d)-repDiaNum(y,m,1)+1), st=debtPaymentState(state,d,y,m,h);
  /* Sin día puesto Recibos no la da nunca por pagada, y aquí sigue por pagar igual que allí. Pero su cargo dice en qué ciclo ha salido: sin
     mirarlo, la cobrada el 1/11 faltaba en el Plan del 31/10 al 13/12 (640 de 1.280) o se sumaba a la siguiente en lo que queda (23/12/2026). */
  const e=cleanDay(dayOf(d))==null&&debtPaymentState(state,Object.assign({},d,{day:1}),y,m,h).expense;
  return e?Object.assign({},st,{expense:e,sinDia:true}):st;
}
/* Dos cargos de un recibo en el mismo mes (el 2/03 el de febrero y el 28/03 el suyo): Recibos no elige y deja los dos meses sin pagar.
   Aquí cada cargo es del vencimiento más cercano, para saber en qué ciclo salió cada uno: contando solo uno faltaba el otro en el Plan
   (23/12/2026). Lo mismo si el único es del mes anterior (el del 31/10 sale el 2/11). → Map mes → cargo (null: el que se le daba es de otro mes); los meses que no
   están, sin duda ninguna, los decide Recibos. Un mes de prueba gratis no pide cargo, igual
   que una pausa: con el banco cobrando antes de tiempo se reservaban otros 640 € y Libre decía 820 por 1.460 (23/12/2026). */
function repCargosDudosos(state, e, desde, P){
  const L=[], usa=new Set(), de=new Map(), out=Object.assign(new Map(),{sueltos:[]}), lejos=function(k,n){ const v=repVence(e,false,k); return v?Math.abs(v.n-n):99; }, pausa=function(k){ const x=repMesDe(k); return fixedSinCobroIn(e,x.y,x.m); };
  for(let j=desde;j<=P.hoy.y*12+P.hoy.m;j++){
    const x=repMesDe(j), h=repHoyDe(P,x.y,x.m);
    // El que llega tarde puede traer la cifra del mes anterior y no la de este.
    const a=repMesDe(j-1), c=fixedBancoIn(e,x.m,x.y), b=fixedBancoIn(e,a.m,a.y), filas=function(eur){ return fixedPaymentExpenseRows(state,recNorm(e.name),x.y+"-"+String(x.m).padStart(2,"0"),eur); };
    const v=(b>0&&b!==c?filas(c).concat(filas(b)):filas(c)).filter(function(z){
      return fixedExpenseEligible(state,z,e,x.y,x.m,h)&&!isManualExpenseSource(z.source)&&!reciboVetado(state,e.id,reciboNoIdentidad(z),z.id);
    }), uno=fixedPaymentExpenseChoice(v,state);
    (uno?[uno]:v).forEach(function(z){ L.push({j:j,z:z,c:cargoSalido({paid:true,expense:z},false)}); });
    if(v.length&&(!uno||lejos(j-1,L[L.length-1].c.n)<lejos(j,L[L.length-1].c.n))) usa.add(j);
  }
  if(!usa.size) return out;
  L.forEach(function(r){
    const x=repMesDe(r.j), st=fixedEstadoMes(state,e,x.y,x.m,repHoyDe(P,x.y,x.m)), fijo=!!st.proof&&reciboPagadoCon(st)===r.c.id;
    [r.j-1,r.j,r.j+1].forEach(function(k){
      const l=fijo&&k!==r.j||pausa(k)?99:fijo?-1:lejos(k,r.c.n);
      if(l<=15&&(r.k==null||l<r.l)){ r.k=k; r.l=l; }
    });
    const ya=de.get(r.k);
    if(r.k!=null&&(!ya||r.l<ya.l)) de.set(r.k,r);
  });
  // Si el suyo ya tiene uno más cerca, es del otro mes al que alcanza: el 2/03 y el 3/03 con el de marzo el día 1 son marzo y febrero, y
  // dejar suelto el segundo volvía a pedir el de febrero (Libre 460 € en negativo por 180 que quedaban, 23/12/2026).
  L.forEach(function(r){
    if(r.k==null||de.get(r.k)===r) return;
    [r.j-1,r.j,r.j+1].forEach(function(k){ if(de.get(r.k)!==r&&!de.has(k)&&!pausa(k)&&lejos(k,r.c.n)<=15){ de.set(k,r); r.k=k; } });
  });
  // Y si a ninguno (28/02 y 1/03, los dos de febrero), se queda en el mes en que ha salido.
  L.forEach(function(r){ if(de.get(r.k)!==r&&!de.has(r.j)&&!pausa(r.j)){ de.set(r.j,r); r.k=r.j; } });
  // Quien cede su cargo a otro mes, o lo toma de otro, tampoco puede quedarse con lo que decía Recibos.
  for(let n=-1;n!==usa.size;){ n=usa.size; L.forEach(function(r){ if(r.k!=null&&(usa.has(r.j)||usa.has(r.k))) usa.add(r.j).add(r.k); }); }
  usa.forEach(function(k){
    const r=de.get(k), x=repMesDe(k), mano=r?null:fixedMarcadoAMano(e,x.y,x.m);
    if(r||!pausa(k)) out.set(k,r?r.c:mano!=null?{n:repDiaNum(x.y,x.m,mano),id:"mano"+k}:null);
  });
  /* El que no es de ningún mes (dos cobros en la prueba gratis) también ha salido de la cuenta: sin contarlo, Libre decía 1.460 por 820, o se
     adelantaba otro mes además (23/12/2026). El aviso y el banco del mismo cobro son uno. */
  L.forEach(function(r){
    if(de.get(r.k)===r||L.some(function(q){ return q!==r&&fixedPaymentExpenseChoice([r.z,q.z],state); })) return;
    const x=repMesDe(r.j);
    out.sueltos.push({k:r.j,c:r.c,cts:repCts(occAmountIn(e,x.m,x.y)+r.z.amount-fixedBancoIn(e,x.m,x.y))});
  });
  return out;
}
/* Los meses (año*12+mes) que cuenta el ciclo de `P` para un recibo mensual o una deuda → {plan, plazo}. `plazo` son los de un
   mes, lo que quita «Restar» y mira el límite sugerido; `plan` añade lo que ha caído con la nómina retrasada. */
function repAsigna(state, C, it, deuda, P){
  const n=C.ini.length, hoy=repDiaNum(P.hoy.y,P.hoy.m,P.hoy.d), a=new Date(C.ini[0]*864e5);
  const dudosos=deuda?new Map():repCargosDudosos(state,it,a.getUTCFullYear()*12+a.getUTCMonth(),P);
  const pagoDe=function(k){
    if(dudosos.has(k)) return dudosos.get(k);
    const x=repMesDe(k), h=repHoyDe(P,x.y,x.m), st=deuda?repEstadoCuota(state,it,x.y,x.m,P):fixedEstadoMes(state,it,x.y,x.m,h);
    return cargoSalido(st,deuda,x.y,x.m);
  };
  /* El del 1/10 que sale el 30/09: Recibos se lo da a septiembre y deja octubre por pagar. Quitárselo aquí cambiaría lo que él ve allí; solo se
     sabe que el de octubre puede haber salido, para no adelantar además el de noviembre: quedaban 1.280 € por pagar de un alquiler de 640 (23/12/2026). */
  const pronto=function(k){
    const p=pagoDe(k-1), v=p&&repVence(it,deuda,k), a=v&&repVence(it,deuda,k-1);
    return a&&p.n<v.n&&v.n-p.n<Math.abs(p.n-a.n)?p:null;
  };
  const cargosDe=function(k){ return [pagoDe(k),pronto(k)].concat((dudosos.sueltos||[]).filter(function(q){ return q.k===k; }).map(function(q){ return q.c; })).filter(Boolean); };
  // El día en que suele llegar la nómina: tras una del 31/01, la del 28/02 es de fin de mes y la próxima, del 31/03.
  const dia=Math.max(new Date(C.ini[n-1]*864e5).getUTCDate(),new Date(C.ini[n-2]*864e5).getUTCDate());
  let ya=C.ya.get(it);
  if(!ya){
    ya=new Set();
    for(let i=0;i<n-1;i++){
      const r=repCicloDe(it,deuda,C.ini[i],C.ini[i+1],ya,i>0,cargosDe,dia);
      ya=r.ya;
      r.plazo.forEach(function(k){ if(k!==r.suelto) ya.add(k); });
    }
    C.ya.set(it,ya);
  }
  const r=repCicloDe(it,deuda,C.ini[n-1],hoy+1,ya,true,cargosDe,dia);
  const plan=new Set(r.plazo.concat(r.tarde).filter(function(k){ return k!==r.sobra; }));
  return {plan:plan,plazo:new Set(r.plazo),dudosos:dudosos,pronto:pronto};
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
function reservaDeudasPeriodo(state, P, cadena){
  const out={total:0,porDeuda:{}};
  if(!repHayInterruptor(state)) return out;
  (state.debts||[]).forEach(function(d){
    if(!d||d.restarPres!==true) return;
    let c=0;
    const suyos=cadena?Array.from(repAsigna(state,cadena,d,true,P).plazo).map(repMesDe):P.meses;
    suyos.forEach(function(mm){
      if(!debtCuentaEnMes(d,mm.y,mm.m)) return;
      if(!cadena&&!repEnPeriodo(P,mm.y,mm.m,cleanDay(dayOf(d)))) return;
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
  // Con la nómina retrasada el ciclo sigue abierto pasado su fin, y su cuota sigue restando hasta que llegue la nueva (23/12/2026).
  const abierto=!!P.cycle&&repInicioA(repNominas(state),Date.now())===P.startMs;
  if(P.endMs<=Date.now()&&!abierto) return {euros:0};
  const r=reservaDeudasPeriodo(state,P,abierto?repCadena(state,P.startMs):null);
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
// Los recibos del reparto (sin deudas, traspasos ni ingresos) y lo que cuenta cada uno, para el Plan y para el límite sugerido.
const repEsRecibo=function(x){ return x.kind!=="debt"&&x.kind!=="balloon"&&x.kind!=="transfer"&&x.kind!=="income"&&x.amount>0; };
/* Pagado, cuenta lo que cobró el banco, como «Ya pagados» (`planChargeChanged`): sumando lo previsto, la
   hoja y la lista no casaban por los céntimos de cada recibo que cambia de cifra. */
const repCosteRecibo=function(x){ return repCts(x.amount+(planChargeChanged(x)?x.paidAmount-x.plannedBankAmount:0)); };
/* LOS CARGOS DE UN MES, para el límite sugerido: {"<id>|<mes>":1}. Un límite mensual resta cada recibo y cada cuota mensual UNA vez, caiga
   donde caiga. Mirar solo las fechas fallaba en los bordes: del 31/01 al 28/02 un alquiler del 30 no cae en ningún mes, y la luz de
   diciembre cobrada el 30/11 se leía como 30/12; se proponía de más justo lo que costaban (repaso del 23/12/2026).
   Mensual: el que cae en el ciclo; si no cae ninguno, el del mes siguiente (el del primer mes lo pagó la nómina anterior).
   Lo demás (anual, cada dos meses, puntual): lo que sale de esta nómina, también si la siguiente se retrasa.
   Dos meses seguidos no hacen un recibo mensual: un seguro anual en dos plazos, 220 el 30/11 y 300 el 1/12, son dos pagos de la misma
   nómina, y restar solo el mayor proponía 220 de más. Fuera de «Cada mes» hacen falta más de seis meses al año (el colegio se apunta así).
   Un recibo de cada mes solo cae dos veces entre dos nóminas si a uno le cambió el día, a mano o porque el banco lo cobró otro: el 29/06 y, pasado
   al 17 solo en julio, el 17/07. Son dos pagos y cuentan los dos: con uno se proponían 120 de más (repaso del 23/12/2026). */
function repCargosDeUnMes(state, P, aMano){
  const meses=repMesesDeCargos(P), porId={}, sale={};
  const apunta=function(id,i,c,dentro,mensual,previo){ (porId[id]=porId[id]||[]).push({k:id+"|"+meses[i].m,i:i,c:c,dentro:dentro,mensual:mensual,previo:previo}); };
  const seguido={}, plazos={};
  (state.fixed||[]).forEach(function(f){
    if(!f) return;
    const ms=chargeMonths(f), casi=f.freq==="mes"||f.freq==="mensual"||ms.length>6;
    seguido["fixed_"+f.id]=function(m){ return casi&&(ms.indexOf(m%12+1)>=0||ms.indexOf((m+10)%12+1)>=0); };
    plazos["fixed_"+f.id]=hasSchedule(f);
  });
  meses.forEach(function(mm,i){
    const pack=planChargesMonth(state,mm.m,mm.y,repHoyDe(P,mm.y,mm.m));
    pack.pendingBills.concat(pack.paidBills).forEach(function(x){
      if(!repEsRecibo(x)) return;
      const mensual=!!seguido[x.id]&&seguido[x.id](mm.m);
      // `dayMes`: cobrado unos días antes, en el mes anterior. En el mes natural es de su mes, se cobre cuando se cobre.
      const m=P.cycle&&x.dayMes||mm.m, y=mm.y+(m-mm.m>6?-1:m-mm.m<-6?1:0);
      apunta(x.id,i,repCosteRecibo(x),repEnPeriodo(P,y,m,x.day,!mensual)||!mensual&&!!aMano[x.id+mm.m],mensual,m!==mm.m);
    });
    (state.debts||[]).forEach(function(d){
      if(d&&debtCuentaEnMes(d,mm.y,mm.m)) apunta("debt_"+d.id,i,repCts(debtCuotaIn(d,mm.y,mm.m))+repCts(debtBalloonIn(d,mm.y,mm.m)),repEnPeriodo(P,mm.y,mm.m,cleanDay(dayOf(d))),true);
    });
  });
  Object.keys(porId).forEach(function(id){
    const v=porId[id], en=v.filter(function(x){ return x.dentro; });
    // Con importe y día propios en cada mes, dos en el ciclo son dos pagos distintos: cuentan los dos.
    // El cobrado en el mes anterior no hace dos: el del 2/08 cobrado el 30/07 sale también como el de julio, y es un solo pago.
    const dos=en.filter(function(x){ return x.mensual&&!x.previo; }).length>1;
    v.filter(function(x){ return x.dentro&&(!x.mensual||plazos[id]||dos); }).forEach(function(x){ sale[x.k]=1; });
    // Con dos donde elegir, el más caro: con duda, el límite sale más bajo, nunca más alto.
    const uno=(en.length?en:v.filter(function(x){ return x.i>0; })).filter(function(x){ return x.mensual; }).sort(function(a,b){ return b.c-a.c; })[0];
    if(uno) sale[uno.k]=1;
  });
  return sale;
}
/* EL REPARTO. `o.saldo` (euros) es lo que hay en tus cuentas; sin él no se dice si «lo cubre».
   Devuelve céntimos en todo menos `saldo`/`queda`, que también lo son (`*C`). Invariante, probada en
   test: trozos + libre = entra, al céntimo, en todos los estados. */
// Un movimiento que cuenta: ni borrado, ni gemelo, ni posible duplicado. La misma regla para el reparto y para el límite sugerido.
const repViva=function(e, delSet){ return !!e&&!e.possibleDup&&!e.autoGemelo&&!expenseIsTombstoned(e,delSet); };
function planReparto(state, o){
  // Pregunta por muchos recibos y meses del mismo estado: lo que no depende del recibo se calcula una vez, como en `recibosSinMarcaDeMes`.
  const s=state||{}, previo=fixedPaymentMemo; if(!previo||previo.s!==s) fixedPaymentMemo={s:s,m:new Map()};
  try{ return repCalcula(s,o||{}); } finally{ fixedPaymentMemo=previo; }
}
function repCalcula(state, o){
  const P=o.periodo||repPeriodo(state,o.nowMs), now=o.nowMs!=null?o.nowMs:Date.now();
  const delSet=expenseDeletedSet(state), flows=nominaFlowsOf(state);
  const viva=function(e){ return repViva(e,delSet); };
  const sinEnlazar=repCuotasSinEnlazar(state);
  /* ---- Entra, y lo que se gastó ---- */
  let entra=0, devolucion=0, traspaso=0, nominaLlego=false, gastado=0, metaGastos={}, inversion=0, otrosDia=0; const inversionIds=[], aMano={}, enGastos=[];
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
    // El dividendo que TR reinvierte solo ni entra ni se aporta: es la misma cantidad de ida y vuelta (22/12/2026).
    if(dividendoReinvertido(e,state)) return;
    if(neg){
      // «Aportación pareja» (01/12/2026): dinero que entra este mes, pero nunca la nómina ni lo que Gastos netea.
      if(CAT_HOGAR_IN[e.category]){ entra+=repCts(-e.amount); return; }
      // La llegada de un traspaso entre tus bancos que el banco manda como «ingreso»: neutra solo con prueba de que es tuya.
      const propio=traspasoPropioDerivado(e,state,true);
      if(CAT_NEUTRAS[e.category]||propio){ if(e.category==="traspaso"||propio) traspaso+=repCts(-e.amount); return; }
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
    /* El recibo apuntado a mano DENTRO del periodo cuenta aunque su día aún no haya llegado: si no, entre ese día y el suyo no estaba
       en ningún trozo. Apuntado antes, el recibo sigue en su día: quitarlo por eso dejaba Libre 500 € de más (23/12/2026). */
    const r=isManualExpenseSource(e.source)&&reciboSinMarca(e,state);
    if(r) aMano["fixed_"+r.f.id+r.m]=1;
    const b=expenseBucket(e,state), c=repCts(e.amount);
    /* UNA sola fuente con Gastos (`expenseCountsBudget`, la de `monthBudgetStats`): lo gastado del Plan es el
       MISMO número que el de Gastos. Antes sumaba también el cajón «otrobanco» (cargos de bancos que no son
       de gasto diario: recibos y cuotas que cobra ese banco), que ya van en Recibos y Deudas: se contaban
       dos veces (22/11: 814 € en Gastos y 1.527 € en el Plan). */
    if(b==="cuenta"&&expenseCountsBudget(e,state)){ if(!sinEnlazar.has(e)){ gastado+=c; enGastos.push(e); } }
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
  /* `o.unMes`: solo los cargos de UN mes, para el límite sugerido. Con la nómina retrasada, o con el recibo del ciclo siguiente ya
     apuntado, de esta nómina salen dos alquileres; un límite mensual resta uno. */
  const unMes=o.unMes?repCargosDeUnMes(state,P,aMano):null;
  let recC=0, recQ=0, nRec=0, nCuotasPag=0;
  /* Los meses de cada mensual en este ciclo (`repAsigna`). `antQ`: lo que contó el ciclo anterior y vence en este sin haber salido aún;
     no se reparte otra vez, pero sigue por pagar. */
  const cadena=P.cycle&&!unMes?repCadena(state,P.startMs):null, suyos={}, meses=repMesesDeCargos(P).slice();
  let antQ=0;
  /* Lo pagado va por su fecha, y un mismo cargo que da por pagados dos meses cuenta una vez. true: ha salido en este ciclo; false: en
     otro; null: aún no ha salido (o es una marca a mano de un día que no ha llegado) y decide el reparto.
     Sin cadena (nóminas a menos de 20 días o una sola) no se mueve nada, ni el recibo ni la cuota: mover solo lo que ya tenía cargo
     corregía la cuota y dejaba el recibo mal, y Libre decía −1.100 por −460 (23/12/2026). */
  const iniN=P.cycle?repDiaNum(P.ini.y,P.ini.m,P.ini.d):0, hoyN=repDiaNum(P.hoy.y,P.hoy.m,P.hoy.d), vistos={};
  const salioAqui=function(id,p){
    if(!cadena||!p||p.n>hoyN) return null;
    if(p.n<iniN||p.id&&vistos[id+p.id]) return false;
    return vistos[id+p.id]=true;
  };
  if(cadena) [P.ini.y*12+P.ini.m-1,P.fin.y*12+P.fin.m+1].map(repMesDe).forEach(function(mm){
    // El mes de antes y el de después, solo por si uno de sus cargos ha salido en este ciclo.
    if(!meses.some(function(z){ return z.y===mm.y&&z.m===mm.m; })) meses.push(mm);
  });
  if(cadena){
    const mira=function(id,it,deuda){
      const a=suyos[id]=repAsigna(state,cadena,it,deuda,P);
      a.plan.forEach(function(k){ const mm=repMesDe(k); if(!meses.some(function(z){ return z.y===mm.y&&z.m===mm.m; })) meses.push(mm); });
    };
    (state.fixed||[]).forEach(function(e){ if(e&&chargeMonths(e).length===12) mira("fixed_"+e.id,e,false); });
    (state.debts||[]).forEach(function(d){ if(d) mira("debt_"+d.id,d,true); });
  }
  const faltan={}, dichos={};
  let idsGastos=null;
  const yaEnGastos=function(id){ idsGastos=idsGastos||new Set(enGastos.map(function(e){ return fixedPaymentIdentity(expenseBankOf(e),e); })); return idsGastos.has(id); };
  meses.forEach(function(mm){
    const pack=planChargesMonth(state,mm.m,mm.y,repHoyDe(P,mm.y,mm.m));
    pack.pendingBills.concat(pack.paidBills).forEach(function(x){
      if(!repEsRecibo(x)) return;
      const cae=unMes?!!unMes[x.id+"|"+mm.m]:!!aMano[x.id+mm.m]||repEnPeriodo(P,mm.y,mm.m,x.day,true), a=suyos[x.id];
      const k=mm.y*12+mm.m, dud=!!a&&a.dudosos.has(k), pago=dud?a.dudosos.get(k):x.cargo, pagado=dud?!!pago:x.paid;
      const aqui=!unMes&&aMano[x.id+mm.m]?true:salioAqui(x.id,pago), suyo=aqui!=null?aqui:a?a.plan.has(k)||pagado&&cae:cae;
      const c=repCosteRecibo(x);
      // Salió con la nómina de antes, pero Recibos lo sigue pidiendo este mes: aquí no puede faltar menos que allí.
      if(!suyo&&aqui===false&&dud&&!x.paid&&cae) dichos[x.id]=(dichos[x.id]||0)+c;
      if(!suyo&&(aqui===false||!cae)) return;
      if(!suyo){ if(!x.paid){ if(a&&a.pronto(k)) dichos[x.id]=(dichos[x.id]||0)+c; else antQ+=c; } return; }
      /* El cargo que Recibos no sabe de qué mes es (dos en marzo, el 1 y el 31) o el que se adelanta al mes siguiente sigue en Gastos:
         contarlo también aquí restaba 640 € dos veces y Libre decía 820 por 1.460. Lo que queda por pagar no cambia (23/12/2026). */
      if(!(aqui&&pago&&yaEnGastos(pago.id))){ recC+=c; nRec++; }
      if(!pagado){ recQ+=c; faltan[x.id]=(faltan[x.id]||0)+c; }
      else if(!x.paid&&cae) dichos[x.id]=(dichos[x.id]||0)+c;
    });
  });
  // Los cobros que no son de ningún mes: ya han salido, y el que sigue en Gastos ya está restado.
  if(cadena) (state.fixed||[]).forEach(function(e){
    const id=e&&"fixed_"+e.id, a=e&&suyos[id];
    (a&&a.dudosos.sueltos||[]).forEach(function(q){
      if(yaEnGastos(q.c.id)||!salioAqui(id,q.c)) return;
      recC+=q.cts; nRec++;
    });
  });
  // El que ha salido y Recibos aún da por pendiente (`repCargosDudosos`) se ve pendiente allí: aquí no puede faltar menos, ni sumarse a otro.
  Object.keys(dichos).forEach(function(id){ recQ+=Math.max(0,dichos[id]-(faltan[id]||0)); });
  /* ---- Deudas: tu parte de la cuota (banco + lo descontado de un recibo compartido) y el pago final, que es dinero que sale ---- */
  let deuC=0, deuQ=0, nDeu=0; const deudas=[], faltanD={}, vistas={};
  meses.forEach(function(mm){
    (state.debts||[]).forEach(function(d){
      /* Pasado el día de la última cuota la deuda ya no está activa, y la del mes anterior desaparecía del ciclo con la nómina retrasada:
         salían dos y Libre restaba una (23/12/2026). */
      const cuotas=d&&suyos["debt_"+d.id]&&suyos["debt_"+d.id].plan, k=mm.y*12+mm.m;
      if(!d||!debtCuentaEnMes(d,mm.y,mm.m)&&!(cuotas&&cuotas.has(k)&&cuotas.has(k+1)&&debtUltimaViva(d,repMesDe(k+1).y,repMesDe(k+1).m))) return;
      const hoyM=repHoyDe(P,mm.y,mm.m), q=repCuotaPropia(state,d,mm.y,mm.m,hoyM), bl=repCts(debtBalloonIn(d,mm.y,mm.m));
      if(!(q.cuota>0)&&!(bl>0)) return;
      const st=cadena?repEstadoCuota(state,d,mm.y,mm.m,P):debtPaymentState(state,d,mm.y,mm.m,hoyM), pagada=!!st.paid;
      const cae=unMes?!!unMes["debt_"+d.id+"|"+mm.m]:repEnPeriodo(P,mm.y,mm.m,cleanDay(dayOf(d)),true), a=suyos["debt_"+d.id];
      // Cobrada a trozos, cada uno es de su ciclo: aquí cuentan los que han salido y, si la cuota es de este, lo que falta.
      const toca=a?a.plan.has(mm.y*12+mm.m):cae, filas=cadena&&(st.filas||st.parcial&&st.parcial.filas)||null;
      const entre=function(de,hasta){ return (filas||[]).reduce(function(s,e){ const n=cargoSalido({expense:e},true).n; return n>=de&&n<=hasta?s+repCts(e.amount):s; },0); };
      const antes=entre(0,iniN-1), dentro=entre(iniN,hoyN), trozo=!!filas&&!toca;
      const aqui=filas?(dentro>0?true:pagada?false:null):salioAqui("debt_"+d.id,cargoSalido(st,true,mm.y,mm.m)), suya=aqui!=null?aqui:toca;
      if(!suya&&(aqui===false&&!st.sinDia||!cae)) return;
      /* Lo pagado y lo que falta, con la regla de Recibos (`cuotaFaltaDe`): a trozos falta lo que no ha salido aún
         del banco, y cobrada entera cuenta lo que cobró (660,90 por 660,85). Deudas leía solo «pagada sí/no» y con
         195 cobrados decía «0,00 pagados» (cuadre de la 4.26.273). Con «Lo descuento» manda la cuota: el cargo del
         banco no lleva la parte que sale dentro del recibo. */
      const todo=trozo&&suya?dentro:q.propia+bl-antes, pagadoC=pagada&&!trozo?(st.paidAmount>0&&!(q.desc>0)?repCts(st.paidAmount)-antes:todo):(st.parcial||trozo?Math.min(todo,trozo?dentro:repCts(st.parcial.pagado)-antes):0);
      let faltaC=pagada||trozo&&suya?0:repCts(cuotaFaltaDe((todo+antes)/100,st.parcial));
      // Sin día y con su cargo: por pagar solo porque Recibos la pide, y pide una. Con dos en el ciclo no se suman.
      if(st.sinDia){ vistas[d.id]=Math.max(vistas[d.id]||0,faltaC); faltaC=0; }
      faltanD[d.id]=(faltanD[d.id]||0)+faltaC;
      if(!suya){ antQ+=faltaC; return; }
      nDeu++;
      /* Pagada, el trozo es lo cobrado (`pagadoC`), no la cuota prevista: con una cuota de 120 enlazada a un cargo
         de 80 el reparto restaba 40 € que no han salido (bug 1, 21/12/2026). Con «Lo descuento», `pagadoC` ya es
         la cuota entera. */
      deuC+=pagada?pagadoC:todo;
      if(pagada) nCuotasPag++;
      deuQ+=faltaC;
      const x={id:d.id,c:trozo?todo:pagada?Math.max(0,pagadoC-bl):q.propia-antes,finalC:trozo?0:bl,pagada:pagada||trozo,restar:d.restarPres===true,pagadoC:pagadoC,faltaC:faltaC,
        parcial:!pagada&&!trozo&&st.parcial?{pagado:st.parcial.pagado-antes/100,falta:faltaC/100,cuota:todo/100}:null};
      // Con la nómina retrasada caben dos cuotas de la misma deuda: una sola línea con las dos sumadas (`una`: la última suelta).
      const ya=deudas.find(function(z){ return z.id===d.id; });
      if(!ya){ deudas.push(x); return; }
      ya.una=x.c; ya.c+=x.c; ya.finalC+=x.finalC; ya.pagadoC+=x.pagadoC; ya.faltaC+=x.faltaC; ya.pagada=ya.pagada&&x.pagada; ya.parcial=x.parcial||ya.parcial;
    });
  });
  Object.keys(vistas).forEach(function(id){
    const c=Math.max(0,vistas[id]-(faltanD[id]||0)), x=deudas.find(function(z){ return String(z.id)===id; });
    deuQ+=c; if(x) x.faltaC+=c;
  });
  const resD=reservaDeudasPeriodo(state,P,cadena);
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
  const quedaC=recQ+deuQ+antQ+gasQ+metQ+ahoQ;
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
    nRec:nRec,nCuotasPag:nCuotasPag,recPagado:recC-recQ,sinAportacion:!(ahoPlan>0),inversionIds:inversionIds,nDeu:nDeu,nMet:nMet,deudas:deudas,devolucion:devolucion,traspaso:traspaso,otros:otrosDia,quedaPagar:recQ+deuQ+antQ};
}

/* LO QUE SE COBRA UN MES CORRIENTE, en céntimos, o null si el histórico no permite saberlo: mejor no proponer un límite que
   proponer uno falso (23/12/2026). Se mira cada PAGADOR y el ritmo con el que paga, nunca los meses del calendario: sumando por
   meses, una nómina que se adelanta al día 30 deja un mes con dos y otro con ninguna, y salían 3.600 € de sueldo por 1.800. */
const SUELDO_EXTRA_RE=/\b(extras?|extraordinari[ao]s?|gratificacion(es)?|bonus|atrasos)\b/;
// Lo que rodea al nombre de quien paga: con esto fuera, «Nómina octubre Empresa SL» y «Paga extra Empresa S.L.» son el mismo.
const SUELDO_RUIDO_RE=/\b(nominas?|salarios?|sueldos?|salary|payroll|haberes|pagas?|mensual|mensualidad|abonos?|ingresos?|transferencias?|transf|recibidas?|desde|de|del|la|el|en|a|por|mes|sepa|sl|sa|slu|sau|[a-z]|\w*\d\w*|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|gener|febrer|marc|maig|juny|juliol|agost|setembre|novembre|desembre|january|february|march|april|may|june|july|august|september|october|november|december|ene|feb|mar|abr|jun|jul|ago|sep|sept|oct|nov|dic)\b/g;
function sueldoPagador(e){
  const limpio=function(x){ return recNorm(x).replace(SUELDO_EXTRA_RE," ").replace(SUELDO_RUIDO_RE," ").replace(/\s+/g," ").trim(); };
  // «Movimiento» o «Transferencia inmediata» no dicen quién paga: se mira el concepto.
  return [e.merchant,e.concept,e.note].map(limpio).find(function(x){ return x&&!INGRESO_GENERICO.test(x)&&!TRASPASO_SOLO_RE.test("transf "+x); })||"";
}
/* ¿Puede ser una nómina que te reenvías tú? No dice quién paga, lo llama traspaso, o lo ordenan tu nombre o tu banco. Con una sola
   palabra igual no basta: «García SL» le paga a cualquier García. Si no sabemos cómo te llamas, una transferencia que no es de
   una sociedad puede ser tuya. */
function sueldoQuizaTuyo(state, e){
  const q=sueldoPagador(e), texto=recNorm([e.merchant,e.concept,e.note].join(" "));
  if(!q||/\btraspasos?\b/.test(texto)) return true;
  if((state.accounts||[]).some(function(a){ return a&&a.ent&&(" "+q+" ").indexOf(" "+recNorm(entOf(a.ent).label)+" ")>=0; })) return true;
  const tu=traspasoPalabras(state.settings&&state.settings.profile&&state.settings.profile.fullName).split(" ").filter(Boolean);
  const dice=(q+" "+recNorm(e.obName)).split(" ");
  if(!tu.length) return /\btransf/.test(texto)&&debenPersonaFisica(texto.replace(/\bs ([al])\b/g,"s$1"));
  return tu.filter(function(x){ return dice.indexOf(x)>=0; }).length>=Math.min(2,tu.length);
}
/* ¿Llegaron a cuentas distintas? true, false, o null si falta la cuenta de alguna: el banco solo no lo dice, que en uno puedes tener dos. */
function repOtraCuenta(a, b){
  const x=expenseKnownIdentity(a), y=expenseKnownIdentity(b);
  return x&&y?x!==y:expenseBankOf(a)!==expenseBankOf(b)||null;
}
/* El sueldo de un pagador: {d: día, c: céntimos, x: lleva «extra» en el nombre} por fecha. 0 = no cuenta (acabó hace más de 70
   días, o es una extra suelta); null = no se sabe. */
function sueldoDePagador(filas, hoy){
  const sin=filas.filter(function(f){ return !f.x; }), v=sin.length?sin:filas;
  if(hoy-v[v.length-1].d>70||!sin.length&&v.length===1) return 0;
  const cerca=function(a,b){ return Math.abs(a-b)<=.05*Math.max(a,b); };
  // La cadena más larga de cobros separados un mes (20-40 días: el fin de semana y los festivos mueven la fecha); a igual largo, la de importes más parecidos.
  let fin=null;
  v.forEach(function(f,i){
    f.n=1; f.k=0; f.ant=null;
    for(let j=0;j<i;j++){
      const a=v[j], g=f.d-a.d, k=a.k+(cerca(a.c,f.c)?1:0);
      if(g>=20&&g<=40&&(a.n+1>f.n||a.n+1===f.n&&k>=f.k)){ f.n=a.n+1; f.k=k; f.ant=a; }
    }
    if(!fin||f.n>fin.n||f.n===fin.n&&f.k>=fin.k) fin=f;
  });
  /* Fuera de la cadena cabe UN cobro, una extra sin nombre, y solo con tres dentro. Con más, paga cada quince días o son dos
     sueldos con el mismo nombre. Y sin cobrar en 45 días (la ventana de «Mi ciclo») no se sabe si sigue. */
  const sobran=v.length-fin.n;
  if(sobran>1||fin.n<(sobran?3:2)||hoy-fin.d>45) return null;
  /* Vale la última si se parece a la anterior. Si una de las tres últimas es más alta y las otras dos coinciden, esa llevaba algo
     más (la extra dentro). Una bajada, o nada que coincida, no se adivina. */
  const a=fin.c, b=fin.ant.c, z=fin.ant.ant?fin.ant.ant.c:0;
  if(cerca(a,b)||b>a&&cerca(a,z)) return a;
  return a>b&&cerca(b,z)?b:null;
}
function repSueldoHabitual(state, now){
  const delSet=expenseDeletedSet(state), flows=nominaFlowsOf(state), p=madridYmdParts(now), hoy=Date.UTC(p.y,p.m-1,p.d)/864e5;
  const cerca=[], nominas=[];
  let primera=now, hubo=false;
  (state.expenses||[]).forEach(function(e){
    const ms=e?dateMs(e.date):NaN;
    if(!(ms<=now)||!repViva(e,delSet)) return;
    if(ms<primera) primera=ms;
    const nom=e.amount<=-200&&esNomina(e,flows)&&!traspasoPropioDerivado(e,state,true);
    if(nom) hubo=true;
    if(ms<now-110*864e5) return;
    cerca.push(e);
    if(nom) nominas.push(e);
  });
  // Sin ninguna nómina en el histórico: lo que el Plan espera TODOS los meses (la extra de junio no).
  if(!hubo) return flows.filter(function(f){ return flowMonths(f).length===12; }).reduce(function(a,f){ return a+repCts(f.amount); },0)||null;
  // Con menos de 40 días puede faltar por ver el cobro de otro pagador.
  if(now-primera<40*864e5) return null;
  // Un solo pagador sin aclarar deja la suma a medias: entonces no hay sueldo que decir.
  const quien=new Map(nominas.map(function(e){ return [e,sueldoPagador(e)]; }));
  const suma=function(filas, paga){
    const por=new Map();
    filas.forEach(function(e){
      const k=quien.get(e); if(!por.has(k)) por.set(k,[]);
      por.get(k).push({d:diaCivilDe(e),c:repCts(-e.amount),x:SUELDO_EXTRA_RE.test(recNorm([e.merchant,e.concept,e.note].join(" ")))});
    });
    let t=0;
    por.forEach(function(v,k){
      const c=sueldoDePagador(v.sort(function(a,b){ return a.d-b.d; }),hoy);
      if(c) paga.add(k);
      t=t==null||c==null?null:t+c;
    });
    return t||null;
  };
  const paga=new Set(), total=suma(nominas,paga);
  if(total==null) return null;
  // Lo pendiente en el banco aún no se ha cobrado: puede cambiar o no llegar. Si sin ello sale otro sueldo, no se sabe.
  if(suma(nominas.filter(function(e){ return !e.obPending&&(!e.status||String(e.status).toUpperCase()==="BOOK"); }),new Set())!==total) return null;
  /* La nómina que pasas a otra cuenta tuya, del mismo banco o de otro, llega allí como «Nómina» y sería un sueldo más. Aquí no se
     decide cuál es cuál (los traspasos los reconoce `traspasoPropioDerivado`, la regla del Plan): con la duda, no se propone.
     Si falta la cuenta, solo hay duda cuando hay dos pagadores que sumar. */
  const suman=nominas.filter(function(e){ return paga.has(quien.get(e)); });
  const reenviada=suman.some(function(e){
    const tuya=paga.size>1&&sueldoQuizaTuyo(state,e);
    return cerca.some(function(o){
      const cobro=suman.indexOf(o)>=0, ajena=cobro&&quien.get(o)!==quien.get(e), igual=o!==e&&repCts(Math.abs(o.amount))===repCts(-e.amount);
      if(!(ajena&&tuya)&&!(igual&&(cobro||o.amount>0))) return false;
      const otra=repOtraCuenta(o,e), dias=Math.abs(diaCivilDe(o)-diaCivilDe(e));
      if(otra===false) return false;
      // Entera y sin ver la salida puede llegar días después: menos de 20, que es lo que separa dos meses.
      return ajena&&(tuya||dias<20)||dias<=TRASPASO_VENTANA_DIAS&&(otra||paga.size>1&&o.amount>0);
    });
  });
  return reenviada?null:total;
}
/* LÍMITE DE GASTO SUGERIDO, en céntimos: sueldos − recibos − deudas (petición del dueño, 21/12/2026). Recibos y deudas son los de
   `planReparto`, para que la cuenta sea la misma que enseña el Plan. La cuota de «Restar del presupuesto» ya baja el límite en
   Inicio y en Gastos, y aquí no se resta otra vez; deuda a deuda, porque una cobrada por menos de su cuota abarataba las demás.
   null = no hay nada que proponer. Sin recibos ni deudas saldría el sueldo entero, que no es un límite. Tampoco con dos recibos o dos
   deudas que comparten identificador (no se sabe cuál es cuál), ni con una cuota de «Restar» que este ciclo Inicio no quita por caer
   en el borde: el siguiente sí la quita y ninguna cifra vale para los dos. */
function limiteSugerido(state, nowMs){
  state=state||{};
  const now=nowMs!=null?nowMs:Date.now(), sueldos=repSueldoHabitual(state,now);
  if(sueldos==null) return null;
  if([state.fixed,state.debts].some(function(l){ const ids=(l||[]).filter(Boolean).map(function(x){ return x.id==null?"":String(x.id); }); return ids.indexOf("")>=0||new Set(ids).size<ids.length; })) return null;
  const r=planReparto(state,{nowMs:now,unMes:true});
  if(!(r.rec>0)&&!(r.deu>0)) return null;
  if(r.deudas.some(function(x){ return x.restar&&x.c>0&&!(r.porDeuda[x.id]>0); })) return null;
  const deudas=r.deudas.reduce(function(a,x){ return a+Math.max(0,x.c+x.finalC-(r.porDeuda[x.id]||0)); },0);
  const c=Math.floor((sueldos-r.rec-deudas)/1000)*1000; // a la baja a 10 €: es una propuesta, no una cifra al céntimo
  return c>=10000?{c:c,sueldos:sueldos,rec:r.rec,deudas:deudas}:null;
}

/* LA DESPENSA (22/12/2026): con el límite agotado, Inicio ofrece meter en el presupuesto lo que de verdad sobra este periodo.
   Se guarda como un asiento NEGATIVO y sin meta en `reservaLog`, el registro que ya restan del límite la app, el servidor y las
   versiones anteriores: así suben a la vez Inicio, Gastos, Plan, el mes cerrado, la racha, el widget y los avisos, sin tocar
   `state.budget`. `despensa` es el inicio del periodo y `n` la vez que se usa en él. La unión entre móviles, en `despensaJunta`.
   Ofrecerla, usarla, deshacerla y mantenerla al día va aparte (src/lazy/despensa-oferta.js); aquí queda contarla. */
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
