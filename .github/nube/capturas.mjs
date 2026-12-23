/* antes.mjs entero contra la 4.26.343, las unitarias en dos mitades y «memo»: el perfil de Inicio en la 342 y en la rama, con la pagina legible y con la minificada. */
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
  await Promise.all([uno(), uno(), uno(), uno()]); apunta("verdes " + bien);
  // La huella de backclose-handover cambia por el efecto de Escape y se declara al montar. Aqui se declara solo en la copia, para que corra lo que va detras.
  const F = "tests/auth-disposal-fit.test.mjs", i = mal.indexOf(F);
  if (i >= 0) { let t = fs.readFileSync(F, "utf8"); const n = [0, 0];
    t = t.replace(/6ff6aecad545[0-9a-f]{52}/g, () => (n[0]++, "aadaccdd06f779f09f32be057a7006830417bcd1365a36675f4d5b7fb9136371")).replace(/a57758147bbc[0-9a-f]{52}/g, () => (n[1]++, "825a351d4f5632f6fde49e1024c43bf80eb970788eec1cdf3f7118af41e7a804")); fs.writeFileSync(F, t);
    const r = await corre("fit-declarada", [F], {}); apunta(`== ${F} CON LA HUELLA DECLARADA (${n}) EXIT ${r && r.c}\n${r ? r.s.slice(-1800) : ""}`); if (r && r.c === 0) mal[i] = F + " (solo la huella por declarar)"; }
  fin();
}
if (process.env.SPEC === "memo") {
  const B = path.join(T, "b342"), sh = (c, cwd) => { const r = spawnSync("bash", ["-c", c], { cwd, encoding: "utf8", maxBuffer: 1 << 28, env: ENV }); if (r.status) { apunta("NO SE PREPARA: " + c + "\n" + (r.stdout + r.stderr).slice(-2000)); mal.push("preparar"); fin(); } return r.stdout; };
  sh(`git clone -q --shared . ${B} && cd ${B} && git checkout -q -B beta ae3c6431b && ln -s ${RAMA}/node_modules node_modules && node scripts/build-app.mjs && cp public/index.html ${T}/b342-legible.html && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs && cp public/index.html ${T}/b342-min.html`);
  const L = [["342 legible", B, T + "/b342-legible.html", 0], ["rama legible", RAMA, T + "/legible/index.html", 0], ["342 minificada", B, T + "/b342-min.html", 1], ["rama minificada", RAMA, T + "/min.html", 1]];
  for (const [nom, cwd, html, toca] of L) { fs.copyFileSync(html, path.join(cwd, "public/index.html"));
    const r = await corre(nom, ["node_modules/@playwright/test/cli.js", "test", "e2e/dashboard-memo-profile.spec.mjs", "--project=chromium", "--workers=1", "--retries=0", "--reporter=list", "--output=" + T + "/pw"], {}, cwd); if (!r) continue;
    fs.writeFileSync(path.join(guarda, nom.replace(" ", "-") + ".txt"), r.s); const an = (r.s.match(/Memo recent ausente\/duplicado/g) || []).length;
    apunta(`== memo ${nom} EXIT ${r.c} (toca ${toca}) ${r.seg} s; «ausente/duplicado» ${an} · ${(r.s.match(/^\s*\d+ (passed|failed|skipped).*$/gm) || []).map(x => x.trim()).join(" · ")}`);
    if (r.c !== toca || (toca && !an)) { mal.push("memo " + nom); apunta(r.s.slice(-3000)); } }
  fin();
}
{ const r = spawnSync("bash", ["-c", `mkdir -p ${PUB} && git archive 4736607c50aa982377d0fb98ad192713830fb79a | tar -x -C ${PUB} && ln -s ${RAMA}/node_modules ${PUB}/node_modules`], { encoding: "utf8" }); if (r.status) { apunta("NO SE PREPARA la publicada " + r.stderr); mal.push("publicada"); fin(); } }
await guion("antes", [g("antes"), "--base", PUB, "--nueva", RAMA, "--todo"], { cola: 9000 });
fin();
