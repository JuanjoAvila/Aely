// Matriz: publicada (V) contra la rama (N). Peor = la publicada acertaba y la rama no. Datos inventados.
process.env.TZ="Europe/Madrid"; import fs from "node:fs"; import {pathToFileURL} from "node:url";
const [,,RV,RN,ver]=process.argv, T=Date.parse("2026-11-28T11:00:00Z");
const {loadPureLogic}=await import(pathToFileURL(RN+"/scripts/load-pure-logic.mjs"));
const carga=R=>{const lee=f=>fs.readFileSync(R+"/"+f,"utf8").replace(/\r\n/g,"\n");const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));c.Date=class extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}};return c;};
const V=carga(RV),N=carga(RN),J=x=>JSON.parse(JSON.stringify(x)),Y=2026*12+11;
const FILA={id:"b",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"Empresa Ejemplo SA",category:"otros",ent:"sabadell",obAcc:"ES1",source:"ob",extId:"paid-1"};
// caso, cambios de la fila, lo que debe dar: 60 si es ese cobro, 110 si es otro cargo.
const CASOS=[["ese cargo",{},60],["otro banco",{ent:"bbva",obAcc:"ES9",extId:"otra"},110],["otro banco, misma ref",{ent:"bbva",obAcc:"ES9"},110],["otra cuenta y ref",{obAcc:"ES2",extId:"otra"},110],["otra cuenta, su ref",{obAcc:"ES2"},110],["otra ref",{extId:"otra"},110],
 ["sin cuenta",{obAcc:undefined},60],["sin ref",{extId:undefined},60],["sin ref ni cuenta",{extId:undefined,obAcc:undefined},60],["2a fila igual, su ref",{obOrd:2},60],["2a fila, otra ref",{obOrd:2,extId:"otra"},110],["2a fila sin ref",{obOrd:2,extId:undefined},110],
 ["renombrada",{merchant:"Otro nombre",obName:FILA.merchant},60],["renombrada sin ref",{merchant:"Otro nombre",obName:FILA.merchant,extId:undefined},60],["devolucion",{amount:-50},110],["otro importe",{amount:49},110],["otro mes",{date:"2026-10-26T10:00:00.000Z"},110],["pendiente del 25",{date:"2026-11-25T10:00:00.000Z",extId:"pend",obPending:true},60]];
const base=(c,[n,k],como,acc)=>{const v=J(c.buildEmpty());let s=Object.assign(v,{onboarded:true,budget:1200,settings:Object.assign({},v.settings,{expenseBanks:["sabadell","bbva"],budgetCycle:true}),accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100}],
  fixed:[{id:"r1",name:n,amount:50,day:26,freq:"mes",account:"sabadell",category:k,...(como==="marca"?{paidYm:Y,paidDay:26}:{})}],
  expenses:[{id:"n1",date:"2026-11-24T10:00:00.000Z",amount:-1500,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob",extId:"n1"},{id:"g1",date:"2026-11-25T10:00:00.000Z",amount:60,merchant:"Super Ejemplo",category:"super",ent:"sabadell",source:"ob",extId:"g1"}]});
 if(como==="marca") return s;
 s.bankTx=[{ent:"sabadell",...(acc?{acc:"ES1"}:{}),id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}];
 s=c.reconcileFixedPaymentProofs(s,2026,11,28);if(!s.fixed[0].paymentProofs) throw Error("sin prueba"); return s;};
const nube=(c,s)=>{const k=J(c.slimForCloud(s));return Object.assign({},s,{bankTx:k.bankTx||[],fixed:k.fixed,gemelos:k.gemelos||[]});};
const run=(c,rec,como,acc,via,mas,dia,viva,crea)=>{let s=base(c,rec,como,acc);const a={id:"a",date:"2026-11-"+dia+"T10:00:00.000Z",amount:50,merchant:rec[0],category:rec[1],ent:"sabadell",source:"manual"},b={...FILA,...mas};
 s={...s,expenses:s.expenses.concat([a],viva?[{...FILA,id:"viva"}]:[])};
 if(via==="borrado") s={...s,gemelos:crea.pushGemelos([],[crea.bankDeletionLink(b)])};
 if(via==="marcado"||via==="confirmado") s={...s,expenses:s.expenses.concat([{...b,possibleDup:true,possibleDupOf:"a"}])};
 if(via==="confirmado") s=crea.resolvePossibleDup(s,"b",true);
 if(como!=="extracto") s=nube(c,s);
 return Math.round(c.planReparto(s,{}).gastado)/100;};
const cuenta={},filas=[];
for(const rec of [["Comunidad","vivienda"],["Gimnasio","deporte"],["Luz","luz"],["IBI","tasas"]]) for(const como of ["extracto","nube","marca"]) for(const acc of como==="marca"?[0]:[1,0]) for(const viva of [0,1]) for(const dia of ["24","26","28"]) for(const via of ["marcado","confirmado","borrado"]) for(const [caso,mas,debe0] of CASOS) for(const crea of ["propia","de la 334"]){
 // Borrar no confirma: lo apuntado antes del cobro con su nombre es el recibo, borre lo que borre (regla de siempre).
 // Con su propia fila del banco viva en la lista, lo unido es otro cargo: el apunte cuenta (en la marca, la viva ya suma aparte).
 const debe=via==="borrado"?(dia<27?60:caso==="pendiente del 25"?110:debe0):debe0, v=run(V,rec,como,acc,via,mas,dia,viva,V), n=run(N,rec,como,acc,via,mas,dia,viva,crea==="propia"?N:V);
 const que=viva?"viva":v===debe&&n!==debe?(n>v?"PEOR dobla":"PEOR esconde"):v!==debe&&n===debe?"mejor":n===v?"igual":"otro"; const q=viva?(n===v?"viva igual":n>v?"viva sube":"viva baja"):que;
 cuenta[q]=(cuenta[q]||0)+1; filas.push([q,rec[0],como,acc?"con cuenta":"sin cuenta",via,caso,"dia "+dia,crea,"debe "+debe,"334 "+v,"nueva "+n].join(" | "));}
console.log(JSON.stringify(cuenta)); const r=new RegExp(ver||"^PEOR"); filas.filter(f=>r.test(f)).forEach(f=>console.log(f));
