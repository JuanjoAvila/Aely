/* SPEC: «azar desde:cuantas:version:modo ...» (trozos de 50, cuatro a la vez) · «test fichero ...» · «suite i/n» · «base desde:...» (con el codigo de antes del arreglo). */
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
const SAL = path.resolve(process.argv[2]), TODO = process.env.SPEC.split(" + "); fs.mkdirSync(SAL, { recursive: true });
const LOG = []; const di = (s) => { console.log(s); LOG.push(s); fs.writeFileSync(path.join(SAL, "salida.txt"), LOG.join("\n")); };
const corre = (args, f, env) => new Promise((ok) => { const s = fs.createWriteStream(path.join(SAL, f)), p = spawn(process.execPath, args, { env: Object.assign({}, process.env, env) }); p.stdout.pipe(s, { end: false }); p.stderr.on("data", (x) => s.write(x)); p.on("close", (e) => s.end(() => ok(e))); });
const cola = [];
for (const uno of TODO) { const [QUE, ...L] = uno.split(" ");
if (QUE === "azar" || QUE === "base" || QUE === "nuevos") for (const x of L) { let [a, c, v, m] = x.split(":"); a = +a; c = +c; for (; c > 0; a += 50, c -= 50) cola.push([[QUE === "nuevos" ? ".github/nube/nuevos.mjs" : ".github/nube/metas-azar.mjs", String(a), String(Math.min(50, c)), v, m], `${QUE === "nuevos" ? "n" : ""}${a}-${v}-${m}.txt`, QUE === "base" ? { I80_FUENTES: "commit:e2ccc78b633fcc49931e57e4630c70344678ca39" } : {}]); }
if (QUE === "test") for (const x of L) { const [t, ...mas] = x.split(","); const [k, v] = (mas.find((y) => y.includes("=") && !y.startsWith("--")) || "").split("="); cola.push([["tests/" + t + ".test.mjs", ...mas.filter((y) => y.startsWith("--"))], x.replace(/[^\w=-]/g, "_") + ".txt", k ? { [k]: v } : {}]); }
if (QUE === "suite") cola.push([["scripts/run-tests.mjs", "--part=unit", "--shard=" + L[0]], "suite.txt", {}]);
if (QUE === "nav") cola.push([[".github/nube/metas-navegador.mjs"], "navegador-" + (L[0]||"1/1").replace("/","de") + ".txt", {NAV_TROZO: L[0]||"1/1"}]);
}
const PUB = path.resolve("public/index.html"), LEG = path.join(process.env.RUNNER_TEMP, "legible/index.html"), MINI = path.join(process.env.RUNNER_TEMP, "min.html"), pruebas = TODO.some((x) => /^(test|suite)/.test(x));
if (pruebas) fs.copyFileSync(LEG, PUB);
let mal = 0;
await Promise.all([0, 1, 2, 3].map(async () => { for (let t; (t = cola.shift());) { const a = Date.now(), e = await corre(...t); if (e) mal++; di("EXIT " + e + " " + t[1] + " " + Math.round((Date.now() - a) / 1e3) + " s"); } }));
if (pruebas) fs.copyFileSync(MINI, PUB);
process.exit(mal ? 1 : 0);
