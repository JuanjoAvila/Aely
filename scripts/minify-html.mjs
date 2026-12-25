#!/usr/bin/env node
/**
 * minify-html.mjs — minifica los bloques <script> y <style> INLINE de public/index.html.
 *
 * Se ejecuta SOLO en CI (después de stamp-version.mjs, antes de subir el artefacto a Pages):
 * la fuente que se edita sigue siendo public/index.html legible (ARQUITECTURA.md #2);
 * esto es un paso de empaquetado, igual que el sellado de versión.
 *
 * Seguridad del minificado:
 *  - Solo minifyWhitespace + minifySyntax (NUNCA minifyIdentifiers): no se renombra
 *    ningún símbolo → cero riesgo con los globales del bundle (t, cloud, ENT, …).
 *  - Conserva UTF-8: escapar cada tilde/emoji hincha justo el bloque de traducciones que más
 *    crece. El HTML ya declara UTF-8 y el navegador recibe el mismo texto.
 *  - target es2018 (webviews Android razonables).
 *  - Tras minificar se re-escapa "</script" dentro del JS para no cerrar el tag HTML.
 *
 * Uso: node scripts/minify-html.mjs [--out <fichero>]   (sin --out escribe in-place)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { transform } from "esbuild";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const srcPath = join(root, "public", "index.html");

const outArg = process.argv.indexOf("--out");
const outPath = outArg > -1 ? process.argv[outArg + 1] : srcPath;

const html = readFileSync(srcPath, "utf8");
const before = Buffer.byteLength(html);

/* PESO (06/12/2026, claude/trim-bundle): la app llama ~3.600 veces a `React.createElement(` (20 bytes
   cada una, ~70 KB del minificado). En el bloque de la app esa llamada pasa por `_RcE`, un puente
   que llama SIEMPRE al `React.createElement` vigente con `this` = React: mismo resultado, y lo que
   lo envuelva en tiempo de ejecución (p. ej. los e2e que cuentan renders) sigue viéndolo todo.
   `define` de esbuild solo toca la expresión global, nunca textos ni variables locales; no se
   renombra ningún identificador. React y ReactDOM (bloques de proveedor) se minifican como antes. */
const RCE = "_RcE";
const RCE_PUENTE = "function " + RCE + "(){return React.createElement.apply(React,arguments)}";
const esVendor = (code) => /^\s*\/\*\s*React(DOM)?\s*\*\//.test(code);
// Primera cuenta y revisión de recibos (13/12/2026). Para que quepan sin
// subir el presupuesto, compartir referencias a estáticas nativas que no
// dependen de "this". Evitar Date, DOM y APIs que cambian en ejecución.
// Solo en el monolito. Si un nombre ya está ocupado, dejar esa llamada intacta.
function referenciasApp() {
  const define = { "React.createElement": RCE };
  const refs = [];
  const libre = nombre => !new RegExp("(?<![\\w$])" + nombre + "(?![\\w$])").test(html);
  // Mismo criterio que en React.createElement. Reducir llamadas repetidas del
  // monolito sin capturar el método al arrancar (puede cambiar durante la sesión).
  // Se conservan el receptor, los argumentos adicionales y las excepciones.
  let banner = RCE_PUENTE + ";";
  const puentes = {
    "ReactDOM.createPortal": "_RcP", "Promise.resolve": "_Pr",
    "JSON.stringify": "_Js", "JSON.parse": "_Jp",
    "Object.prototype.hasOwnProperty.call": "_has",
  };
  for (const [metodo, nombre] of Object.entries(puentes)) {
    if (!libre(nombre)) continue;
    const receptor = metodo.slice(0, metodo.lastIndexOf("."));
    define[metodo] = nombre;
    banner += "function " + nombre + "(){return " + metodo + ".apply(" + receptor + ",arguments)}";
  }
  const nativas = {
    "Object.assign": "_a", "Object.keys": "_o", "Array.isArray": "_i", "Number.isFinite": "_f",
    "Math.round": "_r", "Math.abs": "_b", "Math.min": "_m", "Math.max": "_x", "Math.floor": "_t",
    // Sitio para el doble cierre de mes en producción sin subir el tope (23/12/2026). Solo las que ganan bytes y no miran `this`
    // (Array.from, sin receptor, da un Array). Fuera las que se cambian en marcha: almacén, DOM, eventos, fecha y azar.
    "Number.isSafeInteger": "_nz", "Number.isInteger": "_ni", "Array.from": "_af", "Object.create": "_oc", "Object.defineProperty": "_od",
    "React.Fragment": "_F",   // constante de React: 97 usos, −1,1 KB (22/12)
    // Los hooks tampoco cambian en marcha (24/12/2026, para el aviso de Trade Republic sin subir el tope).
    "React.useState": "_uS", "React.useRef": "_uR", "React.useEffect": "_uE", "React.useMemo": "_uM", "React.useCallback": "_uC",
    // Pregunta del Bizum (PR 378) sin subir el tope (25/12/2026). String no cambia en marcha.
    "String": "_Sg",
  };
  for (const [metodo, nombre] of Object.entries(nativas)) {
    if (!libre(nombre)) continue;
    define[metodo] = nombre;
    refs.push(nombre + "=" + metodo);
  }
  return { define, banner: banner + (refs.length ? "const " + refs.join(",") + ";" : "") };
}
async function minifyJs(code) {
  const app = !esVendor(code) && code.includes("React.createElement(");
  if (app && new RegExp("(?<![\\w$])" + RCE + "(?![\\w$])").test(code)) throw new Error(RCE + " ya existe en el bundle");
  const r = await transform(code, {
    loader: "js",
    minifyWhitespace: true,
    minifySyntax: true,
    minifyIdentifiers: false,   // NO renombrar: la app depende de nombres globales
    charset: "utf8",
    target: "es2018",
    ...(app ? referenciasApp() : {}),
  });
  // Un "</script>" literal dentro de un string JS cerraría el tag HTML → re-escapar.
  return r.code.replace(/<\/script/gi, "<\\/script");
}
async function minifyCss(code) {
  const r = await transform(code, { loader: "css", minify: true, charset: "utf8" });
  return r.code;
}

// Procesa secuencialmente bloques y comentarios. Los comentarios HTML no llegan al móvil y,
// además, alguno contiene la palabra `<script>`: si se deja dentro del regex parece una etiqueta.
let out = "";
let i = 0;
const re = /<!--[\s\S]*?-->|<(script|style)([^>]*)>([\s\S]*?)<\/\1>/gi;
let m;
while ((m = re.exec(html)) !== null) {
  const [full, tag, attrs, body] = m;
  out += html.slice(i, m.index);
  i = m.index + full.length;
  if (full.startsWith("<!--")) continue;
  const isExternal = /\bsrc\s*=/i.test(attrs);
  if (isExternal || !body.trim()) { out += full; continue; }
  try {
    const min = tag.toLowerCase() === "style" ? await minifyCss(body) : await minifyJs(body);
    out += `<${tag}${attrs}>${min}</${tag}>`;
  } catch (err) {
    console.error(`⚠️  No se pudo minificar un bloque <${tag}> (se deja sin minificar):`, err.message);
    out += full;
  }
}
out += html.slice(i);

const after = Buffer.byteLength(out);
writeFileSync(outPath, out);
console.log(`✅ index.html minificado: ${(before / 1024).toFixed(0)} KB → ${(after / 1024).toFixed(0)} KB (−${(100 - (after / before) * 100).toFixed(0)}%)${outPath !== srcPath ? " → " + outPath : ""}`);
