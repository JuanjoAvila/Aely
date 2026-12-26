// Regla del saldo negativo (órdenes 367 y 369, 26/12/2026): si TODOS los saldos que manda el banco vienen
// en negativo, la cuenta está en rojo y se enseña. Antes se conservaba el último positivo, «sin actualizar»,
// y Fuvy decía 130 € con −70 € en el banco. Si alguno es 0 o más manda ese (el Revolut de la 4.18.3).
// Datos inventados. Corre también con TZ=UTC.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

let AHORA=0;
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8"), order=JSON.parse(read("src/build-order.json"));
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>read("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };
const json=x=>JSON.parse(JSON.stringify(x)), I1="ES00SINTETICA0001", I2="ES00SINTETICA0002";
const cta=(id,role,value,iban,x)=>Object.assign({id,ent:"bbva",name:"Cuenta "+id,role,spendFrom:role!=="fijos",value,bankIban:iban},x);
const estado=(accounts,x)=>Object.assign({accounts,fixed:[],debts:[],bankTx:[],expenses:[],oneoffs:[],flows:[],deleted:[],investments:[],assets:[],aportaciones:[],
  obAccounts:[],settings:{expenseBanks:["bbva"]},_dynBalAnchored:true,_netoUnaCuenta:true},x);
// `saldos`: por cuenta del banco, [iban, {TIPO: importe}].
const lee=(s,f,saldos)=>{ AHORA=+new Date(f+"T12:00:00"); const at=new Date(AHORA).toISOString();
  return c.applyBankBalances(c.reconcileTR(json(s)),[{aspsp:"BBVA",ok:true,accountPhases:1,accounts:saldos.map(([iban,b])=>({uid:"u"+iban,iban,name:"X"+iban.slice(-1),ok:true,balanceOk:true,balanceAt:at,
    balances:Object.keys(b).map(k=>({type:k,amount:b[k],currency:"EUR"}))}))}]); };
const pinta=(s,i)=>+c.saldoCuentaMostrada(s.accounts[i||0],c.insumosSaldoGasto(s)).toFixed(2);

test("la cuenta de gasto en rojo se ve en rojo, sin «sin actualizar», y vuelve con la nómina",()=>{
  ["ambos","diario"].forEach(rol=>{
    let s=lee(estado([cta("a",rol,130,I1)]),"2026-12-05",[[I1,{ITAV:130}]]).state;
    s=lee(s,"2026-12-10",[[I1,{ITAV:-70,CLBD:-70}]]).state;
    assert.equal(pinta(s),-70); assert.ok(!s.accounts[0].balanceStale); assert.equal(s.accounts[0].balTipo,"ITAV");
    assert.equal(lee(s,"2026-12-10",[[I1,{ITAV:-70,CLBD:-70}]]).changed,false,"leer lo mismo no vuelve a escribir");
    s=lee(s,"2027-01-02",[[I1,{ITAV:-85.5}]]).state; assert.equal(pinta(s),-85.5);
    s=lee(s,"2027-01-10",[[I1,{ITAV:1914.5}]]).state; assert.equal(pinta(s),1914.5);
  });
});
test("DE3 y DE4 · la de recibos y la segunda del mismo banco, en rojo",()=>{
  let s=lee(estado([cta("a","diario",3000,I1),cta("b","fijos",100,I2)]),"2026-12-05",[[I1,{CLBD:3000}],[I2,{CLBD:100}]]).state;
  s=lee(s,"2026-12-12",[[I1,{CLBD:2880}],[I2,{CLBD:-60}]]).state;
  assert.deepEqual([pinta(s,0),pinta(s,1)],[2880,-60]);
});
test("DE6 · un banco que ya está en rojo el día que se conecta, y una tarjeta que llega como cuenta en negativo",()=>{
  const s=lee(estado([cta("a","ambos",0,null)]),"2026-12-20",[[I1,{CLBD:-30}],[I2,{CLBD:-150}]]).state;
  assert.equal(pinta(s),-30);
  assert.deepEqual(json(s.obAccounts.map(o=>o.value)),[-150]);
  assert.deepEqual(json(s.obSinSaldo||[]),[],"ya no figura como cuenta que nunca da su saldo");
});
test("CONTROLES · otro saldo de 0 o más manda; sin saldo o de tipo desconocido, el último bueno",()=>{
  const p=b=>c.pickBankBalance(Object.keys(b).map(k=>({type:k,amount:b[k]})));
  assert.equal(p({ITAV:"-204.54",CLBD:"22.06"}),22.06);
  assert.equal(p({ITAV:-204.54,CLBD:0}),0);
  assert.equal(p({CLBD:-70,ITAV:430}),430,"descubierto autorizado: no se toca (DT5, DR5)");
  assert.equal(p({ITAV:-204.54,FOO:22.06}),22.06);
  assert.equal(p({FOO:-5}),null);
  const s=lee(estado([cta("a","ambos",130,I1)]),"2026-12-05",[[I1,{ITAV:130}]]).state;
  [{},{FOO:-70}].forEach(b=>{ const n=lee(s,"2026-12-10",[[I1,b]]).state; assert.equal(pinta(n),130); assert.equal(n.accounts[0].balanceStale,true); });
});
