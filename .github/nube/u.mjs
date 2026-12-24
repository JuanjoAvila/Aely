/* Un trozo de los tres de unitarios: 1) como en la promocion a produccion (run-tests reconstruye la pagina legible); 2) las que leen la
   pagina, otra vez sobre la MINIFICADA. SOLO_TEXTO: buscan o cambian texto literal de la fuente, que el minificador reescribe;
   dan lo mismo con el recorte y sin el (comprobado en el PC). Deno se instala por npm. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
const U = +process.env.SPEC.slice(1);
const SOLO_TEXTO = new Set(["web-vieja-pwa","bancos-otra-cartera","compras-identicas-ids","cuenta-parte-mia","dashboard-memo-instrument","deudas-metas-edicion","expense-note","expense-transfer-rename","fin10-absorption-scope","fin15-pendiente-contabilizada","fin19-cross-bank-identity","fin19-r2-identity","fin19-r3-chain","fin19-r3-scope-cost","fin19-r4-pull-counter","fin19-r5-counter","fin19-r8-ficha-income","fin36-debt-madrid-month","inicio-deuda-futura","inicio-grafica-reservas","inicio-mismo-dia","inicio-transito-intereses","inicio-v42","invitada-base-de-x","logs-privacidad","merge-expenses-cloud","nocard-dueno-sin-saber","ob-iguales-ordinal","patrimonio-serie-oraculo","recibo-domiciliado-sin-acreditar","recibos-bajas-y-union","release-notes-max","tr-emparejado-automatico","tr-emparejado-nogo2","updates"]);
const pon = f => fs.copyFileSync(f, "public/index.html"), apunta = l => { console.log(l); fs.appendFileSync(path.join(SAL, "resumen.txt"), l + "\n"); };
const d = spawnSync("npm", ["i", "-g", "deno@2"], { stdio: "inherit" }), v = spawnSync("deno", ["--version"], { stdio: "inherit" });
if (d.status !== 0 || v.status !== 0) { console.log("SIN DENO"); process.exit(3); }
pon(T + "/legible/index.html");
const r = spawnSync("bash", ["-c", "set -o pipefail; node scripts/run-tests.mjs --part unit --shard " + U + "/3 2>&1 | tee '" + SAL + "/unit.txt'"], { stdio: "inherit", env: { ...process.env, GITHUB_REF_NAME: "beta" } });
apunta("unit EXIT " + r.status);
const a = spawnSync("node", [".github/nube/adapta-u.mjs"], { stdio: "inherit" }); if (a.status !== 0) process.exit(4);
const leen = fs.readdirSync("tests").filter(f => f.endsWith(".test.mjs") && /public\/index\.html|['"]public['"], *['"]index\.html/.test(fs.readFileSync("tests/" + f, "utf8"))).map(f => f.slice(0, -9)).filter(f => !SOLO_TEXTO.has(f)).filter((_, i) => i % 3 === U - 1);
let mal = 0; for (const f of leen) { pon(T + "/min.html"); const x = spawnSync("node", ["tests/" + f + ".test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid" } });
  apunta("minificada " + f + " EXIT " + x.status); if (x.status !== 0) { mal++; fs.writeFileSync(path.join(SAL, "min-" + f + ".txt"), x.stdout + x.stderr); } }
pon(T + "/min.html"); apunta("minificada: " + leen.length + " ficheros, rojos " + mal); process.exit(r.status || (mal ? 1 : 0));
