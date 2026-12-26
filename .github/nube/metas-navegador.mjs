// Filas 10-12 y el caso del objetivo en Chromium 412x755, con la app entera de cada version. A reserva 50 (o aporta), B edita. Uso: node metas-navegador.mjs
import * as N from "./nav.mjs";
const meta=(id,saved)=>({id,name:"Meta "+id,emoji:"x",target:600,saved,deadline:null,monthly:null,color:"#5FD08A",createdAt:"2026-10-01T10:00:00.000Z",done:false,doneAt:null});
const est={_dataVer:6,onboarded:true,tourSeen:true,fx:.92,monthStartNet:1000,history:[],accounts:[{id:"c1",ent:"sabadell",name:"Cuenta",value:3000,role:"diario",spendFrom:true}],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],expenses:[],shared:[],budget:1000,goals:[meta("v",150),meta("o",120)],settings:{autoPrices:false,theme:"green",globito:true,reservaRules:[{id:"r-x",goalId:"v",kind:"fixed",value:50,name:"Reserva"}]},reservaLog:[]};
// el `set` de verdad de la app, cogido del arbol de React
const actua=(m,op)=>m.pg.evaluate(({op})=>{ const r=document.getElementById("root"),k=Object.keys(r).find(x=>x.startsWith("__reactContainer")); let f=null; const pila=[r[k].stateNode.current];
  while(pila.length&&!f){ const n=pila.pop(); if(!n)continue; const p=n.memoizedProps; if(p&&typeof p.set==="function"&&p.state&&p.state.goals)f=p.set; if(n.sibling)pila.push(n.sibling); if(n.child)pila.push(n.child); }
  if(!f)throw new Error("sin set");
  if(op.asi)f(s=>applyReserva(s,{date:new Date().toISOString(),amount:1000,merchant:"Ingreso inventado"},[{ruleId:"r-x",goalId:"v",name:"Reserva",amount:op.asi}],null));
  if(op.suma)f(s=>Object.assign({},s,{goals:s.goals.map(g=>g.id==="v"?Object.assign({},g,{saved:Math.round((g.saved+op.suma)*100)/100}):g)}));
  if(op.edita)f(s=>Object.assign({},s,{goals:s.goals.map(g=>{ if(g.id!=="v")return g; const r=goalEditResult(g,Object.assign(goalEditDraft(g),op.edita),s); if(!r.item)throw new Error("editar "+r.error); return r.item; })})); },{op});
const ve=(m)=>m.estado().then(e=>{const g=(e.goals||[]).find(x=>x.id==="v");return g?g.saved+"/"+g.target:"SIN META";});
async function caso(nom,a,b,opB,orden,previo){
  const sv=N.nube({}); const A=await N.telefono(sv,a,{disco:{micartera_v3:JSON.stringify(est)},vistaVer:N.NUM[a]}); await A.abre(); const d=await A.pg.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
  const B=await N.telefono(sv,b,{disco:Object.assign(d,{_audSeed:"1"}),vistaVer:N.NUM[b]}); await B.abre();
  if(previo){ await actua(A,{suma:5}); await A.quieta(3000); B.red=false; await actua(B,{edita:opB}); await B.pg.waitForTimeout(900); B.red=true; await B.abre(); A.red=false; await actua(A,{suma:20}); await A.pg.waitForTimeout(900); A.red=true; await A.abre(); }
  else { A.red=B.red=false; await actua(A,{asi:50}); await actua(B,{edita:opB}); await A.pg.waitForTimeout(1200);
    const [p,q]=orden==="A"?[A,B]:[B,A]; p.red=true; await p.abre(); q.red=true; await q.abre(); }
  await A.abre(); await B.abre(); await A.abre();
  const r=[nom.padEnd(10),(a+"/"+b).padEnd(9),"primero "+orden,"A="+await ve(A),"B="+await ve(B),"errores "+(A.errores.length+B.errores.length),(A.inquieta||0)+(B.inquieta||0)?"INQUIETA":""].join("  "); console.log(r); if(A.errores.length+B.errores.length)console.log(A.errores[0]||B.errores[0]);
  await A.cx.close(); await B.cx.close(); }
const cola=[]; const P=[["330","330"],["330","BETA"],["BETA","330"],["14","BETA"],["BETA","14"],["14","14"],["330","377"],["377","330"],["BETA","BETA"]];
for(const [a,b] of P)cola.push(["objetivo+",a,b,{target:900},"-",true]);
for(const [n,op] of [["fila 10",{target:900}],["fila 11",{saved:80}],["fila 12",{saved:10}]])for(const [a,b] of P)for(const o of ["A","B"])cola.push([n,a,b,op,o,false]);
const [nT,deT]=(process.env.NAV_TROZO||"1/1").split("/").map(Number), total=cola.length; { const mia=cola.filter((_,i)=>i%deT===nT-1); cola.length=0; cola.push(...mia); } console.log("TROZO "+nT+"/"+deT+": "+cola.length+" de "+total+" casos");
await Promise.all([0,1,2].map(async()=>{ while(cola.length){ const c=cola.shift(); try{ await caso(...c); }catch(e){ console.log("ROTO",c.join(" "),String(e).slice(0,300)); } } }));
await N.cierra();
console.log("FIN DEL TROZO");
