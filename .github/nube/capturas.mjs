/* Los bancos del dividendo, con la rama (N) y la publicada (P), en las mismas órdenes que en el PC. */
import fs from "node:fs"; import path from "node:path"; import { spawn, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, N = process.cwd(), P = path.join(T, "pub337"), PUB1 = path.join(T, "pub1"), L = path.join(T, "limpio"), Q = path.resolve(".github/nube"), D = path.join(T, "b/d"), V = path.join(T, "b/v");
fs.mkdirSync(SAL, { recursive: true }); const apunta = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
const r = spawnSync("bash", ["-c", `set -e; mkdir -p ${P} ${PUB1} ${D} ${V}; git archive eafaae5f9 | tar -x -C ${P}; git archive cd70f032d | tar -x -C ${PUB1}; ln -s ${N} ${T}/wt-n; git worktree add -q --detach ${L} HEAD; ln -s ${N}/node_modules ${L}/node_modules; cp ${T}/legible/index.html ${T}/legible/sw.js ${L}/public/; cp ${Q}/*.mjs ${D}/; cp ${Q}/*.mjs ${V}/; cp ${Q}/lib2-v.mjs ${V}/lib2.mjs`], { encoding: "utf8" });
if (r.status) { apunta("NO SE PREPARA " + r.stderr); process.exit(1); }
const c = (n, dir, ...a) => [n, dir, a];
const cola = [
  c("mezcla-np", D, "vaiven-mezcla", N, P), c("mezcla-pn", D, "vaiven-mezcla", P, N), c("mezcla-nn", D, "vaiven-mezcla", N, N), c("mezcla-pp", D, "vaiven-mezcla", P, P),
  c("direct", D, "direct", N), c("corrected-ids", D, "corrected-ids", N), c("foto", D, "casos6-foto", N, P, SAL + "/f-nuevo.json"), c("foto-pub", D, "casos6-foto", P, P, SAL + "/f-pub.json"), c("matriz", D, "matriz", N, P, 4),
  c("azar-n-nada", D, "vaiven-azar", N, P, 3000, "nada", SAL + "/va-n-nada.json"), c("azar-n-actos", D, "vaiven-azar", N, P, 3000, "actos", SAL + "/va-n-actos.json"),
  c("casos1", V, "tabla1", N), ...[2, 3, 4, 5].map(i => c("casos" + i, V, "casos" + i, N)), ...[4, 5].map(i => c("casos" + i + "-pub", V, "casos" + i, P)),
  c("casos6", V, "casos6", N, P), c("casos6-pub", V, "casos6", P, P), c("dos-moviles2", V, "dos-moviles2", N), c("dos-moviles2-pub", V, "dos-moviles2", P), c("llegadas", V, "llegadas", N), c("llegadas-pub", V, "llegadas", P),
  c("cruces5", V, "cruces5", 3, 400, P, N), ...["c1", "c3", "c4"].map(z => c(z, D, "c134", N, P, z)), c("fijo", L, "fijo"), c("asoc", L, "asoc"), c("peso", N, "peso"), // las unitarias leen la pagina sin minificar; el peso, la minificada
];
const uno = async () => { for (let x; (x = cola.shift());) { const [n, dir, [g, ...a]] = x, t = Date.now(); await new Promise(ok => { let s = ""; const p = spawn("node", [path.join(dir === N || dir === L ? D : dir, g + ".mjs"), ...a.map(String)], { cwd: dir, env: { ...process.env, PUB1 } });
  p.stdout.on("data", d => s += d); p.stderr.on("data", d => s += d); p.on("close", e => { fs.writeFileSync(path.join(SAL, n + ".txt"), s); apunta(`${n} EXIT ${e} (${Math.round((Date.now() - t) / 1000)} s) ${s.trim().split("\n").at(-1).slice(0, 160)}`); ok(); }); }); } };
await Promise.all([uno(), uno(), uno(), uno()]); cola.push(c("compara", D, "compara", SAL + "/f-nuevo.json", SAL + "/f-pub.json")); await uno(); apunta("FIN");
