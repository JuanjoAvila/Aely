import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* «VER CUÁLES HAN SUBIDO», ENTERO (24/12/2026): marcar, la página de baja, lo que queda vigilado y el aviso cuando vuelven a cobrar.
   Un aviso que no llega, o que llega dos veces, solo se ve abriendo la app. Datos inventados; reloj de las fixtures: 26/9/2026.
   La hoja la pone el chat (`MC_CHAT.hoja`): aquí la sujeta un marco mínimo que cumple su contrato. */

const cobro = (name, day, i, amount) => ({ id: name.slice(0, 2) + i, date: `2026-${String(4 + i).padStart(2, "0")}-${day}T10:00:00Z`, amount, category: "suscripciones", merchant: name, source: "ob", ent: "trade_republic", status: "BOOK" });
const serie = (name, day, de, a) => [de, de, de, a, a, a].map((x, i) => cobro(name, day, i, x));
const base = {
  __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [], fixed: [], subsDentro: [],
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  expenses: [...serie("Netflix", "05", 13.99, 14.99), ...serie("Spotify", "09", 10.99, 11.99), ...serie("Gimnasio Roble", "02", 29.9, 32.5)],
};
const plano = (s) => s.replace(/\u00a0/g, " ");
const estado = (page, k) => page.evaluate((k) => JSON.parse(JSON.stringify(MC_ASIST.st.current[k] || [])), k);
const cobra = (page, e) => page.evaluate((e) => MC_ASIST.set((s) => Object.assign({}, s, { expenses: s.expenses.concat([e]) })), e);

async function abre(page, extra = {}) {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, { ...base, ...extra, settings: { ...base.settings, ...extra.settings } });
  await page.addInitScript(() => { window.__avisos = []; });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
/** El chat, con su contrato: `hoja` monta lo que le dan y `di` apunta la respuesta. Devuelve los botones de la respuesta. */
async function chat(page) {
  return page.evaluate(async () => {
    if (!window.MC_CHAT) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "chat.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    window.__dicho = []; window.__gestos = [];
    MC_CHAT.di = (r) => { window.__dicho.push(r); return true; };
    MC_CHAT.gesto = (g) => window.__gestos.push(g);
    MC_CHAT.hoja = (que) => {
      const d = document.createElement("div"); d.id = "marco"; document.body.appendChild(d);
      d.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:99999;max-height:min(640px,calc(100dvh - 110px));overflow:auto;background:var(--bg);border-radius:28px 28px 0 0;padding:20px 18px 18px";
      const raiz = ReactDOM.createRoot(d), cierra = () => { raiz.unmount(); d.remove(); };
      raiz.render(typeof que === "function" ? que(cierra) : que);
      return { cierra };
    };
    await Promise.all([trozoCarga("calendario-subs.js", "CalendarioSubs"), trozoCarga("chat-bajas.js", "cbBotones")]);
    return window.cbBotones().map((b) => b.texto);
  });
}
const toca = (page) => page.evaluate(() => { window.cbBotones()[0].fn(); });
const fila = (page, name) => page.getByTestId("cb-sube").getByRole("checkbox", { name: new RegExp(name) });
test.use({ viewport: { width: 412, height: 755 }, deviceScaleFactor: 2 });

test("marca dos, va a la página de la que se conoce, y avisa una sola vez cuando la vuelven a cobrar", async ({ page }) => {
  await abre(page);
  expect(await chat(page)).toEqual(["Ver cuáles han subido"]);
  await toca(page);
  const hoja = page.getByTestId("cb-sube"), quitar = page.getByTestId("cb-quitar");
  await expect(hoja.getByRole("heading")).toHaveText("Estas tres han subido");
  expect(plano(await hoja.innerText())).toContain("Son 4,60 € más al mes.");
  expect(plano(await fila(page, "Netflix").innerText())).toContain("de 13,99 € a 14,99 €, desde julio");
  // Sin marcar nada no pasa de aquí.
  await quitar.click();
  await expect(quitar).toHaveText("Marca al menos una");
  await fila(page, "Netflix").click(); await fila(page, "Gimnasio").click(); await fila(page, "Spotify").click();
  expect(plano(await quitar.innerText())).toBe("Quitar 3 y ahorrar 59,48 € al mes");
  await fila(page, "Spotify").click();
  expect(plano(await quitar.innerText())).toBe("Quitar 2 y ahorrar 47,49 € al mes");
  expect(await page.evaluate(() => window.__gestos)).toEqual(["", "", "contenta", ""]);
  await quitar.click();

  const baja = page.getByTestId("cb-baja");
  await expect(baja.getByRole("heading")).toHaveText("Las bajas las das tú");
  const webs = baja.getByRole("link");
  await expect(webs).toHaveCount(1);
  await expect(webs).toHaveAttribute("href", "https://www.netflix.com/cancelplan");
  await expect(webs).toHaveAttribute("rel", "noopener noreferrer");
  await expect(baja.locator(".cb-b", { hasText: "Gimnasio" })).toContainText("La baja se da desde su web, en tu cuenta.");
  await baja.locator(".cb-b", { hasText: "Gimnasio" }).getByRole("switch").click();
  await expect(page.getByTestId("cb-listo")).toHaveText("Listo, vigila una");
  await page.getByTestId("cb-listo").click();
  await expect(page.locator("#marco")).toHaveCount(0);
  const dicho = await page.evaluate(() => window.__dicho.map((r) => [r.estado, r.tarjeta.titulo, r.tarjeta.nota, r.tarjeta.botones.length]));
  expect(dicho).toEqual([["Yo vigilo", "1 en vigilancia", "Netflix. Si te la vuelven a cobrar, te aviso.", 1]]);
  expect((await estado(page, "subsVigila")).map((v) => v.nombre)).toEqual(["Netflix"]);

  // El cargo del mes que viene, y otro que aún está retenido: avisa el firme, y solo una vez aunque se vuelva a abrir.
  await cobra(page, { ...cobro("Netflix", "05", 6, 14.99), id: "ret", obPending: true });
  await page.waitForTimeout(4500);
  expect(await estado(page, "subsAvisado")).toEqual([]);
  await cobra(page, { ...cobro("Netflix", "06", 6, 14.99), id: "otra-vez" });
  await expect(page.getByText(/Netflix te ha vuelto a cobrar: 14,99/)).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await estado(page, "subsAvisado")).length).toBe(1);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.waitForTimeout(6000);
  await expect(page.getByText(/te ha vuelto a cobrar/)).toHaveCount(0);
  expect((await estado(page, "subsVigila")).length).toBe(1);
  expect((await estado(page, "subsAvisado")).length).toBe(1);
});

test("lo vigilado se quita desde la hoja, y entonces ya no avisa", async ({ page }) => {
  await abre(page);
  await chat(page); await toca(page);
  await fila(page, "Netflix").click(); await page.getByTestId("cb-quitar").click(); await page.getByTestId("cb-listo").click();
  // Las que siguen subiendo, y debajo lo vigilado; la vigilada ya no se ofrece.
  await toca(page);
  await expect(page.getByTestId("cb-sube").getByRole("checkbox")).toHaveCount(2);
  const sigue = page.getByTestId("cb-sigue");
  await expect(sigue).toHaveAttribute("aria-checked", "true");
  await sigue.click(); await expect.poll(async () => (await estado(page, "subsVigila")).length).toBe(0);
  await sigue.click(); await expect.poll(async () => (await estado(page, "subsVigila")).length).toBe(1);
  await sigue.click(); await expect.poll(async () => (await estado(page, "subsVigila")).length).toBe(0);
  await cobra(page, { ...cobro("Netflix", "06", 6, 14.99), id: "otra-vez" });
  await page.waitForTimeout(5000);
  expect(await estado(page, "subsAvisado")).toEqual([]);
  await expect(page.getByText(/te ha vuelto a cobrar/)).toHaveCount(0);
});

test("sin subidas no ofrece nada, y con los importes ocultos no enseña ninguno", async ({ page }) => {
  await abre(page, { expenses: serie("Netflix", "05", 14.99, 14.99) });
  expect(await chat(page)).toEqual([]);
  await page.evaluate((l) => MC_ASIST.set((s) => Object.assign({}, s, { expenses: l })), base.expenses);
  await page.evaluate(() => { DISP.oculto = true; });
  await toca(page);
  await fila(page, "Netflix").click();
  expect(await page.getByTestId("cb-sube").innerText()).not.toMatch(/\d,\d\d/);
  await page.getByTestId("cb-quitar").click();
  expect(await page.getByTestId("cb-baja").innerText()).not.toMatch(/\d,\d\d/);
});

for (const lang of ["es", "en", "ca"]) for (const theme of ["green", "light"]) test(`Enorme a 360 cabe entero: ${lang}, ${theme}`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await abre(page, { settings: { theme, lang, textSize: "huge" } });
  await chat(page); await toca(page);
  const cabe = async (id) => {
    const mal = await page.getByTestId(id).evaluate((e) => {
      const m = document.getElementById("marco").getBoundingClientRect(), r = [];
      e.querySelectorAll("button,a,h2,p,.cb-n,.cb-n span,.cb-i,.cb-t").forEach((x) => { const b = x.getBoundingClientRect(); if (b.right > m.right + 1 || b.left < m.left - 1 || x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== "inline") r.push(x.className + ":" + x.textContent.slice(0, 40)); });
      return r;
    });
    expect(mal).toEqual([]);
    expect(await page.getByTestId(id).innerText()).not.toMatch(/cb_|\{|undefined|\*\*/);
  };
  await cabe("cb-sube");
  if (process.env.CB_FOTO) await page.screenshot({ path: `${process.env.CB_FOTO}/xl-${lang}-${theme}-1.png` });
  for (const b of await page.getByRole("checkbox").all()) await b.click();
  await cabe("cb-sube");
  await page.getByTestId("cb-quitar").click();
  await cabe("cb-baja");
  if (process.env.CB_FOTO) await page.screenshot({ path: `${process.env.CB_FOTO}/xl-${lang}-${theme}-2.png` });
});
