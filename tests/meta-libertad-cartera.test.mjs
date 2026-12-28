// LIBERTAD CON LA CARTERA ENTERA A MERCADO (diseño de Metas, trozo 6): lo ahorrado es
// `totals.invested` (la cifra de Cartera); sin cambio la fila no suma y se avisa; lo vendido
// (`fileGone`) pesa 0; nunca se usa el coste como precio. Reloj: 21/11/2026. Cifras inventadas.
import assert from "node:assert/strict";
import fs from "node:fs";
import {cargarMotor,base,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("meta-libertad-cartera");

const inv=[
  {id:"f",name:"Fondo indexado",type:"fondo",value:10000,cost:8000,cur:"EUR"},
  {id:"a",name:"Acción USA",type:"accion",value:1100,cost:1000,costEur:900,cur:"USD"},
  {id:"o",name:"Oro",type:"oro",value:3000,cost:2500,cur:"EUR"},
  {id:"v",name:"Vendida",type:"accion",value:5000,cost:4000,cur:"EUR",fileGone:true},
];
const sinCambio={id:"j",name:"Japón",type:"accion",value:100000,cost:90000,cur:"JPY"};
const sinValor={id:"n",name:"Sin precio nunca",type:"fondo",cost:1000,cur:"EUR"};
const st=over=>base(Object.assign({investments:inv,fxRates:{USD:0.9}},over||{}));

t("suma fondos + acciones + oro a mercado; lo vendido pesa 0", ()=>{
  const p=c.metaLibertadProgreso(st(),null,AHORA);
  assert.equal(p.ahorrado,10000+990+3000);
  assert.equal(p.puesto,8000+900+2500);
  assert.equal(p.mercado,2000+90+500);
  assert.equal(p.regalo,0); assert.equal(p.faltaCambio,0); assert.equal(p.aprox,false);
  assert.equal(Math.round((p.puesto+p.mercado+p.regalo+p.sinCosteEur)*100),Math.round(p.ahorrado*100),"las partes suman el total");
});

t("con `totals` es EXACTAMENTE totals.invested (la cifra de Cartera)", ()=>{
  const totals={invested:14321.07,roundupThisMonth:3.2,savebackThisMonth:4.1,monthlyInvestThisMonth:100,rewardsPending:0};
  const p=c.metaLibertadProgreso(st(),totals,AHORA);
  assert.equal(p.ahorrado,14321.07);
  assert.equal(p.puesto,11400+3.2+100,"redondeo y plan en camino: puestos por ti");
  assert.equal(p.regalo,4.1,"el Saveback no lo pusiste tú ni lo ganó el mercado");
});

t("la fórmula de respaldo es la misma que la de totals (11-app-main)", ()=>{
  const src=fs.readFileSync(new URL("../src/modules/11-app-main.js",import.meta.url),"utf8");
  assert.ok(src.includes("const investedBase=state.investments.reduce((a,i)=>a+(invValueEur(i, state)||0),0);"),"investedBase cambió: revisar carteraInvertidaEur");
  assert.ok(src.includes("const invested=investedBase + roundupThisMonth + savebackThisMonth + planInversionEnCamino(state, monthlyInvestThisMonth) + rewardsPending;"),"totals.invested cambió: revisar carteraInvertidaEur");
  const ins={roundup:1.5,saveback:2.25,monthlyInvest:50,rewardsPending:7};
  assert.equal(c.carteraInvertidaEur(st(),ins),13990+1.5+2.25+50+7);
});

t("falta el cambio de una posición: no suma, se cuenta y la cifra es aproximada", ()=>{
  const s=st({investments:inv.concat([sinCambio])});
  const p=c.metaLibertadProgreso(s,null,AHORA);
  assert.equal(p.ahorrado,13990,"el yen sin cambio no suma");
  assert.equal(p.faltaCambio,1); assert.equal(p.aprox,true);
  assert.equal(p.puesto,11400,"ni su coste");
});

t("sin precio NUNCA se usa el coste: vale 0 y se avisa", ()=>{
  const p=c.metaLibertadProgreso(st({investments:inv.concat([sinValor])}),null,AHORA);
  assert.equal(p.ahorrado,13990,"no suma los 1.000 de coste");
  assert.equal(p.puesto,11400); assert.equal(p.mercado,2590,"ni pinta una pérdida inventada");
  assert.equal(p.faltaPrecio,1); assert.equal(p.aprox,true);
});

t("precios de más de 48 h: aviso; más recientes o sin fecha, no", ()=>{
  const h=3600e3;
  assert.equal(c.metaLibertadProgreso(st({lastPriceSync:new Date(AHORA-49*h).toISOString()}),null,AHORA).preciosViejos,true);
  assert.equal(c.metaLibertadProgreso(st({lastPriceSync:new Date(AHORA-47*h).toISOString()}),null,AHORA).preciosViejos,false);
  assert.equal(c.metaLibertadProgreso(st({lastPriceSync:null}),null,AHORA).preciosViejos,false);
});

t("la vista de la meta Libertad: lo ahorrado es la cartera, no `saved`; cumplida al llegar", ()=>{
  const exps=[]; for(let m=5;m<=10;m++) exps.push(Object.assign({id:"g"+m,date:"2026-"+String(m).padStart(2,"0")+"-08T10:00:00.000Z",amount:100,category:"super",merchant:"Súper",ent:"sabadell",source:"manual"}));
  const s=st({expenses:exps});
  const g={id:"l",kind:"libertad",tasa:4,name:"Libertad",target:1,saved:99999,done:false};
  const v=c.metaVista(g,s,{invested:13990,roundupThisMonth:0,savebackThisMonth:0,monthlyInvestThisMonth:0,rewardsPending:0},AHORA);
  assert.equal(v.saved,13990); assert.equal(v.target,100*12*25); assert.equal(v.done,false);
  const llega=c.metaVista(g,s,{invested:40000,roundupThisMonth:0,savebackThisMonth:0,monthlyInvestThisMonth:0,rewardsPending:0},AHORA);
  assert.equal(llega.done,true);
  // El colchón no lee la cartera.
  const col=c.metaVista({id:"e",kind:"emergencia",meses:3,name:"Colchón",target:0,saved:150},s,{invested:40000},AHORA);
  assert.equal(col.saved,150); assert.equal(col.target,300);
  // Sin gasto de meses cerrados: sin objetivo y nunca cumplida.
  const nada=c.metaVista({id:"e",kind:"emergencia",name:"Colchón",target:0,saved:150,done:true},st(),null,AHORA);
  assert.equal(nada.sinObjetivo,true); assert.equal(nada.done,false);
});
