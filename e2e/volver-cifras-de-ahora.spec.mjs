import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, esperaNubeQuieta } from "./fixtures.mjs";

/* VOLVER A LA APP CON LA NUBE IGUAL DA LAS CIFRAS DE AHORA (23/12/2026).
   Quien refresca al volver los `useMemo` que leen la hora sin tenerla en sus deps es la lectura de la nube.
   Baja cuando la revisión es otra.
   La primera tras abrir conserva los objetos iguales (`goalSyncKeepEqual`); si lo hicieran todas, se seguiría
   viendo el ciclo de antes. Lo esperado no son cifras a mano: es la propia app recién abierta a esa hora. */
const gasto = (id, date, amount, category, merchant) => ({ id, date, amount, category, merchant, ent: "sabadell", source: "manual" });
const estado = (expenses) => ({
  __seedOnce: true, budget: 900, lastBackup: Date.now(),
  accounts: [{ id: "diaria", ent: "sabadell", name: "Diaria", role: "diario", spendFrom: true, value: 5000 }],
  goals: [{ id: "viaje", name: "Viaje sintético", target: 1200, saved: 300, monthly: 100, date: "2027-08" }],
  expenses,
  settings: { lang: "es", autoPrices: false, theme: "green", expenseBanks: ["sabadell"], budgetCycle: true, reservaRules: [{ id: "r1", goalId: "viaje", kind: "eur", value: 100 }] },
});
const CASOS = [
  // El ciclo mira 45 días atrás a la hora exacta: cambia a mediodía, sin cambiar el día.
  { caso: "la nómina de hace 45 días caduca a su hora", zona: "Europe/Madrid", ini: "2026-12-04T08:00:00Z", horas: "05:00:00",
    filas: [gasto("n", "2026-10-20T12:00:00", -1800, "nomina", "Nómina sintética"), gasto("a", "2026-10-25T12:00:00", 120, "super", "Tienda A"), gasto("b", "2026-12-02T12:00:00", 45, "ocio", "Cine A")] },
  // En Canarias el ciclo empieza con la medianoche del móvil, una hora después que el día de Madrid.
  { caso: "medianoche de Canarias, con Madrid ya en ese día", zona: "Atlantic/Canary", ini: "2026-12-10T23:20:00Z", horas: "01:00:00",
    filas: [gasto("n1", "2026-11-11T12:00:00", -1800, "nomina", "Nómina sintética"), gasto("n2", "2026-12-11T12:00:00", -1800, "nomina", "Nómina sintética"), gasto("a", "2026-11-25T12:00:00", 120, "super", "Tienda A"), gasto("b", "2026-12-02T12:00:00", 45, "ocio", "Cine A")] },
];
async function visible(page, si) {
  await page.evaluate((v) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (v ? "visible" : "hidden") });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => !v });
    document.dispatchEvent(new Event("visibilitychange"));
  }, si);
}
const abre = async (page) => { await page.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(page); };
async function ve(page, sitio) {
  const [id, seg] = sitio.split("-");
  await page.locator('.botnav-tab[data-tour="' + id + '"]').click();
  if (seg) await page.locator('.v4-seg-btn[data-seg="' + seg + '"]').click();
  await page.waitForTimeout(1500);   // las cifras suben contando
}
const textos = (page) => page.evaluate(() => {
  const w = document.createTreeWalker(document.querySelector(".page-scroll-host"), NodeFilter.SHOW_TEXT), r = [];
  while (w.nextNode()) { const x = w.currentNode.nodeValue.trim(); if (x) r.push(x); }
  return r;
});
for (const { caso, zona, ini, horas, filas } of CASOS) test.describe(caso, () => {
  test.use({ timezoneId: zona });
  // Se vuelve a la pantalla en la que se estaba: cambiar de pestaña ya rehace alguno de esos cálculos.
  for (const sitio of ["inicio", "gastos", "plan-metas"]) test("volver a " + sitio, async ({ page }) => {
    await page.clock.install({ time: new Date(ini) });
    await seedLoggedInDashboard(page, estado(filas));
    await page.goto("/"); await abre(page); await esperaNubeQuieta(page);
    await ve(page, sitio);
    await visible(page, false);
    // Otra revisión con lo mismo dentro: sin ella el sondeo no baja nada (`estadoSondeoCambio`) y no hay lectura que mirar.
    await page.evaluate(() => { window.__e2eCloudRows.app_state[0].updated_at = "2026-12-31T00:00:00.000Z"; });
    await page.clock.fastForward(horas);
    await visible(page, true);
    await page.waitForTimeout(3000);
    const vuelta = await textos(page);
    await page.reload(); await abre(page); await page.waitForTimeout(2500); await ve(page, sitio);
    const nueva = await textos(page);
    expect(vuelta).toEqual(nueva);
  });
});
