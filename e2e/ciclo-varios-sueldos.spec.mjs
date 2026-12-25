import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosRoot, gastosAbreFiltros, gastosCierraFiltros } from "./fixtures.mjs";

/* MI CICLO CON DOS NÓMINAS (petición del dueño, 21/12/2026). Nóminas el 28/11 y el 2/12, hoy 10/12:
   el ciclo empieza el 28/11 (la más antigua, no la última) y «A dónde va tu sueldo» enseña lo que
   entra entre las dos. Antes Gastos decía «Del 02/12» y el reparto se quedaba con 900 €. Cifras
   inventadas. La lógica la cubre tests/ciclo-varios-sueldos; aquí, que se PINTA. */
test.use({ viewport:{width:375,height:812}, hasTouch:true, timezoneId:"Europe/Madrid" });

const fila=(id,d,amount,merchant,category)=>({id,date:d+"T10:00:00.000Z",amount,merchant,category,ent:"sabadell",source:"manual"});
const estado={ __seedOnce:true, budget:900, bankTx:[], flows:[], oneoffs:[], debts:[],
  fixed:[{id:"r1",name:"Comunidad",amount:95,freq:"mes",day:28,account:"sabadell"}], goals:[], reservaLog:[],
  accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"diario",spendFrom:true}],
  expenses:[fila("n1","2026-11-28",-1500,"Nómina Empresa A SL","ingreso"),fila("n2","2026-12-02",-900,"Nómina Empresa B SL","ingreso"),
    fila("g1","2026-12-03",150,"Super Ejemplo","super")],
  settings:{autoPrices:false,theme:"green",lang:"es",simpleMode:false,budgetCycle:true,expenseBanks:["sabadell"]} };

test("dos nóminas: el ciclo empieza en la más antigua y el reparto enseña la suma",async({page})=>{
  await page.clock.install({time:new Date("2026-12-10T12:00:00Z")});
  await page.route("**/*",(r)=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
  await seedLoggedInDashboard(page,estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const ajustes=page.locator(".settings-push.open");
  if(await ajustes.count()) await ajustes.locator(".settings-push-h .back").click();
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreFiltros(page);
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo","cycle");
  const card=page.getByTestId("gastos-cycle-help");
  await expect(card).toContainText("Del 28/11");
  await expect(card).toContainText(/2\.400/);
  await gastosCierraFiltros(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="recibos"]').click();
  await page.getByTestId("plan-reparto-chip").click();
  await expect(page.getByTestId("plan-reparto-hoja")).toBeVisible();
  await expect(page.getByTestId("plan-reparto-entra")).toContainText(/2\.400,00/);
});
