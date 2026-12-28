/* La puerta de «Ver cuáles han subido» en la respuesta de en qué se va el dinero. Va dentro de public/chat.js, detrás del chat;
   las cuentas y las hojas, en public/chat-bajas.js. Sin él (o sin el calendario) la respuesta sale igual, sin el botón. */
(function(){
  var antes=MC_CHAT.pregunta("dinero",function(){ return t("ch_q_dinero"); },function(){
    var trae=Promise.all([trozoCarga("calendario-subs.js","CalendarioSubs"),trozoCarga("chat-bajas.js","cbBotones")]).then(function(){ return window.cbBotones(); }).catch(function(){ return []; });
    return Promise.all([antes?antes():null,trae]).then(function(x){
      var r=x[0], b=x[1];
      if(r&&b.length){ if(b[0].puntos) b[0].puntos(r); if(r.tarjeta) r.tarjeta.botones=(r.tarjeta.botones||[]).concat(b); else r.botones=(r.botones||[]).concat(b); }
      return r;
    });
  });
})();
