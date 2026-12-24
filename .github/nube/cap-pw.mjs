import {createRequire} from "module";const {test,expect}=createRequire(process.env.GITHUB_WORKSPACE+"/package.json")("@playwright/test");
const {seedLoggedInDashboard,dismissNews,gastosSeccion,gastosAbreFiltros,gastosAbreGasto}=await import(process.env.GITHUB_WORKSPACE+"/e2e/fixtures.mjs");
const L=process.env.SAL+"/";
const g=(id,merchant,date,amount,ent,x)=>Object.assign({id,merchant,obName:merchant,date,amount,ent,category:"otros",source:"ob",status:"BOOK"},x||{});
const YM=2026*12+9;
const base=(lang)=>({__seedOnce:true,lastBackup:"2026-10-20",bankTx:[],obBalAt:{"Banco Sabadell":"2026-10-20T08:00:00Z","CaixaBank":"2026-10-20T08:00:00Z"},budget:1200,flows:[],oneoffs:[],aportaciones:[],reservaLog:[],
 settings:{autoPrices:false,theme:"light",lang,simpleMode:false,expenseBanks:["sabadell","caixabank"],catBudgets:{suscripciones:40,super:300}},
 accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:3200,role:"fijos",spendFrom:true},{id:"cx",ent:"caixabank",name:"Cuenta",value:900,role:"ambos"}],
 expenses:[g("n","NOMINA EMPRESA SL","2026-10-01",-2400,"sabadell",{category:"ingreso"}),g("alq9","ALQUILER PISO SL","2026-09-02",850,"sabadell"),g("alq10","ALQUILER PISO SL","2026-10-02",850,"sabadell"),
  g("hip10","PRESTAMO HIPOTECARIO","2026-10-01",641.27,"sabadell",{category:"deudas",debtId:"hipo"}),g("luz","ENERGIA SA","2026-10-08",52.4,"sabadell",{category:"recibos"}),g("sup","SUPERMERCADO","2026-10-12",63.2,"sabadell",{category:"super"}),
  g("gym","GIMNASIO CENTRO","2026-10-14",31,"caixabank"),g("tras","TRANSFERENCIA","2026-10-15",200,"sabadell")],
 fixed:[{id:"net",name:"Internet",amount:40,freq:"mes",day:28,account:"caixabank",category:"recibos"},{id:"alq",name:"Alquiler",amount:850,freq:"mes",day:2,account:"sabadell"},{id:"gim",name:"Gimnasio",amount:35,freq:"mes",day:14,account:"caixabank"},
  {id:"mov",name:"Móvil",amount:30,freq:"mes",day:25,account:"sabadell",category:"suscripciones"},{id:"net2",name:"Netflix",amount:12.99,freq:"mes",day:5,account:"sabadell",category:"suscripciones"}],
 debts:[{id:"hipo",ent:"familia",name:"Hipoteca",value:140000,original:160000,monthly:640,account:"sabadell",day:1,asOf:YM},{id:"coche",ent:"familia",name:"Préstamo coche",value:6000,original:9000,monthly:200,account:"caixabank",asOf:YM}],
 goals:[{id:"g1",name:"Viaje",emoji:"✈️",target:3000,saved:100,deadline:"2027-08"},{id:"g2",name:"Colchón",emoji:"🛟",target:5000,saved:900}]});
async function abre(page,lang,x,cuando,tab="plan"){test.info().annotations.push({type:"own-clock"});await page.clock.install({time:new Date(cuando||"2026-10-20T12:00:00+02:00")});await page.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
 await seedLoggedInDashboard(page,Object.assign(base(lang),x||{}));await page.goto("/");await expect(page.locator(".botnav")).toBeVisible({timeout:15000});await page.waitForFunction(()=>!document.getElementById("mc-load"));await dismissNews(page);await page.locator(`.botnav-tab[data-tour="${tab}"]`).click();await page.waitForTimeout(700);}
const foto=async(page,lang,n)=>{await page.waitForTimeout(700);await page.screenshot({path:L+n+"-"+lang+".png"});};
const prueba=async(f)=>{try{await f();return 1;}catch(e){console.log("  FALTA:",test.info().title,String(e).split("\n")[0].slice(0,160));return 0;}};
const alto=(page,h)=>page.setViewportSize({width:360,height:h||780});
const ev=(page,n,d)=>page.evaluate(([n,d])=>window.dispatchEvent(new CustomEvent(n,{detail:d||{}})),[n,d]);
const larga=async(page,lang,n,h)=>{await alto(page,h);await foto(page,lang,n);await alto(page);};
const ME="e2e-user",OTRO="u-pareja",HID="h-e2e";
const HOGAR={household_members:[{household_id:HID,user_id:ME,role:"owner"},{household_id:HID,user_id:OTRO,role:"member"}],households:[{id:HID,name:"Casa",invite_code:"ABC123",created_by:ME}],household_snapshots:[{household_id:HID,user_id:OTRO,published_at:"2026-10-18T10:00:00Z",payload:{displayName:"Pareja",netWorth:1000,accounts:[],fixedTop:[]}}]};
const BL=[{aspsp_name:"Banco de Sabadell",aspsp_country:"ES",iban:"ES11",status:"active",valid_until:"2026-12-20T08:00:00Z",last_sync:"2026-10-20T08:00:00Z",accounts:[{uid:"a1"}]},{aspsp_name:"CaixaBank",aspsp_country:"ES",iban:"ES22",status:"expired",valid_until:"2026-10-18T08:00:00Z",last_sync:"2026-10-18T08:00:00Z",accounts:[{uid:"a2"}]},{aspsp_name:"Revolut",aspsp_country:"ES",iban:"ES33",status:"pending",valid_until:null,last_sync:null,accounts:[]}];
const BANCOS={__cloudRows:{bank_links:BL},__cloudFns:{"bank-aspsps":{data:{ok:true,aspsps:["CaixaBank","Revolut","BBVA"].map(name=>({name,country:"ES"}))},error:null}},hasBankLink:true,obAccounts:[{key:"a1",ent:"sabadell",aspsp:"Banco de Sabadell",name:"Cuenta",value:2184.3,cur:"EUR"},{key:"a2",ent:"caixabank",aspsp:"CaixaBank",name:"Cuenta",value:1208.44,cur:"EUR"}]};
const INV={investments:[{id:"i1",ent:"trade_republic",name:"Fondo e2e",isin:"IE00E2E",shares:1,value:90,cost:80,cur:"EUR"},{id:"i2",ent:"myinvestor",name:"Fondo dos",isin:"IE00E2F",shares:2,value:190,cur:"EUR"}],settings:{autoPrices:false,theme:"light",brokersOn:["trade_republic","myinvestor"]}};
const con=(lang,x)=>Object.assign({},x,x.settings?{settings:Object.assign({},base(lang).settings,x.settings)}:{});
for(const lang of["es","en","ca"]){
 test("inicio "+lang,async({page})=>{await abre(page,lang,{},null,"inicio");await larga(page,lang,"01-inicio",1700);});
 test("inicio sin limite "+lang,async({page})=>{await abre(page,lang,{budget:0},null,"inicio");await larga(page,lang,"02-inicio-sin-presupuesto",1500);});
 test("recibo cerca "+lang,async({page})=>{await abre(page,lang,{},"2026-10-31T12:00:00+01:00","inicio");await larga(page,lang,"03-inicio-recibo-manana",1500);});
 test("cartera "+lang,async({page})=>{await abre(page,lang,con(lang,INV),null,"cartera");await larga(page,lang,"04-cartera",1900);
  await prueba(async()=>{await page.locator('.page-live [data-account-id="sb"], .page-live [data-acc="sb"], .page-live .v4-acc-row').first().click({timeout:3000});await larga(page,lang,"05-ficha-cuenta",1100);});});
 test("ajustes "+lang,async({page})=>{await abre(page,lang,{},null,"inicio");await ev(page,"mc-open-settings");await expect(page.locator(".set-card").first()).toBeVisible({timeout:10000});await foto(page,lang,"06-ajustes");
  await page.evaluate(()=>document.querySelectorAll(".settings-push .set-sub[data-grp]").forEach(s=>{if(!s.querySelector(".collapsible.open"))s.querySelector("button.set-row").click();}));await larga(page,lang,"07-ajustes-abiertos",4200);});
 test("bancos "+lang,async({page})=>{await abre(page,lang,BANCOS,null,"inicio");await ev(page,"mc-open-banks",{focus:null});await larga(page,lang,"08-mis-bancos",1000);
  await prueba(async()=>{await page.locator('.v4-banks-push .bk-row[data-aspsp="CaixaBank"]').click({timeout:3000,position:{x:90,y:20}});await foto(page,lang,"09-ficha-banco-caducado");});});
 test("hogar "+lang,async({page})=>{await abre(page,lang,{__cloudRows:HOGAR},null,"inicio");await ev(page,"mc-open-shared");await page.locator("[data-hogar]").waitFor({timeout:10000});await larga(page,lang,"10-hogar",1500);
  await page.locator('[data-act="hh-regen"]').click();await foto(page,lang,"11-hogar-codigo-nuevo");});
 test("sin hogar "+lang,async({page})=>{await abre(page,lang,{},null,"inicio");await ev(page,"mc-open-shared");await page.waitForTimeout(1200);await larga(page,lang,"12-hogar-vacio",1100);});
 test("compartir "+lang,async({page})=>{await abre(page,lang,{},null,"inicio");await ev(page,"mc-open-settings");await page.locator(".set-card").first().waitFor();const s=await page.evaluate(()=>t("cd_title"));await page.locator(".set-row",{hasText:s}).first().click();await page.locator('[data-sheet="compartir-datos"]').waitFor({timeout:10000});await foto(page,lang,"13-compartir");});
 test("historico "+lang,async({page})=>{await abre(page,lang,BANCOS,null,"inicio");await ev(page,"mc-open-settings");await page.locator(".set-card").first().waitFor();await page.evaluate(()=>document.querySelectorAll(".settings-push .set-sub[data-grp]").forEach(s=>{if(!s.querySelector(".collapsible.open"))s.querySelector("button.set-row").click();}));await page.waitForTimeout(600);
  const s=await page.evaluate(()=>t("bp_hist_btn"));await page.locator("button.set-row",{hasText:s}).first().click();await foto(page,lang,"14-historico");});
 test("bienvenida "+lang,async({browser})=>{const c=await browser.newContext({viewport:{width:360,height:780},deviceScaleFactor:2,locale:{es:"es-ES",en:"en-GB",ca:"ca-ES"}[lang],baseURL:"http://127.0.0.1:4935"});const page=await c.newPage();await page.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());await page.goto("/");await expect(page.locator(".v4-ob-title")).toBeVisible({timeout:20000});await page.waitForFunction(()=>!document.getElementById("mc-load"));await foto(page,lang,"15-bienvenida");
  await prueba(async()=>{const s=await page.evaluate(()=>t("au_signin"));await page.getByText(s,{exact:false}).first().click({timeout:3000});await page.getByTestId("auth-title").waitFor({timeout:4000});await foto(page,lang,"16-entrar");});await c.close();});
}
