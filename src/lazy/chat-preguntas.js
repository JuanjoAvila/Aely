/* LAS TRES PREGUNTAS DE LA ARDILLA. Aquí solo se les pone palabras a los datos de chat-cifras.js: ningún importe se calcula aquí. */
(function(){
  var C=window.MC_CHAT, nb=function(s){ return String(s).replace(/ /g,"\u00a0"); };
  // Un texto con {x} en negrita: «Sí, si gastas {x} al día».
  function trozos(clave,v,negrita){
    return tf(clave,Object.assign({},v,{x:"\u0001"})).split("\u0001").reduce(function(a,s,i){ return i?a.concat({b:nb(negrita)},s):a.concat(s); },[]);
  }
  function mayus(s){ return s.charAt(0).toUpperCase()+s.slice(1); }
  function mesDe(ym,este){ return monthLong(+ym.slice(5,7)-1)+(ym.slice(0,4)===este?"":" "+ym.slice(0,4)); }

  C.pregunta("dinero",function(){ return t("ch_q_dinero"); },function(){
    var d=C.cifras.gasto(C.estado()||{}), y=d.hoy.ym.slice(0,4);
    if(d.id==null) return {datos:d,estado:"",frase:t("ch_d_vacio"),tarjeta:{titulo:t("ch_d_titulo"),cifra:null,sub:t("ch_d_vacio_sub")}};
    var nombre=catName(d.id), mes=function(i){ return mesDe(d.yms[i],y); }, v0=d.de==null?null:d.vals[d.de], hay=d.vals.filter(function(v){ return v!=null; }).length;
    var al=function(i){
      var v=d.vals[i], curso=d.yms[i]===d.hoy.ym, x=v==null||v0==null?0:Math.round((v-v0)*100)/100;
      return {lado:mes(i),cifra:v,bien:x<=0&&v!=null&&v0!=null&&!curso,
        sub:v==null?t("ch_d_sin"):curso?tf("ch_d_curso",{d:d.hoy.d}):d.ultimo&&i===d.en?t("ch_d_ult"):d.yms[i]===d.medias?t("ch_d_medias"):v0==null||i===d.de?t(d.yms[i].slice(5)==="01"?"ch_d_enero":"ch_d_base"):x?tf(x>0?"ch_d_mas":"ch_d_menos",{x:eur(Math.abs(x)),m:mes(d.de)}):tf("ch_d_igual",{m:mes(d.de)})};
    };
    var uno=al(d.en);
    return {datos:d,gesto:"",
      estado:d.sube!=null?tf("ch_d_est_sube",{c:nombre}):d.ultimo?"":d.comparados?t("ch_d_est_nada"):t("ch_d_est_pronto"),
      frase:d.sube!=null?trozos("ch_d_sube",{c:nombre,de:mes(d.de),en:mes(d.en)},eur(d.sube)):trozos(d.ultimo?"ch_d_ultimo":d.comparados?"ch_d_nada":"ch_d_pronto",{c:nombre,de:d.de==null?"":mes(d.de),en:mes(d.en)},eur(d.vals[d.en])),
      tarjeta:Object.assign({titulo:nombre},hay>1?{barras:{vals:d.vals,letras:d.yms.map(function(ym){ return monthLong(+ym.slice(5,7)-1).charAt(0).toUpperCase(); }),sel:d.en,curso:d.yms.indexOf(d.hoy.ym),al:al}}:{lado:uno.lado,cifra:uno.cifra,sub:uno.sub})};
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
    // El mismo día del que salen las cuentas, que es el del aparato como en Recibos, no el de Madrid.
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
