/* Trozo 3/3 de unitarios con el mismo mando que npm test, sin beta-sources; Deno se instala por npm. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const d = spawnSync("npm", ["i", "-g", "deno@2"], { stdio: "inherit" }), v = spawnSync("deno", ["--version"], { stdio: "inherit" });
if (d.status !== 0 || v.status !== 0) { console.log("SIN DENO"); process.exit(3); }
const r = spawnSync("bash", ["-c", "set -o pipefail; node scripts/run-tests.mjs --part unit --shard 3/3 2>&1 | tee '" + SAL + "/unit.txt'"], { stdio: "inherit", env: { ...process.env, GITHUB_REF_NAME: "beta" } });
fs.appendFileSync(path.join(SAL, "resumen.txt"), "unit 3/3 EXIT " + r.status + "\n"); console.log("unit EXIT", r.status); process.exit(r.status ?? 1);
