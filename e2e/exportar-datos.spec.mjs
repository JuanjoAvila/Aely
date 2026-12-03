import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW } from "./fixtures.mjs";

async function abrirAjustes(page) {
  await seedLoggedInDashboard(page, {
    budget: 500,
    expenses: [{
      id: "e2e-export-exp",
      date: new Date(FIXTURE_NOW).toISOString(),
      amount: 19.99,
      merchant: "Sembrado export",
      category: "otros",
      source: "manual",
    }],
    settings: { autoPrices: false, theme: "green" },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.locator("#mc-load").waitFor({ state: "detached" });
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
}

test("Ajustes → Descargar mis datos genera un JSON con los gastos sembrados", async ({ page }) => {
  await abrirAjustes(page);
  const block = page.locator(".set-sub").filter({ hasText: "Genera un fichero JSON" });
  await block.locator("button.set-row").first().click();
  await block.locator("button.set-row").nth(1).click();
  const sheet = page.locator(".askback .tabsheet");
  await expect(sheet).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    sheet.locator(".ask-btns .btn-primary").click(),
  ]);

  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  const data = JSON.parse(text);

  expect(data.schema).toBe(1);
  expect(data.state.expenses.some((e) => e.merchant === "Sembrado export")).toBe(true);
  expect(JSON.stringify(data)).not.toMatch(/refreshToken|accessToken|password/i);
});