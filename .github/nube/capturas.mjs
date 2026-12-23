/* Peso en bytes con la vara de presupuesto-rendimiento (sello, versión y configuración incluidos). */
import { spawnSync, execSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, F = "tests/presupuesto-rendimiento.test.mjs"; fs.mkdirSync(S, { recursive: true });
fs.copyFileSync(T + "/legible/index.html", "public/index.html");
const a = "const gz = zlib.gzipSync(min, { level: 9 });", t = fs.readFileSync(F, "utf8"); if (t.split(a).length !== 2) throw Error("ancla");
fs.writeFileSync(F, t.replace(a, a + '\nconsole.log("BYTES", min.length, gz.length);'));
const r = spawnSync("node", [F], { encoding: "utf8" }); console.log(r.stdout + r.stderr); fs.writeFileSync(path.join(S, "salida.txt"), r.stdout + r.stderr);
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(r.status);
