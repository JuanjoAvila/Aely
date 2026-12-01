#!/usr/bin/env node
/**
 * CI rápida (1/12/2026): unitarios en trozos y promote/deploy que no repiten una suite ya verde.
 * Lo que vigila:
 *  · la unión de los trozos de `--part unit --shard i/N` es EXACTAMENTE `--part unit` (mismos
 *    pasos, ninguno dos veces, el bloque Deno en uno solo) — un test fuera de todos los trozos es
 *    un verde a medias;
 *  · suite-verificada solo dice «verificada» con todos los jobs en verde, matrices completas y
 *    plan completo, y del mismo árbol;
 *  · las matrices escritas a mano en promote-beta.yml casan con las constantes.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { repartoUnit, trozoUnit, UNIT_SHARDS, PESOS } from "../scripts/unit-shards.mjs";
import { ciJobs, planFromFiles, planCompleto, E2E_SHARDS, BETA_SOURCES_SHARDS } from "../scripts/relevant-tests.mjs";
import { matrizCompleta, veredictoJobs, planLogCompleto, buscarVerificada, veredictoPromote, shaDelLog } from "../scripts/suite-verificada.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("  ✓ " + name); };
const ta = async (name, fn) => { await fn(); n++; console.log("  ✓ " + name); };

function lista(args) {
  const r = spawnSync(process.execPath, ["scripts/run-tests.mjs", ...args, "--list"], { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 0, "run-tests --list falló: " + r.stderr);
  const line = r.stdout.trim().split(/\r?\n/).pop();
  return JSON.parse(line);
}

console.log("ci-rapida");

t("la unión de los trozos de unit es la suite de unit entera, sin repetidos", () => {
  for (const planArgs of [[], ["--plan", "ci-rapida-plan.tmp.json"]]) {
    if (planArgs.length) fs.writeFileSync(path.join(root, "ci-rapida-plan.tmp.json"),
      JSON.stringify({ build: true, deno: false, playwright: false, e2e: "none", steps: "all", reason: "test" }));
    try {
      const entera = lista([...planArgs, "--part", "unit"]);
      assert.ok(entera.steps.length > 100, "la suite de unit tiene que traer los tests de verdad");
      assert.ok(!entera.steps.includes("beta-sources"), "beta-sources va en su propio job");
      for (const N of [UNIT_SHARDS, 2, 5]) {
        const trozos = Array.from({ length: N }, (_, i) => lista([...planArgs, "--part", "unit", "--shard", (i + 1) + "/" + N]));
        const union = trozos.flatMap((x) => x.steps);
        assert.equal(union.length, new Set(union).size, "un paso en dos trozos (N=" + N + ")");
        assert.deepEqual([...union].sort(), [...entera.steps].sort(), "la unión no es la suite (N=" + N + ")");
        assert.equal(trozos.filter((x) => x.deno).length, entera.deno ? 1 : 0, "Deno en exactamente un trozo (N=" + N + ")");
        assert.ok(trozos.every((x) => x.steps.length > 0), "un trozo vacío (N=" + N + ")");
      }
    } finally {
      fs.rmSync(path.join(root, "ci-rapida-plan.tmp.json"), { force: true });
    }
  }
});

t("--shard con unit ya no se rechaza; con e2e-perf sí", () => {
  const r = spawnSync(process.execPath, ["scripts/run-tests.mjs", "--part", "e2e-perf", "--shard", "1/2", "--list"], { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 2);
});

t("el reparto es determinista, equilibrado y respeta el orden dentro del trozo", () => {
  const names = ["a", "listo-actor", "b", "pull-historico-entero", "c", "sync-memoria", "i18n-bundle", "d"];
  const r1 = repartoUnit(names, 3), r2 = repartoUnit(names, 3);
  assert.deepEqual(r1, r2);
  for (const tr of r1) assert.deepEqual(tr, names.filter((x) => tr.includes(x)), "orden original");
  const carga = r1.map((tr) => tr.reduce((s, x) => s + (PESOS[x] ?? 1), 0));
  assert.ok(Math.max(...carga) <= 300, "reparto desequilibrado: " + carga); // óptimo aquí: 295 (157+138)
  assert.throws(() => repartoUnit(["a", "a"], 2), /repetido/);
  assert.throws(() => trozoUnit(["a"], "3/2"), /inválido/);
  assert.deepEqual(trozoUnit(["a", "b"], ""), ["a", "b"]);
});

t("plan completo: la CI saca UNIT_SHARDS trozos de unit y lo dice en el log", () => {
  const todo = ciJobs(planFromFiles([".github/workflows/beta.yml"]), 212);
  assert.deepEqual(todo.unitShards, Array.from({ length: UNIT_SHARDS }, (_, i) => (i + 1) + "/" + UNIT_SHARDS));
  assert.equal(planCompleto(planFromFiles([".github/workflows/beta.yml"])), true);
  assert.equal(planCompleto(planFromFiles(["docs/TESTING.md"])), false);
  assert.equal(planCompleto({ build: true, deno: true, playwright: true, e2e: ["e2e/a.spec.mjs"], steps: "all" }), false);
  assert.deepEqual(ciJobs({ build: true, deno: false, playwright: false, e2e: "none", steps: ["beta-sources"] }, 212).unitShards, []);
});

const job = (name, conclusion = "success", id = 1) => ({ name, conclusion, id });
const completo = () => [
  job("plan", "success", 7), job("beta"), job("tests"), job("e2e-perf"),
  ...Array.from({ length: UNIT_SHARDS }, (_, i) => job(`unit (${i + 1}/${UNIT_SHARDS})`)),
  ...Array.from({ length: BETA_SOURCES_SHARDS }, (_, i) => job(`beta-sources (${i + 1}/${BETA_SOURCES_SHARDS})`)),
  ...Array.from({ length: E2E_SHARDS }, (_, i) => job(`e2e ${i + 1}/${E2E_SHARDS}`)),
];

t("veredicto de jobs: todo verde y matrices completas, o no vale", () => {
  assert.equal(veredictoJobs(completo()).ok, true);
  assert.equal(veredictoJobs([]).ok, false);
  const rojo = completo(); rojo[5].conclusion = "failure";
  assert.equal(veredictoJobs(rojo).ok, false);
  const saltado = completo(); saltado[2].conclusion = "skipped";
  assert.equal(veredictoJobs(saltado).ok, false, "un skipped no es verde");
  assert.equal(veredictoJobs(completo().filter((j) => j.name !== "e2e 3/" + E2E_SHARDS)).ok, false, "hueco en e2e");
  assert.equal(veredictoJobs(completo().filter((j) => !j.name.startsWith("beta-sources (2/"))).ok, false, "hueco en beta-sources");
  assert.equal(veredictoJobs(completo().filter((j) => !j.name.startsWith("unit (1/"))).ok, false, "hueco en unit");
  assert.equal(veredictoJobs(completo().filter((j) => j.name !== "e2e-perf")).ok, false);
  assert.equal(matrizCompleta(["e2e 1/2", "e2e 2/2", "e2e-perf"], "e2e"), true);
  assert.equal(matrizCompleta(["e2e 1/2", "e2e 2/3"], "e2e"), false);
  assert.equal(matrizCompleta(["unit"], "unit"), false);
});

t("el log del plan: solo «plan-completo=si» al final de una línea", () => {
  assert.equal(planLogCompleto("2026-12-01T12:45:50.1Z plan-completo=si\n"), true);
  assert.equal(planLogCompleto("2026-12-01T12:45:50.1Z plan-completo=no\n"), false);
  assert.equal(planLogCompleto("  e2e: TODOS\n"), false, "runs viejos sin la marca no valen");
  const sha = "a".repeat(40);
  assert.equal(shaDelLog("2026-12-01T16:23:03Z beta-sha=" + sha + "\n"), sha);
  assert.equal(shaDelLog("echo \"beta-sha=$SHA\""), null);
});

await ta("buscarVerificada: mismo árbol + verde + plan completo; si no, se prueba", async () => {
  const runs = [
    { id: 1, status: "completed", conclusion: "success", head_branch: "beta", head_sha: "otro" },
    { id: 2, status: "completed", conclusion: "success", head_branch: "beta", head_sha: "x" },
  ];
  const treeDe = async (s) => (s === "x" ? "T" : "U");
  const ok = await buscarVerificada({ treeObjetivo: "T", runs, treeDe, jobsDe: async () => completo(), logDe: async () => "Z plan-completo=si" });
  assert.equal(ok.verificada, true);
  assert.equal(ok.run.id, 2);
  const parcial = await buscarVerificada({ treeObjetivo: "T", runs, treeDe, jobsDe: async () => completo(), logDe: async () => "Z plan-completo=no" });
  assert.equal(parcial.verificada, false);
  const otroArbol = await buscarVerificada({ treeObjetivo: "V", runs, treeDe, jobsDe: async () => completo(), logDe: async () => "plan-completo=si" });
  assert.equal(otroArbol.verificada, false);
  const otraRama = await buscarVerificada({ treeObjetivo: "T", runs: runs.map((r) => ({ ...r, head_branch: "main" })), treeDe,
    jobsDe: async () => completo(), logDe: async () => "plan-completo=si" });
  assert.equal(otraRama.verificada, false);
  const logRoto = await buscarVerificada({ treeObjetivo: "T", runs, treeDe, jobsDe: async () => completo(), logDe: async () => { throw new Error("403"); } });
  assert.equal(logRoto.verificada, false, "si no se puede leer el log, se prueba");
});

t("veredicto del promote: solo su workflow y con todos los trozos en verde", () => {
  const trozos = completo().filter((j) => !["plan", "beta", "tests"].includes(j.name)).concat(job("verificar"));
  const run = { path: ".github/workflows/promote-beta.yml" };
  assert.equal(veredictoPromote(run, trozos).ok, true);
  assert.equal(veredictoPromote({ path: ".github/workflows/beta.yml" }, trozos).ok, false);
  assert.equal(veredictoPromote(run, trozos.map((j) => j.name === "e2e-perf" ? { ...j, conclusion: "skipped" } : j)).ok, false);
});

t("promote-beta.yml: matrices = constantes, SHA fijado y sintaxis antes de empujar", () => {
  const y = fs.readFileSync(path.join(root, ".github/workflows/promote-beta.yml"), "utf8").replace(/\r\n/g, "\n");
  const lista = (N) => "[" + Array.from({ length: N }, (_, i) => '"' + (i + 1) + "/" + N + '"').join(", ") + "]";
  assert.ok(y.includes("shard: " + lista(UNIT_SHARDS)), "unit del promote ≠ UNIT_SHARDS");
  assert.ok(y.includes("shard: " + lista(BETA_SOURCES_SHARDS)), "beta-sources del promote ≠ BETA_SOURCES_SHARDS");
  for (let i = 1; i <= E2E_SHARDS; i++) assert.ok(y.includes('{ part: e2e, shard: "' + i + "/" + E2E_SHARDS + '" }'), "e2e " + i);
  assert.ok(!y.includes('shard: "' + (E2E_SHARDS + 1) + "/"), "e2e de más");
  assert.ok(y.includes("part: e2e-perf"));
  assert.ok(y.includes('git merge --no-ff -X theirs "$BETA_SHA"'), "se sube el SHA verificado, no origin/beta");
  const sintaxis = y.indexOf("npm run test:syntax"), push = y.indexOf("git push origin main");
  assert.ok(sintaxis > 0 && push > sintaxis, "la sintaxis del merge va antes del push");
  assert.equal(y.split("git push origin main").length, 2, "un solo push, después de la sintaxis");
  assert.ok(y.indexOf("No bajar el APK") > 0 && y.indexOf("wait-promote-deploy") > push, "APK antes, deploy después");
  assert.match(y, /needs\.unit\.result == 'success' && needs\.beta-sources\.result == 'success' && needs\.e2e\.result == 'success'/);
  const d = fs.readFileSync(path.join(root, ".github/workflows/deploy.yml"), "utf8");
  assert.ok(d.includes("suite-verificada.mjs") && d.includes("actions: read"), "el deploy mira si ya está verificada");
});

console.log("\n" + n + " ✓");
