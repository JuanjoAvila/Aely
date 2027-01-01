import { test, expect } from '@playwright/test';
import { seedLoggedInDashboard, installFixtureClock, dismissNews, FIXTURE_NOW } from './fixtures.mjs';

// 01/01/2027: subir a 0 y cambiar de pestaña no puede resucitar el scroll
// anterior. La medición usa el scroller real de cada columna incluso durante
// el viaje (no confunde el scrollTop común con el de la vecina sticky).
const expenses=Array.from({length:260},(_,i)=>({id:'sint'+i,amount:10+i,date:new Date(FIXTURE_NOW-(i<180?i*1800000:(i-179)*15*86400000)).toISOString(),category:i%2?'super':'otros',source:'manual',merchant:'Caso '+i}));
const debts=Array.from({length:16},(_,i)=>({id:'sd'+i,name:'Préstamo sintético '+i,value:6000+i*900,monthly:180+i*12,apr:5.5,account:'sabadell',start:'2024-01-15',anchor:8000+i*900}));
const accounts=Array.from({length:14},(_,i)=>({id:'sacc'+i,ent:'sabadell',name:'Cuenta sintética '+i,value:1000+i,role:'diario',spendFrom:i===0}));
const investments=Array.from({length:24},(_,i)=>({id:'sinv'+i,ent:'trade_republic',name:'Fondo sintético '+i,value:50+i,cost:40+i,cur:'EUR'}));
async function start(page,overrides){
  await page.addInitScript(()=>{window.Capacitor={getPlatform:()=> 'android',isNativePlatform:()=>true,Plugins:{}}});
  await installFixtureClock(page);await seedLoggedInDashboard(page,{settings:{theme:'green',season:'none',autoPrices:false},...overrides});
  await page.goto('/');await expect(page.locator('.botnav')).toBeVisible({timeout:30000});await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);
  await expect(page.locator('.track-nativo')).toHaveCount(1);await expect(page.locator('.track-nativo > [data-raiz]')).toHaveCount(1);
}
const state=page=>page.evaluate(()=>{const t=document.querySelector('.track-nativo'),p=[...t.children],i=p.findIndex(x=>x.hasAttribute('data-raiz'));return {i,y:t.scrollTop,max:Math.round(t.scrollHeight-t.clientHeight),x:t.scrollLeft,w:t.clientWidth};});
async function scroll(page,y){await page.evaluate(v=>document.querySelector('.track-nativo').scrollTop=v,y);await expect.poll(async()=> (await state(page)).y).toBe(y);await page.waitForTimeout(100);}
async function go(page,i,want){
  const tr=await page.evaluate(({i,want})=>{const t=document.querySelector('.track-nativo'),p=t.children[i],samples=[],markers=[];window.__scrollPosSamples=samples;window.__scrollMarkerSamples=markers;const start=performance.now();const tick=()=>{const h=p.hasAttribute('data-raiz')?t:p;samples.push(h.scrollTop);const r=p.getBoundingClientRect(),m=i===1?p.querySelector('.gx-list'):null;if(m&&r.left<innerWidth-5&&r.right>5)markers.push(m.getBoundingClientRect().top);if(performance.now()-start<800)requestAnimationFrame(tick)};requestAnimationFrame(tick);document.querySelectorAll('.botnav-tab')[i].click();return want;},{i,want});
  await expect.poll(async()=>{const s=await state(page);return [s.i,Math.abs(s.x-i*s.w)<1];}).toEqual([i,true]);
  await page.waitForTimeout(850);const s=await state(page);expect(s.y).toBe(tr);const samples=await page.evaluate(()=>window.__scrollPosSamples);expect(samples.length).toBeGreaterThan(10);expect(Math.max(...samples.map(y=>Math.abs(y-tr)))).toBeLessThanOrEqual(1);if(i===1){const markers=await page.evaluate(()=>window.__scrollMarkerSamples);expect(markers.length).toBeGreaterThan(10);expect(Math.max(...markers)-Math.min(...markers)).toBeLessThanOrEqual(2);}
}
async function putDown(page,n){const {max}=await state(page);expect(max).toBeGreaterThan(40);const y=Math.min(max,n);await scroll(page,y);return y;}

test('Android: Inicio, Gastos y Plan recuerdan su Y propia e incluyen volver a cero',async({page})=>{
  await start(page,{expenses,debts});
  await go(page,1,0);await go(page,0,0);
  const y0=await putDown(page,120);await go(page,1,0);await scroll(page,0);await go(page,0,y0);await scroll(page,0);await go(page,1,0);await go(page,0,0);
  const y1=await putDown(page,100);await go(page,1,0);const y2=await putDown(page,260);await go(page,0,y1);await scroll(page,0);await go(page,1,y2);await scroll(page,0);await go(page,0,0);await go(page,1,0);
  await go(page,2,0);await page.locator('.v4-seg-btn',{hasText:/deuda/i}).click();await page.waitForTimeout(800);const yp=await putDown(page,180);await go(page,1,0);await go(page,2,yp);await scroll(page,0);await go(page,1,0);await go(page,2,0);
});
test('Android: la Cartera larga no recupera la posición anterior al volver arriba',async({page})=>{
  await start(page,{accounts,investments,expenses});
  await go(page,3,0);const y=await putDown(page,300);await go(page,0,0);await go(page,3,y);await scroll(page,0);await go(page,0,0);await go(page,3,0);
});
