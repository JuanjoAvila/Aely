/* Fotos de la 347 a 1440 (ordenador) y a 360 (móvil), sobre la página minificada. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const S = path.resolve(process.argv[2]); fs.mkdirSync(S, { recursive: true });
fs.copyFileSync(".github/nube/fotos.mjs", "e2e/zz-fotos347.spec.mjs");
const r = spawnSync("npx", ["playwright", "test", "e2e/zz-fotos347.spec.mjs", "--project=chromium", "--workers=2", "--retries=0", "--reporter=list", "--output=" + process.env.RUNNER_TEMP + "/pw"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, FOTOS: S } });
console.log(r.stdout + r.stderr); fs.writeFileSync(path.join(S, "salida.txt"), r.stdout + r.stderr); fs.rmSync("e2e/zz-fotos347.spec.mjs"); process.exit(r.status === 0 ? 0 : 1);
