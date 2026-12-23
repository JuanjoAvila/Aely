// Batería C1-C4 y C7 (por-que-chatin-dice-no.md): publicada (V) contra la rama (N). Datos inventados. node bat.mjs <pub> <rama> <c1|c2|c3|c4|c7> [n]
process.env.TZ="Europe/Madrid"; import fs from "node:fs"; import assert from "node:assert/strict"; import {pathToFileURL} from "node:url";
const [,,RV,RN,modo,arg]=process.argv, T=Date.parse("2026-11-28T11:00:00Z"), J=x=>JSON.parse(JSON.stringify(x));
const {loadPureLogic}=await import(pathToFileURL(RN+"/scripts/load-pure-logic.mjs"));
const carga=(R,nom)=>{const lee=f=>fs.readFileSync(R+"/"+f,"utf8").replace(/\r\n/g,"\n");const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));c.nom=nom;c.Date=class extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}};
 const m=lee("src/modules/11-app-main.js").match(/const localDeDu=[^\n]*\n\s*const sameOwner=![^\n]*\n\s*const preferenceDeleted=[\s\S]*?if\(gem!==baseObj\.gemelos\) baseObj\.gemelos=gem;/); assert.ok(m);
 const f=new Function("prev","cloudState","freshLogin","mergeExpenses","fusionarGemelos","opts","u","cloudPack","goalSyncPull","goalSyncCopy","despensaJunta","expenseDeletedSet","planSyncPull","estadoSyncPull","du","mcSinBase","mcEncimaDeDatos",m[0]+"\nreturn baseObj;");
 const lap=(a,b,o)=>a.deleted||b.deleted?Object.assign(o,c.lapidasUnion(a,b)):o; // como 11-app-main, unas líneas después del bloque
 // Bloque REAL de la descarga, con la mezcla real de filas.
 c.baja=(prev,nube)=>c.reconcileGemelosAutomaticos(lap(prev,nube,f(J(prev),J(nube),false,(p,n,del)=>c.mergeExpensesFromCloud(p||[],n||[],T,del),c.fusionarGemelos,{},"du",{updated_at:"2026-11-16T10:59:00Z"},c.goalSyncPull,c.goalSyncCopy,c.despensaJunta,c.expenseDeletedSet,c.planSyncPull,c.estadoSyncPull,"du",c.mcSinBase,c.mcEncimaDeDatos)));
 c.sube=(s,filas)=>J(Object.assign({},c.slimForCloud(s),{expenses:filas,_savedAt:(s._savedAt||0)+1})); return c;};
const V=carga(RV,"V"),N=carga(RN,"N"),Y=2026*12+11;
const FILA={id:"b",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"Empresa Ejemplo SA",category:"otros",ent:"sabadell",obAcc:"ES1",source:"ob",extId:"paid-1"};
const RECS=[["Comunidad","vivienda"],["Gimnasio","deporte"],["Luz","luz"],["IBI","tasas"]];
const base=(c,[n,k],como,acc)=>{const v=J(c.buildEmpty());let s=Object.assign(v,{_historyOwner:"du",_savedAt:1000,onboarded:true,budget:1200,settings:Object.assign({},v.settings,{expenseBanks:["sabadell","bbva"],budgetCycle:true}),accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100}],
  fixed:[{id:"r1",name:n,amount:50,day:26,freq:"mes",account:"sabadell",category:k,...(como==="marca"?{paidYm:Y,paidDay:26}:{})}],
  expenses:[{id:"n1",date:"2026-11-24T10:00:00.000Z",amount:-1500,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob",extId:"n1"},{id:"g1",date:"2026-11-25T10:00:00.000Z",amount:60,merchant:"Super Ejemplo",category:"super",ent:"sabadell",source:"ob",extId:"g1"}]});
 if(como==="marca") return s;
 s.bankTx=[{ent:"sabadell",...(acc?{acc}:{}),id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}];
 s=c.reconcileFixedPaymentProofs(s,2026,11,28);if(!s.fixed[0].paymentProofs) throw Error("sin prueba"); return s;};
// Lo que viaja: sin extracto del banco.
const viaja=(c,s)=>{const k=J(c.slimForCloud(s));return Object.assign({},s,{bankTx:k.bankTx||[],fixed:k.fixed,gemelos:k.gemelos||[]});};
const gas=(c,s)=>Math.round(c.planReparto(s,{}).gastado)/100;
const cuenta=(c,s)=>s.expenses.filter(e=>e.amount>0&&c.expenseCountsBudget(e,s)).map(e=>e.id).sort();
const nota=(rec,mas)=>({id:"a",date:"2026-11-28T10:00:00.000Z",amount:50,merchant:rec[0],category:rec[1],ent:"sabadell",source:"manual",...mas});
const dia=d=>"2026-11-"+String(d).padStart(2,"0")+"T10:00:00.000Z";
// Como la importación: la fila marcada y su vínculo en el registro (`gemelosDeImportacion`, igual en las dos versiones).
// La fila tal como vuelve de la nube: por las funciones reales de cada versión.
const fila=(c,e)=>(c.expenseFromRow({id:e.id,fecha:e.date,comercio:e.merchant,importe:e.amount,cat:e.category,source:c.expenseSourceForCloud(e),nota:e.note,ob_name:e.obName}));
const marca=(s,fila,de)=>{const f={...fila,possibleDup:true,possibleDupOf:de};return {...s,expenses:s.expenses.concat([f]),gemelos:N.pushGemelos(s.gemelos,V.gemelosDeImportacion([f],s.expenses))};};
const borra=(c,s,fila)=>{ const t={...s,expenses:s.expenses.filter(e=>e.id!==fila.id),gemelos:c.pushGemelos(s.gemelos,[c.bankDeletionLink(fila)])}; return {...t,...c.lapidaPon(t,c.expenseDeletionKey(fila))}; };
const dice=(c,s,id,si)=>{ const e=s.expenses.find(x=>x.id===id); if(!e||!e.possibleDup) return s; const r=c.resolvePossibleDup(s,id,si); return si?{...r,...c.lapidaPon(r,c.expenseDeletionKey(e))}:r; };
const viejos=k=>Array.from({length:k},(_,i)=>({avisoId:"h"+i,aviso:"2025-01-01|1|Aviso|h"+i,banco:"2025-01-01|1|Banco"+i}));
let casos=0,peor=0; const PASO=+(process.env.PASO||1); let celda=0; const salta=()=>celda++%PASO!==0;
const res={}, apunta=(q,ej)=>{ (res[q]=res[q]||{n:0,ej}).n++; };
const fin=()=>{ for(const [q,v] of Object.entries(res).sort()) console.log(v.n,q,v.ej?"| p. ej. "+v.ej:""); console.log(modo,"casos",casos,"peor",peor); process.exit(peor?1:0); };

const rec=RECS[1];
for(const acc of ["","ES1"]) for(const k of [0,495,496,497,498,499,500]) for(const [q,otro] of [["nada mas",null],["otro separado, bbva",{ent:"bbva",obAcc:"ES9",extId:"r1"}],["otro separado, sabadell",{obAcc:"ES2",extId:"r1"}]]) for(const mer of ["Otra tienda",rec[0]]) {
 const r=[V,N].map(c=>{ let s={...base(c,rec,"nube",acc),gemelos:viejos(k)}; s={...s,expenses:s.expenses.concat([nota(rec,{id:"a0",date:dia(28)})])}; s=dice(c,marca(s,{...FILA,id:"b0"},"a0"),"b0",true); if(otro){ s={...s,expenses:s.expenses.concat([nota(rec,{id:"a1",merchant:mer,date:dia(28)})])}; s=dice(c,marca(s,{...FILA,id:"b1",...otro},"a1"),"b1",false); } s=viaja(c,s); return [cuenta(c,s),s.gemelos.filter(g=>!/^h/.test(g.avisoId||"")),s.gemelos.length]; });
 if(r[0][0].includes("a0")!==r[1][0].includes("a0")) console.log(acc,k,q,mer,r.map(x=>x[0].join()+" "+x[2]).join(" -> "),JSON.stringify(r[1][1]).slice(0,900)); }
