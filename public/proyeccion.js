/* Calculadora de proyección estilo TR/Revolut: slider de aporte + banda de rango.
   Es una simulación que solo se ve al desplegarla en Cartera › Inversiones: fuera del index desde el 23/12/2026. */
function Projection({invested, defMonthly, state, currency, fmt, fmt0}){
  const [monthly,setMonthly]=useState(Math.max(0,Math.min(3000,Math.round((defMonthly!=null?defMonthly:500)/50)*50)));
  const [rate,setRate]=useState("7");
  const [years,setYears]=useState("20");
  const calc=useMemo(function(){
    const P=monthly;
    const ann=parseFloat(String(rate).replace(',','.'))||0;
    const Y=Math.max(1,Math.min(50,parseInt(years)||1));
    const init=invested||0;
    const serie=function(a){ const r=a/100/12, out=[]; for(let yy=0;yy<=Y;yy++){ const m=yy*12; out.push(init*Math.pow(1+r,m)+(r>0?P*((Math.pow(1+r,m)-1)/r):P*m)); } return out; };
    const mid=serie(ann), opt=serie(ann+2), pes=serie(Math.max(0,ann-2)), ap=[];
    for(let yy=0;yy<=Y;yy++) ap.push(init+P*12*yy);
    return {Y:Y, mid:mid, opt:opt, pes:pes, ap:ap, fv:mid[mid.length-1], aportado:ap[ap.length-1]};
  },[monthly,rate,years,invested]);

  const W=340,H=176, mL=4,mR=46,mT=10,mB=22, N=calc.mid.length, pw=W-mL-mR, ph=H-mT-mB;
  const max=calc.opt[calc.opt.length-1]||1;
  const X=function(i){ return mL+(i/(N-1))*pw; };
  const Yc=function(v){ return mT+ph-(v/max)*ph; };
  const poly=function(arr){ return arr.map(function(v,i){ return X(i)+","+Yc(v); }).join(" "); };
  let bandTop=calc.opt.map(function(v,i){ return X(i)+","+Yc(v); }).join(" L ");
  let bandBot=[]; for(let i=N-1;i>=0;i--) bandBot.push(X(i)+","+Yc(calc.pes[i]));
  const band="M "+bandTop+" L "+bandBot.join(" L ")+" Z";
  const startYear=new Date().getFullYear();
  // La serie y el deslizador conservan EUR; solo la presentación cambia de moneda.
  const kfmt=function(v){ const n=fromEurAmt(v,currency,state), sym=CUR_SYM[currency]||currency; return n==null?"—":n>=1000?(Math.round(n/1000)+"K "+sym):(Math.round(n)+" "+sym); };
  const ticks=[]; for(let i=1;i<=5;i++) ticks.push(max*i/5);
  const xl=[]; const st=4; for(let i=0;i<=st;i++){ const yi=Math.round(calc.Y/st*i); xl.push({i:yi,t:String(startYear+yi)}); }
  const inp={width:"100%",padding:"9px 8px",borderRadius:"10px",border:"1px solid var(--line-soft)",background:"var(--bg)",color:"var(--text)",fontSize:"15px",boxSizing:"border-box",textAlign:"center"};
  const lbl={fontSize:11,color:"var(--muted-2)",fontWeight:700,marginBottom:3,textAlign:"center"};
  const dot=function(c){ return React.createElement("span",{style:{width:9,height:9,borderRadius:2,background:c,display:"inline-block",marginRight:5}}); };

  // El principal conserva totals.invested; sin cambio de destino no se relabelan euros.
  if(invested==null||fxRateOf(currency,state)==null) return React.createElement("div",{className:"hint",role:"status"},"— · "+t("fx_no_rate"));
  return React.createElement("div",null,
    React.createElement("div",{style:{display:"flex",gap:20,marginBottom:10}},
      React.createElement("div",null,
        React.createElement("div",{style:{fontSize:12,color:"var(--muted)"}}, dot("var(--mint)"),t("pj_projvalue")),
        React.createElement("div",{className:"serif num",style:{fontSize:22}}, fmt0(calc.fv))),
      React.createElement("div",null,
        React.createElement("div",{style:{fontSize:12,color:"var(--muted)"}}, dot("#2f6b4a"),t("pj_contrib")),
        React.createElement("div",{className:"serif num",style:{fontSize:22,color:"var(--muted)"}}, fmt0(calc.aportado)))
    ),
    React.createElement("svg",{viewBox:"0 0 "+W+" "+H,style:{width:"100%",height:"auto",display:"block"}},
      ticks.map(function(t,i){ return React.createElement("g",{key:i},
        React.createElement("line",{x1:mL,y1:Yc(t),x2:mL+pw,y2:Yc(t),stroke:"var(--line-soft)",strokeWidth:"1"}),
        React.createElement("text",{x:mL+pw+5,y:Yc(t)+3,fontSize:"9",fill:"var(--muted-2)"}, kfmt(t))); }),
      React.createElement("path",{d:band,fill:"rgba(95,208,138,.13)"}),
      React.createElement("polyline",{points:poly(calc.ap),fill:"none",stroke:"#2f6b4a",strokeWidth:"2"}),
      React.createElement("polyline",{points:poly(calc.mid),fill:"none",stroke:"var(--mint)",strokeWidth:"2.6"}),
      React.createElement("circle",{cx:X(N-1),cy:Yc(calc.fv),r:"3.6",fill:"var(--mint)"}),
      React.createElement("circle",{cx:X(N-1),cy:Yc(calc.aportado),r:"3.6",fill:"#2f6b4a"}),
      xl.map(function(o,i){ return React.createElement("text",{key:i,x:X(o.i),y:H-6,fontSize:"9",fill:"var(--muted-2)",textAnchor:i===0?"start":(i===xl.length-1?"end":"middle")}, o.t); })
    ),
    React.createElement("div",{style:{marginTop:14}},
      React.createElement("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:5}},
        React.createElement("span",{style:{fontSize:13,color:"var(--muted)",fontWeight:600}},t("pj_monthly")),
        React.createElement("span",{className:"num",style:{fontWeight:700,fontSize:17}}, fmt0(monthly))),
      React.createElement("input",{type:"range",min:"0",max:"3000",step:"50",value:monthly,onChange:function(e){ setMonthly(parseInt(e.target.value)); },onTouchStart:function(e){e.stopPropagation();},onTouchMove:function(e){e.stopPropagation();},style:{width:"100%",accentColor:"#5FD08A"}})
    ),
    React.createElement("div",{style:{display:"flex",gap:8,marginTop:12}},
      React.createElement("div",{style:{flex:1}},React.createElement("div",{style:lbl},t("pj_rate")),React.createElement("input",{style:inp,inputMode:"decimal",value:rate,onChange:function(e){setRate(e.target.value);}})),
      React.createElement("div",{style:{flex:1}},React.createElement("div",{style:lbl},t("pj_years")),React.createElement("input",{style:inp,inputMode:"numeric",value:years,onChange:function(e){setYears(e.target.value);}}))
    ),
    React.createElement("div",{style:{display:"flex",justifyContent:"space-between",marginTop:12}},
      React.createElement("span",{style:{fontSize:12,color:"var(--muted)"}},tf("pj_gain",{y:calc.Y})),
      React.createElement("span",{style:{fontSize:14,color:"var(--mint)",fontWeight:700}},"+"+fmt0(calc.fv-calc.aportado))),
    React.createElement("div",{className:"hint",style:{marginTop:8}},tf("pj_hint",{x:fmt0(invested)}))
  );
}
