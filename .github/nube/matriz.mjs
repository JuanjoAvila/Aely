// Versiones mezcladas: A y B leen, C se abre en frio. Ocho lecturas despues de la ultima novedad, con y sin reinicio y en los dos ordenes.
// Vaiven = la nube cambia, o un movil manda una categoria, en alguna lectura a partir de la segunda. Las cifras (Gastos, Entran, neto, Libre)
// de cada movil se comparan con el mismo caso con todos en la publicada. Uso: node matriz.mjs <nuevo> <publicada>. Datos inventados.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,num,AHORA} from "./lib2.mjs";
const N=await arbol(process.argv[2]), V=await arbol(process.argv[3]), q=()=>new Promise(r=>setImmediate(r)), x=0.47, R=8;
const RUTAS={"2 T1>T2":[[2,"T2"]],"2 T1>T2>T1":[[2,"T2"],[2,"T1"]],"1 T1>T2":[[1,"T2"]],"1 T1>T2>T1":[[1,"T2"],[1,"T1"]],"las dos":[[1,"T2"],[2,"T2"]],"2 T1>T2>T3":[[2,"T2"],[2,"T3"]],"cruzadas":[[1,"T2"],[2,"T3"],[1,"T3"]]};
const DICHO={si:["div"],no:["div","no"],"no y luego si":["div","no","div"],nada:[],"2 a mano en Inversion":["inv"],"2 a mano en Ocio":["ocio"]};
const APARTA=[15.1,1500,1484.9,484.9], CUENTA=[15.57,1500.47,1484.9,484.43], BIEN={si:APARTA,"no y luego si":APARTA,no:CUENTA,nada:CUENTA,"2 a mano en Inversion":[15.1,1500.47,1485.37,484.9],"2 a mano en Ocio":CUENTA};
const cifras=(c,m)=>{ const y=mide(c,m.state); return [y.g,y.i,y.n,y.l]; };
const filas=m=>m.state.expenses.filter(e=>num(e.id)<900).map(e=>num(e.id)+"@"+(e.obAcc||"").slice(-1)+":"+e.category).sort().join(" ");
// `cuando`: "antes" = los dos vieron la correccion en la publicada y luego se actualizan; "despues" = ya estaban actualizados; "sin cuenta" = se dijo sin saberla.
async function corre(dicho,ruta,cuando,ref,orden,reinicio,va,vb,vc,opuesto){
  const reloj=t=>{ N.__ahora=V.__ahora=t; }; reloj(AHORA); let t=AHORA; const paso=async(m,f)=>{ m.c.__ahora=t; f(m); await q(); t=m.c.__ahora; };
  const sin=cuando==="sin cuenta", l=[E(1,x),S(2,x)].map((e,i)=>Object.assign({},e,sin?{}:{obAcc:"T1"},ref&&!sin?{extId:"r"+(i+1)}:{})), s=estado([NOM,CAFE,AVISO,...l]), nube=nubeDe(s);
  const V0=cuando==="antes", M={A:movil(V0?V:va,copia(s),nube),B:movil(V0?V:vb,copia(s),nube)};
  const leen=async()=>{ for(const o of orden) await paso(M[o],m=>m.sinc()); };
  await leen(); for(const d of DICHO[dicho]){ const m=M[opuesto?"B":"A"]; await paso(m,y=>d==="div"?y.div(1):d==="no"?y.no(1):y.cat(2,d==="inv"?"inversion":"ocio")); await leen(); await leen(); }
  for(const [k,acc] of (sin?[[1,"T1"],[2,"T1"]]:[]).concat(RUTAS[ruta])){ nube.filas=nube.filas.map(f=>num(f.id)===k?{...f,obAcc:acc,...(ref?{extId:"r"+k}:{})}:f); await leen(); }
  if(V0) for(const [o,v] of [["A",va],["B",vb]]) M[o]=movil(v,copia(M[o].state),nube);
  M.C=movil(vc,estado([NOM,CAFE,AVISO]),nube); let vaiven=0, ultimo="", manda=0;
  for(let i=0;i<R;i++) for(const o of orden+"C"){ const m=M[o], a=JSON.stringify(nube.filas), w=m.escribe||0; if(reinicio&&i===4) m.state=copia(m.state); await paso(m,y=>y.sinc()); if(i>0){ if(JSON.stringify(nube.filas)!==a){ vaiven++; ultimo=i+o; } if((m.escribe||0)>w) manda++; } }
  return {vaiven,manda,ultimo,c:Object.fromEntries([..."ABC"].map(o=>[o,cifras(M[o].c,M[o])])),f:Object.fromEntries([..."ABC"].map(o=>[o,filas(M[o])]))};
}
const MEZCLAS={"nuevo+viejo, C nuevo":[N,V,N],"viejo+nuevo, C nuevo":[V,N,N],"nuevo+viejo, C viejo":[N,V,V],"viejo+nuevo, C viejo":[V,N,V],"nuevo+nuevo, C nuevo":[N,N,N],"nuevo+nuevo, C viejo":[N,N,V],"viejo+viejo, C nuevo":[V,V,N],"viejo+viejo, C viejo":[V,V,V]};
const T={}; let malo=0; for(const k in MEZCLAS) T[k]={pasadas:0,vaiven:0,manda:0,peor:0,igual:0,mejor:0,ej:[]};
for(const dicho in DICHO) for(const ruta in RUTAS) for(const cuando of ["antes","despues","sin cuenta"]) for(const ref of [1,0]) for(const orden of ["AB","BA"]) for(const reinicio of [0,1]) for(const opuesto of [0,1]){
  const a=[dicho,ruta,cuando,ref,orden,reinicio], base=await corre(...a,V,V,V,opuesto);
  for(const k in MEZCLAS){ const r=k==="viejo+viejo, C viejo"?base:await corre(...a,...MEZCLAS[k],opuesto), t=T[k]; t.pasadas++; let peor=0, mejor=0;
    for(const o of "ABC") BIEN[dicho].forEach((b,i)=>{ const n=Math.abs(r.c[o][i]-b), v=Math.abs(base.c[o][i]-b); if(n>v+.001) peor=1; else if(n<v-.001) mejor=1; });
    if(r.vaiven) t.vaiven++; if(r.manda) t.manda++; t[peor?"peor":mejor?"mejor":"igual"]++;
    if((r.vaiven||r.manda||peor)&&t.ej.length<400) t.ej.push([(r.vaiven?"VAIVEN ":"")+(r.manda?"MANDA ":"")+(peor?"PEOR ":"")+a.join(" / ")+" dice "+(opuesto?"B":"A"),..."ABC"].map((o,i)=>i?"     "+o+" "+r.c[o].join("/")+"  "+r.f[o]+"   | publicada "+base.c[o].join("/")+"  "+base.f[o]:o).join("\n")); }
}
for(const k in T){ const {ej,...t}=T[k]; console.log(k.padEnd(24),JSON.stringify(t)); if(k!=="viejo+viejo, C viejo"&&(t.vaiven||t.manda||t.peor)) malo=1; }
for(const k in T) for(const e of T[k].ej.slice(0,+process.argv[4]||3)) console.log("\n["+k+"] "+e);
process.exitCode=malo;
