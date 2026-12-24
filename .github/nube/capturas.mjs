/* 330 (ffed72100) contra 343 (HEAD): SPEC = antes: antes.mjs --todo entero, y luego por familias. SPEC = peso: páginas, trozos e idiomas de las dos, minificadas y selladas igual. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), q = process.env.SPEC, SH = { shell: "/bin/bash", maxBuffer: 1 << 28 }; fs.mkdirSync(S, { recursive: true });
const di = l => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); }, env = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" };
const corre = (a, cwd) => spawnSync("node", a, { cwd, encoding: "utf8", maxBuffer: 1 << 28, env });
const V = "ffed721008921b69897b0c7c2fe115302f948a81", N = "4736607c50aa982377d0fb98ad192713830fb79a", dir = s => { const d = T + "/v" + s.slice(0, 7); execSync(`mkdir -p ${d} && git archive ${s} | tar -x -C ${d}`, SH); return d; };
const b = dir(V), n = dir(N); let mal = 0;
if (q === "antes") for (const [f, x] of [["todo", ["--todo"]], ["visto", ["--todo", "--visto", process.env.VISTO || "nada"]]]) {
  const r = corre([AQ + "/antes.mjs", "--base", b, "--nueva", n, ...x]); fs.writeFileSync(path.join(S, f + ".txt"), r.stdout + r.stderr + "\nEXIT " + r.status + "\n"); di(f + " EXIT " + r.status + "\n" + (r.stdout + r.stderr).slice(-3000)); if (f === "todo") mal = r.status ? 1 : 0; if (f === "todo" && r.status !== 2) break; }
else {
  const gz = f => +execSync(`gzip -9 -c "${f}" | wc -c`, SH).toString(), sha = f => execSync(`sha256sum "${f}"`, SH).toString().slice(0, 64), M = T + "/v" ;
  for (const [k, d] of [["330", b], ["343", n]]) { // el build lee commits viejos: clon entero
    const c = T + "/c" + k; execSync(`git clone -q --shared . ${c} && cd ${c} && git checkout -q -B beta ${k === "330" ? V : N} && ln -s ${process.cwd()}/node_modules node_modules && GITHUB_SHA= node scripts/build-app.mjs`, SH);
    const st = execSync(`cd ${c} && git status --porcelain -uall -- public`, SH).toString().trim(); di(k + " public del commit = construido: " + (st || "si"));
    execSync(`cd ${c} && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`, SH); const p = c + "/public";
    di(`${k} index.html ${fs.statSync(p + "/index.html").size} B · gzip ${gz(p + "/index.html")} · sha256 ${sha(p + "/index.html")}`);
    const L = execSync(`cd ${p} && find . -type f | sort`, SH).toString().trim().split("\n"); let t = 0, g = 0; for (const f of L) { t += fs.statSync(p + "/" + f).size; if (/\.(js|json|html)$/.test(f)) { const z = gz(p + "/" + f); g += z; if (f !== "./index.html") di(`  ${k} ${f} ${fs.statSync(p + "/" + f).size} gz ${z}`); } }
    di(`${k} TOTAL public ${L.length} ficheros ${t} B; js+json+html gz ${g}`);
    const r = corre(["tests/presupuesto-rendimiento.test.mjs", "--artifact"], c); di(k + " presupuesto --artifact EXIT " + r.status + "\n" + (r.stdout + r.stderr).slice(-1200)); if (k === "343" && r.status) mal = 1; }
}
process.exit(mal);
