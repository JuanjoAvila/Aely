/* LAS CIFRAS DEL CHAT. Funciones puras: preguntan a las MISMAS funciones que pintan Inicio, Gastos y Plan. Aquí no se calcula ningún
   importe por otro camino; si una pantalla cambia su cuenta, el chat cambia con ella. */
var chatCifras={
  /* La tarjeta del límite de Inicio (Dashboard, 03). `queda` y `pasado` son su cifra; `dia`, lo que da al día (redondeado hacia abajo
     en la moneda que se ve, como `cycleDailyMoney`). Sin límite es no tener ninguno puesto, como en Inicio: si está todo apartado, el
     límite que queda es 0 y se dice (24/12/2026: el chat negaba el límite a quien se había pasado). */
  llego:function(state,ms){
    var bud=dashboardBudgetStats(state), lim=bud.budget!=null?bud.budget:(state.budget||0), gastado=Math.max(0,bud.against);
    var queda=bud.remaining!=null?bud.remaining:lim-gastado, tm=cycleTiming(bud,ms), ritmo=cyclePaceState(gastado,lim,tm.elapsed,tm.days);
    var hay=lim>0&&cycleDailyMoney(queda,tm.left)!=null;
    return {limite:state.budget>0?lim:null,queda:queda,pasado:ritmo.excess,ritmo:ritmo.id,ciclo:!!bud.cycle,quedan:tm.left,dia:hay?Math.floor(queda*DISP.k/tm.left)/DISP.k:null};
  },
  /* Lo pendiente de Recibos (`planChargesMonth`, el mismo que lee Inicio) de hoy a dentro de seis días. Lo atrasado y lo que no tiene
     día se cuentan aparte: decir que se cobra esta semana sería inventárselo. */
  semana:function(state,ms){
    var d=madridYmdParts(ms==null?Date.now():ms), y=d.y, m=d.m, hoy=d.d, dias=new Date(y,m,0).getDate(), fin=new Date(y,m-1,hoy+6);
    var este=planChargesMonth(state,m,y,hoy).pendingBills, lista=[], tarde=0, sinDia=0;
    // `en`: cuántos días faltan.
    var fila=function(x,mes){ return {id:x.id,dia:x.day,mes:mes,en:x.day-hoy+(mes===m?0:dias),nombre:x.name,importe:Math.abs(x.amount),
      // Un recibo variable va con «≈», como su fila de Recibos.
      aprox:(state.fixed||[]).some(function(e){ return "fixed_"+e.id===x.id&&!!e.variable; })}; };
    este.forEach(function(x){ if(x.overdue||x.day!=null&&x.day<hoy) tarde++; else if(x.day==null) sinDia++; else if(x.day<=hoy+6) lista.push(fila(x,m)); });
    if(hoy+6>dias){
      var sm=m%12+1;
      planChargesMonth(state,sm,m===12?y+1:y,0).pendingBills.forEach(function(x){ if(x.day!=null&&x.day<=hoy+6-dias) lista.push(fila(x,sm)); });
    }
    var hay=(state.fixed||[]).length||(state.debts||[]).some(debtActive)||(state.oneoffs||[]).length;
    return {lista:lista,total:hay?lista.reduce(function(a,x){ return a+Math.round(x.importe*100); },0)/100:null,tarde:tarde,sinDia:sinDia,desde:hoy,hasta:fin.getDate(),y:y,m:m};
  },
  // Las categorías de un mes, agrupadas por la que se ve, como «Categorías» de Gastos.
  mes:function(state,ym){
    var c={};
    categorySpentByMonth(state,null,null,gastosMesVentana(ym)).forEach(function(r){ var k=catOf(r.id).id; c[k]=+((c[k]||0)+r.spent).toFixed(2); });
    return c;
  },
  /* En qué se va más el dinero (del último mes cerrado o, si no hay, de este), y detrás lo que más ha subido entre dos meses
     enteros. Si el mes en curso ya supera al último cerrado en esa categoría, se dice (`cursoPasa`). Las barras resaltan el pico
     real (`sel`), no un mes más bajo que los de al lado. Si solo hay importes en otra moneda sin cambio conocido (`sinCambio`),
     no se inventa nada (`id: null`, cifra «—»). */
  gasto:function(state,ms){
    var hoy=madridYmdParts(ms==null?Date.now():ms), yms=[hoy.ym], i, k, sube=null, subeEmp=[];
    while(yms.length<(hoy.m>2?hoy.m:6)) yms.unshift(gastosYmPrev(yms[0]));
    var pri=Infinity, ult=null, sinCambio=0;
    (state.bankTx||[]).forEach(function(x){
      if(x&&x.origCur&&!x.amount&&!(x.origAmount<0)) sinCambio++;
    });
    (state.expenses||[]).forEach(function(e){
      if(!e) return;
      if(e.origCur&&!(e.amount>0)&&!(e.origAmount<0)&&expenseCountsBudget(e,state)){ sinCambio++; return; }
      var x=dateMs(e.date), ym;
      if(!(e.amount>0)||!(x<pri||ult==null||x>ult.x)||!expenseCountsBudget(e,state)) return;
      if(x<pri) pri=x;
      ym=madridYmdParts(x).ym;
      if(ym<=hoy.ym&&(!ult||x>ult.x)) ult={x:x,ym:ym};
    });
    var ini=isFinite(pri)?madridYmdParts(pri):null, meses=yms.map(function(ym){ return ini&&ym>=ini.ym?chatCifras.mes(state,ym):null; });
    var cerrados=yms.map(function(x,n){ return n; }).filter(function(n){ return ini&&n<yms.length-1&&(yms[n]>ini.ym||yms[n]===ini.ym&&ini.d<=3); });
    var de=cerrados[0], a=cerrados[cerrados.length-1];
    if(cerrados.length>1) for(k in meses[a]){
      var x=Math.round(meses[a][k]*100)-Math.round((meses[de][k]||0)*100);
      if(x>0){
        if(!sube||x>sube.x){ sube={x:x,id:k}; subeEmp=[k]; }
        else if(x===sube.x) subeEmp.push(k);
      }
    }
    if(subeEmp.length>1){ subeEmp.sort(); sube.id=subeEmp[0]; }
    // En qué se va más: del último mes cerrado o, si no hay, de este.
    var en=cerrados.length?a:yms.length-1, top=null, topC=0, empate=[], mira=function(){
      top=null; topC=0; empate=[];
      for(k in meses[en]||{}){
        var c=Math.round((meses[en][k]||0)*100);
        if(c>0){
          if(c>topC){ topC=c; empate=[k]; }
          else if(c===topC) empate.push(k);
        }
      }
      if(empate.length){ empate.sort(); top=empate[0]; }
    };
    mira();
    var ultimo=!top&&!!ult;
    if(!top&&ult){
      en=yms.indexOf(ult.ym);
      if(en<0){ en=0; yms=[ult.ym]; meses=[chatCifras.mes(state,ult.ym)]; cerrados=[]; }
      mira();
    }
    var id=top, vals=id==null?[]:meses.map(function(c){ return c?(c[id]||0):null; });
    var curso=yms.indexOf(hoy.ym);
    var cursoPasa=id!=null&&cerrados.length>0&&en===a&&curso>=0&&vals[curso]!=null&&Math.round(vals[curso]*100)>Math.round((vals[a]||0)*100)?vals[curso]:null;
    // Barra resaltada: el pico real de la gráfica (en empate, el más reciente), nunca un valle entre dos mayores.
    var sel=en, picoC=-1;
    for(i=0;i<vals.length;i++){
      if(vals[i]==null) continue;
      var vc=Math.round(vals[i]*100);
      if(i===curso?vc>picoC:vc>=picoC){ picoC=vc; sel=i; }
    }
    return {id:id,empate:empate.length>1?empate:null,sube:sube?sube.x/100:null,subeId:sube?sube.id:null,subeEmpate:subeEmp.length>1?subeEmp:null,
      cursoPasa:cursoPasa,sinCambio:sinCambio,comparados:cerrados.length>1,ultimo:ultimo,medias:ini&&ini.d>3?ini.ym:null,yms:yms,de:cerrados.length>1?de:null,en:en,sel:sel,hoy:hoy,vals:vals};
  },
  /* Cuánto se eriza la cola con la barra `i`: 0 en la más baja y 1 en la más alta, como en la maqueta. Con valor/máximo el mes más barato
     salía ya a dos tercios. Los meses vacíos (null) no cuentan, ni `curso`, el mes sin acabar: el
     día 2 casi no lleva gasto, sería el mínimo y erizaría al más barato de verdad. */
  cola:function(vals,i,curso){
    var hay=vals.filter(function(v,n){ return v!=null&&n!==curso; }), min=Math.min.apply(null,hay), max=Math.max.apply(null,hay);
    return vals[i]==null||!hay.length||max===min?0:Math.max(0,Math.min(1,(vals[i]-min)/(max-min)));
  }
};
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
/* EL CHAT DE LA ARDILLA. Va aparte del index: se pide al tocarla y, si no llega, se abre la hoja de ayuda de siempre (16-help-assistant).
   CONTRATO: lo que puede usar quien monte algo encima es `window.MC_CHAT` y nada más.
   · pregunta(id, texto, fn): un botón para preguntar. `texto()` la da en el idioma de ahora; `fn()` devuelve una respuesta o su promesa.
     Repetir un id lo sustituye en su sitio y devuelve la `fn` de antes: así se amplía una respuesta sin tocar este fichero.
   · di(respuesta): contesta en el hilo; con el chat cerrado no hace nada y devuelve false. respuesta = {yo, estado, frase, sigue, tarjeta, luego, botones, chips, gesto}.
     estado: la línea bajo «Pregúntame». frase: texto, o trozos con lo que va en negrita: ["Gastas ", {b:"26 €"}]. sigue: otra frase, en su bocadillo; luego: lo mismo, tras la tarjeta.
     yo: lo que ha elegido, en su burbuja. chips = [{texto, fn}]: qué contestar; mientras sea lo último dicho, salen en vez de las preguntas.
   · tarjeta = {titulo, lado, cifra, sub, bien, barras, lista, nota, pie, extra, iconos, botones}. `cifra` va en euros (null sale «—» y `sub` dice por qué).
     barras = {vals, letras, sel, marcas, curso, al(i)}; con `curso` (el mes sin acabar, o -1) la cola se eriza con lo gastado; `al(i)` devuelve {lado, cifra, sub, bien, voz} del mes que toca el dedo.
     Con `hasta`, las de antes de la elegida van con ella; con `fijo`, ya no se elige. extra(i): un adorno de React dentro de la tarjeta.
     lista = [{dia, mes, nombre, sub, importe, aprox}], importes en euros (`aprox` pone «≈»; `mes` es la línea bajo el día). El que oculta los importes es el chat: no los formatees antes.
     iconos: elementos de React, juntos a la izquierda, con el título grande y la nota al lado; así solo lleva `titulo`, `nota` y `botones`.
     nota: la letra pequeña del final. pie = {texto, ojo}: otra frase tras ella; con `ojo`, en su línea y resaltada.
   · botones = [{texto, fn, principal}]: al tocar, `fn()` puede devolver otra respuesta; si no, se repinta (pudo cambiar su tarjeta). Los de la tarjeta van dentro; los otros, debajo.
   · hoja(elemento, alto, escena): hoja encima con la ardilla asomada. `elemento`: uno de React o `function(cierra)` que lo devuelve; `alto`: tope en px.
     Devuelve {cierra}. Atrás, tirar, la X y el velo la cierran solos y vuelve al chat.
     escena = {en, llega(ella, capa)}: en vez de asomarse va entera a ese sitio de la hoja (un selector) y avisa al llegar.
   · cierra(): fuera el chat, con la hoja que tenga encima. repinta(estado): vuelve a pintar el hilo, con otra línea de estado si se da.
   · gesto(nombre, x, y): "mira" (hacia ese punto de la pantalla), "piensa", "eriza" (x de 0 a 1), "contenta" o "" (normal).
   · estado(): lo guardado ahora mismo, para calcular. cifras: las cuentas de chat-cifras.js (gasto, llego, semana), puras.
   · fin(): cómo acaba el mes la cuenta de los recibos, con la respuesta de la ayuda ({cue, vars}) y `apartado`,
     lo que falta de recibos si el saldo lo cubre (si no, null). Con el chat cerrado, null. */
(function(){
  var preguntas=[], vista=null;
  function pide(id,texto,fn){
    var p=preguntas.find(function(x){ return x.id===id; }), antes=p&&p.fn;
    if(p){ p.texto=texto; p.fn=fn; } else preguntas.push({id:id,texto:texto,fn:fn});
    if(vista) vista.repinta();
    return antes;
  }
  function manda(que,nada){ return function(a,b,c){ return vista?vista[que](a,b,c):nada; }; }
  window.MC_CHAT={pregunta:pide,di:manda("di",false),hoja:manda("hoja",{cierra:function(){}}),gesto:manda("gesto"),cierra:manda("cierra"),repinta:manda("repinta"),fin:manda("fin",null),
    estado:function(){ return MC_ASIST.st&&MC_ASIST.st.current; },cifras:chatCifras};

  /* Solo `transform` y `opacity`, y los colores del tema. En claro la cabecera va oscura por lo mismo que su círculo de Inicio: ella
     es blanca. En Cyberpunk la menta mezclada con su violeta sale gris: lo que pregunta uno y las barras van en el violeta de la
     maqueta aprobada. */
  var CSS=".v4-sheet.aely-help-sheet.ch-hoja{height:calc((100dvh - var(--safe-top) - 14px) / var(--zoom,1));max-height:calc((100dvh - var(--safe-top) - 14px) / var(--zoom,1));padding:0;}"+
    ".ch-hoja{--ch-yo:color-mix(in srgb,var(--mint) 24%,var(--sur2));--ch-barra:color-mix(in srgb,var(--mint) 26%,var(--sur2));}html[data-theme=cyber] .ch-hoja{--ch-yo:#40287C;--ch-barra:#3A2A68;}"+
    ".aely-help-back.ch-atras::before{background:rgba(5,3,10,.68);}"+
    ".ch-hoja>.v4-sheet-handle{position:absolute;top:10px;left:50%;margin:0 0 0 -20px;z-index:1;}"+
    ".ch-hoja>.aely-help-sheet-h{position:relative;display:block;height:118px;padding:0;border-bottom:1px solid var(--line);container-type:inline-size;}"+
    "html[data-theme=light] .ch-hoja>.aely-help-sheet-h{--text:#F4F4F6;--muted:#B9B9C2;--line-soft:#3A3A42;--sur:#26262C;background:linear-gradient(150deg,#1F1F25,#17171B);color:var(--text);border-radius:26px 26px 0 0;}"+
    ".ch-tit{position:absolute;left:18px;right:146px;bottom:16px;}"+
    ".ch-tit h1{font-size:25px;letter-spacing:-.3px;line-height:1.25;}"+
    ".ch-tit p{margin:2px 0 0;min-height:18px;font-size:13px;line-height:1.35;font-weight:500;color:var(--muted);}"+
    "@container (max-width:330px){.ch-tit h1{font-size:20px;}}"+
    ".ch-hoja .aely-help-x,.ch-panel>.aely-help-x{position:absolute;right:12px;top:14px;z-index:2;}"+
    ".ch-cabina{position:absolute;right:50px;bottom:0;width:98px;height:98px;}"+
    ".ch-ella{position:absolute;left:0;top:0;width:156px;height:156px;transform-origin:0 0;z-index:1;display:block;pointer-events:none;}.ch-ella *{pointer-events:none;}"+
    /* Las capas de lo que se mueve, fijas desde que nace: si nacían con la animación y morían al acabar, en su Android había un cuadro con la
       hoja sin fondo y la ardilla sin cola, y la cola saltaba al menearse (vídeo del 28/12/2026; lo mismo que el velo de .v4-sheet-back). */
    ".ch-ella,.ch-ella .ard-salto,.ch-ella .ard-cola,.ch-ella .ard-ojo,.ch-mira,.ch-sube>.ch-panel{will-change:transform;}.ch-patas i{will-change:transform,opacity;}"+
    // Asomada, solo se ve de los hombros arriba y entre cabeza y cola se veía lo de detrás: la cola se arrima al lomo y es un solo cuerpo.
    // El % es de la caja del hueco, 1,9 veces la ardilla (shell.html): aquí no se le cambia el tamaño, que la cola sale a la mitad.
    ".ch-asomada .ard-hueco{transform:translateX(-9.5%);}"+
    ".ch-ella .ard{width:156px;height:156px;}"+
    ".ch-cab,.ch-cv,.ch-mira{position:absolute;inset:0;width:100%;height:100%;display:block;}.ch-cab{transform-origin:37.1% 49.4%;}.ch-mira{transition:transform .14s ease-out;}"+
    ".ch-pelo{position:absolute;left:46.83%;top:21%;width:31.57%;height:55.29%;}.ch-cv,.ch-pelo{opacity:0;}"+
    ".ch-tira .ch-cv,.ch-pelos .ch-pelo{opacity:1;}.ch-tira .ard-cuerpo,.ch-pelos .ard-mece>img{opacity:0;}"+
    ".ch-feliz{position:absolute;left:22.6%;top:30.4%;width:11.2%;height:6.6%;overflow:visible;opacity:0;transform:rotate(-13.45deg);}.ch-contenta .ch-feliz{opacity:1;}.ch-contenta .ard-ojo{opacity:0;}"+
    ".ch-vuelo{position:absolute;inset:0;z-index:90;pointer-events:none;}.ch-fuera{position:fixed;z-index:12002;}"+
    ".ch-log.aely-help-body{position:relative;display:flex;flex-direction:column;gap:12px;padding:16px 16px 20px;}.ch-log>*{flex:none;margin:0;}.ch-log::before{content:\"\";flex:1 1 0;margin-bottom:-12px;}"+
    ".ch-log.ch-vacia::before{display:none;}.ch-log>.ch-bienv{flex:1 0 auto;display:grid;place-content:center;justify-items:center;gap:4px;text-align:center;padding:12px 0 20px;font-size:15px;font-weight:600;color:var(--muted);}"+
    ".ch-bienv b{font-size:29px;font-weight:560;letter-spacing:-.3px;line-height:1.2;color:var(--text);text-wrap:balance;}"+
    ".ch-dice,.ch-yo,.ch-log .aely-help-answer>.aely-help-phrase{padding:11px 15px;font-size:16px;line-height:1.42;overflow-wrap:anywhere;color:var(--text);}"+
    ".ch-dice,.ch-log .aely-help-answer>.aely-help-phrase{align-self:flex-start;max-width:88%;border:1px solid var(--line);border-radius:18px 18px 18px 6px;background:var(--sur2);font-weight:550;text-wrap:pretty;}"+
    ".ch-yo{align-self:flex-end;max-width:84%;border-radius:18px 18px 6px 18px;background:var(--ch-yo);font-weight:600;}"+
    ".ch-puntos{align-self:flex-start;display:flex;gap:6px;padding:17px 16px;border:1px solid var(--line);border-radius:18px 18px 18px 6px;background:var(--sur2);}"+
    ".ch-puntos i{width:8px;height:8px;border-radius:50%;background:var(--mint);animation:chpunto .72s ease-in-out infinite;}.ch-puntos i:nth-child(2){animation-delay:.12s;}.ch-puntos i:nth-child(3){animation-delay:.24s;}"+
    ".ch-resp{display:flex;flex-direction:column;gap:12px;}.ch-entra{animation:chentra .32s cubic-bezier(.22,.61,.36,1) both;}"+
    ".ch-log>.aely-help-answer{align-self:stretch;}.ch-log .aely-help-answer>.aely-help-phrase{width:fit-content;margin:0;letter-spacing:0;}.ch-log .aely-help-answer>.hint{margin:0 0 6px;}"+
    ".ch-log>.aely-help-topics{gap:8px;}.ch-chip{min-height:46px;padding:10px 16px;border-radius:14px;border:1px solid color-mix(in srgb,var(--mint) 42%,transparent);background:color-mix(in srgb,var(--mint) 9%,transparent);color:var(--mint-hi,var(--mint));font-family:inherit;font-size:15px;font-weight:700;line-height:1.25;text-align:left;cursor:pointer;transition:transform .15s;}"+
    "html[data-theme=light] .ch-chip{color:var(--mint);}.ch-chip:active{transform:scale(.98);}.ch-chip.ch-mas{border-color:var(--line);background:none;color:var(--muted);}"+
    ".ch-tarj{position:relative;padding:16px;border:1px solid var(--line);border-top:2px solid color-mix(in srgb,var(--mint) 55%,var(--line));border-radius:24px;background:linear-gradient(180deg,var(--sur),var(--bg-2));}"+
    ".ch-th{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:0 10px;font-size:14px;font-weight:700;color:var(--muted);}.ch-th b{color:var(--text);font-weight:800;font-size:15px;}.ch-th span{white-space:nowrap;}"+
    ".ch-cifra{font:560 44px/1.08 'Fraunces',Georgia,serif;letter-spacing:-1.3px;margin-top:4px;font-variation-settings:\"opsz\" 40;color:var(--text);white-space:nowrap;}.ch-cifra span{font-size:23px;color:var(--muted);letter-spacing:-.4px;}"+
    ".ch-sub{font-size:14px;font-weight:650;color:var(--tan);line-height:1.4;margin-top:2px;min-height:20px;}.ch-sub.ch-ok{color:var(--mint);}"+
    ".ch-calc{display:flex;align-items:center;gap:5px;font-size:11.5px;color:var(--muted-2);font-weight:550;margin-top:5px;line-height:1.35;}.ch-calc svg{width:11px;height:13px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;}"+
    ".ch-nota{font-size:13px;color:var(--muted);line-height:1.4;margin-top:8px;}.ch-nota .aely-help-phrase{font:inherit;letter-spacing:inherit;}.ch-nota .ch-ojo{display:block;margin-top:6px;font-size:14px;font-weight:650;color:var(--text);}"+
    ".ch-barras{display:flex;align-items:flex-end;height:134px;margin:8px -4px 0;touch-action:pan-y;cursor:pointer;border-radius:12px;user-select:none;-webkit-user-select:none;}"+
    ".ch-bc{flex:1;min-width:0;height:100%;padding:0 2.5px;display:flex;flex-direction:column;justify-content:flex-end;}"+
    ".ch-bc i{display:block;border-radius:6px;background:var(--ch-barra);transform-origin:50% 100%;animation:chcrece .36s cubic-bezier(.22,.61,.36,1) both;}"+
    ".ch-bc b{font-size:11px;font-weight:700;color:var(--muted-2);text-align:center;height:22px;line-height:24px;flex:none;}.ch-bc u{width:6px;height:6px;border-radius:50%;background:var(--tan);margin:0 auto 6px;flex:none;}"+
    ".ch-bc.ch-on i{background:linear-gradient(180deg,var(--mint-hi,var(--mint)),var(--mint));}.ch-bc.ch-on b{color:var(--mint);}.ch-bc.ch-va i{background:var(--mint);}"+
    ".ch-lista{margin-top:10px;}.ch-cargo{display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--line);}.ch-cargo:first-child{border-top:0;}"+
    ".ch-dt{width:44px;text-align:center;flex:none;}.ch-dt b{display:block;font:600 19px/1 'Fraunces',serif;}.ch-dt span{display:block;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:var(--muted-2);font-weight:700;margin-top:3px;}"+
    ".ch-nm{flex:1;min-width:0;font-weight:700;font-size:15px;line-height:1.3;overflow-wrap:anywhere;}.ch-nm span{display:block;font-size:12.5px;color:var(--muted);font-weight:500;margin-top:2px;}.ch-am{font:550 17px 'Fraunces',serif;white-space:nowrap;}"+
    ".ch-aviso{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;}.ch-aviso>div:last-child{flex:1 1 150px;min-width:0;overflow-wrap:anywhere;}.ch-aviso b{display:block;font-size:20px;font-weight:600;line-height:1.2;}.ch-aviso .ch-nota{margin-top:3px;}"+
    ".ch-ics{display:flex;flex:none;}.ch-ics>span{padding:3px;margin:-3px;border-radius:16px;background:var(--sur);}.ch-ics>span+span{margin-left:-11px;}"+
    ".ch-btn{width:100%;min-height:50px;border-radius:14px;font-size:15px;}.ch-tarj .ch-btn{margin-top:14px;}"+
    ".ch-hoja>.aely-help-composer{flex-direction:row;align-items:flex-end;padding:10px 12px calc(10px + var(--safe-bottom));background:var(--bg-2);}.aely-help-back[data-help-kb=\"1\"] .ch-hoja>.aely-help-composer{padding-bottom:10px;}"+
    ".ch-hoja .aely-help-q{flex:1;width:auto;min-width:0;min-height:48px;height:48px;border-radius:14px;padding:12px 14px;line-height:22px;field-sizing:content;}@supports (field-sizing:content){.ch-hoja .aely-help-q{height:auto;}}"+
    ".ch-hoja .aely-help-send{flex:none;width:auto;height:48px;border-radius:14px;padding:0 16px;font-size:15px;}"+
    ".ch-encima::before{background:rgba(5,3,10,.68);}.v4-sheet.ch-sube{position:relative;display:block;overflow:visible;max-height:none;background:none;border:0;padding:0;box-shadow:none;}"+
    ".ch-asoma{position:absolute;right:26px;bottom:100%;width:126px;height:84px;}.ch-patas{position:absolute;right:0;top:0;width:100%;height:0;pointer-events:none;z-index:2;}"+
    ".ch-patas i{position:absolute;top:-6px;width:17px;height:12px;border-radius:9px 9px 8px 8px;background:linear-gradient(180deg,#fff,#E4E5EA);box-shadow:0 2px 3px rgba(0,0,0,.28);transform:translateY(-3px);opacity:0;transition:transform .18s,opacity .12s;}"+
    ".ch-patas i:nth-child(1){right:115px;}.ch-patas i:nth-child(2){right:90px;}.ch-patas.ch-on i{transform:none;opacity:1;}"+
    ".ch-panel{position:relative;z-index:1;display:flex;flex-direction:column;overflow:hidden;background:var(--bg-2);border:1px solid var(--line);border-bottom:0;border-radius:26px 26px 0 0;box-shadow:0 -8px 28px rgba(0,0,0,.28);padding-top:12px;}"+
    ".ch-panel>.v4-sheet-body{padding:10px 18px calc(18px + var(--safe-bottom));overscroll-behavior:none;scrollbar-width:none;}.ch-panel>.v4-sheet-body::-webkit-scrollbar{display:none;}"+
    "@keyframes chpunto{0%,60%,100%{transform:none;opacity:.45}30%{transform:translateY(-5px);opacity:1}}@keyframes chentra{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}@keyframes chcrece{from{transform:scaleY(.04)}to{transform:none}}"+
    "html.reduce-motion :is(.ch-entra,.ch-puntos i,.ch-bc i){animation:none;}@media (prefers-reduced-motion:reduce){:is(.ch-entra,.ch-puntos i,.ch-bc i){animation:none;}}";
  var estilo=document.createElement("style"); estilo.textContent=CSS; document.head.appendChild(estilo);

  var h=React.createElement;
  // Sin tildes ni signos: «en que se me va el dinero» escrito a mano es la misma pregunta que el botón.
  function llano(s){ return String(s||"").normalize("NFD").replace(/[^a-zA-Z0-9 ]/g,"").replace(/\s+/g," ").trim().toLowerCase(); }
  function frase(f){ return Array.isArray(f)?f.map(function(x,i){ return x&&x.b!=null?h("b",{key:i},x.b):x; }):f; }
  function cifra(n){
    if(n==null) return "—";
    var p=eurParts(n);
    return [p.sign+p.ent,h("span",{key:"d"},(DISP.oculto?"":p.sep+p.dec)+"\u00a0"+p.sym)];
  }

  function Barras(p){
    var b=p.b, n=b.vals.length, ref=React.useRef(null), dedo=React.useRef(false);
    var tope=Math.max.apply(null,b.vals.map(function(v){ return v||0; }).concat(1e-9));
    // Con los importes ocultos la altura también los contaría: todas iguales.
    var parte=function(i){ return DISP.oculto?.5:Math.max(0,b.vals[i]||0)/tope; };
    var va=function(e){
      var r=ref.current.getBoundingClientRect(), i=Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left)/r.width*n)));
      if(p.ella){ p.ella.mira(e.clientX,e.clientY); if(!DISP.oculto&&b.curso!=null) p.ella.eriza(chatCifras.cola(b.vals,i,b.curso)); }
      if(i!==p.sel) p.pon(i);
    };
    var fin=function(){ if(!dedo.current) return; dedo.current=false; if(p.ella) p.ella.suelta(); };
    var info=b.al?b.al(p.sel)||{}:{};
    return h("div",{ref:ref,className:"ch-barras",role:"slider",tabIndex:0,"aria-label":p.nombre,"aria-valuemin":1,"aria-valuemax":n,"aria-valuenow":p.sel+1,
      "aria-valuetext":info.voz||[info.lado,info.cifra==null?"—":eur(info.cifra),info.sub].filter(Boolean).join(", "),
      onPointerDown:function(e){ dedo.current=true; try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(x){} va(e); },
      onPointerMove:function(e){ if(dedo.current) va(e); },onPointerUp:fin,onPointerCancel:fin,
      onKeyDown:function(e){ var d={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key]; if(!d) return; e.preventDefault(); p.pon(Math.max(0,Math.min(n-1,p.sel+d))); }},
      b.vals.map(function(v,i){
        return h("div",{key:i,className:"ch-bc"+(i===p.sel?" ch-on":b.hasta&&i<p.sel?" ch-va":"")},(b.marcas||[]).indexOf(i)>=0&&h("u"),
          h("i",{style:{height:(v==null?3:Math.max(6,parte(i)*((b.marcas||[]).length?100:108)))+"px",animationDelay:i*18+"ms"}}),h("b",null,b.letras[i]));
      }));
  }
  function Botones(p){
    return (p.lista||[]).map(function(b,i){
      return h("button",{key:i,type:"button",className:"btn ch-btn "+(b.principal?"btn-primary":"btn-ghost"),onClick:function(){ p.toca(b); }},b.texto);
    });
  }
  function Tarjeta(p){
    var c=p.c, b=c.barras, s=React.useState(b?(b.sel!=null?b.sel:b.vals.length-1):0), al=b&&b.al&&b.al(s[0]), d=al?Object.assign({},c,al):c;
    if(c.iconos) return h("div",{className:"ch-tarj"},
      h("div",{className:"ch-aviso"},h("div",{className:"ch-ics","aria-hidden":"true"},c.iconos.map(function(x,i){ return h("span",{key:i},x); })),
        h("div",null,h("b",{className:"serif"},c.titulo),c.nota&&h("div",{className:"ch-nota"},c.nota))),
      h(Botones,{lista:c.botones,toca:p.toca}));
    return h("div",{className:"ch-tarj"},
      h("div",{className:"ch-th"},h("b",null,c.titulo),d.lado&&h("span",null,d.lado)),
      d.cifra!==undefined&&h("div",{className:"ch-cifra"},cifra(d.cifra)),
      d.sub&&h("div",{className:"ch-sub"+(d.bien?" ch-ok":"")},d.sub),
      h("div",{className:"ch-calc"},h("svg",{viewBox:"0 0 11 13","aria-hidden":"true"},h("rect",{x:1,y:1,width:9,height:11,rx:2}),h("path",{d:"M4.4 9.8h2.2"})),t("ch_calc")),
      c.extra&&c.extra(s[0]),b&&h(Barras,{b:b,sel:s[0],pon:function(i){ if(!b.fijo) s[1](i); },ella:p.ella,nombre:c.titulo}),
      c.lista&&c.lista.length>0&&h("div",{className:"ch-lista"},c.lista.map(function(x,i){
        return h("div",{key:i,className:"ch-cargo"},h("div",{className:"ch-dt"},h("b",null,x.dia==null?"—":x.dia),x.mes&&h("span",null,x.mes)),
          h("div",{className:"ch-nm"},x.nombre,x.sub&&h("span",null,x.sub)),h("div",{className:"ch-am"},x.importe==null?"—":(x.aprox?"≈ ":"")+eur(x.importe)));
      })),
      (c.nota||c.pie)&&h("div",{className:"ch-nota"},c.nota,c.nota&&c.pie&&" ",c.pie&&h("span",{className:"aely-help-phrase"+(c.pie.ojo?" ch-ojo":"")},c.pie.texto)),
      h(Botones,{lista:c.botones,toca:p.toca}));
  }

  // La hoja de encima: ella sube a asomarse por el borde y, al cerrar, vuelve a la cabecera.
  function Encima(p){
    var swipe=useSheetSwipe(true,p.fuera), atras=React.useRef(null), asoma=React.useRef(null), panel=React.useRef(null), s=React.useState(false), nace=React.useRef(Date.now()), en=p.o.escena;
    var cierra=function(){ swipe.close(p.fuera); };
    p.o.cierra=cierra;
    useBackClose(true,cierra);
    React.useLayoutEffect(function(){
      var ella=p.ella(), ido=false, antes=document.activeElement;
      var baja=function(){ if(ido) return; ido=true; s[1](false); p.vuelve(); };
      // Las patas se agarran al borde a la vez que ella asoma, y se sueltan a la vez que se agacha (`baja`).
      if(ella&&en) ella.ve({e:panel.current.querySelector(en.en),a:156,x:0,y:0,hoja:swipe.sheetRef.current},p.capa(),function(){ if(!ido) en.llega(ella,p.capa()); });
      else if(ella) ella.cambia({e:asoma.current,a:126,x:0,y:14,asoma:true},function(){ if(!ido) s[1](true); });
      var ojo=new MutationObserver(function(){ if(atras.current&&atras.current.classList.contains("v4-sheet-out")) baja(); });
      ojo.observe(atras.current,{attributes:true,attributeFilter:["class"]});
      var x=panel.current.querySelector(".aely-help-x"); if(x) x.focus({preventScroll:true});
      // Delante de los de la hoja del chat: Escape y Tab son de esta.
      var tecla=function(e){
        if(document.documentElement.classList.contains("ask-open")||e.key!=="Escape"&&e.key!=="Tab") return;
        e.stopImmediatePropagation();
        if(e.key==="Escape"){ e.preventDefault(); cierra(); } else if(!mcTabTrap(e,panel.current)) e.preventDefault();
      };
      document.addEventListener("keydown",tecla,true);
      return function(){ ojo.disconnect(); document.removeEventListener("keydown",tecla,true); baja(); if(ella) ella.ya(); if(antes&&antes.focus) antes.focus({preventScroll:true}); };
    },[]);
    return h("div",{ref:atras,className:"v4-sheet-back ch-encima",
      // El segundo toque de un doble toque cae ya en el velo: la hoja se iba nada más salir.
      onClick:function(e){ e.stopPropagation(); if(Date.now()-nace.current>400) cierra(); }},
      h("div",Object.assign({className:"v4-sheet ch-sube",ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
        h("div",{ref:asoma,className:"ch-asoma","aria-hidden":"true"}),
        h("div",{className:"ch-patas"+(s[0]?" ch-on":""),"aria-hidden":"true"},h("i"),h("i")),
        h("div",{ref:panel,className:"ch-panel",role:"dialog","aria-modal":"true",style:{maxHeight:"min("+(p.o.alto||640)+"px,calc((100dvh - var(--safe-top)) / var(--zoom,1) - 110px))"}},
          h("div",{className:"v4-sheet-handle"}),
          h("button",{type:"button",className:"aely-help-x","aria-label":t("au_close"),onClick:cierra},"✕"),
          h("div",{className:"v4-sheet-body"},typeof p.o.que==="function"?p.o.que(cierra):p.o.que))));
  }

  /* La hoja del chat. Lo que contesta la ayuda de siempre (órdenes, temas, permiso de la IA) lo sigue llevando HelpAssistant y llega
     ya pintado en `p.respuesta`; aquí solo se le da sitio en el hilo. hilo: {yo}, {r}: respuesta, {viva}: la de la ayuda, {viejo}. */
  window.ChatArdilla=function(p){
    var hl=React.useState([]), hilo=hl[0], setHilo=hl[1], pen=React.useState(false), piensa=pen[0], es=React.useState(""), mt=React.useState(false), rp=React.useState(0), en=React.useState(null);
    var atras=React.useRef(null), cabina=React.useRef(null), capa=React.useRef(null), log=React.useRef(null), ella=React.useRef(null), turno=React.useRef(0), nid=React.useRef(0), hecha=React.useRef(""), sobre=React.useRef(null);
    var pp=React.useRef(p); pp.current=p;
    var sitio=function(){ return {e:cabina.current,a:98,x:0,y:6.6}; };
    var mete=function(){
      var nuevos=[].slice.call(arguments), a=pp.current.answer;
      setHilo(function(v){
        // Solo hay una respuesta viva de la ayuda: al preguntar otra cosa, la de antes se queda en su frase.
        return v.map(function(x){ return x.viva?(a?{id:x.id,viejo:a.phrase}:null):x; }).filter(Boolean).concat(nuevos.map(function(x){ return Object.assign({id:++nid.current},x); }));
      });
    };
    var di=function(r){
      if(!r||!(r.frase||r.sigue||r.tarjeta||r.botones)) return false;
      var yo=r.yo?[{yo:r.yo}]:[];
      pp.current.corta(); turno.current++; pen[1](false); mete.apply(null,yo.concat({r:r})); es[1](r.estado||""); mt[1](false);
      if(ella.current) ella.current.gesto(r.gesto||"");
      return true;
    };
    // `fn` puede tardar o fallar: los puntos salen mientras tanto y el fallo se dice, no se queda pensando.
    var espera=function(fn,ms){
      var yo=++turno.current;
      pen[1](true); es[1](t("ch_mirando")); if(ella.current) ella.current.gesto("piensa");
      Promise.all([Promise.resolve().then(fn),new Promise(function(ok){ setTimeout(ok,ms); })]).then(function(x){ return x[0]; },function(){ return {frase:t("ch_falla")}; }).then(function(r){
        if(yo!==turno.current||!vista) return;
        if(!di(r)){ pen[1](false); es[1](""); if(ella.current) ella.current.gesto(""); }
      });
    };
    var responde=function(q){ p.corta(); mete({yo:q.texto()}); hecha.current=q.id; espera(q.fn,mcReduced()?200:760); };
    var toca=function(b){
      var r=b.fn&&b.fn();
      if(r&&typeof r.then==="function") espera(function(){ return r; },300); else if(r&&typeof r==="object") di(r); else rp[1](function(n){ return n+1; });
    };
    var envia=function(e){
      if(e) e.preventDefault();
      // Enviar vacía la casilla, así que el botón no se apaga con ella: tocarlo sin texto lleva a escribir.
      var texto=p.question.trim(); if(p.busy) return;
      if(!texto){ var q0=document.getElementById("help-question"); if(q0) q0.focus(); return; }
      var q=preguntas.find(function(x){ return llano(x.texto())===llano(texto); });
      if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
      p.setQuestion("");
      if(q) return responde(q);
      turno.current++; pen[1](false); es[1](""); mt[1](false); hecha.current="";
      if(ella.current) ella.current.gesto("");
      mete({yo:texto},{viva:true}); p.corta(); p.send();
    };
    var tema=function(x){
      turno.current++; hecha.current=""; mt[1](false);
      mete({yo:t(x.title)},{viva:true}); p.corta(); p.tema(x);
    };
    React.useLayoutEffect(function(){
      var hoja=atras.current.querySelector(".ch-hoja"), el=ella.current=chatElla();
      el.sale(Object.assign(sitio(),{hoja:hoja}),capa.current);
      var ojo=new MutationObserver(function(){ if(atras.current&&atras.current.classList.contains("v4-sheet-out")) el.vuelve(); });
      ojo.observe(atras.current,{attributes:true,attributeFilter:["class"]});
      var esta=vista={repinta:function(e){ if(e!=null) es[1](e); rp[1](function(n){ return n+1; }); },cierra:function(){ pp.current.requestClose(); if(sobre.current&&sobre.current.cierra) sobre.current.cierra(); },di:di,fin:function(){ var s=helpSnapAhora(pp.current.snap); return Object.assign({apartado:s.apartado?s.pendingTotal:null},helpAnswerFromSnap("end_of_month",s)); },gesto:function(a,x,y){ el.gesto(a,x,y); },
        hoja:function(que,alto,escena){ var o=sobre.current={que:que,alto:alto,escena:escena,id:++nid.current}; en[1](o); return {cierra:function(){ if(o.cierra) o.cierra(); }}; }};
      return function(){ if(vista===esta) vista=null; turno.current++; ojo.disconnect(); el.fuera(); ella.current=null; };
    },[]);
    /* El hilo va pegado abajo mientras es corto: al llegar la respuesta, lo que ya estaba subía 466 px de un fotograma a otro
       (barrido del 26/12/2026). La foto se hace al dibujar, con la página aún como estaba: cada cosa se desliza desde donde se
       veía, y lo nuevo viaja con lo que tiene encima. Si lo que cambia es el alto del hilo (el teclado), no se toca.
       Todo sale a la vez y con la misma curva, así que lo que no se pisa al salir no se pisa nunca. Lo que ya estaba debajo de
       algo nuevo no cabe donde estaba («Hecho.» nacía encima de las preguntas, 29/12/2026): entra detrás, apareciendo. */
    var viajes=React.useRef(new WeakMap());
    var foto=function(){ var l=log.current; return l&&{alto:l.clientHeight,y:l.scrollTop,l:[].map.call(l.children,function(x){ return [x,x.offsetTop,x.offsetHeight]; })}; }, antes=foto();
    React.useLayoutEffect(function(){
      var ya=foto(), d=0, fin=-1e9, va=viajes.current;
      if(!antes||antes.alto!==ya.alto||mcReduced()) return;
      var l=ya.l.map(function(a){ var v=antes.l.find(function(b){ return b[0]===a[0]; }); return {el:a[0],y:a[1],alto:a[2],d:v&&v[1]-antes.y-(a[1]-ya.y),igual:v&&v[2]===a[2]}; });
      if(l.length===antes.l.length&&l.every(function(x){ return x.igual&&Math.abs(x.d)<=1; })) return;
      l.forEach(function(x){
        // Lo que le quedaba por andar del viaje anterior, para seguir desde donde se ve.
        var a=va.get(x.el), p=a&&a.v.playState==="running"?a.v.effect.getComputedTiming().progress:null, suyo=x.d==null?null:x.d+(p==null?0:a.d*(1-p)), tarde=suyo!=null&&x.y+suyo<fin-1;
        if(suyo!=null&&!tarde) d=suyo;
        fin=x.y+x.alto+d;
        if(a){ a.v.cancel(); va.delete(x.el); }
        if(!x.el.animate) return;
        var como={duration:320,easing:"cubic-bezier(.22,.61,.36,1)"};
        if(tarde) x.el.animate([{opacity:0},{opacity:1}],como);
        if(Math.abs(d)>1) va.set(x.el,{d:d,v:x.el.animate([{transform:"translateY("+d+"px)"},{transform:"none"}],Object.assign({composite:"add"},como))});
      });
    });
    // Lo último que ha preguntado, arriba; lo que le contesta, debajo. El final, por las cajas: lo que aún viaja alarga scrollHeight.
    React.useEffect(function(){
      var l=log.current, yos=l.querySelectorAll(".ch-yo"), u=yos[yos.length-1], z=l.lastElementChild;
      if(u) l.scrollTo({top:Math.max(0,Math.min(u.offsetTop-16,z.offsetTop+z.offsetHeight+20-l.clientHeight)),behavior:mcReduced()?"auto":"smooth"});
    },[hilo,piensa,p.answer]);
    var n=hilo.length, ult=n&&hilo[n-1], pensando=piensa||p.busy&&!p.answer, elige=ult&&ult.r&&ult.r.chips;
    var hola=greet();
    return h("div",{ref:atras,className:"v4-sheet-back aely-help-back ch-atras",onClick:p.requestClose,"data-help-kb":p.kb?"1":"0"},
      h("div",Object.assign({className:"v4-sheet aely-help-sheet ch-hoja","data-sheet":"help",role:"dialog","aria-modal":"true","aria-labelledby":"help-title",style:p.sheetStyle,ref:p.sheetRef,inert:en[0]?"":undefined,onClick:function(e){ e.stopPropagation(); }},p.sheetTouch),
        h("div",{className:"v4-sheet-handle"}),
        h("div",{className:"aely-help-sheet-h"},
          h("div",{className:"ch-tit"},h("h1",{id:"help-title",className:"serif"},t("help_title")),h("p",{className:"ch-estado"},es[0]||t("ch_miro"))),
          h("div",{ref:cabina,className:"ch-cabina","aria-hidden":"true"}),
          h("button",{type:"button",className:"aely-help-x","data-act":"back","aria-label":t("au_close"),onClick:p.requestClose},"✕")),
        h("div",{ref:log,className:"aely-help-body v4-sheet-body ch-log"+(n?"":" ch-vacia")},
          n?h("div",{className:"ch-dice"},t("ch_que")):h("div",{className:"aely-help-intro ch-bienv"},h("span",null,hola),h("b",{className:"serif"},t("ch_que"))),
          p.estadoIA,
          hilo.map(function(x){
            if(x.yo) return h("div",{key:x.id,className:"ch-yo ch-entra"},x.yo);
            if(x.viejo) return h("div",{key:x.id,className:"ch-dice"},x.viejo);
            if(x.viva) return p.respuesta&&h(React.Fragment,{key:x.id},p.respuesta);
            return h("div",Object.assign({key:x.id,className:"ch-resp ch-entra"},x===ult&&!piensa?{role:"status","aria-live":"polite"}:null),
              x.r.frase&&h("div",{className:"ch-dice"},frase(x.r.frase)),x.r.sigue&&h("div",{className:"ch-dice"},frase(x.r.sigue)),x.r.tarjeta&&h(Tarjeta,{c:x.r.tarjeta,ella:ella.current,toca:toca}),x.r.luego&&h("div",{className:"ch-dice"},frase(x.r.luego)),h(Botones,{lista:x.r.botones,toca:toca}));
          }),
          pensando&&h("div",{className:"ch-puntos ch-entra","aria-label":t("ch_mirando")},h("i"),h("i"),h("i")),
          p.avisoIA&&h("div",{className:"hint aely-help-remote-note",role:"alert","aria-live":"assertive"},p.avisoIA),
          !pensando&&h("div",{className:"aely-help-topics"},
            mt[0]?p.temas.map(function(x){ return h("button",{key:x.id,type:"button",className:"rchip aely-help-topic",onClick:function(){ tema(x); }},t(x.title)); }):
              elige?elige.map(function(b){ return h("button",{key:b.texto,type:"button",className:"ch-chip",onClick:function(){ toca(b); }},b.texto); }):
              preguntas.filter(function(q){ return q.id!==hecha.current; }).map(function(q){ return h("button",{key:q.id,type:"button",className:"ch-chip","data-pregunta":q.id,onClick:function(){ responde(q); }},q.texto()); })
                .concat(h("button",{key:"mas",type:"button",className:"ch-chip ch-mas",onClick:function(){ mt[1](true); }},t("ch_mas"))))),
        h("form",{className:"aely-help-composer",onSubmit:envia},
          h("textarea",{id:"help-question",className:"v4-bills-search aely-help-q",rows:1,maxLength:600,value:p.question,enterKeyHint:"send",placeholder:t("ch_escribe"),"aria-label":t("help_question"),
            onTouchStart:function(e){ e.stopPropagation(); },onTouchMove:function(e){ e.stopPropagation(); },onChange:function(e){ p.setQuestion(e.target.value); },
            onKeyDown:function(e){ if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing) envia(e); }}),
          h("button",{type:"submit",className:"btn btn-primary aely-help-send",disabled:p.busy},t(p.busy?"help_wait":"help_send")))),
      h("div",{ref:capa,className:"ch-vuelo","aria-hidden":"true"}),
      en[0]&&h(Encima,{key:en[0].id,o:en[0],ella:function(){ return ella.current; },capa:function(){ return capa.current; },fuera:function(){ sobre.current=null; en[1](null); },
        vuelve:function(){ if(ella.current&&cabina.current&&!atras.current.classList.contains("v4-sheet-out")) ella.current.cambia(sitio()); }}));
  };
  function greet(){
    var m=String(window.__mcEmail||"").split("@")[0].replace(/[._]/g," ").trim().split(/\s+/)[0]||"";
    return m?tf("v4_hola",{n:m.charAt(0).toUpperCase()+m.slice(1)}):t("v4_hola_anon");
  }
})();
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
/* La puerta de «Ver cuáles han subido» en la respuesta de en qué se va el dinero. Va dentro de public/chat.js, detrás del chat;
   las cuentas y las hojas, en public/chat-bajas.js. Sin él (o sin el calendario) la respuesta sale igual, sin el botón. */
(function(){
  var antes=MC_CHAT.pregunta("dinero",function(){ return t("ch_q_dinero"); },function(){
    var trae=Promise.all([trozoCarga("calendario-subs.js","CalendarioSubs"),trozoCarga("chat-bajas.js","cbBotones")]).then(function(){ return window.cbBotones(); }).catch(function(){ return []; });
    return Promise.all([antes?antes():null,trae]).then(function(x){
      var r=x[0], b=x[1];
      // `puntos` dice si el botón es de esta tarjeta: `false`, y no se pone.
      if(r) b=b.filter(function(x){ return !x.puntos||x.puntos(r)!==false; });
      if(r&&b.length){ if(r.tarjeta) r.tarjeta.botones=(r.tarjeta.botones||[]).concat(b); else r.botones=(r.botones||[]).concat(b); }
      return r;
    });
  });
})();
