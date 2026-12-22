/* La bateria entera de `npm test` con public/ recien construido; la salida, a fichero. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const r = spawnSync("npm", ["test"], { encoding: "utf8", maxBuffer: 1 << 28 });
fs.writeFileSync(path.join(SAL, "npm.txt"), r.stdout + r.stderr + "\nEXIT " + r.status + "\n"); console.log(r.stdout.slice(-3000)); process.exit(r.status ?? 1);
