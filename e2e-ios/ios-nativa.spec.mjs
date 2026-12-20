import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedLoggedInDashboard, dismissNews } from "../e2e/fixtures.mjs";

const java=readFileSync("android/app/src/main/java/com/micartera/app/MiCarteraPlugin.java","utf8");
const android=Array.from(java.matchAll(/public void (\w+)\(PluginCall call\)/g),m=>m[1]);
const ios=["bioAvailable","bioVerify","ensureNotifPerm","showNotification","consumeGoto","setAlertData","saveToDownloads"];
async function setup(page,platform,options={}){
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,route=>route.abort());
  await seedLoggedInDashboard(page,{__seedOnce:true,settings:{lang:"es",autoPrices:false}});
  await page.addInitScript(({platform,methods,options})=>{
    const plugin={addListener:()=>({remove(){}}),removeAllListeners(){}};
    const calls=window.nativeCalls=[];
    if(options.lock) localStorage.setItem("bio_cred",JSON.stringify({native:true}));
    for(const name of methods) plugin[name]=async()=>{
      calls.push(name);
      if(name==="bioVerify"&&options.lock&&!window.allowUnlock) throw new Error("cancel");
      return {available:true,ok:true,granted:true,fired:[],versionCode:65};
    };
    window.Capacitor={getPlatform:()=>platform,isNativePlatform:()=>true,Plugins:{MiCartera:plugin}};
  },{platform,methods:platform==="ios"?ios:android,options});
  await page.goto("/");
  return errors;
}

test("iOS · cancelar mantiene la cartera cerrada y el permiso espera",async({page})=>{
  const errors=await setup(page,"ios",{lock:true});
  await expect(page.getByText("No se pudo verificar. Inténtalo de nuevo.",{exact:true})).toBeVisible({timeout:30000});
  await expect(page.locator(".botnav")).toHaveCount(0);
  await expect(page.getByText("No puedo desbloquear",{exact:true})).toHaveCount(0);
  const calls=await page.evaluate(()=>window.nativeCalls);
  expect(calls.filter(n=>n==="bioVerify")).toHaveLength(1);
  expect(calls).not.toContain("ensureNotifPerm");
  expect(calls).not.toContain("setAlertData");
  await page.evaluate(()=>{window.allowUnlock=true;});
  await page.getByRole("button",{name:"Desbloquear",exact:true}).click();
  await expect(page.locator(".botnav")).toBeVisible({timeout:30000});
  await expect.poll(()=>page.evaluate(()=>window.nativeCalls.includes("setAlertData"))).toBe(true);
  expect(await page.evaluate(()=>window.nativeCalls.includes("ensureNotifPerm"))).toBe(false);
  expect(errors).toEqual([]);
});

for(const platform of ["ios","android"]) test("Ajustes nativos · "+platform,async({page})=>{
  const errors=await setup(page,platform);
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
