#!/usr/bin/env node
/**
 * Reparto de los e2e en la CI de beta (12/12/2026, objetivo <15 min sin quitar ni un test).
 *  · la unión de lo que abren DE VERDAD los trozos (`run-tests --list` con la matriz de ciJobs) es
 *    cada .spec.mjs del disco una sola vez: un spec fuera es un verde a medias;
 *  · un spec nuevo, sin peso en la tabla, cae igual en un trozo;
 *  · el build con las cachés de scripts/beta-memo-hook.mjs da las mismas huellas que sin ellas.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ciJobs, planFromFiles, E2E_SHARDS } from "../scripts/relevant-tests.mjs";
import { trozoE2E, trozoPerf, esPerf, PESOS_PERF, E2E_PERF_SHARDS } from "../scripts/e2e-shards.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const node = (args, env = {}) => {
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 2e7 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim().split(/\r?\n/).pop();
};
const disco = fs.readdirSync(path.join(root, "e2e"), { recursive: true })
  .filter((p) => p.endsWith(".spec.mjs")).map((p) => "e2e/" + p.replaceAll("\\", "/")).sort();
console.log("ci-reparto-e2e");

const jobs = ciJobs(planFromFiles([".github/workflows/beta.yml"]), disco.length).e2e;
const trozos = jobs.map((j) => JSON.parse(node(["scripts/run-tests.mjs", "--part", j.part, ...(j.shard ? ["--shard", j.shard] : []), "--list"])).e2e);
assert.ok(disco.length > 300 && trozos.every((x) => x.length), "ningún trozo vacío con la suite entera");
assert.deepEqual(trozos.flat().sort(), disco, "cada spec, en un trozo y solo en uno");
jobs.forEach((j, i) => assert.ok(trozos[i].every((p) => esPerf(p) === (j.part === "e2e-perf")), "rendimiento, solo en los trozos de un worker"));
assert.deepEqual(Object.keys(PESOS_PERF).sort(), disco.filter(esPerf), "PESOS_PERF al día");
assert.ok(trozos.some((t, i) => jobs[i].part === "e2e-perf" && t.includes("e2e/plan-velo-fundido.spec.mjs")),
  "los fotogramas de Plan se miden en el grupo de un worker");
assert.ok(trozos.some((t, i) => jobs[i].part === "e2e-perf" && t.includes("e2e/recibos-ver-menos-sube.spec.mjs")),
  "la velocidad de Ver menos se mide en el grupo de un worker");
for (const spec of ["recibos-suave", "recibos-despliegue-personas"]) {
  assert.ok(trozos.some((t, i) => jobs[i].part === "e2e-perf" && t.includes("e2e/" + spec + ".spec.mjs")),
    spec + " mide el movimiento a CPU ×6 en el grupo de un worker");
}
// El mismo caso debe aislarse en los dos sistemas, incluso si se pasa la ruta completa.
for (const p of disco) {
  assert.equal(esPerf("pruebas\\" + p.replaceAll("/", "\\")), esPerf(p), p);
  assert.equal(esPerf("/pruebas/" + p), esPerf(p), p);
  assert.equal(esPerf(p + ".old"), false, p);
}
// Si los demás ficheros caben en la segunda máquina, mover medidas de
// fotogramas no debe añadir ni un fichero a la más cargada.
const cargas = trozos.filter((_, i) => jobs[i].part === "e2e-perf")
  .map((grupo) => grupo.reduce((total, p) => total + PESOS_PERF[p], 0));
const mayor = Math.max(...Object.values(PESOS_PERF));
if (cargas.length === 2 && cargas[0] + cargas[1] <= 2 * mayor) {
  assert.equal(Math.max(...cargas), mayor, "el fichero más largo debe ir solo");
}
console.log("  ✓ " + jobs.length + " trozos = " + disco.length + " specs, sin huecos ni repetidos");

const union = (f, n, l) => Array.from({ length: n }, (_, i) => f(l, (i + 1) + "/" + n)).flat().sort();
const conNuevo = [...disco.filter((p) => !esPerf(p)), "e2e/zz-recien-creado.spec.mjs"];
assert.deepEqual(union(trozoE2E, E2E_SHARDS, conNuevo), conNuevo.slice().sort());
assert.deepEqual(union(trozoPerf, E2E_PERF_SHARDS, disco.filter(esPerf)), disco.filter(esPerf));
console.log("  ✓ un spec sin peso no se queda fuera");

// Muestra repartida del registro: recalcularlo entero sin cachés son los ~130 s que se ahorra el build.
const huellas = (memo) => node(["--input-type=module", "-e", `
  import { register } from "node:module"; import fs from "node:fs";
  if (${memo}) register("./scripts/beta-memo-hook.mjs", "file://" + ${JSON.stringify((root.startsWith("/") ? "" : "/") + encodeURI(root.replaceAll("\\", "/")) + "/")});
  const { betaRevision } = await import("./scripts/beta-revisions.mjs");
  const ids = Object.keys(JSON.parse(fs.readFileSync("scripts/beta-sources.json", "utf8"))).sort();
  const paso = Math.ceil(ids.length / 8), out = {};
  for (let i = 0; i < ids.length; i += paso) {
    try { out[ids[i]] = betaRevision(ids[i], undefined, ["web"]); } catch (e) { out[ids[i]] = e.code || e.message; }
  }
  console.log(JSON.stringify(out));`]);
const con = huellas(true);
assert.ok(Object.keys(JSON.parse(con)).length >= 4);
assert.equal(con, huellas(false), "las cachés del build cambian una huella de beta");
const build = fs.readFileSync(path.join(root, "scripts/build-app.mjs"), "utf8");
assert.ok(build.indexOf('register("./beta-memo-hook.mjs"') > 0 && build.indexOf('register("./beta-memo-hook.mjs"') < build.indexOf('import("./beta-revisions.mjs")'), "build-app registra las cachés antes de importar");
console.log("  ✓ mismas huellas con y sin las cachés del build");
