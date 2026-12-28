// «¿ES LA MISMA NÓMINA?» (23/12/2026). Cobra en un banco y se la pasa a otro con «NOMINA» en el concepto: la llegada
// parecía otro sueldo. Nada se aparta solo; se pregunta, y mientras no conteste las cifras son las de antes. Lo que
// protege este test: que no cambie nada sin su palabra, que una salida que llega tarde se pregunte aunque sea la única,
// que dos móviles con respuestas contrarias no se resuelvan por el reloj, y que Inicio, Gastos, Plan y el widget
// enseñen lo mismo. Las cifras están escritas a mano. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { transformSync } from "esbuild";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
const HOY=Date.parse("2026-11-21T11:00:00Z");
let ahora=HOY;
const carga=muta=>{
  const x=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>muta(f,source("src/modules/"+f))).join("\n")));
  x.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[ahora])); } static now(){ return ahora; } };
  return x;
};
let c=carga((f,t)=>t);
const edge=(file,imports={})=>{
  const mod={exports:{}}, raw=source(file).replace(/^import\s[\s\S]*?from\s+"[^"]+";\n/gm,"");
  new Function("module","exports",...Object.keys(imports),transformSync(raw,{loader:"ts",format:"cjs"}).code)(mod,mod.exports,...Object.values(imports));
  return mod.exports;
};
const W=edge("supabase/functions/ingest/widget.ts",edge("supabase/functions/_shared/presupuesto.ts"));
const copia=x=>JSON.parse(JSON.stringify(x));
const TITULAR="Nadia Prueba Ejemplo", CX="caixabank", TR="trade_republic";
const fila=(id,ent,dia,amount,merchant,category,x)=>Object.assign({id,ent,date:dia+"T12:00:00Z",amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},x||{});
const nomina=(id,dia,x)=>fila(id,CX,dia,-2100,"NOMINA ACME SL","ingreso",{obAcc:"CX1",...x});
const BASE=[nomina("np0","2026-09-12"),nomina("np","2026-10-12"),nomina("n","2026-11-12",{extId:"N1"}),fila("g",TR,"2026-11-19",100,"Super Ejemplo","super")];
const llega=(imp,x)=>fila("e",TR,"2026-11-13",-imp,TITULAR,"ingreso",{concept:"NOMINA",obAcc:"TR1",extId:"E1",...x});
const sale=(imp,x)=>fila("s",CX,"2026-11-13",imp,"TRANSFERENCIA A TRADE REPUBLIC","otros",{obAcc:"CX1",extId:"S1",...x});
const estado=(filas,ciclo,over)=>Object.assign({budget:900,settings:{expenseBanks:[CX,TR],gTotalMode:"split",budgetCycle:!!ciclo,widgetBank:TR,profile:{fullName:TITULAR}},
  accounts:[{id:"cx",ent:CX,role:"ambos",spendFrom:true,value:1000},{id:"tr",ent:TR,role:"diario",spendFrom:true,value:1000}],
  expenses:BASE.concat(filas),fixed:[{id:"r",name:"Fibra",amount:40,day:25,freq:"mes",account:CX}],debts:[],oneoffs:[],flows:[],deleted:[],investments:[],assets:[],aportaciones:[],reservaLog:[],goals:[],obAccounts:[],bankTx:[]},over||{});
const nube=e=>({id:e.id,importe:e.amount,cat:e.category,source:e.source==="manual"?"manual:"+e.ent:"ob:"+e.ent,fecha:e.date,comercio:e.merchant,ingest_event_id:null});
const r2=x=>Math.round(x*100)/100;
// Entran / Libre / Ingresos / Gastado / Inicio / widget y, con Mi ciclo, el cobro y las filas que lo abren.
function ve(s0){
  const s=copia(s0), real=Date.now; Date.now=()=>ahora;
  try{
    const p=c.planReparto(s,{}), ini=c.dashboardBudgetStats(s), cy=s.settings.budgetCycle?c.budgetPaydayOf(s):null;
    const gas=c.monthBudgetStats(s,ahora,null,"split",c.budgetPeriodOf(s,ahora)), anc=cy?c.keyOfExpense(cy.inc):"";
    const w=W.widgetSnapshot({...s,widgetPeriod:c.widgetPeriodOf(ini,anc,c.widgetScopeOf(s,ini,anc,TR))},s.expenses.map(nube),ahora,{id:"g",event:"ev",key:"k"},undefined,{});
    assert.deepEqual(copia(s),copia(s0),"leer no toca los datos");
    return [p.entra/100,p.libre==null?"—":p.libre/100,gas.income,gas.gastado,ini.budget-ini.against,w?w.budget-w.against:"sin foto"].map(x=>typeof x==="number"?r2(x):x).join("/")
      +(cy?` ${r2(cy.incs.reduce((a,e)=>a-e.amount,0))} ${cy.incs.map(e=>e.id).join("+")}`:"");
  } finally { Date.now=real; }
}
const pregunta=s=>c.nominaPreguntas(s,ahora).map(q=>`${q.tipo}${q.conflicto?"!":""} ${q.e.id} ${q.ns.map(x=>x.id)} ${q.ss.map(x=>x.id)}`.trim()).join(" · ");
const de=(s,id)=>{ const x=s.expenses.find(e=>e.id===id); assert.ok(x||!id,"no está "+id); return x; };
const dice=(s,id,r,n,sal,x,t)=>Object.assign({},s,c.nominaDice(s,de(s,id),{r,n:n&&de(s,n),s:sal&&de(s,sal),x:(x||[]).map(i=>de(s,i))},t||HOY));
const con=(s,filas)=>Object.assign({},s,{expenses:BASE.concat(filas)});
const junta=(a,b)=>Object.assign({},a,c.reciboNoUnion(a,b));   // `a` baja la nube, donde ya está lo de `b`
const sug=s=>c.limiteSugerido(s,ahora);
const casos=[], caso=(nombre,f)=>{ casos.push([nombre,f]); };

const PUB="3600/3460/3600/100/800/800", BIEN="2100/1960/2100/100/800/800", TARDE="2100/460/2100/1600/-700/-700";
caso("sin contestar no cambia nada, y se pregunta con las dos filas delante",()=>{
  const s=estado([llega(1500),sale(1500)]);
  assert.equal(ve(s),"3600/1960/3600/1600/-700/-700");
  assert.equal(pregunta(s),"llegada e n s");
  assert.equal(sug(s),null,"con la pregunta abierta no se propone un límite");
  // La propuesta deja un 20 % para ahorrar (4.26.341): 2.100 − 420 (20 %) − 40 de la fibra = 1.640. Antes, 2.060.
  assert.equal(sug(estado([])).c,164000,"sin nada que preguntar, sí");
});
caso("el contraejemplo: dice sí sin su salida; la que baja después se pregunta aunque sea la única",()=>{
  for(const ciclo of [false,true]){
    const fin=ciclo?" 2100 n":"", solo=estado([llega(1500)],ciclo);
    assert.equal(ve(solo),PUB+(ciclo?" 3600 n+e":"")); assert.equal(pregunta(solo),"llegada e n");
    const si=dice(solo,"e","si","n");
    assert.equal(ve(si),BIEN+fin); assert.equal(pregunta(si),"","falta la salida: nada que preguntar todavía");
    assert.equal(sug(si).c,164000);
    const baja=con(si,[llega(1500),sale(1500)]);
    assert.equal(ve(baja),TARDE+fin,"la salida cuenta como contaba"); assert.equal(pregunta(baja),"salida e n s"); assert.equal(sug(baja),null);
    const suya=dice(baja,"e","si","n","s"); assert.equal(ve(suya),BIEN+fin); assert.equal(pregunta(suya),"");
    const ajena=dice(baja,"e","si","n",null,["s"]); assert.equal(ve(ajena),TARDE+fin); assert.equal(pregunta(ajena),"","ya dijo que esa no era");
    const otra=con(ajena,[llega(1500),sale(1500),sale(1500,{id:"s2",extId:"S2",date:"2026-11-14T12:00:00Z"})]);
    assert.equal(pregunta(otra),"salida e n s2","otra que encaje se vuelve a preguntar");
  }
});
// [filas, respuestas, mes, ciclo]: lo que cambia al contestar, escrito a mano.
const DOS=[llega(1200),sale(1200),llega(1600,{id:"e2",extId:"E2"}),sale(1600,{id:"s2",extId:"S2"})];
const CAMBIAN={
  "entera":[[llega(2100),sale(2100)],[["e","si","n","s"]],BIEN,"2100 n"],
  "de parte":[[llega(1500),sale(1500)],[["e","si","n","s"]],BIEN,"2100 n"],
  "llega como «Movimiento»":[[llega(2100,{merchant:"Movimiento",obName:"Movimiento"}),sale(2100)],[["e","si","n","s"]],BIEN,"2100 n"],
  "la salida estaba en Hogar":[[llega(1500),sale(1500,{category:"hogar"})],[["e","si","n","s"]],BIEN,"2100 n"],
  "en dos partes, sí a las dos":[DOS,[["e","si","n","s"],["e2","si","n","s2"]],BIEN,"2100 n"],
  "sí a una y no a la otra":[DOS,[["e","si","n","s"],["e2","no"]],"3700/1960/3700/1700/-800/-800","3700 n+e2"],
  "no: es otro sueldo":[[llega(1500),sale(1500)],[["e","no"]],"3600/1960/3600/1600/-700/-700","3600 n+e"],
};
for(const [k,[filas,resp,mes,ciclo]] of Object.entries(CAMBIAN)) for(const cy of [false,true]) caso(k,()=>{
  let s=estado(filas,cy); const antes=ve(s);
  resp.forEach((x,i)=>{ s=dice(s,x[0],x[1],x[2],x[3],[],HOY+i); });
  assert.equal(ve(s),mes+(cy?" "+ciclo:"")); assert.equal(pregunta(s),"");
  for(const x of resp.slice().reverse()) s=Object.assign({},s,c.nominaDeshace(s,de(s,x[0]),HOY+50));
  assert.equal(ve(s),antes,"deshacer lo deja como estaba"); assert.equal(pregunta(s).split(" · ").length,resp.length);
});
caso("la nómina que no dice «nómina» lo es porque él la señaló",()=>{
  const acme=f=>f.map(x=>/^n/.test(x.id)?{...x,merchant:"ACME SL",obName:"ACME SL"}:x), s=estado([llega(1500),sale(1500)],true); s.expenses=acme(s.expenses);
  assert.equal(pregunta(s),"llegada e n s");
  assert.equal(ve(dice(s,"e","si","n","s")),BIEN+" 2100 n");
});
const NO={
  "la paga otra persona":[llega(2100,{merchant:"MARTA VIDAL",obName:"MARTA VIDAL"}),sale(2100)],
  "un familiar con sus apellidos":[llega(2100,{merchant:"LUCAS PRUEBA EJEMPLO",obName:"LUCAS PRUEBA EJEMPLO"}),sale(2100)],
  "la paga otra empresa":[llega(2100,{merchant:"NOMINA SEGUNDA EMPRESA",obName:"NOMINA SEGUNDA EMPRESA",concept:undefined}),sale(2100)],
  "el concepto nombra a otra empresa":[llega(2100,{concept:"NOMINA SEGUNDA EMPRESA"}),sale(2100)],
  "no dice nómina":[llega(1500,{concept:"Alquiler"}),sale(1500)],
  "él ya la confirmó":[llega(1500,{catAckAt:1}),sale(1500)],
  "pendiente en el banco":[llega(1500,{obPending:true,status:"PDNG"}),sale(1500)],
  "la salida, pendiente":[llega(1500),sale(1500,{obPending:true,status:"PDNG"})],
  "posible duplicado":[llega(1500,{possibleDup:true}),sale(1500)],
  "vuelve a la misma cuenta":[llega(1500,{ent:CX,obAcc:"CX1",merchant:"DEVOLUCION TRANSFERENCIA",obName:"DEVOLUCION TRANSFERENCIA"}),sale(1500)],
  "un mes ya cerrado":[llega(1500,{date:"2026-10-13T12:00:00Z"}),sale(1500,{date:"2026-10-13T12:00:00Z"})],
};
for(const [k,filas] of Object.entries(NO)) caso("no se pregunta: "+k,()=>{ for(const cy of [false,true]) assert.equal(pregunta(estado(filas,cy)),""); });
caso("sin otra nómina antes no se pregunta: quitarla dejaría cero",()=>{
  const s=estado([llega(2100),sale(2100)]); s.expenses=s.expenses.filter(x=>!/^n/.test(x.id)); assert.equal(pregunta(s),"");
});
/* DOS MÓVILES */
const PAR=[llega(1500),sale(1500)], CUENTA="3600/1960/3600/1600/-700/-700";
caso("dos respuestas sin conocerse y contrarias: conflicto, diga lo que diga el reloj",()=>{
  for(const [ta,tb] of [[1,1],[1,999999],[999999,1]]){
    const a=dice(estado(PAR),"e","si","n","s",[],HOY+ta), b=dice(estado(PAR),"e","no",null,null,[],HOY+tb);
    for(const s of [junta(a,b),junta(b,a)]){
      assert.equal(ve(s),CUENTA,"cuenta como antes de contestar"); assert.equal(pregunta(s),"llegada! e n s"); assert.equal(sug(s),null);
      const f=dice(s,"e","si","n","s",[],1); assert.equal(ve(f),BIEN); assert.equal(pregunta(f),"");
      assert.equal(ve(junta(a,f)),BIEN); assert.equal(ve(junta(b,f)),BIEN,"y el otro móvil lo recibe");
    }
  }
  const x=dice(estado(PAR),"e","si","n","s"), y=dice(estado(PAR),"e","si","np","s");
  assert.equal(pregunta(junta(x,y)),"llegada! e n,np s","dos nóminas distintas, también");
});
caso("la que conocía a la otra manda, aunque su reloj vaya atrasado",()=>{
  const a=dice(estado(PAR),"e","si","n","s",[],HOY), b=dice(junta(estado(PAR),a),"e","no",null,null,[],HOY-864e5);
  for(const s of [junta(a,b),junta(b,a)]){ assert.equal(ve(s),CUENTA); assert.equal(pregunta(s),""); }
});
caso("los dos dicen que sí: uno con la salida y otro sin ella no es un conflicto",()=>{
  const a=dice(estado([llega(1500)]),"e","si","n"), b=dice(estado(PAR),"e","si","n","s");
  assert.equal(ve(con(junta(a,b),PAR)),BIEN); assert.equal(pregunta(con(junta(a,b),PAR)),"");
  const d=dice(con(a,PAR),"e","si","n",null,["s"]); assert.equal(pregunta(junta(d,b)),"llegada! e n s","uno dijo que esa no era");
});
caso("la misma salida para dos llegadas no puede ser",()=>{
  const f=[llega(1500),llega(1500,{id:"e2",extId:"E2",obOrd:2}),sale(1500)], a=dice(estado(f),"e","si","n","s"), b=dice(estado(f),"e2","si","n","s"), s=junta(a,b);
  assert.equal(pregunta(s).split(" · ").filter(x=>/^llegada!/.test(x)).length,2);
  const z=dice(dice(s,"e","si","n","s"),"e2","no"); assert.equal(pregunta(z),""); assert.equal(ve(z),"3600/3460/3600/100/800/800");
});
caso("las dos se confirmaron: hasta que baje entera cuenta como antes, y se espera a esa y no a otra",()=>{
  const dicho=dice(estado(PAR),"e","si","n","s");
  for(const quedan of [[llega(1500)],[sale(1500)]]){
    const s=con(dicho,quedan); assert.equal(ve(s),ve(estado(quedan))); assert.equal(pregunta(s),""); assert.equal(sug(s),null);
  }
  const otra=con(dicho,[llega(1500),sale(1500,{id:"zz",extId:"S9"})]);
  assert.equal(ve(otra),CUENTA,"mismo importe y día con otra referencia no es la suya");
  const ids=con(dicho,[llega(1500,{id:"eB"}),sale(1500,{id:"sB"})]); assert.equal(ve(ids),BIEN,"con otro id y la misma referencia, sí");
  const dia=con(dicho,[llega(1500,{id:"eB",date:"2026-11-14T12:00:00Z"}),sale(1500)]); assert.equal(ve(dia),BIEN,"el banco le cambió el día");
  const sinNomina=Object.assign({},dicho,{expenses:dicho.expenses.filter(x=>x.id!=="n")}); assert.equal(ve(sinNomina),ve(Object.assign({},estado(PAR),{expenses:sinNomina.expenses})),"sin su nómina todavía, tampoco");
});
caso("borrar después de contestar",()=>{
  const dicho=dice(estado(PAR),"e","si","n","s"), borra=(s,id)=>Object.assign({},s,{expenses:s.expenses.filter(x=>x.id!==id)},c.lapidaPon(s,c.expenseDeletionKey(de(s,id))));
  assert.equal(ve(borra(dicho,"s")),BIEN,"la llegada sigue siendo la misma nómina");
  assert.equal(pregunta(borra(dicho,"s")),"");
  const s=borra(dicho,"n"); assert.equal(ve(s),ve(borra(estado(PAR),"n")),"sin la nómina, su sí ya no vale");
});
caso("sin el concepto, que la nube no guarda, el «no» sigue siendo un sueldo",()=>{
  const nuevo=[llega(1500,{concept:undefined,status:undefined}),sale(1500,{merchant:"TRANSFERENCIA A "+TITULAR.toUpperCase(),obName:undefined,category:"traspaso",status:undefined})];
  assert.equal(ve(estado(nuevo)),BIEN,"sin la palabra se empareja sola, como hoy");
  assert.equal(ve(con(dice(estado(PAR),"e","no"),nuevo)),PUB);
});
caso("sin la nómina que señaló: si no ha bajado se espera; si la borró, se vuelve a preguntar con la que queda",()=>{
  const otra=nomina("n2","2026-11-10",{merchant:"NOMINA OTRA SL",obName:"NOMINA OTRA SL",amount:-900,extId:"N2"});
  const dicho=dice(estado(PAR.concat(otra)),"e","si","n","s"), sin=Object.assign({},dicho,{expenses:dicho.expenses.filter(x=>x.id!=="n")});
  assert.equal(pregunta(sin),"","aún no ha bajado en este móvil: no se le cambia por otra");
  const borrada=Object.assign({},sin,c.lapidaPon(dicho,c.expenseDeletionKey(de(dicho,"n"))));
  assert.equal(pregunta(borrada),"llegada e n2 s"); assert.equal(ve(borrada),ve(sin),"mientras, cuenta como antes de contestar");
});
caso("si ya había dicho «no es un traspaso» de ella, no se le pregunta otra vez",()=>{
  const s=estado(PAR), v=Object.assign({},s,c.traspasoNoEsMio(s,de(s,"e"),HOY));
  assert.equal(pregunta(s),"llegada e n s"); assert.equal(pregunta(v),""); assert.equal(ve(v),CUENTA);
});
/* CAMBIAR DE IDEA */
caso("«no es un traspaso» u otra categoría cambian la respuesta, y no la dejan en conflicto",()=>{
  const dicho=dice(estado(PAR),"e","si","n","s"), mueve=id=>Object.assign({},dicho,c.traspasoNoEsMio(dicho,de(dicho,id),HOY+9));
  assert.equal(ve(mueve("e")),CUENTA); assert.equal(pregunta(mueve("e")),""); assert.equal(c.nominaDicha(mueve("e"),de(dicho,"e")).r,"no");
  assert.equal(ve(mueve("s")),TARDE); assert.equal(pregunta(mueve("s")),"");
});
caso("deshacer lo de la salida deja en pie el sí a la llegada",()=>{
  const a=con(dice(estado([llega(1500)]),"e","si","n"),PAR), b=dice(a,"e","si","n","s"), x=dice(a,"e","si","n",null,["s"]);
  for(const s of [b,x]){ const u=Object.assign({},s,c.nominaDeshace(s,de(s,"e"),HOY+9)); assert.equal(ve(u),TARDE); assert.equal(pregunta(u),"salida e n s"); }
});
caso("editar una fila de la que ya se habló no cambia lo dicho, tampoco en el otro móvil",()=>{
  for(const [id,r] of [["e","si"],["s","si"],["n","si"],["e","no"]]){
    const dicho=r==="si"?dice(estado(PAR),"e","si","n","s"):dice(estado(PAR),"e","no"), antes=de(dicho,id), nueva={...antes,date:"2026-11-14T12:00:00Z",extId:undefined};
    const aqui=Object.assign({},dicho,c.nominaEdita(dicho,antes,nueva),{expenses:dicho.expenses.map(x=>x===antes?nueva:x)});
    const alli=Object.assign({},junta(dicho,aqui),{expenses:dicho.expenses.map(x=>x===antes?{...nueva,id:"nuevo"}:x)});
    for(const s of [aqui,alli]){ assert.equal(ve(s).split(" ")[0],r==="si"?BIEN:CUENTA,id+" "+r); assert.equal(pregunta(s),""); }
  }
});
/* EL BANCO CORRIGE UNA FILA YA CONTESTADA (NO de la revisión, 23/12/2026): el «sí» era a esas filas tal como se vieron. Si cambia
   importe, banco, cuenta, referencia o estado, se cuenta como sin contestar y se pregunta otra vez; nunca se descuenta una parte. */
const S18="3600/1660/3600/1900/-1000/-1000", E18="3900/2260/3900/1600/-700/-700", D18="3900/1960/3900/1900/-1000/-1000";
const siPar=cy=>dice(estado(PAR,cy),"e","si","n","s"), cifras=s=>ve(s).split(" ")[0];
// La bajada de verdad: lo que hace la app con las filas que le da la nube, con los ids que da el servidor.
const U=id=>"00000000-0000-4000-8000-"+Buffer.from(id).toString("hex").padStart(12,"0"), conU=l=>l.map(x=>x.id==="g"?x:{...x,id:U(x.id)}), sinU=t=>t.replace(/00000000-0000-4000-8000-0*(\w+)/g,(_,h)=>Buffer.from(h,"hex").toString());
const relee=(s,filas)=>{ const k=c.keepCategoryChoices(s.expenses,copia(conU(BASE.concat(filas))),HOY+1000); return Object.assign({},s,{expenses:c.mergeExpensesFromCloud(k.prev,k.incoming,HOY+1000,{}).list}); };
const bajada=(filas,cy,sin)=>{ const s=estado(PAR,cy); s.expenses=conU(s.expenses); return relee(sin?s:dice(s,U("e"),"si",U("n"),U("s")),filas); };
const cambiaN=(s,x)=>Object.assign({},s,{expenses:s.expenses.map(y=>y.id==="n"?{...y,...x}:y)});
const CORRIGE={
  "la salida a 1.800":[[llega(1500),sale(1800)],S18,"llegada e n"],
  "la llegada a 1.800":[[llega(1800),sale(1500)],E18,"llegada e n"],
  "las dos a 1.800":[[llega(1800),sale(1800)],D18,"llegada e n s"],
  "la llegada, otra referencia":[[llega(1500,{extId:"E2"}),sale(1500)],CUENTA,"llegada e n s"],
  "la salida, otra referencia":[[llega(1500),sale(1500,{extId:"S2"})],CUENTA,"llegada e n s"],
  "la llegada, otra cuenta":[[llega(1500,{obAcc:"TR2"}),sale(1500)],CUENTA,"llegada e n s"],
  "la salida, otra cuenta":[[llega(1500),sale(1500,{obAcc:"CX2"})],CUENTA,"llegada e n s"],
  "la llegada, otro banco":[[llega(1500,{ent:CX,obAcc:"CX1"}),sale(1500)],CUENTA,""],
  "la salida, otro banco":[[llega(1500),sale(1500,{ent:TR,obAcc:"TR1"})],CUENTA,"llegada e n"],
  "la salida, otro banco, sin cuenta ni referencia":[[llega(1500),sale(1500,{ent:TR,obAcc:undefined,extId:undefined})],CUENTA,"llegada e n"],
  "la llegada, pendiente":[[llega(1500,{obPending:true,status:"PDNG"}),sale(1500)],CUENTA,""],
  "la salida, pendiente":[[llega(1500),sale(1500,{obPending:true,status:"PDNG"})],CUENTA,""],
};
for(const [k,[filas,cuenta,preg]] of Object.entries(CORRIGE)) caso("el banco corrige: "+k,()=>{
  for(const cy of [false,true]){
    const s=con(siPar(cy),filas), sin=estado(filas,cy);
    assert.equal(cifras(s),cuenta); assert.equal(ve(s),ve(sin),"cuenta como sin contestar"); assert.equal(pregunta(s),preg);
    assert.equal(c.nominaDicha(s,de(s,"e")),null,"la ficha no dice que sea la misma"); assert.equal(c.nominaDicha(s,de(s,"s")),null);
    if(preg||/pendiente/.test(k)) assert.equal(sug(s),null);
    const v=con(s,PAR); assert.equal(ve(v),BIEN+(cy?" 2100 n":""),"si vuelve a estar como la vio, su sí vale"); assert.equal(pregunta(v),"");
    // Al bajarlo, la fusión a veces conserva la fila tal como estaba (pendiente, o sin cuenta ni referencia): si son las que vio, su sí vale.
    const b=bajada(filas,cy), z=bajada(filas,cy,1), foto=l=>JSON.stringify(["e","s"].map(i=>l.filter(x=>x.id===U(i)).map(x=>[x.amount,x.ent,x.obAcc,x.extId,!!x.obPending])));
    const intactas=foto(b.expenses)===foto(conU(PAR)); assert.equal(intactas,/pendiente|sin cuenta/.test(k),"qué deja la fusión");
    if(intactas) assert.equal(sinU(ve(b)),BIEN+(cy?" 2100 n":"")); else { assert.equal(ve(b),ve(z),"igual al bajarlo de la nube"); assert.equal(sinU(pregunta(b)),sinU(pregunta(z))); }
  }
});
caso("el banco corrige la nómina que él señaló",()=>{
  for(const x of [{amount:-2200},{extId:"N9"},{obAcc:"CX9"}]){
    const s=cambiaN(siPar(),x); assert.equal(ve(s),ve(cambiaN(estado(PAR),x))); assert.equal(pregunta(s),"llegada e n s");
  }
  const p=cambiaN(siPar(),{obPending:true}); assert.equal(ve(p),ve(cambiaN(estado(PAR),{obPending:true}))); assert.equal(pregunta(p),"");
});
caso("contestar otra vez tras la corrección vale para las nuevas; si vuelven a 1.500 se pregunta de nuevo",()=>{
  for(const cy of [false,true]){
    const fin=cy?" 2100 n":"", d=con(siPar(cy),[llega(1800),sale(1800)]), otra=dice(d,"e","si","n","s");
    assert.equal(ve(otra),BIEN+fin); assert.equal(pregunta(otra),"");
    const v=con(otra,PAR); assert.equal(ve(v),ve(estado(PAR,cy))); assert.equal(pregunta(v),"llegada e n s");
    assert.equal(ve(dice(v,"e","si","n","s")),BIEN+fin);
  }
});
caso("lo que no cambia de qué filas habló no invalida su sí",()=>{
  const iguales=[[llega(1500,{merchant:"Del curro",note:"mía",concept:"Otra cosa"}),sale(1500)],[llega(1500),sale(1500,{merchant:"A mi otro banco",note:"mía"})],
    [llega(1500),sale(1500,{category:"hogar"})],[llega(1500,{category:"traspaso"}),sale(1500,{category:"traspaso"})],[llega(1500,{extId:undefined,obAcc:undefined}),sale(1500,{extId:undefined,obAcc:undefined})],
    [llega(1500,{date:"2026-11-14T12:00:00Z"}),sale(1500)]];
  for(const cy of [false,true]) for(const f of iguales) for(const s of [con(siPar(cy),f),bajada(f,cy)]){ assert.equal(sinU(ve(s)),BIEN+(cy?" 2100 n":""),JSON.stringify(f)); assert.equal(pregunta(s),""); }
});
caso("ni un gemelo ni un id repetido heredan la respuesta",()=>{
  const gem=llega(1500,{id:"g2",extId:undefined}), t=con(siPar(),[llega(1800),gem,sale(1500)]);
  assert.equal(ve(t),ve(estado([llega(1800),gem,sale(1500)])),"corregida la suya, el otro de 1.500 no es ella");
  const otra=llega(1500,{obAcc:"TR2",extId:"E7"}), suya=llega(1500,{id:"eB"});
  assert.equal(cifras(con(siPar(),[otra,suya,sale(1500)])),"3600/3460/3600/100/800/800","la suya, con otro id, sigue; la que ahora lleva su id cuenta");
  assert.equal(ve(con(siPar(),[llega(1500),otra,sale(1500)])),ve(estado([llega(1500),otra,sale(1500)])),"dos con el mismo id: ninguna se aparta");
});
caso("«no» o respuestas contrarias, y luego la corrección: se pregunta otra vez",()=>{
  const no=dice(estado(PAR),"e","no"), f=[llega(1800),sale(1800)];
  for(const s of [no,junta(siPar(),no),junta(no,siPar())]){ const d=con(s,f); assert.equal(ve(d),D18); assert.equal(pregunta(d),"llegada e n s"); assert.equal(ve(dice(d,"e","si","n","s")),BIEN); }
  const antes=dice(no,"e","si","n","s"); assert.equal(ve(antes),BIEN); assert.equal(ve(con(antes,f)),D18,"con un no previo, igual");
});
caso("tres móviles, uno sin la corrección: con las mismas filas dicen lo mismo, en cualquier orden",()=>{
  const f=[llega(1800),sale(1800)], a=siPar(), b=dice(con(a,f),"e","si","n","s"), d=dice(con(a,f),"e","no"), m=[a,b,d];
  const vistos=new Set(); for(const [x,y,z] of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){ const s=junta(junta(m[x],m[y]),m[z]); vistos.add([ve(con(s,f)),pregunta(con(s,f)),ve(con(s,PAR)),pregunta(con(s,PAR))].join(" | ")); }
  assert.deepEqual([...vistos],[[D18,"llegada! e n s",CUENTA,"llegada e n s"].join(" | ")]);
  assert.equal(ve(con(junta(a,b),f)),BIEN,"el que solo sabía la primera recibe la segunda"); assert.equal(ve(con(junta(b,a),PAR)),CUENTA,"y el que aún no ha bajado la corrección espera");
});
caso("él cambia el importe a mano: aquí, en el otro móvil y desde uno sin actualizar",()=>{
  for(const [id,imp,cuenta] of [["s",1800,S18],["e",-1800,E18]]) for(const ref of [undefined,1]) for(const r of ["si","no"]){
    if(r==="no"&&id==="s") continue;   // el «no» solo habla de la llegada
    const quita=x=>ref?x:{...x,extId:undefined}, dos=PAR.map(quita), dicho=r==="si"?dice(estado(dos),"e","si","n","s"):dice(estado(dos),"e","no"), antes=de(dicho,id), nueva={...antes,amount:imp,...(ref&&id==="s"?{merchant:"Otro nombre",obName:"Otro nombre"}:{})};
    const lap=c.lapidaPon(dicho,c.expenseDeletionKey(antes)), pon=x=>dicho.expenses.map(y=>y===antes?x:y);
    const aqui=Object.assign({},dicho,lap,c.nominaEdita(dicho,antes,nueva),{expenses:pon(nueva)}), alli=Object.assign({},junta(dicho,aqui),lap,{expenses:pon({...nueva,id:"nuevo"})}), viejo=Object.assign({},dicho,lap,{expenses:pon({...nueva,id:"nuevo"})});
    for(const s of [aqui,alli,viejo]){ assert.equal(ve(s),cuenta,[id,ref,r]+""); assert.match(pregunta(s),/^llegada (e|nuevo) n$/); }
  }
});
caso("con la llegada ya tocada a mano, la corrección también se pregunta",()=>{
  const f=[llega(1800,{catAckAt:1}),sale(1800)]; assert.equal(pregunta(estado(f)),""); assert.equal(pregunta(con(siPar(),f)),"llegada e n s");
});
caso("dos filas con el mismo id: lo dicho es de la que vio, y no se pregunta lo que no se podría guardar",()=>{
  const otra=llega(1800,{obAcc:"TR2",extId:"E7"}), s=con(siPar(),[llega(1500),otra,sale(1500)]);
  assert.equal(cifras(s),"3900/3760/3900/100/800/800"); assert.equal(pregunta(s),""); assert.equal(c.nominaDicha(s,s.expenses.find(x=>x.extId==="E7")),null);
  const sinSalida=con(dice(estado([llega(1500)]),"e","si","n"),[llega(1500),otra,sale(1800)]); assert.equal(pregunta(sinSalida),"","la otra no hereda el «falta la salida»");
  assert.equal(pregunta(estado([llega(1500),llega(1500,{obAcc:"TR2",extId:"E7"}),sale(1500)])),"");
});
caso("deshacer tras la corrección no resucita el sí de antes",()=>{
  const a=dice(estado([llega(1500)]),"e","si","n"), f=[llega(1800),sale(1800)], b=dice(con(a,f),"e","si","n","s"); assert.equal(ve(b),BIEN);
  const u=Object.assign({},b,c.nominaDeshace(b,de(b,"e"),HOY+9)); assert.equal(ve(u),D18); assert.equal(pregunta(u),"llegada e n s");
});
for(const [nombre,f] of casos){ ahora=HOY; try{ f(); }catch(e){ e.message=nombre+"\n"+e.message; throw e; } }
// Un mutante por regla: quitada, algún caso tiene que caer.
const B="08-motor-bank.js", MUTANTES=[
  [B,"if(sal.l.length) out.push({tipo:\"salida\"","if(sal.l.length>1) out.push({tipo:\"salida\""],
  [B,"if(vs.some(function(v){ return v.r!==g.r; })){ g.r=\"conflicto\"; return; }",""],
  [B,"if(citados.has(h)) return;",""],
  [B,"||g.s&&l.some(function(o){ return o!==g&&o.s===g.s; })",""],
  [B,"g.r=g.s?\"conflicto\":\"espera\"","g.r=g.s?\"conflicto\":\"si\""],
  [B,"if(!g.n) g.r=\"espera\";","if(!g.n){ g.r=\"si\"; g.n=g.e; }"],
  [B,":nominaBorrada(s,del,vs[0].n)",":false"],
  [B,"if(g.r===\"no\"&&g.e.category===\"ingreso\") r.suyas","if(false) r.suyas"],
  [B,"r.suyas.set(String(g.n.id),ownTransferCents(g.n));",""],
  [B,"g&&g.x.some(function(q){ return nominaEs(q,o); })||",""],
  [B,"if(sal.pend&&!ss.length) return;",""],
  [B,"||nominaPreguntas(s,nowMs).length>0",""],
  [B,"nominaRegistro(s).espera.some(function(d){ return hoy-d<=NOMINA_ESPERA_DIAS; })||",""],
  [B,"deSalida?{r:\"si\"","false?{r:\"si\""],
  [B,"||r!==\"conflicto\"&&!nominaConceptoVale(s,e,ns)",""],
  [B,"if(nominaVetoSuelto(s,reg,e)) return;",""],
  [B,"dateMs(e.date)<desde||",""],
  [B,"function nominaEdita(s,antes,ahora,cuando){","function nominaEdita(s,antes,ahora,cuando){ return null;"],
  ["17-plan-reparto.js","nominaEnDuda(state,now)","false"],
  [B,"return Number(x.amount)===f[2]&&expenseBankOf(x)===f[0]&&","return expenseBankOf(x)===f[0]&&"],
  [B,"return Number(x.amount)===f[2]&&expenseBankOf(x)===f[0]&&","return Number(x.amount)===f[2]&&"],
  [B,"expenseBankOf(x)===f[0]&&dividendoMisma(q,dividendoFila(x))!==false; }","expenseBankOf(x)===f[0]; }"],
  [B,"return q&&mira(q).otra; }","return false; }"],
  [B,"otra:sola&&!nominaFirme(x)}","otra:false}"],
  [B,"if(!l.length&&(ref[0]||id[0])) return {x:ref[0]||id[0],otra:true};","if(!l.length&&ref[0]) return {x:ref[0],otra:true};"],
  [B,"if(!l.length&&(ref[0]||id[0])) return {x:ref[0]||id[0],otra:true};","if(!l.length&&id[0]) return {x:id[0],otra:true};"],
  [B,"sola=l.length===1&&nominaSola(filas,x,del);","sola=l.length===1;"],
  [B,"nominaRehecha(ss[0],x)&&","false&&"],
  [B,"||g&&g.e!==e) return;",") return;"],
  [B,"!g&&e.catAckAt!=null","e.catAckAt!=null"],
  [B,"if([e].concat(ns,ss).some(function(x){ return !nominaSola(lista,x,del); })) return;",""],
  [B,"&&nominaIgual(a.e,e)&&","&&"],
  [B,"String(o.id)===String(x.id)&&ownTransferCents(o)===ownTransferCents(x); };","String(o.id)===String(x.id); };"],
  [B,"return es(q)&&!nominaIgual(q,ahora); });","return false; });"],
  [B,"if(es(v.e)&&v.r===\"no\"&&!otra)","if(es(v.e)&&v.r===\"no\")"]
];
const vivos=[];
for(const [file,de,a] of MUTANTES){
  if(source("src/modules/"+file).split(de).length!==2){ vivos.push("sin ancla: "+de.slice(0,60)); continue; }
  c=carga((f,t)=>f===file?t.replace(de,()=>a):t);
  if(casos.every(([,f])=>{ ahora=HOY; try{ f(); return true; }catch(e){ return false; } })) vivos.push(de.slice(0,90)+" → "+a.slice(0,40));
}
assert.deepEqual(vivos,[],"mutantes vivos");
console.log("nomina-reenviada: "+casos.length+" casos OK ("+MUTANTES.length+" mutantes cazados)");
