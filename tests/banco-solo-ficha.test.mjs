// Fallo 4 de la 277: «tocar un banco → sincronizar» en Cartera leía TODOS los bancos. Ahora la
// ficha pide solo el suyo (`aspsps`), y la respuesta trae UN banco. Lo delicado es lo que NO
// viene: el extracto, las cuentas y los avisos de los demás bancos tienen que quedar idénticos.
// Antes, `flattenBankTx` tiraba el extracto de cualquier banco que no estuviera en la respuesta y
// `applyBankBalances` rehacía `obAccounts` solo con lo leído: una sync de un banco vaciaba el resto.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
const root=new URL('../',import.meta.url),read=f=>fs.readFileSync(new URL(f,root),'utf8');
const js=JSON.parse(read('src/build-order.json')).map(f=>read('src/modules/'+f)).join('\n');
const c=loadPureLogic(read('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js));
const clone=v=>JSON.parse(JSON.stringify(v));
let checks=0;
function check(name,fn){fn();checks++;console.log('PASS '+name);}

const dbLinks=[
  {aspsp_name:'Banco Sabadell',status:'active'},
  {aspsp_name:'Revolut',status:'active'},
  {aspsp_name:'CaixaBank',status:'active'},
  {aspsp_name:'ING',status:'pending'},
];
const bankTx=[
  {ent:'revolut',id:'RV-1',date:'2026-11-28',amount:12.5,merchant:'MERCADONA',note:'',card:true,status:'BOOK',acc:'ES22'},
  {ent:'revolut',id:'RV-2',date:'2026-11-20',amount:30,merchant:'GOOGLE*YOUTUBE',note:'',card:true,status:'PDNG',acc:'ES22'},
  {ent:'caixabank',id:'CX-1',date:'2026-11-15',amount:60,merchant:'ENDESA',note:'Recibo luz',card:false,status:'BOOK',acc:'ES33'},
  {ent:'sabadell',id:'SB-OLD',date:'2026-11-10',amount:8,merchant:'BAR',note:'',card:true,status:'BOOK',acc:'ES11'},
];
const obAccounts=[
  {key:'cx-1',ent:'caixabank',aspsp:'CaixaBank',iban:'ES33',name:'Cuenta corriente',value:321.45,cur:'EUR'},
  {key:'sb-2',ent:'sabadell',aspsp:'Banco Sabadell',iban:'ES12',name:'Ahorro',value:100,cur:'EUR'},
  {key:'rv-2',ent:'revolut',aspsp:'Revolut',iban:'ES23',name:'Hucha',value:40,cur:'EUR'},
];
const bankIssues=[{aspsp:'CaixaBank',ent:'caixabank',kind:'expired'},{aspsp:'Banco Sabadell',ent:'sabadell',kind:'expired'}];
// Respuesta del servidor filtrada: solo Sabadell, que ya vuelve a leer bien.
const links=[{aspsp:'Banco Sabadell',ok:true,accountPhases:1,accounts:[
  {uid:'sb-2',iban:'ES12',ok:true,balanceOk:true,balances:[{type:'ITAV',amount:'150.00',currency:'EUR'}],transactions:[
    {ext_id:'SB-NEW',date:'2026-12-01',amount:'4.20',merchant:'PANADERIA',status:'BOOK'},
  ]},
]}];

check('solo pide ese banco',()=>{
  const solo=c.bancoSoloDe(dbLinks,{ent:'sabadell'});
  assert.deepEqual(Array.from(solo.aspsps),['Banco Sabadell']);
  const porAspsp=c.bancoSoloDe(dbLinks,{aspsp:'caixabank'});
  assert.deepEqual(Array.from(porAspsp.aspsps),['CaixaBank'],'por nombre, sin distinguir mayúsculas');
  assert.equal(c.bancoSoloDe(dbLinks,{ent:'bbva'}),null,'sin enlace de ese banco: se lee todo, como siempre');
  assert.equal(c.bancoSoloDe(dbLinks,null),null);
});

check('el extracto de los demás bancos queda idéntico',()=>{
  const solo=c.bancoSoloDe(dbLinks,{ent:'sabadell'});
  const out=c.flattenBankTx(c.obSoloMarca(clone(links),solo),clone(bankTx));
  const otros=e=>Array.from(out.filter(x=>x.ent===e),x=>JSON.stringify(x));
  assert.deepEqual(otros('revolut'),bankTx.filter(x=>x.ent==='revolut').map(x=>JSON.stringify(x)));
  assert.deepEqual(otros('caixabank'),bankTx.filter(x=>x.ent==='caixabank').map(x=>JSON.stringify(x)));
  // El leído se sustituye por lo que manda el banco, igual que en una sync completa.
  assert.deepEqual(Array.from(out.filter(x=>x.ent==='sabadell'),x=>x.id),['SB-NEW']);
  // Segunda vía: sin `solo` (lectura de todos) el banco ausente sí se quita, que es lo correcto ahí.
  assert.equal(c.flattenBankTx(clone(links),clone(bankTx)).filter(x=>x.ent!=='sabadell').length,0);
});

check('las cuentas de los demás bancos quedan idénticas y en su sitio',()=>{
  const solo=c.bancoSoloDe(dbLinks,{ent:'sabadell'});
  const s={accounts:[],obAccounts:clone(obAccounts),expenses:[],settings:{}};
  const r=c.applyBankBalances(s,c.obSoloMarca(clone(links),solo));
  const keys=Array.from(r.state.obAccounts,o=>o.key);
  assert.deepEqual(keys,['cx-1','sb-2','rv-2'],'mismo orden');
  assert.deepEqual(clone(r.state.obAccounts[0]),obAccounts[0]);
  assert.deepEqual(clone(r.state.obAccounts[2]),obAccounts[2]);
  assert.equal(r.state.obAccounts[1].value,150,'el leído trae su saldo nuevo');
});

check('los avisos de los demás bancos siguen; el del leído se va',()=>{
  const solo=c.bancoSoloDe(dbLinks,{ent:'sabadell'});
  const db=dbLinks.filter(l=>solo.set[l.aspsp_name.toLowerCase()]);
  const out=c.bankIssuesTrasLeer(clone(bankIssues),c.obSoloMarca(clone(links),solo),db);
  assert.deepEqual(JSON.parse(JSON.stringify(out)),[bankIssues[0]]);
  // El ING pendiente no se cuela como aviso nuevo: no se leyó.
  assert.ok(!out.some(i=>i.aspsp==='ING'));
});

console.log(checks+' checks');
