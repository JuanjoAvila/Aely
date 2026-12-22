// Paquete fijo (Node) + asociadas + peso, con public/ ya construido.
import fs from "node:fs"; import { spawnSync } from "node:child_process";
import { PAQUETE_FIJO } from "../../scripts/beta-rapida.mjs"; import { asociadas } from "./asociadas.mjs";
const out = process.argv[2]; const steps = [...new Set([...PAQUETE_FIJO.node, ...asociadas])];
fs.writeFileSync("plan-nube.json", JSON.stringify({ reason: "nube", build: false, deno: false, playwright: false, e2e: [], steps }));
const r = spawnSync("node", ["scripts/run-tests.mjs", "--plan", "plan-nube.json", "--part", "unit"], { encoding: "utf8", maxBuffer: 1 << 28 });
const t = (r.stdout || "") + (r.stderr || ""); fs.writeFileSync(out + "/salida-node.txt", t); console.log(t.slice(-6000));
console.log("PASOS PEDIDOS", steps.length, "EXIT", r.status); fs.writeFileSync(out + "/node.txt", steps.length + " pasos, EXIT " + r.status + "\n");
process.exit(r.status ?? 1);
