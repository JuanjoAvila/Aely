// Los saldos que el banco nunca ha dado (22/12/2026). Dos cuentas conectadas y sin leer pintaban el
// patrimonio en negativo: al hueco se le restaban los gastos del mes. Aquí, el motor: qué falta
// (`obSinSaldo`, `saldosSinLeer`), cuándo deja de faltar y qué se lleva quitar el banco.
// Cada regla va con sus mutantes: con esa línea rota, la regla tiene que fallar. Datos inventados.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
const root=new URL('../',import.meta.url),read=f=>fs.readFileSync(new URL(f,root),'utf8').replace(/\r\n/g,'\n');
const js=JSON.parse(read('src/build-order.json')).map(f=>read('src/modules/'+f)).join('\n');
const html=read('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js);
const AHORA=Date.parse('2026-12-22T10:00:00Z');
const carga=fuente=>{
  const c=loadPureLogic(fuente);
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}};
  // El total de Inicio vive dentro de App (11): se ejecuta SU texto, con las dependencias a la vista.
  const a=fuente.indexOf('const totals=useMemo(()=>{'),z=fuente.indexOf('\n\n  const budgetMonth=',a);
  assert.ok(a>0&&z>a,'el cálculo real de totals');
  c.totalesDe=vm.runInNewContext('(function(state,calendarDay,useMemo){'+fuente.slice(a,z)+';return totals;})',c);
  // Igual la foto del hogar (13) y las cifras que se mandan al widget (11).
  const trozo=(de,hasta)=>{const i=fuente.indexOf(de),f=fuente.indexOf(hasta,i);assert.ok(i>0&&f>i,de);return fuente.slice(i,f);};
  // Hasta el final de `mergeHouseholdSnapshots`: la pantalla que iba detrás vive en src/lazy/compartido.js.
  const fin=fuente.indexOf('\n}\n',fuente.indexOf('function mergeHouseholdSnapshots('));assert.ok(fin>0);
  vm.runInNewContext(fuente.slice(fuente.indexOf('function buildHouseholdSnapshot('),fin+2),c);
  c.widgetDe=vm.runInNewContext('(function(state,totals,trAccW,budW){'+trozo(fuente.includes('const widgetSinLeer=')?'const widgetSinLeer=':'const widgetCash=trAccW',
    '  useEffect(function(){\n    const nat=natPlugin();\n    if(!nat || !nat.updateWidget)')+'\nreturn {saldo:widgetCash,presupuesto:widgetBudgetLeft,liquidez:widgetSafeLiq};})',c);
  return c;
};
const plano=v=>v===undefined?v:JSON.parse(JSON.stringify(v));

// Lo que manda el servidor: cada cuenta con su saldo o sin él, y el enlace entero que no contesta.
const SAB='Banco de Sabadell',IB1='ES0000000000000000000001',IB2='ES0000000000000000000002',LEIDA='2026-12-20T09:00:00Z';
const cuenta=(uid,iban,saldo)=>({uid,iban:iban||null,ok:saldo!=null,balanceOk:saldo!=null,balances:saldo==null?[]:[{type:'ITAV',amount:String(saldo),currency:'EUR'}],transactions:[]});
const banco=(aspsp,...accounts)=>({aspsp,ok:accounts.some(a=>a.ok),accountPhases:1,accounts});
const caido=(aspsp,causa)=>({aspsp,ok:false,skipped:true,[causa]:true,balances:[],accounts:[]});
const LEE=()=>banco(SAB,cuenta('u1',IB1,1250.5),cuenta('u2',IB2,830.25)),CALLA=()=>banco(SAB,cuenta('u1',IB1),cuenta('u2',IB2)),TODO=208075;
const soloDe=(c,ent,links)=>c.obSoloMarca(links,c.bancoSoloDe([SAB,'Revolut','CaixaBank'].map(aspsp_name=>({aspsp_name,status:'active'})),{ent}));

const vacio=(c,mas)=>Object.assign(plano(c.buildEmpty()),mas);
const conCuentas=(c,...accounts)=>vacio(c,{accounts});
const aMano=mas=>({id:'m',ent:'sabadell',name:'A mano',value:500,role:'fijos',...mas});
// Dos cuentas con uso a 0 y 700 € de gastos del mes en su banco.
const conUso=c=>vacio(c,{
  accounts:[{id:'c1',ent:'sabadell',name:'Corriente',value:0,role:'ambos',spendFrom:true},{id:'c2',ent:'sabadell',name:'Ahorro',value:0,role:'fijos'}],
  expenses:[300,250,150].map((amount,i)=>({id:'g'+i,merchant:'Comercio '+i,category:'super',amount,date:'2026-12-15T10:00:00Z',source:'ob:sabadell#'+i,ent:'sabadell',status:'BOOK'})),
  settings:{autoPrices:false,expenseBanks:['sabadell']},
});
const lee=(c,s,links)=>{
  const antes=JSON.stringify(s),r=c.applyBankBalances(s,links);
  assert.equal(JSON.stringify(s),antes,'el estado que recibe no se toca');
  return r.state;
};
const igual=(c,s,links)=>assert.ok(lee(c,s,links)===s,'el mismo objeto de estado: ni marca, ni apunta, ni guarda de más');
// Céntimos que se pintan: las cuentas con uso y las extra del banco.
const pinta=(c,s,centimos)=>{
  const i=c.insumosSaldoGasto(s),suma=(l,f)=>(l||[]).reduce((t,x)=>t+Math.round(f(x)*100),0);
  assert.equal(suma(s.accounts,a=>c.saldoCuentaMostrada(a,i))+suma(s.obAccounts,o=>o.value),centimos);
};
const faltan=(c,s,...esperado)=>assert.deepEqual(plano(c.saldosSinLeer(s)),esperado);
const falta=(ent,aspsp,n)=>({ent,aspsp,n});

const deuda=value=>({id:'d',name:'Préstamo',value,monthly:150,day:28}),cent=v=>Math.round(v*100);
// Lo que calcula Inicio, con las llamadas de 03 (serie) y 07 (cierres).
const inicio=(c,s)=>{
  const tt=c.totalesDe(s,null,f=>f()),today=c.netWorthDay();
  return {tt,
    serie:c.netWorthSeries(s,{today,liquid:tt.liquid,invested:tt.invested,debtTotal:tt.debtTotal,balanceInputs:tt}),
    filas:c.accountBalanceRows(s,a=>c.saldoCuentaMostrada(a,{injTR:tt.injTR,spentByBank:tt.spentByBank,paidNetByBank:tt.paidNetByBank,roundup:tt.roundupThisMonth,monthlyInvest:tt.monthlyInvestThisMonth}))};
};
const sabe=({tt},centimos,ningunSaldo,...faltan)=>{
  assert.equal(cent(tt.netWorth),centimos); assert.deepEqual(plano(tt.sinLeer),faltan); assert.equal(tt.ningunSaldo,ningunSaldo);
};
const hueco=(c,{serie},unknown)=>{
  const hoy=c.netWorthDay();
  assert.deepEqual(plano(serie),[],'ningún día con el total a medias');
  assert.deepEqual(plano(serie.coverage),[{kind:'balance',sinLeer:true,unknown}]);
  assert.equal(c.netWorthRanges(serie,hoy).length,0); assert.equal(c.netWorthCompare(serie,'1m',hoy,0),null);
};
// Falta una cuenta que aún no tiene uso: la gráfica es la de la 4.26.311 con el hueco apuntado.
const conHueco=(c,s)=>{
  // i547 cambia el saldo mostrado: para demostrar que el hueco no altera
  // la grafica comparamos la MISMA cartera con y sin ese apunte de cobertura,
  // no el motor antiguo que suma previsiones al efectivo.
  const limpio=plano(s); limpio.obSinSaldo=[];
  const {serie}=inicio(c,plano(s)),v=inicio(c,limpio).serie;
  assert.deepEqual(plano(serie),plano(v)); assert.equal(serie.fresh,v.fresh);
  assert.deepEqual(plano(serie.coverage),[{kind:'balance',sinLeer:true,unknown:false},...plano(v.coverage)]);
  return serie;
};
// Un estado inventado con todos sus saldos leídos; el mismo número da siempre el mismo estado.
const alAzar=(c,n)=>{
  let x=n*2654435761>>>0;
  const r=()=>{x=x+0x6D2B79F5>>>0;let t=Math.imul(x^x>>>15,1|x);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
  const de=l=>l[Math.floor(r()*l.length)],imp=m=>Math.round(r()*m*100)/100,lista=(m,f)=>Array.from({length:Math.floor(r()*(m+1))},(_,i)=>f(i));
  const dia=atras=>new Date(AHORA-Math.floor(r()*atras)*864e5).toISOString().slice(0,10),ents=['sabadell','revolut','bbva','efectivo'];
  const leida=()=>de([{bankIban:IB1},{balanceStale:true,bankIban:IB2},{balanceStale:true,balSaldo:10,balanceAt:LEIDA},{balanceStale:true,saldoLeidoAt:LEIDA},{}]);
  const accounts=lista(3,i=>({id:'c'+i,ent:ents[i],name:'Cuenta '+i,value:imp(9000),role:i?'fijos':de(['diario','ambos','fijos']),...leida()}));
  const obAccounts=lista(2,i=>({key:'o'+i,aspsp:'Banco '+i,ent:de(['n26','ing']),name:'Extra '+i,value:imp(5000),cur:'EUR',stale:r()<.3}));
  return vacio(c,{accounts,obAccounts,
    obSinSaldo:obAccounts.filter(()=>r()<.5).map(o=>({aspsp:o.aspsp,ent:o.ent,key:o.key})),   // apunte viejo de una ya leída: no cuenta
    debts:lista(2,i=>({id:'d'+i,name:'Deuda '+i,value:imp(20000),monthly:50+imp(300),day:1+Math.floor(r()*28),account:de(ents)})),
    assets:lista(1,i=>({id:'b'+i,name:'Bien',value:imp(90000)})),investments:lista(2,i=>({id:'i'+i,ent:'myinvestor',name:'Fondo '+i,value:imp(8000)})),
    fixed:lista(3,i=>({id:'f'+i,name:'Recibo '+i,amount:5+imp(90),day:1+Math.floor(r()*28),freq:'mes',account:de(ents)})),
    invHistory:[90,40,5].map(a=>({d:new Date(AHORA-a*864e5).toISOString().slice(0,10),v:imp(8000)})),
    accountBalanceHistory:Object.fromEntries(accounts.map(a=>['acc:'+a.id,[80,30,2].map(d=>({day:new Date(AHORA-d*864e5).toISOString().slice(0,10),value:imp(9000)}))])),
    expenses:lista(40,i=>({id:'g'+i,merchant:'Comercio '+i%7,category:de(['super','ocio','traspaso','ingreso','otros']),amount:r()<.25?-imp(1500):imp(120),date:dia(120)+'T10:00:00Z',source:de(['manual','ob:x#'+i]),ent:de(ents),status:'BOOK'})),
    settings:{autoPrices:false,expenseBanks:[de(ents)],accountShare:r()<.3?{'acc:c0':50}:{}}});
};

// Referencia independiente de la nueva regla para el generador de estados:
// hay como maximo una cuenta por entidad, el dato balSaldo=10 es literal,
// y todas las anotaciones se construyen con hora explicita y origen conocido.
const saldoFixture=(s,a,antes)=>{
  if(!Number.isFinite(a.balSaldo)||!(Date.parse(a.balanceAt)>0))return antes;
  const gastos=s.expenses.filter(e=>e.source==="manual"&&e.ent===a.ent&&e.amount>0&&Date.parse(e.date)>Date.parse(a.balanceAt)&&Date.parse(e.date)<=AHORA);
  return +(a.balSaldo-gastos.reduce((n,e)=>n+e.amount,0)).toFixed(2);
};
const hayRecibo=s=>s.accounts.some(a=>Number.isFinite(a.balSaldo)&&Date.parse(a.balanceAt)>0);
const reglas=[
['la primera lectura llega sin saldos: se apunta cada cuenta, sin importes',c=>{
  const s=lee(c,vacio(c),[CALLA()]);
  assert.deepEqual(plano(s.obSinSaldo),[{aspsp:SAB,ent:'sabadell',key:'u1'},{aspsp:SAB,ent:'sabadell',key:'u2'}]);
  assert.equal(s.obAccounts.length,0,'no se inventa una cuenta a 0');
  faltan(c,s,falta('sabadell',SAB,2));
},[['if(!nuncaTrae(ac)) apunta(lk, key, ac.iban);','']]],

['ya leídas y ahora el banco falla: vale su último saldo y no falta ninguno',c=>{
  const s=lee(c,lee(c,vacio(c),[LEE()]),[CALLA()]);
  pinta(c,s,TODO); faltan(c,s);
},[['return !obs.some(function(o){ return String(o.key)===p.key; })','return true']]],

['a una cuenta con uso sin leer no se le restan los gastos: vale 0 y falta',c=>{
  const s=lee(c,conUso(c),[CALLA()]);
  pinta(c,s,0); faltan(c,s,falta('sabadell',null,2));
},[['if(!a||cuentaSinLeer(a)) return 0;','if(!a) return 0;']]],

['y cuando su saldo por fin llega, enseña el del banco; si luego falla, lo conserva',c=>{
  let s=lee(c,lee(c,conUso(c),[CALLA()]),[LEE()]);
  assert.ok(s.accounts.every(a=>!('balanceStale' in a)));
  pinta(c,s,TODO); faltan(c,s);
  s=lee(c,s,[CALLA()]);
  pinta(c,s,TODO); faltan(c,s);
},[['delete accounts[ownerOf[k]].balanceStale;','']]],

['cualquier rastro de lectura, o el saldo tecleado, la da por leída',c=>{
  const a={id:'c1',ent:'sabadell',value:0,role:'fijos',balanceStale:true};
  assert.equal(c.cuentaSinLeer(a),true);
  for(const rastro of [{balSaldo:0},{bankIban:IB1},{bankUid:'u1'},{balanceAt:LEIDA},{saldoLeidoAt:LEIDA},{balanceStale:false}])
    assert.equal(c.cuentaSinLeer({...a,...rastro}),false,Object.keys(rastro)[0]);
},[['===true&&a.balSaldo==null&&','===true&&!a.balSaldo&&'],['&&!a.bankIban&&!a.bankUid&&!a.balanceAt','&&!a.bankUid&&!a.balanceAt'],['&&!a.bankIban&&!a.bankUid&&!a.balanceAt','&&!a.bankIban&&!a.balanceAt'],
  ['&&!a.balanceAt&&!a.saldoLeidoAt;','&&!a.saldoLeidoAt;'],['&&!a.balanceAt&&!a.saldoLeidoAt;','&&!a.balanceAt;'],['return !!a&&a.balanceStale===true&&','return !!a&&']]],

['un banco sin leer de dos: el otro cuenta entero y solo falta ese',c=>{
  const s=lee(c,vacio(c),[LEE(),banco('Revolut',cuenta('r1'))]);
  pinta(c,s,TODO); faltan(c,s,falta('revolut','Revolut',1));
  // Faltando varios, cada uno por su lado: también el que la app no conoce.
  faltan(c,lee(c,vacio(c),[CALLA(),banco('Revolut',cuenta('r1')),banco('Caja Inventada',cuenta('x1'),cuenta('x2'))]),
    falta('sabadell',SAB,2),falta('revolut','Revolut',1),falta(null,'Caja Inventada',2));
  // Dos conexiones del mismo banco y una no dice cuántas tiene: el total no se sabe.
  faltan(c,lee(c,vacio(c),[caido('Revolut','noacct'),banco('Revolut Business',cuenta('b1'))]),falta('revolut','Revolut',null));
},[['return ent ? o.ent===ent : (','return ent ? true : ('],['x.n=(x.n==null||n==null) ? null : x.n+n;','x.n=x.n+n;']]],

['una cuenta sin leer de dos del mismo banco: la otra cuenta y falta una',c=>{
  const s=lee(c,vacio(c),[banco(SAB,cuenta('u1',IB1,1250.5),cuenta('u2',IB2))]);
  pinta(c,s,125050); faltan(c,s,falta('sabadell',SAB,1));
  assert.equal(s.obSinSaldo[0].key,'u2');
  // Una con uso y otra que aún no está en la app: son dos del mismo banco.
  faltan(c,lee(c,conCuentas(c,aMano({value:0})),[CALLA()]),falta('sabadell',SAB,2));
},[['return !obs.some(function(o){ return String(o.key)===p.key; })','return !obs.length'],['x.aspsp=x.aspsp||aspsp||null;','']]],

['la que el banco lista y de la que dice que no hay saldo no falta; la que esta vez no contesta, sí',c=>{
  const con=(uid,balanceError,iban)=>({...cuenta(uid,iban),balanceError}),una=cuenta('u1',IB1,1250.5);
  const nunca=['invalid_response','eb_400','eb_403','eb_404','eb_422'],otraVez=[undefined,'','timeout','page_limit','unavailable','eb_401','eb_429','eb_500','eb_502','eb_503'];
  for(const codigo of nunca){
    const tarjeta=con('t1',codigo),s=lee(c,vacio(c),[banco(SAB,tarjeta,una)]);
    pinta(c,s,125050); faltan(c,s); assert.equal(s.obSinSaldo,undefined,'nada que apuntar');
    // La que ya estaba apuntada se quita, y lo que falta de otro banco se queda.
    const antes=lee(c,vacio(c),[banco(SAB,una,cuenta('t1')),banco('Revolut',cuenta('r1'))]);
    faltan(c,antes,falta('sabadell',SAB,1),falta('revolut','Revolut',1));
    faltan(c,lee(c,antes,soloDe(c,'sabadell',[banco(SAB,una,tarjeta)])),falta('revolut','Revolut',1));
    // También en un banco que la app no conoce.
    faltan(c,lee(c,vacio(c),[banco('Caja Inventada',una,tarjeta)]));
    // Si ninguna ha dado saldo, el que falla es el banco: que lo diera otro no cuenta.
    faltan(c,lee(c,vacio(c),[banco(SAB,tarjeta,con('u1','timeout',IB1)),banco('Revolut',cuenta('r1',null,40))]),falta('sabadell',SAB,2));
    // Con uso sigue faltando: su total la espera.
    const uso=lee(c,conCuentas(c,{id:'c1',ent:'sabadell',name:'Con uso',value:0,role:'fijos'}),[banco(SAB,tarjeta,una)]);
    pinta(c,uso,125050); faltan(c,uso,falta('sabadell',null,1));
  }
  for(const codigo of otraVez) faltan(c,lee(c,vacio(c),[banco(SAB,una,con('t1',codigo))]),falta('sabadell',SAB,1));
},[['if(!nuncaTrae(ac)) apunta(','apunta('],['return daSaldo && /^(?:invalid','return /^(?:invalid'],['/^(?:invalid_response|eb_(?:400|403|404|422))$/','/^(?:invalid_response|eb_4..)$/'],
  ['/^(?:invalid_response|eb_(?:400|403|404|422))$/','/^eb_(?:400|403|404|422)$/'],['return daSaldo && /^(?:invalid','return daSaldo && !ac.balanceError || daSaldo && /^(?:invalid']]],

['el enlace entero no contesta a la primera: falta el banco, sin saber cuántas cuentas',c=>{
  for(const causa of ['expired','noacct']){
    const s=lee(c,vacio(c),[caido(SAB,causa)]);
    assert.deepEqual(plano(s.obSinSaldo),[{aspsp:SAB,ent:'sabadell',key:null}]);
    faltan(c,s,falta('sabadell',SAB,null));
    // En cuanto hay alguna de ese banco, ya no se sabe si falta otra.
    faltan(c,{...s,accounts:[aMano({saldoLeidoAt:LEIDA})]});
    faltan(c,{...s,obAccounts:[{key:'u1',ent:'sabadell',aspsp:SAB,iban:IB1,value:100,cur:'EUR'}]});
  }
},[['apunta(lk, null, lk.iban);',''],['accs.some(function(a){ return a&&a.ent===p.ent; })','false'],['return !obs.length && !(p.ent','return !(p.ent']]],

['el enlace entero no contesta a la primera y hay cuentas con uso: faltan las suyas, no las de otro',c=>{
  const s0=conUso(c); s0.accounts.push({id:'r',ent:'revolut',name:'Otra',value:50,role:'fijos'});
  const s=lee(c,s0,[caido(SAB,'expired')]);
  pinta(c,s,5000); faltan(c,s,falta('sabadell',null,2));
},[['if(ent&&m.ent===ent&&cuentaSinLeer(m)){','if(false){'],['if(ent&&m.ent===ent&&cuentaSinLeer(m)){','if(ent&&cuentaSinLeer(m)){']]],

['el saldo tecleado manda: ni se marca al fallar el banco ni sigue faltando',c=>{
  igual(c,conCuentas(c,aMano({saldoLeidoAt:LEIDA})),[caido(SAB,'expired')]);
  // Teclear en una sin leer la ancla, también si teclea el mismo 0 que está viendo.
  const s=lee(c,conUso(c),[CALLA()]),teclea=(s,id,typed)=>c.manualBalanceWrite(s,[{id,typed,expected:c.manualBalanceTarget(s.accounts.find(a=>a.id===id))}]);
  const uno=teclea(s,'c1',0);
  pinta(c,uno,0); faltan(c,uno,falta('sabadell',null,1));
  const dos=teclea(uno,'c2',90);
  pinta(c,dos,9000); faltan(c,dos);
},[['if(ent&&m.ent===ent&&cuentaSinLeer(m)){','if(ent&&m.ent===ent){'],['if(!cuentaSinLeer(a)&&Math.round(typed*100)','if(Math.round(typed*100)']]],

['cambiarle el uso no la da por leída',c=>{
  let s=lee(c,conUso(c),[CALLA()]);
  for(const [id,uso] of [['c1','fijos'],['c2','diario'],['c1','inversion']]){
    s=c.applyAccountRole(s,Object.assign({roundupThisMonth:0,monthlyInvestThisMonth:0},c.insumosSaldoGasto(s)),id,uso);
    assert.equal(c.accRole(s.accounts.find(a=>a.id===id)),uso);
    pinta(c,s,0); faltan(c,s,falta('sabadell',null,2));
  }
  s=lee(c,s,[LEE()]);
  pinta(c,s,TODO); faltan(c,s);
},[['{role:r, spendFrom:diariaTras(r)}); }','{role:r, spendFrom:diariaTras(r), balanceStale:false}); }']]],

['Trade Republic con su puente: Open Banking no dice nada de su saldo',c=>{
  const TR='Trade Republic',tr={id:'t',ent:'trade_republic',name:'TR',value:400,role:'fijos'};
  // Ha leído hace una hora: sin una lectura de los últimos 30 días, el saldo no lo pone el puente (tr-open-banking).
  const con=(accounts,mas)=>vacio(c,{accounts,lastTrSync:AHORA-3600000,settings:{autoPrices:false,brokersOn:['trade_republic']},...mas});
  igual(c,con([tr]),[caido(TR,'expired')]);
  for(const link of [caido(TR,'expired'),banco(TR,cuenta('t1')),banco(TR,cuenta('t1',null,10))]){
    // La marca de antes de encender el puente se va…
    const s=lee(c,con([{...tr,balanceStale:true,saldoLeidoAt:LEIDA}]),[link]);
    assert.equal('balanceStale' in s.accounts[0],false); pinta(c,s,40000);
    // …salvo que el puente tampoco haya dado ningún saldo: entonces sigue faltando.
    const sin=con([{...tr,balanceStale:true}]);
    igual(c,sin,[link]); pinta(c,sin,0); faltan(c,sin,falta('trade_republic',null,1));
  }
  faltan(c,con([],{obSinSaldo:[{aspsp:TR,ent:'trade_republic',key:null}]}));
},[['if(puente) accounts.forEach(','if(false) accounts.forEach('],['||!a.balanceStale||cuentaSinLeer(a)) return;','||!a.balanceStale) return;'],
  ['if(puente) return;\n      (s.obSinSaldo','(s.obSinSaldo'],['saldoLoMandaPuenteNativo(s, p.ent)||','']]],

['leer un solo banco deja lo que falta de los demás, y en su sitio',c=>{
  const s=lee(c,vacio(c),[CALLA(),banco('Revolut',cuenta('r1')),banco('CaixaBank',cuenta('k1'))]);
  igual(c,s,soloDe(c,'revolut',[banco('Revolut',cuenta('r1'))]));
  const r=lee(c,s,soloDe(c,'revolut',[banco('Revolut',cuenta('r1',null,40))]));
  pinta(c,r,4000); faltan(c,r,falta('sabadell',SAB,2),falta('caixabank','CaixaBank',1));
},[['enSuSitio(s.obSinSaldo, sinSaldo);','']]],

['llega el saldo y deja de faltar, también si al reconectar cambia el uid',c=>{
  const s=lee(c,vacio(c),[CALLA()]),una=lee(c,s,[banco(SAB,cuenta('u1',IB1,1250.5),cuenta('u2',IB2))]);
  faltan(c,una,falta('sabadell',SAB,1));
  const todas=lee(c,una,[LEE()]);
  assert.deepEqual(plano(todas.obSinSaldo),[]); pinta(c,todas,TODO);
  faltan(c,lee(c,s,[banco(SAB,cuenta('n1',IB1,1250.5),cuenta('n2',IB2,830.25))]));
},[['if(faltanChanged) next.obSinSaldo=faltan;','if(faltan.length) next.obSinSaldo=faltan;'],['const sinSaldo=[];','const sinSaldo=(s.obSinSaldo||[]).slice();']]],

['un móvil con la versión anterior lee la cuenta y deja el apunte puesto: no cuenta',c=>{
  const puesto=mas=>vacio(c,{obSinSaldo:[{aspsp:SAB,ent:'sabadell',key:'u1'}],...mas});
  faltan(c,puesto(),falta('sabadell',SAB,1));
  faltan(c,puesto({obAccounts:[{key:'u1',ent:'sabadell',aspsp:SAB,iban:IB1,value:100,cur:'EUR'}]}));
  faltan(c,puesto({accounts:[aMano({bankUid:'u1'})]}));
  faltan(c,puesto({accounts:[aMano({bankIban:IB1,accountOrderKey:'ob:u1'})]}));   // subida desde el banco (`promoteObAccount`)
},[['a.bankUid===p.key||',''],['||a.accountOrderKey==="ob:"+p.key','']]],

['un enlace a medio autorizar ni marca ni apunta, y lo que ya faltaba sigue faltando',c=>{
  igual(c,vacio(c),[caido(SAB,'pending')]);
  igual(c,conUso(c),[caido(SAB,'pending')]);
  igual(c,lee(c,vacio(c),[CALLA()]),[caido(SAB,'pending')]);
},[['if(lk.pending||yaHablo) return;','if(yaHablo) return;'],['if(mismoBanco(p,lk)) sinSaldo.push(p);','']]],

['en un banco ya leído, la cuenta a mano que él no lista conserva su saldo cuando falla',c=>{
  const s=lee(c,conCuentas(c,{id:'c1',ent:'sabadell',name:'Corriente',value:0,role:'fijos'},aMano()),[banco(SAB,cuenta('u1',IB1,1250.5))]);
  pinta(c,s,175050);
  igual(c,s,[caido(SAB,'expired')]);
},[['if(lk.pending||yaHablo) return;','if(lk.pending) return;']]],

['las que escondió no faltan',c=>{
  const escondidas=(...obHidden)=>vacio(c,{settings:{autoPrices:false,obHidden:obHidden.map(h=>({key:null,iban:null,ent:'sabadell',...h}))}});
  igual(c,escondidas({key:'u1'},{key:'u2'}),[CALLA()]);
  igual(c,escondidas({key:'v1',iban:IB1},{key:'v2',iban:IB2}),[CALLA()]);   // reconectado: otro uid, mismo IBAN
  igual(c,escondidas({key:'u1'}),[caido(SAB,'expired')]);
  faltan(c,{...escondidas({key:'u1'}),obSinSaldo:[{aspsp:SAB,ent:'sabadell',key:'u1'}]});
},[['if(obAccountHidden(s,{key:key,iban:iban||null}) || sinSaldo.some(','if(sinSaldo.some('],['||obAccountHidden(s, p)) return false;',') return false;'],
  ['|| ((s.settings||{}).obHidden||[]).some(function(h){ return h&&h.ent===p.ent; })','']]],

['repetir la misma lectura no cambia nada',c=>{
  for(const [s0,links] of [[vacio(c),()=>[CALLA()]],[vacio(c),()=>[caido(SAB,'expired')]],[conUso(c),()=>[caido(SAB,'expired')]]])
    igual(c,lee(c,s0,links()),links());
},[['const faltanChanged=JSON.stringify(s.obSinSaldo||[])!==JSON.stringify(faltan);','const faltanChanged=true;']]],

['quitar el banco se lleva lo que no llegó a leer; ni la tecleada ni lo de otro banco',c=>{
  const s=lee(c,conUso(c),[banco(SAB,cuenta('u1',IB1),cuenta('u2',IB2),cuenta('u3')),banco('Revolut',cuenta('r1'))]);
  faltan(c,s,falta('sabadell',SAB,3),falta('revolut','Revolut',1));
  const q=c.trasQuitarBanco(s,SAB,'keep');
  pinta(c,q,0); faltan(c,q,falta('revolut','Revolut',1));
  assert.equal(q.accounts.length,0); assert.equal(q.obSinSaldo.length,1); assert.ok(q.expenses===s.expenses);
  const m=c.trasQuitarBanco(conCuentas(c,aMano({saldoLeidoAt:LEIDA}),{id:'c1',ent:'sabadell',value:0,role:'fijos',balanceStale:true}),SAB,'keep');
  pinta(c,m,50000); assert.equal(m.accounts.length,1);
},[['(!!a.bankIban || cuentaSinLeer(a))','!!a.bankIban'],['a.ent===ent && (!!a.bankIban || cuentaSinLeer(a))','a.ent===ent'],
  ['if(faltan.length!==(s.obSinSaldo||[]).length) next=Object.assign({},next,{obSinSaldo:faltan});','']]],

// ---------- El total, los cierres y la gráfica de Inicio ----------
['deudas sin ningún bien: el total es negativo de verdad, y no falta nada',c=>{
  const con=mas=>inicio(c,lee(c,vacio(c,{debts:[deuda(24400)],...mas}),[LEE()]));
  for(const [i,centimos] of [[con(),TODO-2440000],[con({assets:[{id:'p',name:'Piso',value:120000}]}),TODO-2440000+12000000]]){
    sabe(i,centimos,false); assert.ok(i.serie.length>0&&!i.serie.coverage.some(g=>g.unknown||g.sinLeer));
  }
},[['if(saldosSinLeer(state).length) gaps','if(true) gaps']]],

['el saldo no llega: sin ninguno conocido no hay total; con uno, el total dice cuál falta',c=>{
  const con=(mas,...links)=>lee(c,vacio(c,{debts:[deuda(3000)],...mas}),links),dos=falta('sabadell',SAB,2);
  const nada=inicio(c,con({},CALLA()));
  assert.deepEqual(plano(nada.tt.sinLeer),[dos]); assert.equal(nada.tt.ningunSaldo,true); hueco(c,nada,true);
  for(const [s,centimos] of [[con({},CALLA(),banco('Revolut',cuenta('r1',null,400))),40000-300000],[con({accounts:[aMano({ent:'efectivo'})]},CALLA()),50000-300000]]){
    sabe(inicio(c,s),centimos,false,dos); assert.ok(conHueco(c,s).length>0);
  }
  const antes=lee(c,vacio(c,{debts:[deuda(3000)]}),[LEE()]);
  sabe(inicio(c,lee(c,antes,[CALLA()])),TODO-300000,false);   // ya leídas: vale su último saldo
},[['&& !(s.obAccounts||[]).length && (s.accounts','&& (s.accounts'],['.every(cuentaSinLeer)','.every(function(){ return true; })'],
  ['sinLeer:true,unknown:ninguno}','sinLeer:true,unknown:true}'],
  ['{fxMissing:fxMissingOf(state),sinLeer,','{fxMissing:fxMissingOf(state),sinLeer:[],']]],

['falta una con uso: sin gráfica aunque se conozcan las demás; falta una sin uso: la de siempre, y se dice',c=>{
  const uso=lee(c,vacio(c,{accounts:[{id:'c1',ent:'sabadell',name:'Con uso',value:0,role:'fijos'}],debts:[deuda(3000)]}),[banco(SAB,cuenta('u1',IB1)),banco('Revolut',cuenta('r1',null,400))]);
  sabe(inicio(c,uso),40000-300000,false,falta('sabadell',null,1)); hueco(c,inicio(c,uso),false);
  let pintan=0,vacias=0;
  for(let n=0;n<300;n++){
    const s=alAzar(c,n); s.obSinSaldo.push({aspsp:'Caja Inventada',ent:null,key:'t1'});
    if(!s.accounts.length&&!s.obAccounts.length){ hueco(c,inicio(c,s),true); vacias++; continue; }
    if(c.netWorthCompare(conHueco(c,s),'1m',c.netWorthDay(),0)) pintan++;
  }
  assert.ok(pintan>=100&&vacias>=5,'el azar tiene que dar de los dos casos: '+pintan+' y '+vacias);
},[['if(ninguno||(state.accounts||[]).some(cuentaSinLeer)) return','if(gaps.length) return'],['if(ninguno||(state.accounts||[]).some(cuentaSinLeer)) return','if(ninguno) return'],
  ['if(ninguno||(state.accounts||[]).some(','if((state.accounts||[]).some('],
  ['if(saldosSinLeer(state).length) gaps','if((state.accounts||[]).some(cuentaSinLeer)||ninguno) gaps']]],

['cuentas a cero con los gastos del mes: ni total, ni cierre, ni gráfica hasta que llega el saldo',c=>{
  const s=lee(c,conUso(c),[CALLA()]),i=inicio(c,s);
  assert.deepEqual(plano(i.tt.sinLeer),[falta('sabadell',null,2)]); assert.equal(i.tt.ningunSaldo,true); hueco(c,i,true);
  assert.deepEqual(plano(i.filas),[],'un cero sin leer no se guarda como cierre');
  const l=inicio(c,lee(c,s,[LEE()]));
  sabe(l,TODO,false); assert.equal(l.filas.length,2); assert.ok(l.serie.length>1);
},[['cuentaSinLeer(a)?null:+Number(shownAcc(a))','+Number(shownAcc(a))'],['if(saldosSinLeer(state).length) gaps','if(false) gaps']]],

['lo que decide si falta un saldo recalcula el total',c=>{
  const s=vacio(c),deps=x=>c.totalesDe(x,null,(f,d)=>d),a=deps(s);
  for(const cambio of [{obSinSaldo:[{}]},{settings:{...s.settings,obHidden:[{}]}},{settings:{...s.settings,brokersOn:['x']}},{lastTrSync:1},{lastTrCash:1}])
    assert.ok(deps({...s,...cambio}).some((v,i)=>v!==a[i]),'sin dependencia: '+JSON.stringify(cambio));
},[['state.obSinSaldo,(state.settings||{}).obHidden,','(state.settings||{}).obHidden,'],['.obHidden,(state.settings||{}).brokersOn,','.obHidden,'],
  ['(state.settings||{}).obHidden,(state.settings||{}).brokersOn,','(state.settings||{}).brokersOn,'],['.brokersOn,state.lastTrSync,state.lastTrCash,','.brokersOn,state.lastTrCash,'],['.brokersOn,state.lastTrSync,state.lastTrCash,','.brokersOn,state.lastTrSync,']]],

['con todo leído, 300 estados al azar dan el total, los cierres y la gráfica de la 4.26.311',c=>{
  let comparan=0;
  for(let n=0;n<300;n++){
    const s=alAzar(c,n),a=inicio(c,plano(s)),b=inicio(viejo,plano(s)),{sinLeer,ningunSaldo,...tt}=plano(a.tt);
    assert.deepEqual([sinLeer,ningunSaldo],[[],false],'estado '+n);
    if(!hayRecibo(s)){
      assert.deepEqual(tt,plano(b.tt),'totales del estado '+n);
      assert.deepEqual(plano(a.filas),plano(b.filas),'cierres del estado '+n);
      assert.deepEqual(plano([a.serie,a.serie.coverage,a.serie.fresh]),plano([b.serie,b.serie.coverage,b.serie.fresh]),'grafica del estado '+n);
    }else{
      // i547: no comparar saldos crudos con el motor que los proyectaba.
      const esperadas=plano(b.filas).map(f=>{ const cuenta=s.accounts.find(x=>"acc:"+x.id===f.key);return cuenta?{...f,value:saldoFixture(s,cuenta,f.value)}:f; });
      assert.deepEqual(plano(a.filas),esperadas,'cierres del estado '+n);
      s.accounts.forEach(x=>assert.equal(cent(tt.bankBal[x.ent]),cent(saldoFixture(s,x,b.tt.bankBal[x.ent])),'banco del estado '+n));
      assert.equal(tt.thisMonthSpent,b.tt.thisMonthSpent);
      assert.deepEqual(plano(a.serie.coverage),plano(b.serie.coverage),'cobertura sin cambios '+n);
      assert.equal(a.serie.fresh,b.serie.fresh);
    }
    if(c.netWorthCompare(a.serie,'1m',c.netWorthDay(),0)) comparan++;
  }
  assert.ok(comparan>=100,'el azar tiene que dar gráficas que comparan: '+comparan);
},[['cuentaSinLeer(a)?null:','a.balanceStale?null:'],['if(saldosSinLeer(state).length) gaps','if((state.obSinSaldo||[]).length) gaps']]],

// ---------- Lo que sale de este móvil: el hogar, el widget, la copia y la nube ----------
['el hogar manda que falta un saldo, sin banco ni importe, y la versión de antes lo ignora',c=>{
  const foto=(m,s)=>{const p=plano(m.buildHouseholdSnapshot(s,m.totalesDe(s,null,f=>f()),'a@b.c'));delete p.publishedAt;delete p.appVersion;return p;};
  const junta=(m,...fotos)=>plano(m.mergeHouseholdSnapshots(fotos.map((payload,i)=>({user_id:'p'+i,payload}))));
  const nada=foto(c,lee(c,conUso(c),[CALLA()])),algo=foto(c,lee(c,vacio(c),[LEE(),banco('Revolut',cuenta('r1'))])),todo=foto(c,lee(c,conUso(c),[LEE()]));
  assert.deepEqual([nada.sinLeer,nada.ningunSaldo,nada.accounts.map(a=>a.sinLeer)],[true,true,[true,true]]);
  assert.deepEqual([algo.sinLeer,'ningunSaldo' in algo],[true,false]);
  assert.ok(!/revolut/i.test(JSON.stringify(algo)),'no nombra una cuenta que la foto no enseña');
  // Con todo leído la foto es, letra a letra, la de la 4.26.311.
  for(let n=0;n<60;n++){
    const s=alAzar(c,n), actual=foto(c,plano(s)), anterior=foto(viejo,plano(s));
    if(!hayRecibo(s))assert.deepEqual(actual,anterior,'estado '+n);
    else assert.deepEqual(actual.accounts,anterior.accounts.map((a,i)=>({...a,value:saldoFixture(s,s.accounts[i],a.value)})),'saldo hogar '+n);
  }
  const j=junta(c,nada,algo,todo);
  assert.deepEqual([j.sinLeer,j.members.map(m=>[m.sinLeer,m.ningunSaldo])],[true,[[true,true],[true,false],[false,false]]]);
  assert.equal(junta(c,todo,foto(viejo,conUso(c))).sinLeer,false,'una foto de antes no dice que falte nada');
  const sin=({sinLeer,ningunSaldo,...p})=>p;
  assert.deepEqual(junta(viejo,nada,algo),junta(viejo,sin(nada),sin(algo)));
},[['sinLeer:(totals.sinLeer||[]).length?true:undefined','sinLeer:undefined'],['ningunSaldo:totals.ningunSaldo||undefined','ningunSaldo:undefined'],
  ['sinLeer:cuentaSinLeer(a)||undefined','sinLeer:undefined'],['sinLeer:p.sinLeer===true','sinLeer:false'],
  ['sinLeer:byMember.some(function(m){ return m.sinLeer; })','sinLeer:false']]],

['el widget no recibe el saldo de un banco con una cuenta sin leer',c=>{
  const manda=(m,s)=>plano(m.widgetDe(s,m.totalesDe(s,null,f=>f()),m.widgetBankOf(s),{remaining:120}));
  const una=()=>banco(SAB,cuenta('u1',IB1,1250.5),cuenta('u2',IB2));
  for(const link of [CALLA(),una()]) assert.deepEqual(manda(c,lee(c,conUso(c),[link])),{saldo:null,presupuesto:120,liquidez:null});
  // Falta la de otro banco, con uso o sin él: la suya va entera.
  const s=conUso(c); s.accounts.push({id:'r',ent:'revolut',name:'Otra',value:0,role:'fijos'});
  const otro=lee(c,s,[LEE(),banco('Revolut',cuenta('r1'),cuenta('r2'))]);
  faltan(c,otro,falta('revolut','Revolut',2)); assert.equal(manda(c,otro).saldo,TODO/100); assert.ok(manda(c,otro).liquidez>0);
  let con=0;
  for(let n=0;n<100;n++){
    const z=alAzar(c,n); z.settings.widgetBank='sabadell';
    const a=manda(c,plano(z)), antes=manda(viejo,plano(z)), cuenta=z.accounts.find(x=>x.ent==="sabadell");
    if(!cuenta||!Number.isFinite(cuenta.balSaldo)||!(Date.parse(cuenta.balanceAt)>0))assert.deepEqual(a,antes,'estado '+n);
    else{ assert.equal(cent(a.saldo),cent(saldoFixture(z,cuenta,antes.saldo)),'saldo widget '+n);assert.ok(a.liquidez>=0&&a.liquidez<=Math.max(0,a.saldo)+0.01); }
    if(a.saldo!=null) con++;
  }
  assert.ok(con>=30,'el azar tiene que dar saldos que mandar: '+con);
},[['trAccW&&!widgetSinLeer ? Math.round','trAccW ? Math.round'],['if(dailyEnt==null||widgetSinLeer) return null;','if(dailyEnt==null) return null;'],
  ['return a.ent===trAccW.ent&&cuentaSinLeer(a);','return cuentaSinLeer(a);']]],

['viaja en la copia y en la nube como `obAccounts`; una copia de antes no lo trae y no se inventa',c=>{
  const s=lee(c,vacio(c),[LEE(),banco('Revolut',cuenta('r1'))]),sube=plano(c.slimForCloud(s));
  assert.deepEqual([sube.obAccounts,sube.obSinSaldo],plano([s.obAccounts,s.obSinSaldo])); assert.equal(sube.obSinSaldo.length,1);
  assert.equal(c.validateBackupSnapshot(plano(s)).ok,true);
  for(const k of ['obAccounts','obSinSaldo']) for(const malo of ['x',{},[null]])
    assert.deepEqual(plano(c.validateBackupSnapshot({...plano(s),[k]:malo})),{ok:false,reason:'rows'},k);
  const {obSinSaldo,...vieja}=plano(s);
  assert.equal(c.validateBackupSnapshot(vieja).ok,true);
  // El camino de `loadState`: las listas que faltan las pone `seedFlows`, no `migrate`.
  const m=c.seedFlows(c.migrate(vieja)); assert.deepEqual(plano(m.obAccounts),plano(s.obAccounts)); assert.equal('obSinSaldo' in m,false); faltan(c,m);
},[['"shared","obAccounts","obSinSaldo"]','"shared","obAccounts"]'],['delete c._stateSync;delete c._sinBase;','delete c._stateSync;delete c.obSinSaldo;delete c._sinBase;'],
  ['if(!s.obAccounts) s.obAccounts = [];','if(!s.obAccounts) s.obAccounts = []; if(!s.obSinSaldo) s.obSinSaldo = [];']]],

['dos móviles a la vez: lo que falta va con las cuentas de la misma lectura',c=>{
  const ob=(key,value)=>({key,aspsp:SAB,ent:'sabadell',value,cur:'EUR'}),F={aspsp:SAB,ent:'sabadell',key:'u2'},quieta=[ob('u1',100)];
  const est=(_savedAt,obAccounts,obSinSaldo)=>({_savedAt,_dataVer:6,obAccounts,...(obSinSaldo?{obSinSaldo}:{})});
  const une=(base,local,nube)=>{const e=plano(c.fusionarEstado3(c.estadoSyncBase(base),local,nube).estado);return [e.obAccounts.map(o=>o.value),e.obSinSaldo&&e.obSinSaldo.map(p=>p.key)];};
  const base=est(1,quieta,[F]),A=t=>est(t,[ob('u1',120)],[F]),B=t=>est(t,[ob('u1',110),ob('u2',50)],[]);
  // Los dos han leído el banco: vale entera la lectura más nueva. O está u2, o se dice que falta.
  assert.deepEqual(une(base,A(3),B(2)),[[120],['u2']]); assert.deepEqual(une(base,B(2),A(3)),[[120],['u2']]);
  assert.deepEqual(une(base,A(2),B(3)),[[110,50],[]]); assert.deepEqual(une(base,B(3),A(2)),[[110,50],[]]);
  // Solo ha leído uno, aunque el otro se guardara después.
  assert.deepEqual(une(base,est(9,quieta,[F]),B(2)),[[110,50],[]]);
  // Las mismas cuentas en los dos y uno apunta la que falta: llega al otro.
  for(const antes of [[],undefined]) assert.deepEqual(une(est(1,quieta,antes),est(9,quieta,antes),est(2,quieta,[F])),[[100],['u2']]);
  assert.deepEqual(une(est(1,quieta),est(3,[ob('u1',120)]),est(2,quieta)),[[120],undefined]);   // no lo trae nadie
},[['if(k==="obSinSaldo"&&todas.has("obAccounts"))return;',''],['de(deLocal?fl:fn,x)','de(fl,x)'],['pon(f,elegir(f,val(base,f),fl,fn));','pon(f,localNewer?fl:fn);']]],
];

const viejo=carga(execFileSync('git',['show','b345289b278e2fa12c3437c3c223eeb139787b5e:public/index.html'],{cwd:fileURLToPath(root),encoding:'utf8',maxBuffer:8e6}).replace(/\r\n/g,'\n'));
const bueno=carga(html);
let muertos=0;
for(const [nombre,regla,mutantes] of reglas){
  regla(bueno);
  for(const [de,a] of mutantes){
    assert.equal(html.split(de).length,2,'el mutante toca un solo sitio real: '+de);
    assert.throws(()=>regla(carga(html.replace(de,()=>a))),assert.AssertionError,nombre+' · sigue vivo: '+de+' → '+a);
    muertos++;
  }
  console.log('PASS '+nombre);
}
console.log('saldos-sin-leer: '+reglas.length+' reglas, '+muertos+' mutantes muertos');
