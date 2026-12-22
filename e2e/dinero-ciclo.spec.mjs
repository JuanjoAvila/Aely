import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* «A DÓNDE VA TU SUELDO» EN MI CICLO: la nómina retrasada y la deuda que aún no ha empezado (22/12/2026).
   Con la nómina tarde, el alquiler y la cuota ya cobrados no salían y «Te sobran» decía de más; y desde el día 1
   se restaba la cuota de un mes anterior a la primera. La cuenta la cubre tests/dinero-ciclo; aquí, que se PINTA.
   Cifras inventadas. */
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

test("nómina retrasada: el alquiler y la cuota que ya han caído salen en la hoja y bajan lo que sobra",async({page})=>{
  const hoja=await abreHoja(page,"2026-11-28T11:00:00Z",estado({
    fixed:[{id:"r1",name:"Alquiler Ejemplo",amount:500,day:26,freq:"mes",account:"sabadell",category:"vivienda"}],
    debts:[{id:"d1",ent:"sabadell",name:"Prestamo coche",value:900,monthly:95,months:12,day:27,asOf:2026*12+9,account:"sabadell"}],
    expenses:[fila("n1","2026-10-23",-1500,"Nómina Empresa SL","ingreso"),fila("g1","2026-11-26",60,"Super Ejemplo","super"),
      fila("a1","2026-10-26",500,"ALQUILER EJEMPLO","vivienda"),fila("a2","2026-11-26",500,"ALQUILER EJEMPLO","vivienda"),
      fila("q1","2026-10-27",95,"PRESTAMO COCHE","deudas",{debtId:"d1"}),fila("q2","2026-11-27",95,"PRESTAMO COCHE","deudas",{debtId:"d1"})]}));
  await expect(hoja.locator('.cas-row[data-k="rec"] .cas-am')).toContainText(/1\.000,00/);
  await expect(hoja.locator('.cas-row[data-k="deu"] .cas-am')).toContainText(/190,00/);
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/250,00/);
});

test("deuda que empieza este mes: el día 1 el ciclo que ya corría no resta ninguna cuota",async({page})=>{
  const hoja=await abreHoja(page,"2026-06-30T22:30:00Z",estado({ budget:650,
    debts:[{id:"d1",ent:"sabadell",name:"Tele",value:250,original:300,monthly:125,months:2,day:15,asOf:2026*12+6,account:"sabadell",restarPres:true}],
    expenses:[fila("n1","2026-06-06",-1500,"Nómina Empresa SL","ingreso"),fila("g1","2026-06-25",60,"Super Ejemplo","super")]}));
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/1\.440,00/);
  await expect(hoja.locator('.cas-row[data-k="deu"]')).toHaveCount(0);
});
