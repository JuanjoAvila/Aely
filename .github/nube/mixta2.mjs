/* DOS MÓVILES SIN RED CORRIGEN A LA VEZ DOS COMPRAS IGUALES (23/12/2026). Cada uno mueve la suya al mismo
   importe o día y, al volver la red, la segunda en llegar chocaba con la primera: su fila vieja ya estaba
   borrada, el alta se ignoraba y se perdía una compra. Aquí corren la cola, la bajada y la nube REALES de cada
   móvil contra una tabla común con su clave primaria, su índice único y su reloj. Se comparan los ids: el
   total puede cuadrar con la fila equivocada. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {createLogicSandbox,extractPureLogicSource} from "../../scripts/load-pure-logic.mjs";
function version(R){ const read=f=>fs.readFileSync(R+"/"+f,"utf8"); const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
 const app=new vm.Script(extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)));
 const main=read("src/modules/11-app-main.js"), p0=main.indexOf("      const delSet=expenseDeletedSet("), p1=main.indexOf("        const rec=reconcileObDupes",p0);
 const editaJs=read("src/modules/04-tab-gastos.js").match(/let upd=Object\.assign\(\{\},orig,\{merchant:merch[\s\S]*?if\(newDay!==origDay\) upd\.date=newDay;[^\n]*\n[^\n]*/);
 assert.ok(p0>0&&p1>p0&&editaJs,"no se encuentran los bloques de "+R); const colaJs=(read("src/modules/04-tab-gastos.js").match(/^  editCola\.current\.(lista|adopta)=.*$/gm)||[]).join("\n");
 return {app,colaJs,bloque:main.slice(p0,p1),editaJs,copias:[],usadas:0}; }
const VER={N:version(process.env.RAMA),V:version(process.env.PUB)};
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
function copiaDeLaApp(v){ const {copias,app}=v;
  if(v.usadas===copias.length){ const c={sb:createLogicSandbox(),from:null};
    c.sb.window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:"u1"},expires_at:9e9}},error:null}),onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; }},from:x=>c.from(x)})};
    app.runInNewContext(c.sb); copias.push(c); }
  return copias[v.usadas++];
}
/* Un móvil: su código, su estado y su cola. `n.red`; `n.paso(q)` se llama antes de cada petición (para meter
   ahí lo que haga otro) y puede devolver "cae" (no llega) o "sinAcuse" (se guarda, pero la respuesta se pierde). */
function movil(tabla,gastos,tarda,cual){ const v=VER[cual||"N"];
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
  n.cola=colaNueva(); n.set=set;
  n.corrige=function(id,importe,dia,mas){ const s=n.s, orig=s.expenses.find(e=>e.id===id), origDay=orig.date.slice(0,10);
    let upd=new Function("orig","merch","signed","cat","newDay","origDay","state","ranuraLibre","borradosPorSubir","esFilaDeBanco","ordinalPropio","gastoCorregido","Date",v.editaJs[0]+"\nreturn upd;")(orig,orig.merchant,importe||orig.amount,orig.category,dia||origDay,origDay,s,sb.ranuraLibre,sb.borradosPorSubir,sb.esFilaDeBanco,sb.ordinalPropio,sb.gastoCorregido,{now:()=>relojMovil+1000});
    upd=Object.assign({},upd,mas); const dudosa=!!sb.edicionDudosa&&sb.edicionDudosa(s,orig,upd);
    n.s=Object.assign({},s,{expenses:s.expenses.map(x=>x.id===id?upd:x)},sb.lapidasAlCorregir?sb.lapidasAlCorregir(s,orig,upd,relojMovil+=1000,dudosa):sb.lapidasAlEditar(s,sb.expenseDeletionKey(orig),sb.expenseDeletionKey(upd),relojMovil+=1000,dudosa));
    n.cola.pend.push({orig,upd,owner:"u1",dudosa}); return sb.subeEdicionesDeGasto(n.cola); };
  n.vuelveLaRed=async()=>{ n.red=true; const p=sb.subeEdicionesDeGasto(n.cola); await pendientes(n); return p; };
  n.cierra=()=>{ n.reabre=true; n.cola=colaNueva(); n.s=copia(n.s); };
  n.lee=async function(){ if(n.reabre){ n.reabre=false; await pendientes(n); } const ses={user:{id:"u1"}}, pend=[], rows=copia(tabla.filas);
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
async function siembra(gastos,tarda,vA,vB){ VER.N.usadas=VER.V.usadas=0; const tabla=tablaNueva(), A0=movil(tabla,[],0,"N");
  for(const g of gastos) await A0.cloud.addExpense(g,"u1"); tabla.adelanta(T+3600000); relojMovil=T;
  const s=tabla.filas.map(r=>A0.app.expenseFromRow(r)); return {tabla,A:movil(tabla,s,tarda,vA),B:movil(tabla,s,tarda,vB)}; }
async function acaba(m){ const {tabla,A,B}=m; for(let i=0;i<3;i++){ await A.lee(); await B.lee(); A.recibe(B); B.recibe(A); } await A.lee(); await B.lee();
  const sale={nube:enTabla(tabla),A:A.ids(),B:B.ids()}; for(const v of ["N","V"]){ const C=movil(tabla,[],0,v); C.recibe(A); await C.lee(); await C.lee(); sale["C"+v]=C.ids(); } return sale; }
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


const otra=(m2,mas)=>compra(2,Object.assign({amount:13,date:compra(1).date},m2,{obOrd:undefined},mas));
const quita=async(x,id)=>{ const g=x.s.expenses.find(e=>e.id===id), k=x.app.expenseDeletionKey(g), b=x.app.borradoPendiente(x.s,g);
  x.s=Object.assign({},x.s,{expenses:x.s.expenses.filter(e=>e.id!==id),borradosPend:x.app.borradosPendPon(x.s.borradosPend,[b])},x.app.lapidaPon(x.s,k,relojMovil+=1000)); await x.app.subirBorrado(b,x.set); };
const pendientes=async x=>{ if(x.red) await Promise.all(x.app.borradosPorSubir(x.s).map(b=>x.app.subirBorrado(b,x.set))); };
PAREJAS.push(["dos avisos del movil",{source:"macrodroid",ent:"trade_republic"},{source:"macrodroid",ent:"trade_republic"}],["una sola cuenta con referencia pendiente",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1",obPendingRef:"P1"},{source:"ob",ent:"caixa",obAcc:"a1",obOrd:2}]);
const cuela=(x,y,op)=>{ let una=true; x.paso=async q=>{ if(una&&q.op!=="select"&&(!op||q.op===op)){ una=false; await y.vuelveLaRed(); } }; return x.vuelveLaRed().then(()=>una&&y.vuelveLaRed()).then(()=>{ x.paso=null; }); };
ORDENES["B entra antes de la escritura de A"]=m=>cuela(m.A,m.B); ORDENES["A entra antes de la escritura de B"]=m=>cuela(m.B,m.A);
const CASOS=[];
for(const [que,m1,m2] of PAREJAS){
  const ig=[compra(1,m1),compra(2,m2)], di=[compra(1,m1),otra(m2)];
  CASOS.push(["iguales, importe "+que,ig,async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); },["1:15@20","2:15@20"]]);
  CASOS.push(["iguales, dia "+que,ig,async m=>{ await m.A.corrige(N(1),0,"2026-12-03"); await m.B.corrige(N(2),0,"2026-12-03"); },["1:12@03","2:12@03"]]);
  CASOS.push(["distintas a iguales "+que,di,async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); },["1:15@20","2:15@20"]]);
  CASOS.push(["cruzadas "+que,di,async m=>{ await m.A.corrige(N(1),13); await m.B.corrige(N(2),12); },["1:13@20","2:12@20"]]);
  CASOS.push(["dos veces "+que,di,async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); await m.B.corrige(N(2),20); },["1:15@20","2:20@20"]]);
  CASOS.push(["la misma en los dos "+que,di,async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(1),17); },["1:15@20|1:17@20","2:13@20"]]);
  CASOS.push(["solo una "+que,di,async m=>{ await m.A.corrige(N(1),15); },["1:15@20","2:13@20"]]);
  CASOS.push(["una corregida a la otra que se borra "+que,di,async m=>{ await m.A.corrige(N(1),13); await quita(m.B,N(2)); },["1:13@20"]]);
}
const bien=(ids,q)=>ids.length===q.length&&q.every(x=>x.split("|").some(y=>ids.includes(y)));
const cuenta={}, peores=[], mal=[];
for(const [n,g,haz,q] of CASOS) for(const o of Object.keys(ORDENES)){ const sale={};
  for(const par of ["VV","NV","VN","NN"]){ let r; try{ const m=await siembra(g,o==="a la vez"?1:0,par[0],par[1]); sinRed(m); await haz(m); await ORDENES[o](m); r=await acaba(m); }catch(e){ r={nube:["ERROR "+e.message]}; }
    sale[par]=r; const c=cuenta[par]=cuenta[par]||{bien:0,total:0,peor:0,mejor:0,error:0}; c.total++; const b=k=>r[k]&&bien(r[k],q), bv=k=>sale.VV[k]&&bien(sale.VV[k],q), K=["nube","A","B","CN","CV"];
    if(/^ERROR/.test(r.nube[0]||"")) c.error++; if(K.every(b)) c.bien++; else if(par==="NN") mal.push([n,o,JSON.stringify(r)]);
    if(K.some(k=>bv(k)&&!b(k))){ c.peor++; peores.push([par,n,o,"337:"+JSON.stringify(sale.VV),"aqui:"+JSON.stringify(r)]); } else if(K.some(k=>b(k)&&!bv(k))) c.mejor++; } }
console.log(CASOS.length+" casos x 5 ordenes"); console.table(cuenta); for(const p of peores) console.log("PEOR",p.join(" | ")); for(const p of mal) console.log("MAL NN",p.join(" | "));
