// WebKit, iPhone 14 e iPad: solo las pruebas, de una en una y x2; lo que repinta React lleva su hora y si ella ya habia despegado de la carga.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
execFileSync("bash", ["-c", "npx playwright install webkit --with-deps"], { stdio: "inherit" });
const s = "e2e/ardilla-novedades.spec.mjs", a = fs.readFileSync(s, "utf8");
const b = a.replace("v.pinta.push(f.type.name)", '(v.pinta.length < 400 && v.pinta.push((v.vuelos.length ? "VUELA " : "espera ") + Math.round(performance.now() - (window.__t0 || 0)) + " " + f.type.name))')
  .replace("if (!yendose()) return;", "if (!yendose()) return; window.__t0 = window.__t0 || performance.now();");
if (b === a || !b.includes("__t0 = window")) throw new Error("no se ha podido apuntar la hora");
fs.writeFileSync(s, b);
let mal = 0; const out = []; const di = (t) => { console.log(t); out.push(t); fs.writeFileSync(sal + "/pruebas.txt", out.join("\n") + "\n"); };
for (const spec of ["ardilla-novedades", "ardilla-motor"]) {
  const r = spawnSync("npx", ["playwright", "test", "--config=playwright.ios.config.mjs", spec + ".spec.mjs", "--project=webkit", "--project=webkit-ipad", "--workers=1", "--repeat-each=2"], { encoding: "utf8", maxBuffer: 1e8, env: { ...process.env, MC_IOS_TESTDIR: "e2e", MC_IOS_IPAD: "1" } });
  fs.writeFileSync(`${sal}/webkit-${spec}.txt`, r.stdout + r.stderr); if (r.status) mal = 1;
  di(`EXIT webkit ${spec} ${r.status} · ` + (r.stdout.match(/^\s*\d+ (passed|failed|skipped).*$/gm) || []).map((x) => x.trim()).join(" · "));
  for (const x of new Set(r.stdout.match(/^\s+\d+\) .*$/gm) || [])) di("   " + x.trim().slice(0, 220));
}
process.exit(mal);
