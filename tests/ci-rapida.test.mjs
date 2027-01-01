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
import { repartoUnit, trozoUnit, UNIT_SHARDS, PESOS, procesosBetaSources, BETA_SOURCES_PROCESOS, crearRepartoBetaSources } from "../scripts/unit-shards.mjs";
import { ciJobs, planFromFiles, planCompleto, E2E_SHARDS, BETA_SOURCES_SHARDS } from "../scripts/relevant-tests.mjs";
import { trozoE2E, PESOS_E2E, PESO_E2E_DEFECTO, argsWorkersE2E, E2E_PARALELOS, MAX_SERIE_E2E, E2E_PERF_SHARDS } from "../scripts/e2e-shards.mjs";
import * as sv from "../scripts/suite-verificada.mjs";
const { matrizCompleta, veredictoJobs, planLogCompleto, buscarVerificada, veredictoPromote, shaDelLog,
  shaDePasos, descargarLog, PASO_PLAN_COMPLETO } = sv;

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

t("--shard exige un --part que se pueda trocear", () => {
  for (const args of [["--shard", "1/2"], ["--part", "e2e-perf", "--shard", "3/2"]]) {
    const r = spawnSync(process.execPath, ["scripts/run-tests.mjs", ...args, "--list"], { cwd: root, encoding: "utf8" });
    assert.equal(r.status, 2, args.join(" "));
  }
});

t("el reparto es determinista, equilibrado y respeta el orden dentro del trozo", () => {
  const names = ["a", "listo-actor", "b", "pull-historico-entero", "c", "sync-memoria", "i18n-bundle", "d"];
  const r1 = repartoUnit(names, 3), r2 = repartoUnit(names, 3);
  assert.deepEqual(r1, r2);
  for (const tr of r1) assert.deepEqual(tr, names.filter((x) => tr.includes(x)), "orden original");
  const carga = r1.map((tr) => tr.reduce((s, x) => s + (PESOS[x] ?? 1), 0));
  // Los pesos se miden solos (25/12/2026): el tope no es un número, es la garantía del reparto (4/3 de la media, o el paso más largo).
  const largo = Math.max(...names.map((x) => PESOS[x] ?? 1)), media = carga.reduce((a, b) => a + b, 0) / 3;
  assert.ok(Math.max(...carga) <= Math.max(largo, media * 4 / 3) + 1, "reparto desequilibrado: " + carga);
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
  job("plan", "success", 7), job("beta"), job("tests"),
  ...Array.from({ length: E2E_PERF_SHARDS }, (_, i) => job(`e2e-perf ${i + 1}/${E2E_PERF_SHARDS}`)),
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
  assert.equal(veredictoJobs(completo().filter((j) => j.name !== "e2e-perf 2/" + E2E_PERF_SHARDS)).ok, false, "hueco en rendimiento");
  assert.equal(veredictoJobs(completo().filter((j) => !j.name.startsWith("e2e-perf"))).ok, false, "sin rendimiento");
  assert.equal(veredictoJobs(completo().filter((j) => !j.name.startsWith("e2e-perf")).concat(job("e2e-perf"))).ok, true, "runs de antes del 12/12");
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
  assert.equal(veredictoPromote(run, trozos.map((j) => j.name === "e2e-perf 1/" + E2E_PERF_SHARDS ? { ...j, conclusion: "skipped" } : j)).ok, false);
});

// 405: el workflow literal de test tambien debe elegir los trozos del plan.
// La matriz generada por ciJobs no acredita por si sola lo que el YAML pide.
t("test.yml literal: cada selector aparece una vez y cubre el inventario", () => {
  const y = fs.readFileSync(path.join(root, ".github/workflows/test.yml"), "utf8").replace(/\r\n/g, "\n");
  const esperados = ciJobs(planFromFiles([".github/workflows/beta.yml"]), 212);
  const comprueba = texto => {
    const bs = texto.match(/shard: (\[[^\n]+\])/);
    assert.ok(bs, "sin matriz beta-sources");
    const beta = JSON.parse(bs[1]);
    assert.deepEqual(beta, Array.from({length:BETA_SOURCES_SHARDS},(_,i)=>(i+1)+"/"+BETA_SOURCES_SHARDS));
    const e = [...texto.matchAll(/\{ part: (e2e(?:-perf)?), shard: "(\d+\/\d+)" \}/g)].map(m=>({part:m[1],shard:m[2]}));
    const esperado = [...Array.from({length:E2E_SHARDS},(_,i)=>({part:"e2e",shard:(i+1)+"/"+E2E_SHARDS})),...Array.from({length:E2E_PERF_SHARDS},(_,i)=>({part:"e2e-perf",shard:(i+1)+"/"+E2E_PERF_SHARDS}))];
    assert.deepEqual(e,esperado,"faltante, repetido u ordinal antiguo de E2E");
    assert.equal((texto.match(/run: node scripts\/run-tests\.mjs --part unit\s*$/gm)||[]).length,1,"unit sin trocear una vez en test.yml");
    return {beta,e};
  };
  const {beta,e}=comprueba(y);
  const ultimo='{ part: e2e, shard: "'+E2E_SHARDS+'/'+E2E_SHARDS+'" }';
  assert.throws(()=>comprueba(y.replace(ultimo,"")),/faltante/);
  assert.throws(()=>comprueba(y.replace(ultimo,ultimo+"\n          - "+ultimo)),/faltante/);
  for(const part of ["e2e","e2e-perf"]){
    const todo=lista(["--part",part]).e2e;
    const union=e.filter(x=>x.part===part).flatMap(x=>lista(["--part",part,"--shard",x.shard]).e2e);
    assert.equal(union.length,new Set(union).size,"spec duplicada en "+part);
    assert.deepEqual([...union].sort(),[...todo].sort(),"hueco en "+part);
  }
  for(const shard of beta) assert.deepEqual(lista(["--part","beta-sources","--shard",shard]).steps,["beta-sources"]);
  if(esperados.unitShards.length) assert.ok(lista(["--part","unit"]).steps.length>100);
});

t("promote-beta.yml: matrices = constantes, SHA fijado y sintaxis antes de empujar", () => {
  const y = fs.readFileSync(path.join(root, ".github/workflows/promote-beta.yml"), "utf8").replace(/\r\n/g, "\n");
  const lista = (N) => "[" + Array.from({ length: N }, (_, i) => '"' + (i + 1) + "/" + N + '"').join(", ") + "]";
  assert.ok(y.includes("shard: " + lista(UNIT_SHARDS)), "unit del promote ≠ UNIT_SHARDS");
  assert.ok(y.includes("shard: " + lista(BETA_SOURCES_SHARDS)), "beta-sources del promote ≠ BETA_SOURCES_SHARDS");
  for (let i = 1; i <= E2E_SHARDS; i++) assert.ok(y.includes('{ part: e2e, shard: "' + i + "/" + E2E_SHARDS + '" }'), "e2e " + i);
  assert.ok(!y.includes('shard: "' + (E2E_SHARDS + 1) + "/"), "e2e de más");
  for (let i = 1; i <= E2E_PERF_SHARDS; i++) assert.ok(y.includes('{ part: e2e-perf, shard: "' + i + "/" + E2E_PERF_SHARDS + '" }'), "e2e-perf " + i);
  assert.ok(y.includes('git merge --no-ff -X theirs "$BETA_SHA"'), "se sube el SHA verificado, no origin/beta");
  const sintaxis = y.indexOf("npm run test:syntax"), push = y.indexOf("git push origin main");
  assert.ok(sintaxis > 0 && push > sintaxis, "la sintaxis del merge va antes del push");
  assert.equal(y.split("git push origin main").length, 2, "un solo push, después de la sintaxis");
  assert.ok(y.indexOf("No bajar el APK") > 0 && y.indexOf("wait-promote-deploy") > push, "APK antes, deploy después");
  assert.match(y, /needs\.unit\.result == 'success' && needs\.beta-sources\.result == 'success' && needs\.e2e\.result == 'success'/);
  const d = fs.readFileSync(path.join(root, ".github/workflows/deploy.yml"), "utf8");
  assert.ok(d.includes("suite-verificada.mjs") && d.includes("actions: read"), "el deploy mira si ya está verificada");
});

/* 4.26.274 (2/12/2026): la CI de beta (run 46762459854) dejó la suite ENTERA en verde sobre el mismo
   SHA, pero el promote y el deploy dijeron «el plan no era la suite entera» / «sin beta-sha»: la
   descarga del LOG del job falló en Actions y el `.catch(() => "")` lo convirtió en un «no» mudo.
   Ahora la prueba sale de los PASOS del job (misma llamada a la API de jobs que ya funcionaba) y el
   log solo queda de respaldo, con su error a la vista. */
await ta("suite-verificada: el plan completo y el beta-sha salen de los pasos, sin leer logs", async () => {
  const runs = [{ id: 2, status: "completed", conclusion: "success", head_branch: "beta", head_sha: "x" }];
  const treeDe = async () => "T";
  const conPaso = (conclusion) => completo().map((j) => j.name === "plan"
    ? { ...j, steps: [{ name: "Plan de tests", conclusion: "success" }, { name: PASO_PLAN_COMPLETO, conclusion }] } : j);
  const logCaido = async () => { throw new Error("HTTP 403"); };
  const ok = await buscarVerificada({ treeObjetivo: "T", runs, treeDe, jobsDe: async () => conPaso("success"), logDe: logCaido });
  assert.equal(ok.verificada, true, "paso «Plan: suite entera» en success = suite entera, aunque el log no se pueda leer");
  const recorte = await buscarVerificada({ treeObjetivo: "T", runs, treeDe, jobsDe: async () => conPaso("skipped"), logDe: async () => "plan-completo=si" });
  assert.equal(recorte.verificada, false, "paso saltado = recorte, diga lo que diga el log");
  const viejo = await buscarVerificada({ treeObjetivo: "T", runs, treeDe, jobsDe: async () => completo(), logDe: logCaido });
  assert.equal(viejo.verificada, false);
  assert.match(viejo.motivo, /HTTP 403/, "el fallo al leer el log se ve en el motivo, no se traga");
  const sha = "8".repeat(40);
  assert.equal(shaDePasos({ steps: [{ name: "Set up job" }, { name: "beta-sha " + sha, conclusion: "success" }] }), sha);
  assert.equal(shaDePasos({ steps: [{ name: "beta-sha " + sha, conclusion: "skipped" }] }), null);
  assert.equal(shaDePasos({ steps: [{ name: "beta-sha ${{ steps.sha.outputs.sha }}" }] }), null);
  assert.equal(shaDePasos({}), null);
});

await ta("descargarLog: sigue la redirección SIN mandar el token al almacén de logs", async () => {
  const llamadas = [];
  const fetchFalso = async (url, init = {}) => {
    llamadas.push({ url, auth: init.headers?.Authorization || init.headers?.authorization || "" });
    if (url.startsWith("https://api.github.com/")) {
      assert.equal(init.redirect, "manual");
      return new Response(null, { status: 302, headers: { location: "https://blob.example/log?sig=1" } });
    }
    return new Response("2026-12-01T22:42:16Z plan-completo=si\n", { status: 200 });
  };
  const texto = await descargarLog("JuanjoAvila/Aely", 143054334739, "tok", fetchFalso);
  assert.ok(planLogCompleto(texto));
  assert.equal(llamadas[0].auth, "Bearer tok");
  assert.equal(llamadas[1].auth, "", "el token no viaja al almacén");
  await assert.rejects(descargarLog("a/b", 1, "tok", async () => new Response("no", { status: 403 })), /403/);
});

t("uptime.yml entra en la vigilancia de workflows: cron fuera del minuto 0", () => {
  const y = fs.readFileSync(path.join(root, ".github/workflows/uptime.yml"), "utf8");
  assert.match(y, /cron:\s*"7,22,37,52 \* \* \* \*"/);
  assert.match(y, /workflow_dispatch:/);
  assert.match(y, /node scripts\/uptime\.mjs/);
  assert.match(y, /vars\.SUPABASE_PROJECT_REF/);
  assert.doesNotMatch(y, /eyJ[A-Za-z0-9_-]{10,}/);
});

// #565 (11/12/2026): el trozo 2 de beta-sources era el cuello de la CI (16 min) porque «uno de cada N» le dejaba
// PERSIST91 entero más su ración. Cada test tiene que caer en UN trozo y los trozos, salir parejos.
t("beta-sources se reparte por peso: cada test en un solo trozo y trozos parejos", () => {
  const pesos = JSON.parse(fs.readFileSync(path.join(root, "scripts/beta-sources-pesos.json"), "utf8"));
  const nombres = [...Object.keys(pesos).reverse(), "nuevo A", "nuevo B", "nuevo C"];
  const repartos = Array.from({ length: BETA_SOURCES_SHARDS }, () => crearRepartoBetaSources(pesos, BETA_SOURCES_SHARDS));
  const carga = new Array(BETA_SOURCES_SHARDS).fill(0);
  for (const x of nombres) {
    const vistos = repartos.map((f) => f(x));
    assert.ok(vistos.every((v) => v === vistos[0]), x + ": todos los trozos lo asignan al mismo");
    assert.ok(vistos[0] >= 0 && vistos[0] < BETA_SOURCES_SHARDS);
    carga[vistos[0]] += pesos[x] || 0;
  }
  const media = carga.reduce((a, b) => a + b, 0) / BETA_SOURCES_SHARDS;
  assert.ok(Math.max(...carga) <= media * 1.15, "trozos parejos: " + carga.map((c) => Math.round(c / 1000)).join(" ") + " s");
  const bs = fs.readFileSync(path.join(root, "tests/beta-sources.test.mjs"), "utf8");
  assert.ok(bs.includes("trozoDe(name)!==shardI"), "beta-sources usa el reparto por peso");
});

t("beta-sources entero va en varios procesos (OOM del deploy de la 4.26.274)", () => {
  assert.deepEqual(procesosBetaSources("", {}), Array.from({ length: BETA_SOURCES_PROCESOS }, (_, i) => (i + 1) + "/" + BETA_SOURCES_PROCESOS));
  assert.ok(BETA_SOURCES_PROCESOS >= 2);
  assert.deepEqual(procesosBetaSources("3/8", {}), ["3/8"], "un trozo explícito va tal cual");
  assert.deepEqual(procesosBetaSources("", { BETA_SOURCES_ONLY: "Inicio" }), [""], "con filtro, un solo proceso");
  const rt = fs.readFileSync(path.join(root, "scripts/run-tests.mjs"), "utf8");
  assert.ok(rt.includes("procesosBetaSources(shard, process.env)"), "run-tests usa el reparto en procesos");
});

t("e2e por peso: la unión de los trozos es la suite funcional entera y ningún trozo es el cuello (#535)", () => {
  const specs = fs.readdirSync(path.join(root, "e2e"), { recursive: true })
    .filter((p) => p.endsWith(".spec.mjs")).map((p) => "e2e/" + p.replaceAll("\\", "/"));
  for (const k of Object.keys(PESOS_E2E)) assert.ok(specs.includes(k), "PESOS_E2E nombra un spec que no existe: " + k);
  const peso = (x) => PESOS_E2E[x] ?? PESO_E2E_DEFECTO;
  for (const N of [E2E_SHARDS, 3]) {
    const trozos = Array.from({ length: N }, (_, i) => trozoE2E(specs, (i + 1) + "/" + N));
    const union = trozos.flat();
    assert.equal(union.length, new Set(union).size, "un spec en dos trozos (N=" + N + ")");
    assert.deepEqual([...union].sort(), [...specs].sort(), "la unión no es la suite (N=" + N + ")");
    const carga = trozos.map((tr) => tr.reduce((s, x) => s + peso(x), 0));
    // Con --shard de Playwright el peor trozo cargaba el doble que el mejor (2383 s frente a 1028).
    assert.ok(Math.max(...carga) <= Math.min(...carga) * 1.15, "reparto desequilibrado (N=" + N + "): " + carga);
  }
  assert.deepEqual(trozoE2E(["e2e/a.spec.mjs"], ""), ["e2e/a.spec.mjs"]);
  const rt = fs.readFileSync(path.join(root, "scripts/run-tests.mjs"), "utf8");
  assert.ok(rt.includes("trozoE2E(") && !rt.includes('"--shard=" + shard'), "run-tests reparte los e2e por peso, no con --shard de Playwright");
});

// CI de beta <15 min (3/12/2026): 4 workers en los e2e funcionales, los specs largos en modo parallel
// y la cuenta de jobs dentro de los 20 que Actions deja a la vez.
t("e2e: workers por variable, rendimiento fuera y ningún spec largo en serie", () => {
  assert.deepEqual(argsWorkersE2E({}), []);
  assert.deepEqual(argsWorkersE2E({ MC_E2E_WORKERS: "4" }), ["--workers=4"]);
  assert.throws(() => argsWorkersE2E({ MC_E2E_WORKERS: "0" }));
  assert.throws(() => argsWorkersE2E({ MC_E2E_WORKERS: "50%" }));
  const rt = fs.readFileSync(path.join(root, "scripts/run-tests.mjs"), "utf8");
  assert.ok(/\["playwright-e2e", trozoE2E\([^\n]*argsWorkersE2E\(process\.env\)\]/.test(rt), "los workers van solo al grupo funcional");
  assert.ok(/\["playwright-perf", trozoPerf\([^\n]*\["--workers=1"\]\]/.test(rt), "rendimiento sigue con un worker");
  const paralelo = (p) => /test\.describe\.configure\(\{\s*mode\s*:\s*["']parallel["']\s*\}\)/.test(fs.readFileSync(path.join(root, p), "utf8"));
  for (const p of E2E_PARALELOS) assert.ok(paralelo(p), p + " está en E2E_PARALELOS pero no en modo parallel");
  for (const [p, s] of Object.entries(PESOS_E2E))
    assert.ok(s <= MAX_SERIE_E2E || paralelo(p), p + " pesa " + s + " s y va entero a un worker: sería el suelo de su trozo");
  for (const wf of ["beta.yml", "test.yml", "promote-beta.yml"]) {
    const y = fs.readFileSync(path.join(root, ".github/workflows", wf), "utf8");
    assert.ok(/MC_E2E_WORKERS: "4"/.test(y), wf + " sin MC_E2E_WORKERS en los e2e");
  }
  const jobs = ciJobs({ steps: "all", e2e: "all" }, 300);
  const aLaVez = 1 + jobs.unitShards.length + jobs.bs.length + jobs.e2e.length; // beta ya no va a la vez: espera a tests
  assert.ok(aLaVez <= 20, "beta.yml pide " + aLaVez + " jobs a la vez y Actions deja 20: alguno esperaría en cola");
});
/* 4/12/2026: el run 47282708715 publicaba la beta (job `beta`) EN PARALELO a los tests: un rojo
   llegaba igual al móvil. Regla A1 «sin verde no se publica»: `beta` espera a `tests` y solo corre
   si ese veredicto único sale success (si los tests fallan, se cancelan o se omiten, no publica). */
t("beta.yml: el job que publica va DESPUÉS de los tests y solo con verde", () => {
  const y = fs.readFileSync(path.join(root, ".github/workflows/beta.yml"), "utf8").replace(/\r\n/g, "\n");
  const ini = y.indexOf("\n  beta:\n"), fin = y.indexOf("\n    steps:", ini);
  assert.ok(ini > 0 && fin > ini, "no encuentro el job beta");
  const cab = y.slice(ini, fin);
  assert.match(cab, /\n    needs: \[?tests\]?\n/, "beta tiene que esperar a tests (needs: tests)");
  assert.match(cab, /\n    if: [^\n]*needs\.tests\.result == 'success'/, "beta solo publica si tests es success");
  // c18f80262 (07/12, run 47760061864): con el plan recortado, beta-sources/e2e salen skipped y el success() implícito
  // saltaba `beta` con tests en verde. always() solo vale pegado al veredicto único, sin nada que lo pueda abrir.
  const ifs = cab.match(/\n    if: ([^\n]*)/)[1].trim();
  assert.ok(!/always\(\)/.test(ifs) || ifs === "always() && needs.tests.result == 'success'",
    "beta solo lleva always() junto a needs.tests.result == 'success' y nada más: si no, publicaría con los tests en rojo");
  assert.match(cab, /group: beta-publicar\n      cancel-in-progress: false/, "la cola de publicación se conserva");
  assert.match(cab, /timeout-minutes: 20/, "el timeout de publicar se conserva");
});
console.log("\n" + n + " ✓");
