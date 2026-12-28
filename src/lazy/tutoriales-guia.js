/* LA GUÍA: el foco, el bocadillo y la ardilla que va de un sitio a otro. No sabe de tutoriales ni guarda nada: recibe una lista de
   pasos y pregunta a su dueño cómo se cambia de pantalla (`o.ir`), cómo se abre una hoja (`o.abre`) y qué barra de abajo hay (`o.barra`).
   Un paso: `{n, pag, capa, foco(), aro(), m, r, am, ar, lx, como:'sobre'|'centro', x(F), suelo(F), t(), b(), solo, antes(), tras(), deshace(), va(), toca(el), tocalo, manten}`.
   `foco` y `aro` pueden apuntar a la app de verdad (el «+», tu círculo): se mide donde se ve. */
function ttCapas(){
  const f='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  return '<div class="foco" aria-hidden="true"><div class="f-g"><i class="ph"></i><i class="ph"></i><i class="pv"></i><i class="pv"></i><i class="es" style="--c:100% 100%"></i><i class="es" style="--c:0 100%"></i><i class="es" style="--c:100% 0"></i><i class="es" style="--c:0 0"></i></div><div class="aro"></div></div>'
    +'<div class="prueba" aria-hidden="true">'+t("tt_prueba")+'</div>'
    +'<div class="boc" role="dialog" aria-live="polite" aria-label="'+t("tt_boc")+'"><div class="boc-c"><div class="boc-t"></div><div class="boc-b"></div><div class="boc-f"><button type="button" class="atr" aria-label="'+t("v4_back")+'">'+f+'</button><div class="pt"></div><button type="button" class="sal">'+t("tt_saltar")+'</button><button type="button" class="sig"></button></div><i class="pico"></i></div></div>'
    +'<div class="tt-confe" aria-hidden="true"></div><div class="tt-vuelo" aria-hidden="true"></div>';
}
function ttGuia(S,o){
  const {raiz,$,quieto,espera,entre,ancho,alto,donde,ahora,ella,vuelo}=S, LARGO=3000, DESLIZA="cubic-bezier(.32,.72,.18,1)";
  const caja=$(".f-g"), fg=[...caja.children], foco=$(".foco"), aro=$(".aro"), boc=$(".boc"), bocC=$(".boc-c"), bSig=$(".sig"), bAtr=$(".boc .atr"), bSal=$(".sal");
  let H=null, G=0, T=null, iP=0, listo=false, tId=0, pend=null;
  /* rectángulo de uno o varios elementos, con margen y sin salirse */
  const mide=(els,m=8,r=22)=>{ let x=1e4,y=1e4,X=-1e4,Y=-1e4; for(const e of [].concat(els)){ const[a0,b0]=donde(e),a=a0-e.clientLeft,b=b0-e.clientTop; x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a+e.offsetWidth);Y=Math.max(Y,b+e.offsetHeight); }
    x=Math.max(5,x-m);y=Math.max(5,y-m);X=Math.min(ancho()-5,X+m);Y+=m;r=Math.min(r,(X-x)/2,(Y-y)/2);return{x,y,w:X-x,h:Y-y,r}; };
  const tapas=h=>{ const x=h.x,y=h.y,X=x+h.w,Y=y+h.h,r=h.r+1,k=`scale(${(r/100).toFixed(4)})`,v=`scale(1,${((h.h+4)/100).toFixed(4)})`;
    return[`translate(-400px,${y-LARGO}px)`,`translate(-400px,${Y}px)`,`translate(${x-LARGO}px,${y-2}px) ${v}`,`translate(${X}px,${y-2}px) ${v}`,`translate(${x-1}px,${y-1}px) ${k}`,`translate(${X+1-r}px,${y-1}px) ${k}`,`translate(${x-1}px,${Y+1-r}px) ${k}`,`translate(${X+1-r}px,${Y+1-r}px) ${k}`]; };
  /* el foco nunca salta: se estira y se desliza de un sitio a otro */
  const lleva=(h,ms=430)=>{ const on=foco.classList.contains("on"); if(!h){ const q=H||{x:ancho()/2,y:alto()*.4,w:0,h:0}; h={x:q.x+q.w/2,y:q.y+q.h/2,w:0,h:0,r:0}; }
    const de=on?fg.map(e=>getComputedStyle(e).transform):null,a=tapas(h);H=h;
    fg.forEach((e,i)=>{ e.getAnimations().forEach(x=>x.cancel());e.style.transform=a[i];if(de&&ms&&!quieto)e.animate([{transform:de[i]},{transform:a[i]}],{duration:ms,easing:DESLIZA}); });
    if(quieto&&on)caja.animate([{opacity:0},{}],{duration:260});foco.classList.add("on"); };
  const ponAro=h=>{ aro.classList.remove("on","ya");if(!h)return;aro.style.cssText=`width:${h.w}px;height:${h.h}px;border-radius:${h.r}px;--p:translate(${h.x}px,${h.y}px)`;void aro.offsetWidth;aro.classList.add("on"); };
  const late=()=>{ aro.classList.remove("ya");void aro.offsetWidth;aro.classList.add("ya");setTimeout(()=>aro.classList.remove("ya"),1300);ella.insiste();if(!H||!H.w)bocC.animate([{transform:"none"},{transform:"scale(1.03)"},{transform:"none"}],{duration:260,easing:"ease-in-out"}); };
  const calla=async()=>{ clearTimeout(tId);listo=false;aro.classList.remove("on","ya");if(!boc.classList.contains("on"))return;const op=getComputedStyle(bocC).opacity;bocC.getAnimations().forEach(a=>a.cancel());bocC.style.opacity=0;boc.style.pointerEvents="none";
    if(op>0)await bocC.animate([{opacity:op},{opacity:0,transform:quieto?"none":"scale(.97)"}],{duration:110,easing:"ease-in"}).finished.catch(()=>{});boc.classList.remove("on"); };
  /* un paso suelto acaba donde acaba él; el resto sigue */
  const queda=()=>{ const p=T.pasos[iP],s=T.pasos[iP+1];return!!s&&(!T.suelto||s.n===p.n); };
  const avanza=()=>queda()?pasa(iP+1):termina(T.suelto?{hoja:true}:{hecho:true});
  const anterior=()=>{ let i=iP-1;while(i>0&&T.pasos[i].solo)i--;return i; };
  const rellena=p=>{ const de=G;$(".boc-t").innerHTML=p.t();const b=$(".boc-b"),bs=p.b?p.b():[];b.innerHTML="";b.className="boc-b"+(bs.length===2&&bs[0][0].length<17?" dos":"");b.style.flexDirection=bs.length&&!b.classList.contains("dos")?"column":"";
    bs.forEach(([x,f],i)=>{ const e=document.createElement("button");e.className="btn "+(i?"gho":"pri");e.textContent=x;e.type="button";/* Se ve un pelo antes de que ella llegue: el toque de ese hueco se guarda, no se pierde. Solo el de su paso: al desvanecerse, un segundo Intro saltaba el siguiente (28/12/2026). */ e.onclick=()=>{ if(listo)f();else if(de===G)pend=f; };b.append(e); });
    const u=!!T.suelto;bSal.hidden=u;$(".boc-f").hidden=!!p.b;$(".boc .pt").innerHTML=u?"":Array.from({length:T.puntos},(_,k)=>`<i class="${k<p.n?"ya":k===p.n?"si":""}"></i>`).join("");bAtr.disabled=u||iP===0;bSig.textContent=queda()?t("tt_sig"):t("tt_listo");
    return boc.offsetHeight; };
  const asoma=L=>{ boc.style.transform=`translate(${L.bx}px,${L.by}px)`;boc.style.pointerEvents="";boc.classList.toggle("arriba",L.pico==="bajo");
    const w=boc.offsetWidth,px=entre(L.px-L.bx,28,w-28);$(".pico").style.left=(px-8)+"px";bocC.style.transformOrigin=`${px}px 100%`;boc.classList.add("on");bocC.style.opacity=1;
    bocC.animate(quieto?[{opacity:0},{opacity:1}]:[{opacity:0,transform:"translateY(8px) scale(.9)"},{opacity:1,offset:.45},{opacity:1,transform:"none"}],{duration:quieto?180:290,easing:"cubic-bezier(.3,1.35,.5,1)"}); };
  /* dónde va todo: primero lo iluminado, luego ella y luego el bocadillo. Con lo iluminado abajo, al revés */
  const talla=()=>alto()<700?90:110;
  const fondo=()=>{ const b=o.barra();return b?donde(b)[1]-(alto()<640?-12:8):alto()-16; };
  const coloca=(p,F,A0,bh)=>{ const w=ancho(),h=alto(),bw=boc.offsetWidth,bx=(w-bw)/2,a=F?talla():Math.round(entre((h-bh)*.44,140,206)),pies=.93*a,techo=1.075*a;
    if(!F||p.como==="centro"){ const y=Math.max(30,(h-bh-techo)*.46);return{bx,by:y+techo,px:w/2,ella:{a,x:w/2-a*.5,y:y+techo+2-pies,lado:1},pisa:true}; }
    /* Encima de la hoja no cabe (la de Apuntar llega casi arriba): debajo de lo señalado y, si tampoco, encima de ello. */
    let sobre=p.como==="sobre";
    if(sobre&&p.capa&&F.y+4-techo-13-bh<28){ F=A0;sobre=F.y+F.h+techo+7+bh>h-16; }
    if(sobre){ const cx=p.x?p.x(F,a):F.x+F.w*.76,suelo=p.suelo?p.suelo(F):F.y+4,y=suelo-pies,by=suelo-techo-13-bh;return{bx:entre(cx-bw*.5,14,w-bw-14),by:Math.max(28,by),px:cx-a*.06,pico:"bajo",ella:{a,x:cx-a*.5,y,lado:p.lado||(A0.x+A0.w/2<=cx?1:-1)}}; }
    let by=F.y+F.h+techo+7;const max=fondo()-bh;if(by>max)by=Math.max(max,F.y+F.h+a*.72);const cx=bx+bw*(p.lx||.77);return{bx,by,px:cx,ella:{a,x:cx-a*.5,y:by+3-pies,lado:A0.x+A0.w/2<=cx?1:-1},pisa:true}; };
  const tiempo=B=>{ const[x,y]=ahora(ella.caja),[ex,ey]=donde(B.e||vuelo);return Math.round(entre(330+.34*Math.hypot(ex+B.x-x,ey+B.y-y),360,540)); };
  /* Lo de la app llega tarde (una hoja que se monta) y moviéndose (sube): se mide cuando existe y lleva tres fotogramas quieto.
     Una hoja aún entera bajo la pantalla no está quieta, está por subir: medida ahí, el globo se ponía encima de ella (28/12/2026). */
  const asienta=async p=>{ const lista=()=>[].concat(p.foco?p.foco():[],p.aro?p.aro():[]), t0=performance.now(); let antes="",n=0;
    for(;;){ const l=lista(), bien=l.every(e=>e&&e.isConnected&&e.offsetWidth>0); if(bien&&l.every(e=>raiz.contains(e))) return true;
      const h=bien&&!(p.capa&&l[0]&&ahora(l[0])[1]>=alto()-1)?l.map(e=>ahora(e).map(v=>v.toFixed(1)).join()).join(";"):""; n=h&&h===antes?n+1:0; antes=h;
      if(n>=3) return true; if(performance.now()-t0>1600) return bien;
      await new Promise(r=>requestAnimationFrame(r)); if(!S.viva()||!T) return false; } };
  const luces=p=>{ let F=mide(p.foco(),p.m,p.r);if(p.capa)F={x:-1,y:F.y+(p.m??8),w:ancho()+2,h:alto()-F.y+60,r:27};const s=T.sena;return[F,s&&s[0].isConnected?mide(...s):p.aro?mide(p.aro(),p.am??5,p.ar??18):F]; };
  /* Lo de la app puede moverse con el paso ya puesto (al escribir el concepto, la hoja saca las subcategorías y crece): la luz va detrás. */
  const persigue=(p,id)=>{ let antes="";const tic=()=>{ if(id!==G||!S.viva())return;setTimeout(tic,140);if(!listo)return;const e=[].concat(p.foco(),p.aro?p.aro():[]);if(!e.every(x=>x&&x.isConnected))return;
      const [F,A]=luces(p),h=[F.x,F.y,F.w,F.h,A.x,A.y,A.w,A.h].map(Math.round).join();if(antes&&h!==antes)T.mueve=1;else if(T.mueve){ T.mueve=0;lleva(F,260);T.aro=A;ponAro(A);apunta(A); }antes=h; };tic(); };
  /* de un paso a otro */
  async function pasa(i){ pend=null;const id=++G,p=T.pasos[i],vale=()=>id===G&&S.viva();iP=i;T.sena=null;ella.baja(120);await calla();if(!vale())return;
    if(p.capa!==T.capa){ T.capa=p.capa;o.abre(p.capa); }
    if(p.pag!==T.pag){ T.pag=p.pag;o.ir(p.pag); }
    if(p.antes)p.antes();
    const hay=await asienta(p);if(!vale())return;if(!hay)return termina({salta:true});
    const bh=rellena(p);let F=null,A=null;
    if(p.foco)[F,A]=luces(p);
    const L=coloca(p,F,A||{x:0,w:0},bh);lleva(F);T.aro=A;
    const ms=tiempo(L.ella),llega=ella.ve(L.ella,{ms,alto:22});if(L.pisa){ await espera(quieto?0:ms*.52);if(!vale())return;asoma(L);if(!await llega||!vale())return;if(!quieto)bocC.animate([{transform:"none"},{transform:"translateY(4px) scale(1.012,.985)",offset:.4},{transform:"none"}],{duration:260,easing:"ease-out"}); }
    else{ if(!await llega||!vale())return;asoma(L); }
    ponAro(A);listo=true;if(A){ apunta(A);if(p.capa){ T.mueve=luces(p)[1].y!==A.y;persigue(p,id); } }if(p.tras)p.tras(vale);quietud();if(pend&&vale()){ const f=pend;pend=null;f(); } }
  /* mira y señala lo iluminado, por el lado que tenga más cerca */
  const apunta=A=>{ const[x,y,w]=ahora(ella.caja),cx=x+w/2,X=entre(cx-w*.9*ella.lado,A.x+14,A.x+A.w-14),Y=A.y+A.h/2;ella.mira(X,Y);ella.senala(X,Y); };
  /* si pasan 6 s sin tocar, un gesto hacia el botón: lo mira, lo señala y el botón contesta. Si hay que tocar algo iluminado, hacia eso */
  const pista=()=>{ const p=T.pasos[iP],b=p.b?$(".boc-b button"):p.toca||p.tocalo?null:bSig;if(!b)return late();const id=G,[bx,by,bw]=ahora(b),x=bx+bw*.34,y=by+b.offsetHeight/2;ella.baja(110);ella.mira(x,y);
    if(!quieto){ setTimeout(()=>{ if(id===G&&listo){ ella.senala(x,y);ella.insiste(); } },150);b.animate([1,1.08,1,1.08,1].map(k=>({transform:`scale(${k})`,easing:"ease-in-out"})),{duration:860,delay:330}); }
    setTimeout(()=>{ if(id!==G||!T||!listo)return;ella.baja();if(T.aro)setTimeout(()=>{ if(id===G&&T&&listo&&T.aro)apunta(T.aro); },170);else ella.endereza(); },1750); };
  const quietud=()=>{ clearTimeout(tId);tId=setTimeout(()=>{ if(T&&listo&&S.viva()){ if(!document.hidden)pista();quietud(); } },6000); };
  const sigue=()=>{ if(!T||!listo)return;const p=T.pasos[iP];p.va?p.va():avanza(); };
  const vuelve=()=>{ if(!T)return;const i=anterior();if(i>=0){ if(T.pasos[i].deshace)T.pasos[i].deshace();pasa(i); } };
  bSig.onclick=sigue;bAtr.onclick=vuelve;bSal.onclick=()=>termina({salta:true});
  /* Con la guía puesta solo cuenta tocar lo iluminado; fuera, ella vuelve a señalarlo. La capa se queda TODOS los toques: a la app de debajo
     no le llega ninguno, y lo que se pulsa de verdad en ella (una tecla, una forma de pago) lo pulsa la guía. */
  const alTocar=e=>{ if(!T||e.target.closest(".boc"))return;e.stopPropagation();e.preventDefault();if(!listo)return;quietud();const p=T.pasos[iP];if(e.target.closest(".foco"))return H&&!H.w&&!p.b?sigue():late();
    if(!p.toca)return sigue();
    let el=e.target;if(el===raiz)el=document.elementsFromPoint(e.clientX,e.clientY).find(x=>!raiz.contains(x))||el;p.toca(el); };
  const alPulsar=e=>{ if(!T||e.isComposing)return;const n=e.key;if(n==="Tab"){ mcTabTrap(e,boc);return; }
    if(n==="Escape")termina({salta:true});else if(n==="ArrowRight")sigue();else if(n==="ArrowLeft"&&!bAtr.disabled)vuelve();else return;e.preventDefault();e.stopPropagation(); };
  /* Donde un paso pide mantener pulsado, con un toque corto también vale: quien no puede sostener el dedo no se queda parado. */
  let tMan=0;
  const alBajar=e=>{ clearTimeout(tMan);if(T&&listo&&T.pasos[iP].manten&&!e.target.closest(".boc,.foco"))tMan=setTimeout(()=>{ if(T&&listo)T.pasos[iP].toca(e.target); },GX_LARGA_MS); }, alSoltar=()=>clearTimeout(tMan);
  raiz.addEventListener("pointerdown",alBajar,true);["pointerup","pointercancel"].forEach(n=>raiz.addEventListener(n,alSoltar,true));raiz.addEventListener("contextmenu",e=>{ if(T)e.preventDefault(); });
  raiz.addEventListener("click",alTocar,true);document.addEventListener("keydown",alPulsar,true);
  /* Se recuerda lo señalado: si al tocar crece la hoja, `persigue` vuelve a medir y devolvía el aro al del principio del paso. */
  const marca=(e,m=4,r=20)=>{ T.sena=[e,m,r];const A=T.aro=mide(e,m,r);ponAro(A);ella.toque();apunta(A);quietud(); };
  const empieza=(id,juego,q={})=>{ clearTimeout(tId);T={id,puntos:juego.puntos,pasos:juego.pasos,suelto:q.suelto,capa:undefined,pag:undefined};raiz.classList.add("guia");return pasa(q.desde||0); };
  /* quita la guía sin dejar rastro */
  const recoge=()=>{ G++;T=null;listo=false;pend=null;clearTimeout(tId);raiz.classList.remove("guia");foco.classList.remove("on");aro.classList.remove("on","ya");bocC.getAnimations().forEach(a=>a.cancel());bocC.style.opacity=0;boc.classList.remove("on");o.abre(undefined); };
  const termina=(r={})=>{ const q=T;if(!q)return;recoge();o.acaba(q.id,r); };
  return { empieza, termina, avanza, late, marca, talla, fondo, id:()=>G, activo:()=>!!T, listo:()=>listo, ocupa:()=>{ if(!listo)return false;listo=false;clearTimeout(tId);return true; },
    fin(){ clearTimeout(tId);clearTimeout(tMan);T=null;G++;document.removeEventListener("keydown",alPulsar,true); } };
}
