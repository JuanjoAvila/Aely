/* ============================================================
   TAB: INICIO (v4) — SPEC-v4.md §3
   ============================================================ */
const CYCLE_COMFORT_DIFF=-15, CYCLE_GOOD_DIFF=10, CYCLE_TIGHT_DIFF=40;
function cyclePaceState(spent,budget,elapsed,days){
  const used=Math.round(spent*100), limit=Math.round(budget*100), excess=Math.max(0,used-limit)/100;
  // Pasado el límite, en menta como el «de más» de Recibos y no en coral: el coral se lee como error,
  // y pasarse del límite de gasto es un dato, no un fallo de la app (dueño, 18/11/2026).
  if(used>limit) return {id:"over",tone:"mint",excess:excess};
  if(elapsed<3) return {id:"start",tone:"mint",excess:0};
  const diff=limit>0&&days>0?used/limit*100-elapsed/days*100:0;
  return {id:diff<=CYCLE_COMFORT_DIFF?"comfort":diff<=CYCLE_GOOD_DIFF?"good":diff<=CYCLE_TIGHT_DIFF?"tight":"slow",
    tone:diff<=CYCLE_GOOD_DIFF?"mint":"tan",excess:0};
}
function cycleMoney(value){
  // Los euros enteros caben como en la maqueta; un céntimo real no desaparece al redondear.
  return Number.isInteger(Math.round(value*DISP.k*100)/100)?eur0(value):eur(value);
}
function cycleDailyMoney(remaining,days){
  if(!(remaining>0)||!(days>0)||!Number.isFinite(remaining)||!Number.isFinite(days)||!(DISP.k>0)||!Number.isFinite(DISP.k))return null;
  // El límite se redondea hacia abajo en la moneda visible, también si un euro vale menos de una unidad.
  return eur0(Math.floor(remaining*DISP.k/days)/DISP.k);
}
function cycleTiming(bud,nowMs){
  // El calendario financiero es el de Madrid: su medianoche en UTC caía el día
  // anterior y septiembre duraba un día. Fechas civiles evitan también contar la hora del cambio horario.
  const now=madridYmdParts(nowMs==null?Date.now():nowMs), start=madridYmdParts(bud.periodStart);
  const civil=function(d){ return Date.UTC(d.y,d.m-1,d.d); };
  let end=Date.UTC(start.y,start.m,1);
  // El lector financiero sólo marca ciclo tras identificar el cobro; conserva esa ancla
  // sin recorrer otra vez el histórico para decidir si se puede mostrar el ritmo.
  if(bud.cycle){
    const last=new Date(Date.UTC(start.y,start.m+1,0)).getUTCDate();
    end=Date.UTC(start.y,start.m,Math.min(start.d,last));
  }
  const days=Math.max(1,(end-civil(start))/864e5), elapsed=Math.max(0,(civil(now)-civil(start))/864e5);
  return {days:days,elapsed:elapsed,left:Math.max(0,(end-civil(now))/864e5),reliable:!!bud.cycle};
}
// Las filas de la hoja «Cómo se calcula», pocas y solo las que aplican: etiqueta por
// tipo (nunca cuenta por cuenta ni bien por bien) y un dato corto. Antes era un párrafo más una
// línea por cuenta, bien y deuda metido en la página («el textaco», feedback 13/10).
function netWorthInfoRows(series, dateFmt, comparedRange){
  const coverage=series.coverage||[], rows=[];
  if(series.length<2) return rows;
  const start=series[0].day, startMs=Date.parse(start+"T12:00:00Z");
  // Una cuenta que entra bastante después (un mes o más) se apunta sin nombrarla.
  const later=coverage.some(function(g){ return g.kind==="bank"&&g.later&&Date.parse(g.day+"T12:00:00Z")-startMs>=30*864e5; });
  rows.push({k:t("v42_net_i_accounts"),v:tf("v42_net_i_accounts_v",{day:dateFmt.format(startMs)})+(later?t("v42_net_i_accounts_later"):"")});
  const kinds=[];
  [["investment","v42_net_i_kept_inv"],["asset","v42_net_i_kept_assets"],["manual","v42_net_i_kept_manual"]].forEach(function(pair){
    if(coverage.some(function(g){ return g.kind===pair[0]&&g.constant&&!g.unknown; })) kinds.push(t(pair[1]));
  });
  if(kinds.length){
    const label=kinds.map(function(k,i){ return i?k.toLowerCase():k; });
    rows.push({k:label.length>1?label.slice(0,-1).join(", ")+t("v42_net_i_and")+label[label.length-1]:label[0],v:t("v42_net_i_kept_v")});
  }
  // El tramo sin datos hasta hoy se pinta recto: sin esta fila, la subida de esos días parecía
  // de hoy o de nadie (gráfica 1M, 30/11/2026).
  const bridges=coverage.filter(function(g){ return g.kind==="bridge"; });
  if(bridges.length){
    const what=[["investment","v42_net_i_kept_inv"],["asset","v42_net_i_kept_assets"],["manual","v42_net_i_kept_manual"]].filter(function(pair){
      return bridges.some(function(g){ return g.of===pair[0]; });
    }).map(function(pair,i){ const k=t(pair[1]);return i?k.toLowerCase():k; });
    const from=bridges.reduce(function(a,g){ return g.day<a?g.day:a; },bridges[0].day);
    rows.push({k:tf("v42_net_i_bridge",{day:dateFmt.format(Date.parse(from+"T12:00:00Z"))}),
      v:tf("v42_net_i_bridge_v",{what:what.length>1?what.slice(0,-1).join(", ")+t("v42_net_i_and")+what[what.length-1]:what[0]})});
  }
  const debts=coverage.filter(function(g){ return g.kind==="debt"&&!g.timingUnknown; });
  if(debts.length){
    const constant=debts.filter(function(g){ return g.constant; }).length;
    // Una cuota sin tipo de interés se cuenta entera como capital: se dice, no se esconde.
    // Y un tipo que no cuadra con su cuota (un 105 por 1,05) se ignora y también se dice.
    const noRate=debts.some(function(g){ return g.noRate; }),badRate=debts.some(function(g){ return g.badRate; });
    rows.push({k:t("v42_net_i_debts"),v:t(constant===debts.length?"v42_net_i_debts_kept":constant?"v42_net_i_debts_mixed":"v42_net_i_debts_est")+(noRate?t("v42_net_i_debts_norate"):"")+(badRate?t("v42_net_i_debts_badrate"):"")});
  }
  // Con una cuenta a medias, se dice que solo cuenta su parte; y si los movimientos viejos de un
  // banco con dos cuentas no dicen de cuál salieron, que esos cuentan enteros (no se reparten).
  const shared=coverage.filter(function(g){ return g.kind==="share"; });
  if(shared.length){
    const unsplit=shared.filter(function(g){ return g.unsplit; }).map(function(g){ return g.name; });
    const legacy=shared.filter(function(g){ return g.legacy; }).map(function(g){ return g.name; });
    rows.push({k:t("v42_net_i_share"),v:t("v42_net_i_share_v")+(legacy.length?tf("v42_net_i_share_legacy",{bank:legacy.join(", ")}):"")+(unsplit.length?tf("v42_net_i_share_unsplit",{bank:unsplit.join(", ")}):"")});
  }
  // Última fila, solo cuando hay frase de comparación: con qué día se compara hoy, en corto.
  const months=comparedRange&&NW_MONTHS[comparedRange];
  if(comparedRange) rows.push({k:t("v42_net_i_cmp"),v:!months?t("v42_net_i_cmp_all"):months===1?t("v42_net_i_cmp_1m"):months===12?t("v42_net_i_cmp_12"):tf("v42_net_i_cmp_n",{n:months})});
  return rows;
}
// Hoja inferior de la «i», con el mismo patrón que la del presupuesto: nada se inserta en la
// página, así la tarjeta del ciclo no baja; cierra con toque fuera, gesto, atrás y botón.
function NetWorthInfoSheet({open, rows, onClose}){
  const swipe=useSheetSwipe(!!open, onClose,{closeMs:320,snapMs:300,closeEase:"cubic-bezier(.22,1,.36,1)",snapEase:"cubic-bezier(.22,1,.36,1)"});
  useBackClose(!!open, swipe.close);
  const titleRef=useRef(null), titleId=React.useId();
  useEffect(function(){ if(open&&titleRef.current) titleRef.current.focus({preventScroll:true}); },[open]);
  if(!open) return null;
  return ReactDOM.createPortal(
    React.createElement("div",{className:"v4-sheet-back",onClick:swipe.close},
      React.createElement("div",Object.assign({className:"v4-sheet","data-sheet":"net-info",role:"dialog","aria-modal":"true","aria-labelledby":titleId,ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }}, swipe.sheetTouch),
        React.createElement("div",{className:"v4-sheet-handle"}),
        React.createElement("h1",{id:titleId,ref:titleRef,tabIndex:-1,className:"serif",style:{fontSize:22,fontWeight:550,margin:"0 0 6px",outline:"none"}}, t("v42_net_info_title")),
        rows.map(function(r,i){
          return React.createElement("div",{key:i,className:"row","data-testid":"inicio-net-detail"},
            React.createElement("div",{className:"rl"},React.createElement("div",{className:"rname"},r.k)),
            // El dato va en gris y un punto más pequeño que la etiqueta: la jerarquía es
            // etiqueta → dato, no al revés (en la primera captura el dato ganaba a la etiqueta).
            React.createElement("div",{className:"rval",style:{fontWeight:600,fontSize:13,color:"var(--muted)",maxWidth:"60%",lineHeight:1.3}},r.v));
        }),
        React.createElement("p",{className:"hint"},t("v42_net_i_flows")),
        React.createElement("button",{type:"button",className:"btn btn-ghost btn-block",style:{marginTop:16},onClick:swipe.close}, t("v42_net_i_ok"))
      )
    ), document.body);
}
/* DE QUÉ SALE EL TOTAL: «Cuentas 15.200,50 € − deudas 24.400,00 €» (22/12/2026). Un total negativo asustaba
   sin decir que era una deuda apuntada sin su bien. Se suma en los céntimos que se pintan: cada parte se
   redondea por su lado y el céntimo que baile va a la que más perdió, así cuadra siempre con el total. */
function netWorthSum(tt){
  const cts=function(n){ return Math.sign(n)*Number(NF.format(Math.abs(n)*DISP.k).replace(/\D/g,"")); };
  const ps=[["v42_net_i_accounts",tt.liquid],["v42_net_i_kept_inv",tt.invested],["v42_net_i_kept_assets",tt.assetsTotal],["v42_net_i_debts",-tt.debtTotal]]
    .map(function(x){ const n=x[1]||0, c=cts(n); return {k:x[0],c:c,d:n*DISP.k*100-c}; });
  const total=cts(tt.netWorth), deuda=ps[3];
  let r=total-ps.reduce(function(a,p){ return a+p.c; },0);
  for(let i=0;r&&i<4;i++){
    const g=Math.sign(r), p=ps.reduce(function(a,b){ return (b.d-a.d)*g>0?b:a; });
    p.c+=g; p.d-=g; r-=g;
  }
  return {total:total,txt:ps.filter(function(p){ return p.c; }).map(function(p,i){
    const l=t(p.k);
    return (i?(p===deuda?" −\u00a0":" +\u00a0")+l.toLowerCase():l)+"\u00a0"+eur((p===deuda?-p.c:p.c)/100/DISP.k).replace(" ","\u00a0");
  }).join("")};
}
/* «Falta el saldo de X», o vacía si no falta ninguno. Una sola frase para todos los sitios donde sale el
   total (Inicio, Cartera, la imagen de compartir y el asistente). `tt.sinLeer` viene de `saldosSinLeer`. */
function saldosFaltaTexto(tt){
  const bancos=((tt&&tt.sinLeer)||[]).map(function(b){ return b.ent?entOf(b.ent).label:b.aspsp; });
  return bancos.length?tf("v42_net_falta",{bank:bancos.length>2?tf("v42_net_falta_n",{n:bancos.length})
    :bancos.join(CURLANG==="es"&&/^i/i.test(bancos[1])?" e ":t("v42_net_i_and"))}):"";
}
const NET_ENLACE={minHeight:44,padding:"0 4px",font:"inherit",textDecoration:"underline",textUnderlineOffset:3};
// «ofrece»: lo que guarda «No tengo», o null si ya hay algún bien apuntado o ya lo ha dicho. Guarda la pantalla; esta tarjeta solo lee.
function NetWorthNow({tt, simple, series, splashGone, vacio, set, avisado, ofrece}){
  // La animación pertenece a esta tarjeta; repintar todo Inicio en cada frame
  // dispara las lecturas de layout de navegación con el histórico grande.
  const value=tt.netWorth, shown=useCountUp(tt.netWorth||0, splashGone);
  series=series||[];
  const today=netWorthDay();
  const ranges=useMemo(function(){ return netWorthRanges(series,today); },[series,today]);
  const [picked,setPicked]=useState("1m"), [touch,setTouch]=useState(null), [info,setInfo]=useState(false);
  const svgRef=useRef(null), frameRef=useRef(0), fingerRef=useRef(null), hapticRef=useRef({day:null,at:-Infinity});
  const range=ranges.find(function(r){ return r.id===picked; })||ranges[0];
  const points=range?range.points:[], active=touch!=null?points[touch]:null;
  // FALTA UN SALDO (22/12/2026): el total no lo lleva, así que se dice de qué banco es y ese día no se
  // compara con el mes pasado, tampoco si la serie trae puntos.
  const falta=saldosFaltaTexto(tt);
  // El veredicto compara los dos extremos de la gráfica elegida (hoy y el mismo día de hace N
  // meses); el rojo se queda solo para ir peor de verdad (feedback 13/10: «yo no voy mal»).
  const compare=useMemo(function(){ return range&&!falta?netWorthCompare(series,range.id,today,tt.invested):null; },[series,range&&range.id,today,tt.invested,falta]);
  const verdict=compare?compare.verdict:"none";
  const color=verdict==="up"?"var(--mint)":verdict==="down"?"var(--coral)":"var(--blue)";
  const chart=useMemo(function(){ return netWorthChartGeometry(points); },[points]);
  const language=loc();
  const dateFmt=useMemo(function(){return new Intl.DateTimeFormat(language,{timeZone:"Europe/Madrid",day:"numeric",month:"short",year:"numeric"});},[language]);
  const dateLabels=useMemo(function(){
    return points.map(function(p){return dateFmt.format(Date.parse(p.day+"T12:00:00Z"));});
  },[points,dateFmt]);
  // Fecha corta («18 jun») para la hoja; con el año se iba a dos renglones en el móvil.
  const shortFmt=useMemo(function(){return new Intl.DateTimeFormat(language,{timeZone:"Europe/Madrid",day:"numeric",month:"short"});},[language]);
  const infoRows=useMemo(function(){ return netWorthInfoRows(series,shortFmt,compare?range.id:null); },[series,shortFmt,language,compare?range.id:null]);
  useEffect(function(){ setTouch(null); },[range&&range.id]);
  useEffect(function(){ return function(){ cancelAnimationFrame(frameRef.current); }; },[]);
  const valid=typeof value==="number" && Number.isFinite(value)&&!(falta&&tt.fxMissing>0)&&!(series.coverage||[]).some(function(g){return g.unknown;});
  const p=valid?eurParts(active?active.value:typeof shown==="number" && Number.isFinite(shown)?shown:value):null;
  const sum=valid&&netWorthSum(tt), suma=sum&&sum.total<0?sum.txt:"";
  const gestureRef=useRef(null),holdRef=useRef(0);
  useEffect(function(){return function(){clearTimeout(holdRef.current);cancelAnimationFrame(frameRef.current);};},[]);
  const pointAt=function(x,rect){
    const local=(x-rect.left)/rect.width*320;
    fingerRef.current=Math.max(0,Math.min(points.length-1,Math.round((local-4)/312*(points.length-1))));
    if(!frameRef.current) frameRef.current=requestAnimationFrame(function(){
      frameRef.current=0;
      const index=fingerRef.current, day=points[index]&&points[index].day, h=hapticRef.current;
      // Solo el punto que realmente se pinta: sin búsquedas, layouts ni ticks por cada touchmove.
      // Un tick por CADA punto nuevo («no se nota apenas NADA», ronda 3): el único hueco es el que
      // tarda en acabar el anterior, para que dos toques no se fundan en un zumbido.
      // Ronda 10: «no puedo regular la intensidad». Con uso «toque» OxygenOS lo cambiaba por su
      // efecto de serie; como el borde y el segmento, uso hardware y fuerza que alarga el toque.
      if(day!==h.day){ h.day=day; const now=performance.now(), v=mcHapticTune(); if(day&&now-h.at>=mcFeltMs(v.tickMs,v.tickAmp)+10){ h.at=now; mcFeltHaptic(v.tickAmp,v.tickMs); } }
      setTouch(index);
    });
  };
  const begin=function(e){
    e.stopPropagation();
    if(!chart||!svgRef.current||!e.touches.length) return;
    const g={x:e.touches[0].clientX,y:e.touches[0].clientY,rect:svgRef.current.getBoundingClientRect(),active:false};
    gestureRef.current=g;clearTimeout(holdRef.current);
    hapticRef.current.day=null;
    holdRef.current=setTimeout(function(){if(gestureRef.current===g){g.active=true;pointAt(g.x,g.rect);}},250);
  };
  const move=function(e){
    e.stopPropagation();const g=gestureRef.current;if(!g||!e.touches.length)return;
    const x=e.touches[0].clientX,dx=Math.abs(x-g.x),dy=Math.abs(e.touches[0].clientY-g.y);
    if(!g.active){
      if(dy>=8&&dy>dx){clearTimeout(holdRef.current);gestureRef.current=null;return;}
      if(dx<8||dx<=dy*1.25)return;
      clearTimeout(holdRef.current);g.active=true;
    }
    pointAt(x,g.rect);
  };
  const release=function(e){e.stopPropagation();clearTimeout(holdRef.current);gestureRef.current=null;cancelAnimationFrame(frameRef.current);frameRef.current=0;setTouch(null);};
  const id=React.useId();
  // En tableta la gráfica se estira tanto que un círculo sale ovalado: allí el punto es la punta
  // redonda de un trazo mínimo, que no se estira. En el móvil no existe: manda el círculo de siempre.
  const ancho=useAncho();
  const redondo=function(xy,cls){ return ancho&&React.createElement("polyline",{className:"v42-net-redondo"+cls,points:xy.x+","+xy.y+" "+(xy.x+.01)+","+xy.y,fill:"none",stroke:"currentColor",strokeLinecap:"round",vectorEffect:"non-scaling-stroke"}); };
  if(vacio) return React.createElement("div",{className:"v4-hero v42-net","data-tour":"hero","data-testid":"inicio-net-current"},
    React.createElement("div",{className:"v4-net-current-head"},
      React.createElement("div",{className:"v4-micro"}, t(simple?"v4_money_total":"d_networth"))),
    React.createElement(PrimeraCuentaHero));
  const alterna=function(){ alternaImportes(set); };
  // Tapados, la línea de debajo sigue ocupando su sitio sin verse y encima va el aviso: al tocar no
  // salta nada, tampoco cuando esa línea son dos renglones («Todavía no hay gráfica…»).
  const toca=DISP.oculto&&React.createElement("span",{className:"v42-net-toca",onClick:alterna},t("v42_net_tap"));
  return React.createElement("div",{className:"v4-hero v42-net"+(toca?" tapado":""),"data-tour":"hero","data-testid":"inicio-net-current"},
    React.createElement("div",{className:"v4-net-current-head"},
      React.createElement("div",{className:"v4-micro"}, t(simple?"v4_money_total":"d_networth")),
      // Sin nada que explicar (usuario nuevo, un solo punto) la «i» no se enseña.
      infoRows.length>0&&React.createElement("button",{type:"button",className:"v42-net-info","aria-label":t("v42_net_info_title"),"aria-haspopup":"dialog",onClick:function(){ setInfo(true); }},"i")
    ),
    active&&React.createElement("span",{className:"v42-net-date","data-testid":"inicio-net-date"},dateLabels[touch]),
    // Tocar el total tapa o enseña los importes (dueño, 22/12/2026). El nombre para el lector lleva la
    // cifra de verdad, no la que va contando; con los importes tapados no la dice.
    React.createElement("button",{type:"button",className:"v4-hero-amt num","data-tour":"hero-amt",onClick:alterna,
      "aria-label":(valid&&!toca?eur(value)+". ":"")+(falta?falta+" ":"")+t(toca?"pr6_ojo_ver":"pr6_ojo_ocultar")},
      p?p.sign+p.ent:"—", p&&React.createElement("span",null,p.sep+(p.dec||"00")+" "+p.sym)),
    // Con la franja de aviso arriba, la frase es solo texto: el camino al arreglo ya está en ella.
    falta&&React.createElement("div",{className:"hint",role:"status","data-testid":"inicio-net-falta"}, avisado?falta:React.createElement("button",{type:"button",
      style:{padding:"13px 8px",margin:"-13px -8px",font:"inherit",color:"inherit",textDecoration:"underline",textUnderlineOffset:3},
      onClick:function(){ window.dispatchEvent(new CustomEvent("mc-go-bank-issues")); }},falta), toca),
    !valid&&!falta&&React.createElement("div",{className:"hint",role:"status"}, t("v4_net_unknown"), toca),
    valid&&!falta&&!suma&&series.length<2&&React.createElement("div",{className:"hint"},t(series.fresh?"v4_hist_empty":"v42_net_missing"), toca),
    valid&&!falta&&points.length>1&&React.createElement("div",{className:"v42-net-delta","data-testid":"inicio-net-delta","data-verdict":verdict,style:{color:verdict==="up"?"var(--mint)":verdict==="down"?"var(--coral)":"var(--muted)"}},
      // El importe se enseña siempre; el margen solo apaga el color. «Hace N meses» son meses de
      // calendario de verdad (días entre las dos ventanas), no ciclos de nómina.
      compare?tf(compare.delta===0?"v42_net_cmp_same":compare.delta>0?"v42_net_cmp_up":"v42_net_cmp_down",{x:netWorthDeltaMoney(compare.delta),
        when:compare.months<=1?t("v42_net_when_1"):compare.months>=12?t("v42_net_when_12"):tf("v42_net_when_n",{n:compare.months})}):t("v42_net_cmp_none"), toca),
    // Con el dedo en la gráfica el total es el de otro día, y la suma de hoy no le cuadraría.
    suma&&React.createElement("div",{className:"hint num","data-testid":"inicio-net-suma",style:active?{visibility:"hidden"}:null}, suma, !falta&&series.length<2&&toca),
    // El enlace no lleva cifras: con los importes tapados sigue a la vista.
    suma&&ofrece&&React.createElement("div",{className:"hint","data-testid":"inicio-net-bien",style:{visibility:"visible",display:"flex",flexWrap:"wrap",justifyContent:"center",columnGap:20,margin:0}},
      React.createElement("button",{type:"button",style:Object.assign({color:"var(--text)"},NET_ENLACE),onClick:function(){
        window.__mcAltaBien=true;
        ["mc-go-bank-issues","mc-alta-bien"].forEach(function(n){ window.dispatchEvent(new CustomEvent(n)); });
      }},t("v42_net_bien")),
      React.createElement("button",{type:"button",style:Object.assign({color:"inherit"},NET_ENLACE),onClick:ofrece},t("v42_net_nobien"))),
    valid&&chart&&React.createElement("div",{className:"v42-net-chart","data-noswipe":"1",onTouchStart:begin,onTouchMove:move,onTouchEnd:release,onTouchCancel:release},
      React.createElement("svg",{ref:svgRef,key:range.id,viewBox:"0 0 320 80",preserveAspectRatio:"none",role:"img","aria-label":t("v42_net_chart"),style:{color:color}},
        React.createElement("defs",null,React.createElement("linearGradient",{id:id,x1:"0",x2:"0",y1:"0",y2:"1"},
          React.createElement("stop",{offset:"0%",stopColor:"currentColor",stopOpacity:.2}),React.createElement("stop",{offset:"100%",stopColor:"currentColor",stopOpacity:0})),
          // El trazo se revela con un recorte en vez de con stroke-dasharray: con `pathLength` y
          // trazo sin escalar, el SVG estirado a lo ancho dejaba un hueco entre la línea y el
          // punto de hoy en el móvil (feedback 13/10: «hay un hueco en la gráfica al final»).
          React.createElement("clipPath",{id:id+"c"},React.createElement("rect",{className:"v42-net-reveal",x:0,y:-20,width:320,height:120}))),
        React.createElement("path",{className:"v42-net-fill",d:chart.fill,fill:"url(#"+id+")"}),
        React.createElement("path",{className:"v42-net-line",d:chart.path,fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",vectorEffect:"non-scaling-stroke",clipPath:"url(#"+id+"c)"}),
        React.createElement("circle",{className:"v42-net-dot",cx:chart.xy[points.length-1].x,cy:chart.xy[points.length-1].y,r:4,fill:"currentColor"}),
        redondo(chart.xy[points.length-1]," hoy"),
        active&&React.createElement("g",{"data-testid":"inicio-net-guide"},
          React.createElement("line",{x1:chart.xy[touch].x,x2:chart.xy[touch].x,y1:0,y2:80,stroke:"var(--muted)",strokeDasharray:"2 3"}),
          React.createElement("circle",{cx:chart.xy[touch].x,cy:chart.xy[touch].y,r:4,fill:"currentColor"}),
          redondo(chart.xy[touch],""))
      )),
    valid&&ranges.length>0&&React.createElement("div",{className:"v42-net-ranges"},ranges.map(function(r){
      return React.createElement("button",{key:r.id,type:"button","aria-pressed":range.id===r.id,onClick:function(){ setPicked(r.id); setTouch(null); }},t("v42_range_"+r.id));
    })),
    // Bajo los periodos no va texto fijo («el mensaje de abajo me sobra», 13/10): lo que se
    // mantiene constante se cuenta solo en la hoja de la «i».
    React.createElement(NetWorthInfoSheet,{open:info,rows:infoRows,onClose:function(){ setInfo(false); }})
  );
}
/* LA DESPENSA (orden 33, 22/12/2026). Con el presupuesto agotado y dinero que sobra de verdad (`despensaOferta`), la ardilla ofrece
   lo guardado debajo de la tarjeta del mes. El dinero se guarda al tocar; la animación (public/despensa.js) va después y aparte:
   sin ella —sin red la primera vez, o si falla— la franja funciona igual. */
function despensaPartes(clave,trozos){
  return t(clave).split(/(\{\w+\})/).map(function(p,i){ const k=p.slice(1,-1); return trozos[k]?React.createElement(React.Fragment,{key:i},trozos[k]):p; });
}
// Sin céntimos cuando no los hay; al contar se fijan, para que no aparezcan y desaparezcan.
function despensaTexto(c,centimos){ return centimos?eur(Math.abs(c)/100):cycleMoney(Math.abs(c)/100); }
/* El trozo del anillo que pone la despensa, al final de lo gastado y separado por el mismo hueco a los dos lados. Nunca menos de
   6,4: con menos se veía un punto. Sin sitio, no se pinta. */
function despensaArco(pct,parte){
  const fin=Math.min(95.6,pct-2.5), largo=Math.max(6.4,Math.min(parte,fin-8));
  return fin-largo>4.4?{resto:fin-largo-4.4,desde:fin-largo,largo:largo}:null;
}
/* El límite partido en lo suyo y lo de la despensa. Bajado luego por debajo de lo añadido no hay partes que enseñar: salía
   «-50 € + 80 € de la despensa». */
function despensaLinea(limite, despensa){ const b=+(limite-despensa).toFixed(2); return despensa>0&&b>0?{b:b,x:despensa}:null; }
function Despensa({state, set, agotado, hoy}){
  const of=useMemo(function(){ return agotado?despensaOferta(state,Date.now()):null; },[agotado,hoy].concat(RPT_DEPS_REPARTO(state)));
  const [hecho,setHecho]=useState(null), [avisa,setAvisa]=useState(false);
  const ard=useRef(null), tocada=useRef(null), mueve=useRef(null), id=of&&of.id;
  useEffect(function(){
    if(!id) return undefined;
    let vivo=true;
    trozoCarga("despensa.js","mcDespensa").then(function(){ if(vivo) mcDespensa.pinta(ard.current); },function(){});
    return function(){ vivo=false; };
  },[id]);
  useLayoutEffect(function(){ if(hecho&&mueve.current) mueve.current.arranca(); },[hecho]);
  useEffect(function(){
    if(!hecho) return undefined;
    const sale=setTimeout(function(){ setAvisa(true); },hecho.aviso), quita=setTimeout(function(){ setHecho(null); },hecho.aviso+5000);
    return function(){ clearTimeout(sale); clearTimeout(quita); setAvisa(false); };
  },[hecho]);
  useEffect(function(){ return function(){ if(mueve.current) mueve.current.corta(); }; },[]);
  const usar=function(){
    // El segundo toque llega antes que la pantalla nueva: se cierra aquí y no solo en la cuenta.
    if(!of||tocada.current===of.id) return;
    const o={n:of.n,inicio:of.inicio,c:of.c,ms:Date.now()}, c=despensaMetido(usarDespensa(state,o),o);
    if(!(c>0)) return;
    tocada.current=of.id;
    if(mueve.current) mueve.current.corta();
    mueve.current=null;
    // Lo que se ve no puede parar lo que se guarda.
    try{ if(typeof mcDespensa==="function") mueve.current=mcDespensa(ard.current.closest(".v42-cycle-section"),{llega:c>=of.masC,de:-of.masC,a:c-of.masC,texto:despensaTexto}); }catch(e){}
    set(function(s){ return usarDespensa(s,o); });
    setHecho({n:of.n,inicio:of.inicio,c:c,aviso:mueve.current?mueve.current.aviso:0});
  };
  const deshacer=function(){
    if(mueve.current) mueve.current.corta();
    const h=hecho; setHecho(null);
    set(function(s){ return deshacerDespensa(s,h); });
  };
  // Lo que de verdad quedó puesto, y no lo que se iba a poner: si entre medias llega un recibo, el aviso anunciaba de más.
  const puesto=hecho?despensaMetido(state,hecho):0;
  return React.createElement(React.Fragment,null,
    of&&React.createElement("div",{className:"desp-franja","data-testid":"despensa-franja"},
      React.createElement("div",{className:"desp-t"}, despensaPartes("desp_t",{x:React.createElement("b",null,despensaTexto(of.c))})),
      React.createElement("div",{className:"desp-s"}, t("desp_s")),
      React.createElement("button",{type:"button",className:"btn btn-primary",onClick:usar}, t("desp_usar")),
      React.createElement("span",{className:"ard","aria-hidden":true,ref:ard})),
    puesto>0&&avisa&&ReactDOM.createPortal(React.createElement("div",{className:"v4-undo-toast",role:"status","data-testid":"despensa-deshacer"},
      React.createElement("span",null, tf("desp_hecho",{x:despensaTexto(puesto)})),
      React.createElement("button",{type:"button",onClick:deshacer}, t("f_undo"))),document.body));
}

function Dashboard({state, totals, set, onOpenSettings, onOpenProfile, onGoGastos, onGoPlan, showToast}){
  const tt=totals;
  const simple=!!(state.settings&&state.settings.simpleMode);
  const [budgetOpen,setBudgetOpen]=useState(false);
  /* Barra de letra FUERA de Ajustes (11/9): la quería a mano mientras usa la app, no enterrada
     en dos sitios de settings. Vive en Inicio, junto al avatar. */
  /* Puertas de arranque: el count-up no puede vivir detrás del splash. Si venció la espera
     de nube de esa cortina, no se empieza otra espera que oculte los datos locales (29/9). */
  const [splashGone,setSplashGone]=useState(function(){
    try{ return !!(window.__mcSplashGone) || !document.getElementById("mc-load"); }catch(e){ return true; }
  });
  const [bootReady,setBootReady]=useState(function(){
    try{ return !!window.__mcBootReady || !!window.__mcSplashTimedOut || navigator.onLine===false; }catch(e){ return true; }
  });
  useEffect(function(){
    if(splashGone) return undefined;
    // Al posarse la ardilla, y las dos puertas a la vez: un solo repintado, con ella ya en su botón. Al irse la
    // cortina y una detrás de otra, Inicio se desmontaba y se volvía a montar en pleno vuelo (22/12).
    const on=function(){ setSplashGone(true); if(window.__mcBootReady||window.__mcSplashTimedOut) setBootReady(true); };
    window.addEventListener("mc-posada", on);
    // Se avisa una sola vez: si ya se posó entre el useState inicial y este effect, no vuelve a sonar.
    if(window.__mcVuelo===2) on();
    return function(){ window.removeEventListener("mc-posada", on); };
  },[splashGone]);
  useEffect(function(){
    if(bootReady || !splashGone) return undefined;
    const on=function(){ setBootReady(true); };
    window.addEventListener("mc-boot-ready", on);
    // Por si el evento se emitió entre el useState inicial y este effect.
    try{ if(window.__mcBootReady) setBootReady(true); }catch(e){}
    if(window.__mcSplashTimedOut){
      setBootReady(true);
      return function(){ window.removeEventListener("mc-boot-ready", on); };
    }
    /* Offline-first de verdad (16/9): el estado local ya está cargado de forma síncrona. Esperar
       medio segundo a una nube que sabemos ausente pintaba Inicio vacío tras el splash. */
    var offline=false;
    try{ offline=navigator.onLine===false; }catch(e){}
    if(offline){
      setBootReady(true);
      try{ mcBootReady(); }catch(e){}
      return function(){ window.removeEventListener("mc-boot-ready", on); };
    }
    // Con red sí se conserva el margen: evita pintar local y hacer saltar las cifras tras el pull.
    const topeMs=2000;
    const tope=setTimeout(function(){
      setBootReady(true);
      try{ mcBootReady(); }catch(e){}
    }, topeMs);
    return function(){ window.removeEventListener("mc-boot-ready", on); clearTimeout(tope); };
  },[bootReady, splashGone]);
  const showSkel=splashGone && !bootReady && !window.__mcSplashTimedOut;

  const nameGuess=(function(){
    try{
      const em=(window.__mcEmail)||"";
      if(em&&em.indexOf("@")>0) return em.split("@")[0].replace(/[._]/g," ");
    }catch(e){}
    return "";
  })();
  const greetName=(function(){
    if(!nameGuess) return "";
    const first=nameGuess.trim().split(/\s+/)[0]||"";
    return first.charAt(0).toUpperCase()+first.slice(1);
  })();
  const initials=avatarIniciales(profileOf(state).fullName||nameGuess, "");
  const ajusta=function(p){ set(function(s){ return Object.assign({},s,{settings:Object.assign({},s.settings,p)}); }); };
  /* El globito de la ardilla: solo la primera vez, con la pantalla de carga fuera y la guía inicial
     acabada. Se da por visto al tocarlo y no al salir: abrir la app no debe escribir en la cartera. */
  const globito=splashGone && bootReady && state.tourSeen && !(state.settings||{}).globito;

  const seriesToday=netWorthDay();
  // Sólo un cambio financiero o de día justifica volver a recorrer el histórico
  // para el presupuesto y su nómina, también al abrir una hoja de Inicio. De los ajustes, solo los
  // que se leen (`BUDGET_SETTINGS`, `NET_WORTH_SETTINGS`): tocar Ajustes no es un cambio de dinero.
  const bud=useMemo(function(){
  const bud=dashboardBudgetStats(state);
    return bud;
  },
    [seriesToday].concat(stateDeps(state,BUDGET_STATE),settingsDeps(state.settings,BUDGET_SETTINGS)));
  const budAmt=bud.budget!=null?bud.budget:(state.budget||0);
  const spentAgainst=Math.max(0,bud.against), rem=bud.remaining!=null?bud.remaining:budAmt-spentAgainst;
  const timing=cycleTiming(bud), paceState=cyclePaceState(spentAgainst,budAmt,timing.elapsed,timing.days);
  const dailyMoney=budAmt>0?cycleDailyMoney(rem,timing.left):null;
  const series=useMemo(function(){ return netWorthSeries(state,{today:seriesToday,liquid:tt.liquid,invested:tt.invested,debtTotal:tt.debtTotal,balanceInputs:tt}); },
    [netWorthHistoryKey(state.accountBalanceHistory,seriesToday),tt,seriesToday].concat(stateDeps(state,NET_WORTH_STATE),settingsDeps(state.settings,NET_WORTH_SETTINGS)));

  // Lo pospuesto en Recibos vive en el almacén local; Plan avisa al guardarlo (feedback 28/11).
  const [pospuesto,setPospuesto]=useState(pr6PospuestoLeer);
  useEffect(function(){
    const relee=function(){ setPospuesto(pr6PospuestoLeer()); };
    window.addEventListener("mc-pr6-pospuesto",relee);
    return function(){ window.removeEventListener("mc-pr6-pospuesto",relee); };
  },[]);
  const overdue=[];
  // La fecha prevista no es un pago: la misma lectura de evidencia que Plan conserva los
  // vencidos aparte y retira el gas confirmado aunque arrastre `wait` (feedback 30/9).
  const upcoming=(function(){
    const today=tt.today||new Date().getDate();
    const cm=tt.curMonth;
    const rows=[];
    (state.fixed||[]).forEach(function(f){
      const amount=occAmountIn(f,cm,tt.curYear);
      if(!(amount>0) || !occursIn(f,cm,tt.curYear)) return;
      // Lo marcado «Lo pagué de otra forma» ya no está vencido: la misma lectura que Recibos.
      const status=fixedEstadoMes(state,f,tt.curYear,cm,today);
      if(status.paid||fixedSinCobroIn(f,tt.curYear,cm)) return;
      const row={rid:"fixed_"+f.id, day:status.day, name:f.name||t("fj_fixed"), sub:(entOf(accOf(f)).label||""), amount:amount, pos:false};
      (pr6RevisarVencido({id:row.rid,day:status.day,overdue:status.overdue},today,pospuesto)?overdue:rows).push(row);
    });
    (state.debts||[]).forEach(function(d){
      if(!debtActive(d) || !(d.monthly>0)) return;
      const cp=debtCuotaPartes(state,d,tt.curYear,cm,today);
      if(cp.paid) return;
      // Con «Lo descuento» la cuota es la tuya entera, como en Plan (pagas 197 € + 53 € del recibo).
      // A trozos, lo que falta (`debtCuotaPartes`): 465 de 660, la cifra de Recibos.
      const desc=deudaDescuentoMes(state,d,tt.curYear,cm,today).amt, q=cp.falta;
      rows.push({rid:"debt_"+d.id, day:debtChargeDay(d,tt.curYear,cm,state), name:d.name, sub:t("fj_debt_tag"), amount:desc>0?Math.round((q+desc)*100)/100:q, pos:false});
    });
    (state.flows||[]).forEach(function(f){
      if(!(f.amount>0) || f.kind==="transfer") return;
      if(!flowOccursIn(f,cm,tt.curYear)) return;
      // La misma regla que Plan (`flowEstadoMes`): lo que allí ya ha entrado aquí no sale como próximo.
      if(flowEstadoMes(state,f,tt.curYear,cm,today).llego) return;
      const day=flowDay(f,tt.curYear,cm)||1;
      rows.push({rid:"flow_"+f.id, day:day, name:f.name||t("cat_ingreso"), sub:entOf(f.ent||f.account||"").label||"", amount:f.amount, pos:true});
    });
    rows.sort(function(a,b){ return (a.day==null?99:a.day)-(b.day==null?99:b.day); });
    return rows.slice(0,3);
  })();
  /* SIN NADA PENDIENTE ESTE MES (31/10/2026). El vacío «Aún no hay recibos · Conecta tu banco» es
     para quien empieza; con bancos o recibos, a final de mes le salía a él con todo pagado. Ahora:
     sin banco ni recibos, el vacío; con algo, los del mes que viene con la misma lectura que Plan
     (`planChargesMonth`, hoy=0: nada de ese mes ha llegado aún); y si tampoco hay, nada. */
  const nada=upcoming.length===0&&overdue.length===0;
  const novato=!(state.obAccounts||[]).length&&!(state.fixed||[]).length&&!(state.oneoffs||[]).length
    &&!(state.debts||[]).some(debtActive)&&!(state.flows||[]).some(function(f){ return f&&f.kind==="income"; });
  // La cuenta recién estrenada: sin nada que sumar no hay total que tocar, y sin gastos «Ver todo ›» no lleva a nada.
  const sinNada=mcSinNada(state), hayGastos=(state.expenses||[]).length>0;
  const sigM=tt.curMonth===12?1:tt.curMonth+1, sigY=tt.curMonth===12?tt.curYear+1:tt.curYear;
  const nextUp=useMemo(function(){
    if(!nada||novato) return [];
    const p=planChargesMonth(state,sigM,sigY,0);
    return p.pendingBills.concat(p.incomePending).sort(function(a,b){ return (a.day==null?99:a.day)-(b.day==null?99:b.day); }).slice(0,3);
  },[nada,novato,sigM,sigY,state.fixed,state.debts,state.oneoffs,state.flows,state.bankTx,state.accounts,state.expenses,state.deleted,state.reciboNo,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner])
    // Los textos fuera del memo: cambiar de idioma no toca sus dependencias.
    .map(function(x){ return {rid:x.id, day:x.day, name:x.name, sub:x.kind==="debt"||x.kind==="balloon"?t("fj_debt_tag"):(entOf(x.bank).label||""), amount:Math.abs(x.amount), pos:x.kind==="income"}; });
  const sigName=monthLong(sigM-1);

  // 🎉 Deudas a las que les queda LA ÚLTIMA cuota: alegría en Inicio (petición 2026-07-18
  // «para alegrar un poco el mes»). debtLeft<=1 = la cuota de este mes (o la próxima) es la última.
  /* Y SE PUEDE QUITAR (2026-09-12, reportado por él desde la app): «está chulo que te aparezca
     el aviso pero cansa mucho verlo cada día… estaría bien poder quitarlo». La tarjeta se queda
     —le gusta— pero se descarta como el informe del mes cerrado, con el mismo «Descartar».
     Se descarta POR DEUDA, no de golpe: cada deuda llega a su última cuota UNA vez, así que
     esto es «ya lo he visto», no «no me lo cuentes nunca más». Y vive en `settings` para que
     viaje a la nube: si no, el otro móvil se lo volvería a enseñar cada día. */
  const partyOff=(state.settings&&state.settings.partyDismissed)||[];
  const partyDebts=(state.debts||[]).filter(function(d){
    const l=debtLeft(d); return debtActive(d) && l!=null && l<=1 && partyOff.indexOf(d.id)===-1;
  });
  const dismissParty=function(id){
    set(function(s){
      const prev=(s.settings&&s.settings.partyDismissed)||[];
      if(prev.indexOf(id)!==-1) return s;
      return Object.assign({},s,{settings:Object.assign({},s.settings,{partyDismissed:prev.concat([id])})});
    });
  };

  // Inicio resume tres metas activas; Plan conserva todas sin cambiar su orden ni sus saldos.
  const goals=(state.goals||[]).filter(function(g){ return !g.done; }).slice(0,3);
  // Lo mismo que abre Gastos, sin lo plegado en sus bloques (`gastosDePortada`): ni la pata de un
  // traspaso ni la fila del banco de una pareja automática. Deps: lo que leen el filtro de bancos
  // y el cajón (`expenseBucket` → cuentas, ajustes y recibos).
  const recent=useMemo(function(){ return gastosDePortada(state,3); },[state.expenses,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner,
    state.bankTx,state.debts,state.cuotaAlias,state.flows,state.catOverrides,state.accounts,state.settings,state.fixed,state.oneoffs,state.reciboNo,state.reciboBorrado]);
  /* El anillo cuenta SIEMPRE lo USADO del límite: de 0 % a 100 % según se gasta y, pasado el límite,
     sigue subiendo (127 %). Entre ba53ca571 y la 4.26.186 pintaba lo que QUEDA por debajo
     del límite y saltaba de 0 % a 100 % al agotarlo; el dueño lo rechazó (26/10/2026: con 1.436,47
     de 1.500 debe marcar 96 %). Hacia abajo en el exceso, para que 100,4 % no parezca justo el
     límite; si redondea a 100 o el límite está todo reservado, «>100 %». Por debajo, nunca «100 %»
     sin haber llegado al límite (99,6 se queda en 99). */
  const over=paceState.id==="over";
  // En céntimos enteros: 1150/1000*100 en coma flotante da 114,99… y saldría «114 %».
  const usedC=Math.round(spentAgainst*100), limC=Math.round(budAmt*100);
  const usedExact=limC>0?usedC*100/limC:0;
  const usedPct=over?(limC>0?Math.floor(usedExact):0):limC>0?Math.min(usedC<limC?99:100,Math.round(usedExact)):0;
  const ringPct=over?1:limC>0?Math.max(0,Math.min(1,usedC/limC)):0;
  // Un céntimo usado no debe confundirse con un mes sin empezar por el redondeo visual.
  const ringLabel=over?(usedPct>100?usedPct+"%":">100%")
    :usedC>0&&usedPct===0?t("v42_cycle_under_one"):usedPct+"%";
  const amountTxt=over?cycleMoney(paceState.excess):cycleMoney(rem);
  // «libres de»: la cifra es lo que QUEDA y el anillo lo gastado; con «de» a secas se leía
  // «llevo 912 € gastados de 1.000» (auditoría 14/11/2026).
  const amountOf=tf(over?"v42_cycle_excess_of":"v42_cycle_of",{x:cycleMoney(budAmt)});
  // Con algo de la despensa, la tarjeta dice de dónde sale: lo que queda y, debajo, el límite de siempre más lo añadido.
  const despLin=despensaLinea(budAmt,bud.despensa), despOn=!!despLin, arco=despOn?despensaArco(ringPct*100,bud.despensa/budAmt*100):null, trazo=arco?arco.resto:ringPct*100;
  /* P6 — el anillo usa una animación de montaje, con estado final directo si se reduce el
     movimiento. Para no gastarla detrás de la cortina, la pausa el CSS (`mcl-abre`, shell.html). */
  const monthName=monthLong(new Date().getMonth());
  const closedCard=closedMonthCardOf(state);
  /* TOCAR UNA FILA LLEVA A SU SITIO Y LA ABRE (dueño, 19/11/2026). Antes un cargo, un movimiento o
     una meta de Inicio no hacían nada al tocarlos —parecían tocables y no lo eran— y «Ver todo»
     dejaba en la lista, a buscar a mano. Ahora el recibo abre su ficha en Plan › Recibos, el
     movimiento la suya en Gastos y la meta la suya en Plan › Metas. `role="button"` y no `<button>`:
     la fila conserva su maqueta (la de Enorme incluida) y responde a Intro/Espacio igual. */
  const tocable=function(fn){
    return {role:"button",tabIndex:0,onClick:fn,
      onKeyDown:function(e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); fn(); } }};
  };
  const abreRecibo=function(rid){ if(onGoPlan) onGoPlan("recibos",rid?{reciboId:rid}:null); };
  const noTengoBienes=function(){ set(function(s){ return Object.assign({},s,{settings:Object.assign({},s.settings,{sinBienes:true})}); }); };

  return React.createElement("div",{className:"v4-screen v4-inicio",onAnimationStart:mcInicioFillHaptic},
    React.createElement("div",{className:"v4-inicio-head rise"},
      React.createElement("div",{style:{flex:1}},
        React.createElement("div",{className:"v4-inicio-date"}, new Date().toLocaleDateString(loc(),{weekday:"long",day:"numeric",month:"long"})),
        React.createElement("div",{className:"v4-inicio-hi"}, greetName?tf("v4_hola",{n:greetName}):t("v4_hola_anon"))
      ),
      React.createElement(ArdillaBoton,{onClick:function(){
        if(globito) ajusta({globito:true});
        try{ window.dispatchEvent(new CustomEvent("mc-open-help",{detail:helpOpenDetail(state, tt, function(ok){
          ajusta({helpAiOk:!!ok,helpAiAsked:true});
        })})); }catch(e){}
      }}),
      globito && React.createElement("button",{className:"globito","aria-live":"polite",onClick:function(){ ajusta({globito:true}); }}, t("help_globito")),
      React.createElement("button",{className:"v4-avatar","data-tour":"avatar","aria-label":t("pf_title"),
        onClick:function(){ if(onOpenProfile) onOpenProfile(); else if(onOpenSettings) onOpenSettings(); }}, initials)
    ),
    // Un banco caído deja el patrimonio de aquí desfasado: se dice aquí también (DIS-23).
    React.createElement(AvisoBancoFranja,{issues:state.bankIssues}),

    /* B4 — entre splash fuera y nube lista: siluetas, no ceros. Si se pintan detrás del splash
       nadie las ve (misma trampa que el count-up). prefers-reduced-motion: sin brillo (CSS). */
    showSkel && React.createElement("div",{"data-tour":"boot-skel","aria-hidden":"true",style:{marginTop:10}},
      [0,1,2].map(function(i){ return React.createElement("div",{key:"sk"+i,className:"v4-skel"}); })
    ),

    // Dos columnas en tableta (`mc-ancho`); en el móvil los envoltorios no pintan caja
    // (`display:contents`) y el orden del DOM, el de siempre, es el de lectura en los dos.
    React.createElement("div",{className:"v4-inicio-col"},
    !showSkel && closedCard && React.createElement("div",{className:"v4-card rise","data-tour":"closed-month",style:{animationDelay:".02s",marginTop:4}},
      React.createElement("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10}},
        React.createElement("div",null,
          React.createElement("div",{style:{fontWeight:800,fontSize:15}}, tf("mr_title",{mes:monthLong(closedCard.month)+" "+closedCard.year}))
        ),
        React.createElement("button",{type:"button",className:"link",style:{flexShrink:0,fontSize:13},onClick:function(){
          set(function(s){ return dismissClosedMonthCard(s, closedCard.ym); });
        }}, t("mr_later"))
      ),
      React.createElement("div",{className:"num",style:{fontWeight:800,fontSize:26,marginTop:10}}, eur0(closedCard.stats.gastado)),
      React.createElement("div",{style:{fontSize:12,color:"var(--muted)"}}, t("rp_spent")),
      closedCard.stats.budget!=null && closedCard.stats.budget>0 && React.createElement("div",{style:{fontSize:12.5,marginTop:6}},
        tf("rp_of_budget",{b:eur0(closedCard.stats.budget),p:Math.round(Math.min(100,(closedCard.stats.against/(closedCard.stats.budget||1))*100))})),
      closedCard.stats.budgetReason && React.createElement("div",{style:{fontSize:12.5,marginTop:6}},t(closedCard.stats.budgetReason)),
      closedCard.topCat && React.createElement("div",{style:{fontSize:12.5,marginTop:6}},
        tf("mr_top",{cat:catName(closedCard.topCat.id), x:eur0(closedCard.topCat.amount)})),
      React.createElement("div",{style:{fontSize:12.5,marginTop:6}},
        closedCard.saved>=0 ? tf("mr_saved",{x:eur0(closedCard.saved)}) : tf("mr_over",{x:eur0(Math.abs(closedCard.saved))})),
      React.createElement("button",{type:"button",className:"btn btn-primary btn-block",style:{marginTop:12},onClick:function(){
        // Abre la vista previa; el aviso llega al guardar (antes «listo para compartir» sin ver nada).
        shareMonthReport(state, totals, showToast, {startMs:closedCard.startMs, endMs:closedCard.endMs, ym:closedCard.ym});
      }}, t("mr_share"))
    ),

    !showSkel && React.createElement(NetWorthNow,{tt:tt, simple:simple, series:series, splashGone:splashGone, vacio:sinNada, set:set, avisado:(state.bankIssues||[]).length>0,
      ofrece:!(state.assets||[]).length&&!(state.settings||{}).sinBienes?noTengoBienes:null}),

    // Sin presupuesto, Inicio escondia su tarjeta estrella y te quedabas sin la mitad de la app
    // sin saber por que (P3). En vez de esconderla, la misma tarjeta en vacio y con salida: abre
    // el `BudgetSheet` que ya existe, el mismo que el boton de editar presupuesto.
    !showSkel && !(state.budget>0) && React.createElement("div",{className:"v4-card rise",style:{animationDelay:".1s",marginTop:8}},
      React.createElement("div",{className:"v4-empty"},
        React.createElement("div",{className:"em"}, "🎯"),
        React.createElement("div",{className:"ti"}, t("v4_nobud_t")),
        React.createElement("div",{className:"ph"}, t("v4_nobud_p")),
        React.createElement("button",{className:"btn cta",onClick:function(){ setBudgetOpen(true); }}, t("v4_nobud_cta"))
      )
    ),

    !showSkel && state.budget>0 && React.createElement("div",{className:"v42-cycle-section"},
      React.createElement("div",{className:"v42-cycle-head"},
        React.createElement("span",null,t(bud.cycle?"v42_this_cycle":"v42_this_month")),
        // Sin un solo gasto, «Ver todo ›» llevaba a una lista vacía (app vacía, 08/12/2026).
        hayGastos && React.createElement("button",{type:"button",className:"link",onClick:function(){ if(onGoGastos) onGoGastos(); }},t("v4_all"))),
      /* El estado («Vas justito», «Te quedan…») dejó de pintarse en la tarjeta —molestaba al verlo un
         rato, feedback 2026-10-13— y lo dicen el color del anillo y el de la línea «al día». Sigue
         leyéndose entero para lectores de pantalla, con las mismas claves de texto de antes. */
      React.createElement("div",{className:"v4-card desp"},
      React.createElement("div",{className:"v4-budget v42-cycle",role:"button",tabIndex:0,"data-state":paceState.id,
        "aria-label":tf("v42_cycle_"+paceState.id,{x:cycleMoney(paceState.excess)})+". "+(over?"":t("v42_remaining")+" ")+amountTxt+" "+amountOf+
          (dailyMoney!=null?". "+tf("v42_cycle_daily",{x:dailyMoney})+" "+tf(timing.left===1?"v42_cycle_day":"v42_cycle_days",{n:timing.left}):""),
        style:{color:"var(--"+paceState.tone+")","--cycle-color":"var(--"+paceState.tone+")"},onClick:function(){ setBudgetOpen(true); },
        onKeyDown:function(e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); setBudgetOpen(true); } }},
        React.createElement("div",{className:"v4-ring v42-cycle-ring","aria-hidden":true},
          React.createElement("svg",{width:76,height:76,viewBox:"0 0 76 76"},
            React.createElement("circle",{cx:38,cy:38,r:32,fill:"none",stroke:"var(--sur2)",strokeWidth:6}),
            React.createElement("circle",{className:"v42-cycle-draw",cx:38,cy:38,r:32,fill:"none",stroke:"currentColor",strokeWidth:6,
              strokeLinecap:"round",pathLength:100,strokeDasharray:trazo+" 100",transform:"rotate(-90 38 38)",
              style:{"--cycle-pct":trazo}}),
            arco&&React.createElement("circle",{className:"desp-arco",cx:38,cy:38,r:32,fill:"none",stroke:"var(--bellota)",strokeWidth:6,
              strokeLinecap:"round",pathLength:100,strokeDasharray:arco.largo+" 100",transform:"rotate("+(-90+3.6*arco.desde)+" 38 38)"})),
          React.createElement("div",{className:"v42-cycle-percent num"},ringLabel.slice(0,-1),React.createElement("span",null,"%"))),
        React.createElement("div",{className:"v4-budget-txt"},
          React.createElement("div",{className:"ph v42-cycle-amount"},
            despOn&&!over&&React.createElement("span",{key:"q",className:"v42-cycle-of"},t("v42_remaining")),
            React.createElement("span",{key:"n",className:"serif num",style:{color:"var(--text)"}},amountTxt),
            (!despOn||over)&&React.createElement("span",{key:"l",className:"v42-cycle-of"},amountOf)),
          despOn?React.createElement("div",{className:"v42-cycle-pace","data-testid":"inicio-despensa"},
            despensaPartes("desp_linea",{b:cycleMoney(despLin.b),x:React.createElement("b",{style:{color:"var(--bellota)"}},cycleMoney(despLin.x))}))
          :dailyMoney!=null&&React.createElement("div",{className:"v42-cycle-pace","data-testid":"inicio-cycle-pace"},
            React.createElement("b",null,tf("v42_cycle_daily",{x:dailyMoney})),
            " ",tf(timing.left===1?"v42_cycle_day":"v42_cycle_days",{n:timing.left}))
        )
      ),
      React.createElement(Despensa,{state:state,set:set,agotado:bootReady&&limC>0&&usedC>=limC,hoy:seriesToday}))
    ),
    React.createElement(BudgetSheet,{open:budgetOpen,budget:state.budget,apartado:bud.apartado,despensa:bud.despensa,onClose:function(){ setBudgetOpen(false); },onSave:function(b){
      set(function(s){
        const map=Object.assign({},s.budgetByMonth||{}); map[budgetYmKey()]=b;
        return Object.assign({},s,{budget:b,budgetByMonth:map});
      });
    }}),

    !showSkel && partyDebts.length>0 && React.createElement("div",{className:"v4-card rise v4-party",style:{animationDelay:".12s",marginTop:8,padding:"14px 16px"}},
      partyDebts.map(function(d){
        return React.createElement("div",{key:d.id,style:{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10}},
          React.createElement("div",null,
            React.createElement("div",{style:{fontWeight:800,fontSize:15,lineHeight:1.35}}, tf("v4_debt_party_1",{name:d.name,x:eur0(debtCuotaIn(d))})),
            React.createElement("div",{style:{fontSize:13,color:"var(--muted)",marginTop:3}}, tf("v4_debt_party_sub",{x:eur0(d.monthly||0)}))
          ),
          React.createElement("button",{type:"button",className:"link","data-testid":"party-dismiss",style:{flexShrink:0,fontSize:13},
            onClick:function(){ dismissParty(d.id); }}, t("mr_later"))
        );
      })
    ),

    // Estado vacio en vez de esconder la seccion (P4, spec §27): un Inicio recien instalado se
    // quedaba en hero + «Ultimos movimientos» vacio y no se veia que la app hace mas cosas.
    // Una fila como la de metas y no la tarjeta punteada: era lo más grande de la pantalla y
    // repetía «Conecta tu banco», que ya es el botón del hero (app vacía, 08/12/2026).
    !showSkel && nada && novato && React.createElement("div",{className:"v4-section rise",style:{animationDelay:".15s"}},
      React.createElement("div",{className:"v4-section-h"}, React.createElement("span",null, t("v4_upcoming"))),
      React.createElement("button",{type:"button",className:"v4-nogoal-row","data-testid":"inicio-noup",onClick:function(){ if(onGoPlan) onGoPlan("recibos"); }},
        React.createElement("span",{className:"em","aria-hidden":"true"}, "🧾"),
        React.createElement("span",{className:"tx"}, t("v4_noup_row")),
        React.createElement("span",{className:"chev","aria-hidden":"true"}, "›"))
    ),

    !showSkel && (upcoming.length>0||nextUp.length>0) && React.createElement("div",{className:"v4-section rise",style:{animationDelay:".15s"},
        "data-testid":"inicio-upcoming","data-mes":upcoming.length>0?"este":"siguiente"},
      React.createElement("div",{className:"v4-section-h"},
        React.createElement("span",null, t("v4_upcoming"),
          upcoming.length===0&&React.createElement("span",{className:"v4-upcoming-mes","data-testid":"inicio-upcoming-mes"},
            tf(/^[aeiouàèéíòóú]/i.test(sigName)?"v4_upcoming_in_v":"v4_upcoming_in",{mes:sigName}))),
        // «Ver plan» fuerza el segmento Recibos: sin esto aterrizabas en el último subtab
        // usado (Deudas) — feedback 2026-07-18.
        React.createElement("button",{className:"link",onClick:function(){ if(onGoPlan) onGoPlan("recibos"); }}, t("v4_all"))
      ),
      React.createElement("div",{className:"v4-card",style:{padding:"6px 16px"}},
        (upcoming.length>0?upcoming:nextUp).map(function(u,i){
              return React.createElement("div",Object.assign({key:i,className:"v4-charge v4-tocable","data-inicio-recibo":u.rid},tocable(function(){ abreRecibo(u.rid); })),
                React.createElement("div",{className:"dt"},
                  React.createElement("div",{className:"d"}, u.day==null?"—":String(u.day).padStart(2,"0")),
                  React.createElement("div",{className:"m"}, (upcoming.length>0?monthName:sigName).slice(0,3))
                ),
                React.createElement("div",{style:{flex:1,minWidth:0}},
                  React.createElement("div",{className:"nm"}, u.name),
                  u.sub && React.createElement("div",{className:"sub"}, u.sub)
                ),
                React.createElement("div",{className:"am num"+(u.pos?" pos":"")}, (u.pos?"+":"")+eur(u.amount))
              );
            })
      )
    )
    ),

    React.createElement("div",{className:"v4-inicio-col"},
    !showSkel && overdue.length>0 && React.createElement("div",{className:"v4-section rise"},
      React.createElement("div",{className:"v4-section-h"},
        // Mismo nombre que en Plan › Recibos («Para revisar» / «No ha llegado»): antes Inicio decía
        // «Cargos vencidos» / «Sin pago acreditado» para el mismo recibo (auditoría 14/11/2026).
        React.createElement("span",null,t("pr6_revisar")),
        React.createElement("button",{className:"link",onClick:function(){ if(onGoPlan) onGoPlan("recibos"); }},t("v4_all"))),
      React.createElement("div",{className:"v4-card",style:{padding:"6px 16px"}},
        overdue.sort(function(a,b){ return a.day-b.day; }).slice(0,3).map(function(u,i){
          // Cada fila lleva a Recibos (triage 18/11, F-07) y abre la ficha de ESE recibo (19/11).
          return React.createElement("button",{key:i,type:"button",className:"v4-charge v4-charge-btn","data-testid":"inicio-revisar-fila","data-inicio-recibo":u.rid,
              onClick:function(){ abreRecibo(u.rid); }},
            // `span` y no `div`: dentro de un botón solo cabe contenido en línea (el CSS los pone en bloque).
            React.createElement("span",{className:"dt"},React.createElement("span",{className:"d"},String(u.day).padStart(2,"0")),React.createElement("span",{className:"m"},monthName.slice(0,3))),
            React.createElement("span",{style:{flex:1,minWidth:0}},React.createElement("span",{className:"nm"},u.name),React.createElement("span",{className:"sub"},u.sub+" · "+t("pr6_no_llegado"))),
            React.createElement("span",{className:"am num"},eur(u.amount)));
        }))
    ),

    // Modo sencillo: Plan no tiene Metas, así que «Crear una meta» y «Ver plan» llevaban a Recibos
    // (auditoría 14/11/2026). Fuera, igual que en Plan.
    // Sin metas, una fila que se ve tocable: el vacío punteado ocupaba ~240 px y «Crear una meta»
    // parecía texto (auditoría de diseño 15/11/2026).
    !showSkel && !simple && goals.length===0 && React.createElement("div",{className:"v4-section rise",style:{animationDelay:".2s"}},
      React.createElement("div",{className:"v4-section-h"}, React.createElement("span",null, t("v4_your_goals"))),
      React.createElement("button",{type:"button",className:"v4-nogoal-row","data-testid":"inicio-nogoal",onClick:function(){ if(onGoPlan) onGoPlan("metas"); }},
        React.createElement("span",{className:"em","aria-hidden":"true"}, "🎯"),
        React.createElement("span",{className:"tx"}, t("v4_nogoal_t")),
        React.createElement("span",{className:"chev","aria-hidden":"true"}, "›"))
    ),

    !showSkel && !simple && goals.length>0 && React.createElement("div",{className:"v4-section rise",style:{animationDelay:".2s"}},
      React.createElement("div",{className:"v4-section-h"},
        React.createElement("span",null, t("v4_your_goals")),
        React.createElement("button",{className:"link",onClick:function(){ if(onGoPlan) onGoPlan("metas"); }}, t("v4_all"))
      ),
      // stopPropagation: el carrusel scrollea en horizontal y sin esto el gesto burbujeaba al
      // viewport y cambiaba de pestaña a la vez (feedback 2026-07-18, aparecía al crear metas).
      // En dos columnas van apiladas: no hay carrusel y el gesto es el de las pestañas.
      React.createElement("div",{className:"v4-goals",
        onTouchStart:function(e){ if(!mcEsAncho()) e.stopPropagation(); },
        onTouchMove:function(e){ if(!mcEsAncho()) e.stopPropagation(); }},
        goals.map(function(g0){
          // Las cifras de la ficha de Plan (`metaTarjeta`): la misma meta no puede decir dos objetivos. Sin objetivo, «—».
          const mt=metaTarjeta(g0,state,totals), g=mt.gv, pct=mt.pct;
          const eta=mt.noLlega||mt.eta&&mt.eta.text;
          return React.createElement("div",Object.assign({key:g.id,className:"v4-goal v4-tocable","data-inicio-meta":g.id,"aria-label":g.name},
              tocable(function(){ if(onGoPlan) onGoPlan("metas",{goalId:g.id}); })),
            React.createElement("div",{style:{display:"flex",alignItems:"center",gap:10}},
              React.createElement("span",{style:{fontSize:28}}, g.emoji||"🎯"),
              React.createElement("div",{style:{flex:1,minWidth:0}},
                React.createElement("div",{style:{fontWeight:800,fontSize:15.5}}, g.name),
                React.createElement("div",{style:{fontSize:12.5,color:"var(--muted)",marginTop:2}}, eur0(g.saved||0)+" "+t("gl_of")+" "+(mt.obj==null?"—":eur0(mt.obj)))
              ),
              React.createElement("div",{className:"serif num v4-goal-pct",style:{fontWeight:600,fontSize:18}}, mt.obj==null?"—":Math.round(pct)+"%")
            ),
            React.createElement("div",{className:"bar"}, React.createElement("i",{style:{width:pct+"%"}})),
            eta && React.createElement("div",{style:{fontSize:12.5,color:"var(--muted)"}}, eta)
          );
        })
      )
    ),

    !showSkel && React.createElement("div",{className:"v4-section rise",style:{animationDelay:".25s"},"data-testid":"inicio-recent"},
      React.createElement("div",{className:"v4-section-h"},
        React.createElement("span",null, t("v4_recent")),
        recent.length>0 && React.createElement("button",{className:"link",onClick:function(){ if(onGoGastos) onGoGastos(); }}, t("v4_all"))
      ),
      // Sin movimientos, la fila misma abre Apuntar: «Apunta el primero con +» era texto gris que no
      // se podía tocar (app vacía, 08/12/2026).
      recent.length===0
        ? React.createElement("button",{type:"button",className:"v4-nogoal-row","data-testid":"inicio-recent-first",onClick:function(){
            try{ window.dispatchEvent(new CustomEvent("mc-open-apuntar")); }catch(e){}
          }},
            React.createElement("span",{className:"em","aria-hidden":"true"}, "✏️"),
            React.createElement("span",{className:"tx"}, t("v4_recent_first")),
            React.createElement("span",{className:"chev","aria-hidden":"true"}, "›"))
        : React.createElement("div",{className:"v4-card",style:{padding:"6px 16px"}},
          recent.map(function(e){
              const c=catOf(e.category); const pos=e.amount<0;
              // El cargo de un recibo se ve igual que en Gastos: atenuado y diciendo de cuál es.
              const recibo=reciboEtiqueta(state,e);
              return React.createElement("div",Object.assign({key:e.id||(e.date+e.amount+e.merchant),className:"v4-mov v4-tocable"+(recibo?" v4-mov-skip":""),style:recibo?{opacity:.72}:null,"data-inicio-gasto":e.id},
                  tocable(function(){ if(onGoGastos) onGoGastos(e); })),
                React.createElement("div",{className:"tile",style:{background:(c.color||"#5FD08A")+"22"}}, c.icon||"📦"),
                React.createElement("div",{style:{flex:1,minWidth:0}},
                  React.createElement("div",{className:"nm"}, comercioVisto(e,state.merchantAlias)||catName(e.category)),
                  React.createElement("div",{className:"meta"}, catName(e.category)+(recibo?" · "+recibo:""))
                ),
                React.createElement("div",{className:"am num"+(pos?" pos":"")}, (pos?"+":"")+eur(Math.abs(e.amount)))
              );
            })
      )
    )
    )
  );
}
