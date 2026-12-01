// EL PLAN YA NO LEE `ahorroMes` (30/11/2026): del 29 al 30/11 la fila Ahorro de la cascada era el «Ahorro al mes» de la
// hoja del presupuesto. El dueño lo quitó («que se deje como estaba antes») y la fila vuelve a ser la suma del plan por
// bróker y banco (`state.aportaciones`), con lo invertido cubriéndola como siempre (nunca lo apartado en emergencia o en
// las propias). `ahorroMes` sigue guardado en su estado: tenga lo que tenga, la cascada no cambia ni un céntimo.
// Cifras inventadas (el repo es público). TZ=UTC.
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
// Sin fijar, fijado por encima, por debajo, a cero o con basura: lo mismo.
const valores=[undefined,null,600,599.99,50,0,"600",-5,NaN];

test("Ahorro es la suma de las aportaciones, al céntimo, tenga lo que tenga ahorroMes",()=>{
  for(const am of valores){
    assert.equal(rep(viejo,am).ahoPlan,25050,String(am));
    assert.deepEqual(fila(rep(viejo,am)),[25050,25050,0],String(am));
  }
});
test("lo invertido cubre la suma y lo de más sale aparte, como antes del «Ahorro al mes»",()=>{
  for(const am of valores){
    assert.deepEqual(fila(rep(viejo,am,400)),[40000,0,14950],String(am));
    assert.deepEqual(fila(rep(viejo,am,100)),[25050,15050,0],String(am));
  }
});
test("invertir no cubre lo apartado en emergencia ni en las propias",()=>{
  for(const am of valores){
    assert.deepEqual(fila(rep(mix,am)),[33025,33025,0],String(am));
    assert.deepEqual(fila(rep(mix,am,350)),[48025,13025,15000],String(am));
  }
});
test("la cascada entera no se mueve: total, libre y el trozo de Ahorro",()=>{
  const a=rep(viejo,null);
  for(const am of valores){
    const b=rep(viejo,am);
    assert.equal(b.total,a.total,String(am));
    assert.equal(b.libre,a.libre,String(am));
    assert.equal(b.trozos.find(x=>x.k==="aho").c,25050,String(am));
  }
});
console.log("\n"+total+" ok, "+fallos+" fallos");
if(fallos) process.exit(1);
