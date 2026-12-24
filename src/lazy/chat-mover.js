/* QUÉ HACER CON LO QUE SE AHORRA: «A una meta», «A la despensa» o nada. Va detrás de chat-bajas-hoja.js en el mismo fichero publicado.
   Aquí no se mueve dinero de ningún banco: se crea una meta (`metaCrear`, la misma de Plan) o se suma a su límite algo que ya le sobra
   (`usarDespensa`, la misma de Inicio). Nada se guarda hasta tocar el botón, y siempre se puede deshacer. Las cuentas, en céntimos. */
/* La meta que sale de apartar `v` céntimos durante `m` meses. Sin fecha límite: Plan ya dice en qué mes se llega con ese ritmo, y con
   ella diría «vas tarde» al primer mes sin apartar. */
function cmMeta(v,m){ return metaNueva({target:v*m/100,monthly:v/100}); }
/* Deshacer quita esa meta y nada más. Si después se le aportó, se editó o reserva dinero cada mes, ya es suya y se queda: devuelve null. */
function cmQuitaMeta(s,g){
  var x=(s.goals||[]).find(function(o){ return o.id===g.id; });
  if(!x) return s;
  if(["name","emoji","target","saved","deadline","monthly","done"].some(function(k){ return (x[k]||null)!==(g[k]||null); })||metaTieneAportes(s,g.id)||metaTieneRegla(s,g.id)) return null;
  return Object.assign({},s,{goals:s.goals.filter(function(o){ return o.id!==g.id; })});
}
/* Lo que la despensa deja sumar ahora: {o} para `usarDespensa` si caben los `v` céntimos enteros, o {no, x} con el porqué. A medias no:
   lo que se confirma es lo que se hace. */
function cmDespensa(s,v,ms){
  var of=despensaOferta(s,ms);
  if(of){
    var o={n:of.n,inicio:of.inicio,c:v,ms:ms};
    if(despensaMetido(usarDespensa(s,o),o)===v) return {o:o};
  }
  if(of) return {no:"cm_d_poco",x:of.c/100};
  var r=planReparto(s,{nowMs:ms});
  return {no:!r.sinPresupuesto&&r.presupuestoRaw>=0&&r.contra<r.presupuesto?"cm_d_limite":"cm_d_nada"};
}
(function(){
  var css=document.createElement("style");
  css.textContent='.ch-tarj:has(>.cm-monton){container-type:inline-size;}'+
    '.cm-monton{position:absolute;right:14px;top:46px;width:101px;height:64px;pointer-events:none;}'+
    // Con la letra grande no cabe al lado de la cifra: va sobre las barras bajas, que dejan ese sitio libre.
    '@container (max-width:290px){.cm-monton{position:relative;right:auto;top:0;left:4px;height:0;}.cm-monton::after{display:none;}}'+
    '.cm-monton::after{content:"";position:absolute;left:-5px;right:-5px;bottom:-2px;height:2px;border-radius:2px;background:var(--line);}'+
    '.cm-monton img,.cm-bell{position:absolute;left:0;top:0;width:21px;height:29px;}.cm-monton img{opacity:0;}'+
    '.cm{text-align:center;}.cm-escena{position:relative;height:206px;margin:6px 0 0;}'+
    '.cm-suelo{position:absolute;left:0;right:0;bottom:0;height:22px;border-top:1.5px solid var(--line);background:linear-gradient(180deg,color-mix(in srgb,var(--line) 45%,transparent),transparent);}'+
    '.cm-ella{position:absolute;left:50%;margin-left:-10px;bottom:12px;width:156px;height:156px;}'+
    '.cm-tronco{position:absolute;left:50%;margin-left:max(-154px,calc(-50% - 8px));bottom:15px;width:92px;height:92px;transform-origin:50% 100%;}.cm-tronco svg{display:block;width:92px;height:92px;}'+
    '.cm-hueco{position:absolute;left:26px;top:31.5px;width:40px;height:37px;border-radius:50%;overflow:hidden;}.cm-lleno{position:absolute;inset:0;transform:translateY(38px);}.cm-lleno img{position:absolute;left:0;top:0;width:15px;height:21px;}'+
    '.cm h2{font-size:24px;font-weight:560;line-height:1.25;margin:20px 0 0;text-wrap:balance;}.cm p{font-size:15px;font-weight:600;line-height:1.4;margin:4px 0 0;}.cm p+p{font-size:13.5px;font-weight:500;color:var(--muted);}'+
    '.cm .btn{width:100%;min-height:50px;font-size:15px;margin:10px 0 0;}.cm p+.btn{margin-top:14px;}'+
    // El sitio y el pico del globito son los de Inicio; el texto cambia y con Enorme puede no caber en una línea.
    '.globito.cm-globo{max-width:calc(100% - 4px);overflow:hidden;text-overflow:ellipsis;}.globito.cm-globo::before{display:none;}';
  document.head.appendChild(css);
  var h=React.createElement, TRONCO='<svg viewBox="0 0 92 92"><path d="M10 14C8 40 10 62 2 88q-1 3 3 3h82q4 0 3-3C82 62 84 40 82 14z" fill="#7B4A27"/><path d="M58 14h24c2 26 0 48 8 74q1 3-3 3H60c6-24 4-50-2-77z" fill="#5E3719"/><path d="M16 34c1 18 0 32-4 48M74 40c0 16 2 28 5 42" fill="none" stroke="#4A2A12" stroke-width="2" stroke-linecap="round"/><ellipse cx="46" cy="14" rx="36" ry="9.5" fill="#D9A066"/><ellipse cx="46" cy="14" rx="25" ry="6.2" fill="none" stroke="#B57B42" stroke-width="1.6"/><ellipse cx="46" cy="14" rx="13" ry="3.2" fill="none" stroke="#B57B42" stroke-width="1.6"/><ellipse cx="46" cy="49" rx="24" ry="22" fill="#A8683A"/><ellipse cx="46" cy="50" rx="20" ry="18.5" fill="#1B0D06"/></svg>';
  function negrita(s){ return s.split("**").map(function(x,i){ return i%2?{b:x}:x; }); }
  function junta(v,m){ return m===1?tf("cm_en1",{x:eur(v/100)}):tf("cm_en",{n:m,x:eur(v*m/100)}); }
  function doce(){ return Array.from({length:12},function(_,k){ return k; }); }
  // De quién es la cartera que se ve. Se apunta al ofrecer y se mira al guardar: lo elegido en una no se escribe en otra.
  function quien(){ return mcStateKey()+"|"+(mcMiUid?mcDataUidDe(mcMiUid)||"":""); }

  /* El montón: filas de 5, 4 y 3, cada una en los huecos de la de abajo. k-ésima bellota: [x, y, giro]. */
  function pila(k,px,py){ var f=k<5?0:k<9?1:2, i=k-[0,5,9][f]; return [(i+f/2)*px,-f*py,[-9,6,-4,10,-7,5,-10,8,-3,7,-6,4][(f*5+i)%12]]; }
  function Monton(p){
    var ref=React.useRef(null), antes=React.useRef(null);
    React.useLayoutEffect(function(){
      var de=antes.current, n=p.n; antes.current=n;
      [].forEach.call(ref.current.children,function(im,k){
        var q=pila(k,20,17), P=function(x,y,r){ return "translate("+(q[0]+x)+"px,"+(35+q[1]+y)+"px) rotate("+(q[2]+(r||0))+"deg)"; };
        var esta=k<n, estaba=de!=null&&k<de;
        im.style.transform=P(0,0); im.style.opacity=esta?1:0;
        if(esta===estaba||mcReduced()||!im.animate) return;
        im.getAnimations().forEach(function(a){ a.cancel(); });
        if(esta) im.animate([{opacity:0,transform:P(-58,-34,-40)},{opacity:1,transform:P(-50,-28,-30),offset:.14},{opacity:1,transform:P(0,4),offset:.62},{opacity:1,transform:P(0,-3),offset:.78},{opacity:1,transform:P(0,0)}],
          {duration:400,delay:(de==null?260:0)+(k-(de||0))*36,easing:"ease-in-out",fill:"backwards"});
        else im.animate([{opacity:1,transform:P(0,0)},{opacity:0,transform:P(0,12,-14)}],{duration:140,delay:(de-1-k)*16,easing:"ease-in",fill:"backwards"});
      });
    },[p.n]);
    return h("div",{ref:ref,className:"cm-monton","aria-hidden":"true"},doce().map(function(k){ return h("img",{key:k,alt:"",src:"bellota.webp"}); }));
  }

  /* El final: las bellotas saltan de la tarjeta al suelo y ella las guarda una a una en el tronco. Lo guardado ya está guardado cuando
     esto empieza: si se corta a medias no se pierde nada. */
  function escena(raiz,ella,capa,n,vuelan){
    var suelo=raiz.querySelector(".cm-escena"), tronco=raiz.querySelector(".cm-tronco"), lleno=raiz.querySelector(".cm-lleno"), monton=[].slice.call(document.querySelectorAll(".cm-monton")).pop();
    var vivo=function(){ return raiz.isConnected&&suelo.contains(ella.caja); }, pausa=function(ms){ return new Promise(function(ok){ setTimeout(ok,ms); }); };
    var llena=function(u,ms){
      var a=lleno.style.transform||"translateY(38px)", b="translateY("+(38-38*u).toFixed(1)+"px)";
      lleno.style.transform=b; if(ms&&lleno.animate) lleno.animate([{transform:a},{transform:b}],{duration:ms,easing:"ease-out"});
    };
    var acaba=function(){ if(vivo()){ ella.gesto("contenta"); if(!mcReduced()) ella.menea(); } };
    if(!vuelan||mcReduced()||!lleno.animate){ llena(1,0); acaba(); return; }
    var R=capa.getBoundingClientRect(), z=R.width/capa.offsetWidth||1, S=suelo.getBoundingClientRect(), cx=suelo.offsetWidth/2, ex=(S.left-R.left)/z, ey=(S.top-R.top)/z;
    // Sube `p` por encima del punto más alto y cae; de `a` a `b` ([x, y, giro]) en 13 fotogramas.
    var salto=function(im,a,b,ms,delay,p,al){
      var D=b[1]-a[1], H=Math.max(0,-D)+p, v=2*H+2*Math.sqrt(H*(H+D)), K=[], i, u;
      for(i=0;i<13;i++){ u=i/12; K.push({transform:"translate("+(a[0]+(b[0]-a[0])*u).toFixed(1)+"px,"+(a[1]-v*u+(D+v)*u*u).toFixed(1)+"px) rotate("+(a[2]+(b[2]-a[2])*u).toFixed(1)+"deg) scale("+(al?1-.28*u:1).toFixed(2)+")",opacity:al&&u>.86?0:1}); }
      im.style.transform=K[12].transform; im.style.opacity=K[12].opacity;
      return im.animate(K,{duration:ms,delay:delay,fill:"backwards"}).finished.catch(function(){});
    };
    var cae=doce().slice(0,n).map(function(k){
      var im=document.createElement("img"), q=pila(k,13.5,12), b=n===1?[cx-24,161,8]:[cx-62+q[0],161+q[1],q[2]], de=monton&&monton.children[k], r=de&&de.getBoundingClientRect();
      var a=r&&r.width?[(r.left+r.width/2-R.left)/z-10.5,(r.top+r.height/2-R.top)/z-14.5,q[2]]:[ex+b[0],ey-40,q[2]];
      im.className="cm-bell"; im.alt=""; im.src="bellota.webp"; capa.appendChild(im);
      return {im:im,b:b,fin:salto(im,a,[ex+b[0],ey+b[1],b[2]],420,90+k*24,26).then(function(){
        // Ya en el suelo es parte de la hoja: si se tira de ella, baja con ella.
        if(!raiz.isConnected) return im.remove();
        suelo.appendChild(im); im.style.transform="translate("+b[0]+"px,"+b[1]+"px) rotate("+b[2]+"deg)";
      })};
    });
    if(monton) monton.style.visibility="hidden";
    Promise.all(cae.map(function(x){ return x.fin; })).then(function(){
      if(monton) monton.style.visibility="";
      return vivo()&&ella.guarda(1,240);
    }).then(function(){ return pausa(200); }).then(function(){
      var paso=n>6?88:120, dentro=0, abajo=true, agacha=n>2&&setInterval(function(){ if(!vivo()) return clearInterval(agacha); abajo=!abajo; ella.guarda(abajo?1:.45,180); },190);
      return Promise.all(cae.slice().reverse().map(function(x,j){
        return pausa(j*paso).then(function(){
          if(!vivo()) return;
          return salto(x.im,x.b,[tronco.offsetLeft+36,133-28,x.b[2]-60],330,0,26,true).then(function(){
            x.im.remove(); llena(++dentro/n,160);
            tronco.animate([{transform:"none"},{transform:"scale(1.02,.975)"},{transform:"none"}],{duration:130,easing:"ease-in-out"});
          });
        });
      })).then(function(){ if(agacha) clearInterval(agacha); });
    }).then(function(){ return vivo()&&ella.guarda(0,220); }).then(acaba);
  }
  function Final(p){
    // Sale debajo del dedo que acaba de tocar: el segundo toque de un doble toque no puede deshacer ni cerrar.
    var nace=React.useRef(Date.now()), tras=function(fn){ return function(){ if(Date.now()-nace.current>600) fn(); }; };
    return h("div",{className:"cm","data-testid":"cm-final"},
      h("div",{className:"cm-escena","aria-hidden":"true"},h("div",{className:"cm-suelo"}),
        h("div",{className:"cm-tronco"},h("div",{dangerouslySetInnerHTML:{__html:TRONCO}}),
          h("div",{className:"cm-hueco"},h("div",{className:"cm-lleno"},[[13,18,5],[1,17,-14],[25,17,12],[7,7,-6],[19,6,9]].slice(0,p.n).map(function(q,i){ return h("img",{key:i,alt:"",src:"bellota.webp",style:{transform:"translate("+q[0]+"px,"+q[1]+"px) rotate("+q[2]+"deg)"}}); })))),
        h("div",{className:"cm-ella"})),
      h("h2",{className:"serif"},p.titulo),h("p",{className:"num"},p.sub),p.vigila&&h("p",null,p.vigila),
      h("button",{type:"button",className:"btn btn-primary","data-testid":"cm-inicio",onClick:tras(p.inicio)},t("cm_inicio")),
      h("button",{type:"button",className:"btn btn-ghost","data-testid":"cm-deshacer",onClick:tras(p.deshacer)},t("f_undo")));
  }

  /* De vuelta en Inicio: su globito con lo hecho y, un momento después, el aviso con «Deshacer». Van en el DOM y no en React porque el
     chat que los pide ya no está. */
  var quitaAviso=null;
  function enInicio(d){
    if(quitaAviso) quitaAviso();
    var cosas=[], relojes=[], luego=function(fn,ms){ relojes.push(setTimeout(fn,ms)); };
    var fin=quitaAviso=function(){ relojes.forEach(clearTimeout); cosas.forEach(function(e){ e.remove(); }); window.removeEventListener("mc-open-help",fin); if(quitaAviso===fin) quitaAviso=null; };
    window.addEventListener("mc-open-help",fin);
    var tab=document.querySelector('.botnav-tab[data-tour="inicio"]');
    if(tab&&!tab.classList.contains("active")) tab.click();
    var pon=function(texto,boton){
      var e=document.createElement("div"), s=document.createElement("span"); e.className="v4-undo-toast"; e.setAttribute("role","status"); e.setAttribute("data-testid","cm-aviso");
      s.textContent=texto; e.appendChild(s);
      if(boton){ var b=document.createElement("button"); b.type="button"; b.textContent=t("f_undo"); b.onclick=function(){ var r=d.deshace(); fin(); quitaAviso=fin; cosas=[pon(r.corto)]; relojes=[setTimeout(fin,r.ok?2600:5000)]; }; e.appendChild(b); }
      document.body.appendChild(e); cosas.push(e); return e;
    };
    luego(function(){
      var c=document.querySelector(".page-live .v4-inicio-head"); if(!c||c.querySelector(".globito")) return;
      var g=document.createElement("div"); g.className="globito cm-globo"; g.textContent=d.globo; g.setAttribute("data-testid","cm-globo"); c.appendChild(g); cosas.push(g);
    },420);
    luego(function(){ pon(d.titulo,true); },800); luego(fin,7800);
  }

  /* `x`, lo que se ahorra al mes en euros; `vig`, cuántas suscripciones se vigilan. Devuelve lo que se añade a la respuesta del chat, o
     nada si no hay dinero del que hablar. */
  window.cmOfrece=function(x,vig){
    var v=Math.round(x*100), de=quien(), carta=null;
    if(!(v>0)) return {};
    var puede=function(){ return !!MC_CHAT.estado()&&quien()===de; };
    var guarda=function(fn){ MC_ASIST.set(function(s){ return quien()===de&&fn(s)||s; }); };
    var chips=function(sin){
      // En el modo sencillo no hay metas a la vista: crear una sería dejarla donde no la va a encontrar.
      var simple=((MC_CHAT.estado()||{}).settings||{}).simpleMode;
      return [["meta",aMeta],["desp",aDespensa],["vivir",aVivir]].filter(function(c){ return c[0]!==sin&&!(simple&&c[0]==="meta"); })
        .map(function(c){ return {texto:t("cm_"+c[0]),fn:c[1]}; });
    };
    // Una sola tarjeta con botón a la vez: es el mismo dinero, y la de antes no puede gastarlo otra vez.
    var ensena=function(tj){ if(carta) carta.botones=[]; carta=tj; return tj; };
    var noEs=function(){ if(carta) carta.botones=[]; return {estado:"",frase:t("cm_cuenta")}; };
    /* Ya está guardado: la tarjeta pasa a «Deshacer» y sale el final. `quita` deshace y dice cómo ha ido: {ok, corto, frase}. */
    var hecho=function(tj,r,f,quita){
      var ya=null, desde=Date.now();
      var deshace=function(){ if(ya) return ya; tj.botones=[]; ya=puede()?quita():{corto:t("cm_cuenta"),frase:t("cm_cuenta")}; return ya; };
      var enChat=function(){ var q=deshace(); return {yo:t("f_undo"),estado:q.ok?t("cm_fuera"):"",frase:q.frase,chips:q.ok?chips():null}; };
      r.chips=null; tj.botones=[{texto:t("f_undo"),fn:function(){ if(Date.now()-desde>600) return enChat(); }}];
      if(tj.barras) tj.barras.fijo=true;
      MC_CHAT.repinta(t("cm_hecho"));
      MC_CHAT.hoja(function(cierra){
        return h(Final,Object.assign({},f,{vigila:vig===1?t("cm_vig1"):vig>1?tf("cm_vign",{n:t("cb_nums").split("|")[vig-2]||vig}):null,
          inicio:function(){ MC_CHAT.cierra(); enInicio({titulo:f.titulo,globo:f.globo,deshace:deshace}); },
          deshacer:function(){ var q=enChat(); cierra(); MC_CHAT.di(q); }}));
      },640,{en:".cm-ella",llega:function(ella,capa){ var e=ella.caja.closest(".cm"); if(e) escena(e,ella,capa,f.n,f.vuelan); }});
    };

    function aMeta(){
      var m=12, hecha=false, tj={titulo:t("cm_nueva"),lado:tf("cb_mes",{x:eur(v/100)}),nota:t("cm_nota"),
        extra:function(i){ return h(Monton,{n:i+1}); },
        barras:{vals:doce().map(function(i){ return v*(i+1)/100; }),letras:doce().map(function(i){ return i+1; }),sel:11,hasta:true,
          al:function(i){ m=i+1; return {cifra:v*m/100,sub:junta(v,m),bien:true}; }}};
      var r={yo:t("cm_meta"),estado:t("cm_tu"),frase:t("cm_idea"),tarjeta:ensena(tj),chips:chips("meta")};
      tj.botones=[{texto:t("cm_crear"),principal:true,fn:function(){
        if(hecha) return;
        if(!puede()) return noEs();
        hecha=true;
        var g=cmMeta(v,m);
        guarda(function(s){ return metaCrear(s,g); });
        hecho(tj,r,{titulo:t("cm_creada"),sub:tf("cb_mes",{x:eur(v/100)})+". "+junta(v,m),n:m,vuelan:true,globo:tf("cm_globo",{x:eur(v/100)})},function(){
          if(!cmQuitaMeta(MC_CHAT.estado(),g)) return {corto:t("cm_cambio"),frase:t("cm_cambio")};
          guarda(function(s){ return cmQuitaMeta(s,g); });
          return {ok:true,corto:t("cm_fuera"),frase:t("cm_fuera_m")};
        });
      }}];
      return r;
    }
    function aDespensa(){
      if(typeof despensaOferta!=="function") return trozoCarga("despensa.js","mcDespensa").then(aDespensa);
      if(!puede()) return noEs();
      var no=function(d){ if(carta) carta.botones=[]; return {estado:t("cm_no"),frase:tf(d.no,{x:d.x!=null?eur(d.x):""})+" "+t("cm_igual"),chips:chips("desp")}; };
      var d=cmDespensa(MC_CHAT.estado(),v,Date.now()), hecha=false;
      if(d.no) return Object.assign(no(d),{yo:t("cm_desp")});
      var tj={titulo:t("cm_dt"),cifra:v/100,sub:t("cm_dsub"),bien:true,nota:t("cm_dnota")};
      var r={yo:t("cm_desp"),frase:t("cm_dfrase"),tarjeta:ensena(tj),chips:chips("desp")};
      tj.botones=[{texto:t("cm_dusar"),principal:true,fn:function(){
        if(hecha) return;
        if(!puede()) return noEs();
        // Entre la tarjeta y el toque pudo entrar un gasto o un recibo: se vuelve a mirar con lo de ahora.
        var s0=MC_CHAT.estado(), q=cmDespensa(s0,v,Date.now()); if(q.no) return no(q);
        hecha=true;
        var o=q.o, libre=repCts(dashboardBudgetStats(usarDespensa(s0,o)).remaining);
        guarda(function(s){ return usarDespensa(s,o); });
        // Si ya se había pasado del límite, una parte se va en taparlo: lo que se dice es lo que le queda de verdad.
        var dice=tf(libre>0?"desp_hecho":"desp_tapado",{x:eur((libre>0?Math.min(v,libre):v)/100)});
        hecho(tj,r,{titulo:dice,sub:t("cm_dsub"),n:5,globo:dice},function(){
          guarda(function(s){ return deshacerDespensa(s,o); });
          return {ok:true,corto:t("cm_fuera"),frase:t("cm_fuera_d")};
        });
      }}];
      return r;
    }
    function aVivir(){ if(carta) carta.botones=[]; return {yo:t("cm_vivir"),estado:t("cm_hecho"),frase:negrita(tf("cm_vida",{x:eur(v/100)})),gesto:"contenta"}; }
    return {luego:negrita(tf("cm_que",{x:eur(v/100)})),chips:chips()};
  };
})();
