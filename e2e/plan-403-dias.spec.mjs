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
test("Saldo inicial: cabecera y hoja pintan la misma cifra sin cambiar el límite",async({page})=>{
 await page.clock.install({time:new Date("2026-11-21T11:00:00Z")});
 await page.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
 const mov=(id,date,amount,merchant,category)=>({id,date,amount,merchant,category,ent:"sabadell",source:"ob",status:"BOOK",obAcc:"synthetic-1",extId:id});
 await seedLoggedInDashboard(page,{__seedOnce:true,budget:890,bankTx:[],oneoffs:[],debts:[],goals:[],reservaLog:[],flows:[],_netoUnaCuenta:true,trAnchor:"2026-11",cierreSinDiaria:"2026-11",
 fixed:[{id:"r",name:"Recibo prueba",amount:45,freq:"mes",day:25,account:"sabadell"}],
 accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:1883.42,balSaldo:1883.42,bankIban:"synthetic-1",anclaReglas:{r:240,v:1883.42,t:"2026-11-21T10:00:00Z"}}],
 expenses:[mov("n","2026-11-03T10:00:00Z",-1950,"Nómina prueba","ingreso"),mov("g","2026-11-05T10:00:00Z",175.25,"Super prueba","super"),mov("a","2026-11-06T10:00:00Z",-28.31,"Abono prueba","ingreso")],
 settings:{autoPrices:false,theme:"green",lang:"es",simpleMode:false,budgetCycle:false,expenseBanks:["sabadell"]}});
 await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible({timeout:30000}); await page.waitForFunction(()=>!document.getElementById("mc-load")); await dismissNews(page);
 await page.locator('.botnav-tab[data-tour="plan"]').click();
 const cabecera=page.getByTestId("plan-reparto-res-cabecera"); await expect(cabecera).toBeVisible(); const txt=await cabecera.innerText();
 await page.getByTestId("plan-reparto-chip").click();
 await page.getByTestId("plan-reparto-hoja").locator('[data-k="entradas"]').click();
 const saldo=page.getByTestId("plan-reparto-ya-tenias"); await expect(saldo).toContainText("80,36"); await expect(saldo).toContainText("Sabadell");
 await expect(page.getByTestId("plan-reparto-total-con")).toContainText("Para este mes");
 for(const row of [saldo,page.getByTestId("plan-reparto-total-con")]) expect(await row.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await page.getByTestId("plan-reparto-detalle").locator(".rpt-sback").click();
 const res=page.getByTestId("plan-reparto-res"); await expect(res).toBeVisible();
 const lab=await res.locator(".cas-res-l").innerText(), cifra=await res.getByTestId("plan-reparto-cifra").innerText(); expect(txt).toBe(lab+" "+cifra);
 for(const row of [res]) expect(await row.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});
test("Mi ciclo en enero: enlace del 30 de diciembre de otro banco",async({page})=>{
 await page.clock.install({time:new Date("2026-12-30T12:00:00Z")});
 await page.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
 await seedLoggedInDashboard(page,{__seedOnce:true,budget:890,bankTx:[],oneoffs:[],debts:[],goals:[],reservaLog:[],fixed:[],
 accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:710},{id:"rev",ent:"revolut",role:"diario",value:412,spendFrom:true}],
 expenses:[{id:"p",date:"2026-12-30T09:00:00Z",amount:-380,category:"ingreso",merchant:"Ingreso otro banco",ent:"revolut",source:"ob",status:"BOOK"},{id:"n",date:"2026-12-29T10:00:00Z",amount:-1700,category:"ingreso",merchant:"Nómina prueba",ent:"sabadell",source:"manual"}],
 flows:[{id:"ing",kind:"income",name:"Ingreso periódico",amount:380,to:"sabadell",day:1,llegadas:{[2027*12+1]:{expenseId:"p",date:"2026-12-30",bank:"revolut",amount:380,ob:true}}}],
 settings:{autoPrices:false,theme:"green",lang:"es",simpleMode:false,budgetCycle:true,expenseBanks:["sabadell"]}});
 await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible({timeout:30000}); await page.waitForFunction(()=>!document.getElementById("mc-load")); await dismissNews(page);
 await page.locator('.botnav-tab[data-tour="plan"]').click();
 const section=page.getByTestId("plan-entrado"); await expect(section).toBeVisible(); await expect(section).toContainText("Ya ha entrado"); await section.locator(".pr6-paid-h").click();
 const row=section.locator('[data-flujo="flow_ing"]'); await expect(row).toContainText("30"); await expect(row).toContainText("dic"); await row.click();
 await expect(page.getByTestId("flujo-mov")).toContainText("Ingreso otro banco");
 await expect(page.getByTestId("flujo-otro-banco")).toBeVisible(); await expect(page.getByTestId("flujo-nota-espera")).toBeVisible();
});
test("El Sí anterior se recupera: próxima nómina y Deshacer persistente",async({page})=>{
 const clock=new Date("2026-12-30T12:00:00Z"); await page.clock.install({time:clock});
 await page.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
 const mov={id:"nom",ent:"sabadell",date:"2026-12-30T10:00:00Z",amount:-1735,merchant:"NOMINA EMPRESA EJEMPLO",obName:"NOMINA EMPRESA EJEMPLO",category:"ingreso",source:"ob",status:"BOOK",obAcc:"fake-1",extId:"fake-x"};
 const clave="traspasoNo|adelanto7|"+JSON.stringify({e:[mov.id,JSON.stringify([mov.ent,mov.date.slice(0,10),mov.amount,mov.obName]),mov.obAcc,mov.extId],r:"si",f:"nomina",m:2026*12+12,p:[]});
 await seedLoggedInDashboard(page,{__seedOnce:true,budget:890,bankTx:[],oneoffs:[],debts:[],goals:[],reservaLog:[],fixed:[],_netoUnaCuenta:true,trAnchor:"2026-12",cierreSinDiaria:"2026-12",reciboNo:[clave],reciboNoAt:{[clave]:+clock},
 accounts:[{id:"s",ent:"sabadell",role:"fijos",value:210,bankIban:"fake-1",balSaldo:210,anclaReglas:{r:240,v:210,t:"2026-12-30T11:00:00Z"}}],expenses:[mov],flows:[{id:"nomina",kind:"income",name:"Nomina",amount:1685,to:"sabadell",when:"last"}],
 settings:{autoPrices:false,theme:"green",lang:"es",simpleMode:false,budgetCycle:true,expenseBanks:["sabadell"]}});
 await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible({timeout:30000}); await page.waitForFunction(()=>!document.getElementById("mc-load")); await dismissNews(page);
 await page.locator('.botnav-tab[data-tour="plan"]').click();
 const row=page.getByTestId("plan-income").locator('[data-flujo="flow_nomina"]');
 await expect(row).toContainText(/1\.735,00/); await expect(row).toContainText("lo que aceptaste el 30"); await expect(page.locator("[data-proxima-deshacer]")).toHaveCount(0); expect(await row.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true); await row.click();
 await expect(page.getByTestId("flujo-proxima-nomina")).toBeVisible(); await expect(page.getByTestId("flujo-previa-cobrada")).toContainText("ya entró el 30");
 await page.getByTestId("flujo-proxima-nomina").getByRole("button",{name:"Deshacer"}).click();
 await expect(page.getByTestId("flujo-proxima-nomina")).toHaveCount(0); await expect(page.getByTestId("flujo-importe")).toContainText(/1\.685,00/);
 await page.reload();await expect(page.locator(".botnav")).toBeVisible({timeout:30000});await page.waitForFunction(()=>!document.getElementById("mc-load"));await dismissNews(page);await page.locator('.botnav-tab[data-tour="plan"]').click();
 await expect(page.getByTestId("plan-income").locator('[data-flujo="flow_nomina"]')).toContainText(/1\.685,00/);
});
