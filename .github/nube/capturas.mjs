/* La 346 montada sobre la 345 (ac0e44b0a). SPEC = k/4: los unitarios de Node ENTEROS (el reparto de run-tests.mjs, sin beta-sources, que va aparte), sobre la página legible;
   cada roja se repite en la 345 para saber si ya estaba. SPEC = antes: antes.mjs --todo contra la 345 y que el public/ del commit sale tal cual del build. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawn, spawnSync, execSync } from "node:child_process";
const { default: PARCHE, huella: HUELLA } = await import("./base-345.mjs");
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), q = process.env.SPEC, SH = { shell: "/bin/bash", maxBuffer: 1 << 28 }, FIN = Date.now() + 19 * 60e3; fs.mkdirSync(S, { recursive: true });
const di = l => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); };
const env = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" };
const corre = (a, cwd) => new Promise(ok => { let s = ""; const p = spawn("node", a, { cwd, env }), r = setTimeout(() => { s += "\nCORTADO por tiempo"; p.kill("SIGKILL"); }, Math.max(1000, FIN - Date.now()));
  p.stdout.on("data", d => s += d); p.stderr.on("data", d => s += d); p.on("close", c => { clearTimeout(r); ok({ c, s }); }); });
const base = () => { const d = T + "/pbase"; execSync(`git clone -q --shared . ${d} && cd ${d} && git checkout -q -B beta`, SH); execSync("git apply --whitespace=nowarn -", { cwd: d, input: PARCHE, maxBuffer: 1 << 28 });
  execSync(`cd ${d} && ln -s ${process.cwd()}/node_modules node_modules && GITHUB_SHA= node scripts/build-app.mjs`, SH);
  const h = crypto.createHash("sha256").update(fs.readFileSync(d + "/public/index.html")).digest("hex"); di("LA BASE ES LA 345 EN SU COMMIT: " + (h === HUELLA ? "si" : "NO " + h)); if (h !== HUELLA) throw Error("la base no es la 345"); return d; };
let mal = 0;
execSync("git checkout -q -- public", SH);
if (q === "antes") {
  execSync("GITHUB_SHA= node scripts/build-app.mjs", SH); const c = execSync("git status --porcelain -uall -- public", SH).toString().trim(); di("PUBLIC DEL COMMIT = CONSTRUIDO: " + (c ? "NO " + c : "si")); if (c) mal++;
  di("sourceSha " + JSON.parse(fs.readFileSync("public/beta-delivery.json", "utf8")).sourceSha);
  di("MIN " + fs.statSync(T + "/min.html").size + " GZIP " + execSync(`gzip -9 -c ${T}/min.html | wc -c`, SH).toString().trim());
  const N = T + "/pnueva"; execSync(`mkdir -p ${N} && git archive HEAD src scripts tests public package.json VERSION | tar -x -C ${N}`, SH);
  const r = await corre([AQ + "/antes.mjs", "--base", base(), "--nueva", N, "--todo"]); fs.writeFileSync(path.join(S, "antes.txt"), r.s + "\nEXIT " + r.c + "\n"); console.log(r.s.slice(-6000)); di("antes EXIT " + r.c + " (toca 0)"); if (r.c !== 0) mal++;
} else {
  fs.copyFileSync(T + "/legible/index.html", "public/index.html"); execSync("git checkout -q -B beta", SH); // docs-frescura mira la rama puesta
  const p = JSON.parse(spawnSync("node", ["scripts/run-tests.mjs", "--list", "--part", "unit", "--shard", q], { encoding: "utf8", env }).stdout.trim().split("\n").pop()), txt = fs.readFileSync("scripts/run-tests.mjs", "utf8");
  const cmd = x => { const i = txt.indexOf('["' + x + '", ["node",'); return i < 0 ? null : JSON.parse(txt.slice(i, txt.indexOf("]]", i) + 2))[1].slice(1); };
  const rojas = [], L = [...p.steps]; let n = 0;
  const uno = async () => { while (L.length) { const x = L.shift(), a = cmd(x), t = Date.now(); if (!a) { rojas.push(x); di(x + " SIN ORDEN"); continue; } if (Date.now() > FIN) { rojas.push(x); di(x + " SIN CORRER: sin tiempo"); continue; }
    const r = await corre(a); n++; di(x + " EXIT " + r.c + " " + ((Date.now() - t) / 1000).toFixed(1) + " s"); if (r.c !== 0) { rojas.push(x); fs.writeFileSync(path.join(S, "rojo-" + x + ".txt"), r.s); console.log(r.s.slice(-3000)); } } };
  await Promise.all([uno(), uno(), uno()]);
  if (rojas.length) { mal++; const B = base(); for (const x of rojas) { const a = cmd(x); if (a) { const r = await corre(a, B); di("EN LA BETA " + x + " EXIT " + r.c); fs.writeFileSync(path.join(S, "en-la-beta-" + x + ".txt"), r.s); } } }
  di("NODE " + q + ": corridos " + n + " de " + p.steps.length + "; rojos: " + (rojas.join(",") || "ninguno") + "; Deno en este trozo: " + (p.deno ? "SI, NO CORRIDO" : "no"));
}
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
