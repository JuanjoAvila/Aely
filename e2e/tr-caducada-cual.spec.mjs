import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Trade Republic tiene DOS entradas: el banco (Open Banking) y las inversiones (puente del móvil).
   24/12/2026, con captura: entrar bien en TR y leer a continuación «Trade Republic: sesión caducada».
   Salía por dos caminos y los dos se prueban aquí: el aviso VIEJO de una sincronización a mano, que se
   repetía al cerrar Mis bancos, y la vuelta de conectar el banco, que lee las inversiones sin decirlo. */
const SYNC_TR = { data: { ok: true, links: [{ aspsp: "Trade Republic", ok: true, accounts: [{ uid: "t1", ok: true, balances: [{ type: "ITAV", amount: "7000.00" }] }] }] }, error: null };

function puente() {
  window.__trVivo = false;
  window.__trSync = 0;
  window.Capacitor = {
    isNativePlatform: () => false,
    Plugins: {
      TradeRepublic: {
        // Como la APK: es una marca de «se conectó alguna vez» y sigue en true con la sesión muerta.
        status: async () => ({ connected: true }),
        login: async () => ({ ok: true, api: "v2", flow: "push", processId: "e2e-v2", countdown: 120 }),
        verify: async () => { window.__trVivo = true; return { ok: true }; },
        sync: async () => {
          window.__trSync++;
          return window.__trVivo
            ? { ok: true, cash: 8800, positions: [{ isin: "IE00E2E", name: "Fondo e2e", shares: 1, value: 100, cost: 90 }] }
            : { ok: false, authExpired: true };
        },
      },
    },
  };
  // Todo lo que llega a salir como aviso suelto, aunque dure dos segundos.
  window.__toasts = [];
  new MutationObserver(() => {
    const el = document.querySelector(".toast");
    if (el && window.__toasts[window.__toasts.length - 1] !== el.textContent) window.__toasts.push(el.textContent);
  }).observe(document, { childList: true, subtree: true, characterData: true });
  localStorage.setItem("mc_tr_phone", "+34600000000");
}

async function abre(page, url, mas) {
  await page.addInitScript(puente);
  await seedLoggedInDashboard(page, Object.assign({
    hasBankLink: true,
    __cloudRows: { bank_links: [{ id: "l1", aspsp_name: "Trade Republic", status: "active" }] },
    __cloudFns: { "bank-sync": SYNC_TR },
    settings: { autoPrices: false, theme: "green", brokersOn: ["trade_republic"] },
    accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 7000 }],
    lastTrSync: Date.now() - 3600000,
    investments: [{ id: "i1", ent: "trade_republic", name: "Fondo e2e", isin: "IE00E2E", shares: 1, value: 90, cost: 90, cur: "EUR" }],
  }, mas));
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
const toasts = (page) => page.evaluate(() => window.__toasts);
const ficha = (page) => page.locator('.bk-ficha[data-bk-ficha="trade_republic"]');

const sincroniza = async (page) => {
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.locator(".v4-ic-mini").first().click();
  const fila = page.locator(".sync-report-row").filter({ hasText: "caducada" });
  await expect(fila).toBeVisible({ timeout: 15_000 });
  return fila;
};

test("a mano: el resultado dice que son las inversiones y su botón lleva a conectarlas", async ({ page }) => {
  await abre(page, "/");
  const fila = await sincroniza(page);
  await expect(fila).toContainText("Inversiones de Trade Republic: sesión caducada");
  await fila.getByRole("button", { name: "Reconectar" }).click();
  await expect(ficha(page).locator('input[type="password"]')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(".sync-report")).toHaveCount(0);
});

test("a mano y después entrar bien: al cerrar Mis bancos no se repite el «caducada» de antes", async ({ page }) => {
  await abre(page, "/");
  await sincroniza(page);
  await page.locator(".sync-report > .btn-primary").click();
  await expect(page.locator(".sync-report")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: "trade_republic" } })));
  await ficha(page).locator('input[type="password"]').fill("1234");
  await ficha(page).getByRole("button", { name: "Conectar", exact: true }).click();
  await expect.poll(async () => (await toasts(page)).some((x) => x.includes("Conectado a Trade Republic")), { timeout: 10_000 }).toBe(true);
  // Sin esperar a que se vaya el «✓ Conectado», ese mismo aviso daba por buena la prueba.
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 10_000 });
  await page.evaluate(() => { window.__toasts = []; });
  // Al cerrar Mis bancos es donde salía el aviso viejo, ya en Cartera.
  await ficha(page).locator(".bk-x").click();
  await expect(ficha(page)).toHaveCount(0);
  await page.locator('.v4-banks-push [data-act="back"]').first().click();
  await expect(page.locator(".toast")).toHaveText("✓ Trade Republic conectado", { timeout: 10_000 });
  expect((await toasts(page)).filter((x) => /caducada/i.test(x))).toEqual([]);
});

test("volver de conectar el banco: si faltan las inversiones lo dice con su nombre y un botón directo", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("_e2eMarca")) return;
    sessionStorage.setItem("_e2eMarca", "1");
    localStorage.setItem("mc_bk_pend", JSON.stringify({ u: "e2e-user", t: Date.now() }));
  });
  await abre(page, "/?bank=ok");
  await expect.poll(() => page.evaluate(() => window.__trSync), { timeout: 15_000 }).toBe(1);
  const aviso = page.locator(".toast").filter({ hasText: "Trade Republic" });
  await expect(aviso).toContainText("Inversiones de Trade Republic");
  expect((await toasts(page)).filter((x) => /Trade Republic: sesión caducada/.test(x) && !/Inversiones/.test(x))).toEqual([]);
  await aviso.getByRole("button", { name: "Reconectar" }).click();
  await expect(ficha(page).locator('input[type="password"]')).toBeVisible({ timeout: 10_000 });
});

test("al revés, inversiones bien y la cuenta caída: el resultado nombra la cuenta y su botón abre el banco", async ({ page }) => {
  await abre(page, "/", {
    __cloudRows: { bank_links: [{ id: "l1", aspsp_name: "Trade Republic", status: "expired" }] },
    __cloudFns: { "bank-sync": { data: { ok: true, links: [{ aspsp: "Trade Republic", ok: false, expired: true, accounts: [] }] }, error: null } },
  });
  await page.evaluate(() => { window.__trVivo = true; });
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.locator(".v4-ic-mini").first().click();
  const fila = page.locator(".sync-report-row").filter({ hasText: "Cuenta de Trade Republic" });
  await expect(fila).toContainText("hay que reconectarla", { timeout: 15_000 });
  expect((await page.locator(".sync-report").innerText()).includes("caducada")).toBe(false);
  await fila.getByRole("button", { name: "Reconectar" }).click();
  await expect.poll(() => page.evaluate(() => (window.__e2eInvokes || []).filter((i) => i.name === "bank-connect").length), { timeout: 10_000 }).toBe(1);
});
