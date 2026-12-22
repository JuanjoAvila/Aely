import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* LA APP ABRE DEL COLOR DE SU TEMA (#1185, 22/12/2026). La pantalla de carga era verde oscura para todos: en claro se pasaba
 * de casi negro a blanco al abrir, y en azul o cyber se veía el cambio. Se mira en píxeles, que es donde se nota:
 *   · ni un fotograma de otro color, desde el primero de la carga hasta Inicio,
 *   · que la ardilla y «Fuvy» se lean sobre ese fondo: en claro van oscuras, y la de su botón sigue blanca,
 *   · y que sin tema, con uno que ya no existe, en las pruebas o cambiado desde otro móvil salga el que toca. */
const TEMAS = { green: "#0B140F", dark: "#0A0A0C", blue: "#0A1320", cyber: "#0A0612", light: "#F2F6F2" };
const BLANCAS = ["ardilla-cola.webp", "ardilla-cuerpo.webp"], OSCURAS = ["ardilla-cola-oscura.webp", "ardilla-cuerpo-oscura.webp"];
test.skip(({ browserName }) => browserName !== "chromium", "los fotogramas salen por CDP");

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), css = (hex) => `rgb(${rgb(hex).join(", ")})`;
const luz = (c) => c.reduce((s, v, i) => s + [0.2126, 0.7152, 0.0722][i] * (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4), 0);
const contraste = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const foto = (data, page) => { const png = PNG.sync.read(Buffer.from(data, "base64")), { width, height } = page.viewportSize(); return { png, k: png.width / width, alto: height }; };
/** Los píxeles de una caja en px de la página; `trozo` es una parte de ella, en tantos por uno. */
function pixeles({ png, k }, [x0, y0, x1, y1]) {
  const v = [];
  for (let y = Math.round(y0 * k); y < y1 * k; y++) for (let x = Math.round(x0 * k); x < x1 * k; x++) { const i = (y * png.width + x) * 4; v.push([png.data[i], png.data[i + 1], png.data[i + 2]]); }
  return v;
}
const trozo = ([x0, y0, x1, y1], [a, b, c, d]) => [x0 + (x1 - x0) * a, y0 + (y1 - y0) * b, x0 + (x1 - x0) * c, y0 + (y1 - y0) * d];
/** La mediana de cada canal: una raya de la rejilla de cyber no cuenta. */
const color = (px) => [0, 1, 2].map((i) => px.map((p) => p[i]).sort((a, b) => a - b)[px.length >> 1]);
/** El filo izquierdo, por debajo de la mitad: ahí no llegan ni las tarjetas ni los brillos de la cabecera. */
const filo = (f) => color(pixeles(f, [0, f.alto * 0.6, 6, f.alto * 0.8]));

/** Deja la pantalla de carga puesta, con la ardilla ya en el suelo, hasta que se llama a lo que devuelve. */
async function retiene(page) {
  let suelta;
  const libre = new Promise((r) => { suelta = r; });
  await page.route("**/vendor/supabase.min.js", async (r) => { await libre; await r.continue(); });
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => { const l = document.getElementById("mc-load"); return !!(l && l.mcArd); });
  await page.evaluate(() => document.getElementById("mc-load").mcArd.anims.forEach((a) => { a.pause(); a.currentTime = 1300; }));
  return suelta;
}
const carga = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector("#mc-load " + s), caja = (s) => { const r = q(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  return { ard: caja(".ard"), ojo: caja(".ard-ojo"), nombre: caja(".mcl-name"), reintentar: getComputedStyle(q(".mcl-retry")).color.match(/\d+/g).map(Number),
    fondo: getComputedStyle(document.getElementById("mc-load")).backgroundColor, barra: document.querySelector('meta[name="theme-color"]').content.toUpperCase(),
    capas: [...document.querySelectorAll("#mc-load img")].map((i) => i.getAttribute("src")) };
});

for (const [tema, hex, settings] of [...Object.entries(TEMAS).map(([t, h]) => [t, h, { theme: t }]), ["sin tema guardado", TEMAS.green, {}], ["un tema que ya no existe", TEMAS.green, { theme: "lila" }]]) {
  test(`${tema}: de la carga a Inicio no cambia el color, y la ardilla y «Fuvy» se leen`, async ({ page }) => {
    const fondo = rgb(hex), capas = tema === "light" ? OSCURAS : BLANCAS;
    await seedLoggedInDashboard(page, { settings: { autoPrices: false, ...settings } });
    await page.addInitScript(() => {
      const v = window.__v = { levanta: 0, vuela: null };
      window.addEventListener("mc-splash-gone", () => { v.levanta = Date.now(); });
      new MutationObserver(() => { // ella, ya suelta y camino de su botón
        const f = document.querySelector("body > .ard");
        if (f && !v.vuela) v.vuela = [".ard-mece img", ".ard-cuerpo"].map((s) => f.querySelector(s).getAttribute("src"));
      }).observe(document, { childList: true, subtree: true });
    });
    const cdp = await page.context().newCDPSession(page), cinta = [];
    cdp.on("Page.screencastFrame", (f) => { cinta.push(f); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
    await cdp.send("Page.startScreencast", { format: "png", maxWidth: 393, maxHeight: 851 });

    const suelta = await retiene(page), z = await carga(page);
    const quieta = foto((await cdp.send("Page.captureScreenshot", { format: "png" })).data, page);
    expect(filo(quieta), "el fondo de la carga").toEqual(fondo);
    expect([z.barra, z.capas], "la barra de estado y sus dos capas").toEqual([hex, capas]);
    // Cada cosa contra lo que tiene al lado, que con el halo no es el fondo pelado.
    const mide = (caja, parte) => color(pixeles(quieta, trozo(caja, parte)));
    const lado = mide(z.ard, [-0.2, 0.4, -0.05, 0.6]), cuerpo = mide(z.ard, [0.25, 0.55, 0.45, 0.85]), cola = mide(z.ard, [0.66, 0.2, 0.84, 0.6]);
    const junto = mide(z.nombre, [-0.2, 0.2, -0.05, 0.8]), letra = pixeles(quieta, z.nombre).map((p) => contraste(p, junto)).sort((a, b) => b - a);
    expect(contraste(cuerpo, lado), "el cuerpo").toBeGreaterThan(4.5);
    expect(contraste(cola, lado), "la cola").toBeGreaterThan(4.5);
    expect(contraste(mide(z.ojo, [0.35, 0.35, 0.65, 0.65]), cuerpo), "el ojo").toBeGreaterThan(4.5);
    expect(letra[Math.floor(letra.length / 10)], "«Fuvy»").toBeGreaterThan(7);
    expect(contraste(z.reintentar, fondo), "«reintentar»").toBeGreaterThan(4.5);

    suelta();
    await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator(".mcl-tapa, body > .ard")).toHaveCount(0, { timeout: 6_000 });
    await expect(page.locator(".botnav"), "la app abre").toBeVisible();
    await cdp.send("Page.stopScreencast");
    const v = await page.evaluate(() => ({ ...window.__v, pinta: performance.timeOrigin + performance.getEntriesByType("paint")[0].startTime, barra: document.querySelector('meta[name="theme-color"]').content.toUpperCase(),
      boton: [...document.querySelectorAll(".page-live .ardilla img")].map((i) => i.getAttribute("src")) }));
    const tomas = cinta.map((f) => ({ en: f.metadata.timestamp * 1000, data: f.data })).filter((f) => f.en >= v.pinta);
    expect(tomas[0].en, "se ha grabado la carga").toBeLessThan(v.levanta);
    expect(tomas.at(-1).en, "y también Inicio").toBeGreaterThan(v.levanta + 200);
    // Una cortina a medio irse sobre el mismo color redondea y cada canal baila en uno: más que eso ya es otro color.
    const raros = tomas.map((f) => filo(foto(f.data, page))).filter((c) => c.some((v, i) => Math.abs(v - fondo[i]) > 1));
    expect([...new Set(raros.map(String))], "fotogramas de otro color").toEqual([]);
    expect([v.barra, v.vuela, v.boton], "vuela como estaba y su botón la tiene blanca").toEqual([hex, capas, BLANCAS]);
  });
}

test("en claro, si falta una de sus capas sale la plana, también oscura, y nunca una imagen rota", async ({ page }) => {
  await seedLoggedInDashboard(page, { settings: { theme: "light" } });
  await page.route("**/vendor/supabase.min.js", () => {});
  await page.route("**/ardilla-cola-oscura.webp", (r) => r.fulfill({ status: 404 }));
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("#mc-load .mcl-trazo")).toBeVisible();
  await expect(page.locator("#mc-load .mcl-trazo")).toHaveCSS("fill", "rgb(29, 92, 63)");
  await expect(page.locator("#mc-load .mcl-tapa")).toBeHidden();
});

test("en el modo pruebas manda el tema de las pruebas", async ({ page }) => {
  await seedLoggedInDashboard(page, { settings: { theme: "dark" } });
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem("micartera_v3")); s.settings.theme = "light";
    localStorage.setItem("micartera_sandbox", JSON.stringify(s)); localStorage.setItem("_mcSandbox", "1");
  });
  await retiene(page);
  const { fondo, capas } = await carga(page);
  expect({ fondo, capas }).toEqual({ fondo: css(TEMAS.light), capas: OSCURAS });
});

test("si la nube trae otro tema con la carga puesta, cambian el fondo y la ardilla", async ({ page }) => {
  await seedLoggedInDashboard(page, { settings: { autoPrices: false, theme: "dark" }, __cloudRows: { app_state: [] }, __cloudDelays: { app_state: 300 } });
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem("micartera_v3")), v = window.__v = { tonos: [], capas: null, vacias: 0 }, cada = window.setInterval, tope = Date.now() + 4000;
    window.__e2eCloudRows.app_state.push({ data: { ...s, settings: { ...s.settings, theme: "light" }, _savedAt: Date.now() + 600_000 }, updated_at: new Date().toISOString() });
    // El vigilante de la carga espera a que ella se cambie: aquí se mira el cambio, no quién llega antes. Con tope: si no se
    // cambia, la cortina se tiene que ir igual y el fallo es el color, no una espera sin fin.
    window.setInterval = (f, ms, ...a) => cada(ms === 60 ? () => { if (document.querySelector("#mc-load .ard-osc") || Date.now() > tope) f(); } : f, ms, ...a);
    const mira = () => {
      const l = document.getElementById("mc-load"), capas = l ? [...l.querySelectorAll("img")] : [];
      if (capas.length && l.mcArd) {
        const tono = document.documentElement.dataset.theme + " " + getComputedStyle(l).backgroundColor;
        if (!v.tonos.includes(tono)) v.tonos.push(tono);
        if (capas.some((i) => !i.complete || !i.naturalWidth)) v.vacias++;
        if (l.querySelector(".ard-osc")) v.capas = capas.map((i) => i.getAttribute("src"));
      }
      requestAnimationFrame(mira);
    };
    requestAnimationFrame(mira);
  });
  await page.goto("/");
  await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
  expect(await page.evaluate(() => window.__v)).toEqual({ tonos: ["dark " + css(TEMAS.dark), "light " + css(TEMAS.light)], capas: OSCURAS, vacias: 0 });
});
