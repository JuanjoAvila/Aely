/* node1 y node2: unitarias asociadas y dinero, sobre la pagina legible. rota: el e2e sin la regla nueva, tiene que caer. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, SPEC = process.env.SPEC, g = path.join(T, "sal"); fs.mkdirSync(g, { recursive: true });
const apunta = l => { console.log(l); fs.appendFileSync(path.join(g, "salida.txt"), l + "\n"); };
const fin = c => { fs.copyFileSync(T + "/min.html", "public/index.html"); fs.mkdirSync(SAL, { recursive: true }); for (const f of fs.readdirSync(g)) fs.copyFileSync(path.join(g, f), path.join(SAL, f)); process.exit(c); };
fs.copyFileSync(T + "/legible/index.html", "public/index.html");
if (SPEC === "rota") {
  const p = "src/modules/08-motor-bank.js", s = fs.readFileSync(p, "utf8"), a = "return q&&mira(q).otra;"; if (s.split(a).length !== 2) { apunta("ancla perdida"); fin(3); }
  fs.writeFileSync(p, s.replace(a, "return false;")); const b = spawnSync("npm", ["run", "build"], { encoding: "utf8" }); if (b.status) { apunta("no compila"); fin(3); }
  const r = spawnSync("npx", ["playwright", "test", "e2e/gastos-misma-nomina.spec.mjs", "--project=chromium", "--workers=2", "--retries=0", "--reporter=list"], { encoding: "utf8", maxBuffer: 1 << 28 });
  fs.writeFileSync(p, s); const o = r.stdout + r.stderr; apunta("ROTA EXIT " + r.status); apunta(o.slice(-3500)); fin(r.status === 1 && /1 failed/.test(o) && /corrige el importe/.test(o) ? 0 : 1);
}
const t = fs.readFileSync("scripts/run-tests.mjs", "utf8"), RE = /traspas|nomin|plan-|plan$|presup|budget|limite-|widget|ingres|sueldo|ciclo|recibo|ahorro|patri|hogar|viaje|gemel|deud|dividend|reparto|metas|dinero|inicio-|gastos-|i18n|^security|docs-frescura|syntax|relevant|bundle|peso|size|union|vetos|persist|savedat|pull|merge|sync|estilo|csp|beta-delivery/i, NO = /beta-sources|rendimiento|e2e|emulador/i;
const pasos = [...t.matchAll(/^\s*\["([^"]+)",\s*\["node",\s*((?:"[^"]*",?\s*)+)\]/gm)].map(m => [m[1], JSON.parse("[" + m[2].replace(/,\s*$/, "") + "]")]).filter(p => RE.test(p[0]) && !NO.test(p[0]));
const l = pasos.filter((_, i) => i % 2 === (SPEC === "node1" ? 0 : 1)), mal = [];
for (const [n, a] of l) { const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, timeout: 8 * 60000, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } });
  apunta("EXIT " + r.status + " " + n); if (r.status !== 0) { mal.push(n); fs.writeFileSync(path.join(g, "rojo-" + n.replace(/\W+/g, "-") + ".txt"), r.stdout + r.stderr); console.log((r.stdout + r.stderr).slice(-2500)); } }
apunta("FIN " + SPEC + " " + (l.length - mal.length) + "/" + l.length + " ROJOS: " + (mal.join(", ") || "ninguno")); fin(mal.length ? 1 : 0);
