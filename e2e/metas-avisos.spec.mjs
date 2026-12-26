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

async function abreMetas(page) {
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="metas"]').click();
}
const ponCopias = (page, owner, copias, otroOwner, otrasCopias) => page.evaluate(([owner, copias, otroOwner, otrasCopias]) => {
  const v = goalAvisosLee(owner);
  goalAvisosGuarda(owner, Object.assign({}, v, { copias }));
  if (otroOwner) {
    const vo = goalAvisosLee(otroOwner);
    goalAvisosGuarda(otroOwner, Object.assign({}, vo, { copias: otrasCopias }));
  }
}, [owner, copias, otroOwner || null, otrasCopias || []]);
const cierraFicha = (page) => ficha(page).locator(".rpt-sx").click();

test("aporte perdido: la fila lo marca sin abrir la ficha, sigue al recargar y se limpia al sumar o al pulsar No sumar", async ({ page }) => {
  await abre(page); await abreMetas(page);
  const filaV = page.locator('[data-goal-id="v"]').first();
  // Sin copias, la lista queda igual que hoy: sin punto ámbar ni texto de copia.
  await expect(filaV.locator(".rpt-dot:not(.ok)")).toHaveCount(0);
  await expect(filaV).not.toContainText("sin sumar");
  await expect(filaV).not.toContainText("por revisar");
  // Aporte perdido con Metas ya abierta: al volver de la hoja «Aportar» la fila se repinta sola.
  await filaV.click();
  await expect(ficha(page)).toBeVisible();
  await ficha(page).locator('[data-act="ficha-aportar"]').click();
  const hoja = page.locator(".v4-sheet").filter({ has: page.locator(".v4-apuntar-amt") });
  await padTeclea(hoja, "50");
  await otroMovil(page, "aporta", true);
  await expect(choque(page)).toBeVisible({ timeout: 20_000 });
  await expect(ficha(page)).toHaveCount(0);
  await expect(filaV.locator(".rpt-dot:not(.ok)")).toHaveCount(1);
  await expect(filaV).toContainText("50,00 € sin sumar");
  // Sigue tras recargar, sin abrir la ficha.
  await esperaNubeQuieta(page); await page.reload(); await arranca(page); await abreMetas(page);
  await expect(filaV.locator(".rpt-dot:not(.ok)")).toHaveCount(1);
  await expect(filaV).toContainText("50,00 € sin sumar");
  // Al sumar en la ficha, la marca se va de la lista sin recargar.
  await filaV.click(); await expect(ficha(page)).toBeVisible();
  await copia(page).locator('[data-act="copia-sumar"]').click();
  await expect(copia(page)).toHaveCount(0);
  await cierraFicha(page);
  await expect(filaV).not.toContainText("sin sumar");
  await expect(filaV.locator(".rpt-dot:not(.ok)")).toHaveCount(0);
  // Al pulsar «No sumar», la marca también se va sin recargar.
  await ponCopias(page, "e2e-user", [{ goalId: "v", name: "Viaje inventado", id: "c-no", n: [["n1", 25]] }]);
  await expect(filaV).toContainText("25,00 € sin sumar");
  await filaV.click(); await expect(ficha(page)).toBeVisible();
  await copia(page).locator('[data-act="copia-quitar"]').click();
  await cierraFicha(page);
  await expect(filaV).not.toContainText("sin sumar");
  await expect(filaV.locator(".rpt-dot:not(.ok)")).toHaveCount(0);
});

test("copia con duda o de total: la fila dice Tienes algo por revisar sin cifra a sumar", async ({ page }) => {
  await aportaALaVez(page, "dos");
  await expect(aviso(page)).toHaveText("El total se cambió después en otro móvil: revísalo.", { timeout: 20_000 });
  const filaV = page.locator('[data-goal-id="v"]').first();
  await expect(filaV.locator(".rpt-dot:not(.ok)")).toHaveCount(1);
  await expect(filaV).toContainText("Tienes algo por revisar");
  await expect(filaV).not.toContainText("sin sumar");
  await expect(filaV).not.toContainText("50,00 €");
  // También con copia de total (sin c.n).
  await ponCopias(page, "e2e-user", [{ goalId: "v", name: "Viaje inventado", id: "c-tot", total: 220, queda: 150 }]);
  await expect(filaV.locator(".rpt-dot:not(.ok)")).toHaveCount(1);
  await expect(filaV).toContainText("Tienes algo por revisar");
  await expect(filaV).not.toContainText("220");
});

test("meta borrada con copia: sale en De metas borradas incluso con cero metas, respeta titular y Entendido la quita", async ({ page }) => {
  await installFixtureClock(page);
  await page.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort()));
  // App completamente vacía (vacia = true, 0 metas): también tiene que enseñar «De metas borradas».
  await seedLoggedInDashboard(page, Object.assign({}, estado, { accounts: [], goals: [], metasQuitadas: [{ id: "borrada-1", name: "Escapada borrada", target: 500, saved: 0 }], settings: { autoPrices: false, theme: "green", lang: "es" } }));
  await page.goto("/"); await arranca(page);
  await expect.poll(() => page.evaluate(() => (window.__e2eCloudRows.app_state || []).length), { timeout: 20_000 }).toBe(1);
  await esperaNubeQuieta(page);
  await abreMetas(page);
  await ponCopias(page, "e2e-user",
    [{ goalId: "borrada-1", name: "Escapada borrada", id: "cb1", n: [["b1", 40]] }],
    "otro-titular", [{ goalId: "borrada-2", name: "Meta ajena", id: "cb2", n: [["b2", 99]] }]);
  const sec = page.getByTestId("metas-borradas");
  await expect(sec).toBeVisible();
  await expect(sec).toContainText("De metas borradas");
  await expect(sec).toContainText("Escapada borrada");
  await expect(sec).toContainText("Aportaste 40,00 €");
  await expect(sec).not.toContainText("Meta ajena");
  await expect(sec.locator('[data-act="copia-sumar"]')).toHaveCount(0);
  await expect(sec.locator('[data-act="copia-quitar"]')).toHaveText("Entendido");
  await sec.locator('[data-act="copia-quitar"]').click();
  await expect(sec).toHaveCount(0);
  // La del otro titular sigue intacta en localStorage, y la descartada no vuelve al recargar.
  const ajena = await page.evaluate(() => goalAvisosLee("otro-titular").copias.length);
  expect(ajena).toBe(1);
  await page.reload(); await arranca(page); await abreMetas(page);
  await expect(sec).toHaveCount(0);
});

test("Colchón y Libertad muestran la marca en su fila y letra gigante a 360 px no desborda", async ({ page }) => {
  await installFixtureClock(page);
  await page.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort()));
  const metasBasicas = [
    { id: "mc", kind: "emergencia", meses: 6, name: "Colchón", emoji: "🛟", target: 6000, saved: 1200, createdAt: "2026-06-01T10:00:00.000Z", done: false, doneAt: null },
    { id: "ml", kind: "libertad", tasa: 4, name: "Libertad", emoji: "🕊️", target: 240000, saved: 15000, createdAt: "2026-06-01T10:00:00.000Z", done: false, doneAt: null },
    { id: "v", name: "Viaje inventado", emoji: "🎯", target: 600, saved: 100, deadline: null, monthly: null, createdAt: "2026-06-01T10:00:00.000Z", done: false, doneAt: null }
  ];
  await seedLoggedInDashboard(page, Object.assign({}, estado, { goals: metasBasicas, metasQuitadas: [{ id: "borrada-x", name: "Meta borrada con nombre bastante largo para probar ajuste", target: 500, saved: 0 }], settings: Object.assign({}, estado.settings, { textSize: "huge" }) }));
  await page.goto("/"); await arranca(page);
  await expect.poll(() => page.evaluate(() => (window.__e2eCloudRows.app_state || []).length), { timeout: 20_000 }).toBe(1);
  await esperaNubeQuieta(page);
  await abreMetas(page);
  await ponCopias(page, "e2e-user", [
    { goalId: "mc", name: "Colchón", id: "c-mc", n: [["m1", 30], ["m2", 20]] },
    { goalId: "ml", name: "Libertad", id: "c-ml", total: 16000, queda: 15000 },
    { goalId: "v", name: "Viaje inventado", id: "c-v", n: [["v1", 50]] },
    { goalId: "borrada-x", name: "Meta borrada con nombre bastante largo para probar ajuste", id: "c-bx", n: [["x1", 15]] }
  ]);
  await expect(page.getByTestId("mb-sub-emergencia").locator(".rpt-dot:not(.ok)")).toHaveCount(1);
  await expect(page.getByTestId("mb-sub-emergencia")).toContainText("50,00 € sin sumar");
  await expect(page.getByTestId("mb-sub-libertad").locator(".rpt-dot:not(.ok)")).toHaveCount(1);
  await expect(page.getByTestId("mb-sub-libertad")).toContainText("Tienes algo por revisar");
  await expect(page.locator('[data-goal-id="v"]').first()).toContainText("50,00 € sin sumar");
  await expect(page.getByTestId("metas-borradas")).toContainText("De metas borradas");
  if (process.env.CAPTURAS_DIR) {
    await page.screenshot({ path: process.env.CAPTURAS_DIR + "/metas-copias-360-huge.png", fullPage: true });
    await page.getByTestId("metas-borradas").scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.CAPTURAS_DIR + "/metas-borradas-360-huge.png" });
  }
  const desborde = await page.evaluate(() => {
    const doc = document.documentElement;
    const mal = [];
    document.querySelectorAll(".rpt-row, .rpt-copia, .rpt-copia-b button").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 1) mal.push({ txt: (el.textContent || "").slice(0, 30), right: Math.round(r.right) });
    });
    return { sw: doc.scrollWidth, cw: doc.clientWidth, mal };
  });
  expect(desborde.sw).toBeLessThanOrEqual(desborde.cw);
  expect(desborde.mal).toEqual([]);
});
