/* SESIÓN DE BRÓKER CADUCADA (29/11): una píldora discreta, la misma para TR y MyInvestor.
 *
 *  · Antes TR ponía una tarjeta con botón de 46 px encima de Cuentas, y un MyInvestor caído no
 *    salía en Cartera: solo se escuchaba `mc-tr-status` (el caso MI de aquí fallaba).
 *  · La píldora va bajo la cabecera de Inversiones y, en la fila de efectivo de TR, solo el
 *    estado. Nunca tapa el importe. «Reconectar» abre la ficha del bróker en Mis bancos.
 */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

const H = 3600_000;
const INV = [
  { id: "i1", ent: "trade_republic", name: "VWCE", shares: 1, price: 100, cost: 90 },
  { id: "i2", ent: "myinvestor", name: "Fondo indexado", value: 200, cost: 150, cur: "EUR" },
];

async function cartera(page, { tr = false, mi = "active", lang = "es", lastTrSync, lastMiSync, extra = {} } = {}) {
  await page.addInitScript((tr) => {
    localStorage.setItem("mc_tr_phone", "600000000");
    if (tr) localStorage.setItem("_trAuthExpired", "1"); else localStorage.removeItem("_trAuthExpired");
    window.MiCarteraTR = {
      status: async () => ({ connected: !tr }),
      sync: async () => (tr ? { ok: false, authExpired: true } : { ok: true, positions: [], cash: 0 }),
    };
  }, tr);
  await seedLoggedInDashboard(page, Object.assign({
    settings: { autoPrices: false, theme: "green", lang, brokersOn: ["trade_republic", "myinvestor"] },
    investments: INV,
    accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo TR", value: 500 }],
    lastTrSync: lastTrSync ?? Date.now() - 3 * H,
    // Reciente a posta: el sync automático de MI se salta por throttle y el aviso no puede
    // depender de él (así caía el bug: solo se miraba en manual).
    lastMiSync: lastMiSync ?? Date.now() - 2 * 60_000,
    __cloudRows: { myinvestor_links: mi ? [{ status: mi }] : [] },
  }, extra));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
}
const invChip = (page, ent) => page.locator(`[data-cartera-sec="inversiones"] button[data-bs-chip="${ent}"]`);

function seCruzan(a, b) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

test("TR caducado: píldora en Inversiones y en su fila, sin la tarjeta gigante y con los datos a la vista", async ({ page }) => {
  await cartera(page, { tr: true });
  const chip = invChip(page, "trade_republic");
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await expect(chip).toContainText("Sesión caducada · hace 3 h");
  await expect(chip).toContainText("Reconectar");
  await expect(page.locator(".v4-tr-issue")).toHaveCount(0);
  await expect(invChip(page, "myinvestor")).toHaveCount(0);
  // Las posiciones siguen pintadas: el aviso no las sustituye ni las tapa.
  await expect(page.locator('[data-cartera-sec="inversiones"]')).toContainText(/Trade Republic\s*1 posición/);

  const fila = page.locator('[data-account-id="tr"]');
  const estado = fila.locator('[data-bs-chip="trade_republic"]');
  await expect(estado).toContainText("Sesión caducada");
  await expect(estado.locator("button")).toHaveCount(0);   // la fila ya es un botón
  await expect(fila).toHaveAttribute("aria-label", /Sesión caducada/);
  const am = fila.locator(".am");
  await expect(am).toBeVisible();
  expect(seCruzan(await estado.boundingBox(), await am.boundingBox())).toBe(false);
  expect(seCruzan(await chip.boundingBox(), await am.boundingBox())).toBe(false);

  await page.evaluate(() => {
    window.__focus = [];
    window.addEventListener("mc-open-banks", (e) => window.__focus.push(e.detail && e.detail.focus));
    window.__e2eConnects = 0; cloud.bankConnect = async () => { window.__e2eConnects++; return { ok: true, url: "x" }; };
  });
  await chip.click();
  expect(await page.evaluate(() => window.__focus)).toEqual(["trade_republic"]);
  // El mismo camino de siempre: la ficha de TR en Mis bancos, nunca un OAuth.
  await expect(page.locator(".v4-banks")).toBeVisible({ timeout: 10_000 });
  expect(await page.evaluate(() => window.__e2eConnects)).toBe(0);
});

test("MyInvestor caducado: Cartera lo dice con la misma píldora (antes, nada)", async ({ page }) => {
  await cartera(page, { mi: "expired" });
  const chip = invChip(page, "myinvestor");
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await expect(chip).toContainText("Sesión caducada · hace 2 min");
  await expect(chip).toHaveAttribute("aria-label", /^MyInvestor: sesión caducada, último dato hace 2 min\. Reconectar$/);
  await expect(invChip(page, "trade_republic")).toHaveCount(0);
  await expect(page.locator('[data-account-id="tr"] [data-bs-chip]')).toHaveCount(0);
  await expect(page.locator('[data-cartera-sec="inversiones"]')).toContainText(/MyInvestor\s*1 posición\s*200,00/);

  await page.evaluate(() => {
    window.__focus = [];
    window.addEventListener("mc-open-banks", (e) => window.__focus.push(e.detail && e.detail.focus));
  });
  await chip.click();
  expect(await page.evaluate(() => window.__focus)).toEqual(["myinvestor"]);
  await expect(page.locator(".v4-banks")).toBeVisible({ timeout: 10_000 });
});

test("todo bien: ninguna píldora", async ({ page }) => {
  await cartera(page);
  await expect(page.locator('[data-cartera-sec="inversiones"]')).toContainText(/Trade Republic\s*1 posición/);
  await page.waitForTimeout(600);
  await expect(page.locator("[data-bs-chip]")).toHaveCount(0);
  await expect(page.locator(".v4-tr-issue")).toHaveCount(0);
});

test("«hace X» avanza solo con la pantalla abierta", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-29T12:00:00") });
  await cartera(page, { tr: true, lastTrSync: new Date("2026-11-29T09:00:00").getTime() });
  const chip = invChip(page, "trade_republic");
  await expect(chip).toContainText("hace 3 h", { timeout: 10_000 });
  await page.clock.fastForward("01:01:00");
  await expect(chip).toContainText("hace 4 h");
});

test("inglés y catalán: textos y nombre accesible", async ({ browser }) => {
  for (const [lang, txt, aria] of [
    ["en", "Session expired · 3 h ago", /^Trade Republic: session expired, last data 3 h ago\. Reconnect$/],
    ["ca", "Sessió caducada · fa 3 h", /^Trade Republic: sessió caducada, darrera dada fa 3 h\. Reconnecta$/],
  ]) {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 851 } });
    const page = await ctx.newPage();
    await cartera(page, { tr: true, lang });
    const chip = invChip(page, "trade_republic");
    await expect(chip).toContainText(txt, { timeout: 10_000 });
    await expect(chip).toHaveAttribute("aria-label", aria);
    await ctx.close();
  }
});

test("al reconectar, la píldora se va sin recargar", async ({ page }) => {
  await cartera(page, { tr: true, mi: "expired" });
  await expect(invChip(page, "trade_republic")).toBeVisible({ timeout: 10_000 });
  await expect(invChip(page, "myinvestor")).toBeVisible();
  const evs = await page.evaluate(() => {
    const got = [];
    window.addEventListener("mc-broker-status", (e) => got.push(e.detail));
    markTrConnected();
    miSignalStatus(false);
    return got;
  });
  expect(evs).toEqual([{ ent: "trade_republic", dead: false }, { ent: "myinvestor", dead: false }]);
  await expect(page.locator("[data-bs-chip]")).toHaveCount(0);
  expect(await page.evaluate(() => brokerSesionDead())).toEqual({ trade_republic: false, myinvestor: false });
});

for (const width of [360, 393]) {
  test(`a ${width} px la píldora no parte en dos líneas`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    const page = await ctx.newPage();
    await cartera(page, { tr: true, mi: "expired" });
    for (const ent of ["trade_republic", "myinvestor"]) {
      const chip = invChip(page, ent);
      await expect(chip).toBeVisible({ timeout: 10_000 });
      expect((await chip.boundingBox()).height).toBeLessThanOrEqual(32);
      // Y sin recortar: «hace X» es lo que dice cuánto lleva parado el dato.
      expect(await chip.locator(".v4-bs-t").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      // Las pestañas viven una al lado de otra: se mide contra su propio bloque, no contra la ventana.
      const cabe = await chip.evaluate((el) => el.getBoundingClientRect().right <= el.closest("[data-cartera-sec]").getBoundingClientRect().right + 0.5);
      expect(cabe).toBe(true);
    }
    const estado = page.locator('[data-account-id="tr"] [data-bs-chip]');
    expect((await estado.boundingBox()).height).toBeLessThanOrEqual(20);
    expect(await estado.locator(".v4-bs-t").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await ctx.close();
  });
}
