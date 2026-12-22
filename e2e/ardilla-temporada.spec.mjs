import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* LA ARDILLA VESTIDA DE TEMPORADA (22/12/2026): con «Decoración de temporada» puesta lleva su complemento al abrir, por el aire
 * y en su botón. Se mira en píxeles, contra el dibujo puesto sobre su cuerpo esté ella como esté, porque el fallo que se nota
 * no es un fichero que falta: es un gorro que se despega en la voltereta, que el botón corta por arriba o que en claro sale
 * teñido. Y lo que no se ve hasta que pasa: que por un dibujo que no llega salga la plana, salga tarde o se lo ponga por el
 * camino, y que a quien no tiene temporada se le descargue. */
const TEMPORADAS = ["navidad", "halloween", "invierno", "verano", "primavera", "otono", "pascua", "mundial"];
const CARGA = "#mc-load .ard", AIRE = "body > .ard", BOTON = ".page-live .ardilla .ard";
test.skip(({ browserName }) => browserName !== "chromium", "las fotos salen por CDP");
test.use({ viewport: { width: 412, height: 906 }, deviceScaleFactor: 3.5 }); // a la escala de su móvil: en el botón un gorro son pocos píxeles

const siembra = (page, season, { settings, ...estado } = {}) => seedLoggedInDashboard(page, {
  accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }], ...estado,
  settings: { autoPrices: false, theme: "green", lang: "es", globito: true, ...settings, ...(season && { season }) } });

/** Abre con la carga puesta hasta que se llama a lo que devuelve. */
async function retiene(page) {
  let suelta;
  const libre = new Promise((r) => { suelta = r; });
  await page.route("**/vendor/supabase.min.js", async (r) => { await libre; await r.continue(); });
  await page.goto("/", { waitUntil: "commit" });
  return suelta;
}
/** Ella ya ha salido, saltando o quieta. `mcViste` es que su guion ha pasado: antes de él tampoco está la clase. */
const sale = (page) => page.waitForFunction(() => { const l = document.getElementById("mc-load"); return l && l.mcViste && !l.classList.contains("mcl-espera"); });
const salto = (page, ms) => page.evaluate((ms) => document.getElementById("mc-load").mcArd.anims.forEach((a) => { a.pause(); a.currentTime = ms; }), ms);
const enSuBoton = (page) => page.waitForFunction(() => !document.querySelector("#mc-load, .mcl-tapa, body > .ard") && document.querySelector(".page-live .ardilla"), null, { timeout: 30_000 });
/** En cuanto despega hacia su botón la deja parada: `__aire(ms)` la lleva a ese instante y `__aire()` la suelta. */
const paraEnElAire = (page) => page.addInitScript(() => {
  const mira = () => {
    const f = document.querySelector("body > .ard"), va = f ? [f, document.querySelector(".ardilla")].flatMap((n) => n.getAnimations({ subtree: true })) : [];
    if (!va.some((a) => a.effect.target === f)) { requestAnimationFrame(mira); return; }
    window.__aire = (ms) => va.forEach((a) => { if (ms == null) a.play(); else { a.pause(); a.currentTime = ms; } });
    window.__aire(0);
  };
  requestAnimationFrame(mira);
});
/** Apunta, fotograma a fotograma, qué lleva la que se ve y qué temporada tiene puesta la página mientras dura la carga. */
const apunta = (page) => page.addInitScript(() => {
  const v = window.__v = { lleva: [], temporadas: [] }, pon = (a, x) => { if (!a.includes(x)) a.push(x); };
  const mira = () => {
    const l = document.getElementById("mc-load"), carga = l && l.mcViste, aire = document.querySelector("body > .ard");
    const f = aire || (carga && !l.classList.contains("mcl-espera") ? l.querySelector(".ard") : null), c = f && f.querySelector(".ard-comp"), e = c && getComputedStyle(c);
    if (carga) pon(v.temporadas, document.documentElement.dataset.season || "ninguna");
    if (c) pon(v.lleva, (aire ? "aire " : "carga ") + (e.display === "none" ? "nada" : (/ardilla-([a-z]+)\.webp/.exec(e.backgroundImage) || [0, "nada"])[1]));
    requestAnimationFrame(mira);
  };
  requestAnimationFrame(mira);
});
const apuntado = (page) => page.evaluate(() => window.__v);

/** Que en `sitio` se ve el dibujo de `season` sobre ella, entero y de su color. Se compara por franjas, cuatro a lo ancho y cuatro
 *  a lo alto, y manda la peor: la punta cortada de un gorro no se puede diluir en el resto. Solo cuentan los puntos opacos. */
let van = 0;
async function seVe(page, sitio, season, cuando) {
  const z = await page.evaluate(async (s) => {
    const f = document.querySelector(s), comp = f && f.querySelector(".ard-comp"), e = comp && getComputedStyle(comp);
    if (!comp || e.display === "none") return { lleva: "nada" };
    const mueve = window.__mueve = (f.closest(".ardilla") || f).getAnimations({ subtree: true }).filter((a) => a.playState === "running");
    mueve.forEach((a) => a.pause());
    await Promise.all(mueve.map((a) => a.ready));
    const cuerpo = f.querySelector(".ard-cuerpo"), r = cuerpo.getBoundingClientRect();
    let m = new DOMMatrix();
    for (let n = cuerpo; n; n = n.parentElement) m = new DOMMatrix(getComputedStyle(n).transform).multiply(m);
    return { lleva: (/ardilla-([a-z]+)\.webp/.exec(e.backgroundImage) || [0, "nada"])[1], pegado: [e.left, e.right, e.bottom].join(" "),
      m: [m.a, m.b, m.c, m.d], x: r.left + r.width / 2, y: r.top + r.height / 2, lado: parseFloat(getComputedStyle(cuerpo).width) };
  }, sitio);
  expect(z.lleva, `${cuando}, lo que lleva`).toBe(season);
  // Mismos lados y mismos pies que su cuerpo: con otra caja el navegador las redondea distinto y sale una raya de fondo entre los dos.
  expect(z.pegado, `${cuando}, su caja`).toBe("0px 0px 0px");
  const cdp = await page.context().newCDPSession(page), { width, height } = page.viewportSize(); // `page.screenshot` espera a las fuentes: con la carga retenida no acaba
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width, height, scale: 3.5 } });
  await cdp.detach();
  const n = await page.evaluate(async ({ z, foto, dibujo, ancho }) => {
    const abre = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
    const [vista, suyo] = [await abre("data:image/png;base64," + foto), await abre("data:image/webp;base64," + dibujo)], W = vista.width, k = W / ancho;
    const puntos = (pinta) => { const c = document.createElement("canvas"); c.width = W; c.height = vista.height; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; pinta(x); return x.getImageData(0, 0, W, c.height).data; };
    const hay = puntos((x) => x.drawImage(vista, 0, 0));
    // El dibujo es tan ancho como ella y le sobra por arriba lo que asoma un gorro.
    const alto = z.lado * suyo.height / suyo.width;
    const toca = puntos((x) => { x.setTransform(...z.m.map((v) => v * k), z.x * k, z.y * k); x.drawImage(suyo, -z.lado / 2, z.lado / 2 - alto, z.lado, alto); });
    const son = []; let x0 = W, x1 = 0, y0 = vista.height, y1 = 0;
    for (let i = 0; i < toca.length; i += 4) if (toca[i + 3] >= 250) {
      const x = (i / 4) % W, y = Math.floor(i / 4 / W);
      son.push([x, y, [0, 1, 2].every((c) => Math.abs(hay[i + c] - toca[i + c]) < 48)]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const franjas = Array.from({ length: 8 }, () => [0, 0]);
    for (const [x, y, bien] of son) for (const f of [Math.floor((x - x0) * 4 / (x1 - x0 + 1)), 4 + Math.floor((y - y0) * 4 / (y1 - y0 + 1))]) { franjas[f][0] += bien; franjas[f][1]++; }
    window.__mueve.forEach((a) => a.play());
    // PROVISIONAL: lo que hay, lo que se espera y dónde no casan, para verlo.
    const L = Math.round(z.lado * k * 1.5), X = Math.max(0, Math.round(z.x * k - L / 2)), Y = Math.max(0, Math.round(z.y * k - L * .6)), c = document.createElement("canvas"); c.width = L * 3; c.height = L;
    const x = c.getContext("2d"), de = (d) => { const o = document.createElement("canvas"); o.width = W; o.height = vista.height; o.getContext("2d").putImageData(new ImageData(d, W, vista.height), 0, 0); return o; };
    const malos = new Uint8ClampedArray(hay); for (const [px, py, bien] of son) { const i = (py * W + px) * 4; malos[i] = bien ? 0 : 255; malos[i + 1] = bien ? 160 : 0; malos[i + 2] = 0; }
    x.fillStyle = "#777"; x.fillRect(0, 0, c.width, L); [hay, toca, malos].forEach((d, n) => x.drawImage(de(d), X, Y, L, L, n * L, 0, L, L));
    return { png: c.toDataURL("image/png").split(",")[1], W, puntos: son.length, todo: son.filter((p) => p[2]).length / son.length, franjas: franjas.map((f) => (f[0] / f[1]).toFixed(2) + "/" + f[1]).join(" "), peor: Math.min(...franjas.filter((f) => f[1] >= son.length / 20).map((f) => f[0] / f[1])) };
  }, { z, foto: data, dibujo: readFileSync(`public/ardilla-${season}.webp`).toString("base64"), ancho: width });
  mkdirSync("test-results/mira", { recursive: true });
  writeFileSync(`test-results/mira/${String(++van).padStart(3, "0")}-${season}-${cuando.replace(/[^a-z0-9]+/gi, "-")}.png`, Buffer.from(n.png, "base64"));
  console.log(`MEDIDA ${van} ${season} ${cuando}: W ${n.W}, ${n.puntos} puntos, todo ${n.todo.toFixed(3)}, peor franja ${n.peor.toFixed(3)} [${n.franjas}] ${JSON.stringify(z)}`);
  if (process.env.MIDE) return;
  expect(n.puntos, `${cuando}, puntos que mirar`).toBeGreaterThan(60);
  expect(n.peor, `${cuando}, la peor franja`).toBeGreaterThan(0.8);
}

for (const season of TEMPORADAS) {
  test(`${season}: lo lleva puesto al abrir y en su botón`, async ({ page }) => {
    await siembra(page, season);
    const suelta = await retiene(page);
    await sale(page);
    await salto(page, 1300);
    await seVe(page, CARGA, season, "al abrir");
    suelta();
    await enSuBoton(page);
    await seVe(page, BOTON, season, "en su botón");
  });
}

for (const [season, theme] of [["navidad", "green"], ["halloween", "green"], ["navidad", "light"]]) {
  test(`${season}${theme === "light" ? " en claro, sin teñirse" : ""}: va pegado a ella en el salto y en la voltereta`, async ({ page }) => {
    await siembra(page, season, { settings: { theme } });
    await paraEnElAire(page);
    const suelta = await retiene(page);
    await sale(page);
    for (const ms of [420, 560, 700, 800, 1000, 1300]) { await salto(page, ms); await seVe(page, CARGA, season, `a los ${ms} ms del salto`); }
    suelta();
    await page.waitForFunction(() => window.__aire && !document.getElementById("mc-load"), null, { timeout: 30_000 });
    for (const ms of [0, 140, 250, 350, 450, 599]) { await page.evaluate((ms) => window.__aire(ms), ms); await seVe(page, AIRE, season, `a los ${ms} ms de la voltereta`); }
    await page.evaluate(() => window.__aire());
    await enSuBoton(page);
    await seVe(page, BOTON, season, "en su botón");
  });
}

for (const [como, season] of [["con «Ninguna»", "none"], ["sin haber elegido temporada", null], ["en la bienvenida", undefined]]) {
  test(`${como} no lleva nada ni se descarga ningún dibujo`, async ({ page }) => {
    const pide = [];
    page.on("request", (r) => { if (/ardilla-(?!cuerpo|cola)/.test(r.url())) pide.push(r.url()); });
    if (season !== undefined) await siembra(page, season);
    await apunta(page);
    await page.goto("/");
    if (season === undefined) await expect(page.locator(".v4-ob-lockup-badge")).toBeVisible({ timeout: 15_000 }); else await enSuBoton(page);
    await expect(page.locator("#mc-load, .mcl-tapa, body > .ard")).toHaveCount(0, { timeout: 15_000 });
    expect((await apuntado(page)).lleva).toEqual(season === undefined ? ["carga nada"] : ["carga nada", "aire nada"]);
    expect(pide, "dibujos pedidos").toEqual([]);
  });
}

test("si el dibujo no está, sale igual y sin él: ni la plana ni media ardilla", async ({ page }) => {
  await page.route("**/ardilla-navidad.webp", (r) => r.fulfill({ status: 404 }));
  await siembra(page, "navidad");
  await apunta(page);
  const suelta = await retiene(page);
  await sale(page);
  await expect(page.locator("#mc-load .mcl-trazo")).toBeHidden();
  await expect(page.locator("#mc-load .mcl-tapa")).toBeVisible();
  suelta();
  await enSuBoton(page);
  await expect(page.locator(".botnav"), "la app abre").toBeVisible();
  expect((await apuntado(page)).lleva).toEqual(["carga nada", "aire nada"]);
});

test("si el dibujo tarda, lo espera lo mismo que a sus capas, sale sin él y no le aparece por el camino", async ({ page }) => {
  const T0 = Date.now();
  let llega;
  const tarde = new Promise((r) => { llega = r; });
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  await page.route("**/ardilla-navidad.webp", async (r) => { await tarde; await r.continue(); });
  await siembra(page, "navidad");
  await apunta(page);
  const suelta = await retiene(page), espera = () => page.evaluate(() => document.getElementById("mc-load").classList.contains("mcl-espera"));
  await expect.poll(() => page.evaluate(() => { const l = document.getElementById("mc-load"); return !!(l && l.mcViste) && [...l.querySelectorAll("img")].every((i) => i.complete && i.naturalWidth); }), "sus dos capas ya están").toBe(true);
  await page.clock.runFor(399);
  expect(await espera(), "a los 399 ms lo espera").toBe(true);
  await page.clock.runFor(1);
  expect(await espera(), "a los 400 ya no").toBe(false);
  await expect(page.locator("#mc-load .mcl-trazo")).toBeHidden();
  llega();
  await page.clock.resume();
  suelta();
  await enSuBoton(page);
  expect((await apuntado(page)).lleva).toEqual(["carga nada", "aire nada"]);
  await seVe(page, BOTON, "navidad", "en su botón");
});

test("cambiarla en Ajustes la cambia al momento, y «Ninguna» se la quita", async ({ page }) => {
  await siembra(page, "navidad");
  await page.goto("/");
  await enSuBoton(page);
  const lleva = page.locator(BOTON + " .ard-comp");
  await expect(lleva).toHaveCSS("background-image", /ardilla-navidad\.webp/);
  for (const [chip, season] of [[/Otoño/, "otono"], [/Ninguna/, null]]) {
    await page.locator(".v4-avatar").click();
    await page.getByRole("button", { name: /Ir a Ajustes/ }).click();
    const ajustes = page.locator(".settings-push.open");
    await expect(ajustes).toHaveCount(1);
    await ajustes.locator(".set-card > .set-sub > .set-row").first().click(); // «Cómo se ve», que arranca plegado
    await expect(ajustes.locator(".set-card .collapsible.open").first()).toBeVisible();
    await ajustes.getByRole("button", { name: /Decoración de temporada/ }).first().click();
    await ajustes.getByRole("button", { name: chip }).click();
    if (season) await expect(lleva).toHaveCSS("background-image", new RegExp(`ardilla-${season}\\.webp`)); else await expect(lleva).toHaveCSS("display", "none");
    await page.locator(".settings-push-h .back").click();
    await expect.poll(() => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!(e && e.closest(".ardilla")); }, BOTON), "Ajustes ya no la tapa").toBe(true);
    if (season) await seVe(page, BOTON, season, "recién cambiada");
  }
});

test("si la nube trae otra con la carga puesta, vuela con la que salió y en su botón ya es la nueva", async ({ page }) => {
  await siembra(page, "navidad", { __cloudRows: { app_state: [] }, __cloudDelays: { app_state: 300 } });
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem("micartera_v3")), cada = window.setInterval, tope = Date.now() + 4000;
    window.__e2eCloudRows.app_state.push({ data: { ...s, settings: { ...s.settings, season: "halloween" }, _savedAt: Date.now() + 600_000 }, updated_at: new Date().toISOString() });
    // El vigilante de la carga espera al cambio: aquí se mira qué hace ella con él, no quién llega antes. Con tope, para que el fallo no sea una espera sin fin.
    window.setInterval = (f, ms, ...a) => cada(ms === 60 ? () => { if (document.documentElement.dataset.season === "halloween" || Date.now() > tope) f(); } : f, ms, ...a);
  });
  await apunta(page);
  await page.goto("/");
  await enSuBoton(page);
  expect(await apuntado(page)).toEqual({ lleva: ["carga navidad", "aire navidad"], temporadas: ["navidad", "halloween"] });
  await seVe(page, BOTON, "halloween", "en su botón");
});

test("en el modo pruebas manda la temporada de las pruebas", async ({ page }) => {
  await siembra(page, "navidad");
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem("micartera_v3")); s.settings.season = "halloween";
    localStorage.setItem("micartera_sandbox", JSON.stringify(s)); localStorage.setItem("_mcSandbox", "1");
  });
  await apunta(page);
  const suelta = await retiene(page);
  await sale(page);
  await salto(page, 1300);
  await seVe(page, CARGA, "halloween", "al abrir");
  suelta();
  await enSuBoton(page);
  expect(await apuntado(page)).toEqual({ lleva: ["carga halloween", "aire halloween"], temporadas: ["halloween"] });
});

test("con «reducir movimiento» está quieta y con él puesto", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await siembra(page, "navidad");
  const suelta = await retiene(page);
  await sale(page);
  expect(await page.evaluate(() => document.querySelector("#mc-load .ard").getAnimations({ subtree: true }).length), "nada suyo se mueve").toBe(0);
  await seVe(page, CARGA, "navidad", "al abrir");
  suelta();
  await enSuBoton(page);
  await seVe(page, BOTON, "navidad", "en su botón");
});

test("con candado lo lleva al abrir, y al pedir la huella no queda nada suyo suelto", async ({ page }) => {
  await siembra(page, "navidad");
  await page.addInitScript(() => localStorage.setItem("bio_cred", "1"));
  const suelta = await retiene(page);
  await sale(page);
  await salto(page, 1300);
  await seVe(page, CARGA, "navidad", "al abrir");
  suelta();
  await expect(page.getByRole("button", { name: /^Desbloquear/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#mc-load, .mcl-tapa, .ard-comp")).toHaveCount(0, { timeout: 15_000 });
});

test("ponerla ya en la carga no cambia el fondo ni enciende nada detrás", async ({ page }) => {
  await siembra(page, "navidad", { settings: { theme: "cyber" } });
  const suelta = await retiene(page);
  await sale(page);
  expect(await page.evaluate(() => ({ detras: document.getAnimations().filter((a) => !a.effect.target.closest("#mc-load")).length, temporada: document.documentElement.dataset.season,
    fondo: getComputedStyle(document.getElementById("mc-load")).backgroundColor, barra: document.querySelector('meta[name="theme-color"]').content.toUpperCase() })))
    .toEqual({ detras: 0, temporada: "navidad", fondo: "rgb(10, 6, 18)", barra: "#0A0612" });
  suelta();
});

test("en la app de iPhone, donde sale más tarde, también lo lleva", async ({ page }) => {
  await page.addInitScript(() => { window.Capacitor = { getPlatform: () => "ios", isNativePlatform: () => true, Plugins: {} }; });
  await siembra(page, "navidad");
  await apunta(page);
  await page.goto("/");
  await enSuBoton(page);
  expect((await apuntado(page)).lleva).toEqual(["carga navidad", "aire navidad"]);
  await seVe(page, BOTON, "navidad", "en su botón");
});

test("sin conexión, tras una primera visita, lo lleva", async ({ page, context }) => {
  await siembra(page, "navidad");
  await page.goto("/");
  await enSuBoton(page);
  await expect.poll(() => page.evaluate(async (todas) => {
    if (!navigator.serviceWorker.controller || !(await caches.match("./index.html"))) return ["sin guardar todavía"];
    const faltan = [];
    for (const t of todas) if (!(await caches.match(`./ardilla-${t}.webp`))) faltan.push(t);
    return faltan;
  }, TEMPORADAS), { message: "los ocho, guardados", timeout: 30_000 }).toEqual([]);
  await context.setOffline(true);
  await apunta(page);
  await page.reload();
  await enSuBoton(page);
  expect((await apuntado(page)).lleva).toEqual(["carga navidad", "aire navidad"]);
  await seVe(page, BOTON, "navidad", "en su botón");
  await context.setOffline(false);
});
