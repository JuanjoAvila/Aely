import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* EL MES CAMBIA CON LA APP ABIERTA (auditoría de dinero, 22/12/2026). El mes solo se cerraba al arrancar
   en frío: con la app viva el día 1, la cuenta de gasto subía de golpe lo gastado el mes anterior.
   Importes inventados: 5.000 de base y 300 gastados en noviembre → 4.700, antes y después. */
test.use({ timezoneId: "Europe/Madrid" });

const guardado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")));

async function abre(page, at) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date(at) });
  await seedLoggedInDashboard(page, { __seedOnce: true, trAnchor: "2026-11", _netoUnaCuenta: true, _dynBalAnchored: true,
    accounts: [{ id: "a", ent: "sabadell", name: "Cuenta sintética", value: 5000, role: "diario", spendFrom: true }],
    settings: { autoPrices: false, expenseBanks: ["sabadell"] },
    expenses: [{ id: "g1", date: "2026-11-10T12:00:00Z", amount: 300, merchant: "Compra sintética", category: "super", ent: "sabadell" }] });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await expect(saldo(page)).toContainText("4.700");
}
const saldo = (page) => page.locator(".viewport").getByText(/4\.700|5\.000/).first();
const cerrado = async (page) => {
  await expect.poll(async () => (await guardado(page)).trAnchor).toBe("2026-12");
  expect((await guardado(page)).accounts[0].value).toBe(4700);
  await expect(page.getByText(/5\.000,00/)).toHaveCount(0);
  await expect(saldo(page)).toContainText("4.700");
};

test("volver a la app el día 1 no sube el saldo, y reiniciarla tampoco lo mueve", async ({ page }) => {
  await abre(page, "2026-11-30T12:00:00+01:00");
  await page.clock.setSystemTime(new Date("2026-12-01T09:00:00+01:00"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.clock.runFor(1000);
  await cerrado(page);
  await page.reload();
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  expect((await guardado(page)).accounts[0].value).toBe(4700);
});

test("la medianoche con la app delante también cierra el mes", async ({ page }) => {
  await abre(page, "2026-11-30T23:59:00+01:00");
  await page.clock.runFor(90_000);
  await cerrado(page);
});
