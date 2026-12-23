/* Cierra el registro de lectores de la 343, reconstruye public/ con él y mira los métodos de cloud. */
import { execFileSync, execSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, n = (...a) => { const o = execFileSync(process.execPath, a, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "inherit"] }); console.log(o); fs.appendFileSync(path.join(S, "salida.txt"), o); }; fs.mkdirSync(S, { recursive: true });
execSync("git checkout -q -- public", { shell: "/bin/bash" });
n(".github/nube/cierre-registro.mjs", process.cwd(), "scripts/beta-sources.json", path.join(S, "registro.json"));
fs.copyFileSync(path.join(S, "registro.json"), "scripts/beta-sources.json");
execSync("GITHUB_SHA= node scripts/build-app.mjs", { shell: "/bin/bash", stdio: "inherit" });
for (const l of execSync("git status --porcelain -uall -- public").toString().split("\n").filter(Boolean)) { const f = l.slice(3), d = path.join(S, "arbol", f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(f, d); fs.appendFileSync(path.join(S, "salida.txt"), "CAMBIA " + l + "\n"); }
n(".github/nube/metodos.mjs", process.cwd(), path.join(S, "metodos.json"));
fs.copyFileSync(T + "/min.html", "public/index.html");
