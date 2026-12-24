/* i250: «cap» = capturas a 360x640; «n/3» = trozo de las unitarias, sobre la página legible. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, Q = process.env.SPEC; fs.mkdirSync(SAL, { recursive: true });
if (Q === "cap") {
  fs.copyFileSync(".github/nube/cap.spec.mjs", "e2e/_cap.spec.mjs");
  const r = spawnSync("npx", ["playwright", "test", "e2e/_cap.spec.mjs", "--project=chromium", "--workers=2", "--output=" + T + "/pw"], { stdio: "inherit", env: { ...process.env, CAP_OUT: SAL } });
  fs.unlinkSync("e2e/_cap.spec.mjs"); process.exit(r.status);
}
const d = spawnSync("npm", ["i", "-g", "deno@2"], { stdio: "inherit" }); if (d.status !== 0) process.exit(3);
fs.copyFileSync(T + "/legible/index.html", "public/index.html");
const r = spawnSync("bash", ["-c", "set -o pipefail; node scripts/run-tests.mjs --part unit --shard " + Q + " 2>&1 | tee '" + SAL + "/unit.txt'"], { stdio: "inherit", env: { ...process.env, GITHUB_REF_NAME: "beta" } });
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(r.status);
