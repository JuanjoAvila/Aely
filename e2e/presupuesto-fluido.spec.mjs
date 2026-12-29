/* EDITAR PRESUPUESTO MENSUAL (feedback 18/9, punto 8).
 *
 * La prueba entra por la tarjeta real de Inicio: el editor debe usar una cifra más contenida y
 * conservarse montado mientras sale. Guardar sigue cambiando solo `budget`; movimiento reducido
 * no obliga a esperar una animación que el usuario ha pedido quitar. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosRoot, gastosCifra, gastosEstado, gastosAbreFiltros, gastosCierraFiltros } from "./fixtures.mjs";
import { ES_INLINE } from "../scripts/i18n-bundle.mjs";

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

/* EL LÍMITE SUGERIDO (23/12/2026): sueldos − recibos − deudas, dejando un 20 % para ahorrar. Cifras inventadas: 2.100 € al mes,
   640 € de alquiler, una cuota de 300 € y 420 € de ahorro hacen 740 €. La cuenta la prueba tests/limite-sugerido.test.mjs; aquí, lo que se ve y lo que se guarda. */
const conSueldo=(over)=>{
  const nomina=(m)=>({id:"n"+m,date:"2026-"+m+"-28T10:00:00Z",amount:-2100,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob:sabadell"});
  return Object.assign({
    __seedOnce:true, budget:0,
    accounts:[{id:"sb",ent:"sabadell",name:"Cuenta de prueba",value:3000,role:"diario",spendFrom:true}],
    expenses:[{id:"v",date:"2026-07-01T10:00:00Z",amount:20,merchant:"Compra de prueba",category:"super",ent:"sabadell",source:"ob:sabadell"},nomina("08"),nomina("09"),nomina("10")],
    fixed:[{id:"r1",name:"Alquiler sintético",amount:640,day:10,freq:"mes",account:"sabadell"}],
    debts:[{id:"d1",name:"Préstamo sintético",value:12000,monthly:300,months:40,day:25,asOf:2026*12+4,account:"sabadell"}],
    goals:[], flows:[], aportaciones:[], reservaLog:[],
  },over||{},{settings:Object.assign({autoPrices:false,theme:"green",lang:"es",expenseBanks:["sabadell"]},over&&over.settings)});
};
async function entrar(page,over,largo,cuando="2026-11-21T11:00:00Z"){
  await page.clock.install({time:new Date(cuando)});
  const s=conSueldo(over);
  if(largo){ s.expenses.slice(1).forEach(function(e){ e.amount=-14444; }); s.fixed[0].amount=4644; Object.assign(s.debts[s.debts.length-1],{value:120000,monthly:2404}); }
  await seedLoggedInDashboard(page,s);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
}
const presupuestoGuardado=(page)=>page.evaluate(function(){
  const key=localStorage.getItem("_mcSandbox")==="1"?"micartera_sandbox":"micartera_v3";
  return JSON.parse(localStorage.getItem(key)).budget;
});

test("sin presupuesto, la hoja abre en el límite sugerido y Guardar lo pone en Inicio",async({page})=>{
  await entrar(page);
  await page.getByRole("button",{name:"Ponle un presupuesto"}).click();
  const sheet=page.locator(".v4-budget-sheet"), cifraHoja=sheet.locator(".v4-ob-stepper .serif"), chip=sheet.getByTestId("budget-sheet-sugerido");
  await expect(cifraHoja).toHaveText("740 €");
  await expect(chip).toHaveText("Usar 740 €");
  await expect(chip).toHaveAttribute("aria-pressed","true");
  await expect(sheet.getByTestId("budget-sheet-sugerido-cuenta")).toHaveText("Sueldos 2.100 − recibos 640 − deudas 300 − ahorro 420 €");
  // Con otra cifra el chip se apaga, y un toque la devuelve. Nada de eso guarda.
  await sheet.getByRole("button",{name:"−",exact:true}).click();
  await expect(cifraHoja).toHaveText("690 €");
  await expect(chip).toHaveAttribute("aria-pressed","false");
  await chip.click();
  await expect(cifraHoja).toHaveText("740 €");
  await expect(chip).toHaveAttribute("aria-pressed","true");
  expect(await presupuestoGuardado(page)).toBe(0);
  await sheet.locator(".v4-cta").click();
  await expect(sheet).toHaveCount(0,{timeout:2_000});
  await expect.poll(()=>presupuestoGuardado(page)).toBe(740);
  await expect(page.locator(".v4-budget .v42-cycle-of")).toContainText("740");
});

const conMeta=(aparta,settings,mas)=>Object.assign({budget:900,goals:[{id:"g1",name:"Viaje sintético",target:90000,saved:0}],
    settings:Object.assign({reservaRules:[{id:"k",name:"",kind:"fixed",value:aparta,goalId:"g1",mensual:true}]},settings),
    reservaLog:[{id:"mensual|k|2026-11",ruleId:"k",goalId:"g1",name:"Viaje sintético",amount:aparta,date:"2026-11-02T10:00:00Z",incomeKey:"mensual|k|2026-11",mensual:"2026-11",aportado:aparta}]},mas);
// Lo que apartan las metas ya baja Inicio: va dentro del 20 % y no se quita dos veces. 5 % y 30 % de 2.100 €.
for(const [aparta,propone,cuenta,inicio] of [[105,840,"Sueldos 2.100 − recibos 640 − deudas 300 − ahorro 320 €","735"],[630,1160,"Sueldos 2.100 − recibos 640 − deudas 300 €","530"]])
test(`con metas que apartan ${aparta} € al mes propone ${propone} € y en Inicio quedan ${inicio} €`,async({page})=>{
  await entrar(page,conMeta(aparta));
  await page.locator(".v4-budget").click();
  const sheet=page.locator(".v4-budget-sheet"), chip=sheet.getByTestId("budget-sheet-sugerido");
  // El guardado manda hasta que él toca la propuesta y guarda.
  await expect(sheet.locator(".v4-ob-stepper .serif")).toHaveText("900 €");
  await expect(sheet.getByTestId("budget-sheet-sugerido-cuenta")).toHaveText(cuenta);
  expect(await presupuestoGuardado(page)).toBe(900);
  await chip.click();
  await sheet.locator(".v4-cta").click();
  await expect.poll(()=>presupuestoGuardado(page)).toBe(propone);
  await expect(page.locator(".v4-budget .v42-cycle-of")).toContainText(inicio);
});

/* «Mi ciclo» pisa dos meses y lo de las metas se aparta por mes: guardada el 31, el día 1 se aparta otra vez y la propuesta no puede cambiar
   (revisión del 23/12/2026: proponía 840, dejaba 630 en Inicio y al reabrir proponía 950). */
test("en «Mi ciclo», guardada el 31, el día 1 propone lo mismo y en Inicio queda lo previsto",async({page})=>{
  await entrar(page,conMeta(105,{budgetCycle:true},{reservaLog:[{id:"mensual|k|2026-10",ruleId:"k",goalId:"g1",name:"Viaje sintético",amount:105,date:"2026-10-30T10:00:00Z",incomeKey:"mensual|k|2026-10",mensual:"2026-10",aportado:105}]}),false,"2026-10-31T11:00:00Z");
  const sheet=page.locator(".v4-budget-sheet"), chip=sheet.getByTestId("budget-sheet-sugerido"), inicio=page.locator(".v4-budget .v42-cycle-of");
  await page.locator(".v4-budget").click();
  await expect(chip).toHaveText("Usar 950 €");
  await chip.click();
  await sheet.locator(".v4-cta").click();
  await expect.poll(()=>presupuestoGuardado(page)).toBe(950);
  await expect(inicio).toContainText("845");
  await page.clock.setSystemTime(new Date("2026-11-01T11:00:00Z"));
  await page.reload();
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await expect(inicio).toContainText("740");
  await page.locator(".v4-budget").click();
  await expect(chip).toHaveText("Usar 950 €");
  await expect(chip).toHaveAttribute("aria-pressed","true");
});

test("con la hoja abierta al cambiar de mes, la propuesta pasa a ser la del mes nuevo",async({page})=>{
  // El seguro de 100 € solo sale en noviembre: 740 € en octubre y 640 en noviembre.
  await entrar(page,{budget:900,fixed:[{id:"r1",name:"Alquiler sintético",amount:640,day:10,freq:"mes",account:"sabadell"},{id:"r2",name:"Seguro sintético",amount:100,day:20,freq:"anual",months:[11],account:"sabadell"}]},false,"2026-10-31T22:30:00Z");
  const sheet=page.locator(".v4-budget-sheet"), chip=sheet.getByTestId("budget-sheet-sugerido");
  await page.locator(".v4-budget").click();
  await expect(chip).toHaveText("Usar 740 €");
  await page.clock.setSystemTime(new Date("2026-10-31T23:30:00Z"));
  await sheet.getByRole("button",{name:"+",exact:true}).click();
  await expect(chip).toHaveText("Usar 640 €");
  expect(await presupuestoGuardado(page)).toBe(900);
});

// Los datos cambian bajo la hoja sin tocar nada: se cambia de mes y se vuelve a la app. Lo que se ve es lo que se guarda.
for(const [caso,antes,ve,guarda] of [
  ["sin haber elegido nada, la cifra sigue a la propuesta",null,"640 €",640],
  ["con − o + ya tocado, se respeta lo elegido","+","790 €",790],
  ["con «Usar» ya tocado, se respeta lo elegido","usar","740 €",740],
]) test(`la propuesta cambia con la hoja abierta: ${caso}`,async({page})=>{
  await entrar(page,{budget:0,fixed:[{id:"r1",name:"Alquiler sintético",amount:640,day:10,freq:"mes",account:"sabadell"},{id:"r2",name:"Seguro sintético",amount:100,day:20,freq:"anual",months:[11],account:"sabadell"}]},false,"2026-10-31T22:30:00Z");
  const sheet=page.locator(".v4-budget-sheet"), chip=sheet.getByTestId("budget-sheet-sugerido"), cifraHoja=sheet.locator(".v4-ob-stepper .serif");
  await page.getByRole("button",{name:"Ponle un presupuesto"}).click();
  await expect(cifraHoja).toHaveText("740 €");
  if(antes==="+") await sheet.getByRole("button",{name:"+",exact:true}).click();
  if(antes==="usar") await chip.click();
  await page.clock.setSystemTime(new Date("2026-10-31T23:30:00Z"));
  await page.evaluate(()=>{ document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); });
  await expect(chip).toHaveText("Usar 640 €");
  await expect(cifraHoja).toHaveText(ve);
  await sheet.getByRole("button",{name:"Guardar"}).click();
  await expect.poll(()=>presupuestoGuardado(page)).toBe(guarda);
});

// Con las metas por encima del 20 % no se quita nada para ahorrar: los 5 € que sobran de redondear a 1.160 no son un ahorro.
for(const lang of ["es","en","ca"]) test(`lo que sobra de redondear va como total, no como ahorro (${lang})`,async({page})=>{
  await entrar(page,conMeta(630,{lang},{fixed:[{id:"r1",name:"Alquiler sintético",amount:635,day:10,freq:"mes",account:"sabadell"}]}));
  await page.locator(".v4-budget").click();
  const sheet=page.locator(".v4-budget-sheet"), cuenta=sheet.getByTestId("budget-sheet-sugerido-cuenta");
  await expect(sheet.getByTestId("budget-sheet-sugerido")).toHaveText(/ 1[.,]160 €$/);
  await expect(cuenta).toHaveText(/^\S+ 2[.,]100 − \S+ 635 − \S+ 300 = 1[.,]165 €$/);
});

test("con presupuesto guardado manda el guardado, y sin recibos ni deudas no se propone nada",async({page})=>{
  await entrar(page,{budget:900});
  const sheet=page.locator(".v4-budget-sheet");
  await page.locator(".v4-budget").click();
  await expect(sheet.locator(".v4-ob-stepper .serif")).toHaveText("900 €");
  await expect(sheet.getByTestId("budget-sheet-sugerido")).toHaveAttribute("aria-pressed","false");
  // Se escribe al arrancar la página nueva: escrito antes de recargar, el guardado que la app tuviera pendiente (400 ms) lo pisaba al salir (28/12/2026).
  await page.addInitScript(function(){
    const key=localStorage.getItem("_mcSandbox")==="1"?"micartera_sandbox":"micartera_v3", s=JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key,JSON.stringify(Object.assign(s,{fixed:[],debts:[],budget:0})));
  });
  await page.reload();
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  await page.getByRole("button",{name:"Ponle un presupuesto"}).click();
  await expect(sheet.locator(".v4-ob-stepper .serif")).toHaveText("700 €");
  await expect(sheet.getByTestId("budget-sheet-sugerido")).toHaveCount(0);
});

for(const con of [true,false]) test(`cinco cifras a 360 px con la letra Enorme, ${con?"con":"sin"} propuesta`,async({page})=>{
  await page.setViewportSize({width:360,height:720});
  await entrar(page,Object.assign({budget:12340,settings:{textSize:"huge"}},con?{}:{fixed:[],debts:[]}));
  await page.locator(".v4-budget").click();
  const sheet=page.locator(".v4-budget-sheet"), cifraHoja=sheet.locator(".v4-ob-stepper .serif");
  await expect(cifraHoja).toHaveText("12.340 €");
  await expect(sheet.getByTestId("budget-sheet-sugerido")).toHaveCount(con?1:0);
  await page.waitForTimeout(500); // la entrada de la hoja
  const m=await cifraHoja.evaluate(function(e){
    const r=document.createRange(), c=e.getBoundingClientRect(); r.selectNodeContents(e);
    const lineas=Array.from(r.getClientRects()), bot=Array.from(e.parentNode.querySelectorAll("button")).map(function(b){ return b.getBoundingClientRect(); });
    return {sobra:e.scrollWidth-e.clientWidth,lineas:new Set(lineas.map(function(x){ return Math.round(x.top); })).size,
      pisa:bot[0].right>c.left||bot[1].left<c.right,ancho:Math.min(bot[0].width,bot[1].width),izq:bot[0].left,der:bot[1].right,W:document.documentElement.clientWidth};
  });
  expect(m.sobra).toBeLessThanOrEqual(1);
  expect(m.lineas).toBe(1);
  expect(m.pisa).toBe(false);
  expect(m.ancho).toBeGreaterThanOrEqual(44);
  expect(m.izq).toBeGreaterThanOrEqual(0);
  expect(m.der).toBeLessThanOrEqual(m.W);
  const g=await sheet.locator(".v4-cta").boundingBox();
  expect(g.y+g.height).toBeLessThanOrEqual(720);
});

for(const lang of ["es","en","ca"]) for(const largo of [false,true]) test(`la propuesta cabe a 360 px con la letra Enorme (${lang}${largo?", cinco cifras":""})`,async({page})=>{
  await page.setViewportSize({width:360,height:640});
  await entrar(page,{budget:900,settings:{lang,textSize:"huge"},debts:[{id:"d1",name:"Préstamo sintético",value:12000,monthly:300.45,months:40,day:25,asOf:2026*12+4,account:"sabadell",restarPres:true},
    {id:"d2",name:"Coche sintético",value:12000,monthly:120.35,months:40,day:25,asOf:2026*12+4,account:"sabadell"}]},largo);
  await page.locator(".v4-budget").click();
  const sheet=page.locator(".v4-budget-sheet");
  await expect(sheet.getByTestId("budget-sheet-sugerido")).toBeVisible();
  await page.waitForTimeout(500); // la entrada de la hoja
  const m=await sheet.evaluate(function(el){
    const W=document.documentElement.clientWidth, fuera=[], cuerpo=el.querySelector(".v4-sheet-body");
    el.querySelectorAll("button,p,.serif").forEach(function(x){
      const r=x.getBoundingClientRect();
      if(r.left<-1||r.right>W+1||x.scrollWidth>x.clientWidth+1) fuera.push((x.textContent||"").slice(0,30)+" "+[r.left,r.right].map(Math.round));
    });
    const abajo=function(s){ return el.querySelector(s).getBoundingClientRect().bottom; };
    const guardar=abajo(".v4-cta"), chip=el.querySelector("[data-testid='budget-sheet-sugerido']").getBoundingClientRect().height;
    cuerpo.scrollTop=cuerpo.scrollHeight; // lo que no quepa, se alcanza deslizando
    const linea=el.querySelector("[data-testid='budget-sheet-sugerido-cuenta']"), rl=document.createRange(); rl.selectNodeContents(linea);
    const cajas=Array.from(rl.getClientRects()), num=function(s){ return +s.replace(/\D/g,""); };
    const cifras=linea.textContent.split("−").map(num), propone=num(el.querySelector("[data-testid='budget-sheet-sugerido']").textContent);
    const cifra=document.createRange(); cifra.selectNodeContents(el.querySelector(".v4-ob-stepper .serif"));
    return {fuera,lineas:new Set(Array.from(cifra.getClientRects()).map(function(r){ return Math.round(r.top); })).size,
      enLinea:new Set(cajas.map(function(r){ return Math.round(r.top); })).size,izq:Math.min.apply(null,cajas.map(function(r){ return r.left; })),der:Math.max.apply(null,cajas.map(function(r){ return r.right; })),W,
      letra:parseFloat(getComputedStyle(linea).fontSize),cifras,propone,ancho:cuerpo.scrollWidth-cuerpo.clientWidth,chip,guardar,alto:window.innerHeight,
      ultima:abajo("[data-testid='budget-sheet-sugerido-cuenta']"),cuerpo:cuerpo.getBoundingClientRect().bottom};
  });
  expect(m.fuera).toEqual([]);
  expect(m.lineas,"la cifra y su € en la misma línea").toBe(1);
  expect(m.enLinea,"la cuenta, en una sola línea").toBe(1);
  expect(m.izq).toBeGreaterThanOrEqual(0); expect(m.der).toBeLessThanOrEqual(m.W);
  expect(m.letra*1.26,"y se lee: como mínimo 10 px en pantalla").toBeGreaterThanOrEqual(10);
  expect(m.cifras.length,"sueldos, recibos, deudas y ahorro").toBe(4);
  expect(m.cifras[0]-m.cifras[1]-m.cifras[2]-m.cifras[3],"la cuenta da lo propuesto").toBe(m.propone);
  expect(m.ancho).toBeLessThanOrEqual(1);
  expect(m.chip).toBeGreaterThanOrEqual(44);
  expect(m.guardar,"«Guardar» se ve sin deslizar").toBeLessThanOrEqual(m.alto);
  expect(m.ultima,"la última línea se alcanza").toBeLessThanOrEqual(m.cuerpo+1);
});

// En dólares, redondear cada cifra por su lado (2.615 − 797 − 374) da 1.444: se corrige la que más se movió, la deuda (373,6).
test("en otra moneda la cuenta también suma lo que propone",async({page})=>{
  await page.route(/api\.frankfurter\.(dev|app)/,function(r){ return r.abort(); }); // con el cambio de hoy, las cifras serían otras
  await entrar(page,conMeta(630,{currency:"USD"},{fxRates:{USD:.803}}));
  await page.locator(".v4-budget").click();
  const sheet=page.locator(".v4-budget-sheet");
  await expect(sheet.getByTestId("budget-sheet-sugerido")).toHaveText("Usar 1.445 $");
  await expect(sheet.getByTestId("budget-sheet-sugerido-cuenta")).toHaveText("Sueldos 2.615 − recibos 797 − deudas 373 $");
});

// Recién actualizada, la app puede abrir con los idiomas de la versión de antes, y ninguna clave sale en pantalla. Si la página trae
// dentro estos textos (`ES_INLINE`), la propuesta se lee entera en castellano; si no los trae, no se propone nada.
for(const lang of ["es","en","ca"]) test(`con los idiomas de antes la hoja no enseña claves (${lang})`,async({page})=>{
  await page.route("**/i18n/*.json",async function(r){
    const x=await r.fetch(), d=await x.json();
    Object.keys(d).forEach(function(k){ if(/^v4_budget_(usar|sug)/.test(k)) delete d[k]; });
    await r.fulfill({response:x,json:d});
  });
  await entrar(page,{budget:900,settings:{lang}});
  await page.locator(".v4-budget").click();
  const sheet=page.locator(".v4-budget-sheet");
  await expect(sheet.locator(".v4-ob-stepper .serif")).toHaveText("900 €");
  if(ES_INLINE.includes("v4_budget_usar")){
    await expect(sheet.getByTestId("budget-sheet-sugerido")).toHaveText(/^Usar [\d.,]+ €$/);
    // «ahorro» es un texto de siempre: ese sí está en los idiomas guardados, y sale en el del usuario.
    const [mil,ahorro]={es:["2.100","ahorro"],en:["2,100","savings"],ca:["2.100","estalvi"]}[lang];
    await expect(sheet.getByTestId("budget-sheet-sugerido-cuenta")).toHaveText(`Sueldos ${mil} − recibos 640 − deudas 300 − ${ahorro} 420 €`);
  }else await expect(sheet.getByTestId("budget-sheet-sugerido")).toHaveCount(0);
  await expect(sheet).not.toContainText("v4_");
});
