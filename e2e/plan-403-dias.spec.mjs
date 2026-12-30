import {test,expect} from "@playwright/test";
import {seedLoggedInDashboard,dismissNews} from "./fixtures.mjs";
test.use({viewport:{width:360,height:740},hasTouch:true,timezoneId:"Europe/Madrid"});
test("Mi ciclo: el recibo del 1 de enero está a dos días el 30 de diciembre",async({page})=>{
 await page.clock.install({time:new Date("2026-12-30T12:00:00Z")});
 await page.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
 await seedLoggedInDashboard(page,{__seedOnce:true,budget:890,bankTx:[],flows:[],oneoffs:[],debts:[],goals:[],reservaLog:[],
 accounts:[{id:"sb",ent:"sabadell",role:"diario",spendFrom:true,value:1700}],
 expenses:[{id:"n",date:"2026-12-29T10:00:00Z",amount:-1700,category:"ingreso",merchant:"Nómina Empresa Prueba",ent:"sabadell",source:"manual"}],
 fixed:[{id:"r",name:"Recibo prueba",amount:45,freq:"mes",day:1,account:"sabadell"}],
 settings:{autoPrices:false,theme:"green",lang:"es",simpleMode:false,budgetCycle:true,expenseBanks:["sabadell"]}});
 await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible({timeout:30000}); await page.waitForFunction(()=>!document.getElementById("mc-load")); await dismissNews(page);
 await page.locator('.botnav-tab[data-tour="plan"]').click();
 const row=page.locator('[data-recibo="fixed_r"].pr6-row');
 await expect(row).toContainText("en 2 días");
 await expect(row.locator(".pr6-when")).toBeVisible();
});
test("Enlace manual anterior: el ingreso ya ha entrado y la ficha conserva el movimiento",async({page})=>{
 await page.clock.install({time:new Date("2026-12-30T12:00:00Z")});
 await page.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
 const mov={id:"p",date:"2026-12-29T10:00:00Z",amount:-120,category:"ingreso",merchant:"Ingreso prueba",ent:"sabadell",source:"ob",status:"BOOK"};
 await seedLoggedInDashboard(page,{__seedOnce:true,budget:890,bankTx:[],oneoffs:[],debts:[],goals:[],reservaLog:[],fixed:[],
 accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:710}],expenses:[mov],flows:[{id:"ing",kind:"income",name:"Ingreso periódico",amount:380,to:"sabadell",day:31,llegadas:{[2026*12+12]:{expenseId:"p",date:"2026-12-29",bank:"sabadell",amount:120,ob:true}}}],
 settings:{autoPrices:false,theme:"green",lang:"es",simpleMode:false,budgetCycle:false,expenseBanks:["sabadell"]}});
 await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible({timeout:30000}); await page.waitForFunction(()=>!document.getElementById("mc-load")); await dismissNews(page);
 await page.locator('.botnav-tab[data-tour="plan"]').click();
 const section=page.getByTestId("plan-entrado"); await expect(section).toBeVisible(); await expect(section).toContainText("Ya ha entrado");
 const row=section.locator('[data-flujo="flow_ing"]'); await section.locator(".pr6-paid-h").click(); await expect(section.locator(".pr6-paid-h")).toHaveAttribute("aria-expanded","true");
 await expect(row).toBeVisible(); await row.click();
 await expect(page.getByTestId("flujo-mov")).toContainText("Ingreso prueba");
 await expect(page.getByTestId("flujo-nota-espera")).toBeVisible();
});
