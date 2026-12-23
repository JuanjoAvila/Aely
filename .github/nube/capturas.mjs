/* Lo que no acabó de dividendo-tabla (run 51410852228): cruces5 y las asociadas, partidos. SPEC dice qué trozo. */
import fs from "node:fs"; import path from "node:path"; import { spawn, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, N = process.cwd(), P = path.join(T, "pub337"), L = path.join(T, "limpio"), Q = path.resolve(".github/nube"), V = path.join(T, "b/v");
fs.mkdirSync(SAL, { recursive: true }); const apunta = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
const r = spawnSync("bash", ["-c", `set -e; mkdir -p ${P} ${V}; git archive eafaae5f9 | tar -x -C ${P}; git worktree add -q --detach ${L} HEAD; ln -s ${N}/node_modules ${L}/node_modules; cp ${T}/legible/index.html ${T}/legible/sw.js ${L}/public/; cp ${Q}/*.mjs ${V}/; cp ${Q}/lib2-v.mjs ${V}/lib2.mjs`], { encoding: "utf8" });
if (r.status) { apunta("NO SE PREPARA " + r.stderr); process.exit(1); }
const [que, ...partes] = process.env.SPEC.split(" "), n = que === "cruces" ? 4 : 2; let mal = 0;
await Promise.all(partes.map(p => new Promise(ok => { let s = ""; const t = Date.now(), [dir, f, a] = que === "cruces" ? [V, "cruces5", ["3", "400", P, N]] : [L, "asoc", []];
  const h = spawn("node", [path.join(V, f + ".mjs"), ...a], { cwd: dir, env: { ...process.env, PARTE: p + "/" + n } });
  h.stdout.on("data", d => s += d); h.stderr.on("data", d => s += d); h.on("close", e => { if (e) mal = 1; fs.writeFileSync(path.join(SAL, f + "-" + p + ".txt"), s); apunta(`${f} ${p}/${n} EXIT ${e} (${Math.round((Date.now() - t) / 1000)} s) ${s.trim().split("\n").at(-1).slice(0, 160)}`); ok(); }); })));
apunta("FIN"); process.exit(mal);
