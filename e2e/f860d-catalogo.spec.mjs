import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosSeccion, gastosRoot } from "./fixtures.mjs";

/* #860: «Todas las categorías», al pie de Gastos › Categorías, abre el catálogo entero (también las
   que no tienen gasto en el periodo). Una con subs se despliega; tocar una sub filtra Movimientos. */
const CAPT = process.env.F860D_CAPTURAS || "";
const accounts=[{id:"d",ent:"trade_republic",name:"Diario",value:2000,role:"diario",spendFrom:true}];
test("es: el catálogo entero desde Categorías y filtra por sub",async({page})=>{
  await page.setViewportSize({width:393,height:851});
  await installFixtureClock(page);
  const expenses=[{id:"b1",merchant:"Bar Pepe",category:"bares",amount:8,date:"2026-09-22T12:00:00Z",source:"manual",ent:"trade_republic"}];
  await seedLoggedInDashboard(page,{accounts,settings:{lang:"es",autoPrices:false,expenseBanks:["trade_republic"],gTotalMode:"split"},expenses,budget:500,__seedOnce:true});
  await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosSeccion(page,"cats");
  const todas=gastosRoot(page).locator('[data-testid="gastos-cats-todas"]');
  await expect(todas).toHaveText("Todas las categorías ›");
  if(CAPT){ await todas.scrollIntoViewIfNeeded(); await page.screenshot({path:CAPT+"/1-categorias-entrada.png"}); }
  await todas.click();
  const hoja=page.locator('[data-testid="gastos-catalogo"]');
  await expect(hoja).toBeVisible();
  // Todas, también las que no tienen gasto: Vivienda nunca se ha usado aquí.
  const n=await page.evaluate(()=>catalogoCategorias().length);
  await expect(hoja.locator(".gx-cat")).toHaveCount(n);
  await page.waitForTimeout(450);
  if(CAPT) await page.screenshot({path:CAPT+"/2-catalogo.png"});
  const viv=hoja.locator('.gx-cat[data-cat="vivienda"]');
  await viv.scrollIntoViewIfNeeded(); await viv.click();
  await expect(viv).toHaveAttribute("aria-expanded","true");
  await expect(hoja.locator('[data-testid="gastos-catalogo-subs-vivienda"]')).toHaveClass(/open/);
  await page.waitForTimeout(400);
  if(CAPT) await page.screenshot({path:CAPT+"/3-catalogo-vivienda-subs.png"});
  await hoja.locator('[data-testid="gastos-catalogo-sub-hipoteca"]').click();
  await expect(hoja).toHaveCount(0);
  await expect(gastosRoot(page)).toHaveAttribute("data-secc","movs");
  await expect(gastosRoot(page).locator('[data-testid="gastos-filtro-cat"]')).toBeVisible();
  if(CAPT) await page.screenshot({path:CAPT+"/4-filtro-vivienda-hipoteca.png"});
});
