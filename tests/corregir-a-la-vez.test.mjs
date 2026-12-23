/* DOS MÓVILES SIN RED CORRIGEN A LA VEZ DOS COMPRAS IGUALES (23/12/2026). Cada uno mueve la suya al mismo
   importe o día y, al volver la red, la segunda en llegar chocaba con la primera: su fila vieja ya estaba
   borrada, el alta se ignoraba y se perdía una compra. Aquí corren la cola, la bajada y la nube REALES de cada
   móvil contra una tabla común con su clave primaria, su índice único y su reloj. Se comparan los ids: el
   total puede cuadrar con la fila equivocada. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {createLogicSandbox,extractPureLogicSource} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
const app=new vm.Script(extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)));
const main=read("src/modules/11-app-main.js"), p0=main.indexOf("      const delSet=expenseDeletedSet("), p1=main.indexOf("        const rec=reconcileObDupes",p0);
const colaJs=(read("src/modules/04-tab-gastos.js").match(/^  editCola\.current\.(lista|adopta)=.*$/gm)||[]).join("\n");
const editaJs=read("src/modules/04-tab-gastos.js").match(/let upd=Object\.assign\(\{\},orig,\{merchant:merch[\s\S]*?if\(newDay!==origDay\) upd\.date=newDay;[^\n]*\n[^\n]*/);
assert.ok(p0>0&&p1>p0&&editaJs,"no se encuentran los bloques reales");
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
const copias=[]; let usadas=0;
function copiaDeLaApp(){
  if(usadas===copias.length){ const c={sb:createLogicSandbox(),from:null};
    c.sb.window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:"u1"},expires_at:9e9}},error:null}),onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; }},from:x=>c.from(x)})};
    app.runInNewContext(c.sb); copias.push(c); }
  return copias[usadas++];
}
/* Un móvil: su código, su estado y su cola. `n.red`; `n.paso(q)` se llama antes de cada petición (para meter
   ahí lo que haga otro) y puede devolver "cae" (no llega) o "sinAcuse" (se guarda, pero la respuesta se pierde). */
function movil(tabla,gastos,tarda){
  const n={red:true,paso:null,eventos:[],escrituras:0,s:{expenses:copia(gastos),deleted:[],deletedAt:{},_historyOwner:"u1"}};
  const manda=async q=>{ await espera(tarda||0); const p=n.paso&&await n.paso(q); if(!n.red||p==="cae") return {data:null,error:{message:"TypeError: Failed to fetch"}};
    if(q.op!=="select") n.escrituras++;
    const r=tabla.corre(q); await espera(tarda||0); return p==="sinAcuse"?{data:null,error:{message:"TypeError: Failed to fetch"}}:r; };
  const from=nombre=>{ const q={op:"select",conds:[],val:null}, h={
    select(){ return h; },eq(k,v){ q.conds.push([k,v]); return h; },order(){ return h; },limit(){ return h; },
    update(v){ q.op="update";q.val=v; return h; },delete(){ q.op="delete"; return h; },upsert(v){ q.op="alta";q.val=v; return h; },insert(v){ q.op="alta";q.val=v; return h; },
    then(ok,ko){ if(nombre!=="expenses"){ if(q.val) n.eventos.push(q.val.message); return Promise.resolve({data:[],error:null}).then(ok,ko); } return manda(q).then(ok,ko); }}; return h; };
  const c=copiaDeLaApp(), sb=c.sb; c.from=from; n.app=sb; n.cloud=vm.runInContext("cloud",sb);
  const set=f=>{ n.s=f(n.s); };
  const colaNueva=()=>{ const cola={pend:[],fin:Promise.resolve()};
    new Function("editCola","renameState","set","adoptaHueco",colaJs)({current:cola},{get current(){ return n.s; }},set,sb.adoptaHueco); return cola; };
  n.cola=colaNueva();
  n.corrige=function(id,importe,dia,mas){ const s=n.s, orig=s.expenses.find(e=>e.id===id), origDay=orig.date.slice(0,10);
    let upd=new Function("orig","merch","signed","cat","newDay","origDay","state","ranuraLibre",editaJs[0]+"\nreturn upd;")(orig,orig.merchant,importe||orig.amount,orig.category,dia||origDay,origDay,s,sb.ranuraLibre);
    upd=Object.assign({},upd,mas);
    n.s=Object.assign({},s,{expenses:s.expenses.map(x=>x.id===id?upd:x)},sb.lapidasAlEditar(s,sb.expenseDeletionKey(orig),sb.expenseDeletionKey(upd),relojMovil+=1000));
    n.cola.pend.push({orig,upd,owner:"u1"}); return sb.subeEdicionesDeGasto(n.cola); };
  n.vuelveLaRed=()=>{ n.red=true; return sb.subeEdicionesDeGasto(n.cola); };
  n.cierra=()=>{ n.cola=colaNueva(); n.s=copia(n.s); };
  n.lee=async function(){ const ses={user:{id:"u1"}}, pend=[], rows=copia(tabla.filas);
    const x={stateRef:{get current(){ return n.s; }},set,rows,readProof:{valid:true,userId:"u1"},readOwner:"u1",readDu:"u1",sessionRef:{current:ses},readSession:ses,readStartedAt:relojMovil+60000,cloudGemelos:[],cloud:n.cloud,ps:1,wS:{current:1},unaSubida:()=>()=>{}};
    const f=NOMBRES.map(k=>/^(subeVersion|subirGastosEnLotes)$/.test(k)?(...a)=>{ const p=sb[k](...a); pend.push(p); return p; }:sb[k]);
    new Function(...NOMBRES,...Object.keys(x),main.slice(p0,p1)+"\nreturn base; },false);")(...f,...Object.values(x)); await Promise.all(pend); };
  n.ids=()=>n.s.expenses.filter(e=>!sb.expenseIsTombstoned(e,sb.expenseDeletedSet(n.s))).map(e=>e.id.slice(-1)+":"+e.amount+"@"+String(e.date).slice(8,10)).sort();
  n.recibe=otro=>{ const u=sb.unionPorHora(n.s.deleted,n.s.deletedAt,otro.s.deleted,otro.s.deletedAt); n.s=Object.assign({},n.s,{deleted:u.lista,deletedAt:u.at}); };
  return n;
}
const N=n=>"33333333-3333-4333-8333-33333333333"+n;
const compra=(n,mas)=>Object.assign({id:N(n),date:"2026-12-20T09:00:00.00"+(n-1)+"Z",amount:12,merchant:"Café Sol",category:"restaurantes",source:"manual"},mas);
const enTabla=t=>t.filas.map(r=>r.id.slice(-1)+":"+r.importe+"@"+r.fecha.slice(8,10)).sort();
/* Los dos móviles parten de lo mismo. `corrigen(A,B)` va sin red; `vuelven(A,B)` dice en qué orden suben. Después
   cada uno lee tres veces y se pasan las lápidas, y se instala un tercero. */
async function siembra(gastos,tarda){ usadas=0; const tabla=tablaNueva(), A0=movil(tabla,[]);
  for(const g of gastos) await A0.cloud.addExpense(g,"u1"); assert.equal(tabla.filas.length,gastos.length); tabla.adelanta(T+3600000); relojMovil=T;
  const s=tabla.filas.map(r=>A0.app.expenseFromRow(r)); return {tabla,A:movil(tabla,s,tarda),B:movil(tabla,s,tarda)}; }
async function acaba(m,quiere){ const {tabla,A,B}=m;
  for(let i=0;i<3;i++){ await A.lee(); await B.lee(); A.recibe(B); B.recibe(A); }
  await A.lee(); await B.lee();
  const C=movil(tabla,[]); C.recibe(A); await C.lee(); await C.lee();
  es({nube:enTabla(tabla),A:A.ids(),B:B.ids(),C:C.ids()},{nube:quiere,A:quiere,B:quiere,C:quiere}); return C; }
const sinRed=m=>{ m.A.red=m.B.red=false; };
const ORDENES={"el primero antes":async m=>{ await m.A.vuelveLaRed(); await m.B.vuelveLaRed(); },"el segundo antes":async m=>{ await m.B.vuelveLaRed(); await m.A.vuelveLaRed(); },
  "a la vez":m=>Promise.all([m.A.vuelveLaRed(),m.B.vuelveLaRed()]),
  "con las dos apps cerradas":async m=>{ m.A.cierra(); m.B.cierra(); m.A.red=m.B.red=true; },
  "una cerrada y la otra no":async m=>{ m.A.cierra(); m.A.red=true; await m.B.vuelveLaRed(); }};
const PAREJAS=[["a mano",{},{}],["en otro banco",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},{source:"ob",ent:"bbva",obAcc:"b1",extId:"R2"}],
  ["en otra cuenta del mismo banco, sin referencia",{source:"ob",ent:"caixa",obAcc:"a1"},{source:"ob",ent:"caixa",obAcc:"a2"}],
  ["en la misma cuenta, otra referencia",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"},{source:"ob",ent:"caixa",obAcc:"a1",extId:"R2",obOrd:2}],
  ["en la misma cuenta, sin referencia",{source:"ob",ent:"caixa",obAcc:"a1"},{source:"ob",ent:"caixa",obAcc:"a1",obOrd:2}],
  ["sin cuenta ni referencia",{source:"ob",ent:"trade_republic"},{source:"ob",ent:"trade_republic",obOrd:2}],
  ["una a mano y otra del banco",{},{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"}]];

for(const [que,m1,m2] of PAREJAS) for(const [cambio,importe,dia] of [["importe",15,""],["día",0,"2026-12-03"]]) for(const orden of Object.keys(ORDENES))
  await test("dos compras iguales "+que+", cada móvil corrige el "+cambio+" de una: "+orden,async()=>{
    const m=await siembra([compra(1,m1),compra(2,m2)],orden==="a la vez"?1:0); sinRed(m);
    await m.A.corrige(N(1),importe,dia); await m.B.corrige(N(2),importe,dia);
    await ORDENES[orden](m); const x=importe||12, d=dia?"03":"20"; await acaba(m,["1:"+x+"@"+d,"2:"+x+"@"+d]);
  });
// Importes distintos a la misma hora: ninguna del banco lleva ordinal hasta que acaban iguales.
const otra=(m2,mas)=>compra(2,Object.assign({amount:13,date:compra(1).date},m2,{obOrd:undefined},mas));
for(const [que,m1,m2] of PAREJAS) for(const orden of Object.keys(ORDENES))
  await test("dos compras de importe distinto "+que+" que acaban iguales: "+orden,async()=>{
    const m=await siembra([compra(1,m1),otra(m2)],orden==="a la vez"?1:0); sinRed(m);
    await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); await ORDENES[orden](m); await acaba(m,["1:15@20","2:15@20"]);
  });
const [MANO,,,,BANCO]=PAREJAS;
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
  for(const [,m1,m2] of [MANO,BANCO]){ const m=await siembra([compra(1,m1),otra(m2),otra(m2,{id:N(3),amount:14})],1); sinRed(m);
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
  const m=await siembra([compra(1),otra()]), f=m.tabla.filas[1], era=f.source; f.source=era+"#deuda:d1"; const {A}=m; m.A.s.expenses[1]=A.app.expenseFromRow(f);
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
await test("la fila cambia entre leerla y escribirla: ni se pierde ni se duplica",async()=>{
  const m=await siembra([compra(1)]), {A,B}=m; sinRed(m); await B.corrige(N(1),17); await A.corrige(N(1),15); let una=true;
  A.paso=async q=>{ if(q.op!=="select"&&una){ una=false; await B.vuelveLaRed(); } }; await A.vuelveLaRed(); assert.equal(una,false); await acaba(m,["1:15@20"]);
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
  const m=await siembra([compra(1,BANCO[1])]), {A,B,tabla}=m; B.red=false; await B.corrige(N(1),17); let van=0;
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
  const {A}=await siembra([compra(1,BANCO[1])]), e=A.s.expenses[0], y=Object.assign({},e,{obOrd:2}), k=A.app.expenseDeletionKey(y);
  A.s=A.app.adoptaHueco(Object.assign({},A.s,{deleted:[k],deletedAt:{[k]:T}}),e,y); assert.equal(A.s.expenses[0].obOrd,2); es(A.ids(),["1:12@20"]);
});
await test("sin otra compra en medio, corregir es una escritura y no se queda nada en la cola",async()=>{
  const m=await siembra([compra(1)]), {A}=m; await A.corrige(N(1),15); assert.equal(A.escrituras,1); assert.equal(A.cola.pend.length,0); es(A.eventos,[]); await A.lee(); assert.equal(A.escrituras,1); await acaba(m,["1:15@20"]);
});
console.log(total+" pruebas"+(fallos?", "+fallos+" ROJAS":""));
if(fallos) process.exit(1);
