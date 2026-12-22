// La primera apertura tras actualizar, con Navidad, en los cinco temas: Chromium (Pixel 5) y WebKit (iPhone 14), fotograma a fotograma. No mide tiempos del movil.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync, spawn } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
execFileSync("bash", ["-c", "npx playwright install webkit --with-deps; which ffmpeg || sudo apt-get install -y ffmpeg"], { stdio: "inherit" });
const pw = await import("@playwright/test").then((m) => m.default ? { ...m, ...m.default } : m), { devices } = pw;
const { seedLoggedInDashboard } = await import(path.resolve("e2e/fixtures.mjs"));
const S = spawn("npx", ["--yes", "serve", path.resolve("public"), "-l", "5602"], { stdio: "ignore", detached: true }); await new Promise((r) => setTimeout(r, 8000));
const out = []; const di = (t) => { console.log(t); out.push(t); fs.writeFileSync(sal + "/apertura.txt", out.join("\n") + "\n"); };
let mal = 0;
for (const [mot, dev] of [["chromium", "Pixel 5"], ["webkit", "iPhone 14"]]) {
  const b = await pw[mot].launch();
  for (const theme of ["light", "green", "dark", "blue", "cyber"]) {
    const { defaultBrowserType, ...d } = devices[dev], nom = `${mot}-${theme}`;
    const c = await b.newContext({ ...d, serviceWorkers: "block", recordVideo: { dir: sal + "/v", size: d.viewport } }), g = await c.newPage();
    try {
      await g.addInitScript((ios) => {
        if (ios) window.Capacitor = { getPlatform: () => "ios", isNativePlatform: () => true, Plugins: {} };
        const q = (s) => document.querySelector(s), F = window.__F = [], op = (n) => n ? +(+getComputedStyle(n).opacity).toFixed(2) : 0;
        const mira = () => { const l = q("#mc-load"), t = q(".mcl-tapa .ard-salto"), a = q("body>.ard");
          F.push({ t: Math.round(performance.now()), telon: op(l), salto: t && !q(".mcl-espera") ? Math.round(new DOMMatrix(getComputedStyle(t).transform).f) : null,
            vuela: a ? Math.round(a.getBoundingClientRect().top) : null, toca: !!(l && l.style.pointerEvents === "none"), react: !!(q("#root") && q("#root").firstChild), hoja: !!q(".wn-panel"), gorro: !!q("body>.ard .ard-comp,.mcl-tapa .ard-comp") });
          if (F.length < 2000) requestAnimationFrame(mira); };
        requestAnimationFrame(mira);
      }, mot === "webkit");
      await seedLoggedInDashboard(g, { __seenVersion: "4.22.0", accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }], settings: { autoPrices: false, theme, lang: "es", globito: true, season: "navidad" } });
      await g.goto("http://127.0.0.1:5602/", { waitUntil: "commit" });
      await g.locator(".wn-panel").waitFor({ timeout: 30000 }); await g.waitForTimeout(700);
      const F = await g.evaluate(() => window.__F);
      const enc = F.filter((f) => f.telon < 0.95 && f.react && f.toca && f.salto !== null).length, aire = F.filter((f) => f.vuela !== null), hoja = F.find((f) => f.hoja);
      const bajo = F.filter((f) => f.hoja && (f.vuela !== null || f.salto !== null)).length, sin = aire.filter((f) => !f.gorro).length;
      if (enc || bajo || sin || !aire.length) mal = 1;
      di(`${nom}: parada encima de Inicio ${enc} · fotogramas por el aire ${aire.length} · sin gorro ${sin} · con Novedades aun volando ${bajo} · Novedades ${hoja.t - aire.at(-1)?.t} ms tras el vuelo`);
    } catch (e) { mal = 1; di("MALA " + nom + " " + String(e.message || e).slice(0, 300)); }
    const vid = g.video(); await c.close(); if (vid) fs.renameSync(await vid.path(), `${sal}/${nom}.webm`);
  }
  await b.close();
}
for (const f of fs.readdirSync(sal).filter((x) => x.endsWith(".webm")))
  spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${sal}/${f}`, "-vf", "mpdecimate=hi=200:lo=100:frac=0.02,scale=190:-1,tile=12x5", "-frames:v", "2", "-vsync", "vfr", `${sal}/${f.replace(".webm", "")}-hoja%d.png`]);
try { process.kill(-S.pid); } catch {}
process.exit(mal);
