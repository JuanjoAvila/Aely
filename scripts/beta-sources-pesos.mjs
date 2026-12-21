/* Mide lo que tarda cada test de tests/beta-sources.test.mjs y reescribe scripts/beta-sources-pesos.json,
   la tabla con la que se reparte ese fichero entre los trozos de la CI (crearRepartoBetaSources en
   scripts/unit-shards.mjs). Lanza los BETA_SOURCES_SHARDS trozos a la vez, como la CI.
   Uso: node scripts/beta-sources-pesos.mjs            (mide y escribe; ~15 min con 16 núcleos)
        node scripts/beta-sources-pesos.mjs a.log b.log (solo lee logs ya hechos con BETA_SOURCES_TIMING=1) */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BETA_SOURCES_SHARDS } from "./relevant-tests.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const salida = path.join(root, "scripts", "beta-sources-pesos.json");

function correTrozo(i, n) {
  return new Promise((ok, mal) => {
    let log = "";
    const p = spawn(process.execPath, ["tests/beta-sources.test.mjs"], { cwd: root, env: { ...process.env, BETA_SOURCES_TIMING: "1", BETA_SOURCES_SHARD: i + "/" + n } });
    p.stdout.on("data", (d) => { log += d; });
    p.stderr.on("data", (d) => { log += d; });
    p.on("close", (code) => (code === 0 ? ok(log) : mal(new Error("trozo " + i + "/" + n + " salió con " + code + "\n" + log.slice(-2000)))));
  });
}

const args = process.argv.slice(2);
const logs = args.length
  ? args.map((f) => fs.readFileSync(f, "utf8"))
  : await Promise.all(Array.from({ length: BETA_SOURCES_SHARDS }, (_, k) => correTrozo(k + 1, BETA_SOURCES_SHARDS)));

// Los inventarios de mutantes (`everyShard`) corren en TODOS los trozos: no se reparten, así que no
// van a la tabla (si fueran, cargarían de mentira el trozo al que el reparto los asignase).
const vistos = new Map();
for (const log of logs) {
  for (const linea of log.split(/\r?\n/)) {
    const m = /^ {2}✓ (.*) \[(\d+) ms\]$/.exec(linea);
    if (!m) continue;
    const v = vistos.get(m[1]) || { ms: 0, veces: 0 };
    v.ms = +m[2]; v.veces++;
    vistos.set(m[1], v);
  }
}
const pesos = Object.fromEntries([...vistos].filter(([, v]) => v.veces === 1).sort((a, b) => b[1].ms - a[1].ms).map(([k, v]) => [k, v.ms]));
if (Object.keys(pesos).length < 50) { console.error("Solo " + Object.keys(pesos).length + " tests con tiempo: ¿faltó BETA_SOURCES_TIMING=1?"); process.exit(1); }
fs.writeFileSync(salida, JSON.stringify(pesos, null, 1) + "\n");
console.log("✅ " + path.relative(root, salida) + ": " + Object.keys(pesos).length + " tests, " + Math.round(Object.values(pesos).reduce((a, b) => a + b, 0) / 1000) + " s en total");
