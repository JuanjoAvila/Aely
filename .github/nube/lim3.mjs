const S=process.argv[2];
const [A,B]=await Promise.all(["b","wt"].map(d=>import("file:///"+S+"/"+d+"/tests/helpers/plan-reparto-fixture.mjs")));
let seed=5;const R=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;},n=k=>Math.floor(R()*k),D=864e5;
const med=(y,m,d)=>Date.UTC(y,m-1,d,11),fin=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(),iso=t=>new Date(t).toISOString();
const NOWS=[];for(let i=0;i<14;i++) NOWS.push(med(2026,8+i%7,[3,10,17,24,29,30,1][i%7]));
const cuenta={},ej={};let N=0;
for(const now of NOWS){ const a=A.cargarMotor(null,now),b=B.cargarMotor(null,now),H=new Date(now),Y=H.getUTCFullYear(),M=H.getUTCMonth()+1;
 for(let i=0;i<250;i++){
  const pd=[27,28,29,30,31,1,2,3,10][n(9)],day=[28,29,30,31,1][n(5)],ciclo=R()<.85,ex=[],mm=k=>{const t=Y*12+M-1+k;return [Math.floor(t/12),t%12+1];};
  const ent="sabadell",cargos=[];
  ex.push(A.mov("v",1,20,{date:iso(now-150*D),category:"super",source:"ob:sabadell",merchant:"Compra de prueba"}));
  for(let k=-4;k<=0;k++){ const [y,m]=mm(k),t=med(y,m,Math.min(fin(y,m),pd)); if(t<=now) ex.push(A.mov("n"+k,1,-2100,{date:iso(t),category:"ingreso",merchant:"Nómina Empresa SL",source:"ob:sabadell"})); }
  for(let k=-4;k<=0;k++){ const [y,m]=mm(k),venc=med(y,m,Math.min(fin(y,m),day)),t=venc+[0,0,1,2,3,-1,-2][n(7)]*D; if(t<=now){ cargos.push([iso(venc).slice(0,10),iso(t).slice(0,10)]); ex.push(A.mov("l"+k,1,80,{date:iso(t),category:"luz",merchant:"Luz sintética",obName:"Luz sintética",extId:"r"+k,status:"BOOK",ent,source:"ob"})); } }
  const s=A.base({budget:0,expenses:ex,debts:[],fixed:[{id:"r1",name:"Alquiler sintético",amount:640,day:10,freq:"mes",account:ent},{id:"r2",name:"Luz sintética",amount:80,day,freq:"mes",account:ent,category:"luz"}],settings:{expenseBanks:["sabadell"],budgetCycle:ciclo}});
  const f=x=>{const r=x.limiteSugerido(JSON.parse(JSON.stringify(s)),now);return r?(r.rec-64000)/8000:null;},ra=f(a),rb=f(b),k=(ciclo?"ciclo ":"mes ")+ra+" -> "+rb+" · cargos reales ya en el ciclo "+(ciclo?ex.filter(e=>e.id[0]==="l"&&Date.parse(e.date)>=Math.max(...ex.filter(q=>q.id[0]==="n").map(q=>Date.parse(q.date)))).length:"-");N++;const u=cargos.length?ex.filter(e=>e.id[0]==="n").map(e=>Date.parse(e.date)).sort((p,q)=>q-p)[0]:0,dentro=cargos.filter(c=>Date.parse(c[1]+"T11:00:00Z")>=u).length;
  cuenta[k]=(cuenta[k]||0)+1; if(ra!==rb) (ej[k]=ej[k]||[]).push({hoy:iso(now).slice(0,10),nomina:pd,day,cargos:cargos.map(c=>c.join(">")).join(" ")});
 }}
console.log(N,cuenta);for(const k in ej) console.log(k,ej[k].slice(-3));
