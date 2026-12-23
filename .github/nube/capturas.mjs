/* «entrar en Deudas y Metas»: la rama y la 337 publicada, alternadas en la MISMA máquina, con dos navegadores a la vez.
   «perf N/2»: el trozo de rendimiento de la CI tal cual lo corre ella (un navegador), solo la rama. No toca ningún tope. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SP = process.env.SPEC, SPEC = "e2e/rendimiento-tabs.spec.mjs"; fs.mkdirSync(SAL, { recursive: true });
const corre = (c, a, o = {}) => spawnSync(c, a, { encoding: "utf8", maxBuffer: 1 << 28, ...o });
if (SP.startsWith("perf")) {
  const l = corre("node", ["scripts/run-tests.mjs", "--part", "e2e-perf", "--shard", SP.split(" ")[1], "--list"]), e2e = JSON.parse(l.stdout.trim().split("\n").pop()).e2e;
  const r = corre("npx", ["playwright", "test", ...e2e, "--project=chromium", "--workers=1", "--retries=0"], { env: { ...process.env, MC_E2E_OUTPUT_DIR: T + "/o" } });
  const s = `PERF ${SP}: ${e2e.length} ficheros, EXIT ${r.status} · ${(r.stdout.match(/^\s+\d+ (passed|failed|skipped|did not run).*$/gm) || []).join(" ")}\n${(r.stdout.match(/^\s+✘.*$/gm) || []).join("\n")}`;
  console.log(s); fs.writeFileSync(SAL + "/salida.txt", s + "\n"); if (r.status) console.log(r.stdout.slice(-4000)); process.exit(r.status);
}
const B = T + "/b337", ok = r => { if (r.status) { console.log(r.stdout.slice(-1500), r.stderr.slice(-1500)); process.exit(5); } };
ok(corre("git", ["worktree", "add", "--detach", B, "eafaae5f9"])); fs.symlinkSync(path.resolve("node_modules"), B + "/node_modules");
for (const a of [["run", "build"]]) ok(corre("npm", a, { cwd: B })); for (const f of ["minify-html", "csp-sellar"]) ok(corre("node", [`scripts/${f}.mjs`], { cwd: B }));
const D = { ahora: process.cwd(), v337: B }, ANC = "  expect(bloqueo, `entrar en Deudas", filas = { ahora: [], v337: [] };
for (const d of Object.values(D)) { const f = d + "/" + SPEC, t = fs.readFileSync(f, "utf8"); if (t.split(ANC).length !== 2) process.exit(4); fs.writeFileSync(f, t.replace(ANC, "  console.log('MS '+bloqueo+' '+lt.join(','));\n" + ANC)); }
for (let i = 0; i < 4; i++) for (const v of i % 2 ? ["v337", "ahora"] : ["ahora", "v337"]) {
  const r = corre("npx", ["playwright", "test", SPEC, "-g", "entrar por primera vez", "--project=chromium", "--workers=2", "--repeat-each=12", "--retries=0"], { cwd: D[v], env: { ...process.env, MC_E2E_OUTPUT_DIR: T + "/o" } });
  const m = [...r.stdout.matchAll(/MS (\d+)/g)].map(x => +x[1]); filas[v].push(...m); console.log(i, v, m.length, m.filter(x => x).join(" ")); if (m.length !== 12) console.log(r.stdout.slice(-2500));
}
fs.writeFileSync(SPEC, fs.readFileSync(SPEC, "utf8").replace("  console.log('MS '+bloqueo+' '+lt.join(','));\n", ""));
let mal = 0; for (const v in filas) { const l = filas[v].sort((a, b) => a - b); if (l.length !== 48) mal = 1; const s = `${v} n=${l.length} mediana ${l[l.length >> 1]} >=50: ${l.filter(x => x >= 50).length} >=80: ${l.filter(x => x >= 80).length} max ${l[l.length - 1]}: ${l.filter(x => x > 0).join(" ")}`; console.log(s); fs.appendFileSync(SAL + "/salida.txt", s + "\n"); }
process.exit(mal);
