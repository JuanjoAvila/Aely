import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* #1105: Belleza y Mascotas salen en «Todas las categorías» de Apuntar, y una alta de estética cae en Belleza. */
const accounts=[{id:"d",ent:"trade_republic",name:"Diario",value:2000,role:"diario",spendFrom:true}];
test("es: Belleza y Mascotas en el selector y sugerencia de Belleza",async({page})=>{
  await installFixtureClock(page);
  await seedLoggedInDashboard(page,{accounts,settings:{lang:"es",autoPrices:false,expenseBanks:["trade_republic"],gTotalMode:"split"},expenses:[],budget:500,__seedOnce:true});
  await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await page.locator(".botnav-fab").click();
  await page.locator('.v4-exp-sheet [data-testid="ap-cat-more"]').click();
  const cats=page.locator(".v4-ficha-cat-sheet");
  for(const [id,name,icon] of [["belleza","Belleza","💅"],["mascotas","Mascotas","🐾"]]){
    await expect(cats.locator('[data-testid="expense-all-cat-'+id+'"]')).toContainText(name);
    await expect(cats.locator('[data-testid="expense-all-cat-'+id+'"] .v4-ficha-cat-icon')).toHaveText(icon);
  }
  await cats.locator('[data-testid="expense-all-cat-belleza"]').click();
  await expect(cats).toHaveCount(0);
  await expect(page.locator('.v4-exp-sheet [data-testid="ap-cat-belleza"]').first()).toHaveAttribute("aria-pressed","true");
});
