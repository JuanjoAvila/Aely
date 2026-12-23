/* DOS MÓVILES SIN RED CORRIGEN A LA VEZ DOS COMPRAS IGUALES (23/12/2026). Cada uno mueve la suya al mismo
   importe o día y, al volver la red, la segunda en llegar chocaba con la primera: su fila vieja ya estaba
   borrada, el alta se ignoraba y se perdía una compra. Aquí corren la cola, la bajada y la nube REALES de cada
   móvil contra una tabla común con su clave primaria, su índice único y su reloj. Se comparan los ids: el
   total puede cuadrar con la fila equivocada. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {createLogicSandbox,extractPureLogicSource} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
const app=new vm.Script(extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)));
const main=read("src/modules/11-app-main.js"), p0=main.indexOf("      const delSet=expenseDeletedSet("), p1=main.indexOf("        const rec=reconcileObDupes",p0);
const colaJs=(read("src/modules/04-tab-gastos.js").match(/^  editCola\.current\.(lista|adopta)=.*$/gm)||[]).join("\n");
const editaJs=read("src/modules/04-tab-gastos.js").match(/let upd=Object\.assign\(\{\},orig,\{merchant:merch[\s\S]*?if\(newDay!==origDay\) upd\.date=newDay;[^\n]*\n[^\n]*/);
assert.ok(p0>0&&p1>p0&&editaJs,"no se encuentran los bloques reales");
/* EL MÓVIL SIN ACTUALIZAR ("V") es el código publicado en la 4.26.337, no una imitación: la lógica, el bloque de la
   bajada y la línea que corrige, en `helpers/lector-337.txt`. En una familia conviven las dos versiones y lo que
   escribe la nueva ("N") lo tiene que leer bien la otra. */
const L337=read("tests/helpers/lector-337.txt").split("\n/* ===== */\n"); assert.equal(L337.length,3);
const VER={N:{app,bloque:main.slice(p0,p1),editaJs:editaJs[0],colaJs,copias:[],usadas:0},V:{app:new vm.Script(L337[0]),bloque:L337[1],editaJs:L337[2],colaJs:"",copias:[],usadas:0}};
let total=0,fallos=0;
async function test(name,fn){ try{ await fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n").slice(0,14).join("\n  ")); } }
const es=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);

const T=Date.parse("2026-12-22T10:00:00.000Z"), copia=x=>JSON.parse(JSON.stringify(x)), espera=n=>n?new Promise(r=>setTimeout(r,n)):null;
// La tabla: clave primaria, índice único y la hora del servidor. Cada escritura es atómica, como en la base.
function tablaNueva(){
  const filas=[]; let reloj=T-86400000;
  const hora=()=>new Date(reloj+=1000).toISOString(), iso=v=>new Date(v).toISOString();
  const choca=f=>filas.some(r=>r!==f&&(r.id===f.id||r.user_id===f.user_id&&r.fecha===f.fecha&&r.importe===f.importe&&r.comercio===f.comercio));
  const unico={code:"23505",message:"duplicate key value violates unique constraint"};
  return {filas, adelanta:ms=>{ reloj=ms; }, corre(q){
    const casan=()=>filas.filter(r=>q.conds.every(([k,v])=>k==="fecha"?iso(r.fecha)===iso(v):r[k]===v));
    if(q.op==="select") return {data:copia(casan()),error:null};
    if(q.op==="delete"){ const v=casan(); v.forEach(r=>filas.splice(filas.indexOf(r),1)); return {data:copia(v),error:null}; }
    if(q.op==="update"){ const v=casan(), r=v[0]; if(!r) return {data:[],error:null};
      const n=Object.assign({},r,copia(q.val)); n.fecha=iso(n.fecha); if(n.created_at==="now") n.created_at=hora();
      filas.splice(filas.indexOf(r),1); if(choca(n)){ filas.push(r); return {data:null,error:unico}; } filas.push(n); return {data:[copia(n)],error:null}; }
    const nuevas=[];
    for(const f of [].concat(q.val)){ const n=Object.assign({ingest_event_id:null,nota:null,nota_edit:false,importe_orig:null,divisa:null,ob_name:null},copia(f),{fecha:iso(f.fecha),created_at:hora()});
      if(filas.some(r=>r.user_id===n.user_id&&r.fecha===n.fecha&&r.importe===n.importe&&r.comercio===n.comercio)) continue;
      if(choca(n)) return {data:null,error:unico}; nuevas.push(n); }
    filas.push(...nuevas); return {data:copia(nuevas),error:null};
  }};
}
const NOMBRES=["expenseDeletedSet","expensesFromRows","expenseFromRow","expenseIsTombstoned","keyOfExpense","isExpenseUuid","expenseRenameKey","expenseKnownIdentity","obOrdinalOf","mcLocalEsDeDatos","versionesDeGasto","aplicaVersiones","adoptaHueco","expenseIdentityScopes","expenseMergeKey","keepCategoryChoices","mergeExpensesFromCloud","fusionarGemelos","quitaPublicidadNoti","subeVersion","subirGastosEnLotes"];
let relojMovil=T;
// Cargar la app es lo que tarda: cada copia se reutiliza de una prueba a otra.
function copiaDeLaApp(v){
  if(v.usadas===v.copias.length){ const c={sb:createLogicSandbox(),from:null};
    c.sb.window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:"u1"},expires_at:9e9}},error:null}),onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; }},from:x=>c.from(x)})};
    v.app.runInNewContext(c.sb); v.copias.push(c); }
  return v.copias[v.usadas++];
}
/* Un móvil: su código, su estado y su cola. `n.red`; `n.paso(q)` se llama antes de cada petición (para meter
   ahí lo que haga otro) y puede devolver "cae" (no llega) o "sinAcuse" (se guarda, pero la respuesta se pierde).
   `cual`: "N", este código; "V", la 4.26.337. */
function movil(tabla,gastos,tarda,cual){
  const v=VER[cual||"N"];
  const n={red:true,paso:null,eventos:[],escrituras:0,s:{expenses:copia(gastos),deleted:[],deletedAt:{},_historyOwner:"u1"}};
  const manda=async q=>{ await espera(tarda||0); const p=n.paso&&await n.paso(q); if(!n.red||p==="cae") return {data:null,error:{message:"TypeError: Failed to fetch"}};
    if(q.op!=="select") n.escrituras++;
    const r=tabla.corre(q); await espera(tarda||0); return p==="sinAcuse"?{data:null,error:{message:"TypeError: Failed to fetch"}}:r; };
  const from=nombre=>{ const q={op:"select",conds:[],val:null}, h={
    select(){ return h; },eq(k,v){ q.conds.push([k,v]); return h; },order(){ return h; },limit(){ return h; },
    update(v){ q.op="update";q.val=v; return h; },delete(){ q.op="delete"; return h; },upsert(v){ q.op="alta";q.val=v; return h; },insert(v){ q.op="alta";q.val=v; return h; },
    then(ok,ko){ if(nombre!=="expenses"){ if(q.val) n.eventos.push(q.val.message); return Promise.resolve({data:[],error:null}).then(ok,ko); } return manda(q).then(ok,ko); }}; return h; };
  const c=copiaDeLaApp(v), sb=c.sb; c.from=from; n.app=sb; n.cloud=vm.runInContext("cloud",sb);
  const set=f=>{ n.s=f(n.s); };
  const colaNueva=()=>{ const cola={pend:[],fin:Promise.resolve()};
    new Function("editCola","renameState","set","adoptaHueco",v.colaJs)({current:cola},{get current(){ return n.s; }},set,sb.adoptaHueco); return cola; };
  n.cola=colaNueva();
  n.corrige=function(id,importe,dia,mas,nombre){ const s=n.s, orig=s.expenses.find(e=>e.id===id), origDay=orig.date.slice(0,10);
    let upd=new Function("orig","merch","signed","cat","newDay","origDay","state","ranuraLibre","borradosPorSubir","esFilaDeBanco","ordinalPropio","gastoCorregido","Date",v.editaJs+"\nreturn upd;")(orig,nombre||orig.merchant,importe||orig.amount,orig.category,dia||origDay,origDay,s,sb.ranuraLibre,sb.borradosPorSubir,sb.esFilaDeBanco,sb.ordinalPropio,sb.gastoCorregido,{now:()=>relojMovil+1000});
    upd=Object.assign({},upd,mas); if(nombre&&orig.source==="ob"&&upd.obName==null) upd.obName=orig.merchant; const dudosa=!!sb.edicionDudosa&&sb.edicionDudosa(s,orig,upd);
    n.s=Object.assign({},s,{expenses:s.expenses.map(x=>x.id===id?upd:x)},sb.lapidasAlCorregir?sb.lapidasAlCorregir(s,orig,upd,relojMovil+=1000,dudosa):sb.lapidasAlEditar(s,sb.expenseDeletionKey(orig),sb.expenseDeletionKey(upd),relojMovil+=1000,dudosa));
    n.cola.pend.push({orig,upd,owner:"u1",dudosa}); return sb.subeEdicionesDeGasto(n.cola); };
  n.vuelveLaRed=()=>{ n.red=true; return sb.subeEdicionesDeGasto(n.cola); };
  n.cierra=()=>{ n.cola=colaNueva(); n.s=copia(n.s); };
  n.lee=async function(){ const ses={user:{id:"u1"}}, pend=[], rows=copia(tabla.filas);
    const x={stateRef:{get current(){ return n.s; }},set,rows,readProof:{valid:true,userId:"u1"},readOwner:"u1",readDu:"u1",sessionRef:{current:ses},readSession:ses,readStartedAt:relojMovil+60000,cloudGemelos:[],cloud:n.cloud,ps:1,wS:{current:1},unaSubida:()=>()=>{}};
    const f=NOMBRES.map(k=>/^(subeVersion|subirGastosEnLotes)$/.test(k)?(...a)=>{ const p=sb[k](...a); pend.push(p); return p; }:sb[k]);
    new Function(...NOMBRES,...Object.keys(x),v.bloque+"\nreturn base; },false);")(...f,...Object.values(x)); await Promise.all(pend); };
  n.ids=()=>n.s.expenses.filter(e=>!sb.expenseIsTombstoned(e,sb.expenseDeletedSet(n.s))).map(e=>e.id.slice(-1)+":"+e.amount+"@"+String(e.date).slice(8,10)).sort();
  n.recibe=otro=>{ const u=sb.unionPorHora(n.s.deleted,n.s.deletedAt,otro.s.deleted,otro.s.deletedAt); n.s=Object.assign({},n.s,{deleted:u.lista,deletedAt:u.at}); };
  return n;
}
const N=n=>"33333333-3333-4333-8333-33333333333"+n;
const compra=(n,mas)=>Object.assign({id:N(n),date:"2026-12-20T09:00:00.00"+(n-1)+"Z",amount:12,merchant:"Café Sol",category:"restaurantes",source:"manual"},mas);
const enTabla=t=>t.filas.map(r=>r.id.slice(-1)+":"+r.importe+"@"+r.fecha.slice(8,10)).sort();
/* Los dos móviles parten de lo mismo. `corrigen(A,B)` va sin red; `vuelven(A,B)` dice en qué orden suben. Después
   cada uno lee tres veces y se pasan las lápidas, y se instala un tercero. */
async function siembra(gastos,tarda,vA,vB){ VER.N.usadas=VER.V.usadas=0; const tabla=tablaNueva(), A0=movil(tabla,[]);
  for(const g of gastos) await A0.cloud.addExpense(g,"u1"); assert.equal(tabla.filas.length,gastos.length); tabla.adelanta(T+3600000); relojMovil=T;
  const s=tabla.filas.map(r=>A0.app.expenseFromRow(r)); return {tabla,A:movil(tabla,s,tarda,vA),B:movil(tabla,s,tarda,vB)}; }
async function queda(m){ const {tabla,A,B}=m;
  for(let i=0;i<3;i++){ await A.lee(); await B.lee(); A.recibe(B); B.recibe(A); }
  await A.lee(); await B.lee(); const sale={nube:enTabla(tabla),A:copia(A.ids()),B:copia(B.ids())};
  for(const v of ["N","V"]){ const C=movil(tabla,[],0,v); C.recibe(A); await C.lee(); await C.lee(); sale["C"+v]=copia(C.ids()); }
  return sale; }
const acaba=async(m,quiere)=>es(await queda(m),{nube:quiere,A:quiere,B:quiere,CN:quiere,CV:quiere});
/* Con dos compras que no se sabe cuál es cuál (`gemelaDudosa`) no se arregla nada: con las dos versiones, y con una
   en cada móvil, tiene que quedar lo mismo que con la 4.26.337 en los dos. `caso(vA,vB)` devuelve los móviles.
   `masB`: lo que ve B ya actualizado cuando la 337 dejaba de enseñarle una compra. */
const como337=async (caso,masB)=>{ const v=await queda(await caso("V","V")); for(const [a,b] of ["NN","NV","VN"]) assert.deepEqual([a+b,await queda(await caso(a,b))],[a+b,masB&&b==="N"?Object.assign({},v,{B:masB}):v]); return v; };
const sinRed=m=>{ m.A.red=m.B.red=false; };
const ORDENES={"el primero antes":async m=>{ await m.A.vuelveLaRed(); await m.B.vuelveLaRed(); },"el segundo antes":async m=>{ await m.B.vuelveLaRed(); await m.A.vuelveLaRed(); },
  "a la vez":m=>Promise.all([m.A.vuelveLaRed(),m.B.vuelveLaRed()]),
  "con las dos apps cerradas":async m=>{ m.A.cierra(); m.B.cierra(); m.A.red=m.B.red=true; },
  "una cerrada y la otra no":async m=>{ m.A.cierra(); m.A.red=true; await m.B.vuelveLaRed(); }};
const PAREJAS=[["a mano",{},{}],["en otro banco",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},{source:"ob",ent:"bbva",obAcc:"b1",extId:"R2"}],
  ["en otra cuenta del mismo banco, sin referencia",{source:"ob",ent:"caixa",obAcc:"a1"},{source:"ob",ent:"caixa",obAcc:"a2"}],
  ["en la misma cuenta, otra referencia",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},{source:"ob",ent:"caixa",obAcc:"a1",extId:"R2",obOrd:2}],
  ["una a mano y otra del banco",{},{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"}]];
// Las que no se sabe cuál es cuál: aquí no se arregla nada, se quedan como en la 4.26.337.
const DUDOSAS=[["en la misma cuenta, sin referencia",{source:"ob",ent:"caixa",obAcc:"a1"},{source:"ob",ent:"caixa",obAcc:"a1",obOrd:2}],
  ["en la misma cuenta, referencia solo en una",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1",obPendingRef:"P1"},{source:"ob",ent:"caixa",obAcc:"a1",obOrd:2}],
  ["sin cuenta ni referencia",{source:"ob",ent:"trade_republic"},{source:"ob",ent:"trade_republic",obOrd:2}],
  ["de dos avisos",{source:"macrodroid",ent:"trade_republic"},{source:"macrodroid",ent:"trade_republic"}],
  ["de un aviso y otra del banco",{source:"macrodroid",ent:"trade_republic"},{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"}]];

for(const [que,m1,m2] of PAREJAS.concat(DUDOSAS)) for(const [cambio,importe,dia] of [["importe",15,""],["día",0,"2026-12-03"]]) for(const orden of Object.keys(ORDENES)){
  const dudosa=DUDOSAS.some(p=>p[0]===que), caso=async(vA,vB)=>{
    const m=await siembra([compra(1,m1),compra(2,m2)],orden==="a la vez"?1:0,vA,vB); sinRed(m);
    await m.A.corrige(N(1),importe,dia); await m.B.corrige(N(2),importe,dia); await ORDENES[orden](m); return m; };
  await test("dos compras iguales "+que+", cada móvil corrige el "+cambio+" de una: "+orden+(dudosa?", como en la 337":""),async()=>{
    if(dudosa) return como337(caso); const x=importe||12, d=dia?"03":"20"; await acaba(await caso(),["1:"+x+"@"+d,"2:"+x+"@"+d]); });
}
// Importes distintos a la misma hora: ninguna del banco lleva ordinal hasta que acaban iguales.
const otra=(m2,mas)=>compra(2,Object.assign({amount:13,date:compra(1).date},m2,{obOrd:undefined},mas));
for(const [que,m1,m2] of PAREJAS.concat(DUDOSAS)) for(const orden of Object.keys(ORDENES)){
  const dudosa=DUDOSAS.some(p=>p[0]===que), caso=async(vA,vB)=>{ const m=await siembra([compra(1,m1),otra(m2)],orden==="a la vez"?1:0,vA,vB); sinRed(m);
    await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); await ORDENES[orden](m); return m; };
  await test("dos compras de importe distinto "+que+" que acaban iguales: "+orden+(dudosa?", como en la 337":""),async()=>{
    // Con las dos apps cerradas la 2 se queda sin fila en la nube, y a B no le salía la 1.
    if(dudosa) await como337(caso,orden==="con las dos apps cerradas"&&!m1.extId&&m1.source==="ob"?["1:15@20","2:15@20"]:null); else await acaba(await caso(),["1:15@20","2:15@20"]); });
}
const [MANO,,,BANCO]=PAREJAS;
await test("el hueco que se elige tampoco es el de otra compra de aquí que aún no ha subido",async()=>{
  const m=await siembra([compra(1),otra()]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await A.vuelveLaRed();
  B.s.expenses.push(compra(3,{date:"2026-12-20T09:00:00.001Z",amount:15})); await B.corrige(N(2),15); await B.vuelveLaRed();
  await acaba(m,["1:15@20","2:15@20","3:15@20"]);
});

/* EL CORTE, en cada petición: o no llega, o se guarda y se pierde la respuesta. Después vuelve la red, o se cierra
   la app y sube al leer. En ningún momento falta una de las dos en la tabla. */
for(const [que,m1,m2] of [MANO,BANCO]) for(const como of ["cae","sinAcuse"]) for(const cierra of [false,true]) for(let k=1;k<=6;k++)
  await test("corte en la petición "+k+" ("+como+") corrigiendo la segunda "+que+(cierra?", y se cierra la app":""),async()=>{
    const m=await siembra([compra(1,m1),otra(m2)]), {A,B,tabla}=m; let van=0; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(2),15); await A.vuelveLaRed();
    B.paso=()=>{ assert.equal(tabla.filas.length,2,"entre dos peticiones falta una compra"); return ++van===k?como:null; };
    await B.vuelveLaRed(); assert.equal(tabla.filas.length,2,"tras el corte falta una compra"); B.paso=null;
    if(cierra) B.cierra(); else await B.vuelveLaRed(); await acaba(m,["1:15@20","2:15@20"]);
  });

await test("tres móviles corrigen a la vez tres compras a la misma hora",async()=>{
  for(const [,m1,m2] of [MANO,BANCO]){ const m=await siembra([compra(1,m1),otra(m2),otra(m2,Object.assign({id:N(3),amount:14},m2.extId?{extId:"R3"}:null))],1); sinRed(m);
    const D=movil(m.tabla,m.A.s.expenses,1); D.red=false; await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); await D.corrige(N(3),15);
    await Promise.all([m.A,m.B,D].map(x=>x.vuelveLaRed())); m.A.recibe(D); await acaba(m,["1:15@20","2:15@20","3:15@20"]);
    D.recibe(m.A); await D.lee(); await D.lee(); es(D.ids(),["1:15@20","2:15@20","3:15@20"]); }
});

/* UN MÓVIL SIN ACTUALIZAR borra y da de alta. Si va antes, la nueva se aparta; si ya dejó fuera la suya, al
   actualizarse la recupera. */
const aLaAntigua=(m,x,id)=>{ const e=x.s.expenses.find(g=>g.id===id), f=x.app.filaDeGasto(e,"u1",true,true,true); m.tabla.corre({op:"delete",conds:[["id",id]]}); m.tabla.corre({op:"alta",conds:[],val:f}); x.cierra(); };
await test("el móvil sin actualizar sube antes: la nueva se aparta",async()=>{
  for(const [,m1,m2] of [MANO,BANCO]){ const m=await siembra([compra(1,m1),otra(m2)]); sinRed(m); await m.A.corrige(N(1),15); await m.B.corrige(N(2),15);
    aLaAntigua(m,m.A,N(1)); m.A.red=true; await m.B.vuelveLaRed(); await acaba(m,["1:15@20","2:15@20"]); }
});
await test("la que dejó fuera una versión anterior vuelve en la siguiente lectura",async()=>{
  const m=await siembra([compra(1),otra()]); sinRed(m); await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); await m.A.vuelveLaRed();
  aLaAntigua(m,m.B,N(2)); es(enTabla(m.tabla),["1:15@20"]); m.B.red=true; m.A.recibe(m.B); await acaba(m,["1:15@20","2:15@20"]);
});
await test("una igual que nadie ha corregido y no está en la tabla no se da por otra compra",async()=>{
  const m=await siembra([compra(1)]); m.B.s.expenses[0]=Object.assign({},m.B.s.expenses[0],{id:N(2)}); await m.B.lee(); es(enTabla(m.tabla),["1:12@20"]);
});
await test("el mismo cargo del banco ya subido con otro id: corregir el de aquí no lo dobla",async()=>{
  const R={source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"}, m=await siembra([compra(2,Object.assign({amount:15,date:compra(1).date},R))]);
  m.A.s.expenses=[compra(1,R)]; await m.A.corrige(N(1),15); es(enTabla(m.tabla),["2:15@20"]);
});
await test("un aviso corregido al importe del apunte del banco se funde con él y no deja su fila",async()=>{
  const m=await siembra([compra(1,{source:"macrodroid"}),compra(2,{source:"ob",ent:"trade_republic",amount:15,date:compra(1).date})]);
  await m.A.corrige(N(1),15); es(enTabla(m.tabla),["2:15@20"]);
});
await test("una corrección pendiente de otra cuenta no se escribe en esta",async()=>{
  const m=await siembra([compra(1)]), e=m.A.s.expenses[0]; assert.equal(await m.A.cloud.correctExpense(e,Object.assign({},e,{amount:15}),"u2"),null);
  assert.equal(m.A.escrituras,0); es(enTabla(m.tabla),["1:12@20"]);
});

/* LO QUE NO ES LA CIFRA. */
const extra=t=>t.filas.map(r=>[r.importe,r.cat,r.nota,r.source]);
for(const antes of [true,false]) await test("un móvil corrige el importe y el otro la categoría y la nota de la misma: "+(antes?"antes":"después"),async()=>{
  const m=await siembra([compra(1)]), {A,B}=m; A.red=false; await A.corrige(N(1),15);
  const g=Object.assign({},B.s.expenses[0],{category:"ocio",note:"cena",noteEdited:true}); if(!antes) await A.vuelveLaRed();
  await B.cloud.setExpenseCat(g,"ocio"); await B.cloud.setExpenseNote(g,"cena"); if(antes) await A.vuelveLaRed();
  es(extra(m.tabla),[[15,"ocio","cena","manual"]]);
});
await test("corregir importe, categoría y nota a la vez lo guarda todo, y el cargo de una deuda lo sigue siendo",async()=>{
  const m=await siembra([compra(1),otra(null,{merchant:"Cuota coche"})]), f=m.tabla.filas[1], era=f.source; f.source=era+"#deuda:d1"; const {A}=m; m.A.s.expenses[1]=A.app.expenseFromRow(f);
  await A.corrige(N(1),15,"",{category:"ocio",note:"cena",noteEdited:true}); await A.corrige(N(2),15);
  es(extra(m.tabla),[[15,"ocio","cena","manual"],[15,"restaurantes",null,"manual#deuda:d1"]]);
});
await test("un aviso con ordinal aquí y sin él en la nube conserva su origen al corregir el importe",async()=>{
  const m=await siembra([compra(1,{source:"macrodroid"})]), {A}=m; assert.equal(m.tabla.filas[0].source,"macrodroid"); A.s.expenses[0].obOrd=2;
  await A.corrige(N(1),15); es(extra(m.tabla),[[15,"restaurantes",null,"macrodroid"]]);
});
for(const [que,pone,sale] of [
  ["la categoría",{category:"ocio",catStale:["restaurantes"]},f=>f.cat==="ocio"],
  ["la categoría de la ficha",{category:"ocio",expenseEditPending:{category:"ocio"}},f=>f.cat==="ocio"],
  ["el 💳",{noCard:true,expenseEditPending:{noCard:true}},f=>f.no_card===true],
  ["la nota",{note:"cena",noteEdited:true,notePending:true},f=>f.nota==="cena"&&f.nota_edit===true],
  ["el recibo",{reciboId:"r1"},f=>/~recibo\.r1/.test(f.source)],
]) await test("lo elegido antes sin red y sin acuse sube con la corrección: "+que,async()=>{
  const m=await siembra([compra(1,{source:"ob",ent:"sabadell",bankRef:"r-1"})]), {A}=m;
  A.s=Object.assign({},A.s,{expenses:A.s.expenses.map(e=>Object.assign({},e,pone))});
  await A.corrige(N(1),15); es(enTabla(m.tabla),["1:15@20"]); assert.ok(sale(m.tabla.filas[0]),JSON.stringify(m.tabla.filas[0]));
});

/* LA MISMA COMPRA EN LOS DOS. */
await test("la misma compra corregida en los dos: queda una, con la última que llega",async()=>{
  const m=await siembra([compra(1)]); sinRed(m); await m.A.corrige(N(1),15); await m.B.corrige(N(1),17); await m.A.vuelveLaRed(); await m.B.vuelveLaRed(); await acaba(m,["1:17@20"]);
});
/* Lo del banco sin referencia y los avisos no llevan el id en su clave: cada móvil se quedaba con la suya y
   bajaba además la del otro, la misma compra dos veces. Queda una, la misma en todos. */
const SOLA=[["a mano",{}],["del banco, sin referencia",{source:"ob",ent:"caixa",obAcc:"a1"}],["del banco, sin cuenta ni referencia",{source:"ob",ent:"trade_republic"}],["de un aviso",{source:"macrodroid",ent:"trade_republic"}]];
const una=async m=>{ for(let i=0;i<3;i++){ await m.A.lee(); await m.B.lee(); m.A.recibe(m.B); m.B.recibe(m.A); } const q=enTabla(m.tabla); assert.equal(q.length,1,String(q)); await acaba(m,q); return q[0]; };
for(const [que,m1] of SOLA) for(const [cambio,a,b,salen] of [["el importe",[15,""],[17,""],["1:15@20","1:17@20"]],["el día",[0,"2026-12-03"],[0,"2026-12-05"],["1:12@03","1:12@05"]],["uno el importe y otro el día",[15,""],[0,"2026-12-05"],["1:15@20","1:12@05"]]])
  for(const orden of Object.keys(ORDENES)) await test("la misma compra "+que+" corregida en los dos ("+cambio+"), queda una: "+orden,async()=>{
    const m=await siembra([compra(1,m1)],orden==="a la vez"?1:0); sinRed(m); await m.A.corrige(N(1),...a); await m.B.corrige(N(1),...b);
    await ORDENES[orden](m); const q=await una(m); assert.ok(salen.includes(q),q); if(/antes$/.test(orden)) assert.equal(q,salen[orden==="el primero antes"?1:0]);
  });
for(const [que,m1] of SOLA) await test("la misma compra "+que+": gana la corrección más nueva aunque la vieja llegue primero, y conserva lo suyo",async()=>{
  // B corrigió antes y ya subió; la de A es posterior y sube al leer.
  const m=await siembra([compra(1,m1)]), {A,B}=m; A.red=false; await B.corrige(N(1),17); relojMovil=T+7200000; await A.corrige(N(1),15); A.cierra(); A.red=true; es(await una(m),"1:15@20");
  // Al revés: la de A es la vieja. Toma la cifra de la nube y no pierde la categoría ni la nota puestas aquí.
  const n=await siembra([compra(1,m1)]); n.A.red=false; await n.A.corrige(N(1),15,"",{category:"ocio",catStale:["bares"],note:"cena",noteEdited:true}); await n.B.corrige(N(1),17); n.A.cierra(); n.A.red=true; es(await una(n),"1:17@20");
  if(m1.source){ const e=n.A.s.expenses.find(x=>x.id===N(1)); es([e.category,e.note],["ocio","cena"]); }
});
await test("corregida en los dos, la que pierde no tapa la compra igual de otro banco ni la de otra cuenta",async()=>{
  for(const [m1,m2] of [[{source:"ob",ent:"caixa",obAcc:"a1"},{source:"ob",ent:"caixa",obAcc:"a2"}],[{source:"ob",ent:"caixa",obAcc:"a1"},{source:"ob",ent:"bbva",obAcc:"b1",extId:"R2"}]]){
    const m=await siembra([compra(1,m1),compra(2,Object.assign({amount:17,date:compra(1).date},m2))]), {A,B}=m; A.red=false; await B.corrige(N(1),17); relojMovil=T+7200000; await A.corrige(N(1),15); A.cierra(); A.red=true;
    await acaba(m,["1:15@20","2:17@20"]); }
});
await test("un móvil sin actualizar borra y da de alta justo cuando este iba a escribir: queda una",async()=>{
  for(const [,m1] of SOLA) for(const falta of [false,true]){ const m=await siembra([compra(1,m1)]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(1),17); let paso=0;
    const fila=B.app.filaDeGasto(B.s.expenses[0],"u1",true,true,true), alta=()=>m.tabla.corre({op:"alta",conds:[],val:fila}), baja=()=>m.tabla.corre({op:"delete",conds:[["id",N(1)]]});
    // `falta`: la primera lectura de A cae entre el borrado y el alta.
    A.paso=q=>{ if(falta){ if(++paso===1) baja(); else if(paso===2) alta(); } else if(q.op!=="select"&&!paso++){ baja(); alta(); } };
    await A.vuelveLaRed(); A.paso=null; B.cierra(); B.red=true; assert.equal(enTabla(m.tabla).length,1); await una(m); }
});
await test("con la cifra del otro no se deshace lo que se haya vuelto a corregir entretanto",async()=>{
  const {A}=await siembra([compra(1,SOLA[1][1])]), e=A.s.expenses[0], nube=Object.assign({},e,{amount:17}); assert.equal(A.app.adoptaHueco(A.s,Object.assign({},e,{amount:15}),nube,true),A.s);
  assert.equal(A.app.adoptaHueco(A.s,e,nube),A.s); assert.equal(A.app.adoptaHueco(A.s,e,nube,true).expenses[0].amount,17);
});
/* Borrar sin red deja el borrado en su cola y la lápida puesta, como `delExpense`; al volver la red se repite. */
const quita=(x,id)=>{ const e=x.s.expenses.find(g=>g.id===id), s=x.s; x.s=Object.assign({},s,{expenses:s.expenses.filter(g=>g.id!==id),borradosPend:x.app.borradosPendPon(s.borradosPend,[x.app.borradoPendiente(s,e)])},x.app.lapidaPon(s,x.app.expenseDeletionKey(e),relojMovil+=1000)); };
const repiteBorrados=x=>Promise.all(x.app.borradosPorSubir(x.s).map(b=>x.app.subirBorrado(b,f=>{ x.s=f(x.s); })));
for(const [que,m1,m2] of [["a mano",{},{}],["en otra cuenta",SOLA[1][1],Object.assign({},SOLA[1][1],{obAcc:"a2"})],["con otra referencia",BANCO[1],Object.assign({},BANCO[1],{extId:"R2"})],
  ["sin referencia",SOLA[1][1],SOLA[1][1]],["sin cuenta ni referencia",SOLA[2][1],SOLA[2][1]],["de dos avisos",SOLA[3][1],SOLA[3][1]]]) for(const delante of [false,true]){
  // El borrado sin subir no guarda su referencia: con otra igual en la misma cuenta también es dudosa.
  const dudosa=!!m1.source&&m2.obAcc!=="a2", fuera=delante?3:2, caso=async(vA,vB)=>{
    const m=await siembra([compra(1,m1),compra(2,Object.assign({},m2,{amount:13}))].concat(delante?[compra(3,Object.assign({},m2,{amount:13},m2.source?{obOrd:2}:null,m2.extId?{extId:"R3"}:null))]:[]),0,vA,vB);
    m.A.red=false; quita(m.A,N(fuera)); await m.A.corrige(N(1),13); await m.A.vuelveLaRed(); await repiteBorrados(m.A); m.B.recibe(m.A); return m; };
  await test("se borra una sin red y otra "+que+" se corrige a su cifra"+(delante?", con otra igual delante":"")+(dudosa?": como en la 337":": la borrada no vuelve"),async()=>{
    if(dudosa) return como337(caso); const m=await caso(); assert.equal(m.A.s.borradosPend.length,0); await acaba(m,["1:13@20"].concat(delante?["2:13@20"]:[])); });
}
await test("lo que dejó guardado la 4.26.337 al borrar una sin red y corregir otra a su cifra se lee al actualizar como allí",async()=>{
  for(const [m1,m2] of [[SOLA[1][1],SOLA[1][1]],[SOLA[2][1],SOLA[2][1]],[BANCO[1],Object.assign({},BANCO[1],{extId:"R2"})]]) await como337(async(vA,vB)=>{
    const m=await siembra([compra(1,m1),compra(2,Object.assign({},m2,{amount:13}))],0,"V",vB); m.A.red=false; quita(m.A,N(2)); await m.A.corrige(N(1),13);
    const s=m.A.s; m.A=movil(m.tabla,[],0,vA); m.A.s=copia(s); await repiteBorrados(m.A); m.B.recibe(m.A); return m; });
});
await test("a mano, corregir al importe de una borrada sin red no cambia la hora: la borrada volvería a la tabla",async()=>{
  const m=await siembra([compra(1),compra(2,{amount:13,date:compra(1).date})]); m.A.red=false; quita(m.A,N(2)); const hora=m.A.s.expenses.find(e=>e.id===N(1)).date; await m.A.corrige(N(1),13);
  assert.equal(m.A.s.expenses.find(e=>e.id===N(1)).date,hora); });
for(const [que,m1,m2] of PAREJAS.concat(DUDOSAS)){ const dudosa=DUDOSAS.some(p=>p[0]===que), caso=async(vA,vB)=>{ const m=await siembra([compra(1,m1),compra(2,Object.assign({},m2,{amount:13,obOrd:undefined}))],0,vA,vB);
    sinRed(m); await m.A.corrige(N(1),17); await m.A.corrige(N(2),12); await m.A.vuelveLaRed(); m.B.red=true; return m; };
  await test("de dos "+que+", una pasa a 17 y la otra toma su importe de antes: "+(dudosa?"como en la 337":"en el otro móvil salen las dos, una vez"),async()=>{ if(dudosa) await como337(caso); else await acaba(await caso(),["1:17@20","2:12@20"]); }); }
await test("un aviso no toma la cifra del otro móvil si aquí se fundiría con otra compra",async()=>{
  const av={source:"macrodroid",ent:"trade_republic"}, m=await siembra([compra(1,av),compra(2,Object.assign({amount:13},av))]); sinRed(m); await m.A.corrige(N(2),0,"2026-12-21"); await m.B.corrige(N(2),12);
  m.A.cierra(); m.A.red=true; await m.B.vuelveLaRed(); for(let i=0;i<3;i++){ await m.A.lee(); await m.B.lee(); m.A.recibe(m.B); m.B.recibe(m.A); } es(m.A.ids(),["1:12@20","2:13@21"]); });
await test("lo del banco tampoco la toma si aquí se fundiría con un aviso",async()=>{
  const av={source:"macrodroid",ent:"trade_republic"}, m=await siembra([compra(1,av),compra(2,{source:"ob",ent:"trade_republic",amount:14})]); sinRed(m); await m.B.corrige(N(1),17); await m.B.corrige(N(2),0,"2026-12-03"); await m.A.corrige(N(2),17);
  m.B.cierra(); m.B.red=true; await m.A.vuelveLaRed(); for(let i=0;i<3;i++){ await m.B.lee(); await m.A.lee(); m.A.recibe(m.B); m.B.recibe(m.A); } es(m.B.ids(),["1:17@20","2:14@03"]); });
/* La cifra de otro móvil puede llegar antes que la lápida que puso al corregir. Volver aquí a la de antes tiene que
   ganar a esa lápida cuando llegue: si no, el gasto desaparecía de todos. */
for(const [que,m1,m2] of PAREJAS.concat(DUDOSAS)){ const dudosa=DUDOSAS.some(p=>p[0]===que), caso=async(vA,vB)=>{ const m=await siembra([compra(1,m1),compra(2,m2)],0,vA,vB), {A,B}=m;
    await A.corrige(N(2),17); await B.lee(); if(B.s.expenses.some(e=>e.id===N(2))) await B.corrige(N(2),12); return m; };
  await test("dos compras "+que+": un móvil corrige una y el otro, aún sin su lápida, la vuelve a su cifra: "+(dudosa?"como en la 337":"siguen las dos"),async()=>{ if(dudosa) await como337(caso); else await acaba(await caso(),["1:12@20","2:12@20"]); }); }
await test("con la cifra del otro, si aquí se volvió a corregir, la lápida de la que dejó sigue puesta",async()=>{
  const {A}=await siembra([compra(1,SOLA[1][1])]), e=A.s.expenses[0], k=A.app.expenseDeletionKey(e), y=Object.assign({},e,{amount:15});
  const s=Object.assign({},A.s,{expenses:[y],deleted:[k],deletedAt:{[k]:T}}); assert.equal(A.app.adoptaHueco(s,e,Object.assign({},e,{amount:17}),true),s);
});
await test("al ganar la de aquí se retira la vencida, salvo que su clave sea también la de otra compra",async()=>{
  for(const [,mas] of SOLA) for(const hay of [false,true]){ const {A}=await siembra([compra(1,mas)]), vieja=A.s.expenses[0], buena=Object.assign({},vieja,{amount:15}), otraIgual=Object.assign({},vieja,{id:N(2)}), app=A.app;
    const s=app.aplicaVersiones(Object.assign({},A.s,{expenses:[buena].concat(hay?otraIgual:[])}),{cambia:[],gana:[{vieja,mia:buena,buena}],hueco:[],pierde:[]},T);
    es(s.expenses.map(e=>e.id),hay?[N(1),N(2)]:[N(1)]); assert.equal(s.deleted.includes(app.expenseDeletionKey(vieja)),!hay||!mas.source); }
});
await test("lo del banco sin corregir aquí no toma la cifra de la nube si nadie ocupa su sitio",async()=>{
  const {A}=await siembra([compra(1,SOLA[1][1])]), e=A.s.expenses[0], fila=Object.assign({},A.app.filaDeGasto(Object.assign({},e,{amount:17}),"u1",true,true,true),{created_at:new Date(T).toISOString()});
  const v=A.app.versionesDeGasto(A.s,A.s.expenses,[fila]); es([v.cambia,v.gana,v.hueco,v.pierde].map(l=>l.length),[0,0,0,0]);
});
for(const [cambio,a,z,sale] of [["el importe",[15,""],[17,""],"1:17@20"],["el día",[0,"2026-12-05"],[0,"2026-12-03"],"1:12@03"]]) await test("la fila cambia entre leerla y escribirla, "+cambio+": ni se pierde ni se duplica, y vale la que ya está guardada",async()=>{
  const m=await siembra([compra(1)]), {A,B}=m; sinRed(m); await B.corrige(N(1),...z); await A.corrige(N(1),...a); let una=true;
  A.paso=async q=>{ if(q.op!=="select"&&una){ una=false; await B.vuelveLaRed(); } }; await A.vuelveLaRed(); assert.equal(una,false); es(enTabla(m.tabla),[sale]); await acaba(m,[sale]);
});
await test("al leer, si otro la corrige antes de escribir, no se le pisa",async()=>{
  const m=await siembra([compra(1)]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(1),17); A.cierra(); A.red=true; let una=true;
  A.paso=async()=>{ if(una){ una=false; await B.vuelveLaRed(); } }; await A.lee(); assert.equal(una,false); es(enTabla(m.tabla),["1:17@20"]); await acaba(m,["1:17@20"]);
});
for(const [que,importe,dia,queda] of [["el importe",17,"","1:17@20"],["el día",0,"2026-12-03","1:12@03"]])
  await test("al leer, si otro cambia "+que+" justo antes de la escritura, no se le pisa",async()=>{
    const m=await siembra([compra(1)]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(1),importe,dia); A.cierra(); A.red=true; let una=true;
    A.paso=async q=>{ if(una&&q.op==="update"){ una=false; await B.vuelveLaRed(); } }; await A.lee(); assert.equal(una,false); es(enTabla(m.tabla),[queda]); await acaba(m,[queda]);
  });
for(const borra of [false,true]) await test("del banco: si otro la "+(borra?"borra":"corrige")+" entre la escritura y la comprobación del hueco, vale lo suyo",async()=>{
  const m=await siembra([compra(1,SOLA[1][1])]), {A,B,tabla}=m; B.red=false; await B.corrige(N(1),17); let van=0;
  A.paso=async q=>{ if(q.op==="update") van++; else if(van===1){ van=2; if(borra) tabla.filas.length=0; else await B.vuelveLaRed(); } };
  await A.corrige(N(1),15); assert.equal(van,2); es(enTabla(tabla),borra?[]:["1:17@20"]);
});
await test("si otro la enlaza con una deuda justo antes de que cambie de hueco, el enlace se queda",async()=>{
  const m=await siembra([compra(1,BANCO[1]),otra(BANCO[2])]), {A,B}=m, f=()=>m.tabla.filas.find(r=>r.id===N(2)); await A.corrige(N(1),15); let una=true;
  B.paso=q=>{ if(una&&q.op==="update"){ una=false; f().source+="~deuda.d1"; } };
  await B.corrige(N(2),15); assert.equal(una,false); assert.match(f().source,/~deuda\.d1/); assert.equal(f().importe,15);
});
// Con otra hora no chocan en el índice, pero para el banco son el mismo cargo hasta que una lleva ordinal.
for(const [que,m1,m2] of PAREJAS.slice(1,6)) await test("dos compras "+que+" a distinta hora se escriben en el mismo instante: siguen siendo dos",async()=>{
  const m=await siembra([compra(1,m1),compra(2,Object.assign({},m2,{amount:13,obOrd:undefined}))]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(2),15);
  let van=0,abre; const cita=new Promise(r=>{ abre=r; }); A.paso=B.paso=q=>{ if(q.op!=="update"||van>1) return; if(++van===2) abre(); return cita; };
  await ORDENES["a la vez"](m); assert.equal(van,2); await acaba(m,["1:15@20","2:15@20"]);
});

await test("si se guardó y se perdió la respuesta, el reintento no la vuelve a escribir",async()=>{
  const m=await siembra([compra(1)]), {A}=m; A.paso=q=>q.op==="update"?"sinAcuse":null; await A.corrige(N(1),15); A.paso=null;
  const era=m.tabla.filas[0].created_at, van=A.escrituras; assert.equal(A.cola.pend.length,1); await A.vuelveLaRed();
  assert.equal(A.cola.pend.length,0); assert.equal(A.escrituras,van); assert.equal(m.tabla.filas[0].created_at,era);
});
await test("la hora de la versión corregida la pone la base, no el reloj del móvil",async()=>{
  const m=await siembra([compra(1)]), antes=Date.parse(m.tabla.filas[0].created_at); await m.A.corrige(N(1),15);
  const va=Date.parse(m.tabla.filas[0].created_at)-T-3600000; assert.ok(m.tabla.filas[0].importe===15&&antes<T&&va>0&&va<60000,"lleva "+m.tabla.filas[0].created_at);
});

/* EL HUECO QUE DA LA NUBE, apuntado aquí. */
for(const [que,m1,m2] of [MANO,BANCO]){
  await test("vuelta a corregir "+que+" antes de que conteste la nube: vale la última",async()=>{
    const m=await siembra([compra(1,m1),otra(m2)],1), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(2),15); await A.vuelveLaRed(); B.red=true;
    const una=B.app.subeEdicionesDeGasto(B.cola); await espera(3); await Promise.all([una,B.corrige(N(2),20)]); await acaba(m,["1:15@20","2:20@20"]);
  });
  await test("la app se cierra entre la respuesta y apuntar el hueco "+que+": se adopta al leer y no se vuelve a subir",async()=>{
    const m=await siembra([compra(1,m1),otra(m2)]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(2),15); await A.vuelveLaRed(); B.cola.adopta=()=>{}; await B.vuelveLaRed(); B.cierra();
    B.recibe(A); A.recibe(B); const van=B.escrituras; await B.lee(); await acaba(m,["1:15@20","2:15@20"]); assert.equal(B.escrituras,van,"sigue subiendo");
    const f=m.tabla.filas.find(r=>r.id===N(2)), e=B.s.expenses.find(g=>g.id===N(2)); assert.equal(B.app.keyOfExpense(e),B.app.keyOfExpense(B.app.expenseFromRow(f))); assert.equal(Date.parse(e.date),Date.parse(f.fecha));
  });
}
for(const [que,m1,m2] of [MANO,BANCO]) await test("el hueco elegido al leer queda apuntado aquí en esa misma lectura, "+que,async()=>{
  const m=await siembra([compra(1,m1),otra(m2)]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(2),15); await A.vuelveLaRed(); B.cierra(); B.red=true; await B.lee();
  const f=m.tabla.filas.find(r=>r.id===N(2)), e=B.s.expenses.find(g=>g.id===N(2)); assert.equal(f.importe,15);
  assert.equal(Date.parse(e.date),Date.parse(f.fecha)); assert.equal(B.app.keyOfExpense(e),B.app.keyOfExpense(B.app.expenseFromRow(f)));
});
for(const [que,m1,m2] of [MANO,BANCO]) await test("si al subir desde la lectura otro coge antes el hueco, el que da la nube queda apuntado en esa lectura, "+que,async()=>{
  const m=await siembra([compra(1,m1),otra(m2)]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(2),15); B.cierra(); B.red=true; let una=true;
  B.paso=async q=>{ if(una&&q.op==="update"){ una=false; await A.vuelveLaRed(); } }; await B.lee(); assert.equal(una,false);
  const f=m.tabla.filas.find(r=>r.id===N(2)), e=B.s.expenses.find(g=>g.id===N(2)); assert.equal(f.importe,15); assert.notEqual(f.fecha,m.tabla.filas.find(r=>r.id===N(1)).fecha);
  assert.equal(Date.parse(e.date),Date.parse(f.fecha)); assert.equal(B.app.keyOfExpense(e),B.app.keyOfExpense(B.app.expenseFromRow(f)));
});
/* Sin referencia, la clave de B sin su ordinal nuevo es la de la compra de A: al retirarla A, la de B desaparecía. */
for(const [que,retira,quiere] of [["la vuelve a corregir",A=>A.corrige(N(1),20),["1:20@20","2:15@20"]],["la borra",async A=>{ const e=A.s.expenses.find(x=>x.id===N(1));
  A.s=Object.assign({},A.s,{expenses:A.s.expenses.filter(x=>x!==e)},A.app.lapidaPon(A.s,A.app.expenseDeletionKey(e),relojMovil+=1000)); await A.cloud.deleteExpense(e,"u1"); },["2:15@20"]]]) for(const sabe of [true,false])
  await test("B guardó la suya sin que le llegara la respuesta y A "+que+(sabe?"":" (B aún no lo sabe)")+" antes de que B lea: la de B sigue y no se pide otra alta",async()=>{
    const [,m1,m2]=BANCO, m=await siembra([compra(1,m1),otra(m2)]), {A,B}=m; sinRed(m); await A.corrige(N(1),15); await B.corrige(N(2),15); await A.vuelveLaRed(); B.cola.adopta=()=>{}; await B.vuelveLaRed(); B.cierra();
    await retira(A); if(sabe) B.recibe(A); B.s.expenses=B.s.expenses.filter(e=>e.id===N(2)); const van=B.escrituras; await B.lee();
    es(B.ids(),quiere); assert.equal(B.escrituras,van,"pide un alta con el id que ya está en la nube"); es(B.eventos,[]); await acaba(m,quiere);
  });
await test("una fila tapada solo toma el ordinal de la nube: ni sube, ni gana, ni vuelve si allí también está retirada",async()=>{
  const [,m1]=BANCO, {A,tabla}=await siembra([compra(1,m1)]), app=A.app, e=A.s.expenses[0], v=(s,x,mas)=>app.versionesDeGasto(s,[x],[Object.assign({},tabla.filas[0],mas)]), nada={cambia:[],gana:[],hueco:[],pierde:[]};
  const tapa=(...xs)=>{ const ks=xs.map(x=>app.expenseDeletionKey(x)); return Object.assign({},A.s,{deleted:ks,deletedAt:Object.fromEntries(ks.map(k=>[k,T+9e6]))}); }, n2=Object.assign({},e,{obOrd:2}), src=tabla.filas[0].source+"#n2";
  assert.equal(v(tapa(e),e,{source:src}).hueco.length,1); es(copia(v(tapa(e,n2),e,{source:src})),nada);
  es(copia(v(tapa(e),e,{importe:20})),nada); const x15=Object.assign({},e,{amount:15}); es(copia(v(tapa(e,x15),x15)),nada);
  const ref=Object.assign({},e,{obOrd:2,extId:"R1"}), rep=tapa(e); rep.deleted.push(app.obAbsorptionKey(ref));
  es(copia(v(rep,e,app.filaDeGasto(ref,"u1",true,true,true))),nada);
  const mano=compra(1), m15=compra(1,{amount:15}); es(copia(v(tapa(mano),mano,{importe:20,source:"manual"})),nada);
  es(copia(v(tapa(mano,m15),m15,{importe:20,source:"manual"})),nada); es(copia(v(tapa(mano),mano,{id:N(2),source:"manual"})),nada);
});
await test("el hueco de la nube no se adopta si aquí ya lo ocupa otra compra",async()=>{
  for(const mas of [{},BANCO[1]]){ const {A}=await siembra([compra(1,mas),compra(2,Object.assign({},mas,mas.ent?{obOrd:2}:{}))]), [e,o]=A.s.expenses;
    assert.equal(A.app.adoptaHueco(A.s,e,Object.assign({},e,{date:o.date,obOrd:o.obOrd})),A.s); }
});
await test("si el hueco adoptado estaba retirado de antes, la compra no desaparece",async()=>{
  const {A}=await siembra([compra(1,SOLA[1][1])]), e=A.s.expenses[0], y=Object.assign({},e,{obOrd:2}), k=A.app.expenseDeletionKey(y);
  A.s=A.app.adoptaHueco(Object.assign({},A.s,{deleted:[k],deletedAt:{[k]:T}}),e,y); assert.equal(A.s.expenses[0].obOrd,2); es(A.ids(),["1:12@20"]);
});
await test("sin otra compra en medio, corregir es una escritura y no se queda nada en la cola",async()=>{
  const m=await siembra([compra(1)]), {A}=m; await A.corrige(N(1),15); assert.equal(A.escrituras,1); assert.equal(A.cola.pend.length,0); es(A.eventos,[]); await A.lee(); assert.equal(A.escrituras,1); await acaba(m,["1:15@20"]);
});
/* NINGÚN MÓVIL DEJA DE VER LO QUE CON LA 4.26.337 VEÍA (23/12/2026). Guiones que sacó el azar, uno por cada forma en
   que se perdía o se doblaba una compra al llevar un móvil este código y el otro la 337. Cada uno corre con la 337 en
   los dos y con las tres mezclas: la compra que allí salía una vez en un móvil, sale una vez también aquí. */
const cx=(ref,mas)=>Object.assign({source:"ob",ent:"caixa",obAcc:"a1"},ref&&{extId:ref},mas), av=mas=>Object.assign({source:"macrodroid",ent:"trade_republic"},mas);
const GUIONES=[
  ["vuelve a su importe tras borrar otra",[cx("R1"),cx("R2",{amount:13})],"--","A 2 quita;A 1 13;A cierra;A 1 12","cierran"],
  ["los dos pasan por las mismas cifras",[cx(""),cx("",{obAcc:"a2"})],"--","A 1 13;B 1 15;A 1 17;B 1 13","vez"],
  ["una con referencia pendiente y otra sin ella",[cx("R1",{obPendingRef:"P1"}),cx("",{amount:13})],"--","B 2 quita;A 1 15;A 1 d21;B 2 15","cierraA"],
  ["dos avisos y una del banco",[av(),av({amount:13}),cx("",{amount:14})],"--","B 2 d03;A 2 15;B 3 15;A 1 12","ba"],
  ["la cifra que una deja la toma la otra",[cx("R1",{obPendingRef:"P1"}),cx("",{amount:13})],"-+","A 1 15;B 2 15;B 1 13","ab"],
  ["dos iguales sin referencia y una lectura en medio",[cx(""),cx("",{obOrd:2})],"-+","B 2 17;A lee;A 2 13","cierraA"],
  ["la segunda igual corregida dos veces",[cx("R1",{obPendingRef:"P1"}),cx("",{obOrd:2})],"+-","B 2 13;B cierra;B 2 15;A 2 13","cierran"],
  ["dos avisos iguales",[av(),av({obOrd:2})],"+-","A 2 17;B lee;B 2 12;A red","ba"],
  ["un aviso, uno a mano y otro del banco",[{},cx("R1",{amount:13}),av({amount:14})],"-+","A 2 17;B 3 12;A cierra;A 3 d03","ab"],
  ["un aviso al importe de una del banco",[cx("R1"),cx("R2",{amount:13}),av({amount:14})],"--","B 3 13;A 2 12;A 2 13;B 1 15","cierraA"],
  ["otro nombre y otro importe a la vez",[cx("R1"),cx("R2",{amount:13,ent:"bbva",obAcc:"b1"}),cx("R3",{amount:14})],"-+","A 3 12 Café Luna;B cierra;B 1 15","ba"],
  ["otro nombre y el importe que deja la otra",[cx("R1"),cx("R2",{amount:13})],"--","A 1 13 Café Luna;A 2 12;A 1 12","vez"],
  ["otro nombre en los dos móviles",[cx("R1"),cx("R2",{obOrd:2})],"--","B 2 17 Café Luna;A 2 13;A 2 12 Café Luna;B red","cierraB"],
  ["otro nombre en las dos, y una pasa por el importe de la otra",[cx("R1"),cx("R2",{amount:13})],"--","A 1 13 Café Luna;A 2 13 Café Luna;A 2 17 Café Luna","ab"],
  ["otro nombre a la vez, y una toma el importe que tenía la otra",[cx("R1"),cx("R2",{amount:13})],"--","A 1 15 Café Luna;B 2 12 Café Luna","ab"],
  ["otro nombre en las dos, y la segunda acaba en el importe de la primera",[cx("R1"),cx("R2",{amount:13})],"-+","A 1 15 Café Luna;A 2 17;A 2 12 Café Luna","ab"],
  ["la misma compra corregida en los dos móviles, y uno la deja como estaba",[cx("R1"),cx("R2",{amount:13,ent:"bbva",obAcc:"b1"})],"--","B 2 12;A 2 12;B 2 13","cierraA"],
  ["una a mano que el otro móvil deja en el importe que tenía un aviso",[av(),av({amount:13}),{amount:14}],"--","A 1 17;B 2 quita;A 3 15;B 3 12","ab"],
  ["importe y día de una con otra igual sin referencia al lado",[cx("R1"),cx("",{obOrd:2}),cx("R3",{amount:14})],"-+","B 3 17;A 1 17;B 3 17;A 1 d21","ab"]];
const guion=([,g,red,pasos,fin],tarda)=>async(vA,vB)=>{
  const m=await siembra(g.map((mas,i)=>compra(i+1,mas)),tarda,vA,vB), {A,B}=m; A.red=red[0]==="+"; B.red=red[1]==="+";
  const lee=async x=>{ if(x.red) await repiteBorrados(x); await x.lee(); }, vuelve=async x=>{ await x.vuelveLaRed(); await repiteBorrados(x); }, reabre=x=>{ x.cierra(); x.red=true; };
  for(const p of pasos.split(";")){ const [,q,n,que,dia,imp,nombre]=/^([AB])(?: (\d))? (quita|lee|red|cierra|d(\d+)|(\d+)(?: (.+))?)$/.exec(p), x=q==="A"?A:B, id=N(n);
    if(que==="lee") await lee(x); else if(que==="red") await vuelve(x); else if(que==="cierra") x.cierra();
    else if(que==="quita"){ quita(x,id); if(x.red) await repiteBorrados(x); }
    else { const e=x.s.expenses.find(g=>g.id===id); if(e&&x.ids().some(i=>i.startsWith(id.slice(-1)+":"))&&(dia||+imp!==e.amount)) await x.corrige(id,dia?0:+imp,dia?"2026-12-"+dia:"",null,nombre); } }
  if(fin==="ab"){ await vuelve(A); await vuelve(B); } else if(fin==="ba"){ await vuelve(B); await vuelve(A); } else if(fin==="vez") await Promise.all([vuelve(A),vuelve(B)]);
  else if(fin==="cierraA"){ reabre(A); await vuelve(B); } else if(fin==="cierraB"){ reabre(B); await vuelve(A); } else { reabre(A); reabre(B); }
  await repiteBorrados(A); await repiteBorrados(B); return m; };
const una337=(v,s,n,que)=>{ for(const x of ["A","B","CN","CV"]) for(let k=1;k<=n;k++){ const cuantas=l=>l[x].filter(i=>i.startsWith(k+":")).length;
  if(cuantas(v)===1) assert.equal(cuantas(s),1,que+": "+x+", compra "+k+"\n337 "+JSON.stringify(v)+"\naquí "+JSON.stringify(s)); } };
for(const g of GUIONES) for(const tarda of [0,1]) await test("con la 337 en un móvil, "+g[0]+(tarda?", y la red tarda":"")+": nadie deja de ver lo que veía",async()=>{
  const v=await queda(await guion(g,tarda)("V","V")); reparto: for(const [a,b] of ["NN","NV","VN"]){ const s=await queda(await guion(g,tarda)(a,b));
    // Subiendo a la vez manda quién llega antes, y cada versión hace otras peticiones: vale lo que daría la 337 con cualquiera de los dos por delante.
    if(g[4]==="vez") for(const f of ["ab","ba"]) if(JSON.stringify(s)===JSON.stringify(await queda(await guion([...g.slice(0,4),f],tarda)("V","V")))) continue reparto;
    una337(v,s,g[1].length,a+b); } });
// Los dos primeros son las filas 56 y 59 de la tabla: lo que sale, además, escrito a mano.
await test("con la 337 en B, la que vuelve a su importe se ve y la borrada no",async()=>{ const s=await queda(await guion(GUIONES[0],0)("N","V")); es([s.A,s.B,s.CN,s.CV],[0,1,2,3].map(()=>["1:12@20"])); });
await test("con la 337 en A, los dos pasan por las mismas cifras y salen dos compras, no tres",async()=>{ const s=await queda(await guion(GUIONES[1],0)("V","N")); for(const x of ["A","B","CN","CV"]) es(s[x].map(i=>i[0]),["1","2"]); });
/* LA CIFRA DEL OTRO MÓVIL ES LA DE UNA COMPRA QUE SOLO ESTÁ AQUÍ (23/12/2026). Los dos corrigen la 1, sin referencia, y a B le
   llega del banco la 4 con la cifra que puso A. La de B se retira y la de la nube se funde con la 4: con los dos móviles al día no
   salía de ninguna manera. Con B en la 337 no hay arreglo desde A, que no sabe de la 4: si no retira la cifra de B, la compra sale
   doble cuando la 4 no existe, que es lo corriente. Se ve al actualizarse. */
const llegaOtra=(hay4,tarda)=>async(vA,vB)=>{ const m=await siembra([compra(1,cx("")),compra(2,cx("",{obAcc:"a2"}))],tarda,vA,vB), {A,B}=m; sinRed(m);
  await B.corrige(N(1),15); await A.corrige(N(2),13); await A.corrige(N(1),17); if(hay4) B.s.expenses=B.s.expenses.concat(compra(4,cx("R4",{amount:17,date:"2026-12-20T10:00:00.007Z"})));
  await B.vuelveLaRed(); await A.vuelveLaRed(); return m; };
for(const tarda of [0,1]) await test("a la cifra que puso el otro móvil llega aquí otra compra del banco"+(tarda?", y la red tarda":"")+": salen las dos",async()=>{
  const van=async(hay4,a,b)=>(await queda(await llegaOtra(hay4,tarda)(a,b))).B, bien=["1:17@20","2:13@20","4:17@20"];
  es(await van(true,"N","N"),bien); const v=["1:15@20","2:13@20","4:17@20"]; es([await van(true,"V","N"),await van(true,"V","V")],[v,v]);
  es([await van(false,"V","V"),await van(false,"N","V")],[["1:15@20","1:17@20","2:13@20"],["1:17@20","2:13@20"]]);
  const m=await llegaOtra(true,tarda)("N","V"); es((await queda(m)).B,["2:13@20","4:17@20"]);
  const s=m.B.s; m.B=movil(m.tabla,[],0,"N"); m.B.s=copia(s); await m.B.lee(); await m.B.lee(); es(m.B.ids(),bien); const antes=m.B.escrituras; await m.B.lee(); es(m.B.ids(),bien); assert.ok(m.B.escrituras-antes<=1,"sube más que la 337, que ya pide una por lectura");
});
/* Y EL DÍA (23/12/2026): lo de arriba solo mira que salga. El otro móvil cambió importe y día, y aquí se tomaba el importe y se
   dejaba el día de antes si otra compra tenía ya esa cifra ese día: la misma compra, en un día distinto en cada móvil. */
for(const [que,g,pasos,fin,parejas,quiere] of [
  ["corregida aquí y con otro día allí, a la vez que otra llega a su importe",[cx("R1"),cx("R2",{ent:"bbva",obAcc:"b1"}),cx("R3",{amount:14})],"B 1 15;A 3 15;A 1 d03;A 2 d21","vez",["NN"],["1:12@03","2:12@21","3:15@20"]],
  ["importe y día allí, y otra al mismo importe aquí",[cx("R1"),cx("R2",{amount:13})],"A 1 15;A 1 d21;B 2 15","cierraA",["NN","VN"],["1:15@21","2:15@20"]],
  ["importe y día en el que sube después",[cx("R1"),cx("R2",{amount:13})],"B 2 15;B 2 d21;A 1 15","cierran",["NN","NV"],["1:15@20","2:15@21"]]]) for(const [a,b] of parejas)
  await test("el día corregido es el mismo en los dos móviles, "+que+" ("+a+b+")",async()=>acaba(await guion(["",g,"--",pasos,fin],0)(a,b),quiere));
/* CADA REGLA, SOLA (23/12/2026): los guiones de arriba salían igual quitando estas, porque otra las tapa en ese caso. */
await test("es dudosa por cómo se llamaba, por cómo se llama ahora y por el nombre que traía del banco",async()=>{
  const {A:{app}}=await siembra([compra(1)]), hay=(orig,o,upd)=>app.edicionDudosa({expenses:[orig,compra(2,o)]},orig,Object.assign({},orig,upd));
  const sinRef=compra(1,cx("",{merchant:"Luna",obName:"BAR",obAcc:undefined}));
  assert.equal(hay(sinRef,cx("",{merchant:"Luna",obName:"CAFE",obAcc:undefined}),{merchant:"Sol"}),true,"por cómo se llamaba");
  assert.equal(hay(compra(1,cx("R1")),cx("R2",{merchant:"Bar"}),{merchant:"Bar"}),true,"por cómo se llama ahora");
  assert.equal(hay(compra(1,cx("R1")),cx("R2",{merchant:"Bar"}),{amount:15}),false,"otro comercio, sin tocar el nombre");
});
await test("la cifra nueva se levanta con hora con referencia o si es la que tenía, y nunca en una dudosa",async()=>{
  const {A:{app}}=await siembra([compra(1)]), hora=(mas,dudosa)=>{ const o=compra(1,Object.assign({amount:15},mas)), u=Object.assign({},o,{amount:12}); return !!app.lapidasAlCorregir({expenses:[o],deleted:[],deletedAt:{}},o,u,T,dudosa).deletedAt[app.expenseDeletionKey(u)]; };
  es([hora(cx("",{ordDe:"2026-12-20|12|1"})),hora(cx("",{ordDe:"2026-12-20|12|1"}),true),hora(cx("")),hora(cx("R1")),hora(cx("R1"),true)],[true,false,false,true,false]);
});
await test("lo que se decide al leer con una dudosa, una retirada y una que otro móvil dejó al pasar",async()=>{
  const {A:{app}}=await siembra([compra(1)]), fila=(e,mas)=>Object.assign(app.filaDeGasto(Object.assign({},e,mas),"u1",true,true,true),{created_at:new Date(T).toISOString()});
  const v=(e,mas,otras,retira,horas)=>app.versionesDeGasto({expenses:[e,...otras],deleted:retira(app),deletedAt:Object.fromEntries((horas||retira)(app).map(k=>[k,T+9e6]))},[e],[fila(e,mas)]);
  const e=compra(1,cx("R1",{amount:15})), vieja={amount:12,obAcc:undefined,extId:undefined}, k=x=>app.expenseDeletionKey(x), kv=k(app.expenseFromRow(fila(e,vieja)));
  es(copia(v(e,vieja,[compra(2,cx("R2",{amount:14}))],()=>[kv])).cambia.map(p=>p.dudosa),[true]);
  const d=compra(1,cx("",{amount:15})), g=[compra(2,cx("",{amount:14}))], kd=k(app.expenseFromRow(fila(d,{amount:12})));
  assert.equal(v(d,{amount:12},g,()=>[kd]).cambia.length,1); assert.equal(v(d,{amount:12},g,()=>[kd,k(d)]).cambia.length,0,"retirada aquí: no se vuelve a subir");
  assert.equal(v(d,{amount:12},[],()=>[],()=>[k(d)]).hueco.length,1,"su cifra se retiró y se volvió a poner"); assert.equal(v(d,{amount:12},[],()=>[]).hueco.length,0);
  const ap=(retira,...otras)=>v(d,{amount:12},otras,()=>retira).hueco.map(p=>p.aparte), igual=compra(4,cx("R4"));
  es([ap([k(d)],igual),ap([k(d),kd],igual),ap([k(d)],...g)],[[true],[],[]]);
});
await test("retirar la cifra pisada no tapa a otra compra ni a la misma en otro día",async()=>{
  const {A:{app}}=await siembra([compra(1)]), e=compra(1,cx("R1",{amount:20})), s=(...otras)=>({expenses:[e,...otras],deleted:[],deletedAt:{}});
  const quita=(vieja,...otras)=>app.retiraPisada(s(...otras),e.id,Object.assign({},e,vieja)).deleted.length;
  es([quita({amount:15}),quita({amount:15},compra(2,cx("R2",{amount:15}))),quita({date:"2026-12-21T09:00:00.000Z"})],[1,0,0]);
});
await test("adoptar lo de la nube: no con una dudosa, recuerda de dónde viene y no deja a medias la que ya estaba retirada",async()=>{
  const {A:{app}}=await siembra([compra(1)]), st=(l,deleted)=>({expenses:l,deleted:deleted||[],deletedAt:{}}), mueve=(e,mas)=>Object.assign({},e,{date:"2026-12-20T09:00:00.007Z"},mas);
  const d=compra(1,cx("")), con=st([d,compra(2,cx("",{amount:14}))]); assert.equal(app.adoptaHueco(con,d,mueve(d)),con);
  assert.equal(app.adoptaHueco(st([d]),d,mueve(d,{amount:20}),true).expenses[0].ordDe,"2026-12-20|12|1");
  const y=mueve(d,{obOrd:2}), tapa=[app.expenseDeletionKey(d),app.expenseRenameKey(y)]; assert.equal(app.adoptaHueco(st([d],tapa),d,y).expenses[0].obOrd,2);
  const visible=st([d],[app.expenseRenameKey(y)]); assert.equal(app.adoptaHueco(visible,d,y),visible,"se veía y dejaría de verse");
});
await test("la ficha pasa lo de dudosa a las lápidas y a la cola",async()=>{
  const {A}=await siembra([compra(1)]), app=A.app, g=read("src/modules/04-tab-gastos.js"), i=g.indexOf("    const dudosa=edicionDudosa(state,orig,upd);"), j=g.indexOf("subeEdicionesDeGasto(editCola.current); }",i); assert.ok(i>0&&j>i,"no se encuentra el guardado de la ficha");
  const guarda=vm.runInContext("(function(state,orig,upd,set,cloud,editCola,subeEdicionesDeGasto,soloNombreBanco){"+g.slice(i,j)+"}})",app), o=compra(1,cx("")), u=Object.assign({},o,{amount:15});
  const sale=(...otras)=>{ let s={expenses:[o,...otras],deleted:[],deletedAt:{}}; const cola={current:{pend:[]}}; guarda(s,o,u,f=>{ s=f(s); },{enabled:()=>true},cola,()=>{},false); return cola.current.pend.map(p=>p.dudosa); };
  es([sale(),sale(compra(2,cx("",{amount:14})))],[[false],[true]]);
  const r=compra(1,cx("R1")), v=Object.assign({},r,{amount:15}), kr=app.expenseDeletionKey(v), hora=(...otras)=>{ let s={expenses:[r,...otras],deleted:[],deletedAt:{}}; guarda(s,r,v,f=>{ s=f(s); },{enabled:()=>false},null,null,false); return !!s.deletedAt[kr]; };
  es([hora(),hora(compra(2,cx("",{amount:14})))],[true,false]);
});
console.log(total+" pruebas"+(fallos?", "+fallos+" ROJAS":""));
if(fallos) process.exit(1);
