#!/usr/bin/env node
/**
 * LA VÍA RÁPIDA DE BETA (22/12/2026). Dos cosas que no pueden fallar:
 *   1. Que un verde rápido cuente como la suite entera y una beta llegue a PROD con solo las asociadas.
 *      Se montan los jobs que dejaría un push con los nombres de beta.yml y se pasan por el mismo
 *      juez que usan el promote y el deploy (suite-verificada.mjs), capa por capa.
 *   2. Que algo se publique sin probar: lista ausente, con erratas, o dos push seguidos.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PAQUETE_FIJO, TOPE_TROZO_S, cambiaApp, leerLista, planRapido, trabajosRapidos } from "../scripts/beta-rapida.mjs";
import { PESOS_E2E, esPerf } from "../scripts/e2e-shards.mjs";
import { PESOS } from "../scripts/unit-shards.mjs";
import { ciJobs, planCompleto } from "../scripts/relevant-tests.mjs";
import { PASO_PLAN_COMPLETO, buscarVerificada } from "../scripts/suite-verificada.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const lee = (f) => fs.readFileSync(path.join(root, f), "utf8").replace(/\r/g, "");
let ok = 0;
async function t(name, fn) {
  try { await fn(); ok++; console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name); throw e; }
}

/* ── Un repo de usar y tirar con la misma forma que este ── */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "beta-rapida-"));
const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "commit.gpgsign=false",
  "-c", "core.autocrlf=false", ...a], { cwd: tmp, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
/** Escribe (o borra, con null) y hace commit. */
function commit(ficheros) {
  for (const [f, v] of Object.entries(ficheros)) {
    const p = path.join(tmp, f);
    if (v === null) { fs.rmSync(p); continue; }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, typeof v === "string" ? v : JSON.stringify(v));
  }
  git("add", "-A"); git("commit", "-qm", "c");
  return git("rev-parse", "HEAD");
}
const ir = (c) => git("checkout", "-q", "--detach", c);
const lista = (e2e = [], node = [], mas = {}) => ({ que: "x", e2e, node, ...mas });
const PASOS = [...PAQUETE_FIJO.node, "extra", "extra-2", "beta-sources"];
const plan = (base, mas = {}) => planRapido({ raiz: tmp, base, sha: git("rev-parse", "HEAD"), pasos: PASOS, ...mas });
const extras = (r) => r.plan.e2e.filter((s) => !PAQUETE_FIJO.e2e.includes(s)).map((s) => s.slice(4, -9))
  .concat(r.plan.steps.filter((s) => !PAQUETE_FIJO.node.includes(s)));

console.log("beta-rapida");
try {
  /* ── Lo que hay en el repo de verdad ── */
  const pasosReales = JSON.parse(execFileSync(process.execPath, ["scripts/run-tests.mjs", "--list"], { cwd: root, encoding: "utf8" }).trim().split(/\r?\n/).pop()).steps;

  await t("el paquete fijo existe entero, sin repetidos y cabe en los 10 minutos", () => {
    for (const s of PAQUETE_FIJO.e2e) assert.ok(fs.existsSync(path.join(root, s)), s);
    for (const p of PAQUETE_FIJO.node) assert.ok(pasosReales.includes(p), p);
    assert.equal(new Set([...PAQUETE_FIJO.e2e, ...PAQUETE_FIJO.node]).size, PAQUETE_FIJO.e2e.length + PAQUETE_FIJO.node.length);
    const { segundos } = trabajosRapidos({ deno: true, e2e: PAQUETE_FIJO.e2e, steps: PAQUETE_FIJO.node });
    assert.ok(segundos.e2e <= TOPE_TROZO_S.e2e && segundos.unit <= TOPE_TROZO_S.unit, JSON.stringify(segundos));
  });

  await t("el paquete fijo cubre lo que pidió: cuentas, abrir y cerrar, dos móviles, otra cuenta y sin red", () => {
    for (const s of ["persistencia", "savedat-arranque", "dos-moviles-convergen", "dos-moviles-relojes", "otra-cuenta", "inicio-offline", "smoke"])
      assert.ok(PAQUETE_FIJO.e2e.includes("e2e/" + s + ".spec.mjs"), s);
    for (const p of ["check-syntax", "dinero-240-clientes", "saldos-240", "recibos-237-dinero", "state-merge-3way", "aislamiento-dos-usuarios"])
      assert.ok(PAQUETE_FIJO.node.includes(p), p);
  });

  await t("toda lista de pruebas-beta/ se lee y se llama como una versión", () => {
    for (const f of fs.readdirSync(path.join(root, "pruebas-beta")).filter((x) => x.endsWith(".json"))) {
      assert.match(f, /^\d+\.\d+\.\d+\.json$/);
      leerLista(lee("pruebas-beta/" + f), f);
    }
  });

  /* ── La lista ── */
  git("init", "-q");
  for (const s of [...PAQUETE_FIJO.e2e, "e2e/uno.spec.mjs", "e2e/dos.spec.mjs", "e2e/rendimiento.spec.mjs"]) {
    fs.mkdirSync(path.join(tmp, "e2e"), { recursive: true });
    fs.writeFileSync(path.join(tmp, s), "//\n");
  }
  const BASE = commit({ VERSION: "1.0.0\n", "src/modules/01.js": "a", "src/data/release-notes.json": "[]" });

  await t("fijo + asociadas de la versión; tocar 01, 02, 00, 08 u 11 ya no es la suite entera", async () => {
    ir(BASE);
    commit({ VERSION: "1.0.1\n", "src/modules/01.js": "b", "src/modules/11-app-main.js": "b", "pruebas-beta/1.0.1.json": lista(["uno"], ["extra"]) });
    const r = await plan(BASE);
    assert.deepEqual(extras(r), ["uno", "extra"]);
    for (const s of PAQUETE_FIJO.e2e) assert.ok(r.plan.e2e.includes(s), s);
    for (const s of PAQUETE_FIJO.node) assert.ok(r.plan.steps.includes(s), s);
  });

  const nueva = (l, mas = {}) => { ir(BASE); return commit({ VERSION: "1.0.1\n", "src/modules/01.js": "b", ...(l === undefined ? {} : { "pruebas-beta/1.0.1.json": l }), ...mas }); };
  for (const [nombre, l, error] of [
    ["falta la lista", undefined, /falta pruebas-beta\/1\.0\.1\.json/],
    ["un spec que no existe", lista(["unno"]), /nombra e2e\/unno\.spec\.mjs y no existe/],
    ["un paso que no existe", lista([], ["exrta"]), /el paso «exrta» y no está/],
    ["vacía sin motivo", lista(), /no nombra ninguna prueba/],
    ["JSON roto", "{", /no es JSON válido/],
    ["clave mal escrita", { ...lista(["uno"]), e2es: [] }, /clave desconocida «e2es»/],
    ["sin «que»", { e2e: ["uno"], node: [] }, /falta «que»/],
    ["la suite entera por la puerta de atrás", { que: "x", e2e: "all", node: [] }, /tiene que ser una lista/],
    ["«all» como spec", lista(["all"]), /all\.spec\.mjs y no existe/],
    ["una de rendimiento", lista(["rendimiento"]), /corre con la suite entera/],
    ["el registro de huellas", lista([], ["beta-sources"]), /corre con la suite entera/],
  ]) await t("error claro: " + nombre, async () => { nueva(l); await assert.rejects(plan(BASE), error); });

  for (const malo of ["./uno", "/uno", "helpers/../uno", "e2e/./uno", "../e2e/uno", "uno ", "un.", "e2e/uno.spec.mjs:3"])
    await t("Playwright no correría «" + malo + "»: error, no un verde", async () => { nueva(lista([malo])); await assert.rejects(plan(BASE), /no es un nombre de spec/); });

  await t("el nombre vale a secas o con su ruta entera, y con las mayúsculas del disco", async () => {
    nueva(lista(["uno", "e2e/dos.spec.mjs"]));
    assert.deepEqual(extras(await plan(BASE)), ["dos", "uno"]);
    nueva(lista(["Uno"]));
    await assert.rejects(plan(BASE), /nombra e2e\/Uno\.spec\.mjs y no existe/);
  });

  await t("un spec citado que se borra o se renombra después frena, hasta que se corrige la lista", async () => {
    nueva(lista(["uno"]));
    commit({ "e2e/uno.spec.mjs": null });
    await assert.rejects(plan(BASE), /1\.0\.1\.json nombra e2e\/uno\.spec\.mjs y no existe/);
    nueva(lista(["uno"]));
    commit({ "e2e/uno.spec.mjs": null, "e2e/uno-nuevo.spec.mjs": "//" });
    await assert.rejects(plan(BASE), /nombra e2e\/uno\.spec\.mjs y no existe/);
    // También si la lista vigente es de una versión anterior que aún no llegó a verde.
    commit({ VERSION: "1.0.2\n", "pruebas-beta/1.0.2.json": lista(["dos"]) });
    await assert.rejects(plan(BASE), /1\.0\.1\.json nombra e2e\/uno\.spec\.mjs y no existe/);
    commit({ "pruebas-beta/1.0.1.json": lista(["uno-nuevo"]) });
    assert.deepEqual(extras(await plan(BASE)), ["dos", "uno-nuevo"]);
  });

  await t("una de rendimiento frena hasta que se corrige la lista, y las demás de la lista vieja siguen contando", async () => {
    nueva(lista(["uno", "rendimiento"]));
    commit({ "src/modules/01.js": "c" });
    await assert.rejects(plan(BASE), /corre con la suite entera/);
    commit({ "pruebas-beta/1.0.1.json": lista(["dos"]) });
    const r = await plan(BASE);
    assert.deepEqual(extras(r), ["dos", "uno"]);
    assert.ok(!r.plan.e2e.includes("e2e/rendimiento.spec.mjs"));
    assert.ok(r.avisos.some((a) => /rendimiento\.spec\.mjs es de rendimiento/.test(a)), r.avisos.join());
  });

  await t("un test.only olvidado sale rojo en CI en vez de callar a los demás", () => {
    assert.match(lee("playwright.config.mjs"), /\n  forbidOnly: !!process\.env\.CI,\n/);
  });

  await t("vacía con motivo vale, y corre solo el fijo", async () => {
    nueva(lista([], [], { motivo: "solo textos" }));
    assert.deepEqual(extras(await plan(BASE)), []);
  });

  await t("pasan de 10 minutos → aviso y corren todas: el reloj no deja una beta sin publicar", async () => {
    const muchas = Object.keys(PESOS_E2E).filter((s) => !esPerf(s) && !PAQUETE_FIJO.e2e.includes(s));
    nueva(lista(muchas), Object.fromEntries(muchas.map((s) => [s, "//"])));
    const r = await plan(BASE);
    assert.equal(extras(r).length, muchas.length, "no se quita ninguna");
    assert.match(r.avisos.join("\n"), /las pruebas de e2e pasan de los 10 minutos/);
    ir(BASE);
    // Las de Node, que son las que pararon la 4.26.360.
    const pasos = [...new Set([...PASOS, ...Object.keys(PESOS).filter((s) => s !== "beta-sources")])];
    nueva(lista([], pasos.filter((s) => s !== "beta-sources")));
    const n = await plan(BASE, { pasos });
    assert.equal(n.plan.steps.length, pasos.length - 1);
    assert.match(n.avisos.join("\n"), /las pruebas de unit pasan de los 10 minutos/);
    ir(BASE);
  });

  await t("app cambiada sin tocar VERSION ni la lista → error; solo documentación o tests → vale", async () => {
    ir(BASE);
    const con = commit({ "pruebas-beta/1.0.0.json": lista(["uno"]) });
    commit({ "src/modules/01.js": "z" });
    await assert.rejects(plan(con), /añade ahí sus pruebas/);
    ir(con);
    commit({ "docs/x.md": "z", "e2e/dos.spec.mjs": "// z" });
    assert.deepEqual(extras(await plan(con)), ["uno"]);
  });

  /* ── Dos push seguidos ── */
  await t("el segundo push arrastra las pruebas del primero si aquel no llegó a verde", async () => {
    const uno = nueva(lista(["uno"], ["extra"]));
    commit({ VERSION: "1.0.2\n", "src/modules/02.js": "b", "pruebas-beta/1.0.2.json": lista(["dos"]) });
    assert.deepEqual(extras(await plan(BASE)), ["dos", "uno", "extra"]);
    assert.deepEqual(extras(await plan(uno)), ["dos"], "si el primero ya está verde no se repite");
  });

  await t("quitar un spec de la misma lista en el segundo push no lo esconde", async () => {
    nueva(lista(["uno"]));
    commit({ "src/modules/01.js": "c", "pruebas-beta/1.0.1.json": lista(["dos"]) });
    assert.deepEqual(extras(await plan(BASE)), ["dos", "uno"]);
  });

  await t("borrar la lista del primero tampoco, ni saltarse la de una versión intermedia", async () => {
    nueva(lista(["uno"]));
    commit({ VERSION: "1.0.2\n", "pruebas-beta/1.0.1.json": null, "pruebas-beta/1.0.2.json": lista(["dos"]) });
    assert.deepEqual(extras(await plan(BASE)), ["dos", "uno"]);
    nueva(undefined);
    commit({ VERSION: "1.0.2\n", "pruebas-beta/1.0.2.json": lista(["dos"]) });
    await assert.rejects(plan(BASE), /falta pruebas-beta\/1\.0\.1\.json/);
  });

  await t("una errata ya corregida en el segundo push no lo deja rojo para siempre", async () => {
    nueva(lista(["unno"]));
    commit({ "pruebas-beta/1.0.1.json": lista(["uno"]) });
    const r = await plan(BASE);
    assert.deepEqual(extras(r), ["uno"]);
    assert.match(r.avisos.join(), /unno/);
  });

  await t("el registro de huellas, quitado de la lista en otro commit, ni frena ni corre", async () => {
    nueva(lista(["uno"], ["beta-sources", "extra"]));
    commit({ "pruebas-beta/1.0.1.json": lista(["uno"], ["extra"]) });
    const r = await plan(BASE);
    assert.deepEqual(extras(r), ["uno", "extra"]);
    assert.match(r.avisos.join(), /beta-sources.*ya corregida/);
  });

  await t("sin verde con el que comparar no hay plan", async () => { await assert.rejects(plan(""), /sin un verde/); });

  /* ── La vuelta atrás ── */
  await t("vuelta atrás: solo si la app es la de una beta verde; entonces corre el fijo y nada de lo retirado", async () => {
    const bueno = nueva(lista(["uno"]));
    const malo = commit({ VERSION: "1.0.2\n", "src/modules/01.js": "malo", "e2e/solo-malo.spec.mjs": "//", "pruebas-beta/1.0.2.json": lista(["solo-malo"]) });
    const vuelve = (mas = {}) => commit({ "src/modules/01.js": "b", "e2e/solo-malo.spec.mjs": null, "src/data/release-notes.json": "[1]",
      "pruebas-beta/1.0.2.json": lista([], [], { motivo: "vuelta atrás", vueltaA: bueno }), ...mas });
    vuelve();
    const verdes = async (c) => c === bueno;
    assert.deepEqual(extras(await plan(bueno, { esVerde: verdes })), []);
    await assert.rejects(plan(bueno), /no tiene ningún run verde/);
    ir(malo); vuelve({ "src/modules/02.js": "colado" });
    await assert.rejects(plan(bueno, { esVerde: verdes }), /no deja la app igual/);
    // Lo que entre DESPUÉS de la vuelta atrás vuelve a pedir su lista.
    ir(malo); vuelve();
    commit({ VERSION: "1.0.3\n", "src/modules/01.js": "nuevo", "pruebas-beta/1.0.3.json": lista(["dos"]) });
    assert.deepEqual(extras(await plan(bueno, { esVerde: verdes })), ["dos"]);
  });

  await t("qué cuenta como tocar la app", () => {
    for (const f of ["src/modules/01-core.js", "src/shell.html", "public/sw.js", "android/app/build.gradle", "supabase/functions/x/index.ts", "scripts/build-app.mjs", "capacitor.config.json", "scripts/uno-nuevo.mjs"]) assert.ok(cambiaApp(f), f);
    for (const f of ["CHANGELOG.md", "docs/x.png", "tests/x.test.mjs", "e2e/x.spec.mjs", ".github/workflows/beta.yml", "pruebas-beta/1.0.0.json", "scripts/run-tests.mjs", "scripts/pesos-e2e.mjs", "scripts/e2e-pesos.json", "scripts/unit-pesos.json", "scripts/pesos-aplicados.json"]) assert.ok(!cambiaApp(f), f);
  });

  /* ── ANTI-PROD: un verde rápido no es la suite entera ── */
  const beta = lee(".github/workflows/beta.yml");
  const SHA = "a".repeat(40);
  const juez = (jobs) => buscarVerificada({ treeObjetivo: "T", runs: [{ id: 1, status: "completed", conclusion: "success", head_branch: "beta", head_sha: SHA }],
    treeDe: async () => "T", jobsDe: async () => jobs, logDe: async () => { throw new Error("no debe mirar el log"); } });
  const bloque = (id) => { const i = beta.indexOf("\n  " + id + ":\n"); assert.ok(i >= 0, id); const m = /\n  [a-z][\w-]*:\n/.exec(beta.slice(i + 5)); return beta.slice(i, m ? i + 5 + m.index : undefined); };
  /** El nombre con el que sale en Actions. Una expresión que no conozca revienta: que se mire. */
  const nombre = (id, evento, matrix) => /\n    name: (.*)/.exec(bloque(id))[1].replace(/\$\{\{ (.*?) \}\}/g, (_, x) => {
    if (x === "github.event_name == 'push' && 'rapida ' || ''") return evento === "push" ? "rapida " : "";
    if (x === "matrix.shard") return matrix.shard;
    if (x === "matrix.part") return matrix.part;
    throw new Error("expresión nueva en el nombre de " + id + ": " + x);
  });
  const pasoSi = /- name: "Plan: suite entera"\n        if: (.*)/.exec(beta)[1];
  /** Los jobs de un run todo en verde, tal como los devuelve la API. */
  function jobsDe(evento, p, specs = 400) {
    const j = ciJobs(p, specs);
    const paso = pasoSi.split(" && ").every((c) => c === "github.event_name == 'workflow_dispatch'" ? evento === "workflow_dispatch"
      : c === "steps.plan.outputs.completo == 'si'" ? planCompleto(p) : assert.fail("condición nueva: " + c));
    const s = (name) => ({ name, conclusion: "success", steps: [] });
    return [
      { name: "plan", conclusion: "success", steps: [{ name: PASO_PLAN_COMPLETO, conclusion: paso ? "success" : "skipped" }] },
      ...j.unitShards.map((shard) => s(nombre("unit", evento, { shard }))),
      ...(j.bs.length ? j.bs.map((shard) => s(nombre("beta-sources", evento, { shard }))) : [{ name: "beta-sources", conclusion: "skipped", steps: [] }]),
      ...j.e2e.map((m) => s(nombre("e2e", evento, m)).name.trim()).map(s),
      s("tests"), s("beta"),
    ];
  }
  const ENTERA = { build: true, deno: true, playwright: true, e2e: "all", steps: "all" };
  ir(BASE);
  nueva(lista(["uno"]));
  const rapido = (await plan(BASE)).plan;

  await t("control: la suite entera a mano SÍ vale para PROD", async () => {
    const r = await juez(jobsDe("workflow_dispatch", ENTERA));
    assert.equal(r.verificada, true, r.motivo);
  });
  await t("un push por la vía rápida, todo en verde, NO vale para PROD", async () => {
    assert.equal((await juez(jobsDe("push", rapido))).verificada, false);
  });
  await t("capa 1: aunque un push corriera la suite entera, el paso «Plan: suite entera» no sale y los nombres no casan", async () => {
    const jobs = jobsDe("push", ENTERA);
    assert.equal(jobs[0].steps[0].conclusion, "skipped");
    assert.ok(jobs.filter((j) => !["plan", "tests", "beta"].includes(j.name)).every((j) => j.name.startsWith("rapida ")));
    assert.equal((await juez(jobs)).verificada, false);
    const sinPrefijo = jobs.map((j) => ({ ...j, name: j.name.replace(/^rapida /, "") }));
    assert.equal((await juez(sinPrefijo)).verificada, false, "solo con el paso");
    const sinPaso = jobs.map((j) => j.name === "plan" ? { ...j, steps: [{ name: PASO_PLAN_COMPLETO, conclusion: "success" }] } : j);
    assert.equal((await juez(sinPaso)).verificada, false, "solo con los nombres");
  });
  await t("capa 2: con paso y nombres aflojados, al run rápido le siguen faltando beta-sources y rendimiento", async () => {
    const jobs = jobsDe("push", rapido).filter((j) => j.conclusion === "success")
      .map((j) => j.name === "plan" ? { ...j, steps: [{ name: PASO_PLAN_COMPLETO, conclusion: "success" }] } : { ...j, name: j.name.replace(/^rapida /, "") });
    const r = await juez(jobs);
    assert.equal(r.verificada, false);
    assert.match(r.motivo, /incompleto/);
  });
  await t("capa 3: un plan rápido nunca es «completo», ni con todos los specs y pasos dentro", () => {
    assert.equal(planCompleto(rapido), false);
    assert.equal(planCompleto({ ...ENTERA, rapida: true }), false);
    assert.equal(planCompleto(ENTERA), true);
    assert.equal(rapido.rapida, true);
    const j = ciJobs(rapido, 400);
    assert.deepEqual(j.bs, []);
    assert.ok(j.e2e.every((x) => x.part === "e2e"));
  });
  await t("un montaje lento no corta las pruebas, y un trozo cortado se repite una sola vez y nunca sale verde", () => {
    const beta = lee(".github/workflows/beta.yml");
    assert.doesNotMatch(beta, /install chromium --with-deps/, "apt otra vez en el camino");
    assert.equal(beta.split("github.event_name == 'push' && 30 || 45").length, 4);
    const bucles = beta.match(/          for vez in 1 2; do\n[\s\S]*?          done\n          exit 1\n/g);
    assert.equal(bucles.length, 2, "unit y e2e");
    for (const [i, b] of bucles.entries()) {
      assert.match(b, /timeout -k 10 "\$TOPE_S" node scripts\/run-tests\.mjs .*\| tee trozo\.log \|\| e=\$\?\n\s+\[ \$e = 124 \] \|\| \[ \$e = 137 \] \|\| exit \$e\n/);
      // Un grep ciego de ✘ daba por rojo una prueba que pasó en retry #1 (run 51779955026).
      assert.doesNotMatch(b, /grep -qE.*✘/, "el corte lo decide scripts/trozo-cortado.mjs, no un grep");
      const parte = i === 0 ? "unit" : "e2e";
      assert.match(b, new RegExp(`node scripts/trozo-cortado\\.mjs --vez "\\$vez" --parte ${parte} trozo\\.log \\|\\| exit 1`));
    }
    const topes = [...beta.matchAll(/TOPE_S: "(\d+)"/g)].map((m) => +m[1]);
    assert.equal(topes.length, 2);
    for (const [s, max] of [[topes[0], TOPE_TROZO_S.unit], [topes[1], TOPE_TROZO_S.e2e]]) {
      // La 4.26.360 se cortó a los 600 s con 202 de 211 pruebas hechas (run 51779955026).
      assert.ok(s >= 4 * max, "el reloj no puede parar una beta, solo algo colgado: " + s);
      assert.ok(s + 120 <= 30 * 60, "un intento y el montaje caben en el trabajo entero");
    }
  });

  await t("un trozo cortado con ✘ que pasó al repetirse se repite; solo es rojo si falló en su último intento", async () => {
    const { decidirCorte, reintentosPlaywright } = await import("../scripts/trozo-cortado.mjs");
    const reintentos = await reintentosPlaywright();
    assert.ok(Number.isInteger(reintentos) && reintentos >= 1, "los reintentos salen de playwright.config.mjs: " + reintentos);

    const logA = [
      "  ✓  1 [chromium] › e2e/ejemplo-a.spec.mjs:10:3 › carga inicial (2.1s)",
      "\x1b[31m  ✘  2 [chromium] › e2e/ejemplo-b.spec.mjs:18:3 › guarda tras recargar (15.4s)\x1b[0m",
      "  ✓  3 [chromium] › e2e/ejemplo-b.spec.mjs:18:3 › guarda tras recargar (retry #1) (9.2s)",
    ].join("\n") + "\n";
    const logB = [
      "  ✘  2 [chromium] › e2e/ejemplo-b.spec.mjs:18:3 › guarda tras recargar (15.4s)",
      "  ✘  3 [chromium] › e2e/ejemplo-b.spec.mjs:18:3 › guarda tras recargar (retry #1) (14.8s)",
    ].join("\n") + "\n";
    const logC = [
      "  ✓  1 [chromium] › e2e/ejemplo-a.spec.mjs:10:3 › carga inicial (2.1s)",
      "  ✘  2 [chromium] › e2e/ejemplo-b.spec.mjs:18:3 › guarda tras recargar (15.4s)",
    ].join("\n") + "\n";
    const logD = "  ✓  1 [chromium] › e2e/ejemplo-a.spec.mjs:10:3 › carga inicial (2.1s)\n";

    // a) ✘ y luego ✓ con (retry #1), cortado: se repite
    assert.equal(decidirCorte(logA, { vez: 1, reintentos, parte: "e2e" }).accion, "repetir");
    // b) ✘ en todos los intentos, cortado: rojo
    assert.equal(decidirCorte(logB, { vez: 1, reintentos, parte: "e2e" }).accion, "rojo");
    // c) ✘ sin repetir todavía, cortado: se repite
    assert.equal(decidirCorte(logC, { vez: 1, reintentos, parte: "e2e" }).accion, "repetir");
    // d) sin ✘, cortado: se repite
    assert.equal(decidirCorte(logD, { vez: 1, reintentos, parte: "e2e" }).accion, "repetir");
    // e) dos cortes: rojo siempre, incluso sin fallos o con retry verde
    assert.equal(decidirCorte(logD, { vez: 2, reintentos, parte: "e2e" }).accion, "rojo");
    assert.equal(decidirCorte(logA, { vez: 2, reintentos, parte: "e2e" }).accion, "rojo");

    // Reintentos leídos del parámetro (no fijos a 1): con 2 reintentos, retry #1 aún no es el último.
    assert.equal(decidirCorte(logB, { vez: 1, reintentos: 2, parte: "e2e" }).accion, "repetir");
    const logB2 = logB + "  ✘  4 [chromium] › e2e/ejemplo-b.spec.mjs:18:3 › guarda tras recargar (retry #2) (14.1s)\n";
    assert.equal(decidirCorte(logB2, { vez: 1, reintentos: 2, parte: "e2e" }).accion, "rojo");

    // Fallos de Node/runner siguen siendo rojo al primer corte; «not ok» en mitad de línea no cuenta.
    for (const s of ["FAILED: x", "  ✗ x", "✕ x", "✖ x", "not ok 3 - x", "    not ok 1"]) {
      assert.equal(decidirCorte("ok 1\n" + s + "\n", { vez: 1, reintentos, parte: "e2e" }).accion, "rojo", s);
      assert.equal(decidirCorte("ok 1\n" + s + "\n", { vez: 1, reintentos: 0, parte: "unit" }).accion, "rojo", "unit " + s);
    }
    assert.equal(decidirCorte("  ✓ x\nok 2 - not ok en el nombre\n", { vez: 1, reintentos: 0, parte: "unit" }).accion, "repetir");
    assert.equal(decidirCorte("  ✘  3 x\n", { vez: 1, reintentos: 0, parte: "unit" }).accion, "rojo");

    // El CLI devuelve 0 para repetir y 1 para rojo.
    const fLog = path.join(tmp, "corte.log");
    const cli = (contenido, args) => {
      fs.writeFileSync(fLog, contenido);
      try {
        execFileSync(process.execPath, ["scripts/trozo-cortado.mjs", ...args, fLog], { cwd: root, stdio: "pipe" });
        return 0;
      } catch (e) { return e.status; }
    };
    assert.equal(cli(logA, ["--vez", "1", "--parte", "e2e"]), 0);
    assert.equal(cli(logB, ["--vez", "1", "--parte", "e2e"]), 1);
    assert.equal(cli(logC, ["--vez", "1", "--parte", "e2e"]), 0);
    assert.equal(cli(logD, ["--vez", "1", "--parte", "e2e"]), 0);
    assert.equal(cli(logD, ["--vez", "2", "--parte", "e2e"]), 1);
  });

  await t("lo que se estima es lo que tardó de verdad (run 51158290732)", () => {
    const e = (l) => l.map((x) => "e2e/" + x + ".spec.mjs");
    // Los dos trozos de aquel run: 264 s y unos 385 s. El segundo se había estimado en 229.
    const uno = trabajosRapidos({ steps: ["security"], e2e: e(["otra-cuenta"]) }).segundos.e2e;
    assert.ok(uno >= 264 && uno < 320, "otra-cuenta: " + uno);
    const resto = e(["arranque-offline-idiomas", "ardilla-novedades", "bank-callback-msg", "bancos-descarga-incompleta", "cartera-inversiones",
      "conexiones-origen", "csp", "dos-moviles-convergen", "dos-moviles-relojes", "gastos-cajones", "fin27-balance-reanchor", "inicio-offline",
      "listas-render", "mis-bancos-d1", "persistencia", "smoke", "sin-red-al-volver", "savedat-arranque", "swipe-pestanas", "tableta-ancho",
      "tr-efectivo-total", "tr-renovar-relee"]);
    const { e2e, segundos } = trabajosRapidos({ steps: ["security"], e2e: [...resto, ...e(["otra-cuenta"])] });
    assert.equal(e2e.length, 3, "ya no caben en dos");
    assert.ok(segundos.e2e <= TOPE_TROZO_S.e2e, String(segundos.e2e));
  });

  await t("beta.yml solo tiene esas dos puertas, y publica solo con las pruebas en verde", () => {
    assert.match(beta, /\non:\n  push:\n    branches: \[beta\]\n  workflow_dispatch: \{\}\n/);
    assert.match(bloque("beta"), /\n    needs: tests\n[\s\S]*\n    if: always\(\) && needs\.tests\.result == 'success'\n/);
    assert.match(bloque("tests"), /needs: \[plan, unit, beta-sources, e2e\]/);
  });
  await t("la suite entera no publica encima de una beta más nueva, ni un push la cancela", () => {
    const pack = bloque("beta");
    const guarda = pack.indexOf('if [ "$GITHUB_EVENT_NAME" = "workflow_dispatch" ]');
    assert.ok(guarda > 0 && guarda < pack.indexOf("HUELLA=$("), "se mira antes de empaquetar");
    assert.match(pack, /PUNTA=\$\(git ls-remote origin refs\/heads\/beta \| cut -f1\)\n\s+if \[ "\$PUNTA" != "\$GITHUB_SHA" \]; then\n\s+echo "publicar=no"[\s\S]*?exit 0/);
    for (const id of ["plan", "unit", "beta-sources", "e2e", "tests"]) assert.match(bloque(id), /\n      group: beta-tests-[a-z0-9-]+-\$\{\{ github\.event_name \}\}/, id);
  });
  await t("el promote y el deploy siguen pidiendo la suite entera de este mismo árbol, y si no la corren ellos", () => {
    const promote = lee(".github/workflows/promote-beta.yml"), deploy = lee(".github/workflows/deploy.yml");
    assert.match(promote, /run: node scripts\/suite-verificada\.mjs --sha "\$\{\{ steps\.sha\.outputs\.sha \}\}"/);
    assert.equal(promote.split("if: needs.verificar.outputs.verificada != 'true'").length - 1, 3);
    assert.match(promote, /needs: \[verificar, unit, beta-sources, e2e\]/);
    assert.match(deploy, /run: node scripts\/suite-verificada\.mjs --sha HEAD/);
    assert.match(deploy, /if: steps\.ver\.outputs\.verificada != 'true'[\s\S]*node scripts\/run-tests\.mjs\n/);
    for (const y of [promote, deploy]) assert.ok(!/beta-rapida|run-tests\.mjs[^\n]*--plan/.test(y), "la suite de PROD no puede llevar recorte");
  });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
console.log("  " + ok + " ok");
