import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* EL PERMISO DEL BANCO CADUCA PRONTO (2/12/2026). A Trade Republic le quedaban 4 días y solo lo
   decía Mis bancos. Cartera lo avisa en su tarjeta de bancos, en tono de aviso y con «Renovar»;
   un banco al que le queda margen no sale, y Inicio sigue sin decir nada. */
const en = (d) => new Date(Date.now() + d * 86400000).toISOString();
const LINKS = [
  { aspsp_name: "Trade Republic", aspsp_country: "DE", status: "active", valid_until: en(4), last_sync: en(-0.1), accounts: [{ uid: "tr-1", iban: "DE01" }] },
  { aspsp_name: "Banco de Sabadell", aspsp_country: "ES", status: "active", valid_until: en(40), last_sync: en(-0.1), accounts: [{ uid: "sb-1", iban: "ES08" }] },
];

test("Cartera avisa del banco cuyo permiso caduca en 4 días, y solo de ese", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedLoggedInDashboard(page, {
    __cloudRows: { bank_links: LINKS }, hasBankLink: true, obAccounts: [], bankIssues: [],
    accounts: [
      { id: "tr", ent: "trade_republic", name: "Efectivo", value: 500, cur: "EUR", bankIban: "DE01", bankUid: "tr-1" },
      { id: "sb", ent: "sabadell", name: "Nómina", value: 900, cur: "EUR", bankIban: "ES08", bankUid: "sb-1" },
    ],
    settings: { autoPrices: false },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  // Inicio es la referencia: el aviso no se cuela allí.
  await expect(page.getByTestId("inicio-aviso-banco")).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const aviso = page.locator(".v4-bank-issues.soon");
  await expect(aviso).toHaveCount(1, { timeout: 10_000 });
  const filas = aviso.locator(".v4-bank-issue");
  await expect(filas).toHaveCount(1);
  await expect(filas.first()).toContainText("Trade Republic · caduca en 4 días");
  await expect(filas.first().locator(".v4-bank-issue-cta")).toHaveText("Renovar");
  await expect(aviso).not.toContainText("Sabadell");
  if (process.env.MC_SHOT) { await page.waitForTimeout(600); await page.screenshot({ path: process.env.MC_SHOT }); }
});
