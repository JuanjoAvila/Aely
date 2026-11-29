// EL PLAN LEE `ahorroMes` (diseño de Metas, 29/11/2026): la fila Ahorro de la cascada es el ahorro al mes fijado; sin
// fijar (null), la cifra de antes al céntimo (los casos de `ahorro-bolsas.test.mjs`). Lo invertido cubre el ahorro igual
// que antes: nunca lo apartado en emergencia o en las propias. Cifras inventadas (el repo es público). TZ=UTC.
import assert from "node:assert/strict";
import {cargarMotor,base,mov} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }
const viejo=[{id:"a1",name:"Fondo",amount:200,ent:"myinvestor"},{id:"a2",name:"Plan",amount:50.5,ent:"trade_republic"}];
const mix=[{id:"e",name:"E",amount:100,ent:"",bolsa:"emergencia"},{id:"i",name:"I",amount:200,ent:"myinvestor",bolsa:"inversion"},{id:"p",name:"V",amount:30.25,ent:"",bolsa:"propia"}];
const inv=v=>base().expenses.concat([mov("inv",6,v,{category:"inversion"})]);
const rep=(aps,ahorroMes,invertido)=>{
  const s=base(Object.assign({aportaciones:aps},invertido?{expenses:inv(invertido)}:{}));
  if(ahorroMes!==undefined) s.ahorroMes=ahorroMes;
  return c.planReparto(s,{});
};
const fila=r=>[r.aho,r.qAho,r.ahoExtra];

test("sin fijar (null o sin campo): la cifra de antes, al céntimo",()=>{
  for(const am of [undefined,null]){
    assert.deepEqual(fila(rep(viejo,am,400)),[40000,0,14950]);
    assert.deepEqual(fila(rep(mix,am)),[33025,33025,0]);
    assert.deepEqual(fila(rep(mix,am,350)),[48025,13025,15000]);
  }
});
test("fijado: Ahorro es ahorroMes, no la suma de las aportaciones",()=>{
  assert.deepEqual(fila(rep(viejo,600)),[60000,60000,0]);
  assert.equal(rep(viejo,600).ahoPlan,60000);
  assert.deepEqual(fila(rep(viejo,599.99)),[59999,59999,0]);
});
test("lo invertido cubre el ahorro fijado y lo de más sale aparte",()=>{
  assert.deepEqual(fila(rep(viejo,600,400)),[60000,20000,0]);
  assert.deepEqual(fila(rep(viejo,600,800)),[80000,0,20000]);
});
test("invertir no cubre lo apartado en emergencia ni en las propias",()=>{
  assert.deepEqual(fila(rep(mix,600,350)),[60000,25000,0]);
  // Con un ahorro menor que lo apartado, lo invertido es todo de más.
  assert.deepEqual(fila(rep(mix,50,350)),[40000,5000,35000]);
});
test("cero fijado es cero, no la suma de siempre",()=>{
  assert.deepEqual(fila(rep(viejo,0)),[0,0,0]);
  assert.deepEqual(fila(rep(viejo,0,100)),[10000,0,10000]);
});
test("la cascada cuadra: total y libre llevan el ahorro fijado",()=>{
  const a=rep(viejo,null), b=rep(viejo,600);
  assert.equal(b.total-a.total,60000-25050);
  if(a.libre!=null) assert.equal(a.libre-b.libre,60000-25050);
  assert.equal(b.trozos.find(x=>x.k==="aho").c,60000);
});
test("un valor que no es número >= 0 no se fija: vale la suma",()=>{
  for(const am of ["600",-5,NaN]) assert.equal(rep(viejo,am).aho,25050);
});
console.log("\n"+total+" ok, "+fallos+" fallos");
if(fallos) process.exit(1);
