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

let R=Math.random; const semilla=n=>()=>{ n|=0; n=n+0x6D2B79F5|0; let t=Math.imul(n^n>>>15,1|n); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const T=Date.parse("2026-12-22T10:00:00.000Z"), copia=x=>JSON.parse(JSON.stringify(x)), espera=async n=>{ for(let k=(n?Math.floor(R()*4):0);k>0;k--) await new Promise(r=>setImmediate(r)); };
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
  n.ids=()=>n.s.expenses.filter(e=>!sb.expenseIsTombstoned(e,sb.expenseDeletedSet(n.s))).map(e=>(FILTRO==="5"?"x":e.id.slice(-1))+":"+e.amount+"@"+String(e.date).slice(8,10)).sort();
  n.recibe=otro=>{ const u=sb.unionPorHora(n.s.deleted,n.s.deletedAt,otro.s.deleted,otro.s.deletedAt); n.s=Object.assign({},n.s,{deleted:u.lista,deletedAt:u.at}); };
  return n;
}
const N=n=>"33333333-3333-4333-8333-33333333333"+n;
const compra=(n,mas)=>Object.assign({id:N(n),date:"2026-12-20T09:00:00.00"+(n-1)+"Z",amount:12,merchant:"Café Sol",category:"restaurantes",source:"manual"},mas);
const enTabla=t=>t.filas.map(r=>(FILTRO==="5"?"x":r.id.slice(-1))+":"+r.importe+"@"+r.fecha.slice(8,10)).sort();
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

import os from "node:os"; try{ os.setPriority(19); }catch{}
// Bien = cada compra sale una vez y con una de las últimas respuestas; la borrada, ninguna.
const nota=(ids,q)=>{ const t={falta:0,doble:0,otra:0}; if(FILTRO==="5"){ const l=ids.map(i=>i.slice(2)); for(const v of Object.values(q)){ const i=l.findIndex(x=>v.includes(x)); if(i>=0) l.splice(i,1); else if(!v.includes(null)) t.falta++; } t.doble=l.length; return t; } for(const [k,v] of Object.entries(q)){ const x=ids.filter(i=>i.startsWith(k+":")).map(i=>i.slice(2)); if(!x.length&&!v.includes(null)) t.falta++; if(x.length>1) t.doble++; if(x.some(i=>!v.includes(i))&&!(x.length>1)) t.otra++; } return t; };

const AV={source:"macrodroid",ent:"trade_republic"};
const TIPOS=[["a mano",{}],["banco con ref",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1"}],["banco sin ref",{source:"ob",ent:"caixa",obAcc:"a1"}],["banco sin cuenta",{source:"ob",ent:"trade_republic"}],["aviso",AV]];
const PARES=["VV","NV","VN","NN"], K=["nube","A","B","CN","CV"], FILTRO=process.argv[2];
const cuenta={}; const ej=[];
function apunta(prueba,que,sale){ const c=cuenta[prueba]=cuenta[prueba]||{casos:0}; const v=sale.VV; if(v.err) console.log("ERR VV",prueba,que,v.err);
  const nv=K.map(k=>nota(v[k],v.quiere)); c.casos++; const iguales=x=>["A","B","CN","CV"].every(k=>JSON.stringify(x[k])===JSON.stringify(x.A)); const malo=n=>n.some(x=>x.falta+x.doble+x.otra);
  c.VVbien=(c.VVbien||0)+!malo(nv); c.VVdistintos=(c.VVdistintos||0)+!iguales(v);
  for(const p of PARES.slice(1)){ const x=sale[p]; if(!x) continue; if(x.err){ c.err=(c.err||0)+1; ej.push(["ERR",prueba,que,p,x.err]); continue; } const n=K.map(k=>nota(x[k],x.quiere)), t=l=>l.reduce((a,z)=>a+z.falta*100+z.doble+z.otra,0);
    c[p+"bien"]=(c[p+"bien"]||0)+!malo(n); c[p+"distintos"]=(c[p+"distintos"]||0)+!iguales(x); if(!x.quieto){ c[p+"vaiven"]=(c[p+"vaiven"]||0)+1; if(v.quieto) ej.push(["VAIVEN",prueba,que,p,JSON.stringify(x)]); }
    const mal=K.filter((k,q)=>["falta","doble","otra"].some(z=>n[q][z]>nv[q][z])); if(mal.length){ const rep=t(n)<=t(nv)&&mal.length===1&&p["AB".indexOf(mal[0])]==="V", d=rep?"reparto":"PEOR"; c[p+d]=(c[p+d]||0)+1; ej.push([d,prueba,que,p,mal.join(),"337 "+JSON.stringify(v),"aqui "+JSON.stringify(x)]); }
    if(p==="NN"&&malo(n)) ej.push(["resto",prueba,que,p,"337 "+JSON.stringify(v),"aqui "+JSON.stringify(x)]); } }
const remate=async(m,quiere)=>{ const s=await acaba(m); const f=()=>JSON.stringify([m.A.ids(),m.B.ids(),enTabla(m.tabla)]), antes=f(); m.A.cierra(); m.B.cierra(); for(let i=0;i<3;i++){ await m.A.lee(); await m.B.lee(); } s.quieto=antes===f(); s.quiere=quiere; return s; };
const prueba=async(nombre,que,fn)=>{ if(process.argv[3]&&!que.includes(process.argv[3])) return; const sale={}; for(const p of PARES){ R=semilla(11); try{ sale[p]=await fn(p); }catch(e){ sale[p]={err:e.stack.slice(0,300)}; } } apunta(nombre,que,sale); };

// C1: un movimiento REAL igual al corregido salvo un dato. Tiene que salir siempre, una vez.
if(/1/.test(FILTRO)) for(const [tq,m1] of TIPOS){ const banco=m1.source==="ob";
  const clones=[["otro banco",{source:"ob",ent:"bbva",obAcc:"b1",extId:m1.extId&&"R9"}],["otra cuenta, misma referencia",{obAcc:"a2",source:"ob",ent:"caixa",extId:m1.extId}],["otra referencia",{extId:"R2",source:"ob",ent:m1.ent||"caixa",obAcc:m1.obAcc}],["un día después",{date:"2026-12-21T09:00:00.000Z"}],
    ["Ana en el nombre",{merchant:"Café Sol Ana"}],["Ana en el nombre a mano",{merchantEdited:true,merchant:"Café Sol",obName:"Ana"}],["Ana en la nota",{note:"Ana",noteEdited:true}],["Ana en el concepto",{note:"Pago de Ana"}],["categoría a mano",{category:"ocio",catEdited:true}],["igual del todo",{}]];
  for(const [cq,mas] of clones) for(const imp of [12,15,17]) for(const nOrd of Object.keys(ORDENES)) for(const act of [[15,17],[15,15],[17,0]]){
    if(imp!==12&&nOrd==="a la vez") continue;
    await prueba("C1",[tq,cq,imp,nOrd,act].join(" / "),async p=>{ const g=[compra(1,m1),compra(2,Object.assign({},m1,{date:compra(1).date},{amount:imp},mas))]; if(banco&&!g[1].extId&&g[1].amount===12&&g[1].ent===m1.ent&&g[1].obAcc===m1.obAcc&&g[1].date===g[0].date&&g[1].merchant===g[0].merchant) g[1].obOrd=2;
      const m=await siembraIds(g,p); sinRed(m); await m.A.corrige(N(1),act[0]); if(act[1]) await m.B.corrige(N(1),act[1]); await ORDENES[nOrd](m); return remate(m,{1:[...new Set(act.filter(Boolean))].map(x=>x+"@20"),2:[g[1].amount+"@"+g[1].date.slice(8,10)]}); }); } }
async function siembraIds(g,p){ return siembra(g,0,p[0],p[1]); }

// C4: lo que sincroniza el estado (tres vías, gemelos y lápidas), en los dos órdenes, con reinicio y un tercero.
const doc=()=>({v:null,rev:0});
const sube=(x,d)=>{ d.v=copia(x.app.slimForCloud(x.s)); d.v._savedAt=relojMovil; d.rev++; x.s=Object.assign({},x.s,{_stateSync:{owner:"u1",revision:d.rev,base:x.app.estadoSyncBase(d.v),conflictos:[]}}); };
const baja=(x,d,nuevoLocal)=>{ if(!d.v) return; const prev=x.s, c=copia(d.v), e=x.app.estadoSyncPull(prev,c,"u1",d.rev,true,nuevoLocal); let b=nuevoLocal?Object.assign({},prev):Object.assign({},prev,c,{expenses:prev.expenses,borradosPend:prev.borradosPend});
  if(e.fusion) e.fusion.claves.forEach(k=>{ if(k in e.fusion.estado) b[k]=e.fusion.estado[k]; else delete b[k]; }); b._stateSync=e._stateSync; b.gemelos=x.app.fusionarGemelos(prev.gemelos,c.gemelos); Object.assign(b,x.app.lapidasUnion(prev,c)); x.s=copia(b); };
const saca=async(x,id)=>{ const e=x.s.expenses.find(f=>f.id===id); if(e) await quita(x,id); };
if(/4/.test(FILTRO)) for(const [tq,m1] of TIPOS) for(const [aq,haz,quiere] of [
   ["A borra, B corrige después",async m=>{ await saca(m.A,N(1)); relojMovil+=60000; await m.B.corrige(N(1),17); },{1:["17@20",null],2:["13@20"]}],["B corrige, A borra después",async m=>{ await m.B.corrige(N(1),17); relojMovil+=60000; await saca(m.A,N(1)); },{1:[null,"17@20"],2:["13@20"]}],
   ["cada uno corrige una, a cifras distintas",async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(2),17); },{1:["15@20"],2:["17@20"]}],["cada uno corrige una, a la misma",async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); },{1:["15@20"],2:["15@20"]}],
   ["A la corrige y B, más tarde, también",async m=>{ await m.A.corrige(N(1),15); relojMovil+=60000; await m.B.corrige(N(1),17); },{1:["17@20","15@20"],2:["13@20"]}],["B la corrige y A, más tarde, también",async m=>{ await m.B.corrige(N(1),17); relojMovil+=60000; await m.A.corrige(N(1),15); },{1:["15@20","17@20"],2:["13@20"]}],
   ["A cambia el día y B, más tarde, el importe",async m=>{ await m.A.corrige(N(1),0,"2026-12-03"); relojMovil+=60000; await m.B.corrige(N(1),17); },{1:["17@20","12@03"],2:["13@20"]}]])
 for(const orden of ["AB","BA"]) for(const nuevo of ["quien sube","quien baja"]) for(const reinicia of [0,1]) for(const extra of ["","fila tarde","lectura a medias","otro id"])
  await prueba("C4",[tq,aq,orden,nuevo,reinicia?"reinicio":"",extra].join(" / "),async p=>{ const m=await siembra([compra(1,m1),compra(2,Object.assign({},m1,m1.extId?{extId:"R2"}:{},{amount:13}))],0,p[0],p[1]), d=doc(), q=Object.assign({},quiere), nl=nuevo==="quien baja"; sube(m.A,d); baja(m.B,d,false); sinRed(m); relojMovil=Date.parse("2026-12-22T11:30:00Z");
   if(extra==="otro id"){ const e=m.B.s.expenses.find(x=>x.id===N(2)); m.B.s.expenses=m.B.s.expenses.map(x=>x===e?Object.assign({},e,{id:N(7)}):x); if(/cada uno/.test(aq)) return {nube:[],A:[],B:[],CN:[],CV:[],quiere:{},quieto:true}; }
   await haz(m); m.tabla.adelanta(relojMovil+1000); const L=orden==="AB"?[m.A,m.B]:[m.B,m.A];
   for(const x of L){ await x.vuelveLaRed(); if(extra==="lectura a medias"){ const f=m.tabla.filas.splice(0,1); m.tabla.filas.push(...f); x.red=true; } baja(x,d,nl); sube(x,d); await x.lee(); if(reinicia) x.cierra(); }
   if(extra==="fila tarde"){ await m.A.cloud.addExpense(compra(3,Object.assign({},m1,m1.extId?{extId:"R3"}:{},{amount:14})),"u1"); q[3]=["14@20"]; }
   for(let i=0;i<3;i++) for(const x of i%2?L.slice().reverse():L){ baja(x,d,nl); await x.lee(); sube(x,d); if(reinicia&&i===1) x.cierra(); }
   return remate(m,q); });

// C4b: el banco vuelve a mandar las dos compras con su cifra de siempre (entera o a medias) antes o después de leer la nube.
const src2=fs.readFileSync(process.env.RAMA+"/supabase/functions/_shared/enablebanking.ts","utf8"); const {transformSync}=(await import("node:module")).createRequire(process.env.ESB)("esbuild");
const EB=await import("data:text/javascript;base64,"+Buffer.from(transformSync(src2,{loader:"ts",format:"esm"}).code).toString("base64"));
const crudo=(imp,ref)=>EB.mapTransaction(Object.assign({booking_date:"2026-12-20",transaction_amount:{amount:imp.toFixed(2)},credit_debit_indicator:"DBIT",creditor:{name:"Café Sol"},bank_transaction_code:{description:"Card payment"}},ref?{entry_reference:ref}:{}));
let vistos=0;
const banco=(x,cuales,aspsp,ref)=>{ const l=[{aspsp,ok:true,accounts:[{ok:true,uid:"a1",iban:"a1",transactions:cuales.map(i=>crudo(i===1?12:13,ref?"R"+i:null))}]}]; const s=Object.assign({fixed:[],flows:[],settings:{brokersOn:["trade_republic"]}},x.s,{accounts:[{id:"c",ent:aspsp==="Trade Republic"?"trade_republic":"caixabank",role:"diario",spendFrom:true,value:1000}]});
  const add=x.app.importObExpenses(s,x.app.flattenBankTx(l),l)||[]; const l2=copia(Array.from(add)); vistos+=l2.length; x.s=Object.assign({},x.s,{expenses:l2.concat(x.s.expenses)}); };
if(/5/.test(FILTRO)) for(const [tq,m1,asp] of [["con ref",{source:"ob",ent:"caixabank",obAcc:"a1",extId:"R1"},"CaixaBank"],["sin ref",{source:"ob",ent:"caixabank",obAcc:"a1"},"CaixaBank"],["sin cuenta",{source:"ob",ent:"trade_republic"},"Trade Republic"],["aviso",AV,"Trade Republic"]])
 for(const [aq,haz,quiere] of [["corrige una",async m=>{ await m.A.corrige(N(1),15); },{1:["15@20"],2:["13@20"]}],["corrige las dos",async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(2),17); },{1:["15@20"],2:["17@20"]}],["los dos la misma",async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(1),17); },{1:["15@20","17@20"],2:["13@20"]}],["borra y corrige otra a su cifra",async m=>{ await quita(m.A,N(1)); await m.A.corrige(N(2),12); },{1:[null],2:["12@20"]}]])
 for(const cuales of [[1,2],[1],[2]]) for(const cuando of ["sin red","antes de leer","después de leer"]) for(const quien of ["A","B"]) await prueba("C4b",[tq,aq,"banco "+cuales,cuando,quien].join(" / "),async p=>{
   const m=await siembra([compra(1,m1),compra(2,Object.assign({},m1,m1.extId?{extId:"R2"}:{},{amount:13}))],0,p[0],p[1]); sinRed(m); await haz(m); const b=()=>banco(m[quien],cuales,asp,!!m1.extId);
   if(cuando==="sin red") b(); await m.A.vuelveLaRed(); await m.B.vuelveLaRed(); if(cuando==="antes de leer") b(); await m.A.lee(); await m.B.lee(); if(cuando==="después de leer") b(); const s=await remate(m,quiere); b(); await m[quien].lee(); s[quien]=m[quien].ids(); return s; });
if(vistos||/5/.test(FILTRO)) console.log("filas que ha metido el banco:",vistos);

// C3: lo escribe la publicada; se abre con la nueva; ocho lecturas alternando versión; vuelta a la publicada y otra vez a la nueva.
const pasa=(m,cual,v)=>{ const x=m[cual], y=movil(m.tabla,[],0,v); y.s=copia(x.s); y.red=x.red; y.reabre=true; if(y.app.borradosDestapados) y.s=copia(y.app.borradosDestapados(y.s)); m[cual]=y; };
if(/3/.test(FILTRO)) for(const [tq,m1] of TIPOS) for(const [aq,haz,quiere] of [
   ["corregida sin red",async m=>{ await m.A.corrige(N(1),15); },{1:["15@20","12@20"],2:["13@20"]}],["corregida dos veces",async m=>{ await m.A.corrige(N(1),15); await m.A.corrige(N(1),17); },{1:["17@20"],2:["13@20"]}],["corregida y devuelta",async m=>{ await m.A.corrige(N(1),15); await m.A.corrige(N(1),12); },{1:["12@20"],2:["13@20"]}],
   ["borrada sin red",async m=>{ await quita(m.A,N(1)); },{1:[null],2:["13@20"]}],["borrada sin red y otra a su cifra",async m=>{ await quita(m.A,N(1)); await m.A.corrige(N(2),12); },{1:[null],2:["12@20"]}],["corregida en los dos",async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(1),17); },{1:["15@20","17@20"],2:["13@20"]}],
   ["dos a la misma cifra",async m=>{ await m.A.corrige(N(1),15); await m.B.corrige(N(2),15); },{1:["15@20"],2:["15@20"]}],["otro día en los dos",async m=>{ await m.A.corrige(N(1),0,"2026-12-03"); await m.B.corrige(N(1),0,"2026-12-05"); },{1:["12@03","12@05"],2:["13@20"]}]])
 for(const quien of ["A","AB"]) for(const cuando of ["sin subir","subido"]) for(const red of [true,false]) await prueba("C3",[tq,aq,"se actualiza "+quien,cuando,red?"":"cerrada antes de subir"].join(" / "),async p=>{
   if(p==="NV"||p==="VN") return {nube:[],A:[],B:[],CN:[],CV:[],quiere:{},quieto:true}; const cand=p==="NN", m=await siembra([compra(1,m1),compra(2,Object.assign({},m1,m1.extId?{extId:"R2"}:{},{amount:13}))],0,"V","V"), d=doc(); sinRed(m); await haz(m);
   if(cuando==="subido"){ await m.A.vuelveLaRed(); await m.B.vuelveLaRed(); await m.A.lee(); await m.B.lee(); } else if(red){ m.A.cierra(); m.B.cierra(); } m.A.red=m.B.red=true; const v=x=>cand?x:"V", S=()=>JSON.stringify([m.A.ids(),m.B.ids()]);
   for(const c of quien) pasa(m,c,v("N"));
   const vis=[]; for(let i=0;i<8;i++){ await m.A.lee(); await m.B.lee(); sube(m.A,d); baja(m.B,d,i%2===0); sube(m.B,d); baja(m.A,d,i%2===1); vis.push(S()); for(const c of quien) pasa(m,c,v(i%2?"N":"V")); }
   for(const c of quien) pasa(m,c,"V"); await m.A.lee(); await m.B.lee(); const vuelta=S(); for(const c of quien) pasa(m,c,v("N")); const s=await remate(m,quiere); s.quieto=s.quieto&&vis.slice(3).every(x=>x===vis[7])&&vuelta===vis[7]; return s; });
console.table(cuenta); const agr={}; for(const e of ej){ const k=e[0]+" "+e[1]; agr[k]=(agr[k]||0)+1; } console.log(JSON.stringify(agr)); for(const e of ej) console.log(e.join(" | "));
