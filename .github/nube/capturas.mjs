/* gastos-v5-filtro:147. ¿El toque en la fila cae dentro de los 700 ms en que la app ignora toques tras una pulsación larga?
   Mide pointerdown largo → click en la fila, tal cual y con la espera puesta, alternando en la misma máquina. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SPEC = "e2e/gastos-v5-filtro.spec.mjs"; fs.mkdirSync(SAL, { recursive: true });
const orig = fs.readFileSync(SPEC, "utf8").replace(/\r\n/g, "\n");
const una = (s, a, b) => { if (s.split(a).length !== 2) { console.log("ANCLA " + a); process.exit(4); } return s.replace(a, () => b); };
const TOQUE = '  await fila(page, "super").click();\n  await expect(chipLimite(page)).toHaveText("Límite 200 € · quedan 145 €");';
const sonda = una(una(orig, "    window.__vib = [];\n", `    window.__vib = []; window.__t = [];
    for (const k of ["pointerdown", "click"]) document.addEventListener(k, (ev) => { const f = ev.target.closest && ev.target.closest('.v4-gastos-cat[data-cat="super"]'); if (f) window.__t.push([k, performance.now()]); }, true);
`), TOQUE, TOQUE.replace("click();\n", `click();
  console.log("DT " + await page.evaluate(() => { const c = window.__t.filter((x) => x[0] === "click").pop(), d = window.__t.find((x) => x[0] === "pointerdown"); return Math.round(c[1] - d[1]); }));
`));
const V = { tal: sonda, espera: una(sonda, '  await fila(page, "super").click();\n  console.log', '  await page.waitForTimeout(700);\n  await fila(page, "super").click();\n  console.log') };
const out = { tal: [], espera: [] };
for (let i = 0; i < 24; i++) for (const v of i % 2 ? ["tal", "espera"] : ["espera", "tal"]) {
  fs.writeFileSync(SPEC, V[v]);
  const r = spawnSync("npx", ["playwright", "test", SPEC, "-g", "pulsación", "--project=chromium", "--workers=2", "--repeat-each=2", "--retries=0", "--reporter=json"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, MC_E2E_OUTPUT_DIR: T + "/o" } });
  let d; try { d = JSON.parse(r.stdout.slice(r.stdout.indexOf("{"))); } catch { console.log(r.stdout.slice(-800), r.stderr.slice(-800)); process.exit(5); }
  const w = s => { (s.suites || []).forEach(w); for (const sp of s.specs || []) for (const t of sp.tests) for (const x of t.results) { const m = (x.stdout || []).map(o => o.text || "").join("").match(/DT (\d+)/); out[v].push([m ? +m[1] : null, x.status]); } }; w(d);
}
fs.writeFileSync(SPEC, orig);
for (const v of ["tal", "espera"]) { const f = out[v].filter(x => x[1] !== "passed").map(x => x[0]).sort((a, b) => a - b), p = out[v].filter(x => x[1] === "passed").map(x => x[0]).sort((a, b) => a - b); const s = `${v} n=${out[v].length} rojas ${f.length} [${f.join(" ")}] verdes ${p.length} [${p.join(" ")}]`; console.log(s); fs.appendFileSync(SAL + "/salida.txt", s + "\n"); }
