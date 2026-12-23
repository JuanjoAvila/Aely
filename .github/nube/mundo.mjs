// Historias al azar y quien las corre; lo usan azar.mjs y casos.mjs.
import {movil,nubeDe,tx,empieza,J,R} from "./lib.mjs";
export const COM=[["Podologo Ruiz",31],["Farmacia Sol",6.2],["Cafeteria Luna",2.4],["Bar Pepe",9],["Parafarmacia Luz",12],["Restaurante Mar",40],["Super Luz",22.5]];
export const SUBS={salud:["farmacia","dentista","optica",null],bares:["cafe","restaurante","copas",null],super:[null]}, PR=["salud","bares","super","ocio"];
export const rnd=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
export function historia(r){ const p=[],el=a=>a[Math.floor(r()*a.length)]; const n=4+Math.floor(r()*9);
  for(let i=0;i<n;i++){ const q=el(["A","B"]),m=el(COM),x=r(); p.push(x<.28?[q,"banco",m,"2026-12-"+(10+Math.floor(r()*12)),r()<.25,i]:x<.5?[q,"sub",m[0],r()]:x<.6?[q,"cat",m[0],el(PR)]:x<.72?[q,"edita",m[0],el([{amount:+(m[1]+1).toFixed(2)},{date:"2026-12-09"},{merchant:m[0]+" Nuevo"}])]:x<.76?[q,"borra",m[0]]:x<.86?[q,"red"]:x<.9?[q,"reinicia"]:[q,"sinc",el(["ef","fe"])]); if(r()<.55)p.push(["A","sinc","ef"],["B","sinc","ef"]); }
  return p; }
export function corre(cA,cB,h,cC){ empieza(); const nu=nubeDe(),M={A:movil(cA,nu),B:movil(cB,nu)},ult={},nula={},efe={},txs=[]; M.A.sinc();M.B.sinc();
  const bf=(m,x)=>m.f(x)?x:m.f(x+" Nuevo")?x+" Nuevo":null;
  let i0=0; for(const [q,op,a,b,d,i] of h){ i0++; const m=M[q]; R1(); if(op==="banco"){ if(!m.red)continue; m.sinc(); txs.push(tx("t"+i,b,a[1],a[0],d?{status:"PDNG"}:null)); m.banco(J(txs)); }
    else if(op==="red"){ m.red=!m.red; if(m.red)m.sinc(); } else if(op==="reinicia")m.reinicia(); else if(op==="sinc")m.sinc(a);
    else { const x=bf(m,a); if(!x)continue; const e=m.f(x); if(op==="sub"){const l=SUBS[e.category]; if(!l)continue; const v=l[Math.floor(b*l.length)]; const id=e.id.slice(9); if(m.dentro(x)===(v||"")){nula[id]=(nula[id]||"")+i0+",";} else {m.sub(x,v); (efe[id]=efe[id]||{})[q]=v||""; ult[id]=v||"";}} else if(op==="cat"){ if(b!==e.category){m.cat(x,b);} } else if(op==="edita"){ if(m.f(b.merchant||"\0"))continue; m.edita(x,b); } else m.borra(x); } traza(q,op,a,M); }
  M.A.red=M.B.red=true; for(let i=0;i<4;i++){M.A.sinc();M.B.sinc();} const C=movil(cC||cA,nu); C.sinc();C.sinc(); M.A.sinc();M.B.sinc(); return {M,C,ult,nu,nula,efe}; }
export function R1(){ R.t+=1000; }
export const traza=(q,op,a,M)=>{ if(process.env.SOLO)console.log("   ",q,op,a||"","| A",JSON.stringify(M.A.state.subcats),"| B",JSON.stringify(M.B.state.subcats)); };
const parte=v=>v.map(l=>{const m=/^(.*) ([0-9a-f]{8}-0000\S+) (\S+) (\S*) (true|false)$/.exec(l);return {k:m[1],id:m[2].slice(9),c:m[3],s:m[4],n:m[5]};}), din=v=>JSON.stringify(v.map(x=>[x.k,x.id,x.c,x.n])), todo=v=>JSON.stringify(v);
export {parte,din,todo};
