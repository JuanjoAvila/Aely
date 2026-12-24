/* Los que cambian o leen el código de la página: con la minificada no casan. Aquí, la legible; y el del dedo, con las dos, sin otro al lado. */
import { spawnSync } from "node:child_process"; import fs from "node:fs";
const T = process.env.RUNNER_TEMP, S = process.argv[2]; let mal = 0;
const pw = (n, a) => { const r = spawnSync("npx", ["playwright", "test", ...a, "--project=chromium", "--workers=1", "--retries=0", "--output=" + T + "/pw-" + n], { stdio: "inherit" }); console.log("EXIT " + n + " " + r.status); fs.mkdirSync(S, { recursive: true }); fs.appendFileSync(S + "/salida.txt", n + " EXIT " + r.status + "\n"); if (r.status !== 0) mal++; };
pw("rendimiento", ["e2e/inicio-v42-rendimiento.spec.mjs"]);
fs.copyFileSync(T + "/legible/index.html", "public/index.html"); pw("legible", ["e2e/fixtures-news.spec.mjs", "e2e/sw-red-cortada.spec.mjs", "e2e/nueva-contrasena.spec.mjs"]);
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
