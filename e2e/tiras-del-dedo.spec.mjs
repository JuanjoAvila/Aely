import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* LO QUE LLEVA EL DEDO NO LO MUEVE LA APP (28/12/2026). Tres sitios medidos fotograma a fotograma: la tira de Meses se centraba
   sola y se iba 90 px al revés que el dedo, la respuesta del chat arrastraba 460 px la lista que se estaba leyendo, y la fila de
   subcategorías saltaba 192 px de golpe al tocar un chip cortado. El dedo es de verdad (CDP) y se queda puesto: así no depende
   de la inercia, que el Chromium de las pruebas no tiene. Datos inventados. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });

const gastos = Array.from({ length: 240 }, (_, i) => ({ id: "s" + i, date: new Date(Date.parse("2026-09-25T10:00:00Z") - i * 1.1 * 86400000).toISOString(),
  amount: 9 + i, category: ["super", "bares", "transporte"][i % 3], merchant: "Tienda " + (i + 1), source: "manual" }));
async function abre(page) {
  await seedLoggedInDashboard(page, { expenses: gastos, settings: { autoPrices: false, theme: "green", lang: "es", globito: true } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  const cdp = await page.context().newCDPSession(page);
  const toque = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  return { suelta: () => toque("touchEnd"), async tira(x, y, dx, dy) { // y se queda puesto
    await toque("touchStart", x, y);
    for (let i = 1; i <= 12; i++) { await toque("touchMove", x + (dx * i) / 12, y + (dy * i) / 12); await page.waitForTimeout(12); }
    await page.waitForTimeout(150);
  } };
}
const mide = (loc, eje) => loc.evaluate((e, eje) => Math.round(e[eje]), eje);
/* Cuánto se aparta de donde la dejó el dedo, en cualquier fotograma de `ms`. */
const aparta = (loc, eje, ms) => loc.evaluate((e, [eje, ms]) => new Promise((fin) => {
  const y0 = e[eje], t0 = performance.now(); let peor = 0;
  const f = () => { peor = Math.max(peor, Math.abs(e[eje] - y0)); if (performance.now() - t0 < ms) requestAnimationFrame(f); else fin(peor); };
  requestAnimationFrame(f);
}), [eje, ms]);

test("la tira de Meses no se centra sola con el dedo puesto, y después sí", async ({ page }) => {
  const mano = await abre(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').tap();
  const host = page.locator('.page[data-pag="gastos"]'), tira = host.locator(".gx-meses"), mes = host.locator(".gx-mes.on");
  const descentrado = () => tira.evaluate((t) => { const r = t.getBoundingClientRect(), m = t.querySelector(".gx-mes.on").getBoundingClientRect(); return Math.round(Math.abs(m.left + m.width / 2 - r.left - r.width / 2)); });
  const lleva = (ym) => host.evaluate((h, ym) => { h.scrollTop += h.querySelector(`[data-gx-day][data-gx-ym="${ym}"]`).getBoundingClientRect().top - 60; }, ym);
  // Recién llegada, la pestaña vuelve arriba: se espera a que aterrice.
  await expect(page.locator('.page-live[data-pag="gastos"]')).toBeVisible();
  await page.waitForTimeout(900);
  await host.evaluate((h) => { h.scrollTop = 600; });
  await expect(host.locator(".gx-head.compact")).toBeVisible();
  // La lista se pinta por tramos: tocar un mes de atrás la trae hasta ahí.
  await host.locator('.gx-mes[data-ym="2026-05"]').evaluate((e) => e.click());
  await expect(mes).toHaveAttribute("data-ym", "2026-05");
  await page.waitForTimeout(900);
  await lleva("2026-07");
  await page.waitForTimeout(900);
  await expect(mes).toHaveAttribute("data-ym", "2026-07");
  const b = await tira.boundingBox();
  await mano.tira(150, b.y + 22, 120, 0);
  // La lista llega a otro mes (la que venía rodando) con el dedo todavía en la tira.
  await lleva("2026-06");
  const seFue = await aparta(tira, "scrollLeft", 900);
  await expect(mes).toHaveAttribute("data-ym", "2026-06");
  expect(seFue).toBeLessThanOrEqual(1);
  await mano.suelta();
  // Suelta y quieta, vuelve a ser de la app: el siguiente cambio de mes la centra.
  await page.waitForTimeout(400);
  await lleva("2026-05");
  await expect(mes).toHaveAttribute("data-ym", "2026-05");
  await expect.poll(descentrado).toBeLessThanOrEqual(3);
  // Y tocar un mes, sin arrastrar, lo centra como siempre.
  await host.locator('.gx-mes[data-ym="2026-06"]').tap();
  await expect(mes).toHaveAttribute("data-ym", "2026-06");
  await expect.poll(descentrado).toBeLessThanOrEqual(3);
});

/* Con dos dedos, el que está fuera no cuenta: si el de la tira se levanta antes, la marca se quedaba puesta y la tira no volvía
   a centrarse. Y un toque que tiembla (iPhone manda touchmove desde el primer píxel) sigue siendo un toque. */
test("la tira de Meses vuelve a la app con otro dedo fuera, y con un toque que tiembla", async ({ page }) => {
  await abre(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').tap();
  const host = page.locator('.page[data-pag="gastos"]'), tira = host.locator(".gx-meses"), mes = host.locator(".gx-mes.on");
  const descentrado = () => tira.evaluate((t) => { const r = t.getBoundingClientRect(), m = t.querySelector(".gx-mes.on").getBoundingClientRect(); return Math.round(Math.abs(m.left + m.width / 2 - r.left - r.width / 2)); });
  await expect(page.locator('.page-live[data-pag="gastos"]')).toBeVisible();
  await page.waitForTimeout(900);
  await host.evaluate((h) => { h.scrollTop = 600; });
  await expect(host.locator(".gx-head.compact")).toBeVisible();
  // A mano: Chromium se guarda los touchmove pequeños y CDP no reparte bien dos dedos entre dos sitios.
  const dedos = (ym, modo) => host.evaluate((h, [ym, modo]) => {
    const m = h.querySelector(`.gx-mes[data-ym="${ym}"]`), r = m.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const t = (id, target, dx) => new Touch({ identifier: id, target, clientX: x + (dx || 0), clientY: y });
    const da = (tipo, el, touches, uno) => el.dispatchEvent(new TouchEvent(tipo, { bubbles: true, cancelable: true, touches, targetTouches: touches.filter((q) => q.target === el), changedTouches: [uno] }));
    const a = t(1, m), fuera = t(2, h);
    da("touchstart", m, [a], a);
    if (modo === "dos") { da("touchstart", h, [a, fuera], fuera); da("touchend", m, [fuera], a); da("touchend", h, [], fuera); }
    else { const b = t(1, m, 4); da("touchmove", m, [b], b); da("touchend", m, [], b); }
    m.click();
  }, [ym, modo]);
  for (const [ym, modo] of [["2026-05", "dos"], ["2026-07", "tiembla"], ["2026-04", "tiembla"]]) {
    await dedos(ym, modo);
    await expect(mes).toHaveAttribute("data-ym", ym);
    await expect.poll(descentrado, { message: modo + " " + ym, timeout: 3000 }).toBeLessThanOrEqual(3);
    await page.waitForTimeout(900);
  }
});

test("tocar una subcategoría cortada desliza la fila, no la salta", async ({ page }) => {
  await abre(page);
  await page.locator(".botnav-fab").tap();
  await page.getByTestId("ap-cat-bares").tap();
  const chip = page.getByTestId("ap-sub-delivery");
  await expect(chip).toBeVisible();
  await page.waitForTimeout(600);
  const pasos = await chip.evaluate((c) => new Promise((fin) => {
    const f = c.parentElement, s = [f.scrollLeft], t0 = performance.now(); c.click();
    const g = () => { s.push(f.scrollLeft); if (performance.now() - t0 < 1200) requestAnimationFrame(g); else fin(s); };
    requestAnimationFrame(g);
  }));
  const final = pasos.at(-1);
  expect(final).toBeGreaterThan(pasos[0] + 40);
  expect(pasos.filter((v) => v > pasos[0] + 2 && v < final - 2).length, "fotogramas a medio camino").toBeGreaterThan(2);
  expect(await chip.evaluate((c) => { const a = c.getBoundingClientRect(), b = c.parentElement.getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; })).toBe(true);
});

test("la respuesta del chat no se lleva la lista que tiene el dedo encima", async ({ page }) => {
  const mano = await abre(page);
  await page.locator(".page-live .ardilla").first().tap();
  const hoja = page.locator(".ch-hoja"), lista = hoja.locator(".ch-log"), resp = hoja.locator(".ch-resp");
  const pregunta = (id) => hoja.locator(`[data-pregunta="${id}"]`).tap();
  for (const [k, id] of ["dinero", "llego"].entries()) { await pregunta(id); await expect(resp).toHaveCount(k + 1); await page.waitForTimeout(900); }
  await pregunta("semana");
  const b = await lista.boundingBox();
  await mano.tira(206, b.y + 90, 0, 220);
  const seFue = await aparta(lista, "scrollTop", 2500);
  await expect(resp).toHaveCount(3);
  expect(seFue).toBeLessThanOrEqual(1);
  await mano.suelta();
  // La siguiente pregunta vuelve a llevar la lista a su respuesta.
  await page.waitForTimeout(500);
  const alto = await mide(lista, "scrollTop");
  await hoja.locator(".ch-chip[data-pregunta]").first().evaluate((e) => e.click());
  await expect(resp).toHaveCount(4);
  await expect.poll(() => mide(lista, "scrollTop")).toBeGreaterThan(alto + 100);
});
