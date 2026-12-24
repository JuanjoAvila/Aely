/* ============================================================
   MODO VIAJE (VIAJE-01) — un grupo de Compartido con fechas.
   Diseño: coord-notas/diseno-viaje (23/11). Decisiones tomadas con lo que recomendaba la propuesta
   (Juanjo no contestó y el 01/12 lo puso primero en la cola):
   1. El importe es el que COBRÓ el banco en euros; la divisa original solo se enseña.
   3. Al cerrar con saldos sin cobrar, se quedan en el viaje (no pasan a Deudas).
   4. Un Bizum de alguien del viaje se propone siempre, pero solo cuenta con su toque.
   5. Cada uno activa su viaje: lo del banco solo lo ve quien lo añade.
   La 2 (contar solo «tu parte» en las estadísticas) y que el Bizum no sume como ingreso tocan las
   cifras de Gastos y del ciclo: van aparte, con revisión de dinero. Por eso aquí NO se promete.
   Todo en CÉNTIMOS: los saldos suman 0 exacto y el reparto de 1.100,80 entre 3 no pierde ni gana
   un céntimo (el `sharedBalances` de siempre reparte en euros con decimales y redondea al final).
   ============================================================ */
function vjCents(x){ return Math.round((Number(x)||0)*100); }
function vjDayMs(iso){ const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso||"")); return m?new Date(+m[1],+m[2]-1,+m[3]).getTime():NaN; }
const VJ_DIA=86400000;
// Los Bizum de vuelta (de entrada o salida) llegan días después de volver: se miran hasta 30 días tras la vuelta.
const VJ_COBRO_DIAS=30;

// Día civil entero (inmune a DST y a la zona de la máquina); si trae hora, se lee en hora de Madrid.
function vjIsoDia(iso){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso||"").trim());
  return m?Math.floor(Date.UTC(+m[1],+m[2]-1,+m[3])/VJ_DIA):NaN;
}
function vjFechaDia(v){
  const s=String(v||"").trim();
  const solo=vjIsoDia(s); if(isFinite(solo)) return solo;
  const ms=dateMs(v); if(!isFinite(ms)) return NaN;
  const p=madridYmdParts(ms);
  return Math.floor(Date.UTC(p.y,p.m-1,p.d)/VJ_DIA);
}

/* SALDOS DEL VIAJE, en céntimos. Cada gasto se reparte a partes iguales entre `parts`; el céntimo que
   sobra va a los primeros en el orden de `people` (así el reparto es estable y la suma cuadra siempre).
   Los pagos entre personas (`viaje.pagos`) mueven el saldo: quien paga sube, quien cobra baja.
   Devuelve también lo tuyo (`yo`): tu parte, lo que pusiste y lo que te queda por cobrar o pagar. */
function viajeSaldos(g){
  const people=(g&&g.people)||[], v=(g&&g.viaje)||{}, yo=v.yo||people[0];
  const bal={}, puso={}, parte={}; people.forEach(function(p){ bal[p]=0; puso[p]=0; parte[p]=0; });
  let total=0;
  ((g&&g.expenses)||[]).forEach(function(e){
    const c=vjCents(e.amount); if(!c) return;
    const ps=people.filter(function(p){ return !(e.parts&&e.parts.length)||e.parts.indexOf(p)>=0; });
    if(!ps.length) return;
    total+=c;
    const payer=e.payer in bal?e.payer:yo;
    bal[payer]+=c; puso[payer]+=c;
    const base=Math.trunc(c/ps.length); let resto=c-base*ps.length;
    ps.forEach(function(p){
      let s=base; if(resto>0){ s+=1; resto--; } else if(resto<0){ s-=1; resto++; }
      bal[p]-=s; parte[p]+=s;
    });
  });
  (v.pagos||[]).forEach(function(pg){
    const c=vjCents(pg.amount); if(!c||!(pg.de in bal)||!(pg.a in bal)) return;
    bal[pg.de]+=c; bal[pg.a]-=c;
  });
  const cred=[], deb=[];
  people.forEach(function(p){ if(bal[p]>0) cred.push({name:p,c:bal[p]}); else if(bal[p]<0) deb.push({name:p,c:-bal[p]}); });
  /* Liquidación: primero las deudas CONTIGO (tú cobras o pagas directamente), luego lo que queda entre
     los demás. Mismo número de pagos que el voraz de siempre en los casos normales, y lo que te toca a ti
     sale en filas propias, no mezclado con lo de otros. */
  const settle=[];
  const pagar=function(d,c){ const x=Math.min(d.c,c.c); if(x>0){ settle.push({from:d.name,to:c.name,c:x}); d.c-=x; c.c-=x; } };
  const yoC=cred.find(function(x){ return x.name===yo; }), yoD=deb.find(function(x){ return x.name===yo; });
  if(yoC) deb.slice().sort(function(a,b){ return b.c-a.c; }).forEach(function(d){ pagar(d,yoC); });
  if(yoD) cred.slice().sort(function(a,b){ return b.c-a.c; }).forEach(function(c){ pagar(yoD,c); });
  const ds=deb.filter(function(x){ return x.c>0; }).sort(function(a,b){ return b.c-a.c; }), cs=cred.filter(function(x){ return x.c>0; }).sort(function(a,b){ return b.c-a.c; });
  let i=0,j=0; while(i<ds.length&&j<cs.length){ pagar(ds[i],cs[j]); if(!ds[i].c) i++; if(!cs[j].c) j++; }
  return {yo:yo, total:total, bal:bal, puso:puso, parte:parte, settle:settle,
    cobrar:settle.filter(function(s){ return s.to===yo; }).reduce(function(a,s){ return a+s.c; },0),
    pagar:settle.filter(function(s){ return s.from===yo; }).reduce(function(a,s){ return a+s.c; },0)};
}

// Ids de movimientos del banco que ya están en algún viaje (como gasto o como pago): no se proponen otra vez.
function viajeIdsUsados(state){
  const out={};
  (state.shared||[]).forEach(function(g){
    (g.expenses||[]).forEach(function(e){ if(e.bankId) out[e.bankId]=1; });
    const v=g.viaje; if(!v) return;
    (v.pagos||[]).forEach(function(p){ if(p.bankId) out[p.bankId]=1; });
    (v.descartados||[]).forEach(function(id){ out[id]=1; });
  });
  return out;
}

// ¿El texto del movimiento nombra a esta persona? Mismas vallas que «Te deben» (`debenNombre` y `debenPersonaFisica`):
// sin nombre de ≥3 letras o con palabra de comercio/empresa («Bar Ana», «Ana Market SL»), no casa.
function viajePersonaDe(e, people, yo){
  const txt=" "+recNorm([e.merchant,e.note,e.concept].filter(Boolean).join(" "))+" ";
  if(!debenPersonaFisica(txt)) return null;
  const quien=people.filter(function(p){ if(p===yo) return false; const w=debenNombre(p); return !!w&&w.every(function(k){ return txt.indexOf(" "+k+" ")>=0; }); });
  return quien.length===1?quien[0]:null;
}

// Texto genérico sin comercio ni persona reconocibles («Movimiento», «Transferencia», «Bizum» sin nombre, vacío).
// Un comercio con nombre real («Supermercado Norte») nunca pasa este filtro aunque coincida el importe.
const VJ_GEN_WORDS={movimiento:1,movimientos:1,compra:1,ingreso:1,cargo:1,pago:1,pagos:1,operacion:1,adeudo:1,salida:1,
  envio:1,enviada:1,enviado:1,emitida:1,emitido:1,saliente:1,transferencia:1,transferencias:1,transf:1,transfer:1,sepa:1,
  bizum:1,dinero:1,de:1,a:1,por:1,en:1,el:1,la:1,con:1,sin:1,concepto:1,tarjeta:1,cuenta:1,instantanea:1,inmediata:1,mov:1};
function viajeTextoGenerico(e){
  if(!e) return false;
  const raw=recNorm([e.merchant,e.obName,e.concept,e.note].filter(Boolean).join(" "));
  if(!raw) return true;
  const toks=raw.split(" ").filter(Boolean);
  return toks.length>0&&toks.every(function(k){ return !!VJ_GEN_WORDS[k]; });
}

function viajeBancoLabel(e){
  const ent=expenseBankOf(e);
  if(!ent||ent==="sin_banco") return "";
  return (typeof entOf==="function"?entOf(ent).label:ent)||"";
}

/* LO QUE PROPONE EL BANCO. `gastos`: cargos de tus cuentas entre la ida y la vuelta (y las devoluciones
   que no son de nadie del viaje). `cobros`: entradas que nombran a una persona del viaje, desde la ida
   hasta 30 días después de volver. `pagos`: salidas que nombran a una persona del viaje (nunca entran en
   gastos) o cargos genéricos sin nombre cuyo importe coincide al céntimo con lo que le debes a alguien del
   viaje, también desde la ida hasta 30 días después de volver. Nunca se añade nada sin su toque. Fuera:
   cuotas, recibos, metas, traspasos propios e inversiones y los posibles repetidos. */
function viajePropuestas(state, g){
  const v=g&&g.viaje; if(!v) return {gastos:[], cobros:[], pagos:[]};
  const d0=vjIsoDia(v.desde), d1=vjIsoDia(v.hasta); if(!isFinite(d0)||!isFinite(d1)) return {gastos:[], cobros:[], pagos:[]};
  const finCobro=d1+VJ_COBRO_DIAS, usados=viajeIdsUsados(state), yo=v.yo||g.people[0];
  /* Confirmado como pago de una deuda en Plan → Deudas (deudaPagoOk|): ese movimiento ya está
     registrado allí, así que no se vuelve a proponer como PAGO del viaje (revisión del PR #375: si no,
     se registraba otra vez sobre el mismo bankId). Solo afecta a pagos: gastos y cobros siguen igual.
     deudaPagoNo| no se mira: descartarlo en Deudas solo dice que no era el pago de ESA deuda, y puede
     seguir siendo un pago del viaje. */
  const pagosDeuda={}, preOk=DEUDA_PAGO_OK+"|";
  (state.reciboNo||[]).forEach(function(k){ const s=String(k||""); if(s.indexOf(preOk)===0) pagosDeuda[s.slice(preOk.length)]=1; });
  const debo=viajeSaldos(g).settle.filter(function(s){ return s.from===yo&&s.c>0; });
  const gastos=[], cobros=[], pagos=[];
  (state.expenses||[]).forEach(function(e){
    if(!e||!e.id||usados[e.id]||e.possibleDup||e.debtId||e.reciboId||e.goalId) return;
    if(CAT_NEUTRAS[e.category]) return;
    if(traspasoPropioDerivado(e,state)) return;
    const dia=vjFechaDia(e.date); if(!isFinite(dia)||dia<d0) return;
    const amt=Number(e.amount)||0; if(!amt) return;
    if(amt>0){
      const quien=viajePersonaDe(e,g.people||[],yo);
      if(quien){ if(dia<=finCobro&&!pagosDeuda[e.id]) pagos.push({e:e, a:quien, opciones:[quien], generico:false}); return; }
      if(viajeTextoGenerico(e)){
        const amtC=vjCents(amt);
        const ops=debo.filter(function(s){ return s.c===amtC; }).map(function(s){ return s.to; });
        if(ops.length){ if(dia<=finCobro&&!pagosDeuda[e.id]) pagos.push({e:e, a:ops.length===1?ops[0]:null, opciones:ops, generico:true}); return; }
      }
      if(dia<=d1) gastos.push(e);
      return;
    }
    const quien=viajePersonaDe(e,g.people||[],yo);
    if(quien){ if(dia<=finCobro) cobros.push({e:e, de:quien}); return; }
    if(dia<=d1&&e.category!=="ingreso") gastos.push(e);
  });
  const porFecha=function(a,b){ return dateMs(a.date||a.e.date)-dateMs(b.date||b.e.date); };
  return {gastos:gastos.sort(porFecha), cobros:cobros.sort(porFecha), pagos:pagos.sort(porFecha)};
}

/* PROPUESTAS DE PAGO EN DEUDAS (mismo criterio que en viaje, desde que existe la deuda).
   `deudaPagoOk|` y `deudaPagoNo|` viajan en `reciboNo` (como `debenAlias`) para sincronizar entre
   móviles sin tocar el esquema ni las cifras de Gastos, ciclo o Inicio. */
const DEUDA_PAGO_OK="deudaPagoOk", DEUDA_PAGO_NO="deudaPagoNo";
function deudaIdsUsados(state){
  const out=viajeIdsUsados(state);
  const preOk=DEUDA_PAGO_OK+"|", preNo=DEUDA_PAGO_NO+"|";
  (state&&state.reciboNo||[]).forEach(function(k){
    const s=String(k||"");
    if(s.indexOf(preOk)===0) out[s.slice(preOk.length)]=1;
    else if(s.indexOf(preNo)===0) out[s.slice(preNo.length)]=1;
  });
  return out;
}
function deudaDesdeDia(d){
  if(d&&d.startDay){ const n=vjIsoDia(d.startDay); if(isFinite(n)) return n; }
  if(d&&d.createdAt){ const n=vjFechaDia(d.createdAt); if(isFinite(n)) return n; }
  const ym=d&&(typeof d.startMonth==="number"?d.startMonth:(typeof d.asOf==="number"?d.asOf:null));
  if(ym!=null){
    const y=Math.floor(ym/12), m=(ym%12)+1;
    return Math.floor(Date.UTC(y,m-1,1)/VJ_DIA);
  }
  return -Infinity;
}
function deudaPropuestas(state){
  const activas=(state&&state.debts||[]).filter(function(d){ return d&&d.id&&!d.settledAt&&!d.archivedAt&&vjCents(debtBalance(d))>0; });
  if(!activas.length) return [];
  const usados=deudaIdsUsados(state), out=[];
  (state.expenses||[]).forEach(function(e){
    if(!e||!e.id||usados[e.id]||e.possibleDup||e.debtId||e.reciboId||e.goalId) return;
    if(CAT_NEUTRAS[e.category]) return;
    const amt=Number(e.amount)||0; if(!(amt>0)) return;
    if(traspasoPropioDerivado(e,state)) return;
    const dia=vjFechaDia(e.date); if(!isFinite(dia)) return;
    const vivas=activas.filter(function(d){ return dia>=deudaDesdeDia(d); });
    if(!vivas.length) return;
    const txt=" "+recNorm([e.merchant,e.note,e.concept].filter(Boolean).join(" "))+" ";
    if(debenPersonaFisica(txt)){
      const quien=vivas.filter(function(d){ const w=debenNombre(d.name); return !!w&&w.every(function(k){ return txt.indexOf(" "+k+" ")>=0; }); });
      if(quien.length===1){
        out.push({e:e, debtId:quien[0].id, a:quien[0].name, opciones:[{id:quien[0].id, name:quien[0].name}], generico:false});
        return;
      }
    }
    if(viajeTextoGenerico(e)){
      const amtC=vjCents(amt);
      const iguales=vivas.filter(function(d){ return vjCents(debtBalance(d))===amtC; });
      if(iguales.length){
        out.push({e:e, debtId:iguales.length===1?iguales[0].id:null, a:iguales.length===1?iguales[0].name:null,
          opciones:iguales.map(function(d){ return {id:d.id, name:d.name}; }), generico:true});
      }
    }
  });
  return out.sort(function(a,b){ return dateMs(a.e.date)-dateMs(b.e.date); });
}
/* ¿Este movimiento ya está contado como pago? Lo está si se confirmó en Deudas (`deudaPagoOk|`) o si ya es
   un pago de algún viaje (cobro o pago con su `bankId`). Un doble toque antes de que se repinte la pantalla,
   o confirmarlo primero en una deuda y luego en otra, no puede descontarlo dos veces (revisión del PR #375). */
function pagoYaContado(state, bankId){
  if(!state||!bankId) return false;
  const ok=DEUDA_PAGO_OK+"|"+bankId;
  if((state.reciboNo||[]).some(function(k){ return String(k)===ok; })) return true;
  return (state.shared||[]).some(function(g){
    const v=g&&g.viaje; return !!v&&(v.pagos||[]).some(function(p){ return !!p&&p.bankId===bankId; });
  });
}
/* ARREGLO 3 DEL PR #375 (revisión de Chatin): la tarjeta abierta puede llevar una foto vieja. En UN móvil, con la
   tarjeta en pantalla, el movimiento se borra, una lectura nueva le cambia el importe, se enlaza a un recibo, la
   deuda se archiva, se usa como gasto del viaje o se dice «No»; al tocar «Sí» después se aplicaba lo que decía la
   tarjeta. Por eso, al confirmar y DENTRO del `set`, se vuelve a calcular la propuesta con el estado de ahora:
   la misma fila por id, el mismo importe, el destino entre los que ofrece la propuesta viva, sin «No», sin recibo,
   deuda ni viaje enlazados. Si ya no es la misma, no se toca nada; si solo cambió el importe, tampoco (la tarjeta
   se repinta sola con el nuevo). Una sola decisión para Deudas (`deudaAplicarPropuesta`) y Viaje (`viajeAplicarPago`).
   → la fila de AHORA si se puede aplicar; null si no. */
/* Sin propuesta viva para esa fila (p. ej. un cargo genérico que no coincide al céntimo con la deuda, que la
   pantalla no enseña pero que otras llamadas aplicaban), solo se mira que el movimiento y el destino sigan
   valiendo: la fila sigue siendo un cargo libre, sin usar, sin «No», y la deuda sigue viva y empezada antes. */
function deudaPagoAunVale(state, e, debtId){
  const d=(state.debts||[]).find(function(x){ return x&&x.id===debtId; });
  if(!d||d.settledAt||d.archivedAt||!(vjCents(debtBalance(d))>0)) return false;
  if(deudaIdsUsados(state)[e.id]||e.possibleDup||e.debtId||e.reciboId||e.goalId) return false;
  if(CAT_NEUTRAS[e.category]||!((Number(e.amount)||0)>0)) return false;
  if(traspasoPropioDerivado(e,state)) return false;
  const dia=vjFechaDia(e.date);
  return isFinite(dia)&&dia>=deudaDesdeDia(d);
}
function viajePagoAunVale(state, g, e){
  if(viajeIdsUsados(state)[e.id]||e.possibleDup||e.debtId||e.reciboId||e.goalId) return false;
  if(CAT_NEUTRAS[e.category]||!((Number(e.amount)||0)>0)) return false;
  if(traspasoPropioDerivado(e,state)) return false;
  const ok=DEUDA_PAGO_OK+"|"+e.id;
  if((state.reciboNo||[]).some(function(k){ return String(k)===ok; })) return false;
  const v=g.viaje, d0=vjIsoDia(v.desde), d1=vjIsoDia(v.hasta), dia=vjFechaDia(e.date);
  return isFinite(d0)&&isFinite(d1)&&isFinite(dia)&&dia>=d0&&dia<=d1+VJ_COBRO_DIAS;
}
function pagoPropuestaViva(state, tipo, gid, e, destino){
  if(!state||!e||!e.id||!destino) return null;
  const ahora=(state.expenses||[]).find(function(x){ return x&&x.id===e.id; });
  if(!ahora) return null;
  let pr=null;
  if(tipo==="deuda"){
    pr=deudaPropuestas(state).find(function(p){ return p.e.id===e.id; })||null;
    if(pr){
      if(!(pr.opciones||[]).some(function(o){ return o&&o.id===destino; })) return null;
    }else if(!deudaPagoAunVale(state,ahora,destino)) return null;
  }else{
    const g=(state.shared||[]).find(function(x){ return x&&x.id===gid&&x.viaje; });
    if(!g||g.viaje.cerrado) return null;
    const yo=g.viaje.yo||g.people[0];
    if(destino===yo||(g.people||[]).indexOf(destino)<0) return null;
    pr=viajePropuestas(state,g).pagos.find(function(p){ return p.e.id===e.id; })||null;
    if(pr){
      if((pr.opciones||[]).indexOf(destino)<0) return null;
    }else if(!viajePagoAunVale(state,g,ahora)) return null;
  }
  if(vjCents(ahora.amount)!==vjCents(e.amount)) return null;
  return ahora;
}
function deudaAplicarPropuesta(state, e, debtId){
  if(!state||!e||!e.id||!debtId) return state;
  if(pagoYaContado(state,e.id)) return state;
  const viva=pagoPropuestaViva(state,"deuda",null,e,debtId);
  if(!viva) return state;
  e=viva;
  const d=(state.debts||[]).find(function(x){ return x&&x.id===debtId; });
  if(!d) return state;
  const bal=debtBalance(d), amt=Math.min(+(vjCents(e.amount)/100).toFixed(2), bal);
  if(!(amt>0)) return state;
  const upd=deudaAmortizada(d, bal, amt);
  if(upd===d) return state;
  const debts=(state.debts||[]).map(function(x){ return x.id===debtId?upd:x; });
  return Object.assign({},state,{debts:debts},reciboNoPon(state,[DEUDA_PAGO_OK+"|"+e.id],true));
}
function deudaDescartarPropuesta(state, bankId){
  if(!state||!bankId) return state;
  return Object.assign({},state,reciboNoPon(state,[DEUDA_PAGO_NO+"|"+bankId],true));
}

/* DESHACER UN PAGO CONFIRMADO (PR #375, añadido de Claude). Al confirmar, la pantalla guarda lo que había antes
   en esa deuda (`antes`) y cómo quedó (`despues`), o el id del pago apuntado en el viaje. Deshacer quita SOLO lo
   de ese cargo: si la deuda sigue como la dejó la confirmación, vuelve exactamente a como estaba; si después hubo
   otras amortizaciones o cambios, se devuelve solo el importe de ese cargo y se conservan los demás. Se levanta
   `deudaPagoOk|` (o se quita el pago del viaje), así que el cargo se puede volver a aceptar. Si ya no consta como
   confirmado (deshecho antes, o desde otro sitio), no toca nada. */
function pagoCopia(x){ return JSON.parse(JSON.stringify(x)); }
function deudaPagoDeshacerDe(antes, despues, debtId, bankId){
  if(!antes||!despues||antes===despues||!debtId||!bankId) return null;
  const a=(antes.debts||[]).find(function(x){ return x&&x.id===debtId; });
  const b=(despues.debts||[]).find(function(x){ return x&&x.id===debtId; });
  if(!a||!b||a===b) return null;
  return {debtId:debtId, bankId:bankId, antes:pagoCopia(a), despues:pagoCopia(b)};
}
function deudaDeshacerPago(state, u){
  if(!state||!u||!u.debtId||!u.bankId||!u.antes||!u.despues) return state;
  const ok=DEUDA_PAGO_OK+"|"+u.bankId;
  if(!(state.reciboNo||[]).some(function(k){ return String(k)===ok; })) return state;
  const d=(state.debts||[]).find(function(x){ return x&&x.id===u.debtId; });
  let debts=state.debts;
  if(d){
    let nd;
    if(JSON.stringify(d)===JSON.stringify(u.despues)) nd=pagoCopia(u.antes);
    else{
      const devuelto=+(Number(u.antes.value)-Number(u.despues.value)).toFixed(2);
      nd=Object.assign({},d,{value:+((Number(d.value)||0)+(devuelto>0?devuelto:0)).toFixed(2)});
      if(nd.settledAt&&nd.settledAt===u.despues.settledAt&&!u.antes.settledAt) delete nd.settledAt;
      if(u.antes.months!=null&&nd.months===u.despues.months) nd.months=u.antes.months;
      if("balloon" in u.antes&&!("balloon" in nd)&&!("balloon" in u.despues)) nd.balloon=u.antes.balloon;
      if("restoDe" in u.antes&&!("restoDe" in nd)&&!("restoDe" in u.despues)) nd.restoDe=u.antes.restoDe;
    }
    debts=state.debts.map(function(x){ return x===d?nd:x; });
  }
  return Object.assign({},state,{debts:debts},reciboNoPon(state,[ok],false));
}
function viajePagoDeshacerDe(despues, gid, bankId){
  const g=((despues&&despues.shared)||[]).find(function(x){ return x&&x.id===gid&&x.viaje; });
  const p=g&&(g.viaje.pagos||[]).find(function(x){ return x&&x.bankId===bankId; });
  return p?{gid:gid, bankId:bankId, pagoId:p.id}:null;
}
function viajeDeshacerPago(state, u){
  if(!state||!u||!u.gid||!u.pagoId) return state;
  const g=(state.shared||[]).find(function(x){ return x&&x.id===u.gid&&x.viaje; });
  if(!g||!(g.viaje.pagos||[]).some(function(p){ return p&&p.id===u.pagoId; })) return state;
  return Object.assign({},state,{shared:state.shared.map(function(x){
    return x!==g?x:Object.assign({},x,{viaje:Object.assign({},x.viaje,{pagos:x.viaje.pagos.filter(function(p){ return !(p&&p.id===u.pagoId); })})});
  })});
}
/* El aviso de abajo con «Deshacer», el mismo en Deudas y en Viaje. */
function PagoDeshacerAviso({aviso, onDeshacer}){
  if(!aviso) return null;
  return React.createElement("div",{className:"toast",role:"status","data-testid":"pago-deshacer-aviso",style:{display:"flex",alignItems:"center",gap:12}},
    React.createElement("span",null,aviso.msg),
    React.createElement("button",{type:"button",className:"btn btn-ghost","data-act":"pago-deshacer",onClick:onDeshacer,style:{fontWeight:800}},t("f_undo")));
}

// El gasto del viaje que nace de un movimiento del banco: lo pagaste tú, entre todos, con el importe en euros que cobró el banco.
function viajeGastoDeBanco(e, g){
  const v=g.viaje||{}, x={id:uid(), bankId:e.id, desc:e.merchant||t("sh_exp"), amount:+(vjCents(e.amount)/100).toFixed(2),
    payer:v.yo||g.people[0], parts:g.people.slice(), date:e.date};
  if(e.origCur&&e.origAmount!=null) x.orig={amount:Math.abs(Number(e.origAmount)||0), cur:e.origCur};
  return x;
}

function vjRango(v){
  const a=vjDayMs(v.desde), b=vjDayMs(v.hasta); if(!isFinite(a)||!isFinite(b)) return "";
  const f=function(ms){ return new Date(ms).toLocaleDateString(loc(),{day:"numeric",month:"short"}); };
  return f(a)+" – "+f(b);
}

// La pantalla y el alta van aparte (src/lazy/viaje.js): solo las abre quien tiene un viaje. Aquí quedan las cuentas.
function ViajeView(props){ return React.createElement(PuertaTrozo,{src:"viaje.js",comp:"ViajeHoja",p:Object.assign({onClose:props.onBack},props)}); }
function ViajeCrear(props){ return React.createElement(PuertaTrozo,{src:"viaje.js",comp:"ViajeCrearHoja",p:Object.assign({onClose:props.onCancel},props)}); }

/* Confirmar en el viaje un movimiento del banco como pago tuyo a `aQuien`. Si ese movimiento ya está contado
   (en `pagos` de algún viaje o confirmado en Deudas), el estado vuelve sin tocar: un doble toque no lo apunta
   dos veces. Lo usa `pago` en src/lazy/viaje.js. */
function viajeAplicarPago(state, gid, e, aQuien){
  if(!state||!gid||!e||!e.id||!aQuien) return state;
  if(pagoYaContado(state,e.id)) return state;
  const viva=pagoPropuestaViva(state,"viaje",gid,e,aQuien);
  if(!viva) return state;
  e=viva;
  const g=(state.shared||[]).find(function(x){ return x&&x.id===gid&&x.viaje; });
  if(!g) return state;
  const pago={id:uid(), de:g.viaje.yo||g.people[0], a:aQuien, amount:+(vjCents(e.amount)/100).toFixed(2), bankId:e.id, date:e.date};
  return Object.assign({},state,{shared:state.shared.map(function(x){
    return x!==g?x:Object.assign({},x,{viaje:Object.assign({},x.viaje,{pagos:(x.viaje.pagos||[]).concat([pago])})});
  })});
}
