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
  const pagosDeuda=pagoCargosOcupados(state);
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
  const out=Object.assign(viajeIdsUsados(state), pagoCargosOcupados(state));
  const preNo=DEUDA_PAGO_NO+"|";
  (state&&state.reciboNo||[]).forEach(function(k){
    const s=String(k||"");
    if(s.indexOf(preNo)===0) out[s.slice(preNo.length)]=1;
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
/* Una deuda con cuota ya baja sola cada mes por calendario, sin mirar ningún cargo (`debtBalance`, 07), y la de
   pago final cae al acabar el plazo. El Bizum de 100 a Ana ES esa cuota: descontarlo además la dejaba en 200
   debiendo 300 (encargo 367b). Un pago extra no se distingue de la cuota: ese se apunta con «Amortizar». */
function deudaBajaSola(d){ return !!d&&(vjCents(debtAmort(d))>0||(d.balloon>0&&d.months!=null)); }
/* ¿El saldo es el del alta menos los Bizum confirmados aquí? Si no cuadra, alguien lo cambió a mano («Amortizar» o
   Editar), y ese cambio puede ser justo el Bizum que el banco trae ahora: con 5 de 20 ya apuntados, cinco «Sí»
   dejaban en 0 una deuda de 100 (encargo 367b). No se guarda CUÁNDO se cambió, así que no hay forma de salvar los
   posteriores: ante la duda no se propone ninguno. El mismo cargo aceptado en dos móviles deja dos asientos: cuenta uno. */
function deudaPagosPor(state){
  const por={};
  (state&&state.reciboNo||[]).forEach(function(k){ const x=pagoDecLee(k); if(x&&x.t==="d"){ const m=por[x.d]=por[x.d]||{}; m[x.b]=Math.max(m[x.b]||0,x.n); } });
  return por;
}
function deudaSuma(m){ return Object.keys(m||{}).reduce(function(a,b){ return a+m[b]; },0); }
function deudaPagadoPorId(state){
  const por=deudaPagosPor(state), out={};
  Object.keys(por).forEach(function(id){ out[id]=deudaSuma(por[id]); });
  return out;
}
/* Lo pagado de más: 30 y 30 confirmados en dos móviles sobre 50 la dejan en 0 con 60 en asientos. Sin apartar esos 10,
   quitar uno la devolvía a 30 cuando faltan 20 (encargo 367d). Con saldo no sobra nada. */
function deudaSobra(d, pagado){ return vjCents(d.value)>0||!(Number(d.original)>0)?0:Math.max(0,pagado-vjCents(d.original)); }
/* DOS MÓVILES, LOS MISMOS BIZUM (encargos 367b y 367d). El saldo y los asientos viajan por separado: la mezcla de deudas
   elige UN saldo y la de marcas las une o las retira, así que el saldo elegido podía no llevar un pago que sí queda (70
   por 50) o seguir descontando otro que se acaba de deshacer (70 por 100). Aquí se rehace a partir de los asientos que
   QUEDAN en pie: los de la unión ya conciliada, la misma cuenta que hará la sincronización después.
   - El saldo de antes de los Bizum (saldo + los suyos) sale igual en los dos lados: solo los separan esos pagos. Se restan
     una vez los que quedan. Es una resta desde el mismo punto, así que da igual el orden y repetirlo no mueve nada.
   - Si no sale igual (cambio a mano, móvil sin asientos), la deuda baja sola o falta en un lado, no se suma nada y decide
     la mezcla de siempre; pero cada lado recupera lo que descontó por un Bizum que se cae, que nadie más devolvería. La
     fila que sigue como en la última copia (`base`) no se mueve: parecería un cambio suyo y taparía el del otro.
   → {local, nube} con las filas de deuda ya igualadas. */
function pagoDeudasJunta(prev, remote, base){
  const L=prev&&prev.debts, R=remote&&remote.debts;
  if(!Array.isArray(L)||!Array.isArray(R)) return {local:L, nube:R};
  const marcas=function(s){ return pagoDecisionesConcilia({reciboNo:s.reciboNo,reciboNoAt:s.reciboNoAt}); };
  const union=marcas(reciboNoUnion(prev,remote)), pu=deudaPagosPor(union), pl=deudaPagosPor(marcas(prev)), pr=deudaPagosPor(marcas(remote));
  const de=function(rows,d){ return (rows||[]).find(function(x){ return x&&x.id===d.id; }); };
  const antes=function(d,m){ const n=deudaSuma(m); return vjCents(d.value)+n-deudaSobra(d,n); };
  const sinNombre=function(d){ return Object.assign({},d,{name:0,note:0,debtLinkRevision:0}); };
  const lado=function(rows,otras,mios,suyos){ return rows.map(function(d){
    if(!d) return d;
    const id=String(d.id), o=de(otras,d), m=mios[id], u=pu[id]||{};
    if(!m&&!suyos[id]) return d;
    if(o&&![d,o].some(function(x){ return deudaBajaSola(x)||x.months!=null||x.archivedAt||(x.settledAt&&vjCents(x.value)>0); })&&antes(d,m)===antes(o,suyos[id])){
      const cent=Math.max(0,antes(d,m)-deudaSuma(u));
      /* La fecha de liquidada no sale del reloj: los dos móviles tienen que escribir la misma. La primera que ya la
         tuviera, o la del último asiento si se liquida al juntar. */
      const f=cent>0?null:[d,o].map(function(x){ return x.settledAt; }).filter(Boolean).sort()[0]||new Date(Math.max.apply(null,(union.reciboNo||[]).map(function(k){ const x=pagoDecLee(k); return x&&x.t==="d"&&x.d===id&&Number((union.reciboNoAt||{})[k])||0; }))||Date.now()).toISOString();
      if(vjCents(d.value)===cent&&(d.settledAt||null)===f) return d;
      const nd=Object.assign({},d,{value:cent/100});
      if(f) nd.settledAt=f; else delete nd.settledAt;
      return nd;
    }
    const caen=Object.keys(m||{}).reduce(function(a,k){ return u[k]==null?a+m[k]:a; },0), b=o&&de(base,d);
    if(!caen||(d.settledAt&&vjCents(d.value)>0)||(b&&goalSyncEqual(sinNombre(d),sinNombre(b)))) return d;
    return deudaDevuelve(d,caen-deudaSobra(d,deudaSuma(m)));
  }); };
  return {local:lado(L,R,pl,pr), nube:lado(R,L,pr,pl)};
}
function deudaTocadaAMano(d, pagado){ return !(Number(d.original)>0)||vjCents(d.original)!==vjCents(d.value)+(pagado[String(d.id)]||0); }
function deudaPropuestas(state){
  const pagado=deudaPagadoPorId(state);
  const activas=(state&&state.debts||[]).filter(function(d){ return d&&d.id&&!d.settledAt&&!d.archivedAt&&!deudaBajaSola(d)&&!deudaTocadaAMano(d,pagado)&&vjCents(debtBalance(d))>0; });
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
function pagoCargosOcupados(state){
  const out={}, preOk=DEUDA_PAGO_OK+"|";
  (state&&state.reciboNo||[]).forEach(function(k){
    const s=String(k||"");
    if(s.indexOf(preOk)===0) out[s.slice(preOk.length)]=1;
    else{
      const dec=pagoDecLee(s); if(dec) out[dec.b]=1;
      else{ const res=pagoResLee(s); if(res) out[res.b]=1; }
    }
  });
  return out;
}
function pagoYaContado(state, bankId){
  if(!state||!bankId) return false;
  if(pagoCargosOcupados(state)[String(bankId)]) return true;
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
/* ARREGLO 4 DEL PR #375 (revisión de Cursor): sin propuesta viva para esa fila no se aplica nada. Antes, si la
   propuesta ya no existía (p. ej. una lectura nueva cambiaba «Bizum a Ana» por «Libreria Centro» sin cambiar el
   importe), solo se miraba que el movimiento y el destino siguieran valiendo, y se aplicaba algo que la pantalla ya
   no proponía. Los únicos que llaman a deudaAplicarPropuesta y viajeAplicarPago son las tarjetas de Deudas y de
   Viaje, que solo confirman propuestas que enseñan; por eso se exige la propuesta recalculada con el estado de ahora. */
function pagoPropuestaViva(state, tipo, gid, e, destino){
  if(!state||!e||!e.id||!destino) return null;
  const ahora=(state.expenses||[]).find(function(x){ return x&&x.id===e.id; });
  if(!ahora) return null;
  let pr=null;
  if(tipo==="deuda"){
    pr=deudaPropuestas(state).find(function(p){ return p.e.id===e.id; })||null;
    if(!pr) return null;
    if(!(pr.opciones||[]).some(function(o){ return o&&o.id===destino; })) return null;
  }else{
    const g=(state.shared||[]).find(function(x){ return x&&x.id===gid&&x.viaje; });
    if(!g||g.viaje.cerrado) return null;
    const yo=g.viaje.yo||g.people[0];
    if(destino===yo||(g.people||[]).indexOf(destino)<0) return null;
    pr=viajePropuestas(state,g).pagos.find(function(p){ return p.e.id===e.id; })||null;
    if(!pr) return null;
    if((pr.opciones||[]).indexOf(destino)<0) return null;
  }
  if(vjCents(ahora.amount)!==vjCents(e.amount)) return null;
  return ahora;
}
/* ARREGLO 6 DEL PR #375: registro de decisión por cargo.
   Cada confirmación de un cargo como pago (en una deuda o en un viaje) deja en `reciboNo` un asiento duradero
   `pagoDec|[cargo, confirmación, tipo, destino, céntimos]`, con la identidad de ESA confirmación, el destino y lo
   que bajó. Viaja y se une con `reciboNo` (clave a clave, por hora), así que un «Deshacer» lo retira en todos los
   móviles. Al juntar dos móviles NO se deshace al perdedor ni se mueve ninguna cifra: si el mismo cargo queda
   apuntado en más de un sitio, `pagoConflictos` lo marca «sin conciliar» y el aviso sale en la deuda y en el viaje
   afectados, también en las listas. La persona elige dónde cuenta; la elección se guarda como `pagoRes|` con hora
   y vale en los dos móviles. Si dos móviles sin red eligen distinto, gana la elección más reciente y no se cambia
   ninguna cifra; si aún no cuadra, el aviso vuelve. `pagoDecisionesConcilia` solo retira bajas explícitas de
   versiones anteriores y las elecciones perdedoras, fechándolas después para que no resuciten.
   Una deuda confirmada por un móvil con versión anterior solo tiene `deudaPagoOk|cargo`, sin asiento: cuenta como
   confirmación de deuda. Un pago de viaje sin asiento (versión anterior) cuenta como confirmación de ese viaje. */
const PAGO_DEC="pagoDec|", PAGO_RES="pagoRes|";
function pagoDecClave(bankId,conf,tipo,dest,cent){ return PAGO_DEC+JSON.stringify([String(bankId),String(conf),tipo,String(dest),cent]); }
function pagoDecLee(k){
  const s=String(k||""); if(s.indexOf(PAGO_DEC)!==0) return null;
  try{ const a=JSON.parse(s.slice(PAGO_DEC.length)); return Array.isArray(a)&&a.length===5?{k:s,b:String(a[0]),c:String(a[1]),t:a[2],d:String(a[3]),n:Number(a[4])||0}:null; }catch(e){ return null; }
}
function pagoDecDe(state,bankId){
  return (state&&state.reciboNo||[]).map(pagoDecLee).filter(function(x){ return x&&x.b===String(bankId); });
}
function pagoResClave(bankId,resId,winKey,estado,ts,destinos){
  return PAGO_RES+JSON.stringify([String(bankId),String(resId),String(winKey||""),String(estado||"pend"),Number(ts)||0,Array.isArray(destinos)?destinos:[]]);
}
function pagoResLee(k){
  const s=String(k||""); if(s.indexOf(PAGO_RES)!==0) return null;
  try{
    const a=JSON.parse(s.slice(PAGO_RES.length));
    return Array.isArray(a)&&a.length>=5?{k:s,b:String(a[0]),id:String(a[1]),w:String(a[2]||""),e:String(a[3]||"pend"),ts:Number(a[4])||0,ds:Array.isArray(a[5])?a[5].map(String):[]}:null;
  }catch(e){ return null; }
}
function pagoResDe(state,bankId){
  return (state&&state.reciboNo||[]).map(pagoResLee).filter(function(x){ return x&&x.b===String(bankId); });
}
function pagoConfNueva(){ return Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,6); }
function pagoDecPon(state,bankId,conf,tipo,dest,cent,ahora){
  return Object.assign({},state,reciboNoPon(state,[pagoDecClave(bankId,conf,tipo,dest,cent)],true,ahora||Date.now()));
}
/* La confirmación que dejó este cambio: el asiento que está en `despues` y no en `antes`. */
function pagoDecNuevaEntre(antes,despues,bankId){
  const prev={}; (antes&&antes.reciboNo||[]).forEach(function(k){ prev[String(k)]=1; });
  return pagoDecDe(despues,bankId).find(function(x){ return !prev[x.k]; })||null;
}
/* Devuelve `cent` céntimos a la deuda. Al descontarlos se le recortó el plazo (`deudaAmortizada`), así que vuelve también:
   las cuotas que suma el saldo del ancla. Sin eso, 1.200 en 12 volvía con 10 cuotas y se quedaba debiendo 200 para
   siempre (encargo 367b). Con el plazo ya agotado al pagar no se recortó nada y no se toca: lo dice `restoDe`, o la
   fecha en que se liquidó. El pago final que borró una liquidación entera no se puede deducir: no se inventa. */
function deudaDevuelve(x,cent){
  if(!(cent>0)) return x;
  // Con interés, lo devuelto se suma al pendiente de hoy: en el ancla vieja volvería con los intereses de esos meses.
  if(debtInteres(x)>0){ const n=debtReancla(x,debtBalance(x)+cent/100); if(n.settledAt) delete n.settledAt; return n; }
  // Con plazo e intereses, el plazo que vuelve es el del cuadro. Liquidada ya no se ve si cuadraba: se prueba.
  if(debtPlazo(x)||x.settledAt&&x.months!=null&&debtTieneInteres(x)){
    const n=debtPlazoDesde(x,debtBalance(x)+cent/100); if(n){ delete n.settledAt; return n; }
  }
  const nd=Object.assign({},x,{value:+((Number(x.value)||0)+cent/100).toFixed(2)}), am=debtAmort(nd);
  if(nd.settledAt&&debtBalance(nd)+cent/100>0.005) delete nd.settledAt;
  const fin=x.settledAt?madridYmdParts(Date.parse(x.settledAt)):null;
  const agotado=(x.restoDe!=null&&vjCents(x.restoDe)===vjCents(x.value))||(fin&&typeof x.asOf==="number"&&x.months<fin.y*12+fin.m-1-x.asOf);
  if(nd.months!=null&&!agotado&&vjCents(am)>0){
    const n=cuotasQueQuedan(nd.value-(nd.balloon||0),am);
    // La última se lleva el redondeo: 600,03 en cuotas de 50 son 12, no 13.
    if(n>0) nd.months=n>1&&debtUltimaAjuste(Object.assign({},nd,{months:n-1}))!=null?n-1:n;
  }
  return nd;
}
/* Lo que hará el «Sí»: la tarjeta lo enseña antes del toque y `deudaAplicarPropuesta` hace esto mismo (encargo 367b). */
function deudaPagoPasa(d, amount){
  const bal=debtBalance(d), amt=Math.min(+(vjCents(amount)/100).toFixed(2), bal);
  const upd=amt>0?deudaAmortizada(d, bal, amt):d;
  return {de:bal, a:debtBalance(upd), amt:amt, upd:upd};
}
function deudaAplicarPropuesta(state, e, debtId){
  if(!state||!e||!e.id||!debtId) return state;
  if(pagoYaContado(state,e.id)) return state;
  const viva=pagoPropuestaViva(state,"deuda",null,e,debtId);
  if(!viva) return state;
  e=viva;
  const d=(state.debts||[]).find(function(x){ return x&&x.id===debtId; });
  if(!d) return state;
  const {amt, upd}=deudaPagoPasa(d, e.amount);
  if(upd===d) return state;
  const ahora=Date.now();
  const debts=(state.debts||[]).map(function(x){ return x.id===debtId?upd:x; });
  const marcado=Object.assign({},state,{debts:debts},reciboNoPon(state,[DEUDA_PAGO_OK+"|"+e.id],true,ahora));
  return pagoDecPon(marcado,e.id,pagoConfNueva(),"d",debtId,Math.round(amt*100),ahora);
}
function deudaDescartarPropuesta(state, bankId){
  if(!state||!bankId) return state;
  return Object.assign({},state,reciboNoPon(state,[DEUDA_PAGO_NO+"|"+bankId],true,Date.now()));
}

/* DESHACER UN PAGO CONFIRMADO (PR #375). */
function pagoCopia(x){ return JSON.parse(JSON.stringify(x)); }
function deudaPagoDeshacerDe(antes, despues, debtId, bankId){
  if(!antes||!despues||antes===despues||!debtId||!bankId) return null;
  const a=(antes.debts||[]).find(function(x){ return x&&x.id===debtId; });
  const b=(despues.debts||[]).find(function(x){ return x&&x.id===debtId; });
  if(!a||!b||a===b) return null;
  const dec=pagoDecNuevaEntre(antes,despues,bankId);
  return {debtId:debtId, bankId:bankId, antes:pagoCopia(a), despues:pagoCopia(b), conf:dec?dec.c:null};
}
function deudaDeshacerPago(state, u){
  if(!state||!u||!u.debtId||!u.bankId||!u.antes||!u.despues) return state;
  const ok=DEUDA_PAGO_OK+"|"+u.bankId;
  const tieneOk=(state.reciboNo||[]).some(function(k){ return String(k)===ok; });
  const decs=pagoDecDe(state,u.bankId).filter(function(x){ return x.t==="d"&&x.d===String(u.debtId); });
  if(!tieneOk&&!decs.length) return state;
  if(u.conf){ if(!decs.some(function(x){ return x.c===String(u.conf); })) return state; }
  else if(decs.length) return state;
  const d=(state.debts||[]).find(function(x){ return x&&x.id===u.debtId; });
  // El mismo cargo puede estar dado por pago de OTRA deuda en otro móvil: ahí sigue contando, así que su marca se queda.
  // Sin ella se retiraba también ese asiento y la otra deuda se quedaba a 0 sin ningún pago (367e, 25/12/2026).
  const enOtra=pagoDecDe(state,u.bankId).some(function(x){ return x.t==="d"&&x.d!==String(u.debtId); });
  const fuera=(enOtra?[]:[ok]).concat(decs.map(function(x){ return x.k; })), sin=reciboNoPon(state,fuera,false,Date.now());
  let debts=state.debts;
  if(d){
    let nd, devuelto=+(Number(u.antes.value)-Number(u.despues.value)).toFixed(2);
    // Tras juntar dos móviles, lo que vuelve es lo que dejan de sumar los asientos, no lo que bajó aquel toque (367d).
    if(decs.length&&!deudaBajaSola(d)&&d.months==null){
      const n=deudaPagadoPorId(state)[u.debtId]||0;
      devuelto=Math.max(0,n-(deudaPagadoPorId(sin)[u.debtId]||0)-deudaSobra(d,n))/100;
    }
    // Con interés el pago re-ancló la deuda: lo que bajó se mide en saldo, no en `value`.
    const conPlazo=!!debtPlazo(u.antes)&&d.months!=null&&debtTieneInteres(d), conInteres=conPlazo||debtInteres(u.antes)>0&&debtInteres(d)>0;
    if(conInteres) devuelto=+(debtBalance(u.antes)-debtBalance(u.despues)).toFixed(2);
    const intacta=JSON.stringify(d)===JSON.stringify(u.despues);
    if(conInteres&&!intacta){
      const saldo=debtBalance(d)+Math.max(0,devuelto);
      nd=conPlazo?debtPlazoCambia("balloon" in u.antes&&!("balloon" in d)&&!("balloon" in u.despues)?Object.assign({},d,{balloon:u.antes.balloon}):d,saldo,debtLeft(u.antes)):debtReancla(d,saldo);
      if(nd.settledAt&&!u.antes.settledAt&&nd.value>0.005) delete nd.settledAt;
    }else if(intacta&&(conInteres||vjCents(devuelto)===vjCents(u.antes.value)-vjCents(u.despues.value))) nd=pagoCopia(u.antes);
    else{
      nd=Object.assign({},d,{value:+((Number(d.value)||0)+(devuelto>0?devuelto:0)).toFixed(2)});
      if(nd.settledAt&&!u.antes.settledAt&&debtBalance(nd)>0.005){
        delete nd.settledAt;
        if(nd.months!=null){
          const paid=debtCuotasDesdeAncla(nd), am=debtAmort(nd);
          if(Math.round(am*100)>0){ const n=cuotasQueQuedan(debtBalance(nd)-(nd.balloon||0),am); nd.months=paid+(n>0?n:(nd.balloon>0?1:0)); }
          else if(u.antes.months!=null) nd.months=u.antes.months;
        }
      }else if(u.antes.months!=null&&nd.months===u.despues.months) nd.months=u.antes.months;
      if("balloon" in u.antes&&!("balloon" in nd)&&!("balloon" in u.despues)) nd.balloon=u.antes.balloon;
      if("restoDe" in u.antes&&!("restoDe" in nd)&&!("restoDe" in u.despues)) nd.restoDe=u.antes.restoDe;
    }
    debts=state.debts.map(function(x){ return x===d?nd:x; });
  }
  return Object.assign({},state,{debts:debts},sin);
}
function viajePagoDeshacerDe(despues, gid, bankId){
  const g=((despues&&despues.shared)||[]).find(function(x){ return x&&x.id===gid&&x.viaje; });
  const p=g&&(g.viaje.pagos||[]).find(function(x){ return x&&x.bankId===bankId; });
  if(!p) return null;
  const dec=pagoDecDe(despues,bankId).find(function(x){ return x.t==="v"&&x.d===String(gid); });
  return {gid:gid, bankId:bankId, pagoId:p.id, conf:dec?dec.c:null};
}
function viajeDeshacerPago(state, u){
  if(!state||!u||!u.gid||!u.pagoId) return state;
  const g=(state.shared||[]).find(function(x){ return x&&x.id===u.gid&&x.viaje; });
  if(!g||!(g.viaje.pagos||[]).some(function(p){ return p&&p.id===u.pagoId; })) return state;
  const fuera=u.bankId?pagoDecDe(state,u.bankId).filter(function(x){ return x.t==="v"&&x.d===String(u.gid); }):[];
  if(u.conf&&fuera.length&&!fuera.some(function(x){ return x.c===String(u.conf); })) return state;
  const sinPago=Object.assign({},state,{shared:state.shared.map(function(x){
    return x!==g?x:Object.assign({},x,{viaje:Object.assign({},x.viaje,{pagos:x.viaje.pagos.filter(function(p){ return !(p&&p.id===u.pagoId); })})});
  })});
  return fuera.length?Object.assign({},sinPago,reciboNoPon(sinPago,fuera.map(function(x){ return x.k; }),false,Date.now())):sinPago;
}

/* AVISAR Y ELEGIR (PR #375, diseño aprobado por Claude y Chatin):
   Al juntar dos móviles NUNCA se mueve dinero solo ni se borran pagos del viaje.
   `pagoDecisionesConcilia` solo limpia bajas explícitas de versiones anteriores y, si dos móviles eligieron
   distinto sin red, deja la elección más reciente y retira las perdedoras con hora posterior para que no
   resuciten. Si sigue sin cuadrar, `pagoConflictos` marca el cargo como «sin conciliar». */
function pagoDecisionesConcilia(state){
  if(!state) return state;
  const lista=state.reciboNo||[], at=state.reciboNoAt||{};
  const asientos=lista.map(pagoDecLee).filter(Boolean);
  const resLista=lista.map(pagoResLee).filter(Boolean);
  if(!asientos.length&&!resLista.length) return state;
  const marcasOk={};
  lista.forEach(function(k){ const s=String(k); if(s.indexOf(DEUDA_PAGO_OK+"|")===0) marcasOk[s.slice(DEUDA_PAGO_OK.length+1)]=1; });
  const resPorCargo={};
  resLista.forEach(function(r){ (resPorCargo[r.b]=resPorCargo[r.b]||[]).push(r); });
  const pagosViaje={}, viajesPorId={};
  (state.shared||[]).forEach(function(g){
    if(!g||!g.viaje) return;
    const gid=String(g.id); viajesPorId[gid]=g;
    (g.viaje.pagos||[]).forEach(function(p){
      if(p&&p.bankId){ const l=pagosViaje[p.bankId]=pagosViaje[p.bankId]||[]; if(l.indexOf(gid)<0) l.push(gid); }
    });
  });
  let out=state;
  const quitar=[];
  // 1) Bajas explícitas de móviles viejos (sin tocar cifras ni borrar rastros de viajes borrados/cerrados).
  asientos.forEach(function(x){
    if(x.t==="d"){
      if(!marcasOk[x.b]&&!(resPorCargo[x.b]&&resPorCargo[x.b].length)){
        const okKey=DEUDA_PAGO_OK+"|"+x.b, atOk=Number(at[okKey])||0, atDec=Number(at[x.k])||0;
        // Solo baja explícita (tiene hora en reciboNoAt >= hora del asiento); expulsión por tope no borra pagoDec|.
        if(atOk>0&&atOk>=atDec) quitar.push({k:x.k,t:atOk});
      }
    }else if(x.t==="v"){
      const g=viajesPorId[x.d];
      const tienePago=(pagosViaje[x.b]||[]).indexOf(x.d)>=0;
      const otros=asientos.some(function(y){ return y.b===x.b&&(y.t!==x.t||y.d!==x.d); })||!!marcasOk[x.b];
      if(g&&!g.viaje.cerrado&&!tienePago&&!otros&&!(resPorCargo[x.b]&&resPorCargo[x.b].length)){
        quitar.push({k:x.k,t:Date.now()});
      }
    }
  });
  // 2) Dos móviles que eligieron distinto sin red: gana la más reciente, las perdedoras se retiran y no resucitan.
  Object.keys(resPorCargo).forEach(function(b){
    const rs=resPorCargo[b];
    if(rs.length<2) return;
    rs.sort(function(a,c){ return (c.ts-a.ts)||(c.k<a.k?-1:c.k>a.k?1:0); });
    const tBaja=Math.max(Date.now(), (rs[0].ts||0)+1);
    rs.slice(1).forEach(function(r){ quitar.push({k:r.k,t:tBaja}); });
  });
  quitar.forEach(function(q){ out=Object.assign({},out,reciboNoPon(out,[q.k],false,q.t)); });
  return out;
}

function pagoDestElegible(state, key){
  const p=String(key||"").split("|"), tipo=p[0], id=p.slice(1).join("|");
  if(tipo==="d"){
    if(!id) return false;
    const d=(state.debts||[]).find(function(x){ return x&&String(x.id)===id; });
    return !!(d&&!d.archivedAt);
  }
  if(tipo==="v"){
    const g=(state.shared||[]).find(function(x){ return x&&x.viaje&&String(x.id)===id; });
    return !!(g&&!g.viaje.cerrado);
  }
  return false;
}
function pagoConfirmacionesDe(state, bankId){
  const b=String(bankId||""), lista=state&&state.reciboNo||[];
  const decs=pagoDecDe(state,b);
  const out=decs.map(function(x){ return {k:x.k,c:x.c,t:x.t,d:x.d,n:x.n,imp:false}; });
  const tieneOk=lista.some(function(k){ return String(k)===DEUDA_PAGO_OK+"|"+b; });
  if(tieneOk&&!decs.some(function(x){ return x.t==="d"; })) out.push({k:"",c:"",t:"d",d:"",n:0,imp:true});
  let dupViaje=false;
  (state&&state.shared||[]).forEach(function(g){
    if(!g||!g.viaje) return;
    const ps=(g.viaje.pagos||[]).filter(function(p){ return p&&String(p.bankId)===b; });
    if(ps.length>1) dupViaje=true;
    if(ps.length&&!decs.some(function(x){ return x.t==="v"&&x.d===String(g.id); })){
      out.push({k:"",c:"",t:"v",d:String(g.id),n:vjCents(ps[0].amount),imp:true});
    }
  });
  out.sort(function(a,c){ return (a.t+"|"+a.d+"|"+a.c)<(c.t+"|"+c.d+"|"+c.c)?-1:1; });
  return {confs:out, dupViaje:dupViaje};
}
function pagoResGanadora(state, bankId){
  const rs=pagoResDe(state,bankId);
  if(!rs.length) return null;
  rs.sort(function(a,c){ return (c.ts-a.ts)||(c.k<a.k?-1:c.k>a.k?1:0); });
  return rs[0];
}
/* Lista de cargos sin conciliar. */
function pagoConflictos(state){
  if(!state) return [];
  const lista=state.reciboNo||[], cargos={};
  lista.forEach(function(k){
    const s=String(k||"");
    const d=pagoDecLee(s); if(d){ cargos[d.b]=1; return; }
    const r=pagoResLee(s); if(r){ cargos[r.b]=1; return; }
    if(s.indexOf(DEUDA_PAGO_OK+"|")===0) cargos[s.slice(DEUDA_PAGO_OK.length+1)]=1;
  });
  (state.shared||[]).forEach(function(g){
    if(!g||!g.viaje) return;
    (g.viaje.pagos||[]).forEach(function(p){ if(p&&p.bankId) cargos[String(p.bankId)]=1; });
  });
  const out=[];
  Object.keys(cargos).sort().forEach(function(b){
    const info=pagoConfirmacionesDe(state,b), confs=info.confs, res=pagoResGanadora(state,b);
    const liveKeys=[];
    confs.forEach(function(x){ const k=x.t+"|"+x.d; if(liveKeys.indexOf(k)<0) liveKeys.push(k); });
    liveKeys.sort();
    let activo=false;
    if(res){
      if(res.e!=="ok") activo=true;
      else{
        const ganaViva=!!res.w&&liveKeys.indexOf(res.w)>=0;
        const otrosSoloRastro=liveKeys.every(function(k){ return k===res.w||(!pagoDestElegible(state,k)&&res.ds.indexOf(k)>=0); });
        if(!ganaViva||!otrosSoloRastro||info.dupViaje) activo=true;
      }
    }else if(liveKeys.length>=2||info.dupViaje){
      activo=true;
    }
    if(!activo) return;
    const destKeys=liveKeys.slice();
    if(res&&res.ds) res.ds.forEach(function(k){ if(destKeys.indexOf(k)<0) destKeys.push(k); });
    destKeys.sort();
    const exp=(state.expenses||[]).find(function(e){ return e&&String(e.id)===b; })||null;
    const imp=exp?vjCents(exp.amount):(confs.reduce(function(m,x){ return Math.max(m,x.n||0); },0));
    out.push({bankId:b, cargo:exp, importe:imp, destKeys:destKeys, res:res});
  });
  return out;
}
function pagoConflictosDe(state, tipo, id){
  const key=tipo+"|"+String(id);
  return pagoConflictos(state).filter(function(c){ return c.destKeys.indexOf(key)>=0; });
}
function pagoConflictoNombreDest(state, key){
  const p=String(key||"").split("|"), tipo=p[0], id=p.slice(1).join("|");
  if(tipo==="d"){
    if(!id) return t("pg_st_otro");
    const d=(state.debts||[]).find(function(x){ return x&&String(x.id)===id; });
    return d?d.name:t("pg_st_borrada");
  }
  if(tipo==="v"){
    const g=(state.shared||[]).find(function(x){ return x&&x.viaje&&String(x.id)===id; });
    return g?g.name:t("pg_st_borrado");
  }
  return "";
}
/* Foto completa de un conflicto para mostrar antes de guardar y verificar entera al guardar (Chatin #4). */
function pagoConflictoFoto(state, bankId){
  if(!state||!bankId) return null;
  const b=String(bankId);
  const conf=pagoConflictos(state).find(function(c){ return c.bankId===b; });
  if(!conf) return null;
  const info=pagoConfirmacionesDe(state,b), confs=info.confs;
  const exp=(state.expenses||[]).find(function(e){ return e&&String(e.id)===b; })||null;
  const cargo=exp?{
    id:String(exp.id), amount:vjCents(exp.amount), date:String(exp.date||""),
    merchant:String(exp.merchant||""), note:String(exp.note||""), concept:String(exp.concept||""),
    debtId:exp.debtId||null, reciboId:exp.reciboId||null, goalId:exp.goalId||null, possibleDup:!!exp.possibleDup
  }:null;
  const importe=cargo?cargo.amount:(confs.reduce(function(m,x){ return Math.max(m,x.n||0); },0));
  const titular=String(state._historyOwner||(state._planSync&&state._planSync.owner)||(state._stateSync&&state._stateSync.owner)||"");
  const resoluciones=pagoResDe(state,b).map(function(r){ return r.k; }).sort();
  const destinos=conf.destKeys.map(function(key){
    const p=key.split("|"), tipo=p[0], id=p.slice(1).join("|");
    const cDest=confs.filter(function(x){ return x.t===tipo&&x.d===id; });
    const hasLive=cDest.length>0;
    // Un asiento de 0 es de verdad 0 (deuda con cuota, abajo): sin esto, al perder se le devolvía el cargo entero.
    let cent=cDest.some(function(x){ return !x.imp; })?cDest.reduce(function(m,x){ return Math.max(m,x.n||0); },0):importe;
    if(tipo==="d"){
      const d=id?(state.debts||[]).find(function(x){ return x&&String(x.id)===id; }):null;
      const estado=!id?"otro":!d?"borrada":d.archivedAt?"archivada":d.settledAt?"liquidada":"activa";
      const elegible=!!(d&&!d.archivedAt);
      // Lo pagado de más entre dos móviles no vuelve (`deudaSobra`).
      if(d&&hasLive) cent=Math.max(0,cent-deudaSobra(d,deudaPagadoPorId(state)[id]||0));
      const item={
        key:key, tipo:"d", id:id, nombre:d?String(d.name||""):"",
        value:d?(Number(d.value)||0):null, saldo:d?vjCents(debtBalance(d)):null,
        original:d?(Number(d.original)||0):null, monthly:d?(Number(d.monthly)||0):null,
        months:d&&d.months!=null?d.months:null, asOf:d&&d.asOf!=null?d.asOf:null,
        day:d&&d.day!=null?d.day:null, account:d?String(d.account||""):"",
        balloon:d&&d.balloon!=null?d.balloon:null, restoDe:d&&d.restoDe!=null?d.restoDe:null,
        settledAt:d&&d.settledAt||null, archivedAt:d&&d.archivedAt||null,
        estado:estado, elegible:elegible, hasLive:hasLive, cent:cent
      };
      if(elegible&&hasLive){
        item.revertSaldo=vjCents(debtBalance(deudaDevuelve(d,cent)));
      }
      if(elegible&&!hasLive&&importe>0){
        // Con cuota viva el cargo ya está contado: elegirla cierra el aviso y su saldo no se mueve.
        item.sinDescuento=deudaBajaSola(d)&&!(d.months!=null&&debtCuotasDesdeAncla(d)>=d.months);
        const bal=debtBalance(d), amt=item.sinDescuento?0:Math.min(+(importe/100).toFixed(2),bal);
        const apl=amt>0?deudaAmortizada(d,bal,amt):d;
        item.applyValue=apl.value; item.applySaldo=vjCents(debtBalance(apl));
        // Solo si queda liquidada, no la hora: con ella dentro la foto cambiaba sola a cada milisegundo y
        // «Guardar» contestaba siempre que algo había cambiado (montaje 4.26.367).
        item.applyLiquida=!!(apl.settledAt&&apl.settledAt!==d.settledAt); item.applyMonths=apl.months!=null?apl.months:null;
        item.applyCent=Math.round(amt*100);
      }
      return item;
    }
    const g=(state.shared||[]).find(function(x){ return x&&x.viaje&&String(x.id)===id; })||null;
    const estado=!g?"borrado":g.viaje.cerrado?"cerrado":"activo";
    const elegible=!!(g&&!g.viaje.cerrado);
    const pagos=g?(g.viaje.pagos||[]).filter(function(x){ return x&&String(x.bankId)===b; }).map(function(x){
      return {id:String(x.id||""), de:String(x.de||""), a:String(x.a||""), amount:vjCents(x.amount), date:String(x.date||"")};
    }):[];
    return {
      key:key, tipo:"v", id:id, nombre:g?String(g.name||""):"",
      yo:g?String(g.viaje.yo||""):"", cerrado:g?!!g.viaje.cerrado:false,
      estado:estado, elegible:elegible, hasLive:hasLive, cent:cent,
      pagos:pagos, saldos:g?viajeSaldos(g).bal:null
    };
  });
  return {
    bankId:b, titular:titular, cargo:cargo, importe:importe,
    confirmaciones:confs, resoluciones:resoluciones, destinos:destinos
  };
}
/* Guarda la elección del usuario. Comprueba la foto entera; si algo cambió, no guarda y devuelve la foto nueva.
   Guarda las cifras exactas que vio el usuario (nunca sumas relativas). «Déjala como está» guarda «sin conciliar». */
function pagoConflictoGuardar(state, foto, eleccion, ahoraOpt){
  if(!state||!foto||!foto.bankId) return {ok:false, stale:false, state:state, foto:null};
  const actual=pagoConflictoFoto(state,foto.bankId);
  if(!actual||JSON.stringify(actual)!==JSON.stringify(foto)){
    return {ok:false, stale:true, state:state, foto:actual};
  }
  const elegibles=foto.destinos.filter(function(d){ return d.elegible; });
  const winKey=eleccion&&eleccion.winKey?String(eleccion.winKey):"";
  const winDest=elegibles.find(function(d){ return d.key===winKey; })||null;
  if(elegibles.length&&!winDest) return {ok:false, stale:false, state:state, foto:actual};
  const acciones=(eleccion&&eleccion.acciones)||{};
  let estado=elegibles.length?"ok":"pend";
  const quitar=[], poner=[];
  let debts=state.debts||[], shared=state.shared||[];
  let debtsTocadas=false, sharedTocado=false;
  const ahora=Number(ahoraOpt)||Date.now();

  foto.destinos.forEach(function(df){
    if(!df.elegible) return; // Borrado/archivado/cerrado: no se toca y se conserva su rastro.
    const esGanador=winDest&&df.key===winDest.key;
    const acc=acciones[df.key]||"ajustar";
    if(esGanador){
      if(!df.hasLive){
        if(acc==="dejar"){ estado="pend"; return; }
        if(df.tipo==="d"&&(df.applyCent>0||df.sinDescuento)){
          if(df.applyCent>0) debts=debts.map(function(d){
            if(!d||String(d.id)!==df.id) return d;
            // La misma cuenta que hizo la foto, ya comprobada idéntica. Copiar los campos a mano perdía
            // `restoDe`: con el plazo agotado la hoja prometía 1 € pendiente y la deuda se quedaba en 0.
            return deudaAmortizada(d,debtBalance(d),df.applyCent/100);
          });
          debtsTocadas=true;
          poner.push(DEUDA_PAGO_OK+"|"+foto.bankId);
          poner.push(pagoDecClave(foto.bankId,pagoConfNueva(),"d",df.id,df.applyCent));
        }else{ estado="pend"; }
      }else if(df.tipo==="v"&&df.pagos&&df.pagos.length>1){
        if(acc==="dejar"){ estado="pend"; return; }
        const keepId=df.pagos[0].id;
        shared=shared.map(function(g){
          if(!g||!g.viaje||String(g.id)!==df.id) return g;
          return Object.assign({},g,{viaje:Object.assign({},g.viaje,{pagos:(g.viaje.pagos||[]).filter(function(p){
            return !(p&&String(p.bankId)===foto.bankId&&String(p.id)!==keepId);
          })})});
        });
        sharedTocado=true;
      }
      return;
    }
    // Destino perdedor elegible
    if(!df.hasLive) return;
    if(acc==="dejar"){ estado="pend"; return; }
    if(df.tipo==="d"){
      debts=debts.map(function(d){
        // La misma cuenta que hizo la foto, ya comprobada idéntica.
        return d&&String(d.id)===df.id?deudaDevuelve(d,df.cent):d;
      });
      debtsTocadas=true;
      foto.confirmaciones.filter(function(c){ return c.t==="d"&&c.d===df.id&&c.k; }).forEach(function(c){ quitar.push(c.k); });
    }else if(df.tipo==="v"){
      shared=shared.map(function(g){
        if(!g||!g.viaje||String(g.id)!==df.id) return g;
        return Object.assign({},g,{viaje:Object.assign({},g.viaje,{pagos:(g.viaje.pagos||[]).filter(function(p){ return !(p&&String(p.bankId)===foto.bankId); })})});
      });
      sharedTocado=true;
      foto.confirmaciones.filter(function(c){ return c.t==="v"&&c.d===df.id&&c.k; }).forEach(function(c){ quitar.push(c.k); });
    }
  });

  if(estado==="ok"&&winDest&&winDest.tipo==="v"){
    quitar.push(DEUDA_PAGO_OK+"|"+foto.bankId);
  }
  foto.resoluciones.forEach(function(k){ quitar.push(k); });
  const destKeys=foto.destinos.map(function(d){ return d.key; });
  poner.push(pagoResClave(foto.bankId,pagoConfNueva(),winDest?winDest.key:"",estado,ahora,destKeys));

  let out=state;
  if(debtsTocadas) out=Object.assign({},out,{debts:debts});
  if(sharedTocado) out=Object.assign({},out,{shared:shared});
  if(quitar.length) out=Object.assign({},out,reciboNoPon(out,quitar.filter(function(k,i,a){ return a.indexOf(k)===i; }),false,ahora));
  if(poner.length) out=Object.assign({},out,reciboNoPon(out,poner.filter(function(k,i,a){ return a.indexOf(k)===i; }),true,ahora));
  return {ok:true, stale:false, estado:estado, state:out, foto:pagoConflictoFoto(out,foto.bankId)};
}

function PagoConflictoView(props){ return React.createElement(PuertaTrozo,{src:"viaje.js",comp:"PagoConflictoHoja",p:props}); }
function PagoConflictoAviso({confs, state, onElegir}){
  if(!confs||!confs.length) return null;
  return React.createElement("div",{style:{display:"flex",flexDirection:"column",gap:8,margin:"10px 0"}}, confs.map(function(c){
    const sitios=c.destKeys.map(function(k){ return pagoConflictoNombreDest(state,k); }).filter(Boolean).join(", ");
    const nom=c.cargo&&(c.cargo.merchant||c.cargo.concept||c.cargo.note)||"";
    const linea=(nom?nom+" · ":"")+eur(c.importe/100);
    return React.createElement("div",{key:c.bankId,className:"v4-card vj-card","data-testid":"pago-conflicto-aviso","data-bank-id":c.bankId,style:{borderColor:"var(--coral)"}},
      React.createElement("div",{className:"vj-cobro-t",style:{color:"var(--coral)"}}, t("pg_conf_titulo")),
      React.createElement("div",{className:"meta"}, linea),
      React.createElement("div",{className:"meta"}, tf("pg_conf_en",{sitios:sitios})),
      React.createElement("button",{type:"button",className:"btn btn-primary",style:{marginTop:8,alignSelf:"flex-start"},"data-act":"pago-conf-elegir","data-bank-id":c.bankId,onClick:function(){ onElegir(c.bankId); }}, t("pg_conf_elegir")));
  }));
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
  const conPago=Object.assign({},state,{shared:state.shared.map(function(x){
    return x!==g?x:Object.assign({},x,{viaje:Object.assign({},x.viaje,{pagos:(x.viaje.pagos||[]).concat([pago])})});
  })});
  return pagoDecPon(conPago,e.id,pagoConfNueva(),"v",gid,vjCents(e.amount));
}
