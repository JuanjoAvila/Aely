#!/usr/bin/env node
/* i305 (18/12/2026): «DUPLICA GASTOS», lo vio su pareja. El aviso dice «MERCADONA» y el banco trae la
   misma compra como «Mercadona Avda Diagonal»: contaba dos veces. Casan una sola vez; y los
   guardianes, porque esconder un gasto real es peor que verlo repetido. Datos inventados. */
import {withOwnerStorage} from "./helpers/owner-storage-fixture.mjs";
import assert from "node:assert/strict";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";
const c=withOwnerStorage(loadPureLogicFromFile());
const NOW=Date.parse("2026-10-13T12:00:00Z");
c.Date=class extends Date{constructor(...a){super(...(a.length?a:[NOW]));}static now(){return NOW;}};
console.log("gemelo-nombre-parecido-305");
const ENT="trade_republic", ASPSP="Trade Republic";
const state=expenses=>({accounts:[{id:"x",ent:ENT,role:"diario",spendFrom:true,value:1000}],settings:{expenseBanks:[ENT]},expenses,gemelos:[],fixed:[],debts:[],oneoffs:[],flows:[]});
function sync(avisos,txs){
  const s=state(avisos);
  const add=c.importObExpenses(s,txs,[{aspsp:ASPSP,syncFrom:"2026-01-01"}])||[];
  const gemelos=c.pushGemelos(s.gemelos,c.gemelosDeImportacion(add,s.expenses));
  return c.reconcileGemelosAutomaticos(Object.assign({},s,{expenses:add.concat(s.expenses),gemelos}));
}
const cents=s=>s.expenses.filter(e=>c.expenseCountsBudget(e,s)).reduce((n,e)=>n+Math.round(e.amount*100),0);
const av=(id,merchant,amount,date="2026-10-10T08:00:00Z",source="macrodroid")=>({id,date,amount,merchant,category:"super",source,ent:ENT});
const tx=(merchant,amount,date="2026-10-10")=>({date,amount,merchant,ent:ENT,status:"BOOK"});
let n=0; const caso=(nombre,f)=>{f();n++;console.log("  ok",nombre);};

caso("Mercadona: aviso + banco con sucursal cuenta una vez", ()=>{
  const s=sync([av("a1","MERCADONA",12.4)],[tx("Mercadona Avda Diagonal",12.4)]);
  assert.equal(cents(s),1240);
  const b=s.expenses.find(e=>e.source==="ob"); assert.equal(b.possibleDupOf,"a1");
});
caso("Wallet, tildes y forma jurídica, a un día", ()=>{
  const s=sync([av("a1","Café Núñez",3.2,"2026-10-09T19:00:00Z","wallet")],[tx("CAFE NUNEZ S.L. GRACIA",3.2)]);
  assert.equal(cents(s),320);
});
caso("dos comercios parecidos (misma primera palabra) son dos compras", ()=>{
  const s=sync([av("a1","BAR PACO",1.5)],[tx("BAR PEPE",1.5)]);
  assert.equal(cents(s),300);
});
caso("dos cafés iguales avisados: con dos candidatos no se casa ninguno", ()=>{
  const s=sync([av("a1","BAR PACO",1.5),av("a2","BAR PACO",1.5,"2026-10-10T09:00:00Z")],[tx("Bar Paco Centro",1.5)]);
  assert.equal(cents(s),450);
});
caso("un ingreso no casa con un gasto del mismo importe", ()=>{
  const s=sync([av("a1","MERCADONA",12.4)],[tx("Mercadona Devolucion",-12.4)]);
  assert.equal(s.expenses.filter(e=>e.possibleDup).length,0);
  assert.equal(s.expenses.length,2);
});
caso("dos cargos iguales del banco y un aviso: solo uno se casa", ()=>{
  const s=sync([av("a1","MERCADONA",12.4)],[tx("Mercadona Avda Diagonal",12.4),tx("Mercadona Avda Diagonal",12.4)]);
  assert.equal(cents(s),2480);
});
caso("dos cargos del banco sin aviso: ninguno se esconde", ()=>{
  const s=sync([],[tx("Mercadona Avda Diagonal",12.4),tx("Mercadona Avda Diagonal",12.4)]);
  assert.equal(cents(s),2480);
});
caso("a tres días ya no es la misma compra", ()=>{
  const s=sync([av("a1","MERCADONA",12.4,"2026-10-07T08:00:00Z")],[tx("Mercadona Avda Diagonal",12.4)]);
  assert.equal(cents(s),2480);
});
caso("un céntimo de diferencia no casa", ()=>{
  const s=sync([av("a1","MERCADONA",12.41)],[tx("Mercadona Avda Diagonal",12.4)]);
  assert.equal(cents(s),2481);
});
caso("comercioParecido", ()=>{
  assert.ok(c.comercioParecido("MERCADONA","Mercadona Avda Diagonal"));
  assert.ok(!c.comercioParecido("EL","El Corte Ingles"));
  assert.ok(!c.comercioParecido("BAR PACO","BAR PEPE"));
  assert.ok(!c.comercioParecido("Avda Mercadona","Mercadona"));
});
console.log("gemelo-nombre-parecido-305:",n,"casos OK");
