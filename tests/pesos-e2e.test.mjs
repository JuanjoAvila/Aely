#!/usr/bin/env node
/**
 * Pesos automáticos de e2e y unitarios:
 *  · un registro (log o JSON) con reintentos actualiza los pesos por fichero y hace que el plan use
 *    más máquinas si un fichero que contaba 9 s tardó 230 s;
 *  · un peso nunca baja a menos de la mitad de golpe;
 *  · un registro roto o vacío no cambia nada;
 *  · un fichero nuevo sin peso usa la mediana de los suyos, no 9 s.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { trabajosRapidos } from "../scripts/beta-rapida.mjs";
import { PESOS_E2E, PESO_E2E_DEFECTO } from "../scripts/e2e-shards.mjs";
import { PESOS } from "../scripts/unit-shards.mjs";
import { actualizarDesdeRun, actualizarPesos, leerTiemposE2E, leerTiemposUnit, medianaPesos, mezclarPesos } from "../scripts/pesos-e2e.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pesos-e2e-"));
let ok = 0;
function t(name, fn) {
  try { fn(); ok++; console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name); throw e; }
}

console.log("pesos-e2e");
try {
  t("un fichero nuevo sin peso usa la mediana de PESOS_E2E, no 9 s", () => {
    assert.notEqual(PESO_E2E_DEFECTO, 9, "ya no es 9 s a mano");
    assert.equal(PESO_E2E_DEFECTO, Math.max(30, medianaPesos(PESOS_E2E)));
    assert.ok(PESO_E2E_DEFECTO >= 30, "mediana prudente: " + PESO_E2E_DEFECTO);
  });

  t("un fichero que tardó 230 s (con reintento) y contaba 9 hace que el plan use más máquinas", () => {
    const nuevo = "e2e/ejemplo-lento.spec.mjs";
    const extras = Array.from({ length: 7 }, (_, i) => "e2e/ejemplo-" + i + ".spec.mjs");
    const pesosBase = { "e2e/otra-cuenta.spec.mjs": 944, [nuevo]: 9 };
    for (const s of extras) pesosBase[s] = 120;

    const plan = { steps: ["security"], e2e: ["e2e/otra-cuenta.spec.mjs", ...extras, nuevo] };
    const antes = trabajosRapidos(plan, { pesosE2E: pesosBase, defectoE2E: 9 });
    assert.equal(antes.e2e.length, 2, "con 9 s cabía en 2 máquinas: " + JSON.stringify(antes.segundos));

    // Registro inventado de Playwright list: primer intento ✘ 110 s + retry #1 ✓ 120 s = 230 s.
    const log = [
      "  ✘  1 [chromium] › e2e/ejemplo-lento.spec.mjs:12:3 › flujo largo (110.0s)",
      "  ✓  2 [chromium] › e2e/ejemplo-lento.spec.mjs:12:3 › flujo largo (retry #1) (2.0m)",
    ].join("\n") + "\n";
    const fLog = path.join(tmp, "suite.log");
    const fJson = path.join(tmp, "e2e-pesos.json");
    // Desde la vuelta de reloj-274 solo escribe una corrida completa con su run: el log va dentro de su sobre.
    fs.writeFileSync(fLog, ["# run: 8001", "# intento: 1", "# plan-e2e: 1/1", "# previstos-e2e: " + nuevo, "# trozo-e2e: 1/1 acabado", log].join("\n"));
    fs.writeFileSync(fJson, JSON.stringify(pesosBase, null, 2) + "\n");

    const r = actualizarPesos({ entradas: [fLog], salidaE2E: fJson });
    assert.equal(r.e2eActualizado, true);
    const actualizados = JSON.parse(fs.readFileSync(fJson, "utf8"));
    assert.equal(actualizados[nuevo], 230, "cuenta también el reintento");

    const despues = trabajosRapidos(plan, { pesosE2E: actualizados, defectoE2E: medianaPesos(actualizados) });
    assert.ok(despues.e2e.length > antes.e2e.length,
      "con 230 s el plan sube de " + antes.e2e.length + " a " + despues.e2e.length + " máquinas");
  });

  t("lee también el JSON de Playwright sumando reintentos y el runner-times.json de unitarios", () => {
    const pwJson = JSON.stringify({
      suites: [{
        title: "ejemplo-json.spec.mjs",
        file: "ejemplo-json.spec.mjs",
        specs: [{
          file: "ejemplo-json.spec.mjs",
          tests: [{
            results: [
              { duration: 40_000, retry: 0, status: "failed" },
              { duration: 35_400, retry: 1, status: "passed" },
            ],
          }],
        }],
      }],
    });
    assert.deepEqual(leerTiemposE2E(pwJson), { "e2e/ejemplo-json.spec.mjs": 75 });

    const unitJson = JSON.stringify({
      phases: [
        { name: "paso-a", ms: 42_300 },
        { name: "playwright-e2e", ms: 300_000 },
        { name: "beta-sources", ms: 200_000 },
      ],
    });
    assert.deepEqual(leerTiemposUnit(unitJson), { "paso-a": 42 });
  });

  t("un peso nunca baja a menos de la mitad de golpe, pero sí sube entero", () => {
    const m = mezclarPesos(
      { "e2e/a.spec.mjs": 200, "e2e/b.spec.mjs": 100, "e2e/c.spec.mjs": 50, "e2e/sin-medir.spec.mjs": 80 },
      { "e2e/a.spec.mjs": 40, "e2e/b.spec.mjs": 75, "e2e/c.spec.mjs": 230, "e2e/nuevo.spec.mjs": 65 },
    );
    assert.equal(m["e2e/a.spec.mjs"], 100, "200 → 40 se frena en la mitad (100)");
    assert.equal(m["e2e/b.spec.mjs"], 75, "100 → 75 baja normal");
    assert.equal(m["e2e/c.spec.mjs"], 230, "50 → 230 sube entero");
    assert.equal(m["e2e/sin-medir.spec.mjs"], 80, "lo no medido en esta pasada se conserva");
    assert.equal(m["e2e/nuevo.spec.mjs"], 65, "un fichero nuevo entra con su medida");
  });

  t("un registro roto o vacío no cambia nada", () => {
    const fJson = path.join(tmp, "intacto.json");
    const contenidoOriginal = JSON.stringify({ "e2e/a.spec.mjs": 120 }, null, 2) + "\n";
    fs.writeFileSync(fJson, contenidoOriginal);

    const fVacio = path.join(tmp, "vacio.log");
    const fRoto = path.join(tmp, "roto.json");
    fs.writeFileSync(fVacio, "");
    fs.writeFileSync(fRoto, "{esto no es json ni tiene tiempos");

    const r1 = actualizarPesos({ entradas: [fVacio], salidaE2E: fJson });
    assert.equal(r1.e2eActualizado, false);
    assert.equal(fs.readFileSync(fJson, "utf8"), contenidoOriginal);

    const r2 = actualizarPesos({ entradas: [fRoto], salidaE2E: fJson });
    assert.equal(r2.e2eActualizado, false);
    assert.equal(fs.readFileSync(fJson, "utf8"), contenidoOriginal);

    // También desde el CLI con entrada rota: no rompe ni pisa el JSON.
    execFileSync(process.execPath, ["scripts/pesos-e2e.mjs", "--salida", fJson, fRoto], { cwd: root, stdio: "pipe" });
    assert.equal(fs.readFileSync(fJson, "utf8"), contenidoOriginal);
  });


// ── Requisitos a–e de claude-aely-reloj-274-vuelve-20261225140759 ──
// Registro de una corrida = sobre JSON { run, intento, plan, previstos, trozos } o su equivalente en texto
// con cabeceras «# run:», «# intento:», «# plan-e2e:», «# previstos-e2e:», «# trozo-e2e: i/N acabado|cortado».
function sobreE2E({ run = "9001", intento = 1, plan = ["1/2", "2/2"], previstos, trozos, unit }) {
  const s = { run, intento, plan: { e2e: plan }, previstos: { e2e: previstos }, trozos };
  if (unit) { s.plan.unit = unit.plan; s.previstos.unit = unit.previstos; s.trozos = [...trozos, ...unit.trozos]; }
  return JSON.stringify(s);
}
function pwJson(specs) {
  return {
    suites: Object.entries(specs).map(([f, ds]) => ({
      title: f.replace(/^e2e\//, ""), file: f.replace(/^e2e\//, ""),
      specs: [{ file: f.replace(/^e2e\//, ""), tests: [{ results: ds.map((d, i) => ({ duration: d, retry: i, status: i === ds.length - 1 ? "passed" : "failed" })) }] }],
    })),
  };
}
function tablas(nombre, e2e, unit) {
  const fe = path.join(tmp, nombre + "-e2e.json");
  const fu = path.join(tmp, nombre + "-unit.json");
  fs.writeFileSync(fe, JSON.stringify(e2e, null, 2) + "\n");
  fs.writeFileSync(fu, JSON.stringify(unit, null, 2) + "\n");
  return { fe, fu, antes: [fs.readFileSync(fe), fs.readFileSync(fu)] };
}
const iguales = (t) => fs.readFileSync(t.fe).equals(t.antes[0]) && fs.readFileSync(t.fu).equals(t.antes[1]);
const lee = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
function escribe(nombre, texto) { const f = path.join(tmp, nombre); fs.writeFileSync(f, texto); return f; }
const E2E0 = { "e2e/largo.spec.mjs": 230, "e2e/otro.spec.mjs": 60, "e2e/tercero.spec.mjs": 40 };
const UNIT0 = { "paso-a": 42, "paso-b": 10 };
const PREV = ["e2e/largo.spec.mjs", "e2e/otro.spec.mjs", "e2e/tercero.spec.mjs"];
const UNIT_OK = {
  plan: ["1/1"], previstos: ["paso-a", "paso-b"],
  trozos: [{ parte: "unit", shard: "1/1", acabado: true, runner: { phases: [{ name: "paso-a", ms: 42000 }, { name: "paso-b", ms: 10000 }] } }],
};
// Corrida completa: los dos trozos acabados y los tres ficheros previstos.
const completa = (run, intento, largoMs = 9000) => sobreE2E({
  run, intento, previstos: PREV, unit: UNIT_OK,
  trozos: [
    { parte: "e2e", shard: "1/2", acabado: true, playwright: pwJson({ "e2e/largo.spec.mjs": [largoMs] }) },
    { parte: "e2e", shard: "2/2", acabado: true, playwright: pwJson({ "e2e/otro.spec.mjs": [60000], "e2e/tercero.spec.mjs": [40000] }) },
  ],
});
const completaTexto = (run, intento) => [
  "# run: " + run, "# intento: " + intento,
  "# plan-e2e: 1/2 2/2", "# previstos-e2e: " + PREV.join(" "),
  "# trozo-e2e: 1/2 acabado",
  "  ✓  1 [chromium] › e2e/largo.spec.mjs:12:3 › una prueba (9.0s)",
  "# trozo-e2e: 2/2 acabado",
  "  ✓  2 [chromium] › e2e/otro.spec.mjs:3:1 › otra (1.0m)",
  "  ✓  3 [chromium] › e2e/tercero.spec.mjs:3:1 › tercera (40.0s)",
  "# plan-unit: 1/1", "# previstos-unit: paso-a paso-b",
  "# trozo-unit: 1/1 acabado",
  "  42.00 s · paso-a", "  10.00 s · paso-b", "",
].join("\n");

t("a) un registro CORTADO no cambia nada en las dos tablas, byte a byte", () => {
  const tb = tablas("a-corte", E2E0, UNIT0);
  const corte = sobreE2E({
    previstos: PREV, unit: UNIT_OK,
    trozos: [
      { parte: "e2e", shard: "1/2", acabado: false, cortado: true, playwright: pwJson({ "e2e/largo.spec.mjs": [9000] }) },
      { parte: "e2e", shard: "2/2", acabado: true, playwright: pwJson({ "e2e/otro.spec.mjs": [60000], "e2e/tercero.spec.mjs": [40000] }) },
    ],
  });
  const f = escribe("a-corte-registro.json", corte);
  actualizarPesos({ entradas: [f], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.ok(iguales(tb), "tras el corte: largo=" + lee(tb.fe)["e2e/largo.spec.mjs"]);
  actualizarPesos({ entradas: [f], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.ok(iguales(tb), "el mismo corte otra vez: largo=" + lee(tb.fe)["e2e/largo.spec.mjs"]);
  // Como lo ejecutó Chatin: el log suelto del trozo cortado, sin sobre.
  const suelto = escribe("a-suelto.log", "  ✓  1 [chromium] › e2e/largo.spec.mjs:12:3 › una prueba (9.0s)\n");
  actualizarPesos({ entradas: [suelto], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.ok(iguales(tb), "log suelto: largo=" + lee(tb.fe)["e2e/largo.spec.mjs"]);
});

t("a) un registro de UN SOLO TROZO no cambia nada en las dos tablas, byte a byte", () => {
  const tb = tablas("a-uno", E2E0, UNIT0);
  const uno = sobreE2E({
    previstos: PREV, unit: UNIT_OK,
    trozos: [{ parte: "e2e", shard: "1/2", acabado: true, playwright: pwJson({ "e2e/largo.spec.mjs": [9000] }) }],
  });
  actualizarPesos({ entradas: [escribe("a-uno-registro.json", uno)], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.ok(iguales(tb), "un solo trozo: largo=" + lee(tb.fe)["e2e/largo.spec.mjs"]);
});

t("b) el mismo run e intento, repetido o en JSON y texto a la vez, cuenta una sola vez", () => {
  const tb = tablas("b", { ...E2E0, "e2e/largo.spec.mjs": 9 }, UNIT0);
  const fj = escribe("b-registro.json", completa("9002", 1));
  const ft = escribe("b-registro.log", completaTexto("9002", 1));
  actualizarPesos({ entradas: [fj, fj, ft], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.equal(lee(tb.fe)["e2e/largo.spec.mjs"], 9, "9 sigue siendo 9, no 18 ni 27");
  assert.equal(lee(tb.fu)["paso-a"], 42, "unit tampoco suma doble");
});

t("c) solo escribe si la corrida está completa: trozo sin acabar o fichero previsto que falta → nada", () => {
  const tb = tablas("c", E2E0, UNIT0);
  const sinAcabar = sobreE2E({
    run: "9003", previstos: PREV, unit: UNIT_OK,
    trozos: [
      { parte: "e2e", shard: "1/2", acabado: false, playwright: pwJson({ "e2e/largo.spec.mjs": [9000] }) },
      { parte: "e2e", shard: "2/2", acabado: true, playwright: pwJson({ "e2e/otro.spec.mjs": [60000], "e2e/tercero.spec.mjs": [40000] }) },
    ],
  });
  actualizarPesos({ entradas: [escribe("c-sin-acabar.json", sinAcabar)], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.ok(iguales(tb), "trozo sin acabar: largo=" + lee(tb.fe)["e2e/largo.spec.mjs"]);
  const faltaFichero = sobreE2E({
    run: "9004", previstos: PREV, unit: UNIT_OK,
    trozos: [
      { parte: "e2e", shard: "1/2", acabado: true, playwright: pwJson({ "e2e/largo.spec.mjs": [9000] }) },
      { parte: "e2e", shard: "2/2", acabado: true, playwright: pwJson({ "e2e/otro.spec.mjs": [60000] }) },
    ],
  });
  actualizarPesos({ entradas: [escribe("c-falta.json", faltaFichero)], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.ok(iguales(tb), "falta un fichero previsto: largo=" + lee(tb.fe)["e2e/largo.spec.mjs"]);
  const faltaUnit = sobreE2E({
    run: "9005", previstos: PREV,
    unit: { ...UNIT_OK, previstos: ["paso-a", "paso-b", "paso-c"] },
    trozos: [
      { parte: "e2e", shard: "1/2", acabado: true, playwright: pwJson({ "e2e/largo.spec.mjs": [9000] }) },
      { parte: "e2e", shard: "2/2", acabado: true, playwright: pwJson({ "e2e/otro.spec.mjs": [60000], "e2e/tercero.spec.mjs": [40000] }) },
    ],
  });
  actualizarPesos({ entradas: [escribe("c-falta-unit.json", faltaUnit)], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.ok(iguales(tb), "falta un paso unitario previsto: ninguna tabla cambia");
});

t("d) el mismo registro completo dos veces deja exactamente lo mismo, también con el freno de la mitad", () => {
  const tb = tablas("d", E2E0, UNIT0);
  const f = escribe("d-registro.json", completa("9006", 1));
  actualizarPesos({ entradas: [f], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.equal(lee(tb.fe)["e2e/largo.spec.mjs"], 115, "230 → 9 se frena en la mitad: 115");
  const tras1 = [fs.readFileSync(tb.fe), fs.readFileSync(tb.fu)];
  actualizarPesos({ entradas: [f], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.equal(lee(tb.fe)["e2e/largo.spec.mjs"], 115, "otra vez el mismo run: sigue 115, no 58");
  assert.ok(fs.readFileSync(tb.fe).equals(tras1[0]) && fs.readFileSync(tb.fu).equals(tras1[1]), "byte a byte igual");
  // El mismo run en texto, en otra llamada: también es el mismo run.
  actualizarPesos({ entradas: [escribe("d-registro.log", completaTexto("9006", 1))], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.ok(fs.readFileSync(tb.fe).equals(tras1[0]) && fs.readFileSync(tb.fu).equals(tras1[1]), "mismo run en texto: igual");
  // Un run NUEVO sí puede volver a frenar.
  actualizarPesos({ entradas: [escribe("d-otro.json", completa("9007", 1))], salidaE2E: tb.fe, salidaUnit: tb.fu });
  assert.equal(lee(tb.fe)["e2e/largo.spec.mjs"], 58, "otro run distinto: 115 → 58");
});

function compruebaTablaPesos(tabla, existentes, etiqueta) {
  assert.ok(tabla && typeof tabla === "object" && !Array.isArray(tabla), etiqueta + ": objeto");
  const entradas = Object.entries(tabla);
  assert.ok(entradas.length > 0, etiqueta + ": no vacía");
  for (const [nombre, peso] of entradas) {
    assert.ok(Number.isInteger(peso) && peso > 0, etiqueta + ": peso entero positivo en " + nombre + " (" + peso + ")");
    assert.ok(existentes(nombre), etiqueta + ": ya no existe " + nombre);
  }
}

t("e) tablas de pesos válidas siempre: se leen, enteros positivos y ningún fichero/paso ha dejado de existir", () => {
  const e2eTabla = JSON.parse(fs.readFileSync(path.join(root, "scripts", "e2e-pesos.json"), "utf8"));
  const unitTabla = JSON.parse(fs.readFileSync(path.join(root, "scripts", "unit-pesos.json"), "utf8"));
  assert.deepEqual(PESOS_E2E, e2eTabla);
  assert.deepEqual(PESOS, unitTabla);

  compruebaTablaPesos(e2eTabla, (f) => fs.existsSync(path.join(root, f)), "e2e-pesos.json");

  const rawList = execFileSync(process.execPath, ["scripts/run-tests.mjs", "--list"], { cwd: root, encoding: "utf8" });
  const lista = JSON.parse(rawList.slice(rawList.indexOf("{")));
  const pasosValidos = new Set([...(lista.steps || []), ...(lista.deno ? ["ingest-deno"] : [])]);
  compruebaTablaPesos(unitTabla, (s) => pasosValidos.has(s), "unit-pesos.json");

  // Sumar 5 a un peso (lo que hará la primera noche) no rompe la prueba.
  const copiaMas5 = { ...e2eTabla, [Object.keys(e2eTabla)[0]]: Object.values(e2eTabla)[0] + 5 };
  compruebaTablaPesos(copiaMas5, (f) => fs.existsSync(path.join(root, f)), "e2e-pesos.json (+5)");
});

// ── --run <id> con gh inyectado (sin red) ──
const PLAN_LOG_2 = [
  "2026-12-25T05:00:01.0000000Z relevant-tests: push / vía rápida",
  "2026-12-25T05:00:01.0010000Z   build=true  deno=false  playwright=true",
  "2026-12-25T05:00:01.0020000Z   steps: paso-a, paso-b",
  "2026-12-25T05:00:01.0030000Z   e2e: e2e/largo.spec.mjs, e2e/otro.spec.mjs, e2e/tercero.spec.mjs",
  "2026-12-25T05:00:01.0040000Z plan-completo=no",
  "2026-12-25T05:00:01.0050000Z   CI: unit=1 trozos  beta-sources=0 trozos  e2e=2 jobs",
].join("\n") + "\n";

const LOG_E2E_1 = [
  "2026-12-25T05:01:00.0000000Z \x1b[36;1m  echo \"::warning::trozo cortado a los $TOPE_S s (vez $vez de 2)\"\x1b[0m",
  "2026-12-25T05:01:10.0000000Z   ✓  1 [chromium] › e2e/largo.spec.mjs:12:3 › prueba larga (180.0s)",
  "2026-12-25T05:01:11.0000000Z   1 passed (3.0m)",
].join("\n") + "\n";

const LOG_E2E_2 = [
  "2026-12-25T05:01:10.0000000Z   ✓  1 [chromium] › e2e/otro.spec.mjs:3:1 › otra (1.5m)",
  "2026-12-25T05:01:20.0000000Z   ✓  2 [chromium] › e2e/tercero.spec.mjs:3:1 › tercera (45.0s)",
  "2026-12-25T05:01:21.0000000Z   2 passed (2.2m)",
].join("\n") + "\n";

const LOG_E2E_2_CORTADO = [
  "2026-12-25T05:01:10.0000000Z   ✓  1 [chromium] › e2e/otro.spec.mjs:3:1 › otra (10.0s)",
  "2026-12-25T05:02:00.0000000Z ##[warning]trozo cortado a los 1500 s (vez 2 de 2)",
].join("\n") + "\n";

const LOG_UNIT_1 = [
  "2026-12-25T05:01:00.0000000Z ── paso-a ──",
  "2026-12-25T05:01:55.0000000Z ── paso-b ──",
  "2026-12-25T05:02:10.0000000Z ── Duración total: 70.0 s · etapas más lentas ──",
  "2026-12-25T05:02:10.0010000Z   55.00 s · paso-a",
  "2026-12-25T05:02:10.0020000Z   15.00 s · paso-b",
].join("\n") + "\n";

function mockGh(rutas) {
  return (args) => {
    const endpoint = args.find((a) => typeof a === "string" && a.startsWith("repos/"));
    if (!endpoint || !(endpoint in rutas)) throw new Error("mockGh sin ruta: " + args.join(" "));
    const v = rutas[endpoint];
    if (v instanceof Error) throw v;
    return typeof v === "string" ? v : JSON.stringify(v);
  };
}

t("--run <id>: corrida completa actualiza tablas, apunta la corrida una vez y soporta seco", () => {
  const tb = tablas("run-ok", E2E0, UNIT0);
  const gh = mockGh({
    "repos/JuanjoAvila/Aely/actions/runs/77001": { id: 77001, run_attempt: 1, status: "completed", conclusion: "success", head_sha: "abc123" },
    "repos/JuanjoAvila/Aely/actions/runs/77001/attempts/1/jobs?per_page=100": {
      jobs: [
        { id: 101, run_attempt: 1, status: "completed", conclusion: "success", name: "plan" },
        { id: 102, run_attempt: 1, status: "completed", conclusion: "success", name: "e2e 1/2" },
        { id: 103, run_attempt: 1, status: "completed", conclusion: "success", name: "e2e 2/2" },
        { id: 104, run_attempt: 1, status: "completed", conclusion: "success", name: "unit (1/1)" },
      ],
    },
    "repos/JuanjoAvila/Aely/actions/jobs/101/logs": PLAN_LOG_2,
    "repos/JuanjoAvila/Aely/actions/jobs/102/logs": LOG_E2E_1,
    "repos/JuanjoAvila/Aely/actions/jobs/103/logs": LOG_E2E_2,
    "repos/JuanjoAvila/Aely/actions/jobs/104/logs": LOG_UNIT_1,
  });

  // En seco: calcula cambios pero no escribe nada en disco.
  // Un gh sin --allow-escape-sequences (2.95) no conoce la opción: se lee igual (25/12/2026).
  const ghViejo = (args) => {
    if (args.includes("--allow-escape-sequences")) throw new Error("unknown flag: --allow-escape-sequences");
    return gh(args);
  };
  const rViejo = actualizarDesdeRun({ runId: "77001", repo: "JuanjoAvila/Aely", salidaE2E: tb.fe, salidaUnit: tb.fu, seco: true, gh: ghViejo });
  assert.equal(rViejo.ok, true, "gh viejo: " + rViejo.motivo);

  const rSeco = actualizarDesdeRun({ runId: "77001", repo: "JuanjoAvila/Aely", salidaE2E: tb.fe, salidaUnit: tb.fu, seco: true, gh });
  assert.equal(rSeco.ok, true);
  assert.equal(rSeco.e2eMedidos, 3);
  assert.equal(rSeco.unitMedidos, 2);
  assert.ok(iguales(tb), "en seco no toca las tablas");

  // Ejecución real: escribe una vez y apunta el run.
  const r = actualizarDesdeRun({ runId: "77001", repo: "JuanjoAvila/Aely", salidaE2E: tb.fe, salidaUnit: tb.fu, gh });
  assert.equal(r.ok, true);
  assert.equal(r.e2eActualizado, true);
  assert.equal(r.unitActualizado, true);
  assert.equal(lee(tb.fe)["e2e/largo.spec.mjs"], 180);
  assert.equal(lee(tb.fe)["e2e/otro.spec.mjs"], 90);
  assert.equal(lee(tb.fe)["e2e/tercero.spec.mjs"], 45);
  assert.equal(lee(tb.fu)["paso-a"], 55);
  assert.equal(lee(tb.fu)["paso-b"], 15);

  // Repetir el mismo --run es idempotente.
  const tras1 = [fs.readFileSync(tb.fe), fs.readFileSync(tb.fu)];
  const r2 = actualizarDesdeRun({ runId: "77001", repo: "JuanjoAvila/Aely", salidaE2E: tb.fe, salidaUnit: tb.fu, gh });
  assert.equal(r2.e2eActualizado, false);
  assert.equal(r2.unitActualizado, false);
  assert.ok(fs.readFileSync(tb.fe).equals(tras1[0]) && fs.readFileSync(tb.fu).equals(tras1[1]));
});

t("--run <id>: trozos repetidos en el intento 2 (sin traer los verdes del 1) cuentan cada uno una sola vez", () => {
  const tb = tablas("run-retry", E2E0, UNIT0);
  const gh = mockGh({
    "repos/JuanjoAvila/Aely/actions/runs/77002": { id: 77002, run_attempt: 2, status: "completed", conclusion: "success", head_sha: "def456" },
    "repos/JuanjoAvila/Aely/actions/runs/77002/attempts/1/jobs?per_page=100": {
      jobs: [
        { id: 201, run_attempt: 1, status: "completed", conclusion: "success", name: "plan" },
        { id: 202, run_attempt: 1, status: "completed", conclusion: "success", name: "e2e 1/2" },
        { id: 203, run_attempt: 1, status: "completed", conclusion: "failure", name: "e2e 2/2" },
        { id: 204, run_attempt: 1, status: "completed", conclusion: "success", name: "unit (1/1)" },
      ],
    },
    // El intento 2 solo repite el trozo rojo (e2e 2/2); los verdes del 1 no vienen aquí.
    "repos/JuanjoAvila/Aely/actions/runs/77002/attempts/2/jobs?per_page=100": {
      jobs: [
        { id: 205, run_attempt: 2, status: "completed", conclusion: "success", name: "e2e 2/2" },
      ],
    },
    "repos/JuanjoAvila/Aely/actions/jobs/201/logs": PLAN_LOG_2,
    "repos/JuanjoAvila/Aely/actions/jobs/202/logs": LOG_E2E_1,
    "repos/JuanjoAvila/Aely/actions/jobs/203/logs": LOG_E2E_2_CORTADO,
    "repos/JuanjoAvila/Aely/actions/jobs/204/logs": LOG_UNIT_1,
    "repos/JuanjoAvila/Aely/actions/jobs/205/logs": LOG_E2E_2,
  });

  const r = actualizarDesdeRun({ runId: "77002", repo: "JuanjoAvila/Aely", salidaE2E: tb.fe, salidaUnit: tb.fu, gh });
  assert.equal(r.ok, true);
  assert.equal(r.e2eActualizado, true);
  assert.equal(r.unitActualizado, true);
  // e2e 2/2 vale el del intento 2 (90 s y 45 s), nunca sumado con los 10 s del intento 1 cortado.
  assert.equal(lee(tb.fe)["e2e/largo.spec.mjs"], 180);
  assert.equal(lee(tb.fe)["e2e/otro.spec.mjs"], 90);
  assert.equal(lee(tb.fe)["e2e/tercero.spec.mjs"], 45);
  assert.equal(lee(tb.fu)["paso-a"], 55);
  const fAp = path.join(path.dirname(tb.fe), "pesos-aplicados.json");
  const ap = JSON.parse(fs.readFileSync(fAp, "utf8")).aplicados;
  assert.equal(ap.filter((x) => x.startsWith("77002")).length, 1, "la corrida se apunta una sola vez");
});

t("--run <id>: trozo cortado sin repetir no cambia nada, byte a byte", () => {
  const tb = tablas("run-cortado", E2E0, UNIT0);
  const fAp = path.join(path.dirname(tb.fe), "pesos-aplicados.json");
  const apAntes = fs.existsSync(fAp) ? fs.readFileSync(fAp) : null;
  const gh = mockGh({
    "repos/JuanjoAvila/Aely/actions/runs/77003": { id: 77003, run_attempt: 1, status: "completed", conclusion: "failure", head_sha: "ghi789" },
    "repos/JuanjoAvila/Aely/actions/runs/77003/attempts/1/jobs?per_page=100": {
      jobs: [
        { id: 301, run_attempt: 1, status: "completed", conclusion: "success", name: "plan" },
        { id: 302, run_attempt: 1, status: "completed", conclusion: "success", name: "e2e 1/2" },
        { id: 303, run_attempt: 1, status: "completed", conclusion: "failure", name: "e2e 2/2" },
        { id: 304, run_attempt: 1, status: "completed", conclusion: "success", name: "unit (1/1)" },
      ],
    },
    "repos/JuanjoAvila/Aely/actions/jobs/301/logs": PLAN_LOG_2,
    "repos/JuanjoAvila/Aely/actions/jobs/302/logs": LOG_E2E_1,
    "repos/JuanjoAvila/Aely/actions/jobs/303/logs": LOG_E2E_2_CORTADO,
    "repos/JuanjoAvila/Aely/actions/jobs/304/logs": LOG_UNIT_1,
  });

  const r = actualizarDesdeRun({ runId: "77003", repo: "JuanjoAvila/Aely", salidaE2E: tb.fe, salidaUnit: tb.fu, gh });
  assert.equal(r.ok, false);
  assert.ok(r.motivo && r.motivo.length > 0, "explica por qué no actualiza");
  assert.ok(iguales(tb), "tablas intactas byte a byte");
  if (apAntes) assert.ok(fs.readFileSync(fAp).equals(apAntes), "pesos-aplicados intacto");
});

t("--run <id>: gh con error no cambia nada, byte a byte", () => {
  const tb = tablas("run-err", E2E0, UNIT0);
  const fAp = path.join(path.dirname(tb.fe), "pesos-aplicados.json");
  const apAntes = fs.existsSync(fAp) ? fs.readFileSync(fAp) : null;
  const gh = () => { throw new Error("gh api: HTTP 500 Internal Server Error"); };

  const r = actualizarDesdeRun({ runId: "77004", repo: "JuanjoAvila/Aely", salidaE2E: tb.fe, salidaUnit: tb.fu, gh });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /gh|500|error/i);
  assert.ok(iguales(tb), "tablas intactas byte a byte");
  if (apAntes) assert.ok(fs.readFileSync(fAp).equals(apAntes), "pesos-aplicados intacto");
});

  console.log("  " + ok + " ok");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
