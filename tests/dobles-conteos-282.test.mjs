#!/usr/bin/env node
/**
 * #282 (e754-p6): EL BAR «1801086», 4,50 €. Dos dobles conteos del MISMO pago:
 *  1) cliente: el banco de TR trae la compra con el MISMO nombre que el aviso («1801086») en vez de
 *     «Movimiento». Es la otra mitad del aviso (banco, importe al céntimo, ventana): se casa como gemelo.
 *     Un código distinto o un nombre real distinto siguen sin casarse (lección del 750,50).
 *  2) servidor: con INGEST_NATIVE_TWINS=1, Wallet y TR a la vez dejaban DOS filas (carrera).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
import {fakeDb,post,mod} from "./helpers/ingest-handler-fixture.mjs";

console.log("dobles-conteos-282");
const root=new URL("../",import.meta.url),read=p=>fs.readFileSync(new URL(p,root),"utf8");
const source=JSON.parse(read("src/build-order.json")).map(p=>read("src/modules/"+p)).join("\n");
const client=()=>loadPureLogic("<script>"+source+"</script>");
const E=await mod("supabase/functions/_shared/enablebanking.ts");
const ym01=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid"}).format(new Date()).slice(0,8)+"01";
const now=Math.max(Date.now(),Date.parse(ym01+"T03:00:00Z")),day=new Date(now-3600000).toISOString().slice(0,10);
const tr={fuente:"tr",titulo:"1801086",texto:"Gastaste 4,50 € en 1801086",fecha:String(now-3600000),evento:"ev282_tr"};
const wa={fuente:"wallet",titulo:"1801086",texto:"4,50 € con Trade Republic Visa Card ••9116",fecha:String(now-3600000+800),evento:"ev282_wa"};
const state=(role="diario",expenses=[])=>({accounts:[{id:"tr",ent:"trade_republic",role,spendFrom:true,value:1000}],expenses,settings:{brokersOn:["trade_republic"]},fixed:[],flows:[],debts:[],oneoffs:[],deleted:[],gemelos:[]});
const cents=(c,s)=>Math.round(c.dashboardBudgetStats(s).spent*100);
const feed=(name)=>{
  const tx=E.mapTransaction({booking_date:day,transaction_amount:{amount:"4.50"},credit_debit_indicator:"DBIT",creditor:{name},bank_transaction_code:{description:"Card payment"}});
  return [{aspsp:"Trade Republic",accounts:[{uid:"synthetic",transactions:[tx]}]}];
};
const addBank=(c,s,name)=>{const links=feed(name),add=c.importObExpenses(s,c.flattenBankTx(links),links)||[];return c.reconcileGemelosAutomaticos({...s,expenses:s.expenses.concat(add)},s);};

// 1) cliente
for(const role of ["diario","ambos"]) for(const bankFirst of [false,true]) for(const [nombre,esperado] of [["Movimiento",450],["1801086",450],["1801087",900]]){
  const c=client(),env=fakeDb({nativeTwins:true,uuidIds:true});
  await post(env,tr);await post(env,wa);
  assert.equal(env.rows.length,1);
  let s=state(role);if(bankFirst)s=addBank(c,s,nombre);
  const previous=s,incoming=env.rows.map(c.expenseFromRow);
  s=c.reconcileGemelosAutomaticos({...s,expenses:c.mergeExpensesFromCloud(s.expenses,incoming,Date.now(),{}).list},previous);
  if(!bankFirst)s=addBank(c,s,nombre);
  assert.equal(cents(c,s),esperado,`banco «${nombre}», rol ${role}, ${bankFirst?"banco primero":"aviso primero"}`);
  s=addBank(c,s,nombre);assert.equal(cents(c,s),esperado,`banco «${nombre}» repetido, rol ${role}`);
}
console.log("  ✓ cliente: banco «1801086» = aviso «1801086» → 4,50 €, no 9 € (ambos órdenes, rol diario y ambos); otro código sigue contando");

// 2) servidor: carrera Wallet + TR a la vez
for(const orden of [[wa,tr],[tr,wa]]) for(let i=0;i<5;i++){
  const env=fakeDb({nativeTwins:true,uuidIds:true});
  const rs=await Promise.all(orden.map(b=>post(env,{...b,evento:b.evento+"_"+i})));
  assert.equal(env.rows.length,1,`carrera ${orden[0].fuente} primero (#${i}): ${env.rows.length} filas`);
  assert.equal(env.rows[0].importe,4.5);assert.equal(env.rows[0].comercio,"1801086");
  assert.ok(rs.every(r=>r.status===200||r.status===503),"sin errores raros: "+rs.map(r=>r.status));
}
console.log("  ✓ servidor: Wallet y TR a la vez con INGEST_NATIVE_TWINS=1 → una sola fila de 4,50 €");

// 2b) servidor: el reloj de `created_at` (inicio de la transacción) no es el orden en que se ven las filas.
// Wallet entra, no ve a TR y espera para liberarse; TR (más «antigua» por reloj) entra, ve a Wallet aún
// pendiente y se libera; luego se libera Wallet. Antes: dos filas contando. Ahora: la última en liberarse
// vuelve a mirar y, si ve a la otra ya contando, se retira la posterior.
{
  const base=fakeDb({nativeTwins:true,uuidIds:true});
  const gate=()=>{let r;const p=new Promise(x=>{r=x;});return {p,r};};
  const aEnUpsert=gate(),bEnLiberar=gate(),aHecha=gate();
  const wrap=(hooks)=>({...base.db,from:(name)=>{
    const api=base.db.from(name);if(name!=="expenses")return api;
    let op=null;for(const m of ["upsert","update"]){const o=api[m];api[m]=(...a)=>{op=m;return o.apply(api,a);};}
    const t=api.then;api.then=(res,rej)=>Promise.resolve(op&&hooks[op]?hooks[op]():null).then(()=>t.call(api,res,rej));
    return api;
  }});
  let aUp=false,bUpd=false;
  const envA={...base,db:wrap({upsert:async()=>{if(aUp)return;aUp=true;aEnUpsert.r();await bEnLiberar.p;}})};
  const envB={...base,db:wrap({upsert:async()=>{await aEnUpsert.p;},update:async()=>{if(bUpd)return;bUpd=true;bEnLiberar.r();await aHecha.p;}})};
  const pB=post(envB,{...wa,evento:"ev282_wa_reloj"});
  const rA=await post(envA,{...tr,evento:"ev282_tr_reloj"});aHecha.r();
  const rB=await pB;
  assert.equal(base.rows.length,1,`reloj cruzado: ${base.rows.length} filas (${rA.status}/${rB.status})`);
  assert.equal(base.rows[0].importe,4.5);assert.ok(!String(base.rows[0].source).includes("#dup"),"la que queda cuenta");
}
console.log("  ✓ servidor: con el reloj cruzado (TR «antes» pero vista después) sigue quedando una sola fila");
