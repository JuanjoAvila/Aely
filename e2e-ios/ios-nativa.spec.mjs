import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedLoggedInDashboard, dismissNews } from "../e2e/fixtures.mjs";

const java=readFileSync("android/app/src/main/java/com/micartera/app/MiCarteraPlugin.java","utf8");
const android=Array.from(java.matchAll(/public void (\w+)\(PluginCall call\)/g),m=>m[1]);
const ios=["bioAvailable","bioVerify","ensureNotifPerm","showNotification","consumeGoto","setAlertData","saveToDownloads"];
for(const platform of ["ios","android"]) test("Ajustes nativos · "+platform,async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,route=>route.abort());
  await seedLoggedInDashboard(page,{__seedOnce:true,settings:{lang:"es",autoPrices:false}});
  await page.addInitScript(({platform,methods})=>{
    const plugin={addListener:()=>({remove(){}}),removeAllListeners(){}};
    for(const name of methods) plugin[name]=async()=>({available:true,ok:true,granted:true,fired:[],versionCode:65});
    window.Capacitor={getPlatform:()=>platform,isNativePlatform:()=>true,Plugins:{MiCartera:plugin}};
  },{platform,methods:platform==="ios"?ios:android});
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const rows=page.locator(".set-row");
  const row=label=>rows.filter({hasText:label});
  await expect(row(/Compartir cartera/i)).toHaveCount(1);
  if(platform==="ios"){
    await expect(row(/Atajo de iPhone/i)).toBeVisible();
    await row(/^.*Tu cuenta/i).first().click();
    await expect(row(/Face ID/)).toBeVisible();
    await expect(page.locator(".set-card").filter({hasText:/Android|APK|permitir instalar|lector de (avisos|notificaciones)/i})).toHaveCount(0);
    await expect(row(/widget|Actualizaciones|APK|Acceso a notificaciones|Android|permitir instalar/i)).toHaveCount(0);
  }else{
    await expect(row(/Atajo de iPhone|Face ID/)).toHaveCount(0);
    for(const label of [/desbloqueo con huella/i,/Banco del widget/i,/Actualizaciones/i,/Acceso a notificaciones/i])
      await expect(row(label)).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});
