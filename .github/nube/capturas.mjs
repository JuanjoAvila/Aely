/* La 344: public/ del commit = construido, y las unitarias asociadas más el paquete fijo de datos y dinero, sobre la página legible. beta-sources va aparte. */
import { execSync, spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SH = { shell: "/bin/bash" }; fs.mkdirSync(S, { recursive: true }); let mal = 0;
const di = l => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); };
execSync("git checkout -q -- public && GITHUB_SHA= node scripts/build-app.mjs", SH); const c = execSync("git status --porcelain -uall -- public").toString().trim();
di("PUBLIC DEL COMMIT = CONSTRUIDO: " + (c ? "NO " + c : "si")); if (c) mal++; execSync("git checkout -q -B beta", SH);
const { PAQUETE_FIJO } = await import(pathToFileURL(path.resolve("scripts/beta-rapida.mjs"))), v = fs.readFileSync("VERSION", "utf8").trim(), txt = fs.readFileSync("scripts/run-tests.mjs", "utf8");
const cmd = x => { const i = txt.indexOf('["' + x + '", ["node",'); return i < 0 ? null : JSON.parse(txt.slice(i, txt.indexOf("]]", i) + 2))[1].slice(1); };
const L = new Set([...PAQUETE_FIJO.node, ...JSON.parse(fs.readFileSync("pruebas-beta/" + v + ".json", "utf8")).node, "release-notes-max", "notas-sin-duplicados", "beta-rapida", "i18n-bundle", "gastos-cabecera-grande-ciclo", "gastos-mes-madrid", "gastos-periodo", "gastos-v5-cifra", "gastos-subs-ya-recibo", "gastos-recibo-sin-marca", "suscripciones-deteccion", "inicio-deps-ajustes", "budget-notis-deps", "nueva-contrasena", "auth-disposal", "auth-disposal-fit", "widget-inicio-paridad", "fixed-payment-state"]);
for (const x of L) { const a = cmd(x); if (!a) { mal++; di(x + " SIN ORDEN"); continue; }
  const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } }); di(x + " EXIT " + r.status);
  if (r.status !== 0) { mal++; console.log((r.stdout + r.stderr).slice(-3000)); fs.writeFileSync(path.join(S, "rojo-" + x + ".txt"), r.stdout + r.stderr); } }
di("UNIT: " + L.size + " pasos, " + mal + " mal"); fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
