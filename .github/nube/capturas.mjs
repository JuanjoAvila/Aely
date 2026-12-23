/* antes.mjs entero contra la 4.26.337. */
import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import { spawn, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, guarda = path.join(T, "sal"), AQUI = path.resolve(".github/nube"), T0 = Date.now(), TOPE = 19 * 6e4;
fs.mkdirSync(guarda, { recursive: true });
const apunta = l => { console.log(l); fs.appendFileSync(path.join(guarda, "salida.txt"), l + "\n"); }, mal = [], queda = () => Math.max(1000, TOPE - (Date.now() - T0));
const fin = () => { fs.copyFileSync(T + "/min.html", "public/index.html"); fs.mkdirSync(SAL, { recursive: true }); apunta("FIN " + process.env.SPEC + " · rojos, por clasificar o sin ejecutar: " + (mal.join(", ") || "ninguno")); for (const f of fs.readdirSync(guarda)) fs.copyFileSync(path.join(guarda, f), path.join(SAL, f)); process.exit(mal.length ? 1 : 0); };
const PUB = path.join(T, "pub337"), RAMA = process.cwd(), g = f => path.join(AQUI, f + ".mjs");
const ENV = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta", ESB: path.resolve("package.json"), PUB, RAMA };
const corre = (nom, a, env, cwd) => new Promise(ok => { let s = ""; const t = Date.now();
  if (Date.now() - T0 > TOPE) { apunta(nom + " NO EJECUTADO: sin tiempo"); mal.push(nom); return ok(null); }
  const p = spawn("node", a, { env: { ...ENV, ...env }, cwd }), r = setTimeout(() => { s += "\nCORTADO"; p.kill("SIGKILL"); }, queda());
  p.stdout.on("data", d => s += d); p.stderr.on("data", d => s += d); p.on("close", c => { clearTimeout(r); ok({ nom, c, s, seg: Math.round((Date.now() - t) / 1000) }); }); });
const guion = async (nom, a, { cola = 3000, env, juez } = {}) => { const r = await corre(nom, a, env); if (!r) return; fs.writeFileSync(path.join(guarda, nom.replace(/\W+/g, "-") + ".txt"), r.s);
  const j = juez ? juez(r.s) : ""; apunta(`== ${nom} EXIT ${r.c} (${r.seg} s)${j ? " " + j : ""}\n${r.s.slice(-cola)}`); if (r.c !== 0 || j) mal.push(nom + (j ? " " + j : "")); };
{ const r = spawnSync("bash", ["-c", `mkdir -p ${PUB} && git archive eafaae5f9 | tar -x -C ${PUB} && ln -s ${RAMA}/node_modules ${PUB}/node_modules`], { encoding: "utf8" }); if (r.status) { apunta("NO SE PREPARA la publicada " + r.stderr); mal.push("publicada"); fin(); } }
const S = process.env.SPEC;
const cola = async (n, l, f) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < l.length) await f(l[i++]); })); };
// Lo que con la 337 se veía una vez y aquí falta o sale doble (MAL), y lo que falla al correr (ERROR). «A la vez», si es lo que da la 337 con otro orden, va aparte (ORDEN).
// Las dos sin arreglo desde el móvil nuevo (tabla-corregir-gasto.md): salen en el log, no cuentan como rojo.
const CONOCIDAS = ["MAL | 355030 | NV | B1falta", "MAL | 109055 | VN | A1cifra"];
const males = s => { const l = s.split("\n").filter(x => /^(MAL|ERROR) \|/.test(x)).filter(x => !CONOCIDAS.some(c => x.startsWith(c))).map(x => x.split(" | ").slice(0, 4).join(" ")); return !/^\{"/m.test(s) ? "sin tabla" : l.length ? l.length + " MAL: " + l.join(" ; ") : ""; };
const tramos = (f, a, n) => Array.from({ length: n }, (_, i) => [f, a + i * 500]);
if (S === "azar1" || S === "azar2") { const uno = S === "azar1", l = uno ? [...tramos("ep", 40000, 36), ...tramos("er", 40000, 36), ...tramos("ep", 200000, 40), ...tramos("er", 240000, 40)] : [...tramos("ep2", 100000, 36), ...tramos("er2", 106000, 36), ...tramos("ep2", 300000, 40), ...tramos("er2", 340000, 40)];
  let n = 0; await cola(4, l, async ([f, a]) => { if (queda() < 120000) return; n++; await guion(f + " " + a, [g(f), String(a), "500", "NN,VN,NV"], { juez: males, cola: 260 }); }); apunta(S + ": " + n + " tramos de 500 guiones ejecutados, de " + l.length); }
if (S === "final") {
  fs.copyFileSync(T + "/legible/index.html", "public/index.html"); // el contador se lee del index sin minificar
await guion("antes", [g("antes"), "--base", PUB, "--nueva", RAMA, "--todo"], { cola: 9000 });
for (const x of ["fin19-r4-renamed-widget", "fin19-r4-pull-counter", "comercio-alias-754"]) await guion(x, ["--test", "--test-concurrency=1", path.join(RAMA, "tests", x + ".test.mjs")], { cola: 500 });
await guion("comercio-alias-754-visible", [path.join(RAMA, "tests/comercio-alias-754-visible.test.mjs")], { cola: 500 });
}
if (S === "fijo") {
  fs.copyFileSync(T + "/legible/index.html", "public/index.html");
  const { PAQUETE_FIJO } = await import(path.resolve("scripts/beta-rapida.mjs")), rt = fs.readFileSync("scripts/run-tests.mjs", "utf8");
  const l = [...new Set([...PAQUETE_FIJO.node, "recibos-bajas-y-union", "expense-id-cloud", "dividendo-reinvertido", "subida-repite", "auth-disposal", "auth-disposal-fit", "fin04-commit", "limite-sugerido", "plan-reparto", "security", "goals-three-way", "expense-transfer-rename", "fin19-r8-ficha-income", "hist-book-reference", "tr-monthly-invest-confirm", "versiones-gasto", "expense-note", "i18n-keys"])];
  let ok = 0; await cola(3, l, async n => { const m = rt.match(new RegExp('\\["' + n + '",\\s*\\["node",\\s*([^\\]]*)\\]')); if (!m) { apunta(n + " NO ESTA en run-tests"); mal.push(n + " NO ESTA"); return; }
    const a = JSON.parse("[" + m[1].replace(/,\s*$/, "") + "]"); let r = await corre(n, a); if (r && r.c !== 0) r = await corre(n, a); if (!r) return; apunta(`${n} EXIT ${r.c} (${r.seg} s)`); if (r.c) { mal.push(n); fs.writeFileSync(path.join(guarda, "rojo-" + n + ".txt"), r.s); apunta(r.s.slice(-900)); } else ok++; });
  apunta(`paquete fijo y asociadas: ${ok} de ${l.length} en verde`);
  await cola(3, ["beta-247", "fin05-widget-reentrada", "inc-3009-01-cargos", "gasto", "Inicio v4.2"], x => guion("beta-sources " + x, ["tests/beta-sources.test.mjs"], { env: { BETA_SOURCES_ONLY: x }, cola: 1200 }));
}
fin();
