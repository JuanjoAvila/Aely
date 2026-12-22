// Los de rendimiento, con un worker y sin vecinos (como en la CI)
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const sal = path.resolve(process.argv[2]), specs = ["e2e/dashboard-memo-profile.spec.mjs", "e2e/inicio-v42-rendimiento.spec.mjs", "e2e/plan-velo-fundido.spec.mjs", "e2e/recibos-despliegue-personas.spec.mjs", "e2e/recibos-suave.spec.mjs", "e2e/recibos-ver-menos-sube.spec.mjs", "e2e/rendimiento-sostenido.spec.mjs", "e2e/rendimiento-tabs.spec.mjs", "e2e/rendimiento.spec.mjs", "e2e/tr-emparejado-rendimiento.spec.mjs"];
const r = spawnSync("npx", ["playwright", "test", ...specs, "--project=chromium", "--workers=1", "--retries=0"], { encoding: "utf8", maxBuffer: 1e9 });
fs.mkdirSync(sal, { recursive: true }); fs.writeFileSync(path.join(sal, "salida.txt"), r.stdout + r.stderr); console.log(r.stdout + r.stderr); process.exit(r.status ?? 1);
