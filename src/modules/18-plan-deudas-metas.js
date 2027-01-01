/* ============================================================
   PLAN › BARRA DE REPARTO, HOJA «A DÓNDE VA TU SUELDO», DEUDAS Y METAS NUEVAS
   Prototipo aprobado: coord-notas/diseno-deudas-metas/prototipo.html. Las cifras salen del motor
   (`planReparto`, `deudasEscalera`, `metasResumen`, en 17-plan-reparto.js); aquí solo se pinta.
   ============================================================ */
const RPT_COLS={rec:"--s-rec",deu:"--s-deu",met:"--s-met",aho:"--s-aho",gas:"--s-gas",lib:"--s-lib"};
const RPT_I={
  chev:"M6 9.5l6 6 6-6", chevr:"M9 6l6 6-6 6", check:"M5 12.5l4.5 4.5L19 7.5", plus:"M12 5v14M5 12h14", x:"M6 6l12 12M18 6L6 18", back:"M15 5l-7 7 7 7"
};
function rptIcon(k,size,style){
  return React.createElement("svg",{viewBox:"0 0 24 24",width:size||16,height:size||16,fill:"none",stroke:"currentColor",strokeWidth:2.1,strokeLinecap:"round",
    strokeLinejoin:"round","aria-hidden":"true",style:style||undefined},React.createElement("path",{d:RPT_I[k]}));
}
// Céntimos → texto con la moneda de pantalla (y el ojo): sin signo, el signo lo pone la frase.
const rptC=function(c){ return eur(Math.abs(c||0)/100); };
const rptC0=function(c){ return eur0(Math.abs(c||0)/100); };
const rptPl=function(n,uno,muchos){ return n===1?uno:muchos; };
// Mes absoluto (año*12+mes0) → «feb 2027».
function rptMes(abs){
  const s=monthShort(abs%12);
  return (CURLANG==="en"?s:s.toLowerCase())+" "+Math.floor(abs/12);
}
// Y en corto para el pie de cada escalón: «feb 27».
function rptMesCorto(abs){
  const s=monthShort(abs%12);
  return (CURLANG==="en"?s:s.toLowerCase())+" "+String(Math.floor(abs/12)).slice(2);
}
const RPT_DEPS_REPARTO=function(s){
  return [s.expenses,s.fixed,s.debts,s.goals,s.reservaLog,s.aportaciones,s.ahorroMes,s.budget,s.settings,s.flows,s.oneoffs,s.accounts,s.deleted,s.reciboNo,
    s.bankTx,s.obAccounts,s.obLabels,s.obAbsorbedPending,s.obAbsorbedConfirmed,s._historyOwner,s.cuotaNo,s.cuotaAlias,s.cuotaMano,s.reciboBorrado,s.catOverrides];
};
function useReparto(state,totals){
  const hoy=totals&&totals.today;
  return useMemo(function(){ return planReparto(state,{saldo:totals&&typeof totals.liquid==="number"?totals.liquid:null}); },
    RPT_DEPS_REPARTO(state).concat([totals&&totals.liquid,hoy,totals&&totals.curMonth]));
}
/* Plan ya no lleva la fila «Libre · Entran» arriba (orden del dueño 24/11): el reparto y su frase viven en la hoja «A dónde va tu
   sueldo», que se abre desde la tarjeta de Recibos (ver `PlanMesTap`). Este componente solo la monta y le da su `openRef`. */
function RptBarra({state,set,showToast,totals,onJump,openRef}){
  const r=useReparto(state,totals), [abierta,setAbierta]=useState(false);
  useEffect(function(){ openRef.current=setAbierta; return function(){ openRef.current=null; }; },[openRef]);
  return abierta&&React.createElement(RptRepartoHoja,{r:r,state:state,set:set,showToast:showToast,totals:totals,onClose:function(){ setAbierta(false); },
    onJump:function(seg){ setAbierta(false); if(onJump) onJump(seg); }});
}
/* La cifra y la cuenta de Recibos como botón: mismo dibujo de siempre. Abre la hoja de «A dónde va tu sueldo» (lo dice la
   «i» del título); si los ingresos no llegan al plan, la etiqueta del botón lo dice también para quien la lee en voz alta. */
function rptResultadoCon(r){
  return r.libreCon==null?t("rpt_wait"):(r.faltaCon>0?t("rpt_faltan"):t("rpt_te_quedan"))+" "+rptC(r.libreCon);
}
function PlanMesTap({state,totals,onOpen,children}){
  const r=useReparto(state,totals);
  return React.createElement("button",{type:"button",className:"pr6-sum-tap","data-testid":"plan-cifras","aria-haspopup":"dialog",
    "aria-label":t("rpt_ver_reparto")+(r.libreCon!=null&&(r.yaTenias!=null||r.faltaCon>0)?". "+rptResultadoCon(r):""),onClick:onOpen},
    children,r.yaTenias!=null&&React.createElement("div",{className:"pr6-count","data-testid":"plan-reparto-res-cabecera"},rptResultadoCon(r)));
}
// El título de la cifra. En catalán, «a l'octubre» con los meses que empiezan por vocal; en los otros idiomas no toca nada.
function planQuedaTxt(m){ return tf("v4_plan_left",{month:monthLong(m-1)}).replace(/ al (?=[aeiou])/," a l'"); }
/* Recibos sin nada apuntado: sin la tarjeta del mes no había por dónde abrir la hoja, ni llegar desde ella a Ahorro (22/12/2026).
   Solo sale si hay sueldo o ahorro que repartir: con la app recién estrenada la pantalla se queda con su única acción. Con cargos
   repetidos sin importar la cifra es «—»: un «0,00 €» por pagar sería mentira. */
function PlanSueldoVacio({state,totals,month,cifra,onOpen}){
  const r=useReparto(state,totals);
  if(!(r.entra>0||r.ahoPlan>0)) return null;
  return React.createElement("div",{className:"v4-card v4-card-hero pr6-sum pr6-flat rise","data-testid":"plan-summary"},
    React.createElement("div",{className:"pr6-vista"},
      React.createElement("div",{className:"pr6-sum-h"},
        React.createElement("div",{className:"plan-tit"},
          React.createElement("div",{className:"v4-micro"}, planQuedaTxt(month)),
          RptInfo({onClick:onOpen}))),
      React.createElement(PlanMesTap,{state:state,totals:totals,onOpen:onOpen},
        React.createElement("div",{className:"serif num pr6-big"}, cifra))));
}
/* La «i» que abre «A dónde va tu sueldo», pegada al título: es LA MISMA de «Patrimonio neto» en Inicio. La propia, en
   verde y suelta a la derecha de la cifra, se veía a media pantalla y llamaba la atención (feedback 26/11). */
function RptInfo({onClick,testid}){
  return React.createElement("button",{type:"button",className:"v42-net-info","data-testid":testid||"plan-reparto-chip","aria-haspopup":"dialog","aria-label":t("rpt_chip"),title:t("rpt_chip"),onClick:onClick},"i");
}
/* Hoja genérica de esta pantalla: asa, título con cerrar, cuerpo con scroll y pie fijo opcional. */
function RptHoja({title,icono,onClose,back,onBack,children,foot,closer,testid}){
  const swipe=useSheetSwipe(true,onClose); useBackClose(true,swipe.close);
  if(closer) closer.current=swipe.close;
  // Esc cierra la hoja de arriba (lo tenía «Tu mes en cifras»; con una sola hoja lo hereda toda la pantalla).
  useEffect(function(){
    const key=function(e){ if(e.key==="Escape"){ e.stopPropagation(); swipe.close(); } };
    document.addEventListener("keydown",key);
    return function(){ document.removeEventListener("keydown",key); };
  },[swipe.close]);
  return ReactDOM.createPortal(React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
    React.createElement("div",Object.assign({className:"v4-sheet rpt-sheet",role:"dialog","aria-modal":true,"aria-label":title,"data-testid":testid||undefined,
      ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
      React.createElement("div",{className:"v4-sheet-handle"}),
      React.createElement("div",{className:"v4-sheet-body rpt-sb"},
        React.createElement("div",{className:"rpt-sh"},
          back&&React.createElement("button",{type:"button",className:"rpt-sback","aria-label":t("rpt_volver"),onClick:onBack},rptIcon("back",20)),
          icono||null,
          React.createElement("div",{className:"rpt-st"},title),
          React.createElement("button",{type:"button",className:"rpt-sx","aria-label":t("gl_cancel"),onClick:swipe.close},rptIcon("x",20))),
        children),
      foot&&React.createElement("div",{className:"rpt-sf"},foot))),document.body);
}
/* «5 recibos · 2 deudas» es la cabecera de «Ya pagados», cuyo importe lleva las dos cosas: sin decirlo la lista parecía
   no cuadrar (bug 1, 21/12/2026). En la hoja cada fila cuenta solo lo que suma su importe: Recibos sin deudas y Deudas
   en deudas DISTINTAS, pagadas o no (dos cuotas de la misma son una; dueño, 24/12/2026). */
function rptRecibosTxt(nRec,nDeudas){
  const deu=nDeudas>0?rptPl(nDeudas,t("rpt_n_deuda_1"),tf("rpt_n_deudas",{n:nDeudas})):"";
  if(deu&&!(nRec>0)) return deu;
  return rptPl(nRec,t("rpt_n_rec_1"),tf("rpt_n_rec",{n:nRec}))+(deu?" · "+deu:"");
}
const rptKv=function(k,v,key,testid){ return v==null?null:React.createElement("div",{className:"rpt-kv",key:key||k,"data-testid":testid},React.createElement("span",null,k),React.createElement("b",null,v)); };
function RptRepartoHoja({r,state,set,showToast,totals,onClose,onJump}){
  const [vista,setVista]=useState("reparto");
  const nombre={rec:t("rpt_rec"),deu:t("rpt_deu"),met:t("rpt_met"),aho:t("rpt_aho"),gas:t("rpt_gas")};
  if(vista==="gas"){
    const apartado=r.presupuestoBruto!=null&&r.presupuesto!=null?r.presupuestoBruto-r.presupuesto+r.despensa:0, conPartes=apartado>0||r.despensa>0;
    return React.createElement(RptHoja,{title:t("rpt_gas"),onClose:onClose,back:true,onBack:function(){ setVista("reparto"); },testid:"plan-reparto-detalle"},
      React.createElement("div",{className:"rpt-sg"},rptKv(t("rpt_gastado"),rptC(r.gastado)),
        r.otrosAplicados>0?rptKv(t("rpt_ingreso_compensa"),"- "+rptC(r.otrosAplicados),"compensa"):null,
        r.otrosAplicados>0?rptKv(t("rpt_gasto_neto"),rptC(r.gasNeto),"neto"):null,
        /* Con algo apartado para metas o deudas se enseña la cuenta entera: un «Presupuesto 1.310 €» a secas,
           justo después de guardar 1.600, parecía que el cambio no había llegado (#1109, 20/12/2026). */
        conPartes?rptKv(t("rpt_pres_bruto"),rptC(r.presupuestoBruto),"bruto"):null,
        apartado>0?rptKv(t("rpt_apartado"),"−"+rptC(apartado),"apartado"):null,
        r.despensa>0?rptKv(t("rpt_despensa"),"+"+rptC(r.despensa),"despensa"):null,
        r.presupuesto==null?null:rptKv(conPartes?t("rpt_limite"):t("rpt_presupuesto"),rptC(r.presupuesto)),
        // Lo que ha entrado aparte da margen: con su línea, la resta se puede seguir con el dedo.
        r.presupuesto!=null&&r.otros>r.otrosAplicados?React.createElement("div",{className:"hint"},t("rpt_ingreso_exceso")+": "+rptC(r.otros-r.otrosAplicados)):null,
        r.presupuesto==null?null:rptKv(r.contra>r.presupuesto?t("rpt_de_mas"):t("rpt_quedan"),rptC(Math.abs(r.presupuesto-r.contra)))));
  }
  if(vista==="aho"){
    /* El ahorro al mes es la suma del plan por bróker y banco (`SavingsPlanCard`, `state.aportaciones`), como antes del
       «Ahorro al mes» de la hoja del presupuesto (quitado el 30/11/2026 por orden del dueño). */
    const aps=(state.aportaciones||[]).filter(function(a){ return a&&Number(a.amount)>0; });
    const detectada=set?aportacionDetectada(state,r):null;
    // Se mira otra vez DENTRO del updater: con dos toques seguidos el segundo llega antes de repintar y añadiría otra igual.
    const anadirDetectada=function(){
      const nueva=Object.assign({id:uid(),name:t("bolsa_inversion")},detectada);
      set(function(s){ return (s.aportaciones||[]).some(function(a){ return a&&Number(a.amount)>0; })?s:Object.assign({},s,{aportaciones:(s.aportaciones||[]).concat([nueva])}); });
      if(showToast) showToast(t("sv_saved"));
    };
    return React.createElement(RptHoja,{title:t("rpt_aho"),onClose:onClose,back:true,onBack:function(){ setVista("reparto"); },testid:"plan-reparto-detalle"},
      set&&React.createElement(SavingsPlanCard,{state:state,set:set,totals:totals,showToast:showToast}),
      React.createElement("div",{className:"rpt-sg"},/* Sin ninguna aportación, «0,00 €» parecía un fallo con dinero ya invertido (bug 2, 21/12/2026): se dice que
           no hay plan y, si hay algo invertido, se propone añadir lo detectado: entra al plan solo si se toca el botón. */
        r.sinAportacion?rptKv(t("bud_ahorro_mes"),t("rpt_sin_aportacion"),"sinap"):rptKv(t("bud_ahorro_mes"),rptC(r.ahoPlan)),
        r.sinAportacion&&r.inversion>0?React.createElement("div",{className:"hint",key:"sug","data-testid":"rpt-aho-sugerencia"},tf("rpt_aho_detectado",{x:rptC(r.inversion)})):null,
        detectada?React.createElement("button",{type:"button",className:"rpt-btn",key:"anadir","data-testid":"rpt-aho-anadir",style:{width:"100%",margin:"10px 0 14px"},onClick:anadirDetectada},tf("rpt_aho_anadir",{x:reservaEur(detectada.amount)})):null,
        rptKv(t("rpt_invertido"),rptC(r.inversion)),
        (r.inversionIds||[]).map(function(id){ const e=(state.expenses||[]).find(function(x){ return x&&x.id===id; });
          return e?rptKv((e.merchant||t("rpt_invertido"))+" · "+(function(d){ return d.getDate()+"/"+(d.getMonth()+1); })(new Date(dateMs(e.date))),eur(e.amount),"inv"+id):null; }),
        !set&&aps.map(function(a){ return rptKv(a.name||t("d_saving"),rptC(Math.round(Number(a.amount)*100)),a.id); })));
  }
  // i547: cuatro filas, una sola cifra grande. Cada grupo abre el detalle
  // original sin ocultar ninguno de los destinos ni sumar dos veces un ingreso.
  const grupoNombre={entradas:t("rpt_tenias_entrado"),recdeu:t("rpt_rec_deu"),ahomet:t("rpt_aho_met"),gas:t("rpt_ya_gastado")};
  const grupoItems={recdeu:[{k:"rec",c:r.rec},{k:"deu",c:r.deu}],ahomet:[{k:"aho",c:r.aho},{k:"met",c:r.met}]};
  const firmado=function(c){return (c<0?"- ":"")+rptC(c);};
  const fila=function(k,label,c,act,entrada,sub){
    return React.createElement("button",{key:k,type:"button",className:"cas-row cas-compact","data-k":k,"data-c":c,onClick:act},
      React.createElement("span",{className:"cas-nm"},sub!=null?React.createElement(React.Fragment,null,React.createElement("span",{className:"rpt-sw",style:{background:"var("+RPT_COLS[k]+")"},"aria-hidden":true}),label,React.createElement("span",{className:"cas-sub",style:{display:"block"}},sub)):label),
      React.createElement("span",{className:"cas-am","data-testid":entrada?"plan-reparto-entra":undefined},c==null?"—":(entrada?firmado(c):"- "+rptC(c)),rptIcon("chevr",13,{marginLeft:6,opacity:.5,verticalAlign:"-1px"})));
  };
  if(vista==="entradas"){
    return React.createElement(RptHoja,{title:grupoNombre.entradas,onClose:onClose,back:true,onBack:function(){setVista("reparto");},testid:"plan-reparto-detalle"},
      React.createElement("div",{className:"rpt-sg"},
        rptKv(t("rpt_entran"),r.entraNeto==null?null:firmado(r.entraNeto),"entra"),
          r.otrosAplicados>0?React.createElement("div",{className:"hint"},t("rpt_ingreso_compensa")+": "+rptC(r.otrosAplicados)):null,
        r.yaTenias!=null?rptKv(tf("rpt_ya_tenias",{bank:entOf(r.yaTeniasEnt).label}),firmado(r.yaTenias),"tenias","plan-reparto-ya-tenias"):null,
        r.pendienteAnterior>0?rptKv(t("rpt_pendiente_anterior"),"- "+rptC(r.pendienteAnterior),"pendiente"):null,
        r.traspaso>0?rptKv(t("rpt_traspaso"),rptC(r.traspaso),"interno"):null,
        r.traspaso>0?React.createElement("div",{className:"hint"},t("rpt_traspaso_no_suma")):null,
        r.totalConNeto!=null?rptKv(t("rpt_para_mes"),firmado(r.totalConNeto),"total","plan-reparto-total-con"):null));
  }
  if(grupoItems[vista]){
    return React.createElement(RptHoja,{title:grupoNombre[vista],onClose:onClose,back:true,onBack:function(){setVista("reparto");},testid:"plan-reparto-detalle"},
      React.createElement("div",{className:"cas-list"},grupoItems[vista].map(function(x){
        return fila(x.k,nombre[x.k],x.c,function(){if(x.k==="aho")setVista("aho");else onJump(x.k==="rec"?"recibos":x.k==="deu"?"deudas":"metas");},false,x.k==="rec"?rptRecibosTxt(r.nRec,0):x.k==="deu"?rptPl(r.nDeu,t("rpt_n_deuda_1"),tf("rpt_n_deudas",{n:r.nDeu})):x.k==="aho"?t("rpt_plan_mensual"):tf("rpt_n_ritmo",{n:r.nMet}));
      })));
  }
  const importe=r.libreCon, falta=importe!=null&&importe<0;
  const fecha=r.periodo&&r.periodo.cycle&&r.periodo.endMs>r.now?new Date(r.periodo.endMs).toLocaleDateString(undefined,{day:"numeric",month:"long"}):null;
  const presupuestoFalta=importe==null?0:Math.max(0,r.previsto-Math.max(0,importe));
  return React.createElement(RptHoja,{title:t("rpt_sheet_title"),onClose:onClose,testid:"plan-reparto-hoja"},
    React.createElement("div",{className:"cas-list cas-i547","data-testid":"plan-cascada"},
      fila("entradas",grupoNombre.entradas,r.totalConNeto,function(){setVista("entradas");},true),
      fila("recdeu",grupoNombre.recdeu,r.rec+r.deu,function(){setVista("recdeu");}),
      fila("ahomet",grupoNombre.ahomet,r.aho+r.met,function(){setVista("ahomet");}),
      fila("gas",grupoNombre.gas,r.gasNeto,function(){setVista("gas");})),
    React.createElement("div",{className:"cas-res cas-i547-res"+(falta?" rojo":" verde"),"data-testid":"plan-reparto-res"},
      React.createElement("span",{className:"cas-res-l"},importe==null?t("rpt_wait"):falta?t("rpt_faltan"):t("rpt_te_quedan")),
      importe!=null&&React.createElement("b",{className:"num","data-testid":"plan-reparto-cifra"},rptC(Math.abs(importe)))),
    React.createElement("div",{className:"cas-i547-hint"},fecha?tf("rpt_hasta_nomina",{d:fecha}):r.periodo&&r.periodo.cycle?t("rpt_hasta_proxima"):t("rpt_hasta_mes")),
    presupuestoFalta>0&&React.createElement("div",{className:"cas-i547-hint","data-testid":"plan-reparto-prevision"},tf("rpt_pres_falta_i547",{x:rptC(presupuestoFalta)})));

}

/* ---------------- Interruptor «Restar del presupuesto» (ficha de una deuda y hoja de alta/edición) ---------------- */
// Cuánto cambia el reparto al encender o apagar ESTA deuda; las demás se quedan como están. Todo sale de `planReparto`
// con y sin el interruptor: aquí no se calcula dinero, solo se eligen las cifras que explican el efecto en tu presupuesto de Gastos.
function rptRestarNums(state,d){
  const con=function(on){ return Object.assign({},state,{debts:(state.debts||[]).map(function(x){
    if(x.id!==d.id) return x;
    const y=Object.assign({},x); if(on) y.restarPres=true; else delete y.restarPres;
    return y; })}); };
  const off=planReparto(con(false),{}), on=planReparto(con(true),{}), enc=d.restarPres===true;
  // `contra`, como Gastos: lo que ha entrado aparte da margen. Con lo gastado entero avisaba de pasarse sin pasarse (21/12/2026).
  const despues=on.presupuestoRaw==null?0:on.presupuestoRaw-on.contra;
  const q=on.reservaDeudas-off.reservaDeudas;
  // Tu presupuesto de Gastos, con y sin la cuota dentro; el aviso de pasarte compara lo gastado con el de después.
  const pa=off.presupuesto==null?0:off.presupuesto, pb=on.presupuesto==null?0:on.presupuesto;
  return {sinPresupuesto:off.sinPresupuesto,
    p:pa!==pb?tf("rpt_gas_pasa",{a:rptC(pa),b:rptC(pb)}):"",
    // La fila Gastos del reparto es lo gastado de verdad (26/11): el interruptor ya no mueve nada a «Te sobran», solo baja el presupuesto.
    m:tf("rpt_salen",{x:rptC(q)}),
    w:despues<0?tf(enc?"rpt_te_pasas":"rpt_te_pasarias",{x:rptC(-despues)}):""};
}
/* La fila del interruptor, una sola para la ficha de la deuda, la hoja de alta y la de edición (y la de metas). */
function RptSwitch({on,onClick,sub,act}){
  return React.createElement("button",{type:"button",className:"rpt-rsv-h",role:"switch","aria-checked":!!on,"data-act":act||"restar-presupuesto",onClick:onClick},
    React.createElement("span",null,React.createElement("span",{className:"rpt-rsv-t"},t("rpt_resta_t")),sub?React.createElement("span",{className:"rpt-rsv-s"},sub):null),
    React.createElement("span",{className:"rpt-swt"}));
}
/* El interruptor dentro de una hoja de alta o edición (deuda o meta): la misma fila, con su caja. Sin presupuesto no hay de dónde
   restar y se dice, como en la ficha. `sub` fija la línea de debajo (las metas dicen el aporte); si no, la cuota al mes. */
function RptRestarHoja({state,on,cuota,sub,onToggle}){
  const sin=useMemo(function(){ return planReparto(state,{}).sinPresupuesto; },RPT_DEPS_REPARTO(state));
  if(sin) return React.createElement("div",{className:"rpt-rsv"},React.createElement("span",{className:"rpt-rsv-t"},t("rpt_resta_t")),React.createElement("span",{className:"rpt-rsv-s"},t("rpt_sin_pres")));
  return React.createElement("div",{className:"rpt-rsv","data-testid":"hoja-restar"},
    React.createElement(RptSwitch,{on:on,onClick:onToggle,act:"hoja-restar",sub:sub!==undefined?sub:(cuota>0?tf("rpt_resta_s",{x:rptC(Math.round(cuota*100))}):"")}));
}
function RptRestar({state,set,d,cuota}){
  const n=rptRestarNums(state,d), enc=d.restarPres===true;
  if(n.sinPresupuesto) return React.createElement("div",{className:"rpt-rsv"},React.createElement("span",{className:"rpt-rsv-t"},t("rpt_resta_t")),React.createElement("span",{className:"rpt-rsv-s"},t("rpt_sin_pres")));
  const cambia=function(){
    set(function(s){ return Object.assign({},s,{debts:(s.debts||[]).map(function(x){
      if(x.id!==d.id) return x;
      const y=Object.assign({},x); if(enc) delete y.restarPres; else y.restarPres=true;
      return y; })}); });
  };
  return React.createElement("div",{className:"rpt-rsv","data-rsv":d.id},
    React.createElement(RptSwitch,{on:enc,onClick:cambia,sub:tf("rpt_resta_s",{x:rptC(cuota)})}),
    React.createElement("div",{className:"rpt-pvb"},
      n.p&&React.createElement("div",{"data-pv":"p"},n.p),
      React.createElement("div",{"data-pv":"m"},n.m),
      n.w&&React.createElement("div",{className:"rpt-pvw","data-pv":"w"},n.w)));
}

/* ---------------- Escalera de cuotas ---------------- */
function RptEscalera({state,d}){
  const [sel,setSel]=useState(null);
  const e=useMemo(function(){ return deudasEscalera(state); },[state.debts,state.fixed,state.expenses,state.deleted,state.accounts]);
  const i=e.pasos.findIndex(function(x){ return x.id===d.id; });
  if(i<0) return null;
  const pasos=[{k:"hoy",v:e.hoy}].concat(e.pasos.map(function(x){ return {k:x.id,v:x.v,ultimo:x.ultimo,desde:x.desde,final:x.final,c:x.c}; }));
  const idx=i+1, show=idx>4?pasos.slice(0,4).concat([pasos[idx]]):pasos.slice(0,5);
  const max=Math.max.apply(null,show.map(function(x){ return x.v; }).concat([1]));
  const nombreDe=function(id){ const dd=(state.debts||[]).find(function(x){ return x.id===id; }); return dd?dd.name:""; };
  const cap=function(x){
    if(x.k==="hoy") return tf("rpt_esc_hoy",{x:rptC0(x.v)});
    return tf("rpt_esc_desde",{m:rptMes(x.desde),name:nombreDe(x.k),x:rptC0(x.c)})+(x.final>0?" · "+tf("rpt_esc_final",{x:rptC0(x.final),m:rptMes(x.ultimo)}):"");
  };
  // Al pintar la línea, el importe «−260 €/mes» (o «/mo») va en un trozo que no se parte; la frase sí puede saltar en los « · ».
  const linea=function(x){
    const s=cap(x);
    if(x.k==="hoy") return s;
    const a=s.lastIndexOf("−"+rptC0(x.c));
    if(a<0) return s;
    const f=s.indexOf(" · ",a), b=f<0?s.length:f;
    return [s.slice(0,a),React.createElement("span",{key:"imp",style:{whiteSpace:"nowrap"}},s.slice(a,b)),s.slice(b)];
  };
  const act=sel!=null&&show[sel]?sel:show.findIndex(function(x){ return x===pasos[idx]; });
  return React.createElement("div",{className:"rpt-sg","data-stair":d.id},
    React.createElement("div",{className:"rpt-stairs",role:"group","aria-label":t("rpt_esc_aria"),style:{gridTemplateColumns:"repeat("+show.length+",minmax(0,1fr))"}},
      show.map(function(x,n){
        return React.createElement("button",{key:x.k,type:"button",className:"rpt-stp","aria-pressed":n===act,"aria-label":cap(x),"data-cap":cap(x),onClick:function(){ setSel(n); }},
          x.final>0&&React.createElement("span",{className:"rpt-fin"},"+"+Math.round(x.final/100).toLocaleString(CURLANG==="en"?"en-GB":"es-ES")),
          React.createElement("em",null,Math.round(x.v/100).toLocaleString(CURLANG==="en"?"en-GB":"es-ES")),
          React.createElement("i",{style:{height:Math.max(3,x.v/max*44)+"px"}}),
          React.createElement("small",null,x.k==="hoy"?t("rpt_hoy"):rptMesCorto(x.desde)));
      })),
    React.createElement("div",{className:"rpt-stc","aria-live":"polite"},linea(show[act]||show[0])));
}

/* ---------------- Deudas: lista y ficha ---------------- */
function rptFinTexto(finAbs,n){
  if(finAbs==null) return "";
  return n===1?tf("rpt_d_ultima",{m:rptMes(finAbs)}):n!=null&&n<=3?tf("rpt_d_quedan",{n:n,m:rptMes(finAbs)}):tf("rpt_d_acaba",{m:rptMes(finAbs)});
}
function RptFila({id,l,nombre,punto,sub,subCls,subTest,am,amCls,onClick,attrs}){
  return React.createElement("button",Object.assign({type:"button",className:"rpt-row","aria-label":nombre,onClick:onClick},attrs||{}),
    React.createElement("span",{className:"rpt-l"},l),
    React.createElement("span",{className:"rpt-nm"},nombre,punto||null),
    React.createElement("span",{className:"rpt-sub "+(subCls||""),"data-testid":subTest||undefined},sub),
    React.createElement("span",{className:"rpt-am "+(amCls||"")},am));
}
const rptDia=function(d,m){ return [React.createElement("div",{className:"rpt-d",key:"d"},d),React.createElement("div",{className:"rpt-m",key:"m"},m)]; };
/* El icono sale del nombre (no lo elige nadie), con el trazo de la barra de abajo en vez de emojis de colores:
   cada móvil los pinta distinto y desentonaban (auditoría 15/11, DIS-27). */
function rptDebtIco(name){
  const k=debtIcoKind(name);
  return React.createElement("span",{className:"rpt-dico"},React.createElement("svg",{viewBox:"0 0 24 24",width:22,height:22,fill:"none",stroke:"currentColor",strokeWidth:2.1,strokeLinecap:"round",
    strokeLinejoin:"round","aria-hidden":"true","data-ico":k},DEBT_ICO[k].map(function(e,i){ return React.createElement(e[0],Object.assign({key:i},e[1])); })));
}
/* Pie de una ficha: la acción principal sola y, debajo, Editar y Eliminar como texto, alineados y sin peso (Eliminar en coral;
   el borrado pide confirmación en quien lo recibe). Una sola jerarquía para deudas y metas. */
function rptPie(principal,onEditar,onEliminar){
  return [principal||null,React.createElement("div",{key:"s",className:"rpt-sf-2"},
    React.createElement("button",{type:"button",className:"rpt-lnk","data-act":"ficha-editar",onClick:onEditar},t("fj_edit")),
    React.createElement("button",{type:"button",className:"rpt-lnk del","data-act":"ficha-eliminar",onClick:onEliminar},t("rpt_eliminar")))];
}
/* EL SALDO QUE DICE TU BANCO (26/12/2026). Hasta hoy a una deuda con interés se le restaba la cuota entera, y al editarla
   ese error se quedaba dentro de `value`. La app no puede saber cuánto es: se pregunta una vez y solo cambia lo que se escriba.
   `saldoBanco` viaja en la deuda: true = lo escribió la persona; "no" = «Ahora no». */
// Con un tipo que no cuadra con la cuota no se descuenta nada (`debtTipoMes`): decir que sí sería falso.
// Con pago final y sin plazo tampoco: `debtEditResult` no deja guardar otro saldo hasta que ponga el plazo.
function debtPideSaldo(d){ return !!d&&!d.saldoBanco&&!d.settledAt&&!d.archivedAt&&!(d.balloon>0)&&debtTipoMes(d)>0&&debtBalance(d)>0.005; }
// Euros tecleados con el teclado del móvil o copiados del banco (88.339,65). null = vacío o no se sabe leer: no se guarda y se dice.
function importeLeido(raw){
  const s=String(raw==null?"":raw).replace(/[\s€]/g,"");
  // Tres cifras tras un punto o una coma son miles: «88.339» se guardaba como 88,34 (revisión externa 26/12/2026).
  const m=/^([1-9]\d{0,2}(?:([.,])\d{3})(?:\2\d{3})*)(?:(?!\2)[.,](\d{1,2}))?$/.exec(s);
  if(!m&&!/^\d*(?:[.,]\d{0,2})?$/.test(s)) return null;
  const n=Math.round(planEditNumber(m?m[1].replace(/[.,]/g,"")+"."+(m[3]||"0"):s)*100)/100;
  return n>=0?n:null;
}
function importeMalEscrito(raw){ return importeLeido(raw)==null&&String(raw==null?"":raw).trim()!==""; }
// Un saldo a 0 no: para eso está liquidarla.
function debtSaldoLeido(raw){ return importeLeido(raw)||null; }
// La deuda ya contestada; saldo null = «Ahora no», que no toca ninguna cifra. Sin resultado = no se puede guardar.
function debtContestaSaldo(d,saldo){
  if(saldo==null) return d.saldoBanco?d:Object.assign({},d,{saldoBanco:"no"});
  const r=debtEditResult(d,Object.assign(debtEditDraft(d),{balance:String(saldo)}));
  // También si confirma la cifra que ya veía: con el ancla vieja, un móvil sin actualizar que cambiara el tipo o la cuota la movía.
  return r.error?null:Object.assign({},debtReancla(r.item,saldo),{saldoBanco:true});
}
function DebtSaldoBanco({d,h,nombre}){
  const [txt,setTxt]=useState(""),[err,setErr]=useState("");
  if(!debtPideSaldo(d)) return null;
  const bal=debtBalance(d), eu=function(n){ return DISP.oculto?eur(n):NF.format(n)+" €"; };
  const aplica=function(saldo){
    // Sobre la deuda de ahora, no la pintada: mientras se confirma puede llegar otra de la nube.
    h.set(function(s){ return Object.assign({},s,{debts:(s.debts||[]).map(function(x){ return x.id===d.id?debtContestaSaldo(x,saldo)||x:x; })}); });
    if(saldo!=null&&h.toast) h.toast(t("plan_edit_saved"));
  };
  const guardar=function(){
    const n=debtSaldoLeido(txt);
    if(n==null){ setErr("db_banco_err"); return; }
    if(!debtContestaSaldo(d,n)){ setErr("plan_edit_invalid"); return; }
    setErr("");
    // Muy lejos de lo que se ve suele ser un punto o un cero de más: se confirma, no se rechaza.
    if(Math.abs(n-bal)<=bal*0.2){ aplica(n); return; }
    askConfirm({title:tf("db_banco_lejos",{x:NF.format(n)+" €"}),sub:tf("db_banco_ves",{x:eu(bal)}),ok:t("save")}).then(function(si){ if(si) aplica(n); });
  };
  return React.createElement("div",{className:"rpt-rsv","data-saldo-banco":d.id},
    nombre&&React.createElement("span",{className:"rpt-rsv-s"},d.name),
    React.createElement("span",{className:"rpt-rsv-t"},t("db_banco_q")),
    React.createElement("label",{className:"dbx-tile",style:{margin:"10px 0"}},
      React.createElement("span",null,tf("db_banco_ves",{x:eu(bal)})),
      React.createElement("div",{className:"dbx-amt"},
        React.createElement("input",{className:"serif num",style:{flex:1},inputMode:"decimal",autoComplete:"off","aria-label":t("db_banco_q"),"aria-invalid":!!err,value:txt,
          onChange:function(e){ setTxt(e.target.value); setErr(""); }}),
        React.createElement("b",null,"€"))),
    err&&React.createElement("div",{className:"hint dbx-err",role:"alert",style:{marginBottom:10}},t(err)),
    React.createElement("div",{className:"af-row"},
      React.createElement("button",{type:"button",className:"btn dbx-soft",style:{flex:1},"data-act":"saldo-banco-no",onClick:function(){ aplica(null); }},t("rr_dismiss")),
      React.createElement("button",{type:"button",className:"rpt-btn",style:{flex:1},"data-act":"saldo-banco-ok",onClick:guardar},t("save"))));
}
/* Ficha de una deuda: lo que debes, el interruptor, la escalera y los datos; amortizar, editar y eliminar al pie. */
function RptDeudaFicha({d,state,set,r,h,onClose}){
  const bal=debtBalance(d), orig=d.original||bal, paid=Math.max(0,orig-bal), pct=Math.min(100,orig>0?paid/orig*100:0);
  const li=debtLeftInfo(d), hoy=madridYmdParts(Date.now());
  const fila=r.deudas.find(function(x){ return x.id===d.id; }), cuota=fila?fila.una||fila.c:repCts(d.monthly);
  const e=useMemo(function(){ return deudasEscalera(state); },[state.debts,state.fixed,state.expenses,state.deleted]);
  const paso=e.pasos.find(function(x){ return x.id===d.id; });
  const day=cleanDay(dayOf(d)), desc=d.monthly>0?deudaDescuentoMes(state,d,hoy.y,hoy.m,hoy.d):null;
  // El banco cobra otro día dos meses seguidos (`debtDiaBanco`, fallo real 08/12): se propone cambiarlo.
  const banco=day!=null&&bal>0.005?debtDiaBanco(state,d,hoy.y,hoy.m):null, proponDia=banco&&banco.seguidos>=2?banco.dia:null;
  const [datos,setDatos]=useState(false);
  const [confId,setConfId]=useState(null);
  const dConfs=useMemo(function(){ return typeof pagoConflictosDe==="function"?pagoConflictosDe(state,"d",d.id):[]; },[state.debts,state.shared,state.expenses,state.reciboNo,d.id]);
  const viva=bal>0.005;
  const cierra=useRef(null);
  const pie=rptPie(viva
    ?React.createElement("button",{key:"a",type:"button",className:"rpt-btn","data-act":"ficha-amortizar",onClick:function(){ h.amortizar(d,function(){ if(cierra.current) cierra.current(); }); }},t("db_amortize"))
    :React.createElement("button",{key:"a",type:"button",className:"rpt-btn","data-act":"ficha-cerrar-deuda",onClick:function(){ if(d.settledAt) h.archivar(d); else h.liquidada(d); onClose(); }},t(d.settledAt?"db_archive":"db_settle_ok")),
    function(){ onClose(); h.editar(d); },function(){ onClose(); h.eliminar(d); });
  return React.createElement(RptHoja,{title:d.name,icono:rptDebtIco(d.name),onClose:onClose,closer:cierra,foot:pie,testid:"plan-deuda-ficha"},
    React.createElement("div",{className:"rpt-big","data-testid":"ficha-saldo",style:{marginTop:8}},eur(bal)),
    dConfs.length>0&&React.createElement("div",{className:"rpt-hs","data-testid":"debt-sin-conciliar",style:{color:"var(--coral)",fontWeight:600}},t("pg_sin_conciliar")),
    dConfs.length>0&&React.createElement(PagoConflictoAviso,{confs:dConfs,state:state,onElegir:setConfId}),
    confId&&React.createElement(PagoConflictoView,{state:state,set:set,bankId:confId,onClose:function(){ setConfId(null); }}),
    viva&&React.createElement("div",{className:"rpt-hs"},tf("rpt_d_amortizado",{p:Math.round(pct)})),
    viva&&React.createElement("div",{className:"rpt-bar"},React.createElement("i",{style:{width:pct+"%"}})),
    !viva&&React.createElement("div",{className:"rpt-hs"},t(d.settledAt?"db_settled":"db_est_zero")),
    React.createElement(DebtSaldoBanco,{d:d,h:h}),
    viva&&React.createElement(RptRestar,{state:state,set:set,d:d,cuota:cuota}),
    viva&&React.createElement(RptEscalera,{state:state,d:d}),
    viva&&day==null&&React.createElement("div",{className:"rpt-kv",style:{marginTop:10}},React.createElement("span",null,t("rpt_d_dia_cobro")),
      React.createElement("button",{type:"button",className:"rpt-link",style:{minHeight:44,padding:8,margin:"-10px -8px"},"data-act":"ficha-poner-dia",onClick:function(){ onClose(); h.ponerDia(d); }},t("rpt_d_poner_dia"))),
    proponDia!=null&&React.createElement("div",{className:"rpt-kv","data-testid":"debt-dia-banco",style:{marginTop:10}},React.createElement("span",null,tf("rpt_d_banco_dia",{d:proponDia})),
      React.createElement("button",{type:"button",className:"rpt-link",style:{minHeight:44,padding:8,margin:"-10px -8px"},"data-act":"ficha-dia-banco",onClick:function(){
        set(function(s){ return Object.assign({},s,{debts:(s.debts||[]).map(function(x){ if(x.id!==d.id) return x; const n=Object.assign({},x,{day:proponDia}); return debtInteres(x)>0?debtReancla(n,debtBalance(x)):n; })}); });
      }},tf("rpt_d_banco_ok",{d:proponDia}))),
    desc&&desc.amt>0&&React.createElement("div",{className:"rpt-hs","data-testid":"debt-descuento"},tf("pr6_pagas_mas",{a:eur(d.monthly),b:eur(desc.amt),from:desc.from.join(", ")})),
    descuentoDescuadreGuardado(state,d)&&React.createElement("button",{type:"button",className:"chip","data-act":"debt-descuadre",style:{alignSelf:"flex-start",marginTop:6},
      onClick:function(){ descuentoAjustarGuardado(state,set,d); }},t("rp6_no_cuadra")),
    (d.balloon>0||d.downPayment>0)&&React.createElement("div",{className:"rpt-hs",style:{color:"var(--tan)"}},
      d.balloon>0?tf("db_balloon_line",{x:eur0(d.balloon)}):"",d.downPayment>0?(d.balloon>0?" · ":"")+tf("db_down_line",{x:eur0(d.downPayment)}):""),
    viva&&React.createElement("button",{type:"button",className:"rpt-door dat","aria-expanded":datos,onClick:function(){ setDatos(!datos); }},
      React.createElement("span",null,t("rpt_datos")),React.createElement("span",{className:"rpt-chev"},rptIcon("chev",16))),
    viva&&React.createElement("div",{className:"rpt-fold"+(datos?" open":"")},React.createElement("div",{inert:datos?undefined:""},
      rptKv(t("rpt_d_cuota"),eur(d.monthly||0)),day==null?null:rptKv(t("rpt_d_dia_cobro"),String(day)),
      li?rptKv(t("rpt_d_cuotas"),tf("rpt_d_n_de",{n:li.n,tot:li.tot})):null,paso?rptKv(t("rpt_d_acaba_k"),rptMes(paso.ultimo)):null,
      d.balloon>0?rptKv(t("rpt_d_pago_final"),eur(d.balloon)):null,
      rptKv(t("rpt_d_interes"),debtTieneInteres(d)?String(d.apr).replace(".",",")+" %":t("rpt_d_sin_interes")),
      rptKv(t("plan_conflict_account"),entOf(d.account||"sabadell").label))));
}
/* La lista de Deudas: cabecera «Este mes pagas», por pagar, ya pagado, terminadas y sin cuota este mes. */
/* La cabecera de Metas, Deudas (y, con su propio dibujo, Recibos): título pequeño, cifra grande en serif, subtítulo y una tarjeta de
   dos celdas con divisor. El tono de la cifra: verde (Metas), rojo (Deudas) o el del texto (Recibos). */
function RptHero({testid,titulo,cifra,tono,sub,celdas,accion,t0,onInfo}){
  return React.createElement("section",{className:"rpt-hero","data-testid":testid},
    React.createElement("div",{className:"rpt-hh"},
      React.createElement("div",{className:"plan-tit"},React.createElement("div",{className:"rpt-ht"},titulo),onInfo&&RptInfo({onClick:onInfo,testid:"plan-reparto-info-"+(testid==="debts-summary"?"deudas":"metas")})),
      accion||null),
    // Como en Recibos (`PlanMesTap`): tocar cifra y línea abre la misma hoja que la «i». Solo con la «i» se le escapaba (dueño, 29/11).
    React.createElement(onInfo?"button":React.Fragment,onInfo?{type:"button",className:"pr6-sum-tap","data-testid":"plan-cifras-"+(testid==="debts-summary"?"deudas":"metas"),
      "aria-haspopup":"dialog","aria-label":t("rpt_ver_reparto"),onClick:onInfo}:null,
      React.createElement("div",{className:"rpt-big plan-summary-amount"+(tono?" "+tono:""),"data-testid":t0||undefined},cifra),
      React.createElement("div",{className:"rpt-hs"},sub)),
    React.createElement("div",{className:"rpt-facts m"},celdas.map(function(c,i){
      return React.createElement(c.onClick?"button":"div",{key:i,type:c.onClick?"button":undefined,className:"rpt-fact"+(c.cls?" "+c.cls:""),"data-testid":c.testid||undefined,
        "aria-label":c.aria||undefined,onClick:c.onClick||undefined},
        React.createElement("span",null,c.l),React.createElement("b",null,c.v));
    })));
}
/* «+ Añadir» pequeño a un lado de la cabecera: el mismo en Recibos, Deudas y Metas (el botón verde ancho se quitó). */
function RptAnadir({act,label,onClick}){
  return React.createElement("button",{type:"button",className:"link pr6-mg-add","data-act":act,"aria-label":label,onClick:onClick},
    React.createElement("svg",{width:15,height:15,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.6,strokeLinecap:"round","aria-hidden":"true"},React.createElement("path",{d:"M12 5v14M5 12h14"})),t("mg_anadir"));
}
// La tarjeta del segmento vacío de Plan (Deudas y Metas), la misma de Recibos: un título y una sola acción.
function rptVacio(testid,titulo,cta){
  return React.createElement("section",{className:"v4-card rise pr6-onb","data-testid":testid},
    React.createElement("span",{className:"pr6-onb-ico","aria-hidden":"true"},
      React.createElement("svg",{width:22,height:22,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",strokeLinejoin:"round"},
        React.createElement("path",{d:"M12 5v14M5 12h14"}))),
    React.createElement("span",{className:"pr6-onb-t"},React.createElement("span",{className:"serif pr6-onb-n"},titulo)),
    cta && React.createElement("button",{type:"button",className:"pr6-cta","data-act":cta.act,onClick:cta.onClick},cta.label));
}
function RptDeudasVista({state,r,visibles,archivadas,h,total,showArchive,setShowArchive,tabs,onAdd,onInfo}){
  const hoy=madridYmdParts(Date.now());
  const esc=useMemo(function(){ return deudasEscalera(state); },[state.debts,state.fixed,state.expenses,state.deleted]);
  const propPagos=useMemo(function(){ return typeof deudaPropuestas==="function"?deudaPropuestas(state):[]; },[state.debts,state.expenses,state.shared,state.reciboNo]);
  /* Sin ninguna deuda (ni archivada) la cabecera decía «Este mes pagas 0,00 €» en rojo y debajo no
     había nada: el mismo vacío que Recibos, con las pestañas arriba y una sola salida (app vacía, 08/12/2026). */
  if(!visibles.length && !archivadas.length) return React.createElement("div",{className:"rpt rpt-vacio"},
    tabs,
    rptVacio("debts-vacio",t("rpt_d_vacio"),onAdd&&{act:"debt-add",label:t("db_add"),onClick:onAdd}));
  const finDe=function(id){ const p=esc.pasos.find(function(x){ return x.id===id; }); return p?p.ultimo:null; };
  const porId={}; r.deudas.forEach(function(x){ porId[x.id]=x; });
  // La que acaba este mes (saldo 0 tras su última cuota) sigue en el mes mientras el reparto la cuente (`debtCuentaEnMes`, 07).
  const enMes=function(d){ return debtBalance(d)>0.005||!!porId[d.id]; };
  const vivas=visibles.filter(enMes), cero=visibles.filter(function(d){ return !enMes(d); });
  const enPeriodo=vivas.filter(function(d){ return porId[d.id]; }), otras=vivas.filter(function(d){ return !porId[d.id]; });
  // Pagado y por pagar los da el reparto con la regla de Recibos (`pagadoC`/`faltaC`, 17): a trozos cuenta lo ya cobrado.
  const tot=r.deudas.reduce(function(a,x){ return a+x.c+x.finalC; },0), pag=r.deudas.reduce(function(a,x){ return a+x.pagadoC; },0),
    falta=r.deudas.reduce(function(a,x){ return a+x.faltaC; },0);
  const pend=enPeriodo.filter(function(d){ return !porId[d.id].pagada; }).sort(function(a,b){ const x=cleanDay(dayOf(a)),y=cleanDay(dayOf(b)); return (x==null?99:x)-(y==null?99:y); });
  const hechas=enPeriodo.filter(function(d){ return porId[d.id].pagada; });
  const pideSaldo=visibles.find(debtPideSaldo);
  const pri=esc.pasos[0], priDeuda=pri&&(state.debts||[]).find(function(x){ return x.id===pri.id; });
  const fila=function(d,tipo){
    const day=cleanDay(dayOf(d)), li=debtLeftInfo(d), fin=finDe(d.id), x=porId[d.id];
    const desc=d.monthly>0?deudaDescuentoMes(state,d,hoy.y,hoy.m,hoy.d):null;
    // Una financiación que aún no ha empezado se cobra por primera vez en el mes de su ancla: con el de hoy salía «01 DIC» y la cuota era en enero (13/12/2026).
    const mesFila=d.months!=null&&typeof d.asOf==="number"&&d.asOf>ymNow()?d.asOf%12:hoy.m-1;
    const sinConc=typeof pagoConflictosDe==="function"&&pagoConflictosDe(state,"d",d.id).length>0;
    let sub, subCls="", subTest, l, amCls=tipo==="hecha"?"q":"";
    if(sinConc){ sub=t("pg_sin_conciliar"); subCls="neg"; subTest="debt-sin-conciliar"; }
    else if(day==null&&tipo!=="otra"&&tipo!=="cero"){ sub=t("rpt_d_falta_dia"); subCls="go"; }
    else if(tipo==="pend"&&x&&x.parcial){ sub=pr6ParcialPartes(x.parcial).join(" · "); subTest="debt-parcial"; }
    else if(desc&&desc.amt>0){ sub=tf("pr6_pagas_mas",{a:eur(d.monthly),b:eur(desc.amt),from:desc.from.join(", ")}); subTest="debt-descuento"; }
    else if(tipo==="cero") sub=t(d.settledAt?"db_settled":"db_est_zero");
    else sub=tipo==="hecha"?(day?tf("rpt_d_dia_acaba",{d:day,m:fin!=null?rptMes(fin):"—"}):rptFinTexto(fin,li&&li.n)):(fin!=null?rptFinTexto(fin,li&&li.n):(li?tf("db_left_count",{n:li.n,tot:li.tot}):""));
    if(tipo==="hecha") l=React.createElement("div",{style:{display:"grid",placeItems:"center",color:"var(--mint-ink,var(--mint))"}},rptIcon("check",22));
    else l=rptDia(day==null?"—":String(day).padStart(2,"0"),day==null?t("rpt_d_dia"):monthShort(mesFila).toLowerCase());
    const importe=!x?repCts(d.monthly):tipo==="hecha"?x.pagadoC:x.parcial||x.una?x.faltaC:x.c;
    return React.createElement(RptFila,{key:d.id,nombre:d.name,punto:React.createElement(PlanConflictDot,{record:planSyncConflict(state,"debts",d.id)}),l:l,sub:sub,subCls:subCls,subTest:subTest,am:rptC(importe),amCls:amCls,onClick:function(){ h.abrir(d); },attrs:{"data-debt-id":d.id,"data-act":"debt-open"}});
  };
  // Cada lista en SU tarjeta, como «Por pagar» de Recibos: borde, fondo propio, filas con línea fina y, a la derecha de la
  // cabecera, el total de la lista (rojo lo que falta, verde lo ya pagado). Solo las dos listas del mes llevan total.
  const seccion=function(titulo,lista,tipo,id,suma){ return lista.length>0&&React.createElement("section",{className:"rpt-sec rpt-cs"+(tipo==="pend"?" pend":tipo==="hecha"?" hecha":""),"data-sec":id,key:id},
    React.createElement("div",{className:"rpt-sech"},React.createElement("span",null,titulo),suma!=null&&React.createElement("b",{className:"num rpt-sech-t","data-testid":"debts-suma-"+id},rptC(suma))),
    React.createElement("div",{className:"rpt-list rpt-card"},lista.map(function(d){ return fila(d,tipo); }))); };
  return React.createElement("div",{className:"rpt"},
    // Misma cabecera que la de Metas, con la cifra en rojo (es lo que se debe). Las cifras son las de siempre: lo que pagas este
    // mes, lo ya pagado y lo que falta, lo que debes en total y qué deuda acaba antes.
    React.createElement(RptHero,{onInfo:onInfo,testid:"debts-summary",titulo:t("rpt_d_hero"),cifra:rptC(tot),tono:"rojo",t0:"debts-mes",
      sub:React.createElement("span",{"data-testid":"debts-pagados"},tf("rpt_d_sub",{a:rptC(pag),b:rptC(falta)})),
      accion:onAdd&&React.createElement(RptAnadir,{act:"debt-add",label:t("db_add"),onClick:onAdd}),
      celdas:[{l:t("rpt_d_debes"),v:eur0(total),testid:"debts-debes"},
        priDeuda?{l:t("rpt_d_acaba_antes"),v:priDeuda.name+" · "+rptMes(pri.ultimo),testid:"debts-acaba",onClick:function(){ h.abrir(priDeuda); },aria:t("rpt_d_acaba_antes")+": "+priDeuda.name}:{l:t("rpt_d_acaba_antes"),v:"—"}]}),
    tabs,
    propPagos.length>0&&React.createElement("section",{className:"rpt-sec",key:"prop-pagos"},
      React.createElement("div",{className:"rpt-sech"},React.createElement("span",null,t("vj_detected"))),
      propPagos.map(function(pr){
        const amtStr=eur(vjCents(pr.e.amount)/100), bank=viajeBancoLabel(pr.e), multi=pr.generico&&pr.opciones.length>1;
        const titulo=pr.generico
          ?(multi?(bank?tf("vj_gen_multi_bank",{x:amtStr,bank:bank}):tf("vj_gen_multi",{x:amtStr}))
            :(bank?tf("vj_gen_q_bank",{x:amtStr,bank:bank,who:pr.a}):tf("vj_gen_q",{x:amtStr,who:pr.a})))
          :tf("vj_paid_to",{who:pr.a});
        const d0=new Date(dateMs(pr.e.date)), fTxt=isFinite(d0)?d0.toLocaleDateString(LOCALE[CURLANG]||"es-ES",{day:"numeric",month:"short"}):"";
        const meta=pr.generico?fTxt:[pr.e.merchant,fTxt].filter(Boolean).join(" · ");
        return React.createElement("div",{key:pr.e.id,className:"v4-card vj-card vj-cobro","data-testid":"deuda-pago"},
          React.createElement("div",{className:"vj-cobro-t"}, titulo),
          meta&&React.createElement("div",{className:"meta"}, meta),
          React.createElement("div",{className:"vj-cobro-amt neg"}, "-"+amtStr),
          React.createElement("div",{style:{marginBottom:12}}, pr.opciones.map(function(o){
            const d=(state.debts||[]).find(function(x){ return x.id===o.id; }), p=d&&deudaPagoPasa(d,pr.e.amount);
            return p&&React.createElement("div",{key:o.id,"data-testid":"deuda-pago-pasa"}, multi?o.name+": "+eur(p.de)+" → "+eur(p.a):tf("vj_deuda_pasa",{a:eur(p.de),b:eur(p.a)}));
          })),
          React.createElement("div",{className:"vj-cobro-btns"},
            multi
              ? pr.opciones.map(function(o){
                  return React.createElement("button",{key:o.id,type:"button",className:"btn btn-ghost","data-act":"deuda-pago-si","data-debt-id":o.id,onClick:function(){ h.confirmarPago(pr.e,o.id); }}, o.name);
                }).concat([React.createElement("button",{key:"no",type:"button",className:"btn btn-ghost vj-no","data-act":"deuda-pago-no",onClick:function(){ h.descartarPago(pr.e.id); }}, t("vj_no_paid"))])
              : [
                  React.createElement("button",{key:"si",type:"button",className:"btn btn-ghost","data-act":"deuda-pago-si",onClick:function(){ h.confirmarPago(pr.e,pr.debtId); }}, t("vj_yes_paid")),
                  React.createElement("button",{key:"no",type:"button",className:"btn btn-ghost vj-no","data-act":"deuda-pago-no",onClick:function(){ h.descartarPago(pr.e.id); }}, t("vj_no_paid"))
                ]));
      })),
    // De una en una: al contestar sale la siguiente.
    pideSaldo&&React.createElement(DebtSaldoBanco,{key:"sb-"+pideSaldo.id,d:pideSaldo,h:h,nombre:true}),
    seccion(t("rpt_d_por_pagar"),pend,"pend","pend",falta),
    seccion(t("rpt_d_pagado"),hechas,"hecha","hechas",pag),
    seccion(t("rpt_d_sin_cuota"),otras,"otra","otras"),
    seccion(t("rpt_d_terminadas"),cero,"cero","cero"));
}

/* ---------------- Metas: lista y ficha ---------------- */
/* La previsión de siempre (`goalEta`) trae un círculo de color en el texto; aquí el estado lo da el punto de la fila,
   así que se quita para no pintarlo dos veces. */
function rptSinPunto(texto){
  return Array.from(String(texto||"")).filter(function(ch){ const c=ch.codePointAt(0); return !(c>=0x1F7E0&&c<=0x1F7EB||c===0x1F534||c===0x1F535); })
    .join("").replace(/ +/g," ").replace(/ +·/g," ·").trim();
}
function RptMetaNivel({g,gv}){
  const pct=goalPct(gv);
  if(g.done||pct>=100) return React.createElement("div",{className:"rpt-lvl full"},rptIcon("check",22));
  if(!(gv.saved>0)) return React.createElement("div",{className:"rpt-lvl empty"},rptIcon("plus",18));
  return React.createElement("div",{className:"rpt-lvl"},React.createElement("i",{style:{height:pct+"%"}}),React.createElement("span",null,Math.round(pct)+"%"));
}
/* Lo que se escribió en esta meta y no quedó porque otro móvil la cambió (`goalAvisosPaso`). Un aporte perdido se puede sumar; un total,
   solo consultar: sumarlo contaría dos veces lo que el otro ya había visto. Con `duda` no se sabe si el aporte llegó: se dice y no se ofrece. */
function MetaCopias({g,state,h}){
  const owner=(state._goalSync||{}).owner, [fuera,setFuera]=useState([]);
  const todas=useMemo(function(){ return owner?goalAvisosLee(owner).copias.filter(function(c){ return c.goalId===g.id; }):[]; },[]);
  const quita=function(c){ setFuera(fuera.concat(c)); };
  const descarta=function(c){
    quita(c); const v=goalAvisosLee(owner);
    goalAvisosGuarda(owner,Object.assign({},v,{copias:v.copias.filter(function(x){ return !goalSyncEqual(x,c); })}));
  };
  return todas.filter(function(c){ return fuera.indexOf(c)<0; }).map(function(c,i){
    const suma=(c.n||[]).reduce(function(n,x){ return n+x[1]; },0);
    return React.createElement("div",{className:"rpt-copia",key:i,"data-testid":"meta-copia"},
      React.createElement("p",{className:"mb-aviso"},c.n?tf(c.duda?"gl_copia_duda":"gl_copia_aporte",{x:eur(suma)}):tf(c.dos?"gl_copia_dos":"gl_copia_total",{x:eur(c.total),y:eur(c.queda)})),
      React.createElement("div",{className:"rpt-copia-b"},
        c.n&&!c.duda&&React.createElement("button",{type:"button",className:"rpt-btn","data-act":"copia-sumar",onClick:function(){ quita(c); h.sumarCopia(g.id,c.n); }},tf("gl_copia_sumar",{x:eur(suma)})),
        React.createElement("button",{type:"button",className:"btn btn-ghost","data-act":"copia-quitar",onClick:function(){ descarta(c); }},t(c.n&&!c.duda?"gl_copia_no":"gl_copia_ok"))));
  });
}
function RptMetaFicha({g,state,h,onClose}){
  const gv=metaConAportes(g,state), pct=goalPct(gv), ritmo=metaRitmoReglas(state,g), eta=goalEta(gv,metaRitmoMensual(state,g)), rem=goalRemaining(gv);
  const cierra=useRef(null);
  const pie=rptPie(!g.done&&rem>0&&React.createElement("button",{key:"a",type:"button",className:"rpt-btn","data-act":"ficha-aportar",onClick:function(){ onClose(); h.aportar(g); }},t("gl_contribute")),
    function(){ onClose(); h.editar(g); },function(){ onClose(); h.eliminar(g); });
  return React.createElement(RptHoja,{title:(g.emoji||"🎯")+" "+g.name,onClose:onClose,closer:cierra,foot:pie,testid:"plan-meta-ficha"},
    React.createElement("div",{className:"rpt-big","data-testid":"goal-saved",style:{marginTop:8}},eur0(gv.saved||0)),
    React.createElement("div",{className:"rpt-hs"},eur0(g.target||0)!==""?tf("rpt_m_de",{x:eur0(g.target||0),p:Math.round(pct)}):""),
    React.createElement("div",{className:"rpt-bar"},React.createElement("i",{style:{width:pct+"%"}})),
    React.createElement(MetaCopias,{g:g,state:state,h:h}),
    React.createElement("div",{className:"rpt-sg"},
      rptKv(t("rpt_m_estado"),rptSinPunto(eta.text)||t("rpt_m_sin_prevision")),
      rem>0?rptKv(t("rpt_m_faltan"),eur0(rem)):null,
      rptKv(t("rpt_m_al_mes"),ritmo>0?eur0(ritmo):t("rpt_m_sin_ritmo")),
      rptKv(t("rpt_m_fecha"),g.deadline?monthLong(+g.deadline.slice(5,7)-1)+" "+g.deadline.slice(0,4):t("rpt_m_sin_fecha")),
      gv.aportado>0?React.createElement("div",{className:"rpt-kv",key:"gx","data-testid":"goal-from-gastos"},React.createElement("span",null,t("rpt_m_desde_gastos")),React.createElement("b",null,eur(gv.aportado))):null,
      g.fromBank?rptKv(t("rpt_m_banco"),entOf(g.fromBank).label):null));
}
function RptMetasVista({state,set,totals,goals,vacia,h,tabs,onAdd,onInfo,onOferta}){
  const res=useMemo(function(){ return metasResumen(state); },[state.goals,state.expenses,state.deleted,state.settings,state.reservaLog,state.fixed,state.debts,state.cuotaMano,state.accounts,state.obAccounts,state.obLabels]);
  // El colchón y la Libertad viven en «Lo básico»: no se repiten en las listas de abajo.
  const normales=goals.filter(function(g){ return !metaKindDe(g); });
  const basico=React.createElement(MbBasico,{state:state,totals:totals,h:h});
  const ofertas=React.createElement(MbOfertas,{state:state,set:set,onCrear:onOferta});
  /* Con la app vacía «Lo básico» no tiene nada que calcular: el colchón y la Libertad salían con «—», el mismo
     subtítulo y un «+» cada una, encima de «Crear mi primera meta» (tres salidas para lo mismo). Queda la tarjeta de
     Deudas y Recibos con UNA acción (crítica de la app vacía, 08/12/2026). El vacío se decide en Goals (`vacia`). */
  if(vacia) return React.createElement("div",{className:"rpt rpt-vacio"},tabs,
    rptVacio("metas-vacio",t("gl_empty_t"),onAdd&&{act:"goal-first",label:t("gl_first"),onClick:onAdd}));
  // Sin ninguna meta todavía no hay cabecera que sumar: el selector, «Lo básico» y las ofertas; el vacío lo pone Goals.
  if(!goals.length) return React.createElement("div",{className:"rpt"},tabs,basico,ofertas);
  const abiertas=normales.filter(function(g){ return !g.done&&goalPct(metaConAportes(g,state))<100; }), hechas=normales.filter(function(g){ return abiertas.indexOf(g)<0; });
  const fila=function(g){
    const gv=metaConAportes(g,state), eta=goalEta(gv,metaRitmoMensual(state,g));
    const dot=eta.cls==="warn"?React.createElement("i",{className:"rpt-dot",key:"p"}):eta.cls==="ok"?React.createElement("i",{className:"rpt-dot ok",key:"p"}):null;
    return React.createElement(RptFila,{key:g.id,nombre:g.name,l:React.createElement(RptMetaNivel,{g:g,gv:gv}),sub:[dot,rptSinPunto(eta.text)||tf("rpt_m_de_solo",{x:eur0(g.target||0)})],
      am:gv.saved>0?eur0(gv.saved):eur0(g.target||0),amCls:gv.saved>0?"":"q",onClick:function(){ h.abrir(g); },attrs:{"data-goal-id":g.id,"data-act":"goal-open"}});
  };
  const sv=res.ahorrado, tg=res.objetivo;
  // Tras «de X», qué suma: el Colchón entra con su efectivo y la Libertad no (su objetivo aplastaría al resto); sin
  // decirlo, «9.132 de 18.544» no casaba con las dos cifras de «Lo básico» justo debajo (dueño, 01/12). En la MISMA
  // línea: una segunda alargaba esta cabecera y las pestañas saltaban al cambiar de Recibos a Metas.
  const queSuma=[res.colchon?t("gl_kind_emergencia"):null,res.metas>0?rptPl(res.metas,t("rpt_m_n_metas_1"),tf("rpt_m_n_metas",{n:res.metas})):null].filter(Boolean).join(" + ");
  const f2=res.hueco>0?[t("rpt_m_a_tiempo_falta"),"+"+rptC0(res.hueco)+t("rpt_m_mes")]:res.vencidas>0?[t("rpt_m_fecha_pasada"),rptPl(res.vencidas,t("rpt_m_n_metas_1"),tf("rpt_m_n_metas",{n:res.vencidas}))]:res.conFecha>0?[t("rpt_m_a_tiempo"),t("rpt_m_todas")]:[t("rpt_m_fecha"),t("rpt_m_sin_fecha")];
  return React.createElement("div",{className:"rpt"},
    React.createElement(RptHero,{onInfo:onInfo,testid:"goals-summary",titulo:t("v4_goals_hero"),cifra:rptC0(sv),tono:"verde",sub:[tf("rpt_m_de_total",{x:rptC0(tg)}),queSuma&&React.createElement("span",{key:"q","data-testid":"goals-que-suma"}," · "+queSuma)],
      accion:onAdd&&React.createElement(RptAnadir,{act:"goal-new",label:t("v4_goal_new"),onClick:onAdd}),
      celdas:[{l:t("rpt_m_apartas"),v:rptC0(res.ritmo)+t("rpt_m_mes")},{l:f2[0],v:f2[1],cls:res.hueco>0||res.vencidas>0?"warn":res.conFecha>0?"ok":""}]}),
    tabs,
    basico,
    ofertas,
    abiertas.length>0&&React.createElement("section",{className:"rpt-sec"},React.createElement("div",{className:"rpt-sech"},React.createElement("span",null,t("rpt_m_en_marcha"))),React.createElement("div",{className:"rpt-list"},abiertas.map(fila))),
    hechas.length>0&&React.createElement("section",{className:"rpt-sec"},React.createElement("div",{className:"rpt-sech"},React.createElement("span",null,t("rpt_m_conseguidas"))),React.createElement("div",{className:"rpt-list"},hechas.map(fila))));
}
/* ---------------- Metas › «Lo básico»: el colchón y la Libertad (diseño de Metas, trozo 7) ----------------
   Dos tarjetas fijas encima de «En marcha». Su objetivo no lo escribe nadie: sale del gasto real (`metaVista`), y
   lo que se elige son los meses o la tasa con chips. Antes de crearlas ya enseñan su cifra (para que se entienda qué
   se va a crear); crear es un toque y nunca sucede solo. La Libertad mira la cartera ENTERA a mercado (fondos,
   ETF, acciones, oro…): la misma cifra que Cartera, partida en lo que pusiste tú y lo que hizo el mercado. */
// Las barras salen de 0 al montar: el primer pintado va a 0 y el siguiente a su sitio, así la transición del CSS
// tiene un «antes». Con movimiento reducido ya nacen en su sitio.
function useMbListo(){
  const [listo,setListo]=useState(mcReduced());
  useEffect(function(){
    if(listo) return undefined;
    let r2=0;
    const r1=requestAnimationFrame(function(){ r2=requestAnimationFrame(function(){ setListo(true); }); });
    return function(){ cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  },[]);
  return listo;
}
// Objetivo en pantalla redondeado a 100 €: es una cifra de orientación, los céntimos viven dentro.
function mbObj(x){ return eur0(Math.round((x||0)/100)*100); }
function mbPct(n){ return String(n).replace(".",numDecSep())+" %"; }
// Lo que ya aparta en el presupuesto viejo para emergencias (bolsas de `aportaciones`): se ofrece como «Al mes».
function mbBolsaEmergencia(state){
  return aportacionMetaCts(state,"emergencia")/100;
}
function mbIrInversiones(){ try{ window.dispatchEvent(new CustomEvent("mc-go-inversiones")); }catch(e){} }
// Chips de meses (3 | 6) o de tasa (4 % | 3,5 % | 3 %). Segmentado, con el marcado que se desliza.
function MbChips({kind,sel,onPick}){
  const ops=kind==="emergencia"?META_MESES:META_TASAS;
  const i=Math.max(0,ops.indexOf(sel));
  return React.createElement("div",{className:"mb-chips",role:"radiogroup","aria-label":kind==="emergencia"?t("gl_kind_emergencia"):t("mb_libertad_t"),
      "data-testid":"mb-chips-"+kind,style:{"--n":ops.length,"--i":i},onClick:function(e){ e.stopPropagation(); }},
    React.createElement("i",{className:"mb-chip-on","aria-hidden":"true"}),
    ops.map(function(n){
      return React.createElement("button",{key:n,type:"button",role:"radio","aria-checked":n===sel,className:"mb-chip"+(n===sel?" on":""),"data-v":n,
        onClick:function(){ if(n!==sel){ mcTickHaptic(); onPick(n); } }},kind==="emergencia"?tf("mb_n_meses",{n:n}):mbPct(n));
    }));
}
function mbAvisos(p){
  if(!p) return [];
  const out=[];
  if(p.faltaCambio>0) out.push(p.faltaCambio===1?t("mb_falta_cambio_1"):tf("mb_falta_cambio",{n:p.faltaCambio}));
  if(p.faltaPrecio>0) out.push(p.faltaPrecio===1?t("mb_falta_precio_1"):tf("mb_falta_precio",{n:p.faltaPrecio}));
  return out;
}
function mbViejoDia(state){
  const ms=invDatosAtMs(state);
  // El mismo día que enseña Cartera en su aviso («datos del lunes»), con la misma regla.
  return ms>0?new Date(ms).toLocaleDateString(loc(),{weekday:"long"}):"—";
}
// Meses con un decimal y coma de la casa: «3,5».
function mbMeses(n){ return String(n).replace(".",numDecSep()); }
/* «Lo básico» en FILAS (maqueta 29/11, puntos 2, 3 y 5): las dos tarjetas gordas rompían el ritmo de la pantalla y sus chips
   en verde lleno parecían la acción principal. Ahora son la misma fila que «En marcha» (`RptFila`), con la misma ficha
   cuadrada de nivel. La cifra va en el color del texto en las dos; los ajustes (meses, tasa, cuentas) viven en la ficha.
   Sin crear, tocar la fila la crea con lo de por defecto y abre la ficha: crear sigue siendo un toque suyo, nunca sucede solo. */
// «6 meses», «2 años» o «la libertad». Los hitos en años son múltiplos de 12 (`LIB_HITOS`).
function mbHito(lm){
  if(lm.libre) return t("mb_lib_libre");
  return lm.siguiente>=24&&lm.siguiente%12===0?tf("mb_n_anos",{n:lm.siguiente/12}):tf("mb_n_meses",{n:lm.siguiente});
}
/* La Libertad lleva la ficha cuadrada con % del colchón (`RptMetaNivel`), con el % hacia el siguiente hito: el aro con
   «3,5 m» rompía la fila (dueño, 30/11/2026: «rompe la estética de lo del % tan bonico del resto de metas»). */
function MbNivelLib({lm}){
  if(lm&&lm.siguiente==null) return React.createElement("div",{className:"rpt-lvl full","data-testid":"mb-lib-nivel"},rptIcon("check",22));
  if(!lm||!(lm.pct>0)) return React.createElement("div",{className:"rpt-lvl empty","data-testid":"mb-lib-nivel"},lm?React.createElement("span",null,"0%"):rptIcon("plus",18));
  return React.createElement("div",{className:"rpt-lvl","data-testid":"mb-lib-nivel"},React.createElement("i",{style:{height:lm.pct+"%"}}),React.createElement("span",null,lm.pct+"%"));
}
function MbFila({kind,g,state,totals,h}){
  const lib=kind==="libertad";
  const probe=g||(lib?{id:"__mb_l",kind:kind,tasa:4,saved:0}:{id:"__mb_c",kind:kind,meses:6,saved:0});
  const gv=metaVista(probe,state,totals), gm=gastoRealMedio(state);
  const obj=gv.sinObjetivo?null:gv.target, saved=gv.saved||0;
  const abre=function(){ if(g) h.abrir(g); else h.crear(kind,lib?{tasa:4}:{meses:6,monthly:mbBolsaEmergencia(state)||null}); };
  const titulo=t(lib?"gl_kind_libertad":"gl_kind_emergencia");
  let l, sub;
  if(lib){
    const lm=libertadMeses(saved,state,undefined,metaTasaDe(probe));
    l=React.createElement(MbNivelLib,{lm:lm});
    sub=gm.mes==null?t("mb_sin_gasto_corto"):lm?tf(lm.meses===1?"mb_lib_cubre_1":"mb_lib_cubre",{n:mbMeses(lm.meses)})+(lm.siguiente!=null?" · "+tf("mb_lib_sig",{h:mbHito(lm)}):""):"—";
  }else{
    l=React.createElement(RptMetaNivel,{g:probe,gv:gv});
    sub=obj==null?t("mb_sin_gasto_corto"):tf("mb_fila_c",{x:mbObj(obj),n:metaMesesDe(probe)});
  }
  if(gm.provisional) sub=[sub," · ",React.createElement("em",{className:"mb-prov",key:"p","data-testid":"mb-provisional"},t("mb_provisional"))];
  return React.createElement(RptFila,{nombre:titulo,l:l,sub:sub,subTest:"mb-sub-"+kind,
    // Sin un mes de gastos las dos filas dicen «—»: el colchón en «0 €» y la libertad en «—» eran dos formas de
    // decir lo mismo, y el subtítulo de una línea en las dos (app vacía, 08/12/2026).
    am:React.createElement("span",{"data-testid":"mb-cifra-"+kind},!(saved>0)&&gm.mes==null?"—":eur0(saved)),onClick:abre,
    attrs:{"data-testid":"mb-"+kind,"data-kind":kind,"data-act":g?"mb-open":"mb-crear-"+kind}});
}
function MbBasico({state,totals,h}){
  const col=metaDeKind(state,"emergencia"), lib=metaDeKind(state,"libertad");
  const p=metaLibertadProgreso(state,totals);
  // Los avisos de la cartera (cambio que falta, datos viejos) van debajo de las filas: dentro de una fila no caben sin romperla.
  const avisos=mbAvisos(p);
  return React.createElement("section",{className:"rpt-sec mb-sec","data-sec":"basico","data-testid":"metas-basico"},
    React.createElement("div",{className:"rpt-sech"},React.createElement("span",null,t("mb_basico"))),
    React.createElement("div",{className:"rpt-list"},
      React.createElement(MbFila,{kind:"emergencia",g:col,state:state,totals:totals,h:h,key:"c"}),
      React.createElement(MbFila,{kind:"libertad",g:lib,state:state,totals:totals,h:h,key:"l"})),
    avisos.map(function(a){ return React.createElement("p",{className:"mb-aviso",key:a,"data-testid":"mb-aviso"},a); }),
    p.preciosViejos&&React.createElement("p",{className:"mb-aviso",key:"v","data-testid":"mb-precios-viejos"},tf("st_stale",{day:mbViejoDia(state)})));
}
/* Bolsas propias del presupuesto viejo («Viaje», 80 €/mes) que aún no son meta: una línea cada una que abre la hoja
   de meta nueva ya rellena (nombre y «Al mes»; el objetivo lo pone él). Nunca se convierten solas; la × la descarta
   para siempre (`settings.bolsasOfrecidas`). Una meta con el mismo nombre ya la cubre. */
function mbOfertas(state){
  const vistas=(state.settings&&state.settings.bolsasOfrecidas)||[];
  const nombres={}; (state.goals||[]).forEach(function(g){ if(g&&g.name) nombres[String(g.name).trim().toLowerCase()]=1; });
  return (state.aportaciones||[]).filter(function(x){
    return x&&x.bolsa==="propia"&&Number(x.amount)>0&&x.name&&vistas.indexOf(x.id)<0&&!nombres[String(x.name).trim().toLowerCase()];
  });
}
function MbOfertas({state,set,onCrear}){
  const lista=mbOfertas(state);
  if(!lista.length) return null;
  const descartar=function(x){
    set(function(s){ const st=s.settings||{}, ya=st.bolsasOfrecidas||[]; return ya.indexOf(x.id)>=0?s:Object.assign({},s,{settings:Object.assign({},st,{bolsasOfrecidas:ya.concat([x.id])})}); });
  };
  return React.createElement("section",{className:"rpt-sec","data-sec":"ofertas","data-testid":"metas-ofertas"},
    React.createElement("div",{className:"rpt-sech"},React.createElement("span",null,t("mb_oferta_t"))),
    React.createElement("div",{className:"rpt-list rpt-card"},lista.map(function(x){
      return React.createElement("div",{className:"mb-of",key:x.id,"data-bolsa":x.id},
        React.createElement("button",{type:"button",className:"mb-of-b","data-act":"mb-oferta",onClick:function(){ onCrear(x); }},
          React.createElement("span",{className:"rpt-lvl empty","aria-hidden":"true"},rptIcon("plus",18)),
          React.createElement("span",null,tf("mb_oferta",{name:x.name,x:eur0(x.amount)}))),
        React.createElement("button",{type:"button",className:"mb-of-x","aria-label":t("mb_descartar"),"data-act":"mb-oferta-x",onClick:function(){ descartar(x); }},rptIcon("x",16)));
    })));
}
/* La ficha del colchón y de la Libertad (maqueta 29/11): arriba lo que avanza; debajo, los ajustes en gris (meses, tasa y,
   en el colchón, qué cuentas cuentan), que se tocan una vez y no deben parecer la acción principal; y las filas que explican
   la cifra (tu gasto medio, y en Libertad lo puesto por ti, el mercado, lo que aportas al mes y qué hay en la cartera). */
function MbBarra({pct,parte,listo}){
  const w=listo?Math.max(0,Math.min(100,pct)):0;
  return React.createElement("div",{className:"mb-bar"+(parte!=null?" dos":"")},
    React.createElement("i",{style:{width:w+"%"}},parte!=null&&React.createElement("b",{style:{width:Math.max(0,Math.min(100,parte))+"%"}})));
}
function MbCuentas({g,ef,obj,h}){
  const marca=function(id){
    mcTickHaptic();
    const ya=ef.marcadas, next=ya.indexOf(id)>=0?ya.filter(function(x){ return x!==id; }):ya.concat([id]);
    h.cambiar(g,{cuentas:next});
  };
  return React.createElement("div",{className:"mb-cuentas","data-testid":"mb-cuentas"},
    React.createElement("div",{className:"mb-sgt"},t("mb_c_cuentas")),
    ef.lista.map(function(c){
      const on=ef.marcadas.indexOf(c.id)>=0;
      return React.createElement("button",{type:"button",key:c.id,role:"checkbox","aria-checked":on,className:"mb-chk"+(on?" on":""),"data-cuenta":c.id,onClick:function(){ marca(c.id); }},
        React.createElement("i",{"aria-hidden":"true"},on?rptIcon("check",14):null),
        React.createElement("span",null,c.nombre),
        React.createElement("b",{className:"num"},c.eur==null?"—":eur0(c.eur)));
    }),
    React.createElement("p",{className:"mb-ayuda","data-testid":"mb-c-nota"},!ef.activo?t("mb_c_marca"):obj!=null?tf("mb_c_tope",{x:mbObj(obj)}):t("mb_c_sin_tope")),
    ef.desconocidas>0&&React.createElement("p",{className:"mb-aviso"},tf("mb_c_sin_cambio",{n:ef.desconocidas})));
}
function MbFicha({g,state,totals,h,onClose}){
  const kind=metaKindDe(g), lib=kind==="libertad";
  // Las mismas cifras que la tarjeta de Inicio (`metaTarjeta`), también el «no llega» de la Libertad.
  const mt=metaTarjeta(g,state,totals), gv=mt.gv, gm=gastoRealMedio(state), p=gv.cartera, a=gv.aportacion;
  const listo=useMbListo();
  const cierra=useRef(null);
  const obj=mt.obj, saved=gv.saved||0, pct=mt.pct, ritmo=mt.ritmo, eta=mt.eta;
  const estado=gv.sinObjetivo?t(lib?"mb_sin_gasto_l":"mb_sin_gasto_c"):mt.noLlega||(rptSinPunto(eta&&eta.text)||t("rpt_m_sin_prevision"))+(lib&&!gv.done&&ritmo>0?" · "+t("mb_sin_mercado"):"");
  const raro=(gm.meses||[]).filter(function(f){ return f.atipico; }).map(function(f){ return monthLong(f.m-1); });
  // Lo que se quedó fuera de la media se dice: un mes sin datos y el banco cuyo gasto no cuenta (rev-metas-dinero H3/H4).
  const vacio=(gm.vacios||[]).map(function(f){ return monthLong(f.m-1); });
  const fueraB=(gm.bancosFuera||[]).map(function(e){ return ENT[e]?ENT[e].label:e; });
  const rem=obj>0?Math.max(0,obj-saved):0;
  // Con cuentas marcadas el colchón es su saldo: aportar a mano sumaría un dinero que ya está en ellas.
  const ef=lib?null:colchonEfectivo(g,state,obj);
  const pie=rptPie(React.createElement(Pliega,{key:"a",hueco:2},!lib&&!ef.activo&&!g.done&&rem>0&&React.createElement("button",{type:"button",className:"rpt-btn",style:{display:"block",width:"100%"},"data-act":"ficha-aportar",onClick:function(){ onClose(); h.aportar(g); }},t("gl_contribute"))),
    function(){ onClose(); h.editar(g); },function(){ onClose(); h.eliminar(g); });
  const porTipo={};
  if(lib) (state.investments||[]).forEach(function(i){ if(!i||i.fileGone) return; const v=invValueEur(i,state); if(v==null) return; const k=invTipoDe(i); porTipo[k]=(porTipo[k]||0)+v; });
  const tipos=["fondo","etf","acciones","materias"].filter(function(k){ return porTipo[k]>0; });
  const kvSub=function(k,v,s,test){ return React.createElement("div",{className:"rpt-kv mb-kv2",key:k,"data-testid":test||undefined},
    React.createElement("span",null,k,s&&React.createElement("small",null,s)),React.createElement("b",null,v)); };
  const lm=lib?libertadMeses(saved,state,undefined,metaTasaDe(g)):null;
  const sel=lib?metaTasaDe(g):metaMesesDe(g);
  // Libertad: lo grande son los meses que ya cubre y el siguiente hito corto; el % del camino entero queda pequeño debajo.
  const cabeza=lib?[
    React.createElement("div",{className:"rpt-big",key:"m","data-testid":"mb-lib-meses",style:{marginTop:8}},lm?mbMeses(lm.meses):"—"),
    React.createElement("div",{className:"rpt-hs",key:"s"},lm?t(lm.meses===1?"mb_lib_big_1":"mb_lib_big"):t("mb_sin_gasto_l")),
    lm&&lm.siguiente&&React.createElement("p",{className:"mb-nota",key:"h","data-testid":"mb-lib-siguiente"},tf("mb_lib_siguiente",{h:mbHito(lm),x:eur0(lm.faltan)})),
    React.createElement("p",{className:"mb-ayuda",key:"c","data-testid":"mb-lib-camino"},
      obj!=null?tf("mb_lib_camino",{p:mbPct(Math.floor(pct*10)/10)})+" · ":null,
      React.createElement("span",{"data-testid":"goal-saved"},eur0(saved)),obj!=null?" "+tf("mb_de",{x:mbObj(obj)}):null)]
    :[React.createElement("div",{className:"rpt-big",key:"b","data-testid":"goal-saved",style:{marginTop:8}},eur0(saved)),
      React.createElement("div",{className:"rpt-hs mb-fade",key:"o"+sel},obj!=null?tf("rpt_m_de",{x:mbObj(obj),p:Math.round(pct)}):"—"),
      React.createElement(MbBarra,{pct:pct,parte:null,listo:listo,key:"r"})];
  return React.createElement(RptHoja,{title:(g.emoji||(lib?"🌅":"🛟"))+" "+(lib?t("mb_libertad_t"):g.name),onClose:onClose,closer:cierra,foot:pie,testid:"plan-meta-ficha"},
    cabeza,
    React.createElement(MetaCopias,{g:g,state:state,h:h}),
    mbAvisos(p).map(function(x){ return React.createElement("p",{className:"mb-aviso",key:x,"data-testid":"mb-aviso"},x); }),
    lib&&p&&p.preciosViejos&&React.createElement("p",{className:"mb-aviso","data-testid":"mb-precios-viejos"},tf("st_stale",{day:mbViejoDia(state)})),
    React.createElement("div",{className:"mb-sgt mb-ajuste"},t(lib?"mb_l_cuanto":"mb_c_cuanto")),
    React.createElement(MbChips,{kind:kind,sel:sel,onPick:function(n){ h.cambiar(g,lib?{tasa:n}:{meses:n}); }}),
    lib&&React.createElement("p",{className:"mb-ayuda"},t("mb_tasa_ayuda")),
    !lib&&React.createElement(MbCuentas,{g:g,ef:ef,obj:obj,h:h}),
    React.createElement("div",{className:"rpt-sg"},
      // Libertad sin ritmo: «Sin previsión» repetía el «Sin ritmo» de «Al mes» dos filas más abajo (filtro de diseño).
      (lib&&!gv.sinObjetivo&&!(ritmo>0))?null:rptKv(t("rpt_m_estado"),estado),
      gm.mes!=null&&kvSub(t("mb_gasto_medio"),eur0(gm.mes)+t("rpt_m_mes"),
        [tf("mb_n_meses",{n:gm.n}),gm.provisional?t("mb_provisional"):null,raro.length?tf("mb_mes_raro",{m:raro.join(", ")}):null,vacio.length?tf("mb_mes_vacio",{m:vacio.join(", ")}):null,fueraB.length?tf("mb_banco_fuera",{b:fueraB.join(", ")}):null].filter(Boolean).join(" · "),"mb-gasto-medio"),
      lib&&p&&kvSub(t("mb_puesto"),eur0(p.puesto),null,"mb-puesto"),
      lib&&p&&kvSub(t("mb_mercado"),React.createElement("span",{className:p.mercado<0?"neg":"pos"},(p.mercado<0?"−":"+")+eur0(Math.abs(p.mercado))),null,"mb-mercado"),
      lib&&p&&p.regalo>0?kvSub(t("mb_regalo"),eur0(p.regalo),null,"mb-regalo"):null,
      lib&&a?kvSub(t("rpt_m_al_mes"),a.mes>0?eur0(a.mes)+t("rpt_m_mes"):t("rpt_m_sin_ritmo"),a.enlazada?t("mb_al_mes_enlazada"):a.previsto&&a.mes>0?t("mb_previsto"):a.n>0&&a.mes>0?tf("mb_al_mes_media",{n:a.n}):null,"mb-al-mes"):null,
      !lib?rptKv(t("rpt_m_al_mes"),ritmo>0?eur0(ritmo):t("rpt_m_sin_ritmo")):null,
      !lib&&rem>0?rptKv(t("rpt_m_faltan"),mbObj(rem)):null,
      !lib&&gv.aportado>0?React.createElement("div",{className:"rpt-kv",key:"gx","data-testid":"goal-from-gastos"},React.createElement("span",null,t("rpt_m_desde_gastos")),React.createElement("b",null,eur(gv.aportado))):null),
    lib&&tipos.length>0&&React.createElement("div",{className:"rpt-sg mb-tipos","data-testid":"mb-en-cartera"},
      React.createElement("div",{className:"mb-sgt"},t("mb_en_cartera")),
      tipos.map(function(k){ return React.createElement("div",{className:"rpt-kv",key:k,"data-tipo":k},React.createElement("span",null,t("type_"+k)),React.createElement("b",null,eur0(porTipo[k]))); })),
    lib&&React.createElement("button",{type:"button",className:"rpt-link mb-proy","data-act":"mb-ver-proyeccion",onClick:function(){ onClose(); mbIrInversiones(); }},t("mb_ver_proy")));
}
