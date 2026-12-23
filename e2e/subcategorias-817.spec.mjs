import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosSeccion, gastosRoot } from "./fixtures.mjs";

/* #817: subcategorías opcionales. Apuntar en Salud enseña la fila de subs («Sin concretar» marcada);
   elegir Farmacia la guarda en `state.subcats` sin tocar la fila del gasto; la lista dice
   «Salud · Farmacia»; en Categorías, Salud se despliega con su desglose y cada sub filtra. Lo que no
   tiene sub (Bares sin subs puestas) sigue filtrando al tocarlo, como siempre. */
const CAPT = process.env.SUBCAT_CAPTURAS || "";
const accounts=[{id:"d",ent:"trade_republic",name:"Diario",value:2000,role:"diario",spendFrom:true}];
test("es: elegir sub al apuntar, etiqueta, desglose y filtro por sub",async({page})=>{
  await page.setViewportSize({width:393,height:851});
  await installFixtureClock(page);
  const expenses=[
    {id:"d1",merchant:"Clinica Dental",category:"salud",amount:25,date:"2026-09-21T12:00:00Z",source:"manual",ent:"trade_republic"},
    {id:"h1",merchant:"Herboristeria",category:"salud",amount:9.7,date:"2026-09-22T12:00:00Z",source:"manual",ent:"trade_republic"},
    {id:"b1",merchant:"Bar Pepe",category:"bares",amount:8,date:"2026-09-22T12:00:00Z",source:"manual",ent:"trade_republic"}];
  await seedLoggedInDashboard(page,{accounts,settings:{lang:"es",autoPrices:false,expenseBanks:["trade_republic"],gTotalMode:"split"},expenses,budget:500,__seedOnce:true});
  await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await page.locator(".botnav-fab").click();
  const sheet=page.locator(".v4-exp-sheet");
  // Súper por defecto: sin fila de subs (Apuntar igual que antes).
  await expect(sheet.locator('[data-testid="ap-subs"]')).toHaveCount(0);
  await sheet.locator(".v4-exp-name").fill("Farmacia Collado"); await sheet.locator(".v4-exp-name").press("Enter");
  const salud=sheet.locator('[data-testid="ap-cat-salud"]').first();
  if(!(await salud.count())||await salud.getAttribute("aria-pressed")!=="true"){
    await sheet.locator('[data-testid="ap-cat-more"]').click();
    await page.locator('.v4-ficha-cat-sheet [data-testid="expense-all-cat-salud"]').click();
  }
  await expect(sheet.locator('[data-testid="ap-subs"]')).toBeVisible();
  // «Farmacia» en el nombre ya la deja puesta; se puede quitar y volver a poner a mano.
  await expect(sheet.locator('[data-testid="ap-sub-farmacia"]')).toHaveAttribute("aria-pressed","true");
  await sheet.locator('[data-testid="ap-sub-farmacia"]').click();
  await expect(sheet.locator('[data-testid="ap-sub-none"]')).toHaveAttribute("aria-pressed","true");
  await sheet.locator('[data-testid="ap-sub-farmacia"]').click();
  await expect(sheet.locator('[data-testid="ap-sub-farmacia"]')).toHaveAttribute("aria-pressed","true");
  await expect(sheet.locator('[data-testid="ap-sub-none"]')).toHaveAttribute("aria-pressed","false");
  for(const d of "12") await sheet.locator(".v4-keys").getByRole("button",{name:d,exact:true}).click();
  await page.waitForTimeout(350);
  // La fila de subs entera a la vista: ni cortada por el numérico (sticky) ni por el borde del cuerpo.
  await expect.poll(async()=>page.evaluate(()=>{
    const f=document.querySelector('[data-testid="ap-subs"]'), k=document.querySelector('.v4-exp-sheet .v4-keys'), b=f&&f.closest(".v4-ficha-body");
    if(!f||!k||!b) return "falta";
    const r=f.getBoundingClientRect(), rk=k.getBoundingClientRect(), rb=b.getBoundingClientRect();
    return r.bottom<=rk.top+0.5&&r.bottom<=rb.bottom+0.5&&b.scrollHeight-b.clientHeight<=1?"ok":[r.bottom,rk.top,rb.bottom,b.scrollHeight-b.clientHeight].join("/");
  }),{timeout:3000}).toBe("ok");
  if(CAPT) await page.screenshot({path:CAPT+"/1-apuntar-salud-farmacia.png"});
  await sheet.locator(".v4-cta").click(); await expect(sheet).toHaveCount(0);
  const guardado=await page.evaluate(()=>{ const s=mcLoadRaw("micartera_v3"); const e=s.expenses.find(x=>x.merchant==="Farmacia Collado");
    return {cat:e.category, sub:e.sub, subs:Object.values(s.subcats||{})}; });
  expect(guardado).toEqual({cat:"salud", sub:undefined, subs:["farmacia"]});
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  // La fila dice la sub; la de sin sub, solo la principal.
  const fila=gastosRoot(page).locator(".nm-cat").filter({hasText:"Salud · Farmacia"});
  await expect(fila).toHaveCount(1);
  // Dentista desde Modificar.
  await gastosRoot(page).locator(".nm").filter({hasText:"Clinica Dental"}).click();
  const ficha=page.locator('[data-testid="exp"]');
  await expect(ficha.locator('[data-testid="exp-subs"]')).toBeVisible();
  await ficha.locator('[data-testid="exp-sub-dentista"]').click();
  await expect(ficha.locator('[data-testid="exp-sub-dentista"]')).toHaveAttribute("aria-pressed","true");
  await page.waitForTimeout(300);
  if(CAPT) await page.screenshot({path:CAPT+"/2-modificar-dentista.png"});
  await page.locator(".v4-sheet-back").first().click({ position: { x: 10, y: 10 } });
  await expect(ficha).toHaveCount(0);
  await gastosSeccion(page,"cats");
  const cSalud=page.locator('.v4-gastos-cat[data-cat="salud"]');
  await expect(cSalud).toHaveAttribute("aria-expanded","false");
  await cSalud.click();
  await expect(cSalud).toHaveAttribute("aria-expanded","true");
  const panel=page.locator('[data-testid="gastos-cat-subs-salud"]');
  await expect(panel).toHaveClass(/open/);
  await expect(panel.locator('[data-testid="gastos-cat-sub-dentista"]')).toContainText("25,00");
  await expect(panel.locator('[data-testid="gastos-cat-sub-farmacia"]')).toContainText("12,00");
  await expect(panel.locator('[data-testid="gastos-cat-sub-none"]')).toContainText("9,70");
  await page.waitForTimeout(400);
  if(CAPT) await page.screenshot({path:CAPT+"/3-categorias-salud-desglose.png"});
  // Bares sin subs puestas: sin desglose, filtra como siempre.
  await expect(page.locator('.v4-gastos-cat[data-cat="bares"]')).not.toHaveAttribute("aria-expanded",/.*/);
  await panel.locator('[data-testid="gastos-cat-sub-farmacia"]').click();
  await expect(page.locator('[data-testid="gastos-filtro-cat"]')).toContainText("Salud › Farmacia");
  const lista=gastosRoot(page).locator(".nm");
  await expect(lista.filter({hasText:"Farmacia Collado"})).toBeVisible();
  await expect(lista.filter({hasText:"Clinica Dental"})).toHaveCount(0);
  // La cifra grande rueda sus dígitos al cambiar: se fotografía (y se comprueba) ya quieta.
  await expect(gastosRoot(page).locator('[data-testid="gastos-cifra"]')).toHaveText(/^12,00\s€$/);
  await page.evaluate(()=>Promise.all([...document.querySelectorAll(".gx-num")].flatMap(e=>e.getAnimations({subtree:true}).map(a=>a.finished))));
  const tiras=await gastosRoot(page).locator(".gx-num-ent .gx-dig-tira, .gx-num-dec .gx-dig-tira").evaluateAll(ts=>ts.map(t=>{
    const m=new DOMMatrix(getComputedStyle(t).transform); return Math.abs(Math.round(m.m42/t.getBoundingClientRect().height*10));}));
  expect(tiras).toEqual([1,2,0,0]);
  if(CAPT) await page.screenshot({path:CAPT+"/4-filtro-salud-farmacia.png"});
  // Inicio no cambia con #817: solo se fotografía para compararlo a ojo.
  if(CAPT){
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await page.waitForTimeout(700);
    await page.screenshot({path:CAPT+"/5-inicio.png"});
  }
});
