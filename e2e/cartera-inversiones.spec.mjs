import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

// Test de regresión (bug real, v4.7.1 2026-07-23): al quitar la UI de ordenar brókers, el orden
// fijo se dejó como `groups=groupsBase.map(g=>g[0])` — convierte las ternas [id,nombre,subtítulo]
// en strings sueltos. Aguas abajo se lee g[0]/g[1], así que g[0] pasaba a ser la PRIMERA LETRA
// ("revolut"[0]==="r"), el filtro por i.ent no casaba nada y los tres bloques de brókers
// desaparecían de Cartera → Inversiones sin que ningún test se enterara (build y unitarios
// pasaban igual: el bug solo existe en lo que se PINTA, no en la sintaxis ni en la lógica pura).
const investments = [
  { id: "i1", ent: "revolut", name: "Apple", ticker: "AAPL", shares: 5, value: 900, cost: 700, cur: "USD" },
  { id: "i2", ent: "trade_republic", name: "MSCI World", ticker: "IWDA", shares: 10, value: 1500, cost: 1200, cur: "EUR" },
  { id: "i4", ent: "trade_republic", name: "Fondo en pérdida", ticker: "LOSS", shares: 4, value: 800, cost: 1000, cur: "EUR" },
  { id: "i5", ent: "trade_republic", name: "Sin valor actual", ticker: "NOPRICE", shares: 2, value: null, cost: 500, cur: "EUR" },
  { id: "i3", ent: "myinvestor", name: "Indexado SP500", shares: 3, value: 2000, cost: 1800, cur: "EUR" },
];

async function openInvestments(page) {
  // Con Bienes siempre visible, Inversiones queda bajo el pliegue: el clic previo de Playwright
  // desplaza la página y la barra se esconde. Volver arriba la recupera antes de tocarla.
  await page.locator(".page").evaluateAll((pages) => pages.forEach((el) => { el.scrollTop = 0; }));
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const door = page.getByRole("button", { name: /Ver todas tus inversiones|See all your investments|Veure totes les inversions/i });
  await door.click();
  await expect(page.locator("[data-inv-screen]")).toBeVisible();
  return door;
}

test("Cartera › Inversiones: los tres brókers se pintan, en orden, con sus importes", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments, accounts: [{ id: "daily", ent: "trade_republic", name: "Trade Republic", value: 1000, spendFrom: true }] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);

  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  /* ⚠ ACOTADO A LA TARJETA DE INVERSIONES (11/9/2026). Antes esto era `.v4-card-list
     button.v4-mov` a secas, y el día que las filas de CUENTAS pasaron de `div` a `button` —para
     poder tocarlas y abrir su ficha— este test empezó a contarlas también: pedía 3 brókers y
     encontraba 4. Es el agujero de siempre: un selector sin acotar mide la página entera, no la
     tarjeta. Ver [[e2e-getbytext-pestanas-premontadas]]. */
  const listaInv = page.locator(".v4-card-list").filter({ hasText: /posici|position/ }).first();
  const blocks = listaInv.locator("button.v4-mov");
  await expect(blocks).toHaveCount(3);

  // Orden fijo: Revolut → Trade Republic → MyInvestor (groupsBase, 06-sync-brokers.js).
  await expect(blocks.nth(0)).toContainText("Revolut");
  await expect(blocks.nth(1)).toContainText("Trade Republic");
  // Singular con una sola posición: salía «1 posiciones» (DIS-34, auditoría de diseño 233).
  await expect(blocks.nth(0).locator(".meta")).toHaveText("1 posición");
  await expect(blocks.nth(1).locator(".meta")).toHaveText("3 posiciones");
  await expect(blocks.nth(2)).toContainText("MyInvestor");
  // En la portada, sin entrar en «Ver todas», cada posición enseña beneficio en euros Y en %.
  await blocks.nth(1).click();
  const trPos = listaInv.locator('[data-inv-position="i2"]');
  await expect(trPos).toContainText(/\+300(?:[.,]00)?\s*€\s*·\s*\+25[.,]00%/);
  const lossPos = listaInv.locator('[data-inv-position="i4"]');
  await expect(lossPos.locator(".rvsub.neg")).toContainText(/−200(?:[.,]00)?\s*€\s*·\s*−20[.,]00%/);
  await expect(listaInv.locator('[data-inv-position="i5"] .rvsub')).toHaveCount(0);
  // El redondeo/Saveback no pertenecía al sheet que se retira: sigue en Cartera y operativo.
  await expect(page.getByText(/Round up y Saveback/).first()).toBeVisible();
});

test("Cartera › Inversiones: bróker sin posiciones no deja bloque fantasma", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments: investments.filter((i) => i.ent !== "myinvestor") });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);

  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  /* ⚠ ACOTADO A LA TARJETA DE INVERSIONES (11/9/2026). Antes esto era `.v4-card-list
     button.v4-mov` a secas, y el día que las filas de CUENTAS pasaron de `div` a `button` —para
     poder tocarlas y abrir su ficha— este test empezó a contarlas también: pedía 3 brókers y
     encontraba 4. Es el agujero de siempre: un selector sin acotar mide la página entera, no la
     tarjeta. Ver [[e2e-getbytext-pestanas-premontadas]]. */
  const listaInv = page.locator(".v4-card-list").filter({ hasText: /posici|position/ }).first();
  const blocks = listaInv.locator("button.v4-mov");
  await expect(blocks).toHaveCount(2);
  await expect(blocks.filter({ hasText: "MyInvestor" })).toHaveCount(0);
});

test("Inversiones v4: abre como pantalla hija, conserva el cálculo y devuelve el foco", async ({ page }) => {
  const one = [{ id: "euro", ent: "trade_republic", name: "Fondo prueba", ticker: "TEST", shares: 10, value: 1500, cost: 1200, cur: "EUR" }];
  await seedLoggedInDashboard(page, { investments: one, lastPriceSync: Date.now() });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);

  const door = await openInvestments(page);
  const screen = page.locator("[data-inv-screen]");
  await expect(screen).toHaveAttribute("role", "dialog");
  await expect(screen).toHaveAttribute("aria-modal", "true");
  await expect(screen.locator("h1")).toBeFocused();
  // Desde el título, Shift+Tab va al último control de la hija; el Tab siguiente vuelve al
  // botón Atrás. El foco nunca cae en la navegación que queda cubierta por el portal.
  await page.keyboard.press("Shift+Tab");
  expect(await page.evaluate(() => document.querySelector("[data-inv-screen]").contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Tab");
  await expect(screen.locator('[data-act="back"]')).toBeFocused();
  await expect(page.locator("[data-inv-hero]")).toContainText(/1[.,]?500/);
  await expect(page.locator("[data-inv-hero]")).toContainText(/Pusiste 1[.,]?200|You put in 1[,]?200|Hi vas posar 1[.]?200/i);
  await expect(page.locator("[data-inv-hero]")).toContainText(/Han ganado 300|They gained 300|Han guanyat 300/i);
  await expect(page.locator("[data-inv-type]")).toBeVisible();
  await expect(page.locator(".v4-embed-legacy")).toHaveCount(0);

  await page.locator('[data-inv-screen] [data-act="back"]').click();
  await expect(page.locator("[data-inv-screen]")).toHaveCount(0);
  await expect(door).toBeFocused();
});

test("Inversiones y Gestionar comparten el Atrás nativo que acompaña al dedo", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);
  const screen=page.locator("[data-inv-screen]");
  await expect.poll(() => page.evaluate(() => window.__mcNativeEdgeBackActive)).toBe(true);

  await page.evaluate(() => { const e=new Event("mcNativeEdgeBack"); e.phase="start"; e.progress=0; window.dispatchEvent(e); });
  await page.evaluate(() => { const e=new Event("mcNativeEdgeBack"); e.phase="progress"; e.progress=.38; window.dispatchEvent(e); });
  const moved=await screen.evaluate((el)=>({x:new DOMMatrix(getComputedStyle(el).transform).m41,w:innerWidth}));
  expect(moved.x).toBeGreaterThan(moved.w*.33);
  expect(moved.x).toBeLessThan(moved.w*.43);

  await page.evaluate(() => { const e=new Event("mcNativeEdgeBack"); e.phase="cancel"; e.progress=0; window.dispatchEvent(e); });
  await expect.poll(() => screen.evaluate((el)=>new DOMMatrix(getComputedStyle(el).transform).m41)).toBeLessThan(1);
  await page.evaluate(() => { const e=new Event("mcNativeEdgeBack"); e.phase="invoke"; e.progress=1; window.dispatchEvent(e); });
  await expect(screen).toHaveCount(0,{timeout:1600});
  await expect.poll(() => page.evaluate(() => window.__mcNativeEdgeBackActive)).toBe(false);
});

test("Inversiones v4: coste cero no finge +0%, manual se identifica y solo edita su bróker", async ({ page }) => {
  const rows = [
    { id: "manual", ent: "trade_republic", name: "Fondo manual", shares: 2, value: 500, cost: 0, cur: "EUR" },
    { id: "other", ent: "revolut", name: "Otra posición", ticker: "OTHER", shares: 1, value: 100, cost: 0, cur: "EUR" },
  ];
  await seedLoggedInDashboard(page, { investments: rows });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const overview=page.locator(".v4-card-list").filter({ hasText: /posici|position/ }).first();
  await overview.locator("button.v4-mov").filter({hasText:"Trade Republic"}).click();
  await expect(overview.locator('[data-inv-position="manual"] .rvsub')).toHaveCount(0);
  await openInvestments(page);

  await expect(page.locator("[data-inv-hero]")).not.toContainText("+0.00%");
  await expect(page.locator("[data-inv-hero]")).toContainText(/Dime lo que pusiste|Tell me what you put in|Digues-me què hi vas posar/i);
  const tr = page.locator('[data-inv-broker="trade_republic"]');
  const revolut = page.locator('[data-inv-broker="revolut"]');
  const trHead = tr.locator("button.v4-mov");
  await expect(trHead).toHaveAttribute("aria-expanded", "false");
  await trHead.click();
  await expect(trHead).toHaveAttribute("aria-expanded", "true");
  await expect(tr.locator('[data-inv-position="manual"]')).toContainText(/a mano|by hand|a mà/i);
  await expect(tr.locator('[data-inv-position="manual"]')).not.toContainText("· —");
  await tr.locator('[data-act="inv-edit"]').click();
  await expect(tr.locator("input")).toHaveCount(2);
  await revolut.locator("button.v4-mov").click();
  await expect(revolut.locator("input")).toHaveCount(0);
  await tr.locator("input").first().fill("501");
  await tr.getByRole("button", { name: /Guardar|Save|Desa/i }).click();
  await expect(tr.locator('[data-inv-position="manual"] .rsub')).toContainText(/a mano · \d|by hand · \d|a mà · \d/i);
});

test("Inversiones v4: Ask posee Escape y el Atrás predictivo sin cerrar la pantalla hija", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments: [
    { id: "ask-row", ent: "trade_republic", name: "Posición para borrar", value: 500, cost: 400, cur: "EUR" },
  ] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  const broker=page.locator('[data-inv-broker="trade_republic"]');
  await broker.locator("button.v4-mov").click();
  await broker.locator('[data-act="inv-edit"]').click();
  await broker.getByRole("button",{name:/Borrar|Delete|Esborra/i}).click();
  const ask=page.getByRole("dialog",{name:/Posición para borrar/i});
  await expect(ask).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.querySelector(".askback [role=dialog]")?.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.querySelector(".askback [role=dialog]").contains(document.activeElement))).toBe(true);
  await page.evaluate(() => { const e=new Event("mcNativeEdgeBack"); e.phase="start"; e.progress=0; window.dispatchEvent(e); });
  await page.evaluate(() => { const e=new Event("mcNativeEdgeBack"); e.phase="progress"; e.progress=.55; window.dispatchEvent(e); });
  await expect.poll(() => page.locator("[data-inv-screen]").evaluate((el)=>Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41))).toBeLessThan(1);
  await page.evaluate(() => { const e=new Event("mcNativeEdgeBack"); e.phase="invoke"; e.progress=1; window.dispatchEvent(e); });
  await expect(page.locator(".askback")).toHaveCount(0);
  await expect(page.locator("[data-inv-screen]")).toBeVisible();

  await broker.getByRole("button",{name:/Borrar|Delete|Esborra/i}).click();
  await expect(ask).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".askback")).toHaveCount(0);
  await expect(page.locator("[data-inv-screen]")).toBeVisible();
  await expect(broker).toBeVisible();
});

test("Inversiones v4: un coste parcial nunca se convierte en ganancia inventada", async ({ page }) => {
  const lastPriceSync=Date.now()-65_000;
  await seedLoggedInDashboard(page, { investments: [
    { id: "known", ent: "trade_republic", name: "Con dato", ticker: "KNOWN", shares: 1, value: 120, cost: 100, cur: "EUR" },
    { id: "unknown", ent: "revolut", name: "Sin dato", shares: 1, value: 500, cost: 0, cur: "EUR" },
  ], lastPriceSync });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  const hero=page.locator("[data-inv-hero]");
  await expect(hero).toContainText(/Ganancia —|Gain —|Guany —/);
  await expect(hero).toContainText(/Falta lo que pusiste|one or more positions is missing|Falta el que vas posar/i);
  await expect(hero).toContainText(/Actualizado \d{2}:\d{2}|Updated \d{2}:\d{2}|Actualitzat \d{2}:\d{2}/i);
  await expect(hero).not.toContainText(/Han ganado 520|They gained 520|Han guanyat 520/i);
  await expect(hero).not.toContainText(/520\.00%/);
});

/* DIS-35 (auditoría de diseño 233): sin precios aún, el hero decía «Actualizado sin actualizar», y
   con la moneda al lado la cifra se partía en dos líneas a 360 px. */
test("Inversiones v4: sin precios dice «Sin actualizar todavía» y la cifra cabe en una línea a 360", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seedLoggedInDashboard(page, { investments: [
    { id: "f", ent: "trade_republic", name: "Fondo", ticker: "F", shares: 1, value: 5200, cur: "EUR" },
  ] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  const hero=page.locator("[data-inv-hero]");
  await expect(hero).toContainText(/Sin actualizar todavía|Not updated yet|Encara sense actualitzar/);
  await expect(hero).not.toContainText(/Actualizado sin|Updated not|Actualitzat sense/i);
  const total=hero.locator("[data-inv-total]");
  await expect(total).toContainText(/5\.200,00\s*€|€5,200\.00/);
  const m=await total.evaluate((el) => ({ h:el.getBoundingClientRect().height, fs:parseFloat(getComputedStyle(el).fontSize), w:el.scrollWidth, cw:el.clientWidth }));
  expect(m.h).toBeLessThan(m.fs*1.6);          // una sola línea
  expect(m.w).toBeLessThanOrEqual(m.cw+1);      // y sin desbordar la tarjeta
  // La moneda va debajo de la cifra, no a su lado.
  const sel=await hero.locator(".curtoggle").boundingBox(), num=await total.boundingBox();
  expect(sel.y).toBeGreaterThanOrEqual(num.y+num.height-1);
  // Y el bróker de la pantalla completa también en singular (DIS-34).
  await expect(page.locator('[data-inv-broker="trade_republic"] .meta').first()).toHaveText("1 posición");
});

test("Inversiones v4: alta desde bróker enfoca el nombre, conserva opciones reales y devuelve el foco", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments: [{ id: "custom", ent: "degiro", name: "Posición existente", value: 300, cost: 250, cur: "EUR" }],
    accounts: [{ id: "bank", ent: "sabadell", name: "Sabadell", value: 1000 }],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  const broker=page.locator('[data-inv-broker="degiro"]');
  await broker.locator("button.v4-mov").click();
  const trigger=broker.locator('[data-act="inv-add"]');
  await trigger.click();
  const add=page.locator("[data-inv-manual-add]");
  const name=add.locator('[data-field="inv-name"]');
  await expect(name).toBeFocused();
  const options=await add.locator("select option").evaluateAll((nodes) => nodes.map((n) => ({value:n.value,text:n.textContent})));
  expect(options.map((o) => o.value)).toEqual(["revolut","trade_republic","myinvestor","degiro"]);
  expect(options.some((o) => /Sabadell/i.test(o.text))).toBe(false);
  await add.getByRole("button",{name:/Cancelar|Cancel|Cancel·la/i}).click();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(name).toBeFocused();
  await name.fill("Segunda posición");
  await add.locator('[data-field="inv-value"]').fill("42");
  await add.getByRole("button",{name:/Guardar|Save|Desa/i}).click();
  await expect(trigger).toBeFocused();
  await expect(broker.getByText("Segunda posición")).toBeVisible();
});

test("Inversiones v4: vacío accionable", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments: [] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  await expect(page.locator(".v4-empty[data-inv-empty]")).toBeVisible();
  const emptyTrigger=page.locator('.v4-empty [data-act="inv-add"]');
  await emptyTrigger.click();
  const add=page.locator("[data-inv-manual-add]");
  await expect(add).toBeVisible();
  await expect(page.locator("[data-inv-screen]")).toBeVisible();
  await add.getByRole("button",{name:/Cancelar|Cancel|Cancel·la/i}).click();
  await expect(page.locator('[data-inv-add-origin="empty"]')).toBeFocused();
  await page.locator('[data-inv-add-origin="empty"]').click();
  // El alta lleva el foco al nombre dos fotogramas después de abrirse. Si llegaba a mitad de escribir el
  // valor, los números caían en el nombre y «Guardar» no se encendía nunca (3 rojos en CI, 14-22/12/2026).
  await expect(add.locator('[data-field="inv-name"]')).toBeFocused();
  await add.locator('[data-field="inv-name"]').fill("Fondo de prueba");
  await add.locator('[data-field="inv-value"]').fill("1250,50");
  await add.locator('[data-field="inv-cost"]').fill("1000");
  await add.getByRole("button",{name:/Guardar|Save|Desa/i}).click();
  const broker=page.locator('[data-inv-broker="trade_republic"]');
  await expect(broker).toBeVisible();
  await expect(broker.locator("button.v4-mov")).toHaveAttribute("aria-expanded","true");
  await expect(broker.getByText("Fondo de prueba")).toBeVisible();
  await expect(broker.getByText(/a mano · \d|by hand · \d|a mà · \d/i)).toBeVisible();
  await expect(broker.locator('[data-act="inv-add"]')).toBeFocused();
});

test("Inversiones v4: el alta global devuelve el foco al CTA nuevo al cancelar y guardar", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments: [
    { id: "global", ent: "trade_republic", name: "Posición existente", value: 300, cost: 250, cur: "EUR" },
  ] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  const global=page.locator('[data-inv-add-origin="global"]');
  await global.click();
  const add=page.locator("[data-inv-manual-add]");
  await add.getByRole("button",{name:/Cancelar|Cancel|Cancel·la/i}).click();
  await expect(global).toBeFocused();
  await global.click();
  await expect(add.locator('[data-field="inv-name"]')).toBeFocused();   // la misma carrera que en «vacío accionable»
  await add.locator('[data-field="inv-name"]').fill("Alta global");
  await add.locator('[data-field="inv-value"]').fill("50");
  await add.getByRole("button",{name:/Guardar|Save|Desa/i}).click();
  await expect(global).toBeFocused();
  await expect(page.getByText("Alta global")).toBeVisible();
});

test("Inversiones v4: actualizar precios confirma la hora real", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments: [{ id: "live", ent: "trade_republic", name: "ETF", ticker: "TEST", shares: 2, value: 100, cost: 80, cur: "EUR" }],
    lastPriceSync: Date.now()-60_000,
    __cloudFns: { prices: { data: { prices: { TEST: 160 } }, error: null } },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);
  await page.locator('[data-act="inv-refresh"]').click();
  await expect(page.locator(".toast")).toContainText(/Precios actualizados · \d{2}:\d{2}|Prices updated · \d{2}:\d{2}|Preus actualitzats · \d{2}:\d{2}/i);
  await expect(page.locator("[data-inv-hero]")).toContainText("320");
});

test("Inversiones v4: actualizar inversiones resincroniza el bróker aunque no haya ticker", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments: [{ id:"mi", ent:"myinvestor", name:"Fondo indexado", isin:"IE00TEST", shares:2, value:100, cost:80, cur:"EUR" }],
    lastMiSync: Date.now(), // evita el sync automático; el botón manual debe saltarse el throttle
    __cloudRows: { myinvestor_links:[{ status:"active" }] },
    __cloudFns: {
      "myinvestor-sync": { data:{ ok:true, positions:[{ isin:"IE00TEST", name:"Fondo indexado", shares:2, value:250, cost:80 }] }, error:null },
    },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout:15_000 });
  await dismissNews(page);
  await openInvestments(page);

  const refresh=page.locator('[data-act="inv-refresh"]');
  await expect(refresh).toContainText(/Actualizar inversiones|Update investments|Actualitzar inversions/i);
  await expect(refresh).toBeEnabled();
  await refresh.click();
  await expect(page.locator("[data-inv-hero]")).toContainText("250");
  await expect(page.locator(".toast")).toContainText(/MyInvestor al día|MyInvestor up to date|MyInvestor al dia/i);
  await expect(page.locator(".toast")).not.toContainText("Trade Republic");
});

test("Inversiones v4: un bróker caducado no queda tapado por el éxito de precios", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments: [{ id:"mi-exp", ent:"myinvestor", name:"Fondo", ticker:"TEST", shares:2, value:100, cost:80, cur:"EUR" }],
    lastMiSync: Date.now(),
    lastPriceSync: Date.now()-60_000,
    __cloudRows: { myinvestor_links:[{ status:"active" }] },
    __cloudFns: {
      "myinvestor-sync": { data:{ ok:false, authExpired:true }, error:null },
      prices: { data:{ prices:{ TEST:160 } }, error:null },
    },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout:15_000 });
  await dismissNews(page);
  await openInvestments(page);

  await page.locator('[data-act="inv-refresh"]').click();
  const toast=page.locator(".toast");
  await expect(toast).toContainText("MyInvestor");
  await expect(toast).toContainText(/caducada|expired|caducada/i);
  await expect(toast).toContainText(/Precios actualizados|Prices updated|Preus actualitzats/i);
  await expect(page.locator("[data-inv-hero]")).toContainText("320");
});

test("Inversiones v4: MyInvestor ya caducado no se confunde con ningún bróker conectado", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments: [{ id:"mi-expired", ent:"myinvestor", name:"Fondo", value:100, cost:80, cur:"EUR" }],
    lastMiSync: Date.now(),
    __cloudRows: { myinvestor_links:[{ status:"expired" }] },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout:15_000 });
  await dismissNews(page);
  await openInvestments(page);

  await page.locator('[data-act="inv-refresh"]').click();
  const toast=page.locator(".toast");
  await expect(toast).toContainText("MyInvestor");
  await expect(toast).toContainText(/caducada|expired/i);
  await expect(toast).not.toContainText(/Sin brókers|No brokers|Sense bròkers/i);
});

test("Inversiones v4: un bróker sin respuesta tampoco queda tapado por el éxito de precios", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments: [{ id:"mi-soft", ent:"myinvestor", name:"Fondo", ticker:"TEST", shares:2, value:100, cost:80, cur:"EUR" }],
    lastMiSync: Date.now(),
    lastPriceSync: Date.now()-60_000,
    __cloudRows: { myinvestor_links:[{ status:"active" }] },
    __cloudFns: {
      "myinvestor-sync": { data:{ ok:false }, error:null },
      prices: { data:{ prices:{ TEST:160 } }, error:null },
    },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout:15_000 });
  await dismissNews(page);
  await openInvestments(page);

  await page.locator('[data-act="inv-refresh"]').click();
  const toast=page.locator(".toast");
  await expect(toast).toContainText("MyInvestor");
  await expect(toast).toContainText(/no respondió|didn't answer|no ha respost/i);
  await expect(toast).toContainText(/Precios actualizados|Prices updated|Preus actualitzats/i);
  await expect(page.locator("[data-inv-hero]")).toContainText("320");
});

test("Inversiones v4: sin conexión ni ticker no finge haber consultado un bróker", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments:[{id:"manual",ent:"myinvestor",name:"Fondo manual",value:100,cost:80,cur:"EUR"}],
    __cloudRows:{myinvestor_links:[]},
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:15_000});
  await dismissNews(page);
  await openInvestments(page);

  await page.locator('[data-act="inv-refresh"]').click();
  await expect(page.locator(".toast")).toContainText(/Sin brókers conectados|No brokers connected|Sense bròkers connectats/i);
});

test("Inversiones v4: datos viejos siguen visibles y un fallo conserva los datos con reintento", async ({ page }) => {
  const old = Date.now() - 72 * 60 * 60 * 1000;
  await seedLoggedInDashboard(page, {
    investments: [{ id: "stale", ent: "trade_republic", name: "ETF", ticker: "ETF", shares: 2, value: 500, cost: 400, cur: "EUR" }],
    lastPriceSync: old,
    __cloudFns: { prices: { data: null, error: { message: "sin red" } } },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  await expect(page.locator("[data-inv-hero] .chip")).toContainText(/datos del|data from|dades del/i);
  await expect(page.locator("[data-inv-hero]")).toContainText("500");
  await page.locator('[data-act="inv-refresh"]').click();
  const alert = page.locator('[data-inv-screen] [role="alert"]');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText(/Conservamos|still here|Conservem/i);
  await expect(alert.getByRole("button", { name: /Reintentar|Try again|Torna-ho a provar/i })).toBeVisible();
  await expect(page.locator("[data-inv-hero]")).toContainText("500");
});

// 29/11: el chip «datos del …» salía con las cotizaciones viejas aunque TR hubiera leído la cartera después.
test("Inversiones v4: un bróker sincronizado después de las cotizaciones quita el aviso de datos viejos", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments: [{ id: "fresh", ent: "trade_republic", name: "ETF", ticker: "ETF", shares: 2, value: 500, cost: 400, cur: "EUR", brokerAt: Date.now() - 2 * 60 * 60 * 1000 }],
    lastPriceSync: Date.now() - 72 * 60 * 60 * 1000,
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);
  await expect(page.locator("[data-inv-hero]")).toContainText("500");
  await expect(page.locator("[data-inv-hero]")).not.toContainText(/datos del|data from|dades del/i);
});

test("Inversiones v4: reducir movimiento evita animaciones y el total no espera un count-up", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "El gesto táctil real usa CDP");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedLoggedInDashboard(page, { investments: [{ id: "rm", ent: "trade_republic", name: "ETF", value: 1234, cost: 1000, cur: "EUR" }] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  await expect(page.locator("[data-inv-hero]")).toContainText(/1[.,]?234/);
  const motion = await page.evaluate(() => ({
    push: getComputedStyle(document.querySelector("[data-inv-screen]")).transitionDuration,
    hero: getComputedStyle(document.querySelector("[data-inv-hero]")).animationName,
    bar: getComputedStyle(document.querySelector("[data-inv-hero] .v4-stackbar i")).animationName,
  }));
  expect(motion.push).toBe("0s");
  expect(motion.hero).toBe("none");
  expect(motion.bar).toBe("none");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 150, y: 250 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 340, y: 250 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(30);
  await expect(page.locator("[data-inv-screen]")).toHaveCount(0);
});

test("Inversiones v4: Reducir animaciones de Aely también evita el count-up y el spinner", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    investments: [{ id: "rm-app", ent: "trade_republic", name: "ETF", value: 1234, cost: 1000, cur: "EUR" }],
    settings: { reduceMotion: true, theme: "green" },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);

  await expect(page.locator("[data-inv-hero]")).toContainText(/1[.,]?234/);
  await page.evaluate(() => {
    const spin=document.createElement("span"); spin.className="spin"; spin.dataset.rmProbe="1";
    document.querySelector("[data-inv-screen]").appendChild(spin);
  });
  await expect(page.locator('[data-rm-probe="1"]')).toHaveCSS("display","none");
});

test("La Proyección vive en Cartera › Inversiones y ya no está en Ajustes", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments, settings: { autoPrices: false, theme: "green" } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);

  // Ajustes › Dinero: ni Proyección ni «Actualizar precios USD al abrir» (esta última no hacía nada).
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const settings = page.locator(".settings-push.open");
  await expect(settings).toBeVisible();
  await settings.locator("button.set-row").filter({ hasText: /Dinero|Money|Diners/i }).first().click();
  await expect(settings.locator("button.set-row").filter({ hasText: /Proyección|Projection|Projecció/i })).toHaveCount(0);
  await expect(settings.locator("button.set-row").filter({ hasText: /Actualizar precios USD|Update USD prices|Actualitza preus USD/i })).toHaveCount(0);
  await expect(settings.locator("[data-inv-settings-projection]")).toHaveCount(0);
  await settings.locator(".settings-push-h .back").first().click();
  await expect(page.locator(".settings-push.open")).toHaveCount(0);

  // Cartera › Inversiones › Ver todas: la ficha plegada se abre y trae el simulador.
  await openInvestments(page);
  const card = page.locator("[data-inv-projection-card]");
  await expect(card).toBeVisible();
  await expect(page.locator("[data-inv-projection]")).toHaveCount(0);
  await card.locator("button.v4-mov").click();
  await expect(page.locator("[data-inv-projection]")).toBeVisible();
  await expect(page.locator("[data-inv-projection] input[type=range]").first()).toBeVisible();
});

test("Inversiones v4: apertura medida con CPU x6", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "El freno de CPU usa CDP");
  const largeExpenses=Array.from({length:5000},(_,i)=>({
    id:"perf-exp-"+i,date:"2026-09-"+String(1+(i%16)).padStart(2,"0")+"T12:00:00.000Z",
    merchant:"Compra "+i,amount:1+(i%40),category:"otros",source:"manual",
  }));
  await seedLoggedInDashboard(page, { investments, expenses:largeExpenses,
    accounts:[{id:"daily",ent:"trade_republic",name:"Trade Republic",value:1000,spendFrom:true}] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  const samples = [];
  try {
    for (let i = 0; i < 5; i += 1) {
      samples.push(await page.evaluate(() => new Promise((resolve, reject) => {
        const start = performance.now();
        const door = [...document.querySelectorAll("button")].find((b) => /Ver todas tus inversiones|See all your investments|Veure totes les inversions/i.test(b.getAttribute("aria-label") || b.textContent || ""));
        if (!door) return reject(new Error("puerta de inversiones no encontrada"));
        door.click();
        let frames = 0;
        const tick = () => {
          if (document.querySelector("[data-inv-screen]")) return requestAnimationFrame(() => resolve(performance.now() - start));
          if (++frames > 120) return reject(new Error("la hija de inversiones no abrió"));
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      })));
      await page.evaluate(() => new Promise((resolve, reject) => {
        document.querySelector('[data-inv-screen] [data-act="back"]').click();
        let frames = 0;
        const tick = () => {
          if (!document.querySelector("[data-inv-screen]")) return requestAnimationFrame(resolve);
          if (++frames > 120) return reject(new Error("la hija de inversiones no cerró"));
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }));
    }
  } finally {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  }
  const ordered = samples.slice().sort((a, b) => a - b);
  const median = ordered[Math.floor(ordered.length / 2)];
  console.log(`INV_OPEN_CPU_X6 median=${median.toFixed(1)}ms samples=${samples.map((x) => x.toFixed(1)).join(",")}`);
  expect(median).toBeLessThan(600);
});

test("Inversiones v4: la pantalla entra como página y el gesto desde cualquier punto acompaña, cancela y cierra", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "El gesto táctil real usa CDP");
  await seedLoggedInDashboard(page, { investments });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();

  const entered = await page.evaluate(() => new Promise((resolve, reject) => {
    const door = [...document.querySelectorAll("button")].find((b) => /Ver todas tus inversiones|See all your investments|Veure totes les inversions/i.test(b.getAttribute("aria-label") || b.textContent || ""));
    if (!door) return reject(new Error("puerta de inversiones no encontrada"));
    let bornWithoutOpen = false;
    let timeout;
    const obs = new MutationObserver(() => {
      const el = document.querySelector("[data-inv-screen]");
      if (!el) return;
      if (!el.classList.contains("open")) bornWithoutOpen = true;
      if (el.classList.contains("open")) {
        obs.disconnect(); clearTimeout(timeout);
        resolve({ bornWithoutOpen, transition: getComputedStyle(el).transitionDuration });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    door.click();
    timeout = setTimeout(() => { obs.disconnect(); reject(new Error("la entrada lateral no terminó")); }, 1500);
  }));
  expect(entered.bornWithoutOpen).toBe(true);
  expect(entered.transition).not.toBe("0s");
  const screen = page.locator("[data-inv-screen]");
  await expect(screen).toHaveClass(/open/);
  await expect.poll(() => screen.evaluate((el) => Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41))).toBeLessThan(2);
  const cdp = await page.context().newCDPSession(page);

  // Arrastrar para seleccionar o mover el cursor dentro de un campo no reclama el gesto de página.
  await page.locator('[data-inv-add-origin="global"]').click();
  const add=page.locator("[data-inv-manual-add]");
  const name=add.locator('[data-field="inv-name"]');
  // El editor hace scroll y foco en dos frames: medir antes dejaba coordenadas viejas
  // que pasaban el hit-test y aterrizaban en un botón (CI79, 1/10).
  await expect(name).toBeFocused();
  // Y el alta crece en 260 ms: el campo está recortado hasta que acaba.
  await expect.poll(() => add.evaluate((el) => { const f=el.closest(".v4-ficha-fold"); return f.offsetHeight>=el.offsetHeight&&!f.getAnimations().length; })).toBe(true);
  const field=await name.boundingBox();
  expect(field).not.toBeNull();
  const hit=await page.evaluate(function(p){
    const el=document.elementFromPoint(p.x,p.y);
    return !!(el&&el.closest&&el.closest('[data-field="inv-name"]'));
  },{x:field.x+20,y:field.y+field.height/2});
  expect(hit,"el toque de prueba debe caer dentro del campo").toBe(true);
  await page.evaluate(function(){
    window.__invFieldTouch=false;
    document.addEventListener("touchstart",function(e){
      window.__invFieldTouch=!!(e.target.closest&&e.target.closest('[data-field="inv-name"]'));
    },{capture:true,once:true});
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: field.x+20, y: field.y+field.height/2 }] });
  expect(await page.evaluate(function(){ return window.__invFieldTouch; }),"el touchstart real debe aterrizar en el campo").toBe(true);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: field.x+90, y: field.y+field.height/2 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => screen.evaluate((el) => Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41))).toBeLessThan(2);
  await add.getByRole("button",{name:/Cancelar|Cancel|Cancel·la/i}).click();

  // Un arrastre corto sigue el dedo, pero al soltar vuelve a su sitio y no cierra.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 190, y: 250 }] });
  await page.waitForTimeout(300);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 268, y: 250 }] });
  const dragged = await screen.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
  expect(dragged).toBeGreaterThan(55);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => screen.evaluate((el) => Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41))).toBeLessThan(2);
  await expect(screen).toHaveCount(1);

  // Si Android cancela el toque, tampoco cuenta como Atrás.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 190, y: 250 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 300, y: 250 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await expect.poll(() => screen.evaluate((el) => Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41))).toBeLessThan(2);
  await expect(screen).toHaveCount(1);

  // El gesto completo sale hacia la derecha y devuelve el foco a su puerta en Cartera.
  // Una bajada normal desde el centro sigue perteneciendo al scroll y no desplaza la hija.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 190, y: 420 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 194, y: 320 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => screen.evaluate((el) => Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41))).toBeLessThan(2);
  await expect(screen).toHaveCount(1);

  // El gesto completo también puede nacer en el centro, no en el borde que Android intercepta.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 150, y: 250 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 340, y: 250 }] });
  const closing = await screen.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
  expect(closing).toBeGreaterThan(180);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(screen).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Ver todas tus inversiones|See all your investments|Veure totes les inversions/i })).toBeFocused();
});

/* PÉRDIDAS EN VERDE EN TEMA CLARO (filtro de diseño 18/11). La regla de los textos menta del tema
   claro (`html[data-theme=light] .row .rval .rvsub`) ganaba a `.rvsub.neg`: una posición que pierde
   se pintaba del mismo verde que una que gana. Es un dato de dinero que se lee por el color. */
test("Cartera › Inversiones en tema claro: una posición en pérdidas no sale en verde", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.evaluate(() => applyTheme("light"));
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const listaInv = page.locator(".v4-card-list").filter({ hasText: /posici|position/ }).first();
  await listaInv.locator("button.v4-mov").filter({ hasText: "Trade Republic" }).click();
  const perdida = listaInv.locator('[data-inv-position="i4"] .rvsub.neg');
  await expect(perdida).toBeVisible();
  const c = await perdida.evaluate((el) => {
    const muestra = (v) => { const d = document.createElement("span"); d.style.color = v; document.body.appendChild(d); const x = getComputedStyle(d).color; d.remove(); return x; };
    return { fila: getComputedStyle(el).color, menta: muestra("var(--mint)"), mentaTinta: muestra("var(--mint-ink)"), coral: muestra("var(--coral)") };
  });
  expect(c.fila).not.toBe(c.menta);
  expect(c.fila).not.toBe(c.mentaTinta);
  expect(c.fila).toBe(c.coral);
});

// 28/12/2026: abrir y cancelar el alta movía todo lo de debajo 436 px en un solo fotograma. Se mira el paso mayor, no el alto.
test("Inversiones v4: el alta crece y se pliega, sin saltos", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments: [
    { id: "a", ent: "trade_republic", name: "Fondo A", value: 300, cost: 250, cur: "EUR" },
    { id: "b", ent: "degiro", name: "Fondo B", value: 200, cost: 150, cur: "EUR" },
  ] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);
  // Recorre cada fotograma con la ficha del primer bróker: cuánto se mueve en total y cuánto de una vez.
  const pulsa=(boton) => boton.evaluate((b) => new Promise((fin) => {
    const el=document.querySelector("[data-inv-broker]"), y=() => el.getBoundingClientRect().top, y0=y(), t0=performance.now();
    let antes=y0, paso=0; b.click();
    const f=() => { const n=y(); paso=Math.max(paso,Math.abs(n-antes)); antes=n;
      if(performance.now()-t0<1100) requestAnimationFrame(f); else fin({ total: Math.abs(n-y0), paso }); };
    requestAnimationFrame(f);
  }));
  for(const que of ["abrir","cancelar"]){
    const m=await pulsa(que==="abrir"?page.locator('[data-inv-add-origin="global"]'):page.locator("[data-inv-manual-add]").getByRole("button",{name:/Cancelar/}));
    expect(m.total,que).toBeGreaterThan(200);
    expect(m.paso,que+": de un solo fotograma").toBeLessThan(m.total/2);
  }
  await expect(page.locator("[data-inv-manual-add]")).toHaveCount(0);
});

// El @media iba antes que la regla y ella lo pisaba: con «reducir movimiento» en el sistema el alta crecía igual.
test("Inversiones v4: con «reducir movimiento» del sistema el alta sale de una vez", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedLoggedInDashboard(page, { investments: [{ id: "a", ent: "trade_republic", name: "Fondo A", value: 300, cost: 250, cur: "EUR" }] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);
  const altos = await page.locator('[data-inv-add-origin="global"]').evaluate((b) => new Promise((fin) => {
    const s = new Set(), t0 = performance.now(); b.click();
    const f = () => { const a = document.querySelector("[data-inv-manual-add]"), p = a && a.closest(".v4-ficha-fold");
      if (p) s.add(Math.round(p.getBoundingClientRect().height)); if (performance.now() - t0 < 700) requestAnimationFrame(f); else fin([...s]); };
    requestAnimationFrame(f);
  }));
  expect(altos.at(-1)).toBeGreaterThan(200);
  expect(altos.length, altos.join(" ")).toBeLessThanOrEqual(2);
});

// El botón que abrió el alta sigue en la página, plegándose e inerte, 300 ms: devolverle el foco era perderlo (nube, 28/12/2026).
test("Inversiones v4: guardar con el botón de abrir aún plegándose lleva el foco al bróker", async ({ page }) => {
  await seedLoggedInDashboard(page, { investments: [] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await openInvestments(page);
  const plegandose = await page.locator('.v4-empty [data-act="inv-add"]').evaluate(async (b) => {
    const cuadro = () => new Promise((f) => requestAnimationFrame(f)), alta = () => document.querySelector("[data-inv-manual-add]");
    b.click(); while (!alta()) await cuadro();
    for (const [k, v] of [["name", "Fondo de prueba"], ["value", "1250,50"], ["cost", "1000"]]) {
      const i = alta().querySelector(`[data-field="inv-${k}"]`);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); await cuadro();
    }
    alta().querySelector(".btn-primary").click();
    return b.isConnected && !!b.closest("[inert]");
  });
  expect(plegandose, "se guarda antes de que acabe de plegarse").toBe(true);
  await expect(page.locator('[data-inv-broker="trade_republic"] [data-act="inv-add"]')).toBeFocused();
});
