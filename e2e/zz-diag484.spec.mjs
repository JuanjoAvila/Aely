import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
test.use({ viewport:{width:375,height:812}, hasTouch:true });
test.describe.configure({ mode:"parallel" });
const conSueldo=(over)=>{
  const nomina=(m)=>({id:"n"+m,date:"2026-"+m+"-28T10:00:00Z",amount:-2100,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob:sabadell"});
  return Object.assign({
    __seedOnce:true, budget:0,
    accounts:[{id:"sb",ent:"sabadell",name:"Cuenta de prueba",value:3000,role:"diario",spendFrom:true}],
    expenses:[{id:"v",date:"2026-07-01T10:00:00Z",amount:20,merchant:"Compra de prueba",category:"super",ent:"sabadell",source:"ob:sabadell"},nomina("08"),nomina("09"),nomina("10")],
    fixed:[{id:"r1",name:"Alquiler sintético",amount:640,day:10,freq:"mes",account:"sabadell"}],
    debts:[{id:"d1",name:"Préstamo sintético",value:12000,monthly:300,months:40,day:25,asOf:2026*12+4,account:"sabadell"}],
    goals:[], flows:[], aportaciones:[], reservaLog:[],
  },over||{},{settings:Object.assign({autoPrices:false,theme:"green",lang:"es",expenseBanks:["sabadell"]},over&&over.settings)});
};
async function entrar(page,over,largo,cuando="2026-11-21T11:00:00Z"){
  await page.clock.install({time:new Date(cuando)});
  const s=conSueldo(over);
  if(largo){ s.expenses.slice(1).forEach(function(e){ e.amount=-14444; }); s.fixed[0].amount=4644; Object.assign(s.debts[s.debts.length-1],{value:120000,monthly:2404}); }
  await seedLoggedInDashboard(page,s);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
}

const CERO=function(){ if(!sessionStorage.getItem("_listo")) return; const s=JSON.parse(localStorage.getItem("micartera_v3")); localStorage.setItem("micartera_v3",JSON.stringify(Object.assign(s,{fixed:[],debts:[],budget:0}))); };
async function prepara(page,freno){
  const log=[]; page.on("console",(m)=>{ if(m.text().startsWith("D484")) log.push(m.text()); });
  await page.addInitScript(function(){
    const b=()=>{ try{ return JSON.parse(localStorage.getItem("micartera_v3")).budget; }catch(e){ return null; } };
    if(sessionStorage.getItem("_listo")) console.log("D484 al arrancar budget="+b());
    const o=Storage.prototype.setItem; let antes=null;
    Storage.prototype.setItem=function(k,v){
      if(k==="micartera_v3"){ let n={}; try{ n=JSON.parse(v); }catch(e){}
        const c=antes?Object.keys(Object.assign({},antes,n)).filter((x)=>JSON.stringify(antes[x])!==JSON.stringify(n[x])):["primera"]; antes=n;
        console.log("D484 escribe t="+Math.round(performance.now())+" budget="+n.budget+" cambia="+c.join(",")); }
      return o.apply(this,arguments); };
  });
  if(freno>1){ const c=await page.context().newCDPSession(page); await c.send("Emulation.setCPUThrottlingRate",{rate:freno}); }
  await entrar(page,{budget:900});
  return log;
}
const sale=async(page)=>{ await page.waitForFunction(()=>!document.getElementById("mc-load")); await dismissNews(page);
  return page.evaluate(()=>JSON.parse(localStorage.getItem("micartera_v3")).budget); };
for(const freno of [1,4]) for(let i=0;i<24;i++) test(`natural x${freno} ${i}`,async({page})=>{
  const log=await prepara(page,freno);
  await page.locator(".v4-budget").click();
  await expect(page.locator(".v4-budget-sheet .v4-ob-stepper .serif")).toHaveText("900 €");
  await page.evaluate(function(){ sessionStorage.setItem("_listo","1"); const s=JSON.parse(localStorage.getItem("micartera_v3")); localStorage.setItem("micartera_v3",JSON.stringify(Object.assign(s,{fixed:[],debts:[],budget:0}))); });
  await page.reload();
  const b=await sale(page);
  console.log(`RES natural x${freno} ${b===0?"bien":"PISADO"} budget=${b}`+(b===0?"":" | "+log.join(" | ")));
});
for(let i=0;i<6;i++) test(`forzado a mano ${i}`,async({page})=>{
  const log=await prepara(page,1);
  await page.evaluate(async function(){ sessionStorage.setItem("_listo","1"); document.querySelector('[data-testid="ojo-importes"]').click(); await new Promise((f)=>requestAnimationFrame(()=>requestAnimationFrame(f)));
    const s=JSON.parse(localStorage.getItem("micartera_v3")); localStorage.setItem("micartera_v3",JSON.stringify(Object.assign(s,{fixed:[],debts:[],budget:0}))); setTimeout(()=>location.reload(),0); });
  await page.waitForTimeout(2500);
  const b=await sale(page); console.log(`RES forzado-viejo budget=${b} | `+log.join(" | "));
});
for(let i=0;i<6;i++) test(`forzado con la cura ${i}`,async({page})=>{
  const log=await prepara(page,1);
  await page.addInitScript(CERO);
  await page.evaluate(async function(){ sessionStorage.setItem("_listo","1"); document.querySelector('[data-testid="ojo-importes"]').click(); await new Promise((f)=>requestAnimationFrame(()=>requestAnimationFrame(f))); setTimeout(()=>location.reload(),0); });
  await page.waitForTimeout(2500);
  const b=await sale(page); console.log(`RES forzado-cura budget=${b} | `+log.join(" | "));
});
// De verdad, en pantalla: ojo (guardado pendiente), presupuesto guardado en la hoja y recarga en el acto.
for(let i=0;i<8;i++) test(`en la app ${i}`,async({page})=>{
  const log=await prepara(page,1);
  await page.locator(".v4-budget").click();
  const sheet=page.locator(".v4-budget-sheet"); await sheet.getByTestId("budget-sheet-sugerido").click();
  await expect(sheet.locator(".v4-ob-stepper .serif")).toHaveText("740 €");
  const disco=await page.evaluate(async function(){ sessionStorage.setItem("_listo","1"); const dos=()=>new Promise((f)=>requestAnimationFrame(()=>requestAnimationFrame(f)));
    document.querySelector('[data-testid="ojo-importes"]').click(); await dos(); document.querySelector(".v4-budget-sheet .v4-cta").click(); await dos();
    const b=JSON.parse(localStorage.getItem("micartera_v3")).budget; setTimeout(()=>location.reload(),0); return b; });
  await page.waitForTimeout(2500);
  const b=await sale(page); console.log(`RES app en-disco-antes=${disco} tras=${b} | `+log.join(" | ")); expect(b).toBe(740);
});
