// Pico de 667 ms (i34). Caso a, x4, quieto: base (A), rama (B) y rama sin Novedades (S, que es el caso b), una detras de otra y girando el orden.
// Todas las pasadas llevan traza; solo se guarda la de las que tienen un fotograma de mas de 300 ms tras la cortina.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import zlib from "node:zlib"; import { execSync } from "node:child_process"; import { Worker } from "node:worker_threads";
import { sirve } from "./comun.mjs"; import { siembra } from "./semilla.mjs"; import { mide } from "./mide.mjs"; import { PARCHE } from "./lado-a.mjs"; import { ventana } from "./ventana.mjs";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, R = process.cwd(), gira = +process.env.SPEC || 0, UMBRAL = 300, out = [];
const di = (...x) => { console.log(...x); fs.appendFileSync(S + "/salida.txt", x.join(" ") + "\n"); };
di("maquina", os.cpus()[0].model, os.cpus().length); fs.mkdirSync(T + "/s", { recursive: true });
const PUB = { B: path.join(R, "public"), A: T + "/ladoA/public" }; PUB.S = PUB.B;
const haz = (c, d) => execSync(c, { cwd: d, stdio: ["ignore", "pipe", "inherit"] }).toString().trim().split("\n").pop();
haz(`git worktree add --detach ${T}/ladoA HEAD`, R); fs.writeFileSync(T + "/a.patch", PARCHE); haz("git apply ../a.patch", T + "/ladoA"); fs.symlinkSync(R + "/node_modules", T + "/ladoA/node_modules");
haz("npm run build", T + "/ladoA"); di("lado A", haz("node scripts/minify-html.mjs", T + "/ladoA"), haz("node scripts/csp-sellar.mjs", T + "/ladoA"));
// Que el lado A sea la base de verdad: su src tiene que ser el de 957ccdaf9.
const difs = execSync("git diff --stat 957ccdaf9 -- src", { cwd: T + "/ladoA" }).toString().trim(); di("lado A contra 957ccdaf9 en src:", difs || "igual"); if (difs) process.exit(1);
await siembra(PUB.A, T + "/s", 5000, 47811); process.env.PUERTO = 47811;
const CAT = ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "blink.user_timing", "toplevel", "cc", "gpu", "viz", "v8"];
const vigia = new Worker(new URL("./vigia.mjs", import.meta.url)), oye = () => new Promise((ok) => { vigia.once("message", ok); vigia.postMessage(0); });
let n = 0;
const una = async (v, control) => {
  n++; await oye(); const s = await sirve(PUB[v]); let x;
  // CONTROL: 500 ms de bucle a proposito. Si el banco no lo ve, no guarda su traza o no lo achaca al codigo, no vale para buscar el otro.
  const antes = control && ((c) => c.addInitScript(() => addEventListener("mc-splash-gone", () => setTimeout(function picoAProposito() { const t = performance.now(); while (performance.now() - t < 500); }, 1200))));
  try { x = await mide({ url: s.url, semilla: T + "/s", cpu: 4, caso: v === "S" ? "b" : "a", modo: "quieto", cola: 3300, traza: CAT, umbral: UMBRAL, antes }); } catch (e) { x = { r: {}, errores: ["FALLO " + e.message.slice(0, 200)] }; }
  s.cierra(); const vg = await oye(), t = x.r.tras3, mal = x.errores.some((e) => /FALLO|INVALIDA|SIN /.test(e)) || !t;
  const nov = x.r.m && x.r.m.novedades; if (!mal && (nov != null) !== (v !== "S")) x.errores.push("NOVEDADES AL REVES");
  di(control ? "CONTROL" : v, "#" + n, mal ? "NO VALE" : `peor ${t.peor} en ${t.en} perdido ${t.perdido} cortina ${x.r.m.cortina} posada ${x.r.m.llega} novedades ${nov ?? "-"} largas ${x.r.largasTras || "-"}`, x.errores.join("|"));
  if (mal) { if (!control) out.push({ v, mal }); return null; }
  const o = { v, peor: t.peor, nov }; if (!control) out.push(o);
  if (t.peor <= UMBRAL) return o;
  // El hueco exacto sale de los fotogramas de la pagina, no del redondeo del resumen.
  const f = x.M.f; let i = 1; for (let j = 1; j < f.length; j++) if (f[j] > x.M.m.cortina && f[j - 1] < x.M.m.cortina + 3000 && !(f[j] - f[j - 1] <= f[i] - f[i - 1] && f[i] > x.M.m.cortina)) i = j;
  const a = f[i - 1], z = f[i], cerca = vg.filter((g) => g.t - x.M.origen > a - 60 && g.t - x.M.origen < z + 60), cp = cerca.filter((g) => g.total != null);
  const suma = (k) => cp.reduce((q, g) => q + g[k], 0), pct = (k) => suma("total") ? Math.round(100 * suma(k) / suma("total")) + " %" : "?";
  const nombre = `pico-${control ? "control" : v}-${n}`;
  di("  PICO", nombre, `de ${Math.round(a)} a ${Math.round(z)}`, nov != null ? `(novedades +${Math.round(a - nov)})` : "", "fl", JSON.stringify(x.r.fl));
  di("  maquina: parones del reloj aparte", JSON.stringify(cerca.filter((g) => g.para).map((g) => [Math.round(g.t - x.M.origen), g.para])), "cpu libre", pct("libre"), "robada", pct("robado"));
  try { fs.writeFileSync(`${S}/${nombre}.json.gz`, zlib.gzipSync(x.traza)); const w = ventana(x.traza, a, z); if (!w.hacer) { di("  ", w.texto); return o; } const h = w.hacer(x.M.m.cortina); o.texto = h.texto; di(h.texto); fs.writeFileSync(`${S}/${nombre}-ventana.json.gz`, zlib.gzipSync(JSON.stringify({ traceEvents: h.recorte }))); } catch (e) { di("  TRAZA SIN LEER", e.message.slice(0, 200)); }
  return o;
};
const ctl = await una("B", true), okCtl = !!ctl && ctl.peor >= 450 && /ocupado/.test(ctl.texto || ""); di("CONTROL DEL BANCO", okCtl ? "OK" : "MAL: no vale para buscar el pico");
const t0 = Date.now(), tope = 13 * 6e4, ORD = ["ABS", "BSA", "SAB", "SBA", "BAS", "ASB"];
if (okCtl) for (let k = gira; Date.now() - t0 < tope; k++) for (const v of ORD[k % 6]) if (Date.now() - t0 < tope) await una(v);
for (const [v, nom] of [["A", "base"], ["B", "rama"], ["S", "rama sin Novedades"]]) { const L = out.filter((o) => o.v === v && !o.mal), p = L.map((o) => o.peor).sort((a, b) => a - b);
  di("RES", nom, "n", L.length, "no valen", out.filter((o) => o.v === v && o.mal).length, "mediana", p[p.length >> 1], "picos>300", p.filter((x) => x > UMBRAL).length, "[" + p.join(" ") + "]", "con Novedades", L.filter((o) => o.nov != null).length); }
const malas = out.filter((o) => o.mal).length; di("minutos", ((Date.now() - t0) / 6e4).toFixed(1), "FIN malas", malas); await vigia.terminate(); process.exit(okCtl && malas <= out.length * .1 ? 0 : 1);
