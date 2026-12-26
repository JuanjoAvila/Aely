import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
import {paymentFixture} from './fixtures/payment-ui.mjs';
const root=new URL('../',import.meta.url),source=f=>fs.readFileSync(new URL(f,root),'utf8');
const order=JSON.parse(source('src/build-order.json'));
const mutation=process.env.PRESENTATION_MUTANT?JSON.parse(fs.readFileSync(process.env.PRESENTATION_MUTANT,'utf8')):null;
let mutated=false;
const code=file=>{let s=source(file);if(mutation&&file===mutation.file){assert(s.includes(mutation.from));s=s.replace(mutation.from,mutation.to);mutated=true;}return s;};
const modules=new Map(order.map(f=>[f,code('src/modules/'+f)]));
const c=loadPureLogic(source('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>[...modules.values()].join('\n')));
vm.runInNewContext(modules.get('14-v4-screens.js'),c);
if(mutation)assert(mutated);
c.Date=class extends Date{constructor(...a){super(...(a.length?a:['2026-10-18T12:00:00+02:00']));}};
c.React.createElement=(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)});
const text=n=>n==null||typeof n==='boolean'?'':typeof n==='object'?(n.children||[]).map(text).join(' '):String(n);
const nodes=n=>n&&typeof n==='object'?[n,...(n.children||[]).flatMap(nodes)]:[];
const find=(n,id)=>nodes(n).find(x=>x.props['data-testid']===id);
const translate=key=>vm.runInNewContext('t('+JSON.stringify(key)+')',c);
const totals={curMonth:10,curYear:2026,today:18,mainBank:'sabadell',bankBal:{sabadell:800},minByBank:{sabadell:758},minDayByBank:{sabadell:25}};
let checks=0;function check(name,fn){fn();checks++;console.log('PASS '+name);}
for(const kind of ['debt','receipt'])check('R1 explicit '+kind+' mismatched, missing, absent and validated',()=>{
  const s=paymentFixture(kind==='debt'?'linked-debt':'receipt'),e=s.expenses[0],field=kind==='debt'?'debtId':'reciboId',name=kind==='debt'?s.debts[0].name:s.fixed[0].name,k=kind==='debt'?'debt':'fixed';
  const valid=c.expensePaymentRelationUI(s,e);assert.equal(c.expensePaymentLabelUI(s,e,k,valid),name);
  if(kind==='receipt')e.reciboId=s.fixed[0].id;
  e.amount=kind==='debt'?197.50:30.49;
  assert.equal(c.expensePaymentRelationUI(s,e),null);
  const before=JSON.stringify(s);assert.equal(c.expensePaymentLabelUI(s,e,k,null),name+' · sin confirmar');assert.equal(JSON.stringify(s),before);
  e[field]='missing';assert.equal(c.expensePaymentLabelUI(s,e,k,null),'—');
  delete e[field];assert.equal(c.expensePaymentLabelUI(s,e,k,null),'No');
});
for(const lang of ['es','en','ca']){
  vm.runInNewContext('CURLANG='+JSON.stringify(lang),c);
  const txt={es:['Por pagar','No suma en lo que queda por pagar.','Por confirmar · 1','Todo pagado, salvo 1 cargo por confirmar.','Todo pagado, salvo 2 cargos por confirmar.'],en:['To pay','Doesn\'t count in what\'s left to pay.','To confirm · 1','Everything paid, except 1 charge awaiting confirmation.','Everything paid, except 2 charges awaiting confirmation.'],ca:['Per pagar','No suma en el que queda per pagar.','Per confirmar · 1','Tot pagat, excepte 1 càrrec per confirmar.','Tot pagat, excepte 2 càrrecs per confirmar.']}[lang];
  check('A1 overdue receipt retains unconfirmed status '+lang,()=>{
    // Modo normal = PlanRecibos (v6): el recibo vencido sin cargo NO se da por pagado ni por pendiente,
    // vive en «Para revisar» con su estado explícito (antes PlanBills pintaba el banco en la fila).
    const s=paymentFixture('debt'),tree=c.PlanRecibos({state:s,totals,manageOpen:false,setManageOpen(){},setManageEdit(){},showToast(){}});
    const row=nodes(find(tree,'plan-review')).find(n=>/v4-charge/.test(n.props.className||'')&&text(n).includes('Luz'));
    // Por diseño la fila ya no repite «No ha llegado» (la sección lo dice y la fila enseña cuándo tocaba); el motivo sigue entero en el aria-label.
    assert(row);assert(row.props['aria-label'].includes(translate('pr6_no_llegado')));assert.equal(row.props['data-review'],'late');assert(!text(find(tree,'plan-due')).includes('Luz'));
  });
  check('A2 known negative balance precedes all-paid phrase '+lang,()=>{
    const s=paymentFixture('debt');s.fixed=[];s.accounts[0].value=-80;
    const before=JSON.stringify(s),tree=c.PlanTab({state:s,totals:{...totals,bankBal:{sabadell:-80},minByBank:{sabadell:-80}},simple:true});
    assert(text(tree).includes('-80'));assert(!text(tree).includes(txt[3]));assert.equal(JSON.stringify(s),before);
  });
  check('A3 simple departures remain grouped with accurate hint '+lang,()=>{
    const s=paymentFixture('debt');s.flows=[{id:'transfer',kind:'transfer',name:'Movimiento previsto',from:'sabadell',to:'trade_republic',amount:100,day:25}];
    const before=JSON.stringify(s),tree=c.PlanBills({state:s,totals,simple:true}),due=find(tree,'plan-due');
    assert(text(due).includes(translate('v4_aun_saldra')));assert(text(due).includes('Movimiento previsto'));
    assert(text(due).includes(translate('v4_payment_mixed_hint')));assert(!find(tree,'plan-transfers'));
    assert.equal(JSON.stringify(s),before);
  });
  check('R2 distinct scopes, bank and separate count '+lang,()=>{
    const s=paymentFixture('debt');s.flows=[{id:'transfer',kind:'transfer',name:'Transferencia prevista',from:'sabadell',to:'revolut',amount:100,day:25}];
    const before=JSON.stringify(s),pack=JSON.stringify(c.planChargesMonth(s,10,2026,18));
    // Modo normal = PlanRecibos (v6): «Para revisar» sustituye a «Por confirmar» y sus textos largos.
    const tree=c.PlanRecibos({state:s,totals,manageOpen:false,setManageOpen(){},setManageEdit(){},showToast(){}}),pending=find(tree,'plan-due'),review=find(tree,'plan-review');
    assert(text(pending).includes(txt[0]));assert(text(review).includes(translate('pr6_revisar')));assert(text(review).includes(translate('pr6_sin_cargo')));
    assert(!text(pending).includes('Transferencia prevista'));assert(!text(review).includes('Transferencia prevista'));assert(text(find(tree,'plan-transfers')).includes('Transferencia prevista'));
    const row=nodes(review).find(n=>/v4-charge/.test(n.props.className||'')&&text(n).includes('Prestamo'));
    assert(row);assert(text(row).includes(translate('pr6_sin_cargo')));
    assert.equal(JSON.stringify(c.planChargesMonth(s,10,2026,18)),pack);assert.equal(JSON.stringify(s),before);
  });
  for(const count of [1,2])check('R3 complete singular/plural '+lang+' '+count,()=>{
    const s=paymentFixture('debt');s.fixed=[];if(count===2)s.debts.push({...s.debts[0],id:'second',name:'Segunda'});
    const tree=c.PlanTab({state:s,totals,simple:true});assert(text(tree).includes(txt[count===1?3:4]));
  });
  check('R3 actual unpaid and fully paid remain distinct '+lang,()=>{
    const unpaid=paymentFixture('debt');const a=text(c.PlanTab({state:unpaid,totals,simple:true}));assert(!a.includes(txt[3]));
    const paid=paymentFixture('linked-debt');paid.fixed=[];const b=text(c.PlanTab({state:paid,totals,simple:true}));assert(!b.includes(txt[3]));
    assert(b.includes(vm.runInNewContext('tf("v4_plan_state_all_paid",{x:eur0(800),bank:"Sabadell"})',c)));
  });
}
console.log(checks+' presentation checks passed');
