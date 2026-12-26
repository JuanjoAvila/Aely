/* IMPORTAR EL HISTÓRICO DEL BANCO (Ajustes). Va fuera del index desde recorte-312 (22/12): la pantalla
   y las cuentas que solo usa ella (leer banco a banco, clasificar, deshacer) eran ~10 KiB gzip que cada
   arranque bajaba y parseaba para algo que se hace una vez. La pide la puerta común `PuertaTrozo`
   (15-import-hoja.js) al tocar la fila. Lo que también usa el sync diario (`sinComercioReal`,
   `DUP_DIAS_MS`, `cuotaCasa`…) se queda en 08-motor-bank: una sola regla para los dos. */

/* EL SAVEBACK DE TRADE REPUBLIC EN EL HISTÓRICO (2026-09-13, su captura del 12/9: «+10,34 € como
   INGRESO, cosa que no es un puto ingreso, es un gasto que se va hacia inversiones»).
   No era el signo: el payload crudo de TR trae `10.34 CRDT 2026-09-01` (abona el Saveback al
   efectivo) y `10.34 DBIT 2026-09-02` (lo saca para comprar el fondo). La app de TR solo enseña
   la compra; el histórico ofrecía el abono como ingreso. Es el par que el sync diario reconoce
   desde el 4/8 y que el histórico no miraba.
   Devuelve { entrada:{i:true}, salida:{i:true} } sobre `cands`; una salida empareja UNA entrada.
   La salida se busca entre los candidatos y, si no, entre lo ya guardado. Sin `rewardInv` a
   propósito (voto de Cursor): en el histórico nadie garantiza que esté puesto, y un ingreso sin
   nombre + un gasto del mismo banco y céntimo en 10 días es mucho más raro que el Saveback, que
   es TODOS los meses. */
function histParesCashback(cands, expenses){
  const out={ entrada:{}, salida:{} }, usada={};
  (cands||[]).forEach(function(x,i){
    if(!x || x.kind!=="in") return;
    const j=cands.findIndex(function(y,k){ return y && !out.salida[k] && y.kind!=="in" && esGemeloCashback(x, y); });
    if(j>=0){ out.salida[j]=out.entrada[i]=1; return; }
    const k=(expenses||[]).findIndex(function(e,n){ return e && !usada[n] && e.amount>0 && esGemeloCashback(x, { date:e.date, amount:e.amount, ent:expenseBankOf(e) }); });
    if(k>=0) usada[k]=out.entrada[i]=1;
  });
  return out;
}

/* IMPORTAR HISTÓRICO — cuándo dos candidatos son la MISMA factura (2026-07-31, caso real: -9k
   en Revolut de golpe). Un recibo recurrente aparece una vez por mes en el extracto; si cada mes
   creara su Fijo, el motor (`monthNetForAccount`) restaría el importe tantas veces como meses,
   todos los meses. Clave: comercio normalizado + importe + banco, SIN fecha. La usa
   `histFijosFromSelection` para crear un solo Fijo por recibo. Antes la usaba también un
   descarte de duplicados dentro del lote, retirado en FIN-02 (9/9) porque tiraba pagos reales
   de meses distintos; se borró en la auditoría de tamaño del 12/12 al no tener ya llamada. */
function histReciboDupKey(x){
  const norm=String((x&&x.merchant)||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g," ").trim();
  return norm+"|"+((x&&x.amount)||0)+"|"+((x&&x.ent)||"");
}

/* IMPORTAR HISTÓRICO — duplicados contra lo que YA GUARDASTE (2026-08-03, petición suya: que esta
   pantalla compare como el import de Excel en vez de esconder gastos sin explicar por qué faltan).
   Esto compara cada candidato contra `state.expenses`, con el MISMO criterio que usa el
   import de Excel (`hojaClave`, 15-import-hoja.js): día + importe (con el signo de dentro de la
   app: gasto positivo, ingreso negativo) + comercio normalizado. El ext_id exacto (mismo apunte
   literal que ya trajo el sync diario) se sigue filtrando ANTES, en `BankHistoryImport.search()`,
   en silencio — no hay ambigüedad ahí. Aquí solo entran los que coinciden "por casualidad de
   datos" sin ext_id, que es donde de verdad hace falta que el usuario VEA la comparación en vez de
   fiarse de un descarte mudo.

   ⚠ EL COMERCIO DE LO YA GUARDADO ES `obName` SI EXISTE (medida Cursor 10/9, (c) del histórico).
   El sync diario (`importObExpenses`) clavea con `obName||merchant` para que renombrar no rompa
   el dedup. Aquí se indexaba solo `merchant`: tras renombrar un «Movimiento» de TR (sin ext_id),
   el histórico volvía a ver el nombre del banco y lo marcaba NUEVO. Misma regla que el sync —
   cero cambio de identidad en la nube. */
/* ⚠ EL DÍA, EN HORA LOCAL — LA TERCERA COPIA DE LA MISMA REGLA (2026-09-12).
   Esto era `String(dt).slice(0,10)`, o sea el día **UTC** del texto guardado. En España, un
   gasto hecho entre las 00:00 y las 02:00 se guarda con un ISO del día ANTERIOR: el histórico
   comparaba el día 4 contra el día 5 que manda el banco y **lo daba por nuevo estando ya
   apuntado**. Es su rechazo del 12/9 de `historico-la-lista`: «están TODOS apuntados
   correctamente, así que los que salen que no son repetidos sí que lo son».
   Es EXACTAMENTE el fallo que ya se arregló dos veces: en las cabeceras de Gastos (el mismo día
   salía dos veces) y en el orden a mano (arrastrar un gasto de madrugada no hacía nada). La
   regla buena ya existe y vive en `00-core`: `dayKey` / `diaDeGasto`. Aquí quedaba la tercera
   copia sin migrar. Ver [[misma-regla-en-dos-sitios]] y [[dia-local-no-utc]]. */

function histCandDupKey(dt, amountSigned, merchant){
  const dia=dayKey(new Date(dateMs(dt)));
  const norm=String(merchant||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g," ").trim();
  return dia+"|"+Math.round(amountSigned*100)+"|"+norm;
}
// La prueba BOOK pertenece a esta respuesta, incluso si su fila ya guardada se filtra.
const histBookResponses=new WeakMap();
function histDifferentBankRef(x,e){
  return !!(x.bookRef && x.id && e.extId && !obRefFabricada(e.extId) && esFilaDeBanco(e) &&
    expenseBankOf(e)===x.ent && String(x.id)!==String(e.extId));
}
function histDistinctBookRef(x,e){
  const books=histBookResponses.get(x);
  return histDifferentBankRef(x,e) && !!(e.obPendingRef || (books&&books.has(obReferenceKey(x.ent,e.extId,e.amount))));
}
function histDeletedBookRefs(state){
  const deleted=new Set((state&&state.deleted)||[]), refs=new Set(), slots=new Set();
  ((state&&state.gemelos)||[]).forEach(function(g){
    if(g && g.aviso==="" && g.bankRef && (deleted.has(g.banco)||deleted.has(bankDeletionLegacyKey(g)))){
      // Igual que el diario (PR 272): una lápida v2 lleva el signo de la referencia, así que borrar la compra R1
      // no esconde la devolución R1; la antigua (sin v2) sigue valiendo para cualquier signo.
      const scoped=!deleted.has(bankDeletionLegacyKey(g));
      refs.add(g.bankRefV===2&&[-1,0,1].includes(g.bankRefSign)?obReferenceKey(bankDeletionScope(g,scoped),g.bankRef,g.bankRefSign):(g.ent||"")+"|"+g.bankRef);
      slots.add((g.ent||"")+"|"+(scoped?g.banco:bankDeletionLegacyKey(g)));
    }
  });
  return {refs:refs,slots:slots};
}
// Prepara los mismos candidatos que importa la pantalla, antes de seleccionar. Conserva
// ordinales conocidos y reserva los borrados con referencia, igual que el importador diario.
function histDeletedRefHit(deleted, x){
  if(!deleted||!x||x.id==null) return false;
  return deleted.refs.has(x.ent+"|"+x.id) || deleted.refs.has(obReferenceKey(x.ent,x.id,x.kind==="in"?-Math.abs(x.amount||0):Math.abs(x.amount||0))) || deleted.refs.has(obReferenceKey(expenseKnownIdentity({source:"ob-hist",ent:x.ent,obAcc:x.obAcc}),x.id,x.kind==="in"?-Math.abs(x.amount||0):Math.abs(x.amount||0)));
}
function histNumberBookRefs(cands, expenses, deleted){
  const booked=(cands||[]).filter(function(x){ return x.bookRef && !histDeletedRefHit(deleted,x); });
  if(!booked.length) return;
  const seed=expenses||[];
  const numbered=expenseBankIdOrdinals(seed.concat(booked.map(function(x){
    return {date:x.stamp,amount:x.kind==="in"?-x.amount:x.amount,merchant:x.merchant,source:"ob-hist",ent:x.ent,extId:x.id,obOrd:x.obOrd,obAcc:x.obAcc};
  })),deleted ? function(e,n){
    return deleted.slots.has((expenseBankOf(e)||"")+"|"+keyOfExpense(Object.assign({},e,{obOrd:n})))||deleted.slots.has((expenseBankOf(e)||"")+"|"+expenseDeletionKey(Object.assign({},e,{obOrd:n})));
  } : null);
  booked.forEach(function(x,i){const e=numbered[seed.length+i];x.stamp=e.date;x.obOrd=obOrdinalOf(e);});
}
function histCandExisting(cands, expenses){
  // 1:1 como usadoDup del sync diario (agujero H): dos candidatos contra UN guardado
  // solo marcan uno; el mapa 1:N antiguo marcaba los dos y el preview mentía.
  const porClave={};
  (expenses||[]).forEach(function(e){
    // Misma regla que importObExpenses.nameForKey: lo que dijo el banco, no el renombrado.
    const nombre=e.obName!=null ? e.obName : (e.merchant||"");
    const k=histCandDupKey(e.date, e.amount, nombre);
    (porClave[k]=porClave[k]||[]).push(e);
  });
  const out={};
  (cands||[]).forEach(function(x,i){
    if(!x) return;
    const signed = x.kind==="in" ? -Math.abs(x.amount) : Math.abs(x.amount);
    const list=porClave[histCandDupKey(x.date, signed, x.merchant)];
    if(!list || !list.length) return;
    /* ⚠ SIN COMERCIO, EL BANCO TIENE QUE CUADRAR (2026-09-12, salido de un test).
       La clave es dia|importe|comercio y NO lleva banco. Con un comercio de verdad da igual —el
       nombre ya distingue—, pero cuando TR manda «Movimiento» el nombre no distingue NADA: un
       «Movimiento» de Revolut del mismo dia e importe se comia el de Trade Republic y la fila
       salia como «ya lo tienes apuntado» estando sin apuntar. Es el mismo susto que ya se
       arreglo en el sync diario —«sin filtrar banco, un Revolut de 23 € se comia un TR»— y que
       alli se resolvio filtrando por `expenseBankOf`. Aqui faltaba.
       Marcar de MENOS deja una fila duplicada, que se ve y se borra; marcar de MAS esconde un
       gasto de verdad, que no se ve. Por eso el filtro solo aprieta donde no hay nombre. */
    const idx=list.findIndex(function(e){
      return !histDistinctBookRef(x,e) && (!sinComercioReal(x.merchant) || !x.ent || expenseBankOf(e)===x.ent);
    });
    if(idx<0) return;
    const e=list[idx];
    // Una referencia sin prueba BOOK no identifica cuál de varios candidatos sería el mismo.
    // Todos quedan visibles para decidir; los emparejamientos ciertos siguen siendo 1:1.
    out[i]=histDifferentBankRef(x,e) ? e : list.splice(idx,1)[0];
  });
  return out;
}

/* «PUEDE QUE YA LO TENGAS» — el de arriba compara al DIA EXACTO; este es la red de debajo, y
   solo para candidatos SIN comercio de verdad (ver `sinComercioReal`: TR manda «Movimiento»).
   Mismo banco, mismo importe al centimo, dentro de ±3 dias, y 1:1 — un guardado solo puede
   emparejar con UN candidato, igual que `usadoDup` en el sync.

   ⚠ NO devuelve «repetido», devuelve «puede que». La diferencia no es de matiz: ensanchar a ±3
   dias PUEDE tapar un gasto de verdad del mismo importe en dias seguidos —dos cafes iguales
   existen— y eso seria peor que el fallo que arregla. El paso 6 de la tanda que el aprobo lo
   dice con todas las letras: «lo que NO puede pasar es que te marque como repetido algo que no
   tienes». Sale desmarcado y con su etiqueta, y decide el.

   Se le pasan los YA casados exactos para no contarlos dos veces, y los avisos ya reclamados por
   otro apunte del banco (`avisosEmparejados`, 12/10/2026): un aviso empareja UNA vez, también
   desde el histórico. */
function histCandCercanos(cands, expenses, yaExactos, emparejados){
  const usados={};
  (yaExactos ? Object.keys(yaExactos) : []).forEach(function(i){
    const e=yaExactos[i]; const j=(expenses||[]).indexOf(e); if(j>=0) usados[j]=1;
  });
  const out={};
  (cands||[]).forEach(function(x,i){
    if(!x) return;
    if(yaExactos && yaExactos[i]) return;          // ya casa al dia exacto: ese manda
    if(!sinComercioReal(x.merchant)) return;       // con nombre de verdad, la fecha no es lo unico
    if(!x.ent) return;
    const ms=parseDate(x.date).getTime();
    const signed = x.kind==="in" ? -Math.abs(x.amount||0) : Math.abs(x.amount||0);
    const hit=(expenses||[]).findIndex(function(e,j){
      if(usados[j] || !e) return false;
      if(histDistinctBookRef(x,e)) return false;
      if(expenseBankOf(e)!==x.ent) return false;
      if(Math.abs((e.amount||0)-signed)>0.005) return false;
      if(Math.abs(dateMs(e.date)-ms)>DUP_DIAS_MS) return false;
      return !(emparejados && avisoYaEmparejado(emparejados, e));
    });
    if(hit<0) return;
    if(!histDifferentBankRef(x,expenses[hit])) usados[hit]=1;
    out[i]=expenses[hit];
  });
  return out;
}

/* SONDA HIST-DUP (c) 10/9 — SOLO MEDIDA. No cambia clasificación ni identidad.
   BLOQUEADOR Codex 10/9: NO reclasificar un out distinto (p. ej. sin `card`) — mediría un
   fallo inventado por la sonda. Entrada = candidatos + classRows YA calculados en Buscar.
   Contadores de descarte = los del flatten real (`histFlattenHistoryLinks`).
   `coincideDayAmt` = coincidencia día+|importe| de diagnóstico, NO identidad.
   `count` de bank-sync = all.length del Edge, no total garantizado del banco.
   Truncado: solo flags explícitos del servidor; minDate>dateFrom se reporta aparte
   (heurística de la UI; no prueba truncado por sí sola). */

function bankRateUntil(bank){
  const map=bankRateMap(), n=Number(map[bankRateKey(bank)]||0);
  return isFinite(n)?n:0;
}

/* UN BANCO POR PETICION (17/9/2026). `bank-sync` tiene un reloj global de 60 s. Al poner los
   enlaces en cola para no provocar 429, el segundo heredaba lo que hubiese dejado el primero:
   Sabadell podia completar sus paginas y Caixa ni siquiera recibia una llamada. La cola sigue
   siendo estricta, pero cada banco abre su propia invocacion Edge y estrena reloj. Un fallo se
   convierte en un link fallido para conservar y enseñar los resultados de los demas. */
async function histReadBanksSerial(readOne, dateFrom, aspsps){
  const names=[], seen={};
  (aspsps||[]).forEach(function(name){
    const key=String(name||"").trim().toLowerCase();
    if(key&&!seen[key]){ seen[key]=1; names.push(name); }
  });
  const out={ok:true,history:true,dateFrom:dateFrom,links:[]};
  for(let i=0;i<names.length;i++){
    const name=names[i];
    try{
      const r=await readOne(dateFrom,[name]);
      const wanted=String(name).trim().toLowerCase();
      const got=(r&&Array.isArray(r.links)?r.links:[]).filter(function(l){
        return String((l&&l.aspsp)||"").trim().toLowerCase()===wanted;
      });
      if(got.length) out.links=out.links.concat(got);
      else out.links.push({aspsp:name,ok:false,error:"unavailable",accounts:[]});
      if(r&&(r.truncated||r.truncatedAt)){ out.truncated=true; if(r.truncatedAt) out.truncatedAt=r.truncatedAt; }
    }catch(e){ out.links.push({aspsp:name,ok:false,error:"unavailable",accounts:[]}); }
  }
  return out;
}
/* Mismo pipeline que BankHistoryImport.search() al aplanar links → candidatos. */
function histFlattenHistoryLinks(res, expenses, allow){
  allow=allow||{};
  const seen={}, seenLegacy={}; (expenses||[]).forEach(function(e){
    if(!e.extId) return;
    const bank=expenseBankOf(e)||e.ent||"";
    if(bank) seen[obReferenceKey(bank,e.extId,e.amount)]=1;
    else seenLegacy[obReferenceKey("",e.extId,e.amount)]=1;
  });
  let bankReported=0, bankPayload=0, skippedAllow=0, skippedBad=0, skippedExt=0, skippedUniq=0, acctAtCap=0;
  const out=[], groups={}, groupOrder=[], books=new Set();
  const kOf=function(dt,am,mc){ return String(dt).slice(0,10)+"|"+am+"|"+(mc||""); };
  const quality=function(tx){ return (tx.ext_id?2:0)+(/book|post/i.test(String(tx.status||""))?1:0); };
  const bookRef=function(tx){ return !!(tx.ext_id && String(tx.status||"").toUpperCase()==="BOOK"); };
  ((res&&res.links)||[]).forEach(function(lk){
    const ent=entFromAspsp(lk&&lk.aspsp);
    const accts=(lk&&lk.accounts)||[];
    // Siempre contamos lo que Edge declara (count=all.length en el repo; no es total del banco).
    accts.forEach(function(ac){
      const txs=(ac&&ac.transactions)||[];
      const n=(typeof ac.count==="number") ? ac.count : txs.length;
      bankReported+=n;
      bankPayload+=txs.length;
      if(n>=2000) acctAtCap++;
    });
    // Fuera de allow: mismo silencio que search() — no entran a candidatos.
    if(ent && Object.keys(allow).length && !allow[ent]){
      accts.forEach(function(ac){ skippedAllow+=((ac&&ac.transactions)||[]).length; });
      return;
    }
    const entKey=ent || ("aspsp:"+String((lk&&lk.aspsp)||"desconocido").toLowerCase().replace(/\s+/g,"_"));
    const entLabel=ent ? (typeof entOf==="function" ? entOf(ent).label : ent) : (String((lk&&lk.aspsp)||"").trim()||null);
    accts.forEach(function(ac,ai){
      // Dos cuentas del mismo banco pueden tener el mismo cargo el mismo día. La cuenta forma
      // parte de la identidad; una repetición de paginación sí conserva la misma cuenta.
      const obAcc=ac&&(ac.iban||ac.uid);
      const acct=entKey+"|"+(obAcc||("#"+ai));
      ((ac&&ac.transactions)||[]).forEach(function(tx){
        const dt=String(tx.date||"").slice(0,10), am=Number(tx.amount)||0;
        if(!dt || !am){ skippedBad++; return; }
        // Con signo: una devolución BOOK de la misma referencia no prueba la compra (PR 272).
        if(bookRef(tx)) books.add(obReferenceKey(entKey,tx.ext_id,am));
        const isIn=am<0, abs=Math.abs(am);
        // El fallback no se traduce: también forma parte de la identidad que comparte el sync
        // diario. Si dependiera del idioma, el mismo ingreso cabría dos veces en la nube.
        const merchant=tx.merchant||(isIn?"Ingreso":"Compra");
        /* ⚠ EL BANCO VA EN LA CLAVE, Y NO ESTABA (2026-09-12 noche, medido con la sonda).
           Esta clave existe para no meter DOS VECES la misma transaccion si el banco la manda
           repetida. Pero no llevaba el banco dentro, asi que un cargo de Sabadell y otro de
           Trade Republic del mismo dia, mismo importe y sin comercio —que es lo normal: TR no
           manda comercio— eran «la misma» y el segundo se tiraba EN SILENCIO.

           Su telemetria de las 19:25, con los tres meses pedidos:

               bankReported 1230 · llegan 106 · skippedUniq 1104

           Mil ciento cuatro filas a la basura de mil doscientas treinta. Y a las 19:23, con
           menos datos, skippedUniq 0. Eso es exactamente lo que el describio: «salieron cosas
           del Sabadell y nada de Trade Republic; le doy otra vez y sale TR y Revolut y todo
           genial, PEROOOOO desaparecio el Sabadell, me marca 0». No desaparecia el banco: se lo
           comia el primero que pasara por aqui con la misma fecha e importe.

           Es la MISMA familia que los otros dos de hoy: una clave de identidad sin banco. */
        const cloudK=entKey+"|"+kOf(dt,isIn?-abs:abs,merchant);
        let g=groups[cloudK]; if(!g){ g=groups[cloudK]={rows:[],byAcct:{},refs:new Set()}; groupOrder.push(cloudK); }
        const row={tx:tx,dt:dt,abs:abs,isIn:isIn,merchant:merchant,entKey:entKey,entLabel:entLabel,acct:acct,obAcc:obAcc};
        const refKey=acct+"|"+String(tx.ext_id);
        const prevI=g.byAcct[acct];
        if(prevI!=null){
          // Solo dos BOOK con referencias distintas demuestran dos cargos de la misma cuenta.
          // PDNG/legacy conservan la elección anterior del candidato de mayor calidad.
          if(bookRef(tx) && bookRef(g.rows[prevI].tx) && !g.refs.has(refKey)){
            g.refs.add(refKey); g.rows.push(row); return;
          }
          skippedUniq++;
          if(quality(tx)>quality(g.rows[prevI].tx) || (bookRef(tx)&&!bookRef(g.rows[prevI].tx))){
            g.rows[prevI]=row;
            if(bookRef(tx)) g.refs.add(refKey);
          }
          return;
        }
        g.byAcct[acct]=g.rows.length;
        g.rows.push(row);
        if(bookRef(tx)) g.refs.add(refKey);
      });
    });
  });
  groupOrder.forEach(function(cloudK){
    const g=groups[cloudK];
    g.rows.sort(function(a,b){
      return g.byAcct[a.acct]-g.byAcct[b.acct] || (bookRef(a.tx)&&bookRef(b.tx) ? String(a.tx.ext_id).localeCompare(String(b.tx.ext_id)) : 0);
    });
    g.rows.forEach(function(row,slot){
      const tx=row.tx;
      out.push({
        id:tx.ext_id||null, date:row.dt, amount:row.abs,
        merchant:row.merchant,
        ...(tx.mcc?{mcc:tx.mcc}:{}),
        ...(tx.concept?{concept:tx.concept}:{}),
        note:tx.note||"", card:!!tx.card, ent:row.entKey, entLabel:row.entLabel,
        ...(bookRef(tx)?{bookRef:true,obOrd:slot+1}:{}),
        ...(row.obAcc?{obAcc:row.obAcc}:{}),
        ...(obIsPending(tx)?{obPending:true}:{}),
        stamp:bookRef(tx) ? fechaConOrdinal(histDate(row.dt),slot+1) : (slot ? histDate(row.dt,"ob-slot|"+cloudK+"|"+slot) : histDate(row.dt)),
        kind:row.isIn?"in":"out"
      });
    });
  });
  // Reutiliza la identidad del diario antes de filtrar referencias ya importadas: una lectura
  // truncada con solo B debe reservar la ranura de A que ya está en local o bajó de la nube.
  histNumberBookRefs(out,expenses);
  out.forEach(function(x){histBookResponses.set(x,books);});
  for(let i=out.length-1;i>=0;i--){
    const x=out[i];
    // La clave de referencia lleva el signo (PR 272): `amount` ya es absoluto aquí, así que se reconstruye con `kind`
    // (antes de integrar PR 275 el filtro iba antes de perder el signo y comparaba con obReferenceKey).
    const signed=x.kind==="in"?-x.amount:x.amount;
    if(x.id && (seen[obReferenceKey(x.ent,x.id,signed)]||seenLegacy[obReferenceKey("",x.id,signed)])){ skippedExt++;out.splice(i,1); }
  }
  out.sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
  return {
    out:out,
    stats:{
      bankReported:bankReported, bankPayload:bankPayload,
      skippedAllow:skippedAllow, skippedBad:skippedBad, skippedExt:skippedExt, skippedUniq:skippedUniq,
      acctAtCap:acctAtCap
    }
  };
}

/* La tabla deduplica por fecha COMPLETA pero el histórico solo trae el día. Sin `k` se conserva
   EXACTAMENTE el antiguo mediodía local: también es la red de la nube contra un sync diario o una
   importación previa que el estado local todavía no conoce. Solo una segunda fila que chocaría
   usa una hora sintética —nunca se enseña— por grupo+ranura. */
function histDate(d,k){
  d=String(d||"").slice(0,10); k=String(k||"");
  const legacy=new Date(d+"T12:00:00").toISOString();
  if(!k) return legacy;
  let h=0; for(const c of k) h=h*33+c.charCodeAt()>>>0;
  // UTC estabiliza la excepción ante DST; un milisegundo evita el remoto caso de casar `legacy`.
  let ms=+new Date(d+"T06:00:00Z")+(h%432e5);
  if(new Date(ms).toISOString()===legacy) ms++;
  return new Date(ms).toISOString();
}

/* Contadores sobre el flatten + classRows REALES (no volver a clasificar otro conjunto). */
function histDupProbe(opts){
  opts=opts||{};
  const out=opts.out||[];
  const classRows=opts.classRows||[];
  const expenses=opts.expenses||[];
  const stats=opts.stats||{};
  const dateFrom=opts.dateFrom||null;
  const res=opts.res||null;
  const byDayAmt={};
  expenses.forEach(function(e){
    const k=String(e.date||"").slice(0,10)+"|"+Math.round(Math.abs(Number(e.amount)||0)*100);
    byDayAmt[k]=(byDayAmt[k]||0)+1;
  });
  let nuevos=0, dups=0, coincideDayAmt=0;
  classRows.forEach(function(row,i){
    if(!row) return;
    if(row.status==="dup"){ dups++; return; }
    nuevos++;
    const x=out[i]; if(!x) return;
    const k=String(x.date).slice(0,10)+"|"+Math.round(Math.abs(x.amount)*100);
    if(byDayAmt[k]){ coincideDayAmt++; byDayAmt[k]--; }
  });
  let minDate=null;
  out.forEach(function(x){ if(!minDate||x.date<minDate) minDate=x.date; });
  const truncExplicit=!!(res&&(res.truncated||res.truncatedAt));
  // Heurística de la UI (agujero F): no equivale a truncado del servidor.
  const uiMinAfterFrom=!!(minDate && dateFrom && minDate>dateFrom);
  return {
    bankReported:stats.bankReported||0,
    bankPayload:stats.bankPayload||0,
    llegan:out.length,
    nuevos:nuevos,
    dups:dups,
    coincideDayAmt:coincideDayAmt,
    skippedAllow:stats.skippedAllow||0,
    skippedBad:stats.skippedBad||0,
    skippedExt:stats.skippedExt||0,
    skippedUniq:stats.skippedUniq||0,
    acctAtCap:stats.acctAtCap||0,
    truncExplicit:truncExplicit,
    uiMinAfterFrom:uiMinAfterFrom,
    minDate:minDate,
    dateFrom:dateFrom,
    expensesN:expenses.length,
    pullCappedLikely:expenses.length>=2000
  };
}

/* IMPORT HISTÓRICO — clasificar / construir / deshacer (tanda motor, 2026-09-08).
   Puros: no escriben nube ni mutan state. UI orquesta en tandas siguientes. */
function histMatchesModeled(state, cand){
  if(!cand || cand.kind==="in" || cand.card) return null;
  const d=parseDate(cand.date);
  if(!d || !isFinite(d.getTime())) return null;
  const ym=d.getMonth()+1, yy=d.getFullYear();
  const amount=Math.abs(cand.amount||0);
  const merchant=cand.merchant||"";
  const ent=cand.ent;
  const modeled=[];
  const push=function(e,name,amt,id){ if(e&&amt>0) modeled.push({ent:e,name:name,amount:amt,id:id||null}); };
  (state.fixed||[]).forEach(function(f){ if(occursIn(f,ym,yy)) push(accOf(f), f.name, occAmountIn(f,ym,yy), f.id); });
  // Las DEUDAS ya no se descartan aquí (4.22.0): entran en «Deudas» por `histCuotasDeDeuda`.
  (state.oneoffs||[]).forEach(function(o){ if(oneoffOccurs(o,yy,ym)) push(o.account||"sabadell", o.name||"Cargo", o.amount||0, o.id); });
  const hits=modeled.filter(function(mm){ return mm.ent===ent && recAmtClose(mm.amount,amount) && recNameMatch(mm.name,merchant); });
  return hits.length ? hits : null;
}
/* La fila de Gastos que deja «Importar histórico» para un candidato con destino Gasto. Es lo que
   usa la pantalla, aquí para poder probarlo sin abrirla: si el candidato es el cargo de un
   recibo lleva `reciboId`, y entonces no mueve ninguna cifra. */
function histFilaGasto(x, c, cat, batchId){
  const e={ id:mcExpenseId(), date:x.stamp||histDate(x.date), merchant:x.merchant, amount:Math.abs(x.amount), category:cat, source:"ob-hist", ent:x.ent, importBatchId:batchId };
  if(c&&c.reciboId) e.reciboId=c.reciboId;
  if(x.id) e.extId=x.id;
  if(x.obOrd>1) e.obOrd=x.obOrd;
  if(x.obAcc) e.obAcc=x.obAcc;
  if(x.obPending) e.obPending=true;
  return e;
}
function histSignSuspectByBank(cands){
  const by={};
  (cands||[]).forEach(function(x){
    if(!x||!x.ent) return;
    by[x.ent]=by[x.ent]||{in:0,n:0};
    by[x.ent].n++;
    if(x.kind==="in") by[x.ent].in++;
  });
  const flagged={};
  Object.keys(by).forEach(function(ent){
    const b=by[ent];
    if(b.n>=3 && (b.in/b.n)>0.7) flagged[ent]=true;
  });
  return flagged;
}
/* LAS CUOTAS DE MESES PASADOS, EN «DEUDAS» (4.22.0, 2ª tanda de su idea del 12/9).
   Antes el histórico TIRABA la cuota que casaba por nombre (`histMatchesModeled` → dup "modeled")
   y dejaba entrar como gasto normal las que no — que en sus datos eran todas. Ahora usa la MISMA
   regla que la pasada diaria (`cuotaCasa`): una por deuda y mes, contando lo que ya tiene marcado
   y lo que entra en este lote, y solo dentro de la ventana de `CUOTA_MESES`.
   Solo mira candidatos que de otro modo entrarían nuevos. → { índice: debtId }. */
function histCuotasDeDeuda(cands, state, saltar){
  const debts=((state&&state.debts)||[]).filter(function(d){ return d && d.id && debtCuotaReciente(d); });
  const out={};
  if(!debts.length) return out;
  const desde=cuotaDesdeMs();
  const usada=cuotasUsadas(debts, state&&state.expenses);
  const posibles=[];
  (cands||[]).forEach(function(x,i){
    if(!x || x.kind==="in" || (saltar&&saltar(i))) return;
    const ms=dateMs(String(x.date||"").slice(0,10)+"T12:00:00");
    if(!(ms>=desde)) return;
    debts.forEach(function(d){
      const c=cuotaCasa(d, x.ent, Math.abs(x.amount||0), x.merchant||"", ms);
      if(c && debtCuotaDelPlazo(d, c.key)) posibles.push({ i:i, d:d, key:c.key, score:c.score });
    });
  });
  posibles.sort(function(a,b){ return a.score-b.score; });
  posibles.forEach(function(p){
    if(usada[p.key] || out[p.i]) return;
    usada[p.key]=1; out[p.i]=p.d.id;
  });
  return out;
}
/* YA CONTESTADO «ES EL MISMO»: NO ES NUEVO (12/10/2026, revisión de la entrega 1). Al contestar
   «es el mismo» la fila del banco se va y queda su lápida (y, desde esta versión, el vínculo con su
   aviso en `gemelos`). El histórico no miraba ninguna de las dos: con el aviso ya reclamado, el
   «puede que ya lo tengas» tampoco saltaba y el cargo salía NUEVO y premarcado. Medido sobre tres
   meses de uso: 187 de 195 candidatos; entraban con lápida, invisibles en la lista pero restando
   del saldo de la cuenta diaria (2.244 €) y resubidos en cada pull. La clave es la que tendría la
   fila que crea la importación. Las lápidas antiguas sin referencia conservan su alcance;
   un borrado con bankRef solo retira su referencia y reserva su ordinal. */
function histCandLapidas(cands, state, deletedBooks){
  deletedBooks=deletedBooks||histDeletedBookRefs(state);
  const claves={};
  ((state&&state.deleted)||[]).forEach(function(k){ claves[k]=1; });
  ((state&&state.gemelos)||[]).forEach(function(g){ if(g&&g.banco) claves[g.banco]=1; });
  const out={};
  if(!Object.keys(claves).length) return out;
  (cands||[]).forEach(function(x,i){
    if(!x) return;
    const signed = x.kind==="in" ? -Math.abs(x.amount||0) : Math.abs(x.amount||0);
    const e={date:x.stamp||histDate(x.date),amount:signed,merchant:x.merchant||(x.kind==="in"?"Ingreso":"Compra"),source:"ob-hist",ent:x.ent,extId:x.id,obOrd:x.obOrd,obAcc:x.obAcc};
    const legacy=keyOfExpenseLegacy(e);
    if((claves[legacy] && !(x.bookRef&&deletedBooks.slots.has(x.ent+"|"+legacy))) ||
      expenseIsTombstoned(e,claves) || histDeletedRefHit(deletedBooks,x)) out[i]=true;
  });
  return out;
}
function histClassifyCandidates(cands, state){
  state=state||{};
  const deletedBooks=histDeletedBookRefs(state);
  if(deletedBooks.slots.size) histNumberBookRefs(cands,state.expenses,deletedBooks);
  const existing=histCandExisting(cands, state.expenses);
  const lapidas=histCandLapidas(cands, state, deletedBooks);
  // Un candidato con lápida tampoco puede llevarse un aviso como «cercano»: ya se contestó.
  const cercanos=histCandCercanos(cands, state.expenses, Object.assign({},existing,lapidas), avisosEmparejados(state));
  const daily=(state.accounts||[]).find(function(a){ return accDaily(a); });
  const pares=histParesCashback(cands, state.expenses);
  const cuotas=histCuotasDeDeuda(cands, state, function(i){ return !!(existing[i] || lapidas[i] || cercanos[i] || pares.entrada[i] || pares.salida[i]); });
  const rows=(cands||[]).map(function(x,i){
    if(!x) return null;
    if(!lapidas[i] && existing[i] && histDifferentBankRef(x,existing[i]))
      return { status:"maybe", reason:"cercano", match:existing[i], defDest:null, suggestRecibo:false, category:null };
    // `cashback-par`: el abono del Saveback con su compra gemela (ver `histParesCashback`).
    if(existing[i] || lapidas[i] || (!cercanos[i] && pares.entrada[i])) return { status:"dup", reason:(existing[i]||lapidas[i])?"existing":"cashback-par", match:existing[i]||null, defDest:null, suggestRecibo:false, category:null };
    if(cercanos[i]) return { status:"maybe", reason:"cercano", match:cercanos[i], defDest:null, suggestRecibo:false, category:null };
    /* Aquí iba `recibDup[i] → dup, motivo "recibo-lote"` (FIN-02, retirado el 2026-09-09).
       El descarte comparaba comercio+importe+banco SIN FECHA (`histReciboDupKey`), así que tres recibos de
       luz de junio, julio y agosto eran "el mismo": entraba uno y los otros dos se quedaban
       desmarcados como repetidos. Eran DOS MESES DE PAGOS REALES perdidos al importar el
       histórico. El extracto del banco manda: si lista tres cargos, hubo tres cargos.
       La protección que este guardo decía dar —no crear tres Fijos idénticos, y un Fijo se
       cobra TODOS los meses para siempre en `monthNetForAccount`— nunca vivió aquí de
       verdad: la pantalla crea un Fijo por fila marcada y el usuario podía marcar también
       las descartadas. Ahora esa garantía existe y está en `histFijosFromSelection`. */
    /* El cargo de un recibo del Plan ya no es un «repetido» sin marcar (12/10/2026): es una fila
       nueva, marcada, que entra en Gastos con `reciboId` y no mueve ninguna cifra. Casa con el
       mismo predicado con que antes se daba por repetido; `firme` solo decide cómo se rotula. */
    const modeled=histMatchesModeled(state, x);
    if(modeled){
      const fila={ date:x.stamp||histDate(x.date), merchant:x.merchant||"Compra", amount:Math.abs(x.amount||0), source:"ob-hist", ent:x.ent };
      const rid=reciboParaCargo(state, modeled, fila, null);
      if(!rid) return { status:"dup", reason:"modeled", match:modeled[0], defDest:null, suggestRecibo:false, category:null };
      const conFila=Object.assign({}, state, { expenses:[Object.assign(fila,{reciboId:rid})].concat(state.expenses||[]) });
      return { status:"new", reason:"recibo", match:modeled.find(function(mm){ return mm.id===rid; }), defDest:"gasto", suggestRecibo:false,
        category:categoryOfBankTx(x), reciboId:rid, firme:cargoDeReciboFirme(fila, conFila) };
    }
    // Cuota de una deuda: entra como gasto en «Deudas», nunca como Fijo (ya está en el Plan).
    if(cuotas[i]) return { status:"new", reason:null, match:null, defDest:"gasto", suggestRecibo:false, category:"deudas", debtId:cuotas[i] };
    if(x.kind==="in"){
      const tx={ amount:-Math.abs(x.amount||0), merchant:x.merchant, ent:x.ent, date:x.date };
      const cat=esTraspasoPropio(state, tx) ? (typeof TRASPASO_CAT!=="undefined"?TRASPASO_CAT.id:"traspaso") : (typeof INGRESO_CAT!=="undefined"?INGRESO_CAT.id:"ingreso");
      const ahogar=aporteHogarMarca(state, tx, cat);
      if(ahogar) return { status:"new", reason:null, match:null, defDest:"ingreso", suggestRecibo:false, category:ahogar.category, hogarMes:ahogar.hogarMes };
      return { status:"new", reason:null, match:null, defDest:"ingreso", suggestRecibo:false, category:cat };
    }
    const amt=Math.abs(x.amount||0);
    const esAporte=!!(daily && daily.ent===x.ent && daily.monthlyInvest>0 && Math.abs(amt-daily.monthlyInvest)<0.01);
    const cat=(esAporte || pares.salida[i]) ? "inversion" : categoryOfBankTx(x);
    // Híbrido C: default Gasto; recibo solo si el usuario lo marca (suggestRecibo).
    return { status:"new", reason:null, match:null, defDest:"gasto", suggestRecibo:!x.card, category:cat };
  });
  rows.forEach(function(c,i){
    const x=cands[i];
    if(x&&(x.bookRef||x.obPending||x.obAcc)) c.bankIdentity={date:x.stamp,obOrd:x.obOrd,obAcc:x.obAcc,obPending:x.obPending};
  });
  return { rows:rows, signSuspect:histSignSuspectByBank(cands) };
}
/* FIN-02 — VARIOS «RECIBO» QUE SON EL MISMO RECIBO CREAN UN SOLO FIJO.
   Un Fijo se cobra todos los meses para siempre (`monthNetForAccount`): tres Fijos idénticos
   restan su importe tres veces cada mes hasta que alguien lo note y los borre a mano. Y
   marcar los tres meses del recibo de la luz es justo lo que hace cualquiera al importar.
   Agrupa por `histReciboDupKey` (comercio normalizado + importe + banco)
   y conserva el candidato más reciente de cada grupo: `cands` viene ordenado por fecha
   descendente. Puro: no toca estado ni nube. `idxs` = índices marcados como «Recibo».
   `opts.mkId` genera el id, `opts.name` es el nombre de repuesto y `opts.dayOf` el día de
   cobro (la pantalla pasa su `recDay`, que ya sabe leer la fecha del extracto). */
function histFijosFromSelection(cands, idxs, opts){
  opts=opts||{};
  const mkId=opts.mkId || (typeof uid==="function" ? uid : function(){ return "f"+Math.random().toString(36).slice(2,10); });
  const dayOf=opts.dayOf || function(d){ const n=parseInt(String(d||"").slice(8,10),10); return (n>=1&&n<=31)?n:null; };
  const vistos={}, out=[];
  (idxs||[]).forEach(function(i){
    const x=(cands||[])[i];
    if(!x) return;
    const k=histReciboDupKey(x);
    if(vistos[k]) return;                       // ese recibo ya tiene su Fijo
    vistos[k]=1;
    const it={ id:mkId(), name:x.merchant||opts.name||"Recibo", amount:+Number(x.amount||0).toFixed(2), freq:"mes", account:x.ent };
    const dd=dayOf(x.date); if(dd) it.day=dd;
    out.push(it);
  });
  return out;
}
function histKeepAmbiguity(e,c){
  // Ambos destinos de la pantalla (gasto e ingreso) pasan por aquí antes del batch existente.
  if(e&&c&&c.bankIdentity){
    e.date=c.bankIdentity.date;
    if(c.bankIdentity.obOrd>1) e.obOrd=c.bankIdentity.obOrd;
    if(c.bankIdentity.obAcc) e.obAcc=c.bankIdentity.obAcc;
    if(c.bankIdentity.obPending) e.obPending=true;
  }
  if(e&&c&&c.status==="maybe"){
    e.possibleDup=true;
    if(c.match&&c.match.id) e.possibleDupOf=c.match.id;
  }
  return e;
}
/* Tras el batch: qué filas se quedan en local. Sin ACK del servidor (y sin offline) se tiran —
   un uuid local que no volvió en RETURNING chocó con la terna o no se insertó (agujero A). */
function histApplyBatchAck(expAdds, cloudIds, opts){
  opts=opts||{};
  if(opts.offline){
    return { kept:(expAdds||[]).slice(), skipped:[], cloudIds:[], offline:true };
  }
  const ok={};
  (cloudIds||[]).forEach(function(id){ if(id) ok[id]=1; });
  const kept=[], skipped=[];
  (expAdds||[]).forEach(function(e){
    if(!e) return;
    if(ok[e.id]) kept.push(e); else skipped.push(e);
  });
  // Solo ids que NOSOTROS enviamos y el servidor ACK. Un id crudo ajeno (fila
  // preexistente) no puede viajar a lastHistImport → undo → deleteExpensesByIds.
  return { kept:kept, skipped:skipped, cloudIds:kept.map(function(e){ return e.id; }), offline:false };
}
/* Deshacer un batch: quita filas locales del batch y lista ids de nube para borrar POR ID.
   Los recibos creados (`fixedIds`) se quitan como desde Plan (`sinCargoDelPlan`): deja constancia del borrado,
   sin la que el otro móvil los devolvía, y `subir` son los cargos que pierden su marca.
   Nunca escribe state.deleted (agujero B). cloudDeleteById solo debe llevar ids con ACK
   (insertados de verdad); el llamador no mete los que chocaron en la terna (agujero A). */
function histUndoBatch(state, lastHistImport){
  if(!state||!lastHistImport||!lastHistImport.batchId){
    return { nextState:state, cloudDeleteById:[], subir:[], ok:false, reason:"empty" };
  }
  const batchId=lastHistImport.batchId;
  const cloudIds=(lastHistImport.cloudIds||[]).slice();
  const localIds=new Set(lastHistImport.localIds||[]);
  cloudIds.forEach(function(id){ localIds.add(id); });
  const nextEx=(state.expenses||[]).filter(function(e){
    if(!e) return false;
    if(e.importBatchId===batchId) return false;
    if(localIds.has(e.id)) return false;
    return true;
  });
  let next=Object.assign({},state,{expenses:nextEx});
  const marcas=new Map();
  (lastHistImport.fixedIds||[]).forEach(function(id){
    const r=sinCargoDelPlan(next,"fixed",id);
    r.subir.forEach(function(e){ marcas.set(e.id,e); });
    next=deudasTrasReparto(next,r.state);
  });
  // Idempotente: segunda pasada no toca deleted ni vuelve a listar.
  return {
    nextState:next,
    cloudDeleteById:cloudIds,
    subir:Array.from(marcas.values()),
    ok:true,
    reason:null
  };
}
/* L: importBatchId no viaja a la nube. Tras un pull las filas vuelven sin el campo y lastHistImport
   puede seguir — botón NO (no haría nada útil). PERO si el DELETE en nube falló, el catch marca
   cloudPending y restaura el lote: ahí el botón SÍ (reintento solo cloud) — review Claude 8/9. */
function histCanUndo(state){
  const last=state&&state.lastHistImport;
  if(!last||!last.batchId) return false;
  if(last.cloudPending && (last.cloudIds||[]).length) return true;
  const bid=last.batchId, fijos=last.fixedIds||[];
  // Una importación solo de recibos también se deshace; quitados a mano, ya no queda nada que deshacer.
  if((state.fixed||[]).some(function(f){ return f&&fijos.indexOf(f.id)>=0; })) return true;
  return (state.expenses||[]).some(function(e){ return e&&e.importBatchId===bid; });
}

function BankHistoryImport({state, set, showToast, onClose, linkEnts, bankLinks, goGastos}){
  const expEnts=expenseBankEnts(state);
  const bankEnts=((linkEnts&&linkEnts.length)?linkEnts:expEnts).filter(function(e,i,a){ return e&&a.indexOf(e)===i; });
  /* Arranca SOLO con los bancos marcados como gasto diario. Antes arrancaba con TODOS los
     conectados y «Buscar» consultaba incluso los que el filtro luego ocultaba: gastaba su cupo
     PSD2 y era justo lo contrario de lo que indicaba la pantalla. */
  const [bankFilter,setBankFilter]=useState(function(){
    return bankEnts.filter(function(e){ return expEnts.indexOf(e)>=0; });
  });
  const allowList=bankFilter;
  const allow={}; allowList.forEach(function(e){ allow[e]=1; });
  const banksLbl=allowList.map(function(e){ return entOf(e).label; }).join(", ");
  const [months,setMonths]=useState(3);
  const [loading,setLoading]=useState(false);
  const [cands,setCands]=useState(null);
  const [sel,setSel]=useState({});       // índice -> bool
  const [dest,setDest]=useState({});     // índice -> "gasto"|"recibo"|"ingreso"
  const [classRows,setClassRows]=useState([]);  // salida de histClassifyCandidates
  const [signSuspect,setSignSuspect]=useState({});
  const [truncWarn,setTruncWarn]=useState(false);
  const [readWarnings,setReadWarnings]=useState([]);
  const [readFailed,setReadFailed]=useState(false);
  const [emptyInfo,setEmptyInfo]=useState(null);
  const [importing,setImporting]=useState(false);
  /* FILTROS (rediseño 3/8, petición suya: «me parece anticuada comparada con el import de Excel»,
     más un bug real que reportó: «seleccioné Trade Republic y salían también movimientos de Banco
     Sabadell»). Investigado: esta pantalla NUNCA tuvo filtro de banco — se buscaba y se importaba
     SIEMPRE de todos los bancos de `allowList` a la vez (Trade Republic incluido desde que admite
     Open Banking solo para sus movimientos), sin forma de acotar a uno. `bankFilter` vacío = todos
     (mismo patrón que el filtro de banco de la pestaña Gastos); con bancos dentro, solo esos se ven
     Y SE IMPORTAN — el filtro no es cosmético: `doImport` recorre `visible`, nunca `cands` entero,
     así que un banco fuera del filtro no puede colarse en el alta aunque su fila siguiera marcada
     por debajo (para combinar selecciones de varios filtros en una sola importación, basta volver
     a «Todos los bancos» antes de pulsar Importar: los `sel` de cada fila se conservan siempre,
     solo cambia qué se VE y qué CUENTA en cada momento). */
  const [tipoFilter,setTipoFilter]=useState("all");   // "all" | "gasto" | "ingreso"
  const [mesFilter,setMesFilter]=useState("all");     // "all" | "YYYY-MM"
  const [revelado,setRevelado]=useState(0);           // filas ya "entradas" (animación, como el import de Excel)
  // Tope de DOM (§7 bis / plan P): con 3 meses el lote puede ser cientos; pintarlas todas
  // tiran WebView. Se muestran las primeras y el resto a demanda.
  const HIST_RENDER_CAP=60;
  const [renderCap,setRenderCap]=useState(HIST_RENDER_CAP);
  useBackClose(true, onClose);
  // Fallback si aún no hay clasificación (híbrido C: NUNCA recibo a ciegas).
  const defDest=function(x){ return x.kind==="in" ? "ingreso" : "gasto"; };
  const search=function(){
    if(!allowList.length){ showToast(t("bp_hist_pickbank")); return; }
    setLoading(true); setCands(null); setReadWarnings([]); setReadFailed(false); setEmptyInfo(null);
    setTipoFilter("all"); setMesFilter("all"); setRevelado(0);
    setRenderCap(HIST_RENDER_CAP); setTruncWarn(false); setSignSuspect({}); setClassRows([]);
    const d=new Date(); d.setMonth(d.getMonth()-months); const dateFrom=d.toISOString().slice(0,10);
    const cooling=allowList.filter(function(ent){ return bankRateUntil(ent)>Date.now(); });
    const aspsps=(bankLinks||[]).filter(function(l){
      const ent=entFromAspsp(l&&((l.aspsp_name||l.aspsp)));
      return l&&l.status==="active"&&allowList.indexOf(ent)>=0&&cooling.indexOf(ent)<0;
    }).map(function(l){ return l.aspsp_name||l.aspsp; });
    if(!aspsps.length){
      const stopped=cooling.map(function(ent){ return {bank:entOf(ent).label,ent:ent,key:"bank_read_rate"}; });
      (bankLinks||[]).forEach(function(l){
        const ent=entFromAspsp(l&&(l.aspsp_name||l.aspsp));
        if(allowList.indexOf(ent)>=0&&cooling.indexOf(ent)<0) stopped.push({bank:ent?entOf(ent).label:(l.aspsp_name||"🏦"),ent:ent,key:"bank_read_reconnect"});
      });
      setReadWarnings(stopped);
      setCands([]); setLoading(false); return;
    }
    histReadBanksSerial(cloud.bankSyncHistory.bind(cloud),dateFrom,aspsps).then(function(res){
      if(!res || !Array.isArray(res.links)) throw new Error("bank_read_failed");
      /* En histórico, cero ya no se disfraza de «quizá estaba todo apuntado»: se dice qué banco
         devolvió cero. En el sync diario no se usa este aviso porque un día sin cargos es normal. */
      const expected=(bankLinks||[]).filter(function(l){ return aspsps.indexOf(l.aspsp_name||l.aspsp)>=0; });
      const warnings=bankReadWarnings(res.links, expected, true).filter(function(w){
        return allowList.indexOf(entFromAspsp(w.ent||w.bank))>=0;
      });
      warnings.forEach(function(w){ if(w.key==="bank_read_rate") bankRateRemember(w.ent||w.bank); });
      setReadWarnings(cooling.map(function(ent){ return {bank:entOf(ent).label,ent:ent,key:"bank_read_rate"}; }).concat(warnings));
      // Flatten compartido con la sonda (Codex 10/9): un solo pipeline, con card/entKey/merchant.
      const flat=histFlattenHistoryLinks(res, state.expenses, allow);
      const out=flat.out;
      /* Un cero no siempre significa que el banco vino vacío. En el rechazo real del 23/9,
         Caixa entregó una cuenta y dos filas, pero ambas ya estaban apuntadas. Decir los recuentos
         evita presentar como fallo lo que fue dedup y señala la cuenta ausente sin inventarla. */
      let info=null;
      if(!out.length&&allowList.length===1&&flat.stats.bankReported>0&&
        flat.stats.skippedExt===flat.stats.bankReported&&!flat.stats.skippedAllow&&!flat.stats.skippedBad&&!flat.stats.skippedUniq){
        const ent=allowList[0], links=(res.links||[]).filter(function(l){ return entFromAspsp(l&&l.aspsp)===ent; });
        const accountN=Math.max(1,links.reduce(function(n,l){ return n+((l&&l.accounts)||[]).length; },0));
        info={bank:entOf(ent).label,accounts:accountN,n:flat.stats.bankReported,ent:ent};
      }
      setEmptyInfo(info);
      // Truncado del servidor o del banco: avisamos en preview (agujero F).
      // Nota Codex: minDate>dateFrom NO prueba truncado (puede no haber movs el día 1).
      const trunc=!!(res&&(res.truncated||res.truncatedAt));
      setTruncWarn(trunc);
      // Clasificador puro (tanda 1): dups 1:1, modeled por mes, cats traspaso/inversion, signo.
      const classified=histClassifyCandidates(out, state);
      setClassRows(classified.rows||[]);
      setSignSuspect(classified.signSuspect||{});
      setCands(out);
      const s0={}, d0={};
      out.forEach(function(x,i){
        const c=classified.rows&&classified.rows[i];
        d0[i]=(c&&c.defDest)||defDest(x);
        // Híbrido C: recibo NUNCA es default — solo si el usuario lo marca a mano.
        if(d0[i]==="recibo") d0[i]="gasto";
        /* «puede que ya lo tengas» sale DESMARCADO igual que el repetido exacto: la fecha del
           banco baila ±1 dia en las compras con tarjeta y sin comercio no hay mas pistas, asi que
           lo que se le ofrece es una sospecha, no un veredicto. Marcarlo el es un clic. */
        s0[i]=!(c&&(c.status==="dup"||c.status==="maybe"));
      });
      setSel(s0); setDest(d0);
      // Sonda (c): contadores sobre out+classRows REALES (no reclasificar otro conjunto).
      try{
        const probe=histDupProbe({
          out:out, classRows:classified.rows||[], expenses:state.expenses||[],
          stats:flat.stats, res:res, dateFrom:dateFrom
        });
        if(typeof window!=="undefined") window.__histDupProbe=probe;
        /* La sonda sigue en telemetría y DevTools, pero no tapa la app: era instrumentación
           interna presentada como un aviso gigante después de cada búsqueda real. */
        /* Y LA SONDA TAMBIEN VIAJA (2026-09-12). Hasta hoy solo salia en un aviso de pantalla y
           en `window.__histDupProbe`, asi que para saber que le pasa habia que pedirle a el que
           leyera el aviso a tiempo y lo copiara. Su rechazo del 12/9 —«los que salen que no son
           repetidos si que lo son»— es exactamente lo que mide `coincideDayAmt`: candidatos
           marcados NUEVOS que ya tenian una fila con el mismo dia e importe. Sin el numero real
           de SU movil solo se puede adivinar, y aqui adivinar sale caro.
           ⚠ Lo que viaja son CONTADORES mas las dos fechas del rango pedido (`dateFrom` y la
           mas antigua que llego), que hacen falta para distinguir «el banco no lo mando» de «el
           banco lo truncó». NI UN comercio, NI UN importe, NI UN banco. Es la misma linea que
           separa `logUso` de un `logEvent` libre, y se respeta. */
        try{ cloud.logEvent("hist", "sonda "+probe.llegan+" llegan / "+probe.nuevos+" nuevos / "+probe.coincideDayAmt+" coinciden dia+importe",
          JSON.stringify(probe)); }catch(_e2){}
      }catch(_e){ /* sonda no tumba el import */ }
    }).catch(function(){ setReadFailed(true); setCands([]); }).finally(function(){ setLoading(false); });
  };
  const toggle=function(i){ setSel(function(p){ const n=Object.assign({},p); n[i]=!n[i]; return n; }); };
  const seeExisting=function(){
    if(!emptyInfo||!emptyInfo.ent||!goGastos) return;
    /* El importador ya sabe que esas filas existen, pero pueden quedar fuera del mes visible.
       Llevar a Gastos sin abrir el periodo completo repite el rechazo real de Caixa del 23/9:
       dos cargos de agosto estaban guardados y la pantalla de septiembre parecía vacía. */
    try{ window.__mcExpBank=emptyInfo.ent; }catch(e){}
    onClose();
    goGastos();
    setTimeout(function(){
      try{ window.dispatchEvent(new CustomEvent("mc-open-expenses-bank",{detail:{ent:emptyInfo.ent}})); }catch(e){}
    },0);
  };
  const setDestI=function(i,d){ setDest(function(p){ const n=Object.assign({},p); n[i]=d; return n; }); setSel(function(p){ const n=Object.assign({},p); n[i]=true; return n; }); };
  const toggleBankFilter=function(ent){
    setBankFilter(function(p){ const i=p.indexOf(ent); if(i>=0) return p.filter(function(e){ return e!==ent; }); return p.concat([ent]); });
  };
  // Meses realmente presentes en el lote (no `months`): si el banco solo dio 47 días de verdad, un
  // filtro de mes que saliera vacío no serviría de nada.
  const monthsPresent=(function(){
    const vistos={}; const out=[];
    (cands||[]).forEach(function(x){ const k=x.date.slice(0,7); if(!vistos[k]){ vistos[k]=1; out.push(k); } });
    return out.sort().reverse();
  })();
  const monthLbl=function(k){ const p=k.split("-"); return monthShort(parseInt(p[1],10)-1)+" "+p[0]; };
  const passFilter=function(x){
    if(bankFilter.indexOf(x.ent)<0) return false;
    if(tipoFilter==="gasto" && x.kind==="in") return false;
    if(tipoFilter==="ingreso" && x.kind!=="in") return false;
    if(mesFilter!=="all" && x.date.slice(0,7)!==mesFilter) return false;
    return true;
  };
  // Lo que se VE es lo que se IMPORTA: `visible` (no `cands`) manda tanto en el contador como en
  // `doImport`. Es la garantía de que el filtro de banco arregla de raíz el bug que reportó.
  const visible=cands? cands.map(function(x,i){ return {x:x,i:i}; }).filter(function(o){ return passFilter(o.x); }) : [];
  const selCount=visible.filter(function(o){ return sel[o.i]; }).length;
  /* El «puede que ya lo tengas» cuenta con los repetidos, no con los nuevos: `nuevosCount` sale
     de restar, y lo que tiene que decir es CUANTAS se van a importar si no toca nada. Meterlas en
     nuevos le daria otra vez el susto del «92 nuevos» estando ya apuntadas. La diferencia entre
     «lo tienes» y «puede que lo tengas» la dice la etiqueta de cada fila, que es donde decide. */
  const repCount=visible.filter(function(o){ const c=classRows[o.i]; return c&&(c.status==="dup"||c.status==="maybe"); }).length;
  const nuevosCount=visible.length-repCount;
  const signBanks=Object.keys(signSuspect||{}).filter(function(ent){
    return signSuspect[ent] && visible.some(function(o){ return o.x.ent===ent; });
  });
  // Nunca pintar el slug aspsp:… (entOf cae a label=id). Prioriza entLabel del banco.
  const histBankLabel=function(xOrEnt){
    if(xOrEnt && typeof xOrEnt==="object"){
      if(xOrEnt.entLabel) return xOrEnt.entLabel;
      const id=xOrEnt.ent;
      if(id && typeof ENT!=="undefined" && ENT[id]) return ENT[id].label;
      return t("bp_hist_bank_unknown");
    }
    const id=xOrEnt;
    if(id && typeof ENT!=="undefined" && ENT[id]) return ENT[id].label;
    const hit=(visible||[]).find(function(o){ return o.x.ent===id; });
    if(hit&&hit.x.entLabel) return hit.x.entLabel;
    return t("bp_hist_bank_unknown");
  };
  const visibleShown=visible.slice(0, renderCap);
  /* Las filas entran de una en una — mismo efecto que el import de Excel (petición 2026-07-28).
     El tope (24) evita una espera eterna con lotes grandes: al llegar, el RESTO debe llevar
     `dentro` de golpe. Sin eso, `.hist-fila` se queda en `opacity:0` para siempre (feedback
     10/9: «a mitad está todo negro» y «ver 35 más, le doy y no pasa nada»). El «Ver más» solo
     sube `renderCap`; si `revelado` ya pasó el tope, las filas nuevas nacen visibles. */
  const HIST_ANIM_TOPE=24;
  useEffect(function(){
    if(!cands) return undefined;
    const tope=Math.min(HIST_ANIM_TOPE, Math.min(renderCap, cands.length));
    if(revelado>=tope) return undefined;
    const tm=setTimeout(function(){ setRevelado(function(n){ return n+1; }); }, revelado===0?90:34);
    return function(){ clearTimeout(tm); };
  },[cands,revelado,renderCap]);
  const runImport=function(){
    if(!cands || !selCount) return;
    setImporting(true);
    const expAdds=[], reciboIdx=[];
    const batchId="hist-"+(typeof mcExpenseId==="function"?mcExpenseId():String(Date.now()));
    visible.forEach(function(o){
      const i=o.i, x=o.x;
      if(!sel[i]) return;
      const d=dest[i]||defDest(x);
      const c=classRows[i];
      // Los «Recibo» se apuntan y se agrupan DESPUÉS (FIN-02): tres meses del mismo recibo
      // marcados a la vez tienen que crear UN Fijo, no tres. Ver `histFijosFromSelection`.
      if(d==="recibo"){ reciboIdx.push(i); return; }
      if(d==="ingreso"){
        const cat=(c&&c.defDest==="ingreso"&&c.category)?c.category:"ingreso";
        const e={ id:mcExpenseId(), date:x.stamp||histDate(x.date), merchant:x.merchant, amount:-Math.abs(x.amount), category:cat, source:"ob-hist", ent:x.ent, noCard:true, income:true, importBatchId:batchId };
        if(x.id) e.extId=x.id;
        histKeepAmbiguity(e,c);
        const nti=cleanNote(x.note, e.merchant); if(nti) e.note=nti;
        expAdds.push(e); return;
      }
      // Gasto: categoria del clasificador (incl. inversion) — nunca applyInvestBuy aqui.
      // `categoryOfNewMerchant` y no `autoCategory`: el cajero solo se detecta en ALTAS
      // NUEVAS, nunca desde la migracion que recategoriza el historico (tanda 6).
      const cat=(c&&c.category)||categoryOfNewMerchant(x.merchant||"");
      const e=histFilaGasto(x, c, cat, batchId);
      histKeepAmbiguity(e,c);
      const nt=cleanNote(x.note, e.merchant); if(nt) e.note=nt;
      expAdds.push(e);
    });
    const fixAdds=histFijosFromSelection(cands, reciboIdx, { mkId:uid, name:t("bp_hist_recibo"), dayOf:recDay });
    // Tanda 3: batch + RETURNING id. Solo lo ACK queda en local; sin ids → aviso claro.
    Promise.resolve(cloud.addExpensesBatch ? cloud.addExpensesBatch(expAdds) : { cloudIds:[], offline:true })
      .catch(function(){ return { cloudIds:[], offline:false, failed:true }; })
      .then(function(res){
        const offline=!!(res&&res.offline);
        const failed=!!(res&&res.failed);
        const ack=histApplyBatchAck(expAdds, (res&&res.cloudIds)||[], { offline:offline });
        // Servidor llamado y 0 ids con candidatos: no persistimos en local (sin ACK).
        const keepLocal=offline ? ack.kept : (failed ? [] : ack.kept);
        set(function(s){
          const next=Object.assign({},s);
          if(keepLocal.length) next.expenses=keepLocal.concat(s.expenses||[]);
          if(fixAdds.length) next.fixed=(s.fixed||[]).concat(fixAdds);
          if(keepLocal.length||fixAdds.length){
            next.lastHistImport={ batchId:batchId, localIds:keepLocal.map(function(e){ return e.id; }), cloudIds:offline?[]:ack.cloudIds, fixedIds:fixAdds.map(function(f){ return f.id; }), at:Date.now() };
          }
          if(keepLocal.length){
            // Los «puede que ya lo tengas» reclaman su aviso igual que el sync diario (12/10/2026).
            const vinculos=gemelosDeImportacion(keepLocal, s.expenses);
            if(vinculos.length) next.gemelos=pushGemelos(s.gemelos, vinculos);
          }
          return next;
        });
        const parts=[];
        if(keepLocal.filter(function(e){ return e.amount>0; }).length) parts.push(tf("bp_hist_done_g",{n:keepLocal.filter(function(e){ return e.amount>0; }).length}));
        if(keepLocal.filter(function(e){ return e.amount<0; }).length) parts.push(tf("bp_hist_done_i",{n:keepLocal.filter(function(e){ return e.amount<0; }).length}));
        if(fixAdds.length) parts.push(tf("bp_hist_done_r",{n:fixAdds.length}));
        if(failed || (!offline && expAdds.length && !ack.cloudIds.length)){
          showToast("⚠ "+t("bp_hist_no_ack"));
        }else if(!offline && ack.skipped.length){
          showToast((parts.length?parts.join(" · ")+" · ":"")+tf("bp_hist_skip_dup",{n:ack.skipped.length}));
        }else if(offline && expAdds.length){
          showToast((parts.length?parts.join(" · ")+" · ":"")+t("bp_hist_offline"));
        }else{
          showToast(parts.length?parts.join(" · "):tf("bp_hist_done",{n:keepLocal.length+fixAdds.length}));
        }
        setImporting(false); onClose();
      });
  };
  const doUndoLast=function(){
    const last=state&&state.lastHistImport;
    if(!last||!last.batchId){ showToast("⚠ "+t("bp_hist_undo_empty")); return; }
    askConfirm({ title:t("bp_hist_undo_title"), sub:t("bp_hist_undo_sub"), ok:t("bp_hist_undo_ok"), danger:true })
      .then(function(yes){
        if(!yes) return;
        const ids=(last.cloudIds||[]).slice(), sube=unaSubida(subirMarcasRecibo);
        // Confirmar puede tardar: un pull o una notificación ya habrán cambiado el estado.
        // Guardar el reintento ANTES de la red permite recuperarlo incluso si Android nos mata.
        set(function(s){
          const r=histUndoBatch(s,last);
          sube(r.subir);
          return Object.assign({}, r.nextState, { lastHistImport:s.lastHistImport&&s.lastHistImport.batchId===last.batchId
            ? (ids.length?Object.assign({},last,{cloudPending:true}):null) : s.lastHistImport });
        });
        if(!ids.length){
          if((last.localIds||[]).length) showToast("⚠ "+t("bp_hist_undo_local_only"));
          else showToast(t("bp_hist_undo_done"));
          return;
        }
        /* EL BORRADO EN LA NUBE HAY QUE ESPERARLO (review de Cursor, 8/9). Iba a fuego y olvido
           con un `.catch` vacío y el toast de «hecho» salía igual. Y como el undo NO escribe
           lápidas —a propósito, agujero B— lo ÚNICO que impide que esas filas vuelvan es que la
           nube las haya borrado de verdad: si el DELETE fallaba, el siguiente pull se las
           devolvía y él veía reaparecer lo que acababa de deshacer, con un ✓ en la pantalla.
           Decirle «si vuelve, avísame» es pasarle a él un defecto nuestro. */
        if(!cloud.deleteExpensesByIds){ showToast("⚠ "+t("bp_hist_undo_cloud_fail")); return; }
        Promise.resolve().then(function(){ return cloud.deleteExpensesByIds(ids); })
          .then(function(){
            set(function(s){
              // Un pull durante el DELETE puede haber devuelto las filas: quitar solo esos ids.
              const r=histUndoBatch(s,last);
              return Object.assign({},r.nextState,{lastHistImport:s.lastHistImport&&s.lastHistImport.batchId===last.batchId?null:s.lastHistImport});
            });
            showToast(t("bp_hist_undo_done"));
          })
          .catch(function(){
            // El lote sigue guardado con cloudPending; no pisar una importación posterior.
            showToast("⚠ "+t("bp_hist_undo_cloud_fail"));
          });
      });
  };
  const doImport=function(){
    if(!cands || !selCount) return;
    // Cuenta los Fijos que se van a crear DE VERDAD, ya agrupados (FIN-02): marcar tres meses del
    // mismo recibo crea UNO, así que el diálogo no puede seguir diciendo «¿Crear 3 recibos fijos?».
    const reciboSel=visible.filter(function(o){ return sel[o.i] && (dest[o.i]||defDest(o.x))==="recibo"; }).map(function(o){ return o.i; });
    const nRecibo=histFijosFromSelection(cands, reciboSel, { mkId:uid, name:t("bp_hist_recibo"), dayOf:recDay }).length;
    if(nRecibo>0){
      askConfirm({
        title:tf("bp_hist_confirm_fijos",{n:nRecibo}),
        sub:t("bp_hist_confirm_fijos_sub"),
        ok:t("bp_hist_confirm_fijos_ok"),
        danger:true
      }).then(function(yes){ if(yes) runImport(); });
      return;
    }
    runImport();
  };
  const canUndo=histCanUndo(state);
  const wrap={position:"fixed",inset:0,zIndex:97,overflowY:"auto",background:"var(--bg)",color:"var(--text)",padding:"calc(var(--safe-top) + 18px) 18px calc(var(--safe-bottom) + 28px)",fontFamily:"'Manrope',sans-serif"};
  const inner={maxWidth:480,margin:"0 auto"};
  const chip=function(n){ const on=months===n; return React.createElement("button",{key:n,onClick:function(){ setMonths(n); },style:{flex:1,padding:"9px 0",borderRadius:10,border:"1px solid "+(on?"var(--mint)":"var(--line)"),background:on?"var(--mint)":"var(--surface)",color:on?"var(--on-mint)":"var(--text)",fontWeight:800,fontSize:13,cursor:"pointer"}}, tf("bp_hist_m",{n:n})); };
  const bigBtn={width:"100%",padding:"14px",borderRadius:14,border:"none",background:"var(--mint)",color:"var(--on-mint)",fontWeight:800,fontSize:15,cursor:"pointer",marginTop:12};
  const destChip=function(i,id,label,hint){
    const on=(dest[i]||"")==id;
    // `data-dest`/`data-cand`: las filas se pintan con estilos en linea y sin clase, asi que un
    // e2e solo podia apuntar por posicion. Con esto se marca la fila EXACTA (mismo patron que
    // `data-ent` en Mis bancos). Sin coste de render.
    return React.createElement("button",{key:id,type:"button",onClick:function(e){ e.stopPropagation(); setDestI(i,id); },
      title:hint||"", "data-dest":id, "data-cand":(cands&&cands[i]&&cands[i].id)||String(i),
      style:{padding:"4px 9px",borderRadius:999,border:"1px solid "+(on?"var(--mint)":"var(--line)"),background:on?"color-mix(in srgb,var(--mint) 18%,transparent)":"transparent",color:on?"var(--mint)":"var(--muted)",fontWeight:800,fontSize:11,cursor:"pointer"}}, label);
  };
  const dupHint=function(c){
    if(c&&c.status==="maybe") return "🗐 "+t("bp_hist_dupmaybe");
    if(c&&c.reciboId) return "🧾 "+tf(c.firme?"bp_hist_esrecibo":"bp_hist_quizarecibo",{name:(c.match&&c.match.name)||t("bp_hist_recibo")});
    if(!c||c.status!=="dup") return null;
    // Recibo sin id al que enlazar la fila: no es que ya esté apuntado, es que ya cuenta en el Plan.
    return "🗐 "+t(c.reason==="modeled"?"bp_hist_dup":"bp_hist_dupexist");
  };
  return React.createElement("div",{style:wrap,className:"hist-import"}, React.createElement("div",{style:inner},
    React.createElement(SubPushHead,{onBack:onClose,title:t("bp_hist_title")}),
    React.createElement("div",{style:{color:"var(--muted)",fontSize:13,lineHeight:1.5,marginBottom:14}},
      allowList.length? tf("bp_hist_sub",{banks:banksLbl}) : t("bp_hist_pickbank")),
    canUndo && React.createElement("button",{type:"button",onClick:doUndoLast,
      style:{width:"100%",padding:"11px",borderRadius:12,border:"1px solid var(--coral)",background:"transparent",color:"var(--coral)",fontWeight:800,fontSize:13,cursor:"pointer",marginBottom:12}},
      t("bp_hist_undo_btn")),
    bankEnts.length>0 && React.createElement(React.Fragment,null,
      React.createElement("div",{className:"v4-chips meta-chips wrap",style:{marginBottom:10}},
        React.createElement("button",{type:"button",className:"v4-chip"+(bankFilter.length===bankEnts.length?" on":""),onClick:function(){ setBankFilter(bankEnts.slice()); }}, t("g_allbanks")),
        bankEnts.map(function(ent){
          const on=bankFilter.indexOf(ent)>=0;
          return React.createElement("button",{key:ent,type:"button",className:"v4-chip"+(on?" on":""),onClick:function(){ toggleBankFilter(ent); }}, entOf(ent).label);
        })
      ),
      React.createElement("div",{style:{display:"flex",gap:8,marginBottom:12}}, [1,2,3].map(chip)),
      React.createElement("button",{style:{width:"100%",padding:"12px",borderRadius:12,border:"1px solid var(--line)",background:"var(--surface)",color:"var(--text)",fontWeight:800,fontSize:14,cursor:"pointer"},disabled:loading,onClick:search}, loading?t("bp_hist_searching"):t("bp_hist_search")),
      !loading && readWarnings.map(function(w,i){ return React.createElement("div",{key:i,role:"status",className:"hint bank-read-warning",style:{marginTop:12}}, "⚠ "+tf(w.key,{bank:w.bank})); }),
      !loading && readFailed && React.createElement("div",{role:"status",className:"hint bank-read-warning",style:{marginTop:12}},t("bank_read_retry")),
      cands!==null && cands.length===0 && !loading && !readFailed && !readWarnings.length && React.createElement("div",{style:{color:"var(--muted)",fontSize:13,textAlign:"center",padding:"20px 0"}},
        React.createElement("div",null,emptyInfo?tf("bp_hist_all_logged",emptyInfo):t("bp_hist_none")),
        emptyInfo && goGastos && React.createElement("button",{type:"button",className:"btn btn-primary",style:{marginTop:14},onClick:seeExisting},t("bp_hist_view_logged"))),
      cands!==null && cands.length>0 && React.createElement("div",{style:{marginTop:14}},
        React.createElement("div",{style:{fontSize:12,color:"var(--muted-2)",marginBottom:8}}, tf("bp_hist_found",{n:visible.length})),
        truncWarn && React.createElement("div",{style:{fontSize:12,lineHeight:1.45,color:"var(--tan)",background:"color-mix(in srgb,var(--tan) 12%,transparent)",borderRadius:10,padding:"8px 10px",marginBottom:8}}, t("bp_hist_trunc")),
        signBanks.length>0 && React.createElement("div",{style:{fontSize:12,lineHeight:1.45,color:"var(--tan)",background:"color-mix(in srgb,var(--tan) 12%,transparent)",borderRadius:10,padding:"8px 10px",marginBottom:8}},
          tf("bp_hist_sign",{banks:signBanks.map(function(e){ return histBankLabel(e); }).join(", ")})),
        /* FILTROS: banco (solo si hay más de uno entre los que se buscó — con uno solo no aporta
           nada elegirlo), tipo (gasto/ingreso) y mes (solo si el lote trae más de uno). Mismo
           patrón visual `.v4-chip`/`.v4-chips` que el resto de la app (Gastos ya filtra así por
           banco/categoría) — coherencia en vez de reinventar un control nuevo para esta pantalla. */
        React.createElement("div",{className:"v4-chips meta-chips wrap"},
          [["all",t("bp_hist_f_all")],["gasto",t("bp_hist_f_gastos")],["ingreso",t("bp_hist_f_ingresos")]].map(function(o){
            const on=tipoFilter===o[0];
            return React.createElement("button",{key:o[0],type:"button",className:"v4-chip"+(on?" on":""),onClick:function(){ setTipoFilter(o[0]); }}, o[1]);
          })
        ),
        monthsPresent.length>1 && React.createElement("div",{className:"v4-chips meta-chips wrap"},
          React.createElement("button",{type:"button",className:"v4-chip"+(mesFilter==="all"?" on":""),onClick:function(){ setMesFilter("all"); }}, t("bp_hist_f_allmonths")),
          monthsPresent.map(function(k){
            const on=mesFilter===k;
            return React.createElement("button",{key:k,type:"button",className:"v4-chip"+(on?" on":""),onClick:function(){ setMesFilter(k); }}, monthLbl(k));
          })
        ),
        /* Marcador nuevos/repetidos, mismas clases `.hoja-marc*` que el import de Excel (2026-07-28):
           de un vistazo, cuánto de lo que ves es de verdad nuevo y cuánto ya lo tenías apuntado. */
        React.createElement("div",{className:"hoja-marc",style:{marginTop:4}},
          React.createElement("div",{className:"hoja-marc-c hoja-marc-ok"},
            React.createElement("b",null, String(nuevosCount)),
            React.createElement("span",null, t("bp_hist_nuevos"))),
          repCount>0 && React.createElement("div",{className:"hoja-marc-c hoja-marc-dup"},
            React.createElement("b",null, String(repCount)),
            React.createElement("span",null, t("bp_hist_repes")))
        ),
        visible.length===0
          ? React.createElement("div",{style:{color:"var(--muted)",fontSize:13,textAlign:"center",padding:"16px 0"}}, t("bp_hist_nofilter"))
          : React.createElement(React.Fragment,null,
          visibleShown.map(function(o,vi){
          const i=o.i, x=o.x;
          const on=!!sel[i];
          const isIn=x.kind==="in";
          const c=classRows[i];
          const isDup=!!(c&&(c.status==="dup"||c.status==="maybe"));
          const suggestRec=!!(c&&c.suggestRecibo&&!isDup);
          // Pasado el tope de animación, TODAS las pintadas (incluidas las de «Ver más») llevan
          // `dentro`. Si solo se mirara `vi<revelado`, la 25ª y siguientes quedarían invisibles.
          const animTope=Math.min(HIST_ANIM_TOPE, visibleShown.length);
          const dentro=revelado>=animTope || vi<revelado;
          return React.createElement("div",{key:i,className:"hist-fila"+(dentro?" dentro":""),style:{border:"1px solid "+(on?"var(--mint)":"var(--line)"),background:on?"var(--mint)14":"var(--surface)",borderRadius:12,marginBottom:7,padding:"10px 12px"}},
            React.createElement("button",{type:"button",onClick:function(){ toggle(i); },style:{display:"flex",alignItems:"center",gap:11,width:"100%",background:"none",border:"none",color:"inherit",cursor:"pointer",textAlign:"left",padding:0}},
              React.createElement("span",{style:{width:20,height:20,borderRadius:6,border:"2px solid "+(on?"var(--mint)":"var(--muted-2)"),background:on?"var(--mint)":"transparent",color:"var(--on-mint)",fontWeight:900,fontSize:13,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}, on?"✓":""),
              React.createElement("div",{style:{flex:1,minWidth:0}},
                React.createElement("div",{style:{fontWeight:700,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",textDecoration:(!on&&isDup)?"line-through":"none",color:(!on&&isDup)?"var(--muted-2)":undefined}}, x.merchant),
                React.createElement("div",{style:{fontSize:11,color:"var(--muted-2)",marginTop:1}}, x.date, " · ", histBankLabel(x), isIn?"":(x.card?"":" · "+t("bp_hist_notcard")), suggestRec&&!on?"":""),
                suggestRec && on ? React.createElement("div",{style:{fontSize:11,color:"var(--muted)",marginTop:1}}, t("bp_hist_suggest_recibo")) : null,
                dupHint(c) ? React.createElement("div",{style:{fontSize:11,color:"var(--muted-2)",marginTop:1}}, dupHint(c)) : null),
              React.createElement("span",{style:{fontWeight:800,fontSize:14,flexShrink:0,color:isIn?"var(--mint)":"var(--text)"}}, (isIn?"+":"")+eur(x.amount))
            ),
            on && React.createElement("div",{style:{display:"flex",gap:6,marginTop:8,flexWrap:"wrap",paddingLeft:31}},
              !isIn && destChip(i,"gasto",t("bp_hist_as_gasto")),
              // Ya es un recibo del Plan: ofrecer «Recibo» crearía otro igual que restaría cada mes.
              !isIn && !(c&&c.reciboId) && destChip(i,"recibo",t("bp_hist_as_recibo"),t("bp_hist_confirm_fijos_sub")),
              destChip(i,"ingreso",t("bp_hist_as_ingreso"))
            )
          );
        }),
        visible.length>renderCap && React.createElement("button",{type:"button","data-hist-more":"1",onClick:function(){ setRenderCap(function(n){ return n+HIST_RENDER_CAP; }); },
          style:{width:"100%",padding:"10px",borderRadius:12,border:"1px solid var(--line)",background:"var(--surface)",color:"var(--text)",fontWeight:700,fontSize:13,cursor:"pointer",marginBottom:8}},
          tf("bp_hist_more",{n:visible.length-renderCap})),
        React.createElement("button",{style:Object.assign({},bigBtn,{opacity:(selCount&&!importing)?1:0.5}),disabled:!selCount||importing,onClick:doImport}, tf("bp_hist_import",{n:selCount}))
        )
      )
    )
  ));
}
