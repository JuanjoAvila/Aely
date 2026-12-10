// LA APORTACIÓN MENSUAL ALIMENTA EL COLCHÓN Y LA LIBERTAD (#991, 10/12/2026: «libertad para todo lo que sea bolsa y
// ahorro para el colchón»). Las filas de Ahorro nacen sin apartado («otros») desde el trozo 9: el nombre del colchón
// lo manda al colchón y el resto a la Libertad, sin escribir nada. Reloj: 21/11/2026. Cifras inventadas.
import assert from "node:assert/strict";
import {cargarMotor,base,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("meta-aportacion-enlazada");

const aps=[{id:"a",name:"MSCI World",amount:500,ent:"myinvestor"},{id:"b",name:"FTSE All-World",amount:50,ent:"trade_republic"},
  {id:"c",name:"Fondo de emergencia",amount:1000,ent:"trade_republic"}];
const col={id:"c1",kind:"emergencia",name:"Colchón",meses:6,saved:0}, lib={id:"l1",kind:"libertad",name:"Libertad",tasa:4,saved:0};
const tot={invested:1000,roundupThisMonth:0,savebackThisMonth:0,monthlyInvestThisMonth:0,rewardsPending:0};

t("cada fila va a su meta: marca, nombre (es/en/ca) o, sin nada, la Libertad; las propias a ninguna", ()=>{
  assert.deepEqual(aps.map(c.bolsaMetaDe),["libertad","libertad","emergencia"]);
  assert.equal(c.bolsaMetaDe({name:"Colchon",amount:1}),"emergencia");
  assert.equal(c.bolsaMetaDe({name:"Emergency fund",amount:1}),"emergencia");
  assert.equal(c.bolsaMetaDe({name:"Fons d'emergència",amount:1}),"emergencia");
  assert.equal(c.bolsaMetaDe({name:"Lo que sea",amount:1,bolsa:"emergencia"}),"emergencia");
  assert.equal(c.bolsaMetaDe({name:"Colchón",amount:1,bolsa:"inversion"}),"libertad","la marca manda sobre el nombre");
  assert.equal(c.bolsaMetaDe({name:"Viaje",amount:80,bolsa:"propia"}),null);
  const s=base({aportaciones:aps});
  assert.equal(c.aportacionMetaCts(s,"libertad"),55000);
  assert.equal(c.aportacionMetaCts(s,"emergencia"),100000);
});

t("Libertad: «Al mes» = 550 de las aportaciones enlazadas, no los 1.550 del total ni lo medido", ()=>{
  const v=c.metaVista(lib,base({aportaciones:aps}),tot,AHORA);
  assert.equal(v.monthly,550); assert.equal(v.aportacion.enlazada,true); assert.equal(v.aportacion.mes,550);
  assert.equal(c.metaVista(Object.assign({},lib,{monthly:300}),base({aportaciones:aps}),tot,AHORA).monthly,300,"lo que él fija manda");
  assert.equal(c.metaRitmoMensual(base({aportaciones:aps}),v),550);
});

t("sin movimientos, el «previsto» de la Libertad ya no cuenta el fondo de emergencia sin marca", ()=>{
  assert.equal(c.metaAportacionMes(base({aportaciones:aps}),AHORA).mes,550);
});

t("Colchón: el ritmo es lo que le manda la aportación si no tiene ni «Al mes» ni reglas; lo ahorrado no se inventa", ()=>{
  const s=base({aportaciones:aps,goals:[col]});
  assert.equal(c.metaRitmoMensual(s,col),1000);
  assert.equal(c.metaRitmoMensual(s,Object.assign({},col,{monthly:200})),200);
  assert.equal(c.metaVista(col,s,tot,AHORA).saved,0,"sin cuentas marcadas, «Ya ahorrado» sigue siendo lo suyo");
  assert.equal(c.metaRitmoReglas(s,col),0,"«Apartas» del Plan sigue siendo solo lo de las reglas");
  assert.equal(c.metaRitmoMensual(s,{id:"n",name:"Viaje",target:900,saved:0}),0,"una meta normal no se lleva nada");
  assert.equal(c.mbBolsaEmergencia(s),1000,"crear el colchón trae su «Al mes»");
});

t("sin aportaciones todo sigue como antes", ()=>{
  const s=base({aportaciones:[]});
  assert.equal(c.metaRitmoMensual(s,col),0);
  assert.equal(c.metaVista(lib,s,tot,AHORA).aportacion.enlazada,undefined);
});
