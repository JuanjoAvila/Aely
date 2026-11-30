// Quitar una cuenta del banco en la ficha (30/11/2026): el sync no la devuelve y los movimientos se quedan.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
const root=new URL('../',import.meta.url),read=f=>fs.readFileSync(new URL(f,root),'utf8');
const js=JSON.parse(read('src/build-order.json')).map(f=>read('src/modules/'+f)).join('\n');
const c=loadPureLogic(read('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js));
const base={accounts:[{id:'sb',ent:'sabadell',name:'Nómina',value:900,role:'fijos',bankIban:'ES00'}],
  obAccounts:[{key:'rv-joint',ent:'revolut',aspsp:'Revolut',iban:'LT01',name:'Conjunta',value:40,cur:'EUR'}],
  expenses:[{id:'x1',date:'2026-08-06T12:00:00.000Z',merchant:'Bizum',amount:-100,category:'ingreso',source:'ob',ent:'revolut'}],
  fixed:[],debts:[],oneoffs:[],flows:[],settings:{}};
const revolut={aspsp:'Revolut',ok:true,accounts:[{uid:'rv-joint',iban:'LT01',name:'Conjunta',ok:true,balances:[{type:'CLBD',amount:55,currency:'EUR'}]}]};

// 1) Sin marca, el sync rehace la extra (lo que hacía volver la cuenta).
assert.equal(c.applyBankBalances(base,[revolut]).state.obAccounts.length,1,'sin marca la extra sigue llegando');
// 2) Quitada: fuera de obAccounts, marcada, y los movimientos intactos.
const q=c.removeObAccount(base,'rv-joint');
assert.equal(q.obAccounts.length,0);
assert.deepEqual(JSON.parse(JSON.stringify(q.settings.obHidden)),[{key:'rv-joint',iban:'LT01',ent:'revolut'}]);
assert.equal(q.expenses,base.expenses,'quitar no toca los movimientos');
// 3) El siguiente sync no la trae, ni caducada.
assert.equal(c.applyBankBalances(q,[revolut]).state.obAccounts.length,0,'el sync no la devuelve');
assert.equal(c.applyBankBalances(Object.assign({},q,{obAccounts:base.obAccounts}),[{aspsp:'Revolut',ok:false,expired:true}]).state.obAccounts.length,0,'ni como caducada');
// 4) Una con rol quitada (Sabadell) tampoco reaparece como extra, ni aunque el uid cambie (casa por IBAN).
const sinSab=c.hideBankAccount(Object.assign({},base,{accounts:[]}),{key:null,iban:'ES00',ent:'sabadell'});
const sab={aspsp:'Banco de Sabadell',ok:true,accounts:[{uid:'u-otro',iban:'ES00',ok:true,balances:[{type:'CLBD',amount:910,currency:'EUR'}]}]};
assert.equal(c.applyBankBalances(sinSab,[sab]).state.obAccounts.filter(o=>o.ent==='sabadell').length,0);
// 5) Marcar dos veces no duplica.
assert.equal(c.hideBankAccount(q,{key:'rv-joint',iban:'LT01',ent:'revolut'}),q);
console.log('ob-quitar-cuenta: 5 casos OK');
