/* Construye la 343 sobre la 342 (el PC está en modo ocio), guarda lo que cambia en public/, mide peso y dependencias nuevas, y pasa las pruebas de versión. */
import fs from "node:fs"; import path from "node:path"; import { execSync, spawnSync } from "node:child_process"; import { base342 } from "./base.mjs";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP; fs.mkdirSync(S, { recursive: true }); let mal = 0;
const di = l => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); };
execSync("git checkout -q -- public && GITHUB_SHA= node scripts/build-app.mjs", { shell: "/bin/bash", stdio: "inherit" });
const L = execSync("git status --porcelain -uall -- public").toString().split("\n").filter(Boolean); di("CAMBIA " + L.join(" | "));
for (const l of L) { const f = l.slice(3), d = path.join(S, "arbol", f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(f, d); }
di("MIN " + fs.statSync(T + "/min.html").size + " GZIP " + execSync(`gzip -9 -c ${T}/min.html | wc -c`).toString().trim());
execSync("git checkout -q -B beta");
for (const x of "docs-frescura release-notes-max notas-sin-duplicados relevant-tests beta-rapida i18n-keys inicio-deps-ajustes budget-notis-deps presupuesto-rendimiento security despensa cuotas-deudas calendario-subs nueva-contrasena auth-disposal auth-disposal-fit".split(" ")) {
  const r = spawnSync("node", ["tests/" + x + ".test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } });
  di(x + " EXIT " + r.status); if (r.status !== 0) { mal++; console.log((r.stdout + r.stderr).slice(-3000)); fs.writeFileSync(path.join(S, "rojo-" + x + ".txt"), r.stdout + r.stderr); } }
const B = base342(T), h = spawnSync("node", [".github/nube/huecos.mjs", process.cwd(), B, path.join(S, "huecos.json")], { encoding: "utf8", maxBuffer: 1 << 28 }); di("HUECOS EXIT " + h.status); di(h.stdout + h.stderr); if (h.status) mal++;
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
