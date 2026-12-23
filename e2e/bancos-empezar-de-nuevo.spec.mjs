import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* ANTES DE SALIR AL BANCO (23/12/2026). Si el servidor no contestaba, «ya hay una autorización en marcha»
   no se quitaba hasta recargar: ahora se puede empezar de nuevo, y solo el último intento abre el banco.
   Y CaixaBank en un teléfono avisa antes en una línea: allí el banco puede bloquearlo. */
const en = (d) => new Date(Date.now() + d * 86400000).toISOString();
const enlace = (n) => ({ user_id: "e2e-user", aspsp_name: n, aspsp_country: "ES", status: "active", valid_until: en(4), last_sync: en(-0.1), accounts: [{ uid: n }] });
const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const TABLETA = "Mozilla/5.0 (Linux; Android 15; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

async function abre(page, banco, reloj) {
  if (reloj) await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  await seedLoggedInDashboard(page, {
    __cloudRows: { bank_links: [enlace(banco)] }, hasBankLink: true, bankIssues: [], bankTx: [], obAccounts: [], settings: { autoPrices: false },
    accounts: [{ id: "cx", ent: banco === "Revolut" ? "revolut" : "caixabank", name: "Nómina", value: 900, cur: "EUR", bankUid: banco }],
  });
  await page.addInitScript(() => localStorage.setItem("mc_datos_dueno", JSON.stringify({ "e2e-user": "e2e-user" })));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  // Cada petición se queda esperando hasta que la prueba la suelta; el enlace dice de cuál es.
  await page.evaluate(() => {
    window.__sale = [];
    cloud.bankConnect = () => new Promise((ok) => { const n = window.__sale.length + 1; window.__sale.push(() => ok({ url: "#banco-" + n })); });
  });
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
}
const cta = (page) => page.locator(".v4-bank-issues.soon .v4-bank-issue-cta");
const caja = (page) => page.locator('.askback [role="dialog"]');
const salidas = (page) => page.evaluate(() => window.__sale.length);
const contesta = (page, n) => page.evaluate((n) => window.__sale[n - 1](), n);
const hash = (page) => page.evaluate(() => location.hash);

test.describe("ordenador", () => {
  test.use({ userAgent: PC });

  test("★ el servidor no contesta: «Empezar de nuevo», y solo el último intento abre el banco", async ({ page }) => {
    await abre(page, "CaixaBank", true);
    await cta(page).click();
    await expect.poll(() => salidas(page)).toBe(1);
    // Un doble toque solo avisa.
    await cta(page).click();
    await expect(page.locator(".toast")).toContainText("Ya hay una autorización en marcha");
    await expect(caja(page)).toHaveCount(0);
    await page.clock.fastForward(9000);
    await cta(page).click();
    await expect(caja(page)).toContainText("Ya hay una autorización en marcha");
    // Dejarlo como está no abre otro.
    await caja(page).locator(".btn-ghost").click();
    await expect(caja(page)).toHaveCount(0);
    expect(await salidas(page)).toBe(1);
    await cta(page).click();
    await caja(page).getByRole("button", { name: "Empezar de nuevo" }).click();
    await expect.poll(() => salidas(page)).toBe(2);
    await contesta(page, 1);
    await page.waitForTimeout(300);
    expect(await hash(page)).toBe("");
    await contesta(page, 2);
    await expect.poll(() => hash(page)).toBe("#banco-2");
  });

  test("★ el primero contesta con la pregunta puesta: no se abre otro", async ({ page }) => {
    await abre(page, "CaixaBank", true);
    await cta(page).click();
    await expect.poll(() => salidas(page)).toBe(1);
    await page.clock.fastForward(9000);
    await cta(page).click();
    await expect(caja(page)).toBeVisible();
    await contesta(page, 1);
    await expect.poll(() => hash(page)).toBe("#banco-1");
    await caja(page).getByRole("button", { name: "Empezar de nuevo" }).click();
    await page.waitForTimeout(300);
    expect(await salidas(page)).toBe(1);
  });

  test("★ en Mis bancos los botones no se quedan apagados y también se puede empezar de nuevo", async ({ page }) => {
    await abre(page, "CaixaBank", true);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: "CaixaBank" } })));
    const leer = page.locator(".v4-banks-push .bk-rf");
    // «Renovar permiso» cierra la ficha: el apagado se ve en los botones de la pantalla.
    const renueva = async () => { await page.locator('.v4-banks .bk-row[data-aspsp="CaixaBank"] .bk-nm').click(); await page.locator('.bk-ficha [data-act="bk-renovar"]').click(); };
    await renueva();
    await expect.poll(() => salidas(page)).toBe(1);
    await expect(leer).toBeDisabled();
    await page.clock.fastForward(9000);
    await expect(leer).toBeEnabled();
    await renueva();
    await caja(page).getByRole("button", { name: "Empezar de nuevo" }).click();
    await expect.poll(() => salidas(page)).toBe(2);
  });
});

for (const [aparato, userAgent] of [["un iPhone", IPHONE], ["un Android", undefined]]) test.describe(aparato, () => {
  if (userAgent) test.use({ userAgent });
  test("★ CaixaBank en " + aparato + ": una línea antes, y salirse no pide nada", async ({ page }) => {
    await abre(page, "CaixaBank");
    await cta(page).click();
    await expect(caja(page)).toContainText("Si sale un bloqueo, hazlo desde un ordenador o una tableta.");
    await caja(page).locator(".btn-ghost").click();
    await expect(caja(page)).toHaveCount(0);
    expect(await salidas(page)).toBe(0);
    await cta(page).click();
    await caja(page).getByRole("button", { name: "Continuar" }).click();
    await expect.poll(() => salidas(page)).toBe(1);
  });
  test("otro banco en " + aparato + " sale sin preguntar", async ({ page }) => {
    await abre(page, "Revolut");
    await cta(page).click();
    await expect.poll(() => salidas(page)).toBe(1);
    await expect(caja(page)).toHaveCount(0);
  });
});

for (const [aparato, userAgent] of [["un ordenador", PC], ["un iPad", IPAD], ["una tableta Android", TABLETA]]) test.describe(aparato, () => {
  test.use({ userAgent });
  test("CaixaBank en " + aparato + " sale sin preguntar", async ({ page }) => {
    await abre(page, "CaixaBank");
    await cta(page).click();
    await expect.poll(() => salidas(page)).toBe(1);
    await expect(caja(page)).toHaveCount(0);
  });
});
