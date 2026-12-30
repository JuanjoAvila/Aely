
/* PREGUNTAR EL CONCEPTO DE UN BIZUM ENVIADO (encargo 24/12/2026). Un Bizum que mandas no avisa al
   móvil: entra por el banco, al sincronizar a mano, y en Gastos sale sin decir para qué fue. La app
   lo pregunta UNA vez, en una hoja, cuando aparece. Aquí solo las cuentas; la hoja es
   BizumConceptoHoja (11-app-main).
   Lo contestado o descartado viaja en su propio espacio `bizumConcepto` ({clave: ms}), aparte de
   `reciboNo`, para no desplazar nunca decisiones que afectan al dinero al llegar a RECIBO_NO_MAX.
   Caduca a los BIZUM_CONCEPTO_TTL_MS (21 días; la pregunta solo mira 14 días) y se une entre móviles
   con `bizumConceptoUnion`. Un móvil antiguo (330/355) conserva la clave en `slimForCloud` y la
   fusiona por clave en `fusionarEstado3` sin tocarla.
   Gemelos sin ordinal: una marca por identidad solo se escribe cuando no había ambigüedad (identidad
   única y sin `extId` del banco), nunca si había dos filas iguales. El texto escrito va al concepto
   de siempre (note + noteEdited), que ya está blindado contra el banco y contra otro móvil. */
const BIZUM_CONCEPTO_DIAS=14;
// Palabras que NO dicen para qué fue: el tipo de apunte, el sentido, artículos y el código del banco.
const BIZUM_CONCEPTO_VACIO={bizum:1,bizums:1,movimiento:1,movimientos:1,movement:1,transaction:1,transferencia:1,transferencias:1,
  transfer:1,transf:1,trf:1,traspaso:1,pago:1,pagos:1,payment:1,enviado:1,enviada:1,enviados:1,envio:1,sent:1,enviat:1,
  inmediata:1,inmediato:1,instantanea:1,instantaneo:1,instant:1,sepa:1,concepto:1,concepte:1,sin:1,sense:1,varios:1,otros:1,
  de:1,a:1,por:1,para:1,en:1,el:1,la:1,los:1,las:1,del:1,al:1,un:1,una:1,y:1,con:1,orden:1,operacion:1,ref:1,referencia:1,
  desde:1,cuenta:1,bank:1,banco:1,eur:1,euros:1};
function bizumConceptoPalabras(s){
  return recNorm(String(s||"").replace(/\b(?:ref(?:erencia)?|mandato|mandate|id)\.?\s*:?\s*[A-Z0-9]{8,}\b/gi," "))
    .split(" ").filter(function(w){ return w && !/^\d+$/.test(w) && !/^x+\d*$/.test(w); });
}
function bizumConceptoSoloVacias(ws){ return ws.every(function(w){ return !!BIZUM_CONCEPTO_VACIO[w]; }); }
/* «Sin concepto útil»: lo que escribió a mano cuenta siempre (aunque lo dejara vacío: fue decisión suya).
   Si no, el concepto que se pinta (expenseNote, ya sin lo que repite el título) tiene que traer alguna
   palabra que no sea genérica. El TÍTULO no cuenta como concepto: «Bizum a Marta» dice a quién, no para qué. */
function bizumConceptoUtil(e){
  if(!e) return false;
  if(e.noteEdited) return true;
  const ws=bizumConceptoPalabras(expenseNote(e));
  return ws.length>0 && !bizumConceptoSoloVacias(ws);
}
// Bizum SALIENTE: cargo (amount>0) y «bizum» en lo que dijo el banco, sin decir que es recibido.
function bizumConceptoEsEnviado(e){
  if(!e||!(Number(e.amount)>0)) return false;
  const txt=" "+recNorm([e.obName!=null?e.obName:e.merchant,e.merchant,e.note,e.concept].filter(Boolean).join(" "))+" ";
  if(!/\bbizums?\b/.test(txt)) return false;
  if(/\b(recibid[oa]s?|received|rebut)\b/.test(txt) && !/\b(enviad[oa]s?|sent|enviat)\b/.test(txt)) return false;
  return true;
}
function bizumConceptoRefClave(e){
  return e&&e.extId ? "r|"+expenseBankOf(e)+"|"+String(e.extId) : "";
}
function bizumConceptoPrevRefClave(e){
  return e&&e.obPendingRef ? "r|"+expenseBankOf(e)+"|"+String(e.obPendingRef) : "";
}
function bizumConceptoPon(s,claves,ahora){
  ahora=ahora||Date.now();
  const base=Object.assign({},(s&&s.bizumConcepto&&typeof s.bizumConcepto==="object"&&!Array.isArray(s.bizumConcepto))?s.bizumConcepto:{});
  (claves||[]).forEach(function(k){ if(k) base[k]=Math.max(ahora,(Number(base[k])||0)+1); });
  return {bizumConcepto:bizumConceptoPoda(base,ahora)};
}
function bizumConceptoMarcas(s){
  const m=s&&s.bizumConcepto;
  return m&&typeof m==="object"&&!Array.isArray(m)?m:{};
}
/* Cuántas filas vivas tienen cada identidad. Dos Bizum iguales el mismo día SIN ordinal comparten
   reciboNoIdentidad: con ambigüedad no se escribe marca por identidad. */
function bizumConceptoIdentidadesVivas(s,del){
  const n={};
  (s.expenses||[]).forEach(function(e){
    if(!e||!e.id||expenseIsTombstoned(e,del)) return;
    const k=reciboNoIdentidad(e); n[k]=(n[k]||0)+1;
  });
  return n;
}
/* Claves que se escriben al cerrar/guardar una fila.
   - Siempre su id (`#<id>`).
   - Si trae referencia del banco (`extId`), esa referencia (`r|<banco>|<extId>`, y `obPendingRef` si existe):
     así dos móviles que ven cada uno un gemelo distinto no se pisan, y el mismo apunte con otro id sí casa.
   - Si NO trae `extId`, solo escribe identidad (`i|<ident>`) cuando era única entre las filas vivas:
     una marca puesta cuando había ambigüedad nunca puede valer después como prueba para el otro gemelo. */
function bizumConceptoClavesEscribir(e,vivas){
  const ks=["#"+e.id];
  const rk=bizumConceptoRefClave(e), prk=bizumConceptoPrevRefClave(e);
  if(rk) ks.push(rk);
  if(prk&&prk!==rk) ks.push(prk);
  // Sin extId no se escribe i|ident: en otro móvil esa identidad puede ser otro gemelo
  // que allí también parece único. Entre móviles solo valen #id, r|… y la nota escrita.
  return ks;
}
function bizumConceptoResuelto(marcas,e){
  if(!marcas||!e||!e.id) return false;
  if(marcas["#"+e.id]) return true;
  const rk=bizumConceptoRefClave(e); if(rk&&marcas[rk]) return true;
  const prk=bizumConceptoPrevRefClave(e); if(prk&&marcas[prk]) return true;
  // Una marca i|ident no resuelve otro id: pudo escribirse en un móvil que solo veía un gemelo.
  return false;
}
/* Convivencia con Deudas y Viajes (PR 375): si el cargo ya se confirmó como pago de una deuda
   (`deudaPagoOk|<id>` en `reciboNo`) o ya consta en `viaje.pagos` (`bankId`), no se pregunta. */
function bizumConceptoYaContado(s,e){
  if(!s||!e||!e.id) return false;
  if((s.reciboNo||[]).indexOf("deudaPagoOk|"+e.id)>=0) return true;
  return (s.shared||[]).some(function(g){
    const v=g&&g.viaje;
    return !!v&&(v.pagos||[]).some(function(p){ return !!p&&p.bankId===e.id; });
  });
}
function bizumConceptoEsCandidato(s,e,del){
  if(!e||!e.id||isManualExpenseSource(e.source)) return false;
  if(!bizumConceptoEsEnviado(e)||bizumConceptoUtil(e)) return false;
  if(e.possibleDup||e.reciboId||e.debtId||e.goalId||e.metaPend||CAT_NEUTRAS[e.category]) return false;
  if(expenseIsTombstoned(e,del)) return false;
  if(bizumConceptoYaContado(s,e)) return false;
  return true;
}
function bizumConceptoMismoMovimiento(a,b){
  if(!a||!b) return false;
  if(a.extId&&b.extId){
    if(expenseBankOf(a)!==expenseBankOf(b)||Number(a.amount)!==Number(b.amount)) return false;
    return String(b.extId)===String(a.extId)||(!!b.obPendingRef&&String(b.obPendingRef)===String(a.extId));
  }
  return reciboNoIdentidad(a)===reciboNoIdentidad(b);
}
/* Revalida una fila enseñada en la hoja contra el estado actual al guardar o cerrar.
   1) Si su id sigue vivo: debe seguir siendo el MISMO movimiento y seguir siendo candidato.
   2) Si su id ya no está (p. ej. pendiente → contabilizada con otro id): busca la fila viva ÚNICA
      que sea el mismo movimiento (por `extId`/`obPendingRef` o por identidad única sin `extId`)
      y siga siendo candidata. Si no, devuelve null y no se escribe ni se marca nada. */
function bizumConceptoRevalidar(s,e,del,vivas){
  if(!s||!e||!e.id) return null;
  const exps=s.expenses||[];
  const porId=exps.find(function(x){ return x&&x.id===e.id&&!expenseIsTombstoned(x,del); });
  if(porId){
    return bizumConceptoMismoMovimiento(e,porId)&&bizumConceptoEsCandidato(s,porId,del)?porId:null;
  }
  if(e.extId){
    const ms=exps.filter(function(x){ return x&&x.id&&!expenseIsTombstoned(x,del)&&bizumConceptoMismoMovimiento(e,x); });
    return ms.length===1&&bizumConceptoEsCandidato(s,ms[0],del)?ms[0]:null;
  }
  const ident=reciboNoIdentidad(e);
  if(vivas&&vivas[ident]===1){
    const m=exps.find(function(x){ return x&&x.id&&!expenseIsTombstoned(x,del)&&!x.extId&&reciboNoIdentidad(x)===ident; });
    return m&&bizumConceptoEsCandidato(s,m,del)?m:null;
  }
  return null;
}
function bizumConceptoDia(v){
  const ms=dateMs(v); if(!isFinite(ms)) return NaN;
  const s=String(v||"");
  if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return Math.floor(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))/864e5);
  const p=madridYmdParts(ms); return Math.floor(Date.UTC(p.y,p.m-1,p.d)/864e5);
}
/* Los Bizum enviados por los que toca preguntar: del banco o de su aviso (no los que apuntó él a mano),
   de los últimos BIZUM_CONCEPTO_DIAS días (al estrenar la función no se pregunta por el histórico),
   sin concepto útil, sin contestar ni descartar, y que no sean repetidos posibles, recibos, deudas,
   viajes, metas ni traspasos. Del más reciente al más antiguo. */
function bizumConceptoPendientes(s,hoy){
  if(!s||!Array.isArray(s.expenses)) return [];
  const marcas=bizumConceptoMarcas(s), del=expenseDeletedSet(s);
  // La hoja también consulta al cambiar de pestaña. Para leer las marcas bastan
  // id y referencias. El índice de identidades de todo el histórico solo se usa
  // al revalidar una respuesta o un cierre, donde se sigue calculando al momento.
  const fin=bizumConceptoDia(hoy||new Date().toISOString()), ini=fin-BIZUM_CONCEPTO_DIAS;
  return s.expenses.filter(function(e){
    if(!bizumConceptoEsCandidato(s,e,del)||bizumConceptoResuelto(marcas,e)) return false;
    const d=bizumConceptoDia(e.date); return isFinite(d)&&d>=ini&&d<=fin+1;
  }).sort(function(a,b){ return dateMs(b.date)-dateMs(a.date); });
}
/* Cierra la pregunta de esas filas tras revalidarlas: si un id ahora es otro movimiento o desapareció
   sin sustituto inequívoco, no se marca nada. */
function bizumConceptoCerrar(s,filas,ahora){
  const del=expenseDeletedSet(s), vivas=bizumConceptoIdentidadesVivas(s,del), claves=[];
  (filas||[]).forEach(function(e){
    const x=bizumConceptoRevalidar(s,e,del,vivas);
    if(x) bizumConceptoClavesEscribir(x,vivas).forEach(function(k){ claves.push(k); });
  });
  if(!claves.length) return s;
  return Object.assign({},s,bizumConceptoPon(s,claves,ahora||Date.now()));
}
// Como saveNote (04): con nube y fuera del sandbox, el concepto queda pendiente hasta que la nube lo confirma.
function bizumConceptoSube(){ return typeof cloud!=="undefined"&&cloud.enabled()&&!mcSandbox()&&!mcSandboxTransition(); }
/* Guarda lo escrito como concepto a mano tras revalidar cada fila contra el estado actual.
   Devuelve {state, guardadas, borradores}: lo que no se pudo asentar NO se escribe ni se marca
   como resuelto, y queda en `borradores` para conservarlo / revisarlo en la hoja. */
function bizumConceptoGuardarDetalle(s,respuestas,ahora){
  ahora=ahora||Date.now();
  const del=expenseDeletedSet(s), vivas=bizumConceptoIdentidadesVivas(s,del);
  const quiere={}, borradores=[];
  (respuestas||[]).forEach(function(r){
    const t0=String(r&&r.texto||"").trim().slice(0,NOTE_MAX);
    if(!r||!r.e||!t0) return;
    const x=bizumConceptoRevalidar(s,r.e,del,vivas);
    if(!x||quiere[x.id]){ borradores.push({e:r.e, texto:t0}); return; }
    quiere[x.id]={texto:t0, antes:x};
  });
  const guardadas=[], claves=[];
  const expenses=(s.expenses||[]).map(function(e){
    const q=e&&quiere[e.id]; if(!q) return e;
    const despues=Object.assign({},e,{note:q.texto,noteEdited:true,noteEditAt:Math.max(ahora,(e.noteEditAt||0)+1),notePending:bizumConceptoSube()});
    guardadas.push({antes:q.antes, despues:despues});
    bizumConceptoClavesEscribir(despues,vivas).forEach(function(k){ claves.push(k); });
    return despues;
  });
  if(!guardadas.length) return {state:s, guardadas:guardadas, borradores:borradores};
  const next=Object.assign({},s,{expenses:expenses},bizumConceptoPon(s,claves,ahora));
  return {state:next, guardadas:guardadas, borradores:borradores};
}
function bizumConceptoGuardar(s,respuestas,ahora){
  return bizumConceptoGuardarDetalle(s,respuestas,ahora).state;
}

/* HOJA «¿PARA QUÉ FUE ESTE BIZUM?» (encargo 24/12/2026). Sale sola cuando en el estado aparece un
   Bizum enviado sin concepto útil (bizumConceptoPendientes, 08), sin ir a la ficha. Si hay varios,
   UNA sola hoja con todos. Usa la hoja de la casa (.askback/.tabsheet) y nunca una ventana nativa.
   Guardar escribe el concepto como a mano; «No lo sé», el aspa, el velo, Escape o Atrás cierran la
   pregunta de todas las filas enseñadas y no se vuelve a preguntar. */
function BizumConceptoHoja({state,set,bloqueada}){
  const pend=bizumConceptoPendientes(state);
  // Lo que se enseña queda fijo al abrir: si llega otro mientras se escribe, espera a la siguiente vez.
  const [lote,setLote]=useState(null);
  const [textos,setTextos]=useState({});
  const [borradores,setBorradores]=useState([]);
  const sheetRef=useRef(null);
  const pendKey=pend.map(function(e){ return e.id; }).join(",");
  const hayTexto=Object.keys(textos).some(function(k){ return !!String(textos[k]||"").trim(); });
  useEffect(function(){
    if(lote||borradores.length){
      // No cerrar ni borrar lo escrito si el usuario ya escribió algo o hay borradores por revisar.
      if(!hayTexto&&!borradores.length&&lote){
        const vivos=lote.filter(function(e){ return pend.some(function(p){ return p.id===e.id; }); });
        if(!vivos.length) setLote(null);
      }
      return;
    }
    if(bloqueada||!pend.length) return;
    // No se pone encima de otra hoja o diálogo abierto.
    if(document.querySelector(".askback,.v4-sheet-back,.tabsheet")) return;
    setTextos({}); setBorradores([]); setLote(pend.slice());
  },[pendKey,bloqueada,lote,hayTexto,borradores.length]);
  const cerrar=function(){
    const filas=lote||[];
    setBorradores([]); setTextos({}); setLote(null);
    if(filas.length) set(function(s){ return bizumConceptoCerrar(s,filas); });
  };
  const guardar=function(){
    const filas=lote||[];
    let subidas=[], noAsentados=[], pendDespues=[];
    set(function(s){
      const conTexto=filas.filter(function(e){ return String(textos[e.id]||"").trim(); });
      const res=bizumConceptoGuardarDetalle(s,conTexto.map(function(e){ return {e:e, texto:textos[e.id]}; }));
      subidas=res.guardadas;
      noAsentados=res.borradores;
      // Las filas que se dejaron en blanco cuentan como «no lo sé» (revalidadas también).
      const out=bizumConceptoCerrar(res.state,filas.filter(function(e){ return conTexto.indexOf(e)<0; }));
      if(noAsentados.length) pendDespues=bizumConceptoPendientes(out);
      return out;
    });
    Promise.resolve().then(function(){
      if(noAsentados.length){
        setBorradores(noAsentados); setTextos({}); setLote(pendDespues);
      } else {
        setBorradores([]); setTextos({}); setLote(null);
      }
      // Sube el concepto a la nube por el mismo camino que la ficha (cloud.setExpenseNote), para que
      // el otro móvil lo vea y una bajada no lo pierda.
      subidas.forEach(function(u){
        if(!u.despues||!u.despues.notePending||!cloud.setExpenseNote) return;
        const at=u.despues.noteEditAt;
        Promise.resolve().then(function(){ return cloud.setExpenseNote(u.antes, u.despues.note); }).then(function(ack){
          if(!ack) return;
          set(function(s){ return Object.assign({},s,{expenses:s.expenses.map(function(e){
            return e.id===u.despues.id&&e.noteEditAt===at?Object.assign({},e,{notePending:false}):e; })}); }, false);
        },function(){});
      });
    });
  };
  const cerrarRef=useRef(null); cerrarRef.current=cerrar;
  const abierta=!!(lote&&lote.length||borradores.length);
  useBackClose(abierta,function(){ cerrarRef.current(); },lote||borradores);
  useEffect(function(){
    if(!abierta) return undefined;
    const kd=function(ev){ if(ev.key==="Escape"){ ev.preventDefault(); ev.stopPropagation(); cerrarRef.current(); } };
    document.addEventListener("keydown",kd,true);
    const id=requestAnimationFrame(function(){ const i=sheetRef.current&&sheetRef.current.querySelector("input"); if(i) i.focus(); });
    return function(){ document.removeEventListener("keydown",kd,true); cancelAnimationFrame(id); };
  },[abierta]);
  if(!abierta) return null;
  const filas=lote||[];
  const varios=filas.length>1;
  const alguno=filas.some(function(e){ return String(textos[e.id]||"").trim(); });
  return ReactDOM.createPortal(
    React.createElement("div",{className:"askback",onClick:cerrar,"data-testid":"bizum-concepto-fondo"},
      React.createElement("div",{className:"tabsheet",ref:sheetRef,role:"dialog","aria-modal":"true","aria-labelledby":"bizum-concepto-titulo",
        "data-testid":"bizum-concepto",onClick:function(ev){ ev.stopPropagation(); }},
        React.createElement("div",{className:"ts-title",id:"bizum-concepto-titulo"},t(varios?"bz_c_title_n":"bz_c_title")),
        filas.length>0&&React.createElement("div",{className:"ts-hint"},t("bz_c_sub")),
        borradores.length>0&&React.createElement("div",{className:"bz-c-borr","data-testid":"bizum-concepto-borrador",style:{marginTop:8,padding:"8px 10px",borderRadius:10,background:"var(--card2,rgba(128,128,128,.12))"}},
          React.createElement("div",{className:"meta",style:{marginBottom:4}},t("bz_c_chg")),
          borradores.map(function(b,i){
            return React.createElement("div",{key:(b.e&&b.e.id||"b")+"-"+i,style:{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginTop:4}},
              React.createElement("span",{style:{fontSize:13}},React.createElement("b",null,b.texto)," · ",(b.e&&b.e.merchant)||"—"," (−",eur(Math.abs(Number(b.e&&b.e.amount)||0)),")"),
              filas.length===1&&React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"bizum-concepto-usar",style:{padding:"4px 8px",fontSize:12},
                onClick:function(){ const id0=filas[0].id, txt=b.texto; setTextos(function(p){ const n=Object.assign({},p); n[id0]=txt; return n; }); setBorradores(function(prev){ return prev.filter(function(_,j){ return j!==i; }); }); }},t("bz_c_use")));
          })),
        filas.map(function(e){
          const banco=expenseBankOf(e), meta=[gxFecha(parseDate(e.date),"dia").replace(/,/g,""),banco?entOf(banco).label:""].filter(Boolean).join(" · ");
          return React.createElement("div",{key:e.id,className:"bz-c-fila","data-bizum":e.id,style:{marginTop:10}},
            React.createElement("div",{className:"row",style:{display:"flex",justifyContent:"space-between",gap:8}},
              React.createElement("span",null,React.createElement("b",null,comercioVisto(e,state.merchantAlias)||e.merchant||"—"),
                React.createElement("small",{className:"meta",style:{display:"block"}},meta)),
              React.createElement("span",{className:"num",style:{whiteSpace:"nowrap",flexShrink:0}},"−"+eur(Math.abs(e.amount)))),
            React.createElement("input",{className:"af-in ask-in",type:"text",maxLength:NOTE_MAX,"data-testid":"bizum-concepto-in",
              placeholder:t("bz_c_ph"),"aria-label":t("bz_c_ph"),value:textos[e.id]||"",
              onChange:function(ev){ const v=ev.target.value; setTextos(function(p){ const n=Object.assign({},p); n[e.id]=v; return n; }); },
              onKeyDown:function(ev){ if(ev.key==="Enter"&&alguno) guardar(); }}));
        }),
        React.createElement("div",{className:"ask-btns"},
          React.createElement("button",{type:"button",className:"btn btn-ghost","data-testid":"bizum-concepto-no",onClick:cerrar},t(filas.length?"bz_c_no":"bz_c_ok")),
          filas.length>0&&React.createElement("button",{type:"button",className:"btn btn-primary","data-testid":"bizum-concepto-ok",disabled:!alguno,onClick:guardar},t("bz_c_save")))
      )),
    document.body);
}
window.BizumConceptoHoja=BizumConceptoHoja;
