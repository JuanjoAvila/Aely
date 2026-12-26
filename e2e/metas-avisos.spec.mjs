import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, padTeclea, ponCelda, esperaNubeQuieta } from "./fixtures.mjs";

/* LO QUE SE DICE CUANDO DOS MÓVILES TOCAN LA MISMA META (24/12/2026). La cuenta la vigilan goals-avisos y goals-tabla; aquí, que se
   vea: el aviso que al tocarlo abre la meta, y la copia de un aporte perdido, que se suma una vez o se quita, también tras recargar.
   El otro móvil es la fila de la nube cambiada antes de que este suba, con la misma función que usa la app. Cifras inventadas. */
test.use({ viewport: { width: 360, height: 800 } });
const estado = { __seedOnce: true, __cloudPersist: true, __cloudRows: { app_state: [] }, bankTx: [], flows: [], oneoffs: [], debts: [], fixed: [], investments: [], expenses: [], budget: 1000,
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2000, role: "diario", spendFrom: true }],
  settings: { autoPrices: false, theme: "green", lang: "es", reservaRules: [{ id: "rx", goalId: "v", kind: "fixed", value: 50, name: "Reserva" }] }, reservaLog: [],
  goals: [{ id: "v", name: "Viaje inventado", emoji: "🎯", target: 600, saved: 100, deadline: null, monthly: null, createdAt: "2026-06-01T10:00:00.000Z", done: false, doneAt: null }] };
const ficha = (page) => page.getByTestId("plan-meta-ficha");
const copia = (page) => ficha(page).getByTestId("meta-copia");
const aviso = (page) => page.locator(".toast.toast-toca");
const aqui = (page) => page.evaluate(() => loadState().goals.find((g) => g.id === "v").saved);
const choque = (page) => page.locator(".toast.toast-toca", { hasText: "Cambiaste metas o reservas en dos móviles a la vez" });
// Lo que la fila dice a un móvil al día, y lo que ve uno sin actualizar: los campos de siempre, sin lo que viaja en `apartado`.
const nube = (page) => page.evaluate(() => goalNubeLee(window.__e2eCloudRows.app_state[0].data).data.goals.find((g) => g.id === "v").saved);
const nubeCruda = (page) => page.evaluate(() => window.__e2eCloudRows.app_state[0].data.goals.find((g) => g.id === "v").saved);

async function arranca(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
async function abre(page) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort()));
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await arranca(page);
  await expect.poll(() => page.evaluate(() => (window.__e2eCloudRows.app_state || []).length), { timeout: 20_000 }).toBe(1);
  await esperaNubeQuieta(page);
}
async function abreFicha(page) {
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="metas"]').click();
  await page.locator('[data-goal-id="v"]').first().click();
  await expect(ficha(page)).toBeVisible();
}
// Lo que hace el otro móvil, ya subido: este aún no lo ha leído. Con `toca`, además se pulsa «Aportar» aquí. «dos» son dos escrituras
// suyas de las que solo se ve la segunda; «esconde» deja la app de aquí en segundo plano antes de que lea nada.
const otroMovil = (page, que, toca, esconde) => page.evaluate(([que, toca, esconde]) => {
  const f = window.__e2eCloudRows.app_state[0], d = JSON.parse(JSON.stringify(f.data)), ahora = Date.now() + 1000, i = d.goals.findIndex((g) => g.id === "v");
  if (que === "aporta" || que === "dos") {
    d.goals[i] = goalSuma(d, d.goals[i], 50, "otro-movil");
    if (que === "dos") d.goals[i].marca.de = "otro-movil-antes";
  } else { d.reservaLog = (d.reservaLog || []).concat([{ id: "e1", ruleId: "rx", goalId: "v", name: "Reserva", amount: 50, aportado: 50, date: new Date(ahora).toISOString(), incomeKey: "e1" }]); d.goals[i].saved += 50; }
  d._savedAt = ahora; window.__e2eCloudRows.app_state[0] = Object.assign({}, f, { data: d, updated_at: new Date(ahora).toISOString() }); window.__e2ePersistCloud();
  if (toca) document.querySelector(".v4-apuntar-amt").closest(".v4-sheet").querySelector(".v4-cta").click();
  if (esconde) Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
}, [que, !!toca, !!esconde]);
// Los dos suman 50 a la vez: queda lo del otro y lo de aquí espera en la ficha.
async function aportaALaVez(page, que, esconde) {
  await abre(page); await abreFicha(page);
  await ficha(page).locator('[data-act="ficha-aportar"]').click();
  const hoja = page.locator(".v4-sheet").filter({ has: page.locator(".v4-apuntar-amt") });
  await padTeclea(hoja, "50");
  // Lo del otro y el toque de aquí, en la misma tarea: si la app llega a leer en medio (le basta una subida suya que choque), son dos aportes seguidos y no se pierde ninguno.
  await otroMovil(page, que, true, esconde);
}
async function pierdeUnAporte(page) {
  await aportaALaVez(page, "aporta");
  await expect(choque(page)).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => aqui(page)).toBe(150);
  // «Aportar» cierra la ficha antes de abrir su hoja: la copia se busca volviendo a entrar.
  await abreFicha(page);
}

test("el total puesto aquí y una reserva del otro móvil: el aviso lo cuenta y al tocarlo abre la meta", async ({ page }) => {
  await abre(page); await abreFicha(page);
  await ficha(page).locator('[data-act="ficha-editar"]').click();
  const hoja = page.getByTestId("goal-add-form");
  await ponCelda(hoja, "data-goal-field", "saved", "200");
  await otroMovil(page, "reserva");
  await hoja.locator('[data-act="hoja-guardar"]').click();
  await expect(aviso(page)).toHaveText("Pusiste 200 € y entraron 50 € de reservas: hay 250 €", { timeout: 20_000 });
  // Desde otra pestaña, para ver que lleva a la meta y no solo que ya se estaba en ella.
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  await aviso(page).click();
  await expect(ficha(page)).toBeVisible();
  await expect(ficha(page).getByTestId("goal-saved")).toContainText("250");
  await expect(copia(page)).toHaveCount(0);
  await esperaNubeQuieta(page); expect(await nube(page)).toBe(250); expect(await nubeCruda(page)).toBe(150);
  // Ya visto: al recargar no vuelve a salir.
  await page.reload(); await arranca(page); await page.waitForTimeout(3000);
  await expect(aviso(page)).toHaveCount(0);
});

test("un aporte perdido: se ofrece en la ficha, sigue tras recargar y se suma una sola vez", async ({ page }) => {
  await pierdeUnAporte(page);
  await expect(copia(page)).toContainText("Aportaste 50,00 €");
  await esperaNubeQuieta(page); await page.reload(); await arranca(page); await abreFicha(page);
  await expect(copia(page)).toHaveCount(1);
  // Dos toques en el mismo instante, como un dedo que rebota.
  await copia(page).locator('[data-act="copia-sumar"]').evaluate((b) => { b.click(); b.click(); });
  await expect(copia(page)).toHaveCount(0);
  await expect.poll(() => aqui(page)).toBe(200);
  await esperaNubeQuieta(page); expect(await nube(page)).toBe(200);
  await page.reload(); await arranca(page); await abreFicha(page);
  await expect(copia(page)).toHaveCount(0); expect(await aqui(page)).toBe(200);
});

test("un aporte perdido que no se quiere sumar: se quita, no toca la cifra y no vuelve al recargar", async ({ page }) => {
  await pierdeUnAporte(page);
  await copia(page).locator('[data-act="copia-quitar"]').click();
  await expect(copia(page)).toHaveCount(0);
  await esperaNubeQuieta(page); expect(await nube(page)).toBe(150);
  await page.reload(); await arranca(page); await abreFicha(page);
  await expect(copia(page)).toHaveCount(0); expect(await aqui(page)).toBe(150);
});

test("el otro móvil escribió dos veces: la copia dice cuánto se aportó aquí y no ofrece sumarlo", async ({ page }) => {
  await aportaALaVez(page, "dos");
  await expect(aviso(page)).toHaveText("El total se cambió después en otro móvil: revísalo.", { timeout: 20_000 });
  await expect.poll(() => aqui(page)).toBe(150);
  await esperaNubeQuieta(page); await page.reload(); await arranca(page); await abreFicha(page);
  await expect(copia(page)).toContainText("Aportaste 50,00 € y otro móvil la cambió después");
  await expect(copia(page).locator('[data-act="copia-sumar"]')).toHaveCount(0);
  await copia(page).locator('[data-act="copia-quitar"]').click();
  await expect(copia(page)).toHaveCount(0); expect(await aqui(page)).toBe(150);
});

test("el choque llega con la app en segundo plano: el aviso sale al volver, una sola vez", async ({ page }) => {
  await aportaALaVez(page, "aporta", true);
  await expect.poll(() => aqui(page), { timeout: 20_000 }).toBe(150);
  await page.waitForTimeout(5000); await expect(choque(page)).toHaveCount(0);
  await page.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange")); });
  await expect(choque(page)).toBeVisible({ timeout: 10_000 });
  await expect(choque(page)).toHaveCount(0, { timeout: 15_000 });
  await page.reload(); await arranca(page); await page.waitForTimeout(3000);
  await expect(choque(page)).toHaveCount(0);
});
