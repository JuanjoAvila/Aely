/* Una corrección hecha sin sesión (o sin red, si la app se cierra antes de que vuelva) deja en la nube la
   fila vieja con el mismo id: en otro móvil el gasto no salía. Aquí, las decisiones que un e2e no provoca
   a mano: la fila más nueva que la lápida, la lápida sin hora, los relojes casi iguales y los dos móviles
   resolviendo a la vez. El recorrido entero está en e2e/sin-sesion.spec.mjs. */
import assert from "node:assert/strict";
import fs from "node:fs";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
let total=0,fallos=0;
async function test(name,fn){ try{ await fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message)); } }

const T=Date.parse("2026-12-22T10:00:00.000Z"), ID="33333333-3333-4333-8333-333333333333";
const gasto=(amount,mas)=>Object.assign({id:ID,date:"2026-12-20T09:00:00.000Z",amount,merchant:"Café Sol",category:"restaurantes",source:"manual"},mas);
const fila=(e,at)=>({id:e.id,user_id:"u1",fecha:e.date,importe:e.amount,comercio:e.merchant,cat:e.category,source:e.source,no_card:false,created_at:new Date(at).toISOString()});
const edita=(s,a,b,at)=>Object.assign({},s,{expenses:s.expenses.map(x=>x.id===a.id?b:x)},c.lapidasAlEditar(s,c.expenseDeletionKey(a),c.expenseDeletionKey(b),at));
const con=(...expenses)=>({expenses,deleted:[],deletedAt:{}});
const que=(s,rows)=>{ const v=c.versionesDeGasto(s,s.expenses,rows); return {cambia:v.cambia.map(p=>p.buena.amount),gana:v.gana.map(p=>p.buena.amount),pierde:v.pierde.map(e=>e.amount)}; };
const es=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);
const NADA={cambia:[],gana:[],pierde:[]};
const viejo=gasto(12), mia=gasto(15), suya=gasto(18);

await test("la corrección que no llegó cambia la fila vieja; el día, igual que el importe",()=>{
  es(que(edita(con(viejo),viejo,mia,T),[fila(viejo,T-60000)]),{cambia:[15],gana:[],pierde:[]});
  const otroDia=gasto(12,{date:"2026-12-03T09:00:00.000Z"});
  es(que(edita(con(viejo),viejo,otroDia,T),[fila(viejo,T-60000)]),{cambia:[12],gana:[],pierde:[]});
});
await test("lo que ya está bien en la nube, lo que no está y lo de otro id no se tocan",()=>{
  const s=edita(con(viejo),viejo,mia,T);
  es(que(s,[fila(mia,T)]),NADA); es(que(s,[]),NADA);
  es(que(s,[fila(gasto(12,{id:"44444444-4444-4444-8444-444444444444"}),T-60000)]),NADA);
});
await test("si la fila es más nueva que la lápida (la volvió a poner otro móvil) o la lápida no tiene hora, no se toca",()=>{
  const s=edita(con(viejo),viejo,mia,T);
  es(que(s,[fila(viejo,T+60000)]),NADA);
  es(que(Object.assign({},s,{deletedAt:{}}),[fila(viejo,T-60000)]),NADA);
  es(que(s,[Object.assign(fila(viejo,T-60000),{created_at:null})]),NADA);
});
await test("los dos móviles corrigen el mismo gasto: queda uno, el último; con los relojes casi iguales, el de la nube",()=>{
  const s=edita(con(viejo),viejo,mia,T);
  es(que(s,[fila(suya,T-60000)]),{cambia:[],gana:[15],pierde:[]});
  es(que(s,[fila(suya,T+60000)]),{cambia:[],gana:[],pierde:[15]});
  es(que(s,[fila(suya,T-2000)]),{cambia:[],gana:[],pierde:[15]});
});
await test("un cargo del banco y un cambio solo de nombre no compiten: ahí no se decide nada",()=>{
  const b=gasto(12,{source:"ob",ent:"trade_republic"}), b2=gasto(15,{source:"ob",ent:"trade_republic"});
  es(que(edita(con(b),b,b2,T),[fila(gasto(18,{source:"ob"}),T-60000)]),NADA);
  const n=gasto(12,{merchant:"Desayuno"});
  es(que(edita(con(viejo),viejo,n,T),[fila(gasto(12,{merchant:"Bar"}),T-60000)]),NADA);
  // Con el importe corregido antes: la lápida es de aquello, no dice quién puso el nombre más tarde.
  const s=edita(con(viejo),viejo,mia,T), con1=e=>Object.assign({},s,{expenses:[e]});
  for(const at of [T-60000,T+1000]) es(que(con1(gasto(15,{merchant:"Desayuno"})),[fila(gasto(15,{merchant:"Bar"}),at)]),NADA);
  // Y si el banco ya se quedó con el apunte, su importe no lo discute una corrección a mano.
  for(const at of [T-60000,T+60000]) es(que(con1(gasto(15,{source:"ob",ent:"trade_republic"})),[fila(suya,at)]),NADA);
});
await test("aplicar: gana la de aquí (la otra queda retirada) o la de la nube (la de aquí sale); sin nada, el mismo estado",()=>{
  const s=edita(con(viejo,gasto(9,{id:"otro",merchant:"Pan"})),viejo,mia,T);
  const gana=c.aplicaVersiones(s,c.versionesDeGasto(s,s.expenses,[fila(suya,T-60000)]));
  es(gana.expenses.map(e=>e.amount),[15,9]);
  assert.ok(gana.deleted.includes(c.expenseDeletionKey(suya)));
  const pierde=c.aplicaVersiones(s,c.versionesDeGasto(s,s.expenses,[fila(suya,T+60000)]));
  es(pierde.expenses.map(e=>e.amount),[9]);
  assert.equal(c.aplicaVersiones(s,{cambia:[],gana:[],pierde:[]}),s);
});
await test("la fila de la nube retirada por una lápida antigua (sin id) no gana: el gasto de aquí se queda",()=>{
  const s=edita(con(viejo),viejo,mia,T), k=c.keyOfExpenseLegacy(suya);
  const con2=Object.assign({},s,{deleted:s.deleted.concat(k),deletedAt:Object.assign({},s.deletedAt,{[k]:T+70000})});
  es(que(con2,[fila(suya,T+60000)]),NADA);
});
await test("si gana el día de aquí, el del otro no se retira: un móvil sin actualizar se quedaba sin el gasto",()=>{
  const mio=gasto(12,{date:"2026-12-03T09:00:00.000Z"}), suyo=gasto(12,{date:"2026-12-05T09:00:00.000Z"}), s=edita(con(viejo),viejo,mio,T);
  const v=c.versionesDeGasto(s,s.expenses,[fila(suyo,T-60000)]), r=c.aplicaVersiones(s,v);
  es(v.gana.map(p=>p.buena.date.slice(8,10)),["03"]); es(r.expenses.map(e=>e.date.slice(8,10)),["03"]);
  assert.ok(!r.deleted.includes(c.expenseDeletionKey(suyo))); assert.ok(!r.deleted.includes(c.expenseDeletionKey(mio)));
});
await test("dos móviles que resuelven a la vez al revés no se quedan sin el gasto",()=>{
  const A=edita(con(viejo),viejo,mia,T), B=edita(con(viejo),viejo,suya,T+20000);
  // Cada uno leyó la fila del otro, y con los relojes movidos los dos creen ir por delante.
  for(const [ta,tb] of [[0,0],[0,1],[1,0],[0,900],[900,0]]){
    const T2=T+90000;
    const a=c.aplicaVersiones(A,c.versionesDeGasto(A,A.expenses,[fila(suya,T-60000)]),T2+ta);
    const b=c.aplicaVersiones(B,c.versionesDeGasto(B,B.expenses,[fila(mia,T-60000)]),T2+tb);
    const u=c.unionPorHora(a.deleted,a.deletedAt,b.deleted,b.deletedAt).lista;
    const quedan=[mia,suya].filter(e=>!u.includes(c.expenseDeletionKey(e))).map(e=>e.amount);
    assert.ok(quedan.length>=1,"con "+ta+" y "+tb+" ms no queda ninguno");
    if(ta!==tb) es(quedan,[ta>tb?15:18]);
  }
});
/* El segundo móvil, que ya tenía el gasto: la fila corregida baja con su mismo id. Con el mismo importe se
   funden en una, y se quedaba la fecha de aquí: retirada por la lápida, el gasto no salía ni recargando. */
const baja=(s,rows)=>{ const del=c.expenseDeletedSet(s), inc=rows.map(r=>c.expenseFromRow(r)).filter(e=>!c.expenseIsTombstoned(e,del));
  const m=c.mergeExpensesFromCloud(s.expenses,inc,T,del); return Object.assign({},s,{expenses:m.list,cambia:m.changed}); };
const seVe=s=>s.expenses.filter(e=>!c.expenseIsTombstoned(e,c.expenseDeletedSet(s))).map(e=>e.merchant+":"+e.amount+"@"+String(e.date).slice(8,10));
const aDia=(e,d)=>Object.assign({},e,{date:"2026-12-"+d+"T09:00:00.000Z"});
for(const [que,base] of [["a mano",viejo],["del aviso del móvil",gasto(12,{source:"macrodroid"})],["del banco",gasto(12,{source:"ob",ent:"trade_republic"})]])
  await test("el día cambiado en el otro móvil se ve aquí, una vez: apunte "+que,()=>{
    const nueva=aDia(base,"03"), s=Object.assign(con(base),c.lapidaPon({},c.expenseDeletionKey(base),T));
    const enTabla=Object.assign(fila(nueva,T),{source:c.expenseSourceForCloud(nueva)}), una=baja(s,[enTabla]);
    es(seVe(una),["Café Sol:12@03"]);
    const otra=baja(una,[enTabla]);
    es(seVe(otra),["Café Sol:12@03"]); assert.equal(otra.cambia,false,"releer lo mismo no reescribe");
  });
await test("un cargo del banco que se contabiliza otro día sigue en el suyo si nadie lo ha corregido",()=>{
  const b=gasto(12,{source:"ob",ent:"trade_republic"}), nueva=aDia(b,"03");
  es(seVe(baja(con(b),[Object.assign(fila(nueva,T),{source:c.expenseSourceForCloud(nueva)})])),["Café Sol:12@20"]);
});
await test("los gastos llegan antes que la lápida del otro móvil: ni desaparece ni se dobla al llegar",()=>{
  const nueva=aDia(viejo,"03"), una=baja(con(viejo),[fila(nueva,T)]);
  es(seVe(una),["Café Sol:12@03"]);
  es(seVe(Object.assign({},una,c.lapidaPon({},c.expenseDeletionKey(viejo),T))),["Café Sol:12@03"]);
});
await test("el día corregido aquí no lo deshace una lectura con la fila vieja, y lo borrado sigue borrado",()=>{
  const mio=aDia(viejo,"03");
  es(seVe(baja(edita(con(viejo),viejo,mio,T),[fila(viejo,T-60000)])),["Café Sol:12@03"]);
  es(seVe(baja(Object.assign(con(viejo),c.lapidaPon({},c.expenseDeletionKey(viejo),T)),[fila(viejo,T-60000)])),[]);
});
console.log(total+" pruebas"+(fallos?", "+fallos+" FALLOS":""));
if(fallos) process.exit(1);
