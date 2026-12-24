/* «cada dato leído transitivamente» repartido: SPEC = i/6. En una sola máquina no cabe en 25 min (run 51493691350, 24/12). */
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const S = path.resolve(process.argv[2]); fs.mkdirSync(S, { recursive: true });
fs.copyFileSync(process.env.RUNNER_TEMP + "/legible/index.html", "public/index.html");
const t = Date.now(), r = spawnSync("node", ["tests/beta-sources.test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, BETA_SOURCES_ONLY: "cada dato leído transitivamente", BETA_SOURCES_SHARD: process.env.SPEC, GITHUB_REF_NAME: "beta" } });
const l = (r.stdout + r.stderr).slice(-3000) + "\nALCANCE " + process.env.SPEC + " EXIT " + r.status + " en " + Math.round((Date.now() - t) / 1000) + " s\n";
console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l);
fs.copyFileSync(process.env.RUNNER_TEMP + "/min.html", "public/index.html"); process.exit(r.status === null ? 9 : r.status);
