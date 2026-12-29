import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosCifra, gastosRoot, gastosSeccion } from "./fixtures.mjs";

/* «La primera vez que vas a subscripciones al bajar no vibra, luego cuando vuelves a bajar sí» (26/12/2026). Bajar nada más
   entrar llegaba al final dentro de los 450 ms en que calla el borde tras cambiar de sección. Manda si hay arrastre. */
test.use({ viewport: { width: 412, height: 800 } });
test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

const cargo = (id, ymd, amount, merchant, category) => ({ id, date: ymd + "T12:00:00Z", amount, category, merchant, source: "ob", ent: "trade_republic" });
const serie = (id, merchant, dias, amount) => dias.map((d, i) => cargo(id + i, d, amount, merchant, "suscripciones"));
const base = {
  budget: 1000,
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  fixed: [
    { id: "mov", name: "Móvil", amount: 25, freq: "mes", day: 28, account: "trade_republic", category: "telefonia" },
    { id: "sp", name: "Spotify", amount: 10.99, freq: "mes", day: 30, account: "trade_republic", category: "suscripciones" },
  ],
  expenses: [].concat(
    serie("nf", "Netflix", ["2026-06-14", "2026-07-14", "2026-08-14", "2026-09-14"], 12.99),
    serie("ic", "iCloud", ["2026-05-28", "2026-06-28", "2026-07-28", "2026-08-28"], 2.99),
    serie("dz", "Dazn", ["2026-06-29", "2026-07-29", "2026-08-29"], 30),
    Array.from({ length: 80 }, (_, i) => cargo("z" + i, `2026-09-${String(1 + (i % 25)).padStart(2, "0")}`, 5 + i, "Tienda " + i, "super"))),
};
const pagina = (page) => page.locator(".page.page-scroll-host");
const falta = (page) => pagina(page).evaluate((e) => Math.round(e.scrollHeight - e.clientHeight - e.scrollTop));
const calendario = (page) => gastosRoot(page).locator('[data-gx-secc="subs"] [data-cal][data-listo="1"]');
const limpia = (page) => page.evaluate(() => { window.__vib.length = 0; });
const vibra = (page) => page.evaluate(() => {
  const v = mcHapticTune(), n = (ms, a) => window.__vib.filter((d) => d === mcFeltMs(ms, a)).length;
  return { seccion: n(v.segMs, v.segAmp), borde: n(v.edgeMs, v.edgeAmp), total: window.__vib.length };
});

/** La app recién abierta y parada en Gastos, con el dedo listo. */
async function abre(page) {
  await page.addInitScript(() => {
    window.__vib = [];
    window.Capacitor = { Plugins: { AelyHaptics: { edge(p) { if (!p.cycle) window.__vib.push(p.durationMs); return Promise.resolve({}); } } } };
  });
  await seedLoggedInDashboard(page, base);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  const cdp = await page.context().newCDPSession(page);
  const manda = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x: 390, y }] });
  return {
    pon: () => manda("touchStart", 640),
    mueve: async (de, a, pasos = 7) => { for (let i = 1; i <= pasos; i++) { await manda("touchMove", de + ((a - de) * i) / pasos); await page.waitForTimeout(8); } },
    quita: () => manda("touchEnd"),
  };
}
async function aGastos(page, desde, dedo) {
  if (desde === "Recibos") { await page.locator('.botnav-tab[data-tour="plan"]').click(); await page.waitForTimeout(900); }
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
  await page.waitForTimeout(900);
  if (desde === "Movimientos") {
    await dedo.pon(); await dedo.mueve(640, 200); await dedo.quita();
    await page.waitForTimeout(700);
    expect(await falta(page), "la lista de Movimientos es larga").toBeGreaterThan(2000);
  }
}
/** Un solo descenso hasta el final: con el dedo hasta abajo, o un empujón y la inercia (headless no la hace sola). */
async function baja(page, dedo, modo) {
  await dedo.pon();
  if (modo === "dedo") { await dedo.mueve(640, 200); await dedo.quita(); return; }
  await dedo.mueve(640, 580, 3); await dedo.quita();
  await pagina(page).evaluate((e) => new Promise((fin) => {
    let v = 40;
    const f = () => { e.scrollTop += v; v *= 0.97; if (v > 4) requestAnimationFrame(f); else fin(); };
    f();
  }));
}

for (const desde of ["Gastos", "Movimientos", "Recibos"]) for (const modo of ["dedo", "inercia"]) {
  test(`bajar nada más entrar en Suscripciones vibra una vez, la primera y la segunda: desde ${desde}, con ${modo}`, async ({ page }) => {
    const dedo = await abre(page);
    await aGastos(page, desde, dedo);
    for (const vez of ["primera", "segunda"]) {
      await page.waitForTimeout(500);
      await limpia(page);
      await gastosSeccion(page, "subs");
      await baja(page, dedo, modo);
      await page.waitForTimeout(1200);
      expect(await falta(page), vez + ": ha llegado abajo").toBeLessThanOrEqual(1);
      expect.soft(await vibra(page), vez).toEqual({ seccion: 1, borde: 1, total: 2 });
      await gastosSeccion(page, "movs");
    }
  });
}

test("con el calendario llegando a mitad del primer arrastre, bajar vibra una vez", async ({ page }) => {
  let suelta;
  const llega = new Promise((s) => { suelta = s; });
  await page.route("**/calendario-subs.js*", async (r) => { await llega; await r.continue(); });
  const dedo = await abre(page);
  await aGastos(page, "Gastos", dedo);
  await limpia(page);
  await gastosSeccion(page, "subs");
  await dedo.pon();
  await dedo.mueve(640, 560, 3);
  suelta();
  await expect(calendario(page)).toBeVisible();
  await dedo.mueve(560, 200);
  await dedo.quita();
  // Si la página aún no se podía mover al poner el dedo, el navegador no la baja con ese: la baja el siguiente.
  if (await falta(page) > 1) await baja(page, dedo, "dedo");
  await page.waitForTimeout(1200);
  expect(await falta(page), "ha llegado abajo").toBeLessThanOrEqual(1);
  expect(await vibra(page)).toEqual({ seccion: 1, borde: 1, total: 2 });
});

test.describe("si el alto cambia abajo", () => {
  /** Deja la página a 60 px del final, con un hueco de `alto` px que se puede quitar o estirar. */
  async function prepara(page, alto) {
    const dedo = await abre(page);
    await aGastos(page, "Gastos", dedo);
    await gastosSeccion(page, "subs");
    await expect(calendario(page)).toBeVisible();
    await page.waitForTimeout(700);
    await pagina(page).evaluate((e, h) => {
      const d = document.createElement("div"); d.id = "hueco"; d.style.height = h + "px"; e.appendChild(d);
      e.scrollTop = e.scrollHeight - e.clientHeight - 90;
    }, alto);
    await page.waitForTimeout(700);
    await limpia(page);
    return dedo;
  }
  const hueco = (page, h) => page.evaluate((x) => { document.getElementById("hueco").style.height = x + "px"; }, h);

  test("se acorta con el dedo arrastrando: ha llegado, un toque; sin arrastre, ninguno", async ({ page }) => {
    const dedo = await prepara(page, 150);
    await dedo.pon();
    await dedo.mueve(640, 600);
    await page.waitForTimeout(100);
    expect(await falta(page), "aún no ha llegado").toBeGreaterThan(20);
    // Sin mover más el dedo: tirar otra vez contra el final avisaría por su cuenta.
    await hueco(page, 40);
    await page.waitForTimeout(200);
    await dedo.quita();
    await page.waitForTimeout(600);
    expect(await falta(page)).toBeLessThanOrEqual(1);
    expect.soft(await vibra(page), "arrastrando").toEqual({ seccion: 0, borde: 1, total: 1 });

    // Vuelta a empezar, pero el dedo solo toca; y la inercia del arrastre anterior ya acabó.
    await hueco(page, 150);
    await page.waitForTimeout(700);
    await limpia(page);
    await dedo.pon(); await dedo.quita();
    await hueco(page, 40);
    await page.waitForTimeout(700);
    expect(await falta(page)).toBeLessThanOrEqual(1);
    expect.soft(await vibra(page), "solo tocar").toEqual({ seccion: 0, borde: 0, total: 0 });
  });

  test("crece tras avisar y el mismo arrastre llega al final nuevo: sigue siendo un toque", async ({ page }) => {
    const dedo = await prepara(page, 40);
    await dedo.pon();
    await dedo.mueve(640, 480);
    await page.waitForTimeout(100);
    expect(await vibra(page), "llega").toEqual({ seccion: 0, borde: 1, total: 1 });
    await hueco(page, 120);
    await dedo.mueve(480, 300);
    await dedo.quita();
    await page.waitForTimeout(600);
    expect(await falta(page)).toBeLessThanOrEqual(1);
    expect(await vibra(page)).toEqual({ seccion: 0, borde: 1, total: 1 });
  });
});
