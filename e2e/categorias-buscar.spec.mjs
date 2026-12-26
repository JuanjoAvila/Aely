import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosSeccion, gastosRoot } from "./fixtures.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { ES_INLINE } from "../scripts/i18n-bundle.mjs";

/* BUSCAR UNA CATEGORÍA ESCRIBIENDO (23/12/2026). «Medicinas» o «un café» estaban, pero dentro de Salud y de Bares:
   quien no lo sabía no las encontraba. Aquí se escriben en Apuntar, en Modificar y en el catálogo, y se comprueba
   lo que queda guardado; y con el teclado encima, que los resultados se ven y se tocan. Datos inventados. */
test.use({ hasTouch: true, isMobile: true });
const CAPT = process.env.CATBUSCA_CAPTURAS || "";
const W = 360, H = 792, TECLADO = 299;
const gasto = (id, merchant, category, amount, dia = 22) => ({ id, merchant, category, amount, date: `2026-09-${dia}T12:00:00Z`, source: "manual", ent: "trade_republic" });
const GASTOS = [gasto("f1", "Farmacia Antigua", "salud", 9.7), gasto("x1", "Comercio Inventado", "otros", 6), gasto("b1", "Bar Inventado", "bares", 8, 21)];

async function arranca(page, lang = "es", ajustes = {}, estado = {}, url = "/") {
  await page.setViewportSize({ width: W, height: H });
  await installFixtureClock(page);
  await page.addInitScript(() => {
    const vv = new EventTarget(); let kb = 0;
    Object.defineProperties(vv, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth },
      offsetTop: { value: 0 }, offsetLeft: { value: 0 }, scale: { value: 1 } });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    // Como en el APK: el teclado va encima, la ventana no encoge y Chrome solo avisa por visualViewport.
    window.__teclado = (alto) => {
      let k = document.getElementById("__kb");
      if (!k) { k = document.createElement("div"); k.id = "__kb"; document.documentElement.appendChild(k); }
      k.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:2147483646;pointer-events:none;background:#2b2d36;height:" + alto + "px";
      kb = alto; vv.dispatchEvent(new Event("resize"));
    };
  });
  await seedLoggedInDashboard(page, { __seedOnce: true, budget: 500, expenses: GASTOS,
    accounts: [{ id: "d", ent: "trade_republic", name: "Diario", value: 2000, role: "diario", spendFrom: true }],
    settings: Object.assign({ lang, autoPrices: false, expenseBanks: ["trade_republic"], gTotalMode: "split" }, ajustes), ...estado });
  await page.goto(url); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);
  await page.waitForFunction(() => !document.getElementById("mc-load"));
}
const hoja = (page) => page.locator(".v4-ficha-cat-sheet");
const busca = (page) => hoja(page).locator('[data-testid="cat-busca"]');
const res = (page, id) => hoja(page).locator(`[data-testid="cat-res-${id}"]`);
const foto = async (page, n) => { if (CAPT) { await page.waitForTimeout(450); await page.screenshot({ path: `${CAPT}/${n}.png` }); } };
const guardado = (page) => page.evaluate(() => { const s = mcLoadRaw("micartera_v3");
  return { cats: Object.fromEntries(s.expenses.map((e) => [e.merchant, e.category])), subs: Object.fromEntries(s.expenses.map((e) => [e.merchant, subOf(e, s)])) }; });
async function apuntar(page) {
  await page.locator(".botnav-fab").click();
  const s = page.locator(".v4-exp-sheet"); await expect(s).toBeVisible();
  return s;
}

test("Apuntar: «podólogo» pone Salud y Podología, a la vista, y se guarda", async ({ page }) => {
  await arranca(page);
  const s = await apuntar(page);
  await s.locator(".v4-exp-name").fill("Consulta Inventada"); await s.locator(".v4-exp-name").press("Enter");
  await s.locator('[data-testid="ap-cat-more"]').click();
  await busca(page).fill("podólogo");
  await expect(hoja(page).locator(".gx-cat")).toHaveCount(1);
  await res(page, "podologia").click();
  await expect(hoja(page)).toHaveCount(0);
  const chip = s.locator('[data-testid="ap-sub-podologia"]');
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  // Es de las últimas de la fila: elegida desde el buscador tiene que verse entera sin arrastrar.
  await expect.poll(() => chip.evaluate((c) => { const a = c.getBoundingClientRect(), f = c.parentElement.getBoundingClientRect(); return a.left >= f.left - 0.5 && a.right <= f.right + 0.5; })).toBe(true);
  for (const d of "12") await s.locator(".v4-keys").getByRole("button", { name: d, exact: true }).click();
  await foto(page, "apuntar-podologia");
  await s.locator(".v4-cta").click(); await expect(s).toHaveCount(0);
  const g = await guardado(page);
  expect(g.cats["Consulta Inventada"]).toBe("salud");
  // Lo que ya estaba guardado no se reclasifica, aunque su nombre lo diga.
  expect(g.subs).toEqual({ "Consulta Inventada": "podologia", "Farmacia Antigua": null, "Comercio Inventado": null, "Bar Inventado": null });
});

test("Apuntar: el nombre no pone ninguna de dentro; cambiar de principal limpia la elegida", async ({ page }) => {
  await arranca(page);
  const s = await apuntar(page), nombre = s.locator(".v4-exp-name");
  await nombre.fill("Bar Nuevo"); await nombre.press("Enter");
  await expect(s.locator('[data-testid="ap-sub-none"]')).toHaveAttribute("aria-pressed", "true");
  const elige = async (q, id) => { await s.locator('[data-testid="ap-cat-more"]').click(); await busca(page).fill(q); await res(page, id).click(); await expect(hoja(page)).toHaveCount(0); };
  await elige("cañas", "tapas"); await expect(s.locator('[data-testid="ap-sub-tapas"]')).toHaveAttribute("aria-pressed", "true");
  await elige("salud", "salud"); await expect(s.locator('[data-testid="ap-sub-none"]')).toHaveAttribute("aria-pressed", "true");
  await elige("bares", "bares"); await expect(s.locator('[data-testid="ap-sub-none"]')).toHaveAttribute("aria-pressed", "true");
  await s.locator(".v4-keys").getByRole("button", { name: "5", exact: true }).click();
  await s.locator(".v4-cta").click(); await expect(s).toHaveCount(0);
  const g = await guardado(page);
  expect([g.cats["Bar Nuevo"], g.subs["Bar Nuevo"]]).toEqual(["bares", null]);
});

test("Modificar: «un café» cambia ese gasto y ninguno más", async ({ page }) => {
  await arranca(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosRoot(page).locator(".nm").filter({ hasText: "Comercio Inventado" }).click();
  await page.locator('[data-testid="exp"] [data-testid="exp-cat-more"]').click();
  await busca(page).fill("un café");
  await expect(hoja(page).locator(".gx-cat").first()).toHaveAttribute("data-testid", "cat-res-cafe");
  await res(page, "cafe").click();
  await expect(page.locator('[data-testid="exp-sub-cafe"]')).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => guardado(page)).toEqual({
    cats: { "Farmacia Antigua": "salud", "Comercio Inventado": "bares", "Bar Inventado": "bares" },
    subs: { "Farmacia Antigua": null, "Comercio Inventado": "cafe", "Bar Inventado": null } });
});

/* Con una operación de verdad a medias sobre ese gasto (la nube aún no ha contestado) la principal no se puede cambiar:
   la de dentro tampoco, o se perdía la que había. Al contestar, elegir vuelve a poner las dos. */
for (const op of ["banco", "retirada"]) test(`Modificar: con ${op === "banco" ? "un cambio de banco" : "una retirada"} a medias, elegir «café» no toca nada`, async ({ page }) => {
  const ob = op === "retirada", id = "550e8400-e29b-41d4-a716-446655440000", ent = ob ? "caixabank" : "trade_republic";
  const fila = Object.assign(gasto(id, "Botica Inventada", "salud", 31), { ent, source: ob ? "ob" : "manual" });
  await arranca(page, "es", { expenseBanks: [ent] }, { expenses: [fila], subcats: { ["2026-09-22|31|Botica Inventada" + (ob ? "" : "|" + id)]: "farmacia" },
    accounts: [{ id: "d", ent, name: "Diario", value: 2000, role: "diario", spendFrom: true }],
    __cloudRows: { expenses: [{ id, user_id: "e2e-user", fecha: fila.date, comercio: fila.merchant, importe: 31, cat: "salud", source: ob ? "ob:caixabank" : "manual:trade_republic" }] } });
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosRoot(page).locator(".nm").filter({ hasText: "Botica Inventada" }).click();
  const ficha = page.getByTestId("exp", { exact: true });
  await expect(ficha.locator('[data-testid="exp-sub-farmacia"]')).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => { window.__e2eExpenseDeferUpdate = true; });
  if (ob) { await ficha.getByTestId("exp-withdrawal").click(); await page.locator(".askback .btn-primary").click(); }
  else await ficha.getByTestId("exp-efectivo").click();
  await page.waitForFunction(() => !!window.__e2eCompleteExpenseUpdate, null, { timeout: 15_000 });
  // Al reabrir, la hoja pinta un instante lo buscado antes y luego lo vacía: escribir lo mismo en ese instante no cambia nada y se queda sin resultados.
  const eligeCafe = async () => { await ficha.locator('[data-testid="exp-cat-more"]').click(); await expect(busca(page)).toHaveValue(""); await busca(page).fill("café"); await res(page, "cafe").click(); await expect(hoja(page)).toHaveCount(0); };
  const antes = { cats: { "Botica Inventada": "salud" }, subs: { "Botica Inventada": "farmacia" } };
  await eligeCafe(); await page.waitForTimeout(700);
  expect(await guardado(page)).toEqual(antes);
  await expect(ficha.locator('[data-testid="exp-sub-farmacia"]')).toHaveAttribute("aria-pressed", "true");
  await foto(page, `a-medias-${op}`);
  await page.evaluate(() => { window.__e2eExpenseDeferUpdate = false; window.__e2eCompleteExpenseUpdate(); });
  if (ob) { await expect.poll(async () => (await guardado(page)).cats["Botica Inventada"]).toBe("traspaso"); return; }
  await expect.poll(() => page.evaluate(() => mcLoadRaw("micartera_v3").expenses[0].ent)).not.toBe("trade_republic");
  expect(await guardado(page)).toEqual(antes);
  await eligeCafe();
  await expect.poll(() => guardado(page)).toEqual({ cats: { "Botica Inventada": "bares" }, subs: { "Botica Inventada": "cafe" } });
});

/* Como lo deja un móvil sin actualizar tras corregir el importe: en la clave la que él conoce, y la marca. */
test("Podología se sigue viendo tras corregir el gasto en un móvil sin actualizar, y al quitarla no vuelve", async ({ page }) => {
  await arranca(page, "es", {}, { expenses: [gasto("p1", "Consulta Inventada", "salud", 32)], subcats: { "2026-09-22|32|Consulta Inventada|p1": "medico", "#p1": "podologia" } });
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  const abre = () => gastosRoot(page).locator(".nm").filter({ hasText: "Consulta Inventada" }).click();
  await abre();
  const ficha = page.getByTestId("exp", { exact: true }), chip = ficha.locator('[data-testid="exp-sub-podologia"]');
  await expect(chip).toHaveAttribute("aria-pressed", "true"); await foto(page, "tras-corregir");
  await ficha.locator('[data-testid="exp-sub-none"]').click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => page.evaluate(() => mcLoadRaw("micartera_v3").subcats)).toEqual({});
  await page.reload(); await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator('.botnav-tab[data-tour="gastos"]').click(); await abre();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
});

test("Catálogo: buscar «medicinas» filtra por esa, y sin resultado lo dice", async ({ page }) => {
  await arranca(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosSeccion(page, "cats");
  await gastosRoot(page).locator('[data-testid="gastos-cats-todas"]').click();
  await busca(page).fill("qwxz");
  await expect(hoja(page).locator('[data-testid="cat-res-nada"]')).toContainText("qwxz");
  await busca(page).fill("medicinas");
  await res(page, "farmacia").click();
  await expect(hoja(page)).toHaveCount(0);
  await expect(gastosRoot(page).locator('[data-testid="gastos-filtro-cat"]')).toContainText("Salud › Farmacia y medicinas");
});

/* El teclado abierto, en los tres idiomas, claro y oscuro, y con la letra más grande y la más pequeña. */
for (const [lang, theme, textSize, texto, id] of [["es", "green", "normal", "medicinas", "farmacia"], ["en", "light", "normal", "podiatrist", "podologia"],
  ["ca", "green", "huge", "esmorzar", "cafe"], ["es", "light", "huge", "cañas", "tapas"], ["es", "light", "small", "parafarmacia", "parafarmacia"]]) {
  test(`${lang} ${theme} ${textSize}: con el teclado abierto se ven la caja y los resultados`, async ({ page }) => {
    await arranca(page, lang, { theme, textSize });
    const s = await apuntar(page);
    await s.locator('[data-testid="ap-cat-more"]').click();
    await expect(busca(page)).toBeVisible(); await page.waitForTimeout(500);
    await foto(page, `${lang}-${theme}-${textSize}-1-todas`);
    await busca(page).click(); await page.evaluate((k) => window.__teclado(k), TECLADO);
    await busca(page).fill(texto); await expect(res(page, id)).toBeVisible(); await page.waitForTimeout(400);
    await foto(page, `${lang}-${theme}-${textSize}-2-teclado`);
    const m = await page.evaluate((id) => {
      const c = (q) => document.querySelector(".v4-ficha-cat-sheet " + q), r = c(`[data-testid="cat-res-${id}"]`), a = r.getBoundingClientRect(), b = c('[data-testid="cat-busca"]').getBoundingClientRect();
      const h = document.querySelector(".v4-ficha-cat-sheet"), n = r.querySelector(".v4-gastos-cat-name");
      return { hasta: visualViewport.height, res: a.bottom, alto: a.height, caja: b.top, hojaAbajo: h.getBoundingClientRect().bottom, hojaArriba: h.getBoundingClientRect().top,
        toca: r.contains(document.elementFromPoint(a.left + a.width / 2, a.bottom - 3)), cortado: n.scrollWidth > n.clientWidth + 1, ancho: h.scrollWidth - h.clientWidth };
    }, id);
    expect(m.res, "el resultado queda por encima del teclado").toBeLessThanOrEqual(m.hasta);
    expect(m.toca, "y se toca").toBe(true);
    expect(m.alto).toBeGreaterThanOrEqual(40);
    expect(m.caja).toBeGreaterThanOrEqual(Math.max(0, m.hojaArriba));
    expect(Math.abs(m.hojaAbajo - m.hasta), "la hoja va pegada al teclado").toBeLessThanOrEqual(1.5);
    expect([m.cortado, m.ancho]).toEqual([false, 0]);
    // Una letra que casa con muchas: la última también se alcanza por encima del teclado.
    await busca(page).fill("c"); const ultima = hoja(page).locator(".gx-cat").last();
    await ultima.scrollIntoViewIfNeeded(); await page.waitForTimeout(150);
    expect(await ultima.evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(m.hasta);
    expect(await busca(page).evaluate((e) => { const b = e.getBoundingClientRect(); return e === document.elementFromPoint(b.left + 20, b.top + b.height / 2); }), "la caja sigue a mano al bajar").toBe(true);
    // Su sombra tapa 8 px: más separada del borde de la hoja, las filas asomarían por encima.
    expect(await hoja(page).evaluate((h) => (h.querySelector(".cat-busca").getBoundingClientRect().top - h.getBoundingClientRect().top) / (parseFloat(getComputedStyle(document.body).zoom) || 1))).toBeLessThanOrEqual(9.5);
    await foto(page, `${lang}-${theme}-${textSize}-3-ultima`);
  });
}

/* La página ya es la nueva y los idiomas guardados, los de la 4.26.335, con el service worker de verdad y sin red. Desde
   que portada e idiomas salen del mismo paquete (23/12/2026) solo pasa si el servidor da idiomas atrasados al instalar.
   Se publica así, y no tocando la caché a mano: ese paquete no se corrige por detrás, lo cambia entero la versión siguiente. */
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const DE_ANTES = { es: "Farmacia", en: "Pharmacy", ca: "Farmàcia" };
async function servidor() {
  const raiz = path.resolve("public"), s = { siguiente: false };
  const srv = http.createServer((req, r) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); if (ruta.endsWith("/")) ruta += "index.html";
    const f = path.join(raiz, ruta), idioma = (ruta.match(/^\/i18n\/(es|en|ca)\.json$/) || [])[1];
    if (!f.startsWith(raiz) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
    let cuerpo = fs.readFileSync(f);
    if (idioma && !s.siguiente) { const d = JSON.parse(cuerpo); delete d.cat_sinonimos; d.sub_farmacia = DE_ANTES[idioma]; cuerpo = JSON.stringify(d); }
    if (ruta === "/sw.js" && s.siguiente) cuerpo = cuerpo.toString("utf8").replace(/const VERSION = "[^"]+";/, 'const VERSION = "9.99.999-idiomas";');
    r.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); r.end(cuerpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`;
  s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}
const workers = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration();
  return r ? [r.installing, r.waiting, r.active].filter(Boolean).map((w) => w.state).join() + (navigator.serviceWorker.controller ? "" : " sin mando") : ""; });
for (const [lang, ahora, texto] of [["es", "Farmacia y medicinas", "medicinas"], ["en", "Pharmacy & medicines", "medicines"], ["ca", "Farmàcia i medicines", "medicaments"]]) {
  test(`${lang}: con los idiomas de antes y sin red se busca igual y no sale ninguna clave; luego se cura solo`, async ({ context }) => {
    test.setTimeout(90_000);
    const srv = await servidor(), antes = DE_ANTES[lang];
    try {
    const page = await context.newPage(); await arranca(page, lang, {}, {}, srv.url);
    await expect.poll(() => workers(page), { timeout: 30_000 }).toBe("activated");
    await context.setOffline(true); await page.reload(); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);
    await page.waitForFunction(() => !document.getElementById("mc-load"));
    // En castellano los sinónimos pueden venir dentro de la página (`ES_INLINE`); el nombre de antes solo sale de los idiomas guardados.
    const banco = await page.evaluate(() => ({ nombre: LANG[CURLANG].sub_farmacia, sinonimos: LANG[CURLANG].cat_sinonimos !== undefined }));
    expect(banco, "el banco de pruebas sí tiene los de antes").toEqual({ nombre: antes, sinonimos: lang === "es" && ES_INLINE.includes("cat_sinonimos") });
    let s = await apuntar(page); await s.locator('[data-testid="ap-cat-more"]').click();
    await busca(page).fill(texto); await expect(res(page, "farmacia")).toContainText(antes);
    await busca(page).fill("tap"); await expect(res(page, "tapas")).toBeVisible();
    await busca(page).fill("pod"); await expect(res(page, "podologia")).toBeVisible(); await foto(page, `${lang}-idiomas-de-antes`);
    expect(await page.locator("body").innerText()).not.toMatch(/\b(sub|cat)_[a-z]/);
    await res(page, "podologia").click(); await expect(s.locator('[data-testid="ap-sub-podologia"]')).toHaveAttribute("aria-pressed", "true");
    expect(await s.innerText()).not.toMatch(/\b(sub|cat)_[a-z]/);
    // Vuelve la red y sale la versión siguiente: entra sola al cerrar y abrir, con sus idiomas.
    await context.setOffline(false); srv.siguiente = true;
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    await expect.poll(() => workers(page), { timeout: 30_000 }).toBe("installed,activated");
    await page.close(); await new Promise((ok) => setTimeout(ok, 2000));
    const otra = await context.newPage(); await arranca(otra, lang, {}, {}, srv.url);
    expect(await otra.evaluate(() => [subName("farmacia"), !!LANG[CURLANG].cat_sinonimos])).toEqual([ahora, true]);
    } finally { await context.close(); await srv.cierra(); }
  });
}
