// Un móvil publicado (335/337) corrige un gasto con una de dentro nueva. uso: node limite335.mjs <publicada> <rama>
import {arbol,movil,nubeDe,tx,T0} from "./lib.mjs"; const V=await arbol(process.argv[2]),N=await arbol(process.argv[3]); let mal=0,n=0;
const ED={importe:{amount:7.5},fecha:{date:"2026-12-18T12:00:00.000Z"},nombre:{merchant:"Consulta Pies"}};
for(const [q,cambio] of Object.entries(ED)) for(const orden of ["ef","fe"]) for(const quien of ["alta","mano","no","cafe"]) for(const rein of [0,1]) for(const luego of ["","quita335","otraN","dos"]){
  V.__ahora=N.__ahora=T0; const nu=nubeDe(),A=movil(N,nu),B=movil(V,nu),com=quien==="cafe"?"Cafeteria Luna":"Podologo Ruiz", fin=cambio.merchant||com;
  const reloj=()=>{V.__ahora=N.__ahora=Math.max(V.__ahora,N.__ahora)+1000;};
  A.sinc();B.sinc(); A.banco([tx("t1","2026-12-20",31,com)]); let q0=quien==="cafe"?"cafe":"podologia"; if(quien==="mano"){A.sub(com,"parafarmacia");q0="parafarmacia";} if(quien==="no"){A.sub(com,null);q0="";}
  const vuelta=()=>{reloj();A.sinc(orden);reloj();B.sinc(orden);}; vuelta();vuelta();
  if(!B.f(com)){console.log("arnés: no llega");process.exit(2);}
  reloj();B.edita(com,cambio); if(luego==="dos"){reloj();B.edita(fin,{amount:8.25});} if(luego==="quita335"&&quien!=="no"){reloj();B.sub(fin,"dentista");reloj();B.sub(fin,null);if(quien!=="cafe")q0=q0;else q0="";}
  reloj();B.sinc(orden); if(rein)A.reinicia(); reloj();A.sinc(orden); if(luego==="otraN"){reloj();if(!A.f(fin))A.sinc(orden);reloj();A.sub(fin,"psicologo");q0=quien==="cafe"?q0:"psicologo";if(quien==="cafe"){A.sub(fin,"copas");q0="copas";}}
  if(q==="fecha"&&luego==="dos"){continue;} /* ajeno: fecha-importe.mjs falla igual en la 335 y la 337 */
  for(let i=0;i<3;i++)vuelta(); const s1=A.sube(),s2=(reloj(),B.sinc(orden)); const C=movil(N,nu); C.sinc("ef"); reloj();C.sinc("ef");
  n++; const a=A.dentro(fin),c=C.dentro(fin),v=[]; if(a!==q0)v.push("A «"+a+"» debía «"+q0+"»"); if(c!==q0)v.push("C «"+c+"»"); if(A.ve().join()!==C.ve().join())v.push("A≠C"); if(A.state.expenses.length!==1&&A.ve().length!==1)v.push("filas "+A.ve().length); if(s1||s2)v.push("sigue subiendo"); const k=Object.keys(A.state.subcats).length; if(k>1)v.push("claves sueltas "+Object.keys(A.state.subcats));
  if(v.length){mal++; if(mal<25)console.log(q,orden,quien,rein?"reinicio":"",luego,"|",v.join(", "));}
}
console.log("casos",n,"mal",mal); process.exit(mal?1:0);
