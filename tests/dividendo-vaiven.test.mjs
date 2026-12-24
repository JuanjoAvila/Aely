// EL VAIVÉN DEL DIVIDENDO ENTRE DOS VERSIONES (24/12/2026). La versión publicada pasa sola a Inversión la salida de un dividendo
// reinvertido en cada bajada, y la de prueba la devolvía a contar: con un móvil de cada, cada vuelta a primer plano escribía en
// la nube, sin fin. Aquí corre el updater de verdad de `syncCloudExpenses` contra una nube y un móvil sin actualizar de mentira.
// Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
const AHORA=Date.parse("2026-12-22T18:00:00Z"), copia=x=>JSON.parse(JSON.stringify(x));
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");

function cargar(cambia){
  const mod=Object.fromEntries(order.map(f=>[f,source("src/modules/"+f)]));
  if(cambia){ const [f,de,a]=cambia; assert.equal(mod[f].split(de).length,2,"sin ancla: "+de); mod[f]=mod[f].replace(de,()=>a); }
  const c=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>mod[f]).join("\n")));
  c.__ahora=AHORA;
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[c.__ahora])); } static now(){ return c.__ahora; } };
  // Desde que casa las filas hasta que decide si hay algo que guardar: lo que corre la app, no una copia.
  const A=mod["11-app-main.js"], i=A.indexOf("        const kept=hecha?"), fin="        return rec.state;\n", j=A.indexOf(fin,i);
  assert.ok(i>0&&j>i,"sin ancla en syncCloudExpenses");
  c.baja=vm.runInContext("(function(prev,incoming,readStartedAt,trasLeer){var hecha=null,lista=null,leidas=incoming,cloudGemelos=[],identityScope=expenseIdentityScopes(prev.expenses||[],incoming);\n"+A.slice(i,j+fin.length)+"})",c);
  return c;
}

const fila=(n,dia,amount,category,mas)=>Object.assign({id:uuid(n),ent:"trade_republic",obAcc:"TR1",date:dia+"T12:00:00.000Z",amount,merchant:"Movimiento",obName:"Movimiento",category,source:"ob",status:"BOOK"},mas);
const HOY="2026-12-22";
const estado=(filas,mas)=>copia(Object.assign({
  accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900,rewardInv:"f1"}],
  investments:[{id:"f1",ent:"trade_republic",name:"Fondo ficticio",cur:"EUR",shares:10,value:1000,cost:800}],
  fixed:[],debts:[],goals:[],oneoffs:[],flows:[],expenses:filas,bankTx:[],deleted:[],assets:[],aportaciones:[],obAccounts:[],gemelos:[],budget:500,lastSync:1,_fixMovInvasion2:true,
  settings:{expenseBanks:["trade_republic"],gTotalMode:"split"}},mas));
const cat=(l,n)=>l.find(e=>e.id===uuid(n)).category;

/* Una nube, un móvil sin actualizar y los que hagan falta con esta versión. */
function mundo(c,filas){
  const w={nube:filas.map(copia),escrituras:0};
  const pon=(id,k)=>{ w.nube.find(e=>e.id===id).category=k; w.escrituras++; };
  // Lo que hace la 4.26.330 en cada bajada con estas dos filas: la salida, a Inversión; con un aviso de Saveback, las dos.
  w.vieja=()=>{ const [a,b]=[1,2].map(n=>w.nube.find(e=>e.id===uuid(n))), sb=w.nube.some(e=>e.obName==="Saveback");
    if(sb&&a.category!=="inversion") pon(a.id,"inversion");
    if((sb||a&&a.category!=="inversion")&&b.category!=="inversion") pon(b.id,"inversion"); };
  w.movil=state=>{ const m={state,cambios:0}; m.baja=()=>{
    c.__ahora+=60000;
    const suya=w.nube.map(e=>c.expenseFromRow({id:e.id,fecha:e.date,comercio:e.merchant,importe:e.amount,cat:e.category,source:c.expenseSourceForCloud(e),ob_name:e.obName}));
    const antes=m.state; let sube=null; m.state=c.baja(antes,copia(suya),c.__ahora,x=>{ sube=x; });
    sube.recat.forEach(r=>pon(r.expense.id,r.cat));
    sube.elegidas.forEach(r=>{ pon(r.expense.id,r.cat); m.state=Object.assign({},m.state,{expenses:c.ackCategoryWrite(m.state.expenses,r.expense,r.cat,c.__ahora)}); });
    if(m.state!==antes) m.cambios++;
  }; return m; };
  w.rondas=(n,ms)=>{ const r=[]; for(let i=0;i<n;i++){ w.escrituras=0; ms.forEach(m=>m.cambios=0); w.vieja(); ms.forEach(m=>m.baja()); r.push([w.escrituras,ms.reduce((t,m)=>t+m.cambios,0)]); } return r; };
  return w;
}

function suite(c){
  const fallos=[], caso=(nombre,fn)=>{ c.__ahora=AHORA; try{ fn(); }catch(e){ fallos.push(nombre+": "+e.message); } };
  const mes=s=>{ const b=c.monthBudgetStats(s,AHORA,null,"split"); return [Math.round(b.spent*100),Math.round(b.income*100)]; };
  const par=(x,mas)=>[fila(1,HOY,-x,"ingreso"),fila(2,HOY,x,"otros",mas)];
  const callada=r=>assert.deepEqual(r.slice(2),r.slice(2).map(()=>[0,0]),"desde la tercera ronda ni se escribe ni se repinta: "+JSON.stringify(r));

  caso("si aquí ya contaba, no se escribe nunca y la cifra no se mueve",()=>{
    for(const x of [0.01,0.47,25,199.99]) for(const k of ["otros","ocio"]){
      const w=mundo(c,par(x,{category:k})), m=w.movil(estado(par(x,{category:k}))), antes=mes(m.state), r=w.rondas(5,[m]);
      callada(r); assert.ok(r[0][0]===1&&r[1][0]===0,"solo escribe la otra, y una vez: "+JSON.stringify(r));
      assert.equal(cat(m.state.expenses,2),k,"y conserva la que él puso"); assert.deepEqual(mes(m.state),antes); assert.equal(cat(w.nube,2),"inversion");
    }
  });
  caso("dijo que no: igual, con el «no» puesto",()=>{
    for(const saveback of [false,true]){
      const f=par(25), no=c.dividendoDice(estado(f),f,"no"), sb=saveback?[fila(3,HOY,25,"inversion",{source:"macrodroid",merchant:"Saveback",obName:"Saveback",obAcc:undefined})]:[];
      const w=mundo(c,f.concat(sb)), m=w.movil(estado(f.concat(sb),no)), antes=mes(m.state);
      const r=w.rondas(5,[m]); callada(r); assert.equal(r[1][0],0);
      assert.deepEqual([cat(m.state.expenses,1),cat(m.state.expenses,2)],["ingreso","otros"]); assert.deepEqual(mes(m.state),antes);
    }
  });
  caso("un mes ya cerrado se queda como estaba en este móvil",()=>{
    c.__ahora=Date.parse("2027-01-05T18:00:00Z");
    const w=mundo(c,par(25)), m=w.movil(estado(par(25))); callada(w.rondas(5,[m])); assert.equal(cat(m.state.expenses,2),"otros");
  });
  caso("recién actualizado se corrige una vez, y si ya no queda ninguno viejo la nube se queda bien",()=>{
    const f=par(25,{category:"inversion"}), w=mundo(c,f), m=w.movil(estado(f)); m.baja();
    assert.equal(w.escrituras,1); assert.equal(cat(w.nube,2),"otros"); assert.deepEqual(mes(m.state),[2500,2500]);
    m.baja(); assert.equal(w.escrituras,1,"y no insiste");
    callada(w.rondas(5,[m,w.movil(estado(w.nube))])); assert.equal(cat(m.state.expenses,2),"otros");
  });
  caso("sin la entrada, la otra versión ya no la mueve: se corrige en la nube aunque aquí contara",()=>{
    const f=par(25), w=mundo(c,[Object.assign({},f[1],{category:"inversion"})]), m=w.movil(estado([f[1]],{deleted:[c.expenseDeletionKey(f[0])]}));
    m.baja(); assert.equal(cat(w.nube,2),"otros"); assert.equal(w.escrituras,1);
  });
  caso("lo que él decide sigue llegando del otro móvil: el «sí» y la Inversión puesta a mano",()=>{
    const f=par(25), si=f.map(e=>Object.assign({},e,{category:"inversion"})), s=estado(f), w=mundo(c,si), m=w.movil(estado(f,c.dividendoDice(s,f,"si")));
    m.baja(); m.baja(); assert.equal(w.escrituras,0); assert.deepEqual(mes(m.state),[0,0]);
    const w2=mundo(c,[f[0],si[1]]), m2=w2.movil(estado(f,c.dividendoDice(s,[f[1]],"mano")));
    m2.baja(); m2.baja(); assert.equal(w2.escrituras,0); assert.deepEqual(mes(m2.state),[0,2500]);
  });
  return fallos;
}

assert.deepEqual(suite(cargar()),[],"la suite pasa sobre el código real");
const B="08-motor-bank.js";
const MUTANTES=[
  ["11-app-main.js","reconcileObDupes(fixMovInvasion(promo.state),prev)","reconcileObDupes(fixMovInvasion(promo.state))"],
  [B,"if(!seQueda(e)) recat.push(","recat.push("],
  [B,"&&!seQueda(g)&&","&&"],
  [B,"const p=antes&&laMueve(e)&&","const p=antes&&"],
  [B,"category:p.category})","category:\"otros\"})"],
  [B,"JSON.stringify(y)===JSON.stringify(p)?p:y","y"],
  [B,"quedan=antes.expenses;","quedan=quedan;"],
  [B,"if(recompensaDe(x)===\"saveback\") return Math.abs","if(false) return Math.abs"],
  [B,"!!p&&p.category!==\"inversion\"&&!!(calla","!!p&&!!(calla"],
];
assert.deepEqual(MUTANTES.filter(m=>!suite(cargar(m)).length).map(m=>m[1]),[],"mutantes vivos");
console.log("dividendo-vaiven OK ("+MUTANTES.length+" mutantes cazados)");
