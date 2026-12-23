// A/B alternado en la misma maquina: A = lo que hay, B = una sola cosa distinta (variantes.mjs). Orden ABBA para que el calor de la maquina no favorezca a nadie.
import fs from "node:fs"; import os from "node:os"; import { sirve } from "./comun.mjs"; import { siembra } from "./semilla.mjs"; import { mide } from "./mide.mjs"; import * as V from "./variantes.mjs";
const caso = process.env.SPEC, S = process.argv[2], T = process.env.RUNNER_TEMP, corto = !!process.env.CORTO, PUB = process.env.PUB || "public", out = [], t0 = Date.now(); let malas = 0;
const di = (...x) => { console.log(...x); fs.appendFileSync(S + "/salida.txt", x.join(" ") + "\n"); };
di("maquina", os.cpus()[0].model, os.cpus().length); fs.mkdirSync(T + "/s", { recursive: true });
await siembra(PUB, T + "/s", 5000, 47811); process.env.PUERTO = 47811;
const una = async (v, cpu, modo) => {
  for (let i = 0; i < 2; i++) {
    const s = await sirve(PUB, v === "B" ? V.conserva : null);
    let x; try { x = await mide({ url: s.url, semilla: T + "/s", cpu, caso, modo, cola: 6000 }); } catch (e) { x = { r: {}, errores: ["FALLO " + e.message.slice(0, 200)] }; }
    s.cierra(); di(v, "x" + cpu, caso, modo, JSON.stringify(x.r), x.errores.join("|"));
    if (!x.errores.some((e) => /FALLO|INVALIDA|SIN /.test(e))) { out.push({ v, cpu, modo, r: x.r }); return; }
  }
  malas++;
};
const par = async (n, cpu, modo) => { for (const v of n % 2 ? "BA" : "AB") if (Date.now() - t0 < 17 * 6e4) await una(v, cpu, modo); };
if (corto) await par(0, 1, "quieto");
else if (caso === "c") { for (let n = 0; n < 4; n++) { await par(n, 4, "quieto"); if (n < 2) await par(n, 6, "quieto"); } }
else { for (let n = 0; n < 6; n++) { await par(n, 4, "quieto"); await par(n, 6, "quieto"); if (n < 2) { await par(n, 1, "quieto"); await par(n, 4, "toques"); } } }
const med = (l) => { l = l.filter((x) => x != null).sort((a, b) => a - b); return l.length ? l[l.length >> 1] + " [" + l.join(" ") + "]" : "-"; };
for (const cpu of [1, 4, 6]) for (const modo of ["quieto", "toques"]) for (const v of "AB") { const L = out.filter((o) => o.v === v && o.cpu === cpu && o.modo === modo).map((o) => o.r); if (L.length) di("RES", caso, "x" + cpu, modo, v, "n", L.length, "cortina", med(L.map((r) => r.m.cortina)), "peor", med(L.map((r) => (r.tras3 || r.vuelta).peor)), "perdido", med(L.map((r) => (r.tras3 || r.vuelta).perdido)), "cargaPerdido", med(L.map((r) => r.carga && r.carga.perdido)), "toque", med(L.flatMap((r) => r.toques.map((t) => t.resp)))); }
di("minutos", ((Date.now() - t0) / 6e4).toFixed(1)); di("FIN malas", malas); process.exit(malas ? 1 : 0);
