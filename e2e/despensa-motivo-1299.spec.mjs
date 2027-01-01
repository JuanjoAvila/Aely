import {test,expect} from '@playwright/test';
import {seedLoggedInDashboard,installFixtureClock,dismissNews,esperaNubeQuieta} from './fixtures.mjs';
import {cargarMotor,base,mov,AHORA} from '../tests/helpers/plan-reparto-fixture.mjs';
const c=cargarMotor();
const agua={id:'r1',name:'Agua sintetica',amount:100,day:4,freq:'mes',account:'sabadell'};
const uuid=n=>`550e8400-e29b-41d4-a716-4466554499${String(n).padStart(2,'0')}`;
function semilla(lang,paid){
 const s=base({budget:1000,settings:{autoPrices:false,theme:'green',lang,expenseBanks:['sabadell']},fixed:[agua],expenses:[mov(uuid(1),3,-1200,{merchant:'Nomina Empresa SL'}),mov(uuid(2),5,1000,{category:'super'})]});
 const o=c.despensaOferta(s,AHORA),u=c.usarDespensa(s,{...o,ms:AHORA});
 const p={...u,expenses:u.expenses.concat([mov(uuid(3),4,paid,{source:'ob',category:'hogar',status:'BOOK',merchant:agua.name})])};
 return JSON.parse(JSON.stringify({...c.linkFixedPayment(p,uuid(3),agua.id,2026,11,21),__seedOnce:true,__cloudPersist:true}));
}
for(const [lang,paid,espera] of [['es',125,/recibos m.s caros/],['en',125,/More expensive bills/],['ca',125,/rebuts m.s cars/],['es',100,null]])test('motivo '+lang+' '+paid,async({page})=>{
 let errors=[];page.on('pageerror',e=>errors.push(String(e)));await installFixtureClock(page,AHORA);await seedLoggedInDashboard(page,semilla(lang,paid));await page.goto('/');await expect(page.locator('.botnav')).toBeVisible({timeout:30000});await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);await esperaNubeQuieta(page);
 const raw=()=>page.evaluate(()=>{const s=mcLoadRaw(mcStateKey());return JSON.stringify([s.budget,s.expenses,s.reservaLog]);});const antes=await raw();
 await page.locator('.page-live .v42-cycle').tap();const hoja=page.locator('.v4-budget-sheet'),n=hoja.getByTestId('budget-sheet-despensa-recibos');await expect(hoja).toBeVisible();
 if(espera){await expect(n).toContainText(espera);await expect(n).toContainText('Agua sintetica');await expect(n).toContainText(/25[,.]00/);}else await expect(n).toHaveCount(0);
 expect(await raw()).toBe(antes);expect(errors).toEqual([]);
});
