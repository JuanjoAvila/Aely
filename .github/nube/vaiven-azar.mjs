// Azar con semilla: A trae filas guardadas en dos cuentas (se las dejó la 335) y C no. El banco corrige cuentas y ellos dicen sí/no.
// Se mira: que la nube se quede quieta, el neto de cada móvil y que los dos enseñen lo mismo. Uso: nuevo base semillas [actos]
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,num,AHORA} from "./lib2.mjs";
const N=await arbol(process.argv[2]), V=await arbol(process.argv[3]), tot=+process.argv[4], actos=process.argv[5]==="actos", q=()=>new Promise(r=>setImmediate(r)), x=0.47;
const r={vaiven:0,netoA:0,netoC:0,distintos:0,gastoA:0}, ej={}, vistos=new Map();
for(let sem=1;sem<=tot;sem++){ let z=sem*7919; const az=n=>{ z=(z*1103515245+12345)%2147483648; return Math.floor(z/65536)%n; };
  N.__ahora=V.__ahora=AHORA; const s=estado([NOM,CAFE,AVISO,{...E(1,x),obAcc:"T1",extId:"r1"},{...S(2,x),obAcc:"T1",extId:"r2"}]), nube=nubeDe(s), log=[];
  let A=movil(V,copia(s),nube); A.sinc(); A.div(1); await q(); A.sinc(); A.sinc();
  const cambia=()=>{ const k=1+az(2), a="T"+(1+az(3)); log.push(k+">"+a); nube.filas=nube.filas.map(f=>num(f.id)===k?{...f,obAcc:a}:f); };
  for(let i=0,n=1+az(3);i<n;i++){ cambia(); A.sinc(); A.sinc(); } log.push("|");
  N.__ahora=V.__ahora; A=movil(N,copia(A.state),nube); const C=movil(N,estado([NOM,CAFE,AVISO]),nube);
  for(let i=0,n=az(4);i<n;i++){ if(actos&&az(2)){ const w=az(2)?A:C, d=az(2)?"div":"no"; log.push((w===A?"A":"C")+d); const e=w.f(1), c0=w.c; if(e&&(d==="div"?c0.dividendoPosible(e,w.state)||c0.dividendoDescartado(e,w.state):c0.dividendoReinvertido(e,w.state)||c0.dividendoPosible(e,w.state))) w[d](1); else log.push("(sin boton)"); await q(); } else cambia(); for(const m of az(2)?[A,C]:[C,A]) if(az(4)){ m.sinc(); await q(); log.push(m===A?"a":"c"); } }
  let ult=0, antes=""; for(let i=0;i<8;i++) for(const m of [A,C]){ m.sinc(); await q(); const y=JSON.stringify(nube.filas.map(f=>f.category)); if(y!==antes) ult=i; antes=y; }
  const a=mide(N,A.state), c=mide(N,C.state), f=(k)=>{ r[k]++; (ej[k]=ej[k]||[]).push(sem+" "+log.join(" ")+" A "+Object.values(a).join("/")+" C "+Object.values(c).join("/")); };
  if(ult>=5) f("vaiven"); if(a.n!==1484.9) f("netoA"); if(c.n!==1484.9) f("netoC"); if(a.g!==c.g||a.i!==c.i) f("distintos"); if(a.g>15.571) f("gastoA"); vistos.set(sem,[ult>=5?1:0,Object.values(a).join("/"),Object.values(c).join("/"),log.join(" ")]); }
console.log(JSON.stringify(r)); for(const k in ej) console.log(k,"\n  "+ej[k].sort((a,b)=>a.length-b.length).slice(0,4).join("\n  "));
if(process.argv[6]) (await import("node:fs")).writeFileSync(process.argv[6],JSON.stringify([...vistos]));
