/* beta-sources, trozo 3/5, con el mismo mando que la CI. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const r = spawnSync("bash", ["-c", "set -o pipefail; node scripts/run-tests.mjs --part=beta-sources --shard=3/5 2>&1 | tee '" + SAL + "/bs.txt'"], { stdio: "inherit", env: { ...process.env, GITHUB_REF_NAME: "beta" } });
console.log("beta-sources 3/5 EXIT", r.status); process.exit(r.status ?? 1);
