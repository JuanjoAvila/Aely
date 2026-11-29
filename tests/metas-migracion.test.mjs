// AHORRO AL MES, UN NÚMERO (diseño de Metas, 29/11/2026): `state.ahorroMes` nace de la suma de `state.aportaciones`
// una vez, al cargar, sin tocar las filas. Cifras inventadas (el repo es público). Se corre con TZ=UTC.
import assert from "node:assert/strict";
import {cargarMotor,base,mov} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }
const plano=v=>JSON.parse(JSON.stringify(v));
// Un estado como los de verdad, anonimizado: bolsas marcadas, un reparto con `viene`/`previo` y una fila de céntimos.
const filas=()=>[
  {id:"a1",name:"Fondo indexado",amount:180.1,ent:"myinvestor"},
  {id:"a2",name:"Colchón",amount:120.2,ent:"trade_republic",bolsa:"emergencia",viene:[{id:"a1",ent:"myinvestor",amount:20,d:"2026-11-04",con:120.2,queda:180.1}],previo:[{d:"2026-11-04",ent:"trade_republic",amount:100.2}]},
  {id:"a3",name:"Viaje",amount:33.33,ent:"",bolsa:"propia"},
];

test("la suma de las aportaciones pasa a ahorroMes, al céntimo",()=>{
  const s=c.ahorroMesMigrado(base({aportaciones:filas()}));
  assert.equal(s.ahorroMes,333.63);
  assert.equal(c.ahorroMesCts(s),33363);
});
test("las filas quedan intactas byte a byte (bolsa, viene, previo)",()=>{
  const antes=base({aportaciones:filas()}), txt=JSON.stringify(antes.aportaciones);
  const s=c.ahorroMesMigrado(antes);
  assert.equal(JSON.stringify(s.aportaciones),txt);
  assert.equal(s.aportaciones,antes.aportaciones,"la misma lista, sin copiar");
  assert.equal(antes.ahorroMes,undefined,"no muta el estado de entrada");
});
test("idempotente: migrar dos veces da lo mismo, y un valor fijado no se recalcula",()=>{
  const una=c.ahorroMesMigrado(base({aportaciones:filas()}));
  assert.equal(c.ahorroMesMigrado(una),una);
  const fijado=Object.assign({},una,{ahorroMes:600});
  assert.equal(c.ahorroMesMigrado(fijado).ahorroMes,600);
});
test("sin aportaciones, null (sin fijar); null se respeta y vale la suma de siempre",()=>{
  assert.equal(c.ahorroMesMigrado(base({aportaciones:[]})).ahorroMes,null);
  assert.equal(c.ahorroMesMigrado(Object.assign(base(),{aportaciones:undefined})).ahorroMes,null);
  const sinFijar=Object.assign(base({aportaciones:filas()}),{ahorroMes:null});
  assert.equal(c.ahorroMesMigrado(sinFijar).ahorroMes,null);
  assert.equal(c.ahorroMesCts(sinFijar),33363);
});
test("al cargar: loadState migra, guarda y no vuelve a migrar",()=>{
  const key=c.mcStateKey();
  const s0=Object.assign(base({aportaciones:filas()}),{_dataVer:6,_dynBalAnchored:true,_netoUnaCuenta:true,trasAbonoDesde:"2026-01-01"});
  c.mcSaveRaw(key,s0);
  const s=c.loadState();
  assert.equal(s.ahorroMes,333.63);
  assert.deepEqual(plano(s.aportaciones),plano(filas()));
  assert.equal(c.mcLoadRaw(key).ahorroMes,333.63,"queda guardado");
  // Lo que él fije después no lo pisa el siguiente arranque.
  c.mcSaveRaw(key,Object.assign({},c.mcLoadRaw(key),{ahorroMes:600}));
  assert.equal(c.loadState().ahorroMes,600);
});
test("misma cifra antes y después: Plan (ahorro e inversión cubierta) y gráfica (aportaciones del día)",()=>{
  const inv=base().expenses.concat([mov("inv",6,150,{category:"inversion"})]);
  const antes=base({aportaciones:filas(),expenses:inv}), despues=c.ahorroMesMigrado(antes);
  const ra=c.planReparto(antes,{}), rd=c.planReparto(despues,{});
  assert.deepEqual([rd.aho,rd.qAho,rd.ahoExtra,rd.total,rd.libre],[ra.aho,ra.qAho,ra.ahoExtra,ra.total,ra.libre]);
  ["2026-11-01","2026-11-04","2026-11-21"].forEach(function(d){
    assert.deepEqual(plano(c.aportacionesEnDia(despues.aportaciones,d)),plano(c.aportacionesEnDia(antes.aportaciones,d)));
  });
});
test("la copia de pruebas acepta ahorroMes número o null y rechaza otra cosa",()=>{
  const snap=v=>Object.assign({accounts:[],investments:[],debts:[],fixed:[],expenses:[],settings:{}},v);
  assert.equal(c.validateBackupSnapshot(snap({ahorroMes:600})).ok,true);
  assert.equal(c.validateBackupSnapshot(snap({ahorroMes:null})).ok,true);
  assert.equal(c.validateBackupSnapshot(snap({})).ok,true);
  assert.equal(c.validateBackupSnapshot(snap({ahorroMes:"600"})).reason,"ahorro");
  assert.equal(c.validateBackupSnapshot(snap({ahorroMes:-1})).reason,"ahorro");
});
console.log("\n"+total+" ok, "+fallos+" fallos");
if(fallos) process.exit(1);
