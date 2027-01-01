/* CALENDARIO DE SUSCRIPCIONES, la hoja que se pasa (23/12/2026). Va entre calendario-logica.js y calendario-subs.js en el mismo
   fichero publicado. Sin React a propósito: cada mes se pinta una vez en un lienzo y el vuelo solo mueve triángulos, así
   que pasar de mes no re-renderiza nada mientras la hoja está en el aire. */

/* La hoja que se enrolla, pintada de una vez en un solo lienzo (WebGL). Antes eran 28 tiras de DOM con 115
   animaciones: con la flecha iban solas, pero con el dedo había que mover las 115 en cada cuadro y saltaba. */
function calMotor(cv, o){
  const W=o.W, H=o.H, D=o.dpr, AR=o.arriba, AB=o.abajo, LA=o.lado, N=56;
  const gl=cv.getContext("webgl",{alpha:true,antialias:true,depth:true,premultipliedAlpha:true,powerPreference:"high-performance"});
  if(!gl) return null;
  const CW=W+LA*2, CH=H+AR+AB;
  cv.width=Math.round(CW*D); cv.height=Math.round(CH*D);
  cv.style.cssText="position:absolute;pointer-events:none;left:"+(-LA)+"px;top:"+(-AR)+"px;width:"+CW+"px;height:"+CH+"px";
  const INC=9*Math.PI/180, RADIO=30, SI=Math.sin(INC), CO=Math.cos(INC);
  const V=H/2*CO+W/2*SI, U=W/2*CO+H/2*SI, alto=2*V/N;
  const prog=function(vs,fs){
    const p=gl.createProgram();
    [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].forEach(function(x){ const s=gl.createShader(x[0]); gl.shaderSource(s,x[1]); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p,s); });
    gl.bindAttribLocation(p,0,"a"); gl.bindAttribLocation(p,1,"b"); gl.linkProgram(p); return p;
  };
  /* La misma perspectiva de la maqueta (1500 px, punto de fuga al 35 % del alto), en píxeles de la hoja. `a` = x,y,z;
     `b` = u,v de la textura y sombra. */
  const VS="attribute vec3 a;attribute vec3 b;varying vec3 v;uniform vec4 c;uniform vec2 f;void main(){float w=1.-a.z/1500.;vec2 p=f*w+(a.xy-f);"
    +"gl_Position=vec4((p.x+c.x*w)/c.z*2.-w,w-(p.y+c.y*w)/c.w*2.,-a.z/400.*w,w);v=b;}";
  const hojaP=prog(VS,"precision mediump float;varying vec3 v;uniform sampler2D s,r;uniform float dos;void main(){if(v.x<0.||v.x>1.||v.y<0.||v.y>1.)discard;vec4 q;if(!gl_FrontFacing||dos<.5)q=texture2D(s,v.xy);else{q=texture2D(r,v.xy);q.rgb*=v.z;}if(q.a<.02)discard;gl_FragColor=q;}");
  const velo=prog(VS,"precision mediump float;varying vec3 v;void main(){gl_FragColor=vec4(0.,0.,0.,v.z);}");
  const uni=function(p){ gl.useProgram(p); gl.uniform4f(gl.getUniformLocation(p,"c"),LA,AR,CW,CH); gl.uniform2f(gl.getUniformLocation(p,"f"),W/2,H*.35); };
  uni(velo); uni(hojaP);
  gl.uniform1i(gl.getUniformLocation(hojaP,"s"),0); gl.uniform1i(gl.getUniformLocation(hojaP,"r"),1); const uDos=gl.getUniformLocation(hojaP,"dos");
  const tex=function(){ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]].forEach(function(p){ gl.texParameteri(gl.TEXTURE_2D,p[0],p[1]); }); return t; };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  const sube=function(t,c){ gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,t); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c); };
  const tRev=tex(), tAni=tex(), meses=new Map();
  sube(tRev,o.reves); sube(tAni,o.anillas);
  // Lo que no cambia: el mes de debajo, los dos cantos del taco y las anillas. Un solo búfer; la hoja va en el suyo.
  const caja=function(x,y,w,h,z,s0,s1){ return [x,y,z,0,0,s0, x,y+h,z,0,1,s1, x+w,y,z,1,0,s0, x+w,y+h,z,1,1,s1]; };
  const fijo=[].concat(caja(0,0,W,H,0,1,1), caja(W*.0225,9,W*.955,H,-3,1,1), caja(W*.011,5,W*.978,H,-2,1,1), caja(0,-11,W,o.altoAnillas,3,1,1));
  const bF=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,bF); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(fijo),gl.STATIC_DRAW);
  const vert=new Float32Array((N+1)*12+48), bV=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,bV); gl.bufferData(gl.ARRAY_BUFFER,vert.byteLength,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
  const usa=function(b){ gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0); gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12); };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.clearColor(0,0,0,0);
  const lim=function(x){ return x<0?0:x>1?1:x; }, suave=function(x){ x=lim(x); return x*x*(3-2*x); };
  const luz=function(f){ return 1-.6*(1-Math.max(0,Math.cos(f-218*Math.PI/180))); };
  let limpio=true;
  /* p de 0 (hoja plana) a 1 (ya ha volado): la postura de la maqueta punto a punto, con más tramos y sin costuras. */
  const pinta=function(p, vuela, debajo){
    const tv=meses.get(vuela), td=meses.get(debajo); if(!tv||!td) return false;
    limpio=false;
    const pc=lim(p/.86), c=V+1-pc*(2*V+1), R=16+(RADIO-16)*suave(p/.4), e=lim((p-.72)/.28);
    const fondo=2*RADIO+26, dyO=-58*Math.sin(Math.PI*Math.min(1,e*1.02))*(1-e*e*.4)+130*Math.pow(e,6), dzO=-fondo*suave(e/.8), giro=INC*suave(e/.7);
    // Enrollada en diagonal es más ancha que el taco: al meterse detrás se estrecha, o los dos cabos se quedan asomando hasta que se posa.
    const ancho=1-(1-W/2/U)*suave((e-.62)/.27);
    // incl gira −INC y el vuelo gira +giro: juntos, un solo ángulo sobre el centro de la hoja.
    const an=giro-INC, ca=Math.cos(an), sa=Math.sin(an);
    let y=-V, z=.8, f=0, k=0;
    const punto=function(x,yy,zz,uv,vv,s){ x*=ancho; vert[k++]=W/2+x*ca-yy*sa; vert[k++]=H/2+dyO+x*sa+yy*ca; vert[k++]=zz+dzO; vert[k++]=uv; vert[k++]=vv; vert[k++]=s; };
    const fila=function(v0,s){ [-U,U].forEach(function(x){ punto(x,y,z,(x*CO+v0*SI+W/2)/W,(-x*SI+v0*CO+H/2)/H,s); }); };
    fila(-V,1);
    for(let i=0;i<N;i++){
      const v0=-V+i*alto, v1=v0+alto, s=Math.max(0,v1-Math.max(c,v0)), f0=f, r=Math.max(13,R-1.1*Math.max(0,f)); f+=s/r;
      const a=(f0+f)/2; y+=Math.cos(a)*alto; z+=Math.sin(a)*alto; fila(v1,luz(f));
    }
    const os=suave((V-c)/60)*(1-suave(e/.35)), sx=U-27;
    const banda=function(y0,h,zz,s0,s1){ [[-sx,y0,s0],[-sx,y0+h,s1],[sx,y0,s0],[sx,y0+h,s1]].forEach(function(q){ punto(q[0],q[1],zz,0,0,q[2]*os); }); };
    banda(c+4,96,.4,.62,0); banda(c-54,54,1.2,0,.42);
    gl.viewport(0,0,cv.width,cv.height); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.useProgram(hojaP); gl.uniform1f(uDos,0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,tRev);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,td);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); usa(bF);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    // Los cantos del taco solo tapan a la hoja que cae por detrás: el de verdad está debajo, en la página.
    gl.colorMask(false,false,false,false); gl.drawArrays(gl.TRIANGLE_STRIP,4,4); gl.drawArrays(gl.TRIANGLE_STRIP,8,4); gl.colorMask(true,true,true,true);
    usa(bV); gl.bufferSubData(gl.ARRAY_BUFFER,0,vert);
    const M=(N+1)*2;
    if(os>0){ gl.useProgram(velo); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP,M,4); gl.depthMask(true); gl.useProgram(hojaP); }
    gl.uniform1f(uDos,1); gl.bindTexture(gl.TEXTURE_2D,tv); gl.drawArrays(gl.TRIANGLE_STRIP,0,M);
    if(os>0){ gl.useProgram(velo); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP,M+4,4); gl.depthMask(true); gl.useProgram(hojaP); }
    // Las anillas, solo encima de lo que ya se ha pintado: fuera de ahí se ven las de la página.
    gl.uniform1f(uDos,0); gl.bindTexture(gl.TEXTURE_2D,tAni); gl.blendFuncSeparate(gl.DST_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE); usa(bF); gl.drawArrays(gl.TRIANGLE_STRIP,12,4);
    return true;
  };
  return {
    pinta:pinta,
    limpia:function(){ if(limpio) return; limpio=true; gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); },
    tiene:function(k){ return meses.has(k); },
    // Se guardan cinco meses; al pasar, se reaprovecha la textura del que queda más lejos.
    carga:function(k,c){
      if(meses.has(k)) return;
      let t=null; if(meses.size>=5){ let lejos=null; meses.forEach(function(_,m){ if(lejos==null||Math.abs(m-k)>Math.abs(lejos-k)) lejos=m; }); t=meses.get(lejos); meses.delete(lejos); }
      t=t||tex(); sube(t,c); meses.set(k,t);
    },
    quita:function(k){ const t=meses.get(k); if(t){ gl.deleteTexture(t); meses.delete(k); } },
    olvida:function(){ meses.forEach(function(t){ gl.deleteTexture(t); }); meses.clear(); },
    suelta:function(){ const x=gl.getExtension("WEBGL_lose_context"); if(x) x.loseContext(); }
  };
}

/* `o`: {cal,quieta,anillas,hueco,ardilla,aro} los nodos; {ancho(),zoom(),cobros(k),pinta(c),hoy,min,max} lo que pregunta; y
   {linea(k),fuera(),posada(k),elige(d)} lo que avisa. Los meses van numerados como en el modelo (año*12 + mes-1). */
function calHoja(o){
  const H=342, CAB=34, SEM=68, TOP=82, ALTO=248, LADO=10, DUR=480, FRENA=560, ANI=30;
  let W=0, DPR=1, css={}, motor=null, visto_=false, muerta=false;
  const hojas=new Map(), firmas=new Map();
  const lim=function(x){ return x<0?0:x>1?1:x; };
  const suave=function(x){ x=lim(x); return x*x*(3-2*x); };
  const avance=function(t){ return .3*t+.7*suave(t); };
  const reloj=function(p){ let a=0, b=1; for(let i=0;i<22;i++){ const c=(a+b)/2; if(avance(c)<p) a=c; else b=c; } return (a+b)/2; };
  const plano=function(){ return !motor||mcReduced(); };

  /* ---- La hoja del mes ---- */
  const lunes=function(k){ const a=csAM(k); return (new Date(a.y,a.m-1,1).getDay()+6)%7; };
  const filas=function(k){ return Math.max(5,Math.ceil((lunes(k)+csFin(k))/7)); };
  const centro=function(k,d){ const i=lunes(k)+d-1, h=ALTO/filas(k), w=(W-LADO*2)/7; return {x:LADO+w*(i%7+.5), y:TOP+h*(Math.floor(i/7)+.5), w:w, h:h}; };
  const caja=function(g,x,y,w,h,r){ g.beginPath(); if(g.roundRect) g.roundRect(x,y,w,h,r); else { g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); } };
  const agujeros=function(){ const n=Math.round((W-48)/27), l=[]; for(let i=0;i<=n;i++) l.push(24+i*(W-48)/n); return l; };
  const agujerea=function(g){ agujeros().forEach(function(x){ g.beginPath(); g.arc(x,11,3.6,0,7); g.fillStyle=css.bg; g.fill(); }); };
  const firma=function(k){ return JSON.stringify(o.cobros(k).map(function(q){ return [q.dia,q.nombre,q.cat,q.pag,q.dentro,ojoDe(q),o.pinta(q).marca]; })); };
  // Las que piden respuesta llevan un punto. Las de dentro no preguntan nada en su casilla.
  const ojoDe=function(q){ return !q.dentro&&!!(q.ojo||q.duda||q.dos||q.item.vuelve); };
  // Los logos, en vector: nítidos a cualquier tamaño y sin esperar a que cargue ninguna imagen.
  const trazos=new Map();
  const trazo=function(id){
    let x=trazos.get(id); if(x) return x;
    const T=window.mcMarcaTrazo(id); x={w:T[0],h:T[1],p:[]}; for(let i=2;i<T.length;i+=2) x.p.push(["#"+T[i],new Path2D(T[i+1])]);
    trazos.set(id,x); return x;
  };
  function hoja(k){
    let c=hojas.get(k); if(c) return c;
    c=document.createElement("canvas"); c.width=Math.round(W*DPR); c.height=Math.round(H*DPR);
    const g=c.getContext("2d"), a=csAM(k), w=(W-LADO*2)/7, hoyD=o.hoy.d, esMes=k===o.hoy.ym, L=" Manrope,sans-serif"; let i;
    g.scale(c.width/W,c.height/H);
    caja(g,.5,.5,W-1,H-1,20); const pap=g.createLinearGradient(0,0,0,H); pap.addColorStop(0,css["surface-2"]); pap.addColorStop(1,css.surface);
    g.fillStyle=pap; g.fill(); g.strokeStyle=css.line; g.lineWidth=1; g.stroke(); agujerea(g);
    g.textBaseline="middle"; g.textAlign="left";
    let nom=monthLong(a.m-1); nom=nom.charAt(0).toUpperCase()+nom.slice(1);
    // «Septiembre 2026» no cabía antes de las flechas con 320 de ancho y letra Enorme: encoge lo justo.
    g.font="700 18px"+L; let an=g.measureText(nom).width; g.font="500 18px"+L; const tam=Math.min(1,(W-100)/(an+6+g.measureText(a.y).width)); an*=tam;
    g.font="700 "+18*tam+"px"+L; g.fillStyle=css.text; g.fillText(nom,18,CAB+7);
    g.font="500 "+18*tam+"px"+L; g.fillStyle=css.muted; g.fillText(a.y,18+an+6*tam,CAB+7);
    g.strokeStyle=css.text; g.lineWidth=2.2; g.lineCap=g.lineJoin="round";
    [[W-70,1,k>o.min],[W-28,-1,k<o.max]].forEach(function(f){ g.globalAlpha=f[2]?1:.28; g.beginPath(); g.moveTo(f[0]+3*f[1],CAB+.5); g.lineTo(f[0]-3*f[1],CAB+6.5); g.lineTo(f[0]+3*f[1],CAB+12.5); g.stroke(); });
    g.globalAlpha=1; g.textAlign="center"; g.font="700 11.5px"+L; g.fillStyle=css["muted-2"];
    const letras=calLetras(); for(i=0;i<7;i++) g.fillText(letras[i],LADO+w*(i+.5),SEM+2);
    /* Un día con icono y número al lado mide 43. Con letra Enorme en un móvil de 360 la casilla se queda en 33 y cada día tapaba al
       siguiente (23/12/2026): ahí el número va debajo del icono y todo cabe en su casilla. */
    const justa=w<43, medio=w/2-.5;
    const fin=csFin(k), pri=lunes(k), ant=csFin(k-1), tot=filas(k)*7, porDia={};
    o.cobros(k).forEach(function(q){ if(q.dia) (porDia[q.dia]=porDia[q.dia]||[]).push(q); });
    for(i=0;i<tot;i++){
      const d=i-pri+1, p=centro(k,d), qs=porDia[d];
      if(d<1||d>fin){ g.font="600 15px"+L; g.fillStyle=css.muted; g.globalAlpha=.32; g.fillText(d<1?ant+d:d-fin,p.x,p.y+1); g.globalAlpha=1; continue; }
      const hoy=esMes&&d===hoyD;
      if(!qs){
        if(hoy){ g.beginPath(); g.arc(p.x,p.y,Math.min(15,medio),0,7); g.fillStyle=css.mint; g.fill(); }
        g.font=(hoy?800:600)+" 15px"+L; g.fillStyle=hoy?css["on-mint"]:esMes&&d<hoyD?css["muted-2"]:css.text; g.fillText(d,p.x,p.y+1); continue;
      }
      // Pagado si lo están todos los de ese día; delante, los que faltan.
      qs.sort(function(x,y){ return (x.pag-y.pag)||(x.dentro-y.dentro); });
      const pag=qs.every(function(q){ return q.pag; }), rev=qs.some(ojoDe), n=Math.min(qs.length,2), cy=p.y-(justa?6.5:1), halo=justa?1.5:2;
      // Dos el mismo día: en diagonal, para que del de detrás se vea lo bastante como para saber qué logo es.
      const r=!justa?(n>1?11.5:17):n>1?Math.min(9,medio*.6):Math.min(12,medio-2.5), dx=n<2?0:justa?medio-r-halo:8, dy=n<2?0:justa?2:2.5;
      for(let j=n-1;j>=0;j--){
        const cx=p.x+(j?dx:-dx), y=cy+(j?-dy:dy), q=qs[j], s=o.pinta(q);
        const cuadro=function(m){ caja(g,cx-m,y-m,2*m,2*m,m*.55); }, m=q.dentro?r-3:r;
        cuadro(r+(n>1&&!j?halo:0)); g.fillStyle=css.surface; g.fill();
        g.globalAlpha=q.pag?.7:1;
        if(q.dentro){ cuadro(r-.8); g.strokeStyle=css.muted; g.lineWidth=1.5; g.lineCap="butt"; g.setLineDash([3.4,3]); g.stroke(); g.setLineDash([]); g.lineCap="round"; }
        const T=s.marca&&trazo(s.marca); cuadro(m);
        if(T){
          const e=m*1.42/Math.max(T.w,T.h);
          g.fillStyle="#fff"; g.fill(); g.strokeStyle="rgba(20,40,30,.14)"; g.lineWidth=.6; g.stroke();
          g.save(); g.translate(cx-T.w*e/2,y-T.h*e/2); g.scale(e,e); T.p.forEach(function(x){ g.fillStyle=x[0]; g.fill(x[1]); }); g.restore();
        }
        else if(s.ini){ g.fillStyle=css["surface-2"]; g.fill(); g.strokeStyle=css.line; g.lineWidth=1; g.stroke(); g.font="800 "+m*.78+"px"+L; g.fillStyle=css.muted; g.fillText(s.ini,cx,y+.5); }
        else { g.fillStyle=s.color+(q.pag?"22":"38"); g.fill(); g.font=m*1.16+"px 'Segoe UI Emoji','Noto Color Emoji','Apple Color Emoji',sans-serif"; g.fillStyle="#fff"; g.fillText(s.icon,cx,y+1.5); }
        g.globalAlpha=1;
      }
      if(hoy){ const m=Math.min(r+dx+3,medio-(justa?1:0)), v=r+dy+3; caja(g,p.x-m,cy-v,2*m,2*v,v*.55); g.strokeStyle=css.mint; g.lineWidth=2; g.stroke(); }
      if(rev){ const ox=p.x-(justa?8:12), oy=cy-(justa?8:11); g.beginPath(); g.arc(ox,oy,justa?5.5:6.5,0,7); g.fillStyle=css.surface; g.fill(); g.beginPath(); g.arc(ox,oy,justa?4:4.5,0,7); g.fillStyle=css.tan; g.fill(); }
      // El número baja a la esquina (o debajo, si la casilla es justa); pagado, con su visto en menta.
      g.font="700 "+(justa?11.5:10.5)+"px"+L; const tw=g.measureText(d).width, cw=tw+(pag?17:8), qx=justa?p.x:Math.min(p.x+19-cw/2+3,W-3-cw/2), qy=justa?p.y+13.5:cy+12.5;
      if(!justa){ caja(g,qx-cw/2,qy-7,cw,14,7); g.fillStyle=css.surface; g.fill(); }
      g.fillStyle=pag?css.muted:css.text; g.fillText(d,qx+(pag?4.5:0),qy+.5);
      if(pag){ const vx=qx-tw/2-1.5, e=.95; g.strokeStyle=css["mint-hi"]; g.lineWidth=1.7; g.beginPath(); g.moveTo(vx-3.2*e,qy+.2*e); g.lineTo(vx-.9*e,qy+2.6*e); g.lineTo(vx+3.4*e,qy-2.6*e); g.stroke(); }
    }
    hojas.set(k,c); firmas.set(k,firma(k));
    if(hojas.size>5){ let lejos=null; hojas.forEach(function(_,m){ if(lejos==null||Math.abs(m-k)>Math.abs(lejos-k)) lejos=m; }); hojas.delete(lejos); firmas.delete(lejos); }
    return c;
  }
  function pinta(k){ const g=o.quieta.getContext("2d"); g.clearRect(0,0,g.canvas.width,g.canvas.height); g.drawImage(hoja(k),0,0); }

  /* El dorso de la hoja: la noche de la ardilla, del verde al lila. Copos solo si toca invierno; si no, estrellas. */
  function reves(){
    const c=document.createElement("canvas"), g=c.getContext("2d"), h=document.documentElement.dataset; let a=7, i;
    const az=function(){ return (a=a*16807%2147483647)/2147483647; };
    const tono={dark:["#1C6B45","#248A57","#2FA97A","#5FD08A"],light:["#1C7F4A","#2A9A7E","#3E80C8","#7FB5E8"],blue:["#2A5C94","#3E80C8","#4FA5B8","#5FD08A"]}[h.theme]||["#6C4BC9","#5B6FD6","#2FA79A","#2BC98A"];
    c.width=W*2; c.height=H*2; g.scale(2,2);
    const l=g.createLinearGradient(0,H,W,H*.15); [0,.42,.75,1].forEach(function(x,j){ l.addColorStop(x,tono[j]); });
    caja(g,.5,.5,W-1,H-1,20); g.save(); g.clip(); g.fillStyle=l; g.fillRect(0,0,W,H);
    g.strokeStyle="#fff"; g.fillStyle="#fff"; g.lineCap="round";
    for(i=0;i<46;i++){ g.globalAlpha=.25+az()*.4; g.beginPath(); g.arc(az()*W,az()*H,.7+az()*1.1,0,7); g.fill(); }
    if(h.season==="navidad"||h.season==="invierno") for(i=0;i<15;i++){
      g.save(); g.translate(W*((i%5)+.2+az()*.6)/5,H*(Math.floor(i/5)+.2+az()*.6)/3); g.rotate(az()); g.globalAlpha=.55; g.lineWidth=1.2; const r=5+az()*5;
      for(let j=0;j<6;j++){ g.rotate(Math.PI/3); g.beginPath(); g.moveTo(0,0); g.lineTo(0,r); g.moveTo(-r*.28,r*.85); g.lineTo(0,r*.58); g.lineTo(r*.28,r*.85); g.stroke(); }
      g.restore();
    }
    g.restore(); g.globalAlpha=1; g.strokeStyle="rgba(255,255,255,.3)"; g.lineWidth=1.4; g.stroke(); agujerea(g);
    return c;
  }
  function pintaAnillas(){
    const c=o.anillas, m=document.documentElement.dataset.theme==="cyber"?["#E9E2FF","#9C8BD0","#4A3A7A"]:["#F4F6F5","#A3ADA8","#56605B"];
    c.width=Math.round(W*DPR); c.height=Math.round(ANI*DPR); c.style.width=W+"px"; c.style.height=ANI+"px";
    const g=c.getContext("2d"); g.scale(c.width/W,DPR); g.lineCap="round";
    agujeros().forEach(function(x){ [-1.9,1.9].forEach(function(d){
      const l=g.createLinearGradient(0,2,0,24); l.addColorStop(0,m[0]); l.addColorStop(.45,m[1]); l.addColorStop(1,m[2]);
      g.strokeStyle=l; g.lineWidth=2; g.beginPath(); g.moveTo(x+d,21); g.lineTo(x+d,5.5); g.arc(x+d+1.2,5.5,1.2,Math.PI,0); g.stroke();
    }); });
  }
  function desmonta(){ if(motor){ motor.suelta(); motor=null; } o.hueco.textContent=""; }
  // Un lienzo con el contexto perdido no se recupera: siempre uno nuevo.
  function monta(){
    desmonta(); if(muerta||!W||mcReduced()) return;
    const c=document.createElement("canvas"); o.hueco.appendChild(c);
    try{ motor=calMotor(c,{W:W,H:H,dpr:Math.min(DPR,3),arriba:110,abajo:60,lado:18,reves:reves(),anillas:o.anillas,altoAnillas:ANI}); }catch(e){ motor=null; }
    if(!motor){ o.hueco.textContent=""; return; }
    const mio=motor;
    c.addEventListener("webglcontextlost",function(e){ e.preventDefault(); if(motor!==mio) return; motor=null; if(pos.seg!=null) aterriza(meta); o.hueco.textContent=""; });
  }

  /* ---- Un solo número manda: `pos`, en meses ----
     3,4 = la hoja del mes 3 enrollada un 40 % sobre la del 4. Adelante, atrás, dedo y toques seguidos son lo mismo: llevar
     `pos` hasta `meta`. */
  const pos={k:o.hoy.ym,seg:null,v:0};
  let meta=pos.k, dia=null, x0=0, cuadro=0, antesT=0, sucio=false, ocio=0, tras=0, vuelve=0, debe=false, muelle=null, vistas=[], puesta=pos.k;
  // Un solo reloj por cuadro para la flecha, el dedo y varios toques seguidos.
  function late(ts){
    cuadro=0; if(pos.seg==null||!motor) return;
    if(muelle){
      const m=muelle; m.t+=antesT?Math.min(50,ts-antesT):8; antesT=ts;
      const s=lim(m.t/FRENA), f=m.w?(m.d+(m.v+m.w*m.d)*m.t)*Math.exp(-m.w*m.t):m.d*(1-s)*(1-s)*(1-s)*(1+2.65*s+1.7*s*s);
      if(Math.abs(f)*W*.92*DPR<1){ aterriza(meta); return sigue(); }
      x0=reloj(lim(meta+f-pos.seg)); sucio=true;
    }
    else if(pos.v){ const d=antesT?Math.min(50,ts-antesT):8; antesT=ts; x0=lim(x0+pos.v*d/DUR); sucio=true; if(pos.v>0?x0>=1:x0<=0) return llega(); }
    if(sucio){ sucio=false; vistas=vistas.slice(-2).concat([[ts,pos.seg+avance(x0)]]); motor.pinta(avance(x0),pos.seg,pos.seg+1); }
    if(pos.v||muelle) cuadro=requestAnimationFrame(late);
  }
  function mueve(x,v){ muelle=null; pos.v=v; x0=x; sucio=true; if(!cuadro){ antesT=0; cuadro=requestAnimationFrame(late); } }
  /* Al soltar, la hoja sigue a la velocidad que llevaba y frena hasta posarse. A ritmo fijo pasaba de 22 a 8 px por cuadro de
     golpe, o se daba la vuelta de uno al siguiente, y llegaba a 8 puntos por cuadro para pararse en seco (28/12/2026). Posición y
     velocidad salen de lo pintado, que es lo que se ve. La misma cuenta que el carrusel: cuanto más deprisa venga, antes se
     posa; y si iba al revés, no se aleja más de unos 20 px. */
  function suelto(ts){
    if(pos.seg==null) return; const a=vistas[0], b=vistas[vistas.length-1], px=W*.92, hay=b&&b[1]>=pos.seg&&b[1]<=pos.seg+1;
    const d=(hay?b[1]:pos.seg+avance(x0))-meta, v=hay&&b[0]>a[0]&&ts-b[0]<60?(b[1]-a[1])/(b[0]-a[0]):0;
    mueve(x0,0); muelle={d:d,v:v,t:0,w:Math.min(.06,Math.max(.015,v*d<0?-3*v/d:Math.abs(v)*px/54))};
  }
  function lista(k){ if(!motor.tiene(k)) motor.carga(k,hoja(k)); }
  function abre(seg,x){
    if(pos.seg!==seg){ lista(seg); lista(seg+1); pos.seg=seg; clearTimeout(vuelve); o.ardilla.classList.add("agachada"); }
    mueve(x,0);
  }
  function posa(k){
    clearTimeout(vuelve); vuelve=setTimeout(function(){ if(pos.seg==null) o.ardilla.classList.remove("agachada"); },90);
    pos.k=k; pos.seg=null; pos.v=0; muelle=null; vistas=[]; pinta(k); o.cal.dataset.mes=k;
    requestAnimationFrame(function(){ if(pos.seg==null&&motor) motor.limpia(); });
  }
  /* La hoja la mueve el hilo principal: lo de React nunca cae en pleno vuelo, que es donde se notaba el tirón. Con la flecha la
     cifra cambia justo antes de arrancar; con el dedo, en cuanto se posa. Cifra, texto y lista, cada uno en su cuadro: juntos se
     comían tres seguidos. */
  let dicha=null;
  function di(k){ dicha=k; o.linea(k,1); }
  function aterriza(k){ posa(k); clearTimeout(tras); tras=setTimeout(function(){
    const otra=debe||dicha!==k, lista=function(){ tras=setTimeout(function(){ tras=0; if(dia==null){ puesta=k; o.posada(k); } },40); };
    if(debe) refresca(); if(!otra) return lista();
    o.linea(k,2); tras=setTimeout(function(){ di(k); lista(); },20);
  },0); }
  const ritmo=function(){ const f=Math.abs(meta-(pos.seg==null?pos.k:pos.seg+x0)); return f>2.2?3.2:f>1.05?2.4:1; };
  /* La última hoja frena hasta posarse: a este ritmo llegaba a 2 px por fotograma y se paraba en seco (29/12/2026). Sale igual
     de deprisa y lo último va cada vez a menos. Si ya iba en el aire y se vuelve atrás, da la vuelta como al soltarla con el dedo. */
  function sigue(){
    if(pos.seg==null){ if(meta===pos.k) return prepara(); if(meta>pos.k) abre(pos.k,0); else abre(pos.k-1,1); }
    if(meta<pos.seg||meta>pos.seg+1) return mueve(x0,(meta>pos.seg?1:-1)*ritmo());
    if(x0>0&&x0<1) return suelto(performance.now());
    mueve(x0,0); muelle={d:pos.seg+x0-meta,t:0};
  }
  function llega(){ const k=pos.v>0?pos.seg+1:pos.seg; if(meta===k) aterriza(k); else posa(k); sigue(); }
  // Lo que puede hacer falta en el siguiente toque se deja hecho en reposo, de uno en uno.
  function prepara(ya){
    clearTimeout(ocio);
    ocio=setTimeout(function(){
      if(!motor||pos.seg!=null||dedo||!visto_) return;
      const q=[pos.k,pos.k+1,pos.k-1].find(function(k){ return k>=o.min&&k<=o.max&&!motor.tiene(k); });
      if(q!=null){ lista(q); prepara(true); }
    },ya?16:160);
  }
  function elige(d){
    dia=d;
    if(d==null) o.aro.style.opacity=0;
    else { const p=centro(meta,d), a=Math.min(48,p.w+2); o.aro.style.width=a+"px"; o.aro.style.marginLeft=1-a/2+"px"; o.aro.style.borderRadius=Math.min(16,a/3.5)+"px"; o.aro.style.transform="translate("+p.x+"px,"+(p.y-1)+"px)"; o.aro.style.opacity=1; }
  }
  function ve(k,conDedo){
    k=Math.max(o.min,Math.min(o.max,k)); if(k===meta&&pos.seg==null) return;
    // Un mes es como una sección: vibra igual, uno por hoja, y no si la del dedo vuelve a su sitio.
    if(k!==meta) mcTickHaptic();
    meta=k; clearTimeout(tras); tras=0; if(dia!=null) elige(null);
    if(!motor&&W) monta();
    if(plano()){ clearTimeout(vuelve); posa(k); dicha=k; o.linea(k); puesta=k; o.posada(k); if(o.quieta.animate) o.quieta.animate([{opacity:.25},{opacity:1}],{duration:180}); return; }
    // Con otra hoja aún en el aire (varios toques seguidos), la cifra espera a la última.
    if(!conDedo){ if(pos.seg==null) di(k); puesta=null; o.fuera(); }
    sigue();
  }

  /* ---- Dedo ---- */
  let dedo=null, comeClic=false;
  const baja=function(e){ if(e.button||dedo||e.isPrimary===false) return; comeClic=false; dedo={id:e.pointerId,x:e.clientX,y:e.clientY,on:false,r:[]}; };
  const arrastra=function(e){
    if(!dedo||e.pointerId!==dedo.id) return;
    let dx=e.clientX-dedo.x; const dy=e.clientY-dedo.y;
    if(!dedo.on){
      if(Math.abs(dx)<8&&Math.abs(dy)<8) return;
      if(Math.abs(dy)>Math.abs(dx)&&e.pointerType!=="mouse"){ dedo=null; return; }
      dedo.on=comeClic=true; dedo.x=e.clientX; dx=0; clearTimeout(ocio); dedo.z=o.zoom();
      try{ o.cal.setPointerCapture(e.pointerId); }catch(_){}
      if(!motor&&W) monta();
      dedo.plano=plano(); dedo.p0=pos.seg==null?pos.k:pos.seg+avance(x0); dedo.base=Math.round(dedo.p0);
      if(!dedo.plano&&pos.seg!=null) mueve(x0,0);
      if(dia!=null){ dedo.quita=true; elige(null); o.elige(null); }
    }
    dedo.r.push([e.timeStamp,e.clientX]); if(dedo.r.length>6) dedo.r.shift();
    dx/=dedo.z;
    if(dedo.plano||!motor){ dedo.p=dedo.p0-dx/W; return; }
    const p=Math.max(o.min,dedo.base-1,Math.min(o.max,dedo.base+1,dedo.p0-dx/(W*.92))); dedo.p=p;
    if(p===pos.k&&pos.seg==null) return;
    let seg=Math.min(Math.floor(p),dedo.base,o.max-1); if(p===seg&&pos.seg===seg-1) seg--;
    abre(seg,reloj(lim(p-seg)));
  };
  const suelta=function(e){
    if(!dedo||e.pointerId!==dedo.id) return; const q=dedo; dedo=null; if(!q.on) return;
    const a=q.r[0], b=q.r[q.r.length-1], v=a&&b&&b[0]>a[0]&&e.timeStamp-b[0]<90?(b[1]-a[1])/(b[0]-a[0]):0, p=q.p==null?q.p0:q.p;
    let m=e.type==="pointercancel"?q.base:Math.abs(v)>.35?(v<0?Math.floor(p)+1:Math.ceil(p)-1):Math.abs(p-q.base)>.3?(p>q.base?q.base+1:q.base-1):q.base;
    m=Math.max(q.base-1,Math.min(q.base+1,m));
    if(m!==meta) ve(m,true); else if(!plano()) sigue();
    suelto(e.timeStamp);
    // Si la hoja no ha llegado a moverse no hay nada que posar, y la lista se quedaba en el día que el dedo acaba de quitar.
    if(q.quita&&pos.seg==null&&!tras) o.posada(meta);
  };
  // Con la hoja ya en el dedo, si este se tuerce hacia abajo no es además el tirón de sección.
  const suyo=function(e){ if(dedo&&dedo.on) e.stopPropagation(); };
  o.cal.addEventListener("touchmove",suyo,{passive:true});
  o.cal.addEventListener("pointerdown",baja); addEventListener("pointermove",arrastra); addEventListener("pointerup",suelta); addEventListener("pointercancel",suelta);

  /* ---- Medidas, tema y datos nuevos ---- */
  // Devuelve si algo ha cambiado: abrir una hoja o deslizar de pestaña también toca las clases de <html>, y repintarlo todo ahí sería un tirón.
  function lee(){ const antes=JSON.stringify(css), c=getComputedStyle(document.documentElement); ["bg","surface","surface-2","line","text","muted","muted-2","mint","mint-hi","on-mint","tan"].forEach(function(n){ css[n]=c.getPropertyValue("--"+n).trim(); }); return antes!==JSON.stringify(css); }
  function rehaz(){
    if(!W) return; clearTimeout(ocio); hojas.clear(); firmas.clear(); debe=false; const volaba=pos.seg!=null;
    pintaAnillas(); if(volaba) aterriza(meta); else posa(meta); if(dia!=null) elige(dia);
    if(motor){ monta(); prepara(); }
  }
  function mide(){
    const w=Math.min(o.ancho(),520), d=Math.max(1,(window.devicePixelRatio||1)*o.zoom()); if(!(w>0)||(w===W&&d===DPR)) return false;
    W=w; DPR=d; o.quieta.width=Math.round(W*DPR); o.quieta.height=Math.round(H*DPR);
    [o.quieta,o.cal].forEach(function(e){ e.style.width=W+"px"; e.style.height=H+"px"; });
    rehaz(); return true;
  }
  // Datos nuevos: solo se repintan las hojas que cambian. En pleno vuelo, al posarse.
  function refresca(){
    if(!W) return; if(pos.seg!=null||dedo&&dedo.on){ debe=true; return; } debe=false;
    let algo=false; hojas.forEach(function(_,k){ if(firmas.get(k)!==firma(k)){ hojas.delete(k); firmas.delete(k); if(motor) motor.quita(k); algo=algo||k===pos.k; } });
    if(algo) pinta(pos.k); prepara();
  }
  /* Deslizar de pestaña pone y quita `scroll-host-swipe` en <html>, que aquí no cambia ni colores ni medidas: leerlos en ese
     momento recalculaba los estilos de la página entera dentro del toque (30 ms con la CPU x6, 23/12/2026). */
  const facha=function(){ const e=document.documentElement; return [e.dataset.theme,e.dataset.season,e.className.replace("scroll-host-swipe","").trim()].join("|"); };
  let vestida=facha();
  const ojo=new MutationObserver(function(){ const f=facha(); if(f===vestida) return; vestida=f; const otro=lee(); if(!mide()&&otro) rehaz(); });
  ojo.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme","data-season","class"]});
  lee();
  return {
    ve:ve, mide:mide, elige:elige, refresca:refresca, centro:centro,
    paso:function(n){ ve(meta+n); },
    comido:function(e){ if(comeClic&&e.detail){ comeClic=false; return true; } return false; },
    mes:function(){ return meta; },
    // Hasta que la lista está puesta, los días que hay debajo son los del mes anterior. Si la hoja solo vuelve a su sitio son los
    // suyos, y se pueden tocar mientras se posa.
    volando:function(){ return (pos.seg!=null||!!tras)&&(debe||puesta!==meta||pos.seg!=null&&!muelle); },
    // A la vista se monta el motor en reposo; lejos, se devuelve su memoria de vídeo.
    aLaVista:function(si){
      visto_=si; clearTimeout(ocio);
      if(si) ocio=setTimeout(function(){ if(!motor&&W) monta(); prepara(); },220);
      else ocio=setTimeout(function(){ if(pos.seg==null) desmonta(); },20000);
    },
    fuentes:function(){ if(W&&pos.seg==null) rehaz(); },
    fin:function(){
      muerta=true; desmonta(); ojo.disconnect(); [ocio,tras,vuelve].forEach(clearTimeout); cancelAnimationFrame(cuadro); hojas.clear();
      o.cal.removeEventListener("touchmove",suyo); o.cal.removeEventListener("pointerdown",baja); removeEventListener("pointermove",arrastra); removeEventListener("pointerup",suelta); removeEventListener("pointercancel",suelta);
    }
  };
}
// Lunes a domingo en su idioma, con una letra.
function calLetras(){
  const f=calLetras.f=calLetras.f||{}, l=loc();
  return f[l]||(f[l]=[0,1,2,3,4,5,6].map(function(i){ return new Date(2023,0,2+i,12).toLocaleDateString(l,{weekday:"narrow"}).replace(/\./g,"").toUpperCase(); }));
}
