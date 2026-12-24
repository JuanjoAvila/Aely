// A/B alternado en la misma maquina: B = la rama; A = la 345, deshaciendo el parche, construida, minificada y sellada con los MISMOS pasos (no se parchea el HTML).
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execSync } from "node:child_process"; import { sirve } from "./comun.mjs"; import { siembra } from "./semilla.mjs"; import { mide } from "./mide.mjs"; import crypto from "node:crypto"; import PARCHE, { huella } from "./base-345.mjs";
const [, caso, soloA] = process.env.SPEC.match(/^(a2|a|b|c)([46])?$/), solo = +soloA || 0, S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, R = process.cwd(), out = []; let malas = 0;
const di = (...x) => { console.log(...x); fs.appendFileSync(S + "/salida.txt", x.join(" ") + "\n"); };
di("maquina", os.cpus()[0].model, os.cpus().length); fs.mkdirSync(T + "/s", { recursive: true });
const PUB = { B: path.join(R, "public"), A: process.env.PUB_A || T + "/ladoA/public" };
if (!process.env.PUB_A) {
  const haz = (c, d) => execSync(c, { cwd: d, stdio: ["ignore", "pipe", "inherit"] }).toString().trim().split("\n").pop();
  haz(`git worktree add --detach ${T}/ladoA HEAD`, R); fs.writeFileSync(T + "/a.patch", PARCHE); haz("git apply ../a.patch", T + "/ladoA"); fs.symlinkSync(R + "/node_modules", T + "/ladoA/node_modules");
  haz("GITHUB_SHA= npm run build", T + "/ladoA"); { const x = crypto.createHash("sha256").update(fs.readFileSync(T + "/ladoA/public/index.html")).digest("hex"); di("LA BASE ES LA 345 EN SU COMMIT:", x === huella ? "si" : "NO " + x); if (x !== huella) process.exit(1); } di("lado A", haz("node scripts/minify-html.mjs", T + "/ladoA"), haz("node scripts/csp-sellar.mjs", T + "/ladoA"));
}
const h = (v) => fs.readFileSync(PUB[v] + "/index.html", "utf8"); di("tam A", h("A").length, "B", h("B").length, "gastosVeMovs en A", h("A").includes("gastosVeMovs"), "en B", h("B").includes("gastosVeMovs"));
if (h("A").includes("gastosVeMovs") || !h("B").includes("gastosVeMovs")) { di("LADOS MAL"); process.exit(1); }
await siembra(PUB.A, T + "/s", 5000, 47811); process.env.PUERTO = 47811; const t0 = Date.now(), tope = 18 * 6e4;
const una = async (v, cpu, modo) => {
  for (let i = 0; i < 2; i++) {
    const s = await sirve(PUB[v]);
    let x; try { x = await mide({ url: s.url, semilla: T + "/s", cpu, caso, modo, cola: 6000 }); } catch (e) { x = { r: {}, errores: ["FALLO " + e.message.slice(0, 200)] }; }
    s.cierra(); di(v, "x" + cpu, caso, modo, JSON.stringify(x.r), x.errores.join("|"));
    if (!x.errores.some((e) => /FALLO|INVALIDA|SIN /.test(e))) { out.push({ v, cpu, modo, r: x.r }); return; }
  }
  malas++;
};
const par = async (n, cpu, modo) => { if (Date.now() - t0 < tope) for (const v of n % 2 ? "BA" : "AB") await una(v, cpu, modo); };
if (process.env.CORTO) await par(0, 4, "quieto");
else if (solo) for (let n = 0; n < 9; n++) await par(n, solo, "quieto");
else for (let n = 0; n < 6; n++) { await par(n, 4, "quieto"); if (n < 5) await par(n, 6, "quieto"); if (n < 2) await par(n, 1, "quieto"); if (n === 1 && caso !== "c") await par(n, 4, "toques"); }
const med = (l) => { l = l.filter((x) => x != null).sort((a, b) => a - b); return l.length ? l[l.length >> 1] + " [" + l.join(" ") + "]" : "-"; };
for (const cpu of [1, 4, 6]) for (const modo of ["quieto", "toques"]) for (const v of "AB") { const L = out.filter((o) => o.v === v && o.cpu === cpu && o.modo === modo).map((o) => o.r); if (L.length) di("RES", caso, "x" + cpu, modo, v, "n", L.length, "cortina", med(L.map((r) => r.m && r.m.cortina)), "peor", med(L.map((r) => (r.tras3 || r.vuelta).peor)), "perdido", med(L.map((r) => (r.tras3 || r.vuelta).perdido)), "cargaPerdido", med(L.map((r) => r.carga && r.carga.perdido)), "largasPeor", med(L.map((r) => Math.max(0, ...String(r.largasTras ?? r.largas ?? "").split(" ").map((x) => +x.split("+")[1] || 0)))), "toque", med(L.flatMap((r) => r.toques.map((t) => t.resp)))); }
di("minutos", ((Date.now() - t0) / 6e4).toFixed(1)); di("FIN malas", malas); process.exit(malas ? 1 : 0);
