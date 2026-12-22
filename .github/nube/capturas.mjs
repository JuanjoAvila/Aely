import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const sal = path.resolve(process.argv[2]); let mal = 0, out = "";
if (spawnSync("npm", ["run", "build"], { stdio: "inherit" }).status) mal = 1; if (spawnSync("npm", ["run", "test:syntax"], { stdio: "inherit" }).status) { mal = 1; console.log("EXIT syntax 1"); } else console.log("EXIT syntax 0");
const T = ["persist-commit", "dinero-240-clientes", "saldos-240", "saldo-por-banco", "saldos-sin-leer", "saldos-cierres-por-clave", "valor-con-marca", "efectivo", "efectivo-cierre", "recibo-invariante", "recibos-240-saldo", "recibos-238-fijos-dobles", "aislamiento-dos-usuarios", "fin04-plan-three-way", "goals-three-way", "goals-review-remates", "goals-review2-remates", "goals-review3-reserve-conflict", "security", "dinero-317", "appstate-listener-cleanup", "bank-download-incomplete", "compras-identicas-ids", "fin10-absorption-scope", "fin15-pendiente-contabilizada", "plan-reparto", "plan-reparto-ahorromes", "plan-cifras-255", "plan-charges", "plazos-deuda", "deuda-ultima-cuota", "deuda-ultima-cuota-sin-cargo", "ciclo-ingreso-recurrente", "ciclo-tope-ingresos", "ciclo-varios-sueldos", "cobros-parciales", "gastado-paridad", "ahorro-bolsas", "inicio-v42", "inicio-deuda-futura", "inicio-mes-futuro", "tr-emparejado-automatico", "recompensas-tr", "invest-category", "metas-pull-transport", "metas-migracion", "recibos-vispera-cambio-de-mes"];
const res = [];
for (const t of T) { const r = spawnSync("node", ["tests/" + t + ".test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28 });
  res.push("EXIT " + t + " " + r.status); if (r.status !== 0) mal = 1; out += "\n── " + t + " ──\n" + r.stdout + r.stderr; }
fs.mkdirSync(sal, { recursive: true }); fs.writeFileSync(sal + "/unit.txt", out); fs.writeFileSync(sal + "/trozos.txt", res.join("\n") + "\n");
console.log(res.join("\n")); process.exit(mal);
