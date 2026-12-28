#!/usr/bin/env node
/**
 * Carga la lógica pura del monolito (sin ReactDOM.render ni Service Worker)
 * en un sandbox Node para tests. No parte index.html: extrae el bloque y lo evalúa con mocks.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { betaNotes } from "./beta-revisions.mjs";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function extractPureLogicSource(html) {
  const m = html.match(/<script>\s*\/\* =+\s*\n\s*AELY v3[\s\S]*?<\/script>/i);
  if (!m) throw new Error("No se encontró el bloque principal de la app en index.html");
  let src = m[0].replace(/^<script>\s*/i, "").replace(/<\/script>\s*$/i, "");
  const cut = src.search(/\nclass ErrorBoundary\b/);
  if (cut < 0) throw new Error("No se encontró class ErrorBoundary — revisar el punto de corte");
  src = src.slice(0, cut);
  /* recorte-lang (12/12): el build saca LANG.es a public/i18n/es.json y en el navegador llega por
     fetch antes de montar. Aquí no hay arranque, así que se mezcla igual que lo haría
     ensureLangPack: los tests ven los mismos textos que la app ya cargada. */
  if (src.includes("var LANG_ES_PARCIAL=true;")) {
    const es = fs.readFileSync(path.join(root, "public", "i18n", "es.json"), "utf8");
    src += "\n;Object.assign(LANG.es," + es + ");LANG_ES_PARCIAL=false;\n";
  }
  // recorte-303: el importador de hojas llega en el navegador con hojaCarga(); aquí va detrás. Solo si
  // el bundle trae esa puerta: las pruebas que cargan uno antiguo (git show) ya lo llevan dentro.
  if (src.includes("function hojaCarga(")) src += "\n;" + fs.readFileSync(path.join(root, "public", "import-hoja.js"), "utf8");
  // El cajón de Ajustes (26/12/2026) va aparte, y dentro abre el histórico del banco: se añade antes de mirar si está su puerta.
  if (src.includes('useTrozo("ajustes.js"')) src += "\n;" + fs.readFileSync(path.join(root, "public", "ajustes.js"), "utf8");
  // recorte-312: lo mismo con el histórico del banco, que se llevó las cuentas que solo usa su pantalla.
  if (src.includes('src:"import-banco.js"')) src += "\n;" + fs.readFileSync(path.join(root, "public", "import-banco.js"), "utf8");
  // El informe del mes (23/12): sus pruebas miran lo que dibuja en el momento.
  if (/trozo(Carga|Toque)\("informe\.js"/.test(src)) src += "\n;" + fs.readFileSync(path.join(root, "public", "informe.js"), "utf8");
  if (src.includes("bizum-concepto.js")) src += "\n;" + fs.readFileSync(path.join(root, "public", "bizum-concepto.js"), "utf8");
  // La unión de las metas con la nube (26/12): en el navegador llega con la primera lectura.
  if (src.includes('"metas-nube.js"')) src += "\n;" + fs.readFileSync(path.join(root, "public", "metas-nube.js"), "utf8");
  // Los lectores de ficheros de bróker (28/12/2026) van con su tarjeta de importar.
  if (src.includes('useTrozo("brokers.js"')) src += "\n;" + fs.readFileSync(path.join(root, "public", "brokers.js"), "utf8");
  return src;
}

export function createLogicSandbox(extra = {}) {
  const React = {
    createElement: () => null,
    Component: class {},
    useState: (init) => [typeof init === "function" ? init() : init, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: (v) => ({ current: v }),
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    // Expenses lo pide: lo necesitan los tests que lo pintan de verdad (fixed-payment-state R3.2).
    useDeferredValue: (v) => v,
    memo: (fn) => fn,
    Fragment: "Fragment",
  };
  const noop = () => {};
  const el = () => ({ style: {}, classList: { toggle: noop, add: noop, remove: noop }, appendChild: noop, remove: noop, setAttribute: noop, addEventListener: noop });
  const sandbox = {
    React,
    ReactDOM: { createPortal: () => null, createRoot: () => ({ render: noop }) },
    console,
    Buffer,
    setTimeout,
    clearTimeout,
    Intl,
    Math,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Map,
    Set,
    Promise,
    parseInt,
    parseFloat,
    isFinite,
    isNaN,
    encodeURIComponent,
    decodeURIComponent,
    // El importador de PDF (src/lazy/import-hoja.js) usa estas cuatro APIs de navegador para descomprimir
    // streams FlateDecode sin ninguna librería — Node las trae de serie desde hace tiempo, así que
    // se reenvían tal cual y el .pdf de verdad se puede probar aquí (no solo en e2e, como el .xlsx/
    // .docx, que si necesitan `DOMParser` y ESO Node no lo tiene).
    TextEncoder,
    TextDecoder,
    Blob,
    Response,
    DecompressionStream,
    Error,
    CustomEvent: class { constructor() {} },
    btoa: (s) => Buffer.from(s, "binary").toString("base64"),
    atob: (s) => Buffer.from(s, "base64").toString("binary"),
    navigator: { serviceWorker: { addEventListener: noop, register: () => Promise.resolve({}) }, userAgent: "node-test" },
    location: { protocol: "https:", reload: noop, href: "https://test/" },
    document: {
      getElementById: () => el(),
      body: el(),
      documentElement: { classList: { toggle: noop, contains: () => false }, setAttribute: noop },
      createElement: () => el(),
    },
    window: {
      localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
      matchMedia: () => ({ matches: false }),
      addEventListener: noop,
      dispatchEvent: noop,
      __mcApplyUpdate: noop,
    },
    ...extra,
  };
  sandbox.window.window = sandbox.window;
  sandbox.globalThis = sandbox;
  return sandbox;
}

/* El motor de categorías llega en el navegador por una etiqueta <script>, y aquí ninguna avisa de que ha llegado:
   el sync del banco se quedaba esperándola en los arneses que paran el reloj. Resuelta = como si no hubiera llegado. */
export function sinMotor(sandbox) { if (sandbox.FuvyMotorP) sandbox.FuvyMotorP = Promise.resolve(); }

export function loadPureLogic(html) {
  const src = extractPureLogicSource(html);
  const sandbox = createLogicSandbox();
  vm.runInNewContext(src, sandbox, { filename: "public/index.html:pure-logic" });
  sinMotor(sandbox);
  return sandbox;
}

export function loadPureLogicFromFile() {
  const html = fs.readFileSync(path.join(root, "public", "index.html"), "utf8");
  const sandbox = loadPureLogic(html);
  // NOTAS-BUNDLE: el index ya no lleva el histórico; los tests / `npm run listo` lo leen del JSON.
  const notesPath = path.join(root, "src", "data", "release-notes.json");
  if (fs.existsSync(notesPath)) {
    // Las pruebas financieras no usan el histórico: recalcular sus identidades en cada
    // proceso costaba segundos antes de ejecutar una sola aserción (medido4/10).
    // Quien lo consulta sigue ejecutando la misma auditoría completa, una vez por sandbox.
    let ready = false, notes = sandbox.RELEASE_NOTES;
    Object.defineProperty(sandbox, "RELEASE_NOTES", {
      configurable: true, enumerable: true,
      get() {
        if (!ready) {
          const built = betaNotes(JSON.parse(fs.readFileSync(notesPath, "utf8")));
          if (Array.isArray(built) && built.length) notes = built;
          ready = true;
        }
        return notes;
      },
      set(value) { notes = value; ready = true; },
    });
  }
  return sandbox;
}
