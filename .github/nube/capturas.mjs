// Las pruebas sueltas de Node que miran lo que toca la 314 y lo que pesa la app. Con public/ ya construido.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const sal = process.argv[2], fuera = /^(beta-|auth-disposal|sync-memoria|listo-actor|pull-historico|ci-|promote|release)/;
const mira = /src\/shell\.html|sw\.js|16-help-assistant|index\.html/, siempre = ["icono-fuvy", "season-detalle", "aely-logo-unico", "relevant-tests", "presupuesto-rendimiento", "i18n-keys", "security", "csp"];
const todas = fs.readdirSync("tests").filter((f) => f.endsWith(".test.mjs")).map((f) => f.slice(0, -9));
const van = todas.filter((t) => siempre.includes(t) || (!fuera.test(t) && mira.test(fs.readFileSync(`tests/${t}.test.mjs`, "utf8"))));
let mal = 0; const t0 = Date.now();
for (const t of van) {
  if (Date.now() - t0 > 17 * 60_000) { console.log("SIN CORRER por tiempo: " + t); continue; }
  const r = spawnSync("node", [`tests/${t}.test.mjs`], { encoding: "utf8", timeout: 240_000, maxBuffer: 1 << 28 }), txt = (r.stdout || "") + (r.stderr || "");
  fs.writeFileSync(`${sal}/${t}.log`, txt);
  console.log(`EXIT ${t} ${r.status}`);
  if (r.status !== 0) { mal++; console.log(txt.slice(-1500)); }
  if (t === "presupuesto-rendimiento") console.log(txt.slice(0, 1500));
}
console.log(`${van.length} pruebas, ${mal} mal, ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(mal ? 1 : 0);
