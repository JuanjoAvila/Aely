/* LOS PASOS PARA CONECTAR CAIXABANK O IMAGIN DESDE UN MÓVIL (26/12/2026). Fuera del index porque casi nadie la ve: la puerta
   (`bancoConPasos`, en 08) la pide al tocar «Conectar» o «Renovar» y se pinta en la hoja de siempre (`askConfirm`). */
// El menú del navegador, a trazos: los tres puntos y la casilla que hay que marcar. Sin copiar su aspecto ni su logo.
function BancoPasosMenu(){
  const h=React.createElement, linea=function(y,a){ return h("rect",{key:y,x:112,y:y,width:a,height:5,rx:2.5,fill:"var(--muted-2)",opacity:.45}); };
  return h("svg",{viewBox:"0 0 240 112","aria-hidden":"true",style:{display:"block",width:"100%",maxWidth:260,margin:"0 auto 10px"}},
    h("rect",{x:1,y:1,width:238,height:110,rx:14,fill:"var(--bg-2)",stroke:"var(--line)"}),
    h("rect",{x:14,y:12,width:186,height:18,rx:9,fill:"var(--surface-2)"}),
    [15,21,27].map(function(y){ return h("circle",{key:y,cx:221,cy:y,r:2.2,fill:"var(--mint)"}); }),
    h("circle",{cx:221,cy:21,r:13,fill:"none",stroke:"var(--mint)",strokeWidth:1.5}),
    h("rect",{x:98,y:40,width:132,height:64,rx:10,fill:"var(--surface)",stroke:"var(--line)"}),
    linea(49,64), linea(93,48),
    h("rect",{x:103,y:61,width:122,height:25,rx:7,fill:"var(--mint)",opacity:.16}),
    h("text",{x:110,y:77,fill:"var(--text)",fontSize:9.5,textLength:t("bkp_menu").length>22?88:undefined,lengthAdjust:"spacingAndGlyphs"},t("bkp_menu")),
    h("rect",{x:206,y:67,width:13,height:13,rx:3.5,fill:"var(--mint)"}),
    h("path",{d:"M209 73.5l2.6 2.7 4.6-5.2",fill:"none",stroke:"var(--on-mint)",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round"}));
}
// `banco`: el nombre como lo ve la gente. En iPhone va primero el ordenador, y su menú se dice sin prometerlo: no está probado.
function bancoPasosHoja(banco, ios){
  const h=React.createElement, x={b:banco};
  const tarjeta=function(id,titulo,dentro){
    return h("section",{key:id,"data-camino":id,style:{border:"1px solid var(--line)",borderRadius:16,padding:"12px 14px",marginBottom:10}},
      h("b",{style:{display:"block",fontSize:14,fontWeight:600,marginBottom:8}},titulo),dentro);
  };
  const p=function(s){ return h("p",{className:"hint",style:{margin:0}},s); };
  const pasos=[1,2,3].map(function(n){
    return h("li",{key:n,className:"hint",style:{margin:n>1?"6px 0 0":0,paddingLeft:4}},tf("bkp_"+n,x)); });
  const movil=ios?tarjeta("movil",t("bkp_iphone"),p(tf("bkp_iphone_p",x)))
    :tarjeta("movil",t("bkp_movil"),h(React.Fragment,null,h(BancoPasosMenu),h("ol",{style:{margin:0,paddingLeft:18}},pasos)));
  const pc=tarjeta("ordenador",t("bkp_pc"),p(t("bkp_pc_p")));
  return {title:tf("bkp_t",x),sub:tf("bkp_sub",x),ok:t("bkp_ok"),cancel:t("bkp_no"),
    nodo:h("div",{"data-testid":"banco-pasos"},ios?[pc,movil]:[movil,pc])};
}
