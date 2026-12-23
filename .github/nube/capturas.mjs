/* Rendimiento con el mismo mando que la promocion a produccion: un worker y sin vecinos. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const tmp = path.join(process.env.RUNNER_TEMP || ".", "perf.txt");
const r = spawnSync("bash", ["-c", "set -o pipefail; node scripts/run-tests.mjs --part e2e-perf 2>&1 | tee '" + tmp + "'"], { stdio: "inherit", env: { ...process.env, GITHUB_REF_NAME: "beta" } });
fs.mkdirSync(SAL, { recursive: true }); fs.copyFileSync(tmp, path.join(SAL, "salida.txt")); console.log("perf EXIT", r.status); process.exit(r.status ?? 1);
