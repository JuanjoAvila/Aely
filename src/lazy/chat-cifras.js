/* LAS CIFRAS DEL CHAT. Funciones puras: preguntan a las MISMAS funciones que pintan Inicio, Gastos y Plan. Aquí no se calcula ningún
   importe por otro camino; si una pantalla cambia su cuenta, el chat cambia con ella. */
var chatCifras={
  /* La tarjeta del límite de Inicio (Dashboard, 03). `queda` y `pasado` son su cifra; `dia`, lo que da al día (redondeado hacia abajo
     en la moneda que se ve, como `cycleDailyMoney`). Sin límite es no tener ninguno puesto, como en Inicio: si está todo apartado, el
     límite que queda es 0 y se dice (24/12/2026: el chat negaba el límite a quien se había pasado). */
  llego:function(state,ms){
    var bud=dashboardBudgetStats(state), lim=bud.budget!=null?bud.budget:(state.budget||0), gastado=Math.max(0,bud.against);
    var queda=bud.remaining!=null?bud.remaining:lim-gastado, tm=cycleTiming(bud,ms), ritmo=cyclePaceState(gastado,lim,tm.elapsed,tm.days);
    var hay=lim>0&&cycleDailyMoney(queda,tm.left)!=null;
    return {limite:state.budget>0?lim:null,queda:queda,pasado:ritmo.excess,ritmo:ritmo.id,ciclo:!!bud.cycle,quedan:tm.left,dia:hay?Math.floor(queda*DISP.k/tm.left)/DISP.k:null};
  },
  /* Lo pendiente de Recibos (`planChargesMonth`, el mismo que lee Inicio) de hoy a dentro de seis días. Lo atrasado y lo que no tiene
     día se cuentan aparte: decir que se cobra esta semana sería inventárselo. */
  semana:function(state,ms){
    var d=madridYmdParts(ms==null?Date.now():ms), y=d.y, m=d.m, hoy=d.d, dias=new Date(y,m,0).getDate(), fin=new Date(y,m-1,hoy+6);
    var este=planChargesMonth(state,m,y,hoy).pendingBills, lista=[], tarde=0, sinDia=0;
    // `en`: cuántos días faltan.
    var fila=function(x,mes){ return {id:x.id,dia:x.day,mes:mes,en:x.day-hoy+(mes===m?0:dias),nombre:x.name,importe:Math.abs(x.amount),
      // Un recibo variable va con «≈», como su fila de Recibos.
      aprox:(state.fixed||[]).some(function(e){ return "fixed_"+e.id===x.id&&!!e.variable; })}; };
    este.forEach(function(x){ if(x.overdue||x.day!=null&&x.day<hoy) tarde++; else if(x.day==null) sinDia++; else if(x.day<=hoy+6) lista.push(fila(x,m)); });
    if(hoy+6>dias){
      var sm=m%12+1;
      planChargesMonth(state,sm,m===12?y+1:y,0).pendingBills.forEach(function(x){ if(x.day!=null&&x.day<=hoy+6-dias) lista.push(fila(x,sm)); });
    }
    var hay=(state.fixed||[]).length||(state.debts||[]).some(debtActive)||(state.oneoffs||[]).length;
    return {lista:lista,total:hay?lista.reduce(function(a,x){ return a+Math.round(x.importe*100); },0)/100:null,tarde:tarde,sinDia:sinDia,desde:hoy,hasta:fin.getDate(),y:y,m:m};
  },
  // Las categorías de un mes, agrupadas por la que se ve, como «Categorías» de Gastos.
  mes:function(state,ym){
    var c={};
    categorySpentByMonth(state,null,null,gastosMesVentana(ym)).forEach(function(r){ var k=catOf(r.id).id; c[k]=+((c[k]||0)+r.spent).toFixed(2); });
    return c;
  },
  /* En qué se va más el dinero (del último mes cerrado o, si no hay, de este), y detrás lo que más ha subido entre dos meses
     enteros. Si el mes en curso ya supera al último cerrado en esa categoría, se dice (`cursoPasa`). Las barras resaltan el pico
     real (`sel`), no un mes más bajo que los de al lado. Si solo hay importes en otra moneda sin cambio conocido (`sinCambio`),
     no se inventa nada (`id: null`, cifra «—»). */
  gasto:function(state,ms){
    var hoy=madridYmdParts(ms==null?Date.now():ms), yms=[hoy.ym], i, k, sube=null, subeEmp=[];
    while(yms.length<(hoy.m>2?hoy.m:6)) yms.unshift(gastosYmPrev(yms[0]));
    var pri=Infinity, ult=null, sinCambio=0;
    (state.bankTx||[]).forEach(function(x){
      if(x&&x.origCur&&!x.amount&&!(x.origAmount<0)) sinCambio++;
    });
    (state.expenses||[]).forEach(function(e){
      if(!e) return;
      if(e.origCur&&!(e.amount>0)&&!(e.origAmount<0)&&expenseCountsBudget(e,state)){ sinCambio++; return; }
      var x=dateMs(e.date), ym;
      if(!(e.amount>0)||!(x<pri||ult==null||x>ult.x)||!expenseCountsBudget(e,state)) return;
      if(x<pri) pri=x;
      ym=madridYmdParts(x).ym;
      if(ym<=hoy.ym&&(!ult||x>ult.x)) ult={x:x,ym:ym};
    });
    var ini=isFinite(pri)?madridYmdParts(pri):null, meses=yms.map(function(ym){ return ini&&ym>=ini.ym?chatCifras.mes(state,ym):null; });
    var cerrados=yms.map(function(x,n){ return n; }).filter(function(n){ return ini&&n<yms.length-1&&(yms[n]>ini.ym||yms[n]===ini.ym&&ini.d<=3); });
    var de=cerrados[0], a=cerrados[cerrados.length-1];
    if(cerrados.length>1) for(k in meses[a]){
      var x=Math.round(meses[a][k]*100)-Math.round((meses[de][k]||0)*100);
      if(x>0){
        if(!sube||x>sube.x){ sube={x:x,id:k}; subeEmp=[k]; }
        else if(x===sube.x) subeEmp.push(k);
      }
    }
    if(subeEmp.length>1){ subeEmp.sort(); sube.id=subeEmp[0]; }
    // En qué se va más: del último mes cerrado o, si no hay, de este.
    var en=cerrados.length?a:yms.length-1, top=null, topC=0, empate=[], mira=function(){
      top=null; topC=0; empate=[];
      for(k in meses[en]||{}){
        var c=Math.round((meses[en][k]||0)*100);
        if(c>0){
          if(c>topC){ topC=c; empate=[k]; }
          else if(c===topC) empate.push(k);
        }
      }
      if(empate.length){ empate.sort(); top=empate[0]; }
    };
    mira();
    var ultimo=!top&&!!ult;
    if(!top&&ult){
      en=yms.indexOf(ult.ym);
      if(en<0){ en=0; yms=[ult.ym]; meses=[chatCifras.mes(state,ult.ym)]; cerrados=[]; }
      mira();
    }
    var id=top, vals=id==null?[]:meses.map(function(c){ return c?(c[id]||0):null; });
    var curso=yms.indexOf(hoy.ym);
    var cursoPasa=id!=null&&cerrados.length>0&&en===a&&curso>=0&&vals[curso]!=null&&Math.round(vals[curso]*100)>Math.round((vals[a]||0)*100)?vals[curso]:null;
    // Barra resaltada: el pico real de la gráfica (en empate, el más reciente), nunca un valle entre dos mayores.
    var sel=en, picoC=-1;
    for(i=0;i<vals.length;i++){
      if(vals[i]==null) continue;
      var vc=Math.round(vals[i]*100);
      if(i===curso?vc>picoC:vc>=picoC){ picoC=vc; sel=i; }
    }
    return {id:id,empate:empate.length>1?empate:null,sube:sube?sube.x/100:null,subeId:sube?sube.id:null,subeEmpate:subeEmp.length>1?subeEmp:null,
      cursoPasa:cursoPasa,sinCambio:sinCambio,comparados:cerrados.length>1,ultimo:ultimo,medias:ini&&ini.d>3?ini.ym:null,yms:yms,de:cerrados.length>1?de:null,en:en,sel:sel,hoy:hoy,vals:vals};
  },
  /* Cuánto se eriza la cola con la barra `i`: 0 en la más baja y 1 en la más alta, como en la maqueta. Con valor/máximo el mes más barato
     salía ya a dos tercios. Los meses vacíos (null) no cuentan, ni `curso`, el mes sin acabar: el
     día 2 casi no lleva gasto, sería el mínimo y erizaría al más barato de verdad. */
  cola:function(vals,i,curso){
    var hay=vals.filter(function(v,n){ return v!=null&&n!==curso; }), min=Math.min.apply(null,hay), max=Math.max.apply(null,hay);
    return vals[i]==null||!hay.length||max===min?0:Math.max(0,Math.min(1,(vals[i]-min)/(max-min)));
  }
};
