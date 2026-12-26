// INVARIANTE DEL CARGO DE RECIBO (criterio de aceptación, 12/10/2026).
// Hasta la 4.26.119 el cargo del banco que se parecía a un recibo del Plan se TIRABA. Ahora
// entra en Gastos para que se vea. Eso es un cambio de lo que se ve, no de lo que se cuenta:
// para cualquier extracto, las cifras tienen que ser las mismas que cuando la fila se tiraba.
//
// Este test no confía en ninguna regla escrita dos veces: carga el código de antes de esta
// entrega (`BASE`, el mismo mecanismo de commit inmutable que usa `beta-sources`) y el de ahora, les
// pasa los mismos extractos sintéticos por la cadena real del sync y compara al céntimo el
// gastado y el presupuesto, el saldo pintado tras anclar, el saldo previsto y el cierre de mes.
// Dos rondas afinaron la marca «para que fuera más correcta» y las dos movieron cifras
// (+62,40 € de gastado con «Luz Endesa» frente a «ENDESA ENERGIA XXI»): por eso manda esto.
//
// Primera excepción, aceptada el 12/10/2026 tras medir 1.500 extractos: la marca se queda. La
// 4.26.119 volvía a juzgar el cargo en cada sync, y el que tiraba en su mes (el seguro anual
// cobrado el 27, un puntual de fin de mes, el recibo al que luego se le sube el importe) lo
// metía como una compra al sincronizar más tarde. Ahora ese cargo ya está en la lista con su
// marca y sigue siendo el de su recibo. Se fija abajo con exactitud: tras esa sincronización
// el saldo es idéntico, y el presupuesto es el de la 119 SIN esas compras reimportadas, ni un
// céntimo más ni uno menos.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {execFileSync} from "node:child_process";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

// La referencia es el código tal como queda ANTES de esta entrega: la 4.26.119 más los apuntes
// iguales con ordinal (`claude/tr-iguales-ordinal`, `ccf58e5f`, que entra en beta primero). Ahí
// el cargo parecido a un recibo se sigue tirando; donde se lee «la 119» es esa referencia.
const BASE="ccf58e5f57dadc941dc2f55e62e20cfca58e066f";
const disco=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8");
const deGit=file=>execFileSync("git",["show",BASE+":"+file],{encoding:"utf8",maxBuffer:3e7,cwd:new URL("..",import.meta.url)});
function carga(src){
  const order=JSON.parse(src("src/build-order.json"));
  const c=loadPureLogic(src("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>src("src/modules/"+f)).join("\n")));
  vm.runInNewContext(src("src/modules/14-v4-screens.js"),c);
  const reloj={t:0};
  c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };
  return {c,reloj};
}
/* Tercera excepción (4.26.237, el Round up de TR con tres revisiones de dinero, e9ed189ae): el redondeo
   estimado solo cuenta COMPRAS del propio banco. La referencia anclaba el saldo leído con el redondeo de
   las compras de TODOS los bancos (y de cuotas y traspasos) y lo pintaba con el de las suyas, así que
   justo después de leer el banco pintaba más que el banco: 462,67 con el banco en 461,47 en el amplio #1
   (el redondeo ×2 de una compra de 34,40 en otro banco); la 237 pinta 461,47. Se le da a la referencia
   esa regla, y solo esa (las tres llamadas a `roundupOf`/`savebackOf` e `isCardSpend`), y el resto del
   invariante se sigue midiendo contra la 119 tal cual. */
const REGLA_REDONDEO_237=[
  ["src/modules/08-motor-bank.js","roundupOf(monthExp, a.roundup||0)","roundupOf(__propias237(monthExp, a), a.roundup||0)"],
  ["src/modules/01-i18n.js","roundupOf(thisMonthExp, trAcc.roundup||0)","roundupOf(__propias237(thisMonthExp, trAcc), trAcc.roundup||0)"],
  ["src/modules/01-i18n.js","roundupOf(monthExpCash, acc.roundup||0)","roundupOf(__propias237(monthExpCash, acc), acc.roundup||0)"],
  ["src/modules/01-i18n.js","savebackOf(monthExpCash)","savebackOf(__propias237(monthExpCash, acc))"],
  ["src/modules/01-i18n.js","function isCardSpend(e){ return e && e.amount>0 && !e.noCard; }","function isCardSpend(e){ return e && e.amount>0 && !e.noCard && !CAT_NEUTRAS[e.category]; }\nfunction __propias237(gastos, acc){ return (gastos||[]).filter(function(e){ const b=expenseBankOf(e); return b ? b===acc.ent : accDaily(acc); }); }"],
];
const deGit237=file=>REGLA_REDONDEO_237.filter(([f])=>f===file).reduce(function(txt,[,de,a]){
  if(txt.split(de).length!==2) throw new Error("la referencia ya no tiene: "+de);
  return txt.replace(de,()=>a);
},deGit(file));
const base=carga(deGit237), cand=carga(disco);
const OCT28=new Date("2026-10-28T18:00:00+01:00").getTime(), NOV2=new Date("2026-11-02T10:00:00+01:00").getTime();
const clon=x=>JSON.parse(JSON.stringify(x));
const ASPSP={sabadell:"Banco de Sabadell",caixabank:"CaixaBank",bbva:"BBVA",ing:"ING"};

// Los ocho recibos de una casa: nombre en el Plan, importe, día, y cómo lo llama el banco.
const RECIBOS=[
  ["luz","Luz Endesa",62.40,5,"ENDESA ENERGIA XXI","Endesa"],
  ["agua","Agua",28.50,8,"CANAL DE ISABEL II","Canal Isabel II"],
  ["gas","Gas",45,10,"NATURGY","Naturgy"],
  ["ibi","Ibi",38,15,"AYTO MADRID IBI","IBI Ayto Madrid"],
  ["com","Comunidad",60,1,"CDAD PROP CL MAYOR 12","Comunidad"],
  ["mov","Movistar",59.90,3,"TELEFONICA DE ESPANA","Telefonica"],
  ["nfx","Netflix",13.99,20,"NETFLIX.COM","Netflix"],
  ["seg","Seguro coche",41.20,22,"MAPFRE SEGURO COCHE","Mapfre"],
];
const COMPRAS=[["c1","2026-10-02",84.31,"MERCADONA"],["c2","2026-10-09",45.10,"REPSOL"],["c3","2026-10-14",23.90,"FARMACIA"],["c4","2026-10-18",96.69,"MERCADONA"],["c5","2026-10-24",50,"ZARA"]];
const azar=semilla=>()=>{ semilla|=0; semilla=semilla+0x6D2B79F5|0; let t=Math.imul(semilla^semilla>>>15,1|semilla); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };

// Un extracto: qué recibos hay, cómo se llaman, qué manda el banco y con qué estado.
function extracto({rol,bancos,nombres,importes,semilla}){
  const r=azar(semilla), uno=lista=>lista[Math.floor(r()*lista.length)];
  const principal="caixabank", segundo=bancos===2?"sabadell":null;
  const fixed=[], txs=[];
  RECIBOS.forEach(function([id,plan,importe,dia,banco,comoBanco]){
    const ent=segundo&&r()<0.4?segundo:principal;
    fixed.push({id,name:nombres==="banco"?comoBanco:plan,amount:importe,freq:"mes",day:dia,account:ent});
    if(r()<0.1) return;                                             // este mes aún no lo han cobrado
    const cobrado=importes==="exactos"?importe:importes==="variables"?+(importe+(r()<0.5?0.4:-0.3)*r()).toFixed(2):+(importe*(r()<0.5?1:1.15)).toFixed(2);
    const estado=uno(["BOOK","BOOK","BOOK","PDNG",""]);
    txs.push({ext_id:"r-"+id,ent,date:"2026-10-"+String(dia).padStart(2,"0"),amount:cobrado,merchant:banco,status:estado,card:r()<0.3});
    if(r()<0.2) txs.push({ext_id:"r2-"+id,ent,date:"2026-10-"+String(Math.min(27,dia+4)).padStart(2,"0"),amount:cobrado,merchant:banco,status:"BOOK",card:false});   // dos cargos iguales
    if(r()<0.15) txs.push({ext_id:null,ent,date:"2026-10-"+String(dia).padStart(2,"0"),amount:cobrado,merchant:banco,status:"BOOK",card:false});                      // y uno sin id del banco
  });
  // Compras que se parecen a un recibo sin serlo, y las de verdad.
  if(r()<0.5) txs.push({ext_id:"p-agua",ent:principal,date:"2026-10-08",amount:28.7,merchant:"AGUACATES DEL SUR",status:"BOOK",card:true});
  if(r()<0.5) txs.push({ext_id:"p-nfx",ent:principal,date:"2026-10-21",amount:14,merchant:"NETFLIX SHOP MERCH",status:"BOOK",card:true});
  if(r()<0.3) txs.push({ext_id:"p-seg",ent:principal,date:"2026-10-06",amount:41.5,merchant:"SEGURO DENTAL SANITAS",status:"BOOK",card:false});
  COMPRAS.forEach(function([id,fecha,importe,comercio]){ txs.push({ext_id:id,ent:r()<0.25&&segundo?segundo:principal,date:fecha,amount:importe,merchant:comercio,status:"BOOK",card:true}); });
  const accounts=rol==="recibos"?[{id:"a",ent:principal,role:"fijos",value:3000},{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:500}]
    :[{id:"a",ent:principal,role:rol==="todo"?"ambos":"diario",spendFrom:true,value:3000}];
  if(segundo) accounts.push({id:"b",ent:segundo,role:"fijos",value:1200});
  const settings=segundo&&r()<0.5?{expenseBanks:[segundo]}:{};
  const saldos={[principal]:+(1500+r()*1000).toFixed(2)}; if(segundo) saldos[segundo]=+(600+r()*500).toFixed(2);
  return {estado:{accounts,settings,fixed,debts:[],oneoffs:[],flows:[],expenses:[],bankTx:[],deleted:[],budget:800,investments:[],assets:[],aportaciones:[],trAnchor:"2026-10"},txs,saldos};
}
// Con la hora de la lectura, del enlace y de cada cuenta, como la manda `bank-sync` cuando lee todos los saldos.
const enlaces=(txs,saldos,at,desde)=>Object.keys(saldos).map(ent=>({aspsp:ASPSP[ent],ok:true,balanceAt:at,syncFrom:desde,
  accounts:[{uid:ent,ok:true,balanceAt:at,balances:[{type:"ITAV",amount:saldos[ent],currency:"EUR"}],transactions:txs.filter(t=>t.ent===ent)}]}));
// Lo mismo que hace `runBankSync` con la respuesta: importar, guardar extracto y pruebas, anclar.
function sincroniza(c,s,txs,saldos,desde){
  const links=enlaces(txs,saldos,new c.Date().toISOString(),desde),flat=c.flattenBankTx(links),entran=c.importObExpenses(s,flat,links)||[];
  /* LA CIFRA DE REFERENCIA ES LA CONVERGIDA (13/10/2026). El código de antes metía dos filas con
     la MISMA clave cuando el banco mandaba un apunte con id y otro idéntico sin él: contaban
     doble hasta el primer pull, que las funde en una (`mergeExpenses`, una fila por clave). Hoy
     entra una desde el principio. Se compara contra lo que el código de antes acababa diciendo,
     no contra el doble que decía durante un rato: aquí se funde igual que lo hace el pull. */
  const unaPorClave=c.mergeExpenses([...entran].concat(s.expenses||[]),[]).list, add=[...entran].filter(e=>unaPorClave.indexOf(e)>=0);
  // Las cuotas de deuda que entran se marcan en el mismo paso, como en la app.
  c.cuotasDeDeudaPorMarcar(Object.assign({},s,{expenses:[...add].concat(s.expenses||[])})).forEach(a=>{ if(add.indexOf(a.e)>=0){ a.e.category="deudas"; a.e.debtId=a.debtId; } });
  const hoy=new c.Date(), dia=[hoy.getFullYear(),hoy.getMonth()+1,hoy.getDate()];
  const conTx=Object.assign({},s,{expenses:c.enrichNotesFromBankTx([...add].concat(s.expenses||[]),flat),bankTx:flat});
  // Y la hora de la lectura de cada banco (`obBalAt`), que `runBankSync` sella después de anclar. Ronda 240: sin
  // horas de lectura (la del enlace y la de cada cuenta) este banco no veía nunca un cobro anterior a la lectura.
  const anclado=c.applyBankBalances(c.reconcileEarlyIncomeAnchors(c.reconcileFixedPaymentProofs(conTx,...dia),...dia),links).state;
  const leido=Object.assign({},s.obBalAt); links.forEach(l=>{ if(l.balanceAt) leido[l.aspsp]=l.balanceAt; });
  return Object.assign({},anclado,{obBalAt:leido});
}
/* El desglose de «una sola cifra de gastado» (decisión del dueño, 21/12/2026 15:36). Son campos que la referencia no
   tiene, así que no hay con qué compararlos allí; ninguna cifra compartida cambia. No se ignoran: `desgloseGastado` los
   deduce de lo gastado e ingresado, que sí se comparan con la 119, y de las propias filas. */
const CAMPOS_GASTADO=["gastado","otrosIngresos","devol"];
let desgloses=0;
function desgloseGastado(s,st){
  const cts=x=>Math.round(x*100);
  // En estos extractos lo único que entra es la nómina: ninguna compra se devuelve, y lo gastado es todo lo gastado.
  assert.ok(!s.expenses.some(e=>e.amount<0&&e.merchant!=="NOMINA ACME SL"),"el generador no trae devoluciones");
  assert.deepEqual(CAMPOS_GASTADO.map(k=>cts(st[k])),[cts(st.spent),cts(st.income)-cts(st.nomina),0],"desglose de lo gastado");
  desgloses++;
}
// Las cifras, cada una por su camino. `previsto` = lo pintado más lo que el Plan aún va a mover.
function cifras(c,s,y,m,d){
  // La referencia antigua contaba también noviembre en octubre. Solo su presupuesto mensual
  // se acota al siguiente mes de Madrid; ciclo, saldos, filas y cierres siguen comparándose enteros.
  const periodo=c.budgetPeriodOf(s), hastaReferencia=c===base.c&&!periodo.cycle
    ? c.inicioDeMesMs(periodo.startMs+35*864e5) : undefined;
  const st=c.monthBudgetStats(s,null,hastaReferencia), i=c.insumosSaldoGasto(s);
  if(c===cand.c) desgloseGastado(s,st);
  const pintado=s.accounts.map(a=>+c.saldoCuentaMostrada(a,{injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundup:i.roundup,monthlyInvest:i.monthlyInvest}).toFixed(2));
  const hoy=s.accounts.map(a=>+c.monthNetForAccount(s,a.ent,y,m,d).toFixed(2)), cerrado=s.accounts.map(a=>+c.monthNetForAccount(s,a.ent,y,m,null).toFixed(2));
  // `nomina` (26/10/2026) no existe en la referencia: es lo que el mes natural aparta del ingreso, no
  // otra cifra del recibo. Las que sí comparten se siguen comparando todas.
  // `apartado` y `despensa` (22/12/2026) tampoco: parten en dos lo que antes era un solo neto (`reserved`, que sí se
  // compara). Aquí nadie aparta ni usa la despensa, así que valen 0; con otra cosa, un recibo estaría creando dinero.
  if(c===cand.c) assert.deepEqual([st.apartado,st.despensa].map(x=>+x.toFixed(2)),[0,0],"apartado y despensa, a cero");
  const numeros={}; Object.keys(st).sort().forEach(k=>{ if(typeof st[k]==="number"&&k!=="nomina"&&k!=="apartado"&&k!=="despensa"&&CAMPOS_GASTADO.indexOf(k)<0) numeros[k]=+st[k].toFixed(2); });
  return {presupuesto:numeros,pintado,base:s.accounts.map(a=>a.value),previsto:pintado.map((x,k)=>+(x+cerrado[k]-hoy[k]).toFixed(2))};
}
/* Quinta excepción (ronda 240 saldos, P3 de la revisión de la 237; la cuarta es la de recibos): el POSIBLE REPETIDO. Al pintar no resta
   (`expenseCountsCash`) y la referencia sí lo contaba al anclar con la lectura del banco, así que justo
   después de leer pintaba más que el banco: 1.321,69 con el banco en 1.273,69 en el amplio #165 (un
   cargo de 48 € sin nombre, gemelo del aviso de las basuras). La 240 ancla y cierra con la misma puerta
   que pinta. Se calcula desde las filas de la REFERENCIA, sin código de la candidata (revisión 240,
   P3-D): cada cuenta de gasto diario pinta, prevé y guarda de base lo de la referencia MENOS sus
   posibles repetidos del mes y su redondeo (la referencia también los redondeaba al anclar). Al
   cerrar, la referencia restaba el importe (que la 240 ya tenía fuera de la base) pero no su redondeo,
   que ya no estima con ellos: tras el cierre solo queda de diferencia ese redondeo (`soloRedondeo`),
   el mismo salto del día 1 que la 240 también quita. */
function menosRepetidos(paso,estado,mes,soloRedondeo){
  const c=base.c, diaria=estado.accounts.find(a=>a.spendFrom);
  const menos=estado.accounts.map(function(acc){
    if(!c.accDaily(acc)) return 0;
    const filas=estado.expenses.filter(e=>e.possibleDup&&e.amount>0&&new Date(c.dateMs(e.date)).getMonth()+1===mes&&(c.expenseBankOf(e)||(diaria&&diaria.ent))===acc.ent);
    const propias=filas.filter(e=>{ const b=c.expenseBankOf(e); return b ? b===acc.ent : c.accDaily(acc); });
    return (soloRedondeo?0:Math.round(filas.reduce((s,e)=>s+e.amount,0)*100))+Math.round(c.roundupOf(propias,acc.roundup||0)*100);
  });
  if(!menos.some(Boolean)) return {paso,menos};
  const resta=xs=>xs.map((x,i)=>+((Math.round(x*100)-menos[i])/100).toFixed(2));
  return {paso:Object.assign({},paso,{pintado:resta(paso.pintado),previsto:resta(paso.previsto),base:resta(paso.base)}),menos};
}
function recorre({c,reloj},ex){
  const pasos={};
  reloj.t=OCT28;
  let s=sincroniza(c,clon(ex.estado),ex.txs,ex.saldos);
  pasos.sync=cifras(c,s,2026,10,28); const trasSync=s;
  // Segunda pulsación: lo pendiente ya está contabilizado y el banco ha cobrado algo más.
  s=sincroniza(c,s,ex.txs.map(t=>t.status==="PDNG"?Object.assign({},t,{status:"BOOK"}):t),ex.saldos);
  pasos.contabilizado=cifras(c,s,2026,10,28);
  reloj.t=NOV2;
  const cerrado=c.reconcileTR(clon(s));
  pasos.cierre={base:cerrado.accounts.map(a=>a.value)};
  return {pasos,estado:s,trasSync};
}
// Lo que la candidata debe dar en `recorre`: lo de la referencia sin sus posibles repetidos (quinta excepción).
const esperado=a=>Object.assign({},a.pasos,{sync:menosRepetidos(a.pasos.sync,a.trasSync,10).paso,contabilizado:menosRepetidos(a.pasos.contabilizado,a.estado,10).paso});

const dd=n=>String(n).padStart(2,"0");
const claveFila=e=>[String(e.date).slice(0,10),e.amount,e.obName!=null?e.obName:e.merchant,e.ent].join("|");
/* Novena excepción (21/12/2026): el recibo que el Plan da por pagado con un cargo SIN marca (`reciboSinMarca`).
   La 119 solo apartaba el cargo parecido a un recibo del mes en curso. El de la luz que cobra otra cifra (71,76
   con 62,40 en el Plan), el de un recibo no mensual de octubre que entra por primera vez en noviembre y el pagado
   con tarjeta al importar el histórico entraban como compra, y el Plan los daba además por pagados: contaban dos
   veces. Solo mueve el presupuesto: pintado, previsto, base y cierre se comparan con la referencia como siempre.
   Qué cargo paga cada recibo se calcula DESDE EL EXTRACTO (`ex.txs`, `ex.estado.fixed`), sin preguntar a la app:
   - el recibo toca ese mes (calendario de la referencia) y el cargo es de su banco, de ese mes y no está pendiente;
   - si el banco lleva recibos, hay extracto y dice que está contabilizado (sin estado no basta), comparten una palabra
     de cinco letras o más y cobra lo suyo, a 0,50 € o el 2 %;
   - si no, lleva el nombre entero del recibo, de cuatro letras o más («Ibi» o «Luz» no dicen de quién es), y el céntimo exacto;
   - o es un suministro con marca (Endesa, Naturgy), a quince días de su día y a un 25 % de su importe. «Luz», «Gas», «Agua»
     y «Canal Isabel II» no los reconoce la app por el nombre: el Plan los sigue esperando y su cargo cuenta;
   - y es el ÚNICO así: dos que encajan no pagan ninguno, y cuentan los dos.
   SE APARTA UNA COSA (`tapa`). Si el banco manda a la vez el cargo pendiente con id y ya contabilizado sin id, entra una fila y
   sigue pendiente mientras la pendiente venga, igual que cuando los dos traen id (22/12/2026). El Plan todavía no la ve. Si era
   el único (gas, 51,75) lo sigue esperando; si había otro igual cuatro días después (luz, 71,76 el 5 y el 9) paga ese, cuando
   son dos y no debería pagar ninguno. Son tres lecturas, al final con nombre. En cuanto la pendiente deja de venir no queda nada
   que apartar: «cuando la pendiente deja de venir» lo comprueba con estos mismos extractos.
   Tiene que salir exactamente lo que la app deja fuera, cada fila con el `paidAmount` de su recibo en ese mes; y al
   decir «No es este recibo» vuelven a contar todas, con el presupuesto de la referencia sin tocar. */
const llanoDe=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toUpperCase().replace(/[^A-Z0-9]+/g," ").trim();
const SUMINISTRO_CON_MARCA=new Set(["Luz Endesa","Endesa","Naturgy"]);
let decima=0;
const novena={filas:0,presupuestos:0,sueltos:0,porCaso:{},tapados:[]};
function pagadosSegunExtracto(ex,mes,dia,{extracto,contabilizados},tapa){
  const c=base.c, toca=vm.runInNewContext("occursIn",c), diaDe=vm.runInNewContext("dayIn",c), hoy="2026-"+dd(mes)+"-"+dd(dia), cargos=new Map(), out=new Map();
  // El mismo apunte con id y sin él es un cargo; con dos ids, dos.
  ex.txs.forEach(function(t){
    if(!(t.amount>0)||t.date>hoy||!contabilizados&&t.status==="PDNG") return;
    const k=claveFila(t), g=cargos.get(k)||{t,k,ids:new Set(),book:false}; if(t.ext_id) g.ids.add(t.ext_id); if(t.status) g.book=true; cargos.set(k,g);
  });
  // Su fila de Gastos sigue pendiente aunque el extracto ya lo traiga contabilizado.
  const tapado=g=>tapa&&!contabilizados&&!g.ids.size&&ex.txs.some(t=>t.status==="PDNG"&&t.ext_id&&claveFila(t)===g.k);
  ex.estado.fixed.forEach(function(f){ for(const m of [mes-1,mes]){
    if(!toca(f,m,2026)) continue;
    const debe=typeof f.bankAmount==="number"?f.bankAmount:c.occAmountIn(f,m,2026), suDia=diaDe(f,m,2026), nombre=llanoDe(f.name), palabras=nombre.split(" ").filter(w=>w.length>=5);
    const suyos=[...cargos.values()].filter(g=>g.t.ent===f.account&&Number(g.t.date.slice(5,7))===m), enLista=suyos.filter(g=>!tapado(g)), dif=g=>Math.abs(g.t.amount-debe);
    const seLlama=g=>llanoDe(g.t.merchant).split(" ").some(w=>palabras.includes(w)), unico=gs=>gs.length===1&&gs[0].ids.size<2?gs[0]:null;
    const llevaRecibos=extracto&&ex.estado.accounts.some(a=>a.ent===f.account&&c.accFixed(a));
    const delExtracto=llevaRecibos?suyos.filter(g=>g.book&&seLlama(g)&&dif(g)<=Math.max(0.5,0.02*Math.max(debe,g.t.amount))):[];
    const porNombre=delExtracto.length>1?[]:enLista.filter(g=>nombre.length>=4&&(" "+llanoDe(g.t.merchant)+" ").includes(" "+nombre+" ")&&Math.round(dif(g)*100)===0);
    const g=unico(delExtracto)||unico(porNombre)||(SUMINISTRO_CON_MARCA.has(f.name)&&suDia!=null?unico(enLista.filter(x=>seLlama(x)&&dif(x)<=0.25*debe&&Math.abs(Number(x.t.date.slice(8,10))-suDia)<=15)):null);
    if(g&&!out.has(g.k)) out.set(g.k,{recibo:f.id,mes:m});
  } });
  return out;
}
// → la referencia sin los cargos que el Plan ya cuenta como pagados. `estA`, `estB`: el estado de la 119 y el de la app en ese momento.
function sinRecibosPagados(ex,estA,estB,mes,dia,opc,caso,etiqueta){
  const c=cand.c, t0=[base.reloj.t,cand.reloj.t], pagan=pagadosSegunExtracto(ex,mes,dia,opc,true), deberian=pagadosSegunExtracto(ex,mes,dia,opc,false);
  base.reloj.t=cand.reloj.t=aLas(mes,dia);
  const cuentanEnA=m=>[...estA.expenses].filter(e=>(e.source==="ob"||e.source==="ob-hist")&&m.has(claveFila(e))&&base.c.expenseCountsBudget(e,estA));
  const suyas=cuentanEnA(pagan), claves=new Set(suyas.map(claveFila)), hoyPaga=suyas.map(e=>claveFila(e)+" paga "+pagan.get(claveFila(e)).recibo), deberia=cuentanEnA(deberian).map(e=>claveFila(e)+" paga "+deberian.get(claveFila(e)).recibo);
  hoyPaga.filter(x=>!deberia.includes(x)).forEach(x=>novena.tapados.push(etiqueta+": "+x+" y no debería")); deberia.filter(x=>!hoyPaga.includes(x)).forEach(x=>novena.tapados.push(etiqueta+": debería ser "+x));
  const todas=[...estB.expenses].map(e=>[e,c.reciboSinMarca(e,estB)]).filter(x=>x[1]), app=todas.filter(([e])=>e.source!=="manual"), aMano=todas.filter(([e])=>e.source==="manual");
  assert.equal(JSON.stringify(app.map(([e,r])=>[claveFila(e),r.f.id,r.m]).sort()),JSON.stringify(suyas.map(e=>[claveFila(e),pagan.get(claveFila(e)).recibo,pagan.get(claveFila(e)).mes]).sort()),etiqueta+": lo que la app deja fuera de Gastos es justo lo que, según el extracto, paga un recibo");
  let libre=estB;
  /* Décima excepción (22/12/2026): el recibo que además está apuntado A MANO es un solo pago (`reciboApuntadoAMano`) y la 119
     lo sumaba también en Gastos. Cada fila que la app aparta se comprueba aquí con los datos, sin preguntarle: lleva el nombre
     entero del recibo, de su banco, al céntimo, de ese mes, como mucho cuatro días antes de su día, y no hay otra igual. */
  aMano.forEach(function([e,r]){
    const f=estB.fixed.find(x=>x.id===r.f.id), de=x=>[x.ent,Math.round(x.amount*100),String(x.date).slice(0,7)].join("|"), lleva=x=>(" "+llanoDe(x.obName!=null?x.obName:x.merchant)+" ").includes(" "+llanoDe(f.name)+" ");
    const debe=typeof f.bankAmount==="number"?f.bankAmount:base.c.occAmountIn(f,r.m,2026), suDia=vm.runInNewContext("dayIn",base.c)(f,r.m,2026);
    assert.equal(de(e),[f.account,Math.round(debe*100),"2026-"+dd(r.m)].join("|"),etiqueta+": a mano, banco, céntimos y mes de "+f.name);
    assert.equal(estB.expenses.filter(x=>!x.possibleDup&&de(x)===de(e)&&lleva(x)).length,1,etiqueta+": a mano, una sola con el nombre de "+f.name);
    assert.ok(suDia==null||Number(e.date.slice(8,10))>=suDia-4,etiqueta+": a mano, no antes de tiempo");
    libre=c.quitarPagoDelExtracto(libre,f,e,2026,r.m,r.today,cand.reloj.t).state;
    assert.deepEqual([c.expenseCountsBudget(e,estB),c.expenseCountsBudget(e,libre)],[false,true],etiqueta+": «No es este recibo» devuelve la de a mano a Gastos");
    decima++;
  });
  app.forEach(function([e]){
    const p=pagan.get(claveFila(e)), f=estB.fixed.find(x=>x.id===p.recibo), hoy=p.mes===mes?dia:new Date(2026,p.mes,0).getDate(), st=c.fixedPaymentState(estB,f,2026,p.mes,hoy);
    assert.deepEqual([st.paid,Math.round(st.paidAmount*100),st.paidBank],[true,Math.round(e.amount*100),e.ent],etiqueta+": el Plan da "+f.name+" por pagado con ese cargo");
    // Las dos puertas: la que suma por categorías y pinta la lista, y la del total (que tiene la suya).
    assert.deepEqual([c.expenseCountsBudget(e,estB),c.expenseBucket(e,estB)],[false,"recibo"],etiqueta+": "+f.name+" no cuenta en Gastos");
    const r=c.quitarPagoDelExtracto(libre,f,e,2026,p.mes,hoy,cand.reloj.t);
    assert.ok(r,etiqueta+": «No es este recibo» se puede decir de "+f.name); libre=r.state;
    assert.deepEqual([c.expenseCountsBudget(e,libre),c.reciboSinMarca(e,libre)],[true,null],etiqueta+": y con eso vuelve a contar");
  });
  const sin=(s,ks)=>ks.size?Object.assign({},s,{expenses:s.expenses.filter(e=>!ks.has(claveFila(e)))}):s, idsMano=new Set(aMano.map(([e])=>e.id));
  const quita=s=>sin(idsMano.size?Object.assign({},s,{expenses:s.expenses.filter(e=>!idsMano.has(e.id))}):s,claves), estado=quita(estA);
  if(app.length){
    const cuanto=s=>cifras(base.c,s,2026,mes,dia).presupuesto, antes=cuanto(estA);
    if(antes.spent!==cuanto(estado).spent) novena.presupuestos++;
    // Al soltar uno puede pagar otro que antes hacía pareja con él: ese sale, y solo ese.
    const siguen=new Set([...libre.expenses].filter(e=>c.reciboSinMarca(e,libre)).map(claveFila)); if(!siguen.size) novena.sueltos++;
    assert.deepEqual(cifras(c,libre,2026,mes,dia).presupuesto,cuanto(sin(estA,siguen)),etiqueta+": soltados todos, el presupuesto es el de la referencia");
    novena.filas+=app.length; novena.porCaso[caso]=(novena.porCaso[caso]||0)+app.length;
  }
  [base.reloj.t,cand.reloj.t]=t0;
  return {estado,n:todas.length,quita};
}
// El presupuesto de la referencia sin esas filas; lo demás del paso, tal cual.
function pasoSinRecibos(paso,g,mes,dia){
  if(!g.n) return paso;
  const t0=base.reloj.t; base.reloj.t=aLas(mes,dia);
  const presupuesto=cifras(base.c,g.estado,2026,mes,dia).presupuesto; base.reloj.t=t0;
  return Object.assign({},paso,{presupuesto});
}
const ROLES=["recibos","todo","diario"], SEMILLAS=12, IMPORTES=["exactos","variables","distintos"];
const familia1=(rol,bancos,nombres,importes,k)=>extracto({rol,bancos,nombres,importes,semilla:1000*bancos+97*k+ROLES.indexOf(rol)*7+(nombres==="banco"?3:0)+(importes.length)});
let extractos=0;
for(const rol of ROLES) for(const bancos of [1,2]) for(const nombres of ["plan","banco"]){
  test("mismas cifras que cuando el cargo se tiraba · rol "+rol+" · "+bancos+" banco(s) · nombres de "+nombres, ()=>{
    for(const importes of IMPORTES) for(let k=0;k<SEMILLAS;k++){
      const ex=familia1(rol,bancos,nombres,importes,k);
      const a=recorre(base,ex), b=recorre(cand,ex);
      const debe=esperado(a), etiqueta="rol "+rol+", "+bancos+" banco(s), nombres de "+nombres+", "+importes+" #"+k;
      debe.sync=pasoSinRecibos(debe.sync,sinRecibosPagados(ex,a.trasSync,b.trasSync,10,28,{extracto:true,contabilizados:false},"familia 1",etiqueta+", sync"),10,28);
      debe.contabilizado=pasoSinRecibos(debe.contabilizado,sinRecibosPagados(ex,a.estado,b.estado,10,28,{extracto:true,contabilizados:true},"familia 1",etiqueta+", contabilizado"),10,28);
      assert.deepEqual(b.pasos,debe,etiqueta);
      extractos++;
      // Y no es porque no haya entrado nada: lo que la 119 tiraba ahora está en la lista.
      assert.ok(b.estado.expenses.length>=a.estado.expenses.length);
      assert.equal(b.estado.expenses.filter(e=>!e.reciboId).length,a.estado.expenses.length,"lo que no lleva marca es exactamente lo que ya entraba");
    }
  });
}

test("cuando la pendiente deja de venir, su fila paga el recibo: fuera de Gastos queda justo lo que dice el extracto", ()=>{
  let filas=0, pagadas=0;
  for(const rol of ROLES) for(const bancos of [1,2]) for(const nombres of ["plan","banco"]) for(const importes of IMPORTES) for(let k=0;k<SEMILLAS;k++){
    const ex=familia1(rol,bancos,nombres,importes,k), suelto=t=>ex.txs.some(o=>!o.ext_id&&claveFila(o)===claveFila(t)), relevada=t=>t.status==="PDNG"&&suelto(t);
    const claves=ex.txs.filter(relevada).map(claveFila); if(!claves.length) continue;
    const ahora=Object.assign({},ex,{txs:ex.txs.filter(t=>!relevada(t))}), etiqueta="rol "+rol+", "+bancos+" banco(s), nombres de "+nombres+", "+importes+" #"+k+", la pendiente ya no viene";
    const lee=function({c,reloj}){ reloj.t=OCT28; const antes=sincroniza(c,clon(ex.estado),ex.txs,ex.saldos); return {antes,luego:sincroniza(c,antes,ahora.txs,ex.saldos,"2026-07-01")}; };
    const a=lee(base), b=lee(cand), suyas=s=>[...s.expenses].filter(e=>claves.includes(claveFila(e)));
    assert.equal(suyas(b.antes).filter(e=>e.obPending).length,claves.length,etiqueta+": venía a la vez y estaba pendiente");
    assert.equal(suyas(b.luego).filter(e=>e.obPending).length,0,etiqueta+": ya no lo está");
    assert.deepEqual([...b.luego.expenses].map(e=>e.id).sort(),[...b.antes.expenses].map(e=>e.id).sort(),etiqueta+": son las mismas filas");
    // Sin pendiente que lo tape, `pagadosSegunExtracto` da lo mismo con `tapa` que sin ella.
    const tapados=novena.tapados.length; pagadas+=sinRecibosPagados(ahora,a.luego,b.luego,10,28,{extracto:true,contabilizados:false},"relevo",etiqueta).n;
    assert.equal(novena.tapados.length,tapados,etiqueta); filas+=claves.length;
  }
  assert.ok(filas>=30&&pagadas>=10,"hay casos de sobra: "+filas+" filas, "+pagadas+" fuera de Gastos");
});

test("los ocho recibos de la revisión, banco para todo: el mismo gastado antes y ahora", ()=>{
  const fixed=RECIBOS.map(([id,plan,importe,dia])=>({id,name:plan,amount:importe,freq:"mes",day:dia,account:"caixabank"}));
  const txs=RECIBOS.map(([id,,importe,dia,banco])=>({ext_id:"r-"+id,ent:"caixabank",date:"2026-10-"+String(dia).padStart(2,"0"),amount:importe,merchant:id==="seg"?"MAPFRE":banco,status:"BOOK",card:false}))
    .concat(COMPRAS.map(([id,fecha,importe,comercio])=>({ext_id:id,ent:"caixabank",date:fecha,amount:importe,merchant:comercio,status:"BOOK",card:true})));
  const ex={estado:{accounts:[{id:"a",ent:"caixabank",role:"ambos",spendFrom:true,value:3000}],settings:{},fixed,debts:[],oneoffs:[],flows:[],expenses:[],bankTx:[],deleted:[],budget:800,trAnchor:"2026-10"},txs,saldos:{caixabank:2351.01}};
  const a=recorre(base,ex), b=recorre(cand,ex);
  assert.deepEqual(b.pasos,a.pasos);
  assert.equal(b.pasos.sync.presupuesto.spent,572.6);
  assert.equal(b.pasos.sync.pintado[0],2351.01,"y el saldo pintado es el del banco");
  // Las filas nuevas son las dos que la 119 tiraba; las demás ya entraban y siguen contando.
  assert.equal(JSON.stringify(b.estado.expenses.filter(e=>e.reciboId).map(e=>e.merchant)),JSON.stringify(["NETFLIX.COM","ENDESA ENERGIA XXI"]));
});

test("la fila de recibo no gasta el «posible repetido» que le toca a otro movimiento sin nombre", ()=>{
  // Recibo llamado como el texto genérico del banco, un aviso del móvil de 20 € y dos movimientos
  // de 20 €: el primero casa con el recibo (se tiraba); el segundo, sin nombre, es el gemelo del
  // aviso y tiene que seguir entrando como «posible repetido», sin contar.
  const ex={estado:{accounts:[{id:"a",ent:"caixabank",role:"ambos",spendFrom:true,value:3000}],settings:{},fixed:[{id:"mv",name:"Movimiento",amount:20.4,freq:"mes",day:6,account:"caixabank"}],
      debts:[],oneoffs:[],flows:[],bankTx:[],deleted:[],budget:800,trAnchor:"2026-10",
      expenses:[{id:"w1",date:"2026-10-06T09:00:00.000Z",merchant:"Bar Paco",amount:20,category:"bares",source:"wallet",ent:"caixabank"}]},
    // El del recibo va con fecha posterior: el extracto se recorre de nuevo a viejo y es el que llega antes.
    txs:[{ext_id:"m1",ent:"caixabank",date:"2026-10-07",amount:20,merchant:"Movimiento",status:"BOOK",card:false},{ext_id:"m2",ent:"caixabank",date:"2026-10-06",amount:20,merchant:"",status:"BOOK",card:true}],saldos:{caixabank:2960}};
  const a=recorre(base,ex), b=recorre(cand,ex);
  assert.deepEqual(b.pasos,esperado(a));
  // La quinta excepción, con su cifra: la referencia pintaba 2.980 con el banco en 2.960.
  assert.deepEqual([a.pasos.sync.pintado[0],b.pasos.sync.pintado[0]],[2980,2960]);
  assert.equal(b.pasos.sync.presupuesto.spent,20,"solo cuenta el aviso");
  assert.equal(b.estado.expenses.filter(e=>e.possibleDup).length,1);
});

test("Importar histórico: importar las filas de recibo deja las cifras como cuando no se importaban", ()=>{
  for(const rol of ROLES) for(let k=0;k<SEMILLAS;k++){
    const ex=extracto({rol,bancos:1+(k%2),nombres:k%3?"plan":"banco",importes:["exactos","variables","distintos"][k%3],semilla:5000+k*31+ROLES.indexOf(rol)});
    // Cada versión aplana la respuesta del banco con su propia función, como la pantalla: el mismo apunte con id y sin él es una
    // sola fila. Antes se le daban aquí los dos sueltos, una lista que la app no puede tener, y al soltar uno contaban los dos.
    const importa=function({c,reloj},conRecibos){
      reloj.t=OCT28;
      const s=clon(ex.estado), cands=[...c.histFlattenHistoryLinks({links:enlaces(ex.txs,ex.saldos,new c.Date().toISOString())},[],{}).out], rows=[...c.histClassifyCandidates(cands,s).rows];
      // La 119 dejaba el cargo de recibo sin marcar («repetido»): no entraba. Ahora entra marcado.
      const filas=cands.map((x,i)=>rows[i].status==="new"&&(conRecibos||!rows[i].reciboId)
        ? (c.histFilaGasto?c.histFilaGasto(x,rows[i],rows[i].category||"otros","hist-x"):{id:"b"+i,date:new c.Date(x.date+"T12:00:00").toISOString(),merchant:x.merchant,amount:x.amount,category:rows[i].category||"otros",source:"ob-hist",ent:x.ent,extId:x.id}):null).filter(Boolean);
      const con=Object.assign({},s,{expenses:filas});
      const antes=cifras(c,con,2026,10,28);
      reloj.t=NOV2;
      return {con,antes,cierre:c.reconcileTR(clon(con)).accounts.map(a=>a.value),n:filas.length,marcadas:filas.filter(e=>e.reciboId).length};
    };
    const a=importa(base,false), b=importa(cand,true);
    // Aquí no hay extracto guardado: el recibo solo se paga por su nombre entero y al céntimo, o si es un suministro.
    const g=sinRecibosPagados(ex,a.con,b.con,10,28,{extracto:false,contabilizados:false},"histórico","histórico, rol "+rol+" #"+k);
    assert.deepEqual([b.antes,b.cierre],[pasoSinRecibos(a.antes,g,10,28),a.cierre],"rol "+rol+" #"+k);
    assert.equal(b.n-b.marcadas,a.n,"lo que entra sin marca es lo que ya entraba");
    extractos++;
  }
});

// ───── Segunda familia (tercera revisión): lo que el generador de arriba no tocaba. Deudas (una
// que se llama como su cargo y otra que choca con un recibo), puntuales, recibos anuales,
// trimestrales, bimestrales y con importes a medida, redondeo, «Mi ciclo» con nómina, cuentas
// sin rol, cargos de fin de septiembre y de primeros de noviembre, y el recorrido entero:
// sincronizar dos días de octubre, cerrar el mes, sincronizar en noviembre y cerrar otra vez.
const POOL=[
  ["alq","Alquiler piso",750,{freq:"mes"},["ALQUILER INMOBILIARIA GARCIA","TRANSF ALQUILER PISO","INMOBILIARIA GARCIA SL"]],
  ["gim","Gimnasio",34.9,{freq:"mes"},["GIMNASIO FITUP","FITUP CENTROS SL"]],
  ["hog","Seguro hogar",220,{freq:"año",months:[10]},["SEGUROS OCASO HOGAR","OCASO SEGURO"]],
  ["bas","Basuras",48,{freq:"trimestral"},["AYUNTAMIENTO TASA BASURAS","AYTO RECAUDACION"]],
  ["tel","Telefono movil",25,{freq:"mes"},["DIGI SPAIN TELECOM","TELEFONO MOVIL DIGI"]],
  ["agu","Agua",31,{freq:"mes"},["AGUAS DE BARCELONA","AGUA","AGUACATE BAR"]],
  ["coc","Seguro coche",0,{schedule:[{m:10,amt:172.05,day:12},{m:4,amt:166.94,day:12}]},["LINEA DIRECTA SEGURO COCHE","LINEA DIRECTA"]],
  ["luz","Luz",70,{freq:"bimestral"},["IBERDROLA CLIENTES LUZ","LUZ"]],
  ["hip","Hipoteca",600,{freq:"mes"},["HIPOTECA CUOTA","ADEUDO HIPOTECA"]],
];
function extractoAmplio(semilla){
  const r=azar(semilla), uno=l=>l[Math.floor(r()*l.length)], p=x=>r()<x;
  const forma=semilla%5;
  const accounts=forma===0?[{id:"a",ent:"bbva",role:"ambos",spendFrom:true,value:3000}]
    :forma===1?[{id:"a",ent:"bbva",role:"diario",spendFrom:true,value:2000},{id:"b",ent:"ing",role:"fijos",value:1500}]
    :forma===2?[{id:"a",ent:"bbva",role:"fijos",value:2000},{id:"b",ent:"ing",role:"diario",spendFrom:true,value:800}]
    :forma===3?[{id:"a",ent:"bbva",role:"ambos",spendFrom:true,value:2500},{id:"b",ent:"ing",value:400}]
    :[{id:"a",ent:"bbva",value:2100},{id:"b",ent:"ing",spendFrom:true,value:650}];
  const diaria=accounts.find(a=>a.spendFrom);
  if(p(0.5)) diaria.roundup=uno([1,2]);
  const ents=accounts.map(a=>a.ent), settings={};
  if(p(0.4)) settings.expenseBanks=ents.filter(()=>p(0.5));
  if(p(0.5)) settings.budgetCycle=true;
  const fixed=[],debts=[],oneoffs=[],txs=[],expenses=[];
  let n=0;
  const tx=o=>{ txs.push(Object.assign({ext_id:p(0.85)?"x"+(++n):null,status:uno(["BOOK","BOOK","BOOK","PDNG",""]),card:p(0.3)},o)); return txs[txs.length-1]; };
  // Importes en el centro, en el borde y fuera de la tolerancia con que casa un recibo.
  const importe=b=>+uno([b,b,b,b+0.5,b-0.5,b+0.51,b*1.02,b*1.021,b*1.3]).toFixed(2);
  // La mitad de las veces el banco de gasto diario solo trae recibos: sus compras van a mano.
  const soloRecibos=p(0.5);
  POOL.forEach(function([id,name,base,extra,nombres]){
    if(!p(0.6)) return;
    const ent=uno(ents), cobro=base||172.05;
    const f=Object.assign({id,name,amount:base,day:uno([1,3,8,15,23,28,null]),account:ent},clon(extra));
    if(p(0.1)) f.bankAmount=+(cobro*uno([1,1.05])).toFixed(2);
    fixed.push(f);
    for(let i=uno([0,1,1,1,2]);i>0;i--){
      const t=tx({ent:p(0.9)?ent:uno(ents),date:"2026-10-"+dd(Math.max(1,Math.min(31,(f.day||11)+uno([0,0,-2,3,6])))),amount:importe(cobro),merchant:uno(nombres)});
      if(p(0.2)) expenses.push({id:"n"+(++n),date:new Date(t.date+"T09:30:00").toISOString(),merchant:uno([name,t.merchant]),amount:t.amount,category:"otros",source:uno(["wallet","macrodroid","manual"]),ent:t.ent});
    }
    if(p(0.3)) tx({ent,date:"2026-09-"+uno([27,29,30]),amount:importe(cobro),merchant:uno(nombres)});
    if(p(0.4)) tx({ent,date:"2026-11-"+dd(uno([1,2,3])),amount:importe(cobro),merchant:uno(nombres)});
  });
  if(p(0.5)){ const ent=uno(ents); debts.push({id:"dc",name:"Prestamo coche",monthly:189.5,account:ent,day:uno([5,18]),value:5000});
    tx({ent,date:"2026-10-"+uno(["05","18","06"]),amount:189.5,merchant:uno(["PRESTAMO COCHE FINANC","ADEUDO PRESTAMO","SANTANDER CONSUMER"])}); }
  if(p(0.3)){ const f=fixed.find(x=>x.id==="hip"), ent=f?f.account:uno(ents);
    debts.push({id:"dh",name:"Hipoteca",monthly:600,account:ent,day:1,value:90000}); tx({ent,date:"2026-10-01",amount:600,merchant:"HIPOTECA CUOTA"}); }
  if(p(0.5)){ const ent=uno(ents), d=uno([7,14,29]); oneoffs.push({id:"od",name:"Dentista",amount:120,year:2026,month:10,day:d,account:ent});
    tx({ent,date:"2026-10-"+dd(d),amount:uno([120,119.6,125]),merchant:uno(["CLINICA DENTISTA SONRISA","DENTISTA"])}); }
  if(p(0.2)){ const ent=uno(ents); oneoffs.push({id:"oi",name:"Impuesto circulacion",amount:66,year:2026,month:11,day:3,account:ent});
    tx({ent,date:uno(["2026-10-30","2026-11-02"]),amount:66,merchant:"AYTO IMPUESTO CIRCULACION"}); }
  for(let i=3+Math.floor(r()*6);i>0;i--){
    const mes=uno([10,10,10,9,11]), fecha="2026-"+mes+"-"+dd(mes===9?uno([25,30]):mes===11?uno([1,2]):1+Math.floor(r()*31));
    const compra={amount:uno([12.3,20.4,31,34.9,48,70,7.15,+(5+r()*90).toFixed(2)]),merchant:uno(["CARREFOUR","BAR MANOLO","","AGUA MINERAL SHOP","LUZ Y SONIDO SL","SEGUROS DENTAL ADESLAS"])};
    if(soloRecibos) expenses.push({id:"m"+(++n),date:fecha+"T12:00:00.000Z",merchant:compra.merchant||"Compra",amount:compra.amount,category:"super",source:"manual",ent:diaria.ent});
    else tx(Object.assign({ent:uno(ents),date:fecha},compra));
  }
  if(settings.budgetCycle||p(0.3)) tx({ent:uno(ents),date:uno(["2026-09-28","2026-10-01","2026-10-10","2026-10-27"]),amount:-1800,merchant:"NOMINA ACME SL",status:"BOOK",card:false,ext_id:"nom"});
  /* Posibles repetidos de verdad (revisión 240, P3-D): el aviso del móvil y, el mismo día y en el banco
     de gasto diario, la fila del extracto sin nombre por el mismo importe. Con su propio azar, para no
     mover ninguna otra cifra del generador. El amplio #1 (semilla 7013) se queda como estaba: sus
     cifras de octubre están fijadas abajo a mano. */
  const r2=azar(semilla*7+1);
  if(r2()<0.3&&semilla!==7013){
    const dia=dd(1+Math.floor(r2()*27)), cuanto=[12.3,48,20.4,7.15][Math.floor(r2()*4)];
    expenses.push({id:"w"+(++n),date:"2026-10-"+dia+"T08:00:00.000Z",merchant:"Bar Paco",amount:cuanto,category:"bares",source:"wallet",ent:diaria.ent});
    txs.push({ext_id:"d"+n,status:"BOOK",card:true,ent:diaria.ent,date:"2026-10-"+dia,amount:cuanto,merchant:""});
  }
  const d1=uno([9,16,22,28,31]), saldos=()=>{ const o={}; ents.forEach(e=>{ o[e]=+(300+r()*3000).toFixed(2); }); return o; };
  return {estado:{accounts,settings,fixed,debts,oneoffs,flows:[],expenses,bankTx:[],deleted:[],budget:uno([0,800,1200]),investments:[],assets:[],aportaciones:[],trAnchor:"2026-10"},
    txs,d1,d2:Math.min(31,d1+uno([0,1,5])),dn:uno([1,2,5]),saldos:[saldos(),saldos(),saldos()]};
}
const aLas=(mes,dia)=>new Date(2026,mes-1,dia,18).getTime();
/* Cuarta excepción (ronda 240, H3 de la revisión de dinero de la 237). Un recibo que el banco cobró ANTES
   de su día (o que no tiene día) y que ya estaba en la última lectura del mes: la referencia lo restaba
   otra vez al cerrar el mes (el saldo empezaba el mes siguiente ese importe por debajo del banco); la 240
   no. Durante el mes no cambia nada de lo que se mide aquí: pintado, base y previsto siguen idénticos
   tras cada sincronización. Solo el cierre (y, en el de octubre, lo que se pinta al abrir noviembre).
   La diferencia observada se justifica DESDE EL EXTRACTO, sin la regla que se prueba (revisión de la 240,
   P3-3: la versión anterior la calculaba con la propia función de la app):
   - cada recibo que la explique tiene en el extracto un cargo de su banco, de ese mes, con fecha no
     posterior a la lectura, y con uno de los nombres con que lo llama el banco o su importe;
   - y la suma de esos recibos da, al céntimo, lo observado;
   - y casi siempre entran los inequívocos: un único cargo que lleva su nombre tal cual, por su importe
     exacto, sin otro cargo ni otro recibo del banco que se le parezca, sin una cuota ni un puntual de ese
     banco con su importe y sin aviso del móvil que lo pague por otro lado (al menos 4 de cada 5; el resto, casos que el
     casado de la app no da por pagados, lo deja como la referencia). */
const nombresDelBanco=Object.fromEntries(POOL.map(([id,,,,n])=>[id,n]));
let cobrosLeidosVistos=0, inequivocosVistos=0, inequivocosSinCasar=0, diaBancoVistos=0;
function cobroLeidoJustificado(ex,s,mes,rd,observado,etiqueta){
  const c=cand.c, ym="2026-"+dd(mes)+"-", occ=vm.runInNewContext("occursIn",c), diaDe=vm.runInNewContext("dayIn",c), parece=(a,b)=>Math.abs(a-b)<=Math.max(0.5,0.021*Math.max(a,b));
  return s.accounts.map((acc,i)=>{
    const D=observado[i]||0;
    if(!c.accFixed(acc)||!c.llevaNetoDeBanco(s.accounts,acc)){ assert.equal(D,0,etiqueta+": "+acc.id+" no lleva recibos"); return 0; }
    const cargos=ex.txs.filter(t=>t.ent===acc.ent&&t.amount>0&&t.date.startsWith(ym)&&Number(t.date.slice(8,10))<=rd&&(t.status==="BOOK"||t.status==="PDNG"));
    const cand_=[], fijos=[], idsF=[], idsC=[];
    ex.estado.fixed.forEach(f=>{
      const dia=diaDe(f,mes,2026);
      if(f.account!==acc.ent||!occ(f,mes,2026)||(dia!=null&&dia<=rd)) return;
      const objetivo=typeof f.bankAmount==="number"?f.bankAmount:c.occAmountIn(f,mes,2026), nombres=nombresDelBanco[f.id]||[];
      if(!cargos.some(t=>nombres.includes(t.merchant)||parece(objetivo,t.amount))) return;
      const cents=Math.round(c.occAmountIn(f,mes,2026)*100);
      // Inequívoco solo si el cargo lleva el NOMBRE del recibo tal cual («TRANSF ALQUILER PISO» para «Alquiler piso»): un alias
      // del banco («AYTO RECAUDACION» para «Basuras») no lo puede saber nadie sin enlazarlo.
      const sinMarcas=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toUpperCase(), llano=sinMarcas;
      // Y un nombre de al menos cinco letras: con uno genérico («LUZ», «AGUA») la app pide confirmarlo a mano.
      const suyos=llano(f.name).length<5?[]:cargos.filter(t=>sinMarcas(t.merchant).includes(sinMarcas(f.name))), parecidos=cargos.filter(t=>parece(objetivo,t.amount));
      const otroRecibo=ex.estado.fixed.some(g=>g!==f&&g.account===acc.ent&&(parece(objetivo,typeof g.bankAmount==="number"?g.bankAmount:c.occAmountIn(g,mes,2026))||(nombresDelBanco[g.id]||[]).some(n=>nombres.includes(n))));
      const inequivoco=suyos.length===1&&parecidos.length===1&&suyos[0]===parecidos[0]&&Math.round(suyos[0].amount*100)===Math.round(objetivo*100)
        &&f.bankAmount===undefined&&!otroRecibo&&!ex.estado.debts.some(d=>d.account===acc.ent&&parece(objetivo,d.monthly))&&!ex.estado.oneoffs.some(o=>o.account===acc.ent&&parece(objetivo,o.amount))
        &&!ex.estado.expenses.some(x=>x.ent===acc.ent&&Math.round(x.amount*100)===Math.round(objetivo*100));
      (inequivoco?fijos:cand_).push(cents); (inequivoco?idsF:idsC).push(f.id);
    });
    // Primero con todos los inequívocos dentro; si no cabe, cualquier combinación: el casado de la app puede no
    // reconocer alguno (un cargo con otra fecha contable, uno ya visto el mes anterior). Esos se cuentan y tienen
    // que ser pocos; lo que no puede pasar nunca es una diferencia que el extracto no explique.
    const suma=(lista,k)=>lista.reduce((n,x,j)=>k&(1<<j)?n+x:n,0), base=fijos.reduce((n,x)=>n+x,0), todos=fijos.concat(cand_);
    let conFijos=false, cabe=false;
    for(let k=0;k<(1<<cand_.length)&&!conFijos;k++) conFijos=base+suma(cand_,k)===D;
    cabe=conFijos;
    for(let k=0;k<(1<<todos.length)&&!cabe;k++) cabe=suma(todos,k)===D;
    if(!conFijos) inequivocosSinCasar+=fijos.length;
    assert.ok(cabe,etiqueta+": "+acc.id+" se desvía "+D+" céntimos; desde el extracto, seguros "+JSON.stringify(fijos)+" ("+idsF+") y posibles "+JSON.stringify(cand_)+" ("+idsC+")");
    if(D) cobrosLeidosVistos++;
    inequivocosVistos+=fijos.length;
    return D;
  });
}
// Hasta el cierre de octubre; después, la sincronización de noviembre y el cierre siguiente.
function recorreAmplio({c,reloj},ex){
  const pasos={}, hasta=(mes,dia)=>ex.txs.filter(t=>t.date<="2026-"+mes+"-"+dd(dia)), contab=t=>t.status==="PDNG"?Object.assign({},t,{status:"BOOK"}):t;
  reloj.t=aLas(10,ex.d1);
  const estados={};
  let s=sincroniza(c,c.reconcileTR(clon(ex.estado)),hasta(10,ex.d1),ex.saldos[0]);
  pasos.sync=cifras(c,s,2026,10,ex.d1); estados.sync=s;
  s=sincroniza(c,s,hasta(10,ex.d1).map(contab),ex.saldos[0]);
  pasos.contabilizado=cifras(c,s,2026,10,ex.d1); estados.contabilizado=s;
  reloj.t=aLas(10,ex.d2);
  s=sincroniza(c,s,hasta(10,ex.d2).map(contab),ex.saldos[1]);
  pasos.otroDia=cifras(c,s,2026,10,ex.d2);
  const octubre=s;
  reloj.t=aLas(11,ex.dn);
  s=c.reconcileTR(clon(s));
  pasos.cierre=cifras(c,s,2026,11,ex.dn);
  s=sincroniza(c,s,hasta(11,ex.dn).filter(t=>t.date>="2026-10-24").map(contab),ex.saldos[2]);
  const noviembre=s, trasNoviembre=cifras(c,s,2026,11,ex.dn);
  reloj.t=aLas(12,1);
  const diciembre=c.reconcileTR(clon(s)).accounts.map(a=>a.value);
  return {pasos,octubre,noviembre,trasNoviembre,diciembre,estados};
}
// La excepción aceptada, medida: qué compras reimporta la 119 que ahora siguen marcadas.
const conRepetido=new Set(), gemelosNombre=new Set();
function compara(ex,etiqueta){
  const a=recorreAmplio(base,ex), b=recorreAmplio(cand,ex);
  /* Segunda excepción: referencias distintas (decisión del coordinador, 15/10/2026).
     La base fundía dos cargos identificados del mismo banco/día/importe/nombre. El saldo
     anclado incorpora los cargos extra; gastado, pintado, previsto y cierre no cambian.
     Se calcula desde el extracto, no desde la diferencia observada entre los dos motores.
     En la primera respuesta un BOOK cubre un PDNG; al contabilizar ambos IDs son cargos. */
  const cargosExtraPorReferencia=function(mes,dia,contabilizados,filas){
    const grupos=new Map(), extra={}, filasExtra=[];
    ex.txs.filter(t=>t.ext_id&&t.amount>0&&t.date.startsWith("2026-"+dd(mes)+"-")&&t.date<="2026-"+dd(mes)+"-"+dd(dia)).forEach(function(t){
      const k=JSON.stringify([t.ent,t.date,Math.round(t.amount*100),t.merchant||""]);
      if(!grupos.has(k))grupos.set(k,{ent:t.ent,clave:claveFila(t),cents:Math.round(t.amount*100),ids:new Set(),book:new Set(),pending:new Set()});
      const g=grupos.get(k);g.ids.add(t.ext_id);
      if(contabilizados||t.status==="BOOK")g.book.add(t.ext_id);
      else if(t.status==="PDNG")g.pending.add(t.ext_id);
    });
    grupos.forEach(function(g){
      // Solo son extra los cargos que la base aún no representaba: el alias sin ID
      // podía haber reservado ya dos ranuras. Un recibo descartado lo representaba el Plan.
      const filasBase=mes===10?a.octubre.expenses:a.noviembre.expenses;
      const yaRepresentados=filasBase.filter(e=>(e.source==="ob"||e.source==="ob-hist")&&claveFila(e)===g.clave).length;
      if(g.ids.size<2||!yaRepresentados)return;
      const ambas=[...g.pending].filter(id=>g.book.has(id)).length;
      const cubiertas=contabilizados?0:Math.min(g.book.size-ambas,g.pending.size-ambas);
      const n=g.ids.size-cubiertas;
      const nuevos=Math.max(0,n-yaRepresentados);
      extra[g.ent]=(extra[g.ent]||0)+nuevos*g.cents;
      for(let i=0;i<nuevos;i++)filasExtra.push(g.clave);
    });
    return filas?filasExtra:ex.estado.accounts.map(acc=>extra[acc.ent]||0);
  };
  /* Séptima excepción: el mismo comercio con otro nombre (i305, 18/12/2026). El aviso del móvil y el
     cargo del banco son la MISMA compra (el generador copia el aviso del cargo) y la candidata marca el
     cargo como posible repetido; la referencia lo contaba dos veces. Se declara así: la referencia con
     esas filas marcadas, y solo si el cargo casa con un aviso de su cuenta, importe al céntimo y ≤2 días. */
  const conGemelosNombre=function(estA,estB){
    if(!estB) return {estado:estA,n:0};
    const porId=new Map(estB.expenses.map(e=>[e.id,e])), banco=e=>e.source==="ob"||e.source==="ob-hist";
    const claves=estB.expenses.filter(function(e){
      const aviso=e.possibleDupOf&&banco(e)?porId.get(e.possibleDupOf):null;
      return aviso&&!banco(aviso)&&aviso.ent===e.ent&&Math.round(aviso.amount*100)===Math.round(e.amount*100)&&Math.abs(cand.c.dateMs(aviso.date)-cand.c.dateMs(e.date))<=2*864e5+12*36e5;
    }).map(claveFila);
    let n=0;
    const expenses=estA.expenses.map(function(e){
      const i=banco(e)&&!e.possibleDup?claves.indexOf(claveFila(e)):-1;
      if(i<0) return e;
      claves.splice(i,1); n++;
      return Object.assign({},e,{possibleDup:true,_gemeloNombre:true});
    });
    // Solo las filas nuevas marcadas, para medir lo que mueven en el saldo anclado de su cuenta.
    const soloNuevas=Object.assign({},estA,{expenses:expenses.map(e=>e._gemeloNombre?e:Object.assign({},e,{possibleDup:false}))});
    /* Octava excepción: la cuota sin enlazar (bug 3, 21/12/2026). La candidata ya no cuenta como gastado
       el cargo que ES la cuota de una deuda aunque aún no lleve su marca (`repCuotasSinEnlazar`, la misma
       regla que la enlaza): el Plan ya la contaba en Deudas. Solo mueve el presupuesto; se declara con esas
       filas en «Deudas» en la referencia. */
    const cuotas=[]; cand.c.repCuotasSinEnlazar(estB).forEach((d,e)=>cuotas.push([claveFila(e),d]));
    let nCuota=0;
    const conCuotas=expenses.map(function(e){
      const i=!e.debtId?cuotas.findIndex(q=>q[0]===claveFila(e)):-1;
      if(i<0) return e;
      const d=cuotas.splice(i,1)[0][1]; nCuota++;
      return Object.assign({},e,{debtId:d,category:"deudas"});
    });
    return {estado:n||nCuota?Object.assign({},estA,{expenses:conCuotas}):estA,soloNuevas,n,nCuota};
  };
  const comparaSaldo=function(actual,antes,extra,nombre,estado,mes,estadoB,dia){
    if(estado){
      const g=conGemelosNombre(estado,estadoB), r=menosRepetidos(antes,estado,mes); antes=r.paso; if(r.menos.some(Boolean)) conRepetido.add(etiqueta);
      /* La candidata no cuenta esa fila: el presupuesto es el de la referencia con ella marcada, y el saldo
         anclado de la cuenta diaria baja lo que ella pesaba (como en la quinta excepción). Pintado y previsto, iguales. */
      if(g.n){
        gemelosNombre.add(etiqueta); base.reloj.t=aLas(mes,dia);
        const baseG=menosRepetidos({pintado:[],previsto:[],base:antes.base},g.soloNuevas,mes).paso.base;
        antes=Object.assign({},antes,{presupuesto:cifras(base.c,g.estado,2026,mes,dia).presupuesto,base:baseG});
      }
      else if(g.nCuota){ base.reloj.t=aLas(mes,dia); antes=Object.assign({},antes,{presupuesto:cifras(base.c,g.estado,2026,mes,dia).presupuesto}); }
      if(estadoB) antes=pasoSinRecibos(antes,sinRecibosPagados(ex,g.estado,estadoB,mes,dia,{extracto:true,contabilizados:nombre!=="sync"},"familia 2, octubre",etiqueta+": "+nombre),mes,dia);
    }
    const {base:baseB,...restoB}=actual,{base:baseA,...restoA}=antes;
    assert.deepEqual(restoB,restoA,etiqueta+": "+nombre+", gastado/pintado/previsto sin cambios");
    assert.deepEqual(baseB.map(x=>Math.round(x*100)),baseA.map((x,i)=>Math.round(x*100)+(extra[i]||0)),etiqueta+": "+nombre+", base al céntimo más cargos extra por referencia");
  };
  comparaSaldo(b.pasos.sync,a.pasos.sync,cargosExtraPorReferencia(10,ex.d1,false),"sync",a.estados.sync,10,b.estados.sync,ex.d1);
  comparaSaldo(b.pasos.contabilizado,a.pasos.contabilizado,cargosExtraPorReferencia(10,ex.d1,true),"contabilizado",a.estados.contabilizado,10,b.estados.contabilizado,ex.d1);
  comparaSaldo(b.pasos.otroDia,a.pasos.otroDia,cargosExtraPorReferencia(10,ex.d2,true),"otro día",a.octubre,10,b.octubre,ex.d2);
  // Al cerrar, primero la quinta excepción (el redondeo de los posibles repetidos, `menosRepetidos`) y sobre lo que
  // queda la cuarta (`cobroLeidoJustificado`): lo cobrado antes de su día que ya traía la lectura.
  const cierreA0=menosRepetidos(a.pasos.cierre,a.octubre,10,true).paso, gOct=conGemelosNombre(a.octubre,b.octubre);
  // Séptima excepción al cerrar: como la quinta, la cuenta diaria sin el redondeo de esa fila.
  const cierreA=gOct.n?menosRepetidos(cierreA0,gOct.soloNuevas,10,true).paso:cierreA0;
  /* Sexta excepción: el día que cobra el banco (dia-cobro-real, fallo real 08/12/2026). Con la cuota de
     octubre vinculada a la deuda y cobrada a más de dos días del escrito, noviembre la espera el día del
     banco (`debtDiaBanco`), no el escrito. Si `dn` queda entre los dos, la cuota ya cuenta (o aún no) en
     las cifras de su banco: esa diferencia, y solo esa, se declara. Se calcula desde la deuda y su día. */
  const diaBanco=function(estado){
    const q=estado.accounts.map(()=>0), pin=q.slice(), prev=q.slice(), carga=cand.c.insumosSaldoGasto(estado).paidNetByBank.cuentaDe;
    (estado.debts||[]).forEach(function(d){
      const r=cand.c.debtDiaBanco(estado,d,2026,11); if(!r) return;
      const antes=d.day<=ex.dn, ahora=r.dia<=ex.dn; if(antes===ahora) return;
      diaBancoVistos++;
      // `hoy` cambia en todas las cuentas del banco; el pintado, solo en la que carga su neto
      // (`cuentaDelNetoDeBanco`). En las demás lo absorbe el previsto (pintado + cerrado − hoy).
      estado.accounts.forEach(function(acc,i){
        if(acc.ent!==d.account) return;
        const v=(ahora?-1:1)*Math.round(d.monthly*100); q[i]+=v;
        if(carga[acc.ent]===(acc.id!=null?acc.id:acc)) pin[i]+=v; else prev[i]-=v;
      });
    });
    return {q,pin,prev};
  };
  const diaNov=diaBanco(b.octubre), mas=(v,c)=>v.map((x,i)=>+(x+c[i]/100).toFixed(2));
  const cobrosOct=cobroLeidoJustificado(ex,b.octubre,10,ex.d2,b.pasos.cierre.base.map((x,i)=>Math.round(x*100)-Math.round(cierreA.base[i]*100)),etiqueta+": cierre de octubre");
  {
    const sube=v=>v.map((x,i)=>+(x+cobrosOct[i]/100).toFixed(2)), {base:baseA,...restoA}=cierreA;
    const esperado=Object.assign({},restoA,{base:baseA,pintado:mas(sube(restoA.pintado),diaNov.pin),previsto:mas(sube(restoA.previsto),diaNov.prev)});
    // La séptima excepción sigue al cerrar: el presupuesto es el de la referencia cerrada con esas filas marcadas.
    // Y la décima: sin las apuntadas a mano que son su recibo (ya comprobadas una a una en «otro día»).
    base.reloj.t=cand.reloj.t=aLas(11,ex.dn);
    const mano=new Set([...b.octubre.expenses].filter(e=>e.source==="manual"&&cand.c.reciboSinMarca(e,b.octubre)).map(e=>e.id));
    if(gOct.n||gOct.nCuota||mano.size) esperado.presupuesto=cifras(base.c,base.c.reconcileTR(clon(Object.assign({},gOct.estado,{expenses:gOct.estado.expenses.filter(e=>!mano.has(e.id))}))),2026,11,ex.dn).presupuesto;
    comparaSaldo(b.pasos.cierre,esperado,cobrosOct,"cierre");
  }
  const extrasOctubre=cargosExtraPorReferencia(10,ex.d2,true,true);
  const clavesOctubre=a.octubre.expenses.map(claveFila);
  assert.equal(JSON.stringify(b.octubre.expenses.filter(e=>!e.reciboId).map(claveFila).sort()),JSON.stringify(clavesOctubre.concat(extrasOctubre.filter(k=>clavesOctubre.includes(k))).sort()),etiqueta+": sin marca solo se añaden las referencias distintas declaradas");
  const marcadas=new Set(b.noviembre.expenses.filter(e=>e.reciboId).map(claveFila)), sinMarca=new Set(b.noviembre.expenses.filter(e=>!e.reciboId).map(claveFila));
  const reimportadas=a.noviembre.expenses.filter(e=>!sinMarca.has(claveFila(e)));
  assert.ok(reimportadas.every(e=>marcadas.has(claveFila(e))),etiqueta+": lo único que la 119 tiene de más son cargos que aquí siguen marcados");
  const extrasNoviembre=extrasOctubre.concat(cargosExtraPorReferencia(11,ex.dn,true,true)).filter(k=>a.noviembre.expenses.some(e=>claveFila(e)===k&&reimportadas.indexOf(e)<0));
  assert.equal(b.noviembre.expenses.filter(e=>!e.reciboId).length,a.noviembre.expenses.length-reimportadas.length+extrasNoviembre.length,etiqueta+": las únicas filas extra tienen referencias distintas del extracto");
  // El saldo, idéntico. El presupuesto, el de la 119 sin esas compras que antes eran un recibo.
  const {presupuesto:pa,...saldoA}=a.trasNoviembre, {presupuesto:pb,...saldoB}=b.trasNoviembre;
  // Tras leer noviembre el saldo ya es el del banco (sin la cuota, que no ha salido): la cuota que la sexta
  // excepción da por cobrada (o no) mueve el previsto y, en la cuenta que carga el neto, el saldo guardado.
  comparaSaldo(saldoB,Object.assign({},saldoA,{previsto:saldoA.previsto.map((x,i)=>+(x-diaNov.q[i]/100).toFixed(2))}),cargosExtraPorReferencia(11,ex.dn,true).map((x,i)=>x-diaNov.pin[i]),"saldo tras sincronizar en noviembre",a.noviembre,11);
  const ruNov=menosRepetidos({pintado:[],previsto:[],base:a.diciembre},a.noviembre,11,true).paso.base;
  const cobrosNov=cobroLeidoJustificado(ex,b.noviembre,11,ex.dn,b.diciembre.map((x,i)=>Math.round(x*100)-Math.round(ruNov[i]*100)+diaNov.pin[i]),etiqueta+": cierre de noviembre");
  // Y al cerrar noviembre la cuenta que carga el neto arrastra esa misma diferencia del saldo guardado.
  assert.deepEqual(b.diciembre.map(x=>Math.round(x*100)),ruNov.map((x,i)=>Math.round(x*100)+cobrosNov[i]-diaNov.pin[i]),etiqueta+": cierre de noviembre");
  base.reloj.t=aLas(11,ex.dn);
  const sinEllas=Object.assign({},a.noviembre,{expenses:a.noviembre.expenses.filter(e=>reimportadas.indexOf(e)<0)});
  // Y sin los recibos de octubre que entran ahora por primera vez y el Plan da por pagados en octubre (novena excepción).
  const pagados=sinRecibosPagados(ex,conGemelosNombre(sinEllas,b.noviembre).estado,b.noviembre,11,ex.dn,{extracto:true,contabilizados:true},"familia 2, noviembre",etiqueta+": noviembre");
  assert.deepEqual(pb,cifras(base.c,pagados.estado,2026,11,ex.dn).presupuesto,etiqueta+": presupuesto tras sincronizar en noviembre");
  // Lo que la séptima excepción quita no es «menos gastado» de la 119: era la misma compra dos veces.
  const paG=cifras(base.c,pagados.quita(conGemelosNombre(a.noviembre,b.noviembre).estado),2026,11,ex.dn).presupuesto;
  return {reimportadas:reimportadas.length,menos:+(paG.spent-pb.spent).toFixed(2),marcadas:b.octubre.expenses.filter(e=>e.reciboId).length,a,b};
}

const AMPLIOS=300;
test("segunda familia: deudas, puntuales, no mensuales, redondeo, «Mi ciclo» y sync al cruzar de mes", ()=>{
  let conMarca=0, conReimporte=0, conDeuda=0, conRedondeoSimulado=0;
  for(let k=1;k<=AMPLIOS;k++){
    const ex=extractoAmplio(7000+k*13), r=compara(ex,"amplio #"+k);
    if(k===1){
      assert.equal(r.a.pasos.sync.presupuesto.spent,281.96,"la referencia de octubre excluye los 51,40 de noviembre");
      assert.equal(r.b.pasos.sync.presupuesto.spent,281.96,"la candidata conserva el oráculo mensual de Madrid");
    }
    extractos++;
    if(r.marcadas) conMarca++;
    if(r.reimportadas){ conReimporte++; assert.ok(r.menos>=0,"amplio #"+k+": nunca más gastado que en la 119"); }
    else assert.equal(r.menos,0,"amplio #"+k);
    if(r.b.octubre.expenses.some(e=>e.debtId)) conDeuda++;
    const diaria=r.b.octubre.accounts.find(x=>x.spendFrom);
    if(diaria.roundup&&r.b.octubre.expenses.some(e=>e.reciboId&&e.ent===diaria.ent&&e.source==="ob")&&!r.a.octubre.expenses.some(e=>e.source==="ob"&&e.ent===diaria.ent)) conRedondeoSimulado++;
  }
  // El generador no está ciego: cada caso que se quería cubrir ha salido de verdad.
  assert.ok(decima>=3,"recibos también apuntados a mano (décima excepción): "+decima);
  assert.ok(conMarca>AMPLIOS*0.8,"filas marcadas en "+conMarca);
  assert.ok(conReimporte>=3,"extractos con la excepción del cruce de mes: "+conReimporte);
  assert.ok(conDeuda>=30,"extractos con una cuota de deuda en Gastos: "+conDeuda);
  assert.ok(conRepetido.size>=30,"extractos con un posible repetido en la cuenta diaria: "+conRepetido.size);
  assert.ok(gemelosNombre.size>=10,"extractos con el mismo comercio con otro nombre (séptima excepción): "+gemelosNombre.size);
  assert.ok(diaBancoVistos>=2,"extractos donde noviembre espera la cuota el día del banco (sexta excepción): "+diaBancoVistos);
  assert.ok(conRedondeoSimulado>=5,"extractos donde el cierre estima el redondeo y hay cargos de recibo: "+conRedondeoSimulado);
  assert.ok(cobrosLeidosVistos>=5&&inequivocosVistos>=5,"cierres con un recibo cobrado antes de su día y ya leído (cuarta excepción): "+cobrosLeidosVistos+", inequívocos: "+inequivocosVistos);
  console.log("cuarta excepción: "+cobrosLeidosVistos+" cierres con diferencia, "+inequivocosVistos+" recibos inequívocos, "+inequivocosSinCasar+" sin casar");
  assert.ok(inequivocosSinCasar*5<=inequivocosVistos,"la app reconoce al menos 4 de cada 5 inequívocos: "+inequivocosSinCasar+" de "+inequivocosVistos+" sin casar");
});

test("la excepción, con nombre y apellidos: el seguro anual cobrado a fin de mes ya no se cuenta como compra al mes siguiente", ()=>{
  for(const [caso,plan,cargo] of [
    ["recibo anual",{fixed:[{id:"hog",name:"Seguro hogar",amount:220,day:28,account:"bbva",freq:"año",months:[10]}]},{amount:220.5,merchant:"SEGUROS OCASO HOGAR",date:"2026-10-27"}],
    ["recibo trimestral",{fixed:[{id:"bas",name:"Basuras",amount:48,day:29,account:"bbva",freq:"trimestral"}]},{amount:48,merchant:"AYUNTAMIENTO TASA BASURAS",date:"2026-10-29"}],
    ["puntual",{oneoffs:[{id:"od",name:"Dentista",amount:120,year:2026,month:10,day:29,account:"bbva"}]},{amount:119.6,merchant:"DENTISTA",date:"2026-10-29"}],
  ]){
    const ex={estado:Object.assign({accounts:[{id:"a",ent:"bbva",role:"ambos",spendFrom:true,value:3000}],settings:{budgetCycle:true},fixed:[],debts:[],oneoffs:[],flows:[],expenses:[],bankTx:[],deleted:[],budget:800,investments:[],assets:[],aportaciones:[],trAnchor:"2026-10"},plan),
      txs:[Object.assign({ext_id:"x1",ent:"bbva",status:"BOOK",card:false},cargo),{ext_id:"nom",ent:"bbva",date:"2026-10-10",amount:-1800,merchant:"NOMINA ACME SL",status:"BOOK",card:false}],
      d1:31,d2:31,dn:2,saldos:[{bbva:2500},{bbva:2500},{bbva:2400}]};
    const r=compara(ex,caso);
    assert.equal(r.reimportadas,1,caso+": la 119 lo volvía a meter en noviembre");
    assert.equal(r.a.trasNoviembre.presupuesto.spent,cargo.amount,caso+": y lo contaba como una compra del ciclo");
    assert.equal(r.b.trasNoviembre.presupuesto.spent,0,caso+": ahora sigue siendo el cargo de su recibo");
    assert.equal(r.b.noviembre.expenses.filter(e=>e.reciboId).length,1,caso);
    extractos++;
  }
});

test("la excepción, segunda forma: subir el importe de un recibo y volver a sincronizar no convierte su cargo en una compra", ()=>{
  const txs=[{ext_id:"x1",ent:"bbva",date:"2026-10-05",amount:62.4,merchant:"ENDESA ENERGIA XXI",status:"BOOK",card:false},{ext_id:"x2",ent:"bbva",date:"2026-10-07",amount:40,merchant:"CARREFOUR",status:"BOOK",card:true}];
  for(const rol of ["diario","ambos"]){
    const tras=function({c,reloj}){
      reloj.t=aLas(10,12);
      const s0={accounts:[{id:"a",ent:"bbva",role:rol,spendFrom:true,value:500}],settings:{},fixed:[{id:"luz",name:"Luz Endesa",amount:62.4,freq:"mes",day:5,account:"bbva"}],debts:[],oneoffs:[],flows:[],bankTx:[],deleted:[],budget:800,investments:[],assets:[],aportaciones:[],trAnchor:"2026-10",expenses:[]};
      const primera=sincroniza(c,s0,txs,{bbva:397.6});
      const subido=Object.assign({},primera,{fixed:primera.fixed.map(f=>Object.assign({},f,{amount:80}))});
      return [cifras(c,primera,2026,10,12),cifras(c,sincroniza(c,subido,txs,{bbva:397.6}),2026,10,12)];
    };
    const [a1,a2]=tras(base), [b1,b2]=tras(cand);
    assert.deepEqual(b1,a1,rol+": la primera sincronización, idéntica");
    assert.equal(a2.presupuesto.spent,102.4,rol+": la 119 metía el cargo viejo como compra");
    assert.equal(b2.presupuesto.spent,40,rol+": ahora el gastado no cambia por editar el recibo");
    assert.deepEqual([b2.pintado,b2.previsto],[a2.pintado,a2.previsto],rol+": y el saldo es el mismo, el del banco");
    assert.equal(b2.pintado[0],397.6);
  }
});

test("un cargo que solo casa con una deuda no se marca como recibo: entra como su cuota, igual que antes", ()=>{
  const ex={estado:{accounts:[{id:"a",ent:"bbva",role:"ambos",spendFrom:true,value:3000}],settings:{},fixed:[{id:"gim","name":"Gimnasio",amount:34.9,freq:"mes",day:3,account:"bbva"}],
      debts:[{id:"dc",name:"Prestamo coche",monthly:189.5,account:"bbva",day:5,value:5000}],oneoffs:[],flows:[],expenses:[],bankTx:[],deleted:[],budget:800,investments:[],assets:[],aportaciones:[],trAnchor:"2026-10"},
    txs:[{ext_id:"x1",ent:"bbva",date:"2026-10-05",amount:189.5,merchant:"PRESTAMO COCHE FINANC",status:"BOOK",card:false},{ext_id:"x2",ent:"bbva",date:"2026-10-03",amount:34.9,merchant:"GIMNASIO FITUP",status:"BOOK",card:false}],
    d1:12,d2:12,dn:2,saldos:[{bbva:2775.6},{bbva:2775.6},{bbva:2775.6}]};
  const r=compara(ex,"deuda");
  assert.equal(JSON.stringify(r.b.octubre.expenses.map(e=>[e.merchant,e.debtId||null,e.reciboId||null])),JSON.stringify([["PRESTAMO COCHE FINANC","dc",null],["GIMNASIO FITUP",null,"gim"]]));
  extractos++;
});

test("el cierre estima el redondeo igual con el cargo de un recibo en la lista que sin él", ()=>{
  // El banco de gasto diario solo trae el recibo; las compras con tarjeta están apuntadas a mano.
  // La 119 no tenía ninguna fila del banco y al cerrar restaba el redondeo estimado.
  const ex={estado:{accounts:[{id:"a",ent:"bbva",role:"diario",spendFrom:true,value:800,roundup:1}],settings:{},fixed:[{id:"hog",name:"Seguro hogar",amount:220,day:23,account:"bbva",freq:"año",months:[10]}],
      debts:[],oneoffs:[],flows:[],bankTx:[],deleted:[],budget:1200,investments:[],assets:[],aportaciones:[],trAnchor:"2026-10",
      expenses:[{id:"m1",date:"2026-10-03T12:00:00.000Z",merchant:"Mercado",amount:18.2,category:"super",source:"manual",ent:"bbva"}]},
    txs:[{ext_id:"x5",ent:"bbva",date:"2026-10-22",amount:220,merchant:"OCASO SEGURO",status:"BOOK",card:true}],d1:28,d2:28,dn:2,saldos:[{bbva:1777.52},{bbva:1777.52},{bbva:1700}]};
  const a=recorreAmplio(base,ex), b=recorreAmplio(cand,ex);
  assert.equal(b.octubre.expenses.filter(e=>e.reciboId).length,1);
  assert.deepEqual(b.pasos.cierre,a.pasos.cierre);
  // La base anclada lleva el saldo del banco más la compra a mano y su redondeo (1777,52 + 18,20
  // + 0,80); el cierre resta esos dos y vuelve al saldo del banco. El cargo de 220 no redondea.
  assert.equal(b.pasos.contabilizado.base[0],1796.52);
  assert.equal(b.pasos.cierre.base[0],1777.52);
  extractos++;
});

// ───── Las dos entregas juntas: el cargo de un recibo y los apuntes iguales del mismo día.
test("dos cargos iguales del mismo día que casan con un recibo: entran los dos marcados, el segundo con su ordinal, y nada cuenta", ()=>{
  for(const rol of ["ambos","diario"]){
    const igual={ext_id:null,ent:"bbva",date:"2026-10-05",amount:10.99,merchant:"SPOTIFY AB",status:"BOOK",card:true};
    const ex={estado:{accounts:[{id:"a",ent:"bbva",role:rol,spendFrom:true,value:3000}],settings:{},fixed:[{id:"spo",name:"Spotify",amount:10.99,freq:"mes",day:5,account:"bbva"}],
        debts:[],oneoffs:[],flows:[],expenses:[],bankTx:[],deleted:[],budget:800,investments:[],assets:[],aportaciones:[],trAnchor:"2026-10"},
      // Dos iguales del recibo y, aparte, dos compras iguales sin id que no son de ningún recibo.
      txs:[igual,Object.assign({},igual),{ext_id:null,ent:"bbva",date:"2026-10-06",amount:5,merchant:"BIZUM A PEPE",status:"BOOK",card:false},{ext_id:null,ent:"bbva",date:"2026-10-06",amount:5,merchant:"BIZUM A PEPE",status:"BOOK",card:false}],
      d1:12,d2:12,dn:2,saldos:[{bbva:2968.02},{bbva:2968.02},{bbva:2968.02}]};
    const r=compara(ex,"iguales "+rol);
    const filas=r.b.octubre.expenses.map(e=>[e.merchant,e.reciboId||null,e.obOrd||1,cand.c.expenseSourceForCloud(e)]).sort();
    assert.deepEqual(filas,[["BIZUM A PEPE",null,1,"ob:bbva#accbbva"],["BIZUM A PEPE",null,2,"ob:bbva#accbbva#n2"],["SPOTIFY AB","spo",1,"ob:bbva~recibo.spo#accbbva"],["SPOTIFY AB","spo",2,"ob:bbva~recibo.spo#accbbva#n2"]]);
    assert.equal(r.b.pasos.sync.presupuesto.spent,10,"cuentan los dos bizums; los dos cargos del recibo, ninguno");
    assert.equal(r.a.octubre.expenses.length,2,"antes de esta entrega solo entraban los bizums");
    // La fila con `~recibo.<id>#n2` da la vuelta por la nube sin perder nada y no se vuelve a importar.
    const vuelta=r.b.octubre.expenses.map(e=>Object.assign(cand.c.expenseFromRow({id:e.id,fecha:e.date,importe:e.amount,comercio:e.merchant,cat:e.category,source:cand.c.expenseSourceForCloud(e),ob_name:e.obName}),{extId:e.extId}));
    assert.deepEqual(vuelta.map(e=>[e.merchant,e.reciboId||null,e.obOrd||1,e.ent]).sort(),filas.map(f=>[f[0],f[1],f[2],"bbva"]));
    cand.reloj.t=aLas(10,12);
    const otra=sincroniza(cand.c,Object.assign({},r.b.octubre,{expenses:vuelta}),ex.txs,ex.saldos[0]);
    assert.equal(otra.expenses.length,4,"volver a sincronizar no repite ninguna");
    assert.deepEqual(cifras(cand.c,otra,2026,10,12).presupuesto,r.b.pasos.otroDia.presupuesto);
    // Y si el banco trae un tercero igual, entra como la ranura 3, también marcado.
    const tres=sincroniza(cand.c,otra,ex.txs.concat([Object.assign({},igual)]),ex.saldos[0]);
    assert.deepEqual(tres.expenses.filter(e=>e.reciboId).map(e=>e.obOrd||1).sort(),[1,2,3]);
    assert.equal(cifras(cand.c,tres,2026,10,12).presupuesto.spent,10);
    extractos++;
  }
});

test("una sola cifra de gastado: la devolución de una compra la baja, un Bizum no, y el margen es el de siempre", ()=>{
  // Decisión del dueño (21/12/2026). Con 100 € de compras, 20 € que
  // devuelve la tienda y un Bizum de 30 €, Gastos decía 100 € y ahora 80 €. El límite se compara con lo mismo (50 €).
  const fila=(id,amount,category,merchant)=>({id,date:"2026-10-07T12:00:00.000Z",amount,category,merchant,source:"manual",ent:"bbva"});
  const s={accounts:[{id:"a",ent:"bbva",role:"ambos",spendFrom:true,value:500}],settings:{},fixed:[],debts:[],oneoffs:[],flows:[],bankTx:[],deleted:[],budget:800,investments:[],assets:[],aportaciones:[],trAnchor:"2026-10",
    expenses:[fila("c",100,"super","MERCADONA"),fila("d",-20,"super","MERCADONA"),fila("b",-30,"bizum","Pepe")]};
  const [a,b]=[base,cand].map(({c,reloj})=>{ reloj.t=aLas(10,12); return {gastos:c.monthBudgetStats(clon(s)),inicio:c.dashboardBudgetStats(clon(s))}; });
  assert.deepEqual([a.gastos.shown,b.gastos.shown,b.gastos.gastado],[100,80,80]);
  assert.deepEqual([b.gastos.spent,b.gastos.otrosIngresos],[100,30]);
  for(const k of ["spent","income","budget"]) assert.equal(b.gastos[k],a.gastos[k],k);
  assert.deepEqual([b.inicio.against,b.inicio.remaining],[50,750],"el margen de Inicio sigue siendo gasto menos todo lo que entra sin la nómina (26/10/2026)");
});

test("el generador ha recorrido los extractos previstos", ()=>{
  console.log("novena excepción: "+JSON.stringify(novena));
  assert.ok(novena.filas>=100&&novena.presupuestos>=90&&novena.sueltos>=90,"novena excepción: cargos fuera de Gastos, presupuestos que mueve y vueltas atrás completas");
  assert.ok(novena.porCaso["familia 1"]>=90&&novena.porCaso["histórico"]>=5&&novena.porCaso["familia 2, noviembre"]>=4,"y en los tres casos: "+JSON.stringify(novena.porCaso));
  // El contabilizado sin id que viene a la vez que su pendiente (`tapa`): estas tres lecturas y ninguna más.
  assert.deepEqual(novena.tapados,[
    "rol todo, 1 banco(s), nombres de banco, distintos #0, sync: debería ser 2026-10-10|51.75|NATURGY|caixabank paga gas",
    "rol todo, 1 banco(s), nombres de banco, distintos #8, sync: debería ser 2026-10-10|51.75|NATURGY|caixabank paga gas",
    "rol diario, 1 banco(s), nombres de banco, distintos #0, sync: 2026-10-09|71.76|ENDESA ENERGIA XXI|caixabank paga luz y no debería",
  ]);
  assert.ok(desgloses>extractos,"el desglose de lo gastado se comprueba en cada extracto: "+desgloses);
  assert.equal(extractos,ROLES.length*2*2*3*SEMILLAS+ROLES.length*SEMILLAS+AMPLIOS+3+1+1+2);
});
