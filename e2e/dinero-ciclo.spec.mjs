import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* «A DÓNDE VA TU SUELDO» EN MI CICLO: la nómina retrasada (22/12/2026).
   Con ella tarde, el alquiler y la cuota ya cobrados no salían y «Te sobran» decía de más. La cuenta la cubre tests/dinero-ciclo; aquí, que se PINTA.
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

test("el alquiler apuntado a mano no sale otra vez como gasto, tampoco con la nómina retrasada",async({page})=>{
  const mano=(id,d)=>fila(id,d,500,"Alquiler Ejemplo","vivienda",{source:"manual",extId:undefined});
  const hoja=await abreHoja(page,"2026-11-28T11:00:00Z",estado({
    fixed:[{id:"r1",name:"Alquiler Ejemplo",amount:500,day:26,freq:"mes",account:"sabadell",category:"vivienda"}],
    expenses:[fila("n1","2026-10-23",-1500,"Nómina Empresa SL","ingreso"),fila("g1","2026-11-26",60,"Super Ejemplo","super"),mano("a1","2026-10-26"),mano("a2","2026-11-26")]}));
  await expect(hoja.locator('.cas-row[data-k="rec"] .cas-am')).toContainText(/1\.000,00/);
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/440,00/);
});

test("una compra que se llama como el alquiler, pero de Ocio, sigue contando como gasto",async({page})=>{
  const mano=(id,d,cat,nota)=>fila(id,d,500,"Alquiler Ejemplo",cat,{source:"manual",extId:undefined,note:nota});
  const hoja=await abreHoja(page,"2026-11-28T11:00:00Z",estado({
    fixed:[{id:"r1",name:"Alquiler Ejemplo",amount:500,day:26,freq:"mes",account:"sabadell",category:"vivienda"}],
    expenses:[fila("n1","2026-10-23",-1500,"Nómina Empresa SL","ingreso"),fila("g1","2026-11-26",60,"Super Ejemplo","super"),mano("a1","2026-10-26","vivienda"),mano("a2","2026-11-26","ocio","Compra, no es el alquiler")]}));
  await expect(hoja.locator('.cas-row[data-k="rec"] .cas-am')).toContainText(/1\.000,00/);
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/(^|\D)60,00/);
});

test("nómina del último día: el recibo del 30 sale una vez, también en febrero",async({page})=>{
  const cobro=(id,d)=>fila(id,d,640,"ALQUILER EJEMPLO","vivienda");
  const hoja=await abreHoja(page,"2027-02-15T11:00:00Z",estado({
    fixed:[{id:"r1",name:"Alquiler Ejemplo",amount:640,day:30,freq:"mes",account:"sabadell",category:"vivienda"}],
    expenses:[fila("n1","2026-11-30",-1500,"Nómina Empresa SL","ingreso"),fila("n2","2026-12-31",-1500,"Nómina Empresa SL","ingreso"),fila("n3","2027-01-31",-1500,"Nómina Empresa SL","ingreso"),
      fila("g1","2027-02-10",60,"Super Ejemplo","super"),cobro("a1","2026-11-30"),cobro("a2","2026-12-30"),cobro("a3","2027-01-30")]}));
  await expect(hoja.locator('.cas-row[data-k="rec"] .cas-am')).toContainText(/(^|\D)640,00/);
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/800,00/);
});
