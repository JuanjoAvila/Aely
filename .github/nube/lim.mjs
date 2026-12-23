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

const pon=(t,f)=>{ for(const rec of RECS){ const r=[V,N].map(c=>f(c,rec)); console.log([t,rec[0]].join(" | "),"| publicada",JSON.stringify(r[0]),"| nueva",JSON.stringify(r[1])); } };
const con=(c,rec,como,acc,mas,k=0)=>({...base(c,rec,como,acc),gemelos:viejos(k)}), mete=(s,...f)=>({...s,expenses:s.expenses.concat(f)});
const B1=FILA, B2={...FILA,obAcc:"ES2"}, B3={...FILA,extId:"otra"};
// 1. Solo la marca del mes, sin prueba, y «es el mismo».
pon("marca del mes + es el mismo",(c,r)=>gas(c,dice(c,marca(mete(con(c,r,"marca",""),nota(r)),{...B1,obAcc:"ES1"},"a"),"b",true)));
// 2. Dos cargos con la misma referencia, uno guardado sin signo (registro viejo).
for(const [q,mas] of [["los dos con signo",{}],["borrado sin signo",{bankRefSign:undefined,bankRefV:undefined}]]) for(const s0 of [50,-50]) pon("misma referencia, "+q+", borrado de "+s0,(c,r)=>{ let s=mete(con(c,r,"nube","ES1"),nota(r)); const l=J({...c.bankDeletionLink({...B1,amount:s0}),...mas}); return gas(c,viaja(c,{...s,gemelos:c.pushGemelos([],[l])})); });
// 3. Dos móviles confirman cargos de cuentas distintas: antes de unir y unidos en los dos órdenes.
pon("dos móviles, cuentas distintas [A, B, A+B, B+A]",(c,r)=>{ const uno=b=>dice(c,marca(mete(con(c,r,"nube","ES1"),nota(r)),b,"a"),"b",true), A=uno(B1),B=uno(B2), u=(p,q)=>viaja(c,{...p,gemelos:J(c.fusionarGemelos(J(p.gemelos),J(q.gemelos)))}); return [A,B,u(A,B),u(B,A)].map(s=>gas(c,viaja(c,s))); });
// 4. Prueba sin cuenta y dos cargos iguales en el extracto.
pon("prueba sin cuenta y dos cargos iguales [con extracto, sin él]",(c,r)=>{ let s=base(c,r,"extracto",""); s={...s,bankTx:s.bankTx.concat([{...s.bankTx[0],id:"paid-2"}])}; s=dice(c,marca(mete(s,nota(r)),{...B1,obAcc:undefined},"a"),"b",true); return [gas(c,s),gas(c,viaja(c,s))]; });
// 5. Fila marcada que bajó de la nube y sin vínculo en el registro (anterior a octubre, o recortado).
pon("fila marcada sin vínculo [importó, bajó]",(c,r)=>{ const s={...marca(mete(con(c,r,"nube","ES1"),nota(r)),B1,"a"),gemelos:[]}; return [s,{...s,expenses:s.expenses.map(e=>e.id==="b"?{...e,possibleDupOf:undefined}:e)}].map(x=>gas(c,x)); });
// 6. Lista que baja de 499 con dos borrados contradichos: antes, al bajar y al volver a unir.
pon("dos borrados contradichos [499 viejos, quedan 398, tras unir de nuevo]",(c,r)=>{ const l=b=>c.bankDeletionLink(b), s=mete(con(c,r,"nube","ES1"),nota(r)); let g=J(c.fusionarGemelos(J(c.pushGemelos(viejos(499),[l(B1)])),[l(B3)])); const h=g.slice(100); return [g,h,J(c.fusionarGemelos(h,[l(B3)]))].map(x=>gas(c,viaja(c,{...s,gemelos:x}))); });
// 7. Más de 500 vínculos: qué conserva cada una al añadir una decisión.
for(const k of [498,499,500,501]) pon("de "+k+" antiguos quedan",(c,r)=>{ const s=dice(c,marca(mete(con(c,r,"nube","ES1",0,k),nota(r)),B1,"a"),"b",true); return s.gemelos.filter(g=>/^h/.test(g.avisoId||"")).length; });
