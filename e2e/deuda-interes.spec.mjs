import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock, ponCelda } from "./fixtures.mjs";

// Con un interés puesto, la cuota no baja la deuda entera (26/12/2026): la ficha enseñaba menos deuda
// de la real y el error crecía cada mes. Aquí se mira la cifra PINTADA, contra el cuadro hecho a mano.
test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

const now=new Date(FIXTURE_NOW), mes=now.getUTCFullYear()*12+now.getUTCMonth();
const conInteres={id:"tin",name:"Préstamo sintético",value:90000,original:100000,monthly:500,asOf:mes-6,day:1,apr:3,account:"sabadell"};
const sinInteres={...conInteres,id:"cero",name:"Préstamo sin interés",apr:0};
let esperado=90000; for(let i=0;i<6;i++) esperado+=esperado*3/1200-500;

const cent=(s)=>Math.round(Number(s.replace(/[^\d,]/g,"").replace(",","."))*100);

test("la ficha pinta el saldo con interés y guardar otra cuota no lo mueve",async({page})=>{
  await seedLoggedInDashboard(page,{__seedOnce:true,debts:[conInteres,sinInteres],expenses:[]});
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:15_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator(".v4-seg-btn").filter({hasText:/Deudas/}).click();

  // Sin interés, la cuenta de siempre: seis cuotas enteras menos.
  await page.locator('[data-debt-id="cero"]').click();
  await expect(page.getByTestId("ficha-saldo")).toBeVisible();
  expect(cent(await page.getByTestId("ficha-saldo").innerText())).toBe(8700000);
  await page.locator(".rpt-sx").click();

  await page.locator('[data-debt-id="tin"]').click();
  await expect(page.getByTestId("ficha-saldo")).toBeVisible();
  expect(cent(await page.getByTestId("ficha-saldo").innerText())).toBe(Math.round(esperado*100));

  await page.locator('[data-act="ficha-editar"]').click();
  const hoja=page.getByRole("dialog",{name:"Editar deuda",exact:true});
  await expect(hoja).toBeVisible();
  await ponCelda(hoja,"data-debt-field","monthly","450");
  await hoja.getByRole("button",{name:"Guardar cambios",exact:true}).click();
  await expect(hoja).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>{ const d=JSON.parse(localStorage.getItem("micartera_v3")).debts.find(x=>x.id==="tin");
    return [d.monthly,d.asOf,Math.round(d.value*100)]; })).toEqual([450,mes,Math.round(esperado*100)]);
});
