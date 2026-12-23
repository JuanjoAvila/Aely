// Recibo YA cobrado por el banco ese mes: 331, b44a5307a y el arbol de trabajo, contra lo que debe salir.
process.env.TZ="Europe/Madrid"; import fs from "node:fs"; import {pathToFileURL} from "node:url";
const {loadPureLogic}=await import(pathToFileURL(process.argv[3]+"/scripts/load-pure-logic.mjs")); const T=Date.parse("2026-11-28T11:00:00Z");
const carga=R=>{const lee=f=>fs.readFileSync(R+f,"utf8").replace(/\r\n/g,"\n");const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));c.Date=class extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}};return c;};
const J=x=>JSON.parse(JSON.stringify(x)), V=carga(process.argv[2]+"/"),B=V,N=carga(process.argv[3]+"/");
const rec=(name,category)=>({id:"r1",name,amount:50,day:26,freq:"mes",account:"sabadell",...(category?{category}:{})});
const fila=(id,d,amount,merchant,category,mas)=>({id,date:d+"T10:00:00.000Z",amount,merchant,category,ent:"sabadell",source:"ob",extId:id,...mas});
const OTRO="Empresa Ejemplo SA";
const run=(c,cobro,f,x0,guardada)=>{const v=J(c.buildEmpty());
 let s=Object.assign(v,{onboarded:true,budget:1200,settings:Object.assign({},v.settings,{expenseBanks:["sabadell","bbva"],budgetCycle:true}),accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100}],fixed:[J(f)],expenses:[fila("n1","2026-11-24",-1500,"Nómina Empresa SL","ingreso"),fila("g1","2026-11-25",60,"Super Ejemplo","super")]});
 const TXT=/nombre/.test(cobro)?f.name+" Ejemplo SA":OTRO, bk=fila("paid-1","2026-11-26",50,TXT,"otros");
 if(/extracto|prueba|fila|copia|borrada/.test(cobro)&&!/marca/.test(cobro)){ s.bankTx=[{ent:"sabadell",...(/cuenta/.test(cobro)?{acc:"ES1"}:{}),id:"paid-1",date:"2026-11-26",amount:50,merchant:TXT,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}]; s=c.reconcileFixedPaymentProofs(s,2026,11,28); if(!s.fixed[0].paymentProofs) throw Error("sin prueba"); }
 if(/fila/.test(cobro)) s.expenses.push(bk);
 if(/copia/.test(cobro)) s.expenses.push({...bk,possibleDup:true,possibleDupOf:/ajena/.test(cobro)?"z":"a"});
 if(/borrada/.test(cobro)){ const q=/cuenta/.test(cobro)?{...bk,obAcc:"ES1"}:bk; s.deleted=[c.expenseDeletionKey(q)];
  // «Es el mismo» deja el vínculo con su apunte; borrarla desde la ficha, uno sin apunte.
  if(!/sola/.test(cobro)) s.gemelos=/mano|cuenta/.test(cobro)?[c.bankDeletionLink(q)]:[...[0,1].slice(0,c.gemeloCargo?2:1).map(k=>c.gemeloDe({...x0,id:/ajena/.test(cobro)?"z":"a",date:"2026-11-28T10:00:00.000Z",amount:50,merchant:f.name,source:"manual"},bk,!!k))]; }
 if(/marca/.test(cobro)) Object.assign(s.fixed[0],{paidYm:2026*12+11,paidDay:26});
 if(/prueba|nube/.test(cobro)){ const k=J(c.slimForCloud(s)); s=Object.assign({},s,{bankTx:k.bankTx||[],fixed:k.fixed}); }
 const x={id:"a",date:"2026-11-28T10:00:00.000Z",amount:50,merchant:f.name,ent:"sabadell",source:"manual",...x0};
 x.category=guardada||(c.categoriaApuntar?c.categoriaApuntar(s,{concepto:x.merchant,importe:x.amount,banco:x.ent,fecha:x.date.slice(0,10)}).cat:c.sugerenciaApuntar({concepto:x.merchant}).kwCat)||"super";
 s.expenses=s.expenses.concat([x]); const P=c.planReparto(s,{}); return [x.category,P.rec/100,P.gastado/100,P.libre/100,s,x];};
const D={date:"2026-11-26T10:00:00.000Z"},A={date:"2026-11-24T10:00:00.000Z"},C=110,U=60,F=[];
const f=(t,cobro,r,x,g,debe)=>F.push([t,cobro,r,x,g,debe]);
const COB=[["extracto","extracto sin la fila"],["prueba","solo la prueba (nube)"],["fila","con la fila del banco"],["marca","marca del mes, sin prueba"]];
for(const [k,t] of COB){ f("Luz, hoja, día 28; "+t,k,rec("Luz","luz"),{},null,C); f("Comunidad, hoja, día 28; "+t,k,rec("Comunidad","vivienda"),{},null,C); f("Pensión sin categoría, hoja, día 28; "+t,k,rec("Pensión"),{},null,C); }
for(const [n,k] of [["Luz","luz"],["Gas","gas"],["IBI","tasas"]]){ f(n+" ya guardado con «"+k+"», nadie lo ha cobrado","",rec(n,k),D,k,U);
 for(const [q,t] of COB) f(n+" ya guardado con «"+k+"» el 28; "+t,q,rec(n,k),{},k,C);
 f(n+" ya guardado en Súper el 28; solo la prueba","prueba",rec(n,k),{},"super",C); }
for(const [n,k] of [["Comunidad","vivienda"],["Gimnasio","deporte"]]) f(n+" con «"+k+"», día 28; solo la prueba","prueba",rec(n,k),{},k,C);
// La copia de verdad.
for(const [n,k] of [["Luz","luz"],["Comunidad","vivienda"]]){
 f(n+", COPIA: mismo día que el cargo; solo la prueba","prueba",rec(n,k),D,k,U);
 f(n+", COPIA: mismo día; marca sin prueba","marca",rec(n,k),D,k,U);
 f(n+", COPIA: apuntado el 24, cobrado el 26; solo la prueba","prueba",rec(n,k),A,k,U);
 f(n+", COPIA: la app marca la fila del banco como repetida de ella; día 28","copia",rec(n,k),{},k,U);
 f(n+", COPIA: dijo «es el mismo» (fila del banco borrada); día 28","borrada",rec(n,k),{},k,U);
 f(n+", COPIA: lo mismo tras la nube","borrada nube",rec(n,k),{},k,U);
 f(n+", COPIA: borró él la fila del banco; día 28","borrada mano",rec(n,k),{},k,U);
 f(n+", COPIA: la borró él, con cuenta en la clave, tras la nube","borrada cuenta nube",rec(n,k),{},k,U);
 f(n+", COPIA: «es el mismo» y luego solo la marca sin prueba","borrada marca",rec(n,k),{},k,U);
 f(n+": el «es el mismo» fue con otro apunte; día 28","borrada ajena",rec(n,k),{},k,C);
 f(n+": la fila del banco no está y nadie dijo nada; día 28","borrada sola",rec(n,k),{},k,C);
 f(n+": el cargo del banco (sin su nombre) va marcado como repetido de otro apunte; no se distingue, cuenta; día 28","copia ajena",rec(n,k),{},k,C);
 f(n+", COPIA: el banco la llama por su nombre y va marcada como repetida de ella; día 28","copia nombre",rec(n,k),{},k,U);
 f(n+": el banco la llama por su nombre y es repetida de otro apunte; día 28","copia ajena nombre",rec(n,k),{},k,C);
 f(n+", enlazada por él al recibo; día 28","prueba",rec(n,k),{reciboId:"r1"},k,U);
 f(n+", tocada Ocio, mismo día; solo la prueba","prueba",rec(n,k),D,"ocio",C);
}
let mal=[0,0,0]; console.log("| Caso | Debe | 331 | b44a5307a | Nueva |\n|---|---|---|---|---|");
for(const [t,cobro,r,x,g,debe] of F){ const [v,b,n]=[V,B,N].map((c,i)=>{const z=run(c,cobro,r,x,g);if(z[2]!==debe||z[3]!==1450-z[2]&&!/marca/.test(cobro))mal[i]++;return z;}); console.log(`| ${t} | ${debe} | ${[v,b,n].map(z=>z[0]+" "+z[1]+"/"+z[2]+"/"+z[3]).join(" | ")} |`);}
console.log("casos",F.length,"mal 331/b44/nueva:",mal.join("/"));
