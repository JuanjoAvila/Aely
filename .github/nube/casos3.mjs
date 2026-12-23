// Filas 53-66 de tabla-dividendo.md: un móvil conoce lo dicho y le falta bajar una fila. `debe` escrito a mano antes de programar.
// Uso: node casos3.mjs <árbol> [árbol...]   Datos inventados. Se comparan los IDs de la pareja y de las propuestas, no solo los totales.
import fs from "node:fs";
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,cats,pares,propone,num,AHORA} from "./lib2.mjs";
const x=0.47, d=(g,i,p=10)=>[+(15.1+g).toFixed(2),+(1500+i).toFixed(2),+(1484.9+i-g).toFixed(2),p], P=[[1,2],[2,1]];
const luz={fixed:[{id:"r1",day:22,freq:"mes",account:"trade_republic",name:"Luz Ejemplo",amount:x}]};
const e3=()=>E(3,x,"2026-12-21"), s4=()=>S(4,x,"2026-12-23");
// [n, título, {falta, otras, A: lo que hace el primer móvil, B: lo que hace el segundo a medias, llega:false si no llega nunca, a: estado a medias, z: al final}]
export const CASOS=[
 ["53","SÍ a 1/2; baja la salida 2 y otra entrada 3 del día antes; falta la entrada 1",{falta:1,otras:[e3()],A:A=>A.div(1),a:{par:[],of:[]},z:{n:d(0,x),par:P,of:[]}}],
 ["54","SÍ a 1/2; baja la entrada 1 y otra salida 4 del día después; falta la salida 2",{falta:2,otras:[s4()],A:A=>A.div(1),a:{par:[],of:[]},z:{n:d(x,0),par:P,of:[]}}],
 ["55","Como 53, y baja también otra salida 4 del día 20 con su entrada 3 del 20: esa pareja sí se pregunta",{falta:1,otras:[E(3,x,"2026-12-20"),S(4,x,"2026-12-20")],A:A=>A.div(1),a:{par:[],of:[[3,4],[4,3]]},z:{n:d(x,x),par:P,of:[[3,4],[4,3]]}}],
 ["56","SÍ y luego NO a 1/2; falta la entrada 1 y baja otra entrada 3",{falta:1,otras:[e3()],A:A=>{ A.div(1); A.no(1); },a:{par:[],of:[]},z:{n:d(x,2*x),par:[],of:P}}],
 ["57","SÍ, se borra la entrada y se deshace; falta la entrada 1 y baja otra entrada 3",{falta:1,otras:[e3()],A:A=>{ A.div(1); A.borra(1); A.deshaz(); },a:{par:[],of:[]},z:{n:d(0,x),par:P,of:[]}}],
 ["58","SÍ y se cambia la fecha de la entrada 1 al 21; falta ella y baja otra entrada 3",{falta:1,otras:[E(3,x,"2026-12-22",2)],A:A=>{ A.div(1); A.fecha(1,"2026-12-21"); },a:{par:[],of:[]},z:{n:d(0,x),par:P,of:[]}}],
 ["58b","Cambio de fecha de ida y vuelta de la salida 2; falta ella y baja otra salida 4",{falta:2,otras:[s4()],A:A=>{ A.div(1); A.fecha(2,"2026-12-21"); A.fecha(2,"2026-12-22"); },a:{par:[],of:[]},z:{n:d(x,0),par:P,of:[]}}],
 ["59","SÍ y se borra de verdad la entrada 1: la salida 2 queda libre y se puede proponer con la entrada 3",{falta:1,otras:[e3()],llega:false,A:A=>{ A.div(1); A.borra(1); },a:{par:[],of:[[2,3],[3,2]]},z:{n:d(x,x),par:[],of:[[2,3],[3,2]]}}],
 ["59b","Lo mismo tras cambiarle la fecha: se borra la entrada ya movida",{falta:1,otras:[E(3,x,"2026-12-22",2)],llega:false,A:A=>{ A.div(1); A.fecha(1,"2026-12-21"); A.borra(1); },a:{par:[],of:[[2,3],[3,2]]},z:{n:d(x,x),par:[],of:[[2,3],[3,2]]}}],
 ["60","La entrada 1 no llega nunca: la salida cuenta en su categoría, sin botón",{falta:1,otras:[e3()],llega:false,A:A=>A.div(1),a:{par:[],of:[]},z:{n:d(x,x),par:[],of:[]}}],
 ["60b","No llega nunca y la persona elige categoría en la salida: queda libre y el botón vuelve",{falta:1,otras:[e3()],llega:false,A:A=>A.div(1),B:B=>B.cat(2,"otros"),a:{par:[],of:[[2,3],[3,2]]},z:{n:d(x,x),par:[],of:[[2,3],[3,2]]}}],
 ["61","A medias, él pone la salida en Inversión con las categorías: no compra, y al llegar la entrada es la pareja",{falta:1,otras:[e3()],A:A=>A.div(1),B:B=>B.cat(2,"inversion"),a:{par:[],of:[]},z:{n:d(0,x),par:P,of:[]}}],
 ["62","A medias, la salida (que la nube trae en Otros) se enlaza a la luz y se suelta: el SÍ viejo no vuelve",{soloVieja:1,falta:1,otras:[],luz:1,A:A=>{ const f=A.state.fixed; A.state.fixed=[]; A.div(1); A.state.fixed=f; },B:B=>{ B.enlaza(2,"r1"); B.sinc(); B.suelta(2); },a:{par:[],of:[]},z:{n:d(x,x),par:[],of:[]}}],
 ["63","Falta la entrada 1 y sale otra salida 4 tres días después: no pasa sola a Inversión",{falta:2,otras:[S(4,x,"2026-12-25")],A:A=>A.div(1),a:{par:[],of:[],cat4:"otros"},z:{n:d(x,0),par:P,of:[],cat4:"otros"}}],
];
const VAR=[]; for(const ids of [0,1]) for(const vieja of [0,1]) for(const via of ["","reinicio","slim"]) for(const toca of [0,1]) VAR.push({ids,vieja,via,toca});
let total=0; const RES={};
for(const r of process.argv.slice(2)){ const c=await arbol(r); let mal=0; if(!c.dividendoReinvertido) c.dividendoReinvertido=undefined; console.log("==",r);
 for(const [n,t,k] of CASOS){ const fallos=[]; let uv="";
  for(const v of VAR){ if(k.soloVieja&&!v.vieja) continue; c.__ahora=AHORA; const que=[v.ids?"ids distintos":"",v.vieja?"categoria vieja":"",v.via,v.toca?"pulsa lo ofrecido":""].filter(Boolean).join(", ")||"tal cual";
   const s=estado([NOM,CAFE,AVISO,E(1,x),S(2,x)],k.luz?copia(luz):{}), nube=nubeDe(s), A=movil(c,copia(s),nube); A.sinc(); if(c.dividendoReinvertido) k.A(A); else { A.cat(1,"inversion"); A.cat(2,"inversion"); } await new Promise(q=>setImmediate(q)); A.sinc(); A.sinc();
   // La nube sirve al móvil nuevo una sola pata y otras filas; la que falta espera aparte.
   const i=nube.filas.findIndex(e=>num(e.id)===k.falta), guarda=i>=0?nube.filas.splice(i,1)[0]:null; nube.filas.push(...copia(k.otras));
   if(v.vieja) nube.filas.forEach(e=>{ if(num(e.id)<3) e.category=e.amount<0?"ingreso":"otros"; });
   if(v.ids) nube.filas.concat(guarda||[]).forEach(e=>{ if(num(e.id)<5) e.id="ffffffff"+e.id.slice(8); });
   const B=movil(c,estado([NOM,CAFE,AVISO],k.luz?copia(luz):{}),nube), falla=(cuando,z)=>{ const h=[], p=JSON.stringify(pares(c,B.state).sort((a,b)=>a[0]-b[0])), o=JSON.stringify(propone(c,B.state));
     if(p!==JSON.stringify(z.par)) h.push("pareja "+p); if(o!==JSON.stringify(z.of)) h.push("ofrece "+o); if(z.cat4&&B.f(4).category!==z.cat4) h.push("4 es "+B.f(4).category);
     const q=mide(c,B.state), y=[q.g,q.i,q.n,q.p]; if(cuando==="final"&&!v.libre) uv=y.map(w=>w.toFixed(2)).join(" / "); if(z.n&&JSON.stringify(y)!==JSON.stringify(z.n)) h.push(y.join("/")); if(q.p!==10) h.push("compra"); if(h.length) fallos.push(que+" | "+cuando+": "+h.join(", ")+" ["+cats(B.state)+"]"); };
   B.sinc(); B.sinc(); if(k.B) k.B(B); if(v.via) B.state=copia(v.via==="slim"?Object.assign(c.slimForCloud(B.state),{expenses:[NOM,CAFE,AVISO],bankTx:[]}):B.state); if(v.via==="slim") B.sinc();
   falla("a medias",k.a);
   // Pulsar cualquier botón que se ofrezca sobre una de las dos no puede dejar guardada otra pareja.
   let libre=false; if(v.toca) for(const [a,b] of propone(c,B.state)){ if(a<3||b<3||k.a.of.length) { if(k.a.of.length){ libre=true; continue; } B.div(a); } }
   B.sinc(); if(guarda&&k.llega!==false){ nube.filas.push(guarda); } B.sinc(); B.sinc();
   if(v.vieja||n!=="60") falla("final",(!v.vieja&&(n==="60"))?{par:[],of:[]}:Object.assign({},k.z)); else { const q=mide(c,B.state); if(q.g!==15.1||q.i!==1500.47) fallos.push(que+" | final: "+JSON.stringify(q)); falla("quieta",{par:[],of:[]}); }
  }
  if(fallos.length) mal++; (RES[n]=RES[n]||[]).push(uv); console.log(fallos.length?"MAL":"bien",n,t,fallos.length?"\n     "+Array.from(new Set(fallos)).slice(0,3).join("\n     ")+"\n     ... "+fallos.length:""); }
 console.log("MAL",mal,"de",CASOS.length); total+=mal; }
if(process.env.FILAS) fs.writeFileSync(process.env.FILAS,JSON.stringify(CASOS.map(k=>[k[0],k[1],k[2].z,RES[k[0]]])));
process.exitCode=total?1:0;
