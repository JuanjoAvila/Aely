/* Capturas REALES de la app con la ardilla vestida de temporada. Uso: `node .github/nube/capturas.mjs <salida>` desde la raíz, con public/
   construido. Genera antes los ficheros de las temporadas. Cartera inventada. Si algo falta, lo dice y acaba con error.
   En plan.json, `pasos` (dibujos, bordes, lamina, video) y `temporadas`. */
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { seedLoggedInDashboard, estadoHeredado } from "../../e2e/fixtures.mjs";

const { pasos: PASOS, temporadas: TEMPORADAS } = JSON.parse(fs.readFileSync(".github/nube/plan.json", "utf8"));
const SALIDA = path.resolve(process.argv[2] || "test-results"), PUBLICO = path.resolve("public"), ANCHO = 412, ALTO = 915;
const TEMAS = [["green", "Verde"], ["dark", "Oscuro"], ["blue", "Azul"], ["cyber", "Cyberpunk"], ["light", "Claro"]];
const FILAS = [["1-carga", "Al abrir"], ["2-aire", "En el aire"], ["3-boton", "En su botón"]];
const TODAS = ["navidad", "halloween", "invierno", "verano", "primavera", "otono", "pascua", "mundial"], AIRE = 250;
function exige(que, hay, toca) { if (JSON.stringify(hay) !== JSON.stringify(toca)) throw new Error(`${que}: sale ${JSON.stringify(hay)} y toca ${JSON.stringify(toca)}`); }
const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const servidor = http.createServer((q, r) => {
  const ruta = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(PUBLICO, ruta === "/" ? "index.html" : ruta);
  if (!f.startsWith(PUBLICO + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": TIPO[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});

const TIENDAS = ["Mercado", "Panadería", "Cafetería", "Farmacia", "Librería"];
function cartera(tema, season) {
  const s = JSON.parse(JSON.stringify(estadoHeredado(new Date().toISOString().slice(0, 10))).replace(/ sintétic[ao]/g, ""));
  s.expenses.forEach((m, i) => { if (m.category === "super") m.merchant = TIENDAS[i % 5]; });
  return { ...s, settings: { ...s.settings, theme: tema, lang: "es", globito: true, season } };
}
async function abre(nav, tema, season, antes) {
  const ctx = await nav.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  const toma = async (clip = { x: 0, y: 0, width: ANCHO, height: ALTO, scale: 2 }) => Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true, clip })).data, "base64");
  if (antes) await antes(page);
  await seedLoggedInDashboard(page, cartera(tema, season));
  await page.addInitScript(() => Object.defineProperty(window, "__mcEmail", { get: () => "alba@example.com", set() {} })); // el nombre del saludo
  let suelta;
  const libre = new Promise((ok) => { suelta = ok; });
  await page.route("**/vendor/supabase.min.js", async (r) => { await libre; await r.continue(); });
  return { ctx, page, toma, suelta };
}

/** Dentro de la página: en cuanto despega, la deja parada en el milisegundo `t`. */
function vigila(t) {
  const mira = () => {
    const f = document.querySelector("body > .ard"), boton = document.querySelector(".ardilla");
    if (!f || !boton || !f.getAnimations().some((a) => Math.round(a.effect.getTiming().duration) === 460)) { requestAnimationFrame(mira); return; }
    const todas = [f, boton].flatMap((n) => n.getAnimations({ subtree: true })).filter((a) => a.constructor === Animation);
    window.__aire = (ms) => todas.forEach((a) => { if (ms == null) a.play(); else { a.pause(); a.currentTime = ms; } });
    window.__aire(t);
  };
  requestAnimationFrame(mira);
}
/** Qué lleva puesto la que se ve en `sitio` y cuál es su caja en la pantalla. */
const lleva = (page, sitio) => page.evaluate((s) => {
  const f = document.querySelector(s), c = f && f.querySelector(".ard-comp"), e = c && getComputedStyle(c), r = f && f.getBoundingClientRect();
  return f ? { comp: (/ardilla-[a-z]+\.webp/.exec(e.backgroundImage) || ["nada"])[0], ve: e.display, caja: [r.left, r.top, r.width, r.height] } : null;
}, sitio);
/** Un cuadrado alrededor de ella, a `lado` veces su tamaño y sin salirse de la pantalla. */
function cerca([x, y, w, h], veces, px) {
  const lado = Math.min(Math.max(w, h) * veces, ANCHO), dentro = (v, max) => Math.min(Math.max(0, v - lado / 2), max - lado);
  return { x: dentro(x + w / 2, ANCHO), y: dentro(y + h / 2, ALTO), width: lado, height: lado, scale: px / lado };
}

async function lamina(nav, season) {
  const fotos = {}, lupas = {};
  for (const [id] of TEMAS) {
    const { ctx, page, toma, suelta } = await abre(nav, id, season, (p) => p.addInitScript(vigila, AIRE));
    const espera = (que, f, ms = 15_000) => page.waitForFunction(f, null, { timeout: ms }).catch(() => { throw new Error(`${season} ${id}: ${que}`); });
    const guarda = async (fila, sitio, veces) => {
      const l = await lleva(page, sitio);
      exige(`${season} ${id} ${fila}`, [l?.comp, l?.ve], [`ardilla-${season}.webp`, "block"]);
      fotos[`${id}-${fila}`] = await toma(); lupas[`${id}-${fila}`] = await toma(cerca(l.caja, veces, 560));
    };
    try {
      await page.goto(BASE, { waitUntil: "commit" });
      await espera("no sale en la carga", () => { const l = document.getElementById("mc-load"); return !!(l && l.mcArd); });
      await page.evaluate(() => document.getElementById("mc-load").mcArd.anims.forEach((a) => { a.pause(); a.currentTime = 1300; }));
      exige("tema y temporada desde la carga", await page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.season]), [id, season]);
      await guarda("1-carga", "#mc-load .ard", 1.7);
      suelta();
      await espera("no la he pillado en el aire", () => !!window.__aire);
      await espera("la cortina no se va", () => !document.getElementById("mc-load"));
      await page.waitForTimeout(1500); // la cifra de arriba acaba de subir
      await guarda("2-aire", "body > .ard", 1.5);
      await page.evaluate(() => window.__aire());
      await espera("no llega a su botón", () => {
        const b = document.querySelector(".page-live .ardilla");
        return !document.querySelector("#mc-load,.mcl-tapa,body > .ard") && !!document.querySelector(".botnav") && !!b && !b.getAnimations({ subtree: true }).some((a) => a.playState === "running");
      });
      await guarda("3-boton", ".page-live .ardilla .ard", 1.9);
      console.log(`${season} en ${id}: las tres`);
    } catch (e) { fs.writeFileSync(path.join(SALIDA, `fallo-${season}-${id}.png`), await toma().catch(() => Buffer.alloc(0))); throw e; } finally { await ctx.close(); }
  }
  const tabla = (de, ancho) => monta(nav, `${de === fotos ? "lamina" : "lupa"}-${season}.png`, ancho, `<main style="grid-template-columns:repeat(5,1fr)">${TEMAS.map(([, n]) => `<div>${n}</div>`).join("")}${FILAS.map(([f, rotulo]) =>
    `<h2>${rotulo}</h2>${TEMAS.map(([id]) => `<img src="${dato(de[`${id}-${f}`])}">`).join("")}`).join("")}</main>`);
  await tabla(fotos, 2000); await tabla(lupas, 2000);
}

/** Dentro de la página: nada se mueve solo. Cada animación queda a ritmo 0 y avanza lo que diga `__anda`. A ritmo 0 y no en pausa,
    para que la app siga viéndolas «running», que es como decide cuándo despegar. */
function congela() {
  // Se guardan aquí: a ritmo 0 y con su `delay` sin cumplir el navegador no las da en getAnimations, y ella se quedaba sin volar.
  const vistas = new Set(), nativa = Element.prototype.animate;
  const nueva = (a) => { if (vistas.has(a)) return false; vistas.add(a); if (a.playbackRate !== 0) { a.playbackRate = 0; a.currentTime = 0; } return true; };
  Element.prototype.animate = function (...x) { const a = nativa.apply(this, x); a.playbackRate = 0; vistas.add(a); return a; };
  window.__para = () => document.getAnimations().forEach(nueva);
  window.__anda = (dt) => { window.__para(); vistas.forEach((a) => {
    if (a.playState !== "running") return;
    const t = (a.currentTime || 0) + dt;
    if (t >= a.effect.getComputedTiming().endTime) { a.playbackRate = 1; a.finish(); } else a.currentTime = t;
  }); };
  window.__donde = () => {
    const aire = document.querySelector("body > .ard"), carga = document.querySelector(".mcl-tapa .ard"), boton = document.querySelector(".page-live .ardilla .ard"), f = aire || carga || boton;
    if (!f) return null;
    const r = f.querySelector(".ard-salto").getBoundingClientRect(), c = getComputedStyle(f.querySelector(".ard-comp"));
    return { en: aire ? "aire" : carga ? "carga" : "boton", caja: [r.left, r.top, r.width, r.height], comp: c.display === "none" ? "nada" : c.backgroundImage.replace(/.*\/|"\)/g, "") };
  };
}
async function video(nav, season, tema) {
  const T0 = Date.now(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "cuadros-")), pasos = [8, 8, 9], cuadros = [];
  const { ctx, page, toma, suelta } = await abre(nav, tema, season, async (p) => { await p.clock.install({ time: T0 }); await p.clock.pauseAt(T0 + 1000); await p.addInitScript(congela); });
  try {
    await page.goto(BASE, { waitUntil: "commit" });
    for (let i = 0; !(await page.evaluate(() => !!document.getElementById("mc-load")?.mcArd).catch(() => false)); i++) { if (i > 200) throw new Error("vídeo: no sale en la carga"); await pausa(50); }
    let t = 0, llega = null, suelto = false;
    for (let n = 0; t < 7000 && (llega == null || t < llega + 750); n++) {
      const d = await page.evaluate(() => window.__donde());
      if (d?.en === "boton" && llega == null) llega = t;
      fs.writeFileSync(path.join(dir, `p${String(n).padStart(5, "0")}.png`), await toma());
      cuadros.push({ t, ...d });
      if (t >= 1300 && !suelto) { suelto = true; suelta(); }
      const dt = pasos[n % 3];
      await page.evaluate((ms) => window.__anda(ms), dt);
      await page.clock.runFor(dt);
      await page.evaluate(() => window.__para());
      t += dt;
    }
    if (llega == null) throw new Error(`vídeo: no llega a su botón en ${t} ms; está en ${cuadros.at(-1).en}`);
    const malas = cuadros.filter((c) => c.comp !== `ardilla-${season}.webp`);
    if (malas.length) throw new Error(`vídeo: sin complemento en ${malas.length} fotogramas, el primero a los ${malas[0].t} ms: ${malas[0].comp}`);
    const lejos = Math.max(...cuadros.filter((c) => c.en === "aire").map((c) => c.caja[0]));
    if (lejos < 230) throw new Error(`vídeo: no vuela hasta su botón, se queda en x=${lejos}`);
    const aire = cuadros.findIndex((c) => c.en === "aire"), quieto = cuadros[aire].caja, sale = cuadros.findIndex((c, i) => i > aire && Math.abs(c.caja[1] - quieto[1]) > 2);
    const lento = cuadros.map((c, i) => i).filter((i) => cuadros[i].t <= 1000 || (i >= sale - 18 && cuadros[i].t <= llega + 250));
    const seq = path.join(dir, "seq"); fs.mkdirSync(seq);
    const orden = []; // 60 por segundo: uno de cada dos es la velocidad real; todos y repetidos, cuatro veces más lento
    cuadros.forEach((c, i) => { if (i % 2 === 0) orden.push(i); });
    for (let i = 0; i < 40; i++) orden.push(cuadros.length - 1);
    const real = orden.length;
    lento.forEach((i) => orden.push(i, i));
    for (let i = 0; i < 40; i++) orden.push(lento.at(-1));
    orden.forEach((i, k) => fs.linkSync(path.join(dir, `p${String(i).padStart(5, "0")}.png`), path.join(seq, `${String(k).padStart(5, "0")}.png`)));
    const mp4 = path.join(SALIDA, `${season}.mp4`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "60", "-i", path.join(seq, "%05d.png"), "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "15",
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", mp4], { stdio: "inherit" });
    console.log(`vídeo: ${cuadros.length} fotogramas de ${t} ms; cambia a lento en ${(real / 60).toFixed(2)} s; dura ${(orden.length / 60).toFixed(2)} s; ${fs.statSync(mp4).size} B; despega a ${cuadros[sale]?.t} ms y llega a ${llega} ms`);
    // Lo que se mira sale del mp4 ya hecho, no de los fotogramas de partida.
    const fuera = path.join(dir, "mp4"); fs.mkdirSync(fuera);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", mp4, "-fps_mode", "passthrough", path.join(fuera, "%05d.png")], { stdio: "inherit" });
    exige("fotogramas del mp4", fs.readdirSync(fuera).length, orden.length);
    const delMp4 = (k) => fs.readFileSync(path.join(fuera, `${String(k + 1).padStart(5, "0")}.png`));
    const enteros = Array.from({ length: 18 }, (_, i) => Math.round((i * (real - 41)) / 17));
    await monta(nav, `fotogramas-${season}.png`, 2000, `<main style="grid-template-columns:repeat(9,1fr);gap:8px 10px;font-size:19px">${enteros.map((k) => `<div>${cuadros[orden[k]].t} ms<img style="border-radius:8px" src="${dato(delMp4(k))}"></div>`).join("")}</main>`);
    const recorta = (k, veces) => {
      const c = cuadros[orden[k]], q = cerca(c.caja, veces, 320), n = (v) => Math.round(v * 2), f = path.join(dir, "recorte.png");
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(fuera, `${String(k + 1).padStart(5, "0")}.png`), "-vf", `crop=${n(q.width)}:${n(q.height)}:${n(q.x)}:${n(q.y)},scale=320:320:flags=lanczos`, "-frames:v", "1", f]);
      return `<div>${c.t} ms<img style="border-radius:8px" src="${dato(fs.readFileSync(f))}"></div>`;
    };
    const vistos = [...Array(24).keys()].map((i) => real + 2 * Math.round((i + 1) * 4.6)), vuelo = lento.findIndex((i) => i >= sale - 18), resto = lento.length - vuelo;
    const ellas = [...Array(24).keys()].map((i) => real + 2 * (vuelo + Math.min(resto - 1, Math.round((i * (resto - 1)) / 23))));
    for (const [n, cuales, veces] of [["salto", vistos, 1.35], ["vuelo", ellas, 1.45]]) await monta(nav, `cerca-${n}-${season}.png`, 2000, `<main style="grid-template-columns:repeat(6,320px);gap:6px 10px;font-size:19px;padding:12px;justify-content:center">${cuales.map((k) => recorta(k, veces)).join("")}</main>`);
  } catch (e) { fs.writeFileSync(path.join(SALIDA, `fallo-video-${season}.png`), await toma().catch(() => Buffer.alloc(0))); fs.writeFileSync(path.join(SALIDA, `cuadros-${season}.json`), JSON.stringify(cuadros)); throw e; } finally { await ctx.close(); }
}

/** Cada dibujo aprobado al lado de cómo queda en la app: el mismo SVG metido entre sus capas, y el fichero encima de todo. */
async function dibujos(nav) {
  const estilos = [...fs.readFileSync(path.join(PUBLICO, "index.html"), "utf8").matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
  const page = await nav.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 3 });
  await page.route("**/banco.html", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!DOCTYPE html><meta charset="utf-8"><style>${estilos}</style><style>html,body{background:#0A0A0C;margin:0}.celda{position:absolute;left:0;top:0;width:260px;height:260px}.celda .ard{position:absolute;left:42px;top:52px;width:176px;height:176px}.celda svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:block}</style><div class="celda"></div>` }));
  await page.goto(BASE + "banco.html");
  const filas = [];
  for (const t of TODAS) {
    const svg = fs.readFileSync(`scripts/recursos/ardilla-temporadas/${t}.svg`, "utf8"), png = [];
    for (const claro of [false, true]) for (const modo of ["aprobado", "app"]) {
      await page.evaluate(({ svg, t, claro, modo }) => {
        const c = document.querySelector(".celda"), o = claro ? "-oscura" : ""; document.documentElement.style.background = document.body.style.background = claro ? "#F2F6F2" : "#0A0A0C";
        const parte = (id, otra) => { const s = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement; if (!s.querySelector("#" + id)) return ""; s.querySelector("#" + otra)?.remove(); return new XMLSerializer().serializeToString(s); };
        const ap = modo === "aprobado";
        c.innerHTML = `<span class="ard"><span class="ard-salto"><span class="ard-hueco"><span class="ard-cola"><span class="ard-mece"><img src="ardilla-cola${o}.webp"></span></span></span>${ap ? parte("detras", "delante") : ""}<img class="ard-cuerpo" src="ardilla-cuerpo${o}.webp"><i class="ard-ojo ${claro ? "ard-osc" : ""}"></i>${ap ? parte("delante", "detras") : `<i class="ard-comp" style="display:block;background-image:url(ardilla-${t}.webp)"></i>`}</span></span>`;
        const i = new Image(); i.src = `ardilla-${t}.webp`;
        return Promise.all([i.decode(), ...[...c.querySelectorAll("img")].map((x) => x.decode())]);
      }, { svg, t, claro, modo });
      png.push(await page.screenshot({ clip: { x: 0, y: 0, width: 260, height: 260 } }));
    }
    const dif = await page.evaluate(async (urls) => {
      const d = await Promise.all(urls.map(async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }));
      let mucho = 0, max = 0;
      for (let k = 0; k < d[0].length; k += 4) { const v = Math.max(Math.abs(d[0][k] - d[1][k]), Math.abs(d[0][k + 1] - d[1][k + 1]), Math.abs(d[0][k + 2] - d[1][k + 2])); if (v > 40) mucho++; if (v > max) max = v; }
      return { mucho, max, de: d[0].length / 4 };
    }, png.slice(0, 2).map(dato));
    console.log(`${t}: frente al aprobado, ${dif.mucho} de ${dif.de} puntos cambian más de 40 (el que más, ${dif.max})`);
    filas.push([t, png]);
  }
  await page.close();
  for (const [n, trozo] of [["1", filas.slice(0, 4)], ["2", filas.slice(4)]]) await monta(nav, `dibujos-${n}.png`, 1960, `<main style="grid-template-columns:repeat(4,1fr);gap:8px 12px"><div>Aprobado</div><div>En la app</div><div>Aprobado, en claro</div><div>En la app, en claro</div>${trozo.map(([t, p]) => `<h2>${t}</h2>${p.map((b) => `<img src="${dato(b)}">`).join("")}`).join("")}</main>`);
}

/** Lo que va detrás del cuerpo, a tamaño de botón y de carga, en tres densidades de pantalla y con la caja en fracciones de píxel:
    el dibujo aprobado (detrás de verdad) al lado del fichero con varios recortes. La primera columna es el marco de antes. */
async function bordes(nav) {
  const estilos = [...fs.readFileSync(path.join(PUBLICO, "index.html"), "utf8").matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
  const original = fs.readFileSync("scripts/ardilla-temporadas.mjs", "utf8"), DETRAS = ["otono", "pascua", "verano"], VIEJO = "inset:auto;left:1.724%;top:-13.793%;width:58.621%;height:110.345%;";
  const cambia = (t, de, a) => { if (!de.test(t)) throw new Error(`no encuentro ${de} en el guion`); return t.replace(de, a); };
  const formas = [["marco de antes", "1.5", VIEJO], ["1.5", "1.5", ""], ["2.5", "2.5", ""], ["3.5", "3.5", ""]];
  formas.forEach(([n, encoge, css], i) => {
    let g = cambia(original, /ENCOGE = [\d.]+/, `ENCOGE = ${encoge}`);
    if (css) g = cambia(g, /MARCO = \{[^}]*\}/, "MARCO = { x: 6, y: -48, ancho: 204, alto: 384 }");
    fs.writeFileSync("scripts/_borde.mjs", g); console.log(`recorte ${n}`);
    execFileSync("node", ["scripts/_borde.mjs", ...DETRAS], { stdio: "inherit" });
    fs.mkdirSync(path.join(PUBLICO, `_b${i}`), { recursive: true });
    for (const t of DETRAS) fs.copyFileSync(path.join(PUBLICO, `ardilla-${t}.webp`), path.join(PUBLICO, `_b${i}`, `ardilla-${t}.webp`));
  });
  fs.rmSync("scripts/_borde.mjs");
  for (const dpr of [2, 2.75, 3.5]) for (const [sitio, lado, claro] of [["boton", 37.6, false], ["carga", 116, false], ["carga-claro", 116, true]]) {
    const page = await nav.newPage({ viewport: { width: Math.ceil(lado * 1.5 * 5 + 20), height: Math.ceil(lado * 1.4 * 9 + 20) }, deviceScaleFactor: dpr });
    await page.route("**/banco.html", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!DOCTYPE html><meta charset="utf-8"><style>${estilos}</style><style>html,body{background:${claro ? "#F2F6F2" : "#17171B"}!important;margin:0}body::before,body::after{display:none!important}.ard{position:absolute!important;width:${lado}px;height:${lado}px}.ard svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:block}</style><main></main>` }));
    await page.goto(BASE + "banco.html");
    const svgs = Object.fromEntries(DETRAS.map((t) => [t, fs.readFileSync(`scripts/recursos/ardilla-temporadas/${t}.svg`, "utf8")])), o = claro ? "-oscura" : "";
    const sitios = await page.evaluate(async ({ svgs, DETRAS, formas, lado, o }) => {
      const parte = (svg, id, otra) => { const s = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement; if (!s.querySelector("#" + id)) return ""; s.querySelector("#" + otra)?.remove(); return new XMLSerializer().serializeToString(s); };
      let html = ""; const cajas = [];
      DETRAS.forEach((t, a) => [0, .3, .65].forEach((fr, b) => { for (let c = 0; c < 5; c++) {
        const x = 10 + c * Math.round(lado * 1.5) + fr, y = 10 + lado * .25 + (a * 3 + b) * Math.round(lado * 1.4) + fr;
        cajas.push({ t, fr, c, x: Math.floor(x - lado * .1), y: Math.floor(y - lado * .2), w: Math.ceil(lado * 1.2), h: Math.ceil(lado * 1.25) });
        html += `<span class="ard" style="left:${x}px;top:${y}px"><span class="ard-salto"><span class="ard-hueco"><span class="ard-cola"><span class="ard-mece"><img src="ardilla-cola${o}.webp"></span></span></span>${c ? "" : parte(svgs[t], "detras", "delante")}<img class="ard-cuerpo" src="ardilla-cuerpo${o}.webp"><i class="ard-ojo ${o && "ard-osc"}"></i>${c ? `<i class="ard-comp" style="display:block;${formas[c - 1][2]}background-image:url(_b${c - 1}/ardilla-${t}.webp)"></i>` : parte(svgs[t], "delante", "detras")}</span></span>`;
      } }));
      document.querySelector("main").innerHTML = html;
      await Promise.all([...document.images].map((i) => i.decode()));
      await Promise.all(DETRAS.flatMap((t) => formas.map((_, i) => { const x = new Image(); x.src = `_b${i}/ardilla-${t}.webp`; return x.decode(); })));
      return cajas;
    }, { svgs, DETRAS, formas, lado, o });
    await page.waitForTimeout(300);
    const foto = await page.screenshot({ path: path.join(SALIDA, `borde-${sitio}-${dpr}.png`) });
    const notas = await page.evaluate(async ({ url, sitios, dpr }) => {
      const i = new Image(); i.src = url; await i.decode();
      const l = document.createElement("canvas"); l.width = i.naturalWidth; l.height = i.naturalHeight; const x = l.getContext("2d", { willReadFrequently: true }); x.drawImage(i, 0, 0);
      const datos = (s) => x.getImageData(Math.round(s.x * dpr), Math.round(s.y * dpr), Math.round(s.w * dpr), Math.round(s.h * dpr)).data;
      return sitios.filter((s) => s.c).map((s) => { const a = datos(sitios.find((r) => r.t === s.t && r.fr === s.fr && !r.c)), b = datos(s); let mucho = 0, max = 0;
        for (let k = 0; k < a.length; k += 4) { const v = Math.max(...[0, 1, 2].map((j) => Math.abs(a[k + j] - b[k + j]))); if (v > 48) mucho++; if (v > max) max = v; } return [s.t, s.fr, s.c, mucho, max]; });
    }, { url: dato(foto), sitios, dpr });
    for (const t of DETRAS) console.log(`${sitio} x${dpr} ${t}: ${formas.map(([n], i) => `${n}: ${notas.filter((v) => v[0] === t && v[2] === i + 1).map((v) => `${v[3]}/${v[4]}`).join(" ")}`).join(" | ")}`);
    await page.close();
  }
}

/** Monta una página con las imágenes dentro y la captura entera. */
async function monta(nav, nombre, ancho, html) {
  const page = await nav.newPage({ viewport: { width: ancho, height: 100 } });
  await page.setContent(`<meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{background:#66706B;color:#fff;font:600 27px/1.2 system-ui,"DejaVu Sans",sans-serif}
    main{display:grid;gap:14px 24px;padding:26px 30px 34px;text-align:center}img{display:block;width:100%;border-radius:22px}h2{font-size:23px;grid-column:1/-1;text-align:left;padding-top:10px}</style>${html}`, { waitUntil: "load" });
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await page.screenshot({ path: path.join(SALIDA, nombre), fullPage: true });
  await page.close();
}
const dato = (b) => `data:image/png;base64,${b.toString("base64")}`;

fs.mkdirSync(path.join(SALIDA, "webp"), { recursive: true });
const antes = Object.fromEntries(TODAS.map((t) => [t, fs.existsSync(path.join(PUBLICO, `ardilla-${t}.webp`)) ? fs.readFileSync(path.join(PUBLICO, `ardilla-${t}.webp`)) : null]));
execFileSync("node", ["scripts/ardilla-temporadas.mjs"], { stdio: "inherit" });
for (const t of TODAS) if (antes[t]) console.log(`${t}: ${antes[t].equals(fs.readFileSync(path.join(PUBLICO, `ardilla-${t}.webp`))) ? "igual que el de la rama" : "DISTINTO del de la rama"}`);
for (const t of TODAS) fs.copyFileSync(path.join(PUBLICO, `ardilla-${t}.webp`), path.join(SALIDA, "webp", `ardilla-${t}.webp`));
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${servidor.address().port}/`, nav = await chromium.launch(), fallos = [];
const prueba = async (que, f) => { const t = Date.now(); try { await f(); } catch (e) { fallos.push(`${que}: ${e.message}`); console.log(`NO ${fallos.at(-1)}`); } console.log(`(${que}: ${Math.round((Date.now() - t) / 1000)} s)`); };
if (PASOS.includes("dibujos")) await prueba("dibujos", () => dibujos(nav));
if (PASOS.includes("bordes")) await prueba("bordes", () => bordes(nav));
for (const s of TEMPORADAS) {
  if (PASOS.includes("lamina")) await prueba(`lámina de ${s}`, () => lamina(nav, s));
  if (PASOS.includes("video")) await prueba(`vídeo de ${s}`, () => video(nav, s, "dark"));
}
await nav.close(); servidor.close();
console.log(fallos.length ? `FALTA:\n${fallos.join("\n")}` : "TODO");
process.exit(fallos.length ? 1 : 0);
