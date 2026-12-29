/* ============================================================
   HOGAR — vista fusionada por snapshots (Fase 1+2)
   Cada miembro publica SU vista; el hogar suma sin escribir en app_state ajeno.
   Fase 2: gastos por categoría + fijos (solo lectura, agregados).
   ============================================================ */

/* 10 caracteres y ALEATORIO DE VERDAD (13/9, OPS-06 P1). Eran 6 con `Math.random`: 32⁶ ≈ mil
   millones y sin freno al probar. Con 10 (32¹⁰ ≈ 10¹⁵) y el freno de la migración 0022, adivinar
   un hogar ajeno deja de ser posible. Los códigos viejos de 6 siguen valiendo. Sin I/O/0/1 para
   que no se confundan al dictarlo. */
function mcInviteCode(){
  const c="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf=new Uint32Array(10);
  (window.crypto||self.crypto).getRandomValues(buf);
  let s=""; for(let i=0;i<10;i++) s+=c[buf[i]%c.length];
  return s;
}

function buildHouseholdSnapshot(state, totals, email){
  /* Cada cuenta con SU saldo pintado (`saldoCuentaMostrada`, con los mismos insumos que `totals`),
     no el total de su banco (ronda 240, P3.4 de la revisión 238): con dos cuentas del mismo banco
     cada fila llevaba `bankBal[ent]` entero y la foto enseñaba el banco dos veces. Sumadas por
     banco dan justo `bankBal`. Sin `totals` (pruebas y arranque), `value` a pelo, como antes. */
  const ins={ injTR:totals.injTR, spentByBank:totals.spentByBank, paidNetByBank:totals.paidNetByBank,
    roundup:totals.roundupThisMonth, monthlyInvest:totals.monthlyInvestThisMonth };
  const accounts=(state.accounts||[]).map(function(a){
    const ent=entOf(a.ent);
    const val=saldoCuentaMostrada(a, ins);
    return { name:a.name||ent.label, ent:a.ent, label:ent.label, value:+Number(val).toFixed(2), sinLeer:cuentaSinLeer(a)||undefined };
  });
  // Gastos del mes por categoría (sin comercios: privacidad)
  const byCat={};
  const monthStart=startOfMonth();
  (state.expenses||[]).forEach(function(e){
    if(!(e.amount>0)) return;
    // Un posible repetido (también la fila oculta de una pareja automática) no mueve ninguna cifra:
    // la foto del hogar contaba dos veces la misma compra (14/10/2026).
    if(e.possibleDup) return;
    if(parseDate(e.date)<monthStart) return;
    // El cargo de un recibo ya sale en los fijos de esta misma foto: aquí lo contaría dos veces.
    if(cargoDeRecibo(e, state)) return;
    // Lo que va a una meta no es gasto: tampoco lo es en la foto del hogar.
    if(metaDeGasto(e)) return;
    // Dinero que cambia de cuenta: la foto del hogar lo enseñaría como gasto de «Otros».
    if(traspasoPropioDerivado(e,state)) return;
    // El pago de la tarjeta reconocido: sus compras ya están aquí, cada una en su categoría (29/12/2026).
    if(pagoDeTarjeta(e,state)==="seguro") return;
    const k=e.category||"otros";
    byCat[k]=(byCat[k]||0)+e.amount;
  });
  const expensesByCat=Object.keys(byCat).map(function(id){
    return { id:id, spent:+Number(byCat[id]).toFixed(2) };
  }).sort(function(a,b){ return b.spent-a.spent; }).slice(0,8);
  /* «Gastado» = el bruto menos las patas de un traspaso entre tus cuentas (derivado al leer): con las patas en
     meses distintos (31/10 y 02/11) el bruto de noviembre queda en negativo y no cuadra con el desglose.
     Sin tocar `thisMonthSpent` ni los saldos; nunca por debajo de 0.
     Tampoco el pago de la tarjeta, ni su abono: el cargo contaba otra vez las compras y el abono solo, al mes
     siguiente, las borraba; por eso se mira también con el bruto en 0 justos (29/12/2026). */
  const bruto=Number(totals.thisMonthSpent||0);
  let gastadoHogar=bruto;
  (state.expenses||[]).forEach(function(e){
    if(parseDate(e.date)>=monthStart&&expenseCountsCash(e,state)&&((bruto!==0&&traspasoPropioDerivado(e,state))||pagoDeTarjeta(e,state)==="seguro")) gastadoHogar-=Number(e.amount)||0;
  });
  gastadoHogar=Math.max(0,gastadoHogar);
  // Fijos: total mensual + top 5 (nombre + importe, sin cuentas bancarias)
  const fixedTop=(state.fixed||[]).map(function(f){
    // Misma mensualidad que el total de arriba (`fixedMonthlyOf`): respeta los importes por cobro.
    return { name:f.name||"?", amount:+Number(fixedMonthlyOf(f)).toFixed(2) };
  }).filter(function(f){ return f.amount>0; })
    .sort(function(a,b){ return b.amount-a.amount; }).slice(0,5);
  return {
    displayName:(email&&email.split("@")[0])||"Usuario",
    netWorth:+Number(totals.netWorth||0).toFixed(2),
    activos:+Number(totals.activos||0).toFixed(2),
    debtTotal:+Number(totals.debtTotal||0).toFixed(2),
    invested:+Number(totals.invested||0).toFixed(2),
    liquid:+Number((totals.liquid)||0).toFixed(2),
    /* Falta el saldo de alguna cuenta conectada (22/12/2026): los totales de arriba van a medias, y con
       `ningunSaldo` no hay total que dar. Solo el aviso, sin banco ni importe: esta foto no nombra las
       cuentas sin uso. Con todo leído no viaja (`undefined`), y la versión de antes no lo mira. */
    sinLeer:(totals.sinLeer||[]).length?true:undefined,
    ningunSaldo:totals.ningunSaldo||undefined,
    thisMonthSpent:+Number(gastadoHogar).toFixed(2),
    budget:state.budget||0,
    accounts:accounts,
    expensesByCat:expensesByCat,
    fixedMonthly:+Number(totals.fijosMensual||0).toFixed(2),
    fixedThisMonth:+Number(totals.fijosEsteMes||0).toFixed(2),
    fixedTop:fixedTop,
    appVersion:CONFIG.APP_VERSION,
    publishedAt:new Date().toISOString(),
  };
}

function mergeHouseholdSnapshots(snaps){
  const list=(snaps||[]).filter(function(s){ return s&&s.payload; });
  let net=0, activos=0, debts=0, invested=0, spent=0, fixedM=0;
  const catMap={};
  const byMember=[];
  list.forEach(function(row){
    const p=row.payload||{};
    net+=Number(p.netWorth)||0;
    activos+=Number(p.activos)||0;
    debts+=Number(p.debtTotal)||0;
    invested+=Number(p.invested)||0;
    spent+=Number(p.thisMonthSpent)||0;
    fixedM+=Number(p.fixedMonthly)||0;
    (p.expensesByCat||[]).forEach(function(c){
      catMap[c.id]=(catMap[c.id]||0)+(Number(c.spent)||0);
    });
    byMember.push({
      userId:row.user_id,
      name:p.displayName||"?",
      netWorth:Number(p.netWorth)||0,
      sinLeer:p.sinLeer===true,
      ningunSaldo:p.ningunSaldo===true,
      thisMonthSpent:Number(p.thisMonthSpent)||0,
      fixedMonthly:Number(p.fixedMonthly)||0,
      accounts:p.accounts||[],
      fixedTop:p.fixedTop||[],
      expensesByCat:p.expensesByCat||[],
      publishedAt:row.published_at||p.publishedAt,
    });
  });
  const expensesByCat=Object.keys(catMap).map(function(id){
    return { id:id, spent:+Number(catMap[id]).toFixed(2) };
  }).sort(function(a,b){ return b.spent-a.spent; });
  return {
    netWorth:+net.toFixed(2),
    sinLeer:byMember.some(function(m){ return m.sinLeer; }),
    // Con un solo saldo conocido en toda la casa el total vale, y se dice que le falta algo.
    ningunSaldo:byMember.length>0&&byMember.every(function(m){ return m.ningunSaldo; }),
    activos:+activos.toFixed(2),
    debtTotal:+debts.toFixed(2),
    invested:+invested.toFixed(2),
    thisMonthSpent:+spent.toFixed(2),
    fixedMonthly:+fixedM.toFixed(2),
    expensesByCat:expensesByCat,
    members:byMember,
  };
}
