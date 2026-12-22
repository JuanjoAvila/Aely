// Tema claro en WebKit, iPhone 14 e iPad: las pruebas y la apertura fotograma a fotograma, antes (public de la base) y despues. No mide tiempos del movil.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync, spawn } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const sh = (c) => execFileSync("bash", ["-c", c], { stdio: "inherit" });
sh("npx playwright install webkit --with-deps");
const D = path.resolve("..", "antes"); sh(`mkdir -p ${D} && git archive 2e4e3431a public | tar -x -C ${D}`);
// 1. La apertura, como la app de iPhone (Capacitor simulado), con lo que se ve en cada fotograma
const { webkit, devices } = await import("@playwright/test").then((m) => m.default ? { ...m, ...m.default } : m);
const { seedLoggedInDashboard } = await import(path.resolve("e2e/fixtures.mjs"));
const S = [["antes", D + "/public", 5601], ["despues", path.resolve("public"), 5602]].map(([v, d, p]) => [v, p, spawn("npx", ["--yes", "serve", d, "-l", String(p)], { stdio: "ignore", detached: true })]);
await new Promise((r) => setTimeout(r, 8000));
const out = []; const di = (t) => { console.log(t); out.push(t); fs.writeFileSync(sal + "/apertura.txt", out.join("\n") + "\n"); };
const b = await webkit.launch();
for (const [v, p] of S) for (const [ap, dev] of [["iphone", "iPhone 14"], ["ipad", "iPad (gen 7)"]]) for (const n of [1, 2, 3]) {
  const { defaultBrowserType, ...d } = devices[dev], nom = `${v}-${ap}-${n}`;
  const c = await b.newContext({ ...d, serviceWorkers: "block", recordVideo: { dir: sal + "/v", size: d.viewport } }), g = await c.newPage();
  try {
    await g.addInitScript(() => {
      window.Capacitor = { getPlatform: () => "ios", isNativePlatform: () => true, Plugins: {} };
      const q = (s) => document.querySelector(s), F = window.__F = [], op = (n) => n ? +(+getComputedStyle(n).opacity).toFixed(2) : 0;
      const mira = () => { const l = q("#mc-load"), t = q(".mcl-tapa .ard-salto"), a = q("body>.ard");
        F.push({ t: Math.round(performance.now()), telon: op(l), palabra: op(q(".mcl-name")), salto: t && !q(".mcl-espera") ? Math.round(new DOMMatrix(getComputedStyle(t).transform).f) : null,
          vuela: a ? Math.round(a.getBoundingClientRect().top) : null, toca: !!(l && l.style.pointerEvents === "none"), react: !!(q("#root") && q("#root").firstChild) });
        if (F.length < 1200) requestAnimationFrame(mira); };
      requestAnimationFrame(mira);
    });
    await seedLoggedInDashboard(g, { __seenVersion: "dev", accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }], settings: { autoPrices: false, theme: "light", lang: "es", globito: true } });
    await g.goto(`http://127.0.0.1:${p}/`, { waitUntil: "commit" });
    await g.waitForFunction(() => document.querySelector("#root")?.firstChild && !document.querySelector("#mc-load,.mcl-tapa,body>.ard"), null, { timeout: 30000 });
    await g.waitForTimeout(500);
    const F = await g.evaluate(() => window.__F), i0 = F.findIndex((f) => f.toca), T0 = F[i0]?.t, primero = (f) => { const x = F.find(f); return x ? x.t - T0 : null; };
    const enc = F.filter((f) => f.telon < 0.95 && f.react && f.toca && f.salto !== null).length; // sin despegar, con el fondo ya abriendose
    di(`${nom}: se puede tocar 0 · la palabra se va ${primero((f) => f.toca && f.palabra < 1)} · se agacha (sale de la carga) ${primero((f) => f.vuela !== null)} · el fondo empieza a abrirse ${primero((f) => f.toca && f.telon < 1)} · Inicio a la vista ${primero((f) => f.toca && f.telon === 0)} · fotogramas con ella parada o cayendo encima de Inicio ${enc}`);
    fs.writeFileSync(`${sal}/${nom}.json`, JSON.stringify(F.filter((f) => f.t > T0 - 700 && f.t < T0 + 2600)));
  } catch (e) { di("MALA " + nom + " " + String(e.message || e).slice(0, 300)); }
  const vid = g.video(); await c.close();
  if (vid) { const f = await vid.path(); fs.renameSync(f, `${sal}/${nom}.webm`); }
}
await b.close();
for (const f of fs.readdirSync(sal).filter((x) => x.endsWith(".webm") && /-1\./.test(x))) { // hoja de fotogramas: los que cambian, 25 por segundo
  spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${sal}/${f}`, "-vf", "mpdecimate=hi=200:lo=100:frac=0.02,scale=190:-1,tile=12x5", "-frames:v", "2", "-vsync", "vfr", `${sal}/${f.replace(".webm", "")}-hoja%d.png`]);
}
for (const [, , h] of S) { try { process.kill(-h.pid); } catch {} }
// 2. Las pruebas, en iPhone y en iPad de pie
let mal = 0;
for (const spec of ["ardilla-novedades", "splash", "ardilla-motor"]) {
  const r = spawnSync("npx", ["playwright", "test", "--config=playwright.ios.config.mjs", spec + ".spec.mjs", "--project=webkit", "--project=webkit-ipad", "--workers=2"], { encoding: "utf8", maxBuffer: 1e8, env: { ...process.env, MC_IOS_TESTDIR: "e2e", MC_IOS_IPAD: "1" } });
  fs.writeFileSync(`${sal}/webkit-${spec}.txt`, r.stdout + r.stderr); if (r.status) mal = 1;
  di(`EXIT webkit ${spec} ${r.status} · ` + (r.stdout.match(/^\s*\d+ (passed|failed|skipped).*$/gm) || []).map((x) => x.trim()).join(" · "));
  for (const x of new Set(r.stdout.match(/^\s+\d+\) .*$/gm) || [])) di("   " + x.trim().slice(0, 220));
}
process.exit(mal);
