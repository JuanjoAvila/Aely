/* f211: los 6 gestos de apuntar-sheet con el reloj del navegador (hora de Madrid) el 24/12/2026, sobre la página minificada del árbol tal cual.
   SPEC = "<hora> <vueltas> <trabajadores> <todos|reciente> <letra>" · "limite" · "nodo i/n" (el trozo 1/4 de Node, partido en n). Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, spawn, execSync } from "node:child_process";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SP = process.env.SPEC, AQ = path.resolve(".github/nube"); fs.mkdirSync(S, { recursive: true });
const di = (l) => { console.log(l); fs.appendFileSync(S + "/salida.txt", l + "\n"); };
const [que, a, b, c] = SP.split(" ");
if (que === "limite" || que === "nodo") {
  const env = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" }, fin = Date.now() + 19 * 60e3;
  execSync("git checkout -q -- public"); fs.copyFileSync(T + "/legible/index.html", "public/index.html"); execSync("git checkout -q -B beta");
  const corre = (args, f) => new Promise((ok) => { const o = fs.openSync(f, "w"), t = Date.now(), p = spawn("node", args, { env, stdio: ["ignore", o, o] }); const r = setTimeout(() => p.kill("SIGKILL"), Math.max(1000, fin - Date.now())); p.on("exit", (e, s) => { clearTimeout(r); ok({ e: e === null ? "CORTADA " + s : e, s: ((Date.now() - t) / 1000).toFixed(1) }); }); });
  const txt = fs.readFileSync("scripts/run-tests.mjs", "utf8"), cmd = (x) => { const i = txt.indexOf('["' + x + '", ["node",'); return i < 0 ? null : JSON.parse(txt.slice(i, txt.indexOf("]]", i) + 2))[1].slice(1); };
  const p = JSON.parse(spawnSync("node", ["scripts/run-tests.mjs", "--list", "--part", "unit", "--shard", "1/4"], { encoding: "utf8", env }).stdout.trim().split("\n").pop());
  di("trozo 1/4: " + p.steps.length + " pasos, Deno en él: " + !!p.deno + ", limite-sugerido en él: " + p.steps.includes("limite-sugerido"));
  let L = ["limite-sugerido"]; if (que === "nodo") { const [i, n] = a.split("/").map(Number); L = p.steps.filter((x) => x !== "limite-sugerido").filter((_, k) => k % n === i - 1); }
  let mal = 0, n = 0;
  for (const x of L) { if (Date.now() > fin) { di("SIN CORRER " + x); mal++; continue; } const o = cmd(x) || (que === "limite" ? ["tests/limite-sugerido.test.mjs"] : null); if (!o) { di("SIN ORDEN " + x); mal++; continue; }
    const f = T + "/" + x + ".txt", r = await corre(o, f); n++; di(x + " EXIT " + r.e + " " + r.s + " s"); if (r.e !== 0 || que === "limite") { fs.copyFileSync(f, S + "/" + x + ".txt"); console.log(fs.readFileSync(f, "utf8").slice(-3000)); } if (r.e !== 0) mal++; }
  di(`NODE ${SP}: corridos ${n} de ${L.length}, mal ${mal}`); fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
}
const H = { "0005": "2026-12-23T23:05:00Z", "0030": "2026-12-23T23:30:00Z", "1200": "2026-12-24T11:00:00Z", "2330": "2026-12-24T22:30:00Z" }[que]; if (!H) throw new Error("hora " + que);
let fx = fs.readFileSync("e2e/fixtures.mjs", "utf8"); const an = 'Date.parse("2026-09-26T12:00:00Z")'; if (fx.split(an).length !== 2) throw new Error("reloj no casa"); fs.writeFileSync("e2e/fixtures.mjs", fx.replace(an, `Date.parse("${H}")`));
const pr = fs.readFileSync(AQ + "/spec-344.mjs", "utf8"); di("prueba igual que la del árbol: " + (pr === fs.readFileSync("e2e/apuntar-sheet.spec.mjs", "utf8")));
let s = pr; for (const [x, y, n] of [["@playwright/test", "./zz-vigila.mjs", 1], ["2026-09-24", "2026-12-22", 1], ["2026-09-22", "2026-12-20", 1], ["2026-06-24", "2026-09-21", 2], ["2026-09-10T", "2026-12-08T", 1], ["1788213600000", "1796079600000", 2]]) { if (s.split(x).length !== n + 1) throw new Error("no casa " + x + " " + (s.split(x).length - 1)); s = s.replaceAll(x, y); }
s = s.replace("hasTouch: true }", 'hasTouch: true, timezoneId: "Europe/Madrid" }'); if (!s.includes("Europe/Madrid")) throw new Error("zona");
fs.copyFileSync(AQ + "/vigila.mjs", "e2e/zz-vigila.mjs"); fs.writeFileSync("e2e/zz-f211.spec.mjs", s);
const g = c === "reciente" ? "de un Bizum reciente" : "un Bizum antiguo no cambia solo|Cambiar un gasto no cuelga", t0 = Date.now();
const r = spawnSync("npx", ["playwright", "test", "e2e/zz-f211.spec.mjs", "-g", g, "--repeat-each=" + a, "--project=chromium", "--workers=" + b, "--retries=0", "--reporter=list", "--output=" + T + "/pw"], { encoding: "utf8", maxBuffer: 1 << 28, timeout: 15 * 60e3, env: { ...process.env, F211_SAL: S, F211_FRENO: SP.split(" ")[4] || "", MC_E2E_REPORT: T + "/r.json" } });
const o = (r.stdout || "") + (r.stderr || ""); fs.writeFileSync(S + "/playwright.txt", o); di(`${SP}: exit ${r.status} en ${Math.round((Date.now() - t0) / 1000)} s`); di((o.match(/^\s*\d+ (?:passed|failed|flaky|did not run|skipped).*$/gm) || [o.slice(-2500)]).join("\n"));
const V = fs.existsSync(S + "/vueltas.jsonl") ? fs.readFileSync(S + "/vueltas.jsonl", "utf8").trim().split("\n").map(JSON.parse) : [];
for (const n of [...new Set(V.map((v) => v.caso))]) { const x = V.filter((v) => v.caso === n), d = x.map((v) => v.dur).sort((p, q) => p - q); di(`${n.slice(-55)} | vueltas ${x.length} | bien ${x.filter((v) => v.estado === "passed").length} | cuelgues ${x.filter((v) => v.colgada).length} | mal pero contesta ${x.filter((v) => v.estado !== "passed" && !v.colgada).length} | dur mediana ${d[d.length >> 1]} máx ${d.at(-1)} ms | contesta en máx ${Math.max(...x.map((v) => v.ms))} ms`); }
for (const v of V.filter((v) => v.estado !== "passed" || v.colgada)) di("FALLO " + JSON.stringify(v).slice(0, 3000));
process.exit(r.status === null ? 2 : r.status);
