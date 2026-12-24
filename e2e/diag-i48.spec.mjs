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
// El del choque lo cuenta un toast corriente: solo el de «entraron reservas» lleva a la meta al tocarlo.
const choque = (page) => page.locator(".toast", { hasText: "Cambiaste metas o reservas en dos móviles a la vez" });
const nube = (page) => page.evaluate(() => window.__e2eCloudRows.app_state[0].data.goals.find((g) => g.id === "v").saved);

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
// Lo que hace el otro móvil, ya subido: este aún no lo ha leído. Con `toca`, además se pulsa «Aportar» aquí.
const otroMovil = (page, que, toca) => page.evaluate(([que, toca]) => {
  const f = window.__e2eCloudRows.app_state[0], d = JSON.parse(JSON.stringify(f.data)), ahora = Date.now() + 1000, i = d.goals.findIndex((g) => g.id === "v");
  if (que === "aporta") d.goals[i] = goalSuma(d, d.goals[i], 50, "otro-movil");
  else { d.reservaLog = (d.reservaLog || []).concat([{ id: "e1", ruleId: "rx", goalId: "v", name: "Reserva", amount: 50, aportado: 50, date: new Date(ahora).toISOString(), incomeKey: "e1" }]); d.goals[i].saved += 50; }
  d._savedAt = ahora; window.__e2eCloudRows.app_state[0] = Object.assign({}, f, { data: d, updated_at: new Date(ahora).toISOString() }); window.__e2ePersistCloud();
  if (toca) document.querySelector(".v4-apuntar-amt").closest(".v4-sheet").querySelector(".v4-cta").click();
}, [que, !!toca]);
// Los dos suman 50 a la vez: queda lo del otro y lo de aquí espera en la ficha.
async function pierdeUnAporte(page) {
  await abre(page); await abreFicha(page);
  await ficha(page).locator('[data-act="ficha-aportar"]').click();
  const hoja = page.locator(".v4-sheet").filter({ has: page.locator(".v4-apuntar-amt") });
  await padTeclea(hoja, "50");
  // Lo del otro y el toque de aquí, en la misma tarea: si la app llega a leer en medio, son dos aportes seguidos y no se pierde ninguno.
  await otroMovil(page, "aporta", true);
  await expect(choque(page)).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => aqui(page)).toBe(150);
}

test("diag", async ({ page }) => {
  await abre(page); await abreFicha(page);
  await page.evaluate(() => { window.__q = []; });
  await otroMovil(page, "aporta");
  await page.evaluate(() => {
    const r = window.__e2eCloudRows.app_state[0]; let d = r.data; const t0 = performance.now(); window.__t0 = t0;
    const en = () => Math.round(performance.now() - t0);
    Object.defineProperty(r, "data", { enumerable: true, configurable: true, get() { const st = new Error().stack.split("\n").slice(2, 16).map((x) => x.trim().slice(0, 80)); if (!/ersist/.test(st.join())) window.__q.push([en(), "LEE " + d.goals[0].saved, st]); return d; }, set(v) { window.__q.push([en(), "ESCRIBE " + v.goals[0].saved]); d = v; } });
    let u = ""; setInterval(() => { const g = loadState().goals[0], s = g.saved + " " + JSON.stringify(g.marca || 0) + " toast=" + ((document.querySelector(".toast") || {}).textContent || ""); if (s !== u) { u = s; window.__q.push([en(), "AQUI " + s]); } }, 20);
  });
  await ficha(page).locator('[data-act="ficha-aportar"]').click();
  const hoja = page.locator(".v4-sheet").filter({ has: page.locator(".v4-apuntar-amt") });
  await padTeclea(hoja, "50");
  console.log("PULSA", await page.evaluate(() => Math.round(performance.now() - window.__t0)));
  await hoja.locator(".v4-cta").click();
  await page.waitForTimeout(8000);
  for (const x of await page.evaluate(() => window.__q)) console.log(JSON.stringify(x));
});
