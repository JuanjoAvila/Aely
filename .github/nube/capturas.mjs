// A/B de «UX14 rápido» (rendimiento-tabs): 356 = la beta, lag2 = este árbol. Bloques A B B A, dos workers.
import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs"; import path from "node:path";
const SAL = path.resolve(process.argv[2]); fs.mkdirSync(SAL, { recursive: true });
const RAIZ = process.cwd(), A = path.join(process.env.RUNNER_TEMP || "/tmp", "l355");
execSync(`git worktree add --detach ${A} 01fe7b78d40215cda6cdbd9b7e098363ce84df9d && cp -r node_modules ${A}/`, { stdio: "ignore" });
execSync(`cd ${A} && npm run build && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`, { stdio: "ignore" });
fs.copyFileSync(path.join(RAIZ, "e2e/rendimiento-tabs.spec.mjs"), path.join(A, "e2e/rendimiento-tabs.spec.mjs"));
const LADOS = { "356": A, "lag2": RAIZ }, cuenta = {}, lin = [];
const di = (s) => { console.log(s); lin.push(s); };
for (const l in LADOS) di(l + " VERSION " + fs.readFileSync(path.join(LADOS[l], "VERSION"), "utf8").trim() + " bytes " + fs.statSync(path.join(LADOS[l], "public/index.html")).size);
for (const [i, l] of ["356", "lag2", "lag2", "356"].entries()) {
  const inf = path.join(SAL, `b${i}-${l}.json`);
  spawnSync("npx", ["playwright", "test", "e2e/rendimiento-tabs.spec.mjs", "-g", "rápido: el track", "--project=chromium", "--workers=2", "--retries=0", "--repeat-each=4"],
    { cwd: LADOS[l], stdio: "ignore", env: { ...process.env, MC_E2E_REPORT: inf, MC_E2E_OUTPUT_DIR: path.join(process.env.RUNNER_TEMP || "/tmp", `o${i}`) } });
  const mira = (s) => { for (const x of s.suites || []) mira(x); for (const p of s.specs || []) for (const t of p.tests) for (const r of t.results) {
    const c = (cuenta[l + " " + p.title.slice(0, 11)] ||= { ok: 0, mal: 0, err: {} }); if (r.status === "passed") c.ok++; else { c.mal++; const e = (r.error?.message || r.status).replace(/\x1b\[\d+m/g, "").split("\n")[0].slice(0, 90); c.err[e] = (c.err[e] || 0) + 1; } } };
  mira(JSON.parse(fs.readFileSync(inf, "utf8")));
}
for (const k of Object.keys(cuenta).sort()) di("AB " + k + " " + JSON.stringify(cuenta[k]));
fs.writeFileSync(path.join(SAL, "ab.txt"), lin.join("\n") + "\n");
