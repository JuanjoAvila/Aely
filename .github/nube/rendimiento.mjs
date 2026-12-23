/* Coste del motor con histórico grande, publicada y rama intercaladas. Frío: histórico nuevo en cada vuelta (como al entrar un gasto); caliente: el mismo.
   uso: TZ=Europe/Madrid node rendimiento.mjs <publicada> <rama> */
import {motor,ms,nom,estado} from "./motor4.mjs";
const P=[["publicada",await motor(process.argv[2])],["rama",await motor(process.argv[3])]], med=a=>a.sort((x,y)=>x-y)[a.length>>1];
const T=ms(2026,12,23); 
for(const [n,meses] of [[3000,24],[20000,60]]){
  const cob=Array.from({length:meses},(_,i)=>{ const a=new Date(Date.UTC(2026,11-i,0)); return [a.getUTCFullYear(),a.getUTCMonth()+1,a.getUTCDate()]; }).reverse();
  const gas=Array.from({length:n},(_,i)=>({id:"g"+i,date:new Date(T-864e5*30.4*meses*(i/n)-6e4).toISOString(),amount:5+i%60,category:["super","bares","ocio"][i%3],merchant:"Comercio "+i%80,ent:"sabadell",source:"ob:sabadell"}));
  const fixed=Array.from({length:25},(_,i)=>({id:"f"+i,name:"Recibo "+i,amount:20+i,day:1+i,freq:"mes",account:"sabadell"})), debts=Array.from({length:6},(_,i)=>({id:"d"+i,name:"Deuda "+i,value:9000,monthly:100,months:90,day:5*i+3,asOf:2025*12,account:"sabadell",restarPres:i%2===0}));
  const mk=()=>estado([],{fixed,debts},cob.map(nom).concat(gas)), R={};
  for(let v=0;v<16;v++) for(const [k,M] of (v%2?P:[...P].reverse())){
    const s=mk(); M.mide(s,T); /* reloj en T */ const real=Date.now; Date.now=()=>T; const c=M.c, s2=mk();
    const cr=(f)=>{ const a=performance.now(); f(); return performance.now()-a; };
    const m=[["Plan frío",()=>c.planReparto(s2,{})],["Plan caliente",()=>c.planReparto(s2,{})],["Inicio caliente",()=>c.dashboardBudgetStats(s2)]]; const s3=mk(); m.push(["Inicio frío",()=>c.dashboardBudgetStats(s3)]);
    for(const [q,f] of m){ const z=cr(f); if(v>3) ((R[q]=R[q]||{})[k]=R[q][k]||[]).push(z); } Date.now=real;
  }
  for(const q in R) console.log(n+" movimientos ·",q,...Object.entries(R[q]).map(([k,a])=>k+" "+med(a).toFixed(2)+" ms"));
}
