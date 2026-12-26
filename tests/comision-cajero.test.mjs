// LA COMISIÓN DEL CAJERO ES UN GASTO, NO DINERO SACADO (cuadre contra el banco, 26/12/2026). Sacar dinero no gasta: pasa del banco al
// bolsillo. Lo que el banco cobra por sacarlo sí, y como también dice «cajero» o «reintegro» se quedaba fuera de lo gastado. Los
// controles protegen lo contrario: una retirada, aunque nombre su comisión, sigue sin ser un gasto. Todo inventado.
import assert from "node:assert/strict";
import { cifra, corre, dos, mov, noviembre } from "./helpers/banco-a-cifras.mjs";

const DIA="2026-11-16", CAJERO="REINTEGRO CAJERO 4B AV. DEL MAR", COMISION="COMISION REINTEGRO CAJERO OTRA ENTIDAD";
const sale=(eur,remit,cta="U")=>mov(cta,DIA,eur,remit), SOBRE={efectivo:205};
// La comisión lleva su categoría y no toca el sobre, y la gráfica de Inicio baja ese día lo que cobra el banco. Los billetes también
// bajan si no han entrado en el sobre: aquí están dentro (205 €) o no hay sobre.
const mirada=(eur,baja=eur,cat="comisiones")=>(A,s)=>{
  assert.equal(s.expenses.filter(e=>e.amount===eur).map(e=>e.category).join(),cat,"la categoría de la comisión");
  const sobre=s.accounts.find(a=>a.ent==="efectivo"), dia={};
  if(sobre) assert.equal(sobre.value,205,"el sobre");
  A.c.netWorthSeries(s,{today:"2026-11-21"}).forEach(p=>{ dia[p.day]=p.value; });
  assert.equal(dos(dia["2026-11-15"]-dia[DIA]),baja,"lo que baja la gráfica de Inicio");
  return s;
};
const cobra=(remit,eur=4.5,cat)=>[noviembre("U",[sale(160,CAJERO),sale(eur,remit)],SOBRE),cifra(dos(155+eur),1730.55),mirada(eur,eur,cat)];
const saca=(eur,remit)=>[noviembre("U",[sale(eur,remit)],SOBRE),cifra(155,1730.55)];
const devuelve=remit=>noviembre("U",[sale(160,CAJERO),sale(4.5,COMISION),mov("U","2026-11-19",-4.5,remit)],SOBRE);
const casos={
  "R14a":cobra(COMISION),
  "R14b":cobra("COMISION DISPOSICION EFECTIVO",3.75),
  "sin sobre de efectivo":[noviembre("U",[sale(160,CAJERO),sale(4.5,COMISION)]),cifra(159.5,1730.55),mirada(4.5,164.5)],
  "se la devuelven":[devuelve("DEVOLUCION COMISION REINTEGRO CAJERO"),cifra(155,1730.55)],
  "se la abonan":[devuelve("ABONO COMISION CAJERO"),cifra(159.5,1735.05,4.5)],
  "se la abona su otro banco el mismo día":[noviembre("UD",[sale(160,CAJERO),sale(4.5,COMISION),sale(-4.5,"ABONO COMISION CAJERO","D")],SOBRE),cifra(159.5,1735.05,4.5)],
  "la comisión de cambio de divisa":cobra("COMISION CAMBIO DIVISA 3%",1.38),
  "abreviada":cobra("COMIS. REINTEGRO CAJERO",2,"otros"),
  // Lo que sigue siendo sacar dinero.
  "saca dinero":saca(160,CAJERO),
  "R12b en la oficina":saca(90,"RETIRADA DE EFECTIVO OF. 2231"),
  "en otro cajero":saca(100,"DISPOSICION EFECTIVO CAJERO 0182 OF. 4411"),
  "con la comisión incluida":saca(164.5,"REINTEGRO CAJERO COMISION INCLUIDA"),
  "sin comisión":saca(160,"RETIRADA CAJERO SIN COMISION"),
};
// Como lo escriben los bancos.
["COMISION CAJERO AJENO","COMISIONES CAJERO OTRAS REDES","Comisión retirada de efectivo","COMISION ATM EXTRANJERO"].forEach(x=>{ casos[x]=cobra(x,2); });

corre(casos,[
  ["R14a","00-core.js","||/^comis/.test(c)",""],
  ["COMISION ATM EXTRANJERO","00-core.js","||/^comis/.test(c)",""],
  ["COMISIONES CAJERO OTRAS REDES","00-core.js","/^comis/","/^comision\\b/"],
  ["abreviada","00-core.js","/^comis/","/^comision/"],
  ["con la comisión incluida","00-core.js","/^comis/","/comis/"],
  ["sin comisión","00-core.js","/^comis/","/comis/"],
]);
console.log("✓ La comisión del cajero: "+Object.keys(casos).length+" casos del extracto a Inicio, Gastos, Plan, widget, sobre, gráfica y otro móvil");
