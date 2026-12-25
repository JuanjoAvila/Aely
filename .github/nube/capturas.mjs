import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
fs.copyFileSync(".github/nube/fotos.mjs", "e2e/zz-fotos.spec.mjs");
const r = spawnSync("bash", ["-c", `set -o pipefail; npx playwright test e2e/zz-fotos.spec.mjs --project=chromium --workers=3 --retries=0 --reporter=list 2>&1 | tee -a '${SAL}/salida.txt'`], { stdio: "inherit", env: { ...process.env, SALIDA: SAL } });
process.exit(r.status ?? 1);
