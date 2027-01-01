#!/usr/bin/env node
/**
 * VÍA RÁPIDA DE BETA (orden de Juanjo, 22/12/2026): un push a `beta` corre solo sintaxis y build, las
 * pruebas asociadas al cambio y el paquete fijo de datos y dinero. Tope: 10 minutos. La suite entera
 * se lanza aparte (`workflow_dispatch` de beta.yml) y PROD la sigue exigiendo (scripts/suite-verificada.mjs).
 *
 * Las asociadas las escribe A MANO quien sube, en `pruebas-beta/<VERSION>.json`:
 *   { "que": "qué cambia", "e2e": ["gastos-cajones"], "node": ["saldos-240"], "deno": false }
 * Si de verdad no hay ninguna, las listas van vacías y `"motivo"` dice por qué.
 *
 * Se corren las listas de TODO lo que hay desde el último verde, no solo la de este push: si el
 * anterior salió rojo o este lo canceló, lo suyo sigue sin probar y se arrastra.
 *
 * Uso: node scripts/beta-rapida.mjs [--base <commit>]   (antes de subir: qué correrá y cuánto tarda)
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PESOS, PESO_DEFECTO, UNIT_SHARDS, repartoUnit } from "./unit-shards.mjs";
import { PESOS_E2E, PESO_E2E_DEFECTO, E2E_PARALELOS, esPerf } from "./e2e-shards.mjs";

export const CARPETA = "pruebas-beta";

/** Siempre, toque lo que toque el cambio. Aquí solo entra lo que puede perder o cambiar datos o
 *  dinero, enseñar los de otro o dejar la app sin abrir: un dibujo o la documentación no frenan. */
export const PAQUETE_FIJO = {
  node: [
    // Que arranque y que no salga nada fuera.
    "check-syntax", "ota-firma", "guard-privacy", "security",
    // Guardar y mezclar sin perder.
    "persist-commit", "state-merge-3way", "pull-sin-cambios", "pull-a-ratos", "merge-expenses-cloud", "merge-pendiente-1300", "expense-id-cloud",
    "compras-identicas-ids", "backup-snapshot", "goals-three-way", "pr297-r2-plan-sync",
    "fin04-first-pull", "fin04-commit", "fin04-plan-three-way",
    // Otra cuenta.
    "aislamiento-dos-usuarios", "auth-disposal",
    // Las cuentas.
    "dinero-240-clientes", "saldos-240", "recibos-237-dinero", "recibos-centimos", "amortizar-centimos",
    "deudas-fin-centimos", "cuentas-clave-repetida", "saldo-por-banco", "delta-mes-cuenta", "gastado-paridad",
    "saldos-sin-leer", "saldos-cierres-por-clave", "patrimonio-serie-oraculo", "recibo-invariante", "despensa", "despensa-motivo-1299",
  ],
  e2e: [
    "e2e/smoke.spec.mjs", "e2e/csp.spec.mjs",
    // La barra de abajo: sin ella no se llega a ninguna pestaña.
    "e2e/botnav-esconder.spec.mjs",
    "e2e/persistencia.spec.mjs", "e2e/savedat-arranque.spec.mjs",
    "e2e/dos-moviles-convergen.spec.mjs", "e2e/dos-moviles-relojes.spec.mjs",
    "e2e/otra-cuenta.spec.mjs", "e2e/despensa.spec.mjs",
    "e2e/arranque-offline-idiomas.spec.mjs", "e2e/inicio-offline.spec.mjs", "e2e/sin-red-al-volver.spec.mjs",
  ],
};

/* Los 10 minutos: plan 0:30 + preparar la máquina 1:40 + trozo + veredicto y publicar 1:00, más las
   colas (medido en el run 51050345392). Queda sitio para trozos de hasta 330 s. El suelo del paquete
   fijo es otra-cuenta: 944 s de worker en un solo fichero, 264 s de reloj con los 4 workers. El corte de cada
   trozo (TOPE_S en beta.yml) es 4 veces esto o más: es para algo colgado, no para una beta lenta. */
export const TOPE_TROZO_S = { unit: 180, e2e: 330 };
/* Medido en el run 51158290732: los workers van ocupados al 82 %, y abrir la app y Playwright son 10 s. */
const OCUPACION = 0.82, ARRANQUE_S = 10;
export const WORKERS = 4;
export const E2E_RAPIDA_MAX = 10;

export class ErrorLista extends Error {}

/** Segundos de reloj de un trozo de e2e: el reparto entre workers, o el spec en serie más largo. */
function relojE2E(specs, pesos = PESOS_E2E, defecto = PESO_E2E_DEFECTO) {
  const peso = (s) => pesos[s] ?? defecto;
  const enSerie = specs.filter((s) => !E2E_PARALELOS.includes(s)).map(peso);
  return specs.length ? ARRANQUE_S + Math.max(specs.reduce((a, s) => a + peso(s), 0) / WORKERS / OCUPACION, ...enSerie) : 0;
}

/** Las máquinas justas: ninguna de más si el trozo más largo no baja (lo marca un solo fichero). */
export function trabajosRapidos(plan, { pesosE2E = PESOS_E2E, defectoE2E = PESO_E2E_DEFECTO, pesosUnit = PESOS, defectoUnit = PESO_DEFECTO } = {}) {
  const pesoNode = (s) => pesosUnit[s] ?? defectoUnit;
  const elige = (nombres, max, reloj, pesos, defecto) => {
    let mejor = null;
    for (let n = 1; n <= Math.min(max, nombres.length); n++) {
      const s = Math.max(...repartoUnit(nombres, n, pesos, defecto).map(reloj));
      if (!mejor || s < mejor.s * 0.95) mejor = { n, s };
      if (n === 1 && s <= 60) break;
    }
    return mejor;
  };
  const node = [...plan.steps, ...(plan.deno ? ["ingest-deno"] : [])];
  const u = elige(node, UNIT_SHARDS, (l) => l.reduce((a, s) => a + pesoNode(s), 0), pesosUnit, defectoUnit);
  const e = elige(plan.e2e, E2E_RAPIDA_MAX, (l) => relojE2E(l, pesosE2E, defectoE2E), pesosE2E, defectoE2E);
  const trozos = (n) => Array.from({ length: n }, (_, i) => (i + 1) + "/" + n);
  return {
    unit: true, unitShards: trozos(u.n), betaSources: false, bs: [],
    e2e: trozos(e.n).map((shard) => ({ part: "e2e", shard })),
    segundos: { unit: Math.round(u.s), e2e: Math.round(e.s) },
  };
}

/** ¿Puede este fichero cambiar la app, el servidor o cómo se construyen? Ante la duda, sí. */
export function cambiaApp(f) {
  if (f === "VERSION" || f === "package.json" || f === "package-lock.json") return false; // de VERSION responde su lista
  if (f === "public/index.html") return false; // generado
  if (/\.md$/.test(f) || /^\.git(ignore|attributes)$/.test(f)) return false;
  if (/^(docs|tests|e2e|e2e-ios|handoff|tools|\.github|\.cursor|\.evidencia|pruebas-beta)\//.test(f)) return false;
  return !HERRAMIENTAS.includes(f);
}
/** Scripts que solo prueban o publican: no entran en el bundle. */
export const HERRAMIENTAS = ["beta-rapida", "suite-verificada", "relevant-tests", "run-tests",
  "unit-shards", "e2e-shards", "paso-con-plazo", "trozo-cortado", "pesos-e2e"].map((n) => "scripts/" + n + ".mjs")
  .concat(["scripts/e2e-pesos.json", "scripts/unit-pesos.json", "scripts/pesos-aplicados.json"]);

function gitDe(raiz) {
  return (...args) => {
    const r = spawnSync("git", args, { cwd: raiz, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) throw new Error("git " + args[0] + ": " + String(r.stderr || r.error || "").trim().split("\n")[0]);
    return r.stdout;
  };
}
const lineas = (s) => s.split(/\r?\n/).filter(Boolean);

/** El texto de una lista → { e2e, node, deno, motivo, vueltaA }, con las rutas completas. */
export function leerLista(texto, nombre) {
  let j;
  try { j = JSON.parse(texto.replace(/^\uFEFF/, "")); } catch (e) { throw new ErrorLista(nombre + " no es JSON válido: " + e.message); }
  if (!j || typeof j !== "object" || Array.isArray(j)) throw new ErrorLista(nombre + ": tiene que ser un objeto { que, e2e, node }");
  const sobra = Object.keys(j).filter((k) => !["que", "e2e", "node", "deno", "motivo", "vueltaA"].includes(k));
  if (sobra.length) throw new ErrorLista(nombre + ": clave desconocida «" + sobra[0] + "» (valen que, e2e, node, deno, motivo)");
  if (typeof j.que !== "string" || !j.que.trim()) throw new ErrorLista(nombre + ": falta «que», una frase con lo que cambia");
  for (const k of ["e2e", "node"]) {
    if (!Array.isArray(j[k]) || j[k].some((x) => typeof x !== "string" || !x.trim())) throw new ErrorLista(nombre + ": «" + k + "» tiene que ser una lista de nombres (vacía si no hay)");
  }
  if (j.deno !== undefined && typeof j.deno !== "boolean") throw new ErrorLista(nombre + ": «deno» es true o false");
  if (j.vueltaA !== undefined && !/^[0-9a-f]{40}$/.test(j.vueltaA)) throw new ErrorLista(nombre + ": «vueltaA» es un commit entero (lo escribe la vuelta atrás)");
  if (!j.e2e.length && !j.node.length && !j.deno && !(typeof j.motivo === "string" && j.motivo.trim()))
    throw new ErrorLista(nombre + ": no nombra ninguna prueba; si de verdad no hay, di por qué en «motivo»");
  /* Solo el nombre a secas: «./gastos» existe para el disco, pero Playwright usa el argumento como filtro,
     no casa con nada y el trozo sale verde sin haberlo corrido (repaso del 22/12/2026). */
  const spec = (s) => {
    const x = s.replace(/^e2e\//, "").replace(/\.spec\.mjs$/, "");
    if (!/^[\w-]+$/.test(x)) throw new ErrorLista(nombre + ": «" + s + "» no es un nombre de spec (va a secas, como «gastos-cajones»)");
    return "e2e/" + x + ".spec.mjs";
  };
  return { e2e: j.e2e.map(spec), node: j.node, deno: j.deno === true, vueltaA: j.vueltaA || null };
}

/** ¿Tienen los dos commits la misma app? Lo único que una vuelta atrás escribe es su nota. */
export function mismaApp(raiz, a, b) {
  return !lineas(gitDe(raiz)("diff", "--name-only", "--no-renames", a, b))
    .some((f) => cambiaApp(f) && f !== "src/data/release-notes.json" && !f.startsWith("supabase/"));
}

function pasosDeNode(raiz) {
  const r = spawnSync(process.execPath, ["scripts/run-tests.mjs", "--list"], { cwd: raiz, encoding: "utf8" });
  if (r.status !== 0) throw new Error("run-tests --list falló: " + String(r.stderr).trim());
  return JSON.parse(r.stdout.trim().split(/\r?\n/).pop()).steps;
}

/**
 * @param {{ raiz: string, base: string, sha?: string, before?: string, pasos?: string[],
 *           esVerde?: (sha: string) => Promise<boolean> }} o  base = último commit verde de beta
 * @returns {Promise<{ plan: object, avisos: string[], listas: string[] }>}
 */
export async function planRapido({ raiz, base, sha = "HEAD", before = "", pasos = pasosDeNode(raiz), esVerde = async () => false }) {
  if (!base) throw new ErrorLista("sin un verde anterior no se sabe qué falta por probar");
  const git = gitDe(raiz);
  const avisos = [];
  const versionDe = (c) => git("show", c + ":VERSION").trim();
  /** ruta → blob de las listas que hay en un commit. */
  const listasDe = (c) => new Map(lineas(git("ls-tree", "-r", c, "--", CARPETA + "/")).map((l) => {
    const [meta, ruta] = l.split("\t");
    return [ruta, meta.split(" ")[2]];
  }).filter(([r]) => r.endsWith(".json")));
  const contenido = (blob, ruta) => leerLista(git("cat-file", "blob", blob), ruta);
  const rutaDe = (v) => CARPETA + "/" + v + ".json";

  /* Una vuelta atrás deja la app como en una beta que YA salió verde: lo que hubiera en medio ha
     desaparecido y sus pruebas fallarían contra el código viejo, así que se cuenta desde ella. Se
     comprueba de verdad (mismo código y verde en Actions); con la palabra de la lista no basta. */
  let desde = base;
  const cadena = lineas(git("rev-list", "--first-parent", base + ".." + sha));
  for (const c of cadena) {
    const blob = listasDe(c).get(rutaDe(versionDe(c)));
    if (!blob || (listasDe(c + "^").get(rutaDe(versionDe(c))) === blob)) continue;
    let l; try { l = contenido(blob, rutaDe(versionDe(c))); } catch { continue; } // mal escrita: la caza el repaso de abajo
    if (!l.vueltaA) continue;
    if (!mismaApp(raiz, l.vueltaA, c)) throw new ErrorLista("la vuelta atrás " + c.slice(0, 9) + " no deja la app igual que en " + l.vueltaA.slice(0, 9));
    if (!(await esVerde(l.vueltaA))) throw new ErrorLista("la vuelta atrás va a " + l.vueltaA.slice(0, 9) + ", que no tiene ningún run verde de beta");
    desde = c;
    break;
  }

  // Toda lista que haya existido desde entonces, también la versión previa de una editada: quitarle
  // un spec en el push siguiente no puede esconder que el código del primero se quedó sin él.
  const enBase = new Set(listasDe(desde).values());
  const enHead = listasDe(sha);
  const vistas = new Map(); // blob → { ruta, commit }
  for (const c of lineas(git("rev-list", "--reverse", desde + ".." + sha)))
    for (const [ruta, blob] of listasDe(c)) if (!enBase.has(blob) && !vistas.has(blob)) vistas.set(blob, { ruta, commit: c });
  const rutasVistas = new Set([...vistas.values()].map((x) => x.ruta));

  const version = versionDe(sha), actual = rutaDe(version);
  const tocados = lineas(git("diff", "--name-only", "--no-renames", desde, sha)).filter(cambiaApp);
  const falta = (v) => new ErrorLista("falta " + rutaDe(v) + ": escribe ahí las pruebas asociadas a la " + v +
    ' ({ "que": "…", "e2e": ["…"], "node": ["…"] })');
  for (const v of new Set([sha, ...lineas(git("rev-list", "--first-parent", desde + ".." + sha))].map(versionDe)))
    if (v !== versionDe(desde) && !rutasVistas.has(rutaDe(v)) && !enHead.has(rutaDe(v))) throw falta(v);
  if (tocados.length && !enHead.has(actual)) throw falta(version);
  if (tocados.length && !vistas.size) throw new ErrorLista("la app cambia desde el último verde (" + tocados[0] + ") y " + actual + " no: añade ahí sus pruebas");
  if (before && desde !== before) {
    try {
      const push = lineas(git("diff", "--name-only", "--no-renames", before, sha));
      if (push.some(cambiaApp) && !push.some((f) => f.startsWith(CARPETA + "/")))
        avisos.push("este push cambia la app sin tocar " + CARPETA + "/: valen las pruebas ya escritas desde el último verde");
    } catch { /* un `before` que ya no está en el clon: solo se pierde el aviso */ }
  }

  if (enHead.has(actual) && !vistas.has(enHead.get(actual))) vistas.set(enHead.get(actual), { ruta: actual, commit: sha });
  const e2e = new Set(PAQUETE_FIJO.e2e), node = new Set(PAQUETE_FIJO.node);
  let deno = false;
  // Del listado y no con existsSync: en Windows «Gastos» existe y en Actions no.
  const enE2e = new Set(fs.readdirSync(path.join(raiz, "e2e")).map((f) => "e2e/" + f));
  const enDisco = (f) => enE2e.has(f);
  for (const f of PAQUETE_FIJO.e2e) if (!enDisco(f)) throw new ErrorLista("el paquete fijo nombra " + f + " y no existe (scripts/beta-rapida.mjs)");
  for (const p of PAQUETE_FIJO.node) if (!pasos.includes(p)) throw new ErrorLista("el paquete fijo nombra el paso «" + p + "» y no está en run-tests.mjs");
  for (const [blob, { ruta }] of vistas) {
    const vigente = enHead.get(ruta) === blob;
    let l;
    try { l = contenido(blob, ruta); }
    catch (e) { if (vigente) throw e; avisos.push(e.message + " (ya corregida)"); continue; }
    deno ||= l.deno;
    for (const s of l.e2e) {
      // Solo frena la lista vigente. Una ya corregida sigue en el historial, y con el error fijo ningún
      // commit posterior podía salir de ahí (la 4.26.350, 24/12/2026). No tapa nada: aquí nunca corre.
      if (esPerf(s)) {
        if (vigente) throw new ErrorLista(ruta + ": " + s + " es de rendimiento y corre con la suite entera, no antes de beta");
        avisos.push(ruta + ": " + s + " es de rendimiento, corre con la suite entera (ya corregida)");
        continue;
      }
      if (enDisco(s)) { e2e.add(s); continue; }
      // También si se borró o se renombró después: la lista vigente promete una prueba que nadie corre.
      if (vigente) throw new ErrorLista(ruta + " nombra " + s + " y no existe: si se borró o cambió de nombre, corrige esa lista");
      avisos.push(ruta + ": " + s + " ya no existe, no se corre");
    }
    for (const p of l.node) {
      // Igual que con las de rendimiento: solo frena la lista vigente (la 4.26.367 la quitó y seguía sin salir, 25/12/2026).
      if (p === "beta-sources") {
        if (vigente) throw new ErrorLista(ruta + ": beta-sources (el registro de huellas) corre con la suite entera, no antes de beta");
        avisos.push(ruta + ": beta-sources corre con la suite entera (ya corregida)");
        continue;
      }
      if (pasos.includes(p)) { node.add(p); continue; }
      if (vigente) throw new ErrorLista(ruta + " nombra el paso «" + p + "» y no está en run-tests.mjs");
      avisos.push(ruta + ": el paso «" + p + "» ya no existe, no se corre");
    }
  }

  const listas = [...new Set([...vistas.values()].map((x) => x.ruta))].sort();
  const plan = {
    reason: "vía rápida de beta: paquete fijo + " + (listas.length ? listas.join(", ") : "ninguna lista nueva"),
    rapida: true, build: true, deno, playwright: true, e2e: [...e2e].sort(), steps: pasos.filter((p) => node.has(p)),
  };
  const { segundos } = trabajosRapidos(plan);
  for (const [k, s] of Object.entries(segundos))
    // Avisa y corren todas igual: el 25/12/2026 la 4.26.360, terminada, se quedó sin publicar por 182 s frente a 180.
    if (s > TOPE_TROZO_S[k]) avisos.push("las pruebas de " + k + " pasan de los 10 minutos: el trozo más largo son " + s +
      " s y lo normal son " + TOPE_TROZO_S[k] + ". Corren todas y se publica igual, solo tarda más");
  return { plan, avisos, listas };
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === self.toLowerCase()) {
  const raiz = path.dirname(path.dirname(self));
  const i = process.argv.indexOf("--base");
  const base = i >= 0 ? process.argv[i + 1] : "refs/remotes/origin/beta";
  try {
    const { plan, avisos } = await planRapido({ raiz, base, esVerde: async () => true });
    const t = trabajosRapidos(plan);
    avisos.forEach((a) => console.log("aviso: " + a));
    console.log(plan.reason);
    console.log("  node: " + plan.steps.join(", ") + (plan.deno ? " + Deno" : ""));
    console.log("  e2e:  " + plan.e2e.join(", "));
    console.log("  trozo más largo: node " + t.segundos.unit + " s, e2e " + t.segundos.e2e + " s (topes " + TOPE_TROZO_S.unit + " y " + TOPE_TROZO_S.e2e + ")");
  } catch (e) {
    console.error("✕ " + e.message);
    process.exit(1);
  }
}
