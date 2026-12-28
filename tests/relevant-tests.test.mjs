#!/usr/bin/env node
/**
 * El recorte de tests de la rama beta no puede callarse: un spec HUÉRFANO (sin línea en
 * el mapa) es el mismo agujero que un test que nadie ejecuta. Un spec MAL COLGADO (en el
 * módulo equivocado) NO lo caza este fichero — el mapa es a mano. Un verde en `beta` no
 * pesa lo mismo que un verde en `main`.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planFromFiles, ciJobs, CORE, E2E_MAP, CROSSCUTTING, TEST_REGISTRY, TEST_REGISTRY_SPECS, E2E_SHARDS, BETA_SOURCES_SHARDS, E2E_IOS } from "../scripts/relevant-tests.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function t(name, fn) {
  try { fn(); console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name); throw e; }
}

console.log("relevant-tests");

t("reparar el guardián del panel exige la suite completa antes de publicar", () => {
  const p = planFromFiles(["tests/beta-veredictos.test.mjs", "docs/briefs/integracion-local26-109.md"]);
  assert.equal(p.build, true);
  assert.equal(p.deno, true);
  assert.equal(p.playwright, true);
  assert.equal(p.steps, "all");
  assert.equal(p.e2e, "all");
});

t("solo un .md no instala Chromium", () => {
  const p = planFromFiles(["docs/TESTING.md", "CHANGELOG.md"]);
  assert.equal(p.playwright, false);
  assert.equal(p.deno, false);
  assert.equal(p.build, false);
  assert.equal(p.e2e, "none");
  assert.ok(p.steps.includes("docs-frescura"));
});

t("solo ingest: Deno sí, Playwright no", () => {
  const p = planFromFiles(["supabase/functions/ingest/index.ts", "supabase/functions/_shared/presupuesto.ts"]);
  assert.equal(p.deno, true);
  assert.equal(p.playwright, false);
  assert.equal(p.e2e, "none");
  assert.ok(p.steps.includes("presupuesto-servidor"));
  assert.ok(p.steps.includes("ingest-native-slots"));
  assert.ok(p.steps.includes("ingest-native-phase1"));
  assert.ok(p.steps.includes("ingest-atajos-ios"), "el contrato de Atajos de iOS ejecuta el handler real de ingest");
});

t("categorize y sus helpers ejecutan el contrato real también en el recorte servidor", () => {
  for (const file of ["supabase/functions/categorize/index.ts", "supabase/functions/_shared/ingest_logic.ts",
    "supabase/functions/_shared/cors.ts", "supabase/functions/_shared/ratelimit.ts"]) {
    const p = planFromFiles([file]);
    assert.equal(p.playwright, false);
    assert.equal(p.e2e, "none");
    assert.ok(p.steps.includes("categorize-handler"), file);
    assert.ok(p.steps.includes("categorize-limitador"), file);
  }
});

t("solo bank-sync conserva los guardianes de paginado sin arrancar Chromium", () => {
  const p = planFromFiles(["supabase/functions/bank-sync/index.ts"]);
  assert.equal(p.playwright, false);
  assert.ok(p.steps.includes("bank-sync-paging"));
  assert.ok(p.steps.includes("bank-sync-progreso"), "la convergencia del tramo antiguo es de servidor");
  assert.ok(p.steps.includes("bank-sync-acuse"), "el acuse del cursor se rompe igual desde el servidor");
  assert.ok(p.steps.includes("tr-open-banking"));
});

t("solo bank-callback o bank-connect: reconectar conserva el cursor y su acuse se prueban sin Chromium", () => {
  for (const f of ["supabase/functions/bank-callback/index.ts", "supabase/functions/bank-callback/reconnect.ts", "supabase/functions/bank-connect/index.ts"]) {
    const p = planFromFiles([f]);
    assert.equal(p.playwright, false);
    assert.ok(p.steps.includes("bank-reconnect"), f);
    assert.ok(p.steps.includes("bank-sync-acuse"), f + ": el acuse depende de la autorización que escribe bank-connect");
  }
});

t("solo Android: widget, sin e2e", () => {
  const p = planFromFiles(["android/app/src/main/java/com/micartera/app/MiCarteraWidget.java"]);
  assert.equal(p.playwright, false);
  assert.ok(p.steps.includes("widget-coherente"));
  for (const name of ["widget-arbitraje", "widget-offline", "widget-unknown-loss", "widget-unknown-journal"])
    assert.ok(p.steps.includes(name), "Android conserva el guardián " + name);
  assert.ok(p.steps.includes("webdebug-guard"));
});

t("Gastos acota a sus e2e, no a los 139", () => {
  const p = planFromFiles(["src/modules/04-tab-gastos.js", "VERSION", "package.json"]);
  assert.equal(p.playwright, true);
  assert.equal(p.steps, "all");
  assert.ok(Array.isArray(p.e2e));
  assert.ok(p.e2e.includes("e2e/gastos-cajones.spec.mjs"));
  assert.ok(p.e2e.includes("e2e/gastos-diario-filtro.spec.mjs"));
  assert.ok(p.e2e.includes("e2e/persistencia.spec.mjs"), "transversal va con cualquier src");
  assert.ok(!p.e2e.includes("e2e/splash.spec.mjs"), "splash no es de Gastos");
  assert.equal(p.e2e.includes("all"), false);
});

t("el núcleo (motor de dinero) NO se recorta", () => {
  const p = planFromFiles(["src/modules/08-motor-bank.js"]);
  assert.equal(p.e2e, "all");
  assert.equal(p.playwright, true);
  assert.equal(p.deno, true);
});

t("un workflow de Actions tampoco se recorta", () => {
  const p = planFromFiles([".github/workflows/beta.yml"]);
  assert.equal(p.e2e, "all");
});

// Casi cada tanda toca el registro del panel: en CORE, casi cada beta salía con los 2005 e2e.
t("el registro de tests del panel lanza todos los unitarios y los e2e del panel, no los 2005", () => {
  for (const files of [["scripts/beta-sources.json"], ["scripts/beta-archives.json", "tests/beta-sources.test.mjs", "CHANGELOG.md"]]) {
    const p = planFromFiles(files);
    assert.equal(p.steps, "all", files + ": beta-revisions lee el registro al importarse");
    assert.equal(p.build, true);
    assert.equal(p.playwright, true);
    assert.ok(Array.isArray(p.e2e), files + ": no es la suite entera");
    for (const s of TEST_REGISTRY_SPECS) assert.ok(p.e2e.includes(s), files + " → " + s);
    assert.ok(!p.e2e.includes("e2e/gastos-cajones.spec.mjs"));
  }
  for (const f of TEST_REGISTRY) assert.ok(!CORE.includes(f), f + " no puede volver a CORE sin quitarlo de aquí");
  for (const s of TEST_REGISTRY_SPECS) assert.ok(fs.existsSync(path.join(root, s)), "spec del panel que no existe: " + s);
});

t("el registro junto a una pantalla suma sus specs a los de la pantalla", () => {
  const p = planFromFiles(["scripts/beta-sources.json", "src/modules/13-hogar.js"]);
  assert.ok(p.e2e.includes("e2e/revisar-beta.spec.mjs"));
  assert.ok(p.e2e.includes("e2e/persistencia.spec.mjs"), "los transversales de src siguen");
});

t("el código que el build usa para sellar el panel sigue siendo núcleo", () => {
  for (const f of ["scripts/beta-revisions.mjs", "scripts/beta-source-code.mjs", "scripts/build-app.mjs", "tests/beta-veredictos.test.mjs"])
    assert.equal(planFromFiles([f]).e2e, "all", f);
});

t("el reparto de la CI: suite entera en todas las máquinas, docs sin ninguna", () => {
  const todo = ciJobs(planFromFiles(["src/modules/08-motor-bank.js"]), 212);
  assert.equal(todo.unit, true);
  assert.equal(todo.bs.length, BETA_SOURCES_SHARDS);
  assert.deepEqual(todo.bs, Array.from({ length: BETA_SOURCES_SHARDS }, (_, i) => (i + 1) + "/" + BETA_SOURCES_SHARDS));
  const shards = todo.e2e.filter((j) => j.part === "e2e");
  assert.equal(shards.length, E2E_SHARDS);
  assert.deepEqual(shards.map((j) => j.shard), shards.map((_, i) => (i + 1) + "/" + E2E_SHARDS), "ningún trozo se queda fuera");
  assert.deepEqual(todo.e2e.filter((j) => j.part === "e2e-perf").map((j) => j.shard), ["1/2", "2/2"], "rendimiento va aparte, con un worker por máquina");
  const docs = ciJobs(planFromFiles(["docs/TESTING.md"]), 212);
  assert.deepEqual(docs.bs, []);
  assert.deepEqual(docs.e2e, []);
  assert.equal(docs.unit, true, "docs-frescura y compañía siguen corriendo");
  const pocos = ciJobs({ build: true, deno: false, playwright: true, e2e: ["e2e/a.spec.mjs", "e2e/b.spec.mjs"], steps: ["guard-privacy"] }, 212);
  assert.deepEqual(pocos.e2e.map((j) => j.shard), ["1/1", ""], "dos specs no levantan ocho Chromium");
  assert.deepEqual(pocos.bs, [], "sin beta-sources en el plan no hay trozos");
});

// test.yml (main) no pasa por el plan: sus trozos van escritos a mano. Si alguien sube E2E_SHARDS y
// no toca la matriz, un shard «9/9» no existe y otro «8/8» deja fuera tests sin que nada se queje.
t("las matrices de los workflows cubren todos los trozos y el veredicto conserva su nombre", () => {
  const main = fs.readFileSync(path.join(root, ".github/workflows/test.yml"), "utf8");
  for (let i = 1; i <= E2E_SHARDS; i++) assert.ok(main.includes('shard: "' + i + "/" + E2E_SHARDS + '"'), "test.yml sin e2e " + i + "/" + E2E_SHARDS);
  // Con «shard: " delante: un '"8/' suelto casaba con el «8/8» de beta-sources al bajar E2E_SHARDS a 7.
  assert.ok(!main.includes('shard: "' + (E2E_SHARDS + 1) + "/"), "test.yml con un shard de más");
  const bs = Array.from({ length: BETA_SOURCES_SHARDS }, (_, i) => '"' + (i + 1) + "/" + BETA_SOURCES_SHARDS + '"');
  assert.ok(main.includes("shard: [" + bs.join(", ") + "]"), "test.yml: trozos de beta-sources = BETA_SOURCES_SHARDS");
  for (const s of ["1/2", "2/2"]) assert.ok(main.includes('part: e2e-perf, shard: "' + s + '"'), "rendimiento " + s + " corre en main");
  assert.match(main, /\n  test:\r?\n    needs: \[unit, beta-sources, e2e\]/);
  const beta = fs.readFileSync(path.join(root, ".github/workflows/beta.yml"), "utf8");
  assert.match(beta, /\n  tests:\r?\n    needs: \[plan, unit, beta-sources, e2e\]/, "el job que se mira antes de promocionar sigue llamándose tests");
  assert.ok(beta.includes("if: always() && needs.tests.result == 'success'"), "el job beta necesita always(): con jobs omitidos el success() implícito lo saltaba (run 47760061864)");
  for (const flag of ["--part unit", "--part beta-sources --shard", '--part "$PART"'])
    assert.ok(beta.includes(flag) && (flag === "--part unit" ? main.includes(flag) : true), "falta " + flag);
});

t("lista vacía o desconocida → suite entera, no un verde ciego", () => {
  assert.equal(planFromFiles([]).e2e, "all");
  assert.equal(planFromFiles(["random/foo.bin"]).e2e, "all");
});

t("todo módulo de src está en CORE o en el mapa (si no, el siguiente se cuela)", () => {
  const mapped = new Set(E2E_MAP.map((m) => m.file).concat(CORE.filter((c) => c.startsWith("src/"))));
  const mods = fs.readdirSync(path.join(root, "src/modules"))
    .filter((n) => n.endsWith(".js"))
    .map((n) => "src/modules/" + n)
    .concat(["src/shell.html"]);
  const faltan = mods.filter((m) => !mapped.has(m) && !CORE.includes(m));
  assert.deepEqual(faltan, [], "añádelos a CORE o a E2E_MAP: " + faltan.join(", "));
});

t("public/index.html generado no dispara la suite él solo", () => {
  const p = planFromFiles(["public/index.html", "docs/TESTING.md"]);
  assert.equal(p.playwright, false, "el HTML generado se ignora; queda el .md");
});

t(".gitignore cuenta como meta, no como desconocido", () => {
  const p = planFromFiles([".gitignore", "docs/TESTING.md"]);
  assert.equal(p.playwright, false);
  assert.equal(p.e2e, "none");
});

t("un módulo con varias entradas en E2E_MAP corre los specs de TODAS", () => {
  const f = "src/modules/14-v4-screens.js";
  const todos = new Set(E2E_MAP.filter((m) => m.file === f).flatMap((m) => m.specs));
  assert.ok(E2E_MAP.filter((m) => m.file === f).length > 1, "el caso de prueba necesita entradas repetidas");
  const p = planFromFiles([f]);
  const faltan = [...todos].filter((s) => !p.e2e.includes(s));
  assert.deepEqual(faltan, [], "specs de entradas repetidas que no corren: " + faltan.join(", "));
  assert.ok(p.e2e.includes("e2e/plan-recibos-v6.spec.mjs"));
});

t("todo e2e está en el mapa o en transversales (si no, el siguiente se duerme)", () => {
  const classified = new Set(E2E_MAP.flatMap((m) => m.specs).concat(CROSSCUTTING));
  const specs = fs.readdirSync(path.join(root, "e2e"))
    .filter((n) => n.endsWith(".spec.mjs"))
    .map((n) => "e2e/" + n);
  const faltan = specs.filter((s) => !classified.has(s));
  assert.deepEqual(faltan, [], "añádelos a E2E_MAP o a CROSSCUTTING: " + faltan.join(", "));
  const fantasma = [...classified].filter((s) => !fs.existsSync(path.join(root, s)));
  assert.deepEqual(fantasma, [], "ruta de spec que no existe: " + fantasma.join(", "));
});

t("todo spec de e2e-ios/ está apuntado en E2E_IOS (la CI no los corre: sin lista, nadie sabe que existen)", () => {
  const specs = fs.readdirSync(path.join(root, "e2e-ios"), { recursive: true })
    .map((n) => String(n).replaceAll("\\", "/"))
    .filter((n) => n.endsWith(".spec.mjs"))
    .map((n) => "e2e-ios/" + n);
  const faltan = specs.filter((s) => !E2E_IOS.includes(s));
  assert.deepEqual(faltan, [], "añádelos a E2E_IOS en scripts/relevant-tests.mjs: " + faltan.join(", "));
  const fantasma = E2E_IOS.filter((s) => !fs.existsSync(path.join(root, s)));
  assert.deepEqual(fantasma, [], "ruta de spec que no existe: " + fantasma.join(", "));
});

/* «waitForFunction» con una función async no espera: lo que devuelve es una Promise, y eso ya cuenta como «sí». Así
   cortaban la red import-hoja y web-version-nueva con el service worker a medio instalar, y salían rojas a ratos
   en la nube (28/12/2026; antes, arranque-offline-idiomas el 19/12). */
const RELLENO = String.raw`(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*`;
const esperasFalsas = (src) => [...src.matchAll(new RegExp("\\bwaitForFunction" + RELLENO + "\\(" + RELLENO + "async\\b", "g"))]
  .map((m) => src.slice(0, m.index).split("\n").length);

t("ninguna espera de los e2e es async dentro de waitForFunction (no espera nada)", () => {
  for (const mala of ["waitForFunction(async () => 1)", "waitForFunction(async function(){})", "waitForFunction(\n    async (x) => x,\n    1)",
    "waitForFunction( /* por qué */ async()=>1)", "waitForFunction( // por qué\n  async x => x)"])
    assert.deepEqual(esperasFalsas("\n" + mala), [2], "el guardián no la ve: " + mala);
  for (const buena of ["waitForFunction(() => 1)", "waitForFunction((n) => async_[n], n)", "expect.poll(() => page.evaluate(async () => 1))", "waitForFunction(asyncListo)"])
    assert.deepEqual(esperasFalsas(buena), [], "el guardián se queja de más: " + buena);
  const malas = [];
  for (const dir of fs.readdirSync(root).filter((n) => n.startsWith("e2e") && fs.statSync(path.join(root, n)).isDirectory()))
    for (const n of fs.readdirSync(path.join(root, dir), { recursive: true }).map((x) => String(x).replaceAll("\\", "/")).filter((x) => /\.[cm]?[jt]s$/.test(x)))
      for (const l of esperasFalsas(fs.readFileSync(path.join(root, dir, n), "utf8"))) malas.push(dir + "/" + n + ":" + l);
  assert.deepEqual(malas, [], "usa expect.poll(() => page.evaluate(async …), { timeout }).toBe(true): " + malas.join(", "));
});

console.log("  ok");
