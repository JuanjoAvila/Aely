/* ============================================================
   TAB: DEUDAS
   ============================================================ */
// El borrador conserva «1,»/«1.» hasta Guardar: convertirlo en cada pulsación impedía escribir
// decimales (feedback 14/10). Vacío y cero siguen siendo desconocido y sin intereses, respectivamente.
function planEditNumber(raw,optional){
  const text=String(raw==null?"":raw).trim();
  if(text==="") return optional?null:NaN;
  if(!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text)) return NaN;
  const n=Number(text.replace(",","."));
  return Number.isFinite(n)&&n>=0?n:NaN;
}
/* «Baja cada mes» (`amort`) solo se ofrece sin interés: con él la cuota lleva intereses y el modelo
   lineal no sabe separarlos (`deudaDescontable`, rev. t5 R1). El préstamo familiar dado de alta con
   plazo guardaba `amort` = saldo/plazo y no había forma de corregirlo (feedback 1/11/2026). */
function debtEditAmortable(d){ return !debtTieneInteres(d); }
// Los decimales se enseñan con coma, como en el resto de la app («4,5», no «4.5»); `planEditNumber` ya acepta las dos (filtro 253).
const debtEditNum=function(n){ return String(n).replace(".",","); };
// El pendiente con céntimos lleva los dos («1300,50»): con uno solo parecía otra cifra que la de la ficha (26/12/2026).
const debtEditSaldo=function(n){ const v=+n.toFixed(2); return Number.isInteger(v)?String(v):debtEditNum(v.toFixed(2)); };
function debtEditDraft(d){
  const o={name:d.name||"",note:d.note==null?"":String(d.note),balance:debtEditSaldo(debtBalance(d)),monthly:debtEditNum(d.monthly||0),
    day:String(debtChargeDay(d)),months:d.months==null?"":String(d.months),apr:d.apr==null?"":debtEditNum(d.apr)};
  if(debtEditAmortable(d)) o.amort=debtEditNum(+debtAmort(d).toFixed(2));
  return o;
}
/* Cambiar el plazo de una deuda cuya bajada NO es la cuota (préstamo familiar) se validaba contra la
   bajada vieja y no había plazo que encajara: con el plazo nuevo, lo lineal es pendiente/meses que
   quedan, como en el alta. La ligada a la cuota (financiación al 0 %) no se toca: ahí cuota y plazo
   tienen que encajar y la hoja dice con qué cuota. null = no hay nada que proponer. */
function debtEditAmortDePlazo(d,form){
  if(!debtEditAmortable(d)||form.amort===undefined||planEditNumber(form.apr,true)>0) return null;
  const amort=planEditNumber(form.amort,true),monthly=planEditNumber(form.monthly),months=planEditNumber(form.months,true),balance=planEditNumber(form.balance);
  if(!(amort>0)||!(monthly>=0)||Math.round(amort*100)===Math.round(monthly*100)||months==null||!Number.isInteger(months)||!(balance>0)) return null;
  const remaining=months-debtCuotasDesdeAncla(d),principal=Math.round(balance*100)-Math.round((d.balloon||0)*100);
  if(!(remaining>0)||principal<=0) return null;
  return debtEditNum(Math.ceil(principal/remaining)/100);
}
/* AMORTIZAR `amt` de una deuda cuyo pendiente era `bal` (lo que vio el diálogo) → la deuda nueva, o la
   misma si no toca (un diálogo viejo o dos toques seguidos no amortizan dos veces). En curso, el ancla
   no se mueve: baja `value` y el plazo se acorta. Con el plazo ya VENCIDO (dato heredado con pendiente)
   solo baja `value` y el plazo se queda: acortarlo desde las cuotas sin tope dejaba un plazo más largo
   que lo contado y el saldo salía 0 (1.300 en 12×100, debiendo 100, amortizar 50 pintaba 0,00 y los 50
   desaparecían; revisión de dinero 234, H-A1). Alargarlo para cobrar el resto desde hoy tampoco: la
   cuota de este mes, si su día ya pasó, saldría como pagada sin ningún cargo. */
function deudaAmortizada(x, bal, amt){
  const current=debtBalance(x);
  if(current<=0.005 || Math.abs(current-bal)>0.005) return x;
  const applied=Math.min(amt,current), remaining=+(current-applied).toFixed(2);
  // Con interés se cuenta desde hoy: quitarlo del ancla vieja le restaría también los intereses de esos meses.
  const o=debtInteres(x)>0?debtReancla(x,remaining):Object.assign({},x,{value:+(x.value-applied).toFixed(2)});
  const paid=debtCuotasDesdeAncla(x), vencida=x.months!=null&&paid>=x.months, am=debtAmort(x);
  if(debtPlazo(x)){ if(remaining>0.005) return debtPlazoCambia(x,remaining,debtLeft(x)); o.value=+(am*paid).toFixed(2); }
  if(remaining<=0.005){
    // Vencida, el plazo y el pago final ya están contados: quitarlos dejaría el pago final debido.
    if(!vencida){ if(x.months!=null) o.months=paid; delete o.balloon; }
    o.settledAt=new Date().toISOString();
  /* Una bajada de menos de medio céntimo no cuenta cuotas: el plazo se quedaba en las ya pagadas con
     saldo pendiente. Como `debtEditMonths`, sin cuotas que contar el plazo no se toca (revisión 237). */
  }else if(vencida){
    // Con el plazo agotado, lo que queda (99,95 de 100 → 0,05) no es el redondeo de ninguna última cuota
    // (`debtUltimaAjuste` lo daba por cero, DIN-15): se marca para que `debtBalanceAfter` lo respete.
    o.restoDe=o.value;
  }else if(x.months!=null&&!vencida&&Math.round(am*100)>0){ const n=cuotasQueQuedan(remaining-(x.balloon||0),am); o.months=paid+(n>0?n:(x.balloon>0?1:0)); }
  return o;
}
/* Cuotas de `am` que hacen falta para `viaM`, contadas en CÉNTIMOS. En euros, 72,45 / 10,35 da
   7,000000000000001 y el `ceil` sumaba una cuota fantasma que alargaba el plazo un mes (y el asesor
   contaba una cuota menos recortada); restar un pago final también deja ese polvo de coma flotante.
   0 = no queda nada que pagar con cuotas (por debajo de medio céntimo, también). */
function cuotasQueQuedan(viaM, am){
  const v=Math.round(viaM*100), a=Math.round(am*100);
  return v>0&&a>0?Math.ceil(v/a):0;
}
// Cuotas que faltan para cancelar `bal` en una deuda sin plazo, con sus intereses si los lleva. null = no se acaba.
function debtCuotasPara(d, bal){
  const r=debtTipoMes(d);
  if(!r) return cuotasQueQuedan(bal,debtAmort(d));
  const c=debtCuadro(bal,Number(d.monthly),r); return c?c.n:null;
}
/* PRÉSTAMO CON PAGO FINAL (el coche del 08/12: entrada 15.000, 48 × 134,97, pago final 23.636). El modelo
   es nominal y lineal: lo financiado es cuotas × plazo + pago final (30.114,56; la entrada va aparte) y
   cada cuota baja lo suyo. Metido el PRECIO TOTAL A PLAZOS (con la entrada, 45.114,42) y sin plazo, las
   cuotas salían de dividir el pendiente: 335 y fin en 2049. */
// Lo financiado si `v` parece el precio total a plazos (entrada + cuotas × plazo + pago final, ±1 %); si no, null.
function debtPareceTotalPlazos(v,m,n,balloon,down){
  if(!(v>0)||!(m>0)||!(n>0)||!(down>0)) return null;
  const c=Math.round(m*100)*n+Math.round((balloon||0)*100),total=c+Math.round(down*100);
  return Math.abs(Math.round(v*100)-total)<=total*0.01?c/100:null;
}
// Pendiente que encaja con `n` cuotas de `am` y el pago final (la última cuota entera). null = nada que proponer.
function debtEditFit(am,n,balloon){
  const a=Math.round(am*100);
  return n>0&&a>0?(a*n+Math.round((balloon||0)*100))/100:null;
}
// Intereses de un mes si la cuota NO los cubre en una deuda sin plazo: no se acaba
// nunca y no hay fecha de fin que dar. null = la cuota sí los cubre o no aplica.
function debtCuotaNoCubre(d,balance){
  const x=balance*debtInteres(d);
  return balance>0.005&&x>0&&Number(d.monthly)<=x?Math.ceil(x*100)/100:null;
}
/* Cuotas que quedan {n,tot}: las financiaciones lo saben por su plazo; sin plazo (hipoteca/préstamo
   a mano) se ESTIMA con el ritmo de amortización actual. Contadas en céntimos como el resto: en euros,
   72,45 con cuota de 10,35 eran 8 y la fecha de fin salía un mes tarde (revisión 237). Una bajada que
   no llega a medio céntimo no cuenta nada: null, como `debtEditMonths`, mejor que un «acabas» inventado. */
function debtLeftInfo(d){
  const left=debtLeft(d);
  if(left!=null) return {n:left, tot:d.months||left};
  const am=debtAmort(d), bal=debtBalance(d);
  if(!(Math.round(am*100)>0) || !(bal>0.005) || debtCuotaNoCubre(d,bal)!=null) return null;
  const r=debtTipoMes(d);
  if(!r&&debtInteres(d)>0) return null; // un interés que no cuadra con la cuota no da ningún final
  const n=debtCuotasPara(d,bal), tot=debtCuotasPara(d,d.original||bal);
  return n==null?null:{n:n, tot:r?Math.max(n,tot||0):tot};
}
// Un plazo agotado puede dejar céntimos de redondeo o saldo legado: aún debe poder corregirse.
function debtEditFinished(d){ return d.months!=null&&debtPaidCount(d)>=d.months&&debtBalance(d)<=0.005; }
// La sugerencia y el recálculo existente comparten céntimos y última cuota parcial.
function debtEditMonths(d,balance,am,paid){
  const viaM=Math.max(0,Math.round(balance*100)-Math.round((d.balloon||0)*100)),perMonth=Math.round(am*100);
  if(viaM>0&&perMonth<=0) return null;
  return paid+(viaM>0?Math.ceil(viaM/perMonth):(d.balloon>0&&balance>0.005?1:0));
}
/* Cuotas que encajan con deber `balance` y acabar en `n` meses, con intereses: de la que lo salda justo a la última que
   aún no lo salda un mes antes. */
function debtPlazoRango(d,balance,n){
  const r=debtAprNum(d)/1200,fin=Number(d.balloon)||0;
  const q=function(k){ const g=Math.pow(1+r,k); return Math.ceil((balance*g-fin)*r/(g-1)*100-1e-6); };
  if(!(n>0)||!(balance>fin)) return null;
  const lo=q(n),hi=n>1?q(n-1)-1:null;
  return hi==null||hi>=lo?{n:n,min:lo/100,max:hi==null?null:hi/100}:null;
}
/* Editar una deuda con plazo cuando antes o después cuadra con sus intereses (`debtPlazo`). `next` ya trae lo tecleado.
   null = no es de estas y sigue la lineal. */
function debtEditPlazo(d,next,balance,toca){
  const era=debtPlazo(d);
  if(next.months==null||d.months==null||!(balance>0.005)||!(next.monthly>0)||debtBajadaPropia(d)) return null;
  const k=debtCuotasDesdeAncla(next);
  if(era&&!debtTieneInteres(next)){
    // Sin interés vuelve la lineal, desde el pendiente que se veía y en las cuotas que quedan.
    const quedan=next.months-k,fin=Number(next.balloon)||0;
    if(quedan<=0) return {error:"db_err_paid"};
    if(balance<=fin) return null;
    const am=+((balance-fin)/quedan).toFixed(2);
    return {item:Object.assign({},next,{amort:am,value:+(balance+am*k).toFixed(2)})};
  }
  if(!debtTieneInteres(next)) return null;
  if(era){
    if(!toca.term&&!toca.quota) return {item:debtPlazoCambia(next,balance,debtLeft(d))};
    if(toca.term&&next.months<=k) return {error:"db_err_paid"};
    const n=debtPlazoDesde(next,balance,next.months); if(n) return {item:n};
    const rango=toca.term?null:debtPlazoRango(next,balance,next.months-k);
    return rango?{error:"db_err_term_quota",range:rango}:{error:"db_err_term_quota"};
  }
  if(!toca.apr&&!toca.amount&&!toca.term&&!toca.quota) return null;
  /* Hasta hoy se veía la lineal. Si con lo tecleado cuadra desde el principio, el pendiente pasa a ser el del banco;
     si cuadra desde el saldo escrito con las cuotas que quedan, manda ese saldo. */
  if(!toca.amount){
    const x=Object.assign({},next,{amort:+(((Number(next.value)||0)-(Number(next.balloon)||0))/next.months).toFixed(2)});
    if(debtPlazo(x)) return {item:x};
  }
  const n=debtPlazoDesde(next,balance,next.months);
  return n?{item:n}:null;
}
function debtEditResult(d,form){
  const balance=planEditNumber(form.balance),monthly=planEditNumber(form.monthly),day=planEditNumber(form.day),
    months=planEditNumber(form.months,true),apr=planEditNumber(form.apr,true);
  // Vacío o sin el campo (deuda con interés, borradores de antes) = no se toca lo que baja.
  const amortIn=debtEditAmortable(d)&&!(apr>0)?planEditNumber(form.amort,true):null;
  if(!form.name.trim() || [balance,monthly,day,months,apr,amortIn].some(function(n){ return Number.isNaN(n); }) ||
    !Number.isInteger(day)||day<1||day>31 || months!=null&&!Number.isInteger(months)) return {error:"plan_edit_invalid"};
  const next=Object.assign({},d),oldBalance=+debtBalance(d).toFixed(2);
  const amountChanged=balance!==oldBalance,quotaChanged=monthly!==(d.monthly||0),dayChanged=day!==debtChargeDay(d),
    termChanged=months!==(d.months==null?null:d.months),aprChanged=apr!==(debtTieneInteres(d)?debtAprNum(d):d.apr==null?null:d.apr),
    // Tecleada en la hoja (`amortSet`) también cuenta si es la de antes pero la cuota ligada se movió:
    // si no, «cuota 197, baja 250» en una deuda que bajaba 250 se guardaba bajando 197 (rev. lo-descuento B1).
    tiedMoves=quotaChanged&&(d.amort==null||Math.abs(d.amort-(d.monthly||0))<=0.005),
    // Ligada y siguiendo a la cuota en pantalla (bajada = cuota nueva) sigue siendo la ligadura de siempre.
    amortChanged=amortIn!=null&&(tiedMoves?Math.round(amortIn*100)!==Math.round(monthly*100)&&
      (form.amortSet===true||Math.round(amortIn*100)!==Math.round(debtAmort(d)*100)):Math.round(amortIn*100)!==Math.round(debtAmort(d)*100));
  // Cambiar el calendario de una deuda terminada puede reabrirla o reescribir su historia.
  // La guardia también protege llamadas que no pasan por los campos bloqueados de la ficha.
  if(debtEditFinished(d)&&(amountChanged||quotaChanged||dayChanged||termChanged||aprChanged||amortChanged)) return {error:"db_finished_edit_hint"};
  if(form.name.trim()!==(d.name||"")) next.name=form.name.trim();
  if(form.note!==undefined&&form.note!==(d.note==null?"":String(d.note)))next.note=form.note;
  // El alta con plazo pone `amort` lineal (saldo/plazo), no la cuota tecleada: si coinciden (o no hay
  // `amort`), la cuota ES lo que amortiza y se mueven juntas; si difieren (intereses, préstamo familiar
  // que paga 197 y amortiza 250), cambiar la cuota solo cambia lo que se paga, no el calendario (revisión d139).
  const quotaIsAmort=d.amort==null||Math.abs(d.amort-(d.monthly||0))<=0.005;
  if(quotaChanged){ next.monthly=+monthly.toFixed(2); if(quotaIsAmort&&d.amort!=null) next.amort=next.monthly; }
  // Lo que baja, tecleado, manda sobre la ligadura con la cuota; igual a la cuota no hace falta guardarlo.
  if(amortChanged){ next.amort=+amortIn.toFixed(2); if(Math.abs(next.amort-(next.monthly||0))<0.005) delete next.amort; }
  if(amortChanged&&!(amortIn>0)&&balance>0.005) return {error:"db_edit_amort_zero"};
  if(dayChanged) next.day=day;
  if(termChanged){ if(months==null) delete next.months; else next.months=months; }
  if(aprChanged) next.apr=apr;
  // Con pago final hace falta el plazo: sin él el pago final no cae nunca (335 cuotas y fin en 2049, 08/12).
  if(next.balloon>0&&next.months==null&&balance>0.005&&(amountChanged||quotaChanged||dayChanged||termChanged||amortChanged)) return {error:"db_err_globo_plazo"};
  // Plazo nuevo en un préstamo con pago final que no lo tenía: son las cuotas que QUEDAN, desde la próxima.
  if(next.balloon>0&&d.months==null&&termChanged){ const hoy=ymNow(); next.asOf=hoy+(debtCuotasDesdeAncla(Object.assign({},next,{asOf:hoy}))>0?1:0); next.startMonth=next.asOf; }
  // Cambiar el nombre o guardar lo mismo nunca re-ancla ni redondea una deuda heredada; el interés, solo en
  // las que se calculan con él (abajo).
  // Si cambia el saldo, se conserva el contrato anterior: ancla nueva sin plazo, cuotas pagadas
  // intactas con plazo. Mover día/cuota conserva el pendiente real antes de proyectarlo de nuevo.
  // Cambiar lo que baja re-ancla `value` (si no, el saldo de hoy cambiaría hacia atrás: value − amort×pagadas).
  // Con interés, antes o después, también el tipo: el pendiente que se ve no salta al ponerlo ni al quitarlo.
  const conInteres=next.months==null&&(debtInteres(d)>0||debtInteres(next)>0);
  /* Cerrada y sigue a 0: re-anclarla borraba su pasado de la gráfica. La cuota contaría hacia atrás: no se toca. */
  const cerrada=conInteres&&!!(d.settledAt||d.archivedAt)&&!(oldBalance>0.005)&&!(balance>0.005);
  if(cerrada&&(quotaChanged||amortChanged)) return {error:"db_finished_edit_hint"};
  if(aprChanged&&conInteres&&!cerrada) Object.assign(next,debtReancla(next,balance));
  const conPlazo=(amountChanged||quotaChanged||dayChanged||termChanged||aprChanged)&&!amortChanged?
    debtEditPlazo(d,next,balance,{amount:amountChanged,quota:quotaChanged,term:termChanged,apr:aprChanged}):null;
  if(conPlazo&&conPlazo.error) return conPlazo;
  if(conPlazo){ Object.assign(next,conPlazo.item); next.settledAt=null; next.archivedAt=null; }
  else if(!cerrada&&(amountChanged||quotaChanged||dayChanged||termChanged||amortChanged)){
    const am=debtAmort(next),paid=debtCuotasDesdeAncla(next);
    // Plazo y cuota deben cancelar el pendiente: ni cuotas a cero ni principal sin pagar.
    // La última fracción es válida; amort y pago final mantienen su contrato original.
    // También al tocar SOLO la cuota que amortiza: antes se alargaba el plazo en silencio y una cuota
    // que no cubría lo pendiente en el plazo de la hoja se guardaba igual (rechazo de beta 4.26.138.1).
    if((termChanged||quotaChanged&&quotaIsAmort)&&next.months!=null){
      const remaining=next.months-paid,perMonth=Math.round(am*100),principal=Math.round(balance*100)-Math.round((next.balloon||0)*100);
      if(remaining<=0||principal<=(remaining-1)*perMonth||principal>remaining*perMonth){
        // Con la bajada tecleada, el rango de cuotas no dice nada: lo que no encaja es lo que baja.
        if(amortChanged) return {error:"db_err_term_amort"};
        // Con solo la cuota tocada se dice qué cuota encaja: «no encajan» a secas dejaba a la
        // hipoteca heredada sin forma de saber qué valor aceptaba (revisión d139c).
        const lo=remaining>0?Math.ceil(principal/remaining):0,hi=remaining>1?Math.ceil(principal/(remaining-1))-1:null;
        // Sin `amort` y con interés, la cuota real lleva intereses que este cálculo no ve: el rango saldría
        // muy por debajo de lo que paga (481 frente a 700 en la revisión d139d) y engañaría.
        if(quotaChanged&&!termChanged&&principal>0&&lo>0&&(hi==null||hi>=lo)&&!(d.amort==null&&debtTieneInteres(d)))
          return {error:"db_err_term_quota",range:{n:remaining,min:lo/100,max:hi==null?null:hi/100}};
        // Con pago final dice qué pendiente encaja con ese plazo y esa cuota, con botón para usarlo (08/12).
        const fit=next.balloon>0?debtEditFit(am,remaining,next.balloon):null;
        return fit!=null&&Math.abs(fit-balance)>0.005?{range:{fit:fit,n:remaining},error:"db_err_term_quota"}:{error:"db_err_term_quota"};
      }
    }
    // Una cuota a 0 con saldo pendiente deja la deuda parada para siempre. La que no amortiza no pasa
    // por la cuenta de arriba, así que se guardaba sin aviso (revisión d139c: 1.000 € y cuota 0).
    if(quotaChanged&&!(next.monthly>0)&&balance>0.005) return {error:"db_edit_quota_zero"};
    if(termChanged&&months!=null&&balance>0.005&&months<=paid) return {error:"db_err_paid"};
    if(conInteres||amountChanged&&next.months==null){
      Object.assign(next,debtReancla(next,balance)); if(!conInteres) next.asOf=ymNow();
      // Reabrir una que estaba a cero no la hace pagada en los meses de en medio.
      if(oldBalance<=0.005) delete next.cuotaDesde;
    }
    else if(next.months!=null&&paid>=next.months&&!termChanged){
      /* Plazo ya VENCIDO (dato heredado con pendiente): se corrige lo que se debe y el plazo se queda.
         Alargarlo desde las cuotas sin tope la reactivaba y, con el día de cargo pasado, Recibos daba
         por PAGADA una cuota de este mes sin cargo y el neto del banco restaba 100 (revisión de dinero
         234, R2-1). Igual que `deudaAmortizada`. */
      next.value=+(balance+am*next.months+(next.balloon>0?next.balloon:0)).toFixed(2);
    }else{
      // Saldo/día también cambian la proyección: mantener el plazo dejaba principal huérfano.
      // Con la cuota que amortiza no se recalcula: ya se validó contra el plazo que el usuario ve.
      // Si la cuota no amortiza (amort distinta), saldo+cuota a la vez sigue recalculando: si no,
      // nadie miraba el plazo y quedaba principal sin cuotas o cuotas fantasma (revisión d139).
      // Cuenta en céntimos para no añadir una cuota por el error binario de una división exacta.
      // Con otra bajada y el plazo intacto, el plazo sale de ella (y la hoja pide confirmarlo).
      if((amountChanged||dayChanged||amortChanged)&&!(quotaChanged&&quotaIsAmort)&&!termChanged&&next.months!=null&&am>0){
        const calculated=debtEditMonths(next,balance,am,paid);
        if(calculated==null) return {error:"plan_edit_invalid"};
        next.months=calculated;
      }
      next.value=+(balance+am*paid+(next.balloon>0&&next.months!=null&&paid>=next.months?next.balloon:0)).toFixed(2);
    }
    if(balance>0.005){ next.settledAt=null; next.archivedAt=null; }
  }
  /* `saldoBanco` = el saldo de esta deuda con interés lo escribió la persona: no se le pregunta (`debtPideSaldo`, 18).
     Poner solo el tipo cuando ya se habían restado cuotas enteras deja el saldo en duda otra vez. */
  if(amountChanged&&conInteres&&debtInteres(next)>0) next.saldoBanco=true;
  else if(d.saldoBanco===true&&!(debtTipoMes(d)>0)&&debtTipoMes(next)>0&&balance!==+Number(d.value).toFixed(2)) delete next.saldoBanco;
  // «Restar del presupuesto» en la hoja de edición; un borrador sin el campo no lo toca.
  if(form.restarPres!==undefined&&(form.restarPres===true)!==(d.restarPres===true)){ if(form.restarPres===true) next.restarPres=true; else delete next.restarPres; }
  return {item:JSON.stringify(next)===JSON.stringify(d)?d:next};
}
function debtEditExtension(d,form){
  const monthly=planEditNumber(form.monthly),months=planEditNumber(form.months,true);
  if(d.months==null||months!==d.months||!(monthly>0&&monthly<(d.monthly||0))||debtEditResult(d,form).error!=="db_err_term_quota") return null;
  if(debtPlazo(d)){
    const x=debtPlazoDesde(Object.assign({},d,{monthly:+monthly.toFixed(2),day:planEditNumber(form.day),apr:planEditNumber(form.apr,true)}),planEditNumber(form.balance));
    return x&&x.months>months?{months:x.months}:null;
  }
  // El interés sin amortización conocida no permite prometer un plazo con el modelo lineal.
  if(d.amort==null&&(debtTieneInteres(d)||planEditNumber(form.apr,true)>0)) return {error:"db_extend_unknown"};
  const next=Object.assign({},d,{monthly:+monthly.toFixed(2),day:planEditNumber(form.day)});
  if(d.amort!=null&&Math.abs(d.amort-(d.monthly||0))<=0.005) next.amort=next.monthly;
  const n=debtEditMonths(next,planEditNumber(form.balance),debtAmort(next),debtCuotasDesdeAncla(next));
  if(!Number.isSafeInteger(n)||n<=months||debtEditResult(d,Object.assign({},form,{months:String(n)})).error) return null;
  return {months:n};
}
function goalEditDraft(g){
  const d={name:g.name||"",emoji:g.emoji||"🎯",target:String(g.target||0),saved:String(g.saved||0),deadline:g.deadline||"",monthly:g.monthly==null?"":String(g.monthly)};
  if(metaKindDe(g)==="emergencia") d.meses=metaMesesDe(g);
  if(metaKindDe(g)==="libertad") d.tasa=metaTasaDe(g);
  return d;
}
/* `state` solo hace falta para las metas con tipo: su objetivo no viene del formulario (lo que
   traiga `form.target` se ignora), se recalcula con los meses o la tasa elegidos y se guarda la foto. */
function goalEditResult(g,form,state){
  if(metaKindDe(g)) return goalKindEditResult(g,form,state);
  const target=planEditNumber(form.target),saved=planEditNumber(form.saved),monthly=planEditNumber(form.monthly,true);
  if(!form.name.trim()||!(target>0)||Number.isNaN(saved)||Number.isNaN(monthly)) return {error:"plan_edit_invalid"};
  const next=Object.assign({},g);
  if(form.name.trim()!==(g.name||"")) next.name=form.name.trim();
  if(form.emoji!==(g.emoji||"🎯")) next.emoji=form.emoji;
  if(target!==g.target) next.target=+target.toFixed(2);
  if(saved!==(g.saved||0)) Object.assign(next,goalSyncEscribe(state,next,+saved.toFixed(2),"=",uid()));
  if((monthly||null)!==(g.monthly||null)) next.monthly=monthly>0?+monthly.toFixed(2):null;
  if(form.deadline!==(g.deadline||"")) next.deadline=form.deadline||null;
  if(next.target!==g.target||next.saved!==g.saved){ next.done=(next.saved||0)>=next.target; next.doneAt=next.done?(g.doneAt||new Date().toISOString()):null; }
  return {item:JSON.stringify(next)===JSON.stringify(g)?g:next};
}
function goalKindEditResult(g,form,state){
  const saved=planEditNumber(form.saved),monthly=planEditNumber(form.monthly,true);
  if(!form.name.trim()||Number.isNaN(saved)||Number.isNaN(monthly)) return {error:"plan_edit_invalid"};
  let next=Object.assign({},g);
  if(form.name.trim()!==(g.name||"")) next.name=form.name.trim();
  if(form.emoji!==(g.emoji||"🎯")) next.emoji=form.emoji;
  if(saved!==(g.saved||0)) Object.assign(next,goalSyncEscribe(state,next,+saved.toFixed(2),"=",uid()));
  if((monthly||null)!==(g.monthly||null)) next.monthly=monthly>0?+monthly.toFixed(2):null;
  if(form.deadline!==(g.deadline||"")) next.deadline=form.deadline||null;
  if(g.kind==="emergencia"&&form.meses!=null&&metaMesesDe({meses:form.meses})!==metaMesesDe(g)) next.meses=metaMesesDe({meses:form.meses});
  if(g.kind==="libertad"&&form.tasa!=null&&metaTasaDe({tasa:form.tasa})!==metaTasaDe(g)) next.tasa=metaTasaDe({tasa:form.tasa});
  if(state) next=metaConFoto(next,state);
  // El colchón se cumple con lo apartado, como cualquier meta. La Libertad se mide con la cartera
  // (`metaLibertadProgreso`), no con `saved`: aquí no se da por cumplida.
  if(g.kind==="emergencia"&&(next.target!==g.target||next.saved!==g.saved)){ next.done=next.target>0&&(next.saved||0)>=next.target; next.doneAt=next.done?(g.doneAt||new Date().toISOString()):null; }
  return {item:JSON.stringify(next)===JSON.stringify(g)?g:next};
}
function planEditSame(a,b){ return JSON.stringify(a)===JSON.stringify(b); }
function debtEditRateError(s,before,next){
  if(debtTieneInteres(before)||!debtTieneInteres(next)) return "";
  const linked=function(r){ return Array.isArray(r)&&r.some(function(x){ return x&&x.via==="debt"&&x.debtId===before.id; }); };
  const p=madridYmdParts(Date.now()),cur=p.y*12+p.m;
  // La relación sigue viva aunque el recibo esté pausado o aún no toque cobrarlo. Los repartos
  // congelados de pagos anteriores se conservan: quitarlos no es requisito para cambiar el interés.
  const has=(s.fixed||[]).some(function(e){
    if(linked(e.reparto)) return true;
    return Object.keys(e.soloMes||{}).some(function(k){
      const ym=Number(k),o=e.soloMes[k];
      return Number.isInteger(ym)&&ym>=cur&&o&&linked(o.reparto)&&
        (ym>cur||!fixedPaymentState(s,e,p.y,p.m,p.d).paid);
    });
  });
  return has?"db_rate_discount_remove":"";
}
function debtEditTermChange(d,form,result){
  if(!result.item||d.months==null||planEditNumber(form.months,true)!==d.months||result.item.months===d.months) return null;
  return {before:d.months,after:result.item.months,leftBefore:debtLeft(d),leftAfter:debtLeft(result.item)};
}
function debtEditConfirmResult(state,debt,form,confirmed){
  const rows=(state.debts||[]).filter(function(d){return d.id===debt.id;});
  if(rows.length!==1||!planEditSame(rows[0],debt)) return {error:"plan_edit_changed"};
  const result=debtEditResult(rows[0],form);
  if(result.error) return result;
  // La confirmación no autoriza otra proyección si cambió el borrador o pasó el día de cobro.
  if(!planEditSame(result.item,confirmed.item)||!planEditSame(debtEditTermChange(rows[0],form,result),confirmed.change)) return {error:"db_edit_projection_changed"};
  return result;
}
function planEditCommit(s,field,before,next){
  const matches=(s[field]||[]).filter(function(x){ return x.id===before.id; });
  if(matches.length!==1||planEditSame(matches[0],next)||!planEditSame(matches[0],before)) return s;
  if(field==="debts"&&debtEditRateError(s,matches[0],next)) return s;
  return Object.assign({},s,{[field]:s[field].map(function(x){ return x.id===before.id?next:x; })});
}
function usePlanEditSave({state,set,field,item,onClose,showToast,review}){
  const [pending,setPending]=useState(null),[error,setError]=useState(""),[range,setRange]=useState(null);
  const sending=useRef(false),outcome=useRef(null);
  useLayoutEffect(function(){
    if(!pending||!outcome.current) return;
    if(outcome.current.error){ sending.current=false; setPending(null); setError(typeof outcome.current.error==="string"?outcome.current.error:"plan_edit_changed"); return; }
    const rows=(state[field]||[]).filter(function(x){ return x.id===item.id; });
    // La hoja ya no se desmonta aquí sino tras bajar: durante esa salida otra escritura (la nube,
    // un sync) volvía a pasar por este efecto y repetía el cierre y el «Cambios guardados».
    if(rows.length===1&&planEditSame(rows[0],pending)){ outcome.current=null; onClose(); if(showToast) showToast(t("plan_edit_saved")); }
  },[pending,state[field]]);
  const save=function(result){
    if(sending.current) return;
    if(result.error){ setError(result.error); setRange(result.range||null); return; }
    const next=result.item;
    const rateError=field==="debts"?debtEditRateError(state,item,next):"";
    if(rateError){ setError(rateError); setRange(null); return; }
    sending.current=true; const response={error:false}; outcome.current=response; setError(""); setRange(null);
    // Pendiente y escritura comparten prioridad: un Guardar urgente se confirmaba antes de
    // rebasarse sobre una corrección ya en cola y desmontaba la hoja antes de poder avisar.
    React.startTransition(function(){ setPending(next); set(function(s){
      if(review&&!goalSyncEqual(planSyncConflict(s,field,item.id),review)){response.error=true;return s;}
      // Un recibo puede llegar de la nube sin cambiar la deuda que abrió esta hoja.
      const current=field==="debts"?(s.debts||[]).find(function(d){return d.id===item.id;}):null;
      const rateError=field==="debts"?debtEditRateError(s,current||item,next):"";
      if(rateError){response.error=rateError;return s;}
      let changed=field==="debts"&&review&&!(s.debts||[]).some(function(d){return d.id===item.id;})
        ?planSyncRecoverDebt(s,review,next):planEditCommit(s,field,item,next);
      const rows=(changed[field]||[]).filter(function(x){ return x.id===item.id; });
      response.error=rows.length!==1||!planEditSame(rows[0],next);
      if(!response.error&&review)changed=planSyncDiscard(changed,review);
      return changed;
    }); });
  };
  return {save:save,error:error,range:range,pending:!!pending,clearError:function(){setError("");setRange(null);}};
}
function PlanEditSheet({title,onClose,closer,children}){
  const swipe=useSheetSwipe(true,onClose); useBackClose(true,swipe.close);
  // Guardar también cierra bajando la hoja. Con el `onClose` pelado desaparecía de un fotograma
  // al siguiente, hoja y velo a la vez: el «suave parpadeo cuando se cierra solo» de beta
  // 4.26.139.1 (2026-10-17). Apuntar ya guardaba así.
  if(closer) closer.current=swipe.close;
  // Misma hoja que Apuntar/Modificar: con `.tabsheet` el fondo se iba de golpe a negro al 55 % y
  // la hoja subía en 280 ms, justo lo que ya se había rechazado allí (velo 2026-07-17, ritmo
  // 2026-09-23). En beta 4.26.138.1 se leyó como «parpadea o salta» al abrir Deudas y Metas.
  return ReactDOM.createPortal(React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
    React.createElement("div",Object.assign({className:"v4-sheet plan-edit-sheet",role:"dialog","aria-modal":true,"aria-label":title,
      ref:swipe.sheetRef,onClick:function(e){e.stopPropagation();}},swipe.sheetTouch),
      React.createElement("div",{className:"v4-sheet-handle"}),
      React.createElement("div",{className:"plan-edit-head"},React.createElement("h2",{className:"serif"},title),
        React.createElement("button",{type:"button",className:"btn btn-ghost","aria-label":t("gl_cancel"),onClick:swipe.close},"✕")),children)),document.body);
}
function planReviewDraft(current,record){
  const draft=Object.assign({},current);
  (record&&record.fields||[]).forEach(function(k){
    if(["id","owner","user_id","type","paidYm","paidDay","wait","paymentProofs"].indexOf(k)>=0)return;
    if(Object.prototype.hasOwnProperty.call(record.local,k))Object.defineProperty(draft,k,{value:record.local[k],enumerable:true,writable:true,configurable:true});else delete draft[k];
  });
  return draft;
}
function planFixedReviewResult(state,current,record,patch){
  const bad=function(){return {error:"plan_edit_invalid"};},has=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};
  if(!current||!record||record.kind!=="fixed"||record.id!==current.id)return bad();
  if(Object.keys(patch||{}).some(function(k){return ["id","owner","user_id","type","paymentProofs","paidYm","paidDay","wait"].indexOf(k)>=0;}))return bad();
  const draft=Object.assign({},planReviewDraft(current,record),patch||{});
  const number=function(n){return typeof n==="number"&&Number.isFinite(n);},month=function(m){return Number.isInteger(m)&&m>=1&&m<=12;},day=function(d){return d==null||Number.isInteger(d)&&d>=1&&d<=31;};
  if(typeof draft.name!=="string"||!draft.name.trim()||!number(draft.amount)||draft.bankAmount!=null&&!number(draft.bankAmount)||!day(draft.day))return bad();
  if(draft.freq!=null&&["mes","mensual","bimestral","trimestral","semestral","año","anual"].indexOf(draft.freq)<0)return bad();
  if(draft.account!=null&&typeof draft.account!=="string")return bad();
  if(draft.months!=null&&(!Array.isArray(draft.months)||draft.months.some(function(m){return !month(m);})||new Set(draft.months).size!==draft.months.length))return bad();
  if(draft.schedule!=null&&(!Array.isArray(draft.schedule)||draft.schedule.some(function(x){return !x||!month(x.m)||!day(x.day)||!number(x.amt);})||new Set(draft.schedule.map(function(x){return x.m;})).size!==draft.schedule.length))return bad();
  // El grupo local se conserva entero, incluidas sus ausencias. La puerta canónica
  // recibe también los cambios de cuenta/importe para invalidar las marcas como siempre.
  const delta={};new Set(Object.keys(current).concat(Object.keys(draft))).forEach(function(k){if(has(current,k)!==has(draft,k)||!goalSyncEqual(current[k],draft[k]))delta[k]=draft[k];});
  const base=Object.assign({},state,{fixed:(state.fixed||[]).map(function(f){return f.id===current.id?current:f;})});
  let next=base;patchFixedById(function(fn){next=fn(base);},current.id,delta);
  const item=next.fixed.find(function(f){return f.id===current.id;});if(!item)return bad();
  Object.keys(delta).forEach(function(k){if(!has(draft,k))delete item[k];});
  return {item:item};
}
function PlanConflictDot({record}){
  return record?React.createElement("span",{"data-plan-conflict-dot":record.kind,"aria-label":t("plan_conflict_title"),style:{color:"var(--tan)",marginLeft:6}},"●"):null;
}
function PlanConflictSheet({record,current,onReview,onDiscard,onClose}){
  const detail=function(item){
    const rows=[[t("plan_edit_name"),item.name||"—"]];
    if(record.kind==="fixed")rows.push([t("plan_conflict_amount"),item.amount==null?"—":eur(item.amount)],[t("plan_conflict_category"),item.category||item.cat||"—"]);
    else rows.push([t("db_pending"),eur(debtBalance(item))],[t("plan_edit_quota"),item.monthly==null?"—":eur(item.monthly)],[t("plan_conflict_note"),item.note||"—"]);
    rows.push([t("fj_day"),item.day==null?"—":String(item.day)]);
    rows.push([t("plan_conflict_account"),item.account?entOf(item.account).label:"—"]);
    if(record.kind==="fixed"){
      const frequency={mes:"gb_freq_m",bimestral:"gb_freq_2m",trimestral:"gb_freq_3m",semestral:"gb_freq_6m",año:"gb_freq_y",anual:"gb_freq_y"};
      rows.push([gbTxt("gb_step_how_often"),frequency[item.freq]?gbTxt(frequency[item.freq]):item.freq||"—"]);
      if(Array.isArray(item.months)&&item.months.length)rows.push([gbTxt("gb_months_q"),item.months.map(function(m){return monthShort(m-1);}).join(", ")]);
      if(Array.isArray(item.schedule)&&item.schedule.length)rows.push([gbTxt("gb_step_when"),item.schedule.map(function(x){return monthShort(x.m-1)+" · "+(x.day||"—")+" · "+(x.amt==null?"—":eur(x.amt));}).join("; ")]);
    }else{
      if(item.months!=null)rows.push([t("db_months_ph"),String(item.months)]);
      if(item.apr!=null)rows.push([t("da_rate"),String(item.apr)]);
    }
    return React.createElement("dl",{style:{margin:"8px 0 16px"}},rows.map(function(r){return React.createElement("div",{key:r[0],style:{display:"flex",justifyContent:"space-between",gap:12}},React.createElement("dt",null,r[0]),React.createElement("dd",{style:{margin:0,overflowWrap:"anywhere"}},r[1]));}));
  };
  return React.createElement(PlanEditSheet,{title:t("plan_conflict_title"),onClose:onClose},
    React.createElement("div",{"data-plan-conflict":record.kind},
      React.createElement("h3",null,t("plan_conflict_current")),detail(current),
      React.createElement("h3",null,t("plan_conflict_local")),detail(record.local),
      React.createElement("button",{type:"button",className:"btn btn-primary btn-block",onClick:onReview},t("plan_conflict_review")),
      React.createElement("button",{type:"button",className:"btn btn-ghost btn-block",onClick:onDiscard},t("plan_conflict_discard"))));
}
function debtNeedsChargeDay(d){ return !!d&&debtActive(d)&&!d.settledAt&&!d.archivedAt&&cleanDay(dayOf(d))==null; }
function DebtDayPrompt({debt,onOpen}){
  if(!debtNeedsChargeDay(debt)) return null;
  return React.createElement("button",{type:"button",className:"link","data-debt-day-id":debt.id,
    "aria-label":debt.name+" · "+t("db_day_prompt"),style:{display:"block",minHeight:44,textAlign:"left",color:"var(--mint)",textDecoration:"underline",textUnderlineOffset:3},
    onClick:function(){ onOpen(debt); }},t("db_day_prompt"));
}
function DebtEditSheet({debt,state,set,onClose,onDelete,onAmortize,showToast,review,recovery,initialFocus}){
  const [form,setForm]=useState(function(){
    const source=planReviewDraft(debt,review),draft=debtEditDraft(source);
    // Revisar un conflicto conserva el día local aunque la copia remota aún no tenga uno.
    if(initialFocus==="day"&&!recovery&&debtNeedsChargeDay(debt)&&cleanDay(dayOf(source))==null) draft.day="";
    draft.restarPres=source.restarPres===true;
    return draft;
  });
  // Amortizar desde la ficha (decisión del dueño, 18/11/2026) cierra la hoja al aplicarse: su borrador
  // lleva el pendiente de antes y «Guardar cambios» lo devolvería. Con algo ya tecleado no se ofrece
  // por lo mismo, para no tirar lo escrito.
  const formInicial=useRef(form).current;
  const tocado=Object.keys(form).some(function(k){ return form[k]!==formInicial[k]; });
  const viva=(state.debts||[]).find(function(x){ return x.id===debt.id; });
  /* Si «Baja la deuda» va ligada a la cuota se decide UNA vez, con la deuda tal y como se abre. Antes
     se decidía en cada tecla comparando los dos campos en vivo: en un préstamo familiar (paga 197,
     baja 250) la cuota pasaba un instante por «250» al teclearla, la bajada se enganchaba y se
     guardaba sin sus 250 (revisión independiente de la 4.26.214). Con la misma tolerancia que el
     guardado (`quotaIsAmort`): una cuota guardada con tres decimales (197,333) y sin bajada propia
     abre la bajada a 197,33 y es la misma ligadura. */
  const tied=useRef(function(){
    if(form.amort===undefined) return false;
    const a=planEditNumber(form.amort,true),m=planEditNumber(form.monthly);
    return Number.isFinite(a)&&Number.isFinite(m)?Math.abs(a-m)<=0.005:a===m;
  }()).current;
  const [attempt,setAttempt]=useState(0),errorRef=useRef(null);
  const finished=debtEditFinished(debt);
  const closer=useRef(null);
  const save=usePlanEditSave({state:state,set:set,field:"debts",item:debt,review:review,onClose:function(){ closer.current?closer.current():onClose(); },showToast:showToast});
  const extension=save.error?debtEditExtension(debt,form):null;
  // El rechazo puede quedar bajo el borde de la hoja. Cada Guardar vuelve a mostrarlo, incluso
  // si se repite el mismo error: el borrador y las guardas financieras no cambian (18/10).
  // Suave, como en el resto de hojas: el salto seco desorientaba (auditoría de diseño 14/11).
  useLayoutEffect(function(){
    if(save.error&&errorRef.current){ errorRef.current.focus({preventScroll:true}); errorRef.current.scrollIntoView({block:"center",behavior:mcReduced()?"auto":"smooth"}); }
  },[save.error,save.range,attempt]);
  const [confirmPending,setConfirmPending]=useState(false),confirming=useRef(false),latest=useRef(null);
  useLayoutEffect(function(){ latest.current={state:state,form:form,save:save}; });
  useEffect(function(){ return function(){latest.current=null;}; },[]);
  // El editor legado compara contra el día 1 de respaldo: elegirlo expresamente desde el
  // aviso debe persistir ese campo, sin cambiar las validaciones ni los cálculos del editor.
  const chosenDayResult=function(result,draft){
    if(initialFocus==="day"&&!recovery&&debtNeedsChargeDay(debt)&&result.item&&!result.error&&
      planEditNumber(draft.day)===1&&cleanDay(dayOf(result.item))==null)
      return Object.assign({},result,{item:Object.assign({},result.item,{day:1})});
    return result;
  };
  const submit=function(){
    if(confirming.current||save.pending) return;
    setAttempt(function(n){return n+1;});
    const result=debtEditResult(debt,form);
    if(recovery&&result.item)result.item=Object.assign({},result.item,{restoredAt:new Date().toISOString()});
    const change=debtEditTermChange(debt,form,result);
    if(!change){ save.save(chosenDayResult(result,form)); return; }
    confirming.current=true; setConfirmPending(true);
    askConfirm({title:t("db_edit_term_confirm"),sub:tf(change.after===1?"db_edit_term_summary_one":"db_edit_term_summary",change),ok:t("db_savechanges"),cancel:t("db_edit_term_cancel")}).then(function(yes){
      confirming.current=false; const current=latest.current;
      if(!current) return;
      setConfirmPending(false);
      if(!yes) return;
      current.save.save(chosenDayResult(debtEditConfirmResult(current.state,debt,current.form,{item:result.item,change:change}),current.form));
    });
  };
  const amortOn=form.amort!==undefined&&!(planEditNumber(form.apr,true)>0);
  /* Las celdas se teclean con el teclado propio de la hoja: lo que antes hacía cada `onChange` (el plazo recalcula lo que baja,
     la cuota arrastra a la bajada ligada, teclear la bajada la suelta) se aplica aquí al campo que cambió. */
  const setVals=function(upd){
    setForm(function(o){
      const f=Object.assign({},typeof upd==="function"?upd(o):upd);
      const key=Object.keys(f).find(function(k){ return f[k]!==o[k]; });
      // Se ve antes de guardar: el plazo nuevo mueve lo que baja (si va por libre de la cuota).
      if(key==="months"){ const a=debtEditAmortDePlazo(debt,f); if(a!=null) f.amort=a; }
      // Ligada y sin tocar, lo que baja sigue a la cuota en pantalla: lo que se ve es lo que se guarda.
      // Con `tied` fijo, borrar la cuota o dejarla mal formada a medias tampoco suelta el vínculo
      // (antes NaN!==NaN lo soltaba y Guardar fallaba: INC1810, beta 4.26.213).
      if(key==="monthly"&&tied&&!f.amortSet&&f.amort!==undefined) f.amort=f.monthly;
      if(key==="amort") f.amortSet=true;
      return f;
    });
  };
  // Una deuda terminada o recuperada solo deja corregir el nombre y la nota (los campos del resto quedan apagados).
  const dis=finished||!!recovery;
  const cell=function(key,label,kind,unit){ return {key:key,label:t(label),kind:kind,unit:unit,dis:dis}; };
  const quedaDeuda=viva&&debtBalance(viva)>0.005;
  return React.createElement(AddHoja,{keysIntoView:true,title:t("db_edit_title"),onClose:onClose,closer:closer,attr:"data-debt-field",testid:"debt-edit-form",
    name:form.name,setName:function(v){ setForm(function(o){ return Object.assign({},o,{name:v}); }); },namePh:t("db_concept"),
    amtKey:"balance",amtLabel:t("db_pending"),amtDis:dis,vals:form,setVals:setVals,actKey:initialFocus==="day"&&!recovery?"day":undefined,
    cells:[cell("monthly","ah_cuota","dec","€"),cell("day","ah_dia_cobro","int"),cell("months","ah_plazo","int",t("ah_meses")),cell("apr","da_rate","dec","%")],
    more:{cells:amortOn?[Object.assign(cell("amort","db_amort_ph","dec","€"),{wide:true})]:[],children:React.createElement(React.Fragment,null,
      amortOn&&React.createElement("div",{className:"dbx-help"},t("db_amort_hint")),
      React.createElement("input",{className:"pr6-search af-note","data-debt-field":"note",value:form.note,placeholder:t("plan_conflict_note"),"aria-label":t("plan_conflict_note"),
        onChange:function(e){ const v=e.target.value; setForm(function(o){ return Object.assign({},o,{note:v}); }); }}))},
    ctaOn:!save.pending&&!confirmPending,ctaLabel:t("db_savechanges"),ctaAct:recovery?"plan-orphan-save":undefined,onSave:submit,
    del:recovery?null:{label:t("db_delete_short"),aria:t("db_delete"),onClick:function(){ onDelete(debt); }},
    notes:React.createElement(React.Fragment,null,
      finished&&React.createElement("div",{className:"dbx-help"},t("db_finished_edit_hint")),
      save.error&&React.createElement("div",{className:"hint dbx-err",role:"alert",tabIndex:-1,ref:errorRef},t(save.error),
        // En euros como el campo, no con eur(): esa pasa a la moneda de visualización (revisión d139d).
        save.range&&save.range.fit!=null&&" "+tf("db_err_fit",{n:save.range.n,x:NF.format(save.range.fit)+" €"}),
        save.range&&save.range.fit==null&&" "+(save.range.max==null?tf("db_err_quota_min",{n:save.range.n,min:NF.format(save.range.min)+" €"}):
          tf("db_err_quota_range",{n:save.range.n,min:NF.format(save.range.min)+" €",max:NF.format(save.range.max)+" €"}))),
      save.range&&save.range.fit!=null&&React.createElement("button",{type:"button",className:"btn dbx-soft","data-act":"debt-usar-fit",disabled:save.pending||confirmPending,onClick:function(){
        setForm(Object.assign({},form,{balance:debtEditNum(save.range.fit)}));save.clearError();
      }},tf("db_usar_x",{x:NF.format(save.range.fit)+" €"})),
      extension&&extension.error&&React.createElement("div",{className:"hint dbx-err",role:"status"},t(extension.error)),
      extension&&extension.months&&React.createElement("button",{type:"button",className:"btn dbx-soft",disabled:save.pending||confirmPending,onClick:function(){
        const current=debtEditExtension(debt,form);
        if(current&&current.months){setForm(Object.assign({},form,{months:String(current.months)}));save.clearError();}
      }},tf("db_extend_term",{n:extension.months})),
      // Botón y su porqué en un mismo bloque: sueltos, la línea quedaba más cerca de «Eliminar esta deuda»
      // y parecía avisar de ese botón (filtro de diseño 242b).
      onAmortize&&!recovery&&!review&&quedaDeuda&&React.createElement("div",{className:"debt-amort-wrap"},
        React.createElement("button",{type:"button",className:"btn dbx-soft v4-debt-amort","data-act":"debt-amortize",
          disabled:tocado||save.pending||confirmPending,onClick:function(){
            onAmortize(viva,function(){ closer.current?closer.current():onClose(); });
          }},t("v4_amort_now")),
        // Apagado sin decir por qué parecía roto (filtro de diseño 242). Guardar y amortizar de un toque
        // se descartó: Guardar puede pedir confirmación del plazo o rechazar la cuota, y amortizar sobre un
        // borrador a medio validar es justo lo que hay que evitar.
        tocado&&React.createElement("div",{className:"hint rise","data-testid":"debt-amortize-save-first"},t("db_amortize_save_first"))))},
    // El interruptor va con lo que se guarda: el mismo que la ficha de la deuda, sin la cuenta de arriba.
    !finished&&quedaDeuda&&React.createElement(RptRestarHoja,{state:state,on:form.restarPres===true,cuota:planEditNumber(form.monthly,true),
      onToggle:function(){ setForm(function(o){ return Object.assign({},o,{restarPres:!(o.restarPres===true)}); }); }}));
}
/* Hoja de meta: la comparten el alta y la edición para que sean la misma (objetivo grande y teclado propio como en
   Añadir recibo; ya ahorrado y fecha en celdas; «al mes» plegado; emoji junto al nombre). La fecha usa el calendario
   de la app y no el selector de mes nativo, que salía sin estilo (filtro 253). `attr` es el data-* que ya usaban los e2e. */
// ¿El borrador de la hoja deja la meta cumplida (ahorrado >= objetivo)? Es lo que decide si hay interruptor.
function metaFormCumplida(form){
  const tg=parseFloat(String(form.target).replace(',','.'))||0, sv=parseFloat(String(form.saved).replace(',','.'))||0;
  return tg>0&&sv>=tg;
}
function GoalHoja({form,setForm,attr,title,onClose,closer,ctaLabel,ctaOn,onSave,notes,del,state,kind,goal}){
  const [dlCal,setDlCal]=useState(false), [emoOpen,setEmoOpen]=useState(false);
  const set1=function(patch){ setForm(function(o){ return Object.assign({},o,patch); }); };
  // Un emoji que no está en la lista (el de una meta antigua) se suma al principio: si no, ninguno salía marcado (filtro 253b).
  const emojis=form.emoji&&GOAL_EMOJIS.indexOf(form.emoji)<0?[form.emoji].concat(GOAL_EMOJIS):GOAL_EMOJIS;
  /* Vacíos, «Al mes» y «Ya ahorrado» decían «0 €» con la meta contando 550 €/mes de la aportación o el saldo de sus cuentas
     (#991, capturas del 10/12): de gris, lo que cuenta la meta mientras él no escriba otra cifra. */
  const phLib=kind==="libertad"&&state?aportacionMetaCts(state,"libertad"):0, phCol=kind==="emergencia"&&state?aportacionMetaCts(state,"emergencia"):0;
  const efCol=kind==="emergencia"&&state&&goal?colchonEfectivo(goal,state,metaObjetivo(goal,state)):null;
  const amtPh=phLib>0?eur0(phLib/100):efCol&&efCol.activo?eur0(efCol.cuenta):undefined;
  return React.createElement(AddHoja,{amtPh:amtPh,keysIntoView:!!state,title:title,onClose:onClose,closer:closer,attr:attr,testid:"goal-add-form",
    name:form.name,setName:function(v){ set1({name:v}); },namePh:t("gl_name_ph"),
    nameLead:React.createElement("button",{type:"button",className:"rpa-emo","aria-label":t("ah_icono"),"aria-expanded":emoOpen,[attr]:"emoji",onClick:function(){ setEmoOpen(!emoOpen); }},form.emoji||"🎯"),
    // Colchón y Libertad no tienen objetivo que teclear (sale del gasto real): el campo grande es lo ahorrado en el
    // colchón y el «Al mes» en la Libertad, cuyo ahorrado es la cartera y no se escribe.
    amtKey:kind==="emergencia"?"saved":kind==="libertad"?"monthly":"target",amtLabel:t(kind==="emergencia"?"ah_ya_ahorrado":kind==="libertad"?"ah_al_mes":"ah_objetivo"),vals:form,setVals:setForm,
    cells:(kind?[]:[{key:"saved",label:t("ah_ya_ahorrado"),kind:"dec",unit:"€"}]).concat([
      {key:"deadline",label:t("ah_fecha"),text:form.deadline?monthLong(+form.deadline.slice(5,7)-1)+" "+form.deadline.slice(0,4):t("gl_deadline_none"),on:dlCal,onTap:function(){ setDlCal(!dlCal); }}]),
    more:kind==="libertad"?undefined:{cells:[{key:"monthly",label:t("ah_al_mes"),kind:"dec",unit:"€",ph:phCol>0?eur0(phCol/100):undefined}]},
    ctaOn:ctaOn,ctaLabel:ctaLabel,onSave:onSave,notes:notes,del:del},
    // «Restar del presupuesto»: lo que antes era la tarjeta «Ahorro mensual» (una regla de reserva por meta), ahora dentro de la hoja
    // y con el mismo interruptor que las deudas. Aparta el «Al mes» de la meta de tu presupuesto.
    // Una meta ya cumplida no reserva nada: sin interruptor (como en las deudas liquidadas), no uno que parezca encendido (H2-H4).
    state&&!metaFormCumplida(form)&&React.createElement(RptRestarHoja,{state:state,on:form.restarPres===true,
      sub:(function(){ const m=planEditNumber(form.monthly,true); return m>0?tf("rpt_resta_s",{x:rptC(Math.round(m*100))}):t("rpt_m_sin_ritmo"); })(),
      onToggle:function(){ set1({restarPres:!(form.restarPres===true)}); }}),
    emoOpen&&React.createElement("div",{className:"emoji-pick"},emojis.map(function(e){
      return React.createElement("button",{key:e,type:"button",className:form.emoji===e?"on":"","aria-pressed":form.emoji===e,onClick:function(){ set1({emoji:e}); setEmoOpen(false); }},e);
    })),
    dlCal&&React.createElement(McCal,{soloMes:true,value:form.deadline?form.deadline+"-01":"",onPick:function(iso){ set1({deadline:String(iso).slice(0,7)}); setDlCal(false); }}),
    dlCal&&form.deadline&&React.createElement("button",{type:"button",className:"v4-chip",style:{alignSelf:"flex-start"},onClick:function(){ set1({deadline:""}); setDlCal(false); }},t("gl_deadline_none")));
}
/* Las reglas de reserva de UNA meta según el interruptor de su hoja (las que ya guardaba la tarjeta «Ahorro mensual»; el motor
   es el de siempre: `addReservaRule`/`editReservaRule`/`removeReservaRule`). Encendido sin reglas = una mensual de importe fijo
   igual al «Al mes»; con una sola de esas, se actualiza su importe; las que tienen % o venían del reparto por ingreso no se tocan
   mientras siga encendido. Apagado quita las de esa meta (el motor libera lo ya apartado). PURA. */
function metaReservaSync(s,goalId,on,monthly,ruleId){
  const reglas=((s.settings&&s.settings.reservaRules)||[]).filter(function(r){ return r&&r.goalId===goalId; });
  if(!on){ let n=s; reglas.forEach(function(r){ n=removeReservaRule(n,r.id); }); return n; }
  if(!(monthly>0)) return s;
  const v=+monthly.toFixed(2);
  if(!reglas.length) return addReservaRule(s,{id:ruleId,name:"",kind:"fixed",value:v,goalId:goalId,mensual:true});
  const una=reglas.length===1&&reglas[0].mensual===true&&reglas[0].kind==="fixed"?reglas[0]:null;
  if(una&&una.value!==v) return editReservaRule(s,una,{name:una.name||"",kind:"fixed",value:v,goalId:goalId});
  return s;
}
/* Una meta nueva y cómo entra en el estado. La usan «Nueva meta» y el chat de la ardilla: las dos tienen que dar la misma. PURAS.
   Con el mismo `g` dos veces entra una (doble toque), y con `ruleId` su reserva nace en la MISMA escritura: necesita que la meta exista
   y no esté cumplida. */
function metaNueva(f){
  const done=(f.saved||0)>=f.target, ya=new Date().toISOString();
  const g={id:uid(),name:f.name||t("gl_newdefault"),emoji:f.emoji||"🎯",target:f.target,saved:f.saved||0,deadline:f.deadline||null,monthly:f.monthly>0?f.monthly:null,color:"#5FD08A",createdAt:ya,done:done,doneAt:done?ya:null};
  return goalSyncEscribe(null,g,g.saved,"=",uid());
}
function metaCrear(s,g,ruleId){
  if((s.goals||[]).some(function(x){ return x.id===g.id; })) return s;
  const n=Object.assign({},s,{goals:(s.goals||[]).concat([g])});
  return ruleId&&g.monthly>0&&!g.done?metaReservaSync(n,g.id,true,g.monthly,ruleId):n;
}
function metaTieneRegla(state,goalId){ return ((state.settings&&state.settings.reservaRules)||[]).some(function(r){ return r&&r.goalId===goalId; }); }
function GoalEditSheet({goal,state,set,onClose,onDelete,showToast}){
  const [form,setForm]=useState(function(){ return Object.assign(goalEditDraft(goal),{restarPres:metaTieneRegla(state,goal.id)&&reservaMetaActiva(state,goal.id)}); });
  const closer=useRef(null), ruleId=useRef(uid()).current, formRef=useRef(form); formRef.current=form;
  const inactivaAlAbrir=useRef(!reservaMetaActiva(state,goal.id)).current;
  // Las reglas se ajustan cuando la meta ya se ha guardado (la regla necesita su meta viva); si el guardado se rechaza, no se toca nada.
  const save=usePlanEditSave({state:state,set:set,field:"goals",item:goal,onClose:function(){
    const f=formRef.current, m=planEditNumber(f.monthly,true);
    // Meta ya inactiva al abrir y sin tocar nada: sus reglas no se tocan (no hay interruptor que las represente). Meta activa que el borrador deja cumplida: deja de reservar.
    if(inactivaAlAbrir&&f.restarPres!==true){ closer.current?closer.current():onClose(); return; }
    const on=f.restarPres===true&&!metaFormCumplida(f);
    set(function(s){ return metaReservaSync(s,goal.id,on,m,ruleId); });
    closer.current?closer.current():onClose(); },showToast:showToast});
  const aportado=metaConAportes(goal,state).aportado;
  return React.createElement(GoalHoja,{title:t("gl_edit_title"),form:form,setForm:setForm,attr:"data-goal-field",onClose:onClose,closer:closer,state:state,kind:metaKindDe(goal),goal:goal,
    ctaOn:!save.pending,ctaLabel:t("gl_save"),onSave:function(){ save.save(goalEditResult(goal,form,state)); },
    del:{label:t("gl_delete"),onClick:function(){ onDelete(goal); }},
    notes:(aportado>0||save.error)&&React.createElement(React.Fragment,null,
      // Lo marcado desde Gastos NO está en este campo (se suma al vuelo): se dice para que no lo apunte otra vez.
      aportado>0&&React.createElement("div",{className:"hint","data-testid":"goal-edit-from-gastos"},tf("gl_from_gastos",{x:eur(aportado)})),
      save.error&&React.createElement("div",{className:"hint",role:"alert"},t(save.error)))});
}
/* ASESOR DE AMORTIZACIÓN (#11) — «¿cuándo amortizar?»
   El interés (TIN) es opcional por deuda (d.apr, se edita en su hoja): con él la tarjeta
   estima intereses ahorrados, el coste de esperar y compara contra el efectivo remunerado
   (interestApr de las cuentas, p.ej. TR). Sin él, al menos simula cuántas cuotas te quitas.
   Los números salen del mismo cuadro que el saldo (`debtTipoMes`): son una estimación honesta,
   no la liquidación exacta del banco.
   Solo informa: amortizar se hace desde «Amortizar ahora», dentro de la ficha de cada deuda
   (decisión DIS-26, 15/11/2026: dos puertas al mismo dinero eran una de más; el botón pasó de la
   tarjeta a la ficha el 18/11). */
// Cuotas que quita un importe: la usan el asesor y el diálogo de amortizar, para que los dos
// cuenten lo mismo. null sin plazo ni interés (no hay cuotas que contar). Con interés y sin plazo lleva además el
// `ahorro`: los intereses de aquí al final con el pendiente de hoy menos los que quedan tras amortizar.
function amortRecorte(d,amt){
  const am=debtAmort(d);
  // Bajada por debajo de medio céntimo: no hay cuotas que contar (ver `deudaAmortizada`).
  const r=debtTipoMes(d);
  if(r&&d.months!=null){
    // Por debajo del pago final queda un solo cobro, con los intereses de ese mes.
    const q=Number(d.monthly), fin=Number(d.balloon)||0, bal=debtBalance(d), nb=+(bal-amt).toFixed(2), hoy=debtLeft(d);
    const t=nb>fin?debtPlazoDesde(d,nb,d.months)||debtPlazoDesde(d,nb):null;
    if(nb>fin&&!t) return null;
    const n=t?t.months-debtPaidCount(d):nb>0.005?1:0;
    const x=q*(hoy-1)+debtPlazo(d).ultima+fin-bal, y=t?q*(n-1)+debtPlazo(t).ultima+fin-nb:nb*r;
    return {leftNow:hoy, leftNew:n, cut:Math.max(0,hoy-n), ahorro:Math.max(0,x-y)};
  }
  if(r){
    const q=Number(d.monthly), bal=debtBalance(d), a=debtCuadro(bal,q,r), z=debtCuadro(+(bal-amt).toFixed(2),q,r);
    return a&&z?{leftNow:a.n, leftNew:z.n, cut:Math.max(0,a.n-z.n), ahorro:Math.max(0,a.i-z.i)}:null;
  }
  if(d.months==null || !(Math.round(am*100)>0)) return null;
  const leftNow=debtLeft(d), nb=+(debtBalance(d)-amt).toFixed(2);
  const n=cuotasQueQuedan(nb-(d.balloon||0),am);
  const leftNew=n>0?n:((d.balloon>0&&nb>0.005)?1:0);
  return {leftNow:leftNow, leftNew:leftNew, cut:Math.max(0,(leftNow||0)-leftNew)};
}
function AmortAdvisor({state, onEdit}){
  const debts=(state.debts||[]).filter(function(d){ return debtBalance(d)>0.005; });
  const [selId,setSelId]=useState(null);
  const [amtStr,setAmtStr]=useState("500");
  // Todos los hooks ANTES del `return null`: con la última deuda amortizada el asesor desaparece y, si este useState
  // quedaba detrás, React tumbaba la pestaña entera («Rendered fewer hooks»).
  const [open,setOpen]=useState(function(){ const g=store.get("col_debt_advisor"); return g==null?false:!!g; });
  if(!debts.length) return null;
  const d=debts.find(function(x){ return x.id===selId; })||debts[0];
  const bal=debtBalance(d);
  const apr=debtAprNum(d);
  const amt=Math.min(importeLeido(amtStr)||0, bal);
  const rc=amortRecorte(d,amt), leftNow=rc?rc.leftNow:null, leftNew=rc?rc.leftNew:null, cut=rc?rc.cut:null;
  // El mes mostrado parte de Madrid, también cuando el dispositivo aún está en otro mes.
  const inMonths=function(k){ const p=madridYmdParts(Date.now()), m=p.m-1+k; return monthLong(m%12)+" "+(p.y+Math.floor(m/12)); };
  const r=(apr||0)/1200;
  // Con el cuadro, la diferencia entre los dos; con plazo ≈ el importe deja de «deber» durante lo que queda de vida del préstamo + la cola que se corta
  const savedTerm=rc&&rc.ahorro!=null?rc.ahorro:(apr>0&&leftNew!=null)?(amt*r*leftNew+(amt/2)*r*(cut||0)):null;
  const savedYr=(apr>0&&leftNew==null)?amt*(apr/100):null;
  const waitCost=(apr>0)?bal*r:null;
  const cashApr=(state.accounts||[]).reduce(function(mx,a){ return Math.max(mx,a.interestApr||0); },0);
  // Cada lectura del simulador lleva su punto de color (ahorro = menta, espera/aviso = ocre): sin emojis, que cambian de
  // dibujo según el móvil y no casan con los iconos de la casa.
  const res=function(txt,tono){ return React.createElement("div",{className:"dbx-res-row"},React.createElement("i",{className:"rpt-dot"+(tono==="ok"?" ok":tono==="mute"?" mute":"")}),React.createElement("span",null,txt)); };
  // Plegable propio con la misma cabecera que «Deudas archivadas»: la tarjeta suelta de antes (borde amarillo y
  // CollapsibleCard dentro) era lo que chocaba con el lenguaje de Inicio (dueño, 23/11/2026).
  const toggle=function(){ const n=!open; setOpen(n); store.set("col_debt_advisor",n); };
  const lecturas=[
    cut!=null && (cut>0 ? res(tf("da_cut",{n:cut,d:inMonths(leftNew),d0:inMonths(leftNow)}),"ok") : res(t("da_nocut"),"mute")),
    savedTerm!=null && savedTerm>=0.5 && res(tf("da_saved",{x:eur(savedTerm)}),"ok"),
    savedYr!=null && savedYr>=0.5 && res(tf("da_saved_yr",{x:eur(savedYr)}),"ok"),
    waitCost!=null && waitCost>=0.5 && res(tf("da_wait",{x:eur(waitCost)})),
    apr===0 && res(tf("da_rate0",{p:cashApr>0?tf("da_rate0_cash",{b:cashApr}):""}),"mute")
  ].filter(Boolean).slice(0,2).map(function(x,i){ return React.cloneElement(x,{key:i}); });
  return React.createElement("section",{className:"dbx-sec","data-open":open?"1":"0"},
    React.createElement("button",{type:"button",className:"dbx-hd","aria-expanded":open,onClick:toggle},
      React.createElement("span",{className:"dbx-hd-t"},React.createElement("b",null,t("da_title")),React.createElement("small",null,t("da_sub"))),
      React.createElement(I.chev,{className:"dbx-chev"+(open?" open":"")})),
    React.createElement("div",{className:"collapsible"+(open?" open":""),inert:open?undefined:""},React.createElement("div",null,React.createElement("div",{className:"dbx-in"},
      debts.length>1 && React.createElement("div",{className:"chips dbx-pick",role:"group"},
        debts.map(function(x){ return React.createElement("button",{type:"button",key:x.id,className:"chip"+(x.id===d.id?" active":""),"aria-pressed":x.id===d.id,onClick:function(){ setSelId(x.id); }},x.name); })),
      React.createElement("div",{className:"dbx-tiles"},
        React.createElement("button",{type:"button",className:"dbx-tile",onClick:function(){onEdit(d);}},
          React.createElement("span",null,t("da_rate")),
          React.createElement("b",{className:"serif"},apr!=null?String(apr).replace(".",",")+" %":"—"),
          React.createElement("em",null,apr!=null?t("fj_edit"):t("db_set_rate"))),
        React.createElement("label",{className:"dbx-tile"},
          React.createElement("span",null,t("da_amount")),
          React.createElement("div",{className:"dbx-amt"},React.createElement("input",{className:"serif num",inputMode:"decimal",value:amtStr,onChange:function(e){ setAmtStr(e.target.value); }}),
            React.createElement("b",{className:"serif"},"€")))),
      importeMalEscrito(amtStr) && React.createElement("div",{className:"dbx-help",role:"alert"}, t("g_invalid")),
      apr==null && React.createElement("div",{className:"dbx-help"}, t("da_rate_hint")),
      React.createElement("div",{className:"chips dbx-quick"},
        [100,250,500].filter(function(v){ return v<=bal; }).map(function(v){
          return React.createElement("button",{type:"button",key:v,className:"chip",onClick:function(){ setAmtStr(String(v)); }}, eur0(v)); })),
      // Dos lecturas como mucho, las que más pesan (antes cinco o seis viñetas largas y una nota de «es una estimación»; filtro 253).
      amt>0 && lecturas.length>0 && React.createElement("div",{className:"dbx-res"},lecturas)))));
}
// Trazos de 24 px como los de la barra de abajo (la casa es la misma de Inicio).
const DEBT_ICO={
  home:[["path",{d:"M3 10.5L12 3l9 7.5"}],["path",{d:"M5 10v10h14V10"}],["path",{d:"M10 20v-6h4v6"}]],
  car:[["path",{d:"M3 16v-4l2.2-5.5h13.6L21 12v4z"}],["path",{d:"M3 12h18"}],["circle",{cx:7.5,cy:16.5,r:1.8}],["circle",{cx:16.5,cy:16.5,r:1.8}]],
  phone:[["rect",{x:7,y:2.5,width:10,height:19,rx:2}],["path",{d:"M11 18h2"}]],
  study:[["path",{d:"M2 9l10-5 10 5-10 5z"}],["path",{d:"M6 11v5c3 2.5 9 2.5 12 0v-5"}]],
  person:[["circle",{cx:12,cy:8,r:4}],["path",{d:"M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"}]],
  card:[["rect",{x:2.5,y:5,width:19,height:14,rx:2}],["path",{d:"M2.5 10h19M6 15h4"}]]
};
const DEBT_BLANK={name:"",value:"",monthly:"",months:"",day:"",account:"sabadell",down:"",balloon:"",paid:"",apr:"",restarPres:false};
function Debts({state, set, showToast,editDayRequest,onEditDayClose,editorOnly,tabs,onAbrirReparto}){
  // Una corrección de saldo desde otro dispositivo nunca debe dejar una obligación activa oculta.
  const visibleDebts=state.debts.filter(function(d){ return !d.archivedAt || debtBalance(d)>0.005; });
  const archivedDebts=state.debts.filter(function(d){ return !!d.archivedAt && debtBalance(d)<=0.005; });
  const [showArchive,setShowArchive]=useState(false);
  // El último estado pintado: amortizar comprueba contra él al confirmar, no contra el del toque.
  const estadoRef=useRef(state); estadoRef.current=state;
  const [editingDebt,setEditingDebt]=useState(null);
  const [reviewDebt,setReviewDebt]=useState(null);
  const [dayFocus,setDayFocus]=useState(false);
  const openDay=function(d){ setReviewDebt(null);setDayFocus(true);setEditingDebt(d); };
  useEffect(function(){
    if(!editDayRequest) return;
    const d=state.debts.find(function(x){return String(x.id)===String(editDayRequest.id);});
    if(debtNeedsChargeDay(d)) openDay(d); else if(onEditDayClose) onEditDayClose();
  },[editDayRequest&&editDayRequest.ts]);
  const conflict=editingDebt&&planSyncConflict(state,"debts",editingDebt.id);
  const orphaned=state._planSync&&state._planSync.owner===state._historyOwner?(state._planSync.conflicts||[]).filter(function(c){return c.kind==="debts"&&!state.debts.some(function(d){return d.id===c.id;});}):[];
  const recovering=!!(editingDebt&&reviewDebt&&!state.debts.some(function(d){return d.id===editingDebt.id;}));
  const [adding,setAdding]=useState(false);
  const [form,setForm]=useState(DEBT_BLANK);
  const addCloser=useRef(null), addedRef=useRef(false);
  // La regla del motor incluye hoy y ajusta el 31 en meses cortos. Solo con
  // día explícito y plazo: sin día la primera cuota cae el mes que viene.
  const diaAlta=adding&&cleanDay(form.day), plazoAlta=parseInt(form.months,10)||0;
  const cuentaEsteMes=diaAlta&&plazoAlta>0&&debtPaidCount({day:diaAlta,months:plazoAlta,asOf:ymNow()})>0;
  // Sin ninguna cuenta no se ofrece ni se guarda un banco que nadie ha dicho (`sin_banco`, en `entOf`).
  const banks=(function(){ if(!(state.accounts||[]).length) return ["sin_banco","familia"]; const b=[]; (state.accounts||[]).forEach(a=>{ if(b.indexOf(a.ent)<0) b.push(a.ent); }); ["sabadell","trade_republic","familia"].forEach(x=>{ if(b.indexOf(x)<0) b.push(x); }); return b; })();
  // La cuenta con la que ya pagas tus deudas (la más repetida) o, si no hay, la del gasto diario: la hoja nace con ella elegida.
  const cuentaHabitual=function(){
    const n={}; state.debts.forEach(function(d){ if(d.account&&banks.indexOf(d.account)>=0) n[d.account]=(n[d.account]||0)+1; });
    const top=Object.keys(n).sort(function(a,b){ return n[b]-n[a]; })[0];
    if(top) return top;
    const diaria=(state.accounts||[]).find(function(a){ return accDaily(a); });
    return diaria&&diaria.ent||((state.accounts||[]).length?DEBT_BLANK.account:"sin_banco");
  };
  const total=state.debts.reduce((a,d)=>a+debtBalance(d),0);
  const addDebt=()=>{
    // La hoja baja animada con el formulario aún vivo: un segundo toque daba otra deuda igual
    // (revisión de dinero 235, M1). Desde el primer alta hasta que se desmonta, no se vuelve a crear.
    if(addedRef.current) return;
    const v=parseFloat(String(form.value).replace(',','.'))||0;
    const months=parseInt(form.months,10)||0;
    const balloon=parseFloat(String(form.balloon).replace(',','.'))||0;
    const down=parseFloat(String(form.down).replace(',','.'))||0;
    const paid=parseInt(form.paid,10)||0;
    const viaMonthly=Math.max(0, v-balloon);                 // lo que cubren las cuotas (el resto = pago final)
    let m=parseFloat(String(form.monthly).replace(',','.'))||0;
    if(v<=0){ showToast(t("db_err_amount")); return; }
    if(m<=0 && months<=0){ showToast(t("db_err_quota")); return; }
    if(paid>0 && months>0 && paid>=months){ showToast(t("db_err_paid")); return; }
    if(balloon>0 && months<=0){ showToast(t("db_err_globo_plazo")); return; }
    const apr=planEditNumber(form.apr,true);
    if(Number.isNaN(apr)){ showToast(t("plan_edit_invalid")); return; }
    // Sin cuota escrita: la del banco si puso el interés; al 0 %, (financiado − pago final) / plazo.
    // Con un pago final mayor que la deuda esa cuota salía negativa (−79,69).
    if(months>0 && m<=0) m=+(apr>=0.01&&balloon<=v?debtCuotaExacta(v,apr/1200,months,balloon):viaMonthly/months).toFixed(2);
    const it={id:uid(),ent:"familia",name:form.name||t("db_newdebt"),value:v,original:v,monthly:m,asOf:ymNow(),account:form.account||"sabadell",note:t("db_addedmanual")};
    const day=cleanDay(form.day); it.day=day||1;   // día 1 por defecto → entra en el motor de líquido
    if(months>0){ it.months=months; it.amort=+(viaMonthly/months).toFixed(2); }   // amortiza principal lineal; el pago final limpia el resto
    else it.saldoBanco=true;   // el saldo lo acaba de escribir: si luego pone el interés, no se le pregunta
    // Sin interés no se guarda el campo: vacío es «no lo sé», no un 0 %. Con plazo, si cuadra con la cuota, manda el cuadro (`debtPlazo`).
    if(apr!=null) it.apr=apr;
    if(balloon>0) it.balloon=balloon;
    if(down>0) it.downPayment=down;
    // «Restar del presupuesto» desde el alta: el mismo campo que enciende la ficha de la deuda.
    if(form.restarPres===true) it.restarPres=true;
    // deuda ya empezada: retrasa el ancla tantos meses como cuotas pagadas para que
    // debtPaidCount()===paid hoy (compensa el +1 que suma si la cuota de este mes ya pasó)
    if(paid>0){ let anchor=ymNow()-paid; if(months>0 && it.day!=null && it.day<=madridYmdParts(Date.now()).d) anchor+=1; it.asOf=anchor; }
    // Sin día de cobro ni cuotas pagadas, el día 1 de arriba lo pone la app: contaba como cobrada la cuota de
    // este mes y 3.000 nacía debiendo 2.900 (primer día, 13/12/2026). La 1.ª cae el mes que viene, como en
    // `deudaAPlazos`. Con el día tecleado manda lo pactado: si ya ha pasado, la de este mes cuenta (FIN36).
    if(months>0&&paid===0&&!day) it.asOf=ymNow()+1;
    if(months>0) it.startMonth=it.asOf;
    if(months>0&&paid===0) it.startDay=netWorthDay(); // Con cuotas previas no conocemos el día de origen.
    set(s=>Object.assign({},s,{debts:s.debts.concat([it])}));
    // Se vacía al terminar de bajar la hoja, no antes: si no, los campos se quedan en blanco a la vista.
    addedRef.current=true; if(addCloser.current) addCloser.current(); else { addedRef.current=false; setForm(DEBT_BLANK); setAdding(false); }
    showToast(t("db_added"));
  };
  const delDebt=(d)=>{
    // Una cuota ya vinculada necesita su deuda para conservar nombre e identidad en Gastos.
    if((state.expenses||[]).some(function(e){ return e.debtId===d.id; })){ showToast(t("db_delete_linked")); return; }
    askConfirm({title:tf("db_delete_q",{name:d.name}),sub:t("db_delete_sub"),ok:t("db_delete"),danger:true})
      .then(function(yes){ if(!yes) return; set(function(s){
        if((s.expenses||[]).some(function(e){ return e.debtId===d.id; })) return s;
        return planSyncDeleteDebt(s,d.id);
      }); setEditingDebt(null);setReviewDebt(null); });
  };
  const confirmSettled=(d)=>{
    askConfirm({title:tf("db_settle_q",{name:d.name}),sub:t("db_settle_sub"),ok:t("db_settle_ok")})
      .then(function(yes){ if(!yes) return; set(function(s){
        let changed=false;
        const debts=s.debts.map(function(x){
          if(x.id!==d.id || x.settledAt || debtBalance(x)>0.005) return x;
          changed=true; return Object.assign({},x,{settledAt:new Date().toISOString()});
        });
        return changed?Object.assign({},s,{debts:debts}):s;
      }); showToast(t("db_settled")); });
  };
  const archiveDebt=(d)=>{
    set(function(s){
      let changed=false;
      const debts=s.debts.map(function(x){
        if(x.id!==d.id || !x.settledAt || x.archivedAt || debtBalance(x)>0.005) return x;
        changed=true; return Object.assign({},x,{archivedAt:new Date().toISOString()});
      });
      return changed?Object.assign({},s,{debts:debts}):s;
    });
    showToast(t("db_archived"));
  };
  const unarchiveDebt=(d)=>{
    set(function(s){
      let changed=false;
      const debts=s.debts.map(function(x){
        if(x.id!==d.id || !x.archivedAt) return x;
        changed=true; return Object.assign({},x,{archivedAt:null});
      });
      return changed?Object.assign({},s,{debts:debts}):s;
    });
  };
  // amortización anticipada: baja el pendiente y acorta el plazo (misma cuota, menos meses).
  // doAmort es la operación; amortize solo pregunta el importe.
  const doAmort=(d,rawAmt)=>{
    const bal=debtBalance(d);
    const amt=Math.min(rawAmt||0, bal);
    if(amt<=0) return false;
    const nb=+(bal-amt).toFixed(2);
    /* La deuda pudo cambiar con el diálogo abierto (otro móvil, un pull): entonces `deudaAmortizada` no
       aplica nada y aquí se decía «Amortizado» y se cerraba la ficha sin haber amortizado (revisión 242,
       P3). Se mira contra el estado de AHORA, no el del pintado en que se abrió el diálogo. */
    const viva=(estadoRef.current.debts||[]).find(function(x){ return x.id===d.id; });
    if(!viva||deudaAmortizada(viva,bal,amt)===viva){ showToast(t("db_amortize_changed")); return false; }
    set(function(s){
      let changed=false;
      const debts=s.debts.map(function(x){
        if(x.id!==d.id) return x;
        const o=deudaAmortizada(x,bal,amt);
        if(o===x) return x;
        changed=true; return o;
      });
      return changed?Object.assign({},s,{debts:debts}):s;
    });
    showToast(nb<=0.005?t("db_amortize_full"):tf("db_amortized",{x:eur(amt),y:eur(nb)}));
    return true;
  };
  // `hecho`: lo que sigue a una amortización aplicada (la ficha se cierra); cancelar o un 0 no lo llaman.
  const amortize=(d,hecho)=>{
    const bal=debtBalance(d);
    askImporte({ title:tf("db_amortize_prompt",{name:d.name}), sub:tf("db_amortize_sub",{x:eur(bal)}),
      ph:NF.format(0)+" €", ok:t("db_amortize"),
      // atajos: los importes redondos que quepan + «todo» para liquidarla de un toque
      chips:[100,250,500].filter(function(v){ return v<bal; }).map(function(v){ return {v:v,label:eur0(v)}; })
        .concat([{v:+bal.toFixed(2), label:tf("ask_all",{x:eur0(bal)})}]),
      // Lo que antes solo contaba el asesor (DIS-26): con el importe ya puesto, cuántas cuotas
      // quita. Sin importe no hay cifra honesta que dar, y no se pinta nada. El campo enseña lo tecleado
      // en crudo («2500»); aquí va con formato lo que de verdad se amortiza, ya topado al pendiente
      // (filtro de diseño 242). En euros como el campo, no con eur(), que pasa a la moneda de pantalla.
      live:function(raw){
        const a=Math.min(importeLeido(raw)||0, bal);
        if(!(a>0)) return null;
        const rc=amortRecorte(d,a), cifra=NF.format(a)+" €";
        return rc&&rc.cut>0?"📆 "+cifra+" · "+tf("db_amortize_cut",{n:rc.cut}):cifra;
      }
    }).then(function(amt){
      if(amt==null) return;
      if(doAmort(d, amt)&&hecho) hecho();
    });
  };
  const leftInfo=debtLeftInfo;
  // «Acabas en …» de una deuda. La cuenta del mes es `debtUltimoMes` (17-plan-reparto.js), la MISMA que usa la
  // escalera de la ficha: una sola fuente para que las dos fechas no se separen (test plan-fin-deuda).
  const endsLabel=function(d){
    const m=debtUltimoMes(d,undefined,leftInfo(d));
    if(m==null) return null;
    return tf("v4_debts_ends",{d:monthLong(m%12)+" "+Math.floor(m/12)});
  };
  const editor=editingDebt&&(conflict&&!reviewDebt?React.createElement(PlanConflictSheet,{record:conflict,current:state.debts.find(function(d){return d.id===editingDebt.id;})||editingDebt,
    onClose:function(){setEditingDebt(null);setReviewDebt(null);if(onEditDayClose)onEditDayClose();},onDiscard:function(){set(function(s){return planSyncDiscard(s,conflict);});setEditingDebt(null);setReviewDebt(null);if(onEditDayClose)onEditDayClose();},
    onReview:function(){setEditingDebt(state.debts.find(function(d){return d.id===editingDebt.id;})||editingDebt);setReviewDebt(conflict);}}):
    React.createElement(DebtEditSheet,{key:editingDebt.id,debt:editingDebt,state:state,set:set,review:reviewDebt,recovery:recovering,initialFocus:dayFocus?"day":undefined,
      onClose:function(){setEditingDebt(null);setReviewDebt(null);setDayFocus(false);if(onEditDayClose)onEditDayClose();},onDelete:delDebt,onAmortize:amortize,showToast:showToast}));
  // Plan › Deudas nuevo: la lista sale del reparto del periodo y cada deuda abre su ficha (escalera, interruptor y datos).
  const rep=useMemo(function(){ return planReparto(state,{}); },RPT_DEPS_REPARTO(state));
  const [fichaId,setFichaId]=useState(null);
  const fichaDeuda=fichaId?state.debts.find(function(x){ return x.id===fichaId; }):null;
  const [pagoAviso,setPagoAviso]=useState(null);
  const pagoAvisoT=useRef(null);
  const avisarPago=function(u){
    clearTimeout(pagoAvisoT.current);
    setPagoAviso({u:u,msg:t("vj_pago_done")});
    pagoAvisoT.current=setTimeout(function(){ setPagoAviso(null); },6000);
  };
  const deshacerPago=function(){
    const a=pagoAviso; clearTimeout(pagoAvisoT.current); setPagoAviso(null);
    if(a&&a.u) set(function(s){ return deudaDeshacerPago(s,a.u); });
  };
  const hFicha={set:set,toast:showToast,abrir:function(d){ setFichaId(d.id); },amortizar:amortize,eliminar:delDebt,archivar:archiveDebt,liquidada:confirmSettled,ponerDia:openDay,
    editar:function(d){ setDayFocus(false);setReviewDebt(null);setEditingDebt(d); },
    confirmarPago:function(e,debtId){
      // Deshacer: se guarda dentro del `set` cómo estaba la deuda antes y cómo queda (PR #375).
      let antes=null, despues=null;
      set(function(s){ antes=s; despues=deudaAplicarPropuesta(s,e,debtId); return despues; });
      const u=antes&&despues!==antes?deudaPagoDeshacerDe(antes,despues,debtId,e&&e.id):null;
      if(u) avisarPago(u);
    },
    descartarPago:function(bankId){ set(function(s){ return deudaDescartarPropuesta(s,bankId); }); }};
  if(editorOnly) return editor;
  return React.createElement("div",null,
    orphaned.map(function(record){return React.createElement("div",{key:record.id,className:"v4-card","data-plan-orphan":record.id},
      React.createElement("div",{className:"hint"},t("plan_deleted_while_editing")),
      React.createElement("div",{style:{marginTop:8,fontWeight:700}},record.local.name||"—"),
      React.createElement("button",{type:"button",className:"btn btn-primary btn-block","data-act":"plan-orphan-recover",onClick:function(){setReviewDebt(record);setEditingDebt(goalSyncCopy(record.local));}},t("plan_recover")),
      React.createElement("button",{type:"button",className:"btn btn-ghost btn-block","data-act":"plan-orphan-discard",onClick:function(){
        askConfirm({title:t("plan_discard_draft_q"),sub:t("plan_discard_draft_sub"),ok:t("plan_conflict_discard"),danger:true}).then(function(yes){if(yes)set(function(s){return planSyncDiscard(s,record);});});
      }},t("plan_conflict_discard")));}),
    React.createElement(PagoDeshacerAviso,{aviso:pagoAviso,onDeshacer:deshacerPago}),
    React.createElement(RptDeudasVista,{state:state,r:rep,visibles:visibleDebts,archivadas:archivedDebts,h:hFicha,total:total,showArchive:showArchive,setShowArchive:setShowArchive,tabs:tabs,onInfo:onAbrirReparto,onAdd:function(){ setForm(Object.assign({},DEBT_BLANK,{account:cuentaHabitual()})); setAdding(true); }}),
    // Asesor y archivadas en UNA tarjeta con dos filas plegables (antes: caja de borde amarillo, botón ghost suelto y
    // otro ghost para añadir; dueño 23/11/2026). `.v4-tip` se queda como nombre: los e2e lo usan de ancla.
    // Sin ninguna deuda (ni archivada) el asesor no sale y la tarjeta quedaba vacía: una raya suelta bajo el vacío.
    (visibleDebts.length>0||archivedDebts.length>0) && React.createElement("div",{className:"v4-tip dbx-tools"},
      React.createElement(AmortAdvisor,{state:state,onEdit:function(d){setDayFocus(false);setEditingDebt(d);}}),
      archivedDebts.length>0 && React.createElement("section",{className:"dbx-sec"},
        React.createElement("button",{type:"button",className:"dbx-hd","aria-expanded":showArchive,onClick:function(){ setShowArchive(!showArchive); }},
          React.createElement("span",{className:"dbx-hd-t"},React.createElement("b",null,tf("db_archive_title",{n:archivedDebts.length}))),
          React.createElement(I.chev,{className:"dbx-chev"+(showArchive?" open":"")})),
        showArchive && React.createElement("div",{className:"dbx-in rise"},
          React.createElement("div",{className:"dbx-help"},t("db_archive_hint")),
          archivedDebts.map(function(d){ return React.createElement("div",{className:"dbx-arow",key:d.id,"data-archived-debt":d.id},
            React.createElement("span",null,d.name),
            React.createElement("button",{type:"button",className:"dbx-link",onClick:function(){ unarchiveDebt(d); }},t("db_unarchive"))
          ); })))),
    /* Añadir deuda va en su hoja con una etiqueta encima de cada campo (DIS-31, 15/11/2026): abierto
       dentro de la lista, el texto de ejemplo era la única pista y se cortaba («Cuota/mes € (vací…»).
       Los campos, `addDebt` y lo que guarda son los de antes; solo cambia dónde se pinta. */
    adding && React.createElement(AddHoja,{title:t("db_newdebt"),closer:addCloser,testid:"debt-add-form",attr:"data-debt-add",
      onClose:function(){ setAdding(false); if(addedRef.current){ addedRef.current=false; setForm(DEBT_BLANK); } },
      name:form.name,setName:function(v){ setForm(function(o){ return Object.assign({},o,{name:v}); }); },namePh:t("db_concept"),
      amtKey:"value",amtLabel:t("ah_debes"),vals:form,setVals:setForm,
      cells:[{key:"monthly",label:t("ah_cuota"),kind:"dec",unit:"€"},{key:"day",label:t("ah_dia_cobro"),kind:"int"},
        {key:"months",label:t("ah_plazo"),kind:"int",unit:t("ah_meses")}],
      // La cuenta nace elegida (la de tus otras deudas o la del gasto diario): cambiarla es lo raro, va plegada con lo opcional.
      more:{cells:[{key:"apr",label:t("da_rate"),kind:"dec",unit:"%"},{key:"down",label:t("ah_entrada"),kind:"dec",unit:"€"},{key:"balloon",label:t("ah_pago_final"),kind:"dec",unit:"€"},
        {key:"paid",label:t("ah_pagadas"),kind:"int"}],children:
        React.createElement("div",{className:"rpa-cuentas"},
          React.createElement("div",{className:"rp4-dim rpa-k"},t("plan_conflict_account")),
          React.createElement("div",{className:"v4-chips"},banks.map(function(b){
            return React.createElement("button",{type:"button",key:b,className:"v4-chip"+(form.account===b?" on":""),"aria-pressed":form.account===b,"data-debt-add-account":b,
              onClick:function(){ setForm(function(o){ return Object.assign({},o,{account:b}); }); }},entOf(b).label);
          })))},
      ctaOn:(parseFloat(String(form.value).replace(',','.'))||0)>0&&((parseFloat(String(form.monthly).replace(',','.'))||0)>0||(parseInt(form.months,10)||0)>0),
      ctaLabel:t("db_add"),onSave:addDebt,
      // El precio total a plazos (con la entrada) metido como deuda: aviso junto al botón, con el arreglo (08/12).
      notes:(function(){
        const num=function(k){ return parseFloat(String(form[k]).replace(',','.'))||0; };
        const fin=debtPareceTotalPlazos(num("value"),num("monthly"),parseInt(form.months,10)||0,num("balloon"),num("down"));
        return fin!=null&&React.createElement("div",{className:"hint dbx-err",role:"status","data-testid":"debt-total-plazos",
          // Sale bajo el teclado: se trae a la vista una vez, al aparecer.
          ref:function(el){ if(el&&!el.dataset.visto){ el.dataset.visto="1"; el.scrollIntoView({block:"center",behavior:"smooth"}); } }},tf("db_total_plazos",{x:NF.format(fin)+" €"}),
          React.createElement("button",{type:"button",className:"btn dbx-soft","data-act":"debt-usar-financiado",onClick:function(){
            setForm(function(o){ return Object.assign({},o,{value:debtEditNum(fin)}); });
          }},tf("db_usar_x",{x:NF.format(fin)+" €"})));
      })()},
      cuentaEsteMes&&React.createElement("div",{className:"hint",style:{fontSize:14,fontWeight:600,color:"var(--text)"},role:"status","data-testid":"debt-this-month"},t("db_this_month")),
      React.createElement(RptRestarHoja,{state:state,on:form.restarPres===true,cuota:planEditNumber(form.monthly,true),
        onToggle:function(){ setForm(function(o){ return Object.assign({},o,{restarPres:!(o.restarPres===true)}); }); }})),
    fichaDeuda&&React.createElement(RptDeudaFicha,{key:fichaDeuda.id,d:fichaDeuda,state:state,set:set,r:rep,h:hFicha,onClose:function(){ setFichaId(null); }}),
    editor
  );
}

/* ============================================================
   METAS DE AHORRO (#15)
   ============================================================ */
/* ============================================================
   RESERVAR DINERO (2026-08-03) — petición del usuario: su caso es una sola cuenta (Trade
   Republic) que hace de fondo de emergencia + round-up + inversión + gasto diario a la vez, y
   quería que ahorrar para una meta se notara de verdad en "lo que puede gastar", no solo en un
   bote aparte. Ver la explicación larga en `08-motor-bank.js` (reservaPlanFor/applyReserva).
   ============================================================ */
// Los importes del reparto con sus céntimos cuando los tienen: una regla de 1.200,50 € no puede
// leerse «1201 €» en la fila y apartar 1.200,50 al aplicar. Los redondos se quedan como estaban.
function reservaEur(n){ return Math.round((n||0)*100)%100===0 ? eur0(n) : eur(n); }
/* Lo que llega a UNA meta cada mes, para su previsión. «Ahorro mensual» y las reglas de reservar
   eran dos tarjetas para lo mismo, y la previsión de cada meta usaba la suma de las aportaciones al
   bróker, que no van a ninguna meta: con 200 € al fondo, una meta sin un euro apartado decía «llegas
   en marzo» (dueño, 18/11/2026: se fusionan en las reglas). Manda el aporte elegido en la propia
   meta; si no, lo que sus reglas apartan al mes. Las de % del presupuesto, con el presupuesto de hoy
   (`reservaMensualImporte`); las antiguas por ingreso, solo las de importe fijo: un % de un ingreso
   que aún no ha llegado no es una cifra. */
function metaRitmoMensual(state, g){
  if(!g) return 0;
  if(g.monthly>0) return g.monthly;
  const r=metaRitmoReglas(state,g);
  // El colchón sin ritmo propio ni reglas avanza con lo que la aportación mensual le manda (#991). Solo la previsión:
  // «Apartas» del Plan sigue siendo solo lo de las reglas (`metaRitmoReglas`, 22/11).
  if(!(r>0)&&metaKindDe(g)==="emergencia") return aportacionMetaCts(state,"emergencia")/100;
  return r;
}
/* Lo que el PLAN cuenta como «apartas»: solo lo respaldado por una REGLA de reserva. El «importe mensual» de
   la ficha de la meta (`g.monthly`) es una intención para la previsión (`goalEta`), no dinero asignado:
   sin regla no resta de Libre ni sale como «Apartas» (22/11: 290 € en el Plan sin que él moviera nada). */
function metaRitmoReglas(state, g){
  if(!g) return 0;
  return ((state&&state.settings&&state.settings.reservaRules)||[]).reduce(function(n,r){
    if(!r||r.goalId!==g.id) return n;
    if(r.mensual===true){ const imp=reservaMensualImporte(state,r); return n+(imp.amount||0); }
    return n+(r.kind==="fixed"&&r.value>0?r.value:0);
  },0);
}
// Banner de "nómina detectada": aparece cuando `lastPaydayOf` encuentra un ingreso grande que aún
// no se ha repartido ni descartado. Nunca aplica en silencio — siempre pide confirmación, porque
// aunque solo mueva cifras dentro de la app, es DINERO DE VERDAD para quien lo mira.
function ReservaDetect({state, set, showToast}){
  const cycle=useMemo(function(){ return lastPaydayOf(state.expenses,null,expenseDeletedSet(state),noEsTraspasoDerivado(state)); },[state.expenses,state.deleted,state.obAbsorbedConfirmed,state._historyOwner,state.accounts,state.flows,state.reciboNo,state.settings]);
  const st=reservaEstadoDe(state,cycle);
  if(st.estado!=="pendiente") return null;
  const income=st.income;
  const key=reservaKeyOf(income);
  const plan=st.plan;
  const dailyEnt=(state.accounts||[]).find(function(a){ return accDaily(a); });
  const apply=function(){
    set(function(s){ return applyReserva(s, income, reservaPlanFor(s,income.amount).plan, dailyEnt&&dailyEnt.ent); });
    if(showToast) showToast(t("rr_applied_ok"));
  };
  const dismiss=function(){ set(function(s){ return Object.assign({},s,{reservaDismissed:(s.reservaDismissed||[]).concat([key])}); }); };
  return React.createElement("div",{className:"v4-card rise",style:{borderColor:"var(--mint-dim)",marginBottom:14}},
    React.createElement("div",{style:{fontWeight:800,fontSize:14.5}}, tf("rr_detect_t",{x:reservaEur(Math.abs(income.amount))})),
    React.createElement("div",{style:{fontSize:12.5,color:"var(--muted)",marginTop:4}}, tf("rr_detect_sub",{d:parseDate(income.date).toLocaleDateString(loc(),{day:'2-digit',month:'2-digit'})})),
    React.createElement("div",{style:{marginTop:10}}, plan.plan.map(function(p){
      return React.createElement("div",{key:p.ruleId,style:{display:"flex",justifyContent:"space-between",fontSize:13,padding:"4px 0"}},
        React.createElement("span",null, p.name), React.createElement("span",{className:"num"}, reservaEur(p.amount)));
    })),
    plan.remainder>0 && React.createElement("div",{style:{fontSize:12,color:"var(--muted-2)",marginTop:4}}, tf("rr_remainder",{x:reservaEur(plan.remainder)})),
    React.createElement("div",{className:"af-row",style:{marginTop:10}},
      React.createElement("button",{className:"btn btn-primary",style:{flex:1},onClick:apply}, t("rr_apply")),
      React.createElement("button",{className:"btn btn-ghost",style:{flex:1},onClick:dismiss}, t("rr_dismiss"))
    )
  );
}
// Importe escrito a mano (tarjeta de Cartera y bolsas de Inicio): euros ≥ 0.
function ahorroImporteDe(raw){
  /* El campo usa el teclado del sistema y puede traer «1.200,50» o «1,200.50». Interpretar
     el separador ajeno al idioma como miles solo cuando deja tres cifras evita el fallo real
     de guardar 1 € al escribir 1.000 €, sin convertir «1.50» en 150 (review 23/9). */
  let s=String(raw==null?"":raw).trim().replace(/\s/g,"").replace(/[^0-9.,]/g,"");
  if(!s) return 0;
  if(s.indexOf(".")>=0 && s.indexOf(",")>=0){
    s=s.lastIndexOf(",")>s.lastIndexOf(".")?s.replace(/\./g,"").replace(/,/g,"."):s.replace(/,/g,"");
  }else{
    const sep=s.indexOf(",")>=0?",":(s.indexOf(".")>=0?".":"");
    if(sep){
      const parts=s.split(sep); const decimal=numPadDecSep();
      if(parts.length>2) s=parts.join("");
      else if(sep!==decimal && parts[1]&&parts[1].length===3) s=parts.join("");
      else if(sep===",") s=parts.join(".");
    }
  }
  const n=parseFloat(s); return isFinite(n)?Math.max(0,n):0;
}
// El importe dentro de un campo: sin céntimos, entero; con céntimos, SIEMPRE los dos («30,5 €» junto a un total
// «30,50 €» parecía otra cifra, 26/11). Solo cambia lo escrito: se relee igual con `ahorroImporteDe`.
function ahorroEditable(v){
  const n=+v.toFixed(2);
  return (n%1?n.toFixed(2):String(n)).replace(".",numDecSep());
}
/* APORTACIÓN MENSUAL a bancos y brókers (`state.aportaciones`). Vivía en Metas como «Ahorro
   mensual», junto a las reglas que sí apartan dinero para cada meta, y se confundían (dueño,
   18/11/2026). No va a ninguna meta: alimenta la proyección de Inversiones y reconoce la salida al
   bróker en la gráfica de Inicio. Por eso vive ahora en Cartera › Inversiones, al lado de esa
   proyección; el ahorro de cada meta son sus reglas (`metaRitmoMensual`).
   Es PLANIFICACIÓN: no crea movimientos ni toca saldos. Se edita en borrador y solo se escribe
   al Guardar (el editor v3, commit 87191f41, añadía y borraba en vivo y Cancelar no deshacía). */
function SavingsPlanCard({state, set, totals, showToast}){
  const aps=state.aportaciones||[];
  const total=(totals&&typeof totals.ahorroMensual==="number")?totals.ahorroMensual
    :aps.reduce(function(a,x){ return a+(Number(x.amount)||0); },0);
  const [drafts,setDrafts]=useState(null);   // null = cerrado; array = editando
  const AP_ENTS=Object.keys(ENT).filter(function(k){ return k!=="familia"; });
  const start=function(){
    setDrafts(aps.map(function(a){ return {id:a.id,name:a.name||"",amount:a.amount?ahorroEditable(Number(a.amount)):"",ent:a.ent!=null?a.ent:"myinvestor",bolsa:bolsaDe(a)}; }));
  };
  const setD=function(id,k,v){ setDrafts(function(ds){ return ds.map(function(d){ return d.id===id?Object.assign({},d,{[k]:v}):d; }); }); };
  // El nombre que pone la app («Emergencia», «Inversión») no se repite junto al selector y lo sigue si se cambia.
  // En cualquier idioma: la fila creada en castellano sigue siendo «la de la app» al pasar a catalán.
  const esNombreDeApp=function(bolsa,name){ return (bolsa==="emergencia"||bolsa==="inversion")&&LANGS.some(function(l){ return LANG[l[0]]["bolsa_"+bolsa]===name; }); };
  /* Sin selector de apartado (diseño de Metas, trozo 9): el ahorro es un número y se reparte en Metas. La fila
     guarda la `bolsa` que ya tenía (datos viejos intactos) y una nueva nace sin ella; el nombre siempre se ve y se edita. */
  const add=function(){ setDrafts(function(ds){ return ds.concat([{id:uid(),name:"",amount:"",ent:"myinvestor",nuevo:true}]); }); };
  // Quitar solo la marca: la fila se pliega suave y desde ese instante Guardar ya no la cuenta.
  const del=function(id){ setD(id,"fuera",true); };
  const save=function(){
    const prev={}; aps.forEach(function(a){ prev[a.id]=a; });
    const vivas=drafts.filter(function(d){ return !d.fuera; });
    // Borrar una fila o cambiarle importe, banco o apartado dice a mano dónde está el dinero: lo apuntado de un
    // reparto sobre ella (recibido o dado) deja de valer.
    const tocadas={};
    aps.forEach(function(a){
      const d=vivas.find(function(x){ return x.id===a.id; });
      if(!d||bolsaCts(ahorroImporteDe(d.amount))!==bolsaCts(a.amount)||d.ent!==a.ent||d.bolsa!==bolsaDe(a)) tocadas[a.id]=1;
    });
    const next=vivas.map(function(d){
      const n=ahorroImporteDe(d.amount);
      const row=Object.assign({}, prev[d.id]||{}, {id:d.id, name:d.name.trim()||t("d_saving"), amount:+n.toFixed(2), ent:d.ent});
      if(d.bolsa&&d.bolsa!=="otros") row.bolsa=d.bolsa; else delete row.bolsa;
      const viene=tocadas[d.id]?[]:(row.viene||[]).filter(function(v){ return !tocadas[v.id]; });
      if(viene.length) row.viene=viene; else delete row.viene;
      return row;
    }).filter(function(a){ return a.amount>0 || prev[a.id]; });   // una fila nueva vacía no se guarda
    set(function(s){ return Object.assign({},s,{aportaciones:next}); });
    setDrafts(null);
    if(showToast) showToast(t("sv_saved"));
  };
  const editing=!!drafts;
  /* Sin aportaciones la tarjeta es UNA fila, «Aportación mensual · Añadir»: «0,00 €/mes» en grande y
     dos frases de ayuda para no decir nada ocupaban media pantalla (auditoría 237, P1-7). La nota
     de que solo planifica se queda cuando hay algo que planificar: es la línea que evita creer que
     esto mueve dinero. */
  const vacia=!editing && aps.length===0 && !(Math.round(total*100)>0);
  return React.createElement("div",{className:"v4-card rise aely-savings"+(vacia?" aely-savings-vacia":""),"data-savings-plan":"1"},
    // Título a lo ancho y el botón en la fila de la cifra: al lado del título, con Enorme a 360 el
    // título se partía en dos y «Editar» caía debajo de todo (gate 240, D-05).
    React.createElement("div",{className:"aely-savings-h"},
      React.createElement("div",{className:"v4-micro aely-savings-t"}, t("sv_title")),
      !vacia && React.createElement("div",{className:"serif num aely-savings-total","data-savings-total":"1"}, tf("fj_permonth",{x:eur(total)})),
      React.createElement("button",{type:"button",className:"btn btn-ghost aely-savings-edit","data-savings-edit":"1",
        onClick:function(){ editing?setDrafts(null):(vacia?setDrafts([{id:uid(),name:"",amount:"",ent:"myinvestor",nuevo:true}]):start()); }},
        editing?t("fj_cancel"):(vacia?t("sv_add_short"):t("fj_edit")))),
    !vacia && React.createElement("p",{className:"hint aely-savings-note"}, t("sv_note")),
    // Mismo orden que la hoja y la cascada: «Otros» al final.
    !editing && bolsasDeAhorro(aps).reduce(function(r,b){ return r.concat(b.filas); },[]).map(function(ap){
      return React.createElement("div",{className:"aely-savings-row",key:ap.id,"data-savings-row":ap.id},
        React.createElement("span",{className:"aely-savings-name"}, ap.name, React.createElement("span",{className:"aely-savings-bank"},
          [ap.ent?entOf(ap.ent).label:"", bolsaDe(ap)!=="propia"&&!esNombreDeApp(bolsaDe(ap),ap.name)&&ap.name!==t("bolsa_"+bolsaDe(ap))?t("bolsa_"+bolsaDe(ap)):""].filter(Boolean).join(" · "))),
        React.createElement("span",{className:"num aely-savings-amt"}, tf("fj_permonth",{x:eur(Number(ap.amount)||0)})));
    }),
    editing && drafts.map(function(d){
      return React.createElement("div",{key:d.id,className:"v4-bol-fold aely-fila-fold"+(d.fuera?"":" open")+(d.nuevo?" aely-entra":"")},
        React.createElement("div",{inert:d.fuera?"":undefined},
        // #754: campos de la app (sin <select> ni la ✕ de texto); deslizar a la izquierda quita, como el botón redondo.
        React.createElement(AeSwipe,{off:!!d.fuera,izq:{label:"",run:function(){ del(d.id); },queda:true}},
        React.createElement("div",{className:"aely-savings-edit-row","data-savings-draft":d.id},
        // Concepto y papelera arriba; importe y banco a medias debajo: el importe entero cabe a 360 px con letra grande.
        React.createElement("div",{className:"ae-grid aely-sv-grid"},
          React.createElement("input",{className:"ae-f aely-sv-name","aria-label":t("sv_name_aria"),placeholder:t("sv_name_ph"),value:d.name,
            onChange:function(e){ setD(d.id,"name",e.target.value); }}),
          React.createElement(AeQuitar,{label:t("sv_del_aria"),onClick:function(){ del(d.id); }}),
          React.createElement("label",{className:"ae-f aely-sv-eur"},
            React.createElement("input",{className:"num","aria-label":t("sv_amount_aria"),placeholder:"0",inputMode:"decimal",value:d.amount,
              onFocus:function(e){ e.target.select(); },onChange:function(e){ setD(d.id,"amount",e.target.value); }}),
            React.createElement("i",{"aria-hidden":"true"},"€")),
          React.createElement(AeSelect,{name:"banco",ariaLabel:t("sv_bank_aria"),value:d.ent,
            options:(d.ent?[]:[{value:"",label:t("sv_sin_banco")}]).concat(AP_ENTS.map(function(k){ return {value:k,label:entOf(k).label}; })),
            onChange:function(v){ setD(d.id,"ent",v); }}))))));
    }),
    editing && React.createElement("button",{type:"button",className:"btn btn-block ae-add",style:{marginTop:10},onClick:add}, "+ "+t("sv_add")),
    editing && React.createElement("button",{type:"button",className:"btn btn-primary btn-block",style:{marginTop:8},"data-savings-save":"1",onClick:save}, t("fj_save"))
  );
}


function Goals({state, set, totals, showToast, abrir, tabs, onAbrirReparto}){
  const goals=state.goals||[];
  const [adding,setAdding]=useState(false);
  const [editingGoal,setEditingGoal]=useState(null);
  // La meta tocada en Inicio ({id,ts}) se abre como si se hubiera tocado aquí (PlanTab ya la ha centrado).
  useEffect(function(){
    if(!abrir) return;
    const g=goals.find(function(x){ return String(x.id)===abrir.id; });
    if(g) setFichaMetaId(g.id);
  },[abrir&&abrir.ts]);
  const [contribGoal,setContribGoal]=useState(null);   // meta abierta en la hoja de aportar
  // Plan › Metas nuevo: cada meta abre su ficha (estado, ritmo, fecha) con aportar, editar y eliminar al pie.
  const [fichaMetaId,setFichaMetaId]=useState(null);
  const fichaMeta=fichaMetaId?goals.find(function(x){ return x.id===fichaMetaId; }):null;
  const blank={name:"",emoji:"🎯",target:"",saved:"",deadline:"",monthly:"",restarPres:false};
  const [form,setForm]=useState(blank);
  const addCloser=useRef(null), sentRef=useRef(false);
  const closeAdd=function(){ if(addCloser.current) addCloser.current(); else { sentRef.current=false; setAdding(false); setForm(blank); } };

  const addGoal=function(){
    // Igual que addDebt: mientras la hoja baja, otro toque no crea otra meta (revisión 235, M1).
    if(sentRef.current) return;
    const tg=parseFloat(String(form.target).replace(',','.'))||0; if(tg<=0) return;
    sentRef.current=true;
    const sv=parseFloat(String(form.saved).replace(',','.'))||0;
    const mo=parseFloat(String(form.monthly).replace(',','.'))||0;
    const g=metaNueva({name:form.name,emoji:form.emoji,target:tg,saved:sv,deadline:form.deadline,monthly:mo}), rid=form.restarPres===true?uid():null;
    set(function(s){ return metaCrear(s,g,rid); });
    closeAdd();
  };
  // Aportar a una meta: hoja propia con teclado numérico in-app (como el + de gastos) y elección
  // de banco de origen — así no salta el teclado del sistema y no rompe la estética (2026-07-18).
  const contribute=function(g){ setContribGoal(g); };
  const addToGoal=function(g,amt,bank){
    if(!amt) return;
    const wid=uid();
    set(function(s){ return Object.assign({},s,{goals:(s.goals||[]).map(function(x){
      if(x.id!==g.id) return x;
      const y=goalSuma(s,x,amt,wid);
      if(!x.done&&y.done){ celebrate(); if(showToast) showToast(tf("gl_celebrate",{name:x.name})); }
      // fromBank: recuerda el último banco de origen (para pre-seleccionarlo la próxima vez y mostrarlo).
      y.fromBank=bank||x.fromBank;
      return y;
    })}); });
  };
  // Con gastos marcados como aportación a esta meta no se borra, igual que una deuda con pagos: esos
  // cargos se quedarían fuera del gasto sin meta a la que sumar. Primero se quita la marca.
  const delGoal=function(g){
    if(metaTieneAportes(state, g.id)){ if(showToast) showToast(t("gl_delete_linked")); return; }
    askConfirm({title:tf("gl_delete_q",{name:g.name}),sub:t("gl_delete_sub"),ok:t("gl_delete"),danger:true}).then(function(yes){
      if(!yes) return;
      set(function(s){ return goalSyncQuita(s,g.id); }); setEditingGoal(null);
    });
  };

  // Colchón y Libertad (trozo 7): crear es un toque en su fila (una de cada tipo, `metaKindCrear`) y los chips de la
  // ficha cambian meses, tasa o cuentas con la foto del objetivo al día, en la misma escritura.
  // Desde la fila de «Lo básico» crear abre su ficha a la vez: es donde están los ajustes (maqueta 29/11).
  const crearKind=function(kind,opts){
    const nid=uid();
    set(function(s){ return metaKindCrear(s,kind,opts,function(){ return nid; }).state; });
    setFichaMetaId(nid);
  };
  const cambiarKind=function(g,patch){
    set(function(s){ return Object.assign({},s,{goals:(s.goals||[]).map(function(x){ return x.id===g.id?metaConFoto(Object.assign({},x,patch),s):x; })}); });
  };
  // Una bolsa vieja del presupuesto abre la meta nueva ya rellena; el objetivo lo escribe él.
  const desdeBolsa=function(x){ setForm(Object.assign({},blank,{name:x.name,monthly:String(x.amount).replace(".",numDecSep())})); setAdding(true); };
  const hMeta={abrir:function(g){ setFichaMetaId(g.id); },aportar:contribute,eliminar:delGoal,editar:function(g){ setEditingGoal(g); },crear:crearKind,cambiar:cambiarKind,sumarCopia:function(id,n){ set(function(s){ return goalCopiaSuma(s,id,n); }); }};

  // App vacía (la misma regla que Inicio y Cartera): Metas pinta su tarjeta y aquí no se repite el vacío de abajo.
  const vacia=goals.length===0&&mcSinNada(state)&&!(state.expenses||[]).length;
  return React.createElement("div",null,
    // Los meses del gasto real, antes que la vista que los suma: así cada uno es un trozo aparte.
    [0,1,2,3,4,5].map(function(i){ return React.createElement(GrmMes,{key:i,state:state,i:i}); }),
    React.createElement(RptMetasVista,{state:state,set:set,totals:totals,goals:goals,vacia:vacia,h:hMeta,tabs:tabs,onInfo:onAbrirReparto,onOferta:desdeBolsa,onAdd:function(){ setAdding(true); }}),
    React.createElement(ReservaDetect,{state:state,set:set,showToast:showToast}),
    goals.length===0 && !vacia && React.createElement("div",{className:"empty"},
      React.createElement("div",{className:"ttl"},t("gl_empty_t")), t("gl_empty_d")),

    /* Nueva meta en su hoja, con etiquetas y el calendario de la app en vez del selector de mes
       nativo, que salía sin estilo (DIS-31, 15/11/2026). Se guarda el mismo «aaaa-mm» que daba el
       selector: del día que se toca solo cuenta el mes. Cerrar la hoja descarta, como «Cancelar». */
    adding && React.createElement(GoalHoja,{title:t("v4_goal_new"),form:form,setForm:setForm,attr:"data-goal-add",closer:addCloser,state:state,
      onClose:function(){ sentRef.current=false; setAdding(false); setForm(blank); },
      ctaOn:(parseFloat(String(form.target).replace(',','.'))||0)>0,ctaLabel:t("gl_create"),onSave:addGoal}),
    // Con metas, «+ Añadir» va en la cabecera (como Recibos y Deudas). Solo la pantalla vacía conserva el botón grande: la primera meta es LA acción.
    goals.length===0&&!vacia&&React.createElement("button",{type:"button",className:"btn btn-primary btn-block v4-goal-first","data-act":"goal-first",onClick:function(){ setAdding(true); }},t("gl_first")),

    React.createElement(ContributeGoalSheet,{goal:contribGoal,state:state,onClose:function(){ setContribGoal(null); },
      onContribute:function(amt,bank){ addToGoal(contribGoal,amt,bank); }}),
    fichaMeta&&React.createElement(metaKindDe(fichaMeta)?MbFicha:RptMetaFicha,{key:fichaMeta.id,g:fichaMeta,state:state,totals:totals,h:hMeta,onClose:function(){ setFichaMetaId(null); }}),
    editingGoal&&React.createElement(GoalEditSheet,{key:editingGoal.id,goal:editingGoal,state:state,set:set,onClose:function(){setEditingGoal(null);},onDelete:delGoal,showToast:showToast})
  );
}

/* Hoja «Aportar a una meta» — teclado numérico propio + banco de origen (2026-07-18).
   El teclado del sistema rompía la estética y no dejaba elegir el banco; esto es igual que
   el sheet «Apuntar» del +. No mueve saldos de cuentas (la hucha de metas es un bote aparte),
   solo suma a la meta y recuerda de qué banco la nutres. */
function ContributeGoalSheet({goal, state, onClose, onContribute}){
  const [raw,setRaw]=useState("");
  const [bank,setBank]=useState(null);
  const hecho=useRef(false);
  const bankOpts=useMemo(function(){
    const seen={}; const out=[];
    (state.accounts||[]).forEach(function(a){ if(a&&a.ent&&!seen[a.ent]){ seen[a.ent]=1; out.push(a.ent); } });
    return out;
  },[state.accounts]);
  useEffect(function(){
    if(goal){
      setRaw(""); hecho.current=false;
      // Pre-selecciona el último banco usado en esta meta, o la cuenta de gasto diario, o la 1ª.
      const daily=(state.accounts||[]).find(function(a){ return accDaily(a); });
      setBank(goal.fromBank || (daily&&daily.ent) || (bankOpts[0]||null));
    }
  },[goal]);
  const swipe=useSheetSwipe(!!goal, onClose);
  useBackClose(!!goal, swipe.close);
  if(!goal) return null;
  const amt=parseNumPadRaw(raw);
  const save=function(){
    // El botón sigue a la vista mientras la hoja baja: ni suma dos veces ni suma si ya se iba sin guardar.
    const h=swipe.sheetRef.current;
    if(!(amt>0)||hecho.current||(h&&h.parentElement.classList.contains("v4-sheet-out"))) return;
    hecho.current=true;
    try{ if(navigator.vibrate) navigator.vibrate(12); }catch(e){}
    // Se guarda al tocar y la hoja baja después: si Android mata la app a media bajada, la aportación ya está.
    onContribute(amt, bank);
    swipe.close();
  };
  return ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet",ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }}, swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        React.createElement("div",{className:"serif",style:{fontSize:20,fontWeight:600,textAlign:"center",marginBottom:2}}, (goal.emoji||"🎯")+" "+tf("gl_contribute_title",{name:goal.name})),
        React.createElement("div",{className:"v4-apuntar-amt serif num"},
          raw?raw+" €":React.createElement("span",{style:{color:"var(--muted-2)"}},"0 €")),
        bankOpts.length>0 && React.createElement(React.Fragment,null,
          React.createElement("div",{className:"v4-exp-sec",style:{marginTop:2}}, t("gl_contribute_from")),
          React.createElement("div",{className:"v4-chips"},
            bankOpts.map(function(b){
              return React.createElement("button",{key:b,className:"v4-chip"+(bank===b?" on":""),onClick:function(){ setBank(b); }},
                "🏦 "+entOf(b).label);
            })
          )
        ),
        React.createElement(NumPad,{value:raw, onChange:setRaw}),
        React.createElement("button",{className:"v4-cta",disabled:!(amt>0),style:!(amt>0)?{opacity:.5}:null,onClick:save},
          amt>0?tf("gl_contribute_save",{x:eur(amt)}):t("gl_contribute"))
      )
    ), document.body);
}


/* GASTO REAL MEDIO (diseño de Metas, 29/11/2026): lo que de verdad cuesta un mes tuyo, para el
   colchón y para la meta de Libertad. Se mira el pasado y no el presupuesto: el presupuesto es lo
   que querrías gastar, y un colchón calculado con un deseo se queda corto el mes que hace falta.
   Meses: los 6 últimos CERRADOS (el actual va a medias y bajaría la media), sin los anteriores al
   primer movimiento y sin el primero si empezó con menos de 20 días de datos (un mes a medias no es
   un mes). Con 3 o más se da por buena; con 1-2 sale «provisional»; con 0 no hay cifra (null).
   Cada mes = día a día bruto (`closedMonthBudgetStats().spent`, que ya saca neutras, traspasos
   propios, posibles repetidos, lápidas, aportaciones a metas y cargos de recibo; y aquí, el cargo de
   cuota aún sin enlazar) + recibos (`fixedMonthlyOf`, la cifra de la cabecera de Recibos) + cuotas
   de las deudas vivas ese mes. Un mes sin día a día no cuenta (`vacios`); el gasto de bancos que no
   son de gasto diario tampoco, como en Gastos, pero se apunta cuáles (`bancosFuera`).
   Bruto y no neto: un ingreso no hace que te haga falta menos colchón.
   Un mes que pasa de 2× la mediana de los otros entra como esa mediana: la mudanza de agosto no
   tiene que inflar el colchón para siempre. Todo en céntimos. → {mes, meses, n, provisional, finMes, vacios, bancosFuera}
   `mes` en €, `finMes` = media de las cuotas de deudas CON plazo (Libertad las descuenta: se acaban). */
const GRM_MESES=6, GRM_MIN=3, GRM_DIAS_MIN=20;
const _gastoRealMemo=new WeakMap();
// Cada lectura de la nube cambia los sellos del estado: con el memo solo por el objeto, abrir la app o volver a ella
// rehacía los seis meses dos y tres veces (23/12/2026). Ver `mcMismoEstadoSinSellos`.
let _gastoRealUltimo=null;
function grmPrimerMovimiento(state){
  const del=expenseDeletedSet(state), ahora=Date.now();
  const exps=(state&&state.expenses)||[], marcas=gastosMs(exps);
  let min=Infinity;
  exps.forEach(function(e,i){
    if(!e||!e.date) return;
    // `gastosMs` pone «ahora» a lo ilegible, y eso no es el primer movimiento de nadie: esas se releen aquí.
    let ms=marcas[i];
    if(typeof e.date!=="string"||ms>=ahora) ms=_pdMs(String(e.date).trim());
    // La lápida, al final: solo importa la de una fila que sería la primera.
    if(ms<min&&!expenseIsTombstoned(e,del)) min=ms;
  });
  return min===Infinity?null:min;
}
// Meses cerrados que cuentan, del más reciente al más viejo: [{startMs,endMs,y,m}] (m 1-12).
function mesesCerradosConDatos(state, nowMs, cuantos){
  const first=grmPrimerMovimiento(state);
  if(first==null) return [];
  const fp=madridYmdParts(first), firstYm=fp.y*12+fp.m-1;
  const out=[];
  let end=inicioDeMesMs(nowMs!=null?nowMs:Date.now());
  for(let i=0;i<(cuantos||GRM_MESES);i++){
    const start=inicioDeMesMs(end-1), p=madridYmdParts(start+5*864e5), ym=p.y*12+p.m-1;
    if(ym<firstYm) break;
    if(ym===firstYm){
      const diasMes=new Date(Date.UTC(p.y,p.m,0)).getUTCDate();
      if(diasMes-fp.d+1<GRM_DIAS_MIN) break;
    }
    out.push({startMs:start,endMs:end,y:p.y,m:p.m});
    end=start;
  }
  return out;
}
// Cuota de una deuda en un mes PASADO o actual (m 1-12). Con plazo: dentro de él. Sin plazo no se
// sabe cuándo se acabó, así que cuenta mientras siga viva hoy (`debtActive`), y desde `cuotaDesde` si
// una edición movió el ancla a hoy (`debtReancla`). Antes de eso solo cuenta lo que un pago enlazado prueba
// (`pagado`, céntimos del mes): quien corrigió el saldo sin ese campo no dejó escrito desde cuándo pagaba.
function grmCuotaEn(d, y, m, pagado){
  if(!d||!(Number(d.monthly)>0)) return 0;
  const ym=y*12+(m-1), anchor=(typeof d.asOf==="number")?d.asOf:null;
  const desde=anchor!=null&&d.months==null&&typeof d.cuotaDesde==="number"?Math.min(anchor,d.cuotaDesde):anchor;
  if(desde!=null&&ym<desde) return pagado>0&&d.months==null&&debtActive(d)?Math.min(debtCuotaIn(d,y,m),pagado/100):0;
  if(d.months!=null) return anchor!=null&&ym<anchor+d.months?debtCuotaIn(d,y,m):0;
  return debtActive(d)?debtCuotaIn(d,y,m):0;
}
function grmMediana(xs){
  const a=xs.slice().sort(function(p,q){ return p-q; }), h=a.length>>1;
  return a.length%2?a[h]:Math.round((a[h-1]+a[h])/2);
}
function grmCuenta(state, nowMs){
  // Memo por el propio estado (cada cambio es una copia): el día a día depende de lápidas, recibos,
  // bancos de gasto y traspasos, y una clave por campos se quedaría vieja con el primero que faltara.
  // El día (el del móvil y el de Madrid, que en Canarias no coinciden) y las categorías aprendidas también deciden qué cargo
  // es de un recibo, y no están en el estado. «Mi ciclo» no entra: aquí solo se miran meses naturales ya cerrados.
  // Se miran también con el mismo estado: la app abierta de un día para otro no lo cambia.
  const mesKey=inicioDeMesMs(nowMs), hoy=new Date().toDateString()+netWorthDay();
  const vale=function(x){ return !!x&&x.mesKey===mesKey&&x.hoy===hoy&&x.reglas===USER_CAT_RULES; };
  let u=state&&_gastoRealMemo.get(state);
  if(vale(u)) return u;
  u=_gastoRealUltimo;
  if(!state||!vale(u)||!mcMismoEstadoSinSellos(u.s,state))
    u={s:state,mesKey:mesKey,hoy:hoy,reglas:USER_CAT_RULES,meses:mesesCerradosConDatos(state, nowMs, GRM_MESES),brutos:[],pagado:[],fuera:{},val:null};
  if(state) _gastoRealMemo.set(state,_gastoRealUltimo=u);
  return u;
}
// Lo caro de `gastoRealMedio`, mes a mes: lo gastado y lo pagado de cada deuda (en céntimos) y qué bancos se quedan fuera. Cada mes, una vez.
function grmBruto(u, state, i){
  const w=u.meses[i];
  if(!w||u.brutos[i]!=null) return u.brutos[i];
  const bankEnts=expenseBankEnts(state), del=expenseDeletedSet(state), fuera=u.fuera;
  const exps=(state&&state.expenses)||[], marcas=gastosMs(exps), pagado=u.pagado[i]={};
  exps.forEach(function(e,i){
    const ms=e&&e.date?marcas[i]:NaN;
    if(!(ms>=w.startMs&&ms<w.endMs)||!(e.amount>0)) return;
    if(e.debtId!=null&&e.category==="deudas"&&!e.possibleDup&&(!e.status||String(e.status).toUpperCase()==="BOOK")&&!expenseIsTombstoned(e,del))
      pagado[e.debtId]=(pagado[e.debtId]||0)+Math.round(e.amount*100);
    /* Bancos que NO son de gasto diario: fuera, con el mismo criterio que Gastos, Presupuesto y el
       cierre de mes (`expenseCountsBudget`). Él elige qué bancos son su gasto (17/8): un banco
       «de patrimonio» mueve sobre todo traspasos, recibos y cuotas, que ya entran por su lado, y
       sumarlo daría un gasto medio que no cuadra con ningún mes que él vea en Gastos. Lo que sí
       se hace es decirlo en la ficha (rev-metas-dinero H4): se apunta qué banco gastó y no cuenta. */
    const ent=expenseBankOf(e);
    if(ent&&bankEnts.indexOf(ent)<0&&!CAT_NEUTRAS[e.category]&&!traspasoPropioDerivado(e,state)
      &&!expenseIsTombstoned(e,del)&&!metaDeGasto(e)&&!e.debtId&&expenseSaleDelSaldo(e,state)) fuera[ent]=1;
  });
  return u.brutos[i]=Math.round(((closedMonthBudgetStats(state,w.startMs,w.endMs).spent)||0)*100);
}
/* No pinta nada: deja hecho un mes de `gastoRealMedio`. Los seis de golpe eran ~70 ms seguidos con la CPU de un móvil
   (24/12/2026), dentro de una sola tarjeta, y React solo puede soltar el hilo entre un componente y el siguiente. */
function GrmMes({state,i}){ grmBruto(grmCuenta(state,Date.now()),state,i); return null; }
function gastoRealMedio(state, nowMs){
  const u=grmCuenta(state, nowMs!=null?nowMs:Date.now()), meses=u.meses;
  if(u.val) return u.val;
  const recibos=((state&&state.fixed)||[]).reduce(function(a,e){ return a+Math.round(fixedMonthlyOf(e)*100); },0);
  const debts=(state&&state.debts)||[];
  /* El cargo de una cuota que el banco trajo sin enlazar (aún en «otros») no cuenta dos veces
     (rev-metas-dinero H2): `closedMonthBudgetStats` ya lo deja fuera del gastado (bug 3, 21/12/2026,
     `repCuotasSinEnlazar`) y la cuota se suma aparte. Restarlo también aquí lo quitaba dos veces
     (740 de día a día en vez de 1.000). */
  const vacios=[];
  const filas=[];
  meses.forEach(function(w,i){
    const bruto=grmBruto(u,state,i);
    const diario=bruto, pagado=u.pagado[i]||{};
    /* Un mes sin ningún gasto del día a día es un mes SIN DATOS (banco caído o desconectado), no un
       mes en que no se gastó: con él dentro, 1.000 €/mes salían 833 y el colchón se quedaba corto
       (rev-metas-dinero H3). No cuenta en el divisor y la ficha lo dice. */
    if(bruto<=0){ vacios.push({y:w.y,m:w.m}); return; }
    let cuotas=0, fin=0;
    debts.forEach(function(d){
      const c=Math.round(grmCuotaEn(d,w.y,w.m,pagado[d.id])*100);
      cuotas+=c; if(d.months!=null) fin+=c;
    });
    filas.push({y:w.y,m:w.m,diario:diario,recibos:recibos,cuotas:cuotas,fin:fin,c:diario+recibos+cuotas,atipico:false});
  });
  if(filas.length>=GRM_MIN){
    filas.forEach(function(f,i){
      const med=grmMediana(filas.filter(function(_,j){ return j!==i; }).map(function(x){ return x.c; }));
      if(med>0&&f.c>2*med){ f.atipico=true; f.cuenta=med; }
    });
  }
  const n=filas.length;
  const suma=filas.reduce(function(a,f){ return a+(f.atipico?f.cuenta:f.c); },0);
  const sumFin=filas.reduce(function(a,f){ return a+f.fin; },0);
  return u.val={mes:n?Math.round(suma/n)/100:null, finMes:n?Math.round(sumFin/n)/100:0, meses:filas, n:n, provisional:n>0&&n<GRM_MIN,
    vacios:vacios, bancosFuera:Object.keys(u.fuera).sort()};
}

/* METAS CON TIPO (diseño de Metas, trozo 5): el colchón (`kind:"emergencia"`, `meses` 3|6) y la
   independencia (`kind:"libertad"`, `tasa` 4|3,5|3 %). Su objetivo NO lo escribe él: sale de su
   gasto real (`gastoRealMedio`), porque un colchón tecleado una vez se queda viejo en cuanto la vida
   sube. `target` se guarda solo como FOTO, para la versión anterior (que la ve como meta normal) y
   para el sync; lo que se pinta es `metaObjetivo`. Una sola de cada tipo.
   Libertad = gasto anual / tasa: al 4 % (lo de siempre) son 25 años de gasto; 3,5 % y 3 % son más
   prudentes. Sin las cuotas de deudas CON plazo: esas se acaban antes de vivir de la cartera. */
const META_KINDS={emergencia:1, libertad:1};
const META_MESES=[3,6], META_TASAS=[4,3.5,3];
function metaKindDe(g){ return g&&META_KINDS[g.kind]?g.kind:null; }
// Seis meses por defecto: es el colchón prudente; tres se elige a propósito.
function metaMesesDe(g){ return g&&Number(g.meses)===3?3:6; }
function metaTasaDe(g){ const n=Number(g&&g.tasa); return META_TASAS.indexOf(n)>=0?n:4; }
// Objetivo de la meta en € (2 dec.). Normal: su `target`. Con tipo: calculado; null si aún no hay
// gasto de meses cerrados que mirar (se enseña «—», no un cero que parezca cumplido).
function metaObjetivo(g, state, nowMs){
  const k=metaKindDe(g);
  if(!k) return g?(Number(g.target)||0):0;
  const gm=gastoRealMedio(state, nowMs);
  if(gm.mes==null) return null;
  const mesC=Math.round(gm.mes*100);
  if(k==="emergencia") return mesC*metaMesesDe(g)/100;
  const vivir=Math.max(0, mesC-Math.round(gm.finMes*100));
  return Math.round(vivir*12*100/metaTasaDe(g))/100;
}
// La meta con su foto de objetivo al día. Sin cifra que calcular, la foto de antes no se toca.
function metaConFoto(g, state, nowMs){
  if(!metaKindDe(g)) return g;
  const obj=metaObjetivo(g, state, nowMs);
  return obj==null||obj===g.target?g:Object.assign({}, g, {target:obj});
}
function metaDeKind(state, kind){ return ((state&&state.goals)||[]).find(function(g){ return metaKindDe(g)===kind; })||null; }
/* Crear el colchón o la Libertad. Si ya hay una de ese tipo NO se crea otra: se devuelve la que hay
   para abrirla (dos colchones repartirían el mismo dinero y ninguno diría la verdad). PURA.
   opts: {meses, tasa, monthly, name, emoji}. → {state, id, existe} */
function metaKindCrear(state, kind, opts, idFn){
  if(!META_KINDS[kind]) return {state:state, id:null, existe:false};
  const ya=metaDeKind(state, kind);
  if(ya) return {state:state, id:ya.id, existe:true};
  const o=opts||{}, mo=Number(o.monthly);
  const g={id:(idFn||uid)(), kind:kind, name:o.name||t(kind==="emergencia"?"gl_kind_emergencia":"gl_kind_libertad"),
    emoji:o.emoji||(kind==="emergencia"?"🛟":"🌅"), target:0, saved:0, deadline:null,
    monthly:mo>0?+mo.toFixed(2):null, color:"#5FD08A", createdAt:new Date().toISOString(), done:false, doneAt:null};
  if(kind==="emergencia") g.meses=metaMesesDe(o); else g.tasa=metaTasaDe(o);
  const foto=metaConFoto(g, state);
  return {state:Object.assign({}, state, {goals:((state&&state.goals)||[]).concat([foto])}), id:g.id, existe:false};
}

/* LIBERTAD CON LA CARTERA ENTERA A MERCADO (diseño de Metas, trozo 6). Lo ahorrado para vivir de
   ello es lo que vale HOY todo lo invertido: la misma cifra que Cartera (`totals.invested`), para que
   la meta y la pestaña no se contradigan nunca. Fondos, ETF, acciones, oro y cripto; lo que el
   fichero del bróker ya no trae (`fileGone`) pesa 0, como en todos los totales (18/11).
   Sin precio nuevo, el último valor conocido de la posición; sin CAMBIO a euros, la fila no suma y se
   avisa (cifra aproximada). Nunca se usa el coste como precio: una fila sin valor vale 0 aunque
   costara mil. Precios de más de 48 h, el mismo aviso que Cartera.
   Se parte en «puesto por ti» (coste de las posiciones + redondeo y plan del mes en camino, que
   salen de tu bolsillo) y «el mercado» (valor − coste de las mismas posiciones). El Saveback y las
   recompensas van aparte (`regalo`): no los pusiste tú ni los ganó el mercado. Una fila con valor
   pero sin coste en euros suma a lo ahorrado y no se reparte (`sinCoste`): no se inventa su coste. */
const PRECIOS_VIEJOS_MS=48*60*60*1000;
// La suma de `totals.invested` (11-app-main), para quien no tiene `totals` a mano. El test
// meta-libertad-cartera vigila que las dos fórmulas no se separen.
function carteraInvertidaEur(state, ins){
  const base=((state&&state.investments)||[]).reduce(function(a,i){ return a+(invValueEur(i,state)||0); },0);
  return base+(ins.roundup||0)+(ins.saveback||0)+(ins.monthlyInvest||0)+(ins.rewardsPending||0);
}
function metaLibertadProgreso(state, totals, nowMs){
  nowMs=nowMs!=null?nowMs:Date.now();
  const ins=totals?{roundup:totals.roundupThisMonth, saveback:totals.savebackThisMonth, monthlyInvest:totals.monthlyInvestThisMonth, rewardsPending:totals.rewardsPending}:insumosSaldoGasto(state);
  const ahorrado=totals&&Number.isFinite(totals.invested)?totals.invested:carteraInvertidaEur(state, ins);
  let costeC=0, mercadoC=0, sinCosteC=0, faltaCambio=0, faltaPrecio=0, sinCoste=0, sbC=0;
  /* El Saveback que `aplicarRecompensasTR` ya sumó a su posición le subió el coste, así que pasaba de
     «regalo» a «puesto por ti» (rev-metas-dinero H6): es dinero de TR, no tuyo. Se aparta del coste
     lo que dice el libro (`trRecompensas`, también lo que ya traía el puente). Lo compactado tras un
     año ya no lleva importe y se queda en el coste: no se puede apartar lo que no se sabe. */
  const sbPorInv={};
  const led=(state&&state.trRecompensas)||{};
  Object.keys(led).forEach(function(id){
    const f=led[id];
    if(f&&f.k==="saveback"&&f.inv&&Number(f.eur)>0) sbPorInv[f.inv]=(sbPorInv[f.inv]||0)+Math.round(Number(f.eur)*100);
  });
  ((state&&state.investments)||[]).forEach(function(i){
    if(!i||i.fileGone) return;
    // Sin ningún valor conocido no se reparte: su coste no es lo que vale (suma 0, como en Cartera).
    if(i.value==null||i.value===""){ faltaPrecio++; return; }
    const v=invValueEur(i,state), c=invCostEur(i,state);
    if(v==null){ faltaCambio++; return; }
    if(c==null){ faltaCambio++; sinCoste++; sinCosteC+=Math.round(v*100); return; }
    const cC=Math.round(c*100), sb=Math.min(Math.max(0,cC), sbPorInv[i.id]||0);
    costeC+=cC-sb; sbC+=sb; mercadoC+=Math.round(v*100)-cC;
  });
  const caminoC=Math.round(((ins.roundup||0)+(ins.monthlyInvest||0))*100);
  const regaloC=Math.round(((ins.saveback||0)+(ins.rewardsPending||0))*100)+sbC;
  const lp=invDatosAtMs(state);
  return {ahorrado:ahorrado, puesto:(costeC+caminoC)/100, mercado:mercadoC/100, regalo:regaloC/100, sinCosteEur:sinCosteC/100,
    faltaCambio:faltaCambio, faltaPrecio:faltaPrecio, sinCoste:sinCoste, aprox:faltaCambio>0||faltaPrecio>0,
    preciosViejos:lp>0&&nowMs-lp>PRECIOS_VIEJOS_MS};
}
/* LO QUE APORTAS AL MES A LA CARTERA (trozo 6): media de los mismos meses cerrados que el gasto
   real (`mesesCerradosConDatos`) de lo que SALE hacia el bróker —filas de Inversión con importe
   positivo, sin posibles repetidos ni lápidas— más el plan de TR del mes y el redondeo (estimado solo
   si TR no lo avisó ya en filas, `recompensasEstimadas`), menos lo que VUELVE del bróker (Inversión en
   negativo), con cada mes en cero como mínimo. El plan, solo si el banco no trajo ya su ejecución. El Saveback y las recompensas no cuentan: no salen de tu bolsillo.
   Sin ningún movimiento de inversión, el plan de Cartera (`aportaciones` que se invierten) marcado
   «previsto»: una intención, no un hecho. → {mes €, n, previsto} */
function metaAportacionMes(state, nowMs){
  nowMs=nowMs!=null?nowMs:Date.now();
  const meses=mesesCerradosConDatos(state, nowMs, GRM_MESES);
  const del=expenseDeletedSet(state), exps=(state&&state.expenses)||[], marcas=gastosMs(exps);
  const trAcc=((state&&state.accounts)||[]).find(function(a){ return a&&a.spendFrom; });
  const planC=trAcc?Math.round((trAcc.monthlyInvest||0)*100):0;
  let totalC=0, hay=false;
  meses.forEach(function(w){
    const delMes=exps.filter(function(e,i){ const ms=e&&e.date?marcas[i]:NaN; return ms>=w.startMs&&ms<w.endMs; });
    let mesC=0, planVisto=false;
    delMes.forEach(function(e){
      if(e.category!=="inversion"||e.possibleDup||expenseIsTombstoned(e,del)) return;
      const k=recompensaDe(e);
      if(k&&k!=="roundup"||dividendoReinvertido(e,state)) return;
      const c=Math.round((Number(e.amount)||0)*100);
      if(!c) return;
      // La ejecución del plan que trae el banco de TR ya es esta fila (`esAporteInv`, 08: mismo banco
      // y mismo céntimo): sumar además `monthlyInvest` contaba el plan dos veces (50 € → 100 €/mes,
      // rev-metas-dinero H1). El plan solo se añade el mes en que el banco no lo trajo.
      if(planC>0&&!planVisto&&expenseBankOf(e)===trAcc.ent&&c===planC) planVisto=true;
      hay=true; mesC+=c;
    });
    if(trAcc){
      const ru=Math.round((recompensasEstimadas(state, trAcc, delMes.filter(function(e){ return expenseCountsCash(e,state); }), w.startMs, false).ru||0)*100);
      const plan=planVisto?0:planC;
      if(plan||ru) hay=true;
      mesC+=plan+ru;
    }
    /* Una venta vuelve con su plusvalía: restada entera dejaba la aportación en negativo (500 €/mes
       y una venta de 6.000 → −500 €/mes, rev-metas-dinero H5), revalorización colada como si fuera
       dinero que sacaste. Un mes resta como mucho hasta cero: lo que aportas no baja de no aportar. */
    totalC+=Math.max(0, mesC);
  });
  if(!hay){
    const plan=((state&&state.aportaciones)||[]).filter(function(x){ return bolsaMetaDe(x)==="libertad"; }).reduce(function(a,x){ return a+Math.round((Number(x.amount)||0)*100); },0);
    return {mes:plan/100, n:0, previsto:true};
  }
  return {mes:Math.round(totalC/meses.length)/100, n:meses.length, previsto:false};
}
/* EL COLCHÓN CON EL EFECTIVO DE TUS CUENTAS (maqueta 29/11, opción A que eligió el dueño). Antes el
   colchón solo sumaba lo tecleado y lo marcado desde Gastos: con las cuentas llenas salía 0 €,
   porque el dinero de verdad está en las cuentas y nadie lo teclea dos veces. Ahora él marca qué
   cuentas son colchón (`g.cuentas`, ids «a:<id>» de `accounts` y «ob:<key>» de `obAccounts`) y cuenta
   su saldo, el MISMO que pinta Cartera (`saldoCuentaMostrada` y solo su parte de una conjunta), con
   el objetivo como tope: lo que sobra no es colchón y no se deja que lo parezca.
   Sin `g.cuentas` (nunca eligió) vienen marcadas las que se llaman de ahorro; sin ninguna marcada,
   lo de siempre. Con cuentas, lo apartado a mano NO se suma: ese dinero vive en alguna de ellas y
   contaría dos veces. Un saldo en otra moneda sin cambio no suma y se dice (`desconocidas`). PURA. */
const COLCHON_AHORRO_RE=/saving|ahorro|estalvi/i;
function colchonCuentas(state){
  const ins=insumosSaldoGasto(state);
  const o={injTR:ins.injTR, spentByBank:ins.spentByBank, paidNetByBank:ins.paidNetByBank, roundup:ins.roundup, monthlyInvest:ins.monthlyInvest};
  const out=[];
  ((state&&state.accounts)||[]).forEach(function(a){
    if(!a||a.id==null) return;
    out.push({id:"a:"+a.id, crudo:a.name||"", nombre:a.name||entOf(a.ent).label, eur:Math.round(saldoCuentaMostrada(a,o)*accountShareOf(state,a,"account")*100)/100});
  });
  ((state&&state.obAccounts)||[]).forEach(function(x){
    if(!x||x.key==null) return;
    const v=toEurAmt(x.value||0, x.cur||"EUR", state);
    out.push({id:"ob:"+x.key, crudo:x.name||"", nombre:(state.obLabels&&state.obLabels[x.key])||niceObName(x),
      eur:v==null||!isFinite(v)?null:Math.round(v*accountShareOf(state,x,"ob")*100)/100});
  });
  return out;
}
function colchonMarcadas(g, lista){
  if(Array.isArray(g&&g.cuentas)) return g.cuentas.filter(function(id){ return lista.some(function(c){ return c.id===id; }); });
  return lista.filter(function(c){ return COLCHON_AHORRO_RE.test(c.crudo); }).map(function(c){ return c.id; });
}
// → {lista, marcadas, activo, suma, cuenta, sobra, desconocidas}; `tope` en € o null (sin objetivo, sin tope).
function colchonEfectivo(g, state, tope){
  const lista=colchonCuentas(state), marcadas=colchonMarcadas(g, lista);
  let sumaC=0, desconocidas=0;
  lista.forEach(function(c){ if(marcadas.indexOf(c.id)<0) return; if(c.eur==null) desconocidas++; else sumaC+=Math.round(c.eur*100); });
  sumaC=Math.max(0,sumaC);
  const topeC=tope!=null&&tope>0?Math.round(tope*100):null;
  const cuentaC=topeC==null?sumaC:Math.min(sumaC,topeC);
  return {lista:lista, marcadas:marcadas, activo:marcadas.length>0, suma:sumaC/100, cuenta:cuentaC/100, sobra:(sumaC-cuentaC)/100, desconocidas:desconocidas};
}
/* LIBERTAD QUE SE MUEVE (maqueta 29/11, punto 5): una barra al 1 % no se mueve nunca. Se cuenta cuántos
   meses de tu gasto cubre ya la cartera, con el MISMO gasto que su objetivo (sin las cuotas que se
   acaban), y el siguiente hito corto. A la baja, con un decimal: nunca dice que cubre más de lo que
   cubre. El % de la fila es hacia ese hito (3,5 de 6 meses = 58 %), no hacia el camino entero: con
   el 1,1 % del total la ficha cuadrada parecía vacía y no se movía (dueño, 30/11/2026).
   Hitos: 3 y 6 meses son los del colchón (lo primero que se entiende); 1 y 2 años, un parón largo
   (un sabático, un cambio de trabajo); 3 años, y luego cada 5 años, porque más allá un hito de meses
   tardaría tanto que no se movería. El último es la libertad entera, que depende de la tasa (al 4 %,
   300 meses; al 3 %, 400): los hitos que la pasan no se enseñan.
   → {meses, siguiente (meses del hito, o null cumplida), libre (el siguiente es la libertad entera),
   faltan €, pct entero hacia el siguiente} o null sin gasto medido. */
const LIB_HITOS=[3,6,12,24,36,60,120,180,240];
function libertadMeses(saved, state, nowMs, tasa){
  const gm=gastoRealMedio(state, nowMs);
  if(gm.mes==null) return null;
  const vivirC=Math.max(0, Math.round(gm.mes*100)-Math.round(gm.finMes*100));
  if(!(vivirC>0)) return null;
  // El total al céntimo como `metaObjetivo`: la fila no puede dar la libertad por cumplida con un objetivo distinto.
  const totalM=1200/metaTasaDe({tasa:tasa}), totalC=Math.round(vivirC*12*100/metaTasaDe({tasa:tasa}));
  const sC=Math.max(0, Math.round((saved||0)*100)), meses=Math.floor(sC*10/vivirC)/10;
  if(sC>=totalC) return {meses:meses, siguiente:null, libre:false, faltan:0, pct:100};
  const h=LIB_HITOS.find(function(x){ return x<totalM&&x*vivirC>sC; });
  const sigC=h!=null?h*vivirC:totalC;
  return {meses:meses, siguiente:h!=null?h:totalM, libre:h==null, faltan:(sigC-sC)/100, pct:Math.floor(sC*100/sigC)};
}
/* ESTADO DE LA LIBERTAD A TU RITMO (dueño, 30/11/2026: «lo cumplo en abr 2762, what?»). 743.500 € a 83 €/mes
   son 745 años: una fecha así no dice nada y no se puede hacer nada con ella. Más allá de 40 años (una vida
   de trabajo; la app no sabe tu edad, así que no se mira la jubilación) no se da fecha: se dice que a este
   ritmo no llega y cuánto haría falta al mes para llegar en esos 40 años. Sin mercado, como la previsión de
   siempre: la app no modela rentabilidad y no se inventa una. PURA, en céntimos.
   → {llega, meses, necesario €} o null sin nada que prever (cumplida o sin ritmo). */
const LIB_HORIZONTE_MESES=480;
function libertadEstado(rem, ritmo){
  const remC=Math.round((rem||0)*100), rC=Math.round((ritmo||0)*100);
  if(!(remC>0)||!(rC>0)) return null;
  const meses=Math.ceil(remC/rC);
  return {llega:meses<=LIB_HORIZONTE_MESES, meses:meses, necesario:Math.ceil(remC/LIB_HORIZONTE_MESES)/100};
}
/* La meta tal como se PINTA (barra, «X de Y», previsión con `goalEta`): objetivo calculado y, en
   Libertad, lo ahorrado = la cartera y el ritmo = lo que aportas (si él no fijó uno). El colchón no
   mira la cartera: con cuentas marcadas, su efectivo con tope (`colchonEfectivo`); sin ellas, lo de
   siempre, `saved` + lo marcado desde Gastos. Solo para pintar, como `metaConAportes`: no se le pasa
   a una hoja que edite. */
function metaVista(g, state, totals, nowMs){
  const k=metaKindDe(g);
  if(!k) return metaConAportes(g, state);
  const obj=metaObjetivo(g, state, nowMs);
  // Sin gasto de meses cerrados no hay objetivo: `sinObjetivo` y nunca cumplida. Quien pinta enseña
  // «—» y no pide previsión (`goalEta` con objetivo 0 diría «conseguida»).
  const base=Object.assign({}, k==="libertad"?g:metaConAportes(g, state), {target:obj==null?(Number(g.target)||0):obj, sinObjetivo:obj==null});
  if(obj==null){ base.done=false; base.doneAt=null; }
  if(k!=="libertad"){
    const ef=colchonEfectivo(g, state, obj);
    if(!ef.activo) return base;
    return Object.assign(base, {saved:ef.cuenta, aportado:0, efectivo:ef, done:obj!=null&&obj>0&&ef.cuenta>=obj});
  }
  /* Con aportaciones enlazadas (#991) el «Al mes» es su suma: es lo que él dice que aporta. Sin ellas, lo medido en
     los movimientos de inversión (`metaAportacionMes`), como siempre. */
  const planC=aportacionMetaCts(state,"libertad");
  const p=metaLibertadProgreso(state, totals, nowMs), a=planC>0?{mes:planC/100, n:0, previsto:false, enlazada:true}:metaAportacionMes(state, nowMs);
  return Object.assign(base, {saved:+p.ahorrado.toFixed(2), cartera:p, aportacion:a,
    monthly:g.monthly>0?g.monthly:(a.mes>0?a.mes:null), done:obj!=null&&obj>0&&p.ahorrado>=obj});
}
/* Una meta tal como la cuentan Inicio y la ficha de Plan: lo ahorrado, el objetivo (null = «—»), el % y la previsión.
   Inicio leía `metaConAportes` y Plan `metaVista`, y la misma meta decía dos objetivos (colchón «de 16.000 · 51 %»
   frente a «de 10.600 · 77 %»; Libertad «de 0 € · ¡Conseguida!» frente a «91 %», feedback 1/12/2026). Sin objetivo
   no hay previsión: `goalEta` con objetivo 0 diría «conseguida». En Libertad el ritmo es lo que aportas (`gv.monthly`).
   Libertad a cientos de años vista: sin fecha, `noLlega` dice lo que haría falta al mes (`libertadEstado`). */
function metaTarjeta(g, state, totals, nowMs){
  const lib=metaKindDe(g)==="libertad", gv=metaVista(g, state, totals, nowMs);
  const obj=gv.sinObjetivo?null:(Number(gv.target)||0), saved=gv.saved||0, pct=obj>0?Math.min(100,saved/obj*100):0;
  const ritmo=metaRitmoMensual(state, lib?gv:g), le=lib&&obj>0&&!gv.done?libertadEstado(obj-saved, ritmo):null;
  return {gv:gv, obj:obj, pct:pct, ritmo:ritmo, eta:obj>0?goalEta(gv, ritmo):null,
    noLlega:le&&!le.llega?tf("mb_lib_no_llega",{n:LIB_HORIZONTE_MESES/12,x:eur0(le.necesario)}):null};
}
