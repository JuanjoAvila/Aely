/* Portada de Plan §5bis + NO-GO 17/9 + addendum Claude 1845Z. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

const RELOJ = new Date("2026-09-10T12:00:00Z");

test("REPRODUCE: el segundo entra antes de que la app se apunte", async ({ page }) => {
  await page.clock.install({time:RELOJ});
  const cloudState={accounts:[{id:"sb",ent:"sabadell",value:3000,role:"fijos"}],
    investments:[],debts:[],fixed:[],flows:[{id:"nom",kind:"income",name:"Nómina",amount:2000,to:"sabadell",day:15}],
    expenses:[],budget:777,_savedAt:1};
  await seedLoggedInDashboard(page,{
    __authEvent:"SIGNED_IN",__authEventUserId:"other-user",__authEventDelayMs:"suelta",
    __cloudRows:{app_state:[{user_id:"other-user",data:cloudState,updated_at:"2026-09-10T00:00:00Z"}]},
    _savedAt:2,bankTx:[{id:"salary",ent:"sabadell",date:"2026-09-08",amount:-2000,merchant:"Empresa",status:"BOOK"}],
  });
  await page.addInitScript(() => {
    let alta; window.__altas=0;
    Object.defineProperty(window.__e2eSuelta,"auth",{get:() => alta,set:(f) => { alta=f; window.__altas++; f(); }});
  });
  await page.goto("/");
  await page.waitForFunction(() => window.__altas>=2);
  await page.waitForTimeout(4000);
  await expect(page.locator(".botnav")).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const s=JSON.parse(localStorage.getItem("micartera_v3")||"{}");
    return [s.budget,(s.bankTx||[]).length,s.flows?.[0]?.paidDay||null];
  })).toEqual([500,1,null]);
});

for(const FRENO of [1,6,20]){
test("VIEJA con freno "+FRENO+"", async ({ page }) => {
  test.setTimeout(120000);
  await page.clock.install({time:RELOJ});
  const cloudState={accounts:[{id:"sb",ent:"sabadell",value:3000,role:"fijos"}],
    investments:[],debts:[],fixed:[],flows:[{id:"nom",kind:"income",name:"Nómina",amount:2000,to:"sabadell",day:15}],
    expenses:[],budget:777,_savedAt:1};
  await seedLoggedInDashboard(page,{
    __authEvent:"SIGNED_IN",__authEventUserId:"other-user",__authEventDelayMs:300,
    __cloudRows:{app_state:[{data:cloudState,updated_at:"2026-09-10T00:00:00Z"}]},
    _savedAt:2,bankTx:[{id:"salary",ent:"sabadell",date:"2026-09-08",amount:-2000,merchant:"Empresa",status:"BOOK"}],
  });
  const cdp=await page.context().newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate",{rate:FRENO});
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:60000});
  await page.waitForTimeout(400);
  await page.waitForTimeout(6000);
  console.log("VIEJA freno "+FRENO+": "+await page.evaluate(() => { const s=JSON.parse(localStorage.getItem("micartera_v3")||"{}");
    return JSON.stringify([s.budget,s.bankTx?.length,s.flows?.[0]?.paidDay||null]); }));
});

test("CORREGIDA con freno "+FRENO+"", async ({ page }) => {
  test.setTimeout(120000);
  await page.clock.install({time:RELOJ});
  const cloudState={accounts:[{id:"sb",ent:"sabadell",value:3000,role:"fijos"}],
    investments:[],debts:[],fixed:[],flows:[{id:"nom",kind:"income",name:"Nómina",amount:2000,to:"sabadell",day:15}],
    expenses:[],budget:777,_savedAt:1};
  await seedLoggedInDashboard(page,{
    __authEvent:"SIGNED_IN",__authEventUserId:"other-user",__authEventDelayMs:"suelta",
    __cloudRows:{app_state:[{user_id:"other-user",data:cloudState,updated_at:"2026-09-10T00:00:00Z"}]},
    _savedAt:2,bankTx:[{id:"salary",ent:"sabadell",date:"2026-09-08",amount:-2000,merchant:"Empresa",status:"BOOK"}],
  });
  await page.addInitScript(() => {
    let alta; window.__altas=0;
    Object.defineProperty(window.__e2eSuelta,"auth",{get:() => alta,set:(f) => { alta=f; window.__altas++; }});
  });
  const cdp=await page.context().newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate",{rate:FRENO});
  await page.goto("/");
  await page.waitForFunction(() => window.__altas>=2);
  await page.evaluate(() => window.__e2eSuelta.auth());
  await expect(page.locator(".botnav")).toBeVisible({timeout:60000});
  await expect.poll(() => page.evaluate(() => {
    const s=JSON.parse(localStorage.getItem("micartera_v3")||"{}");
    return [s.budget,(s.bankTx||[]).length,s.flows?.[0]?.paidDay||null,s._historyOwner];
  })).toEqual([777,0,null,"other-user"]);
});

}
