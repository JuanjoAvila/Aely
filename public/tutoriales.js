/* LA ARDILLA QUE ENSEÑA (24/12/2026): la primera apertura y los tutoriales comparten esta escena. Ella es una sola: va a cualquier sitio
   de un salto, se da la vuelta, mira y señala. Los tiempos y las fórmulas son los de la maqueta aprobada (entrega 3): no se tocan a ojo.
   Solo `transform` y `opacity`. `ttEscena(raiz)` vive lo que vive la capa: al desmontarla, `fin()` corta sus bucles. */
var TT_TIRA={piensa:{n:9,cab:7},guarda:{n:13,cab:-15},mira:{n:21,cab:-24}}, ttImg={}, ttCarga=null;
/* Las tiras se piden una vez por visita. Decodificadas a mapa de bits: pintarlas desde el `<img>` descodificaba en mitad del primer salto. */
function ttCargadas(){
  if(!ttCarga) ttCarga=Promise.all(["pelo","piensa","guarda","mira"].map(function(k){
    const i=new Image(); i.src="ardilla-"+k+".webp";
    return i.decode().then(function(){ return createImageBitmap(i).catch(function(){ return i; }); }).then(function(b){ ttImg[k]=b; },function(){ ttCarga=null; });
  }));
  return ttCarga;
}
/* Mover un nodo sin cortarle las animaciones donde el navegador sabe hacerlo. */
function ttMuda(p,e){ if(e.parentNode===p) return; try{ if(p.moveBefore&&e.isConnected) return p.moveBefore(e,null); }catch(_){} p.append(e); }
/* Salto de verdad: sube `p` por encima del punto más alto y cae. `u` de 0 a 1. */
function ttArco(D,p){ const H=Math.max(0,-D)+p, v=2*H+2*Math.sqrt(H*(H+D)), g=D+v; return u=>-v*u+g*u*u; }

function ttEscena(raiz){
  let vivo=true;
  const quieto=mcReduced(), viva=()=>vivo, espera=ms=>new Promise(r=>setTimeout(r,ms));
  const $=s=>raiz.querySelector(s), $$=s=>[...raiz.querySelectorAll(s)];
  const suave=u=>u*u*(3-2*u), entre=(v,a,b)=>Math.max(a,Math.min(b,v)), claro=()=>document.documentElement.dataset.theme==="light";
  const ancho=()=>raiz.clientWidth, alto=()=>raiz.clientHeight, TIRA=TT_TIRA, cargadas=ttCargadas, muda=ttMuda, arco=ttArco;
  const vuelo=$(".tt-vuelo"), confe=$(".tt-confe");
  /* Las medidas van en px de la capa: con letra pequeña el body lleva `zoom` y `getBoundingClientRect` da px de pantalla. */
  const ahora=e=>{ const r=e.getBoundingClientRect(), m=raiz.getBoundingClientRect(), z=m.width/raiz.clientWidth||1; return[(r.left-m.left)/z,(r.top-m.top)/z,r.width/z,r.height/z]; };
  /* Lo de dentro de la capa, en reposo: sin contar lo que se esté moviendo. Lo de la app, donde se ve. */
  const donde=e=>{ if(!raiz.contains(e)){ const[x,y]=ahora(e); return[x+e.clientLeft,y+e.clientTop]; }
    let x=e.clientLeft, y=e.clientTop; while(e&&e!==raiz){ x+=e.offsetLeft; y+=e.offsetTop; if(e.scrollTop) y-=e.scrollTop; const p=e.offsetParent; if(p&&p!==raiz){ x+=p.clientLeft; y+=p.clientTop; } e=p; } return[x,y]; };

  class Ardilla{
   constructor(){this.t='mira';this.p=0;this.cara='';this.n=0;this.nv=0;this.e=0;this.g=0;this.lado=1;this.k=0;
    const c=this.caja=document.createElement('span');c.className='ella';c.innerHTML='<span class="ard" style="--a:156px"></span>';const e=this.el=c.firstChild;
    e.innerHTML=`<span class="ard-lado"><span class="ard-salto"><span class="ard-aire"><span class="ard-hueco"><span class="ard-cola"><span class="ard-mece"><canvas class="ard-pelo" width="209" height="366"></canvas></span></span></span><canvas class="ard-cv"></canvas><span class="ard-cab"><span class="ard-mira"><i class="ard-ojo"></i><svg class="ard-feliz" viewBox="0 0 22 13"><path d="M2.5 11.5Q11 -3.5 19.5 11.5" fill="none" stroke="var(--ojo,#0A0A0C)" stroke-width="4.4" stroke-linecap="round"/></svg></span><i class="ard-comp"></i></span><svg class="ard-pata" viewBox="0 0 54 20"><defs><linearGradient id="ttpat" x1="0" y1="0" x2="0" y2="1"><stop offset=".3" stop-color="var(--pa,#fff)"/><stop offset="1" stop-color="var(--pb,#D3D6DE)"/></linearGradient><linearGradient id="ttpam" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="54" y2="0"><stop offset=".46" stop-color="#fff"/><stop offset=".9" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="ttpmk" maskUnits="userSpaceOnUse" x="-4" y="-4" width="60" height="28"><path d="M-4-4h60v28h-60z" fill="url(#ttpam)"/></mask></defs><g mask="url(#ttpmk)"><path d="M54 2.800C42 3 29 4.600 19 3.700C15 2.500 11.500 2.300 8.800 2.500A7.500 7.500 0 0 0 8.800 17.500C12 17.700 15.500 17.300 19 16.600C29 15.700 42 17.200 54 17.400Z" fill="url(#ttpat)" stroke="var(--pc,rgba(24,28,44,.13))" stroke-width="1.600" paint-order="stroke"/></g></svg></span></span></span>`;
    const q=x=>e.querySelector(x);this.giro=q('.ard-lado');this.salto=q('.ard-salto');this.cola=q('.ard-cola');this.cab=q('.ard-cab');this.ojo=q('.ard-ojo');this.mirada=q('.ard-mira');this.pata=q('.ard-pata');this.fun=[...e.querySelectorAll('#ttpam stop')];
    this.pc=q('.ard-pelo').getContext('2d');this.cv=q('.ard-cv');const w=Math.round(156*Math.min(2.4,Math.max(2,devicePixelRatio||1)));this.cv.width=this.cv.height=w;this.cx=this.cv.getContext('2d');this.cx.imageSmoothingQuality='high';
    cargadas().then(()=>{if(!viva())return;this.pinta(1);this.pintaCola(1);});this.vive();}
   /* en claro es verde sobre lo claro y blanca sobre lo oscuro: se tiñe por el camino, nunca de golpe */
   tinta(cx,img,...a){cx.drawImage(img,...a);if(this.k<.01)return;const k=this.k,m=(x)=>Math.round(255+(x-255)*k);cx.globalCompositeOperation='multiply';cx.fillStyle=`rgb(${m(38)},${m(112)},${m(74)})`;cx.fillRect(a[4],a[5],a[6],a[7]);cx.globalCompositeOperation='destination-in';cx.drawImage(img,...a);cx.globalCompositeOperation='source-over';}
   color(k){if(k===this.k)return;this.k=k;const o=k>.5,s=this.el.style;s.setProperty('--ojo',o?'#F2F6F2':'#0A0A0C');s.setProperty('--pa',o?'#26704A':'#fff');s.setProperty('--pb',o?'#1B5338':'#D3D6DE');s.setProperty('--pc',o?'#1D5A3B':'rgba(24,28,44,.13)');this.pinta(1);this.pintaCola(1);}
   pinta(ya){const t=TIRA[this.t],i=Math.round(this.p*(t.n-1)),w=this.cv.width;if(ttImg[this.t]&&(ya||this.f!==this.t+i)){this.f=this.t+i;this.cx.clearRect(0,0,w,w);this.tinta(this.cx,ttImg[this.t],(i%4)*348,(i>>2)*348,348,348,0,0,w,w);}
    this.cab.style.transform=`rotate(${(t.cab*this.p).toFixed(2)}deg)`;this.giraCola();}
   giraCola(){this.cola.style.transform=`rotate(${this.g.toFixed(2)}deg)`;}
   pintaCola(ya){const i=Math.round(this.e*5);if(ttImg.pelo&&(ya||this.fe!==i)){this.fe=i;this.pc.clearRect(0,0,209,366);this.tinta(this.pc,ttImg.pelo,i*209,0,209,366,0,0,209,366);}this.giraCola();}
   hasta(p,ms){const id=++this.n,de=this.p,t0=performance.now();return new Promise(r=>{if(quieto||!ms){this.p=p;this.pinta();return r();}
     const paso=()=>{if(id!==this.n)return r();const u=Math.min(1,(performance.now()-t0)/ms);this.p=de+(p-de)*suave(u);this.pinta();u<1?requestAnimationFrame(paso):r();};paso();});}
   async pose(t,p,ms=320){if(this.t!==t){if(this.p>.01){const id=this.n+1;await this.hasta(0,Math.min(200,ms*.6));if(this.n!==id)return;}this.t=t;}await this.hasta(p,ms);}
   parpadea(cara){const c=()=>{if(cara!==undefined){this.el.classList.remove('t-feliz');if(cara)this.el.classList.add('t-'+cara);}};if(cara!==undefined)this.cara=cara;
    if(quieto){c();return;}
    this.ojo.animate([{transform:'rotate(-13.45deg)'},{transform:'rotate(-13.45deg) scale(1.15,.1)'},{transform:'rotate(-13.45deg)'}],{duration:170,easing:'ease-in-out'});setTimeout(c,85);}
   /* de un sitio a otro, siempre ella: sale de donde esté, aunque la pillen a medio salto.
      B = {e: dónde vive (por defecto, libre), a: tamaño, x, y, lado: 1 mira a la izquierda y -1 a la derecha, k: 1 verde (solo en claro)} */
   tr(x,y,w){return`translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${(w/156).toFixed(4)})`;}
   pon(B){this.B=B;const k=B.k&&claro()?1:0;muda(B.e||vuelo,this.caja);this.caja.style.transform=this.tr(B.x,B.y,B.a);if(B.lado)this.vuelta(B.lado,0);this.color(k);}
   /* se queda donde esté, suelta */
   para(){const a=ahora(this.caja);this.nv++;if(this.av){this.av.cancel();this.av=null;}this.pon({a:a[2],x:a[0],y:a[1],k:this.k>.5});}
   /* corta lo que estuviera haciendo */
   quieta(){this.nv++;this.av=null;for(const e of [this.caja,this.salto,this.pata,this.cola,this.giro])e.getAnimations().filter(a=>!a.animationName).forEach(a=>a.cancel());this.pata.style.opacity=0;this.endereza(0);clearTimeout(this.tf);if(this.cara)this.parpadea('');}
   vuelta(l,ms=170,z=0){if(l===this.lado)return;const de=this.lado;this.lado=l;this.giro.style.transform=l<0?'scaleX(-1)':'';if(ms&&!quieto)this.giro.animate([{transform:`scaleX(${de})`},{transform:`scaleX(${l})`}],{duration:ms,delay:z,fill:'backwards',easing:'ease-in-out'});}
   async ve(B,o={}){const id=++this.nv,E0=B.e||vuelo,a=ahora(this.caja),[bx,by]=donde(E0),b=[bx+B.x,by+B.y,B.a],k1=B.k&&claro()?1:0,k0=this.k;this.B=B;this.baja(120);
    if(quieto){this.pon(B);this.caja.animate([{opacity:0},{opacity:1}],{duration:200});return true;}
    if(this.av)this.av.cancel();muda(vuelo,this.caja);this.endereza();
    const D=b[1]-a[1],X=b[0]+B.a/2-a[0]-a[2]/2,y=arco(D,Math.min(o.alto??18,Math.max(5,Math.min(a[1],b[1])-3))),T=o.ms||Math.round(entre(330+.34*Math.hypot(X,D),360,560)),N=18,K=[];
    for(let i=0;i<=N;i++){const u=i/N,w=a[2]+(b[2]-a[2])*u;K.push({transform:this.tr(a[0]+a[2]/2+X*u-w/2,a[1]+y(u),w)});}
    this.caja.style.transform=this.tr(...b);const z=70;this.av=this.caja.animate(K,{duration:T,delay:z,fill:'backwards'});
    if(B.lado&&B.lado!==this.lado)this.vuelta(B.lado,T*.36,z+T*.24);
    if(k0!==k1){const t0=performance.now(),paso=()=>{if(id!==this.nv)return;const u=entre((performance.now()-t0-z)/T,0,1);this.color(k0+(k1-k0)*u);if(u<1)requestAnimationFrame(paso);};paso();}
    const L=z+T+240,O=t=>t/L,E=(x,y,t,g,o)=>({transform:`rotate(${g}deg) scale(${x},${y})`,offset:t,easing:o||'ease-in-out'}),incl=entre(-X/22,-9,9)*this.lado;
    this.salto.animate([E(1,1,0,0,'ease-out'),E(1.09,.88,O(z),0),E(.93,1.08,O(z+T*.34),incl),E(.98,1.03,O(z+T*.92),0,'ease-out'),E(1.11,.87,O(z+T+70),0),E(.98,1.025,O(z+T+155),0),E(1,1,1,0)],{duration:L});
    this.eriza(.8,160);setTimeout(()=>this.eriza(0,520),z+T);
    try{await this.av.finished;}catch(_){return false;}
    if(id!==this.nv)return false;this.av=null;this.pon(B);return true;}
   /* de un sitio a otro sin cruzar la pantalla: aquí se va y allí ya está sentada */
   async aparece(B){const id=++this.nv;if(this.av){this.av.cancel();this.av=null;}this.baja(80);this.endereza(80);if(!quieto)await this.caja.animate([{opacity:1},{opacity:0}],{duration:90,easing:'ease-in'}).finished.catch(()=>{});if(id!==this.nv)return false;
    this.pon(B);this.caja.animate([{opacity:0},{opacity:1}],{duration:190});if(!quieto)this.salto.animate([{transform:'scale(.9)'},{transform:'scale(1.04,1.02)',offset:.6},{transform:'none'}],{duration:280,easing:'ease-out'});return true;}
   /* mira y señala un punto (coordenadas de la capa) */
   mira(x,y){if(quieto)return;const[a0,b0,w]=ahora(this.caja),l=this.lado,dx=(a0+w*(l>0?.36:.64)-x)*l,dy=y-(b0+w*.42),an=Math.atan2(dy,dx)*180/Math.PI,h=Math.hypot(dx,dy)||1;this.reposo=false;if(this.cara)this.parpadea('');
    this.mirada.style.transform=`translate(${(-dx/h*2).toFixed(2)}%,${(dy/h*1.8).toFixed(2)}%)`;
    if(dy>w*.3)return this.pose('guarda',entre(dy/h*.75,.2,.7),260);return this.pose('mira',entre(.12+.88*(-an+18)/80,.05,1),300);}
   endereza(ms=200){this.mirada.style.transform='';this.reposo=true;if(this.p>.01)this.hasta(0,ms);}
   senala(x,y){const[a0,b0,w]=ahora(this.caja),l=this.lado,dx=(a0+w*(l>0?.36:.64)-x)*l,dy=b0+w*.61-y,g=Math.atan2(dy,dx)*180/Math.PI,an=entre(g,g>8?12:-48,25),s=this.pata.style,t=this.brazo(g>8);this.an=an;s.opacity=1;s.transform=t(an);
    if(!quieto)this.pata.animate([{opacity:0,transform:t(an-60)+' scale(.5)'},{opacity:1,offset:.25},{transform:t(an+7)+' scale(1.03)',offset:.62},{opacity:1,transform:t(an)}],{duration:330,easing:'cubic-bezier(.3,.7,.4,1)'});}
   /* hacia arriba, el brazo sale más largo y por debajo del hocico; si no, se pierde blanco sobre blanco */
   brazo(alto){this.fun[0].setAttribute('offset',alto?.66:.46);this.fun[1].setAttribute('offset',alto?.98:.9);return this.tp=alto?a=>`translate(14px,18px) rotate(${a}deg) scale(1.95,1.25)`:a=>`rotate(${a}deg)`;}
   baja(ms=160){const s=this.pata.style;if(s.opacity!=='1')return;s.opacity=0;if(!quieto)this.pata.animate([{opacity:1,transform:this.tp(this.an)},{opacity:0,transform:this.tp(this.an-50)+' scale(.6)'}],{duration:ms,easing:'ease-in'});}
   /* si no tocas, insiste: dos toquecitos hacia lo iluminado */
   insiste(){if(quieto||this.av)return;const l=-4,E=(x,y,o)=>({transform:`translate(${x}%,${y}%)`,offset:o,easing:'ease-in-out'});this.salto.animate([E(0,0,0),E(l,-8,.22),E(0,0,.44),E(l,-8,.66),E(0,0,1)],{duration:820});
    if(this.pata.style.opacity==='1'){const a=this.an;this.pata.animate([a,a+8,a-4,a+8,a].map(g=>({transform:this.tp(g),easing:'ease-in-out'})),{duration:820});}this.menea();}
   saluda(){if(quieto)return;const s=this.pata.style,t=this.brazo(true);this.an=20;s.opacity=1;s.transform=t(20);this.pata.animate([{opacity:0,transform:t(-34)+' scale(.5)'},{opacity:1,transform:t(27),offset:.2},{transform:t(0),offset:.36},{transform:t(27),offset:.52},{transform:t(0),offset:.68},{transform:t(27),offset:.84},{opacity:1,transform:t(20)}],{duration:1300,easing:'ease-in-out'}).finished.then(()=>this.baja(),()=>{});}
   /* la cola: 0 suelta, 1 erizada */
   eriza(v,ms=200){if(quieto)return;const id=this.ne=(this.ne||0)+1,de=this.e,g0=this.g,g1=v>.02?7-13*v:0,t0=performance.now(),paso=()=>{if(id!==this.ne)return;const u=Math.min(1,(performance.now()-t0)/ms),k=suave(u);this.e=de+(v-de)*k;this.g=g0+(g1-g0)*k;this.pintaCola();if(u<1)requestAnimationFrame(paso);};paso();}
   feliz(ms=1500){this.endereza();if(this.cara!=='feliz')this.parpadea('feliz');clearTimeout(this.tf);this.tf=setTimeout(()=>{if(this.cara==='feliz')this.parpadea('');},ms);}
   piensa(p=1,ms=260){this.reposo=false;return this.pose('piensa',p,ms);}
   /* pisa algo: baja de golpe, aprieta y rebota */
   pisa(){if(quieto)return Promise.resolve();const E=(t,x,y,o,e)=>({transform:`translateY(${t}%) scale(${x},${y})`,offset:o,easing:e});return this.salto.animate([E(0,1,1,0,'ease-out'),E(-13,.96,1.07,.36,'cubic-bezier(.6,0,.9,.5)'),E(4,1.12,.86,.62,'ease-out'),E(0,.98,1.03,.82,'ease-in-out'),E(0,1,1,1)],{duration:430}).finished.catch(()=>{});}
   menea(){if(quieto)return;this.cola.animate([0,12,-4,12,-4,9,0].map(g=>({transform:`rotate(${g}deg)`,easing:'ease-in-out'})),{duration:1250});}
   toque(){if(quieto||this.av)return;this.salto.animate([{transform:'none'},{transform:'scale(1.05,.94)',offset:.35},{transform:'scale(.985,1.02)',offset:.7},{transform:'none'}],{duration:360,easing:'ease-in-out'});}
   /* tres maneras de celebrar */
   voltereta(){this.feliz(1900);if(quieto)return Promise.resolve();const E=(t,g,x,y,o,e)=>({transform:`translateY(${t}%) translateY(-43%) rotate(${g}deg) translateY(43%) scale(${x},${y})`,offset:o,easing:e});this.eriza(1,140);setTimeout(()=>this.eriza(0,600),760);
    return this.salto.animate([E(0,0,1,1,0,'ease-out'),E(0,0,1.12,.84,.13,'cubic-bezier(.2,.6,.5,1)'),E(-46,-150,.97,1.05,.4,'linear'),E(-46,-215,.97,1.05,.48,'cubic-bezier(.5,0,.8,.5)'),E(0,-360,1,1,.76,'ease-out'),E(0,-360,1.13,.85,.84,'ease-in-out'),E(0,-360,.98,1.03,.92,'ease-in-out'),E(0,-360,1,1,1)],{duration:1020}).finished.catch(()=>{});}
   saltitos(){this.feliz(1900);if(quieto)return Promise.resolve();const E=(t,x,y,o,g=0)=>({transform:`translateY(${t}%) rotate(${g}deg) scale(${x},${y})`,offset:o,easing:t?'cubic-bezier(.5,0,.8,.5)':'cubic-bezier(.2,.6,.5,1)'});this.menea();
    return this.salto.animate([E(0,1,1,0),E(0,1.09,.89,.09),E(-22,.96,1.05,.24,7),E(0,1.08,.9,.39),E(-30,.96,1.06,.57,-7),E(0,1.1,.88,.75),E(-9,.99,1.01,.86),E(0,1,1,1)],{duration:1250}).finished.catch(()=>{});}
   colazo(){this.feliz(1700);if(quieto)return Promise.resolve();this.cola.animate([0,22,-14,24,-14,18,-6,0].map(g=>({transform:`rotate(${g}deg)`,easing:'ease-in-out'})),{duration:1200});return this.salto.animate([0,-5,5,-5,5,0].map(g=>({transform:`rotate(${g}deg)`,easing:'ease-in-out'})),{duration:1100}).finished.catch(()=>{});}
   async vive(){if(quieto)return;while(viva()){await espera(1900+Math.random()*2300);if(!viva())return;if(document.hidden)continue;if(!this.cara)this.parpadea();if(Math.random()<.22){await espera(230);if(!this.cara)this.parpadea();}
     const g=Math.random();if(this.reposo&&!this.av&&this.p<.01){if(g<.3)this.menea();else if(g<.5){const id=this.n;await this.pose('piensa',.55,300);await espera(900);if(this.n===id+1&&this.reposo)this.hasta(0,320);}}}}
  }

  /* trocitos que vuelan: confeti y cosas de cada tutorial */
  const trozo=(html,css)=>{ const e=document.createElement("i"); e.innerHTML=html||""; e.style.cssText=css||""; confe.append(e); return e; };
  const confeti=()=>{if(quieto)return;const[x,y,w]=ahora(ella.caja),C=['--mint','--blue','--tan','--coral','--text'];for(let i=0;i<30;i++){const a=-Math.PI*(.08+.84*((i*7)%30)/29),v=110+((i*37)%90),dx=Math.cos(a)*v*1.15,dy=Math.sin(a)*v*1.25,g=((i*53)%360),e=trozo('',`background:var(${C[i%5]});${i%3?'':'border-radius:50%;height:8px'}`),X=x+w/2,Y=y+w*.42,t=(p,q,r)=>`translate(${(X+p).toFixed(1)}px,${(Y+q).toFixed(1)}px) rotate(${r}deg)`;
   e.animate([{opacity:0,transform:t(0,0,g),easing:'cubic-bezier(.1,.7,.4,1)'},{opacity:1,offset:.08},{opacity:1,transform:t(dx,dy,g+160),offset:.42,easing:'cubic-bezier(.5,0,.9,.6)'},{opacity:1,offset:.8},{opacity:0,transform:t(dx*1.25,dy+250,g+420)}],{duration:1500+(i*41)%420,delay:420,fill:'backwards'}).finished.then(()=>e.remove(),()=>e.remove());}};
  const corro=(l)=>{if(quieto)return;const[x,y,w]=ahora(ella.caja);l.forEach((h,i)=>{const e=trozo(h,'width:auto;height:auto;font-size:25px;font-style:normal;line-height:1'),X=x+w/2-13+(i-(l.length-1)/2)*w*.62,Y=y+w*.82,E=(q,o,g,z,a)=>({opacity:a,transform:`translate(${X.toFixed(1)}px,${(Y-q).toFixed(1)}px) rotate(${g}deg) scale(${z})`,offset:o,easing:q?'cubic-bezier(.5,0,.8,.5)':'cubic-bezier(.2,.6,.5,1)'});
   e.animate([E(-16,0,0,.4,0),E(62+i%2*22,.27,-10,1,1),E(0,.5,0,1,1),E(38+i%2*12,.7,10,1,1),E(0,.9,0,1,1),E(-8,1,0,.6,0)],{duration:1350,delay:i*55,fill:'backwards'}).finished.then(()=>e.remove(),()=>e.remove());});};
  

  const ella=new Ardilla(); ella.reposo=true;
  /* `fin` no espera a nada: corta los bucles y suelta el sitio donde estuviera. */
  return { raiz, $, $$, quieto, viva, espera, entre, ancho, alto, donde, ahora, trozo, confeti, corro, ella, vuelo, fin(){ vivo=false; ella.n++; ella.caja.remove(); } };
}
/* El estilo viaja con el trozo: quien no abre ni la bienvenida ni los tutoriales no lo descarga. */
// `clip` y no solo `hidden`: con `hidden`, el foco de un lector de pantalla en una hoja guardada abajo subía la capa y asomaba Inicio.
const TT_CSS=`.tt{position:fixed;inset:0;z-index:200;overflow:hidden;overflow:clip;color:var(--text);font-family:Manrope,system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.tt .pag{position:absolute;inset:0;z-index:1;overflow:hidden auto;overscroll-behavior:contain;background:var(--bg);visibility:hidden;opacity:0;scrollbar-width:none}
.tt :is(.tt-mov,.tt-mes0,.tt-car){position:absolute;inset:0;overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:none}
.tt .pag.on{visibility:visible;opacity:1;transition:opacity .22s var(--ease)}
.tt .pag[data-p="Tut"]{padding:var(--safe-top) max(18px,50% - 262px) calc(26px + var(--safe-bottom))}
.tt .pag[data-p="Tut"].on{animation:tt-entra .3s var(--ease)}
.tt .tt-app{position:absolute;inset:0;transform:none;visibility:inherit;overflow:visible}
.tt .bk-upd{margin:-12px -8px 8px;padding:6px 10px}
.tt .tt-gastos{padding:calc(var(--safe-top) + 16px) 18px 0;max-width:560px;margin:0 auto}
.tt-logo{display:grid;place-items:center;border-radius:28%;background:var(--k);color:#fff;font-weight:800;line-height:1}
.tt .tt-si .tt-logo{outline:3px solid var(--mint);outline-offset:2px}
.tt .tt-hoja{padding:10px 18px calc(22px + var(--safe-bottom))}
.tt .tt-hoja .sub-push-h h1{flex:1;font-size:20px}
.tt .tt-hoja :is(.v4-ficha-cat,.v4-cta,.v4-ob-stepper button,.cs-btn){text-align:center}
.tt .tt-subs{position:relative;inset:auto;padding-bottom:60vh}
.tt .tt-subs .page{display:block;height:auto;padding:0;overflow:visible;content-visibility:visible;pointer-events:none}
.tt .tt-mov.corta .gx-head{position:static}
.tt .cs-ardilla{display:none}
.tt :is(.tt-mes,.tt-inv){position:relative;inset:auto;padding-bottom:70vh}
.tt .tt-inv .v4-field-label .af-in{pointer-events:none}
.tt .desp-franja{padding:14px 16px 16px;border-top:1px solid color-mix(in srgb,var(--bellota) 30%,transparent);background:color-mix(in srgb,var(--bellota) 9%,transparent)}
.tt .desp-t{font-size:16px;font-weight:700;line-height:1.35}
.tt .desp-t b{color:var(--bellota);font-weight:800;white-space:nowrap}
.tt .desp-s{font-size:12.5px;line-height:1.4;color:var(--muted);margin-top:3px}
.tt .desp-franja .btn{width:auto;margin-top:12px;height:44px;padding:0 18px}
.tt .tt-hoja .v4-ficha-concept{margin-bottom:14px}
.tt .tt-per{display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px 0 0;text-align:center}
.tt .tt-per h1{font-size:21px}
.tt .tt-per p{color:var(--muted);font-size:15.5px;line-height:1.45;margin-bottom:8px}
html.tt-guia .v4-sheet-back{background:transparent}
html.tt-guia .v4-sheet:not(.ch-hoja){--tt-aire:280px;height:auto;max-height:calc((100dvh - var(--tt-aire))/var(--zoom,1))!important}
html.tt-guia :is(.v4-exp-sheet .teclas,.rp4 .v4-keys,.rp4[data-modo=edit] .rp4-top){display:none}
@media (max-height:699px){html.tt-guia .v4-sheet:not(.ch-hoja){--tt-aire:258px}html.tt-guia :is(.v4-exp-sheet .v4-ficha-subs,.rp4 .rp4-top,.rp4[data-modo=edit] .rp4-modes){display:none}.tt-nueva .rpa-in{gap:6px;padding-bottom:0}.tt .tt-nueva .rp4-foot{margin-top:8px}}
.tt-plan{position:fixed;inset:0;z-index:60;overflow:hidden;overflow:clip;background:var(--bg);color:var(--text)}
.tt-plan-in{position:absolute;inset:0;overflow:hidden auto;scrollbar-width:none;padding:calc(var(--safe-top) + 16px) max(18px,50% - 262px) 70vh}
.tt-plan-in .v4-plan{position:static;transform:none;padding:0;overflow:visible;content-visibility:visible}
.tt-plan.abre .pr6-paid .pr6-fold{grid-template-rows:1fr;opacity:1}
.tt .tt-nueva{margin:0 -18px}
.tt-nueva .rp4-foot{margin-top:18px}
.tt-nueva .rp4-name{line-height:50px}
@media (max-height:660px){.tt-nueva h2.rp4-h{font-size:18px}.tt [data-c=meta] .rpt-sg>:last-child{display:none}}
.tt :is(.pr6-cta,.pr6-btn,.pr6-back,.rpa-emo,.v4-cta){text-align:center}
.tt .fic .ade{margin:16px 0 4px;font-size:15px;font-weight:800}
.tt .fic .peq{display:flex;gap:12px;align-items:center;width:calc(100% + 16px);min-height:50px;margin:0 -8px;padding:6px 8px;border-radius:14px;font-size:16px;font-weight:600;line-height:1.35;text-align:left;transition:transform .15s var(--ease)}
.tt .fic .peq:active{transform:scale(.975)}
.tt .fic .peq i{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:800 14px Manrope;border:2px solid var(--line-2);color:transparent}
.tt .fic .peq.ya i{border-color:var(--mint);background:var(--mint);color:var(--on-mint)}
.tt .fic .peq span{flex:1}
.tt .fic .peq svg{flex:none;width:19px;height:19px;fill:none;stroke:var(--mint-hi);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.tt .fic:has(.ade) .dib.dib{height:58px}
.tt.tt-hola.tec .h-esc{display:none}
.tt.tt-hola.tec .tt-vuelo{visibility:hidden}
.tt.tt-hola.tec .hola{overflow-y:auto}
.tt.tt-hola{z-index:95;background:var(--bg)}
.tt *{box-sizing:border-box}
:where(.tt) h1,:where(.tt) h2,:where(.tt) p,:where(.tt) ol{margin:0}
:where(.tt button){font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;text-align:left;cursor:pointer;touch-action:manipulation}
.tt.guia{touch-action:none}
.tt .tt-vuelo{position:absolute;left:0;top:0;width:0;height:0;z-index:46;pointer-events:none}
.tt .capa{position:absolute;inset:0;z-index:10;visibility:hidden;transition:visibility 0s .38s}
.tt .capa.on{visibility:visible;transition-delay:0s}
.tt .velo{position:absolute;inset:0;background:rgba(5,3,10,.68);opacity:0;transition:opacity .34s var(--ease)}
.tt .on>.velo{opacity:1}
.tt .sube{position:absolute;left:0;right:0;bottom:0;transform:translateY(104%);transition:transform .38s var(--ease);will-change:transform}
.tt .on>.sube{transform:none}
.tt .sube.dragging{transition:none}
/* Ajustes espera debajo de Tutoriales y solo se ve al apartarla: en una guía, lo de detrás es la app. */
body:has(>.tt-tut:not([style*=transform])) :is(.aj-cajon,.aj-velo){visibility:hidden}
.tt .panel{background:var(--bg-2);border:1px solid var(--line);border-bottom:0;border-radius:26px 26px 0 0;box-shadow:0 -8px 28px rgba(0,0,0,.28)}
.tt .asa{display:block;width:40px;height:5px;border-radius:4px;background:var(--line);margin:0 auto}
.tt .btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;padding:12px 16px;border-radius:14px;font-weight:750;font-size:15px;line-height:1.25;text-align:center;transition:transform .15s var(--ease)}
.tt .btn:active{transform:scale(.98)}
.tt .pri{background:linear-gradient(160deg,var(--mint-hi),var(--mint));color:var(--on-mint);box-shadow:0 8px 18px -8px color-mix(in srgb,var(--mint) 40%,transparent)}
.tt .gho{background:var(--sur2);border:1px solid var(--line);color:var(--text)}
.tt .tic{width:28px;height:28px;border-radius:9px;border:2px solid var(--line);flex:none;display:grid;place-items:center;margin-right:2px}
.tt .tic svg{width:17px;height:17px;fill:none;stroke:var(--on-mint);stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;opacity:0;transform:scale(.5);transition:transform .2s var(--ease),opacity .12s}
.tt [aria-checked=true] .tic{background:var(--mint);border-color:var(--mint)}
.tt [aria-checked=true] .tic svg{opacity:1;transform:none}
.tt .ard{position:relative;display:block;width:var(--a);height:var(--a)}
.tt .ard-salto,.tt .ard-aire,.tt .ard-cola,.tt .ard-mece,.tt .ard-cab,.tt .ard canvas,.tt .ard img{position:absolute;inset:0;width:100%;height:100%;display:block}
.tt .ard-salto,.tt .ard-aire{transform-origin:50% 93.26%}
.tt .ard-cola,.tt .ard-mece{transform-origin:55.263% 70%}
.tt .ard-cab{transform-origin:37.1% 49.4%}
.tt .ard-ojo{position:absolute;left:26.184%;top:29.809%;width:4.056%;height:8.975%;border-radius:99px;background:#0A0A0C;clip-path:polygon(0 0,100% 0,100% 100%,0 100%);transition:clip-path .2s var(--ease);transform:rotate(-13.45deg)}
.tt .ard-feliz{position:absolute;left:22.6%;top:30.4%;width:11.2%;height:6.6%;overflow:visible;opacity:0;transform:rotate(-13.45deg)}
.tt .t-feliz .ard-ojo{opacity:0}
.tt .t-feliz .ard-feliz{opacity:1}
.tt .ard-ray{position:absolute;left:-7%;top:4%;width:30%;height:30%;overflow:visible;opacity:0}
.tt .ella,.tt .ella *{pointer-events:none}
.tt .ella{position:absolute;left:0;top:0;width:156px;height:156px;transform-origin:0 0;z-index:1;display:block}
.tt .ard .ard-pelo{inset:auto;left:46.83%;top:21%;width:31.57%;height:55.29%}
.tt .ard-mira{position:absolute;inset:0;transition:transform .14s ease-out}
.tt .ard-aire{animation:tt-aire 3.4s ease-in-out infinite}
.tt .ard-mece{animation:tt-mece 2.8s ease-in-out infinite}
.tt .quieta .ard-aire,.tt .quieta .ard-mece{animation-play-state:paused}
@keyframes tt-aire{0%,100%{transform:none}50%{transform:scale(.99,1.022)}}
@keyframes tt-mece{0%,100%{transform:rotate(0)}50%{transform:rotate(3.4deg)}}
@keyframes tt-entra{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes tt-aparece{from{opacity:0}to{opacity:1}}
.tt .mov{display:flex;align-items:center;gap:12px;width:100%;padding:11px 14px;margin-bottom:6px;border-radius:18px;background:var(--sur);border:1px solid var(--line)}
.tt .mov .e{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;font-size:19px;background:var(--sur2);flex:none}
.tt .foco{position:absolute;inset:0;z-index:40;visibility:hidden;pointer-events:none;transition:visibility 0s .3s}
.tt .foco.on{visibility:visible;transition-delay:0s}
.tt .f-g{position:absolute;inset:0;overflow:hidden;opacity:0;transition:opacity .3s var(--ease)}
.tt .foco.on .f-g{opacity:.74}
html[data-theme="light"] .tt .foco.on .f-g{opacity:.66}
.tt .f-g i{position:absolute;left:0;top:0;transform-origin:0 0;background:#05030A;pointer-events:auto;will-change:transform}
html[data-theme="light"] .tt .f-g i{background:#0B140F}
.tt .f-g .ph{width:3000px;height:3000px}
.tt .f-g .pv{width:3000px;height:100px}
.tt .f-g .es{width:100px;height:100px;pointer-events:none;background:radial-gradient(circle at var(--c),transparent 99px,#05030A 100px)!important}
html[data-theme="light"] .tt .f-g .es{background:radial-gradient(circle at var(--c),transparent 99px,#0B140F 100px)!important}
.tt .aro{position:absolute;left:0;top:0;opacity:0;transform:var(--p);border:2px solid var(--mint);box-sizing:border-box;pointer-events:none}
.tt .aro::after{content:"";position:absolute;inset:-7px;border-radius:inherit;border:2px solid var(--mint);opacity:0}
html[data-theme="light"] .tt .aro,html[data-theme="light"] .tt .aro::after{border-color:#7FE0B0}
.tt .aro.on{animation:tt-aroe .3s var(--ease) both}
.tt .aro.on::after{animation:tt-arol 1.9s ease-out .3s infinite}
.tt .aro.ya::after{animation:tt-arol .6s ease-out 2}
@keyframes tt-aroe{from{opacity:0;transform:var(--p) scale(1.05)}to{opacity:1;transform:var(--p)}}
@keyframes tt-arol{0%{opacity:0;transform:scale(.985)}30%{opacity:.75}100%{opacity:0;transform:scale(1.03)}}
.tt .boc{position:absolute;left:0;top:0;z-index:44;width:min(336px,calc(100% - 28px));visibility:hidden}
.tt .boc.on{visibility:visible}
.tt .boc-c{position:relative;padding:15px 16px 6px;border-radius:22px;background:var(--sur2);border:1px solid var(--line);box-shadow:0 18px 38px -16px rgba(0,0,0,.65);opacity:0}
html[data-theme="light"] .tt .boc-c{background:#fff}
.tt .boc-t{font-size:17.5px;font-weight:650;line-height:1.36;letter-spacing:-.1px;text-wrap:balance}
.tt .boc-b,.tt .boc-f{position:relative;z-index:1}
.tt .boc-b{display:flex;gap:8px;margin:12px 0 9px}
.tt .boc-b:empty{display:none}
.tt .boc-b .btn{min-height:48px;padding:8px 12px}
.tt .boc-b .gho{background:transparent}
.tt .boc-b.dos .btn{flex:1}
.tt .boc-f{display:flex;align-items:center;margin:4px -8px 0 -12px;min-height:46px}
.tt .boc-f[hidden]{display:none}
.tt .boc-f button{min-height:44px;font-size:14px;font-weight:750;transition:transform .15s var(--ease)}
.tt .boc-f button:active{transform:scale(.95)}
.tt .atr{width:42px;display:grid;place-items:center;color:var(--muted)}
.tt .atr svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.tt .atr[disabled]{opacity:0;pointer-events:none}
.tt .pt{display:flex;gap:6px;flex:1}
.tt .pt i{width:7px;height:7px;border-radius:50%;background:var(--line);transition:transform .25s var(--ease),background-color .25s}
.tt .pt i.ya{background:var(--mint)}
.tt .pt i.si{background:var(--mint);transform:scale(1.42)}
.tt .sal{padding:0 11px;color:var(--muted)}
.tt .sig{padding:0 15px;border-radius:14px;color:var(--mint-hi);background:color-mix(in srgb,var(--mint) 14%,transparent)}
.tt .pico{position:absolute;left:0;width:16px;height:16px;background:inherit;border:1px solid var(--line);border-width:0 1px 1px 0;border-radius:0 0 4px 0;bottom:-8px;display:none}
.tt .boc.arriba .pico{display:block}
.tt .ard-lado{position:absolute;inset:0;transform-origin:50% 50%}
.tt .ard-pata{position:absolute;left:9%;top:56%;width:27%;height:10%;overflow:visible;transform-origin:100% 50%;opacity:0}
.tt .ard-ojo{background:var(--ojo,#0A0A0C)!important}
.tt .tt-confe{position:absolute;inset:0;z-index:45;pointer-events:none;overflow:hidden}
.tt .tt-confe i{position:absolute;left:0;top:0;width:8px;height:12px;border-radius:2px;opacity:0}
.tt .tt-vuelo{z-index:46!important}
.tt .boc-t b{font-weight:800;color:var(--mint-hi)}
.tt .barra-t{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:2px;height:60px;margin:0 -18px;padding:0 10px;background:var(--bg)}
.tt .barra-t .v{width:44px;height:44px;display:grid;place-items:center}
.tt .barra-t .v svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.tt .barra-t h1{font:560 23px/1.2 'Fraunces',serif;letter-spacing:-.3px}
.tt .portada{position:relative;min-height:124px;padding:18px 128px 16px 18px}
.tt .portada p{font-size:16px;font-weight:650;line-height:1.4}
.tt .portada .ap{position:absolute;right:12px;bottom:-1px;width:112px;height:112px}
.tt .avan{display:flex;align-items:center;gap:12px;margin:16px 2px 0;font-size:14px;font-weight:750}
.tt .avan div{flex:1;height:10px;border-radius:6px;background:var(--sur2);overflow:hidden}
.tt .avan div i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,var(--mint),var(--mint-hi));transform-origin:0 50%;transition:transform .7s cubic-bezier(.3,1.2,.5,1)}
.tt .grupos{position:relative}
.tt .grupo{margin:22px 2px 10px;font-size:15px;font-weight:800}
.tt .rej{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tt .tu{position:relative;display:flex;flex-direction:column;padding:0 0 12px;border-radius:22px;background:linear-gradient(180deg,var(--sur),var(--bg-2));border:1px solid var(--line);overflow:hidden;transition:transform .16s var(--ease);text-align:left}
.tt .tu:active{transform:scale(.975)}
.tt .tu .dib{display:block;height:98px;background:color-mix(in srgb,var(--k) 15%,var(--sur2));border-bottom:1px solid var(--line)}
.tt .dib svg{display:block;width:100%;height:100%;fill:none;stroke-linecap:round;stroke-linejoin:round}
.tt .tu b{display:block;padding:11px 13px 0;font-size:15px;font-weight:750;line-height:1.28;text-wrap:balance}
.tt .tu em{display:block;font-style:normal;padding:3px 13px 10px;font-size:12.5px;font-weight:600;color:var(--muted)}
.tt .tu .pil{margin:auto 13px 0;align-self:flex-start;min-height:32px;padding:0 13px;border-radius:16px;display:flex;align-items:center;font-size:13px;font-weight:750;color:var(--mint-hi);background:color-mix(in srgb,var(--mint) 14%,transparent)}
.tt .tu .hec{position:absolute;right:9px;top:9px;padding:5px 10px;border-radius:13px;background:var(--mint);color:var(--on-mint);font-size:12px;font-weight:800;opacity:0;transform:scale(.6)}
.tt .tu.hecho .hec{opacity:1;transform:none;transition:transform .4s cubic-bezier(.3,1.5,.5,1) .25s,opacity .2s .25s}
.tt .tu.hecho .pil{background:none;border:1px solid var(--line);color:var(--muted)}
.tt .tu.ancha{grid-column:1/-1;display:grid;grid-template-columns:42% 1fr;grid-template-rows:auto auto 1fr;padding:0;min-height:124px}
.tt .tu.ancha .dib{grid-row:1/4;height:100%;border-bottom:0;border-right:1px solid var(--line)}
.tt .tu.ancha b{padding-top:14px}
.tt .tu.ancha .hec{right:auto;left:9px}
.tt .tu.ancha .pil{margin:0 13px 14px;align-self:end;justify-self:start}
.tt .fic{padding:12px 18px calc(18px + var(--safe-bottom))}
.tt .fic .dib{display:block;height:128px;border-radius:20px;background:color-mix(in srgb,var(--k) 15%,var(--sur2));margin-top:14px}
.tt .fic h1{font:560 24px/1.25 'Fraunces',serif;letter-spacing:-.3px;margin-top:14px}
.tt .fic .q{font-size:16px;font-weight:600;color:var(--muted);line-height:1.42;margin-top:4px}
.tt .fic ol{list-style:none;margin:14px 0 4px;padding:0}
.tt .fic li{display:flex;gap:12px;align-items:flex-start;padding:9px 0;font-size:16px;font-weight:600;line-height:1.4}
.tt .fic li i{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:750 13.5px Manrope;background:color-mix(in srgb,var(--mint) 15%,transparent);color:var(--mint-hi);margin-top:-2px}
.tt .fic li b{font-weight:800;color:var(--mint-hi)}
.tt .fic .tq{margin:14px 0 -6px;font-size:14px;font-weight:700;color:var(--muted)}
.tt .fic:has(.to) .dib{height:92px}
.tt .fic:has(.to) ol{margin-top:10px}
.tt .fic li button span{text-wrap:pretty}
.tt .fic li.to{padding:0}
.tt .fic li.to+li.to{border-top:1px solid var(--line)}
.tt .fic li button{display:flex;gap:12px;align-items:center;width:calc(100% + 16px);min-height:50px;margin:0 -8px;padding:6px 8px;border-radius:14px;font:inherit;text-align:left;color:inherit;transition:transform .15s var(--ease)}
.tt .fic li button:active{transform:scale(.975)}
.tt .fic li button i{margin:0}
.tt .fic li button span{flex:1}
.tt .fic li button svg{flex:none;width:19px;height:19px;fill:none;stroke:var(--mint-hi);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.tt .fic .pie .btn+.btn{margin-top:2px;min-height:46px}
.tt .fic .pie{position:sticky;bottom:calc(-18px - var(--safe-bottom));z-index:1;margin:0 -18px calc(-18px - var(--safe-bottom));padding:14px 18px calc(18px + var(--safe-bottom));background:linear-gradient(transparent,var(--bg-2) 14px);box-shadow:0 8px 0 var(--bg-2)}
.tt .hola{position:absolute;inset:0;z-index:30;visibility:hidden;display:flex;flex-direction:column;background:var(--bg);background-image:inherit;transition:visibility 0s .4s}
.tt .hola.on{visibility:visible;transition-delay:0s}
.tt .h-arr{flex:none;display:flex;align-items:center;height:56px;padding:0 8px 0 6px}
.tt .h-arr .pt{justify-content:center;gap:8px}
.tt .h-arr .pt i{width:8px;height:8px}
.tt .h-arr button{min-width:64px;min-height:44px;font-size:14px;font-weight:750;color:var(--muted);text-align:center}
.tt .h-arr .atr{display:grid}
.tt .h-esc{position:relative;flex:1;min-height:0;margin:0 18px}
.tt .h-esc::after{content:"";position:absolute;left:6%;right:6%;bottom:18px;height:2px;border-radius:2px;background:var(--line)}
.tt .h-pro{position:absolute;inset:0 0 20px;opacity:0;pointer-events:none;transition:opacity .22s}
.tt .h-pro.on{opacity:1}
.tt .h-ard{position:absolute;left:50%;bottom:20px;width:0;height:0}
.tt .ti .nm{flex:1;min-width:0;font-weight:700;font-size:15px;line-height:1.3;text-align:left}
.tt .ti .nm span{display:block;font-size:12.5px;color:var(--muted);font-weight:500;margin-top:1px}
.tt .ti .am{font:550 17px 'Fraunces',serif;white-space:nowrap}
.tt .h-tx{flex:none;padding:6px 24px 0;min-height:118px;text-align:center}
.tt .h-tx h1{font:560 27px/1.2 'Fraunces',serif;letter-spacing:-.4px;text-wrap:balance}
.tt .h-tx p{font-size:16px;font-weight:600;line-height:1.42;color:var(--muted);margin-top:7px;text-wrap:balance}
.tt .h-bot{flex:none;display:flex;flex-direction:column;gap:6px;padding:10px 18px calc(16px + var(--safe-bottom));min-height:134px;justify-content:flex-end}
.tt .h-bot .btn{min-height:52px;font-size:16px}
.tt .h-bot .li{min-height:46px;color:var(--mint-hi);font-weight:750;font-size:15px;text-align:center}
.tt .cambia>*{animation:tt-entra .34s var(--ease) both}
.tt .cambia>:nth-child(2){animation-delay:.05s}
.tt .fuvy{position:absolute;left:0;right:0;top:0;text-align:center;font:580 34px/1 'Fraunces',serif;letter-spacing:-.8px;}
.tt .lo{position:absolute;left:50%;bottom:0;width:142px;height:52px;margin-left:-71px;border-radius:16px;display:flex;align-items:center;gap:9px;padding:0 13px;font-size:15px;font-weight:750;background:var(--sur2);border:1px solid var(--line);will-change:transform}
html[data-theme="light"] .tt .lo{background:#fff}
.tt .lo i{width:28px;height:28px;border-radius:10px;display:grid;place-items:center;font-style:normal;font-size:15px;background:color-mix(in srgb,var(--k) 22%,transparent)}
.tt .ti{position:absolute;left:50%;bottom:0;width:min(300px,100%);transform:translateX(-50%)}
.tt .ti .mov{margin-bottom:8px;border-radius:17px;padding:9px 13px;background:var(--sur2);border-color:var(--line)}
html[data-theme="light"] .tt .ti .mov{background:#fff}
.tt .ti .mov .e{width:36px;height:36px;background:var(--sur)}
html[data-theme="light"] .tt .ti .mov .e{background:var(--sur2)}
.tt .tope{position:absolute;left:50%;bottom:0;width:232px;margin-left:-116px;height:200px;overflow:hidden}
.tt .tope i{position:absolute;left:0;right:0;top:0;height:200px;border-radius:18px 18px 0 0;border:1px solid var(--line);border-bottom:0;background:linear-gradient(180deg,color-mix(in srgb,var(--mint) 26%,var(--sur2)),var(--sur2) 70%);transition:transform .36s cubic-bezier(.3,1.35,.5,1)}
.tt .paso{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:10px}
.tt .paso b{min-width:138px;font:560 40px/1 'Fraunces',serif;letter-spacing:-1px;text-align:center;font-variation-settings:"opsz" 40}
.tt .paso button{width:52px;height:52px;border-radius:50%;border:1px solid var(--line);background:var(--sur2);display:grid;place-items:center;font-size:25px;font-weight:600;line-height:1;transition:transform .15s var(--ease)}
.tt .paso button:active{transform:scale(.92)}
.tt .cand{position:absolute;left:50%;bottom:0;width:116px;height:132px;margin-left:-58px;overflow:visible}
.tt .cand .ar{transition:transform .28s cubic-bezier(.5,0,.7,.4)}
.tt .cam{display:block;text-align:left;margin-top:8px}
.tt .cam span{font-size:13px;font-weight:700;color:var(--muted);margin-left:4px}
.tt .cam input{display:block;width:100%;height:50px;margin-top:3px;border-radius:15px;border:1px solid var(--line);background:var(--sur);padding:0 15px;font-size:16px;font-weight:600;outline-offset:0}
.tt .ace{display:flex;align-items:center;gap:10px;text-align:left;width:100%;min-height:52px;margin-top:6px;font-size:14px;font-weight:600;line-height:1.35;color:var(--muted)}
.tt .btn[disabled]{background:var(--sur2);color:var(--muted-2);box-shadow:none}
.tt .h-err{color:var(--coral);font-size:14px;font-weight:700;min-height:20px;margin-top:5px}
.tt .dib svg .a{fill:var(--k)}
.tt .dib svg .b{fill:color-mix(in srgb,var(--k) 40%,var(--bg-2))}
.tt .dib svg .w{fill:var(--bg-2)}
.tt .dib svg .c{fill:var(--bg-2);stroke:color-mix(in srgb,var(--k) 60%,var(--bg-2));stroke-width:2.6}
.tt .dib svg .s{stroke:color-mix(in srgb,var(--k) 45%,var(--bg-2));stroke-width:3.4}
.tt .dib svg .l{stroke:var(--k);stroke-width:3.2}
.tt .dib svg .pu{stroke:var(--k);stroke-width:3;stroke-dasharray:.1 6.5}
.tt .dib svg .o{stroke:var(--bg-2);stroke-width:3}
.tt .prueba{position:absolute;left:50%;top:4px;height:22px;padding:0 11px;border-radius:11px;display:grid;place-items:center;white-space:nowrap;z-index:43;font-size:12px;font-weight:750;color:var(--tan);background:#05030A;transform:translate(-50%,-30px);transition:transform .3s var(--ease)}
html[data-theme="light"] .tt .prueba{background:#0B140F;color:#FFD88A}
.tt.guia .prueba{transform:translate(-50%,0)}
.tt .tu.hecho .dib svg{opacity:.45}
.tt .dib svg{transition:opacity .3s .2s}
.tt .portada{display:flex;align-items:center}
.tt.guia .capa>.velo{opacity:0}
.tt .pico{transform:rotate(45deg)}
.tt .boc.abajo .pico{display:block;top:-8px;bottom:auto;transform:rotate(225deg)}
.tt .hola{opacity:0;transition:opacity .32s var(--ease),visibility 0s .32s}
.tt .hola.on{opacity:1;transition:none}
.tt .ti .mov{height:56px;margin-bottom:6px;padding:0 13px}
.tt .ti .mov:last-child{margin-bottom:0}
.tt .paso button[disabled]{opacity:.35}
.tt .fic{max-height:calc(100% - 96px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
.tt .fic::-webkit-scrollbar{display:none}
@media (max-height:660px){.tt .fic .dib{height:92px;margin-top:12px}.tt .fic h1{margin-top:12px}.tt .fic ol{margin-top:8px}.tt .fic li{padding:6px 0}.tt .h-tx{min-height:104px}.tt .h-tx h1{font-size:24px}.tt .h-tx p{font-size:15px;margin-top:4px}.tt .h-bot{min-height:122px;padding-bottom:12px}.tt .boc-t{font-size:16.5px}.tt .h-arr{height:50px}}
@media (prefers-reduced-motion:reduce){.tt .aro.on::after{animation:none}.tt .aro.on{opacity:1;animation:tt-aparece .2s both}.tt .cambia>*{animation:tt-aparece .2s both}.tt .avan div i,.tt .tope i,.tt .cand .ar,.tt .tu,.tt .tu .hec,.tt .pt i{transition:none!important}}`;
function ttEstilo(){ if(document.getElementById("tt-css")) return; const e=document.createElement("style"); e.id="tt-css"; e.textContent=TT_CSS; document.head.appendChild(e); }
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
/* Tutoriales de «Tu plan»: recibos, una deuda y una meta. Va dentro de `tutoriales.js` (scripts/build-app.mjs).
   Las listas y las hojas de recibos son las DE VERDAD con datos inventados y un `set` que no hace nada; las que cogen el candado
   y el Atrás (alta, fichas, aportar) se pintan aquí con sus mismas clases y textos.
   La página cuelga del body y no de `.tt`: las hojas de verdad también, y `.tt` va por encima de todas y las taparía. */
const TT_CUENTA={id:"tt1",ent:"Banco Faro",name:"Banco Faro",value:1820.6,role:"ambos"}, ttNada=function(){};
/* El «hoy» de la lista: nunca después del 12, para que la luz del 28 salga siempre por pagar. */
function ttDia(x){ const q=new Date(); return x||Math.min(12,q.getDate()); }
function ttEstado(o){
  return Object.assign({_dataVer:6,_savedAt:Date.now(),onboarded:true,budget:900,monthStartNet:0,history:[],accounts:[TT_CUENTA],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],
    goals:[],expenses:[],aportaciones:[],obAccounts:[],settings:{}},o);
}
/* `f`: 0 sin la luz, 1 con ella por pagar, 2 ya cobrada por el banco. `entre`: el del móvil va a medias, para que haya con quién. */
function ttLuz(){ return {id:"ttluz",name:t("rp4_s_luz"),amount:45.5,day:28,freq:"mes",account:"Banco Faro",category:"luz"}; }
function ttRecibos(f,entre){
  const q=new Date(), y=q.getFullYear(), m=q.getMonth()+1, hoy=ttDia(f===2?28:0), pago=function(id,name,amount,d){ return {id:id,ent:"Banco Faro",merchant:name,amount:amount,date:y+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0"),status:"BOOK"}; };
  const state=ttEstado({fixed:[Object.assign({id:"ttmov",name:t("tt_movil"),amount:42.9,day:f===2?3:20,freq:"mes",account:"Banco Faro",category:"telefonia"},entre?{amount:21.45,bankAmount:42.9,reparto:[{id:"tther",n:t("tt_hermana"),via:"bizum",amt:21.45}]}:null)].concat(f?[ttLuz()]:[]),
    bankTx:f===2?[pago("ttp1",t("tt_movil"),42.9,3),pago("ttp2",t("rp4_s_luz"),45.5,28)]:[]});
  const charges=planChargesMonth(state,m,y,hoy), queda=1820.6-(charges.pendingBills||[]).reduce(function(a,x){ return a+x.amount; },0);
  return {state:state,charges:charges,totals:{curMonth:m,curYear:y,today:hoy,mainBank:"Banco Faro",bankBal:{"Banco Faro":1820.6},minByBank:{"Banco Faro":queda},minDayByBank:{"Banco Faro":28},sinLeer:{}},evidence:paymentEvidenceUI(state,y,m,hoy)};
}
function ttDeudas(f){
  const d=function(id,name,value,original,monthly,day){ return {id:id,name:name,value:value,original:original,settledAt:value?null:isoLocal(new Date()),monthly:monthly,months:Math.ceil(value/monthly),day:day,account:"Banco Faro"}; };
  return ttEstado({debts:(f?[d("ttcoche",t("tt_coche"),f===2?0:4500,4500,150,28)]:[]).concat([d("ttport",t("tt_portatil"),360,720,60,27)])});
}
const TT_META=1200;
function ttFin(){ const q=new Date(); return {y:q.getFullYear()+1,m:9}; }
function ttMetas(f){
  const q=new Date(), z=ttFin();
  return ttEstado({goals:(f?[{id:"ttviaje",name:t("tt_viaje"),emoji:"✈️",target:TT_META,saved:f===2?150:0,monthly:150,deadline:z.y+"-"+String(z.m).padStart(2,"0")+"-30"}]:[]).concat([{id:"ttbici",name:t("tt_bici"),emoji:"🚲",target:300,saved:180,monthly:40}])});
}
/* La página de Plan con su pestaña encendida. */
function TtPlan({v,f}){
  const e=React.createElement;
  const tabs=e("div",{className:"v4-seg v4-plan-tabs",role:"tablist"},["recibos","deudas","metas"].map(function(k){ return e("button",{key:k,type:"button",role:"tab","aria-selected":k===v,className:"v4-seg-btn"+(k===v?" on":""),"data-seg":k},t("v4_plan_"+k)); }));
  const datos=useMemo(function(){ return v==="recibos"?ttRecibos(f):v==="deudas"?ttDeudas(f):ttMetas(f); },[v,f]);
  const h={abrir:ttNada,editar:ttNada,crear:ttNada}, cuerpo=v==="recibos"
    ?e(PlanRecibos,Object.assign({key:f,set:ttNada,manageOpen:false,setManageOpen:ttNada,manageEdit:null,setManageEdit:ttNada,showToast:ttNada,onGoDebts:ttNada,activo:false,onEditDebtDay:ttNada,clearFoco:ttNada,tabs:tabs,onAbrirReparto:ttNada},datos))
    :v==="deudas"?e(React.Fragment,null,e(RptDeudasVista,{state:datos,r:planReparto(datos,{}),visibles:datos.debts,archivadas:[],h:h,total:datos.debts.reduce(function(a,d){ return a+debtBalance(d); },0),showArchive:false,setShowArchive:ttNada,tabs:tabs,onAdd:ttNada,onInfo:ttNada}),e(TtAmortiza,{abierto:f===3}))
    :e(RptMetasVista,{state:datos,set:ttNada,totals:{curMonth:new Date().getMonth()+1,curYear:new Date().getFullYear(),bankBal:{"Banco Faro":1820.6}},goals:datos.goals,vacia:false,h:h,tabs:tabs,onAdd:ttNada,onInfo:ttNada,onOferta:ttNada});
  return e("div",{className:"v4-screen v4-plan"},e("div",{className:"v4-plan-cab"},e("h1",{className:"v4-title serif"},t("v4_plan_title"))),cuerpo);
}
/* «¿Cuándo amortizar?» con 450 € puestos: tres cuotas de 150 menos. La de verdad recuerda si la dejaste abierta. */
function TtAmortiza({abierto}){
  const e=React.createElement, q=new Date(), cuando=function(n){ const d=new Date(q.getFullYear(),q.getMonth()+n,1); return monthLong(d.getMonth())+" "+d.getFullYear(); };
  return e("div",{className:"v4-tip dbx-tools"},e("section",{className:"dbx-sec tt-amort","data-open":abierto?"1":"0"},
    e("button",{type:"button",className:"dbx-hd"},e("span",{className:"dbx-hd-t"},e("b",null,t("da_title")),e("small",null,t("da_sub"))),e(I.chev,{className:"dbx-chev"+(abierto?" open":"")})),
    e("div",{className:"collapsible"+(abierto?" open":"")},e("div",null,e("div",{className:"dbx-in"},
      e("div",{className:"dbx-tiles"},[["da_rate","","%"],["da_amount","450","€"]].map(function(x){ return e("label",{key:x[0],className:"dbx-tile"},e("span",null,t(x[0])),e("span",{className:"dbx-amt"},e("input",{className:"serif num",value:x[1],readOnly:true,tabIndex:-1}),e("b",null,x[2]))); })),
      e("div",{className:"dbx-res"},e("div",{className:"dbx-res-row"},e("i",{className:"rpt-dot ok"}),e("span",null,tf("da_cut",{n:3,d:cuando(27),d0:cuando(30)})))))))));
}
const ttAsa=function(){ return React.createElement("div",{className:"v4-sheet-handle"}); };
/* Alta de una deuda o una meta. `f`: cuántos datos van ya puestos. */
function TtNueva({k,f}){
  const e=React.createElement, z=ttFin(), meta=k==="meta";
  const cel=meta?[["ah_ya_ahorrado",null],["ah_fecha",monthLong(z.m-1)+" "+z.y]]:[["ah_cuota","150 €"],["ah_dia_cobro","28"]];
  return e(React.Fragment,null,ttAsa(),e("div",{className:"rp4 rpa tt-nueva"},
    e("div",{className:"rp4-top"},e("button",{type:"button",className:"pr6-back","aria-label":t("v4_back")},"‹"),e("h2",{className:"rp4-h rpa-t"},t(meta?"v4_goal_new":"db_newdebt"))),
    e("div",{className:"rpa-in"},
      e("div",{className:"rpa-name"},meta&&e("button",{type:"button",className:"rpa-emo","aria-label":t("ah_icono")},"✈️"),e("div",{className:"pr6-search rp4-name"},f>0?t(meta?"tt_viaje":"tt_coche"):"")),
      e("div",{className:"rp4-amt"},e("span",{className:"rp4-dim"},t(meta?"ah_objetivo":"ah_debes")),e("button",{type:"button",className:"serif num rp4-amt-v rpa-amt"},f>1?eur0(meta?TT_META:4500):e("span",{className:"rpa-ph"},"0 €"))),
      e("div",{className:"rpa-grid",style:{gridTemplateColumns:"repeat(2,minmax(0,1fr))"}},cel.map(function(c,i){ const v=c[1]&&f>(meta?2:2+i)?c[1]:null; return e("button",{key:c[0],type:"button",className:"rpa-cell"},e("span",{className:"rpa-cell-l"},t(c[0])),e("span",{className:"rpa-cell-v num"+(v?"":" ph")},v||(c[0]==="ah_dia_cobro"||c[0]==="ah_fecha"?"—":"0 €"))); }))),
    e("div",{className:"rp4-foot"},e("button",{type:"button",className:"pr6-cta rp4-cta"},t(meta?"gl_create":"db_add")))));
}
/* El gasto de la cuota. `f`: 0 sin marcar, 1 eligiendo cuál, 2 elegida. */
function TtCuota({f}){
  const e=React.createElement;
  return e(React.Fragment,null,ttAsa(),
    e("div",{className:"v4-ficha-amount-row"},e("div",{className:"v4-ficha-amount serif num"},eur(150))),
    e("div",{className:"v4-input v4-ficha-concept"},t("tt_cuota")),
    e("div",{className:"v4-ficha-adjust"},e("div",{className:"v4-ficha-cats v4-ficha-ajustes"},
      e("button",{type:"button",className:"v4-ficha-cat v4-ficha-ajuste tt-deuda"+(f?" on":""),"aria-label":t("f_debt_row"),"aria-pressed":!!f},e("span",{className:"v4-ficha-cat-icon"},DEUDA_CAT.icon),f===2?e("span",{className:"value"},t("tt_coche")):e("span",null,t("f_adj_deuda"))),
      e("button",{type:"button",className:"v4-ficha-cat v4-ficha-ajuste"},e("span",{className:"v4-ficha-cat-icon"},"📝"),e("span",null,t("f_note_row")))),
      f>0&&e("div",{className:"v4-chips wrap v4-ficha-adjust-open"},["tt_coche","tt_portatil"].map(function(k,i){ return e("button",{key:k,type:"button",className:"v4-chip"+(f===2&&!i?" on":""),"data-deuda":i},DEUDA_CAT.icon+" "+t(k)); }))),
    e("div",{className:"v4-ficha-foot"},e("span",{className:"v4-ficha-saved"},t("f_autosaved")),e("button",{type:"button",className:"v4-ficha-done"},t("done"))));
}
/* La ficha de la meta y su «Aportar». */
function TtMeta(){
  const e=React.createElement, z=ttFin();
  return e(React.Fragment,null,ttAsa(),e("div",{className:"v4-sheet-body rpt-sb"},e("div",{className:"rpt-sh"},e("div",{className:"rpt-st"},"✈️ "+t("tt_viaje"))),
    e("div",{className:"rpt-big num"},eur0(0)),e("div",{className:"rpt-hs"},tf("rpt_m_de",{x:eur0(TT_META),p:0})),e("div",{className:"rpt-bar"},e("i",{style:{width:"0%"}})),
    e("div",{className:"rpt-sg"},rptKv(t("rpt_m_faltan"),eur0(TT_META)),rptKv(t("rpt_m_fecha"),monthLong(z.m-1)+" "+z.y))),
    e("div",{className:"rpt-sf"},rptPie(e("button",{key:"a",type:"button",className:"rpt-btn"},t("gl_contribute")),ttNada,ttNada)));
}
function TtAporta({f}){
  const e=React.createElement;
  return e(React.Fragment,null,ttAsa(),e("div",{className:"serif",style:{fontSize:20,fontWeight:600,textAlign:"center",marginBottom:12}},"✈️ "+tf("gl_contribute_title",{name:t("tt_viaje")})),
    e("div",{className:"v4-apuntar-amt serif num"},eur0(f?150:0)),
    e("div",{className:"v4-exp-sec"},t("gl_contribute_from")),e("div",{className:"v4-chips"},e("button",{type:"button",className:"v4-chip on"},"🏦 Banco Faro")),
    e("button",{type:"button",className:"v4-cta",style:{marginTop:18}},tf("gl_contribute_save",{x:eur0(f?150:0)})));
}
/* «Ya está pagado». `f`: 0 la ficha del recibo, 1 qué cargo es, 2 elegido. */
function TtPagado({f}){
  const e=React.createElement, q=new Date(), l=t("rp4_s_luz");
  if(!f) return e(React.Fragment,null,ttAsa(),
    e("div",{className:"pr6-ficha-h"},e("div",{className:"pr6-dt"},e("div",{className:"d serif num"},"28"),e("div",{className:"m"},monthShort(q.getMonth()))),
      e("div",{className:"pr6-ficha-t"},e("div",{className:"pr6-ficha-n"},l),e("div",{className:"pr6-ficha-s"},tf("pr6_se_cobra",{d:28,bank:"Banco Faro"}))),e("div",{className:"serif num pr6-ficha-a"},eur(45.5))),
    e("div",{className:"pr6-btns pr6-acts"},e("button",{type:"button",className:"pr6-btn pr6-btn-main tt-pagado"},t("pr6_ya_pagado_btn")),e("button",{type:"button",className:"pr6-btn"},t("pr6_editar")),e("button",{type:"button",className:"pr6-btn"},t("pr6_pausar"))));
  return e(React.Fragment,null,ttAsa(),
    e("div",{className:"pr6-pick-h"},e("button",{type:"button",className:"pr6-back","aria-label":t("v4_back")},"‹"),e("div",null,e("div",{className:"serif pr6-pick-t"},t("pr6_cual_cargo")),e("div",{className:"pr6-ficha-s"},l+" · "+eur(45.5)))),
    e("div",{className:"pr6-cands"},[["tt_luz_cargo",45.5,"y"],["tt_sitio_super",42.18,"t"]].map(function(c,i){ const on=f===2&&!i;
      return e("button",{key:c[0],type:"button",className:"pr6-cand"+(on?" on":"")},e(Mono,{ent:"Banco Faro",size:38}),e("div",{className:"pr6-cand-t"},e("div",{className:"pr6-cand-n"},t(c[0])),e("div",{className:"pr6-cand-s"},t(i?"g_today":"g_yesterday")+" · Banco Faro")),e("div",{className:"pr6-cand-a num"},eur(c[1])),e("span",{className:"pr6-ring"},on?"✓":"")); })),
    e("button",{type:"button",className:"pr6-btn pr6-btn-wide"},t("pr6_marcar_a_mano")));
}
/* Lo de estos tutoriales sobre la escena: su página, sus hojas y sus pasos. `o.g()` es la guía; `o.pinta`, `o.barraEn` y `o.dice`, los de la sección. */
function ttPlan(S,o){
  const {$,quieto,espera,donde,alto,ella}=S, E=React.createElement, app=s=>document.querySelector(s), nada=ttNada, di=o.di, dice=o.dice, g=()=>o.g();
  let caja=null, hoja=null, ve="", van=0;
  const cuelga=(cls,mudo)=>{ const e=document.createElement("div");e.className=cls;if(mudo)e.setAttribute("aria-hidden","true");document.body.append(e);return e; };
  const suelta=h=>{ if(h)setTimeout(()=>{ h.r.unmount();h.e.remove(); },0); };
  /* la página: se crea al entrar y se va al salir */
  const plan=(v,f)=>{ if(!caja){ const e=cuelga("tt-plan",1);e.innerHTML='<div class="tt-plan-in"></div>';caja={e,r:ReactDOM.createRoot(e.firstChild,{identifierPrefix:"ttp"})};o.barraEn(e,"plan"); }
    ve=v;caja.e.classList.toggle("abre",v==="recibos"&&f===2);ReactDOM.flushSync(()=>caja.r.render(E(TtPlan,{key:v,v,f})));caja.e.firstChild.scrollTop=0; };
  const cierra=()=>{ const c=caja;caja=null;if(c){ c.e.remove();setTimeout(()=>c.r.unmount(),0); } };
  const p=s=>caja&&caja.e.querySelector(s);
  /* Debajo de lo señalado tienen que caber ella y su bocadillo de dos líneas. Lo que ya cabe no se mueve. */
  const sube=s=>{ const e=p(s),q=caja.e.firstChild;if(e)q.scrollTop+=Math.max(0,e.getBoundingClientRect().bottom-(alto()-1.075*g().talla()-150)); };
  /* Las hojas de verdad, en seco: ni candado, ni Atrás, ni guardar. */
  const monta=(c,modo)=>{ const e=cuelga("tt-recibo"),r=ReactDOM.createRoot(e,{identifierPrefix:"tth"}),d=ttRecibos(modo==="edit"||c==="llega"?1:0,modo==="edit"),luz=ttLuz();hoja={e,r,c,modo};van=0;
    const com={state:d.state,set:nada,totals:d.totals,onClose:nada,ensayo:true};
    ReactDOM.flushSync(()=>r.render(c==="llega"?E(LlegaSheet,Object.assign({pack:d.charges},com)):c==="todos"?E(window.BillsManagePush,Object.assign({open:true,onGoDebts:nada},com))
      :E(window.ReciboPasos,Object.assign({mode:modo||"add",row:modo==="edit"?{kind:"fixed",id:luz.id,item:luz}:null,banks:["Banco Faro"],destinos:["Banco Faro"],onSaved:nada,onEditOther:nada,onRemove:nada},com))));
    /* la lista de verdad abriría la hoja de verdad: con la guía puesta no se llega a sus botones ni con un lector de pantalla */
    if(c==="todos"){ const b=app('[data-screen="bills-home"]');if(b)b.inert=true; } };
  const deVerdad={recibo:"add",editar:"edit",llega:""};
  /* hojas de ella: `f` es por dónde va cada una */
  const el={nueva:f=>E(TtNueva,{k:ve==="metas"?"meta":"deuda",f}),cuota:f=>E(TtCuota,{f}),meta:()=>E(TtMeta),aporta:f=>E(TtAporta,{f}),pagado:f=>E(TtPagado,{f})}, va_={};
  const pon=(c,f)=>{ va_[c]=f;o.pinta($('[data-c="'+c+'"] .sube'),el[c](f)); };
  const capa=c=>{ if(hoja){ const h=hoja;hoja=null;suelta(h); }if(c in deVerdad)monta(c,deVerdad[c]);else if(el[c])pon(c,0); };
  const cs=(c,s)=>$('[data-c="'+c+'"] '+(s||".sube"));
  /* la hoja del recibo */
  const rp=s=>app('[data-sheet="recibo-pasos"] '+s), hr=()=>app('[data-sheet="recibo-pasos"]'), enPaso=n=>()=>{ const h=hr();return h&&+h.dataset.paso>=n?h:null; };
  const toque=s=>{ const b=rp(s);if(b)b.click();return !!b; }, cifras=()=>numPadDecSep()==="."?"45.5":"45,5";
  const tecla=c=>{ const b=[...document.querySelectorAll('[data-sheet="recibo-pasos"] [data-rp4-paso="1"] .v4-keys button')].find(e=>e.textContent.trim()===c);if(b)b.click(); };
  const nombre=()=>{ if(hr()&&+hr().dataset.paso<1&&!van)toque('[data-rp4-sug="'+(rp('[data-rp4-sug="luz"]')?"luz":t("rp4_s_luz"))+'"]'); };
  const importe=()=>{ const n=cifras();while(van<n.length)tecla(n[van++]); };
  const teclea=async vale=>{ if(quieto)return importe();const n=cifras();while(van<n.length){ await espera(230);if(!vale())return;tecla(n[van++]); } };
  /* Que no lo corte el botón de abajo de la hoja. A mano y solo en vertical: `scrollIntoView` movía también el carril de los pasos. */
  const asoma=e=>{ let q=e&&e.parentElement;while(q&&!(q.scrollHeight>q.clientHeight+1&&/auto|scroll/.test(getComputedStyle(q).overflowY)))q=q.parentElement;if(q)q.scrollTop+=Math.max(0,e.getBoundingClientRect().bottom-q.getBoundingClientRect().bottom+8); };
  const cuando=()=>{ if(+hr().dataset.paso===1){ importe();toque("[data-rp4-cta]"); } };
  /* la hoja vuelve arriba al cambiar de paso: se baja al medirla */
  const dias=()=>{ const h=enPaso(2)(),d=h&&rp('[data-rp4-dia="28"]');if(d)asoma(d.parentElement);return h; };
  const dia28=async vale=>{ await espera(quieto?0:500);if(vale())toque('[data-rp4-dia="28"]'); };
  /* rellena una hoja de ella dato a dato */
  const rellena=(c,n)=>async vale=>{ for(let f=va_[c]+1;f<=n;f++){ if(!quieto){ await espera(420);if(!vale())return; }pon(c,f); } };
  const tras_=async(ms)=>{ if(!g().ocupa())return;const id=g().id();ella.toque();await espera(quieto?200:ms);if(id===g().id()&&S.viva())g().avanza(); };
  const pestana=()=>caja&&caja.e.querySelector('[data-seg="'+ve+'"]');
  const trae=()=>trozoCarga("recibo-pasos.js","ReciboPasos"), traeTodos=()=>Promise.all([trae(),trozoCarga("gestionar-recibos.js","BillsManagePush")]), editar=o_=>Object.assign({pag:"Plan",antes:()=>plan("recibos",1),capa:"editar",foco:hr,como:"sobre"},o_);
  const quien='[data-persona="tther"]', parte='[data-rp5-persona="tther"]', luz='[data-recibo="fixed_ttluz"]';
  const juego={
  recibos:{puntos:4,trae:traeTodos,pasos:[
   {n:0,pag:"Plan",antes:()=>{ plan("recibos",0);sube('[data-testid="plan-todos"]'); },tocalo:1,foco:()=>p('[data-testid="plan-todos"]'),m:6,r:20,t:()=>tf("tt_plan_abre",{x:t("pr6_todos")})},
   {n:0,pag:"Todos",tocalo:1,foco:()=>app('[data-screen="bills-home"] .pr6-mg-add'),m:6,r:24,solo:true,t:()=>tf("tt_toca_x",{x:t("mg_anadir")})},
   {n:1,pag:"Plan",capa:"recibo",antes:()=>{ if(hoja)nombre(); },foco:enPaso(1),aro:()=>rp('[data-rp4="amount"]').parentElement,ar:20,am:6,como:"sobre",t:di("tt_rec_cuanto"),tras:teclea},
   {n:1,pag:"Plan",capa:"recibo",antes:cuando,foco:dias,aro:()=>rp('[data-rp4-dia="28"]').parentElement,ar:18,am:4,como:"sobre",solo:true,t:di("tt_rec_cuando"),tras:dia28},
   {n:1,pag:"Plan",antes:()=>{ plan("recibos",1);sube(luz); },foco:()=>p(luz),m:5,r:20,solo:true,t:()=>tf("tt_rec_sale",{x:t("rp4_s_luz")})},
   {n:2,pag:"Plan",antes:()=>{ plan("recibos",1);sube('[data-testid="plan-llega"]'); },tocalo:1,foco:()=>p('[data-testid="plan-llega"]'),m:6,r:20,t:dice("recibos",2)},
   {n:2,pag:"Plan",capa:"llega",foco:()=>app('[data-testid="llega-banco"]').closest(".v4-sheet"),aro:()=>app('[data-testid="llega-banco"]'),ar:20,am:4,como:"sobre",solo:true,t:di("tt_rec_llega")},
   {n:3,pag:"Plan",antes:()=>{ plan("recibos",2);sube('[data-testid="plan-paid"]'); },foco:()=>p('[data-testid="plan-paid"]'),m:5,r:22,t:dice("recibos",3)}]},
  "r-varios":{puntos:3,trae,pasos:[
   editar({n:0,antes:()=>{ plan("recibos",1);asoma(rp('[data-act="mas-opciones"]')); },aro:()=>rp('[data-act="mas-opciones"]'),am:4,ar:18,t:()=>tf("tt_vs_g1",{x:t("rp5_mas")}),toca:e=>e.closest('[data-act="mas-opciones"]')?g().avanza():g().late()}),
   editar({n:1,antes:()=>{ plan("recibos",1);abreMas(); },aro:()=>rp(quien),x:()=>innerWidth-64,am:4,ar:18,t:dice("r-varios",1),toca:e=>e.closest(quien)?g().avanza():g().late()}),
   editar({n:2,antes:()=>{ plan("recibos",1);abreMas();if(!rp(parte))toque(quien); },foco:()=>{ const e=rp('[data-testid="rp5-tu-parte"]');if(e)asoma(e);return hr(); },aro:()=>[rp(parte),rp('[data-testid="rp5-tu-parte"]')],am:4,ar:18,t:dice("r-varios",2)})]},
  "r-meses":{puntos:2,trae,pasos:[
   editar({n:0,antes:()=>{ plan("recibos",1);aCuando(); },foco:()=>hr()&&+hr().dataset.paso===2?hr():null,aro:()=>rp(".rp4-freqs"),am:5,ar:18,t:()=>tf("tt_ms_g1",{x:t("rp4_t_when")})}),
   editar({n:1,antes:()=>{ plan("recibos",1);aCuando(); },foco:()=>hr()&&+hr().dataset.paso===2?hr():null,aro:()=>rp('[data-rp4-freq="bimestral"]'),am:4,ar:16,t:dice("r-meses",1),tras:async vale=>{ await espera(quieto?0:600);if(vale())toque('[data-rp4-freq="bimestral"]'); }})]},
  "r-varia":{puntos:1,trae,pasos:[
   editar({n:0,antes:()=>{ plan("recibos",1);toque('[data-rp4-fila="1"]'); },foco:()=>hr()&&+hr().dataset.paso===1?hr():null,aro:()=>rp('[data-rp4="variable"]'),am:5,ar:18,t:dice("r-varia",0),
    toca:e=>{ if(!e.closest('[data-rp4="variable"]'))return g().late();toque('[data-rp4="variable"]');tras_(700); }})]},
  "r-pagado":{puntos:3,pasos:[
   {n:0,pag:"Plan",antes:()=>{ plan("recibos",1);sube(luz); },tocalo:1,foco:()=>p(luz),m:5,r:20,t:dice("r-pagado",0)},
   {n:1,pag:"Plan",capa:"pagado",antes:()=>pon("pagado",0),foco:()=>cs("pagado"),aro:()=>cs("pagado",".tt-pagado"),ar:18,am:1,como:"sobre",t:()=>tf("tt_toca_x",{x:t("pr6_ya_pagado_btn")}),toca:e=>e.closest(".tt-pagado")?g().avanza():g().late()},
   {n:2,pag:"Plan",capa:"pagado",antes:()=>pon("pagado",1),foco:()=>cs("pagado"),aro:()=>[cs("pagado",".pr6-cands"),cs("pagado",".pr6-btn-wide")],ar:20,am:1,como:"sobre",t:()=>tf("tt_pg_g3",{x:t("pr6_marcar_a_mano")}),
    toca:e=>{ if(e.closest(".pr6-btn-wide"))return tras_(200);if(e.closest(".pr6-cand")!==cs("pagado",".pr6-cand"))return g().late();pon("pagado",2);tras_(700); }}]},
  deuda:{puntos:5,pasos:[
   {n:0,pag:"Plan",antes:()=>plan("deudas",0),tocalo:1,foco:()=>p('[data-act="debt-add"]'),m:6,r:22,t:dice("deuda",0)},
   {n:1,pag:"Plan",capa:"nueva",antes:()=>{ if(ve!=="deudas")plan("deudas",0);pon("nueva",0); },foco:()=>cs("nueva"),x:()=>innerWidth-64,aro:()=>[cs("nueva",".rp4-amt"),cs("nueva",".rpa-grid")],ar:18,am:4,como:"sobre",t:dice("deuda",1),tras:rellena("nueva",4)},
   {n:1,pag:"Plan",antes:()=>{ plan("deudas",1);sube('[data-debt-id="ttcoche"]'); },foco:()=>p('[data-debt-id="ttcoche"]'),m:5,r:20,solo:true,t:di("tt_deu_sale")},
   {n:2,pag:"Gastos",antes:()=>o.gastos({cuota:1}),tocalo:1,foco:()=>$(".tt-gastos .v4-mov"),m:5,r:22,t:di("tt_deu_gasto")},
   {n:2,pag:"Gastos",capa:"cuota",antes:()=>pon("cuota",0),foco:()=>cs("cuota"),x:()=>innerWidth-64,aro:()=>cs("cuota",".tt-deuda"),ar:20,am:4,como:"sobre",solo:true,t:()=>tf("tt_deu_es",{x:t("f_adj_deuda"),y:t("tt_coche")}),
    toca:e=>{ if(e.closest(".tt-deuda")){ pon("cuota",1);ella.toque();return g().marca(cs("cuota",'[data-deuda="0"]'),5,18); }if(e.closest('[data-deuda="0"]')){ pon("cuota",2);return tras_(650); }g().late(); },va:()=>{ pon("cuota",2);tras_(650); }},
   {n:3,pag:"Plan",antes:()=>{ plan("deudas",1);sube(".tt-amort"); },tocalo:1,foco:()=>p(".tt-amort"),m:5,r:20,t:dice("deuda",3)},
   {n:3,pag:"Plan",antes:()=>{ plan("deudas",3);sube(".tt-amort .dbx-res"); },foco:()=>p(".tt-amort .dbx-res"),m:6,r:18,solo:true,t:di("tt_deu_quitas")},
   {n:4,pag:"Plan",antes:()=>{ plan("deudas",2);sube('[data-sec="cero"]'); },foco:()=>p('[data-sec="cero"]'),m:6,r:20,t:dice("deuda",4)}]},
  meta:{puntos:4,pasos:[
   {n:0,pag:"Plan",antes:()=>plan("metas",0),tocalo:1,foco:()=>p('[data-act="goal-new"]'),m:6,r:22,t:dice("meta",0)},
   {n:1,pag:"Plan",capa:"nueva",antes:()=>{ if(ve!=="metas")plan("metas",0);pon("nueva",0); },foco:()=>cs("nueva"),x:()=>innerWidth-64,aro:()=>cs("nueva",".rpa-in"),ar:18,am:4,como:"sobre",t:dice("meta",1),tras:rellena("nueva",3)},
   {n:1,pag:"Plan",antes:()=>{ plan("metas",1);sube('[data-goal-id="ttviaje"]'); },foco:()=>p('[data-goal-id="ttviaje"]'),m:5,r:20,solo:true,t:di("tt_met_sale")},
   {n:2,pag:"Plan",antes:()=>{ plan("metas",1);sube('[data-goal-id="ttviaje"]'); },tocalo:1,foco:()=>p('[data-goal-id="ttviaje"]'),m:5,r:20,t:di("tt_met_toca")},
   {n:2,pag:"Plan",capa:"meta",foco:()=>cs("meta"),aro:()=>cs("meta",".rpt-btn"),ar:20,am:4,como:"sobre",solo:true,t:()=>tf("tt_met_aporta",{x:t("gl_contribute")}),toca:e=>e.closest(".rpt-btn")?g().avanza():g().late()},
   {n:2,pag:"Plan",capa:"aporta",foco:()=>cs("aporta"),aro:()=>[cs("aporta",".v4-apuntar-amt"),cs("aporta",".v4-cta")],ar:20,am:7,como:"sobre",solo:true,t:di("tt_met_pon"),tras:rellena("aporta",1),toca:e=>e.closest(".v4-cta")?g().avanza():g().late()},
   {n:3,pag:"Plan",antes:()=>{ plan("metas",2);sube('[data-goal-id="ttviaje"]'); },foco:()=>p('[data-goal-id="ttviaje"]'),m:5,r:20,t:dice("meta",3)}]}};
  function abreMas(){ const b=rp('[data-act="mas-opciones"]');if(b&&b.getAttribute("aria-expanded")!=="true")b.click(); }
  function aCuando(){ if(hr()&&+hr().dataset.paso!==2)toque('[data-rp4-fila="2"]'); }
  return {juego,plan,capa,pestana,entra:x=>{ if(x==="Todos")return monta("todos");if(hoja&&hoja.c==="todos")capa("");if(!caja)plan("recibos",0); },cierra,barra:()=>p(".botnav"),fin(){ cierra();capa(""); }};
}
/* Tutoriales de «Tu dinero»: las inversiones y preguntarle a la ardilla. Va dentro de `tutoriales.js` (scripts/build-app.mjs).
   «Tus inversiones» de verdad coge el candado y el Atrás y lee precios de la red: aquí se pinta con sus mismas clases y textos, y datos inventados.
   El chat, igual: de `chat.js` solo se usa el estilo. Montado, contestaría con los movimientos de quien mira. */
const ttCasa=()=>TT_BANCOS[2];
function ttOro(){ return t("met_xau").replace(/ \(.*/,""); }
/* Quita el signo que llevan dibujado los botones: en una frase estorba. */
function ttSin(k){ return t(k).replace(/^[^\p{L}]+/u,""); }
const ttMas=function(n){ return React.createElement("div",{style:{fontSize:11,fontWeight:750,color:"var(--mint)"}},"+"+eur0(n)); };
/* Fila del bróker: la misma en Cartera y en su pantalla. */
function ttBroker(v,p,n,abierto){
  const e=React.createElement;
  return e("button",{type:"button",className:"v4-mov",style:abierto===undefined?null:{margin:0,border:0,background:"transparent"}},
    e("div",{className:"tile",style:{background:"transparent",border:"none",padding:0}},ttLogo(ttCasa(),44)),
    e("div",{className:"nm"},e("div",null,ttCasa()[0]),e("div",{className:"meta"},n===1?t("v4_inv_position"):tf("iv_positions",{n:n}))),
    e("div",{style:{textAlign:"right",flex:"0 0 auto"}},e("div",{className:"am num"},eur0(v)),ttMas(v-p)),e(I.chev,{className:"chev"+(abierto?" open":"")}));
}
function TtCartera(){
  const e=React.createElement, l=[["d_liquid","mint",1820],["d_invest","blue",2400]];
  return e("div",{className:"tt-app tt-gastos tt-mes"},e("h1",{className:"v4-title serif"},t("v4_cartera_title")),
    e("div",{className:"v4-card v4-card-hero"},e("div",{className:"v4-micro"},t("d_networth")),e("div",{className:"serif num cartera-hero-amt"},eur0(4220)),
      e("div",{className:"v4-stackbar",style:{marginTop:16}},l.map(function(x){ return e("i",{key:x[0],style:{flex:x[2],background:"var(--"+x[1]+")"}}); })),
      e("div",{className:"v4-legend v4-legend-lineas"},l.map(function(x){ return e("button",{key:x[0],type:"button",className:"v4-legend-btn"},e("b",{style:{background:"var(--"+x[1]+")"}}),e("span",{className:"v4-legend-nom"},t(x[0]))," ",eur0(x[2])); }))),
    e("div",{className:"tt-carinv"},e("div",{className:"v4-sec-h v4-section-h"},e("span",null,t("v4_inversiones")),e("button",{type:"button",className:"link"},t("v4_all"))),
      e("div",{className:"v4-card-list"},ttBroker(2400,2200,1))));
}
/* `a`: sin alta, o cuántos datos lleva puestos. `oro`: ya guardada. `f`: 0 de hace un rato, 1 leyendo precios, 2 al día. */
function TtInver({a,oro,f}){
  const e=React.createElement, fondo=f===2?2431:2400, v=fondo+(oro?1060:0), p=2200+(oro?1000:0), hora=new Date(Date.now()-(f===2?0:108e5)).toLocaleTimeString(loc(),{hour:"2-digit",minute:"2-digit"});
  const campo=function(k,x,sel){ return e("label",{className:"v4-field-label"},t(k),sel?e("select",{className:"af-in"},e("option",null,x)):e("input",{className:"af-in",value:x,readOnly:true})); };
  const fila=function(n,v_,p_,tipo){ return e("div",{className:"row"+(tipo?" tt-oro":"")},e("div",{className:"rl"},e(LogoInv,{nombre:n,kind:tipo||"fondo",size:38}),e("div",null,e("div",{className:"rname"},n),tipo&&e("div",{className:"rsub"},t("iv_manual")))),
    e("div",{className:"rval num"},eur(v_),e("div",{className:"rvsub"},"+"+eur0(v_-p_)))); };
  return e("div",{className:"settings-push v4-investments-push open tt-app tt-inv"},e("div",{className:"settings-push-h"},e("button",{type:"button",className:"back"},"‹"),e("h1",null,t("iv_title"))),
    e("div",{className:"v4-investments-full"},
      e("section",{className:"v4-card v4-card-hero",style:{padding:20}},e("div",{className:"v4-micro"},t("iv_now")),
        e("div",{className:"serif num",style:{fontSize:"clamp(30px,10.5vw,40px)",fontWeight:550,letterSpacing:"-1px",lineHeight:1.05,marginTop:6,whiteSpace:"nowrap"}},eur(v)),
        e("div",{className:"curtoggle",style:{marginTop:12}},["€","$","£"].map(function(c,i){ return e("button",{key:c,type:"button",className:"curbtn"+(i?"":" on")},c); })),
        e("div",{className:"v4-stackbar",style:{marginTop:16}},e("i",{style:{flex:p,background:"var(--cream)"}}),e("i",{style:{flex:v-p,background:"var(--mint)"}})),
        e("div",{className:"v4-legend"},e("span",null,e("b",{style:{background:"var(--cream)"}}),tf("iv_put",{amount:eur(p)})),e("span",null,e("b",{style:{background:"var(--mint)"}}),tf("iv_gained",{amount:eur(v-p)}))),
        e("div",{style:{fontSize:13,fontWeight:750,color:"var(--mint)",marginTop:10}},tf("iv_percent",{pct:"+"+((v/p-1)*100).toFixed(2),upd:tf("iv_updated",{time:hora})}))),
      e("div",{className:"v4-sec-h tt-donde",style:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginTop:22}},e("span",null,t("iv_where")),e("button",{type:"button",className:"v4-link-mini"},t(f===1?"iv_refreshing":"iv_refresh"))),
      a!=null&&e("section",{className:"v4-card tt-alta",style:{padding:16}},e("div",{className:"v4-sec-h",style:{marginBottom:12}},t("iv_add_manual")),campo("iv_broker",ttCasa()[0],true),campo("iv_name",a>0?ttOro():""),
        e("div",{className:"tt-cuanto",style:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:8}},campo("iv_value_field",a>1?"1060":""),campo("iv_cost_field",a>2?"1000":"")),
        e("div",{className:"curtoggle",style:{marginTop:12}},["€","$"].map(function(c,i){ return e("button",{key:c,type:"button",className:"curbtn"+(i?"":" on")},c); })),
        e("div",{style:{display:"flex",gap:8,marginTop:14}},["inv_save","inv_cancel"].map(function(k,i){ return e("button",{key:k,type:"button",className:"btn "+(i?"btn-ghost":"btn-primary"),style:{minHeight:44,flex:1}},t(k)); }))),
      e("div",{className:"v4-card",style:{padding:0,overflow:"hidden",borderColor:"var(--mint-deep)"}},ttBroker(v,p,oro?2:1,true),e("div",{className:"v4-inv-drop",style:{padding:"0 14px 14px"}},fila(t("type_fondo"),fondo,2200),oro&&fila(ttOro(),1060,1000,"metal"))),
      a==null&&e("button",{type:"button",className:"v4-card tt-mas",style:{width:"100%",minHeight:52,borderStyle:"dashed",background:"transparent",color:"var(--mint)",fontWeight:800}},t("iv_add"))));
}
/* El chat. `q`: lo escrito en la caja. `f`: 0 sin preguntar, 1 pensando, 2 contestado. */
const TT_LIMITE=900, TT_QUEDA=360, TT_DIAS=12;
function TtChat({q,f}){
  const e=React.createElement, dia=e("b",null,eur0(TT_QUEDA/TT_DIAS)), si=t("ch_l_si").split("{x}"), p=eurParts(TT_QUEDA);
  const chips=(f?["ch_q_dinero","ch_q_semana"]:["ch_q_dinero","ch_q_llego","ch_q_semana"]).map(function(k){ return e("button",{key:k,type:"button",className:"ch-chip"},t(k)); });
  return e("div",{className:"v4-sheet aely-help-sheet ch-hoja"},e("div",{className:"v4-sheet-handle"}),
    e("div",{className:"aely-help-sheet-h"},e("div",{className:"ch-tit"},e("h1",{className:"serif"},t("help_title")),e("p",{className:"ch-estado"},t(f===1?"ch_mirando":"ch_miro"))),e("button",{type:"button",className:"aely-help-x"},"✕")),
    e("div",{className:"aely-help-body v4-sheet-body ch-log"+(f?"":" ch-vacia")},
      f?e("div",{className:"ch-dice"},t("ch_que")):e("div",{className:"aely-help-intro ch-bienv"},e("span",null,t("v4_hola_anon")),e("b",{className:"serif"},t("ch_que"))),
      f>0&&e("div",{className:"ch-yo ch-entra"},t("ch_q_llego")),
      f===1&&e("div",{className:"ch-puntos ch-entra"},e("i"),e("i"),e("i")),
      f===2&&e("div",{className:"ch-resp ch-entra"},e("div",{className:"ch-dice"},si[0],dia,si[1]+" "+tf("ch_l_dias",{n:TT_DIAS})),
        e("div",{className:"ch-tarj"},e("div",{className:"ch-th"},e("b",null,t("ch_l_titulo")),e("span",null,t("ch_hoy"))),
          e("div",{className:"ch-cifra"},p.ent,e("span",null,p.sep+p.dec+" "+p.sym)),e("div",{className:"ch-nota"},tf("ch_l_limite",{x:eur0(TT_LIMITE)})))),
      f!==1&&e("div",{className:"aely-help-topics"},chips,e("button",{type:"button",className:"ch-chip ch-mas"},t("ch_mas")))),
    e("div",{className:"aely-help-composer"},e("textarea",{className:"v4-bills-search aely-help-q",rows:1,readOnly:true,value:q||"",placeholder:t("ch_escribe")}),e("button",{type:"button",className:"btn btn-primary aely-help-send"},t("help_send"))));
}
/* Como `ttPlan`: sus páginas y sus pasos sobre la escena de los tutoriales. */
function ttDinero(S,o){
  const {$,quieto,espera,alto,ella}=S, E=React.createElement, di=o.di, dice=o.dice, g=()=>o.g(), pag=p=>$('[data-p="'+p+'"] .tt-car'), en=s=>pag("Inver").querySelector(s);
  let v={};
  /* Debajo de lo señalado caben ella y su bocadillo; lo que ya cabe no se mueve. */
  const sube=(p,s)=>{ const q=pag(p),e=q.querySelector(s);q.scrollTop+=Math.max(0,e.getBoundingClientRect().bottom-(alto()-1.075*g().talla()-150)); };
  const inver=(x,s)=>{ v=x;o.pinta(pag("Inver"),E(TtInver,x));pag("Inver").scrollTop=0;if(s)sube("Inver",s); };
  const pon=x=>{ v=Object.assign({},v,x);o.pinta(pag("Inver"),E(TtInver,v)); };
  const rellena=async vale=>{ for(let a=v.a+1;a<=3;a++){ if(!quieto){ await espera(420);if(!vale())return; }pon({a}); } };
  /* «Actualizar inversiones»: lee, cambia la cifra y se deja ver antes de acabar */
  const alDia=async()=>{ if(!g().ocupa()||v.f)return;const id=g().id(),vale=()=>id===g().id()&&S.viva();ella.toque();pon({f:1});await espera(quieto?200:900);if(!vale())return;pon({f:2});g().marca(en(".v4-card-hero"),5,26);await espera(quieto?1200:1500);if(vale())g().avanza(); };
  /* El chat: `hasta`, lo que tiene que quedar a la vista justo encima de la caja de escribir. */
  let c={q:"",f:0};
  const hoja=()=>$('[data-c="chat"] .sube'), ch=s=>hoja().querySelector(s), izq=()=>24+g().talla()*.5;
  const charla=(x,hasta)=>{ c=x;o.pinta(hoja(),E(TtChat,c));const l=ch(".ch-log"),e=hasta&&ch(hasta);l.scrollTop=0;if(e)l.scrollTop=Math.max(0,e.getBoundingClientRect().bottom+12-l.getBoundingClientRect().bottom); };
  const teclea=async vale=>{ const x=t("ch_q_llego");while(!quieto&&c.q.length<x.length){ await espera(c.q?42:300);if(!vale()||c.f)return;charla({q:x.slice(0,c.q.length+1),f:0}); }if(!c.f){ charla({q:x,f:0});g().marca(ch(".aely-help-send"),4,18); } };
  /* Si aún se estaba escribiendo, se acaba de escribir y se manda. */
  const manda=async()=>{ if(!g().ocupa())return;const id=g().id(),vale=()=>id===g().id()&&S.viva();ella.toque();charla({q:t("ch_q_llego"),f:0});await espera(quieto?120:200);if(!vale())return;charla({q:"",f:1});await espera(quieto?600:1300);if(vale())g().avanza(); };
  const juego={pregunta:{puntos:4,trae:()=>trozoCarga("chat.js","ChatArdilla"),pasos:[
   {n:0,pag:"Inicio",tocalo:1,foco:o.ardilla,m:7,r:40,t:dice("pregunta",0)},
   {n:1,pag:"Inicio",capa:"chat",antes:()=>charla({q:"",f:0}),foco:()=>ch(".aely-help-composer"),aro:()=>ch(".aely-help-q"),m:0,am:4,ar:18,como:"sobre",t:dice("pregunta",1),tras:teclea,toca:e=>e.closest(".aely-help-composer")?manda():g().late(),va:manda},
   {n:2,pag:"Inicio",capa:"chat",antes:()=>charla({q:"",f:2},".ch-resp"),foco:()=>ch(".ch-resp"),aro:()=>ch(".ch-tarj"),am:3,ar:26,como:"sobre",x:izq,t:dice("pregunta",2)},
   {n:3,pag:"Inicio",capa:"chat",antes:()=>charla({q:"",f:2},".ch-mas"),foco:()=>ch(".ch-mas"),am:4,ar:18,como:"sobre",x:izq,aro:()=>ch(".ch-mas"),t:dice("pregunta",3),toca:e=>e.closest(".ch-mas")?g().avanza():g().late(),va:()=>g().avanza()}]},
   inver:{puntos:4,pasos:[
   {n:0,pag:"Cartera",tocalo:1,antes:()=>sube("Cartera",".tt-carinv"),foco:()=>pag("Cartera").querySelector(".tt-carinv"),m:7,r:22,t:dice("inver",0)},
   {n:1,pag:"Inver",tocalo:1,antes:()=>inver({f:0},".tt-mas"),foco:()=>en(".tt-mas"),m:6,r:24,t:()=>tf("tt_toca_x",{x:ttSin("iv_add")})},
   {n:2,pag:"Inver",antes:()=>inver({f:0,a:0},".tt-alta"),foco:()=>en(".tt-alta"),aro:()=>en(".tt-cuanto"),m:6,r:26,am:6,t:dice("inver",2),tras:rellena},
   {n:2,pag:"Inver",antes:()=>inver({f:0,oro:1},".tt-oro"),foco:()=>en(".tt-oro"),m:6,r:18,solo:true,t:()=>tf("tt_inv_ya",{x:eur0(60)})},
   {n:3,pag:"Inver",antes:()=>inver({f:0,oro:1},".tt-donde"),tocalo:1,foco:()=>[en(".v4-card-hero"),en(".tt-donde")],aro:()=>en(".tt-donde .v4-link-mini"),m:6,r:28,am:6,ar:16,t:dice("inver",3),va:alDia}]}};
  return {juego,entra:p=>{ if(p==="Cartera"){ o.pinta(pag(p),E(TtCartera));pag(p).scrollTop=0;o.barraDe(p,"cartera"); } }};
}
/* TUTORIALES: la página con sus tarjetas, la hoja de cada uno y los guiados que la app necesita enseñar tocando.
   Los guiados usan la app de verdad donde se puede (tu círculo, el «+») y pantallas de prueba con sus mismas clases donde habría que
   leer el banco o guardar algo. Nada de aquí escribe en el estado: lo único que queda es la lista de hechos, en este aparato.
   PARA AÑADIR UNO: su línea en `ttLista`, su dibujo en `TT_DIB`, su premio en `fiesta` y, si es guiado, sus pasos en `juego`. */
const TT_HECHOS="micartera_tut_hechos";
const TT_DIB={
viaje:'<circle class="a" cx="27" cy="38" r="11.500"/><path class="a" d="M8 84V74a19 19 0 0 1 38 0v10z"/><circle class="b" cx="133" cy="38" r="11.500"/><path class="b" d="M114 84V74a19 19 0 0 1 38 0v10z"/><g transform="rotate(-7 64 46)"><path class="c" d="M53 15h22l-4 9 6 9-6 9 6 9-6 9 4 9-5.500 6-5.500-6-5.500 6-5.500-6z"/><path class="s" d="M60 27h5M60 39h5M60 51h5"/></g><g transform="rotate(7 96 46)"><path class="c" d="M107 15H85l-4 9 6 9-6 9 6 9-6 9 4 9 5.500 6 5.500-6 5.500 6 5.500-6z"/><path class="s" d="M95 27h5M95 39h5M95 51h5"/></g>',
conoce:'<rect class="c" x="53" y="9" width="54" height="104" rx="12"/><rect class="b" x="61" y="19" width="38" height="18" rx="6"/><rect class="b" x="61" y="42" width="17" height="15" rx="5"/><rect class="b" x="82" y="42" width="17" height="15" rx="5"/><circle class="a" cx="80" cy="77" r="11"/><path class="o" d="M80 72v10M75 77h10"/><path class="l pu" d="M16 80Q24 26 50 27"/><path class="l pu" d="M112 29Q136 32 140 56"/><path class="a" d="M140 62l3.400 8 8 3.400-8 3.400-3.400 8-3.400-8-8-3.400 8-3.400z"/>',
banco:'<path class="a" d="M20 42L49 22l29 20v5H20z"/><rect class="b" x="26" y="51" width="8" height="22" rx="2"/><rect class="b" x="45" y="51" width="8" height="22" rx="2"/><rect class="b" x="64" y="51" width="8" height="22" rx="2"/><rect class="a" x="19" y="77" width="60" height="7" rx="3"/><path class="l pu" d="M84 60h22"/><rect class="c" x="110" y="18" width="36" height="66" rx="9"/><rect class="a" x="117" y="28" width="22" height="8" rx="4"/><rect class="b" x="117" y="41" width="22" height="8" rx="4"/><rect class="b" x="117" y="54" width="22" height="8" rx="4"/>',
gasto:'<path class="s" d="M62 34q-6-6 0-12t0-12M78 34q-6-6 0-12t0-12"/><path class="l" d="M94 50h7a9.500 9.500 0 0 1 0 19h-9" style="stroke-width:5"/><path class="a" d="M45 42h50v23a18 18 0 0 1-18 18H63a18 18 0 0 1-18-18z"/><path class="s" d="M38 90h64"/><circle class="c" cx="118" cy="33" r="15"/><path class="l" d="M118 26v14M111 33h14"/>',
sitio:'<rect class="b" x="16" y="52" width="128" height="36" rx="11"/><circle class="w" cx="42" cy="70" r="11"/><rect class="w" x="69" y="59" width="22" height="22" rx="5"/><path class="w" d="M118 58l13 22h-26z" style="stroke-width:3;stroke:var(--bg-2)"/><circle class="a" cx="42" cy="70" r="7.500"/><rect class="a" x="71" y="10" width="18" height="18" rx="4.500" transform="rotate(9 80 19)"/><path class="l pu" d="M80 35v14"/><path class="a" d="M124 14l10 17h-20z" transform="rotate(-12 124 24)"/>',
despensa:'<rect class="a" x="55" y="10" width="50" height="12" rx="5"/><rect class="c" x="50" y="25" width="60" height="64" rx="15"/><g><path class="b" d="M60 66q0 15 8.500 17Q77 81 77 66z"/><path class="a" d="M58 66q0-8 10.500-8T79 66q0 2-2 2H60q-2 0-2-2zM67 54h3v5h-3z"/></g><path class="b" d="M82 66q0 15 8.500 17Q99 81 99 66z"/><path class="a" d="M80 66q0-8 10.500-8t10.500 8q0 2-2 2H82q-2 0-2-2zM89 54h3v5h-3z"/><path class="b" d="M71 45q0 11 8.500 12Q88 56 88 45z"/><path class="a" d="M69 45q0-8 10.500-8T90 45q0 2-2 2H71q-2 0-2-2zM78 33h3v5h-3z"/><path class="l pu" d="M22 80a22 22 0 0 1 20-33M138 80a22 22 0 0 0-20-33"/>',
subs:'<rect class="c" x="40" y="17" width="80" height="72" rx="13"/><path class="b" d="M53 18.300h54a11.700 11.700 0 0 1 11.700 11.700v5H41.300v-5A11.700 11.700 0 0 1 53 18.300z"/><path class="l" d="M58 10v13M102 10v13" style="stroke-width:4.500"/><circle class="b" cx="56" cy="49" r="6"/><circle class="b" cx="104" cy="49" r="6"/><circle class="b" cx="56" cy="70" r="6"/><circle class="a" cx="80" cy="49" r="8"/><circle class="a" cx="104" cy="71" r="8"/><circle cx="80" cy="71" r="8" style="stroke-width:2.400;stroke-dasharray:4 3.500;stroke:var(--k)"/>',
recibos:'<path class="c" d="M50 10h54v72l-9-7-9 7-9-7-9 7-9-7-9 7z"/><path class="s" d="M61 26h32M61 38h32M61 50h18"/><circle class="a" cx="108" cy="58" r="17"/><path class="o" d="M100.500 58.500l5.500 5.500 10-11" style="stroke-width:3.600"/>',
deuda:'<rect class="b" x="20" y="24" width="20" height="62" rx="6"/><rect class="b" x="45" y="38" width="20" height="48" rx="6"/><rect class="b" x="70" y="53" width="20" height="33" rx="6"/><rect class="a" x="95" y="69" width="20" height="17" rx="6"/><path class="l pu" d="M31 14Q76 22 103 58"/><path class="l" d="M131 86V38"/><path class="a" d="M131 37h19l-5.500 8.500L150 54h-19z"/>',
meta:'<path class="b" d="M10 88L62 27q4-4 8 0l20 24 9-9q4-4 8 0l43 46z"/><path class="a" d="M52 39l10-12q4-4 8 0l10 12-7.500 5-6.500-5-7 5z"/><path class="l" d="M66 25V7"/><path class="a" d="M66 6h20l-6 7 6 7H66z"/><path class="pu" d="M34 86Q62 80 56 66T66 47" style="stroke-width:3;stroke:var(--bg-2)"/>',
inver:'<rect class="b" x="24" y="66" width="19" height="22" rx="5"/><rect class="b" x="51" y="54" width="19" height="34" rx="5"/><rect class="b" x="78" y="60" width="19" height="28" rx="5"/><rect class="a" x="105" y="40" width="19" height="48" rx="5"/><path class="l" d="M22 50L58 32l28 9 40-26" style="stroke-width:3.600"/><path class="l" d="M113 13l14 1.500-3 13.500" style="stroke-width:3.600"/>',
pregunta:'<path class="c" d="M44 12h60a16 16 0 0 1 16 16v16a16 16 0 0 1-16 16H64L48 73V60h-4a16 16 0 0 1-16-16V28a16 16 0 0 1 16-16z"/><path class="l" d="M66 30q1-9 9-9t8.500 8q0 6-8.500 9v4" style="stroke-width:4.400"/><circle class="a" cx="75" cy="50" r="3"/><path class="a" d="M104 62h26a12 12 0 0 1 12 12v2a12 12 0 0 1-12 12h-26a12 12 0 0 1-12-12v-2a12 12 0 0 1 12-12z"/><circle class="w" cx="107" cy="75" r="3"/><circle class="w" cx="117" cy="75" r="3"/><circle class="w" cx="127" cy="75" r="3"/>'};
/* `s` son los pasos de su hoja y, los que se tocan, también lo que dice ella. `min` va en la tarjeta. */
function ttLista(){
  return [
    {id:"conoce",g:t("tt_g_empezar"),n:t("tt_con_n"),k:"mint",q:t("tt_con_q"),s:[1,2,3,4,5,6].map(function(i){ return t("tt_con_"+i); })},
    {id:"banco",g:t("tt_g_empezar"),n:t("tt_banco_n"),k:"blue",q:t("tt_banco_q"),s:[t("tt_banco_1"),tf("tt_banco_2",{a:t("bp_title"),b:t("mb_connect")}),t("tt_banco_3"),t("tt_banco_4"),t("tt_banco_5")]},
    {id:"gasto",g:t("tt_g_dia"),n:t("tt_gasto_n"),k:"tan",q:t("tt_gasto_q"),s:[t("tt_gasto_1"),t("tt_gasto_2"),t("tt_gasto_3"),tf("tt_gasto_4",{x:tf("f_cta_add",{x:""}).trim()})]},
    {id:"sitio",g:t("tt_g_dia"),n:t("tt_sitio_n"),k:"blue",q:t("tt_sitio_q"),s:[t("tt_sitio_1"),tf("tt_sitio_2",{x:t("done").replace(" ✓","")}),t("tt_sitio_3"),t("tt_sitio_4")]},
    {id:"despensa",g:t("tt_g_dia"),n:t("tt_desp_n"),k:"bellota",q:t("tt_desp_q"),s:[t("tt_desp_1"),t("tt_desp_2"),t("tt_desp_3"),tf("tt_desp_4",{x:t("desp_usar")})]},
    {id:"subs",g:t("tt_g_dia"),n:t("tt_subs_n"),k:"mint",q:t("tt_subs_q"),s:[t("tt_subs_1"),t("tt_subs_2"),t("tt_subs_3"),tf("tt_subs_4",{x:t("save")}),t("tt_subs_5")]},
    {id:"recibos",g:t("tt_g_plan"),n:t("tt_rec_n"),k:"mint",q:t("tt_rec_q"),s:[tf("tt_rec_1",{a:t("pr6_todos"),b:t("mg_anadir")}),t("tt_rec_2"),tf("tt_rec_3",{x:t("pr6_llega_t")}),tf("tt_rec_4",{x:t("pr6_ya_pagados")})],
     // Los pequeños van al pie de su hoja y no cuentan en «n de m»: quien no comparte un recibo no tiene nada pendiente.
     mas:[{id:"r-varios",n:t("tt_vs_n"),s:[tf("tt_vs_1",{x:t("rp5_mas")}),tf("tt_vs_2",{x:t("rp5_con_alguien")}),tf("tt_vs_3",{x:t("rp5_tu_parte")})]},{id:"r-meses",n:t("tt_ms_n"),s:[tf("tt_ms_1",{x:t("rp4_t_when")}),t("tt_ms_2")]},
      {id:"r-varia",n:t("tt_va_n"),s:[tf("tt_va_1",{x:t("rp4_variable")})]},{id:"r-pagado",n:t("tt_pg_n"),s:[t("tt_pg_1"),tf("tt_pg_2",{x:t("pr6_ya_pagado_btn")}),tf("tt_pg_3",{x:t("pr6_marcar_a_mano")})]}]},
    {id:"deuda",g:t("tt_g_plan"),n:t("tt_deu_n"),k:"coral",q:t("tt_deu_q"),s:[tf("tt_deu_1",{a:t("v4_plan_deudas"),b:t("mg_anadir")}),t("tt_deu_2"),tf("tt_deu_3",{x:t("f_adj_deuda")}),tf("tt_deu_4",{x:t("da_title")}),tf("tt_deu_5",{x:t("rpt_d_terminadas")})]},
    {id:"meta",g:t("tt_g_plan"),n:t("tt_met_n"),k:"tan",q:t("tt_met_q"),s:[tf("tt_met_1",{a:t("v4_plan_metas"),b:t("mg_anadir")}),t("tt_met_2"),tf("tt_met_3",{x:t("gl_contribute")}),t("tt_met_4")]},
    {id:"inver",g:t("tt_g_dinero"),n:t("iv_title"),k:"blue",q:t("tt_inv_q"),s:[tf("tt_inv_1",{x:t("iv_title")}),t("tt_inv_2"),t("tt_inv_3"),tf("tt_inv_4",{x:ttSin("iv_refresh")})]},
    {id:"pregunta",g:t("tt_g_dinero"),n:t("tt_pre_n"),k:"bellota",q:t("tt_pre_q"),s:[t("tt_pre_1"),t("tt_pre_2"),t("tt_pre_3"),tf("tt_pre_4",{x:t("ch_mas")})]},
    // Sin pasos en `juego`: solo su hoja.
    {id:"viaje",g:t("tt_g_otros"),n:t("tt_via_n"),k:"coral",q:t("tt_via_q"),s:[tf("tt_via_1",{x:t("pf_shared_row")}),tf("tt_via_2",{x:t("vj_create")}),t("tt_via_3"),tf("tt_via_4",{x:t("vj_tab_saldos")}),t("tt_via_5")]}];
}
/* Bancos inventados: un tutorial no enseña marcas ajenas ni parece que ya tengas una cuenta allí. */
const TT_BANCOS=[["Banco Faro","#3E7FC4"],["Banco Lago","#1F9E8A"],["Caja Olmo","#4E9B4A"],["Banco Brisa","#7A68D8"],["Banco Cometa","#D9783C"]];
function ttLogo(b,lado){ return React.createElement("span",{className:"tt-logo",style:{"--k":b[1],width:lado,height:lado,fontSize:lado*.46}},b[0].split(" ").pop()[0]); }
/* «Mis bancos» de prueba. `f`: 0 sin conectar, 1 conectado hace un rato (o ahora mismo), 2 a punto de caducar. */
function TtBancos({f,ya,banco}){
  const e=React.createElement, dos=f===2;
  return e("div",{className:"settings-push v4-banks open tt-app"},
    e("div",{className:"settings-push-h"},e("button",{type:"button",className:"back"},"‹"),e("h1",null,t("bp_title")),e("button",{type:"button",className:"bk-add"},"+")),
    f===0?e("div",{className:"bk-vacio"},e("div",{className:"bk-vacio-t"},t("mb_vacio")),e("button",{type:"button",className:"btn btn-primary tt-con"},t("mb_connect")))
    :e(React.Fragment,null,
      e("div",{className:"bk-upd"},e("span",null,ya||dos?t("mb_rel_now"):bkHace(Date.now()-72e5)),e("button",{type:"button",className:"bk-rf"},REFRESH_ICO())),
      e("div",{className:"bk-sec"},t("mb_sec_cuentas")),
      e("div",{className:"bk-list"},e("div",{className:"bk-row"},
        e("div",{className:"bk-slot"+(dos?" warn":""),style:{width:56,height:56}},
          dos&&e("svg",{width:56,height:56,"aria-hidden":"true"},e("circle",{className:"trk",cx:28,cy:28,r:26.5}),e("circle",{className:"val",cx:28,cy:28,r:26.5,strokeDasharray:"13 166.5"})),
          ttLogo(banco,44)),
        e("div",{className:"bk-tx"},e("div",{className:"bk-top"},e("span",{className:"bk-nm"},banco[0]),e("span",{className:"bk-am num"},eur(1820.6))),
          e("div",{className:"bk-mt"},e("span",{className:dos?"warn":"nw"},dos?bkCaduca(7):ya?t("mb_rel_now"):bkHace(Date.now()-72e5))),
          dos&&e("div",{className:"bk-act"},e("button",{type:"button",className:"bk-renew"},t("mb_renew"))))))));
}
function TtElige({si}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),
    e("div",{className:"sub-push-h"},e("h1",null,t("mb_connect")),e("button",{type:"button",className:"back"},"✕")),
    e("div",{className:"bk-grid"},TT_BANCOS.map(function(b,i){ return e("button",{type:"button",key:b[0],className:"bk-tile"+(si===i?" tt-si":""),"data-b":i},e("span",{className:"bk-tile-ic"},ttLogo(b,56)),e("span",{className:"bk-tile-lb"},b[0])); }),
      e("button",{type:"button",className:"bk-tile"},e("span",{className:"bk-tile-otro"},SRCH_ICO()),e("span",{className:"bk-tile-lb"},t("mb_other")))));
}
function TtPermiso({banco}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),e("div",{className:"tt-per"},ttLogo(banco,56),e("h1",null,banco[0]),e("p",null,t("tt_permiso")),
    e("button",{type:"button",className:"btn btn-primary tt-dar"},t("tt_dar"))));
}
/* «Gastos» de prueba. `cab` le pone la cabecera de la app, `v` la vista, `sup` la categoría del primer gasto y `lim` el límite del súper. */
function TtGastos({cab,v,sup,lim,cuota}){
  const e=React.createElement, nada=function(){}, dia=function(d){ const x=new Date(); x.setDate(x.getDate()-d); return isoLocal(x); };
  const g=[[0,[["tt_sitio_super",sup||"super",42.18],["tt_canas","bares",12.6]]],[1,[["tt_abrigo","ropa",59.9],["tt_abono","transporte",21.8]]]];
  if(cuota) g[0][1].unshift(["tt_cuota","otros",150]);
  const mes=[["super",84.36],["ropa",59.9],["transporte",43.6],["bares",38.2]];
  return e("div",{className:"tt-app tt-gastos"},
    cab?e("div",{className:"gx-head"},e("div",{className:"gx-titulo"},e("h1",{className:"v4-title serif"},t("v4_gastos_title")),e(GxSecciones,{secc:v||"movs",onSecc:nada,nSubs:0})),
      e(GxCifra,{n:mes.reduce(function(s,m){ return s+m[1]; },0)}),e("div",{className:"gx-status"},tf("gv5_spent_in",{mes:monthLong(new Date().getMonth())})))
    :e("h1",{className:"v4-title serif"},t("v4_gastos_title")),
    v==="cats"?e("div",{className:"gx-cats"},e("div",{className:"gx-cats-lista"},mes.map(function(m){
      const c=catOf(m[0]), l=m[0]==="super"&&lim>0;
      return e("button",{key:m[0],type:"button",className:"v4-gastos-cat gx-cat","data-cat":m[0]},e("span",{className:"gx-cat-ic",style:{background:c.color+"22",color:c.color}},c.icon),
        e("span",{className:"gx-cat-txt"},e("span",{className:"v4-gastos-cat-row"},e("span",{className:"v4-gastos-cat-name"},catName(m[0])),e("span",{className:"v4-gastos-cat-amt num"},eur(m[1]))),
          l&&e("span",{className:"v4-gastos-cat-hint"},tf("v4_gastos_cat_limit",{x:eur0(lim)})),
          e("span",{className:l?"bar":"gx-cat-rel"},e("i",{style:{width:Math.min(100,m[1]/(l?lim:mes[0][1])*100)+"%",background:c.color}})))); })))
    :e("div",{className:"gx-list"},g.map(function(x){ return e("section",{key:x[0],className:"gx-dia"},
      e("div",{className:"gx-dia-h"},e("span",{className:"gx-dia-t"},t(x[0]?"g_yesterday":"g_today")),e("span",{className:"gx-dia-tot num"},eur(x[1].reduce(function(s,m){ return s+m[2]; },0)))),
      x[1].map(function(m){ return e(MovRow,{key:m[0],e:{id:m[0],merchant:t(m[0]),amount:m[2],category:m[1],date:dia(x[0])},l:"",onOpen:nada}); })); })));
}
/* La ficha de un gasto, con lo justo para cambiarle la categoría. La de verdad mide y mueve la pantalla que tiene detrás. */
function TtFicha({si}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),
    e("div",{className:"v4-ficha-amount-row"},e("div",{className:"v4-ficha-amount serif num"},eur(42.18))),
    e("div",{className:"v4-input v4-ficha-concept"},t("tt_sitio_super")),
    e("div",{className:"v4-ficha-cat-title"},e("span",{className:"v4-ficha-cat-t"},t("f_cat"))),
    e(ExpenseCategoryGrid,{items:["super","bares","transporte","hogar","ocio","otros"].map(catOf),selected:si,onPick:function(){}}),
    e("div",{className:"v4-ficha-foot"},e("span",{className:"v4-ficha-saved"},t("f_autosaved")),e("button",{type:"button",className:"v4-ficha-done"},t("done"))));
}
function TtLimite({x}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"ts-title"},tf("g_cat_budget_title",{cat:catName("super")})),e("div",{className:"ts-hint"},t("g_cat_budget_sub")),
    e("div",{className:"af-in num ask-in"},e("span",{style:x?null:{color:"var(--muted-2)"}},x||200)),
    e("div",{className:"ask-chips"},[100,200,300].map(function(n){ return e("button",{key:n,type:"button",className:"chip"+(x===n?" active":""),"data-n":n},eur0(n)); })),
    e("div",{className:"ask-btns"},e("button",{type:"button",className:"btn btn-ghost"},t("fj_cancel")),e("button",{type:"button",className:"btn btn-primary tt-ok"},t("save"))));
}
/* «Inicio» de prueba: el total, la tarjeta del mes y dos cargos. `f`: 0 a mitad de mes, 1 en el límite con lo guardado a la vista,
   2 con ello ya puesto. La franja va aquí y no en `despensa.js`: la suya trae su propia ardilla y guarda. */
const TT_GUARDADO=120;
function TtMes({x,f}){
  const e=React.createElement, limite=x+(f===2?TT_GUARDADO:0), gasta=f?x:Math.round(x*.74), pct=Math.round(gasta/limite*100), queda=limite-gasta;
  const tono=cyclePaceState(gasta,limite,22,31).tone, arco=f===2?despensaArco(pct,Math.round(TT_GUARDADO/limite*100)):null, trazo=arco?arco.resto:Math.min(100,pct), p=eurParts(18240.6);
  const aro=function(o){ return e("circle",Object.assign({cx:38,cy:38,r:32,fill:"none",strokeWidth:6,strokeLinecap:"round",pathLength:100},o)); };
  const hoy=new Date(), cargo=function(d,n,a){ const q=new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate()+d); return e("div",{className:"v4-charge",key:n},
    e("div",{className:"dt"},e("div",{className:"d"},String(q.getDate()).padStart(2,"0")),e("div",{className:"m"},monthLong(q.getMonth()).slice(0,3))),e("div",{style:{flex:1,minWidth:0}},e("div",{className:"nm"},t(n))),e("div",{className:"am num"},eur(a))); };
  return e("div",{className:"tt-app tt-gastos tt-mes"},
    e("div",{className:"v4-hero v42-net"},e("div",{className:"v4-net-current-head"},e("div",{className:"v4-micro"},t("d_networth"))),
      e("div",{className:"v4-hero-amt num"},p.sign+p.ent,e("span",null,p.sep+p.dec+" "+p.sym)),
      e("div",{className:"v42-net-delta",style:{color:"var(--mint)"}},tf("v42_net_cmp_up",{x:eur0(312),when:t("v42_net_when_1")}))),
    e("div",{className:"v42-cycle-section"},e("div",{className:"v42-cycle-head"},e("span",null,t("v42_this_month")),e("span",{className:"link"},t("v4_all"))),
      e("div",{className:"v4-card desp",style:{padding:0,overflow:"hidden"}},
        e("div",{className:"v4-budget v42-cycle",style:{color:"var(--"+tono+")","--cycle-color":"var(--"+tono+")"}},
          e("div",{className:"v4-ring v42-cycle-ring"},e("svg",{width:76,height:76,viewBox:"0 0 76 76","aria-hidden":true},
            e("circle",{cx:38,cy:38,r:32,fill:"none",stroke:"var(--sur2)",strokeWidth:6}),
            aro({key:f,className:"v42-cycle-draw",stroke:"currentColor",strokeDasharray:trazo+" 100",transform:"rotate(-90 38 38)",style:{"--cycle-pct":trazo}}),
            arco&&aro({className:"desp-arco",stroke:"var(--bellota)",strokeDasharray:arco.largo+" 100",transform:"rotate("+(-90+3.6*arco.desde)+" 38 38)"})),
            e("div",{className:"v42-cycle-percent num"},pct,e("span",null,"%"))),
          e("div",{className:"v4-budget-txt"},
            e("div",{className:"ph v42-cycle-amount"},f===2&&e("span",{className:"v42-cycle-of"},t("v42_remaining")),e("span",{className:"serif num",style:{color:"var(--text)"}},eur0(queda)),
              f!==2&&e("span",{className:"v42-cycle-of"},tf("v42_cycle_of",{x:eur0(limite)}))),
            e("div",{className:"v42-cycle-pace"},f===2?t("desp_linea"):e(React.Fragment,null,e("b",null,tf("v42_cycle_daily",{x:eur0(Math.floor(queda/9))}))," ",tf("v42_cycle_days",{n:9}))))),
        f===1&&e("div",{className:"desp-franja"},e("div",{className:"desp-t"},despensaPartes("desp_t",{x:e("b",null,eur0(TT_GUARDADO))})),e("div",{className:"desp-s"},t("desp_s")),
          e("button",{type:"button",className:"btn btn-primary"},t("desp_usar"))))),
    e("div",{className:"v4-section"},e("div",{className:"v4-section-h"},e("span",null,t("v4_upcoming")),e("span",{className:"link"},t("v4_all"))),
      e("div",{className:"v4-card",style:{padding:"6px 16px"}},cargo(1,"tt_movil",42.9),cargo(3,"tt_abono",21.8))));
}
/* La hoja del presupuesto, sin su propuesta: esa sale de los datos de quien la abre. */
function TtPresupuesto({x}){
  const e=React.createElement, b=function(d,s){ return e("button",{type:"button","aria-label":s,"data-d":d},s); };
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),e("div",{className:"v4-sheet-body"},
    e("div",{className:"serif",style:{fontSize:22,fontWeight:550,marginBottom:8}},t("v4_budget_sheet")),e("p",{style:{color:"var(--muted)",fontSize:13.5,lineHeight:1.45,margin:"0 0 18px"}},t("v4_budget_sheet_h")),
    e("div",{className:"v4-ob-stepper"},b(-50,"−"),e("div",{className:"serif num"},eur0(x)),b(50,"+"))),e("button",{type:"button",className:"v4-cta",style:{marginTop:18}},t("save")));
}
/* Suscripciones: el calendario de la app con recibos inventados y sin forma de guardar (`set` no hace nada). `va` es la que ya va con el
   móvil. El «hoy» no pasa del día 12: a final de mes estaría todo pagado y no quedaría nada que enseñar. */
const TT_INCLUIDAS=["Prime Video","Netflix","HBO Max","Disney+"];
function ttSubs(va){
  const q=new Date(), hoy=new Date(q.getFullYear(),q.getMonth(),Math.min(12,q.getDate()),12), f=function(id,name,amount,day,category){ return {id:id,name:name,amount:amount,day:day,freq:"mes",account:"faro",category:category}; };
  const state={accounts:[{id:"tt1",ent:"faro",name:"Banco Faro",value:1820.6,role:"ambos"}],expenses:[],settings:{},
    fixed:[f("ttm",t("tt_movil"),42.9,14,"telefonia"),f("tts","Spotify",11.99,19,"suscripciones"),f("tti","iCloud",2.99,24,"suscripciones"),f("tty","YouTube Premium",13.99,28,"suscripciones")],
    subsDentro:va?[{id:"ttv",nombre:va,category:"suscripciones",recibo:"ttm",desde:hoy.getFullYear()*12+hoy.getMonth(),en:1},{id:"ttq",preg:"ttm",en:1}]:[]};
  return {state:state,m:window.calSubsModelo(state,[],hoy.getTime())};
}
function TtSubs({state,m}){
  const e=React.createElement, nada=function(){}, lin=useRef(null), info=useRef(null);
  return e("div",{className:"tt-app tt-gastos tt-subs"},
    e("div",{className:"gx-head"},e("div",{className:"gx-titulo"},e("h1",{className:"v4-title serif"},t("v4_gastos_title")),e(GxSecciones,{secc:"subs",onSecc:nada,nSubs:0})),
      e(GxCifra,{n:m.mes(m.hoy.ym).total}),e("div",{className:"gx-status"},tf("cs_porpagar",{m:monthLong(m.hoy.m-1)}))),
    // El calendario busca su página por la clase, en móvil una y en tableta la otra.
    e("div",{className:"page gx-secc"},e(window.CalendarioSubs,{m:m,state:state,set:nada,activa:true,lineaRef:lin,infoRef:info,showToast:nada,l10n:CURLANG})));
}
function TtIncluye({si}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),e("div",{className:"cs-ficha"},e("h1",null,tf("cs_inc_q",{x:t("tt_movil")})),
    e("div",{className:"cs-pills"},TT_INCLUIDAS.map(function(n){ return e("button",{key:n,type:"button",className:"cs-pill"+(si===n?" si":""),"aria-pressed":si===n},e(IconoDe,{nombre:n,cat:"suscripciones",size:26}),n); })),
    e("button",{type:"button",className:"cs-btn p"},t("save")),e("button",{type:"button",className:"cs-btn"},t("cs_ninguna"))));
}
function ttPaginaHtml(){
  return '<section class="pag" data-p="Tut"><div class="barra-t"><button type="button" class="v" aria-label="'+t("v4_back")+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1 tabindex="-1">'+t("tt_tit")+'</h1></div>'
    +'<div class="portada"><p>'+t("tt_portada")+'</p><div class="ap"></div></div><div class="avan"><span></span><div><i></i></div></div><div class="grupos"></div></section>'
    +'<section class="pag" data-p="Bancos" aria-hidden="true"></section><section class="pag" data-p="Gastos" aria-hidden="true"><div class="tt-mov"></div></section><section class="pag" data-p="Mes" aria-hidden="true"><div class="tt-mes0"></div></section>'
    +["Cartera","Inver"].map(function(p){ return '<section class="pag" data-p="'+p+'" aria-hidden="true"><div class="tt-car"></div></section>'; }).join("")
    +["elige","permiso","cat","limite","presu","incluye","nueva","cuota","meta","aporta","pagado"].map(function(c){ return '<div class="capa" data-c="'+c+'"><div class="velo"></div><div class="sube panel tt-hoja"></div></div>'; }).join("")
    +'<div class="capa" data-c="ficha"><div class="velo"></div><div class="sube panel fic" role="dialog" aria-modal="true"></div></div><div class="capa" data-c="chat"><div class="velo"></div><div class="sube"></div></div>'+ttCapas();
}
/* `d()` son las props al día; `avisa("guia"|"ficha"|"")` dice a React qué cierra Atrás. */
function ttTutoriales(S,d,avisa,fuera){
  const {raiz,$,$$,quieto,espera,ancho,alto,donde,ahora,confeti,corro,ella}=S, TUTS=ttLista(), MINIS=TUTS.flatMap(x=>(x.mas||[]).map(y=>Object.assign({madre:x.id},y))), cual=id=>TUTS.find(x=>x.id===id)||MINIS.find(x=>x.id===id), cuantos=()=>TUTS.filter(x=>hechos.has(x.id)).length, pTut=$('[data-p="Tut"]'), F=$(".fic");
  const CASA={e:$(".ap"),a:112,x:0,y:8,lado:1,k:1};
  let hechos=new Set(), pag="Tut", capa, fichaDe="", tHoja=0, banco=TT_BANCOS[0], hoja=null, gx=0;
  try{ hechos=new Set((JSON.parse(localStorage.getItem(TT_HECHOS))||[]).filter(cual)); }catch(e){}
  const apunta=id=>{ hechos.add(id);try{ localStorage.setItem(TT_HECHOS,JSON.stringify([...hechos])); }catch(e){} };
  /* pantallas de prueba: React, con las clases y los trozos de la app */
  const raices=new Map(), pinta=(donde_,el)=>{ let r=raices.get(donde_);if(!r)raices.set(donde_,r=ReactDOM.createRoot(donde_,{identifierPrefix:"tt"+raices.size}));ReactDOM.flushSync(()=>r.render(el)); };
  const E=React.createElement, app=s=>document.querySelector(s);
  const bancos=(f,ya)=>pinta($('[data-p="Bancos"]'),E(TtBancos,{f,ya,banco}));
  const ir=p=>{ pag=p;if(p==="Plan"||p==="Todos")P.entra(p);else P.cierra();D.entra(p);$$(".pag").forEach(e=>e.classList.toggle("on",e.dataset.p===p));if(p==="Inicio"){ d().goTab(0);const n=app(".botnav");if(n)n.classList.remove("botnav-hidden");let e=circulo();for(;e&&e!==document.body;e=e.parentElement)if(e.scrollTop)e.scrollTop=0;window.scrollTo(0,0); }
    if(p==="Gastos"){ $(".tt-mov").scrollTop=0;$(".tt-mov").classList.remove("corta");pinta($(".tt-mov"),E(TtGastos));barraDe(p,"gastos"); }else if(p==="Mes"){ mes(0);barraDe(p,"inicio"); } };
  const aLaVistaDe=s=>[...document.querySelectorAll(s)].find(e=>{ const x=e.getBoundingClientRect();return x.width>0&&x.left>=0&&x.right<=innerWidth+1; }), circulo=()=>aLaVistaDe(".v4-avatar"), ardilla=()=>aLaVistaDe("button.ardilla");
  /* «Gastos» con lo que va cambiando: la categoría del súper y su límite */
  let supCat="otros", limite=0;
  const gastos=v=>pinta($(".tt-mov"),E(TtGastos,{cab:1,v,sup:supCat,lim:limite}));
  const ponCat=c=>{ supCat=c;pinta($('[data-c="cat"] .sube'),E(TtFicha,{si:c})); };
  const ponLim=n=>{ limite=n;pinta($('[data-c="limite"] .sube'),E(TtLimite,{x:n})); };
  /* «Inicio» de prueba: el límite que se elige y en qué punto va. Con la tarjeta siempre a la misma altura, la pantalla no salta entre pasos. */
  let presu=900;
  const mes=f=>{ const p=$(".tt-mes0");pinta(p,E(TtMes,{x:presu,f}));p.scrollTop=0;p.scrollTop=Math.max(0,donde($(".tt-mes .v42-cycle-section"))[1]-alto()*.2); };
  const ponPresu=n=>{ presu=Math.min(3000,Math.max(100,n));pinta($('[data-c="presu"] .sube'),E(TtPresupuesto,{x:presu})); };
  /* «Usarlos»: la franja se va, la cifra cambia y se deja ver antes de acabar */
  const usa=async()=>{ if(!g.ocupa())return;const id=g.id(),vale=()=>id===g.id()&&S.viva(),f=$(".tt-mes .desp-franja");ella.toque();
    if(!quieto){ f.animate([{opacity:1},{opacity:0}],{duration:240,easing:"ease",fill:"forwards"});await espera(240);if(!vale())return; }
    mes(2);g.marca($(".tt-mes .desp"),6,26);await espera(quieto?1600:2100);if(vale())g.avanza(); };
  /* Suscripciones: `inc`, la que has marcado. `ve()` y `k`: lo que se enseña y a qué altura de la pantalla acaba como mucho. En una
     pantalla corta no cabe bajo la cabecera, que se queda fija arriba y le cortaba el título: ahí la cabecera sube con lo demás. */
  let inc="";
  const subs=(ve,k)=>{ const p=$(".tt-mov");pinta(p,E(TtSubs,ttSubs(inc)));p.scrollTop=0;p.classList.remove("corta");if(!ve)return;
    const e=ve(),c=$(".tt-subs .gx-head"),y=k()-e.offsetHeight,corta=y<donde(c)[1]+c.offsetHeight+8,r=$(".prueba");p.classList.toggle("corta",corta);
    p.scrollTop=Math.max(0,donde(e)[1]-(corta?Math.max(y,r.offsetTop+r.offsetHeight+12):y)); };
  const ponInc=n=>{ inc=n;pinta($('[data-c="incluye"] .sube'),E(TtIncluye,{si:n})); };
  const calen=()=>$(".tt-subs .cs-cal"), pregunta=()=>$('.tt-subs [data-testid="sub-pregunta"]'), incluida=()=>$(".tt-subs .cs-lista .cs-va").closest(".cs-fila"), media=()=>alto()*.52;
  /* la barra de abajo, copiada tal cual y con la pestaña que toca encendida. Cuelga de la página, que no se desplaza: se desplaza
     lo de dentro (`.tt-mov`, `.tt-mes0`). Dentro de lo que se mueve subía con ello y tapaba la fila señalada (24/12/2026). */
  const barraDe=(pagina,tour)=>barraEn($('[data-p="'+pagina+'"]'),tour);
  const barraEn=(p,tour)=>{ const v=p.querySelector(".botnav"),n=app(".botnav:not(.tt .botnav,.tt-plan .botnav)");if(v)v.remove();if(!n)return;const c=n.cloneNode(true),tabs=[...n.querySelectorAll(".botnav-tab")],i=tabs.findIndex(e=>e.dataset.tour===tour),de=tabs.findIndex(e=>e.classList.contains("active"));
    c.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));c.classList.remove("botnav-hidden");c.querySelectorAll(".botnav-tab").forEach((e,k)=>{ e.classList.toggle("active",k===i);e.removeAttribute("aria-current"); });
    const ind=c.querySelector(".botnav-ind");if(ind&&i>=0&&de>=0)ind.style.translate=(donde_x(tabs[i])-donde_x(tabs[de]))+"px 0";p.append(c); };
  const donde_x=e=>e.getBoundingClientRect().left;
  /* La hoja de Apuntar es la de verdad, con datos inventados: `ensayo` la monta sin candado ni Atrás, y la guía nunca pulsa su botón. */
  const abreApuntar=v=>{ if(!v){ const h=hoja;hoja=null;if(h)setTimeout(()=>{ h.r.unmount();h.e.remove(); },0);return; }if(hoja)return;
    const e=document.createElement("div"),r=ReactDOM.createRoot(e,{identifierPrefix:"tta"}),nada=()=>{};e.className="tt-apuntar";document.body.append(e);hoja={e,r};van=0;
    const estado={_dataVer:6,onboarded:true,budget:700,monthStartNet:0,history:[],accounts:[{id:"tt1",ent:"Banco Faro",name:"Banco Faro",type:"cuenta",balance:1820.6,role:"diario"},{id:"tt2",ent:"efectivo",name:"Efectivo",type:"efectivo",balance:40}],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],goals:[],expenses:[],settings:{}};
    ReactDOM.flushSync(()=>r.render(E(ApuntarSheet,{open:true,ensayo:{banco:"Banco Faro"},state:estado,set:nada,onClose:nada,showToast:nada}))); };
  const abre=c=>{ if(c===capa)return;const a=capa;capa=c;if(a==="apuntar")abreApuntar(false);P.capa(c);$$(".capa").forEach(e=>e.classList.toggle("on",e.dataset.c===c));
    if(c==="apuntar")abreApuntar(true);else if(c==="elige")pinta($('[data-c="elige"] .sube'),E(TtElige,{}));else if(c==="permiso")pinta($('[data-c="permiso"] .sube'),E(TtPermiso,{banco}));
    else if(c==="cat")ponCat("otros");else if(c==="limite")ponLim(0);else if(c==="presu")ponPresu(presu);else if(c==="incluye")ponInc(""); };
  /* lo que se rellena delante de ti: teclas y concepto de la hoja de verdad */
  const hs=s=>app(".v4-exp-sheet "+s), ejemplo=()=>[t("tt_cafe"),numPadDecSep()==="."?"1.5":"1,5"];
  const tecla=c=>{ const b=[...document.querySelectorAll(".v4-exp-sheet .v4-keys button")].find(e=>e.textContent.trim()===c);if(b)b.click(); };
  const escribe=x=>{ const i=hs(".v4-ficha-concept");if(!i)return;Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),"value").set.call(i,x);i.dispatchEvent(new Event("input",{bubbles:true})); };
  const lleno=()=>{ const i=hs(".v4-ficha-concept");return i?i.value:""; };
  // `van`: teclas ya puestas. Si se pasa de paso a medio escribir, se acaba lo que falta y no se empieza otra vez.
  let van=0;
  const golpe=()=>{ if(lleno()===ejemplo()[0])return;const[c,n]=ejemplo();while(van<n.length)tecla(n[van++]);escribe(c); };
  const despacio=async vale=>{ if(lleno())return;const[c,n]=ejemplo();if(quieto)return golpe();while(van<n.length){ await espera(230);if(!vale())return;tecla(n[van++]); }for(let i=1;i<=c.length;i++){ await espera(i===1?300:95);if(!vale())return;escribe(c.slice(0,i)); } };
  const elige=(e,s)=>{ const b=e.closest&&e.closest(s);if(!b)return false;b.click();ella.toque();return true; };
  const eligeBanco=i=>{ banco=TT_BANCOS[i];pinta($('[data-c="elige"] .sube'),E(TtElige,{si:i})); };
  const alDia=async()=>{ if(!g.ocupa())return;const id=g.id();ella.toque();const s=$(".bk-rf svg");if(!quieto){ s.animate([{transform:"none"},{transform:"rotate(360deg)"}],{duration:620,easing:"ease-in-out"});await espera(560); }if(id!==g.id()||!S.viva())return;bancos(1,true);await espera(quieto?200:340);if(id===g.id()&&S.viva())g.avanza(); };
  const g=ttGuia(S,{ir,abre,barra:()=>pag==="Plan"?P.barra():pag==="Gastos"||pag==="Mes"||pag==="Cartera"?$('[data-p="'+pag+'"] .botnav'):pag==="Inicio"?app(".botnav"):null,acaba:(id,r)=>termina(id,r)});
  const dice=(id,i)=>()=>cual(id).s[i], di=k=>()=>t(k), nace=()=>{ if(!quieto)[...$$(".tt-gastos .v4-mov")].slice(0,2).forEach((e,i)=>e.animate([{opacity:0,transform:"translateY(-14px) scale(.96)"},{opacity:1,transform:"none"}],{duration:380,delay:300+i*260,fill:"backwards",easing:"cubic-bezier(.3,1.35,.5,1)"})); };
  const supermercado=()=>$('.tt-gastos .gx-cat[data-cat="super"]');
  const P=ttPlan(S,{g:()=>g,pinta,barraEn,di,dice,gastos:o=>{ pinta($(".tt-mov"),E(TtGastos,o)); }}), D=ttDinero(S,{g:()=>g,pinta,barraDe,di,dice,ardilla});
  const otroMas=()=>$('[data-p="Mes"] .botnav-fab');
  const JUEGO={
  // El recorrido de la app. Todo de prueba salvo el final, que señala a la ardilla de Inicio en su sitio.
  conoce:{puntos:6,pasos:[
   {n:0,pag:"Mes",antes:()=>{ presu=900;mes(0);$(".tt-mes0").scrollTop=0; },foco:()=>$(".tt-mes .v42-net"),m:6,r:26,t:dice("conoce",0)},
   {n:1,pag:"Mes",tocalo:1,foco:otroMas,m:8,r:40,como:"sobre",x:F=>F.x+F.w+g.talla()*.44,suelo:()=>donde($('[data-p="Mes"] .botnav'))[1]+7,t:dice("conoce",1)},
   {n:1,pag:"Inicio",capa:"apuntar",foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-amount"),hs(".v4-ficha-concept")],como:"sobre",solo:true,t:()=>tf("tt_con_cafe",{x:tf("f_cta_add",{x:""}).trim()}),
    tras:async vale=>{ await despacio(vale);if(vale())g.marca(hs(".v4-cta"),4,20); },toca:e=>e.closest(".v4-cta")?g.avanza():g.late()},
   {n:1,pag:"Mes",solo:true,t:di("tt_gasto_fin"),tras:()=>{ ella.feliz(2200);ella.colazo(); }},
   {n:2,pag:"Gastos",antes:()=>{ limite=0;gastos("cats"); },foco:()=>$(".tt-gastos .gx-cats-lista"),m:5,r:24,t:dice("conoce",2)},
   {n:3,pag:"Plan",antes:()=>P.plan("recibos",1),foco:()=>app(".tt-plan .v4-plan-tabs"),m:6,r:24,t:dice("conoce",3)},
   {n:4,pag:"Cartera",foco:()=>$('[data-p="Cartera"] .v4-card-hero'),m:6,r:28,t:dice("conoce",4)},
   {n:5,pag:"Inicio",tocalo:1,foco:ardilla,m:7,r:40,t:dice("conoce",5)}]},
  banco:{puntos:5,pasos:[
   {n:0,pag:"Inicio",tocalo:1,foco:circulo,m:7,r:40,t:di("tt_banco_0")},
   {n:1,pag:"Bancos",antes:()=>bancos(0),tocalo:1,foco:()=>$(".tt-con"),m:8,r:20,t:dice("banco",1)},
   {n:2,pag:"Bancos",capa:"elige",antes:()=>bancos(0),foco:()=>$('[data-c="elige"] .sube'),aro:()=>$(".bk-tile"),ar:20,am:3,como:"sobre",t:di("tt_banco_eliges"),toca:e=>{ const b=e.closest(".bk-tile");if(b&&b.dataset.b){ eligeBanco(+b.dataset.b);g.avanza(); }else g.late(); },va:()=>{ eligeBanco(0);g.avanza(); }},
   {n:2,pag:"Bancos",capa:"permiso",antes:()=>bancos(0),foco:()=>$('[data-c="permiso"] .sube'),aro:()=>$(".tt-dar"),ar:20,am:4,como:"sobre",solo:true,t:di("tt_banco_das"),toca:e=>e.closest(".tt-dar")?g.avanza():g.late()},
   {n:3,pag:"Bancos",antes:()=>bancos(1),tocalo:1,foco:()=>$(".bk-upd"),aro:()=>$(".bk-rf"),m:6,am:4,ar:30,t:dice("banco",3),va:alDia},
   {n:3,pag:"Gastos",antes:nace,foco:()=>[$(".tt-gastos .gx-dia-h"),...[...$$(".tt-gastos .v4-mov")].slice(0,2)],solo:true,t:di("tt_banco_entran")},
   {n:4,pag:"Bancos",antes:()=>bancos(2),foco:()=>$(".tt .bk-row")||$(".bk-row"),m:6,r:26,t:dice("banco",4)}]},
  gasto:{puntos:4,pasos:[
   {n:0,pag:"Inicio",tocalo:1,foco:()=>app(".botnav-fab"),m:8,r:40,como:"sobre",x:F=>F.x+F.w+g.talla()*.44,suelo:()=>donde(app(".botnav"))[1]+7,t:dice("gasto",0)},
   {n:1,pag:"Inicio",capa:"apuntar",foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-amount"),hs(".v4-ficha-concept")],como:"sobre",t:dice("gasto",1),tras:despacio},
   {n:2,pag:"Inicio",capa:"apuntar",antes:golpe,foco:()=>app(".v4-exp-sheet"),aro:()=>hs(".v4-ficha-pay"),como:"sobre",t:dice("gasto",2),toca:e=>elige(e,".v4-ficha-pay .v4-ficha-meta-pill")?g.avanza():g.late()},
   {n:3,pag:"Inicio",capa:"apuntar",antes:golpe,foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-cats"),hs(".v4-cta")],como:"sobre",t:dice("gasto",3),toca:e=>e.closest(".v4-cta")?g.avanza():elige(e,".v4-ficha-cats .v4-ficha-cat")||g.late()}]},
  sitio:{puntos:4,pasos:[
   {n:0,pag:"Gastos",antes:()=>{ supCat="otros";gastos(); },tocalo:1,foco:()=>$(".tt-gastos .v4-mov"),m:5,r:22,t:dice("sitio",0)},
   {n:1,pag:"Gastos",capa:"cat",antes:()=>{ supCat="otros";gastos(); },foco:()=>$('[data-c="cat"] .sube'),aro:()=>[$('[data-c="cat"] .v4-ficha-cat-title'),$('[data-c="cat"] .v4-ficha-cats')],como:"sobre",t:dice("sitio",1),
    toca:e=>{ const b=e.closest(".v4-ficha-cat");if(b){ ponCat(b.dataset.testid.split("-").pop());return g.marca($(".tt-hoja .v4-ficha-done"),5,18); }e.closest(".v4-ficha-done")&&supCat!=="otros"?g.avanza():g.late(); },va:()=>g.avanza()},
   {n:2,pag:"Gastos",antes:()=>{ if(supCat==="otros")supCat="super";gastos(); },foco:()=>$(".tt-gastos .v4-mov"),m:5,r:22,t:dice("sitio",2)},
   {n:3,pag:"Gastos",antes:()=>{ supCat="super";gastos(); },tocalo:1,foco:()=>$('.tt-gastos [data-gx-tab="cats"]'),m:6,r:20,t:dice("sitio",3)},
   {n:3,pag:"Gastos",antes:()=>{ limite=0;gastos("cats"); },foco:supermercado,m:4,r:20,solo:true,manten:1,t:()=>tf("tt_sitio_manten",{x:catName("super")}),toca:e=>e.closest(".gx-cat")===supermercado()?g.avanza():g.late()},
   {n:3,pag:"Gastos",capa:"limite",antes:()=>gastos("cats"),foco:()=>$('[data-c="limite"] .sube'),aro:()=>$('[data-c="limite"] .ask-chips'),ar:20,am:5,como:"sobre",solo:true,t:()=>tf("tt_sitio_cuanto",{x:t("save")}),
    toca:e=>{ const b=e.closest(".chip");if(b){ ponLim(+b.dataset.n);return g.marca($('[data-c="limite"] .tt-ok'),4,18); }e.closest(".tt-ok")&&limite?g.avanza():g.late(); },va:()=>g.avanza()},
   {n:3,pag:"Gastos",antes:()=>{ limite=limite||200;gastos("cats"); },foco:supermercado,m:4,r:20,solo:true,t:di("tt_sitio_ya")}]},
  despensa:{puntos:4,pasos:[
   {n:0,pag:"Mes",antes:()=>{ presu=900;mes(0); },tocalo:1,foco:()=>$(".tt-mes .desp"),m:6,r:28,t:()=>tf("tt_desp_toca",{x:t("v42_this_month")})},
   {n:0,pag:"Mes",capa:"presu",foco:()=>$('[data-c="presu"] .sube'),aro:()=>$('[data-c="presu"] .v4-ob-stepper'),como:"sobre",solo:true,t:()=>tf("tt_desp_pon",{x:t("save")}),
    toca:e=>{ const b=e.closest("[data-d]");if(b){ ponPresu(presu+ +b.dataset.d);return ella.toque(); }e.closest(".v4-cta")?g.avanza():g.late(); },va:()=>g.avanza()},
   {n:1,pag:"Mes",antes:()=>mes(0),foco:()=>$(".tt-mes .v4-budget-txt"),m:9,r:18,t:dice("despensa",1)},
   {n:2,pag:"Mes",antes:()=>mes(1),foco:()=>$(".tt-mes .desp"),m:6,r:26,t:dice("despensa",2)},
   {n:3,pag:"Mes",antes:()=>mes(1),foco:()=>$(".tt-mes .desp"),aro:()=>$(".tt-mes .desp-franja .btn"),m:6,r:26,am:4,ar:22,t:dice("despensa",3),toca:e=>e.closest(".desp-franja .btn")?usa():g.late(),va:usa}]},
  subs:{puntos:5,trae:()=>trozoCarga("calendario-subs.js","CalendarioSubs"),pasos:[
   {n:0,pag:"Gastos",antes:()=>{ inc="";subs(calen,()=>g.fondo()-120-g.talla()*.72); },foco:calen,m:5,r:24,t:di("tt_subs_aqui")},
   {n:1,pag:"Gastos",antes:()=>{ inc="";subs(); },foco:()=>[$(".tt-subs .gx-num"),$(".tt-subs .gx-status")],m:6,r:22,t:di("tt_subs_paga")},
   {n:2,pag:"Gastos",antes:()=>{ inc="";subs(pregunta,media); },tocalo:1,foco:pregunta,m:5,r:24,t:dice("subs",2)},
   {n:3,pag:"Gastos",capa:"incluye",antes:()=>{ if(!pregunta())subs(pregunta,media); },foco:()=>$('[data-c="incluye"] .sube'),aro:()=>$('[data-c="incluye"] .cs-pill'),ar:25,como:"sobre",solo:true,t:()=>tf("tt_subs_marca",{y:TT_INCLUIDAS[0],x:t("save")}),
    toca:e=>{ const b=e.closest(".cs-pill");if(b){ ponInc(b.textContent);return g.marca($('[data-c="incluye"] .cs-btn.p'),4,20); }e.closest(".cs-btn.p")&&inc?g.avanza():g.late(); },va:()=>g.avanza()},
   {n:4,pag:"Gastos",antes:()=>{ inc=inc||TT_INCLUIDAS[0];subs(incluida,media); },foco:incluida,m:5,r:24,t:di("tt_subs_ya")}]}};
  Object.assign(JUEGO,P.juego,D.juego);
  /* La primera vez en Fuvy: los mismos pasos entre un saludo y qué hacer después. */
  const estreno=()=>({puntos:6,pasos:[
   {pag:"Inicio",t:di("tt_con_hola"),b:()=>[[t("tt_con_si"),()=>g.avanza()],[t("tt_con_no"),()=>g.termina({salta:true})]],tras:()=>{ ella.saluda();ella.menea(); }},
   ...JUEGO.conoce.pasos,
   {pag:"Inicio",t:di("tt_con_fin"),b:()=>[[t("tt_ver"),()=>g.termina({hecho:true,sigue:"banco"})],[t("tt_con_no"),()=>g.termina({hecho:true})]],tras:()=>{ apunta("conoce");confeti();ella.voltereta(); }}]});
  const dib=x=>`<span class="dib"><svg viewBox="0 0 160 98" aria-hidden="true">${TT_DIB[x.id]}</svg></span>`;
  $(".grupos").innerHTML=[...new Set(TUTS.map(x=>x.g))].map(q=>{ const l=TUTS.filter(x=>x.g===q);return`<h2 class="grupo">${q}</h2><div class="rej">${l.map((x,i)=>`<button type="button" class="tu${l.length%2&&i===l.length-1?" ancha":""}" data-tu="${x.id}" style="--k:var(--${x.k})">${dib(x)}<b>${x.n}</b><em>${tf("tt_pasos",{n:JUEGO[x.id]?JUEGO[x.id].puntos:x.s.length})}</em><span class="pil"></span><span class="hec">✓ ${t("tt_hecho")}</span></button>`).join("")}</div>`; }).join("");
  const refresca=()=>{ $$(".tu").forEach(e=>{ const v=hechos.has(e.dataset.tu);e.classList.toggle("hecho",v);e.querySelector(".pil").textContent=t(v?"tt_repetir":"tt_empezar");e.querySelector(".hec").toggleAttribute("hidden",!v); });const n=cuantos();$(".avan span").textContent=tf("tt_avance",{n,m:TUTS.length});$(".avan i").style.transform=`scaleX(${n/TUTS.length})`; };
  const tarjeta=id=>$(`[data-tu="${id}"]`);
  /* vuelves a la sección con su tarjeta a la vista */
  const aLaVista=id=>{ const e=tarjeta(id),y0=donde(e)[1]+pTut.scrollTop;pTut.scrollTop=y0+e.offsetHeight+20>alto()?y0-alto()*.42:0; };
  /* a su sitio; si ha quedado fuera de la vista, ya está allí sentada: nunca cruza la pantalla corriendo */
  const aCasa=async o=>{ ella.baja(120);const y=donde(CASA.e)[1];if(y<0){ ella.pon(CASA);return true; }return ella.ve(CASA,o); };
  /* celebrar al volver: corto, y distinto en cada uno */
  const fiesta={conoce:()=>{ corro(["🏠","💶","🌰"]);ella.voltereta(); },banco:()=>{ corro(["💳","🏦","💶"]);ella.voltereta(); },gasto:()=>{ corro(["☕","🛒","🚌"]);ella.saltitos(); },sitio:()=>{ corro(["🧥","🍻","💊"]);ella.colazo(); },despensa:()=>{ corro(["🌰","🛒","💶"]);ella.voltereta(); },subs:()=>{ corro(["🎬","🎵","☁️"]);ella.saltitos(); },
   recibos:()=>{ corro(["💡","💧","📱"]);ella.saltitos(); },deuda:()=>{ confeti();ella.voltereta(); },meta:()=>{ corro(["✈️","🎯","🏖️"]);ella.saltitos(); },
   inver:()=>{ corro(["📈","🪙","📊"]);ella.colazo(); },pregunta:()=>{ ella.saluda();ella.feliz(1700);ella.menea(); }};
  const premia=async(id,entra)=>{ const nuevo=!hechos.has(id),e=tarjeta(id),k=++gx;refresca();aLaVista(id);const llega=await aCasa({alto:entra?44:30});if(!S.viva())return;apunta(id);if(k!==gx||g.activo())return;refresca();if(!llega||pag!=="Tut")return;
    if(!quieto)e.animate([{transform:"none"},{transform:"scale(1.045)",offset:.4},{transform:"none"}],{duration:480,easing:"ease-in-out"});if(entra&&fiesta[id])fiesta[id]();else ella.colazo();if(nuevo&&cuantos()===TUTS.length)confeti();
    if(entra&&id==="gasto")d().showToast(t("tt_gasto_fin")); };
  /* una capa puesta: lo de debajo no se lee ni se tabula */
  const modo=m=>{ avisa(m);document.documentElement.classList.toggle("tt-guia",m==="guia");pTut.inert=!!m; };
  const empieza=async(id,q)=>{ const k=++gx,j=JUEGO[id];
    // Lo que va aparte se pide antes de salir de aquí: si no llega, se dice por qué y sigues donde estabas. Con la actualización
    // a medias hay red de sobra: «sin conexión» mandaba a mirar el wifi, y lo que toca es reintentar.
    if(j.trae){ try{ await j.trae(); }catch(e){ if(S.viva()&&k===gx){ if(e.medias)trozoFalta(e,()=>{ if(S.viva()&&k===gx)empieza(id,q); });else d().showToast(t("err_offline")); }return; }if(!S.viva()||k!==gx)return; }
    modo("guia");abre(undefined);ella.para();g.empieza(id,j,q); };
  /* su botón de Inicio: de ahí sale la primera vez y ahí vuelve */
  const enBoton=()=>{ const e=ardilla();if(!e)return{a:90,x:ancho()/2-45,y:-140,lado:1};const [x,y,w]=ahora(e);return{a:w,x,y,lado:1}; };
  let primera=!!d().primera;
  const termina=(id,r)=>{ if(primera){ primera=false;d().alVerlo();if(!r.sigue){ if(!hechos.has("conoce"))d().showToast(t("tt_con_salta"));ir("Inicio");return ella.ve(enBoton(),{alto:40}).then(()=>{ if(S.viva())d().onClose(); }); }modo("");ir("Tut");refresca();return empieza(r.sigue); }
    modo("");ir("Tut");
    // Un pequeño vuelve a la hoja de la que salió, con su marca puesta y a la vista.
    const madre=cual(id).madre;if(madre){ if(r.hecho)apunta(id);refresca();aLaVista(madre);ficha(madre,id);if(r.hecho&&!quieto)ella.colazo();return; }if(r.hecho)return premia(id,true);refresca();aLaVista(id);ficha(id); };
  /* dos toques seguidos no abren ni cierran lo que hay debajo */
  const doble=()=>performance.now()-tHoja<350;
  /* la hoja de cada uno: ella se sienta en el borde y mira los pasos. Cada paso se toca */
  const ficha=(id,mini)=>{ const x=cual(id),j=!!JUEGO[id];gx++;fichaDe=id;tHoja=performance.now();F.style.cssText=S.vuelo.style.cssText="";F.setAttribute("aria-label",x.n);
    F.innerHTML=`<i class="asa"></i><div style="--k:var(--${x.k})">${dib(x)}</div><h1 tabindex="-1">${x.n}</h1><p class="q">${x.q}</p>${j?`<p class="tq">${t("tt_toca")}</p>`:""}<ol>${x.s.map((s,i)=>j?`<li class="to"><button type="button" data-paso="${i}"><i>${i+1}</i><span>${s}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></li>`:`<li><i>${i+1}</i><span>${s}</span></li>`).join("")}</ol>${x.mas?`<h2 class="ade">${t("tt_ademas")}</h2>${x.mas.map(y=>`<button type="button" class="peq${hechos.has(y.id)?" ya":""}" data-mini="${y.id}"${hechos.has(y.id)?` aria-label="${y.n} ${t("tt_hecho")}"`:""}><i aria-hidden="true">✓</i><span>${y.n}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`).join("")}`:""}<div class="pie"><button type="button" class="btn pri" data-ver>${j?t(hechos.has(id)?"tt_otra":"tt_ver"):t("tt_c_vale")}</button>${j?`<button type="button" class="btn nada" data-no>${t("tt_cerrar")}</button>`:""}</div>`;
    modo("ficha");abre("ficha");const b=F.querySelector(".dib"),s=F.scrollHeight-F.clientHeight;if(s>0&&s<=44)b.style.height=Math.max(48,b.offsetHeight-s)+"px";const m=mini&&F.querySelector(`[data-mini="${mini}"]`);F.scrollTop=m?F.scrollHeight:0;(m||F.querySelector("h1")).focus({preventScroll:true});
    const y=alto()-F.offsetHeight,a=Math.min(98,Math.floor(y/1.075));ella.baja();ella.ve({a,x:ancho()-26-a,y:y+4-.93*a,lado:1},{alto:36}).then(v=>{ if(v&&S.viva()&&capa==="ficha"){ ella.mira(ancho()*.3,y+190);ella.menea(); } }); };
  /* q: "ver" (el botón verde), el número de un paso, o nada para cerrar */
  const cierraFicha=q=>{ if(doble())return;tHoja=performance.now();const id=fichaDe,j=JUEGO[id];if(JUEGO[q]&&cual(q).madre===id)return empieza(q);if(j&&q==="ver")return empieza(id);if(j&&q!==undefined)return empieza(id,{suelto:true,desde:j.pasos.findIndex(p=>p.n===q)});
    modo("");abre(undefined);const e=tarjeta(id);if(e)e.focus({preventScroll:true});return q?premia(id):aCasa({alto:30}); };
  raiz.addEventListener("click",ev=>{ const b=ev.target.closest("button,.velo");if(!b||g.activo())return;
    if(b.closest('[data-c="ficha"]')){ if(b.dataset.paso)cierraFicha(+b.dataset.paso);else if(b.dataset.mini)cierraFicha(b.dataset.mini);else if(b.hasAttribute("data-ver"))cierraFicha("ver");else cierraFicha();return; }
    if(b.dataset.tu){ if(doble())return;tHoja=performance.now();return hechos.has(b.dataset.tu)||!JUEGO[b.dataset.tu]?(tHoja=0,ficha(b.dataset.tu)):empieza(b.dataset.tu); }
    if(b.closest(".barra-t"))fuera(); });
  // Con un aviso de la app encima, Escape y el tabulador son suyos.
  const tecl=ev=>{ if(g.activo()||ev.isComposing||document.querySelector(".askback"))return;if(ev.key==="Escape"){ ev.preventDefault();ev.stopPropagation();capa==="ficha"?cierraFicha():fuera(); }else if(ev.key==="Tab")mcTabTrap(ev,capa==="ficha"?F:pTut); };
  document.addEventListener("keydown",tecl,true);
  /* La hoja, bajada con el dedo: ella va sentada en su borde. Al soltarla para irse, el velo se va a la vez que la hoja. */
  const baja=()=>{ if(capa!=="ficha")return;ella.para();S.vuelo.style.cssText="";tHoja=0;cierraFicha(); };
  const sigueDedo=()=>{ if(capa!=="ficha")return;const a=F.style,b=S.vuelo.style;if(a.transform.includes("110%"))return baja();b.transition=F.classList.contains("dragging")?"none":a.transition;b.transform=a.transform; };
  refresca();
  if(primera){ ella.pon(enBoton());modo("guia");g.empieza("conoce",estreno()); }
  else{ ir("Tut");ella.pon(CASA);$(".barra-t h1").focus({preventScroll:true});ella.menea(); }
  return { atras(){ if(g.activo())g.termina({salta:true});else if(capa==="ficha")cierraFicha(); },baja,sigueDedo,hoja:F,
    fin(){ g.fin();document.removeEventListener("keydown",tecl,true);document.documentElement.classList.remove("tt-guia");abreApuntar(false);P.fin();const l=[...raices.values()];setTimeout(()=>l.forEach(r=>r.unmount()),0); } };
}
function TutorialesHoja(props){
  const raiz=useRef(null), vivo=useRef(null), datos=useRef(null);
  const [clave,setClave]=useState("");
  datos.current=props;
  const hoja=useSheetSwipe(clave==="ficha",function(){ vivo.current.baja(); },{nativeScroll:true,soloVelo:true});
  // Solo con la lista a la vista: en una guía el dedo es de la app que se enseña, y con una hoja puesta, de la hoja.
  const lado=useEdgePageClose(true,function(){ datos.current.onClose(); },clave==="",raiz,{plainScroll:true,opaca:true});
  useEffect(function(){
    ttEstilo();
    raiz.current.innerHTML=ttPaginaHtml();
    const S=ttEscena(raiz.current), h=ttTutoriales(S,function(){ return datos.current; },setClave,lado.close);
    vivo.current=h;hoja.sheetRef.current=h.hoja;
    return function(){ h.fin(); S.fin(); };
  },[]);
  useBackClose(true,lado.close);
  useBackClose(!!clave,function(){ vivo.current.atras(); },clave);
  const toques={};
  ["onTouchStart","onTouchMove","onTouchEnd","onTouchCancel"].forEach(function(k){
    toques[k]=function(e){ const h=vivo.current; if(clave!=="ficha"||!h.hoja.contains(e.target)) return; hoja.sheetTouch[k](e); h.sigueDedo(); };
  });
  return ReactDOM.createPortal(React.createElement("div",Object.assign(toques,{className:"tt tt-tut",ref:raiz,role:"dialog","aria-modal":"true","aria-label":t("tt_tit")})),document.body);
}
