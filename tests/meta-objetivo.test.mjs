// OBJETIVO DE LAS METAS CON TIPO (diseño de Metas, trozo 5): colchón = gasto real × 3|6 meses;
// Libertad = gasto anual sin deudas con plazo / tasa (4 % = 25×, 3,5 %, 3 % = 33,3×). El objetivo no
// lo teclea él: editar meses o tasa lo recalcula y `target` queda como foto. Reloj: 21/11/2026.
// Cifras inventadas (el repo es público).
import assert from "node:assert/strict";
import {cargarMotor,base,mov,dia,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
const plano=v=>JSON.parse(JSON.stringify(v));
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("meta-objetivo");

const en=(id,d,m,amount,extra)=>Object.assign(mov(id,d,amount,extra),{date:dia(d,m)});
// Seis meses cerrados de 1.700 € en el día a día; recibos 100 €; cuota con plazo 200 € → 2.000 €/mes.
const exps=[]; for(let m=5;m<=10;m++) exps.push(en("g"+m,8,m,1700,{category:"super"}));
const deuda={id:"d1",name:"Coche",value:9600,monthly:200,months:48,day:5,asOf:2026*12+0,account:"sabadell"};
const recibo={id:"r1",name:"Luz",amount:100,day:14,freq:"mes",account:"sabadell"};
const st=over=>base(Object.assign({expenses:exps,fixed:[recibo],debts:[deuda]},over||{}));
let n=0; const id=()=>"m"+(++n);

t("el gasto de partida: 2.000 €/mes, 200 de ellos cuota con plazo", ()=>{
  const gm=c.gastoRealMedio(st(),AHORA);
  assert.equal(gm.mes,2000); assert.equal(gm.finMes,200);
});

t("colchón: 6 meses por defecto, 3 a elegir", ()=>{
  assert.equal(c.metaObjetivo({kind:"emergencia"},st(),AHORA),12000);
  assert.equal(c.metaObjetivo({kind:"emergencia",meses:6},st(),AHORA),12000);
  assert.equal(c.metaObjetivo({kind:"emergencia",meses:3},st(),AHORA),6000);
  assert.equal(c.metaObjetivo({kind:"emergencia",meses:5},st(),AHORA),12000,"lo que no es 3 ni 6 cae en 6");
});

t("libertad: 4 % = 25× el gasto anual; 3,5 %; 3 % = 33,3×; sin la cuota con plazo", ()=>{
  const anual=(2000-200)*12;   // 21.600 €
  assert.equal(c.metaObjetivo({kind:"libertad"},st(),AHORA),anual*25);
  assert.equal(c.metaObjetivo({kind:"libertad",tasa:4},st(),AHORA),540000);
  assert.equal(c.metaObjetivo({kind:"libertad",tasa:3.5},st(),AHORA),Math.round(anual*100*100/3.5)/100);
  assert.equal(c.metaObjetivo({kind:"libertad",tasa:3},st(),AHORA),720000);
  assert.equal(c.metaObjetivo({kind:"libertad",tasa:7},st(),AHORA),540000,"tasa rara → 4 %");
});

t("una deuda SIN plazo sí cuenta en Libertad; el colchón cuenta todas", ()=>{
  const s=st({debts:[Object.assign({},deuda,{months:null,id:"d2"})]});
  assert.equal(c.metaObjetivo({kind:"libertad"},s,AHORA),2000*12*25);
  assert.equal(c.metaObjetivo({kind:"emergencia",meses:3},s,AHORA),6000);
});

t("sin meses cerrados no hay objetivo (null), nunca un cero; una meta normal sigue con su target", ()=>{
  assert.equal(c.metaObjetivo({kind:"emergencia"},base({expenses:[]}),AHORA),null);
  assert.equal(c.metaObjetivo({id:"x",name:"Viaje",target:1500.5},st(),AHORA),1500.5);
});

t("crear: nace con la foto del objetivo y sin objetivo a mano; una sola de cada tipo", ()=>{
  const r=c.metaKindCrear(st(),"emergencia",{meses:3,monthly:150},id);
  assert.equal(r.existe,false);
  const g=r.state.goals.find(x=>x.id===r.id);
  assert.equal(g.kind,"emergencia"); assert.equal(g.meses,3); assert.equal(g.target,6000); assert.equal(g.monthly,150);
  assert.equal(g.saved,0); assert.equal(g.done,false);
  const otra=c.metaKindCrear(r.state,"emergencia",{meses:6},id);
  assert.equal(otra.existe,true); assert.equal(otra.id,r.id); assert.equal(otra.state,r.state,"no se crea otra ni se toca el estado");
  const lib=c.metaKindCrear(r.state,"libertad",{tasa:3},id);
  assert.equal(lib.state.goals.length,2);
  assert.equal(lib.state.goals[1].tasa,3); assert.equal(lib.state.goals[1].target,720000);
  assert.equal(c.metaKindCrear(st(),"viaje",{},id).id,null,"tipo desconocido: nada");
  // Sin gasto todavía: nace con foto 0, que no la da por cumplida.
  const vacia=c.metaKindCrear(base({expenses:[]}),"emergencia",{},id).state.goals[0];
  assert.equal(vacia.target,0); assert.equal(vacia.done,false);
});

t("editar: cambiar 3→6 meses o la tasa recalcula la foto; un objetivo tecleado se ignora", ()=>{
  const s=st(), g={id:"e1",kind:"emergencia",meses:3,name:"Colchón",emoji:"🛟",target:6000,saved:7000,done:true,doneAt:"2026-10-01T00:00:00.000Z"};
  const draft=c.goalEditDraft(g);
  assert.equal(draft.meses,3);
  assert.equal(c.goalEditResult(g,draft,s).item,g,"sin cambios, la misma meta");
  const seis=c.goalEditResult(g,Object.assign({},draft,{meses:6,target:"99"}),s).item;
  assert.equal(seis.meses,6); assert.equal(seis.target,12000);
  assert.equal(seis.done,false,"con 6 meses ya no está cumplido"); assert.equal(seis.doneAt,null);
  assert.equal(seis.saved,7000,"lo apartado no se toca");
  const l={id:"l1",kind:"libertad",tasa:4,name:"Libertad",target:540000,saved:0,done:false};
  const l3=c.goalEditResult(l,Object.assign({},c.goalEditDraft(l),{tasa:3,target:"5"}),s).item;
  assert.equal(l3.tasa,3); assert.equal(l3.target,720000); assert.equal(l3.done,false);
  // Una meta normal sigue pidiendo su objetivo a mano, como siempre.
  assert.equal(c.goalEditResult({id:"n",name:"Viaje",target:1000,saved:0},{name:"Viaje",emoji:"🎯",target:"0",saved:"0",deadline:"",monthly:""},s).error,"plan_edit_invalid");
  // Los campos que no conoce la hoja viajan intactos.
  const raro=Object.assign({},g,{extra:{a:1}});
  assert.deepEqual(plano(c.goalEditResult(raro,Object.assign({},draft,{meses:6}),s).item.extra),{a:1});
});
