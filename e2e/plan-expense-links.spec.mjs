import {test,expect} from '@playwright/test';
import {seedLoggedInDashboard,dismissNews,gastosAbreGasto,esperaNubeQuieta} from './fixtures.mjs';
import {paymentFixture} from '../tests/fixtures/payment-ui.mjs';

// La métrica de uso (`tab_gastos`, una vez por sesión) no es una escritura de pagos: el espía
// la ignora para no depender de si cae antes o después de la foto (beta 170).
async function openRound2(page,state,settings={}){
  await page.clock.install({time:new Date('2026-10-18T12:00:00+02:00')});
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await seedLoggedInDashboard(page,{...state,lastBackup:'2026-10-18',__seedOnce:true,settings:{autoPrices:false,theme:'green',lang:'es',expenseBanks:['sabadell'],...settings}});
  await page.addInitScript(()=>{
    const descriptor=Object.getOwnPropertyDescriptor(window,'supabase');window.__paymentWrites=[];
    Object.defineProperty(window,'supabase',{...descriptor,set(lib){descriptor.set(lib);const mock=descriptor.get();if(!mock)return;
      const create=mock.createClient;mock.createClient=function(...args){const client=create(...args),from=client.from.bind(client);
        client.from=function(table){const q=from(table);for(const method of ['insert','update','upsert','delete'])if(q[method]){const original=q[method];q[method]=function(...args){if(table!=='app_events')window.__paymentWrites.push({table,method});return original.apply(this,args);};}return q;};return client;};}});
  });
  await page.goto('/');await expect(page.locator('.botnav')).toBeVisible();await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);await page.clock.runFor(6000);await esperaNubeQuieta(page);
  await page.evaluate(()=>{window.__paymentWrites=[];window.__paymentBefore=JSON.stringify(mcLoadRaw(mcStateKey()));});
}
async function unchangedRound2(page){
  expect(await page.evaluate(()=>JSON.stringify(mcLoadRaw(mcStateKey()))===window.__paymentBefore)).toBe(true);
  expect(await page.evaluate(()=>window.__paymentWrites)).toEqual([]);
}
for(const kind of ['debt','receipt'])for(const missing of [false,true])test('R1 '+kind+' explicit '+(missing?'missing ID':'amount mismatch'),async({page})=>{
  const s=paymentFixture(kind==='debt'?'linked-debt':'receipt'),e=s.expenses[0];
  if(kind==='debt')e.amount=197.50;
  else {e.reciboId=s.fixed[0].id;e.amount=30.49;}
  if(missing)e[kind==='debt'?'debtId':'reciboId']='missing-synthetic';
  await openRound2(page,s);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page,e.merchant);
  const row=page.locator('.v4-exp-sheet').getByTestId(kind==='debt'?'exp-debt':'exp-receipt');
  await expect(row.locator('.value')).toHaveText(missing?'—':(kind==='debt'?s.debts[0].name:s.fixed[0].name)+' · sin confirmar');
  if(kind==='debt'&&!missing){await row.click();await expect(page.getByTestId('exp-cuota-de').locator('.v4-chip.on')).toContainText(s.debts[0].name);}
  expect(await page.evaluate(()=>{const s=mcLoadRaw(mcStateKey());return expensePaymentRelationUI(s,s.expenses[0]);})).toBeNull();
  await unchangedRound2(page);
});
const round2Text={
  es:{due:'Por pagar',outside:'No suma en lo que queda por pagar.',pending:'Por confirmar · 1',one:'Todo pagado, salvo 1 cargo por confirmar.',many:'Todo pagado, salvo 2 cargos por confirmar.'},
  en:{due:'To pay',outside:'Doesn\'t count in what\'s left to pay.',pending:'To confirm · 1',one:'Everything paid, except 1 charge awaiting confirmation.',many:'Everything paid, except 2 charges awaiting confirmation.'},
  ca:{due:'Per pagar',outside:'No suma en el que queda per pagar.',pending:'Per confirmar · 1',one:'Tot pagat, excepte 1 càrrec per confirmar.',many:'Tot pagat, excepte 2 càrrecs per confirmar.'}
};
for(const lang of ['es','en','ca']){
  test('A3 simple title and grouped transfers '+lang,async({page})=>{
    const s=paymentFixture('debt');s.flows=[{id:'transfer',kind:'transfer',name:'Movimiento previsto',from:'sabadell',to:'trade_republic',amount:100,day:25}];
    await openRound2(page,s,{lang,simpleMode:true});await page.locator('.botnav-tab[data-tour="plan"]').click();
    const due=page.getByTestId('plan-due');
    await expect(due.locator('.v4-section-h')).toHaveText(await page.evaluate(()=>t('v4_aun_saldra')));
    await expect(due).toContainText('Movimiento previsto');await expect(page.getByTestId('plan-transfers')).toHaveCount(0);
    await expect(due).toContainText(await page.evaluate(()=>t('v4_payment_mixed_hint')));
    if(lang==='ca')await expect(page.getByTestId('plan-unconfirmed')).toContainText('No compta');
    await unchangedRound2(page);
  });
  test('R2 separate remaining and confirmation '+lang,async({page},info)=>{
    const s=paymentFixture('debt'),txt=round2Text[lang];await openRound2(page,s,{lang});
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    // v6: lo pagado solo por calendario va a «Para revisar» con su motivo (antes «Por confirmar»).
    const plan=page.locator('div[data-seg="recibos"]'),pending=page.getByTestId('plan-review');
    // El rótulo basta: sin la línea de ayuda que llevaba «Por pagar» (petición del dueño, 26/10).
    const due=page.getByTestId('plan-due');
    await expect.soft(due.locator('.v4-section-h > span')).toHaveText(txt.due);await expect.soft(due.locator(':scope > .ph')).toHaveCount(0);
    await expect.soft(pending.locator('.pr6-sec-h')).toContainText(await page.evaluate(()=>t('pr6_revisar')));
    await expect.soft(pending.locator('[data-review="unconf"]')).toHaveCount(1);
    const row=pending.locator('.v4-charge[data-review="unconf"]');await expect.soft(row.locator('.sub')).toHaveText(await page.evaluate(()=>t('pr6_sin_cargo')));
    await expect(row).toContainText('197');await expect(plan.locator('.v4-card-hero .serif')).toContainText('42');
    await pending.screenshot({path:info.outputPath('confirmation.png')});await unchangedRound2(page);
  });
  for(const count of [1,2])test('R3 complete summary '+lang+' '+count,async({page},info)=>{
    const s=paymentFixture('debt');s.fixed=[];
    // Un importe distinto evita que el arranque vincule el cargo existente a la segunda deuda.
    if(count===2)s.debts.push({...s.debts[0],id:'second-debt',name:'Segunda deuda sintetica',monthly:153});
    await openRound2(page,s,{lang,simpleMode:true});await page.locator('.botnav-tab[data-tour="plan"]').click();
    expect(await page.evaluate(()=>{const s=mcLoadRaw(mcStateKey()),pack=planChargesMonth(s,10,2026,18),confirmed=paymentEvidenceUI(s,2026,10,18).confirmed;return pack.paidBills.filter(x=>!confirmed[x.id]).length;})).toBe(count);
    await expect(page.locator('.v4-plan-cover-simple')).toContainText(count===1?round2Text[lang].one:round2Text[lang].many);
    await page.locator('.v4-plan-cover-simple').screenshot({path:info.outputPath('cover.png')});
    await unchangedRound2(page);
  });
}

for(const kind of ['debt','receipt','linked-debt'])test(kind+' payment evidence agrees in Plan and detail',async({page},info)=>{
  test.info().annotations.push({type:'own-clock'});
  await page.clock.install({time:new Date('2026-10-18T12:00:00+02:00')});
  const state=paymentFixture(kind);
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await seedLoggedInDashboard(page,{...state,lastBackup:'2026-10-18',__seedOnce:true,settings:{autoPrices:false,theme:'green',lang:'es',expenseBanks:['sabadell']}});
  await page.addInitScript(()=>{
    const descriptor=Object.getOwnPropertyDescriptor(window,'supabase');
    window.__paymentWrites=[];
    Object.defineProperty(window,'supabase',{...descriptor,set(lib){
      descriptor.set(lib);const mock=descriptor.get();if(!mock)return;
      const create=mock.createClient;mock.createClient=function(...args){
        const client=create(...args),from=client.from.bind(client);
        client.from=function(table){const q=from(table);for(const method of ['insert','update','upsert','delete'])if(q[method]){
          const original=q[method];q[method]=function(...args){if(table!=='app_events')window.__paymentWrites.push({table,method});return original.apply(this,args);};
        }return q;};return client;
      };
    }});
  });
  await page.goto('/');await expect(page.locator('.botnav')).toBeVisible();
  await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);
  await page.clock.runFor(6000);await esperaNubeQuieta(page);
  // Capture after startup reconciliation. Opening these views must not persist anything.
  const before=await page.evaluate(()=>JSON.stringify(mcLoadRaw(mcStateKey())));
  await page.evaluate(()=>{window.__paymentWrites=[];});
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('.botnav-tab.active')).toHaveAttribute('data-tour','plan');
  const name=kind==='receipt'?state.fixed[0].name:state.debts[0].name;
  const row=page.locator('div[data-seg="recibos"] .v4-charge').filter({hasText:name});
  // v6: lo pagado vive plegado en «Ya pagados»; se despliega como lo haría la persona.
  if(kind!=='debt')await page.locator('div[data-seg="recibos"] [data-testid="plan-paid"] .pr6-paid-h').click();
  // «Para revisar» enseña solo la primera fila: el resto se despliega con «Ver los N», como lo haría la persona.
  if(kind==='debt'){const more=page.locator('div[data-seg="recibos"] [data-testid="plan-review"] .pr6-more');if(await more.count()&&await more.first().getAttribute('aria-expanded')==='false')await more.first().click();}
  await expect(row).toBeVisible();await expect(row).toContainText(kind==='receipt'?'29,99':'197,00');
  await expect(row).toBeInViewport({ratio:0.9});
  if(kind==='debt'){
    await expect.soft(row).not.toHaveClass(/v4-paid/);
    await expect.soft(row.locator('.sub')).toHaveText('Sin cargo del banco');
    await expect.soft(page.getByTestId('plan-review').locator('[data-review="unconf"]')).toContainText(name);
    await expect.soft(row).not.toContainText('✓');
  }else await expect.soft(row).toHaveClass(/v4-paid/);
  await row.screenshot({path:info.outputPath('plan-row.png')});
  await page.screenshot({path:info.outputPath('plan.png')});
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page,state.expenses[0].merchant);
  const sheet=page.locator('.v4-exp-sheet');await expect(sheet).toBeVisible();
  if(kind==='receipt')await expect.soft(page.getByTestId('exp-receipt-value')).toHaveText(name);
  else if(kind==='linked-debt')await expect.soft(sheet.getByTestId('exp-debt-value')).toHaveText(name);
  // Sin cuota el chip no lleva valor (antes decía «No»): solo su nombre.
  else {await expect.soft(sheet.getByTestId('exp-debt-value')).toHaveCount(0);await expect.soft(sheet.getByTestId('exp-debt')).toContainText('Deuda');}
  await expect.soft(sheet).not.toContainText('Esto no suma en tu efectivo');
  if(kind==='receipt'){await page.getByTestId('exp-receipt').click();await expect(page.getByTestId('exp-receipt-value')).toHaveText(name);}
  await page.screenshot({path:info.outputPath('detail.png')});
  expect(await page.evaluate(()=>JSON.stringify(mcLoadRaw(mcStateKey())))).toBe(before);
  expect(await page.evaluate(()=>window.__paymentWrites)).toEqual([]);
});

test('confirmed withdrawal retains cash warning',async({page})=>{
  await page.clock.install({time:new Date('2026-10-18T12:00:00+02:00')});
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const state=paymentFixture('debt');Object.assign(state.expenses[0],{category:'traspaso',withdrawalConfirmedAt:Date.parse('2026-10-17T12:00:00Z')});
  await seedLoggedInDashboard(page,{...state,lastBackup:'2026-10-18',settings:{autoPrices:false,lang:'es',expenseBanks:['sabadell']}});
  await page.goto('/');await expect(page.locator('.botnav')).toBeVisible();await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page,state.expenses[0].merchant);
  await expect(page.locator('.v4-exp-sheet')).toContainText('Esto no suma en tu efectivo');
});

for(const lang of ['es','en','ca'])test('simple Plan calendar label '+lang,async({page},info)=>{
  await page.clock.install({time:new Date('2026-10-18T12:00:00+02:00')});
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const state=paymentFixture('debt');state.fixed=[];
  await seedLoggedInDashboard(page,{...state,lastBackup:'2026-10-18',__seedOnce:true,settings:{autoPrices:false,lang,simpleMode:true,theme:'green',expenseBanks:['sabadell']}});
  await page.goto('/');await expect(page.locator('.botnav')).toBeVisible();await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const pending=page.getByTestId('plan-unconfirmed');
  await expect(pending).toContainText(round2Text[lang].pending);await expect(pending).not.toContainText('✓');
  await expect(page.locator('.v4-plan-cover-simple')).toContainText(round2Text[lang].one);
  await expect(page.locator('.v4-paid-fold')).toHaveCount(0);
  await pending.screenshot({path:info.outputPath('pending.png')});
});

// INC-1810-04 (YouTube Premium, rechazos de beta 4.26.145 y 4.26.148): «no deja enlazarlo». Abrir no escribe;
// el enlace solo existe tras pulsar y confirmar, y entonces Plan y la ficha lo cuentan igual.
// `overdue`: vencido por calendario, sin paidYm ni prueba, con un cargo del mismo comercio (4.26.148).
for(const kind of ['marked','calendar','overdue'])test('INC-1810-04 '+kind+' charge can be linked by the user',async({page})=>{
  const s=paymentFixture();s.bankTx=[];delete s.fixed[0].paymentProofs;s.expenses[0].amount=30.49;
  if(kind==='marked')s.expenses[0].reciboId=s.fixed[0].id;else if(kind==='calendar')Object.assign(s.fixed[0],{paidYm:24322,paidDay:10});
  await openRound2(page,s);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('div[data-seg="recibos"] .v4-charge').filter({hasText:'YouTube Premium'})).not.toHaveClass(/v4-paid/);
  if(kind==='calendar')await expect(page.getByTestId('plan-review').locator('[data-review="unconf"]')).toContainText('YouTube Premium');
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page,'YOUTUBE PREMIUM');
  if(kind==='marked')await expect(page.getByTestId('exp-receipt-value')).toHaveText('YouTube Premium · sin confirmar');
  else {await expect(page.getByTestId('exp-receipt-value')).toHaveCount(0);await expect(page.getByTestId('exp-receipt')).toContainText('Recibo');}
  if(kind==='marked')await page.getByTestId('exp-recibo-si').click();
  else{await page.getByTestId('exp-receipt').click();await page.getByTestId('exp-receipt-receipt-synthetic').click();}
  const confirm=page.locator('.askback');
  await expect(confirm).toContainText('30,49');await expect(confirm).toContainText('29,99');
  await unchangedRound2(page);
  await confirm.locator('button.btn-primary').click();
  await expect(page.getByTestId('exp-receipt-value')).toHaveText('YouTube Premium');
  await expect(page.getByTestId('exp-recibo-si')).toHaveCount(0);
  await page.locator('.v4-exp-sheet .v4-ficha-done').click();
  // El guardado va con retardo: se espera a que llegue, sin adelantar el reloj.
  await expect.poll(()=>page.evaluate(()=>{const f=mcLoadRaw(mcStateKey()).fixed[0],p=f.paymentProofs&&f.paymentProofs[24322];return [p?p.kind:null,f.paidYm||null];})).toEqual(['expense',kind==='calendar'?24322:null]);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('div[data-seg="recibos"] .v4-paid').filter({hasText:'YouTube Premium'})).toHaveCount(1);
});

// Diagnóstico de «Paga un recibo» (INC-1810-04): su APK release no deja leer el estado local.
// Solo en beta; el texto lleva la cola de las cuentas, nunca la cuenta entera ni otros gastos.
for(const channel of ['beta','stable'])test('receipt diagnostics only on beta · '+channel,async({page})=>{
  const iban='ES7600810000000000001234';
  const s=paymentFixture();delete s.fixed[0].paymentProofs;
  Object.assign(s.expenses[0],{obAcc:iban});s.bankTx[0]={...s.bankTx[0],id:'OTHER-REF',acc:iban};
  s.expenses.push({id:'other-expense',date:'2026-10-05',merchant:'OTRO COMERCIO',amount:123.45,ent:'sabadell',category:'otros',source:'manual'});
  // Otro recibo con su prueba BOOK: su referencia y su comercio no son de este cargo y no salen.
  const n={id:'netflix',name:'Netflix',amount:12.99,account:'sabadell',freq:'mes',day:5};s.fixed.push(n);
  n.paymentProofs={24322:{kind:'book',key:'sabadell|99887766554433221100X',identity:JSON.stringify(['sabadell','2026-10-05',12.99,'OTRO COMERCIO NETFLIX.COM']),date:'2026-10-05',bank:'sabadell',merchant:'OTRO COMERCIO NETFLIX.COM',amount:12.99,modelVersion:2,receiptId:n.id,receiptName:n.name,model:JSON.stringify([n.id,'sabadell',12.99,null])}};
  await page.addInitScript(ch=>{
    if(ch==='beta')localStorage.setItem('_mcChannel','beta');else localStorage.removeItem('_mcChannel');
    window.__copied=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(t){window.__copied.push(t);return Promise.resolve();}}});
  },channel);
  await openRound2(page,s);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page,'YOUTUBE PREMIUM');
  await page.getByTestId('exp-receipt').click();
  await expect(page.getByTestId('exp-receipt-options')).toBeVisible();
  const btn=page.getByTestId('exp-receipt-diag');
  if(channel!=='beta'){await expect(btn).toHaveCount(0);await unchangedRound2(page);return;}
  await expect(btn).toHaveText('Copiar datos para pedir ayuda');
  await btn.click();
  await expect.poll(()=>page.evaluate(()=>window.__copied.length)).toBe(1);
  const text=await page.evaluate(()=>window.__copied[0]);
  expect(text).toContain('RECIBO receipt-synthetic');expect(text).toContain('current:ref distinta en el extracto');
  expect(text).toContain('obAcc:…1234');expect(text).not.toContain(iban);expect(text).not.toMatch(/\d{12}/);
  expect(await page.evaluate(()=>{const s=mcLoadRaw(mcStateKey());return !!fixedPaymentProof(s,s.fixed.find(f=>f.id==='netflix'),2026,10,18);})).toBe(true);
  expect(text).toContain('RECIBO netflix');expect(text).toContain('(otro cargo)');
  expect(text).not.toContain('99887766554433221100X');expect(text).not.toContain('NETFLIX.COM');
  expect(text).not.toContain('123.45');expect(text).not.toContain('OTRO COMERCIO');
  await unchangedRound2(page);
});

// INC-1810-04 r3: la prueba BOOK guardada es de este cargo (misma referencia), pero el cargo
// renombrado se identifica por el texto del banco. Plan ✓ y la ficha tiene que decir lo mismo.
test('INC-1810-04 r3 BOOK proof of the renamed charge shows in the detail',async({page})=>{
  const s=paymentFixture(),x=s.expenses[0],ref='20261002213646522190S1',iban='ES0000000000000000008405';
  const f={id:'hs0ymqd4',name:'YouTube Premium ',amount:29.99,day:2,freq:'mes'};
  Object.assign(x,{date:'2026-10-02',amount:29.99,extId:ref,obAcc:iban,merchant:'YouTube Premium',obName:'COMPRA TARJ. 5402XXXXXXXX6013 GOOGLE*YOUTUBE-DUBLIN',category:'recibos'});
  s.bankTx=[];s.accounts[0].bankIban=iban;s.fixed=[f];
  const model=JSON.stringify(['hs0ymqd4','sabadell',29.99,null]);
  f.paymentProofs={24322:{kind:'book',key:'sabadell|'+ref,identity:JSON.stringify(['sabadell','2026-10-02',29.99,'YouTube Premium']),date:'2026-10-02',bank:'sabadell',merchant:'YouTube Premium',amount:29.99,modelVersion:2,receiptId:f.id,receiptName:f.name,model}};
  await openRound2(page,s);
  expect(await page.evaluate(()=>{const s=mcLoadRaw(mcStateKey());return !!fixedPaymentProof(s,s.fixed[0],2026,10,18);})).toBe(true);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('div[data-seg="recibos"] .v4-paid').filter({hasText:'YouTube Premium'})).toHaveCount(1);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page,'YouTube Premium');
  await expect(page.getByTestId('exp-receipt-value')).toHaveText('YouTube Premium');
  await unchangedRound2(page);
});

// INC-1810-04 r4: el cargo de tarjeta va fechado el día de la operación (2/10) y el BOOK de su
// misma referencia el de contabilización (5/10). Plan ✓; la ficha seguía en «No».
test('INC-1810-04 r4 BOOK booked days after the card charge shows in the detail',async({page})=>{
  const s=paymentFixture(),x=s.expenses[0],ref='20261002213646522190S1',iban='ES0000000000000000008405',name='COMPRA TARJ. 5402XXXXXXXX6013 GOOGLE*YOUTUBE-DUBLIN';
  const f={id:'hs0ymqd4',name:'YouTube Premium ',amount:29.99,day:2,freq:'mes'};
  Object.assign(x,{date:'2026-10-02',amount:29.99,extId:ref,obAcc:iban,merchant:'YouTube Premium',obName:name,category:'recibos'});
  s.bankTx=[{id:ref,ent:'sabadell',date:'2026-10-05',amount:29.99,merchant:name,status:'BOOK',acc:iban}];s.accounts[0].bankIban=iban;s.fixed=[f];
  const model=JSON.stringify(['hs0ymqd4','sabadell',29.99,null]);
  f.paymentProofs={24322:{kind:'book',key:'sabadell|'+ref,identity:JSON.stringify(['sabadell','2026-10-05',29.99,name]),date:'2026-10-05',bank:'sabadell',merchant:name,amount:29.99,modelVersion:2,receiptId:f.id,receiptName:f.name,model}};
  await openRound2(page,s);
  expect(await page.evaluate(()=>{const s=mcLoadRaw(mcStateKey());return !!fixedPaymentProof(s,s.fixed[0],2026,10,18);})).toBe(true);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('div[data-seg="recibos"] .v4-paid').filter({hasText:'YouTube Premium'})).toHaveCount(1);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page,'YouTube Premium');
  await expect(page.getByTestId('exp-receipt-value')).toHaveText('YouTube Premium');
  await unchangedRound2(page);
});

// FIN-23: ese mismo cargo no paga un segundo recibo del mismo banco y céntimos. La ficha ofrecía
// Spotify y, enlazado, Plan daba los dos por pagados con un solo cargo. Un enlace doble que ya
// estuviera guardado no cuenta dos veces y se ve para deshacerlo.
for(const stored of [false,true]) test('FIN-23 the BOOK of a charge keeps a second receipt from using it'+(stored?' (stored link)':''),async({page})=>{
  const s=paymentFixture(),x=s.expenses[0],ref='20261002213646522190S1',iban='ES0000000000000000008405',name='COMPRA TARJ. 5402XXXXXXXX6013 GOOGLE*YOUTUBE-DUBLIN';
  const f={id:'hs0ymqd4',name:'YouTube Premium ',amount:29.99,day:2,freq:'mes'},sp={id:'spotify',name:'Spotify',amount:29.99,day:3,freq:'mes'};
  Object.assign(x,{date:'2026-10-02',amount:29.99,extId:ref,obAcc:iban,merchant:'YouTube Premium',obName:name,category:'recibos'});
  s.bankTx=[{id:ref,ent:'sabadell',date:'2026-10-05',amount:29.99,merchant:name,status:'BOOK',acc:iban}];s.accounts[0].bankIban=iban;s.fixed=[f,sp];
  f.paymentProofs={24322:{kind:'book',key:'sabadell|'+ref,identity:JSON.stringify(['sabadell','2026-10-05',29.99,name]),date:'2026-10-05',bank:'sabadell',merchant:name,amount:29.99,modelVersion:2,receiptId:f.id,receiptName:f.name,model:JSON.stringify(['hs0ymqd4','sabadell',29.99,null])}};
  if(stored) sp.paymentProofs={24322:{kind:'expense',key:'sabadell|2026-10-02|29.99|YouTube Premium',identity:JSON.stringify(['sabadell','2026-10-02',29.99,name]),expenseId:x.id,expenseKey:'2026-10-02|29.99|YouTube Premium',expenseLegacyKey:'2026-10-02|29.99|YouTube Premium',date:'2026-10-02',bank:'sabadell',amount:29.99,modelVersion:2,receiptId:sp.id,receiptName:sp.name,model:JSON.stringify(['spotify','sabadell',29.99,null])}};
  await openRound2(page,s);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const recibos=page.locator('div[data-seg="recibos"]');
  await expect(recibos.locator('.v4-paid').filter({hasText:'YouTube Premium'})).toHaveCount(1);
  await expect(recibos.locator('.v4-paid').filter({hasText:'Spotify'})).toHaveCount(0);
  await expect(recibos.locator('.v4-mov:not(.v4-paid), .v4-charge:not(.v4-paid)').filter({hasText:'Spotify'})).toHaveCount(1);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page,'YouTube Premium');
  await expect(page.getByTestId('exp-receipt-value')).toHaveText('YouTube Premium');
  await page.getByTestId('exp-receipt').click();
  await expect(page.getByTestId('exp-receipt-options')).toBeVisible();
  await expect(page.getByTestId('exp-receipt-spotify')).toHaveCount(0);
  await expect(page.getByTestId('exp-receipt-unlink')).toHaveCount(stored?1:0);
  await unchangedRound2(page);
});
