// WebKit, base contra arreglo (y la junta de la 314) en la misma maquina y alternados: 1) lo que se para en el aire; 2) las pruebas de ardilla-novedades.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync, spawn } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const sh = (c) => execFileSync("bash", ["-c", c], { stdio: "inherit" }), D = path.resolve("..", "versiones");
sh("npx playwright install webkit --with-deps"); sh(`mkdir -p ${D} && cp -r public ${D}/final`);
const V = ["final"];
for (const [n, c] of [["base", "2e4e3431a"], ["junta", "claude/nube-junta-juntas"]]) try {
  sh(`git fetch -q --depth=1 origin ${c} 2>/dev/null && git worktree add --detach ${D}/w-${n} FETCH_HEAD || git worktree add --detach ${D}/w-${n} ${c}; ln -s $PWD/node_modules ${D}/w-${n}/node_modules; cd ${D}/w-${n} && node scripts/build-app.mjs && cp -r public ${D}/${n}`); V.unshift(n);
} catch (e) { console.log("SIN " + n + " " + String(e.message).slice(0, 200)); }
const out = []; const di = (t) => { console.log(t); out.push(t); fs.writeFileSync(sal + "/resumen.txt", out.join("\n") + "\n"); };
di("versiones " + V.join(" "));
const { webkit, devices } = await import("@playwright/test").then((m) => m.default ? { ...m, ...m.default } : m), { seedLoggedInDashboard } = await import(path.resolve("e2e/fixtures.mjs"));
const S = V.map((v, i) => [v, 5601 + i, spawn("npx", ["--yes", "serve", `${D}/${v}`, "-l", String(5601 + i)], { stdio: "ignore", detached: true })]); await new Promise((r) => setTimeout(r, 9000));
const b = await webkit.launch(), T = [];
for (let n = 1; n <= 8; n++) for (const theme of ["light", "green"]) for (const [v, p] of n % 2 ? S : [...S].reverse()) for (const season of v === "junta" ? ["navidad", "off"] : ["off"]) {
  const { defaultBrowserType, ...d } = devices["iPhone 14"], c = await b.newContext({ ...d, serviceWorkers: "block" }), g = await c.newPage(), nom = `${v}${season === "navidad" ? "+gorro" : ""} ${theme}`;
  try {
    await g.addInitScript(() => {
      window.Capacitor = { getPlatform: () => "ios", isNativePlatform: () => true, Plugins: {} };
      const q = (s) => document.querySelector(s), F = window.__F = [];
      const mira = () => { const l = q("#mc-load"), a = q("body>.ard"), m = a && new DOMMatrix(getComputedStyle(a).transform);
        F.push([Math.round(performance.now()), l ? +(+getComputedStyle(l).opacity).toFixed(2) : 0, a ? 1 : 0, m ? Math.round(m.e * 10) / 10 : 0, m ? Math.round(m.f * 10) / 10 : 0]);
        if (F.length < 3000) requestAnimationFrame(mira); };
      requestAnimationFrame(mira);
    });
    await seedLoggedInDashboard(g, { __seenVersion: "dev", accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }], settings: { autoPrices: false, theme, lang: "es", globito: true, season } });
    await g.goto(`http://127.0.0.1:${p}/`, { waitUntil: "commit" });
    await g.waitForFunction(() => document.querySelector("#root")?.firstChild && !document.querySelector("#mc-load,.mcl-tapa,body>.ard"), null, { timeout: 30000, polling: 500 });
    const F = (await g.evaluate(() => window.__F)).filter((f) => f[2]), i0 = F.findIndex((f) => f[3] || f[4]), A = F.slice(Math.max(0, i0));
    let hueco = 0, clavada = 0, encima = 0, desde = A[0][0];
    for (let i = 1; i < A.length; i++) { hueco = Math.max(hueco, A[i][0] - A[i - 1][0]); if (A[i][3] !== A[i - 1][3] || A[i][4] !== A[i - 1][4]) desde = A[i][0]; else clavada = Math.max(clavada, A[i][0] - desde); }
    for (let i = 1; i < i0; i++) if (F[i][1] < .95) encima += F[i][0] - F[i - 1][0]; // sin despegar y con la carga ya abriendose
    const r = { nom, n, vuelo: A.at(-1)[0] - A[0][0], fot: A.length, hueco, clavada, encima, agachada: i0 > 0 ? F[i0][0] - F[0][0] : null }; T.push({ ...r, A }); di(JSON.stringify(r));
  } catch (e) { di("MALA " + nom + " " + n + " " + String(e.message || e).slice(0, 200)); }
  await c.close();
}
await b.close(); for (const [, , h] of S) { try { process.kill(-h.pid); } catch {} }
fs.writeFileSync(sal + "/vuelos.json", JSON.stringify(T));
const med = (L) => [...L].sort((a, b) => a - b)[L.length >> 1];
for (const nom of new Set(T.map((t) => t.nom))) { const R = T.filter((t) => t.nom === nom), c = (k) => { const L = R.map((r) => r[k]); return `${k} ${med(L)} (${Math.min(...L)} a ${Math.max(...L)})`; }; di(`MEDIANA ${nom} x${R.length}: ` + ["vuelo", "fot", "hueco", "clavada", "encima", "agachada"].map(c).join(" · ")); }
// 2. Las pruebas, contra cada version. Sin service worker, que en WebKit se salta los `page.route`.
const cfg = fs.readFileSync("playwright.ios.config.mjs", "utf8"); fs.writeFileSync("playwright.ios.config.mjs", cfg.replace('trace: "off",', 'trace: "off", serviceWorkers: "block",'));
const s = "e2e/ardilla-novedades.spec.mjs", a = fs.readFileSync(s, "utf8");
const x = a.replace("if (l && v.abre === null) {", 'if (l && v.abre === null) { const cr = l.getAnimations().map((y) => [y.transitionProperty, y.startTime, y.effect.getTiming().delay, y.currentTime]); if (cr.length) (v.crudo = v.crudo || []).push([Math.round(performance.now()), Math.round(document.timeline.currentTime), v.agacha, cr]);')
  .replace("expect(v.vuelos).toEqual([true]);\n    expect(v.abre - v.agacha", 'console.log("DATO " + JSON.stringify([test.info().title.slice(-60), Math.round(v.abre - v.agacha), v.crudo]));\n    expect(v.vuelos).toEqual([true]);\n    expect(v.abre - v.agacha');
if (!x.includes("DATO") || !x.includes("v.crudo")) throw new Error("sin crudo"); fs.writeFileSync(s, x);
let mal = 0;
for (const [v, g, n] of [["final", "", 2], ["base", "espera a que se pose|hilo ocupado", 2], ["final", "hilo ocupado", 10], ["base", "hilo ocupado", 10]]) {
  if (!V.includes(v)) continue; sh(`rm -rf public && cp -r ${D}/${v} public`);
  const r = spawnSync("npx", ["playwright", "test", "--config=playwright.ios.config.mjs", "ardilla-novedades.spec.mjs", "--project=webkit", "--project=webkit-ipad", "--workers=1", "--repeat-each=" + n, ...(g ? ["-g", g] : [])], { encoding: "utf8", maxBuffer: 1e8, env: { ...process.env, MC_IOS_TESTDIR: "e2e", MC_IOS_IPAD: "1" } });
  fs.writeFileSync(`${sal}/webkit-${v}-${n}.txt`, r.stdout + r.stderr); if (r.status && v === "final") mal = 1;
  di(`EXIT ${v} «${g}» x${n} ${r.status} · ` + (r.stdout.match(/^\s*\d+ (passed|failed|skipped).*$/gm) || []).map((y) => y.trim()).join(" · "));
  for (const y of new Set(r.stdout.match(/^\s+\d+\) .*$/gm) || [])) di("   " + y.trim().slice(0, 200));
}
process.exit(mal);
