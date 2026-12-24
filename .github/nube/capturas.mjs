/* El chat de la ardilla: una maquina cierra el registro, construye public/, mide el peso y pasa las pruebas de Node; la otra hace las fotos. */
import { execSync, spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
if (process.env.SPEC === "fotos") { const r = spawnSync("node", [".github/nube/fotos.mjs", process.argv[2]], { stdio: "inherit" }); process.exit(r.status === null ? 9 : r.status); }
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SH = { shell: "/bin/bash", stdio: "inherit" }; fs.mkdirSync(S, { recursive: true }); let mal = 0;
const di = l => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); };
const n = (...a) => { const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } }); return { s: r.status, t: r.stdout + r.stderr }; };
let r = n(".github/nube/cierre-registro.mjs", process.cwd(), "scripts/beta-sources.json", path.join(S, "registro.json")); di(r.t); if (r.s) { di("REGISTRO EXIT " + r.s); process.exit(1); }
const j = f => JSON.stringify(JSON.parse(fs.readFileSync(f, "utf8"))); if (j(path.join(S, "registro.json")) === j("scripts/beta-sources.json")) di("REGISTRO IGUAL"); else { di("REGISTRO DISTINTO"); fs.copyFileSync(path.join(S, "registro.json"), "scripts/beta-sources.json"); }
execSync("git checkout -q -- public && GITHUB_SHA= node scripts/build-app.mjs", SH);
for (const l of execSync("git status --porcelain -uall -- public").toString().split("\n").filter(Boolean)) { const f = l.slice(3), d = path.join(S, "sin-version", f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(f, d); di("CAMBIA " + l); }
r = n(".github/nube/metodos.mjs", process.cwd(), path.join(S, "metodos.json")); di("METODOS " + r.s + " " + r.t);
const F = "tests/presupuesto-rendimiento.test.mjs", a = "const gz = zlib.gzipSync(min, { level: 9 });", t = fs.readFileSync(F, "utf8"); if (t.split(a).length !== 2) throw Error("ancla");
fs.writeFileSync(F, t.replace(a, a + '\nconsole.log("BYTES", min.length, gz.length);')); r = n(F); di("PESO EXIT " + r.s + " " + r.t); if (r.s) mal++; fs.writeFileSync(F, t);
execSync("git checkout -q -B beta", SH);
for (const x of "auth-disposal auth-disposal-fit sw-trozos-sin-red chat-ardilla help-assistant dia-uno-madrid marcas-logos calendario-subs relevant-tests ci-reparto-e2e beta-rapida puerta-trozo i18n-keys security docs-frescura release-notes-max".split(" ")) {
  if (!fs.existsSync("tests/" + x + ".test.mjs")) { di(x + " NO EXISTE"); continue; }
  r = n("tests/" + x + ".test.mjs"); di(x + " EXIT " + r.s); if (r.s) { mal++; console.log(r.t.slice(-3000)); fs.writeFileSync(path.join(S, "rojo-" + x + ".txt"), r.t); } }
r = n("scripts/guard-privacy.mjs"); di("guard-privacy EXIT " + r.s);
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
