/* LAS HOJAS de «Ver cuáles han subido»: marcar, su página de baja y lo que se vigila. Van detrás de chat-bajas.js en el mismo
   fichero publicado y se abren con `MC_CHAT.hoja`: atrás, tirar, la X y el velo son del chat. */
(function(){
  var css=document.createElement("style");
  css.textContent='.cb{padding:0 0 4px;}'+
    '.cb-h{padding-right:40px;}.cb-h h2{font-size:22px;font-weight:560;line-height:1.25;letter-spacing:-.2px;margin:0;}'+
    '.cb-h p{font-size:14px;line-height:1.4;color:var(--muted);margin:3px 0 0;text-wrap:pretty;}'+
    '.cb-l{margin:8px 0 12px;}'+
    /* Lo que se anima al marcar tiene su capa desde que se pinta: si nacía con la animación y moría al acabar, en Android podía faltar un
       cuadro (lo mismo que el velo de las hojas). La fila ya no se encoge con animación al tocarla: lo hace sin ella. */
    '.cb-f{display:flex;align-items:center;gap:12px;width:100%;min-height:68px;padding:10px 0;border-top:1px solid var(--line);text-align:left;}'+
    '.cb-t svg,.cb-i::before,.cb-i::after{will-change:transform,opacity;}'+
    '.cb-f:first-child{border-top:0;}.cb-f:active{transform:scale(.99);}'+
    '.cb-mas{width:42px;height:42px;border-radius:11.5px;display:grid;place-items:center;font-size:14px;font-weight:750;color:var(--muted);box-shadow:inset 0 0 0 1px var(--line);}'+
    '.cb-n{flex:1;min-width:0;font-weight:700;font-size:15px;line-height:1.3;overflow-wrap:anywhere;}'+
    '.cb-n span{display:block;font-size:12.5px;font-weight:500;color:var(--muted);margin-top:2px;overflow-wrap:normal;}.cb-n b{color:var(--text);font-weight:750;white-space:nowrap;}'+
    '.cb-t{width:28px;height:28px;border-radius:9px;border:2px solid var(--muted);flex:none;display:grid;place-items:center;margin-right:2px;}'+
    '.cb-t svg{width:17px;height:17px;fill:none;stroke:var(--on-mint);stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;opacity:0;transform:scale(.5);transition:transform .2s cubic-bezier(.3,.9,.3,1),opacity .12s;}'+
    '[aria-checked=true]>.cb-t{background:var(--mint);border-color:var(--mint);}[aria-checked=true]>.cb-t svg{opacity:1;transform:none;}'+
    '.cb .btn{width:100%;min-height:50px;font-size:15px;font-weight:750;line-height:1.25;margin:0;text-align:center;}'+
    '.cb-q{min-height:50px;display:flex;flex-direction:column;justify-content:center;}.cb-nada{margin:0;text-align:center;font-size:15px;font-weight:600;line-height:1.25;color:var(--muted);}'+
    '.cb-pie{display:flex;align-items:center;justify-content:center;gap:5px;font-size:11.5px;font-weight:550;line-height:1.35;color:var(--muted);margin-top:10px;}'+
    '.cb-pie svg{width:11px;height:13px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;}'+
    '.cb-b{padding:14px;border-radius:20px;border:1px solid var(--line);background:var(--surface);margin-top:10px;}.cb-b+.btn{margin-top:14px;}'+
    '.cb-bh{display:flex;align-items:center;gap:12px;}'+
    '.cb .btn.cb-web{margin-top:12px;min-height:46px;background:var(--surface-2);border:1px solid var(--line);color:var(--mint-hi);text-decoration:none;}'+
    '.cb-web svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;}'+
    '.cb-sinweb{font-size:13.5px;line-height:1.4;color:var(--muted);margin:10px 0 0;}'+
    '.cb-v{padding:0;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:48px;margin:6px 0 -6px;font-size:14.5px;font-weight:650;line-height:1.3;text-align:left;}'+
    '.cb-i{position:relative;width:48px;height:28px;border-radius:14px;background:color-mix(in srgb,var(--muted) 55%,var(--surface));flex:none;}'+
    '.cb-i::before{content:"";position:absolute;inset:0;border-radius:14px;background:var(--mint);opacity:0;transition:opacity .2s;}'+
    '.cb-i::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .2s cubic-bezier(.3,.9,.3,1);}'+
    '[aria-checked=true]>.cb-i::before{opacity:1;}[aria-checked=true]>.cb-i::after{transform:translateX(20px);}'+
    '.cb-otra{font-size:15px;font-weight:700;margin:20px 0 0;}'+
    '@media (prefers-reduced-motion:reduce){.cb *{transition:none!important;}}html.reduce-motion .cb *{transition:none!important;}';
  document.head.appendChild(css);
  var h=React.createElement;
  function num(n){ return t("cb_nums").split("|")[n-2]||String(n); }
  function lista(l){ return l.length<2?l.join(""):l.slice(0,-1).join(", ")+t("cb_y")+l[l.length-1]; }
  function fuerte(s){ return s.split("**").map(function(x,i){ return i%2?h("b",{key:i},x):x; }); }
  // El mismo logo que en Suscripciones. Con su propio hook: si la tabla de marcas llega con la hoja abierta, se repinta solo el icono.
  function Icono(p){ useMarcas(); return h(IconoDe,p); }
  function icono(x){ return h(Icono,{nombre:x.nombre,cat:x.cat,size:42}); }
  // Tres sitios como mucho: con más, el último dice cuántas faltan (el nombre de todas va al lado).
  function iconos(l){ return l.length<4?l.map(icono):l.slice(0,2).map(icono).concat(h("span",{className:"cb-mas"},"+"+(l.length-2))); }
  function periodo(x){ return (x.per==="semana"?t("cb_p_semana"):x.cada===1?"":x.cada===12?t("cb_p_anio"):x.cada===2?t("cb_p_dos"):x.cada?tf("cb_p_cada",{n:num(x.cada)}):t("cb_p_vez"))+(x.parte?t("cb_p_parte"):""); }
  function cabeza(a,b){ return h("div",{className:"cb-h"},h("h2",{className:"serif"},a),h("p",null,b)); }
  function inter(si,fn,txt,id){ return h("button",{type:"button",className:"cb-v",role:"switch","aria-checked":si,onClick:fn,"data-testid":id},txt,h("i",{className:"cb-i","aria-hidden":true})); }
  function modelo(s){ return window.calSubsModelo(s,detectSubscriptions(s.expenses)); }
  function pon(clave,fn){ MC_ASIST.set(function(s){ var x={}; x[clave]=fn(s[clave]||[],s); return Object.assign({},s,x); }); }

  // Marcada en dos móviles son dos filas y una sola cosa: se enseña una vez y se quitan las dos.
  function cbMisma(a,b){ return !!a&&!!b&&(a.id===b.id||a.per===b.per&&a.imp===b.imp&&(a.tiendas||[]).some(function(k){ return (b.tiendas||[]).indexOf(k)>=0; })); }

  /* Lo que se vigila, con su interruptor. Apagado se quita al momento; mientras la hoja sigue abierta se puede volver a poner. */
  function Vigiladas(){
    var filas=React.useState(function(){ return (MC_CHAT.estado().subsVigila||[]).filter(function(v,i,l){ return v&&v.id&&l.findIndex(function(o){ return cbMisma(o,v); })===i; }); })[0];
    var x=React.useState({}), fuera=x[0], ponFuera=x[1];
    var cambia=function(v){
      var q=!fuera[v.id]; ponFuera(Object.assign({},fuera,(function(o){ o[v.id]=q; return o; })({})));
      pon("subsVigila",function(l){ var n=l.filter(function(o){ return !cbMisma(o,v); }); return q?n:n.concat([v]); });
    };
    return filas.map(function(v){
      var f=parseDate(v.desde);
      return h("div",{className:"cb-b",key:v.id},h("div",{className:"cb-bh"},icono(v),h("span",{className:"cb-n"},v.nombre,h("span",null,tf("cb_vdesde",{d:f.getDate()+" "+monthShort(f.getMonth())})))),
        inter(!fuera[v.id],function(){ cambia(v); },t("cb_aviso"),"cb-sigue"));
    });
  }
  function HojaVigila(){ return h("div",{className:"cb","data-testid":"cb-vigila"},cabeza(t("cb_vt"),t("cb_vsub")),h(Vigiladas)); }

  function Hoja(p){
    var l=p.subidas, a=React.useState([]), sel=a[0], ponSel=a[1], b=React.useState(false), baja=b[0], ponBaja=b[1], c=React.useState([]), sin=c[0], ponSin=c[1], raiz=React.useRef(null);
    var marcadas=l.filter(function(x){ return sel.indexOf(x.key)>=0; }), n=marcadas.length;
    var alterna=function(v,k){ return v.indexOf(k)>=0?v.filter(function(o){ return o!==k; }):v.concat([k]); };
    // El segundo paso empieza por arriba, y el lector de pantalla con él.
    React.useLayoutEffect(function(){
      if(!baja||!raiz.current) return; var e=raiz.current; e.focus({preventScroll:true});
      for(;e;e=e.parentElement) if(e.scrollTop) e.scrollTop=0;
    },[baja]);
    if(!baja) return h("div",{className:"cb","data-testid":"cb-sube"},
      cabeza(l.length===1?t("cb_t1"):tf("cb_tn",{n:num(l.length)}),tf(l.length===1?"cb_sub1":"cb_sub",{x:eur(cbSuma(l,"mas"))})),
      h("div",{className:"cb-l"},l.map(function(x){
        return h("button",{key:x.key,type:"button",className:"cb-f",role:"checkbox","aria-checked":sel.indexOf(x.key)>=0,onClick:function(){
          var v=alterna(sel,x.key); ponSel(v); MC_CHAT.gesto(v.length===l.length?"contenta":"");
        }},icono(x),h("span",{className:"cb-n"},x.nombre,h("span",{className:"num"},fuerte(tf("cb_fila",{a:eur(x.de),b:eur(x.a),p:periodo(x),m:monthLong(csAM(x.desde).m-1)}).replace(/des de (?=[ao])/,"des d'")))),
          h("span",{className:"cb-t","aria-hidden":true},h("svg",{viewBox:"0 0 24 24"},h("path",{d:"M5 12.5l4.5 4.5L19 7.5"}))));
      })),
      /* Sin nada marcado es una frase y no un botón: parecía pulsable y tocarlo no hacía nada (vídeo del 28/12/2026). Mide lo mismo que el
         botón que la sustituye, así que marcar no mueve nada. `aria-live` en la caja: el lector dice el botón cuando aparece. */
      h("div",{className:"cb-q","aria-live":"polite"},n?h("button",{type:"button",className:"btn btn-primary","data-testid":"cb-quitar",onClick:function(){ MC_CHAT.gesto(""); ponBaja(true); }},
        tf("cb_quitar",{n:n,x:eur(cbSuma(marcadas,"mes"))})):h("p",{className:"cb-nada","data-testid":"cb-nada"},t(l.length===1?"cb_nada1":"cb_nada"))),
      h("div",{className:"cb-pie"},h("svg",{viewBox:"0 0 11 13","aria-hidden":true},h("rect",{x:1,y:1,width:9,height:11,rx:2}),h("path",{d:"M4.4 9.8h2.2"})),t("cb_calc")),
      p.vigila&&h("div",{className:"cb-otra"},t("cb_vt")),p.vigila&&h(Vigiladas));

    var webs=marcadas.map(function(x){ return cbPagina([x.nombre].concat(x.item.mkeys)); });
    var vig=marcadas.filter(function(x){ return x.vg.tiendas.length&&sin.indexOf(x.key)<0; }), m=vig.length, puede=marcadas.some(function(x){ return x.vg.tiendas.length; });
    return h("div",{className:"cb",ref:raiz,tabIndex:-1,style:{outline:"none"},"data-testid":"cb-baja"},
      cabeza(t(n===1?"cb_b1":"cb_bn"),t(!puede?"cb_bsub_sv":webs.some(Boolean)?"cb_bsub":"cb_bsub_no")),
      marcadas.map(function(x,i){
        return h("div",{className:"cb-b",key:x.key},h("div",{className:"cb-bh"},icono(x),h("span",{className:"cb-n"},x.nombre,h("span",{className:"num"},tf("cb_mes",{x:eur(x.mes/100)})))),
          webs[i]?h("a",{className:"btn cb-web",href:webs[i].url,target:"_blank",rel:"noopener noreferrer"},t("cb_abre"),h("svg",{viewBox:"0 0 24 24","aria-hidden":true},h("path",{d:"M9 5h10v10M19 5L6 18"})))
            :h("p",{className:"cb-sinweb"},t("cb_web")),
          x.vg.tiendas.length?inter(sin.indexOf(x.key)<0,function(){ ponSin(alterna(sin,x.key)); },t("cb_aviso"),"cb-vigila-una")
            :h("p",{className:"cb-sinweb"},t("cb_sinaviso")));
      }),
      h("button",{type:"button",className:"btn btn-primary","data-testid":"cb-listo",onClick:function(){ p.listo(marcadas,vig); }},
        m===0?t("cb_l0"):m===1?t("cb_l1"):tf(m===n?"cb_lt":"cb_ln",{n:num(m)})));
  }

  function guarda(vig){
    var ahora=Date.now(), s=MC_CHAT.estado(), filas=vig.map(function(x){ return {it:x.item,fila:cbVigilancia(x.item,s,ahora)}; });
    // Marcada a la vez en otro móvil no se apunta dos veces.
    pon("subsVigila",function(l){ return l.concat(filas.filter(function(f){ return !cbVigilada(f.it,l); }).map(function(f){ return f.fila; })); });
    // El permiso de avisar se pide ahora, que es cuando se entiende para qué.
    try{ var nat=natPlugin(); if(nat&&nat.ensureNotifPerm) Promise.resolve(nat.ensureNotifPerm()).catch(function(){}); }catch(e){}
  }
  // El chat se coloca en la última pregunta, que aquí queda muy arriba: lo que se acaba de poner en vigilancia no se veía.
  function baja(){ setTimeout(function(){ var l=document.querySelector(".ch-log"), r=l&&l.querySelectorAll(".ch-resp"), u=r&&r[r.length-1]; if(u) l.scrollTo({top:Math.max(0,u.offsetTop-16),behavior:mcReduced()?"auto":"smooth"}); },120); }
  function abreVigila(){ MC_CHAT.hoja(function(){ return h(HojaVigila); },640); }
  function abre(){
    // Se calcula al tocar: entre la respuesta y el toque pudo entrar un cobro o quitarse una.
    var s=MC_CHAT.estado(), l=cbSubidas(modelo(s),s.subsVigila); if(!l.length) return;
    l.forEach(function(x){ x.vg=cbVigilancia(x.item,s,Date.now()); });
    var hoja=MC_CHAT.hoja(function(cierra){
      return h(Hoja,{subidas:l,vigila:(s.subsVigila||[]).length>0,listo:function(marcadas,vig){
        var n=vig.length, q=n?vig:marcadas, nombres=lista(q.map(function(x){ return x.nombre; }));
        if(n) guarda(vig);
        (cierra||hoja.cierra)();
        MC_CHAT.di(Object.assign({estado:t(n?"cb_yo":"cb_sin"),gesto:n?"contenta":"",tarjeta:{iconos:n?iconos(vig):null,titulo:n?tf("cb_en",{n:n}):t("cb_sin"),nota:tf(n===0?"cb_c0":n===1?"cb_c1":"cb_cn",{x:nombres}),
          botones:n?[{texto:t("cb_vigilo"),fn:abreVigila}]:[]}},cmOfrece(cbSuma(marcadas,"mes"),n))); baja();
      }});
    },640);
  }
  // Los botones que tocan ahora: el de las que han subido o, si no hay ninguna, el de lo que se vigila.
  window.cbBotones=function(){
    var s=MC_CHAT.estado(); if(!s) return [];
    var l=cbSubidas(modelo(s),s.subsVigila);
    return l.length?[{texto:t("cb_ver"),fn:abre,principal:true,puntos:function(r){
      var cat=r.datos&&r.datos.id;
      /* En la tarjeta de una categoría, solo si ha subido alguna de ella: en la del súper abría una suscripción de otra categoría que subía
         céntimos y no explicaba nada (vídeo del 28/12/2026). A los gastos de esa categoría y ese mes no lleva ninguna puerta todavía, así
         que sin botón (`false`: la puerta no lo pone). Sin categoría, «cuáles» parecería hablar de la tarjeta: dice «suscripciones». */
      if(cat!=null&&!cbDeAqui(l,cat).length) return false;
      if(cat==null) this.texto=t("cb_ver_s");
      cbPuntos(r.tarjeta,r.datos,l);
    }}]:(s.subsVigila||[]).length?[{texto:t("cb_vigilo"),fn:abreVigila}]:[];
  };
})();
