/* La 343 montada sobre la 342. SPEC = k/4: los unitarios de Node ENTEROS (el reparto de run-tests.mjs, sin beta-sources, que va aparte), sobre la página legible;
   cada roja se repite en la 342 para saber si ya estaba. SPEC = subs: hueco y tiron. SPEC = antes: antes.mjs --todo contra la 342 y que el public/ del commit sale tal cual del build. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process"; import { base342 } from "./base.mjs";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), q = process.env.SPEC, SH = { shell: "/bin/bash" }; fs.mkdirSync(S, { recursive: true });
const di = l => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); };
const env = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" }, corre = (a, cwd) => spawnSync("node", a, { cwd, encoding: "utf8", maxBuffer: 1 << 28, env });
let mal = 0;
execSync("git checkout -q -- public", SH);
if (q === "antes") {
  execSync("GITHUB_SHA= node scripts/build-app.mjs", SH); const c = execSync("git status --porcelain -uall -- public").toString().trim(); di("PUBLIC DEL COMMIT = CONSTRUIDO: " + (c ? "NO " + c : "si")); if (c) mal++;
  di("sourceSha " + JSON.parse(fs.readFileSync("public/beta-delivery.json", "utf8")).sourceSha);
  di("MIN " + fs.statSync(T + "/min.html").size + " GZIP " + execSync(`gzip -9 -c ${T}/min.html | wc -c`).toString().trim());
  const N = T + "/p343"; execSync(`mkdir -p ${N} && git archive HEAD src scripts tests public package.json VERSION | tar -x -C ${N}`, SH);
  const r = corre([AQ + "/antes.mjs", "--base", base342(T), "--nueva", N, "--todo", "--visto", "08-motor-bank.js: no.concat([k]).slice(-200)"]); fs.writeFileSync(path.join(S, "antes.txt"), r.stdout + r.stderr + "\nEXIT " + r.status + "\n");
  console.log((r.stdout + r.stderr).slice(-3500)); di("antes EXIT " + r.status + " (toca 0)"); if (r.status) mal++;
  fs.copyFileSync(T + "/legible/index.html", "public/index.html"); const f = corre(["tests/auth-disposal-fit.test.mjs"]); console.log((f.stdout + f.stderr).slice(-2500)); di("auth-disposal-fit EXIT " + f.status); if (f.status) mal++;
} else if (q === "subs") { // un solo trabajador, como en la 342: gastos-subs-tiron mide tiempos
  execSync("GITHUB_SHA= node scripts/build-app.mjs", SH);
  const r = spawnSync("npx", ["playwright", "test", "e2e/gastos-subs-hueco.spec.mjs", "e2e/gastos-subs-tiron.spec.mjs", "--project=chromium", "--workers=1", "--retries=0", "--reporter=list", "--output=" + T + "/pw"], { encoding: "utf8", maxBuffer: 1 << 28 });
  fs.mkdirSync(S, { recursive: true }); console.log((r.stdout + r.stderr).slice(-20000)); fs.appendFileSync(path.join(S, "salida.txt"), r.stdout + r.stderr); di("subs EXIT " + r.status); if (r.status) mal++;
} else {
  fs.copyFileSync(T + "/legible/index.html", "public/index.html"); execSync("git checkout -q -B beta", SH); // docs-frescura mira la rama puesta
  const p = JSON.parse(corre(["scripts/run-tests.mjs", "--list", "--part", "unit", "--shard", q]).stdout.trim().split("\n").pop()), txt = fs.readFileSync("scripts/run-tests.mjs", "utf8");
  const cmd = x => { const i = txt.indexOf('["' + x + '", ["node",'); if (i < 0) return null; return JSON.parse(txt.slice(i, txt.indexOf("]]", i) + 2))[1].slice(1); };
  const rojas = [], lentas = [];
  for (const x of p.steps) { const a = cmd(x), t = Date.now(); if (!a) { rojas.push(x); di(x + " SIN ORDEN"); continue; }
    const r = corre(a), s = (Date.now() - t) / 1000; di(x + " EXIT " + r.status + " " + s.toFixed(1) + " s"); if (s > 30) lentas.push(x);
    if (r.status !== 0) { rojas.push(x); fs.writeFileSync(path.join(S, "rojo-" + x + ".txt"), r.stdout + r.stderr); console.log((r.stdout + r.stderr).slice(-3000)); } }
  if (rojas.length) { const B = base342(T); for (const x of rojas) { const a = cmd(x); if (a) { const r = corre(a, B); di("EN LA BETA " + x + " EXIT " + r.status); fs.writeFileSync(path.join(S, "en-342-" + x + ".txt"), r.stdout + r.stderr); } } mal++; }
  di("NODE " + q + ": " + p.steps.length + " pasos; rojos: " + (rojas.join(",") || "ninguno") + "; Deno en este trozo: " + (p.deno ? "SI, NO CORRIDO (no está en la máquina; la 343 no toca supabase/)" : "no") + "; de más de 30 s: " + (lentas.join(",") || "ninguno"));
}
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
