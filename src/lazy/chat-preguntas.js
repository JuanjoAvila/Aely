/* LAS TRES PREGUNTAS DE LA ARDILLA. Aquí solo se les pone palabras a los datos de chat-cifras.js: ningún importe se calcula aquí. */
(function(){
  var C=window.MC_CHAT, nb=function(s){ return String(s).replace(/ /g,"\u00a0"); };
  // Un texto con {x} en negrita: «Sí, si gastas {x} al día».
  function trozos(clave,v,negrita){
    return tf(clave,Object.assign({},v,{x:"\u0001"})).split("\u0001").reduce(function(a,s,i){ return i?a.concat({b:nb(negrita)},s):a.concat(s); },[]);
  }
  function mayus(s){ return s.charAt(0).toUpperCase()+s.slice(1); }
  function mesDe(ym,este){ return monthLong(+ym.slice(5,7)-1)+(ym.slice(0,4)===este?"":" "+ym.slice(0,4)); }

  // Textos propios de «¿En qué se me va el dinero?» en es/en/ca: viven aquí aparte para no engordar el index.
  var TXT={
    es:{
      y:" y ",
      est:"Donde más se te va: {c}",
      est_emp:"Empate: {c}",
      top:"En {en}, donde más se te va: {c}, {x}.",
      top_hoy:"En {en}, donde más llevas: {c}, {x}.",
      top_emp:"En {en}, empate en cabeza: {c}, {x} cada una.",
      top_ult:"Tu último mes con gastos es {en}: lo que más, {c}, {x}.",
      top_ult_emp:"Tu último mes con gastos es {en}: empate entre {c}, {x} cada una.",
      curso:"En {m} ya llevas {x}.",
      sube:"Lo que más sube: {c} (+{x} desde {de}).",
      sube_misma:"También es lo que más sube: +{x} desde {de}.",
      nada:"Nada ha subido desde {de}.",
      pronto:"Faltan dos meses enteros para ver qué sube.",
      fx:"Hay gastos en otra moneda sin cambio conocido, así que no me invento el importe.",
      fx_sub:"Sin cambio de moneda",
      fx_n1:"1 compra sin cambio de moneda (—).",
      fx_n:"{n} compras sin cambio de moneda (—)."
    },
    en:{
      y:" and ",
      est:"Top spend: {c}",
      est_emp:"Tied: {c}",
      top:"In {en}, your top spend: {c}, {x}.",
      top_hoy:"In {en}, your top spend so far: {c}, {x}.",
      top_emp:"In {en}, tied at the top: {c}, {x} each.",
      top_ult:"Your last month with spending is {en}: top spend, {c}, {x}.",
      top_ult_emp:"Your last month with spending is {en}: tied between {c}, {x} each.",
      curso:"In {m} you're already at {x}.",
      sube:"Biggest rise: {c} (+{x} since {de}).",
      sube_misma:"Also the biggest rise: +{x} since {de}.",
      nada:"Nothing went up since {de}.",
      pronto:"Need two full months to see what went up.",
      fx:"There is spending in another currency without an exchange rate, so I won't guess the amount.",
      fx_sub:"No exchange rate",
      fx_n1:"1 purchase without exchange rate (—).",
      fx_n:"{n} purchases without exchange rate (—)."
    },
    ca:{
      y:" i ",
      est:"On més se te'n va: {c}",
      est_emp:"Empat: {c}",
      top:"On més se te'n va ({en}): {c}, {x}.",
      top_hoy:"On més portes ({en}): {c}, {x}.",
      top_emp:"Empat al capdavant ({en}): {c}, {x} cadascuna.",
      top_ult:"El teu últim mes amb despeses és {en}: el que més, {c}, {x}.",
      top_ult_emp:"El teu últim mes amb despeses és {en}: empat entre {c}, {x} cadascuna.",
      curso:"Aquest {m} ja portes {x}.",
      sube:"El que més puja: {c} (+{x} des de {de}).",
      sube_misma:"També és el que més puja: +{x} des de {de}.",
      nada:"No ha pujat res des de {de}.",
      pronto:"Falten dos mesos sencers per veure què puja.",
      fx:"Hi ha despeses en una altra moneda sense canvi conegut, així que no m'invento l'import.",
      fx_sub:"Sense canvi de moneda",
      fx_n1:"1 compra sense canvi de moneda (—).",
      fx_n:"{n} compres sense canvi de moneda (—)."
    }
  };
  function tx(k,v){
    var d=TXT[typeof CURLANG==="string"&&TXT[CURLANG]?CURLANG:"es"], s=d[k]||TXT.es[k]||k;
    return v?s.replace(/\{(\w+)\}/g,function(_,n){ return v[n]!=null?v[n]:"{"+n+"}"; }):s;
  }
  function trozosTx(k,v,negrita){
    return tx(k,Object.assign({},v,{x:"\u0001"})).split("\u0001").reduce(function(a,s,i){ return i?a.concat({b:nb(negrita)},s):a.concat(s); },[]);
  }
  function une(ids){
    var l=ids.map(catName);
    return l.length>1?l.slice(0,-1).join(", ")+tx("y")+l[l.length-1]:l[0];
  }

  C.pregunta("dinero",function(){ return t("ch_q_dinero"); },function(){
    var d=C.cifras.gasto(C.estado()||{}), y=d.hoy.ym.slice(0,4);
    if(d.id==null){
      if(d.sinCambio) return {datos:d,estado:"",frase:tx("fx"),tarjeta:{titulo:t("ch_d_titulo"),cifra:null,sub:tx("fx_sub")}};
      return {datos:d,estado:"",frase:t("ch_d_vacio"),tarjeta:{titulo:t("ch_d_titulo"),cifra:null,sub:t("ch_d_vacio_sub")}};
    }
    var nombre=d.empate?une(d.empate):catName(d.id), mes=function(i){ return mesDe(d.yms[i],y); }, v0=d.de==null?null:d.vals[d.de], hay=d.vals.filter(function(v){ return v!=null; }).length;
    var al=function(i){
      var v=d.vals[i], curso=d.yms[i]===d.hoy.ym, x=v==null||v0==null?0:Math.round((v-v0)*100)/100;
      return {lado:mes(i),cifra:v,bien:x<=0&&v!=null&&v0!=null&&!curso,
        sub:v==null?t("ch_d_sin"):curso?tf("ch_d_curso",{d:d.hoy.d}):d.ultimo&&i===d.en?t("ch_d_ult"):d.yms[i]===d.medias?t("ch_d_medias"):v0==null||i===d.de?t(d.yms[i].slice(5)==="01"?"ch_d_enero":"ch_d_base"):x?tf(x>0?"ch_d_mas":"ch_d_menos",{x:eur(Math.abs(x)),m:mes(d.de)}):tf("ch_d_igual",{m:mes(d.de)})};
    };
    var enHoy=d.yms[d.en]===d.hoy.ym, claveTop=d.ultimo?(d.empate?"top_ult_emp":"top_ult"):d.empate?"top_emp":enHoy?"top_hoy":"top";
    var partes=trozosTx(claveTop,{c:nombre,en:mes(d.en)},eur(d.vals[d.en]));
    if(d.cursoPasa!=null) partes=partes.concat(" ",trozosTx("curso",{m:mes(d.yms.indexOf(d.hoy.ym))},eur(d.cursoPasa)));
    if(d.sube!=null){
      if(!d.empate&&!d.subeEmpate&&d.subeId===d.id) partes=partes.concat(" ",tx("sube_misma",{x:nb(eur(d.sube)),de:mes(d.de)}));
      else partes=partes.concat(" ",tx("sube",{c:d.subeEmpate?une(d.subeEmpate):catName(d.subeId),x:nb(eur(d.sube)),de:mes(d.de)}));
    }else if(d.comparados) partes=partes.concat(" ",tx("nada",{de:mes(d.de)}));
    else if(!d.ultimo) partes=partes.concat(" ",tx("pronto"));
    var uno=al(d.en), nota=d.sinCambio?tx(d.sinCambio===1?"fx_n1":"fx_n",{n:d.sinCambio}):null;
    return {datos:d,gesto:"",
      estado:d.ultimo?"":tx(d.empate?"est_emp":"est",{c:nombre}),
      frase:partes,
      tarjeta:Object.assign({titulo:catName(d.id),nota:nota},hay>1?{barras:{vals:d.vals,letras:d.yms.map(function(ym){ return monthLong(+ym.slice(5,7)-1).charAt(0).toUpperCase(); }),sel:d.sel,curso:d.yms.indexOf(d.hoy.ym),al:al}}:{lado:uno.lado,cifra:uno.cifra,sub:uno.sub})};
  });

  /* El límite no lo dice todo: con él de sobra, la cuenta de los recibos puede acabar en rojo. Lo que la ayuda ya contestaba a esta
     pregunta va al pie de la tarjeta; si avisa o le falta el saldo, resalta y no se dice «sí» a secas, y los números rojos se dicen arriba. */
  C.pregunta("llego",function(){ return t("ch_q_llego"); },function(){
    var f=C.fin(), hay=!!f&&f.cue!=="help_cue_end_unknown", ojo=hay&&f.cue!=="help_cue_end_ok";
    var r=limite(ojo);
    if(f&&f.apartado&&r.datos.limite!=null) r.tarjeta.nota+=" "+tf("ch_l_apartado",{x:eur(f.apartado)});
    if(hay) r.tarjeta.pie={texto:helpPhrase(f.cue,helpFormatVars(f.vars)),ojo:ojo};
    if(hay&&f.cue==="help_cue_end_warn") r.frase=[].concat(r.frase," "+tf("ch_l_rojo",{bank:f.vars.bank}));
    return r;
  });
  function limite(ojo){
    var s=C.estado()||{}, d=C.cifras.llego(s), hoy=madridYmdParts(Date.now());
    if(d.limite==null) return {datos:d,estado:"",frase:t("ch_l_sin"),tarjeta:{titulo:t("ch_l_titulo"),cifra:null,sub:t("ch_l_sin_sub")}};
    var nota=tf("ch_l_limite",{x:cycleMoney(d.limite)}), dia=function(i){ return new Date(Date.UTC(hoy.y,hoy.m-1,hoy.d+i,12)); };
    if(d.ritmo==="over") return {datos:d,estado:t("ch_l_est_no"),frase:trozos("ch_l_no",{},cycleMoney(d.pasado)),tarjeta:{titulo:t("ch_l_pasado"),lado:t("ch_hoy"),cifra:d.pasado,nota:nota}};
    if(d.dia==null) return {datos:d,estado:"",frase:t(d.limite===0?"ch_l_todo":d.queda>0?"ch_l_acaba":"ch_l_cero"),tarjeta:{titulo:t("ch_l_titulo"),lado:t("ch_hoy"),cifra:d.queda,nota:nota}};
    var red=eur0(d.dia), n=d.quedan, fin=dia(n-1), otro=fin.getUTCMonth()!==hoy.m-1, hasta=fin.getUTCDate()+(otro?" "+monthShort(fin.getUTCMonth()).toLowerCase():"");
    var bien=d.ritmo==="comfort"||d.ritmo==="good"||d.ritmo==="start", llega=bien||d.ritmo==="tight", vals=[], letras=[];
    for(var i=0;i<n;i++){
      vals.push(Math.max(0,(Math.round(d.queda*100)-Math.round(d.dia*100)*i)/100));
      // Con el mes por delante no caben los números de todos los días: uno de cada cinco.
      letras.push(n<=16||i%5===0?String(dia(i).getUTCDate()):"");
    }
    var si=bien; bien=bien&&!ojo;
    return {datos:d,gesto:bien?"contenta":"",estado:si&&ojo?"":t({comfort:"v42_cycle_comfort",good:"v42_cycle_good",start:"v42_cycle_start",tight:"v42_cycle_tight"}[d.ritmo]||"v42_cycle_slow"),
      frase:trozos(llega&&ojo?"ch_l_ojo":bien?"ch_l_si":d.ritmo==="tight"?"ch_l_justo":"ch_l_ritmo",{},red).concat(" "+(n===1?t("ch_l_dia"):tf("ch_l_dias",{n:n}))),
      tarjeta:{titulo:t("ch_l_titulo"),nota:nota,barras:n>1?{vals:vals,letras:letras,sel:0,al:function(i){
        var x=dia(i);
        return {lado:i?x.toLocaleDateString(loc(),{weekday:"long",day:"numeric",timeZone:"UTC"}):t("ch_hoy"),cifra:i?vals[i]:d.queda,bien:bien,sub:i&&i===n-1?t("ch_l_ultimo"):i?tf("ch_l_si_gastas",{x:red}):tf("ch_l_hasta",{x:red,d:hasta})};
      }}:null,lado:t("ch_hoy"),cifra:d.queda,bien:bien,sub:tf("ch_l_hasta",{x:red,d:hasta})}};
  }

  C.pregunta("semana",function(){ return t("ch_q_semana"); },function(){
    var d=C.cifras.semana(C.estado()||{}), n=d.lista.length, nota=[];
    // El mismo día del que salen las cuentas: el de Madrid, que es el de cada cargo.
    var sem=function(i,largo){ return new Date(d.y,d.m-1,d.desde+i,12).toLocaleDateString(loc(),{weekday:largo}).replace(".",""); };
    var fin=sem(6,"long"), num=t("ch_s_num").split(",")[n-2]||n;
    if(d.tarde) nota.push(d.tarde===1?t("ch_s_tarde1"):tf("ch_s_tarde",{n:d.tarde}));
    if(d.sinDia) nota.push(d.sinDia===1?t("ch_s_sindia1"):tf("ch_s_sindia",{n:d.sinDia}));
    if(d.total==null) return {datos:d,estado:"",frase:t("ch_s_sin"),tarjeta:{titulo:t("ch_s_titulo"),cifra:null,sub:t("ch_s_sin_sub")}};
    return {datos:d,estado:n?tf(n===1?"ch_s_est1":"ch_s_est",{n:num,d:fin}):t("ch_s_est0"),
      frase:n?trozos(n===1?"ch_s_uno":"ch_s_van",{n:num,d:fin},eur(d.total)):tf("ch_s_nada",{d:fin}),
      tarjeta:{titulo:t("ch_s_titulo"),lado:tf("ch_s_lado",{a:d.desde,b:d.hasta}),cifra:d.total,nota:nota.join(" ")||null,
        lista:d.lista.map(function(x){ return Object.assign({},x,{mes:sem(x.en,"short"),sub:x.en===0?t("ch_hoy").toLowerCase():x.en===1?t("ch_manana"):tf("ch_s_el",{d:sem(x.en,"long")})}); })}};
  });
})();
