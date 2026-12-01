// EL COLCHÓN CON EL EFECTIVO DE TUS CUENTAS (maqueta 29/11, opción A): cuenta el saldo de las cuentas que él marca, con
// el objetivo como tope; sin marcar ninguna, lo de siempre (lo apartado). Y la Libertad dice cuántos meses de gasto cubre
// ya la cartera. Antes el colchón salía 0 € con todo el dinero en las cuentas. Reloj: 21/11/2026. Cifras inventadas.
import assert from "node:assert/strict";
import {cargarMotor,base,mov,dia,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("colchon-efectivo");

const en=(id,d,m,amount,extra)=>Object.assign(mov(id,d,amount,extra),{date:dia(d,m)});
// Seis meses cerrados de 1.000 € de día a día → colchón de 6 meses = 6.000 €; Libertad (4 %) = 300.000 €.
const exps=[]; for(let m=5;m<=10;m++) exps.push(en("g"+m,8,m,1000,{category:"super"}));
const cuentas=[{id:"n",ent:"sabadell",role:"diario",spendFrom:true,value:2380,name:"Cuenta nómina"},
  {id:"h",ent:"ing",role:"fijos",value:4500,name:"Cuenta ahorro"},
  {id:"c",ent:"openbank",role:"fijos",value:3000,name:"Conjunta"}];
const st=over=>base(Object.assign({expenses:exps,accounts:cuentas},over||{}));
const colchon=extra=>Object.assign({id:"col",kind:"emergencia",meses:6,saved:700,target:6000,name:"Colchón"},extra||{});

t("sin `cuentas` vienen marcadas las que se llaman de ahorro, y lo apartado a mano no se suma encima", ()=>{
  const gv=c.metaVista(colchon(),st(),null,AHORA);
  assert.deepEqual([...gv.efectivo.marcadas],["a:h"]);
  assert.equal(gv.saved,4500,"el saldo de la cuenta de ahorro, no 700 + 4.500");
  assert.equal(gv.target,6000);
});

t("cuenta el efectivo de las marcadas con el objetivo como tope", ()=>{
  const gv=c.metaVista(colchon({cuentas:["a:h","a:c"]}),st(),null,AHORA);
  assert.equal(gv.efectivo.suma,7500);
  assert.equal(gv.saved,6000,"lo que pasa de 6.000 € no es colchón");
  assert.equal(gv.efectivo.sobra,1500);
  assert.equal(gv.done,true);
});

t("una conjunta cuenta solo tu parte", ()=>{
  const s=st({settings:{expenseBanks:["sabadell"],accountShare:{[c.accountShareKey(cuentas[2],"account")]:50}}});
  const gv=c.metaVista(colchon({cuentas:["a:c"]}),s,null,AHORA);
  assert.equal(gv.saved,1500);
});

t("sin ninguna marcada (lista vacía a propósito) es lo de siempre: lo apartado", ()=>{
  const gv=c.metaVista(colchon({cuentas:[]}),st(),null,AHORA);
  assert.equal(gv.efectivo,undefined);
  assert.equal(gv.saved,700);
});

t("sin gasto medido no hay tope ni objetivo: la cifra es el efectivo y nunca «cumplida»", ()=>{
  const gv=c.metaVista(colchon({cuentas:["a:h","a:c"]}),st({expenses:[]}),null,AHORA);
  assert.equal(gv.sinObjetivo,true); assert.equal(gv.saved,7500); assert.equal(gv.done,false);
});

t("un saldo en otra moneda sin cambio no suma y se cuenta como desconocido", ()=>{
  const s=st({obAccounts:[{key:"x1",name:"Savings USD",value:1000,cur:"XYZ"}]});
  const ef=c.colchonEfectivo(colchon({cuentas:["a:h","ob:x1"]}),s,6000);
  assert.equal(ef.suma,4500); assert.equal(ef.desconocidas,1);
});

t("Libertad: meses de gasto que ya cubre la cartera, a la baja, y el siguiente hito", ()=>{
  const l=c.libertadMeses(3550,st(),AHORA);
  assert.deepEqual({...l},{meses:3.5,siguiente:6,libre:false,faltan:2450,pct:59});
  assert.equal(c.libertadMeses(0,st(),AHORA).meses,0);
  assert.equal(c.libertadMeses(1000,st({expenses:[]}),AHORA),null,"sin gasto medido, «—»");
});
