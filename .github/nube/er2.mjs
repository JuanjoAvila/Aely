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
const L=fs.readFileSync(process.env.RAMA+"/tests/helpers/lector-337.txt","utf8").split("\n/* ===== */\n"); const VER={N:version(process.env.RAMA),V:{app:new vm.Script(L[0]),bloque:L[1],editaJs:[L[2]],colaJs:"",copias:[],usadas:0}};
let total=0,fallos=0;
async function test(name,fn){ try{ await fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n").slice(0,14).join("\n  ")); } }
const es=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);

let R=Math.random; const semilla=n=>()=>{ n|=0; n=n+0x6D2B79F5|0; let t=Math.imul(n^n>>>15,1|n); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const T=Date.parse("2026-12-22T10:00:00.000Z"), copia=x=>JSON.parse(JSON.stringify(x)), espera=async n=>{ for(let k=(n?Math.floor(R()*4):0);k>0;k--) await new Promise(r=>setImmediate(r)); };
// La tabla: clave primaria, índice único y la hora del servidor. Cada escritura es atómica, como en la base.
function tablaNueva(){
  const filas=[]; let reloj=T-86400000;
  const hora=()=>new Date(reloj=Math.max(reloj+1000,relojMovil+500)).toISOString(), iso=v=>new Date(v).toISOString();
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
  n.corrige=function(id,importe,dia,mas,nombre){ const s=n.s, orig=s.expenses.find(e=>e.id===id), origDay=orig.date.slice(0,10);
    let upd=new Function("orig","merch","signed","cat","newDay","origDay","state","ranuraLibre","borradosPorSubir","esFilaDeBanco","ordinalPropio","gastoCorregido","Date",v.editaJs[0]+"\nreturn upd;")(orig,nombre||orig.merchant,importe||orig.amount,orig.category,dia||origDay,origDay,s,sb.ranuraLibre,sb.borradosPorSubir,sb.esFilaDeBanco,sb.ordinalPropio,sb.gastoCorregido,{now:()=>relojMovil+60000});
    upd=Object.assign({},upd,mas); if(nombre&&/^ob/.test(orig.source)&&upd.obName==null) upd.obName=orig.merchant; const dudosa=!!sb.edicionDudosa&&sb.edicionDudosa(s,orig,upd);
    n.s=Object.assign({},s,{expenses:s.expenses.map(x=>x.id===id?upd:x)},sb.lapidasAlCorregir?sb.lapidasAlCorregir(s,orig,upd,relojMovil+=60000,dudosa):sb.lapidasAlEditar(s,sb.expenseDeletionKey(orig),sb.expenseDeletionKey(upd),relojMovil+=60000,dudosa));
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
async function siembra(gastos,tarda,vA,vB){ VER.N.usadas=VER.V.usadas=0; relojMovil=T-86400000; const tabla=tablaNueva(), A0=movil(tabla,[],0,"N");
  for(const g of gastos) await A0.cloud.addExpense(g,"u1"); tabla.adelanta(T-1000); relojMovil=T;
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
  x.s=Object.assign({},x.s,{expenses:x.s.expenses.filter(e=>e.id!==id),borradosPend:x.app.borradosPendPon(x.s.borradosPend,[b])},x.app.lapidaPon(x.s,k,relojMovil+=60000)); await x.app.subirBorrado(b,x.set); };
const pendientes=async x=>{ if(x.red) await Promise.all(x.app.borradosPorSubir(x.s).map(b=>x.app.subirBorrado(b,x.set))); };
PAREJAS.push(["dos avisos del movil",{source:"macrodroid",ent:"trade_republic"},{source:"macrodroid",ent:"trade_republic"}],["una sola cuenta con referencia pendiente",{source:"ob",ent:"caixa",obAcc:"a1",extId:"R1",obPendingRef:"P1"},{source:"ob",ent:"caixa",obAcc:"a1",obOrd:2}]);
const cuela=(x,y,op)=>{ let una=true; x.paso=async q=>{ if(una&&q.op!=="select"&&(!op||q.op===op)){ una=false; await y.vuelveLaRed(); } }; return x.vuelveLaRed().then(()=>una&&y.vuelveLaRed()).then(()=>{ x.paso=null; }); };
ORDENES["B entra antes de la escritura de A"]=m=>cuela(m.A,m.B); ORDENES["A entra antes de la escritura de B"]=m=>cuela(m.B,m.A);

import os from "node:os"; try{ os.setPriority(19); }catch{}
const DE=+process.argv[2], N0=+process.argv[3], PARES=(process.argv[4]||"NN").split(","), ORD=(process.argv[5]||"")||null;
const quien=PAREJAS, r=k=>Math.floor(R()*k), de=l=>l[r(l.length)];
// Un guion al azar: compras, lo que hace cada móvil, cuándo vuelve la red, si se cierra o se reinicia, y si una lectura se cuela.
function guion(){ const [que,m1,m2]=de(quien), g=[compra(1,m1),compra(2,Object.assign({},m2,R()<.5?{amount:13,obOrd:undefined,date:compra(1).date}:{}))]; if(R()<.4) { const m3=Object.assign({},de(quien)[1],{amount:14}); if(m3.extId) m3.extId="R3"; if(m3.obPendingRef) m3.obPendingRef="P3"; g.push(compra(3,m3)); };
  const pasos=[], n=1+r(4); for(let i=0;i<n;i++) pasos.push({m:r(2),q:de(["corrige","corrige","corrige","dia","quita","lee","red","cierra","alta","altaDos","renombra"]),id:N(1+r(g.length+(pasos.some(p=>/^alta/.test(p.q))?1:0))),x:de([12,13,15,17]),d:de(["2026-12-03","2026-12-21"]),k:de(quien)[1+r(2)],h:de([0,3,3600000])});
  return {que,g,pasos,sin:[R()<.8,R()<.8],fin:de(["ab","ba","vez","cierraA","cierraB","cierran"]),tarda:R()<.5?1:0,sem:r(1e9)}; }
async function corre(G,par){ R=semilla(G.sem); const m=await siembra(G.g,G.tarda,par[0],par[1]), M=[m.A,m.B]; M.forEach((x,i)=>{ if(G.sin[i]) x.red=false; }); const quiere={}, nacio={};
  G.g.forEach(e=>{ quiere[e.id]=[{},{}]; });
  for(const p of G.pasos){ const x=M[p.m], e=x.s.expenses.find(f=>f.id===p.id&&!x.app.expenseIsTombstoned(f,x.app.expenseDeletedSet(x.s)));
    if(p.q==="alta"||p.q==="altaDos"){ // un cargo nuevo que llega a un móvil, o a los dos por su cuenta con otro id
      if(quiere[N(4)]) continue; const mas=Object.assign({},p.k,{obOrd:undefined},p.k.extId?{extId:"R4"}:null,p.k.obPendingRef?{obPendingRef:"P4"}:null), f=new Date(Date.parse(compra(1).date)+p.h+7).toISOString(); quiere[N(4)]=[{},{}]; if(p.q==="altaDos") quiere[N(5)]=[{},{}];
      for(const [y,k] of p.q==="alta"?[[x,4]]:[[x,4],[M[1-p.m],5]]){ const e=compra(k,Object.assign({amount:p.x,date:f},mas)); if(!mas.source&&p.q==="altaDos"&&k===5){ delete quiere[N(5)]; continue; }
        const y1=y.app.ranuraLibre(y.s.expenses,e,e); y.s=Object.assign({},y.s,{expenses:y.s.expenses.concat(y1)}); if(y.red) await y.cloud.addExpense(y1,"u1"); }
      continue; }
    if(p.q==="renombra"){ if(!e||e.amount===p.x) continue; await x.corrige(p.id,p.x,"",null,"Café Luna"); quiere[p.id][p.m]={v:p.x+"@"+e.date.slice(8,10),t:relojMovil}; continue; }
    if(p.q==="corrige"||p.q==="dia"){ if(!e) continue; const imp=p.q==="dia"?e.amount:p.x, d=p.q==="dia"?p.d:e.date.slice(0,10); if(imp===e.amount&&d===e.date.slice(0,10)) continue;
      await x.corrige(p.id,p.q==="dia"?0:p.x,p.q==="dia"?p.d:""); quiere[p.id][p.m]={v:imp+"@"+d.slice(8),t:relojMovil}; }
    else if(p.q==="quita"){ if(!e||G.pasos.filter(o=>o.id===p.id).length>1) continue; await quita(x,p.id); quiere[p.id][p.m]={v:null}; }
    else if(p.q==="lee") await x.lee(); else if(p.q==="red") await x.vuelveLaRed(); else x.cierra(); }
  const v=async x=>x.vuelveLaRed(), z=x=>{ x.cierra(); x.red=true; };
  if(G.fin==="ab"){ await v(m.A); await v(m.B); } else if(G.fin==="ba"){ await v(m.B); await v(m.A); } else if(G.fin==="vez") await Promise.all([v(m.A),v(m.B)]);
  else if(G.fin==="cierraA"){ z(m.A); await v(m.B); } else if(G.fin==="cierraB"){ z(m.B); await v(m.A); } else { z(m.A); z(m.B); }
  const s=await acaba(m);
  // Reinicio y vuelta a leer: nada debe alternar.
  const antes=JSON.stringify([m.A.ids(),m.B.ids(),enTabla(m.tabla)]); m.A.cierra(); m.B.cierra(); for(let i=0;i<2;i++){ await m.A.lee(); await m.B.lee(); } s.quieto=antes===JSON.stringify([m.A.ids(),m.B.ids(),enTabla(m.tabla)]);
  s.quiere=Object.fromEntries(G.g.concat(quiere[N(4)]?compra(4,{amount:(G.pasos.find(p=>/^alta/.test(p.q))||{}).x}):[],quiere[N(5)]?compra(5,{amount:(G.pasos.find(p=>/^alta/.test(p.q))||{}).x}):[]).map(e=>{ const q=quiere[e.id], base=e.amount+"@"+String(e.date).slice(8,10), l=q.map(x=>x.v).filter(x=>x!==undefined); return [e.id.slice(-1),l.length?[...new Set(l)]:[base]]; }));
  return s; }
// Bien = cada compra sale una vez y con una de las últimas respuestas; la borrada, ninguna.
const nota=(ids,q)=>{ const t={falta:0,doble:0,otra:0}; for(const [k,v] of Object.entries(q)){ const x=ids.filter(i=>i.startsWith(k+":")).map(i=>i.slice(2)); if(!x.length&&!v.includes(null)) t.falta++; if(x.length>1) t.doble++; if(x.some(i=>!v.includes(i))&&!(x.length>1)) t.otra++; } return t; };

/* ESTRICTO: compra por compra y móvil por móvil. Lo que con la 337 se veía una vez y aquí falta o sale doble; y la borrada que allí no salía y aquí sí. */
const K=["A","B","CN","CV"], tot={}, ej=[], cuenta=(ids,k)=>ids.filter(i=>i.startsWith(k+":")).length;
/* Dos iguales que se funden en una fila (avisos): cuál de los dos id queda no cambia lo que se ve. */
const cifras=ids=>ids.map(i=>i.slice(2)).sort().join();
const bienVisto=(ids,q)=>{ let l=['']; for(const v of Object.values(q)) l=l.flatMap(p=>v.map(x=>x===null?p:p+x+',')); const c=cifras(ids); return l.some(x=>x.split(',').filter(Boolean).sort().join()===c); };
const peores=(s,v)=>{ const l=[]; for(const m of K) for(const k of Object.keys(s.quiere)){ if(cifras(v[m])===cifras(s[m])||bienVisto(s[m],s.quiere)) continue; const a=cuenta(v[m],k), b=cuenta(s[m],k), solo=s.quiere[k].length===1&&s.quiere[k][0]===null; if(!s.quiere[k].includes(null)&&a===1&&b!==1) l.push(m+k+(b?"doble":"falta")); if(solo&&!a&&b) l.push(m+k+"revive"); if(!s.quiere[k].includes(null)&&a===1&&b===1&&s.quiere[k].includes(v[m].find(i=>i.startsWith(k+":")).slice(2))&&!s.quiere[k].includes(s[m].find(i=>i.startsWith(k+":")).slice(2))) l.push(m+k+"cifra"); } if(!s.quieto&&v.quieto) l.push("vaiven"); return l; };
const LISTA=DE<0?process.argv[3].split(",").map(Number):null;
for(const n of LISTA||Array.from({length:N0},(_,i)=>DE+i)){ R=semilla(n*7919+1); const G=guion(); let v; try{ v=await corre(G,"VV"); }catch(e){ ej.push(["ERROR",n,"VV",e.message]); continue; }
  for(const par of PARES){ const c=tot[par]=tot[par]||{total:0,mal:0,falta:0,doble:0,revive:0,cifra:0,orden:0,mejor:0,vaiven:0,error:0}; c.total++; let s; try{ s=await corre(G,par); }catch(e){ c.error++; ej.push(["ERROR",n,par,e.message]); continue; }
    const p=peores(s,v); if(!p.length){ if(peores(v,Object.assign({},s)).length) c.mejor++; continue; }
    let orden=false; if(G.fin==="vez") for(const fin of ["ab","ba"]) if(!peores(s,await corre(Object.assign({},G,{fin}),"VV")).length) orden=true;
    if(orden) c.orden++; else { c.mal++; for(const z of ["falta","doble","revive","cifra","vaiven"]) if(p.some(x=>x.endsWith(z))) c[z]++; }
    ej.push([orden?"ORDEN":"MAL",n,par,p.join(),G.que,JSON.stringify({g:G.g.map(e=>[e.id.slice(-1),e.source,e.ent,e.obAcc,e.extId,e.obPendingRef,e.obOrd,e.amount].map(x=>x==null?"":x).join("/")),pasos:G.pasos.map(q=>"AB"[q.m]+" "+q.q+" "+q.id.slice(-1)+" "+(q.q==="corrige"||q.q==="renombra"?q.x:q.q==="dia"?q.d:/^alta/.test(q.q)?q.x+JSON.stringify(q.k)+"+"+q.h:"")),sin:G.sin,fin:G.fin,tarda:G.tarda}),"337 "+JSON.stringify(v),"aqui "+JSON.stringify(s)]); } }
console.log(JSON.stringify(tot)); for(const e of ej) console.log(e.join(" | "));
