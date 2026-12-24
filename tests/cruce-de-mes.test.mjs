/* EL MES CAMBIA CON LA APP ABIERTA (23/12/2026). El recorrido con la app de verdad está en
   `e2e/cruce-de-mes.spec.mjs`; aquí, el cierre a solas: que da lo mismo que recargar, que no se hace dos
   veces y que la mezcla con la nube no pierde el mes. Datos inventados. */
import assert from "node:assert/strict";
import fs from "node:fs";
import {test} from "node:test";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
process.env.TZ="Europe/Madrid";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
const reloj={t:0};
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };
const json=x=>JSON.parse(JSON.stringify(x));
const NOV30=new Date(2026,10,30,23,30).getTime(), DIC1=new Date(2026,11,1,0,5).getTime(), FEB1=new Date(2027,1,1,9).getTime();

// Una diaria llevada a mano y una de recibos; el cierre de noviembre resta 300 en la primera y 50 en la segunda.
const estado=(mas,acc)=>Object.assign({
  accounts:[Object.assign({id:"d",ent:"revolut",role:"diario",spendFrom:true,value:5000},acc),{id:"r",ent:"sabadell",role:"fijos",value:2000}],
  expenses:[{id:"g1",date:"2026-11-12T12:00:00.000Z",merchant:"Compra",amount:300,category:"super",source:"manual",ent:"revolut"}],
  fixed:[{id:"f1",name:"Luz",amount:50,day:10,freq:"mes",ent:"sabadell",type:"gasto"}],
  investments:[{id:"i1",name:"Fondo",shares:10,value:1000,cost:900,cur:"EUR"}],
  debts:[],bankTx:[],oneoffs:[],flows:[],goals:[],deleted:[],assets:[],aportaciones:[],obAccounts:[],settings:{expenseBanks:["revolut","traderepublic"]},budget:800,
  trAnchor:"2026-11",_dynBalAnchored:true,_netoUnaCuenta:true},mas);
const saldos=s=>Object.fromEntries(s.accounts.map(a=>[a.id,a.value]));
const CASOS={
  "a mano":estado(),
  "una cuenta para todo":estado(null,{role:"ambos"}),
  "con redondeo, aporte e intereses":estado(null,{ent:"traderepublic",roundup:true,roundupManual:7,savebackManual:5,rewardInv:"i1",monthlyInvest:50,interestApr:2}),
};

test("sin mes que cerrar devuelve el mismo estado, y al cerrar no toca los gastos",()=>{
  reloj.t=NOV30; const s=estado(); assert.equal(c.cierraMesVivo(s),s);
  reloj.t=DIC1; const n=c.cierraMesVivo(s);
  assert.notEqual(n,s); assert.equal(n.expenses,s.expenses); assert.equal(n.fixed,s.fixed);
  assert.equal(c.cierraMesVivo(n),n,"ya cerrado, tampoco cambia");
  for(const raro of [null,{},estado({trAnchor:undefined}),estado({expenses:undefined}),estado({accounts:[{id:"r",ent:"sabadell",value:1}]})])
    assert.equal(c.cierraMesVivo(raro),raro);
});
for(const [nombre,caso] of Object.entries(CASOS)) for(const [cuando,t,mes] of [["un mes",DIC1,"2026-12"],["dos meses de golpe",FEB1,"2027-02"]])
  test(nombre+", "+cuando+": lo mismo que recargar y sin tocar el estado de partida",()=>{
    reloj.t=t; const s=json(caso), recarga=json(c.reconcileTR(json(caso))), vivo=json(c.cierraMesVivo(s));
    assert.deepEqual(vivo.accounts,recarga.accounts); assert.deepEqual(vivo.investments,recarga.investments);
    assert.equal(vivo.trAnchor,mes); assert.notDeepEqual(saldos(vivo),saldos(caso),"el caso cierra algo");
    assert.deepEqual(json(s),json(caso));
  });
test("a mano: las cifras del cierre",()=>{
  reloj.t=DIC1; assert.deepEqual(saldos(c.cierraMesVivo(estado())),{d:4700,r:1950});
});
test("si React repite el paso sobre la misma bajada, el mes no se cierra dos veces",()=>{
  reloj.t=DIC1; const nube=estado(), paso=()=>saldos(c.cierraMes(Object.assign({},nube)));
  assert.deepEqual(paso(),{d:4700,r:1950}); assert.deepEqual(paso(),{d:4700,r:1950});
});

/* DOS MÓVILES. `base` es la última bajada de este móvil; `local` lo que tiene; `nube` lo que sube el otro. */
const baja=(local,nube,localNewer)=>{
  const base=c.estadoSyncBase(estado());
  const r=c.estadoSyncPull(Object.assign({},local,{_stateSync:{owner:"u",revision:"t1",base:json(base),conflictos:[]}}),nube,"u","t2",true,localNewer);
  // Como el updater de la bajada: parte de la más reciente, pone lo mezclado y cierra lo que quede.
  const s=Object.assign({},localNewer?local:nube,{expenses:local.expenses});
  if(r.fusion) r.fusion.claves.forEach(k=>{ s[k]=r.fusion.estado[k]; });
  return {s:c.cierraMes(s),base:r._stateSync.base,conflictos:json(r._stateSync.conflictos)};
};
const con=(s,id,v)=>Object.assign({},s,{accounts:s.accounts.map(a=>a.id===id?Object.assign({},a,{value:v}):a)});
for(const localNewer of [true,false]){
  const orden=localNewer?" (el mío, más reciente)":" (el suyo, más reciente)";
  test("cerrado aquí y sin cerrar en la nube"+orden,()=>{
    reloj.t=DIC1; assert.deepEqual(saldos(baja(c.cierraMesVivo(estado()),estado(),localNewer).s),{d:4700,r:1950});
  });
  test("cerrado allí y sin cerrar aquí"+orden,()=>{
    reloj.t=DIC1; assert.deepEqual(saldos(baja(estado(),json(c.cierraMesVivo(estado())),localNewer).s),{d:4700,r:1950});
  });
  test("cerrado en los dos"+orden,()=>{
    reloj.t=DIC1; assert.deepEqual(saldos(baja(c.cierraMesVivo(estado()),json(c.cierraMesVivo(estado())),localNewer).s),{d:4700,r:1950});
  });
  test("el otro, sin cerrar, corrigió una cuenta: se conserva y las dos se cierran"+orden,()=>{
    reloj.t=DIC1;
    assert.deepEqual(saldos(baja(c.cierraMesVivo(estado()),con(estado(),"r",2100),localNewer).s),{d:4700,r:2050});
    assert.deepEqual(saldos(baja(c.cierraMesVivo(estado()),con(estado(),"d",5500),localNewer).s),{d:5200,r:1950});
  });
  test("cerrado en los dos y una cuenta corregida en cada uno"+orden,()=>{
    reloj.t=DIC1; const yo=c.cierraMesVivo(estado()), otro=json(yo);
    assert.deepEqual(saldos(baja(con(yo,"d",4600),con(otro,"r",1900),localNewer).s),{d:4600,r:1900});
  });
  test("la base guardada es la de la nube tal cual, no la cerrada para comparar"+orden,()=>{
    reloj.t=DIC1; const {base}=baja(c.cierraMesVivo(estado()),estado(),localNewer);
    assert.deepEqual(json(base.accounts),json(estado().accounts)); assert.equal(base.trAnchor,"2026-11");
  });
}
test("Canarias: con Madrid ya en el día 1, el mes se cierra con el reloj del aparato",()=>{
  const tz=process.env.TZ; process.env.TZ="Atlantic/Canary";
  try{
    const s=estado(), pinta=x=>{ const i=c.insumosSaldoGasto(x); return x.accounts.map(a=>c.saldoCuentaMostrada(a,i)); };
    reloj.t=Date.UTC(2026,10,30,23,30); assert.equal(c.cierraMesVivo(s),s);
    assert.deepEqual(pinta(s),[4700,1950],"la última hora del mes sigue restando lo gastado");
    // El banco dice 4.700, con los 300 de noviembre ya fuera: se ancla a eso y el cierre no los resta otra vez.
    const leido=c.applyBankBalances(json(s),[{aspsp:"Revolut",ok:true,accounts:[{uid:"revolut",ok:true,balances:[{type:"ITAV",amount:4700,currency:"EUR"}],transactions:[]}]}]).state;
    assert.equal(pinta(leido)[0],4700);
    reloj.t=Date.UTC(2026,11,1,0,1);
    for(const x of [s,leido]){ const n=c.cierraMesVivo(x); assert.deepEqual(saldos(n),{d:4700,r:1950}); assert.deepEqual(pinta(n),[4700,1950]); }
  } finally { process.env.TZ=tz; }
});
