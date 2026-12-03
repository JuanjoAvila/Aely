import assert from "node:assert/strict";
import fs from "node:fs";
import {test} from "node:test";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));

/* «ESTE MES» EN LA FICHA DE CUENTA (`accountMonthBase`, 2/12/2026). El punto del día 1 es el
   CIERRE del 1 (cada día se pisa con el último saldo visto), así que restarlo daba en TR
   «↓ 424,59 € este mes» cuando iba +101,24 € desde el cierre de noviembre. */
const HOY=new Date(2026,11,2,12);
const base=(list,hoy=HOY)=>JSON.parse(JSON.stringify(c.accountMonthBase(list,hoy)));

test("caso real de TR: la base es el cierre del 30 de noviembre, no el del 1 de diciembre",()=>{
  const hist=[{day:"2026-11-29",value:8000},{day:"2026-11-30",value:8119.83},{day:"2026-12-01",value:8645.66},{day:"2026-12-02",value:8221.07}];
  const b=base(hist);
  assert.deepEqual(b,{value:8119.83,day:"2026-11-30",desde:null});
  assert.equal(Math.round((8221.07-b.value)*100)/100,101.24);
});

test("si el último punto de antes es de días atrás, sigue siendo la base",()=>{
  assert.deepEqual(base([{day:"2026-11-20",value:50},{day:"2026-12-02",value:70}]),{value:50,day:"2026-11-20",desde:null});
});

test("sin historia de antes del mes: primer punto del mes y se dice desde qué día",()=>{
  assert.deepEqual(base([{day:"2026-12-02",value:9},{day:"2026-12-01",value:5}]),{value:5,day:"2026-12-01",desde:"2026-12-01"});
});

test("sin puntos válidos no hay base (se calla, no se inventa)",()=>{
  assert.equal(c.accountMonthBase([],HOY),null);
  assert.equal(c.accountMonthBase([{day:"2026-12-01",value:"x"},null],HOY),null);
  assert.equal(c.accountMonthBase(null,HOY),null);
});

test("la ficha usa el helper y no vuelve a buscar el punto del día 1",()=>{
  const src=read("src/modules/07-tab-patri-fijos.js");
  assert.match(src,/accountMonthBase\(/);
  assert.doesNotMatch(src,/inicioMesKey/);
});
