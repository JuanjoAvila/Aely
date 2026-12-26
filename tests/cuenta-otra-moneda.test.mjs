// Fallo 13 del cuadre de bancos (26/12/2026): una compra desde una cuenta en libras, yenes o dólares
// se contaba con la cifra del banco tal cual (80 £ = 80 €). Tiene que entrar en euros, una sola vez
// aunque el cambio se mueva, y sin cambio conocido no se inventa: «—» y por qué.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
const root=new URL('../',import.meta.url),read=f=>fs.readFileSync(new URL(f,root),'utf8');
const js=JSON.parse(read('src/build-order.json')).map(f=>read('src/modules/'+f)).join('\n');
const c=loadPureLogic(read('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js));
const AHORA=Date.parse('2026-11-14T18:00:00Z');
c.Date=class extends Date{constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}};
const clone=v=>JSON.parse(JSON.stringify(v));
let checks=0;const fallos=[];
function check(name,fn){checks++;try{fn();console.log('PASS '+name);}catch(e){fallos.push(name);console.log('FAIL '+name+' :: '+String(e.message).split('\n').slice(0,3).join(' '));}}

const FX={GBP:1.15,USD:0.85,JPY:0.006};
const estado=x=>Object.assign({accounts:[{id:'a',ent:'revolut',name:'Revolut',role:'diario',value:500,spendFrom:true}],fixed:[],debts:[],oneoffs:[],
  expenses:[],bankTx:[],deleted:[],gemelos:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:1000,flows:[],fxRates:FX,
  settings:{budgetCycle:false,expenseBanks:['revolut'],gTotalMode:'net',lang:'es'}},x);
const mv=(id,amount,x)=>Object.assign({ext_id:id,date:'2026-11-12',amount,merchant:'BOOKSHOP MAPLE',note:'',card:true,status:'BOOK'},x);
const cuenta=(cur,txs,x)=>Object.assign({uid:'u-'+cur,iban:'ES00'+cur,currency:cur,ok:true,balanceOk:true,balances:[{type:'CLBD',amount:500,currency:cur}],transactions:txs,count:txs.length},x);
const banco=(...accs)=>[{aspsp:'Revolut',ok:true,accountPhases:1,syncFrom:'2026-11-01',accounts:accs}];
// Lo que hace la app al recibir el extracto, y otra vez tal cual sale del almacén.
function lee(s,links){
  const txs=c.flattenBankTx(clone(links),s.bankTx,s), add=c.importObExpenses(s,txs,links);
  return clone(Object.assign({},s,{bankTx:txs,expenses:c.enrichNotesFromBankTx((add||[]).concat(s.expenses),txs)}));
}
const gastos=s=>s.expenses.map(e=>e.amount), total=s=>c.dashboardBudgetStats(s).gastado;
const una=(cur,n,x,st)=>lee(estado(st),banco(cuenta(cur,[mv('t1',n)],x)));

check('80 libras son 92 €, 6.000 yenes son 36 € y 50 dólares son 42,50 €',()=>{
  [['GBP',80,92],['JPY',6000,36],['USD',50,42.5]].forEach(([cur,n,eur])=>{
    const s=una(cur,n);
    assert.deepEqual(gastos(s),[eur],cur); assert.equal(total(s),eur,cur+' en Inicio');
    assert.equal(s.expenses[0].origAmount,n); assert.equal(s.expenses[0].origCur,cur);
  });
});
check('la moneda en minúsculas, o dicha solo por el saldo',()=>{
  assert.deepEqual(gastos(una('gbp',80)),[92]);
  assert.deepEqual(gastos(una('GBP',80,{currency:null})),[92]);
});
check('un ingreso en libras también entra en euros',()=>{
  const s=una('GBP',-80); assert.deepEqual(gastos(s),[-92]); assert.equal(s.expenses[0].origAmount,80);
});
check('otra lectura con otro cambio no lo mueve ni lo repite',()=>{
  let s=una('GBP',80); s.fxRates={GBP:1.3};
  const l=banco(cuenta('GBP',[mv('t1',80)]));
  s=lee(s,l); s=lee(s,l); assert.deepEqual(gastos(s),[92]);
  s.bankTx=[]; s=lee(s,l); assert.deepEqual(gastos(s),[92],'sin extracto guardado, manda la fila');
});
check('pendiente que se contabiliza con otro id y otro cambio: un solo gasto',()=>{
  let s=lee(estado(),banco(cuenta('GBP',[mv('p1',80,{status:'PDNG'})])));
  assert.deepEqual(gastos(s),[92]); s.fxRates={GBP:1.3};
  const txs=c.flattenBankTx(banco(cuenta('GBP',[mv('b1',80)])),s.bankTx,s);
  assert.deepEqual(Array.from(txs,x=>x.amount),[92]);
});
check('sin cambio conocido no entra ningún importe, se dice cuál falta, y entra al conocerse',()=>{
  let s=una('GBP',80,null,{fxRates:{}});
  assert.deepEqual(gastos(s),[]); assert.equal(total(s),0);
  assert.deepEqual([s.bankTx[0].amount,s.bankTx[0].origAmount,s.bankTx[0].origCur],[0,80,'GBP']);
  const visto=[],antes=c.React.createElement;
  c.React.createElement=function(tipo,p,...h){ if(typeof tipo==='function') return tipo(p||{}); visto.push(...h.flat().filter(x=>typeof x==='string')); return null; };
  try{ c.ComprasSinCambio({state:s}); }finally{ c.React.createElement=antes; }
  assert.ok(visto.includes('BOOKSHOP MAPLE · 80,00 GBP · —'),JSON.stringify(visto));
  assert.ok(visto.some(x=>x.includes('faltan tipos de cambio')),'y el motivo');
  s.fxRates=FX; s=lee(s,banco(cuenta('GBP',[mv('t1',80)]))); assert.deepEqual(gastos(s),[92]);
});
check('sin cambio y con el banco leído a medias tampoco se pierde',()=>{
  const corto=t=>banco(cuenta('GBP',t,{truncated:true,readReason:'bank_cut'}));
  let s=lee(estado({fxRates:{}}),corto([mv('t1',80),mv('t2',10,{merchant:'CAFE'})]));
  assert.deepEqual(s.bankTx.map(x=>x.origAmount).sort(),[10,80]);
  s.fxRates=FX; s=lee(s,corto([])); assert.deepEqual(gastos(s).sort(),[11.5,92]);
});
check('un día sin moneda ni saldo no la convierte en euros',()=>{
  const s=lee(una('GBP',80),banco(cuenta('GBP',[mv('t1',80),mv('t2',10,{merchant:'CAFE'})],{currency:null,balances:[]})));
  assert.deepEqual(gastos(s).sort(),[11.5,92]);
});
check('el aviso del móvil ya en euros manda: el banco no lo apunta con otro importe',()=>{
  const s=una('GBP',80,null,{expenses:[{id:'w1',date:'2026-11-12T11:00:00.000Z',merchant:'BOOKSHOP MAPLE',amount:91.4,origAmount:80,origCur:'GBP',category:'otros',source:'wallet',ent:'revolut'}]});
  assert.equal(s.bankTx[0].amount,91.4);
  assert.deepEqual(s.expenses.filter(e=>!e.possibleDup).map(e=>e.amount),[91.4]);
});

/* ---- Controles: lo que ya salía bien sigue igual ---- */
check('control: cuenta en euros, moneda desconocida, XXX o varias monedas, idéntico a no convertir',()=>{
  [['EUR'],['XXX'],[null,{balances:[]}],[null,{balances:[{amount:1,currency:'GBP'},{amount:1,currency:'USD'}]}]].forEach(([cur,x])=>{
    const l=banco(cuenta(cur,[mv('t1',80),mv('t2',-5)],x)), s=estado();
    assert.equal(JSON.stringify(c.flattenBankTx(clone(l),[],s)),JSON.stringify(c.flattenBankTx(clone(l),[])));
    const g=lee(s,l); assert.deepEqual(gastos(g).sort(),[-5,80]); assert.equal(g.expenses.some(e=>'origCur' in e),false);
  });
});
check('control: respuesta antigua sin cuentas, y lectura sin estado',()=>{
  const viejo=[{aspsp:'Revolut',ok:true,currency:'GBP',transactions:[mv('t1',80)]}];
  assert.deepEqual(gastos(lee(estado(),viejo)),[80]);
  assert.equal(c.flattenBankTx(banco(cuenta('GBP',[mv('t1',80)])),[])[0].amount,80);
});
check('control: sin referencia del banco no se convierte (dos móviles con otro cambio la repetirían)',()=>{
  const l=banco(cuenta('GBP',[mv(null,80)])); let s=lee(estado(),l);
  assert.deepEqual(gastos(s),[80]); s.fxRates={GBP:1.3}; assert.deepEqual(gastos(lee(s,l)),[80]);
});
check('control: lo guardado por la versión anterior no se apunta otra vez ni cambia',()=>{
  const l=banco(cuenta('GBP',[mv('t1',80)])), vieja=clone(estado()), txs=c.flattenBankTx(clone(l),[]);
  vieja.expenses=clone(c.importObExpenses(vieja,txs,l)); vieja.bankTx=clone(txs);
  assert.deepEqual(gastos(lee(vieja,l)),[80]);
});
check('control: lo borrado no vuelve, ni borrado convertido ni en la versión anterior',()=>{
  const l=banco(cuenta('GBP',[mv('t1',80)]));
  [una('GBP',80),(()=>{const v=clone(estado());v.expenses=clone(c.importObExpenses(v,c.flattenBankTx(clone(l),[]),l));return v;})()].forEach(s=>{
    const e=s.expenses[0], sin=clone(Object.assign({},s,{expenses:[],bankTx:[]},c.lapidaPon(s,c.expenseDeletionKey(e)),{gemelos:c.pushGemelos(s.gemelos,[c.bankDeletionLink(e)])}));
    sin.fxRates={GBP:1.3}; assert.deepEqual(gastos(lee(sin,l)),[]);
  });
});
check('dos móviles con distinto cambio: una sola fila en los dos y sin escrituras nuevas',()=>{
  const l=banco(cuenta('GBP',[mv('t1',80)])), nube=e=>c.expenseFromRow({id:e.id,fecha:e.date,importe:e.amount,comercio:e.merchant,cat:e.category,source:c.expenseSourceForCloud(e),importe_orig:e.origAmount,divisa:e.origCur,ob_name:e.obName});
  let a=lee(estado(),l), b=lee(estado({fxRates:{GBP:1.2}}),l); const filas=clone([a.expenses[0],b.expenses[0]].map(nube));
  [a,b]=[a,b].map(s=>clone(Object.assign({},s,{expenses:c.mergeExpensesFromCloud(s.expenses,clone(filas),AHORA,c.expenseDeletedSet(s)).list})));
  [a,b].forEach(s=>{ assert.equal(s.expenses.length,1); assert.equal(c.importObExpenses(s,c.flattenBankTx(clone(l),s.bankTx,s),l),null); });
});
/* Dos móviles que leen el cargo pendiente antes de compartirlo. Al contabilizarse cambia de referencia, y
   el euro de cada uno es el de su cambio: contaba dos veces. `sinConvertir`: lo que guardaba la 4.26.369. */
const sube=e=>({id:e.id,fecha:e.date,importe:e.amount,comercio:e.merchant,cat:e.category,source:c.expenseSourceForCloud(e),importe_orig:e.origAmount,divisa:e.origCur,ob_name:e.obName});
const baja=(s,filas)=>clone(Object.assign({},s,{expenses:c.mergeExpensesFromCloud(s.expenses,clone(filas).map(c.expenseFromRow),AHORA,c.expenseDeletedSet(s)).list}));
const sinConvertir=l=>{const s=clone(estado()),txs=c.flattenBankTx(clone(l),[]);return clone(Object.assign(s,{bankTx:txs,expenses:c.importObExpenses(s,txs,l)}));};
const libras=(...t)=>banco(cuenta('GBP',t)), pend={status:'PDNG'};
function juntos(a,b,firme){ const filas=[...a.expenses,...b.expenses].map(sube); return [a,b].map(s=>baja(lee(baja(lee(s,firme),filas),firme),filas)); }
check('dos móviles, otro cambio, y la referencia cambia al contabilizarse: una sola compra',()=>{
  const l=libras(mv('p1',80,pend)), a=lee(estado(),l), b=lee(estado({fxRates:{GBP:1.2}}),l);
  assert.deepEqual([gastos(a),gastos(b)],[[92],[96]]);
  juntos(a,b,libras(mv('b1',80))).forEach(s=>assert.equal(s.expenses.length,1,JSON.stringify(gastos(s))));
});
check('el otro móvil la guardó sin convertir (versión anterior), pendiente o ya contabilizada: una sola',()=>{
  const l=libras(mv('p1',80,pend)), firme=libras(mv('b1',80)), a=lee(estado(),l), viejo=sinConvertir(l);
  juntos(a,viejo,firme).forEach(s=>assert.equal(s.expenses.length,1,JSON.stringify(gastos(s))));
  const s=lee(baja(a,[a.expenses[0],sinConvertir(firme).expenses[0]].map(sube)),firme);
  assert.deepEqual(gastos(s),[92]);
});
check('dos cafés iguales de verdad el mismo día siguen siendo dos en los dos móviles',()=>{
  const l=libras(mv('p1',3,pend),mv('p2',3,pend)), a=lee(estado(),l), b=lee(estado({fxRates:{GBP:1.2}}),l);
  [libras(mv('b1',3),mv('b2',3)),libras(mv('p1',3),mv('b2',3))].forEach(f=>juntos(a,b,f).forEach(s=>assert.equal(s.expenses.length,2,JSON.stringify(gastos(s)))));
});
check('3 GBP y 3 USD, o dos fechas, no son el mismo cargo aunque compartan referencia',()=>{
  const e=(x)=>Object.assign({date:'2026-11-12T12:00:00.000Z',merchant:'CAFE',amount:3.45,origAmount:3,origCur:'GBP'},x);
  assert.equal(c.mismoCargoOriginal(e(),e({amount:3.6})),true);
  assert.equal(c.mismoCargoOriginal(e(),e({amount:3,origAmount:undefined,origCur:undefined})),true);
  [{amount:2.55,origCur:'USD'},{amount:3.6,date:'2026-11-13T12:00:00.000Z'},{amount:3.6,merchant:'BAR'},{amount:3.6,origAmount:3.1}].forEach(x=>assert.equal(c.mismoCargoOriginal(e(),e(x)),false,JSON.stringify(x)));
  const eur=x=>e(Object.assign({origAmount:undefined,origCur:undefined},x));
  assert.equal(c.mismoCargoOriginal(eur(),eur({amount:3.46})),false);
});
/* El cambio llega tarde (26/12/2026): lo que no pudo entrar espera en el extracto aunque el banco ya no lo repita. */
const SIN={fxRates:{}}, otra=mv('t9',10,{date:'2026-11-13',merchant:'CAFE'}), con=s=>Object.assign({},s,{fxRates:FX});
const desde=(dia,...t)=>libras(...t).map(l=>Object.assign(l,{syncFrom:dia}));
check('sale de la ventana sin cambio, y entra una sola vez cuando llega, también pasado el margen del mes',()=>{
  let s=lee(estado(SIN),desde('2026-09-01',mv('t1',80,{date:'2026-09-20'})));
  for(let k=0;k<3;k++) s=lee(s,desde('2026-11-01',otra));
  assert.deepEqual(gastos(s),[]);
  s=con(s); for(let k=0;k<3;k++) s=lee(s,desde('2026-11-01',otra));
  assert.deepEqual(gastos(s).sort(),[11.5,92]);
  assert.deepEqual(s.bankTx.map(x=>x.id),['t9'],'ya apuntada, el extracto la suelta');
});
check('un pendiente sin cambio que el banco suelta no resucita',()=>{
  let s=lee(estado(SIN),libras(mv('p1',80,pend),otra));
  s=lee(s,libras(otra)); assert.deepEqual(s.bankTx.map(x=>x.id),['t9']);
  s=con(s); for(let k=0;k<3;k++) s=lee(s,libras(otra));
  assert.deepEqual(gastos(s),[11.5]);
});
check('un pendiente sin cambio que se contabiliza con otra referencia entra una vez',()=>{
  let s=lee(estado(SIN),libras(mv('p1',80,pend)));
  s=lee(s,libras(mv('b1',80))); s=con(s); for(let k=0;k<3;k++) s=lee(s,libras(mv('b1',80)));
  assert.deepEqual(gastos(s),[92]);
});
check('dos móviles, uno con cambio y otro sin él: una sola vez en los dos',()=>{
  const l=desde('2026-11-01',mv('t1',80)), luego=desde('2026-11-13',otra);
  // El que no tenía cambio lo recibe antes o después de bajar la compra que apuntó el otro.
  [true,false].forEach(bajaAntes=>{
    let a=lee(estado(),l), b=lee(lee(estado(SIN),l),luego); assert.deepEqual([gastos(a),gastos(b)],[[92],[]]);
    const deA=a.expenses.map(sube); b=Object.assign({},b,{fxRates:{GBP:1.2}});
    if(bajaAntes) b=baja(b,deA);
    b=lee(b,luego); const filas=[...deA,...b.expenses.map(sube)];
    [a,b].forEach(s=>{ s=lee(baja(lee(baja(s,filas),luego),filas),luego); assert.equal(s.expenses.filter(e=>e.merchant==='BOOKSHOP MAPLE').length,1,bajaAntes+' '+JSON.stringify(gastos(s))); });
  });
});
/* A (con cambio) solo lee el cargo ya cobrado, con otra referencia; B (sin cambio) esperaba el pendiente, y el banco
   ya no se lo enseña porque el cursor es de los dos. Al llegarle el cambio apuntaba el pendiente junto al cobro. */
const traspasa=(antesB,deA)=>{
  const fuera=desde('2026-11-13',otra), a=deA.reduce((s,l)=>lee(s,l),estado()), filasA=a.expenses.map(sube);
  let b=lee(baja(lee(estado(SIN),antesB),filasA),fuera); b=lee(Object.assign({},b,{fxRates:{GBP:1.2}}),fuera);
  const filas=[...filasA,...b.expenses.map(sube)];
  return [a,b].map(s=>lee(baja(lee(baja(s,filas),fuera),filas),fuera).expenses.filter(e=>e.merchant==='BOOKSHOP MAPLE').map(e=>e.extId).sort());
};
check('dos móviles: el pendiente que esperaba y el otro ya apuntó cobrado con otra referencia, una sola vez',()=>{
  assert.deepEqual(traspasa(libras(mv('p1',80,pend)),[libras(mv('b1',80))]),[['b1'],['b1']]);
  assert.deepEqual(traspasa(libras(mv('p1',80,pend)),[libras(mv('p1',80,pend)),libras(mv('b1',80))]),[['b1'],['b1']],'el cobro nombra a su pendiente');
});
check('dos móviles: con dos compras iguales de verdad esperando, siguen siendo dos',()=>{
  const p=[mv('p1',3,pend),mv('p2',3,pend)], dos=libras(...p);
  [[libras(mv('b1',3),mv('b2',3))],[dos,libras(mv('b1',3),p[1])],[dos,libras(mv('b1',3),mv('b2',3))],[libras(mv('b1',3))],[libras(p[0]),libras(mv('b1',3))],[libras(p[0]),libras(p[0],mv('b2',3))]]
    .forEach((deA,i)=>traspasa(dos,deA).forEach(ids=>assert.equal(ids.length,2,'caso '+i+' '+ids)));
});
check('control: en euros el extracto no lleva la marca ni guarda lo que el banco deja de enviar',()=>{
  const eur=(...t)=>banco(cuenta('EUR',t)); let s=lee(estado(),eur(mv('t1',80),otra)); s=lee(s,eur(otra));
  assert.deepEqual(s.bankTx.map(x=>x.id),['t9']); assert.equal(s.bankTx.some(x=>'espera' in x),false); assert.deepEqual(gastos(s).sort(),[10,80]);
});
check('la app pasa el estado al leer el extracto y Gastos pinta el aviso',()=>{
  assert.match(js,/flattenBankTx\(links, prev\.bankTx, prev\)/);
  assert.match(js,/createElement\(ComprasSinCambio,\{state:state\}\)/);
});
console.log(checks-fallos.length+' de '+checks);
if(fallos.length) process.exit(1);
