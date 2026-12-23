// i147, paso 2 ter: la persona elige en A (la rama) un id que B (330, 335 o 337) no conoce, y B toca ese gasto.
// uso: ids.mjs <330> <335> <337> <rama>. Filas, importes y principal, iguales a los de la misma historia con A en la 337 y un id conocido. mal = peor que un id conocido en la 337; EXIT 1 si hay alguno.
import {arbol,movil,nubeDe,tx,empieza,uuid} from "./lib.mjs"; const [,,p0,p5,p7,pr]=process.argv;
const V={"330":await arbol(p0),"335":await arbol(p5),"337":await arbol(p7)}, N=await arbol(pr), A7=await arbol(p7), Z7=await arbol(p7), Z=await arbol(pr);
const X="Podologo Ruiz", Y="Consulta Pies";
// [quien hace que, lo que debe quedar: id = la elegida]
const HACE={
 "corrige el importe":[(a,b)=>b.edita(X,{amount:32}),"id"], "corrige la fecha":[(a,b)=>b.edita(X,{date:"2026-12-18T12:00:00.000Z"}),"id"], "corrige el nombre":[(a,b)=>b.edita(X,{merchant:Y}),"id"],
 "corrige dos veces":[(a,b,v)=>{b.edita(X,{amount:32});v();b.edita(X,{amount:33});},"id"], "corrige importe y nombre":[(a,b,v)=>{b.edita(X,{amount:32});v();b.edita(X,{merchant:Y});},"id"],
 "corrige, reinicia y toca otro":[(a,b,v)=>{b.edita(X,{amount:32});b.reinicia();b.sub("Farmacia Sol","optica");v();},"id"], "corrige sin red":[(a,b,v)=>{b.red=false;b.edita(X,{amount:32});v();v();b.red=true;},"id"],
 "corrige en los dos":[(a,b,v)=>{b.edita(X,{amount:32});v();a.edita(X,{amount:34});v();b.edita(X,{amount:35});},"id"],
 "corrige y vuelve al de antes":[(a,b,v)=>{b.edita(X,{amount:32});v();b.edita(X,{amount:31});},"id"],
 "elige otra en el viejo":[(a,b)=>b.sub(X,"@otra"),"@otra"], "elige otra en el viejo y corrige":[(a,b,v)=>{b.sub(X,"@otra");v();b.edita(X,{amount:32});},"@otra"],
 "cambia la principal en el viejo":[(a,b)=>b.cat(X,"coche"),""],
 "la quita en el nuevo tras corregir":[(a,b,v)=>{b.edita(X,{amount:32});v();v();a.sub(X,null);v();b.edita(X,{amount:36});},""],
 "elige otra en el nuevo tras corregir":[(a,b,v)=>{b.edita(X,{amount:32});v();v();a.sub(X,"@otra");v();b.edita(X,{amount:36});},"@otra"],
 "borra el gasto en el viejo tras corregir":[(a,b,v)=>{b.edita(X,{amount:32});v();b.borra(X);},"(no está)"]};
const ENTRA={"banco, lo lee uno":(a,b)=>{a.banco(T());}, "banco, lo leen los dos":(a,b)=>{a.banco(T());b.banco(T());}, "a mano":(a)=>{a.banco(T().slice(1));a.apunta({id:uuid(),date:"2026-12-20T12:00:00.000Z",amount:31,merchant:X,category:"salud",source:"manual",ent:"sabadell"});}};
const T=()=>[tx("t1","2026-12-20",31,X),tx("t2","2026-12-19",10,"Farmacia Sol")];
const IDS=[["salud","podologia","dentista"],["salud","parafarmacia","dentista"],["bares","tapas","cafe"]];
let n=0,mal=0,igualMal=0; const visto={}; const cta={};
function corre(cA,cB,cZ,cat,id,otra,h,ent,ord,rein){ empieza(); const nu=nubeDe(),a=movil(cA,nu),b=movil(cB,nu),v=()=>{a.sinc(ord);b.sinc(ord);}; const s=b.sub,s2=a.sub; b.sub=(x,w)=>s(x,w==="@otra"?otra:w); a.sub=(x,w)=>s2(x,w==="@otra"?otra:w); v();
  ENTRA[ent](a,b); v();v(); if(cat!=="salud"){a.cat(X,cat);v();v();} a.sub(X,id); v();v(); if(rein)a.reinicia(); HACE[h][0](a,b,v); b.sinc(ord); for(let i=0;i<3;i++)v();
  const z=movil(cZ,nu); z.sinc();z.sinc(); return [a,z,b].map(m=>[m.dentro(X)==="(no está)"?m.dentro(Y):m.dentro(X),m.state.expenses.filter(e=>!m.c.expenseIsTombstoned(e,m.c.expenseDeletedSet(m.state))).map(e=>[e.amount,e.category,e.merchant,String(e.date).slice(0,10)].join()).sort().join("/")]); }
for(const vv in V)for(const [cat,id,otra] of IDS)for(const h in HACE)for(const ent in ENTRA)for(const ord of ["ef","fe"])for(const rein of [0,1]){
  const r=corre(N,V[vv],Z,cat,id,otra,h,ent,ord,rein), p=corre(A7,V[vv],Z7,cat,cat==="salud"?"medico":"restaurante",otra,h,ent,ord,rein), q=HACE[h][1], debe=q==="id"?id:q==="@otra"?otra:q;
  const k=vv+" · "+h+" · "+ent, c=cta[k]=cta[k]||[0,0,0,0]; n++; c[0]++; const bien=r[0][0]===debe&&r[1][0]===debe, din=[0,1,2].every(i=>r[i][1]===p[i][1]), conoc=q==="id"?p[0][0]===p[1][0]&&p[0][0]!=="":p[0][0]===debe;
  if(bien)c[1]++; if(!din)c[2]++; if(!conoc)c[3]++; if(!bien&&!conoc&&din)igualMal++; if((!bien&&conoc)||!din)mal++; if(!bien||!din){ const w=h+ent+(conoc?1:0); visto[w]=(visto[w]||0)+1; if(visto[w]<2)console.log(conoc||!din?"MAL":"IGUAL DE MAL EN LA 337",k,id,ord,rein,JSON.stringify([debe,r,p])); } }
for(const k in cta){const c=cta[k]; console.log(k,"| casos",c[0],"como debe",c[1],"| gastos, importes o principal distintos de la 337",c[2],"| la 337 con uno conocido tampoco",c[3]);}
console.log("casos",n,"igual de mal que un id conocido en la 337",igualMal,"mal",mal); process.exit(mal?1:0);
