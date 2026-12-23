// C4: dos móviles y un tercero. A y B de la misma foto, sin red, respuestas contrarias; se unen en los dos órdenes, 3 lecturas, reinicio, y C lo baja todo.
import { arbol,pon,modelo,novel,acciones,cifras,estado,serie,copia,ym,CAND,PUB,sinc,baja } from "./lib.mjs";
const V=await arbol(CAND), P=await arbol(PUB); let mal=0, n=0;
const ok=(b,x,ex)=>{ n++; if(!b){ mal++; console.log("ROJO",x,ex===undefined?"":JSON.stringify(ex)); } };
const T0="2026-09-26T10:00:00Z", h=i=>new Date(Date.parse(T0)+i*3600e3).toISOString();
const ve=(c,s)=>{ if(!c.cand) return JSON.stringify(novel(c,s).map(x=>x.key).sort()); const M=modelo(c,s), o=[]; for(const k of [ym(2026,8),ym(2026,9),ym(2026,10)]){ const q=M.mes(k); o.push([k,q.total,q.cobros.map(x=>[x.nombre,x.dia,x.imp,!!x.duda,!!x.dentro,!!x.dos])]); } return JSON.stringify([o,M.ojos,M.items.map(i=>i.key).sort()]); };
const K="gc re musica ej sl#1099", mus=()=>serie("GC RE MUSICA EJ SL",12,10.99,ym(2026,5),ym(2026,9),{category:"suscripciones"});
const f=(id,name,amount,day,p)=>Object.assign({id,name,amount,freq:"mes",day,account:"revolut"},p);
const S0=()=>estado([...mus(),...serie("NETFLIX.COM",20,12.99,ym(2026,5),ym(2026,9)),...serie("Club Ejemplo",8,30,ym(2026,5),ym(2026,9),{category:"salud"})],{fixed:[f("m","Mi musica",10.99,12,{category:"suscripciones"}),f("m2","Otra musica",10.99,12,{category:"suscripciones"}),f("mo","Movil Ejemplo",45,15,{account:"sabadell",category:"telefonia"})]});
const it=(M,q)=>M.items.find(i=>i.nombre===q||i.key===q||(i.serie&&i.serie.key===q));
const A={
  misma:(a,M,b)=>a.misma(it(M,"GC RE MUSICA EJ SL"),true), distinta:(a,M,b)=>a.misma(it(M,"GC RE MUSICA EJ SL"),false),
  sub:(a,M)=>a.recibo(it(M,"Mi musica"),"sub"), rec:(a,M)=>a.recibo(it(M,"Mi musica"),"recibo"),
  clubRec:(a,M)=>a.recibo(it(M,"Club Ejemplo"),"recibo"), clubSub:(a,M)=>a.recibo(it(M,"Club Ejemplo"),"sub"), clubNo:(a,M)=>a.suelto(it(M,"Club Ejemplo")), clubBaja:(a,M)=>a.baja(it(M,"Club Ejemplo")),
  netBaja:(a,M)=>a.baja(it(M,"NETFLIX.COM")), netNo:(a,M)=>a.suelto(it(M,"NETFLIX.COM")),
  dentro:(a,M,b)=>a.dentro({nombre:"Vídeo",cat:"suscripciones",dentro:{nueva:true}},{id:"mo",name:"Movil Ejemplo"}), nada:()=>{},
  // Contesta otra cosa: la misma, pero que otro recibo (corrección a dos compras distintas).
  otroRec:(a,M,b)=>{ b.s=Object.assign({},b.s,{subsDentro:(b.s.subsDentro||[]).concat([{id:"zz",clave:K,recibo:"m2",misma:true,en:V.__ahora}]),_savedAt:V.__ahora}); },
};
const PARES=[["misma","distinta"],["distinta","misma"],["misma","otroRec"],["sub","rec"],["rec","sub"],["clubNo","clubSub"],["clubSub","clubNo"],["clubRec","clubSub"],["clubBaja","clubNo"],["netBaja","netNo"],["netNo","nada"],["dentro","dentro"],["dentro","nada"],["misma","misma"]];
const hace=(c,q,m,cuando)=>{ pon(c,cuando); const box={s:m.s}; const M=modelo(c,box.s); A[q](acciones(c,box),M,box); m.s=box.s; };
for(const [x,y] of PARES) for(const orden of ["AB","BA"]) for(const tarde of [false,true]) for(const parcial of [false,true]){
  const id=[x,y,orden,tarde?"fila tardía":"",parcial?"lectura parcial":""].join(" "), ini=S0(), nube={}; pon(V,T0);
  const a={s:copia(ini)}, b={s:copia(ini)}; sinc(V,a,nube); baja(V,b,nube);
  hace(V,x,a,h(1)); hace(V,y,b,h(2));   // B contesta el último, sin haber visto lo de A
  if(tarde){ const e=copia(ini.expenses[0]); e.id="tarde"; e.date="2026-09-25T12:00:00.000Z"; e.merchant=e.obName="Tienda Ejemplo"; e.amount=7; [a,b].forEach(m=>m.s=Object.assign({},m.s,{expenses:m.s.expenses.concat([copia(e)])})); ini.expenses.push(e); }
  if(parcial) a.s=Object.assign({},a.s,{expenses:a.s.expenses.slice(3)});
  pon(V,h(3));
  for(let k=0;k<3;k++) for(const q of orden) sinc(V,q==="A"?a:b,nube);
  if(parcial) a.s=Object.assign({},a.s,{expenses:copia(ini.expenses)});
  [a,b].forEach(m=>{ m.s=copia(m.s); });   // reinicio: JSON y vuelta
  for(const q of orden) sinc(V,q==="A"?a:b,nube);
  const cc={s:Object.assign({},copia(nube.blob),{expenses:copia(ini.expenses)})};
  const va=ve(V,a.s), vb=ve(V,b.s), vc=ve(V,cc.s);
  ok(va===vb&&vb===vc,"C4 convergen "+id,[va,vb,vc]);
  const ca=JSON.stringify(cifras(V,a.s)); ok(ca===JSON.stringify(cifras(V,b.s))&&ca===JSON.stringify(cifras(V,cc.s)),"C4 cifras "+id);
  // Manda la última: lo de B solo, con lo que A sumara y no choca.
  const M=modelo(V,cc.s), i1=q=>M.items.find(i=>i.nombre===q);
  if(y==="distinta") ok(M.items.some(i=>i.nombre==="GC RE MUSICA EJ SL"),"C4 última «son distintas» "+id);
  if(y==="misma") ok(!M.items.some(i=>i.nombre==="GC RE MUSICA EJ SL"),"C4 última «es la misma» "+id);
  if(y==="rec") ok(!i1("Mi musica"),"C4 última «es un recibo» "+id); if(y==="sub") ok(!!i1("Mi musica"),"C4 última «es suscripción» "+id);
  if(y==="otroRec") ok(M.items.find(i=>i.fijo&&i.fijo.id==="m2").series.length===1&&M.items.find(i=>i.fijo&&i.fijo.id==="m").series.length===0,"C4 último recibo "+id);
  if(x==="dentro") ok(M.items.filter(i=>i.dentro).length===1,"C4 una dentro "+id,M.items.filter(i=>i.dentro).length);
  if(id==="clubRec clubSub AB  ") console.log("   recibos de Club tras contestar los dos:",cc.s.fixed.filter(q=>q.name==="Club Ejemplo").length);
}
console.log("comprobaciones",n,"rojos",mal); process.exitCode=mal?1:0;
