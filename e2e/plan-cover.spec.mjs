/* Portada de Plan §5bis + NO-GO 17/9 + addendum Claude 1845Z. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosPeriodo, gastosAbreFiltros } from "./fixtures.mjs";

const RELOJ = new Date("2026-09-10T12:00:00Z");

const accountsFijos = [
  { id: "sb", ent: "sabadell", name: "Sabadell", value: 800, role: "fijos" },
];

async function openPlan(page, overrides = {}) {
  await page.clock.install({ time: RELOJ });
  await seedLoggedInDashboard(page, Object.assign({
    accounts: accountsFijos,
    budget: 500,
    settings: { autoPrices: false, theme: "green", lang: "es" },
  }, overrides));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('.botnav-tab.active')).toHaveAttribute("data-tour", "plan");
}

test("portada compacta: solo lo pendiente; traspaso no suma y nómina va en «entrará»", async ({ page }) => {
  await openPlan(page, {
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 28, account: "sabadell" }],
    oneoffs: [{ id: "itv", name: "ITV", amount: 50, year: 2026, month: 9, day: 20, account: "sabadell" }],
    flows: [
      { id: "nom", kind: "income", name: "Nómina", amount: 2000, to: "sabadell", day: 25 },
      { id: "tr", kind: "transfer", name: "A TR", amount: 500, from: "sabadell", to: "trade_republic", day: 15 },
    ],
    debts: [],
  });
  const hero = page.locator('.v4-screen > [data-seg="recibos"] .v4-card-hero');
  await expect(hero).toContainText(/90/);
  await expect(hero).not.toContainText(/590|2090/);
  await expect(page.locator(".v4-plan-cover")).toHaveCount(0);
  const recibos = page.locator(".v4-screen > [data-seg='recibos']");
  await expect(recibos.locator(".v4-ring")).toHaveCount(0);
  await expect(recibos).toContainText("A TR");
  await expect(recibos).toContainText(/Lo que aún entrará/);
  await expect(recibos).toContainText("Nómina");
});

test("un abono bancario adelantado ancla el ciclo y deja de preverse otra nómina", async ({ page }) => {
  await openPlan(page, {
    fixed:[], debts:[], oneoffs:[],
    flows:[{id:"nom",kind:"income",name:"Nómina",amount:2000,to:"sabadell",day:15}],
    bankTx:[{id:"bank-income",ent:"sabadell",date:"2026-09-08",amount:-2000,merchant:"Empresa",status:"BOOK"}],
    expenses:[{id:"income",ent:"sabadell",date:"2026-09-08T12:00:00Z",amount:-2000,merchant:"Empresa",category:"ingreso",source:"ob"}],
  });
  await expect(page.locator('.v4-screen > [data-seg="recibos"]')).not.toContainText("Lo que aún entrará");
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  // Gastos v5: Mi ciclo se elige en Filtros.
  await gastosPeriodo(page,"cycle");
  // La ayuda de Mi ciclo (qué cobro lo ancla) vive en Filtros → Periodo desde la tanda 2.
  await gastosAbreFiltros(page);
  await expect(page.locator(".v4-cycle-box")).toContainText("Empresa");
});

test("la nómina del día 8 no salta el saldo de la cuenta al llegar el día 15", async ({ page }) => {
  await openPlan(page, {
    __seedOnce:true, hasBankLink:true,
    accounts:[{id:"sb",ent:"sabadell",name:"Sabadell",value:3000,role:"fijos",bankIban:"ES00"}],
    fixed:[],debts:[],oneoffs:[],expenses:[],
    flows:[{id:"nom",kind:"income",name:"Nómina",amount:2000,to:"sabadell",day:15}],
    bankTx:[{id:"salary",ent:"sabadell",date:"2026-09-08",amount:-2000,merchant:"Empresa",status:"BOOK"}],
  });
  await expect(page.locator('.v4-screen > [data-seg="recibos"]')).not.toContainText("Lo que aún entrará");
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const cuenta=page.locator('.v4-card-list button.v4-mov').filter({hasText:"Sabadell"}).first();
  await expect(cuenta).toContainText(/3\.?000,00/);
  await expect.poll(() => page.evaluate(() => {
    const s=JSON.parse(localStorage.getItem("micartera_v3")||"{}");
    return [s.flows?.[0]?.paidDay,s.accounts?.[0]?.value];
  })).toEqual([8,1000]);
  const persisted=await page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")||"{}"));
  const secondContext=await page.context().browser().newContext({viewport:{width:375,height:812},baseURL:new URL(page.url()).origin});
  try {
    const second=await secondContext.newPage();
    await second.clock.install({time:new Date("2026-09-15T12:00:00Z")});
    await seedLoggedInDashboard(second,Object.assign({},persisted,{bankTx:[]}));
    await second.goto("/");
    await expect(second.locator(".botnav")).toBeVisible();
    await second.waitForFunction(() => !document.getElementById("mc-load"));
    await dismissNews(second);
    await second.locator('.botnav-tab[data-tour="cartera"]').click();
    await expect(second.locator('.v4-card-list button.v4-mov').filter({hasText:"Sabadell"}).first()).toContainText(/3\.?000,00/);
  } finally { await secondContext.close(); }
});

for(const authEvent of ["INITIAL_SESSION","TOKEN_REFRESHED"]){
test(authEvent+" adelantado conserva el extracto local al adoptar la nube", async ({ page }) => {
  await page.clock.install({time:RELOJ});
  const accounts=[{id:"sb",ent:"sabadell",name:"Sabadell",value:3000,role:"fijos"}];
  const flows=[{id:"nom",kind:"income",name:"Nómina",amount:2000,to:"sabadell",day:15}];
  const cloudState={accounts,investments:[],debts:[],fixed:[],flows,expenses:[],budget:777,_savedAt:1};
  await seedLoggedInDashboard(page,{
    __sessionDelayMs:200,__authEvent:authEvent,
    __cloudRows:{app_state:[{data:cloudState,updated_at:"2026-09-10T00:00:00Z"}]},
    accounts,flows,_savedAt:2,
    bankTx:[{id:"salary",ent:"sabadell",date:"2026-09-08",amount:-2000,merchant:"Empresa",status:"BOOK"}],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const s=JSON.parse(localStorage.getItem("micartera_v3")||"{}");
    return [s.budget,s.flows?.[0]?.paidDay,s.bankTx?.length,s.accounts?.[0]?.value];
  })).toEqual([777,8,1,1000]);
});
}

test("cerrar sesión borra el extracto que no debe heredar otro usuario", async ({ page }) => {
  await page.clock.install({time:RELOJ});
  await seedLoggedInDashboard(page,{
    __authEvent:"SIGNED_OUT",__authEventDelayMs:300,
    bankTx:[{id:"salary",ent:"sabadell",date:"2026-09-08",amount:-2000,merchant:"Empresa",status:"BOOK"}],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible();
  await page.waitForTimeout(400);
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("micartera_v3")||"{}").bankTx?.length)).toBe(0);
});

/* El segundo entra cuando la app ya sabe quién estaba, no a los 300 ms: a la sesión se apuntan dos, primero el cliente
   de la nube y luego la app. En una máquina lenta el simulador cambiaba de usuario entre uno y otro: la app arrancaba
   ya con el segundo, no había cambio que ver y salía rojo (25/12/2026). La cartera va sin dueño a propósito: con él se
   aparta entera antes, y no se vería que `dropTx` quita el extracto. */
test("cambio de usuario descarta el extracto antes de adoptar su cartera", async ({ page }) => {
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
  await page.goto("/");
  await page.waitForFunction(() => window.__altas>=2);
  await page.evaluate(() => window.__e2eSuelta.auth());
  await expect(page.locator(".botnav")).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const s=JSON.parse(localStorage.getItem("micartera_v3")||"{}");
    return [s.budget,(s.bankTx||[]).length,s.flows?.[0]?.paidDay||null,s._historyOwner];
  })).toEqual([777,0,null,"other-user"]);
});

test("marca sin prueba y pendiente se separan sin anillo ni mensaje diagnóstico", async ({ page }) => {
  await openPlan(page, {
    fixed: [
      { id: "a", name: "Mini", amount: 1, freq: "mes", day: 2, paidYm: 2026*12+9, paidDay: 2, account: "sabadell" },
      { id: "b", name: "Gordo", amount: 999, freq: "mes", day: 28, account: "sabadell" },
    ],
  });
  const recibos = page.locator(".v4-screen > [data-seg='recibos']");
  await expect(recibos.locator(".v4-card-hero")).toContainText(/999/);
  // v6: sin cargo del banco detrás va a «Para revisar» y no suma en lo pendiente (antes «Por confirmar»).
  await expect(recibos.getByTestId('plan-review').locator('[data-review="unconf"]')).toContainText(/Mini.*Sin cargo del banco.*1,00/s);
  // Sin prueba bancaria no hay pago: la celda «Ya pagados» (la segunda del Plan) marca 0,00 y no suma la marca (dueño, 24/11).
  await expect(recibos.getByTestId('plan-pagado')).toContainText(/Ya pagados\s*0,00/);
  await expect(recibos.locator('.v4-paid')).toHaveCount(0);
  await expect(recibos).not.toContainText(/%|sin contar compras del día a día/i);
});

test("deuda sin día queda pendiente con —", async ({ page }) => {
  await openPlan(page, {
    accounts: [{ id: "sb", ent: "sabadell", name: "Sabadell", value: 500, role: "fijos" }],
    fixed: [],
    debts: [{ id: "x", name: "Sin día", monthly: 80, value: 800, account: "sabadell" }],
  });
  const recibos = page.locator(".v4-screen > [data-seg='recibos']");
  await expect(recibos).toContainText("Sin día");
  await expect(recibos.locator(".v4-charge").filter({ hasText: "Sin día" })).toContainText("—");
  // v6: la tarjeta suma 80 y la píldora dice si llega (500 − 80 = 420 ≥ 0); el mínimo exacto va a «¿Te llega?».
  await expect(recibos.locator(".v4-card-hero .serif.num")).toContainText(/80/);
  await expect(recibos.getByTestId("plan-llega")).toHaveText(/Te llega/);
  await expect(recibos).not.toContainText(/día ya|day already|dia ja/i);
});

test("una devolución puntual antigua no se descuenta dos veces de la liquidez", async ({ page }) => {
  await openPlan(page, {
    accounts: [{ id: "sb", ent: "sabadell", name: "Sabadell", value: 800, role: "fijos" }],
    fixed: [], debts: [], flows: [],
    oneoffs: [{ id: "refund", name: "Devolución", amount: -50, year: 2026, month: 9, day: 20, account: "sabadell" }],
  });
  const hero = page.locator('.v4-screen > [data-seg="recibos"] .v4-card-hero');
  await expect(hero).toContainText(/0/);
  // El mínimo desde hoy sigue siendo 800: la devolución futura sube a 850 después, pero no
  // puede reescribir hacia arriba el peor momento que ya existe antes de que llegue.
  // En v6 la tarjeta no pinta ese mínimo (va a «¿Te llega?»): sin recibos pendientes no hay
  // píldora, y ninguna cifra de la devolución puede colarse en la tarjeta.
  await expect(hero.getByTestId("plan-llega")).toHaveCount(0);
  await expect(hero).not.toContainText(/750|850|-50/);
});

test("la vista normal conserva el segmented compacto de una sola línea", async ({ page }) => {
  await openPlan(page, {
    accounts: [{ id: "sb", ent: "sabadell", name: "Sabadell", value: 100, role: "fijos" }],
    fixed: [{ id: "luz", name: "Luz", amount: 200, freq: "mes", day: 28, account: "sabadell" }],
    flows: [{ id: "nom", kind: "income", name: "Nómina", amount: 50, to: "sabadell", day: 30 }],
  });
  await expect(page.locator(".v4-seg-sub")).toHaveCount(0);
  await expect(page.locator('.v4-seg-btn[data-seg="recibos"]')).toHaveText("Recibos");
  await expect(page.locator('.v4-screen > [data-seg="recibos"] .v4-card-hero')).toContainText(/200/);
});

test("la portada enseña el saldo más bajo y no el cierre que la nómina maquilla", async ({ page }) => {
  await openPlan(page, {
    accounts: [{ id: "sb", ent: "sabadell", name: "Sabadell", value: 500, role: "fijos" }],
    fixed: [{ id: "seguro", name: "Seguro", amount: 700, freq: "mes", day: 15, account: "sabadell" }],
    flows: [{ id: "nom", kind: "income", name: "Nómina", amount: 2000, to: "sabadell", day: 25 }],
  });
  const hero = page.locator('.v4-screen > [data-seg="recibos"] .v4-card-hero');
  // v6: el día 15 el saldo baja a −200 aunque la nómina del 25 lo maquille a fin de mes: falta 200.
  await expect(hero.getByTestId("plan-llega")).toHaveText(/Faltan 200 €/);
  await expect(hero).not.toContainText(/1[.]?800/);
});

for (const caso of [
  { day:15, expected:"750" }, // devolución antes del recibo: 800 → 850 → 750
  { day:25, expected:"700" }, // devolución después: 800 → 700 → 750
]) {
  for (const simple of [false,true]) {
    test(`devolución día ${caso.day}: mínimo ${caso.expected} igual en modo ${simple?"sencillo":"normal"}`, async ({ page }) => {
      await openPlan(page, {
        accounts: [{ id:"sb", ent:"sabadell", name:"Sabadell", value:800, role:"fijos" }],
        fixed: [{ id:"luz", name:"Luz", amount:100, freq:"mes", day:20, account:"sabadell" }],
        oneoffs: [{ id:"dev", name:"Devolución", amount:-50, year:2026, month:9, day:caso.day, account:"sabadell" }],
        settings: { autoPrices:false, theme:"green", lang:"es", simpleMode:simple },
      });
      // v6 normal: el mínimo exacto va a «¿Te llega?»; en la tarjeta queda la píldora.
      if(!simple){ await expect(page.locator('.v4-screen > [data-seg="recibos"]').getByTestId("plan-llega")).toHaveText(/Te llega/); return; }
      const hero=page.locator(".v4-plan-cover-simple");
      await expect(hero).toContainText(new RegExp(caso.expected));
      await expect(hero).not.toContainText(new RegExp(caso.expected==="750"?"700|650":"750|650"));
    });
  }
}

test("marca sin prueba → 0 previsto y confirmación separada, sin NaN ni diagnóstico", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-09-30T12:00:00Z") });
  await seedLoggedInDashboard(page, {
    accounts: accountsFijos,
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 5, paidYm: 2026*12+9, paidDay: 5, account: "sabadell" }],
    budget: 500,
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 60_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const recibos = page.locator(".v4-screen > [data-seg='recibos']");
  await expect(recibos.locator(".v4-card-hero")).toContainText(/0/);
  await expect(recibos).toContainText(/Nada por pagar este mes/i);
  await expect(recibos.getByTestId('plan-review').locator('[data-review="unconf"]')).toContainText(/Luz.*Sin cargo del banco.*40,00/s);
  // «Ya pagados» no sale mientras no haya ningún pago (cambio aprobado de a11y/orden de Recibos, 7/11): antes decía «Ya pagado 0,00».
  await expect(recibos).not.toContainText(/Ya pagados?/i);
  await expect(recibos.locator('.v4-paid')).toHaveCount(0);
  await expect(recibos).not.toContainText(/NaN|día ya|day already|dia ja/i);
});

test("modo sencillo §5bis.2: título, sin anillo/%, sin Gestionar, sin jerga", async ({ page }) => {
  await openPlan(page, {
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: true },
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 28, account: "sabadell" }],
  });
  const plan = page.locator(".page-live .v4-screen").filter({ has: page.getByRole("heading", { name: "Lo que te queda por pagar" }) });
  await expect(plan.locator(".v4-seg")).toHaveCount(0);
  await expect(plan.locator(".v4-ring")).toHaveCount(0);
  await expect(plan).not.toContainText(/%/);
  await expect(plan).not.toContainText(/Gestionar|Cambiar mis recibos/);
  await expect(plan).not.toContainText(/fijo|flujo|traspaso|pendiente|gestionar|conciliaci[oó]n/i);
  await expect(plan.locator(".v4-plan-simple-amt")).toBeVisible();
  await expect(plan.locator(".v4-mov").first()).toBeVisible();
});

test("modo sencillo: marca sin prueba conserva la confirmación pendiente", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-09-30T12:00:00Z") });
  await seedLoggedInDashboard(page, {
    accounts: accountsFijos,
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 5, paidYm: 2026*12+9, paidDay: 5, account: "sabadell" }],
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: true },
    budget: 500,
  });
  await page.goto("/");
  await dismissNews(page);
  await expect.poll(() => page.evaluate(() => !!mcLoadRaw(mcStateKey())._dynBalAnchored)).toBe(true);
  const accountsBefore=await page.evaluate(()=>JSON.stringify(mcLoadRaw(mcStateKey()).accounts));
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const cover = page.locator(".page-live .v4-plan-cover-simple");
  await expect(cover).toContainText('Todo pagado, salvo 1 cargo por confirmar.');
  await expect(cover).not.toContainText(/Ya has pagado todos los recibos/i);
  expect(await page.evaluate(()=>JSON.stringify(mcLoadRaw(mcStateKey()).accounts))).toBe(accountsBefore);
  await expect(cover).not.toContainText(/día ya|day already|dia ja/i);
});

test("modo sencillo: cuenta borrada no inventa un saldo de 0 €", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-09-30T12:00:00Z") });
  await seedLoggedInDashboard(page, {
    accounts: accountsFijos,
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 5, paidYm: 2026*12+9, paidDay: 5, account: "banco_fantasma" }],
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: true },
    budget: 500,
  });
  await page.goto("/");
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const cover = page.locator(".page-live .v4-plan-cover-simple");
  await expect(cover).toContainText('Todo pagado, salvo 1 cargo por confirmar.');
  await expect(cover).not.toContainText(/Ya has pagado todos los recibos/i);
  await expect(cover).not.toContainText(/tienes 0\s*€|0,00\s*€ en/i);
});

test("modo sencillo: saldo negativo conocido nunca recibe el titular verde", async ({ page },info) => {
  await page.clock.install({ time: new Date("2026-09-30T12:00:00Z") });
  await seedLoggedInDashboard(page, {
    accounts: [{ id: "sb", ent: "sabadell", name: "Sabadell", value: -80, role: "fijos" }],
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 5, paidYm: 2026*12+9, paidDay: 5, account: "sabadell" }],
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: true },
    budget: 500,
  });
  await page.goto("/");
  await dismissNews(page);
  await expect.poll(() => page.evaluate(() => !!mcLoadRaw(mcStateKey())._dynBalAnchored)).toBe(true);
  const accountsBefore=await page.evaluate(()=>JSON.stringify(mcLoadRaw(mcStateKey()).accounts));
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const cover = page.locator(".page-live .v4-plan-cover-simple");
  await expect(cover).toHaveAttribute("data-plan-state", "bad");
  await expect(cover).not.toContainText(/Vas bien este mes/i);
  await expect(cover).toContainText(/-80/);
  await expect(cover).not.toContainText(/Todo pagado/i);
  expect(await page.evaluate(()=>JSON.stringify(mcLoadRaw(mcStateKey()).accounts))).toBe(accountsBefore);
  await cover.screenshot({path:info.outputPath('negative-balance.png')});
});

test("modo sencillo: una cuota sin día sigue pendiente sin inventar fecha", async ({ page }) => {
  await openPlan(page, {
    accounts: [{ id: "sb", ent: "sabadell", name: "Sabadell", value: 500, role: "fijos" }],
    fixed: [],
    debts: [{ id: "x", name: "Sin día", monthly: 80, value: 800, account: "sabadell" }],
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: true },
  });
  const cover = page.locator(".page-live .v4-plan-cover-simple");
  await expect(cover).toContainText(/80/);
  await expect(cover).not.toContainText(/día ya|day already|dia ja/i);
});

test("marca sin prueba sigue visible para confirmar y no añade nómina a los recibos", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-09-20T12:00:00Z") });
  await seedLoggedInDashboard(page, {
    accounts: accountsFijos,
    fixed: [
      { id: "luz", name: "Luz", amount: 40, freq: "mes", day: 5, paidYm: 2026*12+9, paidDay: 5, account: "sabadell" },
      { id: "agua", name: "Agua", amount: 20, freq: "mes", day: 28, account: "sabadell" },
    ],
    flows: [{ id: "nom", kind: "income", name: "Nómina", amount: 2000, to: "sabadell", day: 1 }],
    budget: 500,
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 60_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const recibos = page.locator(".v4-screen > [data-seg='recibos']");
  await expect(recibos.getByTestId('plan-review').locator('[data-review="unconf"]')).toContainText(/Luz.*Sin cargo del banco.*40,00/s);
  // Sin prueba bancaria no hay pago: la celda «Ya pagados» marca 0,00 y no suma la marca (dueño, 24/11).
  await expect(recibos.getByTestId('plan-pagado')).toContainText(/Ya pagados\s*0,00/);
  // Ningún recibo pagado: las filas de «Ya ha entrado» se parecen, pero no son recibos (12/11/2026).
  await expect(recibos.locator('.v4-paid[data-recibo]')).toHaveCount(0);
  await expect(recibos).toContainText("Luz");
  // La nómina no es un recibo: ni en Por pagar ni en Para revisar. Pasado su día el saldo ya la cuenta, así
  // que está en «Ya ha entrado», sin movimiento (12/11/2026: antes desaparecía sin dejar rastro).
  await expect(recibos.getByTestId("plan-due")).not.toContainText("Nómina");
  await expect(recibos.getByTestId("plan-review")).not.toContainText("Nómina");
  await expect(recibos.getByTestId("plan-income")).toHaveCount(0);
  await expect(recibos.getByTestId("plan-entrado")).toContainText("Nómina");
});

test("Pregúntame abre Deudas en el segmented compacto", async ({ page }) => {
  await page.clock.install({ time: RELOJ });
  await seedLoggedInDashboard(page, {
    accounts: accountsFijos,
    debts: [{ id: "coche", name: "Coche", monthly: 200, value: 5000, account: "sabadell", day: 28 }],
    goals: [{ id: "g1", name: "Viaje", target: 1000, saved: 100, emoji: "✈️" }],
    budget: 500,
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 60_000 });
  await dismissNews(page);
  await page.evaluate(() => { window.__mcEmail = "persona@example.invalid"; });
  await page.getByRole("button", { name: "Pregúntame" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Pregúntame" });
  await expect(dialog).toBeVisible();
  // Los temas de ayuda van tras «Más ayuda» desde el chat de la ardilla.
  await dialog.getByRole("button", { name: "Más ayuda", exact: true }).click();
  await dialog.getByRole("button", { name: "Préstamos y cuotas", exact: true }).click();
  await dialog.getByRole("button", { name: "Abrir Deudas", exact: true }).click();
  await expect(page.locator('.botnav-tab.active')).toHaveAttribute("data-tour", "plan");
  await expect(page.locator('.page-live .v4-seg-btn[data-seg].on')).toHaveAttribute("data-seg", "deudas");
});

test("Modo sencillo: Ajustes › Dinero desde Inicio frío abre BillsManage vivo y un alta se ve", async ({ page }) => {
  // Cold start: no openPlan previo — cubre carrera de montaje idle (Codex 2038/2040).
  await page.clock.install({ time: RELOJ });
  await seedLoggedInDashboard(page, {
    accounts: accountsFijos,
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 28, account: "sabadell" }],
    budget: 500,
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: true },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator('.botnav-tab.active')).toHaveAttribute("data-tour", "inicio");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const billsBtn = page.getByRole("button", { name: /Cambiar mis recibos/i });
  await expect(billsBtn).toBeVisible({ timeout: 15_000 });
  await billsBtn.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await billsBtn.evaluate((el) => el.click());
  const hub = page.locator("[data-bills-manage]");
  await expect(hub).toBeVisible({ timeout: 15_000 });
  await expect(hub).toHaveAttribute("role", "dialog");
  await expect(hub).toHaveAttribute("aria-modal", "true");
  await expect(page.locator('.botnav-tab.active')).toHaveAttribute("data-tour", "plan");
  await expect(hub).toContainText(/40/);
  await expect(hub.locator(".v4-bills-row")).toHaveCount(1);
  await hub.locator('[data-act="bill-add"]').click();
  const alta = page.locator('.v4-sheet[data-sheet="bill-add"]');
  await expect(alta).toBeVisible();
  await alta.locator("input.v4-bills-search").fill("NetflixVivo");
  await alta.locator(".v4-cta").click();
  for (const k of ["1", "2"]) await alta.getByRole("button", { name: k, exact: true }).click();
  await alta.locator(".v4-cta").click();
  await alta.locator(".v4-ficha-op").filter({ hasText: /Cada mes/i }).click();
  await alta.locator(".v4-cta").click();
  await alta.locator(".v4-cta").click();
  await expect.poll(async () => {
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3") || "{}"));
    return (st.fixed || []).some((x) => x.name === "NetflixVivo");
  }, { timeout: 10_000 }).toBe(true);
  await expect(hub).toContainText(/2 recibos|NetflixVivo/i);
});

// Modo normal: el alta y la edición de un recibo son la hoja por pasos (Plan › Recibos v6, tanda 4).
test("hojas de alta y edición por pasos son dialog con trap y restauran foco", async ({ page }) => {
  await openPlan(page, {
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 28, account: "sabadell" }],
  });
  await page.locator('.v4-screen > [data-seg="recibos"]').getByRole("button", { name: /^(Gestionar|Todos)\b/ }).click();
  const hub = page.locator("[data-bills-manage]");
  await expect(hub).toBeVisible();
  await expect(hub).toHaveAttribute("role", "dialog");
  const addBtn = hub.locator('[data-act="bill-add"]');
  await addBtn.focus();
  await addBtn.click();
  const alta = page.locator('.v4-sheet[data-sheet="recibo-pasos"]');
  await expect(alta).toBeVisible();
  await expect(alta).toHaveAttribute("role", "dialog");
  await expect(alta).toHaveAttribute("aria-modal", "true");
  await expect(alta).toHaveAccessibleName(/Qué recibo es/i);
  await expect(page.getByRole("dialog", { name: /Qué recibo es/i })).toBeVisible();
  // Teclear no debe robar foco al título (Codex 2120Z)
  const altaIn = alta.locator('[data-rp4="name"]');
  await altaIn.click();
  await altaIn.pressSequentially("Netflix", { delay: 20 });
  await expect(altaIn).toHaveValue("Netflix");
  await expect(altaIn).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await alta.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Shift+Tab");
  expect(await alta.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(alta).toHaveCount(0);
  await expect(hub).toBeVisible();
  await expect(addBtn).toBeFocused();
  // Ficha de un recibo (la fila, en la misma pantalla)
  const fila = hub.locator(".v4-bills-row").filter({ hasText: "Luz" });
  await fila.focus();
  await fila.click();
  const ficha = page.locator('.v4-sheet[data-sheet="recibo-pasos"][data-modo="edit"]');
  await expect(ficha).toBeVisible();
  await expect(ficha).toHaveAttribute("role", "dialog");
  await expect(ficha).toHaveAttribute("aria-modal", "true");
  await expect(ficha).toHaveAccessibleName(/Editar recibo/i);
  await expect(ficha.locator(".pr6-ficha-n").last()).toHaveText("Luz");
  // Teclear el nombre en la edición tampoco roba el foco al campo (Codex 2120Z).
  await ficha.locator('[data-rp4-fila="0"]').click();
  const fichaIn = ficha.locator('[data-rp4-paso="0"] [data-rp4="name"]');
  await fichaIn.click();
  await fichaIn.pressSequentially("ABC", { delay: 20 });
  await expect(fichaIn).toHaveValue(/ABC/);
  await expect(fichaIn).toBeFocused();
  // Escape vuelve al resumen sin guardar; el siguiente cierra la hoja.
  await page.keyboard.press("Escape");
  await expect(ficha).toHaveAttribute("data-paso", "4");
  await page.keyboard.press("Tab");
  expect(await ficha.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Shift+Tab");
  expect(await ficha.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(ficha).toHaveCount(0);
  await expect(fila).toBeFocused();
});

test("Ajustes ya no ofrece «Cambiar mis recibos» fuera del modo sencillo (se gestionan desde Plan)", async ({ page }) => {
  await page.clock.install({ time: RELOJ });
  await seedLoggedInDashboard(page, {
    accounts: accountsFijos,
    fixed: [{ id: "luz", name: "Luz", amount: 40, freq: "mes", day: 28, account: "sabadell" }],
    budget: 500,
    settings: { autoPrices: false, theme: "green", lang: "es" },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".settings-push.open")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /Cambiar mis recibos/i })).toHaveCount(0);
});
