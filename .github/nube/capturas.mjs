/* El gesto rápido con 2000 gastos: la 352, la 352 + textos y la 353 alternadas en la MISMA máquina, para que no decida la máquina. */
import { spawnSync, execSync } from "node:child_process"; import fs from "node:fs";
const S = process.argv[2], T = process.env.RUNNER_TEMP, t0 = Date.now(), sh = (c, cwd) => execSync(c, { cwd, stdio: "inherit" });
fs.mkdirSync(S, { recursive: true });
const B = "44f007d1073e6d9fe88bf85076bbe40351c7deb5", CORTE = "src/modules/00-core.js src/modules/12-boot.js public/sw.js", R = {};
/* textos = la 353 con los ficheros del corte de red (y del enlace) como en la 352. */
const V = { v352: [B, ""], textos: ["HEAD", "git checkout " + B + " -- " + CORTE], v353: ["HEAD", ""] };
fs.cpSync("public", T + "/pub-original", { recursive: true });
for (const [n, [sha, extra]] of Object.entries(V)) {
  const d = T + "/wt-" + n; sh("git worktree add --detach " + d + " " + sha); fs.symlinkSync(process.cwd() + "/node_modules", d + "/node_modules");
  if (extra) sh(extra, d);
  sh("npm run build && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs && sha256sum public/index.html", d); R[n] = { pasan: 0, caen: 0 };
}
const poner = d => { fs.rmSync("public", { recursive: true }); fs.cpSync(d, "public", { recursive: true }); };
const orden = Object.keys(V);
for (let k = 0; k < 6 && Date.now() - t0 < 16 * 60e3; k++) for (let i = 0; i < 3; i++) {
  const n = orden[(i + k) % 3]; poner(T + "/wt-" + n + "/public");
  const r = spawnSync("npx", ["playwright", "test", "e2e/rendimiento-tabs.spec.mjs", "-g", "2000 gastos, rápido", "--repeat-each=12", "--project=chromium", "--workers=2", "--retries=0", "--output=" + T + "/pw-" + n + k], { encoding: "utf8" });
  const p = +(r.stdout.match(/(\d+) passed/)?.[1] || 0), f = +(r.stdout.match(/(\d+) failed/)?.[1] || 0); R[n].pasan += p; R[n].caen += f;
  console.log("RONDA " + k + " " + n + " pasan=" + p + " caen=" + f); if (p + f !== 12) console.log(r.stdout.slice(-3000), r.stderr.slice(-1500));
}
for (const n of orden) { const l = "TOTAL " + n + " " + JSON.stringify(R[n]); console.log(l); fs.appendFileSync(S + "/salida.txt", l + "\n"); }
poner(T + "/pub-original"); process.exit(0);
