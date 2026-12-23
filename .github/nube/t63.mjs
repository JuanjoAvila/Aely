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
const viejas=fs.readFileSync(new URL("tabla63.mjs",import.meta.url),"utf8").split(/\r?\n/).filter(l=>/^\| (Luz|Comunidad|IBI) \| (extracto|nube|marca) \|/.test(l)).slice(0,63).map(l=>l.split("|").map(x=>x.trim()));
const Q={"nadie unió nada":["nada",{}],"borró ESE cargo":["borrado",{}],"borró un cargo de OTRO banco":["borrado",{ent:"bbva",obAcc:"ES9",extId:"otra"}],"unido a un cargo de otro banco":["U",{ent:"bbva",obAcc:"ES9",extId:"otra"}],"unido a la 2.a fila igual, con su referencia":["U",{obOrd:2}],"unido a ese cargo, renombrado":["U",{merchant:"Otro nombre",obName:FILA.merchant}],"borró otra fila del mismo banco, otra referencia":["borrado",{extId:"otra"}]};
const K={Luz:"luz",Comunidad:"vivienda",IBI:"tasas"}; const C={}; let out=[];
for(const f of viejas){const [via,mas]=Q[f[3]], go=c=>run(c,[f[1],K[f[1]]],f[2],1,via==="U"?"confirmado":via,mas,"28",0,c); const v=go(V),n=go(N),d=+f[4],q=n===v?"igual":n===d?"mejor":v===d?"PEOR":"otro"; const e=q+(n===d?", da lo que debe":", no da lo que debe"); C[e]=(C[e]||0)+1; out.push(`| ${f[1]} | ${f[2]} | ${f[3]} | ${d} | ${v} | ${n} | ${q} |`); }
console.log(viejas.length,JSON.stringify(C)); console.log(out.join("\n"));
