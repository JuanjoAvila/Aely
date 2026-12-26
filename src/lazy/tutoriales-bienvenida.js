/* LA PRIMERA APERTURA: cinco pantallas, una cosa en cada una, con ella haciéndola. Sustituye a la bienvenida de tres pasos (24/12/2026).
   No guarda nada: al acabar llama a `termina(tope)`, que es de `Onboarding`. Las llamadas de la cuenta son las mismas de `AuthPanel`. */
function ttEsc(s){ return String(s).replace(/[&<>"]/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
function ttEur0(n){ return Math.round(n).toLocaleString(loc(),{useGrouping:"always"})+"&nbsp;€"; }
function ttHolaHtml(){
  const lo=[["mint","🏦","tt_h1_a"],["coral","📉","tt_h1_b"],["tan","🎯","tt_h1_c"],["blue","📈","tt_h1_d"]].map(function(x){ return '<div class="lo" style="--k:var(--'+x[0]+')"><i>'+x[1]+'</i>'+t(x[2])+'</div>'; }).join("");
  const mov=function(e,n,s,x){ return '<div class="mov"><span class="e">'+e+'</span><span class="nm">'+n+'<span>'+s+'</span></span><span class="am num">'+eur(x)+'</span></div>'; };
  return '<section class="hola on" aria-label="'+t("tt_hola")+'"><div class="h-arr"><button type="button" class="atr" aria-label="'+t("v4_back")+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><div class="pt"></div><button type="button" class="h-sal">'+t("tt_saltar")+'</button></div>'
    +'<div class="h-esc" aria-hidden="true"><div class="h-pro" data-e="0"><div class="fuvy">Fuvy</div></div><div class="h-pro" data-e="1">'+lo+'</div>'
    +'<div class="h-pro" data-e="2"><div class="ti">'+mov("🛒",t("tt_super"),t("tt_h2_a"),42.18)+mov("☕",t("tt_cafe"),t("tt_h2_b"),2.4)+'</div></div>'
    +'<div class="h-pro" data-e="3"><div class="tope"><i></i></div></div>'
    +'<div class="h-pro" data-e="4"><svg class="cand" viewBox="0 0 116 132"><path class="ar" d="M30 66V42a28 28 0 0 1 56 0v24" fill="none" stroke="var(--muted-2)" stroke-width="11" stroke-linecap="round"/><rect x="8" y="58" width="100" height="74" rx="20" fill="var(--mint)"/><circle cx="58" cy="90" r="9" fill="var(--on-mint)"/><path d="M58 92v17" stroke="var(--on-mint)" stroke-width="7" stroke-linecap="round"/></svg></div>'
    +'<div class="h-ard"></div></div><div class="h-tx" aria-live="polite"></div><div class="h-bot"></div></section><div class="tt-confe" aria-hidden="true"></div><div class="tt-vuelo" aria-hidden="true"></div>';
}
/* `d` son las props al día (la sesión puede llegar con la bienvenida puesta); `avisa(clave)` dice a React si Atrás tiene adónde volver. */
function ttHola(S,d,avisa){
  const {$,$$,quieto,espera,entre,ancho,donde,ahora,ella}=S, hEsc=$(".h-esc"), hTx=$(".h-tx"), hBot=$(".h-bot"), aH=$(".h-ard"), hAtr=$(".atr"), hTope=$(".tope i");
  let hI=0, hF="", hDe=0, nH=0, tope=700, aT=120, mail="", dentro=false, enviando=false;
  const vale_=id=>()=>id===nH&&S.viva();
  const suelo=()=>hEsc.clientHeight-20, cabeA=(max,q=0)=>Math.max(40,Math.floor(Math.min(max,(suelo()-q)/1.085)));
  const enHola=(a,h=0,lado=1,dx=0)=>({e:aH,a,x:dx-a/2,y:-.93*a-h,lado,k:1});
  const conCuenta=()=>d().cuenta&&!dentro;
  const fin=()=>{ nH++; d().termina(tope); };
  /* cambia el texto y los botones sin que ella ni el suelo den un tirón */
  const escribe=(h,p,x,bs)=>{ const s=hEsc.clientHeight; if(ella.caja.parentNode) ella.para();
    hTx.innerHTML=`<h1>${h}</h1>${p?`<p>${p}</p>`:""}${x||""}`;hBot.innerHTML="";bs.forEach(([q,f,c])=>{ const b=document.createElement("button");b.className=c||"btn pri";b.innerHTML=q;b.type="button";b.onclick=f;hBot.append(b); });
    for(const e of [hTx,hBot]){ e.classList.remove("cambia");void e.offsetWidth;e.classList.add("cambia"); }
    const dif=s-hEsc.clientHeight;if(Math.abs(dif)>1&&!quieto)hEsc.animate([{transform:`translateY(${dif}px)`},{transform:"none"}],{duration:300,easing:"cubic-bezier(.22,.61,.36,1)"}); };
  const puntos=n=>{ $(".h-arr .pt").innerHTML=n<0?"":(conCuenta()?[0,1,2,3,4]:[0,1,2,3]).map(k=>`<i class="${k<n?"ya":k===n?"si":""}"></i>`).join(""); };
  const limpia=e=>{ e.getAnimations().forEach(a=>a.cancel());return e; };
  const HOLA=[
  {h:"tt_h0_t",p:"tt_h0_s",b:()=>[[t("tt_h0_b"),()=>hola(1)]].concat(conCuenta()?[[t("tt_h0_c"),()=>cuenta("entrar"),"li"]]:[]),
   /* entra de un salto y saluda */
   hace:async(vale,o)=>{ const a=cabeA(240,46);if(o.nace){ ella.pon(enHola(a,0,1,ancho()*.5+a*.62));await espera(quieto?0:260);if(!vale())return; }
    if(!await ella.ve(enHola(a),o.nace?{ms:640,alto:58}:{alto:26})||!vale())return;ella.saluda();ella.menea(); }},
  {h:"tt_h1_t",p:"tt_h1_s",b:()=>[[t("tt_sig"),()=>hola(2)]],
   /* lo tuyo anda suelto; ella salta, se ordena debajo y cae encima */
   hace:async vale=>{ const f=Math.min(1,suelo()/330),lo=$('.h-pro[data-e="1"]');[[-96,-196,-8],[90,-226,7],[-84,-66,9],[94,-92,-6]].forEach(([x,y,g],k)=>{ const e=limpia(lo.children[k]),de=`translate(${x}px,${y*f}px) rotate(${g}deg)`,a=`translate(${k%2?74:-74}px,${k<2?-58:0}px)`;e.style.transform=a;
      if(!quieto)e.animate([{opacity:0,transform:de+" scale(.7)",easing:"cubic-bezier(.3,1.5,.5,1)"},{opacity:1,transform:de,offset:.24,easing:"ease-in-out"},{opacity:1,transform:de+" translateY(-6px)",offset:.52,easing:"cubic-bezier(.6,0,.3,1)"},{opacity:1,transform:a}],{duration:980,delay:k*40,fill:"backwards"}); });
    await espera(quieto?0:430);if(!vale())return;if(!await ella.ve(enHola(cabeA(165,112),110),{ms:640,alto:46})||!vale())return;
    if(!quieto)lo.animate([{transform:"none"},{transform:"translateY(4px) scale(1.012,.97)",offset:.4},{transform:"none"}],{duration:280,easing:"ease-out"});ella.feliz(1200);ella.menea(); }},
  {h:"tt_h2_t",p:"tt_h2_s",b:()=>[[t("tt_sig"),()=>hola(3)]],
   /* pisa y sale el que apuntas tú; el del banco llega solo por el lado */
   hace:async vale=>{ const a=cabeA(150,122),[s,c]=$(".ti").children;[s,c].forEach(e=>{ limpia(e).style.opacity=0; });if(quieto){ s.style.opacity=c.style.opacity=1;return ella.ve(enHola(a,118)); }
    if(!await ella.ve(enHola(a),{alto:14})||!vale())return;c.style.opacity=1;c.animate([{opacity:0,transform:"translateY(18px) scale(.72)"},{opacity:1,transform:"none"}],{duration:270,delay:120,fill:"backwards",easing:"cubic-bezier(.3,1.4,.5,1)"});
    if(!await ella.ve(enHola(a,56),{ms:400,alto:34})||!vale())return;await espera(620);if(!vale())return;s.style.opacity=1;s.animate([{transform:"translateX(380px)"},{transform:"none"}],{duration:420,delay:110,fill:"backwards",easing:"cubic-bezier(.2,.75,.3,1)"});
    if(!await ella.ve(enHola(a,118,-1),{ms:430,alto:30})||!vale())return;ella.feliz(1300);ella.menea(); }},
  {h:"tt_h3_t",p:"tt_h3_s",x:()=>`<div class="paso"><button type="button" class="me" aria-label="${t("tt_h3_me")}">−</button><b class="num" aria-live="polite"></b><button type="button" class="ma" aria-label="${t("tt_h3_ma")}">+</button></div>`,b:()=>[["",()=>conCuenta()?hola(4):fin()]],
   /* sube y baja con lo que eliges */
   hace:async vale=>{ aT=cabeA(130,104);$(".me").onclick=()=>mueve(-50);$(".ma").onclick=()=>mueve(50);ponTope();if(await ella.ve(enHola(aT,altoT()),{alto:34})&&vale())ella.menea(); }},
  {h:"tt_h4_t",p:"tt_h4_s",b:()=>[[t("tt_h4_b"),()=>cuenta("crear")],[t("tt_h4_c"),fin,"btn gho"]],
   /* cae sobre el candado y lo cierra */
   hace:async vale=>{ const a=cabeA(150,126),ar=$(".cand .ar"),c=$(".cand");ar.style.transition="none";ar.style.transform="translateY(-17px)";void c.getBoundingClientRect();ar.style.transition="";setTimeout(()=>{ if(vale())ar.style.transform="none"; },quieto?0:500);
    if(!await ella.ve(enHola(a,122),{ms:500,alto:44})||!vale())return;if(!quieto)c.animate([{transform:"none"},{transform:"scale(1.05,.94)",offset:.4},{transform:"none"}],{duration:280,easing:"ease-out"});ella.feliz(1300); }}];
  const altoT=()=>entre(34+(tope-100)*.14,34,Math.max(34,Math.min(190,suelo()-aT*1.085)));
  const ponTope=()=>{ $(".paso b").innerHTML=ttEur0(tope);$(".me").disabled=tope<=100;hBot.firstChild.innerHTML=tf("tt_h3_b",{x:ttEur0(tope)});hTope.style.transform=`translateY(${200-altoT()}px)`; };
  const mueve=q=>{ tope=Math.max(100,tope+q);ponTope();ella.ve(enHola(aT,altoT()),{ms:290,alto:q>0?22:12}); };
  const hola=(i,o={})=>{ const vale=vale_(++nH);hI=i;hF="";const p=HOLA[i];escribe(t(p.h),t(p.p),p.x&&p.x(),p.b());puntos(i);hAtr.disabled=!i;$$(".h-pro").forEach(e=>e.classList.toggle("on",+e.dataset.e===i));avisa(i?"h"+i:"");return p.hace(vale,o); };
  /* la cuenta, sin salir de ahí: crear, entrar, correo y contraseña olvidada */
  const cam=(c,q,tp,ac)=>`<label class="cam"><span>${q}</span><input class="${c}" type="${tp}" autocomplete="${ac}" autocapitalize="off" spellcheck="false" enterkeyhint="go"></label>`, ERR='<div class="h-err" role="alert"></div>';
  const falla=x=>{ const e=$(".h-err");if(e)e.textContent=x;ella.insiste(); };
  hTx.addEventListener("input",()=>{ const e=$(".h-err");if(e)e.textContent=""; }); /* al escribir, el aviso se va */
  const manda=(p,bien)=>{ if(enviando)return;enviando=true;const b=hBot.firstChild,antes=b.innerHTML,id=nH;b.disabled=true;b.textContent="…";
    p().then(x=>{ enviando=false;if(id===nH&&S.viva())bien(x); },e=>{ enviando=false;if(id!==nH||!S.viva())return;b.disabled=false;b.innerHTML=antes;falla(errTxt(e).replace(/^✕ /,"")); }); };
  const datos=()=>{ mail=$(".c-ma").value.trim();const c=$(".c-pa").value;if(!mail||!c){ falla(t("tt_c_falta"));return""; }return c; };
  /* Ya dentro: lo que haya en la cuenta baja solo y entonces la app cierra esta pantalla. Si la cuenta está vacía no baja nada: a los 4 s se sigue. */
  const entrado=()=>{ dentro=true;escribe(t("tt_c_dentro"),"","",[]);puntos(-1);hAtr.disabled=true;avisa("");hBot.innerHTML="";ella.feliz(2200);ella.menea();const id=++nH;setTimeout(()=>{ if(id===nH&&S.viva())hola(Math.max(1,hDe)); },4000); };
  const entra=()=>{ const c=datos();if(c)manda(()=>cloud.signInPassword(mail,c),entrado); };
  const crea=()=>{ const c=datos();if(!c)return;if($(".h-ok").getAttribute("aria-checked")!=="true")return falla(t("au_accept_need"));
    /* Con «Confirmar correo» encendido el alta no trae sesión: la cuenta no sirve hasta pulsar el enlace. */
    manda(()=>cloud.signUpPassword(mail,c),x=>{ if(!(x&&x.session))return cuenta("correo");dentro=true;d().showToast(t("au_created"));if(hDe<1)hola(1);else fin(); }); };
  const olvida=()=>{ mail=$(".c-ma").value.trim();if(!mail)return falla(t("tt_c_falta1"));manda(()=>cloud.resetPassword(mail),()=>cuenta("enviado")); };
  const CUENTA={
  entrar:()=>[t("tt_c_in"),"",cam("c-ma",t("tt_c_mail"),"email","username")+cam("c-pa",t("tt_c_pass"),"password","current-password")+ERR,[[t("au_enter"),entra],[t("au_forgot"),()=>cuenta("olvido"),"li"],[t("au_toup"),()=>cuenta("crear"),"li"]]],
  crear:()=>[t("tt_c_up"),"",cam("c-ma",t("tt_c_mail"),"email","username")+cam("c-pa",t("tt_c_pass"),"password","new-password")
    +`<div class="ace"><button type="button" class="h-ok" role="checkbox" aria-checked="false" aria-label="${ttEsc(t("au_accept_a")+t("au_accept_terms")+t("au_accept_b")+t("au_accept_priv"))}"><span class="tic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></span></button><span>${t("au_accept_a")}<button type="button" class="enl" data-l="tm">${t("au_accept_terms")}</button>${t("au_accept_b")}<button type="button" class="enl" data-l="pv">${t("au_accept_priv")}</button></span></div>`+ERR,[[t("tt_h4_b"),crea],[t("au_toin"),()=>cuenta("entrar"),"li"]]],
  correo:()=>[t("tt_c_ok"),tf("tt_c_ok_s",{x:ttEsc(mail)}),`<p class="mini">${t("tt_c_spam")}</p>`,[[t("tt_c_vale"),()=>{ dentro=true;if(hDe<1)hola(1);else fin(); }],[t("tt_c_otro"),()=>cuenta("crear"),"li"]]],
  olvido:()=>[t("tt_c_olv"),t("tt_c_olv_s"),cam("c-ma",t("tt_c_mail"),"email","username")+ERR,[[t("tt_c_olv_b"),olvida]]],
  enviado:()=>[t("tt_c_ok"),t("tt_c_env"),"",[[t("v4_back"),()=>cuenta("entrar")]]]};
  const cuenta=async m=>{ const vale=vale_(++nH);if(!hF)hDe=hI;hF=m;const[h,p,x,b]=CUENTA[m]();escribe(h,p,x,b);puntos(hDe>1?4:-1);hAtr.disabled=false;$$(".h-pro").forEach(e=>e.classList.remove("on"));avisa(m);
    const ma=$(".c-ma"),pas=$(".c-pa"),ac=$(".h-ok"),ok=hBot.firstChild;if(ma&&mail)ma.value=mail;
    if(ac){ ok.disabled=true;ac.onclick=()=>{ const v=ac.getAttribute("aria-checked")!=="true";ac.setAttribute("aria-checked",v);ok.disabled=!v;if(v){ ella.feliz(900);ella.toque(); } };
      $$(".enl").forEach(e=>{ e.onclick=()=>d().legal(e.dataset.l); }); }
    for(const e of [ma,pas]) if(e) e.onkeydown=q=>{ if(q.key!=="Enter"||q.isComposing||q.keyCode===229)return;q.preventDefault();if(q.repeat)return;if(e===ma&&pas&&!pas.value)pas.focus();else if(!ok.disabled)ok.click();else if(ac)falla(t("au_accept_need")); };
    /* con la contraseña, se da la vuelta y no mira */
    if(pas){ pas.onfocus=()=>{ ella.endereza();ella.vuelta(-1);ella.parpadea("feliz"); };pas.onblur=()=>{ ella.vuelta(1);ella.parpadea(""); }; }
    if(!await ella.ve(enHola(cabeA(150)),{alto:16})||!vale())return;if(m==="correo"||m==="enviado"){ carta();ella.feliz(1500);ella.menea(); }else if(document.activeElement!==pas)ella.mira(ancho()*.28,donde(hTx)[1]+90); };
  const carta=()=>{ if(quieto)return;const[x,y,w]=ahora(ella.caja),e=S.trozo("✉️","width:auto;height:auto;font-size:30px;font-style:normal;line-height:1");e.animate([{opacity:0,transform:`translate(${x+w*.1}px,${y+w*.5}px) scale(.3)`,easing:"cubic-bezier(.2,.7,.4,1)"},{opacity:1,transform:`translate(${x-w*.25}px,${y+w*.02}px) rotate(-10deg)`,offset:.35,easing:"ease-in"},{opacity:1,offset:.85},{opacity:0,transform:`translate(-60px,${y-110}px) rotate(-22deg) scale(.7)`}],{duration:1150,fill:"backwards"}).finished.then(()=>e.remove(),()=>e.remove()); };
  const atras=()=>{ if(hF==="olvido"||hF==="enviado")cuenta("entrar");else if(hF==="correo")cuenta("crear");else hola(hF?hDe:Math.max(0,hI-1)); };
  hAtr.onclick=atras;$(".h-sal").onclick=fin;
  /* Con el teclado del móvil abierto no queda sitio para ella: se aparta y los campos se quedan a la vista. */
  const alto=()=>S.raiz.classList.toggle("tec",!!hF&&S.raiz.clientHeight-hTx.offsetHeight-hBot.offsetHeight<150);
  const ro=new ResizeObserver(alto);[S.raiz,hTx].forEach(e=>ro.observe(e));
  /* Nace cuando se va la pantalla de carga: si no, el salto de entrada se da detrás de ella. Quien ya ha tocado algo no vuelve al principio.
     Solo entra ella: volver a escribir la pantalla hacía parpadear el texto y cambiaba los botones con el dedo encima (24/12/2026). */
  (async()=>{ hola(0).catch(()=>{});const id=++nH;const con=conCuenta();for(let i=0;i<60&&document.getElementById("mc-load");i++)await espera(50);if(id!==nH||!S.viva())return;if(conCuenta()!==con)return hola(0,{nace:true});if(ella.caja.parentNode)ella.para();HOLA[0].hace(vale_(id),{nace:true}); })();
  return { atras, fin(){ nH++;ro.disconnect(); } };
}
function BienvenidaArdilla(props){
  const raiz=useRef(null), vivo=useRef(null), datos=useRef(null);
  const [clave,setClave]=useState("");
  const [legal,setLegal]=useState(null);
  datos.current=Object.assign({},props,{legal:setLegal});
  useEffect(function(){
    ttEstilo();
    raiz.current.innerHTML=ttHolaHtml();
    const S=ttEscena(raiz.current), h=ttHola(S,function(){ return datos.current; },setClave);
    vivo.current=h;
    return function(){ h.fin(); S.fin(); };
  },[]);
  useBackClose(!!clave&&!legal,function(){ vivo.current.atras(); },clave);
  return React.createElement(React.Fragment,null,
    ReactDOM.createPortal(React.createElement("div",{className:"tt tt-hola",ref:raiz}),document.body),
    legal && ReactDOM.createPortal(React.createElement(PrivacyPanel,{k:legal,z:130,showToast:props.showToast,onClose:function(){ setLegal(null); }}),document.body));
}
