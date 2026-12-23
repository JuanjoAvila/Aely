/* Sonda del recorrido nativo (solo CI, job «recorrido»: el workflow la pega en el index.html de
   ios/App/App/public tras `cap sync`, así que nunca llega al .ipa). Existe porque en el simulador
   la app se quedaba atenuada tras abrir Ajustes y en WebKit de escritorio no (04/12/2026): el
   estado del velo del perfil solo se puede leer DENTRO de la WebView nativa, y XCUITest no ejecuta
   JS. Lo publica como etiqueta de accesibilidad de un elemento invisible («SONDA …»), que el
   recorrido lee y vuelca en las líneas MEDIDA. */
(function(){
  var t0=Date.now(), log=[], ev={ts:0,te:0,tc:0,vis:0,tr:0};
  function ms(){ return Date.now()-t0; }
  function apunta(s){ log.push(ms()+":"+s); if(log.length>8) log.shift(); }
  ["touchstart","touchend","touchcancel"].forEach(function(n){
    document.addEventListener(n,function(){ ev[n==="touchstart"?"ts":n==="touchend"?"te":"tc"]++; },{capture:true,passive:true});
  });
  document.addEventListener("visibilitychange",function(){ ev.vis++; apunta("vis="+document.visibilityState); });
  var visto=null, sonda=null;
  function vigila(d){
    if(d===visto) return; visto=d;
    d.addEventListener("transitionend",function(e){ ev.tr++; apunta("trend "+e.propertyName); });
    new MutationObserver(function(){ apunta("cls="+d.className.replace("profile-dim-layer","").trim()+" st="+(d.getAttribute("style")||"")); })
      .observe(d,{attributes:true,attributeFilter:["class","style"]});
  }
  function pinta(){
    if(!document.body) return;
    if(!sonda){
      sonda=document.createElement("div");
      sonda.setAttribute("role","img");
      sonda.style.cssText="position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);";
      document.body.appendChild(sonda);
    }
    var d=document.querySelector(".profile-dim-layer"), r="sin capa";
    if(d){
      vigila(d);
      var cs=getComputedStyle(d);
      r="cls="+d.className+" st="+(d.getAttribute("style")||"-")+" op="+cs.opacity+" vis="+cs.visibility+" disp="+cs.display+
        " bf="+(cs.webkitBackdropFilter||cs.backdropFilter||"-")+" anim="+(d.getAnimations?d.getAnimations().length:"?");
    }
    var sh=document.querySelector(".app-shell");
    sonda.setAttribute("aria-label","SONDA "+r+" | html="+document.documentElement.className+" shell="+(sh?sh.className:"-")+
      " | ev ts="+ev.ts+" te="+ev.te+" tc="+ev.tc+" vis="+ev.vis+" tr="+ev.tr+" | log "+log.join(" ; "));
  }
  setInterval(pinta,250);
})();
/* Diagnóstico del teclado de Apuntar (23/12/2026): en la 4.26.328 el recorrido tecleó 42 y se apuntaron
   2 €. Anota qué recibe la página en cada toque y el importe que queda, en una etiqueta «TECLAS …». */
(function(){
  var t0=Date.now(), log=[], el=null, antes=Date.now();
  function cta(){ var b=document.querySelectorAll(".v4-cta"), r=[]; for(var i=0;i<b.length;i++) if(b[i].getClientRects().length) r.push(b[i].textContent.trim()); return r.join("/")||"-"; }
  function apunta(s){ log.push((Date.now()-t0)+":"+s); if(log.length>40) log.shift(); }
  ["touchstart","touchend","touchcancel","pointercancel","click"].forEach(function(n){
    document.addEventListener(n,function(e){
      var b=e.target&&e.target.closest&&e.target.closest("button"), k=document.querySelector(".v4-keys");
      var p=e.changedTouches?e.changedTouches[0]:e;
      apunta(n+" ["+(b?(b.getAttribute("aria-label")||b.textContent).trim().slice(0,20):(e.target&&e.target.className)||"?")+"] "+Math.round(p.clientX||0)+","+Math.round(p.clientY||0)+" teclas="+(k?Math.round(k.getBoundingClientRect().top):"-"));
      if(n==="click") setTimeout(function(){ apunta("queda "+cta()); },60);
    },{capture:true,passive:true});
  });
  var hubo=false;
  setInterval(function(){
    var a=Date.now(); if(a-antes>400) apunta("PARON "+(a-antes)+"ms"); antes=a;
    var k=!!document.querySelector(".v4-keys"); if(k!==hubo){ hubo=k; apunta(k?"teclado montado":"teclado fuera"); }
    if(!document.body) return;
    if(!el){ el=document.createElement("div"); el.setAttribute("role","img"); el.style.cssText="position:fixed;left:0;top:2px;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);"; document.body.appendChild(el); }
    el.setAttribute("aria-label","TECLAS cta="+cta()+" | "+log.join(" ; "));
  },100);
})();
