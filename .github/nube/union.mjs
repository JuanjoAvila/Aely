// Ida y vuelta entre la 335 (V) y la rama (N) con el bloque REAL de la descarga (syncFromCloud) de cada una. Datos inventados.
process.env.TZ="Europe/Madrid"; import fs from "node:fs"; import assert from "node:assert/strict"; import {pathToFileURL} from "node:url";
const [,,RV,RN]=process.argv, T=Date.parse("2026-11-28T11:00:00Z"), J=x=>JSON.parse(JSON.stringify(x));
const {loadPureLogic}=await import(pathToFileURL(RN+"/scripts/load-pure-logic.mjs"));
const carga=R=>{const lee=f=>fs.readFileSync(R+"/"+f,"utf8").replace(/\r\n/g,"\n");const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));c.Date=class extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}};
 const m=lee("src/modules/11-app-main.js").match(/const localDeDu=[^\n]*\n\s*const sameOwner=![^\n]*\n\s*const preferenceDeleted=[\s\S]*?if\(gem!==baseObj\.gemelos\) baseObj\.gemelos=gem;/); assert.ok(m);
 const f=new Function("prev","cloudState","freshLogin","mergeExpenses","fusionarGemelos","opts","u","cloudPack","goalSyncPull","goalSyncCopy","despensaJunta","expenseDeletedSet","planSyncPull","estadoSyncPull","du","mcSinBase","mcEncimaDeDatos",m[0]+"\nreturn baseObj;");
 // Baja la nube sobre lo suyo (con las filas de cada uno unidas por la función de la app) y sube lo que queda.
 c.baja=(prev,nube)=>{const s=f(J(prev),J(nube),false,(p,n)=>({list:p}),c.fusionarGemelos,{},"du",{updated_at:"2026-11-16T10:59:00Z"},c.goalSyncPull,c.goalSyncCopy,c.despensaJunta,c.expenseDeletedSet,c.planSyncPull,c.estadoSyncPull,"du",c.mcSinBase,c.mcEncimaDeDatos);
  s.expenses=prev.expenses; const r=c.reconcileGemelosAutomaticos(s); return r;};
 c.sube=s=>J(Object.assign({},c.slimForCloud(s),{_savedAt:(s._savedAt||0)+1})); return c;};
const V=carga(RV),N=carga(RN);
const FILA={id:"b",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"Empresa Ejemplo SA",category:"otros",ent:"sabadell",source:"ob",extId:"paid-1"};
const base=([n,k],acc)=>{let s=Object.assign(J(N.buildEmpty()),{_historyOwner:"du",_savedAt:1000,onboarded:true,budget:1200,accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true}],
  fixed:[{id:"r1",name:n,amount:50,day:26,freq:"mes",account:"sabadell",category:k}],
  expenses:[{id:"n1",date:"2026-11-24T10:00:00.000Z",amount:-1500,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob",extId:"n1"},{id:"g1",date:"2026-11-25T10:00:00.000Z",amount:60,merchant:"Super Ejemplo",category:"super",ent:"sabadell",source:"ob",extId:"g1"},
   {id:"a",date:"2026-11-28T10:00:00.000Z",amount:50,merchant:n,category:k,ent:"sabadell",source:"manual"}]});
 s.settings=Object.assign({},s.settings,{expenseBanks:["sabadell"],budgetCycle:true});
 s.bankTx=[{ent:"sabadell",...(acc?{acc}:{}),id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}];
 return N.reconcileFixedPaymentProofs(s,2026,11,28);};
const dice=(c,s,mas,borra)=>{const b={...FILA,...mas,possibleDup:true,possibleDupOf:"a"};
 return borra?{...s,gemelos:c.pushGemelos(s.gemelos,[c.bankDeletionLink(b)]),deleted:(s.deleted||[]).concat(c.expenseDeletionKey(b))}:c.resolvePossibleDup({...s,expenses:s.expenses.concat([b])},"b",true);};
const g=(c,s)=>Math.round(c.planReparto(s,{}).gastado)/100, claves=s=>new Set((s.gemelos||[]).map(x=>[x.avisoId||"",x.aviso,x.banco].join("\u0001")));
const une=(c,rec,acc,ma,mb,bo)=>{const s0=base(rec,acc);let A=dice(c,s0,ma,bo),B=dice(c,s0,mb,bo),r=[g(c,A),g(c,B)];
 const f=(x,y)=>{let a=c.baja(J(x),c.sube(y));for(let i=0;i<2;i++)a=c.baja(a,c.sube(y));return g(c,a);};return r.concat(f(A,B),f(B,A),(()=>{const n=c.sube(c.baja(J(A),c.sube(B)));return g(c,c.baja(J(s0),n));})());};
const cu={peor:0,igual:0,mejor:0};
for(const rec of [["Comunidad","vivienda"],["Luz","luz"]]) for(const acc of ["ES1",""]) for(const [caso,ma,mb,bo] of [["unidos a cuentas distintas, misma referencia",{obAcc:"ES1"},{obAcc:"ES2"}],["unidos a referencias distintas",{obAcc:"ES1"},{obAcc:"ES1",extId:"paid-2"}],["borrados con referencias distintas",{obAcc:"ES1"},{obAcc:"ES1",extId:"paid-2"},1],["los dos el mismo cargo",{obAcc:"ES1"},{obAcc:"ES1"}]]){
 const v=une(V,rec,acc,ma,mb,bo),n=une(N,rec,acc,ma,mb,bo),debe=caso.startsWith("los dos")&&acc?60:v[2],r=n[2]!==n[3]||n[2]!==n[4]?"MAL":n[2]===v[2]?"igual":n[2]===debe?"mejor":"peor";cu[r]=(cu[r]||0)+1;
 console.log(`| ${rec[0]} | ${acc?"con cuenta":"sin cuenta"} | ${caso} | ${v[2]} / ${v[3]} | ${debe} | ${n[2]} / ${n[3]} / ${n[4]} | ${n[0]} / ${n[1]} | ${r} |`);}
console.log(cu);
