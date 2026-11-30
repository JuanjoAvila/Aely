import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock } from "./fixtures.mjs";

/* CUOTA DOBLE POR EL GEMELO (feedback 2026-11-30, 4.26.270). El aviso de TR entraba ya casado a la
   cuota de una deuda (`debtId`) y el emparejado automático lo dejaba fuera, así que el «Movimiento»
   genérico que traía después el banco se quedaba visible a su lado: el gimnasio contaba dos veces
   en Gastos. Aquí va por el cableado real (sync del banco simulado) y se mira lo que se PINTA.
   El motor y la cuota pagada los vigila `tests/gemelo-deuda.test.mjs`. Datos ficticios. */
const day=new Date(FIXTURE_NOW).toISOString().slice(0,10);
const AMT=42.5;
const debt={id:"gym-e2e",ent:"familia",name:"Gimnasio sintético",value:500,original:500,monthly:AMT,amort:AMT,months:12,day:Number(day.slice(8,10)),
  asOf:2026*12+8,account:"trade_republic"};
const aviso={id:"a2700000-0000-4000-8000-000000000001",date:day+"T08:00:00Z",merchant:"Gimnasio sintético",amount:AMT,category:"deudas",debtId:debt.id,
  source:"macrodroid",ent:"trade_republic"};
// Un gasto normal de control: demuestra que la lista se pinta y que lo que falta, falta de verdad.
const cafe={id:"c2700000-0000-4000-8000-000000000001",date:day+"T07:00:00Z",merchant:"Café sintético",amount:3,category:"otros",source:"manual",ent:"trade_republic"};
const links=[{aspsp_name:"Trade Republic",aspsp_country:"DE",status:"active",valid_until:"2027-01-01T00:00:00Z",accounts:[{uid:"tr-e2e"}]}];
const feed={data:{ok:true,links:[{aspsp:"Trade Republic",ok:true,accounts:[{uid:"tr-e2e",ok:true,balances:[],
  transactions:[{date:day,amount:AMT,merchant:"Movimiento",status:"BOOK"}]}]}]},error:null};
const rows=page=>page.locator(".v4-gastos-list-body button.v4-mov");
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem("micartera_v3_exp")||"[]"));

test("el aviso casado a una cuota y el cargo genérico del banco salen como un solo gasto",async({page})=>{
  await installFixtureClock(page);
  await seedLoggedInDashboard(page,{__seedOnce:true,accounts:[{id:"tr",ent:"trade_republic",role:"diario",value:900}],
    settings:{autoPrices:false,theme:"green",expenseBanks:["trade_republic"]},hasBankLink:true,debts:[debt],expenses:[aviso,cafe],gemelos:[],
    __cloudRows:{bank_links:links},__cloudFns:{"bank-sync":feed}});
  await page.goto("/");await expect(page.locator(".botnav")).toBeVisible();await dismissNews(page);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("mc-bank-role-changed")));
  // El cargo del banco llega y se guarda…
  await expect.poll(async()=>(await saved(page)).length).toBe(3);
  // …pero escondido como gemelo del aviso, que conserva la cuota.
  await expect.poll(async()=>(await saved(page)).find(e=>e.source==="ob")?.autoGemelo).toBe(aviso.id);
  const s=await saved(page);
  expect(s.filter(e=>e.debtId===debt.id&&!e.possibleDup).map(e=>e.id)).toEqual([aviso.id]);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  // La cuota va a su cajón de «Deudas · no cuentan», una sola vez; el «Movimiento» del banco no
  // aparece como gasto que cuenta (antes salía ahí, junto al café).
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Café sintético");
  const body=page.locator(".v4-gastos-list-body");
  await expect(body.locator(".gx-gris-it")).toHaveCount(1);
  await expect(body.locator(".gx-gris-it")).toContainText("Gimnasio sintético");
  await expect(body.getByText("Movimiento")).toHaveCount(0);
});
