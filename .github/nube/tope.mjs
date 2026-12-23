// C7: `subSola` llena. Dos móviles dan de alta las mismas N compras; en uno la persona elige otra o quita en TODAS. uso: tope.mjs <rama>
import {arbol,movil,nubeDe,tx,empieza,R} from "./lib.mjs"; const X=[await arbol(process.argv[2]),await arbol(process.argv[2])]; let mal=0;
for(const N of [59,60,61,200,499,500,501,700]) for(const v of ["copas",null]) for(const ord of ["AB","BA"]) for(const orden of ["nuevas antes","viejas antes"]){
  empieza(); const nu=nubeDe(),a=movil(X[0],nu),b=movil(X[1],nu); a.sinc();b.sinc(); let g=Array.from({length:N},(_,i)=>tx("t"+i,"2026-12-"+String(20-i%18).padStart(2,"0"),2+i/100,"Cafeteria L"+i)); if(orden==="viejas antes")g.reverse();
  a.banco(g); b.red=false; b.banco(g); a.sinc(); const m=Object.assign({},a.state.subcats); let k=0;
  a.state=Object.assign({},a.state,{_savedAt:R.t+=1e3,subcats:Object.fromEntries(Object.keys(m).map(x=>[x,v||"-"]))}); b.red=true; if(ord==="BA")b.state._savedAt=R.t+=1e3;
  a.sinc();b.sinc();a.sinc();b.sinc(); for(const w of [a,b]) k+=Object.values(w.state.subcats).filter(x=>x==="cafe").length; if(Object.keys(a.state.subcats).length<N)k+=1e4; if(k){mal++;console.log("MAL",N,v,ord,orden,"vuelven",k);} }
console.log("mal",mal); process.exit(mal?1:0);
