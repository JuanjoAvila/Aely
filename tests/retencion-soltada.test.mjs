// Fallo 11 del cuadre contra el banco (26/12/2026): una retención que cambia de importe, de nombre o que el
// banco suelta sin cobrar seguía contando para siempre. Importador y updater reales, servidor con `syncFrom`
// como `bank-sync`; lo esperado está escrito a mano, en céntimos, desde el extracto. Todo inventado.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {test} from "node:test";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
import {codeMask} from "../scripts/beta-source-code.mjs";
import * as bank from "./helpers/bank-download-fixture.mjs";
import {withOwnerStorage} from "./helpers/owner-storage-fixture.mjs";
import {E,FakeDate,reloj} from "./helpers/banco-sintetico.mjs";
import {budget} from "./helpers/ingest-handler-fixture.mjs";

const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8").replaceAll("\r\n","\n");
// La fuente, no el `public/index.html` de la última compilación: se prueba lo que se está cambiando.
const html=read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n"));
const c=withOwnerStorage(loadPureLogic(html));c.Date=FakeDate;
const nube=vm.runInContext("cloud",c);nube.enabled=()=>true;
const estado=()=>({user:{id:"dueno"},accounts:[{id:"cx",ent:"caixabank",role:"diario",spendFrom:true,value:1000}],settings:{expenseBanks:["caixabank"]},expenses:[],gemelos:[],deleted:[],fixed:[],debts:[],oneoffs:[],flows:[],investments:[],goals:[],assets:[],budget:1000,bankTx:[]});
const mov=(id,dia,eur,tienda,estado)=>({entry_reference:id,booking_date:"2026-10-"+dia,value_date:"2026-10-"+dia,status:estado||"BOOK",transaction_amount:{amount:eur.toFixed(2),currency:"EUR"},credit_debit_indicator:"DBIT",creditor:{name:tienda}});
const ret=(id,dia,eur,tienda)=>mov(id,dia,eur,tienda,"PDNG");
// Otra compra de siempre: el banco nunca contesta con la cuenta vacía.
const pan=mov("pan","02",10,"PANADERIA SOL");
function lee(s,dia,movs,extra={}){
  reloj.ms=Date.parse("2026-10-"+dia+"T18:00:00Z");
  return bank.updater(html,[{aspsp:"CaixaBank",ok:true,syncFrom:"2026-09-25",accounts:[{uid:"u1",iban:"ES00SINTETICA",ok:true,transactions:movs.map(E.mapTransaction)}],...extra}],s,c,true).state;
}
const cts=n=>Math.round(n*100);
const gastado=s=>{
  const lista=s.expenses.filter(e=>c.expenseCountsBudget(e,s)).reduce((n,e)=>n+cts(e.amount),0);
  assert.equal(cts(c.dashboardBudgetStats(s).gastado),lista,"Inicio y la lista de Gastos dicen lo mismo");
  return lista;
};
const enReloj=(nombre,fn)=>test(nombre,()=>{const antes=reloj.ms;try{fn();}finally{reloj.ms=antes;}});
const corre=dias=>dias.reduce((s,[dia,movs,extra])=>lee(s,dia,[pan,...movs],extra),estado());

// [nombre, lecturas, céntimos sin contar los 10 € de la panadería]
const G="ESTACION LAS LOMAS",F="FERRETERIA NOGAL";
const CASOS=[
  ["gasolinera: retienen 100 € y cobran 43,20 € al día siguiente",[["10",[ret("p","10",100,G)]],["11",[mov("b","11",43.2,G)]]],4320],
  ["igual, con el mismo día contable",[["10",[ret("p","10",100,G)]],["11",[mov("b","10",43.2,G)]]],4320],
  ["retienen 1 € y cobran 52,30 €",[["10",[ret("p","10",1,G)]],["12",[mov("b","11",52.3,G)]]],5230],
  ["hotel: retienen 80 € y los sueltan sin cobrar",[["10",[ret("p","10",80,"HOTEL RIO")]],["14",[]]],0],
  ["alquiler de coche: 300 € varios días y se sueltan",[["05",[ret("p","05",300,"AUTOS LEVANTE")]],["08",[ret("p","05",300,"AUTOS LEVANTE")]],["11",[]],["12",[]]],0],
  ["restaurante: 60 € pendientes y 66 € con la propina",[["14",[ret("p","14",60,"ASADOR EL ROBLE")]],["16",[mov("b","16",66,"ASADOR EL ROBLE")]]],6600],
  ["el cobro llega con otro nombre",[["14",[ret("p","14",60,"SUMUP ASADOR")]],["16",[mov("b","14",60,"ASADOR EL ROBLE SL")]]],6000]
];
for(const [nombre,dias,eur] of CASOS)enReloj("soltada: "+nombre,()=>{
  const s=corre(dias);assert.equal(gastado(s),1000+eur);
  const [dia,movs,extra]=dias.at(-1),otra=lee(s,dia,[pan,...movs],extra);
  assert.equal(gastado(otra),1000+eur,"releer no cambia nada");assert.equal(otra.expenses,s.expenses,"ni reescribe el histórico");
});

// Lo que ya salía bien y tiene que seguir igual.
const CONTROLES=[
  ["43,20 € que se confirman con otro identificador y la misma fecha",[["10",[ret("p","10",43.2,G)]],["11",[mov("b","10",43.2,G)]]],4320],
  ["60 € todavía pendientes",[["19",[ret("p","19",60,G)]],["20",[ret("p","19",60,G)]]],6000],
  ["20 € pendientes y 35 € firmes de la misma tienda; los 20 se confirman después",[["10",[ret("p","10",20,F),mov("x","10",35,F)]],["11",[mov("b","10",20,F),mov("x","10",35,F)]]],5500],
  ["otra compra de 35 € el 11 mientras los 20 € siguen pendientes",[["10",[ret("p","10",20,F)]],["12",[ret("p","10",20,F),mov("x","11",35,F)]],["13",[mov("b","10",20,F),mov("x","11",35,F)]]],5500],
  ["dos retenciones iguales y solo se confirma una: la otra sigue pendiente",[["10",[ret("p1","10",20,F),ret("p2","10",20,F)]],["11",[mov("b","10",20,F),ret("p2","10",20,F)]]],4000],
  ["lectura cortada: no demuestra que la soltara",[["10",[ret("p","10",80,G)]],["11",[],{truncated:true}]],8000],
  ["la lectura no llega a su día",[["10",[ret("p","10",80,G)]],["20",[],{syncFrom:"2026-10-15"}]],8000],
  ["contesta sin la cuenta de esa compra",[["10",[ret("p","10",80,G)]],["11",[],{accounts:[{uid:"u2",iban:"ES00OTRA",ok:true,transactions:[pan].map(E.mapTransaction)}]}]],8000],
  ["contesta vacío",[["10",[ret("p","10",80,G)]],["11",[],{accounts:[{uid:"u1",iban:"ES00SINTETICA",ok:true,transactions:[]}]}]],8000],
  // Límite aprobado de FIN-15 (16/10/2026): mismo importe y nombre otro día no prueba que sea la misma.
  ["se confirma con otro identificador y otro día: siguen las dos",[["10",[ret("p","10",43.2,G)]],["12",[mov("b","12",43.2,G)]],["13",[mov("b","12",43.2,G)]]],8640]
];
for(const [nombre,dias,eur] of CONTROLES)enReloj("control: "+nombre,()=>assert.equal(gastado(corre(dias)),1000+eur));

const fila=(s,tienda)=>s.expenses.find(e=>e.merchant===tienda);
const aMano=s=>({...s,expenses:s.expenses.map(e=>e.merchant===F?{...e,category:"casa",catEdited:true,note:"estantería",noteEdited:true}:e)});
for(const [como,vuelta] of [["se confirma con otra referencia",mov("b","10",20,F)],["vuelve a salir igual",ret("p","10",20,F)],["vuelve con otra referencia",ret("q","10",20,F)]])
  enReloj("deja de enseñarla un día y "+como+": cuenta una vez y conserva lo puesto a mano",()=>{
    const uno=aMano(corre([["10",[ret("p","10",20,F)]]])),id=fila(uno,F).id;
    const dos=lee(uno,"11",[pan]);assert.equal(gastado(dos),1000);
    assert.equal((dos.borradosPend||[]).length,0,"en la nube se queda hasta pasado su mes");
    assert.deepEqual([...dos.deleted],["expense-id|"+id+"|p"],"nunca una lápida que tape otra compra igual");
    // De una lectura cortada solo entran cobros firmes; un pendiente espera a la siguiente completa.
    for(const extra of vuelta.status==="BOOK"?[{},{truncated:true}]:[{}]){
      const tres=lee(dos,"12",[pan,vuelta],extra);
      assert.equal(gastado(tres),3000);
      const e=fila(tres,F);assert.equal(e.id,id);assert.equal(e.category,"casa");assert.equal(e.note,"estantería");
      assert.deepEqual([...tres.deleted],[]);assert.deepEqual([...(tres.borradosPend||[])],[],"la cola no borra la que ha vuelto");
    }
  });

enReloj("otra compra igual del mismo día, ya firme, no se tapa",()=>{
  const s=corre([["10",[mov("x","10",20,F),ret("p","10",20,F)]],["11",[mov("x","10",20,F)]]]);
  assert.equal(gastado(s),3000);
});

enReloj("un pendiente que cambia de referencia cada día es siempre la misma compra",()=>{
  const s=corre([["10",[ret("p1","10",20,F)]],["11",[ret("p2","10",20,F)]],["12",[ret("p3","10",20,F)]],["13",[mov("b","10",20,F)]],["14",[mov("b","10",20,F)]]]);
  assert.equal(gastado(s),3000);
});

enReloj("la que lleva una cuota de deuda no se toca",()=>{
  const uno=corre([["10",[ret("p","10",80,G)]]]);
  const s=lee({...uno,expenses:uno.expenses.map(e=>e.merchant===G?{...e,debtId:"d1"}:e)},"11",[pan]);
  assert.ok(!c.expenseIsTombstoned(fila(s,G),c.expenseDeletedSet(s)));
});

enReloj("sin uuid no se manda borrar nada: el borrado iría por día, importe y nombre",()=>{
  const uno=corre([["10",[ret("p","10",80,G)]]]);
  const s=lee({...uno,expenses:uno.expenses.map(e=>e.merchant===G?{...e,id:"viejo-1"}:e)},"11",[pan]);
  assert.equal(gastado(s),1000);assert.equal((s.borradosPend||[]).length,0);
  reloj.ms=Date.parse("2026-11-20T18:00:00Z");
  const t=bank.updater(html,[{aspsp:"CaixaBank",ok:true,syncFrom:"2026-11-10",accounts:[{uid:"u1",iban:"ES00SINTETICA",ok:true,transactions:[E.mapTransaction({...pan,entry_reference:"n",booking_date:"2026-11-14"})]}]}],s,c,true).state;
  assert.ok(!fila(t,G));assert.equal((t.borradosPend||[]).length,0);
});

enReloj("pasado el mes, la fila escondida se va del todo",()=>{
  let s=corre([["01",[ret("p","01",80,G)]],["03",[]]]);assert.equal(s.expenses.length,2);
  const id=fila(s,G).id;
  // El 31 su mes sigue abierto: si se fuera ya, dejaría de restar en un saldo anclado con ella.
  const fin=lee(s,"31",[pan]);assert.ok(fila(fin,G));assert.equal((fin.borradosPend||[]).length,0);
  reloj.ms=Date.parse("2026-11-05T18:00:00Z");
  s=bank.updater(html,[{aspsp:"CaixaBank",ok:true,syncFrom:"2026-10-25",accounts:[{uid:"u1",iban:"ES00SINTETICA",ok:true,transactions:[E.mapTransaction({...pan,entry_reference:"n",booking_date:"2026-11-04"})]}]}],s,c,true).state;
  assert.ok(!fila(s,G));
  assert.deepEqual([...s.borradosPend].map(b=>b.id),[id],"y ahora sí se borra de la nube, por su id");
});

// El otro móvil: recibe la lápida con el estado y las filas por la tabla.
const sube=e=>({id:e.id,user_id:"dueno",fecha:e.date,importe:e.amount,comercio:e.merchant,cat:e.category,source:c.expenseSourceForCloud(e)});
enReloj("dos móviles: el otro la esconde, y la enseña otra vez cuando se confirma",()=>{
  const a1=corre([["10",[ret("p","10",20,F)]]]),filas=a1.expenses.map(sube);
  let b={...estado(),expenses:c.mergeExpensesFromCloud([],filas.map(c.expenseFromRow)).list};
  assert.equal(gastado(b),3000);
  const a2=lee(a1,"11",[pan]);b={...b,...c.lapidasUnion(b,a2)};assert.equal(gastado(b),1000);
  const a3=lee(a2,"12",[pan,mov("b","10",20,F)]);b={...b,...c.lapidasUnion(b,a3)};
  b={...b,expenses:c.mergeExpensesFromCloud(b.expenses,a3.expenses.map(sube).map(c.expenseFromRow),c.expenseDeletedSet(b)).list};
  assert.equal(gastado(b),3000);assert.equal(b.expenses.length,2);
});

/* Fallo F de la 394 (27/12/2026): el saldo se ancló con la retención restando. El móvil que no llegó a verla y el
   recién instalado no recibían la fila y enseñaban de más justo ese importe. Se baja con el lector real de la app. */
const app=read("src/modules/11-app-main.js"),mascara=codeMask(app),ini=mascara.indexOf("const syncCloudExpenses=function(");
let cierre=mascara.indexOf("{",ini)+1;for(let n=1;n;cierre++)n+=mascara[cierre]==="{"?1:mascara[cierre]==="}"?-1:0;
async function baja(s,filas){
  const m={stateRef:{current:s},subidas:[],sessionRef:{current:{user:{id:"dueno"}}},wS:{current:0},wR:{},wP:{},wC:{},wRead:{},wOwner:{},natPlugin:()=>null,mcSandbox:()=>false,
    set:f=>{m.stateRef.current=f(m.stateRef.current);},subirGastosEnLotes:l=>m.subidas.push(...l),subeVersion:()=>{},retryObAbsorbedCloud:()=>Promise.resolve(),setTimeout,clearTimeout,
    cloud:{pullExpenses:p=>{p.valid=true;p.userId="dueno";return Promise.resolve(structuredClone(filas));},setExpenseCat:()=>Promise.resolve(0),setExpenseDup:()=>Promise.resolve(0),setExpenseRecibo:()=>Promise.resolve(0)}};
  const nombres=Object.keys(m).filter(k=>k!=="subidas");
  const r=await vm.runInContext("(function("+nombres.join(",")+"){"+app.slice(ini,cierre)+";return syncCloudExpenses;})",c)(...nombres.map(k=>m[k]))();
  return {s:m.stateRef.current,subidas:m.subidas,nuevos:r.nuevos};
}
const saldo=s=>cts(c.saldoCuentaMostrada(s.accounts[0],c.insumosSaldoGasto(s)));
test("dos móviles: el que no llegó a ver la retención y el recién instalado enseñan el saldo del banco",async()=>{
  const antes=reloj.ms;
  try{
    const inicio={...estado(),_historyOwner:"dueno",trAnchor:"2026-10",obAbsorbedPending:[]};
    const a1=lee(inicio,"10",[pan,ret("p","10",60,G)]),filas=a1.expenses.map(sube);
    // El banco dice 1.980: quedan los 10 de la panadería, y la cuenta se ancló con los 60 aún restando.
    const a2=lee({...a1,accounts:[{...a1.accounts[0],value:2050,saldoLeidoAt:reloj.ms}]},"11",[pan]);
    assert.equal(saldo(a2),198000);assert.equal(gastado(a2),1000);
    const estadoNube=s=>({...s,expenses:[],bankTx:[]});
    const vio={...estadoNube(a2),expenses:structuredClone(a1.expenses)},pudo={...estadoNube(a2),expenses:a1.expenses.filter(e=>e.merchant!==G)};
    for(const [quien,s,nuevos] of [["ya la tenía",vio,0],["no llegó a verla",pudo,0],["recién instalado",estadoNube(a2),1]]){
      const r=await baja(s,filas);
      assert.equal(saldo(r.s),198000,quien);assert.equal(gastado(r.s),1000,quien+": sigue sin contar como gasto");
      assert.equal(r.nuevos,nuevos,quien+": la escondida no se anuncia");
      const otra=await baja(r.s,filas);assert.equal(otra.s.expenses,r.s.expenses,quien+": releer no reescribe el histórico");
    }
    // Si un móvil anterior la borró de la tabla, quien la tiene la repone mientras su mes siga abierto; después ya no.
    const sin=filas.filter(f=>f.comercio!==G);
    assert.deepEqual((await baja(a2,sin)).subidas.map(e=>e.merchant),[G]);
    assert.deepEqual((await baja({...a2,trAnchor:"2026-11"},sin)).subidas,[]);
    assert.equal((await baja({...estadoNube(a2),trAnchor:"2026-11"},filas)).s.expenses.length,1,"cerrado su mes ya no baja");
  }finally{reloj.ms=antes;}
});

// Un móvil sin actualizar no conoce la lápida y vuelve a subir su fila: el widget tampoco la cuenta.
enReloj("servidor: misma cifra que la app con la fila vieja resubida, y al confirmarse",()=>{
  const total=(s,filas)=>budget.filasComoLaApp(filas,s.deleted,null,"dueno").reduce((n,f)=>n+cts(f.importe),0);
  const a1=corre([["10",[ret("p","10",20,F)]]]),filas=a1.expenses.map(sube);
  assert.equal(total(a1,filas),3000);
  const a2=lee(a1,"11",[pan]);
  assert.equal(total(a2,filas),gastado(a2));assert.equal(gastado(a2),1000);
  // Otra compra con esa misma referencia y otro id no es la que se soltó.
  assert.equal(total(a2,filas.map(f=>({...f,id:f.id.replace(/^.{8}/,"0a0b0c0d")}))),3000);
  const a3=lee(a2,"12",[pan,mov("b","10",20,F)]);
  assert.equal(total(a3,a3.expenses.map(sube)),3000);assert.equal(gastado(a3),3000);
  // Con la vieja aún en la tabla por el otro móvil, la confirmada comparte id y sigue contando una vez.
  assert.equal(total(a3,filas),3000);
});
