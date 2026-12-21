import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosAbreFiltros } from "./fixtures.mjs";

/* HOJAS QUE SE CERRABAN DE GOLPE (14/12/2026). La 4.26.302 dejó bien el fundido del fondo al cerrar, pero
   cuatro hojas no pasaban por él al tocar fuera: Filtros y Aportar llamaban a su `onClose` pelado, el aviso
   de sincronizar no tenía cierre animado por ningún camino, y Conectar bróker bajaba la hoja con el fondo
   al 55 % hasta desaparecer. La ficha de una cuenta hacía lo mismo que Filtros.
   Se mira la animación que la app deja puesta en el mismo turno del toque y se adelanta a mano: los valores
   son los de la curva y no dependen de cuántos fotogramas dé la máquina. Sin cierre animado no hay nada
   que adelantar, porque la hoja ya no está. */
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const guardado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3") || "{}"));

async function entra(page, estado) {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, { __seedOnce: true, ...estado });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}

const HOJAS = {
  filtros: {
    hoja: ".v4-gastos-filter-sheet", boton: ".gx-fil-ver",
    async prepara(page) {
      await entra(page, { budget: 1000, settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
        accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "diario", spendFrom: true }],
        expenses: [["s1", "super", 20], ["s2", "super", 31], ["b1", "bares", 9]].map(([id, category, amount]) =>
          ({ id, date: "2026-09-20T12:00:00Z", amount, category, merchant: id, source: "ob", ent: "trade_republic" })) });
      await page.locator('.botnav-tab[data-tour="gastos"]').click();
    },
    abre: (page) => gastosAbreFiltros(page),
  },
  aportar: {
    hoja: ".v4-sheet:has(.v4-apuntar-amt)", boton: null,
    async prepara(page) {
      await entra(page, { settings: { autoPrices: false, theme: "green", lang: "es" },
        accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2000, role: "diario" }],
        goals: [{ id: "g1", name: "Viaje sintético", emoji: "✈️", target: 1000, saved: 250 }] });
      await page.locator('.botnav-tab[data-tour="plan"]').click();
      await page.locator(".page-scroll-host .v4-seg-btn").filter({ hasText: "Metas" }).first().click();
    },
    async abre(page) {
      await page.locator('[data-goal-id="g1"]').first().click();
      await page.locator('[data-act="ficha-aportar"]').click();
      await expect(page.getByTestId("plan-meta-ficha")).toHaveCount(0);
    },
  },
  sincronizar: {
    hoja: ".sync-report", boton: ".btn-primary",
    async prepara(page) {
      await entra(page, { hasBankLink: true, bankTx: [], settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["caixabank"] },
        __cloudRows: { bank_links: [{ aspsp_name: "CaixaBank", status: "active", accounts: [{ uid: "cx" }] }] },
        __cloudFns: { "bank-sync": { data: { ok: true, links: [{ aspsp: "CaixaBank", ok: false, expired: false,
          accounts: [{ uid: "cx", ok: false, error: "eb_429", transactions: [] }] }] }, error: null } } });
      await page.locator('.botnav-tab[data-tour="cartera"]').click();
    },
    abre: (page) => page.getByRole("button", { name: /Sincronizar bancos/i }).click(),
  },
  broker: {
    hoja: '[data-broker-api-sheet="kraken"]', boton: ".bx-x",
    async prepara(page) {
      await entra(page, { investments: [], settings: { autoPrices: false, theme: "green", lang: "es", brokersOn: ["kraken"] }, __cloudRows: { broker_links: [] } });
      await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
      await expect(page.locator(".v4-banks-push")).toHaveClass(/open/, { timeout: 10_000 });
    },
    abre: (page) => page.locator('[data-broker-api="kraken"] [data-act="bx-open"]').click(),
  },
  cuenta: {
    hoja: ".v4-sheet:has(.v4-account-head)", boton: null,
    async prepara(page) {
      await entra(page, { settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["revolut"] },
        accounts: [{ id: "a", ent: "sabadell", name: "Nómina", value: 500, role: "fijos" }, { id: "b", ent: "revolut", name: "Del día", value: 80, role: "diario", spendFrom: true }] });
      await page.locator('.botnav-tab[data-tour="cartera"]').click();
    },
    abre: (page) => page.locator('.v4-card-list button.v4-mov[data-account-id]').first().click(),
  },
};

async function abreQuieta(page, h) {
  await h.abre(page);
  await expect(page.locator(h.hoja)).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction((sel) => { const s = document.querySelector(sel); return s && s.parentElement.getAnimations({ subtree: true }).every((a) => !a.animationName); }, h.hoja);
}

/* Toca y, en el mismo turno, lee el velo y la hoja a 0, 25, 50 y 100 % de su salida; luego la deja seguir.
   Devuelve `null` si la hoja ya no está: eso es cerrar de golpe. */
const cierra = (page, h, que, veces = 1) => page.evaluate(async ({ sel, que, veces }) => {
  const s = document.querySelector(sel), bk = s.parentElement, b = que === "fondo" ? bk : s.querySelector(que);
  for (let i = 0; i < veces; i++) b.click();
  await null; await null; // React quita la hoja en una microtarea, no dentro del clic.
  if (!s.isConnected) return null;
  const an = bk.getAnimations({ subtree: true }).filter((a) => (a.effect.target === s && a.transitionProperty === "transform") || (a.effect.target === bk && a.transitionProperty === "opacity"));
  const ms = an.map((a) => a.effect.getComputedTiming().duration);
  const toma = [0, 0.25, 0.5, 1].map((p) => {
    an.forEach((a, i) => { a.pause(); a.currentTime = ms[i] * p * 0.9999; });
    return { velo: +getComputedStyle(bk, "::before").opacity, y: s.getBoundingClientRect().top };
  });
  an.forEach((a) => { a.currentTime = 0; a.play(); });
  return { ms, toma };
}, { sel: h.hoja, que, veces });

function exigeSuave(r, label) {
  expect(r, label + ": la hoja desaparece en el acto, sin bajar").not.toBeNull();
  expect(r.ms.length, label + ": se animan la hoja y el fondo").toBe(2);
  for (const ms of r.ms) expect(ms, label + ": dura lo que las demás hojas").toBeGreaterThanOrEqual(300);
  const [a, b, c, d] = r.toma;
  expect(a.velo, label + ": el fondo sale de cubierto").toBeGreaterThan(0.95);
  expect(b.velo, label).toBeLessThan(a.velo); expect(c.velo, label).toBeLessThan(b.velo);
  expect(c.velo, label + ": a mitad sigue a medias").toBeGreaterThan(0.05);
  expect(d.velo, label + ": el fondo llega a aclararse").toBeLessThan(0.02);
  expect(c.y, label + ": la hoja baja a la vez").toBeGreaterThan(a.y + 20);
}

for (const [nombre, h] of Object.entries(HOJAS)) test(nombre + ": tocar fuera y el botón de cerrar la bajan fundiendo el fondo, y reabre", async ({ page }) => {
  await h.prepara(page);
  // Dos toques seguidos en el fondo: cierra una vez, y se reabre en cuanto se va.
  for (const que of ["fondo", h.boton].filter(Boolean)) {
    await abreQuieta(page, h);
    exigeSuave(await cierra(page, h, que, 2), nombre + " " + que);
    await expect(page.locator(h.hoja)).toHaveCount(0);
  }
  await abreQuieta(page, h);
  await page.waitForTimeout(1200); // Un temporizador del cierre anterior se la llevaría.
  await expect(page.locator(h.hoja)).toBeVisible();
  await page.goBack();
  await expect(page.locator(h.hoja)).toHaveCount(0);
});

test("el aviso de sincronizar también se cierra tirando de él", async ({ page }) => {
  const h = HOJAS.sincronizar;
  await h.prepara(page); await abreQuieta(page, h);
  const cdp = await page.context().newCDPSession(page), b = await page.locator(h.hoja).boundingBox();
  const toca = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x: 200, y }] });
  await toca("touchStart", b.y + 14);
  for (let i = 1; i < 8; i++) await toca("touchMove", b.y + 14 + i * 20);
  await toca("touchEnd");
  await expect(page.locator(h.hoja)).toHaveCount(0);
});

test("con movimiento reducido las cinco se cierran en el acto", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [nombre, h] of Object.entries(HOJAS)) {
    const p = await page.context().newPage();
    await p.setViewportSize({ width: 412, height: 915 }); await p.emulateMedia({ reducedMotion: "reduce" });
    await p.addInitScript(() => { if (!sessionStorage.getItem("_limpio")) { localStorage.clear(); sessionStorage.setItem("_limpio", "1"); } });
    await h.prepara(p); await abreQuieta(p, h);
    expect(await cierra(p, h, "fondo"), nombre).toBeNull();
    await p.close();
  }
});

test("Filtros: lo marcado sigue aplicado al cerrar por fuera", async ({ page }) => {
  const h = HOJAS.filtros;
  await h.prepara(page); await abreQuieta(page, h);
  await page.locator(h.hoja).getByRole("button", { name: /Bares/ }).first().click();
  await cierra(page, h, "fondo");
  await expect(page.locator(h.hoja)).toHaveCount(0);
  await expect(page.locator(".v4-gastos-list-body button.v4-mov")).toHaveCount(1);
});

test("Aportar: dos toques en el botón suman una vez, y tocar fuera no suma", async ({ page }) => {
  const h = HOJAS.aportar, saved = async () => (await guardado(page)).goals[0].saved;
  const teclea = async () => { for (const k of ["5", "0"]) await page.locator(h.hoja + ' .v4-keys button[aria-label="' + k + '"]').click(); };
  await h.prepara(page); await abreQuieta(page, h); await teclea();
  await cierra(page, h, "fondo");
  await expect(page.locator(h.hoja)).toHaveCount(0);
  expect(await saved()).toBe(250);
  await abreQuieta(page, h); await teclea();
  exigeSuave(await cierra(page, h, ".v4-cta", 2), "aportar guardar");
  await expect(page.locator(h.hoja)).toHaveCount(0);
  await expect.poll(saved).toBe(300);
});

/* La hoja tarda ~0,45 s en bajar. Guardando al final, cerrar la app en ese hueco perdía la aportación (14/12/2026). */
const aMedias = {
  "cerrar la app": async (page) => {
    await page.reload();
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  },
  "mandarla a segundo plano": (page) => page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }),
  "cambiar de pestaña": (page) => page.evaluate(() => document.querySelector('.botnav-tab[data-tour="gastos"]').click()),
};
for (const [que, hace] of Object.entries(aMedias)) test("Aportar: " + que + " mientras baja la hoja ni pierde ni duplica lo aportado", async ({ page }) => {
  const h = HOJAS.aportar;
  await h.prepara(page); await abreQuieta(page, h);
  for (const k of ["5", "0"]) await page.locator(h.hoja + ' .v4-keys button[aria-label="' + k + '"]').click();
  // La bajada se deja parada nada más empezar: lo que venga después la pilla siempre a medias.
  const baja = await page.evaluate(async (sel) => {
    const s = document.querySelector(sel), vivo = window.setTimeout;
    window.setTimeout = (f, ms, ...a) => vivo(f, ms === 420 ? 3000 : ms, ...a);
    s.querySelector(".v4-cta").click(); await null; await null;
    window.setTimeout = vivo;
    return s.isConnected && s.parentElement.classList.contains("v4-sheet-out");
  }, h.hoja);
  expect(baja, "la hoja está bajando").toBe(true);
  await hace(page);
  // En segundo plano no hay más turnos: lo que no esté escrito ya, se pierde.
  if (que === "mandarla a segundo plano") expect((await guardado(page)).goals[0].saved).toBe(300);
  await expect(page.locator(h.hoja)).toHaveCount(0);
  await page.waitForTimeout(600); // El volcado normal va con 400 ms de retraso: uno doble saldría aquí.
  expect((await guardado(page)).goals[0].saved).toBe(300);
});

test("Aportar: si ya se iba sin guardar, el botón no suma", async ({ page }) => {
  const h = HOJAS.aportar;
  await h.prepara(page); await abreQuieta(page, h);
  for (const k of ["5", "0"]) await page.locator(h.hoja + ' .v4-keys button[aria-label="' + k + '"]').click();
  await page.evaluate((sel) => { const s = document.querySelector(sel); s.parentElement.click(); s.querySelector(".v4-cta").click(); }, h.hoja);
  await expect(page.locator(h.hoja)).toHaveCount(0);
  await page.waitForTimeout(600);
  expect((await guardado(page)).goals[0].saved).toBe(250);
});

test("Conectar bróker: al conectar baja una vez, no vuelve a subir vacía, y queda la vista previa", async ({ page }) => {
  const h = HOJAS.broker;
  await h.prepara(page);
  await page.evaluate(() => {
    const pos = { key: "BTC", isin: null, sym: "BTC", exch: null, name: "BTC", shares: 0.25, cur: "EUR", valueHint: 15000, price: 60000, cost: null, costEur: null, costWhy: "api_nocost", kind: "crypto" };
    window.brkConnect = () => Promise.resolve({ ok: true, sync: { ok: true, broker: "kraken", asOf: "2026-09-26", snapshot: true, positions: [pos], present: [], cash: [], warnings: [] } });
  });
  await abreQuieta(page, h);
  await page.locator(h.hoja + ' [data-bx="a"]').fill("CLAVESINTETICA");
  await page.locator(h.hoja + ' [data-bx="b"]').fill("SECRETOSINTETICO");
  await page.evaluate((sel) => {
    const hoja = document.querySelector(sel); window.__otra = false;
    new MutationObserver(() => { const x = document.querySelector(sel); if (x && x !== hoja) window.__otra = true; }).observe(document.body, { childList: true, subtree: true });
    hoja.querySelector('[data-act="bx-connect"]').click();
  }, h.hoja);
  await expect(page.locator('[data-broker-api="kraken"] [data-bf-row="BTC"]')).toBeVisible();
  await expect(page.locator(h.hoja)).toHaveCount(0);
  expect(await page.evaluate(() => window.__otra), "la hoja se montó otra vez mientras bajaba").toBe(false);
});
