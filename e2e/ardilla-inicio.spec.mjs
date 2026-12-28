import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* LA ARDILLA DE INICIO (22/12/2026): el botón de «Pregúntame», en el mismo círculo que las iniciales, y el globito que
   la presenta la primera vez. Se mira lo pintado y no cuántas imágenes hay ni cuánto miden, porque el dibujo va a
   moverse; por eso se mide con «reducir movimiento». Lo que se rompería sin que nadie avisara: que el globito pise
   una cifra con la letra «Enorme», que asome encima de la guía o que vuelva a salir en cada arranque. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 }, contextOptions: { reducedMotion: "reduce" } });

const DICE = { es: ["Pregúntame", "Pregúntame lo que quieras"], en: ["Ask me", "Ask me anything"], ca: ["Pregunta’m", "Pregunta’m el que vulguis"] };
const CUENTA = { accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }] };
const VACIA = { accounts: [], expenses: [], obAccounts: [], investments: [], assets: [], debts: [], budget: 0, history: [] };
const BANCO_CAIDO = { ...CUENTA, hasBankLink: true, bankIssues: [{ aspsp: "CaixaBank", ent: "caixabank", kind: "expired" }] };
const MES_CERRADO = { ...CUENTA, expenses: [{ id: "g1", date: "2026-12-04T10:00:00.000Z", amount: 100, merchant: "Tienda inventada", category: "ropa", ent: "caixabank" }] };

const ardilla = (page) => page.locator(".page-live .ardilla");
const iniciales = (page) => page.locator(".page-live .v4-avatar");
const globito = (page) => page.locator(".globito");
const hoja = (page) => page.getByRole("dialog", { name: "Pregúntame" });
const visto = (page) => page.evaluate(() => mcLoadRaw(mcStateKey()).settings.globito);

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function abre(page, estado = CUENTA, settings = {}) {
  await seedLoggedInDashboard(page, { ...estado, settings: { autoPrices: false, theme: "green", lang: "es", globito: false, ...settings } });
  await page.goto("/");
  await lista(page);
}
/* Apunta desde el primer instante si el globito asoma antes de irse la pantalla de carga y cuántas veces entra en la
   página: cada entrada es una vez que lo dice el lector de pantalla. */
const vigila = (page) => page.addInitScript(() => {
  window.__globito = { pronto: false, veces: 0 };
  new MutationObserver((cambios) => {
    for (const c of cambios) for (const n of c.addedNodes) if (n.matches && (n.matches(".globito") || n.querySelector(".globito"))) {
      window.__globito.veces++;
      if (!window.__mcSplashGone) window.__globito.pronto = true;
    }
  }).observe(document, { childList: true, subtree: true });
});
/* Los cuatro bordes de un dedo de 44 px puesto en el centro del botón: ¿caen todos en él? */
const dedo = (boton) => boton.evaluate((el) => {
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  return [[-21.5, 0], [21.5, 0], [0, -21.5], [0, 21.5]].every(([dx, dy]) => el.contains(document.elementFromPoint(x + dx, y + dy)));
});
/* Lo que se ve dentro del círculo: cuánto ocupa el dibujo claro, cuánto se va del centro y lo claro que es el fondo. */
async function pintado(page) {
  const png = PNG.sync.read(await ardilla(page).screenshot({ animations: "disabled" })), w = png.width, h = png.height;
  const luz = (x, y) => { const i = (Math.floor(y) * w + Math.floor(x)) * 4; return (png.data[i] + png.data[i + 1] + png.data[i + 2]) / 3; };
  let x0 = w, x1 = 0, y0 = h, y1 = 0, claros = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Fuera del círculo asoma la pantalla, que en claro también es blanca.
    if (Math.hypot(x - w / 2, y - h / 2) > w * 0.45 || luz(x, y) < 200) continue;
    claros++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { ocupa: claros / (w * h), desvio: Math.max(Math.abs(x0 + x1 + 1 - w), Math.abs(y0 + y1 + 1 - h)) / 2 / w,
    fondo: Math.max(luz(w / 2, h * 0.07), luz(w / 2, h * 0.93), luz(w * 0.07, h / 2), luz(w * 0.93, h / 2)) };
}
async function seVe(page) {
  await expect.poll(async () => (await pintado(page)).ocupa, "el dibujo se ve").toBeGreaterThan(0.12);
  const p = await pintado(page);
  expect(p.desvio, "centrada en el círculo").toBeLessThan(0.03);
  expect(p.fondo, "blanca sobre un círculo oscuro").toBeLessThan(60);
}

for (const theme of ["green", "light"]) {
  test(`la ardilla va centrada en un círculo como el de las iniciales y abre «Pregúntame» · ${theme}`, async ({ page }) => {
    await abre(page, CUENTA, { theme, globito: true });
    const [a, i] = [await ardilla(page).boundingBox(), await iniciales(page).boundingBox()];
    expect([a.width, a.height, a.y]).toEqual([i.width, i.height, i.y]);
    expect(i.x - a.x - a.width, "a su izquierda, con el hueco de siempre").toBeCloseTo(8, 1);
    await seVe(page);
    // Un solo botón se llama así, y el dibujo no añade otro nombre.
    await expect(page.getByRole("button", { name: "Pregúntame", exact: true })).toHaveClass("ardilla");
    await expect(ardilla(page).locator("img:not([alt=''])")).toHaveCount(0);
    await ardilla(page).tap();
    await expect(hoja(page)).toBeVisible();
  });
}

for (const [caso, lang, textSize, estado, hoy] of [
  ["con datos", "es", "small", CUENTA],
  ["con datos", "es", "huge", CUENTA],
  ["sin nada", "en", "huge", VACIA],
  ["un banco caído", "ca", "huge", BANCO_CAIDO],
  ["mes cerrado", "ca", "small", MES_CERRADO, "2027-01-02T12:00:00Z"],
]) {
  test(`el globito se lee entero a 360 sin pisar ni mover nada · ${caso} · ${lang} · ${textSize}`, async ({ page }) => {
    if (hoy) await page.clock.install({ time: new Date(hoy) });
    await abre(page, estado, { lang, textSize });
    await expect(globito(page)).toHaveText(DICE[lang][1]);
    await expect(page.getByRole("button", { name: DICE[lang][0], exact: true })).toHaveClass("ardilla");
    // El texto de alrededor se mide renglón a renglón: las cajas son más anchas que lo escrito.
    const m = await globito(page).evaluate((el) => {
      const g = el.getBoundingClientRect(), r = document.createRange(), pisa = [];
      const cruza = (q) => q.right > g.left && q.left < g.right && q.bottom > g.top && q.top < g.bottom;
      const w = document.createTreeWalker(el.closest(".v4-inicio"), NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        r.selectNodeContents(w.currentNode);
        if (!el.contains(w.currentNode) && [...r.getClientRects()].some(cruza)) pisa.push(w.currentNode.data);
      }
      for (const b of document.querySelectorAll(".page-live .ardilla, .page-live .v4-avatar")) if (cruza(b.getBoundingClientRect())) pisa.push(b.className);
      r.selectNodeContents(el);
      const t = r.getBoundingClientRect();
      return { pisa, renglones: r.getClientRects().length, dentro: g.left >= 0 && g.right <= innerWidth && t.left >= g.left && t.right <= g.right,
        encima: [t.left + 1, (t.left + t.right) / 2, t.right - 1].every((x) => document.elementFromPoint(x, (t.top + t.bottom) / 2) === el) };
    });
    expect(m).toEqual({ pisa: [], renglones: 1, dentro: true, encima: true });
    expect([await dedo(ardilla(page)), await dedo(iniciales(page))], "44 px de dedo con el globito puesto").toEqual([true, true]);
    const sitios = () => page.locator(".page-live .v4-inicio").evaluate((el) => [...el.children, ...el.firstElementChild.children]
      .filter((x) => !x.matches(".globito")).map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(" "); }));
    const antes = await sitios();
    await globito(page).tap();
    await expect(globito(page)).toHaveCount(0);
    expect(await sitios(), "nada cambia de sitio al irse").toEqual(antes);
  });
}

test("el globito espera a que se vaya la pantalla de carga y se dice una sola vez", async ({ page }) => {
  await vigila(page);
  // Sin red el arranque no espera a la nube: es cuando podría salir con la carga aún puesta.
  await page.addInitScript(() => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false }));
  await abre(page);
  await expect(page.locator("[aria-live=polite]").filter({ hasText: DICE.es[1] })).toHaveCount(1);
  for (const tour of ["gastos", "inicio"]) await page.locator(`.botnav-tab[data-tour="${tour}"]`).tap();
  await expect(ardilla(page)).toBeInViewport();
  await expect(globito(page)).toBeVisible();
  // Tapar los importes repinta Inicio: con el globito ya puesto, no debe volver a entrar (ni a leerse).
  await page.locator('[data-tour="hero-amt"]').tap();
  await expect(page.locator('[data-tour="hero-amt"]')).toHaveAttribute("aria-label", "Enseñar importes");
  expect(await page.evaluate(() => window.__globito)).toEqual({ pronto: false, veces: 1 });
});

test("con la guía inicial no sale, y al acabarla sí", async ({ page }) => {
  await vigila(page);
  await abre(page, { ...CUENTA, tourSeen: false });
  await expect(page.locator(".tt.guia .boc-b button").last()).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => window.__globito.veces)).toBe(0);
  await page.locator(".tt.guia .boc-b button").last().tap();
  await expect(globito(page)).toBeVisible();
});

test("queda debajo de una hoja abierta", async ({ page }) => {
  await abre(page);
  const { x, y, width, height } = await globito(page).boundingBox();
  await page.locator(".botnav-fab").tap();
  await expect(page.locator(".v4-keys")).toBeVisible();
  expect(await page.evaluate(([cx, cy]) => !!document.elementFromPoint(cx, cy).closest(".v4-inicio"), [x + width / 2, y + height / 2])).toBe(false);
});

test("tocarlo solo lo cierra y no vuelve; si nadie lo toca, sigue ahí al volver a abrir", async ({ page }) => {
  await vigila(page);
  await page.addInitScript(() => { window.__abre = 0; window.addEventListener("mc-open-help", () => window.__abre++); });
  await abre(page, { ...CUENTA, __seedOnce: true }); // sin esto la recarga vuelve a sembrar
  await expect(globito(page)).toBeVisible();
  expect(await visto(page)).toBe(false);
  await page.reload();
  await lista(page);
  await globito(page).tap();
  await expect(globito(page)).toHaveCount(0);
  await expect.poll(() => visto(page)).toBe(true);
  expect(await page.evaluate(() => window.__abre), "no abre «Pregúntame»").toBe(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await lista(page);
  await expect(page.locator(".page-live [data-tour=hero-amt]")).toContainText("1.234,56");
  expect(await page.evaluate(() => window.__globito.veces)).toBe(0);
});

test("tocar la ardilla abre «Pregúntame» y da el globito por visto", async ({ page }) => {
  await abre(page);
  await expect(globito(page)).toBeVisible();
  await ardilla(page).tap();
  await expect(hoja(page)).toBeVisible();
  await expect(globito(page)).toHaveCount(0);
  await expect.poll(() => visto(page)).toBe(true);
});

test("la ardilla se ve también sin conexión", async ({ page, context }) => {
  await abre(page);
  await expect.poll(() => page.evaluate(async () => !!(navigator.serviceWorker.controller && await caches.match("./") && await caches.match("./ardilla-cuerpo.webp") && await caches.match("./ardilla-cola.webp"))), { timeout: 30_000 }).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await lista(page);
  await seVe(page);
});
