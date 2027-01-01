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
  const k=[state&&state.debts,state&&state.cuotaNo,state&&state.cuotaAlias,state&&state.cuotaMano];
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
function reservaDeudasParaPresupuesto(state, startMs, cycleStart, nowMs, relojMs){
  if(!repHayInterruptor(state)) return {euros:0};
  /* Una ventana sin principio (Gastos → «Todo», que empieza en −Infinity) no es un periodo de
     presupuesto: no tiene mes del que reservar. Antes se le pedía su mes de Madrid y la app entera
     caía con «Invalid time value» (QA 4.26.272, 1/12/2026). */
  if(!isFinite(startMs)) return {euros:0};
  const P=repPeriodoDe(startMs,cycleStart||null,nowMs);
  // Solo el periodo en curso o futuro: uno ya cerrado (meses pasados, racha, imagen de mes cerrado)
  // queda como sin el interruptor, porque las deudas de HOY no dicen lo que pasó entonces.
  // El reloj es el real: `nowMs` de un mes cerrado apunta a ese mes, no a hoy.
  // `relojMs` es el del toque: el informe pedido el 31 a las 23:59 se dibuja ya en enero y sigue siendo el mes en curso.
  if(P.endMs<=(relojMs!=null?relojMs:Date.now())) return {euros:0};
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
/* ¿Resta el Plan ese cargo en Recibos o en Deudas? Entonces lo que el banco devuelve de él SÍ es dinero que vuelve: sin
   sumarlo, Libre salía 45 de menos con la comisión apuntada como recibo (26/12/2026). No basta con mirar el enlace: al llegar la
   devolución el recibo pasa a «pendiente» (`fixedPaymentFeedClear`) y el Plan lo resta igual.
   Sin enlace, vale el recibo que dice ser una comisión y cuesta parecido, esté en la cuenta que esté. Otro del mismo banco e importe
   solo vale si el banco no escribe «devolución» (`dev`): esas no se sumaban nunca, y con la luz pendiente Libre salía 45 de más.
   Nunca el que ya pagó otro cargo, ni el que está en pausa. Se mira el mes del cargo y, a pocos días, el de antes y el de después: lo
   devuelto de un recibo del ciclo pasado también entra ahora. `usados`: cada recibo explica una sola devolución. */
function repRestaCargo(state, P, x, usados, dev){
  const banco=expenseBankOf(x), c=repCts(x.amount), id=fixedPaymentIdentity(banco,x), dia=madridYmdParts(dateMs(x.date)), diaMs=Date.UTC(dia.y,dia.m-1,dia.d);
  const suyo=cargoDeRecibo(x,state), deuda=x.debtId||repCuotasSinEnlazar(state).get(x);
  const llama=function(z){ return z.obName!=null?z.obName:z.merchant; };
  // Los cargos iguales que siguen cobrados, una vez por importe: buscarlos en cada devolución tardaba un minuto con doscientas.
  const deOtro=function(f){
    const k="cargos|"+banco+"|"+c;
    if(!usados[k]){
      const del=expenseDeletedSet(state), vueltos=new Set();
      (state.expenses||[]).forEach(function(e){ if(e&&repCts(e.amount)===-c&&expenseBankOf(e)===banco) vueltos.add(deshaceCargoQueNoCuenta(e,state)); });
      usados[k]=(state.expenses||[]).filter(function(z){ return z&&repCts(z.amount)===c&&expenseBankOf(z)===banco&&repViva(z,del)&&!vueltos.has(z); });
    }
    return usados[k].some(function(z){
      const q=madridYmdParts(dateMs(z.date));
      return z!==x&&q.y===dia.y&&q.m===dia.m&&(recNameMatch(f.name,llama(z))||recNorm(llama(z))===recNorm(llama(x)));
    });
  };
  const esEl=function(f, ent, importe){
    return (recNameMatch(f.name,llama(x))||/\bcomis(ion|iones)?\b/.test(recNorm(f.name)))&&recSane(importe,Number(x.amount))||!dev&&ent===banco&&repCts(importe)===c;
  };
  const vale=function(k){ if(usados[k]) return false; usados[k]=1; return true; };
  return [0,-1,1].some(function(i){
    const t=dia.y*12+dia.m-1+i, y=Math.floor(t/12), m=t%12+1, hoy=repHoyDe(P,y,m);
    // De otro mes, sin enlace, solo el que vence esos días: el de enero no lo paga lo cobrado el 24 de diciembre.
    const cerca=function(d){ return !i||d!=null&&Math.abs(Date.UTC(y,m-1,d)-diaMs)<=7*864e5; };
    return (state.debts||[]).some(function(d){
      if(!d||suyo||deuda&&d.id!==deuda||!debtCuentaEnMes(d,y,m)) return false;
      return (deuda?i>=0:esEl(d,d.account||"sabadell",debtCuotaIn(d,y,m))&&!debtPaymentState(state,d,y,m,hoy).paid&&cerca(cleanDay(dayOf(d))))&&vale("d"+d.id+"|"+t);
    })||!deuda&&(state.fixed||[]).some(function(f){
      if(!f||suyo&&f.id!==suyo.id||!occursIn(f,m,y)) return false;
      const st=fixedEstadoMes(state,f,y,m,hoy);
      // La misma regla con la que `planChargesMonth` lo deja fuera.
      if(!st.paid&&fixedSinCobroIn(f,y,m)) return false;
      if(suyo) return cerca(dayIn(f,m,y))&&vale("f"+f.id+"|"+t);
      if(reciboVetado(state,f.id,reciboNoIdentidad(x),x.id)) return false;
      const con=reciboPagadoCon(st);
      return (con?con===id:esEl(f,accOf(f),fixedBancoIn(f,m,y))&&!deOtro(f)&&cerca(dayIn(f,m,y)))&&vale("f"+f.id+"|"+t);
    })||!deuda&&(state.oneoffs||[]).some(function(o){
      return oneoffOccurs(o,y,m)&&(suyo?o.id===suyo.id:esEl(o,o.account||"sabadell",Number(o.amount)||0)&&cerca(o.day))&&vale("o"+o.id+"|"+t);
    });
  });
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
/* El saldo inicial del periodo es una cifra de PRESENTACION, no otro presupuesto.
   Solo una cuenta de la nomina, y solo un saldo crudo cuya lectura se puede fechar: el value
   dinamico o una correccion a mano no son un extracto. Si falta identidad, no adivinamos. */
// El importador OB guarda a mediodia local una fecha sin hora; el saldo de esa lectura ya trae su dia.
function repLeida(e,ms,lim){return e.source==="ob"?diaMadrid(e.date)<=diaMadrid(new Date(lim).toISOString()):ms<=lim;}
function repYaTenias(state,P,now,flows,nominaLlego,delSet){
  if(!nominaLlego) return null;
  const filas=state.expenses||[], cuentas=state.accounts||[];
  const noms=filas.filter(function(e){const ms=e&&dateMs(e.date);return repViva(e,delSet)&&nominaAsentada(e)&&ms>=P.startMs&&ms<P.gastoEndMs&&repLeida(e,ms,now)&&Number(e.amount)<=-200&&esNomina(e,flows)&&!nominaEsta(flows.fuera,e)&&!traspasoPropioDerivado(e,state,true);});
  if(!noms.length) return null;
  const bancos=new Set(noms.map(expenseBankOf));
  if(bancos.size!==1) return null;
  const ent=noms.length&&expenseBankOf(noms[0]);
  if(!ent) return null;
  const delBanco=cuentas.filter(function(a){return a&&a.ent===ent;});
  const extra=(state.obAccounts||[]).filter(function(a){return a&&entFromAspsp(a.aspsp)===ent&&!obAccountHidden(state,a);});
  const asigna=function(e){
    if(e.obAcc){const l=delBanco.filter(function(a){return accountOwnsMovement(a,"account",e.obAcc);});return l.length===1?l[0]:null;}
    return delBanco.length===1&&!extra.length?delBanco[0]:null;
  };
  const a=asigna(noms[0]);
  if(!a||noms.some(function(e){return asigna(e)!==a;})) return null;
  // La parte patrimonial no demuestra la parte que le corresponde de cada movimiento.
  const compartida=accountSharePct(state,a,"account");
  if(compartida!=null&&compartida!==100||accountLooksJoint(a.name)||/joint|compart|shared|conjunt/i.test(a.name||"")||a.joint||a.shared||a.goalId||a.metaId||/ahorro|saving|estalvi|meta\b/i.test(a.name||"")||!accDaily(a)&&!accFixed(a)) return null;
  if(!anclaConReglas(a)||!a.anclaReglas.t||a.balSaldo==null||!Number.isFinite(Number(a.balSaldo))) return null;
  const leida=typeof a.anclaReglas.t==="number"?a.anclaReglas.t:Date.parse(a.anclaReglas.t);
  const manual=typeof a.saldoLeidoAt==="number"?a.saldoLeidoAt:Date.parse(a.saldoLeidoAt||"");
  if(!(leida>=P.startMs&&leida<=now)||manual>leida||noms.some(function(e){return !repLeida(e,dateMs(e.date),leida);})) return null;
  let neto=0; const vistos=new Map(), ids=new Map();
  for(const e of filas){
    if(!repViva(e,delSet)||!nominaFirme(e)||expenseBankOf(e)!==ent) continue;
    const ms=dateMs(e.date); if(!(ms>=P.startMs&&repLeida(e,ms,leida))) continue;
    const q=asigna(e); if(q!==a){if(!q&&!e.obAcc) return null;continue;}
    const c=Number(e.amount);if(!Number.isFinite(c)) return null;
    const k=e.extId?JSON.stringify([e.obAcc||"",e.extId,c>0]):e.id!=null?"id:"+e.id:null;
    const firma=JSON.stringify([ms,repCts(c)]);
    if(e.id!=null&&ids.has(String(e.id))){if(ids.get(String(e.id))!==firma) return null;continue;}
    if(k&&vistos.has(k)){if(vistos.get(k)!==firma) return null;continue;}
    if(e.id!=null) ids.set(String(e.id),firma);
    if(k) vistos.set(k,firma);
    neto-=repCts(c);
  }
  // Un recibo vivia en el periodo anterior y aun no tiene cargo ni confirmacion: no dejar
  // disponible esa parte del saldo. No incluir de nuevo un cargo del periodo actual.
  const anterior=repPeriodo(state,P.startMs-1), pendientes=new Set();let pendiente=0;
  for(const mm of anterior.meses){
    const h=madridYmdParts(leida), d=mm.y*12+mm.m<h.y*12+h.m?31:mm.y===h.y&&mm.m===h.m?h.d:0, mes=planChargesMonth(state,mm.m,mm.y,d), proof=paymentEvidenceUI(state,mm.y,mm.m,d);
    for(const x of mes.pendingBills.concat(mes.paidBills)){
      if(!repEsRecibo(x)||x.bank!==ent||x.kind!=="fixed"&&!String(x.id).startsWith("fixed_")||proof.confirmed[x.id]!==false||x.day==null) continue;
      if(!repEnPeriodo(anterior,mm.y,mm.m,x.day,true)||repEnPeriodo(P,mm.y,mm.m,x.day,true)) continue;
      const k=x.id+"|"+mm.y+"|"+mm.m;if(pendientes.has(k)) continue;pendientes.add(k);pendiente+=repCosteRecibo(x);
    }
  }
  return {c:repCts(a.balSaldo)-neto,ent:ent,pendiente:pendiente};
}
function planReparto(state, o){
  o=o||{};
  state=state||{};
  const P=o.periodo||repPeriodo(state,o.nowMs), now=o.nowMs!=null?o.nowMs:Date.now();
  const delSet=expenseDeletedSet(state), flows=nominaFlowsOf(state);
  const viva=function(e){ return repViva(e,delSet); };
  const sinEnlazar=repCuotasSinEnlazar(state);
  /* ---- Entra, y lo que se gastó ---- */
  let entra=0, devolucion=0, traspaso=0, nominaLlego=false, gastado=0, metaGastos={}, inversion=0, otrosDia=0; const inversionIds=[], aMano={};
  // El ciclo entero, no solo su primera nómina: con varios sueldos todas van a «Entran» (21/12/2026).
  const cicloPay=P.cycle&&state.settings&&state.settings.budgetCycle?budgetPaydayOf(state,now):null;
  const cicloInc=cicloPay&&cicloPay.inc;
  const desdePrevio=P.startMs-REP_DIAS_ENTRADA_PREVIA*864e5;
  let nominaAntes=flows.length>0;
  const vueltas={};
  (state.expenses||[]).forEach(function(e){
    if(!e) return;
    const ms=dateMs(e.date), neg=Number(e.amount)<0;
    if(neg&&!nominaAntes&&ms>=desdePrevio&&ms<P.startMs&&e.amount<=-200&&viva(e)&&!CAT_NEUTRAS[e.category]&&esNomina(e,flows)&&!nominaEsta(flows.fuera,e)) nominaAntes=true;
    if(ms<P.startMs||ms>=P.gastoEndMs||!viva(e)) return;
    // El dividendo que TR reinvierte solo ni entra ni se aporta: es la misma cantidad de ida y vuelta (22/12/2026).
    if(dividendoReinvertido(e,state)) return;
    if(neg){
      // «Aportación pareja» (01/12/2026): dinero que entra este mes, pero nunca la nómina ni lo que Gastos netea.
      if(CAT_HOGAR_IN[e.category]){ entra+=repCts(-e.amount); return; }
      // La llegada de un traspaso entre tus bancos que el banco manda como «ingreso»: neutra solo con prueba de que es tuya.
      const propio=traspasoPropioDerivado(e,state,true);
      if(CAT_NEUTRAS[e.category]||propio){ if(e.category==="traspaso"||propio) traspaso+=repCts(-e.amount); return; }
      if(pagoDeTarjeta(e,state)==="seguro") return; // la otra mitad del pago de la tarjeta: no entra nada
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
        // La comisión que el banco devuelve, con la misma función que Inicio y Gastos: aquí seguía sumando en «Entran» (26/12/2026).
        const cargo=nom?null:deshaceCargoQueNoCuenta(e,state);
        const dev=repEsDevolucion(e);
        if(nom||!dev&&!cargo||cargo&&repRestaCargo(state,P,cargo,vueltas,dev)) entra+=c;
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
  /* `o.unMes`: solo los cargos de UN mes, para el límite sugerido. Con la nómina retrasada, o con el recibo del ciclo siguiente ya
     apuntado, de esta nómina salen dos alquileres; un límite mensual resta uno. */
  const unMes=o.unMes?repCargosDeUnMes(state,P,aMano):null;
  let recC=0, recQ=0, nRec=0;
  repMesesDeCargos(P).forEach(function(mm){
    const pack=planChargesMonth(state,mm.m,mm.y,repHoyDe(P,mm.y,mm.m));
    pack.pendingBills.concat(pack.paidBills).forEach(function(x){
      if(!repEsRecibo(x)) return;
      if(unMes?!unMes[x.id+"|"+mm.m]:!aMano[x.id+mm.m]&&!repEnPeriodo(P,mm.y,mm.m,x.day,true)) return;
      const c=repCosteRecibo(x);
      if(o.recibo) o.recibo(x,c); // detalle opcional para explicar, sin cambiar la cuenta
      recC+=c; nRec++;
      if(!x.paid) recQ+=c;
    });
  });
  /* ---- Deudas: tu parte de la cuota (banco + lo descontado de un recibo compartido) y el pago final, que es dinero que sale ---- */
  let deuC=0, deuQ=0; const deudas=[];
  repMesesDeCargos(P).forEach(function(mm){
    (state.debts||[]).forEach(function(d){
      if(!d||!debtCuentaEnMes(d,mm.y,mm.m)) return;
      const dy=cleanDay(dayOf(d));
      if(unMes?!unMes["debt_"+d.id+"|"+mm.m]:!repEnPeriodo(P,mm.y,mm.m,dy,true)) return;
      const hoyM=repHoyDe(P,mm.y,mm.m), q=repCuotaPropia(state,d,mm.y,mm.m,hoyM), bl=repCts(debtBalloonIn(d,mm.y,mm.m));
      if(!(q.cuota>0)&&!(bl>0)) return;
      const st=debtPaymentState(state,d,mm.y,mm.m,hoyM), pagada=!!st.paid;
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
      deuQ+=faltaC;
      const x={id:d.id,c:pagada?Math.max(0,pagadoC-bl):q.propia,finalC:bl,pagada:pagada,restar:d.restarPres===true,pagadoC:pagadoC,faltaC:faltaC,
        parcial:!pagada&&st.parcial?{pagado:st.parcial.pagado,falta:faltaC/100,cuota:todo/100}:null};
      // Con la nómina retrasada caben dos cuotas de la misma deuda: una sola línea con las dos sumadas (`una`: la última suelta).
      const ya=deudas.find(function(z){ return z.id===d.id; });
      if(!ya){ deudas.push(x); return; }
      ya.una=x.c; ya.c+=x.c; ya.finalC+=x.finalC; ya.pagadoC+=x.pagadoC; ya.faltaC+=x.faltaC; ya.pagada=ya.pagada&&x.pagada; ya.parcial=x.parcial||ya.parcial;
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
  // i547: el reparto visual descuenta solo el ingreso que compensa gasto, sin alterar los totales brutos de Gastos.
  const otrosAplicados=Math.min(gastado,otrosDia);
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
  const tenias=entraC==null?null:repYaTenias(state,P,now,flows,nominaLlego,delSet);
  const libreCon=tenias?libre+tenias.c-tenias.pendiente:libre;
  return {yaTenias:tenias?tenias.c:null,yaTeniasEnt:tenias?tenias.ent:null,pendienteAnterior:tenias?tenias.pendiente:0,
    totalCon:tenias?entraC+tenias.c-tenias.pendiente:entraC,
    entraNeto:entraC==null?null:entraC-otrosAplicados, totalConNeto:entraC==null?null:(tenias?entraC+tenias.c-tenias.pendiente:entraC)-otrosAplicados, gasNeto:gasC-otrosAplicados,otrosAplicados:otrosAplicados,libreCon:libreCon,faltaCon:libreCon!=null&&libreCon<0?-libreCon:0,
    libreSiGastasCon:libreCon==null?null:libreCon-gasQ,
    periodo:P,now:now,st:st,entra:entraC,esperaNomina:esperaNomina,trozos:trozos,total:total,libre:libre,falta:falta,
    siGastasTodo:lim!=null&&contra<lim,sinPresupuesto:bud==null,
    faltaP:faltaP,rec:recC,deu:deuC,met:metC,aho:ahoC,gas:gasC,gastado:gastado,contra:contra,presupuesto:lim,presupuestoRaw:limRaw,presupuestoBruto:bud,reservasC:reservasC,despensa:despensaC,inversion:inversion,ahoPlan:ahoPlan,bolsas:bolsas,ahoExtra:ahoExtra,
    previsto:gasQ,libreSiGastas:libre==null?null:libre-gasQ,
    reservaDeudas:resD.total,porDeuda:resD.porDeuda,pasa:pasa,pasaC:pasa?contra-limRaw:0,
    queda:quedaC,qRec:recQ,qDeu:deuQ,qGas:gasQ,qMet:metQ,qAho:ahoQ,saldo:saldoC,hueco:saldoC==null?0:Math.max(0,quedaC-saldoC),
    nRec:nRec,recPagado:recC-recQ,sinAportacion:!(ahoPlan>0),inversionIds:inversionIds,nDeu:deudas.length,nMet:nMet,deudas:deudas,devolucion:devolucion,traspaso:traspaso,otros:otrosDia,quedaPagar:recQ+deuQ};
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
/* LÍMITE DE GASTO SUGERIDO, en céntimos: sueldos − recibos − deudas (petición del dueño, 21/12/2026), dejando un 20 % para ahorrar. Recibos y deudas son los de
   `planReparto`, para que la cuenta sea la misma que enseña el Plan. La cuota de «Restar del presupuesto» ya baja el límite en
   Inicio y en Gastos, y aquí no se resta otra vez; deuda a deuda, porque una cobrada por menos de su cuota abarataba las demás.
   null = no hay nada que proponer. Sin recibos ni deudas saldría el sueldo entero, que no es un límite. Tampoco con dos recibos o dos
   deudas que comparten identificador (no se sabe cuál es cuál), ni con una cuota de «Restar» que este ciclo Inicio no quita por caer
   en el borde: el siguiente sí la quita y ninguna cifra vale para los dos.
   EL 20 % DE LOS SUELDOS ES PARA AHORRAR (regla 50/30/20, 23/12/2026: «me está diciendo que me gaste el resto»). Lo que apartan las
   metas ya baja el límite en Inicio, así que va dentro de ese 20 % y no se quita otra vez; si apartan más, manda lo que apartan. Cuenta
   lo apuntado en este periodo, que es lo que resta Inicio, siga la meta activa, cumplida o borrada: mirando solo las activas, a quien
   cumplía una meta con 630 € se le quitaba el 20 % encima (repaso del 23/12/2026). A eso se suma lo que una regla mensual aún va a
   apartar hasta la próxima nómina, y lo dice `applyReservaMensual`, que es quien lo hará: el asiento es por MES y un ciclo pisa dos, así que
   se le pregunta por hoy y por el día 1 que quede dentro, uno detrás de otro (la meta puede cumplirse con el primero). Previendo solo uno, la
   propuesta cambiaba al apartarse el otro (revisión del 23/12/2026). Con la nómina retrasada no se sabe si el día 1 será de este ciclo, y no
   se prevé. Se le pregunta con la propia propuesta como límite, porque una regla en % depende de ella. La despensa sube el límite de un mes y no entra.
   Con un % y una meta a la que le falta poco, puede haber varias cifras que cuadren consigo mismas o ninguna: al subir el límite, el primer
   apunte cumple la meta y el segundo ya no sale, así que de golpe se aparta menos. Bajando hasta la primera que «cabía» salían 300 €, que
   al reabrir eran 410 (23/12/2026). Se propone la más alta que cuadra y que, con lo de hoy ya apartado, sigue siendo la más alta; si no hay, nada.
   Si el 20 % no cabe, lo que quepa: en Inicio tienen que quedar 100 €, que es lo mínimo que se propone. */
function limiteSugerido(state, nowMs){
  state=state||{};
  const now=nowMs!=null?nowMs:Date.now(), sueldos=repSueldoHabitual(state,now);
  if(sueldos==null||nominaEnDuda(state,now)) return null;
  if([state.fixed,state.debts].some(function(l){ const ids=(l||[]).filter(Boolean).map(function(x){ return x.id==null?"":String(x.id); }); return ids.indexOf("")>=0||new Set(ids).size<ids.length; })) return null;
  const r=planReparto(state,{nowMs:now,unMes:true});
  if(!(r.rec>0)&&!(r.deu>0)) return null;
  if(r.deudas.some(function(x){ return x.restar&&x.c>0&&!(r.porDeuda[x.id]>0); })) return null;
  const deudas=r.deudas.reduce(function(a,x){ return a+Math.max(0,x.c+x.finalC-(r.porDeuda[x.id]||0)); },0);
  const queda=sueldos-r.rec-deudas, diez=function(x){ return Math.floor(x/1000)*1000; }; // a la baja a 10 €: es una propuesta, no una cifra al céntimo
  const c=diez(queda);
  if(!(c>=10000)) return null;
  const restar=r.deudas.reduce(function(a,x){ return a+(r.porDeuda[x.id]||0); },0);
  const tope=Math.max(queda-sueldos/5,10000+restar)+Math.max(0,r.reservasC+r.despensa), log=(state.reservaLog||[]).length, asientos=[now];
  const fin=r.periodo.fin, hoy=r.periodo.hoy; // por día civil: con el móvil en otra zona, el ciclo del 1 al 1 metía el mes siguiente
  if(fin&&fin.d>1&&hoy.y*12+hoy.m<fin.y*12+fin.m) asientos.push(inicioDeMesMs(inicioDeMesMs(now)+35*864e5));
  // Lo que quedaría apartado guardando `x`, y si `x` es justo lo que sale de contar eso.
  const guarda=function(s, cuando, x){ return cuando.reduce(function(a,m){ return applyReservaMensual(a,m); },Object.assign({},s,{budget:x/100})); };
  const cuadra=function(s, x){
    const nuevos=(guarda(s,asientos,x).reservaLog||[]).slice(log);
    return Math.min(c,diez(tope+nuevos.reduce(function(a,y){ return a+repCts(y.amount); },0)))===x;
  };
  for(let x=c;x>=Math.min(c,diez(tope));x-=1000){
    if(!cuadra(state,x)) continue;
    const reabre=guarda(state,[now],x);
    let otra=c;
    while(otra>x&&!cuadra(reabre,otra)) otra-=1000;
    if(otra===x) return {c:x,sueldos:sueldos,rec:r.rec,deudas:deudas};
  }
  return null;
}
/* La línea que explica la propuesta, en unidades enteras de la moneda que se ve (`k`): {s,r,d,a,q}, con s−r−d = q y q−a = la propuesta.
   Cada cifra se redondea sola y podían sumar uno de más o de menos: se corrige en la que más se movió al redondear, no en la propuesta.
   `a` es el ahorro. Si no se ha quitado nada para ahorrar (las metas ya cubren el 20 %), lo que falta hasta la propuesta es solo el
   redondeo a 10 €: llamarlo «ahorro 9 €» engañaba, y va como total de la cuenta (23/12/2026). */
function limiteCuenta(sug, k){
  const x=[sug.sueldos,-sug.rec,-sug.deudas].map(function(c){ return c/100*k; }), queda=sug.sueldos-sug.rec-sug.deudas, q=Math.round(queda/100*k);
  const n=x.map(Math.round);
  for(let v; (v=q-n[0]-n[1]-n[2]);){
    const u=v>0?1:-1, i=[0,1,2].sort(function(a,b){ return u*((x[b]-n[b])-(x[a]-n[a])); })[0];
    n[i]+=u;
  }
  return {s:n[0], r:-n[1], d:-n[2], q:q, a:queda-sug.c<1000?0:q-Math.round(sug.c/100*k)};
}

/* La aportación que propone la hoja de Ahorro cuando no hay ninguna y en el periodo ya se ha invertido (petición del
   dueño, 21/12/2026): lo detectado, en la bolsa de inversión, para que pase a plan sin cambiar el total. El banco solo si
   todos esos movimientos salen del mismo y es un bróker; si no, «Sin banco» (`ent` vacío, como lo guarda la tarjeta: sin
   el campo, su formulario pondría MyInvestor, que nadie ha dicho). null = nada que proponer. */
function aportacionDetectada(state,r){
  if(!r||!r.sinAportacion||!(r.inversion>0)) return null;
  const bancos=(state.expenses||[]).filter(function(e){ return e&&r.inversionIds.indexOf(e.id)>=0; }).map(expenseBankOf);
  const ent=bancos.every(function(b){ return b===bancos[0]; })?bancos[0]:"";
  return {bolsa:"inversion",amount:r.inversion/100,ent:bolsaEnBroker({ent:ent})?ent:""};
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
