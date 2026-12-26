/* LOS PASOS PARA CONECTAR CAIXABANK DESDE UN MÓVIL (26/12/2026). Fuera del index porque casi nadie la ve: la puerta
   (`bancoConPasos`, en 08) la pide al tocar «Conectar» o «Renovar» y se pinta en la hoja de siempre (`askConfirm`).
   Los pasos salen de lo medido (Android 17): hacen falta LAS DOS cosas, el ajuste del teléfono y el modo ordenador. Y el modo
   ordenador se guarda por sitio: solo sirve puesto ANTES y en la web del banco. Puesto en Fuvy, o después, la app salta igual. */
// En iPhone no existe ese ajuste, y su menú se dice sin prometerlo: no está probado.
function bancoPasosHoja(ios){
  const h=React.createElement;
  const tarjeta=function(id,dentro){
    return h("section",{key:id,"data-camino":id,style:{border:"1px solid var(--line)",borderRadius:16,padding:"12px 14px",marginTop:10}},
      h("b",{style:{display:"block",fontSize:14,fontWeight:600,color:"var(--text)",marginBottom:4}},t("bkp_"+id)),dentro);
  };
  const p=function(k){ return h("p",{className:"hint",style:{margin:0}},t(k)); };
  const pasos=[1,2,3,4].map(function(n){
    return h("li",{key:n,className:"hint",style:{margin:n>1?"6px 0 0":0,paddingLeft:4}},t("bkp_"+n)); });
  return {title:t("bkp_t"),ok:t("bkp_ok"),cancel:t("bkp_no"),
    sub:h("div",{"data-testid":"banco-pasos"},t("bkp_sub"),
      // Con la hoja más alta que la ventana, el texto asomaba por debajo de los botones pegados.
      h("style",null,".askback:has([data-testid=banco-pasos]) .ask-btns{box-shadow:0 -14px 0 1px var(--surface),0 30px 0 1px var(--surface),0 60px 0 1px var(--surface);}"),
      tarjeta("pc",p("bkp_pc_p")),
      ios?tarjeta("iphone",p("bkp_iphone_p"))
        :[tarjeta("movil",h("ol",{key:"o",style:{margin:0,paddingLeft:18}},pasos)),tarjeta("fin",p("bkp_fin_p"))])};
}
// `sigue` abre el banco: corre al tocar «Abrir el banco», y solo si no se ha cambiado de cartera mientras se leía.
function bancoPasos(yo, sigue){
  const ua=navigator.userAgent;
  yo.fin();
  // Un ordenador entra directo. Con «Sitio para ordenador» puesto en Fuvy, el móvil también dice ser uno.
  if(!/Android|iP/.test(ua)) return sigue();
  askConfirm(bancoPasosHoja(/iP/.test(ua))).then(function(si){ if(si&&yo.suya()) sigue(); });
}
