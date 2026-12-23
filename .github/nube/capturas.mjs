/* Corregir un gasto en dos móviles, contra la 4.26.337. casos: suites, peso, mixta y C1-C4b. mut: un cambio por regla.
   azar: guiones al azar en tres tramos. fijo: el paquete fijo de dinero, las asociadas y partes de beta-sources. */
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
const S = process.env.SPEC, peores = s => { const n = (s.match(/^PEOR/gm) || []).length; return n ? "PEOR " + n + " por clasificar" : ""; }, sinVer = s => /│ (VV|NN|C\d)/.test(s) ? peores(s) : "sin tabla";
const cola = async (n, l, f) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < l.length) await f(l[i++]); })); };
if (S === "casos") {
  fs.copyFileSync(T + "/legible/index.html", "public/index.html");
  for (const [k, f] of [["legible", "/legible/index.html"], ["minificada y sellada", "/min.html"]]) { const b = fs.readFileSync(T + f); apunta(`peso ${k}: ${b.length} B, gzip ${zlib.gzipSync(b, { level: 9 }).length} B`); }
  await guion("presupuesto-rendimiento", ["tests/presupuesto-rendimiento.test.mjs"]);
  await cola(3, [["corregir-a-la-vez", ["tests/corregir-a-la-vez.test.mjs"], { cola: 600 }], ["versiones-gasto", ["tests/versiones-gasto.test.mjs"], { cola: 600 }], ["mixta", [g("mixta2")], { juez: sinVer }],
    ...["1", "3", "4", "5"].map(x => ["c" + x, [g("c134"), x], { juez: sinVer, cola: 1500 }])], a => guion(...a));
}
if (S === "azar") await cola(4, [1000, 20000, 30000].flatMap(a => Array.from({ length: 8 }, (_, i) => a + i * 850)), a => guion("azar " + a, [g("azar"), String(a), "850", "NN,VN,NV"], { juez: sinVer, cola: 1500 }));
if (S === "mut") {
  const { M } = await import("./mutantes-lista.mjs");
  await cola(4, M.map((m, i) => [i, m]), async ([i, [n, f, a, b]]) => { const d = path.join(T, "mut" + i); fs.mkdirSync(d + "/public", { recursive: true });
    for (const x of ["src", "tests", "scripts"]) fs.cpSync(x, d + "/" + x, { recursive: true }); fs.copyFileSync("package.json", d + "/package.json");
    for (const x of fs.readdirSync("public")) if (x.endsWith(".js") && fs.statSync("public/" + x).size < 3e6) fs.copyFileSync("public/" + x, d + "/public/" + x);
    if (a) { const t = fs.readFileSync(d + "/" + f, "utf8"), v = t.split(a).length - 1; if (v !== 1) { apunta(`${n}: NO CASA ${v}`); mal.push(n + " NO CASA"); return; } fs.writeFileSync(d + "/" + f, t.replace(a, () => b)); }
    const r = [];
    for (const z of ["corregir-a-la-vez", "versiones-gasto"]) { const q = `${d}/tests/${z}.test.mjs`, w = fs.readFileSync(q, "utf8"); if (!w.includes("String(e.message)")) throw Error("sin marca en " + z);
      fs.writeFileSync(q, w.replace("String(e.message)", () => '"@@"+e.name+" "+String(e.message)')); const o = await corre(n + " " + z, [`tests/${z}.test.mjs`], {}, d); if (!o) return;
      const as = o.s.split("@@AssertionError").length - 1; r.push({ z, c: o.c, as, otros: o.s.split("@@").length - 1 - as, cola: o.s.trim().split("\n").pop() }); }
    const que = r.every(x => x.c === 0) ? "verde" : r.some(x => x.as) ? "ROJO por aserción" : "NO VALE"; apunta(`${n}: ${que} ${JSON.stringify(r)}`); if (que !== (a ? "ROJO por aserción" : "verde")) mal.push(n + " " + que); fs.rmSync(d, { recursive: true, force: true }); });
  apunta(M.length - 1 + " mutantes y un control");
}
if (S === "fijo") {
  fs.copyFileSync(T + "/legible/index.html", "public/index.html");
  const { PAQUETE_FIJO } = await import(path.resolve("scripts/beta-rapida.mjs")), rt = fs.readFileSync("scripts/run-tests.mjs", "utf8");
  const l = [...new Set([...PAQUETE_FIJO.node, "recibos-bajas-y-union", "expense-id-cloud", "dividendo-reinvertido", "subida-repite", "auth-disposal", "auth-disposal-fit", "fin04-commit", "limite-sugerido", "plan-reparto", "security", "goals-three-way", "expense-transfer-rename", "fin19-r8-ficha-income", "fin19-r4-fixture", "hist-book-reference", "tr-monthly-invest-confirm", "versiones-gasto"])];
  let ok = 0; await cola(3, l, async n => { const m = rt.match(new RegExp('\\["' + n + '",\\s*\\["node",\\s*([^\\]]*)\\]')); if (!m) { apunta(n + " NO ESTA en run-tests"); mal.push(n + " NO ESTA"); return; }
    const a = JSON.parse("[" + m[1].replace(/,\s*$/, "") + "]"); let r = await corre(n, a); if (r && r.c !== 0) r = await corre(n, a); if (!r) return; apunta(`${n} EXIT ${r.c} (${r.seg} s)`); if (r.c) { mal.push(n); fs.writeFileSync(path.join(guarda, "rojo-" + n + ".txt"), r.s); apunta(r.s.slice(-900)); } else ok++; });
  apunta(`paquete fijo y asociadas: ${ok} de ${l.length} en verde`);
  await cola(3, ["beta-247", "fin05-widget-reentrada", "inc-3009-01-cargos", "gasto", "Inicio v4.2"], x => guion("beta-sources " + x, ["tests/beta-sources.test.mjs"], { env: { BETA_SOURCES_ONLY: x }, cola: 1200 }));
}
fin();
