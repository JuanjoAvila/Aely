import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* «A DÓNDE VA TU SUELDO» EN MI CICLO: la deuda que aún no ha empezado (22/12/2026).
   Desde el día 1 se restaba la cuota de un mes anterior a la primera. La cuenta la cubre tests/dinero-ciclo; aquí,
   que se PINTA. Cifras inventadas. */
test.use({ viewport:{width:375,height:812}, hasTouch:true, timezoneId:"Europe/Madrid" });

const fila=(id,d,amount,merchant,category,mas)=>({id,date:d+"T10:00:00.000Z",amount,merchant,category,ent:"sabadell",source:"ob",extId:"x-"+id,...mas});
const estado=(mas)=>({ __seedOnce:true, budget:1200, bankTx:[], flows:[], oneoffs:[], debts:[], fixed:[], goals:[], reservaLog:[],
  accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"diario",spendFrom:true}],
  settings:{autoPrices:false,theme:"green",lang:"es",simpleMode:false,budgetCycle:true,expenseBanks:["sabadell"]}, ...mas });

async function abreHoja(page,hora,s){
  test.info().annotations.push({type:"own-clock"});
  await page.clock.install({time:new Date(hora)});
  await page.route("**/*",(r)=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
  await seedLoggedInDashboard(page,s);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="recibos"]').click();
  await page.getByTestId("plan-reparto-chip").click();
  const hoja=page.getByTestId("plan-reparto-hoja");
  await expect(hoja).toBeVisible();
  return hoja;
}

test("deuda que empieza este mes: el día 1 el ciclo que ya corría no resta ninguna cuota",async({page})=>{
  const hoja=await abreHoja(page,"2026-06-30T22:30:00Z",estado({ budget:650,
    debts:[{id:"d1",ent:"sabadell",name:"Tele",value:250,original:300,monthly:125,months:2,day:15,asOf:2026*12+6,account:"sabadell",restarPres:true}],
    expenses:[fila("n1","2026-06-06",-1500,"Nómina Empresa SL","ingreso"),fila("g1","2026-06-25",60,"Super Ejemplo","super")]}));
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/1\.440,00/);
  await expect(hoja.locator('.cas-row[data-k="deu"]')).toHaveCount(0);
});
