/* EDITAR PRESUPUESTO MENSUAL (feedback 18/9, punto 8).
 *
 * La prueba entra por la tarjeta real de Inicio: el editor debe usar una cifra más contenida y
 * conservarse montado mientras sale. Guardar sigue cambiando solo `budget`; movimiento reducido
 * no obliga a esperar una animación que el usuario ha pedido quitar. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosRoot, gastosCifra, gastosEstado, gastosAbreFiltros, gastosCierraFiltros } from "./fixtures.mjs";

/* Gastos v5 (20/10/2026): la tarjeta resumen se fue. Su cifra es `gastos-cifra`, el «quedan X» es
   el margen de la línea (`gastos-estado`: «X € por debajo/encima»), el desglose gastos/ingresos del
   balance es `gastos-desglose` y el periodo se lee en `data-periodo` (se elige en Filtros). */
const desglose=(page)=>gastosRoot(page).getByTestId("gastos-desglose");

test.use({ viewport:{width:375,height:812}, hasTouch:true });
// En inglés las cifras van en formato inglés («1,000.50 €»): la misma cifra, con los separadores cambiados.
const cifra=(lang,txt)=>lang==="en"?txt.replace(/[.,]/g,(c)=>c==="."?",":"."):txt;

for(const caso of [
  {lang:"es", pace:"43 € al día durante 16 días", start:"Aquí empieza el mes"},
  {lang:"en", pace:"43 € a day for 16 days", start:"Your month starts here"},
  {lang:"ca", pace:"43 € al dia durant 16 dies", start:"Aquí comença el mes"},
]) test(`Inicio conserva la frase de gasto con ingresos mayores (${caso.lang})`,async({page})=>{
  await page.clock.install({time:new Date("2026-09-15T12:00:00Z")});
  await seedLoggedInDashboard(page,{
    budget:1000,
    settings:{autoPrices:false,theme:"green",lang:caso.lang,gTotalMode:"net"},
    accounts:[{id:"tr",ent:"trade_republic",name:"Efectivo",value:1000,role:"diario",spendFrom:true}],
    expenses:[
      {id:"g",date:"2026-09-14T12:00:00Z",amount:300,merchant:"Compra",category:"super",ent:"trade_republic"},
      // Es la nómina (26/10/2026): desde que el mes natural resta los ingresos SALVO la nómina, un
      // ingreso de 1.000 sin nombre sí devolvería margen. Lo que se protege es que la nómina no.
      {id:"i",date:"2026-09-14T12:00:00Z",amount:-1000,merchant:"Nómina",category:"ingreso",ent:"trade_republic"},
    ],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const dash=page.locator(".v4-budget");
  // El anillo cuenta lo usado: 300 de 1000 es un 30 % (quedan 700), y a 16 días del 1/10 son 43 al día.
  await expect(dash.locator(".v4-ring")).toHaveText("30%");
  await expect(dash.locator(".v42-cycle-amount>.serif")).toHaveText("700 €");
  await expect(dash.locator(".v42-cycle-of")).toContainText(cifra(caso.lang,"1.000"));
  await expect(dash.getByTestId("inicio-cycle-pace")).toHaveText(caso.pace);
  await expect(dash).not.toContainText(caso.start);
  await expect(page.locator("[data-testid='dash-budget-streak']")).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toContainText(/700/);
  await expect(desglose(page)).toContainText(/300/);
});

for(const caso of [
  {lang:"es",pace:"0 € al día durante 28 días",period:"Mi ciclo"},
  {lang:"en",pace:"0 € a day for 28 days",period:"My cycle"},
  {lang:"ca",pace:"0 € al dia durant 28 dies",period:"El meu cicle"},
]) test(`Inicio y Gastos dan el mismo neto y margen en Mi ciclo (${caso.lang})`,async({page})=>{
  await page.clock.install({time:new Date("2026-09-28T12:00:00Z")});
  await seedLoggedInDashboard(page,{
    budget:1000,
    settings:{autoPrices:false,theme:"green",lang:caso.lang,gTotalMode:"split",budgetCycle:true,expenseBanks:["sabadell"]},
    accounts:[{id:"sb",ent:"sabadell",name:"Diaria",value:1000,role:"diario",spendFrom:true}],
    expenses:[
      {id:"antes",date:"2026-09-20T12:00:00Z",amount:200,merchant:"Compra anterior",category:"super",ent:"sabadell"},
      {id:"nomina",date:"2026-09-26T12:00:00Z",amount:-2000,merchant:"Nómina",category:"ingreso",ent:"sabadell"},
      {id:"gasto",date:"2026-09-27T12:00:00Z",amount:1450,merchant:"Compra",category:"super",ent:"sabadell"},
      {id:"ingreso",date:"2026-09-27T14:00:00Z",amount:-470,merchant:"Ingreso recibido",category:"ingreso",ent:"revolut"},
    ],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const dash=page.locator(".v4-budget");
  // E3 4.26.264: el «Ingreso recibido» de 470 (genérico, >=200, no es nómina) NO devuelve margen al ciclo:
  // se usan 1450 de 1000 (145 %) y se pasa 450 €; ya no hay ritmo diario.
  await expect(dash.locator(".v4-ring")).toHaveText("145%");
  await expect(dash.locator(".v42-cycle-amount>.serif")).toHaveText("450 €");
  await expect(dash.locator(".v42-cycle-of")).toContainText(cifra(caso.lang,"1.000"));
  await expect(dash.getByTestId("inicio-cycle-pace")).toHaveCount(0);
  await expect(page.locator(".v4-budget-foot")).toHaveCount(0);
  await expect(dash.locator(".v4-budget-txt .ph")).not.toContainText(/1\.?450/);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo","cycle");
  // 4.26.276 (62f625235): la cabecera sigue la MISMA regla que el margen. El ingreso grande que el
  // ciclo aparta (470, genérico) ya no se netea en la cifra: antes salía 980 con un margen que no lo
  // contaba (caso real del 01/12: «+496 € a tu favor» con el margen en contra).
  await expect(gastosCifra(page)).toHaveText(cifra(caso.lang,"1.450,00 €"));
  await expect(desglose(page)).toHaveCount(0); // ni «Han entrado 470»: ese ingreso está apartado
  await expect(gastosEstado(page)).toContainText({es:"450 € por encima",en:"450 € over",ca:"450 € per sobre"}[caso.lang]);
});

for(const caso of [
  // E3 4.26.264: el ingreso genérico de 780 (>=200, no es nómina) NO devuelve margen y el ciclo nunca
  // muestra más margen que el límite (tope): con gasto 100 quedan 900 de 1000 (10 %).
  {income:780,pct:"10%",remaining:"900,00",progress:"100"},
  {income:50,pct:"115%",remaining:"-150,00",progress:"1150"},
]) test(`Mi ciclo explica el margen con ingreso ${caso.income}`,async({page})=>{
  await page.clock.install({time:new Date("2026-09-28T12:00:00Z")});
  await seedLoggedInDashboard(page,{
    budget:1000,settings:{autoPrices:false,theme:"green",lang:"es",budgetCycle:true},
    accounts:[{id:"sb",ent:"sabadell",name:"Diaria",value:1000,role:"diario",spendFrom:true}],
    expenses:[
      {id:"nomina",date:"2026-09-26T12:00:00Z",amount:-2000,merchant:"Nómina",category:"ingreso",ent:"sabadell"},
      {id:"gasto",date:"2026-09-27T12:00:00Z",amount:caso.income===780?100:1200,merchant:"Compra",category:"super",ent:"sabadell"},
      {id:"ingreso",date:"2026-09-27T14:00:00Z",amount:-caso.income,merchant:"Ingreso recibido",category:"ingreso",ent:"revolut"},
    ],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const dash=page.locator(".v4-budget");
  await expect(dash.locator(".v4-ring")).toHaveText(caso.pct);
  await expect(dash.locator(".v42-cycle-amount>.serif")).toHaveText((caso.income===780?"900":"150")+" €");
  await expect(dash).toHaveAttribute("data-state",caso.income===780?"start":"over");
  if(caso.income===780) await expect(dash.getByTestId("inicio-cycle-pace")).toHaveText("32 € al día durante 28 días");
  else await expect(dash.getByTestId("inicio-cycle-pace")).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosEstado(page)).toContainText(caso.income===780?"900 € por debajo":"150 € por encima");
  // Con 780 (grande, genérico) la cifra ya no lo netea desde la 4.26.276 (62f625235): misma regla que
  // el margen, solo los 100 de gasto. Con 50 (pequeño) sube el margen (150 por encima, no 200)
  // pero lo gastado sigue siendo 1.200: lo que entra se dice aparte (21/12/2026).
  await expect(gastosCifra(page)).toHaveText(caso.income===780?"100,00 €":"1.200,00 €");
  await expect(gastosEstado(page).locator(caso.income===780?".gx-tone-mint":".gx-tone-coral")).toHaveCount(1);
});

test("Inicio conserva la frase de gasto también con balance desfavorable",async({page})=>{
  await page.clock.install({time:new Date("2026-09-15T12:00:00Z")});
  await seedLoggedInDashboard(page,{
    budget:1000,settings:{autoPrices:false,theme:"green",lang:"es",gTotalMode:"net"},
    accounts:[{id:"tr",ent:"trade_republic",name:"Efectivo",value:1000,role:"diario",spendFrom:true}],
    expenses:[
      {id:"g",date:"2026-09-14T12:00:00Z",amount:300,merchant:"Compra",category:"super",ent:"trade_republic"},
      {id:"i",date:"2026-09-14T12:00:00Z",amount:-100,merchant:"Ingreso",category:"ingreso",ent:"trade_republic"},
    ],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const dash=page.locator(".v4-budget");
  // Oráculo cambiado el 26/10/2026: el ingreso de 100 (no es nómina) devuelve margen en el mes
  // natural: 300 − 100 = 200 usados (20 %), quedan 800 (antes 700, el bruto); a 16 días, 50 al día.
  await expect(dash.locator(".v4-ring")).toHaveText("20%");
  await expect(dash.locator(".v42-cycle-amount>.serif")).toHaveText("800 €");
  await expect(dash.locator(".v4-budget-txt .ph")).not.toContainText(/[−-]\s*300/);
  await expect(dash.locator(".v4-budget-txt .ph")).not.toContainText("Balance en contra");
  await expect(dash.getByTestId("inicio-cycle-pace")).toHaveText("50 € al día durante 16 días");
  await expect(dash).toHaveAttribute("aria-label",/^Vas sobrado\. Te quedan 800 € libres de 1\.000 €/);
});

test("el cobro del 26 reinicia el presupuesto opcional y Mi ciclo abre por defecto",async({page})=>{
  await page.clock.install({time:new Date("2026-09-25T12:00:00Z")});
  await seedLoggedInDashboard(page,{
    __seedOnce:true,budget:1000,
    settings:{autoPrices:false,theme:"green",lang:"es",gTotalMode:"net",budgetCycle:true},
    expenses:[
      {id:"agosto",date:"2026-08-26T12:00:00Z",amount:-2000,merchant:"Nómina",category:"ingreso"},
      {id:"previos",date:"2026-09-20T12:00:00Z",amount:600,merchant:"Compras",category:"super"},
      {id:"septiembre",date:"2026-09-26T12:00:00Z",amount:-2000,merchant:"Nómina",category:"ingreso"},
      {id:"traspaso",date:"2026-09-27T12:00:00Z",amount:-500,merchant:"Movimiento",category:"traspaso"},
      {id:"bizum",date:"2026-09-27T14:00:00Z",amount:-250,merchant:"Bizum recibido",category:"ingreso"},
    ],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const ajustesIniciales=page.locator(".settings-push.open").filter({has:page.getByRole("heading",{name:/Ajustes/i})});
  if(await ajustesIniciales.count()) await ajustesIniciales.locator(".settings-push-h .back").click();
  await expect(page.locator(".v42-cycle-amount>.serif")).toHaveText("400 €");
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo","cycle");
  // La ayuda de Mi ciclo (qué cobro lo ancla) vive en Filtros → Periodo desde la tanda 2.
  await gastosAbreFiltros(page);
  await expect(page.locator(".v4-cycle-box")).toContainText(/26\/0?8/);
  await gastosCierraFiltros(page);
  await expect(gastosCifra(page)).toContainText(/600/);
  await page.clock.pauseAt(new Date("2026-09-26T08:00:00Z"));
  await page.clock.resume();
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible();
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo","cycle");
  await gastosAbreFiltros(page);
  await expect(page.locator(".v4-cycle-box")).toContainText(/26\/0?9/);
  await gastosCierraFiltros(page);
  // El ciclo nuevo ya no arrastra los 600 del anterior: el margen vuelve a ser el límite entero
  // (el Bizum del 27 aún no ha llegado a esta hora).
  await expect(gastosCifra(page)).not.toContainText(/600/);
  await expect(gastosEstado(page)).toContainText("1.000 € por debajo");
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  await expect(page.locator(".v4-budget")).toHaveAttribute("aria-label",/^Ciclo recién empezado\. /);
  await page.clock.pauseAt(new Date("2026-09-28T10:00:00Z"));
  await page.clock.resume();
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible();
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreFiltros(page);
  await expect(page.locator(".v4-cycle-box")).toContainText(/26\/0?9/);
  await gastosCierraFiltros(page);
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  await page.locator(".v4-avatar").click();
  await page.getByRole("button",{name:/Ir a Ajustes/i}).click();
  const ajustes=page.locator(".settings-push.open");
  await ajustes.getByRole("button",{name:/Dinero/}).first().click();
  await ajustes.getByRole("button",{name:/Ciclo de cobro/}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("micartera_v3")||"{}").settings?.budgetCycle)).toBe(false);
});

// Desde el 21/12/2026 lo gastado es lo mismo en todas las vistas: el Bizum da margen (980) y se dice aparte, no baja los 100.
test("Mi ciclo muestra la cena entera y los Bizums recibidos aparte, con su margen",async({page})=>{
  await page.clock.install({time:new Date("2026-09-28T12:00:00Z")});
  await seedLoggedInDashboard(page,{
    budget:1000,settings:{autoPrices:false,theme:"green",lang:"es",gTotalMode:"split",budgetCycle:true,expenseBanks:["sabadell"]},
    accounts:[{id:"sb",ent:"sabadell",name:"Diaria",value:1000,role:"diario",spendFrom:true}],
    expenses:[
      {id:"nomina",date:"2026-09-26T12:00:00Z",amount:-2000,merchant:"Nómina",category:"ingreso",ent:"sabadell"},
      {id:"cena",date:"2026-09-27T12:00:00Z",amount:100,merchant:"Cena",category:"restaurantes",ent:"sabadell"},
      {id:"amigos",date:"2026-09-27T14:00:00Z",amount:-80,merchant:"Bizum recibido",category:"ingreso",ent:"revolut"},
    ],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const ajustes=page.locator(".settings-push.open").filter({has:page.getByRole("heading",{name:/Ajustes/i})});
  if(await ajustes.count()) await ajustes.locator(".settings-push-h .back").click();
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo","cycle");
  await expect(gastosEstado(page)).toHaveText("26 sep – 25 oct · 980 € por debajo");
  await expect(gastosCifra(page)).toHaveText("100,00 €");
  await expect(desglose(page)).toHaveText(/^Han entrado 80,00\s*€$/);
});

// E3 4.26.264: el alquiler cobrado (genérico >=200, categoría ingreso) ya no devuelve margen y el ciclo
// no muestra más margen que el límite: 1000 - 20 = 980. Desde la 4.26.276 (62f625235) la cifra sigue la
// misma regla (antes +680, un «a tu favor» que el margen no reconocía); desde el 21/12/2026 son los 100 de la cena.
test("Mi ciclo no devuelve margen por el alquiler recibido y no pasa del límite inicial",async({page})=>{
  await page.clock.install({time:new Date("2026-09-28T12:00:00Z")});
  await seedLoggedInDashboard(page,{
    budget:1000,settings:{autoPrices:false,theme:"green",lang:"es",gTotalMode:"split",budgetCycle:true,expenseBanks:["sabadell"]},
    accounts:[{id:"sb",ent:"sabadell",name:"Diaria",value:1000,role:"diario",spendFrom:true}],
    expenses:[
      {id:"nomina",date:"2026-09-26T12:00:00Z",amount:-2000,merchant:"Nómina",category:"ingreso",ent:"sabadell"},
      {id:"cena",date:"2026-09-27T12:00:00Z",amount:100,merchant:"Cena",category:"restaurantes",ent:"sabadell"},
      {id:"amigos",date:"2026-09-27T14:00:00Z",amount:-80,merchant:"Bizum recibido",category:"ingreso",ent:"revolut"},
      {id:"alquiler",date:"2026-09-27T15:00:00Z",amount:-700,merchant:"Alquiler cobrado",category:"ingreso",ent:"revolut"},
    ],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const ajustes=page.locator(".settings-push.open").filter({has:page.getByRole("heading",{name:/Ajustes/i})});
  if(await ajustes.count()) await ajustes.locator(".settings-push-h .back").click();
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo","cycle");
  await expect(gastosCifra(page)).toHaveText("100,00 €");
  await expect(desglose(page)).toHaveText(/^Han entrado 80,00\s*€$/);
  await expect(gastosEstado(page)).toContainText("980 € por debajo");
});

test("sin activar el ciclo Gastos abre en Este mes",async({page})=>{
  await page.clock.install({time:new Date("2026-09-26T12:00:00Z")});
  await seedLoggedInDashboard(page,{settings:{autoPrices:false,theme:"green",lang:"es",budgetCycle:false}});
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo","months");
});

async function abrir(page, reduced){
  if(reduced) await page.emulateMedia({ reducedMotion:"reduce" });
  await seedLoggedInDashboard(page,{__seedOnce:true,budget:500,expenses:[],accounts:[]});
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(() => !document.getElementById("mc-load"),null,{timeout:30_000});
  await dismissNews(page);
  const ajustes=page.locator(".settings-push.open").filter({has:page.getByRole("heading",{name:/Ajustes|Settings|Ajustos/i})});
  if(await ajustes.count()) await ajustes.locator(".settings-push-h .back").click();
  await page.locator(".v4-budget").click();
  const sheet=page.locator(".v4-budget-sheet");
  await expect(sheet).toBeVisible();
  return sheet;
}

test("el presupuesto entra más pausado, con cifra compacta, y sale antes de desmontarse",async({page})=>{
  const sheet=await abrir(page,false);
  const medidas=await sheet.evaluate(function(el){
    const amount=el.querySelector(".v4-ob-stepper .serif");
    return {anim:parseFloat(getComputedStyle(el).animationDuration)*1000,font:parseFloat(getComputedStyle(amount).fontSize)};
  });
  expect(medidas.anim).toBeGreaterThanOrEqual(400);
  expect(medidas.font).toBeLessThanOrEqual(42);
  await page.waitForTimeout(450);
  await sheet.getByRole("button",{name:"+",exact:true}).click();
  await sheet.locator(".v4-cta").click();
  await expect(sheet).toHaveCount(1);
  await expect(sheet).toHaveCSS("transform",/matrix|translate3d/);
  await page.waitForTimeout(120);
  await expect(sheet).toHaveCount(1);
  await expect(sheet).toHaveCount(0,{timeout:1_000});
  await expect.poll(async()=>page.evaluate(function(){
    const key=localStorage.getItem("_mcSandbox")==="1"?"micartera_sandbox":"micartera_v3";
    return JSON.parse(localStorage.getItem(key)).budget;
  })).toBe(550);
});

test("movimiento reducido cierra sin espera",async({page})=>{
  const sheet=await abrir(page,true);
  await sheet.locator(".v4-cta").click();
  await expect(sheet).toHaveCount(0);
});

test("las demás hojas liberan el fondo al empezar a cerrarse",async({page})=>{
  await seedLoggedInDashboard(page,{__seedOnce:true,expenses:[],accounts:[]});
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(() => !document.getElementById("mc-load"),null,{timeout:30_000});
  await dismissNews(page);
  const ajustes=page.locator(".settings-push.open").filter({has:page.getByRole("heading",{name:/Ajustes|Settings|Ajustos/i})});
  if(await ajustes.count()) await ajustes.locator(".settings-push-h .back").click();

  await page.locator(".botnav-fab").click();
  const sheet=page.locator(".v4-sheet");
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(450);
  await expect.poll(()=>page.evaluate(()=>({overflow:document.body.style.overflow,locked:document.documentElement.classList.contains("sheet-open")})))
    .toEqual({overflow:"hidden",locked:true});

  const box=await sheet.boundingBox();
  const cdp=await page.context().newCDPSession(page);
  const x=Math.round(box.x+box.width/2), y=Math.round(box.y+24);
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x,y:y}]});
  for(let i=1;i<=7;i++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x,y:y+i*42}]});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});

  // Durante la animación el nodo sigue montado, pero el fondo ya no conserva el candado.
  await expect(sheet).toHaveCount(1);
  expect(await page.evaluate(()=>({overflow:document.body.style.overflow,locked:document.documentElement.classList.contains("sheet-open")})))
    .toEqual({overflow:"",locked:false});
  await expect(sheet).toHaveCount(0,{timeout:1_000});
});
