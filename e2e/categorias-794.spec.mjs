import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosSeccion } from "./fixtures.mjs";

/* #794: las cinco categorías se pueden elegir, una alta nueva cae sola en la suya y salen en el
   desglose de Gastos; lo guardado antes (Zara en Compras) no se mueve. */
const NUEVAS=[["ropa","Ropa y calzado","👕"],["seguros","Seguros","🛡️"],["deporte","Deporte","🏋️"],["comisiones","Comisiones bancarias","🏦"],["coche","Coche","🚗"]];
const accounts=[{id:"d",ent:"trade_republic",name:"Diario",value:2000,role:"diario",spendFrom:true}];
test("es: selector, alta automática y desglose con las categorías nuevas",async({page})=>{
  await installFixtureClock(page);
  const expenses=[
    {id:"z",merchant:"ZARA ESPANA SA",category:"compras",amount:20,date:"2026-09-21T12:00:00Z",source:"bank",ent:"trade_republic"},
    {id:"s",merchant:"MAPFRE SEGUROS",category:"seguros",amount:40,date:"2026-09-22T12:00:00Z",source:"manual",ent:"trade_republic"},
    {id:"g",merchant:"BASIC FIT",category:"deporte",amount:25,date:"2026-09-22T12:00:00Z",source:"manual",ent:"trade_republic"},
    {id:"c",merchant:"COMISION MANTENIMIENTO",category:"comisiones",amount:5,date:"2026-09-22T12:00:00Z",source:"bank",ent:"trade_republic"}];
  await seedLoggedInDashboard(page,{accounts,settings:{lang:"es",autoPrices:false,expenseBanks:["trade_republic"],gTotalMode:"split"},expenses,budget:500,__seedOnce:true});
  await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await page.locator(".botnav-fab").click();
  await page.locator('.v4-exp-sheet [data-testid="ap-cat-more"]').click();
  const cats=page.locator(".v4-ficha-cat-sheet");
  for(const [id,name,icon] of NUEVAS){
    await expect(cats.locator('[data-testid="expense-all-cat-'+id+'"]')).toContainText(name);
    await expect(cats.locator('[data-testid="expense-all-cat-'+id+'"] .v4-ficha-cat-icon')).toHaveText(icon);
  }
  await cats.locator('[data-testid="expense-all-cat-otros"]').click();
  await expect(cats).toHaveCount(0);
  const sheet=page.locator(".v4-exp-sheet");
  await sheet.locator(".v4-exp-name").fill("Primark regalo"); await sheet.locator(".v4-exp-name").press("Enter");
  // «otros» lo elegí a mano: la sugerencia de Ropa no la pisa.
  await page.waitForTimeout(650);
  await expect(sheet.locator('[data-testid="ap-cat-otros"]')).toHaveAttribute("aria-pressed","true");
  await sheet.locator(".v4-keys").getByRole("button",{name:"1",exact:true}).click();
  await sheet.locator(".v4-cta").click(); await expect(sheet).toHaveCount(0);
  await page.locator(".botnav-fab").click();
  await sheet.locator(".v4-exp-name").fill("Primark Diagonal"); await sheet.locator(".v4-exp-name").press("Enter");
  await expect(sheet.locator('[data-testid="ap-cat-ropa"]').first()).toHaveAttribute("aria-pressed","true");
  for(const d of "30") await sheet.locator(".v4-keys").getByRole("button",{name:d,exact:true}).click();
  await sheet.locator(".v4-cta").click(); await expect(sheet).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>mcLoadRaw("micartera_v3").expenses.map(e=>e.merchant+"="+e.category).sort().join("|")))
    .toBe("BASIC FIT=deporte|COMISION MANTENIMIENTO=comisiones|MAPFRE SEGUROS=seguros|Primark Diagonal=ropa|Primark regalo=otros|ZARA ESPANA SA=compras");
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosSeccion(page,"cats");
  for(const [id,name] of [["ropa","Ropa y calzado"],["seguros","Seguros"],["deporte","Deporte"],["comisiones","Comisiones bancarias"],["compras","Compras"]])
    await expect(page.locator('.v4-gastos-cat[data-cat="'+id+'"]')).toContainText(name);
});
