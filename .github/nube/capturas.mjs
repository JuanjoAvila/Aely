// Rojo B (ardilla-temporada, el vuelo parado) y los dos ficheros enteros con las pruebas de ahora.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
execFileSync("bash", ["-c", "npx playwright install chromium --with-deps"], { stdio: "inherit" });
const S = "e2e/ardilla-temporada.spec.mjs", ahora = fs.readFileSync(S, "utf8"), antes = ahora.replace("motor.suelta = f.remove = () => {};", "");
if (antes === ahora) throw new Error("la prueba de antes no sale");
const pasa = (n, texto, ...a) => { fs.writeFileSync(S, texto);
  const r = spawnSync("npx", ["playwright", "test", "--retries=0", "--output=tr-" + n, ...a], { encoding: "utf8", maxBuffer: 1e8 });
  fs.writeFileSync(`${sal}/${n}.txt`, r.stdout + r.stderr); console.log("EXIT " + n, r.status, (r.stdout.match(/^\s*\d+ (passed|failed|skipped).*$/gm) || []).join(" "), [...new Set(r.stdout.match(/Error: .*/g) || [])].slice(0, 6).join(" | ")); return r.status; };
pasa("antes", antes, S, "-g", "va pegado a ella", "--repeat-each=8");
const x = pasa("ahora", ahora, S, "-g", "va pegado a ella", "--repeat-each=8"), y = pasa("enteros", ahora, S, "e2e/modo-pruebas.spec.mjs", "--repeat-each=2");
process.exitCode = x || y;
