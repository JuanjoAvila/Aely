import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock } from "./fixtures.mjs";

// «¿Cuánto te falta según tu banco?» (26/12/2026): se contesta en Deudas y se mira la cifra PINTADA; «Ahora no» no vuelve.
test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

const now=new Date(FIXTURE_NOW), mes=now.getUTCFullYear()*12+now.getUTCMonth();
const vieja={id:"tin",name:"Préstamo sintético",value:88000,original:100000,monthly:500,asOf:mes-2,day:1,apr:3,account:"sabadell"};
const sinInteres={...vieja,id:"cero",name:"Préstamo sin interés",apr:0};
const cent=(s)=>Math.round(Number(s.replace(/[^\d,]/g,"").replace(",","."))*100);
const guardada=(page)=>page.evaluate(()=>{ const d=JSON.parse(localStorage.getItem("micartera_v3")).debts.find(x=>x.id==="tin"); return [d.value,d.asOf,d.saldoBanco]; });

async function abreDeudas(page){
  await expect(page.locator(".botnav")).toBeVisible({timeout:15_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator(".v4-seg-btn").filter({hasText:/Deudas/}).click();
  await expect(page.locator('[data-debt-id="tin"]')).toBeVisible();
}
const saldo=async(page,id)=>{ await page.locator('[data-debt-id="'+id+'"]').click(); const s=page.getByTestId("ficha-saldo"); await expect(s).toBeVisible(); return cent(await s.innerText()); };

test("en la lista: lo escrito es lo que pinta la ficha",async({page})=>{
  await seedLoggedInDashboard(page,{__seedOnce:true,debts:[vieja,sinInteres],expenses:[]});
  await page.goto("/"); await abreDeudas(page);
  const q=page.locator("[data-saldo-banco]");
  await expect(q).toHaveCount(1); await expect(q).toHaveAttribute("data-saldo-banco","tin");
  await expect(q).toContainText("87.439,30"); await expect(q.locator("input")).toHaveValue("");
  await q.locator('[data-act="saldo-banco-ok"]').click();
  await expect(q.getByRole("alert")).toBeVisible();
  await q.locator("input").fill("88.339,65");
  await q.locator('[data-act="saldo-banco-ok"]').click();
  await expect(q).toHaveCount(0);
  expect(await saldo(page,"tin")).toBe(8833965);
  await expect(q).toHaveCount(0);
  await expect.poll(()=>guardada(page)).toEqual([88339.65,mes,true]);
});

test("en la ficha: «Ahora no» no toca el saldo y al recargar no vuelve",async({page})=>{
  await seedLoggedInDashboard(page,{__seedOnce:true,debts:[vieja],expenses:[]});
  await page.goto("/"); await abreDeudas(page);
  expect(await saldo(page,"tin")).toBe(8743930);
  const ficha=page.getByTestId("plan-deuda-ficha");
  await ficha.locator('[data-act="saldo-banco-no"]').click();
  await expect(page.locator("[data-saldo-banco]")).toHaveCount(0);
  await expect.poll(()=>guardada(page)).toEqual([88000,mes-2,"no"]);
  await page.reload(); await abreDeudas(page);
  await expect(page.locator("[data-saldo-banco]")).toHaveCount(0);
  expect(await saldo(page,"tin")).toBe(8743930);
  await expect(page.locator("[data-saldo-banco]")).toHaveCount(0);
});

test("una cifra muy lejana se confirma antes de guardarse",async({page})=>{
  await seedLoggedInDashboard(page,{__seedOnce:true,debts:[vieja],expenses:[]});
  await page.goto("/"); await abreDeudas(page);
  const q=page.locator("[data-saldo-banco]");
  await q.locator("input").fill("8833,97");
  await q.locator('[data-act="saldo-banco-ok"]').click();
  await expect(page.getByText("¿Seguro que te faltan 8.833,97 €?")).toBeVisible();
  expect((await guardada(page)).slice(0,2)).toEqual([88000,mes-2]);
  await expect(q.locator("input")).toHaveValue("8833,97");
});
