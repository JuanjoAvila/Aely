/* CONVERSOR DE MONEDAS (Ajustes → Dinero). Va fuera del index desde i307 (20/12): lo pide la puerta
   `CurConverterPanel` de 10-app-components al abrirlo. */
/* Conversor de monedas: pantalla propia (mismo patrón que ActivityPanel/PrivacyPanel), NO un
   acordeón dentro de Ajustes → Dinero. Con 16 monedas la lista de chips (×2, origen y destino)
   hacía Ajustes interminable en el móvil — feedback 2026-08-05: «ponlo en una pantalla nueva,
   hay un montón de divisas». El buscador filtra por código o nombre (p.ej. «lira», «try», «corona»)
   y afecta a las DOS listas de chips a la vez, porque comparten el mismo catálogo. No inventa
   tipos: usa los `fxRates` que ya trae Ajustes → Dinero y redondea solo al mostrar el resultado. */
function CurConverterHoja({state, onClose, refreshFx}){
  useBackClose(true, onClose);   // gesto atrás del móvil: cierra esta pantalla
  const [amt,setAmt]=useState("1");
  const [from,setFrom]=useState("EUR");
  const [to,setTo]=useState("TRY");
  const [q,setQ]=useState("");
  useEffect(function(){ if(refreshFx) refreshFx(); },[]);   // al entrar, tipos al día (igual que el acordeón antes)
  const normQ=function(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,""); };
  const inp={width:"100%",padding:"10px 13px",borderRadius:12,border:"1px solid var(--line)",background:"var(--bg-2)",color:"var(--text)",fontSize:16,boxSizing:"border-box"};
  const segBtn=function(on){ return {padding:"7px 10px",borderRadius:20,fontSize:12.5,fontWeight:700,cursor:"pointer",background:on?"var(--mint)":"var(--surface-2)",color:on?"var(--on-mint)":"var(--text)",border:on?"none":"1px solid var(--line)"}; };
  const tbl=fxTableOf(state);
  const hasRates=CUR_LIST.some(function(c){ return c!=="EUR" && tbl[c]>0; });
  const nq=normQ(q).trim();
  const filtList=nq?CUR_LIST.filter(function(c){ return normQ(c+" "+t("cur_"+c.toLowerCase())).indexOf(nq)>=0; }):CUR_LIST;
  const chipRow=function(cur, setCur){
    if(nq && filtList.length===0){
      return React.createElement("div",{style:{fontSize:12.5,color:"var(--muted-2)",padding:"10px 2px"}}, t("st_cur_convert_search_none"));
    }
    return React.createElement("div",{style:{display:"flex",gap:6,flexWrap:"wrap",marginTop:8}},
      filtList.map(function(c){
        const ok=c==="EUR"||tbl[c]>0;
        return React.createElement("button",{key:c,type:"button",disabled:!ok,onClick:function(){ if(ok) setCur(c); },
          style:Object.assign({},segBtn(cur===c),{flex:"0 0 auto",opacity:ok?1:.4})},
          (CUR_SYM[c]||c)+" "+c);
      }));
  };
  const raw=parseFloat(String(amt).replace(",","."))||0;
  const needFrom=from!=="EUR" && !(tbl[from]>0);
  const needTo=to!=="EUR" && !(tbl[to]>0);
  // Redondear EUR a mitad de camino perdería unidades pequeñas de IDR/JPY/KRW.
  const converted=(!needFrom&&!needTo&&raw>0)?raw*fxRateOf(from,state)/fxRateOf(to,state):null;
  const out=Number.isFinite(converted)?converted:null;
  const rateTxt=(function(){
    if(needFrom||needTo||!(raw>0)||out==null) return null;
    const one=fxRateOf(from,state)/fxRateOf(to,state);
    if(!(one>0)) return null;
    return "1 "+(CUR_SYM[from]||from)+" = "+NF.format(one)+" "+(CUR_SYM[to]||to);
  })();
  return React.createElement("div",{style:PANEL_WRAP}, React.createElement("div",{style:PANEL_INNER},
    React.createElement(SubPushHead,{onBack:onClose,title:"🔁 "+t("st_cur_convert")}),
    React.createElement("div",{style:{color:"var(--muted)",fontSize:13,lineHeight:1.5,marginBottom:12}}, t("st_cur_convert_hint")),
    !hasRates
      ? React.createElement("div",{style:{marginTop:4}},
          React.createElement("div",{style:{fontSize:13,color:"var(--muted)",lineHeight:1.45}}, t("st_cur_compare_empty")),
          refreshFx && React.createElement("button",{type:"button",className:"btn btn-ghost",style:{marginTop:10,width:"100%"},onClick:function(){ refreshFx(); }}, t("st_cur_compare_retry")))
      : React.createElement(React.Fragment,null,
          React.createElement("input",{style:inp,placeholder:t("st_cur_convert_search_ph"),value:q,onChange:function(e){ setQ(e.target.value); }}),
          React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",margin:"14px 0 4px"}}, t("st_cur_convert_from")),
          React.createElement("div",{style:{display:"flex",gap:8,alignItems:"center"}},
            React.createElement("input",{type:"text",inputMode:"decimal",value:amt,
              onChange:function(e){ setAmt(e.target.value); },
              style:{flex:"1 1 40%",minWidth:0,padding:"10px 12px",borderRadius:12,border:"1px solid var(--line)",background:"var(--surface-2)",color:"var(--text)",fontSize:16,fontWeight:700,fontVariantNumeric:"tabular-nums"}}),
            React.createElement("span",{className:"num",style:{fontWeight:700,fontSize:15,flex:"0 0 auto"}}, CUR_SYM[from]||from)
          ),
          chipRow(from, setFrom),
          React.createElement("button",{type:"button",onClick:function(){ const a=from; setFrom(to); setTo(a); },
            style:{marginTop:14,width:"100%",padding:"10px 12px",borderRadius:12,fontSize:14,fontWeight:700,cursor:"pointer",background:"var(--surface-2)",color:"var(--text)",border:"1px solid var(--line)"}}, "⇅ "+t("st_cur_convert_swap")),
          React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",margin:"14px 0 4px"}}, t("st_cur_convert_to")),
          React.createElement("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"baseline",padding:"10px 12px",borderRadius:12,border:"1px solid var(--line)",background:"var(--surface)"}},
            React.createElement("span",{className:"num",style:{fontWeight:800,fontSize:22,letterSpacing:"-.3px",
              color:(needFrom||needTo)?"var(--muted)":"var(--text)"}},
              out!=null?NF.format(out):"—"),
            React.createElement("span",{style:{fontWeight:700,fontSize:14}}, CUR_SYM[to]||to)
          ),
          chipRow(to, setTo),
          (needFrom||needTo) && React.createElement("div",{style:{fontSize:12,color:"var(--coral)",marginTop:8,lineHeight:1.4}}, t("fx_no_rate")),
          rateTxt && React.createElement("div",{style:{fontSize:11.5,color:"var(--muted-2)",lineHeight:1.5,marginTop:10}},
            rateTxt+(state.fxDate?(" · "+state.fxDate):""))
        )
  ));
}
