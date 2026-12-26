// UN TRASPASO GUARDADO COMO «TRANSFERENCIA» SIGUE SIENDO UN TRASPASO (textos, tanda 1, 24/12/2026).
// La app pasó a decir «Traspaso», pero los que ya estaban guardados conservan su nombre de antes en el
// móvil. Lo que los reconoce es su tipo (`kind`) y el movimiento del banco, nunca el texto que enseña la
// app: aquí se comprueba en los tres idiomas, con el nombre de antes y con el de ahora. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { cargarMotor } from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
const copia=x=>JSON.parse(JSON.stringify(x));
const i18n=fs.readFileSync(new URL("../src/modules/01-i18n.js",import.meta.url),"utf8");
const Y=2026,M=11,HOY=21;
const ANTES={es:"Transferencia",en:"Transfer",ca:"Transferència"};
const AHORA_DICE={es:"Traspaso",en:"Transfer",ca:"Traspàs"};
const cargo=(amount,merchant)=>({id:"b1",ent:"sabadell",date:"2026-11-03",amount,merchant,status:"BOOK"});
const estado=(name,tx)=>copia({budget:900,settings:{expenseBanks:["sabadell"]},
  accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:900},{id:"mi",ent:"myinvestor",role:"ahorro",value:100}],
  flows:[{id:"t1",kind:"transfer",name,amount:400,from:"sabadell",to:"myinvestor",day:3}],
  bankTx:[tx],expenses:[],fixed:[],debts:[],oneoffs:[],goals:[],reservaLog:[],aportaciones:[],deleted:[]});
const concilia=(name,tx)=>copia(c.reconcileBank(estado(name,tx),Y,M,HOY));

test("la app dice «Traspaso» en los tres idiomas",()=>{
  assert.deepEqual([...i18n.matchAll(/fj_transfer:"([^"]+)"/g)].map(m=>m[1]),[AHORA_DICE.es,AHORA_DICE.en,AHORA_DICE.ca]);
});

for(const lang of ["es","en","ca"]) for(const name of new Set([ANTES[lang],AHORA_DICE[lang]])){
  test(`${lang} · guardado como «${name}»: el cargo del banco lo confirma y no sale como cargo nuevo`,()=>{
    const r=concilia(name,cargo(400,"MYINVESTOR BANCO SA"));
    assert.deepEqual(r.confirmed,[{name,amount:400,ent:"sabadell"}]);
    assert.deepEqual(r.newCharges,[]);
  });
  test(`${lang} · guardado como «${name}»: el Plan lo pinta como traspaso, con su nombre y sus dos bancos`,()=>{
    const r=copia(c.planChargesMonth(estado(name,cargo(400,"MYINVESTOR BANCO SA")),M,Y,HOY)), fila=r.transfersPending.concat(r.flowsDone).find(x=>x.id==="flow_t1");
    assert.deepEqual([fila.kind,fila.name,fila.amount,fila.bank,fila.to],["transfer",name,400,"sabadell","myinvestor"]);
  });
}

// El mes en que varía el importe solo lo ata el nombre: el de antes es el que escribe el banco.
for(const [lang,name] of Object.entries(ANTES)) test(`${lang} · «${name}» casa por el nombre del banco aunque cambie el importe`,()=>{
  const r=concilia(name,cargo(455,lang==="en"?"TRANSFER TO MYINVESTOR":"TRANSFERENCIA A MYINVESTOR"));
  assert.deepEqual(r.confirmed,[{name,amount:455,ent:"sabadell"}]);
  assert.deepEqual(r.newCharges,[]);
});

test("y uno que no se parece en nombre ni en importe sigue siendo un cargo nuevo",()=>{
  const r=concilia(ANTES.es,cargo(455,"SUPERMERCADO EJEMPLO"));
  assert.deepEqual(r.confirmed,[]);
  assert.equal(r.newCharges.length,1);
});
