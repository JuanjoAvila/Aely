import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, esperaNubeQuieta } from "./fixtures.mjs";

/* LO QUE SE AHORRA, A UNA META O A LA DESPENSA (24/12/2026): se llega por el chat, como él. Se mira lo guardado y no lo pintado: nada antes
   del botón, una sola meta con doble toque, que deshacer deje lo de antes, y que «A la despensa» no cambie ni un dato. Datos inventados; reloj de las fixtures: 26/9/2026. */

const uuid = (n) => `550e8400-e29b-41d4-a716-4466554477${String(n).padStart(2, "0")}`;
const cobro = (name, day, i, amount) => ({ id: uuid(day + i), date: `2026-${String(4 + i).padStart(2, "0")}-${String(day).padStart(2, "0")}T10:00:00Z`, amount, category: "suscripciones", merchant: name, source: "ob", ent: "trade_republic", status: "BOOK" });
const serie = (name, day, de, a) => [de, de, de, a, a, a].map((x, i) => cobro(name, day, i, x));
const VIAJE = { id: "viaje", name: "Viaje", emoji: "✈️", target: 900, saved: 120, monthly: 50, deadline: null, done: false };
const base = {
  __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [VIAJE], fixed: [], subsDentro: [],
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  expenses: [...serie("Netflix", 10, 13.99, 14.99), ...serie("Spotify", 20, 10.99, 11.99), ...serie("Gimnasio Roble", 2, 29.9, 32.5)],
};
// Entran 930 con 900 de límite, ya pasado en 1 €: hay despensa, y es cuando más cerca está de cambiar algo.
const conDespensa = { budget: 900, expenses: [...base.expenses,
  { ...cobro("Nómina Empresa SL", 3, 5, -930), id: uuid(90), category: "ingreso" }, { ...cobro("Mercado Roble", 5, 5, 841.52), id: uuid(91), category: "super" }] };

const plano = (s) => s.replace(/\u00a0/g, " ");
const chat = (page) => page.locator(".ch-hoja");
const boton = (page, name) => chat(page).getByRole("button", { name, exact: true });
const metas = (page) => page.evaluate(() => (mcLoadRaw(mcStateKey()).goals || []).map((g) => [g.name, g.target, g.monthly, g.saved]));
// Todo lo guardado y lo que Inicio dice con ello, sin el sello de cuándo se guardó.
const todo = (page) => page.evaluate(() => {
  const s = MC_ASIST.st.current, limpio = (x) => JSON.stringify(x, (k, v) => (k === "_savedAt" ? undefined : v)), r = planReparto(s, { nowMs: Date.now() });
  return { vivo: limpio(s), guardado: limpio(mcLoadRaw(mcStateKey())), quedan: dashboardBudgetStats(s).remaining, despensa: r.libre, sacado: r.despensa };
});
const final = (page) => page.getByTestId("cm-final");
const V = ["Viaje", 900, 50, 120], DOCE = ["Mi meta", 179.88, 14.99, 0];
// Netflix, ya vigilada, no se vuelve a ofrecer: la segunda vez se hace con otra.
const OTRA = [/Spotify/, ["Mi meta", 143.88, 11.99, 0]];

async function abre(page, extra = {}) {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, { ...base, ...extra, settings: { ...base.settings, ...extra.settings } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
/** Por el camino de verdad: en qué se va, cuáles han subido, quitar Netflix (14,99 €) y seguir. */
async function ofrece(page, nombres = /Netflix/) {
  await page.locator(".ardilla").first().click();
  await chat(page).locator('[data-pregunta="dinero"]').click();
  await chat(page).getByRole("button", { name: await page.evaluate(() => t("cb_ver")), exact: true }).click();
  await page.getByTestId("cb-sube").getByRole("checkbox", { name: nombres }).click();
  await page.getByTestId("cb-quitar").click();
  await page.getByTestId("cb-listo").click();
  await expect(page.getByTestId("cb-baja")).toHaveCount(0);
}
const barras = (page) => chat(page).locator(".ch-barras").last();
const cifra = async (page) => plano(await chat(page).locator(".ch-cifra").last().innerText()).replace(/\s/g, "");
async function aMeta(page, nombres) {
  await ofrece(page, nombres); await boton(page, "A una meta").click();
  await expect(boton(page, "Crear la meta")).toBeVisible();
}
async function crea(page, nombres, queda = DOCE) {
  await aMeta(page, nombres); await boton(page, "Crear la meta").click();
  await expect(final(page)).toBeVisible();
  await expect.poll(() => metas(page)).toEqual([V, queda]);
  await page.waitForTimeout(700);
}
test.use({ viewport: { width: 412, height: 755 }, deviceScaleFactor: 2, hasTouch: true });

test("el dedo elige los meses, y la meta creada es esa, al céntimo; «Volver a Inicio» lo cuenta y deja deshacer", async ({ page }) => {
  const fallos = []; page.on("pageerror", (e) => fallos.push(String(e)));
  await abre(page); await ofrece(page);
  await expect(chat(page).locator(".ch-resp").last()).toContainText(/Son 14,99\s€ al mes/);
  await boton(page, "A una meta").click();
  expect(await cifra(page)).toBe("179,88€");
  if (process.env.CM_FOTO) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.CM_FOTO}/meta.png` }); }
  await barras(page).scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
  const b = await barras(page).boundingBox(), en = (m) => [b.x + (b.width * (m - 0.5)) / 12, b.y + b.height / 2];
  await page.mouse.move(...en(12)); await page.mouse.down(); await page.mouse.move(...en(3), { steps: 6 });
  await expect.poll(() => cifra(page)).toBe("44,97€");
  const llenas = () => page.locator(".cm-monton").evaluate((e) => [...e.children].filter((x) => x.style.opacity === "1").length);
  await expect.poll(llenas).toBe(3);
  await page.mouse.move(...en(7), { steps: 4 }); await page.mouse.up();
  await expect.poll(() => cifra(page)).toBe("104,93€"); await expect.poll(llenas).toBe(7);
  await expect(chat(page).locator(".ch-sub").last()).toHaveText(/En 7 meses, 104,93\s€/);
  expect(await metas(page), "sin tocar el botón no hay nada guardado").toEqual([V]);
  await boton(page, "Crear la meta").click();
  await expect(final(page).getByRole("heading")).toHaveText("Meta creada");
  await expect(final(page)).toContainText(/14,99\s€ al mes\. En 7 meses, 104,93\s€/);
  await expect.poll(() => metas(page)).toEqual([V, ["Mi meta", 104.93, 14.99, 0]]);
  // Las bellotas acaban todas en el tronco, y ninguna suelta.
  await expect(page.locator(".cm-bell")).toHaveCount(7);
  await expect(page.locator(".cm-bell")).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator(".cm-lleno")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");

  await page.getByTestId("cm-inicio").click();
  await expect(chat(page)).toHaveCount(0);
  await expect(page.locator('.botnav-tab[data-tour="inicio"]')).toHaveClass(/active/);
  await expect(page.getByTestId("cm-globo")).toHaveText(/Meta nueva: 14,99\s€ al mes/);
  const aviso = page.getByTestId("cm-aviso");
  await expect(aviso).toContainText("Meta creada");
  await aviso.getByRole("button", { name: "Deshacer" }).click();
  await expect(aviso).toHaveText("Deshecho");
  await expect.poll(() => metas(page)).toEqual([V]);
  await expect(aviso).toHaveCount(0, { timeout: 6000 }); await expect(page.getByTestId("cm-globo")).toHaveCount(0);
  expect(fallos).toEqual([]);
});

test("en Plan es una meta como las demás", async ({ page }) => {
  await abre(page); await crea(page);
  await page.getByTestId("cm-inicio").click(); await expect(chat(page)).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const plan = page.locator('.page-live[data-pag="plan"]');
  await plan.locator(".v4-seg-btn", { hasText: "Metas" }).click();
  await expect(plan).toContainText("Mi meta"); await expect(plan).toContainText(/A tu ritmo \(15\s€\/mes\) la cumples en Sep 2027/);
});

test("doble toque: una sola meta, y el segundo toque no deshace ni cierra", async ({ page }) => {
  await abre(page); await aMeta(page);
  const c = boton(page, "Crear la meta"); await c.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  const r = await c.boundingBox(), p = [r.x + r.width / 2, r.y + r.height / 2];
  await page.mouse.click(...p); await page.mouse.click(...p, { delay: 0 });
  await page.waitForTimeout(250); await page.mouse.click(...p);
  await expect(final(page)).toBeVisible(); await page.waitForTimeout(900);
  await expect(final(page)).toBeVisible();
  expect(await metas(page)).toEqual([V, DOCE]);
  // Y dos toques en la misma pasada, antes de que React repinte.
  await page.getByTestId("cm-deshacer").click(); await expect.poll(() => metas(page)).toEqual([V]);
  await boton(page, "A una meta").click();
  await boton(page, "Crear la meta").evaluate((e) => { e.click(); e.click(); });
  await expect(final(page)).toBeVisible(); await page.waitForTimeout(400);
  expect(await metas(page)).toEqual([V, DOCE]);
});

test("deshacer: con la nube al día, también allí se va la meta; y lo que cambió entre medias se queda", async ({ page }) => {
  await abre(page); await crea(page); await esperaNubeQuieta(page);
  const nube = () => page.evaluate(() => (window.__e2eCloudRows.app_state || []).map((r) => (r.data.goals || []).map((g) => [g.name, g.saved])));
  expect(await nube()).toEqual([[["Viaje", 120], ["Mi meta", 0]]]);
  await page.evaluate((e) => MC_ASIST.set((s) => Object.assign({}, s, { expenses: s.expenses.concat([e]), goals: s.goals.map((g) => (g.id === "viaje" ? Object.assign({}, g, { saved: 300 }) : g)) })), { ...cobro("Bar Roble", 21, 5, 4), id: uuid(95), category: "ocio" });
  await page.getByTestId("cm-deshacer").click();
  await expect(final(page)).toHaveCount(0);
  await expect(chat(page).locator(".ch-resp").last()).toContainText("la meta ya no está");
  await expect.poll(() => metas(page)).toEqual([["Viaje", 900, 50, 300]]);
  await esperaNubeQuieta(page); expect(await nube()).toEqual([[["Viaje", 300]]]);
  expect(await page.evaluate((id) => MC_ASIST.st.current.expenses.some((e) => e.id === id), uuid(95))).toBe(true);
  // Vuelve a ofrecerse, y al recargar no resucita.
  await expect(boton(page, "A una meta")).toBeVisible();
  await page.reload(); await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  expect(await metas(page)).toEqual([["Viaje", 900, 50, 300]]);
});

test("si a la meta ya se le ha metido dinero, deshacer no la borra y lo dice", async ({ page }) => {
  await abre(page); await crea(page);
  await page.evaluate(() => MC_ASIST.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => (g.id === "viaje" ? g : Object.assign({}, g, { saved: 20 }))) })));
  await page.getByTestId("cm-deshacer").click();
  await expect(chat(page).locator(".ch-resp").last()).toContainText("no la he tocado");
  await page.waitForTimeout(400);
  expect(await metas(page)).toEqual([V, ["Mi meta", 179.88, 14.99, 20]]);
});

test("cerrar a medias: sin el botón, nada; con él, está aunque se corte la animación y no haya red", async ({ page }) => {
  await abre(page); await aMeta(page);
  await page.goBack(); await expect(chat(page)).toHaveCount(0);
  await page.waitForTimeout(500); expect(await metas(page)).toEqual([V]);
  await page.context().setOffline(true);
  await crea(page, ...OTRA);
  await page.context().setOffline(false);
  await page.reload(); await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500); expect(await metas(page)).toEqual([V, OTRA[1]]);
  await expect(page.locator(".cm-bell")).toHaveCount(0);
});

test("la cartera cambia con la tarjeta delante: ni se crea ni se deshace en la otra", async ({ page }) => {
  await abre(page); await aMeta(page);
  // Lo que pasa al cambiar de cuenta: otra clave y otro dueño, con el chat aún en pantalla.
  await page.evaluate(() => { window.__clave = mcStateKey; mcStateKey = () => "otra-cartera"; });
  await boton(page, "Crear la meta").click();
  await expect(chat(page).locator(".ch-resp").last()).toContainText("Esto era de otra cartera");
  await page.evaluate(() => { mcStateKey = window.__clave; });
  await page.waitForTimeout(400); expect(await metas(page)).toEqual([V]);
  await page.goBack(); await expect(chat(page)).toHaveCount(0);
  await crea(page, ...OTRA);
  await page.evaluate(() => { mcStateKey = () => "otra-cartera"; });
  await page.getByTestId("cm-deshacer").click();
  await expect(chat(page).locator(".ch-resp").last()).toContainText("Esto era de otra cartera");
  await page.evaluate(() => { mcStateKey = window.__clave; });
  await page.waitForTimeout(400); expect(await metas(page)).toEqual([V, OTRA[1]]);
});

for (const [caso, extra] of [["con dinero en la despensa", conDespensa], ["con límite por gastar", {}]])
  test(`a la despensa ${caso}: se guarda y no cambia ni un dato`, async ({ page }) => {
    const fallos = []; page.on("pageerror", (e) => fallos.push(String(e)));
    await abre(page, extra); await ofrece(page);
    // La baja recién marcada todavía sube a la nube, y al volver cambia el sello de lo guardado: la foto, con todo quieto.
    await esperaNubeQuieta(page); const antes = await todo(page);
    if (extra.budget) expect([antes.despensa, antes.quedan]).toEqual([2900, -1]);
    await boton(page, "A la despensa").evaluate((e) => { e.click(); e.click(); });
    await expect(final(page).getByRole("heading")).toHaveText(/^Hecho\. Gastarás 14,99\s€ menos al mes\.$/);
    await expect(final(page)).toContainText("Se quedan en tu cuenta mientras no los gastes. Tu límite no cambia.");
    await expect(final(page)).toContainText("Y vigilo una suscripción por ti.");
    await expect(final(page).getByRole("button")).toHaveText(["Volver a Inicio"]);
    await expect(page.locator(".cm-bell")).toHaveCount(5); await expect(page.locator(".cm-bell")).toHaveCount(0, { timeout: 8000 });
    await expect(page.locator(".cm-lleno")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
    await expect(chat(page).locator(".ch-yo", { hasText: "A la despensa" })).toHaveCount(1);
    expect(await todo(page)).toEqual(antes);
    await page.getByTestId("cm-inicio").click(); await expect(chat(page)).toHaveCount(0);
    await expect(page.locator('.botnav-tab[data-tour="inicio"]')).toHaveClass(/active/);
    await page.waitForTimeout(1500);
    // Nada ha cambiado: ni aviso ni nada que deshacer.
    await expect(page.getByTestId("cm-aviso")).toHaveCount(0); await expect(page.getByTestId("cm-globo")).toHaveCount(0);
    expect(await todo(page)).toEqual(antes); expect(fallos).toEqual([]);
  });

test("«Nada, para vivir» no cambia nada; y sin límite puesto no hay despensa que ofrecer", async ({ page }) => {
  await abre(page); await ofrece(page); await page.waitForTimeout(900);
  await esperaNubeQuieta(page); const antes = await todo(page); await boton(page, "Nada, para vivir").click();
  await expect(chat(page).locator(".ch-resp").last()).toContainText(/14,99\s€/); expect(await todo(page)).toEqual(antes);
  await page.goBack(); await expect(chat(page)).toHaveCount(0);
  await page.evaluate(() => MC_ASIST.set((s) => Object.assign({}, s, { budget: 0 })));
  await ofrece(page, /Spotify/);
  await expect(boton(page, "A una meta")).toBeVisible(); await expect(boton(page, "A la despensa")).toHaveCount(0);
  // Y en el modo sencillo, sin metas tampoco, no queda nada que preguntar.
  await page.goBack(); await expect(chat(page)).toHaveCount(0);
  await page.evaluate(() => MC_ASIST.set((s) => Object.assign({}, s, { settings: Object.assign({}, s.settings, { simpleMode: true }) })));
  await ofrece(page, /Gimnasio/);
  await expect(chat(page).locator(".ch-resp").last()).toContainText("1 en vigilancia");
  await expect(boton(page, "Nada, para vivir")).toHaveCount(0); await expect(chat(page)).not.toContainText("¿Qué hacemos");
});

test("reducir movimiento: sin saltos y con el mismo final; con los importes ocultos no se ve ninguno", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abre(page, { settings: { ocultarImportes: true } }); await aMeta(page); await boton(page, "Crear la meta").click();
  await expect(final(page)).toBeVisible(); await expect(page.locator(".cm-ella > *")).toHaveCount(1);
  await expect(page.locator(".cm-bell")).toHaveCount(0);
  await expect(page.locator(".cm-lleno")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
  await expect.poll(() => metas(page)).toEqual([V, DOCE]);
  expect(await final(page).innerText()).not.toMatch(/\d,\d\d/); expect(await chat(page).innerText()).not.toMatch(/14,99|179,88/);
  await page.waitForTimeout(700); await page.getByTestId("cm-inicio").click();
  await expect(page.getByTestId("cm-globo")).toBeVisible(); expect(await page.getByTestId("cm-globo").innerText()).not.toMatch(/\d,\d\d/);
});

test("en el modo sencillo, sin metas a la vista, no ofrece crear una", async ({ page }) => {
  await abre(page); await page.evaluate(() => MC_ASIST.set((s) => Object.assign({}, s, { settings: Object.assign({}, s.settings, { simpleMode: true }) })));
  await ofrece(page);
  await expect(boton(page, "A la despensa")).toBeVisible(); await expect(boton(page, "A una meta")).toHaveCount(0);
});

for (const lang of ["es", "en", "ca"]) for (const theme of ["green", "light"]) test(`Enorme a 360 cabe entero: ${lang}, ${theme}`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await abre(page, { ...conDespensa, settings: { theme, lang, textSize: "huge" } });
  const di = (k) => page.evaluate((k) => t(k), k), foto = async (n) => { if (process.env.CM_FOTO) await page.screenshot({ path: `${process.env.CM_FOTO}/xl-${lang}-${theme}-${n}.png` }); };
  const cabe = async (sel) => {
    const mal = await page.locator(sel).last().evaluate((e) => {
      const m = document.querySelector(".ch-panel, .ch-log").getBoundingClientRect(), r = [];
      e.querySelectorAll("button,h2,p,.ch-cifra,.ch-sub,.ch-nota,.ch-th *").forEach((x) => { const b = x.getBoundingClientRect(); if (b.right > innerWidth + 1 || b.right > m.right + 1 || b.left < m.left - 1 || (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== "inline")) r.push(x.className + ":" + x.textContent.slice(0, 40)); });
      return r;
    });
    expect(mal).toEqual([]); expect(await page.locator(sel).last().innerText()).not.toMatch(/cm_|\{|undefined|\*\*/);
  };
  await ofrece(page); await page.waitForTimeout(500); await foto(0); await cabe(".ch-log");
  await boton(page, await di("cm_meta")).click(); await expect(boton(page, await di("cm_crear"))).toBeVisible();
  await page.waitForTimeout(900); await foto(2); await cabe(".ch-log");
  // El montón no tapa la cifra ni lo que se lee.
  expect(await chat(page).locator(".ch-tarj").last().evaluate((e) => {
    const m = e.querySelector(".cm-monton").getBoundingClientRect(); if (!m.width) return [];
    return [...e.querySelectorAll(".ch-th *,.ch-cifra,.ch-sub,.ch-calc")].filter((x) => { const g = document.createRange(); g.selectNodeContents(x); const b = g.getBoundingClientRect(); return b.width && b.right > m.left && b.left < m.right && b.bottom > m.top && b.top < m.bottom; }).map((x) => x.className);
  })).toEqual([]);
  await boton(page, await di("cm_crear")).click(); await expect(final(page)).toBeVisible(); await page.waitForTimeout(900);
  await foto(3); await cabe('[data-testid="cm-final"]');
  await page.getByTestId("cm-inicio").click();
  const globo = page.getByTestId("cm-globo"); await expect(globo).toBeVisible(); await page.waitForTimeout(700); await foto(4);
  expect(await globo.evaluate((e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; })).toBe(true);
  const av = page.getByTestId("cm-aviso"); await expect(av).toBeVisible();
  expect(await av.evaluate((e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1; })).toBe(true);
  // Y la despensa, con las dos que quedan: su tarjeta de vigilancia y su final.
  await expect(av).toHaveCount(0, { timeout: 9000 });
  await ofrece(page, /Spotify/); await page.waitForTimeout(500); await foto(5); await cabe(".ch-log");
  await boton(page, await di("cm_desp")).click(); await expect(final(page)).toBeVisible(); await page.waitForTimeout(900);
  await foto(6); await cabe('[data-testid="cm-final"]');
});
