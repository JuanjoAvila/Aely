/* LA ARDILLA DEL CHAT: las mismas capas que la de Inicio (ArdillaBoton), a otro tamaño. Una sola: la del botón se esconde mientras esta
   vuela a la cabecera, y al cerrar vuelve a su círculo. Tiempos y fórmulas, los de la maqueta aprobada el 23/12/2026: no se tocan a ojo.
   Solo `transform` y `opacity`. La cabeza que gira y la cola que se eriza son tiras de cuadros (`ardilla-mira`, `-piensa`, `-pelo` y, al guardar bellotas, `-guarda`) que
   llegan después; sin ellas se quedan las capas de siempre y solo ladea la cabeza y la cola. */
var chatElla=(function(){
  var LADO=156, TIRA={mira:{n:21,cab:-24},piensa:{n:9,cab:7},guarda:{n:13,cab:-15}}, enCasa=null;
  var suave=function(u){ return u*u*(3-2*u); }, entre=function(v,a,b){ return Math.max(a,Math.min(b,v)); };
  // Salto de verdad: sube `p` por encima del punto más alto y cae. `u` de 0 a 1.
  function arco(D,p){ var H=Math.max(0,-D)+p, v=2*H+2*Math.sqrt(H*(H+D)), g=D+v; return function(u){ return -v*u+g*u*u; }; }
  function boton(){
    var b=document.querySelector(".page-live .ardilla"), r=b&&b.getBoundingClientRect();
    return r&&r.width&&r.bottom>0&&r.top<innerHeight&&r.left<innerWidth&&r.right>0?b.querySelector(".ard"):null;
  }
  function nueva(){
    var caja=document.createElement("span"); caja.className="ch-ella"; caja.setAttribute("aria-hidden","true");
    caja.innerHTML='<span class="ard"><span class="ard-salto"><span class="ard-hueco"><span class="ard-cola"><span class="ard-mece"><img alt="" src="ardilla-cola.webp">'+
      '<canvas class="ch-pelo" width="209" height="366"></canvas></span></span></span><img class="ard-cuerpo" alt="" src="ardilla-cuerpo.webp"><canvas class="ch-cv"></canvas>'+
      '<span class="ch-cab"><span class="ch-mira"><i class="ard-ojo"></i><svg class="ch-feliz" viewBox="0 0 22 13"><path d="M2.5 11.5Q11 -3.5 19.5 11.5" fill="none" stroke="#0A0A0C" stroke-width="4.4" stroke-linecap="round"/></svg></span>'+
      '<i class="ard-comp"></i></span></span></span>';
    var q=function(s){ return caja.querySelector(s); }, salto=q(".ard-salto"), cola=q(".ard-cola"), cab=q(".ch-cab"), mirada=q(".ch-mira"), ojo=q(".ard-ojo"), cv=q(".ch-cv"), pelo=q(".ch-pelo");
    var tiras={}, t="mira", p=0, n=0, sig=0, meta=0, e=0, g=0, ne=0, cara="", fc="", fp=-1, vuelo=null, nv=0, relojes={}, viva=true, sitio=null, suya=null;
    cv.width=cv.height=Math.round(LADO*entre(window.devicePixelRatio||1,2,2.4));
    var cx=cv.getContext("2d"), px=pelo.getContext("2d"); cx.imageSmoothingQuality="high";

    function pinta(){
      var T=TIRA[t], i=Math.round(p*(T.n-1)), w=cv.width;
      if(tiras[t]&&fc!==t+i){ fc=t+i; cx.clearRect(0,0,w,w); cx.drawImage(tiras[t],(i%4)*348,(i>>2)*348,348,348,0,0,w,w); }
      cab.style.transform=tiras[t]?"rotate("+(T.cab*p).toFixed(2)+"deg)":"";
    }
    function pintaCola(){
      var i=Math.round(e*5);
      if(tiras.pelo&&fp!==i){ fp=i; px.clearRect(0,0,209,366); px.drawImage(tiras.pelo,i*209,0,209,366,0,0,209,366); }
      cola.style.transform="rotate("+g.toFixed(2)+"deg)";
    }
    function trae(nombre,pone){
      var im=new Image(); im.src="ardilla-"+nombre+".webp";
      im.decode().then(function(){ if(!viva) return; tiras[nombre]=im; pone(); }).catch(function(){});
    }
    trae("mira",function(){ pinta(); caja.classList.add("ch-tira"); });
    trae("piensa",function(){});
    trae("pelo",function(){ pintaCola(); caja.classList.add("ch-pelos"); });

    function hasta(q,ms){
      var id=++n, de=p, t0=performance.now();
      return new Promise(function(ok){
        if(mcReduced()||!ms){ p=q; pinta(); return ok(); }
        var paso=function(){
          if(id!==n||!viva) return ok();
          var u=Math.min(1,(performance.now()-t0)/ms); p=de+(q-de)*suave(u); pinta();
          if(u<1) requestAnimationFrame(paso); else ok();
        };
        paso();
      });
    }
    // De una tira a otra se pasa por el cuadro 0, que es el mismo en todas.
    function pose(cual,q,ms){
      mirada.style.transform="";
      if(t===cual) return hasta(q,ms);
      var id=n+1;
      return (p>.01?hasta(0,Math.min(200,ms*.6)):Promise.resolve()).then(function(){ if(n>id) return; t=cual; return hasta(q,ms); });
    }
    function parpadea(nueva){
      var c=function(){ caja.classList.toggle("ch-contenta",cara==="contenta"); };
      if(nueva!==undefined) cara=nueva;
      if(mcReduced()||!ojo.animate) return c();
      ojo.animate([{transform:"rotate(-13.45deg)"},{transform:"rotate(-13.45deg) scale(1.15,.1)"},{transform:"rotate(-13.45deg)"}],{duration:170,easing:"ease-in-out"});
      setTimeout(c,85);
    }
    function mira(x,y){
      if(mcReduced()) return;
      clearTimeout(relojes.mira);
      var r=caja.getBoundingClientRect(), dx=r.left+r.width*.36-x, dy=y-(r.top+r.height*.42), an=Math.atan2(dy,dx)*180/Math.PI, h=Math.hypot(dx,dy)||1;
      meta=entre(.12+.88*(an-52)/54,.05,1);
      if(sig!==n||!sig){
        if(cara) parpadea("");
        var id=sig=++n, t0=performance.now();
        var paso=function(){
          if(id!==n||!viva) return;
          var ya=performance.now(), k=1-Math.exp(-(ya-t0)/75); t0=ya;
          if(t!=="mira"){ p-=p*Math.min(1,k*1.6); if(p<.04){ p=0; t="mira"; } } else p+=(meta-p)*k;
          // Ya mira donde toca: el siguiente movimiento del dedo la vuelve a poner en marcha.
          if(t==="mira"&&Math.abs(meta-p)<.004){ p=meta; pinta(); sig=0; return; }
          pinta(); requestAnimationFrame(paso);
        };
        paso();
      }
      mirada.style.transform="translate("+(-dx/h*2).toFixed(2)+"%,"+(dy/h*1.8).toFixed(2)+"%)";
    }
    function eriza(v,ms,luego){
      if(mcReduced()) return;
      clearTimeout(relojes.cola); ms=ms||200;
      var va=function(){
        var id=++ne, de=e, g0=g, g1=v>.02||!luego?7-13*v:0, t0=performance.now();
        var paso=function(){
          if(id!==ne||!viva) return;
          var u=Math.min(1,(performance.now()-t0)/ms), k=suave(u); e=de+(v-de)*k; g=g0+(g1-g0)*k; pintaCola();
          if(u<1) requestAnimationFrame(paso);
        };
        paso();
      };
      if(luego) relojes.cola=setTimeout(va,luego); else va();
    }
    // El dedo se ha ido: vuelve a mirar al frente y la cola se alisa.
    function suelta(){ clearTimeout(relojes.mira); relojes.mira=setTimeout(function(){ pose("mira",0,340); },700); eriza(0,900,900); }
    function normal(){ pose(t,0,320); if(cara) parpadea(""); }
    function salta(){
      if(mcReduced()||!salto.animate) return;
      var K=function(y,a,b,o,c){ return {transform:"translateY("+y+"%) scale("+a+","+b+")",offset:o,easing:c||"linear"}; };
      salto.animate([K(0,1,1,0,"ease-out"),K(0,1.07,.91,.14,"cubic-bezier(.2,.7,.4,1)"),K(-19,.97,1.05,.38,"cubic-bezier(.6,0,.8,.4)"),K(0,1.02,.99,.58,"ease-out"),
        K(0,1.07,.92,.68,"ease-in-out"),K(0,.985,1.02,.84,"ease-in-out"),K(0,1,1,1)],{duration:940});
    }
    // Desde donde tiene la cola ahora (`g`, lo que dejó el último gesto): desde el 0 de siempre, el primer cuadro saltaba (vídeo del 28/12/2026).
    function menea(){
      if(cola.animate) cola.animate([0,12,-4,12,-4,9,0].map(function(x){ return {transform:"rotate("+(g+x).toFixed(2)+"deg)",easing:"ease-in-out"}; }),{duration:1250});
    }
    // Quieta entre gesto y gesto: nada en bucle, como en Inicio.
    (function vive(){
      relojes.vida=setTimeout(function(){
        if(!viva) return;
        if(!document.hidden&&!mcReduced()&&!vuelo){ if(Math.random()<.24&&p<.01&&e<.01) menea(); else parpadea(); }
        vive();
      },2600+Math.random()*3200);
    })();

    function tr(x,y,w){ return "translate("+x.toFixed(2)+"px,"+y.toFixed(2)+"px) scale("+(w/LADO).toFixed(4)+")"; }
    // s = {e, a, x, y, hoja}: el sitio, su tamaño, su margen dentro de él y la hoja que lo lleva, si se está moviendo.
    function pon(s){ if(vuelo){ var v=vuelo; vuelo=null; v.cancel(); } nv++; rumbo=null; sitio=s; s.e.appendChild(caja); caja.classList.toggle("ch-asomada",!!s.asoma); caja.style.opacity=""; caja.style.transform=tr(s.x,s.y,s.a); }
    /* Vuela por `capa` hasta el sitio, salga de donde salga. Se mide en proporciones de la propia capa: con el `zoom` de la letra los
       px de `getBoundingClientRect` no son los del CSS. Si la hoja aún está subiendo, se apunta a donde va a quedar. */
    function ve(s,capa,llega){
      var R=capa.getBoundingClientRect(), z=R.width/capa.offsetWidth||1, a=caja.getBoundingClientRect(), b=s.e.getBoundingClientRect(), id=++nv;
      var baja=s.hoja?new DOMMatrix(getComputedStyle(s.hoja).transform).m42*z:0;
      a=[(a.left-R.left)/z,(a.top-R.top)/z,a.width/z]; b=[(b.left-R.left)/z+s.x,(b.top-baja-R.top)/z+s.y,s.a];
      if(mcReduced()||!caja.animate||!a[2]){ pon(s); if(llega) llega(); return; }
      if(vuelo){ var v=vuelo; vuelo=null; v.cancel(); }
      capa.appendChild(caja); sitio=s; rumbo=null; caja.classList.remove("ch-asomada"); caja.style.opacity="";
      var D=b[1]-a[1], X=b[0]-a[0], y=arco(D,14), T=Math.round(Math.min(480,360+.3*Math.hypot(X,D))), K=[], i, u;
      for(i=0;i<=16;i++){ u=i/16; K.push({transform:tr(a[0]+X*u,a[1]+y(u),a[2]+(b[2]-a[2])*u),offset:u}); }
      caja.style.transform=tr(b[0],b[1],b[2]);
      var suyo=vuelo=caja.animate(K,{duration:T,delay:60,fill:"backwards"}), L=290+T;
      var E=function(x,y,ms,c){ return {transform:"scale("+x+","+y+")",offset:Math.min(1,ms/L),easing:c||"ease-in-out"}; };
      salto.animate([E(1,1,0,"ease-out"),E(1.07,.9,60),E(.95,1.06,60+T*.4),E(.98,1.03,60+T*.94,"ease-out"),E(1.09,.9,130+T),E(.985,1.02,210+T),E(1,1,L)],{duration:L});
      suyo.onfinish=function(){ if(id!==nv||vuelo!==suyo) return; vuelo=null; pon(s); if(llega) llega(); };
    }
    /* Entre la cabecera del chat y el borde de la hoja de encima no vuela (vídeo de su móvil, 28/12/2026): cruzando pasaba por encima de lo
       que se lee, caía encima del título y la X, y al meterse en la hoja había un cuadro sin fondo de hoja y sin cola. Se agacha donde está
       y asoma en el otro sitio. En el borde de la hoja se esconde detrás de él (la hoja la tapa); en la cabecera no hay nada delante, así
       que baja un poco y se apaga. Cambia de padre escondida y quieta, y lo que se mueve después arranca dos cuadros más tarde, con todo
       ya pintado: en ese cuadro no nace ni muere ninguna animación (las capas, fijas desde el CSS de chat.js). */
    var rumbo=null;
    function hondo(s){ return s.asoma?{y:s.e.offsetHeight+2+s.a*.14,o:1}:{y:s.y+s.a*.28,o:0}; }
    function cambia(s,llega){
      var de=sitio, ahora=vuelo&&getComputedStyle(caja), id=++nv;
      if(vuelo){ var v=vuelo; vuelo=null; v.cancel(); }
      rumbo=null;
      if(mcReduced()||!caja.animate||!de||!caja.isConnected){ pon(s); if(llega) llega(); return; }
      rumbo={s:s,llega:llega};
      var a=hondo(de), b=hondo(s);
      caja.style.opacity=String(a.o); caja.style.transform=tr(de.x,a.y,de.a);
      var abajo=vuelo=caja.animate([{transform:ahora?ahora.transform:tr(de.x,de.y,de.a),opacity:ahora?ahora.opacity:1,easing:"cubic-bezier(.55,0,.8,.3)"},{transform:tr(de.x,a.y,de.a),opacity:a.o}],{duration:190});
      abajo.onfinish=function(){
        if(id!==nv||vuelo!==abajo) return;
        vuelo=null; caja.style.opacity="0"; s.e.appendChild(caja); sitio=s; caja.classList.toggle("ch-asomada",!!s.asoma); caja.style.transform=tr(s.x,b.y,s.a);
        requestAnimationFrame(function(){
          if(id!==nv||!viva) return;
          caja.style.opacity=String(b.o);
          requestAnimationFrame(function(){
            if(id!==nv||!viva) return;
            rumbo=null; caja.style.opacity=""; caja.style.transform=tr(s.x,s.y,s.a);
            var arriba=vuelo=caja.animate([{transform:tr(s.x,b.y,s.a),opacity:b.o,easing:"cubic-bezier(.22,.61,.36,1)"},{transform:tr(s.x,s.y,s.a),opacity:1}],{duration:320});
            arriba.onfinish=function(){ if(vuelo===arriba) vuelo=null; };
            if(llega) llega();
          });
        });
      };
    }
    // Su sitio se va a desmontar a mitad de camino: llega ya, sin animación, para no irse con él.
    function ya(){ var r=rumbo; if(!r) return; pon(r.s); if(r.llega) r.llega(); }
    // Nace encima de la de Inicio, y esa se esconde. Si no está a la vista (el chat abierto desde otro sitio), sale ya colocada.
    function sale(s,capa){
      if(enCasa) enCasa();
      suya=boton();
      if(!suya||mcReduced()){ if(suya) suya.style.visibility="hidden"; pon(s); return; }
      var R=capa.getBoundingClientRect(), z=R.width/capa.offsetWidth||1, r=suya.getBoundingClientRect();
      pon({e:capa,a:r.width/z,x:(r.left-R.left)/z,y:(r.top-R.top)/z});
      suya.style.visibility="hidden";
      ve(s,capa);
    }
    function fin(){ viva=false; Object.keys(relojes).forEach(function(k){ clearTimeout(relojes[k]); }); if(vuelo) vuelo.cancel(); vuelo=null; caja.remove(); tiras={}; if(suya) suya.style.visibility=""; suya=null; }
    /* Vuelve a su círculo en una capa de `body`: la hoja se desmonta antes de que llegue. Si en el botón ya no se la ve, se va con la hoja. */
    function vuelve(){
      if(!viva||enCasa) return;
      var b=boton();
      if(!suya||b!==suya||mcReduced()||!caja.isConnected) return;
      var capa=document.createElement("div"); capa.className="ch-vuelo ch-fuera"; document.body.appendChild(capa);
      var acaba=enCasa=function(){ if(enCasa===acaba) enCasa=null; clearTimeout(tope); fin(); capa.remove(); }, tope=setTimeout(acaba,1400), r=b.getBoundingClientRect(), z=capa.getBoundingClientRect().width/capa.offsetWidth||1;
      ve({e:b,a:r.width/z,x:0,y:0},capa,acaba);
    }
    // Se agacha a guardar: `q` de 0 (de pie) a 1. Su tira solo se pide la primera vez; si no llega pronto, se queda de pie.
    var trata=null;
    function guarda(q,ms){
      trata=trata||new Promise(function(ok){ trae("guarda",ok); setTimeout(ok,600); });
      return trata.then(function(){ return tiras.guarda&&viva?pose("guarda",q,ms):undefined; });
    }
    return {caja:caja,pon:pon,ve:ve,cambia:cambia,ya:ya,sale:sale,vuelve:vuelve,mira:mira,suelta:suelta,eriza:eriza,guarda:guarda,menea:menea,
      // La hoja se ha desmontado: si va de camino a casa, acaba sola.
      fuera:function(){ if(!enCasa||!caja.closest(".ch-fuera")) fin(); },
      gesto:function(cual,x,y){
        if(cual==="mira") return mira(x,y);
        if(cual==="eriza") return eriza(x||0);
        if(cual==="piensa"){ if(cara) parpadea(""); pose("piensa",1,240); return; }
        normal(); eriza(0);
        if(cual==="contenta"){ parpadea("contenta"); salta(); }
      }};
  }
  return nueva;
})();
