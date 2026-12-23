/* Azar con lápidas contra la publicada: 60.000 semillas y otras 60.000 nuevas, y otras 120.000 renombrando. */
import fs from "node:fs"; import path from "node:path"; import { spawn, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), PUB = path.join(process.env.RUNNER_TEMP, "pub337"), RAMA = process.cwd(), Q = path.resolve(".github/nube"), mal = [];
fs.mkdirSync(SAL, { recursive: true }); const apunta = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
if (spawnSync("bash", ["-c", `mkdir -p ${PUB} && git archive eafaae5f9 | tar -x -C ${PUB}`]).status) { apunta("NO SE PREPARA la publicada"); process.exit(1); }
const cola = []; const T = 15000;
for (let i = 0; i < 4; i++) { cola.push(["a-" + i, "lapidas-azar2", [1 + i * T, (i + 1) * T], {}]); cola.push(["b-" + i, "lapidas-azar2", [500001 + i * T, 500000 + (i + 1) * T], {}]); cola.push(["renombra-" + i, "lapidas-azar2", [700001 + i * T, 700000 + (i + 1) * T], { RENOMBRA: "1" }]); cola.push(["renombra-c-" + i, "lapidas-azar2", [1000001 + i * T, 1000000 + (i + 1) * T], { RENOMBRA: "1" }]); }
for (let i = 0; i < 2; i++) cola.push(["cruda-" + i, "lapidas-azar2", [900001 + i * T, 900000 + (i + 1) * T], { CRUDO: "1" }]);
cola.push(["azar1", "lapidas-azar", [60000], {}]); cola.push(["azar1-identidad", "azar1-identidad", [60000], {}]);
const uno = async () => { for (let x; (x = cola.shift());) { const [n, g, a, env] = x, t = Date.now(); await new Promise(ok => { let s = ""; const p = spawn("node", [path.join(Q, g + ".mjs"), RAMA, PUB, ...a.map(String)], { env: { ...process.env, ...env } });
  p.stdout.on("data", d => s += d); p.stderr.on("data", d => s += d); p.on("close", c => { fs.writeFileSync(path.join(SAL, n + ".txt"), s); if (c) mal.push(n); apunta(`== ${n} ${a} EXIT ${c} (${Math.round((Date.now() - t) / 1000)} s)\n${s.trim().split("\n").slice(-1)[0].slice(0, 900)}`); ok(); }); }); } };
await Promise.all([uno(), uno(), uno(), uno()]);
apunta("FIN rojos: " + (mal.join(", ") || "ninguno")); process.exit(mal.length ? 1 : 0);
