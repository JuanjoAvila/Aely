/* El gesto rápido con 2000 gastos: no solo cuántas caen, también cuánto tarda la pestaña en cambiar tras soltar.
   352 dos veces (v352 y v352b, mismo árbol) para saber cuánto ruido hay; 352 + textos; 353. Alternadas en cada máquina, seis máquinas a la vez. */
import { spawnSync, execSync } from "node:child_process"; import fs from "node:fs";
const S = process.argv[2], T = process.env.RUNNER_TEMP, t0 = Date.now(), sh = (c, cwd) => execSync(c, { cwd, stdio: "ignore" });
fs.mkdirSync(S, { recursive: true });
const B = "44f007d1073e6d9fe88bf85076bbe40351c7deb5", CORTE = "src/modules/00-core.js src/modules/12-boot.js public/sw.js", R = {};
const V = { v352: [B, ""], textos: ["HEAD", "git checkout " + B + " -- " + CORTE], v353: ["HEAD", ""] };
const di = l => { console.log(l); fs.appendFileSync(S + "/salida.txt", l + "\n"); };
fs.cpSync("public", T + "/pub-original", { recursive: true });
for (const [n, [sha, extra]] of Object.entries(V)) {
  const d = T + "/wt-" + n; sh("git worktree add --detach " + d + " " + sha); fs.symlinkSync(process.cwd() + "/node_modules", d + "/node_modules");
  if (extra) sh(extra, d);
  sh("npm run build && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs", d);
}
const orden = ["v352", "textos", "v352b", "v353"], de = n => T + "/wt-" + (n === "v352b" ? "v352" : n) + "/public";
for (const n of orden) R[n] = { pasan: 0, caen: 0, ms: [] };
const poner = d => { fs.rmSync("public", { recursive: true }); fs.cpSync(d, "public", { recursive: true }); };
const adjuntos = (s, l) => { for (const x of s.suites || []) adjuntos(x, l); for (const e of s.specs || []) for (const t of e.tests) for (const r of t.results) for (const a of r.attachments) if (a.name === "ux14-raf.json") l.push(JSON.parse(a.body ? Buffer.from(a.body, "base64") : fs.readFileSync(a.path))); return l; };
const M = Number((process.env.SPEC || "").match(/\d+/)?.[0] || 0);
for (let k = 0; k < 8 && Date.now() - t0 < 10 * 60e3; k++) for (let i = 0; i < 4; i++) {
  const n = orden[(i + k + M) % 4], json = T + "/r-" + n + k + ".json"; poner(de(n));
  const r = spawnSync("npx", ["playwright", "test", "e2e/rendimiento-tabs.spec.mjs", "-g", "2000 gastos, rápido", "--repeat-each=6", "--project=chromium", "--workers=1", "--retries=0", "--output=" + T + "/pw-" + n + k], { encoding: "utf8", env: { ...process.env, MC_E2E_REPORT: json } });
  const p = +(r.stdout.match(/(\d+) passed/)?.[1] || 0), f = +(r.stdout.match(/(\d+) failed/)?.[1] || 0); R[n].pasan += p; R[n].caen += f;
  if (p + f !== 6) console.log(r.stdout.slice(-3000), r.stderr.slice(-1500));
  const L = adjuntos(JSON.parse(fs.readFileSync(json, "utf8")), []);
  if (L.length !== p + f) di("OJO " + n + " ronda " + k + ": " + L.length + " medidas de " + (p + f));
  /* ms desde soltar hasta el primer fotograma con la pestaña nueva; null = no llegó nunca. */
  for (const m of L) R[n].ms.push(m.gestures.map(g => { const x = m.frames.find(q => q.t >= g.end && q.active === g.to); return x ? Math.round(x.t - g.end) : null; }));
}
for (const n of orden) {
  const a = R[n].ms.flat(), b = a.filter(x => x != null).sort((x, y) => x - y), q = z => b[Math.min(b.length - 1, Math.floor(z * b.length))];
  di("TOTAL " + n + " " + JSON.stringify({ pasan: R[n].pasan, caen: R[n].caen, gestos: a.length, nunca: a.length - b.length, p50: q(.5), p90: q(.9), p99: q(.99), max: b.at(-1), masDe60: b.filter(x => x > 60).length }));
}
fs.writeFileSync(S + "/medidas.json", JSON.stringify(R)); poner(T + "/pub-original"); process.exit(0);
