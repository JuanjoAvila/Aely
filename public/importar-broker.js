/* Importar el fichero de un bróker, fuera del index desde el 28/12/2026 (recorte de la portada): src/lazy/importar-broker.js →
   public/importar-broker.js. Las dos pantallas enteras, con el aplicar de Revolut, que ya iba dentro de la suya. Leer el fichero, casar y
   aplicar lo de los demás (`brokerAnalyze`, `brkApplyFile`…) sigue en 05-dialogs-inv: la conexión automática lo usa sin
   abrir ninguna. Allí están también sus puertas, `BrokerImport` y `BrokerFilePreview`. */
/* Importación por fichero, dentro de la ficha de Revolut en «Mis bancos».
   Previsualización obligatoria + mapeo por posición antes de aplicar: el usuario cuadra contra
   la app de su bróker y decide. Re-ancla participaciones y coste a las posiciones mapeadas (o
   crea nuevas). No pisa un ISIN real con el ticker. */
function BrokerImportHoja({state, set, fetchPrices}){
  const ent="revolut";
  const card=BROKER_FILE_CARDS[ent];
  const [text,setText]=useState("");
  const [parsed,setParsed]=useState(null);
  const [map,setMap]=useState({});
  const [mcost,setMcost]=useState({});      // coste € que TÚ tecleas para un metal (Revolut no lo trae)
  const [err,setErr]=useState(null);        // null | "bad" | "pnl" | "aux" | "other:<bróker>"
  /* La pata en EUROS de las conversiones a metal vive en el extracto de la cuenta NORMAL de
     Revolut, que no trae ni una posición. Se RECUERDA entre análisis para que los ficheros se
     puedan soltar de uno en uno y en cualquier orden.
     Feedback 2026-07-25: el usuario subió justo ese fichero —el que le hacía falta para que el
     oro dijera cuánto gana— y le saltó «No he podido leer el CSV», cuando se había leído
     perfectamente: los 1.000 € de sus seis conversiones a XAU estaban ahí. El error era del
     importador, que solo daba por «entendido» un fichero si sacaba POSICIONES. */
  const fiatRef=useRef({});
  const [doneN,setDoneN]=useState(null);
  const [steps,setSteps]=useState(false);
  // Coste efectivo de una posición: el del CSV si viniera, y para los metales el que teclees tú
  // (así el «sube/baja» sale — sin coste no hay % contra el que comparar, feedback 2026-07-17).
  const costOf=function(po){
    if(po.metal){ const raw=mcost[po.ticker]; const n=importeLeido(raw); if(n>0) return n; }
    return po.cost;
  };
  // Cada fichero es O acciones O materias primas (formatos que no se parecen en nada, ver
  // revoParseCommodities). Se admiten VARIOS a la vez y se fusionan: la cartera de Revolut
  // vive repartida en dos extractos y pedir dos pasadas era pedir que se le olvide una.
  const analyzeAll=function(txts){
    setErr(null); setDoneN(null);
    // La memoria entre tandas (fiatRef) es lo que deja soltar el extracto en € hoy y el de metales
    // mañana, o Transacciones antes que Cartera: ver brokerAnalyze.
    const r=brokerAnalyze(ent, txts, fiatRef.current);
    // Un fichero que SOLO aporta datos de ayuda está perfectamente entendido: lo que falta es el
    // otro. Decirlo así, en vez de «formato raro», es la diferencia entre saber qué subir y
    // probar ficheros a ciegas.
    if(r.err){ setErr(r.err); setParsed(null); return; }
    const acc=r.acc;
    const m={};
    acc.positions.forEach(function(po){
      // el metal primero por su vía (más específica que el matcher por palabras del nombre)
      const sug=(po.metal?revoMetalSuggest(po.ticker,state.investments):null)
        || brokerSuggest({ticker:po.ticker,name:po.name}, brkSyncCandidates(state.investments, "revolut"));
      // Sin sugerencia clara el defecto es NO TOCAR (antes era «crear nueva» y el import
      // sembraba posiciones extra de valores ya vendidos — feedback 2026-07-13). Solo con
      // la cartera vacía compensa crear todo de serie.
      m[po.key]=sug||((state.investments||[]).length?"":"__new");
    });
    setParsed(acc); setMap(m);
  };
  const analyze=function(txt){ analyzeAll([txt!=null?txt:text]); };
  const onFile=function(e){
    const files=Array.prototype.slice.call((e.target&&e.target.files)||[]); if(!files.length) return;
    Promise.all(files.map(function(f){ return new Promise(function(res){
      const r=new FileReader(); r.onload=function(){ res(String(r.result||"")); }; r.onerror=function(){ res(""); }; r.readAsText(f);
    }); })).then(function(txts){
      // con un solo fichero se rellena el textarea (permite reintentar «Analizar»); con varios
      // no: pegados uno detrás de otro serían un churro que ningún parser reconoce.
      setText(txts.length===1?txts[0]:"");
      analyzeAll(txts);
    });
  };
  const mappedN=parsed?parsed.positions.filter(function(p){ return map[p.key]; }).length:0;
  const apply=function(){
    const pos=parsed.positions;
    set(function(s){
      let inv=(s.investments||[]).map(function(i){
        const po=pos.find(function(p){ return map[p.ticker]===i.id; });
        if(!po) return i;
        const pcost=costOf(po);
        const patch={ shares:po.shares };
        if(pcost!=null) patch.cost=pcost;        // metales: si tecleaste el coste, entra; si no, se respeta el que hubiera
        if(!i.isin) patch.ticker=po.ticker;      // nunca pisar un ISIN real con un ticker
        // el valor se re-escala al nuevo nº de participaciones con el último precio conocido
        // (value/shares viejos). Antes el valor se quedaba tal cual y el % contra el coste
        // nuevo salía disparatado: un Broadcom con más acciones que ayer aparecía a −39%
        // cuando Revolut decía −6% (feedback 2026-07-13, «rotísimo»).
        const pps=(i.shares>0 && i.value>0)?(i.value/i.shares):null;
        // sin precio por participación (p.ej. el oro, que se llevaba a mano y sin «shares»)
        // el valor de partida es el coste; si tampoco hay coste, se deja el que ya tenía.
        // En los dos casos dura un suspiro: fetchPrices() al final lo pone en vivo.
        patch.value=+((pps!=null?pps*po.shares:(pcost!=null?pcost:(i.value||0)))).toFixed(2);
        return Object.assign({},i,patch);
      });
      const created=pos.filter(function(p){ return map[p.ticker]==="__new"; }).map(function(po){
        // sin precio en vivo (Revolut no da ISIN para el feed) → value arranca = coste; el usuario lo afina a mano.
        // Metal: si tecleaste el coste entra (así el % sube/baja sale); si no, cost null (sin % falso)
        // y value lo pone el precio en vivo (XAU→oro spot).
        const pcost=costOf(po);
        return { id:uid(), ent:"revolut", name:po.name, ticker:po.ticker, shares:po.shares,
                 value:pcost!=null?pcost:0, cost:pcost!=null?pcost:null, cur:po.cur||"EUR" };
      });
      if(created.length) inv=inv.concat(created);
      return Object.assign({},s,{investments:inv});
    });
    setDoneN(mappedN); setParsed(null); setText("");
    // y nada más re-anclar, precios en vivo en silencio: el valor pasa de «último conocido» a real
    if(fetchPrices) setTimeout(function(){ fetchPrices(true); },50);
  };
  // Vive dentro de la ficha de su bróker en Mis bancos (D1, 19/11): sin tarjeta ni monograma propio.
  const cardProps={className:"bk-flow","data-broker-file":ent};
  // El fichero de otro bróker no se manda a «su tarjeta», que ya no existe: se dice que ese entra
  // con su cuenta desde Mis bancos.
  const errTxt=!err?null:(err==="aux"?t("bi_err_fiat"):(err==="pnl"?t("bi_err_pnl")
    :(err.indexOf("other:")===0?tf("bf_err_other",{x:entOf(err.slice(6)).label}):t("bi_err"))));
  return React.createElement("div",cardProps,
    React.createElement("div",{className:"hint",style:{marginTop:0,marginBottom:8}},t("bi_hint")),
    React.createElement("button",{className:"chip",style:{marginBottom:10},onClick:function(){ setSteps(!steps); }}, (steps?"▾ ":"▸ ")+t(card.btn)),
    steps && React.createElement("ol",{className:"bf-in",style:{margin:"0 0 12px",paddingLeft:18,fontSize:12.5,color:"var(--muted)",lineHeight:1.6}},
      (t(card.steps)||[]).map(function(st,i){ return React.createElement("li",{key:i,style:{marginBottom:4}}, st); })
    ),
    !parsed && doneN==null && React.createElement(React.Fragment,null,
      React.createElement("label",{className:"btn btn-ghost btn-block",style:{cursor:"pointer",marginBottom:8}}, t(card.file),
        React.createElement("input",{type:"file",accept:card.accept,multiple:true,style:{display:"none"},onChange:onFile})),
      React.createElement("textarea",{className:"af-in",style:{width:"100%",minHeight:70,fontFamily:"monospace",fontSize:11,boxSizing:"border-box"},placeholder:t("bi_paste_ph"),value:text,onChange:function(e){ setText(e.target.value); }}),
      React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:8},disabled:!text.trim(),onClick:function(){ analyze(); }}, t("bi_analyze"))
    ),
    // «aux» no es un fallo: el fichero se leyó bien y sus datos están guardados. Va en caja
    // neutra (no de alarma) para no dar por roto lo que ha funcionado.
    err && React.createElement("div",{className:err==="aux"?"hint":"alarmbox",style:{marginTop:10}}, errTxt),
    parsed && React.createElement("div",{className:"bf-in"},
      React.createElement("div",{className:"hint",style:{marginTop:6}}, tf(parsed.positions.length===1?"bi_summary_one":"bi_summary",{n:parsed.positions.length, from:parsed.from||"—", to:parsed.to||"—"})),
      parsed.skipped>0 && React.createElement("div",{className:"hint",style:{marginTop:0}}, tf("bi_skipped",{n:parsed.skipped})),
      mappedN<parsed.positions.length && React.createElement("div",{className:"hint",style:{marginTop:4}}, t("bi_unmatched_hint")),
      parsed.positions.map(function(po){
        // desglose de la reconstrucción («N compras · M ventas · splits») para poder auditar
        // por qué salen estas participaciones cuando no cuadran con la app de Revolut
        const ops=[ po.buys>0?tf("bi_buys",{n:po.buys}):null, po.sells>0?tf("bi_sells",{n:po.sells}):null, po.splits>0?tf("bi_splits",{n:po.splits}):null ].filter(Boolean).join(" · ");
        return React.createElement("div",{key:po.ticker,className:"row",style:{alignItems:"flex-start",flexDirection:"column",gap:6}},
          React.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",gap:10}},
            React.createElement("div",{style:{minWidth:0}},
              React.createElement("div",{className:"rname"},(po.metal?po.name:po.ticker)+(po.cur&&po.cur!=="EUR"?(" · "+po.cur):"")),
              React.createElement("div",{className:"rsub"}, po.shares+" "+t(po.metal?"bi_oz":"bi_shares")+(ops?(" · "+ops):""))),
            // el coste de un metal no viene en el extracto: si lo tecleaste abajo lo mostramos, si no «—»
            React.createElement("div",{className:"rval num"}, (function(){ const c=costOf(po); return c!=null?eur(c):"—"; })())),
          React.createElement("select",{className:"af-in",value:map[po.ticker]||"",onChange:function(e){ const v=e.target.value; setMap(function(m){ const n=Object.assign({},m); n[po.ticker]=v; return n; }); }},
            React.createElement("option",{value:""},t("bi_notouch")),
            React.createElement("option",{value:"__new"},t("tr_createnew")),
            (state.investments||[]).map(function(i){ return React.createElement("option",{key:i.id,value:i.id}, i.name+(i.cur==="USD"?" ($)":"")); })
          ),
          // Metal: campo OPCIONAL para teclear lo que te costó en €. Revolut no lo trae en el CSV,
          // así que sin esto el oro/plata nunca puede pintar «sube/baja». Lo dejamos a mano y claro
          // (feedback 2026-07-17). Solo se pide si vas a tocar la posición (mapeada o nueva).
          po.metal && map[po.ticker] && React.createElement("input",{className:"af-in num",inputMode:"decimal",
            placeholder:t("bi_metal_cost_ph"), value:mcost[po.ticker]||"",
            onChange:function(e){ const v=e.target.value; setMcost(function(m){ const n=Object.assign({},m); n[po.ticker]=v; return n; }); }}),
          po.metal && map[po.ticker] && importeMalEscrito(mcost[po.ticker]) && React.createElement("div",{className:"hint",role:"alert"},t("g_invalid"))
        );
      }),
      // Si el coste ha salido solo (extracto en € cruzado) hay que DECIRLO: si no, el usuario ve
      // un número que no ha tecleado y no sabe de dónde sale ni si puede fiarse.
      parsed.positions.some(function(p){ return p.metal; }) && React.createElement("div",{className:"hint",style:{marginTop:4}},
        t(parsed.positions.some(function(p){ return p.metal && p.cost!=null; })?"bi_metal_auto":"bi_metal_hint")),
      (parsed.dividends>0) && React.createElement("div",{className:"hint",style:{marginTop:2}}, tf("bi_cash_info",{int:eur(0), div:eur(parsed.dividends)})),
      React.createElement("div",{className:"hint",style:{marginTop:2}}, t("bi_usd_hint")),
      React.createElement("button",{className:"btn btn-primary btn-block",style:{marginTop:12},disabled:mappedN===0,onClick:apply}, tf(mappedN===1?"bi_apply_one":"bi_apply",{n:mappedN})),
      React.createElement("button",{className:"btn btn-ghost btn-block",style:{marginTop:8},onClick:function(){ setParsed(null); }}, t("fj_cancel")),
      React.createElement("div",{className:"hint"},t("bi_apply_hint"))
    ),
    doneN!=null && React.createElement("div",{className:"hint",style:{color:"var(--mint)",fontWeight:700,marginTop:8}}, tf(doneN===1?"bi_done_one":"bi_done",{n:doneN}))
  );
}
/* Vista previa de DEGIRO / IBKR. Por fila: qué trae el fichero (participaciones, valor en su
   moneda) y el coste, o «—» con el porqué. Nada se aplica sin elegir a qué posición va. */
function BrokerFilePreviewHoja({parsed, ent, state, map, setMap, goneList, gone, setGone, mappedN, goneN, natAmt, apply, cancel, api}){
  // `api`: la misma vista para la conexión automática; solo cambian las frases que hablan de «fichero».
  const brokerName=entOf(ent).short||entOf(ent).label;
  const setOne=function(k,v){ setMap(function(m){ const n=Object.assign({},m); n[k]=v; return n; }); };
  const taken={}; Object.keys(map).forEach(function(k){ const v=map[k]; if(v && v!=="__new") taken[v]=1; });
  const sinPareja=parsed.positions.filter(function(p){ return !map[p.key]; });
  const warn=parsed.warnings||[];
  const sm={fontSize:12,color:"var(--muted)",lineHeight:1.4};
  const nPos=parsed.positions.length, nAp=mappedN+goneN;
  return React.createElement("div",{className:"bf-in"},
    // Una cartera de DEGIRO no trae fecha: sin ella, «· — → —» no dice nada y se quita.
    React.createElement("div",{className:"hint",style:{marginTop:6}}, (nPos===1?t("v4_inv_position"):tf("iv_positions",{n:nPos}))+(parsed.to?" · "+new Date(parsed.to+"T12:00:00").toLocaleDateString(loc(),{day:"2-digit",month:"short",year:"numeric"}):"")),
    sinPareja.length>0 && React.createElement("div",{style:{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",margin:"4px 0 6px"}},
      React.createElement("span",{className:"hint",style:{margin:0,flex:"1 1 160px"}}, t("bf_unmatched")),
      React.createElement("button",{type:"button",className:"chip","data-act":"bf-create-all",style:{minHeight:44},onClick:function(){
        setMap(function(m){ const n=Object.assign({},m); sinPareja.forEach(function(p){ n[p.key]="__new"; }); return n; }); }},
        sinPareja.length===1?t("bf_create_one"):tf("bf_create_all",{n:sinPareja.length}))),
    parsed.positions.map(function(po){
      // En la vía por conexión un coste que no llega no se pinta como «—» suelto: ya lo dice su línea.
      const cost=po.costEur!=null?eur(po.costEur):(po.cost!=null?natAmt(po.cost,po.cur):(api?null:"—"));
      /* Cripto (Kraken): la cantidad va en su unidad («0,25 BTC»), no en «participaciones», que son de
         fondos; y el símbolo no se repite en una tercera línea si ya es el nombre (filtro de diseño 19/11). */
      const cripto=api && !po.isin && po.sym && po.sym===po.name;
      const qty=po.shares.toLocaleString(loc(),{maximumFractionDigits:8})+" "+(cripto?po.sym:t("bi_shares"));
      return React.createElement("div",{key:po.key,className:"row","data-bf-row":po.key,style:{alignItems:"flex-start",flexDirection:"column",gap:6}},
        React.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",gap:10}},
          React.createElement("div",{style:{minWidth:0}},
            React.createElement("div",{className:"rname",style:{overflowWrap:"anywhere"}}, po.name+(po.cur!=="EUR"?" · "+po.cur:"")),
            React.createElement("div",{className:"rsub"}, qty+" · "+natAmt(po.valueHint,po.cur)),
            (po.isin||po.sym) && !cripto && React.createElement("div",{className:"rsub",style:{opacity:.8}}, po.isin||po.sym)),
          cost && React.createElement("div",{className:"rval num",style:{flex:"0 0 auto"}}, cost)),
        // Sin coste, o con coste sin anclar en €: se dice por qué en una línea.
        po.costWhy && React.createElement("div",{style:sm}, t("bf_cost_"+po.costWhy)),
        React.createElement("select",{className:"af-in bf-sel",value:map[po.key]||"",onChange:function(e){ setOne(po.key,e.target.value); }},
          React.createElement("option",{value:""},t("bi_notouch")),
          React.createElement("option",{value:"__new"},t("tr_createnew")),
          /* Una posición, una fila (revisión de dinero 19/11, R3): con dos filas a la misma solo se
             aplicaba la primera y la otra no sumaba nunca. La ya elegida en otra fila sale apagada. */
          (state.investments||[]).filter(function(i){ return brkTargetOk(i, ent); }).map(function(i){ return React.createElement("option",{key:i.id,value:i.id,disabled:!!taken[i.id]&&map[po.key]!==i.id}, i.ent===ent?i.name:i.name+" · "+(entOf(i.ent).short||entOf(i.ent).label)); })));
    }),
    goneList.length>0 && React.createElement("div",{style:{marginTop:10}},
      React.createElement("div",{className:"bk-sec",style:{marginBottom:4}}, api?tf("bx_gone_title",{x:brokerName}):t("bf_gone_title")),
      goneList.map(function(i){
        // El selector debajo y a todo el ancho, como en las filas de arriba: al lado, con letra
        // Enorme, el nombre bajaba a tres líneas.
        return React.createElement("div",{key:i.id,className:"row","data-bf-gone":i.id,style:{alignItems:"flex-start",flexDirection:"column",gap:6}},
          React.createElement("div",{className:"rname",style:{overflowWrap:"anywhere"}}, i.name),
          React.createElement("select",{className:"af-in bf-sel",value:gone[i.id]===""?"":"mark",
            onChange:function(e){ const v=e.target.value==="mark"?"mark":""; setGone(function(g){ const n=Object.assign({},g); n[i.id]=v; return n; }); }},
            React.createElement("option",{value:"mark"},t("bf_gone_mark")),
            React.createElement("option",{value:""},t("bi_notouch"))));
      })),
    warn.map(function(w,j){ return React.createElement("div",{key:j,className:"hint",style:{marginTop:4}}, tf("bf_w_"+w.k,{x:w.name||"",n:w.n||0})); }),
    (parsed.cash||[]).length>0 && React.createElement("div",{className:"hint",style:{marginTop:4}},
      tf(api?"bx_cash":"bf_cash",{x:parsed.cash.map(function(c){ return natAmt(c.amt,c.cur); }).join(" · ")})),
    React.createElement("div",{className:"hint",style:{marginTop:4}}, api?tf("bx_value",{x:brokerName}):t("bf_value_file")),
    React.createElement("div",{className:"bf-foot"},
      React.createElement("button",{className:"btn btn-ghost",style:{flex:"0 0 auto",minHeight:44},onClick:cancel}, t("fj_cancel")),
      /* Por conexión, «nada que aplicar» también es una respuesta: una cuenta vacía o todo en «no
         tocar» se confirma con «Listo» y queda decidido; si no, la primera lectura no acababa nunca. */
      React.createElement("button",{className:"btn btn-primary","data-act":"bf-apply",style:{flex:1,minHeight:44},disabled:nAp===0&&!api,onClick:apply}, nAp===0&&api?t("bx_review_done"):tf(nAp===1?"bi_apply_one":"bi_apply",{n:nAp})))
  );
}
