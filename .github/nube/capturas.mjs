// Solo en la nube: apunta en el registro lo que el test pide y mira si debajo queda otro rojo. No se sube nada.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const sal = path.resolve(process.argv[2]), R = "scripts/beta-sources.json", mods = fs.readdirSync("src/modules").map(f => "src/modules/" + f);
let out = "", st = 1;
for (let i = 0; i < 25; i++) {
  const r = spawnSync("node", ["tests/beta-sources.test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, BETA_SOURCES_ONLY: "Inicio v4.2 cubre flujos" } });
  const t = r.stdout + r.stderr; st = r.status; out += "── vuelta " + i + " EXIT " + st + "\n" + t + "\n";
  const m = /dependencia v4\.2 vigilada: (\w+)/.exec(t); if (!m) break;
  const f = mods.find(f => new RegExp("(function " + m[1] + "\\(|const " + m[1] + "\\s*=)").test(fs.readFileSync(f, "utf8"))); if (!f) break;
  const d = JSON.parse(fs.readFileSync(R, "utf8")); d["inicio-patrimonio-flujos"].web.push({ file: f, function: m[1] }); fs.writeFileSync(R, JSON.stringify(d, null, 1));
  out += "apuntada " + f + " " + m[1] + "\n";
}
fs.mkdirSync(sal, { recursive: true }); fs.writeFileSync(sal + "/unit.txt", out); console.log(out.slice(-3000)); process.exit(st);
