import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock } from "./fixtures.mjs";

/* LECTOR DE AVISOS DE TR SORDO (feedback 2026-11-30, 4.26.270). En ColorOS el sistema mata el
   lector de notificaciones y no lo vuelve a enlazar: permiso dado y no entra nada. La APK nueva
   pide el re-enlace; si aun así no oye, Gastos lo dice. Aquí se simula el puente nativo y se mira
   que la tarjeta salga cuando hay pérdidas reales, que calle con una APK que no sabe contarlo y
   que «Cerrar aviso» aguante una recarga. La regla fina la vigila `tests/tr-notis-sordo.test.mjs`. */
const DAY=86400000;
const iso=ms=>new Date(ms).toISOString().slice(0,10);
// Tres compras oídas por aviso hace 20-18 días y dos del banco después, sin aviso gemelo.
const notis=[20,19,18].map((d,i)=>({id:"n"+i,date:iso(FIXTURE_NOW-d*DAY),merchant:"Compra aviso "+i,amount:10+i,category:"otros",source:"macrodroid",ent:"trade_republic"}));
const banco=[3,2].map((d,i)=>({id:"b"+i,date:iso(FIXTURE_NOW-d*DAY),merchant:"Compra banco "+i,amount:30+i,category:"otros",source:"ob",ent:"trade_republic"}));
const card=page=>page.getByTestId("aviso-tr-sordo");

async function abrir(page,acc){
  await installFixtureClock(page);
  await seedLoggedInDashboard(page,{__seedOnce:true,accounts:[{id:"tr",ent:"trade_republic",role:"diario",value:900}],
    settings:{autoPrices:false,theme:"green",expenseBanks:["trade_republic"]},expenses:notis.concat(banco),gemelos:[]});
  await page.addInitScript((a)=>{
    window.__nat={openAccess:0};
    window.Capacitor={isNativePlatform:()=>false,Plugins:{MiCartera:new Proxy({
      notifAccess:async()=>a,
      openNotifAccess:async()=>{window.__nat.openAccess++;return {};},
      addListener:async()=>({remove(){}}),
    },{get:(t,k)=>t[k]||(()=>Promise.resolve({}))})}};
  },acc);
  await page.goto("/");await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
}
const sano={granted:true,health:true,connected:false,lastTrNotifAt:FIXTURE_NOW-18*DAY};

test("Gastos avisa si el lector de TR no oye, «Revisar» abre el acceso y cerrar aguanta la recarga",async({page})=>{
  await abrir(page,sano);
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toContainText("No estoy recibiendo tus notificaciones de Trade Republic");
  await card(page).locator(".v4-bank-issue-info").click();
  await expect(card(page)).toContainText("2 compras de Trade Republic han llegado por el banco");
  await card(page).getByRole("button",{name:"Revisar"}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Aceptar"}).click();   // aviso destacado (col.1 #8)
  await expect.poll(()=>page.evaluate(()=>window.__nat.openAccess)).toBe(1);
  await card(page).getByRole("button",{name:"Cerrar aviso"}).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();await expect(page.locator(".botnav")).toBeVisible();await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(page.locator(".v4-gastos-list-body button.v4-mov").first()).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("con una APK que no sabe contarlo (sin health), no pinta nada",async({page})=>{
  await abrir(page,{granted:true});
  await expect(page.locator(".v4-gastos-list-body button.v4-mov").first()).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});
