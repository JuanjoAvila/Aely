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
const TT_CSS=`.tt{position:fixed;inset:0;z-index:200;overflow:hidden;color:var(--text);font-family:Manrope,system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.tt .pag{position:absolute;inset:0;z-index:1;overflow:hidden auto;overscroll-behavior:contain;background:var(--bg);visibility:hidden;opacity:0;scrollbar-width:none}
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
.tt .tt-per{display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px 0 0;text-align:center}
.tt .tt-per h1{font-size:21px}
.tt .tt-per p{color:var(--muted);font-size:15.5px;line-height:1.45;margin-bottom:8px}
html.tt-guia .v4-sheet-back{background:transparent}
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
   Un paso: `{n, pag, capa, foco(), aro(), m, r, am, ar, lx, como:'sobre'|'centro', x(F), suelo(F), t(), b(), solo, antes(), tras(), deshace(), va(), toca(el), tocalo}`.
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
  let H=null, G=0, T=null, iP=0, listo=false, tId=0;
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
  const rellena=p=>{ $(".boc-t").innerHTML=p.t();const b=$(".boc-b"),bs=p.b?p.b():[];b.innerHTML="";b.className="boc-b"+(bs.length===2&&bs[0][0].length<17?" dos":"");b.style.flexDirection=bs.length&&!b.classList.contains("dos")?"column":"";
    bs.forEach(([x,f],i)=>{ const e=document.createElement("button");e.className="btn "+(i?"gho":"pri");e.textContent=x;e.type="button";e.onclick=()=>{ if(listo)f(); };b.append(e); });
    const u=!!T.suelto;bSal.hidden=u;$(".boc .pt").innerHTML=u?"":Array.from({length:T.puntos},(_,k)=>`<i class="${k<p.n?"ya":k===p.n?"si":""}"></i>`).join("");bAtr.disabled=u||iP===0;bSig.textContent=queda()?t("tt_sig"):t("tt_listo");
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
  /* Lo de la app llega tarde (una hoja que se monta) y moviéndose (sube): se mide cuando existe y lleva tres fotogramas quieto. */
  const asienta=async p=>{ const lista=()=>[].concat(p.foco?p.foco():[],p.aro?p.aro():[]), t0=performance.now(); let antes="",n=0;
    for(;;){ const l=lista(), bien=l.every(e=>e&&e.isConnected&&e.offsetWidth>0); if(bien&&l.every(e=>raiz.contains(e))) return true;
      const h=bien?l.map(e=>ahora(e).map(v=>v.toFixed(1)).join()).join(";"):""; n=h&&h===antes?n+1:0; antes=h;
      if(n>=3) return true; if(performance.now()-t0>1600) return bien;
      await new Promise(r=>requestAnimationFrame(r)); if(!S.viva()||!T) return false; } };
  const luces=p=>{ let F=mide(p.foco(),p.m,p.r);if(p.capa)F={x:-1,y:F.y+(p.m??8),w:ancho()+2,h:alto()-F.y+60,r:27};return[F,p.aro?mide(p.aro(),p.am??5,p.ar??18):F]; };
  /* Lo de la app puede moverse con el paso ya puesto (al escribir el concepto, la hoja saca las subcategorías y crece): la luz va detrás. */
  const persigue=(p,id)=>{ let antes="";const tic=()=>{ if(id!==G||!S.viva())return;setTimeout(tic,140);if(!listo)return;const e=[].concat(p.foco(),p.aro?p.aro():[]);if(!e.every(x=>x&&x.isConnected))return;
      const [F,A]=luces(p),h=[F.x,F.y,F.w,F.h,A.x,A.y,A.w,A.h].map(Math.round).join();if(antes&&h!==antes)T.mueve=1;else if(T.mueve){ T.mueve=0;lleva(F,260);T.aro=A;ponAro(A);apunta(A); }antes=h; };tic(); };
  /* de un paso a otro */
  async function pasa(i){ const id=++G,p=T.pasos[i],vale=()=>id===G&&S.viva();iP=i;ella.baja(120);await calla();if(!vale())return;
    if(p.capa!==T.capa){ T.capa=p.capa;o.abre(p.capa); }
    if(p.pag!==T.pag){ T.pag=p.pag;o.ir(p.pag); }
    if(p.antes)p.antes();
    const hay=await asienta(p);if(!vale())return;if(!hay)return termina({salta:true});
    const bh=rellena(p);let F=null,A=null;
    if(p.foco)[F,A]=luces(p);
    const L=coloca(p,F,A||{x:0,w:0},bh);lleva(F);T.aro=A;
    const ms=tiempo(L.ella),llega=ella.ve(L.ella,{ms,alto:22});if(L.pisa){ await espera(quieto?0:ms*.52);if(!vale())return;asoma(L);if(!await llega||!vale())return;if(!quieto)bocC.animate([{transform:"none"},{transform:"translateY(4px) scale(1.012,.985)",offset:.4},{transform:"none"}],{duration:260,easing:"ease-out"}); }
    else{ if(!await llega||!vale())return;asoma(L); }
    ponAro(A);listo=true;if(A){ apunta(A);if(p.capa){ T.mueve=luces(p)[1].y!==A.y;persigue(p,id); } }if(p.tras)p.tras(vale);quietud(); }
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
  raiz.addEventListener("click",alTocar,true);document.addEventListener("keydown",alPulsar,true);
  const marca=(e,m=4,r=20)=>{ const A=T.aro=mide(e,m,r);ponAro(A);ella.toque();apunta(A);quietud(); };
  const empieza=(id,juego,q={})=>{ clearTimeout(tId);T={id,puntos:juego.puntos,pasos:juego.pasos,suelto:q.suelto,capa:undefined,pag:undefined};raiz.classList.add("guia");return pasa(q.desde||0); };
  /* quita la guía sin dejar rastro */
  const recoge=()=>{ G++;T=null;listo=false;clearTimeout(tId);raiz.classList.remove("guia");foco.classList.remove("on");aro.classList.remove("on","ya");bocC.getAnimations().forEach(a=>a.cancel());bocC.style.opacity=0;boc.classList.remove("on");o.abre(undefined); };
  const termina=(r={})=>{ const q=T;if(!q)return;recoge();o.acaba(q.id,r); };
  return { empieza, termina, avanza, late, marca, talla, id:()=>G, activo:()=>!!T, listo:()=>listo, ocupa:()=>{ if(!listo)return false;listo=false;clearTimeout(tId);return true; },
    fin(){ clearTimeout(tId);T=null;G++;document.removeEventListener("keydown",alPulsar,true); } };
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
  /* Nace cuando se va la pantalla de carga: si no, el salto de entrada se da detrás de ella. Quien ya ha tocado algo no vuelve al principio. */
  (async()=>{ hola(0).catch(()=>{});const id=++nH;for(let i=0;i<60&&document.getElementById("mc-load");i++)await espera(50);if(id===nH&&S.viva())hola(0,{nace:true}); })();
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
/* TUTORIALES: la página con sus tarjetas, la hoja de cada uno y los guiados que la app necesita enseñar tocando.
   Los guiados usan la app de verdad donde se puede (tu círculo, el «+») y pantallas de prueba con sus mismas clases donde habría que
   leer el banco o guardar algo. Nada de aquí escribe en el estado: lo único que queda es la lista de hechos, en este aparato.
   PARA AÑADIR UNO: su línea en `ttLista`, su dibujo en `TT_DIB`, su premio en `fiesta` y, si es guiado, sus pasos en `juego`. */
const TT_HECHOS="micartera_tut_hechos";
const TT_DIB={
banco:'<path class="a" d="M20 42L49 22l29 20v5H20z"/><rect class="b" x="26" y="51" width="8" height="22" rx="2"/><rect class="b" x="45" y="51" width="8" height="22" rx="2"/><rect class="b" x="64" y="51" width="8" height="22" rx="2"/><rect class="a" x="19" y="77" width="60" height="7" rx="3"/><path class="l pu" d="M84 60h22"/><rect class="c" x="110" y="18" width="36" height="66" rx="9"/><rect class="a" x="117" y="28" width="22" height="8" rx="4"/><rect class="b" x="117" y="41" width="22" height="8" rx="4"/><rect class="b" x="117" y="54" width="22" height="8" rx="4"/>',
gasto:'<path class="s" d="M62 34q-6-6 0-12t0-12M78 34q-6-6 0-12t0-12"/><path class="l" d="M94 50h7a9.500 9.500 0 0 1 0 19h-9" style="stroke-width:5"/><path class="a" d="M45 42h50v23a18 18 0 0 1-18 18H63a18 18 0 0 1-18-18z"/><path class="s" d="M38 90h64"/><circle class="c" cx="118" cy="33" r="15"/><path class="l" d="M118 26v14M111 33h14"/>'};
/* `s` son los pasos de su hoja y, los que se tocan, también lo que dice ella. `min` va en la tarjeta. */
function ttLista(){
  return [
    {id:"banco",g:t("tt_g_empezar"),n:t("tt_banco_n"),k:"blue",q:t("tt_banco_q"),s:[t("tt_banco_1"),tf("tt_banco_2",{a:t("bp_title"),b:t("mb_connect")}),t("tt_banco_3"),t("tt_banco_4"),t("tt_banco_5")]},
    {id:"gasto",g:t("tt_g_dia"),n:t("tt_gasto_n"),k:"tan",q:t("tt_gasto_q"),s:[t("tt_gasto_1"),t("tt_gasto_2"),t("tt_gasto_3"),tf("tt_gasto_4",{x:tf("f_cta_add",{x:""}).trim()})]}];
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
function TtGastos(){
  const e=React.createElement, nada=function(){}, dia=function(d){ const x=new Date(); x.setDate(x.getDate()-d); return isoLocal(x); };
  const g=[[0,[["Súper","super",42.18],["Cañas","bares",12.6]]],[1,[["Abrigo","ropa",59.9],["Abono","transporte",21.8]]]];
  const nom={"Súper":t("tt_super"),"Cañas":t("tt_canas"),"Abrigo":t("tt_abrigo"),"Abono":t("tt_abono")};
  return e("div",{className:"tt-app tt-gastos"},e("h1",{className:"v4-title serif"},t("v4_gastos_title")),
    g.map(function(x){ return e("section",{key:x[0],className:"gx-dia"},
      e("div",{className:"gx-dia-h"},e("span",{className:"gx-dia-t"},t(x[0]?"g_yesterday":"g_today")),e("span",{className:"gx-dia-tot num"},eur(x[1].reduce(function(s,m){ return s+m[2]; },0)))),
      x[1].map(function(m){ return e(MovRow,{key:m[0],e:{id:"tt-"+m[0],merchant:nom[m[0]],amount:m[2],category:m[1],date:dia(x[0])},l:"",onOpen:nada}); })); }));
}
function ttPaginaHtml(){
  return '<section class="pag" data-p="Tut"><div class="barra-t"><button type="button" class="v" aria-label="'+t("v4_back")+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1 tabindex="-1">'+t("tt_tit")+'</h1></div>'
    +'<div class="portada"><p>'+t("tt_portada")+'</p><div class="ap"></div></div><div class="avan"><span></span><div><i></i></div></div><div class="grupos"></div></section>'
    +'<section class="pag" data-p="Bancos" aria-hidden="true"></section><section class="pag" data-p="Gastos" aria-hidden="true"><div class="tt-mov"></div></section>'
    +["elige","permiso"].map(function(c){ return '<div class="capa" data-c="'+c+'"><div class="velo"></div><div class="sube panel tt-hoja"></div></div>'; }).join("")
    +'<div class="capa" data-c="ficha"><div class="velo"></div><div class="sube panel fic" role="dialog" aria-modal="true"></div></div>'+ttCapas();
}
/* `d()` son las props al día; `avisa("guia"|"ficha"|"")` dice a React qué cierra Atrás. */
function ttTutoriales(S,d,avisa){
  const {raiz,$,$$,quieto,espera,ancho,alto,donde,ahora,confeti,corro,ella}=S, TUTS=ttLista(), cual=id=>TUTS.find(x=>x.id===id), pTut=$('[data-p="Tut"]'), F=$(".fic");
  const CASA={e:$(".ap"),a:112,x:0,y:8,lado:1,k:1};
  let hechos=new Set(), pag="Tut", capa, fichaDe="", tHoja=0, banco=TT_BANCOS[0], hoja=null, gx=0;
  try{ hechos=new Set((JSON.parse(localStorage.getItem(TT_HECHOS))||[]).filter(cual)); }catch(e){}
  const apunta=id=>{ hechos.add(id);try{ localStorage.setItem(TT_HECHOS,JSON.stringify([...hechos])); }catch(e){} };
  /* pantallas de prueba: React, con las clases y los trozos de la app */
  const raices=new Map(), pinta=(donde_,el)=>{ let r=raices.get(donde_);if(!r)raices.set(donde_,r=ReactDOM.createRoot(donde_,{identifierPrefix:"tt"+raices.size}));ReactDOM.flushSync(()=>r.render(el)); };
  const E=React.createElement, app=s=>document.querySelector(s);
  const bancos=(f,ya)=>pinta($('[data-p="Bancos"]'),E(TtBancos,{f,ya,banco}));
  const ir=p=>{ pag=p;$$(".pag").forEach(e=>e.classList.toggle("on",e.dataset.p===p));if(p==="Inicio"){ d().goTab(0);const n=app(".botnav");if(n)n.classList.remove("botnav-hidden");let e=circulo();for(;e&&e!==document.body;e=e.parentElement)if(e.scrollTop)e.scrollTop=0;window.scrollTo(0,0); }
    if(p==="Gastos"){ pinta($(".tt-mov"),E(TtGastos));barraDe(); } };
  const circulo=()=>[...document.querySelectorAll(".v4-avatar")].find(e=>{ const x=e.getBoundingClientRect();return x.width>0&&x.left>=0&&x.right<=innerWidth+1; });
  /* la barra de abajo, copiada tal cual y con Gastos encendido */
  const barraDe=()=>{ const p=$('[data-p="Gastos"]'),v=p.querySelector(".botnav"),n=app(".botnav:not(.tt .botnav)");if(v)v.remove();if(!n)return;const c=n.cloneNode(true),tabs=[...n.querySelectorAll(".botnav-tab")],i=tabs.findIndex(e=>e.dataset.tour==="gastos"),de=tabs.findIndex(e=>e.classList.contains("active"));
    c.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));c.classList.remove("botnav-hidden");c.querySelectorAll(".botnav-tab").forEach((e,k)=>{ e.classList.toggle("active",k===i);e.removeAttribute("aria-current"); });
    const ind=c.querySelector(".botnav-ind");if(ind&&i>=0&&de>=0)ind.style.translate=(donde_x(tabs[i])-donde_x(tabs[de]))+"px 0";p.append(c); };
  const donde_x=e=>e.getBoundingClientRect().left;
  /* La hoja de Apuntar es la de verdad, con datos inventados: `ensayo` la monta sin candado ni Atrás, y la guía nunca pulsa su botón. */
  const abreApuntar=v=>{ if(!v){ const h=hoja;hoja=null;if(h)setTimeout(()=>{ h.r.unmount();h.e.remove(); },0);return; }if(hoja)return;
    const e=document.createElement("div"),r=ReactDOM.createRoot(e,{identifierPrefix:"tta"}),nada=()=>{};e.className="tt-apuntar";document.body.append(e);hoja={e,r};van=0;
    const estado={_dataVer:6,onboarded:true,budget:700,monthStartNet:0,history:[],accounts:[{id:"tt1",ent:"Banco Faro",name:"Banco Faro",type:"cuenta",balance:1820.6,role:"diario"},{id:"tt2",ent:"efectivo",name:"Efectivo",type:"efectivo",balance:40}],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],goals:[],expenses:[],settings:{}};
    ReactDOM.flushSync(()=>r.render(E(ApuntarSheet,{open:true,ensayo:{banco:"Banco Faro"},state:estado,set:nada,onClose:nada,showToast:nada}))); };
  const abre=c=>{ if(c===capa)return;const a=capa;capa=c;if(a==="apuntar")abreApuntar(false);$$(".capa").forEach(e=>e.classList.toggle("on",e.dataset.c===c));
    if(c==="apuntar")abreApuntar(true);else if(c==="elige")pinta($('[data-c="elige"] .sube'),E(TtElige,{}));else if(c==="permiso")pinta($('[data-c="permiso"] .sube'),E(TtPermiso,{banco})); };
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
  const g=ttGuia(S,{ir,abre,barra:()=>pag==="Gastos"?$('[data-p="Gastos"] .botnav'):pag==="Inicio"?app(".botnav"):null,acaba:(id,r)=>termina(id,r)});
  const dice=(id,i)=>()=>cual(id).s[i], di=k=>()=>t(k), nace=()=>{ if(!quieto)[...$$(".tt-gastos .v4-mov")].slice(0,2).forEach((e,i)=>e.animate([{opacity:0,transform:"translateY(-14px) scale(.96)"},{opacity:1,transform:"none"}],{duration:380,delay:300+i*260,fill:"backwards",easing:"cubic-bezier(.3,1.35,.5,1)"})); };
  const JUEGO={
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
   {n:3,pag:"Inicio",capa:"apuntar",antes:golpe,foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-cats"),hs(".v4-cta")],como:"sobre",t:dice("gasto",3),toca:e=>e.closest(".v4-cta")?g.avanza():elige(e,".v4-ficha-cats .v4-ficha-cat")||g.late()}]}};
  const dib=x=>`<span class="dib"><svg viewBox="0 0 160 98" aria-hidden="true">${TT_DIB[x.id]}</svg></span>`;
  $(".grupos").innerHTML=[...new Set(TUTS.map(x=>x.g))].map(q=>{ const l=TUTS.filter(x=>x.g===q);return`<h2 class="grupo">${q}</h2><div class="rej">${l.map((x,i)=>`<button type="button" class="tu${l.length%2&&i===l.length-1?" ancha":""}" data-tu="${x.id}" style="--k:var(--${x.k})">${dib(x)}<b>${x.n}</b><em>${tf("tt_pasos",{n:JUEGO[x.id]?JUEGO[x.id].puntos:x.s.length})}</em><span class="pil"></span><span class="hec">✓ ${t("tt_hecho")}</span></button>`).join("")}</div>`; }).join("");
  const refresca=()=>{ $$(".tu").forEach(e=>{ const v=hechos.has(e.dataset.tu);e.classList.toggle("hecho",v);e.querySelector(".pil").textContent=t(v?"tt_repetir":"tt_empezar");e.querySelector(".hec").toggleAttribute("hidden",!v); });const n=hechos.size;$(".avan span").textContent=tf("tt_avance",{n,m:TUTS.length});$(".avan i").style.transform=`scaleX(${n/TUTS.length})`; };
  const tarjeta=id=>$(`[data-tu="${id}"]`);
  /* vuelves a la sección con su tarjeta a la vista */
  const aLaVista=id=>{ const e=tarjeta(id),y0=donde(e)[1]+pTut.scrollTop;pTut.scrollTop=y0+e.offsetHeight+20>alto()?y0-alto()*.42:0; };
  /* a su sitio; si ha quedado fuera de la vista, ya está allí sentada: nunca cruza la pantalla corriendo */
  const aCasa=async o=>{ ella.baja(120);const y=donde(CASA.e)[1];if(y<0){ ella.pon(CASA);return true; }return ella.ve(CASA,o); };
  /* celebrar al volver: corto, y distinto en cada uno */
  const fiesta={banco:()=>{ corro(["💳","🏦","💶"]);ella.voltereta(); },gasto:()=>{ corro(["☕","🛒","🚌"]);ella.saltitos(); }};
  const premia=async(id,entra)=>{ const nuevo=!hechos.has(id),e=tarjeta(id),k=++gx;refresca();aLaVista(id);const llega=await aCasa({alto:entra?44:30});if(!S.viva())return;apunta(id);if(k!==gx||g.activo())return;refresca();if(!llega||pag!=="Tut")return;
    if(!quieto)e.animate([{transform:"none"},{transform:"scale(1.045)",offset:.4},{transform:"none"}],{duration:480,easing:"ease-in-out"});if(entra&&fiesta[id])fiesta[id]();else ella.colazo();if(nuevo&&hechos.size===TUTS.length)confeti();
    if(entra&&id==="gasto")d().showToast(t("tt_gasto_fin")); };
  /* una capa puesta: lo de debajo no se lee ni se tabula */
  const modo=m=>{ avisa(m);document.documentElement.classList.toggle("tt-guia",m==="guia");pTut.inert=!!m; };
  const empieza=(id,q)=>{ gx++;modo("guia");abre(undefined);ella.para();g.empieza(id,JUEGO[id],q); };
  const termina=(id,r)=>{ modo("");ir("Tut");if(r.hecho)return premia(id,true);refresca();aLaVista(id);ficha(id); };
  /* dos toques seguidos no abren ni cierran lo que hay debajo */
  const doble=()=>performance.now()-tHoja<350;
  /* la hoja de cada uno: ella se sienta en el borde y mira los pasos. Cada paso se toca */
  const ficha=id=>{ const x=cual(id),j=!!JUEGO[id];gx++;fichaDe=id;tHoja=performance.now();F.setAttribute("aria-label",x.n);
    F.innerHTML=`<i class="asa"></i><div style="--k:var(--${x.k})">${dib(x)}</div><h1 tabindex="-1">${x.n}</h1><p class="q">${x.q}</p>${j?`<p class="tq">${t("tt_toca")}</p>`:""}<ol>${x.s.map((s,i)=>j?`<li class="to"><button type="button" data-paso="${i}"><i>${i+1}</i><span>${s}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></li>`:`<li><i>${i+1}</i><span>${s}</span></li>`).join("")}</ol><div class="pie"><button type="button" class="btn pri" data-ver>${j?t(hechos.has(id)?"tt_otra":"tt_ver"):t("tt_c_vale")}</button>${j?`<button type="button" class="btn nada" data-no>${t("tt_cerrar")}</button>`:""}</div>`;
    modo("ficha");abre("ficha");const b=F.querySelector(".dib"),s=F.scrollHeight-F.clientHeight;if(s>0&&s<=44)b.style.height=Math.max(48,b.offsetHeight-s)+"px";F.scrollTop=0;F.querySelector("h1").focus({preventScroll:true});
    const y=alto()-F.offsetHeight,a=Math.min(98,Math.floor(y/1.075));ella.baja();ella.ve({a,x:ancho()-26-a,y:y+4-.93*a,lado:1},{alto:36}).then(v=>{ if(v&&S.viva()&&capa==="ficha"){ ella.mira(ancho()*.3,y+190);ella.menea(); } }); };
  /* q: "ver" (el botón verde), el número de un paso, o nada para cerrar */
  const cierraFicha=q=>{ if(doble())return;tHoja=performance.now();const id=fichaDe,j=JUEGO[id];if(j&&q==="ver")return empieza(id);if(j&&q!==undefined)return empieza(id,{suelto:true,desde:j.pasos.findIndex(p=>p.n===q)});
    modo("");abre(undefined);const e=tarjeta(id);if(e)e.focus({preventScroll:true});return q?premia(id):aCasa({alto:30}); };
  raiz.addEventListener("click",ev=>{ const b=ev.target.closest("button,.velo");if(!b||g.activo())return;
    if(b.closest('[data-c="ficha"]')){ if(b.dataset.paso)cierraFicha(+b.dataset.paso);else if(b.hasAttribute("data-ver"))cierraFicha("ver");else cierraFicha();return; }
    if(b.dataset.tu){ if(doble())return;tHoja=performance.now();return hechos.has(b.dataset.tu)||!JUEGO[b.dataset.tu]?(tHoja=0,ficha(b.dataset.tu)):empieza(b.dataset.tu); }
    if(b.closest(".barra-t"))d().onClose(); });
  const tecl=ev=>{ if(g.activo()||ev.isComposing)return;if(ev.key==="Escape"){ ev.preventDefault();ev.stopPropagation();capa==="ficha"?cierraFicha():d().onClose(); }else if(ev.key==="Tab")mcTabTrap(ev,capa==="ficha"?F:pTut); };
  document.addEventListener("keydown",tecl,true);
  ir("Tut");refresca();ella.pon(CASA);$(".barra-t h1").focus({preventScroll:true});ella.menea();
  return { atras(){ if(g.activo())g.termina({salta:true});else if(capa==="ficha")cierraFicha(); },
    fin(){ g.fin();document.removeEventListener("keydown",tecl,true);document.documentElement.classList.remove("tt-guia");abreApuntar(false);const l=[...raices.values()];setTimeout(()=>l.forEach(r=>r.unmount()),0); } };
}
function TutorialesHoja(props){
  const raiz=useRef(null), vivo=useRef(null), datos=useRef(null);
  const [clave,setClave]=useState("");
  datos.current=props;
  useEffect(function(){
    ttEstilo();
    raiz.current.innerHTML=ttPaginaHtml();
    const S=ttEscena(raiz.current), h=ttTutoriales(S,function(){ return datos.current; },setClave);
    vivo.current=h;
    return function(){ h.fin(); S.fin(); };
  },[]);
  useBackClose(true,function(){ datos.current.onClose(); });
  useBackClose(!!clave,function(){ vivo.current.atras(); },clave);
  return ReactDOM.createPortal(React.createElement("div",{className:"tt tt-tut",ref:raiz,role:"dialog","aria-modal":"true","aria-label":t("tt_tit")}),document.body);
}
