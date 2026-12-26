/* LA ARDILLA (i312): voltereta de la carga a su botón de Inicio y gestos allí.
   Tiempos y fórmulas, los del vídeo aprobado el 22/12/2026: no se tocan a ojo. Solo `transform` y `opacity`, y cada giro en su pieza: dos animaciones de
   `transform` en el mismo elemento salen del compositor y van a tirones. */
(function(){
  var PI2=Math.PI*2, SALE=.14, VUELA=.46, LLEGA=SALE+VUELA, ACLARA=.1, SITIO=".ardilla", volando=null, retira=null, vivo=null, mov=null;
  function tope(u){ return Math.min(1,Math.max(0,u)); }
  function suave(u){ u=tope(u); return u*u*(3-2*u); }
  function rebote(u,a,f,z){ return u>0?a*Math.exp(-z*PI2*f*u)*Math.sin(PI2*f*u):0; }
  function tramo(t,a,b,sube,baja){ return suave((t-a)/sube)*(1-suave((t-b+baja)/baja)); }
  function guino(t,c){ return 1-.9*tope(1-Math.abs(t-c)/.06); }
  // [segundos, postura en t]: y sube (%), g ladea, e estira, c cola (grados), k ojo abierto, b botón.
  var SALTITO=[1.4,function(t){ var u=(t-.05)/.26, s=t-.31; return {y:-68*tope(u)*(1-tope(u)),
    e:s<0?.1*Math.sin(Math.PI*tope(u)):rebote(s,-.26,3.6,.38),c:rebote(t-.05,15,2.8,.3),b:1+rebote(s,.06,3.4,.35)}; }];
  var POSA=[LLEGA+1.2,function(t){ t-=LLEGA; return {e:rebote(t,-.34,3.2,.34),c:rebote(t,20,2.5,.26),b:1+rebote(t,.17,3,.3)}; }];
  var GESTOS=[
    [1.05,function(t){ return {c:(4.5+8.5*Math.sin(PI2*2.5*t))*tramo(t,0,1.05,.2,.4)}; }],
    [.12,function(t){ return {k:guino(t,.06)}; }],
    [.7,function(t){ return {e:.035*Math.sin(PI2*7*(t-.05))*tramo(t,0,.7,.1,.1)}; }],
    [.95,function(t){ return {g:-9*tramo(t,0,.85,.2,.22),c:8*tramo(t,.07,.95,.22,.3),k:Math.min(guino(t,.3),guino(t,.47))}; }]
  ];
  // Un punto cada 1/60 s, como el vídeo; entre puntos interpola el navegador.
  function anima(el,seg,f,mas){
    for(var p=[],i=0,t=0;;i++){ t=Math.min(i/60,seg); p.push({offset:t/seg,transform:f(t)}); if(t===seg) break; }
    return el.animate(p,Object.assign({duration:seg*1e3},mas));
  }
  function estira(e){ return "scale("+Math.pow(1+e,-.8)+","+(1+e)+")"; }
  function gira(c){ return "rotate("+c+"deg)"; }
  function pieza(ard,n){ return ard.querySelector(".ard-"+n); }
  function matriz(ard,n){ return new DOMMatrix(getComputedStyle(pieza(ard,n)).transform); }
  function corta(as){ as.forEach(function(a){ a.cancel(); }); }
  // En % de `p`: vale con cualquier zoom.
  function hasta(p,q){ p=p.getBoundingClientRect(); q=q.getBoundingClientRect();
    return [100*(q.left-p.left+(q.width-p.width)/2)/p.width,100*(q.top-p.top+(q.height-p.height)/2)/p.height,q.width/p.width]; }
  function quieta(el){ return !el.animate||!document.getAnimations||matchMedia("(prefers-reduced-motion:reduce)").matches||
    document.documentElement.classList.contains("reduce-motion"); }
  function corre(){ return mov&&mov.as[0].playState==="running"; }
  function para(){ if(mov) corta(mov.as); mov=null; }
  // `resto`: la postura en que la pilló el dedo. Se va en 0,2 s, para que el saltito no empiece de un tirón.
  function mueve(boton,m,resto){
    var ard=boton.querySelector(".ard"), hay=m[1](0), as=[], D=m[0];
    var en=function(t){ var p=Object.assign({y:0,g:0,e:0,c:0},m[1](t)), w=1-suave(t/.2);
      if(resto) ["g","e","c"].forEach(function(n){ p[n]+=(resto[n]||0)*w; }); return p; };
    para();
    if("e" in hay||"g" in hay) as.push(anima(pieza(ard,"salto"),D,function(t){ var p=en(t); return "translateY("+p.y+"%) "+gira(p.g)+" "+estira(p.e); }));
    if("c" in hay) as.push(anima(pieza(ard,"cola"),D,function(t){ return gira(en(t).c); }));
    if("k" in hay){
      var base=matriz(ard,"ojo")+" scale(";
      as.push(anima(pieza(ard,"ojo"),D,function(t){ var k=en(t).k; return base+(1.2-.2*k)+","+k+")"; }));
    }
    if("b" in hay){ // El botón rebota y ella, que va dentro, no crece con él (así es en el vídeo).
      var d=hasta(ard,boton);
      as.push(anima(boton,D,function(t){ return "scale("+en(t).b+")"; }),
        anima(ard,D,function(t){ var i=1/en(t).b; return "translate("+d[0]*(1-i)+"%,"+d[1]*(1-i)+"%) scale("+i+")"; }));
    }
    mov={as:as,m:m};
  }
  // La cortina de la carga no la tapa: se está yendo.
  function aLaVista(boton){
    var c=document.body, r=boton.getBoundingClientRect(), v, i;
    // Con el `zoom` de la letra no todos los motores miden en px de pantalla.
    var z=(parseFloat(getComputedStyle(c).zoom)||1)*c.offsetWidth/c.getBoundingClientRect().width;
    r=[r.left*z,r.top*z,r.right*z,r.bottom*z];
    v=document.elementsFromPoint((r[0]+r[2])/2,(r[1]+r[3])/2);
    for(i=0;i<v.length;i++) if(!v[i].closest("#mc-load")) return !document.hidden&&boton.contains(v[i])&&r;
  }
  function entero(boton){ var r=aLaVista(boton); return r&&r[0]>=0&&r[1]>=0&&r[2]<=innerWidth&&r[3]<=innerHeight; }
  // ¿Hay voltereta? La carga lo pregunta también con ella en el aire: si no la hay, no la deja ni aterrizar.
  function puede(boton){ boton=boton||document.querySelector(SITIO); return !!boton&&!quieta(boton)&&!!entero(boton); }
  function vuela(figura,boton){
    if(volando) return volando===figura;
    boton=boton||document.querySelector(SITIO);
    var suya=boton&&boton.querySelector(".ard"), lado=figura&&figura.offsetWidth;
    if(!lado||!suya||!puede(boton)) return false;
    var r=figura.getBoundingClientRect(), k=r.width/lado;
    var calma=function(n,m){ return pieza(figura,n).animate([{transform:String(m)},{transform:"none"}],{duration:SALE*1e3,easing:"ease-out"}); };
    var cuerpo=matriz(figura,"salto"), cola=matriz(figura,"cola").multiply(matriz(figura,"mece"));
    volando=figura; suya.style.opacity=0;
    figura.style.cssText+=";position:fixed;margin:0;z-index:10000;pointer-events:none;left:"+r.left/k+"px;top:"+r.top/k+"px;width:"+lado+"px;height:"+r.height/k+"px";
    document.body.appendChild(figura);
    // Si la cabecera de Inicio aún está entrando (`.rise`), primero acaba: se mide con el botón en su sitio.
    var antes=document.getAnimations().filter(function(n){ var e=n.effect;
      return e.target.contains(boton)&&n.playState==="running"&&e.getComputedTiming().endTime-n.currentTime<2e3; });
    // La carga puede soltarla a medio rebote: lo que le quede se apaga, que quitado de golpe pega un salto.
    corta(figura.getAnimations({subtree:true}));
    calma("mece",cola); if(!cuerpo.isIdentity) antes.push(calma("salto",cuerpo));
    var releva, acaba=retira=function(){ if(volando!==figura) return; volando=null; figura.remove(); suya.style.opacity=""; };
    var sale=function(){
      if(volando!==figura) return;
      if(!puede(boton)){ releva=figura.animate({opacity:[1,0]},{duration:130,fill:"forwards"}); releva.onfinish=releva.oncancel=acaba; return; }
      var d=hasta(figura,suya), h1=1500/lado-Math.min(0,d[1]), h2=h1+d[1], baja=VUELA/(1+Math.sqrt(h1/h2)), g=2*h2/baja/baja, v=Math.sqrt(2*g*h1);
      anima(pieza(figura,"salto"),LLEGA,function(t){ return estira(t<SALE?-.17*suave(t/SALE):.13*(1-suave((t-SALE)/.2))); });
      anima(pieza(figura,"cola"),LLEGA,function(t){ return gira(13*Math.sin(Math.PI*tope((t-SALE)/VUELA))); });
      anima(figura,VUELA,function(u){ var q=u/VUELA;
        return "translate("+d[0]*q+"%,"+(g*u*u/2-v*u)+"%) "+gira(360*suave((q-.06)/.88))+" scale("+(1+(d[2]-1)*suave(q))+")"; },{delay:SALE*1e3,fill:"forwards"});
      // El relevo lo da el compositor, en el mismo fotograma y aunque el hilo principal esté ocupado. Las dos tienen que
      // cambiar de valor: una de 0 a 0 la lleva el hilo, y se veían dos o, con él ocupado, ninguna (22/12).
      releva=figura.animate({opacity:[1,0]},{duration:LLEGA*1e3,easing:"step-end",fill:"forwards"}); releva.onfinish=releva.oncancel=acaba;
      suya.animate({opacity:[0,1]},{duration:LLEGA*1e3,easing:"step-end"}); suya.style.opacity="";
      // En el tema claro vuela oscura y su botón la tiene blanca: cambiada de golpe al llegar parpadea. Una copia blanca de
      // cada pieza se enciende encima al final; la oscura sigue entera debajo, así que nunca se transparenta.
      if(figura.querySelector(".ard-osc")) [".ard-mece img",".ard-cuerpo",".ard-ojo"].forEach(function(s){
        var n=suya.querySelector(s).cloneNode(); figura.querySelector(s).after(n);
        n.animate({opacity:[0,1]},{duration:ACLARA*1e3,delay:(LLEGA-ACLARA)*1e3,fill:"both"}); });
      mueve(boton,POSA);
    };
    if(antes.length) Promise.all(antes.map(function(n){ return n.finished; })).then(sale,sale); else sale();
    return true;
  }
  function vive(boton){
    if(vivo&&vivo.b===boton) return vivo.fin;
    if(vivo) vivo.fin();
    var reloj=0, toque=-1e4, yo={b:boton}, visto, libre, io, mo, n;
    var arma=function(ms){ clearTimeout(reloj); reloj=libre?setTimeout(gesto,ms||15e3+5e3*Math.random()):0; };
    var mira=function(){
      libre=visto&&!quieta(boton)&&aLaVista(boton);
      if(!libre||!reloj) arma();
      // Tras el velo de una hoja se la ve: el saltito acaba. Si no se ve, se corta.
      if(!visto||document.hidden||getComputedStyle(boton).visibility==="hidden") para();
    };
    var gesto=function(){
      var falta=toque+1e4-performance.now(); reloj=0; mira();
      if(falta>0) arma(falta); else if(libre&&!corre()) mueve(boton,GESTOS[Math.floor(Math.random()*4)]);
    };
    var toca=function(e){
      toque=performance.now();
      if(e.type!=="pointerdown"||volando||!libre) return;
      var va=corre(), gestea=va&&GESTOS.indexOf(mov.m)>=0;
      if(gestea||(boton.contains(e.target)&&!(va&&mov.m===SALTITO))) mueve(boton,SALTITO,va?mov.m[1](mov.as[0].currentTime/1000):null);
    };
    var oye=function(que){ [["pointerdown",toca],["touchend",toca],["visibilitychange",mira]].forEach(function(o){
      window[que+"EventListener"](o[0],o[1],{passive:true,capture:true}); }); };
    oye("add");
    io=new IntersectionObserver(function(e){ visto=e[e.length-1].intersectionRatio>=.95; mira(); },{threshold:[0,.95]}); io.observe(boton);
    // Aparcar Inicio o abrir una hoja solo se nota en las clases de sus padres o en los hijos de body. Ahí no se mide: obligaría
    // a colocar la página entera antes de pintar lo que se acaba de tocar (a CPU x6, 90 ms en vez de 15; 22/12/2026). Se
    // vuelve a observar el botón e `io` avisa cuando ya está todo colocado. Deslizando de pestaña, al asentar: medir en el
    // segundo fotograma del arrastre lo atrasaba (27/12/2026), y al quitarle a <html> la clase vuelve a pasar por aquí.
    mo=new MutationObserver(function(){ if(document.documentElement.classList.contains("scroll-host-swipe")) return; io.unobserve(boton); io.observe(boton); });
    for(n=boton.parentNode;n&&n.classList;n=n.parentNode) mo.observe(n,{attributes:true,attributeFilter:["class"],childList:n===document.body});
    yo.fin=function(){
      if(vivo!==yo) return; vivo=null; libre=false; arma(); io.disconnect(); mo.disconnect(); oye("remove"); para();
    };
    vivo=yo; return yo.fin;
  }
  // Para el tope de la carga: si el vuelo no acaba, ella aparece en su botón y no se queda por el camino.
  function suelta(){ if(volando) retira(); }
  window.mcArdilla={puede:puede,vuela:vuela,vive:vive,suelta:suelta};
  dispatchEvent(new Event("mc-ardilla"));
})();
