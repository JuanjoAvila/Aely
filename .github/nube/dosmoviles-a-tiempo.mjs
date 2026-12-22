// Dos moviles alternandose al azar con la misma cuenta. Siempre se teclea/lee el saldo REAL, asi que lo pintado debe ser la verdad.
import { B,R,json,eur } from "./lib.mjs";
const V=B(), N=R(), D0=Date.parse("2026-10-20T10:00:00Z"), DIA=864e5;
const rnd=s=>()=>{ s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
const FX=[{id:"r1",name:"Luz",amount:83.15,day:12,freq:"mes",account:"sabadell",category:"vivienda"}];
const GS=[["2026-10-25",31.11],["2026-11-09",44.5],["2026-11-22",12.25],["2026-12-08",77],["2027-01-15",20]].map(([d,n],i)=>({id:"g"+i,uuid:"g"+i,merchant:"Compra "+i,category:"otros",amount:n,date:d+"T08:00:00.000Z",source:"ob",extId:"e"+i,ent:"bbva"}));
const LUZ=["2026-11-12","2026-12-12","2027-01-12"];
const verdad=(t,diaria)=>({r:eur(5000-83.15*LUZ.filter(d=>Date.parse(d+"T00:00:00+01:00")<=t).length), d:eur(2000-GS.filter(g=>Date.parse(g.date)<=t).reduce((a,g)=>a+g.amount,0))});
function corre(sem,A,Bm,diaria,fusion){ const r=rnd(sem), ms=[{L:A},{L:Bm}]; let t=D0; const todos=x=>{ms.forEach(m=>m.L.pon(new Date(x).toISOString()));}; todos(t);
  let s=A.estado({fixed:FX,accounts:[{id:"r",ent:"sabadell",name:"R",role:"fijos",value:0}].concat(diaria?[{id:"d",ent:"bbva",name:"D",role:"diario",spendFrom:true,value:0}]:[])}); s.settings.expenseBanks=["bbva"];
  s=A.teclea(s,"r",5000); if(diaria) s=A.teclea(s,"d",2000); s=A.frio(s); s._savedAt=t; let nube=json(s); ms.forEach(m=>{m.s=json(s);m.base=json(s);});
  let mal=0,err=0,det=[];
  for(let k=0;k<14;k++){ t+=Math.floor(r()*9*DIA)+36e5; todos(t); const m=ms[r()<.5?0:1],L=m.L,v=verdad(t,diaria), modo=r(), acc=diaria&&r()<.5?"d":"r";
    let x, viva=null; if(r()<.5){ const y=json(m.s); y.expenses=GS.filter(g=>Date.parse(g.date)<=t); const h=L.set(y); h.set(q=>q,false); if(modo<.5) h.set(q=>L.teclea(q,acc,v[acc])); viva=h.s; m.s=Object.assign({},json(h.s),{_savedAt:modo<.5?t:m.s._savedAt}); if(modo<.5&&!fusion){ nube=json(m.s); } }  // app ya abierta: toca antes de bajar
    let loc=json(m.s); if(viva&&L.c.reabreMesEnCaliente){ const p=L.c.reabreMesEnCaliente(Object.assign({},viva,{_savedAt:m.s._savedAt,_stateSync:{base:m.base}}),true); loc=json(p); delete loc._stateSync; }
    if(fusion){ const f=L.c.fusionarEstado3(m.base,loc,json(nube)); x=f.estado; x._savedAt=Math.max(loc._savedAt||0,nube._savedAt||0);} else x=json(nube);
    x.expenses=GS.filter(g=>Date.parse(g.date)<=t); x=L.frio(x); m.base=json(nube);
    if(modo<.25){ const h=L.set(x); h.set(q=>L.teclea(q,acc,v[acc])); x=h.s; x=Object.assign({},x,{_savedAt:t}); nube=json(x); }
    m.s=json(x); if(modo<.5){ nube=json(x); m.base=json(x); }
    const o=(diaria?["r","d"]:["r"]).map(id=>[id,L.saldo(x,id),v[id]]); for(const [id,a,b] of o){ const e=Math.abs(a-b); if(e>.005){mal++; err+=e;} }
    det.push([new Date(t).toISOString().slice(0,10),m===ms[0]?"A":"B",modo<.5?"teclea "+acc:"abre",...o.map(z=>z[0]+" "+z[1]+"/"+z[2])]); }
  return {mal,err,det}; }
for(const diaria of [true,false]) for(const fusion of [false,true]){ const T={vv:[0,0],nv:[0,0],nn:[0,0]}; let peor=0,mejor=0,ej=null;
  for(let i=1;i<=300;i++){ const a=corre(i*7919,V,V,diaria,fusion), b=corre(i*7919,N,V,diaria,fusion), c=corre(i*7919,N,N,diaria,fusion);
    for(const [k,o] of [["vv",a],["nv",b],["nn",c]]){T[k][0]+=o.mal;T[k][1]+=o.err;} if(b.err>a.err+.01){peor++; ej=ej||{a:a.det,b:b.det};} if(b.err<a.err-.01) mejor++; }
  console.log({diaria,fusion},"pantallas mal [n,euros] viejo+viejo",T.vv.map(eur),"nuevo+viejo",T.nv.map(eur),"nuevo+nuevo",T.nn.map(eur),"| secuencias peor",peor,"mejor",mejor,"de 300");
  if(ej&&process.argv[2]) ej.b.forEach((z,i)=>console.log(JSON.stringify(ej.a[i]).padEnd(90),JSON.stringify(z))); }
