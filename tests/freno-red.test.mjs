// Ningún navegador de pruebas arranca sin el freno de red (scripts/freno-red.mjs): aborta si aparece un
// arranque que no pase por `conFreno`, una configuración de Playwright sin él, o algo que lo salte.
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { NEGADAS_SIN_FALLAR } from "../scripts/freno-red.mjs";

// Lo único que se niega en silencio: ampliarlo es decidirlo aquí, a la vista.
assert.deepStrictEqual(NEGADAS_SIN_FALLAR, ["juanjoavila.github.io:443", "api.frankfurter.dev:443"]);

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FUERA = new Set(["node_modules", ".git", "public", "www", "android", "ios", "src", "test-results", "test-results-ios"]);
const codigo = [];
(function recorre(dir) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (d.isDirectory()) { if (!FUERA.has(d.name)) recorre(path.join(dir, d.name)); }
    else if (/\.(m|c)?[jt]s$/.test(d.name)) codigo.push(path.relative(raiz, path.join(dir, d.name)).replace(/\\/g, "/"));
  }
})(raiz);

/** Lo que está mal en un fichero; vacío si nada. */
function faltas(f, texto) {
  const mal = [];
  for (const m of texto.matchAll(/\.(launch|launchPersistentContext|launchServer)\s*\(/g)) {
    // En `launchPersistentContext` las opciones van detrás de la carpeta del perfil.
    const tras = texto.slice(m.index + m[0].length);
    const bien = m[1] === "launchPersistentContext" ? /^[^;]{0,200}?,\s*await conFreno\(/ : /^\s*await conFreno\(/;
    if (!bien.test(tras)) mal.push("arranca un navegador sin conFreno(): " + m[1]);
  }
  if (/await conFreno\(/.test(texto) && !/^import \{[^}]*\bconFreno\b[^}]*\} from "[./]*(scripts\/)?freno-red\.mjs";/m.test(texto)) mal.push("usa conFreno() sin importarlo");
  if (/connectOverCDP|\b(chromium|webkit|firefox)\s*\.\s*connect\s*\(|\b_android\b/.test(texto)) mal.push("se engancha a un navegador que no ha arrancado con el freno");
  if (/--no-proxy-server|--proxy-(server|bypass)|PLAYWRIGHT_DISABLE_FORCED_CHROMIUM_PROXIED_LOOPBACK/.test(texto)) mal.push("toca el proxy del navegador");
  if (/\bproxy\s*:|\blaunchOptions\s*:/.test(texto) && !/^playwright[^/]*\.config\./.test(f)) mal.push("pone su propio proxy o launchOptions, y pisa el freno");
  if (/\bescuchaFreno\b/.test(texto) && f !== "e2e/freno-red.spec.mjs") mal.push("calla el freno (escuchaFreno)");
  if (/^playwright[^/]*\.config\./.test(f)) {
    for (const [que, re] of [["launchOptions con conFreno()", /launchOptions[^;]*await conFreno\(|launchOptions = await conFreno\(/],
      ["use.proxy con frenoRed()", /\bproxy: await frenoRed\(\)/], ["el informe del freno en reporter", /\["\.\/scripts\/freno-red\.mjs"\]/]])
      if (!re.test(texto)) mal.push("configuración sin " + que);
    if (/\blaunchOptions\s*:(?!\s*await conFreno\()/.test(texto)) mal.push("unas launchOptions que no pasan por conFreno()");
  }
  return mal;
}

// El guardián se prueba antes de fiarse de él.
for (const mala of ["await chromium.launch();", "webkit.launch({ headless: true })", "await chromium.launchPersistentContext(dir, {});",
  "await chromium.connectOverCDP(url)", "test.use({ launchOptions: {} })", "browser.newContext({ proxy: { server: x } })", "args: ['--no-proxy-server']"])
  assert.ok(faltas("e2e/x.spec.mjs", mala).length, "el guardián deja pasar: " + mala);
for (const buena of ["await chromium.launch(await conFreno({ headless: true }))", "await webkit.launchPersistentContext(dir, await conFreno())"])
  assert.deepStrictEqual(faltas("scripts/x.mjs", 'import { conFreno } from "./freno-red.mjs";\n' + buena), [], "el guardián rechaza: " + buena);
assert.ok(faltas("playwright.otra.config.mjs", "export default {};").length, "una configuración sin freno pasa");

const configs = codigo.filter((f) => /^playwright[^/]*\.config\./.test(f));
assert.ok(configs.length >= 2, "no encuentro las configuraciones de Playwright");
const propios = new Set(["tests/freno-red.test.mjs", "scripts/freno-red.mjs"]);
const mal = codigo.filter((f) => !propios.has(f))
  .flatMap((f) => faltas(f, fs.readFileSync(path.join(raiz, f), "utf8")).map((x) => f + ": " + x));
assert.deepStrictEqual(mal, [], "navegadores sin freno de red (ver scripts/freno-red.mjs):\n" + mal.join("\n"));
console.log("freno-red OK: " + configs.length + " configuraciones y " + codigo.length + " ficheros mirados");
