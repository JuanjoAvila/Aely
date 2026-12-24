import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Entrar en Trade Republic sin perderse (24/12/2026): su aviso llegaba sin que nadie lo dijera antes.
   Las dos entradas, inversiones y banco, lo cuentan ANTES de salir. La vuelta está en `tr-aprobar-vuelve`. */
function puente() {
  window.__notifs = [];
  window.__toasts = [];
  const nat = new Proxy({
    showNotification: async (o) => { window.__notifs.push(o); return {}; },
    addListener: async () => ({ remove() {} }),
  }, { get: (t, k) => t[k] || (() => Promise.resolve({})) });
  window.Capacitor = {
    isNativePlatform: () => false,
    Plugins: {
      MiCartera: nat,
      TradeRepublic: {
        status: async () => ({ connected: true }),
        login: async () => { window.__login = (window.__login || 0) + 1; return new Promise(() => {}); },
        sync: async () => ({ ok: false, authExpired: true }),
      },
    },
  };
  new MutationObserver(() => {
    const el = document.querySelector(".toast");
    if (el && window.__toasts[window.__toasts.length - 1] !== el.textContent) window.__toasts.push(el.textContent);
  }).observe(document, { childList: true, subtree: true, characterData: true });
  localStorage.setItem("mc_tr_phone", "+34600000000");
}

const caido = (id, aspsp) => ({ id, aspsp_name: aspsp, status: "expired" });

async function abre(page, inversionesCaidas) {
  await page.addInitScript(puente);
  if (inversionesCaidas) await page.addInitScript(() => localStorage.setItem("_trAuthExpired", "1"));
  await seedLoggedInDashboard(page, {
    hasBankLink: true,
    __cloudRows: { bank_links: [caido("l1", "Trade Republic"), caido("l2", "BBVA")] },
    // Sin dirección a la que ir: así la página no se marcha y se puede leer el aviso.
    __cloudFns: { "bank-connect": { data: null, error: { message: "e2e" } } },
    settings: { autoPrices: false, theme: "green", brokersOn: ["trade_republic"] },
    lastTrSync: Date.now() - 2 * 3600000,
    investments: [{ id: "i1", ent: "trade_republic", name: "Fondo e2e", isin: "IE00E2E", shares: 1, value: 90, cost: 90, cur: "EUR" }],
  });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function misBancos(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  await expect(page.locator(".bk-sec").first()).toBeVisible({ timeout: 10_000 });
}

test("inversiones: la fila caducada dice de cuándo es el dato y el formulario avisa antes de conectar", async ({ page }) => {
  await abre(page, true);
  await misBancos(page);
  const fila = page.locator('.v4-banks-push .bk-row[data-broker="trade_republic"]');
  await expect(fila).toContainText("Sesión caducada");
  await expect(fila).toContainText("hace 2 h");
  await fila.click();
  const tr = page.locator('.bk-ficha [data-broker-flow="trade_republic"]');
  await expect(tr.locator(".tr-va")).toHaveText("Te llegará un aviso de Trade Republic: ábrelo y aprueba.");
  // Teléfono puesto y «Intro» en el PIN: no hace falta buscar el botón.
  await tr.locator('input[type="password"]').fill("1234");
  await tr.locator('input[type="password"]').press("Enter");
  await expect.poll(() => page.evaluate(() => window.__login)).toBe(1);
});

const reconecta = async (page, nombre) => {
  await misBancos(page);
  await page.locator(".v4-banks-push .bk-row:not([data-broker])").filter({ hasText: nombre }).click();
  await expect(page.locator('.bk-ficha [data-act="bk-renovar"]')).toBeVisible({ timeout: 10_000 });
};
const avisos = (page) => page.evaluate(() => window.__toasts.join("|"));

test("banco: reconectar la cuenta de Trade Republic avisa antes de salir", async ({ page }) => {
  const texto = "Te llegará un aviso de Trade Republic: apruébalo y vuelve al navegador.";
  await abre(page);
  await reconecta(page, "Trade Republic");
  await expect(page.locator(".bk-ficha .tr-va")).toHaveText(texto);
  await page.locator('.bk-ficha [data-act="bk-renovar"]').click();
  await expect.poll(() => avisos(page)).toContain(texto);
});

test("banco: los demás siguen como estaban", async ({ page }) => {
  await abre(page);
  await reconecta(page, "BBVA");
  await expect(page.locator(".bk-ficha .tr-va")).toHaveCount(0);
  await page.locator('.bk-ficha [data-act="bk-renovar"]').click();
  await expect.poll(() => avisos(page)).toContain("Abriendo tu banco");
  expect(await avisos(page)).not.toContain("Trade Republic");
});

test("caduca con Fuvy delante: lo dice la pantalla y no salta además un aviso del móvil", async ({ page }) => {
  await abre(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.locator(".v4-ic-mini").first().click();
  await expect(page.locator(".sync-report-row").filter({ hasText: "Inversiones de Trade Republic" })).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => window.__notifs.length)).toBe(0);
});
