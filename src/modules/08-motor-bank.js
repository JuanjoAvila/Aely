/* ============================================================
   CAPA 2 — Open Banking: el saldo real del banco re-ancla el motor.
   ============================================================ */
// Mapea el nombre del banco de Enable Banking ("Banco de Sabadell", "MyInvestor Banco"…)
// a la entidad de la app (sabadell, revolut, myinvestor…). null si no casa con ninguna.
function entFromAspsp(name){
  const n=String(name||"").toLowerCase();
  for(const k in ENT){
    if(k==="familia") continue;
    if(n.indexOf(k)>=0 || n.indexOf(String(ENT[k].label).toLowerCase())>=0) return k;
  }
  return null;
}
/* Banco propio que RECIBE un traspaso previsto, o null si ese dinero sale de tus cuentas.
   Antes el traspaso restaba en el origen y no sumaba en ningún sitio: «¿Te llega?» decía que
   faltaba dinero en el banco al que se lo ibas a mandar (auditoría de Recibos, P1-12).
   Es la ÚNICA regla: la leen el saldo (`monthNetForAccount`, 07), el previsto a fin de mes
   (`totals`, 11) y el recorrido (`pendingWalkEvents`); si una suma y otra no, la cifra
   salta al pasar el día (por eso se retiró el primer intento, 9/11/2026).
   · Solo abona en un banco con cuenta de recibos: es donde el saldo sigue al calendario.
   · Una cuenta de gasto diario, con recarga o sin ella, tampoco: la llegada entra como
     movimiento y ya la cuenta el saldo; abonarla aquí la sumaba dos veces (revisión 227).
   · `trasAbonoDesde` (aaaammdd, se sella al cargar) es el día en que esta regla llegó a la
     cartera: lo de ese día o antes no abona, o el saldo de una cuenta a mano subiría de golpe
     por un traspaso que quizá ya llevaba dentro. Sin sello no abona nada (lo de siempre). */
function flowAbonaEn(s,f,y,m){
  if(!s||!f||f.kind!=="transfer"||!f.to||f.to===(f.from||"sabadell")||s.trasAbonoDesde==null) return null;
  const cs=(s.accounts||[]).filter(function(a){ return a&&a.ent===f.to; });
  if(!cs.some(accFixed)||cs.some(function(a){ return a.spendFrom; })) return null;
  return y*10000+m*100+(flowDay(f,y,m)||99)>Number(s.trasAbonoDesde) ? f.to : null;
}
function sellarAbonoTraspasos(s){
  if(!s||s.trasAbonoDesde!=null) return s;
  const n=new Date();
  return Object.assign({},s,{trasAbonoDesde:n.getFullYear()*10000+(n.getMonth()+1)*100+n.getDate()});
}
/* Un ingreso previsto puede entrar antes de su día editable. El saldo del banco ya lo incluye:
   volver a proyectarlo sumaría la misma nómina dos veces (feedback 27/9). Solo adelantamos el
   estado con UN abono confirmado en ese banco y mes; otro ingreso similar queda pendiente. */
function flowEarlyBankMatches(s,f,y,m,today){
  // Un traspaso a otro banco tuyo es, para el que lo recibe, una entrada más (`flowAbonaEn`).
  if(!f||!(Number(f.amount)>0)||(f.kind!=="income"&&!flowAbonaEn(s,f,y,m))) return [];
  const planned=flowDay(f,y,m);
  if(planned==null) return [];
  const bank=f.to||"sabadell", ym=y+"-"+String(m).padStart(2,"0"), amount=flowImporteEn(s,f,y,m);
  // El extracto va por entidad, no por cuenta. Con dos cuentas de recibos del mismo banco no se
  // sabe en cuál entró la nómina, y adelantarla movería el neto de la que lo carga sin pruebas.
  if(cuentasFijas(s,bank)>1) return [];
  return (s.bankTx||[]).filter(function(tx){
    if(!tx||tx.ent!==bank||!(Number(tx.amount)<0)||String(tx.date||"").slice(0,7)!==ym) return false;
    if(String(tx.status||"").toUpperCase()!=="BOOK") return false;
    const day=recDay(tx.date);
    if(day==null||day>today||day>=planned||planned-day>7) return false;
    // «No es este» desde Plan también lo aparta del extracto: si no, la volvía a dar por llegada.
    if(reciboVetado(s,flowVetoId(f),fixedPaymentIdentity(tx.ent,tx))||flowNoDicho(s,f,tx,tx.ent)) return false;
    const actual=-Number(tx.amount);
    return recNameMatch(f.name,tx.merchant) ? recAmtClose(amount,actual) : Math.abs(amount-actual)<=0.01;
  });
}
function flowEarlyBankTx(s,f,y,m,today){
  const matches=flowEarlyBankMatches(s,f,y,m,today);
  if(matches.length!==1) return false;
  const tx=matches[0], actual=-Number(tx.amount), bank=f.to||"sabadell";
  return (s.flows||[]).some(function(other){
    if(!other||other===f||!(Number(other.amount)>0)) return false;
    const sameBank=other.kind==="income"?(other.to||"sabadell")===bank
      :other.kind==="transfer"&&other.to===bank;
    return sameBank&&flowOccursIn(other,m,y)&&recAmtClose(flowImporteEn(s,other,y,m),actual);
  }) ? false : tx;
}
function flowBankPaid(s,f,y,m,today){ return !!flowEarlyBankTx(s,f,y,m,today); }
function flowConfirmedDay(f,y,m){
  return f&&f.paidYm===y*12+m && f.paidDay!=null
    && f.paidBank===(f.to||"sabadell") && (f.paidAmount===Number(f.amount)||f.nominaMaterial&&f.nominaMaterial.valor===Number(f.amount)&&f.paidYm<f.nominaMaterial.desde&&f.paidAmount===f.nominaMaterial.previo)
    ? f.paidDay : null;
}
/* Un traspaso tiene dos patas. La que SALE va por calendario (el extracto del destino no dice
   si el origen es una cuenta a mano que aún no lo ha restado); la que LLEGA puede adelantarse
   si el banco que recibe ya la trae, igual que una nómina (`flowLlegoIn`). */
function flowPaidIn(s,f,y,m,today){
  return f&&f.kind==="transfer" ? flowPaid(f,y,m,today) : flowLlegoIn(s,f,y,m,today);
}
function flowLlegoIn(s,f,y,m,today){
  const confirmed=flowConfirmedDay(f,y,m);
  return flowPaid(f,y,m,today) || confirmed!=null&&confirmed<=today
    || flowAdelantado(s,f,y,m)!=null || flowBankPaid(s,f,y,m,today);
}
/* El saldo guardado se calculó con la fecha PREVISTA. Al guardar una confirmación anterior,
   desplazamos la base exactamente lo que cambia el saldo pintado: instalar la actualización o
   recibir la misma cartera en otro móvil no debe añadir 2.000 € de golpe (feedback 27/9).
   Solo guarda la fecha mínima confirmada; el extracto bancario no viaja a la nube. */
function keepShownAcrossFlows(s,flows){
  if(flows===(s.flows||[])) return s;
  /* Enlazar o soltar un movimiento sin tocar el ancla es una respuesta (`flowAdelantado`): cambia la cifra a propósito. Conservar la
     de antes dejaba la nómina contada dos veces dentro del `value`. */
  const sin=function(l){ return JSON.stringify(l,function(k,v){ return k==="llegadas"?undefined:v; }); };
  if(sin(flows)===sin(s.flows||[])) return Object.assign({},s,{flows:flows});
  const before=insumosSaldoGasto(s), marked=Object.assign({},s,{flows:flows});
  const after=insumosSaldoGasto(marked);
  const inputs=function(x){ return {injTR:x.injTR,spentByBank:x.spentByBank,
    paidNetByBank:x.paidNetByBank,roundup:x.roundup,monthlyInvest:x.monthlyInvest}; };
  const oldInput=inputs(before), newInput=inputs(after);
  const accounts=(s.accounts||[]).map(function(a){
    const oldShown=saldoCuentaMostrada(a,oldInput), newShown=saldoCuentaMostrada(a,newInput);
    const diff=+((oldShown-newShown).toFixed(2));
    // Conservar lo pintado no cambia con qué reglas se ancló: la marca sigue al `value` (`conValor`, 07).
    // Sin ella, una nómina adelantada quitaba la corrección de H3 (1.000 → 970; revisión de 240-dinero, P2).
    return Math.abs(diff)>0.005 ? conValor(a,+((a.value||0)+diff).toFixed(2)) : a;
  });
  return Object.assign({},marked,{accounts:accounts});
}
function reconcileEarlyIncomeAnchors(s,y,m,today){
  s=nominaProxMaterializa(nominaProxAdopta(s,Date.now()),Date.now());
  if(!s || !(s.bankTx||[]).length) return s;
  const flows=(s.flows||[]).map(function(f){
    if(!flowOccursIn(f,m,y)) return f;
    if(flowConfirmedDay(f,y,m)!=null){
      // Un segundo abono compatible vuelve ambigua la atribución inicial; no se borra por
      // ausencia de feed, que puede ser parcial o fallar en otro móvil. Si la sacó un movimiento
      // que él eligió en Plan (`flowEnlazar`), ya no es ambigua: lo dijo él.
      if(flowFilaEnlazada(s,f,y,m,today)||flowEarlyBankMatches(s,f,y,m,today).length<2) return f;
      const n=Object.assign({},f);
      delete n.paidYm; delete n.paidDay; delete n.paidBank; delete n.paidAmount;
      return n;
    }
    const tx=flowEarlyBankTx(s,f,y,m,today);
    if(!tx) return f;
    return Object.assign({},f,{paidYm:y*12+m,paidDay:recDay(tx.date),
      paidBank:f.to||"sabadell",paidAmount:Number(f.amount)});
  });
  if(flows.every(function(f,i){ return f===(s.flows||[])[i]; })) return s;
  return keepShownAcrossFlows(s,flows);
}
/* LO QUE ENTRA, CON EL CICLO DE UN RECIBO (petición del dueño, 12/11/2026: «la tarjeta de nómina y
   traspasos, que también se enlacen con Gastos como el resto de recibos… sale en "Lo que aún
   entrará" y luego se pierde, no se contabiliza»). Hasta ahora una entrada prevista pasaba a hecha
   con solo pasar su día, sin decir con qué movimiento: desaparecía de Plan aunque no hubiera
   llegado nada. Ahora, como un recibo, llega cuando hay un movimiento de Gastos que la acredita
   —el que él eligió (`llegadas[ym].expenseId`) o el único que se ve sin dudas—, o cuando dice «Lo
   recibí de otra forma» (`llegadas[ym].mano`, el día). Sin eso sigue en «Lo que aún entrará»
   aunque haya pasado su día, como un recibo sigue en «No ha llegado».
   ⚠ Es PRESENTACIÓN. El saldo, «¿Te llega?» y los totales siguen con su regla de siempre
   (`flowLlegoIn`: calendario, o el abono del extracto del banco que lo recibe si llega antes).
   Lo único que escribe dinero es lo mismo que ya escribía el extracto: si el movimiento elegido es
   ese abono, del banco que lo recibe y ANTES de su día, se ancla igual (`paidYm/paidDay`, con
   `keepShownAcrossFlows`) para que el saldo, que ya lo trae, no lo sume otra vez el día previsto.
   «Lo recibí de otra forma» no mueve nada: en una cuenta a mano no se sabe si entró en ella o
   fuera, y lo prudente es no cambiar lo que el saldo ya hacía.
   «No es este» se guarda en `reciboNo` con la clave `flow:<id>`, que ya viaja y se une por hora. */
const FLOW_LLEGADA_MESES=14;
function flowVetoId(f){ return "flow:"+(f&&f.id); }
function flowLlegadaGuardada(f,y,m){ const l=f&&f.llegadas&&f.llegadas[y*12+m]; return l&&typeof l==="object"?l:null; }
function flowLlegadaFila(f,y,m){ const l=flowLlegadaGuardada(f,y,m); return l&&l.expenseId!=null?l:null; }
function flowLlegadaAMano(f,y,m){ const l=flowLlegadaGuardada(f,y,m), d=l&&l.expenseId==null?Number(l.mano):NaN; return d>=1&&d<=31?d:null; }
// Banco donde ENTRA el dinero (nómina: `to`; traspaso: el tuyo que lo recibe) y donde SALE (traspaso).
// Todo lo que dice un movimiento, para buscar palabras.
function textoFila(x){ return recNorm([x.merchant,x.obName,x.concept,x.note].join(" ")); }
// Cuántas cuentas de recibos hay en ese banco: con dos no se sabe en cuál entró.
function cuentasFijas(s,ent){ return (s.accounts||[]).filter(function(a){ return a&&a.ent===ent&&accFixed(a); }).length; }
function flowBancoEntra(f){ return f.kind==="income"?(f.to||"sabadell"):f.kind==="transfer"?(f.to||null):null; }
function flowBancoSale(f){ return f.kind==="transfer"?(f.from||"sabadell"):null; }
function flowLlegadasCon(ll,ym,v){
  const out={};
  Object.keys(ll||{}).forEach(function(k){ if(Number(k)>ym-FLOW_LLEGADA_MESES&&Number(k)!==ym) out[k]=ll[k]; });
  if(v) out[ym]=v;
  return out;
}
// Un movimiento que ya es de otra cosa (recibo, cuota, meta), repetido, pendiente o borrado no acredita nada.
function flowFilaLibre(x,deleted){
  if(!x||!x.id||x.possibleDup||x.obPending||x.reciboId||x.debtId||metaDeGasto(x)) return false;
  if(x.status&&String(x.status).toUpperCase()!=="BOOK") return false;
  if((x.cur||x.currency)&&String(x.cur||x.currency).toUpperCase()!=="EUR") return false;
  return isFinite(Number(x.amount))&&Number(x.amount)!==0&&!expenseIsTombstoned(x,deleted);
}
/* Banco y sentido: a una nómina solo la acredita un ingreso del banco donde entra (un traspaso
   entre tus cuentas no es una nómina); a un traspaso, lo que llega al banco que lo recibe o lo que
   sale del que lo manda. */
function flowFilaEncaja(f,x){
  const a=Number(x.amount), b=expenseBankOf(x);
  // La aportación del hogar y su previsión solo se casan entre ellas (01/12/2026).
  if(f.kind==="income"&&!!f.hogar!==!!CAT_HOGAR_IN[x.category]) return false;
  if(f.kind==="income") return a<0&&b===flowBancoEntra(f)&&x.category!=="traspaso";
  if(f.kind==="transfer") return a<0&&!!f.to&&b===f.to||a>0&&b===flowBancoSale(f);
  return false;
}
/* EL MISMO IMPORTE EN OTRO BANCO TUYO (su prueba de la 4.26.231, 13/11/2026): la entrada «YouTube y móvil
   <persona>» estaba puesta en Trade Republic y la persona le pagó los 15 € en Sabadell; «¿Cuál es el
   ingreso?» solo enseñaba Trade Republic y el de Sabadell no salía ni a mano. Un ingreso del importe
   EXACTO en otro banco se puede elegir (y sale arriba, entre los parecidos); casar SOLO, únicamente si
   es el pago de la persona de la que esa entrada es gemela (`flowFilaAuto`, `flowPagoGemela`). No ancla
   nada: el ancla del saldo exige el banco que lo recibe (`flowEnlazar`). */
function flowFilaOtroBanco(f,x,importe){
  const a=Number(x.amount), b=expenseBankOf(x);
  return f.kind==="income"&&a<0&&!!b&&b!=="efectivo"&&b!==flowBancoEntra(f)&&x.category!=="traspaso"&&!!f.hogar===!!CAT_HOGAR_IN[x.category]
    &&Math.round(-a*100)===Math.round(Number(importe==null?f.amount:importe)*100);
}
function flowFilaEncajaO(f,x,importe){ return flowFilaEncaja(f,x)||flowFilaOtroBanco(f,x,importe); }
/* EL ADELANTO QUE CRUZA DE MES (su prueba de la 230, 12/11/2026: los traspasos del día 1 a Trade
   Republic y a MyInvestor salían «sin movimiento del banco» y los había hecho el 30 de octubre).
   Las vallas son las de siempre —importe parecido y como mucho 7 días antes de su día—, pero contadas
   en días de verdad: el 30 de octubre está a 2 días del 1 de noviembre, no «en otro mes». Las filas se
   agrupan por mes una vez por lista de gastos (`fixedPaymentExpenses` cachea UN mes: pedirle dos
   alternos lo reconstruía en cada consulta). Es solo lo que se ve: el ancla del saldo sigue siendo
   del mismo mes (`flowEnlazar`, `flowEarlyBankMatches`). */
const FLOW_ADELANTO=7;
const flowFilasIdx=new WeakMap();
function flowFilasDelMes(s,ym){
  const ex=s&&s.expenses;
  if(!Array.isArray(ex)) return [];
  let idx=flowFilasIdx.get(ex);
  if(!idx){
    idx=new Map();
    // Lo que ENTRA va además aparte («2026-12<»): buscar una nómina miraba uno a uno todos los gastos de un año (28/12/2026).
    const pon=function(k,x){ const l=idx.get(k); if(l) l.push(x); else idx.set(k,[x]); };
    ex.forEach(function(x){ if(!x) return; const k=diaMadrid(x.date).slice(0,7); pon(k,x); if(Number(x.amount)<0) pon(k+"<",x); });
    flowFilasIdx.set(ex,idx);
  }
  return idx.get(ym)||[];
}
function flowYm(y,m){ return y+"-"+String(m).padStart(2,"0"); }
function flowMesAntes(y,m){ return m===1?[y-1,12]:[y,m-1]; }
function flowMesDespues(y,m){ return m===12?[y+1,1]:[y,m+1]; }
// Día de un movimiento contado desde el mes (y,m): el 1 es 1 y el último del mes anterior, 0.
function flowDiaRel(x,y,m){
  const p=diaMadrid(x&&x.date).split("-"), yy=+p[0], mm=+p[1], dd=+p[2];
  if(!(yy>0&&mm>=1&&mm<=12&&dd>=1&&dd<=31)) return null;
  return Math.round((Date.UTC(yy,mm-1,dd)-Date.UTC(y,m-1,1))/864e5)+1;
}
/* ¿Es la entrada de ESTE mes la más cercana a ese movimiento? Un traspaso del día 1 hecho el 30 es del
   mes siguiente (a 2 días), no un retraso de 29 días del suyo: sin esto el mismo movimiento lo
   reclamaban los dos meses. Un mes vecino solo cuenta si el movimiento cabe en su ventana. */
function flowEsSuMes(f,x,y,m){
  const rel=flowDiaRel(x,y,m), pl=flowDay(f,y,m);
  if(rel==null||pl==null) return true;
  const dist=Math.abs(rel-pl);
  return ![flowMesAntes(y,m),flowMesDespues(y,m)].some(function(o){
    if(!flowOccursIn(f,o[1],o[0])) return false;
    const p=flowDay(f,o[0],o[1]), r=flowDiaRel(x,o[0],o[1]);
    return p!=null&&r!=null&&r>=p-FLOW_ADELANTO&&Math.abs(r-p)<dist;
  });
}
/* Lo que se puede elegir a mano en «¿Cuál es el ingreso?»: del mes, hasta hoy, que encaje y que no
   haya elegido ya él para OTRA entrada (ni para esta misma en un mes de al lado). Del mes anterior,
   solo lo que cabe en el adelanto de su día. Un movimiento del que dijo «No es este» sigue en la lista:
   elegirlo luego lo deshace (lo último que dice manda, como en los recibos). */
function flowFilasElegibles(s,f,y,m,today){
  const usadas=new Set(), deleted=expenseDeletedSet(s), out=[], antes=flowMesAntes(y,m), despues=flowMesDespues(y,m);
  (s.flows||[]).forEach(function(o){
    if(!o) return;
    if(o!==f&&o.id!==f.id){ const l=flowLlegadaFila(o,y,m); if(l) usadas.add(l.expenseId); }
    [antes,despues].forEach(function(v){ const l=flowLlegadaFila(o,v[0],v[1]); if(l) usadas.add(l.expenseId); });
    // Lo que dijo que era otra entrada adelantada tampoco paga esta.
    const ad=o.id!==f.id&&adelantoSi(s,o,y,m), ax=ad&&adelantoFila(s,ad); if(ax) usadas.add(ax.id);
  });
  flowFilasDelMes(s,flowYm(y,m)).forEach(function(x){
    const d=recDay(x.date);
    if(d!=null&&d<=today&&!usadas.has(x.id)&&flowFilaEncajaO(f,x,flowImporteEn(s,f,y,m))&&flowFilaLibre(x,deleted)) out.push(x);
  });
  const planned=flowDay(f,y,m);
  if(planned!=null&&planned-FLOW_ADELANTO<1) flowFilasDelMes(s,flowYm(antes[0],antes[1])).forEach(function(x){
    const rel=flowDiaRel(x,y,m);
    if(rel!=null&&rel>=planned-FLOW_ADELANTO&&!usadas.has(x.id)&&flowFilaEncajaO(f,x,flowImporteEn(s,f,y,m))&&flowFilaLibre(x,deleted)) out.push(x);
  });
  return out;
}
// Lo que contestó en Gastos vale también para lo que se casa solo, con fila o con extracto (28/12/2026): la que dijo que no, y las
// demás cuando dijo de cuál es. Con la fila delante se sabe si es otra: dos sueldos de 1.200 del mismo pagador el día 17, el «sí» a uno
// callaba el otro y se sumaba dos veces. El extracto no trae el id de la fila: vale la de su día e importe, salvo que ese día llegara
// otra igual con otro nombre y sea esa (los dos sueldos de 2.000 el día 25).
function flowNoDicho(s,f,x,ent,fila){
  const id=String(f.id);
  const otra=function(v){
    const z=adelantoFila(s,v), q=flowQuien(x);
    return !!z&&z.id!==x.id&&(!!fila||flowQuien(z)!==q&&adelantoFilas(s,String(x.date).slice(0,10)).some(function(w){
      return w.id!==z.id&&flowQuien(w)===q&&Number(w.amount)===Number(x.amount)&&String(w.date).slice(0,10)===v.a[1]&&expenseBankOf(w)===ent; }));
  };
  return adelantoDichos(s).some(function(d){
    const v=d.v, a=v.a;
    return (v.r==="no"?adelantoNegadas(v).indexOf(id)>=0:v.r==="si"&&v.f!==id&&s.flows.some(function(o){ return o&&String(o.id)===v.f; }))
      &&a[0]===ent&&a[1]===String(x.date).slice(0,10)&&a[2]===Number(x.amount)&&adelantoDe(s,v.e).r===v.r&&!otra(v);
  });
}
function flowFilaVetada(s,f,x){
  return flowNoDicho(s,f,x,expenseBankOf(x),true)||reciboVetado(s,flowVetoId(f),reciboNoIdentidad(x),x.id)||reciboVetado(s,flowVetoId(f),fixedPaymentIdentity(expenseBankOf(x),x));
}
function flowSuNombre(f,x){ return recNameMatch(f.name,x.obName!=null?x.obName:x.merchant)||recNameMatch(f.name,x.merchant); }
/* El casado solo, estricto como el del extracto (`flowEarlyBankMatches`): con el nombre, importe
   parecido (`recAmtClose`); sin él, al céntimo. Desde 7 días antes de su día, aunque caigan en el mes
   anterior. */
function flowFilaCasa(s,f,x,y,m){
  const planned=flowDay(f,y,m), d=flowDiaRel(x,y,m), amt=Math.abs(Number(x.amount)), want=flowImporteEn(s,f,y,m);
  if(!(want>0)||d==null||planned!=null&&d<planned-FLOW_ADELANTO) return false;
  return (flowSuNombre(f,x) ? recAmtClose(want,amt) : flowImporteCasiExacto(f,want,amt))&&!flowFilaVetada(s,f,x);
}
// Solo lo que entra; para un traspaso, que también sale, `flowFilasDelMes`.
function flowFilasDe(s,meses){ return meses.reduce(function(l,q){ return l.concat(flowFilasDelMes(s,flowYm(q[0],q[1])+"<")); },[]); }
function flowQuien(x){ return recNorm(x.obName||x.merchant); }
/* LA NÓMINA DEL DÍA 1 QUE LLEGÓ EL 30 O EL 31 (27/12/2026). El saldo leído ese día ya la traía, y desde el día 1 el calendario
   la sumaba otra vez: 5.000 con 3.500 en el banco hasta volver a leer. Es lo de la cuota (`cuotasAdelantadasAlCerrar`, 07) con lo
   que entra, y se arregla en el mismo sitio, el cierre del mes (y, m) → [{f, sig}] entradas que esa cuenta ya lleva dentro y el
   calendario vuelve a sumar: del mes siguiente (`sig`), o de este si su día es posterior a la lectura (la del 28 que llegó el 25).
   Aquí no vale exigir un único candidato, como al anclar dentro del mes (`flowEarlyBankTx`): con la paga extra el mismo día da igual
   cuál de las dos sea la nómina, el calendario la suma una vez de más. Si él ya dijo cuál era (`flowAdelantado`), esa ya no se suma. Por eso se reparten: cada movimiento, a una sola entrada,
   también las de este mes, empezando por la que más se le parece y sin dejar ninguna fuera si hay otro reparto. Con su nombre
   vale aunque venga subida o junto con la extra; un anticipo, no.
   La lleva dentro si se leyó con ella o si resta sus propios movimientos (gasto diario): la que llegó tras la lectura no estaba.
   SIN CUENTA DIARIA, HASTA 12 DÍAS ANTES (28/12/2026): ahí el mes no se cerraba nunca y la nómina de Navidad cobrada el 24
   cuadraba sola; al cerrarlo, con ese margen se sumaba otra vez (6.025 → 7.675). A 13 días ya cabe una segunda paga. Lo que trae su nombre es la del que viene si le queda
   más cerca que la de su propio mes (`flowEsSuMes`) y no es la que otra entrada parecida cobró en su día: «Nómina» el 28 se quedaba con
   la de «Nómina pareja» del 30 y julio salía sin ella. La extra que no lo diga se toma por ella: el saldo se queda corto hasta leer
   el banco, como antes de cerrar. Con cuenta diaria eso sería un fallo nuevo: sigue en 7 días.
   LO QUE HAGA AQUÍ SIN PREGUNTAR NO SE AFINA MÁS (28/12/2026): cada regla nueva que acertaba en una casa quitaba o ponía 2.000 en otra, y
   callada. Lo dudoso se pregunta (`adelantoPreguntas`) y solo la respuesta cambia el reparto. `todas`: también las que ya no se
   suman dos veces, para saber de quién es cada movimiento. */
function entradasAdelantadasAlCerrar(s,a,y,m,r,todas){
  const sig=flowMesDespues(y,m), del=expenseDeletedSet(s), l=new Date(r||0), leido=r>0?dayKey(l):"";
  const filas=flowFilasDe(s,[[y,m]]).filter(function(x){
    const d=diaMadrid(x.date);
    return expenseBankOf(x)===a.ent&&flowFilaLibre(x,del)&&(accDaily(a)&&expenseCountsCash(x,s)||d<leido||d===leido&&!a.balanceStale);
  });
  if(!filas.length) return [];
  const pares=[], de=new Map(), dia=leido.slice(0,7)===flowYm(y,m)?l.getDate():0;
  // Lo que él enlazó a mano, o dijo que era, ya tiene dueña: solo cuenta para esa entrada y ese mes.
  const dicha=filas.map(function(x){ const g=adelantoDe(s,nominaFila(x)), f=g&&g.r==="si"&&s.flows.find(function(q){ return q&&String(q.id)===g.v.f; }); return f&&!flowFilaVetada(s,f,x)?f.id+"|"+g.v.m:null; });
  const suya=function(x,j){ if(dicha[j]) return dicha[j]; let k=null; (s.flows||[]).forEach(function(f){ const ll=f&&f.llegadas||{}; Object.keys(ll).forEach(function(n){ if(ll[n]&&ll[n].expenseId===x.id) k=f.id+"|"+n; }); }); return k; };
  const duenas=filas.map(suya), sinDiaria=!s.accounts.some(function(q){ return q.spendFrom; });
  const lejos=function(f,x,dist){
    if(!sinDiaria||!nombre(f,x)||ADELANTO_NO_RE.test(textoFila(x))) return false;
    if(s.flows.some(function(q){
      const p=q&&q!==f&&flowOccursIn(q,m,y)?flowDay(q,y,m):null, de=function(z){ return nombre(q,z)&&recAmtClose(Number(q.amount),-Number(z.amount))?Math.abs(recDay(z.date)-p):99; };
      return p!=null&&de(x)< -dist&&!filas.some(function(z){ return de(z)<de(x); });
    })) return false;
    const g=adelantoDe(s,nominaFila(x)); return !(g&&g.r==="no");
  };
  // Con dos nóminas, la palabra «nómina» la comparten: manda la que lleva su nombre entero (2) sobre la que solo se parece (1),
  // y no se la quita ninguna que no lo lleve: con importes casi iguales, la extra de una pasaba por la nómina de la otra.
  const nombre=function(f,x){ const v=[x.obName,x.merchant].filter(Boolean), n=recNorm(f.name); return n&&v.some(function(q){ return recNorm(q).indexOf(n)>=0; })?2:v.some(function(q){ return recNameMatch(f.name,q); })?1:0; };
  (s.flows||[]).forEach(function(f){
    if(!f||!(Number(f.amount)>0)) return;
    [[y,m],sig].forEach(function(o,i){
      const planned=flowDay(f,o[0],o[1]), k=f.id+"|"+(o[0]*12+o[1]);
      if(planned==null||!flowOccursIn(f,o[1],o[0])||(f.kind==="income"?f.to||"sabadell":flowAbonaEn(s,f,o[0],o[1]))!==a.ent||i&&flowConfirmedDay(f,o[0],o[1])!=null) return;
      filas.forEach(function(x,j){
        const dist=flowDiaRel(x,o[0],o[1])-planned, amt=-Number(x.amount), want=flowImporteEn(s,f,o[0],o[1]);
        const este=i?flowDay(f,y,m):null, ya=este!=null&&flowOccursIn(f,m,y)&&recDay(x.date)<=este, pronto=dist< -FLOW_ADELANTO, le=pronto&&dist>=-12&&!ya&&lejos(f,x,dist);
        if(duenas[j]&&duenas[j]!==k||!flowFilaEncaja(f,x)||flowFilaVetada(s,f,x)||!dicha[j]&&(pronto&&!le||!flowEsSuMes(f,x,o[0],o[1]))) return;
        const casa=flowFilaCasa(s,f,x,o[0],o[1])||le&&recAmtClose(want,amt), n=nombre(f,x), otra=Math.max.apply(null,[0].concat(s.flows.map(function(q){ return q&&q!==f?nombre(q,x):0; })));
        if(duenas[j]||!(n===1&&otra>1)&&(casa||n>otra&&amt>=want*0.75)) pares.push({f:f,k:k,fija:!!duenas[j]||n>1,sig:!!i,dos:!!i||flowConfirmedDay(f,y,m)==null&&planned>dia&&flowAdelantado(s,f,y,m)==null,x:x,n:(duenas[j]?0:casa?100:200)-(n>1?50:0)+Math.abs(dist)});
      });
    });
  });
  const pon=function(k,visto){ return pares.some(function(p){
    if(p.k!==k||visto.has(p.x)) return false;
    visto.add(p.x);
    const q=de.get(p.x); if(q&&(q.fija&&!p.fija||!pon(q.k,visto))) return false;
    de.set(p.x,p); return true;
  }); };
  new Set(pares.sort(function(p,q){ return p.n-q.n; }).map(function(p){ return p.k; })).forEach(function(k){ pon(k,new Set()); });
  return Array.from(de.values()).filter(function(p){ return p.dos||todas; });
}
/* Lo mismo, dicho por el móvil que lee: va en la marca del ancla (`selloAncla`, 07) y sube con ella. El estado llega antes que los
   movimientos, así que el móvil recién instalado que cierra el mes no tiene con qué saberlo y sumaba la nómina otra vez.
   Sin las que resta la cuenta de gasto diario: esas dependen de tener la fila. → {m:"2026-12", l:[[entrada, 1 si es del mes que viene, movimiento]]} */
function adelantosLeidos(s,a,t){
  const r=new Date(t||Date.now()), y=r.getFullYear(), m=r.getMonth()+1;
  if(!isFinite(+r)||!llevaNetoDeBanco(s.accounts,a)) return null;
  const l=entradasAdelantadasAlCerrar(s,Object.assign({},a,{balanceStale:false}),y,m,+r).filter(function(p){ return !(accDaily(a)&&expenseCountsCash(p.x,s)); });
  return l.length?{m:flowYm(y,m),l:l.map(function(p){ return [p.f.id,p.sig?1:0,p.x.id]; })}:null;
}
/* SIN NOMBRE, UNA NÓMINA CASA CON UNA DIFERENCIA PEQUEÑA (fallo de la pareja, 02/12/2026): su «Sou» de
   1.400 € cobró 1.400,25 en CaixaBank con el nombre de la empresa, y al céntimo no casaba nunca: ni sola
   ni, en diciembre, se veía ya como cobrada. Un ingreso previsto de un BANCO (`flowFilaEncaja`: mismo
   banco, que entra, no traspaso) casa hasta el 1 % con tope de 5 €; lo demás (lo que llega de otro
   banco, un traspaso) sigue al céntimo. Sigue mandando la unicidad de `flowFilaAuto`: con dos
   candidatos no elige ninguno. */
const FLOW_TOL_SIN_NOMBRE=0.01, FLOW_TOL_SIN_NOMBRE_MAX=5;
function flowImporteCasiExacto(f,want,amt){
  if(Math.round(want*100)===Math.round(amt*100)) return true;
  return f.kind==="income"&&Math.abs(want-amt)<=Math.max(CENTIMOS_REDONDEO/100,Math.min(want*FLOW_TOL_SIN_NOMBRE,FLOW_TOL_SIN_NOMBRE_MAX));
}
/* Uno y sin dudas: si casan dos movimientos, o el mismo casa con otra entrada que aún no ha llegado
   (dos nóminas iguales en el mismo banco), no se elige ninguno y se le pregunta a él. En un traspaso
   manda la pata que LLEGA; la que sale solo si no hay ninguna que llegue. */
/* Un ingreso que nombra a alguien con quien compartes un recibo es, antes que nada, su parte («Te
   deben», `teDebenRecibido`): el motor no se lo da a una entrada. Si él lo enlaza a mano, manda él
   y «Te deben» deja de contarlo (revisión de dinero del 12/11/2026: un movimiento, una cosa).
   `salvo`: la persona de la que esa entrada ES la parte (`flowGemelaDe`): su pago sí es de ella.
   Con la misma regla de nombre que «Te deben» (`debenNombra`: entero, alias o abreviado): si no, una
   entrada se quedaba el ingreso que «Te deben» ya daba a esa persona por su nombre abreviado
   (re-revisión de la 231). `ps`: las personas del mes (`teDebenPersonasMes`). */
function flowNombraPersona(s,x,salvo,ps){
  const txt=" "+textoFila(x)+" ";
  // Como en `teDebenRecibido`: dos palabras del titular que no son de la persona = es dinero tuyo.
  const titular=recNorm(s.settings&&s.settings.profile&&s.settings.profile.fullName).split(" ").filter(function(w){ return w.length>=3&&!DEBEN_PALABRAS_NO[w]; });
  return (ps||personasDe(s)).some(function(p){ // Con las personas del mes («Lo descuento» ya fuera) también cuenta quien paga por una deuda que no se descuenta.
    const w=(!!ps||p.via!=="debt")&&p.id!==salvo&&debenNombre(p.n); return !!w&&debenNombra(s,p,x,ps)
    &&titular.filter(function(k){ return w.indexOf(k)<0&&txt.indexOf(" "+k+" ")>=0; }).length<2; });
}
function flowFilaAuto(s,f,y,m,today){
  const ps=teDebenPersonasMes(s,y,m,today), gem=flowGemelaDe(s,f,y,m,today,ps), ym=flowYm(y,m);
  /* La gemela de alguien de «Te deben» solo se queda movimientos de SU mes: «Te deben» cuenta cada pago
     en el mes del movimiento, y el adelanto del 30 cogido por la entrada del día 2 lo daba por pagado en
     octubre Y en noviembre (re-revisión del 12/11/2026, P1-3). */
  // De otro banco solo si es el pago de SU persona (la nombra): un importe redondo cualquiera no lo es (231).
  const pool=flowFilasElegibles(s,f,y,m,today).filter(function(x){ return flowFilaCasa(s,f,x,y,m)&&flowEsSuMes(f,x,y,m)&&!flowNombraPersona(s,x,gem&&gem.id,ps)&&(!gem||diaMadrid(x.date).slice(0,7)===ym)
    &&(flowFilaEncaja(f,x)||!!gem&&debenNombra(s,gem,x,ps)); });
  const llega=pool.filter(function(x){ return Number(x.amount)<0; });
  const c=f.kind==="transfer"&&llega.length?llega:pool;
  if(c.length!==1) return null;
  const x=c[0];
  return (s.flows||[]).some(function(o){
    return o&&o!==f&&o.id!==f.id&&Number(o.amount)>0&&flowOccursIn(o,m,y)&&!flowLlegadaGuardada(o,y,m)&&flowFilaEncaja(o,x)&&flowFilaCasa(s,o,x,y,m);
  })?null:x;
}
/* El movimiento que él enlazó, si aún vale: si se borró, cambió de banco o es de otro mes, el enlace
   ya no acredita nada (y el ancla que salió de él tampoco, ver `reconcileEarlyIncomeAnchors`). El
   adelanto del mes anterior vale (ver `flowFilasElegibles`), y el de la madrugada del día 1 siguiente que
   se enlazó antes del 24/12/2026, cuando se leía como el último día de este mes: guarda ese día UTC. */
function flowFilaEnlazada(s,f,y,m,today){
  const l=flowLlegadaFila(f,y,m), ym=flowYm(y,m), antes=flowMesAntes(y,m), ya=flowYm(antes[0],antes[1]);
  if(!l) return null;
  const noche=function(r){ const u=String(r.date).slice(0,10); return u===l.date&&u.slice(0,7)===ym; };
  const x=(fixedPaymentExpenses(s,ym).id.get(l.expenseId)||[]).filter(function(r){ const k=diaMadrid(r.date).slice(0,7); return k===ym||k===ya||noche(r); });
  return x.length===1&&(diaMadrid(x[0].date).slice(0,7)===ya||noche(x[0])||recDay(x[0].date)<=today)&&flowFilaLibre(x[0],expenseDeletedSet(s))&&flowFilaEncajaO(f,x[0],flowImporteEn(s,f,y,m))?x[0]:null;
}
/* Estado de llegada del mes: lo leen Plan (secciones y ficha) e Inicio. Nunca escribe.
   El saldo sigue a `flowLlegoIn`. Desde el 30/12/2026, una entrada con un movimiento ya ocurrido
   enlazado A MANO se enseña en «Ya ha entrado» aunque aún no lo cuente el saldo; decisión del usuario.
   Un enlace automático o «de otra forma» mantiene su regla anterior.
   → {llego, day, mes?, expense?, bank?, amount?, aMano?, auto?, extracto?, sinMov?, overdue?}
   `mes`: el mes de `day` (el del movimiento si es el adelanto del mes anterior). */
function flowEstadoMes(s,f,y,m,today){
  const planned=flowDay(f,y,m);
  // No cambiar el motor de dinero: solo el enlace manual acredita la entrada antes de su vencimiento.
  const cuenta=flowLlegoIn(s,f,y,m,today);
  const fila=function(x,auto){ return {llego:cuenta,day:cuenta?recDay(x.date):planned,mes:cuenta?+diaMadrid(x.date).slice(5,7):m,expense:x,bank:expenseBankOf(x),amount:Math.abs(Number(x.amount)),auto:auto}; };
  const enlazada=flowFilaEnlazada(s,f,y,m,today);
  if(enlazada){
    const v=fila(enlazada,false);
    if(f.kind==="income"&&diaMadrid(enlazada.date)<=diaMadrid(new Date().toISOString()))
      return Object.assign(v,{llego:true,day:recDay(enlazada.date),mes:+diaMadrid(enlazada.date).slice(5,7)});
    return v;
  }
  const mano=flowLlegadaAMano(f,y,m);
  if(mano!=null&&mano<=today) return {llego:cuenta,day:cuenta?mano:planned,aMano:true};
  const ad=adelantoSi(s,f,y,m), ax=ad&&adelantoFila(s,ad);
  if(ax) return fila(ax,true);
  /* Si esta entrada ES la parte de alguien de «Te deben» y «Te deben» ya casó su pago (también uno a
     medias, que el casado de la entrada no acepta por importe), es el mismo hecho: se enseña ese. */
  const gem=flowGemelaDe(s,f,y,m,today), pago=gem&&flowPagoGemela(s,f,y,m,today,gem);
  if(pago) return fila(pago,true);
  const x=flowFilaAuto(s,f,y,m,today);
  if(x) return fila(x,true);
  // El abono del extracto sin fila en Gastos (aún no importada): llega igual, como hoy.
  const cd=flowConfirmedDay(f,y,m), tx=cd==null?flowEarlyBankTx(s,f,y,m,today):null;
  if(cd!=null&&cd<=today||tx) return {llego:true,day:cd!=null?cd:recDay(tx.date),bank:flowBancoEntra(f),amount:flowImporteEn(s,f,y,m),extracto:true};
  // Borrada la fila de la que dijo que sí (o la que enlazó), el día sigue siendo el de su llegada.
  const da=flowAdelantado(s,f,y,m); if(da) return {llego:true,day:da,sinMov:true};
  if(cuenta) return {llego:true,day:planned,sinMov:true};
  return {llego:false,day:planned,overdue:planned!=null&&planned<today};
}
/* «¿Cuál es el ingreso?»: enlaza ese movimiento a la entrada de ese mes. → estado nuevo (o el mismo
   si no se puede). Levanta el «No es este» que hubiera sobre ESE movimiento. Si es el abono del
   extracto del banco que lo recibe y llegó antes de su día, ancla como lo haría el extracto. */
function flowEnlazar(s,flowId,expenseId,y,m,today,ahora){
  const f=(s.flows||[]).find(function(o){ return o&&o.id===flowId; });
  const x=(s.expenses||[]).find(function(r){ return r&&r.id===expenseId; });
  if(!f||!x||!flowOccursIn(f,m,y)||!flowFilasElegibles(s,f,y,m,today).some(function(r){ return r.id===x.id; })) return s;
  const ym=y*12+m, d=recDay(x.date), bank=expenseBankOf(x), planned=flowDay(f,y,m);
  const n=Object.assign({},f,{llegadas:flowLlegadasCon(f.llegadas,ym,{expenseId:x.id,identity:fixedPaymentIdentity(bank,x),date:diaMadrid(x.date),bank:bank,amount:Math.abs(Number(x.amount)),ob:esFilaDeBanco(x)})});
  const entra=f.kind==="income"?(f.to||"sabadell"):flowAbonaEn(s,f,y,m);
  /* Las mismas vallas que el extracto (`flowEarlyBankMatches`): importe parecido, como mucho 7 días
     antes y una sola cuenta de recibos en ese banco. Un movimiento de otra cifra (un adelanto de 150 €,
     media nómina en dos transferencias) se enseña enlazado pero NO ancla: anclarlo daba la nómina
     entera por sumada y el previsto perdía la diferencia (revisión de dinero del 12/11/2026). */
  // Solo del mismo mes: el ancla guarda un día de ESTE mes (el adelanto del día 30 se ve, no ancla).
  if(diaMadrid(x.date).slice(0,7)===flowYm(y,m)&&entra&&esFilaDeBanco(x)&&Number(x.amount)<0&&bank===entra&&planned!=null&&d<planned&&planned-d<=7
    &&recAmtClose(flowImporteEn(s,f,y,m),Math.abs(Number(x.amount)))
    &&cuentasFijas(s,entra)<=1)
    Object.assign(n,{paidYm:ym,paidDay:d,paidBank:f.to||"sabadell",paidAmount:Number(f.amount)});
  const vid=flowVetoId(f), claves=reciboNoDe(s,vid,reciboNoIdentidad(x),x.id);
  const llano=vid+"|"+fixedPaymentIdentity(bank,x);
  if((s.reciboNo||[]).indexOf(llano)>=0&&claves.indexOf(llano)<0) claves.push(llano);
  const base=claves.length?Object.assign({},s,reciboNoPon(s,claves,false,ahora||Date.now())):s;
  return keepShownAcrossFlows(base,(base.flows||[]).map(function(o){ return o===f?n:o; }));
}
/* «No es este»: quita el enlace del mes y aparta ese movimiento (o el abono del extracto) de esta
   entrada para siempre, en los dos móviles. Si el ancla del saldo salió de él, se quita también:
   lo que dice él es que la entrada aún no ha llegado. → estado nuevo o el mismo. */
function flowDesenlazar(s,flowId,y,m,today,ahora){
  const f=(s.flows||[]).find(function(o){ return o&&o.id===flowId; });
  if(!f) return s;
  const st=flowEstadoMes(s,f,y,m,today), ym=y*12+m, vid=flowVetoId(f);
  if(st.aMano||st.sinMov||!(st.expense||st.extracto)) return s;
  const n=Object.assign({},f), ll=flowLlegadasCon(f.llegadas,ym,null);
  if(Object.keys(ll).length) n.llegadas=ll; else delete n.llegadas;
  const claves=st.expense?reciboNoClaves(vid,reciboNoIdentidad(st.expense),st.expense.id):[];
  const pon=function(k){ if(claves.indexOf(k)<0) claves.push(k); };
  if(st.expense) pon(vid+"|"+fixedPaymentIdentity(st.bank,st.expense));
  /* El extracto lleva su propio texto del comercio (la fila de Gastos puede estar renombrada): se veta
     también con la identidad del extracto, que es la que mira `flowEarlyBankMatches`. */
  const banco=st.expense?st.bank:flowBancoEntra(f), fecha=st.expense?diaMadrid(st.expense.date):null;
  const cent=st.expense?Math.round(Number(st.expense.amount)*100):null;
  (s.bankTx||[]).forEach(function(tx){
    // El mes del movimiento, que puede ser el anterior (el adelanto del día 30).
    if(!tx||tx.ent!==banco||String(tx.date||"").slice(0,7)!==(fecha?fecha.slice(0,7):flowYm(y,m))) return;
    if(st.expense?diaMadrid(tx.date)===fecha&&Math.round(Number(tx.amount)*100)===cent:Number(tx.amount)<0&&recDay(tx.date)===st.day)
      pon(vid+"|"+fixedPaymentIdentity(tx.ent,tx));
  });
  if(f.paidYm===ym&&f.paidDay===st.day&&(st.mes==null||st.mes===m)){ delete n.paidYm; delete n.paidDay; delete n.paidBank; delete n.paidAmount; }
  const base=claves.length?Object.assign({},s,reciboNoPon(s,claves,true,ahora||Date.now())):s;
  return keepShownAcrossFlows(base,(base.flows||[]).map(function(o){ return o===f?n:o; }));
}
/* «Lo recibí de otra forma» (día) y su «Desmarcar» (null). Solo presentación: ver arriba. */
function flowMarcarAMano(s,flowId,y,m,day){
  const ym=y*12+m; let cambia=false;
  const flows=(s.flows||[]).map(function(f){
    if(!f||f.id!==flowId) return f;
    const prev=flowLlegadaGuardada(f,y,m);
    if(day==null&&!(prev&&prev.expenseId==null)) return f;
    const ll=flowLlegadasCon(f.llegadas,ym,day!=null?{mano:day}:null), n=Object.assign({},f);
    if(Object.keys(ll).length) n.llegadas=ll; else delete n.llegadas;
    cambia=true; return n;
  });
  return cambia?Object.assign({},s,{flows:flows}):s;
}
/* Deshacer un enlace NO es «No es este» (revisión de dinero del 12/11/2026): vetar al deshacer
   dejaba el abono apartado para siempre, el extracto ya no anclaba y la nómina se contaba dos
   veces. Se guarda la foto de lo que el enlace toca (la llegada del mes, el ancla y los vetos de
   esta entrada) y Deshacer la repone tal cual, con el saldo que se ve quieto. */
function flowFoto(s,flowId,y,m){
  const f=(s.flows||[]).find(function(o){ return o&&o.id===flowId; });
  if(!f) return null;
  const pre=flowVetoId(f)+"|";
  return {llegada:flowLlegadaGuardada(f,y,m),paid:{paidYm:f.paidYm,paidDay:f.paidDay,paidBank:f.paidBank,paidAmount:f.paidAmount},
    vetos:(s.reciboNo||[]).filter(function(k){ return k.indexOf(pre)===0; })};
}
/* `tras` es la foto justo después de enlazar: el ancla solo se repone si sigue siendo la que dejó el
   enlace (una sincronización pudo traer otra, y esa no se pisa). Los vetos, solo los de ESE mes:
   los de otros meses no los tocó el enlace (re-revisión del 12/11/2026). */
function flowDeshacer(s,flowId,y,m,foto,tras,ahora){
  const f=(s.flows||[]).find(function(o){ return o&&o.id===flowId; });
  if(!f||!foto) return s;
  const ym=y*12+m, n=Object.assign({},f), ll=flowLlegadasCon(f.llegadas,ym,foto.llegada||null);
  if(Object.keys(ll).length) n.llegadas=ll; else delete n.llegadas;
  const ks=["paidYm","paidDay","paidBank","paidAmount"];
  if(!tras||ks.every(function(k){ return f[k]===tras.paid[k]; }))
    ks.forEach(function(k){ if(foto.paid[k]===undefined) delete n[k]; else n[k]=foto.paid[k]; });
  // Y los días del mes anterior que caben en su adelanto (el del día 30 se enlaza a la entrada del 1);
  // un veto de octubre de una nómina del 28 no lo pudo tocar este enlace.
  const ma=flowMesAntes(y,m), pl=flowDay(f,y,m), mes='"'+y+"-"+String(m).padStart(2,"0")+"-", fin=new Date(ma[0],ma[1],0).getDate(), antes=[];
  for(let dd=Math.max(1,fin+(pl||0)-FLOW_ADELANTO);pl!=null&&dd<=fin&&pl-FLOW_ADELANTO<1;dd++) antes.push('"'+flowYm(ma[0],ma[1])+"-"+String(dd).padStart(2,"0")+'"');
  const delMes=function(k){ return k.indexOf(pre)===0&&(k.indexOf(mes)>=0||antes.some(function(a){ return k.indexOf(a)>=0; })); };
  const pre=flowVetoId(f)+"|", ya=(s.reciboNo||[]).filter(delMes);
  foto=Object.assign({},foto,{vetos:foto.vetos.filter(delMes)});
  const quitar=ya.filter(function(k){ return foto.vetos.indexOf(k)<0; }), poner=foto.vetos.filter(function(k){ return ya.indexOf(k)<0; });
  let base=s;
  if(quitar.length) base=Object.assign({},base,reciboNoPon(base,quitar,false,ahora||Date.now()));
  if(poner.length) base=Object.assign({},base,reciboNoPon(base,poner,true,ahora||Date.now()));
  return keepShownAcrossFlows(base,(base.flows||[]).map(function(o){ return o===f?n:o; }));
}
/* UNA sola fuente de cargos del mes para Plan / Pregúntame / segmented (audit Claude 17/9).
   Recibos = fixed + deudas (+ balloon) + oneoffs. Traspasos e ingresos van aparte y NUNCA
   suman a «por pagar». Sin tocar totals de 11: solo clasifica con helpers ya existentes. */
/* El calendario sirve para proyectar saldos, pero no acredita un pago. Inicio y Plan
   separan esa previsión del cargo BOOK: ni `wait` ni pasar el día deben ocultarlo o
   inventarlo (gas vencido, feedback 30/9). La lectura no reancla cuentas ni escribe fijos. */
function fixedPaymentModel(e,m){
  return JSON.stringify([e.name||"",accOf(e),occAmountIn(e,m),e.bankAmount>0?e.bankAmount:null]);
}
function fixedPaymentContract(e,m){
  return JSON.stringify([e.id,accOf(e),occAmountIn(e,m),e.bankAmount>0?e.bankAmount:null]);
}
function fixedPaymentModelMatches(p,e,m){
  var legacy=p.modelVersion==null;
  if(!legacy&&(p.modelVersion!==2||p.receiptId!==e.id||typeof p.receiptName!=="string")) return false;
  if(p.model===(legacy?fixedPaymentModel(e,m):fixedPaymentContract(e,m))) return true;
  // FIN-25: el divisor antiguo podía guardar media cuota aunque el cargo confirmado fuese entero.
  // Sólo esa huella exacta conserva el pago completo; ni parciales ni otras pruebas rotas reviven.
  if(hasSchedule(e)||(e.freq!=="anual"&&e.freq!=="año")||!Array.isArray(e.months)||!occursIn(e,m)) return false;
  var months=chargeMonths(e),amount=e.bankAmount>0?e.bankAmount:occAmountIn(e,m);
  if(!months.some(function(mm){ return e.months.indexOf(mm)!==e.months.lastIndexOf(mm); })||
    !Number.isFinite(amount)||!(amount>0)||!Number.isFinite(p.amount)||Math.round(p.amount*100)!==Math.round(amount*100)) return false;
  return p.model===JSON.stringify([legacy?e.name||"":e.id,accOf(e),e.amount/e.months.length,e.bankAmount>0?e.bankAmount:null]);
}
function fixedPaymentBind(p,e,m){
  return Object.assign({},p,{modelVersion:2,receiptId:e.id,receiptName:e.name||"",model:fixedPaymentContract(e,m)});
}
/* Hoy EN ESPAÑA, que es el día con el que se lee cada cargo (24/12/2026): con el móvil en Canarias o en Nueva York, el 1/10 a las
   00:30 todavía era septiembre y el cargo de esa noche se quedaba sin mes. Se recuerda por cuartos de hora: se pregunta por fila. */
var fixedHoyVisto=null;
function fixedHoy(ahora){
  var ms=ahora==null?Date.now():+new Date(ahora),k=Math.floor(ms/9e5);
  if(!fixedHoyVisto||fixedHoyVisto.k!==k){ var p=madridYmdParts(ms);fixedHoyVisto={k:k,d:p.d,t:p.y*12+p.m}; }
  return fixedHoyVisto;
}
// El «hoy» de un mes: el día de hoy si es el que corre; si no, su último día.
function fixedHoyDe(y,m,ahora){ var h=fixedHoy(ahora);return y*12+m===h.t?h.d:new Date(y,m,0).getDate(); }
function fixedPaymentDate(date,y,m,today){
  var ds=diaMadrid(date),d=recDay(ds);
  return y*12+m<=fixedHoy().t&&/^\d{4}-\d{2}-\d{2}$/.test(ds)&&ds.slice(0,7)===y+"-"+String(m).padStart(2,"0")&&d>=1&&d<=today&&d<=new Date(y,m,0).getDate();
}
function fixedExpenseKey(e){ return expenseBankOf(e)+"|"+keyOfExpense(e); }
function fixedPaymentIdentity(bank,x){ return JSON.stringify([bank,String(x.date).slice(0,10),Number(x.amount),x.obName!=null?x.obName:x.merchant||""]); }
function fixedPaymentExpenses(s,ym){
  // Inicio consulta los pendientes en cada render: treinta recibos no deben volver
  // a recorrer veinte mil gastos. El guardado partido ya cambia su referencia al editar.
  var expenses=s.expenses;
  if(!Array.isArray(expenses)) return {identity:new Map(),key:new Map(),id:new Map(),names:new Map(),queries:new Map()};
  var cache=fixedPaymentExpenses.cache||(fixedPaymentExpenses.cache=new WeakMap()),c=cache.get(expenses);
  var add=function(map,key,x){ var rows=map.get(key);if(rows) rows.push(x);else map.set(key,[x]); };
  // Sólo el mes consultado necesita nombres y claves; los ids globales conservan
  // el veto de un id reutilizado en otro mes sin indexar todos sus textos (12/10).
  if(!c){
    c={id:new Map(),filas:new Map(),meses:new Map()};cache.set(expenses,c);
    expenses.forEach(function(x){ if(!x) return; if(x.id) add(c.id,x.id,x); add(c.filas,diaMadrid(x.date).slice(0,7),x);
      // El de la madrugada del día 1 se busca en los dos meses: cuál paga lo dice cada recibo (`fixedPaymentDia`).
      if(fixedPaymentNoche(x.date)) add(c.filas,String(x.date).slice(0,7),x); });
  }
  var index=c.meses.get(ym);
  if(index) return index;
  index={identity:new Map(),key:new Map(),id:c.id,names:new Map(),queries:new Map()};c.meses.set(ym,index);
  (c.filas.get(ym)||[]).forEach(function(x){
    var bank=expenseBankOf(x);
    add(index.identity,fixedPaymentIdentity(bank,x),x);add(index.key,fixedExpenseKey(x),x);
    if(["ob","ob-hist","wallet","macrodroid","tr"].indexOf(x.source)<0&&!isManualExpenseSource(x.source)||!bank||bank==="efectivo"||
      (x.cur||x.currency)&&String(x.cur||x.currency).toUpperCase()!=="EUR") return;
    add(index.names,Math.round(Number(x.amount)*100),{row:x,name:" "+recNorm(x.obName!=null?x.obName:x.merchant)+" "});
  });
  return index;
}
function fixedPaymentExpenseRows(s,name,ym,target){
  var index=fixedPaymentExpenses(s,ym),amount=Math.round(Number(target)*100),key=amount+"|"+name;
  if(index.queries.has(key)) return index.queries.get(key);
  // La frase completa se filtra una sola vez por importe, sin retener cada token
  // del histórico; banco, categoría, borrados y pruebas usan siempre el estado actual.
  var rows=(index.names.get(amount)||[]).filter(function(x){ return x.name.indexOf(" "+name+" ")>=0; }).map(function(x){ return x.row; });
  index.queries.set(key,rows);return rows;
}
function fixedPaymentExpenseChoice(rows,s){
  if(rows.length===1) return rows[0];
  if(rows.length!==2) return null;
  var book=rows.find(function(x){ return x.source==="ob"||x.source==="ob-hist"; });
  var notice=rows.find(function(x){ return ["wallet","macrodroid","tr"].indexOf(x.source)>=0; });
  // Un aviso que ya tiene su BOOK (marcado como repetido de él, i305: «Gas ficticio» y «GAS FICTICIO SA»)
  // está emparejado: con otro BOOK al lado son dos cargos, no las dos fuentes de un mismo pago.
  if(notice&&notice.id&&(s&&s.expenses||[]).some(function(x){ return x&&x.possibleDup&&x.possibleDupOf===notice.id&&x!==book&&(x.source==="ob"||x.source==="ob-hist"); })) return null;
  // Dos fuentes concordantes no retiran «pagado» al sincronizar. Sólo una de cada,
  // mismo banco y céntimos y la ventana del importador; no fusionamos filas ni saldos.
  return book&&notice&&expenseBankOf(book)===expenseBankOf(notice)&&
    Number(book.amount)===Number(notice.amount)&&Math.abs(dateMs(book.date)-dateMs(notice.date))<=DUP_DIAS_MS?book:null;
}
/* Los movimientos del extracto con esa identidad o esa referencia («banco|id»), indexados una vez por extracto: buscarlos
   recorriéndolo entero por cada cargo y cada recibo congelaba Gastos en «Meses» (22/12/2026: 700 ms con dos años). */
const FIXED_PAYMENT_TXS=new WeakMap();
function fixedPaymentTxs(s,clave){
  var txs=s.bankTx||[],c=FIXED_PAYMENT_TXS.get(txs);
  if(!c||c.n!==txs.length){
    c={n:txs.length,m:new Map()};FIXED_PAYMENT_TXS.set(txs,c);
    txs.forEach(function(tx){ [fixedPaymentIdentity(tx.ent,tx),tx.ent+"|"+tx.id].forEach(function(k){ var l=c.m.get(k);if(l) l.push(tx);else c.m.set(k,[tx]); }); });
  }
  return c.m.get(clave)||[];
}
function fixedPaymentFeedClear(s,identity){
  var rows=fixedPaymentTxs(s,identity);
  return rows.length<=1&&!rows.some(function(tx){ return tx.possibleDup||String(tx.status||"").toUpperCase()!=="BOOK"; });
}
/* `recibosSinMarcaDeMes` pregunta por muchos recibos y meses del MISMO estado: mientras lo hace, los cargos del mes y
   los rivales, que no dependen del recibo, se calculan una vez. Fuera de ahí, o con otro estado, se calcula siempre. */
var fixedPaymentMemo=null;
function fixedPaymentUna(s,clave,calcula){
  if(!fixedPaymentMemo||fixedPaymentMemo.s!==s) return calcula();
  var m=fixedPaymentMemo.m;
  if(!m.has(clave)) m.set(clave,calcula());
  return m.get(clave);
}
function fixedPaymentContenders(s,y,m){
  return fixedPaymentUna(s,y+"-"+m,function(){ return (s.fixed||[]).filter(function(f){ return occursIn(f,m,y); }).map(function(f){
    return fixedPaymentContender(f,y,m);
  }).concat((s.debts||[]).filter(function(d){ return debtActive(d)||debtUltimaCuotaEn(d,y,m); }).map(function(d){
    return {name:d.name,bank:d.account||"sabadell",amount:d.bankAmount>0?d.bankAmount:debtCuotaIn(d,y,m)+debtBalloonIn(d,y,m),day:diaDelMes(cleanDay(dayOf(d)),y,m),debt:d};
  }), (s.oneoffs||[]).filter(function(o){ return oneoffOccurs(o,y,m); }).map(function(o){
    return {name:o.name,bank:o.account||"sabadell",amount:o.bankAmount>0?o.bankAmount:o.amount,day:cleanDay(o.day)};
  })); });
}
/* EL MES EN QUE ACABA LA PRUEBA GRATIS el recibo tiene DOS días posibles (revisión de la 223, P2-1):
   `dayIn` pone el de fin de la prueba (el prototipo cobra ahí), pero hay bancos que cobran el primer
   recibo en su día de siempre. Con la ventana solo alrededor del fin, un adeudo sin el nombre del
   recibo en su día de siempre (prueba hasta el 19, recibo del 25) no casaba: «No ha llegado», seguía
   en Pendiente y «¿Te llega?», que ya ve el saldo con el cargo restado, lo restaba dos veces. Ese mes
   la ventana va de `dMin` (el fin) −4 a `dMax` (su día de siempre) +4; el resto de meses `dMin`=`dMax`=`day`.
   Solo hacia delante (revisión de la 224, P2-B): si la prueba acaba DESPUÉS de su día de siempre, ese
   día cae dentro de la prueba y un adeudo sin nombre ahí no es su pago (con su nombre casa igual), así
   que no se ensancha; y como `dMin` es siempre `day`, la prueba guardada y el emparejado empiezan a
   contar el mismo día en los dos móviles. Lo ensanchado es de segunda (P2-A): ver `fixedPaymentPorImporte`.
   Va en línea a propósito: una función nueva aquí entraría en el cierre de lectores de casi todo el
   registro de beta sin cambiar nada de lo que vigila. */
function fixedPaymentContender(f,y,m){
  var day=cleanDay(dayIn(f,m,y)),hab=f.pruebaHasta?cleanDay(dayIn(Object.assign({},f,{pruebaHasta:null}),m,y)):null;
  if(day==null||hab==null||hab<day) hab=day;
  return {id:f.id,kind:"fixed",name:f.name,category:f.category,bank:accOf(f),amount:fixedBancoIn(f,m,y),day:day,dMin:day,dMax:hab};
}
/* EL CARGO DEL RECIBO SIN SU NOMBRE (queja del 8/11/2026: «Ya pagados» no se enlazaba con lo que
   le cobra el banco). Sabadell manda como comercio el acreedor SEPA o el concepto del adeudo, que
   casi nunca es el nombre que él le puso al recibo, y el motor solo acreditaba por nombre: el
   cargo estaba en el banco y el recibo seguía pendiente. Ya pasó con las cuotas (de cuatro
   deudas, ninguna casaba por nombre, 14/9) y se resuelve con la regla de `cuotaCasa` sin nombre:
   banco del recibo, céntimo exacto y día ±`CUOTA_DIAS`, en el mismo mes. Sin el nombre no queda
   nada que identifique el cargo, así que lleva las vallas que el nombre hacía innecesarias
   (revisión del 8/11):
   · solo un adeudo: el banco lo llama recibo, adeudo, domiciliación o SEPA (o el comercio es de la
     categoría del recibo, `fixedPaymentComercioDelRecibo`); una transferencia,
     un traspaso, un bizum, una tarjeta o sacar efectivo no pagan un recibo por coincidir;
   · si en Gastos ese cargo ya es de otro (cuota de deuda, aportación a meta, traspaso o
     inversión, ingreso, otro recibo, repetido o borrado), no es de este;
   · si el banco devuelve ese importe después (recibo devuelto), no está pagado;
   · nunca gana a un nombre ni elige entre empates (`fixedPaymentAutoOwner`); quien llama exige
     además que haya llegado el día del recibo (`fixedPaymentState`, `fixedPaymentProof`).
   Revierte a sabiendas el «nunca solo por importe» de INC-3009-01: aquel arreglo dejó la
   confirmación a mano y él vuelve a pedir que entre sola. Si se cuela uno, «No es este recibo»
   lo veta como a cualquier otro cargo (`reciboDesenlazar`). */
const RECIBO_DEVUELTO_DIAS=45;
const RECIBO_ADEUDO_RE=/\b(recibos?|adeudos?|domiciliaci\w*|domiciliad[oa]s?|sepa|direct debit|rebuts?)\b/;
const RECIBO_NO_ADEUDO_RE=/\b(transferencias?|transfer|traspasos?|transf|bizum|disposicion|reintegro|nomina|abono|devolucion)\b/;
/* EL COMERCIO TAMBIÉN DICE QUE ES UN RECIBO (ronda 237). Sabadell manda la luz como «IBERDROLA
   CLIENTES SAU», sin «recibo» ni «SEPA»: con el importe al céntimo y el mismo día seguía en «No ha
   llegado» y «¿Te llega?» la restaba dos veces (el cargo ya estaba en el saldo). Cuando el recibo
   tiene categoría y el comercio del cargo es, por las palabras fijas del código (`autoCategoryKw`,
   no las que aprende cada móvil, para que los dos digan lo mismo), de ESA categoría, vale como la
   palabra «recibo». Todo lo demás no cambia: céntimo exacto y día ±`CUOTA_DIAS` para pagar solo,
   y ni tarjeta, ni cajero, ni transferencia, traspaso, bizum o devolución.
   Solo en suministros y recibos de verdad (luz, gas, agua, teléfono e internet, tasas): la marca
   `card` del extracto se saca por texto, y con un recibo de «compras» una compra con tarjeta mal
   rotulada al céntimo pasaría por el recibo (revisión de la 237, H5). Sin categoría, o de otra, no
   hay comercio que compare. */
function fixedPaymentComercioDelRecibo(tx,c){
  var cat=c&&c.category;
  if(!({luz:1,gas:1,agua:1,recibos:1,tasas:1})[cat]) return false;
  return [tx.merchant,tx.obName,tx.concept].some(function(t){ var n=recNorm(t);return n.length>=4&&autoCategoryKw(n)===cat; });
}
// Lo que el banco dice que NO es un adeudo manda sobre el comercio y sobre la palabra.
function fixedPaymentNoAdeudo(tx){
  var texto=recNorm([tx.merchant,tx.concept,tx.note].filter(Boolean).join(" "));
  return !!tx.card||isAtmWithdrawal(texto)||RECIBO_NO_ADEUDO_RE.test(texto);
}
// `c`: el recibo (o su contendiente, con `category`) para el que se mira el cargo.
function fixedPaymentAdeudo(tx,c){
  var texto=recNorm([tx.merchant,tx.concept,tx.note].filter(Boolean).join(" "));
  return !fixedPaymentNoAdeudo(tx)&&(RECIBO_ADEUDO_RE.test(texto)||fixedPaymentComercioDelRecibo(tx,c));
}
function fixedPaymentPorImporte(s,c,tx){
  var ds=String(tx&&tx.date||"").slice(0,10),d=recDay(ds),amount=Number(tx&&tx.amount);
  if(!c||c.day==null||d==null||!tx||tx.ent!==c.bank||!(amount>0)||!centimosRedondeo(c.amount,amount)||!(d>=(c.dMin!=null?c.dMin:c.day)-CUOTA_DIAS&&d<=(c.dMax!=null?c.dMax:c.day)+CUOTA_DIAS)) return false;
  if(!fixedPaymentAdeudo(tx,c)) return false;
  /* Fuera de su ventana de siempre (lo ensanchado del mes de fin de la prueba) el cargo es suyo solo si
     no lo casa otro en la SUYA: dos suscripciones de 10 € en el mismo banco, la sin prueba cobrando el
     26, se quedaban las dos sin pagar (revisión de la 224, P2-A; en la 223 la del 26 casaba). Como
     rival (`fixedPaymentRivalPorImporte`) cuenta la ventana de siempre, no la ancha. Y si el otro también
     está en su mes de fin de prueba, su ventana ancha también lo veta: con dos así, un cargo sin nombre del
     25 pagaba los dos (revisión de la 225, P1); ahora no es de ninguno, como cualquier empate. */
  if(Math.abs(d-c.day)>CUOTA_DIAS&&fixedPaymentContenders(s,+ds.slice(0,4),+ds.slice(5,7)).some(function(o){
    return !(o.kind==="fixed"&&o.id===c.id)&&o.bank===tx.ent&&o.day!=null&&(Math.abs(d-o.day)<=CUOTA_DIAS||o.dMax!==o.dMin&&d>=o.dMin-CUOTA_DIAS&&d<=o.dMax+CUOTA_DIAS)&&centimosRedondeo(o.amount,amount);
  })) return false;
  var idx=fixedPaymentFilasBanco(s),dia=Date.parse(ds+"T00:00:00Z")/864e5,cents=Math.round(amount*100);
  var filas=(tx.id!=null&&String(tx.id)!==""?idx.ref.get(tx.ent+"|"+tx.id)||[]:[]).concat(idx.identity.get(fixedPaymentIdentity(tx.ent,tx))||[]);
  var borrados=filas.length?expenseDeletedSet(s):null;
  if(filas.some(function(x){
    return x.debtId||metaDeGasto(x)||CAT_NEUTRAS[x.category]||x.category==="ingreso"||x.possibleDup||x.reciboId&&x.reciboId!==c.id||expenseIsTombstoned(x,borrados);
  })) return false;
  return !(idx.devoluciones.get(tx.ent+"|"+cents)||[]).some(function(fecha){ var lag=fecha-dia; return lag>=0&&lag<=RECIBO_DEVUELTO_DIAS; });
}
/* ¿Puede ser de este recibo, deuda o puntual? Más ancho que el casado, a propósito: basta para
   empatar. Sin día, el importe parecido basta; una cuota, con las mismas dos vías con que la casa
   `cuotasDeDeudaPorMarcar` (también cruzando de mes): `cuotaCasa`, o el comercio que él ya le
   enseñó (`cuotaAlias`) con su ventana de `CUOTA_ALIAS_DIAS`. */
function fixedPaymentRivalPorImporte(s,c,tx){
  var amount=Number(tx.amount),d=recDay(tx.date);
  if(c.bank!==tx.ent||!(amount>0)) return false;
  if(c.debt){
    var ms=dateMs(String(tx.date).slice(0,10));
    if(cuotaCasa(c.debt,tx.ent,amount,tx.merchant,ms)) return true;
    var ak=cuotaAliasKey({merchant:tx.merchant,ent:tx.ent}),cc=cuotaCargoCercano(c.debt,ms);
    if(ak&&s.cuotaAlias&&s.cuotaAlias[ak]===c.debt.id&&recAmtClose(cc.importe,amount)&&cc.dias<=CUOTA_ALIAS_DIAS) return true;
  }
  return recAmtClose(Number(c.amount),amount)&&(c.day==null||d!=null&&Math.abs(d-c.day)<=CUOTA_DIAS);
}
/* «COBRÓ DISTINTO» SIN SU NOMBRE (auditoría 9/11, P1-11). La luz de 54,26 € llega como «IBERDROLA
   CLIENTES SAU» por 54,71 € el mismo día: sin nombre y sin el céntimo exacto el motor no la casa
   (bien: por importe sin nombre se exige el céntimo) y el recibo se quedaba en «tocaba ayer» con el
   cargo ya en el banco. Aquí NO se paga nada: se busca el cargo para preguntárselo en «Para
   revisar» (SPEC §2.3) y solo él lo confirma o dice «No es este recibo». Por eso las vallas son las
   del camino por importe más las de la ficha de Gastos, y un único candidato:
   · recibo sin pagar, sin marca a mano ni pausa, con su día ya llegado;
   · ningún cargo del mes lleva su nombre (ese sería el suyo, aunque cobre otra cifra);
   · fila de Gastos del banco del recibo, contabilizada, a ±`CUOTA_DIAS`, con el importe parecido
     (`fixedPaymentImporteParecido`) pero no exacto (exacto ya lo casa `fixedPaymentPorImporte`);
   · un adeudo (su texto o el del extracto con la misma identidad), libre (`fixedExpenseEligible`:
     ni cuota, ni meta, ni traspaso, ni ingreso, ni repetido, ni borrado, ni de otro recibo), sin
     marca de otro, sin veto y sin devolución detrás;
   · nadie más lo puede reclamar: ni otro recibo, ni una cuota, ni un puntual del mismo banco.
   → la fila de Gastos, o null. Solo lectura. */
/* Cuánto puede bailar el importe para PREGUNTAR. La SPEC (§2.3) fija 0,50 € para «cobró distinto»;
   `recAmtClose` (0,50 € o el 2 %) daba ±17 € en un alquiler de 850 y proponía cargos que no son
   (revisión del 9/11). El 1 % deja la luz que baila (54,26 → 54,71) y corta lo que no se parece. */
const RECIBO_DISTINTO_PCT=0.01;
function fixedPaymentImporteParecido(a,b){ return Math.abs(a-b)<=Math.max(0.5,RECIBO_DISTINTO_PCT*Math.max(Math.abs(a),Math.abs(b))); }
/* Lo que no depende del recibo se calcula UNA vez por estado y mes (revisión del 9/11: por recibo
   costaba cinco veces lo que ya había, 60 → 380 `fixedPaymentState`). Primero las filas baratas;
   quién usa cada cargo y quién puede reclamarlo, solo si algún recibo tiene candidato. */
function fixedPaymentCobroDistintoMes(s,y,m,today){
  var cache=fixedPaymentCobroDistintoMes.cache||(fixedPaymentCobroDistintoMes.cache=new WeakMap()),key=y+"-"+m+"-"+today,hit=cache.get(s);
  if(hit&&hit.key===key) return hit;
  var ym=y+"-"+String(m).padStart(2,"0"),todas=[],baratas=[],txId=new Map(),txMes=[];
  fixedPaymentExpenses(s,ym).identity.forEach(function(list){ list.forEach(function(x){ todas.push(x); }); });
  todas.forEach(function(x){
    var d=x&&(fixedPaymentNoche(x.date)?1:recDay(x.date));
    if(x&&(x.source==="ob"||x.source==="ob-hist")&&!x.obPending&&String(x.status||"").toUpperCase()==="BOOK"&&!x.reciboId&&Number(x.amount)>0&&d!=null&&d<=today) baratas.push(x);
  });
  (s.bankTx||[]).forEach(function(tx){
    if(!tx||String(tx.date||"").slice(0,7)!==ym) return;
    txMes.push(tx);
    [fixedPaymentIdentity(tx.ent,tx),tx.id!=null&&String(tx.id)!==""?tx.ent+"|#"+tx.id:null].forEach(function(k){ if(!k) return; var l=txId.get(k);if(l) l.push(tx);else txId.set(k,[tx]); });
  });
  hit={key:key,todas:todas,baratas:baratas,txId:txId,txMes:txMes,usados:null,rivales:null};
  cache.set(s,hit);
  return hit;
}
function fixedPaymentCobroDistinto(s,e,y,m,today,sinPagar){
  if(!e||!occursIn(e,m,y)||fixedSinCobroIn(e,y,m)||fixedMarcadoAMano(e,y,m)!=null) return null;
  var self=fixedPaymentContender(e,y,m),target=fixedBancoIn(e,m,y),bank=accOf(e);
  if(self.day==null||self.day>today||!(target>0)) return null;
  var mes=fixedPaymentCobroDistintoMes(s,y,m,today),tc=Math.round(target*100);
  var pre=mes.baratas.filter(function(x){
    var amount=Number(x.amount),d=recDay(fixedPaymentDia(s,e,x));
    return expenseBankOf(x)===bank&&!centimosRedondeo(tc/100,amount)&&fixedPaymentImporteParecido(target,amount)&&d>=(self.dMin!=null?self.dMin:self.day)-CUOTA_DIAS&&d<=(self.dMax!=null?self.dMax:self.day)+CUOTA_DIAS;
  });
  if(!pre.length||!fixedPaymentUnique(s,e)||fixedPaymentStoredProof(s,e,y,m)) return null;
  var conNombre=function(texto){ return recNameMatch(e.name,texto); };
  if(mes.txMes.some(function(tx){ return tx.ent===bank&&Number(tx.amount)>0&&conNombre(tx.merchant); })) return null;
  if(mes.todas.some(function(x){ return x&&expenseBankOf(x)===bank&&Number(x.amount)>0&&conNombre(x.obName!=null?x.obName:x.merchant); })) return null;
  // `sinPagar`: quien llama ya sabe que está en Pendiente (`planRecibosAvisos`); su estado ya se leyó.
  if(!sinPagar&&fixedPaymentState(s,e,y,m,today).paid) return null;
  /* Cargos que ya son de otro recibo por su prueba guardada (también la BOOK del mes siguiente). Lo
     que el motor casa solo, por nombre o al céntimo, lo para la comprobación de rivales de abajo;
     así no se lee el estado de cada recibo (era lo caro). */
  if(!mes.usados){
    mes.usados=new Map();
    (s.fixed||[]).forEach(function(o){ var q=fixedPaymentStoredProof(s,o,y,m); if(q&&q.identity) mes.usados.set(q.identity,o.id); });
  }
  if(!mes.rivales) mes.rivales=fixedPaymentContenders(s,y,m);
  var rivales=mes.rivales.filter(function(c){ return !(c.kind==="fixed"&&c.id===e.id)&&c.bank===bank; });
  /* Un recibo de OTRO banco también se queda un cargo de Gastos que lleva su nombre entero y su
     importe al céntimo (`fixedPaymentState` → `fixedPaymentExpenseRows`): Endesa, en Revolut, ya
     pagada con «ENDESA ENERGIA SAU» de Sabadell, se proponía a la Luz y «Sí, es este» la devolvía a
     Pendiente (revisión del 9/11, ronda 2). Se pregunta con la misma búsqueda del motor. Cuotas y
     puntuales no tienen ese camino: los paga su marca en la fila (`debtId`, `reciboId`), que ya
     descarta `fixedExpenseEligible`. */
  var ym=y+"-"+String(m).padStart(2,"0");
  var otrosBancos=mes.rivales.filter(function(c){ return c.kind==="fixed"&&c.id!==e.id&&c.bank!==bank&&recNorm(c.name).length>=4; });
  var idx=fixedPaymentFilasBanco(s);
  var cands=pre.filter(function(x){
    var amount=Number(x.amount),cents=Math.round(amount*100),d=recDay(fixedPaymentDia(s,e,x)),identity=fixedPaymentIdentity(bank,x);
    var duenyo=mes.usados.get(identity);
    if(duenyo!=null&&duenyo!==e.id||reciboVetado(s,e.id,reciboNoIdentidad(x),x.id)) return false;
    var txs=(mes.txId.get(identity)||[]).concat(x.extId!=null&&String(x.extId)!==""?(mes.txId.get(bank+"|#"+x.extId)||[]).filter(function(tx){ return tx.ent===bank; }):[]);
    // Una compra con tarjeta no es un recibo aunque el comercio diga «RECIBO…»: la fila de Gastos no
    // lleva `card` (el importador no lo copia), el extracto sí.
    // Y lo mismo una transferencia o un bizum: con el comercio de su categoría la fila ya valdría
    // como recibo, y el extracto con la misma identidad dice que no lo es (ronda 237).
    if(x.card||txs.some(fixedPaymentNoAdeudo)) return false;
    if(!fixedPaymentAdeudo(x,e)&&!txs.some(function(tx){ return fixedPaymentAdeudo(tx,e); })) return false;
    var dia=Date.parse(diaMadrid(x.date)+"T00:00:00Z")/864e5;
    if((idx.devoluciones.get(bank+"|"+cents)||[]).some(function(f){ var lag=f-dia; return lag>=0&&lag<=RECIBO_DEVUELTO_DIAS; })) return false;
    var txLike={ent:bank,date:diaMadrid(x.date),amount:amount,merchant:x.obName!=null?x.obName:x.merchant};
    /* Un rival al céntimo cuenta en todo el mes: el cargo adelantado de OTRO recibo con su día a +5
       se proponía para este (revisión del 9/11). El parecido, al doble de la ventana de casar. */
    if(rivales.some(function(c){
      return recNameMatch(c.name,txLike.merchant)||centimosRedondeo(c.amount,cents/100)||fixedPaymentRivalPorImporte(s,c,txLike)||
        fixedPaymentImporteParecido(Number(c.amount),amount)&&c.day!=null&&Math.abs(d-c.day)<=2*CUOTA_DIAS;
    })||otrosBancos.some(function(c){ return fixedPaymentExpenseRows(s,recNorm(c.name),ym,c.amount).indexOf(x)>=0; })) return false;
    return fixedExpenseEligible(s,x,e,y,m,today);
  });
  return cands.length===1?cands[0]:null;
}
/* Las filas del banco de Gastos por referencia e identidad, y los abonos por céntimos (del
   extracto y de Gastos: el otro móvil puede no tener extracto). Las fechas de Gastos, en el día
   de la casa: una devolución guardada a medianoche de Madrid es del día siguiente en UTC. */
function fixedPaymentFilasBanco(s){
  var cache=fixedPaymentFilasBanco.cache||(fixedPaymentFilasBanco.cache=new WeakMap()),key=Array.isArray(s.expenses)?s.expenses:null;
  var hit=key&&cache.get(key);
  if(hit&&hit.bankTx===s.bankTx) return hit.idx;
  var idx={ref:new Map(),identity:new Map(),devoluciones:new Map()},push=function(map,k,v){ var rows=map.get(k);if(rows) rows.push(v);else map.set(k,[v]); };
  var abono=function(bank,amount,dia){ if(bank&&Number(amount)<0&&isFinite(dia)) push(idx.devoluciones,bank+"|"+Math.round(-Number(amount)*100),dia); };
  (s.bankTx||[]).forEach(function(tx){ if(tx) abono(tx.ent,tx.amount,Date.parse(String(tx.date||"").slice(0,10)+"T00:00:00Z")/864e5); });
  (s.expenses||[]).forEach(function(x){
    if(!x||x.source!=="ob"&&x.source!=="ob-hist") return;
    var bank=expenseBankOf(x);if(!bank) return;
    if(x.extId!=null&&String(x.extId)!=="") push(idx.ref,bank+"|"+x.extId,x);
    push(idx.identity,fixedPaymentIdentity(bank,x),x);
    if(Number(x.amount)<0){ var p=madridYmdParts(dateMs(x.date)); abono(bank,x.amount,Date.UTC(p.y,p.m-1,p.d)/864e5); }
  });
  if(key) cache.set(key,{bankTx:s.bankTx,idx:idx});
  return idx;
}
function fixedPaymentUnique(s,e){
  // Un id repetido hacía que el ganador por nombre acreditara ambos registros (11/10).
  // La misma guarda protege la confirmación y su prueba al viajar entre móviles.
  return !!e.id&&(s.fixed||[]).filter(function(f){ return f.id===e.id; }).length===1;
}
function fixedPaymentBookRival(s,e,y,m,identity){
  var p=fixedPaymentStoredProof(s,e,y,m);
  // La ambigüedad puede invalidar el pago, pero no regalar su cargo al recibo nuevo.
  // Solo esta identidad y este mes conservan el nombre que vinculó el BOOK al id.
  return p&&p.kind==="book"&&p.modelVersion===2&&p.identity===identity&&
    fixedPaymentUnique(s,e)&&occursIn(e,m,y)&&fixedPaymentModelMatches(p,e,m)&&p.bank===accOf(e)&&
    p.identity===fixedPaymentIdentity(p.bank,p)&&!reciboVetado(s,e.id,identity)?p:null;
}
// `bookTx` (solo con BOOK: fecha, referencia y textos del cargo) abre el camino por importe y día.
function fixedPaymentAutoOwner(s,e,y,m,bank,merchant,amount,category,book,identity,bookTx){
  if(!fixedPaymentUnique(s,e)) return false;
  var name=recNorm(merchant),best=-2,winners=[],tx=book&&bookTx&&bookTx.date?{ent:bank,id:bookTx.id,date:bookTx.date,amount:amount,merchant:merchant,concept:bookTx.concept,note:bookTx.note,card:bookTx.card}:null;
  fixedPaymentContenders(s,y,m).forEach(function(f){
    var other=book&&identity&&f.kind==="fixed"&&f.id!==e.id&&(s.fixed||[]).find(function(r){ return r.id===f.id; });
    var rival=other&&fixedPaymentBookRival(s,other,y,m,identity);
    if(rival) f=Object.assign({},f,{name:rival.receiptName});
    var n=recNorm(f.name),full=recFrase(n,name);
    var exact=Math.round(Number(f.amount)*100)===Math.round(Number(amount)*100);
    var porNombre=true;
    if(book){
      // El BOOK identifica el banco: un homónimo ajeno no puede negar su cargo propio.
      if(f.bank!==bank) return;
      porNombre=recNameMatch(f.name,merchant)&&recAmtClose(f.amount,amount);
      // Por importe, el recibo propio tiene que casar entero; los demás empatan con parecerse.
      if(!porNombre&&!(tx&&(f.kind==="fixed"&&f.id===e.id?fixedPaymentPorImporte(s,f,tx):fixedPaymentRivalPorImporte(s,f,tx)))) return;
    } else if(!full||!exact||f.bank!==bank&&f.category&&category&&category!=="otros"&&category!==f.category) return;
    // Resolver antes de leer o guardar evita que el feed de un banco adelante al nombre
    // genérico y el cargo guardado acredite después otro recibo (revisión10/10). Lo que solo
    // casa por importe queda por debajo de cualquier nombre.
    var score=full?n.length:porNombre?0:-1;
    if(score>best){ best=score; winners=[f]; }
    else if(score===best) winners.push(f);
  });
  return winners.length===1&&winners[0].kind==="fixed"&&winners[0].id===e.id;
}
/* «NO ES ESTE RECIBO» (12/10/2026). Lo dice la persona desde la ficha del cargo: ese cargo deja
   de poder pagar ESE recibo por cualquier camino (extracto, fila de Gastos o prueba guardada).
   Se guardan dos claves por veto: recibo + identidad del cargo, que es lo único que tiene el
   extracto del banco, y recibo + id de la fila, que sobrevive a que él renombre el comercio.
   `reciboNo` viaja en el estado con la hora de cada decisión en `reciboNoAt`, y al bajar la nube
   gana, clave a clave, lo último que se dijo (`reciboNoUnion`). Solo sumar listas no bastaba
   (revisión del 12/10/2026): el veto levantado en un móvil seguía en el otro, que lo volvía a
   subir. Sin hora, o con la misma, se suman: otro móvil que aún no sabía del veto no puede
   borrarlo subiendo su lista. */
const RECIBO_NO_MAX=400;
function reciboVetado(s,id,identity,filaId){
  var no=s&&s.reciboNo;
  if(!no||!no.length) return false;
  return no.indexOf(id+"|"+identity)>=0||(filaId!=null&&no.some(function(k){ return k.indexOf(id+"|#"+filaId+"|")===0; }));
}
/* Las claves de un veto: recibo + identidad, y recibo + fila + identidad. La de fila lleva
   también la identidad para que quien lo levante desde OTRO móvil, donde la misma fila tiene
   otro id local, pueda encontrarla (`reciboNoDe`): sin eso el veto seguía vivo en el primero. */
function reciboNoClaves(id,identity,filaId){ return [id+"|"+identity,id+"|#"+filaId+"|"+identity]; }
/* La identidad de una FILA para el veto lleva su ordinal (13/10/2026). Con los apuntes iguales
   del mismo día, varios cargos comparten banco, día, importe y nombre: vetar uno por esa identidad
   a secas los soltaba todos (gastado 0 → 21,98 cuando lo dicho era 10,99) mientras la nube
   desmarcaba solo el tocado. El ordinal viaja con la fila, así que es el mismo en los dos móviles. */
function reciboNoIdentidad(e){ return fixedPaymentIdentity(expenseBankOf(e),e)+obOrdinalSufijo(e); }
function reciboNoDe(s,id,identity,filaId){
  var cola="|"+identity;
  return (s.reciboNo||[]).filter(function(k){
    return k===id+cola||k.indexOf(id+"|#"+filaId+"|")===0||(k.indexOf(id+"|#")===0&&k.slice(-cola.length)===cola);
  });
}
// Pone (`vetar`) o levanta esas claves y apunta cuándo. → {reciboNo, reciboNoAt} para el estado.
function reciboNoPon(s,claves,vetar,ahora){
  ahora=Number(ahora)||Date.now();
  var at=Object.assign({},s.reciboNoAt),no=(s.reciboNo||[]).filter(function(k){ return claves.indexOf(k)<0; });
  // Siempre posterior a lo que ya constaba: con el reloj de este móvil atrasado, lo que se
  // acaba de decir aquí perdería contra lo que el otro dijo antes.
  claves.forEach(function(k){ at[k]=Math.max(ahora,(at[k]||0)+1); });
  return reciboNoTope(vetar?no.concat(claves):no,at);
}
/* Con más de RECIBO_NO_MAX se olvida lo más viejo, pero los alias de «Te deben» (`debenAlias|…`) van
   los últimos en caer: son pocos, los confirmó él uno a uno y perderlos deja a una persona «pendiente»
   sin que nada lo diga, mientras que un veto viejo de un cargo de hace meses ya no se vuelve a ver
   (revisión de la 231). */
/* Tampoco caducan «no es un traspaso mío» (`traspasoNo|…`) ni las parejas de dividendo, que empiezan igual: si cayeran,
   una pareja volvería sola y la otra se quedaría sin contar. Ni lo que respondió del pago de la tarjeta
   (`tarjetaSi|…`, `tarjetaNo|…`): cambiaría lo gastado de un mes ya mirado. */
function reciboNoEsAlias(k){ k=String(k); return /^tarjeta(?:Si|No)\|/.test(k)||k.indexOf("debenAlias|")===0||k.indexOf("traspasoNo|")===0; }
/* Las decisiones de pago (`pagoDec|`) y elecciones de conflicto (`pagoRes|`) viven fuera del tope de 400
   tanto en `reciboNo` como en `reciboNoAt` (sus bajas conservan la hora aunque caduquen otras marcas). */
function reciboNoTope(no,at){
  var claves=Object.keys(at).filter(function(k){ return !(function(k){ k=String(k); return k.indexOf("pagoDec|")===0||k.indexOf("pagoRes|")===0||k.indexOf("nominaProx|")===0||k.indexOf("nominaProxNo|")===0; })(k); });
  if(claves.length>RECIBO_NO_MAX) claves.sort(function(a,b){ return (reciboNoEsAlias(b)-reciboNoEsAlias(a))||(at[b]-at[a]); }).slice(RECIBO_NO_MAX).forEach(function(k){ delete at[k]; });
  var pagos=[], otros=[];
  no.forEach(function(k){ ((function(k){ k=String(k); return k.indexOf("pagoDec|")===0||k.indexOf("pagoRes|")===0||k.indexOf("nominaProx|")===0||k.indexOf("nominaProxNo|")===0; })(k)?pagos:otros).push(k); });
  if(otros.length>RECIBO_NO_MAX){
    var sobra=otros.length-RECIBO_NO_MAX;
    otros=otros.filter(function(k){ if(sobra>0&&!reciboNoEsAlias(k)){ sobra--; return false; } return true; });
    if(otros.length>RECIBO_NO_MAX) otros=otros.slice(-RECIBO_NO_MAX);
  }
  return {reciboNo:pagos.length?otros.concat(pagos):otros,reciboNoAt:at};
}
function reciboNoUnion(local,nube){
  // La regla, clave a clave, es la misma de las lápidas: vive en `unionPorHora` (00-core).
  var na=local.reciboNo||[],u=unionPorHora(na,local.reciboNoAt,nube.reciboNo,nube.reciboNoAt);
  var out=reciboNoTope(u.lista,u.at);
  // Misma lista, misma referencia: la leen los `useMemo` de Gastos y de los totales en cada pull.
  if(out.reciboNo.length===na.length&&out.reciboNo.every(function(k,i){ return k===na[i]; })) out.reciboNo=na;
  return out;
}
function fixedPaymentProof(s,e,y,m,today){
  var p=fixedPaymentStoredProof(s,e,y,m);
  if(p&&reciboVetado(s,e.id,p.identity)) return null;
  if(!p||!fixedPaymentUnique(s,e)||!p.identity||!(p.amount>0)||!p.bank||!occursIn(e,m,y)||!fixedPaymentModelMatches(p,e,m)||!fixedPaymentDate(p.kind==="book"?fixedPaymentBookDate(s,p,e):p.date,y,m,today)) return null;
  if(p.kind!=="expense"&&p.kind!=="book") return null;
  if(p.kind==="expense"){
    if(!fixedPaymentFeedClear(s,p.identity)) return null;
    if((s.deleted||[]).indexOf(p.expenseKey)>=0||(p.expenseLegacyKey&&(s.deleted||[]).indexOf(p.expenseLegacyKey)>=0)) return null;
    // Sin fila local la prueba viaja entre móviles; si sí está, una edición o nueva
    // atribución de deuda no debe conservar la confirmación del cargo anterior.
    var index=fixedPaymentExpenses(s,((/"(\d{4}-\d{2})-\d{2}/.exec(p.identity)||[])[1])||diaMadrid(p.date).slice(0,7)),rows=Array.from(new Set((index.key.get(p.key)||[]).concat(p.expenseId?index.id.get(p.expenseId)||[]:[],index.identity.get(p.identity)||[])));
    rows=fixedPaymentSinCopias(rows,rows.find(function(x){ return x.id===p.expenseId; }));
    if(rows.length>1||rows.some(function(x){ return !fixedExpenseEligible(s,x,e,y,m,today,p.date)||fixedPaymentIdentity(expenseBankOf(x),x)!==p.identity; })) return null;
  } else {
    var target=fixedBancoIn(e,m,y);
    // La atribución queda ligada al id. Para comprobar ambigüedad conservamos el nombre
    // que identificó el BOOK al vincularlo, nunca el rótulo que se está editando ahora.
    var owner=e,owners=s;
    if(p.modelVersion===2){
      owner=Object.assign({},e,{name:p.receiptName});
      owners=Object.assign({},s,{fixed:(s.fixed||[]).map(function(f){ return f.id===e.id?owner:f; })});
    }
    if((s.bankTx||[]).some(function(tx){
      return fixedPaymentIdentity(tx.ent,tx)===p.identity&&(tx.possibleDup||String(tx.status||"").toUpperCase()!=="BOOK");
    })) return null;
    if(cuentasFijas(s,p.bank)!==1||
      !fixedPaymentAutoOwner(owners,owner,y,m,p.bank,p.merchant,p.amount,null,true,p.identity,{id:String(p.key||"").slice(p.bank.length+1),date:p.date,concept:p.concept,note:p.note})) return null;
    // La prueba que se ganó por importe se revalida igual: dos cargos que encajan no son de nadie,
    // y antes del día del recibo no lo paga (no adelanta `paidYm` ni el saldo previsto).
    var porNombre=recNameMatch(owner.name,p.merchant)&&recAmtClose(target,Number(p.amount)),self=Object.assign(fixedPaymentContender(e,y,m),{amount:target});
    if(!porNombre&&!(self.day!=null&&self.day<=today)) return null;
    if(fixedPaymentSinVecinos(s,e,(s.bankTx||[]).filter(function(tx){
      return tx.ent===p.bank&&String(tx.status||"").toUpperCase()==="BOOK"&&fixedPaymentDate(fixedPaymentBookDate(s,fixedPaymentBookRecord(tx),e),y,m,today)&&Number(tx.amount)>0&&
        (porNombre?recNameMatch(owner.name,tx.merchant)&&recAmtClose(target,Number(tx.amount)):!tx.possibleDup&&fixedPaymentPorImporte(s,self,tx));
    })).length>1) return null;
  }
  // La identidad elegida viaja en app_state, incluso si este móvil no tiene extracto. No cambia
  // paidYm: ese campo interviene en los saldos; acreditar el recibo solo cambia su estado visual.
  if((s.fixed||[]).some(function(f){
    var q=fixedPaymentStoredProof(s,f,y,m);
    return f.id!==e.id&&q&&q.identity===p.identity&&fixedPaymentModelMatches(q,f,m);
  })) return null;
  return p;
}
/* La copia del banco marcada como repetida no le discute el recibo a lo que él apuntó a mano: esa copia ya no suma en ningún
   sitio, y contándola como rival el apunte volvía a Gastos con el recibo aún por pagar (23/12/2026). */
function fixedPaymentSinCopias(rows,x){ return rows.filter(function(r){ return r===x||!r.possibleDup||!x||!isManualExpenseSource(x.source); }); }
/* ¿Lo apuntado a mano dice que es ESE recibo? El banco cobra lo que cobra, pero a mano se escribe cualquier cosa: una compra de
   500 en Ocio, o con la nota «no es el alquiler», desaparecía de Gastos por llamarse igual (23/12/2026). Su categoría tiene que
   ser la del recibo; si el recibo no la tiene (al crearlo no se pide), una de recibos o la que dice su nombre. El nombre y la nota
   solo pueden decir el recibo, «recibo», «pago» o su mes. Cualquier otra palabra es una duda, y con duda cuenta en Gastos. */
function reciboDichoAMano(x,e,ym){
  var c=x.category||"otros",suya=/^(otros|recibos)?$/,vale=" "+recNorm([e.name,"recibo pago mes de del",ym].concat(Object.values(MON_I18N).map(function(l){ return l.long[ym.slice(5)-1]; })).join(" "))+" ";
  return (suya.test(c)||c===e.category||suya.test(e.category||"")&&(/^(vivienda|luz|gas|agua|telefonia|seguros|suscripciones|tasas)$/.test(c)||c===autoCategoryKw(recNorm(e.name))))&&
    recNorm([x.merchant,x.note,x.concept].join(" ")).split(" ").every(function(w){ return vale.indexOf(" "+w+" ")>=0; });
}
// `diaPrueba`: el día con que se guardó la prueba de este cargo, si se está releyendo (`fixedPaymentCorrida`).
function fixedExpenseEligible(s,x,e,y,m,today,diaPrueba){
  var target=fixedBancoIn(e,m,y);
  return !!x&&fixedPaymentUnique(s,e)&&!x.possibleDup&&!x.debtId&&!metaDeGasto(x)&&(!x.status||String(x.status).toUpperCase()==="BOOK")&&!!expenseBankOf(x)&&!CAT_NEUTRAS[x.category]&&x.category!=="ingreso"&&
    Number.isFinite(Number(x.amount))&&Number.isFinite(Number(target))&&Number(x.amount)>0&&target>0&&occursIn(e,m,y)&&
    fixedPaymentDate(diaPrueba&&String(x.date).slice(0,10)===diaPrueba?diaPrueba:fixedPaymentDia(s,e,x),y,m,today)&&!expenseIsTombstoned(x,expenseDeletedSet(s))&&fixedPaymentFeedClear(s,fixedPaymentIdentity(expenseBankOf(x),x))&&
    fixedPaymentSinCopias(fixedPaymentExpenses(s,String(x.date).slice(0,7)).identity.get(fixedPaymentIdentity(expenseBankOf(x),x))||[],x).filter(function(r){ return r===x||fixedPaymentDia(s,e,r).slice(0,7)===fixedPaymentDia(s,e,x).slice(0,7); }).length===1&&
    !fixedPaymentChargeOwner(s,x,e,y,m,today);
}
/* El BOOK de ESTE cargo aunque su identidad no case: misma ref, banco y céntimos, contabilizado de
   0 a 7 días DESPUÉS (la tarjeta lleva la fecha de la operación y el BOOK la de contabilización:
   2/10 → 5/10, INC-1810-04 r4). Solo hacia delante, en días UTC para no depender de la zona; y si
   el extracto trae la cuenta de esa ref, tiene que ser la del cargo. */
function fixedPaymentBookSameRef(s,p,x){
  var dia=function(v){ return Date.parse(diaMadrid(v)+"T00:00:00Z")/864e5; },lag=dia(p.date)-dia(x.date);
  return !!x.extId&&p.key===p.bank+"|"+x.extId&&expenseBankOf(x)===p.bank&&lag>=0&&lag<=7&&
    Math.round(Number(x.amount)*100)===Math.round(Number(p.amount)*100)&&
    !(x.obAcc&&fixedPaymentTxs(s,p.key).some(function(t){ return t.acc&&String(t.acc)!==String(x.obAcc); }));
}
function fixedPaymentBookRecord(tx){ return {bank:tx.ent,key:tx.id==null||String(tx.id)===""?null:tx.ent+"|"+tx.id,date:tx.date,amount:tx.amount,identity:fixedPaymentIdentity(tx.ent,tx)}; }
/* FIN-27: el asiento mantiene su fecha bancaria; SOLO su cargo inequívoco con la misma ref
   fija el mes del recibo. No adivinamos por nombre/importe ni elegimos entre refs repetidas.
   El índice depende del histórico, pero los vetos, lápidas y estado del cargo se leen vivos. */
function fixedPaymentBookDate(s,p,e){
  var expenses=s.expenses,cache=fixedPaymentBookDate.cache||(fixedPaymentBookDate.cache=new WeakMap()),refs=Array.isArray(expenses)&&cache.get(expenses);
  if(!refs){
    refs=new Map();
    (expenses||[]).forEach(function(x){
      if(!x||!x.extId||!(Number(x.amount)>0)) return;
      var key=expenseBankOf(x)+"|"+x.extId,rows=refs.get(key);
      if(rows) rows.push(x);else refs.set(key,[x]);
    });
    if(Array.isArray(expenses)) cache.set(expenses,refs);
  }
  var rows=refs.get(p.key)||[],x=rows.length===1?rows[0]:null;
  if(x&&!x.possibleDup&&!x.obPending&&!x.debtId&&!metaDeGasto(x)&&!CAT_NEUTRAS[x.category]&&x.category!=="ingreso"&&
    ["ob","ob-hist"].indexOf(x.source)>=0&&String(x.status||"").toUpperCase()==="BOOK"&&
    (!(x.cur||x.currency)||String(x.cur||x.currency).toUpperCase()==="EUR")&&!expenseIsTombstoned(x,expenseDeletedSet(s))&&fixedPaymentBookSameRef(s,p,x)){
    var account=(s.accounts||[]).find(function(a){ return a.ent===p.bank&&accFixed(a); });
    var known=account?[account.bankIban,account.bankUid].filter(Boolean).map(String):[];
    if(!x.obAcc||!known.length||known.indexOf(String(x.obAcc))>=0) return e&&fixedPaymentNoche(x.date)&&fixedPaymentDia(s,e,x)===String(x.date).slice(0,10)?String(x.date).slice(0,10):diaMadrid(x.date).slice(0,7)!==diaMadrid(p.date).slice(0,7)?diaMadrid(x.date):diaMadrid(p.date);
  }
  // El merge puede reunir la prueba antigua (mes BOOK) y la nueva (mes cargo). La misma
  // identidad conserva UNA atribución aun sin histórico local, sin borrar la copia offline.
  if(!rows.length){
    var dates=new Set(),add=function(q){
      if(q&&q.kind==="book"&&q.key===p.key&&q.identity===p.identity&&q.bank===p.bank&&Number(q.amount)===Number(p.amount)&&q.chargeDate&&
        fixedPaymentBookSameRef(s,p,{extId:String(p.key||"").slice(p.bank.length+1),ent:p.bank,date:q.chargeDate,amount:p.amount})) dates.add(q.chargeDate);
    };
    add(p);(s.fixed||[]).forEach(function(f){
      // Sin pruebas guardadas no aporta nada: mirar antes si su id es único costaba recibos x recibos por movimiento.
      if(!f.paymentProofs||!fixedPaymentUnique(s,f)||p.receiptId!=null&&p.receiptId!==f.id) return;
      Object.keys(f.paymentProofs||{}).forEach(function(k){
        var q=f.paymentProofs[k],M=Number(String(q&&q.chargeDate||"").slice(5,7)),name=q&&q.modelVersion===2?q.receiptName:f.name;
        // No usar fixedPaymentProof aquí: vuelve a pedir esta fecha. El aporte ajeno necesita
        // su contrato propio, identidad bancaria y estado firmes antes de compartir el mes.
        if(q&&q.kind==="book"&&q.bank===accOf(f)&&occursIn(f,M,Number(String(q.chargeDate).slice(0,4)))&&fixedPaymentModelMatches(q,f,M)&&
          q.identity===fixedPaymentIdentity(q.bank,q)&&q.amount>0&&recNameMatch(name,q.merchant)&&recAmtClose(fixedBancoIn(f,M,Number(String(q.chargeDate).slice(0,4))),q.amount)&&
          !reciboVetado(s,f.id,q.identity)&&fixedPaymentFeedClear(s,q.identity)&&
          cuentasFijas(s,q.bank)===1&&
          (s.bankTx||[]).filter(function(tx){ return tx.ent===q.bank&&q.key===tx.ent+"|"+tx.id; }).length<=1) add(q);
      });
    });
    if(dates.size) return dates.size===1?Array.from(dates)[0]:"";
  }
  return diaMadrid(p.date);
}
// ¿Es un cargo de la madrugada del día 1? En Madrid ya es el mes nuevo; en el reloj del banco (UTC), aún el último día del anterior.
function fixedPaymentNoche(date){ return recDay(date)===1&&String(date).slice(0,7)!==diaMadrid(date).slice(0,7); }
/* EL DÍA DEL CARGO NO ES EL MES QUE PAGA (24/12/2026). Un cargo del 1/10 a las 00:15 es del 1 de octubre, pero puede ser el alquiler
   del 30 de septiembre que llega unos minutos tarde: leído siempre en octubre, septiembre volvía a «por pagar» y octubre se daba
   por pagado sin su cobro. Con qué fecha lo lee ESTE recibo: el día 1 si le toca en los primeros `CUOTA_DIAS` días (agua, luz y gas,
   en su ventana y más cerca del mes nuevo), o el último del mes anterior, que es como se leía antes. Lo que ya está guardado en un
   mes, suyo o de otro recibo, manda. Si el mes nuevo ya tiene su cargo, o es de otro recibo que solo toca en el anterior, no se mueve. */
function fixedPaymentDia(s,e,x){
  var ds=diaMadrid(x.date);
  if(!e||!fixedPaymentNoche(x.date)) return ds;
  return fixedPaymentUnaVez(s,e,x,ds,function(){ return fixedPaymentDiaDe(s,e,x,ds,String(x.date).slice(0,10)); });
}
/* Cada mes pregunta por el siguiente (su cargo de madrugada también puede ser del anterior), y por varios caminos: con un año de
   enlaces de madrugada se repetía lo mismo miles de veces. Mientras dura UNA pregunta se contesta una vez; después no se guarda nada.
   `mientras`: lo que vale si se vuelve a preguntar antes de tener la respuesta (dos cargos de la misma madrugada, uno por el otro). */
var fixedPaymentVisto=null;
function fixedPaymentUnaVez(s,e,clave,mientras,calcula){
  var raiz=!fixedPaymentVisto,de=function(m,k){ if(!m.has(k)) m.set(k,new Map());return m.get(k); };
  if(raiz) fixedPaymentVisto=new Map();
  try{
    var m=de(de(fixedPaymentVisto,s),e);
    if(!m.has(clave)){ m.set(clave,mientras);m.set(clave,calcula()); }
    return m.get(clave);
  } finally { if(raiz) fixedPaymentVisto=null; }
}
function fixedPaymentDiaDe(s,e,x,ds,utc){
  var Y=Number(ds.slice(0,4)),M=Number(ds.slice(5,7)),ym=Y*12+M,ant=flowMesAntes(Y,M),fin=Number(utc.slice(8)),suyo=null;
  [e].concat((s.fixed||[]).filter(function(f){ return f.id!==e.id; })).some(function(f){
    var k=fixedPaymentClaveDe(f,ym,x);
    if(k!=null) suyo=k===ym||fixedPaymentCorrida(s,f,k)?ds:utc;
    // La prueba del extracto de OTRO recibo: su hueco dice el mes. La propia se vuelve a leer con la regla de abajo.
    else if(f!==e&&f.paymentProofs) [ym-1,ym].forEach(function(n){ var q=f.paymentProofs[n];if(!suyo&&q&&q.kind==="book"&&fixedPaymentBookSameRef(s,q,x)) suyo=n===ym?ds:utc; });
    return suyo;
  });
  if(suyo) return suyo;
  // Si lleva el nombre de otro recibo, el mes lo dice ese: si no, uno lo leía por nombre en octubre y el otro, por importe, en septiembre.
  var otro=fixedPaymentDelNombre(s,e,x);
  if(otro) return fixedPaymentDia(s,otro,x);
  if(!fixedPaymentCerca(e,Y,M,ant,fin)) return utc;
  return fixedPaymentPropio(s,e,Y,M,x)||(s.fixed||[]).some(function(f){
    return f.id!==e.id&&occursIn(f,ant[1],ant[0])&&!occursIn(f,M,Y)&&accOf(f)===expenseBankOf(x)&&recNameMatch(f.name,x.obName!=null?x.obName:x.merchant)&&recAmtClose(fixedBancoIn(f,ant[1],ant[0]),Number(x.amount));
  })?utc:ds;
}
function fixedPaymentCerca(e,Y,M,ant,fin){
  var dia=occursIn(e,M,Y)?cleanDay(dayIn(e,M,Y)):null;
  return dia!=null&&(dia<=1+CUOTA_DIAS||fixedReciboVariable(e)&&dia<=RECIBO_VAR_DIAS&&(!occursIn(e,ant[1],ant[0])||dia<fin-cleanDay(dayIn(e,ant[1],ant[0]))));
}
/* ¿Ese cargo ya es de OTRO recibo? Por la prueba que ese guarda, aunque la fila todavía no lleve su `reciboId` (24/12/2026): el del
   vecino de otro banco, con el mismo nombre e importe, contaba como el de octubre y dejaba el del día 1 sin pagar los dos meses. */
function fixedPaymentDeOtro(s,e,x){
  if(x.reciboId&&x.reciboId!==e.id) return true;
  var key=fixedExpenseKey(x),identity=fixedPaymentIdentity(expenseBankOf(x),x);
  return (s.fixed||[]).some(function(f){
    return f.id!==e.id&&!!f.paymentProofs&&Object.keys(f.paymentProofs).some(function(k){
      var q=f.paymentProofs[k];
      return !!q&&(q.identity===identity||(q.kind==="book"?fixedPaymentBookSameRef(s,q,x):q.key===key||q.expenseId&&q.expenseId===x.id))&&
        fixedPaymentModelMatches(q,f,(Number(k)-1)%12+1)&&!reciboVetado(s,f.id,identity,x.id);
    });
  });
}
/* Con un cargo de la madrugada del día 1 por medio, dos candidatos no siempre son un empate: el del vecino no cuenta, y el de la
   noche tampoco si a este recibo ya le cobraron los dos meses. Sin ninguno de madrugada se empata como siempre. */
function fixedPaymentSinVecinos(s,e,rows){
  if(rows.length<2) return rows;
  var ref=function(r){ return r.source?r:fixedPaymentFilaDe(s,r); }, pares=rows.map(function(r){ return [r,ref(r)]; });
  if(!pares.some(function(p){ return fixedPaymentNoche(p[1].date); })) return rows;
  return pares.filter(function(p){ return !fixedPaymentDeOtro(s,e,p[1])&&!fixedPaymentDelNombre(s,e,p[1])&&!fixedPaymentSobra(s,e,p[1]); }).map(function(p){ return p[0]; });
}
// El apunte de Gastos de un movimiento del extracto (misma referencia), o el propio movimiento si no está.
function fixedPaymentFilaDe(s,tx){
  var p=fixedPaymentBookRecord(tx);
  return p.key&&(fixedPaymentFilasBanco(s).ref.get(p.key)||[]).find(function(x){ return fixedPaymentBookSameRef(s,p,x); })||Object.assign({},tx,{id:null,extId:p.key?String(tx.id):null});
}
function fixedPaymentSobra(s,e,x){
  if(!fixedPaymentNoche(x.date)) return false;
  var ds=diaMadrid(x.date),Y=Number(ds.slice(0,4)),M=Number(ds.slice(5,7)),ant=flowMesAntes(Y,M);
  return fixedPaymentCerca(e,Y,M,ant,Number(String(x.date).slice(8,10)))&&fixedPaymentPropio(s,e,Y,M,x)&&fixedPaymentPropio(s,e,ant[0],ant[1],x);
}
// El otro recibo que lleva el nombre de este cargo y se lo quedaría, aunque sea de otro banco.
function fixedPaymentDelNombre(s,e,x){
  var nombre=x.obName!=null?x.obName:x.merchant,ds=diaMadrid(x.date),y=Number(ds.slice(0,4)),m=Number(ds.slice(5,7));
  if(recNameMatch(e.name,nombre)) return null;
  return [[y,m]].concat(fixedPaymentNoche(x.date)?[flowMesAntes(y,m)]:[]).reduce(function(hay,en){
    return hay||(s.fixed||[]).find(function(f){ return f.id!==e.id&&occursIn(f,en[1],en[0])&&recNameMatch(f.name,nombre)&&fixedPaymentFilaSuya(s,x,f,en[0],en[1]); });
  },null)||null;
}
/* ¿El motor daría esta fila por suya? El nombre completo y los céntimos tienen que señalar un único recibo, también en otro banco. */
function fixedPaymentFilaSuya(s,x,e,y,m){
  var merchant=recNorm(x.obName!=null?x.obName:x.merchant);
  // Los cuatro creadores no ponen categoría en el recibo: su ausencia no es
  // una categoría distinta. Si existe, sigue vetando comercios incompatibles.
  if(expenseBankOf(x)!==accOf(e)&&e.category&&x.category&&x.category!=="otros"&&x.category!==e.category) return false;
  // El BOOK admite tolerancia de importe; su copia en Gastos no puede eliminar
  // a ese ganador y adjudicar el mismo cargo a otro recibo con céntimos exactos.
  var identity=fixedPaymentIdentity(expenseBankOf(x),x),book=fixedPaymentTxs(s,identity).some(function(tx){
    return String(tx.status||"").toUpperCase()==="BOOK";
  });
  book=book&&fixedPaymentContenders(s,y,m).some(function(f){
    return f.bank===expenseBankOf(x)&&recNameMatch(f.name,merchant)&&recAmtClose(f.amount,Number(x.amount));
  });
  return fixedPaymentAutoOwner(s,e,y,m,expenseBankOf(x),merchant,Number(x.amount),x.category,book);
}
// El mes que paga el cargo `x` en el recibo `f`, y su «hoy»: el último día si ese mes ya acabó. Sin recibo, el del cargo.
function fixedMesCargo(s,f,x,ahora){
  var ds=f?fixedPaymentDia(s,f,x):diaMadrid(x.date),y=Number(ds.slice(0,4)),m=Number(ds.slice(5,7));
  return {y:y,m:m,today:fixedHoyDe(y,m,ahora)};
}
/* ¿El mes (Y,M) ya tiene un cargo de este recibo que no sea `x`? Su prueba, una fila de Gastos o el extracto. Los que entran esa misma
   madrugada cuentan sin más; los de la madrugada en que acaba el mes, solo si este recibo los lee en él. El de la luz que se adelanta
   al mes siguiente no es de este: pagaría los dos. */
function fixedPaymentPropio(s,e,Y,M,x){
  var ym=Y*12+M,mes=flowYm(Y,M),p=e.paymentProofs&&e.paymentProofs[ym],target=fixedBancoIn(e,M,Y),bank=accOf(e),name=recNorm(e.name),del=expenseDeletedSet(s);
  var adelanto=fixedPaymentAdelantado(s,e,M===12?Y+1:Y,M===12?1:M+1,31,true);
  var suya=p&&(p.kind==="book"?fixedPaymentBookSameRef(s,p,x):fixedPaymentClaveDe({paymentProofs:{[ym]:p}},ym,x)!=null);
  if(p&&!suya&&(p.kind==="book"?fixedPaymentBookDate(s,p,e).slice(0,7)===mes:!fixedPaymentCorrida(s,e,ym))) return true;
  var filas=name.length>=4?fixedPaymentExpenseRows(s,name,mes,target).filter(function(r){ return r.reciboId===e.id||fixedPaymentFilaSuya(s,r,e,Y,M); }):[];
  if(fixedReciboVariable(e)) filas=filas.concat((fixedPaymentFilasVar(s).get(bank+"|"+mes)||[]).filter(function(r){ return Math.abs(Number(r.amount)-target)<=RECIBO_VAR_PCT*target&&(r.reciboId===e.id||recNameMatch(e.name,r.obName!=null?r.obName:r.merchant)); }));
  if(filas.some(function(r){
    return r!==x&&r.id!==x.id&&r!==adelanto&&!r.possibleDup&&!r.debtId&&!metaDeGasto(r)&&!fixedPaymentDeOtro(s,e,r)&&!expenseIsTombstoned(r,del)&&!reciboVetado(s,e.id,reciboNoIdentidad(r),r.id)&&
      !fixedPaymentExpenseChoice([x,r],s)&&(diaMadrid(r.date).slice(0,7)===mes||fixedPaymentDia(s,e,r).slice(0,7)===mes);
  })) return true;
  var self=Object.assign(fixedPaymentContender(e,Y,M),{amount:target}),cents=Math.round(Number(x.amount)*100),dia=Date.parse(diaMadrid(x.date)+"T00:00:00Z");
  return (s.bankTx||[]).some(function(tx){
    if(!tx||tx.ent!==bank||tx.possibleDup||String(tx.status||"").toUpperCase()!=="BOOK"||String(tx.date||"").slice(0,7)!==mes||!(Number(tx.amount)>0)) return false;
    var rec=fixedPaymentBookRecord(tx),fila=fixedPaymentFilaDe(s,tx);
    // El suyo: por su referencia o, en un aviso que aún no la tiene, por importe y días.
    if(fixedPaymentBookSameRef(s,rec,x)||!x.extId&&expenseBankOf(x)===bank&&Math.round(Number(tx.amount)*100)===cents&&Math.abs(Date.parse(rec.date.slice(0,10)+"T00:00:00Z")-dia)<=DUP_DIAS_MS) return false;
    if(adelanto&&fila===adelanto) return false;
    // Por importe, solo si no lleva el nombre de otro: con dos recibos iguales, el cobro del vecino no es el suyo.
    return (recNameMatch(e.name,tx.merchant)&&recAmtClose(target,Number(tx.amount))||fixedPaymentPorImporte(s,self,tx)&&!fixedPaymentDelNombre(s,e,fila)&&!fixedPaymentContenders(s,Y,M).some(function(o){
      return !(o.kind==="fixed"&&o.id===e.id)&&o.bank===bank&&recNameMatch(o.name,tx.merchant);
    }))&&!fixedPaymentDeOtro(s,e,fila)&&!reciboVetado(s,e.id,rec.identity)&&(fixedPaymentNoche(fila.date)&&diaMadrid(fila.date).slice(0,7)===mes||fixedPaymentBookDate(s,rec,e).slice(0,7)===mes);
  });
}
/* EL CARGO DEL DÍA 1 DE MADRUGADA ENLAZADO A MANO ANTES DEL 24/12/2026: su prueba guarda el día UTC (30/9) y está en septiembre,
   pero el cargo es del 1 de octubre. Se LEE en el mes de Madrid de la fila y no se reescribe: el otro móvil, si aún no se ha
   actualizado, sigue viendo su dato. Solo si el día guardado es el día UTC de ESA fila (por su id o, si le cambió al
   sincronizar, por su identidad, que ya lleva el día); una prueba del 30 de verdad no se mueve. Si el recibo no se cobra en el
   mes siguiente, o ese mes ya tiene su propio pago, se queda en el que él eligió. → la prueba tal como se lee en ym+1, o null. */
function fixedPaymentCorrida(s,e,ym){
  var p=e.paymentProofs&&e.paymentProofs[ym];
  if(!p||p.kind!=="expense"||String(p.date).slice(8)<"28") return null;
  return fixedPaymentUnaVez(s,e,ym,null,function(){ return fixedPaymentCorridaDe(s,e,ym,p); });
}
function fixedPaymentCorridaDe(s,e,ym,p){
  if(e.paymentProofs[ym+1]&&!fixedPaymentCorrida(s,e,ym+1)) return null;
  var y=Math.floor((ym-1)/12),m=ym-y*12,Y=Math.floor(ym/12),M=ym+1-Y*12;
  if(p.date!==flowYm(y,m)+"-"+new Date(y,m,0).getDate()||!occursIn(e,M,Y)||cleanDay(dayIn(e,M,Y))!==1) return null;
  var index=fixedPaymentExpenses(s,flowYm(Y,M)),rows=p.expenseId&&index.id.get(p.expenseId)||index.identity.get(p.identity)||[],x=rows.length===1?rows[0]:null;
  if(!x||String(x.date).slice(0,10)!==p.date||diaMadrid(x.date)===p.date||fixedPaymentPropio(s,e,Y,M,x)) return null;
  var leida=Object.assign({},p,{date:diaMadrid(x.date)});
  // Se comprueba con el recibo del mes en que se enlazó; el importe del mes siguiente puede ser otro.
  return fixedPaymentModelMatches(p,e,m)?fixedPaymentBind(leida,e,M):leida;
}
// En qué mes está GUARDADA la prueba que se lee en `ym`, o null.
function fixedPaymentClave(s,e,ym){
  return e.paymentProofs&&e.paymentProofs[ym]&&!fixedPaymentCorrida(s,e,ym)?ym:fixedPaymentCorrida(s,e,ym-1)?ym-1:null;
}
// Dónde está guardada la prueba de ESTE cargo: en su mes o, si es de esa madrugada, quizá en el anterior.
function fixedPaymentClaveDe(e,ym,x){
  var ds=diaMadrid(x.date),noche=ds!==String(x.date).slice(0,10)&&Number(ds.slice(0,4))*12+Number(ds.slice(5,7))===ym;
  var k=(noche?[ym,ym-1]:[ym]).find(function(k){
    var p=e&&e.paymentProofs&&e.paymentProofs[k];
    return p&&p.kind==="expense"&&(p.key===fixedExpenseKey(x)||p.expenseId&&p.expenseId===x.id||p.identity===fixedPaymentIdentity(expenseBankOf(x),x));
  });
  return k==null?null:k;
}
// Las pruebas del recibo con el sitio de `ym` libre: la que se lee en el mes siguiente se guarda ya en él, para no pisarla.
function fixedPaymentHueco(s,e,ym){
  var leida=fixedPaymentCorrida(s,e,ym),proofs=Object.assign({},e.paymentProofs);
  if(!leida) return proofs;
  proofs=fixedPaymentHueco(s,e,ym+1);proofs[ym+1]=leida;
  delete proofs[ym];return proofs;
}
function fixedPaymentStoredProof(s,e,y,m){
  var proofs=e.paymentProofs||{},p=proofs[y*12+m],ym=y+"-"+String(m).padStart(2,"0");
  if(p&&p.kind==="expense"&&fixedPaymentCorrida(s,e,y*12+m)) p=null;
  if(!p) p=fixedPaymentCorrida(s,e,y*12+m-1);
  if(!p){ var next=proofs[y*12+m+1];if(next&&next.kind==="book") p=next; }
  if(!p){ var prev=proofs[y*12+m-1];if(prev&&prev.kind==="book"&&prev.chargeDate&&fixedPaymentModelMatches(prev,e,m)) p=prev; }
  return p&&p.kind==="book"&&fixedPaymentBookDate(s,p,e).slice(0,7)!==ym?null:p;
}
/* UN CARGO PAGA UN RECIBO (FIN-23, revisión de youtube-r4, 19/10/2026). Con el BOOK de YouTube
   contabilizado días después del cargo, la identidad de su prueba lleva la fecha y el texto del
   BOOK y no casaba con el cargo: la ficha ofrecía Spotify (mismo banco y céntimos), el enlace se
   escribía y Plan daba los dos por pagados con un solo cargo. Devuelve el OTRO recibo cuyo BOOK
   (prueba guardada o extracto) es este cargo; mira también el mes siguiente para conservar las
   pruebas anteriores a FIN-27 que aún estén bajo la fecha bancaria. Gana el BOOK: así un
   enlace a mano que ya se guardó deja de contar sin borrarlo, y la ficha lo enseña para deshacerlo.
   Dentro de la comprobación se lee el recibo del BOOK con la regla de antes: sin el contador, su
   estado volvería a preguntar por el enlace de Spotify y no acabaría nunca. */
var fixedPaymentOwnerDepth=0;
function fixedPaymentChargeOwner(s,x,e,y,m,today){
  if(fixedPaymentOwnerDepth||!x.extId) return null;
  var bank=expenseBankOf(x),ref=bank+"|"+x.extId,cur=fixedHoy().t,owner=null;
  var txs=fixedPaymentTxs(s,ref).filter(function(tx){
    return String(tx.status||"").toUpperCase()==="BOOK"&&!tx.possibleDup&&
      fixedPaymentBookSameRef(s,{bank:tx.ent,key:tx.ent+"|"+tx.id,date:tx.date,amount:tx.amount},x);
  });
  fixedPaymentOwnerDepth++;
  try{
    for(var ym=y*12+m;ym<=y*12+m+1&&ym<=cur&&!owner;ym++){
      var Y=Math.floor((ym-1)/12),M=ym-Y*12,T=ym===y*12+m?today:fixedHoyDe(Y,M);
      owner=(s.fixed||[]).find(function(f){
        // Conserva el propietario aunque la prueba antigua siga guardada bajo el mes del BOOK.
        if(f.id===e.id&&ym===y*12+m||!occursIn(f,M,Y)) return false;
        var q=fixedPaymentStoredProof(s,f,Y,M);
        if(q&&q.kind==="book"&&q.key===ref&&fixedPaymentBookSameRef(s,q,x)&&fixedPaymentProof(s,f,Y,M,T)===q) return true;
        // El extracto solo cuenta si es lo que acredita ese recibo: con su propia prueba, el BOOK
        // que además casa por nombre (o por importe y día) no le suma otro pago.
        if(accOf(f)!==bank||!txs.length) return false;
        var c=fixedPaymentContender(f,Y,M);
        if(!txs.some(function(tx){ return fixedPaymentBookDate(s,fixedPaymentBookRecord(tx),f).slice(0,7)===Y+"-"+String(M).padStart(2,"0")&&(recNameMatch(f.name,tx.merchant)||fixedPaymentPorImporte(s,c,tx)); })) return false;
        var st=fixedPaymentState(s,f,Y,M,T);
        return !st.proof&&txs.indexOf(st.bankTx)>=0;
      })||null;
    }
  } finally { fixedPaymentOwnerDepth--; }
  return owner;
}
/* Lo que de verdad acredita un recibo: una prueba guardada, el BOOK del extracto o la fila de
   Gastos que el motor adopta. `paidYm` a secas es calendario y Plan ya lo enseña «Por confirmar»:
   si además bloqueaba el enlace a mano, el cargo real no había forma de confirmarlo (INC-1810-04,
   YouTube Premium, rechazo de beta 4.26.145). */
function fixedPaymentEvidence(st){ return !!(st&&(st.proof||st.bankTx||st.expense)); }
/* «Marcado a mano» (SPEC §2.6.3): lo pagó sin cargo del banco (efectivo, Bizum, una tarjeta sin
   conectar). Sin esto el recibo se quedaba para siempre en «Para revisar» y sumando en lo que queda
   por pagar (auditoría 9/11, P0-1). Es su palabra de ESE mes, no una prueba: no casa cargos ni toca
   el saldo leído, y un cargo real que llegue después manda. Mes a mes ({año*12+mes: día}) para que
   el aviso de «hace meses que no se cobra» sepa que esos meses sí se pagaron. */
const FIXED_A_MANO_MESES=14;
// La lectura (`fixedMarcadoAMano`) vive en 07, junto a `isPaidIn` y `fixedPagadoFuera`.
/* day=null desmarca ese mes. Lo de hace más de un año se poda al escribir: nadie lo lee ya.
   Marcar o desmarcar NO mueve el saldo que se ve (la regla de `conSaldoMostrado`): la base se
   desplaza justo lo que cambia lo pintado. Desde ahí ese recibo no se resta del banco (no lo va a
   cobrar); si el banco ya lo había cobrado de verdad, la siguiente lectura o sync lo corrige. */
function fixedMarcarAMano(s,id,y,m,day){
  const ym=y*12+m; let changed=false;
  const fixed=(s.fixed||[]).map(function(e){
    if(e.id!==id) return e;
    const p={};
    Object.keys(e.pagadoAMano||{}).forEach(function(k){ if(Number(k)>ym-FIXED_A_MANO_MESES&&Number(k)!==ym) p[k]=e.pagadoAMano[k]; });
    if(day!=null) p[ym]=day;
    const n=Object.assign({},e);
    if(Object.keys(p).length) n.pagadoAMano=p; else delete n.pagadoAMano;
    if(goalSyncEqual(n,e)) return e;
    changed=true; return n;
  });
  return changed?conSaldoMostrado(s,Object.assign({},s,{fixed:fixed})):s;
}
/* FIN28: parecido sin referencia solo pide una decisión al enlazar A MANO. Se consulta el
   pago que acredita OTRO recibo; nunca entra en identidad, elegibilidad ni pruebas guardadas. */
function fixedPaymentManualLinkWarnings(s,x,e,y,m,today){
  if(!x||!e||x.extId!=null&&String(x.extId)!==""||
    !isManualExpenseSource(x.source)&&["wallet","macrodroid"].indexOf(x.source)<0||
    !fixedExpenseEligible(s,x,e,y,m,today)||fixedPaymentEvidence(fixedPaymentState(s,e,y,m,today))&&!fixedPaymentCedeUI(s,x,e,y,m,today)) return [];
  var bank=expenseBankOf(x),cents=Math.round(Number(x.amount)*100),warnings=[],seen=new Set(),now=madridYmdParts(Date.now()),cur=now.y*12+now.m;
  var day=function(date){ var ds=diaMadrid(date);return /^\d{4}-\d{2}-\d{2}$/.test(ds)?Date.parse(ds+"T00:00:00Z"):NaN; };
  (s.fixed||[]).forEach(function(f){
    if(f.id===e.id) return;
    // La ventana bancaria puede cruzar el mes; FIN27 conserva además el mes de su cargo.
    [y*12+m-1,y*12+m,y*12+m+1].forEach(function(ym){
    if(ym>cur) return;
    var Y=Math.floor((ym-1)/12),M=ym-Y*12,T=ym===y*12+m?today:ym===cur?now.d:new Date(Y,M,0).getDate();
    var st=fixedPaymentState(s,f,Y,M,T),p=st.proof,b=null,ref=null;
    if(p&&p.kind==="book"){
      b=p;ref=p.key&&p.key.indexOf(p.bank+"|")===0?p.key.slice(p.bank.length+1):null;
    } else {
      var row=st.expense;
      if(p&&p.kind==="expense"){
        var rows=(s.expenses||[]).filter(function(r){ return r&&fixedPaymentIdentity(expenseBankOf(r),r)===p.identity&&(!p.expenseId||r.id===p.expenseId); });
        row=rows.length===1?rows[0]:null;
      } else if(!p&&st.bankTx){ b=fixedPaymentBookRecord(st.bankTx);ref=st.bankTx.id; }
      if(!b&&row&&["ob","ob-hist"].indexOf(row.source)>=0&&String(row.status||"").toUpperCase()==="BOOK"){
        b={bank:expenseBankOf(row),date:row.date,amount:row.amount};ref=row.extId;
      }
    }
    if(!b||ref==null||String(ref)===""||b.bank!==bank||Math.round(Number(b.amount)*100)!==cents||
      !(Math.abs(day(b.date)-day(x.date))<=4*864e5)) return;
    var date=diaMadrid(b.date),key=JSON.stringify([f.id,bank,String(ref),date]);
    if(!seen.has(key)){seen.add(key);warnings.push({receiptId:f.id,name:f.name||"",date:date});}
    });
  });
  // Orden de presentación estable: no adjudica cargos ni elige una identidad entre BOOK iguales.
  return warnings.sort(function(a,b){ var A=a.date+"|"+a.receiptId,B=b.date+"|"+b.receiptId;return A<B?-1:A>B?1:0; });
}
/* Un recibo en pausa (o en prueba gratis: `fixedSinCobroIn`) no cuenta en el mes… salvo que esté pagado: si el banco lo cobró igual,
   es un pago de verdad y se enseña y se descuenta como cualquier otro. Así «Pausar» con el
   recibo ya pagado tampoco lo saca del mes (SPEC §2.6.1). Solo lee el estado del pago si hay
   pausa en ese mes: un recibo sin pausa no paga nada por esta comprobación. */
function fixedEnPausa(s,e,y,m,today){
  return fixedSinCobroIn(e,y,m)&&!fixedPaymentState(s,e,y,m,today).paid;
}
/* LO ELEGIDO A MANO MANDA (24/12/2026). El cargo del 1/10 a las 00:15 entra en octubre, que es donde cae. Si ese es el único que
   paga octubre y ella elige OTRO para ese mes, no se le dice «ya está pagado»: el suyo ocupa octubre y el de la noche pasa a
   septiembre, que es de donde venía, si le hace falta; si no, queda suelto. Solo cede un cargo de esa madrugada: con cualquier otro
   sigue haciendo falta quitar antes el enlace. → {x: el que lo ocupa, identity, base: el estado con el sitio libre} o null. */
function fixedPaymentCede(s,e,x,y,m,st){
  var p=st.proof,tx=p?null:st.bankTx,q=p?p.kind==="expense"?(s.expenses||[]).filter(function(r){ return r&&(r.id===p.expenseId||!p.expenseId&&fixedPaymentIdentity(expenseBankOf(r),r)===p.identity); }):
    (s.expenses||[]).filter(function(r){ return r&&r.extId&&fixedPaymentBookSameRef(s,p,r); }):tx?[fixedPaymentFilaDe(s,tx)]:[st.expense];
  q=q.length===1&&q[0]&&q[0].id?q[0]:null;
  if(!q||q.id===x.id||fixedPaymentNoche(x.date)||!fixedPaymentNoche(q.date)||diaMadrid(q.date).slice(0,7)!==flowYm(y,m)) return null;
  var ym=y*12+m,mano=!!p&&p.kind==="expense";
  return {x:q,identity:fixedPaymentIdentity(expenseBankOf(q),q),mano:mano,base:p?Object.assign({},s,{fixed:s.fixed.map(function(f){
    if(f.id!==e.id) return f;
    var proofs=Object.assign({},f.paymentProofs);[ym-1,ym,ym+1].forEach(function(k){ if(proofs[k]&&proofs[k].identity===p.identity) delete proofs[k]; });
    var n=Object.assign({},f,{paymentProofs:proofs});
    if(n.paidYm===ym&&n.paidDay===recDay(p.date)){ delete n.paidYm;delete n.paidDay; }
    return n;
  })}):s};
}
// El que dejaría su sitio al enlazar `x`, para decirlo antes de confirmar. Sin nadie, o si no se puede, null.
function fixedPaymentCedeUI(s,x,e,y,m,today){
  var st=e&&x&&fixedPaymentState(s,e,y,m,today),c=st&&fixedPaymentEvidence(st)&&fixedPaymentCede(s,e,x,y,m,st);
  return c&&linkFixedPayment(s,x.id,e.id,y,m,today)!==s?c:null;
}
// Las filas que se han quedado sin la marca de su recibo al ceder el sitio: suben así a la nube.
function filasSinMarca(antes,despues){
  return antes.expenses===despues.expenses?[]:despues.expenses.filter(function(r,i){ var a=antes.expenses[i];return a&&r&&a!==r&&a.id===r.id&&a.reciboId&&!r.reciboId; });
}
function linkFixedPayment(s,expenseId,fixedId,y,m,today,expected){
  var x=(s.expenses||[]).find(function(r){ return r.id===expenseId; });
  if(!x) return s;
  if(expected&&expected.identity!==fixedPaymentIdentity(expenseBankOf(x),x)) return s;
  var key=fixedExpenseKey(x),ym=y*12+m;
  if(fixedId==null){
    var changed=false,unlinked=(s.fixed||[]).map(function(e){
      var clave=fixedPaymentClaveDe(e,ym,x);
      if(clave==null) return e;
      changed=true;
      var p=e.paymentProofs[clave],proofs=Object.assign({},e.paymentProofs); delete proofs[clave];
      var un=Object.assign({},e,{paymentProofs:proofs});
      // Tras un pull, planSyncDerived escribe paidYm/paidDay a partir de ESTA prueba; al deshacerla la marca se va con ella,
      // o el recibo seguiría «pagado» sin cargo detrás (retirada con vínculo tardío, 25/10/2026). Una marca de otro día o manual se respeta.
      if(e.paidYm===clave&&e.paidDay===recDay(p.date)||e.paidYm===ym&&e.paidDay===recDay(x.date)){ delete un.paidYm; delete un.paidDay; }
      return un;
    });
    return changed?Object.assign({},s,{fixed:unlinked}):s;
  }
  var e=(s.fixed||[]).find(function(f){ return f.id===fixedId; });
  if(!e||!fixedExpenseEligible(s,x,e,y,m,today)) return s;
  if(expected&&expected.model!==fixedPaymentModel(e,m)) return s;
  // Un `paidYm` que llega con el diálogo abierto es otra confirmación: no se escribe encima.
  if(expected&&((expected.paidYm||null)!==(e.paidYm||null)||(expected.paidDay||null)!==(e.paidDay||null))) return s;
  var st=fixedPaymentState(s,e,y,m,today),cede=fixedPaymentEvidence(st)?fixedPaymentCede(s,e,x,y,m,st):null,antes=s;
  // Lo que ocupa el mes tiene que ser lo que decía el diálogo: si ha llegado otra confirmación, no se escribe encima.
  if(fixedPaymentEvidence(st)&&(!cede||expected&&expected.cede!==cede.identity)) return s;
  if(cede) s=cede.base;
  if((s.fixed||[]).some(function(f){
    if(cede&&f.id===fixedId) return false;
    var p=fixedPaymentProof(s,f,y,m,today);
    var tx=fixedPaymentState(s,f,y,m,today).bankTx;
    return p&&((f.id!==fixedId&&p.identity===fixedPaymentIdentity(expenseBankOf(x),x))||(f.id===fixedId))||
      tx&&fixedPaymentIdentity(tx.ent,tx)===fixedPaymentIdentity(expenseBankOf(x),x);
  })) return antes;
  var p={kind:"expense",key:key,identity:fixedPaymentIdentity(expenseBankOf(x),x),expenseId:x.id,expenseKey:keyOfExpense(x),expenseLegacyKey:keyOfExpenseLegacy(x),date:fixedPaymentDia(s,e,x),bank:expenseBankOf(x),amount:Number(x.amount),model:fixedPaymentModel(e,m)};
  p=fixedPaymentBind(p,e,m);
  var con=Object.assign({},s,{fixed:(s.fixed||[]).map(function(f){
    return f.id===fixedId?Object.assign({},f,{paymentProofs:Object.assign(fixedPaymentHueco(s,f,ym),{[ym]:p})}):f;
  })});
  if(!cede) return con;
  if(reciboPagadoCon(fixedPaymentState(con,con.fixed.find(function(f){ return f.id===fixedId; }),y,m,today))!==p.identity) return antes;
  if(cede.mano){
    // El que ella había enlazado sigue siendo del recibo si el mes que acaba lo necesita; si no, pierde también su marca.
    var ant=flowMesAntes(y,m),otra=linkFixedPayment(con,cede.x.id,fixedId,ant[0],ant[1],new Date(ant[0],ant[1],0).getDate()),suelto=otra===con&&desmarcarCargoEnlazado(con,cede.x.id,fixedId);
    con=suelto?suelto.state:otra;
  }
  return conSaldoMostrado(antes,con);
}
function reconcileFixedPaymentProofs(s,y,m,today){
  var changed=false,ym=y*12+m;
  var fixed=(s.fixed||[]).map(function(e){
    var posted=e.paymentProofs&&e.paymentProofs[ym];
    if(posted&&posted.kind==="book"){
      var date=fixedPaymentBookDate(s,posted,e),Y=Number(date.slice(0,4)),M=Number(date.slice(5,7)),targetYm=Y*12+M;
      if(targetYm===ym-1&&!e.paymentProofs[targetYm]&&fixedPaymentProof(s,e,Y,M,new Date(Y,M,0).getDate())===posted){
        var rekeyed=Object.assign({},e.paymentProofs,{[targetYm]:Object.assign({},posted,{chargeDate:date})});delete rekeyed[ym];
        changed=true;e=Object.assign({},e,{paymentProofs:rekeyed});
        if(e.paidYm===ym&&e.paidDay===recDay(posted.date)){ delete e.paidYm;delete e.paidDay; }
      }
    }
    if(!occursIn(e,m,y)) return e;
    var existing=fixedPaymentProof(s,e,y,m,today);
    if(existing){
      if(existing.kind!=="book") return e;
      var chargeDate=fixedPaymentBookDate(s,existing,e);
      if(e.paymentProofs[ym-1]===existing||chargeDate===diaMadrid(existing.date)||existing.chargeDate===chargeDate&&e.paymentProofs[ym]===existing) return e;
      var moved=Object.assign({},e.paymentProofs,{[ym]:Object.assign({},existing,{chargeDate:chargeDate})});
      // Solo se mueve ESTA prueba válida; una prueba inválida u otra referencia se conserva.
      if(moved[ym+1]===existing) delete moved[ym+1];
      changed=true;var movedFixed=Object.assign({},e,{paymentProofs:moved});
      if(e.paidYm===ym+1&&e.paidDay===recDay(existing.date)){ delete movedFixed.paidYm;delete movedFixed.paidDay; }
      return movedFixed;
    }
    // Una prueba existente inválida necesita confirmación expresa, no una conversión
    // por coincidencia de nombre al sincronizar (incluido Ibi → IBI).
    if(e.paymentProofs&&Object.prototype.hasOwnProperty.call(e.paymentProofs,ym)||fixedPaymentStoredProof(s,e,y,m)) return e;
    var status=fixedPaymentState(s,e,y,m,today),tx=status.bankTx;
    if(!tx) return e;
    changed=true;
    var p={kind:"book",key:tx.ent+"|"+(tx.id||[tx.date,tx.amount,tx.merchant].join("|")),identity:fixedPaymentIdentity(tx.ent,tx),date:tx.date,bank:tx.ent,merchant:tx.merchant,amount:Number(tx.amount),model:fixedPaymentModel(e,m)};
    // Sin el nombre, lo que dice que es un adeudo va en el concepto: la prueba lo lleva para que el
    // otro móvil, sin extracto, la revalide igual.
    if(tx.concept) p.concept=tx.concept;
    if(tx.note) p.note=tx.note;
    var chargeDate=fixedPaymentBookDate(s,p,e);if(chargeDate!==diaMadrid(p.date)) p.chargeDate=chargeDate;
    p=fixedPaymentBind(p,e,m);
    return Object.assign({},e,{paymentProofs:Object.assign({},e.paymentProofs,{[ym]:p})});
  });
  // Mover la prueba o su marca no trae un saldo nuevo: el banco puede fallar y TR
  // puede depender del puente nativo. La migración conserva el saldo ya mostrado.
  return changed?conSaldoMostrado(s,Object.assign({},s,{fixed:fixed})):s;
}
function rekeyFixedPaymentExpense(s,old,next){
  if(old.id!==next.id||fixedPaymentIdentity(expenseBankOf(old),old)!==fixedPaymentIdentity(expenseBankOf(next),next)) return s;
  var changed=false,fixed=(s.fixed||[]).map(function(f){
    var proofs=f.paymentProofs,copy=null;
    Object.keys(proofs||{}).forEach(function(ym){
      var p=proofs[ym];
      if(!p||p.kind!=="expense"||p.identity!==fixedPaymentIdentity(expenseBankOf(old),old)) return;
      var y=Math.floor((Number(ym)-1)/12),m=Number(ym)-y*12,leido=Number(ym)+(fixedPaymentCorrida(s,f,Number(ym))?1:0),Y=Math.floor((leido-1)/12),M=leido-Y*12;
      var today=fixedHoyDe(Y,M);
      if(!fixedPaymentModelMatches(p,f,m)||!fixedExpenseEligible(s,next,f,Y,M,today,p.date)||(s.fixed||[]).some(function(other){
        var q=other.paymentProofs&&other.paymentProofs[ym]; return other.id!==f.id&&q&&q.identity===p.identity;
      })) return;
      if(!copy) copy=Object.assign({},proofs);
      copy[ym]=Object.assign({},p,{key:fixedExpenseKey(next),expenseId:next.id,expenseKey:keyOfExpense(next),expenseLegacyKey:keyOfExpenseLegacy(next)});
    });
    if(!copy) return f;
    changed=true; return Object.assign({},f,{paymentProofs:copy});
  });
  // Editar el nombre retira la clave anterior para que el sync no recree la fila. La
  // prueba debe seguir al cargo vivo sin confundir esa lápida con borrar el pago.
  return changed?Object.assign({},s,{fixed:fixed}):s;
}
// La edición comparte la validación de la marca con el estado: ver un BOOK nuevo no prueba
// que paidYm fuese válido antes de guardar, y una prueba movida de mes tampoco lo acredita.
function fixedPaymentPersistedDay(s,e,y,m,today){
  var ym=y+"-"+String(m).padStart(2,"0"),paidDay=e.paidYm===y*12+m&&Number(e.paidDay);
  var persisted=paidDay>=1&&paidDay<=today&&paidDay<=new Date(y,m,0).getDate();
  var posted=e.paymentProofs&&e.paymentProofs[y*12+m];
  if(posted&&posted.kind==="book"&&(paidDay===recDay(posted.date)||paidDay===recDay(posted.chargeDate))&&fixedPaymentBookDate(s,posted,e).slice(0,7)!==ym) persisted=false;
  // La marca que dejó en septiembre el cargo que ahora se lee en octubre no paga los dos meses.
  if(posted&&persisted&&posted.kind==="expense"&&paidDay===recDay(posted.date)&&fixedPaymentCorrida(s,e,y*12+m)) persisted=false;
  return persisted?paidDay:null;
}
// `aMano`: la misma búsqueda por nombre, admitiendo lo apuntado a mano (`reciboApuntadoAMano`). Nunca da el recibo por pagado.
function fixedPaymentState(s,e,y,m,today,aMano){
  var day=dayIn(e,m,y),ym=y+"-"+String(m).padStart(2,"0");
  var target=fixedBancoIn(e,m,y);
  var bank=accOf(e),delMes=fixedPaymentUna(s,bank+"|"+ym+"|"+today,function(){
    // `fixedPaymentBookDate` lleva la fecha como mucho 7 días atrás: fuera de esa ventana ni se pregunta (con años de extracto se notaba).
    var desde=ym+"-01",tope=new Date(Date.UTC(y,m,7)).toISOString().slice(0,10);
    return (s.bankTx||[]).filter(function(tx){
      if(!tx||tx.ent!==bank||!(Number(tx.amount)>0)) return false;
      var crudo=String(tx.date||"").slice(0,10);
      if(crudo<desde||crudo>tope||tx.possibleDup||String(tx.status||"").toUpperCase()!=="BOOK") return false;
      var ds=fixedPaymentBookDate(s,fixedPaymentBookRecord(tx)),d=recDay(ds);
      // El del día 1 del mes que viene puede ser de la última noche de este: lo decide cada recibo, abajo.
      return /^\d{4}-\d{2}-\d{2}$/.test(ds)&&(ds.slice(0,7)===ym&&d!=null&&d<=today&&d<=new Date(y,m,0).getDate()||ds===flowYm.apply(null,flowMesDespues(y,m))+"-01"&&crudo>=ds);
    });
  });
  delMes=delMes.filter(function(tx){
    var ds=String(tx.date).slice(8,10)>"08"?null:fixedPaymentBookDate(s,fixedPaymentBookRecord(tx),e);
    return !ds||ds.slice(0,7)===ym&&recDay(ds)<=today;
  });
  if((s.reciboNo||[]).length) delMes=delMes.filter(function(tx){ return !reciboVetado(s,e.id,fixedPaymentIdentity(tx.ent,tx)); });
  var matches=delMes.filter(function(tx){ return recNameMatch(e.name,tx.merchant)&&recAmtClose(target,Number(tx.amount)); });
  // Por importe y día solo si ningún cargo del mes lleva su nombre: con nombre e importe
  // distinto, ese es su cargo (factura que sube) y no otro que cuadre por casualidad.
  if(!matches.length&&!delMes.some(function(tx){ return recNameMatch(e.name,tx.merchant); })){
    var self=Object.assign(fixedPaymentContender(e,y,m),{amount:target});
    // Antes de su día no: un cargo parecido de antes no adelanta el pago ni el saldo previsto.
    matches=self.day!=null&&self.day<=today?delMes.filter(function(tx){ return fixedPaymentPorImporte(s,self,tx); }):[];
  }
  matches=fixedPaymentSinVecinos(s,e,matches);
  var paidDay=fixedPaymentPersistedDay(s,e,y,m,today),persisted=paidDay!=null;
  var tx=matches.length===1?matches[0]:null;
  if(tx){
    if((s.fixed||[]).some(function(f){
      var p=fixedPaymentProof(s,f,y,m,today)||fixedPaymentBookRival(s,f,y,m,fixedPaymentIdentity(tx.ent,tx));
      return f.id!==e.id&&p&&p.identity===fixedPaymentIdentity(tx.ent,tx);
    })) tx=null;
  }
  if(tx){
    // El feed solo identifica entidad: exige una cuenta y un único ganador antes de
    // guardarlo. Una cuota o un puntual también pueden reclamar este mismo cargo.
    var accounts=(s.accounts||[]).filter(function(a){ return a.ent===bank&&accFixed(a); });
    if(accounts.length!==1||!fixedPaymentAutoOwner(s,e,y,m,bank,tx.merchant,Number(tx.amount),null,true,fixedPaymentIdentity(tx.ent,tx),tx)) tx=null;
  }
  var proof=fixedPaymentProof(s,e,y,m,today),expense=null;
  // El extracto es local, pero Gastos conserva el cargo importado o notificado. El
  // nombre completo y los céntimos deben identificar un único recibo incluso en otra
  // entidad; un token genérico o importe parecido requiere confirmación expresa (10/10).
  var name=recNorm(e.name);
  if((aMano||!proof&&!persisted&&!tx&&matches.length<2&&!fixedPaymentStoredProof(s,e,y,m))&&name.length>=4){
    var rows=fixedPaymentExpenseRows(s,name,ym,target).filter(function(x){
      if(!x||["ob","ob-hist","wallet","macrodroid","tr"].indexOf(x.source)<0&&!(aMano&&isManualExpenseSource(x.source)&&reciboDichoAMano(x,e,ym))||fixedPaymentDia(s,e,x).slice(0,7)!==ym) return false;
      if((x.cur||x.currency)&&String(x.cur||x.currency).toUpperCase()!=="EUR"||expenseBankOf(x)==="efectivo") return false;
      if(Math.round(Number(x.amount)*100)!==Math.round(Number(target)*100)) return false;
      var merchant=recNorm(x.obName!=null?x.obName:x.merchant);
      if(merchant.length<4||(" "+merchant+" ").indexOf(" "+name+" ")<0) return false;
      if(!fixedExpenseEligible(s,x,e,y,m,today)||reciboVetado(s,e.id,reciboNoIdentidad(x),x.id)) return false;
      if(!fixedPaymentFilaSuya(s,x,e,y,m)) return false;
      return !(s.fixed||[]).some(function(f){
        var p=fixedPaymentProof(s,f,y,m,today);
        return f.id!==e.id&&p&&p.identity===fixedPaymentIdentity(expenseBankOf(x),x);
      });
    });
    expense=fixedPaymentExpenseChoice(fixedPaymentSinVecinos(s,e,rows),s);
  }
  // Agua, luz o gas que cobra otra cifra u otro día, también a final del mes anterior (#937).
  var adelantado=false;
  if(!proof&&!persisted&&!tx&&!expense&&!fixedPaymentStoredProof(s,e,y,m)){ expense=fixedPaymentAdelantado(s,e,y,m,today,true); adelantado=!!expense; }
  var paid=!!proof||!!persisted||!!tx||!!expense;
  return {paid:paid,day:paid?(proof?recDay(proof.kind==="book"?fixedPaymentBookDate(s,proof,e):proof.date):persisted?paidDay:tx?recDay(fixedPaymentBookDate(s,fixedPaymentBookRecord(tx),e)):recDay(fixedPaymentDia(s,e,expense))):day,
    overdue:!paid&&day!=null&&day<today,bankTx:tx,paidBank:paid?(proof?proof.bank:tx?tx.ent:expense?expenseBankOf(expense):bank):null,
    paidAmount:proof?Number(proof.amount):tx?Number(tx.amount):expense?Number(expense.amount):null,proof:proof,expense:expense,adelantado:adelantado,mes:expense?Number(fixedPaymentDia(s,e,expense).slice(5,7)):null};
}
/* RECIBOS QUE CAMBIAN DE CIFRA Y DE DÍA: agua, luz y gas (#937, 8/12/2026). Aigües bimensual con
   122,02 € previstos para diciembre cobró 112,67 € el 30/11: otra cifra y otro mes, y el recibo seguía
   en «No ha llegado» con el cargo ya restado del saldo («¿Te llega?» lo restaba dos veces). Para estos
   recibos el cargo vale si es del mismo banco, a ±`RECIBO_VAR_DIAS` días de su día (también en el mes
   de antes) y con el importe a ±`RECIBO_VAR_PCT`; y, para casarlo solo, con el nombre del emisor o con
   la marca que él le puso desde «Para revisar» (`reciboId`, «Ya llegó: es este cargo», viaja a la
   nube). Sin nombre (`conEmisor`=false) se busca solo para PREGUNTAR: un adeudo o un comercio de esa
   categoría. Vallas de siempre: ni cuota, ni meta, ni traspaso, ni ingreso, ni repetido, ni borrado,
   ni de otro recibo, ni vetado, ni prueba de otro pago; y el cargo tiene que caer más cerca de ESTE
   cobro que del anterior o el siguiente del mismo recibo, o un mensual se quedaría el del mes vecino.
   Hacia delante solo hasta hoy: lo que cobre el mes que viene se verá cuando llegue. → fila o null. */
const RECIBO_VAR_DIAS=15, RECIBO_VAR_PCT=0.25;
/* El barrido de palabras clave se recuerda por nombre: esto se pregunta por cada recibo y mes en cada pintado,
   y al volver a la app era el sitio donde más tiempo se iba (23/12/2026). Las palabras son constantes. */
const RECIBO_VAR_CAT=new Map();
function fixedReciboVariable(e){
  var cats={agua:1,luz:1,gas:1};
  if(!e) return false;
  if(e.variable||cats[e.category]) return true;
  var n=recNorm(e.name),v=RECIBO_VAR_CAT.get(n);
  if(v===undefined){ if(RECIBO_VAR_CAT.size>500) RECIBO_VAR_CAT.clear(); v=!!cats[autoCategoryKw(n)]; RECIBO_VAR_CAT.set(n,v); }
  return v;
}
function fixedPaymentFilasVar(s){
  var xs=s&&s.expenses; if(!Array.isArray(xs)) return new Map();
  var cache=fixedPaymentFilasVar.cache||(fixedPaymentFilasVar.cache=new WeakMap()),hit=cache.get(xs);
  if(hit) return hit;
  hit=new Map();
  xs.forEach(function(x){
    if(!x||["ob","ob-hist","wallet","macrodroid","tr"].indexOf(x.source)<0||!(Number(x.amount)>0)) return;
    var ds=diaMadrid(x.date),bank=expenseBankOf(x);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(ds)||!bank||bank==="efectivo") return;
    [ds.slice(0,7)].concat(fixedPaymentNoche(x.date)?[String(x.date).slice(0,7)]:[]).forEach(function(mes){ var k=bank+"|"+mes,l=hit.get(k); if(l) l.push(x); else hit.set(k,[x]); });
  });
  cache.set(xs,hit);return hit;
}
function fixedPaymentAdelantado(s,e,y,m,today,conEmisor){
  if(!fixedReciboVariable(e)||!occursIn(e,m,y)||fixedSinCobroIn(e,y,m)||!fixedPaymentUnique(s,e)) return null;
  var day=cleanDay(dayIn(e,m,y)),target=fixedBancoIn(e,m,y),bank=accOf(e);
  if(day==null||!(target>0)) return null;
  var DIA=864e5,due=Date.UTC(y,m-1,day)/DIA,hoy=Date.UTC(y,m-1,today)/DIA;
  // El cobro anterior y el siguiente del mismo recibo (hasta un año): el cargo es del más cercano.
  var vecinos=[];
  [-1,1].forEach(function(paso){
    for(var k=1;k<=12;k++){
      var t=y*12+m-1+paso*k,Y=Math.floor(t/12),M=t%12+1;
      if(!occursIn(e,M,Y)) continue;
      var d=cleanDay(dayIn(e,M,Y)); if(d!=null) vecinos.push(Date.UTC(Y,M-1,d)/DIA); break;
    }
  });
  var idx=fixedPaymentFilasVar(s),del=expenseDeletedSet(s),otros={};
  (s.fixed||[]).forEach(function(f){ Object.keys(f.paymentProofs||{}).forEach(function(k){ var p=f.paymentProofs[k]; if(p&&p.identity) otros[p.identity]=1; }); });
  var filas=[];
  [m-1,m].forEach(function(mm){
    var Y=mm<1?y-1:y,M=mm<1?12:mm;
    (idx.get(bank+"|"+Y+"-"+String(M).padStart(2,"0"))||[]).forEach(function(x){ if(filas.indexOf(x)<0) filas.push(x); });
  });
  var cands=filas.filter(function(x){
    // El importe primero: descarta casi todo sin tener que leer la fecha.
    if(Math.abs(Number(x.amount)-target)>RECIBO_VAR_PCT*target) return false;
    var d=Date.parse(fixedPaymentDia(s,e,x)+"T00:00:00Z")/DIA;
    if(d<due-RECIBO_VAR_DIAS||d>due+RECIBO_VAR_DIAS||d>hoy) return false;
    if(x.possibleDup||x.obPending||x.debtId||metaDeGasto(x)||CAT_NEUTRAS[x.category]||x.category==="ingreso") return false;
    if(x.status&&String(x.status).toUpperCase()!=="BOOK") return false;
    if(x.reciboId&&x.reciboId!==e.id||expenseIsTombstoned(x,del)) return false;
    if(otros[fixedPaymentIdentity(expenseBankOf(x),x)]||reciboVetado(s,e.id,reciboNoIdentidad(x),x.id)) return false;
    if(vecinos.some(function(v){ return Math.abs(d-v)<=Math.abs(d-due); })) return false;
    var nombre=x.obName!=null?x.obName:x.merchant;
    if(conEmisor) return x.reciboId===e.id||recNameMatch(e.name,nombre);
    return (x.source==="ob"||x.source==="ob-hist")&&!recNameMatch(e.name,nombre)&&fixedPaymentAdeudo({merchant:nombre,concept:x.concept,note:x.note,card:x.card},e);
  });
  // Lo que él marcó manda; si no, solo un candidato (dos que encajan no son de nadie).
  var mano=cands.filter(function(x){ return x.reciboId===e.id; });
  if(mano.length) return mano.length===1?mano[0]:null;
  if(conEmisor) return cands.length===1?cands[0]:null;
  // Para preguntar, el más parecido en importe.
  return cands.sort(function(a,b){ return Math.abs(a.amount-target)-Math.abs(b.amount-target); })[0]||null;
}
// El cargo del banco que el emparejado automático escondió como gemelo de este aviso: mismo
// banco e importe y contabilizado. Solo vale el par automático vivo, no uno separado a mano.
function gemeloBancoDeCuota(s,x){
  return (s.expenses||[]).find(function(b){
    return b&&b.autoGemelo===x.id&&b.possibleDup&&!b.gemeloSeparado&&b.source==="ob"&&!b.obPending&&(!b.status||String(b.status).toUpperCase()==="BOOK")&&
      expenseBankOf(b)===expenseBankOf(x)&&Math.round(Number(b.amount)*100)===Math.round(Number(x.amount)*100);
  })||null;
}
// Los gastos de una deuda, en su orden. Se pregunta por cada deuda y mes varias veces en cada pintado, y cada vez se
// recorría el histórico entero (23/12/2026). Se guarda por la lista: si cambia un gasto, la lista es otra.
function debtFilas(s,id){
  var xs=s&&s.expenses; if(!Array.isArray(xs)||!id) return [];
  var cache=debtFilas.cache||(debtFilas.cache=new WeakMap()),por=cache.get(xs);
  if(!por){
    por=new Map();
    xs.forEach(function(x){ if(!x||!x.debtId) return; var l=por.get(x.debtId); if(l) l.push(x); else por.set(x.debtId,[x]); });
    cache.set(xs,por);
  }
  return por.get(id)||[];
}
/* El cargo que enlazó la app y paga la cuota de una deuda SIN DÍA en ese mes, o null (25/12/2026). Sin día no se sabe
   de qué mes es, y con el banco ya en 740 «Puedes gastar» restaba otra vez los 60. Hacen falta dos pruebas:
   - el mes anterior tiene ya el suyo, así que este no es aquel que llegó tarde. Dos en un mes no deciden nada;
   - el saldo se leyó otro día posterior al cargo, y lo lleva dentro. El banco da el día y no la hora: el mismo día no
     se sabe. Y del mismo banco que carga la deuda, que es de donde se descuenta. */
function cuotaSinDiaProbada(s,d,y,m,vale){
  var deleted=expenseDeletedSet(s);
  var unico=function(yy,mm){
    var ym=yy+"-"+String(mm).padStart(2,"0"),q=Math.round((debtCuotaIn(d,yy,mm)+debtBalloonIn(d,yy,mm))*100);
    // El gemelo automático es el mismo cobro que su aviso; cualquier otra fila repetida deja la duda.
    var l=debtFilas(s,d.id).filter(function(x){ return !x.autoGemelo&&diaMadrid(x.date).slice(0,7)===ym&&!expenseIsTombstoned(x,deleted); });
    return l.length===1&&vale(l[0])&&(l[0].debtManual||Math.round(Number(l[0].amount)*100)===q)?l[0]:null;
  };
  var x=unico(y,m),bank=d.account||"sabadell";
  if(!x||x.debtManual||expenseBankOf(x)!==bank||!unico(m===1?y-1:y,m===1?12:m-1)) return null;
  var leido=saldoLeidoDelBanco(s,bank);
  return leido>0&&diaMadrid(new Date(leido).toISOString())>diaMadrid(x.date)?x:null;
}
/* Una cuota vinculada ya contabilizada puede adelantarse al vencimiento. El vínculo identifica
   la deuda; el cargo cercano identifica SU mes, también al cruzar el día 1. No reanclamos el
   saldo ni el principal: el banco ya incluye el pago (feedback 2/10/2026). */
function debtPaymentState(s,d,y,m,today){
  // El día de ESE mes (`diaDelMes`, DIN-05): con el 31 sin recortar, el 30 de noviembre la cuota
  // seguía «por venir» aquí mientras el saldo ya la restaba, y «¿Te llega?» la quitaba dos veces.
  var day=diaDelMes(cleanDay(dayOf(d)),y,m),target=debtCuotaIn(d,y,m)+debtBalloonIn(d,y,m);
  var unique=!!d.id&&(s.debts||[]).filter(function(other){ return other.id===d.id; }).length===1;
  var deleted=expenseDeletedSet(s),end=new Date(y,m-1,today,23,59,59).getTime();
  var ultima=debtUltimaViva(d,y,m);
  // El día que se espera el cobro: el del banco si cobra otro (`debtDiaBanco`, fallo real 08/12).
  var esperado=day==null?null:debtChargeDay(d,y,m,s);
  // Lo que hace falta para que una fila cuente como cobro de esta deuda, sea la cuota o un trozo.
  var base=function(x,sinDiaVale){
    // Sin día no se adivina de qué mes es un cargo que enlazó el motor (salvo `cuotaSinDiaProbada`). El que él marcó a mano sí la paga
    // (decisión de la 4.26.200), en el mes del cargo: si no, no habría forma de darla por cobrada.
    if(!unique||day==null&&!sinDiaVale&&!(x&&x.debtManual)) return false;
    // amount ya está normalizado a EUR; origCur solo conserva el rastro bancario. Un
    // esquema externo que aún rotule amount con otra moneda no acredita euros.
    if(x&&(x.cur||x.currency)&&String(x.cur||x.currency).toUpperCase()!=="EUR") return false;
    /* La previsión muestra la cuota acordada: un cargo parecido que enlazó el MOTOR (por nombre o
       por el comercio aprendido) no la acredita; se comparan céntimos EUR. La excepción es la fila
       que él marcó a mano como cuota de esta deuda (`debtManual`, «Es la cuota de…»): esa la paga
       con lo que cobró el banco (decisión del dueño, beta 4.26.200: «si se enlaza en Gastos debería
       estar enlazado en Recibos»). Antes una hipoteca de 640 enlazada a mano y cobrada a 641,27
       seguía restando aunque el saldo del banco ya la llevara. */
    if(!x||x.debtId!==d.id||x.category!=="deudas"||x.possibleDup||!isFinite(Number(x.amount))||!(Number(x.amount)>0)) return false;
    if(x.status&&String(x.status).toUpperCase()!=="BOOK") return false;
    var ds=diaMadrid(x.date),ms=dateMs(ds),bank=expenseBankOf(x);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(ds)||!isFinite(ms)||ms>end||!bank||expenseIsTombstoned(x,deleted)) return false;
    var parts=ds.split("-").map(Number);
    if(parts[1]<1||parts[1]>12||parts[2]<1||parts[2]>new Date(parts[0],parts[1],0).getDate()) return false;
    var identity=fixedPaymentIdentity(bank,x);
    // Vincular un apunte manual o una notificación no prueba que el saldo ya incluya el
    // pago: sin origen bancario hace falta un BOOK único (NO-GO de revisión, 3/10/2026).
    // Salvo la NOTIFICACIÓN del banco que él/ella confirmó como cuota (`debtManual`): la financiación
    // cobrada a 158,60 con cuota de 158,53 llegaba así y ni confirmándola dejaba de salir pendiente
    // (feedback 2026-11-28). El cobro lo avisó el banco y la persona dijo que es la cuota. Un apunte
    // tecleado a mano sigue sin probar nada: ahí no hay banco detrás.
    // Una notificación ya casada a la cuota cuyo cargo del banco llegó después y quedó escondido
    // como su gemelo SÍ tiene banco detrás: la prueba es ese cargo, no el texto del aviso. Sin
    // esto el gemelo dejaba la cuota «pendiente» o, sin emparejar, contada dos veces (feedback 2026-11-30).
    var gem=x.source!=="ob"&&!(x.debtManual&&x.source==="macrodroid")?gemeloBancoDeCuota(s,x):null;
    var prueba=gem?fixedPaymentIdentity(expenseBankOf(gem),gem):identity;
    if(x.source!=="ob"&&!(x.debtManual&&x.source==="macrodroid")&&(s.bankTx||[]).filter(function(tx){ return fixedPaymentIdentity(tx.ent,tx)===prueba; }).length!==1) return false;
    return fixedPaymentFeedClear(s,prueba)&&(s.expenses||[]).filter(function(other){
      return fixedPaymentIdentity(expenseBankOf(other),other)===identity;
    }).length===1;
  };
  var filas=debtFilas(s,d.id);
  var probada=day==null&&unique&&!cuotaSinDiaComoAntes(s,d.account||"sabadell")?cuotaSinDiaProbada(s,d,y,m,function(x){ return base(x,true); }):null;
  var rows=filas.filter(function(x){
    if(!base(x,x===probada)) return false;
    /* La ÚLTIMA cuota no la paga el calendario (`debtUltimaViva`): sin esto, el gimnasio de 174,48 cobrado a
       175,17 y enlazado por el motor salía vencido con la deuda ya a 0 (relevo de cobros parciales, 30/11/2026).
       Ahí basta un importe parecido (`recAmtClose`), el mismo margen con el que el motor la enlazó. */
    if(!x.debtManual&&Math.round(target*100)!==Math.round(Number(x.amount)*100)&&!(ultima&&recAmtClose(target,Number(x.amount)))) return false;
    if(day==null) return diaMadrid(x.date).slice(0,7)===y+"-"+String(m).padStart(2,"0");
    var charge=cuotaCargoCercano(d,dateMs(diaMadrid(x.date)));
    return charge.key===y+"-"+m&&charge.dias<=CUOTA_ALIAS_DIAS;
  });
  // Manda la que cobra la cuota exacta, como siempre: otra marcada a mano con otro importe en el mismo
  // mes no puede deshacer un pago que ya estaba acreditado. Sin exacta, vale la única a mano.
  var exactas=rows.filter(function(r){ return Math.round(target*100)===Math.round(Number(r.amount)*100); });
  var x=exactas.length===1?exactas[0]:!exactas.length&&rows.length===1?rows[0]:null;
  // La fila de Plan rotula el mes de vencimiento: un cargo del mes anterior no puede
  // aparecer allí con una fecha futura ficticia (por ejemplo, «31 de octubre»).
  var ym=y+"-"+String(m).padStart(2,"0");
  var sameMonth=x&&diaMadrid(x.date).slice(0,7)===ym;
  /* LA CUOTA A TROZOS (`cuotaTrozoCasa`): 195 € y luego 465 € de una de 660. Se suman los del mes de la
     cuota (`cuotaMesParcial`) y la pagan cuando llegan a ella. Mientras no, la cuota sigue pendiente aunque
     haya pasado su día: con un trozo cobrado ya se sabe que el banco no la ha cobrado entera, y darla por
     pagada por la fecha dejaba 465 € sin cobrar fuera de Plan. No toca el saldo de la deuda: ese baja por
     calendario (`debtBalance`), así que los trozos no lo descuentan dos veces. */
  /* Y LO QUE ÉL ENLAZA A MANO SE SUMA A LOS TROZOS (feedback 1/12/2026): con 195 € ya atados, el cargo de
     465,90 enlazado a mano pagaba la cuota él solo y escondía el trozo, y dos filas a mano sin ninguna
     al céntimo no pagaban nada. Una fila a mano SOLA sigue pagando la cuota con lo que cobró el banco
     (decisión de la 4.26.200); con más piezas en el mes se suman todas y paga si llegan, contando lo de
     más como lo que es (`paidAmount`). Pero VARIAS piezas a mano solo pagan si su suma CASA con la cuota
     dentro del redondeo del banco (`centimosRedondeo`): 59 + 15 marcadas a mano daban por pagada una
     cuota de 60 (CI de la 4.26.273). Si se pasan, se quedan fuera y la cuota sigue como sin ellas; si
     se quedan cortas, cuentan como lo pagado hasta ahora. Una sola a mano junto a los trozos del banco
     sigue la regla de arriba: la eligió él para esa cuota. */
  var manuales=exactas.length?[]:rows.filter(function(r){ return r.debtManual; });
  var trozos=x&&!x.debtManual?[]:filas.filter(function(r){
    if(r.debtManual||!base(r)||!cuotaEsTrozo(target,Number(r.amount))) return false;
    var p=cuotaMesParcial(d,dateMs(diaMadrid(r.date)));
    return !!p&&p.key===y+"-"+m;
  });
  var conMano=trozos.concat(manuales),aMano=manuales.length>1&&conMano.reduce(function(a,r){ return a+Math.round(r.amount*100); },0)<=Math.round(target*100)+CENTIMOS_REDONDEO;
  if(aMano||trozos.length&&manuales.length===1) trozos=conMano;
  trozos.sort(function(a,b){ return dateMs(diaMadrid(a.date))-dateMs(diaMadrid(b.date)); });
  if(trozos.length){
    var cts=trozos.reduce(function(a,r){ return a+Math.round(Number(r.amount)*100); },0),tc=Math.round(target*100);
    var ult=trozos[trozos.length-1],ultMes=diaMadrid(ult.date).slice(0,7)===ym;
    if(aMano?centimosRedondeo(target,cts/100):cts>=tc||recAmtClose(target,cts/100)) return {paid:true,day:ultMes?recDay(ult.date):esperado,paidBank:expenseBankOf(ult),paidAmount:cts/100,expense:ult};
    return {paid:false,day:esperado,paidBank:null,paidAmount:null,expense:null,parcial:{pagado:cts/100,falta:(tc-cts)/100,cuota:target,filas:trozos}};
  }
  // La ÚLTIMA cuota solo la paga un cargo real (`debtUltimaViva`, 07): su día pasado sin cobro es una
  // cuota vencida, no una deuda terminada (feedback 29/11/2026, el gimnasio).
  return {paid:!!x||esperado!=null&&esperado<=today&&!ultima,day:sameMonth?recDay(x.date):esperado,
    paidBank:x?expenseBankOf(x):null,paidAmount:x?Number(x.amount):null,expense:x};
}
/* Lectura de presentación: el calendario financiero sigue descontando vencimientos,
   pero una fecha pasada no demuestra un pago (INC-1810-03/04). Nunca escribe vínculos.
   Plan puede acreditar un BOOK sin histórico local; la ficha necesita además UNA fila
   inequívoca. Las referencias y cuentas conocidas no se sustituyen por igual contenido. */
/* Por qué una fila NO puede ser la prueba visible de un pago (null = puede). Es la misma
   condición que usaba `paymentEvidenceUI`; sale fuera para que el diagnóstico de beta diga el
   motivo exacto en vez de un sí o un no. */
function paymentEvidenceRowIssue(s,x,index,deleted){
  if(!x||!x.id) return "sin id";
  if((index.id.get(x.id)||[]).length!==1) return "id repetido en Gastos";
  if(x.possibleDup) return "posible repetido";
  if(x.obPending) return "pendiente en el banco";
  if(x.status&&String(x.status).toUpperCase()!=="BOOK") return "status "+x.status;
  if(expenseIsTombstoned(x,deleted)) return "borrado";
  var identity=fixedPaymentIdentity(expenseBankOf(x),x),rows=fixedPaymentExpenses(s,String(x.date).slice(0,7)).identity.get(identity)||[];
  if(rows.length!==1) return rows.length+" filas con la misma identidad";
  if(!fixedPaymentFeedClear(s,identity)) return "extracto no limpio";
  var bad=(s.bankTx||[]).filter(function(tx){return fixedPaymentIdentity(tx.ent,tx)===identity;}).map(function(tx){
    return x.extId&&tx.id&&String(x.extId)!==String(tx.id)?"ref distinta en el extracto":x.obAcc&&tx.acc&&String(x.obAcc)!==String(tx.acc)?"cuenta distinta en el extracto":null;
  }).filter(Boolean);
  return bad.length?bad[0]:null;
}
function paymentEvidenceUI(s,y,m,today){
  var confirmed=Object.create(null),byExpense=new Map(),index=fixedPaymentExpenses(s,y+"-"+String(m).padStart(2,"0"));
  var deleted=expenseDeletedSet(s);
  var current=function(x){ return !paymentEvidenceRowIssue(s,x,index,deleted); };
  var add=function(x,kind,f){
    if(!current(x)) return;
    if(kind==="fixed"&&(x.debtId||metaDeGasto(x)||x.reciboId&&x.reciboId!==f.id||reciboVetado(s,f.id,reciboNoIdentidad(x),x.id))) return;
    // Dos propietarios nunca eligen por orden de arrays.
    byExpense.set(x.id,byExpense.has(x.id)?null:{kind:kind,id:f.id,name:f.name});
  };
  (s.fixed||[]).forEach(function(f){
    var st=fixedPaymentState(s,f,y,m,today),p=st.proof,tx=st.bankTx;
    // Marcado a mano también está confirmado: lo dijo él, no el calendario.
    confirmed["fixed_"+f.id]=!!(p||tx||st.expense)||fixedMarcadoAMano(f,y,m)!=null;
    if(st.expense){ add(st.expense,"fixed",f);return; }
    var identity=p?p.identity:tx?fixedPaymentIdentity(tx.ent,tx):null;
    if(!identity) return;
    var rows=index.identity.get(identity)||[];
    /* La prueba BOOK guarda el nombre del extracto y el cargo renombrado se identifica por el
       texto del banco (`obName`): con la MISMA referencia, banco y céntimos es el mismo cargo y Plan
       ya lo da por pagado; la ficha decía «No» (INC-1810-04, diagnóstico real de beta 4.26.154.1).
       Otra referencia sigue sin valer.
       El BOOK puede ir hasta 7 días por delante del cargo de tarjeta (diagnóstico real de beta
       4.26.157.1); el margen y la cuenta viven en `fixedPaymentBookSameRef`, que usa también el
       bloqueo de FIN-23 para que la ficha y el enlace digan lo mismo. Con puente o fin de semana
       el banco tarda eso en contabilizar una tarjeta. */
    if(!rows.length&&p&&p.kind==="book"&&p.key){
      // La fila es la ÚNICA con esa ref en el mes, dentro o fuera del margen (FIN-24): contar
      // solo las de dentro dejaba nombrar una de dos filas con la misma ref. Una devolución
      // puede reutilizar la ref de su compra y no es otro cargo.
      var mismaRef=[];index.identity.forEach(function(list){ list.forEach(function(x){
        if(x.extId&&p.key===p.bank+"|"+x.extId&&expenseBankOf(x)===p.bank&&Number(x.amount)>0) mismaRef.push(x);
      }); });
      rows=mismaRef.length===1&&fixedPaymentBookSameRef(s,p,mismaRef[0])?mismaRef:[];
    }
    if(rows.length!==1) return;
    var x=rows[0];
    if(!fixedExpenseEligible(s,x,f,y,m,today)) return;
    if(p&&p.kind==="expense"&&p.expenseId&&p.expenseId!==x.id) return;
    // La prueba BOOK conserva la referencia original incluso sin feed o tras renombrar.
    if(p&&p.kind==="book"&&x.extId&&p.key!==p.bank+"|"+x.extId) return;
    if(p&&p.kind==="book"&&x.obAcc){
      var account=(s.accounts||[]).find(function(a){return a.ent===p.bank&&accFixed(a);});
      var known=account?[account.bankIban,account.bankUid].filter(Boolean).map(String):[];
      if(known.length&&known.indexOf(String(x.obAcc))<0) return;
    }
    if(tx&&x.extId&&tx.id&&String(x.extId)!==String(tx.id)) return;
    add(x,"fixed",f);
  });
  (s.debts||[]).filter(function(d){ return debtActive(d)||debtUltimaCuotaEn(d,y,m); }).forEach(function(d){
    var x=debtPaymentState(s,d,y,m,today).expense,ok=!!x&&current(x);
    confirmed["debt_"+d.id]=ok;confirmed["balloon_"+d.id]=ok;
    if(ok) add(x,"debt",d);
  });
  (s.oneoffs||[]).forEach(function(f){
    // El puntual no tiene prueba guardada: solo leer su marca explícita y firme,
    // con un cargo bancario único. El vencimiento por sí solo sigue sin acreditarlo.
    var unique=f.id&&(s.oneoffs||[]).concat(s.fixed||[]).filter(function(o){return o.id===f.id;}).length===1;
    var rows=unique&&oneoffOccurs(f,y,m)?(s.expenses||[]).filter(function(x){
      return x&&x.reciboId===f.id&&!x.debtId&&current(x)&&(fixedPaymentDate(x.date,y,m,today)||fixedPaymentNoche(x.date)&&fixedPaymentDate(String(x.date).slice(0,10),y,m,today))&&
        Number(x.amount)>0&&!CAT_NEUTRAS[x.category]&&cargoDeReciboFirme(x,s)&&
        ((x.source==="ob"||x.source==="ob-hist")&&String(x.status||"").toUpperCase()==="BOOK"||
          (s.bankTx||[]).some(function(tx){return fixedPaymentIdentity(tx.ent,tx)===fixedPaymentIdentity(expenseBankOf(x),x);}));
    }):[];
    confirmed["oneoff_"+f.id]=rows.length===1;
    if(rows.length===1) add(rows[0],"fixed",f);
  });
  return {confirmed:confirmed,byExpense:byExpense};
}
/* «Sí, es este recibo» (INC-1810-04): un cargo con la marca de un recibo fijo que Plan no adopta
   (importe distinto, nombre con prefijo del banco…) solo ofrecía quitar la marca. Devuelve ese
   recibo si confirmarlo enlazaría de verdad por el camino de siempre; si no, null. Solo lectura:
   el enlace se escribe únicamente cuando lo pulsan. */
function reciboConfirmableUI(s,x,relation){
  var f=cargoDeRecibo(x,s);
  if(!f||!(s.fixed||[]).some(function(r){ return r===f; })) return null;
  var rel=relation!==undefined?relation:expensePaymentRelationUI(s,x);
  if(rel&&rel.kind==="fixed"&&rel.id===f.id) return null;
  var q=fixedMesCargo(s,f,x),y=q.y,m=q.m;
  if(!(y>0&&m>=1&&m<=12)||y*12+m>fixedHoy().t) return null;
  return linkFixedPayment(s,x.id,f.id,y,m,q.today)!==s?f:null;
}
/* Diagnóstico de «Paga un recibo» SOLO para beta y la APK de pruebas (INC-1810-04): su móvil
   es una APK release sin depuración y su estado local (el extracto no sube a la nube) no se puede
   leer de otra forma. Texto para pegar en el chat: sin importes de otros gastos y sin cuentas
   enteras. Solo lectura. */
function reciboDiagText(s,x){
  var cola=function(v){ return v==null||v===""?"-":"…"+String(v).slice(-4); };
  var ds=diaMadrid(x.date),y=Number(ds.slice(0,4)),m=Number(ds.slice(5,7)),today=fixedHoyDe(y,m);
  var ym=y+"-"+String(m).padStart(2,"0"),bank=expenseBankOf(x),identity=fixedPaymentIdentity(bank,x);
  var index=fixedPaymentExpenses(s,ym),deleted=expenseDeletedSet(s),rel=expensePaymentRelationUI(s,x);
  var out=["Fuvy "+CONFIG.APP_VERSION+" · diag recibo · hoy "+bankAutoDia(Date.now()),
    "CARGO "+ds+" "+bank+" "+Number(x.amount).toFixed(2)+" cat:"+(x.category||"-")+" source:"+(x.source||"-")+" cloud:"+String(expenseSourceForCloud(x)).replace(/#acc[^#~]*/g,function(a){ return "#acc"+cola(a.slice(4)); }),
    " extId:"+(x.extId||"-")+" obAcc:"+cola(x.obAcc)+" obPending:"+!!x.obPending+" status:"+(x.status||"-")+" obName:"+(x.obName!=null?JSON.stringify(x.obName):"-")+" merchant:"+JSON.stringify(x.merchant||"")+" reciboId:"+(x.reciboId||"-")+" debtId:"+(x.debtId?"sí":"-")+" possibleDup:"+!!x.possibleDup,
    " relación:"+(rel?rel.kind+":"+rel.id:"null")+" current:"+(paymentEvidenceRowIssue(s,x,index,deleted)||"ok")+" filasIdentidad:"+(index.identity.get(identity)||[]).length];
  var txs=(s.bankTx||[]).filter(function(tx){ return fixedPaymentIdentity(tx.ent,tx)===identity; });
  var mismaRef=x.extId?(s.bankTx||[]).filter(function(tx){ return String(tx.id)===String(x.extId); }):[];
  out.push(" identidad:"+identity+" · EXTRACTO misma ref: "+(mismaRef.length?mismaRef.map(function(tx){ return (tx.ent||"-")+" "+String(tx.date||"").slice(0,10)+" "+JSON.stringify(tx.merchant||"")+" acc:"+cola(tx.acc)+" status:"+(tx.status||"-"); }).join(" | "):"ninguno"));
  out.push("EXTRACTO misma identidad: "+(txs.length?txs.map(function(tx){ return "id:"+(tx.id||"-")+" acc:"+cola(tx.acc)+" status:"+(tx.status||"-")+(tx.possibleDup?" dup":""); }).join(" | "):"ninguno")+" · extracto total "+(s.bankTx||[]).length);
  (s.fixed||[]).forEach(function(f){
    if(!occursIn(f,m,y)) return;
    var st=fixedPaymentState(s,f,y,m,today),target=fixedBancoIn(f,m,y);
    // La key y la identidad de la prueba solo si es de ESTE cargo o de su ref: de otros recibos
    // saldrían referencias y comercios de otros gastos, y para el chat basta con el motivo.
    var suya=!!st.proof&&(st.proof.identity===identity||!!x.extId&&st.proof.key===st.proof.bank+"|"+x.extId);
    var ev=st.proof?"prueba:"+st.proof.kind+(st.proof.identity===identity?"(este)":suya?"(esta ref)":"(otro cargo)")+(suya?" key:"+(st.proof.key||"-")+" id:"+(st.proof.identity||"-"):""):st.bankTx?"extracto:"+(fixedPaymentIdentity(st.bankTx.ent,st.bankTx)===identity?"este":"otro"):st.expense?"fila:"+(st.expense.id===x.id?"este":"otra"):"";
    var motivo=reciboVetado(s,f.id,reciboNoIdentidad(x),x.id)?"vetado para este cargo":
      !fixedPaymentUnique(s,f)?"id de recibo repetido":x.possibleDup?"cargo posible repetido":x.debtId?"cargo es cuota":
      x.status&&String(x.status).toUpperCase()!=="BOOK"?"cargo no BOOK":!bank?"cargo sin banco":CAT_NEUTRAS[x.category]?"categoría neutra":x.category==="ingreso"?"es ingreso":
      !(Number(x.amount)>0)||!(target>0)?"importe":!fixedPaymentDate(x.date,y,m,today)?"fecha fuera del mes":expenseIsTombstoned(x,deleted)?"cargo borrado":
      !fixedPaymentFeedClear(s,identity)?"extracto no limpio":(index.identity.get(identity)||[]).length!==1?"filas repetidas":ev?"ya acreditado ("+ev+")":"entra";
    out.push("RECIBO "+f.id+" "+JSON.stringify(f.name||"")+" "+Number(target).toFixed(2)+" "+accOf(f)+" día:"+(dayIn(f,m,y)==null?"-":dayIn(f,m,y))+" paidYm:"+(f.paidYm==null?"-":f.paidYm===y*12+m?"este mes":f.paidYm)+" paidDay:"+(f.paidDay==null?"-":f.paidDay)+
      " pagado:"+st.paid+(ev?" "+ev:st.paid?" solo calendario":"")+(st.overdue?" vencido":"")+" pruebaGuardada:"+!!(f.paymentProofs&&f.paymentProofs[y*12+m])+" → "+motivo);
  });
  // Por si algún campo trajera una cuenta entera: nunca sale más que su cola.
  return out.join("\n").replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/g,function(a){ return "…"+a.slice(-4); });
}
function expensePaymentRelationUI(s,e){
  if(!e) return null;
  var rows=(s.expenses||[]).filter(function(x){return x&&x.id===e.id;});
  if(rows.length!==1||fixedPaymentIdentity(expenseBankOf(rows[0]),rows[0])!==fixedPaymentIdentity(expenseBankOf(e),e)||expenseSourceForCloud(rows[0])!==expenseSourceForCloud(e)) return null;
  var date=diaMadrid(e.date),y=Number(date.slice(0,4)),m=Number(date.slice(5,7));
  // Una cuota del último día puede acreditar el vencimiento del mes siguiente.
  if(e.debtId){
    var debts=(s.debts||[]).filter(function(d){return d.id===e.debtId;});
    if(debts.length===1){var charge=cuotaCargoCercano(debts[0],dateMs(e.date));if(charge&&charge.key){var parts=charge.key.split("-");y=Number(parts[0]);m=Number(parts[1]);}}
  }
  if(!(y>0&&m>=1&&m<=12)||y*12+m>fixedHoy().t) return null;
  var today=fixedHoyDe(y,m);
  var rel=paymentEvidenceUI(s,y,m,today).byExpense.get(e.id)||null,ant=!rel&&!e.debtId&&fixedPaymentNoche(e.date)?flowMesAntes(y,m):null;
  // El de la madrugada del día 1 puede pagar un recibo del mes que acaba.
  return ant?paymentEvidenceUI(s,ant[0],ant[1],new Date(ant[0],ant[1],0).getDate()).byExpense.get(e.id)||null:rel;
}
function withdrawalConfirmedUI(e){
  return !!e&&e.category==="traspaso"&&Number.isFinite(e.withdrawalConfirmedAt)&&e.withdrawalConfirmedAt>0;
}
/* El estado de pago de un recibo en un mes, tal y como lo enseñan Recibos e Inicio. Un cargo del
   banco manda sobre la marca a mano; sin él, la marca lo da por pagado ese día. Inicio leía solo
   `fixedPaymentState` y dejaba en «Cargos vencidos» lo que Recibos daba por pagado a mano
   (auditoría 226, P1-2): una sola función para las dos pantallas. */
function fixedEstadoMes(s,e,y,m,today){
  var status=fixedPaymentState(s,e,y,m,today);
  var aMano=fixedPaymentEvidence(status)?null:fixedMarcadoAMano(e,y,m);
  return aMano!=null?Object.assign({},status,{paid:true,day:aMano,overdue:false,paidBank:null,paidAmount:null,aMano:true}):status;
}
/* El mes del día que se pinta: el del movimiento que lo puso, no el de la pantalla. El agua cobrada el
   30/11 paga el recibo de diciembre y salía «30 dic» (22/12/2026). `de` es el cargo (`date`), el estado
   (`mes`) o la fila (`dayMes`); un día previsto o marcado a mano no trae ninguno y vale `m`. */
function mesDelDia(de,m){ return de&&(Number(diaMadrid(de.date).slice(5,7))||de.mes||de.dayMes)||m; }
/* El cargo del banco no es lo previsto: «Ya pagados» y el reparto del Plan cuentan lo que salió (vive aquí, en
   la lógica pura, para que el reparto lea la MISMA regla que la lista; bug 1 del 21/12/2026: 540,20 frente a 480,75). */
function planChargeChanged(x){ return !!(x.paid&&x.paidAmount>0&&Math.abs(x.paidAmount-x.plannedBankAmount)>=0.005); }
function planChargesMonth(s,m,y,today){
  s=s||{};
  var r=[], debenMes=null;
  // Lo que llegó o se cobró el mes anterior se pinta con SU mes («30 oct») y se ordena antes que el día 1.
  var conMes=function(x,mes){ if(mes!==m){ x.dayMes=mes; x.ord=x.day-new Date(y,mes,0).getDate(); } return x; };
  (s.fixed||[]).forEach(function(e){
    var a=occAmountIn(e,m,y);
    if(!(a>0)||!occursIn(e,m,y)) return;
    var status=fixedEstadoMes(s,e,y,m,today), aMano=status.aMano?status.day:null;
    if(!status.paid&&fixedSinCobroIn(e,y,m)) return;
    var rep=repartoDelMes(s,e,y,m,today), deben=rep?rep.filter(function(x){ return !repartoDescuentaDe(s,x,e); }):[];
    // Quien ya pagó, a mano o con un ingreso suyo: lo mismo que dice la hoja «Te deben».
    if(deben.length&&!debenMes) debenMes=teDebenMes(s,y,m,today);
    r.push(conMes({id:"fixed_"+e.id,name:e.name,amount:a,day:status.day,bank:accOf(e),paid:status.paid,aMano:aMano!=null,paidBank:status.paidBank,paidAmount:status.paidAmount,plannedBankAmount:e.bankAmount>0?Number(e.bankAmount):a,overdue:status.overdue,
      // Lo que cobra el banco (entero en un compartido): con eso se mira si llega (SPEC §6).
      bankAmt:fixedCargoBanco(e,m,y),
      teDeben:deben.length?{n:deben.length,pagados:deben.filter(function(x){ return debenMes.some(function(p){ return p.id===x.id&&p.pagado; }); }).length}:null},mesDelDia(status,m)));
  });
  (s.debts||[]).forEach(function(d){
    // La del mes de su última cuota sigue aquí aunque el saldo ya sea 0 (`debtCuentaEnMes`, 07).
    if(!debtCuentaEnMes(d,y,m)) return;
    var b=d.account||"sabadell";
    // Sin day: pendiente con día desconocido. NO usar debtChargeDay (su día 1 de respaldo
    // marcaba la cuota como ya pagada desde el día 1 — NO-GO 17/9).
    var status=debtPaymentState(s,d,y,m,today),dy=status.day,p=status.paid;
    var vencida=!p&&dy!=null&&dy<today;
    var a=debtCuotaIn(d,y,m), desc=a>0?deudaDescuentoMes(s,d,y,m,today):null;
    // Lo cobrado de verdad frente a la cuota (y su pago final, si lo hay): la fila lo dice como un recibo.
    var plan=a+debtBalloonIn(d,y,m);
    // Con «Lo descuento», la fila cuenta la cuota entera (tu parte); del banco sale solo `monthly`.
    // Con trozos cobrados (`debtPaymentState`), lo pendiente es lo que falta: el banco ya sacó el resto.
    var par=a>0&&status.parcial?status.parcial:null, falta=cuotaFaltaDe(a,par);
    var am=desc.amt>0?Math.round((a+desc.amt)*100)/100:a;
    if(a>0) r.push({id:"debt_"+d.id,name:d.name,amount:cuotaFaltaDe(am,par),bankAmt:falta,descuento:desc.amt>0?desc:null,day:dy,bank:b,paid:p,overdue:vencida,paidBank:status.paidBank,paidAmount:status.paidAmount,plannedBankAmount:plan,kind:"debt",
      parcial:par?{pagado:par.pagado,falta:par.falta,cuota:par.cuota}:null});
    var bl=debtBalloonIn(d,y,m);
    if(bl>0) r.push({id:"balloon_"+d.id,name:d.name+" "+t("db_balloon_tag"),amount:bl,day:dy,bank:b,paid:p,overdue:vencida,paidBank:status.paidBank,kind:"balloon"});
  });
  (s.oneoffs||[]).forEach(function(o){
    if(!oneoffOccurs(o,y,m)) return;
    var a=Number(o.amount)||0;
    if(!(a>0)) return;
    var d=o.day!=null?Number(o.day):null;
    var p=d!=null&&d<=today;
    r.push({id:"oneoff_"+o.id,name:o.name||o.merchant||"",amount:a,day:d,bank:o.account||"sabadell",paid:p,kind:"oneoff"});
  });
  /* Entradas y traspasos con el ciclo de un recibo (`flowEstadoMes`): «paid» = ha llegado con un
     movimiento o lo marcó él, no que haya pasado su día. Solo lo pintan Plan e Inicio; ningún total
     de dinero lee esta lista (los del saldo van por `flowLlegoIn`). */
  (s.flows||[]).forEach(function(f){
    if(!flowOccursIn(f,m,y)) return;
    var a=flowImporteEn(s,f,y,m);
    if(!(a>0)||f.kind!=="income"&&f.kind!=="transfer") return;
    var st=flowEstadoMes(s,f,y,m,today);
    var x={id:"flow_"+f.id,name:f.name||t(f.kind==="income"?"fj_income":"fj_transfer"),day:st.day,paid:st.llego,overdue:!!st.overdue,
      aMano:!!st.aMano,sinMov:!!st.sinMov,paidBank:st.bank||null,paidAmount:st.amount>0?st.amount:null,expenseId:st.expense?st.expense.id:null,kind:f.kind};
    conMes(x,mesDelDia(st,m));
    if(f.kind==="income") r.push(Object.assign(x,{amount:-a,bank:f.to||"sabadell"}));
    else r.push(Object.assign(x,{amount:a,bank:f.from||"sabadell",to:f.to||null}));
  });
  var ordDe=function(x){ return x.ord!=null?x.ord:x.day==null?99:x.day; };
  r.sort(function(a,b){ return (ordDe(a)-ordDe(b))||(Math.abs(b.amount)-Math.abs(a.amount)); });
  var b=function(x){ return x.amount>0&&x.kind!=="transfer"; };
  var pb=r.filter(function(x){ return b(x)&&!x.paid; });
  var qb=r.filter(function(x){ return b(x)&&x.paid; });
  var by={};
  // Por banco, lo que sale del banco: igual que el recorrido de «¿Te llega?» (`pendingWalkEvents`).
  pb.forEach(function(x){ var b=x.bank||"sabadell"; by[b]=(by[b]||0)+(x.bankAmt!=null?x.bankAmt:Math.abs(x.amount)); });
  /* De eso, lo que es de otros (cargo del banco − tu parte, por banco). La cabecera de Recibos suma tu
     parte y la hoja «¿Te llega?» restaba el cargo entero en la misma fila: no cuadraban por la parte de
     otros de los compartidos (feedback 1/12/2026). Por banco y no por recibo: la parte que «Lo
     descuento» de una cuota ya la cuenta esa cuota como tuya. Si en un banco tu parte pasa de lo que
     cobra (lo descontado de un recibo de otro banco), no hay parte de otros que enseñar ahí. */
  var mia={}, ot={};
  pb.forEach(function(x){ var b=x.bank||"sabadell"; mia[b]=(mia[b]||0)+Math.abs(x.amount); });
  Object.keys(by).forEach(function(b){ var d=Math.round((by[b]-(mia[b]||0))*100)/100; if(d>0) ot[b]=d; });
  var pt=pb.reduce(function(s,x){ return s+Math.abs(x.amount); },0);
  var qt=qb.reduce(function(s,x){ return s+Math.abs(x.amount); },0);
  var tp=r.filter(function(x){ return x.kind==="transfer"&&!x.paid; });
  var ip=r.filter(function(x){ return x.kind==="income"&&!x.paid; });
  // «Ya ha entrado»: lo que ya llegó (o se movió) este mes, el equivalente a «Ya pagados».
  var fd=r.filter(function(x){ return (x.kind==="income"||x.kind==="transfer")&&x.paid; });
  return {
    pendingBills:pb, paidBills:qb,
    pendingBillsTotal:pt, paidBillsTotal:qt,
    pendingByBank:by, otrosByBank:ot,
    transfersPending:tp, incomePending:ip, flowsDone:fd
  };
}
/* PERSONAS Y RECIBOS COMPARTIDOS (Plan › Recibos v6, tanda 5; SPEC §5-§6).
   Se construye ENCIMA de lo que ya había: `amount` = tu parte y `bankAmount` = lo que cobra el
   banco. `reparto` solo dice de quién es el resto: [{id, n, via, debtId?, amt, auto?}], con `amt` ya
   resuelto en euros (lo que no tecleó nadie se reparte a partes iguales al guardar). Un cliente
   viejo no lo conoce: sigue viendo tu parte y lo que cobra el banco, que son reales.
   Solo vale si cuadra AL CÉNTIMO (tu parte + partes = lo que cobra el banco). Si no cuadra —un
   cliente viejo cambió tu parte, o quitó el compartido, o dos móviles se mezclaron a medias—, el
   reparto no se usa para nada: ni «Te deben» ni descuentos de deuda. Inventar quién debe qué a
   partir de cifras que ya no casan sería peor que no decirlo.
   Solo en recibos «de cada vez» (no anuales repartidos ni en varios pagos): ahí `amount` y
   `bankAmount` no miden lo mismo (total del año contra cobro) y la cuenta no tendría sentido. */
const REPARTO_VIAS=["bizum","transfer","debt"];
/* Lo que sale del banco por un recibo ese mes: el importe entero en un compartido. UNA regla para
   el recorrido de «¿Te llega?», lo pendiente por banco de Plan y el previsto a fin de mes de
   `totals` (ficha de cuenta y asistente): antes este último restaba tu parte (rev. t5, R2). */
function fixedCargoBanco(e,m,y){ return e.bankAmount>0?Number(e.bankAmount):occAmountIn(e,m,y); }
function repartoAdmite(e){ return !!e&&!hasSchedule(e)&&e.freq!=="año"&&e.freq!=="anual"; }
// Una lista de partes que cuadra al céntimo con tu parte (`mia`) y lo que cobra el banco.
function repartoLista(r,mia,banco){
  if(!Array.isArray(r)||!r.length) return null;
  let partes=0;
  const ids={};
  for(let i=0;i<r.length;i++){
    const x=r[i];
    if(!x||typeof x.id!=="string"||!x.id||ids[x.id]||!String(x.n||"").trim()||REPARTO_VIAS.indexOf(x.via)<0||!(Number(x.amt)>0)) return null;
    ids[x.id]=1; partes+=Math.round(Number(x.amt)*100);
  }
  const yo=Math.round(Number(mia)*100);
  return yo>0&&yo+partes===Math.round(Number(banco)*100)?r:null;
}
function repartoVigente(e){
  if(!e||!repartoAdmite(e)||!(Number(e.bankAmount)>0)) return null;
  return repartoLista(e.reparto,e.amount,e.bankAmount);
}
/* Las partes de ESE mes: el recibo se cobra y no está en pausa sin pagar. Un mes ya pagado que
   «Desde ahora» dejó congelado (`soloMes[ym].amt`) usa el reparto que tenía entonces
   (`soloMes[ym].reparto`), si lo había y sigue cuadrando: cambiar con quién pagas a mitad de mes
   no puede borrar el «Te deben» ni el descuento de un mes que ya se pagó (rev. t5, B1). Sin
   reparto congelado ese mes se pagó entero: compartir un recibo ya pagado cuenta desde el siguiente. */
function repartoDelMes(s,e,y,m,today){
  if(!e||!repartoAdmite(e)||!(Number(e.bankAmount)>0)||!occursIn(e,m,y)||!(occAmountIn(e,m,y)>0)) return null;
  const o=fixedSoloMes(e,y,m);
  const r=o&&o.amt!=null?repartoLista(o.reparto,o.amt,e.bankAmount):repartoVigente(e);
  if(!r) return null;
  if(fixedSinCobroIn(e,y,m)&&!fixedPaymentState(s,e,y,m,today).paid) return null;
  return r;
}
/* La deuda de la que se descuenta una parte. Solo en un recibo de todos los meses (la cuota es la
   misma cada mes) y con la deuda viva; si no, esa parte se la deben a uno como cualquier otra:
   quitarla de todas partes perdería dinero sin que nadie lo decidiera. */
function repartoDescuentaDe(s,x,e){
  if(!x||x.via!=="debt"||x.debtId==null||chargeMonths(e).length!==12) return null;
  return (s.debts||[]).find(function(d){ return d.id===x.debtId&&deudaDescontable(d); })||null;
}
/* Solo deudas sin interés (el préstamo familiar): en una con interés la cuota lleva intereses y
   reescribir cuota y amortización apagaría el interés en la reconstrucción del patrimonio
   (`rateOf` deja de aplicarlo con `amort`; rev. t5, R1). */
function deudaDescontable(d){ return debtActive(d)&&!debtTieneInteres(d); }
/* «Lo descuento» (SPEC §6): la parte de esa persona no te la paga; se resta de lo que le pagas a
   ella por una deuda. La cuota (`monthly`) sigue siendo lo que sale del banco; «tu parte» de la
   cuota es cuota + descuentos («pagas 197 € + 53 € de Pepephone»): ese dinero también es tuyo,
   solo que sale del banco dentro del recibo. Así «Queda por pagar» cuenta cada euro una vez. */
function deudaDescuentoMes(s,d,y,m,today){
  let c=0; const from=[];
  (s.fixed||[]).forEach(function(e){
    const r=repartoDelMes(s,e,y,m,today);
    if(!r) return;
    r.forEach(function(x){ if(x.debtId===d.id&&repartoDescuentaDe(s,x,e)){ c+=Math.round(x.amt*100); if(from.indexOf(e.name)<0) from.push(e.name); } });
  });
  return {amt:c/100, from:from};
}
// Lo mismo sin mes (pausas e importes congelados aparte): lo que se descuenta cada mes.
function deudaDescuentoBase(s,d){
  let c=0;
  (s.fixed||[]).forEach(function(e){
    const r=repartoVigente(e);
    if(r) r.forEach(function(x){ if(x.debtId===d.id&&repartoDescuentaDe(s,x,e)) c+=Math.round(x.amt*100); });
  });
  return c/100;
}
// Y de qué recibos sale ese descuento, para decirlo junto a la cuota («+ 53 € de Pepephone» en Tus recibos).
function deudaDescuentoDe(s,d){
  const from=[];
  (s.fixed||[]).forEach(function(e){
    const r=repartoVigente(e);
    if(r&&r.some(function(x){ return x.debtId===d.id&&repartoDescuentaDe(s,x,e); })&&from.indexOf(e.name)<0) from.push(e.name);
  });
  return from;
}
/* Al poner, cambiar o quitar un «Lo descuento», la cuota que sale del banco cambia con él, pero
   solo si la deuda cuadraba ANTES del cambio (lo que amortiza = cuota + lo que se descontaba).
   La cuota ya bajada a mano (el préstamo familiar que paga 197 y amortiza 250) no cuadra al
   PONER el descuento y no se toca; una vez puesto sí cuadra (197 + 53 = 250), así que al quitarlo
   o al pasar esa parte a Bizum la cuota vuelve a 250 y se quita `amort`, que es lo coherente
   (rev. t5, R4). Una deuda con interés no se toca nunca (ni se ofrece: `deudaDescontable`). */
function deudasTrasReparto(antes,despues){
  let cambia=false;
  const debts=(despues.debts||[]).map(function(d){
    const prev=(antes.debts||[]).find(function(o){ return o.id===d.id; })||d;
    const dA=Math.round(deudaDescuentoBase(antes,prev)*100), dD=Math.round(deudaDescuentoBase(despues,d)*100);
    if(dA===dD||debtTieneInteres(d)) return d;
    const cuota=Math.round((Number(d.monthly)||0)*100), amort=Math.round((d.amort!=null?Number(d.amort):Number(d.monthly)||0)*100);
    if(amort!==cuota+dA||amort-dD<=0) return d;
    const n=Object.assign({},d,{monthly:(amort-dD)/100,amort:amort/100});
    if(dD===0) delete n.amort;
    cambia=true; return n;
  });
  return cambia?Object.assign({},despues,{debts:debts}):despues;
}
/* Y si NO cuadraba, callar no vale (feedback 1/11/2026): el préstamo familiar dado de alta con plazo
   guardó `amort` = saldo/plazo (≈ 196,68 con cuota 250); al poner «Lo descuento» no se tocaba y la
   cuota se pintaba «pagas 250 € + 53 €», 303 € al mes en silencio. Aquí salen las deudas que hay que
   preguntar: `paga` es lo que saldría del banco con el cambio (cuota + lo que ya se descontaba − lo que
   se descuenta ahora) y `baja` la propuesta de lo que amortiza, que es la cuota de antes (lo que se
   pagaba en total). Sin nada que preguntar, lista vacía y todo sigue como antes. */
function descuentoDescuadre(antes,despues){
  const out=[];
  (despues.debts||[]).forEach(function(d){
    if(!deudaDescontable(d)) return;
    const prev=(antes.debts||[]).find(function(o){ return o.id===d.id; })||d;
    const dA=Math.round(deudaDescuentoBase(antes,prev)*100), dD=Math.round(deudaDescuentoBase(despues,d)*100);
    if(dA===dD) return;
    // Ya cuadra tal y como queda (lo ajustó `deudasTrasReparto` o casaba de por sí): nada que preguntar.
    const cuota=Math.round((Number(d.monthly)||0)*100), amort=Math.round(debtAmort(d)*100);
    if(amort===cuota+dD) return;
    const antesC=Math.round((Number(prev.monthly)||0)*100), paga=antesC+dA-dD;
    if(paga<=0) return;
    out.push({id:d.id,name:d.name,paga:paga/100,baja:(antesC+dA)/100,descuento:dD/100});
  });
  return out;
}
/* El descuadre que YA está guardado (el «Lo descuento» se puso antes de que se preguntara): sin
   cambio de reparto no hay antes/después y nunca saldría la pregunta (rev. lo-descuento R1). Solo se
   señala; ajustarlo lo decide él desde la tarjeta de la deuda. Sin interés, cada euro que pagas baja la
   deuda: cuota + descuento ≠ lo que baja es dinero que se pierde o se inventa cada mes. `paga` es la
   propuesta de lo que le pasas: si la cuota guardada aún es la de antes (baja menos que la cuota), la
   cuota menos el descuento; si no, la cuota tal cual. */
function descuentoDescuadreGuardado(s,d){
  if(!deudaDescontable(d)) return null;
  const D=Math.round(deudaDescuentoBase(s,d)*100);
  if(!(D>0)) return null;
  const cuota=Math.round((Number(d.monthly)||0)*100), amort=Math.round(debtAmort(d)*100);
  if(amort===cuota+D) return null;
  // Lo que él ya confirmó (otra bajada que la propuesta) no vuelve a señalarse mientras cuota, bajada y
  // descuento sigan siendo esos (rev. lo-descuento R2b: si no, el botón se quedaba para siempre).
  const ok=d.descuentoOk;
  if(ok&&ok.m===cuota&&ok.a===amort&&ok.d===D) return null;
  const paga=amort<cuota&&cuota-D>0?cuota-D:cuota;
  return {id:d.id,name:d.name,paga:paga/100,baja:(paga+D)/100,descuento:D/100};
}
/* Lo que dijo al preguntarle: sale del banco `paga` y la deuda baja `baja`. Va por `debtEditResult`,
   la misma puerta que Editar deuda, para que el saldo de hoy no se mueva (re-ancla `value`) y el plazo
   salga de la bajada nueva; si esa puerta lo rechaza, no se toca nada. */
function deudaFijarDescuento(s,id,paga,baja){
  let cambia=false;
  const debts=(s.debts||[]).map(function(d){
    if(d.id!==id||!deudaDescontable(d)||!(paga>0)||!(baja>0)) return d;
    const form=Object.assign(debtEditDraft(d),{monthly:String(Math.round(paga*100)/100),amort:String(Math.round(baja*100)/100),amortSet:true});
    if(d.months!=null){
      // El borrador de Editar deuda lleva el saldo con coma decimal (4.26.253): Number("9828,56") era NaN y el plazo no se recalculaba.
      const tmp=Object.assign({},d,{monthly:Number(form.monthly),amort:Number(form.amort)});
      const n=debtEditMonths(tmp,planEditNumber(form.balance),Number(form.amort),debtCuotasDesdeAncla(d));
      if(n!=null) form.months=String(n);
    }
    const r=debtEditResult(d,form);
    if(!r.item) return d;
    // Su respuesta queda como la referencia de «cuadrado» (ver `descuentoDescuadreGuardado`).
    const n=Object.assign({},r.item,{descuentoOk:{m:Math.round((Number(r.item.monthly)||0)*100),a:Math.round(debtAmort(r.item)*100),d:Math.round(deudaDescuentoBase(s,d)*100)}});
    if(JSON.stringify(n)===JSON.stringify(d)) return d;
    cambia=true; return n;
  });
  return cambia?Object.assign({},s,{debts:debts}):s;
}
/* Partes resueltas en céntimos: lo tecleado se queda; lo vacío se reparte a partes iguales entre
   esas personas y tú, redondeando hacia abajo para que el céntimo que sobra sea tuyo. */
function repartoResolver(lista,total){
  const T=Math.round((Number(total)||0)*100);
  let fijo=0,auto=0;
  (lista||[]).forEach(function(x){ const c=Math.round((Number(x.amt)||0)*100); if(x.auto||!(c>0)) auto++; else fijo+=c; });
  const cada=auto?Math.floor((T-fijo)/(auto+1)):0;
  const partes=(lista||[]).map(function(x){
    const c=Math.round((Number(x.amt)||0)*100), a=!!x.auto||!(c>0);
    const o={id:x.id,n:String(x.n||"").trim(),via:x.via,amt:(a?cada:c)/100};
    if(x.via==="debt"&&x.debtId!=null) o.debtId=x.debtId;
    if(a) o.auto=true;
    return o;
  });
  const mia=T-partes.reduce(function(s,x){ return s+Math.round(x.amt*100); },0);
  return {partes:partes, mia:mia/100, ok:mia>0&&partes.every(function(x){ return x.amt>0&&x.n; })};
}
/* Personas: no tienen lista propia; viven en las partes de los recibos (dentro de `fixed`, que
   ya viaja y se mezcla). Se agrupan por id y mandan el nombre y la forma de pago del primero. */
function personasDe(s){
  const out=[], by={};
  (s.fixed||[]).forEach(function(e){
    const r=repartoVigente(e);
    if(!r) return;
    r.forEach(function(x){
      let p=by[x.id];
      if(!p){ p=by[x.id]={id:x.id,n:x.n,via:x.via,debtId:x.via==="debt"?x.debtId:null,recibos:[]}; out.push(p); }
      p.recibos.push({id:e.id,name:e.name,amt:x.amt});
    });
  });
  return out;
}
/* «Te deben» de este mes (SPEC §5): por persona, lo de sus recibos compartidos. «Lo descuento» no
   sale (se cobra en la deuda). «Ya me lo ha pagado» se guarda en el recibo (`repartoCobrado`,
   {año*12+mes: [ids]}) para que viaje con él a la nube y al otro móvil. */
function teDebenMes(s,y,m,today){
  const out=teDebenPersonasMes(s,y,m,today);
  const rec=out.length?teDebenRecibido(s,y,m,out,today):{};
  return out.map(function(p){
    // `falta` es lo que entra en el total: con un pago a medias baja a lo que queda, nunca dos veces.
    const g=rec[p.id]||null, got=g?Math.min(g.c,p.c):0, auto=got>=p.c;
    const o={id:p.id,n:p.n,via:p.via,amt:p.c/100,items:p.items,pagado:p.aMano||auto,aMano:p.aMano,auto:auto,recibido:got/100,falta:(p.aMano||auto?0:p.c-got)/100,ingresos:g?g.ids:[]};
    if(g){ o.dia=g.dia; o.viaRec=g.via; }
    return o;
  });
}
// Por persona, lo que debe este mes en céntimos (`c`, `partes`), sus marcas a mano y sus vetos.
function teDebenPersonasMes(s,y,m,today){
  const ym=y*12+m, out=[], by={};
  (s.fixed||[]).forEach(function(e){
    const r=repartoDelMes(s,e,y,m,today);
    if(!r) return;
    const hecho=(e.repartoCobrado&&e.repartoCobrado[ym])||[];
    r.forEach(function(x){
      if(repartoDescuentaDe(s,x,e)) return;
      let p=by[x.id];
      if(!p){ p=by[x.id]={id:x.id,n:x.n,via:x.via,c:0,partes:[],items:[],aMano:true,veto:{}}; out.push(p); }
      const c=Math.round(x.amt*100);
      p.c+=c; p.partes.push(c);
      p.items.push({id:e.id,name:e.name,amt:x.amt});
      if(hecho.indexOf(x.id)<0) p.aMano=false;
      const pre="!"+x.id+":";
      hecho.forEach(function(h){ if(typeof h==="string"&&h.indexOf(pre)===0) p.veto[h.slice(pre.length)]=1; });
    });
  });
  return out;
}
/* LA ENTRADA QUE ES LA PARTE DE ALGUIEN (su prueba de la 230, 12/11/2026). Tenía entradas previstas
   «YouTube premium <persona>» de 5 € de antes de existir «Te deben», y esas mismas personas en «Te
   deben». La transferencia de una se la quedó la entrada y en «Te deben» seguía «pendiente»: la regla
   «un movimiento, una cosa» (P1-3) trataba como dos cosas lo que es UN hecho contado en dos sitios.
   Regla: una entrada es la GEMELA de una persona si su nombre lleva el nombre entero de esa persona
   (solo de una) y su importe es lo que esa persona debe este mes o una de sus partes. Entonces el
   mismo movimiento deja las dos hechas: lo que acredita a la entrada paga a la persona y lo que «Te
   deben» casa con la persona acredita a la entrada. No se cuenta dos veces: «Te deben» solo pinta
   (no mueve saldo ni totales) y la entrada sigue sumando al saldo por su regla de siempre
   (`flowLlegoIn`). Sin nombre o con otro importe no son gemelas y sigue valiendo P1-3. */
function flowGemelaDe(s,f,y,m,today,personas){
  if(!f||f.kind!=="income"||!(Number(f.amount)>0)||!(s.fixed||[]).length) return null;
  const txt=" "+recNorm(f.name)+" ", c=Math.round(Number(f.amount)*100);
  const quien=(personas||teDebenPersonasMes(s,y,m,today)).filter(function(p){ const w=debenNombre(p.n); return !!w&&w.every(function(k){ return txt.indexOf(" "+k+" ")>=0; }); });
  return quien.length===1&&(quien[0].c===c||quien[0].partes.indexOf(c)>=0)?quien[0]:null;
}
/* El pago que «Te deben» le casó a la persona gemela, si esta entrada puede cogerlo (el más parecido).
   Uno a uno (re-revisión del 12/11/2026, P2-1): con dos gemelas de la misma persona («Vídeo» y «Música»,
   5 € cada una) y un solo pago de 5 €, las dos salían «Ya ha entrado» con él y el total sumaba 10 € de un
   movimiento de 5. Se reparten en orden fijo (por id), y lo que él enlazó a una ya no lo coge otra. */
function flowPagoGemela(s,f,y,m,today,p){
  const r=teDebenRecibidoMes(s,y,m,today)[p.id];
  if(!r||!r.ids.length) return null;
  const gemelas=(s.flows||[]).filter(function(o){ if(!o||o.kind!=="income"||!flowOccursIn(o,m,y)) return false; const g=o===f?p:flowGemelaDe(s,o,y,m,today); return !!g&&g.id===p.id; })
    .sort(function(a,b){ return String(a.id).localeCompare(String(b.id)); });
  const usados=new Set();
  gemelas.forEach(function(o){ const x=flowFilaEnlazada(s,o,y,m,today); if(x) usados.add(String(x.id)); });
  // Y lo que otra entrada (no gemela de esta persona) coge sola: un movimiento acredita una sola cosa
  // (re-revisión de la 231: «Clases» de Sabadell y la gemela de Trade Republic enseñaban el mismo pago).
  (s.flows||[]).forEach(function(o){
    if(!o||o.kind!=="income"||gemelas.indexOf(o)>=0||!flowOccursIn(o,m,y)||flowFilaEnlazada(s,o,y,m,today)) return;
    const a=flowFilaAuto(s,o,y,m,today); if(a) usados.add(String(a.id));
  });
  for(let i=0;i<gemelas.length;i++){
    const o=gemelas[i], want=Number(o.amount);
    if(flowFilaEnlazada(s,o,y,m,today)||flowLlegadaAMano(o,y,m)!=null) continue;
    const libres=flowFilasElegibles(s,o,y,m,today).filter(function(x){ return r.ids.indexOf(String(x.id))>=0&&!usados.has(String(x.id))&&!flowFilaVetada(s,o,x); });
    libres.sort(function(a,b){ return Math.abs(Math.abs(a.amount)-want)-Math.abs(Math.abs(b.amount)-want)||String(b.date).localeCompare(String(a.date)); });
    const x=libres[0]||null;
    if(x) usados.add(String(x.id));
    if(o===f) return x;
  }
  return null;
}
// Lo mismo que «Te deben» de este mes, recordado mientras no cambie nada de lo que lee: Plan lo pide por
// cada entrada gemela en cada pintado, y recorrer el histórico entero cada vez se nota en el móvil.
const teDebenMemo=new WeakMap();
function teDebenRecibidoMes(s,y,m,today){
  const k=y+"|"+m+"|"+today, ex=s.expenses, prev=Array.isArray(ex)?teDebenMemo.get(ex):null;
  const refs=[s.fixed,s.flows,s.reciboNo,s.deleted,s.obAbsorbedPending,s.obAbsorbedConfirmed,s.settings];
  if(prev&&prev.k===k&&prev.refs.every(function(r,i){ return r===refs[i]; })) return prev.v;
  const ps=teDebenPersonasMes(s,y,m,today), v=ps.length?teDebenRecibido(s,y,m,ps,today):{};
  if(Array.isArray(ex)) teDebenMemo.set(ex,{k:k,refs:refs,v:v});
  return v;
}
/* LO QUE YA TE HAN PASADO (petición del dueño, 11/11/2026). Hasta ahora «Te deben» solo se
   marcaba a mano: una transferencia de 5 € de quien debía 5 € seguía «pendiente», y un pago de
   menos («se equivocó, estaría bien verlo reflejado») no se veía por ningún lado.
   Un INGRESO del mes casa con una persona si el texto del banco lleva su nombre entero (cada
   palabra de cómo la llamas tú, sin tildes: «Íria» casa con «TRANSFERENCIA IRIA …», venga del
   extracto o del aviso del móvil) y el importe es razonable. Lo que NO es dinero suyo, aunque lleve
   su nombre (revisión de dinero, NO-GO 11/11/2026):
   - tu propio dinero: un traspaso entre tus bancos (la salida del mismo importe en otro banco, ±3
     días) o un concepto a nombre del titular (dos palabras del perfil que no son de la persona, o
     «yo mismo / cuenta propia», la misma regla de las aportaciones en 02): una persona con tu
     nombre de pila casaba con la transferencia que te haces tú desde otro banco;
   - devoluciones, reembolsos y anulaciones (un Bizum tuyo rechazado vuelve con su nombre), y lo que ya
     está atado a un recibo, una deuda o una meta (el mismo dinero no se usa dos veces). «Abono» a
     secas NO: en Sabadell «ABONO TRANSFERENCIA» es como llega CUALQUIER transferencia, y descartarlo
     dejaba «pendiente» a quien había pagado (su prueba de la 4.26.231); un abono por devolución ya lo
     dice «devolución»;
   - una fecha que no se entiende (no se da por «este mes»).
   Nombre de pila abreviado (231): si tú la llamas «Nora» y el banco trae «Noraida …», casa solo con el
   importe EXACTO de lo que debe (o una de sus partes), si es el principio de la primera palabra de
   quien paga y si ninguna otra persona casa también (`debenNombra`).
   Importe: cada ingreso, al menos la mitad de la parte MÁS PEQUEÑA de sus recibos (quien debe
   5 + 10 puede pagarlos por separado), y la suma como mucho lo que debe más un céntimo por parte
   (8,34 por un tercio de 25); lo que pase de lo debido no cuenta. Por debajo (el café de 2 €) o por
   encima (la cena de 40 €) es otra cosa y se queda para marcarlo a mano. Un ingreso que nombra a dos
   personas no casa con ninguna. El aviso del móvil y la fila del banco del mismo ingreso (mismo
   importe, ±3 días) cuentan una vez; dos pagos de verdad iguales cuentan dos. Solo se lee: ningún
   gasto ni ingreso cambia, así que el total del mes no se mueve. */
const DEBEN_PALABRAS_NO={de:1,del:1,la:1,las:1,el:1,los:1,da:1,do:1,dos:1,van:1,von:1};
/* Lo que no es un pago aunque traiga su nombre. «Abono» a secas no está (ver arriba); sí lo que en
   Sabadell y otros bancos acompaña a un abono que NO es su pago: un Bizum rechazado o retrocedido, una
   operación cancelada, una promoción o bonificación (re-revisión de la 231). */
const DEBEN_NO_ES_PAGO=/ (devolucion|devoluciones|devuelto|devuelta|reembolso|retrocesion|retroceso|rechazo|rechazado|rechazada|cancelado|cancelada|cancelacion|anulacion|anulado|anulada|promocion|bonificacion|refund) | bizum a /;
const DEBEN_PROPIO=/ (yo mismo|mismo titular|cuenta propia) /;
function debenNombre(n){
  const w=recNorm(n).split(" ").filter(function(x){ return x.length>=2&&!DEBEN_PALABRAS_NO[x]; });
  return w.some(function(x){ return x.length>=3; })?w:null;
}
/* EL NOMBRE ABREVIADO, CON TODAS LAS VALLAS (re-revisión de la 231: «Mar» casaba con «MARKETPLACE
   EJEMPLO SL», con «Maria …», «Pol» con «POLONIA TRAVEL» y «Sol» con «SOLRED SA»). Solo vale si:
   el texto es una transferencia o un Bizum; quien paga tiene nombre y dos apellidos (la palabra que
   empieza por el suyo y al menos dos más); no es una empresa ni un comercio; su primera palabra no es
   otro nombre de pila conocido (Mar no es María); el importe es exactamente lo que debe o una de sus
   partes; y ninguna otra persona del reparto encaja igual. Lo que no pase, se enlaza a mano una vez y
   desde ahí casa por su ALIAS (`debenAliasDe`). */
const DEBEN_JURIDICO={sl:1,sa:1,slu:1,sau:1,sll:1,slne:1,scp:1,cb:1,sc:1,coop:1,sccl:1,cia:1,ltd:1,gmbh:1,inc:1,llc:1,bv:1,nv:1,srl:1,sas:1,spa:1,ag:1,plc:1};
const DEBEN_COMERCIO={travel:1,viajes:1,market:1,marketplace:1,shop:1,tienda:1,store:1,servicios:1,grupo:1,seguros:1,energia:1,gasolinera:1,banco:1,bank:1,pay:1,online:1,
  restaurante:1,bar:1,hotel:1,club:1,asociacion:1,fundacion:1,ayuntamiento:1,consorcio:1,comunidad:1,academia:1,escuela:1,farmacia:1,clinica:1};
const DEBEN_NOMBRES=new Set(("maria marta marina mariano marc marcos mario mar marisa mariona martin martina manuel manuela miguel mireia montse montserrat "+
  "ana anabel andrea andres antonio antonia angel angela alba alberto alejandro alex alicia alvaro amparo ainhoa aitor adrian adriana "+
  "pablo paula pau pol pedro pilar patricia paloma pere pep jose josep joan juan juana jordi jorge javier jaime julia julio judith "+
  "carlos carla carmen carolina cristina cristian clara laura lucia luis luisa lorena lola elena eva emma enrique eduardo ester "+
  "francisco francesc fernando felipe sergio sara silvia sofia sonia sol susana santiago raul ramon rosa ruben roberto rocio "+
  "david daniel diana dolores irene isabel ivan ignacio ines nuria nerea noelia oscar olga victor vicente veronica teresa tomas xavier").split(" "));
function debenPagador(x){ return recNorm(x&&x.obName!=null&&String(x.obName).trim()?x.obName:x&&x.merchant); }
function debenPersonaFisica(t){
  const w=String(t||"").split(" ").filter(Boolean);
  return !w.some(function(k){ return DEBEN_JURIDICO[k]||DEBEN_COMERCIO[k]; });
}
function debenPorPrincipio(p,w,x,txt){
  const c=Math.round(-Number(x.amount)*100);
  if(w.length!==1||w[0].length<3||!(c===p.c||(p.partes||[]).indexOf(c)>=0)) return false;
  if(!TRASPASO_PALABRA.test(txt)&&!/ bizum /.test(txt)) return false;
  return [x.obName,x.merchant].some(function(t){
    const q=recNorm(t).split(" ").filter(function(k){ return k&&!DEBEN_PALABRAS_NO[k]; });
    return q.length>=3&&q[0].length>w[0].length&&q[0].indexOf(w[0])===0&&!DEBEN_NOMBRES.has(q[0])&&debenPersonaFisica(q.join(" "));
  });
}
/* EL ALIAS QUE ÉL CONFIRMA: al enlazar a mano un pago a la entrada gemela de una persona, quien paga
   («noraida ejemplo prat») queda como suyo y desde entonces casa por ese nombre exacto, sin depender
   del nombre abreviado. Viaja en `reciboNo` («debenAlias|persona|nombre», se une por hora entre
   móviles); deshacer el enlace o «No es este» lo quitan. Solo nombres de persona: dos palabras o más,
   ni transferencia ni Bizum, ni empresa, ni tu propio nombre (la regla del titular de «Te deben»). Y
   solo de un ingreso que el banco llama transferencia o Bizum y de un comercio al que él no le haya
   enseñado ya una categoría: eso es un comercio, no una persona (re-revisión de la 231). */
const DEBEN_ALIAS="debenAlias";
// Por persona, sus alias; se calcula una vez por lista `reciboNo` (la leen todos los ingresos del mes).
const debenAliasIdx=new WeakMap();
function debenAliasDe(s,pid){
  const no=s&&s.reciboNo;
  if(!Array.isArray(no)||!no.length) return [];
  let idx=debenAliasIdx.get(no);
  if(!idx){
    idx=new Map(); const pre=DEBEN_ALIAS+"|";
    no.forEach(function(k){ if(String(k).indexOf(pre)!==0) return; const r=k.slice(pre.length), i=r.indexOf("|"); if(i<0) return; const p=r.slice(0,i); (idx.get(p)||idx.set(p,[]).get(p)).push(r.slice(i+1)); });
    debenAliasIdx.set(no,idx);
  }
  return idx.get(String(pid))||[];
}
/* ¿El texto nombra al titular? Dos palabras de su nombre que no son de la persona (`suyas`) Y, entre
   ellas, su nombre de pila (la primera de `fullName`). Solo con los apellidos es un hermano o una
   hermana: «BIZUM DE LAURA <tus dos apellidos>» se daba por dinero tuyo y Laura no pagaba nunca
   (DIN-06, rev. de «Te deben» de la 228). Si la pila es también de la persona, la regla de antes. */
function debenTitularEn(titular,suyas,txt){
  const en=function(w){ return (suyas||[]).indexOf(w)<0&&txt.indexOf(" "+w+" ")>=0; };
  if(titular.filter(en).length<2) return false;
  return !titular.length||(suyas||[]).indexOf(titular[0])>=0||en(titular[0]);
}
// Tu propio nombre (dos palabras del titular del perfil, con la pila, o «yo mismo…»): la misma regla de `teDebenRecibido`.
function debenEsTitular(s,txt){
  const titular=recNorm(s&&s.settings&&s.settings.profile&&s.settings.profile.fullName).split(" ").filter(function(w){ return w.length>=3&&!DEBEN_PALABRAS_NO[w]; });
  return DEBEN_PROPIO.test(txt)||debenTitularEn(titular,null,txt);
}
function debenAliasValido(s,a){ const w=String(a||"").split(" ").filter(Boolean); return w.length>=2&&!TRASPASO_PALABRA.test(" "+a+" ")&&!/ bizum /.test(" "+a+" ")&&debenPersonaFisica(a)&&!debenEsTitular(s," "+a+" "); }
function debenAprenderAlias(s,pid,x,on,ahora){
  const a=debenPagador(x);
  if(!pid||!a) return s;
  const k=DEBEN_ALIAS+"|"+pid+"|"+a, ya=(s.reciboNo||[]).indexOf(k)>=0;
  if(on){
    const txt=" "+textoFila(x)+" ";
    const reglas=(typeof USER_CAT_RULES!=="undefined"&&USER_CAT_RULES)||{};
    if(!debenAliasValido(s,a)||!TRASPASO_PALABRA.test(txt)&&!/ bizum /.test(txt)) return s;
    if(reglas[catRuleKey(x)]||s.catOverrides&&s.catOverrides[catKey(x.merchant)]) return s;
  }
  return ya===!!on?s:Object.assign({},s,reciboNoPon(s,[k],!!on,ahora||Date.now()));
}
/* ¿Este ingreso es de la persona `p` ({id, n, c, partes})? Su nombre entero como palabras; su alias;
   o el nombre abreviado con sus vallas (`debenPorPrincipio`). Por alias o abreviado, solo si ninguna
   otra persona de `todas` encaja igual. → true/false. */
function debenNombra(s,p,x,todas){
  const w=debenNombre(p.n);
  if(!w) return false;
  const txt=" "+textoFila(x)+" ";
  if(w.every(function(k){ return txt.indexOf(" "+k+" ")>=0; })) return true;
  const pag=debenPagador(x);
  const por=function(o,v){ return debenAliasDe(s,o.id).indexOf(pag)>=0||debenPorPrincipio(o,v,x,txt); };
  return por(p,w)&&!(todas||[]).some(function(o){ if(o.id===p.id) return false; const v=debenNombre(o.n); return !!v&&(v.every(function(k){ return txt.indexOf(" "+k+" ")>=0; })||por(o,v)); });
}
function debenDia(ms){ return Math.floor((ms-new Date(ms).getTimezoneOffset()*6e4)/864e5); }
function teDebenRecibido(s,y,m,personas,today){
  const nombres=personas.map(function(p){ return {p:p,w:debenNombre(p.n)}; }).filter(function(x){ return x.w; });
  if(!nombres.length) return {};
  const titular=recNorm(s.settings&&s.settings.profile&&s.settings.profile.fullName).split(" ").filter(function(w){ return w.length>=3&&!DEBEN_PALABRAS_NO[w]; });
  const deleted=expenseDeletedSet(s), cand={};
  // Lo que él enlazó a una entrada (nómina, traspaso) ya es de ella: el mismo dinero no paga dos cosas.
  // Salvo si la entrada es la gemela de una persona (`flowGemelaDe`): entonces es su pago (`forz`).
  // Lo que la entrada coge sola solo se le da a la persona si el banco la nombra; lo que él enlazó, siempre.
  // Solo movimientos de ESTE mes: «Te deben» cuenta cada pago en el mes del movimiento, y un adelanto del 30
  // enlazado a la gemela del día 2 ya lo cuenta octubre (re-revisión del 12/11/2026, P1-3).
  const deEntrada=new Set(), forz={}, delMes=function(e){ const ms=_pdMs(String(e.date||"").trim()), d=new Date(ms); return isFinite(ms)&&d.getFullYear()===y&&d.getMonth()+1===m; };
  (s.flows||[]).forEach(function(f){
    const l=flowLlegadaFila(f,y,m), p=today!=null&&flowOccursIn(f,m,y)?flowGemelaDe(s,f,y,m,today,personas):null;
    const x=p?flowFilaEnlazada(s,f,y,m,today):null;
    if(x){ if(delMes(x)) forz[String(x.id)]={pid:p.id,mano:true,row:x}; return; }
    if(l){ deEntrada.add(String(l.expenseId)); return; }
    const a=p&&flowLlegadaAMano(f,y,m)==null?flowFilaAuto(s,f,y,m,today):null;
    // Lo que coge sola, con el mismo filtro del titular que el camino normal: dos palabras de tu nombre
    // que no son de la persona = dinero tuyo (re-revisión de la 231). Lo que él enlaza a mano, lo dijo él.
    const wa=a&&debenNombre(p.n), ta=a&&" "+textoFila(a)+" ";
    const suyo=a&&debenTitularEn(titular,wa,ta);
    if(a&&!suyo&&debenNombra(s,p,a,personas)&&delMes(a)&&!forz[String(a.id)]) forz[String(a.id)]={pid:p.id,mano:false,row:a};
  });
  Object.keys(forz).forEach(function(id){
    const z=forz[id], e=z.row, ms=_pdMs(String(e.date||"").trim());
    if(!isFinite(ms)||!(Number(e.amount)<0)||expenseIsTombstoned(e,deleted)) return;
    const d=new Date(ms), txt=" "+textoFila(e)+" ";
    (cand[z.pid]=cand[z.pid]||[]).push({id:id,c:Math.round(-Number(e.amount)*100),ms:ms,dia:d.getDate(),d:debenDia(ms),banco:esFilaDeBanco(e),ent:expenseBankOf(e),src:String(e.source||"").split(":")[0],via:/ bizum /.test(txt)?"bizum":"transfer",mano:z.mano});
  });
  (s.expenses||[]).forEach(function(e){
    if(!e||e.id==null||forz[String(e.id)]||!e.date||!(Number(e.amount)<0)||e.possibleDup||e.category==="traspaso"||e.reciboId||e.debtId||e.goalId||deEntrada.has(String(e.id))) return;
    if((e.cur||e.currency)&&String(e.cur||e.currency).toUpperCase()!=="EUR") return;
    const ms=_pdMs(String(e.date).trim());
    if(!isFinite(ms)) return;
    const d=new Date(ms);
    if(d.getFullYear()!==y||d.getMonth()+1!==m||expenseIsTombstoned(e,deleted)) return;
    const txt=" "+textoFila(e)+" ";
    if(DEBEN_NO_ES_PAGO.test(txt)||DEBEN_PROPIO.test(txt)) return;
    const quien=nombres.filter(function(x){ return debenNombra(s,x.p,e,personas); });
    if(quien.length!==1) return;
    const suyas=quien[0].w;
    if(debenTitularEn(titular,suyas,txt)) return;
    const pid=quien[0].p.id;
    (cand[pid]=cand[pid]||[]).push({id:String(e.id),c:Math.round(-Number(e.amount)*100),ms:ms,dia:d.getDate(),d:debenDia(ms),banco:esFilaDeBanco(e),ent:expenseBankOf(e),src:String(e.source||"").split(":")[0],via:/ bizum /.test(txt)?"bizum":"transfer"});
  });
  const pids=Object.keys(cand);
  if(!pids.length) return {};
  // La otra pata de un traspaso tuyo: una transferencia o traspaso del mismo importe que SALE de
  // otro banco tuyo, ±2 días. Un café de 5 € con tarjeta en otro banco no lo es: sin esa condición,
  // cualquier compra del mismo importe dejaba sin casar el pago de una persona.
  const salidas={};
  pids.forEach(function(pid){ cand[pid].forEach(function(x){ salidas[x.c]=salidas[x.c]||[]; }); });
  (s.expenses||[]).forEach(function(e){
    /* Un cargo que ya es de un recibo, una deuda o una meta (el alquiler por transferencia) es un pago
       a otro, no la pata de un traspaso tuyo: tapaba el Bizum del mismo importe de una persona (DIN-06). */
    if(!e||!(Number(e.amount)>0)||e.reciboId||e.debtId||e.goalId) return;
    const c=Math.round(Number(e.amount)*100);
    if(!salidas[c]||e.category!=="traspaso"&&!/ (transferencia|transferencias|transfer|traspaso|traspasos|transf) /.test(" "+textoFila(e)+" ")) return;
    const ms=_pdMs(String(e.date||"").trim());
    if(isFinite(ms)&&!expenseIsTombstoned(e,deleted)) salidas[c].push({d:debenDia(ms),ent:expenseBankOf(e)});
  });
  const out={};
  personas.forEach(function(p){
    const lista=(cand[p.id]||[]).sort(function(a,b){ return a.ms-b.ms; }), ok=[];
    const minParte=Math.min.apply(null,p.partes), tope=p.c+p.partes.length;
    let c=0;
    lista.forEach(function(x){
      if(p.veto[x.id]||x.c*2<minParte||c+x.c>tope) return;
      // Lo que él enlazó a la entrada gemela lo dijo él: no se le discute por una salida parecida.
      if(!x.mano&&salidas[x.c].some(function(o){ return o.ent!==x.ent&&Math.abs(o.d-x.d)<=2; })) return;
      /* El mismo ingreso por dos caminos: la fila del banco y un aviso, o dos avisos de canales distintos
         (la noti del banco y la de Wallet). Dos del MISMO canal son dos pagos de verdad (los de TR llegan
         así). Antes dos avisos de canales distintos sumaban dos veces hasta que llegaba el banco (DIN-06). */
      if(ok.some(function(v){ return v.c===x.c&&(v.banco!==x.banco||!v.banco&&!x.banco&&v.src!==x.src)&&Math.abs(v.ms-x.ms)<=3*864e5; })) return;
      ok.push(x); c+=x.c;
    });
    if(c>0){ const ult=ok[ok.length-1]; out[p.id]={c:c,dia:ult.dia,via:ult.via,ids:ok.map(function(x){ return x.id; })}; }
  });
  return out;
}
/* Marcar o desmarcar a mano. `vetar`: al deshacer lo que casó SOLO, se apunta «!persona:ingreso»
   por cada ingreso que lo pagaba: esos ingresos dejan de contar para esa persona (eran otra cosa),
   y uno que llegue después sí casa. Deshacer una marca a mano no veta nada. Va en la misma lista
   que las marcas, así viaja y se mezcla igual entre móviles, y un cliente viejo no lo lee. */
function repartoMarcarCobrado(s,pid,y,m,today,on,vetar){
  const ym=y*12+m, nuevos=on?[pid]:(vetar||[]).map(function(id){ return "!"+pid+":"+id; });
  let cambia=false;
  const fixed=(s.fixed||[]).map(function(e){
    const r=repartoDelMes(s,e,y,m,today);
    if(!r||!r.some(function(x){ return x.id===pid&&!repartoDescuentaDe(s,x,e); })) return e;
    const prev=(e.repartoCobrado&&e.repartoCobrado[ym])||[];
    const lista=prev.filter(function(id){ return id!==pid&&nuevos.indexOf(id)<0; }).concat(nuevos);
    if(lista.length===prev.length&&lista.every(function(id){ return prev.indexOf(id)>=0; })) return e;
    // Un año atrás basta: «Te deben» solo mira este mes.
    const rc={};
    Object.keys(e.repartoCobrado||{}).forEach(function(k){ if(Number(k)>ym-13&&Number(k)!==ym) rc[k]=e.repartoCobrado[k]; });
    if(lista.length) rc[ym]=lista;
    const n=Object.assign({},e);
    if(Object.keys(rc).length) n.repartoCobrado=rc; else delete n.repartoCobrado;
    cambia=true; return n;
  });
  return cambia?Object.assign({},s,{fixed:fixed}):s;
}
// El parche de un recibo para un reparto nuevo; sin nadie, el recibo vuelve a ser solo tuyo.
function repartoParche(e,lista){
  const total=Number(e.bankAmount)>0?Number(e.bankAmount):Number(e.amount)||0;
  if(!lista.length) return {amount:Math.round(total*100)/100,bankAmount:null,reparto:null};
  const r=repartoResolver(lista,total);
  return r.ok?{amount:r.mia,bankAmount:Math.round(total*100)/100,reparto:r.partes}:null;
}
/* Editar una persona (nombre, forma de pago) o quitarla (`patch` null) de todos sus recibos.
   Quitarla cambia tu parte: va por `fixedEditarRecibo` («Desde ahora»), como cualquier cambio de
   importe, para que los meses ya pagados se queden como se pagaron. */
function personaEditar(s,pid,patch,y,m,today){
  let out=s;
  (s.fixed||[]).forEach(function(e){
    const r=repartoVigente(e);
    if(!r||!r.some(function(x){ return x.id===pid; })) return;
    const lista=patch===null?r.filter(function(x){ return x.id!==pid; }):r.map(function(x){
      if(x.id!==pid) return x;
      const n=Object.assign({},x);
      if(patch.n!=null&&String(patch.n).trim()) n.n=String(patch.n).trim();
      if(patch.via){ n.via=patch.via; if(patch.via==="debt") n.debtId=patch.debtId; else delete n.debtId; }
      return n;
    });
    const p=repartoParche(e,lista);
    if(p) out=fixedEditarRecibo(out,e.id,p,"desde",y,m,today);
  });
  return deudasTrasReparto(s,out);
}
// Apuntar a alguien en recibos que aún no compartía (Todos › Personas › Añadir).
function personaEnRecibos(s,persona,ids,y,m,today){
  let out=s;
  (ids||[]).forEach(function(id){
    const e=(out.fixed||[]).find(function(f){ return f.id===id; });
    if(!e||!repartoAdmite(e)) return;
    const r=repartoVigente(e)||[];
    if(r.some(function(x){ return x.id===persona.id; })) return;
    const x={id:persona.id,n:persona.n,via:persona.via,auto:true};
    // Un compartido de antes (solo `bankAmount`): esa persona se queda con todo el resto y tu parte
    // no cambia, que es lo único que se sabe de él (rev. t5, uso 4).
    const viejo=!r.length&&Number(e.bankAmount)>0, resto=Math.round(Number(e.bankAmount)*100)-Math.round(Number(e.amount)*100);
    if(viejo){ if(!(resto>0)) return; x.amt=resto/100; delete x.auto; }
    if(persona.via==="debt") x.debtId=persona.debtId;
    const p=repartoParche(e,r.concat([x]));
    if(p) out=fixedEditarRecibo(out,id,p,"desde",y,m,today);
  });
  return deudasTrasReparto(s,out);
}
/* Diferencia mínima, en céntimos, para decir que un cargo «cobró distinto» o «subió» (SPEC §2.3).
   La comparten «Para revisar» y el resumen del mes cerrado: con dos umbrales, un recibo saldría
   como subida en uno y no en el otro. */
const PR6_DIF_CENT=50;
/* RESUMEN DEL MES CERRADO de Plan › Recibos (SPEC §2.1, tanda 6).

   ⚠ NO SE PUEDE RELEER EL MES CON EL ESTADO DE HOY (revisión NO-GO 31/10/2026). La primera
   versión volvía a pasar `planChargesMonth` por octubre el 1 de noviembre y salía otro octubre:
   un recibo dado de alta el 2/11 (o con «Empezar») contaba como «no llegó» en octubre, borrar en
   octubre un recibo pagado en septiembre le bajaba la cifra a septiembre, y un cargo de finales de
   septiembre que el extracto ya no trae (el banco solo devuelve desde el día 1 − 8 días) hacía
   septiembre más barato de lo que fue. Por eso:
   - FOTO DEL MES: mientras el mes está en curso, cada vez que Plan calcula se guarda en
     `settings.pr6Fotos[año*12+mes]` lo que enseña (cada cargo con su importe y estado, y el día).
     Viaja en `app_state` como el resto de `settings`; cuenta el último que guarda, y como cada
     foto es la lectura completa del mes en ese momento, la que gane vale entera (la de un día
     anterior no pisa a una posterior en este móvil). Un cliente viejo no la escribe ni la lee y,
     como sus escritores de `settings` copian lo que hay, la conserva.
   - El resumen sale de la foto. Lo que hoy acredita más (un cargo que llegó después de la foto y
     el extracto aún trae) la mejora; nunca la empeora.
   - ALTA: los recibos nuevos llevan `createdYm` y no existen en meses anteriores a su alta.
   - Lo que no se puede acreditar es «—», nunca una cifra más baja que la real: sin foto, o con
     algún cargo cuyo estado no se sabe (no tocaba aún cuando se hizo la foto y hoy no hay ni
     prueba ni movimientos del banco que lo descarten).

   Estados de cada cargo: «p» pagado con prueba (cuenta), «s» pagado sin cargo del banco (marca a
   mano, calendario: ni cuenta ni es «no llegó»), «q» no llegó (tocaba, con margen, y el banco trae
   movimientos de ese mes después) y «?» no se sabe. Importes en céntimos enteros: 0,1 + 0,2 en
   flotante comparado entre dos meses daba «0 € más». */
const PR6_FOTO_MESES=3;
// Mismo margen que «No ha llegado» de Plan (`PR6_MARGEN_DIAS`): el banco tarda en contabilizar.
const PR6_FOTO_MARGEN=2;
function pr6Cent(n){ return Math.round(Math.abs(Number(n)||0)*100); }
/* Último día de cada banco con movimiento en un mes (filas del banco en Gastos y extracto). Se
   rehace una vez por array: con veinte mil gastos, recorrerlos por recibo se notaría. */
function pr6MovMes(s,y,m){
  var ym=y+"-"+String(m).padStart(2,"0"),out={};
  var cache=pr6MovMes.cache||(pr6MovMes.cache=new WeakMap());
  [[s.expenses,function(x){ return esFilaDeBanco(x)?expenseBankOf(x):null; }],[s.bankTx,function(x){ return x.ent||null; }]].forEach(function(par){
    var arr=par[0];
    if(!Array.isArray(arr)) return;
    var idx=cache.get(arr);
    if(!idx){
      idx={};
      arr.forEach(function(x){
        var b=x&&par[1](x),ds=x&&diaMadrid(x.date);
        if(!b||!/^\d{4}-\d{2}-\d{2}$/.test(ds)) return;
        var k=ds.slice(0,7),d=Number(ds.slice(8,10)),o=idx[k]||(idx[k]={});
        if(!(o[b]>=d)) o[b]=d;
      });
      cache.set(arr,idx);
    }
    var o=idx[ym]||{};
    Object.keys(o).forEach(function(b){ if(!(out[b]>=o[b])) out[b]=o[b]; });
  });
  return out;
}
/* Los cargos de un mes tal y como los ve Plan con hoy = `dia`. `pack` y `proof` se pueden pasar
   ya hechos (Plan los tiene): así guardar la foto no repite el cálculo. */
function planRecibosItems(s,y,m,dia,pack,proof){
  pack=pack||planChargesMonth(s,m,y,dia);
  proof=proof||paymentEvidenceUI(s,y,m,dia);
  var ym=y*12+m,mov=pr6MovMes(s,y,m),out=[];
  var reciboDe=function(x){ var k=/^fixed_(.*)$/.exec(String(x.id)); return k?(s.fixed||[]).find(function(f){ return String(f.id)===k[1]; })||null:null; };
  var add=function(x,st){
    var f=reciboDe(x);
    if(f&&Number(f.createdYm)>ym) return;   // dado de alta después: ese mes no existía
    var it={id:String(x.id),n:String(x.name||""),a:pr6Cent(x.amount),st:st};
    if(st==="p"&&x.paidAmount>0) it.pa=pr6Cent(x.paidAmount);
    if(x.plannedBankAmount>0) it.pb=pr6Cent(x.plannedBankAmount);
    if(f&&f.variable) it.v=1;
    if(x.day!=null) it.d=Number(x.day);
    out.push(it);
  };
  pack.paidBills.forEach(function(x){ add(x,proof.confirmed[x.id]===false?"s":"p"); });
  pack.pendingBills.forEach(function(x){
    var b=mov[x.bank||"sabadell"];
    add(x,x.day!=null&&x.day<=dia&&b!=null&&b-x.day>PR6_FOTO_MARGEN?"q":"?");
  });
  return out;
}
/* LA FOTO SOLO SABE MÁS, NUNCA MENOS (revisión R2, 31/10/2026). Cada móvil calcula su foto con
   SUS datos (el extracto `bankTx` no viaja), así que dos fotos del mismo mes pueden diferir. Si
   ganara «la última», los dos móviles se la irían pisando en cada vuelta a primer plano. Por eso
   se mezclan cargo a cargo quedándose con lo que más sabe (pagado con prueba > pagado sin cargo >
   no llegó > no se sabe) y el día mayor: es conmutativo e idempotente, así que los dos móviles
   acaban con la misma foto y, desde ahí, ninguno vuelve a escribir. A igual estado decide el texto
   del cargo (orden fijo), para que no dependa de quién baja primero. Los cargos van ordenados por
   id: así «el mismo contenido» es el mismo objeto también al compararlo. */
const PR6_RANGO={"?":0,q:1,s:2,p:3};
function pr6ItemMas(a,b){
  var ra=PR6_RANGO[a.st]||0, rb=PR6_RANGO[b.st]||0;
  if(ra!==rb) return ra>rb?a:b;
  // «Ya no estaba en Plan» (`x`) también es saber más: lo vio un móvil después del borrado.
  if(!a.x!==!b.x) return a.x?a:b;
  return JSON.stringify(a)>=JSON.stringify(b)?a:b;
}
function pr6PorId(xs){ return xs.slice().sort(function(a,b){ return a.id<b.id?-1:a.id>b.id?1:0; }); }
function pr6FotoUnion(fa,fb){
  if(!fa||!Array.isArray(fa.it)) return fb;
  if(!fb||!Array.isArray(fb.it)) return fa;
  var m={};
  fa.it.concat(fb.it).forEach(function(x){ m[x.id]=m[x.id]?pr6ItemMas(m[x.id],x):x; });
  var foto={d:Math.max(Number(fa.d)||0,Number(fb.d)||0),it:pr6PorId(Object.keys(m).map(function(k){ return m[k]; }))};
  // Sin cambios se devuelve el MISMO objeto: un objeto nuevo igual sería otra escritura (AGENTS §7 bis).
  if(goalSyncEqual(foto,fa)) return fa;
  if(goalSyncEqual(foto,fb)) return fb;
  return foto;
}
/* Al bajar de la nube: mes a mes, la mezcla de arriba. Devuelve `a` si no cambia nada. */
function pr6FotosUnion(a,b){
  a=a||{}; b=b||{};
  var out={},cambia=false,max=0;
  Object.keys(a).concat(Object.keys(b)).forEach(function(k){ max=Math.max(max,Number(k)||0); });
  Object.keys(a).concat(Object.keys(b)).forEach(function(k){
    if(Object.prototype.hasOwnProperty.call(out,k)||!(Number(k)>max-PR6_FOTO_MESES)) return;
    out[k]=pr6FotoUnion(a[k],b[k]);
    if(out[k]!==a[k]) cambia=true;
  });
  if(Object.keys(a).some(function(k){ return !Object.prototype.hasOwnProperty.call(out,k); })) cambia=true;
  return cambia?out:a;
}
/* Guarda la foto del mes en curso solo si cambia lo que dice: un cargo que sabe más o uno nuevo.
   No quita ninguno: si quitara el de un recibo borrado, la mezcla con la foto del otro móvil lo
   volvería a traer y se reescribirían en bucle. Uno sin pagar que Plan ya no enseña (borrado en
   el mes o pausado) se marca con `x` y al leer no cuenta. Si vuelve sin pagar, la `x` se queda:
   quitarla haría que la mezcla con el otro móvil la volviera a poner en bucle. El
   día solo se renueva si hay movimientos del banco posteriores a la foto: sin ellos la foto vieja
   sigue viendo el mes entero y reescribirla cada día sería subirla sin motivo. Sin cambios devuelve
   el MISMO estado (ni escritura local ni subida). Se queda con los últimos `PR6_FOTO_MESES` meses. */
function planRecibosConFoto(s,y,m,dia,pack,proof){
  var ym=y*12+m,st=s.settings||{},fotos=st.pr6Fotos||{},prev=fotos[ym];
  var hoy=planRecibosItems(s,y,m,dia,pack,proof),foto;
  if(prev&&Array.isArray(prev.it)){
    var m2={};
    hoy.forEach(function(x){ m2[x.id]=x; });
    prev.it.forEach(function(x){
      var h=m2[x.id];
      var rh=h?PR6_RANGO[h.st]||0:-1, rx=PR6_RANGO[x.st]||0;
      if(rh>rx||rh===rx&&!x.x) m2[x.id]=h;
      else if(!h&&rx<2&&!x.x) m2[x.id]=Object.assign({},x,{x:1});
      else m2[x.id]=x;
    });
    var mov=pr6MovMes(s,y,m),ult=Object.keys(mov).reduce(function(a,b){ return Math.max(a,mov[b]); },0);
    var d=Number(prev.d)||0;
    if(ult>d) d=Math.max(d,dia);
    foto={d:d,it:pr6PorId(Object.keys(m2).map(function(k){ return m2[k]; }))};
    if(goalSyncEqual(prev,foto)) return s;
  } else foto={d:dia,it:pr6PorId(hoy)};
  var next={};
  Object.keys(fotos).forEach(function(k){ if(Number(k)>ym-PR6_FOTO_MESES&&Number(k)!==ym) next[k]=fotos[k]; });
  next[ym]=foto;
  return Object.assign({},s,{settings:Object.assign({},st,{pr6Fotos:next})});
}
/* Un mes cerrado: la foto mejorada con lo que hoy se acredita. → {items, fiable, foto}. */
function planRecibosMesFoto(s,y,m){
  var ym=y*12+m,fin=new Date(y,m,0).getDate();
  var foto=((s.settings||{}).pr6Fotos||{})[ym];
  var hoy=planRecibosItems(s,y,m,fin);
  if(!foto||!Array.isArray(foto.it)) return {items:hoy,fiable:pr6SinFotoAcreditado(s,y,m,hoy),foto:false};
  var mov=pr6MovMes(s,y,m),ult=Object.keys(mov).reduce(function(a,b){ return Math.max(a,mov[b]); },0);
  // Una foto de antes del último movimiento no vio todo el mes: su «no llegó» deja de valer.
  var vieja=ult>Number(foto.d);
  var porId={};
  hoy.forEach(function(x){ porId[x.id]=x; });
  // Un cargo sin pagar que Plan dejó de enseñar DENTRO del mes (`x`: borrado o pausado) no cuenta:
  // el último día ya no salía. Lo pagado se queda (el dinero salió) y lo borrado después del mes
  // no lleva `x` (la foto ya no se escribe). Si volvió (deshacer) y se pagó, la prueba lo sube.
  var items=foto.it.filter(function(x){ return x.st==="p"||x.st==="s"||!x.x; }).map(function(x){
    var h=porId[x.id];
    if(x.st==="p") return x;
    // Lo de hoy solo SUBE a pagado. Bajar un «no se sabe» a «no llegó» con el extracto de hoy
    // sería afirmar algo que la foto no vio (revisión R2-1: el cargo pudo llegar y caducar).
    if(h&&(h.st==="p"||h.st==="s")) return h;
    if(x.st==="q"&&vieja) return Object.assign({},x,{st:"?"});
    return x;
  });
  // Lo que la foto no tenía (alta de ese mes después de la foto): solo lo que hoy se sabe.
  var enFoto={};
  foto.it.forEach(function(x){ enFoto[x.id]=1; });
  hoy.forEach(function(x){ if(!enFoto[x.id]) items.push(x.st==="q"?Object.assign({},x,{st:"?"}):x); });
  items=pr6SinCargoRepetido(s,y,m,items);
  return {items:items,fiable:items.every(function(x){ return x.st!=="?"; }),foto:true};
}
/* UN CARGO NO PAGA DOS COSAS. La foto conserva el recibo pagado que luego se borró (el dinero salió), pero si se
   borró para apuntarlo como deuda, el mismo cargo salía dos veces: como recibo y como cuota (26/12/2026). Se quita
   solo con prueba: el recibo ya no está, otra línea pagada tiene su mismo día y sus céntimos, y ese día hay UN
   cargo así. Con dos cargos iguales, o sin la fila, no se sabe: se queda y se marca con `rep`, y ese mes suma como
   antes. Contar dos veces lo cobrado podía alejarse más que contar dos veces lo previsto. */
function pr6SinCargoRepetido(s,y,m,items){
  var vivos={}, ym=y+"-"+String(m).padStart(2,"0"), borrados=expenseDeletedSet(s);
  (s.fixed||[]).forEach(function(f){ vivos["fixed_"+f.id]=1; });
  var cargos=function(rows,x){
    return (rows||[]).filter(function(r){
      return r&&!r.possibleDup&&Number(r.amount)>0&&pr6Cent(r.amount)===x.pa&&diaMadrid(r.date)===ym+"-"+String(x.d).padStart(2,"0")&&!expenseIsTombstoned(r,borrados);
    }).length;
  };
  return items.map(function(x){
    if(!/^fixed_/.test(x.id)||vivos[x.id]||x.st!=="p"||!(x.pa>0)||x.d==null) return x;
    if(!items.some(function(o){ return o.st==="p"&&o.pa===x.pa&&o.d===x.d&&(vivos[o.id]||/^debt_/.test(o.id)); })) return x;
    return cargos(s.expenses,x)!==1||cargos(s.bankTx,x)>1?Object.assign({},x,{rep:1}):null;
  }).filter(Boolean);
}
/* UN MES SIN FOTO TAMBIÉN SE PUEDE ACREDITAR (rechazo de la beta 206, 1/11/2026: «salía pero no
   salía el vs»). Septiembre no tiene foto (la foto llegó con la 205) y la comparación salía «—»,
   aunque sus recibos estaban pagados con prueba guardada en el propio recibo. Sin foto, la lectura
   de hoy vale entera SOLO si no puede quedarse corta:
   - todos los cargos de ese mes salen pagados («p» con prueba o «s» con la marca guardada): una
     prueba guardada (`paymentProofs`, el gasto enlazado de Gastos, `paidYm`) no caduca con el
     extracto. Uno pendiente puede ser un cargo que casó por el extracto y ya no está (B2);
   - no se ha borrado ningún recibo ni puntual desde el día 1 de ese mes (`reciboBorradoAt`) que
     siga fuera de la lista: su pago ya no está en ninguna y la cifra saldría más baja;
   - ningún gasto de ese mes apunta a un recibo, puntual o cuota que hoy no sale en ese mes (borrado
     antes de existir `reciboBorrado`, o una deuda ya terminada).
   Si falla una, «sin datos». Nunca una cifra más baja que la real. */
function pr6SinFotoAcreditado(s,y,m,items){
  if(!items.length) return false;
  if(!items.every(function(x){ return x.st==="p"||x.st==="s"; })) return false;
  var desde=new Date(y,m-1,1).getTime(), at=s.reciboBorradoAt||{}, sigue={};
  // «Deshacer» también sella la hora (`conReciboEnPlan`): un recibo que hoy sigue en la lista ya
  // tiene su cargo en `items`, así que su sello no quita nada (revisión t6-vs, R1).
  (s.fixed||[]).concat(s.oneoffs||[]).forEach(function(x){ if(x&&x.id!=null) sigue[x.id]=1; });
  if(Object.keys(at).some(function(id){ return !sigue[id]&&Number(at[id])>=desde; })) return false;
  var ids={};
  items.forEach(function(x){ var k=/^(fixed|oneoff|debt|balloon)_(.*)$/.exec(x.id); if(k) ids[(k[1]==="balloon"?"debt":k[1])+"|"+k[2]]=1; });
  var ym=y+"-"+String(m).padStart(2,"0");
  return !(s.expenses||[]).some(function(e){
    if(!e||diaMadrid(e.date).slice(0,7)!==ym) return false;
    if(e.debtId!=null&&!ids["debt|"+e.debtId]) return true;
    if(e.reciboId!=null&&!ids["fixed|"+e.reciboId]&&!ids["oneoff|"+e.reciboId]) return true;
    return false;
  });
}
/* El mes cerrado respecto a (y, m) y sus líneas, solo con dato acreditado (SPEC §2.1):
   - `cent` / `noLlegaron`: null si no se puede acreditar («—»).
   - `prev`: null si el mes anterior no tenía recibos; `prev.cent` null si no se puede acreditar.
   - «más subió»: el cargo del banco que más creció contra el mes anterior (los dos con cargo).
   - «subió / bajó»: un recibo de precio fijo que cobró distinto de lo previsto. Los «Cambia cada
     mes» no: su previsión es una estimación y salir distinto es lo normal.
   «Te devolvieron» no sale: hoy ninguna devolución queda atada a un recibo y casarla por nombre
   sería inventarla. Sin ningún recibo ese mes, no hay resumen. */
function planRecibosMesCerrado(s,y,m){
  s=s||{};
  var cy=m===1?y-1:y, cm=m===1?12:m-1, py=cm===1?cy-1:cy, pm=cm===1?12:cm-1;
  var c=planRecibosMesFoto(s,cy,cm);
  if(!c.items.length) return null;
  var p=planRecibosMesFoto(s,py,pm);
  // Lo cobrado, con la regla de «Ya pagados» (`planChargeChanged`): tu parte más lo que el banco cobró de más o de
  // menos. `pa` a secas no vale: en un compartido es el cargo entero. Con lo previsto, dos cifras del mismo mes (26/12/2026).
  // Con un cargo que puede estar repetido (`rep`), el mes entero suma lo previsto, como antes.
  var suma=function(r){
    var duda=r.items.some(function(x){ return x.rep; });
    return r.items.reduce(function(t,x){ return x.st==="p"?t+x.a+(!duda&&x.pa>0&&x.pb>0?x.pa-x.pb:0):t; },0);
  };
  var antes={};
  p.items.forEach(function(x){ if(x.st==="p"&&x.pa>0) antes[x.id]=x.pa; });
  var sube=null, cambia=null;
  c.items.forEach(function(x){
    if(!/^fixed_/.test(x.id)||x.st!=="p"||!(x.pa>0)||antes[x.id]==null) return;
    var d=x.pa-antes[x.id];
    if(d>=PR6_DIF_CENT&&(!sube||d>sube.cent)) sube={id:x.id,name:x.n,cent:d};
  });
  c.items.forEach(function(x){
    if(!/^fixed_/.test(x.id)||x.st!=="p"||!(x.pa>0)||x.v||!(x.pb>0)||(sube&&sube.id===x.id)) return;
    var d=x.pa-x.pb;
    if(Math.abs(d)>=PR6_DIF_CENT&&(!cambia||Math.abs(d)>Math.abs(cambia.cent))) cambia={id:x.id,name:x.n,cent:d};
  });
  return {y:cy, m:cm, ym:cy*12+cm, cent:c.fiable?suma(c):null,
    prev:p.items.length?{y:py,m:pm,cent:p.fiable?suma(p):null}:null,
    sube:sube, cambia:cambia,
    noLlegaron:c.fiable?c.items.filter(function(x){ return x.st==="q"; }).length:null};
}
/* Mes de alta de un recibo nuevo (año*12+mes): el resumen del mes cerrado no lo cuenta antes. */
function conMesDeAlta(it){
  if(it&&it.createdYm==null){ var d=new Date(); it.createdYm=d.getFullYear()*12+d.getMonth()+1; }
  return it;
}
/* Pregúntame = misma regla que Plan: solo recibos, sin ingresos ni traspasos. */
function pendingBillsSummary(state,month,year,today){
  var p=planChargesMonth(state,month,year,today);
  return {count:p.pendingBills.length,total:p.pendingBillsTotal};
}
/* Estado de la portada de Plan: 🔴 min<0, 🟡 min < mayor cargo pendiente del banco, 🟢 resto. */
function planCoverState(totals, bankEnt, biggestPendingAmt, pendingBills){
  totals=totals||{};
  var ent=bankEnt||null;
  var min=ent!=null&&totals.minByBank?totals.minByBank[ent]:null;
  var minDay=ent!=null&&totals.minDayByBank?totals.minDayByBank[ent]:null;
  // Las cuotas sin día no entran en minByBank: `pendingWalkEvents` solo lleva las que tienen fecha.
  // La portada las descuenta aquí del mínimo y deja el día desconocido.
  if(ent!=null&&min!=null&&isFinite(min)){
    (pendingBills||[]).forEach(function(x){
      // Fijos y puntuales sin día ya entran en `minByBank` como evento del día 0. Solo las
      // cuotas se quedan fuera y necesitan este ajuste (review 24/9).
      if(!x||x.bank!==ent||(x.kind!=="debt"&&x.kind!=="balloon")) return;
      if(x.day==null||!(Number(x.day)>0)){
        min-=x.bankAmt!=null?Number(x.bankAmt)||0:Math.abs(Number(x.amount)||0);
        minDay=null;
      }
    });
  }
  var biggest=Number(biggestPendingAmt)||0;
  var tone="ok";
  if(min!=null&&isFinite(min)&&min<-0.005) tone="bad";
  else if(min!=null&&isFinite(min)&&biggest>0&&min<biggest-0.005) tone="warn";
  return {tone:tone,min:min,minDay:minDay,bank:ent,pendingBank:biggest};
}
/* Multi-banco: el peor riesgo entre bancos con recibos pendientes (bad>warn>ok).
   Si no queda nada pendiente, usa el banco del mayor recibo ya pagado (o mainBank)
   para la frase «todo pagado» — sin esto coverBank=null y salía «Aún no hay recibos». */
function planCoverPickBank(totals, pendingByBank, pendingBills, paidBills){
  var banks=Object.keys(pendingByBank||{});
  if(!banks.length){
    var paid=paidBills||[];
    var ent=null;
    if(paid.length){
      ent=paid.slice().sort(function(a,b){ return Math.abs(b.amount)-Math.abs(a.amount); })[0].bank||null;
    } else if(totals&&totals.mainBank) ent=totals.mainBank;
    return {bank:ent,cover:planCoverState(totals,ent,0,pendingBills),biggest:0,pending:0};
  }
  var rank={ok:0,warn:1,bad:2};
  var best=null;
  banks.forEach(function(ent){
    var biggest=(pendingBills||[]).filter(function(x){ return x.bank===ent; })
      .reduce(function(m,x){ return Math.max(m,Math.abs(x.amount)||0); },0);
    var cover=planCoverState(totals,ent,biggest,pendingBills);
    var pending=Number(pendingByBank[ent])||0;
    if(!best||rank[cover.tone]>rank[best.cover.tone]||(rank[cover.tone]===rank[best.cover.tone]&&pending>best.pending)){
      best={bank:ent,cover:cover,biggest:biggest,pending:pending};
    }
  });
  return best;
}
/* Códigos cortos del bank-callback (SEC-01, 4.23.0). El Edge ya no manda el error crudo por la
   URL (quien fabrique el enlace podía pintar un texto falso «de tu banco»). El cliente: si `msg`
   no está en la lista ni empieza por `nolink:`, genérico — NUNCA el texto. Puro: no toca DOM. */
function bankCallbackErrorKey(msg){
  const m=String(msg||"");
  if(m.indexOf("nolink:")===0) return { kind:"nolink", bank:m.slice(7) };
  if(m==="eb_error") return { kind:"code", key:"bank_err_eb" };
  if(m==="sin_code") return { kind:"code", key:"bank_err_sin_code" };
  if(m==="state") return { kind:"code", key:"bank_err_state" };
  if(m==="caducado") return { kind:"code", key:"bank_error_invalid" };
  if(m==="sin_cuenta") return { kind:"code", key:"bank_err_sin_cuenta" };
  if(m==="error" || !m) return { kind:"code", key:"bank_error" };
  // Legacy hasta que el Edge nuevo esté desplegado: Enable Banking devolvía invalid_request.
  if(/invalid_request/i.test(m)) return { kind:"code", key:"bank_error_invalid" };
  return { kind:"code", key:"bank_error" };
}
function bankCallbackErrorToast(msg){
  const r=bankCallbackErrorKey(msg);
  if(r.kind==="nolink"){
    // Si el banco no casa con ENT, NUNCA pintar r.bank: quien fabrique
    // `nolink:<texto inventado>` lo metería en el toast (review Claude 14/9).
    const en=entFromAspsp(r.bank), lbl=en?entOf(en).label:"🏦";
    return "⚠ "+lbl+": "+t("bank_nolink");
  }
  return "⚠ "+t(r.key);
}
// Elige el saldo "de hoy" de la lista de balances del banco. Preferimos el disponible/esperado
// (lo que ves en la app del banco) y caemos al contable. Devuelve número o null.
//
// 2026-08-18: el Revolut del padre salió a −204,54 € («del banco») y al sincronizar pasó a
// 22,06 €. `pickBankBalance` caía a `balances[0]` si no reconocía el tipo, y un ITAV/XPCD
// negativo ganaba aunque hubiera un CLBD positivo. Un saldo en rojo inventado es peor que
// dejar el de antes: si no hay tipo conocido, o si el elegido es <0 y hay otro ≥0, no se pinta.
/* ⚠ 11/9 — SU PADRE: «Revolut no tiene ese dinero y le cambia el valor constantemente sin
   tocar la cuenta». Distinto del −204,54 € de agosto (aquello era la caída ciega a balances[0], ya
   arreglada). Aquí la cifra BAILA entre sincronizaciones.

   Y no se podía ni empezar a mirar: el banco manda una LISTA de saldos (disponible, contable,
   pendiente…), elegimos uno por orden de preferencia, y NO se guardaba cuál. Si Revolut un día
   manda ITAV y otro no, cambiamos de saldo sin enterarnos y sin dejar rastro — y al mirar el
   estado solo se ve un número distinto, sin nada que explique por qué.

   Esto NO arregla el baile: deja el rastro para poder diagnosticarlo. `tipo` es el que se usó y
   `tipos` los que ofreció el banco. Si en la próxima queja el `tipo` ha cambiado, ahí está la
   causa; si es el mismo, el problema lo tiene el banco y hay que ir por otro lado. */
function pickBankBalanceInfo(balances){
  if(!Array.isArray(balances) || !balances.length) return { valor:null, tipo:null, tipos:[] };
  const pri=["ITAV","XPCD","CLBD","OTHR","PRCD"];
  const num=function(x){ const n=Number(x&&x.amount); return isFinite(n) ? n : null; };
  /* Sin repetir y con tope: esto se guarda en el estado y el estado SUBE A LA NUBE. Berlin Group
     define una decena de tipos; un banco raro que devolviera cincuenta saldos no tiene por qué
     hinchar el `app_state` de nadie (defensivo, sugerencia de Cursor). */
  const tipos=balances.map(function(x){ return String((x&&x.type)||"?").toUpperCase(); })
    .filter(function(v,i,arr){ return arr.indexOf(v)===i; }).slice(0,16);
  const known=function(list){
    for(let p=0;p<pri.length;p++){
      const b=list.find(function(x){ return String(x&&x.type).toUpperCase()===pri[p]; });
      const n=b ? num(b) : null;
      if(n!=null) return { valor:n, tipo:pri[p] };
    }
    return null;
  };
  const picked=known(balances);
  if(picked==null) return { valor:null, tipo:null, tipos:tipos };
  if(picked.valor<0){
    const pos=balances.filter(function(x){ return num(x)>=0; });
    // i547: si el banco solo confirma un descubierto, ese es el saldo real.
    // No ocultarlo ni mantener un recibo positivo anterior por falta de un tipo alternativo.
    if(!pos.length){
      const contable=balances.find(function(x){return String(x&&x.type).toUpperCase()==="CLBD"&&num(x)!=null;});
      return contable?{valor:num(contable),tipo:"CLBD",tipos:tipos}:{valor:null,tipo:null,tipos:tipos};
    }
    const better=known(pos);
    if(better!=null) return { valor:better.valor, tipo:better.tipo+"+", tipos:tipos };
    return { valor:num(pos[0]), tipo:"fallback", tipos:tipos };
  }
  return { valor:picked.valor, tipo:picked.tipo, tipos:tipos };
}
function pickBankBalance(balances){
  return pickBankBalanceInfo(balances).valor;
}
// Construye una "cuenta extra" (obAccount) = saldo puro de una cuenta secundaria del banco
// (p.ej. Revolut compartida). NO participa en el motor de cash-flow; solo suma al patrimonio.
function mkObAcct(lk, ac, bal, info){
  const cur=(ac.currency || (ac.balances&&ac.balances[0]&&ac.balances[0].currency) || "EUR");
  return { key:String(ac.uid||ac.iban||(lk&&lk.aspsp)), ent:entFromAspsp(lk&&lk.aspsp), iban:ac.iban||null, name:ac.name||null, value:+Number(bal).toFixed(2), cur:cur, aspsp:(lk&&lk.aspsp)||null,
    /* Rastro para diagnosticar el baile del saldo (queja de su padre, 11/9): qué saldo de los
       que manda el banco hemos usado, y cuáles había. Sin esto solo se ve el número. */
    balTipo:(info&&info.tipo)||null, balTipos:(info&&info.tipos)||undefined };
}
// Nombre "bonito" por defecto para una cuenta extra (el banco suele devolver algo feo: los
// titulares de una conjunta, un tipo técnico o nada). El usuario puede sobreescribirlo (obLabels).
function niceObName(o){
  const nm=String((o&&o.name)||"").trim();
  if(/&| y | i |,/.test(nm) && nm.length>16) return t("pt_ob_joint");        // varios titulares → conjunta
  if(/joint|compart|shared|conjunt/i.test(nm)) return t("pt_ob_joint");
  if(/saving|ahorro|estalvi/i.test(nm)) return t("pt_ob_saving");
  if(/current|corriente|corrent|payroll|n[oó]mina|personal|main/i.test(nm)) return t("pt_ob_current");
  if(nm) return nm.length>22 ? nm.slice(0,20)+"…" : nm;
  return o&&o.iban ? "···"+String(o.iban).slice(-4) : t("pt_ob_extra");
}
/* QUITAR UNA CUENTA DEL BANCO (30/11/2026). En la ficha solo salía «Quitar esta cuenta» en las
   cuentas con rol (Sabadell); las extra de Open Banking (Caixa, Revolut sin rol) enseñaban el aviso
   de «lo trae el banco» y no había forma de sacarlas. Y no bastaba con filtrar `obAccounts`:
   `applyBankBalances` la rehace en cada sync, así que la cuenta volvía sola. Lo mismo pasaba con una
   con rol: al quitarla, el siguiente sync la recreaba como extra. Por eso queda apuntada aquí y el
   sync la salta. Igual que en Sabadell, sus MOVIMIENTOS no se tocan (siguen en Gastos con su banco).
   Quitar el banco entero en Ajustes → Bancos borra las marcas de ese banco: reconectar empieza limpio. */
function obAccountHidden(s, o){
  const list=(s&&s.settings||{}).obHidden||[];
  if(!o||!list.length) return false;
  return list.some(function(h){
    return h && ((h.key!=null && o.key!=null && String(h.key)===String(o.key)) || (h.iban && o.iban && h.iban===o.iban));
  });
}
function hideBankAccount(s, mark){
  if(!mark||(mark.key==null&&!mark.iban)) return s;
  const prev=((s.settings||{}).obHidden)||[];
  const m={ key:mark.key!=null?String(mark.key):null, iban:mark.iban||null, ent:mark.ent||null };
  if(obAccountHidden(s, m)) return s;
  return Object.assign({},s,{settings:Object.assign({},s.settings,{obHidden:prev.concat([m])})});
}
/* LO QUE UNA CONEXIÓN APORTA HOY, CON EL MISMO NÚMERO QUE CARTERA (2/12/2026). Mis bancos sumaba
   el `value` crudo de las cuentas de «Tus cuentas», y ese `value` no es un saldo: es la BASE que
   deja el anclaje (saldo leído − neto del mes, 08 `re-ancla`), sobre la que Cartera pinta
   `saldoCuentaMostrada`. Captura suya del 2/12: Sabadell 3.626,11 € en Mis bancos y 753,67 € en
   Cartera (−2.872,44 de recibos y traspasos del mes); Trade Republic 7.080,66 € frente a 8.645,66 €.
   Las extra del banco (`obAccounts`) sí llevan el saldo tal cual, como en su fila de Cartera.
   `ins` = los insumos de `shownAcc` (07): injTR, spentByBank, paidNetByBank, roundup, monthlyInvest.
   null = el banco no tiene ninguna cuenta leída (la fila enseña «—»). */
function saldoDeBancoEnlazado(s, l, ins){
  if(!s||!l) return null;
  const nm=String(l.aspsp_name||"").toLowerCase(), ent=entFromAspsp(l.aspsp_name);
  const ob=(s.obAccounts||[]).filter(function(o){ return String(o.aspsp||"").toLowerCase()===nm; });
  // `bankUid` también: una cuenta anclada sin IBAN es igual de suya (misma regla que `bankLinkSinCuentas`).
  const own=ent ? (s.accounts||[]).filter(function(a){ return a&&a.ent===ent&&(a.bankIban||a.bankUid); }) : [];
  if(!ob.length && !own.length) return null;
  const aEur=function(v,cur){ return toEurAmt(Number(v)||0,cur||"EUR",s)||0; };
  return ob.reduce(function(t,o){ return t+aEur(o.value,o.cur); },0)
    + own.reduce(function(t,a){ return t+aEur(saldoCuentaMostrada(a, ins||{}),a.cur); },0);
}
/* ¿LE QUEDA ALGUNA CUENTA EN CARTERA A ESTA CONEXIÓN? (1/12/2026). Quitar las cuentas en Cartera
   las esconde (arriba), pero la conexión con el banco (`bank_links`, el permiso de Enable Banking)
   sigue viva, y Mis bancos la pintaba como banco activo con «—» («Quité las cuentas en cartera pero
   … aún aparecen la Caixa y Revolut»). Cierto solo si él escondió cuentas de ese banco y no queda
   ninguna a la vista: un banco recién conectado y aún sin leer no escondió nada y sigue saliendo. */
function bankLinkSinCuentas(s, l){
  if(!s||!l) return false;
  const nm=String(l.aspsp_name||"").toLowerCase(), ent=entFromAspsp(l.aspsp_name);
  const vivaOb=(s.obAccounts||[]).some(function(o){ return o && String(o.aspsp||"").toLowerCase()===nm && !obAccountHidden(s,o); });
  const vivaAcc=!!ent && (s.accounts||[]).some(function(a){ return a && a.ent===ent && (a.bankIban||a.bankUid); });
  if(vivaOb||vivaAcc) return false;
  const ocultas=((s.settings||{}).obHidden)||[];
  if(!ocultas.length) return false;
  const conId=(Array.isArray(l.accounts)?l.accounts:[]).filter(function(a){ return a && (a.uid||a.iban); });
  if(conId.length) return conId.every(function(a){ return obAccountHidden(s,{key:a.uid||a.iban, iban:a.iban||null}); });
  return !!ent && ocultas.some(function(h){ return h && h.ent===ent; });
}
function removeObAccount(s, key){
  const o=(s.obAccounts||[]).find(function(x){ return x.key===key; });
  if(!o) return s;
  const ns=Object.assign({},s,{obAccounts:(s.obAccounts||[]).filter(function(x){ return x.key!==key; })});
  return hideBankAccount(ns, {key:o.key, iban:o.iban, ent:o.ent});
}
// PROMOCIONAR una cuenta OB a cuenta CON ROL (bug pareja 2026-07-11: sus cuentas de Revolut/
// CaixaBank vivían solo en obAccounts —sin rol— y al crear un gasto fijo solo salía Trade
// Republic). Crea la cuenta manual anclada al saldo real del banco (misma fórmula «fijos» de
// applyBankBalances), la saca de obAccounts (sin doble conteo) y, si el rol pedido no es
// «fijos», re-ancla con applyAccountRole (que además garantiza UNA sola cuenta de gasto diario).
function promoteObAccount(s, totals, key, role, id){
  const o=(s.obAccounts||[]).find(function(x){ return x.key===key; });
  if(!o || !o.ent) return s;
  const now=new Date();
  const bal=toEurAmt(o.value||0, o.cur||"EUR", s);
  if(bal==null) return s;
  // Va al final: si el banco ya tiene una cuenta de recibos, el neto lo sigue cargando esa
  // (`cuentaDelNetoDeBanco`) y esta enseña su saldo tal cual (ronda 238).
  // Una de inversión no carga el neto de recibos de su banco: entra con el saldo tal cual.
  const inversion=role==="inversion";
  const lleva=!inversion&&!cuentaDelNetoDeBanco(s.accounts, o.ent);
  const base=+((bal - (lleva ? monthNetForAccount(s, o.ent, now.getFullYear(), now.getMonth()+1, now.getDate()) : 0)).toFixed(2));
  const name=((s.obLabels||{})[o.key]) || niceObName(o);
  /* Conserva la clave de orden de la fila OB: elegir un rol no debe mandar de golpe la cuenta al
     final de Cartera justo después de haberla colocado (rechazo CaixaBank 2026-09-16). */
  const acc={ id:id||uid(), ent:o.ent, name:name, value:base, role:inversion?"inversion":"fijos", spendFrom:false,
    accountOrderKey:"ob:"+o.key };
  if(o.iban) acc.bankIban=o.iban;                            // el sync del banco la re-ancla por IBAN
  else if(o.key) acc.bankUid=String(o.key);
  if(o.balanceAt) acc.balanceAt=o.balanceAt;
  // Anclada hoy con un saldo suyo: sin la hora, sus cuotas sin día irían como en la versión publicada (`cuotaSinDiaComoAntes`, 07).
  acc.anclaReglas=selloAncla(base, null, null, +now);
  if(o.stale) acc.balanceStale=true;
  let ns=Object.assign({},s,{ accounts:(s.accounts||[]).concat([acc]), obAccounts:(s.obAccounts||[]).filter(function(x){ return x.key!==key; }) });
  if(role && role!=="fijos" && !inversion) ns=applyAccountRole(ns, totals, acc.id, role);
  /* Si era la última OB, el orden mixto ya contiene toda la lista: alinear `accounts` aquí evita
     que lectores antiguos vean el orden previo hasta el siguiente arrastre. No cambia sus datos. */
  const saved=((ns.settings||{}).accountListOrder)||[];
  if(!(ns.obAccounts||[]).length && Array.isArray(saved) && saved.length){
    const rows=accountRowsInOrder(ns), keys=rows.map(function(r){ return r.key; });
    ns=conservaNetoDeBanco(ns, Object.assign({},ns,{accounts:rows.map(function(r){ return r.item; }),
      settings:Object.assign({},ns.settings,{accountListOrder:keys})}));
  }
  return ns;
}
// MULTI-CUENTA: aplica los saldos reales de TODAS las cuentas de los bancos enlazados.
// · La cuenta PRIMARIA de cada banco (la que ya tienes creada en la app) se RE-ANCLA igual que
//   editar a mano: value = saldoBanco − movimientosYaOcurridosEsteMes, para que dynBal muestre
//   HOY el saldo real y la proyección a fin de mes siga encima.
// · Las cuentas EXTRA (2ª, 3ª… de cualquier banco, o todas las de un banco sin cuenta manual)
//   van a state.obAccounts como SALDOS PUROS que suman al patrimonio, SIN tocar el motor
//   (cero riesgo de doble conteo con fijos/flows/round-up).
// · La cuenta de gasto (spendFrom / Trade Republic) NUNCA la toca el banco (fuera de Open Banking).
/* ¿EL SALDO DE ESTE BANCO LO MANDA UN PUENTE NATIVO? (2026-08-01)
   Trade Republic es el único caso: su integración propia (`06-sync-brokers.js`) re-ancla la cuenta
   TR con el `availableCash` que da el puente, y además le pone las posiciones. Desde que Enable
   Banking lista TR como ASPSP normal, TR puede llegar TAMBIÉN por Open Banking — y ahí está el
   ÚNICO choque real entre las dos integraciones: las dos escribirían el mismo `value` con fórmulas
   distintas, así que el saldo bailaría según cuál sincronizara la última. Los movimientos no
   chocan (van deduplicados por `ext_id`), y las posiciones solo las trae el puente.

   Así que no se bloquea la conexión: se reparte el trabajo. El puente nativo manda en el SALDO y
   las posiciones; Open Banking aporta los MOVIMIENTOS, que es justo lo que faltaba —las compras
   con la tarjeta de TR entrando solas en Gastos, en vez de a mano.

   Solo manda si está encendido Y ha leído el EFECTIVO hace menos de 30 días (22/12/2026). Encendido a secas es
   tocar su baldosa o tener una posición de TR: en iPhone y en la web no hay puente, y en Android sin
   conectar nunca ha leído, así que el saldo de Open Banking se tiraba y el efectivo contaba 0. Por eso
   no se mira si el puente existe sino cuándo leyó; pasado el plazo, el saldo vuelve a ser el del banco. */
function saldoLoMandaPuenteNativo(s, ent){
  // La fecha la guarda la app como `Date.now()`; `new Date` vale también para la fecha en texto.
  if(ent!=="trade_republic" || !(Date.now()-new Date(trEfectivoAt(s)).getTime()<30*86400000)) return false;
  return puenteTrEncendido(s);
}
/* CUÁNDO LEYÓ EL PUENTE EL EFECTIVO DE TR. `lastTrSync` fecha las posiciones, que pueden venir sin él: mandaba
   el puente y el saldo del banco se tiraba. `lastTrCash` (`applyTrCash`, 00) es solo del efectivo; 0 = el
   puente no lo trae. Quien aún no lo tiene viene de antes y sigue con `lastTrSync` hasta su primera lectura. */
function trEfectivoAt(s){ return s&&(s.lastTrCash!=null?s.lastTrCash:s.lastTrSync)||0; }
// Ha leído sin efectivo y nunca lo ha dado: si tampoco lo da el banco, ese saldo falta (`saldosSinLeer`).
function puenteTrSinEfectivo(s){
  return s&&s.lastTrCash===0&&puenteTrEncendido(s)&&obApunteVale(s,{aspsp:"Trade Republic",ent:"trade_republic",key:null});
}
function puenteTrEncendido(s){
  const pref=(s&&s.settings||{}).brokersOn;
  if(Array.isArray(pref)) return pref.indexOf("trade_republic")>=0;
  // Sin preferencia guardada, el chip se deduce de si hay inversiones de ese bróker (misma regla
  // que la pantalla de bancos): tener posiciones de TR ES tener el puente en marcha.
  return (s&&s.investments||[]).some(function(i){ return i && i.ent==="trade_republic"; });
}
// Función PURA: {state, changed, synced:[{ent,bal}], obAccounts:[]}.
function applyBankBalances(s, links){
  const solo=obSoloDe(links);
  if(!s || !Array.isArray(links) || !links.length) return { state:s, changed:false, synced:[], obAccounts:(s&&s.obAccounts)||[] };
  // El mismo día con el que se pinta el saldo (`ahoraDelSaldo`, 01): puede no ser hoy si otro móvil ya cerró el mes.
  const now=ahoraDelSaldo(s), cy=now.getFullYear(), cm=now.getMonth()+1, td=now.getDate();
  const accounts=(s.accounts||[]).slice();
  let changed=false; const synced=[]; const obAccts=[]; const usedPrimary={};
  /* LO QUE EL BANCO TIENE Y NUNCA HA DADO (22/12/2026). Una cuenta con uso lo lleva puesto
     (`cuentaSinLeer`); la que aún no está en la app no tenía dónde decirlo, y el patrimonio salía
     sin ella como si no existiera. Queda en `obSinSaldo` ({aspsp,ent,key}, sin importes) y se rehace
     en cada lectura igual que `obAccounts`: llega su saldo y desaparece. `key` null = el banco no ha
     dicho ni cuántas cuentas tiene. */
  const sinSaldo=[];
  const mismoBanco=function(a, b){ return String((a&&a.aspsp)||"").toLowerCase()===String((b&&b.aspsp)||"").toLowerCase(); };
  const apunta=function(lk, key, iban){
    if(obAccountHidden(s,{key:key,iban:iban||null}) || sinSaldo.some(function(p){ return mismoBanco(p,lk)&&p.key===key; })) return;
    sinSaldo.push({ aspsp:lk.aspsp||null, ent:entFromAspsp(lk.aspsp), key:key });
  };
  // Gasto del mes por banco UNA vez (misma lista que al pintar). Si se recalcula dentro del
  // bucle con `spentM` global, un segundo banco diario/ambos se come los gastos ajenos.
  const monthStart=startOfMonth(now);
  /* LA MISMA PUERTA QUE AL PINTAR, ENTERA (`expenseCountsCash`, ronda 240). Lo que aquí cuenta y
     al pintar no deja el saldo por encima del banco justo después de sincronizar. Se copiaban a
     mano las exclusiones una a una —el cargo de un recibo (12/10/2026: banco 1848 → pantalla 2000)
     y el Saveback de TR (16/11/2026)— y faltaba el POSIBLE REPETIDO: una cuenta «ambos» pintaba
     1.321,69 con el banco en 1.273,69, los 48 € de un cargo sin nombre gemelo del aviso de las
     basuras (ya pasaba en la 119). Su redondeo igual, que se estima de esta misma lista. El filtro
     de bancos de `expenseCountsCash` siempre deja pasar el de la cuenta diaria, la única que se
     ancla con el gasto del mes, así que eso no mueve nada más. */
  const monthExp=(s.expenses||[]).filter(function(e){ return parseDate(e.date)>=monthStart && expenseCountsCash(e, s); });
  const dailyAcc=(s.accounts||[]).find(function(x){ return accDaily(x); });
  const dailyEnt=dailyAcc&&dailyAcc.ent;
  const porBanco=gastoDelMesPorBanco(monthExp, dailyEnt);
  links.forEach(function(lk){
    const ent=entFromAspsp(lk && lk.aspsp), puente=saldoLoMandaPuenteNativo(s, ent);
    // Con el puente al mando, un fallo de Open Banking no dice nada de su saldo: fuera la marca que
    // arrastrara de antes. Si el puente todavía no ha dado ninguno, sigue faltando.
    if(puente) accounts.forEach(function(a,i){
      if(!a||a.ent!==ent||!a.balanceStale||cuentaSinLeer(a)) return;
      accounts[i]=Object.assign({},a); delete accounts[i].balanceStale; changed=true;
    });
    if(lk && lk.ok===false && lk.accountPhases!==1){
      // Banco que falló/caducó este sync: CONSERVA sus cuentas sincronizadas tal y como estaban,
      // marcadas rancias (stale) para que Patrimonio enseñe «caducado» en vez de esfumarlas.
      // (Bug CaixaBank 2026-07-11: al reconstruir obAccounts sin el banco caído, desaparecía.)
      const asp=String((lk&&lk.aspsp)||"").toLowerCase();
      // Salvo si ese efectivo ya está en su cuenta, puesto por el puente: es el mismo dinero y sumaba dos
      // veces mientras durara el permiso caducado. Una cuenta que aún no tiene saldo no lo sustituye.
      const yaEsta=puente&&accounts.some(function(a){ return a&&a.ent===ent&&!cuentaSinLeer(a); });
      if(!yaEsta) (s.obAccounts||[]).forEach(function(o){ if(String(o.aspsp||"").toLowerCase()===asp) obAccts.push(Object.assign({},o,{stale:true,staleKind:lk.expired?"expired":"temporary"})); });
      if(puente) return;
      (s.obSinSaldo||[]).forEach(function(p){ if(mismoBanco(p,lk)) sinSaldo.push(p); });   // lo que faltaba sigue faltando
      /* EL PRIMER INTENTO, Y NO HA CONTESTADO: falta el saldo de sus cuentas con uso o, si no hay
         ninguna, el del banco entero. Solo el primero: en un banco que ya habló, la cuenta sin rastro
         es una a mano que él no lista, y marcarla le quitaría su saldo hasta volver a teclearlo. Y un
         enlace a medio autorizar (`pending`) no llegó a conectarse: ahí no falta nada. */
      const yaHablo=sinSaldo.concat(obAccts).some(function(x){ return mismoBanco(x,lk); })
        || accounts.some(function(a){ return a&&a.ent===ent&&(a.balanceStale||a.bankIban||a.bankUid||a.balSaldo!=null); });
      if(lk.pending||yaHablo) return;
      accounts.forEach(function(a,i){
        const m=Object.assign({},a,{balanceStale:true});
        if(ent&&m.ent===ent&&cuentaSinLeer(m)){ accounts[i]=m; changed=true; }
      });
      apunta(lk, null, lk.iban);
      return;
    }
    // TR por Open Banking: su saldo ya lo pone el puente nativo. Se sale ANTES de tocar `accounts`
    // y `obAccounts` —ni re-ancla ni crea cuenta extra, que sería doble conteo en Patrimonio— y
    // sus movimientos siguen su camino, que van por `flattenBankTx`/`importObExpenses` y no por
    // aquí. Ver `saldoLoMandaPuenteNativo`.
    if(puente) return;
    // Si este banco al final no aporta NINGUNA cuenta utilizable (todas ok:false o sin saldo),
    // conserva las que ya tenía marcadas rancias, igual que un banco caído: reconstruir
    // obAccounts sin él las esfumaría en silencio (caso CaixaBank 2026-07-11, segunda variante).
    const keepStale=function(){
      const asp=String((lk&&lk.aspsp)||"").toLowerCase();
      (s.obAccounts||[]).forEach(function(o){ if(String(o.aspsp||"").toLowerCase()===asp) obAccts.push(Object.assign({},o,{stale:true,staleKind:lk&&lk.expired?"expired":"temporary"})); });
    };
    // cuentas del banco: shape nuevo (lk.accounts) o antiguo (una sola, de lk.balances)
    const accs=(Array.isArray(lk.accounts)&&lk.accounts.length)
      ? lk.accounts.filter(function(a){ return !!a; })
      : [{ uid:lk.iban||lk.aspsp, iban:lk.iban||null, name:null, balances:(lk&&lk.balances) }];
    if(!accs.length){ keepStale(); return; }
    // H2 conserva la asignación de la base (IBAN y después orden, sin heurísticas UID).
    // La disponibilidad del saldo se evalúa DESPUÉS de asignar, nunca elimina una
    // cuenta y desplaza la hermana a su principal. El legado expresa fallo con ok:false.
    const failedBalance=function(ac){return (lk.accountPhases===1 ? ac.balanceOk===false : ac.ok===false) || pickBankBalanceInfo(ac.balances).valor==null;};
    /* «DE ESTA NO HAY SALDO» NO ES «AHORA NO CONTESTA» (22/12/2026). Un banco puede listar como cuenta
       algo que nunca trae saldo (una tarjeta), y apuntarla dejaba el total a medias para siempre.
       Son los códigos de `bank-sync` en que el banco contesta y no lo da; un corte, un 429 o un 5xx
       van y vienen, y ahí sí falta. Si no ha dado ninguno, el que falla es él: faltan todas. */
    const daSaldo=accs.some(function(ac){ return !failedBalance(ac); });
    const nuncaTrae=function(ac){ return daSaldo && /^(?:invalid_response|eb_(?:400|403|404|422))$/.test(ac.balanceError||""); };
    const kept={};
    const keepFailedExtra=function(ac){
      const key=String(ac.uid||ac.iban||lk.aspsp), asp=String(lk.aspsp||"").toLowerCase();
      (s.obAccounts||[]).forEach(function(o,i){
        if(!kept[i] && String(o.aspsp||"").toLowerCase()===asp && String(o.key)===key){
          obAccts.push(Object.assign({},o,{stale:true,staleKind:lk.expired?"expired":"temporary"})); kept[i]=true;
        }
      });
      if(!nuncaTrae(ac)) apunta(lk, key, ac.iban);   // si ya estaba, vale su último saldo y el apunte cae abajo (`obApunteVale`)
    };

    if(ent==null){   // banco SIN cuenta manual en la app → TODAS sus cuentas van a obAccounts
      let pushed=0, failed=0;
      accs.forEach(function(ac){ if(failedBalance(ac)){keepFailedExtra(ac);failed++;return;} const inf=pickBankBalanceInfo(ac.balances); if(inf.valor!=null){ obAccts.push(mkObAcct(lk,ac,inf.valor,inf)); pushed++; } });
      if(!pushed && !failed) keepStale();
      return;
    }
    // hay ent conocido: re-ancla CADA cuenta MANUAL de ese banco (puede haber varias desde que
    // una cuenta OB se puede promocionar con rol, 2026-07-11): 1º casa por IBAN guardado; si no,
    // la primera cuenta del banco aún libre. Cualquier rol vale: si un banco OB es tu cuenta de
    // gasto diario (o "todo"), su saldo real también re-ancla. La TR de gasto del creador nunca
    // entra aquí porque TR no está en Open Banking (sin link posible).
    const ownerOf={};                                        // idx de accs → idx de accounts
    accounts.forEach(function(a,i){
      if(a.ent!==ent || usedPrimary[i]) return;
      let j=-1;
      if(a.bankIban) j=accs.findIndex(function(ac,k){ return ownerOf[k]==null && ac.iban && ac.iban===a.bankIban; });
      if(j<0) j=accs.findIndex(function(ac,k){ return ownerOf[k]==null; });
      if(j<0) return;
      ownerOf[j]=i; usedPrimary[i]=true;
    });
    let contributed=0, failed=0;
    accs.forEach(function(ac,k){
      if(failedBalance(ac)){
        failed++;
        if(ownerOf[k]!=null){
          accounts[ownerOf[k]]=Object.assign({},accounts[ownerOf[k]],{balanceStale:true}); changed=true;
        } else keepFailedExtra(ac);
        return;
      }
      const inf=pickBankBalanceInfo(ac.balances); const bal=inf.valor; if(bal==null) return;
      contributed++;
      if(ownerOf[k]!=null){
        const a=accounts[ownerOf[k]];
        const leidaAt = ac.balanceAt || (lk && lk.balanceAt) || null;
        const lecturaAt=Date.parse(leidaAt||"")||+now, anterior=lecturaRealCuenta(a,s);
        if(anterior&&anterior.at>lecturaAt)return;
        // re-anclaje = despejar `value` para que HOY muestre el saldo real del banco.
        // Misma fórmula que al pintar (`saldoCuentaMostrada` ↔ `valueDesdeSaldo`). Antes
        // `spentM` sumaba TODOS los bancos del mes y, con rol diario/ambos, inflaba la base
        // (padre: Revolut 26 € del banco → 455 € en pantalla; 2026-09-11).
        const role=accRole(a);
        // El neto del banco solo lo pinta la cuenta que lo carga (`cuentaDelNetoDeBanco`); las
        // demás del mismo banco enseñan su `value` y se anclan al saldo tal cual (ronda 238).
        const netoMes=llevaNetoDeBanco(accounts, a) ? monthNetForAccount(s, ent, cy, cm, td) : 0;
        let newBase;
        // Una de inversión (o el «extra» viejo) también: no lleva neto (`llevaNetoDeBanco`), base = saldo.
        if(!accDaily(a)){
          // Pintado: value + paidNet. paidNet = monthNetForAccount → base = bal − monthNet.
          newBase=+((bal - netoMes).toFixed(2));
        } else {
          const ruMv=recompensasEstimadas(s, a, monthExp, +monthStart, true).ru;
          const miMv=a.monthlyInvest||0;
          const injMv=nominaYaEntro(now)?accInject(a):0;
          newBase=valueDesdeSaldo({
            shown:bal, injTR:injMv, spentOwn:porBanco[ent]||0,
            roundup:ruMv, monthlyInvest:miMv,
            ambos:role==="ambos",
            paidNet:netoMes
          });
        }
        synced.push({ ent:ent, bal:bal, iban:ac.iban||null });
        /* ⚠ EL RASTRO SE REFRESCA AUNQUE EL IMPORTE NO CAMBIE (lo caza Cursor en la review, 11/9).
           Antes esto solo escribía si cambiaba `value` o `bankIban`. O sea que si el banco pasaba
           de mandar ITAV a mandar CLBD con el MISMO importe, el rastro se quedaba con la etiqueta
           vieja — y ese es justo el caso para el que existe el rastro: «mismo número, otra
           etiqueta». El instrumento estaba ciego a lo único que tenía que ver. */
        const rastroCambia = (inf.tipo||null)!==(a.balTipo||null) || Math.abs((a.balSaldo==null?NaN:a.balSaldo)-bal)>0.005;
        // Sin IBAN, el uid de la cuenta del banco: es lo que llevan sus movimientos (`obAcc`) y lo
        // único que deja contar la parte de una principal a medias (revisión 14/10).
        const uidCambia = !ac.iban && ac.uid!=null && a.bankUid!==String(ac.uid);
        // Y la marca de anclaje (`anclaConReglas`, 07): esta lectura ancla con las reglas de esta versión,
        // a la hora en que el servidor leyó ESTA cuenta (`balanceAt` por cuenta). Si no la trae, vale la del
        // enlace, que el servidor solo manda si leyó TODAS sus cuentas en ese momento; sin ninguna, sin hora.
        // La misma lectura aplicada otro mes ancla con el neto de ese otro mes: la marca se renueva (`cuotasSinDiaEnElSaldo`, 07).
        const d = adelantosLeidos(s, a, leidaAt), plan = d ? Object.assign({d:d}, planAnclado(s, a)) : planAnclado(s, a);
        const sinMarca = !anclaConReglas(Object.assign({}, a, { value:newBase })) || (a.anclaReglas.t||null)!==leidaAt || (a.anclaReglas.p||0)!==(plan&&plan.p||0) || (a.anclaReglas.n||0)!==(plan&&plan.n||0) || JSON.stringify(a.anclaReglas.d||null)!==JSON.stringify(d) || mkOf(new Date(a.anclaReglas.ap||0))!==mkOf(now);
        if(!(Math.abs((a.value||0)-newBase)>0.005 || (ac.iban && a.bankIban!==ac.iban) || rastroCambia || uidCambia) && sinMarca){
          // Solo falta (o cambia) la marca: se pone sin reescribir lo demás (el rastro sigue tal cual).
          accounts[ownerOf[k]]=Object.assign({}, a, { anclaReglas:selloAncla(a.value, leidaAt, plan, +now) });
          changed=true;
        } else if(Math.abs((a.value||0)-newBase)>0.005 || (ac.iban && a.bankIban!==ac.iban) || rastroCambia || uidCambia){
          /* El rastro va también aquí: la Revolut de su padre es una cuenta PRINCIPAL re-anclada,
             no una obAccount, y era justo la que le bailaba. `balSaldo` es el saldo crudo que mandó
             el banco, sin la fórmula de dynBal encima, para poder comparar manzanas con manzanas. */
          accounts[ownerOf[k]]=Object.assign({}, a, { value:newBase, bankIban:ac.iban||a.bankIban,
            balTipo:inf.tipo||null, balTipos:inf.tipos&&inf.tipos.length?inf.tipos:undefined, balSaldo:bal, anclaReglas:selloAncla(newBase, leidaAt, plan, +now) },
            uidCambia?{bankUid:String(ac.uid)}:null);
          changed=true;
        }
        accounts[ownerOf[k]]=Object.assign({},accounts[ownerOf[k]],{balSaldo:bal,leido:nuevoSaldoLeido(s,a,bal,lecturaAt,"ob")});
        changed=true;
        if(Object.prototype.hasOwnProperty.call(a,"balanceStale")){
          accounts[ownerOf[k]]=Object.assign({},accounts[ownerOf[k]]);
          delete accounts[ownerOf[k]].balanceStale;
          changed=true;
        }
      } else {
        obAccts.push(mkObAcct(lk,ac,bal,inf));
        synced.push({ ent:ent, bal:bal, iban:ac.iban||null });
      }
    });
    if(!contributed && !failed) keepStale();
  });
  /* Leído un solo banco, `obAccounts` no se rehace desde cero: las cuentas de los demás se quedan
     como estaban y en su sitio, y las del leído entran donde estaban las suyas. Igual lo que falta. */
  if(solo){
    const rep={};
    links.forEach(function(l){ rep[String((l&&l.aspsp)||"").toLowerCase()]=1; });
    const enSuSitio=function(antes, lista){
      const nuevas=lista.splice(0);
      let puestas=false;
      (antes||[]).forEach(function(o){
        const k=String(o&&o.aspsp||"").toLowerCase();
        if(!rep[k]&&!solo.set[k]) lista.push(o);
        else if(!puestas){ puestas=true; nuevas.forEach(function(x){ lista.push(x); }); }
      });
      if(!puestas) nuevas.forEach(function(x){ lista.push(x); });
    };
    enSuSitio(s.obAccounts, obAccts);
    enSuSitio(s.obSinSaldo, sinSaldo);
  }
  // Las que él quitó en la ficha no vuelven por mucho que el banco las siga mandando.
  if(((s.settings||{}).obHidden||[]).length){
    for(let i=obAccts.length-1;i>=0;i--) if(obAccountHidden(s, obAccts[i])) obAccts.splice(i,1);
  }
  const obChanged=JSON.stringify(s.obAccounts||[])!==JSON.stringify(obAccts);
  const next=Object.assign({},s,{accounts:accounts, obAccounts:obAccts});
  const faltan=sinSaldo.filter(function(p){ return obApunteVale(next, p); });
  const faltanChanged=JSON.stringify(s.obSinSaldo||[])!==JSON.stringify(faltan);
  if(faltanChanged) next.obSinSaldo=faltan;
  const hayCambio=changed||obChanged||faltanChanged;
  return { state:hayCambio?next:s, changed:hayCambio, synced:synced, obAccounts:obAccts };
}
/* ¿SIGUE FALTANDO EL SALDO DE ESTE APUNTE (`obSinSaldo`)? Se pregunta al guardarlo y otra vez al
   leerlo: un móvil con la versión de antes lee el saldo y crea la cuenta, pero no conoce el apunte y
   lo deja puesto. No vale si la cuenta ya está en la app, si él la escondió o si el saldo lo manda el
   puente de TR. */
function obApunteVale(s, p){
  if(!s||!p||saldoLoMandaPuenteNativo(s, p.ent)||obAccountHidden(s, p)) return false;
  const nm=String(p.aspsp||"").toLowerCase(), accs=s.accounts||[];
  const obs=(s.obAccounts||[]).filter(function(o){ return String((o&&o.aspsp)||"").toLowerCase()===nm; });
  // Sin clave no se sabe cuál falta: solo vale mientras de ese banco no haya ninguna, ni escondida.
  if(p.key==null) return !obs.length && !(p.ent && (accs.some(function(a){ return a&&a.ent===p.ent; })
    || ((s.settings||{}).obHidden||[]).some(function(h){ return h&&h.ent===p.ent; })));
  // Con uso, la que él subió desde el banco guarda su clave en el orden (`promoteObAccount`).
  return !obs.some(function(o){ return String(o.key)===p.key; })
    && !accs.some(function(a){ return a&&(a.bankUid===p.key||a.accountOrderKey==="ob:"+p.key); });
}
/* QUÉ SALDOS FALTAN, POR BANCO: [{ent,aspsp,n}], vacío si no falta ninguno. Junta las cuentas con uso
   sin leer, los apuntes de `obSinSaldo` y el efectivo de TR que su puente no trae. `n` = cuántas cuentas, null si el banco no lo ha dicho;
   `aspsp` es null si solo faltan cuentas con uso (no guardan el nombre del banco) y `ent` si la app no
   conoce el banco: siempre viene uno de los dos. */
function saldosSinLeer(s){
  const out=[];
  const suma=function(ent, aspsp, n){
    const x=out.find(function(o){ return ent ? o.ent===ent : (!o.ent && String(o.aspsp).toLowerCase()===String(aspsp).toLowerCase()); });
    if(!x){ out.push({ ent:ent||null, aspsp:aspsp||null, n:n }); return; }
    x.n=(x.n==null||n==null) ? null : x.n+n;
    x.aspsp=x.aspsp||aspsp||null;
  };
  ((s&&s.accounts)||[]).forEach(function(a){ if(cuentaSinLeer(a)) suma(a.ent, null, 1); });
  ((s&&s.obSinSaldo)||[]).forEach(function(p){ if(obApunteVale(s, p)) suma(p.ent, p.aspsp, p.key==null?null:1); });
  if(puenteTrSinEfectivo(s)) suma("trade_republic", null, null);
  return out;
}
/* ¿NO SE CONOCE NINGÚN SALDO? Falta alguno y no hay ni una cuenta leída o tecleada: no hay total que
   dar, tampoco con deudas o inversiones (un préstamo de 3.000 y dos cuentas sin leer pintaban
   -3.000). Con una sola conocida el total vale y se dice qué le falta. */
function ningunSaldoLeido(s){
  return saldosSinLeer(s).length>0 && !(s.obAccounts||[]).length && (s.accounts||[]).every(cuentaSinLeer);
}

/* Eventos PENDIENTES del mes que recorre `minWalk` (cargos −, entradas +), con su banco y su día.
   Es la ÚNICA lista: la usa `totals` (11: `minByBank` → píldora, «¿Te llega?» con su «¿Y si
   gasto…?», mínimo diario y `safeLiq`), así que no pueden dar veredictos opuestos sobre el mismo
   dinero (revisión t3, R3-1). `bankPendingEvents` es esa lista de un solo banco.
   Un recibo sale del recorrido solo si está pagado (`fixedPaymentState`, la regla con la que Plan
   lo pinta) Y ese pago ya está en el saldo con el que se recorre (`reciboEnElSaldo`). Si no, es
   un cargo; si su día ya pasó, de HOY (decisión del dueño 28/10/2026, B1). Pausados, fuera.
   Los pagados que aún restan llevan `sinRestar`: «¿Te llega?» los enseña en su propia fila para
   que «Tienes hoy − filas = cifra» se cumpla siempre (revisión t3, R4-1).
   Las cuotas, como Plan (`debtPaymentState`, que hoy da por pagada una vencida); una cuota SIN
   día la descuenta `planCoverState` sin fecha. Puntuales y entradas, como siempre. */
// Solo una salida real, identificada con el traspaso, puede quitar su reserva
// en una cuenta cuyo saldo ya no sigue el calendario.
function salidaTraspasoEnRecibo(s,f,y,m,today,a){
  const dd=flowDay(f,y,m); if(dd==null)return false;
  const bank=f.from||"sabadell", objetivo=Math.round(Number(f.amount)*100);
  if(!(objetivo>0))return false;
  const prevista=+new Date(y,m-1,dd), tope=+new Date(y,m-1,today,23,59,59);
  const otros=(s.flows||[]).filter(function(x){return x.kind==="transfer"&&(x.from||"sabadell")===bank&&flowOccursIn(x,m,y)&&Math.round(Number(x.amount)*100)===objetivo;});
  if(otros.length!==1)return false;
  const del=expenseDeletedSet(s), candidatos=(s.expenses||[]).filter(function(e){
    return e&&expenseBankOf(e)===bank&&e.category==="traspaso"&&Math.round(Number(e.amount)*100)===objetivo&&
      !e.possibleDup&&!e.obPending&&(!e.status||String(e.status).toUpperCase()==="BOOK")&&!expenseIsTombstoned(e,del)&&
      Math.abs(dateMs(e.date)-prevista)<=7.5*864e5&&dateMs(e.date)<=tope&&
      (traspasoPropioDerivado(e,s,true)||recNameMatch(f.name,e.merchant));
  });
  return candidatos.length===1&&cargoDentroSaldoLeido(s,a,candidatos[0]);
}
function pendingWalkEvents(state, y, m, today){
  const evs=[], leido={}, bp=fixedSaldoBp(state,y,m,today);
  const hoy=function(d){ return d!=null&&d>0&&d<today?today:(d||0); };
  const lee=function(b){
    if(!(b in leido)){
      const c=cuentaDelNetoDeBanco(state.accounts,b);
      leido[b]=c ? (lecturaDeSusRecibos(state,b)||saldoLeidoDelBanco(state,b,c)) : saldoLeidoDelBanco(state,b);
    }
    return leido[b];
  };
  (state.fixed||[]).forEach(function(e){
    const a=occAmountIn(e,m,y);
    if(!(a>0)||!occursIn(e,m,y)||fixedSinCobroIn(e,y,m)) return;
    const b=accOf(e);
    /* La lectura que vale para sus recibos es la de la cuenta que carga el neto del banco
       (`cuentaDelNetoDeBanco`), no la más vieja del banco (ronda 240, P3.3 de la revisión 238).
       Desde la 238 el `paidNet` del banco va en UNA cuenta: lo que el saldo mostrado ya resta por
       calendario (`fixedEnSaldoMostrado`) y si un cobro está dentro de lo leído dependen de cuándo se
       leyó ESA cuenta. Con la de recibos leída hoy y la de ahorro tecleada el día 1, la más vieja daba
       por restado un Teléfono sin cobrar y «¿Te llega?» salía 30 € alto; la más reciente falla al
       revés (ahorro reciente, recibos sin leer: lo resta dos veces). Sin cuenta de recibos, la de
       siempre: la más vieja, prudente (R5-2). El aviso de la víspera (11) sigue con la más vieja:
       allí la pregunta es si el TOTAL del banco está leído entero.
       Una sola fuente para «cuándo se leyó la cuenta de recibos» (integración 240): la hora con la que
       se ancló su `value` (`lecturaDeSusRecibos`, 07, la de la marca; la misma que usa el saldo para lo
       cobrado antes de su día). Solo si la marca no lo dice —a mano, el puente de TR, o un `value` que
       escribió otro cliente— el sello de esa cuenta (`saldoLeidoDelBanco` con la cuenta). */
    lee(b);
    // Pagado por otro lado: este banco ya no lo va a cobrar (misma regla que el saldo y los totales).
    if(fixedPagadoFuera(state,e,y,m,today)) return;
    const st=fixedPaymentState(state,e,y,m,today);
    // El banco cobra el recibo entero aunque lo compartas: lo de los demás llega después (SPEC §6).
    const banco=fixedCargoBanco(e,m,y), dia=hoy(dayIn(e,m,y));
    if(st.paid){
      const dentro=reciboEnElSaldo(state,e,y,m,today,leido[b],st.day,bp,st);
      /* Si lo lleva el `paidNet` de una cuenta de recibos y no una lectura del banco posterior al
         cobro, el saldo mostrado resta solo TU parte: lo que el banco cobró de más sigue sin restar
         (revisión de la 237, H1: una luz de 100 a medias daba un mínimo 50 € más alto de lo que hay). */
      const dd=Number(st.day)>0?Number(st.day):1;
      const leidoTras=leido[b]>0&&leido[b]>=new Date(y,m-1,dd+1).getTime();
      const fija=(state.accounts||[]).some(function(x){ return x&&x.ent===b&&accFixed(x); });
      const real=cuentaLecturaParaRecibos(state,b);
      const resto=!dentro?banco:!real&&fija&&!leidoTras?Math.round((banco-a)*100)/100:0;
      if(resto>0.005) evs.push({bank:b, day:dia, amt:-resto, sinRestar:true});
      return;
    }
    evs.push({bank:b, day:dia, amt:-banco});
    /* Sin cobro, sigue siendo un cargo de hoy (B1). Pero si el «Tienes hoy» de una cuenta de recibos
       ya restó tu parte por calendario (`fixedEnSaldoMostrado`), esa parte se devuelve para no restarla
       dos veces: era el «Falta 34 €» con un alquiler por transferencia que no casa (revisión de la 237,
       H2). Va el día −1, antes que todo (también de lo que no tiene día), para que no se cuele en el
       mínimo, y en su propia fila de la hoja (`yaRestado`): «Tienes hoy − filas = cifra» se sigue
       cumpliendo con el recibo en «Recibos que faltan».
       Solo con su día ya llegado o sin día: el +X compensa el cargo que se pone HOY (o el día 0 del
       que no tiene día). Con el día por venir, el cargo va en su día y el +X adelantado subía el mínimo
       de aquí a entonces; pasaba cuando el extracto (`bp`) daba por cobrado lo que `fixedPaymentState`
       no (revisión de la 237, R1). Sin día se compensan en el mismo arranque del recorrido: quitarle el
       +X lo restaba dos veces (revisión de la 240, P3-1). */
    const diaRec=dayIn(e,m,y);
    if((diaRec==null||diaRec<=today)&&fixedEnSaldoMostrado(state,e,y,m,today,leido[b],bp)) evs.push({bank:b, day:-1, amt:a, yaRestado:true});
  });
  (state.debts||[]).forEach(function(d){
    if(!debtActive(d)&&!debtUltimaViva(d,y,m)) return;
    const st=debtPaymentState(state,d,y,m,today);
    const b=d.account||"sabadell", bl=debtBalloonIn(d,y,m), real=cuentaLecturaParaRecibos(state,b);
    if(real){
      // Si el saldo procede del banco, vencer por calendario no prueba que haya salido.
      const cuota=st.paid&&Number.isFinite(st.paidAmount)&&st.paidAmount>0?st.paidAmount:debtCuotaIn(d,y,m)+bl;
      const filas=st.parcial&&st.parcial.filas|| (st.expense?[st.expense]:[]);
      let dentro=filas.reduce(function(n,x){return n+(cargoDentroSaldoLeido(state,real,x)?Number(x.amount)||0:0);},0);
      // Un pago que corresponde a una cuenta distinta no se reserva dos veces en este banco.
      if(st.paid&&st.paidBank&&st.paidBank!==b)return;
      // Un vencimiento sin dia se mantiene en espera hasta que se asigne dia o haya cargo seguro.
      if(st.day==null&&!st.expense&&!(st.parcial&&st.parcial.filas&&st.parcial.filas.length))return;
      const resta=Math.max(0,cuota-dentro);
      if(resta>0.005)evs.push({bank:b,day:hoy(st.day),amt:-resta,sinRestar:!!st.paid});
      return;
    }
    if(st.paid||st.day==null||!(Number(st.day)>0)) return;
    // Con trozos ya cobrados solo sale del banco lo que falta (`debtPaymentState`), como en Plan.
    const qf=cuotaFaltaDe(debtCuotaIn(d,y,m),st.parcial);
    if(qf>0) evs.push({bank:b, day:hoy(st.day), amt:-qf});
    if(bl>0) evs.push({bank:b, day:hoy(st.day), amt:-bl});
    // Con un trozo cobrado y su día pasado, el saldo ya la resta entera por calendario: se devuelve, como el recibo de arriba.
    const dc=debtChargeDay(d,y,m,state), l=lee(b);
    if(dc<=today&&qf+bl>0&&debtNetoDelMes(d,y,m)>0&&(state.accounts||[]).some(function(x){ return x&&x.ent===b&&accFixed(x); })&&
      !(l>=new Date(y,m-1,dc).getTime())) evs.push({bank:b, day:-1, amt:qf+bl, yaRestado:true});
  });
  (state.oneoffs||[]).forEach(function(o){ if(oneoffOccurs(o,y,m)&&(o.amount||0)!==0&&!isPaidThisMonth(o,today)) evs.push({bank:o.account||"sabadell", day:o.day||0, amt:-o.amount}); });
  // Traspasos y entradas llevan su id: «¿Te llega?» enseña (y deja editar) justo los recorridos.
  (state.flows||[]).forEach(function(f){
    if(!flowOccursIn(f,m,y))return;
    const dd=flowDay(f,y,m), tag={kind:f.kind,id:f.id,name:f.name};
    const a=f.kind==="transfer"&&cuentaLecturaParaRecibos(state,f.from||"sabadell");
    if(a){
      if(!salidaTraspasoEnRecibo(state,f,y,m,today,a))evs.push(Object.assign({bank:f.from||"sabadell",day:hoy(dd),amt:-f.amount},tag));
      return;
    }
    if(flowPaidIn(state,f,y,m,today))return;
    if(f.kind==="income") evs.push(Object.assign({bank:f.to||"sabadell", day:dd||99, amt:flowImporteEn(state,f,y,m)},tag));
    else if(f.kind==="transfer") evs.push(Object.assign({bank:f.from||"sabadell", day:dd||0, amt:-f.amount},tag));
  });
  // Lo que un traspaso deja en el banco que lo recibe (`flowAbonaEn`). Sin día, al final,
  // como las entradas: prudente. Si ese banco ya lo trae en su extracto, está en su saldo.
  (state.flows||[]).forEach(function(f){
    const to=flowOccursIn(f,m,y)?flowAbonaEn(state,f,y,m):null;
    if(!to||flowLlegoIn(state,f,y,m,today)) return;
    evs.push({bank:to, day:flowDay(f,y,m)||99, amt:f.amount, kind:"transfer", id:f.id, name:f.name});
  });
  return evs;
}
/* ¿Desde cuándo está leído DESDE FUERA el saldo de este banco? (ms; 0 = no se puede afirmar).
   Un cobro anterior a esa lectura ya está dentro del saldo, sea cual sea su prueba (revisión t3,
   R2 y R4: con Open Banking o con el puente de TR, un recibo ya cobrado se restaba otra vez).
   Cada cuenta del banco tiene su lectura y manda la MÁS VIEJA; si una cuenta no tiene ninguna,
   0 (R5-2: una lectura reciente de otra cuenta no puede meter cobros que la vieja no ha visto).
   Con `soloCuenta`, la de esa cuenta (la que carga los recibos: `pendingWalkEvents`).
   Fuentes, todas con la misma señal (una hora de lectura en la cuenta o del banco):
   - Puente nativo de Trade Republic: `applyTrCash` (00 y la tarjeta de 06) sella `saldoLeidoAt`;
     para estados anteriores al sello, la hora del efectivo (`trEfectivoAt`) si el puente manda.
   - Saldo corregido a mano (Cartera → cuenta → corregir saldo): también sella `saldoLeidoAt`.
   - Open Banking: una cuenta re-anclada por la sincronización (IBAN, uid o saldo crudo) tiene la
     hora de `obBalAt` de ese banco (la más vieja si hay varias conexiones). Sin `obBalAt` propio
     no se usa `lastBankSync`: se sella aunque ese banco no diera saldo (R5-3, prudente).
     Si manda el puente de TR, `obBalAt` NO cuenta: se sella en cada sync aunque `applyBankBalances`
     no aplique ese saldo, y daba por leídos cobros que el efectivo del puente aún no ha visto (2/12).
   - Una cuenta adoptada de Open Banking trae `balanceAt`.
   MyInvestor y los demás brókers solo leen posiciones (Inversiones), no el saldo de una cuenta.
   Tener extracto en `bankTx` NO es una lectura: el saldo puede seguir siendo el tecleado (es el
   alquiler BOOK de 750 que fija `fixed-ispaidin`). */
function saldoLeidoDelBanco(state, bank, soloCuenta){
  const ms=function(v){ const t=typeof v==="number"?v:Date.parse(v); return isFinite(t)&&t>0?t:0; };   // la del puente es un número
  let ob=0;
  const at=state.obBalAt||{};
  Object.keys(at).forEach(function(asp){ if(entFromAspsp(asp)!==bank) return; const t=ms(at[asp]); if(t&&(!ob||t<ob)) ob=t; });
  const puente=saldoLoMandaPuenteNativo(state,bank);
  const tr=puente?ms(trEfectivoAt(state)):0;
  const cuentas=soloCuenta?[soloCuenta]:(state.accounts||[]).filter(function(a){ return a&&a.ent===bank; });
  if(!cuentas.length) return 0;
  let viejo=Infinity;
  cuentas.forEach(function(a){
    // Con su sello, manda el sello: el puente puede leer las posiciones sin efectivo, y el saldo es de antes.
    const real=lecturaRealCuenta(a,state);
    if(real){viejo=Math.min(viejo,real.at);return;}
    let t=Math.max(ms(a.saldoLeidoAt)||tr, ms(a.balanceAt));
    if(!puente&&(a.bankIban||a.bankUid||a.balSaldo!=null)) t=Math.max(t,ob);
    if(t<viejo) viejo=t;
  });
  return isFinite(viejo)?viejo:0;
}
/* La hora de «Saldo actualizado» de un banco en Mis bancos (`l`, fila de bank_links). Con el
   puente de TR el saldo que se ve es el del puente, así que su hora es la de esa lectura
   (`saldoLeidoDelBanco`); la de `obBalAt` es de un saldo OB que no se aplicó y decía «hace 2 min»
   junto a un efectivo de horas antes (2/12). Sin puente, la del servidor; `last_sync` de reserva. */
function horaSaldoDeBanco(state, l){
  const ent=entFromAspsp(l&&l.aspsp_name);
  if(ent&&saldoLoMandaPuenteNativo(state,ent)){
    const ms=saldoLeidoDelBanco(state,ent);
    return ms?new Date(ms).toISOString():(trEfectivoAt(state)||null);
  }
  return (state.obBalAt||{})[l.aspsp_name]||l.last_sync||null;
}
/* ¿El pago de este recibo ya está en el saldo con el que se recorre?
   - Lo que mueve el saldo mostrado de la app (`isPaidIn` sin su calendario: marca confirmada o
     cargo enlazado con día), siempre.
   - Cualquier otra prueba (BOOK, aviso de Wallet, gasto sin enlazar), solo si el saldo se leyó de
     fuera el DÍA SIGUIENTE al pago o después (`leidoMs`). La prueba trae el día, no la hora: una
     lectura de primera hora del mismo día no incluye un cargo de la tarde (revisión t3, R5-1).
     No se puede acreditar que una lectura sea posterior a la sincronización que trajo la prueba
     (la hora de `obBalAt` es del servidor y la de `lastBankSync` del móvil), así que no hay
     excepción: lo cobrado hoy queda en «Pagado, aún sin restar del saldo» hasta mañana.
   - En un banco con cuenta de recibos, también lo que su saldo mostrado ya resta por la MISMA regla
     que `paidNet` (`fixedRestaDelSaldo`, calendario incluido). Antes aquí no contaba el calendario
     y el recibo pagado se restaba dos veces: una en «Tienes hoy» y otra en «Pagado, aún sin restar
     del saldo» (ronda 237: en una cuenta a mano sin lectura, «Falta 34 €» donde lo justo era
     616,10 €). Revierte en ese caso lo que decía la revisión t3 (R3-2/R4-2): allí se suponía que el
     saldo de una cuenta a mano no se mueve con el calendario, y sí se mueve (`value + paidNet`).
     Con lectura, al anclar se sumó el `paidNet` de ese momento: lo que el calendario ya daba por
     cobrado al leer no lo resta el saldo mostrado, así que solo cuenta si cruzó su día DESPUÉS de
     la lectura. Por eso lo cobrado hoy con la lectura de esta mañana sigue en su fila (R5-1).
   - En un banco solo de gasto diario, el cargo de Gastos que lo pagó si ya cuenta en el gastado.
   - Cobrado ANTES de su día o sin día, sin lectura posterior: el saldo mostrado aún no lo resta y
     el recorrido sí (lo fija `fixed-ispaidin`).
   `bp`: el de `fixedSaldoBp`, para no recalcularlo por recibo; `st`, el de `fixedPaymentState`.
   Dice si está, no cuánto: en un compartido el `paidNet` solo lleva tu parte (lo resuelve
   `pendingWalkEvents`, H1). */
function reciboEnElSaldo(state, e, y, m, today, leidoMs, dia, bp, st){
  const real=cuentaLecturaParaRecibos(state,accOf(e));
  if(real){
    if(st&&st.expense&&cargoDentroSaldoLeido(state,real,st.expense))return true;
    const l=lecturaRealCuenta(real,state), prueba=st&&(st.bankTx||st.proof);
    if(prueba&&prueba.date)return diaDeGasto(prueba)<dayKey(new Date(l.at));
    // Pago confirmado sin hora: solo si su dia es anterior a la lectura.
    return Number(dia)>0&&l.at>=new Date(y,m-1,Number(dia)+1).getTime();
  }
  if(e.paidYm===y*12+m) return true;
  const p=fixedPaymentProof(state,e,y,m,today);
  if(p&&p.kind==="expense"&&fixedPaymentDerivedDay(state,{proof:p})) return true;
  const d=Number(dia)>0?Number(dia):1;
  if(leidoMs>0&&leidoMs>=new Date(y,m-1,d+1).getTime()) return true;
  // Solo las cuentas de recibos llevan `paidNet` en su saldo. En un banco solo de gasto diario el
  // calendario no resta, pero el cargo de Gastos con el que se dio por pagado sí, si cuenta en el
  // gastado del mes (`expenseCountsCash`, el `spentOwn` del saldo): restarlo otra vez era el mismo
  // doble descuento.
  if(!(state.accounts||[]).some(function(a){ return a&&a.ent===accOf(e)&&accFixed(a); })){
    const x=st&&st.expense;
    return !!x&&expenseBankOf(x)===accOf(e)&&expenseCountsCash(x,state);
  }
  // La misma regla que el saldo mostrado, con la lectura del banco (`fixedEnSaldoMostrado`, 07).
  return fixedEnSaldoMostrado(state,e,y,m,today,leidoMs,bp);
}
// Los de un solo banco: la vista con la que las pruebas comprueban el recorrido de cada cuenta.
function bankPendingEvents(state, bank, y, m, today){
  return pendingWalkEvents(state,y,m,today).filter(function(ev){ return ev.bank===bank; });
}
// Recorre los eventos por día desde un saldo inicial y devuelve el punto MÍNIMO (peor momento) y el final.
/* Es la ÚNICA copia del recorrido: también la usa `totals` (11) para `minByBank`, y de ahí la
   píldora y la hoja «¿Te llega?». A igualdad de día primero sale y luego entra (SPEC Recibos §4):
   antes mandaba el orden en que estuvieran guardados, y una nómina tapaba un traspaso del mismo
   día. `shortDay` = primer día en negativo (el «antes del 22» de la hoja); null si no lo toca. */
function minWalk(startBal, evs){
  const s=(evs||[]).slice().sort(function(a,b){ return (a.day-b.day)||((a.amt<0?0:1)-(b.amt<0?0:1)); });
  let run=Number(startBal)||0, mn=run, md=0, sd=run<-0.005?0:null;
  s.forEach(function(ev){ run+=ev.amt; if(run<mn-0.005){ mn=run; md=ev.day; } if(sd==null&&run<-0.005) sd=ev.day; });
  return {min:mn, minDay:md, end:run, shortDay:sd};
}

/* ============================================================
   CAPA 3 — Conciliación: el banco confirma tus fijos (o te avisa).
   PURA y ADVISORY: NO muta gastos ni saldo (eso lo hace la Capa 2).
   Casa los movimientos reales del banco (state.bankTx) con los cargos
   modelados del mes (fixed + cuotas + puntuales) por NOMBRE y/o IMPORTE.
   ============================================================ */
// normaliza un nombre para casar ("Mamá"→"mama", "COMUNIDAD PROPIETARIOS"→tokens)
// Los mismos nombres se comparan miles de veces por pantalla: cada texto se normaliza una sola.
const REC_NORM=new Map();
function recNorm(s){
  s=String(s||"");
  let n=REC_NORM.get(s);
  if(n===undefined){
    n=s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
    if(REC_NORM.size>5000) REC_NORM.clear();
    REC_NORM.set(s,n);
  }
  return n;
}
function recTokens(s){ return recNorm(s).split(" ").filter(function(w){ return w.length>=4; }); }
// Un nombre ya normalizado, entero y por palabras completas dentro de otro. Con menos de cuatro
// letras no identifica a nadie. Una sola regla para el motor de pagos y la etiqueta del cargo.
function recFrase(n,texto){ return n.length>=4&&(" "+texto+" ").indexOf(" "+n+" ")>=0; }
// ¿comparten nombre? (uno contiene al otro, o un token ≥4 en común)
function recNameMatch(a,b){
  const na=recNorm(a), nb=recNorm(b);
  if(!na||!nb) return false;
  if(na.length>=4 && nb.indexOf(na)>=0) return true;
  if(nb.length>=4 && na.indexOf(nb)>=0) return true;
  // Una palabra de cuatro letras o más en común.
  const tb=" "+nb+" ";
  return na.split(" ").some(function(w){ return w.length>=4 && tb.indexOf(" "+w+" ")>=0; });
}
// igual importe si difiere < max(0,50€, 2%)
/* EL REDONDEO DEL BANCO (feedback 1/12/2026): la hipoteca de 660,85 se cobró en 195,00 + 465,90 (cinco
   céntimos de más) y el IBI de 166,60 a 166,61. Por importe sin nombre se exigía el céntimo, y por
   cinco céntimos ni el trozo se ataba ni el IBI se daba por pagado. Diez céntimos FIJOS y no un %: con
   el 0,1 % una cuota de 660 bailaría 66 céntimos, y eso ya no es redondeo; lo que baile más sigue
   yendo a «Para revisar» o a la ficha. */
const CENTIMOS_REDONDEO=10;
function centimosRedondeo(a,b){ return Math.abs(Math.round(Number(a)*100)-Math.round(Number(b)*100))<=CENTIMOS_REDONDEO; }
function recAmtClose(a,b){ return Math.abs(a-b) <= Math.max(0.5, 0.02*Math.max(Math.abs(a),Math.abs(b))); }
// pareja "creíble" cuando solo casa el nombre: el importe no puede ser disparatado
// (evita emparejar YouTube Premium 4,33 con un cargo genérico de 25,99 — feedback 2026-07-06)
function recSane(a,b){ return Math.abs(a-b) <= Math.max(6, 0.5*Math.max(Math.abs(a),Math.abs(b))); }
/* QUÉ DÍA FUE, EN ESPAÑA (24/12/2026). La hora se guarda en UTC: un cobro del 1/10 a las 00:15 es «2026-09-30T22:15Z», y al
   cortar el texto Suscripciones, Recibos y el Plan lo ponían en septiembre: dos cobros en un mes y octubre sin pagar. Todo lo
   que pregunte de qué día o de qué mes es un movimiento pasa por aquí, con el mes de Madrid del presupuesto (también en
   Canarias). Una fecha sin hora ya es un día y no se mueve. Las claves guardadas (`fixedPaymentIdentity`, `keyOfExpense`…)
   siguen con el corte de siempre: cambiarlas soltaría lo que ya está enlazado o borrado. */
const _diaMadridCache=new Map();
function diaMadrid(fecha){
  const s=String(fecha||""), z=s[s.length-1]==="Z";
  // Madrid va una o dos horas por delante: hasta las 22:00 UTC es el mismo día y no hace falta calcular nada.
  if(s[10]!=="T"||z&&s.slice(11,13)<"22"||!z&&!/[+-]\d\d:?\d\d$/.test(s)) return s.slice(0,10);
  const ms=Date.parse(s); if(!isFinite(ms)) return s.slice(0,10);
  // Por hora, como `gastosDia`: el día y el cambio de hora caen en hora en punto.
  const h=Math.floor(ms/36e5);
  let d=_diaMadridCache.get(h);
  if(!d){
    if(_diaMadridCache.size>20000) _diaMadridCache.clear();
    const p=madridYmdParts(ms); d=p.ym+"-"+String(p.d).padStart(2,"0"); _diaMadridCache.set(h,d);
  }
  return d;
}
// Día del mes (1-31) de un movimiento.
function recDay(ds){ const p=diaMadrid(ds).split("-"); return p.length===3?(parseInt(p[2],10)||null):null; }
// f860b: ¿el recibo o la cuota de los días 1-3 del mes siguiente ya salió a final de ESTE mes
// (último hábil, cargo adelantado)? Misma cola que `prevTail` de reconcileBank, pero exige nombre
// E importe: un cargo parecido de fin de mes no debe callar el aviso de «mañana se cobra».
// Un recibo de los días 1-3 cobra el suyo a primeros: el de la cola es el del mes siguiente.
function cobradoAdelantado(s,ent,name,amt,y,m,t,dia){
  if(!s||!(dia>=1&&dia<=3)||!(amt>0)) return false;
  const ym=y+"-"+String(m).padStart(2,"0"),desde=new Date(y,m,0).getDate()-4;
  return (s.bankTx||[]).some(function(tx){
    if(!tx||tx.ent!==ent||tx.possibleDup||String(tx.status||"").toUpperCase()!=="BOOK") return false;
    const d=recDay(tx.date);
    return String(tx.date||"").slice(0,7)===ym&&d!=null&&d>=desde&&d<=t&&recNameMatch(name,tx.merchant)&&recAmtClose(amt,Number(tx.amount));
  });
}

const REC_GRACE=3;   // días de gracia antes de avisar "aún no aparece" (cargos que se cobran tarde, p.ej. hipoteca a fin de mes)
function reconcileBank(state, y, m, today){
  const tx=(state && state.bankTx)||[];
  const res={ hasData:tx.length>0, confirmed:[], shared:[], mismatch:[], missing:[], newCharges:[], income:[], feed:[], paidAt:{}, covered:{} };
  if(!tx.length) return res;
  const ym=y+"-"+(m<10?"0":"")+m;
  // bancos OB del usuario (cuentas con rol de fijos, incluida "ambos"; el gasto de tarjeta de TR no es OB)
  const obEnts={}; (state.accounts||[]).forEach(function(a){ if(accFixed(a)) obEnts[a.ent]=true; });
  // movimientos de ESTE mes en esos bancos (convención: amount POSITIVO = gasto)
  const month=tx.filter(function(t){ return String(t.date||"").slice(0,7)===ym && obEnts[t.ent]; });
  res.feed=month.slice().sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
  // Cobertura del feed por entidad: día más antiguo que el banco ha reportado ESTE mes.
  // Si la sync está vieja/parcial y no llega hasta el día del cargo, NO afirmamos "aún no aparece"
  // (no podemos saberlo: el movimiento podría estar fuera de la ventana de datos descargada).
  const entCoverMinDay={};
  month.forEach(function(t){ const dd=recDay(t.date); if(dd==null) return; const e=t.ent; if(entCoverMinDay[e]==null || dd<entCoverMinDay[e]) entCoverMinDay[e]=dd; });
  const feedCovers=function(ent,day){ const md=entCoverMinDay[ent]; return md!=null && day>=md; };
  // cargos modelados de este mes por entidad
  const modeled=[];
  (state.fixed||[]).forEach(function(e){ const ent=accOf(e); if(!obEnts[ent]||!occursIn(e,m,y)) return; const amt=occAmountIn(e,m,y),day=dayIn(e,m,y); if(amt<=0) return; const corte=repartoCorteIn(e,y,m)&&!fixedSoloMes(e,y,m)?repartoCorteIn(e,y,m):null; modeled.push({name:e.name,amount:amt,day:day,ent:ent,id:e.id,kind:"fixed",bankAmount:corte?corte.bank:(typeof e.bankAmount==="number"?e.bankAmount:null)}); if(feedCovers(ent,day)) res.covered[e.id]=1; });
  (state.debts||[]).forEach(function(d){ const ent=d.account||"sabadell"; if(!obEnts[ent]||!debtCuentaEnMes(d,y,m)) return; const amt=debtCuotaIn(d,y,m)+debtBalloonIn(d,y,m); if(amt<=0) return; modeled.push({name:d.name||"Cuota",amount:amt,day:diaDelMes(d.day||null,y,m),ent:ent,id:d.id,kind:"debt",bankAmount:(typeof d.bankAmount==="number"?d.bankAmount:null)}); });
  (state.oneoffs||[]).forEach(function(o){ const ent=o.account||"sabadell"; if(!obEnts[ent]||!oneoffOccurs(o,y,m)||(o.amount||0)<=0) return; modeled.push({name:o.name||"Cargo",amount:o.amount,day:o.day||null,ent:ent,id:o.id,kind:"oneoff",bankAmount:(typeof o.bankAmount==="number"?o.bankAmount:null)}); });

  const debits=month.filter(function(t){ return (t.amount||0)>0; }).map(function(t){ return Object.assign({},t,{_used:false}); });
  const credits=month.filter(function(t){ return (t.amount||0)<0; });
  // Cola del MES ANTERIOR (día ≥15): cargos de primeros de mes que el banco adelanta al último
  // día hábil (hipoteca del día 1 cobrada el 30) o que pagaste antes de tiempo NO deben salir
  // como "aún no aparece" — se buscan también ahí y cuentan como confirmados.
  const prevY=(m===1)?y-1:y, prevM=(m===1)?12:m-1;
  const pym=prevY+"-"+(prevM<10?"0":"")+prevM;
  /* Para el mes EN CURSO la cola empieza donde la ventana de siempre (día 1 menos 8). Hasta el
     tramo recuperado (INC-2709-06) `bankTx` nunca traía nada anterior, así que «día ≥15» eran en
     la práctica esos 8 días; con el tramo dentro, el alquiler del 18 pasado daba por pagado el
     de este mes. Un mes ya cerrado conserva su cola desde el 15. */
  const tailDay=new Date(y,m)>Date.now() ? new Date(y,m-1,-7).getDate() : 15;   // (y,m) aún no ha terminado
  const prevTail=tx.filter(function(t){ return String(t.date||"").slice(0,7)===pym && obEnts[t.ent] && (t.amount||0)>0 && (recDay(t.date)||0)>=tailDay; })
    .map(function(t){ return Object.assign({},t); });
  // avisos que el usuario ha ocultado ("Ocultar aviso") y movimientos ignorados
  const dismissed={}; (state.bankDismissed||[]).forEach(function(k){ dismissed[k]=1; });
  res.ym=ym;

  // empareja cada cargo modelado con el mejor movimiento (nombre vale más; entre los que casan, importe cercano)
  modeled.sort(function(a,b){ return b.amount-a.amount; });
  modeled.forEach(function(mc){
    // si lo marcaste "compartido", el banco cobra el BRUTO (bankAmount); tú modelas tu parte (amount)
    const target=(typeof mc.bankAmount==="number" && mc.bankAmount>0) ? mc.bankAmount : mc.amount;
    let best=null, bestScore=-1;
    debits.forEach(function(d){
      if(d._used || d.ent!==mc.ent) return;
      const nameOk=recNameMatch(mc.name, d.merchant);
      const amtOk=recAmtClose(target, d.amount);
      // el nombre solo no basta si los importes no tienen nada que ver: mejor dejarlo sin
      // emparejar (saldrá como "no aparece"/"sin modelar") que inventar un "no cuadra" absurdo
      if(!amtOk && !(nameOk && recSane(target, d.amount))) return;
      const score=(nameOk?2:0)+(amtOk?1:0) - Math.abs(target-d.amount)/100000;
      if(score>bestScore){ bestScore=score; best=d; }
    });
    if(best){
      best._used=true;
      if(recAmtClose(target, best.amount)){
        if(mc.kind==="fixed") res.paidAt[mc.id]=recDay(best.date);
        if(typeof mc.bankAmount==="number" && Math.abs(mc.bankAmount-mc.amount)>0.005)
          res.shared.push({name:mc.name, net:mc.amount, gross:best.amount, ent:mc.ent, id:mc.id, kind:mc.kind});
        else res.confirmed.push({name:mc.name, amount:best.amount, ent:mc.ent});
      } else if(!dismissed["mm|"+mc.id+"|"+ym]) res.mismatch.push({name:mc.name, modeled:mc.amount, bank:best.amount, ent:mc.ent, id:mc.id, kind:mc.kind});
    } else {
      // ¿se cobró a FINAL del mes pasado? (último día hábil / pago adelantado) → confirmado
      const prev=prevTail.find(function(d){ return !d._used2 && d.ent===mc.ent && (recAmtClose(target,d.amount)||(recNameMatch(mc.name,d.merchant)&&recSane(target,d.amount))); });
      if(prev){ prev._used2=true; if(mc.kind==="fixed") res.paidAt[mc.id]=mc.day||1; res.confirmed.push({name:mc.name, amount:prev.amount, ent:mc.ent}); }
      else if(mc.day!=null && (today-mc.day)>=REC_GRACE && feedCovers(mc.ent, mc.day) && !dismissed["miss|"+mc.id+"|"+ym]){
        // "no aparece" solo si: (1) el día ya pasó con margen (gracia, no llora por cargos de fin de mes)
        // Y (2) el feed del banco realmente cubre ese día (si no, la sync no ha llegado: no inventamos avisos).
        res.missing.push({name:mc.name, amount:mc.amount, day:mc.day, ent:mc.ent, id:mc.id, kind:mc.kind});
      }
    }
  });
  // transferencias e ingresos modelados (flows): los reconocemos para que NO salgan como "sin modelar"
  // (nómina entrante, transfers a TR/MyInvestor…). Casan por nombre O importe; las transfers varían cada mes,
  // así que solo confirmamos su presencia (no las marcamos "no cuadra").
  const usedCredit={};
  (state.flows||[]).forEach(function(f){
    if(!flowOccursIn(f,m,y)) return;
    if(f.kind==="transfer"){
      const ent=f.from||"sabadell"; if(!obEnts[ent]) return; const amt=f.amount||0; let best=null;
      debits.forEach(function(d){ if(d._used||d.ent!==ent) return; if(recNameMatch(f.name,d.merchant)||recAmtClose(amt,d.amount)){ if(!best||Math.abs(amt-d.amount)<Math.abs(amt-best.amount)) best=d; } });
      if(best){ best._used=true; res.confirmed.push({name:f.name||"Transferencia", amount:best.amount, ent:ent}); }
    } else if(f.kind==="income"){
      const ent=f.to||"sabadell"; if(!obEnts[ent]) return; const amt=f.amount||0; let bi=-1;
      credits.forEach(function(c,ci){ if(usedCredit[ci]||c.ent!==ent) return; if(recNameMatch(f.name,c.merchant)||recAmtClose(amt,-c.amount)){ if(bi<0||Math.abs(amt-(-credits[bi].amount))>Math.abs(amt-(-c.amount))) bi=ci; } });
      if(bi>=0){ usedCredit[bi]=true; res.confirmed.push({name:f.name||"Ingreso", amount:-credits[bi].amount, ent:ent}); }
    }
  });
  // movimientos que el usuario ha decidido ignorar (doble cobro del banco, comisiones que se devuelven…)
  const dkey=function(x){ return x.id || ((x.merchant||"")+"|"+x.amount+"|"+x.date); };
  // cargos del banco que no casan con nada modelado (excluidos los ignorados)
  debits.forEach(function(d){ if(d._used) return; const x={merchant:d.merchant, amount:d.amount, date:d.date, ent:d.ent, card:!!d.card, id:d.id||null}; if(!dismissed[dkey(x)]) res.newCharges.push(x); });
  // ingresos vistos no reconocidos como nómina/transfer (informativo)
  credits.forEach(function(c,ci){ if(!usedCredit[ci]) res.income.push({merchant:c.merchant, amount:-c.amount, date:c.date, ent:c.ent}); });
  return res;
}

function categoryOfBankTx(tx){
  const m=tx.merchant||"", cat=categoryOfNewMerchant(m, true);
  // Los MCC nuevos solo completan marcas energéticas ambiguas; los anteriores no cambian.
  // Finalidad reconocida y overrides, incluso Otros, mandan antes del dato de tarjeta.
  const energyBrand=/^(repsol|cepsa|shell|bp|galp)$/;
  const mobilityMcc=tx.card && /^(5541|5542|4121)$/.test(String(tx.mcc||""));
  if((cat!=="otros" && !(cat==="transporte" && mobilityMcc && energyBrand.test(catKey(m)) && !USER_OVERRIDES[catKey(m)])) || USER_OVERRIDES[catKey(m)]==="otros") return cat;
  const note=String(tx.concept||"");
  // El concepto de una transferencia/recibo no identifica una compra de tarjeta.
  if(tx.card && (/^(movimiento|movement|transaction)?$/i.test(m.trim()) || mobilityMcc) && !/transfer|bizum|recibo|alquiler|n[oó]mina|devoluci|refund/i.test(note)){
    const c=categoryOfNewMerchant(note);
    if((c!=="otros" && !(mobilityMcc && c==="transporte" && energyBrand.test(catKey(note)) && !USER_OVERRIDES[catKey(note)])) || USER_OVERRIDES[catKey(note)]==="otros") return c;
  }
  switch(tx.mcc){
    case "5541": case "5542": return tx.card?"gasolina":cat;
    case "4121": return tx.card?"taxi":cat;
    case "5411": return "super";
    case "5462": return "pan";
    case "5812": case "5813": case "5814": return "bares";
    default:
      // Nada por nombre ni por los MCC de siempre: el motor nuevo mira su tabla de MCC y, al final,
      // las palabras. Lo enseñado como «otros» se respeta.
      if(cat!=="otros" || USER_OVERRIDES[catKey(m)]==="otros" || aprendidoPorBase(USER_OVERRIDES,m,function(v){ return v; })==="otros") return cat;
      return categoriaMotorNuevo(m, false, tx.card && tx.mcc ? String(tx.mcc) : null);
  }
}
// Aplana los movimientos enlazados conservando bancos; el diario aplica su ventana de fechas.
const obPendingResponses=new WeakMap();
/* Qué banco se pidió en una lectura de UNO solo (`bancoSoloDe`), colgado de la respuesta igual que
   `obPendingResponses`: así `flattenBankTx` y `applyBankBalances` saben que lo que no viene no se
   ha quitado, sin que cambie cómo los llama nadie. */
const obSoloResponses=new WeakMap();
function obSoloMarca(links, solo){ if(solo&&links&&typeof links==="object") obSoloResponses.set(links, solo); return links; }
function obSoloDe(links){ return (links&&typeof links==="object"&&obSoloResponses.get(links))||null; }
/* COMPRA DESDE UNA CUENTA EN OTRA MONEDA (26/12/2026). El banco da el importe en la moneda de SU
   cuenta y aquí se guardaba tal cual: 80 £ contaban como 80 €. Se pasa a euros y se deja al lado lo
   que cobró el banco (`origAmount`, con su signo, y `origCur`), como en un gasto apuntado en libras.
   Sin cambio conocido el importe es 0, que no entra en Gastos: allí se enseña con «—» y se dice por qué.
   EL EURO SE CALCULA UNA VEZ, que el cambio se mueve cada día: manda la fila guardada, luego el extracto
   anterior y luego el aviso del móvil (así casan como gemelos). Lo que una versión anterior guardó o borró
   sin convertir se queda como estaba. Y sin referencia del banco no se convierte: la identidad es entonces
   día|importe|nombre, y dos móviles con distinto cambio lo apuntarían dos veces. */
function obConversor(previous, s){
  const del=expenseDeletedSet(s)||{}, porEnt={};
  return function(x, cur){
    const n=x.amount, nombre=x.merchant||(n<0?"Ingreso":"Compra");
    if(!n||!x.id) return x;
    const filas=porEnt[x.ent]=porEnt[x.ent]||(s.expenses||[]).filter(function(e){ return e&&expenseBankOf(e)===x.ent; });
    const mismo=function(e){ return (!x.acc||!e.obAcc||e.obAcc===x.acc)&&(e.extId===x.id||String(e.date).slice(0,10)===x.date&&(e.obName!=null?e.obName:e.merchant)===nombre); };
    const igual=function(e){ return e.origCur===cur&&e.amount&&Math.abs(e.origAmount)===Math.abs(n)&&(e.amount<0)===(n<0); };
    if(filas.some(function(e){ return esFilaDeBanco(e)&&!e.origCur&&e.amount===n&&mismo(e); })||
      expenseIsTombstoned({source:"ob",date:x.date,amount:n,merchant:nombre,obName:nombre,ent:x.ent,obAcc:x.acc,extId:x.id},del)) return x;
    const ancla=filas.find(function(e){ return esFilaDeBanco(e)&&igual(e)&&mismo(e); })||
      previous.find(function(p){ return p&&p.ent===x.ent&&igual(p)&&(p.id===x.id||p.date===x.date&&p.merchant===x.merchant); })||
      filas.find(function(e){ return !esFilaDeBanco(e)&&igual(e)&&Math.abs(dateMs(e.date)-dateMs(x.date))<=DUP_DIAS_MS; });
    return Object.assign(x,{amount:(ancla?ancla.amount:toEurAmt(n,cur,s))||0,origAmount:n,origCur:cur});
  };
}
/* La moneda de una cuenta: la suya o, si no la dice, la de sus saldos cuando es una sola. "" = no se sabe
   (o «XXX», varias monedas), y entonces el importe se queda como viene. */
function obMonedaDe(a){
  const l=(a.currency?[a.currency]:(a.balances||[]).map(function(b){ return b&&b.currency; })).map(function(c){ return String(c||"").trim().toUpperCase(); });
  return l.length&&/^(?!XXX)[A-Z]{3}$/.test(l[0])&&l.every(function(c){ return c===l[0]; })?l[0]:"";
}
// `s`: el estado, para el cambio. Sin él no se convierte nada.
function flattenBankTx(links, previous, s){
  previous=Array.isArray(previous)?previous:[];
  let conv=null;
  const enEuros=function(x, cur){ return (conv=conv||obConversor(previous, s))(x, cur); };
  // Lo que se quedó sin cambio en una lectura anterior lo recibe ahora, vuelva o no en esta (`espera`).
  const esperan=[];
  if(s) previous=previous.map(function(x){
    if(!x||!x.origCur||x.amount) return x;
    const y=enEuros(Object.assign({},x,{amount:x.origAmount}),x.origCur); if(x.espera) esperan.push(y); return y;
  });
  const solo=obSoloDe(links);
  const out=[];
  const partial={}, reported={}, sealed={}, expired={};
  (links||[]).forEach(function(lk){
    const ent=entFromAspsp(lk && lk.aspsp);
    if(!ent) return;
    reported[ent]=true;
    if(lk.expired){ expired[ent]=true; return; }
    if(lk.ok===false || lk.truncated || lk.readReason || (lk.accounts||[]).some(function(a){ return a&&(a.ok===false||a.truncated||a.transactionError||a.readReason); })) partial[ent]=true;
    // El motivo del ENLACE puede ser el siguiente trozo antiguo que no entró. Si las cuentas
    // entregadas están completas, ese prefijo sí se selló:119 puede acusarlo, incluso sin ids.
    if(lk.ok!==false && lk.readReason && !lk.truncated && (lk.accounts||[]).length && lk.accounts.every(function(a){ return a&&a.ok===true&&!a.truncated&&!a.transactionError&&!a.readReason; })) sealed[ent]=true;
    // La excepción119 acusa una ventana que rebasa páginas/filas, aunque esté truncada.
    // Rechazar sus filas sin id vaciaba TR en cada pulsación; el acuse y TODAS las cuentas
    // deben acreditar ese mismo límite, nunca un corte del banco ni un enlace truncado.
    if(lk.ok===true && lk.ack && !lk.truncated && (lk.accounts||[]).length && lk.accounts.every(function(a){
      return a&&a.ok===true&&!a.transactionError&&(!a.truncated&&!a.readReason || (a.truncated&&(a.readReason==="page_limit"||a.readReason==="row_limit")));
    }) && lk.accounts.some(function(a){ return a.truncated; })) sealed[ent]=true;
    // En multicuenta el top-level solo contiene la PRIMERA cuenta compatible. Los movimientos
    // nuevos de una segunda cuenta estaban en `accounts[].transactions` y el cliente ni los
    // miraba: el banco figuraba sincronizado pero Gastos decía que no había nada nuevo.
    // Cada movimiento se queda con SU cuenta (IBAN, o el uid si el banco no da IBAN): con dos
    // cuentas en el mismo banco y una conjunta a medias, es lo que deja contar en el patrimonio
    // solo la parte de cada una (14/10/2026). El servidor ya lo mandaba; aquí se perdía.
    let txs=[], accs=[], curs=[];
    const accountTx=(lk.accounts||[]).filter(function(a){ return a&&Array.isArray(a.transactions); });
    if(accountTx.length) accountTx.forEach(function(a){
      const acc=a.iban||a.uid||null;
      // Un día sin moneda ni saldo en la respuesta no convierte la cuenta en euros: vale la de la última vez.
      const cur=s&&(obMonedaDe(a)||(!a.currency&&(previous.find(function(p){ return p&&p.origCur&&acc&&p.acc===String(acc); })||{}).origCur));
      txs=txs.concat(a.transactions); a.transactions.forEach(function(){ accs.push(acc); curs.push(cur); });
    });
    else txs=(lk.transactions||[]).slice();   // shape antiguo: una sola cuenta en top-level
    txs.forEach(function(t,i){
      if(partial[ent]&&(!t||t.amount==null||String(t.amount).trim()===""||!isFinite(Number(t.amount)))) return;
      // `note` = concepto del extracto (remittance_information): lo que hace que el histórico se
      // entienda sin abrir la app del banco (2026-07-24).
      const x={ ent:ent, id:t.ext_id||null, date:String(t.date||"").slice(0,10), amount:Number(t.amount)||0, merchant:t.merchant||"", note:t.note||"", card:!!t.card, status:t.status||"", ...(t.mcc?{mcc:t.mcc}:{}), ...(t.concept?{concept:t.concept}:{}), ...(accs[i]?{acc:String(accs[i])}:{}) };
      if(curs[i]&&curs[i]!=="EUR"){ enEuros(x,curs[i]); if(x.origCur&&!x.amount&&(lk.syncFrom<=x.date||parseDate(x.date)>=startOfMonth().getTime()-8*86400000)) x.espera=true; }
      out.push(x);
    });
  });
  if(Object.keys(partial).length||Object.keys(expired).length){
    // Una cuenta cortada no sustituye un extracto: solo añade BOOK nuevos inequívocos.
    // Un trozo antiguo ya sellado mantiene su lectura completa, aunque falle el siguiente.
    const kept=previous.filter(function(x){ return x&&!expired[x.ent]&&(partial[x.ent]||!reported[x.ent]); }), seen={}, counts={}, oldNoId={}, freshNoId={};
    const noIdKey=function(x){ const st=String(x.status||"").trim().toUpperCase(); return JSON.stringify([x.ent,String(x.date||"").slice(0,10),x.amount,x.merchant||"",!st||/book|post/i.test(st)?"BOOK":st]); };
    const clave=function(x){ return obReferenceKey(x.ent,x.id,x.amount||x.origAmount); };   // sin cambio conocido va a 0
    const today=madridYmdParts(Date.now()), todayYmd=today.y+"-"+String(today.m).padStart(2,"0")+"-"+String(today.d).padStart(2,"0"), days=[31,28,31,30,31,30,31,31,30,31,30,31];
    kept.forEach(function(x){ if(x.id) seen[clave(x)]=1; else { const k=noIdKey(x); oldNoId[k]=(oldNoId[k]||0)+1; } });
    out.forEach(function(x){ if(x.id){ const k=clave(x); counts[k]=(counts[k]||0)+1; } });
    const fresh=out.filter(function(x){
      if(!partial[x.ent]) return true;
      const p=x.date.match(/^(\d{4})-(\d{2})-(\d{2})$/), y=p&&+p[1], m=p&&+p[2], d=p&&+p[3];
      const valid=p&&y>0&&m>=1&&m<=12&&d>=1&&d<=days[m-1]+(m===2&&y%4===0&&(y%100!==0||y%400===0)?1:0);
      if(!isFinite(x.amount)||!valid||x.date>todayYmd) return false;
      // Un prefijo completo o la excepción119 acreditan multiplicidad sin id. Se conserva
      // el máximo, no la suma; las fechas futuras tampoco se admiten por este camino.
      if(sealed[x.ent]&&!x.id){ const k=noIdKey(x); freshNoId[k]=(freshNoId[k]||0)+1; return freshNoId[k]>(oldNoId[k]||0); }
      const k=clave(x);
      return typeof x.id==="string"&&x.id.trim()&&counts[k]===1&&!seen[k]&&x.status==="BOOK";
    });
    out.length=0; kept.concat(fresh).forEach(function(x){ out.push(x); });
  }
  // Leído UN solo banco (`bancoSoloDe`), los demás no vienen en la respuesta y eso no significa
  // que se hayan quitado: su extracto se queda tal cual. Sin esto, sincronizar Sabadell desde su
  // ficha vaciaba el extracto del resto (fallo 4 de la 277).
  else if(solo) previous.forEach(function(x){ if(x&&!reported[x.ent]&&!solo.ents[x.ent]) out.push(x); });
  /* SIN CAMBIO NO SE PIERDE (26/12/2026). El acuse del banco avanza aunque la compra no haya podido entrar, y
     el banco no la repite al salir de su ventana: 12 de 290 perdidas con el cambio llegando una lectura tarde.
     Lo que habría entrado en su día (`espera`) sigue en el extracto hasta que entra. No se frena el acuse: una
     moneda que el BCE no publica pararía el banco entero, también sus cuentas en euros.
     La pendiente que el banco ya no enseña, leído entero su día y su cuenta, se suelta como en euros. */
  if(esperan.length){
    const ref=function(x){ return obReferenceKey(x.ent,x.id,x.amount||x.origAmount); }, hay=new Set(out.map(ref));
    const suelta=function(x){ return obIsPending(x)&&!partial[x.ent]&&!expired[x.ent]&&(links||[]).some(function(l){ return l&&entFromAspsp(l.aspsp)===x.ent&&l.syncFrom<=x.date&&(l.accounts||[]).some(function(a){ return a&&(a.transactions||[]).length&&(!x.acc||x.acc===String(a.iban||a.uid)); }); }); };
    esperan.forEach(function(x){ if(!hay.has(ref(x))&&!suelta(x)) out.push(x); });
  }
  out.sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
  // El servidor ya acota por cuenta. Un tope GLOBAL de 150 dejaba fuera un banco entero
  // si otro tenía más actividad reciente, antes incluso de llegar a importObExpenses.
  // Guardar el array viejo (otra clave del WeakMap) retendría toda la cadena de syncs.
  obPendingResponses.set(out,{links:links||[],previous:previous.filter(function(tx){return tx&&obIsPending(tx);})});
  return out;
}

/* Un único reparto por banco e importe evita que el importador y la reconciliación gasten
   el mismo aviso dos veces. Las parejas automáticas viven en las filas, no en el registro
   acotado de decisiones: 501 parejas no deben expulsarse y recrearse en cada render. */
const gemeloCache=new WeakMap(), gemeloDatosCache=new WeakMap(), gemeloDiasCache=new Map();
// Un comercio real no identifica un gemelo por importe: el extracto de recibos perdió
// 750,50 al emparejar dos nombres distintos sin id (CI 13/10/2026). Sólo el genérico carece de identidad.
// Una fila que él marcó como aportación a meta tampoco se esconde sola: su marca se perdería de vista.
/* LA COMPRA PROGRAMADA DE TR, AVISADA Y CARGADA (#684, 04/12/2026). `ingest` apunta el aviso «Plan de
   inversión ejecutado» en Inversión con nombre fijo; el banco trae luego el cargo, a veces como
   «Movimiento» y a veces con el texto del plan («Savings plan execution …»). Ese cargo con texto también
   es la otra mitad del aviso, pero SOLO de un aviso de plan: una compra con tarjeta del mismo importe no
   se lo puede quedar (lo filtra el reparto de `reconcileGemelosAutomaticos`). Igual el cargo de MyInvestor
   (#754): la otra mitad del aviso «Compra de fondo», venga con el nombre del fondo o como «Movimiento». Y el cargo de
   TR con el CÓDIGO de comercio (#282, bar «1801086», 4,50 €): el banco a veces trae el mismo código que el aviso en
   vez de «Movimiento»; es la otra mitad SOLO de un aviso con ese mismo código (otro código es otro comercio, y
   nunca de un aviso de plan). Sin esto el gastado contaba 9 € en vez de 4,50. En línea y sin funciones
   nuevas: las dos funciones las vigila el registro de tandas (beta-sources.json). */
function gemeloBancoAutomatico(e){ return !!(e&&e.id)&&esFilaDeBanco(e)&&!e.extId&&!e.reciboId&&!e.debtId&&!e.goalId&&(sinComercioReal(e.obName!=null?e.obName:e.merchant)||(e.ent==="myinvestor"&&Number(e.amount)>0)||(e.ent==="trade_republic"&&Number(e.amount)>0&&/^\d{4,}$/.test(String(e.obName!=null?e.obName:(e.merchant||"")).trim()))||(e.ent==="trade_republic"&&Number(e.amount)>0&&/\b(?:sparplan|savings plans?|plan(?:es)? de inversi[oó]n|pla d'inversi[oó])\b/i.test(String(e.obName!=null?e.obName:(e.merchant||""))))); }
// El Saveback que avisa TR no es la otra mitad de ningún cargo: su banco trae DOS apuntes (abono y
// retirada) que se neutralizan entre ellos (`reconcileObDupes`). Esconder solo la retirada dejaría el
// abono subiendo el saldo (16/11/2026). Se mira en línea —su `obName` fijo, que solo pone `ingest`— y
// no con `recompensaDe`: esta función la vigilan entregas de beta ya cerradas que no pueden crecer.
// Un aviso ya casado a una cuota (`debtId`) SÍ empareja: excluirlo dejaba visible el «Movimiento»
// genérico del banco junto a él y el gimnasio contaba dos veces (feedback 2026-11-30). El aviso se
// queda con la cuota y el cargo del banco se esconde como cualquier gemelo; `debtPaymentState`
// toma ese cargo como prueba de pago (`gemeloBancoDeCuota`).
function gemeloAvisoAutomatico(e){ return !!(e&&e.id)&&!esFilaDeBanco(e)&&!isManualExpenseSource(e.source)&&!e.possibleDup&&!e.pending&&!e.reciboId&&!(e.category==="inversion"&&e.obName==="Saveback"); }
function gemeloDatos(e){
  if(!e) return {grupo:"",dia:NaN};
  let d=gemeloDatosCache.get(e); if(d) return d;
  const ms=Date.parse(e.date), ent=expenseBankOf(e), amount=Number(e.amount);
  if(!ent||!Number.isFinite(ms)||!Number.isFinite(amount)||!amount) d={grupo:"",dia:NaN};
  else {
    let dia=gemeloDiasCache.get(e.date);
    if(dia===undefined){const m=madridYmdParts(ms);dia=Date.parse(m.ym+"-"+String(m.d).padStart(2,"0"))/86400000;if(gemeloDiasCache.size>=1024)gemeloDiasCache.delete(gemeloDiasCache.keys().next().value);gemeloDiasCache.set(e.date,dia);}
    d={grupo:ent+"|"+Math.round(amount*100),dia:dia};
  }
  gemeloDatosCache.set(e,d); return d;
}
function gemeloCompatible(a,b,ventana){ const x=gemeloDatos(a),y=gemeloDatos(b); return !!x.grupo&&x.grupo===y.grupo&&Math.abs(x.dia-y.dia)<=ventana; }
function gemeloMismosCampos(a,b){
  return a===b||!!(a&&b&&a.id===b.id&&a.date===b.date&&a.amount===b.amount&&a.ent===b.ent&&a.source===b.source&&a.extId===b.extId&&a.obName===b.obName&&a.obOrd===b.obOrd&&a.merchant===b.merchant&&a.reciboId===b.reciboId&&a.debtId===b.debtId&&a.pending===b.pending&&a.possibleDup===b.possibleDup&&a.possibleDupOf===b.possibleDupOf&&a.autoGemelo===b.autoGemelo&&a.gemeloNuevo===b.gemeloNuevo&&a.gemeloSeparado===b.gemeloSeparado);
}
/* Flujo por DÍAS, no por cada combinación de filas. Primero llena el día exacto y después
   busca caminos alternos: un banco del 10 puede desplazar 9→9 a 9→8 para no dejar un aviso
   libre y un cargo contando doble. Miles de iguales se asignan en un solo tramo. */
function gemeloAsignar(bancos,avisos,ventana){
  const bs=new Map(),as=new Map(),flow=new Map(),usedB=new Map(),usedA=new Map();
  bancos.forEach(function(e){ const d=gemeloDatos(e).dia;if(!bs.has(d))bs.set(d,[]);bs.get(d).push(e); });
  avisos.forEach(function(e){ const d=gemeloDatos(e).dia;if(!as.has(d))as.set(d,[]);as.get(d).push(e); });
  const days=Array.from(bs.keys()).sort(function(a,b){return a-b;});
  const edge=function(b,a){return (flow.get(b)||new Map()).get(a)||0;};
  const put=function(b,a,n){if(!flow.has(b))flow.set(b,new Map());flow.get(b).set(a,edge(b,a)+n);usedB.set(b,(usedB.get(b)||0)+n);usedA.set(a,(usedA.get(a)||0)+n);};
  days.forEach(function(d){if(as.has(d))put(d,d,Math.min(bs.get(d).length,as.get(d).length));});
  for(let reach=1;reach<=ventana;reach++)days.forEach(function(root){
    while((usedB.get(root)||0)<bs.get(root).length){
      const queue=[{b:root}],seenB=new Set([root]),seenA=new Set(),parentB=new Map(),parentA=new Map();let finish=null;
      for(let qi=0;qi<queue.length&&finish===null;qi++){
        const b=queue[qi].b;
        for(let delta=0;delta<=reach&&finish===null;delta++)for(const a of delta?[b-delta,b+delta]:[b]){
          if(!as.has(a)||seenA.has(a))continue;seenA.add(a);parentA.set(a,b);
          if((usedA.get(a)||0)<as.get(a).length){finish=a;break;}
          days.forEach(function(other){if(!seenB.has(other)&&edge(other,a)>0){seenB.add(other);parentB.set(other,a);queue.push({b:other});}});
        }
      }
      if(finish===null)break;
      let n=Math.min(bs.get(root).length-(usedB.get(root)||0),as.get(finish).length-(usedA.get(finish)||0)),a=finish;
      while(parentA.get(a)!==root){const b=parentA.get(a),prevA=parentB.get(b);n=Math.min(n,edge(b,prevA));a=prevA;}
      a=finish;
      while(true){const b=parentA.get(a);put(b,a,n);if(b===root)break;const prevA=parentB.get(b);put(b,prevA,-n);a=prevA;}
    }
  });
  const result=[],offset=new Map();
  days.forEach(function(d){let bi=0;const row=flow.get(d);if(!row)return;
    Array.from(row.keys()).sort(function(a,b){return Math.abs(a-d)-Math.abs(b-d)||a-b;}).forEach(function(a){let ai=offset.get(a)||0;for(let n=edge(d,a);n>0;n--)result.push([bs.get(d)[bi++],as.get(a)[ai++]]);offset.set(a,ai);});
  });
  return result;
}
function reconcileGemelosAutomaticos(s,prev){
  s=obPendingAbsorbedState(s,prev);
  const rows=(s&&s.expenses)||[];if(!rows.length)return s;
  const cached=gemeloCache.get(rows);
  if(cached&&cached.gemelos===s.gemelos&&cached.deleted===s.deleted)return s;
  const old=prev&&gemeloCache.get(prev.expenses);
  const sameMeta=!!(old&&prev.gemelos===s.gemelos&&prev.deleted===s.deleted);
  // La lápida de verdad también sale de la absorción y del dueño del histórico, no solo
  // de `deleted`. Si esas referencias cambian, copiar el índice dejaría el emparejado
  // de una fila que ya no cuenta (07/11/2026).
  const mismaAbsorcion=!!(prev&&prev.obAbsorbedPending===s.obAbsorbedPending&&prev.obAbsorbedConfirmed===s.obAbsorbedConfirmed&&prev._historyOwner===s._historyOwner);
  // Cambiar categoría, nota o tarjeta no invalida ningún emparejado ni calcula fechas.
  if(sameMeta&&mismaAbsorcion&&rows.length===prev.expenses.length&&rows.every(function(e,i){return gemeloMismosCampos(e,prev.expenses[i]);})){
    gemeloCache.set(rows,{gemelos:s.gemelos,deleted:s.deleted,index:old.index});return s;
  }
  const prior=old&&old.index;
  const dirty=new Set(),changed=new Set(),index={ids:new Map(),groups:prior?new Map(prior.groups):new Map()};
  // Las pasadas que buscan un vínculo no pueden volver a leer las 20.000 filas: en una
  // importación sin gemelos eso solo ya pasaba de 1,2× el reparto de la 212 (07/11/2026).
  // El vínculo se anota en el mismo recorrido que arma el índice. Banco y aviso solo si
  // hay decisiones: sin ellas no hay nada que localizar.
  const gNow=s.gemelos||[],gPrev=(prev&&prev.gemelos)||[];
  const hayDecision=gNow.length>0||gPrev.length>0;
  let faltaAvisoId=false;
  if(hayDecision){
    const ver=function(list){ for(let i=0;i<list.length&&!faltaAvisoId;i++){ const g=list[i]; if(!g||!g.avisoId) faltaAvisoId=true; } };
    ver(gNow); ver(gPrev);
  }
  let porAviso=null,byBank=hayDecision?new Map():null;
  const enlazadas=[];
  const filaPorId=function(id){ if(id==null||id==="") return null; return index.ids.get(id)||index.ids.get(String(id))||null; };
  const asegurarAvisos=function(){
    if(porAviso) return porAviso;
    porAviso=new Map();
    rows.forEach(function(e){ if(!e) return; const k=gemeloAvisoKey(e); if(k&&!porAviso.has(k)) porAviso.set(k,e); });
    return porAviso;
  };
  rows.forEach(function(e){
    if(!e)return;
    index.ids.set(e.id,e);
    if(e.possibleDupOf!=null||e.autoGemelo!=null||e.gemeloSeparado!=null) enlazadas.push(e);
    if(faltaAvisoId){ if(!porAviso) porAviso=new Map(); const ak=gemeloAvisoKey(e); if(ak&&!porAviso.has(ak)) porAviso.set(ak,e); }
    if(byBank&&gemeloBancoAutomatico(e)) byBank.set((expenseBankOf(e)||"")+"|"+keyOfExpense(e),e);
    if(!prior||!gemeloMismosCampos(e,prior.ids.get(e.id))){
      changed.add(e.id);
      dirty.add(gemeloDatos(e).grupo);
      if(prior&&prior.ids.has(e.id)) dirty.add(gemeloDatos(prior.ids.get(e.id)).grupo);
    }
  });
  index.links=enlazadas;
  if(prior)prior.ids.forEach(function(e,id){if(!index.ids.has(id)){changed.add(id);dirty.add(gemeloDatos(e).grupo);}});
  function gemeloFirmaDecision(g){
    if(!g||typeof g!=="object") return "\u0000";
    return [g.avisoId||"",typeof g.aviso==="string"?g.aviso:"\u0000",typeof g.banco==="string"?g.banco:"\u0000",g.separado?1:0,g.auto?1:0,g.at||0,g.ent||"",g.bankRef||"",g.bankRefV||"",g.bankRefSign||""].join("\u0001");
  }
  function gemeloCuenta(list,firma){
    const m=new Map();
    (list||[]).forEach(function(x){ const f=firma(x); m.set(f,(m.get(f)||0)+1); });
    return m;
  }
  function gemeloCuentasIguales(a,b){
    if(a.size!==b.size) return false;
    let ok=true;
    a.forEach(function(v,k){ if(b.get(k)!==v) ok=false; });
    return ok;
  }
  // null = no se puede acotar: hay que repartir todos los grupos. Un banco con nombre
  // no entra en el mapa automático; la decisión solo aparta el aviso, y basta su grupo.
  // byBank y porAviso salen del recorrido del índice: no se vuelve a leer el histórico.
  function gemeloGruposDeDecision(g){
    if(!g||typeof g.aviso!=="string"||typeof g.banco!=="string") return null;
    let a=g.avisoId?filaPorId(g.avisoId):null;
    if(!a) a=asegurarAvisos().get(g.aviso)||null;
    if(!a) return null;
    const ga=gemeloDatos(a).grupo;
    if(!ga) return null;
    const b=byBank&&byBank.get((g.ent||expenseBankOf(a)||"")+"|"+g.banco);
    if(!b) return [ga];
    const gb=gemeloDatos(b).grupo;
    if(!gb) return null;
    return ga===gb?[ga]:[ga,gb];
  }
  function gemeloGruposDeLapida(key,rows){
    const s=String(key),seen=new Set(),out=[];
    const add=function(g){ if(g&&!seen.has(g)){ seen.add(g); out.push(g); } };
    const solo=Object.create(null); solo[s]=1;
    rows.forEach(function(e){
      if(!e||(e.amount===0&&esFilaDeBanco(e))) return;
      if(expenseIsTombstoned(e,solo)) add(gemeloDatos(e).grupo);
    });
    if(!/\|#\d+$/.test(s)){
      const m=s.match(/^(?:([^|]+)\|)?(\d{4}-\d{2}-\d{2})\|(-?[\d.]+)\|(.+)$/);
      if(m&&sinComercioReal(m[4])){
        const cents=Math.round(Number(m[3])*100),ent=m[1]||"";
        if(Number.isFinite(cents)){
          const tail="|"+cents;
          rows.forEach(function(e){
            const g=e&&gemeloDatos(e).grupo;
            if(!g||g.slice(-tail.length)!==tail) return;
            if(ent&&g.slice(0,ent.length+1)!==ent+"|") return;
            add(g);
          });
        }
      }
    }
    return out;
  }
  /* El `set` de la sync compara con el estado de ANTES de anotar los vínculos. Si además
     las notas rehacen el array, gemelos y lápidas ya no son la misma referencia y el
     índice se tiraba: otra pasada por todo el histórico (31/10/2026). El índice sigue
     valiendo. Una lápida o un id que desaparece no vive siempre en el grupo de quien
     le apunta: un manual sin banco no tiene grupo, y el banco que lo tenía de gemelo
     seguiría oculto contra una fila ya borrada (07/11/2026). Se recalienta ese grupo,
     y el otro lado de una decisión que toque un grupo ya sucio. Si una decisión no se
     localiza en las filas, se recalienta todo — el mismo resultado de hoy, no otro.
     Si la firma no cambia (una copia con el mismo contenido), no hace falta recalentar
     todo: el aviso de cada decisión cuyo cargo sí se reparte entra en el mapa, aunque
     el manual no tenga grupo. Sin eso, un aviso nuevo del mismo importe esconde el cargo
     que el cálculo completo deja contando. La separación de un par roto no entra por
     aquí: sin la misma referencia de gemelos el cálculo completo tampoco separaba. */
  function gemeloIdsDeClave(key,list){
    const solo=Object.create(null); solo[String(key)]=1; const out=[];
    (list||[]).forEach(function(e){
      if(!e||(e.amount===0&&esFilaDeBanco(e))) return;
      if(expenseIsTombstoned(e,solo)) out.push(e);
    });
    return out;
  }
  function gemeloMarcarId(e){
    if(!e||e.id==null) return;
    changed.add(e.id); const g=gemeloDatos(e).grupo; if(g) dirty.add(g);
  }
  // `deleted` no es la única lápida: la absorción y el dueño del histórico también
  // deciden qué fila cuenta. Un banco a cero ya está lápida siempre y no se atribuye
  // a cada clave.
  function gemeloMarcarLapidas(){
    if(!prev||!prior) return;
    const confirmadoIgual=prev.obAbsorbedConfirmed===s.obAbsorbedConfirmed&&prev._historyOwner===s._historyOwner;
    const clavesIguales=prev.deleted===s.deleted&&prev.obAbsorbedPending===s.obAbsorbedPending&&prev._historyOwner===s._historyOwner;
    if(confirmadoIgual&&clavesIguales) return;
    if(!confirmadoIgual){
      const da=expenseDeletedSet(prev),db=expenseDeletedSet(s);
      const mira=function(e){
        if(!e||e.id==null||(e.amount===0&&esFilaDeBanco(e))) return;
        if(!!expenseIsTombstoned(e,da)!==!!expenseIsTombstoned(e,db)) gemeloMarcarId(e);
      };
      rows.forEach(mira); prior.ids.forEach(mira);
    }
    if(clavesIguales) return;
    const ca=new Set(Object.keys(expenseDeletedSet(prev)||{})),cb=new Set(Object.keys(expenseDeletedSet(s)||{}));
    const marcar=function(key){
      gemeloIdsDeClave(key,rows).forEach(gemeloMarcarId);
      prior.ids.forEach(function(e){
        const solo=Object.create(null); solo[String(key)]=1;
        if(e&&!(e.amount===0&&esFilaDeBanco(e))&&expenseIsTombstoned(e,solo)) gemeloMarcarId(e);
      });
    };
    cb.forEach(function(k){ if(!ca.has(k)) marcar(k); });
    ca.forEach(function(k){ if(!cb.has(k)) marcar(k); });
  }
  function gemeloMarcarApuntes(){
    if(!changed.size) return;
    const mira=function(e){
      if(!e) return;
      const refs=[e.possibleDupOf,e.autoGemelo,e.gemeloSeparado];
      for(let i=0;i<refs.length;i++) if(refs[i]!=null&&(changed.has(refs[i])||changed.has(String(refs[i])))){ const g=gemeloDatos(e).grupo; if(g) dirty.add(g); return; }
    };
    // Solo filas que apuntan a alguien. Una fila suelta no puede ensuciar otro grupo.
    enlazadas.forEach(mira);
    if(prior){ if(prior.links) prior.links.forEach(mira); else prior.ids.forEach(mira); }
  }
  // Un vínculo cruza grupos. Si solo se recalienta uno, el otro lado conserva el
  // importe que el cálculo completo ya ocultó, o al revés. Sin decisiones y sin
  // vínculos no hay nada que cruzar: no se monta el mapa de bancos.
  function gemeloPropagar(){
    if(!hayDecision&&!enlazadas.length) return;
    for(let guard=0;guard<8;guard++){
      let grew=false;
      const mark=function(g){ if(g&&!dirty.has(g)){ dirty.add(g); grew=true; } };
      if(hayDecision){
        [prev&&prev.gemelos,s&&s.gemelos].forEach(function(list){
          (list||[]).forEach(function(g){
            const grupos=gemeloGruposDeDecision(g);
            if(!grupos||!grupos.some(function(k){ return dirty.has(k); })) return;
            grupos.forEach(mark);
          });
        });
      }
      enlazadas.forEach(function(e){
        const g=gemeloDatos(e).grupo;
        if(!g||!dirty.has(g)) return;
        [e.possibleDupOf,e.autoGemelo,e.gemeloSeparado].forEach(function(id){
          if(id==null) return;
          const otro=filaPorId(id);
          if(otro) mark(gemeloDatos(otro).grupo);
        });
      });
      if(!grew) return;
    }
    rows.forEach(function(e){ if(e) dirty.add(gemeloDatos(e).grupo); });
  }
  function gemeloSuciasPorDecision(dirty,rows,prev,s){
    gemeloMarcarLapidas();
    gemeloMarcarApuntes();
    gemeloPropagar();
    const firmaClave=function(k){ return String(k); };
    const ga=gemeloCuenta(prev&&prev.gemelos,gemeloFirmaDecision),gb=gemeloCuenta(s&&s.gemelos,gemeloFirmaDecision);
    const da=gemeloCuenta(prev&&prev.deleted,firmaClave),db=gemeloCuenta(s&&s.deleted,firmaClave);
    if(gemeloCuentasIguales(ga,gb)&&gemeloCuentasIguales(da,db)) return true;
    let ok=true;
    const vistas=new Set();
    const tocar=function(list){
      (list||[]).forEach(function(g){
        const f=gemeloFirmaDecision(g);
        if((ga.get(f)||0)===(gb.get(f)||0)||vistas.has(f)) return;
        vistas.add(f);
        const grupos=gemeloGruposDeDecision(g);
        if(!grupos){ ok=false; return; }
        grupos.forEach(function(k){ dirty.add(k); });
      });
    };
    tocar(prev&&prev.gemelos); tocar(s&&s.gemelos);
    if(!ok) return false;
    const vistasL=new Set();
    const tocarL=function(list){
      (list||[]).forEach(function(k){
        const f=String(k);
        if((da.get(f)||0)===(db.get(f)||0)||vistasL.has(f)) return;
        vistasL.add(f);
        gemeloGruposDeLapida(f,rows).forEach(function(g){ dirty.add(g); });
      });
    };
    tocarL(prev&&prev.deleted); tocarL(s&&s.deleted);
    return true;
  }

  // La sync de cada importación entra con la misma referencia de gemelos y de
  // lápidas (sameMeta): el marcado de apuntes tiene que correr igual, no solo cuando
  // cambia una decisión. Recalentar todo queda para la decisión que no se localiza.
  if(prior){
    const acotado=gemeloSuciasPorDecision(dirty,rows,prev,s);
    if(!sameMeta&&!acotado) rows.forEach(function(e){ if(e) dirty.add(gemeloDatos(e).grupo); });
  }
  dirty.forEach(function(k){index.groups.set(k,[]);});
  rows.forEach(function(e){if(e&&dirty.has(gemeloDatos(e).grupo))index.groups.get(gemeloDatos(e).grupo).push(e);});
  if(prior&&sameMeta){
    const split=new Map();let decisions=s.gemelos;
    prior.ids.forEach(function(b){
      if(!b.autoGemelo)return;
      const a=prior.ids.get(b.autoGemelo),n=index.ids.get(b.autoGemelo),live=index.ids.get(b.id);
      if(!a||!n||!live||a.amount===n.amount&&expenseBankOf(a)===expenseBankOf(n)&&gemeloCompatible(n,live,1))return;
      const g=Object.assign(gemeloDe(a,b),{auto:true,ent:expenseBankOf(b),separado:true,at:Date.now()});
      decisions=pushGemelos(decisions,[g]);const row=Object.assign({},live,{gemeloSeparado:a.id});delete row.autoGemelo;delete row.possibleDup;delete row.possibleDupOf;split.set(b.id,row);
    });
    if(split.size)return reconcileGemelosAutomaticos(Object.assign({},s,{gemelos:decisions,expenses:rows.map(function(e){return split.get(e.id)||e;})}));
  }
  const workRows=[];dirty.forEach(function(k){const g=index.groups.get(k);if(g)workRows.push.apply(workRows,g);});
  // El manual sin banco no entra en ningún grupo. Si el banco sucio le apunta, tiene
  // que estar en el mapa o el reparto parcial lo sustituye por el aviso del grupo.
  // Y si ya no le apunta —se quitó el #dup, «no es el mismo», y la decisión se copió
  // con el mismo contenido— el aviso sigue fuera. El parcial no ve la decisión, empareja
  // el cargo con el aviso nuevo y el total baja ese importe. El cálculo completo, que sí
  // tiene el manual, lo deja contando (07/11/2026).
  const visto=new Set(); workRows.forEach(function(e){ if(e&&e.id!=null) visto.add(e.id); });
  const extras=[];
  workRows.forEach(function(e){
    if(!e) return;
    [e.possibleDupOf,e.autoGemelo,e.gemeloSeparado].forEach(function(id){
      if(id==null||visto.has(id)) return;
      const t=index.ids.get(id); if(!t||visto.has(t.id)) return;
      visto.add(t.id); extras.push(t);
    });
  });
  // Sin decisiones no hay nada que rescatar: montar el mapa recorrería el histórico
  // en cada importación (el umbral de ob-iguales-ordinal, 07/11/2026).
  if((s.gemelos||[]).length){
    const bancosEnJuego=new Map();
    const anotarBanco=function(e){ if(gemeloBancoAutomatico(e)) bancosEnJuego.set((expenseBankOf(e)||"")+"|"+keyOfExpense(e),e); };
    workRows.forEach(anotarBanco); extras.forEach(anotarBanco);
    const avisoDeDecision=function(g){
      if(g.avisoId){ const hit=filaPorId(g.avisoId); if(hit) return hit; }
      return asegurarAvisos().get(g.aviso)||null;
    };
    s.gemelos.forEach(function(g){
      if(!g||typeof g.aviso!=="string"||typeof g.banco!=="string") return;
      const a=avisoDeDecision(g); if(!a||a.id==null||visto.has(a.id)) return;
      if(!bancosEnJuego.get((g.ent||expenseBankOf(a)||"")+"|"+g.banco)) return;
      visto.add(a.id); extras.push(a);
    });
  }
  const ids={},porClave={},bancos={},groups=new Map(),used=new Set(),occupied=new Set(),destinos=new Map();
  const deleted=expenseDeletedSet(s),prevIds=new Set((prev&&prev.expenses||[]).map(function(e){return e.id;}));
  workRows.concat(extras).forEach(function(e){
    if(!e||expenseIsTombstoned(e,deleted))return;ids[e.id]=e;porClave[gemeloAvisoKey(e)]=e;
    if(gemeloBancoAutomatico(e))bancos[expenseBankOf(e)+"|"+keyOfExpense(e)]=e;
    const d=gemeloDatos(e);if(!d.grupo||!dirty.has(d.grupo))return;if(!groups.has(d.grupo))groups.set(d.grupo,[]);groups.get(d.grupo).push(e);
  });
  let gemelos=s.gemelos||[];
  const reserve=function(b,a,auto){if(occupied.has(b.id)||used.has(a.id))return false;used.add(a.id);occupied.add(b.id);destinos.set(b.id,{id:a.id,auto:auto});return true;};
  gemelos.slice().sort(function(a,b){return (b.at||0)-(a.at||0)||Number(!!b.separado)-Number(!!a.separado);}).forEach(function(g){
    const a=g.avisoId?ids[g.avisoId]:porClave[g.aviso],b=bancos[(g.ent||expenseBankOf(a)||"")+"|"+g.banco];
    if(!b){if(a)used.add(a.id);return;}
    if(occupied.has(b.id))return;
    // Una reunión explícita tiene hora propia; la marca de la tabla puede ir por detrás.
    // La decisión ganadora no depende de que su PATCH de #dup ya haya llegado.
    if(g.separado||b.gemeloSeparado&&!(g.auto&&g.at>1)){occupied.add(b.id);destinos.set(b.id,null);if(a)used.add(a.id);return;}
    if(!a)return;
    // #dup retirado en una versión antigua es una decisión humana, aunque app_state traiga
    // todavía el vínculo anterior o haya perdido los campos nuevos al pasar por esa versión.
    if(!b.possibleDup&&!b.gemeloNuevo&&!(g.auto&&g.at>1)){occupied.add(b.id);used.add(a.id);return;}
    if(isManualExpenseSource(a.source)){reserve(b,a,false);return;}
    if(gemeloAvisoAutomatico(a)&&gemeloCompatible(a,b,3)&&!reserve(b,a,gemeloCompatible(a,b,1)))destinos.set(b.id,null);
  });
  // Los pares ya acreditados no saltan de aviso cuando llega un segundo pago al día siguiente.
  workRows.forEach(function(b){const a=ids[b.autoGemelo||b.possibleDupOf];if(!gemeloBancoAutomatico(b)||!a||occupied.has(b.id))return;
    if(b.gemeloSeparado){occupied.add(b.id);used.add(a.id);destinos.set(b.id,null);return;}
    if(b.possibleDup&&gemeloAvisoAutomatico(a)&&gemeloCompatible(a,b,3))reserve(b,a,gemeloCompatible(a,b,1));
    else if(b.possibleDup&&isManualExpenseSource(a.source))reserve(b,a,false);
  });
  // Las lápidas antiguas no guardan id de aviso. Se reserva la misma primera coincidencia
  // que saltaba el importador anterior; jamás se utiliza para ocultar el ordinal siguiente.
  (s.deleted||[]).forEach(function(key){
    if(gemelos.some(function(g){return g.banco===key;}))return;
    const m=String(key).match(/^(?:([^|]+)\|)?(\d{4}-\d{2}-\d{2})\|(-?[\d.]+)\|(.+)$/);
    if(!m||/\|#\d+$/.test(key)||!sinComercioReal(m[4]))return;
    const ent=m[1],amount=Number(m[3]);
    groups.forEach(function(group){const a=group.find(function(e){return gemeloAvisoAutomatico(e)&&!used.has(e.id)&&(!ent||expenseBankOf(e)===ent)&&Math.round(e.amount*100)===Math.round(amount*100)&&Math.abs(dateMs(e.date)-Date.parse(m[2]+"T12:00:00Z"))<=DUP_DIAS_MS;});if(a)used.add(a.id);});
  });
  groups.forEach(function(group){
    const notices=group.filter(function(e){return gemeloAvisoAutomatico(e)&&!used.has(e.id);});
    // La revisión contra manuales no puede saltar a un aviso por el orden del extracto.
    // Sin candidato manual, el ingreso genérico histórico conserva su emparejado de siempre.
    const manuales=group.filter(function(m){return isManualExpenseSource(m.source)&&m.category==="ingreso"&&!m.possibleDup&&!m.pending&&!m.reciboId&&!m.debtId;});
    const hayPlan=notices.some(function(a){const n=String(a.obName!=null?a.obName:(a.merchant||"")).trim();return a.category==="inversion"&&(n==="Plan de inversión"||n==="Compra de fondo");});
    const banks=group.filter(function(e){const n=String(e.obName!=null?e.obName:(e.merchant||"")).trim();return gemeloBancoAutomatico(e)&&(sinComercioReal(n)||(/^\d{4,}$/.test(n)?notices.some(function(a){return String(a.obName!=null?a.obName:(a.merchant||"")).trim()===n;}):hayPlan))&&!occupied.has(e.id)&&!(e.amount<0&&e.possibleDup&&!e.possibleDupOf&&manuales.some(function(m){return Math.abs(dateMs(e.date)-dateMs(m.date))<=DUP_DIAS_MS;}));});
    // Un histórico sin #dup puede contener «son distintos» de 117. Solo una notificación
    // NUEVA permite emparejar un banco sin pregunta; abrir una cartera nunca revoca esa respuesta.
    const normal=banks.filter(function(e){return !e.possibleDup&&!e.gemeloNuevo&&!e.autoGemelo;});
    const historical=notices.filter(function(e){return !prev||prevIds.has(e.id);});
    gemeloAsignar(normal,historical,3).forEach(function(pair){occupied.add(pair[0].id);used.add(pair[1].id);});
    const eligible=banks.filter(function(e){return !occupied.has(e.id)&&!e.gemeloSeparado;});
    const available=notices.filter(function(e){return !used.has(e.id);});
    gemeloAsignar(eligible,available,3).forEach(function(pair){reserve(pair[0],pair[1],gemeloCompatible(pair[0],pair[1],1));});
  });
  let expenses=rows;
  rows.forEach(function(e,i){
    if(!e||!dirty.has(gemeloDatos(e).grupo))return;const target=destinos.get(e.id),has=destinos.has(e.id);
    if(!has&&!e.autoGemelo&&!e.gemeloNuevo&&!e.gemeloSeparado)return;
    const id=target&&target.id,auto=target&&target.auto?id:undefined;
    if(!!e.possibleDup===!!id&&(e.possibleDupOf||undefined)===(id||undefined)&&(e.autoGemelo||undefined)===auto&&!e.gemeloNuevo)return;
    const n=Object.assign({},e);delete n.gemeloNuevo;
    if(id){n.possibleDup=true;n.possibleDupOf=id;delete n.gemeloSeparado;if(auto)n.autoGemelo=id;else delete n.autoGemelo;}
    else {delete n.possibleDup;delete n.possibleDupOf;delete n.autoGemelo;}
    if(expenses===rows)expenses=rows.slice();expenses[i]=n;
  });
  const out=expenses===rows?s:Object.assign({},s,{expenses:expenses});
  if(expenses!==rows){
    const pos=new Map();
    for(let i=0;i<enlazadas.length;i++){ const e=enlazadas[i]; if(e&&e.id!=null) pos.set(e.id,i); }
    let hueco=false;
    expenses.forEach(function(e){
      if(!e) return;
      if(index.ids.get(e.id)!==e) index.ids.set(e.id,e);
      if(e.id==null) return;
      const linked=e.possibleDupOf!=null||e.autoGemelo!=null||e.gemeloSeparado!=null;
      const at=pos.get(e.id);
      if(at!=null){ if(linked) enlazadas[at]=e; else { enlazadas[at]=null; hueco=true; } }
      else if(linked) enlazadas.push(e);
    });
    index.links=hueco?enlazadas.filter(Boolean):enlazadas;
  }
  dirty.forEach(function(k){index.groups.set(k,index.groups.get(k).map(function(e){return index.ids.get(e.id);}));});
  gemeloCache.set(out.expenses,{gemelos:out.gemelos,deleted:out.deleted,index:index});return out;
}
function gemeloAutomaticoDe(s,e){
  if(!e)return null;
  const b=(s.expenses||[]).find(function(x){return x.autoGemelo===e.id&&x.possibleDup&&!x.gemeloSeparado;});
  if(!b)return null;
  const decision=(s.gemelos||[]).find(function(g){return g.banco===keyOfExpense(b)&&(g.avisoId===e.id||g.aviso===gemeloAvisoKey(e));});
  if(decision&&decision.separado)return null;
  return Object.assign(gemeloDe(e,b),{auto:true,ent:expenseBankOf(b),at:decision&&decision.at||1});
}
function separarGemeloAutomatico(s,id,ahora){
  const e=(s.expenses||[]).find(function(x){return x.id===id;}),g=gemeloAutomaticoDe(s,e);if(!g)return s;
  const decision=Object.assign({},g,{separado:true,at:Math.max(ahora||Date.now(),(g.at||0)+1)});
  const expenses=s.expenses.map(function(b){if(b.autoGemelo!==id)return b;const n=Object.assign({},b,{gemeloSeparado:id});delete n.autoGemelo;delete n.possibleDup;delete n.possibleDupOf;return n;});
  return reconcileGemelosAutomaticos(Object.assign({},s,{expenses:expenses,gemelos:pushGemelos(s.gemelos,[decision])}),s);
}
function unirGemeloAutomatico(s,id,ahora){
  const a=(s.expenses||[]).find(function(e){return e.id===id;});if(!a)return s;
  const decisions=(s.gemelos||[]).filter(function(g){return g.separado&&(g.avisoId===id||g.aviso===gemeloAvisoKey(a));}).sort(function(a,b){return (b.at||0)-(a.at||0);});
  const g=decisions[0],b=(s.expenses||[]).find(function(e){return e.gemeloSeparado===id||g&&keyOfExpense(e)===g.banco&&expenseBankOf(e)===(g.ent||expenseBankOf(a));});
  if(!b||!gemeloBancoAutomatico(b)||!gemeloAvisoAutomatico(a)||!gemeloCompatible(a,b,1))return s;
  const decision=Object.assign(gemeloDe(a,b),{auto:true,ent:expenseBankOf(b),at:Math.max(ahora||Date.now(),(g&&g.at||0)+1)});
  const expenses=s.expenses.map(function(e){if(e.id!==b.id)return e;const n=Object.assign({},e,{possibleDup:true,possibleDupOf:id,autoGemelo:id});delete n.gemeloSeparado;return n;});
  return reconcileGemelosAutomaticos(Object.assign({},s,{expenses:expenses,gemelos:pushGemelos(s.gemelos,[decision])}));
}
function gemeloSeparadoDe(s,e){
  if(!e)return null;
  return (s.expenses||[]).find(function(b){return gemeloBancoAutomatico(b)&&!b.possibleDup&&gemeloCompatible(e,b,1)&&(b.gemeloSeparado===e.id||(s.gemelos||[]).some(function(g){return g.separado&&g.banco===keyOfExpense(b)&&(g.avisoId===e.id||g.aviso===gemeloAvisoKey(e));}));})||null;
}
function gemelosCambiosNube(s,incoming){
  const local=new Map(),out=[];
  (s.expenses||[]).forEach(function(e){if(gemeloBancoAutomatico(e))local.set(expenseBankOf(e)+"|"+keyOfExpense(e),e);});
  (incoming||[]).forEach(function(e){const l=local.get(expenseBankOf(e)+"|"+keyOfExpense(e));if(!gemeloBancoAutomatico(e)||!l)return;
    if(l.autoGemelo&&!e.possibleDup)out.push({expense:e,dup:true});
    else if(l.gemeloSeparado&&e.possibleDup)out.push({expense:e,dup:false});
  });return out;
}

/* GASTO VARIABLE VÍA OPEN BANKING (2026-08-05): entra TODO de CUALQUIER banco sincronizado
   (gastos e ingresos), estilo extracto de banca. Lo que RESTA del presupuesto y del saldo de
   gasto diario es solo lo de `expenseBankEnts` (cuenta diaria + extras marcados). El resto se
   apunta igual pero con `budgetSkip:true` → se ve en Gastos con marca «no afecta».

   TAMBIÉN el cargo de un recibo o un puntual del Plan (12/10/2026, decisión suya: «yo solo
   quiero que salga todo en gastos… si sale en recibos pero no en gastos la gente se rallará»).
   Antes se tiraba cualquier cargo de nombre e importe PARECIDOS a un recibo, para no contarlo
   dos veces, y un adeudo real no constaba en ningún sitio si el recibo no llegaba a acreditarse.
   Ahora entra, y lleva `reciboId` EXACTAMENTE lo que antes se tiraba: así ninguna cifra cambia
   respecto a descartarlo (lo fija `tests/recibo-invariante`). Este cambio es de lo que se ve.

   LA MARCA SE QUEDA, y ahí sí cambia una cifra, a propósito (decisión del 12/10/2026 tras medir
   1.500 extractos). Antes cada sync volvía a juzgar el cargo desde cero: el seguro anual o el
   puntual cobrado a fin de mes se tiraba en su mes y al siguiente, cuando el recibo ya no tocaba,
   el mismo cargo entraba como una compra; y al subir el importe de un recibo, el cargo viejo
   dejaba de casar y entraba al resincronizar. Ahora la fila ya está en la lista con su marca y
   no se vuelve a juzgar: en esos casos el gastado es MENOR que antes (26 de 1.500, nunca mayor),
   porque el cargo sigue siendo el de su recibo. Dentro del mes no cambia nada.

   INGRESOS: de cualquier banco (para «Mi ciclo»). Idempotente por ext_id + dedup.
   Los vínculos aviso↔apunte que deja (`possibleDupOf`) los recoge el llamador con
   `gemelosDeImportacion` y los guarda en `state.gemelos` (12/10/2026). */
/* La referencia cambia al contabilizar en algunos bancos. La ausencia solo vale en una
   respuesta completa que cubra aquel día; un tramo cortado no demuestra que el pendiente
   desapareciera. Se conserva su fila e identidad local, sin mutar el estado del updater. */
function obPendingGroup(e){ return (expenseBankOf(e)||e.ent||"")+"|"+String(e.date).slice(0,10)+"|"+Math.round(Number(e.amount)*100)+"|"+(e.obName!=null?e.obName:e.merchant||""); }
function obIsPending(tx){ return String(tx.status||"").trim().toUpperCase()==="PDNG"; }
function obIsBooked(tx){ return String(tx.status||"").trim().toUpperCase()==="BOOK"; }
function obCoveredPending(txs, expenses){
  const groups=new Map(), covered=new Set();
  (txs||[]).forEach(function(tx){
    if(!tx.id||!(tx.amount>0))return;
    const key=obPendingGroup(tx);let g=groups.get(key);
    if(!g){g={book:new Set(),pending:new Set()};groups.set(key,g);}
    if(obIsBooked(tx))g.book.add(String(tx.id));
    if(obIsPending(tx)){g.pending.add(String(tx.id));if(tx.espera)g.espera=true;}
  });
  // La que esperaba su cambio pudo cobrarse con otra referencia en el otro móvil: ese cobro ya apuntado la cubre
  // (26/12/2026). El que nombra a su pendiente, o la propia pendiente, solo se cubren a sí mismos.
  (expenses||[]).forEach(function(e){
    const g=e&&esFilaDeBanco(e)&&e.extId&&groups.get(obPendingGroup(e)), id=e&&String(e.obPendingRef||e.extId);
    if(g&&g.espera&&(g.pending.has(id)||!e.obPending&&!e.obPendingRef))g.book.add(id);
  });
  groups.forEach(function(g,key){
    let n=g.book.size;
    g.pending.forEach(function(id){if(g.book.has(id)){covered.add(key+"|"+id);n--;}});
    Array.from(g.pending).sort().forEach(function(id){if(!g.book.has(id)&&n>0){covered.add(key+"|"+id);n--;}});
  });
  return covered;
}
/* LA RETENCIÓN QUE SE SUELTA, O QUE SE COBRA POR OTRO IMPORTE, DÍA O NOMBRE (26/12/2026). El banco deja de
   enseñar el pendiente y no hay cobro igual que lo adopte: la fila seguía contando para siempre, sola o
   sumada al cobro de verdad. Con una respuesta completa que cubre su día se esconde: la fila se queda aquí
   con su categoría y su nota, tapada por una lápida de SU id y de la referencia que tenía. Hay bancos que
   dejan de enseñarla un día y la confirman al siguiente: ese cobro la adopta, cambia la referencia y vuelve a
   contar tal como él la dejó. Nunca por día, importe y nombre: taparía otra compra igual.
   SE QUEDA TAMBIÉN EN LA NUBE HASTA PASADO SU MES (27/12/2026). El `value` se ancló con ella restando y así lo pintan los móviles que la
   tienen; borrada de la tabla, el que no llegó a verla y el recién instalado enseñaban de más justo ese importe hasta leer el banco.
   `ret`: del (lápidas), fuera, vuelve y fin (clave → fila, lo que decide esta pasada). */
function obRetiradaKey(e){ return "expense-id|"+e.id+"|"+e.extId; }
function obAplicaRetiradas(s,ret,at){
  let out=s;
  ret.fuera.forEach(function(e,k){ out=Object.assign({},out,lapidaPon(out,k,at)); });
  ret.vuelve.forEach(function(e,k){ out=Object.assign({},out,lapidaLevanta(out,k,at)); });
  // Sin uuid el borrado iría por día, importe y nombre, y se llevaría la otra igual.
  ret.fin.forEach(function(e,k){
    if(cloud.enabled()&&isExpenseUuid(e.id)) out=Object.assign({},out,{borradosPend:borradosPendPon(out.borradosPend,[Object.assign(borradoPendiente(s,e),{lapida:k})])});
  });
  return out;
}
function obReconcilePending(expenses,txs,links,ret){
  const response=obPendingResponses.get(txs)||{};
  links=links||response.links||[];
  const refs=new Map(), prior=new Map(), fresh=new Set(), books=new Map(), sinCobrar=new Map(), del=ret&&ret.del||{}, used=new Set(), existing=new Map(), unclaimed=new Set(), removed=new Set(), coveredBooks=new Set();
  (response.previous||[]).forEach(function(tx){if(tx.id&&obIsPending(tx))prior.set(obReferenceKey(tx.ent,tx.id,tx.amount),tx);});
  (expenses||[]).forEach(function(e){if(e&&esFilaDeBanco(e)&&e.extId){const k=obReferenceKey(expenseBankOf(e),e.extId,e.amount);used.add(k);existing.set(k,e);if(!e.obPending&&!e.obPendingRef&&!prior.has(k)&&(!response.expenseIds||response.expenseIds.has(e.id)))unclaimed.add(k);}});
  (txs||[]).forEach(function(tx){
    if(!tx.id||!(tx.amount>0))return;
    const k=obReferenceKey(tx.ent,tx.id,tx.amount), old=refs.get(k);if(!old||obIsBooked(tx))refs.set(k,tx);
    const group=obPendingGroup(tx), by=obIsBooked(tx)?books:sinCobrar;if(!by.has(group))by.set(group,new Map());by.get(group).set(String(tx.id),tx);
  });
  links.forEach(function(l){
    const ent=entFromAspsp(l&&l.aspsp);if(!ent)return;
    const accounts=(l.accounts||[]).filter(function(a){return a&&Array.isArray(a.transactions);});
    (accounts.length?accounts.reduce(function(a,b){return a.concat(b.transactions);},[]):l.transactions||[]).forEach(function(t){if(t.ext_id)fresh.add(obReferenceKey(ent,t.ext_id,t.amount));});
  });
  const covered=function(e){const bank=expenseBankOf(e),day=String(e.date).slice(0,10);return links.some(function(l){
    return l&&entFromAspsp(l.aspsp)===bank&&l.syncFrom&&l.syncFrom<=day&&!l.expired&&l.ok!==false&&!l.truncated&&!l.readReason&&!(l.accounts||[]).some(function(a){return !a||a.ok===false||a.truncated||a.transactionError||a.readReason;});
  });};
  // Un banco que contesta vacío, o sin la cuenta de esa compra, no ha dicho que la soltara.
  const leida=function(e){return links.some(function(l){return l&&entFromAspsp(l.aspsp)===expenseBankOf(e)&&(l.accounts||[l]).some(function(a){return (a.transactions||[]).length&&(!e.obAcc||e.obAcc===(a.iban||a.uid));});});};
  // Un cobro igual de un día posterior puede ser esta compra u otra: sin referencia común siguen las dos
  // (límite aprobado de FIN-15, 16/10/2026). Se compara en euros a propósito: por el importe original, en otra moneda contaría dos veces.
  const dudosa=function(e){return (txs||[]).some(function(t){return obIsBooked(t)&&t.date>String(e.date).slice(0,10)&&obPendingGroup(Object.assign({},t,{date:e.date}))===obPendingGroup(e);});};
  let out=expenses;
  (expenses||[]).map(function(e,i){return{e:e,i:i};}).filter(function(item){const e=item.e,k=e&&obReferenceKey(expenseBankOf(e),e.extId,e.amount),tx=refs.get(k);return e&&(e.obPending||prior.has(k)||(tx&&obIsPending(tx)));}).sort(function(a,b){return String(a.e.extId||"").localeCompare(String(b.e.extId||""));}).forEach(function(item){
    const e=item.e;if(!esFilaDeBanco(e)||!e.extId||!(e.amount>0))return;
    const key=obReferenceKey(expenseBankOf(e),e.extId,e.amount), same=refs.get(key), clave=obRetiradaKey(e), oculta=!!del[clave];
    // Pasado el mes ya no la va a cobrar nadie: fuera, o volvería a contar al caducar su lápida. Con 32 días su mes ya está cerrado
    // siempre: la del día 1 se iba el 31 y ese mismo mes dejaba de restar.
    if(oculta&&Date.now()-dateMs(e.date)>32*86400000){removed.add(e);if(ret.fin)ret.fin.set(clave,e);return;}
    const previous=prior.get(key),wasPending=!!e.obPending||!!(previous&&obPendingGroup(previous)===obPendingGroup(e));
    let next=wasPending&&!e.obPending?Object.assign({},e,{obPending:true}):e;
    if(same&&obIsBooked(same)&&wasPending){next=Object.assign({},e);delete next.obPending;}
    else if(same&&obIsPending(same)&&fresh.has(key)&&!e.obPending)next=Object.assign({},e,{obPending:true});
    if(wasPending&&!(same&&obIsBooked(same))){
      // Si el cargo ya lo apuntó sin convertir un móvil sin actualizar, llega con el importe de su moneda (26/12/2026).
      const present=fresh.has(key), libre=function(by){const group=by.get(obPendingGroup(e))||(e.origCur&&by.get(obPendingGroup(Object.assign({},e,{amount:e.origAmount}))));return group&&Array.from(group.values()).sort(function(a,b){return String(a.id).localeCompare(String(b.id));}).find(function(t){const k=obReferenceKey(t.ent,t.id,t.amount);return (!used.has(k)||unclaimed.has(k))&&(!e.obAcc||!t.acc||e.obAcc===t.acc);});};
      const tx=libre(books), otra=!tx&&!present&&!same&&libre(sinCobrar);
      // Sigue pendiente con otra referencia: es la misma, y el importador no la vuelve a apuntar.
      if(otra){
        used.add(obReferenceKey(otra.ent,otra.id,otra.amount));
        if(oculta)next=Object.assign({},next,{extId:otra.id});
      }
      else if(!tx&&!present&&!same&&!oculta&&ret&&ret.fuera&&!e.debtId&&!e.goalId&&!e.investInvId&&covered(e)&&leida(e)&&!dudosa(e))ret.fuera.set(clave,e);
      if(tx&&(present||(!same&&covered(e))||(!same&&oculta))){
        used.add(obReferenceKey(tx.ent,tx.id,tx.amount));
        unclaimed.delete(obReferenceKey(tx.ent,tx.id,tx.amount));
        if(existing.has(obReferenceKey(tx.ent,tx.id,tx.amount)))removed.add(existing.get(obReferenceKey(tx.ent,tx.id,tx.amount)));
        if(present)coveredBooks.add(obReferenceKey(tx.ent,tx.id,tx.amount));
        else{next=Object.assign({},e,{extId:tx.id});next.obPendingRef=e.extId;delete next.obPending;}
      }
    }
    if(oculta&&ret.vuelve&&(same||next.extId!==e.extId))ret.vuelve.set(clave,e);
    if(next!==e){if(out===expenses)out=expenses.slice();out[item.i]=next;}
  });
  if(removed.size)out=out.filter(function(e){return !removed.has(e);});
  return{expenses:out,coveredBooks:coveredBooks};
}
/* El BOOK que entró durante un corte también está en la nube. Su lápida protege los pulls
   mientras se borra por UUID/ranura: borrar por referencia alcanzaría a la superviviente.
   Sin el borrado, al caducar la lápida reaparecía en otro móvil y el widget (15/10/2026). */
function obPendingAbsorbedState(s,prev){
  if(!s||!prev||s.expenses===prev.expenses)return s;
  const before=new Map((prev.expenses||[]).map(function(e){return[e.id,e];})),ids=new Set(),adopted=new Map();
  (s.expenses||[]).forEach(function(e){
    ids.add(e.id);if(!esFilaDeBanco(e)||!e.extId||!e.obPendingRef||e.obPending)return;
    const old=before.get(e.id),bank=expenseBankOf(e);
    if(!old||old.extId!==e.obPendingRef||old.extId===e.extId||obPendingGroup(old)!==obPendingGroup(e))return;
    const pending=old.obPending||(prev.bankTx||[]).some(function(t){return t.id===old.extId&&t.ent===bank&&obIsPending(t)&&obPendingGroup(t)===obPendingGroup(old);});
    if(pending)adopted.set(obReferenceKey(bank,e.extId,e.amount),e);
  });
  if(!adopted.size)return s;
  let out=s;
  before.forEach(function(e){
    if(ids.has(e.id)||!esFilaDeBanco(e)||!e.extId||e.obPending)return;
    const keep=adopted.get(obReferenceKey(expenseBankOf(e),e.extId,e.amount));
    if(!keep||obPendingGroup(e)!==obPendingGroup(keep)||e.obAcc&&keep.obAcc&&e.obAcc!==keep.obAcc)return;
    const key=obAbsorptionKey(e);if(!key||obAbsorptionMatches(keep,{[key]:1})||(out.deleted||[]).indexOf(key)>=0)return;
    if(cloud.enabled()&&!mcSandbox()){
      const pending=obAbsorbedEnqueue(out,e,keep);
      if(!pending){
        // Sin espacio o sin escritura durable no se declara segura una retirada nueva.
        out=Object.assign({},out,{expenses:(out.expenses||[]).map(function(x){return x.id===keep.id?before.get(keep.id):x;}).concat([e])});return;
      }
      out=Object.assign({},out,{obAbsorbedPending:pending});
    }
    out=Object.assign({},out,lapidaPon(out,key,s.lastBankSync||Date.now()));
  });
  return out;
}
/* Reconocer una aportación no compra participaciones: el puente ya trae su posición real.
   Esta vía es independiente del reconocimiento legacy por monthlyInvest, que conserva contrato. */
function trMonthlyCents(value){
  const m=String(value).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if(!m) return null;
  const n=Number(m[1])*100+Number(((m[2]||"")+"00").slice(0,2));
  return Number.isSafeInteger(n)?n:null;
}
function trMonthlyText(value){ return String(value||"").trim().replace(/\s+/g," ").toLowerCase(); }
function trMonthlySame(a,b){
  // jsonb no conserva el orden de claves, tampoco dentro de purpose.
  const sorted=function(k,v){return v&&typeof v==="object"&&!Array.isArray(v)?Object.keys(v).sort().reduce(function(o,key){o[key]=v[key];return o;},{}):v;};
  return JSON.stringify(a,sorted)===JSON.stringify(b,sorted);
}
function trMonthlyIsin(value){
  const isin=String(value||"").toUpperCase();
  if(!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
  // ISO 6166: expandir A=10…Z=35 y aplicar módulo 10 Double-Add-Double.
  const digits=isin.replace(/[A-Z]/g,function(c){return String(c.charCodeAt(0)-55);});
  let sum=0,doubled=false;
  for(let i=digits.length-1;i>=0;i--){let n=Number(digits[i]);if(doubled){n*=2;if(n>9)n-=9;}sum+=n;doubled=!doubled;}
  return sum%10===0;
}
function trMonthlyPurpose(s,tx){
  const values=["concept","note"].map(function(k){return {field:k,value:trMonthlyText(tx[k])};}).filter(function(x){return !!x.value;});
  const evidence=values.filter(function(x){
    return /\b(?:sparplan|plan de inversi[oó]n)\b/.test(x.value)||(x.value.match(/\b[a-z]{2}[a-z0-9]{9}\d\b/g)||[]).some(trMonthlyIsin)||
      (s.investments||[]).some(function(i){const name=trMonthlyText(i.name);return i.ent==="trade_republic"&&name.length>=10&&x.value.indexOf(name)>=0;});
  });
  // Dos destinos distintos no se resuelven eligiendo el primer campo del banco.
  if(!evidence.length||evidence.some(function(x){return x.value!==evidence[0].value;})) return null;
  return evidence[0];
}
function trMonthlyProposal(s,e,now){
  const cents=e&&trMonthlyCents(e.amount);
  if(!s||!e||!isExpenseUuid(e.id)||e.category==="inversion"||e.ent!=="trade_republic"||!cents||
    e.noteEdited||e.possibleDup||e.autoGemelo||e.obPending||e.debtId||e.reciboId||metaDeGasto(e)||expenseIsTombstoned(e,expenseDeletedSet(s))) return null;
  if(["ob","ob-hist"].indexOf(e.source)<0||!e.obAcc) return null;
  if((s.accounts||[]).filter(function(a){return a.ent===e.ent;}).length!==1||cuotasDeDeudaPorMarcar(s).some(function(x){return x.e.id===e.id;})) return null;
  const rows=(s.expenses||[]).filter(function(x){return x.id===e.id;});
  if(rows.length!==1||trMonthlyFingerprint(rows[0])!==trMonthlyFingerprint(e)) return null;
  const date=String(e.date||"").slice(0,10), parts=date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const today=madridYmdParts(now), limit=today.ym+"-"+String(today.d).padStart(2,"0");
  if(!parts||Number(parts[3])<1||Number(parts[3])>5||date>limit||dayKey(new Date(Number(parts[1]),Number(parts[2])-1,Number(parts[3]),12))!==date) return null;
  const txs=(s.bankTx||[]).filter(function(tx){
    return tx.ent===e.ent&&String(tx.acc||"")===String(e.obAcc)&&String(tx.date||"").slice(0,10)===date&&trMonthlyCents(tx.amount)===cents&&
      (e.extId?String(tx.id||"")===String(e.extId):!tx.id&&String(tx.merchant||"")===String(e.obName||e.merchant||""));
  });
  if(txs.length!==1) return null;
  const tx=txs[0];
  if(String(tx.status||"").trim().toUpperCase()!=="BOOK"||tx.card||tx.mcc||tx.possibleDup||categoryOfBankTx(tx)!=="otros") return null;
  return {date:date,acc:String(tx.acc),cents:cents,purpose:trMonthlyPurpose(s,tx)};
}
function trMonthlyFingerprint(e){
  return JSON.stringify([e.id,e.date,e.amount,e.merchant,e.source,e.ent,e.obAcc,e.extId,e.obOrd,e.obName,e.note,e.noteEdited,e.noCard,e.ingestEventId,e.category,e.reciboId,e.debtId,e.goalId,e.possibleDup,e.autoGemelo,e.obPending]);
}
function trMonthlyRowMatches(e,row,ack){
  return !!row&&row.id===e.id&&Date.parse(row.fecha)===Date.parse(e.date)&&Number(row.importe)===Number(e.amount)&&row.comercio===e.merchant&&
    row.source===expenseSourceForCloud(e)&&(row.nota||null)===(e.note||null)&&(row.ob_name||null)===(e.obName||null)&&
    !!row.no_card===!!e.noCard&&!!row.nota_edit===!!e.noteEdited&&(row.ingest_event_id||null)===(e.ingestEventId||null)&&
    (ack?row.cat==="inversion":row.cat===e.category);
}
function trMonthlyConfirmed(s,e,ack,now){
  const proposal=trMonthlyProposal(s,e,now);
  if(!proposal||!s.user||!s.user.id||!ack||ack.user_id!==s.user.id||!trMonthlyRowMatches(e,ack,true)) return s;
  const changed=Object.assign({},e,{category:"inversion",catStale:catStaleAfter(e,"inversion"),catAckAt:now});
  let next=Object.assign({},s,{expenses:s.expenses.map(function(x){return x.id===e.id?changed:x;})});
  if(proposal.purpose){
    const rule={schema:1,owner:s.user.id,ent:e.ent,acc:proposal.acc,cents:proposal.cents,purpose:proposal.purpose,confirmedAt:now,confirmedRowId:e.id,enabled:true};
    next=Object.assign({},next,{settings:Object.assign({},s.settings,{trMonthlyInvestRecognition:rule})});
  }
  return next;
}
function trMonthlySaveConfirmed(s,rowId){
  // mcSaveRaw conserva el guardado partido; leer el disco evita aceptar su fallback en memoria.
  try{
    mcSaveRaw(mcStateKey(),s);
    const main=JSON.parse(localStorage.getItem(mcStateKey())), expenses=JSON.parse(localStorage.getItem(mcStateKey()+EXP_SUFFIX));
    const rule=s.settings&&s.settings.trMonthlyInvestRecognition;
    const target=rowId||(rule&&rule.confirmedRowId), wanted=(s.expenses||[]).find(function(e){return e.id===target;});
    return !!main&&trMonthlySame(main.settings&&main.settings.trMonthlyInvestRecognition,rule)&&
      !!wanted&&expenses.some(function(e){return e.id===target&&e.category==="inversion"&&trMonthlyFingerprint(e)===trMonthlyFingerprint(wanted);});
  }catch(err){ return false; }
}
function trMonthlyInvalidatePull(prev,next){
  const before=prev.settings&&prev.settings.trMonthlyInvestRecognition, after=next.settings&&next.settings.trMonthlyInvestRecognition;
  if(!after||trMonthlySame(before,after)) return next;
  // Una foto antigua o ajena nunca reactiva este permiso: no se mezclan datos financieros.
  return Object.assign({},next,{settings:Object.assign({},next.settings,{trMonthlyInvestRecognition:Object.assign({},after,{enabled:false})})});
}
function trMonthlyImportPlan(s,add,txs,now){
  const rule=s.settings&&s.settings.trMonthlyInvestRecognition, changed=new Set();
  if(!rule||rule.schema!==1||!rule.enabled||!s.user||rule.owner!==s.user.id||rule.ent!=="trade_republic"||!Number.isSafeInteger(rule.cents)||rule.cents<=0||!Number.isFinite(rule.confirmedAt)||rule.confirmedAt>=now||!rule.purpose) return {rows:add,changed:changed};
  try{const stored=JSON.parse(localStorage.getItem(mcStateKey())),exp=JSON.parse(localStorage.getItem(mcStateKey()+EXP_SUFFIX));if(!trMonthlySame(stored.settings&&stored.settings.trMonthlyInvestRecognition,rule)||!exp.some(function(e){return e.id===rule.confirmedRowId&&e.category==="inversion";}))return {rows:add,changed:changed};}catch(err){return {rows:add,changed:changed};}
  const at=madridYmdParts(rule.confirmedAt), after=at.ym+"-"+String(at.d).padStart(2,"0");
  const view=Object.assign({},s,{bankTx:txs,expenses:(add||[]).concat(s.expenses||[])});
  const rows=(add||[]).map(function(e){
    const p=trMonthlyProposal(view,e,now);
    if(!p||p.date<=after||p.acc!==rule.acc||p.cents!==rule.cents||!p.purpose||!trMonthlySame(p.purpose,rule.purpose))return e;
    changed.add(e.id);return Object.assign({},e,{category:"inversion"});
  });
  return {rows:changed.size?rows:add,changed:changed};
}
/* LO QUE TRAE EL BANCO TAMBIÉN PUEDE SER OTRA IGUAL (23/12/2026). Una fila que ya cambió de cuenta y, después, otra
   compra igual en una de las que tuvo: si el banco no da su referencia no se sabe cuál es, y al entrar suelta se
   fundía con la siguiente igual (se veían dos compras de tres). Ante la duda el cambio se deshace ANTES de
   importar, y se decide como si no se hubiera hecho. Ella misma no cuenta como otra: es su referencia o, sin
   referencia, una sola en la cuenta en la que está. */
function separaConElBanco(s, txs, links){
  const cambiada=function(e){ return e&&e.obAccAntes; };
  if(!(txs||[]).length||!(s.expenses||[]).some(cambiada)) return s;
  // La pendiente que se contabiliza con otra referencia sigue siendo ella.
  const movidas=obReconcilePending(s.expenses,txs,links).expenses.filter(cambiada);
  const importes=new Set(movidas.map(function(e){ return e.amount; })), sola={}, otras=[];
  txs.forEach(function(tx){
    if(!tx||!importes.has(tx.amount)) return;
    const f={date:String(tx.date),amount:tx.amount,merchant:tx.merchant||(tx.amount<0?"Ingreso":"Compra"),source:"ob",ent:tx.ent,obAcc:tx.acc}, k=keyOfExpenseLegacy(f);
    const ella=movidas.find(function(e){
      if(expenseBankOf(e)!==tx.ent||!clavesDeIgual(e).includes(k)) return false;
      return tx.id?tx.id===e.extId||tx.id===e.obPendingRef:(!tx.acc||String(tx.acc)===String(e.obAcc))&&!sola[e.id];
    });
    if(ella){ if(!tx.id) sola[ella.id]=1; } else otras.push(f);
  });
  const rows=separaIguales(s.expenses,otras);
  return rows===s.expenses?s:Object.assign({},s,{expenses:rows});
}
function importObExpenses(s, txs, links){
  if(!txs || !txs.length) return null;
  // El enriquecido de después no puede gastar otra vez el BOOK que ya cubrió un PDNG
  // en esta respuesta. Solo se pueden reconciliar filas que existían ANTES de importarla.
  const response=obPendingResponses.get(txs);if(response)response.expenseIds=new Set((s.expenses||[]).map(function(e){return e&&e.id;}));
  const settled=obReconcilePending(s.expenses||[],txs,links,{del:expenseDeletedSet(s)}), coveredPending=obCoveredPending(txs,s.expenses);
  if(settled.expenses!==s.expenses)s=Object.assign({},s,{expenses:settled.expenses});
  s=separaConElBanco(s,txs,links);
  const ents=expenseBankEnts(s);
  const allow={}; ents.forEach(function(e){ allow[e]=1; });
  const daily=(s.accounts||[]).find(function(a){ return accDaily(a); });
  const dailyEnt=daily&&daily.ent;
  /* VENTANA CON MARGEN DE FIN DE MES (2026-08-04). Antes era `startOfMonth()` a secas: TODO lo
     anterior al día 1 se tiraba antes de llegar a la app. Con la app de Trade Republic al lado se
     vio lo que costaba — su nómina llega a Sabadell y él se traspasa a TR lo del mes (+1.620 € el
     31 de julio, con el bizum del piso de 70 € y media docena de gastos ese mismo día): TODO eso
     desaparecía por caer un día antes del corte, y sin ese ingreso apuntado «Mi ciclo»
     (`lastPaydayOf`, 04-tab-gastos.js) no tiene a qué anclarse y se queda en el mes natural.
     No es un caso raro: cobrar y repartir el dinero el último día del mes es de lo más normal, y
     además muchos bancos contabilizan a caballo entre los dos meses.
     8 días —y no 45— a propósito: cubre el borde de fin de mes sin arrastrar meses enteros de
     histórico en cada sync. Los duplicados que esto pueda rozar ya los para la red de arriba
     (mismo importe ±3 días contra lo que entró por otra vía) más el dedup por ext_id y clave. */
  const som=new Date(startOfMonth().getTime() - 8*86400000);
  /* TRAMO RECUPERADO (INC-2709-06). Quien pasaba semanas sin sincronizar perdía para siempre lo
     anterior a `som`. Ahora el servidor lo lee y dice desde qué día (`syncFrom`, por banco): ese
     suelo llega aquí en `links`, la propia respuesta del sync, sin nada guardado por el camino,
     porque el updater que llama puede ejecutarse dos veces. Sin suelo —función vieja, o un
     llamador que no lo pasa— lo anterior a `som` se sigue tirando como siempre. */
  // `espera`: ya pasó este suelo el día que se leyó, pero no tenía cambio (`flattenBankTx`).
  const fuera=function(tx){
    return !tx.espera && parseDate(tx.date)<som && !(links||[]).some(function(l){ return l && entFromAspsp(l.aspsp)===tx.ent && l.syncFrom<=tx.date; });
  };
  /* `entry_reference` solo es única DENTRO de su banco. Sin entidad, un id de Sabadell podía
     hacer desaparecer un movimiento distinto de Caixa. La identidad local mínima es banco+id. */
  const seen={}, seenLegacy={}; (s.expenses||[]).forEach(function(e){
    if(e.extId){
      const bank=expenseBankOf(e)||e.ent||"";
      if(bank) seen[obReferenceKey(bank,e.extId,e.amount)]=1;
      else seenLegacy[obReferenceKey("",e.extId,e.amount)]=1;  // filas antiguas: sin banco no se puede acotar sin duplicarlas
    }
  });
  /* EL DEDUP USA EL NOMBRE DEL BANCO, NO EL QUE VE EL USUARIO (2026-08-17).
     Petición suya: poder renombrar el «Movimiento» que deja Trade Republic, que «queda feo». El
     problema es que renombrar rompía LAS TRES capas de dedup a la vez y el siguiente sync recreaba
     la fila: TR no manda `ext_id` (todo null, verificado), la clave día|importe|comercio deja de
     casar en cuanto cambias el comercio, y la red de «sin nombre ±3 días» solo mira gastos de OTRA
     fuente — el renombrado sigue siendo `ob`. Resultado: el gasto duplicado.
     Por eso la fila guarda `obName` = lo que dijo el banco, y la clave se calcula con eso. El
     usuario cambia `merchant` (lo que se lee en pantalla) y el dedup sigue viendo lo de siempre.
     Las filas de antes de este cambio no tienen `obName`: caen a `merchant`, que en ellas todavía
     es lo que puso el banco porque nadie las había podido renombrar sin romperlo. */
  const nameForKey=function(e){ return e.obName!=null ? e.obName : (e.merchant||""); };
  /* La clave lleva el ORDINAL (12/10/2026: «5 bizums iguales se apuntaban como uno»). `baseKOf`
     es la clave de siempre; `kOf` le añade `|#n` al segundo igual del día y siguientes, con la
     misma regla que `keyOfExpense` (`obOrdinalSufijo`). El primero no cambia: sus lápidas y filas
     guardadas por versiones anteriores siguen casando tal cual. */
  const baseKOf=function(e){ return String(e.date).slice(0,10)+"|"+e.amount+"|"+nameForKey(e); };
  const kOf=function(e){ return baseKOf(e)+obOrdinalSufijo(e); };
  const bankKOf=function(e){ return (expenseBankOf(e)||e.ent||"")+"|"+kOf(e); };
  const scopedKOf=function(e){ return (expenseKnownIdentity(e)||expenseBankOf(e)||e.ent||"")+"|"+kOf(e); };
  const keys={},unknownKeys={},anyKeys={};
  const remember=function(e){const bankKey=bankKOf(e);keys[scopedKOf(e)]=1;anyKeys[bankKey]=1;if(!expenseKnownIdentity(e))unknownKeys[bankKey]=1;};
  (s.expenses||[]).forEach(remember);
  // Una cuenta conocida no ocupa la ranura de otra. Sin cuenta se conserva el dedup previo.
  const hasKey=function(e){return expenseKnownIdentity(e)?keys[scopedKOf(e)]||unknownKeys[bankKOf(e)]:anyKeys[bankKOf(e)];};
  /* Lápidas: «es el mismo» borra la fila OB y deja clave en `deleted`. Sin esto el siguiente
     sync de TR volvería a meter el Movimiento y a marcarlo otra vez contra la noti. */
  const delSet=expenseDeletedSet(s)||{};
  const deletedRefs={}, deletedSignedRefs={}, deletedSlots={};
  (s.gemelos||[]).forEach(function(g){
    if(g&&g.aviso===""&&g.bankRef&&(delSet[g.banco]||delSet[bankDeletionLegacyKey(g)])){const scoped=!delSet[bankDeletionLegacyKey(g)];if(g.bankRefV===2&&[-1,0,1].includes(g.bankRefSign))deletedSignedRefs[obReferenceKey(bankDeletionScope(g,scoped),g.bankRef,g.bankRefSign)]=1;else deletedRefs[(g.ent||"")+"|"+g.bankRef]=1;deletedSlots[scoped?g.banco:bankDeletionLegacyKey(g)]=1;}
  });
  /* POSIBLE REPETIDO, NO DESCARTE (2026-09-07). TR por OB no manda id/comercio/hora: un
     «Movimiento» sin nombre puede ser el mismo cargo que ya entró por la noti del móvil, o una
     compra distinta del mismo importe. Descartar callaba pérdidas (y, sin filtrar banco, un
     Revolut de 23 € se comía un TR). La red solo MIRA la misma entidad (`expenseBankOf`) y
     fuentes que no son OB; si casa 1 a 1, la fila OB ENTRA marcada (`possibleDup`) para que él
     diga «es el mismo» o «son distintos». Cero decisiones irreversibles automáticas. */
  const DUP_MS=DUP_DIAS_MS;   // misma ventana que el historico (`histCandCercanos`)
  const otrasVias=(s.expenses||[]).filter(function(e){
    return e && !esFilaDeBanco(e) && !e.possibleDup && !e.pending && !e.reciboId && !e.debtId && recompensaDe(e)!=="saveback";
  });
  /* UN AVISO EMPAREJA UNA SOLA VEZ (12/10/2026). `usadoDup` ya lo garantizaba DENTRO de una
     sincronización; entre sincronizaciones —y desde otro móvil— el mismo aviso volvía a ser el
     gemelo de otro apunte igual del banco, y «es el mismo» borraba un cargo real (−29,90 € en un
     mes sintético de 122 cargos). Los reclamados viven en `state.gemelos` (`avisosEmparejados`).
     La comprobación va la última: solo se calcula la clave de los que ya casan por banco, importe
     y fecha, no de todo el histórico por cada apunte.
     `saltar`: avisos que ya se llevó una respuesta «es el mismo» dada por una versión anterior
     (lápida sin vínculo en `gemelos`). Aquella versión no apuntó QUÉ aviso era; se da por reclamado
     el primero que casa —el que habría elegido entonces— y se busca a partir del siguiente. */
  const emparejados=avisosEmparejados(s);
  const usadoDup={}, otrasPorImporte=new Map(), manualesPorImporte=new Map();
  otrasVias.forEach(function(e,i){const k=expenseBankOf(e)+"|"+Math.round(Number(e.amount)*100),entry={e:e,i:i};if(!otrasPorImporte.has(k))otrasPorImporte.set(k,[]);otrasPorImporte.get(k).push(entry);if(isManualExpenseSource(e.source)){if(!manualesPorImporte.has(k))manualesPorImporte.set(k,[]);manualesPorImporte.get(k).push(entry);}});
  const matchInc=function(e){
    const k=expenseBankOf(e)+"|"+Math.round(Number(e.amount)*100);
    return (manualesPorImporte.get(k)||[]).map(function(x){return x.e;}).filter(function(m){
      return m.amount<0&&m.category==="ingreso"&&!expenseIsTombstoned(m,delSet)&&!avisoYaEmparejado(emparejados,m)&&Math.abs(dateMs(m.date)-dateMs(e.date))<=DUP_MS;
    });
  };
  const gemeloOtraVia=function(tx,saltar){
    if(!sinComercioReal(tx.merchant)||!tx.ent)return null;
    const ms=dateMs(tx.date),k=tx.ent+"|"+Math.round(Number(tx.amount)*100),candidates=(tx.id?otrasPorImporte:manualesPorImporte).get(k)||[];let quedan=saltar||0;
    const hit=candidates.find(function(item){const e=item.e;
      if(usadoDup[item.i]||Math.abs(dateMs(e.date)-ms)>DUP_MS||avisoYaEmparejado(emparejados,e))return false;
      if(quedan>0){quedan--;return false;}return true;
    });
    if(!hit)return null;usadoDup[hit.i]=1;return hit.e;
  };
  // Cargos ya modelados ESTE mes por entidad (Fijos/deudas/puntuales), para no contar dos veces un recibo.
  const now=new Date(), ym=now.getMonth()+1, yy=now.getFullYear();
  const today=madridYmdParts(now.getTime());
  const todayKey=today.ym+"-"+String(today.d).padStart(2,"0");
  /* `otro` marca lo modelado que NO toca este mes. Dentro de la ventana no cuenta, como siempre.
     El tramo recuperado sí casa contra ello: el seguro anual de agosto o el recibo bimestral del
     mes pasado ya se cuentan por su lado, y con la lista del mes en curso entraban otra vez. */
  const modeledByEnt={};
  const pushModeled=function(ent,name,amount,debtId,otro,id){ if(!ent||!(amount>0)) return; (modeledByEnt[ent]=modeledByEnt[ent]||[]).push({name:name,amount:amount,debtId:debtId||null,otro:otro,id:id||null}); };
  (s.fixed||[]).forEach(function(f){ chargeMonths(f).concat(ym).forEach(function(mm){ pushModeled(accOf(f), f.name, occAmountIn(f,mm,yy), 0, mm!==ym||!occursIn(f,ym,yy), f.id); }); });
  (s.debts||[]).forEach(function(d){ if(debtActive(d)||debtUltimaCuotaEn(d,yy,ym)) pushModeled(d.account||"sabadell", d.name||"Cuota", debtCuotaIn(d,yy,ym)+debtBalloonIn(d,yy,ym), d.id); });
  (s.oneoffs||[]).forEach(function(o){ pushModeled(o.account||"sabadell", o.name||"Cargo", o.amount||0, 0, !oneoffOccurs(o,yy,ym), o.id); });
  /* QUÉ casó, no solo SI casó (4.21.0). Una DEUDA casada entra y `marcarCuotasDeDeuda` la pone
     en «Deudas», fuera del gastado. Un Fijo o un puntual casado entra con `reciboId` (12/10/2026):
     es el MISMO predicado con el que antes se tiraba, a propósito. Afinarlo aquí —palabras
     completas, un cargo por recibo— hacía contar como compra lo que hasta ayer no contaba
     (medido: +62,40 € de gastado con «Luz Endesa» frente a «ENDESA ENERGIA XXI»). Lo dudoso se
     distingue en la ETIQUETA (`cargoDeReciboFirme`), no en las cuentas. Si casan recibo y deuda
     gana el recibo, como ganaba el descarte. → los recibos que casan, o null. */
  const modeledHit=function(ent,merchant,amount,antiguo){
    const hits=(modeledByEnt[ent]||[]).filter(function(mm){ return !mm.debtId && (antiguo||!mm.otro) && recAmtClose(mm.amount,amount) && recNameMatch(mm.name,merchant); });
    return hits.length ? hits : null;
  };
  /* PRIMERA PASADA: la fila que ENTRARÍA por cada apunte, con todos los filtros de siempre
     (estado, ventana, modelados, id ya visto) pero SIN decidir todavía si ya la tenemos. */
  const prepara=function(tx){
    // Descartar antes del alta evita reimportar y avisar de la misma preautorización en cada pull.
    if(tx.amount===0)return null;
    if(tx.id&&(deletedRefs[(tx.ent||"")+"|"+tx.id]||deletedSignedRefs[obReferenceKey(tx.ent,tx.id,tx.amount)]||deletedSignedRefs[obReferenceKey(expenseKnownIdentity({source:"ob",ent:tx.ent,obAcc:tx.acc}),tx.id,tx.amount)]))return null;
    if(tx.id&&(settled.coveredBooks.has(obReferenceKey(tx.ent,tx.id,tx.amount))||(obIsPending(tx)&&coveredPending.has(obPendingGroup(tx)+"|"+tx.id))))return null;
    const esIngreso = tx.amount<0;
    if(esIngreso){
      // Un abono pendiente o futuro no acredita dinero disponible (feedback 30/9).
      // Admitir estados desconocidos como cobrados también inventaría un ingreso.
      // Sin estado (bancos que no lo informan) se sigue apuntando, como siempre.
      const status=String(tx.status||"").trim().toUpperCase();
      if(status && status!=="BOOK") return null;
      const date=String(tx.date||""), parts=date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if(!parts) return null;
      const day=new Date(Number(parts[1]),Number(parts[2])-1,Number(parts[3]),12);
      if(dayKey(day)!==date || date>todayKey) return null;
      if(fuera(tx)) return null;
      if(tx.id && (seen[obReferenceKey(tx.ent,tx.id,tx.amount)]||seenLegacy[obReferenceKey("",tx.id,tx.amount)])) return null;
      const e={ id:mcExpenseId(), date:new Date(tx.date+"T12:00:00").toISOString(),
        merchant:tx.merchant||"Ingreso", amount:tx.amount,
        category: esTraspasoPropio(s, tx) ? TRASPASO_CAT.id : INGRESO_CAT.id, source:"ob", ent:tx.ent };
      if(tx.acc) e.obAcc=tx.acc;
      if(tx.origCur){ e.origAmount=Math.abs(tx.origAmount); e.origCur=tx.origCur; }
      // La aportación fija del hogar (convivencia activa): ni ingreso ni nómina (01/12/2026).
      const ahogar=aporteHogarMarca(s, e, e.category);
      if(ahogar) Object.assign(e, ahogar);
      e.obName=e.merchant;   // lo que dijo el banco: el dedup se queda con esto aunque él lo renombre
      // Ingresos fuera de gasto diario: se ven (Mi ciclo) pero no mueven el presupuesto «gastado».
      if(tx.ent && !allow[tx.ent]) e.budgetSkip=true;
      if(tx.id) e.extId=tx.id;
      const nt=cleanNote(tx.note, e.merchant); if(nt) e.note=nt;
      return e;
    }
    // GASTO: entra de cualquier banco. Fijos y puntuales modelados entran marcados; las deudas se marcan después.
    if(!tx.date || fuera(tx)) return null;
    const antiguo=parseDate(tx.date)<som;
    const recibos=modeledHit(tx.ent, tx.merchant, tx.amount, antiguo);
    if(tx.id && (seen[obReferenceKey(tx.ent,tx.id,tx.amount)]||seenLegacy[obReferenceKey("",tx.id,tx.amount)])) return null;
    const esDiario=tx.ent===dailyEnt;
    // El aporte de hace dos meses ya se compró en su día o ya no toca: se apunta, pero no compra.
    const esAporteInv = !recibos && !antiguo && esDiario && daily && daily.monthlyInvest>0 && Math.abs(tx.amount-daily.monthlyInvest)<0.01;
    const e={ id:mcExpenseId(), date:new Date(tx.date+"T12:00:00").toISOString(),
      merchant:tx.merchant||"Compra", amount:tx.amount,
      category: esAporteInv ? "inversion" : categoryOfBankTx(tx), source:"ob", ent:tx.ent };
    if(tx.acc) e.obAcc=tx.acc;
    if(tx.origCur){ e.origAmount=Math.abs(tx.origAmount); e.origCur=tx.origCur; }
    e.obName=e.merchant;   // lo que dijo el banco: el dedup se queda con esto aunque él lo renombre
    if(tx.ent && !allow[tx.ent]) e.budgetSkip=true;
    // Un recibo sin id (sembrado antes de tenerlos) no tiene a qué enlazarse: se sigue tirando.
    if(recibos){ const r=reciboParaCargo(s, recibos, e, txs); if(!r) return null; e.reciboId=r; }
    if(tx.id) e.extId=tx.id;
    if(tx.id&&obIsPending(tx))e.obPending=true;
    const nt=cleanNote(tx.note, e.merchant); if(nt) e.note=nt;
    return e;
  };
  /* ORDINAL POR GRUPO (12/10/2026). Los apuntes SIN id del banco que coinciden en banco, día,
     importe con signo y nombre son un grupo de k iguales: le tocan las ranuras 1..k. Una ranura ya
     guardada (clave en `keys`) o ya resuelta por él (lápida) está cubierta; las libres entran con
     su ordinal, ni una más. Así, si el banco trae k y tengo j, entran k−j; si trae menos de los
     que tengo, no se toca nada. Cuál de los k apuntes idénticos se lleva qué ranura da igual —son
     indistinguibles—, pero se ordenan por su contenido para que la asignación no dependa del
     orden en que los devuelva el banco. Los apuntes CON id siguen el camino de siempre: su
     identidad es banco+id y para ellos nada cambia. */
  const cands=[], grupos={}, ordenGrupos=[];
  txs.forEach(function(tx){
    const e=prepara(tx);
    if(!e) return;
    const c={tx:tx, e:e, ord:null, saltar:0};
    cands.push(c);
    if(tx.id) return;
    const g=(expenseKnownIdentity(e)||expenseBankOf(e)||e.ent||"")+"|"+baseKOf(e);
    if(!grupos[g]){ grupos[g]={scoped:(expenseBankOf(e)||e.ent||"")+"|"+baseKOf(e), base:baseKOf(e), expense:e, miembros:[]}; ordenGrupos.push(g); }
    grupos[g].miembros.push(c);
  });
  const huella=function(tx){ return [tx.note||"", tx.concept||"", tx.mcc||"", tx.card?1:0, tx.status||""].join("\u0001"); };
  const vinculado={}; ((s.gemelos)||[]).forEach(function(g){ if(g && g.banco) vinculado[g.banco]=1; });
  /* Una ranura está cubierta si ya la tengo (`keys`), si él la contestó (lápida) O si existe su
     vínculo en `gemelos` (13/10/2026, revisión de confirmación): las lápidas viajan por
     último-que-escribe y los vínculos por unión, así que un móvil puede quedarse con el vínculo
     y sin la lápida; sin esto el cargo contestado «es el mismo» volvía y CONTABA sin preguntar
     (29,90 → 59,80). Mismo criterio que `histCandLapidas`. */
  const cubierta=function(g, n){
    const suf=n>1 ? "|#"+n : "",row=Object.assign({},g.expense,{obOrd:n}),key=expenseDeletionKey(row);
    return !!(hasKey(row) || delSet[expenseRenameKey(row)] || delSet[key] || delSet[g.scoped+suf] || delSet[g.base+suf] || vinculado[key] || vinculado[g.scoped+suf] || vinculado[g.base+suf]);
  };
  /* Lápida de «es el mismo» dejada por una versión SIN `gemelos`: su aviso sigue sin marcar. Solo
     puede ser la ranura 1 (aquella versión no conocía ordinales) y solo si ningún vínculo la
     explica — desde esta versión, borrar a mano o resolver sin gemelo también deja rastro
     (`aviso:""`), así que lo que queda sin vínculo es, de verdad, lo de antes. */
  const lapidaVieja=function(g, n){
    const key=expenseDeletionKey(g.expense);
    return n===1 && !!((delSet[key] || delSet[g.scoped] || delSet[g.base]) && !hasKey(g.expense) && !vinculado[key] && !vinculado[g.scoped] && !vinculado[g.base]);
  };
  /* PENDIENTE + CONTABILIZADO EN LA MISMA RESPUESTA SON UN SOLO CARGO (12/10/2026, revisión de
     la entrega 1). Un banco puede entregar el mismo cargo dos veces mientras se asienta: una
     entrada «pendiente» y otra ya contabilizada, idénticas en todo lo demás. Con ordinal por cuenta
     de iguales entraban DOS filas donde el histórico mete una (`skippedUniq`). La señal es el
     ESTADO: en un grupo de iguales, cada pendiente se da por cubierta por una contabilizada; solo
     las pendientes que sobran (más pendientes que firmes) son cargos aparte. Sin señal —todas con
     el mismo estado— no hay nada que distinga «repetida al paginar» de «dos bizums iguales», y
     ahí mandan los k del banco: es la función de esta entrega. */
  const firme=function(tx){ const st=String(tx.status||"").trim(); return !st || /book|post/i.test(st); };
  /* El alias sin id ocupa una de las ranuras de los cargos identificados, nunca una adicional.
     Dos referencias distintas acreditan dos cargos; repetida la referencia, solo uno. Las
     ranuras de los identificados se reservan antes de repartir las del grupo sin identidad,
     conservando el criterio de Recibos: el total es el mayor de ambos recuentos, no su suma. */
  // Las referencias distintas ocupan ranuras distintas también al llegar por tandas.
  const conIds=cands.filter(function(c){return !!c.tx.id;}).sort(function(a,b){return String(a.tx.id)<String(b.tx.id)?-1:String(a.tx.id)>String(b.tx.id)?1:0;});
  const ordenadas=expenseBankIdOrdinals((s.expenses||[]).concat(conIds.map(function(c){return c.e;})),function(e,n){
    return !!(deletedSlots[keyOfExpenseLegacy(e)+(n>1?"|#"+n:"")]||deletedSlots[expenseDeletionKey(Object.assign({},e,{obOrd:n}))]);
  });
  conIds.forEach(function(c,i){c.e=ordenadas[(s.expenses||[]).length+i];});
  if(ordenGrupos.length) cands.forEach(function(c){
    const g=c.tx.id && grupos[(expenseKnownIdentity(c.e)||expenseBankOf(c.e)||c.e.ent||"")+"|"+baseKOf(c.e)];
    if(g) g.conId=Math.max(g.conId||0,obOrdinalOf(c.e));
  });
  ordenGrupos.forEach(function(k){
    const g=grupos[k];
    g.miembros.sort(function(a,b){ const ha=huella(a.tx), hb=huella(b.tx); return ha<hb?-1:(ha>hb?1:0); });
    const firmes=g.miembros.filter(function(c){ return firme(c.tx); });
    if(firmes.length && firmes.length<g.miembros.length){
      const pendientes=g.miembros.filter(function(c){ return !firme(c.tx); });
      g.miembros=firmes.concat(pendientes.slice(firmes.length));   // los descartados se quedan sin ranura
    }
    let n=g.conId||0, viejas=0;
    g.miembros.forEach(function(c){
      // Siguiente ranura libre entre 1..k; las cubiertas se saltan sin gastar miembro… pero el
      // total de ranuras es k: pasado k, el miembro sobra (ya lo teníamos).
      while(n<g.miembros.length){ n++; if(lapidaVieja(g,n)) viejas++; if(!cubierta(g,n)){ c.ord=n; break; } }
      c.saltar=viejas;
    });
  });
  /* Una nómina con nombre también puede ser la que se apuntó a mano. El parecido solo abre
     revisión: ningún nombre acredita que sean el mismo ingreso. La unicidad se comprueba en
     AMBOS sentidos antes de gastar un manual, sin elegir por orden de respuesta (UX-2909-04). */
  const reviews=new Map(), uses=new Map(), seenInc=new Set();
  (s.expenses||[]).forEach(function(e){
    if(!e||!esFilaDeBanco(e)||!(e.amount<0)||e.category!=="ingreso"||expenseIsTombstoned(e,delSet))return;
    matchInc(e).forEach(function(m){uses.set(m.id,(uses.get(m.id)||0)+1);});
  });
  cands.forEach(function(c){
    const tx=c.tx,e=c.e;
    if(!(e.amount<0)||e.category!=="ingreso")return;
    const booked=String(tx.status||"").trim().toUpperCase()==="BOOK";
    if(!booked&&!sinComercioReal(tx.merchant))return;
    if(tx.id?(seen[obReferenceKey(tx.ent,tx.id,tx.amount)]||seenLegacy[obReferenceKey("",tx.id,tx.amount)]||hasKey(e)||delSet[expenseDeletionKey(e)]||delSet[bankKOf(e)]||delSet[kOf(e)]):c.ord==null)return;
    const id=tx.id?(obReferenceKey(tx.ent,tx.id,tx.amount)):c;
    if(seenInc.has(id))return;seenInc.add(id);
    const matches=matchInc(e);if(!matches.length)return;
    if(booked)reviews.set(c,matches);
    matches.forEach(function(m){uses.set(m.id,(uses.get(m.id)||0)+1);});
  });
  /* SEGUNDA PASADA, en el orden del banco (fecha descendente): emparejar con la otra vía y
     emitir. Los con id conservan su comprobación de clave de siempre. */
  const add=[];
  cands.forEach(function(c){
    const tx=c.tx, e=c.e, review=reviews.get(c);
    if(tx.id){
      if(seen[obReferenceKey(tx.ent,tx.id,tx.amount)]||seenLegacy[obReferenceKey("",tx.id,tx.amount)])return;
      if(hasKey(e) || delSet[expenseDeletionKey(e)] || delSet[bankKOf(e)] || delSet[kOf(e)]) return;
    }else{
      if(c.ord==null) return;   // sin ranura libre: ese apunte ya está guardado o resuelto
      if(c.ord>1){ e.obOrd=c.ord; e.date=fechaConOrdinal(e.date, c.ord); }
    }
    // Lo que antes se tiraba (el cargo de un recibo) no puede gastar el gemelo de otra vía que
    // le tocaría a otro cargo. Sus iguales del mismo día sí llevan ordinal, como cualquiera.
    let gem=review?(review.length===1&&uses.get(review[0].id)===1?review[0]:null):(e.reciboId?null:gemeloOtraVia(tx, c.saltar));
    /* EL MISMO COMERCIO CON OTRO NOMBRE (i305, 18/12/2026: «duplica gastos», lo vio su pareja). El
       aviso dice «MERCADONA» y el banco «Mercadona Avda Diagonal»: la clave día|importe|nombre no casa,
       el gemelo sin comercio tampoco, y la misma compra contaba dos veces. Solo casa con salvaguardas,
       porque marcar de más esconde un gasto real y eso no se ve: un aviso (nunca otra fila del banco)
       de la misma cuenta, importe al céntimo con signo, a ≤2 días, nombre parecido (`comercioParecido`)
       y UNO solo. Con dos candidatos no se sabe cuál es, y se queda a la vista como hasta ahora. */
    if(!gem&&!review&&!e.reciboId&&tx.ent&&!sinComercioReal(tx.merchant)){
      const dia=gemeloDatos(e).dia, libres=(otrasPorImporte.get(tx.ent+"|"+Math.round(Number(tx.amount)*100))||[]).filter(function(item){
        return !usadoDup[item.i]&&Math.abs(gemeloDatos(item.e).dia-dia)<=2&&!avisoYaEmparejado(emparejados,item.e)&&comercioParecido(item.e.merchant,tx.merchant);
      });
      if(libres.length===1){ usadoDup[libres[0].i]=1; gem=libres[0].e; }
    }
    if(review) e.possibleDup=true;
    if(!review&&gemeloBancoAutomatico(e)) e.gemeloNuevo=true;
    if(gem && gem.id){ e.possibleDup=true; e.possibleDupOf=gem.id; }
    remember(e);
    if(tx.id) seen[obReferenceKey(tx.ent,tx.id,tx.amount)]=1;
    add.push(e);
  });
  if(!add.length)return null;
  const paired=reconcileGemelosAutomaticos(Object.assign({},s,{expenses:add.concat(s.expenses||[])}),s);
  const added=new Set(add.map(function(e){return e.id;}));
  return paired.expenses.filter(function(e){return added.has(e.id);});
}

/* A QUÉ RECIBO PERTENECE UN CARGO cuando casa con varios (12/10/2026). `hits` son los que da el
   predicado de siempre. Por orden: el que el motor da por pagado con ESTE cargo; si no, el de
   nombre entero dentro del comercio; si no, el primero, que es el que habría ganado el descarte.
   Con uno solo no se pregunta al motor. → id del recibo, o null si ninguno tiene id. */
function reciboNombreCasa(recibo, comercio){
  const a=recNorm(recibo), b=recNorm(comercio);
  return recFrase(a,b) || recFrase(b,a);
}
function reciboParaCargo(s, hits, e, txs){
  // El mismo recibo sale una vez por cada mes en que se cobra: se queda uno por id.
  const conId=hits.filter(function(h,i){ return h.id && hits.findIndex(function(x){ return x.id===h.id; })===i; });
  if(conId.length<2) return conId.length ? conId[0].id : null;
  const s2=Object.assign({}, s, { expenses:[e].concat(s.expenses||[]), bankTx:txs||s.bankTx||[] });
  const firme=conId.find(function(h){ return cargoDeReciboFirme(Object.assign({}, e, { reciboId:h.id }), s2); });
  const frase=firme || conId.find(function(h){ return reciboNombreCasa(h.name, e.obName!=null?e.obName:e.merchant); });
  return (frase || conId[0]).id;
}
/* ¿ES SEGURO QUE ESTE CARGO ES EL DE SU RECIBO? Solo decide la ETIQUETA: firme («Recibo: X») o
   tentativa («¿Recibo: X?»). Las cuentas no dependen de esto. Firme es el cargo con el que
   `fixedPaymentState` da por pagado el recibo Y que lleva su nombre entero por palabras
   completas: el motor también acredita por subcadena, y da «Agua» por pagada con una compra en
   «AGUACATES DEL SUR» si es la única parecida. Eso, o el segundo de dos cargos iguales, queda
   tentativo, con «No es este recibo» a mano. Los puntuales no tienen motor de pago: nombre por
   palabras completas y céntimos exactos. */
function cargoDeReciboFirme(e, s){
  const f=cargoDeRecibo(e, s);
  if(!f) return false;
  // De un recibo ya borrado no queda motor al que preguntar: fue su cargo y así se rotula.
  if(f.borrado) return true;
  /* La lista lo pregunta por cada fila marcada en CADA render, y el motor reindexa los gastos
     del mes que se le pide: con filas de dos meses a la vista eran dos pasadas por todo el
     histórico por render. Se recuerda la respuesta mientras no cambie nada de lo que el motor lee. */
  const cache=cargoDeReciboFirme.cache||(cargoDeReciboFirme.cache=new WeakMap());
  const dia=new Date().getDate();
  const otro=function(x){ return !x || x.fixed!==s.fixed || x.bankTx!==s.bankTx || x.oneoffs!==s.oneoffs || x.reciboNo!==s.reciboNo || x.accounts!==s.accounts || x.deleted!==s.deleted || x.debts!==s.debts || x.dia!==dia; };
  let c=s.expenses&&cache.get(s.expenses);
  if(otro(c)){
    const antes=cargoDeReciboFirme.ultima;
    c={expenses:s.expenses,fixed:s.fixed,bankTx:s.bankTx,oneoffs:s.oneoffs,reciboNo:s.reciboNo,accounts:s.accounts,deleted:s.deleted,debts:s.debts,dia:dia,filas:new Map()};
    /* Apuntar un gasto cambia la lista entera de referencia, pero el motor solo mira los gastos
       del MES del cargo: si lo único distinto son unas pocas filas, las respuestas de los demás
       meses siguen valiendo (medido con 20.000 gastos: 8 ms por alta en recalcular 12 filas). */
    if(s.expenses && antes && antes.expenses && !otro(antes)){
      const a=antes.expenses, b=s.expenses;
      let i=0, fa=a.length, fb=b.length;
      while(i<fa && i<fb && a[i]===b[i]) i++;
      while(fa>i && fb>i && a[fa-1]===b[fb-1]){ fa--; fb--; }
      if(fa-i+fb-i<=20){
        const mes=function(x){ return diaMadrid(x&&x.date).slice(0,7); }, tocados={};
        a.slice(i,fa).concat(b.slice(i,fb)).forEach(function(x){ tocados[mes(x)]=1; });
        antes.filas.forEach(function(firme,fila){ if(!tocados[mes(fila)]) c.filas.set(fila,firme); });
      }
    }
    if(s.expenses){ cache.set(s.expenses,c); cargoDeReciboFirme.ultima=c; }
  }
  if(c.filas.has(e)) return c.filas.get(e);
  const firme=cargoDeReciboFirmeCalc(e, s, f);
  c.filas.set(e, firme);
  return firme;
}
function cargoDeReciboFirmeCalc(e, s, f){
  if(!reciboNombreCasa(f.name, e.obName!=null ? e.obName : (e.merchant||""))) return false;
  if(!(s.fixed||[]).some(function(x){ return x===f; })) return Math.round((Number(f.amount)||0)*100)===Math.round(e.amount*100);
  const q=fixedMesCargo(s,f,e), y=q.y, m=q.m;
  if(!(y>0) || !(m>=1 && m<=12) || y*12+m>fixedHoy().t) return false;
  return reciboPagadoCon(fixedPaymentState(s,f,y,m,q.today))===fixedPaymentIdentity(expenseBankOf(e), e);
}
/* ¿ESTE COBRO QUE SE REPITE YA ES UN RECIBO? (beta 4.26.227, 11/11/2026). Gastos proponía como
   suscripción «por revisar» el agua que ya estaba en Recibos con su cargo del mes enlazado: el
   recibo se llama como lo llamó él y el banco cobra con el nombre del acreedor, así que comparar
   nombres no bastaba, y quitar del detector solo las filas marcadas dejaba los meses de antes
   formando el grupo igual. «Pasar a Recibos» habría creado el recibo dos veces. No hay regla nueva:
   es recibo el comercio de una fila marcada con un recibo vivo (`cargoDeRecibo`), el de la fila con
   la que el motor da por pagado un recibo este mes o los dos de antes (`paymentEvidenceUI`, lo mismo
   que Recibos enseña en «Ya pagados», con su ventana de días y el importe del banco), y el que se
   llama exactamente como un recibo. Compartir una palabra NO basta (`recNameMatch`): «Google One»
   escondía «GOOGLE *YOUTUBEPREMIUM» y «Casa» a «CASA DEL LIBRO CLUB», y las sacaba de la cifra
   (revisión de dinero del 11/11). → Set de `catKey` de comercios que ya son recibo. */
function subsDeRecibos(s, nowMs){
  const keys=new Set(), add=function(x){
    if(!x) return;
    [x.merchant,x.obName].forEach(function(n){ const k=catKey(n); if(k) keys.add(k); });
  };
  (s.expenses||[]).forEach(function(x){ if(x&&x.reciboId&&cargoDeRecibo(x,s)) add(x); });
  if(!(s.fixed||[]).length&&!(s.oneoffs||[]).length) return keys;
  const now=new Date(nowMs!=null?nowMs:Date.now()), ids=new Set();
  // Tres meses: los que mira `detectSubscriptions` para dar una suscripción por activa.
  for(let i=0;i<3;i++){
    const d=new Date(now.getFullYear(), now.getMonth()-i, 1), y=d.getFullYear(), m=d.getMonth()+1;
    paymentEvidenceUI(s,y,m,i===0?now.getDate():new Date(y,m,0).getDate()).byExpense.forEach(function(rel,id){
      if(rel&&rel.kind==="fixed") ids.add(id);
    });
  }
  if(ids.size) (s.expenses||[]).forEach(function(x){ if(x&&ids.has(x.id)) add(x); });
  return keys;
}
// Por comercio (`mkey`): si uno que cobra dos cosas ya es recibo, no se propone ninguna de las dos.
function subEsRecibo(s, sp, keys){
  const k=sp.mkey||sp.key;
  if(keys&&keys.has(k)) return true;
  return (s.fixed||[]).some(function(f){ return catKey(f.name)===k; });
}
// Identidad del cargo con el que el motor da por pagado un recibo; null si no es con ninguno.
function reciboPagadoCon(st){
  return st.bankTx ? fixedPaymentIdentity(st.bankTx.ent, st.bankTx) : st.proof ? st.proof.identity : st.expense ? fixedPaymentIdentity(expenseBankOf(st.expense), st.expense) : null;
}
/* MARCAR O DESMARCAR FUERA DE UN SYNC NO PUEDE MOVER EL SALDO (revisión del 12/10/2026).
   El saldo guardado se ancló contando (o sin contar) esa fila; al cambiarle la marca la cuenta
   de gasto diario pintaría el importe de más o de menos hasta el siguiente sync (medido:
   1903,71 → 1890,72 con el banco quieto). Se desplaza la base justo lo que cambia el saldo
   pintado, como hace `keepShownAcrossFlows`. Lo que SÍ cambia, a propósito, es el gastado. */
function conSaldoMostrado(antes, despues, hoy){
  const insumos=function(x){ const i=insumosSaldoGasto(x, hoy); return {injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundup:i.roundup,monthlyInvest:i.monthlyInvest}; };
  const a=insumos(antes), d=insumos(despues);
  let cambia=false;
  const accounts=(despues.accounts||[]).map(function(acc,i){
    const diff=+(saldoCuentaMostrada((antes.accounts||[])[i],a)-saldoCuentaMostrada(acc,d)).toFixed(2);
    if(Math.abs(diff)<=0.005) return acc;
    cambia=true;
    // Desplazar para no mover lo pintado no cambia con qué reglas se ancló: la marca sigue al `value`.
    return conValor(acc, +((acc.value||0)+diff).toFixed(2));
  });
  return cambia ? Object.assign({},despues,{accounts:accounts}) : despues;
}
/* El cargo del que salió la marca de pagado del recibo, o null: el de la prueba guardada ese mes o, sin ninguna, el que casa el
   extracto. Una marca de otro día es otra confirmación y no se va con él. */
function marcaDeCargo(s, f){
  const k=f.paidYm, p=k!=null && f.paymentProofs && f.paymentProofs[k];
  if(k==null) return null;
  if(p) return f.paidDay===recDay(p.date) || f.paidDay===fixedPaymentDerivedDay(s,{proof:p}) ? p.identity : null;
  const y=Math.floor((k-1)/12), m=k-y*12, st=fixedPaymentState(s, f, y, m, billsHoyDe(y,m));
  return st.bankTx && f.paidDay===fixedPaymentDerivedDay(s, st) ? reciboPagadoCon(st) : null;
}
/* «No es este recibo» desde la ficha. Pura: quita la marca, veta ese cargo para ese recibo y
   retira la prueba de pago que dependiera de él, para que el recibo vuelva a pendiente salvo que
   otro cargo lo pague. Sin esto la fila pasaba a contar como gasto y el recibo seguía pagado con
   ella: contaba en los dos sitios. → {state, e} (la fila sin marca, para subirla) o null. */
function quitarCargoDeRecibo(s, expenseId, ahora){
  const orig=((s&&s.expenses)||[]).find(function(x){ return x && x.id===expenseId; });
  if(!orig || !orig.reciboId) return null;
  const id=orig.reciboId, identity=fixedPaymentIdentity(expenseBankOf(orig), orig);
  const e=Object.assign({}, orig); delete e.reciboId;
  const ds=diaMadrid(orig.date), ym=Number(ds.slice(0,4))*12+Number(ds.slice(5,7));
  const fixed=(s.fixed||[]).map(function(f){
    if(!f || f.id!==id) return f;
    const clave=fixedPaymentClaveDe(f, ym, orig), k=clave==null ? ym : clave, p=f.paymentProofs && f.paymentProofs[k];
    // Con el cargo se va la marca de pagado que dejó, en su mes o en el anterior: el recibo salía pagado sin cargo detrás (24/12/2026).
    const suya=marcaDeCargo(s, f)===identity, prueba=p && p.identity===identity;
    if(!prueba && !suya) return f;
    const n=Object.assign({}, f);
    if(prueba){ n.paymentProofs=Object.assign({}, f.paymentProofs); delete n.paymentProofs[k]; }
    if(suya){ delete n.paidYm; delete n.paidDay; }
    // Sin `wait`: esa espera la pone el banco cuando, leído ese día, no lo trae. Puesta aquí, enlazar y arrepentirse dejaba 650 €
    // de más el día del recibo, y el mismo «No es» sin enlazar antes no (26/12/2026).
    return n;
  });
  const sin=Object.assign({}, s, { expenses:s.expenses.map(function(x){ return x===orig ? e : x; }), fixed:fixed },
    reciboNoPon(s, reciboNoClaves(id, reciboNoIdentidad(orig), orig.id), true, ahora||Date.now()));
  // Se quita una etiqueta, no un cargo: lo que se ve no cambia, haya leído el banco antes o después (25/12/2026).
  return { state:conSaldoMostrado(s, sin, hoyDelCargo()), e:e };
}
/* «No es este recibo» cuando lo pagó el extracto sin marca en la fila (revisión del 8/11/2026):
   el camino por importe no marca la fila y la prueba BOOK no la quitaba nadie, así que un cargo
   equivocado se quedaba «Ya pagado» en los dos móviles y bloqueaba enlazar el bueno. Se veta ese
   cargo para ese recibo (`reciboNo` viaja en el estado y el otro móvil deja de aceptarlo) y se
   retira la prueba y la marca de pago que salieron de él. Solo si el recibo está pagado con ESE
   cargo. → {state, e:null} o null. */
function quitarPagoDelExtracto(s, f, x, y, m, today, ahora){
  const fijo=f && (s.fixed||[]).find(function(r){ return r && r.id===f.id; });
  if(!fijo || !x) return null;
  // Lo apuntado a mano no paga el recibo: solo se veta, sin tocar su prueba ni su marca de pagado.
  const solo=isManualExpenseSource(x.source) && (reciboSinMarca(x, s)||{}).f===fijo;
  const st=fixedPaymentState(s, fijo, y, m, today), identidad=reciboPagadoCon(st);
  // También el que casó por su nombre o cobrado antes (`expense`): no cuenta en Gastos, así que tiene que poder soltarse.
  if(!solo && (!identidad || !(st.bankTx || st.expense || st.proof && st.proof.kind==="book") || identidad!==fixedPaymentIdentity(expenseBankOf(x), x))) return null;
  const claves=reciboNoClaves(fijo.id, reciboNoIdentidad(x), x.id);
  if(!solo && claves.indexOf(fijo.id+"|"+identidad)<0) claves.push(fijo.id+"|"+identidad);
  const ym=y*12+m;
  const fixed=(s.fixed||[]).map(function(e){
    if(solo || e!==fijo) return e;
    const n=Object.assign({}, e), proofs=Object.assign({}, e.paymentProofs);
    [ym, ym+1].forEach(function(k){ if(proofs[k] && proofs[k].identity===identidad) delete proofs[k]; });
    n.paymentProofs=proofs;
    if(e.paidYm===ym){ delete n.paidYm; delete n.paidDay; }
    return n;
  });
  return { state:conSaldoMostrado(s, Object.assign({}, s, { fixed:fixed }, reciboNoPon(s, claves, true, ahora||Date.now()))), e:null };
}
// La marca viaja en `source` y solo `ob`/`ob-hist` saben llevarla; y solo del banco del recibo.
// La usan quien la repone y el diálogo que lo anuncia, para que digan lo mismo.
function admiteMarcaDe(x, f){
  return !!x && !!f && !x.debtId && !metaDeGasto(x) && (x.source==="ob" || x.source==="ob-hist") && expenseBankOf(x)===accOf(f);
}
/* LO APUNTADO A MANO ES DEL RECIBO POR LO QUE DICE, NO PORQUE LO PAGUE (23/12/2026): deshacer su «no es este recibo» es
   quitar el veto y nada más. Enlazarlo escribía un pago que nadie había dicho, y con el recibo ya pagado por el extracto
   no cabía: el gasto se quedaba en Gastos sin vuelta atrás. → el estado sin el veto, o null si no es ese caso. */
function sinVetoAMano(s, x, fijo, ahora){
  const claves=x&&fijo&&isManualExpenseSource(x.source)?reciboNoDe(s, fijo.id, reciboNoIdentidad(x), x.id):[];
  if(!claves.length) return null;
  const libre=Object.assign({}, s, reciboNoPon(s, claves, false, ahora||Date.now()));
  return (reciboSinMarca(x, libre)||{}).f===fijo ? conSaldoMostrado(s, libre) : null;
}
/* CONFIRMAR A MANO EL PAGO CON UN CARGO DEL QUE SE DIJO «NO ES ESTE RECIBO» DESHACE AQUELLO: lo
   último que dijo la persona manda. Se levanta el veto (sin esto el vínculo se guardaba y el
   motor lo ignoraba) y el cargo recupera su marca, que es como estaba antes de vetarlo y como
   lo sigue teniendo el otro móvil: con el veto fuera y sin la marca, aquí contaría como compra
   y allí no. Es el ÚNICO vínculo a mano que marca; el de un cargo cualquiera deja el gastado
   como estaba (`linkFixedPayment`), que es lo que promete su diálogo. Si el vínculo no llega a
   guardarse, el recibo sigue sin pagar y la fila no admite la marca, el veto se queda. Un PUNTUAL no tiene motor de pago
   ni vínculo: deshacer su veto es solo devolverle la marca, y si no la admite no hay nada que
   deshacer. → {state, e} (la fila marcada, para subirla; null si no admite marca) o null si no
   había veto que deshacer. */
function reponerCargoDeRecibo(s, expenseId, fixedId, y, m, today, expected, ahora){
  const x=((s&&s.expenses)||[]).find(function(r){ return r && r.id===expenseId; });
  const fijo=x && (s.fixed||[]).find(function(r){ return r && r.id===fixedId; });
  const f=fijo || (x && (s.oneoffs||[]).find(function(r){ return r && r.id===fixedId; }));
  if(!f) return null;
  const identidad=fixedPaymentIdentity(expenseBankOf(x), x), claves=reciboNoDe(s, fixedId, reciboNoIdentidad(x), x.id);
  if(!claves.length) return null;
  const marcar=admiteMarcaDe(x, f);
  // El diálogo se contestó sobre OTRO cargo (la fila cambió mientras estaba abierto): no se toca.
  if(expected && expected.identity!==identidad) return null;
  if(!fijo && !marcar) return null;
  const aMano=sinVetoAMano(s, x, fijo, ahora);
  if(aMano) return { state:aMano, e:null };
  const libre=Object.assign({}, s, reciboNoPon(s, claves, false, ahora||Date.now()));
  const link=fijo ? linkFixedPayment(libre, expenseId, fixedId, y, m, today, expected) : libre;
  /* Sin el veto el motor puede darlo por pagado él solo con ese cargo: también vale. Y si ni
     se guarda el vínculo ni el motor lo da por pagado, PERO la fila admite la marca, se deshace
     igual (13/10/2026): con dos cargos iguales de un recibo fijo el motor no elige ninguno, el
     vínculo no se guardaba y «Confirmar pago» no hacía nada mientras su diálogo prometía «aquí
     no suma otra vez». Devolverle la marca es dejarlo como estaba antes del veto, que es lo que
     se promete; el recibo sigue pendiente, como lo estaba entonces. */
  if(fijo && link===libre && !marcar && reciboPagadoCon(fixedPaymentState(libre, f, y, m, today))!==identidad) return null;
  const e=marcar ? Object.assign({}, x, { reciboId:fixedId }) : null;
  const con=e ? Object.assign({}, link, { expenses:link.expenses.map(function(r){ return r===x ? e : r; }) }) : link;
  return { state:conSaldoMostrado(s, con), e:e };
}
/* EL CARGO QUE ÉL ENLAZA A UN RECIBO ES DEL RECIBO, NO DEL PRESUPUESTO (fallo de la pareja, 02/12/2026).
   Su «Lloguer» de 600 € sale de Trade Republic, su cuenta «para todo»; lo enlazó a mano y el recibo quedó
   pagado, pero la fila seguía sin marca: contaba en el Plan y otra vez en el gastado (852 € de un
   presupuesto de 350). El que casa el motor lleva la marca y no suma; el enlazado a mano, la misma regla:
   si la fila admite la marca (`admiteMarcaDe`: del banco del recibo) y la prueba de pago del mes es ESA
   fila, se marca. El saldo pintado no se mueve (`conSaldoMostrado`). Quien no lo quiera como recibo lo
   desenlaza («No es este recibo») y vuelve a ser un gasto. `soloId`: solo esa fila (el enlace a mano).
   `antes`: el estado de antes de enlazarlo. Si la fila ya restaba, el recibo recién pagado resta esos mismos euros: contra el
   estado ya enlazado, un recibo del 5 cobrado el 1 bajaba el saldo 650 € de más y deshacerlo no los devolvía (24/12/2026).
   → {state, subir} (las filas a subir con su marca). */
function marcarCargosEnlazados(s, y, m, today, soloId, antes){
  const subir=[], porId={};
  (s.fixed||[]).forEach(function(f){
    const p=f&&f.paymentProofs&&fixedPaymentStoredProof(s, f, y, m);
    if(!p||p.kind!=="expense"||!p.expenseId) return;
    const x=(s.expenses||[]).find(function(r){ return r && r.id===p.expenseId; });
    if(!x||soloId!=null&&x.id!==soloId||x.reciboId||porId[x.id]||!admiteMarcaDe(x, f)) return;
    // Solo donde cuenta dos veces: en una cuenta de recibos la fila ya no suma y se queda como está.
    // El pago seguro de la tarjeta no es gasto pero sí baja el saldo: sin la marca, lo restarían la fila y el recibo.
    if(!expenseCountsBudget(x, s)&&!(pagoDeTarjeta(x, s)==="seguro"&&expenseCountsCash(x, s))) return;
    const st=fixedPaymentState(s, f, y, m, today);
    if(!st.proof||st.proof.kind!=="expense"||st.proof.expenseId!==x.id) return;
    porId[x.id]=Object.assign({}, x, { reciboId:f.id });
    subir.push(porId[x.id]);
  });
  if(!subir.length) return { state:s, subir:subir };
  const con=Object.assign({}, s, { expenses:s.expenses.map(function(r){ return r && porId[r.id] || r; }) });
  return { state:conSaldoDeFila(s, con, antes, subir[0]), subir:subir };
}
/* Marcar o desmarcar la fila `x`: si ella movía el saldo, se sujeta al de `antes` del enlace; si no restaba (cuenta de recibos),
   como siempre. Un cargo de otro mes, también como siempre: ese saldo ya lo lleva dentro. Si el móvil va por la víspera (el cargo de
   madrugada visto desde Nueva York), la fila deja de restar hoy y el recibo no empieza hasta mañana: se pone ya la marca que pondría
   la sincronización, o esta noche enseñaría 650 de más (24/12/2026). */
function conSaldoDeFila(s, con, antes, x){
  const n=new Date(), hoy=hoyDelCargo(), r=conSaldoMostrado(s, con, hoy), ds=diaMadrid(x.date), y=Number(ds.slice(0,4)), m=Number(ds.slice(5,7)), d=recDay(ds);
  if(!antes || r===con || y*12+m!==fixedHoy().t) return r;
  return conSaldoMostrado(antes, y!==n.getFullYear() || m!==n.getMonth()+1 || d<=n.getDate() ? con : Object.assign({}, con, { fixed:con.fixed.map(function(f){
    const pd=f.id===x.reciboId ? fixedPaymentDerivedDay(con, fixedPaymentState(con, f, y, m, d)) : null;
    return pd ? Object.assign({}, f, { paidYm:y*12+m, paidDay:pd }) : f;
  }) }), hoy);
}
/* El día con el que se compara el saldo al enlazar y al deshacer: el de Madrid, que es el que lleva el cargo. Con el del móvil,
   enlazar en Madrid y deshacer en Nueva York (aún en el mes de antes) sumaba 650 que nadie había quitado: allí el recibo todavía
   no existía y la fila sí (24/12/2026). Con los dos en el mismo día no cambia nada. */
function hoyDelCargo(){
  const n=new Date(), p=madridYmdParts(+n);
  return p.d===n.getDate() && p.m===n.getMonth()+1 ? undefined : new Date(p.y, p.m-1, p.d, 12);
}
/* Los cargos del mes `ym` («2026-12», el de la fila) con los que el Plan da un recibo por pagado él solo: por el
   extracto, su prueba o el nombre. Pagan un recibo de su mes o, cobrados antes, uno del siguiente. La regla es
   `fixedPaymentState`, la que pinta «Ya pagados»: así Gastos y Recibos no pueden separarse. Lo enlazado a mano no
   entra, que lleva su marca. Se calcula una vez por mes y estado: con años de histórico se notaba. */
const RECIBOS_SIN_MARCA=new WeakMap();
/* El límite no decide qué cargo es de qué recibo, y va fuera de la clave: el gasto medio y el mes cerrado preguntan con
   el límite de CADA mes (`closedMonthBudgetStats`) y tiraban la cuenta una vez por mes, ida y vuelta (23/12/2026). */
const RECIBOS_SIN_MARCA_STATE=BUDGET_STATE.filter(function(k){ return k!=="budget"; });
/* EL RECIBO QUE ÉL TAMBIÉN APUNTÓ A MANO ES UN SOLO PAGO (22/12/2026). Un alquiler de 500 apuntado con su nombre
   contaba en Recibos y otra vez en Gastos: «faltan 750» cuando sobraban 250. La regla es la del cargo del banco
   (`fixedPaymentState`: nombre completo, céntimos exactos, mismo mes, un solo candidato, sin veto), y el recibo
   sigue por pagar hasta que lo cobre el banco: aquí solo se decide que la fila no suma en Gastos.
   Ante la duda NO se descarta el gasto, cuenta como siempre: otra categoría, otra cosa en el nombre o la nota (`reciboDichoAMano`), dos iguales, otro importe, otro mes, otro banco o efectivo,
   apuntado más de `CUOTA_DIAS` antes de su día, recibo en pausa (el Plan no lo cuenta) o ya pagado con otro cargo que
   sigue en la lista. Enlazado a mano por él, es del recibo aunque no se parezca. «No es este recibo» lo devuelve. */
function reciboApuntadoAMano(s, f, y, m, today, st, filas){
  const p=st.proof, id=reciboPagadoCon(st);
  filas=filas.filter(function(r){ return isManualExpenseSource(r.source) && expenseBankOf(r)===accOf(f); });
  if(p && p.kind==="expense") return filas.find(function(r){ return r.id===p.expenseId; });
  if(!filas.length || fixedSinCobroIn(f,y,m)) return;
  const x=fixedPaymentState(s,f,y,m,today,true).expense;
  // Con la fila del banco descartada por repetida, la única que queda es la apuntada a mano.
  if(filas.indexOf(x)>=0 && !(recDay(x.date)<dayIn(f,m,y)-CUOTA_DIAS) && !s.expenses.some(function(r){
    return r && !r.possibleDup && esFilaDeBanco(r) && (r.reciboId===f.id && diaMadrid(r.date).slice(0,7)===diaMadrid(x.date).slice(0,7) || id===fixedPaymentIdentity(expenseBankOf(r),r)); })) return x;
}
function recibosSinMarcaDeMes(s, ym){
  // La clave es lo que lee el presupuesto, que lo vigila su prueba (inicio-deps-ajustes): con un campo fuera, Gastos se quedaba con lo de antes.
  // Los campos del estado se comparan sin montar otra lista: Gastos lo pregunta varias veces por fila y en «Todo» era un tercio de la espera (22/12/2026).
  const h=Math.floor(Date.now()/36e5), a=settingsDeps(s.settings,BUDGET_SETTINGS);
  let c=RECIBOS_SIN_MARCA.get(s.expenses);
  if(!c || c.h!==h || c.r!==USER_CAT_RULES || a.some(function(v,i){ return v!==c.a[i]; }) || RECIBOS_SIN_MARCA_STATE.some(function(k){ return s[k]!==c.s[k]; })){
    c={h:h,r:USER_CAT_RULES,s:Object.assign({},s),a:a,meses:new Map(),estados:new Map(),memo:new Map(),filas:null};
    RECIBOS_SIN_MARCA.set(s.expenses,c);
  }
  let out=c.meses.get(ym);
  if(out) return out;
  out=new Map(); c.meses.set(ym,out);
  if(!c.filas){
    c.filas=new Map();
    s.expenses.forEach(function(x){
      if(!x || x.reciboId || x.debtId || x.possibleDup || !(x.amount>0) || !esFilaDeBanco(x) && !isManualExpenseSource(x.source)) return;
      const k=diaMadrid(x.date).slice(0,7), l=c.filas.get(k);
      if(l) l.push(x); else c.filas.set(k,[x]);
    });
  }
  const y=Number(ym.slice(0,4)), m=Number(ym.slice(5,7)), bancos=expenseBankEnts(s), del=expenseDeletedSet(s), cur=fixedHoy().t;
  const filas=(c.filas.get(ym)||[]).filter(function(x){ return bancos.indexOf(expenseBankOf(x))>=0; });
  if(!filas.length || !(y>0) || !(m>=1 && m<=12)) return out;
  const previo=fixedPaymentMemo; fixedPaymentMemo={s:s,m:c.memo};
  // El de la madrugada del día 1 también puede ser de un recibo del mes que acaba.
  try{ [y*12+m,y*12+m+1].concat(filas.some(function(x){ return fixedPaymentNoche(x.date); })?[y*12+m-1]:[]).forEach(function(t){
    if(t>cur) return;
    const Y=Math.floor((t-1)/12), M=t-Y*12, today=fixedHoyDe(Y,M);
    s.fixed.forEach(function(f){
      if(!f || !f.id || !occursIn(f,M,Y)) return;
      // Cada mes se mira desde él y desde el anterior: el estado del recibo es el mismo, se calcula una vez.
      let porMes=c.estados.get(f); if(!porMes) c.estados.set(f,porMes=new Map());
      let st=porMes.get(t); if(!st) porMes.set(t,st=fixedPaymentState(s,f,Y,M,today));
      const id=st.proof && st.proof.kind==="expense" ? null : reciboPagadoCon(st);
      let x=id==null ? null : filas.indexOf(st.expense)>=0 ? st.expense : (fixedPaymentExpenses(s,ym).identity.get(id)||[]).find(function(r){ return esFilaDeBanco(r) && filas.indexOf(r)>=0; });
      if(x ? !admiteMarcaDe(x,f) : t>y*12+m || !(x=reciboApuntadoAMano(s,f,Y,M,today,st,filas))) return;
      if(out.has(x)) return;
      // Solo lo que si no contaría dos veces (lo mismo que mira `expenseCountsBudget`, que pregunta aquí).
      if(CAT_NEUTRAS[x.category] || traspasoPropioDerivado(x,s) || expenseIsTombstoned(x,del) || !expenseCountsCash(x,s)) return;
      out.set(x,{f:f,y:Y,m:M,today:today});
    });
  }); } finally { fixedPaymentMemo=previo; }
  return out;
}
/* «Ya llegó: es este cargo» (#937): la marca del recibo en la fila basta, porque `fixedPaymentAdelantado`
   la lee aunque el cargo sea del mes de antes o de otra cifra, y viaja a la nube con la fila. Se
   deshace con `desmarcarCargoEnlazado`. → {state, e} o null. */
function marcarCargoAdelantado(s, expenseId, f){
  const x=((s&&s.expenses)||[]).find(function(r){ return r && r.id===expenseId; });
  if(!x||!f||x.reciboId||!admiteMarcaDe(x, f)) return null;
  const e=Object.assign({}, x, { reciboId:f.id });
  const con=Object.assign({}, s, { expenses:s.expenses.map(function(r){ return r===x ? e : r; }) });
  return { state:conSaldoMostrado(s, con), e:e };
}
// Deshacer un enlace a mano también quita la marca que le puso `marcarCargosEnlazados`. → {state, e} o null.
function desmarcarCargoEnlazado(s, expenseId, fixedId, antes){
  const x=((s&&s.expenses)||[]).find(function(r){ return r && r.id===expenseId; });
  if(!x||x.reciboId!==fixedId) return null;
  const e=Object.assign({}, x); delete e.reciboId;
  const con=Object.assign({}, s, { expenses:s.expenses.map(function(r){ return r===x ? e : r; }) });
  return { state:conSaldoDeFila(s, con, antes, x), e:e };
}
/* Desenlazar desde la ficha un cargo enlazado a mano (su prueba de pago del mes es ESA fila y lleva la
   marca de ese recibo) es lo de siempre: fuera el enlace y la marca, sin «No es este recibo». El cargo
   que casó el motor (marca sin prueba) sigue por `quitarCargoDeRecibo`. → {state, e} o null. */
function desenlazarCargoAMano(s, expenseId, y, m, today){
  const x=((s&&s.expenses)||[]).find(function(r){ return r && r.id===expenseId; }), ym=y*12+m;
  const f=x&&x.reciboId&&(s.fixed||[]).find(function(r){ return r && r.id===x.reciboId; });
  const k=f?fixedPaymentClaveDe(f, ym, x):null, p=k!=null&&f.paymentProofs[k];
  if(!p||p.expenseId!==x.id) return null;
  const l=linkFixedPayment(s, x.id, null, y, m, today);
  return l===s ? null : desmarcarCargoEnlazado(l, x.id, f.id, s);
}
/* BORRAR UN RECIBO O UN PUNTUAL DEVUELVE A GASTO NORMAL SUS CARGOS DEL PERIODO EN CURSO, y solo
   esos (13/10/2026). El periodo es el del gastado: mes natural o «Mi ciclo» (`budgetPeriodOf`).
   · Los de periodos ya cerrados conservan la marca y sus cifras: desmarcarlos todos subía el
     gastado de meses pasados (agosto 30 → 92,40) que antes de esta entrega no se movían.
   · Los del periodo en curso pierden la marca aquí y en la nube: el servidor del widget deja
     fuera todo `~recibo.` sin saber si el recibo existe, y la app contaba el cargo y el widget
     no (medido: hasta 1.200,50 € de diferencia).
   · `reciboBorrado[id]` guarda desde cuándo y cómo se llamaba. Viaja en el estado: el otro
     móvil, que aún tiene esas filas marcadas, las cuenta igual (`cargoDeRecibo`), y las de
     antes siguen diciendo de qué recibo eran.
   Fuera de un sync eso movía el saldo con el banco quieto (cuenta de gasto diario: 397,60 →
   335,20): se sujeta si había un cargo suyo marcado. → {state, subir} con las filas ya sin
   marca, para reescribir su `source`. */
function sinCargoDelPlan(s, lista, id, ahora){
  const subir=[], desde=budgetPeriodOf(s).startMs, mes=startOfMonth().getTime();
  const era=(s[lista]||[]).find(function(x){ return x.id===id; });
  if(!era) return { subir:subir, state:s };
  let delMes=false;
  const expenses=(s.expenses||[]).map(function(e){
    if(!e || e.reciboId!==id) return e;
    if(dateMs(e.date)>=mes && cargoDeRecibo(e, s)) delMes=true;
    if(dateMs(e.date)<desde) return e;
    const x=Object.assign({}, e); delete x.reciboId;
    subir.push(x);
    return x;
  });
  // `x`: las filas que pierden la marca, para devolvérsela si se pulsa «Deshacer».
  const b={ d:desde, n:era.name||"" };
  if(subir.length) b.x=subir.map(function(e){ return e.id; });
  const at=Object.assign({}, s.reciboBorradoAt);
  at[id]=Math.max(ahora||Date.now(), (at[id]||0)+1);
  const out=Object.assign({}, s, { [lista]:(s[lista]||[]).filter(function(x){ return x.id!==id; }) }, subir.length ? { expenses:expenses } : null,
    { reciboBorrado:Object.assign({}, s.reciboBorrado, { [id]:b }), reciboBorradoAt:at });
  return { subir:subir, state:(delMes || subir.length) ? conSaldoMostrado(s, out) : out };
}
/* «DESHACER» EL BORRADO DE UN RECIBO LO DEJA COMO ESTABA (13/10/2026). Plan lo devuelve con su
   MISMO id (`undoLastBill`). Sin esto `reciboBorrado` seguía diciendo «borrado» y el siguiente
   arranque lo sacaba otra vez del Plan; y, ya antes de unir nada, sus cargos del periodo se
   quedaban sin marca: el recibo de vuelta en el Plan y el gastado con su cargo dentro (102,40
   donde eran 40). Se levanta el borrado con su hora —gana a un estado más antiguo que aún lo
   traiga— y las filas que perdieron la marca al borrarlo la recuperan, aquí y en la nube. Un
   alta cualquiera (id nuevo, sin borrado que conste) es solo añadirlo. → {state, subir} */
function conReciboEnPlan(s, lista, item, ahora){
  const con=Object.assign({}, s, { [lista]:(s[lista]||[]).concat([item]) });
  const b=item && s.reciboBorrado && s.reciboBorrado[item.id];
  if(!b) return { subir:[], state:con };
  const rb=Object.assign({}, s.reciboBorrado); delete rb[item.id];
  const at=Object.assign({}, s.reciboBorradoAt);
  at[item.id]=Math.max(ahora||Date.now(), (at[item.id]||0)+1);
  const subir=[], suyas=b.x||[], mes=startOfMonth().getTime();
  let delMes=false;
  const expenses=(s.expenses||[]).map(function(e){
    if(!e) return e;
    if(e.reciboId===item.id && dateMs(e.date)>=mes) delMes=true;
    if(e.reciboId || suyas.indexOf(e.id)<0 || !admiteMarcaDe(e, item)) return e;
    const x=Object.assign({}, e, { reciboId:item.id });
    subir.push(x);
    return x;
  });
  const out=Object.assign({}, con, { reciboBorrado:rb, reciboBorradoAt:at }, subir.length ? { expenses:expenses } : null);
  return { subir:subir, state:(delMes || subir.length) ? conSaldoMostrado(s, out) : out };
}
/* EL BORRADO DE UN RECIBO SOBREVIVE A UN ESTADO MÁS ANTIGUO (13/10/2026). El estado viaja entero
   por «último que escribe», y el del móvil B —días sin abrirse, pero sellado como «más nuevo» por
   el primer guardado al arrancar— ganaba: el recibo volvía al Plan sin `reciboBorrado`, mientras
   su cargo del periodo ya estaba sin marca en la nube. Medido: B decía 40 de gastado (su fila
   seguía marcada y el recibo existía) y A y el widget 102,40. `reciboBorrado` se une con la
   regla de las lápidas y los vetos (`unionPorHora`, con `reciboBorradoAt`: gana lo último que
   se dijo, borrar o «Deshacer»; lo que no lleva hora se suma), y un recibo que consta borrado
   sale del Plan gane el estado que gane; con eso `cargoDeRecibo` da lo mismo en los dos móviles.
   Todo borrado deja constancia, tuviera o no cargos marcados: sin ella el recibo volvía igual
   desde el móvil atrasado. No tiene tope: de cada entrada depende que los cargos de meses
   cerrados sigan sin contar. El saldo pintado se sujeta igual que al borrarlo a mano.
   → el mismo estado si no hay nada que unir. */
function recibosBorradosUnion(s, local, nube){
  const a=(local&&local.reciboBorrado)||{}, b=(nube&&nube.reciboBorrado)||{};
  const vale=function(o){ return Object.keys(o).filter(function(id){ return o[id] && typeof o[id].d==="number"; }); };
  const u=unionPorHora(vale(a), local&&local.reciboBorradoAt, vale(b), nube&&nube.reciboBorradoAt);
  const igual=function(x, y){ const kx=Object.keys(x||{}), ky=Object.keys(y||{}); return kx.length===ky.length && kx.every(function(k){ return x[k]===y[k]; }); };
  let rb={}, at=u.at;
  u.lista.forEach(function(id){ rb[id]=a[id]||b[id]; });
  if(igual(rb, s.reciboBorrado)) rb=s.reciboBorrado;
  if(igual(at, s.reciboBorradoAt)) at=s.reciboBorradoAt;
  const con=(rb===s.reciboBorrado && at===s.reciboBorradoAt) ? s : Object.assign({}, s, { reciboBorrado:rb, reciboBorradoAt:at });
  if(!rb) return con;
  const fuera=function(x){ return !!(x && rb[x.id]); };
  if(!(s.fixed||[]).some(fuera) && !(s.oneoffs||[]).some(fuera)) return con;
  const sin=Object.assign({}, con, { fixed:(s.fixed||[]).filter(function(x){ return !fuera(x); }), oneoffs:(s.oneoffs||[]).filter(function(x){ return !fuera(x); }) });
  // Con algún cargo suyo marcado, el saldo pintado no puede moverse con el banco quieto.
  const suelta=(s.expenses||[]).some(function(e){ return e && rb[e.reciboId] && cargoDeRecibo(e, s); });
  return suelta ? conSaldoMostrado(s, sin) : sin;
}
// Las puertas de borrado y de alta de Plan pasan por aquí: el estado y, después, la nube.
// La subida se arma DENTRO del updater (14/12/2026): leída al acabar `set()`, con el móvil cargado React aún
// no lo había ejecutado y la marca no salía hacia la nube. Si lo corre dos veces, sale una (`unaSubida`).
function quitarDelPlan(set, lista, id){
  const sube=unaSubida(subirMarcasRecibo);
  set(function(s){ const r=sinCargoDelPlan(s, lista, id); sube(r.subir); return r.state; });
}
function ponerEnPlan(set, lista, item){
  const sube=unaSubida(subirMarcasRecibo);
  set(function(s){ const r=conReciboEnPlan(s, lista, item); sube(r.subir); return r.state; });
}
function subirMarcasRecibo(filas){
  if(cloud.enabled()) filas.forEach(function(e){ cloud.setExpenseRecibo(e).catch(function(){}); });
}
/* LAS CUOTAS DE TUS DEUDAS, EN «DEUDAS» (4.21.0).
   Idea suya del 12/9. Medido con sus datos antes de picar: NINGUNA cuota casa por nombre. El
   banco llama a la hipoteca «PRESTAMOS ADEUDO CUOTA N.…», al préstamo del piso por el nombre de
   quien lo cobra, y las de Trade Republic llegan por la NOTI como «Amazon» u «Openbank Pay». Lo que
   sí cuadra siempre es el banco, el importe AL CÉNTIMO y el día (a ±4: la hipoteca del día 1 se
   cobra el 31). Por eso se casa así, sobre gastos de cualquier vía salvo los apuntados a mano, y
   con el nombre + importe parecido como segunda red.
   · Una cuota por deuda y mes: una amortización extra el mismo mes se queda como gasto normal.
   · Ventana: los últimos `CUOTA_MESES` meses (4.22.0, 2ª tanda: «el histórico con la misma
     regla»). No hay fecha de inicio de la deuda en el Plan, así que el tope evita casar cargos
     de antes de que existiera; lo que se cuele se saca a mano y deja lápida. Mover un mes pasado
     a «Deudas» no toca el saldo de hoy (`insumosSaldoGasto` solo mira el mes en curso).
   · `state.cuotaNo`: lo que él sacó a mano de «Deudas» no se vuelve a marcar.
   · Solo cambia la categoría y pone `debtId`: NO toca el saldo (ver `expenseCountsCash`).
   Devuelve las asignaciones `{e, debtId}` sin tocar nada; `marcarCuotasDeDeuda` las aplica. */
const CUOTA_DIAS=4;
const CUOTA_MESES=12;
// El cargo de la deuda más cercano a `ms` (su mes o el contiguo) → {key, dias, importe}.
function cuotaCargoCercano(d, ms){
  const f=new Date(ms), dia=debtChargeDay(d);
  let best=null;
  [-1,0,1].forEach(function(k){
    const t=new Date(f.getFullYear(), f.getMonth()+k, 1), y=t.getFullYear(), m=t.getMonth();
    const ult=new Date(y, m+1, 0).getDate();
    const c=new Date(y, m, Math.min(dia, ult), 12).getTime();
    const dias=Math.abs(c-ms)/86400000;
    if(!best || dias<best.dias) best={ key:y+"-"+(m+1), dias:dias, importe:debtCuotaIn(d, y, m+1)+debtBalloonIn(d, y, m+1) };
  });
  return best;
}
/* LA CUOTA PAGADA A TROZOS (cobros parciales, 30/11/2026). Hay préstamos que el banco cobra en varios
   cargos: 195 € un día y 465 € otro para una cuota de 660. Un trozo no está cerca de ninguna cuota por
   importe, así que se ata a la cuota que ya ha vencido o vence en dos días: la de vencimiento más tardío
   ≤ cargo + 2 días (un trozo del 30/11 es de la cuota del 1/12, uno del 15/11 de la del 1/11). Con la del
   día más cercano, un trozo de mitad de mes caía en la del mes siguiente. → {key, y, m, importe}. */
function cuotaMesParcial(d, ms){
  const f=new Date(ms), dia=debtChargeDay(d), tope=ms+2*86400000;
  let best=null;
  [-1,0,1].forEach(function(k){
    const t=new Date(f.getFullYear(), f.getMonth()+k, 1), y=t.getFullYear(), m=t.getMonth()+1;
    const c=new Date(y, m-1, Math.min(dia, new Date(y, m, 0).getDate()), 12).getTime();
    if(c<=tope && (!best || c>best.c)) best={ c:c, key:y+"-"+m, y:y, m:m, importe:debtCuotaIn(d, y, m)+debtBalloonIn(d, y, m) };
  });
  return best;
}
// Lo que queda por cobrar de la cuota `q` con los trozos de `debtPaymentState().parcial`. Una sola regla
// para Recibos, «¿Te llega?» e Inicio: si cada una restara a su manera, sus totales dejarían de cuadrar.
function cuotaFaltaDe(q, par){ return par ? Math.max(0, Math.round((q-par.pagado)*100)/100) : q; }
// ¿Es un trozo de la cuota y no la cuota? Menos que ella y lejos de su importe: 174,48 cobrada a 175,17
// o 59 por 60 son la cuota con otro importe, no un trozo (eso lo deciden la ficha y `debtPaymentState`).
function cuotaEsTrozo(importe, amount){ return amount>0 && Math.round(amount*100)<Math.round(importe*100) && !recAmtClose(importe, amount); }
// Los números de 5 cifras o más del concepto: el número del préstamo, que el banco repite en cada cargo.
function cuotaNumeros(e){
  return String([e&&e.obName, e&&e.merchant, e&&e.concept, e&&e.note].filter(Boolean).join(" ")).match(/\d{5,}/g)||[];
}
/* UNA PALABRA EN COMÚN NO BASTA (26/12/2026). Con «Préstamo Roble» de 210 €, un café de 40,11 en «CAFE
   ROBLE» se tomaba por un trozo de la cuota y desaparecía de lo gastado. Las palabras de una deuda que no
   dicen quién cobra son de dos clases: las del TRÁMITE, que acompañan al nombre en un cargo de verdad
   («PAGO ROBLE»), y las de LO financiado, que si no están también en la deuda son un comercio («CASA ROBLE»). */
const listaDePalabras=function(x){ return new Set(x.split(" ")); };
const DEUDA_TRAMITE=listaDePalabras("prestamo prestamos cuota cuotas adeudo adeudos recibo recibos pago pagos cargo cargos financiacion "+
  "financiado credito creditos deuda deudas plazo plazos mensual mensualidad amortizacion banco cuenta cta transferencia");
const DEUDA_FINANCIADO=listaDePalabras("sintetico sintetica otro otra otros otras compra coche moto casa piso hipoteca vivienda muebles reforma estudios");
// Lo que cuelga del nombre de una empresa sin cambiar quién es: forma jurídica («S.A.U.» llega como «s a u»), país, número, el «R/» de recibo.
const DEUDA_COLETILLA_RE=/^(sau?|slu?|efc|[aceflnrsu]|del?|por|ref|bank|sucursal|en|es|espana|spain|\d{5,})$/;
// Solo prestan: su nombre ya dice que el cargo es una financiación. Ni bancos (también son una ciudad o un seguro) ni PayPal (cobra por otros).
const DEUDA_FINANCIERA_RE=/^(cetelem|cofidis|wizink|sequra|klarna|oney)$/;
// Con las abreviaturas del banco, «PTMO» y «RCBO.», y «EFC», que solo lo lleva una financiera. El «R/» no: «R. FARMACIA ROBLE» es una tienda.
const DEUDA_LO_DICE_RE=/\b(prest(amo|ec)|ptmos?\b|rcbos?\b|efc\b|[cq]uota|hipotec|financ|deudas?\b|plazos?\b|mensualidad|transf(er|\b)|traspaso|bizum|amortiz|credit(o?s?)\b)/;
/* ¿Qué más dice, aparte del nombre, que `e` es de la deuda `d`? `clave`: las palabras de quién cobra, que ya
   están todas en el cargo. Vale una de estas: comparten dos palabras; quien cobra es una financiera; el cargo dice
   préstamo, cuota, recibo… (o es una transferencia o un bizum: no es un comercio); el cargo se llama
   SOLO así, sin otra palabra que apunte a otro sitio ni categoría de compra; o ese mismo comercio ya cobró
   una cuota entera. Un trozo anterior no vale: un café mal atado arrastraría a los siguientes. */
function cuotaNombreSeguro(d, e, clave, merchant, importe, suyas){
  const n=recNorm(merchant), del=n.split(" "), suyo=recNorm(d.name).split(" ");
  let texto=recNorm([n, e.merchant, e.concept, e.note].join(" "));
  const compra=e.card || /\b(compra|tarj|targeta|tpv)/.test(texto), dePago={otros:1,deudas:1,recibos:1};
  if(compra) texto=texto.replace(/\bcredit(o?s?)\b/g,""); // «compra tarjeta crédito» es cómo se paga, no un préstamo
  return clave.length>1 || DEUDA_FINANCIERA_RE.test(clave[0]) || DEUDA_LO_DICE_RE.test(texto) || RECIBO_ADEUDO_RE.test(texto) ||
    suyo.some(function(w){ return w!==clave[0] && w!=="compra" && DEUDA_FINANCIADO.has(w) && del.indexOf(w)>=0; }) ||
    !compra && dePago[e.category||"otros"] && dePago[autoCategoryKw(n)] &&
      del.every(function(w){ return suyo.indexOf(w)>=0 || DEUDA_TRAMITE.has(w) || DEUDA_COLETILLA_RE.test(w); }) ||
    suyas.some(function(x){ return (x.debtManual || !cuotaEsTrozo(importe, Number(x.amount))) && recNorm(x.obName!=null?x.obName:x.merchant)===n; });
}
/* ¿Este cargo suelto es un trozo de la cuota de `d`? Lo identifica el nombre de la deuda, el comercio
   aprendido para ella (`cuotaAlias`) o el número de préstamo de un cargo que ya era suyo. Y entre todos
   los trozos de ese mes no pueden pasar de la cuota: lo que sobre es otra cosa (una amortización, un
   recibo), no se adivina. `ya`: céntimos ya atados a cada «deuda|mes» en esta misma pasada. */
function cuotaTrozoCasa(s, d, e, ms, ya){
  if(!d || expenseBankOf(e)!==(d.account||"sabadell")) return null;
  const c=cuotaMesParcial(d, ms);
  if(!c || !debtCuotaDelPlazo(d, d.id+"|"+c.key) || !cuotaEsTrozo(c.importe, e.amount)) return null;
  const merchant=e.obName!=null?e.obName:(e.merchant||"");
  const ak=cuotaAliasKey(e), alias=(s&&s.cuotaAlias)||{};
  const clave=recTokens(d.name||"").filter(function(w){ return !/\d/.test(w) && !DEUDA_TRAMITE.has(w) && !DEUDA_FINANCIADO.has(w); }), tm=recTokens(merchant);
  const aprendido=!!(ak && alias[ak]===d.id), nums=cuotaNumeros(e);
  const nombrada=clave.length>0 && clave.every(function(w){ return tm.indexOf(w)>=0; });
  // Casi ningún cargo del mes nombra la deuda ni trae un número: fuera antes de recorrer los gastos por él.
  if(!aprendido && !nums.length && !nombrada) return null;
  const suyas=((s&&s.expenses)||[]).filter(function(x){ return x && x!==e && x.debtId===d.id; });
  const fuerte=aprendido ||
    nums.length>0 && suyas.some(function(x){ return cuotaNumeros(x).some(function(n){ return nums.indexOf(n)>=0; }); });
  /* Por el nombre solo: TODAS las palabras de la deuda que dicen QUIÉN cobra, y que el cargo no se llame
     también como un recibo del Plan. Fuera las del trámite (préstamo, cuota, adeudo…) y las de LO
     financiado (coche, casa, piso…): con una palabra suelta, «Préstamo sintético» ataba como trozo un
     cargo de 1 € «Otro sintético» (lo-descuento-undo, 1/12/2026), y «LINEA DIRECTA SEGURO COCHE» casaba
     por «coche» con «Préstamo coche» —el seguro de 171,55 salía de Gastos (recibo-invariante, amplio #155)—;
     «coche» también lo dicen el taller o el parking. Lo que queda (Cetelem, Cofidis, el prestamista) sí
     identifica; una deuda sin palabras así solo se ata por número de préstamo o alias aprendido.
     Y un mínimo frente a la cuota, 5 % o 10 € (lo que sea menos): el banco parte la cuota cuando no llega
     el saldo, en trozos de peso (195 de 660, un 30 %); 1 € contra una cuota de 210 es una comisión o un
     redondeo, no un trozo. El «o 10 €» deja pasar trozos normales de cuotas grandes.
     Y algo más que esa palabra en común (`cuotaNombreSeguro`): «CAFE ROBLE» no es «Préstamo Roble». */
  const porNombre=!fuerte && nombrada &&
    e.amount>=Math.min(10, 0.05*c.importe) &&
    !((s&&s.fixed)||[]).some(function(f){ return f && recNameMatch(f.name||"", merchant); }) &&
    cuotaNombreSeguro(d, e, clave, merchant, c.importe, suyas);
  if(!fuerte && !porNombre) return null;
  // Con la cuota ya cobrada entera ese mes, otro cargo menor no es un trozo suyo.
  if(suyas.some(function(x){ const xm=dateMs(x.date); return isFinite(xm) && (x.debtManual || !cuotaEsTrozo(c.importe, Number(x.amount))) && cuotaCargoCercano(d, xm).key===c.key; })) return null;
  const k=d.id+"|"+c.key;
  let cts=ya[k]||0;
  suyas.forEach(function(x){
    const xm=dateMs(x.date);
    if(isFinite(xm) && !x.debtManual && cuotaEsTrozo(c.importe, Number(x.amount)) && cuotaMesParcial(d, xm).key===c.key) cts+=Math.round(Number(x.amount)*100);
  });
  // Hasta la cuota y el redondeo del banco (`CENTIMOS_REDONDEO`): 195 + 465,90 de 660,85 cierra la
  // cuota; lo que se pase de eso ya no es su trozo.
  const cts2=cts+Math.round(e.amount*100);
  return cts2<=Math.round(c.importe*100)+CENTIMOS_REDONDEO ? { key:k } : null;
}
/* ¿Este cargo es la cuota de la deuda `d`? La MISMA regla para la pasada y para el importador del
   histórico (`histClassifyCandidates`) — [[misma-regla-en-dos-sitios]]. → {key, score} o null. */
function cuotaCasa(d, ent, amount, merchant, ms){
  if(!d || ent!==(d.account||"sabadell") || !(amount>0) || !isFinite(ms)) return null;
  const c=cuotaCargoCercano(d, ms);
  const exacto=Math.abs(amount-c.importe)<=0.005 && c.dias<=CUOTA_DIAS+0.5;
  const porNombre=recAmtClose(c.importe, amount) && recNameMatch(d.name||"", merchant||"");
  if(!exacto && !porNombre) return null;
  return { key:d.id+"|"+c.key, score:(exacto?0:100)+c.dias+(sinComercioReal(merchant)?0.25:0) };
}
/* `startOfMonth()` es el día 1 en hora de la CASA (Madrid): en una máquina en UTC cae el día 31
   a las 22:00 y `getMonth()` leía el mes anterior — la ventana crecía un mes (lo cazó la CI de
   beta, no el test en local). Se lee el mes a mediodía de ese día 1, que es el mismo día en
   cualquier zona. */
function cuotaDesdeMs(){ const s=new Date(startOfMonth().getTime()+12*3600000); return new Date(s.getFullYear(), s.getMonth()-CUOTA_MESES, 1).getTime(); }
// Qué cuotas (deuda|mes) ya tienen su fila marcada.
function cuotasUsadas(debts, exps){
  const usada={};
  (exps||[]).forEach(function(e){
    if(!e || !e.debtId) return;
    const d=debts.find(function(x){ return x.id===e.debtId; });
    if(!d) return;
    // Un trozo atado (`cuotaTrozoCasa`) no gasta la cuota del mes: el resto puede llegar entero.
    const ms=dateMs(e.date), p=!e.debtManual&&isFinite(ms)&&cuotaMesParcial(d, ms);
    if(p && cuotaEsTrozo(p.importe, Number(e.amount))) return;
    usada[d.id+"|"+cuotaCargoCercano(d, ms).key]=1;
  });
  return usada;
}
/* LO QUE ÉL MARCA A MANO SE APRENDE (4.22.2, su rechazo del 13/9: «Hay una compra de Cofidis que
   es la cuota de una deuda, no la puedo cambiar manualmente? Solo funciona automáticamente»).
   Su caso no casaba por nada: la deuda ya había acabado (inactiva), el banco cobra 24,99 y el Plan
   dice 25,02, y «Cofidis» no se parece a «Financiación suelo gym». Al marcarla desde la ficha, el
   comercio de ESE banco queda apuntado a esa deuda (`state.cuotaAlias`) y el siguiente cargo igual
   entra solo, con importe parecido (`recAmtClose`) y aunque la deuda ya no esté activa.
   Un «Movimiento» sin nombre NO se aprende: casaría con cualquier cosa. */
function cuotaAliasKey(e){
  const nombre=e ? (e.obName!=null ? e.obName : (e.merchant||"")) : "";
  if(!e || sinComercioReal(nombre)) return null;
  const ent=expenseBankOf(e)||"_manual";
  const k=catKey(nombre);
  return k ? ent+"|"+k : null;
}
const CUOTA_ALIAS_DIAS=15;
/* LA CUOTA PUESTA A MANO VIAJA (23/12/2026). En una fila del banco la marca va en `source`; la del aviso del
   móvil y la apuntada a mano no la pueden llevar ahí, así que el otro aparato no se enteraba y hacía otras
   cuentas. Va en el estado, `state.cuotaMano` = {id del gasto: deuda}, y `fusionarEstado3` la junta fila a fila.
   POR ID y no por `keyOfExpense`: dos avisos iguales comparten clave, y enlazar uno marcaba también el otro.
   Quitada queda {no: clave}: `cuotaNo` es una lista entera y, si dos aparatos quitan a la vez, pierde una.
   SIN TOPE, a propósito: cada entrada es un toque suyo, y un tope tiraría el enlace más antiguo sin decirlo. */
function cuotaManoVal(s, e){
  const m=s&&s.cuotaMano, id=String(e&&e.id||"");
  return m&&id&&Object.prototype.hasOwnProperty.call(m,id)&&m[id]||null;
}
const cuotaManoNo=function(v){ return !!v&&typeof v==="object"; };
/* ¿La quitó él? Un aparato sin actualizar solo deja `cuotaNo`, que es por clave: vale si esa clave no la puso
   ya la quitada de otra fila igual. */
function cuotaManoFuera(s, e){
  const v=cuotaManoVal(s,e); if(!v||cuotaManoNo(v)) return !!v;
  const k=keyOfExpense(e);
  return (s.cuotaNo||[]).indexOf(k)>=0&&!Object.keys(s.cuotaMano).some(function(id){ const x=s.cuotaMano[id]; return cuotaManoNo(x)&&x.no===k; });
}
// → la deuda que él eligió para esa fila, o null.
function cuotaManoDe(s, e){
  const id=e&&e.amount>0&&!e.possibleDup?cuotaManoVal(s,e):null;
  return id&&!cuotaManoFuera(s,e)&&(s.debts||[]).some(function(d){ return d&&d.id===id; })?id:null;
}
const cuotaViajaEnFila=function(e){ return expenseSourceForCloud(e).indexOf("~deuda.")>=0; };
/* Y quitarla también llega: sin esto, el aparato que la recibió se la quedaba para siempre. La categoría la
   trae la nube en la lectura siguiente, que ya no encuentra una cuota que proteger. */
function cuotaManoQuita(s){
  let out=s.expenses||[];
  if(s.cuotaMano) out.forEach(function(e,i){
    if(!e||!e.debtId||!e.debtManual||e.cuotaPend||cuotaViajaEnFila(e)||!cuotaManoFuera(s,e)) return;
    if(out===s.expenses) out=out.slice();
    const y=Object.assign({}, e); delete y.debtId; delete y.debtManual; out[i]=y;
  });
  return out===s.expenses||!s.expenses?s:Object.assign({}, s, { expenses:out });
}
/* «Esto no es la cuota», dicho en la ficha. → lo que cambia del estado. */
function cuotaFuera(s, e){
  const k=keyOfExpense(e), no=s.cuotaNo||[], out={};
  if(no.indexOf(k)<0) out.cuotaNo=no.concat([k]).slice(-200);
  if(cuotaManoVal(s,e)||(e.debtManual&&!cuotaViajaEnFila(e))){ out.cuotaMano=Object.assign({}, s.cuotaMano||{}); out.cuotaMano[String(e.id)]={no:k}; }
  return out;
}
function cuotasDeDeudaPorMarcar(s){
  const todas=((s&&s.debts)||[]).filter(function(d){ return d && d.id; });
  // La última cuota se reconoce aunque ya haya dejado el saldo a 0 (revisión de dinero 234, H-A2).
  const debts=todas.filter(function(d){ return debtCuotaReciente(d); });
  const alias=(s&&s.cuotaAlias)||{};
  const hayAlias=Object.keys(alias).length>0;
  const out=[], tomado=new Set();
  const exps=(s&&s.expenses)||[];
  // Lo que él puso a mano en otro aparato, lo primero: ocupa su cuota y no compite con lo que se deduce.
  if(s&&s.cuotaMano) exps.forEach(function(e){
    const id=cuotaManoDe(s,e);
    if(id&&(e.debtId!==id||!e.debtManual)){ tomado.add(e); out.push({ e:e, debtId:id, mano:true }); }
  });
  if(!debts.length && !hayAlias) return out;
  const desde=cuotaDesdeMs();
  const no={}; ((s&&s.cuotaNo)||[]).forEach(function(k){ no[k]=1; });
  const aMano=new Map(out.map(function(a){ return [a.e,a.debtId]; }));
  const usada=cuotasUsadas(todas, aMano.size?exps.map(function(e){ return aMano.has(e)?Object.assign({},e,{category:DEUDA_CAT.id,debtId:aMano.get(e),debtManual:true}):e; }):exps);
  const cands=[], sueltos=[];
  exps.forEach(function(e){
    // Una aportación a meta ya tiene dueño: el motor no la reclama como cuota (una marca por gasto).
    if(!e || tomado.has(e) || e.debtId || cuotaManoNo(cuotaManoVal(s,e)) || cargoDeRecibo(e, s) || metaDeGasto(e) || !(e.amount>0) || e.possibleDup) return;
    // A mano, solo si ya está en «Deudas» (se re-deduce la deuda tras reinstalar).
    if(isManualExpenseSource(e.source) && e.category!=="deudas") return;
    // Un traspaso o una inversión no casa SOLO con una cuota… salvo que él ya enseñó ese comercio
    // (4.22.3, nit de Cursor: si el banco vuelve a meter Cofidis como traspaso, el alias la caza).
    const neutra=CAT_NEUTRAS[e.category] && e.category!=="deudas";
    const ms=dateMs(e.date);
    if(!(ms>=desde)) return;
    if(no[keyOfExpense(e)]) return;
    const ent=expenseBankOf(e);
    if(!neutra) sueltos.push(e);
    if(!neutra) debts.forEach(function(d){
      const c=cuotaCasa(d, ent, e.amount||0, e.obName!=null?e.obName:(e.merchant||""), ms);
      if(c && debtCuotaDelPlazo(d, c.key)) cands.push({ e:e, d:d, key:c.key, score:c.score });
    });
    const ak=hayAlias && cuotaAliasKey(e);
    const da=ak && alias[ak] && todas.find(function(x){ return x.id===alias[ak]; });
    if(da){
      const c=cuotaCargoCercano(da, ms);
      if(recAmtClose(c.importe, e.amount||0) && c.dias<=CUOTA_ALIAS_DIAS)
        cands.push({ e:e, d:da, key:da.id+"|"+c.key, score:50+c.dias });
    }
  });
  cands.sort(function(a,b){ return a.score-b.score; });
  cands.forEach(function(c){
    if(usada[c.key] || tomado.has(c.e)) return;
    usada[c.key]=1; tomado.add(c.e);
    out.push({ e:c.e, debtId:c.d.id });
  });
  /* Los trozos de una cuota (`cuotaTrozoCasa`), después de las cuotas enteras y por orden de fecha: así
     el primer trozo del mes entra antes que el segundo y la suma nunca pasa de la cuota. Un cargo que
     podría ser trozo de dos deudas no se adjudica: elegir por el orden de la lista sería adivinar. */
  const ya={};
  sueltos.filter(function(e){ return !tomado.has(e); })
    .sort(function(a,b){ return dateMs(a.date)-dateMs(b.date); })
    .forEach(function(e){
      const ms=dateMs(e.date);
      const t=debts.map(function(d){ const r=cuotaTrozoCasa(s, d, e, ms, ya); return r&&!usada[r.key]&&{ d:d, key:r.key }; }).filter(Boolean);
      if(t.length!==1) return;
      ya[t[0].key]=(ya[t[0].key]||0)+Math.round(e.amount*100);
      tomado.add(e);
      out.push({ e:e, debtId:t[0].d.id });
    });
  return out;
}
function expenseSourceActionSnapshot(s,id,era){
  const e=(s.expenses||[]).find(function(x){return x.id===id;});
  if(!e)return null;
  // Un NO remoto sólo añade protección; el resto del movimiento y sus vínculos sí invalidan el acuse tardío.
  const row=Object.assign({},e);delete row.ownTransferRejected;
  // Ni que el banco corrija la cuenta mientras se guarda: es la misma fila y la nube ya ha guardado lo que él dijo.
  delete row.obAcc;delete row.obAccAntes;
  // Con la cuenta puede venir otro día: se compara con el que tenía en su primera cuenta.
  // Y que la fecha la cambie él sí invalida el acuse: tiene que cuadrar además lo que había sin el banco. Si el día a la vista
  // es el mismo que al empezar (`era`), lo segundo no se mira: juntar copias deja un apunte viejo (26/12/2026).
  const vio=era&&era.expenses.find(function(x){return x.id===id;}),dia=(e.obAccAntes||[]).find(function(a){ return a[2]; });
  row.date=[dia?dia[2]:e.date].concat(diaSinBanco(vio&&diaMadrid(vio.date)===diaMadrid(e.date)?vio:e));delete row.obDia;
  const debts=(s.debts||[]).map(function(d){const x=Object.assign({},d);delete x.debtLinkRevision;return x;});
  return JSON.stringify([s._historyOwner||null,row,debts,s.fixed,s.oneoffs,s.cuotaNo,s.cuotaAlias]);
}
/* Aplica la pasada. Puro: devuelve `{state, marcadas}` (las filas YA marcadas, para subirlas) o
   null si no hay nada que marcar — así el efecto que la llama no entra en bucle. */
function marcarCuotasDeDeuda(s0){
  const s=s0?cuotaManoQuita(s0):s0, asig=cuotasDeDeudaPorMarcar(s);
  if(!asig.length) return s===s0?null:{ state:s, marcadas:[] };
  const por=new Map(), mano=new Set(); asig.forEach(function(a){ por.set(a.e, a.debtId); if(a.mano) mano.add(a.e); });
  const marcadas=[];
  const expenses=(s.expenses||[]).map(function(e){
    if(!por.has(e)) return e;
    const n=Object.assign({}, e, { category:DEUDA_CAT.id, debtId:por.get(e) });
    if(mano.has(e)){ n.debtManual=true; delete n.reciboId; delete n.goalId; delete n.metaPend; }   // como `marcarCuotaAMano`
    marcadas.push(n);
    return n;
  });
  const debtIds=new Set(asig.map(function(a){return a.debtId;}));
  const debts=(s.debts||[]).map(function(d){return debtIds.has(d.id)?Object.assign({},d,{debtLinkRevision:(Number(d.debtLinkRevision)||0)+1}):d;});
  return { state:Object.assign({}, s, { expenses:expenses, debts:debts }), marcadas:marcadas };
}
/* Marcar a mano desde la ficha. Puro: pone la fila en «Deudas» con esa deuda, le quita la lápida
   si la tenía y aprende el comercio. → {state, e} (la fila nueva, para subirla) o null. */
function marcarCuotaAMano(s, expenseId, debtId){
  const d=((s&&s.debts)||[]).find(function(x){ return x && x.id===debtId; });
  const orig=((s&&s.expenses)||[]).find(function(x){ return x && x.id===expenseId; });
  if(!d || !orig || !(orig.amount>0)) return null;
  // `debtManual`: la marcó él, no el motor; es la única que paga la cuota con otro importe.
  const e=Object.assign({}, orig, { category:DEUDA_CAT.id, debtId:d.id, debtManual:true, cuotaPend:true });
  // Lo que él marca a mano manda sobre la marca automática de recibo, aquí y en la nube.
  delete e.reciboId;
  // Y sobre la de meta: una marca por gasto, y la última que puso él es la que vale. En la nube la
  // cuota también gana (`expenseSourceForCloud` escribe `~deuda.` y no `~meta.`).
  delete e.goalId; delete e.metaPend;
  const k=keyOfExpense(orig);
  const out={ expenses:(s.expenses||[]).map(function(x){ return x===orig ? e : x; }) };
  // Vincular una cuota es una edición de la deuda: la copia borrada en otro móvil
  // no puede eliminar esta nueva intención ni dejar el gasto sin su identidad.
  out.debts=(s.debts||[]).map(function(x){return x.id===d.id?Object.assign({},x,{debtLinkRevision:(Number(x.debtLinkRevision)||0)+1}):x;});
  if((s.cuotaNo||[]).indexOf(k)>=0) out.cuotaNo=(s.cuotaNo||[]).filter(function(x){ return x!==k; });
  const ak=cuotaAliasKey(orig);
  if(ak){ out.cuotaAlias=Object.assign({}, s.cuotaAlias||{}); out.cuotaAlias[ak]=d.id; }
  if(!cuotaViajaEnFila(e)||cuotaManoVal(s,orig)){ out.cuotaMano=Object.assign({}, s.cuotaMano||{}); out.cuotaMano[String(orig.id)]=d.id; }
  return { state:Object.assign({}, s, out), e:e };
}
/* LAS CUOTAS QUE LA FICHA OFRECE EN «RECIBO» (feedback 1/12/2026). La hipoteca sale en Plan → Recibos
   («Pagado 195 de 660,85 · faltan 465,85») y él la busca en la baldosa «Recibo» del cargo, pero allí solo
   salían los recibos fijos: «no me deja enlazarlo». Se ofrecen las cuotas sin pagar o a medias del mes de
   ese cargo (el del vencimiento más cercano), por la misma puerta que la baldosa «Deuda»
   (`marcarCuotaAMano`). Una ya pagada no se ofrece aquí: para cambiarla está «Deuda». → [{d, falta}]. */
function cuotasEnlazablesAMano(s, x){
  if(!s || !x || !(Number(x.amount)>0) || x.possibleDup) return [];
  const ms=dateMs(diaMadrid(x.date));
  if(!isFinite(ms)) return [];
  const hoy=new Date();
  return ((s.debts||[]).filter(function(d){ return d && d.id && x.debtId!==d.id; })).map(function(d){
    const c=cuotaCargoCercano(d, ms), p=c.key.split("-"), y=+p[0], m=+p[1];
    if(c.dias>CUOTA_ALIAS_DIAS || !(c.importe>0) || !debtCuotaDelPlazo(d, d.id+"|"+c.key)) return null;
    const today=y===hoy.getFullYear()&&m===hoy.getMonth()+1 ? hoy.getDate() : (y*12+m<hoy.getFullYear()*12+hoy.getMonth()+1 ? new Date(y,m,0).getDate() : 0);
    const partes=debtCuotaPartes(s, d, y, m, today);
    return partes.paid ? null : { d:d, falta:partes.falta };
  }).filter(Boolean);
}
/* «Sí, es la cuota» desde la ficha de la deuda en Recibos (feedback 2026-11-28): cuota de 158,53 y el
   banco cobra 158,60 cada mes. Confirmar un mes y que el anterior siga dudando obligaba a ir mes a mes
   por Gastos, así que se confirman a la vez todos los cargos ya enlazados a ESA deuda con ESE importe.
   Va por `marcarCuotaAMano`, la misma puerta que la chapa de Gastos. → {state, subir:[filas]}. */
/* Cuándo la ficha ofrece «Sí, es la cuota» / «Cambiar la cuota a X» (revisión de Grok, 28/11): solo si el
   cargo lo trae el banco (`ob`) o su aviso (`macrodroid`), nunca un apunte tecleado, y si se parece de verdad
   a la cuota: como mucho 1 € o el 1 % de la cuota de diferencia (lo que sea mayor). Un cobro de 300 € con
   cuota de 158,53 no es «unos céntimos de más»: ahí solo «Ver en Deudas». */
function cuotaDudaOfrecible(x, cuota){
  if(!x||!(Number(cuota)>0)||(x.source!=="ob"&&x.source!=="macrodroid")) return false;
  const a=Math.round(Number(x.amount)*100), c=Math.round(Number(cuota)*100);
  if(!isFinite(a)||!(a>0)) return false;
  const dif=Math.abs(a-c);
  return dif>0&&dif<=Math.max(100,c/100);
}
function confirmarCobrosDeuda(s, debtId, importe){
  const c=Math.round(Number(importe)*100), borrados=expenseDeletedSet(s);
  const ids=((s&&s.expenses)||[]).filter(function(x){
    return x&&x.debtId===debtId&&x.category==="deudas"&&!x.debtManual&&!x.possibleDup&&Math.round(Number(x.amount)*100)===c&&!expenseIsTombstoned(x,borrados);
  }).map(function(x){ return x.id; });
  let st=s; const subir=[];
  ids.forEach(function(id){ const r=marcarCuotaAMano(st,id,debtId); if(r){ st=r.state; subir.push(r.e); } });
  return {state:st, subir:subir};
}
/* «Cambiar la cuota a X»: lo que cobra el banco pasa a ser la cuota. Va por `debtEditResult`, la misma
   puerta que Editar deuda (re-ancla el saldo y valida el plazo; con la cuota que amortiza, `amort` la
   sigue). Si esa puerta lo rechaza no se toca nada y vuelve el error para decirlo. Los cargos con ese
   importe quedan además confirmados: ella ya dijo que eso es la cuota, y una notificación sin
   movimiento del banco no la daría por pagada solo por casar los céntimos. → {state, subir} o {error}. */
function cambiarCuotaAlCobro(s, debtId, importe){
  const d=((s&&s.debts)||[]).find(function(x){ return x&&x.id===debtId; });
  if(!d||!(Number(importe)>0)) return {error:"plan_edit_invalid"};
  const r=debtEditResult(d,Object.assign(debtEditDraft(d),{monthly:String(Math.round(Number(importe)*100)/100)}));
  if(!r.item) return {error:r.error||"plan_edit_invalid"};
  const st=planEditCommit(s,"debts",d,r.item);
  if(st===s) return {error:"plan_edit_changed"};
  return confirmarCobrosDeuda(st,debtId,importe);
}
/* «ES APORTACIÓN A LA META X» (decisión suya del 24/10/2026). Qué cargo admite la marca:
   · del banco (`ob`/`ob-hist`): es lo único que sabe llevarla en `source` y que viaja a la nube y
     al widget. Un apunte a mano o un aviso del móvil se aportan con «Aportar» en la meta;
   · un gasto (>0) que ya se sabe que es uno: ni posible repetido ni pendiente del banco;
   · sin otra marca: la cuota de una deuda y el cargo de un recibo ya cuentan en el Plan, y
     marcarlos además como meta los sacaría dos veces (una marca por gasto). */
function metaAdmiteMarca(e){
  return !!e && esFilaDeBanco(e) && !!e.ent && e.amount>0 && !e.possibleDup && !e.autoGemelo && !e.obPending && !e.debtId && !e.reciboId;
}
/* Pone (goalId) o quita (null) la marca. Puro: no toca la meta —su progreso lo suma
   `metaAportes` al vuelo— ni la categoría, así que quitarla deja la fila como estaba. La fila
   queda `metaPend` hasta el acuse de la nube (`ackMetaWrite`): sin eso, el pull siguiente, que
   aún no se ha enterado, se la quitaría. → {state, e} (la fila nueva, para subirla) o null. */
function marcarAportacionMeta(s, expenseId, goalId){
  const orig=((s&&s.expenses)||[]).find(function(x){ return x && x.id===expenseId; });
  if(!orig) return null;
  if(goalId!=null){
    const g=((s&&s.goals)||[]).find(function(x){ return x && x.id===goalId; });
    // A una meta cumplida no se le aporta (como el reparto de la nómina); sí se puede dejar la que ya tenía.
    if(!g || (g.done && orig.goalId!==g.id) || !metaAdmiteMarca(orig) || orig.goalId===g.id) return null;
  } else if(!orig.goalId) return null;
  const e=Object.assign({}, orig);
  if(goalId!=null) e.goalId=goalId; else delete e.goalId;
  e.metaPend=true;
  return { state:Object.assign({}, s, { expenses:(s.expenses||[]).map(function(x){ return x===orig ? e : x; }) }), e:e };
}
/* La cuota puesta a mano que la nube aún no ha confirmado (14/12/2026). Sin red se perdía: nadie la
   volvía a subir. Solo cuenta mientras la fila siga siendo esa cuota. */
function cuotaSinSubir(e){ return !!e && !!e.cuotaPend && !!e.debtId && e.category===DEUDA_CAT.id; }
function ackCuotaWrite(list, e){
  let out=list;
  (list||[]).forEach(function(x,i){
    if(!x || !x.cuotaPend || x.id!==e.id || x.debtId!==e.debtId) return;
    if(out===list) out=list.slice();
    const y=Object.assign({}, x); delete y.cuotaPend; out[i]=y;
  });
  return out;
}
/* Sube la cuota y, con su acuse, la da por subida. La misma puerta para Gastos, Recibos y el reintento:
   si una no esperase el acuse, el reintento la volvería a subir con la red bien. */
const cuotaEnVuelo={};
function subirCuota(e, set){
  if(!cloud.enabled()) return;
  const marca=cuotaEnVuelo[e.id]={};
  cloud.setExpenseDeuda(e).then(function(n){
    if(n>0) set(function(p){ const l=ackCuotaWrite(p.expenses, e); return l===p.expenses?p:Object.assign({},p,{expenses:l}); });
  }).catch(function(){}).then(function(){ if(cuotaEnVuelo[e.id]===marca) delete cuotaEnVuelo[e.id]; });
}
/* La nube confirmó la marca de `e`: deja de protegerse en las filas que siguen diciendo lo mismo.
   Si entre medias él volvió a cambiarla, esa fila espera a su propio acuse. Sin cambios, el mismo
   array (ni re-render ni reescritura del histórico). */
function ackMetaWrite(list, e, goalId){
  let out=list;
  (list||[]).forEach(function(x,i){
    if(!x || !x.metaPend || x.date!==e.date || x.amount!==e.amount || x.merchant!==e.merchant || expenseBankOf(x)!==expenseBankOf(e)) return;
    if((x.goalId||null)!==(goalId||null)) return;
    if(out===list) out=list.slice();
    const y=Object.assign({}, x); delete y.metaPend; out[i]=y;
  });
  return out;
}

/* ============================================================
   RESERVAR DINERO: repartir la nómina entre metas al cobrar (2026-08-03).
   ============================================================
   Las metas (`state.goals`) son un bote aparte que no toca ninguna cuenta ni el presupuesto — por
   diseño (ver `ContributeGoalSheet` en 09-tab-debts-goals.js: "no mueve saldos de cuentas, la hucha
   de metas es un bote aparte"). Es justo lo que el usuario echaba en falta: contribuir a una meta
   no se notaba en "lo que puedes gastar", así que ahorrar Y controlar el gasto variable con la
   MISMA cuenta (su caso: Trade Republic es fondo de emergencia + round-up + inversión + gasto
   diario a la vez) no se podía ver claro.

   Reglas (`state.settings.reservaRules`): {id, name, kind:"fixed"|"pct", value, goalId}. Al
   detectarse un ingreso grande (mismo umbral que "Mi ciclo": `lastPaydayOf` en 04-tab-gastos.js,
   ≥200€ en los últimos 45 días) se calcula el reparto y el usuario CONFIRMA antes de aplicarlo
   (nunca en silencio: es dinero de verdad, aunque aquí solo sea contabilidad de la app). Al
   aplicar: cada regla suma a su meta (mismo mecanismo que "Aportar a una meta") y queda un
   registro en `state.reservaLog`, idempotente por `incomeKey` (fecha+importe+comercio del ingreso,
   igual criterio de dedup que el resto de este fichero) para no aplicar la misma nómina dos veces.

   Lo reservado YA NO cuenta como "disponible para gastar": `monthSummary` en 04-tab-gastos.js
   resta el total reservado desde el inicio del período del presupuesto antes de calcular "lo que
   te queda" — sin eso, la sensación de "esto está apartado de verdad" no existía por mucho que
   sumara a una meta. */
// Con el ordinal (12/10/2026): dos ingresos iguales del mismo día son dos cobros y cada uno
// tiene su reparto; sin el sufijo el segundo salía como «ya repartido» y no tocaba las metas.
function reservaKeyOf(income){ return String(income&&income.date).slice(0,10)+"|"+((income&&income.amount)||0)+"|"+((income&&income.merchant)||"")+obOrdinalSufijo(income); }
// Reparto de un ingreso según las reglas configuradas: el importe fijo o porcentual de cada regla,
// sin pasarse nunca del propio ingreso ni dejar ninguna meta en negativo. Ignora reglas huérfanas
// (meta borrada) o metas ya cumplidas (no tiene sentido seguir metiéndoles dinero).
function reservaPlanFor(state, incomeAmount){
  const rules=(state.settings&&state.settings.reservaRules)||[];
  const goals=state.goals||[];
  const gross=Math.abs(incomeAmount||0);
  let used=0;
  const plan=[];
  rules.forEach(function(r){
    // Las mensuales ya descuentan por periodo: repartir además el ingreso las cobraría dos veces.
    if(!r||!r.goalId||r.mensual===true) return;
    const g=goals.find(function(x){ return x.id===r.goalId; });
    if(!g||g.done) return;
    let amt=r.kind==="pct" ? gross*(Math.max(0,r.value||0)/100) : Math.max(0,r.value||0);
    amt=Math.min(amt, Math.max(0, gross-used));
    amt=+amt.toFixed(2);
    if(amt<=0) return;
    used+=amt;
    plan.push({ ruleId:r.id, goalId:g.id, name:r.name||g.name, amount:amt });
  });
  return { plan:plan, total:+used.toFixed(2), remainder:+(gross-used).toFixed(2) };
}
// ¿Ya se aplicó el reparto de ESTE ingreso? (idempotencia: una nómina, un reparto.)
function reservaAlreadyApplied(state, income){
  const k=reservaKeyOf(income);
  return (state.reservaLog||[]).some(function(x){ return x.incomeKey===k; });
}
/* El importe de una regla NUEVA, leído tal cual se escribió (INC-0410, rechazo de la 4.26.87).
   Antes era `parseFloat(texto.replace(',','.'))`: «1.200» se guardaba como 1,2 y la fila decía
   «1 € fijos»; «1.200,50» y «1,200.50», lo mismo. Una regla de mil doscientos apartaba un euro.
   Sigue el criterio de `amountOf` en el plan de ahorro (review 23/9): el separador que NO es el
   decimal del idioma vale de miles solo si deja grupos de tres cifras. Pero aquí se valida la
   cadena ENTERA antes de leerla, en vez de limpiar lo que sobra: «-10», «abc10», «1e3» o «1.2.3»
   no son un importe y limpiarlos los convertía en dinero con buena pinta. Lo dudoso también se
   rechaza —«1,200» con decimal coma puede ser mil doscientos o 1,2— porque adivinar es justo el
   fallo que se corrige. Devuelve el número o null; no acota: eso lo decide quien llama. */
function reservaImporteDe(raw, decimalSep){
  const s=String(raw==null?"":raw).trim();
  const dec=decimalSep||(typeof numPadDecSep==="function"?numPadDecSep():",");
  let ent, frac="", m;
  if(/^\d+$/.test(s)) ent=s;
  else if((m=/^(\d{1,3}(?:[.,]\d{3})+)([.,]\d{1,2})?$/.exec(s))){
    const seps=m[1].replace(/\d/g,""), mil=seps.charAt(0);
    if(seps.split("").some(function(c){ return c!==mil; })) return null;
    if(m[2] ? m[2].charAt(0)===mil : (seps.length===1 && mil===dec)) return null;
    ent=m[1].split(mil).join(""); frac=m[2]?m[2].slice(1):"";
  }
  else if((m=/^(\d+)[.,](\d{1,2})$/.exec(s))){ ent=m[1]; frac=m[2]; }
  else return null;
  // Los céntimos se cuentan en entero exacto. Si no caben, o el número que los representa no
  // vuelve a dar esos mismos céntimos, no hay importe: guardar «casi lo escrito» es inventar dinero.
  const cents=BigInt(ent)*BigInt(100)+BigInt((frac+"00").slice(0,2));
  if(cents>BigInt(Number.MAX_SAFE_INTEGER)) return null;
  const n=Number(cents)/100;
  return Math.round(n*100)===Number(cents)?n:null;
}
/* En qué punto está el reparto, para el aviso de cobro Y para el editor de reglas. Los dos leen
   de aquí a propósito: con la nómina ya repartida, añadir otra regla no hacía nada visible y la
   pantalla no decía por qué (su rechazo del 3/10). Si cada uno calculara su estado, acabarían
   contando cosas distintas. No cambia qué ingreso cuenta ni reparte nada: solo lo nombra.
   `cycle` es lo que devuelve `lastPaydayOf`, ya calculado por quien llama (lo memoiza). */
function reservaEstadoDe(state, cycle){
  // Solo las reglas por ingreso: una mensual no espera ningún cobro y no debe anunciar uno.
  const rules=((state.settings&&state.settings.reservaRules)||[]).filter(function(r){ return !(r&&r.mensual===true); });
  if(!rules.length) return { estado:"sinReglas" };
  const income=cycle&&cycle.inc;
  if(!income) return { estado:"sinCobro" };
  if(reservaAlreadyApplied(state,income)) return { estado:"repartido", income:income };
  if(((state.reservaDismissed)||[]).indexOf(reservaKeyOf(income))!==-1) return { estado:"descartado", income:income };
  const plan=reservaPlanFor(state, income.amount);
  // Hay cobro, pero el plan sale vacío. No es «pendiente», y el porqué no se sabe desde aquí
  // (meta cumplida, borrada, o una regla antigua a 0): quien lo pinte no debe afirmar ninguno.
  if(!plan.plan.length) return { estado:"sinPlan", income:income };
  return { estado:"pendiente", income:income, plan:plan };
}
// ¿Existe esa meta y sigue sin cumplir? Es a lo único a lo que una regla NUEVA puede apuntar.
function reservaMetaActiva(state, goalId){
  return !!goalId && (state.goals||[]).some(function(g){ return g && g.id===goalId && !g.done; });
}
// Alta de una regla, sobre el estado del momento de escribir y no sobre el que vio el formulario:
// si la meta ya no vale, no se escribe nada. No toca ni reordena las reglas que ya había.
// Una regla mensual descuenta y aporta en esta misma escritura (ver `applyReservaMensual`).
function addReservaRule(state, rule, nowMs){
  if(!rule || !reservaMetaActiva(state,rule.goalId)) return state;
  const rules=(state.settings&&state.settings.reservaRules)||[];
  // La misma alta dos veces (doble toque, updater repetido sobre un estado ya escrito) es una.
  if(rules.some(function(r){ return r&&r.id===rule.id; })) return state;
  const next=Object.assign({},state,{settings:Object.assign({},state.settings,{reservaRules:rules.concat([rule])})});
  return rule.mensual===true ? applyReservaMensual(next,nowMs) : next;
}
// Editar no borra ni recrea: el asiento anterior pertenece a su regla y meta originales.
// La copia que abrió el formulario evita pisar cambios de nube o revivir una regla borrada.
function reservaRuleSame(a,b){
  if(a===b) return true;
  if(!a || !b || typeof a!=="object" || typeof b!=="object" || Array.isArray(a)!==Array.isArray(b)) return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(function(k){ return Object.prototype.hasOwnProperty.call(b,k)&&reservaRuleSame(a[k],b[k]); });
}
function editReservaRule(state, before, patch, nowMs){
  const rules=(state.settings&&state.settings.reservaRules)||[];
  const matches=rules.filter(function(r){ return r&&before&&r.id===before.id; });
  if(matches.length!==1 || !reservaRuleSame(matches[0],before)) return state;
  if(!patch || !reservaMetaActiva(state,patch.goalId) || (patch.kind!=="fixed"&&patch.kind!=="pct") ||
    typeof patch.value!=="number" || reservaImporteDe(String(patch.value),".")!==patch.value || patch.value<=0 || (patch.kind==="pct"&&patch.value>100)) return state;
  const rule=Object.assign({},matches[0],{name:patch.name||"",kind:patch.kind,value:patch.value,goalId:patch.goalId});
  if(reservaRuleSame(rule,matches[0])) return rule.mensual===true?applyReservaMensual(state,nowMs,rule.id):state;
  const next=Object.assign({},state,{settings:Object.assign({},state.settings,{reservaRules:rules.map(function(r){ return r===matches[0]?rule:r; })})});
  return rule.mensual===true ? applyReservaMensual(next,nowMs,rule.id) : next;
}
// Borrar la configuración no liberaba el presupuesto ya apartado (INC-0310-01). El asiento
// inverso conserva la aportación, su fecha y la identidad de nómina, también para lectores
// antiguos de nube/widget que suman el mismo registro. No es un movimiento bancario.
function removeReservaRule(state, ruleId){
  const rules=(state.settings&&state.settings.reservaRules)||[];
  if(!rules.some(function(r){ return r.id===ruleId; })) return state;
  const log=state.reservaLog||[];
  const releases=reservaLiberaciones(log,ruleId,function(){ return uid(); });
  return Object.assign({},state,{
    settings:Object.assign({},state.settings,{reservaRules:rules.filter(function(r){ return r.id!==ruleId; })}),
    reservaLog:releases.length?log.concat(releases):state.reservaLog
  });
}
/* Una regla que ya no está y sigue restando del presupuesto (hotfix 18/10/2026). En una cuenta
   real quedó apartado lo de una regla por ingreso que se borró sin su asiento inverso: el
   presupuesto del mes seguía bajado y quitar la regla «no se deshacía». Por qué camino se perdió
   no se sabe desde aquí, así que no se adivina: lo que sigue reservado por una regla que no existe
   se libera con el MISMO criterio que al borrarla. El id sale del asiento original y no de `uid()`:
   dos móviles que lo arreglen a la vez escriben el mismo asiento, no dos liberaciones. PURA; sin
   huérfanos devuelve el MISMO estado (ni re-render ni reescritura). */
function liberarReservasHuerfanas(state){
  const log=state&&state.reservaLog;
  if(!Array.isArray(log) || !log.length) return state;
  const vivas=Object.create(null);
  ((state.settings&&state.settings.reservaRules)||[]).forEach(function(r){ if(r&&r.id) vivas[r.id]=true; });
  const huerfanas=[];
  log.forEach(function(x){ if(x&&typeof x.ruleId==="string"&&x.ruleId&&!vivas[x.ruleId]&&huerfanas.indexOf(x.ruleId)===-1) huerfanas.push(x.ruleId); });
  let releases=[];
  huerfanas.forEach(function(id){ releases=releases.concat(reservaLiberaciones(log,id,function(x){ return "release|"+x.id; })); });
  if(!releases.length) return state;
  return Object.assign({},state,{reservaLog:log.concat(releases)});
}
// Los asientos inversos de una regla: lo que sigue reservado por ella y puede comprobarse.
function reservaLiberaciones(log, ruleId, idOf){
  const ids=Object.create(null), released=Object.create(null), originals=Object.create(null);
  log.forEach(function(x){
    if(!x) return;
    if(typeof x.id==="string" && x.id) ids[x.id]=(ids[x.id]||0)+1;
    if(typeof x.releaseOf==="string" && x.releaseOf) released[x.releaseOf]=true;
    if(x.ruleId===ruleId&&typeof x.id==="string"&&x.id&&typeof x.amount==="number"&&x.amount>0) originals[x.id]=true;
  });
  // Una configuración puede reaparecer sin perder el log. La identidad del asiento manda:
  // ni duplicados ni liberaciones parciales se vuelven a compensar (revisión INC-0310-01).
  // Sin vínculo comprobable en un descuento anterior, no sabemos qué sigue reservado.
  const unknown=log.some(function(x){ return x&&x.ruleId===ruleId&&
    (typeof x.amount!=="number" || !isFinite(x.amount) || (x.amount<0 && !originals[x.releaseOf])); });
  return log.filter(function(x){ return !unknown&&x&&x.ruleId===ruleId&&
    typeof x.id==="string"&&x.id&&ids[x.id]===1&&!released[x.id]&&!x.releaseOf&&
    typeof x.amount==="number"&&isFinite(x.amount)&&x.amount>0&&
    typeof x.incomeKey==="string"&&x.incomeKey&&x.date!=null&&isFinite(new Date(x.date).getTime()); }).map(function(x){
    return Object.assign({},x,{id:idOf(x),amount:-x.amount,releaseOf:x.id,releasedAt:new Date().toISOString()});
  });
}
// Aplica el reparto: suma cada meta (mismo efecto que "Aportar a una meta") y deja el registro que
// hace que se descuente del presupuesto. Función PURA — devuelve el nuevo estado sin mutar `state`.
function applyReserva(state, income, plan, bankEnt){
  if(!plan || !plan.length) return state;
  if(reservaAlreadyApplied(state,income)) return state;
  const k=reservaKeyOf(income);
  let goals=(state.goals||[]).slice();
  // `vio`: qué escritura de la meta conocía quien asienta. Es lo que distingue un asiento que entró sin saber del total puesto a mano.
  const log=(state.reservaLog||[]).slice();
  plan.forEach(function(p){
    const x={ id:uid(), ruleId:p.ruleId, goalId:p.goalId, name:p.name, amount:p.amount, date:income.date, incomeKey:k };
    goals=goals.map(function(g){
      if(g.id!==p.goalId) return g;
      const vio=goalSyncMarcaId(g); if(vio) x.vio=vio;
      g=goalSyncAntesDeAsentar(Object.assign({},state,{reservaLog:log}),g,x.id);
      const ns=Math.max(0,(g.saved||0)+p.amount);
      return Object.assign({},g,{saved:ns, fromBank:bankEnt||g.fromBank, done:ns>=g.target, doneAt:(ns>=g.target&&!g.doneAt)?new Date().toISOString():g.doneAt});
    });
    log.push(x);
  });
  return Object.assign({},state,{goals:goals, reservaLog:log});
}
/* REGLA MENSUAL: descontar y aportar al guardar (decisión del dueño, 4/10; rechazo de la 4.26.87).
   Con el reparto por ingreso, crear una regla no hacía nada hasta el siguiente cobro y pedía
   elegirlo y confirmarlo aparte: él esperaba ver el descuento en el presupuesto del mes y la
   aportación en la meta nada más guardar. Una regla con `mensual:true` hace las dos cosas en la
   MISMA escritura, una vez por mes, sin ingreso de por medio.
   · La identidad es regla + mes natural de Madrid, el mismo calendario del resto del dinero. No
     depende de la vista del presupuesto: si colgara del inicio del periodo, pasar de «mes» a «mi
     ciclo» o corregir el cobro que lo abre cambiaría la clave y aportaría otra vez (revisión del
     coordinador, 4/10). Tampoco de la zona del móvil: el mismo instante da el mismo mes en todos.
   · El id del asiento ES esa identidad: repetir el updater, recargar u otro móvil no la duplican.
     Un asiento ya liberado al borrar la regla sigue ocupando su identidad: no se vuelve a aportar.
   · El porcentaje es sobre el presupuesto mensual BRUTO (`state.budget`), nunca sobre lo que
     dejó otra regla. Sin presupuesto conocido no hay base: no se aporta ni se inventa una.
   · No crea movimientos ni toca `expenses`. Las reglas sin `mensual` conservan su contrato. */
function reservaMensualClave(nowMs){ return madridYmdParts(nowMs!=null?nowMs:Date.now()).ym; }
// Lo que aportaría una regla mensual ahora, o por qué no: «meta» (borrada o cumplida),
// «base» (porcentaje sin presupuesto conocido) o «importe» (no sale un importe positivo).
function reservaMensualImporte(state, rule){
  if(!rule || !reservaMetaActiva(state,rule.goalId)) return { amount:null, motivo:"meta" };
  const v=typeof rule.value==="number"&&isFinite(rule.value)?rule.value:0;
  if(rule.kind==="pct"){
    const base=typeof state.budget==="number"&&isFinite(state.budget)&&state.budget>0?state.budget:null;
    if(base==null) return { amount:null, motivo:"base" };
    const a=Math.round(base*v)/100;
    return a>0 ? { amount:+a.toFixed(2) } : { amount:null, motivo:"importe" };
  }
  return v>0 ? { amount:+v.toFixed(2) } : { amount:null, motivo:"importe" };
}
// Aplica las reglas mensuales que aún no tienen asiento en este mes. PURA; si no hay nada que
// aplicar devuelve el MISMO estado (ni re-render ni reescritura).
function applyReservaMensual(state, nowMs, onlyId){
  const rules=((state.settings&&state.settings.reservaRules)||[]).filter(function(r){ return r&&r.mensual===true&&r.id&&(!onlyId||r.id===onlyId); });
  if(!rules.length) return state;
  const now=nowMs!=null?nowMs:Date.now();
  if(!isFinite(now)) return state;
  const clave=reservaMensualClave(now);
  const hechos=Object.create(null);
  (state.reservaLog||[]).forEach(function(x){ if(x&&typeof x.id==="string") hechos[x.id]=true; });
  const vivas=Object.create(null);
  ((state.settings&&state.settings.reservaRules)||[]).forEach(function(q){ if(q&&q.id) vivas[q.id]=true; });
  let goals=state.goals||[];
  const nuevos=[];
  rules.forEach(function(r){
    const id="mensual|"+r.id+"|"+clave;
    if(hechos[id]) return;
    const st=Object.assign({},state,{goals:goals});
    const imp=reservaMensualImporte(st,r);
    if(imp.amount==null) return;
    hechos[id]=true;
    /* Apagar y encender el interruptor de una meta el mismo mes crea una regla NUEVA (otro id) para la misma meta: sin esto
       acreditaba otra vez lo que la anterior ya había aportado (H1). Lo que ya aportaron y reservaron las reglas ya borradas de
       ESA meta este mes se descuenta: la meta solo recibe la diferencia y el presupuesto solo vuelve a bajar lo que quedó libre.
       Sin asiento que escribir no se acredita nada (el asiento es lo que impide repetir el abono). */
    let yaAportado=0, yaReservado=0;
    (state.reservaLog||[]).forEach(function(x){
      if(!x||x.goalId!==r.goalId||x.mensual!==clave||typeof x.amount!=="number"||!isFinite(x.amount)||vivas[x.ruleId]) return;
      yaReservado+=x.amount; if(x.amount>0&&!x.releaseOf) yaAportado+=(typeof x.aportado==="number"&&isFinite(x.aportado)?x.aportado:x.amount);
    });
    const aporta=Math.max(0,+(imp.amount-yaAportado).toFixed(2)), reserva=Math.max(0,+(imp.amount-yaReservado).toFixed(2));
    if(!(reserva>0)) return;
    let vio="";
    goals=goals.map(function(g){
      if(g.id!==r.goalId) return g;
      vio=goalSyncMarcaId(g);
      if(!(aporta>0)) return g;
      g=goalSyncAntesDeAsentar(Object.assign({},state,{reservaLog:(state.reservaLog||[]).concat(nuevos)}),g,id);
      const ns=+((g.saved||0)+aporta).toFixed(2);
      return Object.assign({},g,{saved:ns, done:ns>=g.target, doneAt:(ns>=g.target&&!g.doneAt)?new Date(now).toISOString():g.doneAt});
    });
    const g0=(state.goals||[]).find(function(g){ return g.id===r.goalId; });
    // `incomeKey` lleva la misma identidad: es lo que exige la reversión al borrar la regla y
    // nunca coincide con la clave de un ingreso real, que empieza por su fecha.
    const x={ id:id, ruleId:r.id, goalId:r.goalId, name:r.name||(g0&&g0.name)||"", amount:reserva,
      date:new Date(now).toISOString(), incomeKey:id, mensual:clave, aportado:aporta };
    if(vio) x.vio=vio;
    nuevos.push(x);
  });
  if(!nuevos.length) return state;
  return Object.assign({},state,{goals:goals, reservaLog:(state.reservaLog||[]).concat(nuevos)});
}
/* ¿El pull de estado LEYÓ de verdad la nube? Que la promesa termine bien no basta: si llega un
   estado con forma inválida, `syncFromCloud` conserva lo local y lo resube, y eso también
   «termina bien» sin haber leído nada fiable (revisión del coordinador, 4/10: la meta pasaba de
   100 a 200 con la nube corrupta). Vale un estado válido, y vale que aún no exista ninguno
   (primera cuenta: no hay otro dispositivo al que pisar). «No existe» es SOLO que no haya fila
   o que su dato sea `null`: un `false`, un 0, un texto vacío o un dato ausente no prueban
   nada y no son un estado. */
function reservaMensualNubeLeida(cloudPack){
  if(cloudPack==null) return true;
  return cloudPack.data===null || validCloudState(cloudPack.data);
}
/* La validez de la lectura es de CADA pull, no de la app: dos `syncFromCloud` pueden solaparse
   (arranque, vuelta, conflicto) y, con un dato compartido, uno inválido que termina tarde se
   acreditaría con la lectura válida de otro que luego falló (revisión del coordinador, 4/10).
   Cada invocación crea su puerta: solo vale si ESE pull terminó bien y ESE pull leyó. */
function reservaMensualPuerta(){
  let leido=false;
  return {
    lee:function(cloudPack){ leido=reservaMensualNubeLeida(cloudPack); },
    vale:function(ok){ return !!ok && leido; }
  };
}
// ¿Queda alguna regla mensual por asentar este mes? Lo pregunta la vuelta a primer plano ANTES de
// pedir nada a la nube: con todo al día (o sin reglas) no hay ni consulta ni escritura.
function reservaMensualPendiente(state, nowMs){ return applyReservaMensual(state,nowMs)!==state; }
// Total reservado desde `fromMs` — lo que hay que restar del presupuesto del período que se esté
// mirando, para que lo apartado se note de verdad en "lo que puedes gastar".
function reservedSince(state, fromMs, hastaMs){
  /* Dos cosas a la vez, y las dos hacen falta (fusion 2026-09-08):
     · Ventana con tope superior opcional, para el informe del mes cerrado.
     · La fecha se parsea AQUI y no con `dateMs`: `dateMs` devuelve `Date.now()` cuando no
       entiende el texto, asi que una reserva con fecha corrupta se colaba como si fuera de HOY
       y restaba de este mes. El servidor (`reservadoDesde`) exige `isFinite` y la descarta, o
       sea que la app ensenaba MENOS presupuesto que el widget por un dato roto. Ante una
       reserva que no sabemos de cuando es, no inventamos que es de este mes. */
  const endMs=(hastaMs!=null && isFinite(hastaMs)) ? Number(hastaMs) : Infinity;
  return (state.reservaLog||[]).reduce(function(a,x){
    const ms=new Date(x&&x.date).getTime();
    if(!isFinite(ms) || ms<fromMs || ms>=endMs) return a;
    return a+(x&&x.amount||0);
  },0);
}
// Lo añadido desde la despensa en esa misma ventana, en positivo: `reservedSince` ya lo lleva descontado.
function despensaSince(state, fromMs, hastaMs){
  return +(-reservedSince({reservaLog:(state.reservaLog||[]).filter(esDespensa)},fromMs,hastaMs)).toFixed(2)||0;
}
/* `mode` dice qué se compara con el límite: "net" gasto − ingresos (Mi ciclo, o Balance en un
   informe), "split" gasto bruto y "mes" gasto − ingresos SIN la nómina (`nomina`, lo que de
   `income` es nómina). El mes natural es "mes" desde el 26/10/2026, decisión del dueño: un Bizum
   recibido o una devolución devuelven margen al límite, la nómina no. Con el neto entero la
   nómina dejaba el mes a 0 % (INC-2909-02) y con el bruto los Bizums de una cena adelantada no
   devolvían nada («gastos 422 € por encima» con 486 € recibidos).
   En "mes" el margen NO pasa del límite: unos ingresos mayores que el gasto dejan lo gastado a 0,
   no convierten 1.500 € de límite en 1.900 € «para gastar». El límite es un tope de gasto que él
   eligió.
   MI CICLO TAMBIÉN TIENE TOPE (feedback 2026-11-28, pareja del dueño en producción): el «neto sin
   tope» de la 4.26.73 dejaba que una entrada grande que no era la nómina —la llegada a otro banco
   de la nómina que se pasaba ella misma— bajara lo gastado a −567 €: el widget decía «Pots gastar
   1.217 €» de un límite de 650 € e Inicio «0 %» cuando en realidad se había pasado. En el ciclo
   devuelve margen lo que reembolsa un gasto del ciclo (Bizums de una cena, devoluciones), y eso
   nunca deja más margen que el límite entero; un ingreso grande genérico (`nomina`, ver
   `monthBudgetStats`) no devuelve nada, como la nómina en el mes. Lo pide `ciclo`: el Balance de
   un informe mensual ("net" sin ciclo) conserva su neto. */
function budgetStatsFromAmounts(spent,income,budgetRaw,reserved,mode,nomina,ciclo){
  const budget=budgetRaw>0?Math.max(0,+(budgetRaw-reserved).toFixed(2)):null;
  const balance=income-spent;
  const against=mode==="net"&&!ciclo?(spent-income)
    :mode==="mes"||mode==="net"?Math.max(0,+(spent-(income-(nomina||0))).toFixed(2)):spent;
  const shown=mode==="net"?Math.abs(balance):spent;
  const remaining=budget==null?null:budget-against;
  return {spent:spent, income:income, balance:balance, mode:mode, budget:budget, reserved:reserved,
    remaining:remaining, against:against, shown:shown};
}
/* Lo que unas sumas de `monthBudgetStats` comparan con el límite, con la regla del periodo: neto en
   Mi ciclo y sin la nómina en el mes natural. La cifra grande puede seguir la preferencia (Balance
   o Gastos), pero el margen es este en todas partes: la línea de Gastos, la tarjeta y la imagen del
   mes cerrado. Con su propia regla cada una, el 1/11 diría «128 % del presupuesto» de un octubre que
   se vio entero «64 € por debajo» (revisión 26/10/2026). */
function limiteDeStats(bs, state){
  return budgetStatsFromAmounts(bs.spent,bs.income,typeof state.budget==="number"?state.budget:0,bs.reserved,bs.cycle?"net":"mes",bs.nomina,bs.cycle);
}
// El presupuesto cambia de ventana solo con la preferencia activada y un cobro real.
// Los informes con fecha explícita conservan sus meses naturales ya cerrados.
function budgetPeriodOf(state, nowMs){
  const now=nowMs!=null?nowMs:Date.now();
  const payday=nowMs==null && state.settings&&state.settings.budgetCycle
    ? budgetPaydayOf(state, now) : null;
  const monthStart=inicioDeMesMs(now);
  const tomorrow=new Date(now); tomorrow.setHours(24,0,0,0);
  // El día futuro del mismo mes cuenta; el del siguiente pertenece a SU mes de Madrid.
  return {startMs:payday?payday.start.getTime():monthStart, cycle:payday,
    todayEndMs:payday?tomorrow.getTime():inicioDeMesMs(monthStart+35*864e5)};
}
/* EL MES DE RECIBOS CON «MI CICLO» (relevo de cobros parciales, 30/11/2026). Gastos abría el ciclo en la
   nómina y Recibos seguía en el mes natural: cobrada la nómina del 28/11, Gastos ya estaba en el ciclo de
   diciembre y Recibos seguía enseñando noviembre. Se lee el MISMO ciclo (`budgetPeriodOf`, sin copiar su
   regla) y el mes de Recibos es el que ocupa la mayor parte del ciclo: el del día 15 desde la nómina.
   `today` dice qué parte de ese mes ha llegado: hoy si es el mes real, 0 si es el siguiente (de él aún no ha
   vencido nada) y su último día si es el anterior (una nómina que se retrasa). Sin ciclo devuelve `totals`
   tal cual, así que nada cambia para quien no lo usa. */
function planMesDeCiclo(state, totals){
  const per=totals&&state&&budgetPeriodOf(state);
  if(!per||!per.cycle) return totals;
  const mid=new Date(per.startMs+15*864e5), y=mid.getFullYear(), m=mid.getMonth()+1;
  const dif=(y*12+m)-(totals.curYear*12+totals.curMonth);
  if(dif===0) return totals;
  const today=dif>0?0:new Date(y,m,0).getDate();
  return Object.assign({}, totals, { curMonth:m, curYear:y, today:today });
}
/* Lo que UNA fila aporta al presupuesto del periodo: >0 gasto, <0 ingreso, 0 nada. La ventana
   de fechas la pone quien llama. Sale de `monthBudgetStats` para que Gastos v5 acumule la cifra
   POR DÍA con la misma regla (20/10/2026): una copia de estas condiciones en la pantalla acabaría
   separándose de Inicio, como ya pasó con las copias del gastado del mes en `totals`. */
function budgetRowSigned(e, state, period, delSet){
  // La nómina abre el ciclo; en modo balance no añade otro presupuesto encima del elegido.
  if(esNominaDelCiclo(e,period.cycle)) return 0;
  // Los ingresos reales del ciclo pueden llegar a otro banco: cuentan para el
  // balance elegido por el dueño, incluso si superan las compras del período.
  if(period.cycle && e.amount<0){
    if(CAT_NEUTRAS[e.category] || e.possibleDup || expenseIsTombstoned(e,delSet) || traspasoPropioDerivado(e,state)) return 0;
    // El abono de un pago seguro de la tarjeta es su otra mitad, no dinero que entra.
    if(pagoDeTarjeta(e,state)==="seguro") return 0;
    /* Un ingreso grande genérico que no abre el ciclo (`esIngresoGrandeDeCiclo`) no devuelve margen y
       tampoco suma aquí: si sumara, la cabecera de Gastos y los días saldrían «+496 € a tu favor» con
       un margen que lo aparta (fallo 01/12/2026, 600 € de TR). UNA regla para el margen y la cifra. */
    if(esIngresoGrandeDeCiclo(e,state,period.cycle.inc)) return 0;
    if(deshaceCargoQueNoCuenta(e,state)) return 0;
    return e.amount;
  }
  // El gasto conserva la selección de bancos diarios; el mes natural y el widget no cambian.
  if(!expenseCountsBudget(e, state)) return 0;
  return e.amount>0||e.amount<0 ? e.amount : 0;
}
/* ¿Esta entrada de dinero es de las que Gastos RESTA de lo gastado (los «otros ingresos» de su línea)? Entra en el
   banco del día a día y no es la nómina: en el mes natural, la nómina es un ingreso ≥200 € que reconocen `esNomina`
   o `esPagaExtra` (un Bizum no lo es nunca); en Mi ciclo, solo la que abre el ciclo (`cicloInc`). UNA regla para Gastos y Plan. */
/* Ingreso grande de categoría genérica dentro de Mi ciclo que no es el que lo abre: otra nómina o un
   traspaso propio sin reconocer, no el reembolso de un gasto. UNA sola regla para Gastos
   (`monthBudgetStats`) y el Plan: si cada uno decide por su cuenta, el Plan netea lo que Gastos ya no
   devuelve y los dos «gastado» dejan de coincidir (feedback 2026-11-28). */
/* Regla B (4.26.265, decidida por el jefe): en la 264 el alquiler cobrado dejó de devolver margen. Un
   ingreso grande RECURRENTE vuelve a devolverlo (siempre con el tope del límite, que pone
   `budgetStatsFromAmounts`) si (a) Plan tiene un flujo de ingreso periódico de ese pagador, o (b) el
   mismo concepto con el mismo importe (±5 %) entró en ≥2 meses anteriores. Lo demás sigue en E3: un
   traspaso CaixaBank→TR o un Bizum grande no devuelven nada. En (b) no vale un concepto genérico
   («Movimiento», «Transferencia recibida»…: no dice quién paga) ni el importe de la nómina que abre el
   ciclo (es la nómina pasada a otro banco, el caso real del 28/11). El widget no cambia: sigue la
   lista `grandes` que le manda la app. */
const INGRESO_GENERICO=/^(movimiento|transferencia|transf|traspaso|ingreso|abono|recibid[oa]|recibo|bizum|de|a|en|por|del|la|el|cuenta|banco|n|nº|\d+|\s)*$/;
function ingresoRecurrenteDeCiclo(e, state, cicloInc){
  const quien=[e.merchant,e.obName].filter(Boolean).join(" ");
  const a=Math.abs(e.amount);
  // (a) Un flujo de ingreso periódico de Plan con ese pagador.
  if((state&&state.flows||[]).some(function(f){ return f&&f.kind==="income"&&!f.once&&!f.hogar&&f.name&&recNameMatch(f.name,quien); })) return true;
  // (b) El mismo concepto e importe (±5 %) en al menos dos meses anteriores distintos.
  const nombre=recNorm(e.merchant||e.obName);
  if(!nombre || INGRESO_GENERICO.test(nombre)) return false;
  if(cicloInc && cicloInc!==e && Math.abs(Math.abs(cicloInc.amount)-a)<=0.05*Math.abs(cicloInc.amount)) return false;
  const d=parseDate(e.date), mesE=d.getFullYear()*12+d.getMonth();
  const meses={}; let n=0;
  (state&&state.expenses||[]).forEach(function(x){
    if(n>=2 || x===e || !(x.amount<0) || x.possibleDup) return;
    if(Math.abs(Math.abs(x.amount)-a)>0.05*a) return;
    if(recNorm(x.merchant||x.obName)!==nombre) return;
    const dx=parseDate(x.date), mx=dx.getFullYear()*12+dx.getMonth();
    if(mx<mesE && !meses[mx]){ meses[mx]=1; n++; }
  });
  return n>=2;
}
function esIngresoGrandeDeCiclo(e, state, cicloInc){
  // Una devolución que el banco manda como «ingreso» es el reembolso de un gasto: resta, igual que en el mes (22/12/2026).
  return e.amount<=-200&&e.category==="ingreso"&&!e.possibleDup&&!esDevolucionDeCompra(e,state)&&(esPagaExtra(e,state)||!ingresoRecurrenteDeCiclo(e,state,cicloInc));
}
// `ciclo` es true o, mejor, el ciclo entero: con varias nóminas ninguna del grupo es «otro ingreso».
function esOtroIngresoDeGastos(e, state, flows, cicloInc, ciclo){
  if(!(e.amount<0)) return false;
  // Mi ciclo: como `budgetRowSigned`, cualquier ingreso real de cualquier banco (menos el que abre el ciclo
  // y los grandes genéricos, que no devuelven margen).
  if(ciclo) return !(ciclo.incs?esNominaDelCiclo(e,ciclo):e===cicloInc)&&!CAT_NEUTRAS[e.category]&&!traspasoPropioDerivado(e,state)&&!esIngresoGrandeDeCiclo(e,state,cicloInc)&&!deshaceCargoQueNoCuenta(e,state)&&pagoDeTarjeta(e,state)!=="seguro";
  if(!expenseCountsBudget(e,state)) return false;
  return !(e.amount<=-200 && e.category!=="bizum" && (esNomina(e,flows)||esPagaExtra(e,state)));
}
/* Misma cifra en Gastos e Inicio; el widget pide mes explícito (2026-09-28).
   `totals.thisMonthSpent` suma TODO
   (ingresos en negativo + inversión/traspaso): sirve para el efectivo de TR, NO para «has gastado
   X de tus Y». Aquí se excluyen neutras, se resta lo reservado al presupuesto, y `shown` es lo
   que pinta la cabecera de Gastos (lo gastado, o el balance si gTotalMode lo pide). */
function monthBudgetStats(state, nowMs, hastaMs, budgetMode, selectedPeriod, relojMs){
  // Gastos puede explorar otras fechas; los lectores sin ventana explícita conservan su contrato.
  const period=selectedPeriod||budgetPeriodOf(state,nowMs);
  const startMs=period.startMs;
  // `hastaMs` acota un informe cerrado; solo el ciclo actual termina mañana para que un
  // apunte futuro no gaste hoy. El mes natural conserva la misma cifra que el widget.
  const endMs=(hastaMs!=null && isFinite(hastaMs)) ? Number(hastaMs) : period.todayEndMs;
  let spent=0, income=0, nomina=0, devol=0;
  const delSet=period.cycle?expenseDeletedSet(state):null;
  // Fuera del ciclo la nómina se aparta del ingreso que devuelve margen (modo "mes"). En el ciclo
  // ya la aparta `budgetRowSigned`: es la que lo abre. `nominas`/`noNominas` son las claves de los
  // ingresos grandes que se decidieron aquí, para que ingest no tenga que adivinarlos (widget).
  const flows=period.cycle?null:nominaFlowsOf(state);
  const nominas=[], noNominas=[], traspasos=[], grandes=[], noAnclas=[];
  // «Restar del presupuesto» (Plan › Deudas): la cuota de cada deuda con el interruptor puesto baja el límite
  // y su cargo sin enlazar no cuenta además como gastado. Sin ningún interruptor, nada cambia.
  const resDeu=reservaDeudasParaPresupuesto(state,startMs,period.cycle?period.cycle.start:null,nowMs,relojMs);
  const exps=state.expenses||[], marcas=gastosMs(exps), sinEnlazar=repCuotasSinEnlazar(state);
  exps.forEach(function(e,i){
    const ms=marcas[i];
    if(ms<startMs) return;
    if(ms>=endMs) return;
    /* Los ingresos grandes del ciclo que la app ya vio y NO lo abren. Ingest no sabe si uno
       posterior al ancla es la nómina nueva y, sin esta lista, dejaba sin foto cada pago del ciclo:
       «Abre la app para actualizar» tras cada «✓ Gasto apuntado» (#996, 10/12/2026). */
    if(period.cycle && e.amount<=-200 && e!==period.cycle.inc && !e.possibleDup) noAnclas.push(keyOfExpense(e));
    // El servidor no ve Plan ni el titular: se le dice qué filas son traspaso, como con las nóminas.
    if(!CAT_NEUTRAS[e.category]&&traspasoPropioDerivado(e,state)) traspasos.push(keyOfExpense(e));
    // La aportación del hogar: el servidor no conoce esa categoría y la contaría como ingreso.
    // Viaja como traspaso (neutra allí también), sin tocar el servidor (01/12/2026).
    else if(CAT_HOGAR_IN[e.category]) traspasos.push(keyOfExpense(e));
    /* La cuota de una deuda que aún no lleva su marca no es gasto diario, con o sin «Restar del
       presupuesto»: el Plan ya la cuenta en Deudas y la fila Gastos del reparto la deja fuera
       (`repCuotasSinEnlazar`). Si aquí contaba, Gastos y el Plan no casaban justo esa cuota
       (bug 3, 21/12/2026). Viaja con los traspasos para que el widget la deje fuera también. */
    // El cargo de un recibo que casó solo, igual: sube a la nube sin marca y el widget solo lo sabe por esta lista.
    if(sinEnlazar.has(e)||reciboSinMarca(e,state)){ traspasos.push(keyOfExpense(e)); return; }
    // Y el pago seguro de la tarjeta con su abono: sus compras ya contaron, y casarlo con ellas solo sabe la app.
    if(pagoDeTarjeta(e,state)==="seguro"){ traspasos.push(keyOfExpense(e)); return; }
    /* En el ciclo, un ingreso grande de categoría genérica que no es el que lo abre no reembolsa
       ningún gasto del ciclo: es otra nómina o un traspaso propio sin reconocer (feedback
       2026-11-28). `budgetRowSigned` ya no lo suma (ni al margen ni a la cifra); sus claves
       viajan al widget para que ingest decida lo mismo sin adivinar. Una devolución que queda en
       la categoría del gasto («super», «ropa»…) sí devuelve margen aunque pase de 200 €. */
    /* Las otras nóminas del grupo que abre el ciclo (varios sueldos, 21/12/2026) tampoco devuelven
       margen, y viajan en la misma lista: ingest ya las resta y no las toma por un ancla nueva, así que
       el servidor decide igual sin cambiar su regla. */
    if(period.cycle && e!==period.cycle.inc && esNominaDelCiclo(e,period.cycle) && !expenseIsTombstoned(e,delSet)){ grandes.push(keyOfExpense(e)); return; }
    if(period.cycle && e.amount<0 && e!==period.cycle.inc && !CAT_NEUTRAS[e.category] && !expenseIsTombstoned(e,delSet)
      && !traspasoPropioDerivado(e,state) && esIngresoGrandeDeCiclo(e,state,period.cycle.inc)){ grandes.push(keyOfExpense(e)); return; }
    // La devolución de un cargo que no cuenta: el servidor no ve la pareja, así que viaja como los traspasos.
    if(period.cycle && e.amount<0 && !CAT_NEUTRAS[e.category] && !expenseIsTombstoned(e,delSet)
      && !traspasoPropioDerivado(e,state) && deshaceCargoQueNoCuenta(e,state)){ traspasos.push(keyOfExpense(e)); return; }
    const v=budgetRowSigned(e, state, period, delSet);
    if(v>0) spent+=v;
    else if(v<0){
      income-=v;
      if(esDevolucionDeCompra(e,state)) devol-=v;
      // El mismo umbral que el cobro de Mi ciclo (≥200 €, sin posibles duplicados): una nómina
      // anticipada al 28 cae en SU mes de banco y allí se aparta; dos en un mes, las dos.
      if(flows && v<=-200 && e.category!=="bizum" && !e.possibleDup){
        if(esNomina(e,flows)||esPagaExtra(e,state)){ nomina-=v; nominas.push(keyOfExpense(e)); }
        else noNominas.push(keyOfExpense(e));
      }
    }
  });
  const reserved=reservedSince(state, startMs, endMs===Infinity?undefined:endMs)+resDeu.euros;
  // `reserved` es el neto que resta el límite; lo apartado para metas y deudas se enseña sin lo de la despensa.
  const despensa=despensaSince(state, startMs, endMs===Infinity?undefined:endMs);
  const budgetRaw=typeof state.budget==="number" ? state.budget : 0;
  // En el ciclo el margen sale siempre del neto: si adelantas una cena, los Bizums recibidos
  // devuelven margen al límite elegido (feedback 28/9). Eso lo hace "mes"; forzar "net" pintaba
  // además el neto como cifra de Gastos: 50 donde el Plan decía 80 (21/12/2026).
  const pref=budgetMode||(state.settings&&state.settings.gTotalMode)||"split";
  const mode=period.cycle&&pref!=="net"?"mes":pref;
  const g=gastadoDeSumas(spent,income,nomina,devol);
  const out=budgetStatsFromAmounts(spent,income,budgetRaw,reserved,mode,nomina,!!period.cycle);
  // La cifra de «gastado» es la misma en todas las vistas (`gastadoDeSumas`); el Balance sigue en su neto.
  if(mode!=="net") out.shown=g.gastado;
  return Object.assign(out,g,
    {devol:+devol.toFixed(2),despensa:despensa,apartado:+(reserved+despensa).toFixed(2),periodStart:startMs,cycle:!!period.cycle,nomina:+nomina.toFixed(2),nominas:nominas,noNominas:noNominas,traspasos:traspasos,grandes:grandes,noAnclas:noAnclas});
}

// V2 confirma recepción también fuera del ciclo: una fila anterior puede mover el saldo.
// Se conserva la cobertura mensual histórica de la APK 51; v2 nunca acredita filas futuras.
function widgetCoveredEvents(rows,start,now,history){
  return "|"+rows.filter(function(r){ const d=dateMs(r.fecha); return (history?d<=now:d>=start) && (r.ingest_event_id||r.source==="macrodroid"); })
    .map(function(r){ return (r.ingest_event_id||r.id)+"|"+r.id; }).join("|")+"|";
}
// Una respuesta de otra selección de bancos/reservas no puede reutilizar el delta de la foto
// actual aunque el día de inicio coincida. El servidor debe devolver este alcance exacto.
// En el mes natural el alcance lleva además qué ingresos grandes son nómina y cuáles no: ingest no
// conoce los flujos de Plan ni el concepto, y con otra decisión daría otra cifra. Un servidor que
// no sepa leerlo calcula otro alcance y no responde, en vez de mandar el bruto de antes.
// LAS LISTAS VAN EN EL HUECO DEL ANCLA, NO AL FINAL: el nativo desde la APK 54 exige un alcance de
// 8 elementos al acreditar una lectura nueva y descarta en mudo cualquier otro. Con un noveno el
// widget del dueño se quedó en la regla vieja («1.922 € · 422 € de más») mientras Inicio decía
// «quedan 63,53» (APK 62 + beta 4.26.185, 26/10/2026). En el mes el ancla siempre está vacía.
function widgetScopeOf(state,stats,anchor,bank){
  const tras=(stats.traspasos||[]).slice().sort();
  /* Con traspasos derivados el hueco cambia de forma A PROPÓSITO: un ingest sin esta regla calcula otro
     alcance y no responde, en vez de contar esa llegada como ingreso. Sin ellos, el alcance de siempre. */
  /* Con ingresos grandes que no devuelven margen el ciclo lleva tres huecos (ancla, traspasos,
     grandes): un ingest anterior a la regla calcula otro alcance y no responde, en vez de dar por
     buena la cifra que los restaba (feedback 2026-11-28). */
  const gr=(stats.grandes||[]).slice().sort();
  const lists=stats.cycle?(gr.length?[anchor||"",tras,gr]:tras.length?[anchor||"",tras]:(anchor||"")):[(stats.nominas||[]).slice().sort(),(stats.noNominas||[]).slice().sort()].concat(tras.length?[tras]:[]);
  return JSON.stringify([2,stats.periodStart,stats.cycle?"ciclo":"mes",stats.cycle?"neto":"gasto",
    lists,stats.budget,expenseBankEnts(state).slice().sort(),bank||""]);
}
// La ventana que se deja en la nube para que ingest rehaga la cifra del widget con la app cerrada.
function widgetPeriodOf(stats,anchor,scope){
  const w={v:2,kind:stats.cycle?"ciclo":"mes",start:stats.periodStart,anchor:anchor||"",scope:scope};
  if(!stats.cycle){ w.nominas=(stats.nominas||[]).slice(); w.noNominas=(stats.noNominas||[]).slice(); }
  if(stats.traspasos&&stats.traspasos.length) w.traspasos=stats.traspasos.slice();
  if(stats.cycle&&stats.grandes&&stats.grandes.length) w.grandes=stats.grandes.slice();
  // Fuera del alcance a propósito: un ingest anterior la ignora y responde igual que hoy.
  if(stats.cycle&&stats.noAnclas&&stats.noAnclas.length) w.noAnclas=stats.noAnclas.slice();
  return w;
}
// Inicio, Gastos (margen) y el widget v2 comparan con el límite lo mismo: en el mes natural, gasto
// menos ingresos sin la nómina (modo "mes", 26/10/2026); en Mi ciclo, el neto. Una nómina no puede
// borrar el uso del presupuesto (INC-2909-02), pero un Bizum recibido sí lo devuelve.
/* UNA CIFRA DE GASTADO (directiva del dueño, 21/12/2026). Gastos, Inicio, la imagen del mes, el mes cerrado y el reparto enseñaban cuatro números del
   mismo mes: bruto, bruto − todos los ingresos, bruto − ingresos sin la nómina y, en el Plan, eso menos las
   cuotas sin enlazar. Ahora lo gastado es el gasto del día a día (sin recibos, cuotas, traspasos ni inversión,
   que ya deja fuera `monthBudgetStats`) MENOS lo que te devuelven de una compra. Un Bizum, una venta o cualquier
   otro ingreso NO baja lo gastado: se dice aparte («Han entrado X €») y SIGUE dando margen al límite
   (`against` no cambia), porque es dinero que entra para gastar, no un gasto que no fue. */
function gastadoDeSumas(spent,income,nomina,devol){
  return {gastado:+Math.max(0,spent-devol).toFixed(2),
    otrosIngresos:+Math.max(0,income-(nomina||0)-devol).toFixed(2)};
}
/* Una devolución de compra: entra dinero con la categoría de un gasto («super», «ropa»: la tienda que lo
   devuelve) o con el concepto que lo dice. La categoría «ingreso», un Bizum, «otros» o una sin catálogo no
   lo son: no sabemos qué compra deshacen, y restar a ciegas es inventar lo gastado. */
const DEVOLUCION_CONCEPTO_RE=/\b(devolucion|devoluciones|reembolso|retrocesion|anulacion|refund|chargeback|reversal)\b/;
/* DINERO QUE VUELVE SIN SER UNA COMPRA (22/12/2026): Hacienda, un recibo o una transferencia devueltos, una fianza, un
   préstamo, el reembolso de un fondo. 800 € de la renta dejaban lo gastado en 0 €. Baja lo gastado solo si el cargo
   que deshace contó: un recibo del Plan no cuenta, así que devolverlo restaba lo que nunca había sumado. */
const DEVOLUCION_AJENA_RE=/\b(aeat|agencia tributaria|hacienda|irpf)\b|\b(devolucion|devoluciones|reembolso|retrocesion|anulacion)( (de|del|la|el|los|las|su|tu|un|una))* (renta|iva|impuestos?|recibos?|adeudos?|domiciliacion|transferencias?|transf|traspasos?|fianzas?|depositos?|prestamos?|hipoteca|fondos?|participaciones|nomina)\b|\b(recibo|adeudo|transferencia|traspaso) devuelt[oa]\b/;
function deshaceUnGasto(e,state){
  const banco=expenseBankOf(e), importe=Math.round(-e.amount*100), dia=diaMadrid(e.date), desde=dateMs(e.date)-(RECIBO_DEVUELTO_DIAS+1)*864e5;
  return !!state&&(state.expenses||[]).some(function(x){
    return !!x&&Math.round(x.amount*100)===importe&&expenseBankOf(x)===banco&&diaMadrid(x.date)<=dia&&dateMs(x.date)>=desde
      &&expenseCountsBudget(x,state)&&!repCuotasSinEnlazar(state).has(x)&&!reciboSinMarca(x,state);
  });
}
function esDevolucionDeCompra(e,state){
  if(!(e&&Number(e.amount)<0)) return false;
  // La nómina que trae los gastos de un viaje sigue siendo la nómina, aunque diga «reembolso».
  if(e.amount<=-200&&esNomina(e,state?nominaFlowsOf(state):[])) return false;
  // Campo a campo: «Zara devolución» con la nota «Transferencia» es una compra.
  if([e.merchant,e.note,e.concept,e.obName].some(function(x){ return x&&DEVOLUCION_AJENA_RE.test(recNorm(x)); })) return deshaceUnGasto(e,state);
  const c=e.category;
  if(c&&c!=="ingreso"&&c!=="bizum"&&c!=="otros"&&!CAT_NEUTRAS[c]&&!CAT_HOGAR_IN[c]&&CAT[c]) return true;
  return DEVOLUCION_CONCEPTO_RE.test(recNorm([e.merchant,e.note,e.concept,e.obName].filter(Boolean).join(" ")));
}
/* LA COMISIÓN QUE EL BANCO DEVUELVE NO DA MARGEN SI SU COBRO NO CONTÓ (fallo real, 26/12/2026). El banco de los recibos cobró
   una comisión y la devolvió: el cargo no es del día a día y no sumaba, pero en Mi ciclo resta cualquier entrada de cualquier
   banco, y «Te quedan» enseñaba un dinero que no había. SOLO comisiones: los dos textos tienen que decirlo, la entrada que
   devuelve, y su cargo estar (mismo banco, mismo importe, antes, sin contar). Se probó a casar cualquier devolución por sus
   palabras y se llevaba por delante dinero de verdad: Hacienda, la tienda, el reembolso del seguro médico. Un recibo
   devuelto se queda como estaba. Cada cargo explica una sola devolución.
   → el cargo que deshace, o null: el Plan necesita saber si lo resta como recibo (`repRestaCargo`). */
const DEVUELVE_CARGO_RE=/\b(bonific|devoluc|retroces|anulac|extorno)[a-z]*\b/;
function deshaceCargoQueNoCuenta(e,state){
  const texto=function(x){ return recNorm([x.merchant,x.note,x.concept,x.obName].filter(Boolean).join(" ")); };
  const comis=/\bcomis(ion|iones)?\b/, movido=/\b(transferencias?|transfer|traspasos?|bizum|recargas?|cajeros?|reintegros?|retirada|efectivo|ahorros?|inversion|fondos?)\b/;
  const dice=function(x){ const q=texto(x); return x.category!=="bizum"&&comis.test(q)&&!movido.test(q)&&DEVUELVE_CARGO_RE.test(q); };
  // Lo que puede decir la comisión de un banco. Otra palabra que el cargo no lleve (ventas, referidos, inmobiliaria) es otra comisión.
  const deBanco=/^(intereses|mant|mantenimiento|admin|administracion|cta|cuenta|tarjetas?|descubierto|custodia|mensual|trimestral|semestral|anual|banco|cargos?|cobros?|abonos?|del|los|las|por|con|una|para|ref)$/;
  const palabras=function(q){ return q.split(/[^a-z0-9]+/).filter(function(w){ return w.length>2&&!/\d/.test(w); }); };
  const suyo=function(v,x){
    const b=texto(x), pb=palabras(b);
    return !CAT_NEUTRAS[x.category]&&comis.test(b)&&!movido.test(b)&&palabras(texto(v)).every(function(w){
      return comis.test(w)||deBanco.test(w)||DEVUELVE_CARGO_RE.test(w)||pb.indexOf(w)>=0;
    });
  };
  const cuenta=function(x){ return expenseCountsBudget(x,state)&&!repCuotasSinEnlazar(state).has(x)&&!reciboSinMarca(x,state); };
  if(!(e&&e.amount<0)||!state||e.possibleDup||!dice(e)) return null;
  const banco=expenseBankOf(e), importe=Math.round(-e.amount*100), del=expenseDeletedSet(state);
  const mismos=(state.expenses||[]).filter(function(x){
    return !!x&&Math.abs(Math.round(x.amount*100))===importe&&!x.possibleDup&&expenseBankOf(x)===banco&&!expenseIsTombstoned(x,del);
  }).sort(function(a,b){ return dateMs(a.date)-dateMs(b.date)||(String(a.id)<String(b.id)?-1:1); });
  const cargos=mismos.filter(function(x){ return x.amount>0; });
  const vueltas=mismos.filter(function(x){ return x.amount<0&&dice(x); });
  for(let i=0;i<vueltas.length;i++){
    const v=vueltas[i], dia=diaMadrid(v.date), desde=dateMs(v.date)-(RECIBO_DEVUELTO_DIAS+1)*864e5;
    const antes=cargos.filter(function(x){ return diaMadrid(x.date)<=dia&&dateMs(x.date)>=desde; });
    // Con una compra que sí contó y es igual, puede ser la suya: se deja como estaba.
    const x=antes.some(cuenta)?null:antes.filter(function(x){ return suyo(v,x); }).pop();
    if(x) cargos.splice(cargos.indexOf(x),1);
    if(v===e) return x||null;
  }
  return null;
}
function dashboardBudgetStats(state){
  return monthBudgetStats(state,null,null,"mes");
}

/* Desglose del mes por categoría (brief PRESUPUESTO-POR-CATEGORIA). Misma ventana y misma
   regla que monthBudgetStats (`expenseCountsBudget` + hastaMs): la suma de `spent` tiene que
   cuadrar al céntimo con la cabecera. Neutras fuera. Un límite huérfano (id que ya no está
   en CAT) no se enseña ni suma. Sin gastos pero con límite → fila a 0, para que no parezca
   que se ha borrado el tope. */
function categorySpentByMonth(state, nowMs, hastaMs, selectedPeriod){
  const period=selectedPeriod||budgetPeriodOf(state,nowMs);
  const startMs=period.startMs;
  const endMs=(hastaMs!=null && isFinite(hastaMs)) ? Number(hastaMs) : period.todayEndMs;
  const byCat={};
  (state.expenses||[]).forEach(function(e){
    const ms=dateMs(e.date);
    if(ms<startMs || ms>=endMs) return;
    if(!(e.amount>0)) return;
    if(!expenseCountsBudget(e, state)) return;
    const id=e.category||"otros";
    byCat[id]=(byCat[id]||0)+e.amount;
  });
  const budgets=(state&&state.categoryBudgets)||{};
  Object.keys(budgets).forEach(function(id){
    if(typeof CAT!=="undefined" && !CAT[id]) return;
    const lim=Number(budgets[id]);
    if(!(lim>0)) return;
    if(byCat[id]==null) byCat[id]=0;
  });
  return Object.keys(byCat).map(function(id){
    const lim=(typeof CAT==="undefined" || CAT[id]) ? Number(budgets[id]) : NaN;
    return {
      id:id,
      spent:+((byCat[id]||0).toFixed(2)),
      limit:(lim>0)?lim:null
    };
  }).sort(function(a,b){
    if(b.spent!==a.spent) return b.spent-a.spent;
    return String(a.id).localeCompare(String(b.id));
  });
}

/* Desglose de cada principal por sus subs (#817), con la misma ventana y regla que
   `categorySpentByMonth`. Solo salen las principales con alguna sub puesta; "" = sin concretar. */
function subSpentByCat(state, nowMs, hastaMs, selectedPeriod){
  const period=selectedPeriod||budgetPeriodOf(state,nowMs);
  const endMs=(hastaMs!=null && isFinite(hastaMs)) ? Number(hastaMs) : period.todayEndMs;
  const by={}, con={};
  (state.expenses||[]).forEach(function(e){
    const ms=dateMs(e.date);
    if(ms<period.startMs || ms>=endMs || !(e.amount>0) || !expenseCountsBudget(e, state)) return;
    const id=catOf(e.category||"otros").id, v=subOf(e,state)||"";
    if(v) con[id]=1;
    const m=by[id]||(by[id]={});
    m[v]=+((m[v]||0)+e.amount).toFixed(2);
  });
  const out={};
  Object.keys(con).forEach(function(id){ out[id]=by[id]; });
  return out;
}

/* INFORME DEL MES CERRADO (brief 2026-09-08). Primeros días del mes nuevo: tarjeta en Inicio
   con cifras del mes ANTERIOR (monthBudgetStats + hastaMs). Descartar = settings.closedMonthDismissed. */
var CLOSED_MONTH_CARD_DAYS=5;
var _mcMadridYmdFmt=null;
function madridYmdParts(ms){
  if(!_mcMadridYmdFmt) _mcMadridYmdFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"});
  const s=mcIsoDe(_mcMadridYmdFmt,ms);
  const p=s.split("-");
  return {y:+p[0], m:+p[1], d:+p[2], ym:p[0]+"-"+p[1]};
}
function closedMonthWindow(nowMs){
  nowMs=nowMs!=null?nowMs:Date.now();
  const endMs=inicioDeMesMs(nowMs);
  const startMs=inicioDeMesMs(endMs-1);
  const cur=madridYmdParts(nowMs);
  const closed=madridYmdParts(startMs+5*864e5);
  return {nowMs:nowMs, startMs:startMs, endMs:endMs, dayOfMonth:cur.d, closedYm:closed.ym, closedMonth:closed.m-1, closedYear:closed.y};
}
function closedMonthTopCat(state, startMs, endMs){
  // Misma agregación que el desglose de Gastos (categorySpentByMonth), no un segundo forEach.
  const rows=categorySpentByMonth(state, startMs+12*864e5, endMs);
  const top=rows.find(function(r){ return r.spent>0; });
  return top?{id:top.id, amount:top.spent}:null;
}
function closedMonthBudgetStats(state, startMs, endMs){
  const ym=budgetYmKey(startMs+12*864e5), map=state.budgetByMonth||{};
  const raw=Object.prototype.hasOwnProperty.call(map,ym)?map[ym]:null;
  // Una foto ausente no permite reconstruir el límite con el de hoy. El cero guardado es un
  // dato distinto; solo se admiten decimales heredados, nunca coerciones de booleanos u objetos.
  const decimal=typeof raw==="string" && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw);
  const value=typeof raw==="number"||decimal?Number(raw):NaN;
  const valid=Number.isFinite(value)&&value>=0;
  const reason=raw==null?"mr_budget_missing":!valid?"mr_budget_invalid":value===0?"mr_budget_none":"";
  const historic=Object.assign({},state,{budget:valid?value:0});
  const stats=monthBudgetStats(historic,startMs+12*864e5,endMs);
  const lim=limiteDeStats(stats,historic);
  stats.against=lim.against; stats.budget=lim.budget; stats.remaining=lim.remaining;
  stats.budgetReason=reason;
  return stats;
}
function closedMonthCardOf(state, nowMs){
  const w=closedMonthWindow(nowMs);
  if(w.dayOfMonth>CLOSED_MONTH_CARD_DAYS) return null;
  const dismissed=(state.settings&&state.settings.closedMonthDismissed)||"";
  if(dismissed===w.closedYm) return null;
  const stats=closedMonthBudgetStats(state, w.startMs, w.endMs);
  if(!(stats.spent>0) && !(stats.income>0)) return null;
  return {
    ym:w.closedYm, startMs:w.startMs, endMs:w.endMs,
    month:w.closedMonth, year:w.closedYear,
    stats:stats, topCat:closedMonthTopCat(state, w.startMs, w.endMs),
    saved:+((stats.income-stats.spent).toFixed(2))
  };
}
function dismissClosedMonthCard(state, ym){
  return Object.assign({}, state, {
    settings:Object.assign({}, state.settings||{}, {closedMonthDismissed:ym||""})
  });
}

/* EL CASHBACK ENTRA Y LUEGO SALE — son DOS apuntes del banco, un solo movimiento de dinero
   (2026-08-04, caso real suyo: «el cashback me lo detecta duplicado en categoría inversiones y
   luego como ingreso al principio del mes»). Trade Republic ABONA el saveback/round-up al efectivo
   (+8,38 € el 1/8) y días después lo RETIRA para comprar el fondo (−8,38 € el 3/8). Por separado
   cada uno es correcto, pero juntos inflan los ingresos del mes con dinero que nunca se quedó.
   Al marcar la SALIDA como Inversión se busca su entrada gemela —mismo importe al céntimo, misma
   cuenta, sin nombre de comercio, dentro de 10 días ANTES— y se marca también: así el par entero
   deja de contar, ni como ingreso ni como gasto. Devuelve el índice del gemelo o -1.
   Solo mira ingresos SIN comercio: un bizum de 8,38 € de un amigo tiene su nombre y no se toca. */
/* DINERO TUYO QUE CAMBIA DE CUENTA, no dinero nuevo (2026-08-04, decisión suya). Su nómina llega a
   Sabadell y él se traspasa a Trade Republic lo del mes (+1.620 €): sin esto se apuntaba como un
   ingreso más, y el día que se conecte también el banco de ORIGEN el mismo dinero contaría dos
   veces. Se marca `traspaso`: se apunta igual —«Mi ciclo» necesita ese apunte para saber cuándo
   empieza tu mes (`lastPaydayOf` mira el importe, no la categoría)— pero no suma a los ingresos.
   Criterio, deliberadamente estrecho para no tragarse un cobro de verdad: ingreso GRANDE, sin
   comercio (con nombre es un bizum/pago real y se respeta), y solo en una cuenta que TIENE un
   traspaso entrante ya modelado en `flows` — o sea, que el propio usuario declaró que se manda
   dinero ahí. El importe no tiene que cuadrar con el modelado: lo que se traspasa cada mes varía
   (él modeló 1.550 € y este mes movió 1.620 €), así que exigir el importe exacto lo dejaría fuera
   justo los meses que cambia. */
function esTraspasoPropio(s, tx){
  if(!tx || !(tx.amount<=-200)) return false;                         // mismo umbral que «Mi ciclo»
  const m=String(tx.merchant||"").trim();
  if(m && m!=="Movimiento" && m!=="Ingreso") return false;            // con nombre = cobro real
  return (s.flows||[]).some(function(f){ return f && f.kind==="transfer" && f.to===tx.ent; });
}
/* CONTENCIÓN 4.18.6 (1d-CONTENCION-A) — corre en cada sync, sin flag.
   Conserva todas las filas: ya NO borra ni crea lápidas por similitud
   (importe ±3 días entre OB sin nombre y otra vía). Devuelve siempre
   `borrar:[]`. Puede RECATEGORIZAR la salida de un cashback/round-up a
   «Inversión» (neutra) sin borrar la entrada. Contrato de identidad y
   recovery van en tickets siguientes. Ver syncCloudExpenses (solo recat). */
function reconcileObDupes(state, antes){
  const exps=(state&&state.expenses)||[];
  if(!exps.length) return { state:state, borrar:[], recat:[] };
  // Solo sync diario (`ob`). El histórico (`ob-hist`) ya pasó por preview + dedup 1:1;
  // un barrido ciego al volver a primer plano (cashback/twin) lo deshacía — plan N.
  const esOb=function(e){ return e && e.source==="ob"; };
  const sinNombre=function(e){ const m=String((e&&e.merchant)||"").trim(); return !m || m==="Movimiento" || m==="Ingreso"; };
  /* Cashback: solo recat de la salida si hay rewardInv. setExpenseCat aún
     empareja por atributos — migrar a ID de fila antes de tocar el índice. */
  const recat=[];
  const usadoTwin={}, div=dividendoRegistro(state), neutra=function(e){ return e.amount<0?"ingreso":"otros"; }, contar=function(e){ return div.elige.get(String(e.id))||neutra(e); };
  /* De lo que él dijo de un dividendo no opina ninguna otra regla, y las dos categorías acaban como lo último dicho aunque
     la nube traiga una vieja: firmes (`catStale`) hasta que las tenga. */
  [div.par,div.medio].forEach(function(m){ m.forEach(function(o){ usadoTwin[o.id]=1; if(o.category!=="inversion") recat.push({ expense:o, cat:"inversion", firme:true }); }); });
  div.espera.forEach(function(si,id){ if(si) usadoTwin[id]=1; });
  /* LO QUE OTRA VERSIÓN DEVUELVE NO SE PELEA (24/12/2026). La publicada pasa sola la salida a Inversión en cada bajada y la beta
     la ponía otra vez a contar: con un móvil de cada, las dos escribían en la nube sin fin. Se corrige una vez;
     si aquí (`antes`) ya contaba y la nube la trae como la deja esa versión, sigue como estaba y no se escribe nada.
     Igual con lo elegido a mano que otra beta deja en «Otros»: si aquí ya estaba, callado; si no, se escribe una vez. */
  const calla={}, alFondo=function(g){
    const acc=(state.accounts||[]).find(function(a){ return a.ent===g.ent && a.rewardInv; });
    return !!acc&&!(acc.monthlyInvest>0 && Math.abs(g.amount-acc.monthlyInvest)<0.01);   // el aporte fijo va aparte
  };
  // Como lo mira ella: sin fijarse en la cuenta, y con un aviso de Saveback mueve también la entrada.
  const laMueve=function(e){ return exps.some(function(x){
    if(!x||Math.abs(ownTransferCents(x))!==Math.abs(ownTransferCents(e))) return false;
    if(recompensaDe(x)==="saveback") return Math.abs(dateMs(x.date)-dateMs(e.date))<=10*864e5;
    return e.amount>0&&x.amount<0&&x.category!=="inversion"&&alFondo(e)&&esGemeloCashback(Object.assign({},x,{obAcc:null}),e);
  }); };
  const seQueda=function(e){
    const p=antes&&laMueve(e)&&(antes.expenses||[]).find(function(x){ return x&&x.id===e.id; });
    return !!p&&(e.category==="inversion"?p.category!=="inversion":e.category===neutra(e)&&p.category===contar(e))&&!!(calla[e.id]=p);
  };
  div.vuelven.forEach(function(e){ usadoTwin[e.id]=1; if(!seQueda(e)) recat.push({ expense:e, cat:contar(e), firme:true }); });
  // La fila que es de un recibo no es un dividendo. Se apunta, o soltarla del recibo devolvería el «sí» viejo.
  let dicho=null;
  div.deRecibo.forEach(function(d){ dicho=reciboNoPon(Object.assign({},state,dicho),[dividendoClave(d.filas.filter(Boolean),"no")],true,d.at+1); });
  /* EL SAVEBACK QUE AVISA TR Y SUS DOS APUNTES DEL BANCO (16/11/2026). El aviso ya suma al fondo y no
     toca el efectivo; el banco trae después el abono (−X) y la retirada (+X), sin nombre. Juntos no
     mueven el saldo, pero el abono solo contaba como INGRESO del mes y la retirada como gasto «Otros».
     Los dos pasan a Inversión (neutra): el saldo sigue igual y el patrimonio sube una sola vez, por el
     aviso. Mismo céntimo y banco; el abono hasta 10 días antes del aviso y la retirada ±3 días.
     Ninguno compra participaciones: eso ya lo hizo el aviso (`aplicarRecompensasTR`). */
  exps.forEach(function(sb){
    if(!sb || sb.category!=="inversion" || recompensaDe(sb)!=="saveback") return;
    const c=Math.round(Number(sb.amount)*100), ms=dateMs(sb.date);
    const busca=function(signo, antes, despues){
      return exps.find(function(e){
        // Lo que él ya clasificó a mano (`catStale`/`catAckAt`) no se toca.
        if(!esOb(e) || usadoTwin[e.id] || div.no.has(String(e.id)) || !sinComercioReal(e.obName!=null?e.obName:e.merchant) || e.ent!=="trade_republic" || e.catStale || e.catAckAt!=null || Math.round(Number(e.amount)*100)!==signo*c) return false;
        if(reciboVetado(state,TRASPASO_NO,traspasoPropioClave(e))) return false;   // y si la nube ya la confirmó, queda su «no»
        const d=dateMs(e.date)-ms;
        return d>=-antes && d<=despues;
      });
    };
    [busca(-1, 10*864e5, 864e5), busca(1, 3*864e5, 3*864e5)].forEach(function(e){
      if(!e) return;
      usadoTwin[e.id]=1;
      if(e.category!=="inversion") recat.push({ expense:e, cat:"inversion" });
    });
  });
  // La entrada con la que otro móvil movió la salida puede estar ya borrada: queda su lápida (`día|importe|nombre`).
  const borradas=(state.deleted||[]).map(function(k){
    // Con cuenta lleva también el banco: una de otro sitio no es esta, y renombrar no es borrar (revisión del 23/12/2026).
    if(k.indexOf("expense-rename|")===0) return null;
    const m=/(?:^|\|)(\d{4}-\d\d-\d\d)\|(-[\d.]+)\|([^|]*)(?:\|#\d+)?$/.exec(k), g={ banco:k, ent:null }, de=bankDeletionScope(g,true);
    const id=de?JSON.parse(de):["trade_republic"];
    return m&&sinComercioReal(m[3])?{ source:"ob", ent:id[0], obAcc:id[1], date:m[1], amount:+m[2] }:null;
  }).filter(Boolean);
  exps.forEach(function(g){
    if(!esOb(g) || !(g.amount>0) || !sinNombre(g) || usadoTwin[g.id] || div.no.has(String(g.id)) || div.mano.has(String(g.id))) return;
    // Entró lo mismo ese día o el anterior: puede ser un dividendo reinvertido o un cobro y un pago. Lo dice la persona.
    const entran=exps.filter(function(e){ return e&&e.amount<0&&!usadoTwin[e.id]&&sinNombre(e)&&dividendoCasan(e,g); });
    const borrada=!entran.length&&borradas.some(function(f){ return dividendoCasan(f,g); });
    if(entran.length||borrada){
      /* Un móvil sin actualizar pasa solo la salida a Inversión: vuelve a contar. Con otra entrada igual ya en
         Inversión lo decidió alguien; y un mes cerrado se queda como estaba en cada móvil. */
      if(g.category==="inversion"&&!g.catStale&&!g.investInvId&&!g.reciboId&&(borrada||entran.some(function(e){ return e.category==="ingreso"&&esGemeloCashback(e,g); }))&&
        !entran.some(function(e){ return e.category==="inversion"; })&&!seQueda(g)&&
        g.catAckAt==null&&diaMadrid(g.date).slice(0,7)===madridYmdParts(Date.now()).ym) recat.push({ expense:g, cat:"otros" });
      return;
    }
    if(!alFondo(g)) return;
    const i=findCashbackTwin(exps, g);
    if(i<0 || usadoTwin[exps[i].id]) return;
    usadoTwin[exps[i].id]=1;
    // Solo lo que nadie ha clasificado: si él la sacó de Inversión, el pull siguiente se la devolvía (22/12/2026).
    const vetada=[g,exps[i]].some(function(x){ return reciboVetado(state,TRASPASO_NO,traspasoPropioClave(x)); })||exps[i].catStale||exps[i].catAckAt!=null;
    if(g.category==="otros" && !g.catStale && !vetada) recat.push({ expense:g, cat:"inversion" });
  });
  salidasTraspasoPropio(state).forEach(function(g){ if(!usadoTwin[g.id]&&!recat.some(function(r){ return r.expense===g; })) recat.push({ expense:g, cat:"traspaso" }); });
  if(!recat.length&&!Object.keys(calla).length) return { state:dicho?Object.assign({},state,dicho):state, borrar:[], recat:[] };
  const nuevaCat={}, firme={}; recat.forEach(function(r){ nuevaCat[r.expense.id]=r.cat; if(r.firme) firme[r.expense.id]=1; });
  let quedan=exps.map(function(e){
    const p=calla[e.id];
    if(p){ const y=Object.assign({},e,{category:div.elige.get(String(e.id))||p.category}); return JSON.stringify(y)===JSON.stringify(p)?p:y; }
    if(!nuevaCat[e.id]) return e;
    const y=Object.assign({},e,{category:nuevaCat[e.id]});
    if(firme[e.id]){ y.catStale=catStaleAfter(e,y.category); delete y.catAckAt; }   // sin confirmar todavía
    return y;
  });
  // Sin cambios, la MISMA lista: una nueva repinta y reescribe el histórico en cada vuelta a primer plano.
  if(antes&&quedan.length===(antes.expenses||[]).length&&quedan.every(function(e,i){ return e===antes.expenses[i]; })) quedan=antes.expenses;
  return { state:Object.assign({},state,dicho,{expenses:quedan}), borrar:[], recat:recat };
}
/* reconcileObDupes TAMBIÉN TRAS LEER EL BANCO (#684, 2/12/2026). Solo corría al bajar los gastos de la
   nube, y el Saveback llega al revés: primero su aviso (que baja con el pull) y horas después el abono y
   la retirada del banco (que entran por la sincronización). Si el pull siguiente se saltaba por «servidor
   al día», nadie volvía a mirar las tres filas juntas y la retirada se quedaba en «Otros», en la app y en
   la nube (y el widget la sumaba como gasto). → el estado reconciliado y lo que hay que escribir en la
   nube: las filas que acaban de entrar (`nuevos`) no, esas suben ya con su categoría buena. */
function obDupesTrasImportar(state, nuevos){
  const rec=reconcileObDupes(state);
  if(!rec.recat.length) return { state:state, nube:[] };
  const nuevo={}; (nuevos||[]).forEach(function(e){ if(e) nuevo[e.id]=1; });
  return { state:rec.state, nube:rec.recat.filter(function(r){ return !nuevo[r.expense.id]; }) };
}
// Un traspaso propio se intenta una vez: si la nube no lo acepta, el pull siguiente no lo reescribe en
// cada vuelta a primer plano (`marcarIntentoTraspaso`, re-revisión 230).
function subirRecatObDupes(recat){
  (recat||[]).forEach(function(r){ if(r.cat==="traspaso") marcarIntentoTraspaso(r.expense); cloud.setExpenseCat(r.expense, r.cat).catch(function(){}); });
}
/* LA SALIDA DE UN TRASPASO TUYO (su prueba de la 230, 12/11/2026). El 30/10 salieron de Sabadell dos
   «TRANSFERENCIA A <titular>» a sus propias cuentas de Trade Republic y MyInvestor, y
   Gastos las pintaba como «Otros», un gasto más, mientras la llegada a Trade Republic sí estaba
   en «Traspasos · no cuentan». Nada las reconocía solas: la pareja salida↔llegada solo se ofrecía como
   pregunta al abrir la ficha (`ownTransferPair`), y a MyInvestor no llega ninguna fila con la que
   emparejar. Pasan a «traspaso» —y salen del gastado si ese banco es de gasto diario— solo si el banco
   la llama transferencia o traspaso y además:
   1. su beneficiario eres tú, con tu nombre ENTERO (`aNombreDelTitular`), y casa AL CÉNTIMO con un traspaso
      previsto que sale de ese banco (±7 días de uno de sus días); o
   2. tiene su otra pata —una llegada ya marcada traspaso, mismo céntimo, OTRO banco tuyo, ±2 días, única
      en los dos sentidos— y o su beneficiario eres tú o hay un traspaso previsto entre ESOS dos bancos.
   Tu nombre en el concepto o en la nota no cuenta (revisión del 15/11/2026): nunca se marca solo por nombre.
   La revisión de dinero (NO-GO del 12/11/2026) tumbó la primera versión: con dos palabras cualesquiera del
   titular pasaban a traspaso la transferencia a un hermano (los dos apellidos) o a un tocayo (el nombre
   compuesto), y una llegada de 700 € a Trade Republic convertía en traspaso el alquiler de 700 € al casero.
   No se toca lo que él ya decidió: lo que no está en «Otros», lo que dijo que no era un traspaso suyo
   (`ownTransferRejected`, o sacarla él de traspaso: `traspasoPropioNo`, que viaja en `reciboNo`), lo que
   eligió «Otros» para ese comercio (regla u override) o aún tiene una elección suya sin confirmar. Solo
   del mes en curso y del adelanto del anterior (sus últimos 7 días, el mismo de las entradas): el 30/10
   del traspaso del 1/11 sí; el resto de octubre ya es un mes cerrado y su gastado no se mueve.
   Se escribe como la recategorización del cashback (`reconcileObDupes` → `setExpenseCat`), así el
   servidor y el widget cuentan lo mismo que la app; si la nube no la acepta, no se reintenta en cada
   vuelta a primer plano (`marcarIntentoTraspaso`). → filas que pasan a traspaso. */
const TRASPASO_PALABRA=/ (transferencia|transferencias|transfer|traspaso|traspasos|transf) /;
const TRASPASO_NO="traspasoNo";
const TRASPASO_REINTENTO_MS=6*36e5;
const traspasoIntentos=new Map();
function diaCivilDe(e){ const p=String(e&&e.date||"").slice(0,10).split("-"); return p.length===3&&+p[0]>0&&+p[1]>=1?Date.UTC(+p[0],+p[1]-1,+p[2])/864e5:NaN; }
function traspasoPropioClave(e){ return fixedPaymentIdentity(expenseBankOf(e),e); }
// «No es un traspaso mío» dicho al sacarla él de traspaso: se guarda en `reciboNo`, que viaja entre móviles.
function traspasoPropioNoPon(s,e,ahora){ return reciboNoPon(s,[TRASPASO_NO+"|"+traspasoPropioClave(e)],true,ahora||Date.now()); }
// La app la mandó a la nube: no se repite en cada pull si la nube no la acepta (re-revisión, P2-4).
function marcarIntentoTraspaso(e){ traspasoIntentos.set(traspasoPropioClave(e),Date.now()); }
/* El BENEFICIARIO es el titular, con su nombre entero y nada más. Se mira solo a quién va (el nombre que da
   el banco: `obName` si él lo renombró, si no el comercio), nunca el concepto ni la nota: ahí sale también el
   ORDENANTE —«TRANSFERENCIA DE <titular>» en el alquiler al casero— o lo que él escribió («pago a Pedro, de
   <titular>»). Y sin la variante «nombre de pila + dos apellidos»: un hermano con nombre compuesto la cumple
   (revisión externa del 15/11/2026, ALTA: las tres convertían un gasto real en traspaso y lo subían).
   Lo que el banco añade alrededor no es nombre: «TRANSFERENCIA REALIZADA A …» delante y «REF 123» detrás se
   quitan; una inicial («LEO M SASTRE RUANO») sigue sin casar, mejor un traspaso sin marcar que un gasto perdido.
   Sin acreedor el banco pone el concepto de título: si es SOLO el nombre (sin «transferencia a»), lo pudo
   escribir él en un pago a otro, así que no basta (necesita la otra pata). Re-revisión del 15/11. */
const TRASPASO_A_RE=/^(?:transferencias?|transfer|traspasos?|transf)(?: (?:emitida|realizada|enviada|ordenada|inmediata|sepa|nacional|internacional|ordinaria|periodica|online))* (?:a favor de|a|to|para) /;
const TRASPASO_COLA_RE=/(?: (?:ref|referencia|num))?(?: [a-z]*\d[a-z0-9]*)+$|(?: ref| referencia)$/;
function aNombreDelTitular(s,e){
  const palabras=function(x){ return recNorm(x).split(" ").filter(function(k){ return k.length>=2&&!DEBEN_PALABRAS_NO[k]; }).sort().join(" "); };
  const w=palabras(s.settings&&s.settings.profile&&s.settings.profile.fullName);
  const benef=recNorm(e&&(e.obName!=null&&String(e.obName).trim()?e.obName:e.merchant)), sinPre=benef.replace(TRASPASO_A_RE,"");
  if(!(w.indexOf(" ")>0&&palabras(sinPre.replace(TRASPASO_COLA_RE,""))===w)) return false;
  return sinPre!==benef||benef!==recNorm(e.concept)&&benef!==recNorm(String(e.note||"").split(" · ")[0]);
}
/* EL TRASPASO ENTRE TUS CUENTAS SE RECONOCE AL LEER (caso real del 21/11/2026). Una usuaria cobró su
   nómina y ese día se pasó dinero de un banco a otro sin tenerlo en Plan: la llegada, sin nombre, contó
   como ingreso y la cabecera enseñó ese neto como si fuera gasto. Dejó de usar la app.
   Se DERIVA en cada lectura y no se escribe: ni fila, ni nube, ni saldo (`expenseCountsCash` no lo mira),
   así que si la regla se equivoca, quitarla deja los datos como estaban. Solo se empareja lo inequívoco:
   · una salida y una entrada, mismo céntimo, en dos bancos DISTINTOS tuyos, a ±3 días civiles (eran ±2:
     una transferencia ordinaria hecha en viernes llega el lunes o el martes y se quedaba como gasto e
     ingreso a la vez — caso real del 08/12/2026, «PAGO TRANSFERENCIAS» de 2.700 € en CaixaBank);
   · únicas en los dos sentidos, contando TODA fila viva del importe (también las que no serían aptas:
     un cobro de un tercero por lo mismo crea la duda, y con duda no se empareja);
   · la entrada, sin nombre o a nombre del titular, y sin rastro de nómina, Bizum ni de un ingreso de Plan;
   · la salida, ya marcada traspaso, o en «Otros» y dirigida a ti, a ese banco o sin beneficiario.
   Lo que él decidió manda: «no es un traspaso» (`traspasoPropioNoPon`) rompe la pareja en los dos móviles. */
const TRASPASO_VENTANA_DIAS=3;
// «PAGO TRANSFERENCIAS» es como titula CaixaBank la salida sin beneficiario: no nombra a nadie, igual que «TRANSFERENCIA».
const TRASPASO_SOLO_RE=/^(?:pagos? )?(?:transferencias?|transfer|traspasos?|transf)(?: (?:emitida|realizada|enviada|ordenada|recibida|inmediata|sepa|nacional|internacional|ordinaria|periodica|online))*$/;
const TRASPASO_DE_RE=/^(?:transferencias?|transfer|traspasos?|transf)(?: (?:recibida|emitida|inmediata|sepa|nacional|internacional|ordinaria|periodica|online))* (?:de|desde|from) /;
const traspasosPropiosCache=new WeakMap();
function traspasoPalabras(x){ return recNorm(x).split(" ").filter(function(k){ return k.length>=2&&!DEBEN_PALABRAS_NO[k]; }).sort().join(" "); }
function traspasoDelTitular(titular,x){
  return titular.indexOf(" ")>0&&traspasoPalabras(recNorm(x).replace(TRASPASO_DE_RE,"").replace(TRASPASO_COLA_RE,""))===titular;
}
// El concepto o la nota solo pueden decir «transferencia» o tu nombre: cualquier otra cosa es un motivo que no conocemos.
function traspasoTextoNeutro(titular,x){
  const n=recNorm(x);
  return !n||TRASPASO_SOLO_RE.test(n)||traspasoDelTitular(titular,n);
}
function traspasoEntradaApta(s,e,titular){
  if(e.category!=="ingreso"&&e.category!=="traspaso") return false;
  if(e.category==="ingreso"&&e.catAckAt!=null) return false;
  const nombres=[e.merchant,e.obName].filter(function(x){ return x!=null&&String(x).trim(); });
  if(!nombres.every(function(x){ const m=String(x).trim().toLowerCase(); return m==="movimiento"||m==="ingreso"||traspasoDelTitular(titular,x); })) return false;
  if(!traspasoTextoNeutro(titular,e.concept)||!traspasoTextoNeutro(titular,e.note)) return false;
  // Un ingreso que Plan espera en ese banco por un importe parecido es ese ingreso, no un traspaso.
  const banco=expenseBankOf(e), importe=Math.abs(Number(e.amount));
  return !(s.flows||[]).some(function(f){ return f&&f.kind==="income"&&flowBancoEntra(f)===banco&&recAmtClose(Number(f.amount),importe); });
}
/* LA CUENTA DE LOS DOS (26/12/2026). El banco la nombra por sus titulares («PEDRO SOTO LUNA Y NURIA CAMPO VEGA», «… Y OTRO») y
   pasarle dinero salía como gasto. Es tuya si uno de los nombres es el tuyo, palabra por palabra, los demás son personas y a tu
   otro banco llega a tu nombre. Un nombre que solo repite el concepto no acredita, como arriba. En la duda sigue siendo un gasto. */
function traspasoConjunta(s,o,e){
  const orden=x=>x.split(" ").sort().join(" "), yo=orden(recNorm(s.settings&&s.settings.profile&&s.settings.profile.fullName));
  const nombre=x=>String(x.obName!=null&&String(x.obName).trim()?x.obName:x.merchant), sin=(x,re)=>recNorm(x).replace(re,"").replace(TRASPASO_COLA_RE,"");
  const va=nombre(o), n=recNorm(va);
  if(orden(sin(nombre(e),TRASPASO_DE_RE))!==yo||!TRASPASO_A_RE.test(n)&&recNorm(o.note).indexOf(n)===0) return false;
  let quien=va.split(/\sy\/o\s|\s[yeio]\s|[\/;&+]/i); if(quien.length<2) quien=va.split(",");
  const otros=quien.map(x=>sin(x,TRASPASO_A_RE)).filter(x=>orden(x)!==yo);
  return otros.length>0&&otros.length<quien.length&&otros.every(x=>/^otr[oa]s?$| /.test(x)&&debenPersonaFisica(x.replace(/\b([sc]) ([albcp])\b/g,"$1$2")));
}
function traspasoSalidaApta(s,o,destino,e,titular,conj){
  if(isAtmWithdrawal(o.merchant)||isAtmWithdrawal(o.obName)||o.withdrawalConfirmedAt) return false;
  if(o.category==="traspaso") return true;
  if(o.category!=="otros"||o.catAckAt!=null) return false;
  const reglas=(typeof USER_CAT_RULES!=="undefined"&&USER_CAT_RULES)||{}, rule=reglas[catRuleKey(o)], ov=s.catOverrides&&s.catOverrides[catKey(o.merchant)];
  if(rule&&rule.cat==="otros"||ov==="otros") return false;
  if(conj||aNombreDelTitular(s,o)) return true;
  const benef=recNorm(o.obName!=null&&String(o.obName).trim()?o.obName:o.merchant), sinPre=benef.replace(TRASPASO_A_RE,""), banco=recNorm(entOf(destino).label);
  if(TRASPASO_SOLO_RE.test(benef)) return traspasoTextoNeutro("",o.concept)&&traspasoTextoNeutro("",o.note);
  /* TR nombra «Movimiento» a sus salidas: sin beneficiario solo vale si la llegada del otro banco lleva el
     nombre ENTERO del titular (una llegada también anónima, o de un tercero, no basta). */
  if(benef==="movimiento") return !!(e&&titular)&&traspasoTextoNeutro("",o.concept)&&traspasoTextoNeutro("",o.note)&&[e.merchant,e.obName].some(function(x){ return x!=null&&String(x).trim()&&traspasoDelTitular(titular,x); });
  return sinPre!==benef&&banco.length>=4&&(sinPre===banco||sinPre.indexOf(banco+" ")===0);
}
/* PRUEBA POSITIVA, solo para «Entran» del Plan (orden del 23/12/2026). Aquí no se buscan nombres ajenos: se quita lo que
   se sabe qué es (tu nombre entero, tu banco con su razón social, referencias y las palabras de una transferencia) y,
   si sobra algo, es dudoso. Dudoso = el ingreso se queda en el Plan, y Gastos e Inicio siguen como estaban.
   La lista es CERRADA: una palabra más aquí puede quitarle a alguien un cobro de verdad. */
function traspasoSeguro(s,o,e,titular){
  // Los dos nombres delante y, desde el 2, lo que se escribió: el concepto y cada trozo de la nota.
  const [sale,entra]=[o,e].map(x=>[x.merchant,x.obName,x.concept].concat(String(x.note||"").split(" · ")).map(recNorm));
  const banco=recNorm(entOf(expenseBankOf(e)).label), benef=(sale[1]||sale[0]).replace(TRASPASO_A_RE,"");
  /* «Tu nombre» es aquí palabra por palabra, en cualquier orden: el detector de Gastos se salta las iniciales y los «de»,
     y con una inicial de más o de menos puede ser un familiar. Y un nombre que solo repite el concepto (con «transferencia a» o sin él) lo pudo escribir quien paga: no acredita. */
  const sin=n=>n.replace(TRASPASO_A_RE,"").replace(TRASPASO_DE_RE,"").replace(TRASPASO_COLA_RE,"");
  const palabras=n=>n.split(" ").sort().join(" "), tuyo=n=>titular.indexOf(" ")>0&&palabras(sin(n))===palabras(recNorm(s.settings.profile.fullName));
  const dado=(v,n)=>v.slice(2).map(sin).indexOf(sin(n))<0;
  const alBanco=function(n){ return (n+" ").indexOf(banco+" ")===0; };
  const limpio=function(x){
    let n=x.replace(TRASPASO_A_RE,"");
    if(alBanco(n)) n=n.slice(banco.length).replace(/^(?: (?:bank|banco|s ?a(?: ?u)?|s ?e|a ?g|gmbh|n ?v|plc|sucursal|en|espana|branch)\b)+/,"").trim();
    // «SEPA» o «REF 123» sueltos valen como detrás de «transferencia»; N26 lleva cifras, pero es un banco y no una referencia.
    return n==="movimiento"||n.indexOf("n26")<0&&(tuyo(n)||[n,"transf "+n].some(y=>traspasoTextoNeutro("",y.replace(TRASPASO_COLA_RE,""))));
  };
  // A tu nombre entero, el concepto es tuyo («Vacaciones») y no desmiente nada; el nombre que dio el banco, sí.
  const mio=aNombreDelTitular(s,o)&&tuyo(benef)&&dado(sale,benef);
  return (mio?[sale[0]]:sale).every(limpio)&&entra.every(x=>x==="ingreso"||limpio(x))&&(mio
    ||alBanco(benef)&&dado(sale,benef)
    ||entra.slice(0,2).some(n=>tuyo(n)&&dado(entra,n))
    // El anónimo: nadie nombra a nadie en ninguna de las dos patas. Se deshace con «no es un traspaso».
    ||sale.concat(entra).every(n=>n==="ingreso"||n==="movimiento"||traspasoTextoNeutro("",n)));
}
function traspasosPropiosCalc(s){
  const out=new Map(), propios=new Set((s.accounts||[]).map(function(a){ return a&&a.ent; }).filter(function(b){ return b&&b!=="efectivo"&&b!=="familia"; }));
  out.seguros=new Map();
  // Lo que él dijo que es la misma nómina: se aparta por su palabra, y ya no se empareja sola con otra fila.
  const dicho=nominaRegistro(s);
  dicho.fuera.forEach(function(c,id){ out.set(id,c); out.seguros.set(id,c); });
  if(propios.size<2) return out;
  const deleted=expenseDeletedSet(s), titular=traspasoPalabras(s.settings&&s.settings.profile&&s.settings.profile.fullName);
  const porCent=new Map(), veces=new Map(), dia=new Map();
  (s.expenses||[]).forEach(function(x){
    if(!x||x.possibleDup||x.autoGemelo) return;
    const c=ownTransferCents(x), d=diaCivilDe(x);
    if(!c||!isFinite(d)) return;
    const i=String(x.id), v=veces.get(i); if(v) v.push(x); else veces.set(i,[x]); dia.set(x,d);
    const k=Math.abs(c); let g=porCent.get(k); if(!g){ g={ent:[],sal:[]}; porCent.set(k,g); }
    (c<0?g.ent:g.sal).push(x);
  });
  // Si está borrada se mira al final, solo en los importes que entran y salen: es lo caro, y casi ninguna fila llega (28/12/2026).
  const viva=function(x){ return !expenseIsTombstoned(x,deleted); };
  const firme=function(x){
    if(!esFilaDeBanco(x)||x.obPending||veces.get(String(x.id)).filter(viva).length!==1||!propios.has(expenseBankOf(x))) return false;
    if(dicho.quietas.has(String(x.id))) return false;
    if(x.status&&String(x.status).toUpperCase()!=="BOOK") return false;
    if((x.cur||x.currency)&&String(x.cur||x.currency).toUpperCase()!=="EUR") return false;
    if(x.reciboId||x.debtId||x.goalId||x.metaPend||x.ownTransferRejected||incomeOwnTransferPending(x)) return false;
    return !reciboVetado(s,TRASPASO_NO,traspasoPropioClave(x));
  };
  const cerca=function(lista,x){ const b=expenseBankOf(x), d=dia.get(x); return lista.filter(function(o){ return expenseBankOf(o)!==b&&Math.abs(dia.get(o)-d)<=TRASPASO_VENTANA_DIAS; }); };
  porCent.forEach(function(g){
    if(!g.ent.length||!g.sal.length) return;
    g.ent=g.ent.filter(viva); g.sal=g.sal.filter(viva);
    g.ent.forEach(function(e){
      const salen=cerca(g.sal,e);
      if(salen.length!==1) return;
      const o=salen[0], conj=traspasoConjunta(s,o,e);
      // En la cuenta de los dos la otra persona pone a veces lo mismo: lo que llega allí a otro nombre no es lo tuyo ni crea duda.
      const entran=cerca(g.ent,o).filter(function(x){
        const n=recNorm(x.obName||x.merchant);
        return !conj||x===e||expenseBankOf(x)!==expenseBankOf(e)||n==="movimiento"||n==="ingreso"||traspasoTextoNeutro(titular,n);
      });
      if(entran.length!==1||entran[0]!==e||!firme(e)||!firme(o)) return;
      if(!traspasoEntradaApta(s,e,titular)||!traspasoSalidaApta(s,o,expenseBankOf(e),e,titular,conj)) return;
      out.set(String(e.id),ownTransferCents(e)); out.set(String(o.id),ownTransferCents(o));
      if(conj||traspasoSeguro(s,o,e,titular)) out.seguros.set(String(e.id),ownTransferCents(e));
    });
  });
  return out;
}
function traspasosPropiosDe(s){
  const lista=s&&s.expenses;
  if(!Array.isArray(lista)) return new Map();
  const nombre=s.settings&&s.settings.profile&&s.settings.profile.fullName, deleted=expenseDeletedSet(s), reglas=typeof USER_CAT_RULES!=="undefined"?USER_CAT_RULES:null;
  const c=traspasosPropiosCache.get(lista);
  if(c&&c.accounts===s.accounts&&c.deleted===deleted&&c.reciboNo===s.reciboNo&&c.gemelos===s.gemelos&&c.flows===s.flows&&c.ov===s.catOverrides&&c.nombre===nombre&&c.reglas===reglas) return c.pares;
  const pares=traspasosPropiosCalc(s);
  traspasosPropiosCache.set(lista,{accounts:s.accounts,deleted:deleted,reciboNo:s.reciboNo,gemelos:s.gemelos,flows:s.flows,ov:s.catOverrides,nombre:nombre,reglas:reglas,pares:pares});
  return pares;
}
/* EL DIVIDENDO QUE TRADE REPUBLIC REINVIERTE SOLO (22/12/2026). El banco trae dos «Movimiento» sin nada
   más: entra el dividendo y sale, al céntimo, para comprar el mismo valor. La salida pasaba a Inversión y
   la entrada se quedaba como ingreso del mes.
   NUNCA SE APARTA SOLO (revisión del 23/12/2026): nada dice que sea un dividendo. El servidor descarta ese aviso y
   las transferencias de TR no avisan, así que un cobro y un pago de 0,47 € el mismo día traen las mismas filas. Las
   dos cuentan y la ficha pregunta, también con céntimos.
   Apartar es pasar LAS DOS FILAS a Inversión, como el Saveback: la nube, el widget y un móvil sin actualizar cuentan
   lo mismo, y un mes cerrado no se recalcula. No se compran participaciones: ya las trae la cartera.
   Ante la duda ni se pregunta: otro apunte de ese importe a ±3 días, de cualquier banco o fuente (una compra
   devuelta cae por ahí); algo que Plan espere por ese importe; el aporte fijo; o una fila que él haya tocado. */
const DIVIDENDO_DESDE=Date.UTC(2026,11,1)/864e5, DIVIDENDO_DUDA_DIAS=3, DIVIDENDO_TOPE=200;
/* LO DICHO SE GUARDA con su hora en `reciboNo`, que viaja entre móviles, y de cada fila manda lo último (23/12/2026): sin
   esto, de dos móviles sin red ganaba el último en recuperarla. Cada clave es una frase: «si» o «no» sobre las dos filas,
   «mano» (él le puso Inversión a esa sola), `+ocio` (un «no» en el que a la que sale le puso Ocio; `-` si es la que entra:
   sin ella, el otro móvil no la distinguía de lo que mueve sola la versión anterior, 24/12/2026) o «fecha» (la misma fila, con su día de antes y el de ahora). Junto al id va
   el apunte con su ordinal: la misma fila puede tener otro id en el otro móvil. Empieza por `traspasoNo|` para que un
   móvil sin actualizar tampoco la olvide. */
const DIVIDENDO_PAR=TRASPASO_NO+"|dividendo|";
function dividendoClave(filas,que){
  return DIVIDENDO_PAR+JSON.stringify(filas.slice().sort(function(a,b){ return a.amount-b.amount; }).map(dividendoFila).concat(que));
}
// La fila tal como se apunta: su id en este móvil, el apunte, su cuenta y la referencia del banco.
function dividendoFila(x){ return [String(x.id),reciboNoIdentidad(x),String(x.obAcc||""),String(x.extId||"")]; }
/* ¿Pueden ser la misma? Dos cuentas o dos referencias conocidas y distintas, nunca, aunque coincidan día, importe y texto. Si
   de una se sabe y de la otra no, tampoco se afirma (revisión del 23/12/2026). → true, false, o null si no se sabe. */
function dividendoMisma(a,b){
  const pega=[2,3].map(function(i){ return a[i]&&b[i]?a[i]===b[i]:a[i]||b[i]?null:undefined; });
  return pega.indexOf(false)>=0?false:pega.indexOf(true)>=0||pega[0]===undefined&&pega[1]===undefined?true:null;
}
function dividendoOtraCuenta(a,b){ return !!(a.obAcc&&b.obAcc)&&String(a.obAcc)!==String(b.obAcc); }
const dividendoRegistros=new WeakMap();
/* Lo que hay dicho, sobre las filas vivas. Por id de fila → la otra: `par`, apartadas; `medio`, dijo que sí y a la nube le
   falta alguna; `pareja`, de quien se habló la última vez. `espera`: la otra no ha bajado y no consta borrada; con «sí»
   vigente vale true. No se ofrece ni se le quita: el botón guardaría otra pareja (23/12/2026). `no`: dijo que no; `duda`: a la misma hora se dijo lo contrario, y
   cuentan las dos. `mano`: su categoría la puso él. `elige`: la que eligió al decir que no. `vuelven`: filas en Inversión que ya no son de un dividendo.
   `deRecibo`: el «sí» de una fila que es de un recibo, que no vale. `incierta`: puede ser una de esas filas y no consta. */
function dividendoRegistro(s){
  const lista=s&&s.expenses||[], del=expenseDeletedSet(s), lee=[s&&s.reciboNo,s&&s.reciboNoAt,del,s&&s.fixed,s&&s.oneoffs,s&&s.reciboBorrado,s&&s.gemelos], c=dividendoRegistros.get(lista);
  if(c&&c.lee.every(function(x,i){ return x===lee[i]; })) return c.r;
  const r={no:new Set(),duda:new Set(),mano:new Set(),elige:new Map(),par:new Map(),medio:new Map(),pareja:new Map(),espera:new Map(),vuelven:[],deRecibo:[],dichos:[],incierta:new Set()}, at=s&&s.reciboNoAt||{};
  const porId=new Map(), porApunte=new Map(), ocultas=[], fechas=[], manda=new Map(), de=function(x){ return String(x.id); };
  const apunta=function(k,x){ const l=porApunte.get(k)||[]; if(l.indexOf(x)<0) porApunte.set(k,l.concat(x)); };
  // Por su id; si en este móvil es otro, por la referencia del banco; y si no, por el apunte. Dos que valgan: ninguna.
  const busca=function(q){
    if(porId.has(q[0])) return porId.get(q[0]);
    const vale=function(k){ return (porApunte.get(k)||[]).filter(function(x){ return dividendoMisma(q,dividendoFila(x)); }); };
    const ref=q[3]?vale("#"+q[3]+(JSON.parse(q[1].slice(0,q[1].lastIndexOf("]")+1))[2]<0)):[], l=ref.length?ref:vale(q[1]);
    return l.length===1?l[0]:null;
  };
  (s&&s.reciboNo||[]).forEach(function(k){
    if(String(k).indexOf(DIVIDENDO_PAR)!==0) return;
    let v; try{ v=JSON.parse(k.slice(DIVIDENDO_PAR.length)); }catch(_){ return; }
    const que=v.pop();
    if(que==="fecha") fechas.push({v:v,at:Number(at[k])||0}); else r.dichos.push({k:k,que:que,v:v,at:Number(at[k])||0,filas:[]});
  });
  if(r.dichos.length) lista.forEach(function(x){
    if(!x||x.source!=="ob"||expenseBankOf(x)!=="trade_republic") return;
    if(expenseIsTombstoned(x,del)) return ocultas.push(dividendoFila(x));
    porId.set(de(x),x); apunta(reciboNoIdentidad(x),x); if(x.extId) apunta("#"+x.extId+(x.amount<0),x);
  });
  // Lo que otro móvil dijo con la fecha de antes sigue siendo de esa fila. Dos filas para el mismo apunte: de ninguna.
  fechas.sort(function(a,b){ return a.at-b.at; }).forEach(function(){ fechas.forEach(function(f){
    const x=busca(f.v[1]);
    if(x) apunta(f.v[0][1],x);
  }); });
  /* ¿Consta borrada la que falta? Su lápida, con su banco y su cuenta (`expenseDeletionKey`), y el rastro que deja el borrado
     si sabe la referencia. De otro banco, otra cuenta u otra referencia no es ella; y sin cuenta, la referencia tiene que constar.
     También vale que esté aquí y la app no la enseñe. Cambiar la fecha deja la lápida del día de antes: se mira la del último. */
  const borrada=function(q){
    fechas.forEach(function(f){ if(f.v[0][0]===q[0]||f.v[0][1]===q[1]&&dividendoMisma(f.v[0],q)) q=f.v[1]; });
    if(ocultas.some(function(o){ return o[0]===q[0]||o[1]===q[1]&&dividendoMisma(o,q); })) return true;
    const i=q[1].lastIndexOf("]")+1, f=JSON.parse(q[1].slice(0,i)), k=expenseDeletionKey({source:"ob",ent:f[0],obAcc:q[2],date:f[1],amount:f[2],merchant:f[3]})+q[1].slice(i);
    if(!del||!del[k]) return false;
    const rastro=(s.gemelos||[]).filter(function(g){ return g&&g.aviso===""&&g.banco===k&&g.bankRef; });
    return rastro.length?rastro.some(function(g){ return g.ent===f[0]&&(!q[3]||g.bankRef===q[3]); }):!!q[2]||!q[3];
  };
  const pon=function(m,a,b){ m.set(de(a),b); m.set(de(b),a); };
  const suya=function(x){ return x.category==="inversion"||x.category===(x.amount<0?"ingreso":"otros"); };
  /* También vuelve la que tiene elegida otra categoría y llega como la deja la 4.26.353 («Otros») o con una que se eligió ANTES:
     toda elección deja su marca, así que un «Otros» suyo y posterior ya sería lo elegido. Cualquier otra se respeta (24/12/2026). */
  const vuelve=function(x){
    const k=r.elige.get(de(x)), signo=x.amount<0?"-":"+";
    if(!x.investInvId&&(x.category==="inversion"||k&&k!==x.category&&(suya(x)||r.dichos.some(function(d){ return d.que===signo+x.category&&d.filas.indexOf(x)>=0; })))) r.vuelven.push(x);
  };
  r.dichos.forEach(function(d){ d.filas=d.v.map(busca); });
  // La que podría ser la que falta, y no consta, ni pasa por ella ni se ofrece con otra.
  r.dichos.forEach(function(d){ d.v.forEach(function(q,i){
    if(!d.filas[i]) (porApunte.get(q[1])||[]).forEach(function(x){ if(dividendoMisma(q,dividendoFila(x))!==false) r.incierta.add(de(x)); });
  }); });
  // Primero quién manda en cada fila, por la hora; después se clasifica.
  r.dichos.sort(function(a,b){ return b.at-a.at||(a.k<b.k?-1:1); }).forEach(function(d){
    const a=d.filas[0], b=d.filas[1];
    if(a&&b&&!r.pareja.has(de(a))&&!r.pareja.has(de(b))) pon(r.pareja,a,b);
    d.filas.forEach(function(x){
      const g=x&&manda.get(de(x));
      if(x&&!g) manda.set(de(x),d);
      else if(g&&g.at===d.at&&(g.que!==d.que||g.filas.some(function(y,i){ return y!==d.filas[i]; }))) r.duda.add(de(x));
    });
  });
  r.dichos.forEach(function(d){
    const suyo=d.filas.map(function(x){ return !!x&&manda.get(de(x))===d; }), a=d.filas[0], b=d.filas[1];
    if(d.que==="si"&&suyo[0]&&suyo[1]&&a!==b&&!r.duda.has(de(a))&&!r.duda.has(de(b))&&ownTransferCents(a)===-ownTransferCents(b)&&suya(a)&&suya(b)){
      if(!dividendoEsDeRecibo(s,b)) return pon(a.category==="inversion"&&b.category==="inversion"?r.par:r.medio,a,b);
      r.deRecibo.push(d);
    }
    d.filas.forEach(function(x,i){
      if(!suyo[i]) return;
      const si=d.que==="si"&&!r.duda.has(de(x)), falta=!!d.v[1-i]&&!d.filas[1-i]&&!borrada(d.v[1-i]);
      if(!si) r[d.que==="mano"&&!r.duda.has(de(x))?"mano":"no"].add(de(x));
      if(d.que[0]===(x.amount<0?"-":"+")) r.elige.set(de(x),d.que.slice(1));
      if(falta&&si&&i===1&&dividendoEsDeRecibo(s,x)) r.deRecibo.push(d);
      else if(falta){ r.espera.set(de(x),si); if(si) return; }   // no se sabe todavía: se queda como está
      if(!r.mano.has(de(x))) vuelve(x);
    });
  });
  dividendoRegistros.set(lista,{lee:lee,r:r});
  return r;
}
// Borrar una (o deshacerlo) mueve a la otra, si sigue donde estaba.
function dividendoMueve(lista,id,de,a){
  return lista.map(function(x){
    if(x.id!==id||x.category!==de) return x;
    const y=Object.assign({},x,{category:a,catStale:catStaleAfter(x,a)}); delete y.catAckAt; return y;
  });
}
// Lo que él acaba de decir de esas filas, siempre después de lo que ya constaba de ellas. → {reciboNo, reciboNoAt}.
function dividendoDice(s,filas,que){
  let hora=Date.now();
  dividendoRegistro(s).dichos.forEach(function(d){ if(d.filas.some(function(x){ return x&&filas.some(function(f){ return f.id===x.id; }); })) hora=Math.max(hora,d.at+1); });
  return reciboNoPon(s,[dividendoClave(filas,que)],true,hora);
}
function dividendoNombrada(s,e){ return dividendoRegistro(s).dichos.some(function(d){ return d.filas.some(function(x){ return x&&x.id===e.id; }); }); }
/* Cambiarle el día a una fila de la que ya se ha hablado (o se pregunta) no es decir nada nuevo: solo se apunta que el
   apunte de antes y el de ahora son la misma, y lo dicho conserva su hora. */
function dividendoFecha(s,antes,ahora){
  if(String(antes.date).slice(0,10)===String(ahora.date).slice(0,10)||!dividendoNombrada(s,antes)&&!dividendoPosible(antes,s)) return null;
  return reciboNoPon(s,[DIVIDENDO_PAR+JSON.stringify([antes,ahora].map(dividendoFila).concat("fecha"))],true,Date.now());
}
// ¿Entra una y sale la otra, lo mismo y menos de 200 €, en Trade Republic, y sale ese día o el siguiente?
function dividendoCasan(a,b){
  if(!a||!b||a.source!=="ob"||b.source!=="ob"||!Number(a.amount)||!(Math.abs(a.amount)<DIVIDENDO_TOPE)||ownTransferCents(a)!==-ownTransferCents(b)) return false;
  if(expenseBankOf(a)!=="trade_republic"||expenseBankOf(b)!=="trade_republic"||dividendoOtraCuenta(a,b)) return false;
  const entra=a.amount<0?a:b, dias=diaCivilDe(entra===a?b:a)-diaCivilDe(entra);
  return diaCivilDe(entra)>=DIVIDENDO_DESDE&&(dias===0||dias===1);
}
// De un recibo por su marca, o porque el Plan lo da por pagado con ella aunque la marca no haya bajado todavía.
function dividendoEsDeRecibo(s,x){
  const yo=fixedPaymentIdentity(expenseBankOf(x),x);
  return !!cargoDeRecibo(x,s)||(s.fixed||[]).some(function(f){ const p=f&&f.paymentProofs||{}; return Object.keys(p).some(function(k){ const q=p[k];
    // Pagado con otro cargo igual del extracto: la referencia dice que no es este.
    return q&&q.identity===yo&&!(q.kind==="book"&&q.key&&x.extId&&q.key!==q.bank+"|"+x.extId); }); });
}
// `dicha`: de esta ya habló él, así que haberla tocado no la descarta.
function dividendoFilaApta(s,x,dicha){
  if(!x.id||x.obPending||x.possibleDup||x.autoGemelo||x.renamePending) return false;
  if(x.status&&String(x.status).toUpperCase()!=="BOOK") return false;
  if((x.cur||x.currency)&&String(x.cur||x.currency).toUpperCase()!=="EUR") return false;
  if(x.reciboId||x.debtId||x.goalId||x.metaPend||x.investInvId||x.ownTransferRejected||(dicha?x.notePending:x.catAckAt!=null||incomeOwnTransferPending(x))) return false;
  if(!sinComercioReal(x.merchant)||x.obName!=null&&!sinComercioReal(x.obName)||String(x.concept||"").trim()||String(x.note||"").trim()) return false;
  if(!(x.amount<0?x.category==="ingreso":x.category==="otros"||x.category==="inversion")||subOf(x,s)) return false;
  return dicha||!reciboVetado(s,TRASPASO_NO,traspasoPropioClave(x));
}
// Lo que Plan espera por un importe parecido en ese banco es eso, no un dividendo. Una cuota o un recibo a 0
// no espera nada: con la holgura de 50 céntimos taparía los dividendos de céntimos, que son los normales.
// De uno compartido cuenta tu parte y también lo que cobra el banco, que es lo que trae la fila.
function dividendoEsperadoEnPlan(s,e){
  const importe=Math.abs(e.amount), y=Number(diaMadrid(e.date).slice(0,4)), m=Number(diaMadrid(e.date).slice(5,7));
  const espera=function(x){ x=Number(x); return x>0&&recAmtClose(x,importe); };
  return (s.flows||[]).some(function(f){ return f&&(f.from==="trade_republic"||flowBancoEntra(f)==="trade_republic")&&espera(f.amount); })
    ||(s.fixed||[]).concat(s.oneoffs||[]).some(function(f){ return f&&(espera(f.amount)||espera(f.bankAmount)); })
    ||(s.fixed||[]).some(function(f){ return f&&espera(fixedBancoIn(f,m,y)); })
    ||(s.debts||[]).some(function(d){ return d&&espera(d.monthly); });
}
// → la otra pata si `e` puede ser medio dividendo reinvertido, se haya hablado ya de ella o no; o null.
function dividendoCandidata(e,s){
  if(!e||!s||e.source!=="ob"||expenseBankOf(e)!=="trade_republic") return null;
  const reg=dividendoRegistro(s), id=String(e.id), hablada=function(x){ return reg.no.has(String(x.id)); }, apta=function(x){ return !reg.mano.has(String(x.id))&&!reg.espera.has(String(x.id))&&!reg.incierta.has(String(x.id))&&dividendoFilaApta(s,x,hablada(x)); };
  if(reg.medio.has(id)) return reg.medio.get(id);
  if(reg.par.has(id)||!apta(e)) return null;
  const cuentas=(s.accounts||[]).filter(function(a){ return a&&a.ent==="trade_republic"&&a.rewardInv; }), importe=Math.abs(e.amount);
  if(!cuentas.length||cuentas.some(function(c){ return c.monthlyInvest>0&&Math.abs(importe-c.monthlyInvest)<0.01; })||dividendoEsperadoEnPlan(s,e)) return null;
  const libre=function(o){ return dividendoEsDeRecibo(s,e.amount>0?e:o)?null:o; }, suya=reg.pareja.get(id);
  if(hablada(e)&&suya&&hablada(suya)&&apta(suya)&&ownTransferCents(e)===-ownTransferCents(suya)) return libre(suya);
  // Las que ya son de una pareja, apartada, descartada o a medio bajar, no cuentan como otro apunte igual.
  const emparejada=function(x){ const k=String(x.id); return reg.par.has(k)||reg.medio.has(k)||reg.espera.has(k)||reg.no.has(k)&&reg.pareja.has(k); };
  const deleted=expenseDeletedSet(s), cts=Math.round(importe*100), igual=function(x){ return Math.round(Math.abs(Number(x.amount))*100)===cts; };
  const filas=(s.expenses||[]).filter(function(x){ return x&&igual(x)&&!emparejada(x)&&!expenseIsTombstoned(x,deleted); });
  // Los bancos que no son de gasto diario solo están aquí: el dinero que viene de otro banco tuyo y sigue a otro no es un dividendo.
  const todas=filas.concat((s.bankTx||[]).filter(function(x){ return x&&x.ent!=="trade_republic"&&igual(x); }));
  const cerca=function(p){ return todas.filter(function(q){ return q!==p&&q.id!==p.id&&Math.abs(diaCivilDe(q)-diaCivilDe(p))<=DIVIDENDO_DUDA_DIAS; }); };
  const a=cerca(e), grupo=[e].concat(a);
  if(!a.every(function(x){ return filas.indexOf(x)>=0&&apta(x); })) return null;
  // Varias parejas iguales solo si son del mismo día y no sobra ninguna: la primera entrada con la primera salida, igual en todos los móviles.
  const cta=function(x){ return String(x.obAcc||""); };
  const lado=function(entra){ return grupo.filter(function(x){ return x.amount<0===entra; }).sort(function(x,y){ return (cta(x)<cta(y)?-1:cta(x)>cta(y)?1:0)||obOrdinalOf(x)-obOrdinalOf(y)||(String(x.id)<String(y.id)?-1:1); }); };
  const mia=lado(e.amount<0), otra=lado(!(e.amount<0)), o=otra[mia.indexOf(e)];
  // Cada una con la de su cuenta. Si de una se sabe y de la otra no, no se pregunta.
  if(mia.length!==otra.length||mia.some(function(x,i){ return cta(x)!==cta(otra[i]); })||!dividendoCasan(e,o)||(a.length===1?cerca(o).length!==1:a.some(function(x){ return diaCivilDe(x)!==diaCivilDe(e); }))) return null;
  const tras=traspasosPropiosDe(s);
  return tras.has(id)||tras.has(String(o.id))?null:libre(o);
}
// Se pregunta mientras no haya dicho nada, o si dijo cosas contrarias a la vez.
function dividendoPosible(e,s){
  const o=dividendoCandidata(e,s), reg=o&&dividendoRegistro(s), nego=function(x){ return reg.no.has(String(x.id))&&!reg.duda.has(String(x.id)); };
  return o&&!nego(e)&&!nego(o)?o:null;
}
// → la otra pata si ya dijo que no y las dos siguen contando: el mismo botón deja volverse atrás.
function dividendoDescartado(e,s){ return dividendoPosible(e,s)?null:dividendoCandidata(e,s); }
// → la otra pata si `e` está apartada como dividendo, o null. Que no cuente lo dice su categoría; esto pone el nombre y deja deshacerlo.
function dividendoReinvertido(e,s){
  return e&&s&&e.category==="inversion"&&dividendoRegistro(s).par.get(String(e.id))||null;
}
/* ¿ES LA MISMA NÓMINA? (23/12/2026). Cobra en un banco y se la pasa a otro con «NOMINA» en el concepto: la llegada parece
   otro sueldo y «Entran» sale doblado. Nada de lo que trae el banco prueba de quién es la otra cuenta, así que NUNCA se
   aparta sola: se pregunta, y mientras no conteste cuenta todo como contaba.
   LO DICHO viaja en `reciboNo`, como lo del dividendo, pero aquí no manda la hora: dos móviles con el reloj distinto daban por
   buena la respuesta equivocada. Cada clave es el estado ENTERO de una llegada y no se levanta nunca: `e` la llegada, `r`
   («si», «no» o «nada» al deshacer), `n` la nómina que él señaló, `s` su salida, `x` las salidas que dijo que no eran y `p` las
   respuestas que ya conocía ese móvil. Vale la que ninguna otra cita; si quedan dos que se contradicen, se vuelve a preguntar.
   Un «sí» sin `s` es «falta la salida»: la que llegue después y encaje también se pregunta, aunque sea la única. */
const NOMINA_DICHO=TRASPASO_NO+"|nomina|", NOMINA_ANTES_DIAS=31, NOMINA_ESPERA_DIAS=45;
const NOMINA_RE=/\b(nomina|salario|sueldo|salary|payroll|haberes)\b/;
// Lo que acompaña a la palabra sin nombrar a nadie: «NOMINA NOVIEMBRE 2026», «Abono nómina», «Transferencia recibida».
const NOMINA_RELLENO_RE=/^(?:\d+|nominas?|salario|sueldo|salary|payroll|haberes|movimiento|ingreso|abono|pago|paga|extra|mes|transferencias?|transfer|traspasos?|transf|recibida|emitida|inmediata|sepa|desde|from|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)$/;
const NOMINA_NADA={de:new Map(),fuera:new Map(),suyas:new Map(),quietas:new Set(),cogidas:new Set(),espera:[]};
const nominaRegistros=new WeakMap(), nominaPreguntasCache=new WeakMap();
// Con el nombre que le puso él, si lo cambió: la lápida de un borrado lleva ese y no el del banco.
function nominaFila(x){ return dividendoFila(x).concat(x.obName!=null&&x.obName!==x.merchant?[String(x.merchant||"")]:[]); }
function nominaApunte(q){ return JSON.parse(q[1].slice(0,q[1].lastIndexOf("]")+1)); }
function nominaDia(q){ return diaCivilDe({date:nominaApunte(q)[1]}); }
/* Lo dicho vale para la fila TAL COMO LA VIO: importe, banco, cuenta y referencia (23/12/2026, revisión: el banco corregía 1.500 a
   1.800 y se apartaban 300 € de los que nadie había hablado). El día, el nombre, la nota y la categoría no la hacen otra. */
function nominaIgual(q,x){ const f=nominaApunte(q); return Number(x.amount)===f[2]&&expenseBankOf(x)===f[0]&&dividendoMisma(q,dividendoFila(x))!==false; }
function nominaEs(q,x){ return nominaIgual(q,x)&&(q[0]===String(x.id)||q[1]===reciboNoIdentidad(x)&&dividendoMisma(q,dividendoFila(x))===true); }
function nominaEsta(m,e){ return !!e&&m.has(String(e.id))&&m.get(String(e.id))===ownTransferCents(e); }
// ¿Consta borrada? Por su lápida (la de una fila a mano lleva su id) o por la referencia que deja el borrado.
function nominaBorrada(s,del,q){
  const f=nominaApunte(q), ord=q[1].slice(q[1].lastIndexOf("]")+1);
  if((s.gemelos||[]).some(function(g){ return g&&g.aviso===""&&g.bankRef&&g.bankRef===q[3]&&g.ent===f[0]; })) return true;
  return !!del&&[f[3]].concat(q[4]||[]).some(function(m){
    const x={ent:f[0],date:f[1],amount:f[2],merchant:m,id:q[0]};
    return del[expenseDeletionKey(Object.assign({source:"ob",obAcc:q[2]},x))+ord]||del[keyOfExpense(Object.assign({source:"manual"},x))];
  });
}
// Al cambiarle el banco la cuenta o la referencia pueden quedar dos filas con el mismo id: lo que se aparta va por id y céntimo, y se llevaría las dos.
function nominaSola(l,x,del){ return !l.some(function(y){ return y&&y!==x&&String(y.id)===String(x.id)&&ownTransferCents(y)===ownTransferCents(x)&&!expenseIsTombstoned(y,del); }); }
// Un móvil sin actualizar edita el importe borrando la fila y dando de alta otra: mismo día, banco y nombre, y sin referencia que las una.
function nominaRehecha(q,x){
  if(!x||!(x.amount>0)||q[1].indexOf(String(x.date).slice(0,10))<0) return false;
  const f=nominaApunte(q);
  return Number(x.amount)!==f[2]&&dividendoMisma(q,dividendoFila(x))!==false
    &&traspasoPropioClave(Object.assign({},x,{amount:f[2]}))===JSON.stringify(f);
}
/* → `de`: por id de la llegada, lo que vale de ella. `fuera`: las filas que no cuentan. `suyas`: las que él confirmó como nómina.
   `espera`: días de lo que confirmó y aún no ha bajado entero; hasta entonces cuenta todo, como antes de contestar.
   `nulo`: alguna fila ya no es la que vio. Lo dicho queda apuntado, no aparta nada y se pregunta otra vez. */
function nominaRegistro(s){
  const lista=s&&s.expenses, no=s&&s.reciboNo;
  if(!Array.isArray(lista)||!no||!no.length) return NOMINA_NADA;
  const del=expenseDeletedSet(s), c=nominaRegistros.get(lista);
  if(c&&c.no===no&&c.del===del&&c.gemelos===s.gemelos) return c.r;
  const guarda=function(r){ nominaRegistros.set(lista,{no:no,del:del,gemelos:s.gemelos,r:r}); return r; };
  const dichos=new Map(), citados=new Set();
  no.forEach(function(k){
    if(String(k).indexOf(NOMINA_DICHO)!==0) return;
    try{ const v=JSON.parse(k.slice(NOMINA_DICHO.length)); nominaApunte(v.e); v.p.forEach(function(h){ citados.add(h); }); dichos.set(obConfirmedHash(k),v); }catch(_){}
  });
  if(!dichos.size) return guarda(NOMINA_NADA);
  const r={de:new Map(),fuera:new Map(),suyas:new Map(),quietas:new Set(),cogidas:new Set(),espera:[],dichos:dichos};
  const ids=new Set(), cts=new Set(), refs=new Set(), filas=[];
  dichos.forEach(function(v){ [v.e,v.n,v.s].forEach(function(q){ if(q){ ids.add(q[0]); cts.add(nominaApunte(q)[2]); if(q[3]) refs.add(q[3]); } }); });
  lista.forEach(function(x){
    if(x&&(ids.has(String(x.id))||cts.has(Number(x.amount))||refs.has(String(x.extId)))&&!expenseIsTombstoned(x,del)) filas.push(x);
  });
  /* Por su id; si en este móvil es otro, por la referencia del banco; y si no, por el apunte con su cuenta. Dos que valgan: ninguna.
     `otra`: está, pero cambiada o pendiente. Entonces no se busca más: un gemelo de lo que vio no es ella. */
  const mira=function(q){
    const f=nominaApunte(q), igual=function(x){ return nominaIgual(q,x); }, id=filas.filter(function(x){ return String(x.id)===q[0]; });
    const ref=filas.filter(function(x){ return q[3]&&String(x.extId)===q[3]&&expenseBankOf(x)===f[0]&&x.amount<0===f[2]<0&&dividendoMisma(q,dividendoFila(x)); });
    let l=id.filter(igual); if(!l.length) l=ref.filter(igual);
    if(!l.length&&(ref[0]||id[0])) return {x:ref[0]||id[0],otra:true};
    if(!l.length) l=filas.filter(function(x){ return nominaEs(q,x); });
    const x=l[0], sola=l.length===1&&nominaSola(filas,x,del);
    return {x:sola?x:null,otra:sola&&!nominaFirme(x)};
  };
  const busca=function(q){ return mira(q).x; };
  dichos.forEach(function(v,h){
    if(citados.has(h)) return;
    const e=busca(v.e);
    if(!e){ if(v.r==="si"&&!nominaBorrada(s,del,v.e)) r.espera.push(nominaDia(v.e)); return; }
    const g=r.de.get(String(e.id))||{e:e,cab:[]}; g.cab.push({h:h,v:v}); r.de.set(String(e.id),g);
  });
  // Un «no» deja también el veto de siempre, que no distingue dos apuntes iguales del mismo día: ese no contradice al «sí» del otro.
  const vetos=new Set(); r.de.forEach(function(g){ if(g.cab.every(function(d){ return d.v.r==="no"; })) vetos.add(traspasoPropioClave(g.e)); });
  const vetada=function(x){ const k=traspasoPropioClave(x); return !vetos.has(k)&&reciboVetado(s,TRASPASO_NO,k); };
  const misma=function(a,b){ const x=busca(a), y=busca(b); return x||y?x===y:a[0]===b[0]||a[1]===b[1]&&dividendoMisma(a,b)!==false; };
  r.de.forEach(function(g){
    const vs=g.cab.map(function(d){ return d.v; }), ss=vs.map(function(v){ return v.s; }).filter(Boolean);
    g.r=vs[0].r; g.x=[].concat.apply([],vs.map(function(v){ return v.x; })); g.n=g.s=null;
    const filasDe=function(l){ return Array.from(new Set(l.filter(Boolean).map(busca).filter(Boolean))); };
    g.ns=filasDe(vs.map(function(v){ return v.n; })); g.ss=filasDe(ss);
    if(vs.some(function(v){ return [v.e,v.n,v.s].some(function(q){ return q&&mira(q).otra; }); })){ g.r="nulo"; return; }
    if(vs.some(function(v){ return v.r!==g.r; })){ g.r="conflicto"; return; }
    if(g.r!=="si") return;
    if(vs.some(function(v){ return !misma(v.n,vs[0].n); })||ss.some(function(q){ return !misma(q,ss[0])||g.x.some(function(o){ return misma(o,q); }); })||vetada(g.e)){ g.r="conflicto"; return; }
    if(g.e.category!=="ingreso"&&g.e.category!=="traspaso"){ g.r="nulo"; return; }   // le puso otra cosa: eso manda
    g.n=busca(vs[0].n);
    // Sin su nómina no hay «misma nómina»: si la borró o ya no es un ingreso, la llegada vuelve a contar.
    if(g.n?g.n.category!=="ingreso":nominaBorrada(s,del,vs[0].n)){ g.r="nulo"; return; }
    if(ss.length){ g.s=busca(ss[0]); if(g.s?vetada(g.s):!nominaBorrada(s,del,ss[0])) g.r=g.s?"conflicto":"espera"; }
    if(g.r==="si"&&ss.length&&!g.s&&lista.some(function(x){ return nominaRehecha(ss[0],x)&&!expenseIsTombstoned(x,del); })){ g.r="nulo"; return; }
    if(!g.n) g.r="espera";
    if(g.r==="espera") r.espera.push(diaCivilDe(g.e));
  });
  const valen=function(){ return Array.from(r.de.values()).filter(function(g){ return g.r==="si"; }); };
  // La misma salida para dos llegadas, o dos llegadas que se señalan entre sí: no puede ser, y no se elige por él.
  valen().filter(function(g,i,l){
    const vistas=new Set(); let k=g;
    while(k&&k.r==="si"&&!vistas.has(k)){ vistas.add(k); k=r.de.get(String(k.n.id)); }
    return k===g||g.s&&l.some(function(o){ return o!==g&&o.s===g.s; });
  }).forEach(function(g){ g.r="conflicto"; });
  valen().forEach(function(g){
    [g.e,g.s].forEach(function(x){ if(x) r.fuera.set(String(x.id),ownTransferCents(x)); });
    if(g.s) r.cogidas.add(String(g.s.id));
    r.suyas.set(String(g.n.id),ownTransferCents(g.n));
    [g.e,g.n,g.s].forEach(function(x){ if(x) r.quietas.add(String(x.id)); });
  });
  // «No»: es un sueldo, también en el móvil que no recibió el concepto y no lo vería.
  r.de.forEach(function(g){ if(g.r==="no"&&g.e.category==="ingreso") r.suyas.set(String(g.e.id),ownTransferCents(g.e)); });
  return guarda(r);
}
function nominaAsentada(x){ return !x.possibleDup&&!x.autoGemelo&&nominaFirme(x); }
function nominaFirme(x){
  return !x.obPending&&!(x.status&&String(x.status).toUpperCase()!=="BOOK")&&!((x.cur||x.currency)&&String(x.cur||x.currency).toUpperCase()!=="EUR");
}
function nominaLibre(x){ return !(x.reciboId||x.debtId||x.goalId||x.metaPend||x.investInvId||x.ownTransferRejected); }
function nominaPalabras(x){ return recNorm(x).split(" ").filter(function(k){ return k.length>=2&&!DEBEN_PALABRAS_NO[k]&&!NOMINA_RELLENO_RE.test(k); }); }
/* ¿Dice «nómina» y no nombra a nadie más que a él? Con su nombre valen palabras de más o de menos (una inicial, un apellido):
   aquí solo se pregunta. Pero un nombre de pila distinto con los mismos apellidos es otra persona. Sin nombre en el perfil no se
   puede descartar, y se pregunta; salvo que el propio título sea «NOMINA EMPRESA» o una sociedad. */
function nominaLlegada(s,e){
  const titular=nominaPalabras(s.settings&&s.settings.profile&&s.settings.profile.fullName);
  if(!NOMINA_RE.test(textoFila(e))) return false;
  return [e.merchant,e.obName].every(function(x){
    const w=nominaPalabras(x), comunes=w.filter(function(k){ return titular.indexOf(k)>=0; }).length;
    return !w.length||(titular.length>1?comunes>1&&(comunes===w.length||comunes===titular.length)
      :!NOMINA_RE.test(recNorm(x))&&!/ (s ?l ?u?|s ?a ?u?|sociedad|empresa|gmbh|ltd|inc)$/.test(recNorm(x)));
  });
}
// El concepto puede repetir su nombre o el de la empresa que ya le paga; una empresa que no se ha visto es otro sueldo.
function nominaConceptoVale(s,e,ns){
  const vistas=nominaPalabras([s.settings&&s.settings.profile&&s.settings.profile.fullName,e.merchant,e.obName].concat([].concat.apply([],ns.map(function(n){ return [n.merchant,n.obName,n.concept]; }))).join(" "));
  return nominaPalabras([e.concept,e.note].join(" ")).every(function(k){ return vistas.indexOf(k)>=0; });
}
// Las salidas que encajan con esa llegada: mismo céntimo, otra cuenta y a tres días. `pend`: hay una que el banco aún no ha asentado.
function nominaSalidas(s,e,g,filas,reg,pares){
  const d=diaCivilDe(e), c=-ownTransferCents(e), del=expenseDeletedSet(s);
  let pend=false;
  const l=filas.filter(function(o){
    if(!(o.amount>0)||ownTransferCents(o)!==c||!(Math.abs(diaCivilDe(o)-d)<=TRASPASO_VENTANA_DIAS)||repOtraCuenta(o,e)!==true||!nominaLibre(o)) return false;
    if(isAtmWithdrawal(o.merchant)||isAtmWithdrawal(o.obName)||o.withdrawalConfirmedAt||CAT_NEUTRAS[o.category]&&o.category!=="traspaso") return false;
    if(reg.cogidas.has(String(o.id))||pares.has(String(o.id))||g&&g.x.some(function(q){ return nominaEs(q,o); })||expenseIsTombstoned(o,del)) return false;
    if(reciboVetado(s,TRASPASO_NO,traspasoPropioClave(o))) return false;
    if(o.obPending) pend=true;
    return nominaAsentada(o);
  });
  return {l:l,pend:pend};
}
/* Lo que hay que preguntarle ahora. `llegada`: ¿es la misma nómina que una de `ns`?, con las salidas `ss` que encajan.
   `salida`: ya dijo que sí y ha aparecido una que encaja. `conflicto`: dos móviles dijeron cosas distintas.
   Solo del periodo en curso: lo cerrado no se mueve si no lo había tocado él. */
function nominaPreguntas(s,nowMs){
  const lista=s&&s.expenses;
  if(!Array.isArray(lista)) return [];
  const now=nowMs!=null?nowMs:Date.now(), del=expenseDeletedSet(s), reg=nominaRegistro(s), pares=traspasosPropiosDe(s), ciclo=!!(s.settings&&s.settings.budgetCycle);
  const lee=[reg,pares,del,s.accounts,s.reciboNo,s.flows,ciclo,s.settings&&s.settings.profile,new Date(now).toDateString()], c=nominaPreguntasCache.get(lista);
  if(c&&c.lee.every(function(x,i){ return x===lee[i]; })) return c.l;
  const paga=ciclo?budgetPaydayOf(s,now):null, desde=Math.min(inicioDeMesMs(now),paga?paga.start.getTime():Infinity);
  const propios=new Set((s.accounts||[]).map(function(a){ return a&&a.ent; }).filter(function(b){ return b&&b!=="efectivo"&&b!=="familia"; }));
  const out=[], entran=lista.filter(function(x){ return x&&x.amount<0&&x.category==="ingreso"&&nominaAsentada(x)&&nominaLibre(x); });
  const otras=function(e){
    const d=diaCivilDe(e);
    return entran.filter(function(n){
      const dias=d-diaCivilDe(n);
      return n!==e&&n.amount<=-200&&dias>=-TRASPASO_VENTANA_DIAS&&dias<=NOMINA_ANTES_DIAS&&repOtraCuenta(n,e)===true&&!pares.has(String(n.id))&&!expenseIsTombstoned(n,del);
    }).map(function(n){ return {n:n,dice:NOMINA_RE.test(textoFila(n))||reg.suyas.has(String(n.id))?0:1,ajena:nominaLlegada(s,n)?1:0,d:Math.abs(d-diaCivilDe(n))}; })
      .sort(function(a,b){ return a.ajena-b.ajena||a.dice-b.dice||a.d-b.d||(String(a.n.id)<String(b.n.id)?-1:1); }).map(function(x){ return x.n; });
  };
  const junta=function(a,b){ return a.concat(b.filter(function(x){ return a.indexOf(x)<0; })); };
  entran.forEach(function(e){
    const g=reg.de.get(String(e.id)), r=g&&g.r;
    if(r==="no"||r==="espera"||g&&g.e!==e) return;
    if(r==="si"){
      const sal=g.s?{l:[]}:nominaSalidas(s,e,g,lista,reg,pares);
      if(sal.l.length) out.push({tipo:"salida",e:e,ns:[g.n],ss:sal.l,g:g});
      return;
    }
    if(r!=="conflicto"){
      if(dateMs(e.date)<desde||!g&&e.catAckAt!=null||pares.has(String(e.id))||!propios.has(expenseBankOf(e))||!nominaLlegada(s,e)||expenseIsTombstoned(e,del)) return;
      if(nominaVetoSuelto(s,reg,e)) return;
    }
    const ns=junta(r==="conflicto"?g.ns:[],otras(e));
    if(!ns.length||r!=="conflicto"&&!nominaConceptoVale(s,e,ns)) return;
    const sal=nominaSalidas(s,e,null,lista,reg,pares), ss=junta(sal.l,r==="conflicto"?g.ss:[]);
    if(sal.pend&&!ss.length) return;   // el banco la está asentando: en un día o dos se verá entera
    if([e].concat(ns,ss).some(function(x){ return !nominaSola(lista,x,del); })) return;   // su respuesta no podría valer
    out.push({tipo:"llegada",e:e,ns:ns,ss:ss,g:g||null,conflicto:r==="conflicto"});
  });
  // La contestada hace menos, al final: con la misma salida en dos llegadas, contestar la primera deja delante la otra.
  const hora=function(q){ return q.conflicto?Math.max.apply(null,q.g.cab.map(function(d){ return Number(s.reciboNoAt&&s.reciboNoAt[NOMINA_DICHO+JSON.stringify(d.v)])||0; })):0; };
  out.sort(function(a,b){ return hora(a)-hora(b)||dateMs(b.e.date)-dateMs(a.e.date); });
  nominaPreguntasCache.set(lista,{lee:lee,l:out});
  return out;
}
// ¿Dijo ya «no es un traspaso» de ella? Sin contar el que dejó el «no» a otro apunte igual del mismo día.
function nominaVetoSuelto(s,reg,e){
  const k=traspasoPropioClave(e);
  return reciboVetado(s,TRASPASO_NO,k)&&!Array.from(reg.de.values()).some(function(g){ return g.r==="no"&&g.e!==e&&traspasoPropioClave(g.e)===k; });
}
// Con algo sin contestar o sin bajar, el sueldo no se sabe: no se propone un límite.
function nominaEnDuda(s,nowMs){
  const hoy=diaCivilDe({date:new Date(nowMs!=null?nowMs:Date.now()).toISOString()});
  return nominaRegistro(s).espera.some(function(d){ return hoy-d<=NOMINA_ESPERA_DIAS; })||nominaPreguntas(s,nowMs).length>0;
}
/* Guarda lo que acaba de decir de la llegada `e`. `n` y `s`, filas; `x`, filas o lo ya apuntado. El «no» deja además el «no es un
   traspaso» de siempre, que es lo que entiende un móvil sin actualizar, y el «sí» lo quita. → {reciboNo, reciboNoAt}. */
function nominaDice(s,e,v,ahora){
  const reg=nominaRegistro(s), g=reg.de.get(String(e.id)), fila=function(x){ return Array.isArray(x)?x:nominaFila(x); };
  const x=(v.x||[]).map(function(o){ return JSON.stringify(fila(o)); }).sort().filter(function(o,i,l){ return o!==l[i-1]; }).map(function(o){ return JSON.parse(o); });
  const dicho={e:v.e||fila(e),r:v.r,n:v.n?fila(v.n):null,s:v.s?fila(v.s):null,x:x,p:g?g.cab.map(function(d){ return d.h; }).sort():[]}, t=ahora||Date.now();
  let out=reciboNoPon(s,[NOMINA_DICHO+JSON.stringify(dicho)],true,t);
  const mas=Object.assign({},s,out);
  if(v.r==="no") out=traspasoPropioNoPon(mas,e,t);
  else if(nominaVetoSuelto(s,reg,e)) out=reciboNoPon(mas,[TRASPASO_NO+"|"+traspasoPropioClave(e)],false,t);
  return out;
}
// Volver a lo que había antes de la última respuesta: si era sobre la salida, sigue en pie el «sí» a la llegada.
function nominaDeshace(s,e,ahora){
  const reg=nominaRegistro(s), g=reg.de.get(String(e.id));
  if(!g) return null;
  const v=g.cab[0].v, a=g.cab.length===1&&v.p.length===1&&reg.dichos.get(v.p[0]);
  const deSalida=a&&v.r==="si"&&a.r==="si"&&!a.s&&nominaIgual(a.e,e)&&JSON.stringify(a.n)===JSON.stringify(v.n)&&(v.s||v.x.length>a.x.length);
  return nominaDice(s,e,deSalida?{r:"si",n:a.n,x:a.x}:{r:"nada"},ahora);
}
/* ¿ES TU NÓMINA DEL DÍA 31, QUE HA LLEGADO ANTES? (26/12/2026). La de diciembre entra hacia el 22: el banco ya la trae y su
   día la sumaba otra vez hasta volver a leer. Hasta 7 días y sin duda se reconoce sola (`flowEarlyBankMatches`); lo demás, adivinarlo
   confundía un alquiler, un Bizum o el sueldo de otra empresa y quitaba dinero que sí iba a entrar. Se pregunta.
   La respuesta viaja como las de arriba (misma fila, `p` = las que ya conocía) con otro prefijo, que una versión anterior
   conserva sin leerlo. La de la última semana, con «7» detrás (28/12/2026): la 4.26.394 lee la otra, ahí ya la descontaba sola y
   con un «sí» quitaba 2.000 dos veces en el otro móvil. Se descuenta al pintar (`cobrosLeidosDelMes`, 07), sin escribir ni saldo ni entradas: así
   deshacer es inmediato, dos móviles dan lo mismo, y si cambia el día, el importe o el banco de la previsión se recalcula solo. Lo único que
   escribe es lo que ya estaba guardado y la respuesta desmiente (`adelantoMueve`). */
const ADELANTO_DICHO=TRASPASO_NO+"|adelanto", ADELANTO_DIAS=15, adelantoCache=new WeakMap();
// Ni un anticipo, ni la extra, ni lo que manda una persona es la nómina del mes, aunque el importe se parezca.
const ADELANTO_NO_RE=/\b(bizum|anticip\w*|adelant\w*|bestreta|extra\w*|bonus|atrasos|prestamo|reembolso|devolucion)\b/;
function adelantoDichos(s){
  const no=s&&s.reciboNo;
  if(!no||!no.length) return [];
  let l=adelantoCache.get(no);
  if(l) return l;
  const citados=new Set(); l=[];
  no.forEach(function(k){
    if(String(k).indexOf(ADELANTO_DICHO)!==0) return;
    try{ const v=JSON.parse(k.slice(k.indexOf("{"))); v.a=nominaApunte(v.e); v.p.forEach(function(h){ citados.add(h); }); l.push({h:obConfirmedHash(k),k:k,c:k[ADELANTO_DICHO.length]==="7",v:v}); }catch(_){}
  });
  l=l.filter(function(d){ return !citados.has(d.h); });
  adelantoCache.set(no,l);
  return l;
}
/* La misma fila: por su id, por la referencia del banco o por el apunte con su cuenta. Aquí el importe no cuenta: que el banco lo
   corrija, o que quite la fila, no quita que aquella nómina ya esté en el saldo. */
function adelantoMisma(a,b){ return a[0]===b[0]||!!a[3]&&a[3]===b[3]&&nominaApunte(a)[0]===nominaApunte(b)[0]||a[1]===b[1]&&dividendoMisma(a,b)===true; }
// → lo último dicho de esa fila (`r`: «si», «no», «nada» o, si dos móviles dijeron cosas distintas, «conflicto»), o null.
function adelantoDe(s,q){
  const cab=adelantoDichos(s).filter(function(d){ return adelantoMisma(d.v.e,q); }), v=cab[0]&&cab[0].v;
  return v?{cab:cab,v:v,r:cab.some(function(d){ return d.v.r!==v.r||d.v.r!=="nada"&&(d.v.f!==v.f||d.v.m!==v.m); })?"conflicto":v.r}:null;
}
/* ¿La borró ÉL a mano? Un Bizum enlazado por error seguía restando después de borrarlo, y ya no quedaba dónde soltarlo (26/12/2026).
   Si es el banco quien la quita o la relee no hay rastro de borrado a mano (`bankDeletionLink`) y lo dicho sigue; deshacer el borrado
   levanta su lápida. `q`: la fila que contestó o enlazó. Vale si consta borrado ESE apunte y él borró uno de ese importe en su cuenta:
   si antes le cambió el día, el suyo quedó retirado al editarlo. Si queda otra del mismo día e importe, o con el mismo nombre a pocos
   días y casi igual de importe, lo que borró era la repetida. */
function adelantoBorrada(s,q){
  const del=expenseDeletedSet(s), a=nominaApunte(q), ord=q[1].slice(q[1].lastIndexOf("]")+1);
  return !!del&&(s.gemelos||[]).some(function(g){
    const b=bankDeletionScope(g,true), k=bankDeletionLegacyKey(g), p=k.split("|");
    return g.aviso===""&&del[g.banco]&&(!b||b.indexOf(a[0])>=0)&&Number(p[1])===a[2]
      &&[p[2],a[3]].some(function(n){ return del[g.banco.slice(0,-k.length)+[a[1],p[1],n].join("|")+ord]; });
  })&&!adelantoFilas(s,a[1]).some(function(x){
    const f=nominaFila(x), o=nominaApunte(f);
    return flowFilaLibre(x,del)&&o[0]===a[0]&&(o[1]===a[1]&&o[2]===a[2]
      ||o[3]===a[3]&&Math.abs(nominaDia(f)-nominaDia(q))<=TRASPASO_VENTANA_DIAS&&flowImporteCasiExacto({kind:"income"},-a[2],-o[2]));
  });
}
// El «sí» que vale para esa entrada ese mes. «No es este», dicho luego en Plan, lo quita.
function adelantoSi(s,f,y,m){
  const d=adelantoDichos(s).find(function(d){
    const v=d.v;
    return v.r==="si"&&v.f===String(f.id)&&v.m===y*12+m&&v.a[0]===flowBancoEntra(f)&&f.kind==="income"&&adelantoDe(s,v.e).r==="si"&&!reciboVetado(s,flowVetoId(f),v.e[1],v.e[0])&&(!adelantoBorrada(s,v.e)||!!adelantoFila(s,v));
  });
  return d?d.v:null;
}
// Las filas del mes de ese apunte. Su clave guarda el día cortado en UTC: la nómina del 1 a las 00:15 dice «31/12» y está en enero, así
// que el último día se mira también en el mes que empieza; si no, el «sí» no la encontraba y el día previsto la sumaba otra vez (28/12/2026).
function adelantoFilas(s,dia){
  const ym=dia.slice(0,7), otro=new Date(Date.parse(dia+"T12:00:00Z")+864e5).toISOString().slice(0,7), l=flowFilasDelMes(s,ym);
  return otro===ym?l:l.concat(flowFilasDelMes(s,otro));
}
function adelantoFila(s,v){
  const del=expenseDeletedSet(s);
  return adelantoFilas(s,String(v.a[1])).find(function(x){ return Number(x.amount)<0&&flowFilaLibre(x,del)&&adelantoMisma(v.e,nominaFila(x)); })||null;
}
/* Enlazarla a mano en Plan ya es decir que sí (26/12/2026) → su fecha, o null. Solo una fila de su banco y de este mes, y de
   tres cuartos de lo previsto para arriba (28/12/2026): un anticipo enlazado no quita la nómina que falta. Que el banco la relea con
   otro id, o que la borre, no quita que ya esté en el saldo; que la borre él, sí (`adelantoBorrada`). Si dos móviles la dieron a dos entradas, no se elige por él: la cifra de siempre. */
function adelantoAMano(s,f,y,m){
  const l=flowLlegadaFila(f,y,m), ent=flowBancoEntra(f), ym=flowYm(y,m);
  if(!l||f.kind!=="income"||l.bank!==ent||String(l.date).slice(0,7)!==ym||!(l.amount>=flowImporteEn(s,f,y,m)*0.75)) return null;
  if(cuentasFijas(s,ent)>1) return null;
  if(s.flows.some(function(o){ return o&&o.id!==f.id&&((flowLlegadaFila(o,y,m)||{}).expenseId===l.expenseId||(adelantoSi(s,o,y,m)||{e:[]}).e[0]===l.expenseId); })) return null;
  const x=flowFilasDelMes(s,ym).find(function(o){ return o.id===l.expenseId; });
  return (x?flowFilaEncaja(f,x)&&flowFilaLibre(x,expenseDeletedSet(s)):l.ob&&!adelantoBorrada(s,[0,l.identity]))?l.date:null;
}
/* Día en que llegó, si el saldo se leyó con ella dentro y antes de su día previsto. Leído ya en su día, el banco manda y no hay
   nada que descontar; y si luego el extracto trae la de verdad, su ancla (`paidDay`) ya lo hace: nunca dos veces.
   Solo por lo que dijo él (28/12/2026): lo dudoso se pregunta, y mientras no conteste no se toca ninguna cifra. */
function flowAdelantado(s,f,y,m){
  const v=adelantoSi(s,f,y,m), f0=v?v.a[1]:adelantoAMano(s,f,y,m);
  if(!f0||flowConfirmedDay(f,y,m)!=null||!flowOccursIn(f,m,y)) return null;
  // La clave guarda el día cortado en UTC: la de la madrugada del día 1 dice el 31. Con la fila delante, el suyo (`adelantoFilas`).
  const x=v&&adelantoFila(s,v), dia=x?diaMadrid(x.date):f0, l=new Date(lecturaDeSusRecibos(s,flowBancoEntra(f),true)), leido=dayKey(l);
  // Con la fecha entera: la del día 5 que llegó el 28 también está en el saldo del día 2.
  return leido.slice(0,7)===flowYm(y,m)&&dia<=leido&&l.getDate()<flowDay(f,y,m)?recDay(dia):null;
}
// Un ingreso del banco, asentado, que no es de otra cosa ni lo que se manda él mismo: un traspaso, salvo que haya dicho que es otra nómina.
function adelantoVale(s,x){
  if(x.category!=="ingreso"||!esFilaDeBanco(x)||!nominaAsentada(x)||!nominaLibre(x)) return false;
  const reg=nominaRegistro(s), id=String(x.id), titular=nominaPalabras(s.settings&&s.settings.profile&&s.settings.profile.fullName);
  return !reg.fuera.has(id)&&!traspasosPropiosDe(s).has(id)
    &&(reg.suyas.has(id)||nominaPalabras([x.merchant,x.obName].join(" ")).filter(function(k,i,w){ return titular.indexOf(k)>=0&&w.indexOf(k)===i; }).length<2);
}
// Las entradas de las que ya dijo que esa fila no es.
function adelantoNegadas(v){ return [v.f].concat(v.n||[]); }
/* La última lectura del saldo de la cuenta que lleva las entradas de ese banco, o null. Con dos de recibos no se sabe en cuál entró. */
function adelantoLectura(s,ent){
  const r=cuentasFijas(s,ent)===1?lecturaDeSusRecibos(s,ent,true):0, l=new Date(r);
  return r>0?{a:cuentaDelNetoDeBanco(s.accounts,ent),r:r,y:l.getFullYear(),m:l.getMonth()+1,d:l.getDate(),dia:dayKey(l)}:null;
}
// De quién es cada movimiento según el cierre del mes de esa lectura, también si ya se hizo: sin las marcas del día 1 que dejó.
function adelantoReparto(s,l){
  const sig=flowMesDespues(l.y,l.m), ym=sig[0]*12+sig[1];
  const flows=s.flows.map(function(f){ return f&&f.paidYm===ym&&f.paidDay===1?Object.assign({},f,{paidYm:null}):f; });
  return entradasAdelantadasAlCerrar(Object.assign({},s,{flows:flows}),l.a,l.y,l.m,l.r,true);
}
/* SE PREGUNTA POR LO QUE PODRÍA SER, Y SIGUE PREGUNTANDO HASTA QUE CONTESTE (28/12/2026). El calendario va a sumar (o ya sumó) una
   entrada cuyo día es posterior a la última lectura del banco, y antes de esa lectura llegó algo que podría ser ella. No depende del día
   que es hoy sino de esa lectura: antes el día 1 cerraba el mes, la pregunta se iba sola y quedaba la cifra equivocada, callada. Se va al
   contestar, o al leer el banco ya en su día: entonces la cifra es buena sin preguntar.
   Hasta 15 días antes (del 18 al 31 van 13), con hasta un 25 % de diferencia en la última semana («Sueldo», 2.000, cobrado 2.160 de Roble) o
   si ya dijo de quién es o no es otra de esas filas: contestar una no puede dejar la siguiente callada. Hasta la mitad si el mes pasado
   la pagó el mismo. Si no, diciendo «nómina» o con su nombre, un 10 % (la de diciembre lleva la regularización); sin nada de eso, casi
   al céntimo. Y a más de una semana, que no sea quien ya pagaba por esas fechas el mes pasado (un inquilino).
   Si el cierre ya se la da a una entrada pero cabe también en otra, se pregunta por la que él eligió: con «sí» no cambia nada, con «no»
   se le quita y se pregunta por la otra. Si no cabe en ninguna más, no hay duda y no se pregunta. Con más de
   una semana de adelanto en su mes (`lejos`) se pregunta siempre: el calendario la suma y nada más la quita. */
function adelantoPreguntas(s,nowMs){
  const now=new Date(nowMs!=null?nowMs:Date.now()), hoy=now.getDate(), out=[], bancos=new Set();
  if(!Array.isArray(s&&s.expenses)) return out;
  const del=expenseDeletedSet(s), entran=(s.flows||[]).filter(function(f){ return f&&f.kind==="income"&&Number(f.amount)>0; });
  const vale=function(f){ return !f.once&&!f.hogar&&Number(f.amount)>=200; };
  let ps=null;
  entran.forEach(function(f0){
    const ent=flowBancoEntra(f0), l=vale(f0)&&!bancos.has(ent)&&adelantoLectura(s,ent);
    bancos.add(ent);
    if(!l) return;
    const suyas=entran.filter(function(f){ return flowBancoEntra(f)===ent; }), este=[l.y,l.m], sig=flowMesDespues(l.y,l.m), antes=flowMesAntes(l.y,l.m);
    const filas=flowFilasDe(s,[antes,este]).filter(function(x){ return expenseBankOf(x)===ent&&diaMadrid(x.date)<=l.dia; });
    const dicho=adelantoDichos(s).length>0&&filas.some(function(x){ const g=adelantoDe(s,nominaFila(x)); return !!g&&(g.r==="si"||g.r==="no"); });
    let reparto=null;
    filas.forEach(function(x){
      if(flowDiaRel(x,l.y,l.m)<=l.d-ADELANTO_DIAS||!flowFilaLibre(x,del)||!adelantoVale(s,x)) return;
      const g=adelantoDe(s,nominaFila(x)), txt=textoFila(x), amt=-Number(x.amount);
      if(ADELANTO_NO_RE.test(txt)||entran.some(function(f){ return Object.keys(f.llegadas||{}).some(function(k){ return (f.llegadas[k]||{}).expenseId===x.id; }); })) return;
      const w=nominaPalabras([x.merchant,x.obName].join(" ")), caben=[];
      suyas.forEach(function(f){
        [antes,este,sig].forEach(function(o){
          const p=flowOccursIn(f,o[1],o[0])?flowDay(f,o[0],o[1]):null, d=p==null?99:flowDiaRel(x,o[0],o[1])-p, want=flowImporteEn(s,f,o[0],o[1]), dif=Math.abs(amt-want);
          if(d< -ADELANTO_DIAS||d>FLOW_ADELANTO||!flowFilaEncaja(f,x)) return;
          const casi=flowImporteCasiExacto(f,want,amt), suyo=flowSuNombre(f,x);
          const paga=pagaba(f,o,x);
          if(dif>want*(paga?0.5:0.25)||!(d>= -FLOW_ADELANTO||dicho||paga&&!otroMes(x))&&(suyo||NOMINA_RE.test(txt)?dif>want*0.1:!casi||otroMes(x))) return;
          if(flowFilaVetada(s,f,x)) return;
          const ya=yaTiene(f,o,x), falta=!ya&&vale(f)&&(o===sig||o===este&&p>l.d);
          caben.push({ya:ya,falta:falta,lejos:falta&&o===este&&d< -FLOW_ADELANTO&&!(g&&g.r==="no"),f:f,o:o,d:d,p:p,casi:casi,suyo:suyo,paga:paga,dif:dif,pal:recAmtClose(want,amt)&&nominaPalabras(f.name).some(function(k){ return w.indexOf(k)>=0; })});
        });
      });
      if(!caben.some(function(c){ return c.falta; })) return;
      reparto=reparto||adelantoReparto(s,l);
      const v=reparto.find(function(p){ return p.x===x; }), suya=v&&caben.find(function(c){ return c.f.id===v.f.id&&c.o===(v.sig?sig:este); });
      // De esta y no de aquella: con su importe justo, o porque el banco nombra a su pagador, y la otra no. Si ya contestó, o a la otra la pagó ese mismo el mes pasado y a esta no, no basta.
      const gana=function(c,k){ return !dicho&&(c.paga||!k.paga)&&(c.casi&&!k.casi||c.pal&&!k.pal&&!k.casi); };
      const otras=caben.filter(function(c){ return c!==suya&&!c.ya&&(c.lejos||!(suya&&gana(suya,c))); });
      // La de este mes se suma en su día y no se quita hasta el cierre: esa se pregunta aunque solo pueda ser de una.
      if(suya&&!otras.length&&(v.sig||!suya.falta)) return;
      const q=suya&&v.dos&&suya.falta?suya:otras.filter(function(c){ return c.falta&&(c.lejos||!caben.some(function(k){ return k!==c&&gana(k,c); })); }).sort(orden)[0];
      if(!q) return;
      ps=ps||teDebenPersonasMes(s,now.getFullYear(),now.getMonth()+1,hoy);
      if(flowGemelaDe(s,q.f,q.o[0],q.o[1],hoy,ps)||flowNombraPersona(s,x,null,ps)) return;
      out.push({tipo:"adelanto",e:x,f:q.f,dia:q.p,m:q.o[0]*12+q.o[1],ns:[],ss:[],g:g,conflicto:!!g&&g.r==="conflicto",ord:[q.suyo?0:1,q.dif,-q.d]});
    });
    // La que ya tiene la suya: anclada, enlazada, contestada o con otra fila que casa con ella y con ninguna más.
    function yaTiene(f,o,x){
      const c=flowConfirmedDay(f,o[0],o[1]);
      return c!=null&&!(o===sig&&c===1)||!!flowLlegadaGuardada(f,o[0],o[1])||!!adelantoSi(s,f,o[0],o[1])||filas.some(function(z){
        const casa=function(h){ return flowFilaCasa(s,h,z,o[0],o[1])&&flowEsSuMes(h,z,o[0],o[1]); };
        return z!==x&&flowFilaEncaja(f,z)&&casa(f)&&flowFilaLibre(z,del)&&!suyas.some(function(h){ return h!==f&&casa(h); });
      });
    }
  });
  function pagaba(f,o,x){
    const q=flowMesAntes(o[0],o[1]), quien=flowQuien(x);
    return flowFilasDe(s,[flowMesAntes(q[0],q[1]),q]).some(function(z){ return z.id!==x.id&&flowQuien(z)===quien&&flowFilaCasa(s,f,z,q[0],q[1])&&flowEsSuMes(f,z,q[0],q[1]); });
  }
  function orden(a,b){ return (a.suyo?0:1)-(b.suyo?0:1)||a.dif-b.dif||b.d-a.d; }
  function otroMes(x){
    const p=diaMadrid(x.date).slice(0,7).split("-").map(Number), quien=flowQuien(x), d=recDay(x.date);
    return flowFilasDe(s,[flowMesAntes(p[0],p[1])]).some(function(o){ return flowQuien(o)===quien&&Math.abs(recDay(o.date)-d)<=3; });
  }
  return out.sort(function(a,b){ return a.ord[0]-b.ord[0]||a.ord[1]-b.ord[1]||a.ord[2]-b.ord[2]||(String(a.e.id)<String(b.e.id)?-1:1); });
}
/* Lo que pregunta Gastos, de una en una. Primero «¿es la misma?»: con su «sí» esa llegada es un traspaso suyo y ya no hay
   adelanto del que hablar; al revés se le preguntaría por el día de algo que quizá no es ni nómina. */
function gastosPreguntas(s,nowMs){ const l=nominaPreguntas(s,nowMs); return l.length?l:adelantoPreguntas(s,nowMs); }
/* LO QUE MUEVE UNA RESPUESTA EN LO YA GUARDADO (28/12/2026). `s`, antes de contestar; `n`, después. Lo demás se descuenta al pintar.
   · Si el extracto ya había dado esa fila por el cobro de otra entrada, esa otra vuelve a estar por llegar: sin soltarla no se sumaban
     ni la una ni la otra (1.200 de menos). Si su día es posterior a la lectura, el `value` la llevaba descontada.
   · Si el mes ya se cerró, el cierre hizo su reparto con lo que sabía y lo dejó en el `value` y en las marcas del día 1: se rehace con lo
     dicho y se aplica solo la diferencia.
   Va al estado y no al pintar para que un móvil sin actualizar enseñe lo mismo, y Deshacer hace el camino contrario. */
function adelantoMueve(s,n,e){
  const ent=expenseBankOf(e), l=adelantoLectura(s,ent);
  if(!l) return null;
  const p=diaMadrid(e.date).split("-").map(Number), y=p[0], m=p[1], dia=p[2];
  const suya=function(f){ return f&&f.kind==="income"&&flowBancoEntra(f)===ent; }, por=function(f){ return y===l.y&&m===l.m&&flowDay(f,y,m)>l.d?flowImporteContable(s,f,y,m):0; };
  const suelta=function(f){ const o=Object.assign({},f); delete o.paidYm; delete o.paidDay; delete o.paidBank; delete o.paidAmount; return o; };
  const ancla=function(f,k,d){ return Object.assign({},f,{paidYm:k,paidDay:d,paidBank:f.to||"sabadell",paidAmount:Number(f.amount)}); };
  let eur=0;
  // El día 1 la marca puede ser la del cierre, por una fila del mes anterior: esa no se toca.
  const antes=flowMesAntes(y,m), cerro=dia>1?[]:entradasAdelantadasAlCerrar(Object.assign({},s,{flows:s.flows.map(function(f){ return f&&f.paidYm===y*12+m&&f.paidDay===1?Object.assign({},f,{paidYm:null}):f; })}),l.a,antes[0],antes[1],+new Date(y,m-1,1)-1);
  let flows=s.flows.map(function(f){
    if(!suya(f)||!flowOccursIn(f,m,y)||cerro.some(function(p){ return p.sig&&p.f.id===f.id; })) return f;
    const no=flowNoDicho(s,f,e,ent), c=flowConfirmedDay(f,y,m);
    if(no===flowNoDicho(n,f,e,ent)) return f;
    // Dicho de quién es una de dos, la otra ya no está en duda: se ancla con ella. Al deshacerlo, vuelve a estarlo.
    const tx=flowEarlyBankTx(n,f,y,m,l.d);
    if(c!=null){ if(no?tx||flowEarlyBankMatches(n,f,y,m,l.d).length<2:c!==dia||!flowFilaCasa(s,f,e,y,m)) return f; eur+=por(f); f=suelta(f); }
    if(!tx||c==null&&flowEarlyBankTx(s,f,y,m,l.d)) return f;
    eur-=por(f); return ancla(f,y*12+m,recDay(tx.date));
  });
  if(s.trAnchor&&flowYm(l.y,l.m)<s.trAnchor){
    const sig=flowMesDespues(l.y,l.m), ym=sig[0]*12+sig[1];
    const cuenta=function(q){
      const van=adelantoReparto(q,l).filter(function(p){ return p.dos; });
      return {eur:van.reduce(function(t,p){ return t+flowImporteContable(q,p.f,p.sig?sig[0]:l.y,p.sig?sig[1]:l.m); },0)+q.flows.reduce(function(t,f){ return t+(suya(f)&&flowAdelantado(q,f,l.y,l.m)!=null?flowImporteContable(q,f,l.y,l.m):0); },0),
        sig:new Set(van.filter(function(p){ return p.sig; }).map(function(p){ return p.f.id; }))};
    };
    const a=cuenta(s), b=cuenta(Object.assign({},n,{flows:flows}));
    eur+=a.eur-b.eur;
    flows=flows.map(function(f){
      if(!f||a.sig.has(f.id)===b.sig.has(f.id)) return f;
      return b.sig.has(f.id)?(f.paidYm||0)>ym?f:ancla(f,ym,1):f.paidYm===ym&&f.paidDay===1?suelta(f):f;
    });
  }
  return {
    accounts:Math.abs(eur)>0.005?s.accounts.map(function(q){ return q===l.a?conValor(q,+((Number(q.value)||0)+eur).toFixed(2)):q; }):s.accounts,
    flows:flows.some(function(f,i){ return f!==s.flows[i]; })?flows:s.flows
  };
}
/* Importe de las PROXIMAS entradas. El importe historico de la ficha se conserva: cambiarlo
   hacia atras movia los saldos del mes cobrado. La decision viaja por el mismo registro que el si,
   y su baja es permanente: no se vuelve a adoptar al abrir o al fusionar los dos moviles. */
const NOMINA_PROX="nominaProx|", NOMINA_PROX_NO="nominaProxNo|", proxCache=new WeakMap();
function nominaProxReg(s){
  const no=s&&s.reciboNo;if(!no||!no.length) return {l:[],baja:new Set()};
  const cache=proxCache.get(no);if(cache) return cache;
  const l=[],baja=new Set();no.forEach(function(k){
    k=String(k);
    if(k.indexOf(NOMINA_PROX_NO)===0) baja.add(k.slice(NOMINA_PROX_NO.length));
    else if(k.indexOf(NOMINA_PROX)===0) try{ const v=JSON.parse(k.slice(NOMINA_PROX.length));if(v.h&&v.f&&Number.isFinite(v.desde)&&Number.isFinite(v.nuevo)&&v.nuevo>0&&Number.isFinite(v.base)&&typeof v.dia==="string") l.push(v); }catch(_){}
  });
  const reg={l:l,baja:baja};proxCache.set(no,reg);return reg;
}
function nominaProxRaiz(f){const a=f&&f.nominaMaterial;return a&&Number(a.valor)===Number(f.amount)?Number(a.base):Number(f&&f.amount)||0;}
function nominaProxActiva(s,f,ym){
  if(!f||f.kind!=="income"||f.once) return null;
  const reg=nominaProxReg(s), l=reg.l.filter(function(v){return v.f===String(f.id)&&v.desde<=ym&&v.base===nominaProxRaiz(f)&&!reg.baja.has(v.h);});
  l.sort(function(a,b){return b.desde-a.desde||b.orden-a.orden;});
  const v=l[0];return v&&!(l[1]&&l[1].desde===v.desde&&l[1].orden===v.orden&&l[1].nuevo!==v.nuevo)?v:null;
}
function flowImporteEn(s,f,y,m){
  const ym=y*12+m,v=nominaProxActiva(s,f,ym),material=f&&f.nominaMaterial;
  if(v) return v.nuevo;
  // Un cliente antiguo puede haber recortado el registro generico: conservar el importe ya materializado.
  if(material&&material.valor===Number(f.amount)&&ym>=material.desde&&!nominaProxReg(s).l.some(function(x){return x.f===String(f.id);})) return material.valor;
  return nominaProxRaiz(f);
}
// Hasta el primer mes de vigencia, la proyeccion es nueva pero la base contable sigue como la del cliente antiguo.
// Al materializar el mes se cambia amount y se conserva la cifra visible con keepShownAcrossFlows. Un movil
// anterior conoce ese amount y su ancla: no interpreta un value nuevo con el importe antiguo (prueba mixta 30/12).
function flowImporteContable(s,f,y,m){return f&&f.nominaMaterial&&Number(f.nominaMaterial.valor)===Number(f.amount)?flowImporteEn(s,f,y,m):Number(f&&f.amount)||0;}
function nominaProxMaterializa(s,ahora){
  if(!s||!(s.flows||[]).length||!(s.reciboNo||[]).length) return s;
  const h=madridYmdParts(ahora==null?Date.now():ahora),ym=h.y*12+h.m;
  // Una materializacion tardia puede haber compensado la diferencia en value. Guardar esa
  // compensacion por ficha y lectura permite deshacerla exactamente, sin tocar otros ingresos.
  for(let i=0;i<s.flows.length;i++){
    const f=s.flows[i];if(!f) continue;
    const v=nominaProxActiva(s,f,ym), mat=f.nominaMaterial, ra=nominaProxRaiz(f);
    if(!v&&(!mat||+mat.valor!==+f.amount)) continue;
    const imp=flowImporteEn(s,f,h.y,h.m), ba=+f.amount;
    if(imp===ba) continue;
    const ent=flowBancoEntra(f), l=adelantoLectura(s,ent), a=cuentaDelNetoDeBanco(s.accounts,ent);
    const b=mat&&nominaProxReg(s).baja.has(mat.h), r=l?l.r:0;
    const nm={base:ra,valor:imp,desde:v?v.desde:ym,previo:ba,h:v?v.h:mat&&mat.h},n=Object.assign({},f,{amount:imp,nominaMaterial:nm});
    if(f.paidYm===ym&&+f.paidAmount===ba) n.paidAmount=imp;
    const ns=keepShownAcrossFlows(s,s.flows.map((q,j)=>j===i?n:q));
    const an=cuentaDelNetoDeBanco(ns.accounts,ent);
    if(a&&an){
      if(b){
        const m=(mat.desde-1)%12+1,y=(mat.desde-m)/12;
        let aj=0;
        if(l&&(l.y*12+l.m>mat.desde||l.y*12+l.m===mat.desde&&l.d>=flowDay(f,y,m))){
          // Una lectura posterior manda: recuperar la cifra anterior a la baja, no la prevision.
          const p=Object.assign({},s,{reciboNo:s.reciboNo.filter(k=>k!==NOMINA_PROX_NO+mat.h)}), ver=(q,z)=>saldoCuentaMostrada(q,insumosSaldoGasto(z));
          aj=ver(a,p)-ver(an,ns);
        }else if(r===(+mat.lectura||0)) aj=-(+mat.ajuste||0);
        if(Math.abs(aj)>0.005) ns.accounts=ns.accounts.map(q=>q===an?conValor(q,+((+q.value||0)+aj).toFixed(2)):q);
      }else{
        nm.lectura=r;
        nm.ajuste=+((+an.value||0)-(+a.value||0)).toFixed(2);
      }
    }
    s=ns;
  }
  return s;
}
// La parte del importe cambiado que se llevo al value al cerrar un mes sin lectura nueva.
// La llamada recibe las mismas entradas adelantadas que se van a quitar del neto.
function nominaProxCierre(s,ent,y,m,van,r){
  const l=new Date(r);
  (s.flows||[]).forEach(function(f){
    const a=f&&f.nominaMaterial;if(!a||+a.valor!==+f.amount||flowBancoEntra(f)!==ent||nominaProxReg(s).baja.has(a.h)) return;
    const dif=(yy,mm)=>flowImporteContable(s,f,yy,mm)-nominaProxRaiz(f);
    let d=flowOccursIn(f,m,y)?dif(y,m):0;
    if(r&&l.getFullYear()===y&&l.getMonth()+1===m&&flowAdelantado(s,f,y,m)!=null) d-=dif(y,m);
    van.forEach(function(x){if(x.f===f){const sig=x.sig?flowMesDespues(y,m):[y,m];d-=dif(sig[0],sig[1]);}});
    if(d||(+a.lectura||0)!==r){f.nominaMaterial=Object.assign({},a,{lectura:r,ajuste:+(((+a.lectura||0)===r?+a.ajuste||0:0)+d).toFixed(2)});}
  });
}
function flowImporteProximo(s,f,ahora){
  const h=madridYmdParts(ahora==null?Date.now():ahora),v=nominaProxActiva(s,f,h.y*12+h.m+1);
  return v?v.nuevo:flowImporteEn(s,f,h.y,h.m);
}
function nominaProxVisible(s,f,ahora){
  const h=madridYmdParts(ahora==null?Date.now():ahora),ym=h.y*12+h.m;
  const v=nominaProxActiva(s,f,ym+1);if(!v||!v.cambio||v.desde<ym) return null;
  const m=(v.desde-1)%12+1,y=(v.desde-m)/12;
  return flowLlegoIn(s,f,y,m,v.desde===ym?h.d:0)?null:v;
}
function nominaProxDeshacer(s,h,ahora){
  const reg=nominaProxReg(s),v=reg.l.find(function(x){return x.h===h;});
  if(!v||reg.baja.has(h)) return s;
  const f=(s.flows||[]).find(function(x){return String(x.id)===v.f;});
  const activa=f&&nominaProxVisible(s,f,ahora);
  if(!activa||activa.h!==h) return s; // Un Deshacer antiguo no altera la nomina posterior ni un mes cerrado.
  return nominaProxMaterializa(Object.assign({},s,reciboNoPon(s,[NOMINA_PROX_NO+h],true,ahora)),ahora);
}
function nominaProxAdopta(s,ahora){
  if(!s||!(s.flows||[]).length||!(s.reciboNo||[]).length) return s;
  const h=madridYmdParts(ahora==null?Date.now():ahora),ym=h.y*12+h.m,reg=nominaProxReg(s),claves=[];
  // El cliente anterior puede deshacer la respuesta sin conocer este registro: la baja ha de viajar tambien.
  reg.l.forEach(function(v){
    if(!v.e||reg.baja.has(v.h)) return;
    const f=(s.flows||[]).find(function(f){return f&&String(f.id)===v.f;});
    const g=adelantoDe(s,v.e);
    if(f&&g&&(g.r!=="si"||g.v.f!==v.f||g.v.m!==v.desde-1)) claves.push(NOMINA_PROX_NO+v.h);
  });
  (s.flows||[]).forEach(function(f){
    if(!f||f.kind!=="income"||f.once||f.hogar||new Set(flowMonths(f)).size!==12) return;
    const orden=function(d){return Number(s.reciboNoAt&&s.reciboNoAt[d.k]||0);};
    const l=adelantoDichos(s).filter(function(d){return d.v.f===String(f.id)&&d.v.r==="si"&&adelantoDe(s,d.v.e).r==="si";});
    l.sort(function(a,b){return b.v.m-a.v.m||orden(b)-orden(a);});
    const d=l[0],v=d&&d.v;if(!v||l[1]&&l[1].v.m===v.m&&orden(l[1])===orden(d)&&!adelantoMisma(l[1].v.e,v.e)||reg.l.some(function(x){return x.h===d.h;})||f.nominaMaterial&&f.nominaMaterial.h===d.h||reg.baja.has(d.h)) return;
    const m=(v.m-1)%12+1,y=(v.m-m)/12,des=v.m+1,nm=(des-1)%12+1,ny=(des-nm)/12;
    if(des<ym||!adelantoSi(s,f,y,m)||v.a[0]!==flowBancoEntra(f)||reciboVetado(s,flowVetoId(f),v.e[1],v.e[0])||flowLlegoIn(s,f,ny,nm,des===ym?h.d:0)) return;
    const fila=adelantoFila(s,v);if(!fila||!nominaAsentada(fila)) return;
    const nuevo=Math.abs(Number(v.importeAceptado==null?v.a[2]:v.importeAceptado)),base=Number(f.amount),antes=flowImporteEn(s,f,y,m);
    if(!(nuevo>0&&antes>0&&base>0)) return;
    // La respuesta nueva guarda la ficha anterior. Si ya fue editada, manda esa edicion.
    const cambio=(v.importeBase==null||Number(v.importeBase)===base)&&!recAmtClose(antes,nuevo);
    const dato={h:d.h,e:v.e,f:String(f.id),desde:des,base:nominaProxRaiz(f),antes:antes,nuevo:cambio?nuevo:antes,cambio:cambio,dia:diaMadrid(fila.date),orden:orden(d)};
    claves.push(NOMINA_PROX+JSON.stringify(dato));
  });
  return claves.length?Object.assign({},s,reciboNoPon(s,claves,true,ahora)):s;
}
// → parche del estado: la respuesta y lo que mueve.
function adelantoDice(s,e,r,f,ym,ahora){
  const q=nominaFila(e), g=adelantoDe(s,q), m=(ym-1)%12+1, y=(ym-m)/12, o=s.flows.find(function(o){ return String(o.id)===String(f); });
  // La que corrige otra lleva la marca de aquella: con la nueva, el móvil sin actualizar se quedaba con la primera.
  const cerca=g?g.cab.every(function(d){ return d.c; }):o&&flowDay(o,y,m)-flowDiaRel(e,y,m)<=FLOW_ADELANTO;
  // Un segundo «no» de la misma fila es de otra entrada: el primero sigue valiendo (`n`).
  const n=r==="no"&&g&&g.r==="no"?adelantoNegadas(g.v).filter(function(k){ return k!==String(f); }):[];
  const foto=r==="si"&&o?{importeBase:Number(o.amount),importeAntes:flowImporteEn(s,o,y,m),importeAceptado:Math.abs(Number(e.amount))}:null;
  const dicho=reciboNoPon(s,[ADELANTO_DICHO+(cerca?"7|":"|")+JSON.stringify(Object.assign({e:q,r:r,f:String(f),m:ym,p:g?g.cab.map(function(d){ return d.h; }).sort():[]},n.length?{n:n}:null,foto))],true,ahora||Date.now());
  let nuevo=Object.assign({},s,dicho,adelantoMueve(s,Object.assign({},s,dicho),e));
  if(r!=="si"&&g) g.cab.forEach(function(d){nuevo=nominaProxDeshacer(nuevo,d.h,ahora);});
  nuevo=nominaProxMaterializa(nominaProxAdopta(nuevo,ahora),ahora);
  return {reciboNo:nuevo.reciboNo,reciboNoAt:nuevo.reciboNoAt,accounts:nuevo.accounts,flows:nuevo.flows};
}
function adelantoDeshace(s,e,ahora){ const g=adelantoDe(s,nominaFila(e)); return g?adelantoDice(s,e,"nada",g.v.f,g.v.m,ahora):null; }
// Para la ficha: lo que contestó de esta fila y el día de esa previsión. `viva`: aún se puede cambiar: es de este mes o de los que vienen, o el banco no se ha vuelto a leer desde su día.
function adelantoDicha(s,x,nowMs){
  const g=x&&Number(x.amount)<0?adelantoDe(s,nominaFila(x)):null, f=g&&(g.r==="si"||g.r==="no")&&(s.flows||[]).find(function(o){ return o&&String(o.id)===g.v.f; });
  if(!f) return null;
  const m=(g.v.m-1)%12+1, y=(g.v.m-m)/12, d=new Date(nowMs!=null?nowMs:Date.now()), l=adelantoLectura(s,flowBancoEntra(f));
  // Si dijo que no y luego la enlazó a mano, manda el enlace: la ficha no puede seguir diciendo que no.
  return (g.r==="si"?!adelantoSi(s,f,y,m):(flowLlegadaFila(f,y,m)||{}).expenseId===x.id)?null:{r:g.r,dia:flowDay(f,y,m),viva:d.getFullYear()*12+d.getMonth()+1<=g.v.m||!!l&&(g.v.m-l.y*12-l.m||flowDay(f,y,m)-l.d)>0};
}
// → lo que él ya contestó de esta fila (llegada o salida) y sigue valiendo, o null.
function nominaDicha(s,x){
  const es=function(o){ return !!o&&String(o.id)===String(x.id)&&ownTransferCents(o)===ownTransferCents(x); };
  return x&&Array.from(nominaRegistro(s).de.values()).find(function(g){ return g.r==="si"&&(es(g.e)||es(g.s))||g.r==="no"&&es(g.e); })||null;
}
// «No es un traspaso», o ponerle otra categoría. En una fila apartada por su respuesta es cambiarla: sin apuntarlo parecería un conflicto.
function traspasoNoEsMio(s,x,ahora){
  const g=nominaDicha(s,x), q=g&&g.r==="si"&&(String(g.e.id)===String(x.id)?nominaDice(s,g.e,{r:"no"},ahora):nominaDice(s,g.e,{r:"si",n:g.n,x:g.x.concat([x])},ahora));
  return traspasoPropioNoPon(q?Object.assign({},s,q):s,x,ahora);
}
/* Editar una fila de la que ya se habló no cambia lo dicho: se repite con la fila nueva, para que el otro móvil la encuentre. Si lo que
   edita es el importe o el banco, ya no es la que vio: se apunta como sin contestar, y así lo saben todos. */
function nominaEdita(s,antes,ahora,cuando){
  const nueva=nominaFila(ahora), vieja=nominaFila(antes);
  if(JSON.stringify(nueva)===JSON.stringify(vieja)) return null;
  let out=null;
  nominaRegistro(s).de.forEach(function(g){
    const v=g.cab[0].v, es=function(q){ return !!q&&nominaEs(q,antes); }, pon=function(q){ return es(q)?nueva:q; };
    const otra=[v.e,v.n,v.s].some(function(q){ return es(q)&&!nominaIgual(q,ahora); });
    if(g.cab.length>1||v.r==="nada"||![v.e,v.n,v.s].concat(v.x).some(es)) return;
    out=nominaDice(Object.assign({},s,out),g.e,otra?{e:pon(v.e),r:"nada"}:{e:pon(v.e),r:v.r,n:pon(v.n),s:pon(v.s),x:v.x.map(pon)},cuando);
    if(es(v.e)&&v.r==="no"&&!otra) out=traspasoPropioNoPon(Object.assign({},s,out),ahora,cuando);
  });
  return out;
}
// Lo que se dijo de una fila la nombra por su día, su importe y su nombre: al editarla se apunta la nueva, y el otro móvil la sigue encontrando.
function dichoAlEditar(s,antes,ahora){
  const d=dividendoFecha(s,antes,ahora);
  return Object.assign({},d,nominaEdita(d?Object.assign({},s,d):s,antes,ahora));
}
// Por id y céntimo: Gastos pinta con el estado diferido y la fila puede ser otra copia del mismo apunte.
// `seguro`: solo la llegada con prueba de que es tuya, la única que el Plan quita de «Entran».
function traspasoPropioDerivado(e,s,seguro){
  if(!e||!s) return false;
  const pares=traspasosPropiosDe(s);
  return pares.size>0&&(seguro?pares.seguros:pares).get(String(e.id))===ownTransferCents(e);
}
/* EL PAGO DE LA TARJETA DE CRÉDITO NO ES OTRO GASTO (decisión del dueño, 21/12/2026). Las compras contaron el día que
   se hicieron; sumar además el cargo que las liquida las cuenta dos veces. Se DERIVA al leer, como los traspasos
   propios (`traspasosPropiosDe`): ni fila, ni nube, ni saldo, que el dinero sí sale de la cuenta.
   · "seguro": lo dice el texto (S1) y nada más que eso, y el importe es, al céntimo, lo comprado con tarjeta menos lo
     devuelto en UN periodo de un mes cerrado antes del cargo (S3), y en uno solo. No suma.
   · "duda": lo dice el texto y hay compras con tarjeta, pero no cuadra: aplazado, primer mes a medias, una tarjeta de
     débito a la vista y otra de crédito que el banco no pasa, o dos periodos que dan lo mismo. Cuenta como siempre.
   CUADRAR UNA VEZ NO BASTA (29/12/2026): una compra de débito de 40 € y la liquidación de 40 € de otra tarjeta daban 0 €
   gastados. Hacen falta tres compras; dos si están en otra cuenta que el cargo; una, si esa cuenta apunta además el abono.
   EL CARGO Y SU ABONO SALEN JUNTOS O NO SALE NINGUNO (29/12/2026): con el abono escrito de otra forma salía solo el cargo
   y el abono borraba compras de verdad. Una entrada del mismo importe que no se sabe qué es deja el cargo en duda.
   · null: lo demás. Sin compras a la vista, el cargo es el único rastro del gasto y cuenta.
   Solo cargos desde el estreno, para no mover meses cerrados. Con marca de recibo, deuda o meta, manda la marca.
   S2 (qué cuenta es de una tarjeta) falta: su tipo aún no llega al móvil. Irá en `esCompraTarjeta` y en lo aplazado. */
/* S1: las palabras del pago, todas en esta lista. Literales comprobados: Santander, «LIQUIDACION CONTRATO TARJETA»,
   «LIQUIDACION DE LA TARJETA DE CREDITO» y «RECOBRO DE LIQUIDACIÓN CONTRATO TARJETA», el reintento del mismo cobro
   (extractos de 2010 y 2012 citados en foros públicos); CaixaBank, «T. VISA CLASSIC» (#937). De los demás bancos no hay
   ninguno: recibo, adeudo, cargo, pago y extracto son una suposición hasta ver un extracto suyo.
   El cobro va pegado a la tarjeta, con solo `entre` por medio: «pago con tarjeta» o «pago en … tarj.» son compras. */
const PAGO_TARJETA_S1={
  cobro:"recibos?|adeudos?|cargos?|pagos?|liquidacion(?:es)?|extractos?",
  entre:"de|del|la|las|su|sus|contrato|mensual|credito",
  tarjeta:"tarjetas?|tarj|visa|mastercard",
  literal:"t visa classic",
  no:"compras?|comision(?:es)?|mantenimiento|cuota anual|emision|renovacion|intereses",
  // Lo que puede acompañar al pago. Cualquier otra palabra es de un comercio: «CARGO TARJETA GIMNASIO» es una compra.
  resto:"t|classic|recobro|sepa|banco|n|num|numero|ref|referencia|[x\\d]+",
  abono:"abonos?|devolucion|anulacion|recibid[oa]|gracias|por|en|cuenta|payment|received|thank|you|pagament|rebut"
};
const PAGO_TARJETA_RE=new RegExp("\\b(?:"+PAGO_TARJETA_S1.cobro+")(?: (?:"+PAGO_TARJETA_S1.entre+"))* (?:"+PAGO_TARJETA_S1.tarjeta+")\\b|^(?:"+PAGO_TARJETA_S1.literal+")\\b");
const PAGO_TARJETA_NO_RE=new RegExp("\\b(?:"+PAGO_TARJETA_S1.no+")\\b");
const PAGO_TARJETA_SOLO=[PAGO_TARJETA_S1.cobro,PAGO_TARJETA_S1.entre,PAGO_TARJETA_S1.tarjeta,PAGO_TARJETA_S1.resto].join("|");
const PAGO_TARJETA_SOLO_RE=new RegExp("^(?:"+PAGO_TARJETA_SOLO+")$"), PAGO_TARJETA_ABONO_RE=new RegExp("^(?:"+PAGO_TARJETA_SOLO+"|"+PAGO_TARJETA_S1.abono+")$");
const PAGO_TARJETA_RECIBIDO_RE=/\b(?:recibid[oa]|gracias|received|rebut)\b/;
// La misma señal que el servidor pone en `card` (enablebanking.ts): la fila de Gastos no la guarda, su texto sí.
const COMPRA_TARJETA_RE=/tarj|\b(?:card|pos|purchase)\b/;
const PAGO_TARJETA_DESDE="2026-12-01";
// Se cierra una vez al mes: el último cierre antes del cargo queda, como mucho, a 31 días.
const PAGO_TARJETA_CIERRE_DIAS=31;
// El abono llega entre tres días antes y siete después. Más lejos, hasta un mes, ya solo da para dudar.
const PAGO_TARJETA_ABONO_ANTES=3, PAGO_TARJETA_ABONO_DIAS=7, PAGO_TARJETA_ABONO_DESDE="2026-11-24";
const PAGO_TARJETA_SI="tarjetaSi", PAGO_TARJETA_NO="tarjetaNo";
const pagosTarjetaCache=new WeakMap();
// Solo lo que dice el banco: ni el nombre ni la nota que haya puesto la persona.
function pagoTarjetaCampos(e){ return [e.obName!=null&&String(e.obName).trim()?e.obName:e.merchant,e.noteEdited?"":e.note,e.concept].filter(Boolean); }
function pagoTarjetaTexto(e){
  const x=pagoTarjetaCampos(e).join(" ");
  return /tarj|visa|mastercard|card|pos|purchase/i.test(x)?recNorm(x):"";
}
function esTextoPagoTarjeta(n){ return !!n&&PAGO_TARJETA_RE.test(n)&&!PAGO_TARJETA_NO_RE.test(n); }
/* ¿Dice eso y nada más? El nombre del propio banco no es un comercio, y lo que va tras « · » en la nota es el código del
   apunte, no un nombre. */
function pagoTarjetaSolo(e,re){
  const banco=recNorm(String(expenseBankOf(e)||"").replace(/_/g," ")).split(" ");
  return recNorm(pagoTarjetaCampos(e).map(function(x){ return x===e.note?String(x).split(" · ")[0]:x; }).join(" ")).split(" ").every(function(w){ return re.test(w)||banco.indexOf(w)>=0; });
}
// Lo que parece un pago pero nombra un comercio es una compra. Un abono sin «compra» no es una devolución: no se resta.
function esCompraTarjeta(e){
  const n=pagoTarjetaTexto(e), dice=/\bcompras?\b/.test(n);
  if(!n||!COMPRA_TARJETA_RE.test(n)||isAtmWithdrawal(n)||!dice&&(PAGO_TARJETA_NO_RE.test(n)||e.amount<0&&/\b(?:abonos?|recibid[oa]|gracias|received|rebut)\b/.test(n))) return false;
  return !(esTextoPagoTarjeta(n)&&pagoTarjetaSolo(e,e.amount<0?PAGO_TARJETA_ABONO_RE:PAGO_TARJETA_SOLO_RE));
}
// Primer día del periodo que cierra el día `fin`: el siguiente al cierre del mes anterior. Cerrando a fin de mes, también el día 1.
function pagoTarjetaInicios(fin){
  const f=new Date(fin*864e5), y=f.getUTCFullYear(), m=f.getUTCMonth(), d=f.getUTCDate();
  const out=[Date.UTC(y,m-1,Math.min(d,new Date(Date.UTC(y,m,0)).getUTCDate()))/864e5+1];
  if(d===new Date(Date.UTC(y,m+1,0)).getUTCDate()) out.push(Date.UTC(y,m,1)/864e5);
  return out;
}
/* LA OTRA MITAD DEL PAGO: la cuenta de la tarjeta lo apunta como abono, o el banco lo devuelve y lo reintenta. A cada cargo,
   las entradas de su importe en su banco: primero una a uno, por cercanía, y las que sobran con el más cercano. La
   devolución de una compra, un bizum y lo que ya es un traspaso no son el abono de nada. */
function pagoTarjetaAbonos(cargos,abonos){
  const pares=[];
  cargos.forEach(function(k){
    k.abonos=[];
    abonos.forEach(function(a){
      if(a.b!==k.b||a.c!==-k.c||a.d<k.d-PAGO_TARJETA_ABONO_DIAS||a.d>k.d+PAGO_TARJETA_CIERRE_DIAS) return;
      const n=recNorm(pagoTarjetaCampos(a.x).join(" ")), solo=pagoTarjetaSolo(a.x,PAGO_TARJETA_ABONO_RE);
      a.dice=a.si||solo&&esTextoPagoTarjeta(n); a.recibido=solo&&PAGO_TARJETA_RECIBIDO_RE.test(n); a.vuelve=DEVOLUCION_CONCEPTO_RE.test(n);
      if(a.dice||!CAT_NEUTRAS[a.x.category]&&!/\b(?:compras?|bizum)\b/.test(n)) pares.push({k:k,a:a,d:Math.abs(a.d-k.d)});
    });
  });
  pares.sort(function(p,q){ return p.d-q.d; });
  [true,false].forEach(function(uno){ pares.forEach(function(p){ if(!p.a.de&&!(uno&&p.k.abonos.length)){ p.a.de=p.k; p.k.abonos.push(p.a); } }); });
}
/* ¿Se sabe que es el suyo? Lo dice su texto, o llega a la cuenta donde están las compras que paga, diga lo que diga. En la
   cuenta que paga, «ABONO EN CUENTA» es dinero que entra. Con el «Sí» de la persona basta con que sea otra cuenta. */
function pagoTarjetaEsSuAbono(k,a,tarjeta){
  const misma=!!a.a&&a.a===k.a;
  if(String(a.x.date).slice(0,10)<PAGO_TARJETA_DESDE) return false;
  if(k.si&&(a.dice||a.recibido&&!misma)) return true;
  if(a.d<k.d-PAGO_TARJETA_ABONO_ANTES||a.d>k.d+PAGO_TARJETA_ABONO_DIAS) return false;
  return a.dice||!misma&&(a.recibido||k.si||!!tarjeta&&a.a===tarjeta&&!a.vuelve);
}
function pagosTarjetaCalc(s){
  const out=new Map(), deleted=expenseDeletedSet(s), cargos=[], abonos=[], compras=[];
  // Lo que respondió la persona manda sobre la cuenta. «Sí» vale aunque luego cambie la nota o falten las compras.
  const dicho=new Set((Array.isArray(s.reciboNo)?s.reciboNo:[]).filter(function(k){ return k.indexOf(PAGO_TARJETA_SI+"|")===0||k.indexOf(PAGO_TARJETA_NO+"|")===0; }));
  const dijo=function(x,que){ return dicho.size>0&&dicho.has(que+"|"+reciboNoIdentidad(x)); };
  s.expenses.forEach(function(x){
    // Un abono de antes del estreno se mira para dudar de su cargo, pero no se quita: es de un mes cerrado.
    if(!x||String(x.date||"").slice(0,10)<(x.amount<0?PAGO_TARJETA_ABONO_DESDE:PAGO_TARJETA_DESDE)||!esFilaDeBanco(x)||x.possibleDup||expenseIsTombstoned(x,deleted)) return;
    if(x.reciboId||x.debtId||x.goalId||x.metaPend) return;
    const c=ownTransferCents(x), d=diaCivilDe(x);
    if(!c||!isFinite(d)||dijo(x,PAGO_TARJETA_NO)) return;
    const si=dijo(x,PAGO_TARJETA_SI), k={id:String(x.id),c:c,d:d,b:expenseBankOf(x),a:String(x.obAcc||""),si:si,x:x};
    if(c<0) abonos.push(k);
    else if(si||esTextoPagoTarjeta(pagoTarjetaTexto(x))){ k.solo=pagoTarjetaSolo(x,PAGO_TARJETA_SOLO_RE); cargos.push(k); }
  });
  if(!cargos.length) return out;
  pagoTarjetaAbonos(cargos,abonos);
  const desde=Math.min.apply(null,cargos.map(function(k){ return k.d; }))-2*PAGO_TARJETA_CIERRE_DIAS;
  // Un posible repetido también es una compra del banco: cuenta en Gastos por el aviso con el que casa.
  s.expenses.forEach(function(x){
    if(!x||!esFilaDeBanco(x)||expenseIsTombstoned(x,deleted)||dijo(x,PAGO_TARJETA_SI)) return;
    const d=diaCivilDe(x), c=ownTransferCents(x);
    if(d>=desde&&c&&esCompraTarjeta(x)) compras.push({id:String(x.id),c:c,d:d,b:expenseBankOf(x),a:String(x.obAcc||"")});
  });
  cargos.forEach(function(k){
    const banco=compras.filter(function(p){ return p.b===k.b&&p.d<k.d&&p.d>=k.d-2*PAGO_TARJETA_CIERRE_DIAS; });
    if(!k.si&&!banco.length) return;
    // Cada cuenta por su lado (la de débito no entra en el recibo de la de crédito) y el banco entero.
    const cuentas=Array.from(new Set(banco.map(function(p){ return p.a; }))), vistas=new Map();
    [banco].concat(cuentas.map(function(a){ return banco.filter(function(p){ return p.a===a; }); })).forEach(function(g){
      for(let fin=k.d-1;fin>=k.d-PAGO_TARJETA_CIERRE_DIAS;fin--) pagoTarjetaInicios(fin).forEach(function(ini){
        const v=g.filter(function(p){ return p.d>=ini&&p.d<=fin; });
        if(v.length&&v.reduce(function(t,p){ return t+p.c; },0)===k.c) vistas.set(v.map(function(p){ return p.id; }).sort().join("|"),v);
      });
    });
    const v=vistas.size===1?vistas.values().next().value:[], n=v.filter(function(p){ return p.c>0; }).length;
    const deCuentas=Array.from(new Set(v.map(function(p){ return p.a; }).filter(Boolean)));
    // La cuenta de la tarjeta: la de todas sus compras, si no es la que paga.
    const tarjeta=n&&k.a&&deCuentas.length===1&&deCuentas[0]!==k.a&&v.every(function(p){ return p.a; })?deCuentas[0]:"";
    const suyos=k.abonos.filter(function(a){ return pagoTarjetaEsSuAbono(k,a,tarjeta); }), sinTexto=suyos.filter(function(a){ return !a.dice; });
    const prueba=n>=3&&deCuentas.length<2||n>=2&&tarjeta||tarjeta&&suyos.some(function(a){ return a.a===tarjeta; });
    const seguro=k.si||k.solo&&prueba&&suyos.length===k.abonos.length&&sinTexto.length<2;
    // Con un comercio en el texto solo se pregunta si cuadran varias compras: el gimnasio de cada mes cuadra con el anterior.
    if(!seguro&&!k.solo&&n<2) return;
    out.set(k.id,{c:k.c,v:seguro?"seguro":"duda"});
    if(seguro) suyos.forEach(function(a){ out.set(a.id,{c:a.c,v:"seguro"}); });
  });
  return out;
}
function pagosTarjetaDe(s){
  const lista=s&&s.expenses;
  if(!Array.isArray(lista)) return new Map();
  const deleted=expenseDeletedSet(s), c=pagosTarjetaCache.get(lista);
  if(c&&c.deleted===deleted&&c.no===s.reciboNo) return c.pagos;
  const pagos=pagosTarjetaCalc(s);
  pagosTarjetaCache.set(lista,{deleted:deleted,no:s.reciboNo,pagos:pagos});
  return pagos;
}
// → "seguro", "duda" o null. Por id y céntimo, como `traspasoPropioDerivado`.
function pagoDeTarjeta(e,s){
  if(!e||!s) return null;
  const p=pagosTarjetaDe(s).get(String(e.id));
  return p&&p.c===ownTransferCents(e)?p.v:null;
}
/* Lo que responde en la ficha, en `reciboNo`: viaja entre móviles y, clave a clave, gana lo último que se dijo. La
   contraria se levanta siempre, aunque aquí no conste: el otro móvil pudo decirla y aún no ha llegado. */
function pagoTarjetaPon(s,e,si,ahora){
  const id="|"+reciboNoIdentidad(e), t=ahora||Date.now();
  const sin=Object.assign({},s,reciboNoPon(s,[(si?PAGO_TARJETA_NO:PAGO_TARJETA_SI)+id],false,t));
  return reciboNoPon(sin,[(si?PAGO_TARJETA_SI:PAGO_TARJETA_NO)+id],true,t);
}
// Un traspaso no abre tu mes: si no, Mi ciclo se ancla a él y la nómina del mismo día cuenta como ingreso extra.
// El abono de un pago de la tarjeta, tampoco.
function noEsTraspasoDerivado(s){ return function(e){ return !traspasoPropioDerivado(e,s)&&pagoDeTarjeta(e,s)!=="seguro"; }; }
/* ============================================================
   CONVIVENCIA: LA APORTACIÓN FIJA DEL HOGAR (01/12/2026)
   La persona con la que vives te pasa cada mes una cantidad fija (600 €) para los gastos de casa.
   · Esa entrada es «Aportación hogar» (`APORTE_HOGAR_CAT`, neutra): mueve el saldo de la cuenta,
     pero no es ingreso, ni nómina, ni ahorro, ni abre «Mi ciclo».
   · Los recibos que pagabas a medias vuelven a ser enteros desde el corte y se marcan del hogar;
     los meses de antes quedan como fueron (`repartoCorteIn`, 07).
   · «Hogar este mes» = gastos del hogar − lo que ella aportó ese mes.
   Todo en `state.convivencia` (sin SQL). Nada corre solo sobre datos existentes: activar guarda
   la configuración; cortar repartos lo decide el usuario en el asistente, con copia para deshacer.
   Configurable (pendiente de él): el texto/ordenante de la transferencia (`matcher.texto`) y qué
   categorías de gasto suelto son del hogar (`cats`).
   ============================================================ */
const CONVIVENCIA_DEF={importe:600, tol:0.15, cats:["super","hogar","agua","luz","gas"], diaTarde:10};
const CONV_YM_RE=/^(\d{4})-(\d{2})$/, CONV_DIA_RE=/^(\d{4})-(\d{2})-(\d{2})$/;
function convYm(y,m){ return y+"-"+String(m).padStart(2,"0"); }
function convYmNum(k){ const r=CONV_YM_RE.exec(String(k||"").slice(0,7)); return r?Number(r[1])*12+Number(r[2]):null; }
// La configuración en vigor, con los valores por defecto puestos; null si no hay convivencia activa.
function convivenciaDe(s){
  const c=s&&s.convivencia;
  if(!c||typeof c!=="object"||!c.activa||!CONV_DIA_RE.test(String(c.desde||""))) return null;
  const imp=Number(c.importe);
  const m=c.matcher&&typeof c.matcher==="object"?c.matcher:{};
  const tol=Number(m.tol);
  return {
    persona:String(c.persona||"").trim(),
    importe:imp>0?imp:CONVIVENCIA_DEF.importe,
    desde:c.desde, hasta:CONV_DIA_RE.test(String(c.hasta||""))?c.hasta:null,
    texto:String(m.texto||"").trim(),
    tol:tol>=0&&tol<1?tol:CONVIVENCIA_DEF.tol,
    cats:Array.isArray(c.cats)?c.cats.filter(function(x){ return typeof x==="string"&&x; }):CONVIVENCIA_DEF.cats,
    historial:Array.isArray(c.historial)?c.historial.filter(function(h){ return h&&CONV_DIA_RE.test(String(h.desde||""))&&Number(h.importe)>0; }):[],
    // Textos aprendidos al decir «sí, es la aportación» en el aviso, y los movimientos a los que dijo que no.
    aprendidos:Array.isArray(m.aprendidos)?m.aprendidos.filter(function(x){ return typeof x==="string"&&x.trim(); }):[],
    no:Array.isArray(c.no)?c.no.filter(function(x){ return typeof x==="string"&&x; }):[]
  };
}
// ¿Ese mes hay convivencia? (entre el mes de `desde` y el de `hasta`, los dos incluidos)
function convivenciaEnMes(c,y,m){
  if(!c) return false;
  const ym=y*12+m;
  return ym>=convYmNum(c.desde)&&(c.hasta==null||ym<=convYmNum(c.hasta));
}
// Lo que se espera ese mes: el último cambio de `historial` que ya vale, o el importe de siempre.
function convivenciaImporteEn(c,y,m){
  if(!convivenciaEnMes(c,y,m)) return 0;
  const ym=y*12+m;
  let best=null;
  c.historial.forEach(function(h){ const k=convYmNum(h.desde); if(k<=ym&&(!best||k>=convYmNum(best.desde))) best=h; });
  return best?Number(best.importe):c.importe;
}
function convDiaKey(v){ return dayKey(parseDate(v)); }
/* ¿Este ingreso es la aportación del hogar? → el mes al que corresponde ("AAAA-MM"), o null.
   Casa por el texto configurado (concepto/ordenante, normalizado) o, sin texto, por el nombre de
   la persona; sin ninguno de los dos, solo una transferencia/Bizum. Siempre dentro de ±tol del
   importe esperado. Pagar tarde: hasta el día `diaTarde` y sin aportación en el mes anterior, va
   al anterior. Nunca la nómina. */
function aporteHogarMes(s, tx){
  const c=convivenciaDe(s);
  const p=aporteHogarPrueba(s, c, tx);
  if(!p) return null;
  const texto=p.texto===null?/\b(transferencia|transfer|bizum)\b/.test(p.nombre):p.texto;
  return texto&&p.mes?p.mes:null;
}
// Lo que se sabe de un ingreso frente a la convivencia: si casa el texto (null = no hay texto ni
// persona configurados), y el mes al que iría por importe (null = fuera de ±tol). null = ni se mira.
function aporteHogarPrueba(s, c, tx){
  if(!c||!tx||!(Number(tx.amount)<0)) return null;
  const dia=convDiaKey(tx.date);
  if(dia<c.desde||(c.hasta&&dia>c.hasta)) return null;
  const d=parseDate(tx.date), y=d.getFullYear(), m=d.getMonth()+1;
  const nombre=textoFila(tx);
  if(/\b(nomina|salario|sueldo|salary|payroll|haberes)\b/.test(nombre)) return null;
  const claves=[c.texto||c.persona].concat(c.aprendidos).map(recNorm).filter(Boolean);
  // Palabra completa: «Ana» no casa dentro de «Mariana» ni de «Banana» (fallo 01/12/2026).
  const casa=function(k){ return (" "+nombre+" ").indexOf(" "+k+" ")>=0; };
  const texto=claves.length?claves.some(casa):null;
  const imp=Math.abs(Number(tx.amount));
  const cerca=function(esp){ return esp>0&&Math.abs(imp-esp)<=esp*c.tol+0.005; };
  let mes=null;
  // Mes anterior: pagó tarde (primeros días) y ese mes aún no tiene su aportación.
  const py=m===1?y-1:y, pm=m===1?12:m-1;
  if(d.getDate()<=CONVIVENCIA_DEF.diaTarde&&convivenciaEnMes(c,py,pm)&&cerca(convivenciaImporteEn(c,py,pm))){
    const prev=convYm(py,pm);
    const yaTiene=(s.expenses||[]).some(function(e){ return e&&e!==tx&&CAT_HOGAR_IN[e.category]&&!e.possibleDup&&aporteHogarMesDe(e)===prev; });
    if(!yaTiene) mes=prev;
  }
  if(!mes&&cerca(convivenciaImporteEn(c,y,m))) mes=convYm(y,m);
  return {texto:texto, mes:mes, nombre:nombre, ym:convYm(y,m)};
}
/* «¿ES LA APORTACIÓN DEL HOGAR?» Un ingreso que no entró solo como aportación pero se le parece:
   casa el texto configurado con otro importe, o trae el importe esperado con otro texto. Devuelve
   el mes al que iría (si es por texto con otro importe, el de su fecha), o null. No pregunta por la
   nómina, ni por lo que ya dijo que no, ni por lo que ya es aportación.
   Fallo 01/12/2026: los 600 € entraron como TRASPASO (el servidor no conoce el hogar) y él los
   pasó a ingreso y les puso nombre. Por eso también pregunta por una entrada en «traspaso» que no
   es un traspaso propio (`traspasoPropioDerivado`), y cuando casan texto e importe («ambos»): si
   sigue sin ser aportación es que no entró por `aporteHogarMarca` o que él la editó, y nada
   automático pisa su edición. «Sí» solo cambia la categoría de esa misma fila. */
function aporteHogarDuda(s, tx){
  const c=convivenciaDe(s);
  if(!c||!tx||tx.possibleDup||!(Number(tx.amount)<0)) return null;
  if(tx.category!=="ingreso"&&!(tx.category==="traspaso"&&!traspasoPropioDerivado(tx,s))) return null;
  if(c.no.indexOf(keyOfExpense(tx))>=0) return null;
  const p=aporteHogarPrueba(s, c, tx);
  if(!p) return null;
  if(p.texto===true&&!p.mes) return {mes:p.ym, motivo:"importe"};
  if(p.mes&&p.texto!==true) return {mes:p.mes, motivo:"texto"};
  if(p.mes&&p.texto===true) return {mes:p.mes, motivo:"ambos"};
  return null;
}
// Los ingresos de ese mes (y, m = 1-12) que merecen la pregunta, del más reciente al más antiguo.
function aporteHogarDudas(s, y, m){
  if(!convivenciaDe(s)) return [];
  const del=expenseDeletedSet(s);
  return (s.expenses||[]).filter(function(e){
    if(!e||expenseIsTombstoned(e,del)) return false;
    const d=parseDate(e.date);
    return d.getFullYear()===y&&d.getMonth()+1===m&&!!aporteHogarDuda(s,e);
  }).sort(function(a,b){ return dateMs(b.date)-dateMs(a.date); });
}
/* «Sí, es la aportación»: la fila pasa a Aportación hogar con su mes y se aprende su texto (el
   comercio u ordenante), para que la siguiente entre sola. La categoría en la nube la sube quien
   llama (`cloud.setExpenseCat`), como cualquier cambio de categoría. */
function aporteHogarConfirmar(s, expId){
  const c=convivenciaDe(s);
  const ex=c&&(s.expenses||[]).find(function(e){ return e&&e.id===expId; });
  if(!ex) return s;
  const duda=aporteHogarDuda(s, ex);
  const d=parseDate(ex.date);
  const mes=duda?duda.mes:convYm(d.getFullYear(),d.getMonth()+1);
  const expenses=s.expenses.map(function(e){
    if(e!==ex) return e;
    const upd=Object.assign({}, e, {category:APORTE_HOGAR_CAT.id, hogarMes:mes});
    const stale=catStaleAfter(e, APORTE_HOGAR_CAT.id);
    if(stale&&stale.length) upd.catStale=stale; else delete upd.catStale;
    delete upd.catAckAt;
    return upd;
  });
  const conv=Object.assign({}, s.convivencia);
  // Se aprende el texto solo si es la duda por texto (el importe ya casaba) y no es genérico.
  const aprende=recNorm(ex.obName||ex.merchant);
  if(duda&&duda.motivo==="texto"&&aprende&&!INGRESO_GENERICO.test(aprende)){
    const mm=Object.assign({}, conv.matcher||{});
    const prev=Array.isArray(mm.aprendidos)?mm.aprendidos:[];
    if(prev.indexOf(aprende)<0) mm.aprendidos=prev.concat([aprende]).slice(-8);
    conv.matcher=mm;
  }
  return Object.assign({}, s, {expenses:expenses, convivencia:conv});
}
// «No, no es»: ese movimiento deja de preguntar (viaja con la configuración, no con la fila).
function aporteHogarDescartar(s, expId){
  const ex=s&&s.convivencia&&(s.expenses||[]).find(function(e){ return e&&e.id===expId; });
  if(!ex) return s;
  const k=keyOfExpense(ex), prev=Array.isArray(s.convivencia.no)?s.convivencia.no:[];
  if(prev.indexOf(k)>=0) return s;
  return Object.assign({}, s, {convivencia:Object.assign({}, s.convivencia, {no:prev.concat([k]).slice(-60)})});
}
// El mes de una aportación ya apuntada: el que le puso el emparejador (o él), o el de su fecha.
function aporteHogarMesDe(e){
  if(e&&CONV_YM_RE.test(String(e.hogarMes||""))) return e.hogarMes;
  const d=parseDate(e&&e.date);
  return convYm(d.getFullYear(),d.getMonth()+1);
}
// La categoría y el mes con que entra un ingreso del banco: la aportación, o lo que ya traía.
function aporteHogarMarca(s, tx, cat){
  if(cat!=="ingreso") return null;
  const mes=aporteHogarMes(s, tx);
  return mes?{category:APORTE_HOGAR_CAT.id, hogarMes:mes}:null;
}
// ¿Este gasto suelto es del hogar? Marca a mano (`hogar`) o, sin marca, categoría de la lista; desde el corte.
function gastoEsHogar(s, c, e){
  if(!c||!e||!(Number(e.amount)>0)||e.possibleDup||CAT_NEUTRAS[e.category]||e.debtId) return false;
  if(e.hogar===false) return false;
  if(e.hogar!==true&&c.cats.indexOf(e.category)<0) return false;
  const dia=convDiaKey(e.date);
  return dia>=c.desde&&(!c.hasta||dia<=c.hasta);
}
/* «HOGAR ESTE MES» (y, m = mes 1-12). G = recibos del hogar que tocan ese mes (enteros; si su cargo
   real ya está apuntado, el real) + gastos sueltos del hogar. A = aportaciones con ese `hogarMes`
   (no por fecha de entrada). Coste para ti = G − A (negativo = te sobra). Si aún no ha llegado nada,
   A = 0 y `falta` dice cuánto se espera: no se inventa. */
function hogarDelMes(s, y, m){
  const c=convivenciaDe(s);
  if(!c||!convivenciaEnMes(c,y,m)) return null;
  const ym=convYm(y,m), del=expenseDeletedSet(s);
  const delMes=function(e){ const d=parseDate(e.date); return d.getFullYear()===y&&d.getMonth()+1===m; };
  const vivos=(s.expenses||[]).filter(function(e){ return e&&!expenseIsTombstoned(e,del); });
  const fijos=[];
  let recibos=0;
  (s.fixed||[]).forEach(function(f){
    if(!f||!f.hogar||!occursIn(f,m,y)||fixedSinCobroIn(f,y,m)) return;
    const reales=vivos.filter(function(e){ return e.reciboId===f.id&&Number(e.amount)>0&&!e.possibleDup&&delMes(e); });
    const real=reales.reduce(function(a,e){ return a+Number(e.amount); },0);
    const v=reales.length?real:fixedBancoIn(f,m,y);
    if(!(v>0)) return;
    recibos+=v; fijos.push({id:f.id, name:f.name, amount:+v.toFixed(2), real:!!reales.length});
  });
  (s.oneoffs||[]).forEach(function(o){
    if(!o||!o.hogar||!oneoffOccurs(o,y,m)) return;
    const v=Number(o.bankAmount)>0?Number(o.bankAmount):Number(o.amount)||0;
    if(v>0){ recibos+=v; fijos.push({id:o.id, name:o.name, amount:+v.toFixed(2), real:false}); }
  });
  let sueltos=0, aporte=0, nAportes=0;
  vivos.forEach(function(e){
    if(CAT_HOGAR_IN[e.category]){
      if(!e.possibleDup&&aporteHogarMesDe(e)===ym){ aporte+=Math.abs(Number(e.amount)||0); nAportes++; }
      return;
    }
    if(e.reciboId||!delMes(e)) return;
    if(gastoEsHogar(s,c,e)) sueltos+=Number(e.amount);
  });
  const G=Math.round((recibos+sueltos)*100)/100, A=Math.round(aporte*100)/100;
  const esperado=convivenciaImporteEn(c,y,m);
  return {
    mes:ym, persona:c.persona, recibos:+recibos.toFixed(2), sueltos:+sueltos.toFixed(2), gastos:G, fijos:fijos,
    aporte:A, aportes:nAportes, esperado:esperado, falta:Math.max(0,Math.round((esperado-A)*100)/100),
    coste:Math.round((G-A)*100)/100, cubre:G>0?Math.round(Math.min(A,G)/G*100):0
  };
}
// Activar o cambiar la convivencia. Solo guarda la configuración: no toca recibos ni movimientos.
function convivenciaActivar(s, cfg){
  const prev=s&&s.convivencia&&typeof s.convivencia==="object"?s.convivencia:{};
  const c=Object.assign({}, prev, cfg||{}, {activa:true});
  if(!CONV_DIA_RE.test(String(c.desde||""))) return s;
  if(!(Number(c.importe)>0)) c.importe=CONVIVENCIA_DEF.importe;
  c.matcher=Object.assign({texto:"", tol:CONVIVENCIA_DEF.tol}, prev.matcher||{}, (cfg&&cfg.matcher)||{});
  if(!Array.isArray(c.cats)) c.cats=CONVIVENCIA_DEF.cats.slice();
  if(!Array.isArray(c.historial)) c.historial=[];
  if(!Array.isArray(c.migracion)) c.migracion=[];
  if(c.hasta===undefined) c.hasta=null;
  const out=Object.assign({}, s, {convivencia:c});
  // Si ya la prevé Plan, la previsión sigue al importe nuevo.
  return convivenciaFlujo(out)?convivenciaPrever(out, convivenciaFlujo(out).to):out;
}
// Fin de convivencia: deja de emparejar desde `hasta`; nada se borra salvo la previsión de Plan
// (es lo que se espera que entre, y ya no va a entrar).
function convivenciaTerminar(s, hasta){
  if(!s||!s.convivencia||!CONV_DIA_RE.test(String(hasta||""))) return s;
  const out=Object.assign({}, s, {convivencia:Object.assign({}, s.convivencia, {hasta:hasta})});
  return convivenciaQuitarPrevision(out);
}
/* LA APORTACIÓN EN PLAN: una entrada mensual `{kind:"income", hogar:true}` para que el saldo previsto
   del banco cuente con ella. `hogar:true` la saca de lo que es tuyo: no es candidata a nómina ni abre
   Mi ciclo (`nominaFlowsOf`), no suma al margen de la nómina, y solo la acredita una fila de
   Aportación hogar (`flowFilaEncaja`). Una sola: ponerla otra vez la actualiza. */
const CONV_FLUJO_ID="hogar_aporte";
function convivenciaFlujo(s){ return ((s&&s.flows)||[]).find(function(f){ return f&&f.hogar&&f.id===CONV_FLUJO_ID; })||null; }
function convivenciaPrever(s, banco){
  const c=convivenciaDe(s);
  if(!c) return s;
  const now=new Date(), y=now.getFullYear(), m=now.getMonth()+1;
  const imp=convivenciaImporteEn(c,y,m)||c.importe;
  const prev=convivenciaFlujo(s);
  const f=Object.assign({}, prev||{}, {id:CONV_FLUJO_ID, kind:"income", hogar:true, amount:imp,
    name:prev&&prev.name||(c.persona?tf("cv_flujo_de",{n:c.persona}):t("cat_hogar_aporte")), to:banco||(prev&&prev.to)||"sabadell"});
  if(f.day==null&&!f.when) f.when="first";
  const flows=prev?(s.flows||[]).map(function(x){ return x===prev?f:x; }):(s.flows||[]).concat([f]);
  return Object.assign({}, s, {flows:flows});
}
function convivenciaQuitarPrevision(s){
  if(!convivenciaFlujo(s)) return s;
  return Object.assign({}, s, {flows:s.flows.filter(function(f){ return !(f&&f.hogar&&f.id===CONV_FLUJO_ID); })});
}
// El banco donde suele entrar: el de la última aportación apuntada, o null.
function convivenciaBancoHabitual(s){
  let best=null;
  (s.expenses||[]).forEach(function(e){ if(e&&CAT_HOGAR_IN[e.category]&&(!best||dateMs(e.date)>dateMs(best.date))) best=e; });
  return best?expenseBankOf(best):null;
}
/* COPIA EN LA NUBE ANTES DEL CORTE (`state_backups`, la misma de cada día): si el corte saliera mal,
   se restaura desde Ajustes › Copias. Sin nube, en el banco de pruebas o con un estado de otra
   cuenta no hay copia que hacer ("sin-nube"); deshacer sigue valiendo (`convivencia.migracion`).
   Si la nube falla, rechaza: quien llama pregunta antes de cortar sin copia. */
function convivenciaCopiaAntes(uid, s, nube){
  const c=nube||cloud;
  if(!uid||!s||s._historyOwner!==uid||mcSandbox()||!c.enabled()) return Promise.resolve("sin-nube");
  return Promise.resolve().then(function(){ return c.backupState(uid, s); }).then(function(){ return "ok"; });
}
// Lo que el asistente ofrece cortar: recibos y puntuales que pagas a medias, y grupos a medias abiertos.
function convivenciaCandidatos(s){
  const out=[];
  (s.fixed||[]).forEach(function(f){ if(f&&Number(f.bankAmount)>0&&!f.repartoHasta) out.push({kind:"fixed", id:f.id, name:f.name, amount:Number(f.amount), bankAmount:Number(f.bankAmount)}); });
  (s.oneoffs||[]).forEach(function(o){ if(o&&Number(o.bankAmount)>0) out.push({kind:"oneoff", id:o.id, name:o.name, amount:Number(o.amount), bankAmount:Number(o.bankAmount)}); });
  (s.shared||[]).forEach(function(g){ if(g&&!g.cerradoDesde) out.push({kind:"shared", id:g.id, name:g.name}); });
  return out;
}
function convDiaAntes(dia){ const r=CONV_DIA_RE.exec(dia); const d=new Date(Number(r[1]),Number(r[2])-1,Number(r[3])-1,12); return convDiaKey(d); }
/* CORTAR REPARTOS desde el día de la convivencia (`desde`), solo con lo que él marcó en el asistente
   (`sel` = [{kind,id}]). El recibo vuelve a ser entero y del hogar; lo de antes del corte sigue igual
   (`repartoCorteIn`). Las puntuales solo si son de ese mes o después. Los grupos no se borran: se
   cierran (`cerradoDesde`). Copia de lo de antes en `convivencia.migracion` para deshacer. */
function convivenciaCortarRepartos(s, sel){
  const c=convivenciaDe(s);
  if(!c||!Array.isArray(sel)||!sel.length) return s;
  const quiere=function(kind,id){ return sel.some(function(x){ return x&&x.kind===kind&&x.id===id; }); };
  const hasta=convDiaAntes(c.desde), corteYm=convYmNum(c.desde);
  const mig=[];
  const fixed=(s.fixed||[]).map(function(f){
    if(!f||!quiere("fixed",f.id)||!(Number(f.bankAmount)>0)||f.repartoHasta) return f;
    mig.push({kind:"fixed", id:f.id, antes:{amount:f.amount, bankAmount:f.bankAmount, reparto:f.reparto===undefined?null:f.reparto, hogar:f.hogar===undefined?null:f.hogar}});
    const n=Object.assign({}, f, {amount:Number(f.bankAmount), hogar:true, repartoHasta:hasta, repartoAmount:Number(f.amount), repartoBankAmount:Number(f.bankAmount)});
    delete n.bankAmount; delete n.reparto;
    return n;
  });
  const oneoffs=(s.oneoffs||[]).map(function(o){
    if(!o||!quiere("oneoff",o.id)||!(Number(o.bankAmount)>0)||Number(o.year)*12+Number(o.month)<corteYm) return o;
    mig.push({kind:"oneoff", id:o.id, antes:{amount:o.amount, bankAmount:o.bankAmount, hogar:o.hogar===undefined?null:o.hogar}});
    const n=Object.assign({}, o, {amount:Number(o.bankAmount), hogar:true});
    delete n.bankAmount;
    return n;
  });
  const shared=(s.shared||[]).map(function(g){
    if(!g||!quiere("shared",g.id)||g.cerradoDesde) return g;
    mig.push({kind:"shared", id:g.id, antes:{cerradoDesde:null}});
    return Object.assign({}, g, {cerradoDesde:c.desde});
  });
  if(!mig.length) return s;
  const conv=Object.assign({}, s.convivencia, {migracion:(s.convivencia.migracion||[]).concat([{at:new Date().toISOString(), items:mig}])});
  const out=Object.assign({}, s, {fixed:fixed, convivencia:conv});
  if(s.oneoffs) out.oneoffs=oneoffs;
  if(s.shared) out.shared=shared;
  return out;
}
// Deshacer el último corte: cada cosa vuelve a lo que guardó la copia y se quitan las marcas.
function convivenciaDeshacerCorte(s){
  const migs=s&&s.convivencia&&s.convivencia.migracion;
  if(!Array.isArray(migs)||!migs.length) return s;
  const ult=migs[migs.length-1], por={};
  (ult.items||[]).forEach(function(x){ por[x.kind+"|"+x.id]=x.antes; });
  const pon=function(obj,antes){
    const n=Object.assign({}, obj);
    Object.keys(antes).forEach(function(k){ if(antes[k]==null) delete n[k]; else n[k]=antes[k]; });
    return n;
  };
  const fixed=(s.fixed||[]).map(function(f){
    const a=f&&por["fixed|"+f.id]; if(!a) return f;
    const n=pon(f,a); delete n.repartoHasta; delete n.repartoAmount; delete n.repartoBankAmount; return n;
  });
  const oneoffs=(s.oneoffs||[]).map(function(o){ const a=o&&por["oneoff|"+o.id]; return a?pon(o,a):o; });
  const shared=(s.shared||[]).map(function(g){ const a=g&&por["shared|"+g.id]; return a?pon(g,a):g; });
  const out=Object.assign({}, s, {fixed:fixed, convivencia:Object.assign({}, s.convivencia, {migracion:migs.slice(0,-1)})});
  if(s.oneoffs) out.oneoffs=oneoffs;
  if(s.shared) out.shared=shared;
  return out;
}
function salidasTraspasoPropio(s){
  const n=new Date(), exps=(s&&s.expenses)||[], deleted=expenseDeletedSet(s), Y=n.getFullYear(), M=n.getMonth()+1;
  const traspasos=(s.flows||[]).filter(function(f){ return f&&f.kind==="transfer"&&f.to&&Number(f.amount)>0&&f.to!==flowBancoSale(f); });
  const vivo=function(x){ return x&&!x.possibleDup&&!x.obPending&&isFinite(diaCivilDe(x))&&!expenseIsTombstoned(x,deleted); };
  const cand=exps.filter(function(e){
    if(!e||!esFilaDeBanco(e)||!(Number(e.amount)>0)||e.category!=="otros"||!vivo(e)) return false;
    if(e.reciboId||e.debtId||e.goalId||e.metaPend||e.ownTransferRejected||e.catStale||e.catAckAt!=null) return false;
    if((e.cur||e.currency)&&String(e.cur||e.currency).toUpperCase()!=="EUR") return false;
    const b=expenseBankOf(e), r=flowDiaRel(e,Y,M);
    return !!b&&b!=="efectivo"&&r!=null&&r>=1-FLOW_ADELANTO&&TRASPASO_PALABRA.test(" "+textoFila(e)+" ");
  });
  if(!cand.length) return [];
  const porCent=new Map();
  exps.forEach(function(x){ if(!vivo(x)) return; const c=Math.round(Number(x.amount)*100); if(!c) return; const l=porCent.get(c); if(l) l.push(x); else porCent.set(c,[x]); });
  const reglas=(typeof USER_CAT_RULES!=="undefined"&&USER_CAT_RULES)||{};
  // ¿Casa con un traspaso previsto que sale de ese banco (y, si se dice, que llega a `a`)? `exacto`: al
  // céntimo. Sin la otra pata, un 2 % de margen casaba un pago de verdad del mismo orden (revisión del 15/11).
  const previsto=function(e,a,exacto){
    const p=diaMadrid(e.date).split("-"), y=+p[0], m=+p[1], b=expenseBankOf(e), c=Math.round(Number(e.amount)*100);
    return traspasos.some(function(f){
      if(flowBancoSale(f)!==b||a&&f.to!==a) return false;
      const want=Number(f.amount);
      if(Math.round(want*100)!==c&&(exacto||!recAmtClose(want,Number(e.amount)))) return false;
      return [flowMesAntes(y,m),[y,m],flowMesDespues(y,m)].some(function(o){
        if(!flowOccursIn(f,o[1],o[0])) return false;
        const pl=flowDay(f,o[0],o[1]), r=flowDiaRel(e,o[0],o[1]);
        return pl!=null&&r!=null&&Math.abs(r-pl)<=FLOW_ADELANTO;
      });
    });
  };
  return cand.filter(function(e){
    const rule=reglas[catRuleKey(e)], ov=s.catOverrides&&s.catOverrides[catKey(e.merchant)], k=traspasoPropioClave(e);
    if(rule&&rule.cat==="otros"||ov==="otros"||reciboVetado(s,TRASPASO_NO,k)) return false;
    if(Date.now()-(traspasoIntentos.get(k)||-Infinity)<TRASPASO_REINTENTO_MS) return false;
    const c=Math.round(Number(e.amount)*100), d=diaCivilDe(e), b=expenseBankOf(e);
    const tuyo=aNombreDelTitular(s,e);
    // 1. Va a tu nombre entero y es, al céntimo, un traspaso previsto.
    if(tuyo&&previsto(e,null,true)) return true;
    // 2. Su otra pata, sin dudas en ninguno de los dos sentidos, y a tu nombre o con el traspaso entre esos dos bancos.
    const llegadas=(porCent.get(-c)||[]).filter(function(x){ return x.category==="traspaso"&&expenseBankOf(x)&&expenseBankOf(x)!==b&&Math.abs(diaCivilDe(x)-d)<=2; });
    if(llegadas.length!==1) return false;
    const l=llegadas[0], salidas=(porCent.get(c)||[]).filter(function(o){ return expenseBankOf(o)&&expenseBankOf(o)!==expenseBankOf(l)&&Math.abs(diaCivilDe(o)-diaCivilDe(l))<=2; });
    return salidas.length===1&&salidas[0]===e&&(tuyo||previsto(e,expenseBankOf(l)));
  });
}
/* ¿Son ENTRADA y SALIDA el mismo cashback que entra y sale? La regla, en un solo sitio: la usan el
   sync diario (`findCashbackTwin`) y el histórico (`histParesCashback`). Cada lado es
   {date, amount (magnitud), ent, merchant}. */
function esGemeloCashback(entrada, salida){
  if(!entrada || !salida || !entrada.ent || entrada.ent!==salida.ent||dividendoOtraCuenta(entrada,salida)) return false;   // misma cuenta
  if(!sinComercioReal(entrada.merchant)) return false;                                 // con nombre = cobro real
  if(Math.abs(Math.abs(entrada.amount||0)-Math.abs(salida.amount||0))>0.005) return false;   // mismo importe
  const d=dateMs(salida.date)-dateMs(entrada.date);
  return d>=0 && d<=10*86400000;                                     // la entrada va ANTES que la salida
}
function findCashbackTwin(expenses, gasto){
  if(!gasto || !(gasto.amount>0)) return -1;
  return (expenses||[]).findIndex(function(e){
    if(!e || e.id===gasto.id) return false;                          // nunca a sí mismo
    if(!(e.amount<0) || e.category==="inversion") return false;      // solo ingresos aún sin marcar
    return esGemeloCashback(e, gasto);
  });
}

/* CATEGORÍA "INVERSIÓN" (2026-08-03): round-up/cashback/aporte automático de un bróker que llega
   como movimiento REAL de Open Banking — dinero que sale del efectivo pero no es gasto ni ingreso,
   va a un fondo. Mismo cálculo de "comprar participaciones" que ya usaba `reconcileTR` (01-i18n.js)
   para su simulación a ciegas, ahora con el importe REAL del banco en vez de estimado. Se llama
   desde `runBankSync` (11-app-main.js, auto al reconocer el aporte mensual exacto) y desde `setCat`
   (04-tab-gastos.js, cuando el usuario marca a mano el aporte del plan: `esAporteDelPlan`). Función
   PURA — no muta `state`. `reverseInvestBuy` deshace exactamente lo que compró esta (con los MISMOS
   `shares`/`cInv` que devolvió, no recalculados, para no descuadrar si el cambio USD se movió entre medias).*/
function applyInvestBuy(state, ent, amountEur){
  if(!(amountEur>0)) return null;
  const acc=(state.accounts||[]).find(function(a){ return a.ent===ent && a.rewardInv; });
  if(!acc) return null;
  const inv=(state.investments||[]).find(function(i){ return i.id===acc.rewardInv; });
  if(!inv) return null;
  const cInv = fromEurAmt(amountEur,inv.cur||"EUR",state);
  if(cInv==null) return null;   // a la moneda de la inversión
  const boughtShares = (inv.shares>0 && inv.value>0) ? +(cInv/(inv.value/inv.shares)).toFixed(6) : 0;
  const newInv=Object.assign({},inv,{
    shares: +(((inv.shares||0)+boughtShares)).toFixed(6),
    value:  +(((inv.value||0)+cInv)).toFixed(2),
    cost:   +(((inv.cost||0)+cInv)).toFixed(2),
  });
  const investments=(state.investments||[]).map(function(i){ return i.id===inv.id?newInv:i; });
  const trRewardsTotal=+(((state.trRewardsTotal||0)+amountEur)).toFixed(2);   // acumulado histórico (€)
  return {
    state: Object.assign({},state,{investments:investments, trRewardsTotal:trRewardsTotal}),
    invId: inv.id, shares: boughtShares, cInv: cInv, amountEur: amountEur,
  };
}
function reverseInvestBuy(state, invId, shares, cInv, amountEur){
  const inv=(state.investments||[]).find(function(i){ return i.id===invId; });
  if(!inv) return state;
  const newInv=Object.assign({},inv,{
    shares: Math.max(0,+(((inv.shares||0)-(shares||0))).toFixed(6)),
    value:  Math.max(0,+(((inv.value||0)-(cInv||0))).toFixed(2)),
    cost:   Math.max(0,+(((inv.cost||0)-(cInv||0))).toFixed(2)),
  });
  const investments=(state.investments||[]).map(function(i){ return i.id===invId?newInv:i; });
  const trRewardsTotal=Math.max(0,+(((state.trRewardsTotal||0)-(amountEur||0))).toFixed(2));
  return Object.assign({},state,{investments:investments, trRewardsTotal:trRewardsTotal});
}

/* MARCAR A MANO NO COMPRA EL FONDO DEL PLAN (23/12/2026). Elegir Inversión en cualquier cargo de la cuenta sumaba su
   importe al fondo del plan de ahorro: 50 € de otra acción aparecían como 50 € y media participación del fondo. De un
   cargo no se sabe qué valor compró, así que solo suma el del plan: su banco y su importe, uno al mes.
   Lo que se suma queda apuntado en la propia posición (`compras[id de la fila]`). Viaja con ella entre móviles, y por
   eso el libro y las cifras siempre dicen lo mismo: la fila guarda `invest*`, pero solo en el móvil que la marcó. */
function fondoDelPlan(state, e){
  const acc=(state.accounts||[]).find(function(a){ return a.ent===e.ent && a.rewardInv; });
  if(!acc || !(e.amount>0) || !(acc.monthlyInvest>0) || Math.abs(e.amount-acc.monthlyInvest)>=0.01) return null;
  const inv=(state.investments||[]).find(function(i){ return i.id===acc.rewardInv; });
  return inv?{ acc:acc, inv:inv, ym:madridYmdParts(dateMs(e.date)).ym }:null;
}
// Última vez que la posición se escribió con cifras de fuera: el bróker, un fichero o, con `mano`, él mismo. → ms
function posicionLeidaMs(state, inv, mano){
  const ms=function(v){ const n=typeof v==="number"?v:Date.parse(v||""); return isFinite(n)&&n>0?n:0; };
  const src=String(inv.src||""), api=src.indexOf("api:")===0?(state.brokerApi||{})[src.slice(4)]:null;
  return Math.max(ms(inv.brokerAt), ms(inv.fileAt), ms(api&&api.at), mano?ms(inv.manualUpdatedAt):0,
    inv.ent==="trade_republic"?ms(state.lastTrSync):inv.ent==="myinvestor"?ms(state.lastMiSync):0);
}
/* La nube puede quedarse con la fila del otro móvil, con otro id: la compra se reconoce por banco, cuenta y referencia, o
   por la que el cargo tenía cuando estaba pendiente. Por mes e importe, no: si la suya se borró, otra compra igual de ese
   mes se llevaba el dinero de la primera (23/12/2026). Lo que falte por saber deja `refs` vacío, y no casa con nada. */
function huellaDeCompra(e){
  const cuenta=esFilaDeBanco(e)?expenseKnownIdentity(e):"";
  return { eur:Math.abs(e.amount), ym:madridYmdParts(dateMs(e.date)).ym, dia:diaCivilDe(e),
    refs:cuenta?[e.extId,e.obPendingRef].filter(Boolean).map(function(ref){ return obReferenceKey(cuenta,ref,e.amount); }):[] };
}
// El banco puede mover el día al asentarlo, pero no meses. → claves del libro de `inv`
function comprasDelCargo(inv, e){
  const libro=inv.compras||{};
  if(libro[e.id]) return [e.id];
  const h=huellaDeCompra(e);
  if(!h.refs.length) return [];
  return Object.keys(libro).filter(function(k){ const x=libro[k]; return Math.abs(x.eur-h.eur)<0.01 && Math.abs(x.dia-h.dia)<=10 && x.refs.some(function(ref){ return h.refs.indexOf(ref)>=0; }); });
}
/* ¿Compra esta fila al marcarla? Solo el plan, y solo si no está ya sumado: por el cierre de mes que lo estimó, por otra
   fila igual de ese mes, o porque el bróker leyó la posición después del cargo (la regla de `aplicarRecompensasTR`). */
function esAporteDelPlan(state, e){
  const f=fondoDelPlan(state,e);
  if(!f) return false;
  const c=Math.round(e.amount*100), libro=f.inv.compras||{}, del=expenseDeletedSet(state), est=f.acc.trCierreEstimado;
  if(comprasDelCargo(f.inv,e).length || (est && est.ym>=f.ym)) return false;
  if(Object.keys(libro).some(function(k){ const x=libro[k]; return !x.v && x.ym===f.ym && Math.round(x.eur*100)===c; })) return false;
  if((state.expenses||[]).some(function(x){
    return x && x.id!==e.id && x.category==="inversion" && x.ent===e.ent && Math.round(x.amount*100)===c &&
      madridYmdParts(dateMs(x.date)).ym===f.ym && !expenseIsTombstoned(x,del);
  })) return false;
  return posicionLeidaMs(state,f.inv)<dateMs(e.date);
}
/* Cómo estaba la posición al sumar. Si al quitarla no cuadra, alguien la reescribió entre medias (el bróker, un fichero,
   una edición, una venta) y restar la estropearía. De Trade Republic hay sello de cada lectura; de los demás no siempre,
   y ahí cuentan también las participaciones y el coste. */
function selloDePosicion(state, inv){
  return [posicionLeidaMs(state,inv,true), inv.src||"", inv.fileGone?1:0, state.soldCash||0]
    .concat(inv.ent==="trade_republic"?[]:[inv.shares||0, inv.cost||0]).join("|");
}
/* Apunta (o borra, sin `que`) lo de una fila en el libro de su posición. Pasados 24 se olvidan los más viejos, pero solo de
   meses que el bróker ya leyó: sin esa lectura, olvidar una compra deja sin devolverla y dejaría sumarla otra vez. */
function ponCompra(state, invId, id, que){
  return Object.assign({},state,{investments:(state.investments||[]).map(function(i){
    if(i.id!==invId) return i;
    const libro=Object.assign({},i.compras); delete libro[id];
    if(que) libro[id]=que;
    const leida=posicionLeidaMs(state,i), mes=leida?madridYmdParts(leida).ym:"";
    Object.keys(libro).slice(0,-24).forEach(function(k){ if(libro[k].ym<mes) delete libro[k]; });
    const n=Object.assign({},i,{compras:libro});
    if(!Object.keys(libro).length) delete n.compras;
    return n;
  })});
}
// Tras `applyInvestBuy`: `ib` es lo que devolvió y `state`, el que ya lleva la compra.
function apuntaCompra(state, e, ib){
  const inv=state.investments.find(function(i){ return i.id===ib.invId; });
  return ponCompra(state, ib.invId, e.id, Object.assign(huellaDeCompra(e),{ sh:ib.shares, c:ib.cInv, sello:selloDePosicion(state,inv) }));
}
/* Sacar una fila de Inversión: devuelve lo que sumó, una vez y solo si consta que sigue ahí. En la duda no resta, y lo
   deja dicho (`v`) para que volver a marcarla tampoco sume otra vez. */
function quitaCompra(state, e){
  const invs=state.investments||[], sigue=function(i,sh,c){ return (i.shares||0)+1e-6>=(sh||0) && (i.cost||0)+0.005>=(c||0); };
  const duda=function(inv){ return ponCompra(state, inv.id, e.id, Object.assign(huellaDeCompra(e),{v:1})); };
  const f=fondoDelPlan(state,e);
  let inv=invs.find(function(i){ return i.compras && i.compras[e.id]; }), id=e.id;
  if(!inv){
    const suyas=[]; invs.forEach(function(i){ comprasDelCargo(i,e).forEach(function(k){ suyas.push({inv:i,k:k}); }); });
    if(suyas.length){
      inv=suyas[0].inv; id=suyas[0].k;
      // Dos candidatas, u otra fila que también es ese cargo: no se sabe cuál devolver. Lo apuntado se queda, que ya impide volver a sumarla.
      if(suyas.length>1 || (state.expenses||[]).some(function(o){ return o && o.id!==e.id && (o.id===id || Math.abs(o.amount-e.amount)<0.01 && comprasDelCargo(inv,o).indexOf(id)>=0); })) return state;
    }
  }
  if(inv){
    const x=inv.compras[id];
    if(x.v) return state;
    const s=ponCompra(state, inv.id, id, null);
    if(x.sello===selloDePosicion(state,inv) && sigue(inv,x.sh,x.c)) return reverseInvestBuy(s, inv.id, x.sh, x.c, x.eur);
    state=s;
    return duda(inv);
  }
  if(e.investLibro) return state;   // se sumó con libro y ya no está: lo devolvió otro móvil, o no llegó a sumar
  if(e.investInvId){
    /* Sumada por una versión sin libro: no guardaba cuándo. Solo se devuelve si nadie ha escrito la posición desde antes
       del día del cargo, que es lo único que demuestra que lo sumado sigue ahí. */
    const vieja=invs.find(function(i){ return i.id===e.investInvId; });
    if(!vieja) return state;
    if(vieja.ent==="trade_republic" && !vieja.src && !vieja.fileGone && !(state.soldCash>0) && sigue(vieja,e.investShares,e.investCInv) &&
      posicionLeidaMs(state,vieja,true)<dateMs(e.date)-12*3600e3) return reverseInvestBuy(state, e.investInvId, e.investShares, e.investCInv, e.investAmountEur);
    return duda(vieja);
  }
  return f?duda(f.inv):state;   // la marcó otro móvil sin libro: no se sabe si sumó
}

/* ⚠ LA MISMA PREGUNTA PARA EL SYNC Y PARA EL HISTORICO (2026-09-12).
   Trade Republic por Open Banking **no manda comercio**: todo llega como «Movimiento» (medido).
   Con el nombre en blanco, lo unico que distingue un cargo es el importe y la fecha — y la fecha
   BAILA: el historico devuelve la fecha CONTABLE y el sync diario la de la operacion. Medido con
   sus capturas del 12/9, con lo que tiene en Gastos y en la app de TR delante:

     Consum 6,49 €          Gastos y TR: 11 sept   ·  historico: 2026-09-12   (+1)
     La Tagliatella 21,37 € Gastos y TR: 10 sept   ·  historico: 2026-09-11   (+1)
     MAPFRE 2,40 €          Gastos y TR: 10 sept   ·  historico: 2026-09-11   (+1)
     Bizum a Ionan 6,40 €   Gastos y TR: 10 sept   ·  historico: 2026-09-10   (0)  <- el UNICO que casaba

   Por eso le salian 92 «nuevos» estando todos apuntados. El sync diario YA sabia esto y da ±3
   dias (`gemeloOtraVia`); el historico comparaba al dia exacto. La regla vive aqui una sola vez.
   ⚠ Sin comercio NO significa sin nombre: TR manda literalmente «Movimiento». */
const DUP_DIAS_MS=3*86400000;
function sinComercioReal(merchant){
  const m=String(merchant||"").trim().toLowerCase();
  return !m || m==="movimiento" || m==="compra" || m==="ingreso";
}

/* ¿Dos nombres son el mismo comercio? (i305) Sin tildes, mayúsculas, signos ni forma jurídica
   (S.A., S.L., SLU), las palabras del más corto tienen que ser el PRINCIPIO del más largo: lo que
   sobra es la sucursal («Mercadona Avda Diagonal»). Que comparta una palabra no basta: «BAR PACO» y
   «BAR PEPE» son dos bares. Y la primera de ≥3 letras, que «EL» o «LA» no identifican a nadie. */
function comercioParecido(a,b){
  const tok=function(x){ return String(x||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\b(s\.?\s?a\.?u?|s\.?\s?l\.?u?|s\.?\s?c\.?p)\b\.?/g," ").replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(Boolean); };
  const x=tok(a), y=tok(b), c=x.length<=y.length?x:y, l=c===x?y:x;
  if(!c.length || c[0].length<3) return false;
  return c.every(function(w,i){ return l[i]===w; });
}

/* Un saldo correcto no demuestra que se hayan leído todos los movimientos de sus cuentas. */
function bankReadWarnings(links, expectedLinks, includeEmpty){
  const out=[], seen={};
  (links||[]).forEach(function(l){
    if(!l) return;
    const name=String(l.aspsp||""), ent=entFromAspsp(name);
    seen[name.toLowerCase()]=1;
    const accts=l.accounts||[];
    let key=null;
    const failed=accts.filter(function(a){ return a&&a.ok===false; });
    const codes=failed.map(function(a){ return String(a.error||a.transactionError||"").toLowerCase(); });
    const reasons=[l.readReason].concat(accts.map(function(a){ return a&&a.readReason; }));
    /* El histórico es solo lectura y no decide si un consentimiento murió. Solo un 401 firme o
       un enlace que la nube YA marca caducado pide reconectar; 403/404 suelen ser anti-abuso,
       cuenta tardía o hipo del ASPSP y autorizar otra vez no los arregla. */
    if(l.pending || l.expired || l.noacct || codes.some(function(c){ return /^(eb_)?401$/.test(c); })) key="bank_read_reconnect";
    else if(codes.some(function(c){ return c==="eb_429"; })) key="bank_read_rate";
    else if(reasons.some(function(r){ return r==="time_limit"; })||codes.some(function(c){ return c==="timeout"; })) key="bank_read_timeout";
    else if(l.gapPending && !l.truncated && accts.length && accts.every(function(a){ return a&&a.ok===true&&!a.truncated&&!a.transactionError&&!a.readReason; }) && reasons.some(function(r){ return r==="page_limit"||r==="row_limit"; })) key="bank_read_pending";
    else if(reasons.some(function(r){ return r==="page_limit"||r==="row_limit"; })) key="bank_read_limited";
    else if(reasons.some(function(r){ return r==="provider_error"||r==="invalid_response"||r==="repeated_cursor"; })) key="bank_read_interrupted";
    else if(l.ok===false || failed.length) key="bank_read_interrupted";
    else if(l.truncated || accts.some(function(a){ return a&&(a.truncated||a.transactionError); })) key="bank_read_partial";
    else if(accts.some(function(a){return a&&a.balanceOk===false;})) key="bank_read_balance";
    else if(l.gapPending) key="bank_read_pending";
    else if(includeEmpty && accts.length && accts.every(function(a){
      return a&&a.ok!==false && ((typeof a.count==="number"?a.count:((a.transactions||[]).length))===0);
    })) key="bank_read_empty";
    if(key) out.push({bank:ent?entOf(ent).label:(name||t("bp_hist_bank_unknown")),ent:ent||name,key:key});
  });
  // Compatibilidad con servidores antiguos: omitir un enlace pendiente no equivale a cero gastos.
  (expectedLinks||[]).forEach(function(l){
    const name=String(l&&l.aspsp_name||"");
    if(!name || seen[name.toLowerCase()]) return;
    seen[name.toLowerCase()]=1;
    const ent=entFromAspsp(name);
    out.push({bank:ent?entOf(ent).label:name,ent:ent||name,key:l.status==="active"?"bank_read_interrupted":"bank_read_reconnect"});
  });
  return out;
}
const BANK_RATE_COOLDOWN_MS=6*60*60*1000;
function bankRateKey(bank){
  const ent=entFromAspsp(bank);
  return ent||String(bank||"").toLowerCase().replace(/[^a-z0-9_]+/g,"_").slice(0,80);
}
function bankRateMap(){
  try{ const x=JSON.parse(localStorage.getItem("_bankRateUntil")||"{}"); return x&&typeof x==="object"?x:{}; }
  catch(e){ return {}; }
}
function bankRateRemember(bank){
  try{
    const map=bankRateMap(); map[bankRateKey(bank)]=Date.now()+BANK_RATE_COOLDOWN_MS;
    localStorage.setItem("_bankRateUntil",JSON.stringify(map));
  }catch(e){}
}
/* SINCRONIZAR AL ENTRAR, CON TOPE (16/11/2026, orden del dueño: «que sincronice las cuentas al
   entrar en la app… si entras seguido, que no se pueda»). Enable Banking no recibe cabeceras de
   usuario presente, así que PSD2 trata TODA lectura como desatendida, también la del botón: unas
   cuatro al día por cuenta. Pasarse es lo que en julio (4.1.0) hizo que Caixa y Sabadell tumbaran
   el consentimiento por «uso robótico»: entonces se leía en cada apertura con 30-90 min de margen.
   Por eso se apunta CADA lectura de este móvil (`cloud.bankSync`/`bankSyncHistory`) y la sola
   solo sale si la última fue hace 6 h y hoy van menos de 3: con una a mano detrás, cuatro como
   mucho. Un 429 o un permiso rechazado la paran hasta mañana (día de Madrid): reintentar en bucle
   contra un banco que ya dijo que no es justo lo que lee como robot. Vive en localStorage para
   que matar la app no reinicie la cuenta; no viaja a la nube. */
const BANK_AUTO_GAP_MS=6*60*60*1000;
const BANK_AUTO_MAX_DIA=3;
function bankAutoDia(ms){ const p=madridYmdParts(ms); return p.ym+"-"+String(p.d).padStart(2,"0"); }
function bankAutoLimpio(reg){
  reg=reg&&typeof reg==="object"?reg:{};
  const n=Number(reg.n), at=Number(reg.at);
  return {dia:typeof reg.dia==="string"?reg.dia:"", n:isFinite(n)&&n>0?n:0, at:isFinite(at)&&at>0?at:0, pausa:typeof reg.pausa==="string"?reg.pausa:""};
}
/* `lastOk` es `lastBankSync` (la última respuesta buena, que además llega de la nube si leyó otro
   móvil). Sin ninguna lectura previa no sale sola: un banco recién conectado ya sincroniza al
   volver de autorizar. Un reloj que retrocedió deja la marca en el futuro: dentro de las 6 h
   espera; más allá es una marca rota y decide el tope del día, que sigue contando. */
function bankAutoToca(reg, lastOk, now){
  reg=bankAutoLimpio(reg);
  const hoy=bankAutoDia(now);
  if(reg.pausa===hoy) return false;
  if(reg.dia===hoy && reg.n>=BANK_AUTO_MAX_DIA) return false;
  const ref=Math.max(Number(lastOk)||0, reg.at);
  if(!ref) return false;
  return now-ref>=BANK_AUTO_GAP_MS || ref-now>BANK_AUTO_GAP_MS;
}
/* `solo`: la lectura de UN banco (su ficha en Cartera) entra en el tope del día, pero no mueve la
   hora: si contara como lectura general, la sola de los demás bancos esperaría otras 6 h sin
   haberlos leído nadie (retoque del fallo 4 de la 277). */
function bankAutoAnota(reg, now, solo){
  reg=bankAutoLimpio(reg);
  const hoy=bankAutoDia(now);
  return {dia:hoy, n:(reg.dia===hoy?reg.n:0)+1, at:solo?reg.at:now, pausa:reg.pausa};
}
/* La última lectura de TODOS los bancos. `lastBankSync` se sella en cualquier lectura porque es la
   marca del acuse; cuando la última fue de un solo banco, `lastBankSoloAt` coincide con ella y la
   general es la que había antes (`lastBankAll`). Si luego lee todo otro móvil, aunque sea de una
   versión que no conoce estos campos, `lastBankSync` deja de coincidir y vuelve a mandar ella. */
function bankUltimaGeneral(s){
  s=s||{};
  const solo=Number(s.lastBankSoloAt)||0;
  return solo&&solo===Number(s.lastBankSync) ? (Number(s.lastBankAll)||0) : s.lastBankSync;
}
function bankSelloSolo(prev, at){ return {lastBankSoloAt:at, lastBankAll:Number(bankUltimaGeneral(prev))||0}; }
function bankAutoPara(reg, now){ return Object.assign(bankAutoLimpio(reg),{pausa:bankAutoDia(now)}); }
/* Lo que el banco contestó en ESTA lectura: cupo agotado o permiso rechazado. Un enlace que ya
   estaba caducado no cuenta: la Edge no lo consulta, así que no gasta nada y no debe apagar la
   lectura sola de los demás bancos hasta que lo reconectes. */
function bankAutoFrena(links){
  return (links||[]).some(function(l){
    if(!l) return false;
    const codes=[l.error,l.failureCode].concat((l.accounts||[]).reduce(function(acc,a){ return a?acc.concat([a.error,a.transactionError,a.failureCode]):acc; },[]));
    return codes.some(function(c){ return /^(eb_)?(429|401|403)$|rate_limit|EXPIRED_SESSION|REVOKED_SESSION|CLOSED_SESSION|PSU_ACTION_REQUIRED/i.test(String(c||"")); });
  });
}
function bankAutoLee(){ try{ return bankAutoLimpio(JSON.parse(localStorage.getItem("_bankAutoSync")||"{}")); }catch(e){ return bankAutoLimpio(null); } }
function bankAutoGuarda(reg){ try{ localStorage.setItem("_bankAutoSync",JSON.stringify(reg)); }catch(e){} }
function bankAutoCuenta(solo){ bankAutoGuarda(bankAutoAnota(bankAutoLee(),Date.now(),solo)); }
function bankAutoPausa(){ bankAutoGuarda(bankAutoPara(bankAutoLee(),Date.now())); }

/* Bancos que NO están sirviendo datos, con el motivo, para el banner «Reconectar» y la noti.

   Antes solo se listaban los `expired`. Se quedaban fuera los enlaces rotos sin cuentas
   (`noacct`, típico de un banco que se enlazó a medias) y los que el servidor devuelve como
   `skipped`: el padre le daba a Sincronizar, no pasaba nada, y no había forma de saber que un
   banco estaba pidiendo permiso otra vez ni DÓNDE se arreglaba (feedback 2026-07-24).

   `kind`: "expired" (el permiso caducó, se reconecta) · "noacct" (enlace sin cuentas utilizables).
   Los fallos PASAJEROS (rate-limit, 5xx) NO entran aquí a propósito: se reintentan solos y sacarlos
   en un banner haría que «se cae cada dos por tres» otra vez (feedback 2026-07-17). */
/* `dbLinks` = las filas de `bank_links` tal cual (lo que devuelve `cloud.bankLinks()`), y hace
   falta porque el sync NO las ve todas: un banco que se quedó a medias de autorizar tiene
   `status:'pending'` y la Edge `bank-sync` solo consulta `active`/`expired`/`error`. O sea que ni
   aparecía en la respuesta ni había forma de avisar de él. Suyo, 11/9, con CaixaBank en pendiente:
   «al sincronizar no sale ni un aviso ni nada, he tenido que venir aquí para ver qué pasaba».
   Se arregla en el CLIENTE a propósito: así le llega por OTA sin esperar a desplegar el servidor
   (que también se arregla, para cuando toque). */
/* El resumen de una sincronización a mano se pinta como filas, una por resultado y sin repetir, no
   como una frase kilométrica encima de la app. */
function listaAvisosSync(list){
  const vistos={}; const out=[];
  (list||[]).forEach(function(m){
    const s=String(m||"").trim(); if(!s || vistos[s]) return; vistos[s]=1;
    out.push(s);
  });
  return out;
}
/* Trade Republic tiene dos entradas, la cuenta y las inversiones. Un «Trade Republic: sesión caducada»
   a secas, recién conectada la otra, parecía que entrar no había servido (24/12/2026): cada aviso
   dice cuál es y lleva su botón. Devuelve de cuál habla el aviso: "inv", "bk" o "". */
function trQueFalta(m){
  const s=String(m||"");
  return s.indexOf(t("v4_tr_inv_exp"))>=0 ? "inv" : (s.indexOf(t("v4_tr_bk_exp"))>=0 ? "bk" : "");
}
/* CAIXABANK DESDE UN MÓVIL (26/12/2026): su página abre la app del banco y la vuelta a la web sale bloqueada (visto en un
   Android). Antes sale una hoja con los pasos, entera en src/lazy/banco-pasos.js (también si es un móvil o no): aquí solo la
   puerta, que el index va justo de peso. Si la pieza no llega, se abre el banco como siempre. imagin NO pasa por aquí: no deja
   entrar por la web, va por su app. */
function bancoSale(aspsp, sigue){
  if(entFromAspsp(aspsp)==="caixabank") trozoToque("banco-pasos.js","bancoPasos",function(yo){ bancoPasos(yo,sigue); },sigue);
  else sigue();
}
// Al salir a autorizar un banco. TR manda además un aviso a su app, y hay que saberlo ANTES de que llegue.
function bancoAbriendoTxt(aspsp){ return t(entFromAspsp(aspsp)==="trade_republic"?"tr_bk_va":"bank_connecting"); }
// Una lectura de hace un día o más no es «al día»: se dice de cuándo es (`bkHace`).
function lecturaVieja(at){ return !!at && Date.now()-new Date(at).getTime()>=86400000; }
/* Banco y bróker se leen a la vez: si el banco contesta antes, la fila de Trade Republic trae la fecha
   del efectivo que el puente acaba de cambiar. Leído ahora, y con efectivo, está al día. */
function filasConPuenteLeido(rows){
  const tr="Trade Republic", vieja=tf("bank_upd_puente_de",{bank:tr,x:""});
  if(rows.indexOf(tf("v4_sync_broker_ok",{b:tr}))<0 || rows.indexOf("⚠ "+tf("v4_sync_broker_sin_efectivo",{b:tr}))>=0) return rows;
  return rows.map(function(m){
    if(m.indexOf(vieja)!==0) return m;
    const movs=m.indexOf(" · ");
    return tf("bank_upd_puente",{bank:tr})+(movs<0?"":m.slice(movs));
  });
}
/* EL BANCO NO DIO EL SALDO DE TR Y EL PUENTE SÍ (24/12/2026): «al día» y, debajo, en rojo, que el saldo era el de antes.
   Se quita solo si el que se ve es el que guardó ESTA pulsación: `applyBrokerPositions` deja en `trLeido` la huella de lo
   aplicado y la de lo pintado tiene que ser igual. Otro titular, otra cuenta, otra lectura o un saldo tocado a mano: se queda. */
function huellaTr(s, uid){
  const cs=(s&&s.accounts||[]).filter(function(a){ return a&&a.ent==="trade_republic"; }), c=cs[0];
  return cs.length===1&&uid&&s.lastTrCash&&c.id&&c.saldoLeidoAt ? JSON.stringify([uid,c.id,c.value,c.saldoLeidoAt,s.lastTrCash]) : null;
}
function filasSinAvisoTr(rows, s, uid){
  const leido=rows&&rows.recibo&&rows.recibo.trLeido;
  if(!leido || huellaTr(s,uid)!==leido || !saldoLoMandaPuenteNativo(s,"trade_republic")) return rows;
  const rojo="⚠ "+tf("bank_read_balance",{bank:"Trade Republic"});
  return rows.map(function(m){ return m===rojo ? tf("bank_upd_puente",{bank:"Trade Republic"}) : m; });
}
/* UNA FILA POR CADA BANCO CONECTADO, SIEMPRE (2/12/2026). Su captura de las 08:13: el resultado
   decía «Sabadell al día» y del efectivo de Trade Republic, conectado por Open Banking, ni una
   palabra. El servidor sí lo había leído, pero el resumen solo nombraba a los bancos cuyo saldo
   re-anclaba una cuenta (`synced`), y el de TR no ancla nada cuando su saldo lo pone el puente del
   bróker (`saldoLoMandaPuenteNativo`). Tampoco salía nadie con otro banco a medias, y con dos al
   día se juntaban en «2 bancos al día». Aquí cada banco de la respuesta y de `bank_links` sale en
   su fila: al día con su saldo, al día sin saldo y por qué, o el aviso de lo que falló.
   `issues` = `bankIssuesOf`, `warnings` = `bankReadWarnings` sin filtrar. */
function filasSyncBancos(s, links, dbLinks, synced, added, issues, warnings){
  const out=[], bancos=[], porNombre={};
  const add=function(name, lk){
    const k=String(name||"").trim().toLowerCase(); if(!k) return;
    if(!porNombre[k]){ porNombre[k]={name:String(name).trim(), ent:entFromAspsp(name), lk:null}; bancos.push(porNombre[k]); }
    if(lk) porNombre[k].lk=lk;
  };
  (links||[]).forEach(function(l){ if(l) add(l.aspsp, l); });
  (dbLinks||[]).forEach(function(l){ if(l) add(l.aspsp_name, null); });
  const movs={};
  (added||[]).forEach(function(e){ const b=e&&(typeof expenseBankOf==="function"?expenseBankOf(e):e.ent); if(b) movs[b]=(movs[b]||0)+1; });
  const conMovs=function(msg, ent){
    const n=ent?movs[ent]||0:0; if(ent) delete movs[ent];
    return n ? msg+" · "+(n===1 ? t("bank_upd_mov1") : tf("bank_upd_movn",{n:n})) : msg;
  };
  const deEnt={};   // una entidad con dos enlaces solo da una vez su saldo
  bancos.forEach(function(b){
    const label=b.ent?entOf(b.ent).label:b.name, k=b.name.toLowerCase(), lk=b.lk;
    const is=(issues||[]).find(function(i){ return i && String(i.aspsp||"").toLowerCase()===k; });
    const ws=(warnings||[]).filter(function(w){ return w && (w.ent===(b.ent||b.name)); });
    const ok=(synced||[]).filter(function(x){ return x && b.ent && x.ent===b.ent; });
    const kind=is ? is.kind : (ws.some(function(w){ return w.key==="bank_read_reconnect"; }) ? "expired" : null);
    if(kind==="expired" && b.ent==="trade_republic"){ out.push(t("v4_tr_bk_exp")); return; }
    if(kind){
      out.push("⚠ "+tf(bankCorto(is)?"bk_issue_corto":kind==="pending"?"bk_notif_pending":(kind==="noacct"?"bk_notif_noacct":"bk_notif_one"),{bank:label}));
      return;
    }
    const avisos=ws.filter(function(w){ return w.key!=="bank_read_reconnect"; });
    avisos.forEach(function(w){ out.push("⚠ "+tf(w.key,{bank:label})); });
    // Un aviso que no sea «quedan movimientos antiguos» ya dice lo que pasó: «al día» lo contradiría.
    if(avisos.some(function(w){ return w.key!=="bank_read_pending"; })) return;
    if(ok.length){
      if(deEnt[b.ent]) return; deEnt[b.ent]=1;
      const bal=ok.reduce(function(n,x){ return n+(Number(x.bal)||0); },0);
      out.push(conMovs(tf("bank_upd_one",{bank:label, x:eur(bal)}), b.ent));
      return;
    }
    if(!lk){ out.push("⚠ "+tf("bank_upd_no_leido",{bank:label})); return; }
    if(lk.ok===false){ if(!avisos.length) out.push("⚠ "+tf("bank_syncsoft",{bank:label})); return; }
    if(b.ent && saldoLoMandaPuenteNativo(s, b.ent)){
      const at=horaSaldoDeBanco(s,{aspsp_name:b.name});
      // Con las inversiones caducadas ese saldo no se ha podido leer ahora: «al día» contradecía al aviso de al lado (24/12/2026).
      const cad=b.ent==="trade_republic"&&typeof trAuthExpiredSaved==="function"&&trAuthExpiredSaved();
      out.push(conMovs(cad||lecturaVieja(at) ? tf("bank_upd_puente_de",{bank:label, x:bkHace(at)}) : tf("bank_upd_puente",{bank:label}), b.ent));
      return;
    }
    // Banco sin cuenta propia en la app (sus cuentas van a `obAccounts`): su saldo es el que trae.
    let leido=null;
    (Array.isArray(lk.accounts)?lk.accounts:[]).forEach(function(a){
      if(!a || (lk.accountPhases===1 ? a.balanceOk===false : a.ok===false)) return;
      const v=pickBankBalance(a.balances); if(v!=null) leido=(leido||0)+v;
    });
    if(leido!=null){ out.push(conMovs(tf("bank_upd_one",{bank:label, x:eur(leido)}), b.ent)); return; }
    if(!avisos.length) out.push(conMovs("⚠ "+tf("bank_upd_sin_saldo",{bank:label}), b.ent));
  });
  // Lo que entró de un banco sin fila propia no se pierde del resumen.
  const resto=Object.keys(movs).reduce(function(n,k){ return n+movs[k]; },0);
  if(resto) out.push("✓ "+(resto===1 ? t("bank_upd_mov1") : tf("bank_upd_movn",{n:resto})));
  return out;
}
/* UN SOLO BANCO DESDE SU FICHA (fallo 4 de la 277: «tocar un banco → sincronizar → sincroniza
   TODOS»). El servidor filtra por `aspsps` desde el 16/9; aquí salen los nombres de ESE banco de
   las filas de `bank_links`. Si ninguna casa, null y se leen todos como siempre: mejor eso que un
   botón que no hace nada. `set` va en minúsculas, que es como compara el servidor. */
function bancoSoloDe(dbLinks, sel){
  if(!sel||(!sel.ent&&!sel.aspsp)) return null;
  const asp=String(sel.aspsp||"").trim().toLowerCase(), names=[], set={}, ents={};
  (dbLinks||[]).forEach(function(l){
    const nm=String((l&&l.aspsp_name)||"").trim(), k=nm.toLowerCase(), e=nm?entFromAspsp(nm):null;
    if(!nm||set[k]||!((asp&&k===asp)||(sel.ent&&e===sel.ent))) return;
    set[k]=1; names.push(nm); if(e) ents[e]=1;
  });
  return names.length ? {aspsps:names, set:set, ents:ents} : null;
}
// Con un solo banco leído, los avisos de los demás siguen siendo verdad: solo se rehacen los suyos.
function bankIssuesTrasLeer(prevIssues, links, dbLinks){
  const nuevos=bankIssuesOf(links, dbLinks), solo=obSoloDe(links);
  if(!solo) return nuevos;
  return (prevIssues||[]).filter(function(i){
    return i&&!solo.set[String(i.aspsp||"").toLowerCase()]&&!(i.ent&&solo.ents[i.ent]);
  }).concat(nuevos);
}
/* `corto`: a medio autorizar, pero YA tenía conexión: guarda su última lectura. Las cuentas y el IBAN no
   lo prueban, que el banco nuevo al que solo le falta confirmar también los trae.
   Intentar renovarlo lo dejó sin permiso: decirle «no llegó a conectarse» era mentira (23/12/2026). */
function bankIssuesOf(links, dbLinks){
  const corto={};
  (dbLinks||[]).forEach(function(l){
    if(l && l.last_sync) corto[String(l.aspsp_name||"").toLowerCase()]=true;
  });
  const pend=function(nm){ return Object.assign({ aspsp:nm, ent:entFromAspsp(nm), kind:"pending" }, corto[String(nm||"").toLowerCase()]?{corto:true}:null); };
  const out=(links||[]).filter(function(l){
    return l && l.ok===false && (l.expired || l.noacct || l.pending);
  }).map(function(l){
    return l.pending ? pend(l.aspsp) : { aspsp:l.aspsp, ent:entFromAspsp(l.aspsp), kind: l.expired ? "expired" : "noacct" };
  });
  const ya={}; out.forEach(function(i){ ya[String(i.aspsp||"").toLowerCase()]=1; });
  (dbLinks||[]).forEach(function(l){
    if(!l || String(l.status||"")!=="pending") return;
    const nm=l.aspsp_name||"";
    if(ya[String(nm).toLowerCase()]) return;
    out.push(pend(nm));
  });
  return out;
}
/* RENOVAR UN BANCO QUE FUNCIONA Y NO LLEGAR AL FINAL (23/12/2026). La conexión de antes puede seguir
   viva, y la app decía que el banco estaba a medio conectar. Al salir se guarda qué banco era y hasta
   cuándo valía; a la vuelta se compara con su fila, que es la que manda:
   · sigue activa con la MISMA fecha → no se renovó y sigue funcionando;
   · fecha nueva → se renovó, aunque lo hiciera otro móvil;
   · cualquier otro estado → no se afirma nada: de eso ya avisa `bankIssues`.
   Si vuelve con error se sabe al momento; si no vuelve, se le da un rato por si sigue en el banco.
   Solo vale la fila leída DESPUÉS de que el servidor atendiera la petición: puede cortar el enlace al
   pedirla, y con la app abierta de fondo la de antes decía «sigue funcionando» de uno ya cortado.
   CADA SALIDA ES UN INTENTO, con su id (`i`), su banco (`n`) y su titular (`u`). El error del banco vuelve
   sin decir de cuál es: el de uno llegaba con otro en marcha y se acusaba al que no había fallado. Solo se
   le pone nombre si no queda otra salida sin cerrar (`d`, su hora); con la duda, el aviso de siempre.
   Y es de una CARTERA (`o`, el dueño de los datos): la misma sesión pasa de la suya a la compartida sin
   salir, y el intento de una se contaba en la otra. Si no es la de ahora, o no se sabe, no se dice nada.
   `r`: había conexión que renovar. `x`: llegó a salir hacia el banco. `f`: hora del fallo. */
const BANK_RENUEVA_KEY="mc_bk_renueva", BANK_RENUEVA_RATO=10*60*1000, BANK_RENUEVA_DURA=24*60*60*1000, BANK_RENUEVA_PIDE=60*1000;
/* La página nueva puede abrir con los idiomas de la anterior (el service worker los guarda aparte, y la
   red se corta entre medias): sin el texto, vale el aviso de antes y no una clave cruda. */
function bankTexto(k){ const x=t(k); return !!x&&x!==k; }
function bankCorto(is){ return !!(is&&is.corto)&&bankTexto("bk_issue_corto"); }
/* Una ayuda, no un requisito: si no contesta en 3 s se sigue sin ella. Sin tope, una red que se queda
   callada no dejaba salir al banco ni enseñaba el fallo. */
function bankFilasPronto(){
  return Promise.race([
    bankFilasDe().catch(function(){ return {r:[],u:"",o:""}; }),
    new Promise(function(ok){ setTimeout(function(){ ok({r:[],u:"",o:""}); },3000); })
  ]);
}
// Las filas, con la cuenta y la cartera de las que son. Si al llegar ya no son las de ahora, sin cartera.
function bankFilasDe(){
  const de={}; let r;
  return Promise.resolve().then(function(){ return cloud.bankLinks(de); })
    .then(function(x){ r=x||[]; return cloud.session().catch(function(){}); })
    .then(function(s){
      const u=(s&&s.user&&s.user.id)||"";
      return {r:r, u:u, o:u===de.u&&mcDatosSeguro(u)===de.o?de.o:""};
    });
}
function bankRenuevaMarca(){ try{ return JSON.parse(localStorage.getItem(BANK_RENUEVA_KEY)); }catch(e){ return null; } }
// Se borra antes de escribir: si no cabe, vale más quedarse sin marca que con la del intento anterior.
function bankRenuevaPon(p){ try{ localStorage.removeItem(BANK_RENUEVA_KEY); if(p) localStorage.setItem(BANK_RENUEVA_KEY, JSON.stringify(p)); }catch(e){} }
function bankRenuevaSola(p, now){ return !!(p&&p.x) && !(now-p.d<BANK_RENUEVA_DURA); }
// Se va el banco, pero no la hora de una salida que aún puede volver con su error (también tras cerrar sesión).
function bankRenuevaCierra(llego){
  const p=bankRenuevaMarca()||{}, d=llego&&bankRenuevaSola(p,Date.now())?0:p.x?p.t:p.d;
  bankRenuevaPon(d?{d:d}:null);
}
/* Conectado. La confirmación dice qué banco es: si es otro, el intento en curso sigue abierto. El `ok`
   antiguo no lo dice: con dos salidas a la vez decide la fecha de la fila. */
function bankRenuevaLlego(nombre){
  const p=bankRenuevaMarca();
  if(!p || (nombre ? p.n!==nombre : p.v&&!bankRenuevaSola(p,Date.now()))) return;
  bankRenuevaCierra(true);
}
// ¿Es de la cartera que se está viendo? Un intento sin dueño (o de antes de apuntarlo) no es de ninguna.
function bankRenuevaMia(p){ return !!(p&&p.r&&p.o) && mcDatosSeguro(p.u)===p.o; }
let _bankRenuevaN=0;
function bankRenuevaSale(filas, aspsp, now, u, o){
  const l=(filas||[]).find(function(x){ return x && x.aspsp_name===aspsp && x.status==="active"; }), a=bankRenuevaMarca()||{};
  const p={i:now.toString(36)+"."+(++_bankRenuevaN), n:aspsp, u:u||"", o:o||"", t:now, d:a.x?a.t:a.d};
  if(l){ p.r=1; p.v=l.valid_until||null; }
  bankRenuevaPon(p);
  return p.i;
}
function bankRenuevaFuera(id){
  const p=bankRenuevaMarca();
  if(p&&p.i===id) bankRenuevaPon(Object.assign(p,{x:1}));
}
function bankRenuevaFalla(id, now){
  const p=bankRenuevaMarca();
  if(!bankRenuevaMia(p)||p.i!==id) return false;
  bankRenuevaPon(Object.assign(p,{f:now}));
  return true;
}
function bankNoRenovado(s, filas, now, leido, u, o){
  const p=bankTexto("bk_noren")?bankRenuevaMarca():null, pasa=bankRenuevaMia(p)&&p.u===u&&p.o===o?now-p.t:-1;
  if(!(pasa>=0 && pasa<BANK_RENUEVA_DURA) || (!p.f && pasa<BANK_RENUEVA_RATO)) return null;
  if(!(leido>=(p.f||p.t+BANK_RENUEVA_PIDE))) return null;
  if((s.bankIssues||[]).some(function(i){ return i && i.aspsp===p.n; })) return null;
  return (filas||[]).find(function(l){
    return l && l.aspsp_name===p.n && l.status==="active" && (l.valid_until||null)===p.v
      && !(new Date(l.valid_until||NaN).getTime()<=now) && !bankLinkSinCuentas(s,l)
      // Activo pero sin ninguna cuenta que leer no trae nada. Los enlaces antiguos solo guardan su IBAN.
      && !!((l.accounts||[]).length ? l.accounts.some(function(a){ return a&&a.uid; }) : l.iban);
  })||null;
}
function bankNoRenovadoTxt(l){
  const d=new Date(l.valid_until||NaN);
  return tf("bk_noren",{x:isNaN(d)?"—":d.toLocaleDateString(loc(),{day:"numeric",month:"long"})});
}
/* El aviso al fallar. Mira la fila antes de hablar; si no puede, dice lo genérico, que siempre es verdad.
   Sin respuesta (`e` de red) tampoco afirma nada: la petición puede estar llegando ahora al servidor. */
function bankAvisaFallo(s, avisa, generico, e){
  // Se decide de qué intento es ANTES de leer, y la lectura vale por la hora en que se pidió.
  const ini=Date.now(), m=bankRenuevaMarca(), id=(e&&e.intento)||(bankRenuevaSola(m,ini)?m.i:"");
  // «Esta vuelta no es la de ahora» lo dice el servidor: nunca es el intento en curso.
  if(bankCanjeFalloDeRed(e)||generico==="⚠ "+t("bank_err_state")||!bankRenuevaFalla(id,ini)){ avisa(generico); return; }
  bankFilasPronto().then(function(x){
    const q=bankRenuevaMarca(), l=q&&q.i===id&&bankNoRenovado(s, x.r, Date.now(), ini, x.u, x.o), en=l&&entFromAspsp(l.aspsp_name);
    return l ? "⚠ "+(en?entOf(en).label:l.aspsp_name)+": "+bankNoRenovadoTxt(l) : generico;
  }).catch(function(){ return generico; }).then(function(m){
    avisa(m);
    try{ window.dispatchEvent(new CustomEvent("mc-bank-links-changed")); }catch(e){}
  });
}

/* Quitar un banco borra la fila en la nube, pero `state.bankIssues` solo se reescribe al
   sincronizar. Si no lo limpiamos aquí, Cartera sigue enseñando «pendiente de conectar» (y el
   toast «✓ al día» no vuelve: issues.length>0) — rechazo 4.19.66 + feedback 12/9. */
/* EL CARTEL DE «RECONECTA» SE VA EN CUANTO LA NUBE LO SABE, NO CUANDO ACABA EL SYNC (13/9, su
   feedback del 12/9: «conectas otra vez y desaparece el cartel pero tarda 8 h laborables»).
   `bankIssues` solo se reescribía al terminar `bankSync`, que pide saldos y movimientos de TODOS
   los bancos: decenas de segundos con el cartel diciendo «reconecta» ya reconectado. Al volver de
   autorizar, la fila de `bank_links` ya está `active` (lo escribe `bank-callback`): se quita el
   aviso de ESOS bancos al momento. Los que sigan `pending`/`expired` se quedan; el sync de detrás
   vuelve a poner el aviso si algo sigue mal. */
function issuesTrasReconectar(issues, dbLinks){
  const prev=issues||[];
  if(!prev.length) return prev;
  const activos={};
  (dbLinks||[]).forEach(function(l){ if(l && String(l.status||"")==="active") activos[String(l.aspsp_name||"").toLowerCase()]=1; });
  const out=prev.filter(function(is){ return !activos[String(is&&is.aspsp||"").toLowerCase()]; });
  return out.length===prev.length ? prev : out;
}
function dropBankIssue(issues, aspsp){
  const key=String(aspsp||"").toLowerCase();
  if(!key) return issues||[];
  const prev=issues||[];
  const out=prev.filter(function(is){ return String(is&&is.aspsp||"").toLowerCase()!==key; });
  return out.length===prev.length ? prev : out;
}
/* La cuenta con uso que sale de Cartera al quitar su banco: la que el banco leyó (`bankIban`) y la que
   nunca llegó a leer (22/12/2026). Esa no tiene IBAN y se quedaba sin nadie que pudiera leerla ya:
   faltaría su saldo para siempre y, sin la marca, volverían los miles de euros en negativo. */
function cuentaDeBancoQuitado(a, ent){
  return !!ent && !!a && a.ent===ent && (!!a.bankIban || cuentaSinLeer(a));
}
/* CÓMO QUEDA LA APP AL QUITAR UN BANCO. Pura, para que la prueba ejecute esto y no una copia del `set`
   de Mis bancos (`remove`, 10). `elige` = lo que contestó allí: "keep" o "stop". */
function trasQuitarBanco(s, name, elige){
  const ent=entFromAspsp(name), nm=String(name||"").toLowerCase();
  const deOtro=function(x){ return String((x&&x.aspsp)||"").toLowerCase()!==nm; };
  let next=s;
  const ob=(s.obAccounts||[]).filter(deOtro);
  if(ob.length!==(s.obAccounts||[]).length) next=Object.assign({},next,{obAccounts:ob});
  // Y lo que faltaba por leer de él: sin conexión no va a llegar, y se seguiría echando en falta.
  const faltan=(s.obSinSaldo||[]).filter(deOtro);
  if(faltan.length!==(s.obSinSaldo||[]).length) next=Object.assign({},next,{obSinSaldo:faltan});
  /* ⚠ Y LAS CUENTAS PROMOCIONADAS. Esto solo purgaba `obAccounts`, pero una cuenta que se
     promocionó para darle un rol (`promoteObAccount`) vive en `state.accounts` con su
     `bankIban`. Al quitar el banco se quedaba en Cartera → Tus cuentas tan pancha, con la
     chapita «del banco» y el último saldo congelado. Él lo vio con CaixaBank: «se me
     ocurre ir a cartera para ver si ya no estaba el banco quitado y adivina, estaba».

     La primera versión de esto (4.19.63) le quitaba solo el `bankIban` y dejaba la cuenta,
     por no borrar nada automáticamente. Se lo enseñé y decidió lo contrario, que es lo que
     hay ahora: **«si quito un banco, se va fuera, y ya con las decisiones lógicamente que
     me dejaste»**. Tiene sentido: si quitas el banco, esa cuenta ya no es tuya en la app.

     LO QUE SIGUE SIN BORRARSE, Y NO SE NEGOCIA: sus MOVIMIENTOS. Se quedan enteros en
     `expenses` con su banco, así que reconectar lo deja como estaba y el histórico no se
     pierde. Por borrados automáticos ya perdió movimientos una vez ([[tr-duplicados-saga]]).
     Qué hacen esos movimientos con el presupuesto es justo lo que se le acaba de preguntar
     en `remove` (`keep` / `stop`). */
  if(ent){
    const accs=(next.accounts||[]);
    const quedan=accs.filter(function(a){ return !cuentaDeBancoQuitado(a, ent); });
    // Si se va la que cargaba el neto del banco, la hermana a mano lo hereda sin cambiar de saldo (238).
    if(quedan.length!==accs.length) next=conservaNetoDeBanco(next, Object.assign({},next,{accounts:quedan}));
  }
  /* Solo si lo ha pedido, y solo sacándolo de la lista de gasto diario: los gastos siguen
     enteros en `expenses` con su banco, así que volver a conectarlo lo deja como estaba. */
  if(elige==="stop" && ent){
    const eb=(((next.settings||{}).expenseBanks)||[]).filter(function(e){ return e!==ent; });
    next=Object.assign({},next,{settings:Object.assign({},next.settings||{},{expenseBanks:eb})});
  }
  /* El disconnect ya borró la fila en la nube; sin esto el banner de Cartera (y el
     silencio del «✓ al día») siguen con el `pending` viejo hasta el próximo sync. */
  const bi=dropBankIssue(next.bankIssues, name);
  if(bi!==next.bankIssues) next=Object.assign({},next,{bankIssues:bi});
  /* Las cuentas que quitó en la ficha (`hideBankAccount`) se olvidan con el banco: si lo
     vuelve a conectar es para verlas, y seguirían escondidas sin que nada lo dijera. */
  const ocultas=((next.settings||{}).obHidden)||[];
  if(ent && ocultas.some(function(h){ return h && h.ent===ent; }))
    next=Object.assign({},next,{settings:Object.assign({},next.settings,{obHidden:ocultas.filter(function(h){ return !(h && h.ent===ent); })})});
  return next;
}

/* Rellena el CONCEPTO de los gastos que YA estaban apuntados, usando lo que acaba de traer el
   banco (2026-07-24). Sin esto, el concepto solo saldría en lo nuevo y el histórico de siempre
   —justo el que hay que consultar— seguiría mudo.
   Reglas: solo rellena huecos (nunca pisa un concepto que ya hay) y NUNCA toca los que el usuario
   escribió a mano (noteEdited). Devuelve el MISMO array si no hay nada que cambiar, para no
   provocar un render de más. */
function enrichNotesFromBankTx(expenses, txs, ret){
  expenses=obReconcilePending(expenses,txs,null,ret).expenses;
  if(!expenses || !expenses.length || !txs || !txs.length) return expenses;
  const byExt={}, byKey={};
  const kOf=function(d,a,m){ return String(d).slice(0,10)+"|"+Math.abs(Number(a)||0).toFixed(2)+"|"+String(m||"").toLowerCase(); };
  txs.forEach(function(tx){
    const n=String(tx&&tx.note||"").trim();
    if(!n) return;
    if(tx.id) byExt[obReferenceKey("",tx.id,tx.amount)]=n;
    // Varios apuntes iguales del día con conceptos DISTINTOS (12/10/2026): la clave no dice cuál es
    // de cuál, y el último en pasar le colgaba su concepto a cualquier igual sin nota. Si no son
    // unánimes, por clave no se rellena nada; el que entra nuevo ya trae el suyo del importador.
    const k=kOf(tx.date,tx.amount,tx.merchant);
    byKey[k]=(k in byKey && byKey[k]!==n) ? "" : n;
  });
  let touched=false;
  const out=expenses.map(function(e){
    if(!e || e.noteEdited || (e.note&&String(e.note).trim())) return e;
    const raw=(e.extId&&byExt[obReferenceKey("",e.extId,e.amount)]) || byKey[kOf(e.date,e.amount,e.merchant)];
    if(!raw) return e;
    const nt=cleanNote(raw, e.merchant);
    if(!nt) return e;
    touched=true;
    return Object.assign({},e,{note:nt});
  });
  return touched? out : expenses;
}
/* La cuenta de origen de lo que YA estaba apuntado (14/10/2026). Cada sincronización vuelve a leer
   el mes en curso con su cuenta, así que los movimientos de antes de guardarla la recuperan solos
   en cuanto el banco los repite: por id del banco, o por día, importe y nombre del banco siempre
   que no haya dos cuentas con ese mismo apunte. Lo que el banco ya no devuelve se queda sin
   cuenta. Sin cambios, el MISMO array: no se reescribe el histórico (AGENTS §7 bis). */
function tagObAccountsFromBankTx(expenses, txs){
  if(!expenses || !expenses.length || !txs || !txs.length) return expenses;
  const byExt={}, byKey={};
  const kOf=function(ent,d,a,m){ return ent+"|"+String(d).slice(0,10)+"|"+Number(a||0).toFixed(2)+"|"+String(m||""); };
  txs.forEach(function(tx){
    if(!tx || !tx.acc || !tx.ent) return;
    if(tx.id) byExt[obReferenceKey(tx.ent,tx.id,tx.amount)]=tx.acc;
    const k=kOf(tx.ent,tx.date,tx.amount,tx.merchant);
    byKey[k]=(k in byKey && byKey[k]!==tx.acc) ? "" : tx.acc;
  });
  let touched=false;
  const out=expenses.map(function(e){
    if(!e || e.obAcc || (e.source!=="ob" && e.source!=="ob-hist")) return e;
    const bank=expenseBankOf(e)||e.ent||"";
    const acc=(e.extId&&byExt[obReferenceKey(bank,e.extId,e.amount)]) || byKey[kOf(bank,diaDeGasto(e),e.amount,e.obName!=null?e.obName:e.merchant)];
    if(!acc) return e;
    touched=true;
    return Object.assign({},e,{obAcc:acc});
  });
  return touched? out : expenses;
}

// Selector compacto de meses (1-12) para gastos no mensuales.
function MonthPicker({selected, onToggle}){
  const sel=selected||[];
  return React.createElement("div",{className:"month-picker"},
    MONTHS_ES.map((lbl,i)=>{
      const m=i+1, on=sel.indexOf(m)>=0;
      return React.createElement("button",{key:m,type:"button",className:"mchip"+(on?" on":""),
        onClick:(ev)=>{ ev.stopPropagation(); onToggle(m); }}, monthShort(i));
    })
  );
}

/* «A plazos» y el colchón de cada cuenta, dentro de «¿Te llega?» › «¿Y si gasto…?» (LlegaSheet). Era la
   tarjeta «¿Me lo puedo permitir?» de Tus recibos; el dueño la quitó por repetir lo que ya dice la hoja
   (11/11/2026), pero estas dos cosas la hoja no las tenía y se quedan aquí.
   El punto más bajo de cada banco llega ya hecho (`bancos`, de `planRecibosBancos` con lo que sale este
   mes restado: el importe, o solo la entrada si va a plazos). No se recorre el mes otra vez: con su
   propio recorrido salían dos cifras del mismo dinero en la misma hoja. */
/* La deuda que crea «A plazos»: la 1.ª cuota cae el mes que viene, el mismo día de hoy, como dice la
   hoja («este mes solo sale la entrada»). Con el ancla en este mes y el día de hoy, `debtPaidCount` la
   daba por pagada al nacer: 1.100 € de 1.200 el día de la compra, una cuota en «Ya pagados» sin ningún
   cobro y el final un mes antes de lo que decía la hoja (revisión de dinero 229, P1-1). Con el ancla en
   el mes siguiente no hay nada pagado hasta entonces. `meses` ya viene validado (2-120); si no, null. */
function deudaAPlazos(amt, dw, meses, bank, day, name){
  const financed=+((amt-dw).toFixed(2));
  if(!(meses>=2&&meses<=120)||!(financed>0)) return null;
  const quota=+((financed/meses).toFixed(2));
  const it={ id:uid(), ent:"familia", name:String(name||"").trim()||t("db_newdebt"), value:financed, original:financed,
    monthly:quota, amort:quota, months:meses, asOf:ymNow()+1, account:bank, day:day, note:t("db_addedmanual") };
  it.startMonth=it.asOf;
  it.startDay=netWorthDay(); // La compra nace hoy; el día de cargo no es su fecha de alta.
  if(dw>0) it.downPayment=dw;
  return it;
}
function AffordSim({state, set, totals, bancos, bank, amt, dw, meses, plazos}){
  const accounts=(state.accounts||[]);
  // La deuda recién creada, para poder deshacerla; cambiar la compra la olvida (la deuda se queda).
  const [hecha,setHecha]=useState(null);
  useEffect(function(){ setHecha(null); },[amt,dw,meses,bank,plazos]);
  const floorOf=function(ent){ const a=accounts.find(function(x){ return x.ent===ent; }); return (a&&a.floor>0)?a.floor:0; };
  /* Con el lector de importes de la casa: `replace(',','.')` dejaba «1.000,50» en 1 €. Vacío o 0 quitan el
     colchón; lo que no es un importe no toca nada (revisión 229, P2-4). */
  const setFloor=function(ent,v){
    const txt=String(v).trim(), n=txt===""?0:reservaImporteDe(txt);
    if(n==null) return;
    set(function(s){ return Object.assign({},s,{accounts:(s.accounts||[]).map(function(a){ return a.ent===ent?Object.assign({},a,{floor:n>0?n:undefined}):a; })}); });
  };
  const editFloor=function(ent){
    askText({title:tf("af_floor",{bank:entOf(ent).label}), ph:t("af_floor_ph"), value:floorOf(ent)||"", ok:t("save")})
      .then(function(raw){ if(raw==null) return; setFloor(ent,raw); });
  };
  // `meses` llega validado (2-120) o null: sin un plazo válido no hay cuota ni se puede crear (revisión 229, P2-2).
  const nM=meses;
  const quota=plazos&&nM ? +(((amt-dw)/nM).toFixed(2)) : 0;
  // ¿Te cabe la cuota CADA MES? margen libre = nómina − fijos − presupuesto variable.
  const incomeM=(state.flows||[]).reduce(function(a,f){ return a+((f&&f.kind==="income"&&!f.once&&!f.hogar)?(f.amount||0):0); },0);
  /* Lo fijo de cada mes es la cifra de «Se te van cada mes» de Tus recibos (`billsHeroTotal`): con
     `totals.fijosMensual` un pausado seguía contando y salían dos cifras de lo mismo (revisión 218, P2-a). */
  const fijosM=billsHeroTotal(state,totals,totals.curMonth,totals.curYear);
  const freeM=incomeM-fijosM-(state.budget||0);
  const quotaVerdict = !plazos||quota<=0 ? null
    : incomeM<=0 ? "none"
    : quota>freeM ? "no" : (quota>freeM*0.5 ? "tight" : "ok");
  // La última cuota: la primera cae el mes que viene (`deudaAPlazos`), así que la n-ésima es hoy + n meses.
  const endLbl=nM?(function(){ const d0=new Date(); d0.setDate(1); d0.setMonth(d0.getMonth()+nM); return monthShort(d0.getMonth())+" "+d0.getFullYear(); })():"";
  const createDebt=function(name){
    if(!(quota>0)) return;
    const it=deudaAPlazos(amt,dw,nM,bank,totals.today,name);
    if(!it) return;
    set(function(s){ return Object.assign({},s,{debts:(s.debts||[]).concat([it])}); });
    setHecha(it.id);
  };
  // El nombre se pide al crear: cancelar la pregunta no crea nada.
  const crear=function(){
    askText({title:t("pr6_plazos_que"), ph:t("db_newdebt"), ok:t("pr6_crear_deuda"), mode:"text"})
      .then(function(raw){ if(raw==null) return; createDebt(raw); });
  };
  /* Deshacer quita SOLO la deuda que se acaba de crear, por su id, con el borrado de deudas de siempre
     (`planSyncDeleteDebt`): deja la lápida para que otro móvil no la resucite y no toca nada si ya no
     está o ya tiene cuotas enlazadas en Gastos (revisión 229, P2-1). */
  const deshacer=function(){
    const id=hecha; setHecha(null);
    set(function(s){ return planSyncDeleteDebt(s,id); });
  };
  const fila=function(k,lbl,val,cls){ return React.createElement("div",{className:"pr6-ll-row",key:k},React.createElement("span",null,lbl),React.createElement("span",{className:"num"+(cls?" "+cls:"")},val)); };
  const conSaldo=(bancos||[]).filter(function(b){ return b.known; });
  const verTxt={ok:tf("af_fin_margin_ok",{x:eur0(freeM-quota)}), tight:tf("af_fin_margin_tight",{x:eur0(freeM)}), no:tf("af_fin_margin_no",{x:eur0(Math.max(0,freeM))}), none:t("af_fin_margin_none")};
  const abre=amt>0, abrePlazos=abre&&plazos&&amt-dw>0.005;
  return React.createElement("div",{className:"pr6-ll-af","data-sin-teclado":"","data-testid":"afford-sim"},
    React.createElement("div",{className:"pr6-fold"+(abrePlazos?" open":"")},
      React.createElement("div",Object.assign({className:"pr6-fold-in pr6-ll-plz","data-testid":"llega-plazos"},abrePlazos?null:{"aria-hidden":"true",inert:""}),
        nM?fila("cuota",tf("pr6_cuota_hasta",{d:endLbl}),tf("pr6_al_mes",{x:eur(quota)})):fila("cuota",t("pr6_meses_min"),"—"),
        quotaVerdict&&React.createElement("span",{className:"pr6-ll-wt"+(quotaVerdict==="ok"?" ok":quotaVerdict==="no"?" no":""),"data-verdict":quotaVerdict}, verTxt[quotaVerdict]),
        hecha
          ? React.createElement("div",{className:"pr6-ll-row","data-testid":"plazos-creada"},
              React.createElement("span",null, t("af_fin_created")),
              React.createElement("button",{type:"button",className:"pr6-btn pr6-ll-undo","data-act":"plazos-deshacer",onClick:deshacer}, t("f_undo")))
          : React.createElement("button",{type:"button",className:"pr6-cta","data-act":"plazos-crear",disabled:!(abrePlazos&&quota>0),onClick:crear}, tf("af_fin_create",{x:eur(quota)})))),
    React.createElement("div",{className:"pr6-fold"+(abre&&conSaldo.length?" open":"")},
      React.createElement("div",Object.assign({className:"pr6-fold-in pr6-ll-col","data-testid":"llega-colchon"},abre?null:{"aria-hidden":"true",inert:""}),
        React.createElement("span",{className:"pr6-lbl"}, t("pr6_colchon")),
        conSaldo.map(function(b){
          // Lo que queda por encima del colchón mínimo de esa cuenta en su punto más bajo (sin colchón, el mínimo tal cual).
          const floor=floorOf(b.bank), left=b.min-floor, neg=left<-0.005;
          return React.createElement("button",{type:"button",className:"pr6-ll-row pr6-ll-in",key:b.bank,"data-bank":b.bank,onClick:function(){ editFloor(b.bank); }},
            React.createElement("span",null, floor>0?tf("pr6_colchon_de",{bank:entOf(b.bank).label,x:eur0(floor)}):entOf(b.bank).label),
            React.createElement("span",{className:"num "+(neg?"neg":"pos")}, (neg?"− ":"")+eur(Math.abs(left))));
        }))));
}

/* Helpers puros para §2 variante A (Gestionar → Tus recibos). Los usa el hub en `14`. No tocan UI. */
function fixedMonthlyOf(e){
  if(!e) return 0;
  if(hasSchedule(e)){
    // El primer cobro de cada mes es el que usa el calendario; no sumar copias ni meses imposibles.
    const seen=new Set();
    return e.schedule.reduce(function(a,x){
      if(!Number.isInteger(x.m)||x.m<1||x.m>12||seen.has(x.m)) return a;
      seen.add(x.m); return a+(Number(x.amt)||0);
    },0)/12;
  }
  const base=(Number(e.amount)||0)*(FREQ_M[e.freq]||1);
  // Meses marcados a mano: cuenta los cobros que hace el calendario, no los de la frecuencia. Un
  // trimestral con 3 meses se cobra 3 veces y salía como 4 (30 € al mes en vez de 22,50 — FIN-20).
  // El anual ya reparte su importe entre sus meses y la semana no va por meses: esos, como antes.
  // Con tantos cobros como los de por defecto se deja `base` para no mover ni un bit.
  if(!(e.months&&e.months.length)||e.freq==="año"||e.freq==="anual"||e.freq==="semana") return base;
  const n=fixedChargeMonths(e).length;
  return n===fixedChargeMonths({freq:e.freq}).length?base:(Number(e.amount)||0)*n/12;
}
// Meses (1-12) en que el calendario cobra de verdad: sin repetidos ni meses imposibles.
function fixedChargeMonths(e){
  const out=[]; for(let m=1;m<=12;m++) if(occursIn(e,m)) out.push(m); return out;
}
/* La vista previa del alta cuenta lo mismo que cobrará el calendario con el recibo tal y como se
   va a guardar: cuánto cada vez, en qué meses y el total del año. Antes multiplicaba el importe por
   los meses también en un anual, que lo reparte, y prometía el doble de lo que se cobra (FIN-21). */
function fixedAddPreview(it){
  const x=eur(fixedMonthlyOf(it));
  if(it.freq==="mes"&&!(it.months&&it.months.length)) return tf("gb_preview_m",{x:x});
  const ms=fixedChargeMonths(it);
  if(!ms.length) return tf("gb_preview_nomonth",{x:x,total:eur(Number(it.amount)||0)});
  const total=ms.reduce(function(a,m){ return a+occAmountIn(it,m); },0);
  return tf("gb_preview_each",{each:eur(occAmountIn(it,ms[0])),months:ms.map(function(m){ return monthShort(m-1); }).join(", "),total:eur(total),x:x});
}
/* ¿Está en pausa un recibo para «Se te van cada mes» de Tus recibos? Lo mismo que enseña la fila
   («pausado hasta feb»): pausa con vuelta por delante, aunque empiece el mes que viene porque este
   ya se pagó. Decisión del dueño (10/11/2026, P2-9): un pausado NO suma en esa cifra al mes (al año
   solo faltan los cobros de la pausa: `billsAnualDe`); se sigue viendo en la lista, atenuado. Lo que queda por pagar ESTE mes no usa esto, sino
   `fixedPausedIn` del mes concreto (un pagado que se pausa desde el que viene sigue pagado).
   Es `fixedPausedIn` de este mes o del siguiente, no otra regla: solo mirar `pausedUntil` dejaba
   fuera ya un recibo con la pausa programada para dentro de varios meses (revisión 218, P2-c). */
function billsPausado(e, curMonth, curYear){
  return fixedPausedIn(e,curYear,curMonth)||fixedPausedIn(e,curYear+(curMonth===12?1:0),curMonth%12+1);
}
/* Lo que se paga de verdad de un recibo en los doce meses que empiezan en este: su media ×12 menos
   los cobros que caen dentro de la pausa o antes del mes en que acaba la prueba gratis
   (`fixedSinCobroIn`): esos meses no se cobran. Antes un pausado salía del año entero: un alquiler
   pausado solo este mes quitaba doce alquileres, y un anual pausado hasta enero no contaba aunque
   se cobre en marzo (revisión 218, P2-b). Se resta con el calendario de siempre (sin `soloMes`),
   el mismo que sale en la media, para que sin pausa sea exactamente la media ×12. Lo que no tiene
   calendario quita su media por cada mes pausado: la semana, que no va por meses, un anual sin mes
   asignado (no se sabe cuándo cae) y un recibo sin frecuencia, que la media cuenta como mensual.
   Sin eso, esos dos últimos seguían sumando el año entero estando en pausa (revisión 219). */
function billsAnualDe(e, curMonth, curYear, state){
  let x=fixedMonthlyOf(e)*12;
  const sinCalendario=e.freq==="semana"||!chargeMonths(e).length;
  for(let i=0;i<12;i++){
    const m=(curMonth-1+i)%12+1, y=curYear+Math.floor((curMonth-1+i)/12);
    // Si este mes se cobró igual (banco o marca a mano), es un pago de verdad y se queda, como en la
    // vista del mes (`fixedEnPausa`); los meses que vienen aún no pueden estar pagados (revisión 221, P2-3).
    if(fixedSinCobroIn(e,y,m)&&!(i===0&&state&&!fixedEnPausa(state,e,y,m,billsHoyDe(y,m)))) x-=sinCalendario?fixedMonthlyOf(e):(occursIn(e,m)?occAmountIn(e,m):0);
  }
  return Math.round(Math.max(0,x)*100)/100;
}
/* «Lo descuento» de una deuda sin lo que viene de recibos en pausa (`enPausa(e)`): el recibo pausado
   no suma en «Se te van» y su parte dentro de la cuota tampoco (revisión 219, P2-5). Es
   `deudaDescuentoBase` sobre los recibos que no están en pausa, no otra cuenta. */
function billsDescuentoSin(state, d, enPausa){
  return deudaDescuentoBase(Object.assign({},state,{fixed:(state.fixed||[]).filter(function(e){ return !enPausa(e); })}),d);
}
/* Cuotas de una deuda que caen en los doce meses que empiezan en este: una financiación acaba con su
   plazo y una sin plazo cuando su saldo llega a cero. Al año contaba ×12 aunque quedasen tres
   (revisión 219, P2-1). */
function billsCuotasEnAno(d, curMonth, curYear){
  const cur=curYear*12+curMonth-1, anchor=(typeof d.asOf==="number")?d.asOf:cur;
  if(d.months!=null) return Math.min(12,Math.max(0,anchor+d.months-cur));
  const a=debtAmort(d);
  // Con interés, las cuotas del cuadro: hacen falta más que dividiendo el saldo entre la cuota.
  if(debtTipoMes(d)>0){ const n=debtCuotasPara(d,debtBalance(d)); return n==null?12:Math.min(12,n); }
  // En céntimos (`cuotasQueQuedan`), como el resto de cuentas de cuotas: el `-1e-9` en euros era un parche.
  // Bajada de menos de medio céntimo: no hay fin que contar y sigue cobrando todo el año, como `debtLeftInfo` (rev. 237 R2).
  return Math.round(a*100)>0?Math.min(12,cuotasQueQuedan(debtBalance(d),a)):12;
}
// Día de referencia para mirar si un mes ya está pagado: hoy si es el mes en curso; si no, su último día.
function billsHoyDe(y, m){ return fixedHoyDe(y,m); }
/* Lo que se paga de una deuda en esos doce meses: cada cuota con lo que se le descuenta ese mes, y
   el pago final (`balloon`) si cae dentro (revisión 221, P2-2: un coche con tres cuotas y 4.000 € al
   final sumaba 600 € al año). */
function billsCuotaAnualDe(state, d, curMonth, curYear){
  let x=0;
  for(let i=0;i<billsCuotasEnAno(d,curMonth,curYear);i++){
    const m=(curMonth-1+i)%12+1, y=curYear+Math.floor((curMonth-1+i)/12);
    x+=debtCuotaIn(d,y,m)+debtBalloonIn(d,y,m)+billsDescuentoSin(state,d,function(e){ return fixedSinCobroIn(e,y,m); });
  }
  return Math.round(x*100)/100;
}
function billsHeroTotal(state, totals, curMonth, curYear){
  /* Misma cifra que Plan › Recibos / totals.fijosMensual (los dos suman `fixedMonthlyOf`). Más
     lo que se paga de una deuda dentro de un recibo compartido («Lo descuento»): es tuyo y ni la
     cuota ni tu parte del recibo lo cuentan. Se suma aquí y no en `totals` para no mover la cifra
     que publica el Hogar (13), que es otra conversación. Sin los pausados (`billsPausado`). */
  if(curMonth==null||curYear==null){ const d=new Date(); curMonth=d.getMonth()+1; curYear=d.getFullYear(); }
  const enPausa=function(e){ return billsPausado(e,curMonth,curYear); };
  const desc=(state.debts||[]).reduce(function(a,d){ return a+(debtCuentaEnMes(d,curYear,curMonth)?billsDescuentoSin(state,d,enPausa):0); },0);
  const pausado=(state.fixed||[]).reduce(function(a,e){ return a+(billsPausado(e,curMonth,curYear)?fixedMonthlyOf(e):0); },0);
  if(totals&&Number.isFinite(totals.fijosMensual)) return totals.fijosMensual-pausado+desc;
  const serv=(state.fixed||[]).reduce(function(a,e){ return a+(billsPausado(e,curMonth,curYear)?0:fixedMonthlyOf(e)); },0);
  const cuotas=(state.debts||[]).reduce(function(a,d){ return a+(debtCuentaEnMes(d,curYear,curMonth)?debtCuotaIn(d,curYear,curMonth):0); },0);
  return serv+cuotas+desc;
}
function billsGroupRows(state, group, curMonth, curYear){
  if(group==="serv"){
    return (state.fixed||[]).slice().sort(function(a,b){ return fixedMonthlyOf(b)-fixedMonthlyOf(a); })
      .map(function(e){ return {kind:"fixed",id:e.id,item:e,name:e.name,monthly:fixedMonthlyOf(e),anual:billsAnualDe(e,curMonth,curYear,state),bank:accOf(e),paused:billsPausado(e,curMonth,curYear)}; });
  }
  if(group==="debt"){
    return (state.debts||[]).filter(function(d){ return debtCuentaEnMes(d,curYear,curMonth); })
      .map(function(d){ const desc=billsDescuentoSin(state,d,function(e){ return billsPausado(e,curMonth,curYear); }),q=debtCuotaIn(d,curYear,curMonth);
        return {kind:"debt",id:d.id,item:d,name:d.name,monthly:desc>0?Math.round((q+desc)*100)/100:q,anual:billsCuotaAnualDe(state,d,curMonth,curYear),cash:q,descuento:desc,bank:d.account||"sabadell",locked:true}; });
  }
  if(group==="in"){
    return (state.flows||[]).filter(function(f){ return !flowOncePast(f,curYear,curMonth); })
      .map(function(f){
        const inc=f.kind==="income";
        return {kind:"flow",id:f.id,item:f,name:f.name,monthly:inc?flowImporteProximo(state,f):-(f.amount||0),bank:inc?(f.to||"sabadell"):(f.from||"sabadell"),income:inc};
      });
  }
  /* «De una sola vez» de Tus recibos enseña también los que vienen (SPEC §3: «no se repiten»), no
     solo los de este mes; los ya pasados no. Ninguno entra en lo que «se te va cada mes». */
  const ym=curYear*12+curMonth;
  const once=group==="prox"
    ? (state.oneoffs||[]).filter(function(o){ return o&&(Number(o.year)*12+Number(o.month))>=ym; })
        .sort(function(a,b){ return (a.year*12+a.month)-(b.year*12+b.month)||(cleanDay(a.day)||0)-(cleanDay(b.day)||0); })
    : (state.oneoffs||[]).filter(function(o){ return oneoffOccurs(o,curYear,curMonth); });
  return once.map(function(o){ return {kind:"oneoff",id:o.id,item:o,name:o.name,monthly:o.amount||0,bank:o.account||"sabadell",once:true}; });
}
/* Avisos de solapes de Tus recibos (SPEC §3): dos o más servicios DISTINTOS de música, o de series,
   entre tus recibos. Solo nombres que no admiten duda: «Prime» a secas o «Movistar» pueden ser
   envíos o el teléfono, y «Max» cualquier cosa; esos no cuentan. Mejor callar un solape que
   inventarlo. `mensual` es lo que se te va al mes por esos recibos (tu parte, `fixedMonthlyOf`). */
const RECIBO_SOLAPES=[
  {tipo:"musica",servicios:[["spotify",/spotify/],["youtube",/youtube\s*(premium|music)/],["apple-music",/apple\s*music/],["amazon-music",/amazon\s*music/],["tidal",/\btidal\b/],["deezer",/deezer/]]},
  {tipo:"series",servicios:[["netflix",/netflix/],["disney",/disney/],["hbo",/\bhbo\b/],["prime-video",/prime\s*video/],["filmin",/filmin/],["skyshowtime",/skyshowtime/],["apple-tv",/apple\s*tv/],["atresplayer",/atresplayer/]]}
];
function recibosSolapes(state){
  const out=[];
  RECIBO_SOLAPES.forEach(function(g){
    const vistos={}, recibos=[];
    (state.fixed||[]).forEach(function(e){
      const n=String((e&&e.name)||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
      const s=g.servicios.find(function(x){ return x[1].test(n); });
      if(!s) return;
      vistos[s[0]]=1; recibos.push(e);
    });
    if(Object.keys(vistos).length<2) return;
    const c=recibos.reduce(function(a,e){ return a+Math.round(fixedMonthlyOf(e)*100); },0);
    out.push({tipo:g.tipo, key:g.tipo+":"+recibos.map(function(e){ return e.id; }).sort().join(","),
      nombres:recibos.map(function(e){ return e.name; }), mensual:c/100});
  });
  return out;
}
function fixedPaymentDerivedDay(s,status){
  const proof=status.proof;
  const bankExpense=proof&&proof.kind==="expense"&&(fixedPaymentExpenses(s,diaMadrid(proof.date).slice(0,7)).identity.get(proof.identity)||[]).some(function(x){return x.source==="ob"||x.source==="ob-hist";});
  return status.bankTx?recDay(fixedPaymentBookDate(s,fixedPaymentBookRecord(status.bankTx))):proof&&(proof.kind==="book"||bankExpense)&&recDay(proof.kind==="book"?fixedPaymentBookDate(s,proof):proof.date);
}
function planSyncDerived(s,prev){
  const no=s.reciboNo===prev.reciboNo?[]:(s.reciboNo||[]).filter(function(k){return (prev.reciboNo||[]).indexOf(k)<0;});
  if(s.fixed===prev.fixed&&!no.length)return s;
  // El día de Madrid, el del cargo (`fixedMesCargo`): con el del móvil, dos aparatos en husos distintos se quitaban la marca al
  // sincronizar, y en Canarias o Nueva York el pagado de la noche del 1 se quedaba sin ella (24/12/2026).
  const d=+new Date(),hoy=madridYmdParts(d),y=hoy.y,m=hoy.m,today=hoy.d,ym=y*12+m;
  // El saldo pintado sí va por el día del móvil. Si aún no ha llegado al del cargo, la marca no se compensa en `value`: al
  // llegar lo restaría igual y quedaba el importe de más, también en el otro aparato.
  const movil=new Date(d),mY=movil.getFullYear(),mM=movil.getMonth()+1,mD=movil.getDate(),fuera=dayKey(movil)!==bankAutoDia(d),antes=new Map();
  const prior=new Map((prev.fixed||[]).map(function(e){return [e.id,e];})),base=(s._planSync||{}).base,nube=new Map((base&&base.fixed||[]).map(function(e){return [e.id,e];})),sueltos=new Set();
  const valor=function(x,e){const a=cuentaDelNetoDeBanco(x.accounts,accOf(e));return a?a.value:null;};
  const clean=(s.fixed||[]).map(function(e){
    const old=prior.get(e.id);
    // El otro móvil dijo «no es este recibo» y la marca que quedaba aquí salió de ese cargo: se va con él. Sus saldos ya vienen sin contarla.
    const vetos=no.some(function(k){return k.indexOf(e.id+"|")===0;});
    if(old===e&&!vetos)return e;
    const cargo=old&&e.paidYm>=ym-1&&old.paidYm===e.paidYm&&old.paidDay===e.paidDay?marcaDeCargo(prev,old):null,prueba=function(x){return (x.paymentProofs||{})[ym];};
    if(cargo&&(vetos&&reciboVetado(s,e.id,cargo)||e.paidYm===ym&&prueba(old)&&!prueba(e))){
      sueltos.add(e.id);antes.set(e.id,e);
      const n=Object.assign({},e);delete n.paidYm;delete n.paidDay;return n;
    }
    if(old===e)return e;
    // Sin extracto no sabemos que haya dejado de pagarse: conservar la marca offline.
    // Una prueba ligada a otro importe/cuenta sí invalida su fecha derivada.
    if(!e.paymentProofs||!e.paymentProofs[ym]&&!fixedPaymentCorrida(s,e,ym-1)||fixedPaymentProof(s,e,y,m,today))return e;
    const n=Object.assign({},e);delete n.paidYm;delete n.paidDay;return n;
  });
  const state=Object.assign({},s,{fixed:clean}),rec=reconcileBank(state,y,m,today);
  const rows=clean.map(function(e){
    if(prior.get(e.id)===e)return e;
    const pd=fixedPaymentDerivedDay(state,fixedPaymentState(state,e,y,m,today));
    let next=e;
    if(pd){
      next=Object.assign({},e,{paidYm:ym,paidDay:pd});
      if(fuera&&(mY*12+mM!==ym||!fixedPaymentDerivedDay(state,fixedPaymentState(state,e,mY,mM,mD))))antes.set(e.id,e);
    } else if(!sueltos.has(e.id)){
      /* «Aún no cobrado» se compensa UNA vez. Si ya lo esperaba este móvil o el otro y nadie ha tocado el saldo desde entonces, volver a
         ponerlo no resta nada; y si el recibo sigue igual, se repone aunque la lectura ya no sea de ahora: quien lo quitó no lo devolvió
         al saldo (cambiar 650 por 675 en un móvil dejaba 3.000 donde había 4.350, 24/12/2026). */
      const old=prior.get(e.id),ya=[valor(prev,e)===valor(s,e)&&old,nube.get(e.id)].filter(function(f){return f&&f.wait===ym&&accOf(f)===accOf(e);});
      const igual=e.wait!==ym&&e.paidYm!==ym&&dayIn(e,m,y)!=null&&dayIn(e,m,y)<=today&&ya.some(function(f){return dayIn(f,m,y)===dayIn(e,m,y);});
      if(ya.length)antes.set(e.id,e);
      const bs=Number(state.lastBankSync)||0,age=d-bs;
      if(igual||dayIn(e,m,y)!=null&&dayIn(e,m,y)<=today&&+new Date(y,m-1,dayIn(e,m,y))<=d&&rec.covered[e.id]&&bs>0&&age>=0&&age<=1800000&&bankAutoDia(bs)===bankAutoDia(d))next=Object.assign({},e,{wait:ym});
    }
    const old=prior.get(e.id);
    return goalSyncEqual(old,next)?old:next;
  });
  const fixed=goalSyncEqual(rows,prev.fixed)?prev.fixed:goalSyncEqual(rows,s.fixed)?s.fixed:rows;
  // El pull ya eligió las cuentas entrantes: comparar con prev desharía sus cambios
  // legítimos de saldo. Sólo compensamos lo que estas marcas derivadas acaban de mover.
  if(fixed===s.fixed)return s;
  const con=conSaldoMostrado(s,Object.assign({},s,{fixed:antes.size?fixed.map(function(e){ return antes.get(e.id)||e; }):fixed}));
  return antes.size?Object.assign({},con,{fixed:fixed}):con;
}
function patchFixedById(set, id, p){
  set(function(s){
    const d=new Date(),hoy=madridYmdParts(+d),y=hoy.y,m=hoy.m,today=hoy.d;
    let it=null,previous=null,pagadoPersistido=false;
    const fx=(s.fixed||[]).map(function(e){
      if(e.id!==id) return e;
      pagadoPersistido=!!fixedPaymentProof(s,e,y,m,today)||fixedPaymentPersistedDay(s,e,y,m,today)!=null;
      previous=Object.assign({},e);if(previous.freq==="mes"){delete previous.months;delete previous.schedule;}
      const n=Object.assign({},e,p);
      if(("day" in p)&&!p.day) delete n.day;
      // Un céntimo y un día son valores, no la representación que mande el formulario.
      if(pagadoPersistido&&Number(e.amount)>0&&Number(n.amount)>0&&isFinite(n.amount)&&Math.round(e.amount*100)===Math.round(n.amount*100)) n.amount=e.amount;
      if(pagadoPersistido&&cleanDay(e.day)&&cleanDay(e.day)===cleanDay(n.day)) n.day=e.day;
      if(n.freq==="mes"){ delete n.months; delete n.schedule; }
      // Convertir sólo la prueba válida ANTES del renombrado, en esta misma escritura.
      // Ni el arranque ni el sync rescatan vínculos ya rotos; tampoco cambia el cargo.
      if(p.name!==e.name&&("name" in p)&&n.id===e.id&&fixedPaymentUnique(s,e)){
        var proofs=null;
        Object.keys(e.paymentProofs||{}).forEach(function(ym){
          var m=(Number(ym)-1)%12+1,leido=Number(ym)+(fixedPaymentCorrida(s,e,Number(ym))?1:0),Y=Math.floor((leido-1)/12),M=leido-Y*12;
          var today=fixedHoyDe(Y,M);
          var q=e.paymentProofs[ym];
          if(!q||q.modelVersion!=null||!occursIn(n,m)||fixedPaymentContract(e,m)!==fixedPaymentContract(n,m)||!fixedPaymentProof(s,e,Y,M,today)) return;
          if(!proofs) proofs=Object.assign({},e.paymentProofs);
          proofs[ym]=fixedPaymentBind(q,e,m);
        });
        if(proofs) n.paymentProofs=proofs;
      }
      it=n; return n;
    });
    const n=Object.assign({},s,{fixed:fx});
    const contractChanged=["amount","bankAmount","account","freq","months","schedule"].some(function(k){return previous&&it&&!goalSyncEqual(previous[k],it[k]);});
    const cambio=previous&&it&&(cleanDay(previous.day)!==cleanDay(it.day)||cleanDay(dayIn(previous,m,y))!==cleanDay(dayIn(it,m,y))||Math.round(occAmountIn(previous,m,y)*100)!==Math.round(occAmountIn(it,m,y)*100));
    // El BOOK recién llegado conserva su confirmación previa; solo una prueba ya persistida
    // permite guardar lo mismo sin convertirla en una marca manual de saldo.
    if(it&&(("day" in p)||contractChanged)&&(!pagadoPersistido||contractChanged||cambio)){
      if(contractChanged){ delete it.paidYm; delete it.paidDay; }
      fixedMarcaTrasCambio(n,it,id,d,previous);
    }
    return n;
  });
}
/* La marca del mes tras mover el día o cambiar lo que se cobra. Muta `it` (ya dentro de `n`).
   Compartida con la hoja por pasos para que las dos ediciones decidan lo mismo. */
function fixedMarcaTrasCambio(n,it,id,d,previo){
  const hoy=madridYmdParts(+d),y=hoy.y,m=hoy.m,t=hoy.d;
  // Una prueba BOOK o un vínculo manual a un gasto del banco protegen la fecha.
  // La prueba expense sin fila local no demuestra su fuente; una notificación tampoco.
  const ym=y*12+m,rec=reconcileBank(n,y,m,t),pd=fixedPaymentDerivedDay(n,fixedPaymentState(n,it,y,m,t));
  if(pd){
    it.paidYm=ym;
    it.paidDay=pd;
    delete it.wait;
  } else if(it.wait===ym&&it.paidYm!==ym&&previo&&accOf(previo)===accOf(it)&&occursIn(it,m,y)&&dayIn(it,m,y)<=t&&dayIn(previo,m,y)===dayIn(it,m,y)){
    // Mismo día y mismo banco: guardarlo no dice que ya se haya cobrado, y quitar la espera restaría otra vez lo que ya se compensó
    // (4.350 -> 3.700 con la lectura de hace un rato o con el móvil aún en la víspera, 24/12/2026).
  } else {
    // Un movimiento antiguo del mes NO demuestra que el banco ya haya informado de hoy. Solo
    // una sync reciente y del mismo día (el de Madrid) puede negar el cobro (Pepegas, 01:06 del 25/9).
    const bs=Number(n.lastBankSync)||0,age=d-bs;
    if(it.paidYm!==ym && dayIn(it,m,y)<=t && +new Date(y,m-1,dayIn(it,m,y))<=+d && rec.covered[id] && bs>0&&age>=0&&age<=1800000&&bankAutoDia(bs)===bankAutoDia(+d)) it.wait=ym;
    else delete it.wait;
  }
}
/* Editar un recibo desde la hoja por pasos (SPEC §7, tanda 4). Pura; (y, m, today) = hoy.
   - «Solo este mes» (`scope:"mes"`): importe y día van a `soloMes[este mes]`; ni los meses de
     antes ni los de después cambian. El resto del parche (nombre, cuenta…) es del recibo.
   - «Desde ahora»: cambia el recibo, pero un mes ya pagado no se reescribe: los de atrás (y este,
     si ya se pagó) se quedan en `soloMes` con el importe y el día con que se cobraron. Así su
     cargo sigue casando con la misma tolerancia y «Ha subido», «Hace N meses» y «Este año» leen
     lo de siempre. Las pruebas de pago se atan al recibo nuevo (como al renombrar), con su importe
     real dentro.
   Con este mes ya pagado o sin cobro este mes, «Solo este mes» no tiene a qué aplicarse: va como
   «Desde ahora». */
const FIXED_SOLO_ATRAS=13;
function fixedEditarRecibo(s, id, patch, scope, y, m, today){
  const old=(s.fixed||[]).find(function(e){ return e.id===id; });
  if(!old) return s;
  const cur=y*12+m, antes=fixedPaymentState(s,old,y,m,today);
  const pagadoPersistido=!!antes.proof||fixedPaymentPersistedDay(s,old,y,m,today)!=null;
  const mes=scope==="mes"&&!antes.paid&&occursIn(old,m);
  const p=Object.assign({},patch);
  const solo={};
  // Lo de hace más de un año ya no lo lee nadie (avisos y «Este año» miran 12 meses atrás).
  Object.keys(old.soloMes||{}).forEach(function(k){ if(Number(k)>=cur-FIXED_SOLO_ATRAS) solo[k]=old.soloMes[k]; });
  const fin=function(ym){ const Y=Math.floor((ym-1)/12),M=ym-Y*12; return {Y:Y,M:M,T:ym===cur?today:new Date(Y,M,0).getDate()}; };
  if(mes){
    const o=Object.assign({},solo[cur]);
    // Lo tecleado es lo que se cobra ESE mes, también en un anual repartido (el resumen lo dice).
    if("amount" in p){ const a=Number(p.amount); if(isFinite(a)&&a>0) o.amt=a; delete p.amount; }
    if("day" in p){ const d=cleanDay(p.day); if(d) o.day=d; else delete o.day; delete p.day; }
    solo[cur]=o;
  }
  const n=Object.assign({},old,p);
  // `null` en el parche = quitar el campo (meses a mano, pagos, categoría, «cambia cada mes»).
  Object.keys(p).forEach(function(k){ if(p[k]==null) delete n[k]; });
  if("day" in p){ if(cleanDay(p.day)) n.day=cleanDay(p.day); else delete n.day; }
  // Conservar el valor anterior evita invalidar su prueba por una representación equivalente.
  if(pagadoPersistido&&Number(old.amount)>0&&Number(n.amount)>0&&isFinite(n.amount)&&Math.round(old.amount*100)===Math.round(n.amount*100)) n.amount=old.amount;
  if(pagadoPersistido&&cleanDay(old.day)&&cleanDay(old.day)===cleanDay(n.day)) n.day=old.day;
  if(n.freq==="mes"){ delete n.months; delete n.schedule; }
  if(mes){
    // Lo que coincide con el recibo no se guarda: «solo este mes» con la cifra de siempre es nada.
    const o=solo[cur];
    if(o.amt!=null&&Math.round(o.amt*100)===Math.round(occAmountIn(n,m)*100)) delete o.amt;
    if(o.day!=null&&o.day===dayIn(n,m)) delete o.day;
    if(!Object.keys(o).length) delete solo[cur];
  } else {
    // «Desde ahora» con este mes pendiente: lo nuevo manda también este mes, pero solo en lo que se
    // cambia. Renombrar o cambiar la cuenta no quita un «solo este mes» de importe o de día (rev. t4, B1).
    if(!antes.paid&&solo[cur]){
      const o=Object.assign({},solo[cur]);
      if("amount" in patch||"schedule" in patch||"freq" in patch||"months" in patch){ delete o.amt; delete o.reparto; }
      if("day" in patch||"schedule" in patch) delete o.day;
      if(o.amt==null&&o.day==null) delete solo[cur]; else solo[cur]=o;
    }
    for(let ym=cur-FIXED_SOLO_ATRAS+1; ym<=cur; ym++){
      const f=fin(ym);
      if(!occursIn(old,f.M,f.Y)) continue;
      if(ym===cur?!antes.paid:!fixedPaymentState(s,old,f.Y,f.M,f.T).paid) continue;
      const o=Object.assign({},solo[ym]), a=occAmountIn(old,f.M,f.Y), d=dayIn(old,f.M,f.Y);
      // Un mes pagado que el recibo nuevo ya no cobra se queda apuntado como suyo (rev. t4, R3).
      const habia=o.amt==null?repartoDelMes(s,old,f.Y,f.M,f.T):null;
      if(!occursIn(n,f.M)){ o.on=true; o.amt=a; if(d!=null) o.day=d; }
      else {
        if(Math.round(a*100)!==Math.round(occAmountIn(n,f.M)*100)) o.amt=a;
        if(d!=null&&d!==dayIn(n,f.M)) o.day=d;
      }
      // Con el mismo cobro del banco, el mes pagado guarda también con quién se repartió (rev. t5, B1).
      if(habia&&o.amt!=null&&Math.round(Number(old.bankAmount)*100)===Math.round(Number(n.bankAmount)*100)) o.reparto=goalSyncCopy(habia);
      if(Object.keys(o).length) solo[ym]=o;
    }
  }
  if(Object.keys(solo).length) n.soloMes=solo; else delete n.soloMes;
  // Pruebas: las que acreditaban un mes se atan al recibo nuevo si su contrato cambia.
  const proofs=old.paymentProofs||{}, nuevas={};
  let atadas=false;
  Object.keys(proofs).forEach(function(k){
    const K=Number(k), q=proofs[k], corrida=fixedPaymentCorrida(s,old,K);
    (corrida?[K+1]:[K,K-1]).some(function(ym){
      if(!(ym<=cur)) return false;
      const l=fin(ym), leida=fixedPaymentProof(s,old,l.Y,l.M,l.T);
      if(corrida?!leida||fixedPaymentClave(s,old,ym)!==K:leida!==q) return false;
      // La que se lee en el mes siguiente firma el recibo del mes en que está guardada.
      const f=corrida?fin(K):l;
      // Una prueba antigua (sin versión) firma también el nombre: renombrar la rompía.
      if(fixedPaymentContract(old,f.M)!==fixedPaymentContract(n,f.M)||q.modelVersion!==2&&fixedPaymentModel(old,f.M)!==fixedPaymentModel(n,f.M)){
        // La v2 ya guarda el nombre con que se enlazó; la antigua lo toma de ahora, como al renombrar.
        const v2=q.modelVersion===2?q:fixedPaymentBind(q,old,f.M);
        nuevas[k]=Object.assign({},v2,{model:fixedPaymentContract(n,f.M)});
        atadas=true;
      }
      return true;
    });
  });
  if(atadas) n.paymentProofs=Object.assign({},proofs,nuevas);
  const contrato=["amount","bankAmount","account","freq","months","schedule"].some(function(k){ return !goalSyncEqual(old[k],n[k]); });
  // Un mes ya pagado conserva su marca; uno pendiente la pierde si cambia lo que se cobra.
  if(contrato&&!antes.paid){ delete n.paidYm; delete n.paidDay; }
  const out=Object.assign({},s,{fixed:(s.fixed||[]).map(function(e){ return e.id===id?n:e; })});
  // Una prueba que no aguanta el cambio se queda como estaba: atarla no la hace valer más.
  if(atadas) Object.keys(nuevas).forEach(function(k){
    const K=Number(k);
    const vale=[K,K-1,K+1].some(function(ym){ if(!(ym<=cur)) return false; const f=fin(ym), p=fixedPaymentProof(out,n,f.Y,f.M,f.T); return ym>K?!!p&&fixedPaymentClave(out,n,ym)===K:p===nuevas[k]; });
    if(!vale) n.paymentProofs[k]=proofs[k];
  });
  // Solo un guardado equivalente evita recalcular: el mes congelado puede ocultar un cambio
  // del día global, y retirar «solo este mes» puede cambiar el cargo sin tocar el recibo base.
  const cambio=cleanDay(old.day)!==cleanDay(n.day)||cleanDay(dayIn(old,m,y))!==cleanDay(dayIn(n,m,y))||Math.round(occAmountIn(old,m,y)*100)!==Math.round(occAmountIn(n,m,y)*100);
  if((contrato||"day" in patch)&&(!pagadoPersistido||contrato||cambio)) fixedMarcaTrasCambio(out,n,id,new Date(),old);
  if(antes.paid&&old.paidYm!=null&&!fixedPaymentState(out,n,y,m,today).paid){ n.paidYm=old.paidYm; n.paidDay=old.paidDay; delete n.wait; }
  // Sin `conSaldoMostrado`, como `patchFixedById`: mover el día de un recibo que el calendario daba
  // por cobrado y el banco no trae devuelve ese importe al saldo, que es lo cierto (lo fija
  // plan-gestionar «cambiar al día de hoy»). Los meses ya pagados no se mueven: quedan congelados.
  return goalSyncEqual(n,old)?s:out;
}
/* Una lectura manual NUEVA anterior al vencimiento aún no contenía el cargo proyectado.
   La pausa guarda qué cuenta siguió esa vía: perder después la prueba de lectura no convierte
   esa pausa en una compensación de la base. Las demás cuentas conservan la regla anterior. */
function fixedPausa(s, id, from, until){
  let changed=false;
  const now=new Date(),md=madridYmdParts(Date.now()),y=now.getFullYear(),m=now.getMonth()+1,ym=y*12+m;
  const fixed=(s.fixed||[]).map(function(e){
    if(e.id!==id) return e;
    const n=Object.assign({},e);
    if(until>from){ n.pausedFrom=from; n.pausedUntil=until; }
    else { delete n.pausedFrom; delete n.pausedUntil; }
    if(!fixedPausedIn(e,y,m)||!fixedPausedIn(n,y,m)) delete n.manualPauseBalance;
    if(goalSyncEqual(n,e)) return e;
    changed=true; return n;
  });
  if(!changed) return s;
  const next=Object.assign({},s,{fixed:fixed});
  const matches=(s.fixed||[]).filter(function(x){return x.id===id;}),e=matches[0],f=fixed.find(function(x){return x.id===id;});
  // Reanudar un ID de recibo ambiguo no permite atribuir el cargo a una fila: tampoco
  // se compensa otra cuenta por esa operación. Se conserva toda la base entrante (R4).
  if(matches.length>1&&matches.some(function(x){return fixedPausedIn(x,y,m);})&&!fixedPausedIn(f,y,m)) return next;
  const out=conSaldoMostrado(s,next),origin=e&&e.manualPauseBalance;
  // Borrar la pausa o moverla fuera del mes deshace su vía, no la deduce de una prueba ausente.
  // La marca persiste con el recibo aunque una nota/cliente viejo invalide manualBalanceReads.
  if(e&&f&&(s.fixed||[]).filter(function(x){return x.id===id;}).length===1&&fixedPausedIn(e,y,m)&&!fixedPausedIn(f,y,m)&&origin&&origin.schema===1&&origin.origin==="manual-v1"&&Number.isSafeInteger(origin.ym)&&origin.ym>0&&origin.ym<=ym){
    // Si otro cliente duplicó el ID de cuenta, ninguna copia de esa identidad recibe
    // dinero. Las demás cuentas siguen la compensación de base.
    const restored=Object.assign({},out,{accounts:(out.accounts||[]).map(function(x,i){const a=(s.accounts||[])[i];return a&&a.id===origin.accountId&&a.ent===origin.ent?conValor(x,a.value):x;})});
    const a=manualBalanceAccount(s,origin.accountId),proof=a&&a.ent===origin.ent&&manualBalanceRead(s,a.id);
    return proof?manualBalanceStage(restored,s,"pause",[{before:manualBalanceModel(a),next:Object.assign({},proof)}]):restored;
  }
  if(!e||!f||(s.fixed||[]).filter(function(x){return x.id===id;}).length!==1||now.getFullYear()!==md.y||now.getMonth()+1!==md.m||now.getDate()!==md.d||!occursIn(e,md.m)) return out;
  const day=Number(dayIn(e,md.m)),bank=e.account||"sabadell",accounts=(s.accounts||[]).filter(function(a){return a.ent===bank&&accFixed(a);});
  if(accounts.length!==1||!Number.isInteger(day)||!(day>=1&&day<=31&&day<=md.d)||fixedPaymentState(s,e,md.y,md.m,md.d).paid||fixedPaymentState(next,f,md.y,md.m,md.d).paid||fixedEnPausa(s,e,md.y,md.m,md.d)===fixedEnPausa(next,f,md.y,md.m,md.d)) return out;
  const a=accounts[0],proof=manualBalanceRead(s,a.id),read=proof&&madridYmdParts(Date.parse(proof.readAt));
  if(!proof||read.y!==md.y||read.m!==md.m||read.d>=day||fixedPausedIn(e,y,m)||!fixedPausedIn(f,y,m)) return out;
  const compensated=manualBalanceAccount(out,a.id);
  if(!compensated||Math.abs(compensated.value-a.value)<=0.005) return out;
  f.manualPauseBalance={schema:1,origin:"manual-v1",ym:ym,accountId:a.id,ent:a.ent};
  const restored=Object.assign({},out,{accounts:(out.accounts||[]).map(function(x){return x.id===a.id?conValor(x,a.value):x;})});
  return manualBalanceStage(restored,s,"pause",[{before:manualBalanceModel(a),next:Object.assign({},proof)}]);
}
/* Quitar o poner un recibo con una parte que se descuenta de una deuda mueve también la cuota
   que sale del banco (`deudasTrasReparto`), en la misma escritura: si no, Deudas diría 197 € con
   el recibo ya borrado. Sin «Lo descuento» no cambia nada. */
function conDeudasDelReparto(set){
  return function(fn){ set(function(s){ const n=fn(s); return n===s?s:deudasTrasReparto(s,n); }); };
}
function addFixedItem(set, item){
  ponerEnPlan(conDeudasDelReparto(set),"fixed",item);
}
function patchFlowById(set, id, patch){
  set(function(s){
    const f0=(s.flows||[]).find(function(f){return f&&f.id===id;});
    const h=madridYmdParts(Date.now()), v=f0&&nominaProxActiva(s,f0,h.y*12+h.m+1);
    // Los formularios pueden enviar el importe vigente junto a otro campo: no es otra decision.
    const p=Object.assign({},patch);if(v&&Number(p.amount)===v.nuevo) delete p.amount;
    if(!Object.keys(p).length) return s;
    // Si esta editando la proxima cantidad, no reescribir los meses ya cobrados con patchFlowById.
    if(v&&Object.keys(p).length===1&&Number(p.amount)>0){
      const n=Number(p.amount),t=Date.now(); if(n===v.nuevo) return s;
      const ym=h.y*12+h.m,desde=Math.max(v.desde,ym+(flowLlegoIn(s,f0,h.y,h.m,h.d)?1:0));
      const dato={h:"manual-"+obConfirmedHash(JSON.stringify([v.h,n,t])),f:v.f,desde:desde,base:v.base,antes:v.nuevo,nuevo:n,cambio:false,dia:v.dia,orden:Math.max(t,v.orden+1)};
      // Si el anterior ya era de un mes cobrado, conserva su historial y cambia solo lo que viene.
      const claves=(desde===v.desde?[NOMINA_PROX_NO+v.h]:[]).concat(NOMINA_PROX+JSON.stringify(dato));
      return nominaProxMaterializa(Object.assign({},s,reciboNoPon(s,claves,true,t)),t);
    }
    const flows=(s.flows||[]).map(function(f){
      if(f.id!==id) return f;
      const n=Object.assign({},f,p);
      if(n.when){ delete n.day; }
      else { delete n.when; }
      if(n.amount!==f.amount || n.to!==f.to || n.kind!==f.kind || n.once!==f.once){
        delete n.nominaMaterial;
        delete n.paidYm; delete n.paidDay; delete n.paidBank; delete n.paidAmount;
      }
      return n;
    });
    let next=keepShownAcrossFlows(s,flows);
    if(Object.prototype.hasOwnProperty.call(p,"amount")){
      const claves=nominaProxReg(s).l.filter(function(v){return v.f===String(id);}).map(function(v){return NOMINA_PROX_NO+v.h;});
      if(claves.length) next=Object.assign({},next,reciboNoPon(next,claves,true,Date.now()));
    }
    return next;
  });
}
function removeFlowById(set, id){
  set(function(s){ return keepShownAcrossFlows(s,(s.flows||[]).filter(function(f){ return f.id!==id; })); });
}
function addFlowItem(set, item){
  set(function(s){ return Object.assign({},s,{flows:(s.flows||[]).concat([item])}); });
}
function patchOneoffById(set, id, patch){
  set(function(s){
    return Object.assign({},s,{oneoffs:(s.oneoffs||[]).map(function(o){
      if(o.id!==id) return o;
      const n=Object.assign({},o,patch);
      if(!n.day) delete n.day;
      return n;
    })});
  });
}
function removeOneoffById(set, id){
  quitarDelPlan(set,"oneoffs",id);
}
function addOneoffItem(set, item){
  ponerEnPlan(set,"oneoffs",item);
}
/* En modo sencillo no hay pestaña Deudas: la ficha de cuota SÍ puede escribir día/cuenta/amort. */
function patchDebtFields(set, id, patch){
  set(function(s){
    return Object.assign({},s,{debts:(s.debts||[]).map(function(d){
      if(d.id!==id) return d;
      const n=Object.assign({},d,patch);
      /* Dinero al céntimo, como Editar deuda: una bajada de 10,354 hacía que el saldo (valor − bajada ×
         pagadas) arrastrase milésimas y el plazo, contado en céntimos, dejaba de cuadrar (revisión 237).
         Si los céntimos son los de lo guardado se queda lo guardado: una deuda heredada de 33,333 pasaba a
         33,33 sin re-anclar (eso solo mira céntimos) y el pendiente subía de 333,33 a 333,39 con solo tocar
         el campo (rev. 237 R1). */
      ["monthly","amort"].forEach(function(k){ if(typeof patch[k]!=="number"||!isFinite(patch[k])) return;
        const c=Math.round(patch[k]*100); n[k]=typeof d[k]==="number"&&Math.round(d[k]*100)===c?d[k]:c/100; });
      if(!n.day) delete n.day;
      if(!(n.amort>0) || Math.abs((n.amort||0)-(n.monthly||0))<0.005) delete n.amort;
      /* El saldo de hoy es value − bajada × pagadas: cambiar la bajada sin re-anclar movía el saldo
         hacia atrás (la misma regla que Editar deuda, feedback 1/11/2026). El plazo sale de la nueva. */
      const am=debtAmort(n),paid=debtCuotasDesdeAncla(n);
      if(n.months==null&&d.value!=null&&(debtInteres(d)>0||debtInteres(n)>0)){
        const mueve=["monthly","amort"].some(function(k){ return Math.round((Number(n[k])||0)*100)!==Math.round((Number(d[k])||0)*100); });
        if((d.settledAt||d.archivedAt)&&!(debtBalance(d)>0.005)) return mueve?d:n; // cerrada: su pasado no se toca (`debtEditResult`)
        return mueve||(n.day||null)!==(d.day||null)?debtReancla(n,debtBalance(d)):n;
      }
      if(Math.round(am*100)!==Math.round(debtAmort(d)*100)&&d.value!=null&&am>0){
        const bal=+debtBalance(d).toFixed(2);
        // Con plazo e interés el modelo lineal no sabe el plazo (como `db_extend_unknown` en Editar deuda): se deja.
        if(n.months!=null&&debtEditAmortable(n)){ const k=debtEditMonths(n,bal,am,paid); if(k!=null&&k>paid) n.months=k; }
        /* Re-anclar con las cuotas que va a contar `debtBalance`, con su tope: si el plazo no se pudo
           recalcular (interés) y ya había vencido, contar las de sin tope inflaba el saldo en
           bajada × (vencidas − plazo) (revisión de dinero 234, H-A1). */
        const cuenta=n.months!=null?Math.min(paid,n.months):paid;
        n.value=+(bal+am*cuenta+(n.balloon>0&&n.months!=null&&cuenta>=n.months?n.balloon:0)).toFixed(2);
      }
      return n;
    })});
  });
}

/* Marcas de la pregunta del Bizum: solo la poda y la union se quedan en el arranque,
   porque la bajada del estado las usa. El resto va en src/lazy/bizum-concepto.js. */
const BIZUM_CONCEPTO_TTL_MS=21*864e5;
const BIZUM_CONCEPTO_MAX=200;
function bizumConceptoPoda(mapa,ahora){
  ahora=ahora||Date.now();
  const limite=ahora-BIZUM_CONCEPTO_TTL_MS, pares=[];
  if(mapa&&typeof mapa==="object"&&!Array.isArray(mapa)){
    Object.keys(mapa).forEach(function(k){
      const t=Number(mapa[k]);
      if(isFinite(t)&&t>0&&t>=limite) pares.push([k,t]);
    });
  }
  if(pares.length>BIZUM_CONCEPTO_MAX){
    pares.sort(function(a,b){ return b[1]-a[1]; });
    pares.length=BIZUM_CONCEPTO_MAX;
  }
  const out={};
  pares.forEach(function(p){ out[p[0]]=p[1]; });
  return out;
}
function bizumConceptoUnion(local,nube,ahora){
  const m={};
  [local,nube].forEach(function(o){
    if(!o||typeof o!=="object"||Array.isArray(o)) return;
    Object.keys(o).forEach(function(k){
      const t=Number(o[k]);
      if(isFinite(t)&&t>0&&(!(k in m)||t>m[k])) m[k]=t;
    });
  });
  const out=bizumConceptoPoda(m,ahora||Date.now());
  if(local&&typeof local==="object"&&!Array.isArray(local)){
    const lk=Object.keys(local), ok=Object.keys(out);
    if(lk.length===ok.length&&ok.every(function(k){ return local[k]===out[k]; })) return local;
  }
  return out;
}
