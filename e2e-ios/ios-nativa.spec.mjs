import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync, unlinkSync } from "node:fs";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "../e2e/fixtures.mjs";

const java=readFileSync("android/app/src/main/java/com/micartera/app/MiCarteraPlugin.java","utf8");
const android=Array.from(java.matchAll(/public void (\w+)\(PluginCall call\)/g),m=>m[1]);
const ios=["bioAvailable","bioVerify","ensureNotifPerm","showNotification","consumeGoto","setAlertData","saveToDownloads"];
// Repetir el mismo recorrido tras el empaquetado del publicador sin alterar el build local.
let packed;
if(process.env.MC_IOS_MINIFICADO==="1") test.beforeAll(async({},info)=>{
  const file=info.outputPath("index.html");
  execFileSync(process.execPath,["scripts/minify-html.mjs","--out",file]);
  try{ packed=readFileSync(file,"utf8"); }finally{ unlinkSync(file); }
  expect(packed).toContain("function _RcP(");
});
async function setup(page,platform,options={},state={}){
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,route=>route.abort());
  if(packed) await page.route(/^http:\/\/127\.0\.0\.1:\d+\/$/,route=>
    route.fulfill({contentType:"text/html; charset=utf-8",body:packed,headers:{"x-local-packed":"1"}}));
  await seedLoggedInDashboard(page,{__seedOnce:true,settings:{lang:"es",autoPrices:false},...state});
  await page.addInitScript(({platform,methods,options})=>{
    const listeners=new Map();
    const plugin={
      addListener(name,fn){ listeners.set(name,fn); return Promise.resolve({remove(){listeners.delete(name);}}); },
      removeAllListeners(){ listeners.clear(); }
    };
    // Como en el puente, el evento no transporta el destino. Solo consumeGoto lo entrega.
    let pending=options.start||"";
    window.nativeArrivals=[];
    window.nativeReady=value=>{
      pending=value;
      listeners.get("gotoReady")?.({});
    };
    if(options.bank) localStorage.setItem("mc_bk_pend",JSON.stringify({u:"e2e-user",t:Date.now()}));
    const calls=window.nativeCalls=[];
    if(options.lock) localStorage.setItem("bio_cred",JSON.stringify({native:true}));
    if(options.pending){
      localStorage.setItem("_mcChannel","beta");
      localStorage.setItem("_otaPending","99.0.0");
    }
    for(const name of methods) plugin[name]=async args=>{
      calls.push(name);
      if(name==="consumeGoto"){
        const target=pending;
        pending="";
        if(target) window.nativeArrivals.push(target);
        return target?{goto:target}:{};
      }
      if(name==="setAlertData"){
        window.calendarSent=JSON.parse(JSON.stringify(args));
        return {fired:[]};
      }
      if(name==="bioVerify"&&options.lock&&!window.allowUnlock) throw new Error("cancel");
      if(name==="saveToDownloads"){
        const files=window.nativeFiles||(window.nativeFiles=[]);
        const bytes=atob(args.data.split(",")[1]);
        const format=args.mime==="application/json"?JSON.parse(bytes).schema:bytes.slice(1,4);
        files.push({name:args.name,mime:args.mime,title:args.title,body:args.body,format});
        return {ok:false,cancelled:true};
      }
      return {available:true,ok:true,granted:true,fired:[],versionCode:65};
    };
    window.Capacitor={getPlatform:()=>platform,isNativePlatform:()=>true,Plugins:{MiCartera:plugin}};
  },{platform,methods:platform==="ios"?ios:android,options});
  const response=await page.goto("/");
  if(packed) expect(response.headers()["x-local-packed"]).toBe("1");
  return errors;
}

test("iOS · cancelar mantiene la cartera cerrada y el permiso espera",async({page})=>{
  const errors=await setup(page,"ios",{lock:true});
  await expect(page.getByText("No se ha podido comprobar. Vuelve a intentarlo.",{exact:true})).toBeVisible({timeout:30000});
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

test("iOS · Compartir entrega el PNG y el JSON sin avisar al cancelar",async({page})=>{
  const errors=await setup(page,"ios");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const share=page.locator(".askback").getByRole("button",{name:"Compartir",exact:true});
  await page.locator(".set-row",{hasText:"Informe del mes"}).click();
  await expect(page.locator(".ask-preview img.ask-img")).toBeVisible();
  await share.click();
  await expect.poll(()=>page.evaluate(()=>window.nativeFiles?.length)).toBe(1);
  const data=page.locator(".set-sub").filter({hasText:"Genera un fichero JSON"});
  await data.locator("button.set-row").first().click();
  await data.locator("button.set-row").nth(1).click();
  await expect(page.locator(".askback")).not.toContainText(/Descargas|Toca el aviso/i);
  await share.click();
  await expect.poll(()=>page.evaluate(()=>window.nativeFiles.length)).toBe(2);
  const files=await page.evaluate(()=>window.nativeFiles);
  expect(files[0]).toMatchObject({name:expect.stringMatching(/\.png$/),mime:"image/png",format:"PNG"});
  expect(files[1]).toMatchObject({name:expect.stringMatching(/\.json$/),mime:"application/json",format:1});
  for(const file of files) expect(file.title+" "+file.body).not.toMatch(/Descargas|guardado|toca el aviso/i);
  expect(await page.evaluate(()=>window.nativeCalls)).not.toContain("ensureNotifPerm");
  await expect(page.locator(".toast").filter({hasText:/Descargas|guardado|compartido|no se ha podido/i})).toHaveCount(0);
  expect(errors).toEqual([]);
});

for(const platform of ["ios","android"]) test("Ajustes nativos · "+platform,async({page})=>{
  const errors=await setup(page,platform,{pending:platform==="ios"});
  await expect(page.locator(".botnav")).toBeVisible({timeout:30000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const rows=page.locator(".set-row");
  const row=label=>rows.filter({hasText:label});
  await expect(row(/Compartir cartera/i)).toHaveCount(1);
  if(platform==="ios"){
    await expect(row(/Atajo de iPhone/i)).toBeVisible();
    await row(/Atajo de iPhone/i).first().click();
    await expect(page.locator('[data-ios="url"]')).toBeVisible();
    await expect(page.getByText(/Pégalo en el Atajo de iPhone/)).toBeVisible();
    await expect(page.getByText(/canal beta|🚧 beta|permitir instalar|acceso a notificaciones/i)).toHaveCount(0);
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

test("iOS · tocar la víspera abre la ficha y pagar retira solo ese mes",async({page})=>{
  test.info().annotations.push({type:"own-clock"});
  await installFixtureClock(page,Date.parse("2026-12-30T10:15:00Z"));
  const errors=await setup(page,"ios",{},{
    fixed:[{id:"sample",name:"Fibra de prueba",amount:12.34,day:31,freq:"mes",account:"sabadell"}]
  });
  await expect(page.locator(".botnav")).toBeVisible({timeout:30000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const months=()=>page.evaluate(()=>window.calendarSent?.charges.filter(c=>c.id==="sample").map(c=>c.ym));
  await expect.poll(months).toEqual(["2026-12","2027-01"]);
  const row=await page.evaluate(()=>window.calendarSent.charges.find(c=>c.ym==="2026-12"));
  expect(row.generic.body).toContain("Fibra de prueba");
  expect(row.generic.body).not.toMatch(/saldo/i);
  await page.evaluate(id=>{
    document.dispatchEvent(new Event("visibilitychange"));
    window.nativeReady("recibo|"+id);
    document.dispatchEvent(new Event("visibilitychange"));
  },row.id);
  const sheet=page.locator('.v4-sheet[data-sheet="recibo"]');
  await expect(sheet).toBeVisible({timeout:15000});
  await expect(sheet).toContainText("Fibra de prueba");
  await sheet.locator('[data-act="pagado"]').click();
  await sheet.locator('[data-act="a-mano"]').click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(months).toEqual(["2027-01"]);
  expect(await page.evaluate(()=>window.nativeArrivals)).toEqual(["recibo|sample"]);
  const calls=await page.evaluate(()=>window.nativeCalls);
  expect(calls).not.toContain("ensureNotifPerm");
  expect(calls).not.toContain("showNotification");
  expect(errors).toEqual([]);
});

for(const cold of [true,false]) test("iOS · banco "+(cold?"en frío con ok":"con confirmación después de visible"),async({page})=>{
  const token="x".repeat(43), target=cold?"bank|ok":"bank|error|confirm:"+token;
  const errors=await setup(page,"ios",{bank:true,start:cold?target:""},{
    __sessionDelayMs:cold?250:0,
    __cloudRows:{bank_links:[{id:"test",aspsp_name:"Test",status:"active"}]},
    __cloudFns:{
      "bank-confirm":{data:{ok:true,aspsp_name:"Test"},error:null},
      "bank-sync":{data:{ok:true,links:[{aspsp:"Test",ok:true,accounts:[{uid:"a",ok:true,balances:[{type:"ITAV",amount:"25.00"}]}]}]},error:null}
    }
  });
  await expect(page.locator(".botnav")).toBeVisible({timeout:30000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  const invoked=name=>page.evaluate(n=>(window.__e2eInvokes||[]).filter(i=>i.name===n).map(i=>i.body),name);
  if(!cold){
    await expect.poll(()=>page.evaluate(()=>window.nativeCalls.includes("consumeGoto"))).toBe(true);
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    expect(await invoked("bank-confirm")).toEqual([]);
    await page.evaluate(value=>window.nativeReady(value),target);
    await expect.poll(()=>invoked("bank-confirm")).toEqual([{token}]);
  }
  await expect.poll(()=>invoked("bank-sync"),{timeout:15000}).toHaveLength(1);
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  const mark=await page.evaluate(()=>JSON.parse(localStorage.getItem("mc_bk_pend")));
  if(cold) expect(mark?.ok).toBe(1);
  else expect(mark).toBeNull();
  expect(await page.evaluate(()=>window.nativeArrivals)).toEqual([target]);
  expect(await invoked("bank-confirm")).toEqual(cold?[]:[{token}]);
  expect(await invoked("bank-sync")).toHaveLength(1);
  expect(page.url()).not.toContain(token);
  expect(errors).toEqual([]);
});
