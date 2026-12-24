/* Los mismos ficheros en la base, en A sola y en B: con la página legible y con la minificada. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
const L = ["docs-frescura", "beta-veredictos", "pure-logic-notes", "listo-actor", "fixed-payment-state", "ios-nativa", "web-vieja-pwa", "bancos-otra-cartera"];
const pon = (f) => fs.copyFileSync(f, "public/index.html"); let mal = 0;
const pasa = (q, f) => { const r = spawnSync("node", ["tests/" + f + ".test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } });
  const l = `${q} ${f} EXIT ${r.status}`; console.log(l); fs.appendFileSync(path.join(SAL, "resumen.txt"), l + "\n"); if (r.status) { mal++; fs.writeFileSync(path.join(SAL, q + "-" + f + ".txt"), (r.stdout + r.stderr).split("\n").map((x) => x.slice(0, 400)).join("\n")); } };
for (const f of L) { pon(T + "/legible/index.html"); pasa("legible", f); }
if (spawnSync("node", [".github/nube/adapta-cargador.mjs"], { stdio: "inherit" }).status !== 0) process.exit(4);
for (const f of L) { pon(T + "/min.html"); pasa("minificada", f); }
process.exit(mal ? 1 : 0);
