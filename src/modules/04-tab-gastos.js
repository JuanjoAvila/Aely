/* ============================================================
   TAB: GASTOS
   ============================================================ */
// «Mi ciclo» (petición pareja 2026-07-11): su nómina no cae en día fijo (23, 24…), así que el mes
// natural le descuadra el ahorro. El ciclo se ancla al ÚLTIMO COBRO REAL apuntado: el ingreso
// más reciente ≥200 € de los últimos 45 días (los bizums pequeños no cuentan). Sin cobro → mes.
/* VARIAS NÓMINAS (petición del dueño, 21/12/2026): con dos sueldos —dos pagadores, en una cuenta
   compartida o no— el ciclo empieza en la nómina MÁS ANTIGUA del grupo y el presupuesto y el reparto
   cuentan todas. Antes se anclaba a la más reciente: con nóminas el 28 y el 2, el día 10 el ciclo
   empezaba el 2 y la del 28 se quedaba fuera, en un «ciclo» de cinco días. Forman grupo las nóminas a
   ≤ NOMINAS_VENTANA_DIAS de la última. Diez días porque la nómina del mes anterior está siempre a ≥25
   (un anticipo al 28 frente al último laborable): nunca entra en el grupo de la siguiente. */
const NOMINAS_VENTANA_DIAS=10;
function lastPaydayOf(expenses, nowMs, delSet, eligible, agrupa){
  const now=nowMs!=null?nowMs:Date.now();
  const todayEnd=new Date(now); todayEnd.setHours(23,59,59,999);
  const cut=now-45*86400000;
  // El banco guarda muchas fechas a las 12:00; cobrar hoy por la mañana ya abre el ciclo.
  // Un apunte fechado mañana no puede adelantar ese reinicio. Se recorre sin ordenar/copiar
  // el histórico porque Inicio consulta el presupuesto en cada render.
  let best=null, bestMs=-Infinity;
  const cand=agrupa?[]:null;
  (expenses||[]).forEach(function(e){
    // Un posible duplicado no confirma que haya entrado dinero; no puede reiniciar el límite.
    if(!e || e.possibleDup || !(e.amount<=-200) || eligible && !eligible(e)) return;
    // La aportación del hogar (01/12/2026) es dinero de otra persona para la casa: no es un cobro tuyo.
    if(CAT_HOGAR_IN[e.category]) return;
    if(expenseIsTombstoned(e,delSet)) return;
    if(!isFinite(new Date(e.date).getTime())) return;
    const ms=dateMs(e.date);
    if(!(ms>=cut && ms<=todayEnd.getTime())) return;
    if(cand) cand.push(e);
    if(ms>bestMs){ best=e; bestMs=ms; }
  });
  if(!best) return null;
  // Solo se agrupan nóminas (`agrupa` lo pide `budgetPaydayOf`): el filtro informativo acepta
  // cualquier ingreso ≥200 € y juntaría Bizums y traspasos al cobro.
  let first=best, firstMs=bestMs;
  const incs=cand?cand.filter(function(e){ const ms=dateMs(e.date); return bestMs-ms<=NOMINAS_VENTANA_DIAS*86400000; }):[best];
  incs.forEach(function(e){ const ms=dateMs(e.date); if(ms<firstMs){ first=e; firstMs=ms; } });
  const d=parseDate(first.date);
  // `inc` es la que abre el ciclo (la más antigua) y quien solo lee una fila sigue igual; `incs`, todas.
  return { start:new Date(d.getFullYear(),d.getMonth(),d.getDate()), inc:first, incs:incs };   // desde las 00:00 del día del cobro
}
// Lo que se cobró al abrir el ciclo: con varias nóminas, la suma (un solo pagador ya no lo describe).
function gxCobroDeCiclo(cycle){
  const incs=cycle.incs||[cycle.inc], m=cycle.inc.merchant;
  const tot=incs.reduce(function(s,e){ return s+Math.abs(e.amount); },0);
  return "+"+eur0(tot)+(incs.length===1&&m&&m!=="Ingreso"?" · "+m:"");
}
// ¿Es esta fila una de las nóminas que abren el ciclo? Un ciclo antiguo sin `incs` solo tiene `inc`.
function esNominaDelCiclo(e, cycle){
  return !!cycle && (cycle.incs ? cycle.incs.indexOf(e)!==-1 : e===cycle.inc);
}
// Al usar «Mi ciclo» como presupuesto, un traspaso o un Bizum grande no puede fingir
// que se ha cobrado la nómina. El filtro informativo antiguo conserva su ancla histórica;
// el límite solo se reinicia con un ingreso identificado por nombre o flujo periódico.
function budgetPaydayOf(state, nowMs, expenses){
  const flows=nominaFlowsOf(state);
  return lastPaydayOf(expenses||state.expenses, nowMs, expenseDeletedSet(state), function(e){ return esNomina(e,flows)&&!nominaEsta(flows.fuera,e); }, true);
}
// Los ingresos periódicos de Plan que pueden ser una nómina. Se calculan una vez por recorrido.
// Van con lo que él contestó a «¿Es la misma nómina?»: `suyas` lo son aunque su nombre no lo diga; `fuera` no abren el ciclo.
function nominaFlowsOf(state){
  const flows=(state.flows||[]).filter(function(f){ return f&&f.kind==="income"&&!f.once&&!f.hogar&&Number(f.amount)>=200; }), dicho=nominaRegistro(state);
  flows.suyas=dicho.suyas; flows.fuera=dicho.fuera;
  return flows;
}
/* ¿Este ingreso es la nómina? La MISMA identificación que abre Mi ciclo (`budgetPaydayOf`), sin
   su ventana de 45 días: el mes natural la usa para dejar la nómina fuera de lo que devuelve
   margen al límite (decisión del dueño, 26/10/2026). Una sola regla para los dos modos: si se
   separaran, la misma nómina abriría el ciclo y a la vez «pagaría» el mes. El importe mínimo y el
   posible duplicado los pone quien llama, como `lastPaydayOf`. */
function esNomina(e, flows){
  if(CAT_NEUTRAS[e.category] || e.category==="bizum") return false;
  if(flows.suyas&&nominaEsta(flows.suyas,e)) return true;
  // Algunos bancos ponen la empresa como comercio y «NÓMINA» solo en el concepto.
  const name=recNorm([e.merchant,e.note,e.concept].join(" "));
  if(/\b(nomina|salario|sueldo|salary|payroll|haberes)\b/.test(name)) return true;
  const bank=expenseBankOf(e);
  if(!bank) return false;
  const d=parseDate(e.date), month=d.getMonth()+1, year=d.getFullYear();
  return flows.some(function(f){ return (f.to||"sabadell")===bank && flowOccursIn(f,month,year)
    && recAmtClose(Number(f.amount),Math.abs(e.amount)) && recNameMatch(f.name,e.merchant); });
}
/* Límites del período EN MILISEGUNDOS, calculados UNA vez. Antes `inPreset` se llamaba por gasto y
   se construía dentro tres o cuatro `new Date()` (startOfMonth, el mes pasado…): con un histórico
   de miles de movimientos eran decenas de miles de objetos Date por render, y era buena parte del
   lag que crecía con el uso (feedback 2026-07-24). Devuelve {from,to} con Infinity de comodín. */
function presetBoundsMs(preset,range,cycleStart){
  const now=new Date();
  // Inicio y FIN de mes en Madrid, como `startOfMonth`: con el fin en hora del dispositivo, un
  // apunte del 1 de octubre a las 00:00 en Madrid (30/9 22:00Z) quedaba fuera del mes en una
  // máquina en UTC (reporte 2026-10-07). saltar 35 días y volver a `inicioDeMesMs` cae siempre en el mes siguiente.
  const monthStart=inicioDeMesMs(now);
  const nextMonthStart=inicioDeMesMs(monthStart+35*864e5);
  const monthEnd=nextMonthStart-1;
  if(preset==="month") return {from:startOfMonth().getTime(), to:monthEnd};
  if(preset==="cycle"){
    const tomorrow=new Date(now); tomorrow.setHours(24,0,0,0);
    return {from:(cycleStart||startOfMonth()).getTime(), to:cycleStart?tomorrow.getTime()-1:new Date(now.getFullYear(),now.getMonth()+1,1).getTime()-1};
  }
  if(preset==="last") return {from:inicioDeMesMs(monthStart-1), to:monthStart-1};
  // Tres meses naturales de Madrid (mes actual y los dos anteriores): inicio local + fin Madrid
  // sumaban casi cuatro meses en cuanto el dispositivo no estaba en Madrid.
  if(preset==="3m") return {from:inicioDeMesMs(inicioDeMesMs(monthStart-1)-1), to:monthEnd};
  if(preset==="custom"){
    let from=-Infinity, to=Infinity;
    if(range&&range.from){ const f=new Date(range.from+"T00:00:00"); if(!isNaN(f.getTime())) from=f.getTime(); }
    if(range&&range.to){ const tt=new Date(range.to+"T00:00:00"); if(!isNaN(tt.getTime())){ tt.setHours(23,59,59,999); to=tt.getTime(); } }
    return {from:from, to:to};
  }
  return {from:-Infinity, to:Infinity};   // "all" y cualquier preset desconocido
}
function inBounds(ms,b){ return ms>=b.from && ms<=b.to; }
// La elección de fechas debe mover juntas lista y cifras; el presupuesto de Inicio y
// sus lectores conserva su propia ventana (reporte 2/10/2026).
function gastosPeriodOf(preset,bounds,cycle){
  return {startMs:bounds.from,todayEndMs:bounds.to===Infinity?Infinity:bounds.to+1,
    cycle:preset==="cycle"?cycle:null};
}
/* GASTOS v5 · LA CIFRA VIVA (20/10/2026, docs/design/gastos-v5/SPEC.md §3).
   Arriba se ve lo gastado del mes y, al bajar, lo gastado HASTA el día que queda bajo la
   cabecera. Eso no se puede calcular en cada evento de scroll recorriendo el histórico (AGENTS
   §7 bis): se recorre UNA vez por cambio de datos y se guarda la suma por día; el scroll solo
   consulta tablas.
   Día = día del DISPOSITIVO, el mismo con el que la lista agrupa sus encabezados; mes = mes de
   MADRID, el de las ventanas del presupuesto (`inicioDeMesMs`). En España coinciden siempre.
   La caché va por HORA porque los cambios de hora de Madrid caen en hora en punto: todas las
   filas de la misma hora son del mismo día, y así no se construye un `Date` por fila. */
const _gastosDiaCache=new Map();
function gastosDia(ms){
  const hk=Math.floor(ms/36e5);
  let v=_gastosDiaCache.get(hk);
  if(v) return v;
  if(_gastosDiaCache.size>60000) _gastosDiaCache.clear();
  const d=new Date(hk*36e5);
  v={k:d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate(), ym:madridYmdParts(hk*36e5).ym};
  _gastosDiaCache.set(hk,v);
  return v;
}
/* Suma por día de lo que cuenta en el presupuesto, con la MISMA regla fila a fila que
   `monthBudgetStats` (`budgetRowSigned`). `sp` = gastado, `inc` = ingresos que cuentan.
   `cum` acumula desde el principio del mes de Madrid (`porMes`) o desde el principio de la
   ventana (ciclo, rango, todo), en orden de fecha. `earliest` = la fila más antigua del
   histórico: sirve para no comparar con un mes que el histórico no cubre entero.
   `fila` (opcional) cambia la regla por fila: el filtro de categoría suma solo lo de esa
   categoría con la regla del desglose (`gastosFilaCat`). `n` cuenta las filas que suman y `tot`
   es el total de la ventana (la cifra del filtro fuera de «meses»). */
function gastosCifraDias(state, expenses, period, fromMs, toMs, porMes, fila){
  const delSet=period.cycle?expenseDeletedSet(state):null;
  const st=Object.assign({},state,{expenses:expenses});
  /* La cuota sin enlazar no es gasto diario (`monthBudgetStats`, bug 3): sin quitarla aquí, al bajar se leía la cifra
     de arriba más esa cuota (21/12/2026). Solo con la regla del presupuesto; un filtro trae la suya. */
  const sinEnlazar=fila?null:repCuotasSinEnlazar(st);
  const days=Object.create(null), months=Object.create(null);
  let earliest=Infinity;
  (expenses||[]).forEach(function(e){
    if(!e) return;
    const ms=dateMs(e.date);
    if(ms<earliest) earliest=ms;
    if(ms<fromMs || ms>=toMs) return;
    const v=fila?fila(e, st):sinEnlazar.has(e)?0:budgetRowSigned(e, st, period, delSet);
    if(!v) return;
    // Día del dispositivo Y mes de Madrid: fuera de España un mismo día local puede caer en dos
    // meses de Madrid, y cada parte suma en el suyo (como en la lista).
    const info=gastosDia(ms), key=info.k+"|"+info.ym;
    let day=days[key];
    if(!day) day=days[key]={k:info.k, ym:info.ym, sp:0, inc:0, dev:0, n:0};
    if(v>0) day.sp+=v; else{ day.inc-=v; if(esDevolucionDeCompra(e,st)) day.dev-=v; }
    day.n++;
  });
  const keys=Object.keys(days).map(function(x){ return days[x]; }).sort(function(a,b){ return a.k-b.k || (a.ym<b.ym?-1:a.ym>b.ym?1:0); });
  let run={sp:0,inc:0,dev:0}, lastYm=null;
  const tot={sp:0,inc:0,dev:0,n:0};
  keys.forEach(function(day){
    if(porMes && day.ym!==lastYm){ run={sp:0,inc:0,dev:0}; lastYm=day.ym; }
    run={sp:run.sp+day.sp, inc:run.inc+day.inc, dev:run.dev+day.dev};
    day.cum=run;
    const m=months[day.ym]||(months[day.ym]={sp:0,inc:0,dev:0,n:0});
    m.sp+=day.sp; m.inc+=day.inc; m.dev+=day.dev; m.n+=day.n;
    tot.sp+=day.sp; tot.inc+=day.inc; tot.dev+=day.dev; tot.n+=day.n;
  });
  return {days:days, keys:keys, months:months, earliest:earliest, porMes:!!porMes, tot:tot};
}
/* La regla del DESGLOSE por categoría (`categorySpentByMonth`), fila a fila: solo gasto (>0) que
   cuenta en el presupuesto, y la categoría tal como se PINTA (`catOf`: un id retirado suma en
   «Otros», como la fila de Categorías). Así el total del filtro es exactamente la cifra de su fila
   en Categorías, y la suma de los días del filtro, ese total. */
// `sub` (#817): undefined = toda la principal; "" = sin concretar; un id = solo esa sub.
function gastosFilaCat(id, sub){
  return function(e, st){ return e.amount>0 && catOf(e.category||"otros").id===id && (sub===undefined || (subOf(e,st)||"")===sub) && expenseCountsBudget(e, st) ? e.amount : 0; };
}
/* La regla por fila de los filtros de la hoja: solo lo que está en la lista (`filtrados`), y de
   ello lo que la tarjeta no pinta como «no cuenta» (recibos y cuotas, inversiones y traspasos, otro
   banco, posibles repetidos) salvo que ese cajón se haya pedido en «Qué contar». Gasto en positivo,
   lo que entra en negativo, como `budgetRowSigned`. La aportación a una meta (`meta`) tampoco suma:
   la tanda 6 nació antes que ese cajón y, con un filtro de la hoja, la cifra y el total del día la
   contaban aunque su tarjeta dijera que no cuenta (integración de la 4.26.172). No está entre los
   chips de «Qué contar», así que con filtro nunca suma, igual que en el presupuesto. */
const GX_NO_SUMA={neutra:1, otrobanco:1, posible:1, deuda:1, recibo:1, meta:1};
function gastosFilaVista(filtrados, cajones){
  const en=new Set(filtrados);
  return function(e, st){
    if(!en.has(e)) return 0;
    // La aportación de la pareja sale en «ingreso», pero no entra en el titular (01/12/2026).
    if(CAT_HOGAR_IN[e.category]) return 0;
    const bk=expenseBucket(e, st);
    if(GX_NO_SUMA[bk] && cajones.indexOf(bk)===-1) return 0;
    return e.amount>0||e.amount<0 ? e.amount : 0;
  };
}
/* Lo acumulado hasta el día `k` (aaaammdd) del mes `ym` incluido. Un día sin nada que cuente
   hereda lo del último día que sí; antes del primero (o del primero de SU mes, si se acumula por
   mes), cero. Búsqueda binaria: se llama en cada cambio de día visible, no puede recorrer nada. */
function gastosCumDia(cifra, k, ym){
  const keys=cifra.keys;
  const antes=function(d){ return d.k<k || d.k===k && (!ym || d.ym<=ym); };
  let lo=0, hi=keys.length-1, at=-1;
  while(lo<=hi){ const mid=(lo+hi)>>1; if(antes(keys[mid])){ at=mid; lo=mid+1; } else hi=mid-1; }
  if(at<0) return {sp:0,inc:0,dev:0};
  const day=keys[at];
  if(cifra.porMes && ym && day.ym!==ym) return {sp:0,inc:0,dev:0};
  return day.cum;
}
function gastosDiaDe(cifra, k, ym){ return cifra.days[k+"|"+ym]||null; }
// Fuera del Balance, lo gastado menos lo devuelto de una compra: la cifra de `gastadoDeSumas` (21/12/2026).
function gastosValor(x, mode){ return mode==="net" ? x.sp-x.inc : Math.max(0, x.sp-(x.dev||0)); }
// Lo de un día suelto, sin tope en 0: el día de una devolución sale en positivo y la suma de los días da la cifra.
function gastosDiaValor(d, mode){
  if(!(d.sp>0) && !(d.dev>0) && !(mode==="net"&&d.inc>0)) return null;
  return mode==="net" ? d.sp-d.inc : d.sp-(d.dev||0);
}
// «Entra» y «sale» de un balance: lo devuelto de una compra resta de lo que sale, no es un ingreso (21/12/2026).
function gastosEntraSale(x){ const d=Math.min(x.dev||0,x.sp); return {entra:x.inc-d, sale:x.sp-d}; }
// «2026-09» ↔ índice de mes: con aritmética de enteros, sin `Date`.
function gastosYmPrev(ym){
  const y=+ym.slice(0,4), m=+ym.slice(5,7);
  return m===1 ? (y-1)+"-12" : y+"-"+String(m-1).padStart(2,"0");
}
function gastosYmInicioMs(ym){ return inicioDeMesMs(Date.UTC(+ym.slice(0,4),+ym.slice(5,7)-1,15)); }
// La ventana de un mes de Madrid con la forma de `selectedPeriod` (sin ciclo): día 1 → día 1 siguiente.
function gastosMesVentana(ym){
  const ini=gastosYmInicioMs(ym);
  return {startMs:ini, todayEndMs:inicioDeMesMs(ini+35*864e5), cycle:null};
}

/* SUSCRIPCIONES COMO BANDEJA (Gastos v5, SPEC §6): cada detectada es una tarjeta y al tocarla sale
   su ficha con los últimos cobros y las tres decisiones. Las cifras son las de la detección de
   siempre (`detectSubscriptions`: lo de cada cobro y su periodo, semana, mes o año); fechas, día y
   banco salen de los cargos reales que guarda (`ult`). «Seguidos» solo si no falta ningún mes entre
   el primero y el último: un cobro cada dos meses no puede salir como «cada mes». */
function gxSubFrec(sp){
  if(sp.per==="semana") return tf("gv5_sub_sem_seguidas",{n:sp.months});
  if(sp.per==="anio") return tf("gv5_sub_anios_seguidos",{n:sp.months});
  return sp.span===sp.months?tf("gv5_sub_seguidos",{n:sp.months}):tf("gv5_sub_de",{n:sp.months,m:sp.span});
}
function gxSubBanco(sp){ const bk=sp.ult&&sp.ult[0]?expenseBankOf(sp.ult[0].e):null; return bk?(entOf(bk).label||entOf(bk).mono):null; }
const GxSubTarjeta=React.memo(function GxSubTarjeta({sp, vuelve, onOpen}){
  const c=catOf(sp.cat), bk=gxSubBanco(sp);
  /* Solo el periodo: «6 meses seguidos · CaixaBank» no cabía a 360 y se comía el banco (237,
     P1-6). La cuenta exacta sigue en la ficha; un mes saltado sí se dice aquí. */
  const cada=sp.per==="semana"?t("gv5_sub_cadasem"):sp.per==="anio"?t("gv5_sub_cadaanio")
    :sp.span===sp.months?t("gv5_sub_cadames"):tf("gv5_sub_de",{n:sp.months,m:sp.span});
  return React.createElement("button",{type:"button",className:"gx-sub","data-sub":sp.key,onClick:function(){ onOpen(sp.key); }},
    React.createElement("span",{className:"gx-sub-ic","aria-hidden":true,style:{background:c.color+"22",color:c.color}},c.icon),
    React.createElement("span",{className:"gx-sub-txt"},
      React.createElement("span",{className:"gx-sub-nm"},sp.name),
      React.createElement("span",{className:"gx-sub-meta"},cada+(bk?" · "+bk:"")),
      vuelve&&React.createElement("span",{className:"gx-sub-vuelve"},t("gv5_sub_vuelve"))),
    // Sin «al mes» en cada fila: ya lo dice la cabecera y el periodo va a la izquierda (P1-6). La
    // semanal y la anual sí dicen lo que pesan al mes: es lo que suma la cifra de arriba, y sin eso
    // las filas no cuadraban con ella (crítica de diseño 237).
    React.createElement("span",{className:"gx-sub-am"},
      React.createElement("span",{className:"num serif"},eur(sp.amount)),
      sp.per&&sp.per!=="mes"&&React.createElement("span",{className:"gx-sub-eq num"},tf("gv5_sub_eqmes",{x:eur(sp.mensual)}))));
});
/* Ficha de una suscripción (SPEC §6.4). `f` = {sp, vuelve}, una FOTO de la tarjeta tocada: la
   acción la quita de la bandeja y la hoja tiene que poder cerrarse con su animación enseñando
   todavía lo que se decidió. El importe se puede corregir antes de pasarla a Recibos (petición
   2026-08-03: luz y gas varían y no hay que arreglarlo a mano el mes siguiente). Las dos que no
   tienen vuelta atrás en la app (baja y «no es») preguntan antes; si se cancela, la ficha sigue. */
function GxSubFicha({f, onClose, onRecibos, onBaja, onNo}){
  const open=!!f, sp=f&&f.sp;
  const swipe=useSheetSwipe(open, onClose);
  useBackClose(open, swipe.close);
  const titleRef=useRef(null), titleId=React.useId();
  const [amt,setAmt]=useState({k:null, v:""});
  if(sp && amt.k!==sp.key) setAmt({k:sp.key, v:String(sp.amount).replace(".",numDecSep())});
  useEffect(function(){ if(open&&titleRef.current) titleRef.current.focus({preventScroll:true}); },[open]);
  if(!open) return null;
  const c=catOf(sp.cat), bk=gxSubBanco(sp), u0=sp.ult[0], f0=parseDate(u0.e.date);
  const porPer=t(sp.per==="semana"?"gv5_sub_alasem":sp.per==="anio"?"gv5_sub_alanio":"gv5_sub_almes");
  // Cuándo se cobra, según el periodo: el día del mes, el día de la semana o la fecha del año.
  const cuando=sp.per==="semana"?tf("gv5_sub_dia_sem",{d:f0.toLocaleDateString(loc(),{weekday:"long"})})
    :sp.per==="anio"?tf("gv5_sub_dia_anio",{d:f0.toLocaleDateString(loc(),{day:"numeric",month:"long"})})
    :tf("gv5_sub_dia",{d:f0.getDate()});
  const tras=function(p){ Promise.resolve(p).then(function(ok){ if(ok!==false) swipe.close(); }); };
  return ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet gx-subf","data-sheet":"sub-ficha",role:"dialog","aria-modal":"true","aria-labelledby":titleId,ref:swipe.sheetRef,
          style:{maxHeight:"calc(90dvh / var(--zoom,1))"},onClick:function(e){ e.stopPropagation(); }}, swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        React.createElement("div",{className:"gx-subf-cab"},
          React.createElement("span",{className:"gx-sub-ic gx-subf-ic","aria-hidden":true,style:{background:c.color+"22",color:c.color}},c.icon),
          React.createElement("div",{className:"gx-sub-txt"},
            React.createElement("h1",{id:titleId,ref:titleRef,tabIndex:-1,className:"gx-subf-nm"},sp.name),
            // El cuándo solo en la primera línea y el banco con la racha en la segunda: juntos, a 360 el banco se cortaba.
            React.createElement("span",{className:"gx-sub-meta"},cuando),
            React.createElement("span",{className:"gx-sub-meta"},(bk||t("gv5_sub_sinbanco"))+" · "+gxSubFrec(sp))),
          React.createElement("span",{className:"gx-sub-am"},
            React.createElement("span",{className:"num serif gx-subf-amt"},eur(sp.amount)),
            React.createElement("span",{className:"gx-sub-mes"},porPer))),
        f.vuelve&&React.createElement("div",{className:"gx-sub-vuelve gx-subf-vuelve"},t("gv5_sub_vuelve")),
        React.createElement("div",{className:"gx-subf-et"},t("gv5_sub_ultimos")),
        React.createElement("div",{className:"gx-subf-hist"},
          sp.ult.map(function(x,i){
            return React.createElement("div",{key:i,className:"gx-subf-fila"},
              React.createElement("span",{className:"num"},new Date(x.ms).toLocaleDateString(loc(),{day:"numeric",month:"short",year:"numeric"})),
              React.createElement("span",{className:"num gx-subf-fila-am"},eur(x.amount)));
          })),
        React.createElement("p",{className:"gx-subf-anio"},
          tf(sp.per!=="mes"||sp.span===sp.months?"gv5_sub_anio":"gv5_sub_anio_si",{y:eur0(sp.yearly)})),
        React.createElement("label",{className:"gx-subf-imp"},
          React.createElement("span",null,t("gv5_sub_importe")),
          React.createElement("span",{className:"num"},
            React.createElement("input",{type:"text",inputMode:"decimal",value:amt.v,"data-testid":"sub-importe",
              onChange:function(e){ setAmt({k:sp.key, v:e.target.value}); }}),
            " € "+porPer)),
        React.createElement("button",{type:"button",className:"btn btn-primary btn-block","data-sub-accion":"recibos",
          onClick:function(){ onRecibos(sp, amt.v); swipe.close(); }}, t("gv5_sub_recibos")),
        React.createElement("button",{type:"button",className:"btn btn-ghost btn-block","data-sub-accion":"baja",
          onClick:function(){ tras(onBaja(sp)); }}, t("gv5_sub_baja")),
        React.createElement("button",{type:"button",className:"gx-subf-no","data-sub-accion":"no",
          onClick:function(){ tras(onNo(sp)); }}, t("sub_dismiss"))
      )), document.body);
}
// La «i» de Suscripciones (SPEC §6.3): el texto que antes iba encima de la lista, en su hoja.
function GxSubInfo({open, onClose}){
  const swipe=useSheetSwipe(!!open, onClose);
  useBackClose(!!open, swipe.close);
  const titleRef=useRef(null), titleId=React.useId();
  useEffect(function(){ if(open&&titleRef.current) titleRef.current.focus({preventScroll:true}); },[open]);
  if(!open) return null;
  return ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet gx-subf","data-sheet":"sub-info",role:"dialog","aria-modal":"true","aria-labelledby":titleId,ref:swipe.sheetRef,
          onClick:function(e){ e.stopPropagation(); }}, swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        React.createElement("h1",{id:titleId,ref:titleRef,tabIndex:-1,className:"gx-subf-nm serif"},t("gv5_sub_info")),
        [[t("gv5_sub_i_que_t"),t("gv5_sub_i_que")],[t("gv5_sub_i_como_t"),t("gv5_sub_i_como")],[t("gv5_sub_i_hacer_t"),t("gv5_sub_i_hacer")]].map(function(x,i){
          return React.createElement("div",{key:i,className:"gx-subi"},
            React.createElement("div",{className:"gx-subi-t"},x[0]),
            React.createElement("div",{className:"gx-subi-d"},x[1]));
        }),
        React.createElement("button",{type:"button",className:"btn btn-primary btn-block",onClick:swipe.close},t("gv5_sub_i_ok"))
      )), document.body);
}
/* El buscador solo se queda el dedo MIENTRAS SE ESCRIBE (R-12, 18/11/2026). Con `stopSwipe` fijo,
   deslizar para cambiar de pestaña no hacía nada si el dedo caía en él, y con «Mi ciclo» el
   buscador queda justo a media altura, donde se desliza (y=200 en un Pixel 5: 2 de 2 pasadas sin
   cambiar de pestaña). Con el cursor dentro sí es suyo, para mover el cursor o seleccionar. Se marca
   a mano y no con estado: un `setState` por foco repintaría la lista entera. */
/* Y si el teclado se cierra con Atrás, la WebView suele dejar el foco en el campo: sin teclado ya no
   se escribe, así que la marca se quita cuando el `visualViewport` vuelve a su alto (gate de la
   ronda D). Se mira solo mientras hay foco. */
const GX_BUSCA_DEDO={
  onFocus:function(e){
    const caja=e.currentTarget, vv=window.visualViewport;
    caja.setAttribute("data-noswipe","1");
    if(!vv||caja._mcSueltaVv) return;
    const alto=vv.height; let conTeclado=false;
    const mira=function(){
      if(vv.height<alto*0.85){ conTeclado=true; return; }
      if(conTeclado&&vv.height>=alto*0.95){ caja.removeAttribute("data-noswipe"); suelta(); }
    };
    const suelta=function(){ vv.removeEventListener("resize",mira); caja._mcSueltaVv=null; };
    caja._mcSueltaVv=suelta;
    vv.addEventListener("resize",mira);
  },
  onBlur:function(e){
    const caja=e.currentTarget;
    caja.removeAttribute("data-noswipe");
    if(caja._mcSueltaVv) caja._mcSueltaVv();
  },
  onTouchStart:function(e){ if(e.currentTarget.hasAttribute("data-noswipe")) e.stopPropagation(); },
  onTouchMove:function(e){ if(e.currentTarget.hasAttribute("data-noswipe")) e.stopPropagation(); }
};
function Expenses({state, set, showToast, stopSwipe, focusExp, clearFocus, forceAllTs, onGoPlan, onGoInversiones, onRefreshExpenses}){
  /* «Ver todo» desde una ficha puede llegar antes de que Gastos termine de montar. Conservamos
     ese destino solo durante la navegación: el estado inicial lo consume y el evento cubre el
     caso en que la pestaña ya estaba viva. No se guarda en preferencias. */
  const bankPending=typeof window!=="undefined"&&window.__mcExpBank||"";
  const cycleEnabled=!!(state.settings&&state.settings.budgetCycle);
  /* Gastos v5 (20/10/2026): «months» es la lista entera mes a mes con la cifra viva; sustituye a
     Este mes / Mes pasado / 3 meses, que ahora son la fila de meses. Mi ciclo, Rango y Todo siguen
     y se eligen en Filtros (su sitio definitivo, SPEC §7). Con el presupuesto por ciclo, se
     arranca en el ciclo: es lo que dice Inicio y la cifra de arriba tiene que coincidir. */
  const presetDef=cycleEnabled?"cycle":"months";
  const [preset,setPreset]=useState(bankPending?"all":presetDef);
  const cycleEnabledPrev=useRef(cycleEnabled);
  useEffect(function(){
    if(cycleEnabledPrev.current===cycleEnabled) return;
    cycleEnabledPrev.current=cycleEnabled;
    setPreset(cycleEnabled?"cycle":"months");
  },[cycleEnabled]);
  /* Sección de Gastos v5 (SPEC §2.2): movs | cats | subs. No se guarda: entrar en Gastos es
     siempre venir a ver movimientos. El ref es para quien vive fuera del render (el observador
     de la paginación, el tirón). */
  const [secc,setSecc]=useState("movs");
  const seccRef=useRef(secc); seccRef.current=secc;
  /* EN TABLETA (`mc-ancho`) Movimientos está siempre a la derecha y la columna de la izquierda enseña
     Categorías o Suscripciones: «movs» se trata ahí como Categorías. `secc` no se toca al girar, para
     que al volver a la columna única se siga donde se estaba. */
  const ancho=useAncho(), anchoRef=useRef(ancho); anchoRef.current=ancho;
  const seccVista=ancho&&secc==="movs"?"cats":secc;
  const seccElRef=useRef({});
  /* Filtro de categoría (SPEC §4.1 y §5, tanda 3): tocar una categoría en Categorías enseña sus
     movimientos de ESE mes con una píldora que lo quita. `ym` null = el mes en curso (así no se
     queda clavado en el mes viejo si la app sigue abierta al cambiar de mes). Es otra cosa que las
     categorías de la hoja de Filtros: aquí la cifra de arriba pasa a ser la de la categoría.
     `mesSel` es el mes que enseña Categorías (fila de meses, null = el en curso); el filtro nace
     en ese mes. */
  const [catFil,setCatFil]=useState(null);
  const [mesSel,setMesSel]=useState(null);
  /* El ciclo que se ve en Mi ciclo (petición del dueño, 25/10/2026: «que el filtro de meses salga
     también en Mi ciclo y que se note en cuál estás»): el inicio en ms de un ciclo pasado, o null
     = el en curso. Como `mesSel`, no se guarda: entrar en Gastos es ver el ciclo de hoy. */
  const [cicloSel,setCicloSel]=useState(null);
  const cicloSelRef=useRef(cicloSel); cicloSelRef.current=cicloSel;
  const catFilRef=useRef(catFil); catFilRef.current=catFil;
  const mesSelRef=useRef(mesSel); mesSelRef.current=mesSel;
  /* Al salir de Gastos vuelve a Movimientos, sin filtro de categoría y en el mes en curso: todas
     las puertas de entrada (Inicio «Ver gastos», «Ver todo» de una cuenta, la notificación,
     importar) vienen a ver movimientos, y quedarse en Categorías o filtrado haría que aterrizaran
     en otra cosa. Se hace en un hueco libre y solo si sigue fuera: no puede costar un render en
     mitad del gesto de cambiar de pestaña. */
  useEffect(function(){
    let fuera=false;
    return mcOnGastosActive(function(active){
      fuera=!active;
      if(active || seccRef.current==="movs" && !catFilRef.current && !mesSelRef.current && cicloSelRef.current==null) return;
      mcScheduleIdle(function(){
        if(!fuera) return;
        if(seccRef.current!=="movs") setSecc("movs");
        if(catFilRef.current) setCatFil(null);
        if(mesSelRef.current) setMesSel(null);
        if(cicloSelRef.current!=null) setCicloSel(null);
      }, 1500);
    });
  },[]);
  // Tras importar una hoja: salta a "Todo" — lo importado suele traer fechas fuera del mes en
  // curso, y "Este mes" las tapaba en silencio (feedback 2026-08-01).
  useEffect(function(){ if(forceAllTs){ setPreset("all"); setSecc("movs"); setCatFil(null); } },[forceAllTs]);
  const [range,setRange]=useState({from:"",to:""});
  const [calPick,setCalPick]=useState(null);   // "from" | "to" | null — rango a medida, calendario de la casa
  const [sel,setSel]=useState([]);   // categorías seleccionadas; [] = todas
  /* Contrato confirmado 16/9: al entrar se ven los bancos marcados como gasto diario. Vacío
     sigue significando TODOS y queda disponible como elección explícita en el filtro. */
  const [bankSel,setBankSel]=useState(function(){
    const ent=typeof window!=="undefined"&&window.__mcExpBank||"";
    if(ent){ try{ window.__mcExpBank=""; }catch(e){} return [ent]; }
    return expenseBankEnts(state).slice();
  });
  /* La ficha de una cuenta puede mandar aquí sin pasar por `11-app-main.js`: primero activa la
     pestaña mediante su botón real y después este evento efímero deja el histórico filtrado por
     esa cuenta. No se persiste, así volver a entrar en Gastos conserva su comportamiento normal. */
  useEffect(function(){
    const h=function(e){
      const ent=e&&e.detail&&e.detail.ent||window.__mcExpBank; if(!ent) return;
      try{ window.__mcExpBank=""; }catch(err){}
      setPreset("all"); setBankSel([ent]); setBucketSel([]); setSel([]); setQ(""); setFilterOpen(false); setSecc("movs"); setCatFil(null);
    };
    window.addEventListener("mc-open-expenses-bank",h);
    return function(){ window.removeEventListener("mc-open-expenses-bank",h); };
  },[]);
  /* Filtro por cajón (2026-08-17): «cuenta», «ingreso», «neutra», «otrobanco». Es lo que le deja
     separar el caos que describió al volver del crucero. Arranca VACÍO = se ve todo: la lista
     sigue siendo el histórico completo por defecto, esto es para explorar, no un modo nuevo. */
  const [bucketSel,setBucketSel]=useState([]);
  const [q,setQ]=useState("");        // búsqueda por texto (comercio/categoría)
  const [filterOpen,setFilterOpen]=useState(false);
  const [visible,setVisible]=useState(CONFIG.PAGE_SIZE);
  const suppressOpenRef=useRef(0);
  const [undoDelete,setUndoDelete]=useState(null);
  const undoDeleteRef=useRef(null);
  const undoTimerRef=useRef(null);
  useEffect(function(){
    return function(){ if(undoTimerRef.current) clearTimeout(undoTimerRef.current); };
  },[]);
  // Trabajo pesado (suscripciones) solo la 1ª vez que Gastos está activo. NO resetear al
  // salir: si no, los chips de banco parpadean al ir Resumen↔Gastos (feedback 2026-07-16).
  const [heavyOk,setHeavyOk]=useState(false);
  const heavyOkRef=useRef(false);
  const heavyIdleGen=useRef(0);
  // Lo caro de Gastos (detectar suscripciones y pintar su tarjeta) esperaba a que la pestaña
  // estuviera ACTIVA, así que se pagaba AL LLEGAR: en la cola del gesto de deslizar. Medido con
  // la CPU estrangulada x6 y trazado con `Tracing` (2026-07-26): la primera entrada en Gastos
  // costaba una tarea de ~67 ms, de los cuales **59,7 ms eran un Layout completo** (1.196
  // objetos, `partialLayout:false`) — el de las ~50 etiquetas que aparecen de golpe al ponerse
  // `heavyOk` en true. Y se pagaba igual llegando por gesto que tocando la barra de abajo, así
  // que no era el gesto: era esto.
  //
  // Es el mismo error que tenía el montaje de las pestañas, y se arregla igual: el coste no se
  // puede evitar, pero sí ELEGIR CUÁNDO se paga. Ahora se adelanta a un hueco libre aunque la
  // pestaña no esté activa (a esas alturas ya está montada y no hay ningún dedo en la pantalla).
  // El tope generoso —4 s frente a 40 ms— es lo que impide que se cuele a la fuerza en mitad del
  // arranque, que sigue siendo el momento más ocupado; con la pestaña activa manda la prisa.
  //
  // ⚠ Y el aviso de «eres la activa» NO PUEDE ser una prop (2026-07-27 noche). Con `active` en
  // props, CADA entrada a Gastos reconstruía Expenses entero encima del carrusel — y eso era
  // justo su «Deudas→Gastos lagazo / Deudas→Cartera fluido»: hacia Cartera el memo de Gastos no
  // se tocaba; hacia Gastos sí. El expediente ya lo había medido («dejar active fijo quita la
  // asimetría») y lo descartó mal: se puede enterarse sin re-render vía `mcOnGastosActive`.
  // Chips de banco/categoría: el scroll horizontal se quedó en el sheet de filtros
  // (2026-08-05). Aquí solo se resetea al entrar si hubiera resto de scroll de versiones viejas.
  useEffect(function(){ heavyOkRef.current=heavyOk; },[heavyOk]);
  useEffect(function(){
    var unsub=mcOnGastosActive(function(active){
      if(heavyOkRef.current) return;
      var gen=++heavyIdleGen.current;
      mcScheduleIdle(function(){
        if(gen!==heavyIdleGen.current || heavyOkRef.current) return;
        setHeavyOk(true);
      }, active?40:4000);
    });
    return function(){ heavyIdleGen.current++; unsub(); };
  },[]);
  /* LA LISTA Y SUS LÁPIDAS SE DIFIEREN JUNTAS (vídeo del 12/11/2026). Al confirmarse un renombre,
     el mismo `set` cambia el nombre de la fila y pone la lápida del nombre viejo. Con solo los
     gastos diferidos, el render urgente juntaba la fila VIEJA con la lápida NUEVA: la fila de
     1.550 € desaparecía un frame al cerrar la ficha y volvía con el render diferido. */
  const lapidasNow=useMemo(function(){ return {expenses:state.expenses,deleted:state.deleted,
    obAbsorbedPending:state.obAbsorbedPending,obAbsorbedConfirmed:state.obAbsorbedConfirmed,_historyOwner:state._historyOwner}; },
    [state.expenses,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner]);
  const lapidasDef=useDeferredValue(lapidasNow);
  const expensesDef=lapidasDef.expenses;
  // `state` con la porción diferida: lo que se pinta de la lista sale siempre de UNA foto.
  const stateDef=Object.assign({},state,lapidasDef);
  const keyOfE=keyOfExpense;
  const delExpense=function(e){
    if(undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const key=expenseDeletionKey(e), list=state.expenses||[], index=list.findIndex(function(x){ return x.id===e.id; });
    const wasCloud=cloud.enabled();
    const pair=gemeloAutomaticoDe(state,e);
    const paired=pair&&list.find(function(x){ return x.autoGemelo===e.id&&keyOfE(x)===pair.banco; });
    const pairedIndex=paired?list.indexOf(paired):-1;
    // Borrar media pareja de dividendo deja a la otra contando, en el mismo paso (revisión del 23/12/2026).
    const pareja=dividendoReinvertido(e,state), media=pareja&&!pareja.investInvId?pareja:null, vuelve=media&&(media.amount<0?"ingreso":"otros");
    const porBorrar=wasCloud?[e].concat(paired?[paired]:[]).map(function(row){ return borradoPendiente(state,row); }):[];
    // La lápida entra junto con la retirada local: si la nube refresca durante los cinco segundos,
    // no puede resucitar la fila por detrás del toast. La escritura remota sí se encadena para que
    // Deshacer vuelva a subir el MISMO id después de que termine cualquier delete aún en vuelo.
    set(function(s){
      const next=Object.assign({},s,{
        expenses:(s.expenses||[]).filter(function(x){ return x.id!==e.id&&(!paired||x.id!==paired.id); })
      },lapidaPon(s,key));
      // Borrar el movimiento visible también retira su apunte oculto; Deshacer devuelve ambos.
      if(paired){
        Object.assign(next,lapidaPon(next,expenseDeletionKey(paired)));
        // También es un borrado a mano: sin este rastro su lápida parecería una respuesta
        // antigua «es el mismo» y reservaría el aviso del siguiente pago igual.
        next.gemelos=pushGemelos(next.gemelos,[bankDeletionLink(paired)]);
      }
      // Un apunte del banco borrado A MANO deja rastro «sin aviso» (12/10/2026): así el importador
      // no confunde su lápida con un «es el mismo» antiguo y no da por reclamado ningún aviso.
      if(e.source==="ob"||e.source==="ob-hist") next.gemelos=pushGemelos(next.gemelos,[bankDeletionLink(e)]);
      if(media) next.expenses=dividendoMueve(next.expenses,media.id,"inversion",vuelve);
      if(porBorrar.length) next.borradosPend=borradosPendPon(s.borradosPend,porBorrar);
      return next;
    });
    const pending={expense:e,key:key,index:index<0?list.length:index,wasCloud:wasCloud,paired:paired,pairedIndex:pairedIndex,porBorrar:porBorrar,media:media,vuelve:vuelve};
    if(media) subeCat(media,vuelve);
    porBorrar.forEach(function(b){ subirBorrado(b,set); });
    undoDeleteRef.current=pending; setUndoDelete(pending);
    undoTimerRef.current=setTimeout(function(){
      if(undoDeleteRef.current!==pending) return;
      undoDeleteRef.current=null; undoTimerRef.current=null; setUndoDelete(null);
    },5000);
  };
  const undoLastDelete=function(){
    const pending=undoDeleteRef.current;
    if(!pending) return;
    if(undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current=null; undoDeleteRef.current=null; setUndoDelete(null);
    set(function(s){
      const expenses=(s.expenses||[]).slice();
      if(!expenses.some(function(x){ return x.id===pending.expense.id; })){
        expenses.splice(Math.min(pending.index,expenses.length),0,pending.expense);
      }
      // Con su hora: la lápida ya pudo subir a la nube, y sin ella volvería del otro móvil.
      if(pending.paired&&!expenses.some(function(x){ return x.id===pending.paired.id; })){
        expenses.splice(Math.min(pending.pairedIndex,expenses.length),0,pending.paired);
      }
      const next=Object.assign({},s,{expenses:expenses},lapidaLevanta(s,pending.key));
      if(pending.media) next.expenses=dividendoMueve(expenses,pending.media.id,pending.vuelve,"inversion");
      if(pending.paired) Object.assign(next,lapidaLevanta(next,expenseDeletionKey(pending.paired)));
      if(s.borradosPend) next.borradosPend=borradosPendQuita(s.borradosPend,pending.porBorrar);
      return next;
    });
    if(pending.media) subeCat(pending.media,"inversion");
    if(pending.wasCloud){
      // El borrado que siga en vuelo (el primero o un reintento) acaba antes de volver a subirlo.
      Promise.all(pending.porBorrar.map(function(b){ return borradoEnVuelo[b.lapida+"|"+b.id]; })).then(function(){ return Promise.all([pending.expense].concat(pending.paired?[pending.paired]:[]).map(function(row){ return subirGasto(row,"gastos-deshacer"); })); });
    }
  };
  /* Posible repetido OB↔noti (2026-09-07): «es el mismo» borra la fila OB; «son distintos»
     quita la marca y la fila ya cuenta. La lápida solo al borrar (mismo camino que delExpense). */
  const resolveDup=function(e, same){
    if(!e || !e.possibleDup) return;
    if(sourceActionBusy(e.id))return;
    if(!same)return runSourceAction(e,function(){return cloud.setExpenseDup(e,false);},function(s){return resolvePossibleDup(s,e.id,false);},t("g_dup_diff"));
    set(function(s){
      let next=resolvePossibleDup(s, e.id, same);
      if(same){
        next=Object.assign({},next,lapidaPon(next, expenseDeletionKey(e)));
        if(cloud.enabled()) borrarGastoNube(e, "gastos-dup");
      }
      // «Son distintos»: hay que QUITAR la marca también en la nube (B09-D). Si no, la fila sigue
      // siendo `ob-dup:` allí, el servidor la deja fuera del presupuesto y el siguiente pull la
      // vuelve a apagar en el móvil.
      else if(cloud.enabled()) cloud.setExpenseDup(e, false).catch(function(err){ cloud.logEvent("error","setExpenseDup gastos-dup: "+keyOfExpense(e), _errCloudMsg(err)); });
      return next;
    });
    if(same) showToast(t("g_dup_same"));
    else showToast(t("g_dup_diff"));
  };
  const separarGemelo=function(e,unir){
    if(sourceActionBusy(e.id))return;
    const sube=unaSubida(function(l){ if(cloud.enabled()) l.forEach(function(r){ cloud.setExpenseDup(r.expense,r.dup).catch(function(){}); }); });
    set(function(s){
      const next=unir?unirGemeloAutomatico(s,e.id):separarGemeloAutomatico(s,e.id);
      sube(next===s?null:gemelosCambiosNube(next,s.expenses));
      return next;
    });
    showToast(t(unir?"g_auto_paired":"g_auto_separated"));
  };
  const monthlyPending=useRef({}), monthlyState=useRef(state); monthlyState.current=state;
  const [monthlyStatus,setMonthlyStatus]=useState(null);
  const confirmMonthlyInvestment=function(row){
    const ex=Object.assign({},row), proposal=trMonthlyProposal(monthlyState.current,ex,Date.now());
    if(!proposal||monthlyPending.current[ex.id]) return;
    const token={active:true}; monthlyPending.current[ex.id]=token;
    askConfirm({title:t("tr_monthly_title"),sub:t(proposal.purpose?"tr_monthly_semantic":"tr_monthly_question"),ok:t("tr_monthly_confirm")}).then(async function(yes){
      if(!yes) return;
      let timer;
      try{
        setMonthlyStatus({id:ex.id,status:"pending"});
        const read=function(){return token.active?monthlyState.current:null;};
        const ack=await Promise.race([cloud.confirmTrMonthlyInvestment(ex,read),new Promise(function(_,reject){timer=setTimeout(function(){token.active=false;reject(new Error("monthly investment timeout"));},10000);})]);
        const fresh=read(), next=trMonthlyConfirmed(fresh,ex,ack,Date.now());
        if(next===fresh||!trMonthlySaveConfirmed(next,ex.id)) throw new Error("monthly investment not saved");
        // El permiso llega a React solo después de confirmar la fila y leer el guardado durable.
        ReactDOM.flushSync(function(){set(function(s){return s===fresh?next:s;});});
        setMonthlyStatus({id:ex.id,status:"done"}); showToast(t("tr_monthly_done"));
      }catch(err){setMonthlyStatus({id:ex.id,status:"error"});showToast(t("tr_monthly_error"));}
      finally{clearTimeout(timer);}
    }).finally(function(){token.active=false;delete monthlyPending.current[ex.id];});
  };
  const withdrawalPending=useRef({});
  const withdrawalState=useRef(state); withdrawalState.current=state;
  const [withdrawalStatus,setWithdrawalStatus]=useState(null);
  const [sourceActionStatus,setSourceActionStatus]=useState({});
  const sourceActionPending=useRef({});
  const sourceActionBusy=function(id){return !!sourceActionPending.current[withdrawalState.current._historyOwner+"|"+id];};
  const sourceActionMounted=useRef(true);
  useEffect(function(){sourceActionMounted.current=true;return function(){sourceActionMounted.current=false;};},[]);
  const runSourceAction=async function(ex,write,apply,success){
    const before=withdrawalState.current,owner=before._historyOwner,snapshot=expenseSourceActionSnapshot(before,ex.id);
    const key=owner+"|"+ex.id,operation={};
    if(sourceActionPending.current[key]||withdrawalPending.current[ex.id])return false;
    if(!snapshot)return false;
    const remote=cloud.enabled()&&!mcSandbox();let timer;
    const status=function(value){setSourceActionStatus(function(current){
      if(value!=="pending"&&(!current[key]||current[key].operation!==operation))return current;
      const next=Object.assign({},current);if(value)next[key]={id:ex.id,owner:owner,operation:operation,status:value};else delete next[key];return next;
    });};
    sourceActionPending.current[key]=operation;status("pending");
    try{
      if(remote){
        const ack=await Promise.race([(async function(){const result=await write();const session=await cloud.session();if(!session||session.user.id!==owner)throw new Error("source owner changed");return result;})(),new Promise(function(_,reject){timer=setTimeout(function(){reject(new Error("source timeout"));},10000);})]);
        if(!ack||ack.acknowledged!==true||!Array.isArray(ack.rows)||!ack.rows.length)throw new Error("source unconfirmed");
      }
      if(!sourceActionMounted.current)throw new Error("source unmounted");
      let applied=false,appliedSnapshot=null;
      ReactDOM.flushSync(function(){set(function(s){
        applied=false;appliedSnapshot=null;
        if(expenseSourceActionSnapshot(s,ex.id)!==snapshot)return s;
        const next=apply(s);if(!next||next===s)return s;applied=true;appliedSnapshot=expenseSourceActionSnapshot(next,ex.id);return next;
      });});
      if(!applied||expenseSourceActionSnapshot(withdrawalState.current,ex.id)!==appliedSnapshot)throw new Error("source intention changed");
      status(null);if(success)showToast(success);return true;
    }
    catch(err){if(sourceActionMounted.current&&withdrawalState.current._historyOwner===owner){status("error");showToast(t("f_source_save_error"));}return false;}
    finally{clearTimeout(timer);if(sourceActionPending.current[key]===operation)delete sourceActionPending.current[key];}
  };
  const [incomeTransferStatus,setIncomeTransferStatus]=useState({});
  useEffect(function(){
    setIncomeTransferStatus(function(current){let next=current;
      Object.keys(current).forEach(function(key){const a=current[key];
        if(!["error","partial"].includes(a.status)||a.owner!==state._historyOwner||!incomeOwnTransferPlanValid(state,a.plan,true))return;
        const e=(state.expenses||[]).find(function(x){return x.id===a.id;});
        const peer=a.peer&&(state.expenses||[]).find(function(x){return x.id===a.peer.outgoing.id;});
        if(!e||e.category!==a.plan.category||a.peer&&(!peer||peer.category!=="traspaso"||!ownTransferOutgoingValid(state,a.peer,"yes")))return;
        if(next===current)next=Object.assign({},current);delete next[key];
      });return next;
    });
  },[state,incomeTransferStatus]);
  const setIncomeTransfer=async function(plan,peer){
    const initial=withdrawalState.current;
    if(!incomeOwnTransferPlanValid(initial,plan)||peer&&JSON.stringify(incomeOwnTransferPeer(initial,plan))!==JSON.stringify(peer))return;
    const owner=plan.owner,key=owner+"|"+plan.incoming.id,ids=[plan.incoming.id].concat(peer?[peer.outgoing.id]:[]),operation={active:true};
    if(ids.some(function(id){return sourceActionBusy(id)||withdrawalPending.current[id];}))return;
    const sandbox=mcSandbox();
    if(mcSandboxTransition()||!sandbox&&!cloud.enabled())return;
    ids.forEach(function(id){sourceActionPending.current[owner+"|"+id]=operation;withdrawalPending.current[id]=operation;});
    const live=function(){return operation.active&&sourceActionMounted.current&&withdrawalState.current._historyOwner===owner&&mcSandbox()===sandbox&&!mcSandboxTransition()?withdrawalState.current:null;};
    const status=function(value){if(!sourceActionMounted.current||withdrawalState.current._historyOwner!==owner)return;
      setIncomeTransferStatus(function(current){if(value!=="pending"&&current[key]&&current[key].operation!==operation)return current;
        return Object.assign({},current,{[key]:{id:plan.incoming.id,owner:owner,plan:plan,peer:peer,operation:operation,status:value}});
      });
    };
    status("pending");let timer,incomingConfirmed=false;
    try{
      await Promise.race([(async function(){
        if(!sandbox&&!await cloud.canSetIncomeOwnTransfer(plan,live,peer))throw new Error("income transfer unavailable");
        if(!live())throw new Error("income transfer cancelled");
        const ack=sandbox?null:await cloud.setIncomeOwnTransfer(plan,live);
        if(!live()||!sandbox&&!ack)throw new Error("income transfer unconfirmed");
        let applied=false;const incomingAt=Date.now();
        // React puede reproducir el updater después del finally: la decisión con ACK es pura.
        ReactDOM.flushSync(function(){set(function(s){const next=applyIncomeOwnTransfer(s,plan,incomingAt,ack);applied=next!==s;
          // «Contar como ingreso» es su decisión: la pareja derivada no puede devolverla a traspaso.
          return applied&&plan.category==="ingreso"?Object.assign({},next,traspasoPropioNoPon(next,plan.incoming,incomingAt)):next;});});
        const committedIncoming=(withdrawalState.current.expenses||[]).find(function(e){return e.id===plan.incoming.id;});
        if(!applied||!incomeOwnTransferPlanValid(withdrawalState.current,plan,true)||!committedIncoming||committedIncoming.category!==plan.category)throw new Error("income transfer changed");incomingConfirmed=true;
        if(peer){
          // El primer ACK no reserva la otra fila: se valida la pareja elegida, nunca otra parecida.
          if(!live()||!incomeOwnTransferWriteValid(live(),plan,peer,false))throw new Error("income transfer peer changed");
          const peerAck=sandbox?null:await cloud.setIncomeOwnTransfer(plan,live,peer);
          if(!live()||!sandbox&&!peerAck)throw new Error("income transfer peer unconfirmed");
          applied=false;const outgoingAt=Date.now();
          ReactDOM.flushSync(function(){set(function(s){const next=applyOwnTransferDecision(s,peer,"yes",outgoingAt,peerAck);applied=next!==s;return next;});});
          const committedOutgoing=(withdrawalState.current.expenses||[]).find(function(e){return e.id===peer.outgoing.id;});
          if(!applied||!ownTransferOutgoingValid(withdrawalState.current,peer,"yes")||!committedOutgoing||committedOutgoing.category!=="traspaso")throw new Error("income transfer peer changed");
        }
      })(),new Promise(function(_,reject){timer=setTimeout(function(){operation.active=false;reject(new Error("income transfer timeout"));},10000);})]);
      status("done");if(live())showToast(t(plan.category==="ingreso"?"f_incomeown_income_done":"f_incomeown_done"));
    }catch(err){
      status(incomingConfirmed&&peer?"partial":"error");
      if(sourceActionMounted.current&&withdrawalState.current._historyOwner===owner)showToast(t(incomingConfirmed&&peer?"f_incomeown_partial":"f_source_save_error"));
    }finally{
      operation.active=false;clearTimeout(timer);
      ids.forEach(function(id){if(sourceActionPending.current[owner+"|"+id]===operation)delete sourceActionPending.current[owner+"|"+id];if(withdrawalPending.current[id]===operation)delete withdrawalPending.current[id];});
    }
  };
  const [ownTransferStatus,setOwnTransferStatus]=useState({});
  useEffect(function(){
    setOwnTransferStatus(function(current){
      let next=current;
      Object.keys(current).forEach(function(key){const attempt=current[key];
        if(attempt.status!=="error"||attempt.owner!==state._historyOwner)return;
        const e=(state.expenses||[]).find(function(x){return x.id===attempt.id;});
        if(!e||!ownTransferOutgoingValid(state,attempt.plan,attempt.decision))return;
        if(attempt.decision==="yes"?e.category!=="traspaso":e.ownTransferRejected!==true)return;
        if(next===current)next=Object.assign({},current);delete next[key];
      });return next;
    });
  },[state.expenses,state.fixed,state.deleted,state._historyOwner,ownTransferStatus]);
  const recognizeOwnTransfer=function(ex){
    if(sourceActionBusy(ex.id))return;
    const plan=ownTransferPlan(withdrawalState.current,ex);
    if(!plan||withdrawalPending.current[ex.id])return;
    withdrawalPending.current[ex.id]=true;
    askChoice({title:t("f_owntransfer_title"),sub:tf("f_owntransfer_sub",{amount:eur(ex.amount),bank:entOf(plan.incoming.ent).label}),
      options:[{v:"yes",label:t("f_owntransfer_yes")},{v:"no",label:t("f_owntransfer_no")}]}).then(async function(decision){
      if(decision!=="yes"&&decision!=="no")return;
      const key=plan.owner+"|"+ex.id,operation={};
      const status=function(value){setOwnTransferStatus(function(current){
        if(value!=="pending"&&(!current[key]||current[key].operation!==operation))return current;
        return Object.assign({},current,{[key]:{id:ex.id,owner:plan.owner,plan:plan,decision:decision,operation:operation,status:value}});
      });};
      status("pending");
      let timer;
      try{
        let ack;const sandbox=mcSandbox();
        if(!sandbox){
          ack=await Promise.race([cloud.decideOwnTransfer(plan,decision,function(){return withdrawalState.current;}),new Promise(function(_,reject){timer=setTimeout(function(){reject(new Error("transfer timeout"));},10000);})]);
          if(!ack)throw new Error("transfer unconfirmed");
        }
        let applied=false;
        ReactDOM.flushSync(function(){set(function(s){const next=applyOwnTransferDecision(s,plan,decision,Date.now(),ack);applied=next!==s;return next;});});
        if(!applied)throw new Error("transfer changed");
        status("done");if(withdrawalState.current._historyOwner===plan.owner)showToast(t(decision==="yes"?"f_owntransfer_done":"f_owntransfer_rejected"));
      }catch(err){
        const current=withdrawalState.current,e=(current.expenses||[]).find(function(x){return x.id===ex.id;});
        const confirmed=e&&ownTransferOutgoingValid(current,plan,decision)&&(decision==="yes"?e.category==="traspaso":e.ownTransferRejected===true);
        status(confirmed?"done":"error");if(!confirmed&&current._historyOwner===plan.owner)showToast(t("f_owntransfer_error"));
      }
      finally{clearTimeout(timer);}
    }).finally(function(){delete withdrawalPending.current[ex.id];});
  };
  const recognizeWithdrawal=function(ex){
    if(sourceActionBusy(ex.id))return;
    if(!canRecognizeWithdrawal(ex) || ex.category==="traspaso" || withdrawalPending.current[ex.id]) return;
    if(!canRecognizeWithdrawal(ex,withdrawalState.current)){
      showToast(t(withdrawalReceiptLink(withdrawalState.current,ex)||cargoDeRecibo(ex,withdrawalState.current)?"f_withdraw_receipt_blocked":"f_withdraw_error")); return;
    }
    withdrawalPending.current[ex.id]=true;
    askConfirm({title:t("f_withdraw_title"),sub:tf("f_withdraw_sub",{x:eur(ex.amount)}),ok:t("f_withdraw_ok")})
      .then(async function(yes){
        if(!yes) return;
        setWithdrawalStatus({id:ex.id,status:"pending"});
        let timer;
        try{
          if(!canRecognizeWithdrawal(ex,withdrawalState.current)) throw new Error("withdrawal unavailable");
          let ack;const sandbox=mcSandbox();
          if(!sandbox) ack=await Promise.race([cloud.confirmExpenseWithdrawal(ex,function(){ return withdrawalState.current; }),new Promise(function(_,reject){
            timer=setTimeout(function(){ reject(new Error("withdrawal timeout")); },10000);
          })]);
          let applied=false,receiptUndone=false,sinMarca=null;
          ReactDOM.flushSync(function(){ set(function(s){ const next=sandbox?applyRecognizedWithdrawal(s,ex,Date.now()):reconcileConfirmedWithdrawal(s,ex,ack,Date.now());
            receiptUndone=!!withdrawalReceiptLink(s,ex)&&!withdrawalReceiptLink(next,ex);
            // La marca de recibo que se fue con el vínculo (#796) también se quita en la nube, como Deshacer.
            const antes=(s.expenses||[]).find(function(e){ return e.id===ex.id; }),despues=(next.expenses||[]).find(function(e){ return e.id===ex.id; });
            sinMarca=receiptUndone&&antes&&antes.reciboId&&despues&&!despues.reciboId?despues:null;
            applied=next!==s || canRecognizeWithdrawal(ex,s)&&(s.expenses||[]).some(function(e){ return e.id===ex.id && e.category==="traspaso"
              && withdrawalRowMatches(ex,{id:e.id,source:expenseSourceForCloud(e),fecha:e.date,importe:e.amount,comercio:e.merchant}); });
            return next; }); });
          setWithdrawalStatus({id:ex.id,status:applied?"done":"error",receiptUndone:receiptUndone});
          if(applied&&sinMarca&&!sandbox&&cloud.enabled()) cloud.setExpenseRecibo(sinMarca).catch(function(){});
          showToast(t(applied?(receiptUndone?"f_withdraw_receipt_undone":"f_withdraw_done"):withdrawalReceiptLink(withdrawalState.current,ex)?"f_withdraw_receipt_blocked":"f_withdraw_error"));
        }catch(err){
          setWithdrawalStatus({id:ex.id,status:"error"});
          showToast(t(withdrawalReceiptLink(withdrawalState.current,ex)?"f_withdraw_receipt_blocked":"f_withdraw_error"));
        }finally{ clearTimeout(timer); }
      }).finally(function(){ delete withdrawalPending.current[ex.id]; });
  };
  // Recategorizar un gasto a mano: actualiza ESTE, recuerda el comercio (catOverrides) para los
  // futuros y arregla otros gastos del mismo comercio que estuvieran en "Otros".
  // Subcategoría (#817): solo `state.subcats`; la fila del gasto y la nube no cambian.
  const setSub=function(ex,sub){ set(function(s){ return Object.assign({},s,{subcats:subPon(s.subcats,ex,sub)}); }); };
  // Durable en la tabla: sin esto el siguiente pull —que reemplaza los gastos de la nube con
  // lo que hay en `expenses`— devolvía la categoría vieja (2026-08-04).
  const subeCat=function(fila,cat){
    if(cloud.enabled()) cloud.setExpenseCat(fila,cat).then(function(n){
      // Solo una escritura confirmada deja de protegerse (cero filas no es un error en Supabase).
      if(n>0) set(function(p){ const l=ackCategoryWrite(p.expenses, fila, cat, Date.now()); return l===p.expenses?p:Object.assign({},p,{expenses:l}); });
    }).catch(function(){});
  };
  // `dividendo`: viene del botón de la ficha, el único sitio donde se dice que dos filas son un dividendo reinvertido.
  // `sub`: la de dentro elegida a la vez, desde el buscador.
  const setCat=function(ex,newCat,dividendo,sub){
    if(withdrawalPending.current[ex.id]||sourceActionBusy(ex.id)) return;
    if(newCat==="traspaso" && canRecognizeWithdrawal(ex)){ recognizeWithdrawal(ex); return; }
    const mkey=catKey(ex.merchant);
    // "Movimiento" es el hueco que deja un banco que no manda NINGÚN dato (Trade Republic por
    // Open Banking, ver `mapTransaction` en enablebanking.ts) — no es un comercio de verdad, así
    // que ni se aprende como override (contaminaría CUALQUIER futuro gasto sin datos, de cualquier
    // banco) ni dispara el "recategoriza también los del mismo comercio en Otros" (bug 2026-08-04:
    // eso convertía TODOS los movimientos sin datos en Inversión de un solo toque, cada uno con su
    // propia compra de participaciones).
    // Y "Inversión" NUNCA se aprende como override, venga de donde venga el comercio: es un destino
    // del dinero, no un tipo de tienda (ver el blindaje gemelo en `autoCategory`, 00-core.js).
    // Ni se aprende de lo que ENTRA: «Ingreso» en una devolución dejaría como ingreso cada compra
    // futura de esa tienda, y arrastraría a sus gastos en «Otros» (22/12/2026).
    const learnable = mkey && ex.merchant!=="Movimiento" && !CAT_NEUTRAS[newCat] && !(ex.amount<0);
    set(function(s){
      const ov=Object.assign({}, s.catOverrides||{}); if(learnable) ov[mkey]=newCat;
      USER_OVERRIDES=Object.assign({},ov);
      // La equivalencia vale desde AHORA, no desde la fecha del gasto corregido: corregir uno
      // del mes pasado no autoriza a recategorizar lo que baje con fecha de ayer. Y solo en su
      // mismo banco y forma de pago. Repetir la elección no mueve el instante.
      let rules=s.catRules||{};
      if(learnable && CAT[newCat] && !isManualExpenseSource(ex.source)){
        const rk=catRuleKey(ex), had=rules[rk];
        if(!had || had.cat!==newCat || !Number.isFinite(had.at)){
          rules=Object.assign({},rules); rules[rk]={ cat:newCat, at:Date.now() };
        }
      }
      USER_CAT_RULES=Object.assign({},rules);
      // El cashback/round-up ENTRA al efectivo y días después SALE hacia el fondo: dos apuntes del
      // banco para un solo movimiento de dinero. Al marcar la salida como Inversión, su entrada
      // gemela va con ella — si no, sigue contando como ingreso del mes (2026-08-04, queja suya:
      // «me lo detecta duplicado en inversiones y luego como ingreso al principio del mes»).
      // Las dos patas del dividendo reinvertido van y vuelven juntas: si no, contaría solo media pareja (22/12/2026).
      const aInv=newCat==="inversion", div=dividendoRegistro(s), exId=String(ex.id), fila=s.expenses.find(function(e){ return e.id===ex.id; })||ex;
      const junta=dividendo===true?dividendoPosible(fila,s)||dividendoDescartado(fila,s):null;
      if(dividendo===true&&!junta) return s;
      const casada=!aInv&&(div.par.get(exId)||div.medio.get(exId))||null, otraPata=junta||(casada&&casada.category==="inversion"?casada:null);
      /* Elegir Inversión en la lista de categorías mueve esa fila y nada más (23/12/2026): si ese día entró lo mismo, ni se
         lleva la entrada ni compra participaciones. Antes la app lo daba por dividendo aunque fuera el pago de un recibo. */
      const enEspera=div.espera.get(exId)===true;   // de un «sí» con la otra fila sin bajar: tampoco compra
      const gemela=aInv&&!junta&&(enEspera||s.expenses.some(function(e){ return e&&e.id!==ex.id&&sinComercioReal(e.obName!=null?e.obName:e.merchant)&&dividendoCasan(e,fila); }));
      let twinId=null;
      if(aInv&&!junta&&!gemela){
        // La que ya es de una pareja no se le quita.
        const libres=s.expenses.filter(function(e){ return e&&!div.par.has(String(e.id))&&!div.medio.has(String(e.id))&&!div.espera.has(String(e.id)); }), tw=libres[findCashbackTwin(libres,ex)];
        twinId=tw?tw.id:null;
      }
      const otraCat=aInv?newCat:otraPata&&otraPata.amount<0?"ingreso":"otros";
      // Marcar a mano un round-up/cashback como "Inversión" (o deshacerlo) compra/vende de verdad
      // participaciones en el fondo enlazado de esa cuenta — mismo importe real del banco, ver
      // `applyInvestBuy`/`reverseInvestBuy` en 08-motor-bank.js (2026-08-03).
      let invState=s;
      const exps=s.expenses.map(function(e){
        const isTarget=e.id===ex.id;
        const isTwin=!!twinId && e.id===twinId;
        const isOtra=!!otraPata && e.id===otraPata.id, cat=isOtra?otraCat:newCat;
        const isSibling=!isTarget && !isTwin && !isOtra && learnable && catKey(e.merchant)===mkey && e.category==="otros";
        if(!isTarget && !isTwin && !isOtra && !isSibling) return e;
        const wasInv=e.category==="inversion", willBeInv=cat==="inversion";
        const upd=Object.assign({},e,{category:cat});
        // Lo que la nube aún puede devolver hasta que se entere (ver `keepCategoryChoices`).
        const stale=catStaleAfter(e,cat);
        if(stale && stale.length) upd.catStale=stale; else delete upd.catStale;
        delete upd.catAckAt;   // decisión nueva: aún nadie la ha confirmado
        // Sacarla de «Deudas» es decir «esto no es la cuota»: pierde la marca (4.21.0).
        if(isTarget && upd.debtId && newCat!=="deudas"){ delete upd.debtId; delete upd.debtManual; }
        // El gemelo solo cambia de categoría: el dinero ya lo compra su pareja, comprarlo dos veces
        // duplicaría las participaciones del fondo.
        if(isTwin) return upd;
        /* Round up / Saveback de TR (revisión 236, P1-B): su dinero lo suma `aplicarRecompensasTR` una vez
           y lo apunta en `trRecompensas`. Aquí no se compra (ni por el aviso ni por su «Movimiento» del
           banco), y sacarlo de Inversión devuelve lo que sumó; si vuelve, lo suma otra vez el efecto. */
        // La compra de fondo que avisa MyInvestor (#754) también la suma ese efecto, no esta ficha.
        const esAviso=!!recompensaDe(Object.assign({},e,{category:"inversion"})) || avisoRecompensaGemelo(invState, e) || (expenseBankOf(e)==="myinvestor" && !esFilaDeBanco(e) && String(e.obName||"").trim()==="Compra de fondo");
        if(wasInv && !willBeInv && invState.trRecompensas && invState.trRecompensas[e.id]){
          invState=revertirRecompensa(invState, e.id);
        } else if(!wasInv && willBeInv && (esAviso || e.amount<0 || otraPata || isTarget&&gemela)){
          // nada: no es una compra de esta ficha, y el dinero que ENTRA no compra participaciones
          // (lo que compró el dividendo reinvertido ya viene en la cartera)
        } else if(!wasInv && willBeInv){
          const ib=applyInvestBuy(invState, e.ent, Math.abs(e.amount));
          if(ib){ invState=ib.state; upd.investInvId=ib.invId; upd.investShares=ib.shares; upd.investCInv=ib.cInv; upd.investAmountEur=ib.amountEur; }
        } else if(wasInv && !willBeInv && e.investInvId){
          invState=reverseInvestBuy(invState, e.investInvId, e.investShares, e.investCInv, e.investAmountEur);
          delete upd.investInvId; delete upd.investShares; delete upd.investCInv; delete upd.investAmountEur;
        }
        return upd;
      });
      subeCat(ex,newCat);
      if(otraPata) subeCat(otraPata,otraCat);
      if(twinId&&cloud.enabled()){ const tw=s.expenses.find(function(e){ return e.id===twinId; }); if(tw) cloud.setExpenseCat(tw,newCat).catch(function(){}); }
      const fuera={expenses:exps,catOverrides:ov,catRules:rules};
      // Cambiar de principal limpia la sub (#817): una sub solo vale bajo la suya.
      if(newCat!==ex.category && subOf(ex,s)) fuera.subcats=subPon(s.subcats,ex,null);
      /* Las dos o ninguna: puesta aparte, con una operación en curso la principal se negaba y la de dentro borraba la
         que había (23/12/2026). Va en la fila ya cambiada, no en la que se pintó. */
      const cambiada=sub&&exps.find(function(e){ return e.id===ex.id; });
      if(cambiada) fuera.subcats=subPon(fuera.subcats||s.subcats,cambiada,sub);
      /* Sacar él de traspaso una salida del banco es «esto no es un traspaso mío»: sin comercio
         («Movimiento») no se aprende regla ni override y la sincronización la volvía a pasar a traspaso
         (`salidasTraspasoPropio`, re-revisión 230, P2-2). Va en `reciboNo`, que viaja entre móviles. */
      // Igual con lo que la sincronización pasa sola a Inversión (22/12/2026).
      const sinNombre=ex.category==="inversion"&&!casada&&sinComercioReal(ex.obName!=null?ex.obName:ex.merchant);
      if((sinNombre?newCat!=="inversion":ex.category==="traspaso"||traspasoPropioDerivado(ex,s))&&newCat!=="traspaso"&&(esFilaDeBanco(ex)||nominaDicha(s,ex))) Object.assign(fuera,traspasoNoEsMio(s,ex,Date.now()));
      // Lo dicho del dividendo queda con su hora, para que mande sobre lo que otro móvil dijera antes. Inversión elegida a
      // mano también se apunta (`mano`), o el otro móvil la tomaría por la que movía sola la versión anterior.
      const nombrada=dividendoNombrada(s,fila), conQuien=casada||(div.mano.has(exId)?null:dividendoPosible(fila,s)||div.pareja.get(exId)||null);
      const dice=junta?"si":aInv?(fila.category!=="inversion"&&!div.medio.has(exId)&&!enEspera&&(nombrada||gemela)?"mano":null):nombrada||conQuien?"no":null;
      if(dice) Object.assign(fuera,dividendoDice(Object.assign({},s,fuera,{expenses:s.expenses}),junta?[fila,junta]:dice==="no"&&conQuien&&!div.mano.has(String(conQuien.id))?[fila,conQuien]:[fila],dice));
      // «Esto no es la cuota»: lápida para que `marcarCuotasDeDeuda` no la vuelva a meter (4.21.0).
      if((ex.debtId||ex.category==="deudas") && newCat!=="deudas"){
        const k=keyOfExpense(ex), prevNo=s.cuotaNo||[];
        if(prevNo.indexOf(k)<0) fuera.cuotaNo=prevNo.concat([k]).slice(-200);
        // Y olvida el comercio que se aprendió al marcarla a mano, o el siguiente cargo volvería (4.22.2).
        const ak=cuotaAliasKey(ex);
        if(ak && s.cuotaAlias && s.cuotaAlias[ak]){ fuera.cuotaAlias=Object.assign({},s.cuotaAlias); delete fuera.cuotaAlias[ak]; }
      }
      return Object.assign({},invState,fuera);
    });
    const cc=CATEGORIES.concat([INGRESO_CAT,INVERSION_CAT,TRASPASO_CAT,APORTE_HOGAR_CAT]).find(function(x){ return x.id===newCat; });
    if(showToast) showToast(tf("v4_moved_cat",{cat:(cc?cc.icon+" ":"")+catName(newCat)}));
  };
  // Las órdenes de «Pregúntame» (#938) recategorizan por aquí, no con una copia.
  useEffect(function(){ MC_ASIST.setCat=setCat; MC_ASIST.traspaso=recognizeOwnTransfer; return function(){ MC_ASIST.setCat=null; }; });
  // La pareja reconocida al leer no toca ninguna fila: decir que no es solo apuntar el veto, que viaja entre móviles.
  // El dividendo sí tiene las dos filas en Inversión: cada una vuelve a contar donde estaba, y el aviso lo dice.
  const noEsTraspaso=function(ex){
    if(dividendoReinvertido(ex,state)){
      const vuelve=ex.amount<0?"ingreso":"otros";
      setCat(ex,vuelve);
      if(showToast) showToast(tf("f_dividendo_sigue",{cat:catName(vuelve)}));
      return;
    }
    set(function(s){ return Object.assign({},s,traspasoNoEsMio(s,ex,Date.now())); });
    if(showToast) showToast(tf("v4_moved_cat",{cat:catName(ex.category)}));
  };
  /* «¿Es la misma nómina?»: guarda la respuesta y deja deshacerla. Se mira otra vez dentro del updater: si mientras tanto llegó
     la del otro móvil, la pregunta ya no es la que tenía delante y se vuelve a enseñar en vez de contestarla por él. */
  const [undoNomina,setUndoNomina]=useState(null);
  useEffect(function(){
    if(!undoNomina) return undefined;
    const id=setTimeout(function(){ setUndoNomina(null); },6000);
    return function(){ clearTimeout(id); };
  },[undoNomina]);
  const diceNomina=function(q,v,msg){
    const k=nominaPreguntaClave(q), sigue=function(s){ return nominaPreguntas(s,Date.now()).some(function(o){ return nominaPreguntaClave(o)===k; }); };
    if(!sigue(state)) return;
    set(function(s){ return sigue(s)?Object.assign({},s,nominaDice(s,q.e,v,Date.now())):s; });
    setUndoNomina({e:q.e,msg:msg});
  };
  const deshaceNomina=function(e){
    set(function(s){ const r=nominaDeshace(s,e,Date.now()); return r?Object.assign({},s,r):s; });
    setUndoNomina(null);
  };
  /* «Es la cuota de…» desde la ficha (4.22.2, su rechazo: «no la puedo cambiar manualmente?»).
     La fila va a «Deudas» con esa deuda y el comercio se aprende para el mes que viene. */
  /* Tocar la deuda que ya está encendida porque la enlazó el MOTOR la confirma a mano (`debtManual`):
     antes el chip salía marcado y no hacía nada (R3 de la revisión, su queja de «no deja enlazarlo»).
     Así también valen, sin migración, las que él marcó antes de que existiera la marca. */
  const setCuota=function(ex,debtId){
    const confirma=ex.category==="deudas"&&ex.debtId===debtId&&!ex.debtManual;
    // La subida, dentro del updater: leída después, con el móvil cargado aún no se sabe qué fila es (14/12/2026).
    const sube=unaSubida(function(e){ subirCuota(e,set); });
    set(function(s){ const r=marcarCuotaAMano(s, ex.id, debtId); sube(r&&r.e); return r?r.state:s; });
    const d=confirma&&(state.debts||[]).find(function(x){ return x.id===debtId; });
    if(showToast) showToast(confirma?tf("v4_cuota_confirmada",{name:(d&&String(d.name||"").trim())||catName("deudas")}):tf("v4_moved_cat",{cat:DEUDA_CAT.icon+" "+catName("deudas")}));
  };
  /* «Es aportación a la meta X» desde la ficha (decisión suya del 24/10/2026). Toca dinero, así que
     PONERLA se confirma diciendo qué cambia («de 100 € a 350 €»), y si la meta ya tenía algo
     ahorrado avisa de lo único que la app no puede saber: si ese mismo dinero ya lo sumó él a mano
     con «Aportar» o con un reparto. En ese caso contaría dos veces, y la app no adivina cuál de los
     dos apuntes es el bueno. QUITARLA no pregunta: deja todo como estaba. La marca sube a la nube
     (`setExpenseMeta`) y solo deja de protegerse con su acuse (`ackMetaWrite`). */
  const metaEnVuelo=useRef({});
  const subeMeta=function(e){
    if(!cloud.enabled()) return;
    const k=keyOfExpense(e)+"|"+(e.goalId||""), owner=state._historyOwner;
    metaEnVuelo.current[k]=true;
    cloud.setExpenseMeta(e).then(function(n){
      if(n>0) set(function(p){ if(p._historyOwner!==owner) return p; const l=ackMetaWrite(p.expenses, e, e.goalId||null); return l===p.expenses?p:Object.assign({},p,{expenses:l}); });
    }).catch(function(){}).then(function(){ delete metaEnVuelo.current[k]; });
  };
  const setMeta=function(ex,goalId){
    if(sourceActionBusy(ex.id))return;
    const subirMeta=function(){
      const hecho=unaSubida(function(e){
        const g=goalId&&(state.goals||[]).find(function(x){ return x.id===goalId; });
        if(showToast) showToast(goalId?tf("f_meta_ok",{name:(g&&g.name)||""}):t("f_meta_off"));
        subeMeta(e);
      });
      set(function(s){ const r=marcarAportacionMeta(s, ex.id, goalId); hecho(r&&r.e); return r?r.state:s; });
    };
    if(goalId==null){ subirMeta(); return; }
    const g=(state.goals||[]).find(function(x){ return x.id===goalId; });
    if(!g) return;
    const antes=metaAhorrado(g,state);
    const sub=tf("f_meta_confirm_sub",{x:eur(ex.amount),a:eur(antes),b:eur(Math.round((antes+ex.amount)*100)/100)})+((g.saved||0)>0?" "+t("f_meta_confirm_doble"):"");
    askConfirm({title:tf("f_meta_confirm_t",{name:g.name||""}),sub:sub,ok:t("f_meta_confirm_ok")}).then(function(yes){ if(yes) subirMeta(); });
  };
  /* «No es este recibo» (12/10/2026): el sync casa por nombre e importe parecidos y puede
     equivocarse. Sin la marca, la fila vuelve a contar como un gasto cualquiera. */
  const quitarRecibo=function(ex){
    const intended=quitarCargoDeRecibo(withdrawalState.current,ex.id);if(!intended)return;
    // La marca viaja en `source`, y se busca la fila por lo que es: su id aquí puede no ser el de la nube.
    return runSourceAction(ex,function(){return cloud.setExpenseRecibo(intended.e);},function(s){const r=quitarCargoDeRecibo(s,ex.id);return r&&r.state;});
  };
  const setReceipt=function(ex,fixedId){
    if(sourceActionBusy(ex.id))return;
    if(withdrawalPending.current[ex.id]){ showToast(t("f_withdraw_receipt_pending")); return; }
    const ds=String(ex.date||"").slice(0,10),y=Number(ds.slice(0,4)),m=Number(ds.slice(5,7)),now=new Date();
    const today=y===now.getFullYear()&&m===now.getMonth()+1?now.getDate():new Date(y,m,0).getDate();
    const f=(state.fixed||[]).find(function(x){ return x.id===fixedId; });
    const expected={identity:fixedPaymentIdentity(expenseBankOf(ex),ex),model:f&&fixedPaymentModel(f,m),paidYm:f&&f.paidYm,paidDay:f&&f.paidDay};
    const save=function(confirmedWarnings){
      if(withdrawalPending.current[ex.id]){ showToast(t("f_withdraw_receipt_pending")); return; }
      if(fixedId!=null){
        const live=withdrawalState.current,cur=(live.fixed||[]).find(function(f){return f.id===fixedId;}),x=(live.expenses||[]).find(function(x){return x&&x.id===ex.id;});
        const warnings=fixedPaymentManualLinkWarnings(live,x,cur,y,m,today),signature=JSON.stringify(warnings);
        // Un BOOK que llega ANTES de enlazar todavía necesita el segundo toque explícito.
        if(warnings.length&&signature!==confirmedWarnings){
          askConfirm({title:tf("f_receipt_confirm",{name:cur.name}),
            sub:React.createElement("span",{"data-testid":"receipt-manual-link-warning"},warnings.map(function(w){return tf("f_receipt_possible_same",{name:w.name,date:fmtIsoCorto(w.date)});}).join(" · ")),
            ok:t("f_receipt_other_payment")}).then(function(yes){if(yes) save(signature);});return;
        }
      }
      const intended=fixedId!=null&&reponerCargoDeRecibo(withdrawalState.current,ex.id,fixedId,y,m,today,expected);
      // El diálogo es asíncrono: otra sincronización puede sustituir el cargo o editar el recibo.
      const apply=function(s){
        // Solo si de ESTE cargo se dijo «no es este recibo»: confirmar lo deshace y repone la marca.
        const r=fixedId!=null&&reponerCargoDeRecibo(s,ex.id,fixedId,y,m,today,expected);
        if(r)return r.state;
        const l=linkFixedPayment(s,ex.id,fixedId,y,m,today,expected);
        // Enlazado, el cargo es del recibo: lleva su marca y deja de sumar en el presupuesto (02/12/2026).
        return l===s?s:marcarCargosEnlazados(l,y,m,today,ex.id).state;
      };
      if(intended&&intended.e)return runSourceAction(ex,function(){return cloud.setExpenseRecibo(intended.e);},apply);
      const marcada=fixedId!=null&&marcarCargosEnlazados(linkFixedPayment(withdrawalState.current,ex.id,fixedId,y,m,today,expected),y,m,today,ex.id).subir[0];
      set(apply);
      // El enlace es local, como siempre (sin red también vale); la marca viaja aparte, como desde Plan.
      if(marcada&&cloud.enabled()) cloud.setExpenseRecibo(marcada).catch(function(){});
    };
    // El que enlazó él a mano (y ganó la marca al enlazar) se desenlaza como siempre, sin vetar ese cargo.
    const aMano=fixedId==null&&desenlazarCargoAMano(state,ex.id,y,m,today);
    if(aMano){
      set(function(s){ const r=desenlazarCargoAMano(s,ex.id,y,m,today); return r?r.state:s; });
      if(cloud.enabled()) cloud.setExpenseRecibo(aMano.e).catch(function(){});
      return;
    }
    // Deshacer el vínculo de un cargo marcado es decir «no es este recibo»: una sola salida.
    if(fixedId==null && cargoDeRecibo(ex,state)){ quitarRecibo(ex); return; }
    if(fixedId==null){ save(); return; }
    // Un puntual solo llega aquí para deshacer su «no es este recibo»: no tiene vínculo de pago.
    const de=f||(state.oneoffs||[]).find(function(x){ return x.id===fixedId; });
    /* El diálogo de siempre promete que el presupuesto se conserva, y es verdad salvo al deshacer
       un «no es este recibo»: ahí el cargo vuelve a ser el de su recibo y deja de sumar en
       Gastos, que es lo que dice el texto de la marca. Solo se anuncia si la marca va a volver
       de verdad (`admiteMarcaDe`): con el recibo movido a otro banco no vuelve. */
    const repone=!!de&&reciboNoDe(state,fixedId,reciboNoIdentidad(ex),ex.id).length>0&&admiteMarcaDe(ex,de);
    if(!f&&!repone) return;
    const warnings=f?fixedPaymentManualLinkWarnings(state,ex,f,y,m,today):[], soloVeto=!!f&&!!sinVetoAMano(state,ex,f);
    const sub=repone||soloVeto?tf("f_recibo_marca",{name:de.name}):tf("f_receipt_confirm_sub",{merchant:ex.merchant,amount:eur(ex.amount),bank:entOf(expenseBankOf(ex)).label,date:fmtIsoCorto(ds),planned:entOf(accOf(f)).label,expected:eur(fixedBancoIn(f,m,y))});
    askConfirm({title:soloVeto?de.name:tf("f_receipt_confirm",{name:de.name}),
      sub:warnings.length?React.createElement("span",null,sub,React.createElement("span",{style:{display:"block"},"data-testid":"receipt-manual-link-warning"},warnings.map(function(w){ return tf("f_receipt_possible_same",{name:w.name,date:fmtIsoCorto(w.date)}); }).join(" · "))):sub,
      ok:t(warnings.length?"f_receipt_other_payment":soloVeto?"f_recibo_si":"f_receipt_yes")}).then(function(yes){ if(yes) save(JSON.stringify(warnings)); });
  };
  /* El cargo lo dio por pagado el extracto SIN marca ni enlace a mano: la ficha no lo enseñaba y
     solo ofrecía cuotas, así que con dos recibos del mismo nombre no había forma de pasarlo al
     bueno (piscina, 25 € del 7/12, #937). Con las MISMAS piezas que «No es este recibo» de Plan
     (`reciboDesenlazar`): se veta ese cargo para el recibo y, si se eligió otro, se enlaza a él. */
  const cambiaReciboAuto=function(ex,fromId,toId){
    if(sourceActionBusy(ex.id))return;
    if(withdrawalPending.current[ex.id]){ showToast(t("f_withdraw_receipt_pending")); return; }
    const ds=String(ex.date||"").slice(0,10),y=Number(ds.slice(0,4)),m=Number(ds.slice(5,7)),now=new Date();
    const today=y===now.getFullYear()&&m===now.getMonth()+1?now.getDate():new Date(y,m,0).getDate();
    const cambia=function(s){
      const from=(s.fixed||[]).find(function(f){ return f.id===fromId; }),x=(s.expenses||[]).find(function(e){ return e&&e.id===ex.id; });
      // El mes que paga, que no siempre es el del cargo: el agua del 30/11 paga diciembre.
      const solo=x&&reciboSinMarca(x,s), u=from&&x&&(solo&&solo.f.id===fromId?reciboDesenlazar(s,from,x,solo.y,solo.m,solo.today):reciboDesenlazar(s,from,x,y,m,today));
      if(!u) return null;
      if(toId==null) return {state:u.state,subir:u.e?[u.e]:[]};
      const l=linkFixedPayment(u.state,ex.id,toId,y,m,today);
      // Si el otro no admite este cargo, no se deja a medias: ni veto ni enlace.
      if(l===u.state) return null;
      const mk=marcarCargosEnlazados(l,y,m,today,ex.id);
      return {state:mk.state,subir:(u.e?[u.e]:[]).concat(mk.subir.slice(0,1))};
    };
    const prueba=cambia(withdrawalState.current);
    if(!prueba){ showToast(t("pr6_link_fail")); return; }
    set(function(s){ const r=cambia(s); return r?r.state:s; });
    if(cloud.enabled()) prueba.subir.forEach(function(e){ cloud.setExpenseRecibo(e).catch(function(){}); });
  };
  // Marca/desmarca un gasto como "no tarjeta" (bizum/transferencia) para que no cuente el round-up TR.
  // La decisión queda en `expenseEditPending` hasta el acuse: sin red o con el dueño de los datos
  // sin saber, la escritura no llega (null), y antes la primera bajada la revertía en silencio
  // con la fila vieja de la nube (p2d, 04/12/2026). Se guarda como booleano para que «quitar»
  // también sobreviva al reinicio (un undefined no se serializa).
  const setCardFlag=function(ex,noCard){
    const v=!!noCard;
    set(function(s){ return Object.assign({},s,{expenses:s.expenses.map(function(e){ return e.id===ex.id?Object.assign({},e,{noCard:v?true:undefined,expenseEditPending:Object.assign({},e.expenseEditPending,{noCard:v})}):e; })}); });
    if(!cloud.enabled()) return;
    const suelta=function(){
      set(function(s){ let hit=false; const exp=s.expenses.map(function(e){
        if(e.id!==ex.id||!e.expenseEditPending||e.expenseEditPending.noCard!==v) return e;
        hit=true; const rest=Object.assign({},e.expenseEditPending); delete rest.noCard;
        const out=Object.assign({},e); if(Object.keys(rest).length) out.expenseEditPending=rest; else delete out.expenseEditPending; return out;
      }); return hit?Object.assign({},s,{expenses:exp}):s; });
    };
    // Tres reintentos espaciados cubren lo que tarda en saberse el dueño o en volver la red; si
    // no hay acuse, la marca sigue pendiente y la bajada no la pisa.
    const sube=function(n){
      cloud.setExpenseNoCard(ex,v).then(function(r){ return !!(r&&r.acknowledged); },function(){ return false; }).then(function(ok){
        if(ok) suelta(); else if(n<3) setTimeout(function(){ sube(n+1); },[5000,15000,45000][n]);
      });
    };
    sube(0);
  };
  // Cambia el BANCO de un gasto manual (petición 2026-07-18). Solo manuales: los de OB/TR ya
  // vienen con su banco real y cambiárselo sería mentirse.
  const setBank=function(ex,b){
    if(ex && ex.source && ex.source!=="manual") return;
    return cambiaBanco(ex,b||"");
  };
  /* Sigue esperando el acuse para aplicarlo («Sin confirmar» y Actualizar, como el resto de
     escrituras con acuse), pero sin red la intención ya no se tira: queda en `bancoPend` de la fila
     y se reintenta al volver la conexión o al reabrir, como la meta (14/12/2026). Solo se apunta si
     la fila no ha cambiado mientras tanto: otra intención por medio manda sobre esta. */
  const cambiaBanco=function(ex,b){
    if(sourceActionBusy(ex.id)) return Promise.resolve(false);
    const antes=expenseSourceActionSnapshot(withdrawalState.current,ex.id);
    return runSourceAction(ex,function(){return cloud.setExpenseBank(ex,b);},function(s){ return Object.assign({},s,{expenses:s.expenses.map(function(e){
      if(e.id!==ex.id) return e;
      const y=Object.assign({},e,{ent:b||undefined}); delete y.bancoPend; return y;
    })}); }).then(function(ok){
      if(ok||!antes||!cloud.enabled()||mcSandbox()) return ok;
      set(function(s){
        if(expenseSourceActionSnapshot(s,ex.id)!==antes) return s;
        return Object.assign({},s,{expenses:s.expenses.map(function(e){ return e.id===ex.id?Object.assign({},e,{bancoPend:{ent:b}}):e; })});
      });
      return ok;
    });
  };
  // Guarda el CONCEPTO escrito a mano (2026-07-24). `noteEdited` blinda el texto: el siguiente
  // sync del banco rellena conceptos vacíos, pero nunca pisa lo que ha escrito el usuario.
  // Vacío = se borra la nota, y también queda marcado (si no, el banco la volvería a poner).
  const noteSequence=useRef(0);
  const saveNote=function(ex, note){
    const raw=String(note||"").trim().slice(0,160);
    if(raw===String(ex.note||"").trim()&&!ex.notePending) return;
    const pending=cloud.enabled()&&!mcSandbox()&&!mcSandboxTransition();
    const at=noteSequence.current=Math.max(Date.now(),noteSequence.current+1,(ex.noteEditAt||0)+1);
    set(function(s){ return Object.assign({},s,{expenses:s.expenses.map(function(e){
      return e.id===ex.id ? Object.assign({},e,{note:raw||undefined, noteEdited:true,noteEditAt:at,notePending:pending}) : e;
    })}); });
    if(pending) cloud.setExpenseNote(ex,raw).then(function(ack){
      if(!ack)throw new Error("note unconfirmed");
      set(function(s){return Object.assign({},s,{expenses:s.expenses.map(function(e){
        return e.id===ex.id&&e.noteEditAt===at?Object.assign({},e,{notePending:false}):e;
      })});});
    }).catch(function(){showToast(t("g_note_unconfirmed"));});
  };
  // EDITAR un gasto (comercio / importe / gasto↔ingreso): para corregir lo que la ingesta parsea
  // mal (financiación Cofidis que notifica el TOTAL pero TR solo cobra la cuota, bizums antiguos
  // que entraron como gasto…). En la nube la clave es fecha|importe|comercio → se hace tombstone
  // de la fila vieja (deleted + deleteExpense) y se inserta la corregida, o el pull la resucitaría.
  const [editExp,setEditExp]=useState(null);   // {id, merchant, amount, income} — usado por el sheet de detalle
  const editCola=useRef({pend:[], fin:Promise.resolve()});   // escrituras de `saveEdit` en la nube
  const renameState=useRef(state);renameState.current=state;
  const renameSequence=useRef(0);
  const renameTimer=useRef(0), retryRef=useRef(null);
  /* Cada fallo espera antes del siguiente intento (2 s, 8 s y luego cada 30 s). Sin espera, el
     cambio de estado de un fallo relanzaba el envío en el acto y los tres intentos se gastaban
     en ~9 ms (beta 4.26.153). Lo que falló por red se adelanta al volver la conexión o la app. */
  const renameEspera=function(job,red){
    job.tries=(job.tries||0)+1;job.red=!!red;
    const ms=RENAME_BACKOFF_MS[Math.min(job.tries,RENAME_BACKOFF_MS.length)-1];
    job.waitUntil=Date.now()+ms;
    clearTimeout(renameTimer.current);
    renameTimer.current=setTimeout(function(){ if(retryRef.current) retryRef.current(); },ms+20);
  };
  /* Un renombre sin ACK a los RENAME_AVISO_MS se marca `slow` y solo entonces sale el aviso
     (ver `renameAvisoVisible`). Se mira antes de escribir: `set()` sella el estado aunque el
     updater no cambie nada, y eso reescribiría el histórico por una marca que ya está. */
  const renameAvisoTimers=useRef({}), renameAckVisto=useRef({});
  /* Sin dueño todavía (`!owner`) la cartera es de quien entra: la primera lectura de la nube la sella con
     Gastos ya montado y sus gastos no cambian, así que nadie volvía a programar nada. El ⏳ no salía, y un
     ACK en vuelo se tiraba (CI de la 4.26.302, 13/12/2026). La fila se sigue casando por id, día, importe y hora. */
  const programaAvisoLento=function(e,pending,owner){
    const k=e.id+"|"+pending.at;
    if(pending.slow||renameAvisoTimers.current[k])return;
    renameAvisoTimers.current[k]=setTimeout(function(){
      delete renameAvisoTimers.current[k];
      const fresh=renameState.current;
      const sigue=(!owner||fresh._historyOwner===owner)&&(fresh.expenses||[]).some(function(x){return x.id===e.id&&x.date===e.date&&x.amount===e.amount&&x.renamePending&&x.renamePending.at===pending.at&&!x.renamePending.slow;});
      if(sigue)set(function(s){return !owner||s._historyOwner===owner?expenseRenameSlow(s,e,pending):s;});
    },typeof navigator!=="undefined"&&navigator.onLine===false?0:Math.max(0,RENAME_AVISO_MS-(Date.now()-pending.at))); // sin red: ya se sabe
  };
  const retryRenames=function(volvioRed){
    if(!cloud.enabled()||mcSandbox()||mcSandboxTransition())return;
    const s=renameState.current, owner=s._historyOwner,deleted=expenseDeletedSet(s);
    (s.expenses||[]).forEach(function(e){
      const pending=e.renamePending;
      if(pending&&!pending.quarantined&&!expenseIsTombstoned(e,deleted))programaAvisoLento(e,pending,owner);
      if(!pending||pending.quarantined||expenseIsTombstoned(e,deleted)||editCola.current.pend.some(function(p){return p.rename&&p.id===e.id&&p.rename.at===pending.at;}))return;
      const job={id:e.id,rename:pending,current:function(){
        const fresh=renameState.current;if(owner&&fresh._historyOwner!==owner)return null;
        const x=(fresh.expenses||[]).find(function(x){return x.id===e.id&&x.date===e.date&&x.amount===e.amount&&x.renamePending&&!x.renamePending.quarantined&&x.renamePending.at===pending.at&&!expenseIsTombstoned(x,expenseDeletedSet(fresh));});
        /* El ACK anterior aún no ha llegado al estado (React lo pinta después), pero la nube ya
           tiene ese nombre: sin esto la intención siguiente salía con el nombre viejo, la nube
           respondía «rename identity changed» y contaba un rechazo falso → aviso con conexión. */
        const ya=x&&renameAckVisto.current[x.id];
        if(ya&&x.merchant===ya.merchant)delete renameAckVisto.current[x.id];
        return ya&&x.merchant===ya.from?Object.assign({},x,{merchant:ya.merchant}):x;
      },ack:function(orig,ack){renameAckVisto.current[orig.id]={from:orig.merchant,merchant:ack.comercio};set(function(fresh){return !owner||fresh._historyOwner===owner?expenseRenameAck(fresh,orig,pending,ack):fresh;});},fail:function(orig,failures,quarantined,red){
        const fresh=renameState.current,active=(!owner||fresh._historyOwner===owner)&&(fresh.expenses||[]).some(function(x){return x.id===orig.id&&x.date===orig.date&&x.amount===orig.amount&&x.renamePending&&x.renamePending.at===pending.at&&!x.renamePending.quarantined;});
        if(!active)return;
        if(!quarantined)renameEspera(job,red);
        // Sin red no cuenta como fallo; solo adelanta el aviso, que entonces dice la verdad.
        if(red){
          const yaLento=(fresh.expenses||[]).some(function(x){return x.id===orig.id&&x.renamePending&&x.renamePending.at===pending.at&&x.renamePending.slow;});
          if(!yaLento)set(function(s){return !owner||s._historyOwner===owner?expenseRenameSlow(s,orig,pending):s;});
          return;
        }
        set(function(s){return !owner||s._historyOwner===owner?expenseRenameFailure(s,orig,pending,failures):s;});
        if(quarantined)showToast(t("g_rename_paused"));
      }};
      editCola.current.pend.push(job);
    });
    if(volvioRed)editCola.current.pend.forEach(function(p){ if(p.rename&&p.red)p.waitUntil=0; });
    if(editCola.current.pend.length)subeEdicionesDeGasto(editCola.current);
  };
  retryRef.current=retryRenames;
  /* La marca de meta que no llegó a la nube (sin red, o con la fila aún sin subir) se reintenta al
     abrir, al volver la red y al volver a primer plano, como los renombres. Sin esto `metaPend`
     protegía la fila para siempre: este móvil no la contaba como gasto y el otro y el widget sí, y
     una retirada hecha en el otro móvil no llegaba nunca (revisión del 25/10/2026). Solo escribe en
     la tabla `expenses`: no despierta ningún sync de bancos (AGENTS §7). */
  // Lo mismo con la cuota y el banco puestos a mano y con los borrados: sin red se perdían (14/12/2026).
  const reintentaPendientes=function(){
    if(!cloud.enabled()||mcSandbox()||mcSandboxTransition())return;
    const s=renameState.current, deleted=expenseDeletedSet(s);
    (s.expenses||[]).forEach(function(e){
      if(e&&e.metaPend&&!expenseIsTombstoned(e,deleted)&&!metaEnVuelo.current[keyOfExpense(e)+"|"+(e.goalId||"")]) subeMeta(e);
      if(cuotaSinSubir(e)&&!cuotaEnVuelo[e.id]&&!expenseIsTombstoned(e,deleted)) subirCuota(e,set);
      if(e&&e.bancoPend&&!expenseIsTombstoned(e,deleted)) cambiaBanco(e,e.bancoPend.ent||"");
    });
    borradosPorSubir(s).forEach(function(b){ subirBorrado(b,set); });
  };
  useEffect(function(){ reintentaPendientes(); },[]);
  // Lo que se editó sin conexión se sube al volver: ver `subeEdicionesDeGasto`.
  useEffect(function(){
    const alVolver=function(){retryRenames(true);reintentaPendientes();};
    const alVerse=function(){ if(document.visibilityState==="visible"){retryRenames(true);reintentaPendientes();} };
    retryRenames();
    window.addEventListener("online",alVolver);
    document.addEventListener("visibilitychange",alVerse);
    return function(){ window.removeEventListener("online",alVolver); document.removeEventListener("visibilitychange",alVerse); };
  },[state.expenses]);
  useEffect(function(){ return function(){ clearTimeout(renameTimer.current);
    Object.keys(renameAvisoTimers.current).forEach(function(k){ clearTimeout(renameAvisoTimers.current[k]); }); }; },[]);
  const [detailId,setDetailId]=useState(null);     // id del gasto abierto en sheet (SPEC §14)
  // PUNTO 5: al tocar la noti de un gasto, App pasa focusExp ({amount,merchant}) → abrimos la ficha
  // del gasto que casa (mismo importe y comercio parecido, el más reciente; si no, el último gasto).
  useEffect(function(){
    if(!focusExp) return;
    // Desde Inicio llega el id exacto (19/11/2026): dos cafés de 1,50 € no se pueden confundir.
    const porId=focusExp.id!=null&&(state.expenses||[]).find(function(e){ return e.id===focusExp.id; });
    const cands=porId?[porId]:(state.expenses||[]).filter(function(e){
      if(Math.abs(Math.abs(e.amount)-focusExp.amount)>0.005) return false;
      if(focusExp.merchant){ const m=(e.merchant||"").toLowerCase(), fm=focusExp.merchant.toLowerCase(); if(m.indexOf(fm.slice(0,Math.min(6,fm.length)))<0 && fm.indexOf(m)<0) return false; }
      return true;
    }).sort(function(a,b){ return dateMs(b.date)-dateMs(a.date); });
    if(porId){
      // La ficha sube cuando Gastos ya ha llegado (ver `mcTrasLlegar`), no a mitad del carrusel.
      // Sin cancelarla al limpiar: `clearFocus` vacía `focusExp` en este mismo paso y la anularía.
      mcTrasLlegar(function(){ return document.querySelector(".gx-root"); },function(){
        setDetailId(porId.id); setEditExp({id:porId.id, merchant:comercioVisto(porId,state.merchantAlias), amount:montoEditable(porId.amount), income:porId.amount<0, date:String(porId.date||"").slice(0,10)});
      });
      if(clearFocus) clearFocus();
      return;
    }
    if(cands[0]){
      setDetailId(cands[0].id); setEditExp({id:cands[0].id, merchant:comercioVisto(cands[0],state.merchantAlias), amount:montoEditable(cands[0].amount), income:cands[0].amount<0, date:String(cands[0].date||"").slice(0,10)});
      if(clearFocus) clearFocus();
      return;
    }
    // Sin match todavía: lo normal es que el gasto de la noti AÚN esté bajando de la nube
    // (App ya lanzó syncCloudExpenses) → esperamos a que lleguen gastos nuevos (dep state.expenses
    // re-ejecuta) en vez de abrir "el último" a ciegas (abría la ficha EQUIVOCADA — feedback
    // pareja 2026-07-10, punto 8). Si en 12s no aparece, abrimos el más reciente como antes.
    const tm=setTimeout(function(){
      const e=(state.expenses||[]).slice().sort(function(a,b){ return dateMs(b.date)-dateMs(a.date); })[0];
      if(e){ setDetailId(e.id); setEditExp({id:e.id, merchant:comercioVisto(e,state.merchantAlias), amount:montoEditable(e.amount), income:e.amount<0, date:String(e.date||"").slice(0,10)}); }
      if(clearFocus) clearFocus();
    }, 12000);
    return function(){ clearTimeout(tm); };
  },[focusExp, state.expenses]);
  const saveEdit=function(orig, extra){
    const ed=Object.assign({}, editExp, extra||{});
    const locked=!!(orig.source && orig.source!=="manual");
    const amt=locked?Math.abs(orig.amount):(parseFloat(String(ed.amount).replace(',','.'))||0);
    if(amt<=0){ showToast(t("g_invalid")); return; }
    const signed=locked?orig.amount:(ed.income? -amt : amt);
    let merch=(ed.merchant||"").trim()||orig.merchant;
    /* Comercio que llega como código (#754-6): el nombre que le pone es un alias por código
       (`comercioAliasPon`, 00-core) y la fila sigue con su código, que es su clave. */
    const codigo=comercioCodigo(orig);
    let aliasMap=state.merchantAlias||{};
    let aliasCambio=false;
    if(codigo){
      if(merch!==comercioVisto(orig,aliasMap)){
        aliasMap=comercioAliasPon(aliasMap,codigo,merch);
        aliasCambio=true;
        const nuevo=aliasMap;
        set(function(s){ return Object.assign({},s,{merchantAlias:comercioAliasPon(s.merchantAlias,codigo,nuevo[codigo]||"")}); });
      }
      merch=orig.merchant;
    }
    /* NO se pone `editExp` a null: eso CONGELABA LA PANTALLA (bug suyo 2026-08-17, «al modificarlo
       y guardarlo se bloquea, solo si tiras para atrás puedes seguir»). El sheet decide si pintarse
       con `!exp || !editExp`, pero sus candados (`useSheetSwipe`, que pone `overflow:hidden` y se
       come TODOS los `touchmove` de fuera del sheet) van con `!!exp` a secas. Al vaciar `editExp`
       el sheet dejaba de pintarse, `sheetRef` pasaba a null —así que ningún toque contaba como
       «dentro»— y el candado se quedaba puesto sobre una pantalla vacía. Atrás lo liberaba porque
       ahí sí se cierra de verdad.
       Viene de la v3.108.0, no de esta tanda; saltaba con cualquier blur del importe o del nombre.
       Además, el comentario de `closeSave` dice que al perder el foco se GUARDA pero NO se cierra:
       vaciar el estado de edición era justo lo contrario. Ahora se deja sincronizado con lo
       guardado, que es lo que ese comentario prometía. */
    const sincroniza=function(e){
      setEditExp({ id:e.id, merchant:comercioVisto(e,aliasMap), amount:montoEditable(e.amount),
        income:e.amount<0, note:e.note||"", date:String(e.date||"").slice(0,10) });
    };
    const origDay=String(orig.date||"").slice(0,10);
    const newDay=String(ed.date||origDay).slice(0,10);
    if(signed===orig.amount && merch===(orig.merchant||"") && newDay===origDay&&!orig.renamePending){ sincroniza(orig); if(aliasCambio) showToast(t("g_edited")); return; }   // sin cambios
    // Renombrar cualquier negativo conserva su categoría: el signo no decide que sea ingreso.
    const cat = ed.income ? (orig.amount<0 ? orig.category : "ingreso") : (orig.category==="ingreso" ? autoCategory(merch) : orig.category);
    const splitByEdit=(signed!==orig.amount||newDay!==origDay)&&!!gemeloAutomaticoDe(state,orig);
    if(splitByEdit) separarGemelo(orig);
    let upd=Object.assign({},orig,{merchant:merch, amount:signed, category:cat});
    if(newDay!==origDay) upd.date=newDay;
    if(signed!==orig.amount||newDay!==origDay) upd=ranuraLibre(state.expenses,orig,upd);
    /* Al renombrar un movimiento del banco, guardar CÓMO LO LLAMABA ÉL (2026-08-17). El dedup de
       Open Banking casa por día|importe|comercio, así que sin esto el siguiente sync no reconoce
       la fila renombrada y vuelve a meter el gasto — el caso de «Movimiento» de Trade Republic,
       que es justo el que él quiere poder renombrar. Las filas nuevas ya nacen con `obName`; esto
       cubre las que YA tiene en el móvil, que se sellan la primera vez que las toca. */
    const esDeBanco=orig.source==="ob"||orig.source==="ob-hist";
    if(esDeBanco && upd.obName==null && merch!==(orig.merchant||"")) upd.obName=orig.merchant||"";
    if(ed.income) upd.noCard=true;   // un ingreso nunca alimenta el round-up
    /* Si toca el importe en euros a mano, el rastro «eran 1.520 ₺» deja de corresponderse: se
       borra en vez de arrastrarlo. Un dato viejo al lado de uno nuevo no es media verdad, es una
       mentira — y en el detalle se leerían juntos como si fueran el mismo pago. */
    if(signed!==orig.amount){ delete upd.origAmount; delete upd.origCur; }
    if(signed===orig.amount&&newDay===origDay&&cloud.enabled()&&!mcSandbox()&&!mcSandboxTransition()){
      if(orig.renamePending&&orig.renamePending.merchant===merch){
        if(!orig.renamePending.quarantined){retryRenames();return;}
        if(!ed.retryRename)return; // cerrar la ficha no equivale a pedir otro envío
      }
      const at=renameSequence.current=Math.max(Date.now(),renameSequence.current+1,(orig.renamePending&&orig.renamePending.at||0)+1);
      set(function(s){return expenseRenameDraft(s,orig,merch,at);});
      return;
    }
    // El alias de nombre distingue esta versión de un borrado; una clave global
    // ocultaba otra cuenta y una lápida de cuenta ocultaba también la propia por obName.
    const soloNombreBanco=esDeBanco&&upd.obName!=null&&merch!==(orig.merchant||"")&&signed===orig.amount&&newDay===origDay;
    // La ficha también decide ingreso/no tarjeta: el eco del nombre no confirma esos campos.
    // El pendiente nace de esta decisión real y sobrevive a otra edición y al reinicio.
    if(soloNombreBanco){
      const pending=Object.assign({},orig.expenseEditPending);
      ["category","noCard"].forEach(function(k){if(upd[k]!==orig[k])pending[k]=upd[k];});
      if(Object.keys(pending).length)upd.expenseEditPending=pending;
    }
    set(function(s){ return subRekey(rekeyFixedPaymentExpense(Object.assign({},s,{
      expenses:s.expenses.map(function(x){ return x.id===orig.id?upd:x; })
    },soloNombreBanco?lapidasAlRenombrar(s,orig,upd):lapidasAlEditar(s,expenseDeletionKey(orig),expenseDeletionKey(upd)),
    dichoAlEditar(s,orig,upd)),orig,upd),orig,upd); });
    // Borrado y alta en la nube, en orden y detrás de la edición anterior (`subeEdicionesDeGasto`).
    if(cloud.enabled()){ editCola.current.pend.push({orig:orig, upd:upd, owner:state._historyOwner}); subeEdicionesDeGasto(editCola.current); }
    sincroniza(upd); showToast(t(splitByEdit?"g_auto_edit_separated":"g_edited"));
  };

  const todayKey=new Date().toDateString();
  // Las ventanas de mes son de Madrid: el memo también debe caducar al cambiar el día ALLÍ, que
  // en un dispositivo de otra zona no coincide con `todayKey`.
  const mad=madridYmdParts(Date.now()), madridDay=mad.ym+"-"+mad.d;
  const cycle=useMemo(()=>cycleEnabled?budgetPaydayOf(stateDef,null,expensesDef)
    :lastPaydayOf(expensesDef,null,expenseDeletedSet(lapidasDef),noEsTraspasoDerivado(stateDef)),
    [lapidasDef,state.flows,cycleEnabled,todayKey]);
  // Bancos presentes en el período (o configurados como gasto) → chips de filtro.
  // "_manual" = apuntados a mano / sin banco conocido (no mezclar con OB).
  // Chips de banco: baratos y SIEMPRE visibles (no dependen de heavyOk → sin flash).
  // `todayKey` invalida ciclo, filtros y cabecera cuando la app queda abierta al cruzar el día;
  // así el 26 o el día 1 no conserva cifras del período anterior en un memo.
  /* CICLOS PASADOS (25/10/2026). Cada uno se busca con la MISMA regla que el en curso (el cobro
     que lo abre, `budgetPaydayOf` o `lastPaydayOf`), preguntando por el último cobro antes de que
     empezara el siguiente; acaba el día antes de que empiece el siguiente. Si no aparece el cobro
     de antes, la fila se para ahí: un ciclo sin su cobro sería inventado. Solo se calcula en Mi
     ciclo. Lista de más viejo a más nuevo, como la de meses. */
  const ciclos=useMemo(function(){
    if(preset!=="cycle" || !cycle) return null;
    const delSet=expenseDeletedSet(lapidasDef);
    const busca=function(ms){ return cycleEnabled?budgetPaydayOf(stateDef,ms,expensesDef):lastPaydayOf(expensesDef,ms,delSet,noEsTraspasoDerivado(stateDef)); };
    const out=[{start:cycle.start, inc:cycle.inc, from:cycle.start.getTime(), to:null}];
    for(let i=0;i<GX_CICLOS_MAX;i++){
      const sig=out[out.length-1], prev=busca(sig.from-1);
      if(!prev || !(prev.start.getTime()<sig.from)) break;
      out.push({start:prev.start, inc:prev.inc, from:prev.start.getTime(), to:sig.from-1});
    }
    return out.reverse();
  },[preset,cycle,lapidasDef,state.flows,cycleEnabled]);
  // El ciclo pasado elegido (null = el en curso, también si el elegido ya no existe).
  const cicloPas=ciclos&&cicloSel!=null?ciclos.find(function(c){ return c.to!=null&&c.from===cicloSel; })||null:null;
  const cicloPasRef=useRef(cicloPas); cicloPasRef.current=cicloPas;
  /* El RANGO del ciclo que se ve, para la línea bajo la cifra (decisión del dueño, 25/10/2026:
     «mes + fechas»: la pastilla dice el mes y debajo «24 sep – 23 oct»). Uno pasado acaba el día
     antes del cobro siguiente; el en curso, el día antes del mismo día del mes que viene (el cobro
     que lo cierra aún no ha llegado; si ese mes es más corto, su último día). */
  const cicloRango=useMemo(function(){
    if(preset!=="cycle" || !cycle) return null;
    if(cicloPas) return {ini:cicloPas.from, fin:cicloPas.to};
    const s=cycle.start;
    const fin=Math.min(new Date(s.getFullYear(),s.getMonth()+1,s.getDate()-1).getTime(), new Date(s.getFullYear(),s.getMonth()+2,0).getTime());
    return {ini:s.getTime(), fin:fin};
  },[preset,cycle,cicloPas]);
  const cicloTxt=function(fin){ return tf("gv5_ciclo_rango",{d1:gxDiaCorto(cicloRango.ini), d2:gxDiaCorto(fin)}); };
  const bounds=useMemo(function(){
    if(cicloPas) return {from:cicloPas.from, to:cicloPas.to};
    return presetBoundsMs(preset,range,cycle&&cycle.start);
  },[preset,range,cycle,cicloPas,todayKey,madridDay]);
  /* En «months» la lista no tiene ventana (es el histórico entero, mes a mes), pero la cifra de
     arriba y el desglose son los del MES EN CURSO: desde el día 1 de Madrid hasta el día 1 del mes
     siguiente, igual que Inicio y el widget: un apunte fechado el mes que viene sale en SU mes
     de la lista y no puede sumar también arriba. Los días futuros del mismo mes sí cuentan. */
  const selectedPeriod=useMemo(function(){
    if(preset==="months"){
      const ini=inicioDeMesMs(Date.now());
      return {startMs:ini, todayEndMs:inicioDeMesMs(ini+35*864e5), cycle:null};
    }
    // Un ciclo pasado lleva SU cobro: es el que no suma como ingreso dentro de él (`budgetRowSigned`).
    return gastosPeriodOf(preset,bounds,cicloPas||cycle);
  },[preset,bounds,cycle,cicloPas,todayKey,madridDay]);
  const diarioEnts=useMemo(function(){ return expenseBankEnts(state); },[state.accounts, state.settings]);
  const diarioPrev=useRef(diarioEnts.slice());
  const diarioKey=diarioEnts.slice().sort().join("|");
  useEffect(function(){
    const prev=diarioPrev.current;
    setBankSel(function(cur){ return sameEntList(cur,prev)?diarioEnts.slice():cur; });
    diarioPrev.current=diarioEnts.slice();
  },[diarioKey]);
  const bankOpts=useMemo(function(){
    const seen={}; const order=[];
    const add=function(k){ if(!k||seen[k]) return; seen[k]=1; order.push(k); };
    expenseBankEnts(state).forEach(add);
    (state.accounts||[]).forEach(function(a){ if(a&&a.ent) add(a.ent); });
    let hasManual=false;
    (expensesDef||[]).forEach(function(e){
      if(!inBounds(dateMs(e.date),bounds)) return;
      const b=expenseBankOf(e); if(b) add(b); else hasManual=true;
    });
    if(hasManual) order.push("_manual");
    return order;
  },[expensesDef,state.accounts,state.settings,bounds]);
  // UNA sola pasada en vez de cuatro `.filter()` encadenados: cada eslabón construía un array
  // intermedio del tamaño del histórico y volvía a recorrerlo entero (2026-07-24).
  const filtered=useMemo(()=>{
    const needle=q.trim().toLowerCase();
    const catSet=sel.length? new Set(sel) : null;         // indexOf en cada gasto era O(n·m)
    const bankSet=bankSel.length? new Set(bankSel) : null;
    const bkSet=bucketSel.length? new Set(bucketSel) : null;
    // Filtro de categoría: la categoría como se pinta (`catOf`, igual que su fila en Categorías) y,
    // en «meses», solo su mes de Madrid.
    const fil=catFil, filVentana=fil&&preset==="months"?gastosMesVentana(fil.ym||mad.ym):null;
    const out=[];
    const src=expensesDef||[];
    for(let i=0;i<src.length;i++){
      const e=src[i];
      // La lápida puede venir de otro dispositivo sin retirar aún esta fila local.
      if(e.autoGemelo||expenseIsTombstoned(e,expenseDeletedSet(lapidasDef))) continue;
      const ms=dateMs(e.date);
      if(!inBounds(ms,bounds)) continue;
      if(fil){
        if(filVentana && (ms<filVentana.startMs || ms>=filVentana.todayEndMs)) continue;
        if(catOf(e.category||"otros").id!==fil.id) continue;
        if(fil.sub!==undefined && (subOf(e,stateDef)||"")!==fil.sub) continue;
        // Los cargos de las filas grises (recibos, cuotas, metas, inversiones) no se enseñan con
        // filtro (SPEC §4.4): no suman a la categoría. Siguen en Movimientos sin filtro (los recibos, sueltos).
        if(grisDeGasto(e, expenseBucket(e, stateDef), stateDef)) continue;
      }
      // `debt:<id>` en la misma lista que las categorías: el chip de cada deuda (4.21.0).
      if(catSet && !catSet.has(e.category) && !(e.debtId && catSet.has("debt:"+e.debtId))) continue;
      if(bankSet && !bankSet.has(gastosBancoFiltro(e))) continue;
      if(bkSet && !bkSet.has(expenseBucket(e, stateDef))) continue;
      if(needle){
        // El concepto también se busca: si tu padre busca «alquiler» tiene que salir el bizum
        // cuyo mensaje lo dice, aunque el título sea solo el nombre de la persona (2026-07-24).
        const hay=(e.merchant||"").toLowerCase().indexOf(needle)!==-1
          || comercioVisto(e,stateDef.merchantAlias).toLowerCase().indexOf(needle)!==-1
          || String(e.note||"").toLowerCase().indexOf(needle)!==-1
          || catName(e.category).toLowerCase().indexOf(needle)!==-1;
        if(!hay) continue;
      }
      out.push(e);
    }
    return sortExpensesForDisplay(out,stateDef);
    // `state.settings`/`state.accounts` van en las dependencias porque `expenseBucket` los lee
    // (qué bancos son de gasto diario): cambiar eso tiene que re-filtrar la lista.
  },[lapidasDef,bounds,sel,bankSel,bucketSel,q,catFil,preset,madridDay,state.settings,state.accounts,state.merchantAlias,state.subcats].concat(stateDeps(state,RECIBO_STATE)));

  /* El asa reclamaba el dedo para ordenar y se fue: le robaba ancho al comercio en cada fila
     (DIS-14). Ahora se REORDENA CON PULSACIÓN LARGA sobre la fila entera (petición del dueño,
     15/11/2026: «que se pudiera mantener y se elevara y flotara mientras lo muevo e hiciera una
     animación guapísima al reordenar»). La maquinaria vive en `gxReorden`, fuera del componente y
     sin estado de React: aquí solo se le dice qué guardar. `moveExpenseWithinDay` vuelve a
     comprobar el día antes de guardar.
     (Este comentario empieza por «El asa reclama» a propósito: es el ancla con la que
     scripts/beta-sources.json recorta el bloque de `filtered`, y ese registro no se reescribe.) */
  const reordenaRef=useRef(null);
  reordenaRef.current=function(desde,hasta){
    set(function(s){ return moveExpenseWithinDay(s,desde,hasta); });
  };
  const reordenLimpia=useRef(null);
  const reordenRefCb=useCallback(function(node){
    if(reordenLimpia.current){ reordenLimpia.current(); reordenLimpia.current=null; }
    if(node) reordenLimpia.current=gxReorden(node,{
      alSoltar:function(desde,hasta){ reordenaRef.current(desde,hasta); },
      // Una pulsación larga que se suelta sin moverse no es un toque: que no abra la ficha.
      calla:function(){ suppressOpenRef.current=Date.now()+450; }
    });
  },[]);

  // Las fechas elegidas mueven cabecera y categorías junto a la lista (reporte 2/10).
  // Buscar o filtrar bancos/categorías sigue explorando movimientos sin redefinir el límite.
  // `accounts` + `settings` van en deps: monthBudgetStats → expenseCountsBudget → expenseBankEnts
  // lee rol diario y expenseBanks. Sin ellos, quitar un banco de gasto diario dejaba la cabecera
  // alta hasta que un sync cambiaba `expenses` (B09-A / feedback familia 2026-09-06).
  // Un ciclo pasado es como un mes cerrado: sin límite (no hay foto del límite de entonces).
  const budgetApplies=preset==="months"||preset==="cycle"&&!cicloPas;
  /* `state.debts` va en deps: «Restar del presupuesto» (`restarPres`) baja el límite de aquí. Sin él, encender el
     interruptor en Plan dejaba Gastos (montada en la sombra) con el límite entero: «259 € por debajo» donde el
     Plan decía 84,79 (24/11/2026). */
  const monthSummary=useMemo(function(){
    const bs=monthBudgetStats(stateDef,null,null,null,selectedPeriod);
    /* La cifra grande sigue su modo (Balance o Gastos), pero el margen contra el límite es el de
       Inicio (`dashboardBudgetStats`, modo "mes") y el del widget (`against` de ingest): en el mes
       natural, gasto menos ingresos sin la nómina; en Mi ciclo, el neto. Cada pantalla con su
       propia regla dio tres cifras distintas del mismo mes (capturas del dueño, 26/10/2026). */
    const lim=limiteDeStats(bs,state);
    if(bs.budget!=null) bs.remaining=lim.remaining;
    // No existe una foto histórica del límite ni un presupuesto acumulado para varios meses.
    // Enseñar el límite actual como margen del pasado inventaría dinero disponible.
    if(!budgetApplies){ bs.budget=null; bs.remaining=null; }
    const periodLabel=preset==="custom"
      ? (range.from?fmtIsoCorto(range.from):t("g_all"))+" → "+(range.to?fmtIsoCorto(range.to):t("g_all"))
      : preset==="months" ? monthLong(mad.m-1) : preset==="all" ? t("gv5_all")
      : cicloPas ? cicloTxt(cicloRango.fin) : t("g_"+preset);
    return {
      spent:bs.spent, income:bs.income, balance:bs.balance, mode:bs.mode, against:bs.against, shown:bs.shown,
      otrosIngresos:bs.otrosIngresos, devol:bs.devol, gastado:bs.gastado,
      budget:bs.budget, apartado:bs.apartado, remaining:bs.remaining,
      cycle:!!selectedPeriod.cycle,
      periodLabel:periodLabel, budgetApplies:budgetApplies
    };
  },[lapidasDef,state.budget,state.reservaLog,state.cuotaNo,state.accounts,state.settings,selectedPeriod,preset,range,budgetApplies,todayKey,madridDay].concat(stateDeps(state,RECIBO_STATE)));
  /* Sumas por día para la cifra viva. Mismas porciones del estado que la cabecera (las lee
     `expenseCountsBudget`); NO depende de la búsqueda ni de los filtros: la cifra es la del
     presupuesto, igual que antes la tarjeta («buscar no redefine el límite»). */
  const cifra=useMemo(function(){
    const months=preset==="months";
    const to=months||bounds.to===Infinity?Infinity:bounds.to+1;
    return gastosCifraDias(stateDef, expensesDef, months?{cycle:null}:selectedPeriod, months?-Infinity:bounds.from, to, months);
  },[lapidasDef,state.accounts,state.settings,selectedPeriod,preset,bounds,todayKey,madridDay].concat(stateDeps(state,RECIBO_STATE)));
  /* Lo mismo para el filtro de categoría: sus sumas por día con la regla del desglose. En «meses»
     se acumula por mes sobre el histórico entero (para comparar con la misma categoría el mes
     anterior); en Mi ciclo / Rango / Todo, dentro de la ventana. Solo existe con filtro puesto. */
  const catFilId=catFil&&catFil.id, catFilSub=catFil?catFil.sub:undefined;
  const cifraCat=useMemo(function(){
    if(!catFilId) return null;
    const months=preset==="months";
    const to=months||bounds.to===Infinity?Infinity:bounds.to+1;
    return gastosCifraDias(stateDef, expensesDef, {cycle:null}, months?-Infinity:bounds.from, to, months, gastosFilaCat(catFilId,catFilSub));
  },[catFilId,catFilSub,state.subcats,lapidasDef,state.accounts,state.settings,preset,bounds,todayKey,madridDay].concat(stateDeps(state,RECIBO_STATE)));
  /* Las sumas de LO QUE SE VE con los filtros de la hoja (tanda 6: categorías, bancos o «Qué
     contar»): las mismas filas que la lista (`filtered`, misma referencia de cada gasto; si además
     hay búsqueda, también la cuenta) y, de ellas, las que la tarjeta no marca como «no cuenta» —
     salvo que ese cajón sea justo el que se ha pedido en «Qué contar». Así la cifra de arriba y el
     total de cada día cuadran con las tarjetas de debajo. La búsqueda SOLA sigue explorando sin
     redefinir la cifra (contrato de siempre, `gastos-periodo-categorias`): él pidió los filtros.
     Sin filtros la cifra es la del presupuesto (`cifra`). */
  const filtraVista=!catFilId && (sel.length>0 || bucketSel.length>0 || !sameEntList(bankSel,diarioEnts));
  const cifraFil=useMemo(function(){
    if(!filtraVista) return null;
    const months=preset==="months";
    const to=months||bounds.to===Infinity?Infinity:bounds.to+1;
    return gastosCifraDias(stateDef, expensesDef, {cycle:null}, months?-Infinity:bounds.from, to, months, gastosFilaVista(filtered, bucketSel));
  },[filtraVista,filtered,bucketSel,expensesDef,preset,bounds]);
  /* Categorías enseña el mes elegido en su fila de meses (SPEC §5). El límite y la barra del
     presupuesto solo en el mes en curso (o Mi ciclo): no hay foto del límite de un mes pasado, y
     el de hoy aplicado al pasado inventaría margen (la misma regla que la cifra, §3). */
  const catsYm=preset==="months"?(mesSel||mad.ym):null;
  const catsActual=!catsYm || catsYm===mad.ym;
  const catsPeriod=useMemo(function(){ return catsActual?selectedPeriod:gastosMesVentana(catsYm); },[catsActual,catsYm,selectedPeriod]);
  const catsBudget=budgetApplies&&catsActual;
  // Desglose por categoría: misma regla/ventana que la cabecera. categoryBudgets en deps
  // porque una fila a 0 con límite tiene que aparecer aunque no haya gastos nuevos.
  const catBreakdown=useMemo(function(){
    const rows0=categorySpentByMonth(stateDef,null,null,catsPeriod);
    // Una categoría que ya no existe (id viejo o raro) se PINTA como «Otros» (catOf); agrupar por
    // el id crudo enseñaba dos filas «Otros» (90 € y 15 €, captura de la tanda 2, 24/10). Se suma
    // en la que se ve, así el total sigue cuadrando con la cifra de arriba.
    const juntas={};
    rows0.forEach(function(r){
      const k=catOf(r.id).id;
      const j=juntas[k]||(juntas[k]={id:k,spent:0,limit:null});
      j.spent=+(j.spent+r.spent).toFixed(2);
      if(r.id===k) j.limit=r.limit;
    });
    const rows=Object.keys(juntas).map(function(k){ return juntas[k]; }).sort(function(a,b){
      if(b.spent!==a.spent) return b.spent-a.spent;
      return String(a.id).localeCompare(String(b.id));
    });
    return catsBudget?rows:rows.filter(function(row){ return row.spent>0; }).map(function(row){ return {id:row.id,spent:row.spent,limit:null}; });
  },[lapidasDef,state.categoryBudgets,state.accounts,state.settings,catsPeriod,catsBudget,todayKey,madridDay].concat(stateDeps(state,RECIBO_STATE)));
  /* Las categorías de la hoja de Filtros: las de MÁS GASTO del periodo que se ve, sacadas de este
     mismo desglose (no de otra cuenta): así las cinco de la hoja son las cinco primeras de
     Categorías. Sin las que no han gastado nada (las de límite a 0). */
  const masGastadas=useMemo(function(){
    return catBreakdown.filter(function(r){ return r.spent>0; }).map(function(r){ return r.id; });
  },[catBreakdown]);
  // La fecha del cobro sigue a la vista al plegar la explicación; ocultarla dejaba «Mi ciclo»
  // sin una referencia comprobable y la tarjeta larga volvía a ocupar la pantalla (28/9).
  const cycleHelpOpen=!(state.settings && state.settings.gastosCycleHelpOff);
  const toggleCycleHelp=useCallback(function(){
    set(function(s){
      const st=Object.assign({}, s.settings||{});
      if(st.gastosCycleHelpOff) delete st.gastosCycleHelpOff; else st.gastosCycleHelpOff=true;
      return Object.assign({}, s, { settings:st });
    });
  },[set]);
  const editCatBudget=useCallback(function(id){
    const cur=Number((state.categoryBudgets||{})[id])||0;
    const parseAmt=function(raw){ return Math.abs(parseFloat(String(raw==null?"":raw).replace(/\s/g,"").replace(",","."))||0); };
    const chips=[{v:100,label:"100 €"},{v:200,label:"200 €"},{v:300,label:"300 €"}];
    if(cur>0) chips.push({v:0,label:t("g_cat_budget_clear")});
    askText({ title:tf("g_cat_budget_title",{cat:catName(id)}), sub:t("g_cat_budget_sub"),
      ph:cur>0?String(cur).replace(".",numDecSep()):"200", ok:t("save"), chips:chips })
      .then(function(raw){
        if(raw==null) return;
        const amt=parseAmt(raw);
        set(function(s){
          const next=Object.assign({}, s.categoryBudgets||{});
          if(!(amt>0)) delete next[id];
          else next[id]=+amt.toFixed(2);
          return Object.assign({}, s, { categoryBudgets:next });
        });
      });
  },[set, state.categoryBudgets]);
  const subs=useMemo(function(){ return heavyOk?detectSubscriptions(expensesDef):[]; },[heavyOk,expensesDef]);
  // Con el estado de ahora y no con el diferido: contestada, la pregunta se va en el acto. La respuesta va en caché dentro.
  const nomPreg=heavyOk?nominaPreguntas(state,Date.now()):[];
  // Las que aún piden una decisión: activas, sin pasar a Recibos y sin descartar a mano. Las
  // cuenta el globito del icono y las enseña su sección (antes se filtraban al pintar).
  // «Ya la he dado de baja» (SPEC §6.4) guarda la fecha de su último cobro: se esconde mientras no
  // llegue uno posterior, y si llega vuelve con aviso (darla de baja no es descartarla para siempre).
  /* Lo que ya es un recibo no se propone (`subsDeRecibos`/`subEsRecibo`, 08): antes solo se
     comparaba el nombre del recibo con el del comercio, y el agua de Recibos salía «por revisar»
     con su cargo ya enlazado (11/11/2026). El motor va en su propio memo, con las porciones que
     lee (`state` cambia en cada `set()`), y solo si hay alguna candidata: descartar o dar de baja
     una no lo vuelve a pasar. */
  const subsRecibos=useMemo(function(){
    return (subs||[]).some(function(sp){ return sp.active; })?subsDeRecibos(state):null;
  },[subs,state.fixed,state.oneoffs,state.expenses,state.bankTx,state.reciboNo,state.reciboBorrado,state.accounts,state.debts,state.deleted,madridDay]);
  const novelSubs=useMemo(function(){
    const dismissed=state.subsDismissed||[], baja=state.subsBaja||{};
    return (subs||[]).filter(function(sp){
      if(!sp.active) return false;
      if(dismissed.indexOf(sp.key)!==-1) return false;
      if(baja[sp.key]!=null && !(sp.lastMs>baja[sp.key])) return false;
      return !subEsRecibo(state,sp,subsRecibos);
    });
  },[subs,state.subsDismissed,state.subsBaja,state.fixed,subsRecibos]);
  const [subFicha,setSubFicha]=useState(null);
  const [subInfo,setSubInfo]=useState(false);
  // Cambiar de sección cierra las fichas (SPEC §2.2): salir de Gastos también vuelve a Movimientos.
  useEffect(function(){ if(secc!=="subs"){ setSubFicha(null); setSubInfo(false); } },[secc]);
  const subsBaja=state.subsBaja;
  const abreSub=useCallback(function(key){
    const sp=novelSubs.find(function(x){ return x.key===key; });
    if(sp) setSubFicha({sp:sp, vuelve:!!subsBaja&&subsBaja[key]!=null});
  },[novelSubs,subsBaja]);
  const cierraSub=useCallback(function(){ setSubFicha(null); },[]);
  const abreSubInfo=useCallback(function(){ setSubInfo(true); },[]);
  const cierraSubInfo=useCallback(function(){ setSubInfo(false); },[]);
  /* Las tres decisiones. «Pasar a Recibos» es lo de siempre (crea el recibo mensual en la cuenta
     de Recibos, o la de «todo», con el día del último cobro) y se deshace borrándolo en Plan; las
     otras dos no tienen vuelta atrás en la app, así que preguntan (resuelven a false si cancela). */
  const subARecibos=function(sp, amtTxt){
    const useAmt=parseFloat(String(amtTxt).replace(",","."))||sp.amount;
    const acc=(state.accounts||[]).find(function(a){ return accRole(a)==="fijos"; })||(state.accounts||[]).find(function(a){ return accRole(a)==="ambos"; });
    // Con cuentas, pero ninguna de recibos, se queda como estaba; sin ninguna cuenta no se inventa banco.
    const ent=(acc&&acc.ent)||((state.accounts||[]).length?"sabadell":"sin_banco");
    // Con su mes de alta: el resumen del mes cerrado de Plan no lo cuenta en meses de antes.
    // Con su periodo: un anual apuntado «al mes» contaría doce veces lo que se paga (237).
    const f0=parseDate(sp.ult[0].e.date), freq=sp.per==="semana"?"semana":sp.per==="anio"?"anual":"mes";
    const it=conMesDeAlta({ id:uid(), name:sp.name, amount:useAmt, freq:freq, account:ent });
    if(freq==="anual") it.months=[f0.getMonth()+1];
    const dd=f0.getDate(); if(freq!=="semana"&&dd>=1&&dd<=31) it.day=dd;
    set(function(s){ return Object.assign({},s,{fixed:(s.fixed||[]).concat([it])}); });
    showToast(tf("gv5_sub_recibos_ok",{n:sp.name,b:entOf(ent).label}));
  };
  const subBaja=function(sp){
    return askConfirm({title:tf("gv5_sub_baja_q",{n:sp.name}), sub:t("gv5_sub_baja_sub"), ok:t("gv5_sub_baja_si")}).then(function(ok){
      if(!ok) return false;
      set(function(s){ const b=Object.assign({},s.subsBaja); b[sp.key]=sp.lastMs; return Object.assign({},s,{subsBaja:b}); });
      showToast(tf("gv5_sub_baja_ok",{n:sp.name}));
      return true;
    });
  };
  const subNo=function(sp){
    return askConfirm({title:tf("gv5_sub_no_q",{n:sp.name}), sub:t("gv5_sub_no_sub"), ok:t("sub_dismiss"), danger:true}).then(function(ok){
      if(!ok) return false;
      set(function(s){ return Object.assign({},s,{subsDismissed:(s.subsDismissed||[]).concat([sp.key])}); });
      showToast(t("sub_dismissed_ok"));
      return true;
    });
  };
  useEffect(()=>{ setVisible(CONFIG.PAGE_SIZE); },[preset,range,sel,bankSel,bucketSel,q,catFil]);
  /* LA PAGINACIÓN DE LA LISTA — sus fallos, y el de 2026-07-27.
     1. «Cuando bajas hacia abajo RAPIDÍSIMO deslizando se para cada cierto tiempo.» El centinela
        se vigilaba con `rootMargin:120px`, o sea que la tanda siguiente no se pedía hasta tenerlo
        casi encima, y llegaban de 12 en 12: en un desliz rápido te comes el final de la lista
        antes de que dé tiempo a pintar la siguiente. Con 600 px / +24 aún se notaba el tope
        (feedback 2026-07-27: «hasta cierto gasto se bloquea y al milisegundo puedo seguir»).
        Ahora se pide con 2.000 px de antelación y de 60 en 60 (la PRIMERA tanda sigue siendo
        de 12, que es lo que se pinta al entrar y lo que vigila el presupuesto de rendimiento).
     2. «Cuando le doy otra vez a "Este mes" sale lo de la foto y no carga nada aun esperando un
        rato.» Éste era un fallo de verdad y llevaba escondido desde siempre: el observador se
        creaba en un efecto atado a `filtered.length`, pero el centinela SOLO EXISTE mientras
        `visible<filtered.length`. Al llegar al final de la lista se desmonta, y el observador se
        quedaba mirando un nodo huérfano; si algo lo volvía a montar sin que cambiara
        `filtered.length` —volver a pulsar el filtro que ya estaba puesto resetea `visible` a 12
        con la misma lista— nadie lo vigilaba: «Cargando más…» ahí clavado para siempre.
        Ahora el observador se ata al nodo con una callback ref, así que se rehace exactamente
        cuando el centinela nace o muere, pasen lo que pasen las dependencias del efecto.
     3. «Al bajar rápido hay tirones o paradas; Revolut no los tiene» (vídeo suyo del 26/10, OnePlus
        13 a 120 Hz, mirado fotograma a fotograma). Los cuatro flings del vídeo acaban IGUAL: la
        lista va a toda velocidad y se para en seco en «Cargando más…» (30 sept, 5 sept, 16 ago,
        31 jul), sin frenar. No era un frame caro: era el FINAL de la lista. El fling del móvil lo
        mueve el compositor y, si llega al borde antes de que la tanda esté pintada, se acaba ahí;
        cuando la tanda llega ya no queda inercia. Tres cosas:
        · El centinela es ahora un COLCHÓN con el alto estimado de lo que falta por pintar (hasta
          GX_COLCHON_FILAS filas): el fling sigue de largo por ese hueco mientras la tanda llega.
        · Las tandas se piden por DISTANCIA en cada scroll y se encadenan al pintar, de
          GX_TANDA en GX_TANDA: tandas cortas, pintados cortos. NO en `startTransition`: se
          probó y la tanda no llegaba a pintarse nunca (la transición se quedaba esperando con
          la app quieta y la lista clavada en 12 filas). Con el colchón el observador ya no
          sirve: un centinela alto sigue «visible» después de cada tanda y el observador, que
          solo avisa al CAMBIAR, no volvía a pedir.
        · Lo que se calculaba en CADA tanda para TODAS las filas ya pintadas (cajón, etiquetas,
          el día escrito) se guarda (ver `gxFilaInfo` y `gxDiaTexto`). */
  const filtLen=useRef(0); filtLen.current=filtered.length;   // `pideMas` vive fuera del render: sin esto cerraría sobre una longitud vieja
  const sentinelElRef=useRef(null), tandaEnCursoRef=useRef(false), pideMasRef=useRef(null);
  pideMasRef.current=function(){
    // Con Movimientos escondido (otra sección) no se piden tandas: cargaría la lista entera por
    // detrás sin que nadie la mire.
    const el=sentinelElRef.current;
    if(tandaEnCursoRef.current || seccRef.current!=="movs"&&!anchoRef.current || !el || !el.isConnected) return;
    const host=el.closest(".page");
    /* Arriba del todo no se pide nada: al entrar se pinta solo la primera tanda (lo que vigila el
       presupuesto de rendimiento) y «se suelta al volver arriba» (abajo) tiene que quedarse en
       ella. El colchón de debajo ya deja arrancar un fling desde ahí sin tope. */
    if(!host || host.scrollTop<=150 || el.getBoundingClientRect().top-host.getBoundingClientRect().bottom>GX_ANTES*gxZoom()) return;
    tandaEnCursoRef.current=true;
    setVisible(function(v){ return v<filtLen.current ? v+GX_TANDA : v; });
  };
  const sentinelRefCb=useCallback(function(el){
    sentinelElRef.current=el;
    if(el) requestAnimationFrame(function(){ pideMasRef.current(); });
  },[]);
  // Pintada una tanda (o cambiada la lista, o de vuelta a Movimientos) se mira otra vez: si el
  // final aún queda cerca, la siguiente. Así se encadenan sin esperar a otro evento de scroll.
  useEffect(function(){
    tandaEnCursoRef.current=false;
    const raf=requestAnimationFrame(function(){ pideMasRef.current(); });
    return function(){ cancelAnimationFrame(raf); };
  },[visible, filtered.length, secc, ancho]);
  /* LA LISTA SE SUELTA AL VOLVER ARRIBA (13/9, medido en su OnePlus 13 con 2.500 gastos).
     Su queja: «he bajado y subido varias veces… y de repente se ha comenzado a ralentizar».
     La paginación solo CRECÍA: cada vez que bajaba se añadían 60 filas y ninguna se iba al subir.
     Medido con gestos reales: con 554 filas QUIETAS, 0 frames lentos; pero cada tanda nueva cuesta
     más cuanto más hay pintado (8 → 26 → 27 → 32 frames >33 ms por ciclo, de 374 a 794 filas), y
     ciclar arriba/abajo —su gesto— lo acumula sin techo. `content-visibility` se probó y EMPEORA
     (layouts ×3). Así que al llegar arriba del todo, y quieto un momento, vuelve a la primera tanda:
     el siguiente viaje hacia abajo empieza barato otra vez. Quitar filas de ABAJO estando arriba no
     mueve lo que se ve. */
  const rootRef=useRef(null);
  const visibleRef=useRef(visible); visibleRef.current=visible;
  useEffect(function(){
    const root=rootRef.current;
    const host=root && root.closest ? root.closest(".page") : null;
    if(!host) return undefined;
    let tm=0, raf=0;
    const mira=function(){ raf=0; pideMasRef.current(); };
    const onScroll=function(){
      if(!raf) raf=requestAnimationFrame(mira);
      if(host.scrollTop>150 || visibleRef.current<=CONFIG.PAGE_SIZE) return;
      if(tm) clearTimeout(tm);
      tm=setTimeout(function(){
        tm=0;
        if(host.scrollTop<=150 && visibleRef.current>CONFIG.PAGE_SIZE) setVisible(CONFIG.PAGE_SIZE);
      }, 300);
    };
    host.addEventListener("scroll", onScroll, {passive:true});
    return function(){ host.removeEventListener("scroll", onScroll); if(tm) clearTimeout(tm); if(raf) cancelAnimationFrame(raf); };
  },[]);

  // Abrir la ficha de un movimiento. useCallback = referencia ESTABLE: si cambiara en cada render,
  // el React.memo de MovRow no serviría para nada y volveríamos al problema de siempre.
  const editDe=function(e){
    return {id:e.id, merchant:e.renamePending?e.renamePending.merchant:comercioVisto(e,state.merchantAlias), amount:montoEditable(e.amount), income:e.amount<0, note:e.note||"", date:String(e.date||"").slice(0,10)};
  };
  const openDetail=useCallback(function(e){
    if(Date.now()<suppressOpenRef.current) return;
    setDetailId(e.id);
    setEditExp(editDe(e));
  },[]);
  /* La primera ficha que se abre costaba mucho más que las siguientes (94 ms de tarea larga frente a
     0, con la CPU a ×6, 14/11/2026). Se ensaya una vez en seco con el gasto más reciente, la primera
     vez que Gastos está a la vista. */
  const fichaVista=useRef(false), fichaEstado=useRef(null);
  fichaEstado.current=state;
  if(detailId) fichaVista.current=true;
  useEffect(function(){
    let quita=null, hecho=false;
    const baja=mcOnGastosActive(function(active){
      if(!active||hecho) return;
      hecho=true;
      quita=mcEnsayarEnHueco(function(){
        const s=fichaEstado.current, lista=s.expenses||[], e=lista[lista.length-1];
        if(fichaVista.current||!e) return null;
        const nada=function(){};
        return React.createElement(ExpenseDetailSheet,{exp:e,editExp:editDe(e),setEditExp:nada,onClose:nada,state:s,showToast:nada,ensayo:true});
      },700);
    });
    return function(){ baja(); if(quita) quita(); };
  },[]);
  // Invalida las filas memoizadas cuando cambia el idioma o la moneda de visualización (las leen
  // de globales que React.memo no ve).
  // El ojo también: las filas memorizadas (`MovRow`) solo se repintan si cambia esta clave.
  const l10nKey=CURLANG+"|"+DISP.sym+"|"+(DISP.oculto?1:0);

  /* Meses de la lista (para la fila de meses) y dónde empieza cada uno. Una pasada por cambio de
     lista; `gastosDia` va por caché de hora, sin un `Date` por fila. */
  const mesesLista=useMemo(function(){
    const first=Object.create(null), orden=[];
    for(let i=0;i<filtered.length;i++){
      const info=gastosDia(dateMs(filtered[i].date));
      if(!first[info.ym]){ first[info.ym]={i:i,k:info.k,ym:info.ym}; orden.push(info.ym); }
    }
    if(!first[mad.ym]) orden.push(mad.ym);
    orden.sort();
    const nuevo=filtered.length?gastosDia(dateMs(filtered[0].date)):null;
    return {orden:orden, first:first, newestK:nuevo&&nuevo.k, newestYm:nuevo&&nuevo.ym};
  },[filtered,madridDay]);
  /* LA CABECERA, COMO DATOS (SPEC §3). `top` es lo que se ve arriba del todo; `line(k)` lo que se
     ve cuando el día k queda bajo la cabecera. Todo sale de tablas ya calculadas: la cabecera lo
     consulta en cada cambio de día visible sin recorrer nada.
     · Mes en curso: la cifra de Inicio y su margen contra el presupuesto. Sin presupuesto, contra
       el mes anterior HASTA EL MISMO DÍA (a día 20, contra septiembre entero siempre sería «menos»).
     · Mes cerrado: su total y «cerrado». NUNCA contra el límite: no hay foto histórica del límite
       y el de hoy aplicado al pasado inventaría margen (regla de la tarjeta de antes, que se
       conserva). Contra el mes anterior solo si el histórico lo cubre ENTERO: con medio mes
       cargado, «menos que agosto» sería falso.
     · Bajando dentro de un mes: lo acumulado hasta ese día. */
  const cab=useMemo(function(){
    const mode=monthSummary.mode;
    const fmt=function(x){ x=Math.abs(x); return x<1?eur(x):eur0(x); };
    /* UN NETO A FAVOR NO ES UN GASTO (caso real del 21/11/2026: «1.448 €» arriba eran dinero que había
       entrado). La cifra sigue en valor absoluto para sus dígitos, pero lleva «+» y lo dice. */
    const conFavor=function(o,neto){ return gxConFavor(o,neto,t("gv5_favor")); };
    const mesDe=function(ym){ return monthLong(+ym.slice(5,7)-1); };
    // En modo balance la cifra se enseña sin signo, como `shown` de `monthBudgetStats`.
    const shownOf=function(v){ return mode==="net"?Math.abs(v):v; };
    // En balance la cifra es un neto: debajo se dice de qué sale, como hacía la tarjeta de antes
    // («Mi ciclo explica el margen», 28/9). Con gasto bruto no hace falta: la cifra ES el gasto.
    // En Mi ciclo la nómina que lo abre no suma aquí (`budgetRowSigned`): «ingresos» a secas haría creer que no ha entrado.
    /* Fuera del Balance, lo que ha entrado (Bizums, ventas…) no baja lo gastado pero da margen al límite: se dice aquí
       para que «X € por debajo» cuadre a la vista (directiva del dueño, 21/12/2026). */
    const subDe=function(x){
      const p=gastosEntraSale(x);
      if(mode==="net") return tf(monthSummary.cycle?"gv5_net_sub_ciclo":"gv5_net_sub",{g:gxEur(p.sale),i:gxEur(p.entra)});
      // Bajando en Mi ciclo todo lo que entra es «otro» (la nómina no suma aquí); en el mes no se sabe por día.
      const otros=x.otros!=null?x.otros:monthSummary.cycle?p.entra:0;
      return otros>=0.005?tf("gv5_han_entrado",{x:gxEur(otros)}):null;
    };
    const cubre=function(ym){ return cifra.earliest<gastosYmInicioMs(ym); };
    const vsBudget=function(){
      const r=monthSummary.remaining;
      if(r==null||!gxCifraOk(r)) return null;
      // Sin «gastos» delante desde el 26/10/2026: el margen ya no es del gasto bruto sino del gasto
      // menos lo recibido sin la nómina, y él lo quería dicho así: «64 € por debajo».
      return r<0?{tail:tf("gv5_over",{x:fmt(r)}),tone:"coral"}:{tail:tf("gv5_under",{x:fmt(r)}),tone:"mint"};
    };
    const vsPrev=function(cur,prev,ym,mismoDia){
      const diff=cur-prev, mes=mesDe(ym), sd=mismoDia?"_sd":"";
      if(!gxCifraOk(diff)) return null;
      if(Math.abs(diff)<1) return {tail:tf("gv5_same"+sd,{mes:mes}),tone:"muted"};
      // Cada clave como prefijo pegado a `+sd`: así `i18n-keys` sabe que las `_sd` se usan.
      return {tail:tf(diff>0?"gv5_more"+sd:"gv5_less"+sd,{x:fmt(diff),mes:mes}),tone:diff>0?"coral":"mint"};
    };
    const etiquetaMes=function(ym){ const y=+ym.slice(0,4); return mesDe(ym)+(y!==mad.y?" "+y:""); };
    // Meses para la fila fija de Categorías y del filtro: los que tienen algo que cuenta, y el en curso.
    const mesesPres=preset!=="months"?null:Object.keys(cifra.months).concat(cifra.months[mad.ym]?[]:[mad.ym]).sort()
      .map(function(ym){ return {ym:ym, label:etiquetaMes(ym)}; });
    /* La fila de CICLOS de Mi ciclo: cambia el ciclo enseñado, no salta en la lista. En Movimientos
       sale al bajar, como la de Meses: fija se veía todo el rato y él la quería solo al hacer scroll
       (25/10, tras la beta 4.26.172; el rango «24 sep – 23 oct» bajo la cifra ya dice qué ciclo es).
       Fija sigue en Categorías y con el filtro de categoría (SPEC §2.1). Cada ciclo se llama por el mes en que cae casi entero (su inicio + 15 días: el
       que empieza el 30 de septiembre es el de octubre); si dos caen en el mismo mes (un cobro
       adelantado), el segundo se llama por su día de inicio, para no tener dos pastillas iguales. */
    const cicloKey=function(c){ return "c"+c.from; };
    const vistos={};
    const ciclosFila=!ciclos?null:ciclos.map(function(c){
      let label=etiquetaMes(madridYmdParts(c.from+15*864e5).ym);
      if(vistos[label]) label=gxDiaCorto(c.from);
      vistos[label]=1;
      return {ym:cicloKey(c), label:label};
    });
    const cicloYm=ciclos?cicloKey(cicloPas||ciclos[ciclos.length-1]):null;
    // Bajando en Mi ciclo, lo sumado va del inicio del ciclo al día de debajo: «24 sep – 2 oct».
    /* Bajando, la cifra deja de ser el total y la línea lo dice DELANTE y en menta («hasta el 20 ·
       gastado en septiembre», diseño 235 DIS-16): al final de la frase se cortaba con puntos a 360 px
       y en gris no se notaba que la cifra había cambiado. `hasta` va aparte para pintarlo así. */
    const cicloHasta=function(k,d){ return cicloRango?{pre:cicloTxt(new Date(Math.floor(k/10000),Math.floor(k/100)%100-1,k%100).getTime())}:{pre:t("gv5_cycle"),hasta:tf("gv5_hasta",{d:d})}; };
    /* CON FILTRO DE CATEGORÍA (SPEC §3): la cifra es lo de esa categoría en ese mes, con la regla
       del desglose (la misma cifra que su fila en Categorías), y bajando, hasta el día de arriba.
       La línea cuenta los movimientos que suman y compara con la MISMA categoría el mes anterior:
       hasta el mismo día si es el mes en curso, y solo si el histórico cubre ese mes entero. Es
       gasto bruto siempre: una categoría no tiene «balance». */
    // La cifra del presupuesto, sin filtros: arriba sin filtros y siempre en Categorías.
    let top;
    if(preset==="months"){
      let st=vsBudget();
      const pym=gastosYmPrev(mad.ym);
      if(!st && cubre(pym)){
        const prevK=+pym.slice(0,4)*10000+(+pym.slice(5,7))*100+mad.d;
        st=vsPrev(mode==="net"?monthSummary.against:monthSummary.gastado, gastosValor(gastosCumDia(cifra,prevK,pym),mode), pym, true);
      }
      top={n:monthSummary.shown, pre:tf(mode==="net"?"gv5_net_in":"gv5_spent_in",{mes:mesDe(mad.ym)}), tail:st&&st.tail, tone:st&&st.tone, ym:mad.ym};
    } else if(preset==="cycle"){
      const st=vsBudget();
      // Su rango, en curso o pasado; «en tu ciclo» solo si no hay cobro que lo marque.
      top={n:monthSummary.shown, pre:cicloRango?cicloTxt(cicloRango.fin):t("gv5_cycle"), tail:st&&st.tail, tone:st&&st.tone, ym:cicloYm};
    } else top={n:monthSummary.shown, pre:monthSummary.periodLabel, ym:null};
    top.sub=subDe({sp:monthSummary.spent, inc:monthSummary.income, dev:monthSummary.devol, otros:monthSummary.otrosIngresos});
    conFavor(top, mode==="net"?monthSummary.spent-monthSummary.income:monthSummary.spent);
    /* CON FILTROS DE LA HOJA (categorías, bancos o qué contar; tanda 6, su «cuando
       tocas un filtro el número de arriba no cambia»): el MISMO camino que el filtro de categoría,
       con las sumas de lo que se ve (`cifraFil`). La cifra es lo gastado menos lo que ha entrado
       entre lo filtrado (con solo gastos, lo gastado: lo mismo que el filtro de Categorías) y debajo
       se dice de qué sale. La fila de meses sigue siendo la de la lista (o la de ciclos). */
    const fc=catFil&&cifraCat?cifraCat:cifraFil;
    if(fc){
      const months=preset==="months", fym=months?(catFil&&catFil.ym||mad.ym):null;
      const nTxt=function(n){ return tf(n===1?"gv5_fil_n1":"gv5_fil_n",{n:n}); };
      // Con el filtro de categoría `inc` es siempre 0 (solo suma gasto): su cifra no cambia.
      const val=function(x){ return x.sp-x.inc; };
      const subF=function(x){ const p=gastosEntraSale(x); return p.entra>=0.005?tf("gv5_net_sub",{g:gxEur(p.sale),i:gxEur(p.entra)}):null; };
      let ftop;
      if(months){
        const m=fc.months[fym]||{sp:0,inc:0,n:0}, pym=gastosYmPrev(fym);
        let st=null;
        if(cubre(pym)){
          if(fym===mad.ym){
            const prevK=+pym.slice(0,4)*10000+(+pym.slice(5,7))*100+mad.d;
            st=vsPrev(val(m), val(gastosCumDia(fc,prevK,pym)), pym, true);
          } else st=vsPrev(val(m), val(fc.months[pym]||{sp:0,inc:0}), pym, false);
        }
        ftop=conFavor({n:Math.abs(val(m)), pre:nTxt(m.n), tail:st&&st.tail, tone:st&&st.tone, ym:fym, sub:subF(m)},val(m));
      } else ftop=conFavor({n:Math.abs(val(fc.tot)), pre:nTxt(fc.tot.n), ym:cicloYm, sub:subF(fc.tot)},val(fc.tot));
      // En balance la línea de debajo existe siempre: la caja no cambia de alto al bajar.
      if(ftop.sub==null && monthSummary.mode==="net") ftop.sub="";
      const fline=function(k, ym){
        if(k===mesesLista.newestK && ym===mesesLista.newestYm) return ftop;
        const c=gastosCumDia(fc,k,months?ym:undefined), d=(k%100)+" "+monthShort(Math.floor(k/100)%100-1).toLowerCase();
        return conFavor(Object.assign({n:Math.abs(val(c)), ym:months?ym:null, sub:subF(c)},
          months?{pre:tf(gastosEntraSale(c).entra>=0.005?"gv5_net_in":"gv5_spent_in",{mes:mesDe(ym)}),hasta:tf("gv5_hasta_dia",{d:k%100})}:preset==="cycle"?cicloHasta(k,d):{pre:monthSummary.periodLabel,hasta:tf("gv5_hasta",{d:d})}),val(c));
      };
      if(catFil){
        const fmeses=ciclosFila||mesesPres;
        return {top:ftop, pres:top, line:fline, meses:fmeses, fijos:!!fmeses, mesesPres:mesesPres, ciclos:ciclosFila, etiquetaMes:etiquetaMes};
      }
      const lmeses=months?mesesLista.orden.map(function(ym){ return {ym:ym, label:etiquetaMes(ym)}; }):ciclosFila;
      return {top:ftop, pres:top, line:fline, meses:lmeses, fijos:false, mesesPres:mesesPres, ciclos:ciclosFila, etiquetaMes:etiquetaMes};
    }
    const line=function(k, ym){
      if(preset==="months"){
        const first=mesesLista.first[ym], esPrimero=!!first&&first.k===k;
        if(esPrimero && ym===mad.ym) return top;
        if(esPrimero && ym<mad.ym){
          const m=cifra.months[ym]||{sp:0,inc:0}, v=gastosValor(m,mode), pym=gastosYmPrev(ym);
          const st=cubre(pym)?vsPrev(v,gastosValor(cifra.months[pym]||{sp:0,inc:0},mode),pym,false):null;
          return conFavor({n:shownOf(v), pre:tf("gv5_closed",{mes:mesDe(ym)}), tail:st&&st.tail, tone:st&&st.tone, ym:ym, sub:subDe(m)},v);
        }
        const c=gastosCumDia(cifra,k,ym);
        return conFavor({n:shownOf(gastosValor(c,mode)), pre:tf(mode==="net"?"gv5_net_in":"gv5_spent_in",{mes:mesDe(ym)}), hasta:tf("gv5_hasta_dia",{d:k%100}), ym:ym, sub:subDe(c)},gastosValor(c,mode));
      }
      if(k===mesesLista.newestK && ym===mesesLista.newestYm) return top;
      const d=(k%100)+" "+monthShort(Math.floor(k/100)%100-1).toLowerCase(), c=gastosCumDia(cifra,k);
      return conFavor(Object.assign({n:shownOf(gastosValor(c,mode)), sub:subDe(c), ym:null},
        preset==="cycle"?cicloHasta(k,d):{pre:monthSummary.periodLabel,hasta:tf("gv5_hasta",{d:d})}),gastosValor(c,mode));
    };
    const meses=preset==="months"?mesesLista.orden.map(function(ym){ return {ym:ym, label:etiquetaMes(ym)}; }):ciclosFila;
    return {top:top, line:line, meses:meses, fijos:false, mesesPres:mesesPres, ciclos:ciclosFila, etiquetaMes:etiquetaMes};
  },[monthSummary,cifra,cifraCat,cifraFil,catFil,mesesLista,preset,ciclos,cicloPas,cicloRango,madridDay,l10nKey]);
  /* La cabecera de las otras secciones (SPEC §3): Categorías enseña el gasto del periodo y su
     margen (el mismo que arriba en Movimientos); Suscripciones, lo que suman al mes las que
     esperan decisión. No dependen del día visible: su `line` es siempre la misma. */
  // Lo que pesa al mes cada una (`mensual`): un anual suma su doceava parte, no el cobro entero.
  const subsMes=novelSubs.reduce(function(a,sp){ return a+(Number(sp.mensual)||0); },0);
  const cabSecc=useMemo(function(){
    let top;
    if(seccVista==="cats" && !catsActual){
      // Un mes cerrado: su total con la regla de la cifra y sin margen (no hay límite del pasado).
      const mode=monthSummary.mode, m=cifra.months[catsYm]||{sp:0,inc:0}, v=gastosValor(m,mode), es=gastosEntraSale(m);
      top={n:mode==="net"?Math.abs(v):v, favor:gxCifraOk(v)&&Math.round(v*100)<0, ym:catsYm, pre:tf("gv5_cats_pre",{period:cab.etiquetaMes(catsYm)}),
        sub:mode==="net"?tf("gv5_net_sub",{g:gxEur(es.sale),i:gxEur(es.entra)}):null};
    } else if(seccVista==="cats"){
      const per=preset==="months"?monthLong(mad.m-1):preset==="cycle"&&!cicloPas?t("g_cycle"):monthSummary.periodLabel;
      const r=gxCifraOk(monthSummary.remaining)?monthSummary.remaining:null, x=r==null?null:Math.abs(r)<1?eur(Math.abs(r)):eur0(Math.abs(r));
      // Categorías enseña siempre la cifra del presupuesto: su desglose no sigue a los filtros.
      const pres=cab.pres||cab.top;
      top={n:pres.n, favor:pres.favor, sub:pres.sub, ym:cab.ciclos?cab.top.ym:catsYm, pre:tf("gv5_cats_pre",{period:per}),
        tail:r==null?null:tf(r<0?"gv5_over":"gv5_under",{x:x}), tone:r==null?null:r<0?"coral":"mint"};
    } else {
      const n=novelSubs.length;
      top={n:heavyOk?subsMes:null, ym:null, pre:!heavyOk?"":n?tf("gv5_subs_n",{n:n}):t("gv5_subs_none")};
    }
    // En Mi ciclo, Categorías lleva la misma fila de ciclos: enseña el desglose del ciclo elegido.
    const meses=seccVista==="cats"?(cab.ciclos||cab.mesesPres):null;
    return {top:top, line:function(){ return top; }, meses:meses, fijos:!!meses, ciclos:seccVista==="cats"?cab.ciclos:null};
  },[seccVista,cab,cifra,catsActual,catsYm,preset,cicloPas,monthSummary,novelSubs,subsMes,heavyOk,madridDay,l10nKey]);
  /* Tocar un mes salta a su primer día. Si aún no está pintado (la lista va por tandas), se
     amplía la tanda y el salto se hace al montarse el día. El mes en curso es volver arriba. */
  const diasRef=useRef(null);
  const saltoRef=useRef(null), saltoForzadoRef=useRef(null);
  const mesesListaRef=useRef(mesesLista); mesesListaRef.current=mesesLista;
  const hostDe=function(){ const r=rootRef.current; return r&&r.closest?r.closest(".page"):null; };
  const scrollHost=function(top){
    const h=hostDe(); if(!h) return;
    // Suave solo en saltos cortos: cruzar tres meses deslizando hace rodar la cifra por todos los
    // días de por medio y tarda; lejos, se aparece directamente en el mes elegido.
    const lejos=Math.abs(h.scrollTop-top)>h.clientHeight*2.5;
    h.scrollTo({top:Math.max(0,top), behavior:mcReduced()||lejos?"auto":"smooth"});
  };
  // El scroll que deja el día `k` justo bajo la cabecera ya encogida (null si aún no está montado).
  const destinoDe=function(k){
    const h=hostDe(), root=rootRef.current; if(!h||!root) return null;
    const el=root.querySelector('[data-gx-day="'+k.k+'"][data-gx-ym="'+k.ym+'"]'), head=root.querySelector(".gx-head");
    if(!el||!head) return null;
    // La raya de lectura es el borde de la cabecera YA ENCOGIDA (con la fila de meses debajo):
    // su caja no cambia de alto al encogerse, solo se suma lo que sobresale la fila de meses.
    const pad=parseFloat(getComputedStyle(h).paddingTop)||0;
    // En tableta la cabecera va en la otra columna: la raya es el borde de arriba.
    const raya=anchoRef.current?pad+10:pad+head.offsetHeight+GX_MESES_SOBRE;
    /* La distancia en px del BODY, que es en lo que va `scrollTop`: con la letra «Normal» (o
       «Grande»…) el body lleva `zoom` y `getBoundingClientRect` mide en px de pantalla. Sin
       dividir, el salto se quedaba corto un 8 % y el afinado convergía unos px por ENCIMA del día
       pedido: debajo quedaba el 1 del mes siguiente, con su pastilla (rechazo de la beta 4.26.180
       en Meses: «va al día 1 y no cambia de mes»; en el Pixel 5 de las pruebas no hay zoom). */
    return h.scrollTop+(el.getBoundingClientRect().top-h.getBoundingClientRect().top)/gxZoom()-raya+2;
  };
  /* AFINAR EL SALTO cuando el scroll ha parado (rechazo de la beta 4.26.173, en Meses: «si estás
     en octubre y tocas el anterior, te lleva al día 1 y sigue sin cambiarte de mes»). Los días aún
     sin pintar (`content-visibility:auto` en `.gx-dia`) miden lo ESTIMADO (`altoEst`) y el destino
     se calcula con eso; al llegar se pintan los de alrededor con su alto real y el día pedido se
     mueve. En su móvil las filas no miden lo del Pixel 5 (letra del sistema), y el error acumulado
     de un mes de días bastaba para dejar bajo la cabecera el 1 del mes de después, con su pastilla.
     Ya pintado alrededor, la segunda medida es la buena; se repite hasta que cuadra, porque el
     ajuste puede pintar algún día más. Un dedo en la pantalla lo corta: manda él. */
  const afinaRef=useRef(0);
  const afinaSalto=function(k, min){
    const h=hostDe(); if(!h) return;
    if(afinaRef.current) cancelAnimationFrame(afinaRef.current);
    let frames=0, ajustes=0, quietos=0, st=-1;
    const corta=function(){ if(afinaRef.current) cancelAnimationFrame(afinaRef.current); afinaRef.current=0; };
    const fin=function(){ afinaRef.current=0; h.removeEventListener("touchstart",corta); };
    h.addEventListener("touchstart",corta,{passive:true, once:true});
    const paso=function(){
      if(++frames>120 || ajustes>6) return fin();
      // El salto suave sigue moviéndose: se espera a que pare (dos frames quieto).
      if(Math.abs(h.scrollTop-st)>0.5){ st=h.scrollTop; quietos=0; afinaRef.current=requestAnimationFrame(paso); return; }
      if(++quietos<2){ afinaRef.current=requestAnimationFrame(paso); return; }
      const d=destinoDe(k); if(d==null) return fin();
      const top=Math.max(d, min||0);
      const max=h.scrollHeight-h.clientHeight, want=Math.max(0,Math.min(top,max));
      if(Math.abs(h.scrollTop-want)<=1) return fin();
      ajustes++;
      // Si el ajuste deja de caber, el día pedido manda en el tope (ver abajo `saltoForzadoRef`).
      saltoForzadoRef.current=top>max+1?{k:k.k, ym:k.ym, st:Math.max(0,max), t:Date.now()}:null;
      h.scrollTo({top:want, behavior:"auto"});
      st=h.scrollTop; quietos=0;
      afinaRef.current=requestAnimationFrame(paso);
    };
    afinaRef.current=requestAnimationFrame(paso);
  };
  const saltaADia=function(k, min){
    const h=hostDe(); if(!h) return false;
    let top=destinoDe(k); if(top==null) return false;
    top=Math.max(top, min||0);
    const max=h.scrollHeight-h.clientHeight;
    /* Sin el hueco del pie, un mes del final de la lista no puede subir hasta la raya: el scroll se
       queda en el tope. La cabecera enseña entonces el día pedido mientras el scroll siga ahí
       (lo lee `GastosCabecera`); al mover el dedo vuelve a mandar lo que queda debajo. */
    saltoForzadoRef.current=top>max+1?{k:k.k, ym:k.ym, st:Math.max(0,max), t:Date.now()}:null;
    scrollHost(top);
    // Ya en el tope no hay scroll que avise a la cabecera: se le avisa a mano.
    if(saltoForzadoRef.current && Math.abs(h.scrollTop-saltoForzadoRef.current.st)<=2) h.dispatchEvent(new Event("scroll"));
    afinaSalto(k, min);
    return true;
  };
  // El salto pendiente de `eligeCiclo`, ya con la lista del ciclo elegido.
  const resuelveSaltoCiclo=function(){
    if(!cicloPasRef.current){ saltoRef.current=null; scrollHost(0); return; }
    const L=mesesListaRef.current;
    if(L.newestK==null){ saltoRef.current=null; return; }
    /* El primer día de la lista está casi arriba: dejarlo justo bajo la cabecera encogida pediría
       menos scroll del que la encoge (`compact`, más de 40 px) y la fila se escondería. Con 41 px
       el día queda igual a la vista: lo que pasa bajo la cabecera es su margen de arriba. */
    if(saltaADia({k:L.newestK, ym:L.newestYm}, 41)) saltoRef.current=null;
  };
  const irAMes=useCallback(function(ym){
    const L=mesesListaRef.current, first=L.first[ym];
    if(!first || first.i===0){ scrollHost(0); return; }
    if(saltaADia(first)) return;
    saltoRef.current=first;
    setVisible(function(v){ return Math.max(v, first.i+CONFIG.PAGE_SIZE); });
  },[]);
  // En tableta, filtrar con un mes pasado elegido dejaba la lista en el mes en curso y la cifra de al lado en el otro.
  useEffect(function(){ if(anchoRef.current && mesSelRef.current && !catFilRef.current) irAMes(mesSelRef.current); },[sel,bankSel,bucketSel,q]);
  /* Cambiar de sección vuelve arriba del todo (SPEC §2.2) y vibra UN toque, el mismo del cambio
     de segmento de Plan (mcTickHaptic: respeta el «sin vibración» y no repite si el tirón ya ha
     sonado). Con el tirón ya se está arriba: no hay nada que mover. */
  // Cambiar de sección también quita el filtro de categoría (SPEC §2.2).
  const irASecc=useCallback(function(id){
    if(id===seccRef.current) return;
    mcTickHaptic();
    // En tableta solo cambia la columna de la izquierda: la lista se queda como y donde está.
    if(anchoRef.current){ setSecc(id); return; }
    const h=hostDe(); if(h && h.scrollTop>0) h.scrollTo({top:0, behavior:"auto"});
    setSecc(id); setCatFil(null);
  },[]);
  useTironSeccion(rootRef,{activo:!ancho, seg:secc, orden:GX_SECC,
    // El asa de ordenar, el buscador, los meses y el rango se quedan el dedo (`stopSwipe`).
    ignora:"[data-noswipe]",
    capa:function(id){ return seccElRef.current[id]; },
    alPasar:function(id){ setSecc(id); setCatFil(null); }});
  /* CATEGORÍAS → FILTRO (SPEC §5): tocar una categoría lleva a Movimientos con esa categoría y el
     mes que enseña Categorías, arriba del todo. Las categorías de la hoja de Filtros se sueltan:
     las dos a la vez podían dejar la lista vacía sin que la píldora dijera por qué. Sin vibración:
     es un toque normal; vibra la pulsación larga, que es la que abre el límite. */
  // `sub` (#817): undefined = la principal entera; "" = sin concretar; un id = esa sub.
  const filtraCat=useCallback(function(id,sub){
    const h=hostDe(); if(h && h.scrollTop>0) h.scrollTo({top:0, behavior:"auto"});
    setSel([]); setCatFil({id:id, sub:sub, ym:mesSelRef.current}); setSecc("movs");
  },[]);
  const quitaCatFil=useCallback(function(){ setCatFil(null); },[]);
  // En tableta el desglose sigue a la vista con su filtro puesto: tocar otra vez la misma lo suelta, como la categoría.
  const filtraSub=function(id,sub){ if(ancho && catFil && catFil.id===id && catFil.sub===sub) quitaCatFil(); else filtraCat(id,sub); };
  /* La fila de meses de Categorías y del filtro (fija, SPEC §2.1) CAMBIA el mes enseñado en vez de
     saltar en la lista; con filtro, la categoría se mantiene. El mes en curso se guarda como null. */
  const eligeMes=useCallback(function(ym){
    const v=ym===madridYmdParts(Date.now()).ym?null:ym;
    setMesSel(v);
    setCatFil(function(c){ return c&&c.ym!==v?{id:c.id, sub:c.sub, ym:v}:c; });
    // En tableta la lista de todos los meses está al lado: va al mes elegido.
    if(anchoRef.current && !catFilRef.current){ irAMes(ym); return; }
    const h=hostDe(); if(h && h.scrollTop>0) h.scrollTo({top:0, behavior:"auto"});
  },[]);
  /* La fila de ciclos CAMBIA el ciclo enseñado (lista, cifra y desglose a la vez); con filtro de
     categoría, se mantiene. El ciclo en curso se guarda como null. */
  const eligeCiclo=useCallback(function(key){
    const ms=+String(key).slice(1);
    /* En Movimientos, como la fila de Meses: la lista queda en el PRIMER día del ciclo tocado, bajo
       la cabecera encogida y con la fila a la vista (rechazo de la beta 4.26.173: «cuando le das un
       mes te lleva al principio del todo y se quita»). Arriba del todo la cabecera se despliega y
       la fila se esconde. El ciclo en curso sí vuelve arriba, como el mes en curso en Meses. La
       lista del ciclo nuevo aún no está pintada: el salto lo hace el efecto de abajo al montarse. */
    if(seccRef.current==="movs" && !catFilRef.current && !anchoRef.current){
      saltoRef.current={ciclo:ms};
      if(ms===cicloSelRef.current) resuelveSaltoCiclo();
      setCicloSel(ms);
      return;
    }
    setCicloSel(ms);
    const h=hostDe(); if(h && h.scrollTop>0) h.scrollTo({top:0, behavior:"auto"});
  },[]);
  /* PULSACIÓN LARGA = LÍMITE (decisión del dueño, tanda 3). Con el toque ya ocupado en filtrar, el
     límite de una categoría tiene dos entradas que abren la MISMA hoja: mantener pulsada su fila
     aquí y el chip junto a la píldora del filtro. Un toque de vibración (`mcTickHaptic`, respeta
     el «sin vibración»). Se anula si el dedo se mueve (es scroll o el tirón de sección) y el click
     que llega al soltar no filtra. Punteros y no `touch*`: el mismo código sirve con ratón. */
  const largaRef=useRef(null), largaHechaRef=useRef(0);
  const largaSuelta=function(){ const l=largaRef.current; if(l){ clearTimeout(l.timer); largaRef.current=null; } };
  useEffect(function(){ return largaSuelta; },[]);
  const editCatBudgetRef=useRef(null); editCatBudgetRef.current=editCatBudget;
  const catPulsa=function(id){
    return {
      onPointerDown:function(ev){
        if(ev.button>0) return;
        largaSuelta();
        const l={x:ev.clientX, y:ev.clientY, timer:0};
        l.timer=setTimeout(function(){
          if(largaRef.current!==l) return;
          largaRef.current=null; largaHechaRef.current=Date.now()+700;
          mcSinSeleccionHastaSoltar();
          mcTickHaptic(); editCatBudgetRef.current(id);
        },GX_LARGA_MS);
        largaRef.current=l;
      },
      onPointerMove:function(ev){ const l=largaRef.current; if(l && (Math.abs(ev.clientX-l.x)>10 || Math.abs(ev.clientY-l.y)>10)) largaSuelta(); },
      onPointerUp:largaSuelta, onPointerCancel:largaSuelta, onPointerLeave:largaSuelta,
      onContextMenu:function(ev){ ev.preventDefault(); },
      // La hoja se abre con el dedo aún puesto: al soltar, el click que fabrica el navegador caería
      // en su fondo y la cerraría en el acto («toque fuera»). Sin click, la hoja se queda.
      onTouchEnd:function(ev){ if(Date.now()<largaHechaRef.current && ev.cancelable) ev.preventDefault(); },
      onClick:function(){ if(Date.now()<largaHechaRef.current) return; filtraCat(id); }
    };
  };
  useLayoutEffect(function(){
    // La lista acaba de cambiar: la cabecera vuelve a buscar los días la próxima vez que mire.
    diasRef.current=null;
    if(saltoRef.current!=null && saltoRef.current.ciclo!=null) resuelveSaltoCiclo();
    else if(saltoRef.current!=null && saltaADia(saltoRef.current)) saltoRef.current=null;
  });
  const clearFilters=function(){
    setSel([]);
    setCatFil(null);
    setBucketSel([]);
    // Borrar filtros = volver a la preselección automática de gasto diario y al periodo de entrada.
    setBankSel(diarioEnts.slice());
    setPreset(presetDef);
    setCicloSel(null);
  };
  // Elegir periodo en Filtros (o «Restablecer») vuelve al ciclo en curso.
  /* Volver al ciclo en curso desde uno pasado (Filtros → periodo o Restablecer) es volver arriba,
     como al tocar el ciclo en curso en la fila. Si no, con una lista corta el scroll se quedaba en
     el tope de la del ciclo pasado y la cabecera hablaba del último día en vez del ciclo entero. */
  const ponPreset=useCallback(function(p){
    if(cicloSelRef.current!=null){ const h=hostDe(); if(h && h.scrollTop>0) h.scrollTo({top:0, behavior:"auto"}); }
    setCicloSel(null); setPreset(p);
  },[]);
  useEffect(function(){ if(preset!=="cycle") setCicloSel(null); },[preset]);

  // Resumen de filtros activos, para el botón "Filtros" (badge) y la línea de chips debajo.
  // Se calcula aquí (no memoizado: sel/bankSel son arrays cortos) porque lo usan dos sitios:
  // el botón junto al buscador y la línea de resumen + "Borrar filtros".
  // La preselección automática no cuenta como filtro puesto; «Todos» sí amplía la vista a mano.
  const bankSelIsDefault=sameEntList(bankSel, diarioEnts);
  const nCatSel=sel.length;
  const nBankSel=bankSelIsDefault?0:Math.max(1,bankSel.length);
  // El periodo vive en Filtros desde la v5: cuenta como filtro solo si no es el de entrada.
  const nPeriod=preset!==presetDef?1:0;
  const nFilters=nCatSel+nBankSel+bucketSel.length+nPeriod;
  const filterParts=[];
  if(nPeriod) filterParts.push(ancho&&preset==="months"&&mesSel?cab.etiquetaMes(mesSel):monthSummary.periodLabel);
  if(bucketSel.length===1) filterParts.push(t("g_bk_"+bucketSel[0]));
  else if(bucketSel.length>1) filterParts.push(bucketSel.length+" "+t("g_bk_title").toLowerCase());
  if(nCatSel===1) filterParts.push(filterSelLabel(sel[0], state.debts));
  else if(nCatSel>1) filterParts.push(nCatSel+" "+t("g_filters_cats"));
  if(!bankSelIsDefault){
    if(bankSel.length===0) filterParts.push(t("g_allbanks"));
    else if(bankSel.length===1){
      const b=bankSel[0];
      filterParts.push(b==="_manual"?t("g_bank_manual"):(entOf(b).label||b));
    } else filterParts.push(bankSel.length+" "+t("g_filters_banks"));
  }

  const simple=!!(state.settings&&state.settings.simpleMode);
  // Elegir categorías en la hoja suelta el filtro de la píldora: dos filtros de categoría a la vez
  // dejaban la lista vacía sin que se viera cuál sobraba.
  const setSelHoja=function(v){ setCatFil(null); setSel(v); };

  /* Lo que acompaña al periodo vive con él, en Filtros → Periodo (su sitio en el SPEC §7): la
     ayuda de Mi ciclo (QUÉ cobro ancla el ciclo; si el detectado no es el bueno, se corrige
     apuntando la nómina real como ingreso, o usando Rango…) y las fechas del Rango. Encima de la
     lista se apilaban con el desglose y «Actualizar gastos», y la lista dejaba de mandar
     (captura suya de la beta 4.26.164, 24/10). */
  const periodoExtra=preset==="cycle" ? (
    React.createElement("div",{className:"v4-cycle-box"+(cycleHelpOpen?"":" compacto"),"data-testid":"gastos-cycle-help"},
      React.createElement("div",{className:"v4-cycle-head"},
        React.createElement("div",{className:"v4-cycle-main"},
          React.createElement("strong",null,cycle?"📅 "+t("g_cycle"):t("g_cycle_none_t")),
          React.createElement("div",null,cycle
            ? tf("g_cycle_from",{d:cycle.start.toLocaleDateString(loc(),{day:'2-digit',month:'2-digit'}), x:gxCobroDeCiclo(cycle)})
            : t("g_cycle_fallback"))),
        React.createElement("button",{type:"button",className:"v4-chip",onClick:toggleCycleHelp,
          "aria-expanded":cycleHelpOpen,"aria-controls":cycleHelpOpen?"gastos-cycle-explanation":undefined},
          t(cycleHelpOpen?"g_cycle_help_hide":"g_cycle_help_show"))),
      cycleHelpOpen && React.createElement("div",{id:"gastos-cycle-explanation",className:"v4-cycle-explanation"},
        cycle ? t(cycleEnabled?"g_cycle_budget_hint":"g_cycle_filter_hint") : t("g_cycle_none")))
  ) : preset==="custom" ? (
    React.createElement("div",null,
      React.createElement("div",Object.assign({className:"range"},stopSwipe),
        React.createElement("button",{type:"button",className:"v4-chip"+(calPick==="from"?" on":""),onClick:function(){ setCalPick(calPick==="from"?null:"from"); }},
          range.from?fmtIsoCorto(range.from):t("g_custom")),
        React.createElement("span",null,"→"),
        React.createElement("button",{type:"button",className:"v4-chip"+(calPick==="to"?" on":""),onClick:function(){ setCalPick(calPick==="to"?null:"to"); }},
          range.to?fmtIsoCorto(range.to):t("g_custom"))
      ),
      calPick && React.createElement(McCal,{value:calPick==="from"?range.from:range.to, onPick:function(iso){
        setRange(function(r){ const n=Object.assign({},r); n[calPick]=iso; return n; });
        setCalPick(null);
      }}))
  ) : null;
  /* Las tres secciones viven montadas y solo se enseña una, escondidas como los segmentos de Plan
     (`content-visibility:hidden`, ver el porqué largo en PlanTab): volver a Movimientos no vuelve a
     montar cientos de filas, y el tirón mueve la capa activa como allí. */
  // Ni un gasto todavía (cuenta recién estrenada): sin cifra, sin buscador ni filtros, que no tienen nada que buscar.
  const vacia=!(state.expenses||[]).length;
  // En tableta y sin un gasto no hay dos zonas: solo el aviso, sin una lista de categorías a cero al lado.
  const seVe=function(id){ return ancho&&(id==="movs"||vacia)?id==="movs":seccVista===id; };
  const capa=function(id,hijo){
    return React.createElement("div",{key:id,className:"gx-secc","data-gx-secc":id,ref:function(el){ seccElRef.current[id]=el; },
      role:"tabpanel","aria-label":t(GX_SECC_TXT[id]),style:seVe(id)?null:GX_OCULTO,"aria-hidden":!seVe(id)}, hijo);
  };
  /* SUBCATEGORÍAS EN CATEGORÍAS (#817, mockup 2). Solo las principales con alguna sub puesta en el
     periodo: tocar su fila despliega el desglose (barra apilada + filas) en vez de filtrar; cada fila
     filtra por su sub y «Ver todos» por la principal. Sin subs puestas, la fila filtra como siempre. */
  const subsCats=useMemo(function(){ return subSpentByCat(stateDef,null,null,catsPeriod); },
    [lapidasDef,state.subcats,state.accounts,state.settings,state.fixed,state.oneoffs,state.reciboNo,catsPeriod,todayKey,madridDay]);
  const [catAbierta,setCatAbierta]=useState(null);
  const [catalogo,setCatalogo]=useState(false);
  const catsMax=catBreakdown.reduce(function(m,r){ return Math.max(m,r.spent); },0);
  /* En tableta la cabecera no sigue al día que pasa por la lista (están en columnas distintas): con un
     filtro, su cifra; sin él, la de Categorías o Suscripciones. */
  const cabAncho=function(){
    if(seccVista==="subs" || !(catFil||cifraFil)) return cabSecc;
    const d=!catFil&&!catsActual&&mesesLista.first[catsYm], top=d?cab.line(d.k,catsYm):cab.top;
    const meses=cab.ciclos||cab.mesesPres;
    return Object.assign({},cab,{top:top, line:function(){ return top; }, meses:meses, fijos:!!meses});
  };
  const cabVista=ancho?cabAncho():secc==="movs"?cab:cabSecc;
  /* La píldora del filtro (SPEC §4.1) y, a su lado, el chip del LÍMITE de esa categoría: la otra
     entrada a la misma hoja que la pulsación larga. Con límite y en el periodo en que manda (mes en
     curso o Mi ciclo) dice lo que queda, con la cifra de su fila en Categorías: el filtro la suma
     con la misma regla. En un mes cerrado solo dice el límite (no hay foto del límite pasado). */
  const filCat=catFil?catOf(catFil.id):null;
  const filLim=catFil?Number((state.categoryBudgets||{})[catFil.id])||0:0;
  const filYm=catFil&&preset==="months"?(catFil.ym||mad.ym):null;
  const filManda=!!catFil&&budgetApplies&&(!filYm||filYm===mad.ym);
  const filGastado=!cifraCat?0:filYm?((cifraCat.months[filYm]||{sp:0}).sp):cifraCat.tot.sp;
  const filQueda=+(filLim-filGastado).toFixed(2);
  const filFmt=function(x){ x=Math.abs(x); return x<1?eur(x):eur0(x); };
  const filLimTxt=!(filLim>0)?t("gv5_fil_lim_poner")
    : tf("gv5_fil_lim",{x:eur0(filLim)})+(filManda?" · "+tf(filQueda<0?"gv5_fil_pasado":"gv5_fil_quedan",{x:filFmt(filQueda)}):"");

  /* Con la fila de ciclos al bajar, la página tiene que poder bajar SIEMPRE lo justo para que salga:
     al empezar un ciclo hay tres gastos, no hay scroll y no habría forma de ir a un ciclo pasado
     (ver `.gx-root.gx-ciclos-al-bajar` en shell.html). */
  const ciclosAlBajar=!!(cabVista.ciclos && !cabVista.fijos);
  return React.createElement("div",{className:"v4-screen gx-root"+(ciclosAlBajar?" gx-ciclos-al-bajar":"")+(vacia?" gx-sin-gastos":""),ref:rootRef,"data-periodo":preset,"data-secc":secc,"data-edge-capture":"1"},
    // La columna de la izquierda en tableta; en el móvil el envoltorio no pinta caja (`display:contents`).
    React.createElement("div",{className:"gx-izq"},
    React.createElement(GastosCabecera,{rootRef:rootRef, cab:cabVista, meses:cabVista.meses, fijos:cabVista.fijos,
      onMes:cabVista.ciclos?eligeCiclo:cabVista.fijos?eligeMes:irAMes, mesesAria:cabVista.ciclos?"gv5_ciclos":"gv5_meses", stopSwipe:stopSwipe, diasRef:diasRef, saltoForzadoRef:saltoForzadoRef,
      ancho:ancho, secc:seccVista, onSecc:irASecc, nSubs:novelSubs.length, vacia:vacia,
      onInfo:secc==="subs"&&heavyOk?abreSubInfo:null}),
    /* CATEGORÍAS (SPEC §5): el desglose que antes iba encima de la lista. Sin barra del presupuesto
       arriba (el dueño, 26/10/2026: «quítala, no me gusta»): la cifra y la línea de estado de la
       cabecera ya dicen cuánto queda o cuánto te has pasado.
       Tocar una categoría filtra Movimientos por ella; mantenerla pulsada abre su límite (la otra
       puerta es el chip junto a la píldora del filtro). Ya no se pliega: el
       «es too much» de su pareja (10/9) era porque tapaba la lista, y aquí ya no tapa nada. */
    capa("cats", React.createElement("div",{className:"gx-cats","data-testid":"gastos-cats"},
      // Sin la pista no se adivina que tocar filtra y que mantener pulsado pone el límite.
      catBreakdown.length===0
        ? React.createElement("div",{className:"empty"},t("gv5_cats_vacio"))
        : React.createElement("div",{className:"gx-cats-lista"},catBreakdown.map(function(row){
            const cat=catOf(row.id);
            const lim=row.limit;
            const pct=lim>0?Math.min(100, row.spent/lim*100):0;
            const subsRow=subsCats[row.id], abierta=!!subsRow&&catAbierta===row.id;
            const pulsa=catPulsa(row.id);
            // En tableta la lista filtrada está al lado: la fila que manda va marcada y tocarla otra vez la suelta.
            const filtrada=ancho&&!!catFil&&catFil.id===row.id;
            if(filtrada) pulsa.onClick=function(){ if(Date.now()<largaHechaRef.current) return; quitaCatFil(); };
            if(subsRow) pulsa.onClick=function(){ if(Date.now()<largaHechaRef.current) return; setCatAbierta(function(a){ return a===row.id?null:row.id; }); };
            const fila=React.createElement("button",Object.assign({key:"f",type:"button",className:"v4-gastos-cat gx-cat"+(filtrada?" sel":""),
                "data-cat":row.id,"aria-pressed":ancho&&!subsRow?filtrada:undefined,"aria-expanded":subsRow?abierta:undefined},pulsa),
              React.createElement("span",{className:"gx-cat-ic","aria-hidden":true,style:{background:(cat.color||"#6CC688")+"22",color:cat.color}},cat.icon||""),
              React.createElement("span",{className:"gx-cat-txt"},
                React.createElement("span",{className:"v4-gastos-cat-row"},
                  React.createElement("span",{className:"v4-gastos-cat-name"}, catName(row.id)),
                  React.createElement("span",{className:"v4-gastos-cat-amt num"}, eur(row.spent))),
                lim>0
                  ? React.createElement(React.Fragment,null,
                      React.createElement("span",{className:"v4-gastos-cat-hint"}, tf("v4_gastos_cat_limit",{x:eur0(lim)})),
                      React.createElement("span",{className:"bar",role:"progressbar","aria-valuemin":0,"aria-valuemax":lim,"aria-valuenow":row.spent},
                        React.createElement("i",{style:{width:pct+"%",background:cat.color||"var(--mint)"}})))
                  // Sin límite, la barra es relativa a la categoría que más lleva: solo compara.
                  : React.createElement("span",{className:"gx-cat-rel","aria-hidden":true},
                      React.createElement("i",{style:{width:(catsMax>0?row.spent/catsMax*100:0)+"%",background:cat.color||"var(--mint)"}}))));
            if(!subsRow) return React.createElement(React.Fragment,{key:row.id},fila);
            return React.createElement(React.Fragment,{key:row.id},fila,
              React.createElement(GxCatSubs,{id:row.id,color:cat.color||"#6CC688",subs:subsRow,abierta:abierta,onFiltra:filtraSub}));
          })),
      // #860: el catálogo entero, también las que no tienen gasto en el periodo.
      React.createElement("button",{type:"button",className:"gx-cats-todas","data-testid":"gastos-cats-todas",
        onClick:function(){ setCatalogo(true); }},t("f_cat_all_title")+" ›"))),
    /* SUSCRIPCIONES (SPEC §6): bandeja de las que piden decisión (activas, sin pasar a Recibos, sin
       descartar ni dar de baja), una tarjeta por cada una y su ficha al tocarla. Vacía, lo dice en
       vez de dejar la sección en blanco. Mientras la detección no ha corrido (`heavyOk`, se
       difiere a propósito) no se afirma nada. */
    capa("subs", React.createElement("div",{className:"gx-subs","data-testid":"gastos-subs"},
      !heavyOk ? null
      : novelSubs.length
        ? React.createElement("div",{className:"gx-subs-lista"},
            novelSubs.map(function(sp){ return React.createElement(GxSubTarjeta,{key:sp.key,sp:sp,vuelve:!!subsBaja&&subsBaja[sp.key]!=null,onOpen:abreSub,l10n:l10nKey}); }))
        : React.createElement("div",{className:"gx-vacio"},
            React.createElement("div",{className:"gx-vacio-ic","aria-hidden":true},"✓"),
            React.createElement("div",{className:"gx-vacio-t serif"},t("gv5_subs_ok_t")),
            React.createElement("div",{className:"gx-vacio-d"},t("gv5_subs_ok_d")))))),
    capa("movs", React.createElement(React.Fragment,null,
      !vacia && React.createElement("div",{className:"filters"},
        // Filtros vive PEGADO al buscador (2026-08-05): los dos acotan la misma lista de abajo,
        // así que van en la misma fila — antes el botón quedaba solo, en su propia línea entre el
        // buscador y "Sincronizar", sin pertenecer claramente a ninguno de los dos (feedback: «se
        // queda raro en medio»). Sincronizar es una acción de red (trae datos nuevos), no de
        // filtrado: va aparte, al pie de la lista (tanda 2).
        React.createElement("div",{style:{display:"flex",gap:8,marginBottom:9}},
          React.createElement("div",Object.assign({className:"searchbar",style:{flex:1,minWidth:0,marginBottom:0}},GX_BUSCA_DEDO),
            // Lupa de línea, la de «Tus recibos»: el 🔍 de color era el único emoji del cromo de Gastos (237, P2-7).
            React.createElement("svg",{className:"searchbar-ic",width:16,height:16,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round","aria-hidden":"true"},
              React.createElement("circle",{cx:11,cy:11,r:7}),React.createElement("path",{d:"M20 20l-3.5-3.5"})),
            React.createElement("input",{className:"searchbar-in",type:"search",placeholder:t("g_search"),value:q,onChange:e=>setQ(e.target.value)}),
            q && React.createElement("button",{className:"searchbar-x",onClick:()=>setQ(""),title:"×"},"✕")
          ),
          React.createElement("button",{type:"button",className:"gx-filter-btn"+(nFilters?" on":""),onClick:function(){ setFilterOpen(true); },title:t("g_filters"),
            "aria-label":t("g_filters"),"aria-expanded":filterOpen,"data-testid":"gastos-filtros"},
            React.createElement("svg",{"aria-hidden":true,width:22,height:22,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",strokeLinejoin:"round"},
              React.createElement("path",{d:"M4 7h4m4 0h8M4 17h8m4 0h4"}),
              React.createElement("circle",{cx:10,cy:7,r:2}),
              React.createElement("circle",{cx:14,cy:17,r:2})),
            nFilters>0 && React.createElement("span",{className:"gx-sec-globo num","aria-hidden":true,"data-testid":"gastos-filtros-globo"},nFilters))
        ),
        // Resumen de los filtros activos (categorías/bancos) + botón para quitarlos. El botón que
        // ABRE el sheet ya no vive aquí: se movió junto al buscador (ver arriba).
        nFilters>0 && React.createElement("div",{style:{display:"flex",flexWrap:"wrap",gap:8,alignItems:"center",marginTop:2}},
          React.createElement("span",{style:{fontSize:12.5,color:"var(--muted)",lineHeight:1.35,flex:"1 1 120px"}}, filterParts.join(" · ")),
          React.createElement("button",{type:"button",className:"v4-chip",onClick:clearFilters,style:{padding:"8px 12px"}}, t("g_filters_clear"))
        ),
        catFil && React.createElement("div",{className:"gx-fil","data-testid":"gastos-filtro-cat"},
          React.createElement("button",{type:"button",className:"gx-fil-pil","data-cat":catFil.id,onClick:quitaCatFil,
              "aria-label":tf("gv5_fil_quitar",{x:catName(catFil.id)}),
              style:{background:(filCat.color||"#6CC688")+"26",borderColor:(filCat.color||"#6CC688")+"66",color:filCat.color}},
            React.createElement("span",{className:"gx-fil-pil-t"},catName(catFil.id)+(catFil.sub!==undefined?" › "+(catFil.sub?subName(catFil.sub):t("sub_none")):"")+" · "+(filYm?cab.etiquetaMes(filYm):monthSummary.periodLabel)),
            React.createElement("span",{className:"gx-fil-x","aria-hidden":true},"✕")),
          React.createElement("button",{type:"button",className:"v4-chip gx-fil-lim"+(filManda&&filLim>0&&filQueda<0?" sobre":""),"data-testid":"gastos-filtro-limite",
            onClick:function(){ editCatBudget(catFil.id); }},filLimTxt))
      ),
      // Encima de la lista porque es justo lo que falta en ella: gastos de TR que no entraron
      // (feedback 2026-11-30). Inicio no se toca; aquí es donde se echa de menos el apunte.
      React.createElement(AvisoTrSordo,{expenses:state.expenses}),
      nomPreg.length>0&&React.createElement(NominaPregunta,{key:nominaPreguntaClave(nomPreg[0]),q:nomPreg[0],state:state,onDice:diceNomina}),
      React.createElement(GastosLista,{filtered:filtered, visible:visible, state:state, cifra:cifraCat||cifraFil||cifra, mode:cifraCat?"split":cifraFil?"net":monthSummary.mode,
        q:q, sel:sel, bucketSel:bucketSel, bankSelIsDefault:bankSelIsDefault, preset:preset, hayHistorico:(expensesDef||[]).length>0, vacia:vacia,
        openDetail:openDetail, reordenRefCb:reordenRefCb,
        onGoPlan:onGoPlan, onGoInversiones:onGoInversiones, simple:simple, l10nKey:l10nKey, sentinelRefCb:sentinelRefCb}))),
    /* Movimientos acaba en «Hasta aquí», sin pie: el último día ya no necesita una pantalla vacía
       debajo para llegar a la cabecera (lo resuelve la raya de `GastosCabecera` al final de la
       lista). Ese hueco, con el borde de la última tarjeta asomando bajo la cabecera, era el
       «sigue habiendo esto al final» (25/10/2026). */
    React.createElement(GxSubFicha,{f:subFicha, onClose:cierraSub, onRecibos:subARecibos, onBaja:subBaja, onNo:subNo}),
    React.createElement(GxSubInfo,{open:subInfo, onClose:cierraSubInfo}),
    React.createElement(GxCatalogo,{open:catalogo, onClose:function(){ setCatalogo(false); }, onFiltra:filtraCat}),
    React.createElement(GastosFilterSheet,{
      open:filterOpen, onClose:function(){ setFilterOpen(false); },
      sel:sel, setSel:setSelHoja, bankSel:bankSel, setBankSel:setBankSel,
      bucketSel:bucketSel, setBucketSel:setBucketSel,
      bankOpts:bankOpts, diarioEnts:diarioEnts, debts:state.debts,
      preset:preset, setPreset:ponPreset, presetDef:presetDef, periodoExtra:periodoExtra,
      masGastadas:masGastadas, nVer:filtered.length, lastSync:state.lastSync, conHogar:!!state.convivencia
    }),
    React.createElement(ExpenseDetailSheet,{
      exp:detailId?(state.expenses||[]).find(function(e){ return e.id===detailId; }):null,
      editExp:editExp, setEditExp:setEditExp,
      // Cerrar también guarda el último dígito del teclado. Borrar pasa `true` para no resucitar
      // el gasto con un guardado tardío en el mismo lote de React.
      onClose:function(skipSave){
        const ex=(state.expenses||[]).find(function(e){ return e.id===detailId; });
        if(!skipSave && ex && editExp) saveEdit(ex);
        setDetailId(null); setEditExp(null);
      },
      setSub:setSub,
      setCat:setCat, setCuota:setCuota, setMeta:setMeta, setReceipt:setReceipt, cambiaReciboAuto:cambiaReciboAuto, quitarRecibo:quitarRecibo, setCardFlag:setCardFlag, setBank:setBank, delExpense:delExpense, saveEdit:saveEdit, saveNote:saveNote,
      resolveDup:resolveDup, separarGemelo:separarGemelo, recognizeWithdrawal:recognizeWithdrawal, withdrawalStatus:withdrawalStatus,confirmMonthlyInvestment:confirmMonthlyInvestment,monthlyStatus:monthlyStatus,
      recognizeOwnTransfer:recognizeOwnTransfer,ownTransferStatus:ownTransferStatus[state._historyOwner+"|"+detailId]||null,
      setIncomeTransfer:setIncomeTransfer,incomeTransferStatus:incomeTransferStatus[state._historyOwner+"|"+detailId]||null,
      sourceActionStatus:sourceActionStatus[state._historyOwner+"|"+detailId],refreshSourceAction:function(){
        if(!onRefreshExpenses)return Promise.reject(new Error("refresh unavailable"));
        const owner=withdrawalState.current._historyOwner,key=owner+"|"+detailId,attempt=sourceActionStatus[key];
        return onRefreshExpenses().then(function(){if(sourceActionMounted.current&&withdrawalState.current._historyOwner===owner)setSourceActionStatus(function(current){
          if(!attempt||current[key]!==attempt||attempt.status==="pending")return current;
          const next=Object.assign({},current);delete next[key];return next;
        });});
      },
      showToast:showToast, state:state, noEsTraspaso:noEsTraspaso, deshaceNomina:deshaceNomina, setApp:set
    }),
    undoNomina && !undoDelete && ReactDOM.createPortal(
      React.createElement("div",{className:"v4-undo-toast",role:"status","data-testid":"nomina-undo"},
        React.createElement("span",null,undoNomina.msg),
        React.createElement("button",{type:"button",onClick:function(){ deshaceNomina(undoNomina.e); }},t("f_undo"))),document.body),
    undoDelete && ReactDOM.createPortal(
      React.createElement("div",{className:"v4-undo-toast",role:"status","data-testid":"expense-undo"},
        React.createElement("span",null,t(undoDelete.paired?"g_auto_deleted":"f_undo_deleted")),
        React.createElement("button",{type:"button",onClick:undoLastDelete},t("f_undo"))),document.body)
  );
}

// Qué se le está preguntando y qué respuestas había: si algo de esto cambia, es otra pregunta.
function nominaPreguntaClave(q){
  const ids=function(l){ return l.map(function(x){ return x.id; }).join(","); };
  return [q.tipo,q.e.id,ids(q.ns),ids(q.ss),q.g?q.g.cab.map(function(d){ return d.h; }).sort().join(","):""].join("|");
}
/* «POR REVISAR»: ¿ES LA MISMA NÓMINA? (23/12/2026). Encima de la lista, de una en una, con todos los apuntes de los que se habla
   a la vista. Si hay varias nóminas o varias salidas no se marca ninguna: elegir por él sería contestar por él. */
function NominaPregunta({q,state,onDice}){
  const tarde=q.tipo==="salida";
  const [n,setN]=useState(q.ns.length===1?q.ns[0]:null), [sal,setSal]=useState(q.ss.length===1?q.ss[0]:null);
  const fila=function(x,elegida,elige){
    const ent=expenseBankOf(x), cta=ownTransferAccount(state,x), entra=x.amount<0;
    const nombre=cta&&String(cta.name||"").trim(), banco=entOf(ent).label||"";
    const dentro=[React.createElement(Mono,{key:"m",ent:ent,size:28}),
      React.createElement("span",{key:"t",className:"nq-t"},
        React.createElement("b",null,comercioVisto(x,state.merchantAlias)||"—"),
        React.createElement("small",null,[gxFecha(parseDate(x.date),"dia").replace(/,/g,""),banco,nombre!==banco?nombre:""].filter(Boolean).join(" · "))),
      React.createElement("span",{key:"i",className:"nq-i num"+(entra?" pos":"")},(entra?"+":"−")+eur(Math.abs(x.amount)))];
    return elige?React.createElement("button",{key:x.id,type:"button",role:"radio","aria-checked":elegida,"data-nq":x.id,className:"nq-f nq-elige"+(elegida?" on":""),onClick:function(){ elige(x); }},dentro)
      :React.createElement("div",{key:x.id,"data-nq":x.id,className:"nq-f"},dentro);
  };
  const grupo=function(rotulo,filas,elegida,elige){
    const varias=filas.length>1;
    return filas.length>0&&React.createElement("div",varias?{role:"radiogroup","aria-label":t(rotulo)}:null,
      React.createElement("div",{className:"nq-h"},t(rotulo)),
      filas.map(function(x){ return fila(x,elegida===x,varias?elige:null); }),
      varias&&elige===setSal&&!tarde&&React.createElement("button",{type:"button",role:"radio","aria-checked":elegida==="ninguna","data-testid":"nomina-ninguna",
        className:"nq-f nq-elige"+(elegida==="ninguna"?" on":""),onClick:function(){ setSal("ninguna"); }},t("nq_ninguna")));
  };
  const lista=!!n&&(!q.ss.length||!!sal);
  const si=function(){
    if(tarde) return onDice(q,{r:"si",n:n,s:sal,x:q.g.x},t("nq_ok_sal"));
    const no=sal==="ninguna";
    onDice(q,{r:"si",n:n,s:no?null:sal,x:no?q.ss:[]},t("nq_ok_si"));
  };
  const no=function(){
    if(tarde) return onDice(q,{r:"si",n:n,s:null,x:q.g.x.concat(q.ss)},t("nq_ok_sal_no"));
    onDice(q,{r:"no"},t("nq_ok_no"));
  };
  return React.createElement("section",{className:"v4-card nq","data-testid":"nomina-pregunta","data-tipo":q.conflicto?"conflicto":q.tipo,"aria-label":t("nq_t")},
    React.createElement("div",{className:"nq-k"},t("nq_t")),
    React.createElement("h3",null,t(tarde?"nq_q_sal":"nq_q")),
    q.conflicto&&React.createElement("p",{"data-testid":"nomina-conflicto"},t("nq_conf")),
    grupo("nq_h_e",[q.e]),
    grupo("nq_h_n",q.ns,n,setN),
    grupo("nq_h_s",q.ss,sal,setSal),
    React.createElement("div",{className:"nq-b"},
      React.createElement("button",{type:"button",className:"btn btn-primary","data-testid":"nomina-si",disabled:!lista,onClick:si},t(tarde?"nq_si_sal":"nq_si")),
      React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"nomina-no",onClick:no},t(tarde?"nq_no_sal":"nq_no"))));
}

/* Secciones de Gastos v5 en el orden del tirón (fijo: ver `useTironSeccion`) y su nombre. */
const GX_SECC=["movs","cats","subs"];
const GX_SECC_TXT={movs:"gv5_sec_movs", cats:"gv5_sec_cats", subs:"gv5_sec_subs"};
// Mismo escondite que los segmentos de Plan (ver el porqué medido en PlanTab).
const GX_OCULTO={height:0,overflow:"hidden",contentVisibility:"hidden",pointerEvents:"none"};
// Lo que hay que mantener pulsada una categoría para abrir su límite: más que un toque rápido
// (~100–200 ms) y antes de que Android ofrezca su menú (~500 ms), que de todas formas se anula.
const GX_LARGA_MS=450;
/* La hoja que abre una pulsación larga sale con el dedo AÚN PUESTO, y Android sigue con su gesto
   de mantener: seleccionaba el texto que quedaba bajo el dedo en la hoja recién abierta (el título
   «…restaurantes» en azul con sus asas) y sacaba «Copiar · Seleccionar todo» (vídeo suyo, 25/10).
   La hoja va en un portal, fuera de `.gx-root`, así que su `user-select:none` no la cubre. Hasta
   que se levanta el dedo (y un momento más, lo que tarda en llegar el menú) nada de la página se
   puede seleccionar (`html.mc-sin-sel`), ni empezar una selección ni abrir el menú contextual;
   los campos de texto vuelven a poder seleccionarse en cuanto se suelta. */
function mcSinSeleccionHastaSoltar(){
  const html=document.documentElement;
  const corta=function(ev){ if(ev.cancelable) ev.preventDefault(); };
  let hecho=false;
  const fin=function(){
    if(hecho) return; hecho=true;
    setTimeout(function(){
      html.classList.remove("mc-sin-sel");
      document.removeEventListener("selectstart",corta,true);
      document.removeEventListener("contextmenu",corta,true);
      try{ const s=window.getSelection&&window.getSelection(); if(s&&!s.isCollapsed) s.removeAllRanges(); }catch(e){}
    },400);
    document.removeEventListener("touchend",fin,true);
    document.removeEventListener("touchcancel",fin,true);
    document.removeEventListener("pointerup",fin,true);
    document.removeEventListener("pointercancel",fin,true);
  };
  html.classList.add("mc-sin-sel");
  document.addEventListener("selectstart",corta,true);
  document.addEventListener("contextmenu",corta,true);
  document.addEventListener("touchend",fin,true);
  document.addEventListener("touchcancel",fin,true);
  document.addEventListener("pointerup",fin,true);
  document.addEventListener("pointercancel",fin,true);
}
/* LA LISTA DE MOVIMIENTOS, EN SU PROPIO MEMO (Gastos v5, tanda 2, 24/10/2026). Cambiar de sección
   (Movimientos / Categorías / Suscripciones) es estado de Expenses, y sin esto cada cambio volvía a
   recorrer los días pintados (cajón, recibo y deuda de cada fila) y a construir la lista entera
   aunque no cambiara nada (AGENTS §7 bis). Todo lo que recibe es estable mientras no cambien los
   datos, los filtros o la tanda pintada: las callbacks van en `useCallback` y nada viaja como
   `Date`. Si añades una prop, que sea estable, o el memo queda de adorno. */
const GastosLista=React.memo(function GastosLista({filtered, visible, state, cifra, mode, q, sel, bucketSel, bankSelIsDefault, preset, hayHistorico, vacia,
    openDetail, reordenRefCb, onGoPlan, onGoInversiones, simple, l10nKey, sentinelRefCb}){
  const shown=filtered.slice(0,visible);
  /* A `MovRow` NUNCA un `Date` ni otro objeto nuevo por render (2026-07-27): `parseDate` devuelve
     `new Date(ms)` en cada llamada y, cuando la fecha viajaba como prop, el `React.memo` fallaba
     SIEMPRE y cualquier re-render de Gastos repintaba todas las filas (el perfilador la ponía como
     la función más cara saliendo de Deudas). Hoy la fila ya no pinta fecha (DIS-13) y solo recibe
     strings y booleanos. */
  /* Banco en la fila solo si en lo filtrado hay más de uno: con uno solo, «Sabadell» en cada
     tarjeta no distingue nada (DIS-13). Sobre `filtered` entero, no sobre lo pintado: que cargar
     otra tanda no haga aparecer el banco en las filas de arriba. */
  const variosBancos=useMemo(function(){
    let uno=null;
    for(let i=0;i<filtered.length;i++){
      const b=expenseBankOf(filtered[i]); if(!b) continue;
      if(uno===null) uno=b; else if(b!==uno) return true;
    }
    return false;
  },[filtered]);
  /* GASTOS v5 · LOS DÍAS (SPEC §4.2 y §4.4). Cada gasto en su tarjeta y, por día, los cargos del
     banco que pagan una cuota o van a una meta o a un bróker en UNA fila gris desplegable (los recibos, sueltos y
     atenuados desde el 26/10/2026): se siguen viendo (4.26.122:
     todo cargo del banco aparece) sin ocupar la lista. Buscando o filtrando por categoría no se
     agrupa: lo que has pedido ver no puede quedar plegado. Ninguna regla de qué cuenta cambia: el
     cajón es el mismo `expenseBucket` que pintaba «Recibo: X» y «ya cuenta en el Plan». */
  const agrupa=!q.trim() && !sel.length;
  const hoy=new Date();
  const hoyK=hoy.getFullYear()*10000+(hoy.getMonth()+1)*100+hoy.getDate();
  const ayer=new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate()-1);
  const ayerK=ayer.getFullYear()*10000+(ayer.getMonth()+1)*100+ayer.getDate();
  const dias=[]; let dia=null;
  shown.forEach(function(e){
    const f=gxFilaInfo(e, state, l10nKey), ms=f.ms, info=gastosDia(ms);
    if(!dia||dia.k!==info.k||dia.ym!==info.ym){ dia={k:info.k, ym:info.ym, ms:ms, rows:[], gris:[]}; dias.push(dia); }
    const bucket=f.bucket, gris=f.gris, l=f.l, recibo=f.recibo;
    // Los recibos NO se agrupan (decisión suya, 26/10/2026: «recibos grisáceo como está
    // comunidad»): con el mismo banco para gastos y recibos, plegarlos los escondía entre cargos
    // que sí tocan el día. Van como fila suelta atenuada, igual que un recibo de otro banco, y la
    // fila ya dice cuál es («Recibo: X»). Solo Deudas, Metas e Inversiones siguen en su bloque.
    if(agrupa && gxPlegada(gris)){
      let g=dia.gris.find(function(x){ return x.kind===gris; });
      if(!g){ g={kind:gris, items:[], total:0}; dia.gris.push(g); }
      g.items.push({e:e, ms:ms, sub:gris==="deuda"?(l||catName("deudas")):f.titulo?null:recibo, titulo:f.titulo});
      g.total+=Math.abs(e.amount||0);
      // Los traspasos van en los dos sentidos: sumar 1.550 que salen y 1.550 que entran daría
      // 3.100 € que no se han movido. El rótulo solo lleva cifra si todos van hacia el mismo lado.
      if((e.amount||0)<0) g.entra=true; else g.sale=true;
    } else dia.rows.push({e:e, ms:ms, l:l, bucket:bucket, recibo:recibo, titulo:f.titulo});
  });
  const etiquetaDia=function(d){
    if(d.k===hoyK) return t("g_today");
    if(d.k===ayerK) return t("g_yesterday");
    return gxDiaTexto(d.k, d.ms, hoy.getFullYear());
  };
  // Lo que cuenta ese día, con la misma regla que la cifra de arriba: sumados, dan la cifra.
  const totalDia=function(k,ym){
    const d=gastosDiaDe(cifra,k,ym);
    const v=d?gastosDiaValor(d,mode):null;
    if(v==null) return null;
    return (v<0?"+":"")+eur(Math.abs(v));
  };
  return (
    React.createElement("div",{className:"v4-gastos-list gx-list",ref:reordenRefCb,style:{marginTop:6}},
      React.createElement("div",{className:"v4-gastos-list-body"},
        shown.length===0
          ? (function(){
              // "No hay gastos aquí · cambia el filtro" asustaba a principio de mes/ciclo, cuando
              // lo normal es no haber gastado nada todavía: no falta nada, no hay que "cambiar
              // el filtro" (feedback 2026-08-01). Solo si hay histórico real en OTRO período y
              // no hay ningún filtro activo (búsqueda/categoría/banco) es "vacío por normal";
              // si además hay un filtro puesto, el mensaje de siempre sigue siendo el correcto.
              // bankSel igual a los de gasto diario cuenta como "sin filtro": es la
              // preselección automática (2026-08-17: todos los marcados, no solo el principal).
              const sinFiltros=!q.trim() && !sel.length && !bucketSel.length && bankSelIsDefault;
                            const esVacioNormal=sinFiltros && hayHistorico && preset==="cycle";
              // El texto decía «apunta uno» y no había por dónde (diseño 235, DIS-18): las dos
              // puertas debajo, las mismas que el + y que Cartera. Conectar, solo sin bancos.
              const sinBancos=!(state.obAccounts||[]).length;
              /* Sin un solo gasto no hay filtro que cambiar: una línea de qué saldrá aquí y Apuntar como
                 única acción llena. El banco ya lo pide Inicio; aquí queda como enlace (app vacía, 08/12/2026). */
              if(vacia) return React.createElement("div",{className:"empty","data-testid":"gastos-vacio","data-vacia":"1"},
                t("g_empty_new_d"),
                React.createElement("div",{className:"gx-vacio-acts",style:{flexDirection:"column",alignItems:"center"}},
                  React.createElement("button",{type:"button",className:"btn btn-primary","data-testid":"gastos-vacio-apuntar",
                    onClick:function(){ try{ window.dispatchEvent(new CustomEvent("mc-open-apuntar")); }catch(e){} }},t("g_empty_add")),
                  sinBancos && React.createElement("button",{type:"button",className:"link","data-testid":"gastos-vacio-banco",
                    onClick:abrirBancos},t("v4_noup_cta"))));
              return React.createElement("div",{className:"empty","data-testid":"gastos-vacio"},
                React.createElement("div",{className:"ttl"}, esVacioNormal?t("g_empty_period_t"):t("g_empty_t")),
                esVacioNormal?t("g_empty_period_d"):t("g_empty_d"),
                !esVacioNormal && React.createElement("div",{className:"gx-vacio-acts"},
                  React.createElement("button",{type:"button",className:"btn btn-primary","data-testid":"gastos-vacio-apuntar",
                    onClick:function(){ try{ window.dispatchEvent(new CustomEvent("mc-open-apuntar")); }catch(e){} }},t("g_empty_add")),
                  sinBancos && React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"gastos-vacio-banco",
                    onClick:abrirBancos},t("v4_noup_cta"))));
            })()
          : dias.map(function(d){
              const tot=totalDia(d.k,d.ym);
              /* Alto estimado del día para `content-visibility:auto` (ver `.gx-dia` en shell.html).
                 Los días que aún no se han pintado nunca ocupan esto; si la estimación fuese un
                 alto fijo y corto, la lista pesaría menos de lo que mide de verdad, el centinela
                 seguiría dentro de sus 2.000 px tras cada tanda y el observador —que solo avisa
                 al CAMBIAR— no volvería a pedir más (pasó al probarlo el 25/10: se quedaba en 132
                 filas). Con filas y grises contadas el error es de unos px por día. `auto` hace
                 que, una vez pintado, recuerde el alto real. */
              const altoEst=GX_DIA_CAB+d.rows.length*GX_FILA_ALTO+d.gris.length*GX_GRIS_ALTO;
              return React.createElement("section",{key:d.k+"|"+d.ym,className:"gx-dia","data-gx-day":d.k,"data-gx-ym":d.ym,
                  style:{containIntrinsicSize:"auto "+altoEst+"px"}},
                React.createElement("div",{className:"gx-dia-h"},
                  React.createElement("span",{className:"gx-dia-t"},etiquetaDia(d)),
                  tot && React.createElement("span",{className:"gx-dia-tot num","data-testid":"gastos-dia-total"},tot)),
                d.rows.map(function(g){
                  return React.createElement(MovRow,{key:g.e.id||g.ms, e:g.e, alias:comercioCodigo(g.e)?comercioVisto(g.e,state.merchantAlias):"", l:g.l, onOpen:openDetail, l10n:l10nKey,
                    bucket:g.bucket,recibo:g.recibo,titulo:g.titulo,conBanco:variosBancos,reordenable:d.rows.length>1});
                }),
                d.gris.slice().sort(function(a,b){ return GX_GRIS[a.kind].ord-GX_GRIS[b.kind].ord; }).map(function(g){
                  return React.createElement(GastosGris,{key:d.k+"|"+g.kind, g:g, alias:state.merchantAlias, onOpen:openDetail, onGoPlan:onGoPlan, onGoInversiones:onGoInversiones, simple:simple});
                }));
            }),
        // El colchón: lo que falta por pintar, estimado, para que un fling no se estrelle aquí.
        visible<filtered.length && React.createElement("div",{className:"sentinel",ref:sentinelRefCb,
          style:{height:30+Math.min(filtered.length-visible,GX_COLCHON_FILAS)*GX_FILA_ALTO}},t("g_loadmore")),
        // El final de la lista dice hasta dónde llega el histórico: sin esto no se sabe si no hay
        // más o si falta por cargar (SPEC §4, «Hasta aquí: 1 de agosto»).
        shown.length>0 && visible>=filtered.length && React.createElement("div",{className:"gx-fin"},
          tf("gv5_end",{d:new Date(dateMs(filtered[filtered.length-1].date)).toLocaleDateString(loc(),{day:"numeric",month:"long",year:"numeric"})}))
      )
    )
  );
});

/* Lo que la fila de meses sobresale por debajo de la caja de la cabecera cuando se encoge (px).
   Tiene que cuadrar con `.gx-head.compact.con-meses::before` y `.gx-meses` en shell.html. */
const GX_MESES_SOBRE=36;
/* Altos (px) con los que se estima un día de Movimientos antes de pintarlo: cabecera del día
   (padding 18 + título + 10 hasta el bloque), fila de dos líneas en el bloque del día (67, sin
   hueco: medido a 393 y 412; a 360 la que baja el banco mide 78) y franja gris cerrada (48 + 2 de
   borde + 6). Tienen que seguir a `.gx-dia`, `.gx-list .v4-mov` y `.gx-gris-h` en shell.html. */
const GX_DIA_CAB=54, GX_FILA_ALTO=68, GX_GRIS_ALTO=56;
/* Paginación de Movimientos (ver «LA PAGINACIÓN DE LA LISTA», punto 3): filas por tanda, a
   cuántos px del final de lo pintado se pide la siguiente y cuántas filas estimadas mide el
   colchón de debajo. Tandas pequeñas y pedidas con margen = cada pintado es corto y el fling
   nunca alcanza el borde; el colchón cubre un fling entero de los suyos (~8.000 px). */
const GX_TANDA=30, GX_ANTES=3000, GX_COLCHON_FILAS=80;
/* Lo de cada fila que solo depende del gasto, del estado y del idioma: el cajón, si va a una
   franja gris y sus etiquetas. Se guarda mientras no cambie el estado: antes, cada tanda nueva lo
   recalculaba para TODAS las filas ya pintadas (recibos, metas y deudas buscados en el estado),
   y el coste de bajar crecía con lo bajado. */
let _gxFilaCache={s:null, k:null, m:null};
/* Desglose de una principal por sus subs (#817): barra apilada y una fila por sub con importe y %.
   Se pliega con grid-rows (siempre montado, para animar); cerrado no se puede tabular. */
const GX_SUB_ALFA=["","cc","99","70","52"];
function GxCatSubs({id, color, subs, abierta, onFiltra}){
  const partes=subsOf(id).filter(function(k){ return subs[k]>0; }).map(function(k){ return {k:k, v:subs[k]}; })
    .sort(function(a,b){ return b.v-a.v; });
  if(subs[""]>0) partes.push({k:"", v:subs[""]});
  const tot=partes.reduce(function(m,p){ return m+p.v; },0)||1;
  const col=function(p,i){ return p.k===""?"var(--muted-2)":color+(i<GX_SUB_ALFA.length?GX_SUB_ALFA[i]:"40"); };
  const ti=abierta?undefined:-1;
  return React.createElement("div",{className:"gx-cat-subs"+(abierta?" open":""),"data-testid":"gastos-cat-subs-"+id,"aria-hidden":!abierta},
    React.createElement("div",{className:"gx-cat-subs-in"},
      React.createElement("span",{className:"gx-cat-subs-barra","aria-hidden":true},partes.map(function(p,i){
        return React.createElement("i",{key:p.k||"_",style:{width:(p.v/tot*100)+"%",background:col(p,i)}}); })),
      partes.map(function(p,i){
        return React.createElement("button",{key:p.k||"_",type:"button",className:"gx-cat-sub",tabIndex:ti,
            "data-testid":"gastos-cat-sub-"+(p.k||"none"),onClick:function(){ onFiltra(id,p.k); }},
          React.createElement("i",{className:"gx-cat-sub-dot","aria-hidden":true,style:{background:col(p,i)}}),
          React.createElement("span",{className:"gx-cat-sub-n"},p.k?subName(p.k):t("sub_none")),
          React.createElement("span",{className:"gx-cat-sub-v num"},eur(p.v)),
          React.createElement("small",{className:"gx-cat-sub-p"},Math.round(p.v/tot*100)+" %"));
      }),
      React.createElement("button",{type:"button",className:"gx-cat-subs-todo",tabIndex:ti,"data-testid":"gastos-cat-subs-todo-"+id,
        onClick:function(){ onFiltra(id); }},t("sub_ver_todo")+" ›")));
}
/* «Todas las categorías» (#860): el catálogo entero en la hoja de siempre (sube suave). Tocar una
   con subs la despliega como el desglose; una sub o «Ver todos» filtra Movimientos; sin subs,
   filtra directa. Solo lectura: no gestiona categorías. */
function GxCatalogo({open, onClose, onFiltra}){
  const swipe=useSheetSwipe(!!open,onClose), sobreTeclado=useHojaSobreTeclado(!!open);
  useBackClose(!!open,swipe.close);
  const [ab,setAb]=useState(null), [q,setQ]=useState("");
  useEffect(function(){ if(open) setQ(""); },[open]);
  const lista=useMemo(function(){ return catalogoCategorias(); },[]);
  if(!open) return null;
  const va=function(id,sub){ swipe.close(); onFiltra(id,sub); };
  return ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back v4-ficha-cat-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet v4-ficha-cat-sheet gx-catalogo"+(q.trim()?" buscando":""),style:sobreTeclado,"data-testid":"gastos-catalogo",ref:swipe.sheetRef,
        onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        React.createElement("div",{className:"v4-section-h"},
          React.createElement("span",{className:"serif",style:{fontSize:22,fontWeight:600}},t("f_cat_all_title")),
          React.createElement("button",{type:"button",className:"link","aria-label":t("au_close"),onClick:swipe.close},"✕")),
        React.createElement(CatBuscador,{q:q,onQ:setQ}),
        q.trim()?React.createElement(CatResultados,{q:q,ids:lista.map(function(c){ return c.id; }),onPick:va}):React.createElement("div",{className:"gx-cats-lista"},lista.map(function(c){
          const cat=catOf(c.id), hay=c.subs.length>0, abierta=ab===c.id, ti=abierta?undefined:-1;
          return React.createElement(React.Fragment,{key:c.id},
            React.createElement("button",{type:"button",className:"v4-gastos-cat gx-cat","data-cat":c.id,"aria-expanded":hay?abierta:undefined,
                onClick:function(){ if(hay) setAb(abierta?null:c.id); else va(c.id); }},
              React.createElement("span",{className:"gx-cat-ic","aria-hidden":true,style:{background:(cat.color||"#6CC688")+"22",color:cat.color}},cat.icon||""),
              React.createElement("span",{className:"gx-cat-txt"},
                React.createElement("span",{className:"v4-gastos-cat-row"},
                  React.createElement("span",{className:"v4-gastos-cat-name"},catName(c.id)),
                  hay?React.createElement("small",{className:"gx-catalogo-n"},c.subs.length):null))),
            hay&&React.createElement("div",{className:"gx-cat-subs"+(abierta?" open":""),"data-testid":"gastos-catalogo-subs-"+c.id,"aria-hidden":!abierta},
              React.createElement("div",{className:"gx-cat-subs-in"},
                c.subs.map(function(s){
                  return React.createElement("button",{key:s,type:"button",className:"gx-cat-sub",tabIndex:ti,"data-testid":"gastos-catalogo-sub-"+s,
                    onClick:function(){ va(c.id,s); }},React.createElement("span",{className:"gx-cat-sub-n"},subName(s)));
                }),
                React.createElement("button",{type:"button",className:"gx-cat-subs-todo",tabIndex:ti,onClick:function(){ va(c.id); }},t("sub_ver_todo")+" ›"))));
        })))),document.body);
}
function gxFilaInfo(e, s, l10n){
  const c=_gxFilaCache;
  if(c.s!==s || c.k!==l10n){ c.s=s; c.k=l10n; c.m=new WeakMap(); }
  let v=c.m.get(e);
  if(v) return v;
  const bucket=expenseBucket(e, s), gris=grisDeGasto(e, bucket, s);
  const l=e.debtId&&filterSelLabel("debt:"+e.debtId,s.debts)||subEtiqueta(e,s)||null;
  // En una aportación, la «etiqueta» es la meta (o el bróker): la fila suelta (buscando) y la gris dicen cuál.
  const recibo=dividendoReinvertido(e,s)?t("g_dividendo"):gris==="meta"?metaEtiqueta(s,e):gris==="inversion"?inversionEtiqueta(s,e):reciboEtiqueta(s,e);
  // El dividendo es el TÍTULO: el banco solo dice «Movimiento», y detrás de categoría y banco se cortaba a 360 px.
  // Con un nombre puesto por la persona manda ese nombre.
  const titulo=recibo&&recibo===t("g_dividendo")&&!(e.renamePending&&!e.renamePending.quarantined&&e.renamePending.merchant)&&/^movimiento$/i.test(comercioVisto(e,s.merchantAlias).trim())?recibo:null;
  v={ms:dateMs(e.date), bucket:bucket, gris:gris, l:l, recibo:recibo, titulo:titulo};
  c.m.set(e, v);
  return v;
}
/* `toLocaleDateString` con opciones monta un formateador NUEVO en cada llamada, y la lista lo
   pedía una vez por fila al pintarla: era lo más caro de cada tanda después de React. El
   formateador se guarda por idioma y formato; el texto sale idéntico (es la misma API). */
const GX_FECHA_OPC={dm:{day:"2-digit",month:"2-digit"}, dia:{weekday:"short",day:"numeric",month:"short"},
  "dia-anio":{weekday:"short",day:"numeric",month:"short",year:"numeric"}};
const _gxFechaFmt=new Map();
function gxFecha(d, tipo){
  const key=loc()+"|"+tipo;
  let f=_gxFechaFmt.get(key);
  if(!f){ f=new Intl.DateTimeFormat(loc(), GX_FECHA_OPC[tipo]); _gxFechaFmt.set(key, f); }
  return f.format(d);
}
/* «mié 30 sept»: el día escrito se pedía para cada día pintado en cada tanda. Solo depende del
   idioma, del día y de si es de otro año. */
const _gxDiaTextoCache=new Map();
function gxDiaTexto(k, ms, anioHoy){
  // `k` es AAAAMMDD del día del dispositivo: el año sale de ahí sin construir un `Date`.
  const otroAnio=Math.floor(k/10000)!==anioHoy, key=loc()+"|"+k+"|"+(otroAnio?1:0);
  let v=_gxDiaTextoCache.get(key);
  if(v!=null) return v;
  v=gxFecha(new Date(ms), otroAnio?"dia-anio":"dia").replace(/,/g,"");
  if(_gxDiaTextoCache.size>5000) _gxDiaTextoCache.clear();
  _gxDiaTextoCache.set(key, v);
  return v;
}
/* Sin fila de meses (Mi ciclo sin ciclos detectados, Rango, Todo) el fondo encogido se QUEDA DENTRO de la caja: la cifra
   y la línea suben al encogerse y lo que quedaba debajo era hueco. Rechazo suyo de la beta
   4.26.164 (24/10, Mi ciclo + balance): el fondo seguía bajando 36 px para unos meses que no
   existen y tapaba la lista con una franja vacía. Cuadra con `.gx-head.compact::before`. */
const GX_SIN_MESES_RECORTE=16;
/* Con la fila de meses FIJA (Categorías y filtro de categoría, SPEC §2.1) la fila va dentro de la
   caja, que crece lo que ella mide: no sobresale y no hay nada que sumar. */
/* Ciclos pasados que se buscan hacia atrás en Mi ciclo: un año, de sobra para mirar atrás sin
   recorrer el histórico entero en cada cambio. */
const GX_CICLOS_MAX=12;
// «31 ago»: el día corto de las líneas de la cabecera y del rango de los ciclos.
function gxDiaCorto(ms){ const d=new Date(ms); return d.getDate()+" "+monthShort(d.getMonth()).toLowerCase(); }
// El `zoom` de la letra en el body (ver `applyTextSize`): pasa de px del body a px de pantalla.
function gxZoom(){ const z=parseFloat(getComputedStyle(document.body).zoom); return z>0&&isFinite(z)?z:1; }
function gxRayaExtra(compact, conMeses, fijos){ return !compact||fijos?0:conMeses?GX_MESES_SOBRE:-GX_SIN_MESES_RECORTE; }
/* CABECERA DE GASTOS v5 (SPEC §2.1 y §3). Componente propio a propósito: la cifra cambia con el
   día que queda debajo al bajar, y ese cambio NO puede re-renderizar Expenses ni la lista
   (cientos de filas): el día visible es estado SOLO de esta cabecera. Encogerse es `transform` y
   `opacity` sobre una caja de alto fijo: bajar no recoloca nada de la lista. El scroll se lee en
   un `requestAnimationFrame` y el día se busca por bisección entre los encabezados ya pintados,
   así cada frame cuesta unas pocas lecturas aunque haya meses enteros cargados. */
function GastosCabecera({rootRef, cab, meses, fijos, onMes, mesesAria, stopSwipe, diasRef, saltoForzadoRef, ancho, secc, onSecc, nSubs, onInfo, vacia}){
  const [vista,setVista]=useState({k:null, ym:null, compact:false});
  const headRef=useRef(null), mesesRef=useRef(null), calcRef=useRef(null);
  // El cálculo vive en un efecto montado una vez: lee si hay meses por ref, no por cierre viejo.
  const conMesesRef=useRef(!!meses); conMesesRef.current=!!meses;
  const fijosRef=useRef(!!fijos); fijosRef.current=!!fijos;
  const anchoRef=useRef(!!ancho); anchoRef.current=!!ancho;
  useEffect(function(){
    const root=rootRef.current, host=root&&root.closest?root.closest(".page"):null;
    if(!host) return undefined;
    let raf=0;
    const calc=function(){
      raf=0;
      const head=headRef.current; if(!head) return;
      // En tableta la cabecera está al lado de la lista: ni se encoge ni sigue al día.
      if(anchoRef.current){ setVista(function(v){ return v.k==null&&!v.compact?v:{k:null, ym:null, compact:false}; }); return; }
      const compact=host.scrollTop>40;
      let els=diasRef.current;
      if(!els) els=diasRef.current=Array.prototype.slice.call(root.querySelectorAll("[data-gx-day]"));
      // Todo en px de pantalla, que es como mide `getBoundingClientRect`: lo que va en px del body
      // (lo que sobresale la fila, el scroll que queda) se pasa por el zoom de la letra.
      const z=gxZoom();
      let raya=head.getBoundingClientRect().bottom+gxRayaExtra(compact,conMesesRef.current,fijosRef.current)*z+1;
      /* AL FINAL DE LA LISTA los últimos días no pueden subir hasta la raya (debajo no hay nada que
         scrollear). Antes se les dejaba una pantalla vacía debajo para que subieran, y él lo vio
         como un fallo: el borde de la última tarjeta asomando bajo la cabecera y un hueco enorme
         (captura del 25/10/2026). Ahora, en el último tramo del scroll, la raya BAJA a la vez que
         sube la lista, y con todo bajado llega al último día: cada día sigue pasando por la
         cabecera una vez y en orden, sin hueco. Con la lista aún por cargar (centinela) no aplica. */
      if(els.length && !root.querySelector(".gx-list .sentinel")){
        const max=(host.scrollHeight-host.clientHeight)*z, quedan=Math.max(0,max-host.scrollTop*z);
        const falta=els[els.length-1].getBoundingClientRect().top-quedan-raya;
        const tramo=Math.min(falta,max);
        if(falta>0 && tramo>0 && quedan<tramo) raya+=falta*(1-quedan/tramo);
      }
      let lo=0, hi=els.length-1, at=-1;
      while(lo<=hi){ const mid=(lo+hi)>>1; if(els[mid].getBoundingClientRect().top<=raya){ at=mid; lo=mid+1; } else hi=mid-1; }
      let k=at>=0?+els[at].getAttribute("data-gx-day"):null, ym=at>=0?els[at].getAttribute("data-gx-ym"):null;
      // El salto a un mes del final (ver `saltaADia`): en el tope manda el día pedido. Se olvida al
      // salir del tope ya llegado, o si no llega (un dedo cortó el scroll suave).
      // Y también si ese día ya no está en la lista (otro ciclo, Restablecer): el scroll podía
      // seguir en el mismo tope y la cabecera se quedaba con un día de otra lista y su cifra a 0.
      const sf=saltoForzadoRef&&saltoForzadoRef.current;
      if(sf && !root.querySelector('[data-gx-day="'+sf.k+'"][data-gx-ym="'+sf.ym+'"]')) saltoForzadoRef.current=null;
      else if(sf){
        if(Math.abs(host.scrollTop-sf.st)<=2){ sf.llego=true; k=sf.k; ym=sf.ym; }
        else if(sf.llego || Date.now()-sf.t>1500) saltoForzadoRef.current=null;
      }
      setVista(function(v){ return v.k===k&&v.ym===ym&&v.compact===compact?v:{k:k, ym:ym, compact:compact}; });
    };
    calcRef.current=function(){ if(!raf) raf=requestAnimationFrame(calc); };
    host.addEventListener("scroll",calcRef.current,{passive:true});
    calc();
    return function(){ host.removeEventListener("scroll",calcRef.current); if(raf) cancelAnimationFrame(raf); };
  },[]);
  // Datos nuevos (un filtro, un gasto que entra): el día de debajo puede ser otro.
  useEffect(function(){ if(calcRef.current) calcRef.current(); },[cab,ancho]);
  const line=vista.k==null?cab.top:cab.line(vista.k, vista.ym);
  const ymSel=line.ym||(cab.top&&cab.top.ym);
  /* La pastilla del mes activo se DESLIZA (referencia del dueño, 20/10): una sola capa que se
     mueve con `transform` hasta el mes nuevo; su ancho se fija sin animar. Y la fila se desplaza
     sola para que el mes activo quede a la vista. */
  const [pasti,setPasti]=useState(null);
  useLayoutEffect(function(){
    const box=mesesRef.current; if(!box) return;
    const el=box.querySelector('[data-ym="'+ymSel+'"]'); if(!el) return;
    const x=el.offsetLeft, w=el.offsetWidth;
    setPasti(function(p){ return p&&p.x===x&&p.w===w?p:{x:x,w:w}; });
    if(vista.compact || fijos){
      const want=x-(box.clientWidth-w)/2;
      if(Math.abs(box.scrollLeft-want)>2) box.scrollTo({left:Math.max(0,want),behavior:mcReduced()?"auto":"smooth"});
    }
  },[ymSel, vista.compact, fijos, meses&&meses.length, l10nKeyOf()]);
  /* Fundido solo en el borde por el que queda tira (237, P2-6): «agosto» cortado contra el borde
     parecía un fallo. En el extremo no hay fundido, o apagaría la pastilla del mes en curso. Se
     escribe en el estilo, sin estado: deslizar la tira no repinta la cabecera. */
  const hayMeses=!!meses;
  useEffect(function(){
    const box=mesesRef.current; if(!box) return;
    const bordes=function(){
      const fin=box.scrollWidth-box.clientWidth-box.scrollLeft;
      box.style.setProperty("--gx-fi",box.scrollLeft>1?"40px":"0px");
      box.style.setProperty("--gx-fd",fin>1?"40px":"0px");
    };
    bordes();
    box.addEventListener("scroll",bordes,{passive:true});
    return function(){ box.removeEventListener("scroll",bordes); };
  },[hayMeses, meses&&meses.length]);
  const tone=line.tone?" gx-tone-"+line.tone:"";
  const mesesVis=vista.compact||!!fijos;
  // `data-gx-vista` (el día que manda en la cabecera) es para los e2e: al final de la lista ya no
  // se puede calcular a mano qué scroll pone un día debajo de la cabecera.
  return React.createElement("div",{className:"gx-head"+(vista.compact?" compact":"")+(meses?" con-meses":"")+(fijos?" meses-fijos":""),ref:headRef,
      "data-gx-vista":vista.k==null?"":vista.k+"|"+vista.ym},
    React.createElement("div",{className:"gx-titulo"},
      React.createElement("h1",{className:"v4-title serif"}, t("v4_gastos_title")),
      !vacia && React.createElement(GxSecciones,{ancho:ancho, secc:secc, onSecc:onSecc, nSubs:nSubs})),
    /* Sin un solo gasto, solo el título: «0,00 €» en grande y «700 € por debajo» celebraban no
       haber empezado, y los iconos de sección llevaban a pantallas vacías (app vacía, 08/12/2026). */
    !vacia && React.createElement(GxCifra,{n:line.n, favor:!!line.favor}),
    !vacia && React.createElement("div",{className:"gx-status"+(onInfo?" con-info":""),"data-testid":"gastos-estado"},
      line.hasta ? React.createElement(React.Fragment,null,React.createElement("span",{className:"gx-hasta"},line.hasta)," · ") : null,
      React.createElement("span",null,line.pre),
      line.tail ? React.createElement(React.Fragment,null," · ",React.createElement("span",{className:"gx-tail"+tone},line.tail)) : null,
      // La «i» de Suscripciones (SPEC §6.3), la misma que la de la gráfica de Inicio. La letra la
      // pone el CSS: así el texto de la línea de estado sigue siendo solo la frase.
      onInfo ? React.createElement("button",{type:"button",className:"v42-net-info gx-info","aria-label":t("gv5_sub_info"),"aria-haspopup":"dialog","data-testid":"subs-info",onClick:onInfo}) : null),
    // En balance la línea existe siempre (aunque vacía): la caja no cambia de alto al bajar.
    !vacia && cab.top.sub!=null && React.createElement("div",{className:"gx-status gx-status-sub","data-testid":"gastos-desglose"},line.sub||""),
    !vacia && meses && React.createElement("div",Object.assign({className:"gx-meses",ref:mesesRef,role:"group","aria-label":t(mesesAria||"gv5_meses"),"aria-hidden":!mesesVis,"data-testid":"gastos-meses"},stopSwipe),
      pasti && React.createElement("span",{className:"gx-mes-pasti","aria-hidden":true,style:{width:pasti.w,transform:"translateX("+pasti.x+"px)"}}),
      meses.map(function(m){
        const on=m.ym===ymSel;
        return React.createElement("button",{key:m.ym,type:"button",className:"gx-mes"+(on?" on":""),"data-ym":m.ym,"aria-pressed":on,
          tabIndex:mesesVis?0:-1,onClick:function(){ onMes(m.ym); }}, m.label);
      }))
  );
}
function l10nKeyOf(){ return CURLANG+"|"+DISP.sym; }
/* LOS TRES ICONOS DE SECCIÓN (SPEC §2.1): Movimientos (líneas), Categorías (barras) y
   Suscripciones (reloj con flecha = «se repite»), con el globito de las que esperan decisión.
   Son pestañas de verdad (`role="tab"`, `aria-selected`) y cada una dice su nombre: el icono solo
   no se entiende con un lector de pantalla. La 235 los cambió por un segmentado con texto debajo
   del título y el dueño pidió volver a los iconos de arriba (16/11: «no me gusta así»). */
const GX_SECC_ICO={
  movs:["M4 7h16M4 12h12M4 17h8"],
  cats:["M6 20v-6M12 20V4M18 20v-10"],
  subs:["M3.5 12a8.5 8.5 0 1 0 2.5-6","M3 3v4h4","M12 8v4l3 2"]
};
function GxSecciones({ancho, secc, onSecc, nSubs}){
  return React.createElement("div",{className:"gx-secciones",role:"tablist","aria-label":t("gv5_secciones")},
    GX_SECC.map(function(id){
      if(ancho&&id==="movs") return null;   // siempre a la vista, a la derecha
      const on=secc===id, globo=id==="subs"&&nSubs>0;
      return React.createElement("button",{key:id,type:"button",role:"tab","aria-selected":on,"data-gx-tab":id,
          className:"gx-sec"+(on?" on":""),"aria-label":t(GX_SECC_TXT[id])+(globo?" · "+tf("gv5_subs_globo",{n:nSubs}):""),
          onClick:function(){ onSecc(id); }},
        React.createElement("svg",{"aria-hidden":true,width:20,height:20,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",strokeLinejoin:"round"},
          GX_SECC_ICO[id].map(function(d){ return React.createElement("path",{key:d,d:d}); })),
        globo && React.createElement("span",{className:"gx-sec-globo num","aria-hidden":true,"data-testid":"gastos-subs-globo"},nSubs>99?"99+":nSubs));
    }));
}
/* LA CIFRA RUEDA POR DÍGITO (referencia del dueño, 20/10: «este es el nivel que aspiro de
   fluidez»). Cada dígito es una tira 0–9 que sube o baja con `translateY`, y si llega otro
   cambio a mitad, la transición sale desde donde está. Se alinea por la DERECHA para que las unidades no salten
   de casilla cuando el número gana una cifra. Con «reducir movimiento» cambia sin rodar.
   Fraunces no tiene cifras tabulares (el «1» mide dos tercios del «0»), así que cada casilla toma
   el avance de SU dígito, medido en em con la fuente servida; el −1px es el `letter-spacing` de
   `.gx-num`. El ancho solo cambia con el dígito y rueda a la vez que la tira. */
const GX_DIGITOS=["0","1","2","3","4","5","6","7","8","9"];
const GX_ANCHO=[.665,.452,.607,.557,.617,.578,.611,.520,.604,.613];
/* Por encima de esto no es dinero de una familia sino un dato roto: se enseña «—», nunca el número
   (con más movimientos llegó a ver cifras enormes en negativo y dejó la app, 21/11/2026). */
const GX_TOPE_CIFRA=1e7;
function gxCifraOk(x){ return typeof x==="number"&&isFinite(x)&&Math.abs(x)<=GX_TOPE_CIFRA; }
function gxConFavor(o,neto,texto){
  if(gxCifraOk(neto)&&Math.round(neto*100)<0){
    o.favor=true;
    if(!o.tail&&!o.hasta){ o.tail=texto; o.tone="mint"; }
  }
  return o;
}
function gxEur(x){ return gxCifraOk(x)?eur(x):"—"; }
function GxCifra({n, favor}){
  const ok=gxCifraOk(n);
  if(!ok) return React.createElement("div",{className:"gx-num num"},React.createElement("span",{"data-testid":"gastos-cifra"},"—"));
  const p=eurParts(n), ent=p.ent, dec=p.sep+p.dec;
  const celdas=function(txt, base){
    const out=[];
    for(let i=0;i<txt.length;i++){
      const ch=txt[i], pos=txt.length-i;   // posición desde la derecha: estable al crecer
      const dg=GX_DIGITOS.indexOf(ch);
      out.push(dg<0
        ? React.createElement("span",{key:base+"s"+pos+ch,className:"gx-sep"},ch)
        : React.createElement("span",{key:base+pos,className:"gx-dig",style:{width:"calc("+GX_ANCHO[dg]+"em - 1px)"}},
            React.createElement("span",{className:"gx-dig-tira",style:{transform:"translateY("+(-dg*10)+"%)"}},
              GX_DIGITOS.map(function(d){ return React.createElement("span",{key:d},d); }))));
    }
    return out;
  };
  // El texto entero va en un nodo oculto a la vista: es el que leen los lectores de pantalla (las
  // tiras de dígitos son `aria-hidden`) y el que comprueban los e2e.
  const signo=favor?"+":"", txt=signo+ent+dec+" "+p.sym;
  return React.createElement("div",{className:"gx-num num"},
    React.createElement("span",{className:"gx-num-txt","data-testid":"gastos-cifra"},txt),
    React.createElement("span",{className:"gx-num-ent","aria-hidden":true},signo?React.createElement("span",{key:"signo",className:"gx-sep"},signo):null,celdas(ent,"e")),
    React.createElement("span",{className:"gx-num-dec","aria-hidden":true},celdas(dec,"d")," "+p.sym));
}
/* FILA GRIS: los cargos de un día que pagan cuotas, van a una meta o a un bróker, o son traspasos (SPEC §4.4). Se
   ven, no suman al día ni a la cifra (ya cuentan en el Plan, o son dinero tuyo que cambia de sitio), y se despliegan con un solo toque
   de vibración. Cada cargo sigue abriendo su ficha: ahí viven «No es este recibo» y «no es la
   cuota», que no se pueden quedar sin camino por plegarlos. El estado de abierto es de la fila:
   abrir una no repinta la lista. */
// Orden en el día: Deudas y Metas, el mismo que los segmentos de Plan; Inversiones al final, que
// no es del Plan sino de Cartera (`cartera`: su enlace va a `onGoInversiones`). Los recibos no
// tienen bloque desde el 26/10/2026: van sueltos (ver `GastosLista`).
// Los traspasos, los últimos y sin enlace: son dinero tuyo entre tus cuentas y no viven en ningún
// sitio que abrir (petición del dueño, 31/10/2026: «abajo, plegados, como Deudas · no cuentan»).
const GX_GRIS={deuda:{lab:"v4_plan_deudas",seg:"deudas",ord:1}, meta:{lab:"v4_plan_metas",seg:"metas",ord:2},
  inversion:{lab:"tab_inv",cartera:true,ord:3}, traspaso:{lab:"gv5_traspasos",sinIr:true,ord:4}};
/* ¿Es un cargo que no suma al día (recibo, cuota, meta o inversión)? → su clase, o null. Los
   recibos dan "recibo" aunque ya no se agrupen: con filtro de categoría siguen fuera igual que
   antes. Sale del cajón (`expenseBucket`), así que no
   cambia qué cuenta: solo cómo se pinta. Las inversiones son el cajón «neutra» pero SOLO la
   categoría Inversión y solo lo que sale (25/10/2026): un traspaso entre cuentas propias o una
   cuota sin deuda no son inversiones, y el rótulo tiene que decir la verdad de lo que agrupa; y
   una venta o un rescate (entra dinero) no puede sumarse a un total de aportaciones. La venta
   sigue como tarjeta atenuada con su «no es un gasto»; el traspaso tiene su bloque (31/10/2026). */
function grisDeGasto(e, bucket, s){
  if(bucket==="recibo"||bucket==="deuda"||bucket==="meta") return bucket;
  if(bucket==="neutra" && e && e.category==="inversion" && (e.amount||0)>0) return "inversion";
  // El dividendo reinvertido no es un traspaso: la salida va con las inversiones y la entrada, suelta y atenuada, como una venta.
  if(bucket==="neutra" && e && dividendoReinvertido(e, s)) return (e.amount||0)>0?"inversion":null;
  // El traspaso, en los dos sentidos: las dos patas son el mismo dinero cambiando de cuenta.
  // Sin esa categoría en la fila también: la pareja reconocida al leer (`traspasoPropioDerivado`).
  // La aportación del hogar tampoco es un traspaso tuyo: va suelta, con su categoría (01/12/2026).
  if(bucket==="neutra" && e && e.category!=="inversion" && e.category!=="deudas" && !CAT_HOGAR_IN[e.category]) return "traspaso";
  return null;
}
/* ¿Va plegada en su bloque del día? Los recibos no (van sueltos desde el 26/10/2026). La usan la
   lista y los «Últimos movimientos» de Inicio: los dos tienen que dejar fuera lo mismo. */
function gxPlegada(gris){ return !!gris && gris!=="recibo"; }
/* El banco con el que filtra la lista de Gastos: lo apuntado sin banco va como "_manual". */
function gastosBancoFiltro(e){ return expenseBankOf(e)||"_manual"; }
/* «ÚLTIMOS MOVIMIENTOS» DE INICIO = LA LISTA DE GASTOS TAL COMO SE ABRE (31/10/2026). Le salían
   sus transferencias de Sabadell a MyInvestor y a Trade Republic: Inicio leía el histórico entero
   y Gastos arranca con los bancos del gasto diario. Mismo filtro de bancos (`expenseBankEnts`,
   vacío = todos), misma lápida y lo plegado en los bloques del día («… · no cuentan») fuera.
   Primero lo barato y la ordenación de la lista; el cajón solo se mira hasta tener `n`. */
function gastosDePortada(s, n){
  const ents=expenseBankEnts(s), bancos=ents.length?new Set(ents):null, del=expenseDeletedSet(s);
  const base=(s.expenses||[]).filter(function(e){
    return e && !e.autoGemelo && !expenseIsTombstoned(e,del) && (!bancos || bancos.has(gastosBancoFiltro(e)));
  });
  const orden=sortExpensesForDisplay(base, s), out=[];
  for(let i=0;i<orden.length && out.length<n;i++){
    if(!gxPlegada(grisDeGasto(orden[i], expenseBucket(orden[i], s), s))) out.push(orden[i]);
  }
  return out;
}
function GastosGris({g, alias, onOpen, onGoPlan, onGoInversiones, simple}){
  const [open,setOpen]=useState(false);
  const def=GX_GRIS[g.kind];
  const toggle=function(){ setOpen(function(o){ return !o; }); mcTickHaptic(); };
  // En modo sencillo Plan solo tiene Recibos: «Abrir en Plan · Deudas» llevaría a otro sitio. Y
  // Cartera no enseña inversiones: el enlace llevaría a un bloque que no está.
  const ir=def.sinIr?null:def.cartera?onGoInversiones:onGoPlan;
  // Con patas de ida y de vuelta el rótulo no lleva cifra (ver `GastosLista`); si todas entran, «+».
  const mixto=g.entra&&g.sale;
  const conPlan=!!ir && !simple;
  // Cuotas de UNA sola deuda: el enlace lleva a su tarjeta y no a lo alto de Deudas (28/10/2026).
  const unaDeuda=g.kind==="deuda"&&g.items.length&&g.items.every(function(it){ return it.e.debtId&&it.e.debtId===g.items[0].e.debtId; })?g.items[0].e.debtId:null;
  return React.createElement("div",{className:"gx-gris"+(open?" abierto":""),"data-gris":g.kind},
    React.createElement("button",{type:"button",className:"gx-gris-h","aria-expanded":open,onClick:toggle},
      React.createElement("span",{className:"gx-gris-dot gx-gris-dot-"+g.kind,"aria-hidden":true}),
      React.createElement("span",{className:"gx-gris-t"},tf("gv5_no_cuentan",{x:t(def.lab)})),
      !mixto&&React.createElement("span",{className:"gx-gris-amt num"},(g.entra?"+":"")+eur(g.total)),
      React.createElement("span",{className:"gx-gris-n num"},g.items.length)),
    React.createElement("div",{className:"gx-gris-body","aria-hidden":!open},
      React.createElement("div",{className:"gx-gris-inner"},
        g.items.map(function(it){
          const e=it.e, bk=expenseBankOf(e);
          const nombre=e.renamePending&&!e.renamePending.quarantined&&e.renamePending.merchant?e.renamePending.merchant:comercioVisto(e,alias);
          const fecha=new Date(it.ms).toLocaleDateString(loc(),{day:"2-digit",month:"2-digit"});
          return React.createElement("button",{key:e.id,type:"button",className:"gx-gris-it","data-gris-id":e.id,tabIndex:open?0:-1,onClick:function(){ onOpen(e); }},
            React.createElement("span",{className:"gx-gris-it-txt"},
              React.createElement("span",{className:"gx-gris-it-nm"},it.titulo||nombre||"—"),
              React.createElement("span",{className:"gx-gris-it-sub"},[it.sub,fecha,bk?(entOf(bk).label||entOf(bk).mono):null].filter(Boolean).join(" · "))),
            React.createElement("span",{className:"gx-gris-it-amt num"},((e.amount||0)<0?"+":"")+eur(Math.abs(e.amount||0))));
        }),
        conPlan && React.createElement("button",{type:"button",className:"gx-gris-plan",tabIndex:open?0:-1,onClick:function(){ ir(def.seg,unaDeuda); }},
          (def.cartera?t("gv5_cartera_open"):tf("gv5_plan_open",{x:t(def.lab)}))+" ›")))
  );
}

/* La hora de «Última sincronización» escucha la lectura de la nube por su cuenta (19/10/2026): una lectura sin
   cambios ya no reescribe `state.lastSync` (ver `mcSetLecturaNube`), y pasarla como prop de
   Expenses la reconstruiría entera en cada vuelta a primer plano, que es lo que se quitó.
   Desde que no hay botón (Gastos v5) es lo único que dice lo frescos que están los gastos. */
function SyncHora({lastSync}){
  const [leida,setLeida]=useState(0);
  useEffect(function(){ return mcOnLecturaNube(setLeida); },[]);
  const at=Math.max(lastSync||0, leida||0);
  return React.createElement("div",{className:"sync-note","data-testid":"gastos-lectura"},
    React.createElement("span",{className:"sync-dot"+(at?"":" idle")}),
    at?tf("g_lastsync",{d:new Date(at).toLocaleString(loc(),{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}):t("g_nosync"));
}

/* ── PULSACIÓN LARGA PARA ORDENAR LOS MOVIMIENTOS DE UN DÍA (15/11/2026) ──
   Mantener ~450 ms levanta la fila (vibra, crece, sombra y brillo del tema, el resto del día se
   apaga); la fila sigue al dedo con un leve balanceo, las demás se apartan con muelles y al soltar
   aterriza con un rebote en su hueco. Decisiones que no se ven leyendo el código:
   · CERO setState hasta que todo está quieto. El asa anterior repintaba la lista entera al tocar y
     al soltar, y con 670 filas bajadas eran 100-150 ms por frame a CPU ×6 (A/B lag-gastos-r3).
     Aquí se lee el layout UNA vez, al levantar, y cada frame solo escribe `transform`.
   · Listeners NATIVOS en la lista, no `onTouch*` de React: el carrusel escucha en `.viewport` con
     listener nativo y React reparte desde la raíz, o sea DESPUÉS. Solo uno nativo dentro de la
     lista llega antes y puede quedarse el dedo con `stopPropagation`.
   · Mientras se espera no se reclama NADA: si el dedo se mueve más de GX_HOLD_TOL px la espera se
     suelta y el dedo sigue siendo del scroll o del carrusel. Así no puede volver el rechazo de la
     beta 4.26.173 (deslizar hacia Plan empezando en el borde derecho de una fila): ninguna zona de
     la fila se queda el dedo antes de tiempo.
   · Se guarda al ACABAR el aterrizaje, no al soltar, y con `flushSync`: React mueve los nodos justo
     al sitio donde ya se ven y en el mismo frame se quitan los transform, sin salto. Guardar al
     soltar metía el render de la lista en el primer frame del rebote. */
const GX_HOLD_MS=450;   // lo que pidió: «mantener»; más corto se confunde con un toque lento
const GX_HOLD_TOL=8;    // px de temblor tolerados esperando; por debajo de GEST_LEAD (12), así ni el
                        // carrusel ni el scroll han decidido nada cuando la espera se suelta
const GX_BORDE=72;      // px junto al borde visible donde empieza el auto-scroll
// Muelle amortiguado (Euler semi-implícito): estable con el dt de un frame a 30-120 Hz.
function gxMuelle(m,k,c,dt){ m.v+=(-k*(m.p-m.to)-c*m.v)*dt; m.p+=m.v*dt; }
function gxQuieto(m,tol){ return Math.abs(m.p-m.to)<tol && Math.abs(m.v)<tol*10; }
function gxReorden(lista, op){
  let g=null, raf=0;
  const html=document.documentElement;
  // Sin menú del sistema mientras el dedo esté puesto en una fila (Android lo abre al mantener).
  const sinMenu=function(ev){ if(g&&g.fase!=="aterriza") ev.preventDefault(); };
  const limpia=function(gg){
    cancelAnimationFrame(raf); raf=0;
    if(!gg.R) return;
    gg.R.forEach(function(r){ r.el.style.transform=""; });
    gg.row.classList.remove("gx-alza","gx-aterriza");
    gg.sec.classList.remove("gx-reorden","gx-suelta");
    document.removeEventListener("visibilitychange",corta);
  };
  // La app se va a segundo plano con el dedo puesto: no llega ni touchend. Todo a su sitio, sin guardar.
  const corta=function(){ if(g){ const gg=g; g=null; if(gg.timer) clearTimeout(gg.timer); limpia(gg); } };
  const fin=function(){
    const gg=g; g=null; raf=0;
    const desde=gg.R[gg.from].id, hasta=gg.R[gg.to].id;
    op.calla();
    if(desde!==hasta){
      ReactDOM.flushSync(function(){ op.alSoltar(desde,hasta); });
    }
    limpia(gg);
  };
  // Dónde acaba la fila arrastrada si se suelta ahora: alineada por arriba o por abajo con la que ocupa.
  const destino=function(gg){
    const a=gg.R[gg.from], b=gg.R[gg.to];
    return gg.to>gg.from?b.top+b.h-a.top-a.h:b.top-a.top;
  };
  const frame=function(ts){
    raf=0;
    if(!g||!g.R) return;
    const dt=g.tPrev?Math.min(0.034,Math.max(0.004,(ts-g.tPrev)/1000)):1/60;
    g.tPrev=ts;
    // Si el dedo se para, su velocidad se apaga sola: la fila deja de inclinarse y solo flota.
    g.vy*=Math.exp(-dt*9);
    const R=g.R, yo=R[g.from], ult=R[R.length-1], red=g.reduce;
    if(g.fase==="arrastre"){
      // Auto-scroll: solo mientras quede día por enseñar hacia ese lado (el orden no sale del día).
      let v=0;
      if(g.y<g.arriba+GX_BORDE && R[0].top-g.st<g.arriba-2) v=-Math.pow(Math.min(1,(g.arriba+GX_BORDE-g.y)/GX_BORDE),2)*1100;
      else if(g.y>g.abajo-GX_BORDE && ult.top+ult.h-g.st>g.abajo+2) v=Math.pow(Math.min(1,(g.y-g.abajo+GX_BORDE)/GX_BORDE),2)*1100;
      if(v){
        const st=Math.max(0,Math.min(g.stMax,g.st+v*dt));
        if(st!==g.st){ g.st=st; g.host.scrollTop=st; }
      }
      const min=R[0].top-yo.top, max=ult.top+ult.h-yo.top-yo.h;
      let dy=(g.y+g.st)-(g.yA+g.stA);
      // Pasado el primer o el último hueco del día la fila cede a un tercio: se nota el tope sin golpe seco.
      if(dy<min) dy=min+(dy-min)/3; else if(dy>max) dy=max+(dy-max)/3;
      g.ym.p=dy; g.ym.v=g.vy;
      const c=yo.top+dy+yo.h/2;
      let to=g.from;
      for(let i=g.from+1;i<R.length;i++) if(c>R[i].top+R[i].h/2) to=i;
      for(let i=g.from-1;i>=0;i--) if(c<R[i].top+R[i].h/2) to=i;
      if(to!==g.to){
        g.to=to;
        const paso=yo.h+g.gap;
        R.forEach(function(r,i){
          r.m.to=(to>g.from&&i>g.from&&i<=to)?-paso:(to<g.from&&i>=to&&i<g.from)?paso:0;
        });
      }
      g.rot.to=red?0:Math.max(-3,Math.min(3,g.vy/1500*2.6));
    } else {
      gxMuelle(g.ym,red?900:340,red?60:19,dt);
    }
    gxMuelle(g.sc,red?900:430,red?60:21,dt);
    gxMuelle(g.rot,170,8.5,dt);
    let quietos=gxQuieto(g.ym,0.4)&&gxQuieto(g.sc,0.002)&&gxQuieto(g.rot,0.05);
    R.forEach(function(r){
      if(r===yo) return;
      gxMuelle(r.m,red?900:520,red?60:32,dt);
      if(!gxQuieto(r.m,0.4)) quietos=false;
      const s=Math.abs(r.m.p)<0.05&&r.m.to===0?"":"translate3d(0,"+r.m.p.toFixed(2)+"px,0)";
      if(s!==r.s){ r.s=s; r.el.style.transform=s; }
    });
    // Un vaivén lento mientras flota, para que no parezca pegado al dedo con cola.
    const vaiven=red||g.fase!=="arrastre"?0:Math.sin((ts-g.t0)/1000*2.6)*0.45;
    yo.el.style.transform="translate3d(0,"+g.ym.p.toFixed(2)+"px,0) rotate("+(g.rot.p+vaiven).toFixed(3)+"deg) scale("+g.sc.p.toFixed(4)+")";
    if(g.fase==="aterriza" && (quietos || ts-g.tSuelta>1200)){ fin(); return; }
    raf=requestAnimationFrame(frame);
  };
  const levanta=function(){
    if(!g||g.fase!=="espera") return;
    g.timer=0;
    const row=g.row, sec=g.sec, host=g.host;
    // Si la página se movió durante la espera, era un scroll (o una inercia frenada tarde): nada.
    if(!row.isConnected||html.classList.contains("sheet-open")||Math.abs(host.scrollTop-g.st0)>2){ g=null; return; }
    const filas=Array.from(sec.querySelectorAll("button.v4-mov[data-reorden]"));
    const from=filas.indexOf(row);
    if(from<0||filas.length<2){ g=null; return; }
    // La clase va ANTES de medir: quita `content-visibility` (su contención de pintado recortaría la
    // sombra y la fila que se sale del día) y así lo medido ya es lo que se va a ver.
    sec.classList.add("gx-reorden");
    const st=host.scrollTop;
    const hr=host.getBoundingClientRect();
    let arriba=hr.top, abajo=hr.bottom;
    // Lo visible de verdad: bajo la cabecera fija de Gastos y encima de la barra de abajo.
    const cab=host.querySelector(".gx-head");
    if(cab&&!mcEsAncho()){ const r=cab.getBoundingClientRect(); if(r.bottom>arriba&&r.bottom<hr.top+hr.height/2) arriba=r.bottom; }
    const nav=document.querySelector(".botnav");
    if(nav){ const r=nav.getBoundingClientRect(); if(r.height>0&&r.top<abajo&&r.top>hr.top+hr.height/2) abajo=r.top; }
    const R=filas.map(function(el){
      const r=el.getBoundingClientRect();
      return {el:el,id:el.getAttribute("data-expense-id"),top:r.top+st,h:r.height,m:{p:0,v:0,to:0}};
    });
    Object.assign(g,{fase:"arrastre",R:R,from:from,to:from,gap:Math.max(0,R[1].top-R[0].top-R[0].h),
      st:st,stA:st,stMax:Math.max(0,host.scrollHeight-host.clientHeight),arriba:arriba,abajo:abajo,
      yA:g.y,reduce:mcReduced(),t0:performance.now(),tPrev:0,ym:{p:0,v:0,to:0},rot:{p:0,v:0,to:0}});
    g.sc={p:1,v:g.reduce?0:1.2,to:g.reduce?1.02:1.045};   // cuánto se levanta
    row.classList.add("gx-alza");
    document.addEventListener("visibilitychange",corta);
    op.calla();
    try{ navigator.vibrate&&navigator.vibrate(12); }catch(_){}
    raf=requestAnimationFrame(frame);
  };
  const suelta=function(guardar){
    g.fase="aterriza"; g.tSuelta=performance.now();
    op.calla();
    if(!guardar){
      g.to=g.from;
      g.R.forEach(function(r){ r.m.to=0; });
    }
    g.ym.to=destino(g); g.ym.v=g.reduce?0:g.vy*0.35;
    g.sc.to=1; g.rot.to=0;
    g.row.classList.add("gx-aterriza");
    g.sec.classList.add("gx-suelta");   // el resto del día recupera el color mientras ella cae
    if(!raf) raf=requestAnimationFrame(frame);
  };
  const ts=function(ev){
    if(g){
      /* Un arrastre que sigue «vivo» con un dedo NUEVO es que su touchend se perdió (si React quita
         la fila de debajo del dedo, el evento ya no sube hasta la lista): se recoge, o ningún otro
         gesto volvería a ordenar. Un segundo dedo o un toque durante el aterrizaje, se ignoran. */
      if(g.fase==="arrastre"&&ev.touches&&ev.touches.length===1) corta();
      else if(g.fase!=="espera") return;
      else { clearTimeout(g.timer); g=null; }
    }
    if(!ev.touches||ev.touches.length!==1) return;   // con una hoja abierta lo descarta `levanta`
    const row=ev.target.closest&&ev.target.closest("button.v4-mov[data-reorden]");
    const sec=row&&row.closest(".gx-dia");
    const host=sec&&sec.closest(".page"), p=ev.touches[0];
    if(!host||!lista.contains(row)) return;
    g={fase:"espera",row:row,sec:sec,host:host,x0:p.clientX,y0:p.clientY,x:p.clientX,y:p.clientY,
      st0:host.scrollTop,vy:0};
    g.timer=setTimeout(levanta,GX_HOLD_MS);
  };
  const tm=function(ev){
    if(!g) return;
    const p=ev.touches&&ev.touches[0]; if(!p) return;
    if(g.fase==="espera"){
      g.x=p.clientX; g.y=p.clientY;
      if(Math.abs(p.clientX-g.x0)>GX_HOLD_TOL||Math.abs(p.clientY-g.y0)>GX_HOLD_TOL){ clearTimeout(g.timer); g=null; }
      return;
    }
    if(g.fase!=="arrastre") return;
    // El navegador ya se quedó el gesto como scroll: no pelearle el dedo, la fila vuelve a su sitio.
    if(!ev.cancelable){ suelta(false); return; }
    ev.preventDefault(); ev.stopPropagation();
    const now=ev.timeStamp;
    if(g.tm) g.vy=g.vy*0.6+(p.clientY-g.y)/Math.max(1,now-g.tm)*1000*0.4;
    g.tm=now; g.x=p.clientX; g.y=p.clientY;
    if(!raf) raf=requestAnimationFrame(frame);
  };
  const te=function(ev){
    if(!g) return;
    if(g.fase==="espera"){ clearTimeout(g.timer); g=null; return; }
    if(g.fase==="arrastre" && !(ev.touches&&ev.touches.length)) suelta(ev.type!=="touchcancel");
  };
  lista.addEventListener("touchstart",ts,{passive:true});
  lista.addEventListener("touchmove",tm,{passive:false});
  lista.addEventListener("touchend",te,{passive:true});
  lista.addEventListener("touchcancel",te,{passive:true});
  lista.addEventListener("contextmenu",sinMenu);
  return function(){
    lista.removeEventListener("touchstart",ts);
    lista.removeEventListener("touchmove",tm);
    lista.removeEventListener("touchend",te);
    lista.removeEventListener("touchcancel",te);
    lista.removeEventListener("contextmenu",sinMenu);
    if(g){ const gg=g; g=null; if(gg.timer) clearTimeout(gg.timer); limpia(gg); }
  };
}

/* ---------- Fila del histórico ----------
   Va en React.memo a propósito. Antes se pintaba en línea dentro de Expenses, así que CUALQUIER
   cambio de estado (un toast, un sync de la nube, teclear en el buscador, el snapshot diario de
   inversiones…) volvía a construir las cientos de filas que hay en pantalla tras un rato haciendo
   scroll — y a más histórico, peor. Es la otra mitad del «se ralentiza cuanto más la uso»
   (feedback 2026-07-24).

   `l10n` (idioma|símbolo de moneda) es un prop a posta: catName/entOf/eur leen globales que memo
   no puede ver, así que sin él cambiar de idioma o de moneda dejaría las filas en el idioma viejo.
   `onOpen` tiene que ser ESTABLE (useCallback) o el memo no sirve de nada. */
const MovRow=React.memo(function MovRow({e, alias, l, onOpen, bucket, recibo, titulo, conBanco, reordenable}){
  // `bucket` (string) lo pasa el padre: si se pasara `state` entero, el memo no acertaría nunca.
  const c=catOf(e.category);
  const isIncome=e.amount<0;
  const bk=expenseBankOf(e);
  const pendingName=!!(e.renamePending&&!e.renamePending.quarantined&&e.renamePending.merchant);
  const shownName=pendingName?e.renamePending.merchant:(alias||e.merchant);
  const nombre=titulo||shownName;   // «Dividendo reinvertido» en vez del «Movimiento» del banco
  const note=expenseNote(e);   // concepto del bizum / descripción del banco (2026-07-24)
  // Un ingreso NO va apagado: entra dinero, no es un gasto que se descarta. Solo se atenúan los
  // dos cajones que no mueven el presupuesto, y cada uno dice el suyo en vez de un «no afecta»
  // genérico que hacía que una inversión y un recibo de Sabadell parecieran lo mismo.
  const skip=bucket==="neutra"||bucket==="otrobanco"||bucket==="posible"||bucket==="deuda"||bucket==="recibo"||bucket==="meta";
  // El recibo dice CUÁL es, y si solo lo parece lo pregunta: «no cuenta» a secas haría dudar. La
  // aportación, igual: a qué meta va.
  // Una aportación a un bróker dice adónde fue si se sabe (`inversionEtiqueta`); si no, «no es un gasto».
  const skipTxt=!skip||titulo?"":(bucket==="recibo"||bucket==="meta"||(bucket==="neutra"&&recibo)?recibo:t("g_skip_"+bucket));
  /* Sin fecha: la fila siempre va bajo la cabecera de su día, y «22/9 · Sabadell» debajo de
     «mar 22 sept» repetía lo mismo (auditoría de diseño 233, DIS-13). El banco solo si en lo que
     se ve hay más de uno (`conBanco`); y si no queda nada que decir, la línea ni se pinta. */
  const banco=conBanco&&bk?(entOf(bk).label||entOf(bk).mono):"";
  const meta=[banco,skipTxt].filter(Boolean);
  // Apuntar guarda la categoría como comercio si se dejó el concepto vacío.
  // Se compara lo visible (incluido el alias), sin cambiar el gasto ni su búsqueda.
  const categoria=l||catName(e.category);
  const subCat=nombre===categoria?"":categoria;
  const importe=(isIncome?"+":"")+eur(Math.abs(e.amount));
  /* Sin asa (DIS-14): en un día con más de un movimiento la fila ENTERA se mantiene pulsada para
     ordenarla (`gxReorden`, que la reconoce por `data-reorden`). Como el gesto no se ve, lo dice
     el nombre accesible, y solo donde es verdad. */
  return React.createElement("button",{type:"button","data-expense-id":e.id,"data-reorden":reordenable?"1":null,
      "aria-label":reordenable?[nombre||"—",subCat,importe,t("g_mov_reorden")].filter(Boolean).join(" · "):null,
      className:"v4-mov"+(skip?" v4-mov-skip":""),
      onClick:function(){ onOpen(e); },style:skip?{opacity:.72}:null},
    /* La MISMA fila que «Últimos movimientos» de Inicio (237, P2-5): el color de la categoría solo
       en la baldosa, y debajo del nombre una línea gris «Categoría · Banco». Antes eran tres líneas
       con la categoría en color: cabían cinco filas por pantalla y el mismo gasto se veía distinto
       en cada pestaña. */
    React.createElement("div",{className:"tile",style:{background:c.color+"22"}},c.icon),
    React.createElement("div",{className:"nm"},
      // Renombrado en vuelo: la lista enseña ya el nombre nuevo, igual que la ficha, sin tocar
      // `merchant` (eso solo cambia con el ack del servidor). En cuarentena vuelve al guardado.
      React.createElement("div",{className:"nm-title",style:titulo?{whiteSpace:"normal"}:null}, nombre||"—",
        pendingName&&renameAvisoVisible(e.renamePending)?React.createElement("span",{"data-testid":"mov-rename-pending",role:"img",title:t("g_rename_pending"),"aria-label":t("g_rename_pending"),style:{marginLeft:6,opacity:.7}},"⏳"):null),
      note && React.createElement("div",{className:"nm-note"}, note),
      (subCat||meta.length>0)&&React.createElement("div",{className:"nm-sub"},
        subCat&&React.createElement("span",{className:"nm-cat"}, subCat),
        meta.length?React.createElement("span",{className:"meta"},
          banco?React.createElement("span",null,banco):null,
          banco&&skipTxt?React.createElement("span",{className:"sep"},"·"):null,
          skipTxt?React.createElement("span",{style:{color:"var(--muted-2)"}}, skipTxt):null
        ):null)
    ),
    React.createElement("div",{className:"am num"+(isIncome?" pos":"")+(skip?" muted":"")}, importe)
  );
});

/* Sheet de filtros (2026-08-05): categorías + bancos con buscador, sin la fila infinita de chips.
   Misma mecánica que el resto de hojas (`useSheetSwipe` + atrás). */
/* Nombre de lo que hay en `sel`: una categoría, o `debt:<id>` = el chip de una deuda (4.21.0).
   Una deuda borrada ya no tiene chip; si seguía marcada, se lee como «Cuota de deuda». */
function filterSelLabel(id, debts){
  if(!id.startsWith("debt:")) return catName(id);
  const d=(debts||[]).find(function(x){ return x && ("debt:"+x.id)===id; });
  return d&&d.name||catName("deudas");
}
/* Hoja de Filtros definitiva (Gastos v5, SPEC §7): Periodo, Qué contar, Bancos y Categorías, con
   «Restablecer» arriba y un solo botón abajo que dice cuántos movimientos va a enseñar. Los
   filtros se aplican al tocarlos, como siempre: el botón solo cierra, y su número es el de la
   lista que queda debajo (`nVer`), no una cuenta aparte que pudiera no cuadrar con ella. */
function GastosFilterSheet({open, onClose, sel, setSel, bankSel, setBankSel, bucketSel, setBucketSel, bankOpts, diarioEnts, debts, preset, setPreset, presetDef, periodoExtra, masGastadas, nVer, lastSync, conHogar}){
  const swipe=useSheetSwipe(!!open, onClose);
  useBackClose(!!open, swipe.close);
  const [qCat,setQCat]=useState("");
  const [filterCatsOpen,setFilterCatsOpen]=useState(false);
  const [filConSesion,setFilConSesion]=useState(false);
  useEffect(function(){
    if(open){ setQCat(""); setFilterCatsOpen(false); }
  },[open]);
  /* Sin sesión Fuvy no hay pull de nube: el pie de la hoja usa copy local (tarea sin-cuenta). */
  useEffect(function(){
    if(!open){ return; }
    let vivo=true;
    if(!cloud.enabled()){ setFilConSesion(false); return function(){ vivo=false; }; }
    cloud.session().then(function(s){ if(vivo) setFilConSesion(!!(s&&s.user)); }).catch(function(){ if(vivo) setFilConSesion(false); });
    return function(){ vivo=false; };
  },[open]);
  /* Las categorías en las que MÁS SE HA GASTADO en el periodo que se ve, en el orden de la vista
     Categorías (`masGastadas` sale de su mismo desglose). Hasta la t5 se contaban por número de
     movimientos y salían Ingreso, Traspaso y Otros delante de Viajes (rechazo suyo, 25/10/2026:
     «¿no deberían salir las que más he gastado?»). Se fija al ABRIR la hoja (solo depende de
     `open` a propósito): si el orden cambiara con la hoja abierta, el dedo acabaría en otra. */
  const usadas=useMemo(function(){ return open?(masGastadas||[]).slice():[]; },[open]);
  if(!open) return null;
  /* `deudas` sigue siendo la marca interna que evita contar dos veces la cuota, pero no se pinta
     como categoría normal: cada deuda del Plan tiene su filtro propio (feedback 24/9). */
  const debtList=(debts||[]).filter(function(d){ return d && d.id; });
  /* «Aportación pareja» solo existe para quien ha configurado la convivencia (02/12/2026): al resto de
     la familia le sobraría una categoría que nunca va a tener. Basta con que la haya configurado alguna
     vez (aunque ya no esté activa), para poder seguir filtrando las aportaciones que quedaron. */
  const allCats=CATEGORIES.concat([INGRESO_CAT,INVERSION_CAT,TRASPASO_CAT],conHogar?[APORTE_HOGAR_CAT]:[]);
  const needle=qCat.trim().toLowerCase();
  // Aquí se marcan principales: «medicinas» enseña Salud, que es donde están.
  const casan=needle?new Set(buscaCategorias(qCat,allCats.map(function(c){ return c.id; })).map(function(r){ return r.cat; })):null;
  const cats=needle
    ? allCats.filter(function(c){ return casan.has(c.id) || c.id.indexOf(needle)!==-1; })
    : allCats;
  const toggle=function(setter,id){
    setter(function(prev){
      return prev.indexOf(id)!==-1?prev.filter(function(x){ return x!==id; }):prev.concat([id]);
    });
  };
  const toggleCat=function(id){ toggle(setSel,id); };
  const clearAll=function(){
    setSel([]);
    setBucketSel([]);
    // Igual que el chip de «Limpiar»: volver a los bancos de gasto diario y al periodo de entrada.
    setBankSel(diarioEnts.slice());
    setPreset(presetDef);
  };
  /* Las cinco de más gasto, en orden fijo mientras la hoja está abierta (si saltaran al marcarlas,
     el dedo acabaría en otra). Una marcada desde «Las N» que no sea de ellas se añade al final: si
     no, al plegar la lista no se vería qué categoría está filtrando. */
  const top=[];
  usadas.forEach(function(id){ const c=top.length<5&&allCats.find(function(x){ return x.id===id; }); if(c) top.push(c); });
  sel.forEach(function(id){ const c=allCats.find(function(x){ return x.id===id; }); if(c&&top.indexOf(c)===-1) top.push(c); });
  // El ✓ va escondido al lector: el nombre del botón es el del banco o la categoría, y su estado el `aria-pressed`.
  const chip=function(key,on,onClick,label,ic){
    return React.createElement("button",{key:key,type:"button",className:"v4-chip gx-fchip"+(on?" on":""),"aria-pressed":on,onClick:onClick,"data-fil":key},
      on && React.createElement("span",{"aria-hidden":true},"✓"),
      ic && React.createElement("span",{"aria-hidden":true,className:"gx-fchip-ic"},ic), label);
  };
  const lab=function(k){ return React.createElement("div",{className:"gx-fil-lab"},t(k)); };
  return ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet v4-gastos-filter-sheet",ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); },style:{maxHeight:"88vh"}}, swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        React.createElement("div",{className:"gx-fil-top"},
          React.createElement("div",{className:"serif",style:{fontSize:22,fontWeight:550}}, t("g_filters")),
          React.createElement("button",{type:"button",className:"gx-fil-reset",onClick:clearAll}, t("gv5_fil_reset"))),
        /* PERIODO (Gastos v5, 20/10/2026). Los botones Este mes / Mi ciclo / Más… salieron de la
           pantalla: los meses son ahora la fila que aparece al bajar, y Mi ciclo, Rango y Todo
           viven aquí. Mi ciclo no se puede perder: es la forma de mirar el gasto de quien no
           cobra el día 1 (petición de su pareja, 11/7). */
        lab("gv5_periodo"),
        React.createElement("div",{className:"gx-periodo",role:"radiogroup","aria-label":t("gv5_periodo")},
          [["months","gv5_p_months"],["cycle","g_cycle"],["custom","gv5_p_range"],["all","g_all"]].map(function(p){
            const on=preset===p[0];
            return React.createElement("button",{key:p[0],type:"button",role:"radio","aria-checked":on,className:"gx-periodo-op"+(on?" on":""),
              "data-periodo":p[0],onClick:function(){ setPreset(p[0]); }}, t(p[1]));
          })),
        periodoExtra && React.createElement("div",{className:"gx-periodo-extra"},periodoExtra),
        /* QUÉ CONTAR: los tres cajones que separan lo que cuenta de lo que no («hay bastante caos
           entre gastos que cuentan, ingresos y movimientos que no cuentan»). Ninguno marcado = todo,
           como antes con el chip «Todo», que el diseño quita porque decía lo mismo que no marcar.
           SIN chip «De otros bancos» (rechazo suyo, 2026-08-17): los bancos de abajo ya hacen eso;
           el cajón `otrobanco` sigue siendo el que hace que la fila diga «no es del día a día». */
        lab("g_bk_title"),
        React.createElement("div",{className:"gx-fil-chips"},
          ["cuenta","ingreso","neutra"].map(function(b){
            return chip(b, bucketSel.indexOf(b)!==-1, function(){ toggle(setBucketSel,b); }, t("g_bk_"+b));
          })),
        /* BANCOS: arranca en TODOS los de gasto diario (contrato suyo del 16/9). «Todos los bancos»
           se queda aunque el diseño no lo pinte: es la ampliación explícita al histórico entero. */
        bankOpts.length>0 && React.createElement(React.Fragment,null,
          lab("g_filters_banks"),
          React.createElement("div",{className:"gx-fil-chips"},
            chip("_todos", bankSel.length===0, function(){ setBankSel([]); }, t("g_allbanks")),
            bankOpts.map(function(b){
              return chip(b, bankSel.indexOf(b)!==-1, function(){ toggle(setBankSel,b); }, b==="_manual"?t("g_bank_manual"):entOf(b).label);
            }))),
        /* CATEGORÍAS: las más usadas a mano y el resto detrás de «Las N», con su buscador y las
           mismas fichas que Apuntar (rechazo 23/9: los chips sueltos parecían otro sistema). */
        lab("g_filters_cats"),
        React.createElement("div",{className:"gx-fil-chips"},
          top.map(function(c){ return chip("c:"+c.id, sel.indexOf(c.id)!==-1, function(){ toggleCat(c.id); }, catName(c.id), c.icon); }),
          React.createElement("button",{type:"button",className:"v4-chip gx-fchip gx-fchip-mas v4-filter-cats-toggle","aria-expanded":filterCatsOpen,
              "aria-controls":"gastos-filter-cats-body",onClick:function(){ setFilterCatsOpen(function(v){ return !v; }); }},
            tf("gv5_fil_todas",{n:allCats.length})+(filterCatsOpen?" ▾":" ›"))),
        React.createElement("div",{className:"v4-filter-cats gx-fcats"+(filterCatsOpen?" abierto":"")},
          React.createElement("div",{id:"gastos-filter-cats-body",className:"v4-filter-cats-body","aria-hidden":!filterCatsOpen},
            React.createElement("div",{className:"v4-filter-cats-inner"},
              React.createElement("div",{className:"searchbar",style:{margin:"12px 0"}},
                // Lupa de línea, como en el buscador de Movimientos (237, P2-7).
                React.createElement("svg",{className:"searchbar-ic",width:16,height:16,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round","aria-hidden":"true"},
                  React.createElement("circle",{cx:11,cy:11,r:7}),React.createElement("path",{d:"M20 20l-3.5-3.5"})),
                React.createElement("input",{className:"searchbar-in",type:"search",placeholder:t("g_filters_search"),value:qCat,onChange:function(e){ setQCat(e.target.value); }}),
                qCat && React.createElement("button",{className:"searchbar-x",type:"button",onClick:function(){ setQCat(""); }},"✕")
              ),
              React.createElement("div",{className:"v4-ficha-cat-title"},
                React.createElement("span",null,t("g_filters_cats")),
                React.createElement("button",{type:"button","aria-pressed":sel.length===0,onClick:function(){ setSel([]); }},
                  t("g_allcats")+(sel.length===0?" ✓":""))),
              React.createElement(ExpenseCategoryGrid,{items:cats,selectedMany:sel,onPick:toggleCat,testPrefix:"gastos-filter-cat"}),
              /* Una ficha por deuda: se crean y desaparecen solas con las deudas del Plan (4.21.0). */
              (function(){
                const ds=needle ? debtList.filter(function(d){ return String(d.name||"").toLowerCase().indexOf(needle)!==-1; }) : debtList;
                if(!ds.length) return null;
                return React.createElement(React.Fragment,null,
                  lab("g_filters_debts"),
                  React.createElement(ExpenseCategoryGrid,{items:ds.map(function(d){ return {id:"debt:"+d.id,icon:DEUDA_CAT.icon,label:d.name||catName("deudas")}; }),
                    selectedMany:sel,onPick:toggleCat,testPrefix:"filtro-deudas"})
                );
              })()
            )
          )
        ),
        React.createElement("button",{type:"button",className:"btn btn-primary btn-block gx-fil-ver",onClick:swipe.close},
          tf("gv5_fil_ver",{x:tf(nVer===1?"gv5_fil_n1":"gv5_fil_n",{n:nVer.toLocaleString(loc())})})),
        /* Aquí acaba «Actualizar gastos» (decisión del dueño, 20/10/2026): la nube se lee sola al
           abrir y al volver a la app, así que el botón ya no hacía nada que no pasara solo. Lo que
           sí se conserva es saber de cuándo son los gastos y que eso no pregunta al banco (UX-15). */
        React.createElement(SyncHora,{lastSync:lastSync}),
        React.createElement("p",{className:"hint gx-fil-nube"},t(filConSesion?"gv5_fil_nube":"gv5_fil_local"))
      )
    ), document.body);
}

// Copia para pegar en el chat; el textarea es la salida de las WebView sin `navigator.clipboard`.
function copiarTexto(txt,showToast){
  const viejo=function(){
    try{
      const ta=document.createElement("textarea"); ta.value=txt; ta.setAttribute("readonly",""); ta.style.position="fixed"; ta.style.opacity="0";
      document.body.appendChild(ta); ta.select(); const ok=document.execCommand("copy"); ta.remove();
      if(showToast) showToast(ok?t("hv_copied"):t("hv_copy_fail"));
    }catch(e){ if(showToast) showToast(t("hv_copy_fail")); }
  };
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function(){ if(showToast) showToast(t("hv_copied")); },viejo);
  else viejo();
}
/* Sheet detalle/edición de un movimiento. Layout alineado con Apuntar/Cartera (feedback 2026-07-17). */
// La marca explícita puede seguir puesta aunque el cargo no acredite el pago. Nombrarla
// con un matiz evita contradecir el chip seleccionado, sin convertirla en prueba financiera.
function expensePaymentLabelUI(state,e,kind,relation){
  if(relation&&relation.kind===kind) return relation.name||"—";
  var id=kind==="debt"?e.debtId:e.reciboId;
  if(!id) return t("f_no");
  var rows=(kind==="debt"?state.debts||[]:(state.fixed||[]).concat(state.oneoffs||[])).filter(function(x){return x&&x.id===id;});
  return rows.length===1&&String(rows[0].name||"").trim()?tf("f_link_unconfirmed",{name:rows[0].name}):"—";
}
/* El nombre de un recibo tal como lo dice la ficha de un cargo. Con otro recibo de nombre igual
   (la piscina tiene dos, #937) el nombre solo no dice cuál es: se añade lo que cobra ese mes. */
function reciboConImporte(state,f,x){
  const n=String(f&&f.name||"").trim().toLowerCase(),ds=String(x&&x.date||"").slice(0,10);
  const otro=(state.fixed||[]).concat(state.oneoffs||[]).some(function(r){ return r&&r.id!==f.id&&String(r.name||"").trim().toLowerCase()===n; });
  if(!otro||f.borrado) return f.name;
  const a=f.freq?occAmountIn(f,Number(ds.slice(5,7)),Number(ds.slice(0,4))):Number(f.amount);
  return a>0?f.name+" · "+eur(a):f.name;
}
function ExpenseDetailSheet({exp, editExp, setEditExp, onClose, setCat, setSub, setCuota, setMeta, setReceipt, cambiaReciboAuto, quitarRecibo, setCardFlag, setBank, delExpense, saveEdit, saveNote, resolveDup, separarGemelo, deshaceNomina, showToast, state, recognizeWithdrawal, withdrawalStatus,confirmMonthlyInvestment,monthlyStatus, recognizeOwnTransfer, ownTransferStatus, setIncomeTransfer, incomeTransferStatus, sourceActionStatus, refreshSourceAction, ensayo, noEsTraspaso, setApp}){
  /* UNA SOLA CONDICIÓN para pintarse y para los candados. Iban por separado (`!!exp` en los hooks,
     `!exp || !editExp` para pintar) y en cuanto se separaban el sheet desaparecía dejando el
     `overflow:hidden` y el bloqueo de `touchmove` puestos sobre una pantalla vacía: nada respondía
     hasta darle a atrás (bug 2026-08-17). La causa concreta ya está arreglada en `saveEdit`; esto
     es para que ninguna otra vía que vacíe `editExp` pueda volver a dejar la app muerta. */
  const abierto=!!exp && !!editExp;
  /* `ensayo`: montaje en seco de `mcEnsayar`. Se pinta entera, que es lo que hay que estrenar, pero
     sin candado ni entrada de Atrás y sin ninguna lectura a la nube ni al puente nativo. */
  const transferSandbox=mcSandbox();
  const paymentDay=new Date().toDateString();
  // Las relaciones leen colecciones ajenas a la fila y el día civil local. _savedAt cambia
  // todo el estado al escribir: memorizar por state recalcularía el histórico en cada render.
  const incomeSignature=useMemo(function(){return JSON.stringify(abierto?incomeOwnTransferPlan(state,exp):null);},
    [abierto,exp,paymentDay,state.expenses,state.accounts,state._historyOwner,state.flows,state.fixed,state.debts,state.oneoffs,state.bankTx,state.reciboNo,state.reciboBorrado,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed]);
  const incomePlan=useMemo(function(){return JSON.parse(incomeSignature);},[incomeSignature]);
  const incomePeerSignature=useMemo(function(){return JSON.stringify(incomePlan?incomeOwnTransferPeer(state,incomePlan):null);},
    [incomePlan,paymentDay,state.expenses,state.accounts,state._historyOwner,state.flows,state.fixed,state.debts,state.oneoffs,state.bankTx,state.reciboNo,state.reciboBorrado,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed]);
  const incomePeer=useMemo(function(){return JSON.parse(incomePeerSignature);},[incomePeerSignature]);
  const incomeLive=useRef(null);incomeLive.current={plan:incomePlan,peer:incomePeer,state:state,sandbox:transferSandbox};
  const [incomeOffer,setIncomeOffer]=useState(null),[incomePeerOffer,setIncomePeerOffer]=useState(null),[incomeWithPeer,setIncomeWithPeer]=useState(false);
  useEffect(function(){
    if(ensayo) return undefined;
    let active=true;setIncomeOffer(null);setIncomeWithPeer(false);
    const current=function(){return active&&incomeLive.current.plan===incomePlan&&incomeLive.current.sandbox===transferSandbox&&mcSandbox()===transferSandbox&&!mcSandboxTransition();};
    let timer;
    (async function(){try{
      if(!incomePlan||!current())return;
      const ready=transferSandbox?incomeOwnTransferPlanValid(incomeLive.current.state,incomePlan):await Promise.race([cloud.canSetIncomeOwnTransfer(incomePlan,function(){return current()?incomeLive.current.state:null;}),new Promise(function(resolve){timer=setTimeout(function(){resolve(false);},10000);})]);
      if(current()&&ready)setIncomeOffer(incomePlan);
    }catch(err){}finally{clearTimeout(timer);}})();
    return function(){active=false;clearTimeout(timer);};
  },[incomePlan,transferSandbox]);
  useEffect(function(){
    if(ensayo) return undefined;
    let active=true;setIncomePeerOffer(null);setIncomeWithPeer(false);let timer;
    const current=function(){return active&&incomeLive.current.plan===incomePlan&&incomeLive.current.peer===incomePeer&&incomeLive.current.sandbox===transferSandbox&&mcSandbox()===transferSandbox&&!mcSandboxTransition();};
    (async function(){try{
      if(!incomePlan||!incomePeer||!current())return;
      const ready=transferSandbox?true:await Promise.race([cloud.canSetIncomeOwnTransfer(incomePlan,function(){return current()?incomeLive.current.state:null;},incomePeer),new Promise(function(resolve){timer=setTimeout(function(){resolve(false);},10000);})]);
      if(current()&&ready)setIncomePeerOffer(incomePeer);
    }catch(err){}finally{clearTimeout(timer);}})();
    return function(){active=false;clearTimeout(timer);};
  },[incomePlan,incomePeer,transferSandbox]);
  // Conservar también la firma: copiar arrays sin cambiar el plan no repite prelecturas remotas.
  const transferSignature=useMemo(function(){return JSON.stringify(abierto?ownTransferPlan(state,exp):null);},
    [abierto,exp,paymentDay,state.expenses,state.accounts,state._historyOwner,state.fixed,state.debts,state.oneoffs,state.bankTx,state.reciboNo,state.reciboBorrado,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed]);
  const transferPlan=useMemo(function(){return JSON.parse(transferSignature);},[transferSignature]);
  const transferLive=useRef(null);transferLive.current={plan:transferPlan,state:state,sandbox:transferSandbox};
  const [transferOffer,setTransferOffer]=useState(null);
  useEffect(function(){
    if(ensayo) return undefined;
    let active=true;
    const current=function(){return active&&transferLive.current.plan===transferPlan&&transferLive.current.sandbox===transferSandbox&&mcSandbox()===transferSandbox&&!mcSandboxTransition();};
    // La ficha permanece montada al cerrarse. Cada plan tiene su propia cancelación y nunca
    // habilita la siguiente ficha con la respuesta atrasada de una lectura anterior.
    const check=async function(){
      if(!transferPlan||!current())return false;
      setTransferOffer(null);let timer,ready=false;
      try{
        ready=transferSandbox?ownTransferPlanValid(transferLive.current.state,transferPlan):await Promise.race([
          cloud.canConfirmOwnTransfer(transferPlan,function(){return current()?transferLive.current.state:null;}),
          new Promise(function(resolve){timer=setTimeout(function(){resolve(false);},10000);})]);
      }catch(err){}finally{clearTimeout(timer);}
      if(!current())return false;
      setTransferOffer(ready?{plan:transferPlan,check:check}:null);return ready;
    };
    setTransferOffer(null);check();
    return function(){active=false;};
  },[transferPlan,transferSandbox]);
  const paymentRelation=useMemo(function(){return abierto?expensePaymentRelationUI(state,exp):null;},
    [abierto,exp,paymentDay,state.fixed,state.debts,state.oneoffs,state.expenses,state.bankTx,state.accounts,state.deleted,state.reciboNo,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner]);
  const swipe=useSheetSwipe(abierto&&!ensayo, onClose, {soloVelo:true});
  useBackClose(abierto&&!ensayo, swipe.close);
  // Diagnóstico de «Paga un recibo»: canal beta o la APK .debug de pruebas, nunca en la estable.
  const [diagDebug,setDiagDebug]=useState(false);
  useEffect(function(){
    if(ensayo) return undefined;
    let vivo=true;
    try{
      const plugin=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.AelyHaptics;
      if(plugin&&typeof plugin.info==="function") Promise.resolve(plugin.info()).then(function(r){ if(vivo&&r&&r.debug) setDiagDebug(true); },function(){});
    }catch(e){}
    return function(){ vivo=false; };
  },[]);
  const [calOpen,setCalOpen]=useState(false);
  const [bankOpen,setBankOpen]=useState(false);
  const [allCatsOpen,setAllCatsOpen]=useState(false);
  const [avisoOpen,setAvisoOpen]=useState(false);
  useEffect(function(){ if(!abierto) setAvisoOpen(false); },[abierto]);
  const [adjustOpen,setAdjustOpen]=useState(null);
  // El teclado del importe, plegado hasta que se toca el importe (16/11).
  const [editaImporte,setEditaImporte]=useState(false);
  // Lo que se pinta mientras el desplegable se cierra: sin él, el hueco se vaciaba antes de plegarse.
  const ultimoAjusteRef=useRef(null);
  const despliegue=useDespliegue(!!adjustOpen);
  const auto=!!(exp && exp.source && exp.source!=="manual");
  // La aportación del hogar solo se ofrece en un ingreso y con la convivencia activa (01/12/2026).
  const conHogar=!!(exp&&exp.amount<0&&convivenciaDe(state));
  /* En lo que entra van primero las suyas: «Ingreso» para poder volver, y las que no cuentan (Inversión,
     Traspaso). Las de gasto siguen detrás: una devolución baja lo gastado en la suya (22/12/2026). */
  const entra=!!(exp&&exp.amount<0);
  const catList=useMemo(function(){
    const bizum=exp&&exp.category==="bizum"?[CAT.bizum]:[];
    return entra?[INGRESO_CAT].concat(conHogar?[APORTE_HOGAR_CAT]:[],INVERSION_CAT,TRASPASO_CAT,bizum,XC)
      :XC.concat(bizum,INVERSION_CAT,TRASPASO_CAT);
  },[exp&&exp.category,conHogar,entra]);
  // ExpenseDetailSheet permanece premontado: esta pasada O(n) ocurre al preparar Gastos, no al
  // tocar una fila. Al abrir solo se garantiza que la categoría actual esté entre ocho chips.
  const fichaCatsBase=useMemo(function(){
    // El ranking cuenta gastos, así que en un ingreso dejaría las suyas al final o fuera.
    return entra?catList.slice(0,catList.indexOf(XC[0])).concat(expenseTopCategoryRanking(state.expenses,XC)).slice(0,8)
      :expenseTopCategoryRanking(state.expenses,catList);
  },[state.expenses,catList,entra]);
  const fichaCats=useMemo(function(){
    return expenseTopCategoryPick(fichaCatsBase,exp&&exp.category,catList);
  },[fichaCatsBase,exp&&exp.category,catList]);
  useEffect(function(){
    if(!abierto){ setCalOpen(false); setBankOpen(false); setAllCatsOpen(false); setAdjustOpen(null); setEditaImporte(false); }
  },[abierto,exp&&exp.id]);
  // Modificar no tiene botón Guardar. El pequeño debounce evita una escritura del histórico por
  // cada dígito sin convertir «se guarda al momento» en «se guarda al cerrar».
  useEffect(function(){
    if(!abierto || auto) return undefined;
    const typed=parseFloat(String(editExp.amount||"").replace(',','.'))||0;
    if(Math.abs(typed-Math.abs(exp.amount))<0.005) return undefined;
    const tm=setTimeout(function(){ saveEdit(exp); },350);
    return function(){ clearTimeout(tm); };
  },[abierto,auto,exp&&exp.id,exp&&exp.amount,editExp&&editExp.amount]);
  if(!abierto) return null;
  const isIncome=exp.amount<0 || !!editExp.income;
  const bk=expenseBankOf(exp);
  const dateIso=String(editExp.date||exp.date||"").slice(0,10);
  const closeSave=function(){ saveEdit(exp); };   // blur solo guarda; no cierra (cerrar al cambiar cat saltaba de pantalla — feedback 2026-07-17)
  const doDel=function(){
    askConfirm({ title:tf("v4_exp_del_q",{name:(comercioVisto(exp,state.merchantAlias)||"—")+" · "+eur(Math.abs(exp.amount))}), sub:t("v4_exp_del_sub"), ok:t("v4_exp_del"), danger:true })
      .then(function(yes){ if(!yes) return; swipe.close(function(){ delExpense(exp); onClose(true); }); });
  };
  const lockedToast=function(){ showToast(t("f_locked_toast")); };
  const bankOpts=(function(){
    const seen={},out=[];
    (state.accounts||[]).forEach(function(a){ if(a&&a.ent&&!seen[a.ent]){ seen[a.ent]=1; out.push(a.ent); } });
    return out;
  })();
  const fxHint=(exp.origCur&&exp.origAmount>0) ? (
    NF.format(Math.abs(exp.origAmount))+" "+(CUR_SYM[exp.origCur]||exp.origCur)+" · "+
    tf("f_fx_eq",{x:NF.format(Math.abs(exp.amount))+" €",date:fmtIsoCorto(state.fxDate||exp.date)})
  ) : null;
  /* La forma de pago en un segmentado (DIS-03): cada toque escribe por el camino de siempre y solo
     lo que cambia. Tarjeta ↔ Bizum es `setCardFlag` (también en los del banco, como la fila de antes);
     Efectivo es `setBank`. Salir de Efectivo va al mismo banco que en Apuntar: el de gasto diario
     si no es el sobre, si no el primer banco que no sea efectivo, o ninguno. */
  const payMode=bk==="efectivo"?"cash":(exp.noCard?"transfer":"card");
  const cardBankEnt=(function(){
    const d=(state.accounts||[]).find(function(a){ return a&&accDaily(a)&&!isEfectivoEnt(a); });
    return (d&&d.ent)||bankOpts.filter(function(b){ return !isEfectivoEnt(b); })[0]||null;
  })();
  /* Cambiar de banco por su camino; si se llega al sobre (segmentado o lista de bancos), un Bizum
     pierde la marca: en Efectivo no hay mando que la enseñe ni la quite, y escondida cambiaba su
     clave de reglas (D3). La marca, siempre DESPUÉS de que la nube confirme el banco: el cambio de
     banco se descarta si la fila cambia entre medias, y la marca la cambiaría. */
  const aBanco=function(b,nc){
    if(nc==null&&isEfectivoEnt(b)&&!isIncome) nc=false;
    return Promise.resolve(setBank(exp,b)).then(function(ok){ if(ok&&nc!=null&&!!exp.noCard!==nc) setCardFlag(exp,nc); return ok; });
  };
  const onPayMode=function(m){
    const sale=payMode==="cash";
    if(m==="cash"||sale){
      if(auto){ showToast(t(withdrawalConfirmedUI(exp)?"f_withdraw_cash_limit":"f_locked_toast")); return; }
      aBanco(m==="cash"?"efectivo":cardBankEnt, isIncome?null:(m==="cash"?false:m==="transfer"));
      return;
    }
    const nc=m==="transfer";
    if(!!exp.noCard!==nc) setCardFlag(exp,nc);
  };
  const payRow=React.createElement(ExpensePayRow,{income:isIncome,mode:payMode,onMode:onPayMode,bankEnt:bk,bankOn:bankOpen,
    bankLocked:auto,cashLocked:auto,onLocked:lockedToast,testPrefix:"exp",bankOpts:bankOpts,
    // «Sin banco» por `setBank` a secas, como la lista de antes; un banco, por `aBanco` (Bizum en el sobre).
    onPickBank:function(b){ setBankOpen(false); if(b==null) setBank(exp,null); else if(b!==bk) aBanco(b); },
    onBank:function(){ setBankOpen(function(v){ return !v; }); setCalOpen(false); }});
  const splitPair=gemeloSeparadoDe(state,exp);
  const autoPair=gemeloAutomaticoDe(state,exp);
  const paired=splitPair?React.createElement("div",{className:"hint"},React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-auto-rejoin",onClick:function(){separarGemelo(exp,true);onClose(true);}},t("g_auto_rejoin"))):autoPair&&React.createElement("div",{className:"hint","data-testid":"exp-auto-paired"},
    React.createElement("div",null,t("g_auto_paired")),
    React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-auto-separate",onClick:function(){ separarGemelo(exp); onClose(true); }},t("g_auto_separate")));
  const duplicate=exp.possibleDup && !exp.autoGemelo && React.createElement("div",{className:"hint",style:{margin:"0 0 12px",padding:"10px 12px",borderRadius:12,background:"var(--surface-2)"}},
    React.createElement("div",{style:{fontWeight:600,marginBottom:4}},t("g_dup_title")),
    React.createElement("div",{style:{marginBottom:10}},t("g_dup_sub")),
    React.createElement("div",{className:"row",style:{gap:8}},
      React.createElement("button",{type:"button",className:"btn btn-primary",style:{flex:1},onClick:function(){ resolveDup&&resolveDup(exp,true); onClose(true); }},t("g_dup_same")),
      React.createElement("button",{type:"button",className:"btn btn-ghost",style:{flex:1},onClick:function(){ resolveDup&&resolveDup(exp,false); onClose(true); }},t("g_dup_diff"))));
  const reciboDe=cargoDeRecibo(exp,state), reciboMarca=reciboDe?reciboDe.name?reciboConImporte(state,reciboDe,exp):t("bp_hist_recibo"):"";
  // Marcado pero sin acreditar: hasta INC-1810-04 la única salida era quitar la marca.
  const reciboConfirmable=reciboDe&&reciboConfirmableUI(state,exp,paymentRelation);
  const reciboSi=reciboConfirmable&&React.createElement("button",{type:"button",className:"v4-chip","data-testid":"exp-recibo-si",onClick:function(){ setReceipt(exp,reciboConfirmable.id); }},t("f_recibo_si"));
  // A la vista al abrir la ficha, sin desplegar nada: un parecido dudoso se corrige de un toque.
  const reciboAviso=reciboDe&&React.createElement("div",{className:"hint","data-testid":"exp-recibo-marca",style:{margin:"0 0 12px",padding:"10px 12px",borderRadius:12,background:"var(--surface-2)"}},
    React.createElement("div",{style:{marginBottom:8}},tf(paymentRelation&&paymentRelation.kind==="fixed"&&paymentRelation.id===reciboDe.id?"f_recibo_marca":"f_recibo_quiza",{name:reciboMarca})),
    React.createElement("div",{className:"v4-chips wrap"},reciboSi,
      React.createElement("button",{type:"button",className:"v4-chip","data-testid":"exp-recibo-no",onClick:function(){ quitarRecibo(exp); }},t("f_recibo_no"))));
  const dividendo=!!dividendoReinvertido(exp,state), dividendoOfrece=!dividendo&&!!(dividendoPosible(exp,state)||dividendoDescartado(exp,state)), parDerivado=dividendo||!CAT_NEUTRAS[exp.category]&&traspasoPropioDerivado(exp,state);
  // Lo que contestó de esta nómina, con su vuelta atrás. En la salida se queda «No es un traspaso»: la nómina puede ser la misma y la salida, otra.
  const nomDicha=nominaDicha(state,exp), nomEs=nomDicha&&(nomDicha.r==="no"?"nq_f_no":String(nomDicha.e.id)===String(exp.id)?"nq_f_e":"nq_f_s");
  const afterMeta=React.createElement(React.Fragment,null,
    nomDicha&&React.createElement("div",{className:"hint","data-testid":"exp-nomina"},tf(nomEs,{d:nomDicha.n?gxFecha(parseDate(nomDicha.n.date),"dia").replace(/,/g,""):""})),
    nomDicha&&deshaceNomina&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-nomina-deshacer",style:{marginBottom:16},onClick:function(){ deshaceNomina(nomDicha.e); }},t("f_undo")),
    parDerivado&&!nomDicha&&React.createElement("div",{className:"hint","data-testid":"exp-traspaso-derivado"},t(dividendo?"f_dividendo":"f_traspaso_derivado")),
    parDerivado&&noEsTraspaso&&nomEs!=="nq_f_e"&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-traspaso-no",style:{marginBottom:16},onClick:function(){ noEsTraspaso(exp); }},t(dividendo?"f_dividendo_no":"f_traspaso_no")),
    dividendoOfrece&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-dividendo-si",style:{marginBottom:16},onClick:function(){ setCat(exp,"inversion",true); }},t("f_dividendo_si")),
    calOpen && React.createElement(McCal,{value:dateIso,onPick:function(iso){ setCalOpen(false); saveEdit(exp,{date:iso}); }}),
    duplicate,paired,reciboAviso,
    // «¿Es la aportación del hogar?» en un ingreso que se le parece (01/12/2026).
    exp.amount<0&&setApp&&convivenciaDe(state)&&React.createElement(AporteHogarAviso,{state:state,set:setApp,ex:exp,showToast:showToast}),
    sourceActionStatus&&sourceActionStatus.id===exp.id&&React.createElement("div",{role:"status","data-testid":"exp-source-save-status"},React.createElement("div",null,t(sourceActionStatus.status==="pending"?"f_source_pending":"f_source_save_error")),sourceActionStatus.status==="error"&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-source-refresh",onClick:function(){refreshSourceAction().catch(function(){});}},t("f_source_refresh"))),
    !parDerivado&&incomePlan&&incomeOffer===incomePlan&&React.createElement("div",{"data-testid":"exp-income-own-controls"},
      incomePlan.category==="ingreso"&&React.createElement("div",{className:"hint"},t("f_incomeown_income_hint")),
      incomePeer&&incomePeerOffer===incomePeer&&React.createElement("label",{className:"hint"},React.createElement("input",{type:"checkbox","data-testid":"exp-income-own-peer",checked:incomeWithPeer,disabled:incomeTransferStatus&&incomeTransferStatus.status==="pending",onChange:function(e){setIncomeWithPeer(e.target.checked);}}),tf("f_incomeown_peer",{bank:entOf(incomePeer.outgoing.ent).label,amount:eur(incomePeer.outgoing.amount)})),
      React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-income-own",disabled:incomeTransferStatus&&incomeTransferStatus.status==="pending",onClick:function(){setIncomeTransfer(incomePlan,incomeWithPeer&&incomePeerOffer===incomePeer?incomePeer:null);}},t(incomePlan.category==="ingreso"?"f_incomeown_income":"f_incomeown_action"))),
    incomeTransferStatus&&incomeTransferStatus.status!=="done"&&React.createElement("div",{role:"status","data-testid":"exp-income-own-status"},React.createElement("div",null,t(incomeTransferStatus.status==="pending"?"f_source_pending":incomeTransferStatus.status==="partial"?"f_incomeown_partial":"f_source_save_error")),incomeTransferStatus.status!=="pending"&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-income-own-refresh",onClick:function(){refreshSourceAction().catch(function(){});}},t("f_source_refresh"))),
    transferPlan&&transferOffer&&transferOffer.plan===transferPlan&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-own-transfer",
      disabled:!transferOffer||transferOffer.plan!==transferPlan||ownTransferStatus&&ownTransferStatus.id===exp.id&&ownTransferStatus.status==="pending",onClick:function(){
        if(!transferOffer||transferOffer.plan!==transferPlan)return;
        // Revalidar también al pulsar: haber abierto la ficha no reserva esas filas remotas.
        transferOffer.check().then(function(ready){if(ready&&transferLive.current.plan===transferPlan)recognizeOwnTransfer(exp);});
      }},t("f_owntransfer_title")),
    ownTransferStatus&&ownTransferStatus.id===exp.id&&ownTransferStatus.status!=="done"&&React.createElement("div",{role:"status","data-testid":"exp-own-transfer-status"},React.createElement("div",null,t(ownTransferStatus.status==="pending"?"f_owntransfer_pending":"f_owntransfer_error")),ownTransferStatus.status==="error"&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-own-transfer-refresh",onClick:function(){refreshSourceAction().catch(function(){});}},t("f_source_refresh"))),
    null);
  /* La retirada de efectivo es una baldosa más de la fila de ajustes (16/11: el botón grande «Es una
     retirada de efectivo» y su frase de ayuda «quedaban fatal»). Aquí debajo solo lo que pasa: en
     curso, ya hecha, bloqueada por un recibo o sin confirmar. Lo que guarda es lo de siempre. */
  const retiradaEn=withdrawalStatus&&withdrawalStatus.id===exp.id?withdrawalStatus:null;
  const retiradaAvisos=canRecognizeWithdrawal(exp)?[
      exp.category==="traspaso" && React.createElement("div",{key:"n","data-testid":"exp-withdrawal-neutral"},t("f_withdraw_done")),
      (withdrawalReceiptLink(state,exp)||reciboDe)&&React.createElement("div",{key:"b","data-testid":"exp-withdrawal-receipt-blocked"},t("f_withdraw_receipt_blocked")),
      retiradaEn && retiradaEn.status==="done" && retiradaEn.receiptUndone && React.createElement("div",{key:"u",role:"status"},t("f_withdraw_receipt_undone")),
      withdrawalConfirmedUI(exp)&&React.createElement("div",{key:"l"},t("f_withdraw_cash_limit")),
      retiradaEn && retiradaEn.status!=="done" && React.createElement("div",{key:"s",role:"status"},t(retiradaEn.status==="pending"?"f_withdraw_pending":"f_withdraw_error"))
    ].filter(Boolean):[];
  const debtOptions=(state.debts||[]).filter(function(d){ return d&&d.id; });
  // Metas a las que se puede aportar: las abiertas, y la que ya tiene aunque esté cumplida.
  const metaActual=exp.goalId?(state.goals||[]).find(function(g){ return g&&g.id===exp.goalId; }):null;
  const metaOpciones=(state.goals||[]).filter(function(g){ return g&&g.id&&(!g.done||g.id===exp.goalId); });
  const metaOtraMarca=!exp.goalId&&esFilaDeBanco(exp)&&(!!exp.debtId||!!exp.reciboId);
  const metaRowOn=!!exp.goalId||((metaAdmiteMarca(exp)||metaOtraMarca)&&(state.goals||[]).length>0);
  const receiptDate=String(exp.date||"").slice(0,10),receiptYear=Number(receiptDate.slice(0,4)),receiptMonth=Number(receiptDate.slice(5,7)),receiptNow=new Date();
  const receiptToday=receiptYear===receiptNow.getFullYear()&&receiptMonth===receiptNow.getMonth()+1?receiptNow.getDate():new Date(receiptYear,receiptMonth,0).getDate();
  const receiptLinked=withdrawalReceiptLink(state,exp);
  // El recibo o puntual que se vetó para ESTE cargo: ofrecerlo es la vuelta atrás de aquel «No es
  // este recibo».
  const vetadoAqui=function(r){ return r.id&&admiteMarcaDe(exp,r)&&reciboNoDe(state,r.id,reciboNoIdentidad(exp),exp.id).length>0; };
  /* Un recibo FIJO vetado para este cargo se ofrece aunque no sea «elegible» (13/10/2026): con
     dos cargos iguales el motor no admite vínculo a mano con ninguno, la opción no salía y el
     veto de uno de ellos no tenía vuelta atrás desde la ficha. */
  const receiptOptions=(state.fixed||[]).filter(function(f){
    // Bloquea solo una prueba real: un `paidYm` sin cargo detrás no puede esconder el cargo que lo paga (INC-1810-04).
    return vetadoAqui(f)||sinVetoAMano(state,exp,f)||fixedExpenseEligible(state,exp,f,receiptYear,receiptMonth,receiptToday)&&
      (!fixedPaymentEvidence(fixedPaymentState(state,f,receiptYear,receiptMonth,receiptToday))||(receiptLinked&&receiptLinked.id===f.id));
  });
  // Los puntuales no se vinculan a mano; solo se ofrece el que se vetó para ESTE cargo (cuarta revisión).
  const receiptPuntuales=(state.oneoffs||[]).filter(vetadoAqui);
  // Las cuotas por pagar o a medias también se buscan aquí: en Plan salen entre los recibos (feedback 1/12/2026).
  /* El recibo que el extracto da por pagado con ESTE cargo sin marca ni enlace a mano. Se enseña
     marcado y, al lado, los demás recibos que lo aceptarían si no fuera suyo: con dos recibos del
     mismo nombre la ficha solo ofrecía una cuota y el cargo no se podía pasar al otro (#937). */
  // Cobrado a final del mes anterior, el recibo que paga es del siguiente: el mes sale de ahí y no de la fecha del cargo.
  const reciboSolo=receiptLinked||reciboDe?null:reciboSinMarca(exp,state);
  const reciboAuto=reciboSolo?reciboSolo.f:paymentRelation&&paymentRelation.kind==="fixed"&&!receiptLinked&&!reciboDe?(state.fixed||[]).find(function(f){ return f.id===paymentRelation.id; })||null:null;
  const reciboLibre=reciboAuto&&(reciboSolo?reciboDesenlazar(state,reciboAuto,exp,reciboSolo.y,reciboSolo.m,reciboSolo.today):reciboDesenlazar(state,reciboAuto,exp,receiptYear,receiptMonth,receiptToday));
  const reciboOtros=reciboLibre?(reciboLibre.state.fixed||[]).filter(function(f){
    return f.id!==reciboAuto.id&&fixedExpenseEligible(reciboLibre.state,exp,f,receiptYear,receiptMonth,receiptToday)&&
      !fixedPaymentEvidence(fixedPaymentState(reciboLibre.state,f,receiptYear,receiptMonth,receiptToday));
  }):[];
  const receiptCuotas=!isIncome&&!exp.reciboId&&!reciboDe&&!reciboAuto?cuotasEnlazablesAMano(state,exp):[];
  /* Lo de debajo de las categorías, en UNA fila de baldosas como las de categoría (16/11: las filas
     «Paga un recibo · No ›» primero y los chips en dos filas desiguales después «no me molan nada»).
     Cada baldosa dice qué es o, si ya tiene algo, el qué («Luz», la nota…), se marca como la
     categoría elegida y abre su panel debajo, plegándose suave. El nombre largo va para el lector.
     Lo que guarda cada panel es lo de siempre: aquí solo cambia cómo se llega. */
  const sinMarca=t("f_no");
  const reciboVal=expensePaymentLabelUI(state,exp,"fixed",paymentRelation), deudaVal=expensePaymentLabelUI(state,exp,"debt",paymentRelation);
  const metaVal=metaActual?(metaActual.name||""):(exp.goalId?t("g_meta_borrada"):null);
  const baldosa=function(id,testId,icon,label,aria,value){
    const abierta=adjustOpen===id;
    return React.createElement("button",{key:id,type:"button",className:"v4-ficha-cat v4-ficha-ajuste"+(value||abierta?" on":""),"data-testid":testId,
        "aria-label":aria+(value?": "+value:""),"aria-expanded":abierta,onClick:function(){ setEditaImporte(false); setAdjustOpen(abierta?null:id); }},
      React.createElement("span",{className:"v4-ficha-cat-icon","aria-hidden":"true"},icon),
      value ? React.createElement("span",{className:"value","data-testid":testId+"-value"},value) : React.createElement("span",null,label));
  };
  // Con marca de recibo el chip sale siempre: si no, «No es este recibo» quedaba inalcanzable
  // cuando la marca venía de un puntual o la categoría era neutra.
  const conRecibo=!isIncome&&!exp.possibleDup&&(exp.reciboId||reciboDe||reciboAuto||receiptPuntuales.length>0||receiptCuotas.length>0||(!CAT_NEUTRAS[exp.category]&&(state.fixed||[]).length>0));
  const conDeuda=!isIncome&&(exp.debtId||debtOptions.length>0);
  /* «Es aportación a una meta» (24/10/2026). Sale en los cargos del banco que pueden llevarla y en
     los que ya la llevan (si no, quitarla no tendría camino). En una cuota o un recibo se ve, pero
     explica por qué no se puede: una marca por gasto. Un apunte a mano no la ofrece: para eso está
     «Aportar» en la meta, y esta marca solo sabe viajar en las filas del banco. */
  const conMeta=!isIncome&&metaRowOn;
  const paneles={
    receipt:conRecibo&&React.createElement("div",{className:"v4-ficha-adjust-open","data-testid":"exp-receipt-options"},
        // Sin nada que elegir, una sola línea: la de que no hay recibos (antes iban las dos frases).
        (receiptOptions.length>0||receiptPuntuales.length>0||receiptCuotas.length>0||!!reciboConfirmable||!!receiptLinked||!!reciboDe||!!reciboAuto)&&React.createElement("div",{className:"hint"},t("f_receipt_hint")),
        React.createElement("div",{className:"v4-chips wrap"},
          // Un cargo marcado ya es de un recibo aunque no tenga vínculo a mano: primero se deshace
          // (es lo que pide el aviso de la retirada), y solo entonces se ofrece confirmar otro.
          reciboConfirmable&&React.createElement("button",{type:"button",className:"v4-chip","data-testid":"exp-receipt-"+reciboConfirmable.id,
            onClick:function(){ setReceipt(exp,reciboConfirmable.id); }},reciboConfirmable.name+" · "+eur(occAmountIn(reciboConfirmable,receiptMonth,receiptYear))),
          (receiptLinked||reciboDe)&&React.createElement("button",{type:"button",className:"v4-chip","data-testid":"exp-receipt-unlink",onClick:function(){ setReceipt(exp,null); }},t("f_receipt_unlink")),
          !receiptLinked&&!reciboDe&&!reciboAuto&&receiptOptions.map(function(f){ return React.createElement("button",{key:f.id,type:"button",className:"v4-chip","data-testid":"exp-receipt-"+f.id,
            onClick:function(){ setReceipt(exp,f.id); }},f.name+" · "+eur(occAmountIn(f,receiptMonth,receiptYear))); }),
          !receiptLinked&&!reciboDe&&receiptPuntuales.map(function(o){ return React.createElement("button",{key:o.id,type:"button",className:"v4-chip","data-testid":"exp-receipt-"+o.id,
            onClick:function(){ setReceipt(exp,o.id); }},o.name+" · "+eur(o.amount)); }),
          reciboAuto&&React.createElement("button",{type:"button",className:"v4-chip on","aria-pressed":"true","data-testid":"exp-receipt-current"},reciboAuto.name+" · "+eur(occAmountIn(reciboAuto,receiptMonth,receiptYear))),
          reciboAuto&&cambiaReciboAuto&&reciboOtros.map(function(f){ return React.createElement("button",{key:f.id,type:"button",className:"v4-chip","data-testid":"exp-receipt-"+f.id,
            onClick:function(){ cambiaReciboAuto(exp,reciboAuto.id,f.id); }},f.name+" · "+eur(occAmountIn(f,receiptMonth,receiptYear))); }),
          reciboLibre&&cambiaReciboAuto&&React.createElement("button",{type:"button",className:"v4-chip","data-testid":"exp-receipt-auto-no",onClick:function(){ cambiaReciboAuto(exp,reciboAuto.id,null); }},t("f_recibo_no")),
          receiptCuotas.map(function(q){ return React.createElement("button",{key:"debt-"+q.d.id,type:"button",className:"v4-chip","data-testid":"exp-receipt-debt-"+q.d.id,
            onClick:function(){ setCuota(exp,q.d.id); }},DEUDA_CAT.icon+" "+(String(q.d.name||"").trim()||catName("deudas"))+" · "+tf("pr6_parcial_falta",{c:eur(q.falta)})); })),
        !paymentRelation&&!receiptLinked&&!reciboDe&&!receiptOptions.length&&!receiptPuntuales.length&&!receiptCuotas.length&&React.createElement("div",{className:"hint"},t("f_receipt_none")),
        (mcChannel()==="beta"||diagDebug)&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"exp-receipt-diag",style:{fontSize:12,padding:"4px 10px",marginTop:8},
          onClick:function(){ copiarTexto(reciboDiagText(state,exp),showToast); }},t("f_receipt_diag"))),
    note:React.createElement("div",{className:"v4-ficha-adjust-open"},
      React.createElement("input",{className:"v4-exp-note-in",value:editExp.note||"",maxLength:160,placeholder:t("v4_exp_note_ph"),autoFocus:true,
        onChange:function(e){ const v=e.target.value; setEditExp(function(p){ return Object.assign({},p,{note:v}); }); },
        onBlur:function(){ saveNote(exp,editExp.note); },"aria-label":t("v4_exp_note")})),
    debt:conDeuda&&React.createElement("div",{className:"v4-chips wrap v4-ficha-adjust-open","data-testid":"exp-cuota-de"},
        debtOptions.map(function(d){ const on=exp.category==="deudas"&&exp.debtId===d.id; return React.createElement("button",{key:d.id,type:"button",className:"v4-chip"+(on?" on":""),
          "data-manual":on&&exp.debtManual?"1":null,onClick:function(){ if(!on||!exp.debtManual) setCuota(exp,d.id); }},DEUDA_CAT.icon+" "+(String(d.name||"").trim()||catName("deudas"))); })),
    meta:conMeta&&React.createElement("div",{className:"v4-ficha-adjust-open","data-testid":"exp-meta-options"},
        React.createElement("div",{className:"hint"},t(metaOtraMarca?"f_meta_otra":(metaOpciones.length||exp.goalId)?"f_meta_hint":"f_meta_ninguna")),
        !metaOtraMarca && React.createElement("div",{className:"v4-chips wrap"},
          metaOpciones.map(function(g){ const on=exp.goalId===g.id; return React.createElement("button",{key:g.id,type:"button",className:"v4-chip"+(on?" on":""),"data-testid":"exp-meta-"+g.id,"aria-pressed":on,
            onClick:function(){ if(!on) setMeta(exp,g.id); }},(g.emoji||"🎯")+" "+(String(g.name||"").trim()||t("v4_plan_metas"))); }),
          exp.goalId && React.createElement("button",{type:"button",className:"v4-chip","data-testid":"exp-meta-quitar",onClick:function(){ setMeta(exp,null); }},t("f_meta_quitar"))))
  };
  if(adjustOpen) ultimoAjusteRef.current=adjustOpen;
  const panelVisto=despliegue.vivo?paneles[adjustOpen||ultimoAjusteRef.current]:null;
  const baldosas=[
    conRecibo&&baldosa("receipt","exp-receipt","🧾",t("f_adj_recibo"),t("f_receipt_row"),reciboVal===sinMarca?null:reciboVal),
    conDeuda&&baldosa("debt","exp-debt",DEUDA_CAT.icon,t("f_adj_deuda"),t("f_debt_row"),deudaVal===sinMarca?null:deudaVal),
    conMeta&&baldosa("meta","exp-meta",metaActual&&metaActual.emoji||"🎯",t("f_adj_meta"),t("f_meta_row"),metaVal),
    baldosa("note","exp-note","📝",t("f_note_row"),t("f_note_row"),editExp.note||null),
    // Ya hecha, la baldosa se queda marcada y quieta: el estado lo dice el aviso de debajo.
    canRecognizeWithdrawal(exp)&&React.createElement("button",{key:"retirada",type:"button",className:"v4-ficha-cat v4-ficha-ajuste"+(exp.category==="traspaso"?" on":""),
        "data-testid":"exp-withdrawal","aria-label":t("f_withdraw_action"),"aria-pressed":exp.category==="traspaso",
        disabled:exp.category==="traspaso"||!canRecognizeWithdrawal(exp,state)||!!(retiradaEn&&retiradaEn.status==="pending"),
        onClick:function(){ recognizeWithdrawal(exp); }},
      React.createElement("span",{className:"v4-ficha-cat-icon","aria-hidden":"true"},"🏧"),
      React.createElement("span",null,t("f_adj_retirada")))
  ].filter(Boolean);
  const adjustments=React.createElement("div",{className:"v4-ficha-adjust"},
    /* La misma rejilla que las categorías (tres o cuatro columnas, a la izquierda), pero en chips
       de unos 40 px con icono y texto en línea: no son categorías y no necesitan baldosa alta (crítico
       de la v4: a 360 la segunda fila de baldosas quedaba partida bajo el pie). Una sola (la nota de
       un ingreso) ocupa la fila entera. */
    React.createElement("div",{className:"v4-ficha-cats v4-ficha-ajustes"+(baldosas.length===1?" solo":"")},baldosas),
    retiradaAvisos.length>0 && React.createElement("div",{className:"hint v4-ficha-avisos","data-testid":"exp-withdrawal-info"},retiradaAvisos),
    panelVisto && React.createElement("div",{className:"v4-ficha-fold"+(despliegue.dentro&&adjustOpen?" open":"")},
      React.createElement("div",Object.assign({className:"v4-ficha-fold-in"},adjustOpen?null:{"aria-hidden":"true",inert:""}),panelVisto)),
    exp.notePending&&React.createElement("div",{className:"hint",role:"status","data-testid":"expense-note-pending"},
      t("g_note_unconfirmed")," ",React.createElement("button",{type:"button",className:"btn btn-ghost",onClick:function(){saveNote(exp,exp.note);}},t("g_note_retry"))),
    mcAvisosDe()&&React.createElement("button",{type:"button",className:"btn btn-ghost btn-block","data-testid":"exp-aviso",style:{marginTop:12},onClick:function(){ setAvisoOpen(true); }},t("av_title"))
  );
  const amountChange=auto?function(){ lockedToast(); }:function(updater){
    setEditExp(function(p){ const v=typeof updater==="function"?updater(p.amount):updater; return Object.assign({},p,{amount:v}); });
  };
  const done=function(){
    saveEdit(exp);
    // «Listo» confirma y acompaña el cierre; antes solo se guardaba en segundo plano y la ficha
    // seguía bloqueando toda la pantalla, aunque el dato sí hubiera cambiado (feedback 18/9).
    swipe.close(function(){ onClose(true); });
  };
  const pendingSourceStatus=sourceActionStatus&&sourceActionStatus.id===exp.id?sourceActionStatus:
    ownTransferStatus&&ownTransferStatus.id===exp.id&&ownTransferStatus.status!=="done"?ownTransferStatus:
    incomeTransferStatus&&incomeTransferStatus.status!=="done"?incomeTransferStatus:null;
  /* El aviso de nombre pendiente flota sobre el pie, no dentro del cuerpo: metido entre los
     chips empujaba toda la ficha ~60 px al aparecer (vídeo del 12/11/2026). Y solo sale si la
     subida tarda o la nube la rechazó (`renameAvisoVisible`), no en el segundo normal de vuelo. */
  const renameAviso=renameAvisoVisible(exp.renamePending)&&React.createElement("div",{className:"v4-ficha-aviso",role:"status","data-testid":"expense-rename-pending"},
    React.createElement("span",null,t(exp.renamePending.quarantined?"g_rename_paused":"g_rename_pending")),
    React.createElement("button",{type:"button",className:"btn btn-ghost",onClick:function(){saveEdit(exp,{merchant:exp.renamePending.merchant,retryRename:true});}},t("g_note_retry")));
  const footer=React.createElement("div",{className:"v4-ficha-foot"},
    renameAviso,
    React.createElement("button",{type:"button",className:"v4-ficha-del",onClick:doDel},"🗑 "+t(isIncome?"f_del_in":"f_del")),
    React.createElement("span",{className:"v4-ficha-saved"},t(pendingSourceStatus?(pendingSourceStatus.status==="pending"?"f_source_pending":"f_source_unconfirmed"):withdrawalStatus && withdrawalStatus.id===exp.id && withdrawalStatus.status!=="done"
      ? (withdrawalStatus.status==="pending"?"f_withdraw_pending":"f_withdraw_unconfirmed") : "f_autosaved")),
    React.createElement("button",{type:"button",className:"v4-ficha-done",onClick:done},t("done")));
  const main=ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet v4-exp-sheet",style:{maxHeight:"calc(90dvh / var(--zoom,1))"},ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }}, swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        trMonthlyProposal(state,exp,Date.now())&&React.createElement("div",{className:"hint",style:{padding:"8px 16px"},"data-testid":"tr-monthly-proposal"},
          React.createElement("span",null,t("tr_monthly_question")),
          React.createElement("button",{type:"button",className:"btn btn-ghost",disabled:!!(monthlyStatus&&monthlyStatus.id===exp.id&&monthlyStatus.status==="pending"),onClick:function(){confirmMonthlyInvestment(exp);},"data-testid":"tr-monthly-confirm"},t("tr_monthly_title"))),
        React.createElement(ExpenseFichaLayout,{kind:editExp.income?"ingreso":"gasto",onKind:function(k){
            if(auto){ lockedToast(); return; }
            const income=k==="ingreso"; setEditExp(function(p){ return Object.assign({},p,{income:income}); }); saveEdit(exp,{income:income});
          },dateLabel:fmtIsoCorto(dateIso),onDate:function(){ setCalOpen(function(v){ return !v; }); setBankOpen(false); },
          amount:String(editExp.amount||"0"),amountEmpty:!editExp.amount,currency:"€",locked:auto,onLocked:lockedToast,focused:editaImporte&&!auto,
          concept:editExp.merchant,onConcept:function(v){ setEditExp(function(p){ return Object.assign({},p,{merchant:v}); }); },onConceptBlur:closeSave,fxHint:fxHint,
          payRow:payRow,afterMeta:afterMeta,categoryItems:fichaCats,allCategoryItems:catList,category:exp.category,
          sub:subOf(exp,state),onSub:setSub?function(v){ setSub(exp,v); }:undefined,
          onCategory:function(id){ setCat(exp,id); },onAllCategories:function(){ setAllCatsOpen(true); },catsIngreso:true,adjustments:adjustments,
          numpadOpen:editaImporte&&!auto,onAmount:function(){ setAdjustOpen(null); setEditaImporte(function(v){ return !v; }); },onCloseNumpad:function(){ setEditaImporte(false); },
          numpad:React.createElement(NumPad,{value:editExp.amount,onChange:amountChange}),footer:footer,testPrefix:"exp"})
      )
    ),document.body);
  return React.createElement(React.Fragment,null,main,
    React.createElement(ExpenseCategorySheet,{open:allCatsOpen,onClose:function(){ setAllCatsOpen(false); },items:catList,selected:exp.category,onPick:function(id,sub){ setCat(exp,id,false,sub); }}),
    avisoOpen&&ReactDOM.createPortal(React.createElement(AvisosPanel,{exp:exp,state:state,showToast:showToast,onClose:function(){ setAvisoOpen(false); }}),document.body));
}

/* Solo el presupuesto del día a día. El «Ahorro al mes» que vivió aquí (25-30/11/2026) se quitó por orden del dueño
   («que se deje como estaba antes, que ya la zona de metas me va molando muchísimo más»): el ahorro se lleva en Metas.
   `state.ahorroMes` se queda guardado (no se borra un dato suyo), pero ya no lo lee nadie.
   Sin notas de lo apartado ni de la despensa: las quitó el dueño el 23/12/2026 («cuanto menos texto, mejor»). La cuenta
   del límite está en Plan, en el detalle de Gastos. */
function BudgetSheet({open, budget, state, onClose, onSave}){
  /* Lo que propone el Plan (`limiteSugerido`). Solo con la hoja abierta: cerrada sigue montada en Inicio y recorrería el
     histórico con cada gasto. El día va en las dependencias: con la hoja abierta a medianoche seguía la cuenta del mes anterior.
     Sin presupuesto guardado se parte de esa cifra; los 700 € quedan para cuando no hay propuesta. */
  const hoy=open?madridYmdParts(Date.now()):null;
  const propuesta=useMemo(function(){ return open&&state?limiteSugerido(state,Date.now()):null; },[hoy&&hoy.ym+"-"+hoy.d].concat(RPT_DEPS_REPARTO(state||{})));
  // Recién actualizada puede tener aún los idiomas de antes, sin estos textos: hasta que lleguen no se propone, que saldrían las claves.
  const sug=t("v4_budget_usar")==="v4_budget_usar"?null:propuesta;
  const partida=Math.max(100, Math.round(budget||(sug?sug.c/100:700)));
  /* `mano` es lo elegido en esta apertura (− + o «Usar»). Sin elegir se ve `partida`, que sigue a los datos: con la hoja abierta antes de que
     llegaran se quedaba en los 700 € de relleno y «Guardar» los guardaba (repaso del 23/12/2026). */
  const [mano,setMano]=useState(null), b=mano==null?partida:mano;
  const suma=function(n){ setMano(function(x){ return Math.max(100,(x==null?partida:x)+n); }); };
  /* Al abrir, la cifra vuelve a la guardada ANTES del primer pintado: la hoja no se desmonta al cerrarse, y reiniciarla
     en un efecto pintaba un instante la de la vez anterior (el parpadeo). */
  const [vistaAbierta,setVistaAbierta]=useState(!!open);
  if(!!open!==vistaAbierta){
    setVistaAbierta(!!open);
    if(open) setMano(null);
  }
  useEffect(function(){ if(open) setMano(null); },[open,budget]);
  const swipe=useSheetSwipe(!!open, onClose,{closeMs:320,snapMs:300,
    closeEase:"cubic-bezier(.22,1,.36,1)",snapEase:"cubic-bezier(.22,1,.36,1)"});
  useBackClose(!!open, swipe.close);
  if(!open) return null;
  /* De dónde sale la propuesta, en una línea: sin céntimos y con el símbolo solo al final. Lo que ya apartan las metas no va aquí, porque
     Inicio lo quita después. La palabra del ahorro es la del Plan: con los idiomas de antes en la caché, una clave nueva saldría cruda. */
  const L=sug&&limiteCuenta(sug,DISP.k), trozos=[];
  if(L){
    const num=function(n){ return eur0(n/DISP.k).slice(0,-1-DISP.sym.length); };
    [["s",L.s],["r",L.r],["d",L.d]].forEach(function(x){ if(x[1]>0) trozos.push(tf("v4_budget_sug_"+x[0],{x:num(x[1])})); });
    if(L.a>0) trozos.push(t("rpt_aho").toLowerCase()+" "+num(L.a));
  }
  const cuenta=L?trozos.join(" − ")+(L.a<=0&&L.q!==Math.round(sug.c/100*DISP.k)?" = "+eur0(L.q/DISP.k):" "+DISP.sym):"";
  return ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet v4-budget-sheet",ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }}, swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        React.createElement("div",{className:"v4-sheet-body"},
          React.createElement("div",{className:"serif",style:{fontSize:22,fontWeight:550,marginBottom:8}}, t("v4_budget_sheet")),
          React.createElement("p",{style:{color:"var(--muted)",fontSize:13.5,lineHeight:1.45,margin:"0 0 18px"}}, t("v4_budget_sheet_h")),
          React.createElement("div",{className:"v4-ob-stepper"},
            React.createElement("button",{type:"button","aria-label":"−",onClick:function(){ suma(-50); }},"−"),
            React.createElement("div",{className:"serif num"}, eur0(b)),
            React.createElement("button",{type:"button","aria-label":"+",onClick:function(){ suma(50); }},"+")
          ),
          /* La propuesta y de dónde sale. Pone la cifra en el contador y nada más: se guarda con «Guardar» (21/12/2026). */
          sug&&React.createElement("div",{style:{marginTop:14,textAlign:"center",containerType:"inline-size"}},
            React.createElement("button",{type:"button",className:"chip"+(b===sug.c/100?" active":""),"aria-pressed":b===sug.c/100,"data-testid":"budget-sheet-sugerido",
              onClick:function(){ setMano(sug.c/100); }}, tf("v4_budget_usar",{x:eur0(sug.c/100)})),
            // Una sola línea siempre: si no cabe (letra Enorme, cifras largas), encoge la letra según lo que mida el texto.
            React.createElement("p",{className:"hint","data-testid":"budget-sheet-sugerido-cuenta",style:{margin:"8px 0 0",whiteSpace:"nowrap",fontSize:"min(12px,"+Math.floor(2050/cuenta.length)/10+"cqi)"}}, cuenta))),
        React.createElement("button",{className:"v4-cta",style:{marginTop:18},onClick:function(){ onSave(b); swipe.close(); }}, t("save"))
      )
    ), document.body);
}
