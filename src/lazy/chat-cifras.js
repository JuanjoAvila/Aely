/* LAS CIFRAS DEL CHAT. Funciones puras: preguntan a las MISMAS funciones que pintan Inicio, Gastos y Plan. Aquí no se calcula ningún
   importe por otro camino; si una pantalla cambia su cuenta, el chat cambia con ella. */
var chatCifras={
  /* La tarjeta del límite de Inicio (Dashboard, 03). `queda` y `pasado` son su cifra; `dia`, lo que da al día (redondeado hacia abajo
     en la moneda que se ve, como `cycleDailyMoney`). */
  llego:function(state,ms){
    var bud=dashboardBudgetStats(state), lim=bud.budget!=null?bud.budget:(state.budget||0), gastado=Math.max(0,bud.against);
    var queda=bud.remaining!=null?bud.remaining:lim-gastado, tm=cycleTiming(bud,ms), ritmo=cyclePaceState(gastado,lim,tm.elapsed,tm.days);
    var hay=lim>0&&cycleDailyMoney(queda,tm.left)!=null;
    return {limite:lim>0?lim:null,queda:queda,pasado:ritmo.excess,ritmo:ritmo.id,ciclo:!!bud.cycle,quedan:tm.left,dia:hay?Math.floor(queda*DISP.k/tm.left)/DISP.k:null};
  },
  /* Lo pendiente de Recibos (`planChargesMonth`, el mismo que lee Inicio) de hoy a dentro de seis días. Lo atrasado y lo que no tiene
     día se cuentan aparte: decir que se cobra esta semana sería inventárselo. */
  semana:function(state,ms){
    var d=new Date(ms==null?Date.now():ms), y=d.getFullYear(), m=d.getMonth()+1, hoy=d.getDate(), dias=new Date(y,m,0).getDate(), fin=new Date(y,m-1,hoy+6);
    var este=planChargesMonth(state,m,y,hoy).pendingBills, lista=[], tarde=0, sinDia=0;
    var fila=function(x,mes){ return {id:x.id,dia:x.day,mes:mes,nombre:x.name,sub:x.kind==="debt"||x.kind==="balloon"?t("fj_debt_tag"):(entOf(x.bank).label||""),importe:Math.abs(x.amount),
      // Un recibo variable va con «≈», como su fila de Recibos.
      aprox:(state.fixed||[]).some(function(e){ return "fixed_"+e.id===x.id&&!!e.variable; })}; };
    este.forEach(function(x){ if(x.overdue||x.day!=null&&x.day<hoy) tarde++; else if(x.day==null) sinDia++; else if(x.day<=hoy+6) lista.push(fila(x,m)); });
    if(hoy+6>dias){
      var sm=m%12+1;
      planChargesMonth(state,sm,m===12?y+1:y,0).pendingBills.forEach(function(x){ if(x.day!=null&&x.day<=hoy+6-dias) lista.push(fila(x,sm)); });
    }
    var hay=(state.fixed||[]).length||(state.debts||[]).some(debtActive)||(state.oneoffs||[]).length;
    return {lista:lista,total:hay?lista.reduce(function(a,x){ return a+Math.round(x.importe*100); },0)/100:null,tarde:tarde,sinDia:sinDia,desde:hoy,hasta:fin.getDate()};
  },
  // Las categorías de un mes, agrupadas por la que se ve, como «Categorías» de Gastos.
  mes:function(state,ym){
    var c={};
    categorySpentByMonth(state,null,null,gastosMesVentana(ym)).forEach(function(r){ var k=catOf(r.id).id; c[k]=+((c[k]||0)+r.spent).toFixed(2); });
    return c;
  },
  /* Lo que más ha subido, de enero al último mes cerrado: la diferencia exacta entre dos meses que se ven en las barras. Ni el mes en
     curso ni el primero del historial, si empieza a medias, sirven para decir que algo sube. En enero y febrero no hay dos meses
     cerrados del año: se miran los seis últimos. */
  gasto:function(state,ms){
    var hoy=madridYmdParts(ms==null?Date.now():ms), yms=[hoy.ym], i, k, sube=null, tot={};
    while(yms.length<(hoy.m>2?hoy.m:6)) yms.unshift(gastosYmPrev(yms[0]));
    var pri=Infinity;
    (state.expenses||[]).forEach(function(e){ var x=dateMs(e.date); if(x<pri&&e.amount>0&&expenseCountsBudget(e,state)) pri=x; });
    var ini=isFinite(pri)?madridYmdParts(pri):null, meses=yms.map(function(ym){ return ini&&ym>=ini.ym?chatCifras.mes(state,ym):null; });
    var cerrados=yms.map(function(x,n){ return n; }).filter(function(n){ return ini&&n<yms.length-1&&(yms[n]>ini.ym||yms[n]===ini.ym&&ini.d<=3); });
    var de=cerrados[0], a=cerrados[cerrados.length-1];
    if(cerrados.length>1) for(k in meses[a]){
      var x=Math.round(meses[a][k]*100)-Math.round((meses[de][k]||0)*100);
      if(x>0&&(!sube||x>sube.x)) sube={x:x,id:k};
    }
    // Sin subida: en qué se va más, del último mes cerrado o, si no hay, de este.
    var en=cerrados.length?a:yms.length-1, top=null;
    for(k in meses[en]||{}) if(meses[en][k]>0&&(!top||meses[en][k]>meses[en][top])) top=k;
    var id=sube?sube.id:top;
    return {id:id,sube:sube?sube.x/100:null,comparados:cerrados.length>1,yms:yms,de:cerrados.length>1?de:null,en:en,hoy:hoy,
      vals:id==null?[]:meses.map(function(c){ return c?(c[id]||0):null; })};
  }
};
