// Unión de la 346 contra la 342 (ae3c6431b). SPEC: k/4 = Node; huecos = registro; «igual tema» y «pc tema» = capturas. Datos inventados.
import { execSync, spawn } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { gunzipSync } from "node:zlib";
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const sal = path.resolve(process.argv[2]), aqui = process.cwd(), SPEC = process.env.SPEC, T = process.env.RUNNER_TEMP, BASE = "ae3c6431b6e7a2d715de17c632ffed3dd259c6c5";
const req = createRequire(path.join(aqui, "package.json")), { chromium, devices } = req("@playwright/test");
const fx = await import(pathToFileURL(path.join(aqui, "e2e/fixtures.mjs")).href);
const HOY = "2026-10-14", TABS = ["inicio", "gastos", "plan", "cartera"], log = [];
const di = (...a) => { const s = a.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" "); console.log(s); log.push(s); };
fs.mkdirSync(sal, { recursive: true });
const sirve = async (dir, puerto) => { spawn("npx", ["--yes", "serve", "public", "-l", String(puerto)], { cwd: dir, stdio: "ignore", detached: true }).unref();
  for (let i = 0; i < 60; i++) { try { if ((await fetch("http://127.0.0.1:" + puerto)).ok) return "http://127.0.0.1:" + puerto + "/"; } catch {} await new Promise((r) => setTimeout(r, 500)); } throw new Error("no sirve " + dir); };
const nombres = ["Supermercado", "Gasolinera", "Farmacia", "Restaurante", "Librería"];
function datos(theme, extra) {
  const b = fx.estadoHeredado(HOY); b.expenses.forEach((e, i) => { if (e.merchant === "Movimiento sintético") e.merchant = nombres[i % 5]; });
  return { ...b, __seedOnce: true, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })), settings: { lang: "es", autoPrices: false, theme, budgetCycle: true, ...extra },
    fixed: [18, 20, 22, 25, 28].map((day, i) => ({ id: "r" + i, name: "Recibo " + (i + 1), amount: 20 + i * 7, day, freq: "mes", account: "sabadell" })).concat([["Música",8],["Vídeo",17]].map(([name,day],i)=>({ id: "s" + i, name, amount: 9.99, day, freq: "mes", account: "sabadell", category: "suscripciones" }))),
    goals: [{ id: "g1", name: "Viaje", target: 1500, saved: 400, icon: "✈️" }, { id: "g2", name: "Bici", target: 600, saved: 150, icon: "🚲" }] };
}
async function abre(br, base, ctx, theme, extra) {
  const c = await br.newContext({ locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block", reducedMotion: "reduce", ...ctx });
  const page = await c.newPage(); page.on("pageerror", (e) => di("  ERROR página", String(e).slice(0, 200)));
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await fx.seedLoggedInDashboard(page, datos(theme, extra)); await page.goto(base);
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30000 }); await fx.dismissNews(page); await page.waitForTimeout(2500);
  return page;
}
const ve = async (page, tour) => { await page.locator('.botnav [data-tour="' + tour + '"]').click(); await page.waitForTimeout(900); };
const mide = (page) => page.evaluate(() => { const h = document.querySelector(".page.page-scroll-host"), r = h.getBoundingClientRect(), s = getComputedStyle(h); const pl = parseFloat(s.paddingLeft), pr = parseFloat(s.paddingRight);
  return { ancho: document.documentElement.classList.contains("mc-ancho"), pc: document.documentElement.classList.contains("mc-pc"), fino: matchMedia("(hover:hover) and (pointer:fine)").matches, pagina: Math.round(r.width), contenido: Math.round(r.width - pl - pr), pct: Math.round((r.width - pl - pr) / innerWidth * 100), barra: Math.round(document.querySelector(".botnav-row").getBoundingClientRect().width), sobra: h.scrollWidth - h.clientWidth }; });
const PC = [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440], [1366, 633], [1280, 585], [640, 900]];
const br = await chromium.launch();
async function pc(base, et, temas) {
  for (const tema of temas) for (const [width, height] of PC) {
    const page = await abre(br, base, { viewport: { width, height } }, tema);
    for (const x of TABS) { await ve(page, x); di(et, tema, width + "x" + height, x, await mide(page)); await page.screenshot({ path: path.join(sal, [et, tema, width + "x" + height, x].join("-") + ".png") }); }
    await page.context().close();
  }
}
const foco = (page) => page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return "body"; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return (e.getAttribute("aria-label") || e.textContent || e.className || e.tagName).trim().slice(0, 24) + (r.right <= 0 || r.left >= innerWidth ? " FUERA" : "") + (s.outlineStyle === "none" && s.boxShadow === "none" ? " sin-aro" : ""); });
async function mandos(base, et) {
  const page = await abre(br, base, { viewport: { width: 1440, height: 900 } }, "green");
  const l = []; for (let i = 0; i < 22; i++) { await page.keyboard.press("Tab"); l.push(await foco(page)); } di(et, "tabulador Inicio:", l);
  const abierto = { ajustes: [() => page.evaluate(() => window.dispatchEvent(new Event("mc-open-settings"))), ".settings-push.aj-cajon.open"],
    apuntar: [() => page.locator(".botnav-fab").click(), ".v4-exp-sheet"], perfil: [() => page.locator(".page-scroll-host .v4-ava, .page-scroll-host .avatar, .page-scroll-host [aria-label*='erfil']").first().click({ timeout: 4000 }), ".profile-pull.open"] };
  for (const [n, [abre2, sel]] of Object.entries(abierto)) try { await abre2(); await page.waitForTimeout(900); const a = await page.locator(sel).count(); await page.keyboard.press("Escape"); await page.waitForTimeout(1200); di(et, "Escape", n, "abierto", a, "tras Escape", await page.locator(sel).count()); if (await page.locator(sel).count()) { await page.goBack(); await page.waitForTimeout(1200); } } catch (e) { di(et, "Escape", n, "FALLO", String(e).slice(0, 160)); }
  await ve(page, "gastos");
  await page.locator(".page-scroll-host button.v4-mov").first().click(); await page.waitForTimeout(900); const hojas = () => page.locator(".sheetback:visible, .v4-sheet:visible, [role=dialog]:visible").count();
  const h0 = await hojas(); await page.screenshot({ path: path.join(sal, et + "-ficha-gasto.png") }); await page.keyboard.press("Escape"); await page.waitForTimeout(1200); di(et, "Escape ficha de gasto", h0, "->", await hojas());
  if (await hojas()) { await page.goBack(); await page.waitForTimeout(1200); }
  await page.locator(".botnav-fab").click(); await page.waitForTimeout(900); await page.keyboard.type("42"); di(et, "Apuntar, teclear 42:", (await page.locator(".v4-exp-sheet").innerText()).slice(0, 60).replace(/\n/g, " | "));
  let fuera = 0; for (let i = 0; i < 45; i++) { await page.keyboard.press("Tab"); if (await page.evaluate(() => !document.activeElement.closest(".v4-exp-sheet"))) fuera++; } di(et, "Apuntar, tabulador: de 45, fuera de la hoja", fuera);
  await page.goBack(); await page.waitForTimeout(1200);
  const y = () => page.evaluate(() => [document.querySelector(".page-scroll-host").scrollTop, Math.round((document.querySelector('.gx-izq>.gx-secc[aria-hidden="false"]') || {}).scrollTop || 0)]);
  for (const [n, x] of [["margen izquierdo", 30], ["columna izquierda", 420], ["lista", 1000], ["margen derecho", 1420]]) { await page.evaluate(() => { document.querySelector(".page-scroll-host").scrollTop = 0; }); await page.mouse.move(x, 600); await page.mouse.wheel(0, 400); await page.waitForTimeout(500); di(et, "rueda Gastos", n, await y()); }
  await page.context().close();
}
/* La 342 publicada, en su propia carpeta: se comprueba que es ese commit y se construye igual que la rama. */
const base342 = (min) => { const d = path.join(T, "p342");
  execSync(`git clone -q --shared --no-checkout . ${d} && cd ${d} && git checkout -q -B beta ${BASE} && test "$(git rev-parse HEAD)" = ${BASE} && echo BASE-342-OK && ln -s ${aqui}/node_modules node_modules && GITHUB_SHA= node scripts/build-app.mjs${min ? " && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs" : ""}`, { stdio: "inherit", shell: "/bin/bash" });
  di("BASE-342-OK"); return d; };
let mal = 0;
if (/^\d\/\d$/.test(SPEC)) {
  const { spawnSync } = await import("node:child_process"), env = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" }, corre = (a, cwd) => spawnSync("node", a, { cwd, encoding: "utf8", maxBuffer: 1 << 28, env });
  execSync("git checkout -q -- public"); fs.copyFileSync(T + "/legible/index.html", "public/index.html"); execSync("git checkout -q -B beta");
  const p = JSON.parse(corre(["scripts/run-tests.mjs", "--list", "--part", "unit", "--shard", SPEC]).stdout.trim().split("\n").pop()), txt = fs.readFileSync("scripts/run-tests.mjs", "utf8");
  const cmd = (x) => { const i = txt.indexOf('["' + x + '", ["node",'); return i < 0 ? null : JSON.parse(txt.slice(i, txt.indexOf("]]", i) + 2))[1].slice(1); }, rojas = [];
  for (const x of p.steps) { const a = cmd(x); if (!a) { rojas.push(x); di(x, "SIN ORDEN"); continue; }
    const t0 = Date.now(), r = corre(a); di(x, "EXIT", r.status, ((Date.now() - t0) / 1000).toFixed(1) + " s"); if (r.status !== 0) { rojas.push(x); fs.writeFileSync(path.join(sal, "rojo-" + x + ".txt"), r.stdout + r.stderr); console.log((r.stdout + r.stderr).slice(-3000)); } }
  if (rojas.length) { mal++; const B = base342(false); for (const x of rojas) { const a = cmd(x); if (a) { const r = corre(a, B); di("EN LA 342", x, "EXIT", r.status); fs.writeFileSync(path.join(sal, "en-342-" + x + ".txt"), r.stdout + r.stderr); } } }
  di("NODE", SPEC + ":", p.steps.length, "pasos; rojos:", rojas.join(",") || "ninguno", "; Deno en este trozo (no corrido):", !!p.deno);
  fs.copyFileSync(T + "/min.html", "public/index.html");
} else if (SPEC === "huecos") {
  const B = base342(false); di("PESO minificada", fs.statSync(T + "/min.html").size);
  try { di(execSync(`node .github/nube/huecos.mjs ${aqui} ${B} ${sal}/huecos.json`, { encoding: "utf8", maxBuffer: 1 << 28 })); } catch (e) { mal++; di("huecos ROTO", String(e.stderr || e).slice(-1500)); }
} else {
  const [que, tema] = SPEC.split(" "), viejo = base342(true), A = await sirve(viejo, 4701), B = await sirve(aqui, 4702); let n = 0;
    const lienzo = await (await br.newContext()).newPage();
    const difiere = (a, b) => lienzo.evaluate(async ([a, b]) => { const c = async (x) => { const i = await createImageBitmap(await (await fetch("data:image/png;base64," + x)).blob()), k = new OffscreenCanvas(i.width, i.height).getContext("2d"); k.drawImage(i, 0, 0); return k.getImageData(0, 0, i.width, i.height); }; const p = await c(a), q = await c(b); if (p.width !== q.width || p.height !== q.height) return -1; let m = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i] !== q.data[i] || p.data[i + 1] !== q.data[i + 1] || p.data[i + 2] !== q.data[i + 2]) m++; return m; }, [a.toString("base64"), b.toString("base64")]);
    const casos = [["movil", 390, 844], ["movil-pequeno", 360, 640], ["movil-tumbado", 844, 390], ["ipad-vertical", 834, 1194], ["ipad-horizontal", 1194, 834], ["ipad13-vertical", 1024, 1366], ["ipad13-horizontal", 1366, 1024], ["tableta-grande", 1480, 924], ["tableta-baja", 960, 552]];

  const compara = async (et, ctx, toca, tieneQueSerIgual) => { const fotos = [];
    for (const base of [A, B, A]) { const page = await abre(br, base, ctx, tema), f = {}, foto = async (x) => { await page.waitForTimeout(1200); f[x] = await page.screenshot({ animations: "disabled" }); };
      for (const x of TABS) { const b = page.locator('.botnav [data-tour="' + x + '"]'); await (toca ? b.tap() : b.click()); await foto(x); if (x === "gastos" && !toca) { await fx.gastosSeccion(page, "subs"); await foto("subs"); } }
      await page.locator('.botnav [data-tour="inicio"]').click(); await page.waitForTimeout(900);
      await page.evaluate(() => window.dispatchEvent(new Event("mc-open-settings"))); await foto("ajustes"); await page.evaluate(() => history.back()); await page.waitForTimeout(1200);
      await page.locator(".page.page-scroll-host .v4-avatar").first().click(); await foto("perfil"); fotos.push(f); await page.context().close(); }
    for (const x of Object.keys(fotos[0])) { n++; const d = await difiere(fotos[0][x], fotos[1][x]), ruido = await difiere(fotos[0][x], fotos[2][x]), cae = d !== 0 && tieneQueSerIgual; if (cae) mal++;
      if (d || !toca) for (const [i, s] of [[0, "antes"], [1, "despues"]]) fs.writeFileSync(path.join(sal, [cae ? "dif" : "ver", tema, et, x, s].join("-") + ".png"), fotos[i][x]);
      di(tema, et, x, "px distintos", d, "ruido 342-342", ruido, cae ? "MIRAR" : tieneQueSerIgual ? "" : "(cambio pedido)"); } };
  if (que === "igual") for (const [et, w, h] of casos) await compara(et, { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, true, true);
  // En el ordenador a 1440x900 la maqueta es la de antes; a 1920 crece y a 1280x585 deja la columna de móvil.
  else for (const [w, h] of [[1440, 900], [1920, 1080], [1280, 585]]) await compara("pc-" + w + "x" + h, { viewport: { width: w, height: h } }, false, w === 1440);
  di("COMPARADAS", n, "distintas sin esperarlo", mal);
}
if (mal) process.exitCode = 1;
fs.writeFileSync(path.join(sal, "salida.txt"), log.join("\n") + "\nFIN\n"); await br.close(); process.exit(process.exitCode || 0);
