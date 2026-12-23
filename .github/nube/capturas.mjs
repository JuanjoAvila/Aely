/* Unitarias enteras (sin beta-sources) en tres trozos, con el mismo reparto que la CI. SPEC = unit1, unit2 o unit3. */
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, N = process.env.SPEC.slice(-1);
for (const f of ["index.html", "sw.js"]) fs.copyFileSync(path.join(T, "legible", f), "public/" + f);   // como en la CI: pagina legible
let s = "";
const p = spawn("node", ["scripts/run-tests.mjs", "--part=unit", "--shard=" + N + "/3"], { env: { ...process.env, GITHUB_REF_NAME: "beta" } });
for (const c of [p.stdout, p.stderr]) c.on("data", d => { s += d; process.stdout.write(d); });
const reloj = setTimeout(() => { s += "\nCORTADO a los 19 min"; p.kill("SIGKILL"); }, 19 * 6e4);
p.on("close", c => {
  clearTimeout(reloj); fs.copyFileSync(T + "/min.html", "public/index.html");
  fs.mkdirSync(SAL, { recursive: true }); fs.writeFileSync(path.join(SAL, "salida.txt"), s);
  const mal = s.split("\n").filter(l => l.startsWith("FAILED:"));
  const fin = "EXIT unit " + N + "/3 " + c + " " + mal.join(" | ");
  console.log(fin); fs.writeFileSync(path.join(SAL, "exit.txt"), fin + "\n"); process.exit(c === 0 ? 0 : 1);
});
