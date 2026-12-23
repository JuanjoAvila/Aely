// C2: cada límite declarado, en un mundo solo de publicadas y en otro con la rama. uso: limites.mjs <335> <337> <rama>
import {arbol,movil,nubeDe,tx,empieza,R} from "./lib.mjs"; const [,,p5,p7,pr]=process.argv, tres=async r=>[await arbol(r),await arbol(r),await arbol(r)], A5=await tres(p5),A7=await tres(p7),N=await tres(pr);
const cta={}; let mal=0,n=0; const ok=(g,b,t)=>{ n++; const c=cta[g]=cta[g]||[0,0]; c[1]++; if(!b){c[0]++; if(!/^ref/.test(g))mal++; if(c[0]<=2)console.log("MAL",g,JSON.stringify(t));} };
const COM=[["Cafeteria Luna","cafe",2.4],["Farmacia Sol","farmacia",12],["Podologo Ruiz","podologia",31],["Bar Sol","tapas",9]];
// L3: nace en un móvil al día, una publicada la quita (o la quita tras corregir), y otro móvil al día, sin leer desde antes, da de alta la misma compra
for(const [vn,V] of [["335",A5],["337",A7]]) for(const [mn,X] of [["ref publicadas",V],["rama",N]]) for(const [com,sub,imp] of COM) for(const ord of ["ef","fe"]) for(const lee of ["nada","estado","filas"]) for(const quien of ["AB","BA"]) for(const dejar of [0,1]) for(const rein of [0,1]){
  if(/tapas|podologia/.test(sub)&&!dejar)continue; // la publicada no la enseña: no hay nada que quitar
  empieza(); const nu=nubeDe(),a=movil(X[0],nu),v=movil(V[1],nu),b=movil(X[2],nu), g=[tx("t1","2026-12-14",imp,com)], pasa=m=>{R.t+=2e3;m.sinc(ord);};
  pasa(a);pasa(v);pasa(b); a.banco(g); if(mn!=="rama"&&!dejar)a.sub(com,sub); pasa(a);pasa(v);pasa(v); if(!dejar){R.t+=2e3;v.sub(com,null);pasa(v);}
  const debe=dejar?a.dentro(com):""; if(lee==="estado")b.estado(); if(lee==="filas")b.filas(); if(!b.f(com))b.banco(g); if(rein)b.reinicia();
  for(let i=0;i<3;i++)(quien==="AB"?[a,b,v]:[b,a,v]).forEach(pasa); const s=a.sinc()+b.sinc()+v.sinc(), c=movil(X[1],nu); pasa(c);pasa(c);
  const t=[com,ord,lee,quien,rein,"debía «"+debe+"»",a.dentro(com),b.dentro(com),v.dentro(com),c.dentro(com)];
  ok(mn+" "+vn+(dejar?" L3 nadie la quita: sigue":" L3 quitada: no vuelve"),[a,b,c].every(m=>m.dentro(com)===debe),t); ok(mn+" "+vn+" L3 deja de subir",!s,t); ok(mn+" "+vn+" L3 una sola fila",[a,b,c,v].every(m=>m.ve().length===1),t);
}
// L2: se elige o quita en uno mientras en otro se corrigen fecha E importe a la vez
for(const [mn,X,Y] of [["ref 337+337",A7,A7],["rama+rama",N,N],["rama+337",N,A7],["337+rama",A7,N]]) for(const pone of ["copas",null]) for(const quien of ["AB","BA"]) for(const ord of ["ef","fe"]){
  empieza(); const nu=nubeDe(),a=movil(X[0],nu),b=movil(Y[1],nu),com="Cafeteria Luna",pasa=m=>{R.t+=2e3;m.sinc(ord);}; pasa(a);pasa(b); a.banco([tx("t1","2026-12-14",2.4,com)]); a.sub(com,"restaurante"); for(let i=0;i<2;i++){pasa(a);pasa(b);}
  a.red=b.red=false; if(quien==="AB"){a.sub(com,pone);R.t+=5e3;b.edita(com,{amount:3,date:"2026-12-09"});}else{b.edita(com,{amount:3,date:"2026-12-09"});R.t+=5e3;a.sub(com,pone);} a.red=b.red=true; (quien==="AB"?[a,b]:[b,a]).forEach(pasa); for(let i=0;i<3;i++){pasa(a);pasa(b);}
  const t=[pone,quien,ord,a.dentro(com),b.dentro(com)]; ok("ref L2 manda la persona, "+mn,a.dentro(com)===(pone||""),t); ok("ref L2 los dos iguales, "+mn,a.dentro(com)===b.dentro(com),t);
}
Object.keys(cta).forEach(k=>console.log(String(cta[k][0]).padStart(5),"mal de",cta[k][1],k)); console.log("casos",n,"mal",mal); process.exit(mal?1:0);
