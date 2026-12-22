// WebKit (iPhone y iPad) sobre el arbol final: ardilla-novedades y ardilla-juntas, dos vueltas. Sin service worker, que en WebKit se salta los `page.route`.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
execFileSync("bash", ["-c", "npx playwright install webkit --with-deps"], { stdio: "inherit" });
const cfg = fs.readFileSync("playwright.ios.config.mjs", "utf8"), nuevo = cfg.replace('trace: "off",', 'trace: "off", serviceWorkers: "block",'); if (nuevo === cfg) throw new Error("config"); fs.writeFileSync("playwright.ios.config.mjs", nuevo);
let mal = 0;
for (const s of ["ardilla-novedades", "ardilla-juntas"]) {
  const r = spawnSync("npx", ["playwright", "test", "--config=playwright.ios.config.mjs", s + ".spec.mjs", "--project=webkit", "--project=webkit-ipad", "--workers=1", "--retries=0", "--repeat-each=2"], { encoding: "utf8", maxBuffer: 1e8, env: { ...process.env, MC_IOS_TESTDIR: "e2e", MC_IOS_IPAD: "1" } });
  fs.writeFileSync(`${sal}/webkit-${s}.txt`, r.stdout + r.stderr); if (r.status) mal = 1;
  console.log("EXIT " + s, r.status, (r.stdout.match(/^\s*\d+ (passed|failed|skipped).*$/gm) || []).join(" "), "\n" + r.stdout.slice(-3000));
}
process.exit(mal);
