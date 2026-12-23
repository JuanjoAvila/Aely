// ¿Se pelean dos móviles por la nube? A con la salida guardada en dos cuentas (la dejó la 335), C recién abierto. Escrituras de categoría por ronda.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,num,AHORA} from "./lib2.mjs";
const N=await arbol(process.argv[2]), V=await arbol(process.argv[3]), q=()=>new Promise(r=>setImmediate(r)), x=0.47;
const foto=(c,m)=>m.state.expenses.filter(e=>num(e.id)<900).map(e=>num(e.id)+"@"+e.obAcc.slice(-1)+":"+e.category).sort().join(" ")+" · "+Object.values(mide(c,m.state)).slice(0,3).join("/"); let mal=0;
for(const [t,pasos] of [["2: T1>T2",[[2,"T2"]]],["2: T1>T2>T1",[[2,"T2"],[2,"T1"]]],["1: T1>T2",[[1,"T2"]]],["las dos",[[1,"T2"],[2,"T2"]]],["2: T1>T2>T3",[[2,"T2"],[2,"T3"]]]]){
  N.__ahora=V.__ahora=AHORA; const s=estado([NOM,CAFE,AVISO,{...E(1,x),obAcc:"T1",extId:"r1"},{...S(2,x),obAcc:"T1",extId:"r2"}]), nube=nubeDe(s);
  let A=movil(V,copia(s),nube); A.sinc(); A.div(1); await q(); A.sinc(); A.sinc();
  for(const [k,a] of pasos){ nube.filas=nube.filas.map(f=>num(f.id)===k?{...f,obAcc:a}:f); A.sinc(); A.sinc(); }
  N.__ahora=V.__ahora; A=movil(V,copia(A.state),nube); const C=movil(N,estado([NOM,CAFE,AVISO]),nube), w=[]; let antes=JSON.stringify(nube.filas.map(f=>f.category));
  for(let i=0;i<8;i++){ let n=0; for(const m of [A,C]){ m.sinc(); await q(); const y=JSON.stringify(nube.filas.map(f=>f.category)); if(y!==antes) n++; antes=y; } w.push(n); }
  const v=w.slice(-3).some(Boolean); if(v) mal++; console.log(v?"VAIVÉN":"quieto",t,"cambios en la nube por ronda",w.join(),"\n   A",foto(N,A),"\n   C",foto(N,C)); }
console.log("vaivenes",mal); process.exitCode=mal?1:0;
