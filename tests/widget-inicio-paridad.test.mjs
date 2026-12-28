#!/usr/bin/env node
// La cifra se compara con los lectores de Inicio, no con otra copia del helper del servidor.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {transformSync} from 'esbuild';
import {loadPureLogic,loadPureLogicFromFile} from '../scripts/load-pure-logic.mjs';

process.env.TZ='Europe/Madrid';
const sourceArg=process.argv.find(x=>x.startsWith('--server-sha=')),serverSHA=sourceArg&&sourceArg.slice(13);
if(serverSHA)assert.match(serverSHA,/^[a-f0-9]{7,40}$/);
function load(file,imports={}){
  const mod={exports:{}};
  const raw=serverSHA&&file==='supabase/functions/ingest/widget.ts'
    ?execFileSync('git',['show',serverSHA+':'+file],{encoding:'utf8'}):fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const src=raw.replace(/^import\s[\s\S]*?from\s+"[^"]+";\r?\n/gm,'');
  new Function('module','exports',...Object.keys(imports),transformSync(src,{loader:'ts',format:'cjs'}).code)(mod,mod.exports,...Object.values(imports));
  return mod.exports;
}
const serverBudget=load('supabase/functions/_shared/presupuesto.ts');
const server=load('supabase/functions/ingest/widget.ts',serverBudget);
const cli=loadPureLogicFromFile(),now=Date.parse('2026-10-10T12:00:00Z'),RealDate=cli.Date;
cli.Date=class extends RealDate{static now(){return now;}};
const cents=n=>Math.round(n*100)/100;
const cases=[
  ['compra',5.45,'super','macrodroid'],
  ['bizum-grande',-300,'bizum','ob:sabadell'],
  ['nomina',-1200,'ingreso','macrodroid'],
  // Mes natural (26/10/2026): un ingreso grande sin nombre de nómina SÍ devuelve margen, y una
  // devolución de compra resta una sola vez.
  ['ingreso-grande',-300,'ingreso','macrodroid'],
  ['devolucion',-5.45,'super','macrodroid'],
  // Lo gastado (22/12/2026): baja con la categoría o con el comercio; «Otros» a secas, no.
  ['devolucion-otros',-5.45,'otros','macrodroid'],
  ['reembolso',-5.45,'otros','macrodroid'],
  ['devolucion-grande',-300,'super','macrodroid'],
  // La que el banco manda como ingreso y solo se reconoce por el comercio (22/12/2026).
  ['devolucion-ingreso',-300,'ingreso','macrodroid','DEVOLUCION COMPRA SINTETICA'],
  // Vuelven sin deshacer una compra: ninguno de los dos lados las resta de lo gastado.
  ['hacienda',-300,'tasas','macrodroid','AEAT DEVOLUCION IRPF'],
  ['recibo-devuelto',-5.45,'luz','macrodroid','DEVOLUCION RECIBO SINTETICO'],
  ['transferencia-devuelta',-5.45,'otros','macrodroid','DEVOLUCION TRANSFERENCIA'],
  ['inversion',5.45,'inversion','macrodroid'],
  ['traspaso',-300,'traspaso','macrodroid'],
  ['deudas',5.45,'deudas','ob:trade_republic~deuda.synthetic'],
  ['cuota-con-otra-cat',5.45,'super','ob:trade_republic~deuda.synthetic'],
  ['abono-cuota',-5.45,'ingreso','ob:trade_republic~deuda.synthetic'],
  ['posible-duplicado',5.45,'super','ob:trade_republic#dup'],
  ['lapida',5.45,'super','macrodroid'],
  ['duplicado-fusionado',5.45,'super','macrodroid'],
  // Recibo del Plan y aportación a meta (R6 de la revisión, 26/10/2026): fuera en los dos lados.
  ['meta',5.45,'super','ob:trade_republic~meta.g1'],
  ['meta-ingreso',-5.45,'ingreso','ob:trade_republic~meta.g1'],
  ['recibo',5.45,'recibos','ob:trade_republic~recibo.r1'],
];
let checked=0,failed=0;
const pauseOnly=process.argv.includes('--widget-pause-only');
if(!pauseOnly){
try{
for(const cycle of [false,true])for(const budgetCase of ['ausente','cero','positivo','todo-reservado'])
for(const bank of ['trade_republic','sabadell'])for(const anchorCase of ['actual','mes-anterior','sin-cobro'])for(const [name,amount,cat,source,texto] of cases)
for(const window of ['actual','futuro','anterior']){
  const label=[cycle?'ciclo':'mes',budgetCase,bank,anchorCase,name,window].join('/');
  try{
    const fecha=window==='actual'?'2026-10-10T10:00:00Z':window==='futuro'?'2026-10-11T10:00:00Z':'2026-09-20T10:00:00Z';
    const payment={id:'payment',fecha,importe:amount,cat,source,comercio:name==='nomina'?'NOMINA SINTETICA':name==='devolucion-otros'?'Tienda sintetica':texto?texto:'Compra sintetica '+name};
    const rows=[{id:'salary',fecha:anchorCase==='mes-anterior'?'2026-09-27T10:00:00Z':'2026-10-05T10:00:00Z',importe:-1000,cat:'ingreso',source:'ob:sabadell',comercio:'NOMINA SINTETICA ANTERIOR'},
      {id:'buy',fecha:'2026-10-06T10:00:00Z',importe:30,cat:'super',source:'macrodroid',comercio:'Compra anterior'},
      {id:'return',fecha:'2026-10-09T10:00:00Z',importe:-20,cat:'bizum',source:'ob:sabadell',comercio:'Abono sintetico'},payment];
    if(anchorCase==='sin-cobro')rows.shift();
    if(name==='duplicado-fusionado')rows.push({...payment,id:'duplicate'});
    const state={settings:{budgetCycle:cycle,expenseBanks:['trade_republic'],widgetBank:bank,gTotalMode:'net'},
      accounts:[{ent:'trade_republic',role:'diario',spendFrom:true},{ent:'sabadell',role:'fijos'}],
      expenses:cli.mergeExpenses([],rows.map(cli.expenseFromRow)).list,deleted:[],
      fixed:[{id:'r1',name:'Recibo sintetico',amount:5.45,day:10,account:'trade_republic'}],
      reservaLog:budgetCase==='todo-reservado'?[{id:'synthetic-reserve',date:'2026-10-10T09:00:00Z',amount:100}]:[]};
    if(budgetCase!=='ausente')state.budget=budgetCase==='cero'?0:100;
    if(name==='lapida')state.deleted=[cli.keyOfExpense(cli.expenseFromRow(payment))];
    const stats=cli.dashboardBudgetStats(state),period=cli.budgetPeriodOf(state);
    const anchor=stats.cycle?cli.keyOfExpense(period.cycle.inc):'';
    const scope=cli.widgetScopeOf(state,stats,anchor,bank);
    state.widgetPeriod=cli.widgetPeriodOf(stats,anchor,scope);
    const w=server.widgetSnapshot(state,rows,now,{id:'payment',event:'synthetic',key:'synthetic-key'});
    const e=state.expenses.find(e=>e.id==='payment'),ms=Date.parse(fecha);
    const visible=e&&!cli.expenseIsTombstoned(e,cli.expenseDeletedSet(state))&&ms>=period.startMs&&ms<period.todayEndMs;
    if(!visible){assert.equal(w,null,'pago fuera de ventana o retirado no acredita absoluto');checked++;continue;}
    // Aquí la app ya vio el ingreso grande del ciclo (va en `noAnclas`): ingest no lo toma por la nómina
    // nueva y da foto (#996). El ingreso grande SIN ver sigue sin foto: bloque #996 más abajo.
    assert.ok(w,'un pago conocido de la misma ventana conserva cifra');
    const before=cli.monthBudgetStats({...state,expenses:state.expenses.filter(e=>e.id!=='payment')},null,null,'mes',period);
    assert.equal(w.scope,scope);assert.equal(w.periodKind,state.widgetPeriod.kind);
    // El widget pinta lo que Inicio compara con el límite: neto en el ciclo, sin nómina en el mes.
    assert.equal(w.spent,cents(stats.against));
    assert.equal(w.against,cents(stats.against));assert.equal(w.budget,stats.budget==null?0:stats.budget);
    assert.equal(w.budgetLeft,stats.remaining==null?-1:cents(Math.max(0,stats.remaining)));
    assert.equal(w.shownDelta,cents(stats.against-before.against));
    assert.equal(w.againstDelta,cents(stats.against-before.against));
    // Lo gastado y lo que entra, iguales a los de Gastos, Inicio y Plan.
    assert.equal(w.gastado,stats.gastado);assert.equal(w.gastadoDelta,cents(stats.gastado-before.gastado));
    assert.equal(w.entrado,stats.otrosIngresos);assert.equal(w.entradoDelta,cents(stats.otrosIngresos-before.otrosIngresos));checked++;
  }catch(err){failed++;console.error('FAIL '+label+': '+err.message);}
}
}finally{cli.Date=RealDate;}
/* UNA SOLA REGLA DE DEVOLUCIÓN (22/12/2026). El catálogo y la expresión viven en la app y en el servidor:
   una categoría nueva en un solo lado bajaría lo gastado en Inicio y no en el widget. */
{
  const src=f=>fs.readFileSync(new URL('../src/modules/'+f,import.meta.url),'utf8');
  const catalogo=src('00-core.js').match(/const CATEGORIES *= *\[([\s\S]*?)\r?\n\];/)[1];
  const ids=[...catalogo.matchAll(/^\s*\{ *id:"([a-z_]+)"/gm)].map(m=>m[1]);
  assert.ok(ids.length>40,'no se ha leído el catálogo de la app');
  const deApp=ids.concat('ingreso','inversion','traspaso','deudas','hogar_aporte').filter(id=>cli.esDevolucionDeCompra({amount:-1,category:id}));
  assert.deepEqual([...serverBudget.CATS_DE_GASTO].sort(),deApp.sort(),'las categorías de una devolución son las mismas en la app y en el servidor');
  assert.equal(serverBudget.DEVOLUCION_COMERCIO_RE.source,src('08-motor-bank.js').match(/const DEVOLUCION_CONCEPTO_RE=\/(.*)\/;/)[1]);
  assert.equal(serverBudget.DEVOLUCION_AJENA_RE.source,src('08-motor-bank.js').match(/const DEVOLUCION_AJENA_RE=\/(.*)\/;/)[1]);
}
/* SU MES DE HOY POR EL SERVIDOR (decisión del dueño, 26/10/2026). Mes natural: 1.922,19 € de gasto,
   485,72 € recibidos, límite 1.500 € → el widget dice lo que Inicio, 63,53 € por debajo. El 30/10
   entra la nómina con la app cerrada: si el comercio dice «nómina», ingest la aparta y la cifra no
   se mueve; si no lo dice (empresa en el comercio), no se adivina y no hay foto. Importes sintéticos. */
{
  const at=Date.parse('2026-10-30T12:00:00Z');
  cli.Date=class extends RealDate{static now(){return at;}};
  try{
    const oct=[
      {id:'g1',fecha:'2026-10-03T10:00:00Z',importe:1200,cat:'super',source:'macrodroid',comercio:'Compra sintetica'},
      {id:'g2',fecha:'2026-10-10T10:00:00Z',importe:722.19,cat:'ocio',source:'macrodroid',comercio:'Ocio sintetico'},
      {id:'i1',fecha:'2026-10-12T10:00:00Z',importe:-400,cat:'bizum',source:'macrodroid',comercio:'Bizum cena'},
      {id:'i2',fecha:'2026-10-15T10:00:00Z',importe:-85.72,cat:'ingreso',source:'macrodroid',comercio:'Devolucion tienda'},
      {id:'t1',fecha:'2026-10-14T10:00:00Z',importe:300,cat:'traspaso',source:'macrodroid',comercio:'Traspaso sintetico'},
    ];
    const base={budget:1500,settings:{budgetCycle:false,expenseBanks:['trade_republic'],widgetBank:'trade_republic',gTotalMode:'net'},
      accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],deleted:[],reservaLog:[]};
    // La app abierta antes de la nómina deja su ventana en la nube.
    const app={...base,expenses:cli.mergeExpenses([],oct.map(cli.expenseFromRow)).list};
    const stats=cli.dashboardBudgetStats(app), scope=cli.widgetScopeOf(app,stats,'','trade_republic');
    assert.equal(Math.round(stats.remaining*100),6353);
    const cloud={...base,widgetPeriod:cli.widgetPeriodOf(stats,'',scope)};
    // Un café con la app cerrada: el servidor llega a la misma cifra por su cuenta.
    const cafe={id:'cafe',fecha:'2026-10-30T09:00:00Z',importe:2,cat:'super',source:'macrodroid',comercio:'Cafe sintetico'};
    const w1=server.widgetSnapshot(cloud,[...oct,cafe],at,{id:'cafe',event:'e1',key:'k1'});
    assert.ok(w1,'mes natural con ventana de la app: hay foto');
    assert.equal(w1.spent,1438.47); assert.equal(w1.against,1438.47); assert.equal(w1.budgetLeft,61.53);
    const conCafe=cli.dashboardBudgetStats({...base,expenses:cli.mergeExpenses([],[...oct,cafe].map(cli.expenseFromRow)).list});
    assert.equal(w1.against,cents(conCafe.against),'misma cifra que Inicio');
    // Nómina con la palabra en el comercio y la app cerrada: fuera, no mueve nada.
    const nomina={id:'nom',fecha:'2026-10-30T08:00:00Z',importe:-3333,cat:'ingreso',source:'macrodroid',comercio:'NÓMINA EMPRESA SINTETICA'};
    const w2=server.widgetSnapshot(cloud,[...oct,nomina],at,{id:'nom',event:'e2',key:'k2'});
    assert.ok(w2); assert.equal(w2.spent,1436.47); assert.equal(w2.budgetLeft,63.53); assert.equal(w2.shownDelta,0);
    const conNomina=cli.dashboardBudgetStats({...base,expenses:cli.mergeExpenses([],[...oct,nomina].map(cli.expenseFromRow)).list});
    assert.equal(w2.against,cents(conNomina.against),'la app aparta la misma nómina');
    // Solo la empresa en el comercio: ingest no sabe si es nómina; no hay foto (la app decide al abrir).
    assert.equal(server.widgetSnapshot(cloud,[...oct,{...nomina,comercio:'EMPRESA SINTETICA SL'}],at,{id:'nom',event:'e3',key:'k3'}),null);
    // La web anterior (beta 4.26.183, la de la familia mientras no se promocione): su ventana sin
    // listas recibe SU cifra, el bruto que pinta su Inicio (R1 de la revisión, 26/10/2026).
    const vieja=loadPureLogic(execFileSync('git',['show','865592e56:public/index.html'],{encoding:'utf8',maxBuffer:64<<20}));
    vieja.Date=class extends RealDate{static now(){return at;}};
    const appVieja={...base,expenses:vieja.mergeExpenses([],oct.map(vieja.expenseFromRow)).list};
    const sv=vieja.dashboardBudgetStats(appVieja), scopeViejo=vieja.widgetScopeOf(appVieja,sv,'','trade_republic');
    assert.equal(JSON.parse(scopeViejo).length,8,'la web anterior escribe el alcance de 8');
    const w4=server.widgetSnapshot({...base,widgetPeriod:{v:2,kind:'mes',start:sv.periodStart,anchor:'',scope:scopeViejo}},[...oct,cafe],at,{id:'cafe',event:'e4',key:'k4'});
    assert.ok(w4,'la web anterior conserva su foto con ingest nuevo');
    const svCafe=vieja.dashboardBudgetStats({...base,expenses:vieja.mergeExpenses([],[...oct,cafe].map(vieja.expenseFromRow)).list});
    assert.equal(w4.spent,cents(svCafe.shown)); assert.equal(w4.spent,1924.19);
    assert.equal(w4.budgetLeft,cents(Math.max(0,svCafe.remaining)));
    // Listas en la ventana pero alcance sin ellas (ninguna web lo escribe), o con ellas de noveno
    // elemento (la web 4.26.184/185, que el nativo descartaba): sin foto. El bueno tiene 8.
    const partes=JSON.parse(scope);
    assert.equal(partes.length,8,'el alcance que viaja tiene los 8 elementos que exige el nativo');
    for(const malo of [[...partes.slice(0,4),'',...partes.slice(5)],[...partes.slice(0,4),'',...partes.slice(5),partes[4]]])
      assert.equal(server.widgetSnapshot({...cloud,widgetPeriod:{...cloud.widgetPeriod,scope:JSON.stringify(malo)}},[...oct,cafe],at,{id:'cafe',event:'e5',key:'k5'}),null);
    checked+=6;
  }catch(err){failed++;console.error('FAIL su mes de hoy: '+err.message);}
  finally{cli.Date=RealDate;}
}
}
/* MI CICLO CON UN INGRESO GRANDE YA VISTO (#996, OnePlus 10/12/2026). Tras cobrar la nómina entró
   otro ingreso grande que la app ya había mirado y decidido que NO abre ciclo (traspaso sin
   reconocer, alquiler cobrado…). Ingest lo seguía tomando por «quizá la nómina nueva» y respondía
   sin foto a TODOS los pagos del ciclo: el widget quedaba en «Abre la app para actualizar» tras
   cada «✓ Gasto apuntado» (app_events: `ancla-posterior`). Lo que la app ya vio no se adivina;
   lo que entra con la app cerrada sigue sin foto. Importes sintéticos. */
if(!pauseOnly){
  const at=Date.parse('2026-12-10T13:57:00Z');
  cli.Date=class extends RealDate{static now(){return at;}};
  try{
    const ciclo=[
      {id:'nom',fecha:'2026-11-30T08:00:00Z',importe:-1500,cat:'ingreso',source:'macrodroid',comercio:'NOMINA EMPRESA SINTETICA'},
      {id:'c1',fecha:'2026-12-02T10:00:00Z',importe:120,cat:'super',source:'macrodroid',comercio:'Compra sintetica'},
      {id:'c2',fecha:'2026-12-06T10:00:00Z',importe:80.5,cat:'ocio',source:'macrodroid',comercio:'Ocio sintetico'},
    ];
    const generico={id:'gen',fecha:'2026-12-05T10:00:00Z',importe:-500,cat:'ingreso',source:'macrodroid',comercio:'Transferencia recibida'};
    const alquiler={id:'alq',fecha:'2026-12-03T10:00:00Z',importe:-650,cat:'ingreso',source:'macrodroid',comercio:'Alquiler piso sintetico'};
    const pago={id:'pay',fecha:'2026-12-10T13:56:00Z',importe:2.64,cat:'super',source:'macrodroid',comercio:'Consum'};
    const base={budget:1000,settings:{budgetCycle:true,expenseBanks:['trade_republic'],widgetBank:'trade_republic',gTotalMode:'net'},
      accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],deleted:[],reservaLog:[],
      flows:[{id:'f1',kind:'income',name:'Alquiler piso sintetico',amount:650,day:3,to:'sabadell'}]};
    const ventana=filas=>{
      const app={...base,expenses:cli.mergeExpenses([],filas.map(cli.expenseFromRow)).list};
      const st=cli.dashboardBudgetStats(app), per=cli.budgetPeriodOf(app);
      assert.ok(st.cycle,'el ciclo lo abre la nómina'); assert.equal(per.cycle.inc.id,'nom');
      const anchor=cli.keyOfExpense(per.cycle.inc);
      return {...base,widgetPeriod:cli.widgetPeriodOf(st,anchor,cli.widgetScopeOf(app,st,anchor,'trade_republic'))};
    };
    for(const [nombre,extra] of [['genérico',generico],['recurrente',alquiler]]){
      const filas=[...ciclo,extra];
      // La app abierta después del ingreso grande deja su ventana; luego, un pago con la app cerrada.
      const w=server.widgetSnapshot(ventana(filas),[...filas,pago],at,{id:'pay',event:'e996',key:'k996'});
      assert.ok(w,nombre+': ingreso grande ya visto por la app no deja el widget sin foto');
      const inicio=cli.dashboardBudgetStats({...base,expenses:cli.mergeExpenses([],[...filas,pago].map(cli.expenseFromRow)).list});
      assert.equal(w.against,cents(inicio.against),nombre+': misma cifra que Inicio');
      assert.equal(w.budgetLeft,cents(Math.max(0,inicio.remaining)),nombre+': mismo margen que Inicio');
      checked++;
    }
    // El guardián sigue: un ingreso grande que la app aún NO ha visto puede ser la nómina nueva.
    assert.equal(server.widgetSnapshot(ventana(ciclo),[...ciclo,generico,pago],at,{id:'pay',event:'e996b',key:'k996b'}),null,
      'ingreso grande sin ver: sin foto');
    checked++;
  }catch(err){failed++;console.error('FAIL #996 ciclo con ingreso grande visto: '+err.message);}
  finally{cli.Date=RealDate;}
}
/* DOS SUELDOS EN CASA Y NÓMINA RETRASADA, CON LA APP CERRADA (22/12/2026). La web dice qué reglas sigue y el servidor le responde
   con esas: la foto es lo que dice Inicio al abrir, o no hay foto. Sin la marca, como hasta ahora. Importes sintéticos. */
if(!pauseOnly){
  const base={budget:1000,settings:{budgetCycle:true,expenseBanks:['trade_republic'],widgetBank:'trade_republic'},
    accounts:[{ent:'trade_republic',role:'diario',spendFrom:true}],deleted:[],reservaLog:[],flows:[]};
  const fila=(id,fecha,importe,cat,comercio)=>({id,fecha,importe,cat,source:'macrodroid',comercio});
  const nomina=fila('nom','2026-11-30T08:00:00Z',-1500,'ingreso','NOMINA EMPRESA SINTETICA'),compra=fila('c1','2026-12-01T10:00:00Z',120,'super','Compra sintetica');
  const reloj=t=>class extends RealDate{constructor(...a){super(...(a.length?a:[t]));}static now(){return t;}};
  const abre=(filas,debts,t)=>{
    cli.Date=reloj(t);
    const s={...base,debts,expenses:cli.mergeExpenses([],filas.map(cli.expenseFromRow)).list},st=cli.dashboardBudgetStats(s),per=cli.budgetPeriodOf(s);
    const ancla=cli.keyOfExpense(per.cycle.inc);
    return {desde:per.startMs,cifra:[st.gastado,st.otrosIngresos,st.budget,cents(Math.max(0,st.remaining))],
      nube:{...base,debts,widgetPeriod:cli.widgetPeriodOf(st,ancla,cli.widgetScopeOf(s,st,ancla,'trade_republic'))}};
  };
  // La app se abrió con `vistas`; `nuevas` y el pago entran después, con ella cerrada.
  const cerrada=(vistas,nuevas,hoy,{debts=[],marca=true}={})=>{
    const t=Date.parse(hoy),pago=fila('pay',new RealDate(t-60000).toISOString(),2.64,'super','Consum'),filas=[...vistas,...nuevas,pago],diag={};
    const antes=abre(vistas,debts,Date.parse('2026-12-02T12:00:00Z')),ahora=abre(filas,debts,t);
    if(!marca) delete antes.nube.widgetPeriod.reglas;
    // La cuota restada mira el reloj del servidor, no el `now` que se le pasa.
    globalThis.Date=reloj(t);
    let w; try{ w=server.widgetSnapshot(antes.nube,filas,t,{id:'pay',event:'e-reglas',key:'k-reglas'},undefined,diag); }finally{ globalThis.Date=RealDate; }
    return {mismo:antes.desde===ahora.desde,inicio:ahora.cifra,foto:w&&[w.gastado,w.entrado,w.budget,w.budgetLeft],motivo:diag.motivo};
  };
  const deuda=[{id:'d1',name:'Prestamo sintetico',value:900,monthly:95,months:12,day:11,asOf:2026*12+10,account:'trade_republic',restarPres:true}];
  const otra=(fecha,comercio='NOMINA OTRA EMPRESA')=>[fila('nom2',fecha,-900,'ingreso',comercio)];
  try{
    for(const [nombre,nuevas,hoy,debts] of [['otro sueldo a los tres días',otra('2026-12-03T08:00:00Z'),'2026-12-12T12:00:00Z'],
      ['otro sueldo a los diez justos',otra('2026-12-10T08:00:00Z'),'2026-12-12T12:00:00Z'],
      ['nómina retrasada con la cuota restada',[],'2027-01-05T12:00:00Z',deuda],['las dos cosas',otra('2026-12-04T08:00:00Z'),'2027-01-05T12:00:00Z',deuda]]){
      const r=cerrada([nomina,compra],nuevas,hoy,{debts});
      assert.ok(r.mismo,nombre+': para la app sigue siendo el mismo ciclo');
      assert.deepEqual(r.foto,r.inicio,nombre+': lo que dice Inicio al abrir');
      assert.equal(r.foto[0],122.64,nombre);assert.equal(cerrada([nomina,compra],nuevas,hoy,{debts,marca:false}).foto,null,nombre+': una web sin la marca, como hasta ahora');
      checked++;
    }
    const tarde=cerrada([nomina,compra],otra('2026-12-10T09:00:00Z'),'2026-12-12T12:00:00Z');
    assert.deepEqual([tarde.mismo,tarde.foto,tarde.motivo],[false,null,'ancla-posterior'],'pasados los diez días la app abre otro ciclo');
    const duda=cerrada([nomina,compra],otra('2026-12-03T08:00:00Z','Empresa sintetica'),'2026-12-12T12:00:00Z');
    assert.deepEqual([duda.mismo,duda.foto,duda.motivo],[true,null,'ingreso-sin-decidir'],'un ingreso grande que no dice qué es');
    checked+=2;
  }catch(err){failed++;console.error('FAIL reglas del ciclo: '+err.message);}
  finally{cli.Date=RealDate;}
}
/* La pausa vive en la liquidez que manda la app, no en widgetSnapshot. Ejecutar los lectores
   y el escritor reales evita inventar una tercera simulación de recibos en ingest (31/10/2026). */
{
  const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const order=JSON.parse(read('src/build-order.json'));
  const modules=Object.fromEntries(order.map(file=>[file,read('src/modules/'+file).replaceAll('\r\n','\n')]));
  function route(change){
    const sources={...modules};
    if(change){
      assert.ok(sources[change.file].includes(change.from),'el mutante encuentra su punto real');
      sources[change.file]=sources[change.file].replace(change.from,change.to);
    }
    const c=loadPureLogic(read('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>order.map(file=>sources[file]).join('\n')));
    const main=sources['11-app-main.js'],a=main.indexOf('const totals=useMemo(()=>{'),b=main.indexOf('\n\n  const budgetMonth=',a);
    const start=main.indexOf('const budW=wV2?'),end=main.indexOf('  // Tour de bienvenida:',start);
    assert.ok(a>=0&&b>a&&start>=0&&end>start,'bloques reales de totals y envío nativo');
    const totals=vm.runInNewContext('(function(state,calendarDay){'+main.slice(a,b)+';return totals;})',c);
    const send=vm.runInNewContext('(function(state,totals,wV2,useEffect,natPlugin,cloud,uid,wR,wC,wRead,CURLANG,calendarDay,setCalendarDay,set,document){const lecturaNube=0;'+main.slice(start,end)+'})',c);
    return {c,totals,send};
  }
  function exercise(r){
    let n=0;
    for(const date of ['2026-10-31','2026-11-01','2026-12-31','2027-01-01'])
    for(const kind of ['paused','before-start','resumed','paid-paused','budget-cap','trial']){
      const at=Date.parse(date+'T12:00:00Z'),y=Number(date.slice(0,4)),m=Number(date.slice(5,7)),day=Number(date.slice(8)),ym=y*12+m;
      const c=r.c;
      c.Date=class extends Date{constructor(...args){super(...(args.length?args:[at]));}static now(){return at;}};
      const paused=kind==='paused'||kind==='paid-paused'||kind==='budget-cap'||kind==='trial',paid=kind==='paid-paused';
      const fixed={id:'r1',name:'Recibo sintetico',freq:'mes',amount:25.45,day:28,account:'trade_republic',wait:ym,
        pausedFrom:kind==='before-start'?ym+1:ym-1,pausedUntil:kind==='resumed'?ym:ym+1};
      // Prueba gratis que empieza a cobrar el mes que viene (4.26.221): este mes no se cobra, como una pausa.
      if(kind==='trial'){ delete fixed.pausedFrom; delete fixed.pausedUntil; const sig=ym+1,sy=Math.floor((sig-1)/12),sm=sig-sy*12; fixed.pruebaHasta=sy+'-'+String(sm).padStart(2,'0')+'-03'; }
      const rows=[{id:'payment',fecha:date+'T09:00:00Z',importe:5.45,cat:'super',source:'macrodroid',comercio:'Cafe sintetico'}];
      if(paid)rows.push({id:'receipt',fecha:date+'T08:00:00Z',importe:25.45,cat:'recibos',source:'ob:trade_republic~recibo.r1#refsynthetic',comercio:'Cargo bancario sintetico'});
      let state={budget:kind==='budget-cap'?100:2000,settings:{budgetCycle:false,expenseBanks:['trade_republic'],widgetBank:'trade_republic'},
        accounts:[{id:'tr',ent:'trade_republic',role:'fijos',value:500},{id:'other',ent:'sabadell',role:'fijos',value:99}],
        fixed:[fixed],expenses:c.mergeExpenses([],rows.map(c.expenseFromRow)).list,bankTx:[],debts:[],oneoffs:[],flows:[],deleted:[],
        investments:[],assets:[],aportaciones:[],obAccounts:[],reservaLog:[]};
      if(paid){
        state=c.linkFixedPayment(state,'receipt','r1',y,m,day);
        assert.ok(c.fixedPaymentProof(state,state.fixed[0],y,m,day),'pago con prueba bancaria vigente');
      }
      const before=JSON.stringify(state),t=r.totals(state,date),calls=[],cleanups=[];
      let cloudState=state;
      r.send(state,t,62,fn=>{const cleanup=fn();if(typeof cleanup==='function')cleanups.push(cleanup);},
        ()=>({updateWidget:data=>{calls.push(data);return Promise.resolve();}}),{enabled:()=>false},null,
        {current:false},{current:[]},{current:null},'es',date,()=>{},fn=>{cloudState=fn(cloudState);},
        {addEventListener(){},removeEventListener(){}});
      cleanups.forEach(fn=>fn());
      assert.equal(calls.length,1,'el escritor real llama al puente nativo');
      const data=calls[0],label=date+'/'+kind;
      // Saldo de partida sintético 500: el pagado ya resta del saldo; el pendiente del mínimo.
      const safe=paused&&!paid?500:474.55,cash=paid?474.55:500;
      assert.equal(data.cash,cash,label+' saldo real');
      assert.equal(t.fijosEsteMes,paused&&!paid?0:25.45,label+' pausa conserva el pago en totals');
      assert.equal(data.safeLiq,safe,label+' pausa/pago/reanudación llega al nativo');
      assert.equal(data.afford,kind==='budget-cap'?94.55:safe,label+' mínimo de presupuesto y liquidez');
      assert.equal(data.contract,2);assert.equal(data.cashEnt,'trade_republic');
      assert.equal(data.spent,5.45);assert.equal(data.budgetLeft,state.budget-5.45);
      assert.equal(JSON.stringify(state),before,'totals y envío no mutan la cartera');
      const w=server.widgetSnapshot(cloudState,rows,at,{id:'payment',event:'synthetic',key:'synthetic-key'});
      assert.ok(w,label+' ingest reconoce la ventana que dejó el escritor');
      assert.equal(w.spent,data.spent);assert.equal(w.budgetLeft,data.budgetLeft);assert.equal(w.scope,data.scope);
      assert.equal(Object.hasOwn(w,'safeLiq'),false,'ingest no inventa liquidez ni duplica el motor de recibos');
      n++;
    }
    return n;
  }
  const mutants=[
    {name:'recorrido sin pausa',file:'08-motor-bank.js',from:'||fixedSinCobroIn(e,y,m)) return;',to:') return;'},
    {name:'saldo sin pausa',file:'08-motor-bank.js',from:'return fixedSinCobroIn(e,y,m)&&!fixedPaymentState(s,e,y,m,today).paid;',to:'return false;'},
    {name:'pausa oculta pago',file:'08-motor-bank.js',from:'return fixedSinCobroIn(e,y,m)&&!fixedPaymentState(s,e,y,m,today).paid;',to:'return fixedSinCobroIn(e,y,m);'},
    {name:'prueba gratis sin efecto',file:'07-tab-patri-fijos.js',from:'return fixedPausedIn(e,y,m)||fixedEnPruebaIn(e,y,m);',to:'return fixedPausedIn(e,y,m);'},
    {name:'reanudación inclusiva',file:'07-tab-patri-fijos.js',from:'&&ym<u;',to:'&&ym<=u;'},
    {name:'envío usa saldo en vez de mínimo',file:'11-app-main.js',from:'data.safeLiq=widgetSafeLiq;',to:'data.safeLiq=widgetCash;'},
    {name:'envío omite liquidez',file:'11-app-main.js',from:'if(widgetSafeLiq!=null) data.safeLiq=widgetSafeLiq;',to:'if(false) data.safeLiq=widgetSafeLiq;'},
    {name:'afford omite mínimo',file:'11-app-main.js',from:'Math.min(widgetBudgetLeft, widgetSafeLiq)',to:'widgetBudgetLeft'},
  ];
  const count=exercise(route());
  for(const mutant of mutants){
    const mutated=route(mutant);
    assert.throws(()=>exercise(mutated),err=>err instanceof assert.AssertionError&&/^(2026|2027)-\d\d-\d\d\//.test(err.message),mutant.name+' debe romper una cifra del recorrido');
    console.log('widget-pausa mutante detectado: '+mutant.name);
  }
  checked+=count;
  console.log('widget-pausa: '+count+' recorridos app→totals→updateWidget/ingest; '+mutants.length+' mutantes detectados');
  /* LO GASTADO Y LO QUE ENTRA, POR EL MISMO RECORRIDO (22/12/2026). Compra 100, devolución 20, Bizum recibido 30 y límite
     800: gastado 80, han entrado 30 y quedan 750, en el mes y en Mi ciclo. La devolución que solo dice la nota la reconoce
     la app y no ingest: la lista que él lee sale aquí de `widgetPeriodOf`, nunca escrita a mano. Importes sintéticos. */
  if(!pauseOnly){
    const dia='2026-12-10',ahora=Date.parse(dia+'T12:00:00Z'),NOTA='Devolución del pedido';
    const fila=(id,fecha,importe,cat,comercio,nota)=>({id,fecha:fecha+'T10:00:00Z',importe,cat,comercio,nota,source:'macrodroid'});
    const nomina=fila('nom','2026-11-30',-1500,'ingreso','NOMINA EMPRESA SINTETICA'),compra=n=>fila('pago','2026-12-02',n,'super','Compra sintetica');
    const devuelta=nota=>fila('devuelta','2026-12-05',-25,'otros','Tienda sintetica',nota),bizum=(id,n)=>fila(id,'2026-12-06',n,'bizum','Bizum sintetico '+id);
    const regla=[nomina,compra(100),fila('devuelta','2026-12-05',-20,'super','Compra sintetica'),bizum('b1',-30)];
    // Con de todo y sin ordenar por fecha: dos devoluciones, un ingreso grande que no es la nómina y la aportación del hogar.
    const completa=[nomina,devuelta(NOTA),compra(900),fila('tienda','2026-12-03',-10,'super','Compra sintetica'),
      fila('grande','2026-12-04',-500,'ingreso','Transferencia recibida'),fila('casa','2026-12-06',-50,'otros','Aportacion sintetica')];
    // Lo que 26031360e mandaba al puente con `completa`: las APK de hoy tienen que seguir recibiendo esto, letra por letra.
    const antes={
      mes:String.raw`{"periodStart":1796079600000,"coveredEvents":"||","deletedKeys":"||","spent":365,"budget":800,"contract":2,"periodKind":"mes","magnitude":"gasto","lang":"es","scope":"[2,1796079600000,\"mes\",\"gasto\",[[],[\"2026-12-04|-500|Transferencia recibida\"],[\"2026-12-06|-50|Aportacion sintetica\"]],800,[\"trade_republic\"],\"trade_republic\"]","cash":1685,"cashEnt":"trade_republic","cashLabel":"Trade Republic","budgetLeft":435,"safeLiq":1685,"afford":435}`,
      ciclo:String.raw`{"periodStart":1795993200000,"coveredEvents":"||","deletedKeys":"||","spent":865,"budget":800,"contract":2,"periodKind":"ciclo","magnitude":"neto","lang":"es","scope":"[2,1795993200000,\"ciclo\",\"neto\",[\"2026-11-30|-1500|NOMINA EMPRESA SINTETICA\",[\"2026-12-06|-50|Aportacion sintetica\"],[\"2026-12-04|-500|Transferencia recibida\"]],800,[\"trade_republic\"],\"trade_republic\"]","cash":1685,"cashEnt":"trade_republic","cashLabel":"Trade Republic","budgetLeft":0,"safeLiq":1685,"afford":0}`,
      sinContrato:String.raw`{"periodStart":1796079600000,"coveredEvents":"||","deletedKeys":"||","spent":865,"budget":800,"cash":1685,"cashEnt":"trade_republic","cashLabel":"Trade Republic","budgetLeft":0,"safeLiq":1685,"afford":0}`};
    const cartera=(c,filas,ciclo)=>({budget:800,settings:{budgetCycle:ciclo,expenseBanks:['trade_republic'],widgetBank:'trade_republic'},
      accounts:[{id:'tr',ent:'trade_republic',role:'diario',spendFrom:true,value:2000}],fixed:[],bankTx:[],debts:[],oneoffs:[],flows:[],deleted:[],
      investments:[],assets:[],aportaciones:[],obAccounts:[],reservaLog:[],
      expenses:c.mergeExpenses([],filas.map(c.expenseFromRow)).list.map(e=>e.id==='casa'?{...e,category:'hogar_aporte'}:e)});
    // Los efectos corren como en React, solo si cambia alguna dependencia: así se nota la que falte.
    function movil(r,wV2=62){
      const previas=[],lectura={current:null},m={envios:[],escrituras:0};
      m.pinta=(state,totals)=>{
        let i=0,nube=state;
        r.send(state,totals||r.totals(state,dia),wV2,(fn,deps)=>{const k=i++,p=previas[k];previas[k]=deps;if(!p||deps.some((d,j)=>!Object.is(d,p[j])))fn();},
          ()=>({updateWidget:data=>{m.envios.push(data);return Promise.resolve();}}),{enabled:()=>false},null,{current:false},{current:[]},lectura,
          'es',dia,()=>{},fn=>{nube=fn(state);m.escrituras++;},{addEventListener(){},removeEventListener(){}});
        return nube;
      };
      return m;
    }
    const ver=w=>[w.gastado,w.entrado,w.budgetLeft,w.spent];
    const responde=(nube,filas)=>server.widgetSnapshot(nube,filas,ahora,{id:'pago',event:'synthetic',key:'synthetic-key'});
    const cifras=r=>{
      const c=r.c;let n=0;
      c.Date=class extends Date{constructor(...args){super(...(args.length?args:[ahora]));}static now(){return ahora;}};
      for(const ciclo of [false,true]){
        const modo=ciclo?'ciclo':'mes',es=(real,esperado,que)=>{assert.deepEqual(real,esperado,que+' ('+modo+')');n++;};
        const uno=movil(r),nube=uno.pinta(cartera(c,completa,ciclo)),{gastado,entrado,...resto}=uno.envios[0];
        es(JSON.stringify(resto),antes[modo],'congelado: spent, el alcance y lo demás salen como en 26031360e');
        for(const [nombre,filas,esperado] of [['regla',regla,[80,30,750,50]],['nota',[nomina,compra(200),devuelta(NOTA)],[175,0,625,175]]]){
          const m=movil(r),s=m.pinta(cartera(c,filas,ciclo)),w=responde(s,filas);
          es(ver(m.envios[0]),esperado,nombre+': lo que la app manda al widget');
          es(w&&ver(w),esperado,nombre+': lo que ingest responde con la app cerrada');
          if(nombre==='nota'){
            const {devoluciones,...sinLista}=s.widgetPeriod;
            es(ver(responde({...s,widgetPeriod:sinLista},filas)),[200,25,625,175],'nota: sin la lista, ingest no la reconoce');
          }
        }
        // La ventana de una web anterior no lleva la marca: se escribe una vez. La de otro móvil con una web más nueva se respeta.
        const {reglas,...sinMarca}=nube.widgetPeriod,vieja=movil(r),puesta=vieja.pinta({...nube,widgetPeriod:sinMarca});vieja.pinta(puesta);
        es([vieja.escrituras,puesta.widgetPeriod.reglas],[1,313],'marca: se pone sola y una vez');
        const nueva=movil(r);nueva.pinta({...nube,widgetPeriod:{...nube.widgetPeriod,reglas:314}});es(nueva.escrituras,0,'marca: no se pisa la de una web más nueva');
        // Otro móvil suyo con los mismos gastos en otro orden: si reescribiera la ventana, los dos se la pisarían sin fin.
        const otro=movil(r);otro.pinta({...nube,expenses:nube.expenses.slice().reverse()});
        es(otro.escrituras,0,'otro orden: la misma lista no se vuelve a escribir en la nube');
        // Escribe la nota después: el alcance no cambia, así que solo la lista puede llevarlo al servidor. Y una vez.
        const m=movil(r),sin=m.pinta(cartera(c,[nomina,compra(200),devuelta()],ciclo));m.pinta(sin);
        es(m.escrituras,1,'nota nueva: la primera ventana se escribe una vez');
        const con=m.pinta({...sin,expenses:sin.expenses.map(e=>e.id==='devuelta'?{...e,note:NOTA}:e)});m.pinta(con);
        es([m.escrituras,con.widgetPeriod.scope===sin.widgetPeriod.scope,...ver(m.envios.at(-1))],[2,true,175,0,625,175],'nota nueva: llega a la nube con el mismo alcance');
        // Otro Bizum con el límite ya cubierto: solo se mueve lo que ha entrado, y el widget se entera.
        const lleno=cartera(c,[nomina,compra(100),bizum('b1',-150)],ciclo),t=r.totals(lleno,dia),b=movil(r);b.pinta(lleno,t);
        b.pinta({...lleno,expenses:cartera(c,[nomina,compra(100),bizum('b1',-150),bizum('b2',-40)],ciclo).expenses},t);
        es(b.envios.map(ver),[[100,150,800,0],[100,190,800,0]],'otro ingreso: se reenvía aunque no cambie nada más');
        const real=c.dashboardBudgetStats,sinCifra=movil(r);
        c.dashboardBudgetStats=s=>({...real(s),gastado:NaN,otrosIngresos:undefined});
        try{sinCifra.pinta(cartera(c,regla,ciclo));}finally{c.dashboardBudgetStats=real;}
        es(Object.keys(sinCifra.envios[0]).filter(k=>k==='gastado'||k==='entrado'),[],'solo números: lo que no se sabe no viaja');
      }
      const vieja=movil(r,false);vieja.pinta(cartera(c,completa,false));
      assert.equal(JSON.stringify(vieja.envios[0]),antes.sinContrato,'sin contrato: la APK antigua recibe lo de siempre');
      return n+1;
    };
    const reglas=[
      {name:'la ventana va sin marca',rompe:'marca',file:'08-motor-bank.js',from:'{v:2,reglas:WIDGET_REGLAS,kind',to:'{v:2,kind'},
      {name:'la marca que falta no se echa de menos',rompe:'marca',file:'11-app-main.js',from:'w.reglas>=WIDGET_REGLAS && ',to:''},
      {name:'cada web pone la suya',rompe:'marca',file:'11-app-main.js',from:'w.reglas>=WIDGET_REGLAS',to:'w.reglas===WIDGET_REGLAS'},
      {name:'la app no dice cuáles son',rompe:'nota: lo que ingest',file:'08-motor-bank.js',from:'devol-=v; devs.push(keyOfExpense(e));',to:'devol-=v;'},
      {name:'la ventana no lleva la lista',rompe:'nota: lo que ingest',file:'08-motor-bank.js',from:'w.devoluciones=stats.devoluciones.slice();',to:';'},
      {name:'la lista entra en el alcance',rompe:'congelado',file:'08-motor-bank.js',from:'const tras=(stats.traspasos||[]).slice().sort();',to:'const tras=(stats.traspasos||[]).concat(stats.devoluciones||[]).sort();'},
      {name:'la lista sin ordenar',rompe:'otro orden',file:'08-motor-bank.js',from:'devoluciones:devs.sort()',to:'devoluciones:devs'},
      {name:'no se compara la lista guardada',rompe:'nota nueva: llega',file:'11-app-main.js',from:',w.devoluciones||[]])===wListas',to:',budW.devoluciones])===wListas'},
      {name:'la lista fuera de las dependencias',rompe:'nota nueva: llega',file:'11-app-main.js',from:'wScope,wListas,state.widgetPeriod]',to:'wScope,state.widgetPeriod]'},
      {name:'spent pasa a ser lo gastado',rompe:'congelado',file:'11-app-main.js',from:'(wV2||budW.cycle?budW.against:budW.shown)',to:'(wV2||budW.cycle?budW.gastado:budW.shown)'},
      {name:'gastado lleva lo comparado con el límite',rompe:'regla: lo que la app',file:'11-app-main.js',from:'data.gastado=budW.gastado;',to:'data.gastado=budW.against;'},
      {name:'entrado cuenta también la devolución',rompe:'regla: lo que la app',file:'11-app-main.js',from:'data.entrado=budW.otrosIngresos;',to:'data.entrado=budW.income;'},
      {name:'entrado fuera de las dependencias',rompe:'otro ingreso',file:'11-app-main.js',from:'budW.gastado,budW.otrosIngresos,budW.cycle',to:'budW.gastado,budW.cycle'},
      {name:'viaja aunque no sea un número',rompe:'solo números',file:'11-app-main.js',from:'if(isFinite(budW.gastado)) data',to:'data'},
      {name:'la APK sin contrato recibe campos nuevos',rompe:'sin contrato',file:'11-app-main.js',from:'if(wV2){ data.contract=2;',to:'if(isFinite(budW.otrosIngresos)) data.entrado=budW.otrosIngresos; if(wV2){ data.contract=2;'},
    ];
    const bien=cifras(route());
    for(const mutant of reglas){
      const mutated=route(mutant);
      assert.throws(()=>cifras(mutated),err=>err instanceof assert.AssertionError&&err.message.startsWith(mutant.rompe),mutant.name+' debe romper su regla');
      console.log('widget-gastado mutante detectado: '+mutant.name);
    }
    checked+=bien;
    console.log('widget-gastado: '+bien+' comprobaciones app→updateWidget/ingest; '+reglas.length+' mutantes detectados');
  }
}
console.log('widget-inicio-paridad: '+checked+' casos correctos; '+failed+' fallos');
if(failed)process.exitCode=1;
