/* SPEC=numeros: Libre contra la 4.26.337 (tabla, rejilla, azar, widget, Java, antes.mjs, coste, peso y rojo del e2e). SPEC=peor: cuatro semillas. SPEC=coste: rendimiento.
   SPEC=node1/node2: los pasos de Node de la suite, menos beta-sources (aparte) y docs-frescura (la versión la sube quien publica). */
import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import { spawn, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, guarda = path.join(T, "sal"), AQUI = path.resolve(".github/nube"), T0 = Date.now(), TOPE = 17 * 6e4;
fs.mkdirSync(guarda, { recursive: true });
const apunta = l => { console.log(l); fs.appendFileSync(path.join(guarda, "salida.txt"), l + "\n"); }, mal = [], queda = () => Math.max(1000, TOPE - (Date.now() - T0));
const fin = () => { fs.copyFileSync(T + "/min.html", "public/index.html"); fs.mkdirSync(SAL, { recursive: true }); for (const f of fs.readdirSync(guarda)) fs.copyFileSync(path.join(guarda, f), path.join(SAL, f)); apunta("FIN " + process.env.SPEC + " · rojos o sin ejecutar: " + (mal.join(", ") || "ninguno")); fs.copyFileSync(path.join(guarda, "salida.txt"), path.join(SAL, "salida.txt")); process.exit(mal.length ? 1 : 0); };
const ENV = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta", ESB: path.resolve("package.json") };
const corre = (nom, a, tope, env) => new Promise(ok => { let s = ""; const t = Date.now();
  if (Date.now() - T0 > TOPE) { apunta(nom + " NO EJECUTADO: sin tiempo"); mal.push(nom); return ok(null); }
  const p = spawn("node", a, { env: { ...ENV, ...env } }), r = setTimeout(() => { s += "\nCORTADO"; p.kill("SIGKILL"); }, Math.min(tope || 9 * 6e4, queda()));
  p.stdout.on("data", d => s += d); p.stderr.on("data", d => s += d); p.on("close", c => { clearTimeout(r); ok({ nom, c, s, seg: Math.round((Date.now() - t) / 1000) }); }); });
const PUB = path.join(T, "pub337"), RAMA = process.cwd(), g = f => path.join(AQUI, f + ".mjs");
const publicada = () => { const r = spawnSync("bash", ["-c", `mkdir -p ${PUB} && git archive eafaae5f9 | tar -x -C ${PUB} && ln -s ${RAMA}/node_modules ${PUB}/node_modules`], { encoding: "utf8" }); if (r.status) { apunta("NO SE PREPARA la publicada " + r.stderr); mal.push("publicada"); fin(); } };
const guion = async (nom, a, cola = 6000, env) => { const r = await corre(nom, a, env && env.LARGO ? 15 * 6e4 : 0, env); if (!r) return; fs.writeFileSync(path.join(guarda, nom.replace(/\W+/g, "-") + ".txt"), r.s); apunta(`== ${nom} EXIT ${r.c} (${r.seg} s)\n${r.s.slice(-cola)}`); if (r.c !== 0) mal.push(nom); };
if (process.env.SPEC === "numeros") {
  publicada();
  await Promise.all([
    guion("movido", [g("movido"), PUB, RAMA], 9000),
    (async () => { await guion("casos3 rama", [g("casos3"), RAMA], 1500); await guion("casos3 publicada", [g("casos3"), PUB], 600); await guion("barrido4", [g("barrido4"), PUB, RAMA]); await guion("conserva3", [g("conserva3")]); })(),
    (async () => { await guion("azar3 rama", [g("azar3"), RAMA, "4000", "3"]); await guion("widget5", [g("widget5"), PUB, RAMA, "3000", "21"], 4000, { CASOS: path.join(T, "casos.json") }); await guion("java", [g("java-widget"), RAMA, path.join(T, "casos.json")]); })(),
    (async () => { const j = path.join(T, "lista32.json"); await guion("lista32", [g("lista32"), PUB, RAMA, j], 300); await guion("vias", [g("vias"), PUB, RAMA, j], 5000); })(),
    guion("rejilla3 rama", [g("rejilla3"), RAMA, path.join(T, "rejilla.json")]),
    guion("antes", [g("antes"), "--base", PUB, "--nueva", RAMA, "--todo"], 9000)]);
  apunta("peso " + zlib.gzipSync(fs.readFileSync(T + "/min.html"), { level: 9 }).length + " B gzip");
  // El e2e nuevo, con la página publicada: el nuevo tiene que salir rojo y los de siempre del mismo fichero, verdes.
  fs.copyFileSync(path.join(PUB, "public/index.html"), "public/index.html");
  const r = spawnSync("npx", ["playwright", "test", "e2e/dinero-ciclo.spec.mjs", "--project=chromium", "--workers=2", "--retries=0"], { encoding: "utf8", env: process.env, timeout: queda() }), s = r.stdout + r.stderr;
  fs.writeFileSync(path.join(guarda, "e2e-con-la-337.txt"), s); apunta("== e2e dinero-ciclo con la 337 EXIT " + r.status + "\n" + s.slice(-1200)); if (r.status === 0 || !/1 failed/.test(s) || !/último día/.test(s.slice(-1500))) mal.push("rojo del e2e nuevo");
  fin();
}
if (process.env.SPEC === "coste") { publicada(); await guion("rendimiento 3000", [g("rendimiento"), PUB, RAMA], 3000, { TAM: "[[3000,24]]", V: "16" }); await guion("rendimiento 20000", [g("rendimiento"), PUB, RAMA], 3000, { TAM: "[[20000,60]]", V: "7", LARGO: "1" }); fin(); }
if (process.env.SPEC === "peor") { publicada(); // Cuatro a la vez: las normales y, con el mes verdadero de cada cargo, las que adelantan cargos y las que cobran cuotas.
  const t = [["5"], ["77"], ["901"], ["1234"], ["4242", "PRONTO"], ["88", "PRONTO"], ["21", "CUOTA"], ["22", "PRONTO", "CUOTA"]]; let i = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { while (i < t.length) { const [x, ...v] = t[i++]; await guion("peor3 semilla " + [x, ...v].join(" "), [g("peor3"), PUB, RAMA, "12000", x], 9000, v.length ? Object.fromEntries([...v, "VERDAD"].map(k => [k, "1"])) : {}); } })); fin(); }
fs.copyFileSync(T + "/legible/index.html", "public/index.html");
const pasos = [...fs.readFileSync("scripts/run-tests.mjs", "utf8").matchAll(/\["([^"]+)",\s*\["node",\s*([^\]]+)\]/g)].map(m => [m[1], JSON.parse("[" + m[2].replace(/,\s*$/, "") + "]")]).filter(x => x[0] !== "beta-sources" && x[0] !== "docs-frescura");
const mios = pasos.filter((_, i) => i % 2 === (process.env.SPEC === "node2" ? 1 : 0)), rep = []; apunta(pasos.length + " pasos en total, aquí " + mios.length); let i = 0;
await Promise.all([0, 1, 2, 3].map(async () => { while (i < mios.length) { const [n, a] = mios[i++], r = await corre(n, a, 9 * 6e4); if (r && r.c !== 0) rep.push([n, a]); else if (r) console.log(n, "EXIT 0", r.seg, "s"); } }));
// Un rojo con cuatro a la vez se repite solo: puede ser por compartir fichero o puerto.
for (const [n, a] of rep) { const r = await corre(n, a, 6 * 6e4); if (!r) continue; apunta(n + " EXIT " + r.c + " (repetido a solas)"); if (r.c !== 0) { mal.push(n); fs.writeFileSync(path.join(guarda, "rojo-" + n + ".txt"), r.s); console.log(r.s.slice(-2500)); } }
fin();
