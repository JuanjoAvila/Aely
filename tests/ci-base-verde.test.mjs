#!/usr/bin/env node
/**
 * EL RECORTE DE BETA COMPARA CON EL ÚLTIMO RUN VERDE, NO CON EL PUSH ANTERIOR.
 *
 * 13/12/2026: el push 0fdbc4447 salió rojo en e2e (run 49108004142) y el siguiente, que solo tocaba
 * un doble de supabase, se comparó con él: plan sin e2e, verde en 3 min (run 49109899805) y beta
 * publicada con el rojo tapado. Desde el 22/12/2026 el push va por la vía rápida (beta-rapida.mjs) y
 * lo que arrastra son las listas de `pruebas-beta/`; sin un verde con el que comparar, no publica. Aquí se lanza el script de verdad (`--ci`) en un repo git de usar y
 * tirar, contra una API de Actions simulada.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFile, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PAQUETE_FIJO } from "../scripts/beta-rapida.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ci-base-verde-"));
const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "commit.gpgsign=false",
  "-c", "core.autocrlf=false", ...a], { cwd: tmp, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
function commit(file, lista) {
  fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true });
  fs.appendFileSync(path.join(tmp, file), "x\n");
  if (lista) fs.writeFileSync(path.join(tmp, "pruebas-beta/1.0.0.json"), JSON.stringify(lista));
  git("add", "-A"); git("commit", "-qm", file);
  return git("rev-parse", "HEAD");
}

let respuesta = null; // { status, runs } de la próxima llamada
let llamadas = [];
const api = http.createServer((req, res) => {
  llamadas.push({ url: req.url, auth: req.headers.authorization });
  res.writeHead(respuesta.status, { "content-type": "application/json" });
  res.end(JSON.stringify(respuesta.status === 200 ? { workflow_runs: respuesta.runs } : { message: "no" }));
});

const run = (id, head_sha, conclusion, head_branch = "beta") => ({ id, head_sha, conclusion, head_branch, status: "completed" });

function plan({ before, sha, runs, status = 200, event = "push", url }) {
  respuesta = { status, runs };
  llamadas = [];
  const env = { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_EVENT_BEFORE: before, GITHUB_SHA: sha,
    MC_CI_ESPERA_MS: "1", GITHUB_REPOSITORY: "o/r", GITHUB_API_URL: url || "http://127.0.0.1:" + api.address().port, GH_TOKEN: "tok" };
  delete env.GITHUB_OUTPUT; delete env.GITHUB_STEP_SUMMARY;
  return new Promise((ok, mal) => execFile(process.execPath, ["scripts/relevant-tests.mjs", "--ci"], { cwd: tmp, env, encoding: "utf8" },
    (e, out, err) => e && !/::error::/.test(out) ? mal(new Error(err || e.message))
      : e ? ok({ out, codigo: e.code, plan: null }) : ok({ out, plan: JSON.parse(fs.readFileSync(path.join(tmp, "relevant-plan.json"), "utf8")) })));
}

async function t(name, fn) {
  try { await fn(); console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name); throw e; }
}

console.log("ci-base-verde");
try {
  await new Promise((ok) => api.listen(0, "127.0.0.1", ok));
  git("init", "-q");
  fs.mkdirSync(path.join(tmp, "scripts"));
  fs.mkdirSync(path.join(tmp, "e2e"));
  fs.mkdirSync(path.join(tmp, "pruebas-beta"));
  fs.writeFileSync(path.join(tmp, "VERSION"), "1.0.0\n");
  for (const f of [...PAQUETE_FIJO.e2e, "e2e/pantalla.spec.mjs"]) fs.writeFileSync(path.join(tmp, f), "//\n");
  fs.writeFileSync(path.join(tmp, "scripts/run-tests.mjs"), "console.log(JSON.stringify({ steps: " + JSON.stringify(PAQUETE_FIJO.node) + " }));\n");
  for (const f of ["relevant-tests.mjs", "beta-rapida.mjs", "unit-shards.mjs", "e2e-shards.mjs", "pesos-e2e.mjs", "e2e-pesos.json", "unit-pesos.json"]) fs.copyFileSync(path.join(root, "scripts", f), path.join(tmp, "scripts", f));
  fs.writeFileSync(path.join(tmp, ".gitignore"), "relevant-plan.json\n");

  // V (verde) → A (pantalla, rojo en e2e) → B (solo documentación). L es una rama suelta.
  const lista = (...e2e) => ({ que: "x", e2e, node: [] });
  const conFijo = (...e2e) => [...PAQUETE_FIJO.e2e, ...e2e].sort();
  const V0 = commit("docs/cero.md");
  const V = commit("docs/uno.md");
  const A = commit("src/pantalla.js", lista("pantalla"));
  const B = commit("docs/dos.md");
  git("checkout", "-q", "--detach", V0);
  const L = commit("docs/lado.md");
  git("checkout", "-q", "--detach", B);

  await t("rojo en A y push B pequeño: el plan sigue pidiendo los e2e de A", async () => {
    const r = await plan({ before: A, sha: B, runs: [run(2, A, "failure"), run(1, V, "success")] });
    assert.deepEqual(r.plan.e2e, conFijo("e2e/pantalla.spec.mjs"));
    assert.match(r.out, /plan-completo=no/);
    assert.match(r.out, new RegExp("base: " + V.slice(0, 9) + ".*run 1"), "dice qué base usó y por qué");
    assert.equal(llamadas[0].auth, "Bearer tok");
    assert.match(llamadas[0].url, /^\/repos\/o\/r\/actions\/workflows\/beta\.yml\/runs\?/);
  });

  await t("si el push anterior ya salió verde, lo suyo no se repite", async () => {
    const r = await plan({ before: A, sha: B, runs: [run(2, A, "success"), run(1, V, "success")] });
    assert.deepEqual(r.plan.e2e, conFijo("e2e/pantalla.spec.mjs"), "la lista de la versión actual va siempre");
  });

  await t("un verde que no es ancestro, cancelado o de otra rama no sirve de base: vale el anterior que sí", async () => {
    const r = await plan({ before: A, sha: B, runs: [run(5, L, "success"), run(4, A, "cancelled"), run(3, A, "success", "otra"), run(1, V, "success")] });
    assert.match(r.out, new RegExp("base: " + V.slice(0, 9)));
    assert.deepEqual(r.plan.e2e, conFijo("e2e/pantalla.spec.mjs"));
  });

  for (const [nombre, o] of [
    ["sin permiso (403)", { status: 403 }],
    ["API rota (500)", { status: 500 }],
    ["API caída", { url: "http://127.0.0.1:1" }],
    ["ningún run verde", { runs: [run(2, A, "failure")] }],
    ["ningún verde ancestro", { runs: [run(5, L, "success")] }],
    ["commit verde ausente del clon", { runs: [run(5, "1".repeat(40), "success"), run(1, V, "success")] }],
    ["respuesta sin runs", { runs: undefined }],
  ]) {
    await t(nombre + " → rojo y sin publicar, nunca el push anterior", async () => {
      const r = await plan({ before: A, sha: B, ...o });
      assert.equal(r.codigo, 1);
      assert.match(r.out, /::error::sin base verde/);
      assert.doesNotMatch(r.out, /plan-completo/);
    });
  }

  await t("a mano (workflow_dispatch) → suite entera sin preguntar a la API", async () => {
    const r = await plan({ before: "", sha: B, runs: [run(1, A, "success")], event: "workflow_dispatch" });
    assert.equal(r.plan.e2e, "all");
    assert.match(r.out, /plan-completo=si/);
    assert.equal(llamadas.length, 0);
  });

  await t("beta.yml: el job plan lleva el token y solo permisos de lectura", () => {
    const y = fs.readFileSync(path.join(root, ".github/workflows/beta.yml"), "utf8").replace(/\r/g, "");
    const job = y.slice(y.indexOf("\n  plan:\n"), y.indexOf('- name: "Plan: suite entera"'));
    assert.match(job, /\n    permissions:\n      contents: read[^\n]*\n      actions: read[^\n]*\n    \S/);
    assert.match(job, /GH_TOKEN: \$\{\{ github\.token \}\}/);
  });
} finally {
  api.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
