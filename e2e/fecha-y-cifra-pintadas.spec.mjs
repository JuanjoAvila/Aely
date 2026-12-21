import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";
import { backupCloud, backupDay, stored, client, openBackups } from "./ops02-backup-cloud.mjs";

/* Dos fallos que solo se veían en la captura (ficha de Play, 13/12/2026): la fecha de Apuntar salía
   «Dv., 18 De Set.» y «Pregúntame» decía 290 € con 289,80 € en Inicio. El texto del DOM estaba bien en
   el primero: la mayúscula la ponía el CSS, así que aquí se mira lo PINTADO (`innerText`). */
const AHORA = Date.parse("2026-09-18T10:30:00Z");
const ajustes = (lang) => ({ autoPrices: false, theme: "green", lang, currency: "EUR", simpleMode: false, expenseBanks: ["sabadell"] });
// La referencia es lo que escribe el propio navegador, con mayúscula solo en la primera letra.
const fechaDe = (page, dia, opc) => page.evaluate(([dia, opc]) => {
  const s = new Date(dia + "T12:00:00").toLocaleDateString(loc(), opc);
  return s.charAt(0).toUpperCase() + s.slice(1);
}, [dia, opc]);

async function abre(page, lang) {
  await installFixtureClock(page, AHORA);
  await seedLoggedInDashboard(page, {
    settings: ajustes(lang), budget: 600,
    expenses: [{ id: "g1", date: "2026-09-10T09:00:00.000Z", amount: 310.2, category: "super", merchant: "Mercado de prueba", ent: "sabadell", source: "manual" }],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible();
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}

for (const [lang, pregunta, resto] of [
  ["es", "¿Cuánto me queda este mes?", "289,80 €"],
  ["en", "How much do I have left this month?", "289.80 €"],
  ["ca", "Quant em queda aquest mes?", "289,80 €"],
]) {
  test("Apuntar pinta la fecha con una sola mayúscula · " + lang, async ({ page }) => {
    await abre(page, lang);
    await page.locator(".botnav-fab").click();
    const fecha = page.locator(".v4-sheet .v4-ficha-date");
    await expect(fecha).toBeVisible();
    expect(await fecha.innerText()).toBe(await fechaDe(page, "2026-09-18", { weekday: "short", day: "numeric", month: "short" }));
  });

  test("las copias por día pintan la fecha con una sola mayúscula · " + lang, async ({ page }) => {
    const server = backupCloud();
    await client(page, server, { settings: ajustes(lang) });
    server.db.state_backups = [{ user_id: "e2e-user", day: backupDay, data: await stored(page) }];
    await openBackups(page);
    const fila = page.getByRole("button", { name: await page.evaluate(() => t("bk_view")), exact: true }).locator("xpath=preceding-sibling::div");
    expect(await fila.innerText()).toBe(await fechaDe(page, backupDay, { weekday: "short", day: "2-digit", month: "short" }));
  });

  test("Pregúntame dice la misma cifra que Inicio · " + lang, async ({ page }) => {
    await abre(page, lang);
    await expect(page.locator(".page-scroll-host, body").first()).toContainText(resto);
    await page.locator(".aely-help-entry-mini").first().click();
    const hoja = page.getByRole("dialog");
    await hoja.locator("input,textarea").first().fill(pregunta);
    await hoja.locator(".aely-help-send").click();
    const dicho = await hoja.getByRole("status").innerText();
    expect(dicho).toContain(resto);
    // El presupuesto es redondo y va sin céntimos, como en Inicio.
    expect(dicho).toContain("600 €");
  });
}

// Un total que no es un número salía como «2 recibos por 0 €»: un cero que nadie ha calculado.
for (const [lang, pregunta, dice] of [
  ["es", "¿Qué recibos me faltan?", "Recibos pendientes este mes: 2. Total: —, porque hay un importe que no puedo leer."],
  ["en", "What bills are left this month?", "Pending bills this month: 2. Total: —, because there is an amount I cannot read."],
  ["ca", "Quins rebuts em falten?", "Rebuts pendents aquest mes: 2. Total: —, perquè hi ha un import que no puc llegir."],
]) {
  test("Pregúntame dice «—» y por qué si el total de recibos no es un número · " + lang, async ({ page }) => {
    await abre(page, lang);
    await page.evaluate(() => { window.pendingBillsSummary = () => ({ count: 2, total: NaN }); });
    await page.locator(".aely-help-entry-mini").first().click();
    const hoja = page.getByRole("dialog");
    await hoja.locator("input,textarea").first().fill(pregunta);
    await hoja.locator(".aely-help-send").click();
    const dicho = await hoja.getByRole("status").innerText();
    expect(dicho).toContain(dice);
    expect(dicho).not.toContain("0 €");
  });
}

// Lo que queda del presupuesto, si no es un número, salía como «Te quedan NaN €».
for (const [lang, pregunta, dice] of [
  ["es", "¿Cuánto me queda este mes?", "Presupuesto que te queda: —, porque hay un importe que no puedo leer."],
  ["en", "How much do I have left this month?", "Budget left: —, because there is an amount I cannot read."],
  ["ca", "Quant em queda aquest mes?", "Pressupost que et queda: —, perquè hi ha un import que no puc llegir."],
]) {
  test("Pregúntame dice «—» y por qué si lo que queda no es un número · " + lang, async ({ page }) => {
    await abre(page, lang);
    await page.evaluate(() => {
      const real = window.dashboardBudgetStats;
      window.dashboardBudgetStats = (...a) => ({ ...real(...a), remaining: NaN });
    });
    await page.locator(".aely-help-entry-mini").first().click();
    const hoja = page.getByRole("dialog");
    await hoja.locator("input,textarea").first().fill(pregunta);
    await hoja.locator(".aely-help-send").click();
    const dicho = await hoja.getByRole("status").innerText();
    expect(dicho).toContain(dice);
    expect(dicho).not.toContain("NaN");
  });
}
