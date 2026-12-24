/* El gesto rápido con 2000 gastos cayó 1 vez de 2: se repite solo y con otro al lado, en la 353 y en la 352. */
import { spawnSync } from "node:child_process"; import fs from "node:fs";
const S = process.argv[2]; let mal = 0; fs.mkdirSync(S, { recursive: true });
for (const w of [1, 2]) { const r = spawnSync("npx", ["playwright", "test", "e2e/rendimiento-tabs.spec.mjs", "-g", "2000 gastos, rápido", "--repeat-each=12", "--project=chromium", "--workers=" + w, "--retries=0", "--output=" + process.env.RUNNER_TEMP + "/pw-" + w], { stdio: "inherit" }); console.log("EXIT workers=" + w + " " + r.status); if (r.status !== 0) mal++; }
process.exit(mal ? 1 : 0);
