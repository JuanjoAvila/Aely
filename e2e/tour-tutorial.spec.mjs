/* LA PRIMERA VEZ EN FUVY: tras la bienvenida, la ardilla ofrece «Conoce Fuvy» y te lleva por la app (tutoriales.js, `estreno`).
 *
 * Con la letra «Normal» (`html.smalltext body{zoom:0.92}`) el foco del recorrido viejo salía descuadrado en su Oppo (4/8): el rect
 * viene en px de pantalla y left/top se leían antes del zoom. Es la letra que deja la bienvenida, así que se mira aquí siempre. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, simulaWebViewAndroid } from "./fixtures.mjs";
import { espera, saltar } from "./helpers/bienvenida.mjs";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 755 }, serviceWorkers: "block", locale: "es-ES" });

const boc = (page) => page.locator(".tt .boc");
const aro = async (page) => { await page.waitForTimeout(1200); const a = await page.locator(".tt .aro").first().boundingBox(); return [a.x + a.width / 2, a.y + a.height / 2]; };
const guardado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")));
const hechos = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_tut_hechos") || "[]"));
async function bienvenida(page) {
  // Quien salta la bienvenida no tiene sesión, y la app pregunta igual por sus bancos: sin esto salía a la nube y el freno de red paraba la prueba.
  await page.route(/supabase\.co\//, (r) => r.fulfill({ json: [], headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } }));
  await simulaWebViewAndroid(page);
  await page.goto("/");
  await espera(page);
  await saltar(page).click();
}
// Dónde tiene que caer la luz en cada paso; el del café va en la hoja de apuntar, que sube sola.
const PASOS = [".tt-mes .v42-net", '.tt [data-p="Mes"] .botnav-fab', ".v4-exp-sheet .v4-cta", null, ".tt-gastos .gx-cats-lista", ".tt-plan .v4-plan-tabs", '.tt [data-p="Cartera"] .v4-card-hero', "button.ardilla"];
async function caeEn(page, sel) {
  await expect(async () => {
    const a = await page.locator(".tt .aro").first().boundingBox(), b = await page.locator(sel).locator("visible=true").first().boundingBox();
    expect(Math.abs(a.x + a.width / 2 - b.x - b.width / 2), sel + ": centro x").toBeLessThan(12);
    expect(Math.abs(a.y + a.height / 2 - b.y - b.height / 2), sel + ": centro y").toBeLessThan(12);
    expect(a.width, sel + ": lo coge entero").toBeGreaterThanOrEqual(b.width - 2);
  }).toPass({ timeout: 10_000 });
}

for (const [lang, locale, vamos, sig, no] of [["es", "es-ES", "Vamos", /^(Siguiente|Listo)$/, "Ahora no"], ["en", "en-GB", "Let's go", /^(Next|Done)$/, "Not now"], ["ca", "ca-ES", "Som-hi", /^(Següent|Fet|Llest)$/, "Ara no"]]) test.describe(lang, () => {
  test.use({ locale });
  test("la primera vez, entera: de la bienvenida al paseo sin cortes, la luz cae en su sitio y solo queda que lo has visto", async ({ page }) => {
    test.setTimeout(120_000);
    await bienvenida(page);
    await expect(boc(page).getByRole("button", { name: vamos })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator(".tour-wrap, .settings-push.open, .wn-panel")).toHaveCount(0);
    const antes = await guardado(page);
    expect(antes.tourSeen).toBe(false);
    await page.waitForTimeout(1200);
    await boc(page).getByRole("button", { name: vamos }).click();
    for (const sel of PASOS) {
      if (sel) await caeEn(page, sel);
      await page.waitForTimeout(1200);
      await boc(page).getByRole("button", { name: sig }).click();
    }
    await expect(boc(page).getByRole("button", { name: no })).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => hechos(page)).toEqual(["conoce"]);
    await page.waitForTimeout(1200);
    await boc(page).getByRole("button", { name: no }).click();
    await expect(page.locator(".tt")).toHaveCount(0, { timeout: 10_000 });
    await expect(page.locator(".settings-push.open")).toHaveCount(0);
    await expect(page.locator('.botnav-tab[data-tour="inicio"]')).toHaveClass(/active/);
    await expect.poll(async () => (await guardado(page)).tourSeen).toBe(true);
    const sin = (s) => { for (const k of ["tourSeen", "_savedAt", "lastSync", "lastBackup", "_stateSync", "_goalSync", "_planSync"]) delete s[k]; return s; };
    expect(sin(await guardado(page)), "el café de prueba no se guarda").toEqual(sin(antes));
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]"))).toEqual([]);
    await page.reload();
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(3000);
    await expect(page.locator(".tt"), "una vez y ya").toHaveCount(0);
  });
});

test("«Ahora no» y «Saltar»: dice dónde está, no cuenta como hecho y no vuelve a salir", async ({ page }) => {
  await bienvenida(page);
  await expect(boc(page).getByRole("button", { name: "Ahora no" })).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1200);
  await boc(page).getByRole("button", { name: "Ahora no" }).click();
  await expect(page.locator(".toast")).toContainText("Tutoriales");
  await expect(page.locator(".tt")).toHaveCount(0, { timeout: 10_000 });
  await expect.poll(async () => (await guardado(page)).tourSeen).toBe(true);
  expect(await hechos(page)).toEqual([]);
  // Con otra cuenta a cero y a mitad del paseo, lo mismo.
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3")); s.tourSeen = false; localStorage.setItem("micartera_v3", JSON.stringify(s)); });
  await page.reload();
  await expect(boc(page).getByRole("button", { name: "Vamos" })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1200);
  await boc(page).getByRole("button", { name: "Vamos" }).click();
  await page.mouse.click(...await aro(page));
  await boc(page).getByRole("button", { name: "Saltar" }).click();
  await expect(page.locator(".tt")).toHaveCount(0, { timeout: 10_000 });
  await expect.poll(async () => (await guardado(page)).tourSeen).toBe(true);
  expect(await hechos(page)).toEqual([]);
});

test("al final, «Enséñamelo» sigue con el banco y de ahí se vuelve a Inicio, no a Ajustes", async ({ page }) => {
  test.setTimeout(90_000);
  await bienvenida(page);
  await expect(boc(page).getByRole("button", { name: "Vamos" })).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1200);
  await boc(page).getByRole("button", { name: "Vamos" }).click();
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(1500); await boc(page).getByRole("button", { name: /^(Siguiente|Listo)$/ }).click(); }
  await page.waitForTimeout(1500);
  await boc(page).getByRole("button", { name: "Enséñamelo" }).click();
  await expect(boc(page)).toContainText("entra con tu cuenta", { timeout: 10_000 });
  await page.waitForTimeout(1200);
  await page.locator(".tt.guia .sal").click();
  await expect(page.locator('.tt [data-tu="conoce"] .hec')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => history.back());
  await page.waitForTimeout(600);
  if (await page.locator(".tt").count()) await page.evaluate(() => history.back()); // la hoja del banco, si se ha quedado puesta
  await expect(page.locator(".tt")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator(".settings-push.open")).toHaveCount(0);
  await expect(page.locator('.botnav-tab[data-tour="inicio"]')).toHaveClass(/active/);
});

test("la tarjeta fija de gestos y «Ver el tutorial» ya no existen en Ajustes", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator(".v4-avatar:visible").first().click();
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  const ajustes = page.locator(".settings-push.open");
  await ajustes.locator("input").first().fill("tutorial");
  await expect(ajustes.getByText("Tutoriales", { exact: true })).toBeVisible();
  await expect(ajustes.getByText("Ver el tutorial")).toHaveCount(0);
  await expect(ajustes.locator(".coach-card, .coach-pill")).toHaveCount(0);
});
