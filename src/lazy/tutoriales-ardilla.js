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
