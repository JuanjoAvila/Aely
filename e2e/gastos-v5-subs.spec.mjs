import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosCifra, gastosEstado, gastosSeccion } from "./fixtures.mjs";

/* GASTOS › SUSCRIPCIONES: lo que decidió antes se respeta en el calendario (23/12/2026). Una dada de baja no se
   espera hasta que vuelve a cobrar, una descartada no sale, y lo que ya es un recibo no se cuenta dos veces. Lo que
   se hace desde las fichas, en gastos-calendario-subs. Reloj de las fixtures: 26/9/2026. */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const base = {
  budget: 1000,
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic", "sabadell"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "diario", spendFrom: true }],
};
const cargo = (id, ymd, amount, merchant, extra = {}) =>
  ({ id, date: ymd + "T12:00:00Z", amount, category: "ocio", merchant, source: "ob", ent: "trade_republic", ...extra });
// Netflix: cuatro meses seguidos en Trade Republic, siempre el 14.
const netflix = ["2026-06-14", "2026-07-14", "2026-08-14", "2026-09-14"].map((d, i) => cargo("nf" + i, d, 12.99, "Netflix"));
// Revista: tres cobros en cinco meses (mayo, julio, septiembre) en Sabadell: no es «cada mes».
const revista = ["2026-05-03", "2026-07-03", "2026-09-03"].map((d, i) => cargo("rv" + i, d, 30, "Revista", { ent: "sabadell" }));
// Apuntada a mano: no se sabe el banco.
const club = ["2026-07-20", "2026-08-20", "2026-09-20"].map((d, i) => cargo("cl" + i, d, 8, "Club", { source: "manual", ent: undefined }));
const todas = netflix.concat(revista, club);

async function abre(page, overrides = {}) {
  await seedLoggedInDashboard(page, { ...base, expenses: todas, ...overrides });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
}
const panel = (page) => gastosRoot(page).locator('[data-gx-secc="subs"]');
const filas = (page) => panel(page).getByTestId("sub-fila");
const fila = (page, nombre) => filas(page).filter({ hasText: nombre });
const ficha = (page) => page.locator('[data-sheet="sub-ficha"]');
const globo = (page) => gastosRoot(page).getByTestId("gastos-subs-globo");

test("dada de baja y vuelve a cobrar: se cuenta en el globito y la ficha lo dice", async ({ page }) => {
  await abre(page, { expenses: netflix, subsBaja: { netflix: Date.parse("2026-08-14T12:00:00Z") } });
  await expect(globo(page)).toHaveText("1");
  await gastosSeccion(page, "subs");
  await fila(page, "Netflix").click();
  await expect(ficha(page)).toContainText("Ha vuelto a cobrar después de darla de baja");
});

test("dada de baja sin cobros nuevos: el mes que viene ya no se espera, y lo pagado sigue", async ({ page }) => {
  await abre(page, { expenses: netflix, subsBaja: { netflix: Date.parse("2026-09-14T12:00:00Z") } });
  await expect(globo(page)).toHaveCount(0);
  await gastosSeccion(page, "subs");
  await expect(fila(page, "Netflix")).toContainText("✓ pagada");
  await panel(page).getByRole("button", { name: "Mes siguiente" }).click();
  await expect(panel(page).getByTestId("sub-lista").locator("h2")).toHaveText("Octubre");
  await expect(filas(page)).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("0,00 €");
});

test("la que descartó con la versión de antes sigue sin salir", async ({ page }) => {
  await abre(page, { subsDismissed: ["club"] });
  await gastosSeccion(page, "subs");
  await expect(filas(page).filter({ hasText: "Netflix" })).toHaveCount(1);
  await expect(fila(page, "Club")).toHaveCount(0);
});

test("atrás cierra la ficha y se queda en Suscripciones", async ({ page }) => {
  await abre(page);
  await gastosSeccion(page, "subs");
  await fila(page, "Netflix").click();
  await expect(ficha(page)).toBeVisible();
  await page.goBack();
  await expect(ficha(page)).toHaveCount(0);
  await expect(gastosRoot(page)).toHaveAttribute("data-secc", "subs");
});

/* Lo que ya es un recibo no sale «por revisar» (11/11/2026): el recibo «Agua» se cobra con el nombre
   del acreedor y su cargo de septiembre ya está enlazado; los meses de antes, sin marca, formaban la
   suscripción igual y «Pasar a Recibos» lo habría duplicado. Ni tarjeta, ni globito, ni cifra. */
test("un cobro que ya es un recibo de Plan no sale en el calendario ni suma en la cifra", async ({ page }) => {
  const aguas = ["2026-06-10", "2026-07-10", "2026-08-10", "2026-09-10"].map((d, i) =>
    cargo("ag" + i, d, 41.2, "HIDRICAS SINTETICAS SA", { ent: "sabadell", category: "hogar", ...(i === 3 ? { reciboId: "agua" } : {}) }));
  await abre(page, {
    accounts: base.accounts.concat([{ id: "sb", ent: "sabadell", name: "Recibos", value: 900, role: "fijos" }]),
    fixed: [{ id: "agua", name: "Agua", amount: 41.2, freq: "mes", day: 8, account: "sabadell" }],
    expenses: netflix.concat(aguas),
  });
  await expect(globo(page)).toHaveCount(0);
  await gastosSeccion(page, "subs");
  await expect(filas(page).locator(".cs-nm")).toHaveText(["Netflix"]);
  // En agosto se pagaron las dos: la cifra es solo la de la suscripción.
  await panel(page).getByRole("button", { name: "Mes anterior" }).click();
  await expect(gastosCifra(page)).toHaveText("12,99 €");
  await expect(gastosEstado(page)).toContainText("pagado en agosto");
  await expect(filas(page)).toHaveCount(1);
});
