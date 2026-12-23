// tests/pull-historico-entero entera, sobre el src de la rama. Hasta 12 min; sale con el código real de la prueba.
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const b = spawnSync("npm", ["run", "build"], { encoding: "utf8" }); console.log("BUILD EXIT", b.status, "mcSesionVista:", fs.readFileSync("public/index.html", "utf8").includes("function mcSesionVista"));
const r = spawnSync("node", ["tests/pull-historico-entero.test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28, timeout: 12 * 60e3, killSignal: "SIGKILL" });
const t = (r.stdout || "") + (r.stderr || ""); console.log(t); console.log("PULL EXIT", r.status, r.signal || "");
fs.writeFileSync(path.join(sal, "pull.txt"), t + "\nPULL EXIT " + r.status + " " + (r.signal || "") + "\n");
process.exit(r.status === 0 ? 0 : 1);
