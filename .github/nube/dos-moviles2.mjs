// Dos móviles sin red con respuestas contrarias, con la sincronización entera del arnés (nube de filas + estado). Datos inventados.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,cats,pares,quien,AHORA} from "./lib2.mjs";
const s0=estado([NOM,CAFE,AVISO,E(1,0.47),S(2,0.47)]);
const si=m=>m.c.dividendoReinvertido?m.div(1):m.cat(1,"inversion"), no=m=>{ if(m.c.reciboNoPon&&m.c.dividendoReinvertido) m.no(1); else { m.cat(1,"ingreso"); m.cat(2,"otros"); } };
const CASOS={ "A si, B si y no":[["A",si],["B",si],["B",no]], "B si y no, A si":[["B",si],["B",no],["A",si]], "A si, B no despues de verlo":[["A",si],["AB"],["B",no]], "A si y no, B si antes":[["B",si],["A",si],["A",no]] };
let mal=0;
for(const r of process.argv.slice(2)){ const c=await arbol(r);
 for(const [n,pasos] of Object.entries(CASOS)) for(const orden of ["AB","BA"]) for(const otrosIds of [false,true]) for(const reinicia of [false,true]){
  c.__ahora=AHORA; const nube=nubeDe(s0), A=movil(c,copia(s0),nube), b=copia(s0); if(otrosIds) b.expenses.forEach(e=>{ if(/00000[12]$/.test(e.id)) e.id="ffffffff"+e.id.slice(8); }); const B=movil(c,b,nube), M={A,B};
  const f=(m,k)=>{ const y=x=>k==="A"||!otrosIds?x:x; return m; };
  const mv=m=>{ m.f=k=>m.state.expenses.find(e=>+String(e.id).slice(-6)===k); return m; }; mv(A); mv(B);
  A.sinc(); B.sinc(); A.red=B.red=false; let ult="";
  for(const [q,h] of pasos){ if(q==="AB"){ A.red=B.red=true; for(let i=0;i<3;i++){ A.sinc(); B.sinc(); } A.red=B.red=false; } else { h(M[q]); ult=h===si?"si":"no"; } }
  if(reinicia) for(const m of [A,B]) m.state=copia(m.state);
  for(const k of orden) { M[k].red=true; M[k].sinc(); } for(let i=0;i<4;i++) for(const k of orden) M[k].sinc();
  const a=mide(c,A.state), bb=mide(c,B.state), bien=ult==="si"?{i:1500,g:15.1}:{i:1500.47,g:15.57};
  // Los totales cuadran aunque la pareja sea otra: se comparan también los IDs de la pareja y de lo que se propone.
  const debe=JSON.stringify(ult==="si"?{par:[[1,2],[2,1]],ofrece:[]}:{par:[],ofrece:[[1,2],[2,1]]}), qa=c.dividendoReinvertido?quien(c,A.state):debe, qb=c.dividendoReinvertido?quien(c,B.state):debe;
  const v=[]; if(qa!==debe) v.push("A pareja/propuesta "+qa); if(qb!==debe) v.push("B pareja/propuesta "+qb); if(JSON.stringify(a)!==JSON.stringify(bb)) v.push("DISTINTOS"); if(a.i!==bien.i||a.g!==bien.g) v.push("A no dice lo ultimo"); if(bb.i!==bien.i||bb.g!==bien.g) v.push("B no dice lo ultimo"); if(a.p!==10||bb.p!==10) v.push("COMPRA");
  if(Math.abs(a.n-1484.9)>0.001||Math.abs(bb.n-1484.9)>0.001) v.push("NETO "+a.n+"/"+bb.n);
  if(v.length&&r!=="E:/wt-beta-331") mal++; console.log(r.slice(6),"|",n,"| vuelve",orden,otrosIds?"ids distintos":"mismos ids",reinicia?"reinicio":"","|",JSON.stringify(a),JSON.stringify(bb),cats(A.state),"/",cats(B.state),"|",v.join(", ")||"bien"); } }
console.log("mal en dividendo y 332:",mal);
