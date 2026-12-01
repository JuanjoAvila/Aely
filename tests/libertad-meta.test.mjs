// LA META LIBERTAD SIN AÑOS ABSURDOS (dueño, 30/11/2026: «lo cumplo en abr 2762, what?»): la fila da el % hacia el
// siguiente hito (no hacia el camino entero, que al 1 % no se mueve nunca) y, si a tu ritmo tardarías más de 40 años,
// la ficha no da fecha sino lo que haría falta al mes para llegar en esos 40. Reloj: 21/11/2026. Seis meses cerrados
// de 1.000 € de día a día → Libertad al 4 % = 300.000 € (300 meses), al 3 % = 400.000 € (400 meses). Cifras inventadas.
import assert from "node:assert/strict";
import vm from "node:vm";
import {cargarMotor,base,mov,dia,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("libertad-meta");

const exps=[]; for(let m=5;m<=10;m++) exps.push(Object.assign(mov("g"+m,8,1000,{category:"super"}),{date:dia(8,m)}));
const st=()=>base({expenses:exps});
const lib=(saved,tasa)=>({...c.libertadMeses(saved,st(),AHORA,tasa)});

t("el % de la fila es hacia el siguiente hito, a la baja: 3,5 de 6 meses = 58 %", ()=>{
  assert.deepEqual(lib(3500),{meses:3.5,siguiente:6,libre:false,faltan:2500,pct:58});
  // Justo en un hito se pasa al siguiente (6 cumplidos → camino del año, 50 %).
  assert.deepEqual(lib(6000),{meses:6,siguiente:12,libre:false,faltan:6000,pct:50});
  assert.equal(lib(0).pct,0);
});

t("pasado el último hito corto, el siguiente es la libertad entera (y la marca `libre`)", ()=>{
  // 250 meses cubiertos: el hito de 240 ya pasó, el de 300 no existe al 4 % (es el total).
  assert.deepEqual(lib(250000),{meses:250,siguiente:300,libre:true,faltan:50000,pct:83});
});

t("la tasa cambia el total y por tanto el último tramo: al 3 % son 400 meses", ()=>{
  assert.deepEqual(lib(250000,3),{meses:250,siguiente:400,libre:true,faltan:150000,pct:62});
});

t("cumplida: sin siguiente y al 100 %, también si se pasa", ()=>{
  assert.deepEqual(lib(300000),{meses:300,siguiente:null,libre:false,faltan:0,pct:100});
  assert.equal(lib(350000).pct,100);
});

t("a un ritmo que tardaría más de 40 años no llega y dice lo que haría falta al mes para llegar en 40", ()=>{
  assert.equal(vm.runInContext("LIB_HORIZONTE_MESES",c),480);
  // 296.500 € a 83 €/mes = 3.573 meses (casi 300 años). En 480 meses: 296.500 / 480 = 617,708… → 617,71 € (al alza).
  assert.deepEqual({...c.libertadEstado(296500,83)},{llega:false,meses:3573,necesario:617.71});
  // El caso del dueño: 743.500 € a 83 €/mes (la «abr 2762»).
  const e=c.libertadEstado(743500,83);
  assert.equal(e.llega,false); assert.equal(e.meses,8958); assert.equal(e.necesario,1548.96);
});

t("en el límite de 40 años sí llega; un céntimo más y no", ()=>{
  assert.deepEqual({...c.libertadEstado(48000,100)},{llega:true,meses:480,necesario:100});
  assert.equal(c.libertadEstado(48000.01,100).llega,false);
  assert.equal(c.libertadEstado(12000,100).meses,120);
});

t("sin nada que prever (cumplida o sin ritmo) no hay estado", ()=>{
  assert.equal(c.libertadEstado(0,83),null);
  assert.equal(c.libertadEstado(296500,0),null);
  assert.equal(c.libertadEstado(296500,null),null);
});
