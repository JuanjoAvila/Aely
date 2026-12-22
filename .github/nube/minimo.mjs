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
    let x, viva=null; const b0=json(m.base),n0=json(nube); const toca=r()<.5; if(toca){ const y=json(m.s); y.expenses=GS.filter(g=>Date.parse(g.date)<=t); const h=L.set(y); h.set(q=>q,false); if(modo<.5) h.set(q=>L.teclea(q,acc,v[acc])); viva=h.s; m.s=Object.assign({},json(h.s),{_savedAt:modo<.5?t:m.s._savedAt}); if(modo<.5&&!fusion){ nube=json(m.s); } }  // app ya abierta: toca antes de bajar
    let loc=json(m.s); if(viva&&L.c.reabreMesEnCaliente){ const p=L.c.reabreMesEnCaliente(Object.assign({},viva,{_savedAt:m.s._savedAt,_stateSync:{base:m.base}}),true); loc=json(p); delete loc._stateSync; }
    if(fusion){ const f=L.c.fusionarEstado3(m.base,loc,json(nube)); x=f.estado; x._savedAt=Math.max(loc._savedAt||0,nube._savedAt||0);} else x=json(nube);
    x.expenses=GS.filter(g=>Date.parse(g.date)<=t); x=L.frio(x); m.base=json(nube);
    if(modo<.25){ const h=L.set(x); h.set(q=>L.teclea(q,acc,v[acc])); x=h.s; x=Object.assign({},x,{_savedAt:t}); nube=json(x); }
    m.s=json(x); if(modo<.5){ nube=json(x); m.base=json(x); }
    const o=(diaria?["r","d"]:["r"]).map(id=>[id,L.saldo(x,id),v[id]]); for(const [id,a,b] of o){ const e=Math.abs(a-b); if(e>.005){mal++; err+=e;} }
    const F=q=>q&&(q.trAnchor||"").slice(2)+"/"+eur((q.accounts.find(a=>a.id==="d")||{}).value); det.push([new Date(t).toISOString().slice(0,10),m===ms[0]?"A":"B",modo<.5?"teclea "+acc:"abre","loc "+F(loc)+" base "+F(b0)+" nube "+F(n0)+" tocaAntes "+toca, ...o.map(z=>z[0]+" "+z[1]+"/"+z[2])]); }
  return {mal,err,det}; }

const out=[];
for(let i=1;i<=1500;i++){const a=corre(i*7919,V,V,true,true),b=corre(i*7919,N,V,true,true);
 const bad=d=>d.map(z=>z.slice(4).some(w=>{const [,q]=w.split(" ");const [x,y]=q.split("/").map(Number);return Math.abs(x-y)>.005;}));
 const ba=bad(a.det),bb=bad(b.det); const k=bb.findIndex((v,j)=>v&&!ba[j]); if(k>=0&&!ba.slice(0,k).some(Boolean)) out.push([k,i,a.det.slice(0,k+1),b.det.slice(0,k+1)]);}
out.sort((x,y)=>x[0]-y[0]); console.log("casos",out.length);
for(const [k,i,a,b] of out.slice(0,6)){console.log("--- sem",i);b.forEach((z,j)=>{console.log("V",a[j].join(" | "));console.log("N",z.join(" | "));});}
