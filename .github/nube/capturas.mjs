/* No son capturas: los pasos de Node del plan rápido de la 4.26.319, más las pruebas de documentación, mapa y peso. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { PAQUETE_FIJO } from "../../scripts/beta-rapida.mjs";
const lista = JSON.parse(fs.readFileSync("pruebas-beta/" + fs.readFileSync("VERSION", "utf8").trim() + ".json", "utf8"));
const steps = [...new Set([...PAQUETE_FIJO.node, ...lista.node, "i18n-keys", "i18n-bundle", "security", "widget-inicio-paridad", "brokers-sin-fichero", "despensa", "docs-frescura", "relevant-tests", "beta-rapida", "presupuesto-rendimiento"])];
fs.writeFileSync("relevant-plan.json", JSON.stringify({ reason: "pasos de Node", build: false, deno: false, playwright: false, e2e: "none", steps }));
const hay = JSON.parse(spawnSync("node", ["scripts/run-tests.mjs", "--list"], { encoding: "utf8" }).stdout.trim().split("\n").pop()).steps;
const faltan = steps.filter((s) => !hay.includes(s));
const r = spawnSync("node", ["scripts/run-tests.mjs", "--plan", "relevant-plan.json", "--part", "unit"], { encoding: "utf8", maxBuffer: 1 << 28 });
const sal = r.stdout + r.stderr; fs.writeFileSync((process.argv[2] || "test-results") + "/node.txt", sal); console.log(sal.slice(-6000));
console.log("PASOS", steps.length, "NO EXISTEN", faltan.join(",") || "ninguno", "FALLAN", [...sal.matchAll(/^FAILED: (.+)$/gm)].map((m) => m[1]).join(",") || "ninguno", "EXIT", r.status);
process.exit(r.status || (faltan.length ? 3 : 0));
