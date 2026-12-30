/* CADA FILA DEL BANCO, EN UN SOLO SITIO (26/12/2026) [dinero]. Dos días seguidos salieron fallos de la misma familia: un movimiento que está en
   dos sitios, o en el que no es (una comisión devuelta que daba margen, una compra tomada por la cuota de un préstamo). Cada uno tenía ya su
   prueba, y la siguiente vuelta del mismo fallo entraba por otro caso. Esta mira la regla entera: cada fila que manda el banco acaba en un
   sitio y solo en uno, y la suma de los sitios es la del extracto. Usa las funciones de la app; la verdad se calcula aparte
   (`helpers/extracto-casos.mjs`) y, si algo no cuadra, dice qué fila es y dónde ha caído.
   Para pasarla por otra versión de la app: EXTRACTO_RAIZ=<carpeta con src/, scripts/ y supabase/>. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {CASOS} from "./helpers/extracto-casos.mjs";
import {cargar,firma,montar,sitios,sumaDeLaVerdad} from "./helpers/extracto-fila-a-fila.mjs";

const V=await cargar(process.env.EXTRACTO_RAIZ?pathToFileURL(process.env.EXTRACTO_RAIZ+"/"):new URL("../",import.meta.url)), c=V.c;

/* FALLOS CONOCIDOS: lo que hoy sale mal de verdad, con su número en el cuadre contra el banco del 26/12 y lo que falla, letra por letra.
   No es una lista de permisos: si el caso empieza a salir bien hay que quitar la marca, y si falla de otra manera la prueba también cae. */
const P=": 10/12 traspaso 150.00 → ", T=", debía traspaso", NC=", debía no cuenta";
const CONOCIDOS={
  // 1: traspaso entre cuentas propias sin el nombre completo en Perfil. Con él sale bien.
  C1:["1","dia+una"+P+"ingreso"+T], C2:["1","dia+una"+P+"gasto"+T,"dia+una ciclo"+P+"ingreso"+T], C6:["1","dia+una: 14/12 traspaso 150.00 → ingreso"+T],
  C10:["1","dia+una mes: 01/12 traspaso 600.00 → ingreso"+T],
  // 2: las compras de la tarjeta de crédito y, encima, su liquidación.
  E1:["2","siempre: 23/12 liquidacion 150.00 → gasto"+T], E2:["2","siempre: 23/12 liquidacion 150.00 → gasto"+T,"siempre: 23/12 liquidacion 150.00 → ingreso"+T],
  E3:["2","siempre: 01/12 liquidacion 210.00 → gasto"+T], E4:["2","siempre: 23/12 liquidacion 150.00 → gasto"+T],
  // 3: la cuota de la hipoteca deja de casar cuando el banco revisa el tipo.
  "D-R2":["3","siempre: 01/12 cuota 444.40 → gasto, debía recibo"], "D-R3":["3","siempre: 01/12 cuota 404.70 → gasto, debía recibo"],
  "D-R4":["3","siempre: 01/12 cuota 444.40 → gasto, debía recibo"],
  // 4: pasar dinero al ahorro del mismo banco.
  C7:["4","siempre"+P+"gasto"+T,"siempre"+P+"ingreso"+T], C8:["4","siempre"+P+"gasto"+T,"siempre"+P+"ingreso"+T],
  // 5: dos traspasos iguales en pocos días, y el que solo dice «TRASPASO».
  C9:["5","siempre: 09/12 traspaso 100.00 → ingreso"+T,"siempre: 11/12 traspaso 100.00 → ingreso"+T], C11:["5","siempre"+P+"ingreso"+T],
  // 6: un recibo devuelto da margen. F1 y F2 salían bien en la 4.26.365: la 321 dejó la regla solo para comisiones, a propósito y por ahora.
  F1:["6","ciclo: 09/12 devuelve 45.00 → ingreso"+NC], F2:["6","ciclo: 09/12 devuelve 45.00 → ingreso"+NC],
  F3:["6","siempre: 09/12 devuelve 45.00 → ingreso"+NC], F5:["6","siempre: 09/12 devuelve 45.00 → ingreso"+NC], F6:["6","siempre: 09/12 devuelve 45.00 → ingreso"+NC],
  // 8: lo devuelto de un cargo que no contaba da margen en Mi ciclo. B6, como F1.
  A6:["8","ciclo: 14/12 devuelve 12.00 → devolución"+NC], A7:["8","ciclo: 14/12 devuelve 24.00 → devolución"+NC], A8:["8","ciclo: 14/12 devuelve 24.00 → ingreso"+NC],
  A9:["8","ciclo: 21/12 devuelve 60.00 → devolución"+NC], B5:["8","ciclo: 15/12 devuelve 80.00 → ingreso"+NC], B6:["8","ciclo: 15/12 devuelve 80.00 → devolución"+NC],
  B7:["8","ciclo: 15/12 devuelve 30.00 → devolución"+NC],
  // 9: lo que se pasa a la cuenta conjunta. El ingreso de la pareja que no da margen es la regla de los 200 €.
  I1:["9","dia+una: 03/12 traspaso 400.00 → gasto"+T], I2:["9","dia+una: 03/12 traspaso 400.00 → gasto"+T,"ciclo: 03/12 otroIngreso 400.00 → no cuenta, debía ingreso"],
  I3:["9","dia+una: 03/12 traspaso 400.00 → gasto"+T,"ciclo: 03/12 otroIngreso 350.00 → no cuenta, debía ingreso"],
  I4:["9","dia+una: 03/12 traspaso 400.00 → gasto"+T,"ciclo: 05/12 otroIngreso 400.00 → no cuenta, debía ingreso"],
  R9a:["9","dia+una: 04/11 traspaso 275.50 → gasto"+T], R9b:["9","dia+una: 06/11 traspaso 310.00 → gasto"+T],
  R9c:["9","dia+una: 10/11 traspaso 128.00 → gasto"+T,"dia+una ciclo: 10/11 traspaso 128.00 → ingreso"+T],
  // Los que siguen se tenían por reglas y el dinero sale mal: el ciclo que abre una paga extra, el importe que cambia con la misma referencia,
  // la compra repetida con otra referencia, la pendiente que se traga otra compra y la devolución grande que en Mi ciclo no devuelve margen.
  H5:["1291, la paga extra","ciclo: el periodo abre el 2026-12-18 y debía el 2026-11-27"],
  J3:["1291, FIN-15","dia+nombre: 11/12 compra 43.20 → con otro importe, 100"],
  J6:["1291, FIN-15","dia+nombre: de más 10/12 43.20 → gasto"],
  K6:["1291, la pendiente","siempre: 25/12 compra 12.50 → no está"],
  B9:["1291, la devolución grande","mes: 15/12 devuelve 350.00 → ingreso, debía devolución","ciclo: 15/12 devuelve 350.00 → no cuenta, debía devolución"],
  // Estos dos tienen su propio montaje, más abajo. 327 F: arreglo `marcadasConBuena`, sin unir.
  "DOS FILAS":["327 F",...["dos filas del banco","el aviso del móvil y la del banco"].flatMap(x=>["buena y marcada, aquí marcada","marcada y buena, aquí nada","marcada y buena, aquí marcada","marcada y buena, aquí marcada y buena"]
    .map(y=>x+", llegan "+y+": cuenta 0 veces, 0 €"))],
  DIARIO:["1291, el recibo en la cuenta de diario","el banco tiene 7540 y el saldo pinta 7840; sin el recibo en el Plan pinta 7540"],
};
/* REGLAS: aquí la app no hace lo que dice el banco, y es a propósito. Se apuntan con su firma para que cambiar la regla se note. */
const REGLAS={
  B4:["un abono que no dice «devolución» solo da margen (`esDevolucionDeCompra`)","siempre: 15/12 devuelve 80.00 → ingreso, debía devolución"],
  G5:["en Mi ciclo un ingreso sin nombre de 200 € o más no da margen","ciclo: 14/12 bizumRecibido 250.00 → no cuenta, debía ingreso"],
  I5:["en Mi ciclo un ingreso sin nombre de 200 € o más no da margen","ciclo: 03/12 otroIngreso 200.00 → no cuenta, debía ingreso"],
  C3:["con una sola pata a la vista no se decide solo por el nombre","siempre"+P+"ingreso"+T],
  C4:["con una sola pata a la vista no se decide solo por el nombre","siempre"+P+"gasto"+T],
  C5:["las dos patas de un traspaso se casan a tres días como mucho","siempre: 09/12 traspaso 150.00 → ingreso"+T],
  G6:["el concepto del Bizum dice que es una devolución","siempre: 11/12 bizumRecibido 30.00 → devolución, debía ingreso"],
  H7:["los sueldos de una casa se agrupan a diez días","ciclo: el periodo abre el 2026-12-10 y debía el 2026-11-27"],
};
// Los que ya nos costaron un arreglo y esta prueba tiene que volver a cazar.
const YA_VISTO={A2:"la comisión devuelta",A4:"la comisión devuelta",A12:"la comisión devuelta",ROBLE:"la compra que se llama como un préstamo"};

const marcaDe=id=>CONOCIDOS[id]?"fallo conocido "+CONOCIDOS[id][0]:REGLAS[id]?"regla":YA_VISTO[id]||"";
function comprueba(id,hay){
  const [porque,...antes]=CONOCIDOS[id]||REGLAS[id]||[""];
  if(antes.length&&!hay.length) assert.fail(id+" ya sale bien: quita su marca ("+(CONOCIDOS[id]?"fallo "+porque:porque)+")");
  assert.deepEqual(hay,antes,antes.length?id+" sigue fallando, pero no como estaba apuntado ("+porque+")":id+": hay filas que no están en su sitio, o en más de uno");
}

test("la verdad de cada caso, sumada fila a fila, da la pareja calculada a mano",()=>{
  for(const k of CASOS) for(const vista of ["mes","ciclo"]) assert.deepEqual(sumaDeLaVerdad(k,vista),k.e[vista],k.id+" "+vista);
  const ids=CASOS.map(k=>k.id), marcas=Object.keys(CONOCIDOS).concat(Object.keys(REGLAS),Object.keys(YA_VISTO));
  assert.equal(new Set(ids).size,ids.length,"un caso repetido taparía al otro");
  assert.deepEqual(marcas.filter((x,i)=>!ids.concat("SALDO","DOS FILAS","DIARIO").includes(x)||marcas.indexOf(x)!==i),[],"marcas sin caso, o puestas dos veces");
});

for(const k of CASOS){ const marca=marcaDe(k.id); test(k.id+(marca?" ["+marca+"]":"")+" · "+k.titulo,()=>comprueba(k.id,firma(V,k))); }

/* ---------- LA CUOTA, UNA VEZ EN EL SALDO (#1290) ---------- */
/* En una cuenta «gasto y recibos» el saldo pintado resta los movimientos del mes y, aparte, las cuotas que ya tocaban. Hasta que el banco
   vuelve a dar el saldo, la cuota ya cobrada está en los dos lados. Se ve si entra el cargo y el saldo no se ha vuelto a leer. */
const mov=(id,fecha,eur,que,remit,contra)=>({id,cta:"D",fecha,eur,que,remit,contra,estado:"BOOK"});
const cuota=saldoHasta=>({id:"SALDO",hoy:"2026-12-12",titular:"ALEX PINO ROBLE",saldoHasta,cuentas:{D:{banco:"BBVA",ent:"bbva",uso:"ambos",inicial:6000}},
  deudas:[{id:"d1",ent:"familia",name:"Financiera Rio",value:6000,original:7200,monthly:300,months:20,day:10,asOf:2026*12+11,account:"bbva"}],
  movs:[mov("S1","2026-11-27",-2000,"nomina","NOMINA EMPRESA ABETO SL","EMPRESA ABETO SL"),mov("S2","2026-12-05",120,"compra","COMPRA SUPER LA ENCINA","SUPER LA ENCINA"),
    mov("S3","2026-12-10",300,"cuota","RECIBO FINANCIERA RIO","FINANCIERA RIO"),mov("S4","2026-12-11",40,"compra","COMPRA PANADERIA TILO","PANADERIA TILO")]});
// Lo que tiene el banco y lo que pinta la app con una sincronización al día.
function leeSaldo(caso){
  const s=montar(V,caso,"dia"), pinta=x=>+c.saldoCuentaMostrada(x.accounts.find(a=>a.id==="aD"),c.insumosSaldoGasto(x)).toFixed(2);
  return {s,pinta,banco:caso.movs.reduce((t,x)=>t-x.eur,caso.cuentas.D.inicial),hay:pinta(s)};
}
function saldoDe(caso){
  const {s,pinta,banco,hay}=leeSaldo(caso);
  if(hay===banco) return [];
  return ["el banco tiene "+banco+" y el saldo pinta "+hay+"; sin la fila de la cuota pinta "+pinta({...s,expenses:s.expenses.filter(e=>e.extId!=="S3")})+", y sin la deuda "+pinta({...s,debts:[]})];
}
test("SALDO · la cuota de un préstamo recién cobrada resta una sola vez del saldo, sin haberlo vuelto a leer",()=>comprueba("SALDO",saldoDe(cuota("2026-12-05"))));
test("y con el saldo leído el mismo día, también",()=>assert.deepEqual(saldoDe(cuota()),[]));

/* ---------- EL RECIBO DEL PLAN EN UNA CUENTA SOLO DE DIARIO ---------- */
/* En una cuenta solo de diario el saldo pintado no resta recibos por calendario, y la fila que casa con un recibo del Plan tampoco cuenta como
   gasto. Cobrado después de la última lectura del saldo, el recibo no resta por ningún lado y sobran sus 300 €. */
const delPlan=saldoHasta=>{ const k=cuota(saldoHasta); return {...k,id:"DIARIO",deudas:[],cuentas:{D:{...k.cuentas.D,uso:"diario"}},plan:[{nombre:"Seguro Rio",importe:300,dia:10,cta:"D"}],
  movs:k.movs.map(x=>x.id==="S3"?mov("S3","2026-12-10",300,"recibo","RECIBO SEGURO RIO","SEGURO RIO"):x)}; };
function saldoDiario(caso){
  const {s,pinta,banco,hay}=leeSaldo(caso);
  return hay===banco?[]:["el banco tiene "+banco+" y el saldo pinta "+hay+"; sin el recibo en el Plan pinta "+pinta({...s,fixed:[]})];
}
test("DIARIO [fallo conocido 1291] · cuenta solo de diario: el recibo del Plan cobrado tras la última lectura sale del saldo",()=>comprueba("DIARIO",saldoDiario(delPlan("2026-12-05"))));
test("y leído el saldo el mismo día, sale bien",()=>assert.deepEqual(saldoDiario(delPlan()),[]));

/* ---------- LA COMPRA QUE QUEDA A 0 (327 F) ---------- */
/* Dos filas de la nube de la misma compra: una buena y otra que otro móvil marcó como repetida. Llegue primero la que llegue, y tenga este
   móvil lo que tenga, la compra cuenta una vez. Si gana la marcada no cuenta ninguna y los 20 € desaparecen. */
const id=n=>String(n).repeat(8)+"-1111-4111-8111-111111111111";
const enNube=(n,source,ent)=>({id:id(n),user_id:"u1",fecha:"2026-12-10T1"+n+":00:00.000Z",importe:20,comercio:"Bar Prueba",cat:"restaurantes",source,ent,no_card:false});
const PAREJAS={"dos filas del banco":["sabadell",enNube(1,"ob:sabadell"),enNube(2,"ob:sabadell#dup")],
  "el aviso del móvil y la del banco":["trade_republic",enNube(1,"macrodroid"),enNube(2,"ob:trade_republic#dup")]};
function compraDeNube(){
  const mal=[]; V.reloj.ms=Date.parse("2026-12-12T10:00:00Z");
  for(const [cual,[ent,buena,marcada]] of Object.entries(PAREJAS)) for(const orden of [[buena,marcada],[marcada,buena]]) for(const aqui of [[],[buena],[marcada],orden]){
    const gastos=rows=>rows.map(r=>c.expenseFromRow({...r}));
    const s={accounts:[{id:"a1",ent,name:"Cuenta",role:"diario",value:1000,spendFrom:true}],budget:1000,settings:{expenseBanks:[ent],gTotalMode:"net",lang:"es"},
      expenses:c.mergeExpensesFromCloud(gastos(aqui),gastos(orden),null,{}).list};
    ["oneoffs","fixed","debts","bankTx","deleted","gemelos","investments","assets","aportaciones","obAccounts","flows"].forEach(x=>{ s[x]=[]; });
    const {filas,b}=sitios(V,s,"mes"), cuentan=filas.filter(f=>f.en.includes("gasto")).length, nombre=x=>x===buena?"buena":"marcada";
    if(cuentan!==1||b.gastado!==20) mal.push(cual+", llegan "+orden.map(nombre).join(" y ")+", aquí "+(aqui.map(nombre).join(" y ")||"nada")+": cuenta "+cuentan+" veces, "+b.gastado+" €");
  }
  return mal;
}
test("DOS FILAS [fallo conocido 327 F] · dos filas de la misma compra, una marcada como repetida: cuenta una vez, lleguen como lleguen",()=>comprueba("DOS FILAS",compraDeNube()));

/* ---------- EL GASTO CORREGIDO QUE SALÍA DOBLE (4.26.365) ---------- */
/* Es un gasto apuntado a mano, no una fila del extracto, pero el fallo es el mismo: la compra en dos sitios. Un móvil corrige 10 € a 12 € y sube
   primero la fila y dos segundos y medio después el estado que retira la vieja. El otro lee entre medias y suma las dos. No se le puede pedir que
   acierte ahí, pero sí que lo resuelva enseguida: hasta la 4.26.343 tardaba 45 segundos. Corren los dos trozos de verdad de
   11-app-main.js (la lectura de gastos y el sondeo), sin React y con el reloj a mano. */
const trozo=(texto,desde,hasta,mas)=>{ const i=texto.indexOf(desde), f=texto.indexOf(hasta,i); assert.ok(i>0&&f>i&&texto.indexOf(desde,i+1)<0,"el trozo de 11-app-main.js, una sola vez: "+desde.slice(0,40)); return texto.slice(i,f+(mas?hasta.length:0)); };
async function corregidoEnElOtro(espera){
  const app=V.lee("src/modules/11-app-main.js"), nucleo=V.lee("src/modules/00-core.js"), copia=x=>JSON.parse(JSON.stringify(x));
  const lectura=trozo(app,"const delSet=expenseDeletedSet(stateRef.current);",'subirGastosEnLotes(backfill, "backfill");',true);
  const sondeo=trozo(app,"useEffect(function(){\n    if(!uid) return;\n    let tmr=null,off=false,fallos=0,mirando=false;","\n  },[uid]);").slice("useEffect(function(){".length);
  const cte=(x,si)=>{ const v=nucleo.match(new RegExp("\\b"+x+"=(\\[[^\\]]*\\]|\\d+)")); return v?JSON.parse(v[1]):si; };
  const corre=(codigo,env)=>new Function("env","with(env){"+codigo+"}")(Object.assign(Object.create(c),env));
  const t0=Date.parse("2026-12-12T10:00:00Z"); V.reloj.ms=t0;
  // En la nube: la fila (`tabla`) y el estado, cada uno con su hora.
  const fila={id:id(3),user_id:"u1",fecha:"2026-12-12T09:00:00.000Z",importe:10,comercio:"Panaderia Tilo",cat:"restaurantes",source:"manual",no_card:false,created_at:"2026-12-12T09:00:00.000Z"};
  const inicio={_historyOwner:"u1",accounts:[{id:"a1",ent:"bbva",name:"BBVA",role:"diario",value:1000,spendFrom:true}],budget:1000,settings:{expenseBanks:["bbva"],gTotalMode:"net",lang:"es"},expenses:[c.expenseFromRow({...fila})],deletedAt:{}};
  ["oneoffs","fixed","debts","bankTx","deleted","gemelos","investments","assets","aportaciones","obAccounts","flows"].forEach(x=>{ inicio[x]=[]; });
  const buena={...fila,importe:12,created_at:new Date(t0).toISOString()}, clave=r=>c.expenseDeletionKey(c.expenseFromRow({...r}));
  const nube={rev:"r1",estado:copia(inicio),tabla:[buena]}, retirada=c.lapidasAlEditar(copia(inicio),clave(fila),clave(buena),t0);
  // El otro móvil.
  const base=c.estadoSyncBase(copia(inicio)), stateRef={current:copia(inicio)}, revision={current:"r1"}, sesion={current:{user:{id:"u1"}}}, turno=[]; let n=0;
  const lee=()=>{
    const rows=copia(nube.tabla), pon=fn=>{ stateRef.current=fn(stateRef.current); };
    const entran=corre(lectura+";return incoming;",{rows,preparada:null,stateRef,sessionRef:sesion,readSession:sesion.current,readOwner:"u1",readDu:"u1",readProof:{valid:true,userId:"u1"},ps:1,wS:{current:1},set:pon,subeVersion(){},subirGastosEnLotes(){}});
    pon(s=>({...s,expenses:c.mergeExpensesFromCloud(s.expenses,entran,V.reloj.ms,c.expenseDeletedSet(s)).list}));
  };
  corre(sondeo,{uid:"u1",document:{visibilityState:"visible",addEventListener(){},removeEventListener(){}},window:{},navigator:{onLine:true},stateRef,mcSandbox:()=>false,mcSandboxTransition:()=>false,
    setTimeout:(f,ms)=>{ turno.push({n:++n,a:V.reloj.ms+ms,f}); return n; },clearTimeout:x=>{ const i=turno.findIndex(y=>y.n===x); if(i>=0) turno.splice(i,1); },
    sessionRef:sesion,cloudUpdatedAtRef:revision,cloudReadRef:{current:{owner:"u1",ready:true}},cloudPullRef:{current:null},cloudPushPendingRef:{current:false},obAbsorbedWriteBlocked:{current:false},
    cloud:{peekStateRevision:()=>Promise.resolve(nube.rev)},STATE_PEEK_MS:cte("STATE_PEEK_MS"),STATE_PEEK_PRONTO:cte("STATE_PEEK_PRONTO",[]),
    syncFromCloud:()=>{ revision.current=nube.rev; stateRef.current=c.fusionarEstado3(base,stateRef.current,copia(nube.estado),{}).estado; lee(); return Promise.resolve(); }});
  turno.push({n:++n,a:t0+500,f:lee},{n:++n,a:t0+2500,f:()=>{ nube.estado={...nube.estado,...copia(retirada)}; nube.rev="r2"; }});
  for(;;){
    const sig=turno.filter(x=>x.a<=t0+espera).sort((p,q)=>p.a-q.a)[0]; if(!sig) break;
    turno.splice(turno.indexOf(sig),1); V.reloj.ms=sig.a; sig.f(); await new Promise(setImmediate);
  }
  V.reloj.ms=t0+espera;
  return [...sitios(V,stateRef.current,"mes").filas].map(f=>f.e.amount+" € → "+f.en.join(" y "));
}
test("un gasto corregido en un móvil está una sola vez en el otro a los diez segundos",async()=>{
  assert.deepEqual(await corregidoEnElOtro(10000),["12 € → gasto"]);
});
