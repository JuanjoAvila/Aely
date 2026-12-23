// Una medida mala no tumba las demas: se apunta, se repite una vez y el EXIT final lo dice.
import fs from "node:fs"; import os from "node:os"; import { sirve } from "./comun.mjs"; import { siembra } from "./semilla.mjs"; import { mide } from "./mide.mjs"; import { analiza } from "./analiza.mjs";
const caso = process.env.SPEC, S = process.argv[2], T = process.env.RUNNER_TEMP, corto = !!process.env.CORTO, out = []; let malas = 0;
const di = (...x) => { console.log(...x); fs.appendFileSync(S + "/salida.txt", x.join(" ") + "\n"); };
di("maquina", os.cpus()[0].model, os.cpus().length); fs.mkdirSync(T + "/s", { recursive: true });
await siembra("public", T + "/s", 5000, 47811); fs.copyFileSync(T + "/s/semilla.png", S + "/semilla.png");
process.env.PUERTO = 47811; const s = await sirve("public");
const una = async (cpu, modo, op = {}) => {
  for (let v = 0; v < 2; v++) {
    let x; try { x = await mide({ url: s.url, semilla: T + "/s", cpu, caso, modo, ...op, foto: S + `/${caso}-x${cpu}-${modo}.png` }); } catch (e) { x = { r: {}, errores: ["FALLO " + e.message.slice(0, 200)] }; }
    di("x" + cpu, caso, modo, op.sinMovimiento ? "QUIETA" : "", op.traza ? "TRAZA" : "", JSON.stringify(x.r), x.errores.join("|"));
    const mal = x.errores.some((e) => /FALLO|INVALIDA|SIN /.test(e));
    if (op.traza && x.traza) { try { fs.writeFileSync(`${S}/an-${caso}-${modo}-x${cpu}.txt`, analiza(x.traza)); } catch (e) { di("ANALIZA", e.message); malas++; } } else if (!mal) out.push({ cpu, modo, quieta: !!op.sinMovimiento, r: x.r, M: x.M });
    fs.writeFileSync(S + "/bruto.json", JSON.stringify(out)); if (!mal) return;
  }
  malas++;
};
if (corto) { await una(1, "quieto"); await una(1, "toques", { traza: true }); }
else {
  await una(1, "quieto"); await una(1, "toques");
  for (let i = 0; i < (caso === "c" ? 2 : 3); i++) for (const cpu of [4, 6]) { for (const modo of ["quieto", "toques"]) await una(cpu, modo); if (caso !== "c") await una(cpu, "quieto", { sinMovimiento: true }); }
  await una(4, "quieto", { traza: true }); await una(4, "toques", { traza: true }); if (caso !== "c") await una(6, "toques", { traza: true });
}
s.cierra(); di("FIN malas", malas); process.exit(malas ? 1 : 0);
