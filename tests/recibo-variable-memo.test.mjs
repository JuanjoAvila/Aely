// Qué recibo sube y baja solo (agua, luz, gas) se pregunta por cada recibo y mes en cada pintado: el barrido de
// palabras clave se hace una vez por nombre (23/12/2026). Contra la regla de antes, con el memo vacío y lleno.
import assert from "node:assert/strict";
import {cargarMotor} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor(null,Date.parse("2026-12-04T11:00:00Z"));
const cats={agua:1,luz:1,gas:1}, vieja=e=>!!e&&(!!e.variable||!!cats[e.category]||!!cats[c.autoCategoryKw(c.recNorm(e.name))]);
const nombres=["Iberdrola","ENDESA Energía","Canal de Isabel II","Agua del municipio","Naturgy gas","Gas Natural","Luz Sintética SL","Netflix","Alquiler","Seguro de hogar","Gimnasio","","  ",null,undefined,"Comunidad","Aguas de Barcelona","luz","gas","agua"];
const recibos=[null,undefined,{}];
nombres.forEach(name=>[undefined,"luz","agua","gas","hogar","otros"].forEach(category=>[undefined,true,false].forEach(variable=>recibos.push({name,category,variable}))));
let si=0,no=0;
for(let v=0;v<2;v++) recibos.forEach(e=>{ const q=vieja(e); assert.equal(c.fixedReciboVariable(e),q,JSON.stringify(e)); if(e&&!e.variable&&!e.category) q?si++:no++; });
assert.ok(si&&no,"el caso no distingue por el nombre: no probaría nada");
let barridos=0; const real=c.autoCategoryKw;
c.autoCategoryKw=t=>{ barridos++; return real(t); };
for(let i=0;i<50;i++) c.fixedReciboVariable({name:"Emisor nuevo sin nada"});
assert.equal(barridos,1,"el mismo nombre vuelve a barrer las palabras clave");
console.log("recibo-variable-memo OK · "+recibos.length+" recibos");
