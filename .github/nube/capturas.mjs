/* antes.mjs entero contra la 4.26.341, y las unitarias en dos mitades. */
import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import { spawn, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, guarda = path.join(T, "sal"), AQUI = path.resolve(".github/nube"), T0 = Date.now(), TOPE = 19 * 6e4;
fs.mkdirSync(guarda, { recursive: true });
const apunta = l => { console.log(l); fs.appendFileSync(path.join(guarda, "salida.txt"), l + "\n"); }, mal = [], queda = () => Math.max(1000, TOPE - (Date.now() - T0));
const fin = () => { fs.copyFileSync(T + "/min.html", "public/index.html"); fs.mkdirSync(SAL, { recursive: true }); apunta("FIN " + process.env.SPEC + " · rojos, por clasificar o sin ejecutar: " + (mal.join(", ") || "ninguno")); for (const f of fs.readdirSync(guarda)) fs.copyFileSync(path.join(guarda, f), path.join(SAL, f)); process.exit(mal.length ? 1 : 0); };
const PUB = path.join(T, "pubBase"), RAMA = process.cwd(), g = f => path.join(AQUI, f + ".mjs");
const ENV = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta", ESB: path.resolve("package.json"), PUB, RAMA };
const corre = (nom, a, env, cwd) => new Promise(ok => { let s = ""; const t = Date.now();
  if (Date.now() - T0 > TOPE) { apunta(nom + " NO EJECUTADO: sin tiempo"); mal.push(nom); return ok(null); }
  const p = spawn("node", a, { env: { ...ENV, ...env }, cwd }), r = setTimeout(() => { s += "\nCORTADO"; p.kill("SIGKILL"); }, queda());
  p.stdout.on("data", d => s += d); p.stderr.on("data", d => s += d); p.on("close", c => { clearTimeout(r); ok({ nom, c, s, seg: Math.round((Date.now() - t) / 1000) }); }); });
const guion = async (nom, a, { cola = 3000, env, juez } = {}) => { const r = await corre(nom, a, env); if (!r) return; fs.writeFileSync(path.join(guarda, nom.replace(/\W+/g, "-") + ".txt"), r.s);
  const j = juez ? juez(r.s) : ""; apunta(`== ${nom} EXIT ${r.c} (${r.seg} s)${j ? " " + j : ""}\n${r.s.slice(-cola)}`); if (r.c !== 0 || j) mal.push(nom + (j ? " " + j : "")); };
if (/^unit/.test(process.env.SPEC)) {
  // Como en la CI: sobre la página legible. beta-sources va aparte (se registra al montar).
  for (const f of ["index.html", "sw.js"]) fs.copyFileSync(path.join(T, "legible", f), "public/" + f);
  const L = [...fs.readFileSync("scripts/run-tests.mjs", "utf8").matchAll(/^\s*\["[^"]+", \["node", "(tests\/[^"]+\.mjs)"\]\]/gm)].map(m => m[1]).filter(f => !f.includes("beta-sources")).filter((_, i) => i % 2 === Number(process.env.SPEC.slice(-1)));
  apunta(L.length + " ficheros"); let bien = 0;
  const uno = async () => { while (L.length) { const f = L.shift(), r = await corre(f, [f], {}); if (!r) continue; if (r.c === 0) bien++; else { apunta(`== ${f} EXIT ${r.c} (${r.seg} s)\n${r.s.slice(-1800)}`); mal.push(f); } } };
  await Promise.all([uno(), uno(), uno(), uno()]); apunta("verdes " + bien); fin();
}
{ const r = spawnSync("bash", ["-c", `mkdir -p ${PUB} && git archive 957ccdaf926e54adb7b0563e8fb086cf1dee58a3 | tar -x -C ${PUB} && ln -s ${RAMA}/node_modules ${PUB}/node_modules`], { encoding: "utf8" }); if (r.status) { apunta("NO SE PREPARA la publicada " + r.stderr); mal.push("publicada"); fin(); } }
await guion("antes", [g("antes"), "--base", PUB, "--nueva", RAMA, "--todo"], { cola: 9000 });
fin();
