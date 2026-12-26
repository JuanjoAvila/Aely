import {test,expect} from '@playwright/test';
import {seedLoggedInDashboard,dismissNews,ponCelda,padTeclea} from "./fixtures.mjs";
/* El coche del 08/12 (entrada 15.000, 48 × 134,97, pago final 23.636): el precio total a plazos se reconoce
   en el alta y, al editar, el aviso de plazo y cuota propone lo que tendría que deberse con botón «Usar». */
const now=2026*12+9;
const suelta={id:'globo',name:'Coche sintético',value:45114.42,original:45114.42,monthly:134.97,balloon:23636,downPayment:15000,apr:10.41,day:25,asOf:now-33};
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('micartera_v3')));
async function deudas(page,debts){
 await page.clock.install({time:new Date('2026-10-19T12:00:00Z')});
 await seedLoggedInDashboard(page,{__seedOnce:true,debts,settings:{lang:'es',autoPrices:false,theme:'green',reservaRules:[]}});
 await page.goto('/');await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);
 await page.locator('.botnav-tab[data-tour="plan"]').click();await page.getByRole('tab',{name:'Deudas',exact:true}).click();
}
test('Editar con pago final: el aviso propone lo que tendría que deberse y «Usar» lo guarda',async({page},info)=>{
 await deudas(page,[suelta]);
 await page.locator('[data-debt-id="globo"]').click();await page.locator('.rpt-sheet [data-act="ficha-editar"]').click();
 const sheet=page.getByRole('dialog',{name:'Editar deuda',exact:true});
 await ponCelda(sheet,"data-debt-field","balance",'22780');await ponCelda(sheet,"data-debt-field","months",'15');
 await sheet.getByRole('button',{name:'Guardar cambios',exact:true}).click();
 await expect(sheet.getByRole('alert')).toContainText('lo que debes tendría que ser 25.660,55 €');
 await page.screenshot({path:info.outputPath('aviso-encaja.png')});
 await sheet.locator('[data-act="debt-usar-fit"]').click();
 await expect(sheet.locator('[data-debt-field="balance"]')).toContainText('25.660,55');await expect(sheet.getByRole('alert')).toHaveCount(0);
 await sheet.getByRole('button',{name:'Guardar cambios',exact:true}).click();await expect(sheet).toHaveCount(0);
 await expect.poll(async()=>{const d=(await saved(page)).debts[0];return {months:d.months,value:d.value,balloon:d.balloon};}).toEqual({months:15,value:25660.55,balloon:23636});
});
test('Alta con el precio total a plazos: avisa y «Usar» deja lo financiado',async({page},info)=>{
 await deudas(page,[]);
 await page.getByRole('button',{name:'Añadir deuda',exact:true}).click();
 const hoja=page.getByTestId('debt-add-form');
 await hoja.locator('[data-debt-add="name"]').fill('Coche sintético');
 for(const [k,v] of [['value','45114,42'],['monthly','134,97'],['months','48'],['down','15000'],['balloon','23636']]) await ponCelda(hoja,'data-debt-add',k,v);
 const aviso=hoja.getByTestId('debt-total-plazos');
 await expect(aviso).toContainText('Lo financiado es 30.114,56 €');await expect(aviso).toBeInViewport();await page.screenshot({path:info.outputPath('aviso-total.png')});
 await aviso.locator('[data-act="debt-usar-financiado"]').click();await expect(aviso).toHaveCount(0);
 await ponCelda(hoja,'data-debt-add','paid','33');
 await hoja.locator('[data-act="hoja-guardar"]').click();await expect(hoja).toHaveCount(0);
 await expect.poll(async()=>{const d=(await saved(page)).debts[0];return d&&{value:d.value,months:d.months,amort:d.amort,balloon:d.balloon,downPayment:d.downPayment};}).toEqual({value:30114.56,months:48,amort:134.97,balloon:23636,downPayment:15000});
 expect(await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('micartera_v3')).debts[0];return {paid:debtPaidCount(d),left:debtLeft(d),bal:Math.round(debtBalance(d)*100)};})).toEqual({paid:33,left:15,bal:2566055});
});
