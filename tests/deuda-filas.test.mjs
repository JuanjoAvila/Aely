/* El pago de cada cuota sale solo de los gastos de SU deuda, y se pregunta varias veces por pintado: no puede recorrer
   el histórico entero cada vez (23/12/2026). Es dinero: se compara con la cuenta de antes, fila a fila y en su orden. */
import assert from "node:assert/strict";
import fs from "node:fs";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";

const html=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8").replace(/\r\n/g,"\n");
const antes=html.replace("var filas=debtFilas(s,d.id);","var filas=s.expenses||[];");
assert.notEqual(antes,html,"no encuentro la búsqueda por deuda");
const nuevo=loadPureLogic(html), viejo=loadPureLogic(antes);
const Y=2026,M=11,HOY=28, f=(m,d)=>"2026-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0");
let semilla=7; const az=n=>{ semilla=(semilla*69621)%2147483647; return Math.floor(semilla/64)%n; }
const uno=l=>l[az(l.length)];
function estado(n=60){
  const debts=[1,2,3].map(i=>({id:"d"+i,name:"Prestamo "+i,monthly:uno([60,660,660]),value:4000,account:"sabadell",day:1+az(28),asOf:Y*12+M-3}));
  if(!az(6)) debts.push(Object.assign({},debts[0]));   // id repetido: no se sabe de cuál es
  const expenses=[];
  for(let i=0;i<n;i++){
    const d=uno(debts), am=uno(d.monthly>300?[195,465,100,d.monthly]:[d.monthly,20,40,d.monthly+1.2]);
    expenses.push({id:"e"+i,merchant:uno(["Prestamo 1","Financiera","Super"]),amount:am,date:f(uno([10,11,11,11,12]),1+az(28)),ent:uno(["sabadell","sabadell","caixa"]),
      category:uno(["deudas","deudas","deudas","otros"]),source:uno(["ob","ob","macrodroid","manual"]),debtId:uno([d.id,d.id,"otra",undefined,null]),
      debtManual:!az(4)||undefined,possibleDup:!az(12)||undefined,status:uno([undefined,"BOOK","PDNG"])});
  }
  if(!az(3)){ const x=expenses[az(n)]; expenses.push(Object.assign({},x,{id:"g"+x.id,autoGemelo:x.id,possibleDup:true,source:"ob",debtId:undefined,status:"BOOK"})); }
  return {debts,expenses,fixed:[],flows:[],oneoffs:[],accounts:[{id:"sb",ent:"sabadell",value:800,role:"fijos"}],bankTx:[],deleted:[]};
}
let pagadas=0,parciales=0,total=0;
for(let n=0;n<600;n++){
  const s=estado(uno([4,8,15,60]));
  s.debts.concat([{id:undefined,name:"sin id",monthly:60,value:100,day:3}]).forEach(d=>[10,11,12].forEach(m=>{
    const a=viejo.debtPaymentState(s,d,Y,m,HOY), b=nuevo.debtPaymentState(s,d,Y,m,HOY);
    assert.equal(JSON.stringify(b),JSON.stringify(a),"cambia el pago de "+d.id+" en "+m);
    total++; if(a.expense) pagadas++; if(a.parcial) parciales++;
  }));
}
assert.ok(pagadas>200&&parciales>100,"los casos no pagan ni a trozos: no probarían nada ("+pagadas+", "+parciales+")");
/* Y el coste: cien preguntas sobre el mismo histórico miran cada gasto ajeno una vez, no cien. */
const s=estado(); let miradas=0;
for(let i=0;i<2000;i++) s.expenses.push(Object.defineProperty({id:"x"+i,amount:5,date:f(11,3),category:"super",source:"ob",ent:"caixa"},"debtId",{enumerable:true,get(){ miradas++; return undefined; }}));
for(let i=0;i<100;i++) nuevo.debtPaymentState(s,s.debts[i%3],Y,M,HOY);
assert.ok(miradas<=2000*2,"cien preguntas miran "+miradas+" veces los 2.000 gastos que no son de ninguna deuda");
console.log("deuda-filas OK · "+total+" cuotas iguales ("+pagadas+" pagadas, "+parciales+" a trozos)");
