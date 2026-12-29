/* LA DESPENSA: las dos ardillas que no celebran (28/12/2026). La TRISTE, al tocar «Usarlos» cuando lo guardado no llega a tapar lo
   que te has pasado; la que SE GUARDA LA BELLOTA, una vez por periodo, al pasarte con la despensa vacía. Tiempos y fórmulas, los de
   los dos vídeos aprobados el 23/12/2026: no se tocan a ojo. Ella son posturas ya dibujadas, una cada 1/60 s, en un fichero por
   escena (public/despensa-<escena>.bin) que solo se baja cuando esa escena puede salir, y una vez: ni el service worker ni bundle.zip lo llevan. */
(function(){
  var u=mcDespensa.util, S=u.S, M=u.M, lim=u.lim, suave=u.suave, sale=u.sale, entre=u.entre, mez=u.mez;
  var css=document.createElement("style");
  css.textContent='.desp-guarda{box-sizing:border-box;overflow:hidden;padding:0;border-top:0;height:0;}'+
    '.desp-guarda>div{height:104px;padding:0 16px;display:flex;align-items:center;}'+
    // Por delante de la cola, que al irse la tapaba en pantallas estrechas. El borde es del color de la franja: solo se nota encima de
    // la cola, y sin él, en los temas oscuros, eran letras claras sobre blanco.
    '.desp-guarda .desp-t{z-index:6;line-height:1.4;white-space:pre-line;--borde:0 0 3px color-mix(in srgb,var(--bellota) 9%,var(--bg-2));text-shadow:var(--borde),var(--borde),var(--borde),var(--borde),var(--borde),var(--borde);}'+
    '.desp-polvo{position:absolute;border-radius:50%;opacity:0;background:radial-gradient(circle,var(--muted) 15%,transparent 68%);}';
  document.head.appendChild(css);

  /* ---- Las posturas. Formato: uint32 con lo que mide la cabecera, la cabecera JSON y las webp seguidas. `img` es [x,y,ancho,alto,desde,
     bytes] y `capas` dice qué imagen toca en cada paso (-1, ninguna). Se dibujan unas pocas por delante y se sueltan al pasar:
     todas a la vez son más de 60 MB. */
  var PASO=1000/60, LEJOS=12, paquetes={};
  function dibuja(P,k){
    if(k<0||P.fotos[k]) return;
    var d=P.img[k], f=P.fotos[k]={};
    f.lista=createImageBitmap(new Blob([new Uint8Array(P.buf,P.base+d[4],d[5])],{type:"image/webp"})).then(function(b){ if(P.fotos[k]===f) f.b=b; else b.close(); });
    f.lista.catch(function(){}); // una que no se deja dibujar no para la escena
  }
  function adelanta(P,i){
    // Cuenta como pantalla moviéndose (`mcGestoVivo`): un ensayo de los de abrir la app caía a mitad y la paraba 200 ms con la CPU a ×4.
    _mcGestoMs=performance.now();
    var quiero={}, c, j;
    for(c in P.capas) for(j=i;j<=i+LEJOS&&j<P.capas[c].length;j++) quiero[P.capas[c][j]]=1;
    for(c in P.puesta) quiero[P.puesta[c]]=1;
    for(j in P.fotos) if(!quiero[j]){ if(P.fotos[j].b) P.fotos[j].b.close(); delete P.fotos[j]; }
    for(j in quiero) dibuja(P,+j);
  }
  /* ---- De dónde salen. Con cada versión se volvían a bajar los 1,4 MB, aunque nadie se pasara del límite: van en una caché aparte que se
     llama como su contenido y no como la versión (sw.js la respeta), así que solo se bajan otra vez si cambia el dibujo. La huella
     viaja en este fichero: lo que no case (una página en su lugar, otra versión del dibujo, algo cortado) no se usa ni se guarda. */
  var SELLOS=/*SELLOS*/{}, CAJA="aely-dibujo-", ESPERA=60000; // los pone build-app
  function entero(n,buf){
    return crypto.subtle.digest("SHA-256",buf).then(function(h){
      var s=Array.prototype.map.call(new Uint8Array(h),function(b){ return ("0"+b.toString(16)).slice(-2); }).join("");
      if(s!==SELLOS[n]) throw new Error(n+" no es el dibujo de esta version");
      return buf;
    });
  }
  function pide(url){
    var c=new AbortController(), r=setTimeout(function(){ c.abort(); },ESPERA); // colgada a medias, no se podría volver a pedir
    return fetch(url,{signal:c.signal}).then(function(r){ if(!r.ok) throw new Error(url+" "+r.status); return r.arrayBuffer(); }).finally(function(){ clearTimeout(r); });
  }
  /* En la app instalada el paquete no los trae. La estable los pide a Pages, que deja leerlos desde otra web y está en la CSP. Los de
     una beta aún no están allí: van sueltos en su release, que no lo deja, y por eso se bajan por el lado nativo. */
  function red(n){
    var f="despensa-"+n+".bin", v="?v="+SELLOS[n].slice(0,8), h=_mcNative&&mcChannel()==="beta"&&mcNativeHttp(), pages=function(){ return pide(_mcOtaBASE+f+v).then(function(b){ return entero(n,b); }); };
    if(!_mcNative) return pide(f+v).then(function(b){ return entero(n,b); });
    if(!h) return pages();
    return h.request({url:_mcBetaBASE+f+v,method:"GET",responseType:"arraybuffer",connectTimeout:15000,readTimeout:ESPERA}).then(function(r){
      if(r.status!==200) throw new Error(n+" "+r.status); return entero(n,b64ToBuf(r.data));
    }).catch(pages);
  }
  function trae(n){
    var caja=CAJA+n+"-"+SELLOS[n].slice(0,16), clave=_mcOtaBASE+"despensa-"+n+".bin"; // https también donde la app no lo es: si no, no deja guardar
    // Sin caché (ventana privada, sin sitio) se enseña igual: solo se vuelve a bajar.
    return Promise.resolve().then(function(){ return caches.match(clave,{cacheName:caja}); }).then(function(r){ return r.arrayBuffer(); }).then(function(b){ return entero(n,b); }).catch(function(){
      return red(n).then(function(b){
        Promise.resolve().then(function(){ return caches.open(caja); }).then(function(c){ return c.put(clave,new Response(b.slice(0))); }).then(function(){ return caches.keys(); })
          .then(function(ks){ return Promise.all(ks.map(function(k){ return k!==caja&&k.indexOf(CAJA+n+"-")===0&&caches.delete(k); })); }).catch(function(){});
        return b;
      });
    });
  }
  // Trae la escena y deja dibujado el principio. Si falla, se puede volver a pedir.
  function prepara(n){
    if(typeof createImageBitmap!=="function") return Promise.reject(new Error("sin createImageBitmap"));
    var va=paquetes[n]||(paquetes[n]=trae(n).then(function(buf){
      var largo=new DataView(buf).getUint32(0,true), P=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,largo)));
      P.buf=buf; P.base=4+largo; P.fotos={}; P.puesta={}; return P;
    }));
    return va.then(function(P){
      if(P.sale) return P;
      P.puesta={}; adelanta(P,0);
      return Promise.all(Object.keys(P.fotos).map(function(k){ return P.fotos[k].lista; })).then(function(){ return paquetes[n].lista=P; });
    }).catch(function(e){ if(paquetes[n]===va) delete paquetes[n]; throw e; });
  }
  function lista(n){ return paquetes[n]&&paquetes[n].lista||null; }
  // Suelta lo dibujado; el fichero se queda. Mientras se está enseñando, solo la suelta quien la enseña (`ya`).
  function suelta(n,ya){ var P=lista(n); if(!P||P.sale&&!ya) return; for(var k in P.fotos) if(P.fotos[k].b) P.fotos[k].b.close(); P.fotos={}; P.sale=false; paquetes[n].lista=null; }
  function lienzo(P,en,bx,by){
    var c=P.caja, n=document.createElement("canvas"); n.width=Math.round((c[1]-c[0])*348); n.height=Math.round((c[3]-c[2])*348);
    n.style.cssText="position:absolute;will-change:transform;left:"+(bx+c[0]*S)+"px;top:"+(by+c[2]*S)+"px;width:"+(c[1]-c[0])*S+"px;height:"+(c[3]-c[2])*S+
      "px;transform-origin:"+(S/2-c[0]*S)+"px "+(.9326-c[2])*S+"px";
    en.appendChild(n); return n;
  }
  // Pinta el paso en su lienzo. Si aún no está dibujada, se queda la de antes: nunca un hueco.
  function pinta(P,capa,n,i){
    var k=P.capas[capa][i], f=P.fotos[k], g;
    if(k===P.puesta[capa]||k>=0&&!(f&&f.b)) return;
    g=n.getContext("2d"); g.clearRect(0,0,n.width,n.height); if(k>=0) g.drawImage(f.b,P.img[k][0],P.img[k][1]);
    P.puesta[capa]=k;
  }
  function pasoDe(P,t){ return Math.min(P.mueve.length-1,Math.max(0,Math.round(t/PASO))); }
  function bellota(svg,en,bx,by){
    var n=svg.cloneNode(true); n.style.cssText="position:absolute;inset:auto;overflow:visible;transform-origin:0 0;will-change:transform;left:"+bx+"px;top:"+by+"px;width:"+S+"px;height:"+S+"px"; en.appendChild(n); return n;
  }

  /* ---- LA TRISTE: suelta la bellota hacia la cifra, mira cómo no llega, se gira y se va despacio. `meta`, el centro de la cifra. Aquí
     va todo en el mismo fotograma, sin WAAPI: la postura es un dibujo, y con el resto por su lado la bellota se le iba de la mano. */
  mcDespensa.triste=function(P,capa,svg,bx,by,meta,T,radio){
    P.sale=true;
    var bell=bellota(svg,capa,bx,by), ella=lienzo(P,capa,bx,by);
    var encima=bellota(svg,capa,bx,by), sombra=bell.lastElementChild; encima.lastElementChild.remove(); // la misma, por delante: al soltarla no se mete detrás del hocico
    var mano=function(t){ var h=P.mano[Math.min(P.mano.length-1,pasoDe(P,t))]; return {x:h[0],y:h[1],r:h[2]}; };
    var a=mano(T.suelta), cima=Math.min(a.y,meta.y)-13, h1=a.y-cima, h2=meta.y-cima, qs=1/(1+Math.sqrt(h2/h1));
    return function(t){
        var i=pasoDe(P,t), mv=P.mueve[i], m=new DOMMatrix(), ob=1;
        adelanta(P,i); pinta(P,"ella",ella,i);
        ella.style.transform="translate("+mv[0]+"px,"+(-3*Math.max(0,1-Math.pow((t-2250)/90,2))).toFixed(2)+"px) scale("+Math.pow(mv[1],-.6).toFixed(4)+","+mv[1]+")";
        m=m.translate(-9*suave((t-345)/45)*(1-suave((t-470)/300)),0); // sale hacia fuera, para librar el hocico
        if(t<=T.suelta){ var h=mano(t); m=m.translate(h.x,h.y).rotate(h.r); }
        else{
          var v=(t-T.suelta)/(T.llega-T.suelta), q=v<1?v*(.62+.38*v):v, en=entre(t,T.llega-60,T.llega+60);
          var y=q<qs?cima+h1*Math.pow((q-qs)/qs,2):cima+h2*Math.pow((q-qs)/(1-qs),2);
          m=m.translate(mez(a.x,meta.x,Math.min(q,1.02)),q>1?meta.y+3*lim((q-1)/.15):y).rotate(a.r-(40+a.r)*suave(q)).scale(1-.65*suave(en)); ob=1-suave((en-.4)/.6);
        }
        bell.style.transform=encima.style.transform=m.translate(-M.x,-M.y).toString();
        bell.style.opacity=ob.toFixed(3); encima.style.opacity=(ob*suave((t-T.suelta)/45)).toFixed(3); sombra.style.opacity=(.5*(1-suave((t-300)/90))).toFixed(3);
        // Al irse, el borde de la tarjeta la tapa: antes no, que la cola asoma por fuera.
        capa.style.clipPath=t<2330?"inset(-220px -18px 1px -18px)":"inset(-220px 1px 1px -18px round 0 0 "+radio+"px 0)";
    };
  };

  /* ---- LA QUE SE GUARDA LA BELLOTA: la franja se abre, asoma con ella, la abraza, mira y sale corriendo. La cifra y el anillo no se
     tocan. `o`: {texto, fin}. Se pide con la escena ya lista (`prepara`), o sin ella con las animaciones reducidas. Un toque la
     salta; si Inicio se mueve de sitio (deslizar, cambiar de pestaña) o la app se va al fondo, se corta en ese fotograma. */
  var ALTO=104, G={abre:260,sube:[60,330],texto:[110,250],borra:[2020,2160],cierra:[2060,2420],salta:180};
  // Al arrancar, polvo en los pies: [ms, x, tamaño, deriva, sube]
  var POLVO=[[1255,52,15,-20,5],[1300,46,20,-27,9],[1345,55,17,-24,4],[1395,50,23,-32,10],[1440,62,17,-26,5],[1490,78,15,-22,4]];
  function pasa(v){ v=lim(v)-1; return 1+2.2*v*v*v+1.2*v*v; } // llega, se pasa un poco y vuelve
  mcDespensa.esconde=function(sec,o){
    var card=sec.querySelector(".desp"), quieto=u.quieta(), P=quieto?null:lista("esconde"), viva=true, reloj=0, capa=null, se=null;
    if(!card||!card.animate||!quieto&&!P) return null;
    var franja=document.createElement("div"); franja.className="desp-franja desp-guarda"; franja.setAttribute("role","status"); franja.setAttribute("data-testid","despensa-guarda");
    franja.innerHTML='<div><div class="desp-t"></div></div>'; var dentro=franja.firstChild, frase=dentro.firstChild; frase.textContent=o.texto;
    var z=sec.getBoundingClientRect().width/sec.offsetWidth||1, x0=sec.getBoundingClientRect().left;
    function corta(){
      if(!viva) return; viva=false;
      cancelAnimationFrame(reloj); document.removeEventListener("click",toca,true); document.removeEventListener("visibilitychange",corta);
      if(se) se.cancel(); franja.remove(); if(capa) capa.remove(); if(P) suelta("esconde",true); if(o.fin) o.fin();
    }
    var saltado=0, ahora=0;
    function toca(e){
      // Lo que se toca en la tarjeta es para saltarla; en cualquier otro sitio, el toque hace además lo suyo.
      if(card.contains(e.target)){ e.stopPropagation(); e.preventDefault(); }
      if(quieto||!ahora) corta(); else if(!saltado) saltado=ahora;
    }
    function quieta(){ return Math.abs(sec.getBoundingClientRect().left-x0)<=1; }
    if(P) P.sale=true;
    document.addEventListener("click",toca,true); document.addEventListener("visibilitychange",corta);
    card.appendChild(franja);
    if(quieto){ // Reducir movimiento: la frase y ella con su bellota, quietas; solo aparecen y se van.
      var ard=document.createElement("span"); ard.className="ard"; franja.appendChild(ard); mcDespensa.pinta(ard); franja.style.height=ALTO+"px";
      se=franja.animate([{opacity:0},{opacity:1,offset:.09},{opacity:1,offset:.91},{opacity:0}],{duration:2420,easing:"linear",fill:"both"}); se.onfinish=corta;
      (function mira(){ if(!viva) return; if(!quieta()) return corta(); reloj=requestAnimationFrame(mira); })();
      return {corta:corta};
    }
    var rs=sec.getBoundingClientRect(), rc=card.getBoundingClientRect(), w=rc.width/z, h0=rc.height/z, bx=w-1-6-S, by=h0+ALTO-1-S+6.5, radio=parseFloat(getComputedStyle(card).borderBottomRightRadius)||0;
    capa=document.createElement("div"); capa.setAttribute("aria-hidden","true"); capa.setAttribute("data-despensa","figura");
    capa.style.cssText="position:absolute;z-index:5;pointer-events:none;visibility:hidden;left:"+(rc.left-rs.left)/z+"px;top:"+(rc.top-rs.top)/z+"px;width:"+w+"px;clip-path:inset(-220px 1px 1px -18px round 0 0 "+radio+"px 0)";
    var grupo=document.createElement("div"); grupo.style.cssText="position:absolute;inset:0;will-change:transform"; capa.appendChild(grupo);
    var polvo=POLVO.map(function(p){ var n=document.createElement("i"); n.className="desp-polvo"; n.style.cssText="left:"+(bx+p[1]-p[2]/2)+"px;top:"+(by+.945*S-p[2]*.8)+"px;width:"+p[2]+"px;height:"+p[2]+"px"; grupo.appendChild(n); return n; });
    var molde=document.createElement("span"); molde.innerHTML=u.BELLOTA;
    var ella=lienzo(P,grupo,bx,by), bell=bellota(molde.firstChild,grupo,bx,by), manos=lienzo(P,grupo,bx,by); bell.lastElementChild.remove(); // las manos, por delante de la bellota
    sec.appendChild(capa);
    function pon(t){
      var i=pasoDe(P,t), mv=P.mueve[i], h=P.mano[i], salto=P.salto[i]||0, fuera=saltado?suave((t-saltado)/G.salta):0;
      var ab=sale(t/G.abre,3)*(1-suave(entre(t,G.cierra[0],G.cierra[1])))*(1-fuera), alto=Math.round(ALTO*ab*2)/2, ti=suave(ab/.35);
      var tono=function(q){ return "color-mix(in srgb,var(--bellota) "+(q*ti).toFixed(2)+"%,transparent)"; };
      franja.style.height=alto+"px"; franja.style.background=tono(9); franja.style.boxShadow="inset 0 1px 0 "+tono(30);
      frase.style.opacity=(suave(entre(t,G.texto[0],G.texto[1]))*(1-suave(entre(t,G.borra[0],G.borra[1])))*(1-lim(fuera*2))).toFixed(3);
      frase.style.transform="translateY("+(8*(1-sale(entre(t,G.texto[0],G.texto[1]+80)))).toFixed(2)+"px)";
      capa.style.visibility=t>G.sube[0]&&t<1900?"":"hidden"; capa.style.opacity=(1-lim(fuera*2)).toFixed(3); capa.style.height=(h0+alto)+"px";
      // Asoma desde abajo con la bellota.
      grupo.style.transform="translateY("+(alto-ALTO+122*(1-pasa(entre(t,G.sube[0],G.sube[1])))).toFixed(2)+"px)";
      adelanta(P,i); pinta(P,"ella",ella,i); pinta(P,"manos",manos,i);
      ella.style.transform=manos.style.transform="translate("+mv[0]+"px,"+-salto+"px) scale("+Math.pow(mv[1],-.6).toFixed(4)+","+mv[1]+")";
      bell.style.transform=new DOMMatrix().translate(h[0]+mv[0],h[1]-salto).rotate(h[2]).translate(-M.x,-M.y).toString();
      POLVO.forEach(function(p,k){
        var v=(t-p[0])/380, n=polvo[k]; n.style.opacity=v<=0||v>=1?0:(.5*suave(v/.12)*(1-suave((v-.25)/.75))).toFixed(3);
        n.style.transform="translate("+(p[3]*sale(v,2)).toFixed(2)+"px,"+(-p[4]*sale(v,2)).toFixed(2)+"px) scale("+mez(.45,1.15,sale(v,2)).toFixed(3)+")";
      });
    }
    pon(0);
    reloj=requestAnimationFrame(function(t0){
      (function va(ms){
        if(!viva) return; if(!quieta()) return corta();
        ahora=Math.max(0,ms-t0); if(ahora>=G.cierra[1]||saltado&&ahora>=saltado+G.salta) return corta();
        pon(ahora); reloj=requestAnimationFrame(va);
      })(t0);
    });
    return {corta:corta};
  };
  /* Espera a que Inicio se vea de verdad, sin la carga, una hoja o el tutorial encima y ya parado, y entonces trae la escena `n`: ni el
     arranque ni el gesto de cambiar de pestaña cargan con ella. Con ella lista, y si se sigue viendo, `empieza`. Con el PIN o la huella Inicio
     no está; y a un aviso («Presupuesto del mes agotado») le deja acabar, que sale por el mismo motivo y se pisaban.
     Si no llega o tarda más de `TARDE`, se deja para la próxima vez que se vea Inicio: saltar cuando ya se está a otra cosa sería peor.
     Lo que se quedó bajando se guarda igual. Devuelve cómo dejarlo. */
  var TARDE=8000, AVISOS=".toast,.mode-change-warning,.v4-undo-toast", esperan={};
  mcDespensa.espera=function(sec,n,empieza){
    var card=sec.querySelector(".desp"), reloj=0, viva=true, antes=null, desde=0, delante=false, duerme=false, listo=u.quieta(), fallos=0;
    esperan[n]=(esperan[n]||0)+1;
    function seVe(){
      if(document.hidden||document.getElementById("mc-load")||empieza&&document.querySelector(AVISOS)) return null;
      var r=card.getBoundingClientRect(), x=r.left+r.width/2, en=function(y,q){ var e=document.elementFromPoint(x,y); return !!e&&q.contains(e); };
      // Para empezar tiene que caber también lo que se abre debajo.
      return en(r.top+8,card)&&en(r.bottom-8,card)&&(!empieza||en(r.bottom+ALTO-8,sec.parentNode))?Math.round(r.left)+","+Math.round(r.top):null;
    }
    function mira(){
      var d=seVe(), quieto=d&&d===antes; antes=d;
      if(quieto&&listo){ if(empieza) empieza(); return para(); }
      if(quieto&&!desde&&!duerme){
        desde=performance.now();
        prepara(n).then(function(){
          if(viva&&!duerme) listo=true; else if(viva||!esperan[n]) suelta(n);
          desde=0;
        },function(){ desde=0; if(++fallos>2) duerme=true; }); // sin red: dos intentos más
      }
      if(!listo&&(duerme||desde&&performance.now()-desde>TARDE)){ duerme=true; return; }
      reloj=setTimeout(mira,350);
    }
    // Otra vez delante, tras irse de Inicio o de la app: se vuelve a intentar.
    function otra(){ clearTimeout(reloj); duerme=false; fallos=0; antes=null; if(desde) desde=performance.now(); if(viva&&delante&&!document.hidden) mira(); }
    var ojo=new IntersectionObserver(function(x){ var d=x[x.length-1].isIntersecting; if(d!==delante){ delante=d; otra(); } });
    function para(){ clearTimeout(reloj); ojo.disconnect(); document.removeEventListener("visibilitychange",otra); if(viva) esperan[n]--; viva=false; }
    ojo.observe(card); document.addEventListener("visibilitychange",otra);
    return function(){ var a=viva; para(); if(a||!empieza) suelta(n); };
  };
  mcDespensa.prepara=prepara; mcDespensa.lista=lista; mcDespensa.suelta=suelta;
})();
