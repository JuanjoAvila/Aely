import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const sal = path.resolve(process.argv[2]); let mal = 0, out = "";
if (spawnSync("npm", ["run", "build"], { stdio: "inherit" }).status) mal = 1; if (spawnSync("npm", ["run", "test:syntax"], { stdio: "inherit" }).status) { mal = 1; console.log("EXIT syntax 1"); } else console.log("EXIT syntax 0");
const T = ["persist-commit", "dinero-240-clientes", "saldos-240", "saldo-por-banco", "saldos-sin-leer", "saldos-cierres-por-clave", "valor-con-marca", "efectivo", "efectivo-cierre", "recibo-invariante", "recibos-240-saldo", "recibos-238-fijos-dobles", "aislamiento-dos-usuarios", "fin04-plan-three-way", "goals-three-way", "goals-review-remates", "goals-review2-remates", "goals-review3-reserve-conflict", "security", "dinero-317-h5", "cuotas-deudas", "debts", "debt-payment-state", "deuda-globo", "deuda-ultima-cuota", "deuda-ultima-cuota-sin-cargo", "deuda-ultima-marca", "deudas-metas-edicion", "deudas-plazo-cuota", "deudas-fin-mes", "plazos-deuda", "financing", "motor-debt", "dia-cobro-real", "din05-dia-31", "fin27-balance-reanchor", "fin27-book-charge-month", "fixed-day-reconcile", "fixed-ispaidin", "hist-pagos-mensuales", "mis-bancos-saldo", "h2-account-phases", "h2-account-identity", "rol-cuenta-inversion", "move-account", "tr-open-banking", "reconcile-bank", "ob-quitar-cuenta", "cuenta-parte-mia", "traspaso-abona-destino", "traspasos-tedeben-230", "recibo-domiciliado-sin-acreditar", "recibos-237-dinero", "fx-multi"];
const res = [];
for (const t of T) { const r = spawnSync("node", ["tests/" + t + ".test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28 });
  res.push("EXIT " + t + " " + r.status); if (r.status !== 0) mal = 1; out += "\n── " + t + " ──\n" + r.stdout + r.stderr; }
fs.mkdirSync(sal, { recursive: true }); fs.writeFileSync(sal + "/unit.txt", out); fs.writeFileSync(sal + "/trozos.txt", res.join("\n") + "\n");
console.log(res.join("\n")); process.exit(mal);
