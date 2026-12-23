// Solo trazas del arreglo ya hecho: que queda dentro de cada fotograma malo. La traza cruda se guarda para volver a leerla.
import fs from "node:fs"; import os from "node:os"; import zlib from "node:zlib"; import { sirve } from "./comun.mjs"; import { siembra } from "./semilla.mjs"; import { mide } from "./mide.mjs"; import { analiza } from "./analiza.mjs"; import { cuadros } from "./cuadros.mjs";
const caso = process.env.SPEC, S = process.argv[2], T = process.env.RUNNER_TEMP; let malas = 0;
const di = (...x) => { console.log(...x); fs.appendFileSync(S + "/salida.txt", x.join(" ") + "\n"); };
di("maquina", os.cpus()[0].model, os.cpus().length); fs.mkdirSync(T + "/s", { recursive: true });
await siembra("public", T + "/s", 5000, 47811); process.env.PUERTO = 47811; const s = await sirve("public");
for (const cpu of [4, 6]) for (let i = 0; i < 2; i++) for (const traza of [false, true]) {
  try { const x = await mide({ url: s.url, semilla: T + "/s", cpu, caso, modo: "quieto", traza, cola: 6000 }); di("x" + cpu, caso, traza ? "TRAZA" : "", JSON.stringify(x.r), x.errores.join("|")); if (x.errores.length) malas++;
    if (traza) { fs.writeFileSync(`${S}/an-${caso}-x${cpu}-${i}.txt`, analiza(x.traza) + "\n\n==== CUADROS\n" + cuadros(x.traza, caso === "c" ? "vuelve" : "cortina")); if (!i) fs.writeFileSync(`${S}/traza-${caso}-x${cpu}.json.gz`, zlib.gzipSync(x.traza)); }
  } catch (e) { di("FALLO", e.message.slice(0, 200)); malas++; }
}
s.cierra(); di("FIN malas", malas); process.exit(malas ? 1 : 0);
