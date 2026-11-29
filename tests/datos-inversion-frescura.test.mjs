// DE CUÁNDO SON LOS DATOS DE INVERSIÓN (29/11/2026): el aviso «datos del miércoles» de Cartera y
// Metas salía aunque los brókers hubieran sincronizado después, porque solo miraba `lastPriceSync`.
// Una sola regla (`invDatosAtMs`): lo más reciente entre esa consulta, el `brokerAt` de cada posición
// y la última lectura buena de su bróker; lo vendido (`fileGone`) no refresca nada. Reloj 21/11/2026.
import assert from "node:assert/strict";
import {cargarMotor,base,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("datos-inversion-frescura");

const h=3600*1000, viejo=AHORA-5*24*h, hoy=AHORA-2*h;
const fondo=extra=>Object.assign({id:"f",name:"Fondo indexado",type:"fondo",value:10000,cost:8000,cur:"EUR"},extra||{});
const st=over=>base(Object.assign({investments:[fondo()],lastPriceSync:viejo},over||{}));

t("existe una única función de frescura", ()=>{
  assert.equal(typeof c.invDatosAtMs,"function");
});
t("sin brókers manda lastPriceSync (número o ISO)", ()=>{
  assert.equal(c.invDatosAtMs(st()),viejo);
  assert.equal(c.invDatosAtMs(st({lastPriceSync:new Date(viejo).toISOString()})),viejo);
  assert.equal(c.invDatosAtMs(st({lastPriceSync:null})),0);
});
t("brokerAt reciente de TR gana a una consulta de precios vieja", ()=>{
  const s=st({investments:[fondo({ent:"trade_republic",brokerAt:hoy})]});
  assert.equal(c.invDatosAtMs(s),hoy);
  assert.equal(c.metaLibertadProgreso(s,null,AHORA).preciosViejos,false,"Metas no avisa de días viejos");
});
t("la lectura buena de MyInvestor y de una conexión por API también cuentan", ()=>{
  assert.equal(c.invDatosAtMs(st({investments:[fondo({ent:"myinvestor"})],lastMiSync:hoy})),hoy);
  assert.equal(c.invDatosAtMs(st({investments:[fondo({ent:"ibkr",src:"api:ibkr"})],brokerApi:{ibkr:{known:[],at:hoy}}})),hoy);
  assert.equal(c.invDatosAtMs(st({investments:[fondo({ent:"trade_republic"})],lastTrSync:hoy})),hoy);
});
t("el sello de un bróker sin posiciones suyas no refresca nada", ()=>{
  assert.equal(c.invDatosAtMs(st({lastMiSync:hoy,lastTrSync:hoy})),viejo);
});
t("lo vendido (fileGone) no refresca la fecha", ()=>{
  const s=st({investments:[fondo(),fondo({id:"v",ent:"trade_republic",brokerAt:hoy,fileGone:"2026-11-20"})]});
  assert.equal(c.invDatosAtMs(s),viejo);
  assert.equal(c.metaLibertadProgreso(s,null,AHORA).preciosViejos,true,"sigue avisando: lo que suma es viejo");
});
t("todo viejo sigue avisando, como antes", ()=>{
  assert.equal(c.metaLibertadProgreso(st({investments:[fondo({ent:"trade_republic",brokerAt:viejo})]}),null,AHORA).preciosViejos,true);
});
