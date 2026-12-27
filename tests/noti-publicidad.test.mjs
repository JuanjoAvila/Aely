// Fallo 5 de la 277: la noti de TR «Invita a tus amigos… obtén un 4,07 % TAE» acabó como gasto de
// 4,07 €. El servidor ya la descarta; aquí se comprueba que el que ya se coló se retira al bajar
// los gastos (con lápida, para que el pull no lo resucite) y que no se toca nada más.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
const root=new URL('../',import.meta.url),read=f=>fs.readFileSync(new URL(f,root),'utf8');
const js=JSON.parse(read('src/build-order.json')).map(f=>read('src/modules/'+f)).join('\n');
const c=loadPureLogic(read('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js));
let checks=0;
function check(name,fn){fn();checks++;console.log('PASS '+name);}

const promo={id:'n1',source:'macrodroid',ent:'trade_republic',date:'2026-12-02',amount:4.07,merchant:'Invita a tus amigos. Obtén un 4,07 % TAE.',category:'otros'};
const reales=[
  {id:'n2',source:'macrodroid',ent:'trade_republic',date:'2026-12-02',amount:29.99,merchant:'GOOGLE*YOUTUBE',category:'ocio'},
  {id:'n3',source:'macrodroid',ent:'trade_republic',date:'2026-12-01',amount:4.07,merchant:'BAR GANADEROS',category:'restaurantes'},
  {id:'n4',source:'wallet',ent:'trade_republic',date:'2026-12-01',amount:8,merchant:'TIN TIN SHOP',category:'compras'},
  // Del banco o a mano no se tocan nunca, aunque el texto se parezca.
  {id:'b1',source:'ob',ent:'trade_republic',date:'2026-12-01',amount:4.07,merchant:'Invita a tus amigos 4 % TAE',category:'otros'},
  {id:'m1',date:'2026-12-01',amount:4.07,merchant:'Invita a tus amigos 4 % TAE',category:'otros'},
];

check('la publicidad que se coló se retira, con lápida',()=>{
  const s={expenses:[promo].concat(reales),deleted:[]};
  const r=c.quitaPublicidadNoti(s);
  assert.deepEqual(Array.from(r.quitados,e=>e.id),['n1']);
  assert.deepEqual(Array.from(r.state.expenses,e=>e.id),reales.map(e=>e.id));
  assert.ok(r.state.deleted.includes(c.expenseDeletionKey(promo)),'lápida: el pull no la resucita');
  assert.ok(r.state.deletedAt[c.expenseDeletionKey(promo)]>0,'con hora: se puede levantar');
});

check('sin publicidad, el mismo estado (no reescribe el histórico)',()=>{
  const s={expenses:reales.slice()};
  const r=c.quitaPublicidadNoti(s);
  assert.equal(r.state,s); assert.equal(r.quitados.length,0);
});

check('lo llama el pull de gastos y lo borra también en la nube',()=>{
  const main=read('src/modules/11-app-main.js');
  assert.match(main,/const promo=quitaPublicidadNoti\(base\);/);
  assert.match(main,/borrarGastoNube\(e,"noti-publicidad"\)/);
  assert.match(main,/reconcileObDupes\(fixMovInvasion\(promo\.state\),prev\)/);
});
console.log(checks+' checks');
