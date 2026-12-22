import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const sal = path.resolve(process.argv[2]); let mal = 0, out = "";
spawnSync("npm", ["run", "build"], { stdio: "inherit" });
const T = ["fin10-absorption-scope","persist-commit","bank-download-incomplete","compras-identicas-ids","fin15-pendiente-contabilizada","goals-review-remates","goals-review2-remates","goals-review3-reserve-conflict","goals-three-way","asistente-ordenes","recibos-manual-pausa","subida-ob","tr-emparejado-automatico","tr-emparejado-nogo2","fin04-commit","fin04-first-pull","fin04-plan-three-way","invitada-ack-du","metas-pull-transport","security","deudas-metas-edicion","dinero-317"];
const res = [];
for (const t of T) { const r = spawnSync("node", ["tests/" + t + ".test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28 });
  res.push("EXIT " + t + " " + r.status); if (r.status !== 0) mal = 1; out += "\n── " + t + " ──\n" + r.stdout + r.stderr; }
fs.mkdirSync(sal, { recursive: true }); fs.writeFileSync(sal + "/unit.txt", out); fs.writeFileSync(sal + "/trozos.txt", res.join("\n") + "\n");
console.log(res.join("\n")); process.exit(mal);
