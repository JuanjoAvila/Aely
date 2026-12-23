/* «entrar por primera vez en cada pestaña»: la misma prueba, alternando tres árboles en la misma máquina. No toca el tope; apunta los ms. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SPEC = "e2e/rendimiento-tabs.spec.mjs"; fs.mkdirSync(SAL, { recursive: true });
const texto = fs.readFileSync(SPEC, "utf8"), ANC = "  expect(bloqueo, `entrar en Deudas"; if (texto.split(ANC).length !== 2) process.exit(4);
const cal = "public/calendario-subs.js", mio = fs.readFileSync(cal), V = { ahora: { p: T + "/min.html", c: mio }, antes: { p: T + "/min.html", c: fs.readFileSync(".github/nube/cal-antes.mjs") } };
const filas = []; let mal = 0;
for (let i = 0; i < 12; i++) for (const v of i % 2 ? ["antes", "ahora"] : ["ahora", "antes"]) {
  fs.copyFileSync(V[v].p, "public/index.html"); fs.writeFileSync(cal, V[v].c); fs.writeFileSync(SPEC, texto.replace(ANC, "  console.log('MS '+bloqueo+' '+lt.join(','));\n" + ANC));
  const r = spawnSync("npx", ["playwright", "test", SPEC, "-g", "entrar por primera vez", "--project=chromium", "--workers=1", "--retries=0"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, MC_E2E_OUTPUT_DIR: T + "/o" } });
  const m = r.stdout.match(/MS (\d+)/); filas.push([v, m ? +m[1] : null, r.status]); if (!m) { mal++; console.log(r.stdout.slice(-1500)); } console.log(JSON.stringify(filas[filas.length - 1]));
}
fs.writeFileSync(cal, mio); fs.writeFileSync(SPEC, texto); fs.copyFileSync(T + "/min.html", "public/index.html");
for (const v of ["ahora", "antes"]) { const l = filas.filter(f => f[0] === v && f[1] != null).map(f => f[1]).sort((a, b) => a - b); const s = `${v} n=${l.length} mediana ${l[l.length >> 1]} max ${l[l.length - 1]} rojas ${filas.filter(f => f[0] === v && f[2]).length}: ${l.join(" ")}`; console.log(s); fs.appendFileSync(SAL + "/salida.txt", s + "\n"); }
process.exit(mal ? 1 : 0);
