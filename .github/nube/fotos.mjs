import { test, expect } from "@playwright/test";
import path from "node:path";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "./fixtures.mjs";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { UNO, raiz, pestana, idDe, recarga, cierraAvisos, alta, cierraDesdeFuera } from "./helpers/sesion.mjs";
const HOY = "2026-10-14", YM = 2026 * 12 + 9;
const PC = { isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 }, serviceWorkers: "block", locale: "es-ES",
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" };
const MOVIL = { isMobile: true, hasTouch: true, deviceScaleFactor: 2, viewport: { width: 360, height: 780 }, serviceWorkers: "block", locale: "es-ES" };
const nombres = ["Supermercado", "Gasolinera", "Farmacia", "Restaurante", "Librería"];
const deuda = (id, name, monthly, day) => ({ id, ent: "familia", name, value: 3000, original: 5000, monthly, amort: monthly, months: 24, day, asOf: YM - 1, account: "sabadell" });
function datos(theme) {
  const b = estadoHeredado(HOY); b.expenses.forEach((e, i) => { if (e.merchant === "Movimiento sintético") e.merchant = nombres[i % 5]; });
  return { ...b, __seedOnce: true, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })), settings: { lang: "es", autoPrices: false, theme }, __cloudRows: { profiles: [{ is_admin: true }] },
    fixed: [18, 20, 22, 25, 28].map((day, i) => ({ id: "r" + i, name: "Recibo " + (i + 1), amount: 20 + i * 7, day, freq: "mes", account: "sabadell" })),
    debts: [deuda("d1", "Préstamo inventado", 120, 26), deuda("d2", "Financiación inventada", 50, 27)],
    goals: [{ id: "g1", name: "Viaje", target: 1500, saved: 400, icon: "✈️" }] };
}
const CASOS = [["01", "dato"], ["02", "sabido"], ["03", "ayuda"], ["04", "apuntada"], ["05", "no"], ["06", "banco"], ["07", "borrar"], ["08", "fuera"]];
const TXT = ["No me sale un cargo", "El importe baila", "¿Cómo separo un gasto?", "Quiero exportar a hoja", "Otra idea", "No conecta", "Quiero irme", "Otra cosa"];
async function abre(page, theme) {
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await page.route("**/avisos-resueltos.json", (r) => r.fulfill({ json: CASOS.map(([n, e]) => ({ id: "av-" + n, e })) }));
  await seedLoggedInDashboard(page, datos(theme));
  await page.addInitScript(([casos, txt]) => { localStorage._mcChannel = "beta"; localStorage._mcAdminProfile = JSON.stringify({ uid: "e2e-user", isAdmin: true });
    casos.forEach(([n], i) => localStorage.setItem("micartera_aviso:e2e-user:av-" + n, JSON.stringify({ id: "av-" + n, tipo: "otra", texto: txt[i], at: new Date(Date.UTC(2026, 9, 12 - i)).toISOString(), ver: "3.0.0", ok: true }))); }, [CASOS, TXT]);
  await page.goto("/"); await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page); await expect(page.locator(".botnav")).toBeVisible(); await page.waitForTimeout(1500);
}
for (const [et, ctx] of [["pc-1440", PC], ["movil-360", MOVIL]]) for (const theme of ["green", "light"]) test.describe(et + " " + theme, () => {
  test.use(ctx); test.describe.configure({ timeout: 120_000 });
  const foto = (page, n) => page.screenshot({ path: path.join(process.env.FOTOS, [et, theme === "light" ? "claro" : "oscuro", n].join("-") + ".png"), animations: "disabled" });
  test("pestañas, ajustes, avisos y hoja", async ({ page }) => {
    await abre(page, theme);
    for (const t of ["inicio", "gastos", "plan", "cartera"]) { await page.locator('.botnav [data-tour="' + t + '"]').click(); await page.waitForTimeout(1200); await foto(page, "1-" + t); }
    await page.locator('.botnav [data-tour="plan"]').click(); await page.waitForTimeout(900);
    await page.getByTestId("plan-reparto-chip").click(); const hoja = page.getByTestId("plan-reparto-hoja"); await expect(hoja).toBeVisible(); await page.waitForTimeout(1200);
    console.log(et, theme, "REC", await hoja.locator('.cas-row[data-k="rec"] .cas-sub').innerText(), "| DEU", await hoja.locator('.cas-row[data-k="deu"] .cas-sub').innerText());
    await foto(page, "2-hoja-sueldo");
    await expect(hoja.locator('.cas-row[data-k="rec"] .cas-sub')).toHaveText("5 recibos"); await expect(hoja.locator('.cas-row[data-k="deu"] .cas-sub')).toHaveText("2 deudas");
    await page.goBack(); await page.waitForTimeout(1200);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings"))); await expect(page.locator(".settings-push.open .set-card").first()).toBeVisible(); await page.waitForTimeout(1200); await foto(page, "3-ajustes");
    await page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" }).click(); await expect(page.getByTestId("avisos")).toBeVisible(); await expect(page.getByTestId("aviso-fila")).toHaveCount(8); await page.waitForTimeout(1200);
    await page.getByTestId("aviso-fila").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await foto(page, "4-tus-avisos-a");
    await page.getByTestId("aviso-fila").last().scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await foto(page, "4-tus-avisos-b");
  });
  if (theme === "green") test("sesión cerrada", async ({ page, context }) => {
    const nube = await nubeFalsa(context); await alta(page, UNO);
    nube.tablas.bank_links = [{ id: "b1", user_id: idDe(nube, UNO), aspsp_name: "CaixaBank", aspsp_country: "ES", iban: "ES22", status: "active", valid_until: new Date(Date.now() + 60 * 864e5).toISOString(), last_sync: new Date(Date.now() - 864e4).toISOString(), accounts: [{ uid: "a2" }] }];
    await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1); await recarga(page); await cierraAvisos(page); await pestana(page, "inicio");
    await cierraDesdeFuera(page, nube, false); await expect(raiz(page).getByTestId("inicio-sesion-cerrada")).toBeVisible(); await page.waitForTimeout(900); await foto(page, "5-sesion-cerrada-inicio");
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } }))); await expect(page.locator(".v4-banks-push")).toHaveClass(/open/); await page.waitForTimeout(1200); await foto(page, "5-sesion-cerrada-bancos");
  });
});
