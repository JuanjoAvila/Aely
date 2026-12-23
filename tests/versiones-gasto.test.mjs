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
  assert.equal(c.aplicaVersiones(s,{cambia:[],gana:[],hueco:[],pierde:[]}),s);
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
/* DOS COMPRAS IGUALES SON DOS (23/12/2026). Mismo día, importe y comercio en otro banco, en otra cuenta o dos
   veces en la misma. Se corre el bloque real de la bajada contra una tabla con su clave primaria y su índice
   único, y se comparan los ids: el total puede cuadrar con la fila equivocada. */
const main=read("src/modules/11-app-main.js"), gastosJs=read("src/modules/04-tab-gastos.js");
const p0=main.indexOf("      const delSet=expenseDeletedSet("), p1=main.indexOf("        const rec=reconcileObDupes",p0);
const editaJs=gastosJs.match(/let upd=Object\.assign\(\{\},orig,\{merchant:merch[\s\S]*?if\(newDay!==origDay\) upd\.date=newDay;[^\n]*\n[^\n]*/);
assert.ok(p0>0&&p1>p0&&editaJs,"no se encuentran los bloques reales");
const corrige=(s,id,importe,dia)=>{ const orig=s.expenses.find(e=>e.id===id), origDay=orig.date.slice(0,10);
  const upd=new Function("orig","merch","signed","cat","newDay","origDay","state","ranuraLibre","borradosPorSubir","esFilaDeBanco","ordinalPropio","gastoCorregido",editaJs[0]+"\nreturn upd;")(orig,orig.merchant,importe||orig.amount,orig.category,dia||origDay,origDay,s,c.ranuraLibre,c.borradosPorSubir,c.esFilaDeBanco,c.ordinalPropio,c.gastoCorregido);
  return edita(s,orig,upd,T); };
const alta=(tabla,e,ms)=>{ const f=Object.assign(fila(e,ms||T),{source:c.expenseSourceForCloud(e)});
  if(!tabla.some(r=>r.id===f.id||Date.parse(r.fecha)===Date.parse(f.fecha)&&r.importe===f.importe&&r.comercio===f.comercio)) tabla.push(f); };
const sube=tabla=>p=>{ const i=tabla.findIndex(r=>r.id===p.mia.id); if(i>=0) tabla.splice(i,1); alta(tabla,p.buena); };
// Del banco y los avisos: solo se toma la cifra de la nube si es seguro que es el mismo apunte.
const banco={source:"ob",ent:"caixa",obAcc:"a1"};
for(const [nombre,mio,suyo,toma] of [["sin referencia, corregido aquí",banco,{},true],["con la misma referencia ya se funden",Object.assign({extId:"R1"},banco),{},false],
  ["a mano aquí y del banco en la nube",{source:"manual"},banco,false],["del banco aquí y a mano en la nube",banco,{source:"manual"},false],["de un aviso aquí y del banco en la nube",{source:"macrodroid",ent:"caixa"},{source:"ob"},false]])
  await test("corregido en los dos, "+nombre+": "+(toma?"toma la cifra de la nube":"no se toca"),()=>{
    const e=gasto(15,Object.assign({cifraEditAt:T-60000},mio)), x=gasto(17,Object.assign({},mio,suyo)), s={expenses:[e],deleted:[c.keyOfExpense(gasto(12,mio))],deletedAt:{[c.keyOfExpense(gasto(12,mio))]:T-60000}};
    const v=c.versionesDeGasto(s,s.expenses,[Object.assign(fila(x,T),{source:c.expenseSourceForCloud(x)})]);
    assert.deepEqual([v.cambia.length,v.gana.length,v.pierde.length,Array.from(v.hueco,p=>p.buena.amount).join()],[0,0,0,toma?"17":""]); });
const NOMBRES=["expenseDeletedSet","expensesFromRows","expenseFromRow","expenseIsTombstoned","keyOfExpense","isExpenseUuid","expenseRenameKey","expenseKnownIdentity","obOrdinalOf","mcLocalEsDeDatos","versionesDeGasto","aplicaVersiones","adoptaHueco","expenseIdentityScopes","expenseMergeKey","keepCategoryChoices","mergeExpensesFromCloud","fusionarGemelos","quitaPublicidadNoti"];
// `subeVersion`: null es sin red. Devuelve el estado como queda en el móvil.
function lee(s,tabla,subeVersion){
  s=Object.assign({_historyOwner:"u1"},s); const ses={user:{id:"u1"}}, rows=JSON.parse(JSON.stringify(tabla)), altas=[];
  const x=Object.assign({stateRef:{get current(){ return s; }},set:f=>{ s=f(s); },rows,readProof:{valid:true,userId:"u1"},readOwner:"u1",readDu:"u1",sessionRef:{current:ses},readSession:ses,
    readStartedAt:T+60000,cloudGemelos:[],cloud:{},ps:1,wS:{current:1},unaSubida:()=>()=>{},subeVersion:subeVersion||(()=>{}),subirGastosEnLotes:l=>altas.push(...l)});
  new Function(...NOMBRES,...Object.keys(x),main.slice(p0,p1)+"\nreturn base; },false);")(...NOMBRES.map(n=>c[n]),...Object.values(x));
  altas.forEach(e=>alta(tabla,e)); return s; }
const ids=s=>s.expenses.filter(e=>!c.expenseIsTombstoned(e,c.expenseDeletedSet(s))).map(e=>e.id.slice(-1)+":"+e.amount+"@"+String(e.date).slice(8,10)).sort();
const N=n=>ID.slice(0,-1)+n, U=[["a mano",{},{}],["en otro banco",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},{source:"ob",ent:"bbva",obAcc:"b1",extId:"R2"}],
  ["en otra cuenta del mismo banco, sin referencia",{source:"ob",ent:"caixa",obAcc:"a1"},{source:"ob",ent:"caixa",obAcc:"a2"}],
  ["en la misma cuenta, otra referencia",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},{source:"ob",ent:"caixa",obAcc:"a1",extId:"R2",obOrd:2}],
  ["en la misma cuenta, referencia solo en una",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},{source:"ob",ent:"caixa",obAcc:"a1",obOrd:2}],
  ["sin cuenta ni referencia",{source:"ob",ent:"trade_republic"},{source:"ob",ent:"trade_republic",obOrd:2}]];
for(const [que,m1,m2] of U) for(const red of [true,false]) for(const [cambio,importe,dia,junto] of [["día",0,"2026-12-03",false],["importe",15,"",false],["día",0,"2026-12-03",true],["importe",15,"",true]])
  await test("dos iguales "+que+": corregir el "+cambio+(junto?" de las dos":" de una hasta igualarla a la otra")+(red?"":", sin red"),()=>{
    const uno=gasto(12,Object.assign({id:N(1)},m1)), dos=gasto(junto||dia?12:15,Object.assign({id:N(2)},m2));
    if(!junto){ delete dos.obOrd; if(dia) dos.date=dia; }   // en su sitio no había otra: es la primera de ese día
    else dos.date=new Date(Date.parse(dos.date)+1).toISOString();
    const tabla=[]; [uno,dos].forEach(e=>alta(tabla,e,T-86400000)); assert.equal(tabla.length,2);
    let A=con(...tabla.map(r=>c.expenseFromRow(r))), B=JSON.parse(JSON.stringify(A));
    for(const id of junto?[N(1),N(2)]:[N(1)]){ A=corrige(A,id,importe,dia); if(red) sube(tabla)({mia:{id},buena:A.expenses.find(e=>e.id===id)}); }
    const pon=sube(tabla), d=dia?"03":"20", x=importe||12, quiere=["1:"+x+"@"+d,"2:"+x+"@"+d];
    A=lee(A,tabla,pon); A=lee(A,tabla,pon); es(ids(A),quiere);
    es(tabla.map(r=>r.id.slice(-1)).sort(),["1","2"]);
    B=lee(B,tabla,pon); Object.assign(B,{deleted:A.deleted,deletedAt:A.deletedAt}); B=lee(B,tabla,pon); B=lee(B,tabla,pon); es(ids(B),quiere);
    es(ids(lee(Object.assign(con(),{deleted:A.deleted,deletedAt:A.deletedAt}),tabla,pon)),quiere);
  });
await test("la ranura: la misma referencia es el mismo cargo y un aviso que se funde con el banco se queda como estaba",()=>{
  const b=m=>gasto(12,Object.assign({id:N(1),source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},m)), otra=b({id:N(2)});
  assert.equal(c.ranuraLibre([otra],b({date:"2026-12-03"}),b()).obOrd,undefined);
  const aviso=gasto(12,{id:N(1),source:"macrodroid"});
  assert.equal(c.ranuraLibre([otra],aviso,aviso),aviso);
  // Al revés, el del banco no se funde con el aviso de OTRO banco conocido.
  assert.equal(c.ranuraLibre([gasto(12,{id:N(2),source:"macrodroid"})],b(),b({obAcc:undefined})).obOrd,2);
  const solo=b(); assert.equal(c.ranuraLibre([solo,gasto(9,{id:N(2)})],solo,solo),solo);
});
await test("con el mismo id pero otro banco, otra cuenta u otra referencia, la fila de la nube no se cambia",()=>{
  const b=m=>gasto(12,Object.assign({source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},m)), corregido=m=>b(Object.assign({amount:15},m));
  const s=m=>Object.assign(con(corregido(m)),{deleted:[c.keyOfExpense(b())],deletedAt:{[c.keyOfExpense(b())]:T}}), enTabla=[Object.assign(fila(b(),T-60000),{source:c.expenseSourceForCloud(b())})];
  for(const m of [{ent:"bbva"},{obAcc:"a2"},{extId:"R2"}]) es(que(s(m),enTabla),NADA);
  for(const m of [{},{obAcc:undefined},{extId:undefined},{extId:"R2",obPendingRef:"R1"}]) es(que(s(m),enTabla),{cambia:[15],gana:[],pierde:[]});
});
await test("el repetido ya retirado no vuelve porque su fila cambie de día",()=>{
  const b=gasto(12,{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"}), nueva=aDia(b,"03"), s=con(b);
  s.deleted=[c.obAbsorptionKey(b)]; es(seVe(s),[]);
  es(seVe(baja(s,[Object.assign(fila(nueva,T),{source:c.expenseSourceForCloud(nueva)})])),[]);
});
await test("los dos corrigen el día y la subida de aquí no sale: el de aquí se queda y se vuelve a intentar",()=>{
  const mio=aDia(viejo,"03"), suyo=aDia(viejo,"05"), tabla=[fila(suyo,T-60000)]; let veces=0;
  let s=edita(con(viejo),viejo,mio,T);
  for(let i=0;i<2;i++){ s=lee(s,tabla,()=>{ veces++; }); es(ids(s),["3:12@03"]); }
  assert.equal(veces,2); s=lee(s,tabla,sube(tabla)); s=lee(s,tabla,()=>{ veces++; });
  es(ids(s),["3:12@03"]); assert.equal(tabla[0].fecha.slice(8,10),"03"); assert.equal(veces,2);
});
await test("al escribir encima de una fila más nueva se retira su cifra con la hora de esa fila, aunque este reloj atrase",()=>{
  const b=(amount,mas)=>gasto(amount,Object.assign({source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},mas)), de=b(12), a=b(15,{cifraEditAt:T}), nace=Date.now()+3600000;
  const s=edita(con(de),de,a,T), en=at=>[Object.assign(fila(de,at),{source:c.expenseSourceForCloud(de)})], v=c.versionesDeGasto(s,s.expenses,en(nace)); assert.equal(v.cambia.length,1);
  const r=c.aplicaVersiones(s,v), k=c.expenseDeletionKey(de), k2=c.expenseDeletionKey(a);
  assert.ok(r.deleted.includes(k)&&!r.deleted.includes(k2)); assert.ok(r.deletedAt[k]>=nace); assert.ok(r.deletedAt[k2]>r.deletedAt[k]);
  const antes=c.versionesDeGasto(s,s.expenses,en(T-60000)); assert.equal(antes.cambia.length,1); assert.equal(c.aplicaVersiones(s,antes),s);
});
console.log(total+" pruebas"+(fallos?", "+fallos+" FALLOS":""));
if(fallos) process.exit(1);
