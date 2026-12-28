import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* «VER CUÁLES HAN SUBIDO», ENTERO (24/12/2026): marcar, la página de baja, lo que queda vigilado y el aviso cuando vuelven a cobrar.
   Un aviso que no llega, o que llega dos veces, solo se ve abriendo la app. Datos inventados; reloj de las fixtures: 26/9/2026. */

const cobro = (name, day, i, amount) => ({ id: name.slice(0, 2) + i, date: `2026-${String(4 + i).padStart(2, "0")}-${day}T10:00:00Z`, amount, category: "suscripciones", merchant: name, source: "ob", ent: "trade_republic", status: "BOOK" });
const serie = (name, day, de, a) => [de, de, de, a, a, a].map((x, i) => cobro(name, day, i, x));
const base = {
  __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [], fixed: [], subsDentro: [],
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  expenses: [...serie("Netflix", "05", 13.99, 14.99), ...serie("Spotify", "09", 10.99, 11.99), ...serie("Gimnasio Roble", "02", 29.9, 32.5)],
};
// Un recibo de cada tres meses y a medias, y otra de la que el banco solo dice la pasarela.
const NUBE = [["2025-12", 60], ["2026-03", 60], ["2026-06", 72], ["2026-09", 72]].map(([m, amount], i) => ({ ...cobro("Nube Pro", "05", 0, amount), id: "nu" + i, date: m + "-05T10:00:00Z", reciboId: "r-nube" }));
const raras = {
  fixed: [{ id: "r-nube", name: "Nube Pro", amount: 36, bankAmount: 72, freq: "trimestral", months: [3, 6, 9, 12], day: 5, account: "trade_republic", category: "suscripciones" }],
  expenses: [...base.expenses, ...NUBE, ...serie("PayPal", "12", 9.99, 10.49)],
};
const plano = (s) => s.replace(/\u00a0/g, " ");
const estado = (page, k) => page.evaluate((k) => JSON.parse(JSON.stringify(MC_ASIST.st.current[k] || [])), k);
const cobra = (page, e) => page.evaluate((e) => MC_ASIST.set((s) => Object.assign({}, s, { expenses: s.expenses.concat([e]) })), e);

async function abre(page, extra = {}) {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, { ...base, ...extra, settings: { ...base.settings, ...extra.settings } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const chat = (page) => page.locator(".ch-hoja");
const boton = (page, name) => chat(page).getByRole("button", { name, exact: true });
/** Se abre la ardilla y se le pregunta en qué se va el dinero: de ahí cuelga el botón. */
async function pregunta(page) {
  if (!(await chat(page).count())) await page.locator(".ardilla").first().click();
  await chat(page).locator('[data-pregunta="dinero"]').click();
  await expect(chat(page).locator(".ch-tarj").last()).toBeVisible();
  await expect(chat(page).locator(".ch-puntos")).toHaveCount(0);
}
async function subidas(page, nombre = "Ver cuáles han subido") {
  await pregunta(page); await boton(page, nombre).last().click();
  await expect(page.getByTestId("cb-sube")).toBeVisible();
}
/** Los meses con punto, por su letra y su sitio. */
const puntos = (page) => chat(page).locator(".ch-tarj").last().locator(".ch-bc").evaluateAll((l) => l.map((e, i) => e.querySelector("u") && e.querySelector("b").textContent + (i + 1)).filter(Boolean));
const fila = (page, name) => page.getByTestId("cb-sube").getByRole("checkbox", { name: new RegExp(name) });
/** La última tarjeta: sus iconos en fila, montados uno sobre otro, el título más grande que su nota y nada fuera de la tarjeta. */
const vigilancia = (page) => chat(page).locator(".ch-tarj").last().evaluate((e) => {
  const c = e.getBoundingClientRect(), r = (x) => x.getBoundingClientRect(), ic = [...e.querySelectorAll(".ico-de, .cb-mas")], b = e.querySelector("b"), nota = e.querySelector(".ch-nota"), mal = [];
  [...ic, b, nota].forEach((x) => { if (r(x).left < c.left || r(x).right > c.right || r(x).bottom > c.bottom || x.scrollWidth > x.clientWidth + 1) mal.push(x.className + ":" + x.textContent); });
  ic.slice(1).forEach((x, i) => { const y = r(ic[i]); if (!(r(x).left < y.right && r(x).left > y.left + y.width / 2) || Math.abs(r(x).top - y.top) > 1) mal.push("icono " + (i + 1)); });
  if (r(ic[ic.length - 1]).right > r(b).left && r(ic[0]).bottom > r(b).top) mal.push("el título, sobre los iconos");
  if (parseFloat(getComputedStyle(b).fontSize) < 1.4 * parseFloat(getComputedStyle(nota).fontSize)) mal.push("título pequeño");
  return { iconos: ic.length, mas: ic[ic.length - 1].textContent.startsWith("+") ? ic[ic.length - 1].textContent : "", mal };
});
test.use({ viewport: { width: 412, height: 755 }, deviceScaleFactor: 2 });

test("marca dos, va a la página de la que se conoce, y avisa una sola vez cuando la vuelven a cobrar", async ({ page }) => {
  await abre(page);
  await subidas(page);
  const hoja = page.getByTestId("cb-sube"), quitar = page.getByTestId("cb-quitar");
  await expect(hoja.getByRole("heading")).toHaveText("Estas tres han subido");
  expect(plano(await hoja.innerText())).toContain("Son 4,60 € más al mes.");
  expect(plano(await fila(page, "Netflix").innerText())).toContain("de 13,99 € a 14,99 €, desde julio");
  // El logo es el mismo de Suscripciones; de la que no se conoce la marca, el icono de lo que es.
  await expect(fila(page, "Netflix").locator('.ico-de[data-marca="netflix"] svg')).toHaveCount(1);
  await expect(fila(page, "Gimnasio").locator('.ico-de[data-ico="cat"]')).toHaveCount(1);
  // Sin marcar nada es una frase y no un botón: parecía pulsable y no hacía nada (vídeo del 28/12/2026).
  await expect(quitar).toHaveCount(0);
  await expect(hoja.getByTestId("cb-nada")).toHaveText("Marca las que quieras quitar");
  await expect(hoja.getByRole("button", { name: "Marca las que quieras quitar" })).toHaveCount(0);
  await fila(page, "Netflix").click(); await fila(page, "Gimnasio").click(); await fila(page, "Spotify").click();
  expect(plano(await quitar.innerText())).toBe("Quitar 3 y ahorrar 59,48 € al mes");
  await fila(page, "Spotify").click();
  expect(plano(await quitar.innerText())).toBe("Quitar 2 y ahorrar 47,49 € al mes");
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
  await expect(baja).toHaveCount(0);
  const dicho = chat(page).locator(".ch-tarj").last();
  await expect(dicho).toContainText("1 en vigilancia");
  expect(await vigilancia(page)).toEqual({ iconos: 1, mas: "", mal: [] });
  await expect(dicho, "se ve sin tener que bajar").toBeInViewport({ ratio: 0.95 });
  await expect(dicho).toContainText("Netflix. Te aviso si veo un cobro parecido.");
  await expect(chat(page).locator(".ch-estado")).toHaveText("Yo vigilo");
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

test("un punto en cada mes en que subió una de la lista, y al llegar a él dice cuál", async ({ page }) => {
  // Spotify sube un mes antes que las otras dos.
  await abre(page, { expenses: [...serie("Netflix", "05", 13.99, 14.99), ...serie("Gimnasio Roble", "02", 29.9, 32.5), ...[10.99, 10.99, 11.99, 11.99, 11.99, 11.99].map((x, i) => cobro("Spotify", "09", i, x))] });
  await pregunta(page);
  expect(await puntos(page)).toEqual(["J6", "J7"]);
  const barras = chat(page).locator(".ch-barras").last(), sub = chat(page).locator(".ch-sub").last();
  await barras.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(barras).toHaveAttribute("aria-valuetext", /^julio.*, Suben (Netflix y Gimnasio Roble|Gimnasio Roble y Netflix)$/);
  await page.keyboard.press("ArrowLeft");
  await expect(sub).toHaveText("Sube Spotify");
  await expect(barras).toHaveAttribute("aria-valuetext", /^junio.*, Sube Spotify$/);
  await page.keyboard.press("ArrowLeft");
  await expect(sub).not.toContainText("Sube");
  // Los mismos meses que dice la lista del botón.
  await boton(page, "Ver cuáles han subido").click();
  const desde = (await page.getByTestId("cb-sube").getByRole("checkbox").allInnerTexts()).map((x) => x.match(/desde (\S+)/)[1]);
  expect([...new Set(desde)].sort()).toEqual(["julio", "junio"]);
});

test("lo vigilado se quita desde la hoja, y entonces ya no avisa", async ({ page }) => {
  await abre(page);
  await subidas(page);
  await fila(page, "Netflix").click(); await page.getByTestId("cb-quitar").click(); await page.getByTestId("cb-listo").click();
  await expect(page.getByTestId("cb-baja")).toHaveCount(0);
  // Desde la propia respuesta se llega a lo vigilado, y atrás devuelve al chat.
  await boton(page, "Ver lo que vigilo").click();
  await expect(page.getByTestId("cb-vigila")).toContainText("Netflix");
  await page.goBack();
  await expect(page.getByTestId("cb-vigila")).toHaveCount(0);
  await expect(chat(page)).toBeVisible();
  // Las que siguen subiendo, y debajo lo vigilado; la vigilada ya no se ofrece.
  await boton(page, "Ver cuáles han subido").click();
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
  await pregunta(page);
  await expect(boton(page, "Ver cuáles han subido")).toHaveCount(0);
  expect(await puntos(page)).toEqual([]);
  await page.goBack();
  await expect(chat(page)).toHaveCount(0);
  await page.evaluate((l) => MC_ASIST.set((s) => Object.assign({}, s, { expenses: l, settings: Object.assign({}, s.settings, { ocultarImportes: true }) })), base.expenses);
  await expect.poll(() => page.evaluate(() => DISP.oculto)).toBe(true);
  await subidas(page);
  await fila(page, "Netflix").click();
  expect(await page.getByTestId("cb-sube").innerText()).not.toMatch(/\d,\d\d/);
  await page.getByTestId("cb-quitar").click();
  expect(await page.getByTestId("cb-baja").innerText()).not.toMatch(/\d,\d\d/);
});

test("lo trimestral y a medias se dice al mes y en su parte; lo cobrado solo a nombre de PayPal también se vigila", async ({ page }) => {
  await abre(page, raras);
  await subidas(page);
  expect(plano(await fila(page, "Nube Pro").innerText())).toContain("de 30,00 € a 36,00 € cada tres meses (tu parte), desde junio");
  await fila(page, "Nube Pro").click();
  expect(plano(await page.getByTestId("cb-quitar").innerText())).toBe("Quitar 1 y ahorrar 12,00 € al mes");
  await fila(page, "PayPal").click();
  await page.getByTestId("cb-quitar").click();
  const b = (n) => page.getByTestId("cb-baja").locator(".cb-b", { hasText: n });
  await expect(b("Nube Pro").getByRole("switch")).toHaveCount(1);
  await expect(b("PayPal").getByRole("switch")).toHaveCount(1);
  await page.getByTestId("cb-listo").click();
  await expect.poll(async () => (await estado(page, "subsVigila")).map((v) => [v.nombre, v.imp]).sort()).toEqual([["Nube Pro", 72], ["PayPal", 10.49]]);
});

// Con el mes cerrado y este en blanco la respuesta habla del último con gastos; lo que ha subido sigue siendo verdad.
test("en «tu último mes con gastos» la tarjeta del súper no ofrece las suscripciones, que no lo explican", async ({ page }) => {
  const nube = [["2025-10", 60], ["2026-01", 60], ["2026-04", 72], ["2026-07", 72]].map(([m, amount], i) => ({ ...NUBE[0], id: "nv" + i, amount, date: m + "-05T10:00:00Z" }));
  await abre(page, { fixed: [{ ...raras.fixed[0], months: [1, 4, 7, 10] }], expenses: [...nube, { ...cobro("Mercado Roble", "10", 3, 31.2), category: "super" }] });
  await pregunta(page);
  await expect(chat(page).locator(".ch-resp").last()).toContainText("Tu último mes con gastos es julio");
  // La tarjeta es de Súper: ni punto ni un «cuáles» que parezca hablar del súper.
  await expect(chat(page).locator(".ch-tarj").last()).toContainText("Supermercado");
  expect(await puntos(page)).toEqual([]);
  await expect(boton(page, "Ver cuáles han subido")).toHaveCount(0);
  await expect(boton(page, "Ver suscripciones que han subido")).toHaveCount(0);
});

const super1 = [20, 20, 20, 20, 90].map((x, i) => ({ ...cobro("Mercado Roble", "10", i, x), category: "super" }));
test("lo que más sube es el súper: sin puntos ni botón por Netflix; con dos categorías, solo la de la tarjeta", async ({ page }) => {
  await abre(page, { expenses: [...serie("Netflix", "05", 13.99, 14.99), ...super1] });
  await pregunta(page);
  const barras = chat(page).locator(".ch-barras").last();
  expect(await puntos(page)).toEqual([]);
  await barras.focus(); await page.keyboard.press("ArrowLeft");
  await expect(barras).toHaveAttribute("aria-valuetext", /^julio/);
  await expect(chat(page).locator(".ch-tarj").last()).not.toContainText("Netflix");
  /* En la tarjeta del súper, «Ver suscripciones que han subido» abría Netflix, que sube céntimos y no explica el súper (vídeo del
     28/12/2026). Ir a los gastos del súper de ese mes no tiene puerta todavía: sin botón. */
  await expect(boton(page, "Ver suscripciones que han subido")).toHaveCount(0);
  await expect(chat(page).locator(".ch-tarj").last().getByRole("button")).toHaveCount(0);
  // Ahora manda Suscripciones, y Spotify, apuntada en Ocio, sube un mes antes: su punto no es de esta tarjeta.
  await page.goBack(); await expect(chat(page)).toHaveCount(0);
  const spo = [10.99, 10.99, 11.19, 11.19, 11.19, 11.19].map((x, i) => ({ ...cobro("Spotify", "09", i, x), category: "ocio" }));
  await page.evaluate((l) => MC_ASIST.set((s) => Object.assign({}, s, { expenses: l })), [...serie("Netflix", "05", 13.99, 14.99), ...spo]);
  await expect.poll(async () => (await estado(page, "expenses")).length).toBe(12);
  await pregunta(page);
  await expect(chat(page).locator(".ch-tarj").last()).toContainText("Suscripciones");
  expect(await puntos(page)).toEqual(["J7"]);
  await boton(page, "Ver cuáles han subido").click();
  await expect(fila(page, "Spotify")).toContainText("desde junio");
  await expect(fila(page, "Netflix")).toContainText("desde julio");
});
// Con UNA sola, la frase en singular; y con el lector de pantalla es texto, no un botón (vídeo del 28/12/2026).
for (const [lang, nada, quitar] of [["es", "Márcala si la quieres quitar", /^Quitar 1 /], ["en", "Tick it if you want to drop it", /^Drop 1 /], ["ca", "Marca-la si la vols treure", /^Treure'n 1 /]]) test(`sin marcar, una frase y no un botón; con una sola, en singular (${lang})`, async ({ page }) => {
  await abre(page, { settings: { lang }, expenses: serie("Netflix", "05", 13.99, 14.99) });
  await pregunta(page);
  await chat(page).locator(".ch-tarj").last().getByRole("button").last().click();
  const hoja = page.getByTestId("cb-sube");
  await expect(hoja).toBeVisible();
  await expect(hoja.getByTestId("cb-nada")).toHaveText(nada);
  await expect(hoja.getByRole("button")).toHaveCount(0);
  expect(await hoja.getByTestId("cb-nada").evaluate((e) => [e.tagName, e.parentElement.getAttribute("aria-live")])).toEqual(["P", "polite"]);
  const alto = () => hoja.locator(".cb-q").evaluate((e) => e.getBoundingClientRect().height), antes = await alto();
  await fila(page, "Netflix").click();
  await expect(page.getByTestId("cb-quitar")).toHaveText(quitar);
  expect(await alto(), "marcar no mueve nada").toBe(antes);
  await fila(page, "Netflix").click();
  await expect(hoja.getByTestId("cb-nada")).toHaveText(nada);
});
test("la tarjeta de lo que vigila: un icono por cada una, juntos, con el título grande", async ({ page }) => {
  await abre(page, raras);
  for (const [nombres, n] of [[["Netflix", "Gimnasio"], 2], [["Spotify", "Nube", "PayPal"], 3]]) {
    await subidas(page);
    for (const x of nombres) await fila(page, x).click();
    await page.getByTestId("cb-quitar").click(); await page.getByTestId("cb-listo").click();
    await expect(chat(page).locator(".ch-tarj").last()).toContainText(`${n} en vigilancia`);
    await expect(page.getByTestId("cb-baja")).toHaveCount(0); await page.waitForTimeout(600);
    expect(await vigilancia(page)).toEqual({ iconos: n, mas: "", mal: [] });
    if (process.env.CB_FOTO) await page.screenshot({ path: `${process.env.CB_FOTO}/vigila-${n}.png` });
    await page.goBack(); await expect(chat(page)).toHaveCount(0);
  }
});

for (const [lang, theme] of [["es", "light"], ["en", "green"], ["ca", "light"]]) test(`Enorme a 360: el botón de las que han subido cabe, ${lang}`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await abre(page, { settings: { theme, lang, textSize: "huge" }, expenses: serie("Netflix", "05", 13.99, 14.99) });
  await pregunta(page);
  const b = boton(page, await page.evaluate(() => t("cb_ver")));
  await b.scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
  expect(await b.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const x = r.getBoundingClientRect(), m = e.getBoundingClientRect(); return x.left >= m.left + 4 && x.right <= m.right - 4 && x.top >= m.top && x.bottom <= m.bottom && m.right <= innerWidth; })).toBe(true);
  if (process.env.CB_FOTO) await page.screenshot({ path: `${process.env.CB_FOTO}/super-${lang}.png` });
});

for (const lang of ["es", "en", "ca"]) for (const theme of ["green", "light"]) test(`Enorme a 360 cabe entero: ${lang}, ${theme}`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await abre(page, { settings: { theme, lang, textSize: "huge" }, ...raras });
  await pregunta(page);
  // El punto y su frase, con la letra más grande: dentro de la tarjeta, sin tapar la línea de encima y distinguible del fondo.
  const barras = chat(page).locator(".ch-barras").last();
  await barras.focus(); await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(500);
  const p = await chat(page).locator(".ch-tarj").last().evaluate((e) => {
    const c = e.getBoundingClientRect(), k = e.querySelector(".ch-calc").getBoundingClientRect(), s = e.querySelector(".ch-sub");
    const lum = (x) => { const m = x.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * m[0] + .7152 * m[1] + .0722 * m[2]; };
    const u = [...e.querySelectorAll(".ch-bc > u")].map((x) => ({ r: x.getBoundingClientRect(), l: lum(getComputedStyle(x).backgroundColor) })), f = lum(getComputedStyle(document.documentElement).getPropertyValue("--surface").trim().replace(/^#(..)(..)(..)$/, (_, a, b, c) => [a, b, c].map((h) => parseInt(h, 16)).join(",")));
    return { n: u.length, fuera: u.filter((x) => x.r.top < k.bottom || x.r.left < c.left || x.r.right > c.right || x.r.width < 5).length, contraste: Math.min(...u.map((x) => (Math.max(x.l, f) + .05) / (Math.min(x.l, f) + .05))), ancho: s.scrollWidth <= s.clientWidth + 1, sub: s.textContent };
  });
  expect(p, JSON.stringify(p)).toMatchObject({ n: 2, fuera: 0, ancho: true });
  expect(p.contraste).toBeGreaterThan(3);
  expect(p.sub).not.toMatch(/cb_|\{/);
  if (process.env.CB_FOTO) await page.screenshot({ path: `${process.env.CB_FOTO}/xl-${lang}-${theme}-0.png` });
  await chat(page).getByRole("button", { name: await page.evaluate(() => t("cb_ver")) }).click();
  await expect(page.getByTestId("cb-sube")).toBeVisible();
  await page.waitForTimeout(700);
  const cabe = async (id) => {
    const mal = await page.getByTestId(id).evaluate((e) => {
      const m = document.querySelector(".ch-panel").getBoundingClientRect(), r = [];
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
  // El segundo paso se ve desde su título.
  expect(await page.getByTestId("cb-baja").evaluate((e) => e.getBoundingClientRect().top >= document.querySelector(".ch-panel").getBoundingClientRect().top)).toBe(true);
  if (process.env.CB_FOTO) await page.screenshot({ path: `${process.env.CB_FOTO}/xl-${lang}-${theme}-2.png` });
  // Con cinco vigiladas: dos iconos y «+3», y nada se sale de la tarjeta.
  await page.getByTestId("cb-listo").click(); await expect(page.getByTestId("cb-baja")).toHaveCount(0); await page.waitForTimeout(600);
  expect(await vigilancia(page)).toEqual({ iconos: 3, mas: "+3", mal: [] });
  if (process.env.CB_FOTO) await page.screenshot({ path: `${process.env.CB_FOTO}/xl-${lang}-${theme}-3.png` });
});
